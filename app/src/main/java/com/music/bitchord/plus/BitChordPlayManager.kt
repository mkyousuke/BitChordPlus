package com.music.bitchord.plus

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.util.Base64
import com.music.bitchord.data.Http
import com.music.bitchord.data.YtMusicRepository
import com.music.bitchord.data.model.SearchFilter
import com.music.bitchord.data.model.SearchResult
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.settings.AppSettings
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
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.longOrNull
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.URLEncoder
import java.security.SecureRandom
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

@Serializable
data class PlayTrack(
    val videoId: String = "",
    val title: String = "",
    val artist: String = "",
    val thumbnailUrl: String = "",
    val addedBy: String = "",
)

@Serializable
data class PlayMember(
    val id: String = "",
    val name: String = "",
    val isHost: Boolean = false,
    val via: String = "app",
    val joinedAt: Long = 0L,
    val lastActiveAt: Long = 0L,
)

@Serializable
data class PlayCommand(
    val type: String = "",
    val videoId: String = "",
    val title: String = "",
    val artist: String = "",
    val thumbnailUrl: String = "",
    val by: String = "",
    val gid: String = "",
    val at: Long = 0L,
)

@Serializable
data class PlaySearchRequest(
    val q: String = "",
    val gid: String = "",
    val at: Long = 0L,
)

@Serializable
data class PlaySearchResult(
    val items: List<PlayTrack> = emptyList(),
    val at: Long = 0L,
)

@Serializable
data class PlayNowPlaying(
    val videoId: String = "",
    val title: String = "",
    val artist: String = "",
    val thumbnailUrl: String = "",
    val isPlaying: Boolean = false,
    val addedBy: String = "",
)

@Serializable
data class PlaySessionRoot(
    val active: Boolean = false,
    val hostId: String = "",
    val hostName: String = "",
    val createdAt: Long = 0L,
    val maxMembers: Int = 20,
    val nowPlaying: PlayNowPlaying? = null,
    val queue: List<PlayTrack> = emptyList(),
    val members: Map<String, PlayMember> = emptyMap(),
)

enum class BitChordPlayRole { NONE, HOST, GUEST }

data class BitChordPlayState(
    val role: BitChordPlayRole = BitChordPlayRole.NONE,
    val active: Boolean = false,
    val code: String = "",
    val firebaseUrl: String = "",
    val shareUrl: String = "",
    val hostName: String = "",
    val members: List<PlayMember> = emptyList(),
    val nowPlaying: PlayNowPlaying? = null,
    val queue: List<PlayTrack> = emptyList(),
    val busy: Boolean = false,
    val error: String? = null,
)

data class PendingPlayInvite(
    val encryptedDb: String? = null,
    val legacyCode: String? = null,
    val legacyDb: String? = null,
)

object BitChordPlayQrCrypto {
    private const val PBKDF2_ITERATIONS = 100_000
    private const val KEY_BITS = 256
    private const val GCM_TAG_BITS = 128
    private const val SALT_LEN = 8
    private const val IV_LEN = 12
    private val SALT_PREFIX = "BCP1".toByteArray(Charsets.US_ASCII)
    private val secureRandom = SecureRandom()

    fun encryptFirebaseUrl(firebaseUrl: String, rawCode: String): String {
        val cleanUrl = firebaseUrl.trim().trimEnd('/')
        val code = rawCode.trim().uppercase().filter { it.isLetterOrDigit() }
        val randSalt = ByteArray(SALT_LEN).also { secureRandom.nextBytes(it) }
        val fullSalt = SALT_PREFIX + randSalt
        val keySpec = PBEKeySpec(code.toCharArray(), fullSalt, PBKDF2_ITERATIONS, KEY_BITS)
        val secret = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(keySpec)
        val aesKey = SecretKeySpec(secret.encoded, "AES")
        val iv = ByteArray(IV_LEN).also { secureRandom.nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, aesKey, GCMParameterSpec(GCM_TAG_BITS, iv))
        val cipherBytes = cipher.doFinal(cleanUrl.toByteArray(Charsets.UTF_8))
        val combined = randSalt + iv + cipherBytes
        return Base64.encodeToString(combined, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    fun decryptFirebaseUrl(token: String, rawCode: String): String? {
        val code = rawCode.trim().uppercase().filter { it.isLetterOrDigit() }
        if (token.isBlank() || code.length < 6) return null
        return runCatching {
            val bytes = Base64.decode(token.trim(), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            if (bytes.size < SALT_LEN + IV_LEN + 17) return null
            val randSalt = bytes.copyOfRange(0, SALT_LEN)
            val iv = bytes.copyOfRange(SALT_LEN, SALT_LEN + IV_LEN)
            val cipherBytes = bytes.copyOfRange(SALT_LEN + IV_LEN, bytes.size)
            val fullSalt = SALT_PREFIX + randSalt
            val keySpec = PBEKeySpec(code.toCharArray(), fullSalt, PBKDF2_ITERATIONS, KEY_BITS)
            val secret = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(keySpec)
            val aesKey = SecretKeySpec(secret.encoded, "AES")
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, aesKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            val plain = String(cipher.doFinal(cipherBytes), Charsets.UTF_8).trim().trimEnd('/')
            if (plain.startsWith("http://", ignoreCase = true) || plain.startsWith("https://", ignoreCase = true)) plain else null
        }.getOrNull()
    }
}

object BitChordPlayLink {
    private val _pending = MutableStateFlow<PendingPlayInvite?>(null)
    val pending: StateFlow<PendingPlayInvite?> = _pending.asStateFlow()

    fun consume(intent: Intent?): Boolean {
        val data = intent?.data ?: return false
        val scheme = data.scheme?.lowercase().orEmpty()
        val host = data.host?.lowercase().orEmpty()
        val path = data.path.orEmpty()

        val isCustom = scheme == "bitchord" && host == "play"
        val isHttps = (scheme == "https" || scheme == "http") &&
            host == "mkyousuke.github.io" &&
            path.contains("/BitChordPlus/play", ignoreCase = true)
        if (!isCustom && !isHttps) return false

        val queryParams = parseQueryString(data.query)
        val fragParams = parseQueryString(data.fragment)
        val encK = (fragParams["k"] ?: queryParams["k"] ?: "").trim().takeIf { it.isNotEmpty() }
        val legacyCode = (fragParams["s"] ?: queryParams["s"] ?: "").trim().uppercase().filter { it.isLetterOrDigit() }.takeIf { it.length >= 6 }
        val legacyDbRaw = fragParams["db"] ?: queryParams["db"] ?: ""
        val decodedDb = decodeDbParam(legacyDbRaw).trimEnd('/').takeIf { it.startsWith("http") }

        _pending.value = PendingPlayInvite(
            encryptedDb = encK,
            legacyCode = legacyCode,
            legacyDb = decodedDb,
        )
        return true
    }

    fun handled() {
        _pending.value = null
    }

    private fun decodeDbParam(raw: String): String {
        val t = raw.trim()
        if (t.isEmpty()) return ""
        if (t.startsWith("http://") || t.startsWith("https://")) return t
        return runCatching {
            val bytes = Base64.decode(t, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            String(bytes, Charsets.UTF_8)
        }.getOrDefault("")
    }

    private fun parseQueryString(raw: String?): Map<String, String> {
        if (raw.isNullOrBlank()) return emptyMap()
        val out = LinkedHashMap<String, String>()
        for (pair in raw.split('&')) {
            val idx = pair.indexOf('=')
            if (idx <= 0) continue
            val k = pair.substring(0, idx)
            val v = pair.substring(idx + 1)
            out[k] = runCatching { java.net.URLDecoder.decode(v, "UTF-8") }.getOrDefault(v)
        }
        return out
    }
}

/**
 * SharePlay / Car-Jam engine ("BitChord+ Play") backed by Firebase RTDB `/play/<code>`.
 *
 * - Host plays audio (e.g. Android Auto / car speakers) and relays guest searches to YTM.
 * - Guests join via QR code in-app or zero-account Web App (`mkyousuke.github.io/BitChordPlus/play/`).
 * - Enforces 1-hour inactivity auto-disconnect and explicit exit cleanup to preserve Spark quotas.
 */
object BitChordPlayManager {
    const val PUBLIC_WEB_BASE = "https://mkyousuke.github.io/BitChordPlus/play/"
    const val MAX_MEMBERS = 20
    const val INACTIVITY_TIMEOUT_MS = 60L * 60L * 1000L
    private const val HOST_MAX_IDLE_SESSION_MS = 2L * 60L * 60L * 1000L
    private const val HEARTBEAT_INTERVAL_MS = 10L * 60L * 1000L
    private const val CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    private const val PREF_NAME = "bitchord_play_prefs"
    private const val KEY_DEVICE_ID = "play_device_id"
    private const val KEY_NICKNAME = "play_nickname"

    interface HostPlaybackBridge {
        fun playNow(track: PlayTrack)
        fun playNext(track: PlayTrack)
        fun enqueue(track: PlayTrack)
        fun togglePlayPause()
        fun skipNext()
        fun skipPrevious()
        fun currentSnapshot(): Pair<PlayNowPlaying?, List<PlayTrack>>
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val publishMutex = Mutex()
    private val random = SecureRandom()

    private val sseClient by lazy {
        Http.client.newBuilder()
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .callTimeout(0, TimeUnit.MILLISECONDS)
            .build()
    }

    private val _state = MutableStateFlow(BitChordPlayState())
    val state: StateFlow<BitChordPlayState> = _state.asStateFlow()

    private val _isQrOverlayVisible = MutableStateFlow(false)
    val isQrOverlayVisible: StateFlow<Boolean> = _isQrOverlayVisible.asStateFlow()

    private val _notices = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val notices: SharedFlow<String> = _notices.asSharedFlow()

    @Volatile
    private var prefs: SharedPreferences? = null

    @Volatile
    private var hostBridge: HostPlaybackBridge? = null

    @Volatile
    private var sseJob: Job? = null

    @Volatile
    private var maintenanceJob: Job? = null

    @Volatile
    private var hostRelayPollJob: Job? = null

    @Volatile
    private var publishJob: Job? = null

    @Volatile
    private var activeSseCall: Call? = null

    @Volatile
    private var lastActivityAt = System.currentTimeMillis()

    @Volatile
    private var pendingPublishPair: Pair<PlayNowPlaying?, List<PlayTrack>>? = null

    private val handledCmdIds = Collections.synchronizedSet(LinkedHashSet<String>())
    private val handledSearchIds = Collections.synchronizedSet(LinkedHashSet<String>())
    private val addedByMap = ConcurrentHashMap<String, String>()

    val isHostActive: Boolean get() = _state.value.active && _state.value.role == BitChordPlayRole.HOST
    val isGuestActive: Boolean get() = _state.value.active && _state.value.role == BitChordPlayRole.GUEST

    fun init(context: Context) {
        if (prefs == null) {
            prefs = context.applicationContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        }
    }

    fun registerHostBridge(bridge: HostPlaybackBridge?) {
        hostBridge = bridge
    }

    fun setQrOverlayVisible(visible: Boolean) {
        _isQrOverlayVisible.value = if (isHostActive) visible else false
    }

    fun toggleQrOverlay() {
        setQrOverlayVisible(!_isQrOverlayVisible.value)
    }

    fun savedNickname(): String =
        prefs?.getString(KEY_NICKNAME, null)?.takeIf { it.isNotBlank() }
            ?: AppSettings.replaySyncDeviceId.value.takeIf { it.isNotBlank() }
            ?: Build.MODEL.orEmpty().ifBlank { "BitChord+" }

    fun saveNickname(name: String) {
        val clean = name.trim().take(28)
        if (clean.isNotEmpty()) {
            prefs?.edit()?.putString(KEY_NICKNAME, clean)?.apply()
        }
    }

    private fun deviceId(): String {
        val sp = prefs
        val existing = sp?.getString(KEY_DEVICE_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val generated = "d_" + (1..8).map { CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)] }.joinToString("")
        sp?.edit()?.putString(KEY_DEVICE_ID, generated)?.apply()
        return generated
    }

    fun buildShareUrl(code: String, firebaseUrl: String): String {
        val cleanDb = firebaseUrl.trim().trimEnd('/')
        if (!AppSettings.includeFirebaseUrlInPlayQr.value || !cleanDb.startsWith("http") || code.isBlank()) {
            return PUBLIC_WEB_BASE
        }
        val encrypted = BitChordPlayQrCrypto.encryptFirebaseUrl(cleanDb, code)
        return "${PUBLIC_WEB_BASE}#k=$encrypted"
    }

    fun refreshShareUrl() {
        val st = _state.value
        if (!st.active || st.role != BitChordPlayRole.HOST) return
        val nextUrl = buildShareUrl(st.code, st.firebaseUrl)
        BitChordPlayQr.generateBitmap(nextUrl)
        _state.update { it.copy(shareUrl = nextUrl) }
    }

    suspend fun verifySessionCode(
        rawCode: String,
        encryptedDb: String? = null,
        manualFirebaseUrl: String = "",
    ): Result<Triple<String, String, PlaySessionRoot>> = withContext(Dispatchers.IO) {
        val code = rawCode.trim().uppercase().filter { it.isLetterOrDigit() }
        if (code.length < 6) {
            return@withContext Result.failure(IllegalArgumentException("Entrez le code à 8 caractères."))
        }
        val fbUrl = if (!encryptedDb.isNullOrBlank()) {
            BitChordPlayQrCrypto.decryptFirebaseUrl(encryptedDb, code)
                ?: return@withContext Result.failure(IllegalArgumentException("Code invalide — vérifiez le code à 8 caractères."))
        } else {
            manualFirebaseUrl.trim().trimEnd('/')
                .ifBlank { AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/') }
        }
        if (!fbUrl.startsWith("http")) {
            return@withContext Result.failure(IllegalStateException("URL Firebase requise dans Paramètres → BitChord+."))
        }
        val snapRaw = getJson("$fbUrl/play/$code.json")
            ?: return@withContext Result.failure(IllegalStateException("Session introuvable ou terminée."))
        val snapObj = runCatching { json.parseToJsonElement(snapRaw) as? JsonObject }.getOrNull()
            ?: return@withContext Result.failure(IllegalStateException("Réponse Firebase invalide."))
        val snap = decodeRootObject(snapObj)
        if (!snap.active) {
            return@withContext Result.failure(IllegalStateException("Session BitChord+ Play terminée."))
        }
        if (snap.members.size >= MAX_MEMBERS && !snap.members.containsKey(deviceId())) {
            return@withContext Result.failure(IllegalStateException("Session complète ($MAX_MEMBERS participants max)."))
        }
        Result.success(Triple(code, fbUrl, snap))
    }

    private fun generateSessionCode(): String =
        buildString(8) { repeat(8) { append(CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)]) } }

    fun startHosting(hostName: String = savedNickname(), showQrOnCar: Boolean = true): Result<String> {
        val fbUrl = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        if (!fbUrl.startsWith("http")) {
            val msg = "Configurez d’abord l’URL Firebase dans Paramètres → BitChord+."
            _state.update { it.copy(error = msg) }
            return Result.failure(IllegalStateException(msg))
        }
        val cleanName = hostName.trim().take(28).ifEmpty { "Hôte" }
        saveNickname(cleanName)
        if (isHostActive) {
            setQrOverlayVisible(showQrOnCar)
            return Result.success(_state.value.code)
        }
        if (isGuestActive) leaveSession()

        val code = generateSessionCode()
        val myId = deviceId()
        val shareUrl = buildShareUrl(code, fbUrl)
        BitChordPlayQr.generateBitmap(shareUrl)
        lastActivityAt = System.currentTimeMillis()
        handledCmdIds.clear()
        handledSearchIds.clear()
        addedByMap.clear()

        val (np, q) = hostBridge?.currentSnapshot() ?: (null to emptyList())
        val hostMember = PlayMember(
            id = myId,
            name = cleanName,
            isHost = true,
            via = "app",
            joinedAt = lastActivityAt,
            lastActiveAt = lastActivityAt,
        )
        val initialRoot = PlaySessionRoot(
            active = true,
            hostId = myId,
            hostName = cleanName,
            createdAt = lastActivityAt,
            maxMembers = MAX_MEMBERS,
            nowPlaying = np,
            queue = q.take(25),
            members = mapOf(myId to hostMember),
        )

        _state.value = BitChordPlayState(
            role = BitChordPlayRole.HOST,
            active = true,
            code = code,
            firebaseUrl = fbUrl,
            shareUrl = shareUrl,
            hostName = cleanName,
            members = listOf(hostMember),
            nowPlaying = np,
            queue = q.take(25),
            busy = true,
        )
        setQrOverlayVisible(showQrOnCar)

        scope.launch {
            val ok = putJson(
                url = "$fbUrl/play/$code.json",
                body = json.encodeToString(initialRoot),
                withAuth = false,
            )
            if (!ok) {
                resetState(error = "Impossible de démarrer BitChord+ Play (vérifiez vos règles Firebase /play).")
                return@launch
            }
            _state.update { it.copy(busy = false, error = null) }
            openSse("$fbUrl/play/$code.json", isHost = true, useAuth = false)
            startMaintenanceLoop(isHost = true)
            startHostRelayPoller()
        }
        return Result.success(code)
    }

    fun stopSession() {
        val st = _state.value
        if (!st.active) return
        if (st.role == BitChordPlayRole.GUEST) {
            leaveSession()
            return
        }
        val fbUrl = st.firebaseUrl
        val code = st.code
        resetState()
        if (fbUrl.isNotBlank() && code.isNotBlank()) {
            scope.launch {
                patchJson("$fbUrl/play/$code.json", """{"active":false}""", withAuth = false)
                delay(350L)
                deleteJson("$fbUrl/play/$code.json", withAuth = false)
            }
        }
    }

    fun kickMember(guestId: String) {
        val st = _state.value
        if (!st.active || st.role != BitChordPlayRole.HOST || guestId == deviceId()) return
        scope.launch {
            deleteJson(
                "${st.firebaseUrl}/play/${st.code}/members/${encodeSeg(guestId)}.json",
                withAuth = false,
            )
        }
    }

    fun joinAsGuest(
        rawCode: String,
        rawFirebaseUrl: String = AppSettings.ytmConnectFirebaseUrl.value,
        nickname: String = savedNickname(),
    ) {
        val code = rawCode.trim().uppercase().filter { it.isLetterOrDigit() }
        val fbUrl = rawFirebaseUrl.trim().trimEnd('/')
        if (code.length < 6 || !fbUrl.startsWith("http")) {
            _state.update { it.copy(error = "Code session ou URL Firebase invalide.") }
            return
        }
        if (isHostActive && _state.value.code == code) return
        if (isActiveSameGuest(code)) return
        if (_state.value.active) leaveSession()

        val cleanName = nickname.trim().take(28).ifEmpty { "Invité" }
        saveNickname(cleanName)
        val myId = deviceId()
        lastActivityAt = System.currentTimeMillis()
        _state.value = BitChordPlayState(
            role = BitChordPlayRole.GUEST,
            active = false,
            code = code,
            firebaseUrl = fbUrl,
            shareUrl = buildShareUrl(code, fbUrl),
            busy = true,
        )

        scope.launch {
            val snapRaw = getJson("$fbUrl/play/$code.json")
            val snapObj = snapRaw?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
            val snap = snapObj?.let { decodeRootObject(it) }
            if (snap == null || !snap.active) {
                resetState(error = "Session BitChord+ Play introuvable ou terminée.")
                return@launch
            }
            if (snap.members.size >= MAX_MEMBERS && !snap.members.containsKey(myId)) {
                resetState(error = "Session complète (max $MAX_MEMBERS participants).")
                return@launch
            }

            val me = PlayMember(
                id = myId,
                name = cleanName,
                isHost = false,
                via = "app",
                joinedAt = lastActivityAt,
                lastActiveAt = lastActivityAt,
            )
            val ok = putJson(
                url = "$fbUrl/play/$code/members/${encodeSeg(myId)}.json",
                body = json.encodeToString(me),
                withAuth = false,
            )
            if (!ok) {
                resetState(error = "Impossible de rejoindre la session.")
                return@launch
            }

            applyRootSnapshot(snap, myId)
            _state.update { it.copy(active = true, busy = false, error = null) }
            _notices.tryEmit("Connecté à BitChord+ Play (${snap.hostName})")
            openSse("$fbUrl/play/$code.json", isHost = false, useAuth = false)
            startMaintenanceLoop(isHost = false)
        }
    }

    private fun isActiveSameGuest(code: String): Boolean =
        isGuestActive && _state.value.code == code

    fun leaveSession() {
        val st = _state.value
        val code = st.code
        val fbUrl = st.firebaseUrl
        val wasGuest = st.role == BitChordPlayRole.GUEST
        resetState()
        if (wasGuest && code.isNotBlank() && fbUrl.isNotBlank()) {
            val myId = deviceId()
            scope.launch {
                deleteJson("$fbUrl/play/$code/members/${encodeSeg(myId)}.json", withAuth = false)
            }
        }
    }

    fun sendPlayNow(song: Song) = sendTrackCommand("play_now", song)
    fun sendPlayNext(song: Song) = sendTrackCommand("play_next", song)
    fun sendEnqueue(song: Song) = sendTrackCommand("enqueue", song)

    fun sendControl(type: String) {
        val st = _state.value
        if (!st.active || st.role != BitChordPlayRole.GUEST) return
        lastActivityAt = System.currentTimeMillis()
        val cid = "c_${System.currentTimeMillis().toString(36)}_${random.nextInt(9999)}"
        val cmd = PlayCommand(type = type, by = savedNickname(), gid = deviceId(), at = lastActivityAt)
        scope.launch {
            putJson("${st.firebaseUrl}/play/${st.code}/cmd/$cid.json", json.encodeToString(cmd), withAuth = false)
        }
    }

    private fun sendTrackCommand(type: String, song: Song) {
        val st = _state.value
        if (!st.active || st.role != BitChordPlayRole.GUEST || song.videoId.isBlank()) return
        lastActivityAt = System.currentTimeMillis()
        val cid = "c_${System.currentTimeMillis().toString(36)}_${random.nextInt(9999)}"
        val cmd = PlayCommand(
            type = type,
            videoId = song.videoId,
            title = song.title,
            artist = song.artist,
            thumbnailUrl = song.thumbnailUrl.orEmpty(),
            by = savedNickname(),
            gid = deviceId(),
            at = lastActivityAt,
        )
        scope.launch {
            putJson("${st.firebaseUrl}/play/${st.code}/cmd/$cid.json", json.encodeToString(cmd), withAuth = false)
        }
    }

    fun addedByFor(videoId: String?): String? =
        videoId?.let { addedByMap[it] }

    fun publishHostPlayback(nowPlaying: PlayNowPlaying?, queue: List<PlayTrack>) {
        if (!isHostActive) return
        val enrichedNp = nowPlaying?.copy(
            addedBy = nowPlaying.addedBy.ifBlank { addedByMap[nowPlaying.videoId].orEmpty() },
        )
        val enrichedQueue = queue.take(25).map {
            it.copy(addedBy = it.addedBy.ifBlank { addedByMap[it.videoId].orEmpty() })
        }
        pendingPublishPair = enrichedNp to enrichedQueue
        _state.update { it.copy(nowPlaying = enrichedNp, queue = enrichedQueue) }

        publishJob?.cancel()
        publishJob = scope.launch {
            delay(450L)
            flushHostPublish()
        }
    }

    private suspend fun flushHostPublish() = publishMutex.withLock {
        val st = _state.value
        if (!st.active || st.role != BitChordPlayRole.HOST) return@withLock
        val (np, q) = pendingPublishPair ?: return@withLock
        pendingPublishPair = null
        val payload = buildString {
            append("{")
            append("\"nowPlaying\":")
            append(json.encodeToString(np))
            append(",\"queue\":")
            append(json.encodeToString(q))
            append("}")
        }
        patchJson("${st.firebaseUrl}/play/${st.code}.json", payload, withAuth = false)
    }

    private fun startHostRelayPoller() {
        hostRelayPollJob?.cancel()
        hostRelayPollJob = scope.launch {
            while (isActive && isHostActive) {
                delay(2200L)
                val st = _state.value
                if (!st.active || st.role != BitChordPlayRole.HOST) break
                val base = "${st.firebaseUrl}/play/${st.code}"
                getJson("$base/searchReq.json")?.let { raw ->
                    val obj = runCatching { json.parseToJsonElement(raw) as? JsonObject }.getOrNull()
                    obj?.forEach { (rid, el) -> (el as? JsonObject)?.let { processHostSearch(rid, it) } }
                }
                getJson("$base/cmd.json")?.let { raw ->
                    val obj = runCatching { json.parseToJsonElement(raw) as? JsonObject }.getOrNull()
                    obj?.forEach { (cid, el) -> (el as? JsonObject)?.let { processHostCommand(cid, it) } }
                }
            }
        }
    }

    private fun startMaintenanceLoop(isHost: Boolean) {
        maintenanceJob?.cancel()
        maintenanceJob = scope.launch {
            while (isActive && _state.value.active) {
                delay(if (isHost) 5L * 60L * 1000L else HEARTBEAT_INTERVAL_MS)
                val st = _state.value
                if (!st.active) break
                val now = System.currentTimeMillis()
                if (isHost) {
                    // Evict inactive guests > 1 hour
                    for (m in st.members) {
                        if (!m.isHost && now - m.lastActiveAt >= INACTIVITY_TIMEOUT_MS) {
                            deleteJson("${st.firebaseUrl}/play/${st.code}/members/${encodeSeg(m.id)}.json", withAuth = false)
                        }
                    }
                    if (now - lastActivityAt >= HOST_MAX_IDLE_SESSION_MS && st.members.count { !it.isHost } == 0) {
                        stopSession()
                        break
                    }
                } else {
                    if (now - lastActivityAt >= INACTIVITY_TIMEOUT_MS) {
                        _notices.tryEmit("Déconnecté de BitChord+ Play après 1 h d’inactivité")
                        leaveSession()
                        break
                    }
                    patchJson(
                        "${st.firebaseUrl}/play/${st.code}/members/${encodeSeg(deviceId())}.json",
                        """{"lastActiveAt":$now}""",
                        withAuth = false,
                    )
                }
            }
        }
    }

    private fun openSse(rawUrl: String, isHost: Boolean, useAuth: Boolean) {
        sseJob?.cancel()
        activeSseCall?.cancel()
        sseJob = scope.launch {
            var backoff = 1500L
            while (isActive && _state.value.active) {
                try {
                    val finalUrl = if (useAuth) FirebaseAuthManager.appendAuth(rawUrl) else rawUrl
                    val req = Request.Builder()
                        .url(finalUrl)
                        .header("Accept", "text/event-stream")
                        .header("Accept-Encoding", "identity")
                        .header("Cache-Control", "no-cache")
                        .build()
                    val call = sseClient.newCall(req)
                    activeSseCall = call
                    call.execute().use { resp ->
                        if (!resp.isSuccessful) throw IllegalStateException("HTTP ${resp.code}")
                        backoff = 1500L
                        val body = resp.body ?: throw IllegalStateException("Empty body")
                        BufferedReader(InputStreamReader(body.byteStream(), Charsets.UTF_8)).use { reader ->
                            var eventName = ""
                            val dataBuf = StringBuilder()
                            while (isActive && _state.value.active) {
                                val line = reader.readLine() ?: break
                                when {
                                    line.startsWith("event:") -> eventName = line.substringAfter("event:").trim()
                                    line.startsWith("data:") -> {
                                        if (dataBuf.isNotEmpty()) dataBuf.append('\n')
                                        dataBuf.append(line.substringAfter("data:").trim())
                                    }
                                    line.isEmpty() -> {
                                        if (dataBuf.isNotEmpty()) {
                                            handleSseEvent(eventName, dataBuf.toString(), isHost)
                                            dataBuf.setLength(0)
                                        }
                                        if (eventName == "auth_revoked" || eventName == "cancel") {
                                            eventName = ""
                                            break
                                        }
                                        eventName = ""
                                    }
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    if (!isActive || !_state.value.active) break
                } finally {
                    activeSseCall = null
                }
                if (!isActive || !_state.value.active) break
                delay(backoff)
                backoff = (backoff * 2L).coerceAtMost(20_000L)
            }
        }
    }

    private fun handleSseEvent(eventName: String, rawData: String, isHost: Boolean) {
        if (eventName == "keep-alive" || eventName == "cancel" || eventName == "auth_revoked") return
        val envelope = runCatching { json.parseToJsonElement(rawData) as? JsonObject }.getOrNull() ?: return
        val path = (envelope["path"] as? JsonPrimitive)?.content ?: return
        val data = envelope["data"] ?: return

        if (path == "/") {
            if (data is JsonNull || (data is JsonObject && (data["active"] as? JsonPrimitive)?.booleanOrNull == false)) {
                if (!isHost) {
                    _notices.tryEmit("Session BitChord+ Play terminée par l’hôte")
                    resetState()
                }
                return
            }
            if (data is JsonObject) {
                if (eventName == "patch") {
                    data["hostName"]?.let { hn ->
                        (hn as? JsonPrimitive)?.content?.let { name -> _state.update { it.copy(hostName = name) } }
                    }
                    if (!isHost) {
                        data["nowPlaying"]?.let { npEl ->
                            if (npEl is JsonObject) {
                                runCatching { json.decodeFromJsonElement(PlayNowPlaying.serializer(), npEl) }.getOrNull()?.let { np ->
                                    _state.update { it.copy(nowPlaying = np) }
                                }
                            } else if (npEl is JsonNull) {
                                _state.update { it.copy(nowPlaying = null) }
                            }
                        }
                        data["queue"]?.let { qEl ->
                            _state.update { it.copy(queue = parseQueueElement(qEl)) }
                        }
                    }
                    data["members"]?.let { mEl ->
                        if (mEl is JsonObject) {
                            val map = mEl.entries.mapNotNull { (_, v) ->
                                runCatching { json.decodeFromJsonElement(PlayMember.serializer(), v) }.getOrNull()
                            }.sortedByDescending { it.isHost }
                            _state.update { it.copy(members = map) }
                        }
                    }
                } else {
                    val root = decodeRootObject(data)
                    applyRootSnapshot(root, deviceId())
                }
                if (isHost) {
                    (data["cmd"] as? JsonObject)?.forEach { (cid, el) ->
                        (el as? JsonObject)?.let { processHostCommand(cid, it) }
                    }
                    (data["searchReq"] as? JsonObject)?.forEach { (rid, el) ->
                        (el as? JsonObject)?.let { processHostSearch(rid, it) }
                    }
                }
            }
            return
        }

        when {
            path == "/active" && (data as? JsonPrimitive)?.booleanOrNull == false -> {
                if (!isHost) {
                    _notices.tryEmit("Session BitChord+ Play terminée par l’hôte")
                    resetState()
                }
            }
            path == "/nowPlaying" && data is JsonObject && !isHost -> {
                val np = runCatching { json.decodeFromJsonElement(PlayNowPlaying.serializer(), data) }.getOrNull()
                _state.update { it.copy(nowPlaying = np) }
            }
            path == "/queue" -> {
                if (!isHost) {
                    _state.update { it.copy(queue = parseQueueElement(data)) }
                }
            }
            path == "/members" -> {
                val map = (data as? JsonObject)?.entries?.mapNotNull { (_, v) ->
                    runCatching { json.decodeFromJsonElement(PlayMember.serializer(), v) }.getOrNull()
                }.orEmpty().sortedByDescending { it.isHost }
                _state.update { it.copy(members = map) }
            }
            path.startsWith("/members/") -> {
                val rest = path.removePrefix("/members/").trim('/')
                val mid = decodeSeg(rest.substringBefore('/'))
                if (mid.isNotEmpty() && !rest.contains('/')) {
                    if (data is JsonNull) {
                        _state.update { it.copy(members = it.members.filterNot { m -> m.id == mid }) }
                    } else if (data is JsonObject) {
                        val m = runCatching { json.decodeFromJsonElement(PlayMember.serializer(), data) }.getOrNull()
                        if (m != null) {
                            _state.update { st ->
                                val next = (st.members.filterNot { it.id == m.id } + m).sortedByDescending { it.isHost }
                                st.copy(members = next)
                            }
                        }
                    }
                }
            }
            isHost && path == "/cmd" && data is JsonObject -> {
                data.forEach { (cid, el) -> (el as? JsonObject)?.let { processHostCommand(cid, it) } }
            }
            isHost && path.startsWith("/cmd/") -> {
                val cid = path.removePrefix("/cmd/").trim('/')
                if (cid.isNotEmpty() && '/' !in cid && data is JsonObject) processHostCommand(cid, data)
            }
            isHost && path == "/searchReq" && data is JsonObject -> {
                data.forEach { (rid, el) -> (el as? JsonObject)?.let { processHostSearch(rid, it) } }
            }
            isHost && path.startsWith("/searchReq/") -> {
                val rid = path.removePrefix("/searchReq/").trim('/')
                if (rid.isNotEmpty() && '/' !in rid && data is JsonObject) processHostSearch(rid, data)
            }
        }
    }

    private fun applyRootSnapshot(root: PlaySessionRoot, myId: String) {
        if (!root.active && isGuestActive) {
            resetState()
            return
        }
        val members = root.members.values.sortedByDescending { it.isHost }
        val amHost = _state.value.role == BitChordPlayRole.HOST || root.hostId == myId
        _state.update {
            it.copy(
                active = root.active,
                hostName = root.hostName,
                members = members,
                nowPlaying = if (amHost) it.nowPlaying ?: root.nowPlaying else root.nowPlaying,
                queue = if (amHost) it.queue.ifEmpty { root.queue } else root.queue,
            )
        }
    }

    private fun processHostCommand(cmdId: String, obj: JsonObject) {
        if (!handledCmdIds.add(cmdId)) return
        if (handledCmdIds.size > 200) handledCmdIds.remove(handledCmdIds.first())
        val cmd = runCatching { json.decodeFromJsonElement(PlayCommand.serializer(), obj) }.getOrNull() ?: return
        lastActivityAt = System.currentTimeMillis()
        val st = _state.value
        val by = cmd.by.ifBlank { "Invité" }

        // Refresh guest's lastActiveAt locally + remotely
        if (cmd.gid.isNotBlank()) {
            val now = lastActivityAt
            _state.update { cur ->
                cur.copy(members = cur.members.map { if (it.id == cmd.gid) it.copy(lastActiveAt = now) else it })
            }
        }

        val track = if (cmd.videoId.isNotBlank()) {
            addedByMap[cmd.videoId] = by
            PlayTrack(
                videoId = cmd.videoId,
                title = cmd.title.ifBlank { "Titre" },
                artist = cmd.artist,
                thumbnailUrl = cmd.thumbnailUrl,
                addedBy = by,
            )
        } else null

        val bridge = hostBridge
        if (bridge != null) {
            scope.launch(Dispatchers.Main) {
                when (cmd.type) {
                    "play_now" -> if (track != null) bridge.playNow(track)
                    "play_next" -> if (track != null) bridge.playNext(track)
                    "enqueue" -> if (track != null) bridge.enqueue(track)
                    "toggle_play" -> bridge.togglePlayPause()
                    "next" -> bridge.skipNext()
                    "prev" -> bridge.skipPrevious()
                }
            }
        }
        if (track != null) {
            val verb = when (cmd.type) {
                "play_now" -> "lance"
                "play_next" -> "met ensuite"
                else -> "ajoute"
            }
            _notices.tryEmit("$by $verb : ${track.title}")
        }

        if (st.firebaseUrl.isNotBlank() && st.code.isNotBlank()) {
            scope.launch {
                deleteJson("${st.firebaseUrl}/play/${st.code}/cmd/${encodeSeg(cmdId)}.json", withAuth = false)
            }
        }
    }

    private fun processHostSearch(reqId: String, obj: JsonObject) {
        if (!handledSearchIds.add(reqId)) return
        if (handledSearchIds.size > 150) handledSearchIds.remove(handledSearchIds.first())
        val req = runCatching { json.decodeFromJsonElement(PlaySearchRequest.serializer(), obj) }.getOrNull() ?: return
        val q = req.q.trim()
        val st = _state.value
        if (q.isEmpty() || !st.active || st.role != BitChordPlayRole.HOST) return
        lastActivityAt = System.currentTimeMillis()

        scope.launch {
            val results = YtMusicRepository.search(q, SearchFilter.SONGS).getOrNull().orEmpty()
                .mapNotNull {
                    when (it) {
                        is SearchResult.Track -> it.song
                        is SearchResult.TopTrack -> it.song
                        else -> null
                    }
                }
                .distinctBy { it.videoId }
                .take(12)
                .map { s ->
                    PlayTrack(
                        videoId = s.videoId,
                        title = s.title,
                        artist = s.artist,
                        thumbnailUrl = s.thumbnailUrl.orEmpty(),
                    )
                }

            val payload = json.encodeToString(PlaySearchResult(items = results, at = System.currentTimeMillis()))
            val base = "${st.firebaseUrl}/play/${st.code}"
            putJson("$base/searchRes/${encodeSeg(reqId)}.json", payload, withAuth = false)
            deleteJson("$base/searchReq/${encodeSeg(reqId)}.json", withAuth = false)
            delay(45_000L)
            deleteJson("$base/searchRes/${encodeSeg(reqId)}.json", withAuth = false)
        }
    }

    private fun parseQueueElement(el: kotlinx.serialization.json.JsonElement?): List<PlayTrack> = when (el) {
        is JsonArray -> el.mapNotNull { runCatching { json.decodeFromJsonElement(PlayTrack.serializer(), it) }.getOrNull() }
        is JsonObject -> el.entries
            .sortedBy { it.key.toIntOrNull() ?: Int.MAX_VALUE }
            .mapNotNull { (_, v) -> runCatching { json.decodeFromJsonElement(PlayTrack.serializer(), v) }.getOrNull() }
        else -> emptyList()
    }

    private fun decodeRootObject(obj: JsonObject): PlaySessionRoot {
        val active = (obj["active"] as? JsonPrimitive)?.booleanOrNull ?: false
        val hostId = (obj["hostId"] as? JsonPrimitive)?.content.orEmpty()
        val hostName = (obj["hostName"] as? JsonPrimitive)?.content.orEmpty()
        val createdAt = (obj["createdAt"] as? JsonPrimitive)?.longOrNull ?: 0L
        val maxMembers = (obj["maxMembers"] as? JsonPrimitive)?.content?.toIntOrNull() ?: MAX_MEMBERS
        val nowPlaying = (obj["nowPlaying"] as? JsonObject)?.let {
            runCatching { json.decodeFromJsonElement(PlayNowPlaying.serializer(), it) }.getOrNull()
        }
        val queue = parseQueueElement(obj["queue"])
        val members = (obj["members"] as? JsonObject)?.entries?.mapNotNull { (k, v) ->
            runCatching { json.decodeFromJsonElement(PlayMember.serializer(), v) }.getOrNull()?.let { k to it }
        }?.toMap().orEmpty()
        return PlaySessionRoot(
            active = active,
            hostId = hostId,
            hostName = hostName,
            createdAt = createdAt,
            maxMembers = maxMembers,
            nowPlaying = nowPlaying,
            queue = queue,
            members = members,
        )
    }

    private fun resetState(error: String? = null) {
        sseJob?.cancel()
        sseJob = null
        maintenanceJob?.cancel()
        maintenanceJob = null
        hostRelayPollJob?.cancel()
        hostRelayPollJob = null
        publishJob?.cancel()
        publishJob = null
        activeSseCall?.cancel()
        activeSseCall = null
        pendingPublishPair = null
        _isQrOverlayVisible.value = false
        _state.value = BitChordPlayState(error = error)
    }

    private fun encodeSeg(s: String): String = URLEncoder.encode(s, "UTF-8")
    private fun decodeSeg(s: String): String = runCatching { java.net.URLDecoder.decode(s, "UTF-8") }.getOrDefault(s)

    private suspend fun getJson(url: String): String? = runCatching {
        val req = Request.Builder().url(url).build()
        Http.client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return@runCatching null
            val t = resp.body?.string()?.trim() ?: return@runCatching null
            if (t.isEmpty() || t == "null") null else t
        }
    }.getOrNull()

    private suspend fun putJson(url: String, body: String, withAuth: Boolean): Boolean = runCatching {
        val finalUrl = if (withAuth) FirebaseAuthManager.appendAuth(url) else url
        val req = Request.Builder().url(finalUrl).put(body.toRequestBody(jsonMediaType)).build()
        Http.client.newCall(req).execute().use { it.isSuccessful }
    }.getOrDefault(false)

    private suspend fun patchJson(url: String, body: String, withAuth: Boolean): Boolean = runCatching {
        val finalUrl = if (withAuth) FirebaseAuthManager.appendAuth(url) else url
        val req = Request.Builder().url(finalUrl).patch(body.toRequestBody(jsonMediaType)).build()
        Http.client.newCall(req).execute().use { it.isSuccessful }
    }.getOrDefault(false)

    private suspend fun deleteJson(url: String, withAuth: Boolean): Boolean = runCatching {
        val finalUrl = if (withAuth) FirebaseAuthManager.appendAuth(url) else url
        val req = Request.Builder().url(finalUrl).delete().build()
        Http.client.newCall(req).execute().use { it.isSuccessful }
    }.getOrDefault(false)
}
