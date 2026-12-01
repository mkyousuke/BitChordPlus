package com.music.bitchord.plus

import com.music.bitchord.data.LikeState
import com.music.bitchord.data.OfflinePlaylists
import com.music.bitchord.data.YtMusicRepository
import com.music.bitchord.data.connect.YtmConnectClient
import com.music.bitchord.data.model.LikeStatus
import com.music.bitchord.data.model.Song
import com.music.bitchord.ui.MainViewModel

/**
 * Unified mobile like-status resolver & toggle helpers used across the open player,
 * song rows, three-dot menu, notification, and widget.
 */
fun Song.hasOnlineIdentity(): Boolean {
    val id = videoId
    if (id.isBlank()) return false
    return !id.startsWith("content://") &&
        !id.startsWith("file://") &&
        !id.startsWith("smb://") &&
        !id.startsWith("http://") &&
        !id.startsWith("https://")
}

fun resolveMobileSongLikeStatus(
    song: Song,
    counterpartSong: Song? = null,
    signedIn: Boolean,
    offlineLiked: Set<String> = emptySet(),
    likeStatuses: Map<String, LikeStatus> = emptyMap(),
    likedTrackKeys: Set<String> = emptySet(),
): LikeStatus {
    if (!song.hasOnlineIdentity() || !signedIn) {
        return if (song.localUri != null && song.localUri in offlineLiked) {
            LikeStatus.LIKE
        } else {
            LikeStatus.INDIFFERENT
        }
    }

    val counterparts = buildList {
        counterpartSong?.videoId?.takeIf { it.isNotBlank() && it != song.videoId }?.let(::add)
        YtMusicRepository.cachedAudioVersion(song.videoId)?.videoId?.takeIf { it.isNotBlank() && it != song.videoId }?.let(::add)
        YtMusicRepository.cachedVideoVersion(song.videoId)?.videoId?.takeIf { it.isNotBlank() && it != song.videoId }?.let(::add)
        counterpartSong?.videoId?.takeIf { it.isNotBlank() }?.let { cid ->
            YtMusicRepository.cachedAudioVersion(cid)?.videoId?.takeIf { it.isNotBlank() && it != song.videoId }?.let(::add)
            YtMusicRepository.cachedVideoVersion(cid)?.videoId?.takeIf { it.isNotBlank() && it != song.videoId }?.let(::add)
        }
    }.distinct()

    val primary = LikeState.resolveStatus(
        videoId = song.videoId,
        title = song.title,
        artist = song.artist,
        counterpartVideoIds = counterparts,
        extraStatuses = likeStatuses,
        extraLikedKeys = likedTrackKeys,
    )
    if (primary != LikeStatus.INDIFFERENT) return primary

    if (counterpartSong != null && counterpartSong !== song) {
        val secondary = LikeState.resolveStatus(
            videoId = counterpartSong.videoId,
            title = counterpartSong.title,
            artist = counterpartSong.artist,
            counterpartVideoIds = listOf(song.videoId),
            extraStatuses = likeStatuses,
            extraLikedKeys = likedTrackKeys,
        )
        if (secondary != LikeStatus.INDIFFERENT) return secondary
    }

    if (song.localUri != null &&
        song.localUri in offlineLiked &&
        !LikeState.isExplicitlyUnliked(song.videoId, song.title, song.artist)
    ) {
        return LikeStatus.LIKE
    }
    return LikeStatus.INDIFFERENT
}

fun toggleMobileSongLike(
    song: Song,
    counterpartSong: Song? = null,
    signedIn: Boolean,
    isPcTarget: Boolean,
    viewModel: MainViewModel,
) {
    if (!song.hasOnlineIdentity() || (!signedIn && song.localUri != null)) {
        OfflinePlaylists.toggleLike(song)
        return
    }
    if (isPcTarget && !signedIn) {
        YtmConnectClient.toggleLike()
        return
    }
    val newStatus = viewModel.toggleSongLike(song, counterpartSong)
    if (newStatus == LikeStatus.INDIFFERENT && song.localUri != null && OfflinePlaylists.isLiked(song)) {
        OfflinePlaylists.toggleLike(song)
    }
}
