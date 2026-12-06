package com.music.bitchord.ui.screens

import com.music.bitchord.sharedui.resources.*
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.background
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.ScrollableDefaults
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import com.music.bitchord.ui.components.ShelfRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import com.music.bitchord.data.model.LibrarySearchFilter
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.music.bitchord.data.YtMusicRepository
import com.music.bitchord.data.model.CARD_ART_PX
import com.music.bitchord.data.model.HomeShelf
import com.music.bitchord.data.model.LibraryPage
import com.music.bitchord.data.model.ShelfItem
import com.music.bitchord.data.model.UiState
import com.music.bitchord.data.model.artworkAt
import com.music.bitchord.data.settings.LibrarySort
import com.music.bitchord.data.settings.PlaylistFolder
import com.music.bitchord.ui.AppUi
import com.music.bitchord.ui.icons.BitChordIcons
import com.music.bitchord.ui.components.LIBRARY_GRID_SPACING
import com.music.bitchord.ui.components.MessageState
import com.music.bitchord.ui.components.PAGE_GUTTER
import com.music.bitchord.ui.components.PullToRefresh
import com.music.bitchord.ui.components.SHELF_CARD_WIDTH
import com.music.bitchord.ui.components.contextClick
import com.music.bitchord.ui.components.libraryGrid
import com.music.bitchord.ui.components.librarySkeleton
import com.music.bitchord.ui.components.longPressMenuClickable
import com.music.bitchord.ui.components.thumbnailBorder

/**
 * The signed-in library: the saved collections, as shelves of cards.
 *
 * Deliberately only the collections. This page used to end with two runs of
 * track rows — "Liked Music" and "Songs" — which are two overlapping answers
 * to the same question and read as one list that couldn't make up its mind: a
 * track that stopped being liked didn't leave the page, it moved down it, into
 * a section most people had taken for more of the same. Liked Music is a
 * playlist, and it is reached the way every other playlist here is, by opening
 * its card.
 *
 * The liked list is still fetched — it is what the rest of the app reads a
 * track's rating off (see MainViewModel's `likeStatuses`); it just isn't a
 * second place to browse it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryScreen(
    signedIn: Boolean,
    state: UiState<LibraryPage>,
    listState: LazyListState,
    onShelfItemClick: (ShelfItem) -> Unit,
    onShelfItemLongPress: (ShelfItem) -> Unit,
    onNewPlaylist: () -> Unit,
    onImportSpotifyPlaylist: (() -> Unit)? = null,
    /**
     * A shelf's "Show all" — every shelf's row here stops at five cards (see
     * [LibraryGridShelf]), so this is the only way to reach whatever didn't
     * fit.
     */
    onShowAll: (HomeShelf) -> Unit,
    /**
     * The way in to Replay at the head of the page — the row of Replay cards,
     * their placeholders while the history is read, or nothing at all.
     */
    replay: @Composable () -> Unit,
    onSignIn: () -> Unit,
    onRetry: () -> Unit,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    pullState: PullToRefreshState,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues,
    /**
     * The device's folders — downloads, local files, the remote libraries this
     * build supports — drawn as a list under the Replay cards. Built by the
     * app, since which of those exist is the platform's business.
     */
    links: List<LibraryLink>,
    /**
     * The "On device" shelf under that list: the releases kept on this device
     * whole. Left off the page entirely while there are none.
     */
    deviceItems: List<ShelfItem>,
    /** The big "Library" heading; the desktop's pages carry none. */
    showTitle: Boolean = true,
    onFolderClick: ((PlaylistFolder) -> Unit)? = null,
    onFolderLongPress: ((PlaylistFolder) -> Unit)? = null,
    onNewFolder: (() -> Unit)? = null,
    onSearchSection: ((LibrarySearchFilter) -> Unit)? = null,
) {
    val pinnedPlaylists by AppUi.host.pinnedPlaylists.collectAsStateWithLifecycle()
    val librarySectionOrder by AppUi.host.librarySectionOrder.collectAsStateWithLifecycle()
    val libraryHiddenSections by AppUi.host.libraryHiddenSections.collectAsStateWithLifecycle()
    val libraryCustomOrder by AppUi.host.libraryCustomOrder.collectAsStateWithLifecycle()
    val librarySort by AppUi.host.librarySort.collectAsStateWithLifecycle()
    val libraryRecents by AppUi.host.libraryRecents.collectAsStateWithLifecycle()
    val playlistFolders by AppUi.host.playlistFolders.collectAsStateWithLifecycle()
    val offlineMode by AppUi.host.offlineMode.collectAsStateWithLifecycle()
    val visibleLinks = remember(links, libraryHiddenSections) {
        links.filter { link ->
            val key = libraryLinkSectionKey(link.item.browseId.orEmpty())
            key !in libraryHiddenSections
        }
    }
    PullToRefresh(
        refreshing = refreshing,
        onRefresh = onRefresh,
        state = pullState,
        modifier = modifier,
    ) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = contentPadding,
        ) {
            if (showTitle) {
                item {
                    Text(
                        text = stringResource(Res.string.library),
                        style = MaterialTheme.typography.displayLarge,
                        color = MaterialTheme.colorScheme.onBackground,
                        modifier = Modifier.padding(horizontal = PAGE_GUTTER, vertical = 8.dp),
                    )
                }
            }
            item(key = "replay") { replay() }
            if (offlineMode) {
                val baseShelves = if (deviceItems.isNotEmpty() && ON_DEVICE !in libraryHiddenSections) {
                    listOf(HomeShelf(title = ON_DEVICE, items = deviceItems))
                } else {
                    emptyList()
                }
                emitOrderedLibrarySections(
                    links = visibleLinks,
                    shelves = baseShelves,
                    order = librarySectionOrder,
                    onLinkClick = onShelfItemClick,
                ) { rawShelf ->
                    val onDeviceShelf = rawShelf
                        .applyCustomOrder(libraryCustomOrder[ON_DEVICE], librarySort)
                        .sortedForLibrary(librarySort, libraryRecents)
                    LibraryGridShelf(
                        shelf = onDeviceShelf,
                        onItemClick = onShelfItemClick,
                        onItemLongPress = onShelfItemLongPress,
                        onShowAll = { onShowAll(onDeviceShelf) },
                    )
                }
                return@LazyColumn
            }
            if (!signedIn) {
                val baseShelves = buildList {
                    if (deviceItems.isNotEmpty() && ON_DEVICE !in libraryHiddenSections) {
                        add(HomeShelf(title = ON_DEVICE, items = deviceItems))
                    }
                    if (PLAYLISTS !in libraryHiddenSections) {
                        add(HomeShelf(PLAYLISTS, emptyList()))
                    }
                }
                emitOrderedLibrarySections(
                    links = visibleLinks,
                    shelves = baseShelves,
                    order = librarySectionOrder,
                    onLinkClick = onShelfItemClick,
                ) { rawShelf ->
                    if (rawShelf.title == ON_DEVICE) {
                        val onDeviceShelf = rawShelf
                            .applyCustomOrder(libraryCustomOrder[ON_DEVICE], librarySort)
                            .sortedForLibrary(librarySort, libraryRecents)
                        LibraryGridShelf(
                            shelf = onDeviceShelf,
                            onItemClick = onShelfItemClick,
                            onItemLongPress = onShelfItemLongPress,
                            onShowAll = { onShowAll(onDeviceShelf) },
                        )
                    } else {
                        PlaylistShelf(
                            shelf = rawShelf,
                            onItemClick = onShelfItemClick,
                            onItemLongPress = onShelfItemLongPress,
                            onNewPlaylist = onNewPlaylist,
                            onImportSpotifyPlaylist = onImportSpotifyPlaylist,
                            onShowAll = { onShowAll(rawShelf) },
                            folders = if (onFolderClick != null) playlistFolders else emptyList(),
                            onFolderClick = onFolderClick,
                            onFolderLongPress = onFolderLongPress,
                            onNewFolder = onNewFolder,
                        )
                    }
                }
                item {
                    MessageState(
                        message = stringResource(Res.string.library_sign_in_description),
                        actionLabel = stringResource(Res.string.sign_in),
                        onAction = onSignIn,
                    )
                }
                return@LazyColumn
            }
            when (state) {
                is UiState.Loading -> {
                    val baseShelves = if (deviceItems.isNotEmpty() && ON_DEVICE !in libraryHiddenSections) {
                        listOf(HomeShelf(title = ON_DEVICE, items = deviceItems))
                    } else {
                        emptyList()
                    }
                    emitOrderedLibrarySections(
                        links = visibleLinks,
                        shelves = baseShelves,
                        order = librarySectionOrder,
                        onLinkClick = onShelfItemClick,
                    ) { rawShelf ->
                        val onDeviceShelf = rawShelf
                            .applyCustomOrder(libraryCustomOrder[ON_DEVICE], librarySort)
                            .sortedForLibrary(librarySort, libraryRecents)
                        LibraryGridShelf(
                            shelf = onDeviceShelf,
                            onItemClick = onShelfItemClick,
                            onItemLongPress = onShelfItemLongPress,
                            onShowAll = { onShowAll(onDeviceShelf) },
                        )
                    }
                    librarySkeleton()
                }
                is UiState.Error -> {
                    if (visibleLinks.isNotEmpty()) {
                        item(key = "links:0") { LibraryLinkList(links = visibleLinks, onClick = onShelfItemClick) }
                    }
                    item {
                        MessageState(state.message, actionLabel = stringResource(Res.string.retry), onAction = onRetry)
                    }
                }
                is UiState.Success -> {
                    // A fresh account has no Playlists shelf at all, and that
                    // is exactly the account most in need of the button that
                    // makes one — so the row is drawn either way, empty but
                    // for the tile that creates the first playlist.
                    val accountShelves = state.data.shelves.let { list ->
                        if (list.none { it.title == PLAYLISTS }) {
                            listOf(HomeShelf(PLAYLISTS, emptyList())) + list
                        } else {
                            list
                        }
                    }
                    val baseShelves = (if (deviceItems.isNotEmpty()) {
                        listOf(HomeShelf(title = ON_DEVICE, items = deviceItems)) + accountShelves
                    } else {
                        accountShelves
                    }).filter { it.title !in libraryHiddenSections }

                    emitOrderedLibrarySections(
                        links = visibleLinks,
                        shelves = baseShelves,
                        order = librarySectionOrder,
                        onLinkClick = onShelfItemClick,
                    ) { rawShelf ->
                        val custom = libraryCustomOrder[rawShelf.title]
                        val isExplicitCustom = librarySort == LibrarySort.CUSTOM && !custom.isNullOrEmpty()
                        val customApplied = rawShelf.applyCustomOrder(custom, librarySort)
                        val shelf = if (rawShelf.title == PLAYLISTS) {
                            when {
                                isExplicitCustom -> customApplied
                                librarySort == LibrarySort.DEFAULT -> customApplied.pinnedFirst(pinnedPlaylists)
                                else -> customApplied.pinnedFirst(pinnedPlaylists).sortedForLibrary(librarySort, libraryRecents)
                            }
                        } else {
                            if (isExplicitCustom || librarySort == LibrarySort.DEFAULT) customApplied
                            else customApplied.sortedForLibrary(librarySort, libraryRecents)
                        }
                        if (rawShelf.title == PLAYLISTS) {
                            PlaylistShelf(
                                shelf = rawShelf,
                                onItemClick = onShelfItemClick,
                                onItemLongPress = onShelfItemLongPress,
                                onNewPlaylist = onNewPlaylist,
                                onImportSpotifyPlaylist = onImportSpotifyPlaylist,
                                onShowAll = { onShowAll(rawShelf) },
                                trailingHeaderAction = if (onSearchSection != null) {
                                    {
                                        IconButton(
                                            onClick = { onSearchSection(LibrarySearchFilter.PLAYLISTS) },
                                            modifier = Modifier.size(32.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Search,
                                                contentDescription = stringResource(Res.string.search),
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(20.dp),
                                            )
                                        }
                                    }
                                } else null,
                                pinnedPlaylists = pinnedPlaylists,
                                folders = if (onFolderClick != null) playlistFolders else emptyList(),
                                onFolderClick = onFolderClick,
                                onFolderLongPress = onFolderLongPress,
                                onNewFolder = onNewFolder,
                                customOrder = custom,
                                librarySort = librarySort,
                                libraryRecents = libraryRecents,
                            )
                        } else {
                            val sectionFilter = when {
                                rawShelf.title.equals("Albums", ignoreCase = true) -> LibrarySearchFilter.ALBUMS
                                rawShelf.title.equals("Artists", ignoreCase = true) -> LibrarySearchFilter.ARTISTS
                                rawShelf.title.equals("Subscriptions", ignoreCase = true) -> LibrarySearchFilter.SUBSCRIPTIONS
                                else -> null
                            }
                            LibraryGridShelf(
                                shelf = shelf,
                                onItemClick = onShelfItemClick,
                                onItemLongPress = onShelfItemLongPress,
                                onShowAll = { onShowAll(rawShelf) },
                                trailingHeaderAction = if (sectionFilter != null && onSearchSection != null) {
                                    {
                                        IconButton(
                                            onClick = { onSearchSection(sectionFilter) },
                                            modifier = Modifier.size(32.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Search,
                                                contentDescription = stringResource(Res.string.search),
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(20.dp),
                                            )
                                        }
                                    }
                                } else null,
                            )
                        }
                    }
                }
            }
        }
    }
}

/** One of the Library's folder rows: the page [item] opens, behind [icon]. */
/** [logo], when set, is drawn in place of [icon] — a service's own mark. */
data class LibraryLink(val item: ShelfItem, val icon: ImageVector, val logo: DrawableResource? = null)

/**
 * The folders as a plain list — icon, name, chevron, hairlines between — the
 * way a music app's library has always opened, rather than as cards that all
 * look alike because none of them has artwork.
 */
@Composable
private fun LibraryLinkList(links: List<LibraryLink>, onClick: (ShelfItem) -> Unit) {
    Column(Modifier.padding(top = 4.dp, bottom = 22.dp)) {
        links.forEachIndexed { index, link ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 54.dp)
                    .clickable { onClick(link.item) }
                    .padding(horizontal = PAGE_GUTTER),
            ) {
                if (link.logo != null) {
                    // A mark, not a glyph: white on dark, black on light, with
                    // its cut-outs left clear.
                    Icon(
                        painter = painterResource(link.logo),
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onBackground,
                        modifier = Modifier.size(LINK_ICON_SIZE),
                    )
                } else {
                    Icon(
                        imageVector = link.icon,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(LINK_ICON_SIZE),
                    )
                }
                Spacer(Modifier.width(LINK_ICON_GAP))
                Text(
                    text = link.item.title,
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Icon(
                    imageVector = BitChordIcons.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = .6f),
                    modifier = Modifier.size(20.dp),
                )
            }
            if (index < links.lastIndex) {
                HorizontalDivider(
                    modifier = Modifier.padding(start = PAGE_GUTTER + LINK_ICON_SIZE + LINK_ICON_GAP),
                    thickness = 0.5.dp,
                    color = MaterialTheme.colorScheme.outline,
                )
            }
        }
    }
}

private val LINK_ICON_SIZE = 24.dp
private val LINK_ICON_GAP = 16.dp

/**
 * The one shelf on this page that can be written to: it leads with the tile
 * that creates a playlist, and holding a card gets rename and delete on top of
 * the queue actions every other shelf's menu offers.
 */
@Composable
private fun PlaylistShelf(
    shelf: HomeShelf,
    onItemClick: (ShelfItem) -> Unit,
    onItemLongPress: (ShelfItem) -> Unit,
    onNewPlaylist: () -> Unit,
    onImportSpotifyPlaylist: (() -> Unit)? = null,
    onShowAll: () -> Unit,
    trailingHeaderAction: (@Composable () -> Unit)? = null,
    pinnedPlaylists: List<String> = emptyList(),
    folders: List<PlaylistFolder> = emptyList(),
    onFolderClick: ((PlaylistFolder) -> Unit)? = null,
    onFolderLongPress: ((PlaylistFolder) -> Unit)? = null,
    onNewFolder: (() -> Unit)? = null,
    customOrder: List<String>? = null,
    librarySort: LibrarySort = LibrarySort.DEFAULT,
    libraryRecents: Map<String, Long> = emptyMap(),
) {
    val playlistsById = remember(shelf.items) { buildPlaylistLookupMap(shelf.items) }
    val foldersById = remember(folders) {
        folders.associateBy { it.id }
    }
    val combinedShelf = remember(
        shelf,
        folders,
        playlistsById,
        customOrder,
        librarySort,
        libraryRecents,
        pinnedPlaylists,
    ) {
        buildCombinedPlaylistsShelf(
            shelf = shelf,
            folders = folders,
            playlistsById = playlistsById,
            customOrder = customOrder,
            librarySort = librarySort,
            libraryRecents = libraryRecents,
            pinnedPlaylists = pinnedPlaylists,
        )
    }
    val creationCards: @Composable () -> Unit = {
        Row(horizontalArrangement = Arrangement.spacedBy(LIBRARY_GRID_SPACING)) {
            NewShelfCard(
                icon = BitChordIcons.Plus,
                label = stringResource(Res.string.new_playlist),
                subtitle = stringResource(Res.string.saved_to_youtube_music),
                onClick = onNewPlaylist,
            )
            if (onNewFolder != null) {
                NewShelfCard(
                    icon = Icons.Rounded.CreateNewFolder,
                    label = stringResource(Res.string.new_folder),
                    subtitle = stringResource(Res.string.create_folder_subtitle),
                    onClick = onNewFolder,
                )
            }
            if (onImportSpotifyPlaylist != null) {
                NewShelfCard(
                    icon = BitChordIcons.Download,
                    label = stringResource(Res.string.import_spotify),
                    subtitle = stringResource(Res.string.import_spotify_subtitle),
                    onClick = onImportSpotifyPlaylist,
                    logo = Res.drawable.spotify_logo,
                )
            }
        }
    }

    val hasAny = combinedShelf.items.isNotEmpty()

    LibraryGridShelf(
        shelf = combinedShelf,
        onItemClick = onItemClick,
        onItemLongPress = onItemLongPress,
        onShowAll = onShowAll,
        trailingHeaderAction = trailingHeaderAction,
        pinnedPlaylists = pinnedPlaylists,
        leadingCard = if (!hasAny) creationCards else null,
        trailingCard = if (hasAny) creationCards else null,
        foldersById = foldersById,
        playlistsById = playlistsById,
        onFolderClick = onFolderClick,
        onFolderLongPress = onFolderLongPress,
    )
}

/** A Library shelf's preview row never swipes past this many cards. */
private const val LIBRARY_ROW_MAX_ITEMS = 5

/**
 * A Library shelf: a sideways-scrolling row of [SHELF_CARD_WIDTH] cards, the
 * same as every other shelf, but stopped at [LIBRARY_ROW_MAX_ITEMS] rather
 * than left to run the shelf's whole length — with a "Show all" beside the
 * title whenever there's more than that, opening the rest as a
 * vertically-scrolling grid instead. See [LibraryGridPage].
 *
 * [leadingCard], if given, occupies the first slot and counts against that
 * cap — see [PlaylistShelf].
 */
@Composable
internal fun LibraryGridShelf(
    shelf: HomeShelf,
    onItemClick: (ShelfItem) -> Unit,
    onItemLongPress: (ShelfItem) -> Unit,
    onShowAll: () -> Unit,
    leadingCard: (@Composable () -> Unit)? = null,
    trailingCard: (@Composable () -> Unit)? = null,
    trailingHeaderAction: (@Composable () -> Unit)? = null,
    pinnedPlaylists: List<String> = emptyList(),
    foldersById: Map<String, PlaylistFolder> = emptyMap(),
    playlistsById: Map<String, ShelfItem> = emptyMap(),
    onFolderClick: ((PlaylistFolder) -> Unit)? = null,
    onFolderLongPress: ((PlaylistFolder) -> Unit)? = null,
) {
    val extraCount = (if (leadingCard != null) 1 else 0) + (if (trailingCard != null) 1 else 0)
    val remainingForItems = (LIBRARY_ROW_MAX_ITEMS - extraCount).coerceAtLeast(0)
    val visibleItems = shelf.items.take(remainingForItems)
    val cardKeys = remember(visibleItems) { shelfCardKeys(visibleItems) }
    val totalCount = shelf.items.size
    Column(Modifier.padding(bottom = 26.dp)) {
        SectionHeader(
            title = localizeShelfTitle(shelf.title),
            subtitle = shelf.subtitle,
            onShowAll = onShowAll.takeIf { totalCount > 1 || totalCount + extraCount > LIBRARY_ROW_MAX_ITEMS },
            trailingAction = trailingHeaderAction,
        )
        ShelfRow(
            contentPadding = PaddingValues(horizontal = PAGE_GUTTER),
            horizontalArrangement = Arrangement.spacedBy(LIBRARY_GRID_SPACING),
            flingBehavior = ScrollableDefaults.flingBehavior(),
        ) {
            leadingCard?.let { card -> item(key = "leading") { card() } }
            items(visibleItems.size, key = { cardKeys[it] }) { index ->
                val item = visibleItems[index]
                val folder = item.browseId?.let { foldersById[it] }
                if (folder != null && onFolderClick != null) {
                    PlaylistFolderCard(
                        folder = folder,
                        playlistsById = playlistsById,
                        onClick = { onFolderClick(folder) },
                        onLongPress = onFolderLongPress?.let { { it(folder) } },
                    )
                } else {
                    ShelfCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onLongPress = { onItemLongPress(item) },
                        isPinned = item.browseId != null && item.browseId in pinnedPlaylists,
                    )
                }
            }
            trailingCard?.let { card -> item(key = "trailing") { card() } }
        }
    }
}

/**
 * One key per card in a shelf row, unique however the cards repeat. A lazy row
 * throws on a key it has seen twice, and two cards can share a browse id (a
 * shelf that lists one twice) or, with none, a title. Prefixed so no card's
 * key can be the row's "leading" or "trailing" card's.
 */
internal fun shelfCardKeys(items: List<ShelfItem>): List<String> {
    val seen = HashMap<String, Int>()
    return items.map { item ->
        val base = "card:" + (item.browseId ?: item.videoId ?: item.title)
        val count = (seen[base] ?: 0) + 1
        seen[base] = count
        if (count == 1) base else "$base#$count"
    }
}

/**
 * Everything a Library shelf's "Show all" opens onto — the same cards, at the
 * same [libraryGrid] width, run down the screen instead of stopping at one row.
 */
@Composable
fun LibraryGridPage(
    shelf: HomeShelf,
    gridState: LazyGridState,
    onItemClick: (ShelfItem) -> Unit,
    onItemLongPress: (ShelfItem) -> Unit,
    contentPadding: PaddingValues,
    modifier: Modifier = Modifier,
    onNewPlaylist: (() -> Unit)? = null,
    onFolderClick: ((PlaylistFolder) -> Unit)? = null,
    onFolderLongPress: ((PlaylistFolder) -> Unit)? = null,
    onNewFolder: (() -> Unit)? = null,
    applyLibrarySort: Boolean = true,
) {
    // Re-read live rather than trusting [shelf] to already be sorted: this page
    // is opened from a snapshot (see `AppRoute.LibraryShowAll`), and a
    // pin toggled from this page's own long-press menu must move the card
    // immediately rather than waiting for the row underneath to be revisited.
    val pinnedPlaylists by AppUi.host.pinnedPlaylists.collectAsStateWithLifecycle()
    val librarySort by AppUi.host.librarySort.collectAsStateWithLifecycle()
    val libraryGridColumns by AppUi.host.libraryGridColumns.collectAsStateWithLifecycle()
    val libraryCustomOrder by AppUi.host.libraryCustomOrder.collectAsStateWithLifecycle()
    val libraryRecents by AppUi.host.libraryRecents.collectAsStateWithLifecycle()
    val playlistFolders by AppUi.host.playlistFolders.collectAsStateWithLifecycle()
    val isPlaylistsGrid = applyLibrarySort && shelf.title == PLAYLISTS
    val playlistsById = remember(shelf.items) {
        if (!isPlaylistsGrid) emptyMap() else buildPlaylistLookupMap(shelf.items)
    }
    val foldersById = remember(playlistFolders, isPlaylistsGrid) {
        if (isPlaylistsGrid) playlistFolders.associateBy { it.id } else emptyMap()
    }
    val sortedShelf = remember(
        shelf,
        applyLibrarySort,
        isPlaylistsGrid,
        playlistFolders,
        playlistsById,
        libraryCustomOrder,
        librarySort,
        libraryRecents,
        pinnedPlaylists,
    ) {
        if (!applyLibrarySort) {
            shelf
        } else if (isPlaylistsGrid) {
            buildCombinedPlaylistsShelf(
                shelf = shelf,
                folders = if (onFolderClick != null) playlistFolders else emptyList(),
                playlistsById = playlistsById,
                customOrder = libraryCustomOrder[shelf.title],
                librarySort = librarySort,
                libraryRecents = libraryRecents,
                pinnedPlaylists = pinnedPlaylists,
            )
        } else {
            val custom = libraryCustomOrder[shelf.title]
            val customOrdered = shelf.applyCustomOrder(custom, librarySort)
            if (librarySort == LibrarySort.CUSTOM && !custom.isNullOrEmpty()) {
                customOrdered
            } else {
                customOrdered.pinnedFirst(pinnedPlaylists).sortedForLibrary(librarySort, libraryRecents)
            }
        }
    }
    BoxWithConstraints(modifier.fillMaxSize()) {
        val grid = libraryGrid(maxWidth - PAGE_GUTTER * 2, preferredColumns = libraryGridColumns)
        val gridSpacing = if (grid.columns >= 3) 10.dp else LIBRARY_GRID_SPACING
        LazyVerticalGrid(
            columns = GridCells.Fixed(grid.columns),
            state = gridState,
            contentPadding = contentPadding,
            horizontalArrangement = Arrangement.spacedBy(gridSpacing),
            verticalArrangement = Arrangement.spacedBy(20.dp),
            modifier = Modifier.padding(horizontal = PAGE_GUTTER),
        ) {
            if (onNewPlaylist != null) {
                item(key = "leading") {
                    NewShelfCard(
                        icon = BitChordIcons.Plus,
                        label = stringResource(Res.string.new_playlist),
                        subtitle = stringResource(Res.string.saved_to_youtube_music),
                        onClick = onNewPlaylist,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            if (onNewFolder != null && isPlaylistsGrid) {
                item(key = "leading-folder") {
                    NewShelfCard(
                        icon = Icons.Rounded.CreateNewFolder,
                        label = stringResource(Res.string.new_folder),
                        subtitle = stringResource(Res.string.create_folder_subtitle),
                        onClick = onNewFolder,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
            itemsIndexed(sortedShelf.items, key = { idx, item -> "${shelfItemKey(item)}:$idx" }) { _, item ->
                val folder = item.browseId?.let { foldersById[it] }
                if (folder != null && onFolderClick != null) {
                    PlaylistFolderCard(
                        folder = folder,
                        playlistsById = playlistsById,
                        onClick = { onFolderClick(folder) },
                        onLongPress = onFolderLongPress?.let { { it(folder) } },
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    ShelfCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onLongPress = { onItemLongPress(item) },
                        modifier = Modifier.fillMaxWidth(),
                        isPinned = item.browseId != null && item.browseId in pinnedPlaylists,
                    )
                }
            }
        }
    }
}

/**
 * Full 2/3-column grid inside a user-created playlist folder, styled like
 * [LibraryGridPage] with live sorting, pinning, and column count.
 */
@Composable
fun PlaylistFolderGridPage(
    folder: PlaylistFolder,
    allPlaylists: List<ShelfItem>,
    gridState: LazyGridState,
    onItemClick: (ShelfItem) -> Unit,
    onItemLongPress: (ShelfItem) -> Unit,
    emptyMessage: String,
    emptyActionLabel: String,
    onAddPlaylists: () -> Unit,
    contentPadding: PaddingValues,
    modifier: Modifier = Modifier,
) {
    val pinnedPlaylists by AppUi.host.pinnedPlaylists.collectAsStateWithLifecycle()
    val librarySort by AppUi.host.librarySort.collectAsStateWithLifecycle()
    val libraryGridColumns by AppUi.host.libraryGridColumns.collectAsStateWithLifecycle()
    val libraryRecents by AppUi.host.libraryRecents.collectAsStateWithLifecycle()
    val folderShelf = remember(folder.playlistIds, allPlaylists, pinnedPlaylists, librarySort, libraryRecents) {
        val byId = buildPlaylistLookupMap(allPlaylists)
        val members = folder.playlistIds.mapNotNull { byId[it] ?: byId[it.removePrefix("VL")] }
        HomeShelf(title = folder.name, items = members)
            .pinnedFirst(pinnedPlaylists)
            .sortedForLibrary(librarySort, libraryRecents)
    }
    if (folderShelf.items.isEmpty()) {
        Box(
            modifier = modifier.fillMaxSize().padding(contentPadding),
            contentAlignment = Alignment.Center,
        ) {
            MessageState(
                message = emptyMessage,
                actionLabel = emptyActionLabel,
                onAction = onAddPlaylists,
            )
        }
        return
    }
    BoxWithConstraints(modifier.fillMaxSize()) {
        val grid = libraryGrid(maxWidth - PAGE_GUTTER * 2, preferredColumns = libraryGridColumns)
        val gridSpacing = if (grid.columns >= 3) 10.dp else LIBRARY_GRID_SPACING
        LazyVerticalGrid(
            columns = GridCells.Fixed(grid.columns),
            state = gridState,
            contentPadding = contentPadding,
            horizontalArrangement = Arrangement.spacedBy(gridSpacing),
            verticalArrangement = Arrangement.spacedBy(20.dp),
            modifier = Modifier.padding(horizontal = PAGE_GUTTER),
        ) {
            itemsIndexed(folderShelf.items, key = { idx, item -> "${shelfItemKey(item)}:$idx" }) { _, item ->
                ShelfCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onLongPress = { onItemLongPress(item) },
                    modifier = Modifier.fillMaxWidth(),
                    isPinned = item.browseId != null && item.browseId in pinnedPlaylists,
                )
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun PlaylistFolderCard(
    folder: PlaylistFolder,
    playlistsById: Map<String, ShelfItem>,
    onClick: () -> Unit,
    onLongPress: (() -> Unit)? = null,
    modifier: Modifier = Modifier.width(SHELF_CARD_WIDTH),
) {
    val members = remember(folder.playlistIds, playlistsById) {
        folder.playlistIds.mapNotNull { playlistsById[it] }
    }
    val thumbs = remember(members) {
        members.mapNotNull { it.thumbnailUrl }.distinct().take(4)
    }
    val count = members.size
    val subtitle = when (count) {
        0 -> stringResource(Res.string.folder_subtitle_empty)
        1 -> stringResource(Res.string.folder_subtitle_one)
        else -> stringResource(Res.string.folder_subtitle_many, count)
    }
    Column(
        modifier = modifier
            .longPressMenuClickable(onClick = onClick, onLongClick = onLongPress)
            .contextClick(onLongPress),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(12.dp))
                .thumbnailBorder(RoundedCornerShape(12.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.Center,
        ) {
            if (thumbs.isEmpty()) {
                Icon(
                    imageVector = Icons.Rounded.Folder,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(38.dp),
                )
            } else {
                Column(
                    modifier = Modifier.fillMaxSize().padding(3.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Row(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        FolderMosaicCell(thumbs.getOrNull(0), Modifier.weight(1f).fillMaxSize())
                        FolderMosaicCell(thumbs.getOrNull(1), Modifier.weight(1f).fillMaxSize())
                    }
                    Row(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        FolderMosaicCell(thumbs.getOrNull(2), Modifier.weight(1f).fillMaxSize())
                        FolderMosaicCell(thumbs.getOrNull(3), Modifier.weight(1f).fillMaxSize())
                    }
                }
            }
        }
        Spacer(Modifier.height(10.dp))
        Text(
            text = folder.name,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onBackground,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun FolderMosaicCell(url: String?, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(6.dp))
            .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.45f)),
        contentAlignment = Alignment.Center,
    ) {
        if (!url.isNullOrBlank()) {
            AsyncImage(
                model = url.artworkAt(CARD_ART_PX),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Icon(
                imageVector = Icons.Rounded.Folder,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f),
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

/**
 * Moves whichever of this shelf's cards are in [pinned] to the front, in the
 * order they were pinned, leaving everything else in its existing order behind
 * them.
 *
 * A no-op on any shelf that isn't Playlists: [pinned] only ever holds playlist
 * browse ids, so an album or artist shelf never has a card that matches.
 */
private fun HomeShelf.pinnedFirst(pinned: List<String>): HomeShelf {
    if (pinned.isEmpty()) return this
    val byId = items.filter { it.browseId != null }.associateBy { it.browseId }
    val pinnedItems = pinned.mapNotNull { byId[it] }
    if (pinnedItems.isEmpty()) return this
    val pinnedSet = pinnedItems.toSet()
    return copy(items = pinnedItems + items.filter { it !in pinnedSet })
}

internal fun HomeShelf.sortedForLibrary(
    sort: LibrarySort,
    recents: Map<String, Long> = emptyMap(),
): HomeShelf = when (sort) {
    LibrarySort.DEFAULT, LibrarySort.CUSTOM -> this
    LibrarySort.RECENTLY_PLAYED -> copy(
        items = items.withIndex()
            .sortedWith(
                compareByDescending<IndexedValue<ShelfItem>> {
                    val key = shelfItemKey(it.value)
                    recents[key] ?: recents[key.removePrefix("MPLA")] ?: 0L
                }.thenBy { it.index },
            )
            .map { it.value },
    )
    LibrarySort.TITLE_ASC -> copy(items = items.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.title }))
    LibrarySort.TITLE_DESC -> copy(
        items = items.sortedWith(compareByDescending(String.CASE_INSENSITIVE_ORDER) { it.title }),
    )
}

private fun List<PlaylistFolder>.sortedForLibrary(
    sort: LibrarySort,
    recents: Map<String, Long>,
): List<PlaylistFolder> = when (sort) {
    LibrarySort.DEFAULT, LibrarySort.CUSTOM -> this
    LibrarySort.RECENTLY_PLAYED -> withIndex()
        .sortedWith(
            compareByDescending<IndexedValue<PlaylistFolder>> { entry ->
                entry.value.playlistIds.maxOfOrNull { recents[it] ?: 0L } ?: 0L
            }.thenBy { it.index },
        )
        .map { it.value }
    LibrarySort.TITLE_ASC -> sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.name })
    LibrarySort.TITLE_DESC -> sortedWith(compareByDescending(String.CASE_INSENSITIVE_ORDER) { it.name })
}

internal fun buildPlaylistLookupMap(items: List<ShelfItem>): Map<String, ShelfItem> {
    if (items.isEmpty()) return emptyMap()
    val map = LinkedHashMap<String, ShelfItem>(items.size * 2)
    for (item in items) {
        val raw = item.browseId?.trim()?.takeIf { it.isNotEmpty() } ?: continue
        map.putIfAbsent(raw, item)
        val bare = raw.removePrefix("VL")
        map.putIfAbsent(bare, item)
        if (!raw.startsWith("VL") && !raw.startsWith("folder:") && !raw.startsWith("local:")) {
            map.putIfAbsent("VL$bare", item)
        }
    }
    return map
}

/**
 * Builds the combined Playlists shelf with unfiled playlists FIRST and user
 * playlist folders AFTER by default, then applies custom order, pinning, and
 * active library sort across both playlists and folders together.
 */
fun buildCombinedPlaylistsShelf(
    shelf: HomeShelf,
    folders: List<PlaylistFolder>,
    playlistsById: Map<String, ShelfItem> = buildPlaylistLookupMap(shelf.items),
    customOrder: List<String>? = null,
    librarySort: LibrarySort = LibrarySort.DEFAULT,
    libraryRecents: Map<String, Long> = emptyMap(),
    pinnedPlaylists: List<String> = emptyList(),
): HomeShelf {
    val filedIds = HashSet<String>(folders.size * 4).apply {
        for (folder in folders) {
            for (raw in folder.playlistIds) {
                val id = raw.trim()
                if (id.isEmpty()) continue
                add(id)
                val bare = id.removePrefix("VL")
                add(bare)
                add("VL$bare")
            }
        }
    }
    val unfiled = if (filedIds.isEmpty()) shelf.items else shelf.items.filter { it.browseId !in filedIds }
    val folderItems = folders.map { folder ->
        val members = folder.playlistIds.mapNotNull { playlistsById[it] ?: playlistsById[it.removePrefix("VL")] }
        val count = members.size
        val subtitle = when (count) {
            0 -> "Dossier vide"
            1 -> "1 playlist"
            else -> "$count playlists"
        }
        ShelfItem(
            title = folder.name,
            subtitle = subtitle,
            thumbnailUrl = members.firstNotNullOfOrNull { it.thumbnailUrl },
            videoId = null,
            browseId = folder.id,
        )
    }
    // By default, folders sit AFTER playlists.
    val combined = shelf.copy(items = unfiled + folderItems)
    val effectiveRecents = if (folders.isEmpty() || libraryRecents.isEmpty()) {
        libraryRecents
    } else {
        val augmented = HashMap(libraryRecents)
        for (folder in folders) {
            val maxMemberTs = folder.playlistIds.maxOfOrNull { id ->
                libraryRecents[id] ?: libraryRecents[id.removePrefix("VL")] ?: 0L
            } ?: 0L
            val ownTs = libraryRecents[folder.id] ?: 0L
            val best = maxOf(maxMemberTs, ownTs)
            if (best > 0L) augmented[folder.id] = best
        }
        augmented
    }
    val isExplicitCustom = librarySort == LibrarySort.CUSTOM && !customOrder.isNullOrEmpty()
    val customApplied = combined.applyCustomOrder(customOrder, librarySort)
    return when {
        isExplicitCustom -> customApplied
        librarySort == LibrarySort.DEFAULT -> customApplied.pinnedFirst(pinnedPlaylists)
        else -> customApplied.pinnedFirst(pinnedPlaylists).sortedForLibrary(librarySort, effectiveRecents)
    }
}

fun shelfItemKey(item: ShelfItem): String =
    item.browseId ?: item.videoId ?: item.title

private fun HomeShelf.applyCustomOrder(customKeys: List<String>?, sort: LibrarySort): HomeShelf {
    if (customKeys.isNullOrEmpty() || (sort != LibrarySort.CUSTOM && sort != LibrarySort.DEFAULT)) return this
    val indexByKey = HashMap<String, Int>(customKeys.size)
    customKeys.forEachIndexed { index, key -> indexByKey.putIfAbsent(key, index) }
    val ordered = items.withIndex()
        .sortedWith(compareBy<IndexedValue<ShelfItem>> { indexByKey[shelfItemKey(it.value)] ?: Int.MAX_VALUE }.thenBy { it.index })
        .map { it.value }
    return copy(items = ordered)
}

fun libraryLinkSectionKey(browseId: String): String = "link:$browseId"

private sealed interface LibraryOrderedSection {
    val key: String
    data class Link(val link: LibraryLink) : LibraryOrderedSection {
        override val key: String get() = libraryLinkSectionKey(link.item.browseId.orEmpty())
    }
    data class Shelf(val shelf: HomeShelf) : LibraryOrderedSection {
        override val key: String get() = shelf.title
    }
}

private fun LazyListScope.emitOrderedLibrarySections(
    links: List<LibraryLink>,
    shelves: List<HomeShelf>,
    order: List<String>,
    onLinkClick: (ShelfItem) -> Unit,
    renderShelf: @Composable (HomeShelf) -> Unit,
) {
    val combined = buildList {
        links.forEach { add(LibraryOrderedSection.Link(it)) }
        shelves.forEach { add(LibraryOrderedSection.Shelf(it)) }
    }
    val ordered = if (order.isEmpty()) {
        combined
    } else {
        val indexByKey = HashMap<String, Int>(order.size)
        order.forEachIndexed { index, k -> indexByKey.putIfAbsent(k, index) }
        combined.withIndex()
            .sortedWith(compareBy<IndexedValue<LibraryOrderedSection>> { indexByKey[it.value.key] ?: Int.MAX_VALUE }.thenBy { it.index })
            .map { it.value }
    }
    var i = 0
    var linkGroupIdx = 0
    while (i < ordered.size) {
        val entry = ordered[i]
        if (entry is LibraryOrderedSection.Link) {
            val group = mutableListOf<LibraryLink>()
            while (i < ordered.size && ordered[i] is LibraryOrderedSection.Link) {
                group += (ordered[i] as LibraryOrderedSection.Link).link
                i++
            }
            val groupKey = "links:${linkGroupIdx++}:${group.firstOrNull()?.item?.browseId.orEmpty()}"
            item(key = groupKey) {
                LibraryLinkList(links = group, onClick = onLinkClick)
            }
        } else {
            val shelf = (entry as LibraryOrderedSection.Shelf).shelf
            item(key = "shelf:${shelf.title}") {
                renderShelf(shelf)
            }
            i++
        }
    }
}

/** The library feed whose cards are the account's own — see [PlaylistShelf]. */
private const val PLAYLISTS = YtMusicRepository.PLAYLISTS_SHELF
private const val ON_DEVICE = YtMusicRepository.ON_DEVICE_SHELF
