import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version || "4.0.14";
const NODE_VERSION = "v22.15.1";
const APP_BUNDLE_NAME = "BitChord+.app";
const BUILD_ALL = process.argv.includes("--all");

const DIST_DIR = path.join(ROOT, "dist");
const BUILD_MAC_DIR = path.join(ROOT, "build-macos");
const STAGE_DIR = path.join(BUILD_MAC_DIR, "stage");
const CACHE_DIR = path.join(ROOT, ".cache", "node-macos");
const ICNS_PATH = path.join(ROOT, "native", "macos", "AppIcon.icns");
const SWIFT_SRC = path.join(ROOT, "native", "macos", "YTMWebViewHost.swift");

const TARGETS = [
  {
    arch: "arm64",
    label: "Apple Silicon (M1 / M2 / M3 / M4)",
    tarName: `node-${NODE_VERSION}-darwin-arm64.tar.gz`,
    expectedCpuType: 0x0100000c,
    zipName: `BitChordPlus-v${APP_VERSION}-macOS-AppleSilicon-arm64.zip`,
  },
  {
    arch: "x64",
    label: "Intel Mac (x86_64)",
    tarName: `node-${NODE_VERSION}-darwin-x64.tar.gz`,
    expectedCpuType: 0x01000007,
    zipName: `BitChordPlus-v${APP_VERSION}-macOS-Intel-x64.zip`,
  },
];

function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd),
    ...opts,
  });
}

function writeLfFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const normalized = String(content).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  fs.writeFileSync(filePath, Buffer.from(normalized, "utf8"));
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex").toLowerCase();
}

async function fetchShaSums() {
  const url = `https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Échec téléchargement ${url}: HTTP ${res.status}`);
  const text = await res.text();
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-f0-9]{64})\s+(\S+)$/i.exec(line.trim());
    if (m) map.set(m[2], m[1].toLowerCase());
  }
  return map;
}

async function downloadAndVerifyNodeTarball(target, shaMap) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tarPath = path.join(CACHE_DIR, target.tarName);
  const expectedHash = shaMap.get(target.tarName);
  if (!expectedHash) {
    throw new Error(`Empreinte SHA-256 introuvable pour ${target.tarName}`);
  }

  if (fs.existsSync(tarPath)) {
    const existingHash = sha256File(tarPath);
    if (existingHash === expectedHash) {
      console.log(`   Cache SHA-256 valide : ${target.tarName}`);
      return tarPath;
    }
    fs.rmSync(tarPath, { force: true });
  }

  const url = `https://nodejs.org/dist/${NODE_VERSION}/${target.tarName}`;
  console.log(`   Téléchargement ${url}...`);
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`Échec téléchargement ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const actualHash = crypto.createHash("sha256").update(buf).digest("hex").toLowerCase();
  if (actualHash !== expectedHash) {
    throw new Error(
      `SHA-256 invalide pour ${target.tarName}: attendu ${expectedHash}, reçu ${actualHash}`,
    );
  }
  fs.writeFileSync(tarPath, buf);
  console.log(`   Téléchargé et vérifié (SHA-256 OK) : ${(buf.length / (1024 * 1024)).toFixed(2)} Mo`);
  return tarPath;
}

function extractNodeBinary(tarPath, outNodePath, expectedCpuType) {
  fs.mkdirSync(path.dirname(outNodePath), { recursive: true });
  const pyScript = `
import os, sys, tarfile
tar_path, out_path = sys.argv[1], sys.argv[2]
with tarfile.open(tar_path, "r:gz") as tf:
    member = next((m for m in tf.getmembers() if m.name.endswith("/bin/node")), None)
    if member is None:
        raise RuntimeError("bin/node missing in tarball")
    with tf.extractfile(member) as src, open(out_path, "wb") as dst:
        dst.write(src.read())
os.chmod(out_path, 0o755)
`;
  execFileSync("python", ["-c", pyScript, tarPath, outNodePath], { stdio: "inherit" });

  // Verify Mach-O 64-bit header & architecture (magic 0xfeedfacf LE)
  const fd = fs.openSync(outNodePath, "r");
  const hdr = Buffer.alloc(16);
  fs.readSync(fd, hdr, 0, 16, 0);
  fs.closeSync(fd);
  const magic = hdr.readUInt32LE(0);
  const cpuType = hdr.readUInt32LE(4);
  if (magic !== 0xfeedfacf || cpuType !== expectedCpuType) {
    throw new Error(
      `Binaire Mach-O invalide (${outNodePath}): magic=0x${magic.toString(16)}, cpu=0x${cpuType.toString(16)}`,
    );
  }
}

function buildInfoPlist() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>fr</string>
  <key>CFBundleDisplayName</key>
  <string>BitChord+</string>
  <key>CFBundleExecutable</key>
  <string>BitChordPlus</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.bitchord.plus</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>BitChord+</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleVersion</key>
  <string>${APP_VERSION}</string>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.music</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
`;
}

function buildLauncherScript() {
  return `#!/bin/bash
set -euo pipefail

MACOS_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_RES="$(cd "$MACOS_DIR/../Resources" && pwd)"
NODE_BIN="$APP_RES/bin/node"
SERVER_JS="$APP_RES/app/server.cjs"
DIST_DIR="$APP_RES/app/dist"
SWIFT_SRC="$APP_RES/native/YTMWebViewHost.swift"

export YTM_DESKTOP=1
export SERVE_STATIC=1
export YTM_STATIC_DIR="$DIST_DIR"
export PORT="\${PORT:-5173}"

NATIVE_HOST_BIN="$MACOS_DIR/YTMWebViewHost"
HOST_CACHE_DIR="$HOME/Library/Application Support/YT-Music-BitChord/host"
CACHED_HOST_BIN="$HOST_CACHE_DIR/YTMWebViewHost-${APP_VERSION}"

# Si le binaire Swift natif n'est pas encore compilé et que CLT Swift est déjà installé
# (vérification préalable avec xcode-select -p pour ne jamais afficher de popup Xcode)
if [ ! -x "$NATIVE_HOST_BIN" ] && [ ! -x "$CACHED_HOST_BIN" ]; then
  if [ -f "$SWIFT_SRC" ] && xcode-select -p >/dev/null 2>&1 && command -v swiftc >/dev/null 2>&1; then
    mkdir -p "$HOST_CACHE_DIR"
    TMP_HOST="$CACHED_HOST_BIN.tmp-$$"
    if swiftc -O "$SWIFT_SRC" -framework Cocoa -framework WebKit -o "$TMP_HOST" >/dev/null 2>&1; then
      if command -v codesign >/dev/null 2>&1; then
        codesign --force --sign - "$TMP_HOST" >/dev/null 2>&1 || true
      fi
      mv -f "$TMP_HOST" "$CACHED_HOST_BIN"
      chmod +x "$CACHED_HOST_BIN"
    else
      rm -f "$TMP_HOST"
    fi
  fi
fi

if [ -x "$NATIVE_HOST_BIN" ]; then
  exec "$NATIVE_HOST_BIN" --node "$NODE_BIN" --server "$SERVER_JS" --dist "$DIST_DIR"
elif [ -x "$CACHED_HOST_BIN" ]; then
  exec "$CACHED_HOST_BIN" --node "$NODE_BIN" --server "$SERVER_JS" --dist "$DIST_DIR"
else
  exec "$NODE_BIN" "$SERVER_JS"
fi
`;
}

function buildMacInstallerScript() {
  return `#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC_APP="$SCRIPT_DIR/${APP_BUNDLE_NAME}"
DEST_DIR="/Applications"
if [ ! -w "$DEST_DIR" ]; then
  DEST_DIR="$HOME/Applications"
  mkdir -p "$DEST_DIR"
fi
DEST_APP="$DEST_DIR/${APP_BUNDLE_NAME}"

echo "================================================"
echo " Installation BitChord+ v${APP_VERSION}"
echo "================================================"

if [ ! -d "$SRC_APP" ]; then
  echo "Erreur : bundle introuvable ($SRC_APP)"
  exit 1
fi

echo "1/4 Arrêt de toute instance précédente..."
APP_SUPPORT_DIR="$HOME/Library/Application Support/YT-Music-BitChord"
INST_FILE="$APP_SUPPORT_DIR/instance.json"
if [ -f "$INST_FILE" ]; then
  OLD_PORT="$(sed -n 's/.*"port"[[:space:]]*:[[:space:]]*\\([0-9]*\\).*/\\1/p' "$INST_FILE" | head -n 1 || true)"
  if [ -n "$OLD_PORT" ]; then
    curl -fsS -X POST "http://127.0.0.1:$OLD_PORT/api/internal/shutdown" >/dev/null 2>&1 || true
    sleep 1
  fi
fi
pkill -f "YTMWebViewHost" >/dev/null 2>&1 || true
pkill -f "BitChordPlus" >/dev/null 2>&1 || true
pkill -f "YT-Music-BitChord" >/dev/null 2>&1 || true
pkill -f "app/server.cjs" >/dev/null 2>&1 || true
sleep 0.6
pkill -9 -f "YTMWebViewHost" >/dev/null 2>&1 || true
pkill -9 -f "BitChordPlus" >/dev/null 2>&1 || true
pkill -9 -f "YT-Music-BitChord" >/dev/null 2>&1 || true
pkill -9 -f "app/server.cjs" >/dev/null 2>&1 || true
rm -f "$INST_FILE"
rm -rf "$APP_SUPPORT_DIR/host"
rm -rf "$HOME/Library/Caches/com.bitchord.ytm" "$HOME/Library/Caches/com.bitchord.plus" "$HOME/Library/Caches/YTMWebViewHost" "$HOME/Library/WebKit/com.bitchord.ytm" "$HOME/Library/WebKit/com.bitchord.plus" >/dev/null 2>&1 || true

echo "2/4 Suppression de l’attribut Gatekeeper (quarantaine)..."
xattr -dr com.apple.quarantine "$SRC_APP" >/dev/null 2>&1 || true

echo "3/4 Copie dans $DEST_APP..."
rm -rf "$DEST_APP"
cp -R "$SRC_APP" "$DEST_APP"
chmod +x "$DEST_APP/Contents/MacOS/BitChordPlus" "$DEST_APP/Contents/Resources/bin/node"
xattr -dr com.apple.quarantine "$DEST_APP" >/dev/null 2>&1 || true

# Compilation optionnelle du hôte WKWebView natif directement dans le .app si Swift est déjà installé
# Note : on ne signe JAMAIS bin/node avec codesign --deep (cela casserait la signature Apple/JIT sur M1)
SWIFT_SRC="$DEST_APP/Contents/Resources/native/YTMWebViewHost.swift"
NATIVE_HOST="$DEST_APP/Contents/MacOS/YTMWebViewHost"
if [ -f "$SWIFT_SRC" ] && [ ! -x "$NATIVE_HOST" ]; then
  if xcode-select -p >/dev/null 2>&1 && command -v swiftc >/dev/null 2>&1; then
    echo "   Compilation de l’interface native WKWebView (macOS)..."
    if swiftc -O "$SWIFT_SRC" -framework Cocoa -framework WebKit -o "$NATIVE_HOST"; then
      chmod +x "$NATIVE_HOST"
      if command -v codesign >/dev/null 2>&1; then
        codesign --force --sign - "$NATIVE_HOST" >/dev/null 2>&1 || true
      fi
    else
      rm -f "$NATIVE_HOST"
    fi
  fi
fi

if [ -x "$NATIVE_HOST" ] && command -v codesign >/dev/null 2>&1; then
  codesign --force --sign - "$NATIVE_HOST" >/dev/null 2>&1 || true
fi

echo "4/4 Lancement de BitChord+ v${APP_VERSION}..."
open "$DEST_APP"
echo "Installation terminée !"
`;
}

function buildMacReadme(target) {
  return `BitChord+ Desktop v${APP_VERSION} pour MacBook (${target.label})
=======================================================================

1. Installation rapide (recommandée) :
   - Double-cliquez sur « Installer-BitChordPlus-macOS.command ».
   - Si macOS bloque l’ouverture la première fois : clic droit → Ouvrir → Ouvrir
     (ou Réglages Système → Confidentialité et sécurité → Ouvrir quand même).
   - L’application est copiée automatiquement dans /Applications et lancée.

2. Installation manuelle :
   - Glissez « ${APP_BUNDLE_NAME} » dans votre dossier Applications.
   - Si vous ouvrez le fichier téléchargé depuis Safari/Chrome, exécutez dans Terminal :
     xattr -dr com.apple.quarantine "/Applications/${APP_BUNDLE_NAME}"

3. Raccourcis macOS :
   - Command + K : Recherche rapide
   - Command + / : Liste des raccourcis
   - Command + Flèche Gauche / Droite : Piste précédente / suivante
   - E : Égaliseur 10 bandes & Crossfade
   - L : Paroles plein écran | Q : File d’attente à droite

4. Spotify Canvas :
   - Paramètres → Intégrations → Spotify Canvas : collez votre cookie sp_dc.

5. Stockage des données (préférences, téléchargements hors-ligne, statistiques) :
   ~/Library/Application Support/YT-Music-BitChord
`;
}

function zipFolderWithUnixPerms(folderPath, outZipPath) {
  if (fs.existsSync(outZipPath)) fs.rmSync(outZipPath, { force: true });
  const pyZip = `
import os, sys, zipfile
src_dir, out_zip = sys.argv[1], sys.argv[2]
exec_names = {"BitChordPlus", "node", "Installer-BitChordPlus-macOS.command", "YTMWebViewHost"}
with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for root, dirs, files in os.walk(src_dir):
        dirs.sort()
        files.sort()
        for fname in files:
            full = os.path.join(root, fname)
            rel = os.path.relpath(full, src_dir).replace("\\\\", "/")
            zi = zipfile.ZipInfo(rel)
            zi.create_system = 3  # Unix
            is_exec = fname in exec_names or rel.endswith(".sh") or rel.endswith(".command")
            mode = 0o100755 if is_exec else 0o100644
            zi.external_attr = (mode & 0xFFFF) << 16
            with open(full, "rb") as fh:
                zf.writestr(zi, fh.read())
`;
  execFileSync("python", ["-c", pyZip, folderPath, outZipPath], { stdio: "inherit" });
}

async function main() {
  const ACTIVE_TARGETS = BUILD_ALL ? TARGETS : TARGETS.filter((t) => t.arch === "arm64");
  console.log(
    `=== Build macOS BitChord+ v${APP_VERSION} (${ACTIVE_TARGETS.map((t) => t.arch).join(" + ")}) ===`,
  );
  fs.mkdirSync(STAGE_DIR, { recursive: true });

  if (!BUILD_ALL && fs.existsSync(BUILD_MAC_DIR)) {
    fs.rmSync(path.join(BUILD_MAC_DIR, "x64"), { recursive: true, force: true });
    for (const entry of fs.readdirSync(BUILD_MAC_DIR)) {
      if (
        entry.endsWith(".zip") &&
        (!entry.includes(`v${APP_VERSION}`) || entry.includes("Intel-x64"))
      ) {
        fs.rmSync(path.join(BUILD_MAC_DIR, entry), { force: true });
      }
    }
  }

  console.log("1/6 Compilation Vite du frontend...");
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  run(process.execPath, [viteBin, "build"]);

  console.log("2/6 Bundling serveur Node.js (server.cjs)...");
  const esbuildBin = path.join(ROOT, "node_modules", "esbuild", "bin", "esbuild");
  const serverCjsPath = path.join(STAGE_DIR, "server.cjs");
  run(process.execPath, [
    esbuildBin,
    path.join(ROOT, "server", "index.js"),
    "--bundle",
    "--platform=node",
    "--format=cjs",
    `--outfile=${serverCjsPath}`,
    "--minify",
  ]);

  console.log("3/6 Génération de l’icône native macOS (AppIcon.icns)...");
  run("python", [path.join(ROOT, "scripts", "generate-icns.py"), ICNS_PATH]);

  console.log(
    `4/6 Récupération runtime Node.js officiel macOS (${ACTIVE_TARGETS.map((t) => t.arch).join(" + ")})...`,
  );
  const shaMap = await fetchShaSums();

  const plistContent = buildInfoPlist();
  const launcherContent = buildLauncherScript();
  const installerContent = buildMacInstallerScript();

  for (const target of ACTIVE_TARGETS) {
    console.log(`\n5/6 Assemblage .app pour ${target.label}...`);
    const tarPath = await downloadAndVerifyNodeTarball(target, shaMap);

    const archDir = path.join(BUILD_MAC_DIR, target.arch);
    fs.rmSync(archDir, { recursive: true, force: true });
    fs.mkdirSync(archDir, { recursive: true });

    const appDir = path.join(archDir, APP_BUNDLE_NAME);
    const contentsDir = path.join(appDir, "Contents");
    const macosDir = path.join(contentsDir, "MacOS");
    const resDir = path.join(contentsDir, "Resources");

    fs.mkdirSync(macosDir, { recursive: true });
    fs.mkdirSync(path.join(resDir, "bin"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "app"), { recursive: true });
    fs.mkdirSync(path.join(resDir, "native"), { recursive: true });

    writeLfFile(path.join(contentsDir, "Info.plist"), plistContent);
    writeLfFile(path.join(macosDir, "BitChordPlus"), launcherContent);
    fs.copyFileSync(ICNS_PATH, path.join(resDir, "AppIcon.icns"));
    fs.copyFileSync(serverCjsPath, path.join(resDir, "app", "server.cjs"));
    copyDirRecursive(DIST_DIR, path.join(resDir, "app", "dist"));
    fs.copyFileSync(SWIFT_SRC, path.join(resDir, "native", "YTMWebViewHost.swift"));

    const nodeBinDest = path.join(resDir, "bin", "node");
    extractNodeBinary(tarPath, nodeBinDest, target.expectedCpuType);

    if (process.platform === "darwin") {
      try {
        execFileSync(
          "swiftc",
          ["-O", SWIFT_SRC, "-framework", "Cocoa", "-framework", "WebKit", "-o", path.join(macosDir, "YTMWebViewHost")],
          { stdio: "inherit" },
        );
      } catch {}
    }

    writeLfFile(path.join(archDir, "Installer-BitChordPlus-macOS.command"), installerContent);
    writeLfFile(path.join(archDir, "LISEZ-MOI-macOS.txt"), buildMacReadme(target));

    console.log(`6/6 Création archive ZIP avec droits Unix +x (${target.zipName})...`);
    const outZipPath = path.join(BUILD_MAC_DIR, target.zipName);
    zipFolderWithUnixPerms(archDir, outZipPath);
    const stat = fs.statSync(outZipPath);
    console.log(`   Prêt : ${outZipPath} (${(stat.size / (1024 * 1024)).toFixed(2)} Mo)`);
  }

  console.log(`\nBuild macOS (${ACTIVE_TARGETS.map((t) => t.arch).join(" + ")}) terminé avec succès !`);
}

main().catch((err) => {
  console.error("Erreur build-macos :", err);
  process.exit(1);
});
