package com.music.bitchord.plus

import android.content.Context
import android.content.SharedPreferences
import com.music.bitchord.data.LikeState
import com.music.bitchord.data.model.LikeStatus
import com.music.bitchord.data.model.Song
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Persistent per-profile cache of liked YouTube Music `videoId`s and normalized
 * `title|artist` keys so that cold starts, offline launches, and slow network
 * paginations immediately render filled stars across the player and all lists.
 */
object LikedSongsCache {
    private const val PREF_NAME = "bitchord_liked_songs_cache"
    private const val PREFIX_IDS = "ids_"
    private const val PREFIX_KEYS = "keys_"

    private val lock = Any()
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile
    private var prefs: SharedPreferences? = null
    private val cachedIdsByScope = HashMap<String, MutableSet<String>>()
    private val cachedKeysByScope = HashMap<String, MutableSet<String>>()

    fun scopeKey(accountId: String?, profileId: String?): String? =
        accountId?.takeIf { it.isNotBlank() }?.let { "$it:${profileId.orEmpty()}" }

    private fun ensurePrefs(context: Context): SharedPreferences =
        prefs ?: synchronized(lock) {
            prefs ?: context.applicationContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .also { prefs = it }
        }

    private fun idsForLocked(sp: SharedPreferences, scope: String): MutableSet<String> =
        cachedIdsByScope.getOrPut(scope) {
            sp.getStringSet(PREFIX_IDS + scope, null)?.toMutableSet() ?: HashSet()
        }

    private fun keysForLocked(sp: SharedPreferences, scope: String): MutableSet<String> =
        cachedKeysByScope.getOrPut(scope) {
            sp.getStringSet(PREFIX_KEYS + scope, null)?.toMutableSet() ?: HashSet()
        }

    /** Seeds previously persisted liked IDs & normalized keys into [LikeState]. */
    fun seedIntoLikeState(context: Context, scope: String?) {
        if (scope.isNullOrBlank()) return
        val sp = ensurePrefs(context)
        val (ids, keys) = synchronized(lock) {
            idsForLocked(sp, scope).toSet() to keysForLocked(sp, scope).toSet()
        }
        if (ids.isNotEmpty()) LikeState.seedLiked(ids)
        if (keys.isNotEmpty()) LikeState.seedLikedKeys(keys)
    }

    /**
     * Replaces the persisted snapshot for [scope] with the full official liked
     * collection, preserving any in-flight or grace-window local mutations.
     */
    fun saveOfficialSnapshot(
        context: Context,
        scope: String?,
        songs: Collection<Song>,
        extraLikedIds: Set<String> = emptySet(),
    ) {
        if (scope.isNullOrBlank()) return
        val nextIds = HashSet<String>(songs.size + extraLikedIds.size)
        val nextKeys = HashSet<String>(songs.size)
        for (song in songs) {
            if (song.videoId.isBlank()) continue
            if (LikeState.isRecentlyUnliked(song.videoId)) continue
            nextIds += song.videoId
            val key = LikeState.normalizeLikeKey(song.title, song.artist)
            if (key.isNotEmpty() && !LikeState.isExplicitlyUnliked(song.videoId, song.title, song.artist)) {
                nextKeys += key
            }
        }
        for (id in extraLikedIds) {
            if (id.isNotBlank() && !LikeState.isRecentlyUnliked(id)) {
                nextIds += id
            }
        }
        for ((id, status) in LikeState.overrides.value) {
            if (status == LikeStatus.LIKE && LikeState.isRecentlyLiked(id)) {
                nextIds += id
            }
        }
        if (nextKeys.isNotEmpty()) {
            LikeState.seedLikedKeys(nextKeys)
        }
        val sp = ensurePrefs(context)
        synchronized(lock) {
            cachedIdsByScope[scope] = nextIds
            cachedKeysByScope[scope] = nextKeys
        }
        val snapshotIds = HashSet(nextIds)
        val snapshotKeys = HashSet(nextKeys)
        ioScope.launch {
            sp.edit()
                .putStringSet(PREFIX_IDS + scope, snapshotIds)
                .putStringSet(PREFIX_KEYS + scope, snapshotKeys)
                .apply()
        }
    }

    /** Updates the cached disk snapshot immediately after a user like/unlike action. */
    fun recordUserMutation(
        context: Context,
        scope: String?,
        videoId: String,
        title: String?,
        artist: String?,
        status: LikeStatus,
    ) {
        if (scope.isNullOrBlank() || videoId.isBlank()) return
        val key = if (!title.isNullOrBlank()) LikeState.normalizeLikeKey(title, artist.orEmpty()) else ""
        val sp = ensurePrefs(context)
        val (snapshotIds, snapshotKeys) = synchronized(lock) {
            val ids = idsForLocked(sp, scope)
            val keys = keysForLocked(sp, scope)
            if (status == LikeStatus.LIKE) {
                ids += videoId
                if (key.isNotEmpty()) keys += key
            } else {
                ids -= videoId
                if (key.isNotEmpty()) keys -= key
            }
            HashSet(ids) to HashSet(keys)
        }
        ioScope.launch {
            sp.edit()
                .putStringSet(PREFIX_IDS + scope, snapshotIds)
                .putStringSet(PREFIX_KEYS + scope, snapshotKeys)
                .apply()
        }
    }
}
