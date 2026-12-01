import ctypes
from ctypes import wintypes
import os
import re
import struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKUP_EXE = os.path.join(ROOT, "backup", "YT-Music-BitChord-v2.2.5.exe")

LUCIDE_MAP = [
    ("I1", "ArrowDown"),
    ("F1", "ArrowUp"),
    ("B0", "Bookmark"),
    ("of", "Check"),
    ("xf", "ChevronDown"),
    ("Ec", "ChevronLeft"),
    ("tu", "ChevronRight"),
    ("np", "ChevronUp"),
    ("sp", "Chrome"),
    ("ff", "CircleCheck"),
    ("rp", "CirclePlus"),
    ("fp", "Compass"),
    ("df", "Disc3"),
    ("Ws", "Download"),
    ("hf", "Ellipsis"),
    ("eu", "ExternalLink"),
    ("pp", "GripVertical"),
    ("Sf", "Heart"),
    ("jf", "History"),
    ("Sp", "House"),
    ("Tp", "Infinity"),
    ("E0", "KeyRound"),
    ("zp", "Library"),
    ("Ap", "ListEnd"),
    ("Ta", "ListMusic"),
    ("Tf", "ListPlus"),
    ("al", "LoaderCircle"),
    ("Y0", "LogOut"),
    ("Op", "Maximize2"),
    ("Up", "MicOff"),
    ("G0", "MicVocal"),
    ("Hp", "Minus"),
    ("wc", "Music"),
    ("Gp", "PanelLeftClose"),
    ("Xp", "PanelLeftOpen"),
    ("_c", "Pause"),
    ("rl", "Play"),
    ("Rc", "Plus"),
    ("Oc", "Radio"),
    ("Dl", "RefreshCw"),
    ("V0", "Repeat1"),
    ("X0", "Repeat"),
    ("Pp", "RotateCcw"),
    ("Pn", "Search"),
    ("lv", "Settings"),
    ("zn", "Shuffle"),
    ("Q0", "SkipBack"),
    ("$0", "SkipForward"),
    ("Dc", "Star"),
    ("Uc", "Trash2"),
    ("Z0", "UserPlus"),
    ("ei", "UserRound"),
    ("mf", "Users"),
    ("K0", "Volume1"),
    ("I0", "Volume2"),
    ("J0", "VolumeX"),
    ("ni", "X"),
]


def load_sea_blob(exe_path: str) -> bytes:
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.LoadLibraryExW.argtypes = [wintypes.LPCWSTR, wintypes.HANDLE, wintypes.DWORD]
    kernel32.LoadLibraryExW.restype = ctypes.c_void_p
    kernel32.FindResourceW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, wintypes.LPCWSTR]
    kernel32.FindResourceW.restype = ctypes.c_void_p
    kernel32.SizeofResource.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    kernel32.SizeofResource.restype = wintypes.DWORD
    kernel32.LoadResource.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    kernel32.LoadResource.restype = ctypes.c_void_p
    kernel32.LockResource.argtypes = [ctypes.c_void_p]
    kernel32.LockResource.restype = ctypes.c_void_p
    kernel32.FreeLibrary.argtypes = [ctypes.c_void_p]

    hmod = kernel32.LoadLibraryExW(exe_path, None, 2)
    if not hmod:
        raise RuntimeError(f"LoadLibraryExW failed for {exe_path}")
    try:
        hrsrc = kernel32.FindResourceW(hmod, "NODE_SEA_BLOB", ctypes.cast(10, wintypes.LPCWSTR))
        if not hrsrc:
            raise RuntimeError("NODE_SEA_BLOB resource not found")
        sz = kernel32.SizeofResource(hmod, hrsrc)
        hres = kernel32.LoadResource(hmod, hrsrc)
        ptr = kernel32.LockResource(hres)
        return ctypes.string_at(ptr, sz)
    finally:
        kernel32.FreeLibrary(hmod)


def parse_sea_blob(blob: bytes):
    magic, flags = struct.unpack_from("<II", blob, 0)
    if magic != 0x143DA20:
        raise RuntimeError(f"Unexpected SEA magic: 0x{magic:x}")

    idx = blob.find(b"server.cjs")
    if idx < 0:
        raise RuntimeError("server.cjs marker not found in SEA blob")
    pos = idx + len(b"server.cjs")
    code_len = struct.unpack_from("<Q", blob, pos)[0]
    pos += 8
    server_js = blob[pos : pos + code_len].decode("utf-8")
    pos += code_len

    n_assets = struct.unpack_from("<Q", blob, pos)[0]
    pos += 8
    assets = {}
    for _ in range(n_assets):
        klen = struct.unpack_from("<Q", blob, pos)[0]
        pos += 8
        key = blob[pos : pos + klen].decode("utf-8")
        pos += klen
        vlen = struct.unpack_from("<Q", blob, pos)[0]
        pos += 8
        val = blob[pos : pos + vlen]
        pos += vlen
        assets[key] = val

    return server_js, assets


def write_bytes(rel_path: str, data: bytes):
    dst = os.path.join(ROOT, rel_path)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "wb") as f:
        f.write(data)


def write_text(rel_path: str, text: str):
    dst = os.path.join(ROOT, rel_path)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def main():
    if not os.path.exists(BACKUP_EXE):
        raise FileNotFoundError(f"Backup executable not found: {BACKUP_EXE}")

    blob = load_sea_blob(BACKUP_EXE)
    server_js, assets = parse_sea_blob(blob)
    print(f"Loaded SEA blob: server.cjs={len(server_js)} chars, assets={len(assets)}")

    # 1. Extract fonts, favicon, and native Win32 WebView host files
    css_asset = None
    fe_asset = None
    for key, val in assets.items():
        if key.startswith("dist/fonts/"):
            rel = os.path.join("public", "fonts", os.path.basename(key))
            write_bytes(rel, val)
        elif key == "dist/favicon.svg":
            write_bytes(os.path.join("public", "favicon.svg"), val)
        elif key == "win/YTM-WebViewHost.exe":
            write_bytes(os.path.join("native", "win", "YTM-WebViewHost.exe"), val)
        elif key == "win/WebView2Loader.dll":
            write_bytes(os.path.join("native", "win", "WebView2Loader.dll"), val)
        elif key.startswith("dist/assets/") and key.endswith(".css"):
            css_asset = val.decode("utf-8")
        elif key.startswith("dist/assets/") and key.endswith(".js"):
            fe_asset = val.decode("utf-8")

    if not css_asset or not fe_asset:
        raise RuntimeError("Missing CSS or JS frontend asset in SEA blob")

    # 2. Extract CSS
    write_text(os.path.join("src", "styles", "base-v2.css"), css_asset)
    print(f"Extracted src/styles/base-v2.css ({len(css_asset)} chars)")

    # 3. Extract server/core-v2.cjs
    srv_start_marker = "var ck={};mx(ck,"
    srv_start = server_js.find(srv_start_marker)
    if srv_start < 0:
        raise RuntimeError("Server start marker not found")
    srv_end_marker = "\n/*!"
    srv_end = server_js.find("\n/*\n  on-finished/index.js:", srv_start)
    if srv_end < 0:
        srv_end = server_js.rfind("\n/*")
    srv_body = server_js[srv_start:srv_end]

    esbuild_shim = (
        '"use strict";\n'
        "var lx = Object.create;\n"
        "var vr = Object.defineProperty;\n"
        "var ux = Object.getOwnPropertyDescriptor;\n"
        "var px = Object.getOwnPropertyNames;\n"
        "var dx = Object.getPrototypeOf,\n"
        "  fx = Object.prototype.hasOwnProperty;\n"
        "var E = (t, e) => () => {\n"
        "  try {\n"
        "    return e || t((e = { exports: {} }).exports, e), e.exports;\n"
        "  } catch (n) {\n"
        "    throw (e = 0), n;\n"
        "  }\n"
        "};\n"
        "var mx = (t, e) => {\n"
        "  for (var n in e) vr(t, n, { get: e[n], enumerable: true });\n"
        "};\n"
        "var Wl = (t, e, n, i) => {\n"
        '  if ((e && typeof e == "object") || typeof e == "function")\n'
        "    for (let r of px(e))\n"
        "      !fx.call(t, r) &&\n"
        "        r !== n &&\n"
        "        vr(t, r, { get: () => e[r], enumerable: !(i = ux(e, r)) || i.enumerable });\n"
        "  return t;\n"
        "};\n"
        "var zt = (t, e, n) => (\n"
        "  (n = t != null ? lx(dx(t)) : {}),\n"
        '  Wl(e || !t || !t.__esModule ? vr(n, "default", { value: t, enumerable: true }) : n, t)\n'
        ");\n"
        'var hx = (t) => Wl(vr({}, "__esModule", { value: true }), t);\n'
        'var Yg = () => require("express");\n\n'
    )
    write_text(os.path.join("server", "core-v2.cjs"), esbuild_shim + srv_body + "\n")
    print(f"Extracted server/core-v2.cjs ({len(srv_body)} chars)")

    # 4. Extract src/core/legacy-v2.jsx
    fe_split = 'ni=ke("x",mv);'
    fe_start = fe_asset.find(fe_split)
    if fe_start < 0:
        raise RuntimeError("Frontend split marker not found")
    fe_start += len(fe_split)
    fe_tail_marker = ";G1.createRoot("
    fe_end = fe_asset.rfind(fe_tail_marker)
    if fe_end < 0:
        raise RuntimeError("Frontend root mount marker not found")
    fe_body = fe_asset[fe_start:fe_end]

    icon_imports = ",\n  ".join(f"{icon_name} as {var_name}" for var_name, icon_name in LUCIDE_MAP)
    fe_header = (
        'import * as h from "react";\n'
        'import * as Ji from "react";\n'
        'import { Fragment, jsx, jsxs } from "react/jsx-runtime";\n'
        "import {\n"
        f"  {icon_imports},\n"
        '} from "lucide-react";\n\n'
        "const i = { Fragment, jsx, jsxs };\n"
        "const ot = (obj, key, value) =>\n"
        "  key in obj\n"
        "    ? Object.defineProperty(obj, key, {\n"
        "        enumerable: true,\n"
        "        configurable: true,\n"
        "        writable: true,\n"
        "        value,\n"
        "      })\n"
        "    : (obj[key] = value);\n\n"
    )
    fe_footer = "\n\nexport const AppRoot = eb;\nexport default eb;\n"
    write_text(os.path.join("src", "core", "legacy-v2.jsx"), fe_header + fe_body + fe_footer)
    print(f"Extracted src/core/legacy-v2.jsx ({len(fe_body)} chars)")


if __name__ == "__main__":
    main()
