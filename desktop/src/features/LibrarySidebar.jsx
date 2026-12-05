import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownUp,
  Check,
  Disc3,
  FolderPlus,
  Heart,
  Library,
  ListMusic,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  Plus,
  UserRound,
  X,
} from "lucide-react";
import { artProxy, pickThumb, useApp } from "../core/app-context.js";
import { useI18n } from "../core/i18n.js";
import {
  getPinnedKeys,
  LIBRARY_PINS_EVENT,
  makePinKey,
  toggleLibraryPin,
} from "./LibraryPins.js";
import {
  LibrarySearchLoupe,
  normalizePlaylistId,
  PlaylistFolderModal,
  SidebarFolderGroup,
  stripSearchAccents,
  usePlaylistFolders,
} from "./PlaylistFolders.jsx";

const RECENCY_KEY = "ytm_bc_v1_lib_recency";
const FILTER_KEY = "ytm_bc_v1_lib_filter";
const SORT_KEY = "ytm_bc_v1_lib_sort";
const ARTIST_AVATAR_CACHE_KEY = "ytm_bc_v1_artist_avatars";
const APPLE_AVATAR_CACHE_KEY = "ytm_bc_v1_apple_artist_avatars";
const ARTIST_AVATAR_TTL = 7 * 24 * 60 * 60 * 1000;

function readCachedMap(storageKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    const now = Date.now();
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v.url === "string" && now - (v.ts || 0) < ARTIST_AVATAR_TTL) {
        out[k] = v.url;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeCachedMap(storageKey, updates) {
  try {
    const existing = JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    const now = Date.now();
    for (const [k, url] of Object.entries(updates)) {
      if (url) existing[k] = { url, ts: now };
    }
    const keys = Object.keys(existing);
    if (keys.length > 350) {
      keys.sort((a, b) => (existing[a]?.ts || 0) - (existing[b]?.ts || 0));
      for (const old of keys.slice(0, keys.length - 300)) delete existing[old];
    }
    localStorage.setItem(storageKey, JSON.stringify(existing));
  } catch {}
}

function readRecencyMap() {
  try {
    return JSON.parse(localStorage.getItem(RECENCY_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

/**
 * Spotify-style collapsible/resizable Left Library Sidebar with dual filtering:
 * - Category filter pills (Playlists / Folders / Artists / Albums)
 * - Distinct sort dropdown (Recents / Recently played / Alphabetical / Creator) + inline search
 * - Pinned items stick to the top and artist avatars use Apple Music when enabled
 */
export const LibrarySidebar = memo(function LibrarySidebar() {
  const {
    route,
    sidebarCollapsed,
    setSidebarCollapsed,
    likedTracks,
    likedMeta,
    likedSyncing,
    localPlaylists,
    savedAlbums,
    savedPlaylists,
    ytmLibrary,
    openTarget,
    setPlaylistModalTracks,
    setContextMenu,
    accountProfile,
    showToast,
    settings,
  } = useApp();

  const { t: tr } = useI18n();

  const [typeFilter, setTypeFilter] = useState(() => {
    try {
      const v = localStorage.getItem(FILTER_KEY) || "all";
      return ["all", "playlists", "folders", "artists", "albums"].includes(v) ? v : "all";
    } catch {
      return "all";
    }
  });

  const [sortMode, setSortMode] = useState(() => {
    try {
      const v = localStorage.getItem(SORT_KEY) || "recent_added";
      return ["recent_added", "recent_played", "az", "creator"].includes(v) ? v : "recent_added";
    } catch {
      return "recent_added";
    }
  });

  const [filterQuery, setFilterQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [recencyTick, setRecencyTick] = useState(0);
  const [pinnedKeys, setPinnedKeys] = useState(() => getPinnedKeys());
  const [libCtxMenu, setLibCtxMenu] = useState(null);
  const [artistAvatarMap, setArtistAvatarMap] = useState(() => readCachedMap(ARTIST_AVATAR_CACHE_KEY));
  const [appleAvatarMap, setAppleAvatarMap] = useState(() => readCachedMap(APPLE_AVATAR_CACHE_KEY));
  const fetchedArtistIdsRef = useRef(new Set());
  const fetchedAppleIdsRef = useRef(new Set());

  const sortBtnRef = useRef(null);
  const sortMenuRef = useRef(null);
  const createBtnRef = useRef(null);
  const createMenuRef = useRef(null);
  const libCtxRef = useRef(null);

  const { folders, createOrUpdateFolder, deleteFolder } = usePlaylistFolders();
  const useAppleAvatars = settings?.appleArtistBranding !== false;

  useEffect(() => {
    const onRemoteSync = () => setRecencyTick((v) => v + 1);
    const onPinsChanged = (ev) => setPinnedKeys(Array.isArray(ev?.detail) ? ev.detail : getPinnedKeys());
    window.addEventListener("bitchord:library-sync-updated", onRemoteSync);
    window.addEventListener(LIBRARY_PINS_EVENT, onPinsChanged);
    return () => {
      window.removeEventListener("bitchord:library-sync-updated", onRemoteSync);
      window.removeEventListener(LIBRARY_PINS_EVENT, onPinsChanged);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_KEY, typeFilter);
    } catch {}
  }, [typeFilter]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_KEY, sortMode);
    } catch {}
  }, [sortMode]);

  useEffect(() => {
    if (!sortMenuOpen && !createMenuOpen && !libCtxMenu) return;
    const onDown = (e) => {
      if (
        sortMenuOpen &&
        !sortBtnRef.current?.contains(e.target) &&
        !sortMenuRef.current?.contains(e.target)
      ) {
        setSortMenuOpen(false);
      }
      if (
        createMenuOpen &&
        !createBtnRef.current?.contains(e.target) &&
        !createMenuRef.current?.contains(e.target)
      ) {
        setCreateMenuOpen(false);
      }
      if (libCtxMenu && !libCtxRef.current?.contains(e.target)) {
        setLibCtxMenu(null);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSortMenuOpen(false);
        setCreateMenuOpen(false);
        setLibCtxMenu(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [sortMenuOpen, createMenuOpen, libCtxMenu]);

  const ytmPlaylists = useMemo(
    () =>
      (ytmLibrary?.playlists || []).filter((pl) => {
        if (pl?.target?.kind !== "playlist") return true;
        const cleanId = String(pl.target.id || "").replace(/^VL/, "");
        return cleanId !== "LM" && cleanId !== "FEmusic_liked_videos";
      }),
    [ytmLibrary?.playlists],
  );

  const assignedPlaylistIds = useMemo(
    () =>
      new Set(
        folders.flatMap((fld) =>
          (fld.playlistIds || []).map(normalizePlaylistId).filter(Boolean),
        ),
      ),
    [folders],
  );

  const allPlaylistsForFolders = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const loc of localPlaylists || []) {
      const pid = normalizePlaylistId(loc.id);
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      out.push({
        id: loc.id,
        title: loc.title,
        subtitle: `${loc.tracks?.length || 0} ${(loc.tracks?.length || 0) <= 1 ? tr("track_singular") : tr("track_plural")}`,
        thumbs: loc.tracks?.[0]?.thumbs || [],
        target: { kind: "playlist", id: loc.id },
      });
    }
    for (const ypl of ytmPlaylists) {
      const pid = normalizePlaylistId(ypl?.target?.id);
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      out.push(ypl);
    }
    return out;
  }, [localPlaylists, ytmPlaylists, tr]);

  const playlistsByIdMap = useMemo(() => {
    const map = new Map();
    for (const pl of allPlaylistsForFolders) {
      const id = pl.target?.id || pl.id;
      const pid = normalizePlaylistId(id);
      if (!pid) continue;
      map.set(pid, {
        id,
        title: pl.title,
        subtitle: pl.subtitle || "YouTube Music",
        thumb: artProxy(pickThumb(pl.thumbs, 120)),
      });
    }
    return map;
  }, [allPlaylistsForFolders]);

  const recencyMap = useMemo(() => {
    const base = readRecencyMap();
    const hist = Array.isArray(ytmLibrary?.history) ? ytmLibrary.history : [];
    const total = hist.length;
    hist.forEach((trItem, idx) => {
      const score = total - idx;
      if (trItem?.album?.id) {
        const k = `album:${trItem.album.id}`;
        if (!base[k]) base[k] = score;
      }
      for (const a of trItem?.artists || []) {
        if (a?.id) {
          const k = `artist:${a.id}`;
          if (!base[k]) base[k] = score;
        }
      }
    });
    return base;
  }, [ytmLibrary?.history, recencyTick]);

  // Strict Library-only artists: ONLY subscribed artists returned by YouTube Music library (`FEmusic_library_corpus_artists`).
  const mergedArtists = useMemo(() => {
    const out = [];
    const seen = new Set();
    (ytmLibrary?.artists || []).forEach((art, idx) => {
      const id = art?.target?.kind === "artist" ? art.target.id : "";
      const name = art?.title || "";
      if (!id || !name || seen.has(id)) return;
      seen.add(id);
      const appleUrl = useAppleAvatars ? appleAvatarMap[id] || "" : "";
      const cachedUrl = artistAvatarMap[id] || "";
      const directUrl = Array.isArray(art.thumbs) && art.thumbs.length > 0 ? pickThumb(art.thumbs, 180) : "";
      const thumbUrl = appleUrl || directUrl || cachedUrl;
      out.push({
        kind: "artist",
        id,
        title: name,
        subtitle: art.subtitle || tr("filter_artists_singular"),
        creator: name,
        thumb: thumbUrl ? artProxy(thumbUrl) : "",
        hasAppleAvatar: Boolean(appleUrl),
        addedRank: 5000 - idx,
        card: {
          title: name,
          subtitle: art.subtitle || tr("filter_artists_singular"),
          thumbs: thumbUrl ? [{ url: thumbUrl, width: 220, height: 220 }] : [],
          round: true,
          links: [],
          target: { kind: "artist", id },
        },
      });
    });
    return out;
  }, [ytmLibrary?.artists, artistAvatarMap, appleAvatarMap, useAppleAvatars, tr]);

  useEffect(() => {
    const missing = mergedArtists
      .filter((a) => !a.thumb && !fetchedArtistIdsRef.current.has(a.id))
      .slice(0, 24)
      .map((a) => a.id);
    if (missing.length === 0) return;
    missing.forEach((id) => fetchedArtistIdsRef.current.add(id));

    let cancelled = false;
    fetch("/api/artists/thumbs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: missing }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.thumbs) return;
        const hits = {};
        for (const [k, url] of Object.entries(data.thumbs)) {
          if (url) hits[k] = url;
        }
        if (Object.keys(hits).length > 0) {
          writeCachedMap(ARTIST_AVATAR_CACHE_KEY, hits);
          setArtistAvatarMap((prev) => ({ ...prev, ...hits }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mergedArtists]);

  useEffect(() => {
    if (!useAppleAvatars) return;
    const missingApple = mergedArtists
      .filter((a) => !appleAvatarMap[a.id] && !fetchedAppleIdsRef.current.has(a.id))
      .slice(0, 16)
      .map((a) => ({ id: a.id, name: a.title }));
    if (missingApple.length === 0) return;
    missingApple.forEach((a) => fetchedAppleIdsRef.current.add(a.id));

    let cancelled = false;
    fetch("/api/apple-artists/avatars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ artists: missingApple }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.avatars) return;
        const hits = {};
        for (const [k, url] of Object.entries(data.avatars)) {
          if (url) hits[k] = url;
        }
        if (Object.keys(hits).length > 0) {
          writeCachedMap(APPLE_AVATAR_CACHE_KEY, hits);
          setAppleAvatarMap((prev) => ({ ...prev, ...hits }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [useAppleAvatars, mergedArtists, appleAvatarMap]);

  const mergedAlbums = useMemo(() => {
    const out = [];
    const seen = new Set();
    const pushAlb = (alb, idx, rankBase) => {
      const id = alb?.target?.id;
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push({
        kind: "album",
        id,
        title: alb.title,
        subtitle: alb.subtitle || "Album",
        creator: alb?.links?.[0]?.name || alb.subtitle || "",
        thumb: artProxy(pickThumb(alb.thumbs, 140)),
        addedRank: rankBase - idx,
        card: alb,
      });
    };
    (savedAlbums || []).forEach((alb, idx) => pushAlb(alb, idx, 6000));
    (ytmLibrary?.albums || []).forEach((alb, idx) => pushAlb(alb, idx, 5000));
    return out;
  }, [savedAlbums, ytmLibrary?.albums]);

  const ungroupedPlaylists = useMemo(() => {
    const out = [];
    const seen = new Set();
    const normQ = stripSearchAccents(filterQuery);
    const includeGrouped = Boolean(normQ);

    (localPlaylists || []).forEach((loc, idx) => {
      const normId = normalizePlaylistId(loc.id);
      if (normId) seen.add(normId);
      if (!includeGrouped && assignedPlaylistIds.has(normId)) return;
      out.push({
        kind: "playlist",
        isLocal: true,
        id: loc.id,
        title: loc.title,
        subtitle: `${loc.tracks?.length || 0} ${(loc.tracks?.length || 0) <= 1 ? tr("track_singular") : tr("track_plural")}`,
        creator: accountProfile?.name || "BitChord+",
        thumb: loc.tracks?.[0]?.thumbs ? artProxy(pickThumb(loc.tracks[0].thumbs, 120)) : "",
        addedRank: 8000 + (loc.updatedAt || loc.createdAt || idx),
        card: {
          title: loc.title,
          subtitle: `${loc.tracks?.length || 0} ${(loc.tracks?.length || 0) <= 1 ? tr("track_singular") : tr("track_plural")}`,
          thumbs: loc.tracks?.[0]?.thumbs || [],
          links: [],
          target: { kind: "playlist", id: loc.id },
        },
      });
    });

    const pushRemotePl = (ypl, idx, rankBase) => {
      const id = ypl?.target?.kind === "playlist" ? ypl.target.id : "";
      if (!id) return;
      const normId = normalizePlaylistId(id);
      if (seen.has(normId)) return;
      seen.add(normId);
      if (!includeGrouped && assignedPlaylistIds.has(normId)) return;
      out.push({
        kind: "playlist",
        isLocal: false,
        id,
        title: ypl.title,
        subtitle: ypl.subtitle || "YouTube Music",
        creator: ypl?.links?.[0]?.name || ypl.subtitle || "YouTube Music",
        thumb: artProxy(pickThumb(ypl.thumbs, 120)),
        addedRank: rankBase - idx,
        card: ypl,
      });
    };

    (savedPlaylists || []).forEach((ypl, idx) => pushRemotePl(ypl, idx, 7000));
    ytmPlaylists.forEach((ypl, idx) => pushRemotePl(ypl, idx, 6000));

    return out;
  }, [localPlaylists, savedPlaylists, ytmPlaylists, assignedPlaylistIds, filterQuery, accountProfile?.name, tr]);

  const sortItems = (list) => {
    const copy = [...list];
    const pinIdxMap = new Map(pinnedKeys.map((k, idx) => [k, idx]));
    const cmpSort = (a, b) => {
      if (sortMode === "az") {
        return String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
      }
      if (sortMode === "creator") {
        return String(a.creator || a.subtitle || a.title || "").localeCompare(
          String(b.creator || b.subtitle || b.title || ""),
          undefined,
          { sensitivity: "base" },
        );
      }
      if (sortMode === "recent_played") {
        const ra = recencyMap[`${a.kind}:${a.id}`] || 0;
        const rb = recencyMap[`${b.kind}:${b.id}`] || 0;
        if (rb !== ra) return rb - ra;
      }
      return (b.addedRank || 0) - (a.addedRank || 0);
    };
    copy.sort((a, b) => {
      const ka = makePinKey(a.kind, a.id);
      const kb = makePinKey(b.kind, b.id);
      const pa = pinIdxMap.has(ka) ? pinIdxMap.get(ka) : Infinity;
      const pb = pinIdxMap.has(kb) ? pinIdxMap.get(kb) : Infinity;
      if (pa !== pb) return pa - pb;
      return cmpSort(a, b);
    });
    return copy;
  };

  const normQ = stripSearchAccents(filterQuery);
  const matchesFilterQ = (title, sub = "") => {
    if (!normQ) return true;
    return stripSearchAccents(`${title} ${sub}`).includes(normQ);
  };

  const visibleFolders = useMemo(() => {
    if (typeFilter !== "all" && typeFilter !== "folders") return [];
    const list = folders.filter((fld) => matchesFilterQ(fld.name));
    if (sortMode === "az") {
      return [...list].sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" }),
      );
    }
    return list;
  }, [folders, typeFilter, normQ, sortMode]);

  const visibleMainItems = useMemo(() => {
    let items = [];
    if (typeFilter === "all") {
      items = [...ungroupedPlaylists, ...mergedAlbums, ...mergedArtists];
    } else if (typeFilter === "playlists") {
      items = ungroupedPlaylists;
    } else if (typeFilter === "albums") {
      items = mergedAlbums;
    } else if (typeFilter === "artists") {
      items = mergedArtists;
    }
    const filtered = items.filter((it) => matchesFilterQ(it.title, it.subtitle));
    return sortItems(filtered);
  }, [typeFilter, ungroupedPlaylists, mergedAlbums, mergedArtists, normQ, sortMode, recencyMap, pinnedKeys]);

  const pinSet = useMemo(() => new Set(pinnedKeys), [pinnedKeys]);
  const likedPinKey = "playlist:LM";
  const isLikedPinned = pinSet.has(likedPinKey);

  const pinnedFolders = useMemo(
    () => visibleFolders.filter((fld) => pinSet.has(makePinKey("folder", fld.id))),
    [visibleFolders, pinSet],
  );
  const unpinnedFolders = useMemo(
    () => visibleFolders.filter((fld) => !pinSet.has(makePinKey("folder", fld.id))),
    [visibleFolders, pinSet],
  );
  const pinnedMainItems = useMemo(
    () => visibleMainItems.filter((it) => pinSet.has(makePinKey(it.kind, it.id))),
    [visibleMainItems, pinSet],
  );
  const unpinnedMainItems = useMemo(
    () => visibleMainItems.filter((it) => !pinSet.has(makePinKey(it.kind, it.id))),
    [visibleMainItems, pinSet],
  );

  const routePlaylistClean = route.page === "playlist" ? String(route.id || "").replace(/^VL/, "") : "";
  const isLikedActive =
    route.page === "playlist" &&
    (routePlaylistClean === "LM" || routePlaylistClean === "FEmusic_liked_videos");

  const likedThumb = accountProfile?.signedIn ? artProxy(pickThumb(likedMeta?.thumbs, 120)) : "";
  const likedCount = likedMeta?.count ?? likedTracks.length;
  const likedTitle = (accountProfile?.signedIn && likedMeta?.title) || tr("liked_songs");
  const likedSub = accountProfile?.signedIn
    ? likedSyncing && likedTracks.length === 0
      ? tr("syncing")
      : `${likedCount} ${likedCount <= 1 ? tr("track_singular") : tr("track_plural")}`
    : tr("sign_in_required");

  const showLikedRow =
    (typeFilter === "all" || typeFilter === "playlists") && matchesFilterQ(likedTitle, likedSub);

  // Visiting a profile/album/playlist must NOT mark it as recently played — only actual playback updates recency.
  const openLibraryItem = (kind, id) => {
    openTarget({ kind, id });
  };

  const sortLabels = {
    recent_added: tr("sort_recent_added"),
    recent_played: tr("sort_recent_played"),
    az: tr("sort_az"),
    creator: tr("sort_creator"),
  };

  const filterChips = [
    { id: "playlists", label: tr("filter_playlists") },
    { id: "folders", label: tr("filter_folders") },
    { id: "artists", label: tr("filter_artists") },
    { id: "albums", label: tr("filter_albums") },
  ];

  const sortRect = sortBtnRef.current?.getBoundingClientRect();
  const createRect = createBtnRef.current?.getBoundingClientRect();

  return (
    <aside
      className={`sidebar spotify-library-sidebar${sidebarCollapsed ? " collapsed" : ""}`}
      aria-label={tr("nav_library")}
    >
      <div className="sp-lib-header">
        <button
          type="button"
          className="sp-lib-title-btn"
          title={sidebarCollapsed ? tr("expand_library") : tr("collapse_library")}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        >
          <Library size={sidebarCollapsed ? 24 : 22} />
          {!sidebarCollapsed && <span>{tr("nav_library")}</span>}
        </button>

        {!sidebarCollapsed ? (
          <div className="sp-lib-header-actions">
            <button
              ref={createBtnRef}
              type="button"
              className="icon-circle-btn sp-lib-action-btn"
              title={tr("create_playlist_or_folder")}
              aria-label={tr("create_playlist_or_folder")}
              onClick={() => {
                setSortMenuOpen(false);
                setCreateMenuOpen((v) => !v);
              }}
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              className="icon-circle-btn sp-lib-action-btn"
              title={tr("collapse_library")}
              aria-label={tr("collapse_library")}
              onClick={() => setSidebarCollapsed(true)}
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
        ) : (
          <button
            ref={createBtnRef}
            type="button"
            className="sp-lib-collapsed-plus"
            title={tr("create_playlist_or_folder")}
            aria-label={tr("create_playlist_or_folder")}
            onClick={() => {
              setSortMenuOpen(false);
              setCreateMenuOpen((v) => !v);
            }}
          >
            <Plus size={19} />
          </button>
        )}
      </div>

      {!sidebarCollapsed && (
        <div className="sp-lib-filters-wrap">
          <div className="sp-lib-pills bc-hscroll" role="tablist" aria-label={tr("library_filter_aria")}>
            {typeFilter !== "all" && (
              <button
                type="button"
                className="sp-lib-chip is-clear"
                title={tr("clear")}
                aria-label={tr("clear")}
                onClick={() => setTypeFilter("all")}
              >
                <X size={13} />
              </button>
            )}
            {filterChips.map((chip) => {
              const active = typeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`sp-lib-chip${active ? " active" : ""}`}
                  onClick={() => setTypeFilter(active ? "all" : chip.id)}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="sp-lib-subbar">
            <LibrarySearchLoupe
              compact
              open={searchOpen}
              setOpen={setSearchOpen}
              query={filterQuery}
              setQuery={setFilterQuery}
              placeholder={tr("library_search_placeholder")}
            />

            <button
              ref={sortBtnRef}
              type="button"
              className="sp-lib-sort-btn"
              aria-expanded={sortMenuOpen}
              onClick={() => {
                setCreateMenuOpen(false);
                setSortMenuOpen((v) => !v);
              }}
            >
              <span>{sortLabels[sortMode]}</span>
              <ArrowDownUp size={13} />
            </button>
          </div>
        </div>
      )}

      <div className="sidebar-playlists bc-scroll">
        {(() => {
          const openFolderCtx = (e, fld) => {
            setSortMenuOpen(false);
            setCreateMenuOpen(false);
            setLibCtxMenu({
              x: e.clientX,
              y: e.clientY,
              kind: "folder",
              id: fld.id,
              title: fld.name,
              folder: fld,
            });
          };

          const renderFolderRow = (fld, isPinnedFlag) => {
            const items = (fld.playlistIds || [])
              .map((pid) => playlistsByIdMap.get(normalizePlaylistId(pid)))
              .filter(Boolean);
            return (
              <SidebarFolderGroup
                key={fld.id}
                folder={fld}
                playlistsInFolder={items}
                activePage={route}
                isPinned={isPinnedFlag}
                onSelectPlaylist={(pid) => openLibraryItem("playlist", pid)}
                onContextMenu={openFolderCtx}
              />
            );
          };

          const renderLikedRow = (isPinnedFlag) => (
            <button
              key="liked-row"
              type="button"
              className={`sidebar-pl-row${isLikedActive ? " active" : ""}`}
              title={likedTitle}
              onClick={() => openLibraryItem("playlist", "LM")}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSortMenuOpen(false);
                setCreateMenuOpen(false);
                setLibCtxMenu({
                  x: e.clientX,
                  y: e.clientY,
                  kind: "playlist",
                  id: "LM",
                  title: likedTitle,
                });
              }}
            >
              {likedThumb ? (
                <img className="sidebar-pl-thumb" src={likedThumb} alt="" />
              ) : (
                <div
                  className="sidebar-pl-thumb"
                  style={{
                    background: "linear-gradient(135deg, #ff0033 0%, #7c183c 100%)",
                    color: "#ffffff",
                  }}
                >
                  <Heart size={16} fill="#ffffff" strokeWidth={0} />
                </div>
              )}
              <div className="sidebar-pl-meta">
                <div className="sidebar-pl-title">{likedTitle}</div>
                <div className="sidebar-pl-sub">
                  {isPinnedFlag && <Pin size={11} className="sp-lib-pin-icon" />}
                  <span>{likedSub}</span>
                </div>
              </div>
            </button>
          );

          const renderMainRow = (item, idx, isPinnedFlag) => {
            const isArtist = item.kind === "artist";
            const isAlbum = item.kind === "album";
            const isActive =
              (item.kind === "playlist" &&
                route.page === "playlist" &&
                normalizePlaylistId(route.id) === normalizePlaylistId(item.id)) ||
              (isAlbum && route.page === "album" && route.id === item.id) ||
              (isArtist && route.page === "artist" && route.id === item.id);

            return (
              <button
                key={`${item.kind}-${item.id}-${idx}`}
                type="button"
                className={`sidebar-pl-row${isActive ? " active" : ""}`}
                title={item.title}
                onClick={() => openLibraryItem(item.kind, item.id)}
                onContextMenu={(e) => {
                  if (!item.card) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu?.({
                    x: e.clientX,
                    y: e.clientY,
                    card: item.card,
                  });
                }}
              >
                {item.thumb ? (
                  <img
                    className={`sidebar-pl-thumb${isArtist ? " round" : ""}`}
                    src={item.thumb}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <div
                    className={`sidebar-pl-thumb${isArtist ? " round" : ""}`}
                    style={{ color: "var(--text-faint)" }}
                  >
                    {isArtist ? (
                      <UserRound size={16} />
                    ) : isAlbum ? (
                      <Disc3 size={16} />
                    ) : (
                      <ListMusic size={16} />
                    )}
                  </div>
                )}
                <div className="sidebar-pl-meta">
                  <div className="sidebar-pl-title">{item.title}</div>
                  <div className="sidebar-pl-sub">
                    {isPinnedFlag && <Pin size={11} className="sp-lib-pin-icon" />}
                    <span>{item.subtitle}</span>
                  </div>
                </div>
              </button>
            );
          };

          return (
            <>
              {showLikedRow && isLikedPinned && renderLikedRow(true)}
              {pinnedFolders.map((fld) => renderFolderRow(fld, true))}
              {pinnedMainItems.map((item, idx) => renderMainRow(item, idx, true))}
              {showLikedRow && !isLikedPinned && renderLikedRow(false)}
              {unpinnedFolders.map((fld) => renderFolderRow(fld, false))}
              {unpinnedMainItems.map((item, idx) => renderMainRow(item, idx, false))}
            </>
          );
        })()}

        {!sidebarCollapsed && !showLikedRow && visibleFolders.length === 0 && visibleMainItems.length === 0 && (
          <div className="sp-lib-empty">{tr("library_empty_filter")}</div>
        )}
      </div>

      {sortMenuOpen &&
        createPortal(
          <div
            ref={sortMenuRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, Math.min((window.innerWidth || 1280) - 228, (sortRect?.right ?? 220) - 216)),
              top: (sortRect?.bottom ?? 120) + 6,
              width: 218,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="ctx-section-caption">{tr("sort_by")}</div>
            {Object.entries(sortLabels).map(([key, label]) => {
              const active = sortMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  className="ctx-item"
                  style={{
                    justifyContent: "space-between",
                    color: active ? "var(--accent)" : undefined,
                    fontWeight: active ? 600 : 500,
                  }}
                  onClick={() => {
                    setSortMode(key);
                    setSortMenuOpen(false);
                  }}
                >
                  <span>{label}</span>
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}

      {createMenuOpen &&
        createPortal(
          <div
            ref={createMenuRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, Math.min((window.innerWidth || 1280) - 234, createRect?.left ?? 180)),
              top: (createRect?.bottom ?? 96) + 6,
              width: 224,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setCreateMenuOpen(false);
                setPlaylistModalTracks([]);
              }}
            >
              <ListMusic size={15} />
              {tr("new_playlist")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setCreateMenuOpen(false);
                setEditingFolder(null);
                setFolderModalOpen(true);
              }}
            >
              <FolderPlus size={15} />
              {tr("new_folder")}
            </button>
          </div>,
          document.body,
        )}

      {libCtxMenu &&
        createPortal(
          <div
            ref={libCtxRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, Math.min((window.innerWidth || 1280) - 248, libCtxMenu.x)),
              top: Math.max(10, Math.min((window.innerHeight || 720) - 160, libCtxMenu.y)),
              width: 236,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            {(() => {
              const pinned = pinSet.has(makePinKey(libCtxMenu.kind, libCtxMenu.id));
              return (
                <>
                  <button
                    type="button"
                    className="ctx-item"
                    onClick={() => {
                      const res = toggleLibraryPin(libCtxMenu.kind, libCtxMenu.id);
                      setLibCtxMenu(null);
                      showToast?.(res.pinned ? "Épinglé dans la bibliothèque" : "Désépinglé de la bibliothèque");
                    }}
                  >
                    {pinned ? <PinOff size={15} /> : <Pin size={15} />}
                    {pinned ? "Désépingler de la bibliothèque" : "Épingler dans la bibliothèque"}
                  </button>
                  {libCtxMenu.kind === "folder" && libCtxMenu.folder && (
                    <button
                      type="button"
                      className="ctx-item"
                      onClick={() => {
                        setEditingFolder(libCtxMenu.folder);
                        setFolderModalOpen(true);
                        setLibCtxMenu(null);
                      }}
                    >
                      <Pencil size={15} />
                      Modifier le dossier
                    </button>
                  )}
                </>
              );
            })()}
          </div>,
          document.body,
        )}

      {folderModalOpen && (
        <PlaylistFolderModal
          open={folderModalOpen}
          initialFolder={editingFolder}
          allPlaylists={allPlaylistsForFolders}
          onClose={() => {
            setFolderModalOpen(false);
            setEditingFolder(null);
          }}
          onSave={(payload) => {
            createOrUpdateFolder(payload);
            setFolderModalOpen(false);
            setEditingFolder(null);
            showToast?.(editingFolder ? "Dossier mis à jour" : tr("folder_created"));
          }}
          onDelete={(fid) => {
            deleteFolder(fid);
            setFolderModalOpen(false);
            setEditingFolder(null);
          }}
        />
      )}
    </aside>
  );
});
