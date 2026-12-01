package com.music.bitchord.data

import android.content.Context
import com.music.bitchord.data.settings.AppSettings
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.Request
import java.io.File
import java.net.URLEncoder
import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

data class ReleaseMetadata(
    val releaseDateFr: String?,
    val copyright: String?,
    val releaseDateIso: String? = null,
    val releaseEpochMillis: Long? = null,
    val artworkUrlSquare: String? = null,
) {
    fun targetEpochMillis(
        zoneId: ZoneId = AppSettings.resolvedReleaseCountdownZoneId(),
    ): Long? {
        val datePart = releaseDateIso?.trim()?.substringBefore('T')
        if (datePart != null && Regex("""^\d{4}-\d{2}-\d{2}$""").matches(datePart)) {
            return runCatching {
                LocalDate.parse(datePart).atStartOfDay(zoneId).toInstant().toEpochMilli()
            }.getOrNull() ?: releaseEpochMillis
        }
        return releaseEpochMillis
    }

    fun isUpcoming(
        nowMs: Long = System.currentTimeMillis(),
        zoneId: ZoneId = AppSettings.resolvedReleaseCountdownZoneId(),
    ): Boolean {
        val target = targetEpochMillis(zoneId) ?: return false
        return target > nowMs
    }
}

/**
 * Fetches accurate release dates (formatted in French, e.g. "2 novembre 2018"),
 * ISO dates & release epochs (for upcoming countdowns), square artwork URLs,
 * and copyright lines across iTunes, Deezer, MusicBrainz and Spotify.
 */
object ReleaseMetadataRepository {
    private const val CACHE_FILE_NAME = "release_metadata_cache_v2.json"
    private const val MUSICBRAINZ_UA = "BitChord/1.18 (Android; +https://github.com/kushagrasinghx/BitChord)"
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val MISSING = ReleaseMetadata(null, null)

    private val albumCache = ConcurrentHashMap<String, ReleaseMetadata>()
    private val songCache = ConcurrentHashMap<String, ReleaseMetadata>()
    private val inFlightAlbums = ConcurrentHashMap<String, CompletableDeferred<ReleaseMetadata?>>()
    private val inFlightSongs = ConcurrentHashMap<String, CompletableDeferred<ReleaseMetadata?>>()

    private val frDayFormatter = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.FRENCH)
    private val frMonthFormatter = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.FRENCH)

    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val persistQueued = AtomicBoolean(false)

    @Volatile
    private var cacheFile: File? = null

    private val fastClient by lazy {
        Http.client.newBuilder()
            .callTimeout(3500, TimeUnit.MILLISECONDS)
            .build()
    }

    private val NOISE_SUFFIX_REGEX = Regex(
        """\s*[\(\[]\s*(?:official\s*(?:music\s*)?video|official\s*audio|audio|lyrics?|clip(?:\s*officiel)?|visualizer|topic|hd|4k|hq|video|music\s*video|live\s*performance|explicit|clean)[^\)\]]*[\)\]]""",
        RegexOption.IGNORE_CASE,
    )
    private val COMPILATION_TITLE_REGEX = Regex(
        """\b(?:greatest\s+hits|best\s+of|ultimate\s+collection|anthology|platinum\s+hits|now\s+that'?s\s+what|100\s+hits|karaoke|tribute\s+to|top\s+\d+|super\s+hits| essential)\b""",
        RegexOption.IGNORE_CASE,
    )
    private val TRIBUTE_ARTIST_REGEX = Regex(
        """\b(?:karaoke|tribute|cover\s+band|made\s+famous\s+by|instrumental\s+players|lullaby)\b""",
        RegexOption.IGNORE_CASE,
    )
    private val DIACRITICS_REGEX = Regex("\\p{InCombiningDiacriticalMarks}+")

    fun init(context: Context) {
        val file = File(context.applicationContext.filesDir, CACHE_FILE_NAME)
        cacheFile = file
        loadFromDisk(file)
    }

    fun clearCache() {
        albumCache.clear()
        songCache.clear()
        cacheFile?.delete()
    }

    suspend fun forAlbum(
        title: String,
        artist: String?,
        fallbackYear: String? = null,
        preferredIsoDate: String? = null,
    ): ReleaseMetadata? {
        val cleanTitle = cleanQueryTitle(title)
        if (cleanTitle.isEmpty()) return null
        val cleanArtist = artist?.trim().orEmpty()
        val key = "${normalizeMatch(cleanTitle)}|${normalizeMatch(cleanArtist)}|${fallbackYear.orEmpty()}"
        albumCache[key]?.let { cached ->
            if (cached === MISSING) return null
            if (!cached.releaseDateFr.isNullOrBlank()) return cached
        }

        return deduplicate(inFlightAlbums, key) {
            resolveAlbumMetadata(
                cleanTitle = cleanTitle,
                rawTitle = title.trim(),
                artist = cleanArtist.takeIf { it.isNotEmpty() },
                fallbackYear = fallbackYear?.trim()?.takeIf { it.matches(Regex("\\d{4}")) },
                preferredIsoDate = preferredIsoDate,
            ).also { res ->
                if (res != null) {
                    albumCache[key] = res
                    schedulePersist(isSong = false)
                } else {
                    albumCache[key] = MISSING
                }
            }
        }
    }

    suspend fun forSong(
        title: String,
        artist: String,
        album: String? = null,
        preferredIsoDate: String? = null,
    ): ReleaseMetadata? {
        val cleanTitle = cleanQueryTitle(title)
        if (cleanTitle.isEmpty()) return null
        val cleanArtist = artist.trim()
        val key = "${normalizeMatch(cleanTitle)}|${normalizeMatch(cleanArtist)}|${normalizeMatch(album.orEmpty())}"
        songCache[key]?.let { cached ->
            if (cached === MISSING && preferredIsoDate.isNullOrBlank()) return null
            if (cached !== MISSING && !cached.releaseDateFr.isNullOrBlank()) return cached
        }

        return deduplicate(inFlightSongs, key) {
            resolveSongMetadata(
                cleanTitle = cleanTitle,
                rawTitle = title.trim(),
                artist = cleanArtist,
                album = album?.trim()?.takeIf { it.isNotEmpty() },
                preferredIsoDate = preferredIsoDate,
            ).also { res ->
                if (res != null) {
                    songCache[key] = res
                    schedulePersist(isSong = true)
                } else {
                    songCache[key] = MISSING
                }
            }
        }
    }

    private suspend fun resolveAlbumMetadata(
        cleanTitle: String,
        rawTitle: String,
        artist: String?,
        fallbackYear: String?,
        preferredIsoDate: String?,
    ): ReleaseMetadata? = coroutineScope {
        val preferredMeta = parseIsoToMetadata(preferredIsoDate, copyright = null, artwork = null)
        val query = listOfNotNull(cleanTitle, primaryArtist(artist)).joinToString(" ")

        // 1. iTunes FR + US (best for release dates, copyright labels, and 600x600 square covers)
        val itunes = runCatching {
            queryItunes(
                term = query,
                entity = "album",
                expectedTitle = cleanTitle,
                expectedArtist = artist,
                expectedAlbum = null,
                fallbackYear = fallbackYear,
                country = "FR",
            ) ?: queryItunes(
                term = query,
                entity = "album",
                expectedTitle = cleanTitle,
                expectedArtist = artist,
                expectedAlbum = null,
                fallbackYear = fallbackYear,
                country = "US",
            ) ?: if (rawTitle != cleanTitle) {
                queryItunes(
                    term = listOfNotNull(rawTitle, primaryArtist(artist)).joinToString(" "),
                    entity = "album",
                    expectedTitle = cleanTitle,
                    expectedArtist = artist,
                    expectedAlbum = null,
                    fallbackYear = fallbackYear,
                    country = "FR",
                )
            } else null
        }.getOrNull()

        var merged = mergeMetadata(preferredMeta, itunes)

        // 2. Spotify fallback when date is still missing or lacks day precision
        if ((merged?.releaseDateIso == null || merged.releaseDateIso.length < 10) &&
            AppSettings.spotifySpdcToken.value.isNotBlank()
        ) {
            val spotifyDate = withTimeoutOrNull(3_000L) {
                runCatching { SpotifyStatsRepository.albumReleaseDate(cleanTitle, artist) }.getOrNull()
            }?.takeIf { it.isNotBlank() }
            if (spotifyDate != null) {
                val parsed = parseFrenchOrIsoDate(spotifyDate)
                merged = mergeMetadata(
                    merged,
                    ReleaseMetadata(
                        releaseDateFr = spotifyDate,
                        copyright = null,
                        releaseDateIso = parsed?.first,
                        releaseEpochMillis = parsed?.second,
                    ),
                )
            }
        }

        // 3. Deezer fallback (great for French & European releases + exact release_date YYYY-MM-DD + label)
        if (merged?.releaseDateIso == null || merged.releaseDateIso.length < 10) {
            val deezer = withTimeoutOrNull(3_000L) {
                queryDeezerAlbum(cleanTitle, artist, fallbackYear)
            }
            merged = mergeMetadata(merged, deezer)
        }

        // 4. MusicBrainz release-group fallback
        if (merged?.releaseDateFr.isNullOrBlank()) {
            val mb = withTimeoutOrNull(3_500L) {
                queryMusicBrainzAlbum(cleanTitle, artist)
            }
            merged = mergeMetadata(merged, mb)
        }

        // 5. Fallback year so album dates never display blank when a year is known
        if (merged?.releaseDateFr.isNullOrBlank() && fallbackYear != null) {
            merged = (merged ?: ReleaseMetadata(fallbackYear, null)).copy(
                releaseDateFr = fallbackYear,
                releaseDateIso = fallbackYear,
            )
        }

        merged
    }

    private suspend fun resolveSongMetadata(
        cleanTitle: String,
        rawTitle: String,
        artist: String,
        album: String?,
        preferredIsoDate: String?,
    ): ReleaseMetadata? = coroutineScope {
        val preferredMeta = parseIsoToMetadata(preferredIsoDate, copyright = null, artwork = null)
        val primary = primaryArtist(artist)
        val query = listOfNotNull(cleanTitle, primary).joinToString(" ")

        // 1. iTunes song search (FR then US)
        val itunes = runCatching {
            queryItunes(
                term = query,
                entity = "song",
                expectedTitle = cleanTitle,
                expectedArtist = artist,
                expectedAlbum = album,
                fallbackYear = null,
                country = "FR",
            ) ?: queryItunes(
                term = query,
                entity = "song",
                expectedTitle = cleanTitle,
                expectedArtist = artist,
                expectedAlbum = album,
                fallbackYear = null,
                country = "US",
            )
        }.getOrNull()

        var merged = mergeMetadata(preferredMeta, itunes)

        // 2. If preferred YouTube description ("Released on:") gave exact ISO date, it wins over re-issues;
        // otherwise cross-check Deezer when missing day/month or missing completely.
        if (merged?.releaseDateIso == null || merged.releaseDateIso.length < 10) {
            val deezer = withTimeoutOrNull(3_000L) {
                queryDeezerTrack(cleanTitle, artist, album)
            }
            merged = mergeMetadata(merged, deezer)
        }

        // 3. Album lookup fallback if track belongs to a known album and date is still missing
        if (merged?.releaseDateFr.isNullOrBlank() && !album.isNullOrBlank()) {
            val fromAlbum = forAlbum(album, primary)
            merged = mergeMetadata(merged, fromAlbum)
        }

        // 4. MusicBrainz recording fallback
        if (merged?.releaseDateFr.isNullOrBlank()) {
            val mb = withTimeoutOrNull(3_500L) {
                queryMusicBrainzRecording(cleanTitle, primary)
            }
            merged = mergeMetadata(merged, mb)
        }

        // 5. Fallback with raw title on iTunes if cleaned title was too short
        if (merged?.releaseDateFr.isNullOrBlank() && rawTitle != cleanTitle && rawTitle.isNotBlank()) {
            val retry = runCatching {
                queryItunes(
                    term = listOfNotNull(rawTitle, primary).joinToString(" "),
                    entity = "song",
                    expectedTitle = cleanTitle,
                    expectedArtist = artist,
                    expectedAlbum = album,
                    fallbackYear = null,
                    country = "FR",
                )
            }.getOrNull()
            merged = mergeMetadata(merged, retry)
        }

        merged
    }

    private fun mergeMetadata(primary: ReleaseMetadata?, secondary: ReleaseMetadata?): ReleaseMetadata? {
        if (primary == null) return secondary
        if (secondary == null) return primary
        // Prefer fuller date precision (YYYY-MM-DD over YYYY-MM over YYYY), preferring primary on tie
        val primaryLen = primary.releaseDateIso?.length ?: 0
        val secondaryLen = secondary.releaseDateIso?.length ?: 0
        val useSecondaryDate = (primary.releaseDateFr.isNullOrBlank() && !secondary.releaseDateFr.isNullOrBlank()) ||
            (secondaryLen >= 10 && primaryLen < 10)
        return ReleaseMetadata(
            releaseDateFr = if (useSecondaryDate) secondary.releaseDateFr else (primary.releaseDateFr ?: secondary.releaseDateFr),
            copyright = primary.copyright ?: secondary.copyright,
            releaseDateIso = if (useSecondaryDate) secondary.releaseDateIso else (primary.releaseDateIso ?: secondary.releaseDateIso),
            releaseEpochMillis = if (useSecondaryDate) secondary.releaseEpochMillis else (primary.releaseEpochMillis ?: secondary.releaseEpochMillis),
            artworkUrlSquare = primary.artworkUrlSquare ?: secondary.artworkUrlSquare,
        )
    }

    private suspend fun queryItunes(
        term: String,
        entity: String,
        expectedTitle: String,
        expectedArtist: String?,
        expectedAlbum: String?,
        fallbackYear: String?,
        country: String,
    ): ReleaseMetadata? = withContext(Dispatchers.IO) {
        runCatching {
            val encoded = URLEncoder.encode(term, "UTF-8")
            val url = "https://itunes.apple.com/search?term=$encoded&entity=$entity&country=$country&limit=12"
            val req = Request.Builder().url(url).build()
            val body = fastClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@runCatching null
                resp.body?.string()
            } ?: return@runCatching null
            val root = json.parseToJsonElement(body) as? JsonObject ?: return@runCatching null
            val results = root["results"] as? JsonArray ?: return@runCatching null
            if (results.isEmpty()) return@runCatching null

            val normTitle = normalizeMatch(expectedTitle)
            val normArtist = normalizeMatch(expectedArtist.orEmpty())
            val primaryArtNorm = normalizeMatch(primaryArtist(expectedArtist).orEmpty())
            val normAlbum = normalizeMatch(expectedAlbum.orEmpty())

            data class Scored(
                val obj: JsonObject,
                val score: Int,
                val epochMs: Long,
                val iso: String,
            )

            val scored = ArrayList<Scored>(results.size)
            for (el in results) {
                val obj = el as? JsonObject ?: continue
                val rawTrack = (obj["trackName"] as? JsonPrimitive)?.contentOrNull.orEmpty()
                val rawCol = (obj["collectionName"] as? JsonPrimitive)?.contentOrNull.orEmpty()
                val name = if (entity == "album") rawCol else rawTrack.ifBlank { rawCol }
                val art = (obj["artistName"] as? JsonPrimitive)?.contentOrNull.orEmpty()
                val releaseIso = (obj["releaseDate"] as? JsonPrimitive)?.contentOrNull.orEmpty()
                if (name.isBlank() || releaseIso.isBlank()) continue

                if (TRIBUTE_ARTIST_REGEX.containsMatchIn(art) &&
                    (expectedArtist == null || !TRIBUTE_ARTIST_REGEX.containsMatchIn(expectedArtist))
                ) {
                    continue
                }

                val nn = normalizeMatch(cleanQueryTitle(name))
                val nnRaw = normalizeMatch(name)
                val na = normalizeMatch(art)
                val ncol = normalizeMatch(cleanQueryTitle(rawCol))

                var score = 0
                when {
                    nn == normTitle || nnRaw == normTitle -> score += 10
                    normTitle.isNotEmpty() && (nn.contains(normTitle) || normTitle.contains(nn)) -> score += 5
                    else -> score -= 4
                }

                if (normArtist.isNotEmpty()) {
                    when {
                        na == normArtist || (primaryArtNorm.isNotEmpty() && na == primaryArtNorm) -> score += 10
                        na.contains(normArtist) || normArtist.contains(na) ||
                            (primaryArtNorm.length >= 2 && (na.contains(primaryArtNorm) || primaryArtNorm.contains(na))) -> score += 7
                        else -> score -= 8
                    }
                }

                if (normAlbum.isNotEmpty() && entity == "song") {
                    when {
                        ncol == normAlbum -> score += 4
                        ncol.contains(normAlbum) || normAlbum.contains(ncol) -> score += 2
                    }
                }

                if (fallbackYear != null && releaseIso.startsWith(fallbackYear)) {
                    score += 3
                }

                // Avoid picking later "Greatest Hits" / compilation re-issues over studio albums unless expected
                if ((COMPILATION_TITLE_REGEX.containsMatchIn(rawCol) || na.contains("variousartists")) &&
                    !COMPILATION_TITLE_REGEX.containsMatchIn(expectedTitle) &&
                    !COMPILATION_TITLE_REGEX.containsMatchIn(expectedAlbum.orEmpty())
                ) {
                    score -= 6
                }

                val minThreshold = if (normArtist.isNotEmpty()) 12 else 9
                if (score >= minThreshold) {
                    val epoch = parseIsoToEpochMs(releaseIso) ?: Long.MAX_VALUE
                    scored += Scored(obj, score, epoch, releaseIso)
                }
            }

            if (scored.isEmpty()) return@runCatching null
            val topScore = scored.maxOf { it.score }
            // Within 1 point of top score, prefer the earliest original release (not a compilation)
            val pick = scored
                .filter { it.score >= topScore - 1 }
                .minWithOrNull(compareByDescending<Scored> { it.score }.thenBy { it.epochMs })
                ?.obj ?: return@runCatching null

            val iso = (pick["releaseDate"] as? JsonPrimitive)?.contentOrNull
            val copyright = (pick["copyright"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
            val art100 = (pick["artworkUrl100"] as? JsonPrimitive)?.contentOrNull
            val art600 = art100?.replace("100x100bb", "600x600bb")?.replace("100x100", "600x600")
            parseIsoToMetadata(iso, copyright, art600)
        }.getOrNull()
    }

    private suspend fun queryDeezerAlbum(
        title: String,
        artist: String?,
        fallbackYear: String?,
    ): ReleaseMetadata? = withContext(Dispatchers.IO) {
        runCatching {
            val q = buildString {
                append("album:\"")
                append(title.replace("\"", ""))
                append('"')
                primaryArtist(artist)?.let {
                    append(" artist:\"")
                    append(it.replace("\"", ""))
                    append('"')
                }
            }
            val url = "https://api.deezer.com/search/album?q=${URLEncoder.encode(q, "UTF-8")}&limit=5"
            val body = fastClient.newCall(Request.Builder().url(url).build()).execute().use {
                if (!it.isSuccessful) return@runCatching null
                it.body?.string()
            } ?: return@runCatching null
            val data = (json.parseToJsonElement(body) as? JsonObject)?.get("data") as? JsonArray ?: return@runCatching null
            val normTitle = normalizeMatch(title)
            val normArt = normalizeMatch(primaryArtist(artist).orEmpty())
            val matchedId = data.firstNotNullOfOrNull { el ->
                val obj = el as? JsonObject ?: return@firstNotNullOfOrNull null
                val name = normalizeMatch((obj["title"] as? JsonPrimitive)?.contentOrNull.orEmpty())
                val artName = normalizeMatch(((obj["artist"] as? JsonObject)?.get("name") as? JsonPrimitive)?.contentOrNull.orEmpty())
                val titleOk = name == normTitle || name.contains(normTitle) || normTitle.contains(name)
                val artOk = normArt.isEmpty() || artName == normArt || artName.contains(normArt) || normArt.contains(artName)
                if (titleOk && artOk) (obj["id"] as? JsonPrimitive)?.longOrNull else null
            } ?: return@runCatching null

            val detailBody = fastClient.newCall(
                Request.Builder().url("https://api.deezer.com/album/$matchedId").build(),
            ).execute().use {
                if (!it.isSuccessful) return@runCatching null
                it.body?.string()
            } ?: return@runCatching null
            val detail = json.parseToJsonElement(detailBody) as? JsonObject ?: return@runCatching null
            val releaseDate = (detail["release_date"] as? JsonPrimitive)?.contentOrNull
                ?.takeIf { it.isNotBlank() && it != "0000-00-00" } ?: return@runCatching null
            if (fallbackYear != null && !releaseDate.startsWith(fallbackYear) && releaseDate.length >= 4) {
                val parsedY = releaseDate.take(4).toIntOrNull()
                val expectY = fallbackYear.toIntOrNull()
                if (parsedY != null && expectY != null && kotlin.math.abs(parsedY - expectY) > 1) {
                    return@runCatching null
                }
            }
            val label = (detail["label"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
            val cover = ((detail["cover_xl"] ?: detail["cover_big"]) as? JsonPrimitive)?.contentOrNull
            parseIsoToMetadata(releaseDate, label, cover)
        }.getOrNull()
    }

    private suspend fun queryDeezerTrack(
        title: String,
        artist: String,
        album: String?,
    ): ReleaseMetadata? = withContext(Dispatchers.IO) {
        runCatching {
            val primaryArt = primaryArtist(artist).orEmpty()
            val q = buildString {
                append("track:\"")
                append(title.replace("\"", ""))
                append('"')
                if (primaryArt.isNotBlank()) {
                    append(" artist:\"")
                    append(primaryArt.replace("\"", ""))
                    append('"')
                }
            }
            val url = "https://api.deezer.com/search/track?q=${URLEncoder.encode(q, "UTF-8")}&limit=6"
            val body = fastClient.newCall(Request.Builder().url(url).build()).execute().use {
                if (!it.isSuccessful) return@runCatching null
                it.body?.string()
            } ?: return@runCatching null
            val data = (json.parseToJsonElement(body) as? JsonObject)?.get("data") as? JsonArray ?: return@runCatching null
            val normTitle = normalizeMatch(title)
            val normArt = normalizeMatch(primaryArt)
            val normAlbum = normalizeMatch(album.orEmpty())
            val trackId = data.mapNotNull { el ->
                val obj = el as? JsonObject ?: return@mapNotNull null
                val name = normalizeMatch((obj["title"] as? JsonPrimitive)?.contentOrNull.orEmpty())
                val artName = normalizeMatch(((obj["artist"] as? JsonObject)?.get("name") as? JsonPrimitive)?.contentOrNull.orEmpty())
                val albTitle = normalizeMatch(((obj["album"] as? JsonObject)?.get("title") as? JsonPrimitive)?.contentOrNull.orEmpty())
                val titleOk = name == normTitle || name.contains(normTitle) || normTitle.contains(name)
                val artOk = normArt.isEmpty() || artName == normArt || artName.contains(normArt) || normArt.contains(artName)
                if (!titleOk || !artOk) return@mapNotNull null
                val albBonus = if (normAlbum.isNotEmpty() && (albTitle == normAlbum || albTitle.contains(normAlbum))) 2 else 0
                val compPenalty = if (COMPILATION_TITLE_REGEX.containsMatchIn(albTitle)) -3 else 0
                val id = (obj["id"] as? JsonPrimitive)?.longOrNull ?: return@mapNotNull null
                id to (albBonus + compPenalty)
            }.maxByOrNull { it.second }?.first ?: return@runCatching null

            val detailBody = fastClient.newCall(
                Request.Builder().url("https://api.deezer.com/track/$trackId").build(),
            ).execute().use {
                if (!it.isSuccessful) return@runCatching null
                it.body?.string()
            } ?: return@runCatching null
            val detail = json.parseToJsonElement(detailBody) as? JsonObject ?: return@runCatching null
            val releaseDate = (detail["release_date"] as? JsonPrimitive)?.contentOrNull
                ?.takeIf { it.isNotBlank() && it != "0000-00-00" } ?: return@runCatching null
            val cover = ((detail["album"] as? JsonObject)?.let { it["cover_xl"] ?: it["cover_big"] } as? JsonPrimitive)?.contentOrNull
            parseIsoToMetadata(releaseDate, null, cover)
        }.getOrNull()
    }

    private suspend fun queryMusicBrainzAlbum(title: String, artist: String?): ReleaseMetadata? =
        withContext(Dispatchers.IO) {
            runCatching {
                val query = buildString {
                    append("releasegroup:\"")
                    append(title.replace("\"", ""))
                    append('"')
                    primaryArtist(artist)?.let {
                        append(" AND artist:\"")
                        append(it.replace("\"", ""))
                        append('"')
                    }
                }
                val url = "https://musicbrainz.org/ws/2/release-group/?query=${URLEncoder.encode(query, "UTF-8")}&fmt=json&limit=5"
                val req = Request.Builder().url(url).header("User-Agent", MUSICBRAINZ_UA).build()
                val body = fastClient.newCall(req).execute().use {
                    if (!it.isSuccessful) return@runCatching null
                    it.body?.string()
                } ?: return@runCatching null
                val groups = (json.parseToJsonElement(body) as? JsonObject)?.get("release-groups") as? JsonArray
                    ?: return@runCatching null
                val normTitle = normalizeMatch(title)
                val pick = groups.firstNotNullOfOrNull { el ->
                    val obj = el as? JsonObject ?: return@firstNotNullOfOrNull null
                    val rgTitle = normalizeMatch((obj["title"] as? JsonPrimitive)?.contentOrNull.orEmpty())
                    val score = (obj["score"] as? JsonPrimitive)?.longOrNull ?: 0L
                    if (score >= 85 || rgTitle == normTitle) obj else null
                } ?: return@runCatching null
                val date = (pick["first-release-date"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    ?: return@runCatching null
                parseIsoToMetadata(date, null, null)
            }.getOrNull()
        }

    private suspend fun queryMusicBrainzRecording(title: String, artist: String?): ReleaseMetadata? =
        withContext(Dispatchers.IO) {
            runCatching {
                val query = buildString {
                    append("recording:\"")
                    append(title.replace("\"", ""))
                    append('"')
                    artist?.takeIf { it.isNotBlank() }?.let {
                        append(" AND artist:\"")
                        append(it.replace("\"", ""))
                        append('"')
                    }
                }
                val url = "https://musicbrainz.org/ws/2/recording/?query=${URLEncoder.encode(query, "UTF-8")}&fmt=json&limit=5"
                val req = Request.Builder().url(url).header("User-Agent", MUSICBRAINZ_UA).build()
                val body = fastClient.newCall(req).execute().use {
                    if (!it.isSuccessful) return@runCatching null
                    it.body?.string()
                } ?: return@runCatching null
                val recs = (json.parseToJsonElement(body) as? JsonObject)?.get("recordings") as? JsonArray
                    ?: return@runCatching null
                val normTitle = normalizeMatch(title)
                val pick = recs.firstNotNullOfOrNull { el ->
                    val obj = el as? JsonObject ?: return@firstNotNullOfOrNull null
                    val rTitle = normalizeMatch((obj["title"] as? JsonPrimitive)?.contentOrNull.orEmpty())
                    val score = (obj["score"] as? JsonPrimitive)?.longOrNull ?: 0L
                    if (score >= 85 || rTitle == normTitle) obj else null
                } ?: return@runCatching null
                val date = (pick["first-release-date"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    ?: ((pick["releases"] as? JsonArray)?.mapNotNull { rel ->
                        ((rel as? JsonObject)?.get("date") as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    }?.minOrNull())
                    ?: return@runCatching null
                parseIsoToMetadata(date, null, null)
            }.getOrNull()
        }

    internal fun parseIsoToMetadata(
        iso: String?,
        copyright: String?,
        artwork: String?,
    ): ReleaseMetadata? {
        val raw = iso?.trim()?.takeIf { it.isNotBlank() }
        if (raw == null) {
            return if (copyright.isNullOrBlank() && artwork.isNullOrBlank()) null
            else ReleaseMetadata(null, copyright, null, null, artwork)
        }
        val cleanDatePart = raw.substringBefore('T').trim()
        val formattedFr = formatIsoToFrenchDate(cleanDatePart) ?: raw.takeIf { it.matches(Regex("\\d{4}")) }
        val epochMs = parseIsoToEpochMs(raw)
        if (formattedFr == null && copyright.isNullOrBlank() && artwork.isNullOrBlank()) return null
        return ReleaseMetadata(
            releaseDateFr = formattedFr,
            copyright = copyright,
            releaseDateIso = cleanDatePart,
            releaseEpochMillis = epochMs,
            artworkUrlSquare = artwork,
        )
    }

    internal fun parseIsoToEpochMs(
        iso: String,
        zoneId: ZoneId = AppSettings.resolvedReleaseCountdownZoneId(),
    ): Long? = runCatching {
        val trimmed = iso.trim()
        val datePart = trimmed.substringBefore('T')
        when {
            Regex("""^\d{4}-\d{2}-\d{2}$""").matches(datePart) ->
                LocalDate.parse(datePart).atStartOfDay(zoneId).toInstant().toEpochMilli()
            trimmed.contains('T') -> Instant.parse(trimmed).toEpochMilli()
            else -> null
        }
    }.getOrNull()

    private fun parseFrenchOrIsoDate(raw: String): Pair<String, Long?>? = runCatching {
        val trimmed = raw.trim()
        if (trimmed.matches(Regex("""^\d{4}-\d{2}-\d{2}$"""))) {
            return trimmed to parseIsoToEpochMs(trimmed)
        }
        val d = LocalDate.parse(trimmed, frDayFormatter)
        d.toString() to parseIsoToEpochMs(d.toString())
    }.getOrNull()

    private fun formatIsoToFrenchDate(isoOrDate: String): String? = runCatching {
        val datePart = isoOrDate.substringBefore('T').trim()
        when {
            Regex("""^\d{4}-\d{2}-\d{2}$""").matches(datePart) ->
                LocalDate.parse(datePart).format(frDayFormatter)
            Regex("""^\d{4}-\d{2}$""").matches(datePart) ->
                YearMonth.parse(datePart).format(frMonthFormatter)
            Regex("""^\d{4}$""").matches(datePart) -> datePart
            else -> {
                val instant = Instant.parse(isoOrDate)
                instant.atZone(ZoneId.of("UTC")).toLocalDate().format(frDayFormatter)
            }
        }
    }.getOrNull()

    private fun cleanQueryTitle(raw: String): String {
        var current = raw.trim()
        while (true) {
            val next = current.replace(NOISE_SUFFIX_REGEX, "").trim()
            if (next == current || next.isEmpty()) break
            current = next
        }
        return current
    }

    private fun primaryArtist(artist: String?): String? =
        artist?.split(',', '&', '•')?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }

    private fun normalizeMatch(raw: String): String {
        if (raw.isBlank()) return ""
        val decomposed = Normalizer.normalize(raw, Normalizer.Form.NFD)
        return DIACRITICS_REGEX.replace(decomposed, "")
            .lowercase(Locale.ROOT)
            .replace(Regex("[^a-z0-9]+"), "")
    }

    private suspend fun <T> deduplicate(
        map: ConcurrentHashMap<String, CompletableDeferred<T>>,
        key: String,
        block: suspend () -> T,
    ): T {
        val created = CompletableDeferred<T>()
        val existing = map.putIfAbsent(key, created)
        if (existing != null) return existing.await()
        return try {
            val res = block()
            created.complete(res)
            res
        } catch (t: Throwable) {
            created.completeExceptionally(t)
            throw t
        } finally {
            map.remove(key, created)
        }
    }

    private fun loadFromDisk(file: File) {
        if (!file.exists()) return
        runCatching {
            val root = json.parseToJsonElement(file.readText(Charsets.UTF_8)) as? JsonObject ?: return
            (root["albums"] as? JsonObject)?.forEach { (k, v) ->
                decodeMeta(v as? JsonObject)?.let { albumCache[k] = it }
            }
            (root["songs"] as? JsonObject)?.forEach { (k, v) ->
                decodeMeta(v as? JsonObject)?.let { songCache[k] = it }
            }
        }
    }

    private fun decodeMeta(obj: JsonObject?): ReleaseMetadata? {
        obj ?: return null
        val fr = (obj["fr"] as? JsonPrimitive)?.contentOrNull
        val cr = (obj["cr"] as? JsonPrimitive)?.contentOrNull
        val iso = (obj["iso"] as? JsonPrimitive)?.contentOrNull
        val epoch = (obj["epoch"] as? JsonPrimitive)?.longOrNull
        val art = (obj["art"] as? JsonPrimitive)?.contentOrNull
        if (fr == null && cr == null && iso == null && art == null) return null
        return ReleaseMetadata(fr, cr, iso, epoch, art)
    }

    private fun schedulePersist(isSong: Boolean) {
        val file = cacheFile ?: return
        if (!persistQueued.compareAndSet(false, true)) return
        ioScope.launch {
            delay(600L)
            persistQueued.set(false)
            runCatching {
                val payload = buildJsonObject {
                    putJsonObject("albums") {
                        albumCache.entries.take(250).forEach { (k, m) ->
                            if (m !== MISSING) {
                                putJsonObject(k) {
                                    m.releaseDateFr?.let { put("fr", it) }
                                    m.copyright?.let { put("cr", it) }
                                    m.releaseDateIso?.let { put("iso", it) }
                                    m.releaseEpochMillis?.let { put("epoch", it) }
                                    m.artworkUrlSquare?.let { put("art", it) }
                                }
                            }
                        }
                    }
                    putJsonObject("songs") {
                        songCache.entries.take(300).forEach { (k, m) ->
                            if (m !== MISSING) {
                                putJsonObject(k) {
                                    m.releaseDateFr?.let { put("fr", it) }
                                    m.copyright?.let { put("cr", it) }
                                    m.releaseDateIso?.let { put("iso", it) }
                                    m.releaseEpochMillis?.let { put("epoch", it) }
                                    m.artworkUrlSquare?.let { put("art", it) }
                                }
                            }
                        }
                    }
                }.toString()
                val tmp = File(file.parentFile, "${file.name}.tmp")
                tmp.writeText(payload, Charsets.UTF_8)
                if (!tmp.renameTo(file)) {
                    file.writeText(payload, Charsets.UTF_8)
                    tmp.delete()
                }
            }
        }
    }
}
