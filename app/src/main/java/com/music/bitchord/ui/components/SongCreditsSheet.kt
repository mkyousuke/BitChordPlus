package com.music.bitchord.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.music.bitchord.data.NerdStats
import com.music.bitchord.data.ReleaseMetadataRepository
import com.music.bitchord.data.SongCredit
import com.music.bitchord.data.SongInfo
import com.music.bitchord.data.SongInfoRepository
import com.music.bitchord.data.canvas.AppleArtistArtRepository
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.model.artworkAt
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.ui.graphics.smootherStep

private data class CreditPersonEntry(
    val name: String,
    val roles: List<String>,
)

private enum class CreditGroup(val titleFr: String) {
    PERFORMING("Artistes interprètes"),
    COMPOSITION("Composition et paroles"),
    PRODUCTION("Production et ingénierie"),
    OTHER("Autres crédits"),
}

@Composable
internal fun SongCreditsSheet(
    song: Song,
    preloaded: LoadedSongCredits? = null,
    onDismiss: () -> Unit,
    onOpenMore: () -> Unit = onDismiss,
    onPlay: (() -> Unit)? = null,
    onOpenArtistId: ((String) -> Unit)? = null,
    onOpenArtistName: ((String) -> Unit)? = null,
) {
    val loaded by produceState<LoadedSongCredits?>(preloaded, song.videoId, preloaded) {
        if (value == null) {
            value = SongCreditsLoader.load(song)
        }
    }
    val currentLoaded = loaded ?: return
    val info = currentLoaded.songInfo
    val releaseMeta = currentLoaded.resolvedReleaseDate
    val releaseCopyright = currentLoaded.releaseMetadata?.copyright?.takeIf { it.isNotBlank() }
    val audioFormat by NerdStats.current.collectAsStateWithLifecycle()
    val fullBleedArtwork by AppSettings.fullBleedDetailArtwork.collectAsStateWithLifecycle()
    val artworkUrl = currentLoaded.releaseMetadata?.artworkUrlSquare ?: song.artworkAt(544) ?: song.thumbnailUrl
    val bleed = fullBleedArtwork && !artworkUrl.isNullOrBlank()

    val grouped = remember(info.credits, song.artist) {
        categorizeCredits(info.credits, song.artist)
    }

    val openPerson: (String) -> Unit = { name ->
        val clean = name.trim()
        val isMain = song.artist.split(',', '&', '•')
            .any { it.trim().equals(clean, ignoreCase = true) } ||
            clean.equals(song.artist.trim(), ignoreCase = true)
        if (isMain && !song.artistId.isNullOrBlank() && onOpenArtistId != null) {
            onOpenArtistId(song.artistId!!)
        } else {
            onOpenArtistName?.invoke(clean)
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = Color(0xFF0B0B0D),
            contentColor = Color.White,
        ) {
            Box(modifier = Modifier.fillMaxSize().navigationBarsPadding()) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .then(if (bleed) Modifier else Modifier.statusBarsPadding())
                        .verticalScroll(rememberScrollState())
                        .padding(bottom = 28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (bleed) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .layout { measurable, constraints ->
                                    val placeable = measurable.measure(constraints)
                                    val h = (placeable.height - 48.dp.roundToPx()).coerceAtLeast(0)
                                    layout(placeable.width, h) { placeable.place(0, 0) }
                                }
                                .aspectRatio(1f),
                        ) {
                            AsyncImage(
                                model = artworkUrl,
                                contentDescription = song.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .matchParentSize()
                                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                                    .drawWithContent {
                                        drawContent()
                                        drawRect(
                                            brush = Brush.verticalGradient(
                                                colorStops = Array(17) { i ->
                                                    val t = i / 16f
                                                    t to Color.Black.copy(alpha = 1f - smootherStep(t))
                                                },
                                                startY = size.height * 0.58f,
                                                endY = size.height,
                                            ),
                                            blendMode = BlendMode.DstIn,
                                        )
                                    }
                                    .background(Color(0xFF1C1C1E)),
                            )
                        }
                    } else {
                        Spacer(Modifier.height(64.dp))
                        AsyncImage(
                            model = artworkUrl,
                            contentDescription = song.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(216.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(Color(0xFF1C1C1E)),
                        )
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {

                    Spacer(Modifier.height(18.dp))

                    Text(
                        text = song.title,
                        style = MaterialTheme.typography.titleLarge.copy(
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        color = Color.White,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )

                    Spacer(Modifier.height(6.dp))

                    val dateText = releaseMeta
                    val albumText = (info.album ?: song.albumName)?.takeIf { it.isNotBlank() }
                    val metaSuffix = listOfNotNull(albumText, dateText).joinToString(" • ")

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (song.artist.isNotBlank()) {
                            Text(
                                text = song.artist,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Medium,
                                ),
                                color = Color(0xFFCCCCCC),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.clickable { openPerson(song.artist) },
                            )
                        }
                        if (metaSuffix.isNotBlank()) {
                            Text(
                                text = if (song.artist.isNotBlank()) " • $metaSuffix" else metaSuffix,
                                style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.sp),
                                color = Color(0xFF98989F),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    if (onPlay != null) {
                        Spacer(Modifier.height(16.dp))
                        Button(
                            onClick = {
                                onPlay()
                                onDismiss()
                            },
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF1E1E22),
                                contentColor = Color.White,
                            ),
                            contentPadding = PaddingValues(horizontal = 36.dp, vertical = 12.dp),
                        ) {
                            Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Lecture", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }

                    CreditGroup.entries.forEach { group ->
                        val people = grouped[group].orEmpty()
                        if (people.isNotEmpty()) {
                            Spacer(Modifier.height(22.dp))
                            Text(
                                text = group.titleFr,
                                style = MaterialTheme.typography.titleMedium.copy(
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold,
                                ),
                                color = Color.White,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(bottom = 10.dp),
                            )
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color(0xFF1C1C1E)),
                            ) {
                                people.forEachIndexed { idx, entry ->
                                    if (idx > 0) {
                                        HorizontalDivider(
                                            modifier = Modifier.padding(start = 68.dp),
                                            thickness = 0.5.dp,
                                            color = Color.White.copy(alpha = 0.08f),
                                        )
                                    }
                                    CreditPersonRow(
                                        entry = entry,
                                        onClick = { openPerson(entry.name) },
                                    )
                                }
                            }
                        }
                    }

                    if (dateText != null || releaseCopyright != null) {
                        Spacer(Modifier.height(22.dp))
                        Text(
                            text = "Informations",
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                            ),
                            color = Color.White,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 10.dp),
                        )
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(Color(0xFF1C1C1E))
                                .padding(horizontal = 16.dp, vertical = 14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            dateText?.let { date ->
                                Text(
                                    text = "Date de sortie : $date",
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                    ),
                                    color = Color.White,
                                )
                            }
                            releaseCopyright?.let { label ->
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.bodySmall.copy(fontSize = 13.sp),
                                    color = Color(0xFF98989F),
                                )
                            }
                        }
                    }

                    val hideTechnical by AppSettings.hideTechnicalDetails.collectAsStateWithLifecycle()
                    val bitchordPlusDisabled by AppSettings.bitchordPlusDisabled.collectAsStateWithLifecycle()
                    if (!(hideTechnical && !bitchordPlusDisabled)) {
                        Spacer(Modifier.height(22.dp))
                        Text(
                            text = "Qualité audio disponible",
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                            ),
                            color = Color.White,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 10.dp),
                        )
                        AudioQualityCreditCard(
                            codec = audioFormat?.mimeType,
                            bitrateKbps = audioFormat?.bitrateKbps,
                            sampleRateHz = audioFormat?.sampleRateHz,
                        )
                    }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF1E1E22)),
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Retour",
                            tint = Color.White,
                        )
                    }
                    IconButton(
                        onClick = onOpenMore,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF1E1E22)),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.MoreVert,
                            contentDescription = "Plus",
                            tint = Color.White,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CreditPersonRow(
    entry: CreditPersonEntry,
    onClick: () -> Unit,
) {
    val photoUrl by produceState<String?>(null, entry.name) {
        value = AppleArtistArtRepository.heroUrlForLibraryArtist("credit:${entry.name}", entry.name)
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(Color(0xFF3A3A3F)),
            contentAlignment = Alignment.Center,
        ) {
            if (!photoUrl.isNullOrBlank()) {
                AsyncImage(
                    model = photoUrl,
                    contentDescription = entry.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Text(
                    text = initialsOf(entry.name),
                    style = MaterialTheme.typography.labelLarge.copy(
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp,
                    ),
                    color = Color.White.copy(alpha = 0.85f),
                )
            }
        }
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = entry.name,
                style = MaterialTheme.typography.bodyLarge.copy(
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                ),
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (entry.roles.isNotEmpty()) {
                Text(
                    text = entry.roles.joinToString(", "),
                    style = MaterialTheme.typography.bodySmall.copy(fontSize = 13.sp),
                    color = Color(0xFF98989F),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun AudioQualityCreditCard(
    codec: String?,
    bitrateKbps: Int?,
    sampleRateHz: Int?,
) {
    val upper = codec?.uppercase().orEmpty()
    val title = when {
        upper.contains("FLAC") || upper.contains("ALAC") || upper.contains("PCM") -> "Lossless"
        upper.contains("OPUS") && (bitrateKbps ?: 0) >= 200 -> "Opus 256 kbps"
        upper.contains("OPUS") -> if (bitrateKbps != null && bitrateKbps > 0) "Opus $bitrateKbps kbps" else "Opus"
        bitrateKbps != null && bitrateKbps > 0 && upper.isNotBlank() -> "$upper $bitrateKbps kbps"
        upper.isNotBlank() -> upper
        else -> "Haute qualité audio"
    }
    val detail = buildString {
        append(
            when {
                title == "Lossless" -> "Le format Lossless préserve chaque détail de l'enregistrement original sans perte."
                title.startsWith("Opus 256") -> "Flux YouTube Music Premium encodé en Opus 256 kbps pour une restitution audio haute fidélité."
                upper.contains("OPUS") -> "Flux encodé en Opus offrant une excellente clarté audio."
                else -> "Flux audio optimisé pour l'écoute sur cet appareil."
            },
        )
        if (sampleRateHz != null && sampleRateHz > 0) {
            append(" (${sampleRateHz / 1000.0} kHz)")
        }
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF1C1C1E))
            .padding(horizontal = 14.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(Color(0xFF2C2C30)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.Rounded.GraphicEq,
                contentDescription = null,
                tint = Color(0xFFCCCCCC),
                modifier = Modifier.size(20.dp),
            )
        }
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyLarge.copy(
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                ),
                color = Color.White,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = detail,
                style = MaterialTheme.typography.bodySmall.copy(
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                ),
                color = Color(0xFF98989F),
            )
        }
    }
}

private fun initialsOf(name: String): String {
    val parts = name.trim().split(Regex("""\s+""")).filter { it.isNotBlank() }
    return when {
        parts.size >= 2 -> "${parts.first().first().uppercaseChar()}${parts.last().first().uppercaseChar()}"
        parts.size == 1 -> parts.first().take(2).uppercase()
        else -> "?"
    }
}

private fun categorizeCredits(
    credits: List<SongCredit>,
    primaryArtist: String,
): Map<CreditGroup, List<CreditPersonEntry>> {
    val maps = CreditGroup.entries.associateWith { LinkedHashMap<String, MutableList<String>>() }
    if (primaryArtist.isNotBlank()) {
        primaryArtist.split(',', '&')
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .forEach { artist ->
                maps[CreditGroup.PERFORMING]!!.getOrPut(artist) { mutableListOf() }.apply {
                    if ("Artiste principal" !in this) add("Artiste principal")
                }
            }
    }
    for (credit in credits) {
        val group = classifyRole(credit.role)
        val roleFr = translateRoleFr(credit.role)
        val target = maps[group]!!
        for (rawName in credit.names) {
            val name = rawName.trim()
            if (name.isEmpty()) continue
            val roles = target.getOrPut(name) { mutableListOf() }
            if (roleFr.isNotBlank() && roleFr !in roles) {
                roles += roleFr
            }
        }
    }
    return maps.mapValues { (_, map) ->
        map.entries.map { (name, roles) -> CreditPersonEntry(name, roles) }
    }
}

private fun classifyRole(role: String): CreditGroup {
    val r = role.lowercase()
    return when {
        "lyric" in r || "parol" in r || "compos" in r || "songwriter" in r || "writer" in r || "author" in r || "auteur" in r ->
            CreditGroup.COMPOSITION
        "produc" in r || "engineer" in r || "ingénieur" in r || "mix" in r || "master" in r || "studio" in r || "record" in r ->
            CreditGroup.PRODUCTION
        "vocal" in r || "chant" in r || "perform" in r || "interpr" in r || "feat" in r || "program" in r ||
            "guitar" in r || "piano" in r || "drum" in r || "bass" in r || "synth" in r || "artist" in r || "instrument" in r ->
            CreditGroup.PERFORMING
        else -> CreditGroup.OTHER
    }
}

private fun translateRoleFr(role: String): String {
    val raw = role.trim()
    val r = raw.lowercase()
    return when {
        r == "lead vocals" -> "Voix principale"
        r == "background vocals" || r == "backing vocals" -> "Chœurs"
        r == "vocals" || r == "vocalist" -> "Chant"
        r == "performing artist" || r == "performer" -> "Interprète"
        r == "featured artist" || r == "featured" -> "Artiste invité"
        r == "programming" || r == "programmer" -> "Programmation"
        r == "lyrics" || r == "lyricist" -> "Paroles"
        r == "composer" || r == "music" -> "Compositeur"
        r == "songwriter" || r == "writer" -> "Auteur-compositeur"
        r == "author" -> "Auteur"
        r == "executive producer" -> "Producteur exécutif"
        r == "co-producer" -> "Coproducteur"
        r == "producer" -> "Producteur"
        r == "recording engineer" -> "Ingénieur du son"
        r == "mixing engineer" || r == "mixer" -> "Ingénieur de mixage"
        r == "mastering engineer" -> "Ingénieur de mastering"
        r == "sound engineer" || r == "engineer" -> "Ingénieur du son"
        r == "arranger" -> "Arrangeur"
        else -> raw
    }
}
