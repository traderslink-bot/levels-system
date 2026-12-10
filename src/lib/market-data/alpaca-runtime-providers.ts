import { gatewayWireEnabled, gatewayWireUrl, gatewayWireSubscription, decodeGatewayWire, type GatewayOperation } from "./traderslink-gateway-wire.js";
import { consumeWatchlistPriceStream } from "./watchlist-alpaca-price-stream.js";
import { admitAcceptedChartInput, bindAcceptedChartInput } from "./accepted-chart-input.js";
import { SCANNER_LEVELS_REGULAR_DATASET } from "./stock-levels-evidence-profile.js";
import { runtimeTradeRevisionQuery, parseRuntimeTradeRevisions, type RuntimeTradeRevisionRequest } from "./runtime-trade-revisions.js";
export type { RuntimeTradeRevisionRequest, RuntimeTradeRevision, RuntimeTradeRevisions } from "./runtime-trade-revisions.js";

/** Portable adapters for the separately hosted levels/Watchlist runtime.
 * Only a private VPS gateway token is used here; no Alpaca broker key.
 */
type RuntimeFrame = "1m" | "daily" | "4h" | "5m";
type HistoricalRequest = { symbol: string; timeframe: RuntimeFrame; lookbackBars: number; endTimeMs?: number; acceptedEvidence?: boolean; sessionMode?: "regular" };
type HistoricalPlan = { plannedBarCount: number; requestStartTimestamp: number; requestEndTimestamp: number };
type RuntimeUpdate = { symbol: string; timestamp: number; lastPrice: number; bid?: number; ask?: number };
type AdapterOptions = { url?: string; token?: string; fetcher?: typeof fetch; now?: () => number; overnightEnabled?: () => boolean };
type RuntimeBar = { time: number; open: number; high: number; low: number; close: number; volume: number };

class RuntimeGateway {
  readonly now: () => number;
  readonly wire = gatewayWireEnabled();
  private readonly base: URL;
  private readonly token: string;
  private readonly fetcher: typeof fetch;
  constructor(options: AdapterOptions = {}) {
    const raw = options.url ?? process.env.TRADERLINK_ALPACA_GATEWAY_URL;
    const token = options.token ?? process.env.TRADERLINK_ALPACA_GATEWAY_TOKEN;
    if (!raw || !token) throw Error("Alpaca VPS gateway configuration is required.");
    this.base = new URL(raw.endsWith("/") ? raw : raw + "/");
    if (this.base.username || this.base.password || this.base.search || this.base.hash || (this.base.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && this.base.protocol === "http:" && this.base.hostname === "127.0.0.1"))) throw Error("Alpaca VPS gateway requires encrypted transport.");
    this.token = token; this.fetcher = options.fetcher ?? fetch; this.now = options.now ?? Date.now;
  }
  async get(path: GatewayOperation, query: URLSearchParams, signal?: AbortSignal) {
    const url = this.wire ? gatewayWireUrl(this.base, path, query) : new URL(path, this.base);
    if (!this.wire) url.search = query.toString();
    const timeout = AbortSignal.timeout(120_000);
    const response = await this.fetcher(url, { headers: { Authorization: `Bearer ${this.token}` }, signal: signal ? AbortSignal.any([signal, timeout]) : timeout, redirect: "error",
      ...(path === "trade-revisions" ? { cache: "no-store" as const } : {}) });
    if (!response.ok) throw Error("Alpaca VPS market data is unavailable.");
    const payload = await response.json();
    if (this.wire && path === "history" && payload?.data && typeof payload.data === "object" &&
        !Array.isArray(payload.data) && Object.hasOwn(payload.data, "acceptedInput")) {
      // Optional invalid metadata must not invalidate otherwise valid historical candles.
      const { acceptedInput: _optional, ...data } = payload.data;
      const plain = decodeGatewayWire(path, { ...payload, data });
      try { return decodeGatewayWire(path, payload); } catch { return plain; }
    }
    return this.wire ? decodeGatewayWire(path, payload) as typeof payload : payload;
  }
  openPrices(symbols: readonly string[], signal: AbortSignal) {
    return this.fetcher(this.wire ? gatewayWireUrl(this.base, "prices") : new URL("prices", this.base), { method: "POST", headers: {
      Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", Accept: "text/event-stream",
    }, body: JSON.stringify(this.wire ? gatewayWireSubscription({ symbols }) : { symbols }), signal, redirect: "error", cache: "no-store" });
  }
}

export async function readAlpacaRuntimeTradeRevisions(request: RuntimeTradeRevisionRequest, options: AdapterOptions = {}) {
  const gateway = new RuntimeGateway(options);
  const query = runtimeTradeRevisionQuery(request, gateway.now());
  return parseRuntimeTradeRevisions(await gateway.get("trade-revisions", query), request);
}

export async function readAlpacaRuntimeReferencePrice(symbol: string, options: AdapterOptions = {}): Promise<{price:number;asOf:number;source:"alpaca"} | null> {
  if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)) return null;
  try {
    const gateway = new RuntimeGateway(options);
    const data = await gateway.get("quotes", new URLSearchParams({symbols:symbol}));
    const trade = data.feed === "sip" ? data.snapshots?.[symbol]?.latestTrade : null;
    const asOf = Date.parse(trade?.t ?? "");
    if (typeof trade?.p !== "number" || !Number.isFinite(trade.p) || trade.p <= 0 || !Number.isFinite(asOf) || asOf > gateway.now()) return null;
    return {price:trade.p,asOf,source:"alpaca"};
  } catch { return null; }
}

/** Current overnight session only, using the actual trade clock. */
export async function readAlpacaCompanyOvernightTrade(
  symbol: string,
  resumeAfter: number,
  options: AdapterOptions = {},
) {
  const gateway = new RuntimeGateway(options);
  const data = await gateway.get("overnight", new URLSearchParams({ symbol }));
  const trade = data.feed === "boats" ? data.trade : null;
  const asOf = Date.parse(trade?.t ?? "");
  return typeof trade?.p === "number" &&
    Number.isFinite(trade.p) &&
    trade.p > 0 &&
    Number.isSafeInteger(asOf) &&
    asOf >= resumeAfter - 8 * 3600_000 &&
    asOf < resumeAfter &&
    asOf <= gateway.now()
    ? { price: trade.p, asOf }
    : null;
}

export class AlpacaRuntimeHistoricalProvider {
  readonly providerName = "alpaca" as const;
  private readonly gateway: RuntimeGateway;
  constructor(options: AdapterOptions = {}) { this.gateway = new RuntimeGateway(options); }
  async fetchCandles(request: HistoricalRequest, plan: HistoricalPlan) {
    const symbol = request.symbol.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)) throw Error("Invalid stock symbol.");
    const started = this.gateway.now();
    const timeframe = { "1m": "1Min", daily: "1Day", "4h": "4Hour", "5m": "5Min" }[request.timeframe];
    const wantsAcceptance = request.acceptedEvidence === true && (request.timeframe === "daily" || request.timeframe === "4h");
    if (request.sessionMode !== undefined && (request.sessionMode !== "regular" || request.timeframe !== "4h" || !wantsAcceptance)) {
      throw Error("Regular Scanner history requires accepted four-hour evidence.");
    }
    const query = new URLSearchParams({ symbol, timeframe, start: String(plan.requestStartTimestamp), end: String(plan.requestEndTimestamp) });
    if (wantsAcceptance) query.set("acceptedEvidence", "1");
    if (request.sessionMode === "regular") query.set("sessionMode", "regular");
    const payload = await this.gateway.get("history", query) as { symbol: string; feed: string; adjustment: string; complete: boolean; bars: RuntimeBar[]; nextPageToken?: string | null; acceptedInput?: unknown };
    if (payload.symbol !== symbol || payload.feed !== "sip" || payload.adjustment !== "split" || !payload.complete || !Array.isArray(payload.bars)) throw Error("Alpaca candle history is incomplete.");
    const bars = new Map<number, RuntimeBar>();
    for (const bar of payload.bars) {
      if (!Number.isSafeInteger(bar.time) || ![bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite) || bar.low <= 0 || bar.high < Math.max(bar.open, bar.close) || bar.low > Math.min(bar.open, bar.close) || bar.volume < 0) throw Error("Invalid Alpaca candle data.");
      if (bar.time * 1000 >= plan.requestStartTimestamp && bar.time * 1000 <= plan.requestEndTimestamp) bars.set(bar.time, bar);
    }
    const receivedAtMs = this.gateway.now();
    const series = { provider: "alpaca" as const, symbol, timeframe: request.timeframe, requestedLookbackBars: request.lookbackBars,
      candles: [...bars.values()].sort((a, b) => a.time - b.time).map(bar => ({ timestamp: bar.time * 1000, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume })),
      fetchStartTimestamp: started, fetchEndTimestamp: receivedAtMs, requestedStartTimestamp: plan.requestStartTimestamp, requestedEndTimestamp: plan.requestEndTimestamp,
      sessionMetadataAvailable: request.timeframe !== "daily", providerMetadata: { source: "alpaca_sip_vps", adjustment: "split" } };
    const unchanged = bars.size === payload.bars.length && payload.bars.every((bar, index) =>
      bar.time * 1000 >= plan.requestStartTimestamp && bar.time * 1000 <= plan.requestEndTimestamp &&
      (index === 0 || bar.time > payload.bars[index - 1]!.time));
    const accepted = wantsAcceptance && unchanged && payload.nextPageToken === null
      ? admitAcceptedChartInput(payload.acceptedInput, { symbol, frame: request.timeframe as "daily" | "4h", requestEndMs: plan.requestEndTimestamp, receivedAtMs })
      : undefined;
    if (request.sessionMode === "regular" && (!accepted || accepted.sessionMode !== "regular" ||
        accepted.datasetId !== SCANNER_LEVELS_REGULAR_DATASET)) {
      throw Error("Qualifying regular four-hour evidence is unavailable.");
    }
    return accepted ? bindAcceptedChartInput(series, accepted) : series;
  }
}

const clock = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", minute: "2-digit" });
function sessionKey(time: number) {
  const values = Object.fromEntries(clock.formatToParts(time).map(part => [part.type, part.value]));
  const minute = Number(values.hour) * 60 + Number(values.minute);
  return { date: `${values.year}-${values.month}-${values.day}`, session: minute < 240 || minute >= 1200 ? "overnight" : minute < 570 ? "premarket" : minute < 960 ? "regular" : "after_hours" };
}

/** Receives SIP trades from the shared gateway socket; BOATS remains REST-only. */
export class AlpacaRuntimeLivePriceProvider {
  private readonly gateway: RuntimeGateway;
  private generation = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private abort?: AbortController;
  private running?: Promise<void>;
  private readonly published = new Map<string, string>();
  private readonly lastOrder = new Map<string, bigint>();
  private feedHealth: { connected: boolean; checkedAt: number } | null = null;
  getFeedHealth() { return this.feedHealth ? { ...this.feedHealth } : null; }
  private readonly overnightEnabled: () => boolean;
  constructor(options: AdapterOptions = {}) {
    this.gateway = new RuntimeGateway(options);
    this.overnightEnabled = options.overnightEnabled ?? (() => false);
  }
  async start(entries: { symbol: string; active: boolean }[], onUpdate: (update: RuntimeUpdate) => void) {
    await this.stop();
    const symbols = [...new Set(entries.filter(entry => entry.active).map(entry => entry.symbol.trim().toUpperCase()))];
    if (symbols.length > 400 || symbols.some(symbol => !/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol))) throw Error("Invalid Alpaca Watchlist population.");
    const generation = ++this.generation, abort = new AbortController(); this.abort = abort;
    const publish = (symbol: string, trade: { p?: number; t?: string } | null, quote?: { bp?: number; ap?: number }, order?: bigint) => {
      if (generation !== this.generation || !trade || typeof trade.p !== "number" || !Number.isFinite(trade.p) || trade.p <= 0) return;
      const timestamp = Date.parse(trade.t ?? ""), now = this.gateway.now();
      if (!Number.isFinite(timestamp) || timestamp > now + 2000) return;
      const source = sessionKey(timestamp), current = sessionKey(now);
      if (current.session === "overnight") { if (!this.overnightEnabled() || now - timestamp > 8 * 3600_000 || source.session !== "overnight") return; }
      else if (source.date !== current.date || source.session !== current.session) return;
      const nextOrder = order ?? BigInt(timestamp) * 1_000_000n;
      if (nextOrder <= (this.lastOrder.get(symbol) ?? 0n)) return;
      this.lastOrder.set(symbol, nextOrder);
      const signature = `${timestamp}:${trade.p}`; if (this.published.get(symbol) === signature) return;
      this.published.set(symbol, signature);
      const book = typeof quote?.bp === "number" && Number.isFinite(quote.bp) && quote.bp > 0 && typeof quote.ap === "number" && Number.isFinite(quote.ap) && quote.ap >= quote.bp ? { bid: quote.bp, ask: quote.ap } : {};
      onUpdate({ symbol, timestamp, lastPrice: trade.p, ...book });
    };
    let failures = 0;
    const poll = async () => {
      const overnight = sessionKey(this.gateway.now()).session === "overnight";
      const mode = new AbortController();
      const signal = AbortSignal.any([abort.signal, mode.signal]);
      // Clock-only session transition check: no network requests or price delay.
      const modeTimer = setInterval(() => {
        if ((sessionKey(this.gateway.now()).session === "overnight") !== overnight) mode.abort();
      }, 1000);
      modeTimer.unref();
      try {
        if (overnight && !this.overnightEnabled()) {
          this.feedHealth = { connected: false, checkedAt: this.gateway.now() };
        } else if (overnight) {
          const remaining = [...symbols];
          let available = false;
          await Promise.all(Array.from({ length: Math.min(4, symbols.length) }, async () => {
            while (remaining.length && generation === this.generation && !signal.aborted && this.overnightEnabled()) {
              const symbol = remaining.shift()!;
              try { const data = await this.gateway.get("overnight", new URLSearchParams({ symbol }), signal); if (data.feed === "boats" && !signal.aborted && this.overnightEnabled()) { available = true; if (generation === this.generation) this.feedHealth = { connected: true, checkedAt: this.gateway.now() }; publish(symbol, data.trade); } } catch { /* Retain last accepted value. */ }
            }
          }));
          if (!available && generation === this.generation) this.feedHealth = { connected: false, checkedAt: this.gateway.now() };
        } else if (symbols.length) {
          await consumeWatchlistPriceStream({ symbols, signal, now: this.gateway.now, wire: this.gateway.wire,
            open: streamSignal => this.gateway.openPrices(symbols, streamSignal),
            onFrame: frame => {
              if (generation !== this.generation || signal.aborted) return;
              this.feedHealth = { connected: frame.connected, checkedAt: this.gateway.now() };
              failures = 0;
              for (const trade of frame.trades) publish(trade.symbol,
                { p: trade.price, t: new Date(trade.timestamp).toISOString() }, undefined, trade.order);
            },
          });
        }
      } catch { if (generation === this.generation) this.feedHealth = { connected: false, checkedAt: this.gateway.now() }; }
      finally {
        clearInterval(modeTimer);
        if (generation === this.generation && symbols.length) {
          const delay = mode.signal.aborted ? 0 : overnight ? 5000 : Math.min(30000, 1000 * 2 ** Math.min(failures++, 5));
          this.timer = setTimeout(() => { this.running = poll(); }, delay);
        }
      }
    };
    if (symbols.length) this.running = poll();
  }
  async stop() {
    this.generation++; clearTimeout(this.timer); this.abort?.abort(); this.abort = undefined;
    await this.running; this.running = undefined;
    this.published.clear(); this.lastOrder.clear(); this.feedHealth = null;
  }
}
