"use strict";

function readBoxHeader(buf, off, end) {
  if (off + 8 > end) return null;
  const size32 = buf.readUInt32BE(off);
  const type = buf.toString("ascii", off + 4, off + 8);
  let hdrLen = 8;
  let size = size32;

  if (size32 === 1) {
    if (off + 16 > end) return null;
    const size64 = Number(buf.readBigUInt64BE(off + 8));
    if (!Number.isSafeInteger(size64) || size64 < 16) return null;
    size = size64;
    hdrLen = 16;
  } else if (size32 === 0) {
    size = end - off;
  }

  if (size < hdrLen) return null;
  return {
    type,
    start: off,
    hdrLen,
    dataStart: off + hdrLen,
    size,
    end: off + size,
  };
}

function findMoovRange(buf) {
  if (!buf || buf.length < 16) return null;
  const limit = buf.length;
  let off = 0;
  while (off + 8 <= limit) {
    const size32 = buf.readUInt32BE(off);
    if (size32 === 0) {
      // Top-level box with size=0 extends to EOF, so cannot know complete bounds here
      const box = readBoxHeader(buf, off, limit);
      if (box && box.type === "moov") {
        return { start: box.start, end: box.end, hdrLen: box.hdrLen };
      }
      return null;
    }
    const box = readBoxHeader(buf, off, limit);
    if (!box) return null;
    if (box.type === "moov") {
      if (box.end > limit) return null;
      return { start: box.start, end: box.end, hdrLen: box.hdrLen };
    }
    if (box.end > limit || box.end <= off) return null;
    off = box.end;
  }
  return null;
}

function zeroFullBoxDuration(buf, boxStart, hdrLen, boxEnd, kind) {
  const fullBoxBase = boxStart + hdrLen;
  if (fullBoxBase + 4 > boxEnd) return false;
  const version = buf[fullBoxBase];
  const body = fullBoxBase + 4;

  // mvhd & mdhd share layout: [ctime, mtime, timescale(32), duration];
  // tkhd has: [ctime, mtime, trackId(32), reserved(32), duration].
  const durOffsetFromBody =
    kind === "tkhd" ? (version === 1 ? 24 : 16) : version === 1 ? 20 : 12;
  const durByteLen = version === 1 ? 8 : 4;
  const target = body + durOffsetFromBody;
  if ((version !== 0 && version !== 1) || target + durByteLen > boxEnd) {
    return false;
  }

  if (durByteLen === 4) {
    if (buf.readUInt32BE(target) === 0) return false;
    buf.writeUInt32BE(0, target);
    return true;
  }
  if (buf.readBigUInt64BE(target) === 0n) return false;
  buf.writeBigUInt64BE(0n, target);
  return true;
}

function scanMoovChildren(buf, start, end, state) {
  let off = start;
  while (off + 8 <= end) {
    const box = readBoxHeader(buf, off, end);
    if (!box || box.end > end) break;
    const t = box.type;
    if (t === "mvex") {
      state.hasMvex = true;
    } else if (t === "mvhd" || t === "tkhd" || t === "mdhd") {
      state.targets.push({ type: t, start: box.start, hdrLen: box.hdrLen, end: box.end });
    } else if (t === "trak" || t === "mdia") {
      scanMoovChildren(buf, box.dataStart, box.end, state);
    }
    off = box.end;
  }
}

/**
 * Zéro-duration fix for YouTube fMP4 (itag 140) headers so Apple AVFoundation / WKWebView
 * does not double-count `moov` global durations on top of `moof` fragment durations.
 */
function patchFragmentedMp4Header(inputBuf) {
  const buf = Buffer.isBuffer(inputBuf) ? inputBuf : Buffer.from(inputBuf || []);
  const moov = findMoovRange(buf);
  if (!moov || moov.end > buf.length) {
    return { patched: false, headerBytes: null, moovEnd: 0 };
  }

  const state = { hasMvex: false, targets: [] };
  scanMoovChildren(buf, moov.start + moov.hdrLen, moov.end, state);

  // Never touch progressive non-fragmented MP4 files lacking mvex
  if (!state.hasMvex || state.targets.length === 0) {
    return { patched: false, headerBytes: null, moovEnd: moov.end };
  }

  const headerBytes = Buffer.from(buf.subarray(0, moov.end));
  let changed = false;
  for (const tgt of state.targets) {
    if (zeroFullBoxDuration(headerBytes, tgt.start, tgt.hdrLen, tgt.end, tgt.type)) {
      changed = true;
    }
  }

  if (!changed) {
    return { patched: false, headerBytes: null, moovEnd: moov.end };
  }
  return { patched: true, headerBytes, moovEnd: moov.end };
}

/**
 * Overlays bytes from `patchedHeader` onto any outgoing HTTP 200/206 chunk whose byte range
 * `[chunkStartOffset, chunkStartOffset + chunk.length)` intersects `[0, patchedHeader.length)`.
 */
function applyHeaderOverlay(chunk, chunkStartOffset, patchedHeader) {
  if (!patchedHeader || !patchedHeader.length || !chunk || !chunk.length) {
    return chunk;
  }
  const chunkLen = chunk.length;
  const chunkEnd = chunkStartOffset + chunkLen;
  if (chunkStartOffset >= patchedHeader.length || chunkEnd <= 0) {
    return chunk;
  }

  const out = Buffer.from(chunk);
  const overlapStart = Math.max(0, chunkStartOffset);
  const overlapEnd = Math.min(patchedHeader.length, chunkEnd);
  for (let abs = overlapStart; abs < overlapEnd; abs += 1) {
    out[abs - chunkStartOffset] = patchedHeader[abs];
  }
  return out;
}

module.exports = {
  findMoovRange,
  patchFragmentedMp4Header,
  applyHeaderOverlay,
};
