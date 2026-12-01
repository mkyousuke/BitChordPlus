package com.music.bitchord.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Sort
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.music.bitchord.data.model.HomeShelf
import com.music.bitchord.data.model.MoodGenre
import com.music.bitchord.data.model.MoodGenreSection
import com.music.bitchord.data.model.ShelfItem
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.model.UiState
import com.music.bitchord.sharedui.resources.Res
import com.music.bitchord.sharedui.resources.explore
import com.music.bitchord.sharedui.resources.retry
import com.music.bitchord.ui.components.MessageState
import com.music.bitchord.ui.components.PAGE_GUTTER
import com.music.bitchord.ui.components.PullToRefresh
import com.music.bitchord.ui.components.feedSkeleton
import org.jetbrains.compose.resources.stringResource

enum class ExploreSort(val label: String) {
    DEFAULT("Par défaut"),
    FOLLOWED_ARTISTS("Artistes suivis"),
    RECENTLY_PLAYED("Récemment écoutés"),
    TITLE_ASC("Titre (A–Z)"),
    TITLE_DESC("Titre (Z–A)"),
}

private val EXPLORE_SPLIT_REGEX = Regex("""•|·|,|&|\bfeat\.?\b|\bft\.?\b|\bavec\b""", RegexOption.IGNORE_CASE)
private val COMBINING_MARKS_REGEX = Regex("""\p{InCombiningDiacriticalMarks}+""")

fun String.foldArtistKey(): String = java.text.Normalizer
    .normalize(trim().lowercase(), java.text.Normalizer.Form.NFD)
    .replace(COMBINING_MARKS_REGEX, "")
    .replace("$", "s")

private fun ShelfItem.matchesFollowedArtist(followedArtists: Set<String>): Boolean {
    if (followedArtists.isEmpty()) return false
    val titleNorm = title.foldArtistKey()
    if (titleNorm in followedArtists) return true
    val parts = subtitle.split(EXPLORE_SPLIT_REGEX)
        .map { it.foldArtistKey() }
        .filter { it.isNotEmpty() && it !in setOf("album", "single", "ep", "playlist", "chanson", "titre") }
    return parts.any { token ->
        token in followedArtists || followedArtists.any { a -> a.length >= 3 && (token.contains(a) || a.contains(token)) }
    }
}

fun HomeShelf.sortedForExplore(
    sort: ExploreSort,
    followedArtists: Set<String>,
    recents: Map<String, Long>,
): HomeShelf = when (sort) {
    ExploreSort.DEFAULT -> this
    ExploreSort.FOLLOWED_ARTISTS -> if (followedArtists.isEmpty()) this else copy(
        items = items.withIndex()
            .sortedWith(
                compareBy<IndexedValue<ShelfItem>> { if (it.value.matchesFollowedArtist(followedArtists)) 0 else 1 }
                    .thenBy { it.index },
            )
            .map { it.value },
    )
    ExploreSort.RECENTLY_PLAYED -> copy(
        items = items.withIndex()
            .sortedWith(
                compareByDescending<IndexedValue<ShelfItem>> {
                    val key = shelfItemKey(it.value)
                    recents[key] ?: recents[key.removePrefix("MPLA")] ?: 0L
                }.thenBy { it.index },
            )
            .map { it.value },
    )
    ExploreSort.TITLE_ASC -> copy(
        items = items.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.title }),
    )
    ExploreSort.TITLE_DESC -> copy(
        items = items.sortedWith(compareByDescending(String.CASE_INSENSITIVE_ORDER) { it.title }),
    )
}

/**
 * Explore tab ("Explorer"): showcases YouTube Music new albums/singles,
 * trending songs/charts shelves, and mood & genre cards matching Desktop.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewReleasesScreen(
    state: UiState<List<HomeShelf>>,
    listState: LazyListState,
    onShelfItemClick: (ShelfItem, String) -> Unit,
    onShelfItemLongPress: ((ShelfItem) -> Unit)? = null,
    onRetry: () -> Unit,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    pullState: PullToRefreshState,
    contentPadding: PaddingValues,
    modifier: Modifier = Modifier,
    currentSong: Song? = null,
    isPlaying: Boolean = false,
    showTitle: Boolean = true,
    onShowAll: ((HomeShelf) -> Unit)? = null,
    moodsState: UiState<List<MoodGenreSection>> = UiState.Success(emptyList()),
    onCategoryClick: ((MoodGenre) -> Unit)? = null,
    sort: ExploreSort = ExploreSort.DEFAULT,
    onSortChange: ((ExploreSort) -> Unit)? = null,
    followedArtists: Set<String> = emptySet(),
    recents: Map<String, Long> = emptyMap(),
) {
    var sortMenuExpanded by remember { mutableStateOf(false) }
    PullToRefresh(
        refreshing = refreshing,
        onRefresh = onRefresh,
        state = pullState,
        modifier = modifier,
    ) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val columns = moodColumns(maxWidth)
            LazyColumn(
                state = listState,
                contentPadding = contentPadding,
                modifier = Modifier.fillMaxSize(),
            ) {
                if (showTitle) {
                    item(key = "explore:title") {
                        Text(
                            text = stringResource(Res.string.explore),
                            style = MaterialTheme.typography.displayLarge,
                            color = MaterialTheme.colorScheme.onBackground,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(
                                    start = PAGE_GUTTER,
                                    end = PAGE_GUTTER,
                                    top = 8.dp,
                                    bottom = 14.dp,
                                ),
                        )
                    }
                }
                when (state) {
                    UiState.Loading -> feedSkeleton()
                    is UiState.Error -> item(key = "explore:error") {
                        MessageState(
                            message = state.message,
                            actionLabel = stringResource(Res.string.retry),
                            onAction = onRetry,
                        )
                    }
                    is UiState.Success -> {
                        val sortedShelves = state.data.map { shelf ->
                            shelf.sortedForExplore(sort, followedArtists, recents)
                        }
                        itemsIndexedShelves(
                            shelves = sortedShelves,
                            onItemClick = onShelfItemClick,
                            onItemLongPress = onShelfItemLongPress,
                            currentSong = currentSong,
                            isPlaying = isPlaying,
                            onShowAll = onShowAll,
                        )
                    }
                }

                if (onCategoryClick != null) {
                    when (moodsState) {
                        UiState.Loading -> if (state is UiState.Success) {
                            item(key = "explore:moods-skel") {
                                Spacer(Modifier.height(12.dp))
                                ExploreSkeletonRows(columns)
                            }
                        }
                        is UiState.Success -> {
                            val seenTitles = HashSet<String>()
                            val rows = moodsState.data.flatMap(MoodGenreSection::items)
                                .distinctBy { it.browseId to it.params }
                                .filter { seenTitles.add(it.title.trim().lowercase()) }
                                .chunked(columns)
                            if (rows.isNotEmpty()) {
                                item(key = "explore:moods-heading") {
                                    Text(
                                        text = "Ambiances et genres",
                                        style = MaterialTheme.typography.headlineMedium,
                                        color = MaterialTheme.colorScheme.onBackground,
                                        modifier = Modifier.padding(
                                            start = PAGE_GUTTER,
                                            end = PAGE_GUTTER,
                                            top = 14.dp,
                                            bottom = 12.dp,
                                        ),
                                    )
                                }
                                items(rows, key = { row -> "mood:" + row.first().let { "${it.browseId}|${it.params}" } }) { row ->
                                    MoodGenreRow(row = row, columns = columns, onCategoryClick = onCategoryClick)
                                }
                            }
                        }
                        is UiState.Error -> Unit
                    }
                }
            }
        }
    }
}
