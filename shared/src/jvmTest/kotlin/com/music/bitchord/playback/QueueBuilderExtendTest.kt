package com.music.bitchord.playback

import com.music.bitchord.data.SongInfoParser
import com.music.bitchord.data.model.Song
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class QueueBuilderExtendTest {
    private fun song(id: String, title: String, artist: String = "Artist") =
        Song(videoId = id, title = title, artist = artist, thumbnailUrl = null)

    private fun video(id: String, title: String, artist: String = "Artist") =
        song(id, title, artist).copy(isVideo = true)

    @Test
    fun extendFallsBackToVideosWhenSongsAreAllAlreadyQueued() {
        val existing = listOf(song("s1", "Track One", "A"))
        val candidates = listOf(
            song("s1", "Track One", "A"),
            video("v2", "Track Two Video", "B"),
        )
        val result = QueueBuilder.extend(existing, candidates, limit = 10, preferVideos = false)
        assertEquals(listOf("v2"), result.map { it.videoId })
    }

    @Test
    fun extendRelaxesArtistLimitBeforeReturningEmpty() {
        val existing = listOf(song("s0", "Seed", "SameArtist"))
        val candidates = listOf(
            song("s1", "Track 1", "SameArtist"),
            song("s2", "Track 2", "SameArtist"),
            song("s3", "Track 3", "SameArtist"),
        )
        // Only same-artist candidates exist; first pass yields s1 (SEED_ARTIST_LIMIT=1), not empty.
        val first = QueueBuilder.extend(existing, candidates, limit = 5)
        assertTrue(first.isNotEmpty())
        assertEquals("s1", first.first().videoId)

        // When SEED_ARTIST_LIMIT would block after already seeding from SameArtist in existing:
        val second = QueueBuilder.extend(existing + song("s1", "Track 1", "Other"), listOf(
            song("s2", "Track 2", "Other"),
        ), limit = 5)
        assertEquals(listOf("s2"), second.map { it.videoId })
    }

    @Test
    fun songInfoParserExtractsDescriptionCredits() {
        val html = """
            <script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"abcdefghijk","viewCount":"100","title":"Test","shortDescription":"Provided to YouTube by Label\nProducer: Metro Boomin\nComposer: Jacques Webster, Leland Wayne\nLyricist: Jacques Webster\nReleased on: 2024-05-12"}};</script>
            <script>var ytInitialData = {};</script>
        """.trimIndent()
        val parsed = SongInfoParser.parse(html, "abcdefghijk")
        assertEquals("2024-05-12", parsed.releaseDate)
        assertEquals(listOf("Metro Boomin"), parsed.credits.first { it.role.equals("Producer", ignoreCase = true) }.names)
        assertEquals(listOf("Jacques Webster", "Leland Wayne"), parsed.credits.first { it.role.equals("Composer", ignoreCase = true) }.names)
        assertEquals(listOf("Jacques Webster"), parsed.credits.first { it.role.equals("Lyricist", ignoreCase = true) }.names)
    }
}
