package com.music.bitchord.data.stats

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BackupCompatibilityTest {

    @Test
    fun parsesDesktopExportBackupFile() {
        val raw = """
            {
              "app": "bitchord",
              "version": 1,
              "versionName": "4.0.6-desktop",
              "exportedAt": "2026-11-24T20:00:00.000Z",
              "settings": {},
              "listening": [
                {
                  "version": 1,
                  "month": "2026-11",
                  "tracks": [
                    {
                      "id": "dQw4w9WgXcQ",
                      "title": "Song One",
                      "artist": "Artist A",
                      "ms": 180000,
                      "plays": 2
                    }
                  ],
                  "artists": [
                    { "name": "Artist A", "ms": 180000, "plays": 2 }
                  ],
                  "albums": [],
                  "hours": [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,180000,0,0,0],
                  "days": { "24": 180000 }
                }
              ],
              "localListening": [
                {
                  "version": 1,
                  "month": "2026-11",
                  "tracks": [
                    {
                      "id": "pcOnlyTrack",
                      "title": "PC Song",
                      "artist": "Artist B",
                      "ms": 90000,
                      "plays": 1
                    }
                  ],
                  "artists": [],
                  "albums": [],
                  "hours": [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,90000,0,0,0],
                  "days": { "24": 90000 }
                }
              ]
            }
        """.trimIndent()

        val parsed = Backup.parseBackupPayload(raw, fallbackMonth = "2026-11")
        assertEquals("4.0.6-desktop", parsed.versionName)
        assertTrue(parsed.settings.isEmpty())
        assertEquals(1, parsed.listening.size)
        assertEquals("2026-11", parsed.listening.first().month)
        assertEquals("dQw4w9WgXcQ", parsed.listening.first().tracks.first().id)
        assertEquals("pcOnlyTrack", parsed.localListening.first().tracks.first().id)
    }

    @Test
    fun parsesLegacyDesktopSummaryJson() {
        val raw = """
            {
              "period": "all",
              "totalSeconds": 300,
              "totalPlays": 2,
              "hours": [0,0,0,0,0,0,0,0,0,0,0,0,0,0,300,0,0,0,0,0,0,0,0,0],
              "last14Days": [
                { "date": "2026-11-24", "seconds": 300, "plays": 2 }
              ],
              "topTracks": [
                {
                  "id": "abc123",
                  "title": "Legacy Song",
                  "artists": [{ "name": "Legacy Artist", "id": "UC123" }],
                  "album": { "name": "Legacy Album", "id": "MPRE1" },
                  "thumbs": [{ "url": "https://example.com/a.jpg" }],
                  "seconds": 300,
                  "plays": 2,
                  "lastPlayedAt": 1700000000000
                }
              ],
              "topArtists": [
                { "name": "Legacy Artist", "id": "UC123", "seconds": 300, "plays": 2 }
              ],
              "topAlbums": [
                { "title": "Legacy Album", "artist": "Legacy Artist", "albumId": "MPRE1", "seconds": 300, "plays": 2 }
              ]
            }
        """.trimIndent()

        val parsed = Backup.parseBackupPayload(raw, fallbackMonth = "2026-11")
        assertEquals(1, parsed.listening.size)
        val bucket = parsed.listening.first()
        assertEquals("2026-11", bucket.month)
        assertEquals(1, bucket.tracks.size)
        assertEquals(300_000L, bucket.tracks.first().ms)
        assertEquals(2, bucket.tracks.first().plays)
        assertEquals(300_000L, bucket.hours[14])
        assertEquals(300_000L, bucket.days[24])
    }

    @Test(expected = IllegalStateException::class)
    fun rejectsUnrelatedJson() {
        Backup.parseBackupPayload("""{"hello": "world"}""", fallbackMonth = "2026-11")
    }
}
