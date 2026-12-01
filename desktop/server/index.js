"use strict";

const core = require("./core-v2.cjs");
const { createIntegrationsStore } = require("./features/integrations-store");
const { createOfflineService } = require("./features/offline");
const { createStreamEngine } = require("./features/stream-engine");
const { createDiscordRpcService } = require("./features/discord-rpc");
const { createLastfmService } = require("./features/lastfm");
const { createLyricsTranslateService } = require("./features/lyrics-translate");
const { createSponsorBlockService } = require("./features/sponsorblock");
const { createYtmPlaylistsService } = require("./features/ytm-playlists");
const { createImportExportService } = require("./features/import-export");
const { createStatsService } = require("./features/stats");
const { createSpotifyCanvasService } = require("./features/spotify-canvas");
const { createSpotifyStatsService } = require("./features/spotify-stats");
const { createAppleArtistService } = require("./features/apple-artist");

const store = createIntegrationsStore(core.getAppDataDir);
const offlineService = createOfflineService(core);
const streamEngine = createStreamEngine(core, offlineService);
offlineService.setStreamEngine(streamEngine);

createDiscordRpcService(core, store);
createLastfmService(core, store);
createLyricsTranslateService(core);
createSponsorBlockService(core);
createYtmPlaylistsService(core);
createImportExportService(core);
createStatsService(core);
const spotifyCanvasService = createSpotifyCanvasService(core, store);
createSpotifyStatsService(core, spotifyCanvasService);
createAppleArtistService(core);

// Mount static dist assets and SPA fallback AFTER all /api/* routes
core.mountStaticAndSpa();

if (core.isSea || process.env.YTM_SKIP_SERVER_START !== "1") {
  core.startServer().catch((err) => {
    core.reportFatalStartup(err);
    setTimeout(() => process.exit(1), 150);
  });
}

module.exports = core;
