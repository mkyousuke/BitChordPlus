package com.music.bitchord.data.canvas

import android.content.Context
import android.net.Uri
import com.music.bitchord.data.DebugLog as Log
import com.music.bitchord.data.Http
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.settings.AppSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.io.File

/**
 * Persistent on-device store for downloaded Spotify Canvas / animated canvas `.mp4` videos.
 *
 * When [AppSettings.downloadSpotifyCanvas] is enabled, downloading a track also resolves and saves
 * its `.mp4` Canvas clip to `files/offline_canvas/<videoId>.mp4`. When playing offline (or online),
 * [CanvasRepository] checks this store first so downloaded songs play their Canvas without any
 * network request.
 */
object OfflineCanvasStore {

    private const val TAG = "OfflineCanvasStore"
    private const val DIR_NAME = "offline_canvas"

    @Volatile
    private var canvasDir: File? = null

    fun init(context: Context) {
        if (canvasDir != null) return
        canvasDir = File(context.applicationContext.filesDir, DIR_NAME).apply { mkdirs() }
    }

    private fun fileFor(videoId: String): File? {
        if (videoId.isBlank()) return null
        val dir = canvasDir ?: return null
        val safeId = videoId.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        return File(dir, "$safeId.mp4")
    }

    fun hasOfflineCanvas(videoId: String): Boolean {
        val f = fileFor(videoId) ?: return false
        return f.exists() && f.length() > 1024L
    }

    fun localCanvasFor(song: Song): CanvasArtwork? {
        if (AppSettings.disableSpotifyCanvas.value) return null
        val f = fileFor(song.videoId) ?: return null
        if (!f.exists() || f.length() <= 1024L) return null
        return CanvasArtwork(
            url = Uri.fromFile(f).toString(),
            title = song.title,
            artist = song.artist,
            album = song.albumName,
            source = CanvasSource.SPOTIFY,
        )
    }

    suspend fun downloadForSong(song: Song) = withContext(Dispatchers.IO) {
        if (!AppSettings.downloadSpotifyCanvas.value || AppSettings.disableSpotifyCanvas.value) return@withContext
        if (song.videoId.isBlank()) return@withContext
        val target = fileFor(song.videoId) ?: return@withContext
        if (target.exists() && target.length() > 1024L) return@withContext

        val resolved = runCatching { CanvasRepository.resolveDownloadableMp4Canvas(song) }.getOrNull()
            ?: return@withContext
        val url = resolved.url
        if (!url.startsWith("http", ignoreCase = true)) return@withContext

        val tmp = File(target.parentFile, "${target.name}.tmp")
        runCatching {
            val req = Request.Builder().url(url).build()
            Http.client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use
                val body = resp.body ?: return@use
                body.byteStream().use { input ->
                    tmp.outputStream().use { output ->
                        input.copyTo(output)
                    }
                }
            }
            if (tmp.exists() && tmp.length() > 1024L) {
                if (target.exists()) target.delete()
                tmp.renameTo(target)
                Log.d(TAG, "saved offline canvas for ${song.title} (${song.videoId})")
            } else {
                tmp.delete()
            }
        }.onFailure {
            tmp.delete()
            Log.d(TAG, "failed to download canvas for ${song.videoId}: ${it.message}")
        }
    }

    fun delete(videoId: String) {
        runCatching {
            fileFor(videoId)?.takeIf { it.exists() }?.delete()
        }
    }

    fun deleteAll() {
        runCatching {
            canvasDir?.listFiles()?.forEach { it.delete() }
        }
    }
}
