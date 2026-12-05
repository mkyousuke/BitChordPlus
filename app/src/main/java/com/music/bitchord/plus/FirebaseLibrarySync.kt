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
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.drop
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
import kotlinx.serialization.json.booleanOrNull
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
import java.net.URLDecoder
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
 * Automatic real-time bidirectional Firebase RTDB Library Sync matching Desktop
 * `desktop/src/features/FirebaseLibrarySync.js`:
 * - Endpoint: `<firebaseUrl>/rooms/<roomCode>/library_sync.json`
 * - Always active when Firebase URL + Room Code are configured (no manual sync needed).
 * - Uses 1 persistent SSE stream + diff-only startup push + debounced multi-path PATCHes
 *   (1 HTTP write per flush) so Firebase Spark quotas stay minimal.
 */
object FirebaseLibrarySync {
    private const val TAG = "FirebaseLibrarySync"
    private const val PREFS_NAME = "bitchord_library_sync"
    private const val KEY_RECENT_PLAYS = "recent_plays"
    private const val MAX_RECENT_PLAYS = 15
    private const val FLUSH_DELAY_MS = 1200L
    private const val SSE_TOKEN_REFRESH_MS = 50L * 60L * 1000L
    private const val STARTUP_RECENCY_DIFF_LIMIT = 50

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

    private val _remoteCatalogRefreshSignal = MutableSharedFlow<Long>(extraBufferCapacity = 4)
    val remoteCatalogRefreshSignal: SharedFlow<Long> = _remoteCatalogRefreshSignal.asSharedFlow()

    private val pushMutex = Mutex()
    private val pendingRecency = ConcurrentHashMap<String, Long>()
    private val lastPushedPlayAt = ConcurrentHashMap<String, Long>()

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
    private var networkJob: Job? = null

    @Volatile
    private var activeSseCall: Call? = null

    @Volatile
    private var pendingFoldersDirty = false

    @Volatile
    private var pendingPinsDirty = false

    @Volatile
    private var pendingPlaysDirty = false

    @Volatile
    private var pendingCatalogMutatedAt = 0L

    @Volatile
    private var catalogPrimed = false

    @Volatile
    private var lastSeenCatalogTs = 0L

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
            }.getOrDefault(emptyList()).take(MAX_RECENT_PLAYS)
        }
    }

    fun start() {
        if (started) return
        started = true
        observeConnectivity()
        launchConnections()
    }

    fun stop() {
        started = false
        networkJob?.cancel()
        networkJob = null
        sseJob?.cancel()
        sseJob = null
        activeSseCall?.cancel()
        activeSseCall = null
        _state.update { it.copy(connected = false) }
    }

    fun reconnect() {
        if (!started) {
            start()
            return
        }
        sseJob?.cancel()
        activeSseCall?.cancel()
        activeSseCall = null
        _state.update { it.copy(connected = false, lastError = null) }
        launchConnections()
    }

    /** Re-opens the SSE stream when returning to foreground if it dropped silently. */
    fun ensureConnectedAsync() {
        if (!started) {
            start()
            return
        }
        if (sseJob?.isActive != true || activeSseCall == null) {
            reconnect()
        }
    }

    fun syncNowAsync() {
        scope.launch {
            val remote = pullOnce()
            queueLocalDiffs(remote)
            flushPendingPush()
        }
    }

    private fun observeConnectivity() {
        if (networkJob?.isActive == true) return
        networkJob = scope.launch {
            AppSettings.isNetworkConnected.drop(1).collect { online ->
                if (!started) return@collect
                if (online) {
                    if (sseJob?.isActive != true || !_state.value.connected) {
                        reconnect()
                    }
                    schedulePushFlush()
                } else {
                    activeSseCall?.cancel()
                    _state.update { it.copy(connected = false) }
                }
            }
        }
    }

    private fun launchConnections() {
        sseJob?.cancel()
        sseJob = scope.launch {
            val remote = pullOnce()
            queueLocalDiffs(remote)
            flushPendingPush()
            runSseLoop()
        }
    }

    fun schedulePush(
        includeFolders: Boolean = false,
        includeRecency: Boolean = false,
        includePins: Boolean = false,
    ) {
        if (baseLibrarySyncUrl() == null) return
        if (includeFolders) pendingFoldersDirty = true
        if (includePins) pendingPinsDirty = true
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

    /** Broadcasts that YouTube Music library/likes/playlists changed on this device. */
    fun notifyCatalogMutated() {
        if (baseLibrarySyncUrl() == null) return
        val now = System.currentTimeMillis()
        pendingCatalogMutatedAt = maxOf(pendingCatalogMutatedAt, now)
        schedulePushFlush()
    }

    fun recordRecentPlay(
        song: Song,
        playedAt: Long = System.currentTimeMillis(),
        contextPlaylistId: String? = null,
    ) {
        if (song.videoId.isBlank()) return
        if (baseLibrarySyncUrl() == null) return

        val prevAt = lastPushedPlayAt[song.videoId] ?: 0L
        if (playedAt - prevAt < 45_000L) return
        lastPushedPlayAt[song.videoId] = playedAt
        if (lastPushedPlayAt.size > 64) {
            val oldestKey = lastPushedPlayAt.entries.minByOrNull { it.value }?.key
            if (oldestKey != null) lastPushedPlayAt.remove(oldestKey)
        }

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
            deviceId = localDeviceLabel(),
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
            delay(FLUSH_DELAY_MS)
            flushPendingPush()
        }
    }

    private fun queueLocalDiffs(remote: JsonObject?) {
        val rFolders = remote?.get("folders") as? JsonObject
        val rRecency = remote?.get("recency") as? JsonObject
        val rPinned = remote?.get("pinned") as? JsonObject

        val localFolders = AppSettings.playlistFolders.value
        val tombstones = AppSettings.exportFolderTombstones()
        for (f in localFolders) {
            val safeId = sanitizeFirebaseKey(f.id)
            val rf = rFolders?.get(safeId) as? JsonObject
            val rUpdated = (rf?.get("updatedAt") as? JsonPrimitive)?.longOrNull ?: 0L
            val rDeleted = (rf?.get("deleted") as? JsonPrimitive)?.booleanOrNull == true
            val lIds = f.playlistIds.map { it.removePrefix("VL") }.filter { it.isNotBlank() }.distinct()
            val rIds = (rf?.get("playlistIds") as? JsonArray)
                ?.mapNotNull { (it as? JsonPrimitive)?.content?.removePrefix("VL") }
                ?.distinct()
                .orEmpty()
            if (rf == null || (!rDeleted && f.updatedAt > rUpdated) || (!rDeleted && f.updatedAt >= rUpdated && lIds != rIds)) {
                pendingFoldersDirty = true
                break
            }
        }
        if (!pendingFoldersDirty && rFolders != null) {
            for ((fid, delTs) in tombstones) {
                val rf = rFolders[sanitizeFirebaseKey(fid)] as? JsonObject ?: continue
                val rUpdated = (rf["updatedAt"] as? JsonPrimitive)?.longOrNull ?: 0L
                val rDeleted = (rf["deleted"] as? JsonPrimitive)?.booleanOrNull == true
                if (!rDeleted && delTs > rUpdated) {
                    pendingFoldersDirty = true
                    break
                }
            }
        }

        val (pinKeys, pinUpdatedAt) = AppSettings.exportPinnedKeysForFirebase()
        val rPinUpdated = (rPinned?.get("updatedAt") as? JsonPrimitive)?.longOrNull ?: 0L
        if (pinUpdatedAt > rPinUpdated && pinKeys.isNotEmpty()) {
            pendingPinsDirty = true
        }

        val topRecency = AppSettings.libraryRecents.value.entries
            .mapNotNull { (k, v) ->
                val norm = normalizeSyncId(k)
                if (norm.isNotEmpty() && v > 0L) sanitizeFirebaseKey(norm) to v else null
            }
            .groupBy({ it.first }, { it.second })
            .mapValues { (_, list) -> list.max() }
            .entries
            .sortedByDescending { it.value }
            .take(STARTUP_RECENCY_DIFF_LIMIT)
        for ((sk, lTs) in topRecency) {
            val rTs = (rRecency?.get(sk) as? JsonPrimitive)?.longOrNull ?: 0L
            if (lTs > rTs + 1000L) {
                pendingRecency[sk] = maxOf(pendingRecency[sk] ?: 0L, lTs)
            }
        }
    }

    private suspend fun flushPendingPush() = pushMutex.withLock {
        if (!AppSettings.isNetworkConnected.value) return@withLock
        val baseUrl = baseLibrarySyncUrl() ?: return@withLock

        val recSnapshot = HashMap(pendingRecency)
        val doFolders = pendingFoldersDirty
        val doPins = pendingPinsDirty
        val doPlays = pendingPlaysDirty
        val catalogAt = pendingCatalogMutatedAt

        if (recSnapshot.isEmpty() && !doFolders && !doPins && !doPlays && catalogAt == 0L) return@withLock

        pendingRecency.clear()
        pendingFoldersDirty = false
        pendingPinsDirty = false
        pendingPlaysDirty = false
        pendingCatalogMutatedAt = 0L

        val now = System.currentTimeMillis()
        val rootPatch = mutableMapOf<String, JsonElement>()
        rootPatch["updatedAt"] = JsonPrimitive(now)

        // Single multi-path PATCH to `/library_sync.json` (1 Firebase write instead of multiple).
        for ((k, ts) in recSnapshot) {
            rootPatch["recency/$k"] = JsonPrimitive(ts)
        }

        if (doFolders) {
            val folders = AppSettings.playlistFolders.value
            val tombstones = AppSettings.exportFolderTombstones()
            for (f in folders) {
                val payload = RemoteFolderPayload(
                    id = f.id,
                    name = f.name,
                    color = f.color.ifBlank { "#ff0033" },
                    playlistIds = f.playlistIds.map { it.removePrefix("VL") }.filter { it.isNotBlank() }.distinct(),
                    updatedAt = if (f.updatedAt > 0L) f.updatedAt else now,
                    deleted = false,
                )
                rootPatch["folders/${sanitizeFirebaseKey(f.id)}"] =
                    json.encodeToJsonElement(RemoteFolderPayload.serializer(), payload)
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
                    rootPatch["folders/$safeFid"] =
                        json.encodeToJsonElement(RemoteFolderPayload.serializer(), payload)
                }
            }
        }

        if (doPins) {
            val (keys, pinUpdatedAt) = AppSettings.exportPinnedKeysForFirebase()
            rootPatch["pinned"] = buildJsonObject {
                put("keys", JsonArray(keys.map { JsonPrimitive(it) }))
                put("updatedAt", JsonPrimitive(if (pinUpdatedAt > 0L) pinUpdatedAt else now))
            }
        }

        if (doPlays) {
            val playsCopy = synchronized(recentPlaysLock) { localRecentPlays.take(MAX_RECENT_PLAYS) }
            rootPatch["recentPlays"] = json.encodeToJsonElement(recentPlaysSerializer, playsCopy)
        }

        if (catalogAt > 0L) {
            lastSeenCatalogTs = maxOf(lastSeenCatalogTs, catalogAt)
            rootPatch["catalogUpdatedAt"] = JsonPrimitive(catalogAt)
            rootPatch["catalogBy"] = JsonPrimitive(localDeviceLabel())
        }

        val ok = patchJson("$baseUrl/library_sync.json", JsonObject(rootPatch).toString())
        if (ok) {
            _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
        } else {
            for ((k, v) in recSnapshot) pendingRecency[k] = maxOf(pendingRecency[k] ?: 0L, v)
            if (doFolders) pendingFoldersDirty = true
            if (doPins) pendingPinsDirty = true
            if (doPlays) pendingPlaysDirty = true
            if (catalogAt > 0L) pendingCatalogMutatedAt = maxOf(pendingCatalogMutatedAt, catalogAt)
        }
    }

    private suspend fun pullOnce(): JsonObject? {
        if (!AppSettings.isNetworkConnected.value) return null
        val baseUrl = baseLibrarySyncUrl() ?: return null
        val raw = getJson("$baseUrl/library_sync.json") ?: return null
        val root = runCatching { json.parseToJsonElement(raw) as? JsonObject }.getOrNull() ?: return null
        mergeRootJson(root)
        _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
        return root
    }

    private suspend fun runSseLoop() {
        var backoffMs = 1500L
        while (scope.isActive && started) {
            if (!AppSettings.isNetworkConnected.value) {
                _state.update { it.copy(connected = false) }
                delay(3000L)
                continue
            }
            val baseUrl = baseLibrarySyncUrl()
            if (baseUrl == null) {
                _state.update { it.copy(connected = false) }
                delay(5000L)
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
                val openedAt = System.currentTimeMillis()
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
                        while (scope.isActive && started && AppSettings.isNetworkConnected.value) {
                            if (System.currentTimeMillis() - openedAt > SSE_TOKEN_REFRESH_MS) {
                                break
                            }
                            val line = reader.readLine() ?: break
                            when {
                                line.startsWith("event:") -> eventName = line.substringAfter("event:").trim()
                                line.startsWith("data:") -> {
                                    if (dataBuf.isNotEmpty()) dataBuf.append('\n')
                                    dataBuf.append(line.substringAfter("data:").trim())
                                }
                                line.isEmpty() -> {
                                    if (dataBuf.isNotEmpty()) {
                                        val shouldReopen = handleSseEvent(eventName, dataBuf.toString())
                                        dataBuf.setLength(0)
                                        if (shouldReopen) break
                                    } else if (eventName == "auth_revoked" || eventName == "cancel") {
                                        eventName = ""
                                        break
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
            backoffMs = (backoffMs * 2L).coerceAtMost(30_000L)
        }
    }

    /** Returns `true` when Firebase requested stream reset / token refresh (`auth_revoked` / `cancel`). */
    private fun handleSseEvent(eventName: String, rawData: String): Boolean {
        if (eventName == "auth_revoked" || eventName == "cancel") return true
        if (eventName == "keep-alive") return false
        val envelope = runCatching { json.parseToJsonElement(rawData) as? JsonObject }.getOrNull() ?: return false
        val path = (envelope["path"] as? JsonPrimitive)?.content ?: return false
        val data = envelope["data"] ?: return false

        when {
            path == "/" && data is JsonObject -> mergeRootJson(expandSlashKeys(data))
            path == "/recency" && data is JsonObject -> mergeRecencyObject(data)
            path.startsWith("/recency/") -> {
                val key = decodeSegment(path.removePrefix("/recency/").trim('/'))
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
                val folderId = decodeSegment(remainder.substringBefore('/'))
                if (folderId.isNotEmpty() && !remainder.contains('/')) {
                    if (data is JsonNull) {
                        val tomb = RemoteFolderPayload(id = folderId, updatedAt = System.currentTimeMillis(), deleted = true)
                        AppSettings.mergeRemotePlaylistFolders(mapOf(folderId to tomb))
                    } else if (data is JsonObject) {
                        val decoded = runCatching {
                            json.decodeFromJsonElement(RemoteFolderPayload.serializer(), data)
                        }.getOrNull()
                        if (decoded != null) {
                            val effectiveId = decoded.id.ifBlank { folderId }
                            if (AppSettings.mergeRemotePlaylistFolders(mapOf(effectiveId to decoded.copy(id = effectiveId)))) {
                                _state.update { it.copy(lastSyncAt = System.currentTimeMillis()) }
                            }
                        }
                    }
                } else {
                    scope.launch { pullOnce() }
                }
            }
            path == "/pinned" && data is JsonObject -> mergePinnedObject(data)
            path.startsWith("/pinned/") -> scope.launch { pullOnce() }
            path == "/recentPlays" && data is JsonArray -> mergeRecentPlaysArray(data)
            path == "/catalogUpdatedAt" -> {
                val ts = (data as? JsonPrimitive)?.longOrNull ?: 0L
                handleRemoteCatalogSignal(ts, "")
            }
        }
        _state.update { it.copy(lastSyncAt = System.currentTimeMillis(), lastError = null) }
        return false
    }

    /** Multi-path PATCH SSE payloads can contain flat keys like `"folders/abc"` or `"recency/id"`. */
    private fun expandSlashKeys(obj: JsonObject): JsonObject {
        if (obj.keys.none { '/' in it }) return obj
        val root = LinkedHashMap<String, MutableMap<String, JsonElement>>()
        val topLevel = LinkedHashMap<String, JsonElement>()
        for ((k, v) in obj) {
            if ('/' !in k) {
                topLevel[k] = v
                continue
            }
            val group = k.substringBefore('/')
            val child = k.substringAfter('/')
            if (group.isNotEmpty() && child.isNotEmpty()) {
                root.getOrPut(group) { LinkedHashMap() }[child] = v
            }
        }
        for ((group, children) in root) {
            val merged = LinkedHashMap<String, JsonElement>()
            (topLevel[group] as? JsonObject)?.let { merged.putAll(it) }
            merged.putAll(children)
            topLevel[group] = JsonObject(merged)
        }
        return JsonObject(topLevel)
    }

    private fun mergeRootJson(rawRoot: JsonObject) {
        val root = expandSlashKeys(rawRoot)
        (root["recency"] as? JsonObject)?.let { mergeRecencyObject(it) }
        (root["folders"] as? JsonObject)?.let { mergeFoldersObject(it) }
        (root["pinned"] as? JsonObject)?.let { mergePinnedObject(it) }
        (root["recentPlays"] as? JsonArray)?.let { mergeRecentPlaysArray(it) }
        val catTs = (root["catalogUpdatedAt"] as? JsonPrimitive)?.longOrNull ?: 0L
        val catBy = (root["catalogBy"] as? JsonPrimitive)?.content.orEmpty()
        handleRemoteCatalogSignal(catTs, catBy)
    }

    private fun handleRemoteCatalogSignal(ts: Long, by: String) {
        if (ts <= 0L) return
        if (!catalogPrimed) {
            catalogPrimed = true
            lastSeenCatalogTs = maxOf(lastSeenCatalogTs, ts)
            return
        }
        if (ts <= lastSeenCatalogTs) return
        lastSeenCatalogTs = ts
        if (by.isNotEmpty() && by == localDeviceLabel()) return
        _remoteCatalogRefreshSignal.tryEmit(ts)
    }

    private fun mergePinnedObject(obj: JsonObject) {
        val keysArr = obj["keys"] as? JsonArray ?: return
        val keys = keysArr.mapNotNull { (it as? JsonPrimitive)?.content?.trim()?.takeIf { s -> s.isNotEmpty() } }
        val updatedAt = (obj["updatedAt"] as? JsonPrimitive)?.longOrNull ?: 0L
        AppSettings.mergeRemotePinnedKeys(keys, updatedAt)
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

    private fun localDeviceLabel(): String =
        AppSettings.replaySyncDeviceId.value.ifBlank { Build.MODEL ?: "android" }

    /** Always active whenever URL + Room Code are configured (independent of Connect remote toggle). */
    private fun baseLibrarySyncUrl(): String? {
        if (AppSettings.bitchordPlusDisabled.value) return null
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

    private fun decodeSegment(segment: String): String =
        runCatching { URLDecoder.decode(segment, "UTF-8") }.getOrDefault(segment)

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
