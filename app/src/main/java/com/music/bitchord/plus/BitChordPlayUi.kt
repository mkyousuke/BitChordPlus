package com.music.bitchord.plus

import android.content.Intent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.music.bitchord.data.settings.AppSettings

/**
 * Persistent compact banner shown whenever a **BitChord+ Play** session
 * (Host or Guest) is active so users always see they are in a live session.
 */
@Composable
fun BitChordPlayBanner(
    state: BitChordPlayState,
    onOpenSheet: () -> Unit,
    onLeaveOrStop: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (!state.active) return
    val accent = Color(0xFF1ED760)
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp)
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onOpenSheet),
        color = Color(0xFF141816),
        shape = RoundedCornerShape(16.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, accent.copy(alpha = 0.45f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(accent.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Group,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(18.dp),
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (state.role == BitChordPlayRole.HOST) {
                        "BitChord+ Play · Code ${state.code}"
                    } else {
                        "BitChord+ Play · Session de ${state.hostName.ifBlank { "l’hôte" }}"
                    },
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "${state.members.size} participant${if (state.members.size > 1) "s" else ""} · " +
                        if (state.role == BitChordPlayRole.HOST) "Son sur cet appareil" else "Vos titres jouent chez l’hôte",
                    color = Color(0xFFA1A1AA),
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            TextButton(onClick = onLeaveOrStop) {
                Text(
                    text = if (state.role == BitChordPlayRole.HOST) "Arrêter" else "Quitter",
                    color = Color(0xFFFF6B81),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BitChordPlaySheet(
    state: BitChordPlayState,
    onDismiss: () -> Unit,
    onOpenLegacyListenTogether: () -> Unit,
) {
    val context = LocalContext.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var nickname by remember { mutableStateOf(BitChordPlayManager.savedNickname()) }
    var joinCode by remember { mutableStateOf("") }
    var showGuestsList by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = Color(0xFF0E0E10),
        contentColor = Color.White,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!state.active && !state.busy) {
                Text(
                    text = "BitChord+ Play",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                )
                Text(
                    text = "Mode SharePlay / Voiture : lancez une session pour que vos passagers scannent le QR code et ajoutent leurs titres (avec ou sans app BitChord+).",
                    fontSize = 13.sp,
                    color = Color(0xFFA1A1AA),
                )
                OutlinedTextField(
                    value = nickname,
                    onValueChange = { nickname = it.take(28) },
                    label = { Text("Votre prénom ou pseudo") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = { BitChordPlayManager.startHosting(hostName = nickname, showQrOnCar = true) },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    shape = RoundedCornerShape(999.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color.White,
                        contentColor = Color.Black,
                    ),
                ) {
                    Icon(Icons.Rounded.QrCode2, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Démarrer BitChord+ Play", fontWeight = FontWeight.Bold)
                }

                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Rejoindre une session existante",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = joinCode,
                        onValueChange = { joinCode = it.uppercase().filter { ch -> ch.isLetterOrDigit() }.take(12) },
                        placeholder = { Text("Code (ex: K7M3P9QX)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = {
                            val fbUrl = AppSettings.ytmConnectFirebaseUrl.value
                            BitChordPlayManager.joinAsGuest(joinCode, fbUrl, nickname)
                        },
                        enabled = joinCode.length >= 6,
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1ED760), contentColor = Color.Black),
                    ) {
                        Text("Rejoindre", fontWeight = FontWeight.Bold)
                    }
                }
                state.error?.let { err ->
                    Text(err, color = Color(0xFFFF6B81), fontSize = 12.sp)
                }
                TextButton(
                    onClick = {
                        onDismiss()
                        onOpenLegacyListenTogether()
                    },
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    Text(
                        text = "Ouvrir l’ancien mode Synchro à distance",
                        color = Color(0xFF9CA3AF),
                        fontSize = 12.sp,
                    )
                }
            } else if (state.busy && !state.active) {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = Color.White)
                }
            } else if (state.role == BitChordPlayRole.HOST) {
                // Header styled after SharePlay / Spotify Jam reference
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Play de ${state.hostName}",
                            fontSize = 19.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = "Code : ${state.code} · Auto-déconnexion 1 h d’inactivité",
                            fontSize = 12.sp,
                            color = Color(0xFFA1A1AA),
                        )
                    }
                    Button(
                        onClick = {
                            BitChordPlayManager.stopSession()
                            onDismiss()
                        },
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF27272A),
                            contentColor = Color.White,
                        ),
                    ) {
                        Icon(Icons.Rounded.Stop, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Arrêter", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }

                // QR + Instructions card matching JAM SPOTIFY layout
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(Color(0xFF16161A))
                        .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(18.dp))
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Rejoindre BitChord+ Play",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                        )
                        Text(
                            text = "Scannez ce QR code pour choisir vos titres sans compte ou directement dans BitChord+.",
                            fontSize = 12.sp,
                            color = Color(0xFFA1A1AA),
                        )
                        OutlinedButton(
                            onClick = {
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(
                                        Intent.EXTRA_TEXT,
                                        "Rejoins ma session BitChord+ Play : ${state.shareUrl}",
                                    )
                                }
                                context.startActivity(Intent.createChooser(sendIntent, "Partager BitChord+ Play"))
                            },
                            shape = RoundedCornerShape(999.dp),
                        ) {
                            Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Partager", fontSize = 12.sp)
                        }
                    }
                    val qrBmp = remember(state.shareUrl) { BitChordPlayQr.generateBitmap(state.shareUrl, 420) }
                    if (qrBmp != null) {
                        Image(
                            bitmap = qrBmp.asImageBitmap(),
                            contentDescription = "QR Code BitChord+ Play",
                            modifier = Modifier
                                .size(136.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color.White),
                            contentScale = ContentScale.Fit,
                        )
                    }
                }

                // View Guests toggle matching "View Guests"
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedButton(
                        onClick = { showGuestsList = !showGuestsList },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(999.dp),
                    ) {
                        Icon(Icons.Rounded.Group, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Voir les invités (${state.members.size}/${BitChordPlayManager.MAX_MEMBERS})", fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = { BitChordPlayManager.toggleQrOverlay() },
                        shape = RoundedCornerShape(999.dp),
                    ) {
                        Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("QR Auto", fontSize = 12.sp)
                    }
                }

                if (showGuestsList) {
                    LazyColumn(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 180.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        items(state.members, key = { it.id }) { m ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFF19191D))
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = if (m.isHost) "${m.name} (Hôte)" else "${m.name} · ${if (m.via == "web") "Web" else "App"}",
                                    color = if (m.isHost) Color(0xFF1ED760) else Color.White,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.weight(1f),
                                )
                                if (!m.isHost) {
                                    IconButton(
                                        onClick = { BitChordPlayManager.kickMember(m.id) },
                                        modifier = Modifier.size(28.dp),
                                    ) {
                                        Icon(Icons.Rounded.Close, contentDescription = "Exclure", tint = Color(0xFFA1A1AA), modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                // Guest state
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "BitChord+ Play",
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White,
                        )
                        Text(
                            text = "Connecté chez ${state.hostName.ifBlank { "l’hôte" }} · ${state.members.size} participants",
                            fontSize = 12.sp,
                            color = Color(0xFF1ED760),
                        )
                    }
                    Button(
                        onClick = {
                            BitChordPlayManager.leaveSession()
                            onDismiss()
                        },
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0x33FF2D55),
                            contentColor = Color(0xFFFF6B81),
                        ),
                    ) {
                        Text("Quitter", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }

                state.nowPlaying?.takeIf { it.title.isNotBlank() }?.let { np ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color(0xFF18181B))
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AsyncImage(
                            model = np.thumbnailUrl,
                            contentDescription = null,
                            modifier = Modifier.size(52.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFF27272A)),
                            contentScale = ContentScale.Crop,
                        )
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(np.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(np.artist, color = Color(0xFFA1A1AA), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (np.addedBy.isNotBlank()) {
                                Text("Ajouté par ${np.addedBy}", color = Color(0xFF1ED760), fontSize = 11.sp)
                            }
                        }
                        IconButton(onClick = { BitChordPlayManager.sendControl("prev") }) {
                            Icon(Icons.Rounded.SkipPrevious, contentDescription = null, tint = Color.White)
                        }
                        IconButton(onClick = { BitChordPlayManager.sendControl("toggle_play") }) {
                            Icon(if (np.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, contentDescription = null, tint = Color.White)
                        }
                        IconButton(onClick = { BitChordPlayManager.sendControl("next") }) {
                            Icon(Icons.Rounded.SkipNext, contentDescription = null, tint = Color.White)
                        }
                    }
                }

                Text(
                    text = "Parcourez BitChord+ normalement : chaque musique que vous lancez ou ajoutez à la file sera jouée sur l’appareil hôte.",
                    fontSize = 12.sp,
                    color = Color(0xFFA1A1AA),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                )

                if (state.queue.isNotEmpty()) {
                    Text("À suivre (${state.queue.size})", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color.White)
                    LazyColumn(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 180.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        items(state.queue) { tr ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFF16161A))
                                    .padding(8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                AsyncImage(
                                    model = tr.thumbnailUrl,
                                    contentDescription = null,
                                    modifier = Modifier.size(38.dp).clip(RoundedCornerShape(8.dp)),
                                    contentScale = ContentScale.Crop,
                                )
                                Spacer(Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(tr.title, color = Color.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        if (tr.addedBy.isNotBlank()) "${tr.artist} · par ${tr.addedBy}" else tr.artist,
                                        color = Color(0xFFA1A1AA),
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
