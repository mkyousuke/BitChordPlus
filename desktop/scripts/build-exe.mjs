import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const rcedit = require("rcedit");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUILD_DIR = path.join(ROOT, "build-exe");
const DIST_DIR = path.join(ROOT, "dist");
const NATIVE_WIN_DIR = path.join(ROOT, "native", "win");
const OUTPUT_EXE = path.join(BUILD_DIR, "YT-Music-BitChord.exe");

function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd),
    ...opts,
  });
}

function collectFiles(dir, prefix) {
  const out = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const key = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      Object.assign(out, collectFiles(full, key));
    } else if (entry.isFile()) {
      out[key] = full;
    }
  }
  return out;
}

function stripAuthenticodeSignature(exePath) {
  let buf = fs.readFileSync(exePath);
  const e_lfanew = buf.readUInt32LE(0x3c);
  const optStart = e_lfanew + 24;
  const magic = buf.readUInt16LE(optStart);
  if (magic !== 0x20b) {
    throw new Error(`PE32+ attendu (magic=0x${magic.toString(16)})`);
  }
  // Security DataDirectory[4] in PE32+: optStart + 112 (DataDirectory base) + 4*8 = optStart + 144
  const certOffset = buf.readUInt32LE(optStart + 144);
  const certSize = buf.readUInt32LE(optStart + 148);
  if (certOffset > 0 && certSize > 0) {
    buf.writeUInt32LE(0, optStart + 144);
    buf.writeUInt32LE(0, optStart + 148);
    buf.writeUInt32LE(0, optStart + 64); // clear PE CheckSum
    if (certOffset + certSize === buf.length) {
      buf = buf.subarray(0, certOffset);
    }
    fs.writeFileSync(exePath, buf);
    console.log(`Signature PE supprimée (${certSize} octets).`);
  } else {
    console.log("Aucune signature PE présente sur node.exe.");
  }
}

function patchGuiSubsystem(exePath) {
  const buf = fs.readFileSync(exePath);
  const e_lfanew = buf.readUInt32LE(0x3c);
  const optStart = e_lfanew + 24;
  const before = buf.readUInt16LE(optStart + 68);
  buf.writeUInt16LE(2, optStart + 68); // IMAGE_SUBSYSTEM_WINDOWS_GUI
  buf.writeUInt32LE(0, optStart + 64); // CheckSum = 0
  fs.writeFileSync(exePath, buf);
  const verifyBuf = fs.readFileSync(exePath);
  const after = verifyBuf.readUInt16LE(optStart + 68);
  console.log(`Subsystem PE patché : ${before} -> ${after} (GUI).`);
  if (after !== 2) {
    throw new Error("Échec du patch Subsystem GUI");
  }
}

async function main() {
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  console.log("1/6 Compilation Vite du frontend...");
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  run(process.execPath, [viteBin, "build"]);

  console.log("2/6 Bundling serveur Node avec esbuild...");
  const esbuildBin = path.join(ROOT, "node_modules", "esbuild", "bin", "esbuild");
  const serverOut = path.join(BUILD_DIR, "server.cjs");
  run(process.execPath, [
    esbuildBin,
    path.join(ROOT, "server", "index.js"),
    "--bundle",
    "--platform=node",
    "--format=cjs",
    `--outfile=${serverOut}`,
    "--minify",
  ]);

  console.log("3/6 Génération du blob Node.js SEA...");
  const assets = {
    ...collectFiles(DIST_DIR, "dist"),
    "win/YTM-WebViewHost.exe": path.join(NATIVE_WIN_DIR, "YTM-WebViewHost.exe"),
    "win/WebView2Loader.dll": path.join(NATIVE_WIN_DIR, "WebView2Loader.dll"),
  };
  for (const [k, p] of Object.entries(assets)) {
    if (!fs.existsSync(p)) {
      throw new Error(`Asset manquant pour ${k}: ${p}`);
    }
  }
  const seaManifestPath = path.join(BUILD_DIR, "sea-manifest.json");
  fs.writeFileSync(seaManifestPath, JSON.stringify(Object.keys(assets)), "utf8");
  assets["sea-manifest.json"] = seaManifestPath;

  const seaBlobPath = path.join(BUILD_DIR, "sea-prep.blob");
  const seaConfigPath = path.join(BUILD_DIR, "sea-config.json");
  fs.writeFileSync(
    seaConfigPath,
    JSON.stringify(
      {
        main: serverOut,
        output: seaBlobPath,
        disableExperimentalSEAWarning: true,
        useCodeCache: false,
        assets,
      },
      null,
      2,
    ),
    "utf8",
  );
  run(process.execPath, ["--experimental-sea-config", seaConfigPath]);

  console.log("4/6 Préparation de l’exécutable & injection icône/VersionInfo...");
  fs.copyFileSync(process.execPath, OUTPUT_EXE);
  stripAuthenticodeSignature(OUTPUT_EXE);

  const pkgVersion = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version || "4.0.2";
  const winVersion = `${pkgVersion.split(".").slice(0, 3).join(".")}.0`;
  let rceditOk = false;
  let lastRceditErr = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await new Promise((r) => setTimeout(r, attempt === 1 ? 600 : 1500));
      await rcedit(OUTPUT_EXE, {
        icon: path.join(NATIVE_WIN_DIR, "app.ico"),
        "file-version": winVersion,
        "product-version": winVersion,
        "version-string": {
          ProductName: "BitChord+",
          FileDescription: "BitChord+ Client Desktop",
          OriginalFilename: "YT-Music-BitChord.exe",
          CompanyName: "BitChord+",
          LegalCopyright: "BitChord+ Client",
        },
      });
      rceditOk = true;
      break;
    } catch (err) {
      lastRceditErr = err;
      console.warn(`   rcedit tentative ${attempt}/5 en attente (verrou Windows)...`);
    }
  }
  if (!rceditOk) {
    throw lastRceditErr;
  }

  console.log("5/6 Injection du blob SEA via postject...");
  const postjectCli = path.join(ROOT, "node_modules", "postject", "dist", "cli.js");
  let postjectOk = false;
  let lastPostjectErr = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await new Promise((r) => setTimeout(r, attempt === 1 ? 600 : 1500));
      run(process.execPath, [
        postjectCli,
        OUTPUT_EXE,
        "NODE_SEA_BLOB",
        seaBlobPath,
        "--sentinel-fuse",
        "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
        "--overwrite",
      ]);
      postjectOk = true;
      break;
    } catch (err) {
      lastPostjectErr = err;
      console.warn(`   postject tentative ${attempt}/5 en attente (verrou Windows)...`);
    }
  }
  if (!postjectOk) {
    throw lastPostjectErr;
  }

  console.log("6/6 Application du sous-système Windows GUI...");
  patchGuiSubsystem(OUTPUT_EXE);

  const stat = fs.statSync(OUTPUT_EXE);
  console.log(
    `\nBuild terminé avec succès : ${OUTPUT_EXE} (${(stat.size / (1024 * 1024)).toFixed(2)} Mo)`,
  );
}

main().catch((err) => {
  console.error("Erreur de build :", err);
  process.exit(1);
});
