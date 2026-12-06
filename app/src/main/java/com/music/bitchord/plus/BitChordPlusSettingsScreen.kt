package com.music.bitchord.plus

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.music.bitchord.BuildConfig
import com.music.bitchord.R
import com.music.bitchord.data.AppUpdateChecker
import com.music.bitchord.data.backup.FirebaseReplayBackup
import com.music.bitchord.data.connect.PlaybackTarget
import com.music.bitchord.data.connect.YtmConnectClient
import com.music.bitchord.data.connect.YtmPcDevice
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.download.Downloads
import com.music.bitchord.ui.icons.SfIcons
import com.music.bitchord.ui.screens.SearchableSettingsGroup
import com.music.bitchord.ui.screens.SettingsRow
import com.music.bitchord.ui.screens.SettingsSearch
import com.music.bitchord.ui.screens.SettingsSubRow
import com.music.bitchord.ui.components.IosSwitch
import kotlinx.coroutines.launch
import kotlin.system.exitProcess

/**
 * Categorized settings hub for every enhancement added by BitChord+,
 * isolated in its own package to keep upstream merges conflict-free.
 */
@Composable
internal fun BitChordPlusSettingsContent(
    search: SettingsSearch,
    isDedicatedPage: Boolean,
    onYtmConnect: () -> Unit,
    onDriveBackup: () -> Unit,
    onPickStatsSource: () -> Unit,
    onConfirmDeleteAllDownloads: () -> Unit,
    deletingAllDownloads: Boolean,
    onShowUpdateDialog: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val plusDisabled by AppSettings.bitchordPlusDisabled.collectAsStateWithLifecycle()
    val plusActive = !plusDisabled

    val connectState by YtmConnectClient.state.collectAsStateWithLifecycle()
    val connectEnabled by AppSettings.ytmConnectEnabled.collectAsStateWithLifecycle()
    val connectAutoConnect by AppSettings.ytmConnectAutoConnect.collectAsStateWithLifecycle()
    val connectRoom by AppSettings.ytmConnectRoomCode.collectAsStateWithLifecycle()
    val connectUrl by AppSettings.ytmConnectFirebaseUrl.collectAsStateWithLifecycle()
    val connectUnified by AppSettings.ytmConnectUnifiedSession.collectAsStateWithLifecycle()
    val includePlayQrUrl by AppSettings.includeFirebaseUrlInPlayQr.collectAsStateWithLifecycle()
    val backupId by AppSettings.firebaseBackupId.collectAsStateWithLifecycle()

    val showStreams by AppSettings.showStreamsAndListeners.collectAsStateWithLifecycle()
    val statsSource by AppSettings.statsSource.collectAsStateWithLifecycle()
    val replayDefaultWeekly by AppSettings.replayDefaultWeekly.collectAsStateWithLifecycle()
    val showPreciseDates by AppSettings.showPreciseReleaseDates.collectAsStateWithLifecycle()

    val hideTechnical by AppSettings.hideTechnicalDetails.collectAsStateWithLifecycle()
    val disableOverscroll by AppSettings.disableInfiniteOverscroll.collectAsStateWithLifecycle()
    val replayShowHours by AppSettings.replayShowHours.collectAsStateWithLifecycle()
    val countdownTimezone by AppSettings.releaseCountdownTimezone.collectAsStateWithLifecycle()
    val mixNouveautes by AppSettings.showNewReleaseMixInExplore.collectAsStateWithLifecycle()
    val followedSort by AppSettings.enableFollowedArtistsSort.collectAsStateWithLifecycle()
    val detailBlurMode by AppSettings.detailTopBarBlurMode.collectAsStateWithLifecycle()
    val startupTab by AppSettings.startupTab.collectAsStateWithLifecycle()

    val offlineMode by AppSettings.offlineMode.collectAsStateWithLifecycle()
    val autoOfflineMode by AppSettings.autoOfflineMode.collectAsStateWithLifecycle()
    val preferDownloadedOnline by AppSettings.preferDownloadedPlaylistsOnline.collectAsStateWithLifecycle()
    val isNetworkConnected by AppSettings.isNetworkConnected.collectAsStateWithLifecycle()
    val downloadCanvas by AppSettings.downloadSpotifyCanvas.collectAsStateWithLifecycle()
    val disableSpotifyCanvas by AppSettings.disableSpotifyCanvas.collectAsStateWithLifecycle()
    val prioritizeCanvas by AppSettings.prioritizeSpotifyCanvas.collectAsStateWithLifecycle()
    val canvasAutoHide by AppSettings.spotifyCanvasAutoHide.collectAsStateWithLifecycle()
    val strictCanvasVerification by AppSettings.strictCanvasVerification.collectAsStateWithLifecycle()
    val savedDownloads by Downloads.saved.collectAsStateWithLifecycle()
    val activeDownloads by Downloads.active.collectAsStateWithLifecycle()
    val librarySyncState by FirebaseLibrarySync.state.collectAsStateWithLifecycle()

    val availableUpdate by AppUpdateChecker.available.collectAsStateWithLifecycle()
    val upstreamUpdate by AppUpdateChecker.upstreamAvailable.collectAsStateWithLifecycle()
    var checkingUpdates by remember { mutableStateOf(false) }
    var conflictCheckSummary by remember { mutableStateOf<String?>(null) }
    var pendingMasterDisable by remember { mutableStateOf<Boolean?>(null) }
    var showConnectConfigDialog by remember { mutableStateOf(false) }
    var draftConnectRoom by remember(connectRoom) { mutableStateOf(connectRoom) }
    var draftConnectUrl by remember(connectUrl) { mutableStateOf(connectUrl) }
    val firebaseAuthState by FirebaseAuthManager.state.collectAsStateWithLifecycle()
    var showFirebaseAuthDialog by remember { mutableStateOf(false) }
    var draftFbUrl by remember(connectUrl) { mutableStateOf(connectUrl) }
    var draftFbApiKey by remember(firebaseAuthState.apiKey) { mutableStateOf(firebaseAuthState.apiKey) }
    var draftFbEmail by remember(firebaseAuthState.email) { mutableStateOf(firebaseAuthState.email) }
    var draftFbPassword by remember { mutableStateOf("") }
    var fbAuthBusy by remember { mutableStateOf(false) }
    var fbAuthError by remember { mutableStateOf<String?>(null) }
    var deviceToDelete by remember { mutableStateOf<YtmPcDevice?>(null) }
    var showStartupTabPicker by remember { mutableStateOf(false) }
    var showDetailBlurPicker by remember { mutableStateOf(false) }
    var showTimezonePicker by remember { mutableStateOf(false) }
    var repairingCaches by remember { mutableStateOf(false) }
    var lastCrashReport by remember { mutableStateOf(CrashRepair.readLastCrash(context)) }
    var showCrashDialog by remember { mutableStateOf(false) }
    val clipboard = LocalClipboardManager.current

    val version = remember(context) {
        runCatching {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName
        }.getOrNull() ?: BuildConfig.VERSION_NAME
    }

    val startupTabLabel = when (startupTab.coerceIn(0, 4)) {
        1 -> stringResource(R.string.explore)
        2 -> stringResource(R.string.radio)
        3 -> stringResource(R.string.library)
        4 -> stringResource(R.string.search)
        else -> stringResource(R.string.home)
    }

    val detailBlurLabel = when (detailBlurMode) {
        AppSettings.DETAIL_BLUR_OFF -> "Désactivé"
        AppSettings.DETAIL_BLUR_ALWAYS -> "Toujours actif"
        else -> "Après la pochette (défaut)"
    }

    // 1. Activation globale --------------------------------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Activation globale",
        footer = "Désactiver BitChord+ remet l’application dans son comportement d’origine (Connect, statistiques externes et personnalisations UI coupés).",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val masterTitle = "Désactiver tout BitChord+"
        row(masterTitle, "bitchord+", "désactiver", "origine", "redémarrage") {
            SettingsRow(
                icon = SfIcons.AutoAwesome,
                title = masterTitle,
                subtitle = if (plusDisabled) {
                    "BitChord+ désactivé · Redémarrage requis pour réactiver"
                } else {
                    "Toutes les améliorations BitChord+ sont actives (redémarrage requis)"
                },
                trailing = {
                    IosSwitch(
                        checked = plusDisabled,
                        onCheckedChange = { next -> pendingMasterDisable = next },
                    )
                },
                onClick = { pendingMasterDisable = !plusDisabled },
            )
        }
    }

    // 2. Connect & Cloud -----------------------------------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Connect & Cloud",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val ytmConnectTitle = stringResource(R.string.ytm_connect_title)
        row(ytmConnectTitle, "connect", "pc", "mac", "firebase", "remote", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Cloud,
                title = ytmConnectTitle,
                enabled = plusActive,
                subtitle = when {
                    !plusActive -> "Désactivé (BitChord+ coupé)"
                    !connectEnabled -> "Connect désactivé (rien ne se synchronise)"
                    connectState.target == PlaybackTarget.PC -> "Sortie audio active : ${connectState.pcName}"
                    connectState.pcOnline -> "${connectState.pcName} en ligne · Sortie : Ce téléphone"
                    else -> "Salle $connectRoom · En attente du PC/Mac"
                },
                trailing = {
                    IosSwitch(
                        checked = connectEnabled && plusActive,
                        enabled = plusActive,
                        onCheckedChange = { next ->
                            AppSettings.setYtmConnectEnabled(next)
                            YtmConnectClient.syncFromSettingsAndConnect()
                        },
                    )
                },
                onClick = onYtmConnect,
            )
        }
        val autoConnectTitle = "Connexion automatique au démarrage"
        row(autoConnectTitle, "connect", "auto", "démarrage", "appareil", "bitchord+") {
            SettingsSubRow(
                title = autoConnectTitle,
                checked = connectAutoConnect && plusActive,
                enabled = plusActive && connectEnabled,
                onCheckedChange = { next ->
                    AppSettings.setYtmConnectAutoConnect(next)
                    YtmConnectClient.onAutoConnectChanged()
                },
                subtitle = "Connecte automatiquement le téléphone dès qu’un appareil BitChord est en ligne",
            )
        }
        val unifiedTitle = "Session unifiée (façon Spotify Connect)"
        row(unifiedTitle, "connect", "unifié", "spotify", "session", "audio", "bitchord+") {
            SettingsSubRow(
                title = unifiedTitle,
                checked = connectUnified && plusActive,
                enabled = plusActive && connectEnabled,
                onCheckedChange = { next ->
                    AppSettings.setYtmConnectUnifiedSession(next)
                    YtmConnectClient.onUnifiedSessionChanged()
                },
                subtitle = "Un seul flux audio à la fois : lancez sur mobile ou PC/Mac, l’autre se synchronise sans double son",
            )
        }
        val playQrUrlTitle = "Inclure l’URL Firebase dans le QR BitChord+ Play"
        row(playQrUrlTitle, "play", "qr", "firebase", "url", "shareplay", "bitchord+") {
            SettingsSubRow(
                title = playQrUrlTitle,
                checked = includePlayQrUrl && plusActive,
                enabled = plusActive,
                onCheckedChange = { next ->
                    AppSettings.setIncludeFirebaseUrlInPlayQr(next)
                    com.music.bitchord.plus.BitChordPlayManager.refreshShareUrl()
                },
                subtitle = "Chiffre l’URL Firebase avec le code à 8 caractères : le lien ne la révèle qu’une fois le bon code saisi",
            )
        }
        val roomConfigTitle = "Salle et serveur Connect"
        row(roomConfigTitle, "connect", "salle", "room", "firebase", "url", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Key,
                title = roomConfigTitle,
                enabled = plusActive,
                subtitle = "Salle $connectRoom · Appuyer pour modifier ou reconnecter",
                onClick = {
                    draftConnectRoom = connectRoom
                    draftConnectUrl = connectUrl
                    showConnectConfigDialog = true
                },
            )
        }
        val firebaseAuthTitle = "Authentification Firebase (sécurité RTDB)"
        row(firebaseAuthTitle, "firebase", "auth", "connexion", "securite", "compte", "token", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Key,
                title = firebaseAuthTitle,
                enabled = plusActive,
                subtitle = if (firebaseAuthState.signedIn) {
                    "Connecté : ${firebaseAuthState.email.ifBlank { "Compte Firebase" }} · Connect et Replay protégés"
                } else {
                    "Non connecté · Requis si vos règles Firebase RTDB exigent auth != null"
                },
                onClick = {
                    draftFbUrl = connectUrl
                    draftFbApiKey = firebaseAuthState.apiKey
                    draftFbEmail = firebaseAuthState.email
                    draftFbPassword = ""
                    fbAuthError = null
                    showFirebaseAuthDialog = true
                },
            )
        }
        val libSyncTitle = "Synchronisation Bibliothèque temps réel"
        row(libSyncTitle, "sync", "bibliothèque", "firebase", "dossiers", "récents", "temps réel", "bitchord+") {
            val formattedTime = remember(librarySyncState.lastSyncAt) {
                if (librarySyncState.lastSyncAt > 0L) {
                    android.text.format.DateFormat.format("HH:mm:ss", librarySyncState.lastSyncAt).toString()
                } else {
                    ""
                }
            }
            SettingsRow(
                icon = if (librarySyncState.connected) SfIcons.CloudDone else SfIcons.Cloud,
                title = libSyncTitle,
                enabled = plusActive,
                subtitle = buildString {
                    append(
                        when {
                            librarySyncState.connected -> "Connecté · Sync temps réel PC ↔ Mobile"
                            connectEnabled -> "Synchronisation prête (dossiers & écoutes récentes)"
                            else -> "Activez BitChord+ Connect pour synchroniser"
                        },
                    )
                    if (formattedTime.isNotEmpty()) append(" · $formattedTime")
                    librarySyncState.lastError?.takeIf { it.isNotBlank() }?.let { err ->
                        append(" · $err")
                    }
                },
                onClick = {
                    FirebaseLibrarySync.syncNowAsync()
                    Toast.makeText(context, "Synchronisation lancée", Toast.LENGTH_SHORT).show()
                },
            )
        }
        connectState.devices.forEach { device ->
            val deviceRowTitle = "Session · ${device.name}"
            row(deviceRowTitle, "connect", "session", "appareil", "supprimer", device.name, "bitchord+") {
                SettingsRow(
                    icon = SfIcons.Phone,
                    title = deviceRowTitle,
                    enabled = plusActive,
                    subtitle = buildString {
                        append(if (device.online) "En ligne" else "Hors ligne")
                        if (connectState.target == PlaybackTarget.PC && connectState.selectedPcId == device.id) {
                            append(" · Sortie active")
                        }
                        append(" · Toucher pour supprimer")
                    },
                    onClick = { deviceToDelete = device },
                )
            }
        }
        val resolvedBackupId = remember(backupId, firebaseAuthState.email) {
            FirebaseReplayBackup.effectiveBackupId()
        }
        val backupTitle = stringResource(R.string.drive_backup_title)
        row(backupTitle, "backup", "cloud", "drive", "firebase", "replay", "sauvegarde", "bitchord+", divided = true) {
            SettingsRow(
                icon = SfIcons.CloudUpload,
                title = "Sauvegarde Replay (Firebase & Drive)",
                subtitle = "Sauvegarde cloud BitChord+ (espace $resolvedBackupId) et export Google Drive",
                enabled = plusActive,
                onClick = onDriveBackup,
            )
        }
    }

    // 3. Statistiques & Métadonnées -----------------------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Statistiques & Métadonnées",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val showStatsTitle = "Afficher les streams et auditeurs mensuels"
        row(showStatsTitle, "streams", "écoutes", "auditeurs", "spotify", "youtube", "bitchord+") {
            SettingsRow(
                icon = SfIcons.BarChart,
                title = showStatsTitle,
                enabled = plusActive,
                subtitle = "Affiche les écoutes sur les titres/top titres et les auditeurs mensuels sur les profils",
                trailing = {
                    IosSwitch(
                        checked = showStreams && plusActive,
                        enabled = plusActive,
                        onCheckedChange = AppSettings::setShowStreamsAndListeners,
                    )
                },
                onClick = { AppSettings.setShowStreamsAndListeners(!showStreams) },
            )
        }
        val statsSourceTitle = "Source des streams et auditeurs"
        row(statsSourceTitle, "streams", "spotify", "youtube", "auditeurs", "bitchord+") {
            SettingsRow(
                icon = SfIcons.BarChart,
                title = statsSourceTitle,
                enabled = plusActive && showStreams,
                subtitle = "${statsSource.label} · Toucher pour changer (redémarrage requis)",
                onClick = onPickStatsSource,
            )
        }
        val replayWeeklyTitle = "Replay hebdomadaire par défaut"
        row(replayWeeklyTitle, "replay", "hebdo", "semaine", "statistiques", "bitchord+") {
            SettingsSubRow(
                title = replayWeeklyTitle,
                checked = replayDefaultWeekly && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setReplayDefaultWeekly,
                subtitle = "Affiche les stats de la semaine sur la carte Bibliothèque et à l’ouverture de Replay",
            )
        }
        val releaseDateTitle = "Dates de sortie précises en bas des albums"
        row(releaseDateTitle, "date", "sortie", "album", "single", "apple", "spotify", "bitchord+") {
            SettingsSubRow(
                title = releaseDateTitle,
                checked = showPreciseDates && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setShowPreciseReleaseDates,
                subtitle = "Récupération rapide (Apple Music + repli Spotify) affichée uniquement en bas de page",
            )
        }
        val timezoneTitle = "Fuseau horaire du décompte des sorties"
        val resolvedZone = AppSettings.resolvedReleaseCountdownZoneId(countdownTimezone)
        val zoneOffsetLabel = remember(countdownTimezone) {
            val offset = resolvedZone.rules.getOffset(java.time.Instant.now()).id
            val utcLabel = if (offset == "Z") "UTC+00:00" else "UTC$offset"
            if (countdownTimezone == AppSettings.TIMEZONE_SYSTEM) {
                "Automatique (${resolvedZone.id} · $utcLabel)"
            } else {
                "$countdownTimezone ($utcLabel)"
            }
        }
        row(timezoneTitle, "fuseau", "horaire", "timezone", "heure", "décompte", "album", "utc", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Clock,
                title = timezoneTitle,
                enabled = plusActive,
                subtitle = zoneOffsetLabel,
                onClick = { showTimezonePicker = true },
            )
        }
    }

    // 4. Interface & Navigation ---------------------------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Interface & Navigation",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val startupTabTitle = "Page au démarrage"
        row(startupTabTitle, "démarrage", "onglet", "accueil", "explorer", "bibliothèque", "recherche", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Apps,
                title = startupTabTitle,
                enabled = plusActive,
                subtitle = "$startupTabLabel · Toucher pour choisir l’onglet ouvert au lancement",
                onClick = { showStartupTabPicker = true },
            )
        }
        val detailBlurTitle = "Flou en haut des albums et playlists"
        row(detailBlurTitle, "flou", "blur", "album", "playlist", "cover", "pochette", "bitchord+") {
            SettingsRow(
                icon = SfIcons.BlurOn,
                title = detailBlurTitle,
                enabled = plusActive,
                subtitle = "$detailBlurLabel · Contrôle quand le flou supérieur apparaît au scroll",
                onClick = { showDetailBlurPicker = true },
            )
        }
        val replayHoursTitle = "Afficher le temps d’écoute Replay en heures"
        row(replayHoursTitle, "replay", "heures", "minutes", "temps", "bitchord+") {
            SettingsSubRow(
                title = replayHoursTitle,
                checked = replayShowHours && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setReplayShowHours,
                subtitle = "Affiche le temps total et les durées Replay en heures au lieu des minutes",
            )
        }
        val hideTechTitle = "Masquer les détails techniques"
        row(hideTechTitle, "technique", "journal", "log", "opus", "codec", "bitrate", "nerd", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Miscellaneous,
                title = hideTechTitle,
                enabled = plusActive,
                subtitle = "Cache le journal de lecture, les badges techniques (Opus, bitrate, codecs) et les stats techniques",
                trailing = {
                    IosSwitch(
                        checked = hideTechnical && plusActive,
                        enabled = plusActive,
                        onCheckedChange = AppSettings::setHideTechnicalDetails,
                    )
                },
                onClick = { AppSettings.setHideTechnicalDetails(!hideTechnical) },
            )
        }
        val noBounceTitle = "Désactiver le rebond infini (haut et bas)"
        row(noBounceTitle, "rebond", "swipe", "overscroll", "pochette", "haut", "bas", "bitchord+") {
            SettingsSubRow(
                title = noBounceTitle,
                checked = disableOverscroll && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setDisableInfiniteOverscroll,
                subtitle = "Empêche d’étirer indéfiniment les pochettes en haut et les listes tout en bas",
            )
        }
        val mixTitle = "Mix Nouveautés en tête d’Explorer"
        row(mixTitle, "mix", "nouveautes", "explorer", "bitchord+") {
            SettingsSubRow(
                title = mixTitle,
                checked = mixNouveautes && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setShowNewReleaseMixInExplore,
                subtitle = "Ajoute le Mix Nouveautés au tout début de « Nouveaux albums et singles »",
            )
        }
        val followedSortTitle = "Tri par artistes suivis dans Nouveautés"
        row(followedSortTitle, "tri", "artistes suivis", "nouveautes", "bitchord+") {
            SettingsSubRow(
                title = followedSortTitle,
                checked = followedSort && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setEnableFollowedArtistsSort,
                subtitle = "Ajoute l’option « Artistes suivis » dans le menu de tri de la page Nouveautés",
            )
        }
    }

    // 5. Hors-ligne & Téléchargements ---------------------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Hors-ligne & Téléchargements",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val offlineModeTitle = "Mode hors ligne"
        row(offlineModeTitle, "offline", "hors ligne", "network", "en ligne", "connexion", "bitchord+") {
            SettingsRow(
                icon = if (offlineMode) SfIcons.Downloaded else SfIcons.Wifi,
                title = offlineModeTitle,
                enabled = plusActive,
                subtitle = when {
                    offlineMode && isNetworkConnected ->
                        "Actif (connexion disponible) · Toucher pour repasser en ligne"
                    offlineMode ->
                        "Actif (aucune connexion Internet détectée)"
                    !isNetworkConnected ->
                        "Hors ligne détecté · Toucher pour activer le mode hors ligne"
                    else ->
                        "En ligne · Affiche uniquement la musique téléchargée une fois activé"
                },
                trailing = {
                    IosSwitch(
                        checked = offlineMode && plusActive,
                        enabled = plusActive,
                        onCheckedChange = AppSettings::setOfflineMode,
                    )
                },
                onClick = { AppSettings.setOfflineMode(!offlineMode) },
            )
        }
        val autoOfflineTitle = "Reconnaissance hors ligne automatique"
        row(autoOfflineTitle, "offline", "hors ligne", "auto", "reconnaissance", "bitchord+") {
            SettingsSubRow(
                title = autoOfflineTitle,
                checked = autoOfflineMode && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setAutoOfflineMode,
                subtitle = "Bascule automatiquement l’application en mode hors ligne en cas de coupure réseau",
            )
        }
        val preferDownloadedTitle = "Préférer la copie téléchargée même en ligne"
        row(preferDownloadedTitle, "playlist", "telechargee", "en ligne", "offline", "bitchord+") {
            SettingsSubRow(
                title = preferDownloadedTitle,
                checked = preferDownloadedOnline && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setPreferDownloadedPlaylistsOnline,
                subtitle = "Désactivé par défaut : ouvre la playlist en ligne quand Internet est actif",
            )
        }
        val downloadCanvasTitle = "Télécharger les Spotify Canvas"
        row(downloadCanvasTitle, "spotify", "canvas", "video", "offline", "mp4", "bitchord+") {
            SettingsSubRow(
                title = downloadCanvasTitle,
                checked = downloadCanvas && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setDownloadSpotifyCanvas,
                subtitle = "Enregistre les vidéos Spotify Canvas avec les titres téléchargés pour la lecture hors ligne",
            )
        }
        val prioritizeCanvasTitle = "Prioriser Spotify Canvas"
        row(prioritizeCanvasTitle, "spotify", "canvas", "apple", "bitchord+") {
            SettingsSubRow(
                title = prioritizeCanvasTitle,
                checked = prioritizeCanvas && !disableSpotifyCanvas && plusActive,
                enabled = plusActive && !disableSpotifyCanvas,
                onCheckedChange = AppSettings::setPrioritizeSpotifyCanvas,
                subtitle = if (disableSpotifyCanvas) {
                    "Désactivé car « Désactiver Spotify Canvas » est actif dans les paramètres BitChord"
                } else {
                    "Cherche d’abord un Spotify Canvas avant la pochette animée Apple Music"
                },
            )
        }
        val canvasAutoHideTitle = "Masquage auto des contrôles sur Canvas"
        row(canvasAutoHideTitle, "canvas", "lecteur", "bitchord+") {
            SettingsSubRow(
                title = canvasAutoHideTitle,
                checked = canvasAutoHide && !disableSpotifyCanvas && plusActive,
                enabled = plusActive && !disableSpotifyCanvas,
                onCheckedChange = AppSettings::setSpotifyCanvasAutoHide,
                subtitle = if (disableSpotifyCanvas) {
                    "Désactivé car « Désactiver Spotify Canvas » est actif dans les paramètres BitChord"
                } else {
                    "Replie les contrôles du bas une fois le Spotify Canvas chargé"
                },
            )
        }
        val strictCanvasTitle = "Vérification stricte des Canvas"
        row(strictCanvasTitle, "canvas", "verification", "strict", "titre", "artiste", "album", "bitchord+") {
            SettingsSubRow(
                title = strictCanvasTitle,
                checked = strictCanvasVerification && plusActive,
                enabled = plusActive,
                onCheckedChange = AppSettings::setStrictCanvasVerification,
                subtitle = "Double-vérifie le titre, l’artiste, l’album et les variantes avant d’associer un Canvas",
            )
        }
        val deleteAllDownloadsTitle = "Supprimer tous les téléchargements"
        val downloadedCount = savedDownloads.values.distinct().size
        row(deleteAllDownloadsTitle, "supprimer", "delete", "téléchargements", "downloads", "storage", "bitchord+") {
            SettingsRow(
                icon = SfIcons.DeleteSweep,
                title = deleteAllDownloadsTitle,
                subtitle = when {
                    deletingAllDownloads -> "Suppression en cours…"
                    downloadedCount > 0 -> "$downloadedCount titre(s) téléchargé(s)"
                    activeDownloads.isNotEmpty() -> "${activeDownloads.size} téléchargement(s) en cours"
                    else -> "Aucun titre téléchargé"
                },
                onClick = {
                    if (!deletingAllDownloads && (savedDownloads.isNotEmpty() || activeDownloads.isNotEmpty())) {
                        onConfirmDeleteAllDownloads()
                    }
                },
            )
        }
    }

    // 6. Mises à jour & Vérification des conflits ----------------------------
    SearchableSettingsGroup(
        search = search,
        header = "Mises à jour & Conflits",
        keepHeaderInPage = isDedicatedPage,
    ) {
        val updateCheckTitle = "Vérifier les mises à jour et les conflits"
        row(updateCheckTitle, "update", "mise a jour", "conflit", "pull", "github", "bitchord+") {
            SettingsRow(
                icon = SfIcons.Download,
                title = updateCheckTitle,
                subtitle = when {
                    checkingUpdates -> "Vérification des mises à jour et conflits…"
                    conflictCheckSummary != null -> conflictCheckSummary
                    availableUpdate != null -> "v${availableUpdate!!.version} disponible · Toucher pour vérifier les conflits et installer"
                    else -> "Version $version · Vérifie les nouveautés et l’absence de conflit avant mise à jour"
                },
                onClick = {
                    if (checkingUpdates) return@SettingsRow
                    checkingUpdates = true
                    scope.launch {
                        val res = AppUpdateChecker.checkNow(version)
                        val targetVer = when (res) {
                            is AppUpdateChecker.CheckResult.UpdateAvailable -> res.info.version
                            else -> version
                        }
                        val report = BitChordPlusUpdateVerifier.verifyConflicts(targetVer).getOrNull()
                        checkingUpdates = false
                        if (report != null) {
                            conflictCheckSummary = report.summaryMessage
                        }
                        when (res) {
                            is AppUpdateChecker.CheckResult.UpdateAvailable -> onShowUpdateDialog()
                            AppUpdateChecker.CheckResult.UpToDate -> {
                                Toast.makeText(
                                    context,
                                    report?.let { "À jour (v$version) · ${it.summaryMessage}" }
                                        ?: "L’application est à jour (v$version)",
                                    Toast.LENGTH_LONG,
                                ).show()
                            }
                            is AppUpdateChecker.CheckResult.Error -> {
                                Toast.makeText(
                                    context,
                                    "Erreur vérification : ${res.message}",
                                    Toast.LENGTH_SHORT,
                                ).show()
                            }
                        }
                    }
                },
            )
        }
        upstreamUpdate?.let { upstream ->
            val upTitle = "Nouvelle version officielle BitChord v${upstream.version}"
            row(upTitle, "upstream", "bitchord", "conflit", "beta", "bitchord+") {
                SettingsRow(
                    icon = SfIcons.Warning,
                    title = upTitle,
                    subtitle = "${upstream.conflictSummary} · BitChord+ conservé automatiquement",
                    onClick = {
                        runCatching {
                            context.startActivity(
                                Intent(Intent.ACTION_VIEW, android.net.Uri.parse(upstream.releaseUrl)),
                            )
                        }
                    },
                )
            }
        }
        val repairTitle = "Réparer l’application & vider les caches"
        row(repairTitle, "reparer", "cache", "crash", "canvas", "images", "bitchord+") {
            SettingsRow(
                icon = SfIcons.DeleteSweep,
                title = repairTitle,
                subtitle = if (repairingCaches) {
                    "Nettoyage des caches en cours…"
                } else {
                    "Vide le cache Canvas, images et WebView sans supprimer vos téléchargements ou stats"
                },
                enabled = !repairingCaches,
                onClick = {
                    if (repairingCaches) return@SettingsRow
                    repairingCaches = true
                    scope.launch {
                        CrashRepair.repairAndClearCaches(context)
                        repairingCaches = false
                        Toast.makeText(
                            context,
                            "Caches nettoyés avec succès (téléchargements et stats conservés)",
                            Toast.LENGTH_LONG,
                        ).show()
                    }
                },
            )
        }
        lastCrashReport?.let {
            val crashTitle = "Dernier rapport de crash détecté"
            row(crashTitle, "crash", "erreur", "log", "rapport", "bitchord+") {
                SettingsRow(
                    icon = SfIcons.Warning,
                    title = crashTitle,
                    subtitle = "Appuyer pour consulter, copier ou effacer le rapport",
                    onClick = { showCrashDialog = true },
                )
            }
        }
    }

    if (showCrashDialog && lastCrashReport != null) {
        AlertDialog(
            onDismissRequest = { showCrashDialog = false },
            title = { Text("Dernier rapport de crash") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    Text(
                        text = lastCrashReport.orEmpty(),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    clipboard.setText(AnnotatedString(lastCrashReport.orEmpty()))
                    Toast.makeText(context, "Rapport copié", Toast.LENGTH_SHORT).show()
                }) {
                    Text("Copier")
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    CrashRepair.clearLastCrash(context)
                    lastCrashReport = null
                    showCrashDialog = false
                }) {
                    Text("Effacer")
                }
            },
        )
    }

    pendingMasterDisable?.let { disableNext ->
        AlertDialog(
            onDismissRequest = { pendingMasterDisable = null },
            title = {
                Text(if (disableNext) "Désactiver tout BitChord+ ?" else "Réactiver BitChord+ ?")
            },
            text = {
                Text(
                    if (disableNext) {
                        "Toutes les fonctionnalités BitChord+ (Connect, stats externes, ajustements explorer/bibliothèque et lecteur) seront désactivées après redémarrage."
                    } else {
                        "Réactiver BitChord+ nécessite de redémarrer l’application."
                    },
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    pendingMasterDisable = null
                    AppSettings.setBitchordPlusDisabled(disableNext)
                    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
                    if (intent != null) {
                        intent.addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK or
                                Intent.FLAG_ACTIVITY_CLEAR_TASK,
                        )
                        context.startActivity(intent)
                    }
                    exitProcess(0)
                }) {
                    Text(
                        text = "Confirmer et redémarrer",
                        color = if (disableNext) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingMasterDisable = null }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (showFirebaseAuthDialog) {
        fun onFirebaseAuthSuccess(toastMessage: String) {
            val cleanUrl = draftFbUrl.trim().trimEnd('/')
            if (cleanUrl.startsWith("http", ignoreCase = true)) {
                AppSettings.setYtmConnectFirebaseUrl(cleanUrl)
            }
            AppSettings.setYtmConnectEnabled(true)
            FirebaseReplayBackup.effectiveBackupId()
            YtmConnectClient.reconnect()
            scope.launch { FirebaseReplayBackup.refreshMeta(context) }
            Toast.makeText(context, toastMessage, Toast.LENGTH_SHORT).show()
            showFirebaseAuthDialog = false
        }
        AlertDialog(
            onDismissRequest = { if (!fbAuthBusy) showFirebaseAuthDialog = false },
            title = { Text("Authentification Firebase") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = if (firebaseAuthState.signedIn) {
                            "Session active : ${firebaseAuthState.email.ifBlank { "Compte Firebase" }}"
                        } else {
                            "Renseignez l’URL de votre base Firebase RTDB, la Web API Key et votre compte Email/Mot de passe."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    OutlinedTextField(
                        value = draftFbUrl,
                        onValueChange = { draftFbUrl = it },
                        label = { Text("URL Firebase RTDB (https://...)") },
                        singleLine = true,
                        enabled = !fbAuthBusy,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = draftFbApiKey,
                        onValueChange = { draftFbApiKey = it },
                        label = { Text("Firebase Web API Key") },
                        singleLine = true,
                        enabled = !fbAuthBusy,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = draftFbEmail,
                        onValueChange = { draftFbEmail = it },
                        label = { Text("Email Firebase") },
                        singleLine = true,
                        enabled = !fbAuthBusy,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = draftFbPassword,
                        onValueChange = { draftFbPassword = it },
                        label = { Text("Mot de passe") },
                        singleLine = true,
                        enabled = !fbAuthBusy,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (!fbAuthError.isNullOrBlank()) {
                        Text(
                            text = fbAuthError!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
            },
            confirmButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(
                        enabled = !fbAuthBusy,
                        onClick = {
                            scope.launch {
                                fbAuthBusy = true
                                fbAuthError = null
                                val res = FirebaseAuthManager.signUp(draftFbApiKey, draftFbEmail, draftFbPassword)
                                fbAuthBusy = false
                                res.onSuccess {
                                    onFirebaseAuthSuccess("Compte Firebase créé et connecté")
                                }.onFailure { err ->
                                    fbAuthError = err.message ?: "Erreur lors de l'inscription"
                                }
                            }
                        },
                    ) {
                        Text("Créer")
                    }
                    TextButton(
                        enabled = !fbAuthBusy,
                        onClick = {
                            scope.launch {
                                fbAuthBusy = true
                                fbAuthError = null
                                val res = FirebaseAuthManager.signIn(draftFbApiKey, draftFbEmail, draftFbPassword)
                                fbAuthBusy = false
                                res.onSuccess {
                                    onFirebaseAuthSuccess("Connecté à Firebase")
                                }.onFailure { err ->
                                    fbAuthError = err.message ?: "Échec de connexion"
                                }
                            }
                        },
                    ) {
                        Text(if (fbAuthBusy) "..." else "Se connecter")
                    }
                }
            },
            dismissButton = {
                Row {
                    if (firebaseAuthState.signedIn) {
                        TextButton(
                            enabled = !fbAuthBusy,
                            onClick = {
                                FirebaseAuthManager.signOut()
                                YtmConnectClient.reconnect()
                                showFirebaseAuthDialog = false
                                Toast.makeText(context, "Déconnecté de Firebase", Toast.LENGTH_SHORT).show()
                            },
                        ) {
                            Text("Déconnexion", color = MaterialTheme.colorScheme.error)
                        }
                    }
                    TextButton(
                        enabled = !fbAuthBusy,
                        onClick = { showFirebaseAuthDialog = false },
                    ) {
                        Text(stringResource(R.string.cancel))
                    }
                }
            },
        )
    }

    if (showConnectConfigDialog) {
        AlertDialog(
            onDismissRequest = { showConnectConfigDialog = false },
            title = { Text("Salle & serveur Connect") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = draftConnectRoom,
                        onValueChange = { draftConnectRoom = it.uppercase() },
                        label = { Text("Code de liaison (Salle)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = draftConnectUrl,
                        onValueChange = { draftConnectUrl = it },
                        label = { Text("URL Firebase RTDB") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    AppSettings.setYtmConnectRoomCode(draftConnectRoom)
                    AppSettings.setYtmConnectFirebaseUrl(draftConnectUrl)
                    YtmConnectClient.reconnect()
                    showConnectConfigDialog = false
                }) {
                    Text("Enregistrer et reconnecter")
                }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = {
                        YtmConnectClient.reconnect()
                        showConnectConfigDialog = false
                    }) {
                        Text("Reconnecter")
                    }
                    TextButton(onClick = { showConnectConfigDialog = false }) {
                        Text(stringResource(R.string.cancel))
                    }
                }
            },
        )
    }

    deviceToDelete?.let { target ->
        AlertDialog(
            onDismissRequest = { deviceToDelete = null },
            title = { Text("Supprimer cette session Connect ?") },
            text = {
                Text("${target.name} sera retiré de la salle Connect. S’il est encore actif, il se réinscrira automatiquement.")
            },
            confirmButton = {
                TextButton(onClick = {
                    YtmConnectClient.removeDevice(target.id)
                    deviceToDelete = null
                }) {
                    Text("Supprimer", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { deviceToDelete = null }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (showStartupTabPicker) {
        val tabOptions = listOf(
            0 to stringResource(R.string.home),
            1 to stringResource(R.string.explore),
            2 to stringResource(R.string.radio),
            3 to stringResource(R.string.library),
            4 to stringResource(R.string.search),
        )
        AlertDialog(
            onDismissRequest = { showStartupTabPicker = false },
            title = { Text("Page au démarrage") },
            text = {
                Column {
                    tabOptions.forEach { (tabIdx, label) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    AppSettings.setStartupTab(tabIdx)
                                    showStartupTabPicker = false
                                }
                                .padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(
                                selected = startupTab == tabIdx,
                                onClick = {
                                    AppSettings.setStartupTab(tabIdx)
                                    showStartupTabPicker = false
                                },
                            )
                            Text(
                                text = label,
                                style = MaterialTheme.typography.bodyLarge,
                                modifier = Modifier.padding(start = 8.dp),
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showStartupTabPicker = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (showDetailBlurPicker) {
        val blurOptions = listOf(
            AppSettings.DETAIL_BLUR_AFTER_COVER to "Après la pochette (défaut)",
            AppSettings.DETAIL_BLUR_OFF to "Désactivé",
            AppSettings.DETAIL_BLUR_ALWAYS to "Toujours actif",
        )
        AlertDialog(
            onDismissRequest = { showDetailBlurPicker = false },
            title = { Text("Flou en haut des albums & playlists") },
            text = {
                Column {
                    blurOptions.forEach { (mode, label) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    AppSettings.setDetailTopBarBlurMode(mode)
                                    showDetailBlurPicker = false
                                }
                                .padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(
                                selected = detailBlurMode == mode,
                                onClick = {
                                    AppSettings.setDetailTopBarBlurMode(mode)
                                    showDetailBlurPicker = false
                                },
                            )
                            Text(
                                text = label,
                                style = MaterialTheme.typography.bodyLarge,
                                modifier = Modifier.padding(start = 8.dp),
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showDetailBlurPicker = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (showTimezonePicker) {
        var tzQuery by remember { mutableStateOf("") }
        val presets = remember {
            listOf(
                AppSettings.TIMEZONE_SYSTEM,
                "Europe/Paris",
                "UTC",
                "Europe/London",
                "America/New_York",
                "America/Los_Angeles",
                "Asia/Tokyo",
            )
        }
        val allZones = remember(presets) {
            val all = java.time.ZoneId.getAvailableZoneIds().sorted()
            presets + all.filterNot { it in presets }
        }
        val filteredZones = remember(tzQuery, allZones) {
            val q = tzQuery.trim().lowercase()
            if (q.isEmpty()) allZones
            else allZones.filter {
                val label = if (it == AppSettings.TIMEZONE_SYSTEM) "Automatique systeme appareil" else it
                label.lowercase().contains(q)
            }
        }
        AlertDialog(
            onDismissRequest = { showTimezonePicker = false },
            title = { Text("Fuseau horaire du décompte") },
            text = {
                Column(Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = tzQuery,
                        onValueChange = { tzQuery = it },
                        label = { Text("Rechercher (ex: Europe/Paris, UTC)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(10.dp))
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 300.dp),
                    ) {
                        items(filteredZones, key = { it }) { zoneId ->
                            val label = if (zoneId == AppSettings.TIMEZONE_SYSTEM) {
                                "Automatique (fuseau de l’appareil)"
                            } else {
                                val off = runCatching {
                                    java.time.ZoneId.of(zoneId).rules.getOffset(java.time.Instant.now()).id
                                }.getOrNull()
                                val utcStr = when {
                                    off == null -> ""
                                    off == "Z" -> " · UTC+00:00"
                                    else -> " · UTC$off"
                                }
                                "$zoneId$utcStr"
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        AppSettings.setReleaseCountdownTimezone(zoneId)
                                        UpcomingReleaseReminderManager.rescheduleAll(context)
                                        showTimezonePicker = false
                                    }
                                    .padding(vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                RadioButton(
                                    selected = countdownTimezone == zoneId,
                                    onClick = {
                                        AppSettings.setReleaseCountdownTimezone(zoneId)
                                        UpcomingReleaseReminderManager.rescheduleAll(context)
                                        showTimezonePicker = false
                                    },
                                )
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.bodyMedium,
                                    modifier = Modifier.padding(start = 8.dp),
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showTimezonePicker = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }
}
