"use strict";

const fs = require("node:fs");
const path = require("node:path");

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.rmSync(tmp, { force: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function createIntegrationsStore(getAppDataDir) {
  const filePath = () => path.join(getAppDataDir(), "integrations.json");

  function read() {
    return readJsonSafe(filePath(), {});
  }

  function updateSection(section, patch) {
    const current = read();
    const next = {
      ...current,
      [section]: {
        ...(current[section] && typeof current[section] === "object" ? current[section] : {}),
        ...patch,
      },
    };
    writeJsonAtomic(filePath(), next);
    return next[section];
  }

  function getSection(section, defaults = {}) {
    const current = read();
    return {
      ...defaults,
      ...(current[section] && typeof current[section] === "object" ? current[section] : {}),
    };
  }

  return { read, getSection, updateSection, writeJsonAtomic, readJsonSafe };
}

module.exports = { createIntegrationsStore, writeJsonAtomic, readJsonSafe };
