package com.music.bitchord.plus

import android.content.Context
import android.os.Build
import android.webkit.WebStorage
import coil3.SingletonImageLoader
import com.music.bitchord.BuildConfig
import com.music.bitchord.data.canvas.CanvasCache
import com.music.bitchord.data.canvas.CanvasRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.time.Instant

/**
 * Automatic crash self-healing & manual in-app cache repair.
 *
 * When an unhandled exception crashes the process, [install] records the stack
 * trace to `files/last_crash.log` and arms `pending_cache_repair`. On the next
 * cold start — before Coil, WebView, or ExoPlayer open any cache directory —
 * transient caches (`canvas`, `image_cache`, WebView caches, `.tmp` files) are
 * cleared automatically while preserving downloads, offline audio cache, stats,
 * and settings.
 */
object CrashRepair {

    private const val PREFS_NAME = "bitchord_crash_repair"
    private const val KEY_PENDING_REPAIR = "pending_cache_repair"
    private const val KEY_LAST_CRASH_AT = "last_crash_at"
    private const val CRASH_LOG_FILE = "last_crash.log"
    private const val MIN_CRASH_GAP_MS = 10_000L

    @Volatile
    private var installed = false

    fun install(context: Context) {
        val app = context.applicationContext
        val prefs = app.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (prefs.getBoolean(KEY_PENDING_REPAIR, false)) {
            prefs.edit().putBoolean(KEY_PENDING_REPAIR, false).commit()
            wipeTransientDiskCaches(app)
        }
        if (installed) return
        installed = true
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            runCatching {
                val now = System.currentTimeMillis()
                val lastAt = prefs.getLong(KEY_LAST_CRASH_AT, 0L)
                prefs.edit()
                    .putLong(KEY_LAST_CRASH_AT, now)
                    .apply {
                        if (now - lastAt > MIN_CRASH_GAP_MS) {
                            putBoolean(KEY_PENDING_REPAIR, true)
                        }
                    }
                    .commit()
                val sw = StringWriter()
                throwable.printStackTrace(PrintWriter(sw))
                val report = buildString {
                    appendLine("BitChord+ ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                    appendLine("Device: ${Build.MANUFACTURER} ${Build.MODEL} (API ${Build.VERSION.SDK_INT})")
                    appendLine("Time: ${Instant.ofEpochMilli(now)}")
                    appendLine("Thread: ${thread.name}")
                    appendLine()
                    append(sw.toString())
                }
                File(app.filesDir, CRASH_LOG_FILE).writeText(report.take(24_000))
            }
            previous?.uncaughtException(thread, throwable)
        }
    }

    /** Clears transient runtime caches without touching downloads, audio cache, stats, or settings. */
    suspend fun repairAndClearCaches(context: Context) {
        val app = context.applicationContext
        withContext(Dispatchers.IO) {
            runCatching { CanvasCache.clear() }
            runCatching { CanvasRepository.clearMemoryCache() }
            runCatching {
                SingletonImageLoader.get(app).let { loader ->
                    loader.memoryCache?.clear()
                    loader.diskCache?.clear()
                }
            }
            listOf("shared", "updates").forEach { name ->
                runCatching { File(app.cacheDir, name).deleteRecursively() }
            }
            runCatching {
                app.cacheDir.listFiles()
                    ?.filter { it.isFile && it.name.endsWith(".tmp") }
                    ?.forEach { it.delete() }
            }
        }
        withContext(Dispatchers.Main) {
            runCatching { WebStorage.getInstance().deleteAllData() }
        }
    }

    fun readLastCrash(context: Context): String? = runCatching {
        File(context.applicationContext.filesDir, CRASH_LOG_FILE)
            .takeIf { it.exists() && it.length() > 0L }
            ?.readText()
    }.getOrNull()

    fun clearLastCrash(context: Context) {
        runCatching { File(context.applicationContext.filesDir, CRASH_LOG_FILE).delete() }
    }

    private fun wipeTransientDiskCaches(app: Context) {
        listOf(
            "canvas",
            "image_cache",
            "WebView",
            "org.chromium.android_webview",
        ).forEach { dirName ->
            runCatching { File(app.cacheDir, dirName).deleteRecursively() }
        }
        runCatching {
            app.cacheDir.listFiles()
                ?.filter { it.isFile && it.name.endsWith(".tmp") }
                ?.forEach { it.delete() }
        }
    }
}
