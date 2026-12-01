package com.music.bitchord.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.music.bitchord.data.canvas.AppleArtistArtRepository
import com.music.bitchord.data.model.ROW_ART_PX
import com.music.bitchord.data.model.ShelfItem
import com.music.bitchord.data.model.artworkAt
import com.music.bitchord.ui.components.PAGE_GUTTER
import com.music.bitchord.ui.components.thumbnailBorder
import com.music.bitchord.ui.haptics.Haptic
import com.music.bitchord.ui.haptics.rememberHaptics

private val REORDER_ROW_SHAPE = RoundedCornerShape(14.dp)

data class LibrarySectionEntry(
    val key: String,
    val label: String,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibrarySectionOrderSheet(
    sections: List<LibrarySectionEntry>,
    hiddenKeys: Set<String>,
    onSave: (order: List<String>, hidden: Set<String>) -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    val haptics = rememberHaptics()
    var ordered by remember(sections) { mutableStateOf(sections) }
    var hidden by remember(hiddenKeys) { mutableStateOf(hiddenKeys) }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = PAGE_GUTTER)
                .padding(bottom = 24.dp),
        ) {
            Text(
                text = "Réorganiser la bibliothèque",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Modifiez l’ordre des sections ou masquez celles dont vous n’avez pas besoin.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(14.dp))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 400.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                itemsIndexed(ordered, key = { _, entry -> entry.key }) { index, entry ->
                    val isHidden = entry.key in hidden
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(REORDER_ROW_SHAPE)
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isHidden) 0.25f else 0.45f))
                            .alpha(if (isHidden) 0.55f else 1f)
                            .padding(start = 6.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        IconButton(
                            onClick = {
                                haptics.play(Haptic.Tap)
                                hidden = if (isHidden) hidden - entry.key else hidden + entry.key
                            },
                        ) {
                            Icon(
                                imageVector = if (isHidden) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                contentDescription = if (isHidden) "Afficher" else "Masquer",
                                tint = if (isHidden) {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                } else {
                                    MaterialTheme.colorScheme.primary
                                },
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        Text(
                            text = entry.label,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(
                            enabled = index > 0,
                            onClick = {
                                haptics.play(Haptic.Tap)
                                ordered = ordered.swapAt(index, index - 1)
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ArrowUpward,
                                contentDescription = "Monter",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        IconButton(
                            enabled = index < ordered.lastIndex,
                            onClick = {
                                haptics.play(Haptic.Tap)
                                ordered = ordered.swapAt(index, index + 1)
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ArrowDownward,
                                contentDescription = "Descendre",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = {
                        haptics.play(Haptic.Tap)
                        onReset()
                        onDismiss()
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Réinitialiser")
                }
                Button(
                    onClick = {
                        haptics.play(Haptic.Select)
                        onSave(ordered.map { it.key }, hidden)
                        onDismiss()
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Enregistrer")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryItemsOrderSheet(
    shelfTitle: String,
    items: List<ShelfItem>,
    onSave: (List<String>) -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    val haptics = rememberHaptics()
    var ordered by remember(items) { mutableStateOf(items) }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val isArtistShelf = shelfTitle.equals("Artists", ignoreCase = true) ||
        shelfTitle.equals("Subscriptions", ignoreCase = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = PAGE_GUTTER)
                .padding(bottom = 24.dp),
        ) {
            Text(
                text = "Réorganiser · ${localizeShelfTitle(shelfTitle)}",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Déplacez vos éléments dans l’ordre souhaité.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(14.dp))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 400.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                itemsIndexed(ordered, key = { index, item -> "${shelfItemKey(item)}:$index" }) { index, item ->
                    val isFolderItem = item.browseId?.startsWith("folder:") == true
                    val thumbShape = if (isArtistShelf) CircleShape else RoundedCornerShape(8.dp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(REORDER_ROW_SHAPE)
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f))
                            .padding(start = 10.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (isFolderItem && item.thumbnailUrl.isNullOrBlank()) {
                            androidx.compose.foundation.layout.Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(thumbShape)
                                    .thumbnailBorder(thumbShape)
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Folder,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(22.dp),
                                )
                            }
                        } else {
                            val itemBrowseId = item.browseId
                            var appleUrl by remember(itemBrowseId) {
                                mutableStateOf(
                                    if (isArtistShelf && itemBrowseId != null) {
                                        AppleArtistArtRepository.cachedHeroUrl(itemBrowseId)
                                    } else {
                                        null
                                    },
                                )
                            }
                            if (isArtistShelf && itemBrowseId != null && appleUrl == null) {
                                LaunchedEffect(itemBrowseId, item.title) {
                                    AppleArtistArtRepository.heroUrlForLibraryArtist(itemBrowseId, item.title)?.let {
                                        appleUrl = it
                                    }
                                }
                            }
                            AsyncImage(
                                model = (appleUrl ?: item.thumbnailUrl).artworkAt(ROW_ART_PX),
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(thumbShape)
                                    .thumbnailBorder(thumbShape)
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = item.title,
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onBackground,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (item.subtitle.isNotBlank()) {
                                Text(
                                    text = item.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        IconButton(
                            enabled = index > 0,
                            onClick = {
                                haptics.play(Haptic.Tap)
                                ordered = ordered.swapAt(index, index - 1)
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ArrowUpward,
                                contentDescription = "Monter",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        IconButton(
                            enabled = index < ordered.lastIndex,
                            onClick = {
                                haptics.play(Haptic.Tap)
                                ordered = ordered.swapAt(index, index + 1)
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ArrowDownward,
                                contentDescription = "Descendre",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = {
                        haptics.play(Haptic.Tap)
                        onReset()
                        onDismiss()
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Ordre par défaut")
                }
                Button(
                    onClick = {
                        haptics.play(Haptic.Select)
                        onSave(ordered.map(::shelfItemKey))
                        onDismiss()
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Enregistrer")
                }
            }
        }
    }
}

private fun <T> List<T>.swapAt(i: Int, j: Int): List<T> {
    if (i !in indices || j !in indices || i == j) return this
    return toMutableList().apply {
        val tmp = this[i]
        this[i] = this[j]
        this[j] = tmp
    }
}
