package com.music.bitchord.data.canvas

import android.content.Context
import android.net.Uri
import android.util.Log
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import com.music.bitchord.playback.AudioCache
import java.io.File
import java.util.Locale

/**
 * Disk cache for canvas clips — the looping video some releases publish
 * alongside a track, played over the cover art by
 * [CanvasArtworkPlayer][com.music.bitchord.ui.player.CanvasArtworkPlayer].
 *
 * Only direct MP4 clips (Spotify / Tidal / Community) are cached in [SimpleCache];
 * HLS manifests & segments (`.m3u8` / Apple Music) stream directly from [upstream]
 * so corrupted/partial HLS entries cannot poison `cacheDir/canvas`.
 */
@UnstableApi
object CanvasCache {

    private const val CACHE_LIMIT_BYTES = 150L * 1024 * 1024

    @Volatile
    private var cache: SimpleCache? = null

    @Volatile
    private var cacheDirectory: File? = null

    /** Opened once per process after [AudioCache.init], sharing one SQLite database provider. */
    fun init(context: Context) {
        if (cache != null) return
        val dir = File(context.applicationContext.cacheDir, "canvas")
        cacheDirectory = dir
        cache = runCatching {
            SimpleCache(
                dir,
                LeastRecentlyUsedCacheEvictor(CACHE_LIMIT_BYTES),
                AudioCache.databaseProvider(context),
            )
        }.onFailure {
            Log.w("CanvasCache", "Failed to initialize canvas SimpleCache, falling back to streaming", it)
        }.getOrNull()
    }

    /** Removes all cached canvas clips (preserving the active [SimpleCache] instance). */
    fun clear() {
        val active = cache
        if (active != null) {
            runCatching {
                active.keys.toList().forEach { key ->
                    runCatching { active.removeResource(key) }
                }
            }
        } else {
            runCatching { cacheDirectory?.deleteRecursively() }
        }
    }

    /**
     * [upstream] wrapped so direct MP4 clips are cached on disk while HLS
     * manifests and segments stream straight through [upstream].
     */
    fun dataSourceFactory(upstream: DataSource.Factory): DataSource.Factory {
        val activeCache = cache ?: return upstream
        val cachedFactory = CacheDataSource.Factory()
            .setCache(activeCache)
            .setUpstreamDataSourceFactory(upstream)
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
        return DataSource.Factory {
            BypassHlsDataSource(
                cached = cachedFactory.createDataSource(),
                direct = upstream.createDataSource(),
            )
        }
    }

    private fun shouldBypassCache(uri: Uri): Boolean {
        val raw = uri.toString().lowercase(Locale.ROOT)
        val path = (uri.path ?: raw.substringBefore('?')).lowercase(Locale.ROOT)
        return path.endsWith(".m3u8") ||
            path.endsWith(".m3u") ||
            path.endsWith(".ts") ||
            path.endsWith(".m4s") ||
            path.endsWith(".cmfv") ||
            raw.contains("itunes.apple.com") ||
            raw.contains("mvod")
    }

    private class BypassHlsDataSource(
        private val cached: DataSource,
        private val direct: DataSource,
    ) : DataSource {
        private var delegate: DataSource? = null

        override fun addTransferListener(transferListener: TransferListener) {
            cached.addTransferListener(transferListener)
            direct.addTransferListener(transferListener)
        }

        override fun open(dataSpec: DataSpec): Long {
            val chosen = if (shouldBypassCache(dataSpec.uri)) direct else cached
            delegate = chosen
            return chosen.open(dataSpec)
        }

        override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
            delegate?.read(buffer, offset, length) ?: -1

        override fun getUri(): Uri? = delegate?.uri

        override fun getResponseHeaders(): Map<String, List<String>> =
            delegate?.responseHeaders ?: emptyMap()

        override fun close() {
            val current = delegate
            delegate = null
            current?.close()
        }
    }
}
