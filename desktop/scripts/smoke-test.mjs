import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EXE = path.join(ROOT, "build-exe", "YT-Music-BitChord.exe");
const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function makeMp4Box(type, payload) {
  const len = 8 + payload.length;
  const out = Buffer.alloc(len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  payload.copy(out, 8);
  return out;
}

function runMp4Fmp4UnitCheck() {
  const { patchFragmentedMp4Header, applyHeaderOverlay } = require(
    path.join(ROOT, "server", "features", "mp4-fmp4-fix.js"),
  );
  const ftyp = makeMp4Box("ftyp", Buffer.from("dash\0\0\0\0iso6mp41", "ascii"));
  const mvhdBody = Buffer.alloc(100);
  mvhdBody.writeUInt32BE(44100, 12);
  mvhdBody.writeUInt32BE(9397248, 16);
  const mvhd = makeMp4Box("mvhd", mvhdBody);
  const mvex = makeMp4Box("mvex", Buffer.alloc(16));
  const tkhdBody = Buffer.alloc(84);
  tkhdBody.writeUInt32BE(1, 12);
  tkhdBody.writeUInt32BE(9397248, 20);
  const tkhd = makeMp4Box("tkhd", tkhdBody);
  const mdhdBody = Buffer.alloc(24);
  mdhdBody.writeUInt32BE(44100, 12);
  mdhdBody.writeUInt32BE(9397248, 16);
  const mdhd = makeMp4Box("mdhd", mdhdBody);
  const mdia = makeMp4Box("mdia", mdhd);
  const trak = makeMp4Box("trak", Buffer.concat([tkhd, mdia]));
  const moov = makeMp4Box("moov", Buffer.concat([mvhd, mvex, trak]));
  const sidx = makeMp4Box("sidx", Buffer.alloc(32, 0xaa));
  const moof = makeMp4Box("moof", Buffer.alloc(48, 0x55));
  const fmp4 = Buffer.concat([ftyp, moov, sidx, moof]);

  const patched = patchFragmentedMp4Header(fmp4);
  assert(patched.patched === true, "fMP4 v0 must be patched");
  assert(patched.moovEnd === ftyp.length + moov.length, "moovEnd mismatch");
  assert(patched.headerBytes.length === patched.moovEnd, "headerBytes length mismatch");

  const fullOut = applyHeaderOverlay(fmp4, 0, patched.headerBytes);
  assert(fullOut.length === fmp4.length, "Overlaid length changed");
  assert(fullOut.subarray(patched.moovEnd).equals(fmp4.subarray(patched.moovEnd)), "Post-moov bytes altered");

  const part = applyHeaderOverlay(fmp4.subarray(24, 240), 24, patched.headerBytes);
  assert(part.equals(fullOut.subarray(24, 240)), "Partial Range overlay mismatch");

  // Progressive MP4 without mvex must remain untouched
  const progMoov = makeMp4Box("moov", Buffer.concat([mvhd, trak]));
  const progMp4 = Buffer.concat([ftyp, progMoov]);
  const progRes = patchFragmentedMp4Header(progMp4);
  assert(progRes.patched === false, "Progressive MP4 without mvex must NOT be patched");
  console.log("12. mp4-fmp4-fix binary test (fMP4 zeroing, partial Range, progressive untouched) OK");
}

async function waitForHealth(child) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Executable exited prematurely with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(800) });
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for /api/health on port 5199");
}

async function main() {
  console.log(`Spawning ${EXE} with NO_LAUNCH=1 PORT=${PORT}...`);
  const child = spawn(EXE, [], {
    env: { ...process.env, NO_LAUNCH: "1", PORT: String(PORT) },
    stdio: "ignore",
    windowsHide: true,
  });

  try {
    const health = await waitForHealth(child);
    console.log("1. /api/health:", JSON.stringify(health));
    assert(health.ok === true && health.buildId === "4.0.8" && typeof health.pid === "number", "health buildId must be 4.0.8 with pid");

    const indexRes = await fetch(`${BASE}/`);
    assert(indexRes.status === 200, "GET / must return 200");
    const html = await indexRes.text();
    assert(html.includes('<div id="root"></div>'), "index.html missing #root");

    const jsMatch = html.match(/src="(\/assets\/[^"]+\.js)"/);
    const cssMatch = html.match(/href="(\/assets\/[^"]+\.css)"/);
    assert(jsMatch && cssMatch, "index.html missing asset tags");

    const jsRes = await fetch(`${BASE}${jsMatch[1]}`);
    const jsText = await jsRes.text();
    assert(jsRes.status === 200 && jsText.length > 10000, "JS bundle failed");
    assert(
      !jsText.includes("Exporter M3U") && !jsText.includes("Playlist export"),
      "Removed playlist export buttons still in JS bundle",
    );
    assert(jsText.includes("faithfulBitChordPlayer"), "faithfulBitChordPlayer missing in JS bundle");
    assert(jsText.includes("Lecteur fidèle"), "Lecteur fidèle setting missing in JS bundle");
    assert(jsText.includes("resolveSafeDuration"), "resolveSafeDuration missing in JS bundle");
    assert(!jsText.includes('.filter="blur(10px)"'), "Legacy ctx.filter blur(10px) still in JS bundle");
    assert(!jsText.includes("eq-vertical-range"), "Legacy eq-vertical-range still in JS bundle");
    for (const removedCls of ["bfp-top-pill", "bfp-bottom-bar", "bfp-home-indicator", "bfp-device-label", "pro-lyrics-toolbar"]) {
      assert(!jsText.includes(removedCls), `Removed UI token ${removedCls} still present in JS bundle`);
    }
    assert(jsText.includes("pro-lyrics-menu-portal"), "pro-lyrics-menu-portal missing in JS bundle");
    assert(jsText.includes("is-queue-tab"), "is-queue-tab missing in JS bundle");
    assert(jsText.includes("bfp-edge-color"), "bfp-edge-color missing in JS bundle");
    assert(jsText.includes("bfp-left-edge-color"), "bfp-left-edge-color missing in JS bundle");
    assert(jsText.includes("onSampleFrame"), "onSampleFrame missing in JS bundle");
    assert(jsText.includes("Passer à la vidéo"), "Passer à la vidéo missing in JS bundle");
    assert(jsText.includes("defaultVideoQuality"), "defaultVideoQuality missing in JS bundle");
    assert(jsText.includes("ytm_bc_v1_playlist_folders"), "ytm_bc_v1_playlist_folders missing in JS bundle");
    assert(jsText.includes("pro-lib-loupe-btn"), "pro-lib-loupe-btn missing in JS bundle");
    assert(jsText.includes("bfp-video-fs-btn"), "bfp-video-fs-btn missing in JS bundle");
    assert(jsText.includes("ytm_bc_v1_ytm_connect"), "ytm_bc_v1_ytm_connect missing in JS bundle");
    assert(jsText.includes("BitChord+ Connect"), "BitChord+ Connect missing in JS bundle");
    assert(jsText.includes("pro-connect-modal"), "pro-connect-modal missing in JS bundle");
    assert(!jsText.includes("Mini-lecteur flottant PiP"), "Removed PiP bar button still in JS bundle");
    assert(jsText.includes("Autres versions"), "Autres versions album section missing in JS bundle");
    assert(jsText.includes("appleArtistBranding"), "appleArtistBranding setting missing in JS bundle");
    assert(jsText.includes("artist-hero-logo"), "artist-hero-logo missing in JS bundle");

    const cssRes = await fetch(`${BASE}${cssMatch[1]}`);
    const cssText = await cssRes.text();
    assert(cssRes.status === 200 && cssText.length > 5000, "CSS bundle failed");
    assert(!/#ff8a00/i.test(cssText), "Hardcoded orange shuffle #ff8a00 still present in CSS");
    assert(cssText.includes(".bfp-card"), ".bfp-card missing in CSS");
    assert(cssText.includes(".bfp-edge-blur-bridge"), ".bfp-edge-blur-bridge missing in CSS");
    assert(cssText.includes(".bfp-edge-blur-bridge--left"), ".bfp-edge-blur-bridge--left missing in CSS");
    assert(cssText.includes(".bfp-video-quality-btn"), ".bfp-video-quality-btn missing in CSS");
    assert(cssText.includes(".pro-lib-loupe-btn"), ".pro-lib-loupe-btn missing in CSS");
    assert(cssText.includes(".pro-folder-mosaic"), ".pro-folder-mosaic missing in CSS");
    assert(cssText.includes(".pro-connect-btn"), ".pro-connect-btn missing in CSS");
    assert(cssText.includes(".pro-connect-dot"), ".pro-connect-dot missing in CSS");
    assert(cssText.includes(".pro-connect-modal"), ".pro-connect-modal missing in CSS");
    assert(cssText.includes(".pro-connect-code-box"), ".pro-connect-code-box missing in CSS");
    assert(cssText.includes(".artist-hero-logo"), ".artist-hero-logo missing in CSS");
    assert(cssText.includes(".artist-hero-avatar"), ".artist-hero-avatar missing in CSS");
    assert(cssText.includes(".faithful-bitchord-np"), ".faithful-bitchord-np missing in CSS");
    assert(cssText.includes(".eq-vslider"), ".eq-vslider missing in CSS");
    assert(cssText.includes(".pro-lyrics-menu-portal"), ".pro-lyrics-menu-portal missing in CSS");
    assert(cssText.includes(".is-queue-tab"), ".is-queue-tab missing in CSS");
    assert(cssText.includes(".pro-queue-drag-ghost"), ".pro-queue-drag-ghost missing in CSS");
    assert(cssText.includes(".is-manual-scroll"), ".is-manual-scroll missing in CSS");
    assert(cssText.includes("--bfp-edge-color"), "--bfp-edge-color missing in CSS");
    assert(cssText.includes("--bfp-left-edge-color"), "--bfp-left-edge-color missing in CSS");
    assert(!cssText.includes(".eq-vertical-range"), "Legacy .eq-vertical-range still in CSS");
    for (const removedCls of ["bfp-top-pill", "bfp-bottom-bar", "bfp-home-indicator", "bfp-device-label", "pro-lyrics-toolbar"]) {
      assert(!cssText.includes(removedCls), `Removed CSS rule ${removedCls} still present in CSS`);
    }
    console.log(`2. SPA & assets OK: ${jsMatch[1]}, ${cssMatch[1]}`);

    const homeRes = await fetch(`${BASE}/api/home`);
    assert(homeRes.status === 200, "GET /api/home must return 200");
    const homeJson = await homeRes.json();
    assert(Array.isArray(homeJson.shelves) && homeJson.shelves.length > 0, "/api/home shelves empty");
    console.log(`3. /api/home OK (${homeJson.shelves.length} shelves)`);

    const t0 = performance.now();
    const p1 = await fetch(`${BASE}/api/player/dQw4w9WgXcQ`).then((r) => r.json());
    const d1 = performance.now() - t0;
    const t1 = performance.now();
    const p2 = await fetch(`${BASE}/api/player/dQw4w9WgXcQ`).then((r) => r.json());
    const d2 = performance.now() - t1;
    console.log(`4. /api/player OK: playableDirect=${p1.playableDirect}, client=${p1.clientUsed}, t1=${d1.toFixed(0)}ms, t2=${d2.toFixed(1)}ms`);
    assert(p1.videoId === "dQw4w9WgXcQ" && p2.videoId === "dQw4w9WgXcQ", "player videoId mismatch");
    if (p1.playableDirect) {
      assert(d2 < 50, `Expected cached 2nd /api/player call < 50ms, got ${d2.toFixed(1)}ms`);
    }

    const offline = await fetch(`${BASE}/api/offline/list`).then((r) => r.json());
    assert(Array.isArray(offline.items) && typeof offline.totalBytes === "number", "offline list invalid");
    console.log(`5. /api/offline/list OK (${offline.items.length} items)`);

    const stats = await fetch(`${BASE}/api/stats/summary`).then((r) => r.json());
    assert(typeof stats.totalSeconds === "number" && Array.isArray(stats.hours), "stats summary invalid");
    const statsDevs = await fetch(`${BASE}/api/stats/devices`).then((r) => r.json());
    assert(Array.isArray(statsDevs.devices) && typeof statsDevs.activeCount === "number", "stats devices invalid");
    console.log(`6. /api/stats/summary & /api/stats/devices OK (totalPlays=${stats.totalPlays}, activeDevices=${statsDevs.activeCount})`);

    const rpc = await fetch(`${BASE}/api/rpc/status`).then((r) => r.json());
    assert(typeof rpc.enabled === "boolean", "rpc status invalid");
    console.log(`7. /api/rpc/status OK (enabled=${rpc.enabled}, connected=${rpc.connected})`);

    const lfm = await fetch(`${BASE}/api/lastfm/status`).then((r) => r.json());
    assert(typeof lfm.connected === "boolean", "lastfm status invalid");
    console.log(`8. /api/lastfm/status OK (connected=${lfm.connected})`);

    const sb = await fetch(`${BASE}/api/sponsorblock/dQw4w9WgXcQ`).then((r) => r.json());
    assert(Array.isArray(sb.segments), "sponsorblock invalid");
    console.log(`9. /api/sponsorblock OK (${sb.segments.length} segments)`);

    const trRes = await fetch(`${BASE}/api/lyrics/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId: "smoke",
        lines: ["Hello world"],
        targetLang: "fr",
        mode: "translate",
      }),
    });
    assert(trRes.status === 200, "POST /api/lyrics/translate failed");
    const trJson = await trRes.json();
    assert(
      Array.isArray(trJson.translations) && trJson.translations[0]?.toLowerCase().includes("bonjour"),
      `Unexpected translation: ${JSON.stringify(trJson)}`,
    );
    console.log(`10. /api/lyrics/translate OK: "${trJson.translations[0]}"`);

    const scStatusRes = await fetch(`${BASE}/api/spotify-canvas/status`);
    assert(scStatusRes.status === 200, "GET /api/spotify-canvas/status failed");
    const scStatus = await scStatusRes.json();
    assert(
      typeof scStatus.enabled === "boolean" &&
        typeof scStatus.configured === "boolean" &&
        typeof scStatus.showInFullscreen === "boolean" &&
        typeof scStatus.showInDrawer === "boolean",
      "spotify-canvas status shape invalid",
    );

    const scTrackRes = await fetch(
      `${BASE}/api/spotify-canvas/track?videoId=test&title=Test&artist=Test`,
    );
    assert(scTrackRes.status === 200, "GET /api/spotify-canvas/track failed");
    const scTrack = await scTrackRes.json();
    assert(typeof scTrack.found === "boolean", "spotify-canvas track response invalid");

    const scMediaBad = await fetch(
      `${BASE}/api/spotify-canvas/media?url=${encodeURIComponent("https://example.com/evil.mp4")}`,
    );
    assert(scMediaBad.status === 400, "SSRF guard on /api/spotify-canvas/media must return 400");
    console.log("11. /api/spotify-canvas endpoints & SSRF guard OK");
    runMp4Fmp4UnitCheck();

    const vidYes = await fetch(
      `${BASE}/api/video/resolve?videoId=iPGgnzc34tY&title=${encodeURIComponent("Djadja")}&artist=${encodeURIComponent("Aya Nakamura")}`,
    ).then((r) => r.json());
    assert(
      vidYes.hasVideo === true &&
        typeof vidYes.videoId === "string" &&
        Array.isArray(vidYes.qualities) &&
        vidYes.qualities.includes("720p"),
      `/api/video/resolve should find video for Djadja: ${JSON.stringify(vidYes)}`,
    );
    const vidNo = await fetch(
      `${BASE}/api/video/resolve?videoId=s5jxGVg813M&title=${encodeURIComponent("Carnet d'adresses")}&artist=${encodeURIComponent("Aya Nakamura")}`,
    ).then((r) => r.json());
    assert(
      vidNo.hasVideo === false,
      `/api/video/resolve should be false for Carnet d'adresses: ${JSON.stringify(vidNo)}`,
    );
    const vStreamRes = await fetch(
      `${BASE}/api/video/stream/${encodeURIComponent(vidYes.videoId)}?quality=720p`,
      { headers: { Range: "bytes=0-4095" } },
    );
    assert(
      vStreamRes.status === 206 &&
        String(vStreamRes.headers.get("content-type") || "").includes("video/mp4"),
      `/api/video/stream failed: status=${vStreamRes.status}`,
    );
    await vStreamRes.arrayBuffer();
    console.log(
      `13. /api/video/resolve & /api/video/stream OK (Djadja=${vidYes.videoId} [${vidYes.qualities.join(",")}], Carnet d'adresses=hasVideo:false)`,
    );

    const { scoreTrackCandidate } = require(path.join(ROOT, "server", "features", "spotify-canvas.js"));
    assert(
      scoreTrackCandidate("Replay", ["Iyaz"], "Replay", "Ronisia") <= 0,
      "Canvas matching must reject same-title song from wrong artist",
    );
    assert(
      scoreTrackCandidate("Sors de ma life", ["Warren Saada", "JEUDI"], "Sors de ma life", "Warren Saada & JEUDI") >= 100,
      "Canvas matching must accept exact title + featuring artists",
    );
    const coreMod = require(path.join(ROOT, "server", "core-v2.cjs"));
    assert(coreMod.isArtistSeparator("et") === true && coreMod.isArtistSeparator(", et") === true, "'et' must be treated as artist separator");
    assert(coreMod.isArtistSeparator("Warren Saada") === false, "Real artist must not be treated as separator");
    assert(coreMod.cleanArtistToken(", JEUDI ") === "JEUDI", "cleanArtistToken must trim leading commas");
    const dedupedAlbs = coreMod.dedupeArtistAlbums([
      { title: "Mon Album (Deluxe)", target: { kind: "album", id: "id_deluxe" } },
      { title: "Mon Album", target: { kind: "album", id: "id_base" } },
      { title: "Mon Album - Réédition", target: { kind: "album", id: "id_re" } },
      { title: "Mon Album (Version Explicite)", target: { kind: "album", id: "id_exp" } },
    ]);
    assert(dedupedAlbs.length === 1 && dedupedAlbs[0].target.id === "id_base", `Expected canonical album id_base, got ${JSON.stringify(dedupedAlbs)}`);
    console.log("14. Canvas artist guard, 'et' separator cleanup & album edition deduplication OK");

    const appleWeeknd = await fetch(`${BASE}/api/apple-artist?name=${encodeURIComponent("The Weeknd")}`).then((r) => r.json());
    assert(
      appleWeeknd.found === true &&
        String(appleWeeknd.avatarUrl || "").includes("mzstatic.com") &&
        String(appleWeeknd.bannerUrl || "").includes("mzstatic.com"),
      `Apple Music profile lookup failed for The Weeknd: ${JSON.stringify(appleWeeknd)}`,
    );
    const appleCharli = await fetch(`${BASE}/api/apple-artist?name=${encodeURIComponent("Charli XCX")}`).then((r) => r.json());
    assert(
      appleCharli.found === true && String(appleCharli.logoUrl || "").includes("mzstatic.com"),
      `Apple Music custom logo lookup failed for Charli XCX: ${JSON.stringify(appleCharli)}`,
    );
    const artProxyRes = await fetch(`${BASE}/api/art?url=${encodeURIComponent(appleCharli.logoUrl)}`);
    assert(
      artProxyRes.status === 200 && String(artProxyRes.headers.get("content-type") || "").includes("image/"),
      `/api/art proxy failed for mzstatic logo: status=${artProxyRes.status}`,
    );
    await artProxyRes.arrayBuffer();
    console.log("15. /api/apple-artist (The Weeknd photo + Charli XCX custom font logo + mzstatic proxy) OK");

    console.log("\nShutting down smoke-test instance cleanly...");
    await fetch(`${BASE}/api/internal/shutdown`, { method: "POST" });
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {}
        resolve();
      }, 3000);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });

    console.log("ALL SMOKE TESTS PASSED!");
  } catch (err) {
    try {
      child.kill();
    } catch {}
    throw err;
  }
}

main().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
