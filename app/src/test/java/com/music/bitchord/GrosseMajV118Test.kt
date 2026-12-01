package com.music.bitchord

import com.music.bitchord.data.LikeState
import com.music.bitchord.data.ReleaseMetadata
import com.music.bitchord.data.ReleaseMetadataRepository
import com.music.bitchord.data.SpotifyStatsRepository
import com.music.bitchord.data.backup.BackupFrequency
import com.music.bitchord.data.backup.FirebaseReplayBackup
import com.music.bitchord.data.model.HomeShelf
import com.music.bitchord.data.model.LikeStatus
import com.music.bitchord.data.model.ShelfItem
import com.music.bitchord.data.model.Song
import com.music.bitchord.plus.ReleaseReminder
import com.music.bitchord.plus.UpcomingReleaseReminderManager
import com.music.bitchord.plus.resolveMobileSongLikeStatus
import com.music.bitchord.ui.applyImmediateLikedTransferState
import com.music.bitchord.ui.screens.isTouchOnFastScrollThumb
import com.music.bitchord.ui.screens.orderArtistSectionsWithLibraryShelf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class GrosseMajV118Test {

    @Test
    fun spotifyDailyCacheExpiresAtMidnightUtc() {
        assertTrue(SpotifyStatsRepository.isCacheEntryValidForUtcDay(20_000L, 20_000L))
        assertFalse(SpotifyStatsRepository.isCacheEntryValidForUtcDay(19_999L, 20_000L))
    }

    @Test
    fun firebaseBackupTargetsNextMidnightUtcAndDetectsMissedDays() {
        // 2026-11-26T22:30:00Z -> next midnight UTC is 90 minutes (5_400_000 ms) away
        val now = Instant.parse("2026-11-26T22:30:00Z")
        val delayMs = FirebaseReplayBackup.nextMidnightUtcDelayMs(BackupFrequency.DAILY, now)
        assertEquals(5_400_000L, delayMs)

        val todayUtcDay = FirebaseReplayBackup.currentUtcEpochDay(now)
        assertFalse(FirebaseReplayBackup.isBackupDueForUtcDay(todayUtcDay, BackupFrequency.DAILY, now))
        assertTrue(FirebaseReplayBackup.isBackupDueForUtcDay(todayUtcDay - 1, BackupFrequency.DAILY, now))
        assertFalse(FirebaseReplayBackup.isBackupDueForUtcDay(todayUtcDay - 5, BackupFrequency.OFF, now))
    }

    @Test
    fun releaseMetadataParsesFrenchDateAndUpcomingState() {
        val futureMeta = ReleaseMetadataRepository.parseIsoToMetadata("2030-12-25T00:00:00Z", "Copyright Label", null)!!
        assertEquals("25 décembre 2030", futureMeta.releaseDateFr)
        assertTrue(futureMeta.isUpcoming(Instant.parse("2026-11-26T12:00:00Z").toEpochMilli()))
        assertFalse(ReleaseMetadata("1 janvier 2020", null, "2020-01-01", 1577836800000L).isUpcoming(Instant.parse("2026-11-26T12:00:00Z").toEpochMilli()))
    }

    @Test
    fun artistLibraryShelfSitsBelowVideosAlbumsSinglesAndAbovePlaylists() {
        val item = ShelfItem("Item", "", null, null, "id")
        val sections = listOf(
            HomeShelf("Albums", listOf(item)),
            HomeShelf("Singles & EPs", listOf(item)),
            HomeShelf("Videos", listOf(item)),
            HomeShelf("Featured on", listOf(item)),
            HomeShelf("Fans might also like", listOf(item)),
        )
        val libShelf = HomeShelf("From your library", listOf(item))
        val ordered = orderArtistSectionsWithLibraryShelf(sections, libShelf)
        assertEquals(
            listOf("Albums", "Singles & EPs", "Videos", "From your library", "Featured on", "Fans might also like"),
            ordered.map { it.title },
        )
    }

    @Test
    fun releaseCountdownTimezoneAndReminderRespectSelectedZoneMidnight() {
        val meta = ReleaseMetadata(
            releaseDateFr = "25 décembre 2030",
            copyright = null,
            releaseDateIso = "2030-12-25",
            releaseEpochMillis = null,
        )
        val utcTarget = meta.targetEpochMillis(ZoneId.of("UTC"))!!
        val parisTarget = meta.targetEpochMillis(ZoneId.of("Europe/Paris"))!!
        val nyTarget = meta.targetEpochMillis(ZoneId.of("America/New_York"))!!
        // In winter: Paris is UTC+1 (3600s earlier), New York is UTC-5 (18000s later)
        assertEquals(utcTarget - 3_600_000L, parisTarget)
        assertEquals(utcTarget + 18_000_000L, nyTarget)

        val reminder = ReleaseReminder(
            browseId = "MPREb_test",
            title = "Test Album",
            artist = "Artist",
            releaseDateIso = "2030-12-25",
        )
        assertEquals(parisTarget, UpcomingReleaseReminderManager.computeTargetEpochMs("2030-12-25", ZoneId.of("Europe/Paris")))
        assertFalse(UpcomingReleaseReminderManager.isDue(reminder, parisTarget - 1L, ZoneId.of("Europe/Paris")))
        assertTrue(UpcomingReleaseReminderManager.isDue(reminder, parisTarget, ZoneId.of("Europe/Paris")))
    }

    @Test
    fun fastScrollbarOnlyActivatesWhenTouchLandsOnVisibleThumb() {
        val width = 60f
        val thumbTop = 200f
        val thumbHeight = 120f
        val hitWidth = 48f
        val vPad = 16f

        // Direct hit inside the thumb when visible -> true
        assertTrue(
            isTouchOnFastScrollThumb(
                touchX = 40f,
                touchY = 250f,
                containerWidthPx = width,
                thumbTopPx = thumbTop,
                thumbHeightPx = thumbHeight,
                hitWidthPx = hitWidth,
                verticalPadPx = vPad,
                thumbInteractive = true,
            ),
        )
        // Right edge outside thumb vertical bounds (e.g. tapping ⋯ row above or below thumb) -> false
        assertFalse(
            isTouchOnFastScrollThumb(
                touchX = 45f,
                touchY = 120f,
                containerWidthPx = width,
                thumbTopPx = thumbTop,
                thumbHeightPx = thumbHeight,
                hitWidthPx = hitWidth,
                verticalPadPx = vPad,
                thumbInteractive = true,
            ),
        )
        assertFalse(
            isTouchOnFastScrollThumb(
                touchX = 45f,
                touchY = 400f,
                containerWidthPx = width,
                thumbTopPx = thumbTop,
                thumbHeightPx = thumbHeight,
                hitWidthPx = hitWidth,
                verticalPadPx = vPad,
                thumbInteractive = true,
            ),
        )
        // Hidden / stationary scrollbar never intercepts taps even inside bounds -> false
        assertFalse(
            isTouchOnFastScrollThumb(
                touchX = 45f,
                touchY = 250f,
                containerWidthPx = width,
                thumbTopPx = thumbTop,
                thumbHeightPx = thumbHeight,
                hitWidthPx = hitWidth,
                verticalPadPx = vPad,
                thumbInteractive = false,
            ),
        )
    }

    @Test
    fun playlistTransferIntoLikedSyncsAllStarsAndDeduplicates() {
        LikeState.clear()
        val existingSong = Song("oldId123456", "Already Liked", "Artist A", thumbnailUrl = null)
        val transferredSong = Song("newId123456", "Transferred Hit", "Artist B", thumbnailUrl = null)
        val merged = applyImmediateLikedTransferState(
            transferred = listOf(transferredSong, existingSong),
            existing = listOf(existingSong),
        )
        assertEquals(listOf("newId123456", "oldId123456"), merged.map { it.videoId })

        val resolvedDirect = resolveMobileSongLikeStatus(
            song = transferredSong,
            signedIn = true,
            offlineLiked = emptySet(),
            likeStatuses = LikeState.overrides.value,
            likedTrackKeys = LikeState.likedTrackKeys.value,
        )
        assertEquals(LikeStatus.LIKE, resolvedDirect)

        // Audio/video counterpart with a different videoId but same normalized title + artist
        val counterpart = Song("altId999999", "Transferred Hit", "Artist B", thumbnailUrl = null)
        val resolvedCounterpart = resolveMobileSongLikeStatus(
            song = counterpart,
            signedIn = true,
            offlineLiked = emptySet(),
            likeStatuses = LikeState.overrides.value,
            likedTrackKeys = LikeState.likedTrackKeys.value,
        )
        assertEquals(LikeStatus.LIKE, resolvedCounterpart)
        LikeState.clear()
    }
}
