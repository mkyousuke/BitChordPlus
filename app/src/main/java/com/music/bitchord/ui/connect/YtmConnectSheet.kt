package com.music.bitchord.ui.connect

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.LaptopMac
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.music.bitchord.data.connect.ConnectStatus
import com.music.bitchord.data.connect.PlaybackTarget
import com.music.bitchord.data.connect.YtmConnectClient
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.ui.components.IosSwitch
import com.music.bitchord.ui.components.LocalLiquidGlassEnabled
import com.music.bitchord.ui.components.PAGE_GUTTER
import com.music.bitchord.ui.components.isGlassSupported
import com.music.bitchord.ui.components.lightweightLiquidGlass
import com.music.bitchord.ui.haptics.Haptic
import com.music.bitchord.ui.haptics.rememberHaptics
import java.util.Locale
import kotlin.math.roundToInt

private val CARD_SHAPE = RoundedCornerShape(18.dp)
private val PILL_SHAPE = RoundedCornerShape(50)
private val LIVE_GREEN = Color(0xFF34C759)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun YtmConnectSheet(
    onDismiss: () -> Unit,
    onOpenSettings: (() -> Unit)? = null,
) {
    val haptics = rememberHaptics()
    val state by YtmConnectClient.state.collectAsStateWithLifecycle()
    val enabled by AppSettings.ytmConnectEnabled.collectAsStateWithLifecycle()
    val roomCode by AppSettings.ytmConnectRoomCode.collectAsStateWithLifecycle()
    val useGlass = LocalLiquidGlassEnabled.current && isGlassSupported()

    LaunchedEffect(Unit) {
        YtmConnectClient.ensureConnected()
    }

    var draggingVolume by remember { mutableStateOf(false) }
    var sliderVolume by remember(state.pcState.volume) {
        mutableFloatStateOf(state.pcState.volume.toFloat())
    }

    val sheetContainerColor = if (useGlass) {
        MaterialTheme.colorScheme.surface.copy(alpha = 0.94f)
    } else {
        MaterialTheme.colorScheme.background
    }
    val cardFallback = MaterialTheme.colorScheme.surfaceVariant
    val hairlineColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)

    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = sheetContainerColor,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = PAGE_GUTTER)
                .padding(bottom = 28.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        text = "BitChord+ Connect",
                        style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Spacer(Modifier.height(6.dp))
                    ConnectStatusPill(
                        enabled = enabled,
                        status = state.status,
                        pcOnline = state.pcOnline,
                        roomCode = roomCode,
                    )
                }
                IosSwitch(
                    checked = enabled,
                    onCheckedChange = { next ->
                        haptics.play(Haptic.Tap)
                        AppSettings.setYtmConnectEnabled(next)
                        YtmConnectClient.syncFromSettingsAndConnect()
                    },
                )
            }

            Spacer(Modifier.height(18.dp))

            SectionCaption("SORTIE AUDIO")
            Spacer(Modifier.height(8.dp))

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .lightweightLiquidGlass(CARD_SHAPE, cardFallback),
            ) {
                ConnectDeviceRow(
                    icon = Icons.Rounded.PhoneAndroid,
                    title = "Ce téléphone",
                    subtitle = if (state.target == PlaybackTarget.PHONE) {
                        "Sortie audio active"
                    } else {
                        "Appuyer pour sortir le son sur cet appareil"
                    },
                    selected = state.target == PlaybackTarget.PHONE,
                    dotColor = LIVE_GREEN,
                    onClick = {
                        haptics.play(Haptic.Select)
                        YtmConnectClient.switchToPhone()
                        onDismiss()
                    },
                )

                HorizontalDivider(
                    modifier = Modifier.padding(start = 66.dp),
                    thickness = 0.5.dp,
                    color = hairlineColor,
                )

                if (state.devices.isEmpty()) {
                    ConnectDeviceRow(
                        icon = Icons.Rounded.Computer,
                        title = "Aucun autre appareil",
                        subtitle = "Ouvrez BitChord sur PC ou Mac (Salle $roomCode)",
                        selected = false,
                        dotColor = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.4f),
                        enabled = false,
                        onClick = {},
                    )
                } else {
                    state.devices.forEachIndexed { idx, device ->
                        if (idx > 0) {
                            HorizontalDivider(
                                modifier = Modifier.padding(start = 66.dp),
                                thickness = 0.5.dp,
                                color = hairlineColor,
                            )
                        }
                        val isSelected = state.target == PlaybackTarget.PC && state.selectedPcId == device.id
                        val pcSubtitle = when {
                            isSelected -> "Sortie audio active"
                            device.online -> "En ligne · Appuyer pour sortir le son ici"
                            else -> "Hors ligne"
                        }
                        ConnectDeviceRow(
                            icon = if (device.platform.equals("macos", ignoreCase = true)) {
                                Icons.Rounded.LaptopMac
                            } else {
                                Icons.Rounded.Computer
                            },
                            title = device.name,
                            subtitle = pcSubtitle,
                            selected = isSelected,
                            dotColor = if (device.online) LIVE_GREEN else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.4f),
                            enabled = enabled && device.online,
                            onClick = {
                                haptics.play(Haptic.Select)
                                YtmConnectClient.switchToPc(device.id)
                                onDismiss()
                            },
                        )
                    }
                }
            }

            if (enabled && state.target == PlaybackTarget.PC) {
                Spacer(Modifier.height(16.dp))
                SectionCaption("VOLUME DISTANT")
                Spacer(Modifier.height(8.dp))
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .lightweightLiquidGlass(CARD_SHAPE, cardFallback)
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.VolumeUp,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(20.dp),
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = state.pcName,
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = MaterialTheme.colorScheme.onBackground,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            text = "${sliderVolume.roundToInt()} %",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Slider(
                        value = sliderVolume,
                        onValueChange = { next ->
                            draggingVolume = true
                            sliderVolume = next
                        },
                        onValueChangeFinished = {
                            draggingVolume = false
                            YtmConnectClient.setVolume(sliderVolume.roundToInt())
                        },
                        valueRange = 0f..100f,
                        colors = SliderDefaults.colors(
                            thumbColor = MaterialTheme.colorScheme.primary,
                            activeTrackColor = MaterialTheme.colorScheme.primary,
                            inactiveTrackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.14f),
                        ),
                    )
                }
            }

            if (onOpenSettings != null) {
                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .lightweightLiquidGlass(CARD_SHAPE, cardFallback)
                        .clickable {
                            haptics.play(Haptic.Tap)
                            onDismiss()
                            onOpenSettings()
                        }
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Settings,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp),
                    )
                    Spacer(Modifier.width(12.dp))
                    Text(
                        text = "Paramètres BitChord+ Connect",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                        color = MaterialTheme.colorScheme.onBackground,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(
                        imageVector = Icons.Rounded.ChevronRight,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun SectionCaption(text: String) {
    Text(
        text = text.uppercase(Locale.ROOT),
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 4.dp),
    )
}

@Composable
private fun ConnectStatusPill(
    enabled: Boolean,
    status: ConnectStatus,
    pcOnline: Boolean,
    roomCode: String,
) {
    val isLive = enabled && pcOnline && status == ConnectStatus.CONNECTED
    val accent by animateColorAsState(
        targetValue = when {
            !enabled || !pcOnline -> MaterialTheme.colorScheme.onSurfaceVariant
            isLive -> LIVE_GREEN
            else -> MaterialTheme.colorScheme.primary
        },
        label = "connectStatusColor",
    )
    val label = when {
        !enabled -> "Connect désactivé"
        isLive -> "Connecté · Salle $roomCode"
        !pcOnline -> "Aucun appareil connecté"
        else -> "Connexion à $roomCode…"
    }
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .clip(PILL_SHAPE)
            .background(accent.copy(alpha = 0.14f))
            .border(0.5.dp, accent.copy(alpha = 0.28f), PILL_SHAPE)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Box(
            modifier = Modifier
                .size(7.dp)
                .clip(CircleShape)
                .background(accent),
        )
        Spacer(Modifier.width(6.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
            color = accent,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ConnectDeviceRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    selected: Boolean,
    dotColor: Color?,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(if (selected) Modifier.background(MaterialTheme.colorScheme.primary.copy(alpha = 0.10f)) else Modifier)
            .clickable(enabled = enabled, onClick = onClick)
            .alpha(if (enabled) 1f else 0.55f)
            .padding(horizontal = 14.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(
                    if (selected) {
                        MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)
                    } else {
                        MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
                    },
                ),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onBackground,
                modifier = Modifier.size(21.dp),
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (dotColor != null) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(dotColor),
                    )
                    Spacer(Modifier.width(6.dp))
                }
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontSize = 15.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                    ),
                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.height(2.dp))
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (selected) {
            Spacer(Modifier.width(8.dp))
            Icon(
                imageVector = Icons.Rounded.Check,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}
