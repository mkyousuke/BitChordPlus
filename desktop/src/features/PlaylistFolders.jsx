import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { artProxy, pickThumb } from "../core/app-context.js";
import { pushPlaylistFolders } from "./FirebaseLibrarySync.js";

const FOLDERS_STORAGE_KEY = "ytm_bc_v1_playlist_folders";
const TOMBSTONES_STORAGE_KEY = "ytm_bc_v1_playlist_folder_tombstones";
const FOLDERS_EVENT = "bitchord:playlist-folders-changed";

const FOLDER_COLORS = [
  "#ff0033",
  "#8b5cf6",
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ec4899",
];

export function normalizePlaylistId(id) {
  return String(id || "").replace(/^VL/, "");
}

function loadFoldersFromStorage() {
  try {
    const raw = localStorage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((f) => f && typeof f.id === "string" && typeof f.name === "string")
      .map((f) => ({
        id: f.id,
        name: f.name.trim() || "Dossier",
        color: f.color || "#ff0033",
        playlistIds: Array.isArray(f.playlistIds)
          ? [...new Set(f.playlistIds.map(normalizePlaylistId).filter(Boolean))]
          : [],
        createdAt: Number(f.createdAt || Date.now()),
        updatedAt: Number(f.updatedAt || f.createdAt || Date.now()),
      }));
  } catch {
    return [];
  }
}

function saveFoldersToStorage(folders) {
  try {
    localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(FOLDERS_EVENT));
  }
}

export function usePlaylistFolders() {
  const [folders, setFolders] = useState(() => loadFoldersFromStorage());

  useEffect(() => {
    const onSync = () => setFolders(loadFoldersFromStorage());
    window.addEventListener(FOLDERS_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(FOLDERS_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, []);

  const createOrUpdateFolder = (folderInput) => {
    const current = loadFoldersFromStorage();
    const cleanName = String(folderInput?.name || "").trim() || "Nouveau dossier";
    const cleanColor = folderInput?.color || "#ff0033";
    const cleanIds = Array.isArray(folderInput?.playlistIds)
      ? [...new Set(folderInput.playlistIds.map(normalizePlaylistId).filter(Boolean))]
      : [];

    const now = Date.now();
    let next;
    if (folderInput?.id && current.some((f) => f.id === folderInput.id)) {
      next = current.map((f) =>
        f.id === folderInput.id
          ? { ...f, name: cleanName, color: cleanColor, playlistIds: cleanIds, updatedAt: now }
          : f,
      );
    } else {
      const newFolder = {
        id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        color: cleanColor,
        playlistIds: cleanIds,
        createdAt: now,
        updatedAt: now,
      };
      next = [newFolder, ...current];
    }
    saveFoldersToStorage(next);
    setFolders(next);
    pushPlaylistFolders();
  };

  const deleteFolder = (folderId) => {
    const current = loadFoldersFromStorage();
    const next = current.filter((f) => f.id !== folderId);
    try {
      const tombs = JSON.parse(localStorage.getItem(TOMBSTONES_STORAGE_KEY) || "{}") || {};
      tombs[folderId] = Date.now();
      localStorage.setItem(TOMBSTONES_STORAGE_KEY, JSON.stringify(tombs));
    } catch {}
    saveFoldersToStorage(next);
    setFolders(next);
    pushPlaylistFolders();
  };

  const togglePlaylistInFolder = (folderId, rawPlaylistId) => {
    const pid = normalizePlaylistId(rawPlaylistId);
    if (!pid) return;
    const now = Date.now();
    const current = loadFoldersFromStorage();
    const next = current.map((f) => {
      if (f.id !== folderId) return f;
      const has = f.playlistIds.includes(pid);
      return {
        ...f,
        playlistIds: has
          ? f.playlistIds.filter((x) => x !== pid)
          : [...f.playlistIds, pid],
        updatedAt: now,
      };
    });
    saveFoldersToStorage(next);
    setFolders(next);
    pushPlaylistFolders();
  };

  return {
    folders,
    createOrUpdateFolder,
    deleteFolder,
    togglePlaylistInFolder,
  };
}

export function stripSearchAccents(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function LibrarySearchLoupe({
  query,
  setQuery,
  open,
  setOpen,
  placeholder = "Rechercher un album, une playlist, un titre…",
  compact = false,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!open && !query) {
    return (
      <button
        type="button"
        className={`icon-circle-btn pro-lib-loupe-btn${compact ? " is-compact" : ""}`}
        title="Rechercher dans la bibliothèque"
        aria-label="Rechercher dans la bibliothèque"
        onClick={() => setOpen(true)}
      >
        <Search size={compact ? 14 : 16} />
      </button>
    );
  }

  return (
    <div className={`pro-lib-search-box${compact ? " is-compact" : ""}`}>
      <Search size={compact ? 13 : 15} className="pro-lib-search-icon" />
      <input
        ref={inputRef}
        type="text"
        className="pro-lib-search-input"
        value={query}
        placeholder={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setQuery("");
            setOpen(false);
          }
        }}
      />
      <button
        type="button"
        className="pro-lib-search-clear"
        title="Fermer la recherche"
        aria-label="Fermer la recherche"
        onClick={() => {
          setQuery("");
          setOpen(false);
        }}
      >
        <X size={compact ? 13 : 14} />
      </button>
    </div>
  );
}

export function PlaylistFolderCard({
  folder,
  playlistsInFolder,
  onOpen,
  onEdit,
  onDelete,
}) {
  const thumbs = useMemo(() => {
    const urls = [];
    for (const pl of playlistsInFolder) {
      const raw = pickThumb(pl?.thumbs, 360);
      if (raw) {
        urls.push(artProxy(raw));
        if (urls.length >= 4) break;
      }
    }
    return urls;
  }, [playlistsInFolder]);

  return (
    <div
      className="card-tile pro-folder-card"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen?.();
        }
      }}
    >
      <div
        className="card-cover-wrap pro-folder-cover"
        style={{ "--folder-color": folder.color || "#ff0033" }}
      >
        {thumbs.length >= 4 ? (
          <div className="pro-folder-mosaic">
            {thumbs.slice(0, 4).map((u, idx) => (
              <img key={idx} src={u} alt="" loading="lazy" />
            ))}
          </div>
        ) : thumbs.length > 0 ? (
          <img className="card-cover-img" src={thumbs[0]} alt={folder.name} loading="lazy" />
        ) : (
          <div className="pro-folder-empty-cover">
            <Folder size={52} />
          </div>
        )}

        <div className="card-scrim" />

        <div className="pro-folder-badge">
          <Folder size={12} />
          <span>{playlistsInFolder.length}</span>
        </div>

        <div
          className="pro-folder-card-actions"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="pro-folder-mini-btn"
            title="Modifier le dossier"
            onClick={() => onEdit?.(folder)}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="pro-folder-mini-btn danger"
            title="Supprimer le dossier"
            onClick={() => onDelete?.(folder.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="card-title" title={folder.name}>
        {folder.name}
      </div>
      <div className="card-sub">
        Dossier • {playlistsInFolder.length}{" "}
        {playlistsInFolder.length <= 1 ? "playlist" : "playlists"}
      </div>
    </div>
  );
}

export function PlaylistFolderAssignButton({
  playlistId,
  folders,
  onToggleInFolder,
  onOpenNewFolderModal,
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const normId = normalizePlaylistId(playlistId);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setPos({
        top: Math.min(window.innerHeight - 240, rect.bottom + 6),
        right: Math.max(12, window.innerWidth - rect.right),
      });
    };
    updatePos();
    const onDown = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", updatePos);
    };
  }, [open]);

  const inAnyFolder = folders.some((f) => f.playlistIds.includes(normId));

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`pro-pl-folder-assign-btn${inAnyFolder ? " is-assigned" : ""}${open ? " is-open" : ""}`}
        title="Classer dans un dossier de playlists"
        aria-label="Classer dans un dossier"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <Folder size={13} />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            className="ctx-menu pro-lyrics-menu-portal"
            style={{
              position: "fixed",
              top: `${pos.top}px`,
              right: `${pos.right}px`,
              width: 236,
              zIndex: 280,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pro-lyrics-menu-heading">Dossiers de playlists</div>
            {folders.length === 0 ? (
              <div style={{ padding: "6px 10px", fontSize: 12.5, color: "var(--text-faint)" }}>
                Aucun dossier créé
              </div>
            ) : (
              folders.map((fld) => {
                const active = fld.playlistIds.includes(normId);
                return (
                  <button
                    key={fld.id}
                    type="button"
                    className="ctx-item"
                    style={{
                      justifyContent: "space-between",
                      color: active ? "var(--accent)" : undefined,
                      fontWeight: active ? 600 : 400,
                    }}
                    onClick={() => onToggleInFolder(fld.id, normId)}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                      <Folder size={14} style={{ color: fld.color || "var(--accent)" }} />
                      <span
                        style={{
                          maxWidth: 150,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {fld.name}
                      </span>
                    </span>
                    {active && <Check size={14} />}
                  </button>
                );
              })
            )}
            <div className="ctx-sep" />
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setOpen(false);
                onOpenNewFolderModal?.(normId);
              }}
            >
              <FolderPlus size={14} />
              Nouveau dossier…
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export function SidebarFolderGroup({
  folder,
  playlistsInFolder,
  activePage,
  onSelectPlaylist,
  isPinned = false,
  onContextMenu,
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pro-sidebar-folder-group">
      <button
        type="button"
        className={`sidebar-pl-row pro-sidebar-folder-row${expanded ? " is-expanded" : ""}`}
        title={`Dossier : ${folder.name}`}
        onClick={() => setExpanded((v) => !v)}
        onContextMenu={(e) => {
          if (!onContextMenu) return;
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, folder);
        }}
      >
        <div
          className="sidebar-pl-thumb pro-sidebar-folder-icon"
          style={{ "--folder-color": folder.color || "#ff0033" }}
        >
          {expanded ? <FolderOpen size={16} /> : <Folder size={16} />}
        </div>
        <div className="sidebar-pl-meta">
          <div className="sidebar-pl-title">{folder.name}</div>
          <div className="sidebar-pl-sub">
            {isPinned && <Pin size={11} className="sp-lib-pin-icon" />}
            <span>
              {playlistsInFolder.length}{" "}
              {playlistsInFolder.length <= 1 ? "playlist" : "playlists"}
            </span>
          </div>
        </div>
        <span className="pro-sidebar-folder-chevron">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>

      {expanded && playlistsInFolder.length > 0 && (
        <div className="pro-sidebar-folder-children">
          {playlistsInFolder.map((pl) => {
            const pid = normalizePlaylistId(pl.id);
            const isAct = activePage?.page === "playlist" && normalizePlaylistId(activePage?.id) === pid;
            return (
              <button
                key={pid}
                type="button"
                className={`sidebar-pl-row pro-sidebar-folder-child${isAct ? " active" : ""}`}
                title={pl.title}
                onClick={() => onSelectPlaylist(pl.id)}
              >
                {pl.thumb ? (
                  <img className="sidebar-pl-thumb" src={pl.thumb} alt="" />
                ) : (
                  <div className="sidebar-pl-thumb" style={{ color: "var(--text-faint)" }}>
                    <Folder size={14} />
                  </div>
                )}
                <div className="sidebar-pl-meta">
                  <div className="sidebar-pl-title">{pl.title}</div>
                  <div className="sidebar-pl-sub">{pl.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PlaylistFolderModal({
  open,
  initialFolder = null,
  preselectedPlaylistId = "",
  allPlaylists = [],
  onClose,
  onSave,
  onDelete,
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(FOLDER_COLORS[0]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [filterQ, setFilterQ] = useState("");

  useEffect(() => {
    if (!open) return;
    setFilterQ("");
    if (initialFolder) {
      setName(initialFolder.name || "");
      setColor(initialFolder.color || FOLDER_COLORS[0]);
      setSelectedIds(
        Array.isArray(initialFolder.playlistIds)
          ? initialFolder.playlistIds.map(normalizePlaylistId)
          : [],
      );
    } else {
      setName("");
      setColor(FOLDER_COLORS[0]);
      setSelectedIds(
        preselectedPlaylistId ? [normalizePlaylistId(preselectedPlaylistId)] : [],
      );
    }
  }, [open, initialFolder, preselectedPlaylistId]);

  if (!open || typeof document === "undefined") return null;

  const toggleId = (rawId) => {
    const pid = normalizePlaylistId(rawId);
    setSelectedIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid],
    );
  };

  const normFilter = stripSearchAccents(filterQ);
  const visiblePlaylists = allPlaylists.filter((pl) => {
    if (!normFilter) return true;
    return stripSearchAccents(`${pl.title} ${pl.subtitle || ""}`).includes(normFilter);
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave?.({
      id: initialFolder?.id,
      name: name.trim() || "Nouveau dossier",
      color,
      playlistIds: selectedIds,
    });
    onClose?.();
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 290 }}>
      <form
        className="modal-card pro-folder-modal bc-scroll"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 14,
          }}
        >
          <h3 style={{ fontSize: 18, fontWeight: 800 }}>
            {initialFolder ? "Modifier le dossier de playlists" : "Nouveau dossier de playlists"}
          </h3>
          <button type="button" className="icon-circle-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <label className="pro-field-label">Nom du dossier</label>
        <input
          type="text"
          className="pro-input"
          placeholder="Ex. Rap FR, Sport, Chill & Soirée…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div style={{ marginTop: 12 }}>
          <label className="pro-field-label">Couleur du dossier</label>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
            {FOLDER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`pro-color-dot${color === c ? " active" : ""}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={`Couleur ${c}`}
              />
            ))}
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <label className="pro-field-label" style={{ margin: 0 }}>
              Playlists incluses ({selectedIds.length})
            </label>
            {allPlaylists.length > 5 && (
              <input
                type="text"
                className="pro-lib-search-input"
                style={{
                  width: 170,
                  height: 26,
                  padding: "0 8px",
                  borderRadius: 999,
                  background: "rgba(var(--glass-rgb), 0.08)",
                  border: "1px solid rgba(var(--glass-rgb), 0.12)",
                  fontSize: 12,
                }}
                placeholder="Filtrer les playlists…"
                value={filterQ}
                onChange={(e) => setFilterQ(e.target.value)}
              />
            )}
          </div>

          <div className="pro-folder-pl-checklist bc-scroll">
            {visiblePlaylists.length === 0 ? (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--text-faint)" }}>
                Aucune playlist trouvée.
              </div>
            ) : (
              visiblePlaylists.map((pl) => {
                const pid = normalizePlaylistId(pl.target?.id || pl.id);
                const checked = selectedIds.includes(pid);
                const thumbRaw = pickThumb(pl.thumbs, 120);
                const thumb = thumbRaw ? artProxy(thumbRaw) : "";
                return (
                  <button
                    key={pid}
                    type="button"
                    className={`pro-folder-pl-check-row${checked ? " is-checked" : ""}`}
                    onClick={() => toggleId(pid)}
                  >
                    {thumb ? (
                      <img src={thumb} alt="" className="pro-folder-pl-check-thumb" />
                    ) : (
                      <div className="pro-folder-pl-check-thumb">
                        <Folder size={14} />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {pl.title}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: "var(--text-faint)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {pl.subtitle || "Playlist"}
                      </div>
                    </div>
                    <span className={`pro-folder-check-box${checked ? " is-checked" : ""}`}>
                      {checked && <Check size={12} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginTop: 16,
          }}
        >
          {initialFolder ? (
            <button
              type="button"
              className="pill"
              style={{ color: "#ff5c6e" }}
              onClick={() => {
                onDelete?.(initialFolder.id);
                onClose?.();
              }}
            >
              <Trash2 size={14} />
              Supprimer
            </button>
          ) : (
            <span />
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" className="pill" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="pill primary">
              <Plus size={15} />
              {initialFolder ? "Enregistrer" : "Créer le dossier"}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}
