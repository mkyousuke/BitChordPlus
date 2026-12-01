package com.music.bitchord.plus

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.music.bitchord.MainActivity
import com.music.bitchord.R
import com.music.bitchord.data.settings.AppSettings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.TimeUnit

@Serializable
data class ReleaseReminder(
    val browseId: String,
    val title: String,
    val artist: String = "",
    val releaseDateIso: String,
    val thumbnailUrl: String? = null,
    val notified: Boolean = false,
)

/**
 * Manages user-subscribed upcoming album release reminders ("Me prévenir à la sortie")
 * and fires a local notification as soon as the album countdown reaches `00:00:00`
 * in the configured timezone ([AppSettings.resolvedReleaseCountdownZoneId]).
 */
object UpcomingReleaseReminderManager {

    private const val PREFS = "bitchord_upcoming_release_reminders"
    private const val KEY_LIST = "reminders_json"
    private const val CHANNEL_ID = "bitchord_upcoming_releases"
    private const val WORK_PREFIX = "upcoming_release_"

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val lock = Any()

    private val _trackedBrowseIds = MutableStateFlow<Set<String>>(emptySet())
    val trackedBrowseIds: StateFlow<Set<String>> = _trackedBrowseIds.asStateFlow()

    fun init(context: Context) {
        ensureNotificationChannel(context.applicationContext)
        synchronized(lock) {
            val list = loadRemindersLocked(context.applicationContext)
            _trackedBrowseIds.value = list.filterNot { it.notified }.map { it.browseId }.toSet()
        }
        checkDueReminders(context.applicationContext)
        rescheduleAll(context.applicationContext)
    }

    fun isTracked(browseId: String?): Boolean =
        !browseId.isNullOrBlank() && browseId in _trackedBrowseIds.value

    fun computeTargetEpochMs(
        releaseDateIso: String,
        zoneId: ZoneId = AppSettings.resolvedReleaseCountdownZoneId(),
    ): Long? {
        val datePart = releaseDateIso.trim().substringBefore('T').takeIf {
            Regex("""^\d{4}-\d{2}-\d{2}$""").matches(it)
        } ?: return null
        return runCatching {
            LocalDate.parse(datePart).atStartOfDay(zoneId).toInstant().toEpochMilli()
        }.getOrNull()
    }

    fun isDue(
        reminder: ReleaseReminder,
        nowMs: Long = System.currentTimeMillis(),
        zoneId: ZoneId = AppSettings.resolvedReleaseCountdownZoneId(),
    ): Boolean {
        if (reminder.notified) return false
        val targetMs = computeTargetEpochMs(reminder.releaseDateIso, zoneId) ?: return false
        return nowMs >= targetMs
    }

    /**
     * Toggles tracking for [browseId]. Returns `true` if now active, `false` if disabled.
     */
    fun toggle(
        context: Context,
        browseId: String,
        title: String,
        artist: String?,
        releaseDateIso: String,
        thumbnailUrl: String?,
    ): Boolean {
        val appCtx = context.applicationContext
        ensureNotificationChannel(appCtx)
        val cleanId = browseId.trim()
        if (cleanId.isBlank()) return false

        synchronized(lock) {
            val current = loadRemindersLocked(appCtx).toMutableList()
            val existingIdx = current.indexOfFirst { it.browseId == cleanId && !it.notified }
            if (existingIdx >= 0) {
                current.removeAt(existingIdx)
                saveRemindersLocked(appCtx, current)
                _trackedBrowseIds.value = current.filterNot { it.notified }.map { it.browseId }.toSet()
                cancelSchedule(appCtx, cleanId)
                return false
            }

            current.removeAll { it.browseId == cleanId }
            val added = ReleaseReminder(
                browseId = cleanId,
                title = title,
                artist = artist?.trim().orEmpty(),
                releaseDateIso = releaseDateIso.trim(),
                thumbnailUrl = thumbnailUrl,
                notified = false,
            )
            current += added
            saveRemindersLocked(appCtx, current)
            _trackedBrowseIds.value = current.filterNot { it.notified }.map { it.browseId }.toSet()
            scheduleReminder(appCtx, added)
            return true
        }
    }

    fun rescheduleAll(context: Context) {
        val appCtx = context.applicationContext
        val pending = synchronized(lock) {
            loadRemindersLocked(appCtx).filterNot { it.notified }
        }
        for (item in pending) {
            scheduleReminder(appCtx, item)
        }
    }

    fun checkDueReminders(context: Context) {
        val appCtx = context.applicationContext
        val now = System.currentTimeMillis()
        val zoneId = AppSettings.resolvedReleaseCountdownZoneId()
        val toNotify = mutableListOf<ReleaseReminder>()

        synchronized(lock) {
            val current = loadRemindersLocked(appCtx)
            if (current.isEmpty()) return
            var changed = false
            val updated = current.map { entry ->
                if (isDue(entry, now, zoneId)) {
                    toNotify += entry
                    changed = true
                    entry.copy(notified = true)
                } else {
                    entry
                }
            }
            if (changed) {
                // Keep notified history bounded while pruning completed reminders.
                val pruned = updated.filterNot { it.notified }
                saveRemindersLocked(appCtx, pruned)
                _trackedBrowseIds.value = pruned.map { it.browseId }.toSet()
            }
        }

        if (toNotify.isNotEmpty()) {
            ensureNotificationChannel(appCtx)
            toNotify.forEach { reminder ->
                cancelSchedule(appCtx, reminder.browseId)
                postNotification(appCtx, reminder)
            }
        }
    }

    private fun scheduleReminder(context: Context, reminder: ReleaseReminder) {
        val targetMs = computeTargetEpochMs(reminder.releaseDateIso) ?: return
        val now = System.currentTimeMillis()
        val delayMs = (targetMs - now).coerceAtLeast(0L)

        // 1. AlarmManager near-exact wake-up around 00:00:00 (no special exact-alarm permission needed).
        val alarmManager = context.getSystemService(AlarmManager::class.java)
        val pi = alarmPendingIntent(context, reminder.browseId)
        runCatching {
            alarmManager?.cancel(pi)
            alarmManager?.setWindow(
                AlarmManager.RTC_WAKEUP,
                targetMs.coerceAtLeast(now + 1_000L),
                15_000L,
                pi,
            )
        }

        // 2. WorkManager backup surviving reboots or process kills.
        val work = OneTimeWorkRequestBuilder<UpcomingReleaseWorker>()
            .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "$WORK_PREFIX${reminder.browseId}",
            ExistingWorkPolicy.REPLACE,
            work,
        )
    }

    private fun cancelSchedule(context: Context, browseId: String) {
        val alarmManager = context.getSystemService(AlarmManager::class.java)
        runCatching { alarmManager?.cancel(alarmPendingIntent(context, browseId)) }
        runCatching { WorkManager.getInstance(context).cancelUniqueWork("$WORK_PREFIX$browseId") }
    }

    private fun alarmPendingIntent(context: Context, browseId: String): PendingIntent {
        val intent = Intent(context, UpcomingReleaseAlarmReceiver::class.java).apply {
            putExtra("browseId", browseId)
        }
        return PendingIntent.getBroadcast(
            context,
            browseId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun postNotification(context: Context, reminder: ReleaseReminder) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val openIntent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse("https://music.youtube.com/browse/${reminder.browseId}")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPi = PendingIntent.getActivity(
            context,
            reminder.browseId.hashCode(),
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val displayName = if (reminder.artist.isNotBlank()) {
            "${reminder.title} — ${reminder.artist}"
        } else {
            reminder.title
        }
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_logo)
            .setContentTitle(context.getString(R.string.upcoming_notification_title))
            .setContentText(context.getString(R.string.upcoming_notification_body, displayName))
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .bigText(context.getString(R.string.upcoming_notification_body, displayName)),
            )
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setAutoCancel(true)
            .setContentIntent(openPi)
            .build()
        runCatching {
            NotificationManagerCompat.from(context).notify(
                ("release_" + reminder.browseId).hashCode(),
                notification,
            )
        }
    }

    private fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.upcoming_notification_channel),
                NotificationManager.IMPORTANCE_HIGH,
            ),
        )
    }

    private fun loadRemindersLocked(context: Context): List<ReleaseReminder> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_LIST, null)
            ?.takeIf { it.isNotBlank() } ?: return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(ReleaseReminder.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    private fun saveRemindersLocked(context: Context, list: List<ReleaseReminder>) {
        val encoded = json.encodeToString(ListSerializer(ReleaseReminder.serializer()), list)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LIST, encoded)
            .apply()
    }
}

class UpcomingReleaseAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        UpcomingReleaseReminderManager.checkDueReminders(context.applicationContext)
    }
}

class UpcomingReleaseWorker(
    context: Context,
    params: WorkerParameters,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        UpcomingReleaseReminderManager.checkDueReminders(applicationContext)
        return Result.success()
    }
}
