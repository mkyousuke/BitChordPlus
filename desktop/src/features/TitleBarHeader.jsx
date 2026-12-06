import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  HardDrive,
  Home,
  Info,
  Keyboard,
  ListPlus,
  LogOut,
  Minus,
  MoreHorizontal,
  Search,
  Settings,
  Square,
  UserRound,
  X,
} from "lucide-react";
import { artProxy, useApp } from "../core/app-context.js";
import { useI18n } from "../core/i18n.js";
import { BitChordPlayHeaderButton } from "./BitChordPlay.jsx";

function postWinMsg(type) {
  try {
    window.chrome?.webview?.postMessage(JSON.stringify({ type }));
  } catch {}
}

function RestoreSquaresIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <rect x="1.7" y="3.5" width="6.8" height="6.8" rx="0.8" />
      <path d="M3.7 3.5V2.2a.7.7 0 0 1 .7-.7h5.4a.7.7 0 0 1 .7.7v5.4a.7.7 0 0 1-.7.7H8.5" />
    </svg>
  );
}

/**
 * Spotify-style top application header + custom Windows frameless caption bar.
 * Includes overflow menu (...), back/forward arrows, centered Home + Search pill
 * (with Browse/Explore trigger), right quick-access icons + avatar + window buttons.
 */
export function TitleBarHeader({ version = "4.1.0" }) {
  const {
    route,
    go,
    back,
    forward,
    canBack,
    canForward,
    accountProfile,
    openAccountModal,
    setShortcutsOpen,
    setImportOpen,
    showToast,
  } = useApp();
  const { t: tr } = useI18n();

  const isWinHost = Boolean(
    typeof window !== "undefined" &&
      (window.__BITCHORD_WIN_HOST__ || window.chrome?.webview),
  );

  const [winState, setWinState] = useState(() => ({
    maximized: Boolean(window.__BITCHORD_WINDOW_STATE__?.maximized),
    fullscreen: Boolean(window.__BITCHORD_WINDOW_STATE__?.fullscreen),
  }));

  const [searchValue, setSearchValue] = useState(() =>
    route.page === "search" ? String(route.query || "") : "",
  );
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const searchInputRef = useRef(null);
  const debounceRef = useRef(0);
  const overflowBtnRef = useRef(null);
  const overflowMenuRef = useRef(null);
  const accountBtnRef = useRef(null);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    const onWinState = (e) => {
      if (!e?.detail) return;
      setWinState({
        maximized: Boolean(e.detail.maximized),
        fullscreen: Boolean(e.detail.fullscreen),
      });
    };
    window.addEventListener("bitchord:window-state", onWinState);
    if (isWinHost) postWinMsg("window:get-state");
    return () => window.removeEventListener("bitchord:window-state", onWinState);
  }, [isWinHost]);

  useEffect(() => {
    if (route.page === "search") {
      setSearchValue(String(route.query || ""));
    }
  }, [route.page, route.query]);

  useEffect(() => {
    const onFocusSearch = () => {
      const inp = searchInputRef.current;
      if (inp) {
        inp.focus();
        inp.select?.();
      }
    };
    window.addEventListener("bitchord:focus-search", onFocusSearch);
    return () => window.removeEventListener("bitchord:focus-search", onFocusSearch);
  }, []);

  useEffect(() => {
    if (!overflowOpen && !accountOpen) return;
    const onDown = (e) => {
      if (
        overflowOpen &&
        !overflowBtnRef.current?.contains(e.target) &&
        !overflowMenuRef.current?.contains(e.target)
      ) {
        setOverflowOpen(false);
      }
      if (
        accountOpen &&
        !accountBtnRef.current?.contains(e.target) &&
        !accountMenuRef.current?.contains(e.target)
      ) {
        setAccountOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOverflowOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [overflowOpen, accountOpen]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const submitSearch = (q) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = 0;
    }
    go({ page: "search", query: q });
  };

  const handleSearchChange = (val) => {
    setSearchValue(val);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      if (val.trim() || route.page === "search") {
        go({ page: "search", query: val });
      }
    }, 150);
  };

  const handleHeaderPointerDown = (e) => {
    if (!isWinHost || e.button !== 0) return;
    if (e.target?.closest?.("button, input, textarea, select, a, [data-no-drag]")) return;
    if (e.detail >= 2) {
      postWinMsg("window:maximize");
      return;
    }
    const sx = e.clientX;
    const sy = e.clientY;
    const onMove = (mv) => {
      if (Math.hypot(mv.clientX - sx, mv.clientY - sy) >= 4) {
        cleanup();
        postWinMsg("window:drag");
      }
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  };

  const overflowRect = overflowBtnRef.current?.getBoundingClientRect();
  const accountRect = accountBtnRef.current?.getBoundingClientRect();

  const isHome = route.page === "home";
  const isExplore = route.page === "explore" || route.page === "mood";
  const isStats = route.page === "stats";
  const isDownloads = route.page === "downloads";
  const isSettings = route.page === "settings";

  return (
    <header
      className={`app-titlebar${isWinHost ? " has-win-controls" : ""}${winState.maximized ? " is-maximized" : ""}`}
      onPointerDown={handleHeaderPointerDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="titlebar-left">
        <button
          ref={overflowBtnRef}
          type="button"
          className={`titlebar-icon-btn${overflowOpen ? " active" : ""}`}
          title={tr("header_menu")}
          aria-label={tr("header_menu")}
          aria-expanded={overflowOpen}
          onClick={() => {
            setAccountOpen(false);
            setOverflowOpen((v) => !v);
          }}
        >
          <MoreHorizontal size={18} />
        </button>

        <div className="titlebar-history">
          <button
            type="button"
            className="titlebar-icon-btn"
            disabled={!canBack}
            onClick={back}
            title={tr("nav_back")}
            aria-label={tr("nav_back")}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            type="button"
            className="titlebar-icon-btn"
            disabled={!canForward}
            onClick={forward}
            title={tr("nav_forward")}
            aria-label={tr("nav_forward")}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>

      <div className="titlebar-center">
        <button
          type="button"
          className={`titlebar-home-btn${isHome ? " active" : ""}`}
          title={tr("nav_home")}
          aria-label={tr("nav_home")}
          onClick={() => go({ page: "home", moodParams: null })}
        >
          <Home size={19} strokeWidth={isHome ? 2.3 : 1.9} />
        </button>

        <form
          className={`titlebar-search-pill${route.page === "search" ? " is-search-page" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch(searchValue);
          }}
        >
          <Search size={17} className="titlebar-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            className="titlebar-search-input"
            value={searchValue}
            placeholder={tr("header_search_placeholder")}
            aria-label={tr("nav_search")}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => {
              if (route.page !== "search" && searchValue.trim()) {
                go({ page: "search", query: searchValue });
              }
            }}
          />
          {searchValue && (
            <button
              type="button"
              className="titlebar-search-clear"
              title={tr("clear")}
              aria-label={tr("clear")}
              onClick={() => {
                setSearchValue("");
                submitSearch("");
                searchInputRef.current?.focus();
              }}
            >
              <X size={15} />
            </button>
          )}
        </form>

        <button
          type="button"
          className={`titlebar-explore-btn${isExplore ? " active" : ""}`}
          title={tr("nav_explore")}
          aria-label={tr("nav_explore")}
          onClick={() => go({ page: "explore" })}
        >
          <Compass size={19} strokeWidth={isExplore ? 2.3 : 1.9} />
        </button>
      </div>

      <div className="titlebar-right">
        <button
          type="button"
          className={`titlebar-icon-btn${isStats ? " active" : ""}`}
          title={tr("nav_stats")}
          aria-label={tr("nav_stats")}
          onClick={() => go({ page: "stats" })}
        >
          <BarChart3 size={17} strokeWidth={isStats ? 2.3 : 1.9} />
        </button>

        <button
          type="button"
          className={`titlebar-icon-btn${isDownloads ? " active" : ""}`}
          title={tr("nav_downloads")}
          aria-label={tr("nav_downloads")}
          onClick={() => go({ page: "downloads" })}
        >
          <HardDrive size={17} strokeWidth={isDownloads ? 2.3 : 1.9} />
        </button>

        <BitChordPlayHeaderButton />

        <button
          ref={accountBtnRef}
          type="button"
          className={`titlebar-avatar-btn${isSettings || accountOpen ? " active" : ""}`}
          title={accountProfile?.signedIn ? accountProfile.name || tr("account") : tr("nav_settings")}
          aria-label={tr("account")}
          aria-expanded={accountOpen}
          onClick={() => {
            setOverflowOpen(false);
            setAccountOpen((v) => !v);
          }}
        >
          {accountProfile?.signedIn && accountProfile?.avatar ? (
            <img src={artProxy(accountProfile.avatar)} alt="" className="titlebar-avatar-img" />
          ) : (
            <UserRound size={16} />
          )}
        </button>

        {isWinHost && (
          <div className="win-caption-group" data-no-drag>
            <button
              type="button"
              className="win-caption-btn"
              title={tr("win_minimize")}
              aria-label={tr("win_minimize")}
              onClick={() => postWinMsg("window:minimize")}
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              className="win-caption-btn"
              title={winState.maximized ? tr("win_restore") : tr("win_maximize")}
              aria-label={winState.maximized ? tr("win_restore") : tr("win_maximize")}
              onClick={() => postWinMsg("window:maximize")}
            >
              {winState.maximized ? <RestoreSquaresIcon /> : <Square size={11} />}
            </button>
            <button
              type="button"
              className="win-caption-btn is-close"
              title={tr("win_close")}
              aria-label={tr("win_close")}
              onClick={() => postWinMsg("window:close")}
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {overflowOpen &&
        createPortal(
          <div
            ref={overflowMenuRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, overflowRect?.left ?? 12),
              top: (overflowRect?.bottom ?? 48) + 8,
              width: 244,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                go({ page: "settings" });
                setOverflowOpen(false);
              }}
            >
              <Settings size={15} />
              {tr("nav_settings")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                go({ page: "stats" });
                setOverflowOpen(false);
              }}
            >
              <BarChart3 size={15} />
              {tr("nav_stats")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                go({ page: "downloads" });
                setOverflowOpen(false);
              }}
            >
              <HardDrive size={15} />
              {tr("nav_downloads")}
            </button>
            <div className="ctx-sep" />
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setImportOpen?.(true);
                setOverflowOpen(false);
              }}
            >
              <ListPlus size={15} />
              {tr("header_import_playlist")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setShortcutsOpen?.(true);
                setOverflowOpen(false);
              }}
            >
              <Keyboard size={15} />
              {tr("header_shortcuts")}
            </button>
            <div className="ctx-sep" />
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                showToast?.(`BitChord+ Desktop v${version}`);
                setOverflowOpen(false);
              }}
            >
              <Info size={15} />
              BitChord+ v{version}
            </button>
            {isWinHost && (
              <button
                type="button"
                className="ctx-item danger"
                onClick={() => {
                  setOverflowOpen(false);
                  postWinMsg("window:close");
                }}
              >
                <LogOut size={15} />
                {tr("win_quit")}
              </button>
            )}
          </div>,
          document.body,
        )}

      {accountOpen &&
        createPortal(
          <div
            ref={accountMenuRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, Math.min((window.innerWidth || 1280) - 252, (accountRect?.right ?? 260) - 242)),
              top: (accountRect?.bottom ?? 48) + 8,
              width: 242,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="ctx-track-head">
              {accountProfile?.signedIn && accountProfile?.avatar ? (
                <img className="ctx-track-thumb" style={{ borderRadius: "50%" }} src={artProxy(accountProfile.avatar)} alt="" />
              ) : (
                <div className="ctx-track-thumb ctx-track-thumb--empty" style={{ borderRadius: "50%" }}>
                  <UserRound size={17} />
                </div>
              )}
              <div className="ctx-track-meta">
                <div className="ctx-track-title">
                  {accountProfile?.signedIn ? accountProfile.name || "Compte connecté" : tr("not_connected")}
                </div>
                <div className="ctx-track-sub">
                  {accountProfile?.signedIn
                    ? accountProfile.email || "YouTube Music"
                    : tr("sign_in_prompt")}
                </div>
              </div>
            </div>
            <div className="ctx-sep" />
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                openAccountModal?.();
                setAccountOpen(false);
              }}
            >
              <UserRound size={15} />
              {accountProfile?.signedIn ? tr("manage_account") : tr("sign_in")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                go({ page: "settings" });
                setAccountOpen(false);
              }}
            >
              <Settings size={15} />
              {tr("nav_settings")}
            </button>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                go({ page: "library", tab: "playlists" });
                setAccountOpen(false);
              }}
            >
              <Compass size={15} />
              {tr("nav_library")}
            </button>
          </div>,
          document.body,
        )}
    </header>
  );
}
