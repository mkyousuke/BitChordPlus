package com.music.bitchord.plus

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import com.music.bitchord.data.DebugLog as Log
import com.music.bitchord.data.Http
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.data.settings.PlaylistFolder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

@Serializable
data class RemoteFolderPayload(
    val id: String = "",
    val name: String = "",
    val color: String = "#ff0033",
    val playlistIds: List<String> = emptyList(),
    val updatedAt: Long = 0L,
    val deleted: Boolean = false,
)

@Serializable
data class RemoteRecentPlay(
    val videoId: String = "",
    val title: String = "",
    val artist: String = "",
    val artistId: String = "",
    val albumId: String = "",
    val playlistId: String = "",
    val playedAt: Long = 0L,
    val deviceId: String = "",
)

data class LibrarySyncStatus(
    val connected: Boolean = false,
    val lastSyncAt: Long = 0L,
    val lastError: String? = null,
)

/**
 * Real-time bidirectional Firebase RTDB Library Sync matching Desktop
 * `desktop/src/features/FirebaseLibrarySync.js`:
 * - Endpoint: `<firebaseUrl>/rooms/<roomCode>/library_sync.json`
 * - Syncs `recency` (library item timestamps), `folders` (LWW with deletion tombstones),
 *   and `recentPlays` (live track plays updating recency order for existing library items).
 */
object FirebaseLibrarySync {
    private const val TAG = "FirebaseLibrarySync"
    private const val PREFS_NAME = "bitchord_library_sync"
    private const val KEY_RECENT_PLAYS = "recent_plays"
    private const val MAX_RECENT_PLAYS = 40

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val recentPlaysSerializer = ListSerializer(RemoteRecentPlay.serializer())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val sseClient by lazy {
        Http.client.newBuilder()
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .build()
    }

    private val _state = MutableStateFlow(LibrarySyncStatus())
    val state: StateFlow<LibrarySyncStatus> = _state.asStateFlow()

    private val pushMutex = Mutex()
    private val pendingRecency = ConcurrentHashMap<String, Long>()

    @Volatile
    private var prefs: SharedPreferences? = null

    @Volatile
    private var appContext: Context? = null

    @Volatile
    private var started = false

    @Volatile
    private var sseJob: Job? = null

    @Volatile
    private var pushJob: Job? = null

    @Volatile
    private var activeSseCall: Call? = null

    @Volatile
    private var pendingFoldersDirty = false

    @Volatile
    private var pendingPlaysDirty = false

    private val recentPlaysLock = Any()
    private var localRecentPlays: List<RemoteRecentPlay> = emptyList()

    fun init(context: Context) {
        val ctx = context.applicationContext
        appContext = ctx
        val p = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs = p
        synchronized(recentPlaysLock) {
            localRecentPlays = runCatching {
                val raw = p.getString(KEY_RECENT_PLAYS, null) ?: return@runCatching emptyList()
                json.decodeFromString(recentPlaysSerializer, raw)
            }.getOrDefault(emptyList())
        }
    }

    fun start() {
        if (started) return
        started = true
        launchConnections()
    }

    fun stop() {
        started = false
        sseJob?.cancel()
        sseJob = null
        activeSseCall?.cancel()
        activeSseCall = null
        _state.update { it.copy(connected = false) }
    }

    fun reconnect() {
        if (!started) return
        sseJob?.cancel()
        activeSseCall?.cancel()
        activeSseCall = null
        _state.update { it.copy(connected = false, lastError = null) }
        launchConnections()
    }

    fun syncNowAsync() {
        scope.launch {
            pullOnce()
            flushPendingPush()
        }
    }

    private fun launchConnections() {
        sseJob?.cancel()
        sseJob = scope.launch {
            pullOnce()
            if (AppSettings.playlistFolders.value.isNotEmpty() || AppSettings.libraryRecents.value.isNotEmpty()) {
                // Push local state once cleanly on startup so fresh devices converge
                pendingFoldersDirty = AppSettings.playlistFolders.value.isNotEmpty()
                AppSettings.libraryRecents.value.entries
                    .sortedByDescending { it.value }
                    .take(80)
                    .forEach { (k, v) ->
                        val norm = normalizeSyncId(k)
                        if (norm.isNotEmpty() && v > 0L) {
                            val safe = sanitizeFirebaseKey(norm)
                            pendingRecency[safe] = maxOf(pendingRecency[safe] ?: 0L, v)
                        }
                    }
                if (pendingFoldersDirty || pendingRecency.isNotEmpty()) {
                    flushPendingPush()
                }
            }
            runSseLoop()
        }
    }

    fun schedulePush(includeFolders: Boolean = false, includeRecency: Boolean = false) {
        if (!AppSettings.ytmConnectEnabled.value) return
        if (baseLibrarySyncUrl() == null) return

        if (includeFolders) {
            pendingFoldersDirty = true
        }
        if (includeRecency) {
            val latest = AppSettings.libraryRecents.value.entries
                .sortedByDescending { it.value }
                .take(16)
            for ((k, ts) in latest) {
                if (ts <= 0L) continue
                val norm = normalizeSyncId(k)
                if (norm.isEmpty()) continue
                val safeKey = sanitizeFirebaseKey(norm)
                pendingRecency[safeKey] = maxOf(pendingRecency[safeKey] ?: 0L, ts)
            }
        }
        schedulePushFlush()
    }

    fun recordRecentPlay(
        song: Song,
        playedAt: Long = System.currentTimeMillis(),
        contextPlaylistId: String? = null,
    ) {
        if (!AppSettings.ytmConnectEnabled.value) return
        if (song.videoId.isBlank()) return
        if (baseLibrarySyncUrl() == null) return

        val deviceLabel = AppSettings.replaySyncDeviceId.value
            .ifBlank { Build.MODEL ?: "android" }
        val cleanArtistId = normalizeSyncId(song.artistId.orEmpty())
        val cleanAlbumId = normalizeSyncId(song.albumId.orEmpty())
        val cleanPlaylistId = normalizeSyncId(contextPlaylistId.orEmpty())

        val entry = RemoteRecentPlay(
            videoId = song.videoId,
            title = song.title,
            artist = song.artist,
            artistId = cleanArtistId,
            albumId = cleanAlbumId,
            playlistId = cleanPlaylistId,
            playedAt = playedAt,
            deviceId = deviceLabel,
        )

        synchronized(recentPlaysLock) {
            val bucket = "${entry.videoId}_${entry.playedAt / 30_000L}"
            val deduped = localRecentPlays.filterNot {
                "${it.videoId}_${it.playedAt / 30_000L}" == bucket
            }
            localRecentPlays = (listOf(entry) + deduped).take(MAX_RECENT_PLAYS)
            persistRecentPlaysLocked()
        }

        if (cleanArtistId.isNotEmpty()) pendingRecency[sanitizeFirebaseKey(cleanArtistId)] = playedAt
        if (cleanAlbumId.isNotEmpty()) pendingRecency[sanitizeFirebaseKey(cleanAlbumId)] = playedAt
        if (cleanPlaylistId.isNotEmpty()) pendingRecency[sanitizeFirebaseKey(cleanPlaylistId)] = playedAt
        pendingPlaysDirty = true
        schedulePushFlush()
    }

    private fun schedulePushFlush() {
        pushJob?.cancel()
        pushJob = scope.launch {
            delay(400L)
            flushPendingPush()
        }
    }

    private suspend fun flushPendingPush() = pushMutex.withLock {
        val baseUrl = baseLibrarySyncUrl() ?: return@withLock

        val recSnapshot = HashMap(pendingRecency)
        pendingRecency.clear()
        val doFolders = pendingFoldersDirty
        pendingFoldersDirty = false
        val doPlays = pendingPlaysDirty
        pendingPlaysDirty = false

        if (recSnapshot.isEmpty() && !doFolders && !doPlays) return@withLock

        val now = System.currentTimeMillis()
        val rootPatch = mutableMapOf<String, JsonElement>()
        rootPatch["updatedAt"] = JsonPrimitive(now)

        if (recSnapshot.isNotEmpty()) {
            val recBody = buildJsonObject {
                for ((k, ts) in recSnapshot) {
                    put(k, ts)
                }
            }.toString()
            patchJson("$baseUrl/library_sync/recency.json", recBody)
        }

        if (doFolders) {
            val folders = AppSettings.playlistFolders.value
            val tombstones = AppSettings.exportFolderTombstones()
            val foldersMap = buildJsonObject {
                for (f in folders) {
                    val payload = RemoteFolderPayload(
                        id = f.id,
                        name = f.name,
                        color = f.color.ifBlank { "#ff0033" },
                        playlistIds = f.playlistIds,
                        updatedAt = if (f.updatedAt > 0L) f.updatedAt else now,
                        deleted = false,
                    )
                    put(sanitizeFirebaseKey(f.id), json.encodeToJsonElement(RemoteFolderPayload.serializer(), payload))
                }
                for ((fid, delTs) in tombstones) {
                    val safeFid = sanitizeFirebaseKey(fid)
                    if (folders.none { sanitizeFirebaseKey(it.id) == safeFid } && delTs > 0L) {
                        val payload = RemoteFolderPayload(
                            id = fid,
                            name = "",
                            color = "#ff0033",
                            playlistIds = emptyList(),
                            updatedAt = delTs,
                            deleted = true,
                        )
                        put(safeFid, json.encodeToJsonElement(RemoteFolderPayload.serializer(), payload))
                    }
                }
            }
            patchJson("$baseUrl/library_sync/folders.json", foldersMap.toString())
        }

        if (doPlays) {
            val playsCopy = synchronized(recentPlaysLock) { localRecentPlays }
            rootPatch["recentPlays"] = json.encodeToJsonElement(recentPlaysSerializer, playsCopy)
        }

        val rootOk = patchJson("$baseUrl/library_sync.json", JsonObject(rootPatch).toString())
        if (rootOk) {
            _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
        }
    }

    private suspend fun pullOnce() {
        val baseUrl = baseLibrarySyncUrl() ?: return
        val raw = getJson("$baseUrl/library_sync.json") ?: return
        val root = runCatching { json.parseToJsonElement(raw) as? JsonObject }.getOrNull() ?: return
        mergeRootJson(root)
        _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
    }

    private suspend fun runSseLoop() {
        var backoffMs = 1500L
        while (scope.isActive && started) {
            if (!AppSettings.ytmConnectEnabled.value) {
                _state.update { it.copy(connected = false) }
                delay(4000L)
                continue
            }
            val baseUrl = baseLibrarySyncUrl()
            if (baseUrl == null) {
                _state.update { it.copy(connected = false) }
                delay(4000L)
                continue
            }

            try {
                val authedUrl = FirebaseAuthManager.appendAuth("$baseUrl/library_sync.json")
                val request = Request.Builder()
                    .url(authedUrl)
                    .header("Accept", "text/event-stream")
                    .header("Cache-Control", "no-cache")
                    .build()
                val call = sseClient.newCall(request)
                activeSseCall = call
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    backoffMs = 1500L
                    _state.update { it.copy(connected = true, lastError = null) }
                    val body = response.body ?: throw IllegalStateException("Empty SSE body")
                    BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8)).use { reader ->
                        var eventName = ""
                        val dataBuf = StringBuilder()
                        while (scope.isActive && started && AppSettings.ytmConnectEnabled.value) {
                            val line = reader.readLine() ?: break
                            when {
                                line.startsWith("event:") -> eventName = line.substringAfter("event:").trim()
                                line.startsWith("data:") -> {
                                    if (dataBuf.isNotEmpty()) dataBuf.append('\n')
                                    dataBuf.append(line.substringAfter("data:").trim())
                                }
                                line.isEmpty() -> {
                                    if (dataBuf.isNotEmpty()) {
                                        handleSseEvent(eventName, dataBuf.toString())
                                        dataBuf.setLength(0)
                                    }
                                    eventName = ""
                                }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                if (!scope.isActive || !started) break
                _state.update { it.copy(connected = false, lastError = e.message) }
            } finally {
                activeSseCall = null
            }

            if (!scope.isActive || !started) break
            delay(backoffMs)
            backoffMs = (backoffMs * 2L).coerceAtMost(15_000L)
        }
    }

    private fun handleSseEvent(eventName: String, rawData: String) {
        if (eventName == "keep-alive" || eventName == "cancel" || eventName == "auth_revoked") return
        val envelope = runCatching { json.parseToJsonElement(rawData) as? JsonObject }.getOrNull() ?: return
        val path = (envelope["path"] as? JsonPrimitive)?.content ?: return
        val data = envelope["data"] ?: return
        if (data is JsonNull) return

        when {
            path == "/" && data is JsonObject -> mergeRootJson(data)
            path == "/recency" && data is JsonObject -> mergeRecencyObject(data)
            path.startsWith("/recency/") -> {
                val key = path.removePrefix("/recency/").trim('/')
                val ts = (data as? JsonPrimitive)?.longOrNull
                if (key.isNotEmpty() && ts != null && ts > 0L) {
                    if (AppSettings.mergeRemoteLibraryRecents(mapOf(key to ts))) {
                        _state.update { it.copy(lastSyncAt = System.currentTimeMillis()) }
                    }
                }
            }
            path == "/folders" && data is JsonObject -> mergeFoldersObject(data)
            path.startsWith("/folders/") -> {
                val remainder = path.removePrefix("/folders/").trim('/')
                val folderId = remainder.substringBefore('/')
                if (folderId.isNotEmpty() && !remainder.contains('/') && data is JsonObject) {
                    val decoded = runCatching {
                        json.decodeFromJsonElement(RemoteFolderPayload.serializer(), data)
                    }.getOrNull()
                    if (decoded != null) {
                        val effectiveId = decoded.id.ifBlank { folderId }
                        if (AppSettings.mergeRemotePlaylistFolders(mapOf(effectiveId to decoded.copy(id = effectiveId)))) {
                            _state.update { it.copy(lastSyncAt = System.currentTimeMillis()) }
                        }
                    }
                } else {
                    scope.launch { pullOnce() }
                }
            }
            path == "/recentPlays" && data is JsonArray -> mergeRecentPlaysArray(data)
        }
        _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
    }

    private fun mergeRootJson(root: JsonObject) {
        (root["recency"] as? JsonObject)?.let { mergeRecencyObject(it) }
        (root["folders"] as? JsonObject)?.let { mergeFoldersObject(it) }
        (root["recentPlays"] as? JsonArray)?.let { mergeRecentPlaysArray(it) }
    }

    private fun mergeRecencyObject(obj: JsonObject) {
        val recMap = HashMap<String, Long>(obj.size)
        for ((k, v) in obj) {
            val ts = (v as? JsonPrimitive)?.longOrNull ?: continue
            if (ts > 0L) recMap[k] = ts
        }
        if (recMap.isNotEmpty()) {
            AppSettings.mergeRemoteLibraryRecents(recMap)
        }
    }

    private fun mergeFoldersObject(obj: JsonObject) {
        val folderMap = HashMap<String, RemoteFolderPayload>(obj.size)
        for ((k, v) in obj) {
            val fObj = v as? JsonObject ?: continue
            val parsed = runCatching {
                json.decodeFromJsonElement(RemoteFolderPayload.serializer(), fObj)
            }.getOrNull() ?: continue
            val id = parsed.id.ifBlank { k }
            if (id.isNotBlank()) {
                folderMap[id] = parsed.copy(id = id)
            }
        }
        if (folderMap.isNotEmpty()) {
            AppSettings.mergeRemotePlaylistFolders(folderMap)
        }
    }

    private fun mergeRecentPlaysArray(arr: JsonArray) {
        val remotePlays = arr.mapNotNull { el ->
            runCatching { json.decodeFromJsonElement(RemoteRecentPlay.serializer(), el) }.getOrNull()
        }
        if (remotePlays.isEmpty()) return

        val recMap = HashMap<String, Long>()
        var addedLocal = false
        synchronized(recentPlaysLock) {
            val seen = localRecentPlays.mapTo(HashSet()) { "${it.videoId}_${it.playedAt / 30_000L}" }
            val merged = localRecentPlays.toMutableList()
            for (p in remotePlays) {
                if (p.videoId.isBlank() || p.playedAt <= 0L) continue
                val bucket = "${p.videoId}_${p.playedAt / 30_000L}"
                if (seen.add(bucket)) {
                    merged.add(p)
                    addedLocal = true
                }
                val refs = listOf(p.artistId, p.albumId, p.playlistId).filter { it.isNotBlank() }
                for (ref in refs) {
                    recMap[ref] = maxOf(recMap[ref] ?: 0L, p.playedAt)
                }
            }
            if (addedLocal) {
                localRecentPlays = merged.sortedByDescending { it.playedAt }.take(MAX_RECENT_PLAYS)
                persistRecentPlaysLocked()
            }
        }
        if (recMap.isNotEmpty()) {
            AppSettings.mergeRemoteLibraryRecents(recMap)
        }
    }

    private fun persistRecentPlaysLocked() {
        val p = prefs ?: return
        runCatching {
            p.edit().putString(
                KEY_RECENT_PLAYS,
                json.encodeToString(recentPlaysSerializer, localRecentPlays),
            ).apply()
        }
    }

    private fun baseLibrarySyncUrl(): String? {
        if (!AppSettings.ytmConnectEnabled.value) return null
        val url = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        val room = AppSettings.ytmConnectRoomCode.value.trim().uppercase()
        if (!url.startsWith("http") || room.isEmpty()) return null
        val encodedRoom = URLEncoder.encode(room, "UTF-8")
        return "$url/rooms/$encodedRoom"
    }

    private fun normalizeSyncId(raw: String): String {
        val clean = raw.trim()
        if (clean.isEmpty()) return ""
        return when {
            clean.startsWith("local:playlist:") -> clean.removePrefix("local:playlist:").removePrefix("VL")
            clean.startsWith("VL") -> clean.removePrefix("VL")
            clean.startsWith("MPLAUC") -> clean.removePrefix("MPLA")
            clean.startsWith("artist:") -> clean.removePrefix("artist:")
            clean.startsWith("album:") -> clean.removePrefix("album:")
            clean.startsWith("playlist:") -> clean.removePrefix("playlist:")
            else -> clean
        }
    }

    private fun sanitizeFirebaseKey(key: String): String =
        key.replace(Regex("[.\\$#\\[\\]/]"), "_")

    private suspend fun getJson(url: String): String? = runCatching {
        val authed = FirebaseAuthManager.appendAuth(url)
        val req = Request.Builder().url(authed).build()
        Http.client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return@runCatching null
            val text = resp.body?.string()?.trim() ?: return@runCatching null
            if (text.isEmpty() || text == "null") null else text
        }
    }.getOrNull()

    private suspend fun patchJson(url: String, body: String): Boolean = runCatching {
        val authed = FirebaseAuthManager.appendAuth(url)
        val req = Request.Builder()
            .url(authed)
            .patch(body.toRequestBody(jsonMediaType))
            .build()
        Http.client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                Log.w(TAG, "PATCH $url failed: HTTP ${resp.code}")
            }
            resp.isSuccessful
        }
    }.getOrDefault(false)
}
