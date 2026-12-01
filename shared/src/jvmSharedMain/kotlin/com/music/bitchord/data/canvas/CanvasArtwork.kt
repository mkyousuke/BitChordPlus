package com.music.bitchord.data.canvas

import java.text.Normalizer
import java.util.Locale

/**
 * Which provider a clip came from — read in one place, by
 * [CanvasArtworkPlayer][com.music.bitchord.ui.player.CanvasArtworkPlayer]'s
 * caller, to decide whether the backdrop should keep re-tinting itself off
 * the clip as it loops rather than settling on its first frame. See that
 * call site for why Spotify's Canvas gets the periodic re-tint and the other
 * three don't.
 */
enum class CanvasSource { SPOTIFY, APPLE, OTHER }

/**
 * A looping video that stands in for a track's cover art — what Spotify calls
 * a Canvas and Apple calls motion artwork.
 *
 * [url] is what the player mounts; [fallbackUrl] is tried once if that errors,
 * which is how the Apple provider hands over a second rendition of the same
 * clip when the preferred one won't decode. The three metadata fields are not
 * decoration: providers search by free text and will happily return the wrong
 * album's clip, so [matches] re-checks the answer against what's playing.
 */
data class CanvasArtwork(
    val url: String,
    val fallbackUrl: String? = null,
    val title: String? = null,
    val artist: String? = null,
    val album: String? = null,
    val source: CanvasSource = CanvasSource.OTHER,
    /**
     * The same clip framed 3:4, when the provider has one. Only the phone
     * player takes it (it runs the clip under the whole screen); everywhere
     * else keeps the square [url].
     */
    val portraitUrl: String? = null,
) {
    /**
     * Whether this clip really belongs to the track we asked about.
     *
     * Title and artists must match exactly once punctuation, case and accents
     * are stripped — a near miss here is a different song by the same artist,
     * which is the one failure mode users notice. The album is only held to
     * that standard when both sides know it: BitChord resolves a track's album
     * asynchronously after the player opens, and a track queued from search
     * may never get one, so requiring it outright would mean no canvas at all
     * for most of a session.
     */
    fun matches(
        wantTitle: String,
        wantArtist: String,
        wantAlbum: String?,
        strict: Boolean = true,
    ): Boolean {
        if (!url.startsWith("http://", ignoreCase = true) && !url.startsWith("https://", ignoreCase = true)) {
            return false
        }
        val cleanTitle = wantTitle.trim()
        val cleanArtist = wantArtist.trim()
        if (strict) {
            if (cleanTitle.isNotBlank() && title.isNullOrBlank()) return false
            if (cleanArtist.isNotBlank() && artist.isNullOrBlank()) return false
        }

        val titleOk = title == null || cleanTitle.isBlank() ||
            title.normalizeForMatch() == cleanTitle.normalizeForMatch()

        val variantOk = !strict || variantTags(cleanTitle) == variantTags(title.orEmpty())

        val titleArtists = splitArtists(cleanArtist)
        val ourArtists = splitArtists(artist.orEmpty())
        val artistOk = artist == null || cleanArtist.isBlank() ||
            (titleArtists.isNotEmpty() && ourArtists.isNotEmpty() &&
                (!strict || ourArtists.any { it == titleArtists.first() }) &&
                titleArtists.all { want -> ourArtists.any { it == want } })

        val normGotAlbum = album?.normalizeAlbumForMatch().orEmpty()
        val normWantAlbum = wantAlbum?.normalizeAlbumForMatch().orEmpty()
        val albumOk = normGotAlbum.isEmpty() || normWantAlbum.isEmpty() ||
            normGotAlbum == normWantAlbum

        return titleOk && variantOk && artistOk && albumOk
    }
}

private val EDITION_SUFFIX = Regex(
    """\b(?:deluxe|expanded|remaster(?:ed)?|anniversary|special|standard|complete|edition|version|bonus tracks?)\b""",
    RegexOption.IGNORE_CASE,
)

private val VARIANT_TAG_PATTERNS = listOf(
    "remix" to Regex("""\bremix\b""", RegexOption.IGNORE_CASE),
    "live" to Regex("""\blive\b""", RegexOption.IGNORE_CASE),
    "acoustic" to Regex("""\b(?:acoustic|acoustique|unplugged)\b""", RegexOption.IGNORE_CASE),
    "instrumental" to Regex("""\b(?:instrumental|karaoke)\b""", RegexOption.IGNORE_CASE),
    "spedup" to Regex("""\b(?:sped\s*up|speed\s*up|nightcore)\b""", RegexOption.IGNORE_CASE),
    "slowed" to Regex("""\b(?:slowed|reverb)\b""", RegexOption.IGNORE_CASE),
    "demo" to Regex("""\bdemo\b""", RegexOption.IGNORE_CASE),
    "acapella" to Regex("""\ba\s*cappella\b|\bacapella\b""", RegexOption.IGNORE_CASE),
)

private fun variantTags(raw: String): Set<String> = buildSet {
    for ((tag, regex) in VARIANT_TAG_PATTERNS) {
        if (regex.containsMatchIn(raw)) add(tag)
    }
}

private fun String.normalizeAlbumForMatch(): String =
    normalizeForMatch()
        .replace(EDITION_SUFFIX, " ")
        .replace(Regex("\\s+"), " ")
        .trim()

/**
 * Case, accents and punctuation all differ between YouTube Music, Apple and
 * Tidal for the same release — "Beyoncé - CRAZY IN LOVE (feat. JAY-Z)" against
 * "Beyonce Crazy in Love feat Jay Z". Fold all three away before comparing.
 */
fun String.normalizeForMatch(): String =
    Normalizer.normalize(this, Normalizer.Form.NFD)
        .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
        .lowercase(Locale.ROOT)
        .replace(Regex("[^a-z0-9\\s]"), " ")
        .replace(Regex("\\s+"), " ")
        .trim()

/**
 * One credit string into its individual artists. Every service picks its own
 * separator — commas, ampersands, "feat.", a bare "x" between collaborators —
 * so comparing the joined strings would fail on formatting alone.
 */
fun splitArtists(raw: String): List<String> =
    raw.split(ARTIST_SEPARATORS)
        .map { it.normalizeForMatch() }
        .filter { it.isNotBlank() }

private val ARTIST_SEPARATORS = Regex(
    "(?:\\s*,\\s*|\\s*&\\s*|\\s+×\\s+|\\s+x\\s+|\\bfeat\\.?\\b|\\bft\\.?\\b|\\bfeaturing\\b|\\bwith\\b)",
    RegexOption.IGNORE_CASE,
)
