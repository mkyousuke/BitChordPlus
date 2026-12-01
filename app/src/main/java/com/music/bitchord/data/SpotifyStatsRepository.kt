package com.music.bitchord.data

import android.content.Context
import com.music.bitchord.data.DebugLog as Log
import com.music.bitchord.data.canvas.CANVAS_UA
import com.music.bitchord.data.canvas.SpotifyCanvasQuery
import com.music.bitchord.data.canvas.SpotifyToken
import com.music.bitchord.data.canvas.canvasGet
import com.music.bitchord.data.canvas.canvasGetWithStatus
import com.music.bitchord.data.canvas.normalizeForMatch
import com.music.bitchord.data.canvas.splitArtists
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.data.settings.StatsSource
import com.music.bitchord.data.model.Song
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Fetches Spotify monthly listeners (for artists) and Spotify stream counts
 * (for album & playlist tracks) using the user's configured Spotify `sp_dc`
 * session cookie ([SpotifyToken]).
 *
 * Results are cached on disk and keyed by UTC day (`LocalDate.now(ZoneOffset.UTC)`)
 * so each item is only fetched once per day (after 00:00 UTC) and served
 * instantaneously for the rest of the UTC day.
 */
object SpotifyStatsRepository {

    private const val TAG = "SpotifyStats"
    private const val CACHE_FILE_NAME = "spotify_stats_daily_cache.json"
    private const val REST_SEARCH_URL = "https://api.spotify.com/v1/search"
    private const val PATHFINDER_V1_URL = "https://api-partner.spotify.com/pathfinder/v1/query"
    private const val PATHFINDER_V2_URL = "https://api-partner.spotify.com/pathfinder/v2/query"
    private const val PATHFINDER_SEARCH_TRACKS_HASH =
        "bc1ca2fcd0ba1013a0fc88e6cc4f190af501851e3dafd3e1ef85840297694428"

    private const val MISSING_STR = "\u0000MISSING"

    private data class DailyEntry<T>(
        val utcDay: Long,
        val value: T,
    )

    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val jsonMediaType = "application/json".toMediaType()
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val persistQueued = AtomicBoolean(false)

    @Volatile
    private var cacheFile: File? = null

    private val artistListenersCache = ConcurrentHashMap<String, DailyEntry<String>>()
    private val albumPlayCountsCache = ConcurrentHashMap<String, DailyEntry<Map<String, String>>>()
    private val albumReleaseDateCache = ConcurrentHashMap<String, DailyEntry<String>>()
    private val trackPlayCountCache = ConcurrentHashMap<String, DailyEntry<String>>()

    private val inFlightArtists = ConcurrentHashMap<String, CompletableDeferred<String?>>()
    private val inFlightAlbums = ConcurrentHashMap<String, CompletableDeferred<Map<String, String>>>()
    private val inFlightAlbumDates = ConcurrentHashMap<String, CompletableDeferred<String?>>()

    fun currentUtcEpochDay(): Long = LocalDate.now(ZoneOffset.UTC).toEpochDay()

    internal fun isCacheEntryValidForUtcDay(
        entryUtcDay: Long,
        nowUtcDay: Long = currentUtcEpochDay(),
    ): Boolean = entryUtcDay == nowUtcDay

    fun init(context: Context) {
        val file = File(context.applicationContext.filesDir, CACHE_FILE_NAME)
        cacheFile = file
        loadFromDisk(file)
    }

    private fun loadFromDisk(file: File) {
        if (!file.exists()) return
        val today = currentUtcEpochDay()
        runCatching {
            val root = json.parseToJsonElement(file.readText(Charsets.UTF_8)).jsonObject
            val fileUtcDay = root.longVal("utcDay") ?: return
            if (!isCacheEntryValidForUtcDay(fileUtcDay, today)) return

            root.obj("artists")?.forEach { (k, v) ->
                val text = (v as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                if (text != null) artistListenersCache[k] = DailyEntry(today, text)
            }
            root.obj("albumDates")?.forEach { (k, v) ->
                val text = (v as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                if (text != null) albumReleaseDateCache[k] = DailyEntry(today, text)
            }
            root.obj("tracks")?.forEach { (k, v) ->
                val text = (v as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                if (text != null) trackPlayCountCache[k] = DailyEntry(today, text)
            }
            root.obj("albums")?.forEach { (k, v) ->
                val obj = v as? JsonObject ?: return@forEach
                val tracks = LinkedHashMap<String, String>()
                obj.forEach { (tk, tv) ->
                    val count = (tv as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    if (count != null) tracks[tk] = count
                }
                if (tracks.isNotEmpty()) {
                    albumPlayCountsCache[k] = DailyEntry(today, tracks)
                }
            }
        }
    }

    private fun schedulePersist() {
        val file = cacheFile ?: return
        if (!persistQueued.compareAndSet(false, true)) return
        ioScope.launch {
            kotlinx.coroutines.delay(450L)
            persistQueued.set(false)
            runCatching {
                val today = currentUtcEpochDay()
                val payload = buildJsonObject {
                    put("utcDay", today)
                    putJsonObject("artists") {
                        artistListenersCache.forEach { (k, entry) ->
                            if (isCacheEntryValidForUtcDay(entry.utcDay, today) && entry.value != MISSING_STR) {
                                put(k, entry.value)
                            }
                        }
                    }
                    putJsonObject("albumDates") {
                        albumReleaseDateCache.forEach { (k, entry) ->
                            if (isCacheEntryValidForUtcDay(entry.utcDay, today) && entry.value != MISSING_STR) {
                                put(k, entry.value)
                            }
                        }
                    }
                    putJsonObject("tracks") {
                        trackPlayCountCache.forEach { (k, entry) ->
                            if (isCacheEntryValidForUtcDay(entry.utcDay, today) && entry.value != MISSING_STR) {
                                put(k, entry.value)
                            }
                        }
                    }
                    putJsonObject("albums") {
                        albumPlayCountsCache.forEach { (k, entry) ->
                            if (isCacheEntryValidForUtcDay(entry.utcDay, today) && entry.value.isNotEmpty()) {
                                putJsonObject(k) {
                                    entry.value.forEach { (tk, tv) -> put(tk, tv) }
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

    private suspend fun <T> deduplicate(
        map: ConcurrentHashMap<String, CompletableDeferred<T>>,
        key: String,
        block: suspend () -> T,
    ): T {
        val created = CompletableDeferred<T>()
        val existing = map.putIfAbsent(key, created)
        if (existing != null) {
            return existing.await()
        }
        return try {
            val result = block()
            created.complete(result)
            result
        } catch (t: Throwable) {
            created.completeExceptionally(t)
            throw t
        } finally {
            map.remove(key, created)
        }
    }

    // ---- Compact formatting -------------------------------------------------

    /**
     * Compact track play count without label words:
     * e.g. `10m`, `10,2m`, `500k`, `31,2m`, `1,2md`, `850`.
     */
    fun formatCompactPlayCount(count: Long): String {
        if (count < 0L) return ""
        return when {
            count >= 1_000_000_000L -> {
                val tenths = (count + 50_000_000L) / 100_000_000L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole}md" else "${whole},${dec}md"
            }
            count >= 1_000_000L -> {
                val tenths = (count + 50_000L) / 100_000L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole}m" else "${whole},${dec}m"
            }
            count >= 100_000L -> "${(count + 500L) / 1_000L}k"
            count >= 1_000L -> {
                val tenths = (count + 50L) / 100L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole}k" else "${whole},${dec}k"
            }
            else -> count.toString()
        }
    }

    /**
     * Compact artist monthly listener count for `R.string.monthly_listeners` (`%1$s ...`):
     * e.g. `10,2 M`, `500 k`, `1,2 Md`.
     */
    fun formatCompactMonthlyListeners(count: Long): String {
        if (count <= 0L) return ""
        return when {
            count >= 1_000_000_000L -> {
                val tenths = (count + 50_000_000L) / 100_000_000L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole} Md" else "${whole},${dec} Md"
            }
            count >= 1_000_000L -> {
                val tenths = (count + 50_000L) / 100_000L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole} M" else "${whole},${dec} M"
            }
            count >= 100_000L -> "${(count + 500L) / 1_000L} k"
            count >= 1_000L -> {
                val tenths = (count + 50L) / 100L
                val whole = tenths / 10L
                val dec = tenths % 10L
                if (dec == 0L) "${whole} k" else "${whole},${dec} k"
            }
            else -> count.toString()
        }
    }

    /**
     * Extracts the numeric value + magnitude unit from a YouTube Music listener string
     * such as `"5,4 M d'auditeurs par mois"` or `"12M monthly listeners"`.
     */
    fun extractYtmListenerCount(raw: String?): String? {
        val trimmed = raw?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val match = YTM_LISTENER_REGEX.find(trimmed) ?: return trimmed.substringBefore(' ')
        val number = match.groupValues[1].replace('.', ',').trimEnd(',')
        val unit = match.groupValues[2].trim()
        return if (unit.isNotEmpty()) "$number $unit" else number
    }

    // ---- Normalization for title lookup -------------------------------------

    private val FEAT_PAREN_REGEX = Regex(
        """\s*[\(\[]\s*(?:feat\.?|ft\.?|avec|featuring|with)\b[^)\]]*[\)\]]""",
        RegexOption.IGNORE_CASE,
    )
    private val ANY_PAREN_REGEX = Regex("""\s*[\(\[][^)\]]*[\)\]]""")
    private val YTM_LISTENER_REGEX = Regex(
        """^([\d.,]+)\s*(Md|M|K|B|k|m)?\b""",
        RegexOption.IGNORE_CASE,
    )

    fun normalizeTitleForStats(raw: String): String =
        raw.replace(FEAT_PAREN_REGEX, " ").normalizeForMatch()

    private fun normalizeTitleStripped(raw: String): String =
        raw.replace(ANY_PAREN_REGEX, " ").normalizeForMatch()

    fun lookupAlbumTrackPlayCount(map: Map<String, String>, title: String): String? {
        if (map.isEmpty()) return null
        val exact = title.normalizeForMatch()
        if (exact.isNotBlank()) map[exact]?.let { return it }
        val noFeat = normalizeTitleForStats(title)
        if (noFeat.isNotBlank()) map[noFeat]?.let { return it }
        val stripped = normalizeTitleStripped(title)
        if (stripped.isNotBlank()) map[stripped]?.let { return it }
        return null
    }

    // ---- Artist Monthly Listeners -------------------------------------------

    fun cachedArtistMonthlyListeners(artistName: String): String? {
        if (AppSettings.statsSource.value != StatsSource.SPOTIFY) return null
        val cacheKey = artistName.trim().normalizeForMatch()
        if (cacheKey.isBlank()) return null
        val entry = artistListenersCache[cacheKey] ?: return null
        if (!isCacheEntryValidForUtcDay(entry.utcDay)) return null
        return entry.value.takeUnless { it == MISSING_STR }
    }

    suspend fun artistMonthlyListeners(artistName: String): String? {
        if (AppSettings.statsSource.value != StatsSource.SPOTIFY) return null
        val cleanArtist = artistName.trim()
        if (cleanArtist.isBlank()) return null
        val cacheKey = cleanArtist.normalizeForMatch()
        if (cacheKey.isBlank()) return null
        val today = currentUtcEpochDay()
        artistListenersCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
            return entry.value.takeUnless { v -> v == MISSING_STR }
        }

        val token = SpotifyToken.accessToken() ?: return null
        return deduplicate(inFlightArtists, cacheKey) {
            artistListenersCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
                return@deduplicate entry.value.takeUnless { v -> v == MISSING_STR }
            }
            withContext(Dispatchers.IO) {
                val artistId = findArtistId(cleanArtist, token)
                if (artistId == null) {
                    artistListenersCache[cacheKey] = DailyEntry(today, MISSING_STR)
                    return@withContext null
                }

                val count = fetchArtistMonthlyListenersViaPathfinder(artistId, token)
                val formatted = when {
                    count != null && count > 0L -> formatCompactMonthlyListeners(count)
                    else -> fetchArtistMonthlyListenersFromHtml(artistId)
                }
                artistListenersCache[cacheKey] = DailyEntry(today, formatted ?: MISSING_STR)
                if (formatted != null) schedulePersist()
                formatted
            }
        }
    }

    private fun findArtistId(artistName: String, token: String): String? {
        val headers = authHeaders(token)
        val wantNorm = artistName.normalizeForMatch()

        // 1. Try REST Search type=artist
        val restUrl = REST_SEARCH_URL.toHttpUrl().newBuilder()
            .addQueryParameter("q", artistName)
            .addQueryParameter("type", "artist")
            .addQueryParameter("limit", "6")
            .build()
            .toString()
        val (_, restBody) = canvasGetWithStatus(restUrl, headers)
        if (restBody != null) {
            val items = runCatching {
                json.parseToJsonElement(restBody).jsonObject.obj("artists")?.arr("items")
            }.getOrNull()
            if (items != null && items.isNotEmpty()) {
                val matched = items.firstOrNull { el ->
                    el.jsonObject.str("name")?.normalizeForMatch() == wantNorm
                } ?: items.firstOrNull()
                val id = matched?.jsonObject?.str("id")
                if (!id.isNullOrBlank()) return id
            }
        }

        // 2. Fallback: Pathfinder searchDesktop -> artistsV2
        findArtistIdViaSearchDesktop(artistName, wantNorm, headers)?.let { return it }

        // 3. Fallback: Pathfinder searchTracks -> artists.items[]
        val trackRoot = querySearchTracks(artistName, token) ?: return null
        val trackItems = trackRoot.obj("data")?.obj("searchV2")?.obj("tracksV2")?.arr("items").orEmpty()
        for (item in trackItems) {
            val data = item.jsonObject.obj("item")?.obj("data") ?: continue
            val artists = data.obj("artists")?.arr("items").orEmpty()
            for (artist in artists) {
                val obj = artist.jsonObject
                val name = obj.obj("profile")?.str("name")?.normalizeForMatch()
                val uri = obj.str("uri") ?: obj.str("_uri")
                val id = uri?.substringAfterLast(":")?.takeIf { it.isNotBlank() }
                if (id != null && name == wantNorm) return id
            }
        }
        return null
    }

    private fun findArtistIdViaSearchDesktop(
        query: String,
        wantNorm: String,
        headers: Map<String, String>,
    ): String? {
        val hash = OperationHashes.hashFor("searchDesktop") ?: return null
        val variables = buildJsonObject {
            put("searchTerm", query)
            put("offset", 0)
            put("limit", 8)
            put("numberOfTopResults", 5)
            put("includeAudiobooks", false)
            put("includePreReleases", false)
            put("includeArtistHasConcertsField", false)
            put("includeLocalConcertsField", false)
        }
        val root = executePathfinderPost("searchDesktop", hash, variables, headers) ?: return null
        val data = root.obj("data")?.obj("searchV2") ?: return null
        val topHits = data.obj("topResultsV2")?.arr("itemsV2").orEmpty()
        for (hit in topHits) {
            val artistData = hit.jsonObject.obj("item")?.obj("data") ?: continue
            if (artistData.str("__typename") == "Artist") {
                val name = artistData.obj("profile")?.str("name")?.normalizeForMatch()
                val uri = artistData.str("uri") ?: artistData.str("_uri")
                val id = uri?.substringAfterLast(":")?.takeIf { it.isNotBlank() }
                if (id != null && (name == wantNorm || wantNorm.isBlank())) return id
            }
        }
        val artistItems = data.obj("artists")?.arr("items").orEmpty()
        val match = artistItems.firstOrNull { item ->
            item.jsonObject.obj("data")?.obj("profile")?.str("name")?.normalizeForMatch() == wantNorm
        } ?: artistItems.firstOrNull()
        return match?.jsonObject?.obj("data")?.let { it.str("uri") ?: it.str("_uri") }
            ?.substringAfterLast(":")?.takeIf { it.isNotBlank() }
    }

    private fun fetchArtistMonthlyListenersViaPathfinder(
        artistId: String,
        token: String,
        isRetry: Boolean = false,
    ): Long? {
        val hash = OperationHashes.hashFor("queryArtistOverview", forceRefresh = isRetry) ?: return null
        val variables = buildJsonObject {
            put("uri", "spotify:artist:$artistId")
            put("locale", "")
        }
        val root = executePathfinderPost("queryArtistOverview", hash, variables, authHeaders(token))
            ?: return null
        if (!isRetry && isPersistedQueryNotFound(root)) {
            return fetchArtistMonthlyListenersViaPathfinder(artistId, token, isRetry = true)
        }
        val stats = root.obj("data")?.obj("artistUnion")?.obj("stats") ?: return null
        return stats.longVal("monthlyListeners")
    }

    private fun fetchArtistMonthlyListenersFromHtml(artistId: String): String? {
        val html = canvasGet(
            "https://open.spotify.com/artist/$artistId",
            mapOf(
                "User-Agent" to CANVAS_UA,
                "Accept-Language" to "en-US,en;q=0.9",
            ),
        ) ?: return null

        val exactJson = Regex(""""monthlyListeners"\s*:\s*(\d+)""").find(html)?.groupValues?.get(1)?.toLongOrNull()
        if (exactJson != null && exactJson > 0L) {
            return formatCompactMonthlyListeners(exactJson)
        }

        val metaMatch = Regex(
            """([\d.,]+)\s*(K|M|B)?\s+monthly listeners""",
            RegexOption.IGNORE_CASE,
        ).find(html) ?: return null
        val num = metaMatch.groupValues[1].replace('.', ',').trimEnd(',')
        val rawUnit = metaMatch.groupValues[2].uppercase(Locale.ROOT)
        val unit = when (rawUnit) {
            "B" -> "Md"
            "M" -> "M"
            "K" -> "k"
            else -> ""
        }
        return if (unit.isNotEmpty()) "$num $unit" else num
    }

    // ---- Album Play Counts & Release Dates ----------------------------------

    private data class AlbumRestMatch(
        val id: String,
        val releaseDate: String?,
        val precision: String?,
    )

    suspend fun albumPlayCounts(albumTitle: String, artistName: String?): Map<String, String> {
        if (AppSettings.statsSource.value != StatsSource.SPOTIFY) return emptyMap()
        val cleanAlbum = albumTitle.trim()
        val cleanArtist = artistName?.trim().orEmpty()
        if (cleanAlbum.isBlank()) return emptyMap()
        val cacheKey = "${cleanAlbum.normalizeForMatch()}|${cleanArtist.normalizeForMatch()}"
        val today = currentUtcEpochDay()
        albumPlayCountsCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
            return entry.value
        }

        val token = SpotifyToken.accessToken() ?: return emptyMap()
        return deduplicate(inFlightAlbums, cacheKey) {
            albumPlayCountsCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
                return@deduplicate entry.value
            }
            withContext(Dispatchers.IO) {
                val albumId = findAlbumId(cleanAlbum, cleanArtist, token)
                if (albumId == null) {
                    albumPlayCountsCache[cacheKey] = DailyEntry(today, emptyMap())
                    return@withContext emptyMap()
                }
                val map = fetchAlbumPlayCountsViaPathfinder(albumId, token)
                albumPlayCountsCache[cacheKey] = DailyEntry(today, map)
                if (map.isNotEmpty()) schedulePersist()
                map
            }
        }
    }

    /**
     * Resolves the exact Spotify release date (e.g. `"24 mai 2024"`) for an
     * album or single using the listener's Spotify `sp_dc` cookie token.
     */
    suspend fun albumReleaseDate(albumTitle: String, artistName: String?): String? {
        val cleanAlbum = albumTitle.trim()
        val cleanArtist = artistName?.trim().orEmpty()
        if (cleanAlbum.isBlank()) return null
        val cacheKey = "${cleanAlbum.normalizeForMatch()}|${cleanArtist.normalizeForMatch()}"
        val today = currentUtcEpochDay()
        albumReleaseDateCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
            return entry.value.takeUnless { v -> v == MISSING_STR }
        }

        val token = SpotifyToken.accessToken() ?: return null
        return deduplicate(inFlightAlbumDates, cacheKey) {
            albumReleaseDateCache[cacheKey]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }?.let { entry ->
                return@deduplicate entry.value.takeUnless { v -> v == MISSING_STR }
            }
            withContext(Dispatchers.IO) {
                val restMatch = findBestAlbumRest(cleanAlbum, cleanArtist, token)
                val restFormatted = restMatch?.takeIf {
                    it.precision.equals("day", ignoreCase = true) && !it.releaseDate.isNullOrBlank()
                }?.let { formatSpotifyReleaseDate(it.releaseDate, it.precision) }
                if (!restFormatted.isNullOrBlank()) {
                    albumReleaseDateCache[cacheKey] = DailyEntry(today, restFormatted)
                    schedulePersist()
                    return@withContext restFormatted
                }

                val albumId = restMatch?.id ?: findAlbumIdViaTracks(cleanAlbum, cleanArtist, token)
                val pathfinderFormatted = albumId?.let { id ->
                    fetchAlbumReleaseDateViaPathfinder(id, token)
                }
                val finalDate = pathfinderFormatted
                    ?: formatSpotifyReleaseDate(restMatch?.releaseDate, restMatch?.precision)
                albumReleaseDateCache[cacheKey] = DailyEntry(today, finalDate ?: MISSING_STR)
                if (finalDate != null) schedulePersist()
                finalDate
            }
        }
    }

    private fun findBestAlbumRest(
        albumTitle: String,
        artistName: String,
        token: String,
    ): AlbumRestMatch? {
        val headers = authHeaders(token)
        val wantAlbumNorm = albumTitle.normalizeForMatch()
        val wantArtists = splitArtists(artistName)
        val query = listOf(albumTitle, artistName).filter { it.isNotBlank() }.joinToString(" ")
        val restUrl = REST_SEARCH_URL.toHttpUrl().newBuilder()
            .addQueryParameter("q", query)
            .addQueryParameter("type", "album")
            .addQueryParameter("limit", "8")
            .build()
            .toString()
        val (_, restBody) = canvasGetWithStatus(restUrl, headers)
        if (restBody != null) {
            val items = runCatching {
                json.parseToJsonElement(restBody).jsonObject.obj("albums")?.arr("items")
            }.getOrNull()
            if (items != null) {
                var best: AlbumRestMatch? = null
                var bestScore = -1
                for (el in items) {
                    val rec = el as? JsonObject ?: continue
                    val id = rec.str("id") ?: continue
                    val nameNorm = rec.str("name")?.normalizeForMatch().orEmpty()
                    val recArtists = rec.arr("artists").orEmpty().mapNotNull {
                        it.jsonObject.str("name")?.normalizeForMatch()
                    }
                    var score = 0
                    if (nameNorm == wantAlbumNorm) score += 5
                    else if (wantAlbumNorm.isNotBlank() && (nameNorm.contains(wantAlbumNorm) || wantAlbumNorm.contains(nameNorm))) score += 2
                    if (wantArtists.isNotEmpty() && wantArtists.any { want -> recArtists.any { it == want || it.contains(want) || want.contains(it) } }) {
                        score += 4
                    }
                    if (score > bestScore) {
                        bestScore = score
                        best = AlbumRestMatch(
                            id = id,
                            releaseDate = rec.str("release_date"),
                            precision = rec.str("release_date_precision"),
                        )
                    }
                }
                if (best != null && bestScore >= 4) return best
            }
        }
        return null
    }

    private fun findAlbumId(albumTitle: String, artistName: String, token: String): String? {
        findBestAlbumRest(albumTitle, artistName, token)?.id?.let { return it }
        return findAlbumIdViaTracks(albumTitle, artistName, token)
    }

    private fun findAlbumIdViaTracks(albumTitle: String, artistName: String, token: String): String? {
        val wantAlbumNorm = albumTitle.normalizeForMatch()
        val wantArtists = splitArtists(artistName)
        val query = listOf(albumTitle, artistName).filter { it.isNotBlank() }.joinToString(" ")
        val trackRoot = querySearchTracks(query, token) ?: return null
        val trackItems = trackRoot.obj("data")?.obj("searchV2")?.obj("tracksV2")?.arr("items").orEmpty()
        for (item in trackItems) {
            val data = item.jsonObject.obj("item")?.obj("data") ?: continue
            val alb = data.obj("albumOfTrack") ?: continue
            val albName = alb.str("name")?.normalizeForMatch().orEmpty()
            val albUri = alb.str("uri") ?: continue
            if (albName == wantAlbumNorm || (wantAlbumNorm.isNotBlank() && (albName.contains(wantAlbumNorm) || wantAlbumNorm.contains(albName)))) {
                val trackArtists = data.obj("artists")?.arr("items").orEmpty().mapNotNull {
                    it.jsonObject.obj("profile")?.str("name")?.normalizeForMatch()
                }
                if (wantArtists.isEmpty() || wantArtists.any { want -> trackArtists.any { it == want || it.contains(want) } }) {
                    return albUri.substringAfterLast(":").takeIf { it.isNotBlank() }
                }
            }
        }
        return null
    }

    private fun fetchAlbumReleaseDateViaPathfinder(
        albumId: String,
        token: String,
        isRetry: Boolean = false,
    ): String? {
        val hash = OperationHashes.hashFor("getAlbum", forceRefresh = isRetry) ?: return null
        val variables = buildJsonObject {
            put("uri", "spotify:album:$albumId")
            put("locale", "")
            put("offset", 0)
            put("limit", 1)
        }
        val root = executePathfinderPost("getAlbum", hash, variables, authHeaders(token)) ?: return null
        if (!isRetry && isPersistedQueryNotFound(root)) {
            return fetchAlbumReleaseDateViaPathfinder(albumId, token, isRetry = true)
        }
        val dateNode = root.obj("data")?.obj("albumUnion")?.obj("date") ?: return null
        val isoString = dateNode.str("isoString") ?: return null
        val precision = dateNode.str("precision")
        return formatSpotifyReleaseDate(isoString, precision)
    }

    private fun formatSpotifyReleaseDate(rawDate: String?, precision: String?): String? {
        val raw = rawDate?.trim()?.takeIf { it.isNotBlank() } ?: return null
        val datePart = raw.substringBefore('T')
        val prec = precision?.trim()?.lowercase(Locale.ROOT).orEmpty()
        return runCatching {
            when {
                (prec == "day" || (prec.isEmpty() && Regex("""^\d{4}-\d{2}-\d{2}$""").matches(datePart))) &&
                    datePart.length >= 10 -> {
                    val d = LocalDate.parse(datePart.take(10))
                    d.format(DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.getDefault()))
                }
                (prec == "month" || (prec.isEmpty() && Regex("""^\d{4}-\d{2}$""").matches(datePart))) &&
                    datePart.length >= 7 -> {
                    val ym = YearMonth.parse(datePart.take(7))
                    ym.format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.getDefault()))
                }
                else -> Regex("""^\d{4}""").find(datePart)?.value ?: datePart
            }
        }.getOrNull() ?: datePart
    }

    private fun fetchAlbumPlayCountsViaPathfinder(
        albumId: String,
        token: String,
        isRetry: Boolean = false,
    ): Map<String, String> {
        val hash = OperationHashes.hashFor("getAlbum", forceRefresh = isRetry) ?: return emptyMap()
        val headers = authHeaders(token)
        val result = HashMap<String, String>()
        var offset = 0
        val pageSize = 50
        while (offset <= 200) {
            val variables = buildJsonObject {
                put("uri", "spotify:album:$albumId")
                put("locale", "")
                put("offset", offset)
                put("limit", pageSize)
            }
            val root = executePathfinderPost("getAlbum", hash, variables, headers) ?: break
            if (!isRetry && offset == 0 && isPersistedQueryNotFound(root)) {
                return fetchAlbumPlayCountsViaPathfinder(albumId, token, isRetry = true)
            }
            val albumUnion = root.obj("data")?.obj("albumUnion") ?: break
            val tracksNode = albumUnion.obj("tracksV2") ?: albumUnion.obj("tracks") ?: break
            val items = tracksNode.arr("items").orEmpty()
            for (el in items) {
                val obj = el as? JsonObject ?: continue
                val track = obj.obj("track") ?: obj.obj("item")?.obj("data") ?: obj
                val name = track.str("name") ?: continue
                val count = track.longVal("playcount") ?: continue
                if (count < 0L) continue
                val formatted = formatCompactPlayCount(count)
                if (formatted.isBlank()) continue
                val exact = name.normalizeForMatch()
                val noFeat = normalizeTitleForStats(name)
                val stripped = normalizeTitleStripped(name)
                if (exact.isNotBlank()) result[exact] = formatted
                if (noFeat.isNotBlank()) result.putIfAbsent(noFeat, formatted)
                if (stripped.isNotBlank()) result.putIfAbsent(stripped, formatted)
            }
            val total = tracksNode.longVal("totalCount")?.toInt() ?: items.size
            offset += items.size
            if (items.isEmpty() || offset >= total) break
        }
        return result
    }

    // ---- Playlist Track Play Counts -----------------------------------------

    suspend fun playlistPlayCounts(songs: List<Song>): Map<String, String> {
        if (songs.isEmpty() || AppSettings.statsSource.value != StatsSource.SPOTIFY) return emptyMap()
        val token = SpotifyToken.accessToken() ?: return emptyMap()
        val today = currentUtcEpochDay()

        return withContext(Dispatchers.IO) {
            coroutineScope {
                val out = ConcurrentHashMap<String, String>()
                val unresolved = mutableListOf<Song>()
                var addedAny = false

                // 1. Check today's UTC-keyed track cache first.
                for (song in songs) {
                    val key = trackCacheKey(song)
                    val cached = trackPlayCountCache[key]?.takeIf { isCacheEntryValidForUtcDay(it.utcDay, today) }
                    if (cached != null) {
                        if (cached.value != MISSING_STR && song.videoId.isNotBlank()) {
                            out[song.videoId] = cached.value
                        }
                    } else {
                        unresolved += song
                    }
                }
                if (unresolved.isEmpty()) return@coroutineScope out.toMap()

                // 2. Batch tracks that carry albumName via albumPlayCounts (much fewer requests).
                val withAlbum = unresolved.filter { !it.albumName.isNullOrBlank() && it.artist.isNotBlank() }
                val albumGroups = withAlbum.groupBy {
                    it.albumName!!.trim() to primaryArtistName(it.artist)
                }
                val albumSem = Semaphore(3)
                albumGroups.entries.map { (albumAndArtist, groupSongs) ->
                    async {
                        albumSem.withPermit {
                            val map = runCatching {
                                albumPlayCounts(albumAndArtist.first, albumAndArtist.second)
                            }.getOrDefault(emptyMap())
                            if (map.isNotEmpty()) {
                                for (song in groupSongs) {
                                    val found = lookupAlbumTrackPlayCount(map, song.title)
                                    if (found != null && song.videoId.isNotBlank()) {
                                        out[song.videoId] = found
                                        trackPlayCountCache[trackCacheKey(song)] = DailyEntry(today, found)
                                        addedAny = true
                                    }
                                }
                            }
                        }
                    }
                }.awaitAll()

                // 3. Look up remaining tracks individually via searchTracks + getTrack.
                val remaining = unresolved.filter { song ->
                    song.videoId.isNotBlank() && !out.containsKey(song.videoId)
                }
                val trackSem = Semaphore(4)
                remaining.map { song ->
                    async {
                        trackSem.withPermit {
                            val formatted = fetchSingleTrackPlayCount(song, token)
                            val key = trackCacheKey(song)
                            if (formatted != null) {
                                trackPlayCountCache[key] = DailyEntry(today, formatted)
                                out[song.videoId] = formatted
                                addedAny = true
                            } else {
                                trackPlayCountCache[key] = DailyEntry(today, MISSING_STR)
                            }
                        }
                    }
                }.awaitAll()

                if (addedAny) schedulePersist()
                out.toMap()
            }
        }
    }

    private fun fetchSingleTrackPlayCount(song: Song, token: String): String? {
        val primaryArtist = primaryArtistName(song.artist)
        val trackId = findTrackId(song.title, primaryArtist, song.albumName, token) ?: return null
        val count = fetchTrackPlayCountViaPathfinder(trackId, token) ?: return null
        if (count < 0L) return null
        return formatCompactPlayCount(count).takeIf { it.isNotBlank() }
    }

    private fun findTrackId(title: String, artist: String, album: String?, token: String): String? {
        val wantTitle = normalizeTitleForStats(title)
        val wantArtists = splitArtists(artist)
        val searchTerm = listOfNotNull(title, artist.takeIf { it.isNotBlank() }, album?.takeIf { it.isNotBlank() })
            .joinToString(" ")

        // 1. Pathfinder searchTracks
        val root = querySearchTracks(searchTerm, token)
        val items = root?.obj("data")?.obj("searchV2")?.obj("tracksV2")?.arr("items").orEmpty()
        for (el in items) {
            val data = el.jsonObject.obj("item")?.obj("data") ?: continue
            val gotTitle = data.str("name")?.let(::normalizeTitleForStats).orEmpty()
            val gotArtists = data.obj("artists")?.arr("items").orEmpty().mapNotNull {
                it.jsonObject.obj("profile")?.str("name")?.normalizeForMatch()
            }
            if (titlesCompatible(wantTitle, gotTitle) && artistsCompatible(wantArtists, gotArtists)) {
                val uri = data.str("uri") ?: data.str("id")?.let { "spotify:track:$it" }
                val id = uri?.substringAfterLast(":")?.takeIf { it.isNotBlank() }
                if (id != null) return id
            }
        }

        // 2. Fallback REST search
        val restUrl = REST_SEARCH_URL.toHttpUrl().newBuilder()
            .addQueryParameter("q", searchTerm)
            .addQueryParameter("type", "track")
            .addQueryParameter("limit", "6")
            .build()
            .toString()
        val (_, restBody) = canvasGetWithStatus(restUrl, authHeaders(token))
        if (restBody != null) {
            val tracks = runCatching {
                json.parseToJsonElement(restBody).jsonObject.obj("tracks")?.arr("items")
            }.getOrNull().orEmpty()
            for (el in tracks) {
                val track = el as? JsonObject ?: continue
                val gotTitle = track.str("name")?.let(::normalizeTitleForStats).orEmpty()
                val gotArtists = track.arr("artists").orEmpty().mapNotNull {
                    it.jsonObject.str("name")?.normalizeForMatch()
                }
                if (titlesCompatible(wantTitle, gotTitle) && artistsCompatible(wantArtists, gotArtists)) {
                    val id = track.str("id") ?: track.str("uri")?.substringAfterLast(":")
                    if (!id.isNullOrBlank()) return id
                }
            }
        }
        return null
    }

    private fun fetchTrackPlayCountViaPathfinder(
        trackId: String,
        token: String,
        isRetry: Boolean = false,
    ): Long? {
        val hash = OperationHashes.hashFor("getTrack", forceRefresh = isRetry) ?: return null
        val variables = buildJsonObject {
            put("uri", "spotify:track:$trackId")
        }
        val root = executePathfinderPost("getTrack", hash, variables, authHeaders(token)) ?: return null
        if (!isRetry && isPersistedQueryNotFound(root)) {
            return fetchTrackPlayCountViaPathfinder(trackId, token, isRetry = true)
        }
        return root.obj("data")?.obj("trackUnion")?.longVal("playcount")
    }

    // ---- Shared Spotify networking helpers ----------------------------------

    private fun authHeaders(token: String): Map<String, String> = buildMap {
        put("Authorization", "Bearer $token")
        put("Accept", "application/json")
        put("App-platform", "WebPlayer")
        put("Origin", "https://open.spotify.com")
        put("Referer", "https://open.spotify.com/")
        put("User-Agent", CANVAS_UA)
        SpotifyToken.clientToken()?.let { put("Client-Token", it) }
    }

    private fun querySearchTracks(searchTerm: String, token: String): JsonObject? {
        val clientToken = SpotifyToken.clientToken() ?: return null
        val hash = OperationHashes.hashFor("searchTracks") ?: PATHFINDER_SEARCH_TRACKS_HASH
        val variables = buildJsonObject {
            put("searchTerm", searchTerm)
            put("offset", 0)
            put("limit", 10)
            put("numberOfTopResults", 5)
            put("includeAudiobooks", false)
            put("includePreReleases", false)
        }.toString()
        val extensions = buildJsonObject {
            putJsonObject("persistedQuery") {
                put("version", 1)
                put("sha256Hash", hash)
            }
        }.toString()
        val url = PATHFINDER_V1_URL.toHttpUrl().newBuilder()
            .addQueryParameter("operationName", "searchTracks")
            .addQueryParameter("variables", variables)
            .addQueryParameter("extensions", extensions)
            .build()
            .toString()
        val headers = mapOf(
            "Authorization" to "Bearer $token",
            "Client-Token" to clientToken,
            "App-platform" to "WebPlayer",
            "Accept" to "application/json",
            "User-Agent" to CANVAS_UA,
        )
        val (_, body) = canvasGetWithStatus(url, headers)
        return body?.let { runCatching { json.parseToJsonElement(it).jsonObject }.getOrNull() }
    }

    private fun executePathfinderPost(
        operationName: String,
        hash: String,
        variables: JsonObject,
        headers: Map<String, String>,
    ): JsonObject? {
        val bodyJson = buildJsonObject {
            put("variables", variables)
            put("operationName", operationName)
            putJsonObject("extensions") {
                putJsonObject("persistedQuery") {
                    put("version", 1)
                    put("sha256Hash", hash)
                }
            }
        }.toString()
        val request = Request.Builder()
            .url(PATHFINDER_V2_URL)
            .post(bodyJson.toRequestBody(jsonMediaType))
            .apply { headers.forEach { (k, v) -> header(k, v) } }
            .build()
        val text = runCatching {
            Http.client.newCall(request).execute().use { response ->
                val payload = response.body?.string()
                if (!response.isSuccessful) {
                    Log.d(TAG, "$operationName http ${response.code}")
                }
                payload
            }
        }.getOrNull() ?: return null
        return runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
    }

    private fun isPersistedQueryNotFound(root: JsonObject): Boolean =
        root.arr("errors")?.any {
            it.jsonObject.str("message")?.contains("PersistedQueryNotFound", ignoreCase = true) == true
        } == true

    private fun trackCacheKey(song: Song): String =
        "${song.title.normalizeForMatch()}|${primaryArtistName(song.artist).normalizeForMatch()}"

    private fun primaryArtistName(raw: String): String =
        raw.split(',', '&').firstOrNull()?.trim().orEmpty()

    private fun titlesCompatible(want: String, got: String): Boolean {
        if (want.isBlank() || got.isBlank()) return false
        return want == got || want.contains(got) || got.contains(want)
    }

    private fun artistsCompatible(wantArtists: List<String>, gotArtists: List<String>): Boolean {
        if (wantArtists.isEmpty() || gotArtists.isEmpty()) return true
        return wantArtists.any { want ->
            gotArtists.any { got -> got == want || got.contains(want) || want.contains(got) }
        }
    }

    // ---- Dynamic Web Player Hash Harvester ----------------------------------

    private object OperationHashes {
        private const val FOUND_TTL_MS = 12L * 60 * 60 * 1000
        private const val MISSED_TTL_MS = 30L * 60 * 1000
        private val WANTED_OPS = setOf(
            "queryArtistOverview",
            "getAlbum",
            "getTrack",
            "searchDesktop",
            "searchTracks",
        )
        private val OPERATION_DECL =
            Regex("""["'](\w+)["']\s*,\s*["']query["']\s*,\s*["']([0-9a-f]{64})["']""")
        private val CHUNK_NAME_PAIR =
            Regex("""(\d+)\s*:\s*["']((?:xpui-routes-(?:artist|album|track|search)|web-player)[^"']*)["']""")

        @Volatile private var hashes: Map<String, String> = emptyMap()
        @Volatile private var checkedAt: Long = 0L

        @Synchronized
        fun hashFor(operationName: String, forceRefresh: Boolean = false): String? {
            val now = System.currentTimeMillis()
            val age = now - checkedAt
            val ttl = if (hashes.isNotEmpty()) FOUND_TTL_MS else MISSED_TTL_MS
            if (!forceRefresh && checkedAt != 0L && age < ttl) {
                return hashes[operationName]
            }
            checkedAt = now
            val discovered = discover()
            if (discovered.isNotEmpty()) {
                hashes = hashes + discovered
            }
            return hashes[operationName]
        }

        private fun discover(): Map<String, String> {
            val html = canvasGet("https://open.spotify.com/", mapOf("User-Agent" to CANVAS_UA))
                ?: return emptyMap()
            val found = mutableMapOf<String, String>()
            val baseScripts = SpotifyCanvasQuery.webPlayerScripts(html)
            val lazyChunkUrls = linkedSetOf<String>()

            for (scriptUrl in baseScripts.take(16)) {
                val body = canvasGet(scriptUrl, mapOf("User-Agent" to CANVAS_UA)) ?: continue
                collectOps(body, found)
                if (scriptUrl.contains("web-player")) {
                    collectLazyRouteChunks(body, lazyChunkUrls)
                }
                if (found.keys.containsAll(listOf("queryArtistOverview", "getAlbum", "getTrack"))) {
                    return found
                }
            }

            // Scan webpack route chunks (artist/album/track/search) if any query wasn't in entry scripts.
            for (chunkUrl in lazyChunkUrls.take(8)) {
                val body = canvasGet(chunkUrl, mapOf("User-Agent" to CANVAS_UA)) ?: continue
                collectOps(body, found)
                if (found.keys.containsAll(listOf("queryArtistOverview", "getAlbum", "getTrack"))) {
                    break
                }
            }
            return found
        }

        private fun collectOps(scriptBody: String, out: MutableMap<String, String>) {
            for (match in OPERATION_DECL.findAll(scriptBody)) {
                val op = match.groupValues[1]
                if (op in WANTED_OPS) {
                    out[op] = match.groupValues[2]
                }
            }
        }

        private fun collectLazyRouteChunks(scriptBody: String, out: MutableSet<String>) {
            for (match in CHUNK_NAME_PAIR.findAll(scriptBody)) {
                val id = match.groupValues[1]
                val name = match.groupValues[2]
                val hashMatch = Regex("""\b$id\s*:\s*["']([0-9a-f]{6,16})["']""").find(scriptBody) ?: continue
                val chunkHash = hashMatch.groupValues[1]
                out += "https://open.spotifycdn.com/cdn/build/web-player/$name.$chunkHash.js"
            }
        }
    }

    // ---- Json helpers -------------------------------------------------------

    private fun JsonObject.obj(key: String): JsonObject? =
        this[key]?.takeIf { it !is JsonNull }?.let { runCatching { it.jsonObject }.getOrNull() }

    private fun JsonObject.arr(key: String): JsonArray? =
        this[key]?.takeIf { it !is JsonNull }?.let { runCatching { it.jsonArray }.getOrNull() }

    private fun JsonObject.str(key: String): String? =
        (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull

    private fun JsonObject.longVal(key: String): Long? =
        str(key)?.toLongOrNull()
}
