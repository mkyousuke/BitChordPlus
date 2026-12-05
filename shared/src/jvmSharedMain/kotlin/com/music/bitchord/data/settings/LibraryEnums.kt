package com.music.bitchord.data.settings

import kotlinx.serialization.Serializable

/**
 * Stable persisted ordering for a Library "Show all" grid — playlists, albums,
 * or artists.
 */
enum class LibrarySort {
    /** Whatever order the shelf itself arrived in — YouTube Music's own. */
    DEFAULT,
    /** User-defined drag/move order persisted per shelf. */
    CUSTOM,
    /** Ordered most-recently-played/opened first, falling back to default order. */
    RECENTLY_PLAYED,
    TITLE_ASC,
    TITLE_DESC,
}

/** Display mode for music lists: compact rows or grid cards. */
enum class LibraryViewType {
    LIST,
    GRID,
}

/** A user-created folder grouping Library playlists together. */
@Serializable
data class PlaylistFolder(
    val id: String,
    val name: String,
    val playlistIds: List<String> = emptyList(),
    val color: String = "#ff0033",
    val updatedAt: Long = 0L,
)
