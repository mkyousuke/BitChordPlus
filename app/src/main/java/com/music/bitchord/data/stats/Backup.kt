package com.music.bitchord.data.stats

import android.content.Context
import android.net.Uri
import com.music.bitchord.BuildConfig
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.data.settings.SearchHistory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.encodeToStream
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.io.InputStream
import java.io.OutputStream
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * The whole of what this app knows about you, as one JSON file you own.
 *
 * Two errands, and they are the same errand: moving to a new phone, and being
 * able to see what is being kept. Everything Replay counts lives only on this
 * device, which is the point of it — and the flip side of that is that a factory
 * reset takes it with no way back, so there has to be a way out.
 *
 * ## What is in it
 *
 * Every preference except credentials (see [AppSettings.exportPrefs]), and every
 * month of listening. Not the audio cache, the downloads or the artwork: those
 * are megabytes that re-fetch themselves, and a backup that is mostly cache is
 * one nobody keeps.
 *
 * ## Typed values rather than a JSON object
 *
 * Preferences come off Android as `Map<String, Any?>` and go back the same way,
 * where the *type* decides which `put` is called. Written as plain JSON, `0.5`
 * comes back a Double and lands in a Float preference as a class-cast crash the
 * first time it is read — weeks later, in a settings screen, with nothing
 * pointing at the import. So each value carries its type and is parsed back into
 * exactly the type it left as, and anything unrecognised is skipped rather than
 * guessed at.
 */
object Backup {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = true
    }

    /** The same rules without the indentation, for copies no one reads by eye. */
    private val compactJson = Json(json) { prettyPrint = false }

    /** A suggested filename, dated so successive exports don't collide. */
    fun suggestedName(): String =
        "bitchord-backup-${DateTimeFormatter.ofPattern("yyyy-MM-dd").format(
            Instant.now().atZone(ZoneId.systemDefault()),
        )}.json"

    /**
     * Writes a backup to [target], a document the user picked.
     *
     * Through the content resolver rather than a [java.io.File] because the
     * destination is wherever they chose — Drive, a USB stick, a folder this app
     * has no path to and no permission for. The picker grants access to that one
     * document and nothing else, which is the correct amount.
     */
    suspend fun exportTo(context: Context, target: Uri): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            context.contentResolver.openOutputStream(target, "wt")
                ?.use { writeTo(it, pretty = true) }
                ?: error("Couldn't open that file for writing")
        }
    }

    /**
     * Writes a backup into [out], returning how many months of listening it
     * held. [out] is left open: the caller owns it.
     *
     * Streamed rather than built as one String and then copied to bytes, which
     * held the whole file in memory twice over — fine at a few hundred KB, an
     * out-of-memory waiting to happen in a background worker once Replay has
     * years in it. [pretty] is for a file someone may open and read; the Drive
     * copy is compressed and never read by a person, so it goes without.
     */
    @OptIn(ExperimentalSerializationApi::class)
    suspend fun writeTo(out: OutputStream, pretty: Boolean): Int = withContext(Dispatchers.IO) {
        val buckets = ListeningStats.exportAll()
        val file = BackupFile(
            versionName = BuildConfig.VERSION_NAME,
            exportedAt = Instant.now().toString(),
            settings = AppSettings.exportPrefs().mapNotNull { (key, value) ->
                PrefValue.of(value)?.let { key to it }
            }.toMap(),
            listening = buckets,
        )
        (if (pretty) json else compactJson).encodeToStream(BackupFile.serializer(), file, out)
        out.flush()
        buckets.size
    }

    enum class ImportMode { REPLACE, MERGE }

    internal data class ParsedBackup(
        val versionName: String,
        val exportedAt: String,
        val settings: Map<String, PrefValue>,
        val listening: List<StoredBucket>,
        val localListening: List<StoredBucket>,
    )

    /**
     * Reads [source] and applies its listening stats (replacing or merging based on [mode]).
     */
    suspend fun importFrom(
        context: Context,
        source: Uri,
        mode: ImportMode = ImportMode.REPLACE,
    ): Result<Summary> = withContext(Dispatchers.IO) {
        runCatching {
            context.contentResolver.openInputStream(source)
                ?.use { readFrom(it, mode) }
                ?: error("Couldn't open that file")
        }
    }

    /**
     * Reads a backup from [input] and applies it under [mode].
     * Supports mobile [BackupFile], desktop `/api/stats/export` files, legacy desktop
     * `bitchord-replay-*.json` summaries, and raw [StoredBucket] lists.
     */
    suspend fun readFrom(
        input: InputStream,
        mode: ImportMode = ImportMode.REPLACE,
    ): Summary = withContext(Dispatchers.IO) {
        val rawText = input.bufferedReader(Charsets.UTF_8).readText()
        val parsed = parseBackupPayload(rawText)

        val buckets = when {
            mode == ImportMode.MERGE &&
                parsed.versionName.contains("desktop", ignoreCase = true) &&
                parsed.localListening.isNotEmpty() -> parsed.localListening
            parsed.listening.isNotEmpty() -> parsed.listening
            else -> parsed.localListening
        }

        if (mode == ImportMode.MERGE) {
            ListeningStats.mergeAll(buckets)
        } else {
            ListeningStats.importAll(buckets)
            if (parsed.settings.isNotEmpty()) {
                AppSettings.importPrefs(parsed.settings.mapValues { it.value.decoded() })
                SearchHistory.reload()
            }
        }
        Summary(
            months = buckets.size,
            settings = if (mode == ImportMode.REPLACE) parsed.settings.size else 0,
            from = parsed.versionName.ifBlank { "BitChord+" },
            at = parsed.exportedAt,
        )
    }

    internal fun parseBackupPayload(
        rawJson: String,
        fallbackMonth: String = YearMonth.now().toString(),
    ): ParsedBackup {
        val element = runCatching { json.parseToJsonElement(rawJson) }
            .getOrElse { error("That doesn't look like a BitChord backup") }

        if (element is JsonArray) {
            val buckets = runCatching {
                json.decodeFromJsonElement(ListSerializer(StoredBucket.serializer()), element)
            }.getOrElse { error("That doesn't look like a BitChord backup") }
            require(buckets.isNotEmpty()) { "That doesn't look like a BitChord backup" }
            return ParsedBackup("json", "", emptyMap(), buckets, emptyList())
        }

        val obj = element as? JsonObject ?: error("That doesn't look like a BitChord backup")

        // 1. Standard BackupFile (Mobile or Desktop v4.0.6+ /api/stats/export)
        if ("listening" in obj || "localListening" in obj || "settings" in obj) {
            val app = obj["app"]?.jsonPrimitive?.contentOrNull
            if (app != null) require(app == APP_TAG) { "That backup is from another app" }
            val version = obj["version"]?.jsonPrimitive?.intOrNull ?: SCHEMA_VERSION
            require(version <= SCHEMA_VERSION) {
                "That backup was written by a newer version of BitChord"
            }
            val versionName = obj["versionName"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val exportedAt = obj["exportedAt"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val settings = obj["settings"]?.let { el ->
                runCatching {
                    json.decodeFromJsonElement(
                        MapSerializer(String.serializer(), PrefValue.serializer()),
                        el,
                    )
                }.getOrDefault(emptyMap())
            }.orEmpty()
            val listening = decodeBucketArray(obj["listening"])
            val localListening = decodeBucketArray(obj["localListening"])
            return ParsedBackup(versionName, exportedAt, settings, listening, localListening)
        }

        // 2. Single StoredBucket JSON
        if ("month" in obj && "tracks" in obj) {
            val bucket = runCatching {
                json.decodeFromJsonElement(StoredBucket.serializer(), obj)
            }.getOrElse { error("That doesn't look like a BitChord backup") }
            return ParsedBackup("bucket", "", emptyMap(), listOf(bucket), emptyList())
        }

        // 3. Legacy Desktop Replay summary (bitchord-replay-*.json)
        if ("topTracks" in obj || "topArtists" in obj || "totalSeconds" in obj) {
            val buckets = convertDesktopSummaryToBuckets(obj, fallbackMonth)
            require(buckets.isNotEmpty()) { "That doesn't look like a BitChord backup" }
            return ParsedBackup("desktop-replay", "", emptyMap(), buckets, buckets)
        }

        error("That doesn't look like a BitChord backup")
    }

    private fun decodeBucketArray(el: kotlinx.serialization.json.JsonElement?): List<StoredBucket> {
        val arr = el as? JsonArray ?: return emptyList()
        return arr.mapNotNull { item ->
            runCatching { json.decodeFromJsonElement(StoredBucket.serializer(), item) }.getOrNull()
        }
    }

    private fun convertDesktopSummaryToBuckets(obj: JsonObject, fallbackMonth: String): List<StoredBucket> {
        val byMonthTracks = LinkedHashMap<String, MutableList<TrackEntry>>()
        val byMonthArtists = LinkedHashMap<String, MutableList<NameEntry>>()
        val byMonthAlbums = LinkedHashMap<String, MutableList<NameEntry>>()
        val byMonthHours = LinkedHashMap<String, MutableList<Long>>()
        val byMonthDays = LinkedHashMap<String, MutableMap<Int, Long>>()

        fun ensureMonth(ym: String) {
            byMonthTracks.getOrPut(ym) { mutableListOf() }
            byMonthArtists.getOrPut(ym) { mutableListOf() }
            byMonthAlbums.getOrPut(ym) { mutableListOf() }
            byMonthHours.getOrPut(ym) { MutableList(24) { 0L } }
            byMonthDays.getOrPut(ym) { LinkedHashMap() }
        }
        ensureMonth(fallbackMonth)

        (obj["hours"] as? JsonArray)?.let { hoursArr ->
            val target = byMonthHours[fallbackMonth]!!
            for (i in 0 until minOf(24, hoursArr.size)) {
                val sec = hoursArr[i].jsonPrimitive.doubleOrNull ?: 0.0
                target[i] = (sec * 1000.0).roundToLong().coerceAtLeast(0L)
            }
        }

        (obj["last14Days"] as? JsonArray)?.forEach { item ->
            val d = item as? JsonObject ?: return@forEach
            val dateStr = d["date"]?.jsonPrimitive?.contentOrNull ?: return@forEach
            val sec = d["seconds"]?.jsonPrimitive?.doubleOrNull ?: 0.0
            val ms = (sec * 1000.0).roundToLong().coerceAtLeast(0L)
            if (ms <= 0L || dateStr.length < 10) return@forEach
            val ym = dateStr.substring(0, 7)
            val dayInt = dateStr.substring(8, 10).toIntOrNull() ?: return@forEach
            if (dayInt in 1..31 && runCatching { YearMonth.parse(ym) }.isSuccess) {
                ensureMonth(ym)
                val map = byMonthDays[ym]!!
                map[dayInt] = (map[dayInt] ?: 0L) + ms
            }
        }

        (obj["topTracks"] as? JsonArray)?.forEach { item ->
            val tr = item as? JsonObject ?: return@forEach
            val id = tr["id"]?.jsonPrimitive?.contentOrNull ?: return@forEach
            val title = tr["title"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val artistNames = (tr["artists"] as? JsonArray)
                ?.mapNotNull { it.jsonObject["name"]?.jsonPrimitive?.contentOrNull?.trim() }
                ?.filter { it.isNotEmpty() }
                .orEmpty()
            val firstArtistId = (tr["artists"] as? JsonArray)
                ?.firstOrNull()?.jsonObject?.get("id")?.jsonPrimitive?.contentOrNull
            val albumObj = tr["album"] as? JsonObject
            val albumName = albumObj?.get("name")?.jsonPrimitive?.contentOrNull
            val albumId = albumObj?.get("id")?.jsonPrimitive?.contentOrNull
            val thumb = (tr["thumbs"] as? JsonArray)
                ?.firstOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
            val ms = ((tr["seconds"]?.jsonPrimitive?.doubleOrNull ?: 0.0) * 1000.0).roundToLong().coerceAtLeast(0L)
            val plays = (tr["plays"]?.jsonPrimitive?.doubleOrNull ?: 0.0).roundToInt().coerceAtLeast(0)
            val last = tr["lastPlayedAt"]?.jsonPrimitive?.longOrNull ?: 0L
            byMonthTracks[fallbackMonth]!!.add(
                TrackEntry(
                    id = id,
                    title = title,
                    artist = artistNames.joinToString(", "),
                    album = albumName,
                    albumId = albumId,
                    artistId = firstArtistId,
                    art = thumb,
                    ms = ms,
                    plays = plays,
                    last = last,
                ),
            )
        }

        (obj["topArtists"] as? JsonArray)?.forEach { item ->
            val art = item as? JsonObject ?: return@forEach
            val name = art["name"]?.jsonPrimitive?.contentOrNull?.trim().takeUnless { it.isNullOrEmpty() }
                ?: return@forEach
            val id = art["id"]?.jsonPrimitive?.contentOrNull
            val ms = ((art["seconds"]?.jsonPrimitive?.doubleOrNull ?: 0.0) * 1000.0).roundToLong().coerceAtLeast(0L)
            val plays = (art["plays"]?.jsonPrimitive?.doubleOrNull ?: 0.0).roundToInt().coerceAtLeast(0)
            byMonthArtists[fallbackMonth]!!.add(
                NameEntry(
                    name = name,
                    id = id,
                    ms = ms,
                    plays = plays,
                    key = name.lowercase(Locale.ROOT),
                ),
            )
        }

        (obj["topAlbums"] as? JsonArray)?.forEach { item ->
            val al = item as? JsonObject ?: return@forEach
            val name = al["title"]?.jsonPrimitive?.contentOrNull?.trim().takeUnless { it.isNullOrEmpty() }
                ?: return@forEach
            val sub = al["artist"]?.jsonPrimitive?.contentOrNull
            val id = al["albumId"]?.jsonPrimitive?.contentOrNull
            val artwork = al["artwork"]?.jsonPrimitive?.contentOrNull
            val ms = ((al["seconds"]?.jsonPrimitive?.doubleOrNull ?: 0.0) * 1000.0).roundToLong().coerceAtLeast(0L)
            val plays = (al["plays"]?.jsonPrimitive?.doubleOrNull ?: 0.0).roundToInt().coerceAtLeast(0)
            byMonthAlbums[fallbackMonth]!!.add(
                NameEntry(
                    name = name,
                    sub = sub,
                    art = artwork,
                    id = id,
                    ms = ms,
                    plays = plays,
                ),
            )
        }

        return byMonthTracks.keys.sorted().mapNotNull { ym ->
            val tracks = byMonthTracks[ym].orEmpty()
            val artists = byMonthArtists[ym].orEmpty()
            val albums = byMonthAlbums[ym].orEmpty()
            val hours = byMonthHours[ym].orEmpty()
            val days = byMonthDays[ym].orEmpty()
            if (tracks.isEmpty() && artists.isEmpty() && albums.isEmpty() && hours.all { it == 0L } && days.isEmpty()) {
                null
            } else {
                StoredBucket(
                    version = 1,
                    month = ym,
                    tracks = tracks,
                    artists = artists,
                    albums = albums,
                    hours = hours,
                    days = days,
                )
            }
        }
    }

    /** What an import turned out to contain, for the line shown afterwards. */
    data class Summary(
        val months: Int,
        val settings: Int,
        val from: String,
        val at: String,
    )

    private const val APP_TAG = "bitchord"

    /**
     * Bump when the shape below stops being readable by an older build. A file
     * from a *newer* schema is refused rather than partially read; one from an
     * older schema is read as-is, since every field has a default.
     */
    private const val SCHEMA_VERSION = 1

    @Serializable
    data class BackupFile(
        val app: String = APP_TAG,
        val version: Int = SCHEMA_VERSION,
        /** Which build wrote it — for the reader, not for any logic here. */
        val versionName: String = "",
        val exportedAt: String = "",
        val settings: Map<String, PrefValue> = emptyMap(),
        val listening: List<StoredBucket> = emptyList(),
    )

    /** One preference, with the type it has to be restored as. */
    @Serializable
    data class PrefValue(
        val type: String,
        val value: String? = null,
        val values: List<String> = emptyList(),
    ) {
        fun decoded(): Any? = when (type) {
            BOOLEAN -> value?.toBooleanStrictOrNull()
            INT -> value?.toIntOrNull()
            LONG -> value?.toLongOrNull()
            FLOAT -> value?.toFloatOrNull()
            STRING -> value
            STRING_SET -> values.toSet()
            else -> null
        }

        companion object {
            /**
             * Numbers go out as strings on purpose. JSON has one number type and
             * every parser picks its own Kotlin type back off it, which is
             * exactly the ambiguity this whole class exists to remove.
             */
            fun of(value: Any?): PrefValue? = when (value) {
                is Boolean -> PrefValue(BOOLEAN, value.toString())
                is Int -> PrefValue(INT, value.toString())
                is Long -> PrefValue(LONG, value.toString())
                is Float -> PrefValue(FLOAT, value.toString())
                is String -> PrefValue(STRING, value)
                is Set<*> -> PrefValue(STRING_SET, values = value.filterIsInstance<String>())
                else -> null
            }

            private const val BOOLEAN = "bool"
            private const val INT = "int"
            private const val LONG = "long"
            private const val FLOAT = "float"
            private const val STRING = "string"
            private const val STRING_SET = "stringSet"
        }
    }
}
