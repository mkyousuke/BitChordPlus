package com.music.bitchord.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import com.music.bitchord.data.canvas.CanvasArtwork
import com.music.bitchord.data.settings.LibrarySort
import com.music.bitchord.data.settings.PlaylistFolder
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * What the shared pages — Home, Explore, Library, Search and the rows they are
 * built from — need from the app around them: a handful of the user's settings
 * and which tracks are on disk. The phone answers from `AppSettings` and
 * `Downloads`, the desktop from its own stores; the pages read the same values
 * either way. Installed once at start, beside [com.music.bitchord.ui.player.PlayerPlatform].
 */
interface AppUiHost {
    /** A swipe on a track row plays it next rather than adding it to the end of the queue. */
    val swipeToPlayNext: StateFlow<Boolean>

    /** Playlist browse ids pinned to the front of the Library's Playlists shelf, in pin order. */
    val pinnedPlaylists: StateFlow<List<String>>

    /** How a Library "Show all" grid is ordered. */
    val librarySort: StateFlow<LibrarySort>

    /** Preferred column count (2 or 3) on Library "Show all" grids (Albums, Playlists, Artists). */
    val libraryGridColumns: StateFlow<Int> get() = DefaultLibraryGridColumns

    /** Ordered list of Library section identifiers/titles for the Library tab. */
    val librarySectionOrder: StateFlow<List<String>> get() = EmptyStringList

    /** Hidden Library section keys (`"link:<browseId>"` or shelf title). */
    val libraryHiddenSections: StateFlow<Set<String>> get() = EmptyStringSet

    /** Per-shelf manual item order (`shelf.title` -> ordered item keys). */
    val libraryCustomOrder: StateFlow<Map<String, List<String>>> get() = EmptyCustomOrder

    /** User-created playlist folders inside Library → Playlists. */
    val playlistFolders: StateFlow<List<PlaylistFolder>> get() = EmptyPlaylistFolders

    /** Last opened / played timestamp (epoch ms) keyed by browseId / shelf key. */
    val libraryRecents: StateFlow<Map<String, Long>> get() = EmptyLibraryRecents

    /** True when the app is in Offline Mode (showing only downloaded/local music). */
    val offlineMode: StateFlow<Boolean> get() = DefaultFalseState

    /** True when the device currently has an active internet connection. */
    val isNetworkConnected: StateFlow<Boolean> get() = DefaultTrueState

    fun setOfflineMode(enabled: Boolean) {}

    fun setLibraryGridColumns(columns: Int) {}

    fun setLibrarySectionOrder(order: List<String>) {}

    fun setLibraryCustomOrder(shelfTitle: String, ids: List<String>) {}

    fun createPlaylistFolder(name: String, initialPlaylistIds: List<String> = emptyList()): String = ""

    fun renamePlaylistFolder(folderId: String, name: String) {}

    fun deletePlaylistFolder(folderId: String) {}

    fun setPlaylistInFolder(folderId: String, playlistId: String, included: Boolean) {}

    fun setFoldersForPlaylist(playlistId: String, folderIds: Set<String>) {}

    fun recordLibraryRecent(vararg ids: String) {}

    /** Video ids of the tracks already downloaded, for the mark on their rows. */
    @Composable
    fun downloadedIds(): Set<String>

    /**
     * A release's motion cover, for Home's Top Picks — the same lookup the
     * album page makes. Null is the normal answer, and the only one where the
     * user has animated artwork off or the platform has no lookup.
     */
    suspend fun releaseMotion(album: String, artist: String): CanvasArtwork? = null

    /**
     * Apple Music's looping clip of the YouTube artist [browseId], billed as
     * [artistName], for Home's Top Picks. Null as for [releaseMotion].
     */
    suspend fun artistMotion(browseId: String, artistName: String): CanvasArtwork? = null

    /** Cached Apple Music profile photo for a Library artist card (`UC...`), if already resolved. */
    fun cachedArtistPhoto(browseId: String): String? = null

    /** Resolves and caches the Apple Music profile photo for a Library artist card (`UC...`). */
    suspend fun artistPhoto(browseId: String, artistName: String): String? = null
}

object AppUi {
    @Volatile
    private var installed: AppUiHost? = null

    fun install(host: AppUiHost) {
        installed = host
    }

    val host: AppUiHost
        get() = checkNotNull(installed) { "AppUi.install was not called" }
}

/**
 * Whether the feeds answer a pull at the top with a refresh.
 *
 * On a phone that is a drag with a finger. A window has no such gesture — only
 * the mouse wheel, which scrolling up past the top of a page would turn into a
 * refresh nobody asked for — so the desktop switches it off.
 */
val LocalPullToRefreshEnabled = staticCompositionLocalOf { true }

private val DefaultLibraryGridColumns = MutableStateFlow(2)
private val DefaultFalseState = MutableStateFlow(false)
private val DefaultTrueState = MutableStateFlow(true)
private val EmptyStringList = MutableStateFlow<List<String>>(emptyList())
private val EmptyStringSet = MutableStateFlow<Set<String>>(emptySet())
private val EmptyCustomOrder = MutableStateFlow<Map<String, List<String>>>(emptyMap())
private val EmptyPlaylistFolders = MutableStateFlow<List<PlaylistFolder>>(emptyList())
private val EmptyLibraryRecents = MutableStateFlow<Map<String, Long>>(emptyMap())
