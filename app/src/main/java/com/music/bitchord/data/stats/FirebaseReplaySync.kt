package com.music.bitchord.data.stats

import android.content.Context
import android.os.Build
import com.music.bitchord.data.DebugLog as Log
import com.music.bitchord.data.Http
import com.music.bitchord.data.settings.AppSettings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.atomic.AtomicLong

/**
 * Bidirectional Replay sync over Firebase RTDB, sharing the configured room
 * code as BitChord+ Connect so Android and BitChord+ Desktop
 * merge their listening histories seamlessly without double-counting.
 *
 * Month buckets are stored inside a single JSON string `payload` field so
 * Firebase RTDB never rejects `.` / `#` / `$` / `[` / `]` inside artist or
 * album names.
 */
object FirebaseReplaySync {
    private const val TAG = "FirebaseReplaySync"
    private const val PREFS_NAME = "bitchord_replay_sync"
    private const val MIN_AUTO_INTERVAL_MS = 45_000L

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }
    private val hashMapSerializer = MapSerializer(String.serializer(), String.serializer())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutex = Mutex()
    private val lastAutoSyncAt = AtomicLong(0L)
    @Volatile
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
    }

    fun syncIfDueAsync(force: Boolean = false) {
        val ctx = appContext ?: return
        syncIfDueAsync(ctx, force = force)
    }

    @Serializable
    private data class RemoteDeviceMeta(
        val deviceId: String = "",
        val name: String = "",
        val platform: String = "",
        val updatedAt: Long = 0L,
        val months: Map<String, String> = emptyMap(),
    )

    @Serializable
    private data class RemoteMonthEnvelope(
        val hash: String = "",
        val updatedAt: Long = 0L,
        val payload: String = "",
    )

    fun syncIfDueAsync(context: Context, force: Boolean = false) {
        val appContext = context.applicationContext
        val now = System.currentTimeMillis()
        if (!force && now - lastAutoSyncAt.get() < MIN_AUTO_INTERVAL_MS) return
        scope.launch {
            syncNow(appContext, force = force)
        }
    }

    suspend fun syncNow(context: Context, force: Boolean = false): Boolean = withContext(Dispatchers.IO) {
        if (!AppSettings.ytmConnectEnabled.value) return@withContext false
        val base = AppSettings.ytmConnectFirebaseUrl.value.trim().trimEnd('/')
        val room = AppSettings.ytmConnectRoomCode.value.trim().uppercase()
        val myDeviceId = AppSettings.replaySyncDeviceId.value.trim()
        if (base.isEmpty() || !base.startsWith("http") || room.isEmpty() || myDeviceId.isEmpty()) {
            return@withContext false
        }
        val now = System.currentTimeMillis()
        if (!force && now - lastAutoSyncAt.get() < MIN_AUTO_INTERVAL_MS) {
            return@withContext false
        }

        mutex.withLock {
            val recheckNow = System.currentTimeMillis()
            if (!force && recheckNow - lastAutoSyncAt.get() < MIN_AUTO_INTERVAL_MS) {
                return@withLock false
            }
            lastAutoSyncAt.set(recheckNow)

            val encodedRoom = URLEncoder.encode(room, "UTF-8")
            val replayRoot = "$base/rooms/$encodedRoom/replay/devices"
            var changedPeers = false

            // 1. Push local months that changed since last push for this room/device.
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val pushedKey = "pushed_${myDeviceId}_$room"
            val previouslyPushed = runCatching {
                json.decodeFromString(hashMapSerializer, prefs.getString(pushedKey, null) ?: "{}")
            }.getOrDefault(emptyMap()).toMutableMap()

            val ownMonths = ListeningStats.exportAll()
            val allOwnHashes = LinkedHashMap<String, String>(ownMonths.size)
            var metaDirty = false

            for (bucket in ownMonths) {
                val canonicalBytes = BucketMath.canonicalBytes(bucket)
                val hash = BucketMath.hash(canonicalBytes)
                allOwnHashes[bucket.month] = hash
                if (previouslyPushed[bucket.month] != hash) {
                    val envelope = RemoteMonthEnvelope(
                        hash = hash,
                        updatedAt = System.currentTimeMillis(),
                        payload = canonicalBytes.decodeToString(),
                    )
                    val encodedMonth = URLEncoder.encode(bucket.month, "UTF-8")
                    val putOk = putJson(
                        "$replayRoot/$myDeviceId/months/$encodedMonth.json",
                        json.encodeToString(RemoteMonthEnvelope.serializer(), envelope),
                    )
                    if (putOk) {
                        previouslyPushed[bucket.month] = hash
                        metaDirty = true
                    }
                }
            }

            if (metaDirty || previouslyPushed.keys.any { it !in allOwnHashes }) {
                val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "BitChord+ Android" }
                val meta = RemoteDeviceMeta(
                    deviceId = myDeviceId,
                    name = deviceName,
                    platform = "android",
                    updatedAt = System.currentTimeMillis(),
                    months = allOwnHashes,
                )
                if (putJson(
                        "$replayRoot/$myDeviceId/meta.json",
                        json.encodeToString(RemoteDeviceMeta.serializer(), meta),
                    )
                ) {
                    prefs.edit().putString(
                        pushedKey,
                        json.encodeToString(hashMapSerializer, previouslyPushed),
                    ).apply()
                }
            }

            // 2. Pull all peer devices (including PC `pc-bitchord`) into PeerListening.
            val peerIds = listRemoteDeviceIds(replayRoot)
            val localPeers = PeerListening.peers().associateBy { it.deviceId }

            for (peerId in peerIds) {
                if (peerId == myDeviceId || peerId.isBlank()) continue
                if (peerId.any { it == '/' || it == '\\' || it == '.' }) continue

                val meta = getJson("$replayRoot/$peerId/meta.json")?.let { raw ->
                    runCatching { json.decodeFromString(RemoteDeviceMeta.serializer(), raw) }.getOrNull()
                } ?: continue

                val peerName = meta.name.ifBlank { peerId }
                val heldMonths = localPeers[peerId]?.months.orEmpty()

                for ((month, remoteHash) in meta.months) {
                    if (heldMonths[month] == remoteHash) continue
                    val encodedMonth = URLEncoder.encode(month, "UTF-8")
                    val monthRaw = getJson("$replayRoot/$peerId/months/$encodedMonth.json") ?: continue
                    val envelope = runCatching {
                        json.decodeFromString(RemoteMonthEnvelope.serializer(), monthRaw)
                    }.getOrNull() ?: continue
                    if (envelope.payload.isBlank()) continue
                    val payloadBytes = envelope.payload.toByteArray(Charsets.UTF_8)
                    val decoded = runCatching { BucketMath.decode(payloadBytes) }.getOrNull() ?: continue
                    val canonical = BucketMath.canonicalBytes(decoded)
                    val checkHash = remoteHash.ifBlank { BucketMath.hash(canonical) }
                    PeerListening.putMonth(
                        deviceId = peerId,
                        name = peerName,
                        updatedAt = meta.updatedAt,
                        month = month,
                        bytes = canonical,
                        md5 = checkHash,
                    )
                    changedPeers = true
                }

                // Drop months no longer listed on the remote peer.
                (heldMonths.keys - meta.months.keys).forEach { removedMonth ->
                    PeerListening.removeMonth(peerId, removedMonth)
                    changedPeers = true
                }
            }

            if (changedPeers) {
                ListeningStats.peersChanged()
            }
            true
        }
    }

    private suspend fun listRemoteDeviceIds(replayRoot: String): List<String> {
        val raw = getJson("$replayRoot.json?shallow=true") ?: return emptyList()
        val obj = runCatching { json.parseToJsonElement(raw) as? JsonObject }.getOrNull() ?: return emptyList()
        return obj.keys.toList()
    }

    private suspend fun getJson(url: String): String? = runCatching {
        val authed = com.music.bitchord.plus.FirebaseAuthManager.appendAuth(url)
        val req = Request.Builder().url(authed).build()
        Http.client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return null
            val text = resp.body?.string()?.trim() ?: return null
            if (text.isEmpty() || text == "null") null else text
        }
    }.getOrNull()

    private suspend fun putJson(url: String, body: String): Boolean = runCatching {
        val authed = com.music.bitchord.plus.FirebaseAuthManager.appendAuth(url)
        val req = Request.Builder()
            .url(authed)
            .put(body.toRequestBody(jsonMediaType))
            .build()
        Http.client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                Log.w(TAG, "PUT $url failed: HTTP ${resp.code}")
            }
            resp.isSuccessful
        }
    }.getOrDefault(false)
}
