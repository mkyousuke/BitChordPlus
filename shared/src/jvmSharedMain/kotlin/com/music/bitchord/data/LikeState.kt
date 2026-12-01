package com.music.bitchord.data

import com.music.bitchord.data.model.LikeStatus
import com.music.bitchord.data.model.Song
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.text.Normalizer
import java.util.Collections
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * Ratings changed during this app session (plus normalized liked track keys),
 * shared by the UI and playback service.
 *
 * Explicit user actions (`LIKE` / `INDIFFERENT` / `DISLIKE`) are protected by a
 * grace window against stale `VLLM` playlist snapshots caused by YouTube Music's
 * CDN eventual-consistency lag. Passive `/next` lookups may only *add* a missing
 * `LIKE` or `DISLIKE` and never overwrite a known `LIKE` with `INDIFFERENT`.
 */
object LikeState {
    private const val RECENT_MUTATION_GRACE_MS = 120_000L

    private data class Mutation(
        val status: LikeStatus,
        val atMs: Long,
    )

    private val lock = Any()

    var clockMs: () -> Long = System::currentTimeMillis

    private val _overrides = MutableStateFlow<Map<String, LikeStatus>>(emptyMap())
    val overrides: StateFlow<Map<String, LikeStatus>> = _overrides.asStateFlow()

    private val _likedTrackKeys = MutableStateFlow<Set<String>>(emptySet())
    val likedTrackKeys: StateFlow<Set<String>> = _likedTrackKeys.asStateFlow()

    private val recentUserMutations = ConcurrentHashMap<String, Mutation>()
    private val explicitUnlikedIds: MutableSet<String> = Collections.synchronizedSet(HashSet())
    private val explicitUnlikedKeys: MutableSet<String> = Collections.synchronizedSet(HashSet())

    fun normalizeLikeKey(title: String, artist: String): String {
        val normTitle = normalizeText(title)
        val normArtist = normalizeText(artist)
        val primaryArtist = normArtist
            .replace(TOPIC_SUFFIX_REGEX, "")
            .split(ARTIST_SPLIT_REGEX)
            .firstOrNull { it.isNotBlank() }
            ?.trim()
            .orEmpty()

        var cleanTitle = NOISE_BRACKET_REGEX.replace(normTitle, "")
            .let { FEAT_BRACKET_REGEX.replace(it, "") }
            .let { INLINE_FEAT_REGEX.replace(it, "") }
            .let { WS_REGEX.replace(it, " ") }
            .trim()

        if (primaryArtist.isNotEmpty()) {
            for (sep in ARTIST_TITLE_SEPS) {
                val prefix = "$primaryArtist$sep"
                if (cleanTitle.startsWith(prefix)) {
                    val rest = cleanTitle.substring(prefix.length).trim()
                    if (rest.isNotBlank()) {
                        cleanTitle = rest
                    }
                    break
                }
            }
        }
        cleanTitle = WS_REGEX.replace(cleanTitle, " ").trim()
        return if (cleanTitle.isBlank()) "" else "$cleanTitle|$primaryArtist"
    }

    private fun normalizeText(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return ""
        val decomposed = Normalizer.normalize(trimmed, Normalizer.Form.NFD)
        return COMBINING_DIACRITICS.replace(decomposed, "")
            .replace('\u2019', '\'')
            .replace('\u2018', '\'')
            .replace('\u201C', '"')
            .replace('\u201D', '"')
            .replace('\u2013', '-')
            .replace('\u2014', '-')
            .lowercase(Locale.ROOT)
    }

    fun set(videoId: String, status: LikeStatus) {
        setUserOverride(videoId, status, null, null)
    }

    fun setUserOverride(
        videoId: String,
        status: LikeStatus,
        title: String? = null,
        artist: String? = null,
    ) {
        if (videoId.isBlank()) return
        val now = clockMs()
        val key = if (!title.isNullOrBlank()) normalizeLikeKey(title, artist.orEmpty()) else ""
        synchronized(lock) {
            recentUserMutations[videoId] = Mutation(status, now)
            if (status == LikeStatus.LIKE) {
                explicitUnlikedIds.remove(videoId)
                if (key.isNotEmpty()) {
                    explicitUnlikedKeys.remove(key)
                    _likedTrackKeys.update { it + key }
                }
            } else {
                explicitUnlikedIds.add(videoId)
                if (key.isNotEmpty()) {
                    explicitUnlikedKeys.add(key)
                    _likedTrackKeys.update { it - key }
                }
            }
            _overrides.update { it + (videoId to status) }
        }
    }

    /**
     * Records a rating read off a track's own menu or watch queue, but only
     * when it states an active rating (`LIKE` or `DISLIKE`). An absent rating
     * (`null`) or `INDIFFERENT` never clears a known `LIKE`, and an active user
     * mutation always wins.
     */
    fun rememberStated(videoId: String, stated: LikeStatus?) {
        if (videoId.isBlank() || stated == null || stated == LikeStatus.INDIFFERENT) return
        synchronized(lock) {
            if (hasActiveUserMutationLocked(videoId)) return
            val existing = _overrides.value[videoId]
            if (existing == LikeStatus.LIKE || existing == LikeStatus.DISLIKE) return
            if (stated == LikeStatus.LIKE) explicitUnlikedIds.remove(videoId)
            _overrides.update { it + (videoId to stated) }
        }
    }

    /** Seeds only ratings not already overridden during this session. */
    fun seedLiked(videoIds: Set<String>) {
        if (videoIds.isEmpty()) return
        synchronized(lock) {
            val next = _overrides.value.toMutableMap()
            var changed = false
            for (id in videoIds) {
                if (id.isBlank()) continue
                val blockedByUser = id in explicitUnlikedIds ||
                    (hasActiveUserMutationLocked(id) && recentUserMutations[id]?.status != LikeStatus.LIKE)
                if (blockedByUser) continue
                if (next[id] == null) {
                    next[id] = LikeStatus.LIKE
                    changed = true
                }
            }
            if (changed) _overrides.value = next
        }
    }

    fun seedLikedKeys(keys: Set<String>) {
        if (keys.isEmpty()) return
        synchronized(lock) {
            val filtered = keys.filterNot { it.isBlank() || it in explicitUnlikedKeys }
            if (filtered.isEmpty()) return
            _likedTrackKeys.update { current ->
                if (filtered.all { it in current }) current else current + filtered
            }
        }
    }

    fun seedLikedSongs(songs: Collection<Song>) {
        if (songs.isEmpty()) return
        val ids = HashSet<String>(songs.size)
        val keys = HashSet<String>(songs.size)
        for (song in songs) {
            if (song.videoId.isNotBlank()) ids += song.videoId
            val key = normalizeLikeKey(song.title, song.artist)
            if (key.isNotEmpty()) keys += key
        }
        seedLiked(ids)
        seedLikedKeys(keys)
    }

    fun isRecentlyLiked(videoId: String): Boolean {
        val m = recentUserMutations[videoId] ?: return false
        return m.status == LikeStatus.LIKE && clockMs() - m.atMs < RECENT_MUTATION_GRACE_MS
    }

    fun isRecentlyUnliked(videoId: String): Boolean {
        val m = recentUserMutations[videoId] ?: return false
        return m.status != LikeStatus.LIKE && clockMs() - m.atMs < RECENT_MUTATION_GRACE_MS
    }

    fun isExplicitlyUnliked(videoId: String, title: String, artist: String): Boolean {
        if (videoId.isNotBlank() && videoId in explicitUnlikedIds) return true
        val key = if (title.isNotBlank()) normalizeLikeKey(title, artist) else ""
        return key.isNotEmpty() && key in explicitUnlikedKeys
    }

    /**
     * Resolves a track's effective rating across explicit overrides, official
     * liked playlists, audio/video counterparts, and normalized title/artist keys.
     */
    fun resolveStatus(
        videoId: String,
        title: String,
        artist: String,
        counterpartVideoIds: Collection<String> = emptyList(),
        extraStatuses: Map<String, LikeStatus> = emptyMap(),
        extraLikedKeys: Set<String> = emptySet(),
    ): LikeStatus {
        val currentOverrides = _overrides.value
        val key = if (title.isNotBlank()) normalizeLikeKey(title, artist) else ""

        if (videoId.isNotBlank()) {
            when (val direct = currentOverrides[videoId]) {
                LikeStatus.LIKE, LikeStatus.DISLIKE -> return direct
                LikeStatus.INDIFFERENT -> if (videoId in explicitUnlikedIds || isRecentlyUnliked(videoId)) {
                    return LikeStatus.INDIFFERENT
                }
                null -> if (videoId in explicitUnlikedIds) return LikeStatus.INDIFFERENT
            }
            when (val extra = extraStatuses[videoId]) {
                LikeStatus.LIKE, LikeStatus.DISLIKE -> return extra
                LikeStatus.INDIFFERENT, null -> Unit
            }
        }

        for (cid in counterpartVideoIds) {
            if (cid.isBlank() || cid in explicitUnlikedIds) continue
            val cStatus = currentOverrides[cid] ?: extraStatuses[cid]
            if (cStatus == LikeStatus.LIKE) return LikeStatus.LIKE
        }

        if (key.isNotEmpty() && key !in explicitUnlikedKeys) {
            if (key in _likedTrackKeys.value || key in extraLikedKeys) {
                return LikeStatus.LIKE
            }
        }
        return LikeStatus.INDIFFERENT
    }

    /**
     * Reconciles session state with a complete fetch of the official YouTube Music
     * "Liked Music" (`VLLM`) playlist:
     * - Preserves in-flight mutations ([protectedIds]) and recent user actions within the grace window.
     * - Drops stale `LIKE` overrides no longer present in [officialIds] (remote unlike).
     * - Drops un-protected `INDIFFERENT` overrides so passive statuses never shadow liked keys.
     * - Ensures every non-protected track in [officialIds] is marked `LIKE`.
     */
    fun reconcileWithOfficialLiked(
        officialIds: Set<String>,
        protectedIds: Set<String> = emptySet(),
    ) {
        val now = clockMs()
        synchronized(lock) {
            val current = _overrides.value
            val next = HashMap<String, LikeStatus>(current.size + officialIds.size)
            val allProtected = HashSet<String>(protectedIds)
            for ((id, m) in recentUserMutations) {
                if (now - m.atMs < RECENT_MUTATION_GRACE_MS) {
                    allProtected += id
                } else {
                    recentUserMutations.remove(id)
                }
            }
            current.forEach { (id, status) ->
                when {
                    id in allProtected -> next[id] = status
                    status == LikeStatus.LIKE && id !in officialIds -> Unit
                    status == LikeStatus.INDIFFERENT -> {
                        explicitUnlikedIds.remove(id)
                    }
                    else -> next[id] = status
                }
            }
            officialIds.forEach { id ->
                if (id !in allProtected && id !in explicitUnlikedIds) {
                    next[id] = LikeStatus.LIKE
                }
            }
            if (next != current) _overrides.value = next
        }
    }

    fun clear() {
        synchronized(lock) {
            recentUserMutations.clear()
            explicitUnlikedIds.clear()
            explicitUnlikedKeys.clear()
            _overrides.value = emptyMap()
            _likedTrackKeys.value = emptySet()
            clockMs = System::currentTimeMillis
        }
    }

    private fun hasActiveUserMutationLocked(videoId: String): Boolean {
        val m = recentUserMutations[videoId] ?: return false
        return if (clockMs() - m.atMs < RECENT_MUTATION_GRACE_MS) {
            true
        } else {
            recentUserMutations.remove(videoId)
            false
        }
    }

    private val COMBINING_DIACRITICS = Regex("""\p{InCombiningDiacriticalMarks}+""")
    private val TOPIC_SUFFIX_REGEX = Regex("""\s*-\s*topic$""")
    private val ARTIST_SPLIT_REGEX = Regex("""\s*(?:,|&|·|•|/|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*""")
    private val NOISE_BRACKET_REGEX = Regex(
        """[\(\[]\s*(official|officiel|officielle|clip|video|vidéo|audio|lyrics|lyric video|paroles|visualizer|hd|4k|explicit|clean)[^\)\]]*[\)\]]""",
    )
    private val FEAT_BRACKET_REGEX = Regex("""[\(\[]\s*(feat\.?|ft\.?)[^\)\]]*[\)\]]""")
    private val INLINE_FEAT_REGEX = Regex("""\s+\b(?:feat\.?|ft\.?)\s+.*$""")
    private val WS_REGEX = Regex("""\s+""")
    private val ARTIST_TITLE_SEPS = listOf(" - ", ": ")
}
