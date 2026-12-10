import { WatchlistAiPrompts } from "./watchlist-ai-prompts.js";
import { SIMPLE_ANALYSIS_PROMPT } from "../lib/ai/watchlist-simple-analysis.js";
import { buildTradersLinkAiReadDeveloperPrompt } from "../lib/ai/traderslink-ai-read-service.js";
import { MemberAnalysisExecutor } from "./member-analysis-executor.js";
import { WATCHLIST_MARKET_DATA_PROFILES, watchlistProviderRolesMatch, identifyWatchlistMarketDataProfile, WatchlistMarketDataProfileGate, WatchlistProfileChangeError } from "./watchlist-market-data-profile.js";
import { upcomingTopWatchesGroup } from "../lib/monitoring/top-watches-calendar.js";
import { getUsEquityTradingDay as topWatchesTradingDay } from "../lib/market-data/us-equity-exchange-calendar.js";
import { isTopWatchesGroup } from "../lib/live-watchlist/top-watches-group.js";
import { isWatchlistModel, isWatchlistReasoningEffort } from "../lib/ai/watchlist-model-options.js";
import "dotenv/config";
import { PrivateWatchlistGenerationStore } from "./private-watchlist-generation-store.js";
import { createPrivateWatchlistGenerationAdapter } from "./private-watchlist-generation-adapter.js";
import { ANALYSIS_REVIEW_PATHS, dispatchAnalysisReviewRequest } from "./manual-watchlist-analysis-review-api.js";
import { TradersLinkAiReadAuditStore } from "../lib/ai/traderslink-ai-read-audit.js";
import { clearRemovedTickerCandleCache, listRemovedTickerCandleCaches, watchlistCandleCacheBytes, watchlistStorageFileBytes } from "../lib/ai/watchlist-analysis-storage-breakdown.js";
import { exportAnalysisReview, matchStoredAnalysisCaptures, serializeAnalysisExport } from "../lib/ai/traderslink-ai-read-review-export.js";

import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CandleFetchService } from "../lib/market-data/candle-fetch-service.js";
import { createHistoricalCandleProvider } from "../lib/market-data/provider-factory.js";
import { YahooHistoricalCandleProvider } from "../lib/market-data/yahoo-historical-candle-provider.js";
import { createPlatformMoomooAiReadCandleLoader } from "../lib/market-data/platform-moomoo-ai-read-candle-loader.js";
import { createPlatformWatchlistIndicatorLoader } from "../lib/market-data/platform-watchlist-indicator-loader.js";
import {
  SAME_DAY_CANDLE_PROVIDER_OPTIONS,
  SelectableSameDayCandleService,
  type SameDayCandleProviderName,
} from "../lib/market-data/selectable-same-day-candle-service.js";
import { CoordinatedCandleFetchService } from "../lib/market-data/coordinated-candle-fetch-service.js";
import { DayTradeAdapterService } from "../lib/day-trade-adapter/day-trade-adapter-service.js";
import { createWatchlistAiHistoricalLoader } from "../lib/market-data/watchlist-ai-historical-loader.js";
import {
  ValidationCachedCandleFetchService,
  resolveValidationCandleCacheMode,
} from "../lib/validation/validation-candle-cache.js";
import { createOpenAITraderCommentaryServiceFromEnv } from "../lib/ai/trader-commentary-service.js";
import {
  createTradersLinkAiReadServiceFromEnv,
} from "../lib/ai/traderslink-ai-read-service.js";
import { TradersLinkAiReadCostLedger } from "../lib/ai/traderslink-ai-read-cost-ledger.js";
import { TradersLinkAiReadRunLedger } from "../lib/ai/traderslink-ai-read-run-ledger.js";
import { TradersLinkAiReadSettingsPersistence } from "../lib/ai/traderslink-ai-read-settings.js";
import { createFinnhubClientFromEnv } from "../lib/stock-context/finnhub-client.js";
import { createYahooClientFromEnv } from "../lib/stock-context/yahoo-client.js";
import { CombinedStockContextProvider } from "../lib/stock-context/stock-context-provider.js";
import {
  createLivePriceProvider,
  resolveLivePriceProviderName,
  type LivePriceProviderName,
} from "../lib/monitoring/live-price-provider-factory.js";
import { LevelStore } from "../lib/monitoring/level-store.js";
import {
  DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS,
  ManualWatchlistRuntimeManager,
  resolveMarketStructureStandalonePostMode,
  type ManualWatchlistHistoricalLookbacks,
} from "../lib/monitoring/manual-watchlist-runtime-manager.js";

import {
  AdaptiveScoringEngine,
  DEFAULT_ADAPTIVE_SCORING_CONFIG,
} from "../lib/monitoring/adaptive-scoring.js";
import {
  createCompositeManualWatchlistLifecycleListener,
  createConsoleManualWatchlistLifecycleListener,
  createManualWatchlistLifecycleFileListener,
  isMarketStructureLifecycleEvent,
} from "../lib/monitoring/manual-watchlist-runtime-events.js";
import { AdaptiveStatePersistence } from "../lib/monitoring/adaptive-state-persistence.js";
import { OpportunityRuntimeController } from "../lib/monitoring/opportunity-runtime-controller.js";
import { createMonitoringEventDiagnosticListener } from "../lib/monitoring/monitoring-event-diagnostic-logger.js";
import { WatchlistMonitor } from "../lib/monitoring/watchlist-monitor.js";
import { WatchlistStatePersistence } from "../lib/monitoring/watchlist-state-persistence.js";
import {
  migrateLegacyManualWatchlistFile,
  resolveDurableManualWatchlistFile,
  resolveManualWatchlistDurableDirectory,
} from "../lib/monitoring/manual-watchlist-durable-storage.js";
import { getWatchlistEntrySessionGroup } from "../lib/monitoring/watchlist-entry-session.js";
import { waitForIbkrConnection } from "../scripts/shared/ibkr-connection.js";
import {
  createIbkrClient,
  isIbkrConnected,
  isIbkrReconnecting,
} from "../scripts/shared/ibkr-runtime.js";
import { createDiscordAlertRouter } from "./manual-watchlist-discord.js";
import { createLiveWatchlistPublisherFromEnv } from "../lib/live-watchlist/live-watchlist-publisher.js";
import { TradersLinkAiReadReviewStore } from "../lib/ai/traderslink-ai-read-review-store.js";
import {
  createDailyWatchlistRecapServiceFromEnv,
  createReviewedDailyWatchlistRecapPosterFromEnv,
} from "../lib/live-watchlist/daily-watchlist-recap.js";
import { resolveLiveWatchlistPullbackReadEnabled } from "../lib/live-watchlist/pullback-read.js";
import type {
  LiveWatchlistPublisher,
  LiveWatchlistPublishedPatch,
  TradersLinkAiReadPayload,
} from "../lib/live-watchlist/live-watchlist-types.js";
import {
  LOCAL_BIND_HOST,
  RequestBodyParseError,
  readJsonBody,
  sendJson,
} from "./manual-watchlist-http.js";
import { resolveMarketDataStatus } from "./manual-watchlist-market-data-status.js";
import { MANUAL_WATCHLIST_PAGE } from "./manual-watchlist-page.js";
import { TRADE_PLAN_REVIEW_PAGE } from "./trade-plan-review-page.js";
import { AI_CLEAN_READ_PAGE } from "./ai-clean-read-page.js";
import { createStockLevelsGenerator } from "./stock-levels-generator.js";
import { generateWithCurrentAlpacaHistory } from "./corrected-levels-history.js";
import {
  appendTradePlanReviewNote,
  buildTradePlanReviewPayload,
  type TradePlanReviewNote,
} from "./trade-plan-review.js";
import {
  AI_CLEAN_READ_REASONING_EFFORT,
  DEFAULT_AI_CLEAN_READ_MODEL,
  appendAiCleanReadComment,
  appendAiCleanReadRecord,
  buildAiCleanReadPayload,
  createOpenAICleanReadServiceFromEnv,
  resolveLatestCleanReadSnapshotInput,
} from "./ai-clean-read.js";
import { resolveLiveThreadPostingProfile } from "../lib/monitoring/live-thread-post-policy.js";
import {
  AutoWatchlistSelector,
  DEFAULT_AUTO_WATCHLIST_SELECTOR_CONFIG,
  type AutoWatchlistSelectorThresholds,
} from "../lib/auto-watchlist/auto-watchlist-selector.js";

const MANUAL_WATCHLIST_RUNTIME_IDENTITY = {
  checkoutRole: "canonical-levels-v2",
  runtimeRoot: process.cwd(),
  entrypointPath: fileURLToPath(import.meta.url),
} as const;
const isRailwayRuntime = Boolean(
  process.env.RAILWAY_ENVIRONMENT?.trim() || process.env.RAILWAY_PROJECT_ID?.trim(),
);
const PORT = Number(process.env.PORT ?? process.env.MANUAL_WATCHLIST_PORT ?? 3010);
const BIND_HOST = process.env.MANUAL_WATCHLIST_BIND_HOST?.trim() ||
  (isRailwayRuntime ? "0.0.0.0" : LOCAL_BIND_HOST);
const RUNTIME_ACCESS_TOKEN_ENV = "MANUAL_WATCHLIST_RUNTIME_ACCESS_TOKEN";
const MONITORING_EVENT_DIAGNOSTICS_ENV = "LEVEL_MONITORING_EVENT_DIAGNOSTICS";
const SESSION_DIRECTORY_ENV = "LEVEL_MANUAL_SESSION_DIRECTORY";
const AI_COMMENTARY_ENV = "LEVEL_AI_COMMENTARY";
const AI_MODEL_ENV = "LEVEL_AI_MODEL";
const AI_CLEAN_READ_MODEL_ENV = "LEVEL_CLEAN_READ_AI_MODEL";
const LEGACY_OPENAI_FEATURES_ENV = "LEVEL_LEGACY_OPENAI_FEATURES_ENABLED";
const MANUAL_WATCHLIST_IBKR_TIMEOUT_ENV = "MANUAL_WATCHLIST_IBKR_TIMEOUT_MS";
const MANUAL_WATCHLIST_LEVEL_SEED_TIMEOUT_ENV = "MANUAL_WATCHLIST_LEVEL_SEED_TIMEOUT_MS";
const MANUAL_WATCHLIST_FAST_LEVEL_CLEAR_COALESCE_ENV = "MANUAL_WATCHLIST_FAST_LEVEL_CLEAR_COALESCE_MS";
const MANUAL_WATCHLIST_CANDLE_CACHE_MODE_ENV = "MANUAL_WATCHLIST_CANDLE_CACHE_MODE";
const MANUAL_WATCHLIST_CANDLE_CACHE_DIR_ENV = "MANUAL_WATCHLIST_CANDLE_CACHE_DIR";
const MANUAL_WATCHLIST_STARTUP_CANDLE_CACHE_ENV = "MANUAL_WATCHLIST_STARTUP_CANDLE_CACHE";
const MANUAL_WATCHLIST_HISTORICAL_PROVIDER_ENV = "LEVEL_HISTORICAL_CANDLE_PROVIDER";
const MANUAL_WATCHLIST_LIVE_PRICE_PROVIDER_ENV = "LEVEL_LIVE_PRICE_PROVIDER";
const MANUAL_WATCHLIST_SAME_DAY_CANDLE_PROVIDER_ENV = "LEVEL_SAME_DAY_CANDLE_PROVIDER";
const MANUAL_WATCHLIST_PROVIDER_CONFIG_PATH_ENV = "LEVEL_MANUAL_PROVIDER_CONFIG_PATH";
const MANUAL_WATCHLIST_LOOKBACK_DAILY_ENV = "LEVEL_MANUAL_LOOKBACK_DAILY";
const MANUAL_WATCHLIST_LOOKBACK_4H_ENV = "LEVEL_MANUAL_LOOKBACK_4H";
const MANUAL_WATCHLIST_LOOKBACK_5M_ENV = "LEVEL_MANUAL_LOOKBACK_5M";
const WATCHLIST_POSTING_PROFILE_ENV = "WATCHLIST_POSTING_PROFILE";
const MARKET_STRUCTURE_STANDALONE_POSTS_ENV = "MARKET_STRUCTURE_STANDALONE_POSTS";
const LIVE_WATCHLIST_HEALTH_PUBLISH_INTERVAL_MS = 15_000;
let lastPublishedLiveWatchlistHealthStatus: string | null = null;
let pendingLiveWatchlistHealthStatus: string | null = null;
const DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS = 90_000;
const DEFAULT_MANUAL_WATCHLIST_LEVEL_SEED_TIMEOUT_MS = 90_000;
const DEFAULT_MANUAL_WATCHLIST_FAST_LEVEL_CLEAR_COALESCE_MS = 5000;
const DEFAULT_EODHD_MANUAL_WATCHLIST_4H_LOOKBACK = 900;
function openManualWatchlistInBrowser(url: string): void {
  const [command, args] = process.platform === "win32"
    ? ["cmd.exe", ["/c", "start", "", url]]
    : process.platform === "darwin"
      ? ["open", [url]]
      : ["xdg-open", [url]];
  const browser = spawn(command, args, { detached: true, stdio: "ignore" });
  browser.unref();
}

function requestHasRuntimeAccess(request: IncomingMessage, accessToken: string): boolean {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return false;
  const presented = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(accessToken);
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}
type DiscordMessage = {
  id: string;
  content?: string;
  thread?: {
    id?: string;
    name?: string;
  };
};

type DiscordThreadChannel = {
  id: string;
  name?: string;
  parent_id?: string | null;
};

type DiscordThreadListResponse = {
  threads?: DiscordThreadChannel[];
};

type DiscordChannelCleanupResult = {
  threadDeleteCount: number;
  parentMessageDeleteCount: number;
  skippedParentMessageCount: number;
  deletedThreads: Array<{ id: string; name: string }>;
  deletedParentMessages: Array<{ id: string; label: string }>;
};

const DISCORD_API_BASE_URL = "https://discord.com/api/v10";
const DISCORD_CLEANUP_PAGE_LIMIT = 100;
const DISCORD_CLEANUP_PARENT_MESSAGE_PAGE_LIMIT = 50;
const DISCORD_CLEANUP_RETRY_DELAY_MS = 1000;
const RUNTIME_HISTORICAL_PROVIDER_OPTIONS = ["ibkr", "eodhd", "alpaca"] as const;
const RUNTIME_LIVE_PROVIDER_OPTIONS = ["ibkr", "eodhd", "moomoo", "alpaca"] as const;
const PROVIDER_CONFIG_VERSION = 2;
const AUTO_WATCHLIST_THRESHOLD_KEYS = new Set<keyof AutoWatchlistSelectorThresholds>(
  Object.keys(DEFAULT_AUTO_WATCHLIST_SELECTOR_CONFIG) as Array<keyof AutoWatchlistSelectorThresholds>,
);

type RuntimeHistoricalProviderName = (typeof RUNTIME_HISTORICAL_PROVIDER_OPTIONS)[number];

type RuntimeProviderConfig = {
  version: typeof PROVIDER_CONFIG_VERSION;
  alpacaOvernightEnabled?: boolean;
  lastUpdated: number;
  historicalProvider: RuntimeHistoricalProviderName;
  liveProvider: LivePriceProviderName;
  sameDayCandleProvider: SameDayCandleProviderName;
};

function isTruthyEnv(value: string | undefined): boolean {
  if (!value) {
    return false;
  }

  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parseAutoWatchlistThresholds(
  raw: unknown,
): Partial<AutoWatchlistSelectorThresholds> | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("thresholds must be an object.");
  }
  const parsed: Partial<AutoWatchlistSelectorThresholds> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!AUTO_WATCHLIST_THRESHOLD_KEYS.has(key as keyof AutoWatchlistSelectorThresholds)) {
      throw new Error(`Unknown automatic selector threshold: ${key}.`);
    }
    (parsed as Record<string, unknown>)[key] = value;
  }
  return parsed;
}

function resolvePositiveIntegerEnv(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveHistoricalProviderName(raw: string | undefined): RuntimeHistoricalProviderName {
  return raw?.trim().toLowerCase() === "alpaca" ? "alpaca" : raw?.trim().toLowerCase() === "eodhd" ? "eodhd" : "ibkr";
}

function parseRuntimeHistoricalProviderName(raw: unknown): RuntimeHistoricalProviderName | null {
  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return normalized === "alpaca" || normalized === "ibkr" || normalized === "eodhd" ? normalized : null;
}

function parseRuntimeLiveProviderName(raw: unknown): LivePriceProviderName | null {
  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return normalized === "alpaca" || normalized === "ibkr" || normalized === "eodhd" || normalized === "moomoo" ? normalized : null;
}

function parseSameDayCandleProviderName(raw: unknown): SameDayCandleProviderName | null {
  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return normalized === "alpaca" || normalized === "yahoo" || normalized === "moomoo" ? normalized : null;
}

function resolveProviderConfigPath(): string {
  return process.env[MANUAL_WATCHLIST_PROVIDER_CONFIG_PATH_ENV]?.trim() ||
    resolveDurableManualWatchlistFile("manual-watchlist-provider-config.json");
}

function loadRuntimeProviderConfig(path: string): RuntimeProviderConfig | null {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    const historicalProvider = parseRuntimeHistoricalProviderName(parsed.historicalProvider);
    const liveProvider = parseRuntimeLiveProviderName(parsed.liveProvider) ?? "ibkr";
    const sameDayCandleProvider = parseSameDayCandleProviderName(parsed.sameDayCandleProvider) ?? "yahoo";
    if ((parsed.version !== 1 && parsed.version !== PROVIDER_CONFIG_VERSION) || !historicalProvider) {
      return null;
    }

    return {
      version: PROVIDER_CONFIG_VERSION,
      alpacaOvernightEnabled: parsed.alpacaOvernightEnabled === true,
      lastUpdated:
        typeof parsed.lastUpdated === "number" && Number.isFinite(parsed.lastUpdated)
          ? parsed.lastUpdated
          : 0,
      historicalProvider,
      liveProvider,
      sameDayCandleProvider,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[ManualWatchlistRuntime] Failed to load provider config at ${path}: ${message}`);
    }

    return null;
  }
}

function saveRuntimeProviderConfig(
  path: string,
  config: Omit<RuntimeProviderConfig, "version" | "lastUpdated">,
): void {
  const previous = loadRuntimeProviderConfig(path);
  const persisted: RuntimeProviderConfig = {
    alpacaOvernightEnabled: previous?.alpacaOvernightEnabled === true,
    version: PROVIDER_CONFIG_VERSION,
    lastUpdated: Math.max(Date.now(), (previous?.lastUpdated ?? 0) + 1),
    ...config,
  };
  const tempPath = `${path}.tmp`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(tempPath, `${JSON.stringify(persisted, null, 2)}\n`, "utf8");
  renameSync(tempPath, path);
}

function resolveDefaultManualWatchlistHistoricalLookbacks(
  providerName: RuntimeHistoricalProviderName,
): ManualWatchlistHistoricalLookbacks {
  if (providerName === "eodhd") {
    return {
      ...DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS,
      "4h": DEFAULT_EODHD_MANUAL_WATCHLIST_4H_LOOKBACK,
    };
  }

  return DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS;
}

function resolveManualWatchlistHistoricalLookbacks(
  providerName: RuntimeHistoricalProviderName,
): ManualWatchlistHistoricalLookbacks {
  const defaults = resolveDefaultManualWatchlistHistoricalLookbacks(providerName);

  return {
    daily: resolvePositiveIntegerEnv(
      process.env[MANUAL_WATCHLIST_LOOKBACK_DAILY_ENV],
      defaults.daily,
    ),
    "4h": resolvePositiveIntegerEnv(
      process.env[MANUAL_WATCHLIST_LOOKBACK_4H_ENV],
      defaults["4h"],
    ),
    "5m": resolvePositiveIntegerEnv(
      process.env[MANUAL_WATCHLIST_LOOKBACK_5M_ENV],
      defaults["5m"],
    ),
  };
}

function publishLiveWatchlistHealth(args: {
  publisher: LiveWatchlistPublisher | null;
  manager: ManualWatchlistRuntimeManager;
  startupState: "booting" | "ready" | "error";
  liveProviderName: LivePriceProviderName;
  ibkrConnected: boolean;
  ibkrReconnecting: boolean;
}): void {
  if (!args.publisher?.publishHealth) {
    return;
  }

  const health = args.manager.getRuntimeHealth();
  const marketDataStatus = resolveMarketDataStatus({
    liveProviderName: args.liveProviderName,
    startupState: args.startupState,
    ibkrConnected: args.ibkrConnected,
    ibkrReconnecting: args.ibkrReconnecting,
    priceFeedStatus: health.providerHealth.priceFeedStatus,
  });
  if (
    marketDataStatus === lastPublishedLiveWatchlistHealthStatus ||
    marketDataStatus === pendingLiveWatchlistHealthStatus
  ) {
    return;
  }
  pendingLiveWatchlistHealthStatus = marketDataStatus;
  void args.publisher
    .publishHealth({
      type: "health",
      marketDataStatus,
      marketDataUpdatedAt: health.lastPriceUpdateAt,
    })
    .then(() => {
      lastPublishedLiveWatchlistHealthStatus = marketDataStatus;
      if (pendingLiveWatchlistHealthStatus === marketDataStatus) {
        pendingLiveWatchlistHealthStatus = null;
      }
    })
    .catch((error) => {
      if (pendingLiveWatchlistHealthStatus === marketDataStatus) {
        pendingLiveWatchlistHealthStatus = null;
      }
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[ManualWatchlistRuntime] Failed to publish live watchlist health: ${message}`);
    });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function discordCleanupRequest<T>(
  path: string,
  botToken: string,
  init: RequestInit = {},
): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${DISCORD_API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bot ${botToken}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });

    if (response.ok) {
      const text = await response.text();
      return text.trim() ? (JSON.parse(text) as T) : null;
    }

    if (response.status === 404 && init.method === "DELETE") {
      return null;
    }

    if (response.status === 429 || response.status >= 500) {
      const retryAfterSeconds = Number(response.headers.get("retry-after") ?? "");
      await delay(
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 0
          ? retryAfterSeconds * 1000
          : DISCORD_CLEANUP_RETRY_DELAY_MS,
      );
      continue;
    }

    const body = await response.text();
    throw new Error(
      `Discord cleanup request failed (${response.status}) for ${path}: ${body || response.statusText}`,
    );
  }

  throw new Error(`Discord cleanup request failed after retries for ${path}.`);
}

async function fetchWatchlistParentMessages(
  watchlistChannelId: string,
  botToken: string,
): Promise<DiscordMessage[]> {
  const messages: DiscordMessage[] = [];
  let before: string | null = null;

  for (let page = 0; page < DISCORD_CLEANUP_PARENT_MESSAGE_PAGE_LIMIT; page += 1) {
    const query = new URLSearchParams({ limit: String(DISCORD_CLEANUP_PAGE_LIMIT) });
    if (before) {
      query.set("before", before);
    }
    const batch = await discordCleanupRequest<DiscordMessage[]>(
      `/channels/${watchlistChannelId}/messages?${query.toString()}`,
      botToken,
    );
    if (!batch || batch.length === 0) {
      break;
    }

    messages.push(...batch);
    before = batch[batch.length - 1]?.id ?? null;
    if (batch.length < DISCORD_CLEANUP_PAGE_LIMIT || !before) {
      break;
    }
  }

  return messages;
}

async function fetchWatchlistThreads(
  watchlistChannelId: string,
  guildId: string | undefined,
  botToken: string,
): Promise<DiscordThreadChannel[]> {
  const threads: DiscordThreadChannel[] = [];

  if (guildId) {
    const active = await discordCleanupRequest<DiscordThreadListResponse>(
      `/guilds/${guildId}/threads/active`,
      botToken,
    );
    threads.push(...(active?.threads ?? []).filter((thread) => thread.parent_id === watchlistChannelId));
  }

  const archived = await discordCleanupRequest<DiscordThreadListResponse>(
    `/channels/${watchlistChannelId}/threads/archived/public?limit=${DISCORD_CLEANUP_PAGE_LIMIT}`,
    botToken,
  );
  threads.push(...(archived?.threads ?? []).filter((thread) => thread.parent_id === watchlistChannelId));

  const seen = new Set<string>();
  return threads.filter((thread) => {
    if (seen.has(thread.id)) {
      return false;
    }
    seen.add(thread.id);
    return true;
  });
}

async function clearDiscordWatchlistChannel(): Promise<DiscordChannelCleanupResult> {
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
  const watchlistChannelId = process.env.DISCORD_WATCHLIST_CHANNEL_ID?.trim();
  const guildId = process.env.DISCORD_GUILD_ID?.trim() || undefined;

  if (!botToken) {
    throw new Error("DISCORD_BOT_TOKEN is required to clear Discord posts.");
  }
  if (!watchlistChannelId) {
    throw new Error("DISCORD_WATCHLIST_CHANNEL_ID is required to clear Discord posts.");
  }

  const [threads, parentMessages] = await Promise.all([
    fetchWatchlistThreads(watchlistChannelId, guildId, botToken),
    fetchWatchlistParentMessages(watchlistChannelId, botToken),
  ]);

  const deletedThreads: Array<{ id: string; name: string }> = [];
  for (const thread of threads) {
    await discordCleanupRequest(`/channels/${thread.id}`, botToken, { method: "DELETE" });
    deletedThreads.push({ id: thread.id, name: thread.name ?? thread.id });
  }

  const deletedParentMessages: Array<{ id: string; label: string }> = [];
  let skippedParentMessageCount = 0;
  for (const message of parentMessages) {
    try {
      await discordCleanupRequest(
        `/channels/${watchlistChannelId}/messages/${message.id}`,
        botToken,
        { method: "DELETE" },
      );
      deletedParentMessages.push({
        id: message.id,
        label: message.thread?.name ?? message.content?.slice(0, 30) ?? "message",
      });
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      if (messageText.includes("(403)") || messageText.includes("(404)")) {
        skippedParentMessageCount += 1;
        continue;
      }
      throw error;
    }
  }

  return {
    threadDeleteCount: deletedThreads.length,
    parentMessageDeleteCount: deletedParentMessages.length,
    skippedParentMessageCount,
    deletedThreads,
    deletedParentMessages,
  };
}

async function main(): Promise<void> {
  const runtimeAccessToken = process.env[RUNTIME_ACCESS_TOKEN_ENV]?.trim() || null;
  if (isRailwayRuntime && !runtimeAccessToken) {
    throw new Error(`${RUNTIME_ACCESS_TOKEN_ENV} is required when running on Railway.`);
  }
  const ib = createIbkrClient();
  const durableDataDirectory = resolveManualWatchlistDurableDirectory();
  const legacyArtifactsDirectory = join(process.cwd(), "artifacts");
  const durableFiles = {
    providerConfig: resolveDurableManualWatchlistFile("manual-watchlist-provider-config.json"),
    aiReadSettings: resolveDurableManualWatchlistFile("traderslink-ai-read-settings.json"),
    autoSelectorConfig: resolveDurableManualWatchlistFile("auto-watchlist-selector-config.json"),
    watchlistState: resolveDurableManualWatchlistFile("manual-watchlist-state.json"),
    adaptiveState: resolveDurableManualWatchlistFile("adaptive-state.json"),
    aiReadCostLedger: resolveDurableManualWatchlistFile("traderslink-ai-read-cost-ledger.jsonl"),
    aiReadRunLedger: resolveDurableManualWatchlistFile("traderslink-ai-read-run-events.jsonl"),
  };
  for (const [fileName, durablePath] of Object.entries({
    "manual-watchlist-provider-config.json": durableFiles.providerConfig,
    "traderslink-ai-read-settings.json": durableFiles.aiReadSettings,
    "auto-watchlist-selector-config.json": durableFiles.autoSelectorConfig,
    "manual-watchlist-state.json": durableFiles.watchlistState,
    "adaptive-state.json": durableFiles.adaptiveState,
    "traderslink-ai-read-cost-ledger.jsonl": durableFiles.aiReadCostLedger,
    "traderslink-ai-read-run-events.jsonl": durableFiles.aiReadRunLedger,
  })) {
    migrateLegacyManualWatchlistFile(
      durablePath,
      join(legacyArtifactsDirectory, fileName),
    );
  }
  const manualWatchlistIbkrTimeoutMs = Number(
    process.env[MANUAL_WATCHLIST_IBKR_TIMEOUT_ENV] ?? DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
  );
  const manualWatchlistLevelSeedTimeoutMs = resolvePositiveIntegerEnv(
    process.env[MANUAL_WATCHLIST_LEVEL_SEED_TIMEOUT_ENV],
    DEFAULT_MANUAL_WATCHLIST_LEVEL_SEED_TIMEOUT_MS,
  );
  const manualWatchlistFastLevelClearCoalesceMs = resolvePositiveIntegerEnv(
    process.env[MANUAL_WATCHLIST_FAST_LEVEL_CLEAR_COALESCE_ENV],
    DEFAULT_MANUAL_WATCHLIST_FAST_LEVEL_CLEAR_COALESCE_MS,
  );
  const providerConfigPath = resolveProviderConfigPath();
  const persistedProviderConfig = loadRuntimeProviderConfig(providerConfigPath);
  let historicalProviderName = resolveHistoricalProviderName(
    persistedProviderConfig?.historicalProvider ??
      process.env[MANUAL_WATCHLIST_HISTORICAL_PROVIDER_ENV],
  );
  let liveProviderName = resolveLivePriceProviderName(
    persistedProviderConfig?.liveProvider ??
      process.env[MANUAL_WATCHLIST_LIVE_PRICE_PROVIDER_ENV],
  );
  let sameDayCandleProviderName = parseSameDayCandleProviderName(
    persistedProviderConfig?.sameDayCandleProvider ??
      process.env[MANUAL_WATCHLIST_SAME_DAY_CANDLE_PROVIDER_ENV],
  ) ?? "moomoo";
  let alpacaOvernightEnabled = persistedProviderConfig?.alpacaOvernightEnabled === true;
  const allowAlpacaOvernight = () => alpacaOvernightEnabled;
  const historicalLookbackBars = resolveManualWatchlistHistoricalLookbacks(historicalProviderName);
  const historicalProvider = createHistoricalCandleProvider({
    provider: historicalProviderName,
    ib,
    ibkrTimeoutMs: Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0
      ? manualWatchlistIbkrTimeoutMs
      : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
  });
  const liveProvider = createLivePriceProvider({
    provider: liveProviderName,
    alpacaOvernightEnabled: allowAlpacaOvernight,
    ib,
  });
  const rawCandleService = new CandleFetchService(historicalProvider);
  let dashboardEodhdHistoricalCandleService = (() => {
    try {
      return new CandleFetchService(createHistoricalCandleProvider({ provider: historicalProviderName === "alpaca" ? "alpaca" : "eodhd" }));
    } catch {
      return null;
    }
  })();
  const requestedCandleCacheMode = resolveValidationCandleCacheMode(
    process.env[MANUAL_WATCHLIST_CANDLE_CACHE_MODE_ENV],
  );
  const candleCacheDirectoryPath = process.env[MANUAL_WATCHLIST_CANDLE_CACHE_DIR_ENV]?.trim() ||
    join(process.cwd(), ".validation-cache", "candles");
  const startupCandleCacheEnabled =
    requestedCandleCacheMode !== "off" &&
    process.env[MANUAL_WATCHLIST_STARTUP_CANDLE_CACHE_ENV]?.trim() !== "0";
  const runtimeCandleCacheMode =
    startupCandleCacheEnabled && requestedCandleCacheMode === "read_write"
      ? "refresh"
      : requestedCandleCacheMode;
  const candleService =
    runtimeCandleCacheMode === "off"
      ? rawCandleService
      : new ValidationCachedCandleFetchService(rawCandleService, {
          cacheDirectoryPath: candleCacheDirectoryPath,
          mode: runtimeCandleCacheMode,
        });
  const startupCachedCandleFetchService = startupCandleCacheEnabled
    ? new ValidationCachedCandleFetchService(rawCandleService, {
        cacheDirectoryPath: candleCacheDirectoryPath,
        mode: "replay",
      })
    : null;
  const levelStore = new LevelStore();
  const monitoringEventDiagnosticsEnabled = isTruthyEnv(
    process.env[MONITORING_EVENT_DIAGNOSTICS_ENV],
  );
  const monitor = new WatchlistMonitor(
    levelStore,
    liveProvider,
    undefined,
    monitoringEventDiagnosticsEnabled
      ? {
          diagnosticListener: createMonitoringEventDiagnosticListener(),
        }
      : undefined,
  );
  const adaptiveStatePersistence = new AdaptiveStatePersistence({
    minMultiplier: DEFAULT_ADAPTIVE_SCORING_CONFIG.minMultiplier,
    maxMultiplier: DEFAULT_ADAPTIVE_SCORING_CONFIG.maxMultiplier,
    filePath: durableFiles.adaptiveState,
  });
  const initialAdaptiveState = adaptiveStatePersistence.load() ?? undefined;
  const adaptiveScoringEngine = new AdaptiveScoringEngine(
    DEFAULT_ADAPTIVE_SCORING_CONFIG,
    undefined,
    initialAdaptiveState,
  );
  const opportunityRuntimeController = new OpportunityRuntimeController({
    adaptiveScoringEngine,
    adaptiveStatePersistence,
  });
  const legacyOpenAiFeaturesEnabled = isTruthyEnv(
    process.env[LEGACY_OPENAI_FEATURES_ENV],
  );
  const aiCommentaryRequested = isTruthyEnv(process.env[AI_COMMENTARY_ENV]);
  const aiCommentaryEnabled = legacyOpenAiFeaturesEnabled && aiCommentaryRequested;
  const aiCommentaryModel = process.env[AI_MODEL_ENV]?.trim() || "gpt-5-mini";
  const aiCleanReadModel =
    process.env[AI_CLEAN_READ_MODEL_ENV]?.trim() || DEFAULT_AI_CLEAN_READ_MODEL;
  const postingProfile = resolveLiveThreadPostingProfile(process.env[WATCHLIST_POSTING_PROFILE_ENV]);
  const marketStructureStandalonePostMode = resolveMarketStructureStandalonePostMode(
    process.env[MARKET_STRUCTURE_STANDALONE_POSTS_ENV],
  );
  const pullbackReadEnabled = resolveLiveWatchlistPullbackReadEnabled();
  const sharedYahooCandleFetchService = new CoordinatedCandleFetchService(
    new CandleFetchService(new YahooHistoricalCandleProvider()),
  );
  const recentIntradayCandleFetchService = (
    pullbackReadEnabled || Boolean(process.env.OPENAI_API_KEY?.trim())
  )
    ? sharedYahooCandleFetchService
    : null;
  const tradersLinkAiReadMoomooCandleLoader = createPlatformMoomooAiReadCandleLoader();
  const sameDayCandleService = new SelectableSameDayCandleService(
    sameDayCandleProviderName,
    sharedYahooCandleFetchService,
    tradersLinkAiReadMoomooCandleLoader,
  );
  // EODHD is still the source of truth for daily/4h levels, but its 5m
  // endpoint can be empty during the live session. Keep deterministic level
  // detection supplied with a recent chart series in that case.
  const levelIntradayFallbackCandleFetchService = sameDayCandleService;
  const sessionDirectory = process.env[SESSION_DIRECTORY_ENV]?.trim() || null;
  const marketStructureLifecyclePath = sessionDirectory
    ? join(sessionDirectory, "market-structure-lifecycle.jsonl")
    : null;
  const watchlistLifecyclePath = sessionDirectory
    ? join(sessionDirectory, "watchlist-lifecycle-events.jsonl")
    : join("artifacts", "watchlist-lifecycle-events.jsonl");
  const marketStructureStoryMemoryPath = sessionDirectory
    ? join(sessionDirectory, "market-structure-story-memory.json")
    : null;
  const lifecycleFileListeners = [
    createManualWatchlistLifecycleFileListener(watchlistLifecyclePath, {
      include: (event) =>
        event.event === "activation_queued" ||
        event.event === "activation_started" ||
        event.event === "activation_completed" ||
        event.event === "activation_failed" ||
        event.event === "activation_marked_failed" ||
        event.event === "activation_retry_scheduled" ||
        event.event === "restore_started" ||
        event.event === "restore_completed" ||
        event.event === "restore_failed" ||
        event.event === "restore_skipped" ||
        event.event === "deactivated",
    }),
    ...(marketStructureLifecyclePath
      ? [
          createManualWatchlistLifecycleFileListener(marketStructureLifecyclePath, {
            include: isMarketStructureLifecycleEvent,
          }),
        ]
      : []),
  ];
  const lifecycleListener = createCompositeManualWatchlistLifecycleListener([
    createConsoleManualWatchlistLifecycleListener(),
    ...lifecycleFileListeners,
  ]);
  const openAiApiKeyPresent = Boolean(process.env.OPENAI_API_KEY?.trim());
  const aiCommentaryService = aiCommentaryEnabled
    ? createOpenAITraderCommentaryServiceFromEnv()
    : null;
  const aiCleanReadService = legacyOpenAiFeaturesEnabled
    ? createOpenAICleanReadServiceFromEnv()
    : null;
  let projectWatchlistPath = (patch: LiveWatchlistPublishedPatch) => patch;
  let authorizeWatchlistPublication: (patch: LiveWatchlistPublishedPatch) => boolean = () => false;
  const liveWatchlistPublisher = createLiveWatchlistPublisherFromEnv(process.env, {
    authorizePublication: (patch) => authorizeWatchlistPublication(patch),
    projectPotentialPath: patch => projectWatchlistPath(patch),
  });
  const dailyWatchlistRecapService = createDailyWatchlistRecapServiceFromEnv();
  const reviewedDailyWatchlistRecapPoster = createReviewedDailyWatchlistRecapPosterFromEnv(
    process.env,
    join(durableDataDirectory, "reviewed-watchlist-daily-recap-receipts.json"),
  );
  const aiPrompts = new WatchlistAiPrompts(join(durableDataDirectory, "watchlist-ai-prompts.json"), {
    simple: SIMPLE_ANALYSIS_PROMPT, current: buildTradersLinkAiReadDeveloperPrompt(),
  });
  const tradersLinkAiReadService = createTradersLinkAiReadServiceFromEnv(process.env, undefined, format => aiPrompts.selected(format));
  const tradersLinkAiReadSettingsPersistence = new TradersLinkAiReadSettingsPersistence({
    ...(process.env.TRADERSLINK_AI_READ_SETTINGS_FILE?.trim()
      ? { filePath: process.env.TRADERSLINK_AI_READ_SETTINGS_FILE.trim() }
      : { filePath: durableFiles.aiReadSettings }),
  });
  const persistedTradersLinkAiReadSettings = tradersLinkAiReadSettingsPersistence.load();
  let aiReadModelSettings = {
    model: persistedTradersLinkAiReadSettings?.model ??
      (isWatchlistModel(tradersLinkAiReadService?.getConfiguredModel())
        ? tradersLinkAiReadService!.getConfiguredModel() as import("../lib/ai/watchlist-model-options.js").WatchlistModel
        : "gpt-5.6-terra"),
    reasoningEffort:
      persistedTradersLinkAiReadSettings?.reasoningEffort ??
      tradersLinkAiReadService?.getReasoningEffort() ??
      "medium",
    fallbackModel: persistedTradersLinkAiReadSettings?.fallbackModel ?? null,
    fallbackReasoningEffort: persistedTradersLinkAiReadSettings?.fallbackReasoningEffort ?? "medium",
  } as const;
  let liveTraderReadCardVisible =
    persistedTradersLinkAiReadSettings?.liveTraderReadCardVisible ?? true;
  let aiReadExternalResearchEnabled =
    persistedTradersLinkAiReadSettings?.externalResearchEnabled ??
    tradersLinkAiReadService?.isExternalResearchEnabled() ??
    false;
  let aiReadDailyCostBudget = {
    enabled: persistedTradersLinkAiReadSettings?.dailyCostBudgetEnabled ?? false,
    dailyLimitUsd: persistedTradersLinkAiReadSettings?.dailyCostBudgetUsd ?? 1,
  };
  let aiReadBoundaryRefreshSettings = {
    enabled: persistedTradersLinkAiReadSettings?.automaticBoundaryRefreshesEnabled ?? true,
    maxPerTickerPerNewYorkDate:
      persistedTradersLinkAiReadSettings?.automaticBoundaryRefreshesPerTicker ?? 2,
  };
  let aiReadGenerationSettings = {
    enabled: persistedTradersLinkAiReadSettings?.generationEnabled ?? true,
    automaticUpdatesEnabled: persistedTradersLinkAiReadSettings?.automaticUpdatesEnabled ?? false,
    premarketEnabled:
      persistedTradersLinkAiReadSettings?.premarketGenerationEnabled ?? true,
    regularEnabled:
      persistedTradersLinkAiReadSettings?.regularGenerationEnabled ?? true,
    postmarketEnabled:
      persistedTradersLinkAiReadSettings?.postmarketGenerationEnabled ?? true,
    topRegularActivationEnabled:
      persistedTradersLinkAiReadSettings?.topRegularActivationGenerationEnabled ?? true,
  };
  const aiReadExperimentResults: unknown[] = [];
  tradersLinkAiReadService?.setExternalResearchEnabled(aiReadExternalResearchEnabled);
  tradersLinkAiReadService?.setRuntimeConfiguration(aiReadModelSettings);
  if (!persistedTradersLinkAiReadSettings) {
    tradersLinkAiReadSettingsPersistence.save({
      model: aiReadModelSettings.model,
      reasoningEffort: aiReadModelSettings.reasoningEffort,
      externalResearchEnabled: aiReadExternalResearchEnabled,
      generationEnabled: aiReadGenerationSettings.enabled,
      premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
      regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
      postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
      topRegularActivationGenerationEnabled:
        aiReadGenerationSettings.topRegularActivationEnabled,
      liveTraderReadCardVisible: true,
      potentialGainCardVisible: true,
      watchlistLifecycleLabelsVisible: false,
      reversalWatchlistVisible: true,
      topRegularWatchlistVisible: true,
      dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
      dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
      automaticBoundaryRefreshesEnabled: aiReadBoundaryRefreshSettings.enabled,
      automaticBoundaryRefreshesPerTicker: aiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate,
    });
  }
  const tradersLinkAiReadCostLedger = new TradersLinkAiReadCostLedger({
    ...(process.env.TRADERSLINK_AI_READ_COST_LEDGER_FILE?.trim()
      ? { filePath: process.env.TRADERSLINK_AI_READ_COST_LEDGER_FILE.trim() }
      : { filePath: durableFiles.aiReadCostLedger }),
  });
  const tradersLinkAiReadRunLedger = new TradersLinkAiReadRunLedger({
    filePath: durableFiles.aiReadRunLedger,
  });
  const finnhubClient = createFinnhubClientFromEnv();
  const yahooClient = createYahooClientFromEnv();
  const stockContextProvider =
    finnhubClient || yahooClient
      ? new CombinedStockContextProvider({
          finnhubClient,
          yahooClient,
        })
      : null;
  const reviewStore = new TradersLinkAiReadReviewStore(join(durableDataDirectory, "ai-read-owner-reviews"));
  const manager = new ManualWatchlistRuntimeManager({
    correctionHistory: rawCandleService,
    overnightLivePricesEnabled: () => liveProviderName === "alpaca" && allowAlpacaOvernight(),
    realtimeTickerPrices: () => liveProviderName === "alpaca",
    tradersLinkAiReadReviewStore: reviewStore,
    initialReviewBeforePublishingEnabled: persistedTradersLinkAiReadSettings?.reviewBeforePublishingEnabled ?? true,
    initialAutoPublishBoundaryRefreshes: persistedTradersLinkAiReadSettings?.autoPublishBoundaryRefreshes ?? false,
    initialNotifyAutomaticAnalysisUpdates: persistedTradersLinkAiReadSettings?.notifyAutomaticAnalysisUpdates ?? true,
    initialFailureRecoveryVisible: persistedTradersLinkAiReadSettings?.failureRecoveryVisible ?? false,
    initialOwnerReviewNotificationsEnabled: persistedTradersLinkAiReadSettings?.ownerReviewNotificationsEnabled ?? true,
    initialOwnerReviewDiscordEnabled: persistedTradersLinkAiReadSettings?.ownerReviewDiscordEnabled ?? true,
    initialAnalysisFormat: persistedTradersLinkAiReadSettings?.analysisFormat ?? "current",
    candleFetchService: candleService,
    startupCachedCandleFetchService,
    levelStore,
    monitor,
    discordAlertRouter: createDiscordAlertRouter({
      isLiveTraderReadCardVisible: () => liveTraderReadCardVisible,
    }),
    opportunityRuntimeController,
    historicalLookbackBars,
    aiCommentaryService,
    stockContextProvider,
    watchlistStatePersistence: new WatchlistStatePersistence({
      filePath: durableFiles.watchlistState,
    }),
    lifecycleListener,
    optionalPostSettleDelayMs: 250,
    postingProfile,
    levelSeedTimeoutMs: manualWatchlistLevelSeedTimeoutMs,
    fastLevelClearCoalesceMs: manualWatchlistFastLevelClearCoalesceMs,
    marketStructureStoryMemoryPath,
    marketStructureStandalonePostMode,
    liveWatchlistPublisher,
    tradersLinkAiReadService,
    tradersLinkAiReadCostLedger,
    tradersLinkAiReadRunLedger,
    initialTradersLinkAiReadDailyCostBudget: aiReadDailyCostBudget,
    initialTradersLinkAiReadGenerationSettings: aiReadGenerationSettings,
    initialTradersLinkAiReadBoundaryRefreshSettings: aiReadBoundaryRefreshSettings,
    tradersLinkAiReadStartupRefreshEnabled: isTruthyEnv(
      process.env.TRADERSLINK_AI_READ_STARTUP_REFRESH_ENABLED,
    ),
    initialLiveTraderReadCardVisible: liveTraderReadCardVisible,
    liveTraderReadCardVisibilityListener: (visible) => {
      liveTraderReadCardVisible = visible;
    },
    initialPotentialGainCardVisible:
      persistedTradersLinkAiReadSettings?.potentialGainCardVisible,
    initialWatchlistLifecycleLabelsVisible:
      persistedTradersLinkAiReadSettings?.watchlistLifecycleLabelsVisible,
    initialReversalWatchlistVisible:
      persistedTradersLinkAiReadSettings?.reversalWatchlistVisible,
    initialTopRegularWatchlistVisible:
      persistedTradersLinkAiReadSettings?.topRegularWatchlistVisible,
    pullbackReadEnabled,
    recentIntradayCandleFetchService,
    tradersLinkAiReadMoomooCandleLoader,
    levelIntradayFallbackCandleFetchService,
    indicatorCandleLoader: createPlatformWatchlistIndicatorLoader(),
    tradersLinkAiReadHistoricalCandleLoader: createWatchlistAiHistoricalLoader(() => historicalProviderName),
    opportunityDiagnosticsEnabled: monitoringEventDiagnosticsEnabled,
    autoCleanReadGenerator: aiCleanReadService
      ? async (input) => {
          const result = await aiCleanReadService.generateCleanRead(input);
          return appendAiCleanReadRecord(sessionDirectory, input, result);
        }
      : null,
  });
  projectWatchlistPath = patch => manager.projectCurrentPotentialPath(patch);
  authorizeWatchlistPublication = (patch) => manager.isWatchlistPublicationApproved(patch);
  const stockLevelsGenerator = createStockLevelsGenerator({
    generateExistingWatchlistLevels: (request) => {
      if (!dashboardEodhdHistoricalCandleService) {
        throw new Error("Historical levels are unavailable.");
      }
      return generateWithCurrentAlpacaHistory({
        symbol: request.symbol,
        history: dashboardEodhdHistoricalCandleService,
        generate: history => manager.generateLevelsWithWatchlistConfiguration({
          ...request,
          historicalFetchService: history,
        }),
      });
    },
  });
  const privateWatchlistGeneration = new PrivateWatchlistGenerationStore(
    join(durableDataDirectory, "member-private-watchlists"),
    createPrivateWatchlistGenerationAdapter({
      generateLevels: (request) => {
        if (!dashboardEodhdHistoricalCandleService) throw new Error("Historical levels unavailable.");
        return generateWithCurrentAlpacaHistory({
          symbol: request.symbol, history: dashboardEodhdHistoricalCandleService,
          generate: history => manager.generateLevelsWithWatchlistConfiguration({ ...request, historicalFetchService: history }),
        });
      },
      candles: sameDayCandleService,
      settings: tradersLinkAiReadService,
    }),
  );
  const dayTradeAdapter = new DayTradeAdapterService(
    sameDayCandleService,
    (symbol) => manager.getDayTradeAdapterMarketContext(symbol),
  );
  let dayTradeAdapterRefreshTimer: NodeJS.Timeout | null = null;
  const refreshActiveDayTradeAdapters = async (): Promise<void> => {
    if (!dayTradeAdapter.getStatus().enabled) return;
    await Promise.allSettled(
      manager.getActiveEntries().map((entry) => dayTradeAdapter.refresh(entry.symbol)),
    );
  };
  const setDayTradeAdapterEnabled = (enabled: boolean): void => {
    dayTradeAdapter.setEnabled(enabled);
    if (dayTradeAdapterRefreshTimer) {
      clearInterval(dayTradeAdapterRefreshTimer);
      dayTradeAdapterRefreshTimer = null;
    }
    if (enabled) {
      void refreshActiveDayTradeAdapters();
      dayTradeAdapterRefreshTimer = setInterval(() => {
        void refreshActiveDayTradeAdapters();
      }, 60_000);
      dayTradeAdapterRefreshTimer.unref();
    }
  };
  let startupState: "booting" | "ready" | "error" = "booting";
  let startupError: string | null = null;
  const autoWatchlistSelector = new AutoWatchlistSelector({
    configPath: durableFiles.autoSelectorConfig,
    yahooClient,
    finnhubClient,
    getActiveSymbols: () => manager.getActiveEntries().map((entry) => entry.symbol),
    getActiveEntries: () => manager.getActiveEntries().map((entry) => ({
      symbol: entry.symbol,
      tags: entry.tags,
      note: entry.note,
      activatedAt: entry.activatedAt,
    })),
    isRuntimeReady: () => startupState === "ready" && manager.getRuntimeHealth().isStarted,
    activateSymbol: (input) => manager.queueActivation(input),
    deactivateSymbol: (symbol) => manager.deactivateSymbol(symbol, { source: "auto" }),
    setSymbolFollowup: (symbol, followup, options) =>
      manager.setAutoWatchlistFollowup(symbol, followup, options),
    onPremarketVolumeSnapshot: (snapshots) => manager.ingestPremarketVolumeSnapshots(snapshots),
  });
  const liveWatchlistHealthPublisher = liveWatchlistPublisher;
  const liveWatchlistHealthTimer = setInterval(() => {
    publishLiveWatchlistHealth({
      publisher: liveWatchlistHealthPublisher,
      manager,
      startupState,
      liveProviderName,
      ibkrConnected: isIbkrConnected(ib),
      ibkrReconnecting: isIbkrReconnecting(ib),
    });
  }, LIVE_WATCHLIST_HEALTH_PUBLISH_INTERVAL_MS);

  const bootRuntime = async (): Promise<void> => {
    try {
      const needsIbkrConnection = historicalProviderName === "ibkr" || liveProviderName === "ibkr";
      if (needsIbkrConnection) {
        await waitForIbkrConnection(ib);
      }
      startupState = "ready";
      startupError = null;
      console.log(
        `[ManualWatchlistRuntime] Candle provider path: ${candleService.getProviderName()}`,
      );
      console.log(
        `[ManualWatchlistRuntime] Live price provider path: ${liveProviderName}`,
      );
      if (requestedCandleCacheMode !== "off") {
        console.log(
          `[ManualWatchlistRuntime] Candle cache: requested=${requestedCandleCacheMode}, runtime=${runtimeCandleCacheMode}, startup=${startupCandleCacheEnabled ? "enabled" : "disabled"}, path=${candleCacheDirectoryPath}.`,
        );
      }
      console.log(
        `[ManualWatchlistRuntime] IBKR historical timeout: ${Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0 ? manualWatchlistIbkrTimeoutMs : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS}ms.`,
      );
      console.log(
        `[ManualWatchlistRuntime] Level seed timeout: ${manualWatchlistLevelSeedTimeoutMs}ms.`,
      );
      console.log(
        `[ManualWatchlistRuntime] Fast level-clear coalesce window: ${manualWatchlistFastLevelClearCoalesceMs}ms.`,
      );
      console.log(
        `[ManualWatchlistRuntime] Historical lookbacks: daily=${historicalLookbackBars.daily}, 4h=${historicalLookbackBars["4h"]}, 5m=${historicalLookbackBars["5m"]}.`,
      );
      console.log(`[ManualWatchlistRuntime] Posting profile: ${postingProfile}.`);
      console.log(
        `[ManualWatchlistRuntime] Market structure standalone posts: ${marketStructureStandalonePostMode}.`,
      );
      if (marketStructureLifecyclePath) {
        console.log(
          `[ManualWatchlistRuntime] Market structure lifecycle log: ${marketStructureLifecyclePath}.`,
        );
      }
      if (monitoringEventDiagnosticsEnabled) {
        console.log(
          `[ManualWatchlistRuntime] Monitoring event diagnostics enabled via ${MONITORING_EVENT_DIAGNOSTICS_ENV}.`,
        );
      }
      if (aiCommentaryEnabled) {
        console.log(
          `[ManualWatchlistRuntime] AI commentary ${aiCommentaryService ? "enabled" : "requested but OPENAI_API_KEY is missing"}.`,
        );
      } else if (aiCommentaryRequested) {
        console.log(
          `[ManualWatchlistRuntime] Legacy Discord AI commentary disabled; ${LEGACY_OPENAI_FEATURES_ENV}=1 is required to re-enable it.`,
        );
      }
      console.log(
        `[ManualWatchlistRuntime] Finnhub stock context ${finnhubClient ? "enabled" : "disabled (FINNHUB_API_KEY missing)"}.`,
      );
      console.log(
        `[ManualWatchlistRuntime] Yahoo stock context ${yahooClient ? "enabled" : "disabled (YAHOO_STOCK_CONTEXT_ENABLED=false)"}.`,
      );
      await manager.start();
      autoWatchlistSelector.start();
      void (async () => {
        const deadline = Date.now() + 120_000;
        while (Date.now() < deadline) {
          const health = manager.getRuntimeHealth();
          const restoreCount =
            health.lifecycleCounts.restoring + health.lifecycleCounts.activating;
          if (health.pendingActivationCount === 0 && restoreCount === 0) break;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        for (const entry of autoWatchlistSelector.getFollowupPublicationStates()) {
          await manager.setAutoWatchlistFollowup(entry.symbol, true, {
            reversalWatchEligible: entry.reversalWatchEligible,
            reversalWatchAttemptReady: entry.reversalWatchAttemptReady,
          });
        }
      })().catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          `[ManualWatchlistRuntime] Failed to restore follow-up publishing state: ${message}`,
        );
      });
      dailyWatchlistRecapService?.start();
      publishLiveWatchlistHealth({
        publisher: liveWatchlistHealthPublisher,
        manager,
        startupState,
        liveProviderName,
        ibkrConnected: isIbkrConnected(ib),
        ibkrReconnecting: isIbkrReconnecting(ib),
      });
      console.log("[ManualWatchlistRuntime] Runtime startup complete.");
    } catch (error) {
      startupState = "error";
      startupError = error instanceof Error ? error.message : String(error);
      publishLiveWatchlistHealth({
        publisher: liveWatchlistHealthPublisher,
        manager,
        startupState,
        liveProviderName,
        ibkrConnected: isIbkrConnected(ib),
        ibkrReconnecting: isIbkrReconnecting(ib),
      });
      console.error(`[ManualWatchlistRuntime] Startup failed: ${startupError}`);
    }
  };

  const profileGate = new WatchlistMarketDataProfileGate();
  const readMarketDataProfile = () => {
    const roles = { historicalProvider: historicalProviderName, liveProvider: liveProviderName,
      sameDayCandleProvider: sameDayCandleProviderName };
    const saved = loadRuntimeProviderConfig(providerConfigPath);
    return { profile: identifyWatchlistMarketDataProfile(roles), roles,
      revision: saved?.lastUpdated ?? 0,
      persisted: !saved || watchlistProviderRolesMatch(roles, saved),
      changing: profileGate.busy };
  };
  const analysisArchives = new TradersLinkAiReadAuditStore({ directory: join(durableDataDirectory, "ai-read-diagnostics") });
  const analysisExportSecrets = [process.env.OPENAI_API_KEY, runtimeAccessToken, process.env.DISCORD_BOT_TOKEN,
    process.env.TRADERSLINK_WATCHLIST_PUBLISHER_TOKEN].filter((value): value is string => Boolean(value));
  const removedSymbols = () => new Set([
    ...manager.getEntries().filter(entry => !manager.isAnalysisStorageProtected(entry.symbol)).map(entry => entry.symbol),
    ...reviewStore.storedSymbols().filter(symbol => !manager.isAnalysisStorageProtected(symbol)),
  ]);
  const measureStorage = async () => {
    const logPaths = [...new Set([durableFiles.aiReadRunLedger, watchlistLifecyclePath, marketStructureLifecyclePath]
      .filter((path): path is string => Boolean(path)))];
    const [diagnostics, candleCacheBytes, logSizes] = await Promise.all([
      analysisArchives.measureCapturedPackets(),
      watchlistCandleCacheBytes(candleCacheDirectoryPath),
      Promise.all(logPaths.map(watchlistStorageFileBytes)),
    ]);
    return { diagnostics, candleCacheBytes, logBytes: logSizes.reduce((sum, bytes) => sum + bytes, 0),
      removedTickerCandleCaches: listRemovedTickerCandleCaches(candleCacheDirectoryPath, removedSymbols()),
      candleCacheReplay: runtimeCandleCacheMode === "replay" };
  };
  let storageMeasurement: ReturnType<typeof measureStorage> | undefined;
  const memberAnalyses = new MemberAnalysisExecutor((symbol, activation, id, prior) => manager.generateMemberAnalysis(symbol, activation, id, prior));
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", `http://${LOCAL_BIND_HOST}`);

    if (request.method === "GET" && url.pathname === "/api/runtime/healthz") {
      sendJson(response, startupState === "ready" ? 200 : 503, {
        status: startupState,
        shadowMode: process.env.MANUAL_WATCHLIST_SHADOW_MODE?.trim() === "1",
      });
      return;
    }

    if (isRailwayRuntime && !requestHasRuntimeAccess(request, runtimeAccessToken!)) {
      sendJson(response, 401, { error: "Runtime access token required." });
      return;
    }

    if (url.pathname === "/api/runtime/ai-prompts") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Unauthorized." }); return;
      }
      if (request.method !== "GET" && request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed." }); return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      try {
        sendJson(response, 200, request.method === "GET" ? aiPrompts.snapshot() :
          aiPrompts.update(await readJsonBody(request, 512 * 1024) as Record<string, unknown>));
      } catch { sendJson(response, 409, { error: "Could not save or load AI prompts. Refresh and try again." }); }
      return;
    }

    if (url.pathname === "/api/runtime/member-analysis") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Unauthorized." });
        return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      const id = url.searchParams.get("id") ?? "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        sendJson(response, 400, { error: "Invalid request." });
        return;
      }
      if (request.method === "GET") {
        sendJson(response, 200, memberAnalyses.lookup(id));
        return;
      }
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      try {
        const b = (await readJsonBody(request, 2 * 1024 * 1024)) as Record<string, unknown>;
        if (
          typeof b.symbol !== "string" ||
          !/^[A-Z][A-Z0-9.-]{0,14}$/.test(b.symbol) ||
          b.activation !== "company" ||
          typeof b.boot !== "string" ||
          typeof b.dispatchedAt !== "number"
        )
          throw new Error();
        let prior: string | undefined;
        let priorGeneration: string | undefined;
        if (b.previousPacket !== undefined) {
          const packet = b.previousPacket as Record<string, unknown> | null;
          if (!packet || packet.symbol !== b.symbol || typeof packet.generationId !== "string" ||
              packet.generationId === id || !/^[0-9a-f-]{36}$/i.test(packet.generationId) ||
              typeof packet.data !== "string" || Buffer.byteLength(packet.data) > 512 * 1024) throw Error();
          const data = JSON.parse(packet.data);
          if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
          prior = packet.data;
          priorGeneration = packet.generationId;
        }
        sendJson(response, 200, memberAnalyses.start(id, b.symbol, b.activation, b.boot, b.dispatchedAt, prior, priorGeneration));
      } catch {
        sendJson(response, 409, { error: "Member analysis request unavailable." });
      }
      return;
    }

    if (url.pathname === "/api/runtime/removed-analyses") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Unauthorized." });
        return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      if (startupState !== "ready") {
        sendJson(response, 503, { error: "Watchlist storage is still starting." });
        return;
      }
      const isProtected = (symbol: string) => manager.isAnalysisStorageProtected(symbol);
      const validSymbol = (symbol: unknown): symbol is string =>
        typeof symbol === "string" && /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol);
      try {
        if (request.method === "GET") {
          const symbol = url.searchParams.get("download");
          if (symbol !== null) {
            if (!validSymbol(symbol) || isProtected(symbol)) {
              sendJson(response, 409, { error: "This ticker is on the Watchlist or unavailable." });
              return;
            }
            const cycles = reviewStore.exportStoredAnalyses(symbol);
            if (!cycles.length) sendJson(response, 404, { error: "No saved analyses." });
            else sendJson(response, 200, JSON.parse(serializeAnalysisExport(matchStoredAnalysisCaptures(symbol, cycles, analysisArchives), analysisExportSecrets)));
          } else {
            const offset = Number(url.searchParams.get("offset") ?? 0);
            if (!Number.isSafeInteger(offset) || offset < 0) sendJson(response, 400, { error: "Invalid archive page." });
            else sendJson(response, 200, reviewStore.listStoredAnalyses(isProtected, offset));
          }
        } else if (request.method === "POST") {
          const body = await readJsonBody(request, 2048);
          if (!validSymbol(body.symbol) || typeof body.revision !== "string" ||
              (body.kind !== undefined && body.kind !== "candles")) {
            sendJson(response, 400, { error: "Invalid storage deletion request." });
            return;
          }
          const ownedRemoved = removedSymbols();
          const removed = body.kind === "candles"
            ? runtimeCandleCacheMode !== "replay" && clearRemovedTickerCandleCache(candleCacheDirectoryPath, body.symbol,
              body.revision, symbol => ownedRemoved.has(symbol) && !isProtected(symbol))
            : reviewStore.deleteStoredAnalyses(body.symbol, body.revision, isProtected);
          sendJson(response, removed ? 200 : 409, removed ? { ok: true } : {
            error: "Ticker is active, work is still pending, or the archive changed.",
          });
        } else sendJson(response, 405, { error: "Method not allowed." });
      } catch {
        sendJson(response, 503, { error: "Saved analysis storage is temporarily unavailable." });
      }
      return;
    }

    if (url.pathname === "/api/runtime/analysis-archives") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Unauthorized." });
        return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      if (startupState !== "ready") {
        sendJson(response, 503, { error: "Watchlist storage is still starting." });
        return;
      }
      try {
        if (request.method === "GET") {
          if (url.searchParams.get("breakdown") === "1") {
            storageMeasurement ??= measureStorage().finally(() => { storageMeasurement = undefined; });
            sendJson(response, 200, await storageMeasurement);
            return;
          }
          const id = url.searchParams.get("download");
          if (id !== null) {
            const record = analysisArchives.readArchive(id);
            if (!record) sendJson(response, 404, { error: "Archive unavailable." });
            else sendJson(response, 200, JSON.parse(serializeAnalysisExport(record, analysisExportSecrets)));
          } else {
            const offset = Number(url.searchParams.get("offset") ?? 0);
            if (!Number.isSafeInteger(offset) || offset < 0) {
              sendJson(response, 400, { error: "Invalid archive page." });
            } else {
              const retainedFiles = [
                ["Watchlist state", durableFiles.watchlistState],
                ["Analysis spend ledger", process.env.TRADERSLINK_AI_READ_COST_LEDGER_FILE?.trim() || durableFiles.aiReadCostLedger],
                ["Analysis run history", durableFiles.aiReadRunLedger],
                ["Watchlist lifecycle log", watchlistLifecyclePath],
                ["Market data settings", durableFiles.providerConfig],
                ["Analysis settings", durableFiles.aiReadSettings],
              ] as const;
              const retained = retainedFiles.flatMap(([label, path]) => {
                try {
                  const file = lstatSync(path);
                  return file.isFile() && !file.isSymbolicLink() ? [{ label, bytes: file.size }] : [];
                } catch { return []; }
              });
              const knownRemoved = removedSymbols();
              sendJson(response, 200, { ...analysisArchives.listArchives(offset, Date.now(),
                symbol => manager.isAnalysisStorageProtected(symbol) || !knownRemoved.has(symbol)), retained });
            }
          }
        } else if (request.method === "POST") {
          const body = await readJsonBody(request, 2048);
          const knownRemoved = removedSymbols();
          const removed = typeof body.id === "string" && typeof body.modified === "number" &&
            analysisArchives.deleteArchive(body.id, body.modified, Date.now(), symbol =>
              manager.isAnalysisStorageProtected(symbol) || !knownRemoved.has(symbol));
          sendJson(response, removed ? 200 : 409, removed ? { ok: true } : { error: "Archive changed or is unavailable." });
        } else sendJson(response, 405, { error: "Method not allowed." });
      } catch {
        sendJson(response, 503, { error: "Analysis archives are temporarily unavailable." });
      }
      return;
    }

    if (url.pathname === "/api/runtime/alpaca-overnight") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." });
        return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      if (request.method === "GET") {
        sendJson(response, 200, { enabled: alpacaOvernightEnabled });
        return;
      }
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      try {
        const result = await profileGate.change(async () => {
          const body = await readJsonBody(request);
          if (typeof body.enabled !== "boolean") {
            throw new WatchlistProfileChangeError(400, "Expected a boolean overnight setting.");
          }
          saveRuntimeProviderConfig(providerConfigPath, {
            historicalProvider: historicalProviderName,
            liveProvider: liveProviderName,
            sameDayCandleProvider: sameDayCandleProviderName,
            alpacaOvernightEnabled: body.enabled,
          });
          alpacaOvernightEnabled = body.enabled;
          return { enabled: alpacaOvernightEnabled };
        });
        sendJson(response, 200, result);
      } catch (error) {
        sendJson(response, error instanceof WatchlistProfileChangeError ? error.status : 500, {
          error: "Could not save Alpaca overnight data.",
        });
      }
      return;
    }

    if (url.pathname === "/api/runtime/market-data-profile") {
      // This control is private even for a non-Railway runtime.
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." }); return;
      }
      response.setHeader("Cache-Control", "private, no-store");
      if (request.method === "GET") { sendJson(response, 200, readMarketDataProfile()); return; }
      if (request.method !== "POST") { sendJson(response, 405, { error: "Method not allowed." }); return; }
      try {
        const result = await profileGate.change(async () => {
          const body = await readJsonBody(request);
          if (body.profile !== "alpaca" && body.profile !== "previous") throw new WatchlistProfileChangeError(400, "Invalid Watchlist provider profile.");
          const before = readMarketDataProfile();
          if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision !== before.revision) {
            throw new WatchlistProfileChangeError(409, "Watchlist provider selection changed. Reload its current status.");
          }
          if (startupState !== "ready" || manager.hasActiveMarketDataPreparation()) {
            throw new WatchlistProfileChangeError(409, "Watchlist market data preparation is running. Try the provider change after it completes.");
          }
          if (before.profile === body.profile) {
            if (!before.persisted) saveRuntimeProviderConfig(providerConfigPath, before.roles);
            return { ...readMarketDataProfile(), changing: false };
          }
          const next = WATCHLIST_MARKET_DATA_PROFILES[body.profile];
          // Constructors validate required configuration before changing any role.
          const nextHistorical = createHistoricalCandleProvider({ provider: next.historicalProvider, ib });
          const nextLive = createLivePriceProvider({ provider: next.liveProvider, ib, alpacaOvernightEnabled: allowAlpacaOvernight });
          const oldHistorical = rawCandleService.getProvider();
          const oldDashboard = dashboardEodhdHistoricalCandleService;
          const oldLookbacks = manager.getHistoricalLookbackBars();
          const nextLookbacks = resolveManualWatchlistHistoricalLookbacks(next.historicalProvider);
          const applyRoles = (roles: typeof before.roles) => {
            historicalProviderName = roles.historicalProvider;
            liveProviderName = roles.liveProvider;
            sameDayCandleProviderName = roles.sameDayCandleProvider;
          };
          await manager.switchLivePriceProvider(nextLive, {
            commit: () => {
              saveRuntimeProviderConfig(providerConfigPath, next);
              rawCandleService.setProvider(nextHistorical);
              dashboardEodhdHistoricalCandleService = new CandleFetchService(nextHistorical);
              sameDayCandleService.setProvider(next.sameDayCandleProvider);
              manager.setHistoricalLookbackBars(nextLookbacks);
              applyRoles(next);
            },
            rollback: () => {
              rawCandleService.setProvider(oldHistorical);
              dashboardEodhdHistoricalCandleService = oldDashboard;
              sameDayCandleService.setProvider(before.roles.sameDayCandleProvider);
              manager.setHistoricalLookbackBars(oldLookbacks);
              applyRoles(before.roles);
              saveRuntimeProviderConfig(providerConfigPath, before.roles);
            },
          });
          publishLiveWatchlistHealth({ publisher: liveWatchlistHealthPublisher, manager, startupState,
            liveProviderName, ibkrConnected: isIbkrConnected(ib), ibkrReconnecting: isIbkrReconnecting(ib) });
          return { ...readMarketDataProfile(), changing: false };
        });
        sendJson(response, 200, result);
      } catch (error) {
        const status = error instanceof WatchlistProfileChangeError ? error.status
          : error instanceof RequestBodyParseError ? error.statusCode : 503;
        // Do not return provider exception strings, which may contain connection URLs.
        sendJson(response, status, { error: error instanceof WatchlistProfileChangeError ? error.message
          : "Watchlist provider change did not complete. Read its current status before retrying." });
      }
      return;
    }

    if (ANALYSIS_REVIEW_PATHS.has(url.pathname)) {
      // Reviews and private originals require the authenticated owner proxy,
      // including when this runtime is started outside Railway.
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." });
        return;
      }
      response.setHeader("Cache-Control", "private, no-store, max-age=0");
      const actorHeader = request.headers["x-traderslink-review-actor"];
      try {
        const result = await dispatchAnalysisReviewRequest({
          method: request.method ?? "", pathname: url.pathname, searchParams: url.searchParams,
          body: request.method === "POST" ? await readJsonBody(request, url.pathname.endsWith("/discord-text") ? 1_450_000 : undefined) : undefined,
          actor: typeof actorHeader === "string" ? actorHeader : undefined,
        }, manager, {
          get: () => manager.getTradersLinkAiReadReviewControls(),
          exportAudit: (symbol, generationId, cycleId) => {
            const review = cycleId ? manager.getHistoricalTradersLinkAiReadReview(symbol, cycleId) : manager.getTradersLinkAiReadReview(symbol);
            if (!review) throw new Error("Review history unavailable.");
            return exportAnalysisReview({ review, generationId,
              diagnostics: analysisArchives, secrets: analysisExportSecrets,
            });
          },
          save: async (settings) => {
            const saved = tradersLinkAiReadSettingsPersistence.load();
            if (!saved) throw new Error("Review settings storage is unavailable.");
            // Persist first and keep every model/session/budget/visibility field.
            tradersLinkAiReadSettingsPersistence.save({ ...saved, ...settings });
            aiReadGenerationSettings = manager.setTradersLinkAiReadGenerationSettings({ ...aiReadGenerationSettings, automaticUpdatesEnabled: settings.automaticUpdatesEnabled });
            manager.setTradersLinkAiReadReviewBeforePublishing(settings.reviewBeforePublishingEnabled);
            manager.setAutomaticAnalysisPublicationControls(settings);
            if (settings.failureRecoveryVisible !== undefined) await manager.setFailureRecoveryVisible(settings.failureRecoveryVisible);
            if (settings.analysisFormat) manager.setTradersLinkAiReadAnalysisFormat(settings.analysisFormat);
            return manager.getTradersLinkAiReadReviewControls();
          },
        });
        sendJson(response, result.status, result.body);
      } catch {
        sendJson(response, 400, { error: "Invalid review request body." });
      }
      return;
    }

    if (request.method === "POST" && ["/api/runtime/private-watchlist/quote", "/api/runtime/private-watchlist/generate", "/api/runtime/private-watchlist/receipt"].includes(url.pathname)) {
      response.setHeader("Cache-Control", "private, no-store");
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." });
        return;
      }
      try {
        const body = await readJsonBody(request);
        const result = url.pathname.endsWith("/quote") ? await privateWatchlistGeneration.quote(body)
          : url.pathname.endsWith("/generate") ? await privateWatchlistGeneration.generate(body)
          : await privateWatchlistGeneration.receipt(body);
        sendJson(response, 200, result);
      } catch {
        sendJson(response, 422, { error: "Private Watchlist request unavailable. No automatic retry is permitted." });
      }
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/runtime/stock-levels") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." });
        return;
      }
      try {
        const body = await readJsonBody(request) as { symbol?: unknown; profile?: unknown };
        const result = await stockLevelsGenerator.generate(body.symbol, body.profile);
        sendJson(response, result.map ? 200 : 422, result);
      } catch (error) {
        const message = error instanceof RequestBodyParseError ? "Invalid request body." : "Stock Levels is unavailable.";
        sendJson(response, 400, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/daily-recaps/post-reviewed") {
      if (!runtimeAccessToken || !requestHasRuntimeAccess(request, runtimeAccessToken)) {
        sendJson(response, 401, { error: "Runtime access token required." });
        return;
      }
      if (!reviewedDailyWatchlistRecapPoster) {
        sendJson(response, 503, { error: "Reviewed Daily Recaps posting is unavailable." });
        return;
      }
      try {
        const body = await readJsonBody(request, 1_450_000) as {
          bodyText?: unknown;
          attachments?: unknown;
          idempotencyKey?: unknown;
          deliveryResolution?: { outcome: "not_posted" | "posted"; messageId?: string; channelId?: string };
        };
        const receipt = await reviewedDailyWatchlistRecapPoster.post(
          body.bodyText,
          body.idempotencyKey,
          body.deliveryResolution,
          body.attachments,
        );
        sendJson(response, 200, { posted: true, receipt });
      } catch (error) {
        const invalidRequest = error instanceof RequestBodyParseError
          || (error instanceof Error && error.message.startsWith("Invalid reviewed recap"));
        sendJson(response, invalidRequest ? 400 : 502, {
          error: invalidRequest
            ? "Invalid reviewed Daily Recap request."
            : "Reviewed Daily Recap could not be posted.",
        });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/") {
      response.statusCode = 200;
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.end(MANUAL_WATCHLIST_PAGE);
      return;
    }

    if (request.method === "GET" && url.pathname === "/trade-plan-review") {
      response.statusCode = 200;
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(TRADE_PLAN_REVIEW_PAGE);
      return;
    }

    if (request.method === "GET" && url.pathname === "/ai-clean-read") {
      response.statusCode = 200;
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(AI_CLEAN_READ_PAGE);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/watchlist") {
      const selectorStatus = autoWatchlistSelector.getStatus();
      const activityBySymbol = new Map(
        selectorStatus.recentDecisions.map((decision) => [decision.symbol, {
          session: decision.session,
          volume: decision.sessionVolume,
          dataAvailable: decision.activityDataAvailable,
        }]),
      );
      const managedBySymbol = new Map(
        selectorStatus.managedEntries.map((entry) => [entry.symbol, entry]),
      );
      sendJson(response, 200, {
        upcomingTopWatchesGroup: upcomingTopWatchesGroup(),
        activeEntries: manager.getActiveEntries().map((entry) => ({
          analysisGeneration: manager.getAnalysisGeneration(entry.symbol),
          ...entry,
          selectorSessionActivity: activityBySymbol.get(entry.symbol) ?? null,
          // Manual and carried-over tickers do not have an Auto Selector
          // decision. Surface the already-cached live five-minute read for
          // those slots instead of calling missing session volume a provider
          // outage or inventing a total-session number.
          liveFiveMinuteVolume: manager.getLiveFiveMinuteVolumeConfirmation(entry.symbol),
          selectorManagedState: managedBySymbol.get(entry.symbol)?.state ?? null,
          selectorStatusReason: managedBySymbol.get(entry.symbol)?.statusReason ?? null,
          selectorCurrentSlotScore: managedBySymbol.get(entry.symbol)?.lastSlotSurvivalScore ?? null,
        })),
        startupState,
        startupError,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/runtime/status") {
      const compact = url.searchParams.get("compact") === "1";
      const runtimeHealth = manager.getRuntimeHealth();
      const aiReadCostSnapshot = compact ? null : manager.getTradersLinkAiReadCostSnapshot();
      sendJson(response, 200, {
        providerName: candleService.getProviderName(),
        diagnosticsEnabled: monitoringEventDiagnosticsEnabled,
        aiCommentaryEnabled: aiCommentaryService !== null,
        statusRefreshedAt: Date.now(),
        runningAnalysisCount: manager.getRunningAnalysisCount(),
        ...(!compact ? { analysisOperations: manager.getAnalysisOperationsSummary() } : {}),
        aiReadConfigured: manager.isTradersLinkAiReadConfigured(),
        aiReadExternalResearchEnabled,
        aiReadFallbackModel: aiReadModelSettings.fallbackModel,
        aiReadFallbackReasoningEffort: aiReadModelSettings.fallbackReasoningEffort,
        aiReadModel: tradersLinkAiReadService?.getConfiguredModel() ?? null,
        aiReadReasoningEffort: tradersLinkAiReadService?.getReasoningEffort() ?? null,
        aiReadDailyCostBudget: manager.getTradersLinkAiReadDailyCostBudget(),
        ...(aiReadCostSnapshot
          ? {
              aiReadDailyCostBudgetStatus: aiReadCostSnapshot.dailyCostBudgetStatus,
              aiReadCostSummary: aiReadCostSnapshot.summary,
            }
          : {}),
        runtimeConfig: {
          runtimeIdentity: MANUAL_WATCHLIST_RUNTIME_IDENTITY,
          bindHost: BIND_HOST,
          port: PORT,
          historicalProvider: candleService.getProviderName(),
          availableHistoricalProviders: RUNTIME_HISTORICAL_PROVIDER_OPTIONS,
          historicalProviderRuntimeMutable: true,
          sameDayCandleProvider: sameDayCandleProviderName,
          availableSameDayCandleProviders: SAME_DAY_CANDLE_PROVIDER_OPTIONS,
          sameDayCandleProviderRuntimeMutable: true,
          sameDayCandleProviderHealth: sameDayCandleService.getDiagnostics(),
          providerConfigPath,
          durableDataDirectory,
          aiReadRunLedgerPath: durableFiles.aiReadRunLedger,
          publicWatchlistUrl:
            process.env.TRADERSLINK_WATCHLIST_PUBLIC_URL?.trim() ||
            "https://traderslink.pro/watchlist",
          liveProvider: liveProviderName,
          availableLiveProviders: RUNTIME_LIVE_PROVIDER_OPTIONS,
          liveProviderRuntimeMutable: true,
          ibkrHistoricalTimeoutMs:
            Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0
              ? manualWatchlistIbkrTimeoutMs
              : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
          levelSeedTimeoutMs: manualWatchlistLevelSeedTimeoutMs,
          fastLevelClearCoalesceMs: manualWatchlistFastLevelClearCoalesceMs,
          candleCacheMode: requestedCandleCacheMode,
          runtimeCandleCacheMode,
          candleCacheDirectoryPath,
          startupCandleCacheEnabled,
          historicalLookbackBars: manager.getHistoricalLookbackBars(),
          postingProfile,
          marketStructureStandalonePostMode,
          marketStructureLifecyclePath,
          marketStructureStoryMemoryPath,
          monitoringDiagnosticsRequested: monitoringEventDiagnosticsEnabled,
          legacyOpenAiFeaturesEnabled,
          aiCommentaryRequested,
          aiCommentaryServiceAvailable: aiCommentaryService !== null,
          aiCommentaryModel,
          openAiApiKeyPresent,
          aiCommentaryRoute: legacyOpenAiFeaturesEnabled
            ? "symbol recaps and live alert AI reads"
            : "disabled legacy Discord route",
          aiCleanReadModel,
          aiCleanReadReasoningEffort: AI_CLEAN_READ_REASONING_EFFORT,
          aiCleanReadRoute: legacyOpenAiFeaturesEnabled
            ? "automatic initial watchlist activation and manual clean-read UI"
            : "disabled legacy local route",
        },
        activeSymbolCount: manager.getActiveEntries().length,
        ibkrConnected: isIbkrConnected(ib),
        ibkrReconnecting: isIbkrReconnecting(ib),
        marketDataStatus: resolveMarketDataStatus({
          liveProviderName,
          startupState,
          ibkrConnected: isIbkrConnected(ib),
          ibkrReconnecting: isIbkrReconnecting(ib),
          priceFeedStatus: runtimeHealth.providerHealth.priceFeedStatus,
        }),
        runtimeHealth,
        ...(!compact ? { autoWatchlistSelector: autoWatchlistSelector.getStatus() } : {}),
        sessionDirectory,
        startupState,
        startupError,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/runtime/day-trade-adapter") {
      const symbol = url.searchParams.get("symbol")?.trim().toUpperCase() || undefined;
      sendJson(response, 200, dayTradeAdapter.getStatus(symbol));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/day-trade-adapter") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") {
          sendJson(response, 400, { error: "Boolean enabled value is required." });
          return;
        }
        setDayTradeAdapterEnabled(body.enabled);
        sendJson(response, 200, dayTradeAdapter.getStatus());
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/day-trade-adapter/refresh") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
        if (!symbol) {
          sendJson(response, 400, { error: "symbol is required." });
          return;
        }
        const result = await dayTradeAdapter.refresh(symbol, body.force === true);
        sendJson(response, 200, {
          ok: true,
          result,
          status: dayTradeAdapter.getStatus(symbol),
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/runtime/ai-read-audit") {
      const symbol = url.searchParams.get("symbol")?.trim().toUpperCase() || undefined;
      const requestedLimit = Number(url.searchParams.get("limit") ?? "100");
      const limit = Number.isFinite(requestedLimit) ? Math.min(500, Math.max(1, Math.floor(requestedLimit))) : 100;
      const includeFullHistory = symbol !== undefined && url.searchParams.get("history") === "all";
      sendJson(response, 200, manager.getTradersLinkAiReadAudit({
        symbol,
        limit,
        includeFullHistory,
      }));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-external-research") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") {
          sendJson(response, 400, { error: "Boolean enabled value is required." });
          return;
        }
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: body.enabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        aiReadExternalResearchEnabled = body.enabled;
        tradersLinkAiReadService?.setExternalResearchEnabled(body.enabled);
        sendJson(response, 200, {
          ok: true,
          enabled: body.enabled,
          localResearchEnabled: true,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-model") {
      try {
        const body = await readJsonBody(request);
        const model =
          isWatchlistModel(body.model)
            ? body.model
            : null;
        const reasoningEffort =
          isWatchlistReasoningEffort(body.reasoningEffort)
            ? body.reasoningEffort
            : null;
        if (!model || !reasoningEffort) {
          sendJson(response, 400, {
            error: "Choose a supported model and reasoning effort.",
          });
          return;
        }
        const fallbackModel = body.fallbackModel === undefined ? aiReadModelSettings.fallbackModel : body.fallbackModel;
        const fallbackReasoningEffort = body.fallbackReasoningEffort === undefined ? aiReadModelSettings.fallbackReasoningEffort : body.fallbackReasoningEffort;
        if ((fallbackModel !== null && !isWatchlistModel(fallbackModel)) || !isWatchlistReasoningEffort(fallbackReasoningEffort)) {
          sendJson(response, 400, { error: "Choose Off or a supported fallback model and effort." });
          return;
        }
        const nextModelSettings = { model, reasoningEffort, fallbackModel, fallbackReasoningEffort };
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          ...nextModelSettings,
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        aiReadModelSettings = nextModelSettings;
        tradersLinkAiReadService?.setRuntimeConfiguration(aiReadModelSettings);
        sendJson(response, 200, { ok: true, ...aiReadModelSettings });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-cost-budget") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") {
          sendJson(response, 400, { error: "Boolean enabled value is required." });
          return;
        }
        const dailyLimitUsd = typeof body.dailyLimitUsd === "number" ? body.dailyLimitUsd : Number.NaN;
        aiReadDailyCostBudget = manager.setTradersLinkAiReadDailyCostBudget({
          enabled: body.enabled,
          dailyLimitUsd,
        });
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        sendJson(response, 200, {
          ok: true,
          budget: aiReadDailyCostBudget,
          status: manager.getTradersLinkAiReadDailyCostBudgetStatus(),
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 400, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-generation") {
      try {
        const body = await readJsonBody(request);
        if (
          typeof body.enabled !== "boolean" ||
          typeof body.premarketEnabled !== "boolean" ||
          typeof body.regularEnabled !== "boolean" ||
          typeof body.postmarketEnabled !== "boolean" ||
          typeof body.topRegularActivationEnabled !== "boolean"
          || body.automaticUpdatesEnabled !== undefined
        ) {
          sendJson(response, 400, {
            error:
              "Boolean enabled, premarketEnabled, regularEnabled, postmarketEnabled, and topRegularActivationEnabled values are required.",
          });
          return;
        }
        const nextGenerationSettings = {
          enabled: body.enabled,
          automaticUpdatesEnabled: aiReadGenerationSettings.automaticUpdatesEnabled,
          premarketEnabled: body.premarketEnabled,
          regularEnabled: body.regularEnabled,
          postmarketEnabled: body.postmarketEnabled,
          topRegularActivationEnabled: body.topRegularActivationEnabled,
        };
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: nextGenerationSettings.enabled,
          automaticUpdatesEnabled: nextGenerationSettings.automaticUpdatesEnabled,
          premarketGenerationEnabled: nextGenerationSettings.premarketEnabled,
          regularGenerationEnabled: nextGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: nextGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            nextGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        aiReadGenerationSettings = manager.setTradersLinkAiReadGenerationSettings(nextGenerationSettings);
        sendJson(response, 200, {
          ok: true,
          settings: aiReadGenerationSettings,
          availability: manager.getTradersLinkAiReadGenerationAvailability(),
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-boundary-refreshes") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") {
          sendJson(response, 400, { error: "Boolean enabled value is required." });
          return;
        }
        const limit = typeof body.maxPerTickerPerNewYorkDate === "number"
          ? body.maxPerTickerPerNewYorkDate
          : Number.NaN;
        aiReadBoundaryRefreshSettings = manager.setTradersLinkAiReadBoundaryRefreshSettings({
          enabled: body.enabled,
          maxPerTickerPerNewYorkDate: limit,
        });
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
          automaticBoundaryRefreshesEnabled: aiReadBoundaryRefreshSettings.enabled,
          automaticBoundaryRefreshesPerTicker:
            aiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate,
        });
        sendJson(response, 200, { ok: true, settings: aiReadBoundaryRefreshSettings });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 400, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/auto-watchlist-selector") {
      try {
        const body = await readJsonBody(request);
        if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
          sendJson(response, 400, { error: "enabled must be true or false." });
          return;
        }
        const thresholds = parseAutoWatchlistThresholds(body.thresholds);
        const status = await autoWatchlistSelector.updateConfiguration({
          enabled: body.enabled as boolean | undefined,
          thresholds,
        });
        sendJson(response, 200, { ok: true, status });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 400, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/auto-watchlist-selector/preview") {
      if (startupState !== "ready") {
        sendJson(response, 503, { error: "Runtime must be ready before running a preview scan." });
        return;
      }
      try {
        const status = await autoWatchlistSelector.previewScan();
        sendJson(response, 200, { ok: true, status });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/historical-provider") {
      if (profileGate.busy) { sendJson(response, 409, { error: "Watchlist provider change is already in progress." }); return; }
      await profileGate.change(async () => {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        const requestedProvider = parseRuntimeHistoricalProviderName(
          body.historicalProvider ?? body.provider,
        );
        if (!requestedProvider) {
          sendJson(response, 400, {
            error: "historicalProvider must be ibkr, eodhd, or alpaca.",
          });
          return;
        }

        const previousHistoricalProvider = candleService.getProviderName();
        if (requestedProvider === previousHistoricalProvider) {
          saveRuntimeProviderConfig(providerConfigPath, {
            historicalProvider: requestedProvider,
            liveProvider: liveProviderName,
            sameDayCandleProvider: sameDayCandleProviderName,
          });
          sendJson(response, 200, {
            ok: true,
            changed: false,
            persisted: true,
            providerConfigPath,
            historicalProvider: previousHistoricalProvider,
            liveProvider: liveProviderName,
            activeSymbolCount: manager.getActiveEntries().length,
          });
          return;
        }

        const nextProvider = createHistoricalCandleProvider({
          provider: requestedProvider,
          ib,
          ibkrTimeoutMs:
            Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0
              ? manualWatchlistIbkrTimeoutMs
              : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
        });

        if (requestedProvider === "ibkr") {
          await waitForIbkrConnection(
            ib,
            Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0
              ? manualWatchlistIbkrTimeoutMs
              : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
          );
        }

        saveRuntimeProviderConfig(providerConfigPath, {
          historicalProvider: requestedProvider,
          liveProvider: liveProviderName,
          sameDayCandleProvider: sameDayCandleProviderName,
        });
        rawCandleService.setProvider(nextProvider);
        historicalProviderName = requestedProvider;
        console.log(
          `[ManualWatchlistRuntime] Historical candle provider changed from ${previousHistoricalProvider} to ${requestedProvider}.`,
        );

        sendJson(response, 200, {
          ok: true,
          changed: true,
          persisted: true,
          providerConfigPath,
          previousHistoricalProvider,
          historicalProvider: candleService.getProviderName(),
          liveProvider: liveProviderName,
          activeSymbolCount: manager.getActiveEntries().length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        const statusCode =
          message.includes("EODHD_API_TOKEN") || message.includes("IBKR connection")
            ? 503
            : 500;
        console.error(`[ManualWatchlistRuntime] Historical provider switch failed: ${message}`);
        sendJson(response, statusCode, { error: message });
      }
      return;
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/live-provider") {
      if (profileGate.busy) { sendJson(response, 409, { error: "Watchlist provider change is already in progress." }); return; }
      await profileGate.change(async () => {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        const requestedProvider = parseRuntimeLiveProviderName(
          body.liveProvider ?? body.provider,
        );
        if (!requestedProvider) {
          sendJson(response, 400, {
            error: "liveProvider must be ibkr, eodhd, moomoo, or alpaca.",
          });
          return;
        }

        const previousLiveProvider = liveProviderName;
        if (requestedProvider === previousLiveProvider) {
          saveRuntimeProviderConfig(providerConfigPath, {
            historicalProvider: historicalProviderName,
            liveProvider: requestedProvider,
            sameDayCandleProvider: sameDayCandleProviderName,
          });
          sendJson(response, 200, {
            ok: true,
            changed: false,
            persisted: true,
            providerConfigPath,
            historicalProvider: candleService.getProviderName(),
            liveProvider: previousLiveProvider,
            activeSymbolCount: manager.getActiveEntries().length,
          });
          return;
        }

        const nextProvider = createLivePriceProvider({
          provider: requestedProvider,
          alpacaOvernightEnabled: allowAlpacaOvernight,
          ib,
        });

        if (requestedProvider === "ibkr") {
          await waitForIbkrConnection(
            ib,
            Number.isFinite(manualWatchlistIbkrTimeoutMs) && manualWatchlistIbkrTimeoutMs > 0
              ? manualWatchlistIbkrTimeoutMs
              : DEFAULT_MANUAL_WATCHLIST_IBKR_TIMEOUT_MS,
          );
        }

        await manager.switchLivePriceProvider(nextProvider);
        liveProviderName = requestedProvider;
        let persisted = true;
        let persistenceWarning: string | null = null;
        try {
          saveRuntimeProviderConfig(providerConfigPath, {
            historicalProvider: historicalProviderName,
            liveProvider: requestedProvider,
            sameDayCandleProvider: sameDayCandleProviderName,
          });
        } catch (error) {
          persisted = false;
          persistenceWarning = error instanceof Error ? error.message : String(error);
          console.error(
            `[ManualWatchlistRuntime] Live provider switched but provider config save failed: ${persistenceWarning}`,
          );
        }
        publishLiveWatchlistHealth({
          publisher: liveWatchlistHealthPublisher,
          manager,
          startupState,
          liveProviderName,
          ibkrConnected: isIbkrConnected(ib),
          ibkrReconnecting: isIbkrReconnecting(ib),
        });
        console.log(
          `[ManualWatchlistRuntime] Live price provider changed from ${previousLiveProvider} to ${requestedProvider}.`,
        );

        sendJson(response, 200, {
          ok: true,
          changed: true,
          persisted,
          warning: persistenceWarning,
          providerConfigPath,
          previousLiveProvider,
          historicalProvider: candleService.getProviderName(),
          liveProvider: liveProviderName,
          activeSymbolCount: manager.getActiveEntries().length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        const statusCode =
          message.includes("EODHD_API_TOKEN") ||
          message.includes("EODHD WebSocket") ||
          message.includes("Global WebSocket") ||
          message.includes("IBKR connection")
            ? 503
            : 500;
        console.error(`[ManualWatchlistRuntime] Live provider switch failed: ${message}`);
        sendJson(response, statusCode, { error: message });
      }
      return;
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/same-day-candle-provider") {
      if (profileGate.busy) { sendJson(response, 409, { error: "Watchlist provider change is already in progress." }); return; }
      await profileGate.change(async () => {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error: startupState === "error"
            ? `Runtime startup failed: ${startupError ?? "unknown error"}`
            : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        const requestedProvider = parseSameDayCandleProviderName(
          body.sameDayCandleProvider ?? body.provider,
        );
        if (!requestedProvider) {
          sendJson(response, 400, {
            error: "sameDayCandleProvider must be yahoo, moomoo, or alpaca.",
          });
          return;
        }
        const previousSameDayCandleProvider = sameDayCandleProviderName;
        saveRuntimeProviderConfig(providerConfigPath, {
          historicalProvider: historicalProviderName,
          liveProvider: liveProviderName,
          sameDayCandleProvider: requestedProvider,
        });
        sameDayCandleService.setProvider(requestedProvider);
        sameDayCandleProviderName = requestedProvider;
        if (dayTradeAdapter.getStatus().enabled) {
          void refreshActiveDayTradeAdapters();
        }
        console.log(
          `[ManualWatchlistRuntime] Same-day candle provider changed from ${previousSameDayCandleProvider} to ${requestedProvider}.`,
        );
        sendJson(response, 200, {
          ok: true,
          changed: requestedProvider !== previousSameDayCandleProvider,
          persisted: true,
          providerConfigPath,
          historicalProvider: candleService.getProviderName(),
          liveProvider: liveProviderName,
          previousSameDayCandleProvider,
          sameDayCandleProvider: sameDayCandleProviderName,
          sameDayCandleProviderHealth: sameDayCandleService.getDiagnostics(),
          activeSymbolCount: manager.getActiveEntries().length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Same-day candle provider switch failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/live-trader-read-card") {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        if (typeof body.visible !== "boolean") {
          sendJson(response, 400, {
            error: "visible must be true or false.",
          });
          return;
        }

        const result = await manager.setLiveTraderReadCardVisible(body.visible);
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: result.visible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        publishLiveWatchlistHealth({
          publisher: liveWatchlistHealthPublisher,
          manager,
          startupState,
          liveProviderName,
          ibkrConnected: isIbkrConnected(ib),
          ibkrReconnecting: isIbkrReconnecting(ib),
        });
        sendJson(response, 200, {
          ok: true,
          visible: result.visible,
          refreshedSymbols: result.refreshedSymbols,
          refreshedSymbolCount: result.refreshedSymbols.length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Trader Read card visibility change failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/potential-gain-card") {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        if (typeof body.visible !== "boolean") {
          sendJson(response, 400, { error: "visible must be true or false." });
          return;
        }

        const result = await manager.setPotentialGainCardVisible(body.visible);
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: result.visible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        sendJson(response, 200, {
          ok: true,
          visible: result.visible,
          refreshedSymbols: result.refreshedSymbols,
          refreshedSymbolCount: result.refreshedSymbols.length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Potential Gain card visibility change failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/watchlist-lifecycle-labels") {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request);
        if (typeof body.visible !== "boolean") {
          sendJson(response, 400, { error: "visible must be true or false." });
          return;
        }

        const result = await manager.setWatchlistLifecycleLabelsVisible(body.visible);
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: result.visible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        sendJson(response, 200, {
          ok: true,
          visible: result.visible,
          refreshedSymbols: result.refreshedSymbols,
          refreshedSymbolCount: result.refreshedSymbols.length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Watchlist lifecycle label visibility change failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/reversal-watchlist") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.visible !== "boolean") {
          sendJson(response, 400, { error: "Boolean visible value is required." });
          return;
        }
        const result = await manager.setReversalWatchlistVisible(body.visible);
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: result.visible,
          topRegularWatchlistVisible: visibility.topRegularWatchlistVisible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        sendJson(response, 200, {
          ok: true,
          visible: result.visible,
          refreshedSymbols: result.refreshedSymbols,
          refreshedSymbolCount: result.refreshedSymbols.length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/top-regular-watchlist") {
      try {
        const body = await readJsonBody(request);
        if (typeof body.visible !== "boolean") {
          sendJson(response, 400, { error: "Boolean visible value is required." });
          return;
        }
        const result = await manager.setTopRegularWatchlistVisible(body.visible);
        const visibility = manager.getRuntimeHealth();
        tradersLinkAiReadSettingsPersistence.save({
          externalResearchEnabled: aiReadExternalResearchEnabled,
          generationEnabled: aiReadGenerationSettings.enabled,
          premarketGenerationEnabled: aiReadGenerationSettings.premarketEnabled,
          regularGenerationEnabled: aiReadGenerationSettings.regularEnabled,
          postmarketGenerationEnabled: aiReadGenerationSettings.postmarketEnabled,
          topRegularActivationGenerationEnabled:
            aiReadGenerationSettings.topRegularActivationEnabled,
          liveTraderReadCardVisible: visibility.liveTraderReadCardVisible,
          potentialGainCardVisible: visibility.potentialGainCardVisible,
          watchlistLifecycleLabelsVisible: visibility.watchlistLifecycleLabelsVisible,
          reversalWatchlistVisible: visibility.reversalWatchlistVisible,
          topRegularWatchlistVisible: result.visible,
          dailyCostBudgetEnabled: aiReadDailyCostBudget.enabled,
          dailyCostBudgetUsd: aiReadDailyCostBudget.dailyLimitUsd,
        });
        sendJson(response, 200, {
          ok: true,
          visible: result.visible,
          refreshedSymbols: result.refreshedSymbols,
          refreshedSymbolCount: result.refreshedSymbols.length,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/trade-plan-review") {
      sendJson(response, 200, buildTradePlanReviewPayload(sessionDirectory));
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/ai-clean-read") {
      sendJson(
        response,
        200,
        buildAiCleanReadPayload({
          sessionDirectory,
          model: aiCleanReadModel,
          openAiApiKeyPresent,
        }),
      );
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/ai-clean-read/generate") {
      if (!aiCleanReadService) {
        sendJson(response, 503, {
          error: "OPENAI_API_KEY is required to generate AI clean reads.",
        });
        return;
      }

      try {
        const body = await readJsonBody(request, 128 * 1024);
        let symbol = typeof body.symbol === "string" ? body.symbol : "";
        let currentPrice = typeof body.currentPrice === "string" ? body.currentPrice : "";
        let ladderText = typeof body.ladderText === "string" ? body.ladderText : "";
        const aiPromptNotes =
          typeof body.aiPromptNotes === "string" ? body.aiPromptNotes : undefined;

        if (!symbol.trim() || !currentPrice.trim() || !ladderText.trim()) {
          const snapshot = resolveLatestCleanReadSnapshotInput(sessionDirectory, symbol);
          if (snapshot) {
            symbol = symbol.trim() || snapshot.input.symbol;
            currentPrice = currentPrice.trim() || snapshot.input.currentPrice;
            ladderText = ladderText.trim() || snapshot.input.ladderText;
          }
        }

        if (!symbol.trim() || !currentPrice.trim() || !ladderText.trim()) {
          const target = symbol.trim() ? ` for $${symbol.trim().toUpperCase()}` : "";
          sendJson(response, 400, {
            error:
              `No posted support/resistance ladder was found${target}. Add/activate a ticker on the watchlist first, then retry the clean read.`,
          });
          return;
        }

        const result = await aiCleanReadService.generateCleanRead({
          symbol,
          currentPrice,
          ladderText,
          aiPromptNotes,
        });
        const record = appendAiCleanReadRecord(
          sessionDirectory,
          {
            symbol,
            currentPrice,
            ladderText,
            aiPromptNotes,
          },
          result,
        );
        sendJson(response, 200, { record });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/ai-clean-read/comments") {
      try {
        const body = await readJsonBody(request, 32 * 1024);
        const cleanReadId =
          typeof body.cleanReadId === "string" ? body.cleanReadId : null;
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        const comments = typeof body.comments === "string" ? body.comments : "";
        const comment = appendAiCleanReadComment(sessionDirectory, {
          cleanReadId,
          symbol,
          comments,
        });
        sendJson(response, 200, { comment });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/trade-plan-review/notes") {
      try {
        const body = await readJsonBody(request, 32 * 1024);
        const itemId = typeof body.itemId === "string" ? body.itemId : "";
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        const verdict = typeof body.verdict === "string" ? body.verdict : "unreviewed";
        const notes = typeof body.notes === "string" ? body.notes : "";
        const tags = Array.isArray(body.tags)
          ? body.tags.filter((tag): tag is string => typeof tag === "string")
          : [];
        const allowedVerdicts: TradePlanReviewNote["verdict"][] = [
          "unreviewed",
          "useful",
          "needs_work",
          "ignore",
        ];

        if (!itemId.trim() || !symbol.trim()) {
          sendJson(response, 400, { error: "itemId and symbol are required." });
          return;
        }
        if (!allowedVerdicts.includes(verdict as TradePlanReviewNote["verdict"])) {
          sendJson(response, 400, { error: "Invalid review verdict." });
          return;
        }

        const note = appendTradePlanReviewNote(sessionDirectory, {
          itemId,
          symbol,
          verdict: verdict as TradePlanReviewNote["verdict"],
          notes,
          tags,
        });
        sendJson(response, 200, { note });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/discord/clear-watchlist-channel") {
      try {
        const body = await readJsonBody(request);
        const confirmation = typeof body.confirmation === "string" ? body.confirmation : "";
        if (confirmation !== "DELETE_DISCORD_WATCHLIST") {
          sendJson(response, 400, {
            error: "Confirmation is required to clear Discord watchlist posts.",
          });
          return;
        }

        const localReset = await manager.resetDiscordThreadState();
        const discordCleanup = await clearDiscordWatchlistChannel();
        sendJson(response, 200, {
          ok: true,
          localReset,
          discordCleanup,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Discord channel cleanup failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/activate") {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        const note = typeof body.note === "string" ? body.note : undefined;
        if (body.generateAnalysis !== undefined && typeof body.generateAnalysis !== "boolean") { sendJson(response, 400, { error: "Invalid analysis choice." }); return; }
        if (body.traderNotes !== undefined && (typeof body.traderNotes !== "string" || body.traderNotes.length > 12000)) { sendJson(response, 400, { error: "Notes must be at most 12,000 characters." }); return; }
        const watchlistGroup =
          body.watchlistGroup === "top_regular" ||
          body.watchlistGroup === "main" ||
          body.watchlistGroup === "postmarket" || body.watchlistGroup === "general" || body.watchlistGroup === "private" || body.watchlistGroup === "swings" || (isTopWatchesGroup(body.watchlistGroup) && topWatchesTradingDay(body.watchlistGroup.slice(12)).isTradingDay)
            ? body.watchlistGroup
            : null;

        if (symbol.trim().length === 0 || watchlistGroup === null) {
          sendJson(response, 400, {
            error: "Symbol and a valid watchlistGroup are required.",
          });
          return;
        }

        const entry = await manager.queueActivation({
          symbol,
          note,
          generateAnalysis: body.generateAnalysis !== false,
          traderNotes: typeof body.traderNotes === "string" ? body.traderNotes : "",
          watchlistGroup,
          source: "manual",
        });
        sendJson(response, 202, { entry, queued: true });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntime] Activation failed: ${message}`);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/deactivate") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";

        if (symbol.trim().length === 0) {
          sendJson(response, 400, { error: "Symbol is required." });
          return;
        }

        const entry = await manager.deactivateSymbol(symbol);
        if (!entry) {
          sendJson(response, 404, { error: "Symbol was not found." });
          return;
        }

        sendJson(response, 200, { entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/remove-from-list") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        if (symbol.trim().length === 0) {
          sendJson(response, 400, { error: "Symbol is required." });
          return;
        }
        const entry = await manager.removeSymbolFromWatchlist(symbol);
        if (!entry) {
          sendJson(response, 404, { error: "Symbol was not found." });
          return;
        }
        sendJson(response, 200, { entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/move-to-list") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        const watchlistGroup =
          body.watchlistGroup === "top_regular" ||
          body.watchlistGroup === "main" ||
          body.watchlistGroup === "postmarket" || body.watchlistGroup === "general" || body.watchlistGroup === "private" || body.watchlistGroup === "swings" || (isTopWatchesGroup(body.watchlistGroup) && topWatchesTradingDay(body.watchlistGroup.slice(12)).isTradingDay)
            ? body.watchlistGroup
            : null;
        if (symbol.trim().length === 0 || watchlistGroup === null) {
          sendJson(response, 400, {
            error: "Symbol and a valid watchlistGroup are required.",
          });
          return;
        }
        const entry = await manager.moveSymbolToWatchlistGroup(symbol, watchlistGroup);
        sendJson(response, 200, { ok: true, entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 400, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/indicator-visibility") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        if (symbol.trim().length === 0 || typeof body.visible !== "boolean") {
          sendJson(response, 400, {
            error: "Symbol and boolean visible value are required.",
          });
          return;
        }
        const entry = await manager.setIndicatorCardVisible(symbol, body.visible);
        if (!entry) {
          sendJson(response, 404, { error: "Symbol was not found." });
          return;
        }
        sendJson(response, 200, { ok: true, entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/ai-read-visibility") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        if (symbol.trim().length === 0 || typeof body.visible !== "boolean") {
          sendJson(response, 400, {
            error: "Symbol and boolean visible value are required.",
          });
          return;
        }
        const entry = await manager.setTradersLinkAiReadCardVisible(symbol, body.visible);
        if (!entry) {
          sendJson(response, 404, { error: "Symbol was not found." });
          return;
        }
        sendJson(response, 200, { ok: true, entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/ai-read-dip-buy-visibility") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        const visible = body.visible;
        if (symbol.trim().length === 0 || typeof visible !== "boolean") {
          sendJson(response, 400, { error: "Symbol and boolean visible value are required." });
          return;
        }
        const entry = await manager.setTradersLinkAiReadDipBuyPlanVisible(symbol, visible);
        if (!entry) {
          sendJson(response, 404, { error: "Symbol was not found." });
          return;
        }
        sendJson(response, 200, { entry });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/ai-read-refresh") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";
        if (symbol.trim().length === 0) {
          sendJson(response, 400, { error: "Symbol is required." });
          return;
        }
        const read = await manager.refreshTradersLinkAiRead(symbol);
        const entry = manager.getEntries().find(
          (candidate) => candidate.symbol === symbol.trim().toUpperCase(),
        );
        sendJson(response, 200, {
          ok: true,
          generated: Boolean(read),
          read,
          failure: entry?.tradersLinkAiReadFailure ?? null,
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/runtime/ai-read-experiment-results") {
      sendJson(response, 200, {
        experimental: true,
        persisted: false,
        results: aiReadExperimentResults,
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/runtime/ai-read-experiment") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
        const model = isWatchlistModel(body.model)
          ? body.model
          : null;
        const reasoningEffort =
          isWatchlistReasoningEffort(body.reasoningEffort)
            ? body.reasoningEffort
            : null;
        const dailyCandleLimit = body.dailyCandleLimit === undefined
          ? undefined
          : typeof body.dailyCandleLimit === "number" && Number.isInteger(body.dailyCandleLimit)
            ? body.dailyCandleLimit
            : null;
        if (!symbol || !model || !reasoningEffort || dailyCandleLimit === null) {
          sendJson(response, 400, {
            error: "Symbol, supported model, valid reasoning effort, and optional integer daily candle limit are required.",
          });
          return;
        }
        const experimentService = createTradersLinkAiReadServiceFromEnv();
        if (!experimentService) {
          sendJson(response, 503, { error: "TradersLink AI Read is not configured." });
          return;
        }
        experimentService.setRuntimeConfiguration({ model, reasoningEffort });
        experimentService.setExternalResearchEnabled(false);
        const prepared = await manager.prepareTradersLinkAiReadExperiment(symbol, { dailyCandleLimit });
        const attempts: Array<{
          attemptType: string;
          status: string;
          model: string;
          usage: unknown;
          durationMs: number;
        }> = [];
        let read: TradersLinkAiReadPayload;
        try {
          read = await experimentService.generate({
            snapshot: prepared.snapshot,
            research: { ticker: prepared.symbol, businessDays: 5, count: 0, articles: [] },
            priceAction: prepared.priceAction,
            dataAsOf: prepared.dataAsOf,
            onAttempt: (attempt) => {
              attempts.push({
                attemptType: attempt.attemptType,
                status: attempt.status,
                model: attempt.model,
                usage: attempt.usage,
                durationMs: attempt.durationMs,
              });
            },
          });
        } catch (error) {
          const result = {
            ok: false,
            experimental: true,
            published: false,
            persisted: false,
            catalystResearch: "excluded",
            symbol: prepared.symbol,
            model,
            reasoningEffort,
            dailyCandleLimit: dailyCandleLimit ?? null,
            priceAction: {
              source: prepared.priceAction.source,
              oneMinuteCandleCount: prepared.priceAction.oneMinuteCandles?.length ?? 0,
              fiveMinuteCandleCount: prepared.priceAction.intradayCandles.length,
              dailyCandleCount: prepared.priceAction.dailyCandles.length,
            },
            attempts,
            error: error instanceof Error ? error.message : String(error),
          };
          aiReadExperimentResults.unshift(result);
          aiReadExperimentResults.splice(12);
          sendJson(response, 422, result);
          return;
        }
        const result = {
          ok: true,
          experimental: true,
          published: false,
          persisted: false,
          catalystResearch: "excluded",
          symbol: prepared.symbol,
          model,
          reasoningEffort,
          dailyCandleLimit: dailyCandleLimit ?? null,
          priceAction: {
            source: prepared.priceAction.source,
            oneMinuteCandleCount: prepared.priceAction.oneMinuteCandles?.length ?? 0,
            fiveMinuteCandleCount: prepared.priceAction.intradayCandles.length,
            dailyCandleCount: prepared.priceAction.dailyCandles.length,
          },
          attempts,
          read,
        };
        aiReadExperimentResults.unshift(result);
        aiReadExperimentResults.splice(12);
        sendJson(response, 200, result);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/deactivate-bulk") {
      if (startupState !== "ready") {
        sendJson(response, 503, {
          error:
            startupState === "error"
              ? `Runtime startup failed: ${startupError ?? "unknown error"}`
              : "Runtime is still starting. Try again when startup completes.",
        });
        return;
      }
      try {
        const body = await readJsonBody(request);
        const scope = body.scope;
        const confirmation = body.confirmation;
        const publishedSymbols = Array.isArray(body.publishedSymbols)
          ? body.publishedSymbols.filter((symbol): symbol is string => typeof symbol === "string")
          : [];
        if (
          scope !== "all" &&
          scope !== "top_regular" &&
          scope !== "main" &&
          scope !== "postmarket" && scope !== "general" && scope !== "private" && scope !== "swings" && !isTopWatchesGroup(scope) &&
          scope !== "reversal"
        ) {
          sendJson(response, 400, {
            error: "scope must be all, top_regular, main, postmarket, general, swings, or reversal.",
          });
          return;
        }
        if (confirmation !== "DEACTIVATE_WATCHLIST_TICKERS") {
          sendJson(response, 400, { error: "Confirmation is required for bulk ticker removal." });
          return;
        }

        const symbols = manager.getEntries()
          .filter((entry) =>
            (
              scope === "all" ||
              (scope === "reversal"
                ? entry.tags.includes("auto-reversal-watch")
                : getWatchlistEntrySessionGroup(entry) === scope)
            ),
          )
          .map((entry) => entry.symbol);
        const entries = await manager.deactivateSymbols(symbols, { source: "clear" });
        const additionallyDeactivatedPublishedSymbols =
          await manager.deactivatePublishedSymbols(
            publishedSymbols.filter((symbol) => !symbols.includes(symbol)),
          );
        autoWatchlistSelector.resetSymbolsForFreshDiscovery([
          ...symbols,
          ...additionallyDeactivatedPublishedSymbols,
        ]);
        sendJson(response, 200, {
          ok: true,
          scope,
          deactivatedCount: entries.length + additionallyDeactivatedPublishedSymbols.length,
          deactivatedSymbols: [
            ...entries.map((entry) => entry.symbol),
            ...additionallyDeactivatedPublishedSymbols,
          ],
          resetSelectorSymbols: [
            ...symbols,
            ...additionallyDeactivatedPublishedSymbols,
          ],
        });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/refresh-levels") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";

        if (symbol.trim().length === 0) {
          sendJson(response, 400, { error: "Symbol is required." });
          return;
        }

        const entry = await manager.refreshSymbolLevels(symbol);
        sendJson(response, 200, { entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/watchlist/repost-snapshot") {
      try {
        const body = await readJsonBody(request);
        const symbol = typeof body.symbol === "string" ? body.symbol : "";

        if (symbol.trim().length === 0) {
          sendJson(response, 400, { error: "Symbol is required." });
          return;
        }

        const entry = await manager.repostLevelSnapshot(symbol);
        sendJson(response, 200, { entry });
      } catch (error) {
        if (error instanceof RequestBodyParseError) {
          sendJson(response, error.statusCode, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        sendJson(response, 500, { error: message });
      }
      return;
    }

    sendJson(response, 404, { error: "Not found." });
  });

  let shuttingDown = false;
  const shutdown = async (signal?: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    clearInterval(liveWatchlistHealthTimer);
    autoWatchlistSelector.stop();
    dailyWatchlistRecapService?.stop();
    await liveWatchlistHealthPublisher?.publishHealth?.({
      type: "health",
      marketDataStatus: "offline",
      marketDataUpdatedAt: manager.getRuntimeHealth().lastPriceUpdateAt,
    });
    if (signal) {
      console.log(`Received ${signal}. Shutting down manual watchlist server...`);
    }

    server.close();
    await manager.stop();
    ib.disconnect();
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT").finally(() => process.exit(0));
  });

  process.once("SIGTERM", () => {
    void shutdown("SIGTERM").finally(() => process.exit(0));
  });

  server.listen(PORT, BIND_HOST, () => {
    const runtimeUrl = `http://${BIND_HOST}:${PORT}`;
    console.log(`Manual watchlist server running at ${runtimeUrl}`);
    if (!isRailwayRuntime && BIND_HOST === LOCAL_BIND_HOST) {
      openManualWatchlistInBrowser(`http://127.0.0.1:${PORT}`);
    }
    console.log(
      `[ManualWatchlistRuntimeIdentity] ${JSON.stringify(MANUAL_WATCHLIST_RUNTIME_IDENTITY)}`,
    );
  });

  void bootRuntime();
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(message);
  process.exit(1);
});
