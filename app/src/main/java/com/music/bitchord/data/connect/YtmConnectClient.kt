package com.music.bitchord.data.connect

import com.music.bitchord.data.DebugLog as Log
import com.music.bitchord.data.Http
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.plus.FirebaseAuthManager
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
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

enum class PlaybackTarget {
    PHONE,
    PC,
}

enum class ConnectStatus {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    ERROR,
}

@Serializable
data class YtmQueueTrack(
    val id: String = "",
    val title: String = "",
    val artist: String = "",
    val artistId: String = "",
    val album: String = "",
    val albumId: String = "",
    val artwork: String = "",
    val duration: Int = 0,
) {
    fun toSong(): Song {
        val cleanId = id.trim()
        val durationStr = if (duration > 0) "${duration / 60}:${"%02d".format(duration % 60)}" else null
        return Song(
            videoId = cleanId,
            title = title.ifBlank { "YouTube Music" },
            artist = artist.ifBlank { "YouTube Music" },
            artistId = artistId.takeIf { it.isNotBlank() },
            thumbnailUrl = artwork.ifBlank {
                if (cleanId.isNotBlank()) "https://i.ytimg.com/vi/$cleanId/hqdefault.jpg" else null
            },
            durationText = durationStr,
            albumName = album.takeIf { it.isNotBlank() },
            albumId = albumId.takeIf { it.isNotBlank() },
        )
    }
}

data class LocalHandoffSnapshot(
    val songs: List<Song>,
    val index: Int,
    val positionMs: Long,
    val isPlaying: Boolean,
)

@Serializable
data class YtmPcState(
    val title: String = "Prêt à diffuser",
    val artist: String = "Sélectionnez un titre sur votre mobile",
    val artistId: String = "",
    val album: String = "",
    val albumId: String = "",
    val artwork: String = "",
    val videoId: String = "",
    val currentTime: Int = 0,
    val duration: Int = 0,
    val isPlaying: Boolean = false,
    val volume: Int = 72,
    val muted: Boolean = false,
    val queue: List<YtmQueueTrack> = emptyList(),
    val queueIndex: Int = 0,
    val queueOffset: Int = 0,
    val shuffleOn: Boolean = false,
    val repeat: String = "off",
    val lastUpdated: Long = 0L,
) {
    fun toSong(): Song? {
        val id = videoId.trim()
        if (id.isBlank()) return null
        val durationStr = if (duration > 0) "${duration / 60}:${"%02d".format(duration % 60)}" else null
        return Song(
            videoId = id,
            title = title.ifBlank { "YouTube Music" },
            artist = artist.ifBlank { "YouTube Music" },
            artistId = artistId.takeIf { it.isNotBlank() },
            thumbnailUrl = artwork.ifBlank { "https://i.ytimg.com/vi/$id/hqdefault.jpg" },
            durationText = durationStr,
            albumName = album.takeIf { it.isNotBlank() },
            albumId = albumId.takeIf { it.isNotBlank() },
        )
    }

    fun queueSongs(): List<Song> = queue.filter { it.id.isNotBlank() }.map { it.toSong() }

    fun estimatedPositionMs(nowMs: Long = YtmConnectClient.serverNow()): Long {
        val baseMs = currentTime.coerceAtLeast(0) * 1000L
        val durMs = duration.coerceAtLeast(0) * 1000L
        if (!isPlaying || lastUpdated <= 0L) {
            return if (durMs > 0L) baseMs.coerceAtMost(durMs) else baseMs
        }
        val elapsed = (nowMs - lastUpdated).coerceIn(0L, 20_000L)
        val est = baseMs + elapsed
        return if (durMs > 0L) est.coerceAtMost(durMs) else est
    }
}

data class YtmPcDevice(
    val id: String,
    val name: String,
    val platform: String = "windows",
    val online: Boolean = false,
    val lastPing: Long = 0L,
)

data class YtmConnectState(
    val enabled: Boolean = true,
    val target: PlaybackTarget = PlaybackTarget.PHONE,
    val status: ConnectStatus = ConnectStatus.DISCONNECTED,
    val pcOnline: Boolean = false,
    val pcName: String = "Ordinateur",
    val devices: List<YtmPcDevice> = emptyList(),
    val selectedPcId: String? = null,
    val pcState: YtmPcState = YtmPcState(),
    val lastError: String? = null,
)

/**
 * Native Kotlin implementation of the BitChord+ Connect Firebase RTDB protocol
 * matching `desktop/src/features/YTMConnect.jsx`:
 * - Presence: `GET /rooms/{room}/pc/info.json`
 * - Player state SSE: `GET /rooms/{room}/pc/state.json`
 * - Commands: `PUT /rooms/{room}/command.json`
 */
object YtmConnectClient {
    private const val TAG = "YTMConnect"
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val json = Json { ignoreUnknownKeys = true }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val sseClient by lazy {
        Http.client.newBuilder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .callTimeout(0, TimeUnit.MILLISECONDS)
            .build()
    }

    private val _state = MutableStateFlow(YtmConnectState())
    val state: StateFlow<YtmConnectState> = _state.asStateFlow()

    private val _openSheetRequests = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val openSheetRequests: SharedFlow<Unit> = _openSheetRequests.asSharedFlow()

    @Volatile
    var onPauseLocalPlayback: (() -> Unit)? = null

    @Volatile
    var onIsLocalPlaying: (() -> Boolean)? = null

    @Volatile
    var onLocalHandoffSnapshot: (() -> LocalHandoffSnapshot?)? = null

    @Volatile
    var onHandoffToPhone: ((songs: List<Song>, index: Int, positionMs: Long, resumePlay: Boolean) -> Unit)? = null

    @Volatile
    var localPlayingSnapshot: Boolean = false

    @Volatile
    private var sseJob: Job? = null
    private var pollJob: Job? = null
    @Volatile
    private var activeSseCall: Call? = null
    @Volatile
    private var activePhoneCmdCall: Call? = null
    @Volatile
    private var started = false
    @Volatile
    private var lastCommandSentAt = 0L
    @Volatile
    private var lastCommandAction = ""
    @Volatile
    private var preCommandVideoId = ""
    @Volatile
    private var expectedCommandVideoId: String? = null
    @Volatile
    private var lastPhoneTargetMarkedAt = 0L
    @Volatile
    private var expectedPhoneHandoffVideoId: String? = null
    @Volatile
    private var phoneHandoffSuppressUntil = 0L
    @Volatile
    private var serverClockOffsetMs: Long = 0L
    @Volatile
    private var serverClockCalibrated: Boolean = false
    private val lastSeenPcPings = ConcurrentHashMap<String, Pair<Long, Long>>()

    fun serverNow(): Long = System.currentTimeMillis() + serverClockOffsetMs

    private fun serverTimestampJson(): JsonObject = buildJsonObject { put(".sv", "timestamp") }

    private fun updateServerClockFromResponse(rawBody: String?, field: String?) {
        if (field.isNullOrBlank() || rawBody.isNullOrBlank()) return
        runCatching {
            val obj = json.parseToJsonElement(rawBody) as? JsonObject ?: return
            val resolved = obj.long(field) ?: return
            serverClockOffsetMs = resolved - System.currentTimeMillis()
            serverClockCalibrated = true
        }
    }

    fun start() {
        if (started) return
        started = true
        if (AppSettings.ytmConnectEnabled.value && AppSettings.ytmConnectAutoConnect.value) {
            syncFromSettingsAndConnect()
        } else {
            _state.update {
                it.copy(
                    enabled = AppSettings.ytmConnectEnabled.value,
                    status = ConnectStatus.DISCONNECTED,
                    pcOnline = false,
                    lastError = null,
                )
            }
        }
    }

    fun ensureConnected() {
        if (!AppSettings.ytmConnectEnabled.value) return
        if (pollJob?.isActive != true || sseJob?.isActive != true || phoneJob?.isActive != true) {
            syncFromSettingsAndConnect()
        }
    }

    fun onForeground() {
        if (!AppSettings.ytmConnectEnabled.value) return
        ensureConnected()
        scope.launch {
            fetchPcInfoOnce()
            fetchPcStateOnce()
            if (bidirectionalActive()) {
                publishPhoneInfo(online = true)
            }
        }
    }

    fun requestOpenSheet() {
        _openSheetRequests.tryEmit(Unit)
    }

    fun syncFromSettingsAndConnect() {
        val enabled = AppSettings.ytmConnectEnabled.value
        val cur = _state.value
        if (!enabled && cur.target == PlaybackTarget.PC) {
            val pc = cur.pcState
            val pcQueue = pc.queueSongs().ifEmpty { listOfNotNull(pc.toSong()) }
            val pcIdx = pc.queueIndex.coerceIn(0, (pcQueue.size - 1).coerceAtLeast(0))
            val posMs = pc.estimatedPositionMs()
            if (pcQueue.isNotEmpty()) {
                mainHandler.post {
                    runCatching { onHandoffToPhone?.invoke(pcQueue, pcIdx, posMs, false) }
                }
            }
        }
        _state.update {
            it.copy(
                enabled = enabled,
                target = if (!enabled) PlaybackTarget.PHONE else it.target,
                lastError = null,
            )
        }
        sseJob?.cancel()
        pollJob?.cancel()
        activeSseCall?.cancel()
        activeSseCall = null
        activePhoneCmdCall?.cancel()
        activePhoneCmdCall = null

        if (!enabled) {
            phoneJob?.cancel()
            scope.launch { publishPhoneInfo(online = false) }
            _state.update {
                it.copy(
                    status = ConnectStatus.DISCONNECTED,
                    pcOnline = false,
                    lastError = null,
                )
            }
            return
        }

        sseJob = scope.launch { runSseLoop() }
        pollJob = scope.launch { runPresenceAndFallbackPollLoop() }
        phoneJob?.cancel()
        phoneJob = scope.launch { runPhoneBridgeLoop() }
    }

    private var phoneJob: Job? = null

    fun reconnect() {
        syncFromSettingsAndConnect()
    }

    private fun pauseLocalOnMain() {
        localPlayingSnapshot = false
        val cb = onPauseLocalPlayback ?: return
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            runCatching { cb() }
        } else {
            mainHandler.post { runCatching { cb() } }
        }
    }

    private fun captureSnapshotOnMain(): LocalHandoffSnapshot? {
        val cb = onLocalHandoffSnapshot ?: return null
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            return runCatching { cb() }.getOrNull()
        }
        var snap: LocalHandoffSnapshot? = null
        val latch = java.util.concurrent.CountDownLatch(1)
        mainHandler.post {
            try {
                snap = runCatching { cb() }.getOrNull()
            } finally {
                latch.countDown()
            }
        }
        runCatching { latch.await(500, TimeUnit.MILLISECONDS) }
        return snap
    }

    fun switchToPc(deviceId: String? = null, sendHandoffQueue: Boolean = true) {
        if (!AppSettings.ytmConnectEnabled.value) return
        val cur = _state.value
        val targetId = deviceId
            ?: cur.selectedPcId
            ?: cur.devices.firstOrNull { it.online }?.id
            ?: cur.devices.firstOrNull()?.id
        val chosen = targetId?.let { id -> cur.devices.firstOrNull { it.id == id } }
        val prevTarget = cur.target
        val prevPcId = cur.selectedPcId
        if (prevTarget == PlaybackTarget.PC && prevPcId != null && targetId != null && prevPcId != targetId) {
            sendCommandTo(prevPcId, "PAUSE")
        }

        val snapshot = if (sendHandoffQueue && prevTarget == PlaybackTarget.PHONE) {
            captureSnapshotOnMain()
        } else {
            null
        }
        if (prevTarget == PlaybackTarget.PHONE) {
            pauseLocalOnMain()
            publishPhonePausedImmediate()
        }
        val switchingPc = prevPcId != null && targetId != null && prevPcId != targetId
        _state.update {
            it.copy(
                target = PlaybackTarget.PC,
                selectedPcId = targetId ?: it.selectedPcId,
                pcName = chosen?.name ?: it.pcName,
                pcOnline = chosen?.online ?: it.pcOnline,
                pcState = if (switchingPc) YtmPcState() else it.pcState,
            )
        }
        if (pollJob?.isActive != true) {
            pollJob = scope.launch { runPresenceAndFallbackPollLoop() }
        }
        if (phoneJob?.isActive != true) {
            phoneJob = scope.launch { runPhoneBridgeLoop() }
        }
        if ((targetId != null && targetId != prevPcId) || sseJob?.isActive != true) {
            activeSseCall?.cancel()
            sseJob?.cancel()
            sseJob = scope.launch { runSseLoop() }
        }
        val handoff = if (sendHandoffQueue) {
            snapshot?.takeIf {
                it.songs.isNotEmpty() && (it.isPlaying || !cur.pcState.isPlaying || cur.pcState.videoId.isBlank())
            }?.let { snap ->
                val currentSong = snap.songs.getOrNull(snap.index)
                if (currentSong == null || currentSong.videoId.startsWith("content://") || currentSong.videoId.startsWith("file://")) {
                    null
                } else {
                    val filtered = snap.songs.filterNot {
                        it.videoId.startsWith("content://") || it.videoId.startsWith("file://")
                    }
                    val idx = filtered.indexOfFirst { it.videoId == currentSong.videoId }.coerceAtLeast(0)
                    if (filtered.isNotEmpty()) Triple(filtered, idx, (snap.positionMs / 1000L).toInt().coerceAtLeast(0)) else null
                }
            }
        } else {
            null
        }
        if (handoff != null) {
            playQueue(
                handoff.first,
                handoff.second,
                startSeconds = handoff.third,
                autoPlay = snapshot?.isPlaying == true,
            )
        } else {
            scope.launch {
                fetchPcInfoOnce()
                fetchPcStateOnce()
            }
        }
    }

    @Volatile
    private var lastManualPhoneSwitchAt = 0L

    fun switchToPhone() {
        val now = System.currentTimeMillis()
        lastPhoneTargetMarkedAt = now
        lastManualPhoneSwitchAt = now
        lastPhoneStateSig = ""
        val pc = _state.value.pcState
        val wasPlaying = pc.isPlaying
        val currentPcSong = pc.toSong()
        val rawQueue = pc.queueSongs()
        val resolvedQueue: List<Song>
        val resolvedIdx: Int
        if (currentPcSong != null) {
            val matchedIdx = rawQueue.indexOfFirst { it.videoId == currentPcSong.videoId }
            if (matchedIdx >= 0) {
                resolvedQueue = rawQueue
                resolvedIdx = matchedIdx
            } else {
                resolvedQueue = listOf(currentPcSong) + rawQueue.filterNot { it.videoId == currentPcSong.videoId }
                resolvedIdx = 0
            }
        } else {
            resolvedQueue = rawQueue
            resolvedIdx = pc.queueIndex.coerceIn(0, (rawQueue.size - 1).coerceAtLeast(0))
        }
        val posMs = pc.estimatedPositionMs()
        if (wasPlaying) {
            pause()
        }
        val expectedId = resolvedQueue.getOrNull(resolvedIdx)?.videoId
        if (!expectedId.isNullOrBlank()) {
            expectedPhoneHandoffVideoId = expectedId
            phoneHandoffSuppressUntil = System.currentTimeMillis() + 3_000L
        }
        _state.update { it.copy(target = PlaybackTarget.PHONE) }
        if (resolvedQueue.isNotEmpty()) {
            mainHandler.post {
                runCatching { onHandoffToPhone?.invoke(resolvedQueue, resolvedIdx, posMs, wasPlaying) }
            }
        }
    }

    fun markPhoneTarget() {
        lastPhoneTargetMarkedAt = System.currentTimeMillis()
        lastPhoneStateSig = ""
        _state.update { it.copy(target = PlaybackTarget.PHONE) }
        if (bidirectionalActive() && System.currentTimeMillis() - lastPhoneInfoAt > 5_000L) {
            scope.launch { publishPhoneInfo(online = true) }
        }
    }

    fun removeDevice(deviceId: String) {
        val cur = _state.value
        val remaining = cur.devices.filterNot { it.id == deviceId }
        val wasSelectedPc = cur.target == PlaybackTarget.PC && cur.selectedPcId == deviceId
        if (wasSelectedPc && cur.pcState.isPlaying) {
            pause()
        }
        val nextSelected = if (cur.selectedPcId == deviceId) {
            remaining.firstOrNull { it.online }?.id ?: remaining.firstOrNull()?.id
        } else {
            cur.selectedPcId
        }
        val nextDevice = remaining.firstOrNull { it.id == nextSelected } ?: remaining.firstOrNull()
        _state.update { state ->
            state.copy(
                devices = remaining,
                selectedPcId = nextSelected,
                target = if (wasSelectedPc) PlaybackTarget.PHONE else state.target,
                pcName = nextDevice?.name ?: "PC",
                pcOnline = nextDevice?.online ?: false,
                pcState = if (wasSelectedPc) YtmPcState() else state.pcState,
            )
        }
        scope.launch {
            val encodedId = URLEncoder.encode(deviceId, "UTF-8")
            val urls = buildList {
                if (deviceId == "legacy") {
                    roomUrl("pc/info.json")?.let(::add)
                } else {
                    roomUrl("pcList/$encodedId.json")?.let(::add)
                    if (remaining.isEmpty()) {
                        roomUrl("pc/info.json")?.let(::add)
                    }
                }
            }
            for (url in urls) {
                runCatching {
                    val authedUrl = FirebaseAuthManager.appendAuth(url)
                    val req = Request.Builder().url(authedUrl).delete().build()
                    Http.client.newCall(req).execute().close()
                }
            }
        }
    }

    fun playTrack(song: Song, playlistId: String? = null) {
        val prevVid = _state.value.pcState.videoId
        val durationSec = parseDurationSeconds(song.durationText)
        val artwork = song.thumbnailUrl?.takeIf { it.startsWith("http", ignoreCase = true) }
            ?: "https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg"
        val qt = YtmQueueTrack(
            id = song.videoId,
            title = song.title,
            artist = song.artist,
            artistId = song.artistId.orEmpty(),
            album = song.albumName.orEmpty(),
            albumId = song.albumId.orEmpty(),
            artwork = artwork,
            duration = durationSec,
        )
        _state.update { current ->
            current.copy(
                pcState = current.pcState.copy(
                    videoId = song.videoId,
                    title = song.title,
                    artist = song.artist,
                    artistId = song.artistId.orEmpty(),
                    album = song.albumName.orEmpty(),
                    albumId = song.albumId.orEmpty(),
                    artwork = artwork,
                    currentTime = 0,
                    duration = durationSec,
                    isPlaying = true,
                    queue = listOf(qt),
                    queueIndex = 0,
                    queueOffset = 0,
                    lastUpdated = System.currentTimeMillis(),
                ),
            )
        }
        sendCommand(
            action = "PLAY_TRACK",
            extra = buildJsonObject {
                put("videoId", song.videoId)
                if (!playlistId.isNullOrBlank()) put("playlistId", playlistId)
                put("title", song.title)
                put("artist", song.artist)
                put("artistId", song.artistId.orEmpty())
                put("album", song.albumName.orEmpty())
                put("albumId", song.albumId.orEmpty())
                put("artwork", artwork)
                put("duration", durationSec)
            },
            preVideoId = prevVid,
            expectedVideoId = song.videoId,
        )
    }

    fun playQueue(
        songs: List<Song>,
        startIndex: Int,
        playlistId: String? = null,
        startSeconds: Int = 0,
        autoPlay: Boolean = true,
    ) {
        val playable = songs.filterNot {
            it.videoId.isBlank() || it.videoId.startsWith("content://") || it.videoId.startsWith("file://")
        }
        if (playable.isEmpty()) return
        val rawIdx = startIndex.coerceIn(0, playable.lastIndex)
        val maxWindow = 100
        val winStart = if (playable.size > maxWindow) {
            (rawIdx - maxWindow / 3).coerceIn(0, playable.size - maxWindow)
        } else 0
        val winEnd = (winStart + maxWindow).coerceAtMost(playable.size)
        val sliced = playable.subList(winStart, winEnd)
        val adjustedIdx = (rawIdx - winStart).coerceIn(0, sliced.lastIndex)
        val selected = sliced[adjustedIdx]
        val durationSec = parseDurationSeconds(selected.durationText)
        val artwork = selected.thumbnailUrl?.takeIf { it.startsWith("http", ignoreCase = true) }
            ?: "https://i.ytimg.com/vi/${selected.videoId}/hqdefault.jpg"

        val queueTracks = sliced.map { s ->
            YtmQueueTrack(
                id = s.videoId,
                title = s.title,
                artist = s.artist,
                artistId = s.artistId.orEmpty(),
                album = s.albumName.orEmpty(),
                albumId = s.albumId.orEmpty(),
                artwork = s.thumbnailUrl?.takeIf { it.startsWith("http", ignoreCase = true) }
                    ?: "https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg",
                duration = parseDurationSeconds(s.durationText),
            )
        }

        val prevVid = _state.value.pcState.videoId
        _state.update { current ->
            current.copy(
                pcState = current.pcState.copy(
                    videoId = selected.videoId,
                    title = selected.title,
                    artist = selected.artist,
                    artistId = selected.artistId.orEmpty(),
                    album = selected.albumName.orEmpty(),
                    albumId = selected.albumId.orEmpty(),
                    artwork = artwork,
                    currentTime = startSeconds.coerceAtLeast(0),
                    duration = durationSec,
                    isPlaying = autoPlay,
                    queue = queueTracks,
                    queueIndex = adjustedIdx,
                    queueOffset = 0,
                    lastUpdated = System.currentTimeMillis(),
                ),
            )
        }

        val tracksJson = buildJsonArray {
            queueTracks.forEach { qt ->
                add(buildJsonObject {
                    put("id", qt.id)
                    put("title", qt.title)
                    put("artist", qt.artist)
                    put("artistId", qt.artistId)
                    put("album", qt.album)
                    put("albumId", qt.albumId)
                    put("artwork", qt.artwork)
                    put("duration", qt.duration)
                })
            }
        }
        sendCommand(
            action = "PLAY_QUEUE",
            extra = buildJsonObject {
                put("tracks", tracksJson)
                put("startIndex", adjustedIdx)
                if (!playlistId.isNullOrBlank()) put("playlistId", playlistId)
                if (startSeconds > 0) put("startSeconds", startSeconds)
                put("autoPlay", autoPlay)
            },
            preVideoId = prevVid,
            expectedVideoId = selected.videoId,
        )
    }

    fun jumpToQueue(index: Int) {
        val curPc = _state.value.pcState
        val prevVid = curPc.videoId
        val item = curPc.queue.getOrNull(index)
        val absIdx = (curPc.queueOffset.coerceAtLeast(0) + index).coerceAtLeast(0)
        _state.update { current ->
            val q = current.pcState.queue
            val qItem = q.getOrNull(index)
            if (qItem != null) {
                current.copy(
                    pcState = current.pcState.copy(
                        videoId = qItem.id,
                        title = qItem.title,
                        artist = qItem.artist,
                        artistId = qItem.artistId,
                        album = qItem.album,
                        albumId = qItem.albumId,
                        artwork = qItem.artwork,
                        duration = qItem.duration,
                        currentTime = 0,
                        isPlaying = true,
                        queueIndex = index,
                        lastUpdated = System.currentTimeMillis(),
                    ),
                )
            } else current
        }
        sendCommand(
            action = "JUMP_TO",
            extra = buildJsonObject {
                put("index", index)
                put("absoluteIndex", absIdx)
                if (item != null && item.id.isNotBlank()) put("videoId", item.id)
            },
            preVideoId = prevVid,
            expectedVideoId = item?.id,
        )
    }

    fun removeFromQueue(index: Int) {
        val curPc = _state.value.pcState
        val item = curPc.queue.getOrNull(index)
        val absIdx = (curPc.queueOffset.coerceAtLeast(0) + index).coerceAtLeast(0)
        _state.update { current ->
            val q = current.pcState.queue
            if (index !in q.indices || index == current.pcState.queueIndex) return@update current
            val nextQ = q.toMutableList().apply { removeAt(index) }
            val nextIdx = if (index < current.pcState.queueIndex) {
                (current.pcState.queueIndex - 1).coerceAtLeast(0)
            } else {
                current.pcState.queueIndex
            }
            current.copy(pcState = current.pcState.copy(queue = nextQ, queueIndex = nextIdx))
        }
        sendCommand(
            action = "REMOVE_FROM_QUEUE",
            extra = buildJsonObject {
                put("index", index)
                put("absoluteIndex", absIdx)
                if (item != null && item.id.isNotBlank()) put("videoId", item.id)
            },
        )
    }

    fun moveInQueue(from: Int, to: Int) {
        val curPc = _state.value.pcState
        val movedItem = curPc.queue.getOrNull(from)
        val offset = curPc.queueOffset.coerceAtLeast(0)
        _state.update { current ->
            val q = current.pcState.queue
            val curIdx = current.pcState.queueIndex
            if (from <= curIdx || to <= curIdx || from !in q.indices || to !in q.indices) return@update current
            val nextQ = q.toMutableList()
            val moved = nextQ.removeAt(from)
            nextQ.add(to, moved)
            current.copy(pcState = current.pcState.copy(queue = nextQ))
        }
        sendCommand(
            action = "MOVE_IN_QUEUE",
            extra = buildJsonObject {
                put("from", from)
                put("to", to)
                put("fromAbsolute", offset + from)
                put("toAbsolute", offset + to)
                if (movedItem != null && movedItem.id.isNotBlank()) put("videoId", movedItem.id)
            },
        )
    }

    fun toggleShuffle() {
        _state.update { current ->
            current.copy(pcState = current.pcState.copy(shuffleOn = !current.pcState.shuffleOn))
        }
        sendCommand("TOGGLE_SHUFFLE")
    }

    fun setRepeatMode(mode: String) {
        val clean = when (mode.lowercase()) {
            "all", "one" -> mode.lowercase()
            else -> "off"
        }
        _state.update { current ->
            current.copy(pcState = current.pcState.copy(repeat = clean))
        }
        sendCommand("SET_REPEAT", buildJsonObject { put("mode", clean) })
    }

    fun clearUpcomingQueue() {
        _state.update { current ->
            val curIdx = current.pcState.queueIndex
            val nextQ = if (curIdx in current.pcState.queue.indices) {
                current.pcState.queue.subList(0, curIdx + 1)
            } else {
                emptyList()
            }
            current.copy(pcState = current.pcState.copy(queue = nextQ))
        }
        sendCommand("CLEAR_QUEUE")
    }

    fun addToQueue(song: Song) = sendTrackAction("ADD_TO_QUEUE", song)

    fun playNext(song: Song) = sendTrackAction("PLAY_NEXT", song)

    private fun sendTrackAction(action: String, song: Song) {
        val durationSec = parseDurationSeconds(song.durationText)
        val artwork = song.thumbnailUrl?.takeIf { it.startsWith("http", ignoreCase = true) }
            ?: "https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg"
        sendCommand(
            action = action,
            extra = buildJsonObject {
                put("videoId", song.videoId)
                put("title", song.title)
                put("artist", song.artist)
                put("artistId", song.artistId.orEmpty())
                put("album", song.albumName.orEmpty())
                put("albumId", song.albumId.orEmpty())
                put("artwork", artwork)
                put("duration", durationSec)
            },
        )
    }

    fun togglePlay() {
        _state.update { current ->
            current.copy(
                pcState = current.pcState.copy(
                    isPlaying = !current.pcState.isPlaying,
                    lastUpdated = System.currentTimeMillis(),
                ),
            )
        }
        sendCommand("TOGGLE_PLAY")
    }

    fun play() {
        _state.update { current ->
            current.copy(pcState = current.pcState.copy(isPlaying = true, lastUpdated = System.currentTimeMillis()))
        }
        sendCommand("PLAY")
    }

    fun pause() {
        _state.update { current ->
            current.copy(pcState = current.pcState.copy(isPlaying = false, lastUpdated = System.currentTimeMillis()))
        }
        sendCommand("PAUSE")
    }

    fun next() {
        val pc = _state.value.pcState
        val exp = pc.queue.getOrNull(pc.queueIndex + 1)?.id
        sendCommand("NEXT", preVideoId = pc.videoId, expectedVideoId = exp)
    }

    fun prev() {
        val pc = _state.value.pcState
        val exp = pc.queue.getOrNull((pc.queueIndex - 1).coerceAtLeast(0))?.id
        sendCommand("PREV", preVideoId = pc.videoId, expectedVideoId = exp)
    }

    fun seekToSeconds(seconds: Int) {
        val clamped = seconds.coerceAtLeast(0)
        _state.update { current ->
            current.copy(
                pcState = current.pcState.copy(
                    currentTime = clamped,
                    lastUpdated = System.currentTimeMillis(),
                ),
            )
        }
        sendCommand("SEEK", buildJsonObject { put("value", clamped) })
    }

    fun setVolume(percent: Int) {
        val clamped = percent.coerceIn(0, 100)
        _state.update { current ->
            current.copy(pcState = current.pcState.copy(volume = clamped, muted = clamped == 0))
        }
        sendCommand("SET_VOLUME", buildJsonObject { put("value", clamped) })
    }

    fun toggleLike() = sendCommand("LIKE")

    private fun sendCommand(
        action: String,
        extra: JsonObject? = null,
        preVideoId: String? = null,
        expectedVideoId: String? = null,
    ) {
        sendCommandTo(_state.value.selectedPcId, action, extra, preVideoId, expectedVideoId)
    }

    private fun sendCommandTo(
        deviceId: String?,
        action: String,
        extra: JsonObject? = null,
        preVideoId: String? = null,
        expectedVideoId: String? = null,
    ) {
        val url = roomUrl(commandSuffixFor(deviceId)) ?: return
        val now = System.currentTimeMillis()
        lastCommandSentAt = now
        lastCommandAction = action
        preCommandVideoId = preVideoId ?: _state.value.pcState.videoId
        expectedCommandVideoId = expectedVideoId
        val bodyObj = buildJsonObject {
            put("id", "${action}_${now}_${UUID.randomUUID().toString().take(6)}")
            put("timestamp", serverTimestampJson())
            put("action", action)
            if (extra != null) put("payload", extra)
        }
        scope.launch {
            runCatching {
                val authedUrl = FirebaseAuthManager.appendAuth(url)
                val req = Request.Builder()
                    .url(authedUrl)
                    .put(bodyObj.toString().toRequestBody(jsonMediaType))
                    .build()
                Http.client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) {
                        Log.w(TAG, "Command $action failed: HTTP ${resp.code}")
                    } else {
                        updateServerClockFromResponse(resp.body.string(), "timestamp")
                    }
                }
            }.onFailure { err ->
                Log.w(TAG, "Command $action failed: ${err.message}")
            }
        }
    }

    private fun stateSuffixFor(deviceId: String?): String =
        if (deviceId.isNullOrBlank() || deviceId == "legacy") "pc/state.json"
        else "pcs/${URLEncoder.encode(deviceId, "UTF-8")}/state.json"

    private fun commandSuffixFor(deviceId: String?): String =
        if (deviceId.isNullOrBlank() || deviceId == "legacy") "command.json"
        else "pcs/${URLEncoder.encode(deviceId, "UTF-8")}/command.json"

    private suspend fun runSseLoop() {
        var backoffMs = 1500L
        while (scope.isActive && AppSettings.ytmConnectEnabled.value) {
            if (_state.value.selectedPcId == null) {
                fetchPcInfoOnce()
            }
            val url = roomUrl(stateSuffixFor(_state.value.selectedPcId))
            if (url == null) {
                _state.update { it.copy(status = ConnectStatus.ERROR, lastError = "Configuration Firebase invalide") }
                delay(5000L)
                continue
            }

            _state.update {
                val anyOnline = it.devices.any { d -> d.online }
                when {
                    !anyOnline -> it.copy(status = ConnectStatus.DISCONNECTED, lastError = null)
                    it.status == ConnectStatus.CONNECTED -> it
                    else -> it.copy(status = ConnectStatus.CONNECTING, lastError = null)
                }
            }

            try {
                val authedUrl = FirebaseAuthManager.appendAuth(url)
                val request = Request.Builder()
                    .url(authedUrl)
                    .header("Accept", "text/event-stream")
                    .header("Accept-Encoding", "identity")
                    .header("Cache-Control", "no-cache")
                    .build()
                val call = sseClient.newCall(request)
                activeSseCall = call
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    backoffMs = 1500L
                    _state.update { it.copy(status = ConnectStatus.CONNECTED, lastError = null) }
                    val body = response.body ?: throw IllegalStateException("Empty SSE body")
                    BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8)).use { reader ->
                        var eventName = ""
                        val dataBuf = StringBuilder()
                        while (scope.isActive && AppSettings.ytmConnectEnabled.value) {
                            val line = reader.readLine() ?: break
                            when {
                                line.startsWith("event:") -> {
                                    eventName = line.substringAfter("event:").trim()
                                }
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
                if (!scope.isActive || !AppSettings.ytmConnectEnabled.value) break
                val anyOnline = _state.value.devices.any { it.online }
                _state.update {
                    if (anyOnline) {
                        it.copy(
                            status = ConnectStatus.CONNECTING,
                            lastError = null,
                        )
                    } else {
                        it.copy(
                            status = ConnectStatus.DISCONNECTED,
                            lastError = null,
                        )
                    }
                }
            } finally {
                activeSseCall = null
            }

            if (!scope.isActive || !AppSettings.ytmConnectEnabled.value) break
            delay(backoffMs)
            backoffMs = (backoffMs * 2).coerceAtMost(12_000L)
        }
    }

    // ───────────── Bidirectional (PC ↔ Téléphone) ─────────────

    /** Executes a remote command sent by the PC/Mac to this phone. */
    @Volatile
    var onExecutePhoneCommand: ((action: String, payload: JsonObject?) -> Unit)? = null

    @Volatile
    private var lastPhoneCmdId: String? = null
    @Volatile
    private var lastPhoneStateSig: String = ""
    @Volatile
    private var lastPhoneStateAt = 0L
    @Volatile
    private var lastPhonePublishedPosMs = 0L
    @Volatile
    private var lastPhoneInfoAt = 0L

    private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())

    private fun unifiedSessionActive(): Boolean =
        AppSettings.ytmConnectEnabled.value &&
            AppSettings.ytmConnectUnifiedSession.value &&
            AppSettings.isBitChordPlusActive

    private fun bidirectionalActive(): Boolean =
        AppSettings.ytmConnectEnabled.value

    fun onAutoConnectChanged() {
        if (AppSettings.ytmConnectEnabled.value && AppSettings.ytmConnectAutoConnect.value) {
            ensureConnected()
        }
    }

    fun onUnifiedSessionChanged() {
        onUnifiedOrBridgeSettingChanged()
    }

    private fun onUnifiedOrBridgeSettingChanged() {
        lastPhoneStateSig = ""
        lastPhoneInfoAt = 0L
        activePhoneCmdCall?.cancel()
        activePhoneCmdCall = null
        phoneJob?.cancel()
        val active = bidirectionalActive()
        scope.launch {
            if (active) {
                publishPhoneInfo(online = true)
            } else {
                publishPhoneInfo(online = false)
            }
        }
        if (active) {
            phoneJob = scope.launch { runPhoneBridgeLoop() }
        }
    }

    private suspend fun putJson(
        suffix: String,
        body: String,
        timestampField: String? = null,
        patch: Boolean = false,
    ) {
        val url = roomUrl(suffix) ?: return
        runCatching {
            val authedUrl = FirebaseAuthManager.appendAuth(url)
            val reqBody = body.toRequestBody(jsonMediaType)
            val req = Request.Builder().url(authedUrl).let { b ->
                if (patch) b.patch(reqBody) else b.put(reqBody)
            }.build()
            Http.client.newCall(req).execute().use { resp ->
                if (resp.code == 401 || resp.code == 403) {
                    _state.update {
                        it.copy(lastError = "Accès Firebase refusé (HTTP ${resp.code}) — vérifiez Authentification Firebase")
                    }
                }
                if (resp.isSuccessful && timestampField != null) {
                    updateServerClockFromResponse(resp.body.string(), timestampField)
                }
            }
        }.onFailure { Log.w(TAG, "${if (patch) "PATCH" else "PUT"} $suffix failed: ${it.message}") }
    }

    private fun publishPhonePausedImmediate() {
        val obj = buildJsonObject {
            put("isPlaying", false)
            put("activeDevice", "pc")
            put("lastUpdated", serverTimestampJson())
        }
        lastPhoneStateSig = ""
        scope.launch {
            putJson("phone/state.json", obj.toString(), timestampField = "lastUpdated", patch = true)
        }
    }

    private suspend fun publishPhoneInfo(online: Boolean) {
        val obj = buildJsonObject {
            put("name", android.os.Build.MODEL ?: "Téléphone BitChord+")
            put("online", online)
            put("bidirectional", online)
            put("unified", online && unifiedSessionActive())
            put("lastPing", serverTimestampJson())
        }
        putJson("phone/info.json", obj.toString(), timestampField = "lastPing")
        lastPhoneInfoAt = System.currentTimeMillis()
    }

    fun publishPhoneState(
        song: Song?,
        isPlaying: Boolean,
        positionMs: Long,
        durationMs: Long,
        volumePercent: Int,
        queue: List<Song>,
        queueIndex: Int,
        shuffleOn: Boolean,
        repeat: String,
    ) {
        if (!bidirectionalActive() || _state.value.target != PlaybackTarget.PHONE) return
        val now = System.currentTimeMillis()
        if (now < phoneHandoffSuppressUntil) {
            if (song?.videoId != null && song.videoId == expectedPhoneHandoffVideoId) {
                phoneHandoffSuppressUntil = 0L
                expectedPhoneHandoffVideoId = null
            } else {
                return
            }
        }
        val unified = unifiedSessionActive()
        if (unified && isPlaying) {
            val cur = _state.value
            if (cur.pcOnline && cur.pcState.isPlaying) {
                _state.update { it.copy(pcState = it.pcState.copy(isPlaying = false)) }
                sendCommandTo(cur.selectedPcId, "PAUSE")
            }
        }
        val sig = "${song?.videoId}|$isPlaying|$volumePercent|${queue.size}|$queueIndex|$shuffleOn|$repeat|$unified"
        // Push immediately on meaningful change or seek jump, otherwise heartbeat every 15s (playing) or 60s (idle).
        val minInterval = if (isPlaying) 15_000L else 60_000L
        val expectedPosMs = lastPhonePublishedPosMs + if (isPlaying) (now - lastPhoneStateAt).coerceAtLeast(0L) else 0L
        val posJump = kotlin.math.abs(positionMs - expectedPosMs)
        if (sig == lastPhoneStateSig && posJump < 2_500L && now - lastPhoneStateAt < minInterval) return
        lastPhoneStateSig = sig
        lastPhoneStateAt = now
        lastPhonePublishedPosMs = positionMs
        val obj = buildJsonObject {
            put("title", song?.title ?: "")
            put("artist", song?.artist ?: "")
            put("artistId", song?.artistId ?: "")
            put("album", song?.albumName ?: "")
            put("albumId", song?.albumId ?: "")
            put("artwork", song?.thumbnailUrl?.takeIf { it.startsWith("http") } ?: "")
            put("videoId", song?.videoId ?: "")
            put("currentTime", (positionMs / 1000L).toInt().coerceAtLeast(0))
            put("duration", (durationMs / 1000L).toInt().coerceAtLeast(0))
            put("isPlaying", isPlaying)
            put("volume", volumePercent)
            put("queueIndex", queueIndex)
            put("shuffleOn", shuffleOn)
            put("repeat", repeat)
            put("activeDevice", "phone")
            put("unified", unified)
            put("lastUpdated", serverTimestampJson())
            put("queue", buildJsonArray {
                queue.take(200).forEach { s ->
                    add(buildJsonObject {
                        put("id", s.videoId)
                        put("title", s.title)
                        put("artist", s.artist)
                        put("artistId", s.artistId ?: "")
                        put("album", s.albumName ?: "")
                        put("albumId", s.albumId ?: "")
                        put("artwork", s.thumbnailUrl?.takeIf { it.startsWith("http") } ?: "")
                        put("duration", parseDurationSeconds(s.durationText))
                    })
                }
            })
        }
        scope.launch {
            putJson("phone/state.json", obj.toString(), timestampField = "lastUpdated")
            if (System.currentTimeMillis() - lastPhoneInfoAt > 25_000L) publishPhoneInfo(online = true)
        }
    }

    private fun handlePhoneCommandSseEvent(eventName: String, rawData: String, isInitialSnapshot: Boolean) {
        if (eventName != "put" && eventName != "patch") return
        val trimmed = rawData.trim()
        if (trimmed.isEmpty() || trimmed == "null") return
        runCatching {
            val envelope = json.parseToJsonElement(trimmed) as? JsonObject ?: return
            val path = (envelope["path"] as? JsonPrimitive)?.content ?: "/"
            if (path != "/" && path.isNotEmpty()) return
            val obj = envelope["data"] as? JsonObject ?: return
            val id = obj.str("id") ?: return
            if (id == lastPhoneCmdId) return
            lastPhoneCmdId = id
            val ts = obj.long("timestamp") ?: 0L
            if (isInitialSnapshot) {
                if (!serverClockCalibrated || kotlin.math.abs(serverNow() - ts) > 8_000L) return
            }
            val action = obj.str("action") ?: return
            val payload = obj["payload"] as? JsonObject
            if (action == "HANDOFF_TO_PC") {
                val alreadyLoaded = payload?.str("pcAlreadyLoaded") == "true"
                switchToPc(payload?.str("deviceId"), sendHandoffQueue = !alreadyLoaded)
                return
            }
            if (action in PHONE_ACTIVATING_ACTIONS) {
                markPhoneTarget()
            }
            val cb = onExecutePhoneCommand ?: return
            android.os.Handler(android.os.Looper.getMainLooper()).post {
                runCatching { cb(action, payload) }
            }
        }
    }

    private suspend fun runPhoneBridgeLoop() {
        var backoffMs = 1_500L
        while (scope.isActive && AppSettings.ytmConnectEnabled.value) {
            if (!bidirectionalActive()) {
                delay(4_000L)
                continue
            }
            val url = roomUrl("phoneCommand.json")
            if (url == null) {
                delay(5_000L)
                continue
            }
            publishPhoneInfo(online = true)
            try {
                val authedUrl = FirebaseAuthManager.appendAuth(url)
                val request = Request.Builder()
                    .url(authedUrl)
                    .header("Accept", "text/event-stream")
                    .header("Accept-Encoding", "identity")
                    .header("Cache-Control", "no-cache")
                    .build()
                val call = sseClient.newCall(request)
                activePhoneCmdCall = call
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    backoffMs = 1_500L
                    var initialSnapshotPending = true
                    val body = response.body ?: throw IllegalStateException("Empty phoneCmd SSE body")
                    BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8)).use { reader ->
                        var eventName = ""
                        val dataBuf = StringBuilder()
                        while (scope.isActive && bidirectionalActive()) {
                            val line = reader.readLine() ?: break
                            when {
                                line.startsWith("event:") -> {
                                    eventName = line.substringAfter("event:").trim()
                                }
                                line.startsWith("data:") -> {
                                    if (dataBuf.isNotEmpty()) dataBuf.append('\n')
                                    dataBuf.append(line.substringAfter("data:").trim())
                                }
                                line.isEmpty() -> {
                                    if (dataBuf.isNotEmpty()) {
                                        val isInitial = initialSnapshotPending
                                        initialSnapshotPending = false
                                        handlePhoneCommandSseEvent(eventName, dataBuf.toString(), isInitial)
                                        dataBuf.setLength(0)
                                    }
                                    eventName = ""
                                }
                            }
                        }
                    }
                }
            } catch (_: Exception) {
                if (!scope.isActive || !bidirectionalActive()) continue
            } finally {
                activePhoneCmdCall = null
            }
            if (!scope.isActive || !AppSettings.ytmConnectEnabled.value) break
            delay(backoffMs)
            backoffMs = (backoffMs * 2).coerceAtMost(15_000L)
        }
    }

    private suspend fun runPresenceAndFallbackPollLoop() {
        while (scope.isActive && AppSettings.ytmConnectEnabled.value) {
            fetchPcInfoOnce()
            if (bidirectionalActive() && System.currentTimeMillis() - lastPhoneInfoAt > 25_000L) {
                publishPhoneInfo(online = true)
            }
            val cur = _state.value
            if (cur.status != ConnectStatus.CONNECTED || cur.pcState.lastUpdated == 0L) {
                fetchPcStateOnce()
            }
            val delayMs = if (cur.target == PlaybackTarget.PC) 15_000L else 25_000L
            delay(delayMs)
        }
    }

    private fun isPcPingFresh(deviceId: String, onlineFlag: Boolean, lastPing: Long, localNow: Long): Boolean {
        if (!onlineFlag || lastPing <= 0L) return false
        val prev = lastSeenPcPings[deviceId]
        val changed = prev == null || prev.first != lastPing
        val observedAt = if (changed) {
            lastSeenPcPings[deviceId] = lastPing to localNow
            localNow
        } else {
            prev!!.second
        }
        return when {
            serverClockCalibrated && kotlin.math.abs(serverNow() - lastPing) < 75_000L -> true
            localNow - observedAt < 75_000L -> true
            !serverClockCalibrated && prev == null -> true
            else -> false
        }
    }

    private suspend fun fetchPcInfoOnce() {
        val listUrl = roomUrl("pcList.json") ?: return
        val now = System.currentTimeMillis()
        val parsedList = mutableListOf<YtmPcDevice>()
        var authErrorMsg: String? = null
        runCatching {
            val authedListUrl = FirebaseAuthManager.appendAuth(listUrl)
            val req = Request.Builder().url(authedListUrl).build()
            Http.client.newCall(req).execute().use { resp ->
                if (resp.code == 401 || resp.code == 403) {
                    authErrorMsg = "Accès Firebase refusé (HTTP ${resp.code}) — vérifiez Authentification Firebase"
                }
                if (resp.isSuccessful) {
                    val raw = resp.body?.string()?.trim().orEmpty()
                    if (raw.isNotEmpty() && raw != "null") {
                        val root = json.parseToJsonElement(raw) as? JsonObject
                        root?.entries?.forEach { (id, el) ->
                            val obj = el as? JsonObject ?: return@forEach
                            val name = (obj["name"] as? JsonPrimitive)?.content ?: "Ordinateur"
                            val platform = (obj["platform"] as? JsonPrimitive)?.content ?: "windows"
                            val onlineFlag = (obj["online"] as? JsonPrimitive)?.booleanOrNull == true
                            val lastPing = (obj["lastPing"] as? JsonPrimitive)?.longOrNull ?: 0L
                            val fresh = isPcPingFresh(id, onlineFlag, lastPing, now)
                            parsedList += YtmPcDevice(
                                id = id,
                                name = name,
                                platform = platform,
                                online = fresh,
                                lastPing = lastPing,
                            )
                        }
                    }
                }
            }
        }
        if (parsedList.isEmpty()) {
            val legacyPcsUrl = roomUrl("pcs.json")
            if (legacyPcsUrl != null) {
                runCatching {
                    val authedLegacyPcsUrl = FirebaseAuthManager.appendAuth(legacyPcsUrl)
                    Http.client.newCall(Request.Builder().url(authedLegacyPcsUrl).build()).execute().use { resp ->
                        if (resp.isSuccessful) {
                            val raw = resp.body?.string()?.trim().orEmpty()
                            if (raw.isNotEmpty() && raw != "null") {
                                val root = json.parseToJsonElement(raw) as? JsonObject
                                root?.entries?.forEach { (id, el) ->
                                    val obj = el as? JsonObject ?: return@forEach
                                    val name = (obj["name"] as? JsonPrimitive)?.content ?: "Ordinateur"
                                    val platform = (obj["platform"] as? JsonPrimitive)?.content ?: "windows"
                                    val onlineFlag = (obj["online"] as? JsonPrimitive)?.booleanOrNull == true
                                    val lastPing = (obj["lastPing"] as? JsonPrimitive)?.longOrNull ?: 0L
                                    val fresh = isPcPingFresh(id, onlineFlag, lastPing, now)
                                    parsedList += YtmPcDevice(id, name, platform, fresh, lastPing)
                                }
                            }
                        }
                    }
                }
            }
        }
        if (parsedList.isEmpty()) {
            val legacyUrl = roomUrl("pc/info.json") ?: return
            runCatching {
                val authedLegacyUrl = FirebaseAuthManager.appendAuth(legacyUrl)
                val req = Request.Builder().url(authedLegacyUrl).build()
                Http.client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return
                    val raw = resp.body?.string()?.trim().orEmpty()
                    if (raw.isNotEmpty() && raw != "null") {
                        val obj = json.parseToJsonElement(raw).jsonObject
                        val name = (obj["name"] as? JsonPrimitive)?.content ?: "Ordinateur"
                        val platform = (obj["platform"] as? JsonPrimitive)?.content ?: "windows"
                        val onlineFlag = (obj["online"] as? JsonPrimitive)?.booleanOrNull == true
                        val lastPing = (obj["lastPing"] as? JsonPrimitive)?.longOrNull ?: 0L
                        val fresh = isPcPingFresh("legacy", onlineFlag, lastPing, now)
                        parsedList += YtmPcDevice("legacy", name, platform, fresh, lastPing)
                    }
                }
            }
        }
        val sorted = parsedList.sortedWith(
            compareByDescending<YtmPcDevice> { it.online }.thenByDescending { it.lastPing },
        )
        val prevSelected = _state.value.selectedPcId
        val nextSelected = sorted.firstOrNull { it.id == prevSelected && it.online }?.id
            ?: sorted.firstOrNull { it.online }?.id
            ?: sorted.firstOrNull { it.id == prevSelected }?.id
            ?: sorted.firstOrNull()?.id
        val selectedDevice = nextSelected?.let { id -> sorted.firstOrNull { it.id == id } }
        val anyOnline = sorted.any { it.online }
        _state.update {
            it.copy(
                devices = sorted,
                selectedPcId = nextSelected,
                pcName = selectedDevice?.name ?: it.pcName,
                pcOnline = selectedDevice?.online ?: anyOnline,
                lastError = authErrorMsg ?: if (anyOnline) null else it.lastError,
            )
        }
        if ((anyOnline && AppSettings.ytmConnectAutoConnect.value && sseJob?.isActive != true) ||
            (nextSelected != null && nextSelected != prevSelected)
        ) {
            activeSseCall?.cancel()
            sseJob?.cancel()
            sseJob = scope.launch { runSseLoop() }
        }
        if (anyOnline && AppSettings.ytmConnectAutoConnect.value && phoneJob?.isActive != true) {
            phoneJob = scope.launch { runPhoneBridgeLoop() }
        }
    }

    private suspend fun fetchPcStateOnce() {
        val url = roomUrl(stateSuffixFor(_state.value.selectedPcId)) ?: return
        runCatching {
            val authedUrl = FirebaseAuthManager.appendAuth(url)
            val req = Request.Builder().url(authedUrl).build()
            Http.client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return
                val raw = resp.body?.string()?.trim() ?: return
                if (raw == "null" || raw.isEmpty()) return
                val obj = json.parseToJsonElement(raw) as? JsonObject ?: return
                applyStateObject(obj, replace = true)
            }
        }
    }

    private fun handleSseEvent(eventName: String, rawData: String) {
        if (eventName != "put" && eventName != "patch") return
        val trimmed = rawData.trim()
        if (trimmed.isEmpty() || trimmed == "null") return
        runCatching {
            val envelope = json.parseToJsonElement(trimmed) as? JsonObject ?: return
            val path = (envelope["path"] as? JsonPrimitive)?.content ?: "/"
            val dataEl = envelope["data"] ?: return
            if (dataEl is JsonNull) return

            if (path == "/" || path.isEmpty()) {
                val dataObj = dataEl as? JsonObject ?: return
                applyStateObject(dataObj, replace = eventName == "put")
            } else {
                val field = path.trimStart('/')
                applySingleField(field, dataEl)
            }
        }
    }

    private fun applyStateObject(obj: JsonObject, replace: Boolean) {
        val now = System.currentTimeMillis()
        // Ignore stale echo snapshots for 1.5s immediately after an optimistic local command.
        val inEchoWindow = now - lastCommandSentAt < 1_500L
        val incomingVideoId = obj.str("videoId")
        val protectPlayPause = inEchoWindow && lastCommandAction in PLAY_PAUSE_ACTIONS
        val protectTrackEcho = inEchoWindow &&
            lastCommandAction in TRACK_CHANGE_ACTIONS &&
            !expectedCommandVideoId.isNullOrBlank() &&
            incomingVideoId != null &&
            incomingVideoId != expectedCommandVideoId &&
            incomingVideoId == preCommandVideoId

        val localWasPlaying = localPlayingSnapshot
        var switchedToPc = false
        _state.update { current ->
            switchedToPc = false
            val base = if (replace) YtmPcState() else current.pcState
            val parsedQueue = parseConnectQueue(obj["queue"]) ?: base.queue
            val next = if (protectTrackEcho) {
                current.pcState.copy(
                    volume = obj.int("volume") ?: current.pcState.volume,
                    muted = obj.bool("muted") ?: current.pcState.muted,
                    shuffleOn = obj.bool("shuffleOn") ?: current.pcState.shuffleOn,
                    repeat = obj.str("repeat") ?: current.pcState.repeat,
                )
            } else {
                YtmPcState(
                    title = obj.str("title") ?: base.title,
                    artist = obj.str("artist") ?: base.artist,
                    artistId = obj.str("artistId") ?: base.artistId,
                    album = obj.str("album") ?: base.album,
                    albumId = obj.str("albumId") ?: base.albumId,
                    artwork = obj.str("artwork") ?: base.artwork,
                    videoId = incomingVideoId ?: base.videoId,
                    currentTime = obj.int("currentTime") ?: base.currentTime,
                    duration = obj.int("duration") ?: base.duration,
                    isPlaying = if (protectPlayPause) current.pcState.isPlaying else (obj.bool("isPlaying") ?: base.isPlaying),
                    volume = obj.int("volume") ?: base.volume,
                    muted = obj.bool("muted") ?: base.muted,
                    queue = parsedQueue,
                    queueIndex = obj.int("queueIndex") ?: base.queueIndex,
                    queueOffset = obj.int("queueOffset") ?: base.queueOffset,
                    shuffleOn = obj.bool("shuffleOn") ?: base.shuffleOn,
                    repeat = obj.str("repeat") ?: base.repeat,
                    lastUpdated = obj.long("lastUpdated") ?: now,
                )
            }
            val sNow = serverNow()
            val freshStateOnline = current.pcOnline || ((!serverClockCalibrated || kotlin.math.abs(sNow - next.lastUpdated) < 120_000L) && next.videoId.isNotBlank())
            val unified = unifiedSessionActive()
            val pcBecameActive = (!current.pcState.isPlaying && next.isPlaying) ||
                (next.isPlaying && next.videoId.isNotBlank() && next.videoId != current.pcState.videoId && current.pcState.lastUpdated > 0L) ||
                (current.pcState.lastUpdated == 0L && next.isPlaying && !localWasPlaying)
            val isFreshPlayback = !serverClockCalibrated || kotlin.math.abs(sNow - next.lastUpdated) < 120_000L
            val autoConnectAllowed = AppSettings.ytmConnectAutoConnect.value && AppSettings.ytmConnectEnabled.value
            val pcJustStarted = !protectTrackEcho &&
                autoConnectAllowed &&
                current.target == PlaybackTarget.PHONE &&
                now - lastPhoneTargetMarkedAt > 4_000L &&
                now - lastManualPhoneSwitchAt > 15_000L &&
                next.isPlaying &&
                next.videoId.isNotBlank() &&
                isFreshPlayback &&
                (pcBecameActive || !localWasPlaying)
            switchedToPc = pcJustStarted
            current.copy(
                target = if (pcJustStarted) PlaybackTarget.PC else current.target,
                pcState = next,
                pcOnline = freshStateOnline,
                status = ConnectStatus.CONNECTED,
                lastError = null,
            )
        }
        if ((switchedToPc || unifiedSessionActive()) && _state.value.target == PlaybackTarget.PC && localPlayingSnapshot) {
            pauseLocalOnMain()
        }
    }

    private fun parseConnectQueue(el: JsonElement?): List<YtmQueueTrack>? {
        return when (el) {
            is JsonArray -> runCatching {
                json.decodeFromJsonElement(ListSerializer(YtmQueueTrack.serializer()), el)
            }.getOrNull()
            is JsonObject -> runCatching {
                el.entries
                    .sortedBy { it.key.toIntOrNull() ?: Int.MAX_VALUE }
                    .mapNotNull { (_, v) ->
                        if (v is JsonNull) null
                        else json.decodeFromJsonElement(YtmQueueTrack.serializer(), v)
                    }
            }.getOrNull()
            else -> null
        }
    }

    private fun applySingleField(field: String, el: JsonElement) {
        if (field == "queue") {
            val parsed = parseConnectQueue(el) ?: return
            _state.update { current ->
                current.copy(pcState = current.pcState.copy(queue = parsed))
            }
            return
        }
        if (field.startsWith("queue/")) {
            val rest = field.removePrefix("queue/")
            val idxStr = rest.substringBefore('/')
            val idx = idxStr.toIntOrNull() ?: return
            val obj = el as? JsonObject ?: return
            val item = runCatching { json.decodeFromJsonElement(YtmQueueTrack.serializer(), obj) }.getOrNull() ?: return
            _state.update { current ->
                val list = current.pcState.queue.toMutableList()
                if (idx in list.indices) list[idx] = item
                else if (idx == list.size) list.add(item)
                current.copy(pcState = current.pcState.copy(queue = list))
            }
            return
        }
        val prim = el as? JsonPrimitive ?: return
        val now = System.currentTimeMillis()
        val inEchoWindow = now - lastCommandSentAt < 1_500L
        if (inEchoWindow && field == "isPlaying" && lastCommandAction in PLAY_PAUSE_ACTIONS) return
        if (inEchoWindow && lastCommandAction in TRACK_CHANGE_ACTIONS &&
            field in TRACK_ECHO_FIELDS && !expectedCommandVideoId.isNullOrBlank() &&
            _state.value.pcState.videoId == expectedCommandVideoId
        ) return
        val unified = unifiedSessionActive()
        val localWasPlaying = localPlayingSnapshot
        var switchedToPc = false
        _state.update { current ->
            switchedToPc = false
            val s = current.pcState
            val updated = when (field) {
                "title" -> s.copy(title = prim.content)
                "artist" -> s.copy(artist = prim.content)
                "artistId" -> s.copy(artistId = prim.content)
                "album" -> s.copy(album = prim.content)
                "albumId" -> s.copy(albumId = prim.content)
                "artwork" -> s.copy(artwork = prim.content)
                "videoId" -> s.copy(videoId = prim.content)
                "currentTime" -> s.copy(currentTime = prim.intOrNull ?: s.currentTime)
                "duration" -> s.copy(duration = prim.intOrNull ?: s.duration)
                "isPlaying" -> s.copy(isPlaying = prim.booleanOrNull ?: s.isPlaying)
                "volume" -> s.copy(volume = prim.intOrNull ?: s.volume)
                "muted" -> s.copy(muted = prim.booleanOrNull ?: s.muted)
                "queueIndex" -> s.copy(queueIndex = prim.intOrNull ?: s.queueIndex)
                "queueOffset" -> s.copy(queueOffset = prim.intOrNull ?: s.queueOffset)
                "shuffleOn" -> s.copy(shuffleOn = prim.booleanOrNull ?: s.shuffleOn)
                "repeat" -> s.copy(repeat = prim.content)
                "lastUpdated" -> s.copy(lastUpdated = prim.longOrNull ?: s.lastUpdated)
                else -> s
            }
            val isFreshPlayback = !serverClockCalibrated || kotlin.math.abs(now - updated.lastUpdated) < 120_000L
            val autoConnectAllowed = AppSettings.ytmConnectAutoConnect.value && AppSettings.ytmConnectEnabled.value
            val pcBecameActive = (field == "isPlaying" && !s.isPlaying) ||
                (field == "videoId" && updated.videoId != s.videoId && s.lastUpdated > 0L)
            val pcJustStarted = autoConnectAllowed &&
                current.target == PlaybackTarget.PHONE &&
                now - lastPhoneTargetMarkedAt > 4_000L &&
                now - lastManualPhoneSwitchAt > 15_000L &&
                updated.isPlaying &&
                updated.videoId.isNotBlank() &&
                isFreshPlayback &&
                (pcBecameActive || !localWasPlaying)
            switchedToPc = pcJustStarted
            current.copy(
                target = if (pcJustStarted) PlaybackTarget.PC else current.target,
                pcState = updated,
            )
        }
        if ((switchedToPc || unified) && _state.value.target == PlaybackTarget.PC && localPlayingSnapshot) {
            pauseLocalOnMain()
        }
    }

    private val PLAY_PAUSE_ACTIONS = setOf("PLAY", "PAUSE", "TOGGLE_PLAY")
    private val TRACK_CHANGE_ACTIONS = setOf("JUMP_TO", "PLAY_TRACK", "PLAY_QUEUE", "NEXT", "PREV")
    private val TRACK_ECHO_FIELDS = setOf("videoId", "title", "artist", "artistId", "album", "albumId", "artwork", "duration", "queueIndex", "queueOffset")
    private val PHONE_ACTIVATING_ACTIONS = setOf(
        "HANDOFF_TO_PHONE", "PLAY_TRACK", "PLAY_QUEUE", "PLAY", "PAUSE", "TOGGLE_PLAY",
        "NEXT", "PREV", "JUMP_TO", "SEEK", "ADD_TO_QUEUE", "PLAY_NEXT",
        "REMOVE_FROM_QUEUE", "MOVE_IN_QUEUE", "TOGGLE_SHUFFLE", "SET_REPEAT", "CLEAR_QUEUE",
    )

    private fun JsonObject.str(key: String): String? =
        (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.content

    private fun JsonObject.int(key: String): Int? =
        (this[key] as? JsonPrimitive)?.intOrNull

    private fun JsonObject.long(key: String): Long? =
        (this[key] as? JsonPrimitive)?.longOrNull

    private fun JsonObject.bool(key: String): Boolean? =
        (this[key] as? JsonPrimitive)?.booleanOrNull

    private fun roomUrl(suffix: String): String? {
        val base = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        val room = AppSettings.ytmConnectRoomCode.value.trim().uppercase()
        if (base.isEmpty() || room.isEmpty() || !base.startsWith("http")) return null
        val encodedRoom = URLEncoder.encode(room, "UTF-8")
        return "$base/rooms/$encodedRoom/$suffix"
    }

    private fun parseDurationSeconds(text: String?): Int {
        val parts = text?.trim()?.split(":") ?: return 0
        val nums = parts.mapNotNull { it.trim().toIntOrNull() }
        if (nums.size != parts.size) return 0
        return when (nums.size) {
            2 -> nums[0] * 60 + nums[1]
            3 -> nums[0] * 3600 + nums[1] * 60 + nums[2]
            else -> 0
        }
    }
}
