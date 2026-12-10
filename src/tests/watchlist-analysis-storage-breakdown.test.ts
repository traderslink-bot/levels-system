import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { clearRemovedTickerCandleCache, listRemovedTickerCandleCaches, watchlistCandleCacheBytes } from "../lib/ai/watchlist-analysis-storage-breakdown.js";

test("only deletes the verified generated cache files for a still-removed ticker", async () => {
  const root = mkdtempSync(join(tmpdir(), "watchlist-candle-cleanup-"));
  try {
    const old = join(root, "alpaca", "OLD", "5m");
    const active = join(root, "alpaca", "LIVE", "5m");
    mkdirSync(old, { recursive: true });
    mkdirSync(active, { recursive: true });
    const oldFile = join(old, "4-1000.json");
    const activeFile = join(active, "4-1000.json");
    const unknown = join(old, "unknown.json");
    const linked = join(old, "5-1000.json");
    writeFileSync(oldFile, "three");
    writeFileSync(activeFile, "live");
    writeFileSync(unknown, "outside allowlist");
    symlinkSync(activeFile, linked);
    const [row] = listRemovedTickerCandleCaches(root, new Set(["OLD", "../LIVE"]));
    assert.ok(row);
    assert.equal(row.symbol, "OLD");
    assert.equal(row.files, 1);
    assert.equal(row.bytes, 5);
    assert.equal(await watchlistCandleCacheBytes(root), 5 + 4 + Buffer.byteLength("outside allowlist"));
    assert.equal(clearRemovedTickerCandleCache(root, "OLD", row.revision, () => false), false);
    assert.equal(clearRemovedTickerCandleCache(root, "LIVE", row.revision, symbol => symbol === "OLD"), false);
    writeFileSync(oldFile, "longer contents");
    assert.equal(clearRemovedTickerCandleCache(root, "OLD", row.revision, () => true), false);
    const [fresh] = listRemovedTickerCandleCaches(root, new Set(["OLD"]));
    assert.equal(clearRemovedTickerCandleCache(root, "OLD", fresh!.revision, symbol => symbol === "OLD"), true);
    assert.equal(existsSync(oldFile), false);
    assert.equal(existsSync(activeFile), true);
    assert.equal(existsSync(unknown), true);
    assert.equal(existsSync(linked), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
