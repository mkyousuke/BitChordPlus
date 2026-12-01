package com.music.bitchord.plus

import com.music.bitchord.BuildConfig
import com.music.bitchord.data.Http
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request

/**
 * Checks whether an upstream BitChord release/tag touches any file customized
 * by BitChord+ so the user can verify conflict safety before updating.
 */
object BitChordPlusUpdateVerifier {

    data class ConflictReport(
        val targetVersion: String,
        val totalUpstreamFiles: Int,
        val conflictingFiles: List<String>,
        val packageMismatchWarning: Boolean,
        val summaryMessage: String,
    ) {
        val isSafe: Boolean
            get() = conflictingFiles.isEmpty()
    }

    sealed interface CheckState {
        data object Idle : CheckState
        data object Checking : CheckState
        data class Done(val report: ConflictReport) : CheckState
        data class Failed(val error: String) : CheckState
    }

    /**
     * Exact upstream files customized by BitChord+. Any new BitChord+ feature
     * should live in `com.music.bitchord.plus.*` whenever possible to keep this
     * surface small and conflict-free.
     */
    val FORK_MODIFIED_FILES: Set<String> = setOf(
        "app/build.gradle.kts",
        "app/src/main/java/com/music/bitchord/BitChordApplication.kt",
        "app/src/main/java/com/music/bitchord/MainActivity.kt",
        "app/src/main/java/com/music/bitchord/data/AppUpdateChecker.kt",
        "app/src/main/java/com/music/bitchord/data/backup/DriveAuth.kt",
        "app/src/main/java/com/music/bitchord/data/canvas/AppleArtistArt.kt",
        "app/src/main/java/com/music/bitchord/data/canvas/CanvasRepository.kt",
        "app/src/main/java/com/music/bitchord/data/innertube/AndroidStreamHooks.kt",
        "app/src/main/java/com/music/bitchord/data/settings/AppSettings.kt",
        "app/src/main/java/com/music/bitchord/data/sources/SourceResolver.kt",
        "app/src/main/java/com/music/bitchord/data/stats/ListeningRecorder.kt",
        "app/src/main/java/com/music/bitchord/download/Downloads.kt",
        "app/src/main/java/com/music/bitchord/download/PlaylistSync.kt",
        "app/src/main/java/com/music/bitchord/playback/PlaybackService.kt",
        "app/src/main/java/com/music/bitchord/playback/Autoplay.kt",
        "app/src/main/java/com/music/bitchord/playback/MusicOnlyPlayback.kt",
        "app/src/main/java/com/music/bitchord/playback/PlayerConnection.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/playback/QueueBuilder.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/SongInfoRepository.kt",
        "app/src/main/java/com/music/bitchord/ui/AndroidAppUiHost.kt",
        "app/src/main/java/com/music/bitchord/ui/MainViewModel.kt",
        "app/src/main/java/com/music/bitchord/ui/components/BrowseActionsMenu.kt",
        "app/src/main/java/com/music/bitchord/ui/components/GlassNavBar.kt",
        "app/src/main/java/com/music/bitchord/ui/components/MiniPlayer.kt",
        "app/src/main/java/com/music/bitchord/ui/components/SongActionsMenu.kt",
        "app/src/main/java/com/music/bitchord/ui/components/SongInfoDialog.kt",
        "app/src/main/java/com/music/bitchord/ui/components/UpdateAvailableDialog.kt",
        "app/src/main/java/com/music/bitchord/ui/navigation/AppNavigator.kt",
        "app/src/main/java/com/music/bitchord/ui/player/AndroidPlayerHost.kt",
        "app/src/main/java/com/music/bitchord/ui/replay/ReplayModel.kt",
        "app/src/main/java/com/music/bitchord/ui/replay/ReplayScreen.kt",
        "app/src/main/java/com/music/bitchord/ui/screens/DetailScreen.kt",
        "app/src/main/java/com/music/bitchord/ui/screens/DriveBackupScreen.kt",
        "app/src/main/java/com/music/bitchord/ui/screens/SettingsSheet.kt",
        "shared/src/commonMain/kotlin/com/music/bitchord/data/model/Models.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/LikeState.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/YtMusicRepository.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/innertube/InnerTubeXResolver.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/innertube/Innertube.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/innertube/InnertubeParser.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/innertube/StreamResolver.kt",
        "shared/src/jvmSharedMain/kotlin/com/music/bitchord/data/settings/LibraryEnums.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/AppUi.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/components/Common.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/player/AudioOutputSheet.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/player/PlayerControls.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/player/PlayerHost.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/player/PlayerQueue.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/screens/ExploreScreen.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/screens/HomeScreen.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/screens/LibraryScreen.kt",
        "sharedUi/src/jvmSharedMain/kotlin/com/music/bitchord/ui/screens/SearchScreen.kt",
        "wearos/build.gradle.kts",
    )

    private val json = Json { ignoreUnknownKeys = true }

    suspend fun verifyConflicts(targetVersion: String): Result<ConflictReport> = withContext(Dispatchers.IO) {
        runCatching {
            val baseSha = BuildConfig.UPSTREAM_COMMIT_SHA.trim().ifEmpty { "HEAD" }
            val repo = com.music.bitchord.data.settings.AppSettings.bitchordPlusUpdateRepo.value
                .ifBlank { BuildConfig.UPSTREAM_REPO }
                .trim()
                .trim('/')

            val cleanVer = targetVersion.trim().removePrefix("v")
            val candidates = listOf("v$cleanVer", cleanVer, "main")
            var comparePayload: JsonObject? = null
            var lastHttpError = ""

            for (head in candidates) {
                val url = "https://api.github.com/repos/$repo/compare/$baseSha...$head"
                val req = Request.Builder()
                    .url(url)
                    .header("Accept", "application/vnd.github+json")
                    .build()
                Http.client.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val text = resp.body?.string().orEmpty()
                        comparePayload = json.parseToJsonElement(text) as? JsonObject
                    } else {
                        lastHttpError = "HTTP ${resp.code}"
                    }
                }
                if (comparePayload != null) break
            }

            val obj = comparePayload ?: error("Comparaison impossible ($lastHttpError)")
            val upstreamFiles = obj["files"]?.jsonArray
                ?.mapNotNull { (it as? JsonObject)?.get("filename")?.jsonPrimitive?.contentOrNull }
                .orEmpty()

            val conflicts = upstreamFiles.filter { it in FORK_MODIFIED_FILES }.sorted()
            val packageMismatch = repo.equals(BuildConfig.UPSTREAM_REPO, ignoreCase = true)

            val msg = buildString {
                if (conflicts.isEmpty()) {
                    append("Aucun conflit détecté (${upstreamFiles.size} fichiers modifiés en amont).")
                } else {
                    append("${conflicts.size} conflit(s) potentiel(s) sur ${upstreamFiles.size} fichiers modifiés.")
                }
                if (packageMismatch) {
                    append("\nAttention : l’APK officiel utilise l’ID com.music.bitchord (ce fork utilise ${BuildConfig.APPLICATION_ID}) et s’installerait séparément sans remplacer BitChord+.")
                }
            }

            ConflictReport(
                targetVersion = cleanVer,
                totalUpstreamFiles = upstreamFiles.size,
                conflictingFiles = conflicts,
                packageMismatchWarning = packageMismatch,
                summaryMessage = msg,
            )
        }
    }
}
