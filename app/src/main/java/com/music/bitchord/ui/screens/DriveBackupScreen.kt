package com.music.bitchord.ui.screens

import android.content.Context
import android.content.Intent
import android.text.format.DateUtils
import android.text.format.Formatter
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.music.bitchord.R
import com.music.bitchord.data.backup.BackupFrequency
import com.music.bitchord.data.backup.FirebaseReplayBackup
import com.music.bitchord.data.backup.RemoteDevice
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.data.stats.Backup
import com.music.bitchord.data.stats.ListeningStats
import com.music.bitchord.ui.components.IosSwitch
import com.music.bitchord.ui.icons.SfIcons
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Settings row summarizing the active automatic Firebase Replay backup schedule.
 */
@Composable
internal fun DriveBackupSettingsRow(title: String, onClick: () -> Unit) {
    val freq by AppSettings.firebaseBackupFrequency.collectAsStateWithLifecycle()
    val plusDisabled by AppSettings.bitchordPlusDisabled.collectAsStateWithLifecycle()
    SettingsRow(
        icon = SfIcons.Cloud,
        title = title,
        subtitle = "Sauvegarde Firebase automatique (Spark gratuit) et export manuel Drive / JSON",
        value = if (plusDisabled || freq == BackupFrequency.OFF) {
            "Manuelle"
        } else {
            freq.label()
        },
        onClick = onClick,
    )
}

/**
 * Simplified BitChord+ Cloud (Firebase Spark-safe) + manual Google Drive / JSON Replay backup screen.
 */
@Composable
fun DriveBackupScreen(
    contentPadding: PaddingValues,
    onOpenDevices: () -> Unit,
    onConfirmDisconnect: () -> Unit,
    onConfirmRemove: (RemoteDevice) -> Unit,
    onRename: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val firebaseStatus by FirebaseReplayBackup.status.collectAsStateWithLifecycle()
    val firebaseMeta by FirebaseReplayBackup.remoteMeta.collectAsStateWithLifecycle()
    val firebaseUrl by AppSettings.ytmConnectFirebaseUrl.collectAsStateWithLifecycle()
    val backupId by AppSettings.firebaseBackupId.collectAsStateWithLifecycle()
    val resolvedBackupId = remember(backupId) { FirebaseReplayBackup.effectiveBackupId() }
    val frequency by AppSettings.firebaseBackupFrequency.collectAsStateWithLifecycle()
    val overCellular by AppSettings.firebaseBackupOverCellular.collectAsStateWithLifecycle()

    var confirmFirebaseRestore by remember { mutableStateOf(false) }
    var confirmJsonImport by remember { mutableStateOf(false) }
    var pendingImportMode by remember { mutableStateOf(Backup.ImportMode.MERGE) }
    var editFirebaseUrlDialog by remember { mutableStateOf(false) }
    var draftFirebaseUrl by remember(firebaseUrl) { mutableStateOf(firebaseUrl) }
    var editBackupIdDialog by remember { mutableStateOf(false) }
    var draftBackupId by remember(resolvedBackupId) { mutableStateOf(resolvedBackupId) }
    var manualStatus by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(resolvedBackupId, firebaseUrl) {
        FirebaseReplayBackup.refreshMeta(context)
    }

    val saveJsonPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json"),
    ) { target ->
        if (target == null) return@rememberLauncherForActivityResult
        scope.launch {
            manualStatus = Backup.exportTo(context, target).fold(
                onSuccess = { months ->
                    context.getString(R.string.export_succeeded, context.countOfMonths(months))
                },
                onFailure = { err ->
                    context.getString(R.string.export_failed, err.message ?: context.getString(R.string.unknown_error))
                },
            )
        }
    }

    val importJsonPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument(),
    ) { source ->
        if (source == null) return@rememberLauncherForActivityResult
        scope.launch {
            manualStatus = Backup.importFrom(context, source, pendingImportMode).fold(
                onSuccess = { summary ->
                    ListeningStats.peersChanged()
                    context.getString(R.string.import_succeeded, context.countOfMonths(summary.months), summary.from)
                },
                onFailure = { err ->
                    context.getString(R.string.import_failed, err.message ?: context.getString(R.string.unknown_error))
                },
            )
        }
    }

    fun shareBackupToDrive() {
        scope.launch {
            manualStatus = "Préparation du fichier JSON Replay…"
            val shareResult = runCatching {
                withContext(Dispatchers.IO) {
                    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
                    dir.listFiles()?.filter { it.name.startsWith("bitchord-backup-") }?.forEach { it.delete() }
                    val file = File(dir, Backup.suggestedName())
                    file.outputStream().use { Backup.writeTo(it, pretty = true) }
                    file
                }
            }
            shareResult.fold(
                onSuccess = { file ->
                    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/json"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_SUBJECT, file.name)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    context.startActivity(Intent.createChooser(sendIntent, "Enregistrer sur Google Drive ou partager"))
                    manualStatus = "Prêt à enregistrer (${file.name})"
                },
                onFailure = { err ->
                    manualStatus = "Échec préparation JSON : ${err.message ?: "Erreur"}"
                    Toast.makeText(context, manualStatus, Toast.LENGTH_SHORT).show()
                },
            )
        }
    }

    val fbBusy = firebaseStatus is FirebaseReplayBackup.Status.BackingUp ||
        firebaseStatus is FirebaseReplayBackup.Status.Restoring

    Column(
        modifier = modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(contentPadding),
    ) {
        SettingsPageTitle(stringResource(R.string.drive_backup_title))

        // ---- 1. Sauvegarde Google Drive / JSON (Manuelle) ------------------
        SettingsGroup(
            topSpacing = 0.dp,
            header = "Google Drive & Fichier JSON (Manuel)",
            footer = manualStatus
                ?: "Partagez le fichier JSON complet de vos stats Replay vers Google Drive → Enregistrer, ou importez une sauvegarde à tout moment.",
        ) {
            SettingsRow(
                icon = SfIcons.CloudUpload,
                title = "Synchroniser maintenant (Partager vers Drive)",
                subtitle = "Génère le JSON Replay complet et ouvre le menu de partage",
                onClick = ::shareBackupToDrive,
            )
            RowDivider()
            SettingsRow(
                icon = SfIcons.FileUpload,
                title = "Enregistrer le fichier JSON",
                subtitle = "Choisir directement Google Drive ou un dossier local",
                onClick = { saveJsonPicker.launch(Backup.suggestedName()) },
            )
            RowDivider()
            SettingsRow(
                icon = SfIcons.FileDownload,
                title = "Importer une sauvegarde JSON",
                subtitle = "Compatible sauvegardes BitChord+ Mobile & Bureau (fusion ou restauration)",
                onClick = { confirmJsonImport = true },
            )
        }

        // ---- 2. Sauvegarde Cloud BitChord+ (Firebase Spark gratuit) ---------
        val sizeSummary = firebaseMeta?.let { meta ->
            val shownSize = if (meta.compressedBytes > 0L) meta.compressedBytes else meta.sizeBytes
            if (shownSize > 0L) Formatter.formatShortFileSize(context, shownSize) else null
        }
        SettingsGroup(
            header = "Sauvegarde Cloud Firebase (Plan gratuit Spark)",
            footer = buildString {
                append("Compressée GZIP et dédupliquée par empreinte SHA-256 pour rester largement sous le quota gratuit Spark (1 Go / 10 Go/mois)")
                sizeSummary?.let { append(" · Dernier envoi : $it") }
                append(" · Espace $resolvedBackupId.")
            },
        ) {
            SettingsRow(
                icon = SfIcons.Cloud,
                title = "URL Firebase Realtime Database",
                subtitle = firebaseUrl.ifBlank { "Non configurée · Appuyer pour saisir l’URL Firebase" },
                onClick = {
                    draftFirebaseUrl = firebaseUrl
                    editFirebaseUrlDialog = true
                },
            )
            RowDivider()
            SettingsRow(
                icon = SfIcons.Key,
                title = "Identifiant de sauvegarde",
                subtitle = "Espace indépendant de Connect ($resolvedBackupId)",
                value = resolvedBackupId,
                onClick = {
                    draftBackupId = resolvedBackupId
                    editBackupIdDialog = true
                },
            )
            RowDivider()
            SettingsRow(
                icon = SfIcons.CloudDone,
                title = "Sauvegarder sur Firebase maintenant",
                subtitle = when (val s = firebaseStatus) {
                    FirebaseReplayBackup.Status.BackingUp -> "Envoi compressé vers Firebase…"
                    is FirebaseReplayBackup.Status.BackedUp -> if (s.unchanged) {
                        "Déjà à jour (aucun octet envoyé) · ${formatWhen(context, s.updatedAt)}"
                    } else {
                        "Sauvegardé (${s.monthsCount} mois) · ${formatWhen(context, s.updatedAt)}"
                    }
                    is FirebaseReplayBackup.Status.Error -> s.message
                    else -> firebaseMeta?.let { meta ->
                        "Dernière sauvegarde : ${formatWhen(context, meta.updatedAt)} · ${meta.monthsCount} mois (${meta.deviceName})"
                    } ?: if (firebaseUrl.isBlank()) {
                        "Renseignez l’URL Firebase ci-dessus pour activer la sauvegarde"
                    } else {
                        "Prêt à sauvegarder dans l’espace $resolvedBackupId"
                    }
                },
                enabled = !fbBusy,
                trailing = if (firebaseStatus is FirebaseReplayBackup.Status.BackingUp) {
                    { CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp) }
                } else null,
                onClick = {
                    if (firebaseUrl.isBlank()) {
                        draftFirebaseUrl = firebaseUrl
                        editFirebaseUrlDialog = true
                        return@SettingsRow
                    }
                    scope.launch {
                        val res = FirebaseReplayBackup.backupNow(context, skipIfUnchanged = false)
                        Toast.makeText(
                            context,
                            res.fold(
                                onSuccess = { "Replay sauvegardé sur Firebase (${it.monthsCount} mois)" },
                                onFailure = { "Échec sauvegarde : ${it.message ?: "Erreur"}" },
                            ),
                            Toast.LENGTH_SHORT,
                        ).show()
                    }
                },
            )
            RowDivider()
            SettingsRow(
                icon = SfIcons.FileDownload,
                title = "Restaurer depuis Firebase",
                subtitle = when (val s = firebaseStatus) {
                    FirebaseReplayBackup.Status.Restoring -> "Restauration en cours…"
                    is FirebaseReplayBackup.Status.Restored ->
                        "Restauré (${s.monthsCount} mois, v${s.fromVersion})"
                    else -> if (firebaseMeta != null) {
                        "Remplace les stats locales par la sauvegarde du ${formatWhen(context, firebaseMeta!!.updatedAt)}"
                    } else {
                        "Aucune sauvegarde disponible à restaurer dans l’espace $resolvedBackupId"
                    }
                },
                enabled = !fbBusy && firebaseMeta != null,
                trailing = if (firebaseStatus is FirebaseReplayBackup.Status.Restoring) {
                    { CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp) }
                } else null,
                onClick = { confirmFirebaseRestore = true },
            )
        }

        // ---- 3. Planification automatique Firebase --------------------------
        ChoiceGroup(
            header = "Sauvegarde automatique Firebase",
            options = BackupFrequency.entries,
            selected = frequency,
            label = {
                when (it) {
                    BackupFrequency.OFF -> "Désactivée (manuelle uniquement)"
                    else -> it.label()
                }
            },
            footer = "N’envoie rien sur le réseau tant que vos statistiques Replay n’ont pas changé, afin de ne jamais dépasser le plan gratuit Spark.",
            onSelect = AppSettings::setFirebaseBackupFrequency,
        )

        SettingsGroup {
            SettingsRow(
                icon = SfIcons.SignalCellularAlt,
                title = stringResource(R.string.drive_over_cellular),
                subtitle = "Autorise la sauvegarde automatique Firebase hors Wi-Fi",
                enabled = frequency != BackupFrequency.OFF,
                trailing = {
                    IosSwitch(
                        checked = overCellular,
                        onCheckedChange = AppSettings::setFirebaseBackupOverCellular,
                        enabled = frequency != BackupFrequency.OFF,
                    )
                },
                onClick = { AppSettings.setFirebaseBackupOverCellular(!overCellular) },
            )
        }

        Spacer(Modifier.height(32.dp))
    }

    if (editFirebaseUrlDialog) {
        AlertDialog(
            onDismissRequest = { editFirebaseUrlDialog = false },
            title = { Text("URL Firebase RTDB") },
            text = {
                Column {
                    Text(
                        text = "Collez l’URL de votre base Firebase Realtime Database (ex. https://mon-projet-default-rtdb.firebaseio.com).",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = draftFirebaseUrl,
                        onValueChange = { draftFirebaseUrl = it },
                        label = { Text("URL Firebase") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    AppSettings.setYtmConnectFirebaseUrl(draftFirebaseUrl.trim().trimEnd('/'))
                    editFirebaseUrlDialog = false
                    scope.launch { FirebaseReplayBackup.refreshMeta(context) }
                }) {
                    Text(stringResource(R.string.save))
                }
            },
            dismissButton = {
                TextButton(onClick = { editFirebaseUrlDialog = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (confirmFirebaseRestore) {
        AlertDialog(
            onDismissRequest = { confirmFirebaseRestore = false },
            title = { Text("Restaurer Replay Cloud ?") },
            text = {
                Text(
                    "Cela remplacera vos statistiques Replay locales et préférences par la sauvegarde Firebase de l’espace $backupId.",
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmFirebaseRestore = false
                    scope.launch {
                        val res = FirebaseReplayBackup.restoreNow(context)
                        Toast.makeText(
                            context,
                            res.fold(
                                onSuccess = { "Restauré (${it.months} mois, ${it.settings} réglages)" },
                                onFailure = { "Échec restauration : ${it.message ?: "Erreur"}" },
                            ),
                            Toast.LENGTH_LONG,
                        ).show()
                    }
                }) {
                    Text("Restaurer")
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmFirebaseRestore = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (editBackupIdDialog) {
        AlertDialog(
            onDismissRequest = { editBackupIdDialog = false },
            title = { Text("Identifiant de sauvegarde Firebase") },
            text = {
                Column {
                    Text(
                        text = "Espace indépendant des salles Connect pour stocker et restaurer vos stats Replay.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = draftBackupId,
                        onValueChange = { draftBackupId = it.uppercase() },
                        label = { Text("Identifiant (ex. DEFAULT)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    AppSettings.setFirebaseBackupId(draftBackupId)
                    editBackupIdDialog = false
                }) {
                    Text(stringResource(R.string.save))
                }
            },
            dismissButton = {
                TextButton(onClick = { editBackupIdDialog = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }

    if (confirmJsonImport) {
        AlertDialog(
            onDismissRequest = { confirmJsonImport = false },
            title = { Text(stringResource(R.string.import_backup_title)) },
            text = {
                Text(
                    "Choisissez « Fusionner » pour ajouter les statistiques d’un export Bureau ou Mobile sans toucher à vos réglages actuels, ou « Remplacer » pour tout restaurer depuis le fichier.",
                )
            },
            confirmButton = {
                Row {
                    TextButton(onClick = {
                        pendingImportMode = Backup.ImportMode.REPLACE
                        confirmJsonImport = false
                        importJsonPicker.launch(arrayOf("application/json", "*/*"))
                    }) {
                        Text("Remplacer")
                    }
                    TextButton(onClick = {
                        pendingImportMode = Backup.ImportMode.MERGE
                        confirmJsonImport = false
                        importJsonPicker.launch(arrayOf("application/json", "*/*"))
                    }) {
                        Text("Fusionner")
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmJsonImport = false }) {
                    Text(stringResource(R.string.cancel))
                }
            },
        )
    }
}

@Composable
private fun BackupFrequency.label(): String = stringResource(
    when (this) {
        BackupFrequency.OFF -> R.string.off
        BackupFrequency.DAILY -> R.string.drive_frequency_daily
        BackupFrequency.WEEKLY -> R.string.drive_frequency_weekly
        BackupFrequency.MONTHLY -> R.string.drive_frequency_monthly
    },
)

@Composable
internal fun describe(device: RemoteDevice): String {
    val context = LocalContext.current
    return listOfNotNull(
        device.updatedAt.takeIf { it > 0 }?.let { stringResource(R.string.drive_device_synced, formatWhen(context, it)) },
        pluralStringResource(R.plurals.listening_month_count, device.months, device.months),
        device.sizeBytes.takeIf { it > 0 }?.let { Formatter.formatShortFileSize(context, it) },
    ).joinToString(" · ")
}

internal fun formatWhen(context: Context, millis: Long): String = DateUtils.formatDateTime(
    context,
    millis,
    DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_MONTH,
)
