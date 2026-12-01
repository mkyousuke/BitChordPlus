import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version || "4.0.14";
const VERIFY_ALL = process.argv.includes("--all");
const ARCHES = VERIFY_ALL ? ["arm64", "x64"] : ["arm64"];
const APP_BUNDLE_NAME = "YouTube Music — BitChord.app";
const BUILD_MAC_DIR = path.join(ROOT, "build-macos");
const ICNS_PATH = path.join(ROOT, "native", "macos", "AppIcon.icns");
const SWIFT_SRC = path.join(ROOT, "native", "macos", "YTMWebViewHost.swift");

function assert(cond, msg) {
  if (!cond) throw new Error(`Échec assertion : ${msg}`);
}

function verifyIcns() {
  assert(fs.existsSync(ICNS_PATH), `ICNS manquant : ${ICNS_PATH}`);
  const buf = fs.readFileSync(ICNS_PATH);
  assert(buf.length > 1000, "ICNS trop petit");
  assert(buf.subarray(0, 4).toString("ascii") === "icns", "Magic ICNS invalide");
  const declaredLen = buf.readUInt32BE(4);
  assert(declaredLen === buf.length, `Taille ICNS incohérente (${declaredLen} vs ${buf.length})`);

  const expectedDims = { ic07: 128, ic08: 256, ic09: 512, ic10: 1024 };
  const found = {};
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const tag = buf.subarray(offset, offset + 4).toString("ascii");
    const size = buf.readUInt32BE(offset + 4);
    assert(size >= 8 && offset + size <= buf.length, `Chunk ICNS invalide : ${tag}`);
    const payload = buf.subarray(offset + 8, offset + size);
    if (expectedDims[tag]) {
      assert(
        payload.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
        `Chunk ${tag} n’est pas un PNG valide`,
      );
      const w = payload.readUInt32BE(16);
      const h = payload.readUInt32BE(20);
      assert(
        w === expectedDims[tag] && h === expectedDims[tag],
        `Chunk ${tag} dimensions ${w}x${h}, attendu ${expectedDims[tag]}x${expectedDims[tag]}`,
      );
      found[tag] = `${w}x${h}`;
    }
    offset += size;
  }
  for (const tag of Object.keys(expectedDims)) {
    assert(found[tag], `Chunk ICNS manquant : ${tag}`);
  }
  console.log(`1. ICNS valide (${buf.length} octets) : ${JSON.stringify(found)}`);
}

function verifyPlists() {
  for (const arch of ARCHES) {
    const plistPath = path.join(BUILD_MAC_DIR, arch, APP_BUNDLE_NAME, "Contents", "Info.plist");
    assert(fs.existsSync(plistPath), `Info.plist manquant (${arch})`);
    const raw = fs.readFileSync(plistPath);
    assert(!raw.includes(0x0d), `Info.plist (${arch}) contient des CRLF`);
    const pyCheck = `
import plistlib, sys
with open(sys.argv[1], "rb") as f:
    p = plistlib.load(f)
assert p["CFBundleExecutable"] == "YT-Music-BitChord"
assert p["CFBundleShortVersionString"] == "${APP_VERSION}"
assert p["CFBundleIconFile"] == "AppIcon"
assert p["CFBundleIdentifier"] == "com.bitchord.ytmusic"
assert p["NSAppTransportSecurity"]["NSAllowsLocalNetworking"] is True
`;
    execFileSync("python", ["-c", pyCheck, plistPath], { stdio: "pipe" });
  }
  console.log(`2. Info.plist XML valide & conforme (${ARCHES.join(", ")})`);
}

function verifyBashScriptsLfAndBalance() {
  const scripts = [path.join(ROOT, "scripts", "build-macos.sh")];
  for (const arch of ARCHES) {
    scripts.push(
      path.join(BUILD_MAC_DIR, arch, APP_BUNDLE_NAME, "Contents", "MacOS", "YT-Music-BitChord"),
      path.join(BUILD_MAC_DIR, arch, "Installer-BitChord-macOS.command"),
    );
  }
  for (const p of scripts) {
    assert(fs.existsSync(p), `Script manquant : ${p}`);
    const buf = fs.readFileSync(p);
    assert(!buf.includes(0x0d), `Caractère CR (\\r) détecté dans ${p}`);
    const text = buf.toString("utf8");
    assert(text.startsWith("#!/bin/bash\n"), `Shebang manquant dans ${p}`);
    const ifCount = (text.match(/^\s*if\s+/gm) || []).length;
    const fiCount = (text.match(/^\s*fi\b/gm) || []).length;
    assert(ifCount === fiCount, `Blocs if/fi déséquilibrés dans ${p} (${ifCount} vs ${fiCount})`);
    assert(!text.includes("codesign --force --deep"), `Signature --deep interdite trouvée dans ${p}`);
  }
  const buildMacJs = fs.readFileSync(path.join(ROOT, "scripts", "build-macos.mjs"), "utf8");
  assert(!buildMacJs.includes("codesign --force --deep"), "Signature --deep interdite trouvée dans scripts/build-macos.mjs");
  console.log("3. Scripts bash macOS LF-only + shebang + if/fi équilibrés + sans codesign --deep OK");
}

function verifyMachOHeaders() {
  const allExpected = [
    { arch: "arm64", cpu: 0x0100000c, label: "ARM64" },
    { arch: "x64", cpu: 0x01000007, label: "x86_64" },
  ];
  const expected = allExpected.filter((item) => ARCHES.includes(item.arch));
  for (const item of expected) {
    const nodeBin = path.join(BUILD_MAC_DIR, item.arch, APP_BUNDLE_NAME, "Contents", "Resources", "bin", "node");
    assert(fs.existsSync(nodeBin), `Node macOS manquant : ${nodeBin}`);
    const st = fs.statSync(nodeBin);
    assert(st.size > 40 * 1024 * 1024, `Binaire Node trop petit (${item.arch})`);
    const fd = fs.openSync(nodeBin, "r");
    const hdr = Buffer.alloc(16);
    fs.readSync(fd, hdr, 0, 16, 0);
    fs.closeSync(fd);
    const magic = hdr.readUInt32LE(0);
    const cpuType = hdr.readUInt32LE(4);
    assert(magic === 0xfeedfacf, `Magic Mach-O 64-bit attendu pour ${item.arch}, reçu 0x${magic.toString(16)}`);
    assert(cpuType === item.cpu, `CPU Mach-O attendu 0x${item.cpu.toString(16)} (${item.label}), reçu 0x${cpuType.toString(16)}`);
  }
  console.log(`4. Binaire(s) Mach-O officiel(s) vérifié(s) (${ARCHES.join(", ")}) OK`);
}

function verifyZipsUnixPermissions() {
  const zipByArch = {
    arm64: path.join(BUILD_MAC_DIR, `YT-Music-BitChord-v${APP_VERSION}-macOS-AppleSilicon-arm64.zip`),
    x64: path.join(BUILD_MAC_DIR, `YT-Music-BitChord-v${APP_VERSION}-macOS-Intel-x64.zip`),
  };
  const zips = ARCHES.map((a) => zipByArch[a]);
  for (const zp of zips) {
    assert(fs.existsSync(zp), `Archive ZIP manquante : ${zp}`);
    const pyCheck = `
import sys, zipfile
zp = sys.argv[1]
required_exec = ["Contents/MacOS/YT-Music-BitChord", "Contents/Resources/bin/node", "Installer-BitChord-macOS.command"]
seen = set()
with zipfile.ZipFile(zp, "r") as zf:
    assert zf.testzip() is None, "CRC corrompu dans le zip"
    for zi in zf.infolist():
        if zi.is_dir():
            continue
        assert zi.create_system == 3, f"create_system != Unix pour {zi.filename}: {zi.create_system}"
        mode = (zi.external_attr >> 16) & 0o777
        for req in required_exec:
            if zi.filename.endswith(req):
                assert mode == 0o755, f"Droit +x (0755) manquant pour {zi.filename}: {oct(mode)}"
                seen.add(req)
assert len(seen) == len(required_exec), f"Exécutables manquants dans {zp}: {set(required_exec) - seen}"
`;
    execFileSync("python", ["-c", pyCheck, zp], { stdio: "pipe" });
  }
  console.log(`5. Archive(s) ZIP (${ARCHES.join(", ")}) : intégrité CRC + droits Unix 0755 vérifiés OK`);
}

function verifySwiftHostSource() {
  assert(fs.existsSync(SWIFT_SRC), `Source Swift manquante : ${SWIFT_SRC}`);
  const buf = fs.readFileSync(SWIFT_SRC);
  assert(!buf.includes(0x0d), "CRLF trouvé dans YTMWebViewHost.swift");
  const text = buf.toString("utf8");

  // Simple brace/paren balance outside string literals and line comments
  let braces = 0;
  let parens = 0;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("///")) continue;
    let inStr = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i - 1] !== "\\") {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "/" && line[i + 1] === "/") break;
      if (ch === "{") braces += 1;
      else if (ch === "}") braces -= 1;
      else if (ch === "(") parens += 1;
      else if (ch === ")") parens -= 1;
      assert(braces >= 0 && parens >= 0, "Parenthèse ou accolade fermante orpheline dans Swift");
    }
  }
  assert(braces === 0 && parens === 0, `Accolades/parenthèses non fermées dans Swift (${braces}, ${parens})`);

  const requiredTokens = [
    "YTM_SERVER_READY",
    "applicationWillTerminate",
    "applicationShouldHandleReopen",
    "WKWebsiteDataStore.default()",
    "mediaTypesRequiringUserActionForPlayback = []",
    "NSText.cut(_:)",
    "NSText.copy(_:)",
    "NSText.paste(_:)",
    "NSText.selectAll(_:)",
    "/api/internal/shutdown",
    "macos-native-host",
    "targetFrame.isMainFrame",
    "stopWebViewPlayback",
    "windowWillClose",
  ];
  for (const tok of requiredTokens) {
    assert(text.includes(tok), `Symbole Swift macOS manquant : ${tok}`);
  }
  console.log("6. Validation statique complète de native/macos/YTMWebViewHost.swift OK");
}

function verifyDiscordRpcUnixPaths() {
  const { getDiscordIpcPaths } = require(path.join(ROOT, "server", "features", "discord-rpc.js"));
  const darwinPaths = getDiscordIpcPaths("darwin", { TMPDIR: "/var/folders/xx/T/" });
  assert(
    darwinPaths.includes("/var/folders/xx/T/discord-ipc-0"),
    `Chemin TMPDIR Discord manquant : ${JSON.stringify(darwinPaths.slice(0, 4))}`,
  );
  assert(
    darwinPaths.includes("/tmp/discord-ipc-0"),
    `Chemin /tmp Discord manquant`,
  );
  const winPaths = getDiscordIpcPaths("win32", {});
  assert(winPaths[0] === "\\\\.\\pipe\\discord-ipc-0", "Chemin pipe Windows Discord cassé");
  console.log("7. Chemins socket Unix Discord RPC (macOS & Windows) vérifiés OK");
}

async function verifyBundleRuntime() {
  const armServer = path.join(BUILD_MAC_DIR, "arm64", APP_BUNDLE_NAME, "Contents", "Resources", "app", "server.cjs");
  const distDir = path.join(BUILD_MAC_DIR, "arm64", APP_BUNDLE_NAME, "Contents", "Resources", "app", "dist");
  if (VERIFY_ALL) {
    const x64Server = path.join(BUILD_MAC_DIR, "x64", APP_BUNDLE_NAME, "Contents", "Resources", "app", "server.cjs");
    assert(fs.readFileSync(armServer).equals(fs.readFileSync(x64Server)), "server.cjs arm64 != x64");
  }

  const PORT = 5201;
  const BASE = `http://127.0.0.1:${PORT}`;
  const isoAppData = path.join(BUILD_MAC_DIR, ".verify-appdata");
  fs.rmSync(isoAppData, { recursive: true, force: true });
  fs.mkdirSync(isoAppData, { recursive: true });

  const child = spawn(process.execPath, [armServer], {
    env: {
      ...process.env,
      YTM_DESKTOP: "1",
      YTM_NATIVE_HOST: "1",
      SERVE_STATIC: "1",
      YTM_STATIC_DIR: distDir,
      PORT: String(PORT),
      NO_LAUNCH: "1",
      LOCALAPPDATA: isoAppData,
      HOME: isoAppData,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let stdoutAccum = "";
  let readyLineSeen = false;
  child.stdout.on("data", (d) => {
    stdoutAccum += d.toString("utf8");
    if (stdoutAccum.includes(`YTM_SERVER_READY=${BASE}`)) readyLineSeen = true;
  });

  try {
    const deadline = Date.now() + 12000;
    let health = null;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`Le serveur macOS s’est arrêté prématurément (${child.exitCode})`);
      }
      if (readyLineSeen) {
        try {
          const r = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(800) });
          if (r.ok) {
            health = await r.json();
            break;
          }
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    assert(readyLineSeen, "Signal YTM_SERVER_READY non émis sur stdout");
    assert(
      health?.ok === true && health?.buildId === APP_VERSION && typeof health?.pid === "number",
      `Health invalide : ${JSON.stringify(health)}`,
    );

    const indexHtml = await fetch(`${BASE}/`).then((r) => r.text());
    const jsMatch = indexHtml.match(/src="(\/assets\/[^"]+\.js)"/);
    const cssMatch = indexHtml.match(/href="(\/assets\/[^"]+\.css)"/);
    assert(jsMatch && cssMatch, "Assets manquants dans index.html");

    const jsText = await fetch(`${BASE}${jsMatch[1]}`).then((r) => r.text());
    assert(jsText.includes("⌘"), "Symbole raccourci macOS ⌘ absent du bundle JS");
    assert(jsText.includes("faithfulBitChordPlayer"), "Setting faithfulBitChordPlayer absent du bundle JS");
    assert(jsText.includes("Lecteur fidèle"), "Libellé Lecteur fidèle absent du bundle JS");
    assert(jsText.includes("resolveSafeDuration"), "Garde-fou resolveSafeDuration absent du bundle JS");
    assert(!jsText.includes('.filter="blur(10px)"'), "Ancien ctx.filter blur(10px) encore présent dans le bundle JS");
    assert(!jsText.includes("eq-vertical-range"), "Ancien eq-vertical-range encore présent dans le bundle JS");
    for (const removedCls of ["bfp-top-pill", "bfp-bottom-bar", "bfp-home-indicator", "bfp-device-label", "pro-lyrics-toolbar"]) {
      assert(!jsText.includes(removedCls), `Élément supprimé ${removedCls} encore présent dans le bundle JS`);
    }
    assert(jsText.includes("pro-lyrics-menu-portal"), "Classe pro-lyrics-menu-portal absente du bundle JS");
    assert(jsText.includes("is-queue-tab"), "Classe is-queue-tab absente du bundle JS");
    assert(jsText.includes("bfp-edge-color"), "Variable bfp-edge-color absente du bundle JS");
    assert(jsText.includes("bfp-left-edge-color"), "Variable bfp-left-edge-color absente du bundle JS");
    assert(jsText.includes("onSampleFrame"), "Callback onSampleFrame absent du bundle JS");
    assert(jsText.includes("Passer à la vidéo"), "Option Passer à la vidéo absente du bundle JS");
    assert(jsText.includes("defaultVideoQuality"), "Paramètre defaultVideoQuality absent du bundle JS");
    assert(jsText.includes("ytm_bc_v1_playlist_folders"), "Clé ytm_bc_v1_playlist_folders absente du bundle JS");
    assert(jsText.includes("pro-lib-loupe-btn"), "Classe pro-lib-loupe-btn absente du bundle JS");
    assert(jsText.includes("bfp-video-fs-btn"), "Classe bfp-video-fs-btn absente du bundle JS");
    assert(jsText.includes("ytm_bc_v1_ytm_connect"), "Clé ytm_bc_v1_ytm_connect absente du bundle JS");
    assert(jsText.includes("BitChord+ Connect"), "Libellé BitChord+ Connect absent du bundle JS");
    assert(jsText.includes("statsSource"), "Setting statsSource absent du bundle JS");
    assert(jsText.includes("pro-connect-modal"), "Classe pro-connect-modal absente du bundle JS");
    assert(!jsText.includes("Mini-lecteur flottant PiP"), "Ancien bouton PiP encore présent dans le bundle JS");
    assert(jsText.includes("Autres versions"), "Section Autres versions absente du bundle JS");
    assert(jsText.includes("appleArtistBranding"), "Setting appleArtistBranding absent du bundle JS");
    assert(jsText.includes("artist-hero-logo"), "Classe artist-hero-logo absente du bundle JS");

    const cssText = await fetch(`${BASE}${cssMatch[1]}`).then((r) => r.text());
    assert(cssText.includes(".macos-native-host"), "Classe CSS .macos-native-host absente du CSS");
    assert(!/#ff8a00/i.test(cssText), "Couleur orange #ff8a00 trouvée dans CSS");
    assert(cssText.includes(".bfp-card"), "Classe CSS .bfp-card absente du CSS");
    assert(cssText.includes(".bfp-edge-blur-bridge"), "Classe CSS .bfp-edge-blur-bridge absente du CSS");
    assert(cssText.includes(".bfp-edge-blur-bridge--left"), "Classe CSS .bfp-edge-blur-bridge--left absente du CSS");
    assert(cssText.includes(".bfp-video-quality-btn"), "Classe CSS .bfp-video-quality-btn absente du CSS");
    assert(cssText.includes(".pro-lib-loupe-btn"), "Classe CSS .pro-lib-loupe-btn absente du CSS");
    assert(cssText.includes(".pro-folder-mosaic"), "Classe CSS .pro-folder-mosaic absente du CSS");
    assert(cssText.includes(".pro-connect-btn"), "Classe CSS .pro-connect-btn absente du CSS");
    assert(cssText.includes(".pro-connect-dot"), "Classe CSS .pro-connect-dot absente du CSS");
    assert(cssText.includes(".pro-connect-modal"), "Classe CSS .pro-connect-modal absente du CSS");
    assert(cssText.includes(".pro-connect-code-box"), "Classe CSS .pro-connect-code-box absente du CSS");
    assert(cssText.includes(".artist-hero-logo"), "Classe CSS .artist-hero-logo absente du CSS");
    assert(cssText.includes(".artist-hero-avatar"), "Classe CSS .artist-hero-avatar absente du CSS");
    assert(cssText.includes(".faithful-bitchord-np"), "Classe CSS .faithful-bitchord-np absente du CSS");
    assert(cssText.includes(".eq-vslider"), "Classe CSS .eq-vslider absente du CSS");
    assert(cssText.includes(".pro-lyrics-menu-portal"), "Classe CSS .pro-lyrics-menu-portal absente du CSS");
    assert(cssText.includes(".is-queue-tab"), "Classe CSS .is-queue-tab absente du CSS");
    assert(cssText.includes("--bfp-edge-color"), "Variable CSS --bfp-edge-color absente du CSS");
    assert(cssText.includes("--bfp-left-edge-color"), "Variable CSS --bfp-left-edge-color absente du CSS");
    assert(!cssText.includes(".eq-vertical-range"), "Ancienne classe CSS .eq-vertical-range encore présente dans CSS");
    for (const removedCls of ["bfp-top-pill", "bfp-bottom-bar", "bfp-home-indicator", "bfp-device-label", "pro-lyrics-toolbar"]) {
      assert(!cssText.includes(removedCls), `Règle supprimée ${removedCls} encore présente dans CSS`);
    }

    // Simulate WKWebView / Safari User-Agent on macOS to verify AAC audio/mp4 selection
    const macSafariUa =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15";
    const playerRes = await fetch(`${BASE}/api/player/dQw4w9WgXcQ`, {
      headers: { "User-Agent": macSafariUa },
    }).then((r) => r.json());
    assert(playerRes.playableDirect === true, "Flux direct indisponible sous UA Safari macOS");
    assert(
      playerRes.codec === "AAC" && String(playerRes.mime || "").includes("audio/mp4"),
      `Codec Safari attendu AAC (audio/mp4), reçu ${playerRes.codec} (${playerRes.mime})`,
    );

    const homeRes = await fetch(`${BASE}/api/home`);
    assert(homeRes.status === 200, "GET /api/home KO");
    const scRes = await fetch(`${BASE}/api/spotify-canvas/status`);
    assert(scRes.status === 200, "GET /api/spotify-canvas/status KO");
    const ssRes = await fetch(`${BASE}/api/spotify-stats/artist?name=Test`);
    assert(ssRes.status === 200, "GET /api/spotify-stats/artist KO");
    const ssJson = await ssRes.json();
    assert(ssJson && typeof ssJson.found === "boolean", "Réponse /api/spotify-stats/artist invalide");
    const ssrfRes = await fetch(
      `${BASE}/api/spotify-canvas/media?url=${encodeURIComponent("https://example.com/evil.mp4")}`,
    );
    assert(ssrfRes.status === 400, "SSRF media guard doit renvoyer 400");

    const appleRes = await fetch(`${BASE}/api/apple-artist?name=${encodeURIComponent("Charli XCX")}`).then((r) => r.json());
    assert(
      appleRes.found === true &&
        String(appleRes.avatarUrl || "").includes("mzstatic.com") &&
        String(appleRes.logoUrl || "").includes("mzstatic.com"),
      `Endpoint /api/apple-artist invalide pour Charli XCX : ${JSON.stringify(appleRes)}`,
    );

    // Verify clean shutdown via POST /api/internal/shutdown
    const exitPromise = new Promise((resolve) => child.once("exit", resolve));
    const sdRes = await fetch(`${BASE}/api/internal/shutdown`, { method: "POST" });
    assert(sdRes.status === 200, "POST /api/internal/shutdown refusé");
    const code = await Promise.race([
      exitPromise,
      new Promise((r) => setTimeout(() => r("TIMEOUT"), 4000)),
    ]);
    assert(code === 0, `Arrêt propre attendu code 0, reçu ${code}`);

    console.log(
      `8. Test E2E du bundle macOS OK : YTM_SERVER_READY, health v${APP_VERSION}, AAC (${playerRes.clientUsed}), SSRF=400, shutdown=0`,
    );
  } finally {
    try {
      child.kill();
    } catch {}
    fs.rmSync(isoAppData, { recursive: true, force: true });
  }
}

function makeBox(type, payload) {
  const len = 8 + payload.length;
  const out = Buffer.alloc(len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  payload.copy(out, 8);
  return out;
}

function verifyMp4Fmp4DurationFix() {
  const { patchFragmentedMp4Header, applyHeaderOverlay } = require(
    path.join(ROOT, "server", "features", "mp4-fmp4-fix.js"),
  );

  // 1) Synthetic fMP4 v0 (mvhd v0, tkhd v0, mdhd v0 + mvex + sidx + moof)
  const ftyp = makeBox("ftyp", Buffer.from("dash\0\0\0\0iso6mp41", "ascii"));
  const mvhdV0 = Buffer.alloc(100);
  mvhdV0.writeUInt32BE(44100, 12);
  mvhdV0.writeUInt32BE(9397248, 16);
  const mvhdBoxV0 = makeBox("mvhd", mvhdV0);
  const mvexBox = makeBox("mvex", Buffer.alloc(16));
  const tkhdV0 = Buffer.alloc(84);
  tkhdV0.writeUInt32BE(1, 12);
  tkhdV0.writeUInt32BE(9397248, 20);
  const tkhdBoxV0 = makeBox("tkhd", tkhdV0);
  const mdhdV0 = Buffer.alloc(24);
  mdhdV0.writeUInt32BE(44100, 12);
  mdhdV0.writeUInt32BE(9397248, 16);
  const mdhdBoxV0 = makeBox("mdhd", mdhdV0);
  const mdiaV0 = makeBox("mdia", mdhdBoxV0);
  const trakV0 = makeBox("trak", Buffer.concat([tkhdBoxV0, mdiaV0]));
  const moovV0 = makeBox("moov", Buffer.concat([mvhdBoxV0, mvexBox, trakV0]));
  const sidx = makeBox("sidx", Buffer.alloc(32, 0xbb));
  const moof = makeBox("moof", Buffer.alloc(48, 0xcc));
  const fmp4V0 = Buffer.concat([ftyp, moovV0, sidx, moof]);

  const resV0 = patchFragmentedMp4Header(fmp4V0);
  assert(resV0.patched === true, "Check 9: fMP4 v0 doit être patché");
  assert(resV0.moovEnd === ftyp.length + moovV0.length, "Check 9: moovEnd incorrect");
  assert(resV0.headerBytes.length === resV0.moovEnd, "Check 9: taille headerBytes modifiée");

  const fullPatched = applyHeaderOverlay(fmp4V0, 0, resV0.headerBytes);
  assert(fullPatched.length === fmp4V0.length, "Check 9: taille totale fMP4 modifiée");
  assert(fullPatched.subarray(resV0.moovEnd).equals(fmp4V0.subarray(resV0.moovEnd)), "Check 9: octets sidx/moof altérés");

  // Verify partial Range overlays (0-1, 0-512, 24-200, 1000-2000)
  for (const [s, e] of [[0, 2], [0, 512], [24, 200], [resV0.moovEnd, fmp4V0.length]]) {
    const start = Math.min(s, fmp4V0.length);
    const end = Math.min(e, fmp4V0.length);
    const slice = applyHeaderOverlay(fmp4V0.subarray(start, end), start, resV0.headerBytes);
    assert(slice.equals(fullPatched.subarray(start, end)), `Check 9: overlay Range ${start}-${end} incohérent`);
  }

  // 2) Synthetic fMP4 v1 (64-bit durations)
  const mvhdV1 = Buffer.alloc(112);
  mvhdV1[0] = 1;
  mvhdV1.writeUInt32BE(48000, 20);
  mvhdV1.writeBigUInt64BE(12345678n, 24);
  const tkhdV1 = Buffer.alloc(96);
  tkhdV1[0] = 1;
  tkhdV1.writeBigUInt64BE(12345678n, 28);
  const mdhdV1 = Buffer.alloc(36);
  mdhdV1[0] = 1;
  mdhdV1.writeBigUInt64BE(12345678n, 24);
  const moovV1 = makeBox("moov", Buffer.concat([
    makeBox("mvhd", mvhdV1),
    mvexBox,
    makeBox("trak", Buffer.concat([makeBox("tkhd", tkhdV1), makeBox("mdia", makeBox("mdhd", mdhdV1))])),
  ]));
  const fmp4V1 = Buffer.concat([ftyp, moovV1, moof]);
  const resV1 = patchFragmentedMp4Header(fmp4V1);
  assert(resV1.patched === true, "Check 9: fMP4 v1 64-bit doit être patché");

  // 3) Progressive MP4 (no mvex) must stay completely untouched
  const progMoov = makeBox("moov", Buffer.concat([mvhdBoxV0, trakV0]));
  const progMp4 = Buffer.concat([ftyp, progMoov]);
  const resProg = patchFragmentedMp4Header(progMp4);
  assert(resProg.patched === false, "Check 9: un MP4 progressif sans mvex ne doit PAS être patché");

  console.log("9. Correctif binaire fMP4 (v0 + v1 64-bit, Range partiels, MP4 progressif préservé) vérifié OK");
}

async function main() {
  console.log("=== Vérification complète du build macOS ===\n");
  verifyIcns();
  verifyPlists();
  verifyBashScriptsLfAndBalance();
  verifyMachOHeaders();
  verifyZipsUnixPermissions();
  verifySwiftHostSource();
  verifyDiscordRpcUnixPaths();
  await verifyBundleRuntime();
  verifyMp4Fmp4DurationFix();
  const { scoreTrackCandidate } = require(path.join(ROOT, "server", "features", "spotify-canvas.js"));
  assert(
    scoreTrackCandidate("Replay", ["Iyaz"], "Replay", "Ronisia") <= 0,
    "Canvas matching doit rejeter un autre artiste avec le même titre",
  );
  assert(
    scoreTrackCandidate("Sors de ma life", ["Warren Saada", "JEUDI"], "Sors de ma life", "Warren Saada & JEUDI") >= 100,
    "Canvas matching doit accepter les featurings exacts",
  );
  const coreMod = require(path.join(ROOT, "server", "core-v2.cjs"));
  assert(coreMod.isArtistSeparator("et") === true && coreMod.isArtistSeparator(", et") === true, "'et' doit être exclu comme séparateur");
  assert(coreMod.cleanArtistToken(", JEUDI") === "JEUDI", "Virgules parasites non nettoyées");
  const dedupedAlbs = coreMod.dedupeArtistAlbums([
    { title: "Album Test (Deluxe)", target: { kind: "album", id: "deluxe" } },
    { title: "Album Test", target: { kind: "album", id: "base" } },
    { title: "Album Test (Réédition)", target: { kind: "album", id: "re" } },
  ]);
  assert(dedupedAlbs.length === 1 && dedupedAlbs[0].target.id === "base", "Déduplication éditions album défectueuse");
  console.log(`10. Vérification frontend & Apple Music Artist Branding v${APP_VERSION} OK`);
  console.log("\nTOUTES LES VÉRIFICATIONS MACOS ONT RÉUSSI !");
}

main().catch((err) => {
  console.error("\nVÉRIFICATION MACOS ÉCHOUÉE :", err);
  process.exit(1);
});
