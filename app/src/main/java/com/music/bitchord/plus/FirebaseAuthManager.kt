package com.music.bitchord.plus

import android.content.Context
import android.content.SharedPreferences
import com.music.bitchord.data.Http
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder

data class FirebaseAuthState(
    val signedIn: Boolean = false,
    val email: String = "",
    val apiKey: String = "",
)

/**
 * Lightweight Firebase Email/Password authentication manager for securing
 * Firebase Realtime Database rules (`auth != null`) across BitChord+ Connect
 * and cloud Replay backup.
 */
object FirebaseAuthManager {
    private const val PREF_NAME = "bitchord_firebase_auth"
    private const val KEY_API_KEY = "api_key"
    private const val KEY_EMAIL = "email"
    private const val KEY_ID_TOKEN = "id_token"
    private const val KEY_REFRESH_TOKEN = "refresh_token"
    private const val KEY_EXPIRES_AT = "expires_at_ms"

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val json = Json { ignoreUnknownKeys = true }
    private val refreshMutex = Mutex()

    @Volatile
    private var prefs: SharedPreferences? = null

    private val _state = MutableStateFlow(FirebaseAuthState())
    val state: StateFlow<FirebaseAuthState> = _state.asStateFlow()

    fun init(context: Context) {
        if (prefs != null) return
        val sp = context.applicationContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        prefs = sp
        publishState(sp)
    }

    private fun publishState(sp: SharedPreferences) {
        val apiKey = sp.getString(KEY_API_KEY, "").orEmpty().trim()
        val email = sp.getString(KEY_EMAIL, "").orEmpty().trim()
        val refresh = sp.getString(KEY_REFRESH_TOKEN, "").orEmpty().trim()
        val idToken = sp.getString(KEY_ID_TOKEN, "").orEmpty().trim()
        _state.value = FirebaseAuthState(
            signedIn = apiKey.isNotEmpty() && (refresh.isNotEmpty() || idToken.isNotEmpty()),
            email = email,
            apiKey = apiKey,
        )
    }

    suspend fun signIn(apiKey: String, email: String, password: String): Result<String> =
        authenticate("accounts:signInWithPassword", apiKey, email, password)

    suspend fun signUp(apiKey: String, email: String, password: String): Result<String> =
        authenticate("accounts:signUp", apiKey, email, password)

    private suspend fun authenticate(
        endpoint: String,
        rawApiKey: String,
        rawEmail: String,
        password: String,
    ): Result<String> = withContext(Dispatchers.IO) {
        val apiKey = rawApiKey.trim()
        val email = rawEmail.trim()
        if (apiKey.isEmpty() || email.isEmpty() || password.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Clé API, email et mot de passe requis"))
        }
        runCatching {
            val payload = JSONObject()
                .put("email", email)
                .put("password", password)
                .put("returnSecureToken", true)
                .toString()
            val body = postIdentityToolkit(endpoint, apiKey, payload)
            persistTokenResponse(apiKey, body, fallbackEmail = email)
        }
    }

    private fun postIdentityToolkit(endpoint: String, apiKey: String, payload: String): String {
        val req = Request.Builder()
            .url("https://identitytoolkit.googleapis.com/v1/$endpoint?key=${URLEncoder.encode(apiKey, "UTF-8")}")
            .post(payload.toRequestBody(jsonMedia))
            .build()
        return Http.client.newCall(req).execute().use { resp ->
            val text = resp.body?.string().orEmpty()
            if (!resp.isSuccessful) {
                val errMsg = runCatching {
                    val obj = json.parseToJsonElement(text) as? JsonObject
                    val err = obj?.get("error") as? JsonObject
                    err?.get("message")?.jsonPrimitive?.contentOrNull
                }.getOrNull()
                error(errMsg ?: "HTTP ${resp.code}")
            }
            text
        }
    }

    private fun persistTokenResponse(apiKey: String, body: String, fallbackEmail: String): String {
        val obj = json.parseToJsonElement(body) as? JsonObject
            ?: error("Réponse Firebase invalide")
        val idToken = obj["idToken"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: error("Jeton Firebase manquant")
        val refreshToken = obj["refreshToken"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val expiresInSec = obj["expiresIn"]?.jsonPrimitive?.contentOrNull?.toLongOrNull() ?: 3600L
        val resolvedEmail = obj["email"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: obj["displayName"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: fallbackEmail
        val expiresAt = System.currentTimeMillis() + (expiresInSec - 60L).coerceAtLeast(60L) * 1000L

        prefs?.let { sp ->
            sp.edit()
                .putString(KEY_API_KEY, apiKey)
                .putString(KEY_EMAIL, resolvedEmail)
                .putString(KEY_ID_TOKEN, idToken)
                .putString(KEY_REFRESH_TOKEN, refreshToken)
                .putLong(KEY_EXPIRES_AT, expiresAt)
                .apply()
            publishState(sp)
        }
        FirebaseLibrarySync.reconnect()
        return resolvedEmail
    }

    fun signOut() {
        val sp = prefs ?: return
        val apiKey = sp.getString(KEY_API_KEY, "").orEmpty()
        sp.edit()
            .putString(KEY_API_KEY, apiKey)
            .remove(KEY_ID_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_EXPIRES_AT)
            .apply()
        publishState(sp)
        FirebaseLibrarySync.reconnect()
    }

    suspend fun getValidIdToken(): String? {
        val sp = prefs ?: return null
        val apiKey = sp.getString(KEY_API_KEY, "").orEmpty().trim()
        val curToken = sp.getString(KEY_ID_TOKEN, "").orEmpty().trim()
        val expiresAt = sp.getLong(KEY_EXPIRES_AT, 0L)
        if (curToken.isNotEmpty() && System.currentTimeMillis() < expiresAt - 120_000L) {
            return curToken
        }
        val refreshToken = sp.getString(KEY_REFRESH_TOKEN, "").orEmpty().trim()
        if (apiKey.isEmpty() || refreshToken.isEmpty()) {
            return curToken.takeIf { it.isNotEmpty() }
        }
        return refreshMutex.withLock {
            val recheckToken = sp.getString(KEY_ID_TOKEN, "").orEmpty().trim()
            val recheckExp = sp.getLong(KEY_EXPIRES_AT, 0L)
            if (recheckToken.isNotEmpty() && System.currentTimeMillis() < recheckExp - 120_000L) {
                return@withLock recheckToken
            }
            withContext(Dispatchers.IO) {
                runCatching {
                    val formBody = JSONObject()
                        .put("grant_type", "refresh_token")
                        .put("refresh_token", refreshToken)
                        .toString()
                    val req = Request.Builder()
                        .url("https://securetoken.googleapis.com/v1/token?key=${URLEncoder.encode(apiKey, "UTF-8")}")
                        .post(formBody.toRequestBody(jsonMedia))
                        .build()
                    Http.client.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) return@use null
                        val body = resp.body?.string().orEmpty()
                        val obj = json.parseToJsonElement(body) as? JsonObject ?: return@use null
                        val nextId = obj["id_token"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                            ?: return@use null
                        val nextRefresh = obj["refresh_token"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                            ?: refreshToken
                        val expSec = obj["expires_in"]?.jsonPrimitive?.contentOrNull?.toLongOrNull() ?: 3600L
                        val nextExp = System.currentTimeMillis() + (expSec - 60L).coerceAtLeast(60L) * 1000L
                        sp.edit()
                            .putString(KEY_ID_TOKEN, nextId)
                            .putString(KEY_REFRESH_TOKEN, nextRefresh)
                            .putLong(KEY_EXPIRES_AT, nextExp)
                            .apply()
                        nextId
                    }
                }.getOrNull() ?: recheckToken.takeIf { it.isNotEmpty() }
            }
        }
    }

    suspend fun appendAuth(url: String): String {
        val token = getValidIdToken() ?: return url
        val sep = if ('?' in url) '&' else '?'
        return "${url}${sep}auth=${URLEncoder.encode(token, "UTF-8")}"
    }
}
