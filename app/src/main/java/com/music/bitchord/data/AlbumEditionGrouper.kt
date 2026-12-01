package com.music.bitchord.data

import com.music.bitchord.data.model.HomeShelf
import com.music.bitchord.data.model.ShelfItem
import java.util.concurrent.ConcurrentHashMap

/**
 * Collapses alternate album editions (Deluxe, Réédition, Explicit, Expanded, Remastered, etc.)
 * out of artist discography shelves so only the primary version is listed on the artist page,
 * while surfacing those alternate editions in an "Autres versions" shelf at the bottom of the
 * album's own page.
 */
object AlbumEditionGrouper {

    private val byBrowseId = ConcurrentHashMap<String, List<ShelfItem>>()
    private val byCanonicalTitle = ConcurrentHashMap<String, List<ShelfItem>>()

    private val PAREN_SUFFIX = Regex(
        """\s*[\(\[][^\)\]]*\b(deluxe|r[ée][eé]dition|reedition|reissue|extended|expanded|bonus|anniversary|remaster(?:ed)?|explicit|clean|edited|complete|special|collector|edition|[ée]dition|version|instrumental|sped\s*up|slowed|tour|digital|platinum|gold|acoustic|live|standard|intl|international)\b[^\)\]]*[\)\]]""",
        RegexOption.IGNORE_CASE,
    )

    private val DASH_SUFFIX = Regex(
        """\s*[-–—]\s*(deluxe|r[ée][eé]dition|reedition|reissue|extended|expanded|bonus|anniversary|remaster(?:ed)?|explicit(?:\s+version)?|clean(?:\s+version)?|edited|complete|special(?:\s+edition)?|super\s+deluxe|collector(?:'s)?(?:\s+edition)?|standard|intl|international|edition|version|instrumental|sped\s*up|slowed).*$""",
        RegexOption.IGNORE_CASE,
    )

    private val EDITION_KEYWORDS = Regex(
        """\b(deluxe|r[ée][eé]dition|reedition|reissue|extended|expanded|bonus|anniversary|remaster(?:ed)?|complete|special|super\s+deluxe|collector|tour|digital|platinum|gold)\b""",
        RegexOption.IGNORE_CASE,
    )

    private val VARIANT_KEYWORDS = Regex(
        """\b(explicit|clean|edited)\b""",
        RegexOption.IGNORE_CASE,
    )

    private val ALT_AUDIO_KEYWORDS = Regex(
        """\b(instrumental|sped\s*up|slowed|acoustic|live)\b""",
        RegexOption.IGNORE_CASE,
    )

    fun canonicalAlbumTitle(title: String): String {
        var current = title.trim()
        while (true) {
            val strippedParen = current.replace(PAREN_SUFFIX, "").trim()
            val strippedDash = strippedParen.replace(DASH_SUFFIX, "").trim()
            if (strippedDash == current || strippedDash.isEmpty()) break
            current = strippedDash
        }
        return current.lowercase()
            .replace(Regex("""\s+"""), " ")
            .trim()
            .ifEmpty { title.trim().lowercase() }
    }

    fun editionPenalty(item: ShelfItem): Int {
        val t = item.title
        return when {
            ALT_AUDIO_KEYWORDS.containsMatchIn(t) -> 3
            EDITION_KEYWORDS.containsMatchIn(t) -> 2
            VARIANT_KEYWORDS.containsMatchIn(t) -> 1
            else -> 0
        }
    }

    fun isDiscographyShelf(title: String): Boolean {
        val low = title.lowercase()
        if ("library" in low || "bibliothèque" in low || "other version" in low || "autres version" in low) {
            return false
        }
        return "album" in low || "single" in low || "ep" in low || "discograph" in low
    }

    fun collapseArtistDiscographyShelves(sections: List<HomeShelf>): List<HomeShelf> {
        return sections.map { shelf ->
            if (!isDiscographyShelf(shelf.title) || shelf.items.size <= 1) {
                shelf
            } else {
                val groups = LinkedHashMap<String, MutableList<ShelfItem>>()
                for (item in shelf.items) {
                    val key = canonicalAlbumTitle(item.title)
                    groups.getOrPut(key) { mutableListOf() }.add(item)
                }
                val collapsed = ArrayList<ShelfItem>(groups.size)
                for ((canonicalKey, editions) in groups) {
                    val primary = editions.withIndex()
                        .minWith(compareBy<IndexedValue<ShelfItem>>({ editionPenalty(it.value) }, { it.index }))
                        .value
                    collapsed += primary
                    if (editions.size > 1) {
                        val cleanEditions = editions.distinctBy { it.browseId ?: it.title }
                        byCanonicalTitle[canonicalKey] = cleanEditions
                        for (ed in cleanEditions) {
                            ed.browseId?.takeIf { it.isNotBlank() }?.let { id ->
                                byBrowseId[id] = cleanEditions
                            }
                        }
                    }
                }
                shelf.copy(items = collapsed)
            }
        }
    }

    fun enrichAlbumSectionsWithOtherVersions(
        sections: List<HomeShelf>,
        albumBrowseId: String,
        albumTitle: String,
    ): List<HomeShelf> {
        val canonical = canonicalAlbumTitle(albumTitle)
        val registered = byBrowseId[albumBrowseId]
            ?: byCanonicalTitle[canonical]
            ?: emptyList()
        val siblings = registered.filter { item ->
            val id = item.browseId
            id != null && id != albumBrowseId
        }

        val matchingShelves = sections.filter {
            val low = it.title.lowercase()
            "other version" in low || "autres version" in low
        }
        val baseItems = matchingShelves.flatMap { it.items }
        val existingIds = baseItems.mapNotNullTo(HashSet()) { it.browseId }
        val combined = (baseItems + siblings.filter { it.browseId !in existingIds })
            .distinctBy { it.browseId ?: it.title }
        if (combined.isEmpty()) return emptyList()
        return listOf(HomeShelf(title = "Autres versions", items = combined))
    }
}
