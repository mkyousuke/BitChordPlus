package com.music.bitchord.data.backup

import android.app.Application
import android.content.Context
import android.os.Build
import android.util.Base64
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.music.bitchord.BuildConfig
import com.music.bitchord.data.Http
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.data.stats.Backup
import com.music.bitchord.data.stats.ListeningStats
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.net.URLEncoder
import java.security.MessageDigest
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/**
 * Complete Replay & settings cloud backup stored in the listener's own
 * Firebase Realtime Database under `backups/<backupId>/replay/fullBackup.json`
 * (decoupled from Connect room codes, with read-only fallback to legacy
 * `rooms/<roomCode>/replay/` backups).
 *
 * Scheduled backups align cleanly to `00:00 UTC` via chained `OneTimeWorkRequest`s
 * plus in-process midnight rollover & startup/foreground catch-up when a scheduled
 * UTC day was missed while offline or asleep.
 */
object FirebaseReplayBackup {

    @Serializable
    data class RemoteMeta(
        val updatedAt: Long = 0L,
        val deviceName: String = "",
        val monthsCount: Int = 0,
        val version: String = "",
        val sizeBytes: Long = 0L,
        val compressedBytes: Long = 0L,
        val contentHash: String = "",
    )

    @Serializable
    private data class RemoteEnvelope(
        val updatedAt: Long = 0L,
        val deviceName: String = "",
        val monthsCount: Int = 0,
        val version: String = "",
        val sizeBytes: Long = 0L,
        val compressedBytes: Long = 0L,
        val contentHash: String = "",
        val payloadGzipBase64: String = "",
    )

    sealed interface Status {
        data object Idle : Status
        data object BackingUp : Status
        data object Restoring : Status
        data class BackedUp(val updatedAt: Long, val monthsCount: Int, val unchanged: Boolean = false) : Status
        data class Restored(val monthsCount: Int, val settingsCount: Int, val fromVersion: String) : Status
        data class Error(val message: String) : Status
    }

    private const val PREFS = "bitchord_firebase_replay_backup"
    private const val KEY_LAST_BACKUP_AT = "last_backup_at"
    private const val KEY_LAST_BACKUP_UTC_DAY = "last_backup_utc_day"
    private const val KEY_LAST_UPLOADED_HASH = "last_uploaded_hash_"
    private const val LEGACY_PERIODIC_WORK = "bitchord_firebase_replay_backup_work"
    private const val SCHEDULED_WORK = "bitchord_firebase_replay_backup_midnight_utc"
    /** Strict 2 MB ceiling on gzipped payload to guarantee staying within Firebase Spark free tier. */
    private const val MAX_SPARK_SAFE_COMPRESSED_BYTES = 2 * 1024 * 1024L

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val backupMutex = Mutex()
    private var midnightTimerJob: Job? = null

    private val _status = MutableStateFlow<Status>(Status.Idle)
    val status: StateFlow<Status> = _status.asStateFlow()

    private val _remoteMeta = MutableStateFlow<RemoteMeta?>(null)
    val remoteMeta: StateFlow<RemoteMeta?> = _remoteMeta.asStateFlow()

    private val _lastLocalBackupAt = MutableStateFlow(0L)
    val lastLocalBackupAt: StateFlow<Long> = _lastLocalBackupAt.asStateFlow()

    fun init(app: Application) {
        loadLastBackupTimestamp(app)
        scope.launch {
            combine(
                AppSettings.bitchordPlusDisabled,
                AppSettings.firebaseBackupFrequency,
                AppSettings.firebaseBackupOverCellular,
            ) { plusDisabled, freq, cellular ->
                Triple(!plusDisabled && freq != BackupFrequency.OFF, freq, cellular)
            }.distinctUntilChanged().collect { (active, freq, cellular) ->
                applySchedule(app, active, freq, cellular)
                restartMidnightTimer(app, active, freq)
                if (active) {
                    runCatchUpIfDue(app, freq)
                }
            }
        }
    }

    fun onForeground(context: Context) {
        if (AppSettings.bitchordPlusDisabled.value) return
        val freq = AppSettings.firebaseBackupFrequency.value
        if (freq == BackupFrequency.OFF) return
        scope.launch {
            runCatchUpIfDue(context.applicationContext, freq)
        }
    }

    internal fun currentUtcEpochDay(now: Instant = Instant.now()): Long =
        LocalDate.ofInstant(now, ZoneOffset.UTC).toEpochDay()

    internal fun nextMidnightUtcDelayMs(
        frequency: BackupFrequency,
        now: Instant = Instant.now(),
    ): Long {
        val days = frequency.days.coerceAtLeast(1L)
        val utcNow = ZonedDateTime.ofInstant(now, ZoneOffset.UTC)
        val nextTarget = utcNow.toLocalDate().plusDays(days).atStartOfDay(ZoneOffset.UTC)
        return (nextTarget.toInstant().toEpochMilli() - now.toEpochMilli()).coerceAtLeast(60_000L)
    }

    internal fun isBackupDueForUtcDay(
        lastBackupUtcDay: Long,
        frequency: BackupFrequency,
        now: Instant = Instant.now(),
    ): Boolean {
        if (frequency == BackupFrequency.OFF || frequency.days <= 0L) return false
        val todayUtcDay = currentUtcEpochDay(now)
        return (todayUtcDay - lastBackupUtcDay) >= frequency.days
    }

    private fun lastBackupUtcDay(context: Context): Long {
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val savedDay = prefs.getLong(KEY_LAST_BACKUP_UTC_DAY, -1L)
        if (savedDay >= 0L) return savedDay
        val savedTs = prefs.getLong(KEY_LAST_BACKUP_AT, 0L)
        return if (savedTs > 0L) currentUtcEpochDay(Instant.ofEpochMilli(savedTs)) else -1L
    }

    private suspend fun runCatchUpIfDue(context: Context, frequency: BackupFrequency) {
        val lastDay = lastBackupUtcDay(context)
        if (isBackupDueForUtcDay(lastDay, frequency)) {
            backupNow(context, skipIfUnchanged = true)
            rescheduleAfterRun(context)
        }
    }

    private fun restartMidnightTimer(app: Application, active: Boolean, frequency: BackupFrequency) {
        midnightTimerJob?.cancel()
        midnightTimerJob = null
        if (!active || frequency == BackupFrequency.OFF || frequency.days <= 0L) return
        midnightTimerJob = scope.launch {
            while (isActive && !AppSettings.bitchordPlusDisabled.value &&
                AppSettings.firebaseBackupFrequency.value != BackupFrequency.OFF
            ) {
                val curFreq = AppSettings.firebaseBackupFrequency.value
                val delayMs = nextMidnightUtcDelayMs(curFreq)
                delay(delayMs + 2_000L)
                if (!isActive || AppSettings.bitchordPlusDisabled.value) break
                val latestFreq = AppSettings.firebaseBackupFrequency.value
                if (latestFreq != BackupFrequency.OFF) {
                    runCatchUpIfDue(app, latestFreq)
                }
            }
        }
    }

    internal fun rescheduleAfterRun(context: Context) {
        val active = !AppSettings.bitchordPlusDisabled.value &&
            AppSettings.firebaseBackupFrequency.value != BackupFrequency.OFF
        applySchedule(
            context = context.applicationContext,
            active = active,
            frequency = AppSettings.firebaseBackupFrequency.value,
            overCellular = AppSettings.firebaseBackupOverCellular.value,
        )
    }

    private fun applySchedule(
        context: Context,
        active: Boolean,
        frequency: BackupFrequency,
        overCellular: Boolean,
    ) {
        val wm = WorkManager.getInstance(context)
        wm.cancelUniqueWork(LEGACY_PERIODIC_WORK)
        if (!active || frequency == BackupFrequency.OFF || frequency.days <= 0L) {
            wm.cancelUniqueWork(SCHEDULED_WORK)
            return
        }
        val initialDelayMs = nextMidnightUtcDelayMs(frequency)
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(if (overCellular) NetworkType.CONNECTED else NetworkType.UNMETERED)
            .setRequiresStorageNotLow(true)
            .build()
        val req = OneTimeWorkRequestBuilder<FirebaseReplayBackupWorker>()
            .setInitialDelay(initialDelayMs, TimeUnit.MILLISECONDS)
            .setConstraints(constraints)
            .build()
        wm.enqueueUniqueWork(SCHEDULED_WORK, ExistingWorkPolicy.REPLACE, req)
    }

    fun loadLastBackupTimestamp(context: Context): Long {
        val ts = context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getLong(KEY_LAST_BACKUP_AT, 0L)
        _lastLocalBackupAt.value = ts
        return ts
    }

    fun effectiveBackupId(): String {
        val current = AppSettings.firebaseBackupId.value.trim().uppercase()
        if (current.isNotEmpty()) return current
        val email = com.music.bitchord.plus.FirebaseAuthManager.state.value.email.trim().lowercase()
        val derived = when {
            email.isNotEmpty() -> "USER_${sha256Hex(email.toByteArray()).take(10).uppercase()}"
            AppSettings.ytmConnectRoomCode.value.trim().isNotEmpty() ->
                AppSettings.ytmConnectRoomCode.value.trim().uppercase()
            else -> "DEFAULT"
        }
        AppSettings.setFirebaseBackupId(derived)
        return derived
    }

    private fun backupBaseUrl(): String? {
        val base = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        if (base.isEmpty() || !base.startsWith("http")) return null
        val backupId = effectiveBackupId()
        val encoded = URLEncoder.encode(backupId, "UTF-8")
        return "$base/backups/$encoded/replay"
    }

    private fun legacyRoomBaseUrl(): String? {
        val base = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        val room = AppSettings.ytmConnectRoomCode.value.trim().uppercase()
        if (base.isEmpty() || !base.startsWith("http") || room.isEmpty()) return null
        val encodedRoom = URLEncoder.encode(room, "UTF-8")
        return "$base/rooms/$encodedRoom/replay"
    }

    private fun payloadEndpoint(): String? = backupBaseUrl()?.let { "$it/fullBackup.json" }
    private fun metaEndpoint(): String? = backupBaseUrl()?.let { "$it/fullBackupMeta.json" }

    private suspend fun readMetaFromBase(base: String): RemoteMeta? {
        val rawMeta = fetchJsonString("$base/fullBackupMeta.json")
        if (rawMeta != null) {
            runCatching { json.decodeFromString(RemoteMeta.serializer(), rawMeta) }.getOrNull()
                ?.takeIf { it.updatedAt > 0L }
                ?.let { return it }
        }
        val raw = fetchJsonString("$base/fullBackup.json") ?: return null
        val env = runCatching { json.decodeFromString(RemoteEnvelope.serializer(), raw) }.getOrNull()
            ?: return null
        if (env.updatedAt <= 0L) return null
        return RemoteMeta(
            updatedAt = env.updatedAt,
            deviceName = env.deviceName,
            monthsCount = env.monthsCount,
            version = env.version,
            sizeBytes = env.sizeBytes,
            compressedBytes = env.compressedBytes,
            contentHash = env.contentHash,
        )
    }

    suspend fun refreshMeta(context: Context): RemoteMeta? = withContext(Dispatchers.IO) {
        loadLastBackupTimestamp(context)
        val primary = backupBaseUrl()?.let { readMetaFromBase(it) }
        if (primary != null) {
            _remoteMeta.value = primary
            return@withContext primary
        }
        val legacy = legacyRoomBaseUrl()?.let { readMetaFromBase(it) }
        _remoteMeta.value = legacy
        legacy
    }

    suspend fun backupNow(
        context: Context,
        skipIfUnchanged: Boolean = false,
    ): Result<RemoteMeta> = withContext(Dispatchers.IO) {
        backupMutex.withLock {
            val payloadUrl = payloadEndpoint()
                ?: return@withLock Result.failure(
                    IllegalStateException("Renseignez l'URL Firebase RTDB dans Sauvegarde Replay ou Authentification Firebase"),
                )
            val metaUrl = metaEndpoint()
                ?: return@withLock Result.failure(
                    IllegalStateException("Renseignez l'URL Firebase RTDB dans Sauvegarde Replay ou Authentification Firebase"),
                )
            val backupId = effectiveBackupId()
            val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            _status.value = Status.BackingUp

            runCatching {
                val rawOut = ByteArrayOutputStream()
                val monthsCount = Backup.writeTo(rawOut, pretty = false)
                val rawBytes = rawOut.toByteArray()
                val contentHash = sha256Hex(rawBytes)
                val todayUtcDay = currentUtcEpochDay()

                if (skipIfUnchanged && prefs.getString("$KEY_LAST_UPLOADED_HASH$backupId", null) == contentHash) {
                    prefs.edit()
                        .putLong(KEY_LAST_BACKUP_UTC_DAY, todayUtcDay)
                        .apply()
                    val existing = _remoteMeta.value ?: RemoteMeta(
                        updatedAt = prefs.getLong(KEY_LAST_BACKUP_AT, System.currentTimeMillis()),
                        deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "BitChord+ Android" },
                        monthsCount = monthsCount,
                        version = BuildConfig.VERSION_NAME,
                        sizeBytes = rawBytes.size.toLong(),
                        compressedBytes = 0L,
                        contentHash = contentHash,
                    )
                    _status.value = Status.BackedUp(existing.updatedAt, existing.monthsCount, unchanged = true)
                    return@runCatching existing
                }

                val gzOut = ByteArrayOutputStream()
                GZIPOutputStream(gzOut).use { it.write(rawBytes) }
                val gzBytes = gzOut.toByteArray()
                require(gzBytes.size <= MAX_SPARK_SAFE_COMPRESSED_BYTES) {
                    "Sauvegarde trop volumineuse (${gzBytes.size / 1024} Ko) pour la limite gratuite Firebase Spark"
                }
                val encoded = Base64.encodeToString(gzBytes, Base64.NO_WRAP)

                val now = System.currentTimeMillis()
                val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "BitChord+ Android" }
                val envelope = RemoteEnvelope(
                    updatedAt = now,
                    deviceName = deviceName,
                    monthsCount = monthsCount,
                    version = BuildConfig.VERSION_NAME,
                    sizeBytes = rawBytes.size.toLong(),
                    compressedBytes = gzBytes.size.toLong(),
                    contentHash = contentHash,
                    payloadGzipBase64 = encoded,
                )
                putJson(payloadUrl, json.encodeToString(RemoteEnvelope.serializer(), envelope))

                val meta = RemoteMeta(
                    updatedAt = now,
                    deviceName = deviceName,
                    monthsCount = monthsCount,
                    version = BuildConfig.VERSION_NAME,
                    sizeBytes = rawBytes.size.toLong(),
                    compressedBytes = gzBytes.size.toLong(),
                    contentHash = contentHash,
                )
                putJson(metaUrl, json.encodeToString(RemoteMeta.serializer(), meta))

                prefs.edit()
                    .putLong(KEY_LAST_BACKUP_AT, now)
                    .putLong(KEY_LAST_BACKUP_UTC_DAY, todayUtcDay)
                    .putString("$KEY_LAST_UPLOADED_HASH$backupId", contentHash)
                    .apply()
                _lastLocalBackupAt.value = now
                _remoteMeta.value = meta
                _status.value = Status.BackedUp(now, monthsCount, unchanged = false)
                meta
            }.onFailure { err ->
                _status.value = Status.Error(err.message ?: "Erreur lors de la sauvegarde Cloud")
            }
        }
    }

    suspend fun restoreNow(context: Context): Result<Backup.Summary> = withContext(Dispatchers.IO) {
        val primaryUrl = payloadEndpoint()
        val legacyUrl = legacyRoomBaseUrl()?.let { "$it/fullBackup.json" }
        if (primaryUrl == null && legacyUrl == null) {
            return@withContext Result.failure(IllegalStateException("URL Firebase ou identifiant de sauvegarde manquant"))
        }
        _status.value = Status.Restoring
        runCatching {
            val raw = (primaryUrl?.let { fetchJsonString(it) } ?: legacyUrl?.let { fetchJsonString(it) })
                ?: error("Aucune sauvegarde Cloud trouvée pour cet espace")
            val envelope = json.decodeFromString(RemoteEnvelope.serializer(), raw)
            require(envelope.payloadGzipBase64.isNotBlank()) { "Sauvegarde Cloud vide" }
            val compressed = Base64.decode(envelope.payloadGzipBase64, Base64.DEFAULT)
            val jsonBytes = GZIPInputStream(ByteArrayInputStream(compressed)).use { it.readBytes() }
            val summary = ByteArrayInputStream(jsonBytes).use { Backup.readFrom(it) }
            ListeningStats.peersChanged()
            _status.value = Status.Restored(summary.months, summary.settings, summary.from)
            summary
        }.onFailure { err ->
            _status.value = Status.Error(err.message ?: "Erreur lors de la restauration Cloud")
        }
    }

    private suspend fun fetchJsonString(url: String): String? {
        val authedUrl = com.music.bitchord.plus.FirebaseAuthManager.appendAuth(url)
        return runCatching {
            Http.client.newCall(Request.Builder().url(authedUrl).build()).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                resp.body?.string()?.trim()?.takeIf { it.isNotEmpty() && it != "null" }
            }
        }.getOrNull()
    }

    private suspend fun putJson(url: String, body: String) {
        val authedUrl = com.music.bitchord.plus.FirebaseAuthManager.appendAuth(url)
        val req = Request.Builder()
            .url(authedUrl)
            .put(body.toRequestBody(jsonMedia))
            .build()
        Http.client.newCall(req).execute().use { resp ->
            check(resp.isSuccessful) { "Firebase HTTP ${resp.code}" }
        }
    }

    private fun sha256Hex(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256")
            .digest(bytes)
            .joinToString("") { "%02x".format(it) }
}

class FirebaseReplayBackupWorker(
    context: Context,
    params: WorkerParameters,
) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (AppSettings.bitchordPlusDisabled.value ||
            AppSettings.firebaseBackupFrequency.value == BackupFrequency.OFF
        ) {
            return Result.success()
        }
        val outcome = FirebaseReplayBackup.backupNow(applicationContext, skipIfUnchanged = true)
        return if (outcome.isFailure && runAttemptCount < 2) {
            Result.retry()
        } else {
            FirebaseReplayBackup.rescheduleAfterRun(applicationContext)
            Result.success()
        }
    }
}
