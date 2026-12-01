package com.music.bitchord.ui.components

import com.music.bitchord.data.ReleaseMetadata
import com.music.bitchord.data.ReleaseMetadataRepository
import com.music.bitchord.data.SongInfo
import com.music.bitchord.data.SongInfoRepository
import com.music.bitchord.data.model.Song
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap

data class LoadedSongCredits(
    val songInfo: SongInfo,
    val releaseMetadata: ReleaseMetadata?,
) {
    val resolvedReleaseDate: String?
        get() = releaseMetadata?.releaseDateFr?.takeIf { it.isNotBlank() }
            ?: songInfo.releaseDate?.takeIf { it.isNotBlank() }
            ?: songInfo.releaseYear?.takeIf { it.isNotBlank() }
}

/**
 * Coordinates complete, deduplicated loading of song credits + release metadata
 * so [SongCreditsSheet] never opens in a half-loaded state and both [SongCreditsSheet]
 * and [SongInfoDialog] always share identical release dates.
 */
object SongCreditsLoader {
    private val preloadScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val cache = ConcurrentHashMap<String, LoadedSongCredits>()
    private val inFlight = ConcurrentHashMap<String, CompletableDeferred<LoadedSongCredits>>()

    fun cached(videoId: String): LoadedSongCredits? = cache[videoId]

    fun clearCache() {
        cache.clear()
    }

    fun preload(song: Song) {
        if (song.localUri != null || song.videoId.isBlank()) return
        if (cache.containsKey(song.videoId) || inFlight.containsKey(song.videoId)) return
        preloadScope.launch {
            runCatching { load(song) }
        }
    }

    suspend fun load(song: Song): LoadedSongCredits {
        val id = song.videoId
        if (id.isNotBlank()) {
            cache[id]?.let { return it }
            val created = CompletableDeferred<LoadedSongCredits>()
            val existing = inFlight.putIfAbsent(id, created)
            if (existing != null) return existing.await()

            return try {
                val loaded = fetch(song)
                if (!loaded.songInfo.failed || loaded.songInfo.credits.isNotEmpty() || loaded.resolvedReleaseDate != null) {
                    if (cache.size > 150) cache.clear()
                    cache[id] = loaded
                }
                created.complete(loaded)
                loaded
            } catch (t: Throwable) {
                created.completeExceptionally(t)
                throw t
            } finally {
                inFlight.remove(id, created)
            }
        }
        return fetch(song)
    }

    private suspend fun fetch(song: Song): LoadedSongCredits {
        val info = SongInfoRepository.load(song)
        val releaseMeta = ReleaseMetadataRepository.forSong(
            title = song.title,
            artist = song.artist,
            album = info.album ?: song.albumName,
            preferredIsoDate = info.releaseDate,
        )
        val formattedDate = releaseMeta?.releaseDateFr?.takeIf { it.isNotBlank() }
            ?: info.releaseDate?.let { ReleaseMetadataRepository.parseIsoToMetadata(it, null, null)?.releaseDateFr }
            ?: info.releaseYear
        return LoadedSongCredits(
            songInfo = info.copy(releaseDate = formattedDate ?: info.releaseDate),
            releaseMetadata = releaseMeta,
        )
    }
}
