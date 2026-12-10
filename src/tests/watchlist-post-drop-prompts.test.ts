import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { breakoutFitsPostDrop, postDropBreakout } from "../lib/ai/watchlist-post-drop-breakout.js";
import { WatchlistAiPrompts } from "../runtime/watchlist-ai-prompts.js";

const bars = [
  [7.55, 7.1, 7.3], [5.4, 3, 3.15], [3.72, 3.2, 3.56], [3.58, 3.3, 3.45],
  [3.74, 3.4, 3.56], [3.59, 3.39, 3.50],
].map(([high, low, close], index) => ({ timestamp: index * 300_000, high, low, close }));

test("a selloff uses only a retested post-drop ceiling and leaves single tests blank", () => {
  const read = (intradayCandles: typeof bars, price = 3.50) =>
    postDropBreakout({ intradayCandles, dailyCandles: [] }, price, 6 * 300_000);
  const ceiling = read(bars);
  assert.deepEqual(ceiling, { low: 3.72, high: 3.74 });
  assert.equal(breakoutFitsPostDrop(ceiling, 7.55), false);
  assert.equal(breakoutFitsPostDrop(ceiling, 3.74), true);
  const single = read(bars.slice(0, 4));
  assert.equal(single, null);
  assert.equal(breakoutFitsPostDrop(single, 3.72), false);
  assert.equal(read(bars, 7.3), undefined);
});

test("named prompt defaults survive restart, respect format, and restore built-in after deletion", () => {
  const dir = mkdtempSync(join(tmpdir(), "watchlist-prompts-"));
  try {
    const file = join(dir, "prompts.json");
    const defaults = { simple: "original simple", current: "original detailed" };
    const store = new WatchlistAiPrompts(file, defaults);
    const saved = store.update({ action: "save", revision: 0, format: "simple", name: "Local ranges", text: "First edit" });
    const id = saved.prompts[0].id;
    store.update({ action: "select", revision: 1, format: "simple", id });
    assert.equal(new WatchlistAiPrompts(file, defaults).selected("simple"), "First edit");
    assert.equal(store.selected("current"), undefined);
    assert.throws(() => store.update({ action: "delete", revision: 1, format: "simple", id }));
    store.update({ action: "save", revision: 2, format: "simple", id, name: "Local ranges", text: "Second edit" });
    assert.equal(store.selected("simple"), "Second edit");
    store.update({ action: "delete", revision: 3, format: "simple", id });
    assert.equal(store.selected("simple"), undefined);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
