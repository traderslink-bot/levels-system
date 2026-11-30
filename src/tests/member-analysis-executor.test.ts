import test from "node:test";
import assert from "node:assert/strict";
import { MemberAnalysisExecutor } from "../runtime/member-analysis-executor.js";
import type { TradersLinkAiReadPayload } from "../lib/live-watchlist/live-watchlist-types.js";

test("lost acknowledgements and repeated starts share one generation even for an off-list ticker", async () => {
  let calls = 0,
    clock = 1000000;
  const read = { symbol: "OFFL" } as TradersLinkAiReadPayload;
  const e = new MemberAnalysisExecutor(
    async () => {
      calls++;
      return read;
    },
    () => clock,
  );
  const id = "example";
  assert.equal(e.lookup(id).status, "unknown");
  assert.equal(e.start(id, "OFFL", "company", e.boot, clock).status, "running");
  assert.equal(e.start(id, "OFFL", "company", e.boot, clock).status, "running");
  assert.throws(() => e.start(id, "DIFF", "company", e.boot, clock));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(e.lookup(id), { boot: e.boot, status: "succeeded", read });
  assert.equal(e.start(id, "OFFL", "company", e.boot, clock).status, "succeeded");
  clock += 3600001;
  assert.equal(e.lookup(id).status, "unknown");
  assert.throws(() => e.start(id, "OFFL", "company", e.boot, 1000000));
  assert.equal(calls, 1);
});
test("new process refuses a request addressed to the old runtime; a failed generator never reports success", async () => {
  const old = new MemberAnalysisExecutor(async () => {
    throw Error();
  });
  let calls = 0;
  const current = new MemberAnalysisExecutor(async () => {
    calls++;
    throw Error();
  });
  assert.throws(() => current.start("qa", "TEST", "company", old.boot, Date.now()));
  assert.equal(calls, 0);
  current.start("qa", "TEST", "company", current.boot, Date.now());
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(current.lookup("qa").status, "failed");
  assert.equal(current.start("qa", "TEST", "company", current.boot, Date.now()).status, "failed");
  assert.equal(calls, 1);
});

test("Company generation honors session and budget, uses the current Admin Watchlist format and records the attempt without Watchlist publication", async (t) => {
  const { ManualWatchlistRuntimeManager } =
    await import("../lib/monitoring/manual-watchlist-runtime-manager.js");
  const now = Date.UTC(2026, 10, 30, 15, 0),
    symbol = "OFFL";
  const prices = t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    assert.equal(new URL(input.toString()).hostname, "query1.finance.yahoo.com");
    return Response.json({
      chart: {
        result: [{ meta: { symbol, regularMarketPrice: 4, regularMarketTime: Math.floor(now / 1000) } }],
      },
    });
  });
  t.mock.method(Date, "now", () => now);
  const observed: { kind: string; value: unknown }[] = [];
  let enabled = true,
    budget = true;
  const fake = {
    options: {
      now: () => now,
      candleFetchService: { getProviderName: () => "yahoo" },
      tradersLinkAiReadService: {
        generate: async (input: {
          analysisFormat: string;
          generationId: string;
          snapshot: { currentPrice: number };
          onAttempt: (attempt: unknown) => void;
          canStartFallback: () => boolean;
        }) => {
          observed.push({
            kind: "generate",
            value: [
              input.analysisFormat,
              input.snapshot.currentPrice,
              input.generationId,
              input.canStartFallback(),
            ],
          });
          input.onAttempt({ status: "success" });
          return { symbol };
        },
      },
      tradersLinkAiReadCostLedger: {
        recordAttempt: (a: { trigger: string }) => observed.push({ kind: "charge", value: a.trigger }),
      },
    },
    analysisFormat: "simple",
    getTradersLinkAiReadGenerationAvailability: () => ({ allowed: enabled }),
    getTradersLinkAiReadDailyCostBudgetStatus: () => ({ canStartRequest: budget }),
    generateLevelsWithWatchlistConfiguration: async () => ({ output: null, seriesMap: {} }),
    buildTradersLinkAiReadPriceActionContext: async () => ({}),
    researchForAnalysis: async () => ({}),
  };
  const run = () =>
    ManualWatchlistRuntimeManager.prototype.generateMemberAnalysis.call(
      fake as unknown as InstanceType<typeof ManualWatchlistRuntimeManager>,
      symbol,
      "company",
      "example",
    );
  enabled = false;
  await assert.rejects(run);
  enabled = true;
  budget = false;
  await assert.rejects(run);
  assert.equal(prices.mock.callCount(), 0);
  budget = true;
  await run();
  fake.analysisFormat = "current";
  await run();
  assert.deepEqual(observed, [
    { kind: "generate", value: ["simple", 4, "example", true] },
    { kind: "charge", value: "member_request" },
    { kind: "generate", value: ["current", 4, "example", true] },
    { kind: "charge", value: "member_request" },
  ]);
});

test("an overnight reference uses the actual trade timestamp and rejects a previous session", async () => {
  const { readAlpacaCompanyOvernightTrade } = await import("../lib/market-data/alpaca-runtime-providers.js");
  const now = Date.UTC(2026, 10, 30, 7),
    resume = Date.UTC(2026, 10, 30, 9);
  let tradeTime = now - 30000;
  const opts = {
    url: "https://fixture.invalid",
    token: "test",
    now: () => now,
    fetcher: async () =>
      Response.json({ feed: "boats", trade: { p: 4.2, t: new Date(tradeTime).toISOString() } }),
  };
  assert.deepEqual(await readAlpacaCompanyOvernightTrade("OFFL", resume, opts), {
    price: 4.2,
    asOf: tradeTime,
  });
  tradeTime -= 12 * 3600000;
  assert.equal(await readAlpacaCompanyOvernightTrade("OFFL", resume, opts), null);
});
