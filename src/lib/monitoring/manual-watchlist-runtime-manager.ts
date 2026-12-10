import { watchlistPostUploadFiles, type WatchlistPostAttachments } from "../alerts/watchlist-post-attachments.js";
import { countReviewDelivery, emptyDeliveryCounts, latestSuccessfulAnalysis } from "./watchlist-operations-summary.js";
import { inheritAcceptedInputOrigins } from "../market-data/accepted-input-origins.js";
import { WatchlistBreakoutLifecycle, omitFollowupBreakout, publishedBreakoutPrice, type CrossedBreakout } from "../ai/watchlist-breakout-lifecycle.js";
import { WatchlistNotesPublication } from "../alerts/watchlist-notes-publication.js";
import { applyDiscordOwnerText, discordTextParts, formatWatchlistDiscordHeading } from "../alerts/watchlist-discord-owner-text.js";
import { categoryMoveCopy } from "../alerts/watchlist-category-move-receipts.js";
import { CategoryMoveService } from "../alerts/watchlist-category-move-service.js";
import { analysisUpdateContextForDraft, analysisUpdateContextFromReview } from "../ai/watchlist-analysis-update-context.js";
import { isSyntheticResistance } from "../live-watchlist/resistance-evidence.js";
import { queueDiscordRemoval, queueCategoryMoveRemovals } from "../alerts/watchlist-discord-removal.js";
import { DiscordPreparationFailure } from "../alerts/discord-preparation-failure.js";
import { isTopWatchesGroup } from "../live-watchlist/top-watches-group.js";
import type { WatchlistReasoningEffort } from "../ai/watchlist-model-options.js";
import { overnightResumeAfter, isFreshDaySessionQuote } from "../live-watchlist/overnight-level-reference.js";
import { loadPlatformOvernightQuote } from "../market-data/platform-overnight-quote-loader.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { DiscordConfirmedRejection } from "../alerts/discord-confirmed-rejection.js";
import { approvedDiscordRetryAt } from "../ai/approved-discord-retry.js";
import { applyOwnerAnalysisEdit } from "../ai/traderslink-ai-read-owner-edit.js";
import { publicationPreviewHash, renderApprovedAnalysisDiscord, attributeOwnerApprovedDiscord, type ReviewPublication } from "../ai/traderslink-ai-read-publication-preview.js";
import { appendDiscordMentions, currentDiscordAudience } from "../alerts/watchlist-discord-mentions.js";
import type { TradersLinkAiReadReviewStore } from "../ai/traderslink-ai-read-review-store.js";
import { remainingGeneratedSectionOmissions } from "../ai/traderslink-ai-read-review-omissions.js";
import { renderAnalysisImages, type AnalysisImage } from "../ai/watchlist-analysis-image.js";
import { approvedAnalysisImages } from "../ai/watchlist-analysis-image-cache.js";
import { isWatchlistPatchApproved, isWatchlistRemovalPatch, requiresInitialWatchlistReview, type WatchlistPublicationCheck } from "../ai/traderslink-ai-read-review-policy.js";
import { buildWatchlistDiscordLinkMessage } from "../alerts/watchlist-discord-link-message.js";
import { resolveTradersLinkAiReadReferenceQuote } from "../ai/traderslink-ai-read-price-action.js";

import { CandleFetchService, type HistoricalFetchRequest } from "../market-data/candle-fetch-service.js";
import { availablePriorHigh, suppressPriceDiscoveryRefresh } from "./watchlist-price-discovery.js";
import type { MoomooAiReadCandleLoader } from "../market-data/platform-moomoo-ai-read-candle-loader.js";
import type { WatchlistIndicatorCandleLoader } from "../market-data/platform-watchlist-indicator-loader.js";
import { watchlistIndicatorPublicationTime, watchlistIndicatorPublicationIdentity } from "../market-data/watchlist-indicator-publication-time.js";
import { NasdaqTradingHaltService, type NasdaqTradingHaltLookup } from "../auto-watchlist/nasdaq-trading-halt-service.js";
import type { Candle, CandleProviderResponse, CandleTimeframe } from "../market-data/candle-types.js";
import type {
  BuildTradeCandleContextRequest,
  TradeCandleContext,
} from "../market-data/trade-candle-context.js";
import { classifyUsEquityMarketSession } from "../market-data/us-equity-exchange-calendar.js";
import { closedMarketAnalysisWindow } from "../ai/traderslink-ai-read-market-context.js";
import { hasNewerLiveOvernightPrice, watchlistPriceFeedStatus } from "./watchlist-price-feed-status.js";
import { LevelEngine } from "../levels/level-engine.js";
import { resolveLevelRuntimeSettings } from "../levels/level-runtime-mode.js";
import { WatchlistPotentialPathCorrections } from "./watchlist-potential-path-corrections.js";
import { readAlpacaCompanyOvernightTrade, readAlpacaRuntimeTradeRevisions } from "../market-data/alpaca-runtime-providers.js";
import { resolveStockLevelsReferencePrice } from "../../runtime/stock-levels-reference-price.js";
import { generateWithCurrentAlpacaHistory } from "../../runtime/corrected-levels-history.js";
import type { FinalLevelZone, LevelEngineOutput } from "../levels/level-types.js";
import { buildSpecialLevelCandidates } from "../levels/special-level-builder.js";
import { decideLevelRefresh } from "../levels/level-refresh-policy.js";
import { assessFinalLevelImportance } from "./level-importance.js";
import { AlertIntelligenceEngine } from "../alerts/alert-intelligence-engine.js";
import {
  buildVisibleMarketStructureDiscordLines,
  formatLevelLadderMessage,
  formatContinuityUpdateAsPayload,
  formatFollowThroughStateUpdateAsPayload,
  formatFollowThroughUpdateAsPayload,
  formatIntelligentAlertAsPayload,
  formatMarketStructureUpdateAsPayload,
  formatSymbolRecapAsPayload,
  type DiscordAlertRouter,
} from "../alerts/alert-router.js";
import type { TraderCommentaryService } from "../ai/trader-commentary-service.js";
import type { TradersLinkAiReadService } from "../ai/traderslink-ai-read-service.js";
import { datedPreviousRegularSession } from "../ai/traderslink-ai-read-market-context.js";
import {
  buildTradersLinkAiCompletedSessionWindow,
  mergeTradersLinkAiIntradayCandles,
  resolveTradersLinkAiReadHistoricalCoverageRequirement,
  type TradersLinkAiReadPriceActionContext,
} from "../ai/traderslink-ai-read-price-action.js";
import type {
  TradersLinkAiReadCostLedger,
  TradersLinkAiReadCostTrigger,
} from "../ai/traderslink-ai-read-cost-ledger.js";
import type {
  TradersLinkAiReadAuditSummary,
  TradersLinkAiReadRunLedger,
  TradersLinkAiReadRunEvent,
  TradersLinkAiReadRunOutcome,
  TradersLinkAiReadRunStage,
} from "../ai/traderslink-ai-read-run-ledger.js";
import {
  buildFinnhubThreadPreviewPayload,
  resolveStockContextCurrentPrice,
} from "../stock-context/finnhub-thread-preview.js";
import {
  buildLiveWatchlistAlertPatch,
  buildLiveWatchlistLevelsUnavailablePatch,
  buildLiveWatchlistSnapshotPatch,
  buildLiveWatchlistPotentialPathPresentation,
  buildLiveWatchlistPullbackReadPatch,
  buildLiveWatchlistStatusPatch,
  buildLiveWatchlistTechnicalContextPatch,
  buildLiveWatchlistTickerDataPatch,
  buildTradersLinkAiReadPatch,
  buildTradersLinkAiReadVisibilityPatch,
  createLiveWatchlistPublisherFromEnv,
} from "../live-watchlist/live-watchlist-publisher.js";
import {
  DEFAULT_LIVE_WATCHLIST_AUDIT_ARCHIVE_FILE,
  LiveWatchlistAuditArchivePersistence,
} from "../live-watchlist/live-watchlist-audit-archive.js";
import {
  deriveRecentWebsiteArticleCatalystFreshness,
  lookupRecentWebsiteArticlesForSymbol,
  publishRecentWebsiteArticlesForSymbol,
  type RecentWebsiteArticleCatalystFreshness,
  type RecentWebsiteArticleExecFile,
} from "../live-watchlist/recent-website-articles.js";
import {
  lookupOfficialWatchlistArticleSource,
  type OfficialWatchlistArticleSourceLookup,
} from "../live-watchlist/official-watchlist-article-source.js";
import {
  applyStockTitanRssFallback,
  type StockTitanCatalystFeedLookup,
} from "../live-watchlist/stocktitan-catalyst-feed.js";
import {
  lookupPressReleaseCatalystContextForSymbol,
  newYorkDateKeyForTimestamp,
  type PressReleaseCatalystContext,
  type PressReleaseCatalystExecFile,
} from "../catalysts/press-release-catalyst-context.js";
import type {
  LiveWatchlistCardPatch,
  LiveWatchlistPublishedPatch,
  LiveWatchlistPublisher,
  LiveWatchlistStatus,
  LiveWatchlistTickerDataPatch,
  TradersLinkAiReadPayload,
} from "../live-watchlist/live-watchlist-types.js";
import type { LiveWatchlistPullbackVolumeRead } from "../live-watchlist/pullback-read.js";
import type { TradersLinkAiLifecyclePlan } from "../live-watchlist/watchlist-lifecycle-status.js";
import { resolveLiveWatchlistTradeSetupReadMode } from "../live-watchlist/trade-setup-read.js";
import {
  buildTechnicalContextFromCandles,
  refreshTechnicalContextForPrice,
} from "../technical-context/technical-context.js";
import { calculateCompletedFiveMinuteAtr } from "../technical-context/average-true-range.js";
import type { TechnicalContext } from "../technical-context/technical-context-types.js";
import type { DayTradeAdapterMarketContext } from "../day-trade-adapter/day-trade-adapter-engine.js";
import {
  isSignalCategoryLiveEnabled,
  resolvePrimarySignalCategoryForAlert,
  routeMessageKindToSignalCategory,
} from "../signals/signal-category-routing.js";
import type { StockContextPreview } from "../stock-context/stock-context-types.js";
import type {
  DiscordThreadRoutingResult,
  AlertPayload,
  IntelligentAlert,
  LevelExtensionPayload,
  LevelExtensionSide,
  LevelSnapshotAudit,
  LevelSnapshotAuditZone,
  LevelSnapshotDisplayZone,
  LevelSnapshotPayload,
  PotentialMoveRead,
} from "../alerts/alert-types.js";
import { deriveTraderFollowThroughContext, describeZoneStrength } from "../alerts/trader-message-language.js";
import { LevelStore } from "./level-store.js";
import type {
  LivePriceUpdate,
  PendingTradersLinkAiReadGeneration,
  MonitoringEvent,
  PracticalTradeStructureState,
  RuntimeMarketStructureSnapshot,
  TradersLinkAiReadBoundary,
  TradersLinkAiReadBoundaryState,
  TradersLinkAiReadPendingBoundaryCross,
  WatchlistEntry,
  WatchlistGroup,
  WatchlistLifecycleState,
  WatchlistTradersLinkAiReadFailureStage,
} from "./monitoring-types.js";
import type { LivePriceProvider } from "./live-price-types.js";
import { buildOpportunityDiagnosticsLogEntry } from "./opportunity-diagnostics.js";
import { OpportunityRuntimeController } from "./opportunity-runtime-controller.js";
import type { OpportunityInterpretation } from "./opportunity-interpretation.js";
import type { EvaluatedOpportunity, OpportunityProgressUpdate } from "./opportunity-evaluator.js";
import { WatchlistMonitor } from "./watchlist-monitor.js";
import { WatchlistStatePersistence } from "./watchlist-state-persistence.js";
import { WatchlistStore } from "./watchlist-store.js";
import { getWatchlistEntrySessionGroup } from "./watchlist-entry-session.js";
import { LiveDerivedFiveMinuteCandleStore } from "./live-derived-technical-candles.js";
import {
  buildTradeSetupChartThesisRead,
  buildWatchlistChartThesisRead,
} from "./chart-thesis-engine.js";
import {
  getFreshFormalBosChochMarketStructureStoryKeys,
  getMaterialMarketStructureStoryKeys,
  MarketStructureStoryMemory,
  type MarketStructureStoryMemorySnapshot,
  type MarketStructureStoryDecision,
} from "./market-structure-story-memory.js";
import type {
  ManualWatchlistLifecycleEvent,
  ManualWatchlistLifecycleEventName,
  ManualWatchlistLifecycleListener,
} from "./manual-watchlist-runtime-events.js";
import {
  buildAiSignalStoryKey,
  buildFollowThroughStoryRecord,
  buildIntelligentAlertStoryRecord,
  buildThreadStoryPhaseAreaKey,
  buildThreadStoryPhaseRecord,
  decideCriticalLivePost,
  decideIntelligentAlertPost,
  decideNarrationBurst,
  decideAiSignalPost,
  decideFollowThroughPost,
  decideOptionalLivePost,
  decideThreadStoryPhasePost,
  deriveThreadStoryPhase,
  pruneAiSignalStoryRecords,
  pruneFollowThroughStoryRecords,
  pruneIntelligentAlertStoryRecords,
  pruneThreadStoryPhaseRecords,
  getLiveThreadPostingPolicySettings,
  resolveLiveThreadPostingProfile,
  type AiSignalStoryRecord,
  type CriticalLivePostKind,
  type FollowThroughPostDecision,
  type FollowThroughStoryRecord,
  type IntelligentAlertStoryRecord,
  type LiveThreadPostingPolicySettings,
  type LiveThreadPostingProfile,
  type LiveThreadPostRecord,
  type LiveThreadRuntimePostKind,
  type NarrationBurstKind,
  type NarrationBurstRecord,
  type ThreadStoryPhaseRecord,
} from "./live-thread-post-policy.js";

export type MarketStructureStandalonePostMode = "off" | "normal" | "testing";
export type LiveWatchlistLevelProvenanceMode = "off" | "observe" | "active";

export const LIVE_WATCHLIST_LEVEL_PROVENANCE_MODE_ENV =
  "LIVE_WATCHLIST_LEVEL_PROVENANCE_MODE";

export function resolveLiveWatchlistLevelProvenanceMode(
  value: string | null | undefined,
): LiveWatchlistLevelProvenanceMode {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "observe" || normalized === "active") {
    return normalized;
  }
  return "off";
}

export function resolveMarketStructureStandalonePostMode(
  value: MarketStructureStandalonePostMode | string | null | undefined,
): MarketStructureStandalonePostMode {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "off" || normalized === "0" || normalized === "false") {
    return "off";
  }
  if (normalized === "testing" || normalized === "test" || normalized === "diagnostic") {
    return "testing";
  }
  return "normal";
}

export type ManualWatchlistRuntimeManagerOptions = {
  /** Reflects the selected live provider, including owner provider changes. */
  overnightLivePricesEnabled?: () => boolean;
  realtimeTickerPrices?: () => boolean;
  candleFetchService: CandleFetchService;
  correctionHistory?: CandleFetchService;
  startupCachedCandleFetchService?: CandleFetchService | null;
  levelStore: LevelStore;
  monitor: WatchlistMonitor;
  discordAlertRouter: DiscordAlertRouter;
  opportunityRuntimeController: OpportunityRuntimeController;
  historicalLookbackBars?: ManualWatchlistHistoricalLookbacks;
  aiCommentaryService?: TraderCommentaryService | null;
  symbolRecapCooldownMs?: number;
  watchlistStore?: WatchlistStore;
  watchlistStatePersistence?: WatchlistStatePersistence;
  seedSymbolLevels?: (symbol: string) => Promise<void>;
  lifecycleListener?: ManualWatchlistLifecycleListener;
  optionalPostSettleDelayMs?: number;
  postingProfile?: LiveThreadPostingProfile | string | null;
  levelSeedTimeoutMs?: number;
  queuedActivationSeedGraceTimeoutMs?: number;
  activationAutoRetryDelayMs?: number;
  activationMaxAutoRetries?: number;
  activationStuckWarningMs?: number;
  levelTouchSupersedeDelayMs?: number;
  fastLevelClearCoalesceMs?: number;
  stockContextProvider?: {
    getThreadPreview(symbolInput: string): Promise<StockContextPreview>;
  } | null;
  marketStructureStoryMemoryPath?: string | null;
  marketStructureStandalonePostMode?: MarketStructureStandalonePostMode | string | null;
  liveWatchlistPublisher?: LiveWatchlistPublisher | null;
  tradersLinkAiReadService?: TradersLinkAiReadService | null;
  tradersLinkAiReadReviewStore?: TradersLinkAiReadReviewStore;
  initialReviewBeforePublishingEnabled?: boolean;
  initialAutoPublishBoundaryRefreshes?: boolean;
  initialNotifyAutomaticAnalysisUpdates?: boolean;
  initialFailureRecoveryVisible?: boolean;
  initialOwnerReviewNotificationsEnabled?: boolean;
  initialOwnerReviewDiscordEnabled?: boolean;
  initialAnalysisFormat?: "current" | "simple";
  tradersLinkAiReadCostLedger?: TradersLinkAiReadCostLedger | null;
  tradersLinkAiReadRunLedger?: TradersLinkAiReadRunLedger | null;
  initialTradersLinkAiReadDailyCostBudget?: {
    enabled: boolean;
    dailyLimitUsd: number;
  };
  initialTradersLinkAiReadGenerationSettings?: Partial<TradersLinkAiReadGenerationSettings>;
  initialTradersLinkAiReadBoundaryRefreshSettings?: Partial<TradersLinkAiReadBoundaryRefreshSettings>;
  tradersLinkAiReadStartupRefreshEnabled?: boolean;
  initialLiveTraderReadCardVisible?: boolean;
  liveTraderReadCardVisibilityListener?: (visible: boolean) => void;
  initialPotentialGainCardVisible?: boolean;
  initialWatchlistLifecycleLabelsVisible?: boolean;
  initialReversalWatchlistVisible?: boolean;
  initialTopRegularWatchlistVisible?: boolean;
  levelProvenanceMode?: LiveWatchlistLevelProvenanceMode | string | null;
  pullbackReadEnabled?: boolean;
  pullbackReadPollIntervalMs?: number;
  recentIntradayCandleFetchService?: Pick<CandleFetchService, "fetchCandles" | "getProviderName"> | null;
  tradersLinkAiReadMoomooCandleLoader?: MoomooAiReadCandleLoader | null;
  indicatorCandleLoader?: WatchlistIndicatorCandleLoader | null;
  levelIntradayFallbackCandleFetchService?: Pick<CandleFetchService, "fetchCandles" | "getProviderName"> | null;
  tradersLinkAiReadHistoricalCandleLoader?: (
    request: BuildTradeCandleContextRequest,
  ) => Promise<TradeCandleContext>;
  recentWebsiteArticlesExecFileImpl?: RecentWebsiteArticleExecFile;
  officialWatchlistArticleSourceLookup?: OfficialWatchlistArticleSourceLookup;
  stockTitanCatalystFeedLookup?: StockTitanCatalystFeedLookup;
  pressReleaseCatalystContextEnabled?: boolean;
  pressReleaseCatalystExecFileImpl?: PressReleaseCatalystExecFile;
  autoCleanReadGenerator?: ((input: ManualWatchlistAutoCleanReadInput) => Promise<{
    id?: string;
    text?: string;
    model?: string;
  } | void>) | null;
  opportunityDiagnosticsEnabled?: boolean;
  now?: () => number;
  tradingHaltLookup?: NasdaqTradingHaltLookup;
};

const TRADERSLINK_AI_READ_AUTOMATIC_SCHEDULE_COALESCE_MS = 250;
const TRADERSLINK_AI_READ_BOUNDARY_CONFIRMATION_MS = 30_000;
const TRADERSLINK_AI_READ_EXTENSION_REFRESH_PCT = 0.15;
const TRADERSLINK_AI_READ_MIN_BOUNDARY_BUFFER_PCT = 0.01;
const TRADERSLINK_AI_READ_MAX_BOUNDARY_BUFFER_PCT = 0.05;
const TRADERSLINK_AI_READ_ATR_BUFFER_MULTIPLIER = 0.2;
const TRADERSLINK_AI_READ_TICK_BUFFER_MULTIPLIER = 3;
export const MAX_AUTOMATIC_AI_READS_PER_SYMBOL_PER_NEW_YORK_DATE = 2;
const DEFAULT_TRADERSLINK_AI_READ_DAILY_COST_BUDGET_USD = 1;
const HALT_CONFIRMATION_POLL_INTERVAL_MS = 60_000;
// Nasdaq Trader is only queried during the regular 09:30-16:00 New York
// session. Missing trades outside that window are not halt evidence.
const HALT_SUSPECT_AFTER_MS = 60 * 1000;

export function isUsEquityHaltDetectionWindow(timestamp: number): boolean {
  return classifyUsEquityMarketSession(timestamp).session === "regular";
}

type WatchlistTickerMarketDataStatus = "live" | "stale" | "halted";
type WatchlistTickerHaltState = {
  status: WatchlistTickerMarketDataStatus;
  reason: string | null;
  updatedAt: number;
};
export type TradersLinkAiReadRequestedTrigger = TradersLinkAiReadCostTrigger | "automatic";

export type TradersLinkAiReadGenerationSettings = {
  enabled: boolean;
  automaticUpdatesEnabled: boolean;
  premarketEnabled: boolean;
  regularEnabled: boolean;
  postmarketEnabled: boolean;
  topRegularActivationEnabled: boolean;
};

export type TradersLinkAiReadBoundaryRefreshSettings = {
  enabled: boolean;
  maxPerTickerPerNewYorkDate: number;
};

export type TradersLinkAiReadRefreshState = TradersLinkAiReadBoundaryState;

export function getAutomaticAiReadRefreshCountForDate(
  state: TradersLinkAiReadRefreshState | null,
  timestamp: number,
): number {
  const dateKey = newYorkDateKeyForTimestamp(timestamp);
  return state?.automaticRefreshDateKey === dateKey
    ? state.automaticRefreshCount ?? 0
    : 0;
}

export function buildTradersLinkAiReadRefreshState(
  read: Pick<
    TradersLinkAiReadPayload,
    | "generatedAt"
    | "currentPrice"
    | "needsToHold"
    | "cautionBelow"
    | "breakoutContinuation"
    | "momentumFailure"
    | "mustClear"
    | "targets"
    | "downsideCheckpoints"
  >,
): TradersLinkAiReadRefreshState {
  const positivePrice = (price: number | null): number | null =>
    typeof price === "number" && Number.isFinite(price) && price > 0 ? price : null;
  const normalizeBoundary = (
    boundary: Omit<TradersLinkAiReadBoundary, "price"> & { price: number | null },
  ): TradersLinkAiReadBoundary[] => {
    const price = positivePrice(boundary.price);
    return price === null ? [] : [{ ...boundary, price }];
  };
  const primaryBoundaryCandidates: Array<
    Omit<TradersLinkAiReadBoundary, "price"> & { price: number | null }
  > = [
    { role: "needsToHold", side: "downside", impact: "hold", price: read.needsToHold.price },
    { role: "cautionBelow", side: "downside", impact: "caution", price: read.cautionBelow.price },
    { role: "momentumFailure", side: "downside", impact: "invalidates", price: read.momentumFailure.price },
    { role: "mustClear", side: "upside", impact: "improves", price: read.mustClear.price },
    { role: "breakoutContinuation", side: "upside", impact: "improves", price: read.breakoutContinuation.price },
  ];
  const primaryBoundaries = primaryBoundaryCandidates.flatMap(normalizeBoundary);
  const boundaries: TradersLinkAiReadBoundary[] = [
    ...primaryBoundaries,
    ...read.targets.flatMap((target) => normalizeBoundary({
      role: "upsideTarget" as const,
      side: "upside" as const,
      impact: "exhausts" as const,
      price: target.price,
    })),
    ...read.downsideCheckpoints.flatMap((checkpoint) => normalizeBoundary({
      role: "downsideCheckpoint" as const,
      side: "downside" as const,
      impact: "exhausts" as const,
      price: checkpoint.price,
    })),
  ];
  const upsidePrices = boundaries
    .filter((boundary) => boundary.side === "upside" && boundary.price > read.currentPrice)
    .map((boundary) => boundary.price);
  const downsidePrices = boundaries
    .filter((boundary) => boundary.side === "downside" && boundary.price < read.currentPrice)
    .map((boundary) => boundary.price);
  return {
    generatedAt: read.generatedAt,
    currentPrice: read.currentPrice,
    upperBoundary: upsidePrices.length > 0 ? Math.max(...upsidePrices) : null,
    lowerBoundary: downsidePrices.length > 0 ? Math.min(...downsidePrices) : null,
    ...(boundaries.length > 0 ? { boundaries } : {}),
  };
}

export function parseArchivedTradersLinkAiReadRefreshState(
  body: unknown,
): TradersLinkAiReadRefreshState | null {
  if (typeof body !== "string" || body.trim().length === 0) {
    return null;
  }
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const archivedLevel = (value: unknown, label: string) => {
      const candidate = value as Record<string, unknown> | undefined;
      return {
        label,
        price: typeof candidate?.price === "number" ? candidate.price : null,
        rationale: "Recovered from the published AI Read.",
      };
    };
    const breakoutContinuation = archivedLevel(parsed.breakoutContinuation, "Archived breakout continuation");
    const momentumFailure = archivedLevel(parsed.momentumFailure, "Archived momentum failure");
    const targets = Array.isArray(parsed.targets) ? parsed.targets : [];
    const downsideCheckpoints = Array.isArray(parsed.downsideCheckpoints)
      ? parsed.downsideCheckpoints
      : [];
    const archivedTargets = (values: unknown[]) => values
      .map((value) => value as Record<string, unknown>)
      .filter((value) => typeof value?.price === "number")
      .map((value) => ({
        label: typeof value.label === "string" ? value.label : "Archived target",
        price: value.price as number,
        condition: typeof value.condition === "string" ? value.condition : "Recovered from the published AI Read.",
      }));
    if (
      typeof parsed.generatedAt !== "number" ||
      !Number.isFinite(parsed.generatedAt) ||
      typeof parsed.currentPrice !== "number" ||
      !Number.isFinite(parsed.currentPrice) ||
      parsed.currentPrice <= 0
    ) {
      return null;
    }
    const recovered = buildTradersLinkAiReadRefreshState({
      generatedAt: parsed.generatedAt,
      currentPrice: parsed.currentPrice,
      needsToHold: archivedLevel(parsed.needsToHold, "Archived needs-to-hold"),
      cautionBelow: archivedLevel(parsed.cautionBelow, "Archived caution below"),
      breakoutContinuation,
      momentumFailure,
      mustClear: archivedLevel(parsed.mustClear, "Archived must clear"),
      targets: archivedTargets(targets),
      downsideCheckpoints: archivedTargets(downsideCheckpoints),
    });
    return recovered.upperBoundary !== null || recovered.lowerBoundary !== null
      ? recovered
      : null;
  } catch {
    return null;
  }
}

export function parseArchivedTradersLinkAiLifecyclePlan(
  body: unknown,
): TradersLinkAiLifecyclePlan | null {
  if (typeof body !== "string" || body.trim().length === 0) return null;
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const levelValid = (value: unknown): boolean => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
      const price = (value as Record<string, unknown>).price;
      return price === null || (
        typeof price === "number" && Number.isFinite(price) && price > 0
      );
    };
    const scenarioValid = (value: unknown): boolean => {
      if (value === null) return true;
      if (typeof value !== "object" || Array.isArray(value)) return false;
      const scenario = value as Record<string, unknown>;
      if (!["zoneLow", "zoneHigh"].every((key) =>
        typeof scenario[key] === "number" && Number.isFinite(scenario[key]) && Number(scenario[key]) > 0
      )) return false;
      return Number(scenario.zoneLow) <= Number(scenario.zoneHigh) &&
        (scenario.invalidationPrice == null || (typeof scenario.invalidationPrice === "number" && Number.isFinite(scenario.invalidationPrice) && scenario.invalidationPrice > 0 && scenario.invalidationPrice < Number(scenario.zoneHigh)));
    };
    const recovery = parsed.failureRecovery as Record<string, unknown> | null;
    const recoveryValid = recovery === null || (
      typeof recovery === "object" &&
      ["recoveryZoneLow", "recoveryZoneHigh", "firstReclaimPrice", "setupRestorePrice"].every((key) =>
        typeof recovery[key] === "number" && Number.isFinite(recovery[key]) && Number(recovery[key]) > 0
      ) &&
      Number(recovery.recoveryZoneLow) <= Number(recovery.recoveryZoneHigh) &&
      Number(recovery.recoveryZoneHigh) < Number(recovery.firstReclaimPrice) &&
      Number(recovery.firstReclaimPrice) <= Number(recovery.setupRestorePrice)
    );
    const pullbackPlans = parsed.pullbackPlans as Record<string, unknown> | null;
    if (
      parsed.version !== 3 ||
      typeof parsed.generatedAt !== "number" ||
      !Number.isFinite(parsed.generatedAt) ||
      parsed.generatedAt <= 0 ||
      typeof parsed.dataAsOf !== "number" ||
      !Number.isFinite(parsed.dataAsOf) ||
      parsed.dataAsOf <= 0 ||
      !levelValid(parsed.needsToHold) ||
      !levelValid(parsed.momentumFailure) ||
      !pullbackPlans ||
      !scenarioValid(pullbackPlans.shallow) ||
      !scenarioValid(pullbackPlans.deep) ||
      !recoveryValid
    ) {
      return null;
    }
    return parsed as unknown as TradersLinkAiLifecyclePlan;
  } catch {
    return null;
  }
}

export function decideTradersLinkAiReadRefresh(args: {
  previous: TradersLinkAiReadRefreshState | null;
  currentPrice: number;
  dataAsOf: number;
  force: boolean;
  requestedTrigger: TradersLinkAiReadRequestedTrigger;
  allowInitialGeneration?: boolean;
  atrPct?: number | null;
  tickSize?: number | null;
}): {
  shouldRefresh: boolean;
  trigger: TradersLinkAiReadCostTrigger;
  automaticRefreshRegime: string | null;
  pendingBoundaryCross?: TradersLinkAiReadPendingBoundaryCross | null;
  confirmedPriorBoundary?: {
    direction: "upper" | "lower";
    price: number;
    priorPlanGeneratedAt: number;
  };
} {
  const previous = args.previous;
  if (!previous) {
    return {
      shouldRefresh: args.force || args.allowInitialGeneration !== false,
      trigger: args.requestedTrigger === "automatic" ? "startup" : args.requestedTrigger,
      automaticRefreshRegime: null,
    };
  }
  const mappedUpsidePrices = (previous.boundaries ?? [])
    .filter((boundary) => boundary.side === "upside" && boundary.price > previous.currentPrice)
    .map((boundary) => boundary.price);
  const mappedDownsidePrices = (previous.boundaries ?? [])
    .filter((boundary) => boundary.side === "downside" && boundary.price < previous.currentPrice)
    .map((boundary) => boundary.price);
  const effectiveUpperBoundary = previous.upperBoundary ??
    (mappedUpsidePrices.length > 0 ? Math.max(...mappedUpsidePrices) : null);
  const effectiveLowerBoundary = previous.lowerBoundary ??
    (mappedDownsidePrices.length > 0 ? Math.min(...mappedDownsidePrices) : null);
  const extensionBoundary = previous.currentPrice * (1 + TRADERSLINK_AI_READ_EXTENSION_REFRESH_PCT);
  const crossedExtensionBoundary =
    effectiveUpperBoundary === null && args.currentPrice >= extensionBoundary;
  const crossedUpperBoundary =
    (effectiveUpperBoundary !== null && args.currentPrice > effectiveUpperBoundary) ||
    crossedExtensionBoundary;
  const crossedLowerBoundary = effectiveLowerBoundary !== null &&
    args.currentPrice < effectiveLowerBoundary;
  const crossedAnalysisBoundary = crossedUpperBoundary || crossedLowerBoundary;
  if (args.force) {
    const direction = crossedUpperBoundary ? "upper" : crossedLowerBoundary ? "lower" : null;
    const boundary = direction === "upper"
      ? effectiveUpperBoundary ?? extensionBoundary
      : direction === "lower"
        ? effectiveLowerBoundary
        : null;
    return {
      shouldRefresh: true,
      trigger: args.requestedTrigger === "automatic" ? "boundary_cross" : args.requestedTrigger,
      automaticRefreshRegime: null,
      ...(direction && boundary !== null
        ? {
            confirmedPriorBoundary: {
              direction,
              price: boundary,
              priorPlanGeneratedAt: previous.generatedAt,
            },
          }
        : {}),
    };
  }
  const trigger: TradersLinkAiReadCostTrigger = args.requestedTrigger === "automatic"
    ? crossedAnalysisBoundary
      ? "boundary_cross"
      : "scheduled"
    : args.requestedTrigger;
  const automaticRefreshRegime = args.requestedTrigger === "automatic" &&
    crossedAnalysisBoundary
    ? crossedUpperBoundary
      ? crossedExtensionBoundary && effectiveUpperBoundary === null
        ? `extension:upper:${Number(extensionBoundary.toFixed(extensionBoundary < 1 ? 4 : 2))}`
        : `upper:${effectiveUpperBoundary ?? "none"}`
      : `lower:${effectiveLowerBoundary ?? "none"}`
    : null;
  const alreadyServedSameRegime =
    automaticRefreshRegime !== null &&
    previous.lastAutomaticRefreshRegime === automaticRefreshRegime;
  if (!crossedAnalysisBoundary || automaticRefreshRegime === null) {
    return {
      shouldRefresh: false,
      trigger,
      automaticRefreshRegime: null,
      ...(previous.pendingAutomaticBoundaryCross
        ? { pendingBoundaryCross: null }
        : {}),
    };
  }
  if (alreadyServedSameRegime) {
    return {
      shouldRefresh: false,
      trigger,
      automaticRefreshRegime,
      ...(previous.pendingAutomaticBoundaryCross
        ? { pendingBoundaryCross: null }
        : {}),
    };
  }

  const direction = crossedUpperBoundary ? "upper" : "lower";
  const boundary = direction === "upper"
    ? effectiveUpperBoundary ?? extensionBoundary
    : effectiveLowerBoundary!;
  const isExtensionRefresh = crossedExtensionBoundary && effectiveUpperBoundary === null;
  const atrComponent = typeof args.atrPct === "number" &&
    Number.isFinite(args.atrPct) && args.atrPct > 0
    ? args.atrPct * TRADERSLINK_AI_READ_ATR_BUFFER_MULTIPLIER
    : 0;
  const tickComponent = typeof args.tickSize === "number" &&
    Number.isFinite(args.tickSize) && args.tickSize > 0
    ? args.tickSize / boundary * TRADERSLINK_AI_READ_TICK_BUFFER_MULTIPLIER
    : 0;
  const confirmationBufferPct = Math.min(
    TRADERSLINK_AI_READ_MAX_BOUNDARY_BUFFER_PCT,
    Math.max(TRADERSLINK_AI_READ_MIN_BOUNDARY_BUFFER_PCT, atrComponent, tickComponent),
  );
  const excursionPct = Math.abs(args.currentPrice - boundary) / boundary;
  const existingPending = previous.pendingAutomaticBoundaryCross?.regime === automaticRefreshRegime
    ? previous.pendingAutomaticBoundaryCross
    : null;
  const isNewObservation = !existingPending || args.dataAsOf > existingPending.lastObservedAt;
  const pendingBoundaryCross: TradersLinkAiReadPendingBoundaryCross = {
    regime: automaticRefreshRegime,
    direction,
    boundary,
    firstObservedAt: existingPending?.firstObservedAt ?? args.dataAsOf,
    lastObservedAt: isNewObservation ? args.dataAsOf : existingPending!.lastObservedAt,
    observationCount: existingPending
      ? existingPending.observationCount + (isNewObservation ? 1 : 0)
      : 1,
    furthestPrice: direction === "upper"
      ? Math.max(existingPending?.furthestPrice ?? args.currentPrice, args.currentPrice)
      : Math.min(existingPending?.furthestPrice ?? args.currentPrice, args.currentPrice),
    confirmationBufferPct: existingPending?.confirmationBufferPct ?? confirmationBufferPct,
  };
  const sustainedOutside =
    pendingBoundaryCross.observationCount >= 2 &&
    pendingBoundaryCross.lastObservedAt - pendingBoundaryCross.firstObservedAt >=
      TRADERSLINK_AI_READ_BOUNDARY_CONFIRMATION_MS;
  const materiallyOutside = excursionPct >= pendingBoundaryCross.confirmationBufferPct;
  const confirmed = sustainedOutside || (!isExtensionRefresh && materiallyOutside);
  return {
    shouldRefresh: confirmed,
    trigger,
    automaticRefreshRegime,
    pendingBoundaryCross: confirmed ? null : pendingBoundaryCross,
    ...(confirmed
      ? {
          confirmedPriorBoundary: {
            direction,
            price: boundary,
            priorPlanGeneratedAt: previous.generatedAt,
          },
        }
      : {}),
  };
}

export function decideTradersLinkAiReadActivationSchedule(
  previous: TradersLinkAiReadRefreshState | null,
): {
  force: boolean;
  trigger: TradersLinkAiReadRequestedTrigger;
} {
  return previous
    ? { force: false, trigger: "automatic" }
    : { force: true, trigger: "activation" };
}

export type ManualWatchlistAutoCleanReadInput = {
  symbol: string;
  currentPrice: string;
  ladderText: string;
  aiPromptNotes?: string;
};

export type ManualWatchlistHistoricalLookbacks = {
  daily: number;
  "4h": number;
  "5m": number;
};

type PriorRegularCloseReference = {
  price: number;
  source: string;
};

export type ManualWatchlistActivationInput = {
  generateAnalysis?: boolean;
  traderNotes?: string;
  symbol: string;
  note?: string;
  watchlistGroup?: WatchlistGroup;
  source?: "manual" | "auto";
  autoSession?: "premarket" | "regular" | "postmarket";
  selectionPrice?: number;
  selectionGainPct?: number;
  reuseExistingSameDayContext?: boolean;
  preservedActivatedAt?: number;
  /** Internal snapshot; public admission methods always replace caller input. */
  aiReadAdmission?: WatchlistEntry["aiReadAdmission"];
};

export type ManualWatchlistDeactivationSource = "manual" | "auto" | "clear";

export const MANUAL_WATCHLIST_AUTO_READMISSION_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export function getManualWatchlistAutoReadmissionBlockedUntil(
  entry: Pick<WatchlistEntry, "manualDeactivatedAt"> | undefined,
  now: number,
): number | null {
  const manualDeactivatedAt = entry?.manualDeactivatedAt;
  if (typeof manualDeactivatedAt !== "number" || !Number.isFinite(manualDeactivatedAt)) {
    return null;
  }
  const blockedUntil = manualDeactivatedAt + MANUAL_WATCHLIST_AUTO_READMISSION_COOLDOWN_MS;
  return now < blockedUntil ? blockedUntil : null;
}

function isSameNewYorkTradingDate(left: number | undefined, right: number): boolean {
  return typeof left === "number" &&
    newYorkDateKeyForTimestamp(left) === newYorkDateKeyForTimestamp(right);
}

function watchlistTagsForActivation(input: ManualWatchlistActivationInput): string[] {
  if (input.source !== "auto") {
    return ["manual"];
  }
  return [...new Set([
    "auto",
    input.autoSession === "postmarket" ? "auto-postmarket" : "auto-main",
    `auto-${input.autoSession ?? "regular"}`,
  ])];
}

function watchlistGroupForActivation(input: ManualWatchlistActivationInput): WatchlistGroup {
  if (
    input.watchlistGroup === "top_regular" ||
    input.watchlistGroup === "main" ||
    input.watchlistGroup === "postmarket" || input.watchlistGroup === "general" || input.watchlistGroup === "private" || input.watchlistGroup === "swings" || isTopWatchesGroup(input.watchlistGroup)
  ) {
    return input.watchlistGroup;
  }
  return input.autoSession === "postmarket" ? "postmarket" : "main";
}

const AUTO_REACTIVATION_AI_CONTEXT_MAX_PRICE_DRIFT_PCT = 15;

function autoSessionFromEntry(entry: WatchlistEntry): ManualWatchlistActivationInput["autoSession"] | null {
  if (entry.tags.includes("auto-premarket")) return "premarket";
  if (entry.tags.includes("auto-regular")) return "regular";
  if (entry.tags.includes("auto-postmarket")) return "postmarket";
  return null;
}

function shouldReuseSameDayActivationContext(input: {
  entry: WatchlistEntry | undefined;
  activation: ManualWatchlistActivationInput;
  now: number;
}): boolean {
  const { entry, activation, now } = input;
  if (
    !entry ||
    entry.active ||
    !entry.discordThreadId ||
    !isSameNewYorkTradingDate(entry.activatedAt, now)
  ) {
    return false;
  }
  if (activation.source !== "auto") return true;

  const priorSession = autoSessionFromEntry(entry);
  if (priorSession && activation.autoSession && priorSession !== activation.autoSession) {
    return false;
  }
  const priorWasPostmarket = entry.tags.includes("auto-postmarket");
  const nextIsPostmarket = activation.autoSession === "postmarket";
  if (priorWasPostmarket !== nextIsPostmarket) return false;

  const boundaryState = entry.tradersLinkAiReadBoundaryState;
  if (
    boundaryState &&
    !isSameNewYorkTradingDate(boundaryState.generatedAt, now)
  ) {
    return false;
  }
  const selectionPrice = typeof activation.selectionPrice === "number" &&
    Number.isFinite(activation.selectionPrice) &&
    activation.selectionPrice > 0
    ? activation.selectionPrice
    : null;
  const referencePrice = boundaryState?.currentPrice ?? entry.lastPrice ?? null;
  if (selectionPrice === null || referencePrice === null || referencePrice <= 0) {
    return true;
  }
  const priceDriftPct = Math.abs(selectionPrice - referencePrice) / referencePrice * 100;
  if (priceDriftPct > AUTO_REACTIVATION_AI_CONTEXT_MAX_PRICE_DRIFT_PCT) {
    return false;
  }
  if (
    boundaryState?.lowerBoundary &&
    selectionPrice < boundaryState.lowerBoundary * 0.98
  ) {
    return false;
  }
  if (
    boundaryState?.upperBoundary &&
    selectionPrice > boundaryState.upperBoundary * 1.02
  ) {
    return false;
  }
  return true;
}

export type ManualWatchlistRuntimeHealth = {
  isStarted: boolean;
  pendingActivationCount: number;
  liveTraderReadCardVisible: boolean;
  potentialGainCardVisible: boolean;
  failureRecoveryVisible: boolean;
  watchlistLifecycleLabelsVisible: boolean;
  reversalWatchlistVisible: boolean;
  topRegularWatchlistVisible: boolean;
  tradersLinkAiReadGenerationSettings: TradersLinkAiReadGenerationSettings;
  tradersLinkAiReadBoundaryRefreshSettings: TradersLinkAiReadBoundaryRefreshSettings;
  tradersLinkAiReadGenerationAvailability: {
    allowed: boolean;
    session: "premarket" | "regular" | "postmarket" | "closed";
    reason: string | null;
  };
  lifecycleCounts: Record<WatchlistLifecycleState, number>;
  lastPriceUpdateAt: number | null;
  lastPriceUpdateSymbol: string | null;
  lastThreadPostAt: number | null;
  lastThreadPostSymbol: string | null;
  lastThreadPostKind: LiveThreadPostKind | null;
  lastDeliveryFailureAt: number | null;
  lastDeliveryFailureSymbol: string | null;
  lastDeliveryFailureMessage: string | null;
  stuckActivations: ManualWatchlistStuckActivation[];
  providerHealth: ManualWatchlistProviderHealth;
  aiCommentary: ManualWatchlistAiCommentaryHealth;
};

export type ManualWatchlistAiCommentaryHealth = {
  serviceAvailable: boolean;
  generatedCount: number;
  failedCount: number;
  lastGeneratedAt: number | null;
  lastGeneratedSymbol: string | null;
  lastGeneratedModel: string | null;
  lastFailedAt: number | null;
  lastFailedSymbol: string | null;
  lastFailureMessage: string | null;
  route: "symbol_recaps_and_live_alert_ai_reads";
};

export type ManualWatchlistProviderHealth = {
  priceFeedStatus: "live" | "stale" | "waiting" | "closed";
  lastPriceAgeMs: number | null;
  lastPriceSymbol: string | null;
  discordStatus: "ready" | "recent_failure" | "waiting";
  lastPostAgeMs: number | null;
  historicalDataStatus: "active" | "waiting" | "degraded";
  pendingActivationCount: number;
  stuckActivationCount: number;
  seedStats: ManualWatchlistLevelSeedStats;
  startupCache: ManualWatchlistStartupCacheHealth;
  restartReadiness: ManualWatchlistRestartReadiness[];
  notes: string[];
};

export type ManualWatchlistStartupCacheHealth = {
  enabled: boolean;
  warmingSymbols: string[];
  restoredSymbols: Array<{
    symbol: string;
    restoredAt: number;
    ageMs: number;
  }>;
  blockedSnapshotSymbols: Array<{
    symbol: string;
    reason: string;
  }>;
  discordSnapshotPolicy: "fresh_candles_required";
};

export type ManualWatchlistLevelSeedStats = {
  attempts: number;
  successes: number;
  failures: number;
  timeouts: number;
  inFlight: number;
  averageDurationMs: number | null;
  lastDurationMs: number | null;
  lastSymbol: string | null;
  lastStartedAt: number | null;
  lastCompletedAt: number | null;
  lastError: string | null;
};

export type ManualWatchlistRestartReadiness = {
  symbol: string;
  lifecycle: WatchlistLifecycleState;
  levelStatus: "ready" | "seeding" | "waiting" | "failed";
  priceStatus: "fresh" | "stale" | "waiting" | "closed";
  discordStatus: "ready" | "missing_thread";
  operationStatus: string | null;
  lastError: string | null;
  lastPriceAgeMs: number | null;
  lastLevelPostAgeMs: number | null;
  reason: string;
};

export type ManualWatchlistStuckActivation = {
  symbol: string;
  threadId: string | null;
  activatedAt: number | null;
  stuckForMs: number;
  reason: string;
};

function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

function finitePositiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function resolvePriorRegularCloseReference(
  preview: StockContextPreview,
): PriorRegularCloseReference | null {
  const yahooPreviousClose = finitePositiveNumber(preview.yahoo?.quote?.regularMarketPreviousClose);
  if (yahooPreviousClose !== null) {
    return { price: yahooPreviousClose, source: "Yahoo regular close" };
  }

  const finnhubPreviousClose = finitePositiveNumber(preview.quote?.pc);
  if (finnhubPreviousClose !== null) {
    return { price: finnhubPreviousClose, source: "Finnhub regular close" };
  }

  return null;
}

const LEGACY_WATCHLIST_READ_ENABLED = false;

function resolveInitialLiveTraderReadCardVisible(): boolean {
  const raw = process.env.TRADERSLINK_WATCHLIST_TRADER_READ_VISIBLE?.trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "no" && raw !== "off";
}

function resolveInitialPotentialGainCardVisible(): boolean {
  const raw = process.env.TRADERSLINK_WATCHLIST_POTENTIAL_GAIN_VISIBLE?.trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "no" && raw !== "off";
}

const NEW_YORK_TIMEZONE = "America/New_York";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const newYorkDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: NEW_YORK_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function newYorkParts(timestamp: number): {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = newYorkDateFormatter.formatToParts(new Date(timestamp));
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const year = Number(byType.year);
  const month = Number(byType.month);
  const day = Number(byType.day);
  const hour = Number(byType.hour);
  const minute = Number(byType.minute);
  const second = Number(byType.second);

  return {
    dateKey: `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day
      .toString()
      .padStart(2, "0")}`,
    year,
    month,
    day,
    hour,
    minute,
    second,
  };
}

function wallClockAsUtc(year: number, month: number, day: number, hour: number, minute: number, second = 0): number {
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

function newYorkWallClockTimestamp(dateKey: string, hour: number, minute: number): number {
  const [yearRaw, monthRaw, dayRaw] = dateKey.split("-").map(Number);
  const year = yearRaw ?? 0;
  const month = monthRaw ?? 1;
  const day = dayRaw ?? 1;
  const targetWallClock = wallClockAsUtc(year, month, day, hour, minute);
  let guess = targetWallClock;

  for (let index = 0; index < 4; index += 1) {
    const parts = newYorkParts(guess);
    const observedWallClock = wallClockAsUtc(
      parts.year,
      parts.month,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const delta = targetWallClock - observedWallClock;
    guess += delta;
    if (delta === 0) {
      break;
    }
  }

  return guess;
}

function shiftDateKey(dateKey: string, days: number): string {
  const timestamp = Date.parse(`${dateKey}T12:00:00.000Z`);
  return new Date(timestamp + days * ONE_DAY_MS).toISOString().slice(0, 10);
}

export function resolveEodhdConfirmedLevelRequestEndTimeMs(
  timeframe: CandleTimeframe,
  nowMs: number = Date.now(),
): number | undefined {
  const currentNewYorkDateKey = newYorkParts(nowMs).dateKey;

  if (timeframe === "daily") {
    const previousNewYorkDateKey = shiftDateKey(currentNewYorkDateKey, -1);
    return Date.parse(`${previousNewYorkDateKey}T12:00:00.000Z`);
  }

  if (timeframe === "4h") {
    return newYorkWallClockTimestamp(currentNewYorkDateKey, 0, 0);
  }

  return undefined;
}

function isTechnicalContextDisplayReady(context: TechnicalContext): boolean {
  return (
    context.confidence !== "unavailable" &&
    context.vwap !== null &&
    context.ema9 !== null &&
    context.ema20 !== null &&
    context.aboveVwap !== null &&
    context.aboveEma9 !== null &&
    context.aboveEma20 !== null
  );
}

function technicalContextDataQualityFlags(flags: string[], candleCount: number): string[] {
  return candleCount > 0 ? flags.filter((flag) => !flag.startsWith("5m:")) : flags;
}

function bucketCandleTimestamp(timestamp: number, bucketMs: number): number {
  return Math.floor(timestamp / bucketMs) * bucketMs;
}

function isValidPullbackCandle(candle: Candle): boolean {
  return (
    Number.isFinite(candle.timestamp) &&
    Number.isFinite(candle.open) &&
    Number.isFinite(candle.high) &&
    Number.isFinite(candle.low) &&
    Number.isFinite(candle.close) &&
    Number.isFinite(candle.volume) &&
    candle.open > 0 &&
    candle.high > 0 &&
    candle.low > 0 &&
    candle.close > 0 &&
    candle.volume >= 0 &&
    candle.high >= candle.low &&
    candle.high >= candle.open &&
    candle.high >= candle.close &&
    candle.low <= candle.open &&
    candle.low <= candle.close
  );
}

function normalizePullbackCandles(candles: readonly Candle[]): Candle[] {
  const byTimestamp = new Map<number, Candle>();

  for (const candle of candles) {
    if (!isValidPullbackCandle(candle)) {
      continue;
    }

    const normalized = {
      ...candle,
      volume: Math.max(0, Math.round(candle.volume)),
    };
    const existing = byTimestamp.get(candle.timestamp);
    if (!existing || normalized.volume >= existing.volume) {
      byTimestamp.set(candle.timestamp, normalized);
    }
  }

  return [...byTimestamp.values()].sort((left, right) => left.timestamp - right.timestamp);
}

const TRADE_SETUP_FIVE_MINUTE_MS = 5 * 60 * 1000;
const TRADE_SETUP_FOUR_HOUR_BAR_COUNT = 48;

function completedFiveMinuteCandles(candles: Candle[], evaluatedAt: number): Candle[] {
  return normalizePullbackCandles(candles)
    .filter((candle) => candle.timestamp + TRADE_SETUP_FIVE_MINUTE_MS <= evaluatedAt);
}

function regularSessionCandlesForEvaluation(candles: Candle[], evaluatedAt: number): Candle[] {
  const evaluationDate = newYorkParts(evaluatedAt).dateKey;
  return candles.filter((candle) => {
    const parts = newYorkParts(candle.timestamp);
    const minutes = parts.hour * 60 + parts.minute;
    return parts.dateKey === evaluationDate && minutes >= 9 * 60 + 30 && minutes < 16 * 60;
  });
}

function aggregateTradeSetupFourHourBucket(candles: Candle[]): Candle {
  return {
    timestamp: candles[0]!.timestamp,
    open: candles[0]!.open,
    high: Math.max(...candles.map((candle) => candle.high)),
    low: Math.min(...candles.map((candle) => candle.low)),
    close: candles.at(-1)!.close,
    volume: candles.reduce((sum, candle) => sum + candle.volume, 0),
  };
}

export function buildLiveTradeSetupSeriesMap(params: {
  baseSeriesMap: Record<CandleTimeframe, CandleProviderResponse>;
  fiveMinuteCandles: Candle[];
  evaluatedAt: number;
}): Record<CandleTimeframe, CandleProviderResponse> {
  const completedFiveMinute = completedFiveMinuteCandles(
    params.fiveMinuteCandles,
    params.evaluatedAt,
  );
  const fiveMinuteBase = params.baseSeriesMap["5m"];
  const liveFiveMinute: CandleProviderResponse = {
    ...fiveMinuteBase,
    candles: completedFiveMinute.slice(-fiveMinuteBase.requestedLookbackBars),
    actualBarsReturned: Math.min(completedFiveMinute.length, fiveMinuteBase.requestedLookbackBars),
    fetchEndTimestamp: params.evaluatedAt,
    requestedEndTimestamp: params.evaluatedAt,
    completenessStatus: completedFiveMinute.length > 0 ? "complete" : "empty",
    stale: completedFiveMinute.length === 0,
    providerMetadata: {
      ...fiveMinuteBase.providerMetadata,
      tradeSetupCompletedFiveMinuteOnly: true,
    },
  };
  const currentRegularSession = regularSessionCandlesForEvaluation(
    liveFiveMinute.candles,
    params.evaluatedAt,
  );
  if (currentRegularSession.length === 0) {
    return {
      ...params.baseSeriesMap,
      "5m": liveFiveMinute,
    };
  }

  const partialFourHourCandles: Candle[] = [];
  for (let index = 0; index < currentRegularSession.length; index += TRADE_SETUP_FOUR_HOUR_BAR_COUNT) {
    partialFourHourCandles.push(
      aggregateTradeSetupFourHourBucket(
        currentRegularSession.slice(index, index + TRADE_SETUP_FOUR_HOUR_BAR_COUNT),
      ),
    );
  }
  const evaluationDate = newYorkParts(params.evaluatedAt).dateKey;
  const fourHourBase = params.baseSeriesMap["4h"];
  const priorFourHourCandles = fourHourBase.candles.filter((candle) => {
    const parts = newYorkParts(candle.timestamp);
    const minutes = parts.hour * 60 + parts.minute;
    return parts.dateKey !== evaluationDate || minutes < 9 * 60 + 30 || minutes >= 16 * 60;
  });
  const combinedFourHourCandles = [
    ...priorFourHourCandles,
    ...partialFourHourCandles,
  ]
    .sort((left, right) => left.timestamp - right.timestamp)
    .slice(-fourHourBase.requestedLookbackBars);
  const liveFourHour: CandleProviderResponse = {
    ...fourHourBase,
    candles: combinedFourHourCandles,
    actualBarsReturned: combinedFourHourCandles.length,
    fetchEndTimestamp: params.evaluatedAt,
    requestedEndTimestamp: params.evaluatedAt,
    completenessStatus: "partial",
    stale: false,
    providerMetadata: {
      ...fourHourBase.providerMetadata,
      tradeSetupCausalFourHourFromCompletedFiveMinute: true,
      tradeSetupCausalFourHourSourceBars: currentRegularSession.length,
    },
  };

  return {
    ...params.baseSeriesMap,
    "4h": liveFourHour,
    "5m": liveFiveMinute,
  };
}

function aggregateCandlesToFiveMinute(candles: Candle[]): Candle[] {
  const byBucket = new Map<number, Candle>();

  for (const candle of normalizePullbackCandles(candles)) {
    const timestamp = bucketCandleTimestamp(candle.timestamp, 5 * 60 * 1000);
    const existing = byBucket.get(timestamp);
    if (!existing) {
      byBucket.set(timestamp, {
        timestamp,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: Math.max(0, Math.round(candle.volume)),
      });
      continue;
    }

    existing.high = Math.max(existing.high, candle.high);
    existing.low = Math.min(existing.low, candle.low);
    existing.close = candle.close;
    existing.volume += Math.max(0, Math.round(candle.volume));
  }

  return [...byBucket.values()].sort((left, right) => left.timestamp - right.timestamp);
}

function latestPullbackCandle(candles: Candle[]): Candle | null {
  return normalizePullbackCandles(candles).at(-1) ?? null;
}

function mergeWebsiteSpecialLevels(
  base: LevelEngineOutput["specialLevels"] | undefined,
  live: LevelEngineOutput["specialLevels"] | undefined,
): LevelEngineOutput["specialLevels"] | undefined {
  const merged: LevelEngineOutput["specialLevels"] = { ...(base ?? {}) };
  for (const [key, value] of Object.entries(live ?? {})) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      (merged as Record<string, number>)[key] = value;
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

function hasUsableRecentPullbackCandles(candles: Candle[], endTimeMs: number): boolean {
  const latest = latestPullbackCandle(candles);
  return Boolean(
    latest &&
      endTimeMs - latest.timestamp <= PULLBACK_READ_MAX_LATEST_CANDLE_AGE_MS &&
      latest.timestamp - endTimeMs <= PULLBACK_READ_MAX_FUTURE_CANDLE_SKEW_MS,
  );
}

function volumeLabelForRatio(params: {
  relativeVolumeRatio: number;
  latestVolume: number;
  previousVolume: number | undefined;
}): LiveWatchlistPullbackVolumeRead["label"] {
  const fading = params.previousVolume !== undefined && params.latestVolume <= params.previousVolume * 0.75;
  return fading && params.relativeVolumeRatio < 1.2
    ? "fading"
    : params.relativeVolumeRatio >= 2
      ? "strong"
      : params.relativeVolumeRatio >= 1.4
        ? "expanding"
        : params.relativeVolumeRatio < 0.75
          ? "thin"
          : "normal";
}

function buildPullbackVolumeRead(
  candles: Candle[],
  options: {
    nowMs?: number;
    timeframeMs?: number;
    minPartialElapsedMs?: number;
    minBaselineBars?: number;
  } = {},
): LiveWatchlistPullbackVolumeRead {
  const sorted = normalizePullbackCandles(candles);
  const latest = sorted.at(-1);
  const timeframeMs = Math.max(1, options.timeframeMs ?? 5 * 60 * 1000);
  const minPartialElapsedMs = Math.max(1, options.minPartialElapsedMs ?? 60 * 1000);
  const minBaselineBars = Math.max(1, options.minBaselineBars ?? 10);
  const baselineCandles = sorted
    .slice(0, -1)
    .slice(-20)
    .filter((candle) => Number.isFinite(candle.volume) && candle.volume > 0);
  const baseline = baselineCandles.map((candle) => candle.volume);

  if (!latest || !Number.isFinite(latest.volume) || latest.volume <= 0) {
    return {
      label: "unknown",
      currentVolume: null,
      averageVolume: null,
      relativeVolumeRatio: null,
      reason: "latest 5m volume missing",
    };
  }

  if (baseline.length < minBaselineBars) {
    return {
      label: "unknown",
      currentVolume: Math.round(latest.volume),
      averageVolume: null,
      relativeVolumeRatio: null,
      reason: "not enough recent 5m volume baseline",
    };
  }

  const previousBaselineCandle = baselineCandles.at(-1);
  if (
    previousBaselineCandle &&
    latest.timestamp - previousBaselineCandle.timestamp > timeframeMs * 3
  ) {
    return {
      label: "unknown",
      currentVolume: Math.round(latest.volume),
      averageVolume: null,
      relativeVolumeRatio: null,
      reason: "recent 5m volume baseline is stale",
    };
  }

  const averageVolume = baseline.reduce((sum, volume) => sum + volume, 0) / baseline.length;
  const rawRelativeVolumeRatio = latest.volume / Math.max(averageVolume, 1);
  const previousVolume = baseline.at(-1);
  const nowMs = options.nowMs;
  const latestAgeMs = typeof nowMs === "number" && Number.isFinite(nowMs)
    ? nowMs - latest.timestamp
    : null;
  if (latestAgeMs !== null && latestAgeMs < 0) {
    return {
      label: "unknown",
      currentVolume: Math.round(latest.volume),
      averageVolume: Math.round(averageVolume),
      relativeVolumeRatio: null,
      rawRelativeVolumeRatio: Number(rawRelativeVolumeRatio.toFixed(4)),
      projectedVolume: null,
      partial: true,
      reason: "latest 5m candle timestamp is ahead of request time",
    };
  }
  const partial = latestAgeMs !== null && latestAgeMs >= 0 && latestAgeMs < timeframeMs;

  if (partial && latestAgeMs < minPartialElapsedMs) {
    return {
      label: "unknown",
      currentVolume: Math.round(latest.volume),
      averageVolume: Math.round(averageVolume),
      relativeVolumeRatio: null,
      rawRelativeVolumeRatio: Number(rawRelativeVolumeRatio.toFixed(4)),
      projectedVolume: null,
      partial: true,
      reason: "forming 5m candle is too young for a reliable volume read",
    };
  }

  const projectedVolume = partial
    ? latest.volume / Math.max(latestAgeMs! / timeframeMs, minPartialElapsedMs / timeframeMs)
    : null;
  const labelVolume = projectedVolume ?? latest.volume;
  const relativeVolumeRatio = labelVolume / Math.max(averageVolume, 1);
  const label = volumeLabelForRatio({
    relativeVolumeRatio,
    latestVolume: labelVolume,
    previousVolume,
  });

  return {
    label,
    currentVolume: Math.round(latest.volume),
    averageVolume: Math.round(averageVolume),
    relativeVolumeRatio: Number(relativeVolumeRatio.toFixed(4)),
    rawRelativeVolumeRatio: Number(rawRelativeVolumeRatio.toFixed(4)),
    projectedVolume: projectedVolume === null ? null : Math.round(projectedVolume),
    partial,
    reason: partial
      ? `forming 5m volume is pacing at ${relativeVolumeRatio.toFixed(2)}x recent average`
      : `latest 5m volume is ${relativeVolumeRatio.toFixed(2)}x recent average`,
  };
}

function isAbortLikeError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return error.name === "AbortError" || /aborted/i.test(error.message);
}

function isEpochTimestamp(timestamp: number): boolean {
  return Number.isFinite(timestamp) && timestamp > 1_000_000_000_000;
}

type ActiveLevelSnapshotState = {
  lastSnapshot: string;
  highestResistance: number | null;
  lowestSupport: number | null;
  referencePrice: number | null;
  displayedSupportZones?: LevelSnapshotDisplayZone[];
  displayedResistanceZones?: LevelSnapshotDisplayZone[];
  lastRefreshTriggerResistance: number | null;
  lastRefreshTriggerSupport: number | null;
  lastRefreshTimestamp: number | null;
  lastExtensionPostKey: string | null;
  lastExtensionPostTimestamp: number | null;
  extensionPostInFlightKey: string | null;
  lastClearedResistance?: number | null;
  lastClearedSupport?: number | null;
  lastLevelClearTimestamp?: number | null;
};

type YahooCurrentSessionRangeFallback = {
  low: number;
  high: number;
  dailyCandles: Candle[];
  observedAt: number;
  sameDayProvider: string;
  dailyProvider: string;
};

const LEVEL_REFRESH_THRESHOLD_PCT = 0.01;
const LEVEL_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const INITIAL_SNAPSHOT_RETRY_DELAY_MS = 1000;
const SNAPSHOT_PRICE_TOLERANCE_PCT = 0.001;
const SNAPSHOT_PRICE_TOLERANCE_ABSOLUTE = 0.001;
const SNAPSHOT_DISPLAY_COMPACTION_PCT = 0.0075;
const SNAPSHOT_DISPLAY_COMPACTION_ABSOLUTE = 0.01;
const SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT = 0.5;
// The level ranker keeps a wider forward map for active small-cap names so a
// real higher-timeframe cap can anchor continuation checkpoints. Keep the
// snapshot filter consistent with that map; otherwise the cap is discarded
// before addSnapshotContinuationResistanceMap can fill the gap beneath it.
const ACTIVE_TRADER_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT = 1.25;
const ACTIVE_TRADER_SNAPSHOT_FORWARD_RESISTANCE_MAX_PRICE = 15;
const LOW_PRICE_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT = 1;
const SNAPSHOT_FULL_LOW_PRICE_COVERAGE_AT = 2;
const SNAPSHOT_BASE_COVERAGE_AT = 3;
const SNAPSHOT_CONTINUATION_MAP_MIN_GAP_PCT = 0.18;
const SNAPSHOT_CONTINUATION_MAP_TARGET_PCT = 0.55;
const SNAPSHOT_CONTINUATION_MAP_MIN_STEP_PCT = 0.03;
const SNAPSHOT_CONTINUATION_MAP_MIN_PATH_LEVELS = 5;
const SNAPSHOT_CONTINUATION_MAP_MIN_SUPPLEMENTAL_PRICE = 10;
const SNAPSHOT_CONTINUATION_MAP_MAX_LEVELS = 4;
const SNAPSHOT_CONTINUATION_MAP_MAX_CURRENT_PRICE = 50;
const SNAPSHOT_CROSSED_RESISTANCE_SUPPORT_FLIP_MAX_DISTANCE_PCT = 0.3;
const EXTENSION_LIVE_REFERENCE_MAX_AGE_MS = 30 * 60 * 1000;
const SYMBOL_RECAP_COOLDOWN_MS = 60 * 60 * 1000;
const AI_SIGNAL_COMMENTARY_COOLDOWN_MS = 10 * 60 * 1000;
const AI_SIGNAL_COMMENTARY_MAX_DELIVERY_LAG_MS = 8 * 1000;
const RECAP_AFTER_STORY_MIN_GAP_MS = 3 * 60 * 1000;
const CONTINUITY_UPDATE_COOLDOWN_MS = 5 * 60 * 1000;
const CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS = 12 * 60 * 1000;
const CONTINUITY_EXACT_MESSAGE_COOLDOWN_MS = 20 * 60 * 1000;
const CONTINUITY_AFTER_STORY_MIN_GAP_MS = 3 * 60 * 1000;
const FOLLOW_THROUGH_UPDATE_REPEAT_COOLDOWN_MS = 5 * 60 * 1000;
const FOLLOW_THROUGH_STATE_UPDATE_COOLDOWN_MS = 4 * 60 * 1000;
const OPTIONAL_LIVE_POST_WINDOW_MS = 15 * 60 * 1000;
const NARRATION_BURST_WINDOW_MS = 90 * 1000;
const NARRATION_RECAP_BURST_WINDOW_MS = 75 * 1000;
const DELIVERY_FAILURE_BACKOFF_MS = 2 * 60 * 1000;
const OPTIONAL_POST_SETTLE_DELAY_MS = 250;
const OPTIONAL_POST_CRITICAL_PREEMPT_WINDOW_MS = 1500;
const MARKET_STRUCTURE_STANDALONE_POST_DELAY_MS = 2500;
const MARKET_STRUCTURE_STANDALONE_TESTING_POST_DELAY_MS = 500;
const MARKET_STRUCTURE_STANDALONE_RETRY_DELAY_MS = 10 * 1000;
const MARKET_STRUCTURE_STANDALONE_REPEAT_COOLDOWN_MS = 30 * 60 * 1000;
const MARKET_STRUCTURE_STANDALONE_TESTING_REPEAT_COOLDOWN_MS = 5 * 60 * 1000;
const LEVEL_SEED_TIMEOUT_MS = 90 * 1000;
const QUEUED_ACTIVATION_SEED_GRACE_TIMEOUT_MS = 3 * 60 * 1000;
const ACTIVATION_AUTO_RETRY_DELAY_MS = 90 * 1000;
const ACTIVATION_MAX_AUTO_RETRIES = 1;
const ACTIVATION_STUCK_WARNING_MS = 2 * 60 * 1000;
const ACTIVATION_WATCHDOG_INTERVAL_MS = 15 * 1000;
const PRICE_UPDATE_PERSIST_INTERVAL_MS = 5 * 1000;
// Legacy provider cadence only. Alpaca already coalesces eligible trades at the
// gateway; its event publications use the existing serialized/latest-wins outbox
// instead of discarding fifteen seconds of price updates.
const WEBSITE_TICKER_DATA_PUBLISH_INTERVAL_MS = 15 * 1000;
const WEBSITE_TECHNICAL_CONTEXT_PUBLISH_INTERVAL_MS = 30 * 1000;
const WEBSITE_PULLBACK_READ_PUBLISH_INTERVAL_MS = 5 * 60 * 1000;
const PRIOR_REGULAR_CLOSE_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const PULLBACK_READ_INTRADAY_POLL_INTERVAL_MS = 60 * 1000;
const PULLBACK_READ_1M_LOOKBACK_BARS = 120;
const PULLBACK_READ_5M_LOOKBACK_BARS = 80;
const YAHOO_SESSION_SUPPORT_5M_LOOKBACK_BARS = 500;
const YAHOO_SESSION_SUPPORT_DAILY_LOOKBACK_BARS = 370;
const TRADERSLINK_AI_READ_1M_FETCH_BARS = 600;
const TRADERSLINK_AI_READ_5M_FETCH_BARS = 720;
const PULLBACK_READ_MAX_LATEST_CANDLE_AGE_MS = 10 * 60 * 1000;
const PULLBACK_READ_MAX_FUTURE_CANDLE_SKEW_MS = 90 * 1000;
const TECHNICAL_CONTEXT_BOOTSTRAP_RETRY_DELAYS_MS = [
  60 * 1000,
  3 * 60 * 1000,
  10 * 60 * 1000,
  30 * 60 * 1000,
];
const LEVEL_TOUCH_SUPERSEDE_DELAY_MS = 1200;
const FAST_LEVEL_CLEAR_CONFIRM_PCT = 0.0025;
const FAST_LEVEL_CLUSTER_MAX_SPAN_PCT = 0.035;
const FAST_LEVEL_CLEAR_COALESCE_MS = 0;
const FOLLOW_THROUGH_MAJOR_MOVE_PCT = 2;
const AUTO_CLEAN_READ_MAX_ATTEMPTS = 2;
const AUTO_CLEAN_READ_RETRY_DELAY_MS = 1000;
export const DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS: ManualWatchlistHistoricalLookbacks = {
  daily: 520,
  "4h": 180,
  "5m": 100,
};
const SAME_LEVEL_STORY_WINDOW_MS = 10 * 60 * 1000;
const SAME_LEVEL_PRICE_TOLERANCE_PCT = 0.006;
const SAME_LEVEL_PRICE_TOLERANCE_ABSOLUTE = 0.02;
const MIN_DIRECTIONAL_STATE_UPDATE_PCT = 0.2;

function appendMarketStructureSection(
  body: string,
  marketStructure: LevelSnapshotPayload["marketStructure"],
  storyKeys?: string[],
): string {
  const lines = buildVisibleMarketStructureDiscordLines(marketStructure, { storyKeys });
  if (lines.length === 0) {
    return body;
  }

  return [
    body,
    "",
    "Market structure:",
    ...lines.map((line) => `- ${line}`),
  ].join("\n");
}

type SymbolRecapState = {
  lastSignature: string | null;
  lastPostedAt: number | null;
  lastAiBody: string | null;
};

type SymbolContinuityState = {
  lastLabel: string | null;
  lastPostedAt: number | null;
  lastMessage: string | null;
  recentMessages?: Record<string, number>;
};

type SymbolFollowThroughStatePost = {
  lastLabel: OpportunityProgressUpdate["progressLabel"] | null;
  lastPostedAt: number | null;
  lastDirectionalReturnPct: number | null;
};

type SymbolFollowThroughPostState = FollowThroughStoryRecord[];

type SymbolDominantLevelStory = {
  level: number;
  eventType: string;
  timestamp: number;
  priority: number;
  label: string | null;
};

type LiveThreadPostKind = LiveThreadRuntimePostKind;

type SymbolLiveThreadPostState = {
  critical: LiveThreadPostRecord[];
  optional: LiveThreadPostRecord[];
};

type SymbolNarrationBurstState = NarrationBurstRecord[];

type StoryCriticalKind = "intelligent_alert" | "follow_through";

type SymbolStoryCriticalState = Array<{
  kind: StoryCriticalKind;
  timestamp: number;
}>;

type SymbolDeliveryPressureState = {
  lastFailureAt: number | null;
  lastFailureMessage: string | null;
};

type SnapshotReferencePrice = {
  price: number;
  source: "override" | "live_price" | "level_metadata";
  livePriceAgeMs?: number;
  metadataReferencePrice?: number;
};

function uniqueSortedLevels(levels: number[], direction: "asc" | "desc"): number[] {
  const unique = [...new Set(levels.filter((level) => Number.isFinite(level) && level > 0))];
  unique.sort((a, b) => (direction === "asc" ? a - b : b - a));
  return unique;
}

function snapshotPriceTolerance(price: number): number {
  return Math.max(price * SNAPSHOT_PRICE_TOLERANCE_PCT, SNAPSHOT_PRICE_TOLERANCE_ABSOLUTE);
}

function snapshotDisplayCompactionTolerance(price: number): number {
  return Math.max(price * SNAPSHOT_DISPLAY_COMPACTION_PCT, SNAPSHOT_DISPLAY_COMPACTION_ABSOLUTE);
}

function hasReliableFiftyTwoWeekLow(params: {
  dailyCandles: Candle[];
  candidatePrice: number;
  referenceTimestamp: number;
  tolerance: number;
}): boolean {
  const dayMs = 24 * 60 * 60 * 1000;
  const validCandles = params.dailyCandles.filter((candle) =>
    Number.isFinite(candle.timestamp) &&
    Number.isFinite(candle.low) &&
    candle.low > 0 &&
    candle.timestamp <= params.referenceTimestamp + dayMs,
  );
  if (validCandles.length < 240) {
    return false;
  }

  const oldestTimestamp = Math.min(...validCandles.map((candle) => candle.timestamp));
  const newestTimestamp = Math.max(...validCandles.map((candle) => candle.timestamp));
  const hasNearlyFullYearOfHistory =
    oldestTimestamp <= params.referenceTimestamp - 350 * dayMs &&
    newestTimestamp >= params.referenceTimestamp - 7 * dayMs;
  if (!hasNearlyFullYearOfHistory) {
    return false;
  }

  const trailingLow = Math.min(...validCandles.map((candle) => candle.low));
  return params.candidatePrice <= trailingLow + params.tolerance;
}

function buildVerifiedFiftyTwoWeekLow(params: {
  timestamp: number;
  tolerance: number;
  yahooSessionRange: YahooCurrentSessionRangeFallback | null | undefined;
}): NonNullable<LevelSnapshotPayload["verifiedFiftyTwoWeekLow"]> | null {
  const price = params.yahooSessionRange?.low;
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !hasReliableFiftyTwoWeekLow({
      dailyCandles: params.yahooSessionRange?.dailyCandles ?? [],
      candidatePrice: price,
      referenceTimestamp: params.timestamp,
      tolerance: params.tolerance,
    })
  ) {
    return null;
  }

  return {
    price,
    observedAt: params.yahooSessionRange?.observedAt ?? params.timestamp,
    sourceLabel: `verified ${params.yahooSessionRange?.dailyProvider === "yahoo" ? "Yahoo" : params.yahooSessionRange?.dailyProvider.toUpperCase()} daily-candle 52-week low`,
  };
}

function buildYahooCurrentSessionLowSupportFallback(params: {
  symbol: string;
  tolerance: number;
  timestamp: number;
  yahooSessionRange: YahooCurrentSessionRangeFallback | null | undefined;
  existingSupportZones: FinalLevelZone[];
}): FinalLevelZone | null {
  // EODHD deliberately ends level requests at the last confirmed session. When
  // its 5m series is stale, LevelEngine replaces it with Yahoo's live-session
  // 5m series. Preserve that Yahoo low as the terminal ladder floor when no
  // historical support reaches it; do not let it manufacture a normal level.
  const price = params.yahooSessionRange?.low;
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    return null;
  }

  const hasExistingFloor = params.existingSupportZones.some(
    (zone) => zone.zoneLow <= price + params.tolerance,
  );
  if (hasExistingFloor) {
    return null;
  }

  const isFiftyTwoWeekLow = hasReliableFiftyTwoWeekLow({
    dailyCandles: params.yahooSessionRange?.dailyCandles ?? [],
    candidatePrice: price,
    referenceTimestamp: params.timestamp,
    tolerance: params.tolerance,
  });

  return {
    id: `${params.symbol}-${params.yahooSessionRange?.sameDayProvider ?? "same-day"}-current-session-low-${formatSnapshotLevel(price)}`,
    symbol: params.symbol,
    kind: "support",
    timeframeBias: "5m",
    zoneLow: price,
    zoneHigh: price,
    representativePrice: price,
    strengthScore: isFiftyTwoWeekLow ? 40 : 18,
    strengthLabel: isFiftyTwoWeekLow ? "major" : "moderate",
    touchCount: 1,
    confluenceCount: 1,
    sourceTypes: ["current_session_low"],
    timeframeSources: ["5m"],
    reactionQualityScore: 0.7,
    rejectionScore: 0.6,
    displacementScore: 0.65,
    sessionSignificanceScore: isFiftyTwoWeekLow ? 1 : 0.9,
    followThroughScore: 0.7,
    sourceEvidenceCount: 1,
    firstTimestamp: params.timestamp,
    lastTimestamp: params.timestamp,
    sessionDate: newYorkDateKeyForTimestamp(params.timestamp) ?? undefined,
    isExtension: false,
    freshness: "fresh",
    notes: [
      `${params.yahooSessionRange?.sameDayProvider ?? "same_day"}_current_session_support_fallback`,
      ...(isFiftyTwoWeekLow ? ["reliable_52_week_low"] : []),
    ],
  };
}

function buildYahooCurrentSessionHighResistanceFallback(params: {
  symbol: string;
  currentPrice: number;
  tolerance: number;
  timestamp: number;
  yahooSessionRange: YahooCurrentSessionRangeFallback | null | undefined;
  existingResistanceZones: FinalLevelZone[];
}): FinalLevelZone | null {
  const price = params.yahooSessionRange?.high;
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price <= params.currentPrice + params.tolerance
  ) {
    return null;
  }

  const overlapsExistingCeiling = params.existingResistanceZones.some((zone) =>
    zone.zoneLow <= price + params.tolerance && zone.zoneHigh >= price - params.tolerance,
  );
  if (overlapsExistingCeiling) {
    return null;
  }

  return {
    id: `${params.symbol}-yahoo-current-session-high-${formatSnapshotLevel(price)}`,
    symbol: params.symbol,
    kind: "resistance",
    timeframeBias: "5m",
    zoneLow: price,
    zoneHigh: price,
    representativePrice: price,
    strengthScore: 18,
    strengthLabel: "moderate",
    touchCount: 1,
    confluenceCount: 1,
    sourceTypes: ["current_session_high"],
    timeframeSources: ["5m"],
    reactionQualityScore: 0.7,
    rejectionScore: 0.6,
    displacementScore: 0.65,
    sessionSignificanceScore: 0.9,
    followThroughScore: 0.7,
    sourceEvidenceCount: 1,
    firstTimestamp: params.timestamp,
    lastTimestamp: params.timestamp,
    sessionDate: newYorkDateKeyForTimestamp(params.timestamp) ?? undefined,
    isExtension: false,
    freshness: "fresh",
    notes: ["yahoo_current_session_resistance_fallback"],
  };
}

function formatSnapshotLevel(level: number): string {
  return level >= 1 ? level.toFixed(2) : level.toFixed(4);
}

function snapshotForwardResistanceRangePct(currentPrice: number): number {
  if (currentPrice <= SNAPSHOT_FULL_LOW_PRICE_COVERAGE_AT) {
    return LOW_PRICE_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT;
  }
  if (currentPrice < SNAPSHOT_BASE_COVERAGE_AT) {
    const progress =
      (currentPrice - SNAPSHOT_FULL_LOW_PRICE_COVERAGE_AT) /
      (SNAPSHOT_BASE_COVERAGE_AT - SNAPSHOT_FULL_LOW_PRICE_COVERAGE_AT);
    return (
      LOW_PRICE_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT -
      progress *
        (LOW_PRICE_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT -
          SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT)
    );
  }
  if (
    currentPrice >= SNAPSHOT_BASE_COVERAGE_AT &&
    currentPrice < ACTIVE_TRADER_SNAPSHOT_FORWARD_RESISTANCE_MAX_PRICE
  ) {
    return ACTIVE_TRADER_SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT;
  }

  return SNAPSHOT_FORWARD_RESISTANCE_RANGE_PCT;
}

function decimalPlacesForIncrement(increment: number): number {
  const text = increment.toString();
  const dotIndex = text.indexOf(".");
  return dotIndex === -1 ? 0 : text.length - dotIndex - 1;
}

function normalizeSnapshotContinuationPrice(price: number, increment: number): number {
  return Number(price.toFixed(Math.max(decimalPlacesForIncrement(increment), price >= 1 ? 2 : 4)));
}

function snapshotResistancePlanningIncrement(price: number): number {
  if (price < 0.5) return 0.025;
  if (price < 1) return 0.05;
  if (price < 2) return 0.1;
  if (price < 5) return 0.25;
  if (price < 10) return 0.5;
  if (price < 25) return 1;
  if (price < 50) return 2.5;
  return 5;
}

function nextSnapshotContinuationResistance(basePrice: number): number {
  const increment = snapshotResistancePlanningIncrement(basePrice);
  const rounded = Math.ceil((basePrice + increment * 0.05) / increment) * increment;
  return normalizeSnapshotContinuationPrice(rounded, increment);
}

type FastLevelReference = {
  representativePrice: number;
  lowPrice?: number;
  highPrice?: number;
  zoneLow?: number;
  zoneHigh?: number;
  strengthLabel?: FinalLevelZone["strengthLabel"];
  sourceLabel?: string;
};

function fastLevelLow(zone: FastLevelReference): number {
  return zone.zoneLow ?? zone.lowPrice ?? zone.representativePrice;
}

function fastLevelHigh(zone: FastLevelReference): number {
  return zone.zoneHigh ?? zone.highPrice ?? zone.representativePrice;
}

function formatFastLevelZone(zone: FastLevelReference | null, side: "support" | "resistance"): string | null {
  if (!zone) {
    return null;
  }

  return `${describeZoneStrength(zone.strengthLabel ?? "moderate")} ${side} ${formatSnapshotLevel(zone.representativePrice)}`;
}

function formatFastLevelOnly(zone: FastLevelReference | null): string | null {
  return zone ? formatSnapshotLevel(zone.representativePrice) : null;
}

function fastLevelStrengthRank(label: FinalLevelZone["strengthLabel"] | undefined): number {
  switch (label) {
    case "major":
      return 4;
    case "strong":
      return 3;
    case "moderate":
      return 2;
    case "weak":
      return 1;
    default:
      return 0;
  }
}

function fastLevelSourceRank(label: string | null | undefined): number {
  const normalized = label?.trim().toLowerCase() ?? "";
  if (normalized.includes("daily") && normalized.includes("confluence")) return 6;
  if (normalized.includes("daily")) return 5;
  if (normalized.includes("4h") && normalized.includes("confluence")) return 4;
  if (normalized.includes("4h")) return 3;
  if (normalized.includes("continuation") || normalized.includes("extension")) return 2;
  if (normalized.includes("intraday") || normalized.includes("5m")) return 1;
  if (normalized) return 0.5;
  return 0;
}

function withFastLevelSourceLabel(zone: FinalLevelZone): FastLevelReference {
  return {
    ...zone,
    sourceLabel: deriveSnapshotLevelSourceLabel(zone),
  };
}

function isTinySmallCapLevelStep(fromLevel: number, toLevel: number): boolean {
  if (!Number.isFinite(fromLevel) || !Number.isFinite(toLevel) || fromLevel <= 0 || toLevel <= 0) {
    return false;
  }
  const absoluteDistance = Math.abs(fromLevel - toLevel);
  const distancePct = absoluteDistance / Math.max(fromLevel, 0.0001);
  return fromLevel < 2 && (absoluteDistance < 0.04 || distancePct < 0.025);
}

function classifyRuntimePostBudgetSymbolType(price: number): string {
  if (!Number.isFinite(price) || price <= 0) {
    return "unknown";
  }
  if (price < 2) {
    return "low_priced_small_cap";
  }
  if (price < 10) {
    return "small_cap";
  }
  return "higher_priced_runner";
}

function relativeLevelSpan(levels: number[]): number {
  if (levels.length <= 1) {
    return 0;
  }
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const midpoint = (min + max) / 2;
  return midpoint > 0 ? (max - min) / midpoint : 0;
}

function formatFastLevelRange(levels: number[]): string {
  const validLevels = levels.filter((level) => Number.isFinite(level) && level > 0);
  if (validLevels.length === 0) {
    return "unknown";
  }
  const low = Math.min(...validLevels);
  const high = Math.max(...validLevels);
  if (Math.abs(high - low) <= snapshotPriceTolerance(low)) {
    return formatSnapshotLevel(high);
  }
  return `${formatSnapshotLevel(low)}-${formatSnapshotLevel(high)}`;
}

function deriveSnapshotLevelSourceLabel(zone: FinalLevelZone): string {
  const sourceTypes = new Set(zone.sourceTypes);
  if (zone.notes.includes("yahoo_current_session_support_fallback")) {
    return zone.notes.includes("reliable_52_week_low")
      ? "session low (52-week low)"
      : "session low";
  }
  if (zone.notes.includes("yahoo_current_session_resistance_fallback")) {
    return "session high";
  }
  if (sourceTypes.has("current_session_high")) return "high of day";
  if (sourceTypes.has("current_session_low")) return "low of day";
  if (sourceTypes.has("premarket_high")) return "premarket high";
  if (sourceTypes.has("premarket_low")) return "premarket low";
  if (sourceTypes.has("opening_range_high")) return "opening range high";
  if (sourceTypes.has("opening_range_low")) return "opening range low";
  if (sourceTypes.has("previous_day_high")) return "previous day high";
  if (sourceTypes.has("previous_day_low")) return "previous day low";
  if (sourceTypes.has("previous_day_close")) return "previous day close";

  if (zone.notes.includes("snapshot_continuation_map")) {
    return "continuation map";
  }

  if (zone.isExtension) {
    return "extension";
  }

  const sources = new Set(zone.timeframeSources);
  if (sources.has("daily")) {
    return zone.timeframeSources.length > 1 ? "daily confluence" : "daily structure";
  }

  if (sources.has("4h")) {
    return zone.timeframeSources.length > 1 ? "4h confluence" : "4h structure";
  }

  if (sources.has("5m")) {
    return zone.freshness === "fresh" ? "fresh intraday" : "intraday";
  }

  return "price structure";
}

function freshnessRank(freshness: FinalLevelZone["freshness"]): number {
  switch (freshness) {
    case "fresh":
      return 2;
    case "aging":
      return 1;
    default:
      return 0;
  }
}

function timeframeRank(timeframeBias: FinalLevelZone["timeframeBias"]): number {
  switch (timeframeBias) {
    case "mixed":
      return 3;
    case "daily":
      return 2;
    case "4h":
      return 1;
    default:
      return 0;
  }
}

function isBetterSnapshotRepresentative(
  challenger: FinalLevelZone,
  incumbent: FinalLevelZone,
  currentPrice: number,
  side: "support" | "resistance",
): boolean {
  const challengerDistance = Math.abs(challenger.representativePrice - currentPrice);
  const incumbentDistance = Math.abs(incumbent.representativePrice - currentPrice);
  const nearPriceDistance = Math.max(currentPrice, 0.0001) * 0.03;
  if (
    side === "resistance" &&
    currentPrice < 1 &&
    (challengerDistance <= nearPriceDistance || incumbentDistance <= nearPriceDistance) &&
    challengerDistance !== incumbentDistance
  ) {
    return challengerDistance < incumbentDistance;
  }

  if (challenger.strengthScore !== incumbent.strengthScore) {
    return challenger.strengthScore > incumbent.strengthScore;
  }

  if (challenger.confluenceCount !== incumbent.confluenceCount) {
    return challenger.confluenceCount > incumbent.confluenceCount;
  }

  if (challenger.sourceEvidenceCount !== incumbent.sourceEvidenceCount) {
    return challenger.sourceEvidenceCount > incumbent.sourceEvidenceCount;
  }

  if (timeframeRank(challenger.timeframeBias) !== timeframeRank(incumbent.timeframeBias)) {
    return timeframeRank(challenger.timeframeBias) > timeframeRank(incumbent.timeframeBias);
  }

  if (freshnessRank(challenger.freshness) !== freshnessRank(incumbent.freshness)) {
    return freshnessRank(challenger.freshness) > freshnessRank(incumbent.freshness);
  }

  const provenanceRank = (zone: FinalLevelZone): number =>
    zone.marketDataProvenance?.lastConfirmedAt !== undefined
      ? 2
      : zone.marketDataProvenance?.lastTestedAt !== undefined
        ? 1
        : 0;
  if (provenanceRank(challenger) !== provenanceRank(incumbent)) {
    return provenanceRank(challenger) > provenanceRank(incumbent);
  }
  const challengerInteractionAt =
    challenger.marketDataProvenance?.lastConfirmedAt ??
    challenger.marketDataProvenance?.lastTestedAt ??
    challenger.marketDataProvenance?.formedAt ??
    0;
  const incumbentInteractionAt =
    incumbent.marketDataProvenance?.lastConfirmedAt ??
    incumbent.marketDataProvenance?.lastTestedAt ??
    incumbent.marketDataProvenance?.formedAt ??
    0;
  if (challengerInteractionAt !== incumbentInteractionAt) {
    return challengerInteractionAt > incumbentInteractionAt;
  }

  if (challengerDistance !== incumbentDistance) {
    return challengerDistance < incumbentDistance;
  }

  return side === "support"
    ? challenger.representativePrice > incumbent.representativePrice
    : challenger.representativePrice < incumbent.representativePrice;
}

function sortSnapshotZones(
  zones: FinalLevelZone[],
  side: "support" | "resistance",
): FinalLevelZone[] {
  return [...zones].sort((left, right) =>
    side === "support"
      ? right.representativePrice - left.representativePrice
      : left.representativePrice - right.representativePrice,
  );
}

function compactSnapshotZones(
  zones: FinalLevelZone[],
  currentPrice: number,
  side: "support" | "resistance",
): FinalLevelZone[] {
  const sorted = sortSnapshotZones(zones, side);
  const compacted: FinalLevelZone[] = [];
  const tolerance = snapshotDisplayCompactionTolerance(Math.max(currentPrice, 0.0001));

  for (const zone of sorted) {
    const last = compacted.at(-1);
    if (!last) {
      compacted.push(zone);
      continue;
    }

    const sameDisplayPrice =
      formatSnapshotLevel(last.representativePrice) === formatSnapshotLevel(zone.representativePrice);
    const veryClose =
      Math.abs(last.representativePrice - zone.representativePrice) <= tolerance;

    if (!sameDisplayPrice && !veryClose) {
      compacted.push(zone);
      continue;
    }

    if (isBetterSnapshotRepresentative(zone, last, currentPrice, side)) {
      compacted[compacted.length - 1] = zone;
    }
  }

  return compacted;
}

function buildSnapshotDisplayZones(
  zones: FinalLevelZone[],
  _currentPrice: number,
  side: "support" | "resistance",
): LevelSnapshotDisplayZone[] {
  return sortSnapshotZones(zones, side).map((zone) => inheritAcceptedInputOrigins({
    representativePrice: zone.representativePrice,
    lowPrice: zone.zoneLow,
    highPrice: zone.zoneHigh,
    strengthLabel: zone.strengthLabel,
    freshness: zone.freshness,
    touchCount: zone.touchCount,
    confluenceCount: zone.confluenceCount,
    reactionQualityScore: zone.reactionQualityScore,
    rejectionScore: zone.rejectionScore,
    displacementScore: zone.displacementScore,
    sessionSignificanceScore: zone.sessionSignificanceScore,
    sourceEvidenceCount: zone.sourceEvidenceCount,
    isExtension: zone.isExtension,
    sourceLabel: deriveSnapshotLevelSourceLabel(zone),
    ...(zone.marketDataProvenance
      ? { marketDataProvenance: { ...zone.marketDataProvenance } }
      : {}),
  }, ...(zone.isExtension ? [] : [zone])));
}

/**
 * Pure preparation boundary for the existing Watchlist snapshot publisher.
 * Watchlist callers may supply their already-prepared snapshot context; an
 * on-demand caller supplies only a fresh engine output and factual price/time.
 */
export function buildLevelSnapshotPayloadFromEngineOutput(input: Omit<
  LevelSnapshotPayload,
  "supportZones" | "resistanceZones" | "ladderSupportZones" | "ladderResistanceZones" | "specialLevels" | "levelDataQuality"
> & {
  output?: LevelEngineOutput | null;
  supportZones?: LevelSnapshotDisplayZone[];
  resistanceZones?: LevelSnapshotDisplayZone[];
  ladderSupportZones?: LevelSnapshotDisplayZone[];
  ladderResistanceZones?: LevelSnapshotDisplayZone[];
  specialLevels?: LevelSnapshotPayload["specialLevels"];
  levelDataQuality?: LevelSnapshotPayload["levelDataQuality"];
}): LevelSnapshotPayload {
  const { output: outputInput, ...payload } = input;
  const output = outputInput ?? undefined;
  const supportSource = [
    ...(output?.majorSupport ?? []),
    ...(output?.intermediateSupport ?? []),
    ...(output?.intradaySupport ?? []),
  ];
  const resistanceSource = [
    ...(output?.majorResistance ?? []),
    ...(output?.intermediateResistance ?? []),
    ...(output?.intradayResistance ?? []),
  ];
  const ladderSupportSource = output?.fullLadderLevels?.support ?? [
    ...supportSource,
    ...(output?.extensionLevels.support ?? []),
  ];
  const ladderResistanceSource = output?.fullLadderLevels?.resistance ?? [
    ...resistanceSource,
    ...(output?.extensionLevels.resistance ?? []),
  ];
  const availableTimeframes = output?.metadata.availableTimeframes ??
    (["daily", "4h", "5m"] as const).filter(
      (timeframe) => output?.metadata.providerByTimeframe[timeframe] !== undefined,
    );
  const coverage = output?.metadata.coverage ??
    (availableTimeframes.length === 3 ? "full" : "limited");

  return {
    ...payload,
    supportZones: payload.supportZones ?? buildSnapshotDisplayZones(supportSource, payload.currentPrice, "support"),
    resistanceZones: payload.resistanceZones ?? buildSnapshotDisplayZones(resistanceSource, payload.currentPrice, "resistance"),
    ladderSupportZones: payload.ladderSupportZones ?? buildSnapshotDisplayZones(ladderSupportSource, payload.currentPrice, "support"),
    ladderResistanceZones: payload.ladderResistanceZones ?? buildSnapshotDisplayZones(ladderResistanceSource, payload.currentPrice, "resistance"),
    specialLevels: payload.specialLevels ?? output?.specialLevels,
    levelDataQuality: payload.levelDataQuality ?? (output
      ? {
          status: coverage,
          availableTimeframes: [...availableTimeframes],
          flags: output.metadata.dataQualityFlags,
          ...(coverage === "limited"
            ? { message: "Limited-history map: use the available intraday structure, but verify higher-timeframe levels manually." }
            : {}),
        }
      : undefined),
  };
}

type SnapshotProvenancePolicyResult = {
  zones: FinalLevelZone[];
  wouldSuppressIds: Set<string>;
  suppressedIds: Set<string>;
  fallbackRestoredIds: Set<string>;
};

function isStaleUnconfirmedIntradaySnapshotZone(
  zone: FinalLevelZone,
  currentPrice: number,
  timestamp: number,
): boolean {
  const provenance = zone.marketDataProvenance;
  if (!provenance) {
    return false;
  }
  const isFiveMinuteOnly =
    zone.timeframeSources.length > 0 &&
    zone.timeframeSources.every((timeframe) => timeframe === "5m");
  if (!isFiveMinuteOnly || provenance.lastConfirmedAt !== undefined) {
    return false;
  }

  const currentDate = newYorkDateKeyForTimestamp(timestamp);
  const formedDate = newYorkDateKeyForTimestamp(provenance.formedAt);
  const lastTestedDate = provenance.lastTestedAt === undefined
    ? null
    : newYorkDateKeyForTimestamp(provenance.lastTestedAt);
  if (!currentDate || !formedDate || formedDate >= currentDate || lastTestedDate === currentDate) {
    return false;
  }

  const priceInsideZone = currentPrice >= zone.zoneLow && currentPrice <= zone.zoneHigh;
  const hasStrongOverride = zone.strengthLabel === "strong" || zone.strengthLabel === "major";
  return !priceInsideZone && !hasStrongOverride;
}

export function applySnapshotLevelProvenancePolicy(params: {
  zones: FinalLevelZone[];
  currentPrice: number;
  timestamp: number;
  side: "support" | "resistance";
  mode: LiveWatchlistLevelProvenanceMode;
}): SnapshotProvenancePolicyResult {
  const wouldSuppress = params.zones.filter((zone) =>
    isStaleUnconfirmedIntradaySnapshotZone(
      zone,
      params.currentPrice,
      params.timestamp,
    ),
  );
  const wouldSuppressIds = new Set(wouldSuppress.map(snapshotCandidateKey));
  if (params.mode === "off") {
    return {
      zones: params.zones,
      wouldSuppressIds: new Set(),
      suppressedIds: new Set(),
      fallbackRestoredIds: new Set(),
    };
  }
  if (params.mode === "observe" || wouldSuppress.length === 0) {
    return {
      zones: params.zones,
      wouldSuppressIds,
      suppressedIds: new Set(),
      fallbackRestoredIds: new Set(),
    };
  }

  const kept = params.zones.filter((zone) => !wouldSuppressIds.has(snapshotCandidateKey(zone)));
  const suppressedIds = new Set(wouldSuppressIds);
  const fallbackRestoredIds = new Set<string>();
  if (kept.length === 0 && params.zones.length > 0) {
    const fallback = params.zones.reduce((best, candidate) =>
      isBetterSnapshotRepresentative(
        candidate,
        best,
        params.currentPrice,
        params.side,
      )
        ? candidate
        : best,
    );
    const fallbackId = snapshotCandidateKey(fallback);
    kept.push(fallback);
    suppressedIds.delete(fallbackId);
    fallbackRestoredIds.add(fallbackId);
  }

  return {
    zones: kept,
    wouldSuppressIds,
    suppressedIds,
    fallbackRestoredIds,
  };
}

function buildRecentAtrRoleFlipContext(
  candles: Candle[],
  currentPrice: number,
  asOfTimestamp: number,
): NonNullable<LevelSnapshotPayload["roleFlipContext"]> {
  const atr = calculateCompletedFiveMinuteAtr(candles, currentPrice, asOfTimestamp);
  const usable = atr.reliability === "reliable";
  return {
    atrPct: usable ? atr.pct : null,
    atrValue: usable ? atr.value : null,
    atrPeriod: atr.period,
    atrTimeframe: atr.timeframe,
    atrCompletedCandleCount: atr.completedCandleCount,
    atrReliability: atr.reliability,
    atrReason: atr.reason,
  };
}

function inferredSmallCapTickSize(price: number): number {
  return price < 1 ? 0.0001 : 0.01;
}

function flipWrongSideSnapshotZone(
  zone: FinalLevelZone,
  side: "support" | "resistance",
): FinalLevelZone {
  return {
    ...zone,
    id: `${zone.id}-as-${side}`,
    kind: side,
    notes: [...zone.notes, `snapshot_role_flip:${zone.kind}_as_${side}`],
  };
}

function isActionableCrossedResistanceSupportFlip(
  zone: FinalLevelZone,
  currentPrice: number,
  distancePct: number,
): boolean {
  return (
    currentPrice < SNAPSHOT_CONTINUATION_MAP_MAX_CURRENT_PRICE &&
    distancePct <= SNAPSHOT_CROSSED_RESISTANCE_SUPPORT_FLIP_MAX_DISTANCE_PCT &&
    zone.strengthLabel !== "weak" &&
    zone.notes.includes("snapshot_role_flip:resistance_as_support") &&
    zone.timeframeSources.some((timeframe) => timeframe === "daily" || timeframe === "4h") &&
    (
      zone.sourceEvidenceCount >= 1 ||
      zone.rejectionScore >= 0.38 ||
      zone.displacementScore >= 0.5 ||
      zone.followThroughScore >= 0.5
    )
  );
}

function buildSnapshotSideZones(params: {
  primaryZones: FinalLevelZone[];
  oppositeZones: FinalLevelZone[];
  currentPrice: number;
  tolerance: number;
  side: "support" | "resistance";
  maxForwardResistancePrice: number;
}): FinalLevelZone[] {
  const maxFlipDistancePct = params.side === "support" ? 0.12 : 0.08;
  const roleFlippedZones = params.oppositeZones
    .map((zone) => flipWrongSideSnapshotZone(zone, params.side))
    .filter((zone) =>
      isSnapshotZoneDisplayableForSide(
        zone,
        params.currentPrice,
        params.tolerance,
        params.side,
      ),
    )
    .filter((zone) =>
      params.side === "resistance"
        ? zone.zoneLow <= params.maxForwardResistancePrice
        : true,
    )
    .filter((zone) =>
      params.side === "resistance"
        ? zone.representativePrice > params.currentPrice + params.tolerance ||
            isImportantAtPriceDecisionZone(zone, params.currentPrice, params.tolerance, params.side)
        : zone.representativePrice < params.currentPrice - params.tolerance ||
            isImportantAtPriceDecisionZone(zone, params.currentPrice, params.tolerance, params.side),
    )
    .filter((zone) => {
      const distancePct =
        Math.abs(zone.representativePrice - params.currentPrice) /
        Math.max(params.currentPrice, 0.0001);
      return (
        distancePct <= maxFlipDistancePct ||
        (
          params.side === "support" &&
          isActionableCrossedResistanceSupportFlip(zone, params.currentPrice, distancePct)
        )
      );
    })
    .sort((left, right) =>
      params.side === "support"
        ? right.representativePrice - left.representativePrice
        : left.representativePrice - right.representativePrice,
    )
    .slice(0, 2);

  return params.side === "support"
    ? [...params.primaryZones, ...roleFlippedZones]
    : [...params.primaryZones, ...roleFlippedZones];
}

function isMeaningfulStructuralOuterResistance(zone: FinalLevelZone): boolean {
  const hasHigherTimeframeStructure = zone.timeframeSources.some(
    (timeframe) => timeframe === "daily" || timeframe === "4h",
  );
  const isStrongStructuralZone =
    zone.strengthLabel === "strong" || zone.strengthLabel === "major";
  // A non-extension daily/4h moderate shelf is already a detected market
  // structure level. Keep it available to bridge a credible Full Ladder;
  // the continuity gate below still rejects a disconnected distant anchor.
  const isModerateHigherTimeframeStructure =
    zone.strengthLabel === "moderate" && !zone.isExtension;
  const isEvidenceBackedExtension =
    zone.isExtension &&
    zone.strengthLabel !== "weak" &&
    zone.sourceEvidenceCount >= 1 &&
    zone.rejectionScore >= 0.4 &&
    zone.followThroughScore >= 0.5;

  return (
    hasHigherTimeframeStructure &&
    (isStrongStructuralZone || isModerateHigherTimeframeStructure || isEvidenceBackedExtension) &&
    !zone.notes.includes("snapshot_continuation_map")
  );
}

function addSnapshotStructuralOuterResistanceAnchor(params: {
  zones: FinalLevelZone[];
  allCandidates: FinalLevelZone[];
  currentPrice: number;
  tolerance: number;
  maxForwardResistancePrice: number;
}): FinalLevelZone[] {
  const existingIds = new Set(params.zones.map(snapshotCandidateKey));
  const anchors = sortSnapshotZones(
    params.allCandidates.filter(
      (zone) =>
        !existingIds.has(snapshotCandidateKey(zone)) &&
        zone.zoneLow > params.maxForwardResistancePrice &&
        isSnapshotZoneDisplayableForSide(
          zone,
          params.currentPrice,
          params.tolerance,
          "resistance",
        ) &&
        isMeaningfulStructuralOuterResistance(zone),
    ),
    "resistance",
  );
  const nearestKnownResistance = sortSnapshotZones(params.zones, "resistance")
    .filter((zone) => zone.representativePrice > params.currentPrice)
    .at(-1)?.representativePrice ?? params.currentPrice;
  const maximumLinkGapPct = Math.max(
    SNAPSHOT_CONTINUATION_MAP_TARGET_PCT,
    (params.maxForwardResistancePrice - params.currentPrice) /
      Math.max(params.currentPrice, 0.0001),
  );
  let lastConnectedPrice = nearestKnownResistance;
  const linkedAnchors: FinalLevelZone[] = [];

  for (const anchor of anchors) {
    const gapPct =
      (anchor.zoneLow - lastConnectedPrice) / Math.max(lastConnectedPrice, 0.0001);
    if (gapPct > maximumLinkGapPct) {
      continue;
    }

    linkedAnchors.push(anchor);
    lastConnectedPrice = Math.max(lastConnectedPrice, anchor.representativePrice);
  }

  return linkedAnchors.length > 0
    ? sortSnapshotZones([...params.zones, ...linkedAnchors], "resistance")
    : params.zones;
}

function hasNearbySnapshotZone(zones: FinalLevelZone[], price: number): boolean {
  return zones.some((zone) => {
    if (formatSnapshotLevel(zone.representativePrice) === formatSnapshotLevel(price)) {
      return true;
    }

    const distancePct =
      Math.abs(zone.representativePrice - price) /
      Math.max(Math.max(zone.representativePrice, price), 0.0001);
    return distancePct <= SNAPSHOT_CONTINUATION_MAP_MIN_STEP_PCT;
  });
}

function buildSnapshotContinuationMapZone(params: {
  symbol: string;
  price: number;
  currentPrice: number;
  timestamp: number;
}): FinalLevelZone {
  return {
    id: `${params.symbol}-snapshot-continuation-resistance-${formatSnapshotLevel(params.price)}`,
    symbol: params.symbol,
    kind: "resistance",
    timeframeBias: "5m",
    zoneLow: params.price,
    zoneHigh: params.price,
    representativePrice: params.price,
    strengthScore: 0,
    strengthLabel: "weak",
    touchCount: 0,
    confluenceCount: 0,
    sourceTypes: ["swing_high"],
    timeframeSources: ["5m"],
    reactionQualityScore: 0,
    rejectionScore: 0,
    displacementScore: 0,
    sessionSignificanceScore: 0,
    followThroughScore: 0,
    gapContinuationScore: 0,
    sourceEvidenceCount: 0,
    firstTimestamp: params.timestamp,
    lastTimestamp: params.timestamp,
    isExtension: false,
    freshness: "fresh",
    notes: [
      "snapshot_continuation_map",
      `snapshotContinuationFrom=${formatSnapshotLevel(params.currentPrice)}`,
    ],
  };
}

function addSupplementalSnapshotContinuationResistances(params: {
  sortedResistanceZones: FinalLevelZone[];
  additions: FinalLevelZone[];
  currentPrice: number;
  maxForwardResistancePrice: number;
  symbol: string;
  timestamp: number;
}): FinalLevelZone[] {
  if (params.currentPrice < SNAPSHOT_CONTINUATION_MAP_MIN_SUPPLEMENTAL_PRICE) {
    return params.additions;
  }

  const supplemented = [...params.additions];
  let basePrice =
    sortSnapshotZones([...params.sortedResistanceZones, ...supplemented], "resistance")
      .filter((zone) => zone.representativePrice > params.currentPrice)
      .at(-1)?.representativePrice ?? params.currentPrice;
  const ceiling = Math.min(
    params.maxForwardResistancePrice,
    params.currentPrice * (1 + SNAPSHOT_CONTINUATION_MAP_TARGET_PCT),
  );

  for (
    let guard = 0;
    guard < 24 &&
      params.sortedResistanceZones.length + supplemented.length < SNAPSHOT_CONTINUATION_MAP_MIN_PATH_LEVELS &&
      supplemented.length < SNAPSHOT_CONTINUATION_MAP_MAX_LEVELS;
    guard += 1
  ) {
    const nextPrice = nextSnapshotContinuationResistance(basePrice);
    if (!Number.isFinite(nextPrice) || nextPrice <= basePrice || nextPrice > ceiling) {
      break;
    }

    basePrice = nextPrice;
    if (hasNearbySnapshotZone([...params.sortedResistanceZones, ...supplemented], nextPrice)) {
      continue;
    }

    supplemented.push(
      buildSnapshotContinuationMapZone({
        symbol: params.symbol,
        price: nextPrice,
        currentPrice: params.currentPrice,
        timestamp: params.timestamp,
      }),
    );
  }

  return supplemented;
}

function addSnapshotContinuationResistanceMap(params: {
  zones: FinalLevelZone[];
  currentPrice: number;
  maxForwardResistancePrice: number;
  symbol: string;
  timestamp: number;
}): FinalLevelZone[] {
  if (
    !Number.isFinite(params.currentPrice) ||
    params.currentPrice <= 0 ||
    params.currentPrice >= SNAPSHOT_CONTINUATION_MAP_MAX_CURRENT_PRICE
  ) {
    return params.zones;
  }

  const sorted = sortSnapshotZones(params.zones, "resistance").filter(
    (zone) =>
      Number.isFinite(zone.representativePrice) &&
      zone.representativePrice > params.currentPrice &&
      zone.zoneLow <= params.maxForwardResistancePrice,
  );
  const additions: FinalLevelZone[] = [];

  for (
    let index = 0;
    index < sorted.length - 1 && additions.length < SNAPSHOT_CONTINUATION_MAP_MAX_LEVELS;
    index += 1
  ) {
    const left = sorted[index]!;
    const right = sorted[index + 1]!;
    const gapPct =
      (right.representativePrice - left.representativePrice) /
      Math.max(params.currentPrice, 0.0001);

    if (gapPct < SNAPSHOT_CONTINUATION_MAP_MIN_GAP_PCT) {
      continue;
    }

    const ceiling = Math.min(
      right.representativePrice * 0.999,
      params.maxForwardResistancePrice,
      params.currentPrice * (1 + SNAPSHOT_CONTINUATION_MAP_TARGET_PCT),
    );
    let basePrice = left.representativePrice;

    for (
      let guard = 0;
      guard < 24 && additions.length < SNAPSHOT_CONTINUATION_MAP_MAX_LEVELS;
      guard += 1
    ) {
      const nextPrice = nextSnapshotContinuationResistance(basePrice);
      if (!Number.isFinite(nextPrice) || nextPrice <= basePrice || nextPrice >= ceiling) {
        break;
      }

      basePrice = nextPrice;
      if (hasNearbySnapshotZone([...sorted, ...additions], nextPrice)) {
        continue;
      }

      additions.push(
        buildSnapshotContinuationMapZone({
          symbol: params.symbol,
          price: nextPrice,
          currentPrice: params.currentPrice,
          timestamp: params.timestamp,
        }),
      );
    }
  }

  const supplementedAdditions = addSupplementalSnapshotContinuationResistances({
    sortedResistanceZones: sorted,
    additions,
    currentPrice: params.currentPrice,
    maxForwardResistancePrice: params.maxForwardResistancePrice,
    symbol: params.symbol,
    timestamp: params.timestamp,
  });

  return supplementedAdditions.length > 0
    ? sortSnapshotZones([...params.zones, ...supplementedAdditions], "resistance")
    : params.zones;
}

function snapshotCandidateKey(zone: FinalLevelZone): string {
  return zone.id;
}

function buildLevelSnapshotKey(payload: LevelSnapshotPayload): string {
  return JSON.stringify({
    symbol: payload.symbol,
    supportZones: payload.supportZones,
    resistanceZones: payload.resistanceZones,
    ladderSupportZones: payload.ladderSupportZones ?? payload.supportZones,
    ladderResistanceZones: payload.ladderResistanceZones ?? payload.resistanceZones,
    lastDetectableSupport: payload.lastDetectableSupport ?? null,
    verifiedFiftyTwoWeekLow: payload.verifiedFiftyTwoWeekLow ?? null,
  });
}

function isImportantAtPriceDecisionZone(
  zone: FinalLevelZone,
  currentPrice: number,
  tolerance: number,
  side: "support" | "resistance",
): boolean {
  const important =
    zone.strengthLabel === "major" ||
    zone.strengthLabel === "strong" ||
    zone.strengthScore >= 25 ||
    zone.confluenceCount >= 2 ||
    zone.sourceEvidenceCount >= 3;
  const lowPricedStructuralShelf =
    currentPrice < 1 &&
    zone.strengthLabel === "moderate" &&
    zone.strengthScore >= 15 &&
    zone.timeframeSources.some((timeframe) => timeframe === "daily" || timeframe === "4h");
  if (!important && !lowPricedStructuralShelf) {
    return false;
  }

  const nearDecisionTolerance = Math.max(tolerance, currentPrice * 0.006);
  if (side === "support") {
    if (zone.zoneLow <= currentPrice && zone.zoneHigh >= currentPrice) {
      return true;
    }
    return zone.zoneHigh <= currentPrice && currentPrice - zone.zoneHigh <= nearDecisionTolerance;
  }

  if (zone.zoneLow <= currentPrice && zone.zoneHigh >= currentPrice) {
    return true;
  }
  return zone.zoneLow >= currentPrice && zone.zoneLow - currentPrice <= nearDecisionTolerance;
}

function isSnapshotZoneDisplayableForSide(
  zone: FinalLevelZone,
  currentPrice: number,
  tolerance: number,
  side: "support" | "resistance",
): boolean {
  const zoneWidth = Math.abs(zone.zoneHigh - zone.zoneLow);
  const wideEnoughToMatterAtPrice = zoneWidth >= tolerance * 2;
  return side === "support"
    ? zone.representativePrice < currentPrice - tolerance ||
        (zone.zoneLow < currentPrice && wideEnoughToMatterAtPrice) ||
        isImportantAtPriceDecisionZone(zone, currentPrice, tolerance, side)
    : zone.representativePrice > currentPrice + tolerance ||
        (zone.zoneHigh > currentPrice && wideEnoughToMatterAtPrice) ||
        isImportantAtPriceDecisionZone(zone, currentPrice, tolerance, side);
}

function buildSnapshotAuditZones(params: {
  zones: FinalLevelZone[];
  displayedZoneIds: Set<string>;
  side: "support" | "resistance";
  bucket: "surfaced" | "full_ladder" | "extension";
  currentPrice: number;
  tolerance: number;
  maxForwardResistancePrice: number;
  provenanceWouldSuppressIds: Set<string>;
  provenanceSuppressedIds: Set<string>;
  provenanceFallbackRestoredIds: Set<string>;
}): LevelSnapshotAuditZone[] {
  const sorted = sortSnapshotZones(params.zones, params.side);

  return sorted.map((zone) => {
    const candidateKey = snapshotCandidateKey(zone);
    const displayed = params.displayedZoneIds.has(candidateKey);
    const wrongSide =
      !isSnapshotZoneDisplayableForSide(
        zone,
        params.currentPrice,
        params.tolerance,
        params.side,
      );
    const outsideForwardRange =
      params.side === "resistance" &&
      zone.zoneLow > params.maxForwardResistancePrice;

    return {
      id: zone.id,
      side: params.side,
      bucket: params.bucket,
      representativePrice: zone.representativePrice,
      zoneLow: zone.zoneLow,
      zoneHigh: zone.zoneHigh,
      strengthLabel: zone.strengthLabel,
      strengthScore: zone.strengthScore,
      confluenceCount: zone.confluenceCount,
      sourceEvidenceCount: zone.sourceEvidenceCount,
      timeframeBias: zone.timeframeBias,
      timeframeSources: [...zone.timeframeSources],
      sourceTypes: [...zone.sourceTypes],
      sourceLabel: deriveSnapshotLevelSourceLabel(zone),
      freshness: zone.freshness,
      ...(zone.marketDataProvenance
        ? { marketDataProvenance: { ...zone.marketDataProvenance } }
        : {}),
      provenanceDisposition: params.provenanceFallbackRestoredIds.has(candidateKey)
        ? "fallback_restored"
        : params.provenanceSuppressedIds.has(candidateKey)
          ? "suppressed"
          : params.provenanceWouldSuppressIds.has(candidateKey)
            ? "would_suppress"
            : "eligible",
      isExtension: zone.isExtension,
      displayed,
      omittedReason: displayed
        ? "displayed"
        : wrongSide
          ? "wrong_side"
          : outsideForwardRange
            ? "outside_forward_range"
            : params.provenanceSuppressedIds.has(candidateKey)
              ? "stale_unconfirmed_intraday"
              : "compacted",
    };
  });
}

function buildSnapshotAudit(params: {
  currentPrice: number;
  tolerance: number;
  maxForwardResistancePrice: number;
  referencePriceSource?: LevelSnapshotAudit["referencePriceSource"];
  livePriceAgeMs?: number;
  metadataReferencePrice?: number;
  surfacedSupportZones: FinalLevelZone[];
  surfacedResistanceZones: FinalLevelZone[];
  fullLadderSupportZones: FinalLevelZone[];
  fullLadderResistanceZones: FinalLevelZone[];
  extensionSupportZones: FinalLevelZone[];
  extensionResistanceZones: FinalLevelZone[];
  displayedSupportZones: FinalLevelZone[];
  displayedResistanceZones: FinalLevelZone[];
  supportProvenancePolicy: SnapshotProvenancePolicyResult;
  resistanceProvenancePolicy: SnapshotProvenancePolicyResult;
}): LevelSnapshotAudit {
  const displayedSupportIds = params.displayedSupportZones.map(snapshotCandidateKey);
  const displayedResistanceIds = params.displayedResistanceZones.map(snapshotCandidateKey);
  const displayedSupportIdSet = new Set([
    ...displayedSupportIds,
    ...displayedResistanceIds
      .filter((id) => id.endsWith("-as-resistance"))
      .map((id) => id.slice(0, -"-as-resistance".length)),
  ]);
  const displayedResistanceIdSet = new Set([
    ...displayedResistanceIds,
    ...displayedSupportIds
      .filter((id) => id.endsWith("-as-support"))
      .map((id) => id.slice(0, -"-as-support".length)),
  ]);
  const surfacedSupportIds = new Set(params.surfacedSupportZones.map(snapshotCandidateKey));
  const surfacedResistanceIds = new Set(params.surfacedResistanceZones.map(snapshotCandidateKey));
  const extensionSupportIds = new Set(params.extensionSupportZones.map(snapshotCandidateKey));
  const extensionResistanceIds = new Set(params.extensionResistanceZones.map(snapshotCandidateKey));
  const fullLadderSupportOnly = params.fullLadderSupportZones.filter((zone) =>
    !surfacedSupportIds.has(snapshotCandidateKey(zone)) &&
    !extensionSupportIds.has(snapshotCandidateKey(zone)),
  );
  const fullLadderResistanceOnly = params.fullLadderResistanceZones.filter((zone) =>
    !surfacedResistanceIds.has(snapshotCandidateKey(zone)) &&
    !extensionResistanceIds.has(snapshotCandidateKey(zone)),
  );
  const supportCandidates = [
    ...buildSnapshotAuditZones({
      zones: params.surfacedSupportZones,
      displayedZoneIds: displayedSupportIdSet,
      side: "support",
      bucket: "surfaced",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.supportProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.supportProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.supportProvenancePolicy.fallbackRestoredIds,
    }),
    ...buildSnapshotAuditZones({
      zones: fullLadderSupportOnly,
      displayedZoneIds: displayedSupportIdSet,
      side: "support",
      bucket: "full_ladder",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.supportProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.supportProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.supportProvenancePolicy.fallbackRestoredIds,
    }),
    ...buildSnapshotAuditZones({
      zones: params.extensionSupportZones,
      displayedZoneIds: displayedSupportIdSet,
      side: "support",
      bucket: "extension",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.supportProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.supportProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.supportProvenancePolicy.fallbackRestoredIds,
    }),
  ];
  const resistanceCandidates = [
    ...buildSnapshotAuditZones({
      zones: params.surfacedResistanceZones,
      displayedZoneIds: displayedResistanceIdSet,
      side: "resistance",
      bucket: "surfaced",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.resistanceProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.resistanceProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.resistanceProvenancePolicy.fallbackRestoredIds,
    }),
    ...buildSnapshotAuditZones({
      zones: fullLadderResistanceOnly,
      displayedZoneIds: displayedResistanceIdSet,
      side: "resistance",
      bucket: "full_ladder",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.resistanceProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.resistanceProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.resistanceProvenancePolicy.fallbackRestoredIds,
    }),
    ...buildSnapshotAuditZones({
      zones: params.extensionResistanceZones,
      displayedZoneIds: displayedResistanceIdSet,
      side: "resistance",
      bucket: "extension",
      currentPrice: params.currentPrice,
      tolerance: params.tolerance,
      maxForwardResistancePrice: params.maxForwardResistancePrice,
      provenanceWouldSuppressIds: params.resistanceProvenancePolicy.wouldSuppressIds,
      provenanceSuppressedIds: params.resistanceProvenancePolicy.suppressedIds,
      provenanceFallbackRestoredIds: params.resistanceProvenancePolicy.fallbackRestoredIds,
    }),
  ];

  return {
    referencePrice: params.currentPrice,
    referencePriceSource: params.referencePriceSource,
    livePriceAgeMs: params.livePriceAgeMs,
    metadataReferencePrice: params.metadataReferencePrice,
    displayTolerance: params.tolerance,
    forwardResistanceLimit: params.maxForwardResistancePrice,
    displayedSupportIds,
    displayedResistanceIds,
    supportCandidates,
    resistanceCandidates,
    omittedSupportCount: supportCandidates.filter((candidate) => !candidate.displayed).length,
    omittedResistanceCount: resistanceCandidates.filter((candidate) => !candidate.displayed).length,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  onTimeout: () => Error,
): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(onTimeout());
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

class LevelSeedTimeoutError extends Error {
  constructor(symbol: string, timeoutMs: number) {
    super(`Level seeding timed out for ${symbol} after ${timeoutMs}ms.`);
    this.name = "LevelSeedTimeoutError";
  }
}

class ActivationCancelledError extends Error {
  constructor(symbol: string) {
    super(`Activation for ${symbol} was cancelled.`);
    this.name = "ActivationCancelledError";
  }
}

export class ManualWatchlistRuntimeManager {
  private readonly privateTransitionMarkers = new Map<string, LiveWatchlistCardPatch>();
  private readonly companyInfoRefreshInFlight = new Set<string>();
  private readonly levelEngine: LevelEngine;
  private readonly startupCachedLevelEngine: LevelEngine | null;
  private readonly watchlistStore: WatchlistStore;
  private readonly watchlistStatePersistence: WatchlistStatePersistence;
  private readonly alertIntelligenceEngine = new AlertIntelligenceEngine();
  private readonly activeSnapshotState = new Map<string, ActiveLevelSnapshotState>();
  private readonly pendingActivations = new Map<string, { promise: Promise<void>; epoch: number }>();
  private readonly activationReservations = new Map<string, Promise<void>>();
  private readonly activationEpochs = new Map<string, number>();
  private readonly extensionRefreshInFlight = new Set<string>();
  private readonly recapState = new Map<string, SymbolRecapState>();
  private readonly continuityState = new Map<string, SymbolContinuityState>();
  private readonly followThroughStatePosts = new Map<string, SymbolFollowThroughStatePost>();
  private readonly followThroughPostState = new Map<string, SymbolFollowThroughPostState>();
  private readonly intelligentAlertPostState = new Map<string, IntelligentAlertStoryRecord[]>();
  private readonly threadStoryPhaseState = new Map<string, ThreadStoryPhaseRecord[]>();
  private readonly aiSignalStoryState = new Map<string, AiSignalStoryRecord[]>();
  private readonly dominantLevelStories = new Map<string, SymbolDominantLevelStory[]>();
  private readonly liveThreadPostState = new Map<string, SymbolLiveThreadPostState>();
  private readonly narrationBurstState = new Map<string, SymbolNarrationBurstState>();
  private readonly storyCriticalState = new Map<string, SymbolStoryCriticalState>();
  private readonly deliveryPressureState = new Map<string, SymbolDeliveryPressureState>();
  private readonly marketStructureStoryMemory = new MarketStructureStoryMemory();
  private readonly marketStructureCarrierInFlightKeys = new Map<string, Set<string>>();
  private readonly pendingMarketStructureStandalonePosts = new Map<string, NodeJS.Timeout>();
  private readonly marketStructureStoryMemoryPath: string | null;
  private readonly marketStructureStandalonePostMode: MarketStructureStandalonePostMode;
  private readonly liveWatchlistPublisher: LiveWatchlistPublisher | null;
  private readonly pathCorrections?: WatchlistPotentialPathCorrections<LevelEngineOutput>;
  private pathCorrectionTimer?: NodeJS.Timeout;
  private readonly levelProvenanceMode: LiveWatchlistLevelProvenanceMode;
  private readonly startupCacheWarmingSymbols = new Set<string>();
  private readonly startupCacheRestoredAt = new Map<string, number>();
  private readonly startupCacheFreshRefreshFailures = new Map<string, string>();
  private readonly aiReadInFlight = new Set<string>();
  private providerProfileTransition: Promise<void> | null = null;
  private readonly aiReadState = new Map<string, TradersLinkAiReadRefreshState>();
  private readonly aiReadLifecyclePlanBySymbol = new Map<string, TradersLinkAiLifecyclePlan>();
  private readonly aiReadInitialGenerationSuppressedSymbols = new Set<string>();
  private readonly pendingAutomaticAiReadSchedules = new Map<string, NodeJS.Timeout>();
  private tradersLinkAiReadDailyCostBudget = {
    enabled: false,
    dailyLimitUsd: DEFAULT_TRADERSLINK_AI_READ_DAILY_COST_BUDGET_USD,
  };
  private tradersLinkAiReadGenerationSettings: TradersLinkAiReadGenerationSettings = {
    enabled: true,
    automaticUpdatesEnabled: false,
    premarketEnabled: true,
    regularEnabled: true,
    postmarketEnabled: true,
    topRegularActivationEnabled: true,
  };
  private reviewBeforePublishingEnabled = true;
  private autoPublishBoundaryRefreshes = false;
  private notifyAutomaticAnalysisUpdates = true;
  private failureRecoveryVisible = false;
  private ownerReviewNotificationsEnabled = true;
  private ownerReviewDiscordEnabled = true;
  private analysisFormat: "current" | "simple" = "current";
  private tradersLinkAiReadBoundaryRefreshSettings: TradersLinkAiReadBoundaryRefreshSettings = {
    enabled: true,
    maxPerTickerPerNewYorkDate: MAX_AUTOMATIC_AI_READS_PER_SYMBOL_PER_NEW_YORK_DATE,
  };
  private readonly levelSeedStats = {
    attempts: 0,
    successes: 0,
    failures: 0,
    timeouts: 0,
    inFlight: 0,
    totalDurationMs: 0,
    lastDurationMs: null as number | null,
    lastSymbol: null as string | null,
    lastStartedAt: null as number | null,
    lastCompletedAt: null as number | null,
    lastError: null as string | null,
  };
  private readonly optionalPostSettleDelayMs: number;
  private readonly levelSeedTimeoutMs: number;
  private readonly queuedActivationSeedGraceTimeoutMs: number;
  private readonly activationAutoRetryDelayMs: number;
  private readonly activationMaxAutoRetries: number;
  private readonly activationStuckWarningMs: number;
  private readonly levelTouchSupersedeDelayMs: number;
  private readonly fastLevelClearCoalesceMs: number;
  private readonly historicalLookbackBars: ManualWatchlistHistoricalLookbacks;
  private readonly postingPolicySettings: LiveThreadPostingPolicySettings;
  private monitoringRestartQueue: Promise<void> = Promise.resolve();
  private readonly stuckActivationWarnings = new Set<string>();
  private activationWatchdogTimer: NodeJS.Timeout | null = null;
  private approvedDiscordRetryTimer: NodeJS.Timeout | null = null;
  private approvedDiscordRetryRunning = false;
  private haltConfirmationTimer: NodeJS.Timeout | null = null;
  private haltConfirmationInFlight = false;
  private readonly tradingHaltLookup: NasdaqTradingHaltLookup;
  private readonly tickerHaltStateBySymbol = new Map<string, WatchlistTickerHaltState>();
  private readonly pendingLevelTouchAlerts = new Map<string, NodeJS.Timeout>();
  private readonly pendingFastLevelClearAlerts = new Map<string, {
    timer: NodeJS.Timeout;
    update: LivePriceUpdate;
  }>();
  private lastPriceUpdateAt: number | null = null;
  private lastPriceUpdateSymbol: string | null = null;
  private lastPriceUpdatePersistAt: number | null = null;
  private readonly lastWebsiteTickerDataPublishAt = new Map<string, number>();
  private readonly lastWebsiteTickerDataObservedAt = new Map<string, number>();
  private readonly lastWebsiteTickerDataRevision = new Map<string, number>();
  private readonly lastWebsiteTechnicalContextPublishAt = new Map<string, number>();
  private readonly lastWebsiteTechnicalContextStateKey = new Map<string, string>();
  private readonly lastWebsitePullbackReadPublishAt = new Map<string, number>();
  private readonly lastWebsitePullbackReadStateKey = new Map<string, string>();
  private liveTraderReadCardVisible = LEGACY_WATCHLIST_READ_ENABLED && resolveInitialLiveTraderReadCardVisible();
  private potentialGainCardVisible = resolveInitialPotentialGainCardVisible();
  private watchlistLifecycleLabelsVisible = false;
  private reversalWatchlistVisible = true;
  private topRegularWatchlistVisible = true;
  private readonly technicalContextBySymbol = new Map<string, TechnicalContext>();
  private readonly yahooCurrentSessionSupportFallbackBySymbol = new Map<
    string,
    YahooCurrentSessionRangeFallback
  >();
  private readonly potentialMoveReadBySymbol = new Map<string, PotentialMoveRead>();
  private readonly tradeSetupThesisReadBySymbol = new Map<string, PotentialMoveRead>();
  private readonly chartThesisLevelOutputBySymbol = new Map<string, LevelEngineOutput>();
  private readonly chartThesisSeriesMapBySymbol = new Map<string, Record<CandleTimeframe, CandleProviderResponse>>();
  private readonly aiReadHistoricalHigh = new Map<string, { date: string | null; high: number | null }>();
  private readonly recentWebsiteArticleFreshnessBySymbol = new Map<string, RecentWebsiteArticleCatalystFreshness>();
  private readonly pressReleaseCatalystContextBySymbol = new Map<string, PressReleaseCatalystContext>();
  private readonly aiReadResearchBySymbol = new Map<
    string,
    Awaited<ReturnType<typeof lookupRecentWebsiteArticlesForSymbol>>
  >();
  private readonly priorRegularCloseBySymbol = new Map<string, PriorRegularCloseReference>();
  private readonly priorRegularCloseRefreshInFlight = new Set<string>();
  private readonly lastPriorRegularCloseRefreshAt = new Map<string, number>();
  private readonly technicalContextCandleStore = new LiveDerivedFiveMinuteCandleStore();
  private readonly premarketVolumeTrackers = new Map<string, {
    lastObservedAt: number;
    lastCumulativeVolume: number;
    bucketVolumeByTimestamp: Map<number, number>;
  }>();
  private readonly premarketVolumeReadBySymbol = new Map<string, {
    observedAt: number;
    read: LiveWatchlistPullbackVolumeRead;
  }>();
  private readonly technicalContextProviderBySymbol = new Map<string, string | null>();
  private readonly technicalContextDataQualityFlagsBySymbol = new Map<string, string[]>();
  private readonly technicalContextBootstrapRetryTimers = new Map<string, NodeJS.Timeout>();
  private readonly technicalContextBootstrapRetryAttempts = new Map<string, number>();
  private readonly technicalContextBootstrapRefreshInFlight = new Set<string>();
  private pullbackReadIntradayPollTimer: NodeJS.Timeout | null = null;
  private pullbackReadIntradayPollInFlight = false;
  private lastThreadPostAt: number | null = null;
  private lastThreadPostSymbol: string | null = null;
  private lastThreadPostKind: LiveThreadPostKind | null = null;
  private lastDeliveryFailureAt: number | null = null;
  private lastDeliveryFailureSymbol: string | null = null;
  private lastDeliveryFailureMessage: string | null = null;
  private aiCommentaryGeneratedCount = 0;
  private aiCommentaryFailedCount = 0;
  private lastAiCommentaryGeneratedAt: number | null = null;
  private lastAiCommentaryGeneratedSymbol: string | null = null;
  private lastAiCommentaryGeneratedModel: string | null = null;
  private lastAiCommentaryFailedAt: number | null = null;
  private lastAiCommentaryFailedSymbol: string | null = null;
  private lastAiCommentaryFailureMessage: string | null = null;
  private isStarted = false;

  constructor(private readonly options: ManualWatchlistRuntimeManagerOptions) {
    this.reviewBeforePublishingEnabled = options.initialReviewBeforePublishingEnabled ?? Boolean(options.tradersLinkAiReadReviewStore);
    this.autoPublishBoundaryRefreshes = options.initialAutoPublishBoundaryRefreshes === true;
    this.notifyAutomaticAnalysisUpdates = options.initialNotifyAutomaticAnalysisUpdates !== false;
    this.failureRecoveryVisible = options.initialFailureRecoveryVisible === true;
    this.ownerReviewNotificationsEnabled = options.initialOwnerReviewNotificationsEnabled !== false;
    this.ownerReviewDiscordEnabled = options.initialOwnerReviewDiscordEnabled !== false;
    this.analysisFormat = options.initialAnalysisFormat ?? "current";
    const haltService = new NasdaqTradingHaltService();
    this.tradingHaltLookup = options.tradingHaltLookup ?? haltService.lookup.bind(haltService);
    this.liveTraderReadCardVisible = LEGACY_WATCHLIST_READ_ENABLED &&
      (options.initialLiveTraderReadCardVisible ?? resolveInitialLiveTraderReadCardVisible());
    this.potentialGainCardVisible =
      options.initialPotentialGainCardVisible ?? resolveInitialPotentialGainCardVisible();
    this.watchlistLifecycleLabelsVisible = false; // Retired.
    this.reversalWatchlistVisible = options.initialReversalWatchlistVisible ?? true;
    this.topRegularWatchlistVisible = options.initialTopRegularWatchlistVisible ?? true;
    this.tradersLinkAiReadGenerationSettings = {
      enabled: options.initialTradersLinkAiReadGenerationSettings?.enabled ?? true,
      automaticUpdatesEnabled:
        options.initialTradersLinkAiReadGenerationSettings?.automaticUpdatesEnabled ?? false,
      premarketEnabled:
        options.initialTradersLinkAiReadGenerationSettings?.premarketEnabled ?? true,
      regularEnabled:
        options.initialTradersLinkAiReadGenerationSettings?.regularEnabled ?? true,
      postmarketEnabled:
        options.initialTradersLinkAiReadGenerationSettings?.postmarketEnabled ?? true,
      topRegularActivationEnabled:
        options.initialTradersLinkAiReadGenerationSettings?.topRegularActivationEnabled ?? true,
    };
    this.tradersLinkAiReadBoundaryRefreshSettings = {
      enabled: options.initialTradersLinkAiReadBoundaryRefreshSettings?.enabled ?? true,
      maxPerTickerPerNewYorkDate:
        Number.isInteger(options.initialTradersLinkAiReadBoundaryRefreshSettings?.maxPerTickerPerNewYorkDate) &&
        (options.initialTradersLinkAiReadBoundaryRefreshSettings?.maxPerTickerPerNewYorkDate ?? 0) >= 0
          ? options.initialTradersLinkAiReadBoundaryRefreshSettings?.maxPerTickerPerNewYorkDate ??
            MAX_AUTOMATIC_AI_READS_PER_SYMBOL_PER_NEW_YORK_DATE
          : MAX_AUTOMATIC_AI_READS_PER_SYMBOL_PER_NEW_YORK_DATE,
    };
    if (options.initialTradersLinkAiReadDailyCostBudget) {
      this.setTradersLinkAiReadDailyCostBudget(
        options.initialTradersLinkAiReadDailyCostBudget,
      );
    }
    this.marketStructureStoryMemoryPath = options.marketStructureStoryMemoryPath?.trim() || null;
    this.marketStructureStandalonePostMode = resolveMarketStructureStandalonePostMode(
      options.marketStructureStandalonePostMode,
    );
    const history = options.correctionHistory;
    if (history) this.pathCorrections = new WatchlistPotentialPathCorrections({
      now: () => options.now?.() ?? Date.now(),
      enabled: () => history.getProviderName() === "alpaca",
      active: () => this.watchlistStore.getActiveEntries().filter(e =>
        this.isWatchlistPublicationApproved({ symbol: e.symbol, cards: {} })).map(e => e.symbol),
      identity: symbol => {
        const entry = this.watchlistStore.getEntry(symbol);
        if (!entry || entry.watchlistGroup === "private" || (!entry.active && entry.lifecycle !== "activating")) return undefined;
        return JSON.stringify([entry.activatedAt, entry.publicationReview?.cycleId, this.activationEpochs.get(symbol)]);
      },
      basis: symbol => JSON.stringify([options.levelStore.getLevels(symbol)?.generatedAt,
        Math.floor((options.now?.() ?? Date.now()) / 300_000)]),
      read: readAlpacaRuntimeTradeRevisions,
      rebuild: (symbol, cutoff, revision) => generateWithCurrentAlpacaHistory({
        symbol, history, now: () => cutoff,
        readRevisions: async scope => {
          const reply = await readAlpacaRuntimeTradeRevisions(scope);
          if ((reply.symbols[symbol]?.revision ?? null) !== revision) throw Error("Potential Path revision changed.");
          return reply;
        },
        generate: async historicalFetchService => {
          const { output, seriesMap } = await this.generateLevelsWithWatchlistConfiguration({
            symbol, historicalFetchService, referencePriceOverride: undefined,
          });
          const available = output.metadata.availableTimeframes ?? [];
          if (available.length === 0 || available.some(timeframe => {
            const frame = seriesMap[timeframe];
            return frame.provider !== "alpaca" || frame.providerMetadata?.adjustment !== "split";
          })) {
            throw Error("Corrected Potential Path history is incomplete.");
          }
          return output;
        },
      }),
      render: (symbol, output, patch) => {
        const price = "latestPrice" in patch ? patch.latestPrice : this.resolveLevelSeedReferencePrice(symbol) ?? output.metadata.referencePrice;
        if (!price || !("updatedAt" in patch)) return null;
        return buildLiveWatchlistPotentialPathPresentation(buildLevelSnapshotPayloadFromEngineOutput({
          symbol, currentPrice: price, timestamp: patch.updatedAt, output,
        }));
      },
      publish: async symbol => {
        if (!this.liveWatchlistPublisher || !this.isWatchlistPublicationApproved({ symbol, cards: {} })) return;
        const updatedAt = options.now?.() ?? Date.now();
        const view = options.levelStore.getLevels(symbol)
          ? buildLiveWatchlistPotentialPathPresentation(this.buildLevelSnapshotPayload(symbol, updatedAt)) : null;
        const patch = this.projectCurrentPotentialPath({ symbol, updatedAt, levelMap: view?.levelMap ?? null,
          cards: { fullLadder: view?.fullLadderCard ?? null, nearestSupportResistance: view?.nearestSupportResistanceCard ?? null } });
        if ("cards" in patch && patch.levelMap) await this.liveWatchlistPublisher.publish(patch);
      },
    });
    this.liveWatchlistPublisher =
      options.liveWatchlistPublisher === undefined
        ? createLiveWatchlistPublisherFromEnv(process.env, {
            projectPotentialPath: patch => this.projectCurrentPotentialPath(patch),
            authorizePublication: (patch) => this.isWatchlistPublicationApproved(patch),
          })
        : options.liveWatchlistPublisher;
    this.liveWatchlistPublisher?.onPublished?.((patch) => {
      this.acknowledgeTradersLinkAiReadPublication(patch);
    });
    this.levelProvenanceMode = resolveLiveWatchlistLevelProvenanceMode(
      options.levelProvenanceMode ??
        process.env[LIVE_WATCHLIST_LEVEL_PROVENANCE_MODE_ENV],
    );
    this.loadMarketStructureStoryMemory();

    const runtimeSettings = resolveLevelRuntimeSettings();
    this.levelEngine = new LevelEngine(options.candleFetchService, undefined, {
      runtimeMode: runtimeSettings.mode,
      compareActivePath: runtimeSettings.compareActivePath,
      fallbackFiveMinuteFetchService: options.levelIntradayFallbackCandleFetchService ?? undefined,
      onComparisonLog: runtimeSettings.compareLoggingEnabled
        ? (entry) => {
            console.log(JSON.stringify(entry));
          }
        : undefined,
    });
    this.startupCachedLevelEngine = options.startupCachedCandleFetchService
      ? new LevelEngine(options.startupCachedCandleFetchService, undefined, {
          runtimeMode: runtimeSettings.mode,
          compareActivePath: runtimeSettings.compareActivePath,
        })
      : null;
    this.watchlistStore = options.watchlistStore ?? new WatchlistStore();
    options.discordAlertRouter.setPublicationAuthorizer?.((symbol) => {
      const entry = this.watchlistStore.getEntry(symbol);
      // Legacy activation creates the thread before the entry. New reviewed
      // activation must persist its cycle first so this check can hold it.
      if (this.privateTransitionMarkers.has(symbol) || entry?.watchlistGroup === "private") return false;
      if (!entry?.publicationReview) return true;
      return this.isWatchlistPublicationApproved({ symbol, cards: {} });
    });
    this.watchlistStatePersistence =
      options.watchlistStatePersistence ?? new WatchlistStatePersistence();
    this.postingPolicySettings = getLiveThreadPostingPolicySettings(
      options.postingProfile ?? resolveLiveThreadPostingProfile(process.env.WATCHLIST_POSTING_PROFILE),
    );
    this.optionalPostSettleDelayMs = Math.max(0, options.optionalPostSettleDelayMs ?? 0);
    this.levelSeedTimeoutMs = Math.max(0, options.levelSeedTimeoutMs ?? LEVEL_SEED_TIMEOUT_MS);
    this.queuedActivationSeedGraceTimeoutMs = Math.max(
      0,
      options.queuedActivationSeedGraceTimeoutMs ?? QUEUED_ACTIVATION_SEED_GRACE_TIMEOUT_MS,
    );
    this.activationAutoRetryDelayMs = Math.max(
      0,
      options.activationAutoRetryDelayMs ?? ACTIVATION_AUTO_RETRY_DELAY_MS,
    );
    this.activationMaxAutoRetries = Math.max(
      0,
      Math.floor(options.activationMaxAutoRetries ?? ACTIVATION_MAX_AUTO_RETRIES),
    );
    this.activationStuckWarningMs = Math.max(
      0,
      options.activationStuckWarningMs ?? ACTIVATION_STUCK_WARNING_MS,
    );
    this.levelTouchSupersedeDelayMs = Math.max(
      0,
      options.levelTouchSupersedeDelayMs ?? LEVEL_TOUCH_SUPERSEDE_DELAY_MS,
    );
    this.fastLevelClearCoalesceMs = Math.max(
      0,
      options.fastLevelClearCoalesceMs ?? FAST_LEVEL_CLEAR_COALESCE_MS,
    );
    this.historicalLookbackBars = {
      daily: Math.max(
        1,
        Math.floor(
          options.historicalLookbackBars?.daily ??
            DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS.daily,
        ),
      ),
      "4h": Math.max(
        1,
        Math.floor(
          options.historicalLookbackBars?.["4h"] ??
            DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS["4h"],
        ),
      ),
      "5m": Math.max(
        1,
        Math.floor(
          options.historicalLookbackBars?.["5m"] ??
            DEFAULT_MANUAL_WATCHLIST_HISTORICAL_LOOKBACKS["5m"],
        ),
      ),
    };
  }

  getHistoricalLookbackBars(): ManualWatchlistHistoricalLookbacks {
    return { ...this.historicalLookbackBars };
  }

  setHistoricalLookbackBars(value: ManualWatchlistHistoricalLookbacks): void {
    for (const timeframe of ["daily", "4h", "5m"] as const) {
      if (!Number.isSafeInteger(value[timeframe]) || value[timeframe] <= 0) throw new Error("Invalid historical lookback.");
    }
    Object.assign(this.historicalLookbackBars, value);
  }

  private emitLifecycle(
    event: ManualWatchlistLifecycleEventName,
    payload: {
      symbol?: string;
      threadId?: string | null;
      details?: Record<string, string | number | boolean | null>;
    } = {},
  ): void {
    const lifecycleEvent: ManualWatchlistLifecycleEvent = {
      type: "manual_watchlist_lifecycle",
      event,
      timestamp: Date.now(),
      symbol: payload.symbol,
      threadId: payload.threadId,
      details: payload.details,
    };
    this.options.lifecycleListener?.(lifecycleEvent);
  }

  private persistWatchlist(): void {
    this.watchlistStatePersistence.save(this.watchlistStore.getEntries());
  }

  private restoreTradersLinkAiReadRefreshStates(activeEntries: WatchlistEntry[]): void {
    let archivedBySymbol = new Map<string, unknown>();
    try {
      const archive = new LiveWatchlistAuditArchivePersistence(
        process.env.LIVE_WATCHLIST_AUDIT_ARCHIVE_PATH?.trim() ||
          DEFAULT_LIVE_WATCHLIST_AUDIT_ARCHIVE_FILE,
      ).load();
      archivedBySymbol = new Map(
        archive.symbols.map((symbol) => [normalizeSymbol(symbol.symbol), symbol]),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[TradersLinkAiRead] Could not recover published read boundaries: ${message}`);
    }

    for (const entry of activeEntries) {
      let state = entry.tradersLinkAiReadBoundaryState;
      if (!state) {
        const archived = archivedBySymbol.get(entry.symbol) as
          | { cards?: Record<string, { body?: unknown } | null> }
          | undefined;
        const recovered = parseArchivedTradersLinkAiReadRefreshState(
          archived?.cards?.tradersLinkAiRead?.body,
        );
        if (
          recovered &&
          (entry.activatedAt === undefined || recovered.generatedAt >= entry.activatedAt)
        ) {
          state = recovered;
          this.watchlistStore.patchEntry(entry.symbol, {
            tradersLinkAiReadBoundaryState: recovered,
          });
        }
      }
      const archived = archivedBySymbol.get(entry.symbol) as
        | { cards?: Record<string, { body?: unknown } | null> }
        | undefined;
      const lifecyclePlan = parseArchivedTradersLinkAiLifecyclePlan(
        archived?.cards?.tradersLinkAiRead?.body,
      );
      const restoreTime = this.options.now?.() ?? Date.now();
      if (
        lifecyclePlan &&
        (entry.activatedAt === undefined || lifecyclePlan.generatedAt >= entry.activatedAt) &&
        isSameNewYorkTradingDate(lifecyclePlan.generatedAt, restoreTime) &&
        isSameNewYorkTradingDate(lifecyclePlan.dataAsOf, restoreTime)
      ) {
        this.aiReadLifecyclePlanBySymbol.set(entry.symbol, lifecyclePlan);
      }
      if (state) {
        this.aiReadState.set(entry.symbol, state);
      }
    }
  }

  private recordMissingTradersLinkAiReadsOnStartup(): void {
    const timestamp = this.options.now?.() ?? Date.now();
    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (
        entry.tradersLinkAiReadCardVisible === false ||
        entry.tradersLinkAiReadBoundaryState ||
        entry.pendingTradersLinkAiReadGeneration ||
        entry.tradersLinkAiReadFailure
      ) {
        continue;
      }
      this.recordTradersLinkAiReadRunOutcome({
        symbol: entry.symbol,
        trigger: "startup",
        stage: "startup",
        outcome: "missing",
        reason: "Active ticker has no published read, pending generation, or recorded failure after runtime startup.",
        dedupeKey: `startup-missing:${entry.symbol}:${entry.activatedAt ?? "unknown"}`,
        occurredAt: timestamp,
      });
    }
  }

  isTradersLinkAiReadConfigured(): boolean {
    return Boolean(
      this.options.tradersLinkAiReadService && this.liveWatchlistPublisher,
    );
  }

  projectCurrentPotentialPath(patch: LiveWatchlistPublishedPatch) {
    return this.pathCorrections?.project(patch) ?? patch;
  }

  isWatchlistPublicationApproved(patch: WatchlistPublicationCheck): boolean {
    if (!("symbol" in patch)) return true;
    const entry = this.watchlistStore.getEntry(patch.symbol);
    if ("status" in patch && patch.status === "deactivated" && entry) {
      const admittedAt = entry.aiReadAdmission?.timestamp ?? entry.activatedAt;
      if (entry.active || !("updatedAt" in patch) ||
        (admittedAt !== undefined && patch.updatedAt < admittedAt)) return false;
    }
    const privateMarker = "watchlistGroup" in patch && patch.watchlistGroup === "private";
    if (this.privateTransitionMarkers.has(patch.symbol)) return this.privateTransitionMarkers.get(patch.symbol) === patch;
    if (privateMarker && entry?.watchlistGroup !== "private") return false;
    if (entry?.watchlistGroup === "private" && "watchlistGroup" in patch && patch.watchlistGroup === "private" && "cards" in patch && Object.keys(patch.cards ?? {}).length === 0) return true;
    if (entry?.watchlistGroup === "private") return false;
    if (isWatchlistRemovalPatch(patch)) return true;
    if (!entry) return false;
    if (!("status" in patch && patch.status === "deactivated")) {
      // Ordinary activation publishes its first snapshot before becoming
      // active. Outside that preparation state, late data cannot revive a
      // removed ticker. Admission time also fences out an older post's outbox.
      if (!entry.active && entry.lifecycle !== "activating") return false;
      if (entry.aiReadAdmission && "updatedAt" in patch &&
        (!Number.isFinite(patch.updatedAt) || patch.updatedAt < entry.aiReadAdmission.timestamp)) return false;
    }
    return isWatchlistPatchApproved(patch, entry.publicationReview,
      (id) => this.options.tradersLinkAiReadReviewStore?.read(id) ?? null);
  }

  getTradersLinkAiReadGenerationSettings(): TradersLinkAiReadGenerationSettings {
    return { ...this.tradersLinkAiReadGenerationSettings };
  }

  getTradersLinkAiReadReviewControls() {
    return { automaticUpdatesEnabled: this.tradersLinkAiReadGenerationSettings.automaticUpdatesEnabled,
      reviewBeforePublishingEnabled: this.reviewBeforePublishingEnabled,
      autoPublishBoundaryRefreshes: this.autoPublishBoundaryRefreshes,
      notifyAutomaticAnalysisUpdates: this.notifyAutomaticAnalysisUpdates,
      failureRecoveryVisible: this.failureRecoveryVisible,
      ownerReviewNotificationsEnabled: this.ownerReviewNotificationsEnabled,
      ownerReviewDiscordEnabled: this.ownerReviewDiscordEnabled,
      boundaryRefreshEnabled: this.tradersLinkAiReadBoundaryRefreshSettings.enabled,
      analysisFormat: this.analysisFormat };
  }

  setAutomaticAnalysisPublicationControls(input: { notifyAutomaticAnalysisUpdates?: boolean; autoPublishBoundaryRefreshes?: boolean; ownerReviewNotificationsEnabled?: boolean; ownerReviewDiscordEnabled?: boolean }): void {
    if (input.notifyAutomaticAnalysisUpdates !== undefined) this.notifyAutomaticAnalysisUpdates = input.notifyAutomaticAnalysisUpdates;
    if (input.autoPublishBoundaryRefreshes !== undefined) this.autoPublishBoundaryRefreshes = input.autoPublishBoundaryRefreshes;
    if (input.ownerReviewNotificationsEnabled !== undefined) this.ownerReviewNotificationsEnabled = input.ownerReviewNotificationsEnabled;
    if (input.ownerReviewDiscordEnabled !== undefined) this.ownerReviewDiscordEnabled = input.ownerReviewDiscordEnabled;
  }

  getAutomaticAnalysisEvents() {
    const since = (this.options.now?.() ?? Date.now()) - 60 * 60 * 1000;
    const events: Array<Record<string, unknown>> = [];
    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (!entry.publicationReview?.required) continue;
      const review = this.options.tradersLinkAiReadReviewStore?.read(entry.publicationReview.cycleId);
      if (!review || review.cancelled) continue;
      const draft = review.draft;
      if (draft && draft.at >= since && (draft.body.kind === "original" || draft.body.kind === "edit") &&
          (!review.approved || review.approved.body.kind !== "approve" || review.approved.body.draftRevision !== draft.revision)) {
        const generationId = (draft.body.payload as { generationId?: string }).generationId;
        const automatic = review.events.some(e => e.body.kind === "generation" && e.body.generationId === generationId && e.body.trigger === "boundary_cross");
        if (automatic) events.push({ kind: "review", symbol: entry.symbol, cycleId: review.cycleId,
          draftRevision: draft.revision, generationId, at: draft.at });
      }
      for (const event of review.events) {
        if (event.at < since || event.actor !== "runtime:automatic-boundary" || event.body.kind !== "approve") continue;
        events.push({ kind: "publication", symbol: entry.symbol, cycleId: review.cycleId,
          draftRevision: event.body.draftRevision, expectedHead: event.revision - 1,
          actor: event.actor, at: event.at,
          review: { symbol: entry.symbol, cycleId: review.cycleId, cancelled: false, events: [
            { revision: event.revision, actor: event.actor, at: event.at, body: { kind: "approve",
              draftRevision: event.body.draftRevision, publication: { notificationKind: event.body.publication?.notificationKind,
                notifyUsers: event.body.publication?.notifyUsers,
                // The bounded event feed omits older approvals and card bodies.
                // Freeze classification from the full acknowledged history here;
                // the receiver cannot reconstruct it from this projection alone.
                analysisUpdateContext: analysisUpdateContextFromReview(review, event.revision) } } },
            ...review.events.filter(e => e.body.kind === "delivery" && e.body.channel === "website" &&
              e.body.status === "acknowledged" && e.body.approvalRevision === event.revision),
          ] },
        });
      }
    }
    return { settings: this.getTradersLinkAiReadReviewControls(), events };
  }

  setTradersLinkAiReadAnalysisFormat(format: "current" | "simple"): void {
    this.analysisFormat = format;
  }

  setTradersLinkAiReadReviewBeforePublishing(enabled: boolean): void {
    // Applies to future admissions/replacements. Existing review cycles remain frozen.
    this.reviewBeforePublishingEnabled = enabled;
  }

  setTradersLinkAiReadGenerationSettings(
    input: Omit<TradersLinkAiReadGenerationSettings, "automaticUpdatesEnabled"> &
      Partial<Pick<TradersLinkAiReadGenerationSettings, "automaticUpdatesEnabled">>,
  ): TradersLinkAiReadGenerationSettings {
    this.tradersLinkAiReadGenerationSettings = {
      enabled: input.enabled === true,
      automaticUpdatesEnabled:
        input.automaticUpdatesEnabled ?? this.tradersLinkAiReadGenerationSettings.automaticUpdatesEnabled,
      premarketEnabled: input.premarketEnabled === true,
      regularEnabled: input.regularEnabled === true,
      postmarketEnabled: input.postmarketEnabled === true,
      topRegularActivationEnabled: input.topRegularActivationEnabled === true,
    };
    this.refreshAiReadBoundLifecycleLabelVisibility();
    return this.getTradersLinkAiReadGenerationSettings();
  }

  getTradersLinkAiReadBoundaryRefreshSettings(): TradersLinkAiReadBoundaryRefreshSettings {
    return { ...this.tradersLinkAiReadBoundaryRefreshSettings };
  }

  setTradersLinkAiReadBoundaryRefreshSettings(
    input: TradersLinkAiReadBoundaryRefreshSettings,
  ): TradersLinkAiReadBoundaryRefreshSettings {
    if (
      !Number.isInteger(input.maxPerTickerPerNewYorkDate) ||
      input.maxPerTickerPerNewYorkDate < 0 ||
      input.maxPerTickerPerNewYorkDate > 1_000
    ) {
      throw new Error("Automatic boundary refreshes per ticker must be a whole number between 0 and 1,000.");
    }
    this.tradersLinkAiReadBoundaryRefreshSettings = {
      enabled: input.enabled === true,
      maxPerTickerPerNewYorkDate: input.maxPerTickerPerNewYorkDate,
    };
    return this.getTradersLinkAiReadBoundaryRefreshSettings();
  }

  private lifecycleLabelsVisibleForSymbol(
    symbol: string,
    timestamp = this.options.now?.() ?? Date.now(),
  ): boolean {
    return (
      this.watchlistLifecycleLabelsVisible &&
      this.getTradersLinkAiReadGenerationAvailability(timestamp, {
        symbol,
      }).allowed
    );
  }

  private refreshAiReadBoundLifecycleLabelVisibility(): void {
    if (!this.liveWatchlistPublisher) return;
    const timestamp = this.options.now?.() ?? Date.now();
    for (const entry of this.watchlistStore.getActiveEntries()) {
      void this.liveWatchlistPublisher.publish({
        symbol: entry.symbol,
        status: "live",
        updatedAt: timestamp,
        watchlistLifecycleLabelsVisible:
          this.lifecycleLabelsVisibleForSymbol(entry.symbol, timestamp),
        cards: {},
      }).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          `[ManualWatchlistRuntimeManager] Failed to refresh AI Read-bound lifecycle labels for ${entry.symbol}: ${message}`,
        );
      });
    }
  }

  getTradersLinkAiReadGenerationAvailability(
    timestamp = this.options.now?.() ?? Date.now(),
    context: {
      symbol?: string;
      requestedTrigger?: TradersLinkAiReadRequestedTrigger;
    } = {},
  ): {
    allowed: boolean;
    session: "premarket" | "regular" | "postmarket" | "closed";
    reason: string | null;
    topRegularActivationOverrideApplied: boolean;
  } {
    const session = classifyUsEquityMarketSession(timestamp).session;
    if (!this.tradersLinkAiReadGenerationSettings.enabled) {
      return {
        allowed: false,
        session,
        reason: "AI Read generation is disabled.",
        topRegularActivationOverrideApplied: false,
      };
    }
    const symbol = context.symbol ? normalizeSymbol(context.symbol) : "";
    const entry = symbol ? this.watchlistStore.getEntry(symbol) : undefined;
    if (entry?.automaticAnalysisEnabled === false && context.requestedTrigger !== "manual") {
      return { allowed: false, session, reason: "Automatic analysis is disabled for this ticker. Use manual refresh to add an analysis.", topRegularActivationOverrideApplied: false };
    }
    if (context.requestedTrigger === "activation" && entry?.aiReadAdmission?.initialGenerationEnabled === false) {
      return { allowed: false, session, reason: "Initial AI generation was disabled when this ticker was added. Use manual refresh.",
        topRegularActivationOverrideApplied: false };
    }
    if (context.requestedTrigger === "activation" && !this.tradersLinkAiReadGenerationSettings.automaticUpdatesEnabled && entry?.publicationReview?.cycleId) {
      const savedReview = this.options.tradersLinkAiReadReviewStore?.read(entry.publicationReview.cycleId);
      if (!savedReview || savedReview.events.some(event => event.body.kind === "generation" || event.body.kind === "original")) {
        return { allowed: false, session,
          reason: savedReview ? "An initial analysis request is already recorded. Use manual refresh for another analysis." : "Owner review history is unavailable.",
          topRegularActivationOverrideApplied: false };
      }
    }
    if (entry?.publicationReview?.required && context.requestedTrigger && context.requestedTrigger !== "manual") {
      const review = this.options.tradersLinkAiReadReviewStore?.read(entry.publicationReview.cycleId);
      const approval = review?.approved?.body;
      // Existing public data is not approval of the newest request. A failed
      // generation also waits for an owner decision instead of retrying on ticks.
      const pendingRequest = review?.events.some(event => event.body.kind === "generation" &&
        event.revision > (review.approved?.revision ?? 0));
      const pendingDraft = review?.draft && (approval?.kind !== "approve" ||
        review.draft.revision !== approval.draftRevision);
      if (!review || review.cancelled || review.symbol !== symbol || pendingRequest || pendingDraft ||
        (context.requestedTrigger !== "activation" && !this.isWatchlistPublicationApproved({ symbol, cards: {} }))) {
        return { allowed: false, session, reason: "Ticker is awaiting owner review.", topRegularActivationOverrideApplied: false };
      }
    }
    if (
      context.requestedTrigger &&
      context.requestedTrigger !== "manual" &&
      !this.tradersLinkAiReadGenerationSettings.automaticUpdatesEnabled &&
      !(context.requestedTrigger === "activation" && entry &&
        !entry.tradersLinkAiReadBoundaryState &&
        !entry.pendingTradersLinkAiReadGeneration &&
        !entry.tradersLinkAiReadFailure)
    ) {
      return {
        allowed: false,
        session,
        reason: "Automatic AI updates are disabled. Use manual refresh for another analysis.",
        topRegularActivationOverrideApplied: false,
      };
    }
    // Preserve the legacy Top Regular setting, but it must not bypass the
    // owner's master/session controls in the review-before-publication flow.
    if (session === "closed") {
      const ownerRequested = context.requestedTrigger === undefined || context.requestedTrigger === "manual" ||
        (context.requestedTrigger === "activation" && entry?.tags.includes("manual") === true);
      return {
        allowed: ownerRequested,
        session,
        reason: ownerRequested ? null : "Market is closed. Add a ticker or use manual refresh for an analysis; automatic updates are paused.",
        topRegularActivationOverrideApplied: false,
      };
    }
    const enabled = session === "premarket"
      ? this.tradersLinkAiReadGenerationSettings.premarketEnabled
      : session === "regular"
        ? this.tradersLinkAiReadGenerationSettings.regularEnabled
        : this.tradersLinkAiReadGenerationSettings.postmarketEnabled;
    return {
      allowed: enabled,
      session,
      reason: enabled ? null : `AI Read generation is disabled during ${session}.`,
      topRegularActivationOverrideApplied: false,
    };
  }

  getTradersLinkAiReadDailyCostBudget(): { enabled: boolean; dailyLimitUsd: number } {
    return { ...this.tradersLinkAiReadDailyCostBudget };
  }

  setTradersLinkAiReadDailyCostBudget(input: {
    enabled: boolean;
    dailyLimitUsd: number;
  }): { enabled: boolean; dailyLimitUsd: number } {
    if (!Number.isFinite(input.dailyLimitUsd) || input.dailyLimitUsd < 0.01 || input.dailyLimitUsd > 10_000) {
      throw new Error("The TradersLink AI Read daily budget must be between $0.01 and $10,000.00.");
    }
    this.tradersLinkAiReadDailyCostBudget = {
      enabled: input.enabled === true,
      dailyLimitUsd: Math.round(input.dailyLimitUsd * 100) / 100,
    };
    return this.getTradersLinkAiReadDailyCostBudget();
  }

  getTradersLinkAiReadDailyCostBudgetStatus() {
    const ledger = this.options.tradersLinkAiReadCostLedger;
    if (!ledger) {
      return {
        ...this.tradersLinkAiReadDailyCostBudget,
        spentUsd: 0,
        guardedSpendUsd: 0,
        unpricedRequestCount: 0,
        unpricedReserveUsd: 0,
        projectedNextRequestUsd: 0,
        remainingUsd: this.tradersLinkAiReadDailyCostBudget.dailyLimitUsd,
        canStartRequest: !this.tradersLinkAiReadDailyCostBudget.enabled,
        blockReason: this.tradersLinkAiReadDailyCostBudget.enabled
          ? "Expense ledger is unavailable, so the budget guard cannot safely estimate today's spend."
          : null,
      };
    }
    return ledger.getDailyCostBudgetStatus(this.tradersLinkAiReadDailyCostBudget);
  }

  getTradersLinkAiReadCostSnapshot() {
    const ledger = this.options.tradersLinkAiReadCostLedger;
    if (!ledger) {
      return {
        dailyCostBudgetStatus: this.getTradersLinkAiReadDailyCostBudgetStatus(),
        summary: null,
      };
    }
    const now = this.options.now?.() ?? Date.now();
    const entries = ledger.load();
    const summary = ledger.summarize(now, entries);
    return {
      dailyCostBudgetStatus: ledger.getDailyCostBudgetStatus(
        { ...this.tradersLinkAiReadDailyCostBudget, now },
        entries,
        summary,
      ),
      summary,
    };
  }

  private recordTradersLinkAiReadRunEvent(
    event: Omit<TradersLinkAiReadRunEvent, "version" | "eventId" | "occurredAt"> & {
      occurredAt?: number;
    },
  ): void {
    this.options.tradersLinkAiReadRunLedger?.record(event);
  }

  private recordTradersLinkAiReadRunOutcome(params: {
    symbol: string;
    trigger: string;
    stage: TradersLinkAiReadRunStage;
    outcome: TradersLinkAiReadRunOutcome;
    runId?: string;
    reason?: string;
    dedupeKey?: string;
    occurredAt?: number;
    generationId?: string;
    model?: string;
    reasoningEffort?: WatchlistReasoningEffort;
    dataAsOf?: number;
  }): void {
    this.recordTradersLinkAiReadRunEvent({
      symbol: normalizeSymbol(params.symbol),
      trigger: params.trigger,
      stage: params.stage,
      outcome: params.outcome,
      ...(params.runId ? { runId: params.runId } : {}),
      ...(params.reason ? { reason: params.reason.slice(0, 500) } : {}),
      ...(params.dedupeKey ? { dedupeKey: params.dedupeKey } : {}),
      ...(params.occurredAt ? { occurredAt: params.occurredAt } : {}),
      ...(params.generationId ? { generationId: params.generationId } : {}),
      ...(params.model ? { model: params.model } : {}),
      ...(params.reasoningEffort ? { reasoningEffort: params.reasoningEffort } : {}),
      ...(params.dataAsOf ? { dataAsOf: params.dataAsOf } : {}),
    });
  }

  getTradersLinkAiReadAudit(options: {
    symbol?: string;
    limit?: number;
    includeFullHistory?: boolean;
  } = {}): {
    generatedAt: number;
    storagePath: string | null;
    summary: TradersLinkAiReadAuditSummary;
    recentEvents: TradersLinkAiReadRunEvent[];
    currentEntries: Array<{
      symbol: string;
      active: boolean;
      lifecycle?: WatchlistLifecycleState;
      status: "published" | "failed" | "publishing_pending" | "missing" | "hidden" | "inactive";
      reason?: string;
      confidence?: string;
      lastReadGeneratedAt?: number;
      activatedAt?: number;
      attemptCount: number;
      requestCount: number;
      latestFailureAt?: number;
      latestFailureStage?: string;
    }>;
  } {
    const ledger = this.options.tradersLinkAiReadRunLedger;
    const symbol = options.symbol?.trim().toUpperCase();
    const auditEntries = this.watchlistStore.getEntries()
      .filter((entry) => !symbol || entry.symbol === symbol);
    const events = ledger?.load() ?? [];
    const filteredEvents = events.filter((event) => !symbol || event.symbol === symbol);
    const eventsBySymbol = new Map<string, TradersLinkAiReadRunEvent[]>();
    for (const event of filteredEvents) {
      const existing = eventsBySymbol.get(event.symbol) ?? [];
      existing.push(event);
      eventsBySymbol.set(event.symbol, existing);
    }
    const currentEntries = auditEntries
      .map((entry) => {
        const entryEvents = eventsBySymbol.get(entry.symbol) ?? [];
        const lastPublishedAt = entry.tradersLinkAiReadBoundaryState?.generatedAt ?? 0;
        const latestFailedEvent = entryEvents.find((event) =>
          event.outcome === "failed" && event.occurredAt >= lastPublishedAt,
        );
        const status = (entry.tradersLinkAiReadCardVisible === false
          ? "hidden"
          : !entry.active
            ? "inactive"
            : entry.tradersLinkAiReadFailure || latestFailedEvent
              ? "failed"
              : entry.pendingTradersLinkAiReadGeneration
                ? "publishing_pending"
                : entry.tradersLinkAiReadBoundaryState
                  ? "published"
                  : "missing") as "published" | "failed" | "publishing_pending" | "missing" | "hidden" | "inactive";
        return {
          symbol: entry.symbol,
          active: entry.active,
          lifecycle: entry.lifecycle,
          status,
          ...(entry.tradersLinkAiReadFailure
            ? { reason: `${entry.tradersLinkAiReadFailure.stage}: ${entry.tradersLinkAiReadFailure.reason}` }
            : latestFailedEvent?.reason
              ? { reason: `${latestFailedEvent.stage}: ${latestFailedEvent.reason}` }
            : status === "missing"
              ? { reason: "No published read, pending generation, or recorded failure is present." }
              : {}),
          ...(entry.tradersLinkAiReadConfidence
            ? { confidence: entry.tradersLinkAiReadConfidence }
            : {}),
          ...(entry.tradersLinkAiReadBoundaryState?.generatedAt
            ? { lastReadGeneratedAt: entry.tradersLinkAiReadBoundaryState.generatedAt }
            : {}),
          ...(entry.activatedAt ? { activatedAt: entry.activatedAt } : {}),
          attemptCount: entryEvents.filter((event) => event.stage === "attempt").length,
          requestCount: entryEvents.filter(
            (event) => event.stage === "request" && event.outcome === "request_started",
          ).length,
          ...(latestFailedEvent
            ? {
                latestFailureAt: latestFailedEvent.occurredAt,
                latestFailureStage: latestFailedEvent.failureStage ?? latestFailedEvent.stage,
              }
            : {}),
        };
      });
    return {
      generatedAt: Date.now(),
      storagePath: ledger?.filePath ?? null,
      summary: ledger?.summarize(filteredEvents) ?? {
        eventCount: 0,
        byOutcome: {},
        byStage: {},
        bySymbol: [],
      },
      recentEvents: options.includeFullHistory && symbol
        ? filteredEvents
        : filteredEvents
          .slice()
          .sort((left, right) => right.occurredAt - left.occurredAt)
          .slice(0, options.limit ?? 100),
      currentEntries,
    };
  }

  private async buildTradersLinkAiReadPriceActionContext(
    symbolInput: string,
    dataAsOf: number,
    personal?: { output: LevelEngineOutput; seriesMap: Record<CandleTimeframe, CandleProviderResponse> },
  ): Promise<TradersLinkAiReadPriceActionContext> {
    const symbol = normalizeSymbol(symbolInput);
    const storedSeries = personal?.seriesMap ?? this.chartThesisSeriesMapBySymbol.get(symbol);
    let oneMinuteCandles: Candle[] = [];
    let intradayCandles = normalizePullbackCandles(
      personal ? personal.seriesMap["5m"].candles : this.technicalContextCandleStore.getCandles(symbol),
    );
    let dailyCandles = normalizePullbackCandles(storedSeries?.daily.candles ?? []);
    let fourHourCandles = normalizePullbackCandles(storedSeries?.["4h"].candles ?? []);
    let source = (personal ? personal.seriesMap["5m"].provider : this.technicalContextProviderBySymbol.get(symbol)) ?? "runtime raw OHLCV";
    let recentIntradayProvider = source;
    const service = this.options.recentIntradayCandleFetchService;
    const moomooCandleLoader = this.options.tradersLinkAiReadMoomooCandleLoader;
    const historicalLoader = this.options.tradersLinkAiReadHistoricalCandleLoader;
    const fetchAsOf = Math.max(dataAsOf, this.options.now?.() ?? Date.now());
    const historicalCoverageRequirement = resolveTradersLinkAiReadHistoricalCoverageRequirement(
      personal?.output ?? this.options.levelStore.getLevels(symbol),
      fetchAsOf,
    );

    if (moomooCandleLoader) {
      try {
        const fetched = await moomooCandleLoader({ symbol, asOfTimeMs: fetchAsOf });
        oneMinuteCandles = normalizePullbackCandles([...fetched.oneMinuteCandles]);
        intradayCandles = normalizePullbackCandles([...fetched.fiveMinuteCandles]);
        if (intradayCandles.length > 0 || oneMinuteCandles.length > 0) {
          recentIntradayProvider = fetched.provider === "alpaca" ? "Alpaca" : "Moomoo Open API";
          source = `${recentIntradayProvider} current-session OHLCV`;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[TradersLinkAiRead] Platform same-day candle lookup failed for ${symbol}: ${message}`);
      }
    } else if (service) {
      const [oneMinuteResult, intradayResult, dailyResult] = await Promise.allSettled([
        service.fetchCandles({
          symbol,
          timeframe: "1m",
          lookbackBars: TRADERSLINK_AI_READ_1M_FETCH_BARS,
          endTimeMs: fetchAsOf,
          preferredProvider: "yahoo",
        }),
        service.fetchCandles({
          symbol,
          timeframe: "5m",
          lookbackBars: TRADERSLINK_AI_READ_5M_FETCH_BARS,
          endTimeMs: fetchAsOf,
          preferredProvider: "yahoo",
        }),
        service.fetchCandles({
          symbol,
          timeframe: "daily",
          lookbackBars: historicalCoverageRequirement.requestedDailyBars,
          endTimeMs: fetchAsOf,
          preferredProvider: "yahoo",
        }),
      ]);
      if (oneMinuteResult.status === "fulfilled") {
        const fetchedOneMinute = normalizePullbackCandles(oneMinuteResult.value.candles);
        if (fetchedOneMinute.length > 0) {
          oneMinuteCandles = fetchedOneMinute;
        }
      }
      if (intradayResult.status === "fulfilled") {
        const fetchedIntraday = normalizePullbackCandles(intradayResult.value.candles);
        if (fetchedIntraday.length > 0) {
          intradayCandles = fetchedIntraday;
          recentIntradayProvider = intradayResult.value.provider;
          source = `${intradayResult.value.provider} full-session OHLCV`;
        }
      }
      if (dailyResult.status === "fulfilled") {
        const fetchedDaily = normalizePullbackCandles(dailyResult.value.candles);
        if (fetchedDaily.length > 0) {
          dailyCandles = fetchedDaily;
        }
      }
    }

    if (historicalLoader) {
      const closedWindow = closedMarketAnalysisWindow(fetchAsOf);
      const completedWindow = buildTradersLinkAiCompletedSessionWindow(
        intradayCandles,
        // The primary request now covers the last completed date when closed;
        // request its preceding trading day for the usual two-session context.
        closedWindow ? closedWindow.toTimeMs - 1 : fetchAsOf,
      );
      const completedIntradayPromise = completedWindow
        ? historicalLoader({
            symbol,
            fromTimeMs: completedWindow.fromTimeMs,
            toTimeMs: completedWindow.toTimeMs,
            timeframes: ["5m"],
            nowMs: fetchAsOf,
          })
        : Promise.resolve(null);
      const dailyPromise = historicalLoader({
        symbol,
        fromTimeMs: historicalCoverageRequirement.requiredEarliestDailyCandleAt ??
          fetchAsOf - 183 * 24 * 60 * 60 * 1_000,
        toTimeMs: fetchAsOf,
        timeframes: ["daily"],
        nowMs: fetchAsOf,
      });
      const fourHourPromise = historicalLoader({
        symbol,
        fromTimeMs: fetchAsOf - 93 * 24 * 60 * 60 * 1_000,
        toTimeMs: fetchAsOf,
        timeframes: ["4h"],
        nowMs: fetchAsOf,
      });
      const [completedIntradayResult, historicalDailyResult, historicalFourHourResult] = await Promise.allSettled([
        completedIntradayPromise,
        dailyPromise,
        fourHourPromise,
      ]);

      if (completedIntradayResult.status === "fulfilled" && completedIntradayResult.value) {
        const historicalSeries = completedIntradayResult.value.series.find(
          (series) => series.timeframe === "5m",
        );
        const historicalCandles = normalizePullbackCandles(historicalSeries?.candles ?? []);
        if (historicalSeries && historicalCandles.length > 0) {
          intradayCandles = mergeTradersLinkAiIntradayCandles(
            intradayCandles,
            historicalCandles,
            fetchAsOf,
          );
          source = `${recentIntradayProvider} current-session + ${historicalSeries.provider} completed-session OHLCV`;
        }
      } else if (completedIntradayResult.status === "rejected") {
        const message = completedIntradayResult.reason instanceof Error
          ? completedIntradayResult.reason.message
          : String(completedIntradayResult.reason);
        console.warn(
          `[TradersLinkAiRead] Completed-session candle lookup failed for ${symbol}; using recent-provider history: ${message}`,
        );
      }

      if (historicalFourHourResult.status === "fulfilled") {
        const series = historicalFourHourResult.value.series.find((item) => item.timeframe === "4h");
        const candles = normalizePullbackCandles(series?.candles ?? []);
        if (candles.length) fourHourCandles = candles;
      }
      if (historicalDailyResult.status === "fulfilled") {
        const dailySeries = historicalDailyResult.value.series.find(
          (series) => series.timeframe === "daily",
        );
        const historicalDailyCandles = normalizePullbackCandles(dailySeries?.candles ?? []);
        if (historicalDailyCandles.length > 0) {
          dailyCandles = historicalDailyCandles;
        }
      } else {
        const message = historicalDailyResult.reason instanceof Error
          ? historicalDailyResult.reason.message
          : String(historicalDailyResult.reason);
        console.warn(
          `[TradersLinkAiRead] Historical daily candle lookup failed for ${symbol}; using stored daily fallback: ${message}`,
        );
      }
    }

    if (!personal) this.aiReadHistoricalHigh.set(symbol, {
      date: newYorkDateKeyForTimestamp(fetchAsOf), high: availablePriorHigh(dailyCandles, fetchAsOf),
    });
    return {
      source,
      fetchedAt: Date.now(),
      priorRegularClose: datedPreviousRegularSession(dailyCandles, fetchAsOf).close,
      oneMinuteCandles,
      intradayCandles,
      dailyCandles,
      fourHourCandles,
      levelsOutput: personal?.output ?? this.options.levelStore.getLevels(symbol) ?? undefined,
      levelsSnapshotCutoff: dataAsOf,
      historicalCoverageRequirement,
    };
  }

  private readonly cancellableAnalysis = new Map<string, { runId: string; startedAt: number; controller: AbortController }>();
  private readonly cancelledAutomaticAnalysis = new Map<string, number | undefined>();
  getAnalysisGeneration(symbolInput: string) {
    const run = this.cancellableAnalysis.get(normalizeSymbol(symbolInput));
    return run ? { runId: run.runId, startedAt: run.startedAt, cancelling: run.controller.signal.aborted } : null;
  }
  cancelAnalysisGeneration(symbolInput: string, runId: string) {
    const symbol = normalizeSymbol(symbolInput), run = this.cancellableAnalysis.get(symbol);
    if (!run || run.runId !== runId) throw new Error("That analysis is no longer running. Refresh the ticker controls.");
    this.cancelledAutomaticAnalysis.set(symbol, this.watchlistStore.getEntry(symbol)?.tradersLinkAiReadBoundaryState?.generatedAt);
    run.controller.abort(new Error("Analysis cancelled by owner."));
    this.recordTradersLinkAiReadRunOutcome({ symbol, trigger: "manual", stage: "request", outcome: "skipped", runId, reason: "Analysis cancelled by owner. No replacement will be published." });
    return { cancelled: true };
  }

  private breakoutLifecycle?: WatchlistBreakoutLifecycle;
  private readonly breakoutSeeded = new Set<string>();
  private readonly breakoutWarnings = new Set<string>();
  private breakoutIdentity(entry: WatchlistEntry): string {
    return entry.indicatorPublicationIdentity ?? `${entry.symbol}:${entry.activatedAt ?? entry.publicationReview?.cycleId ?? "legacy"}`;
  }
  private crossedPublishedBreakout(symbol: string, priceAction?: TradersLinkAiReadPriceActionContext): CrossedBreakout | undefined {
    const entry=this.watchlistStore.getEntry(symbol);if(!entry?.active)return;
    const identity=this.breakoutIdentity(entry), ledger=this.breakoutLifecycle ??= new WatchlistBreakoutLifecycle();
    try {
      if(!this.breakoutSeeded.has(identity)) {
        const records: Array<{at:number;read:unknown}>=[];
        let review=entry.publicationReview?.cycleId ? this.options.tradersLinkAiReadReviewStore?.read(entry.publicationReview.cycleId) : undefined;
        const seen=new Set<string>();
        while(review && !seen.has(review.cycleId)) {
          seen.add(review.cycleId);
          for(const event of review.events) {
            if(event.body.kind!=="delivery" || event.body.channel!=="website" || event.body.status!=="acknowledged")continue;
            const revision=event.body.approvalRevision;
            const approval=review.events.find(item=>item.revision===revision);
            if(approval?.body.kind!=="approve")continue;
            const cards=approval.body.publication?.website.cards as {tradersLinkAiRead?:{body?:unknown}}|undefined;
            if(typeof cards?.tradersLinkAiRead?.body==='string') {
              try{records.push({at:event.at,read:JSON.parse(cards.tradersLinkAiRead.body)});}catch{/* An unreadable older card is not invented evidence. */}
            }
          }
          const actor=review.events[0]?.actor??"",prior=actor.startsWith("runtime:private:")?actor.slice("runtime:private:".length):"";
          review=prior?this.options.tradersLinkAiReadReviewStore?.read(prior):undefined;
        }
        for(const record of records.sort((a,b)=>a.at-b.at)) {
          const price=publishedBreakoutPrice(record.read);
          if(price!==null && record.at >= (entry.activatedAt??0)) {ledger.register(identity,symbol,price,record.at);break;}
        }
        this.breakoutSeeded.add(identity);
      }
      const now=this.options.now?.()??Date.now();
      if(typeof entry.lastPrice==='number' && typeof entry.lastPriceUpdateAt==='number')ledger.observe(identity,entry.lastPrice,entry.lastPriceUpdateAt,now);
      if(priceAction) {
        const cutoff=Math.min(now,priceAction.fetchedAt);
        ledger.observeBars(identity,priceAction.oneMinuteCandles??[],60000,cutoff);
        ledger.observeBars(identity,priceAction.intradayCandles,300000,cutoff);
      }
      this.breakoutWarnings.delete(identity);
      return ledger.crossed(identity);
    } catch { if(!this.breakoutWarnings.has(identity)){this.breakoutWarnings.add(identity);console.warn("[Watchlist] Breakout history could not be checked; saved analysis and owner controls remain available.");}return; }
  }
  private rememberPublishedBreakout(published: TradersLinkAiReadPayload | LiveWatchlistPublishedPatch) {
    try {
      if (!("symbol" in published)) return;
      const symbol=normalizeSymbol(published.symbol),entry=this.watchlistStore.getEntry(symbol);
      const content="generationId" in published ? published : "cards" in published ? JSON.parse(published.cards.tradersLinkAiRead?.body ?? "null") : null;
      const price=publishedBreakoutPrice(content);
      if(!entry?.active || price===null)return;
      this.crossedPublishedBreakout(symbol);
      (this.breakoutLifecycle ??= new WatchlistBreakoutLifecycle()).register(this.breakoutIdentity(entry),symbol,price,this.options.now?.()??Date.now());
      this.crossedPublishedBreakout(symbol);
    } catch { console.warn("[Watchlist] Breakout history could not be saved; analysis publication remains available."); }
  }

  private async generateTradersLinkAiRead(
    symbolInput: string,
    force: boolean,
    requestedTrigger: TradersLinkAiReadRequestedTrigger,
    preparedPriceAction?: TradersLinkAiReadPriceActionContext,
  ): Promise<TradersLinkAiReadPayload | null> {
    const symbol = normalizeSymbol(symbolInput);
    const runId = `${symbol}-run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const dispatchEntry = this.watchlistStore.getEntry(symbol);
    this.recordTradersLinkAiReadRunOutcome({
      symbol,
      trigger: requestedTrigger,
      stage: "dispatch",
      outcome: "started",
      runId,
      ...(requestedTrigger === "automatic"
        ? {
            dedupeKey: `dispatch:${symbol}:${dispatchEntry?.tradersLinkAiReadBoundaryState?.generatedAt ?? "none"}`,
          }
        : {}),
    });
    try {
      return await this.generateTradersLinkAiReadInternal(symbol, force, requestedTrigger, runId, preparedPriceAction);
    } catch (error) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "unhandled",
        outcome: "failed",
        runId,
        reason: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private async generateTradersLinkAiReadInternal(
    symbol: string,
    force: boolean,
    requestedTrigger: TradersLinkAiReadRequestedTrigger,
    runId: string,
    preparedPriceAction?: TradersLinkAiReadPriceActionContext,
  ): Promise<TradersLinkAiReadPayload | null> {
    if (this.providerProfileTransition) {
      await this.providerProfileTransition.catch(() => undefined);
      preparedPriceAction = undefined;
    }
    const requestActivationEpoch = this.activationEpochs.get(symbol);
    if (requestedTrigger === "manual" || requestedTrigger === "activation") this.cancelledAutomaticAnalysis.delete(symbol);
    else if (this.cancelledAutomaticAnalysis.has(symbol) && this.cancelledAutomaticAnalysis.get(symbol) === this.watchlistStore.getEntry(symbol)?.tradersLinkAiReadBoundaryState?.generatedAt) return null;
    const analysisFormat = this.analysisFormat;
    const generationAvailability = this.getTradersLinkAiReadGenerationAvailability(
      this.options.now?.() ?? Date.now(),
      { symbol, requestedTrigger },
    );
    if (!generationAvailability.allowed) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: generationAvailability.reason ?? "AI Read generation is unavailable.",
      });
      console.info(
        `[TradersLinkAiRead] Skipped ${symbol} before request preparation: ${generationAvailability.reason}`,
      );
      return null;
    }
    const service = this.options.tradersLinkAiReadService;
    const publisher = this.liveWatchlistPublisher;
    let entry = this.watchlistStore.getEntry(symbol);
    if (!service || !publisher || !entry?.active || (entry.tradersLinkAiReadCardVisible === false && !entry.publicationReview?.required)) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: !service
          ? "AI Read service is unavailable."
          : !publisher
            ? "Live watchlist publisher is unavailable."
            : !entry?.active
              ? "Ticker is not active."
              : "AI Read card visibility is disabled.",
      });
      return null;
    }
    if (this.aiReadInFlight.has(symbol)) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: "Another AI Read generation is already in flight for this ticker.",
      });
      return null;
    }
    if (entry.pendingTradersLinkAiReadGeneration) {
      await publisher.replayPending?.().catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[TradersLinkAiRead] Pending ${symbol} read remains unpublished: ${message}`);
      });
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "deferred",
        runId,
        reason: "A previous valid read is waiting for website publication acknowledgement.",
      });
      return null;
    }

    const currentPrice = entry.lastPrice;
    const dataAsOf = entry.lastPriceUpdateAt ?? Date.now();
    if (!Number.isFinite(currentPrice) || (currentPrice ?? 0) <= 0) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: "No valid current price was available.",
      });
      return null;
    }
    const snapshot = this.buildLevelSnapshotPayload(symbol, dataAsOf, currentPrice);
    if (!Number.isFinite(snapshot.currentPrice) || snapshot.currentPrice <= 0) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: "No valid level snapshot price was available.",
      });
      return null;
    }

    const refreshDecision = decideTradersLinkAiReadRefresh({
      previous: this.aiReadState.get(symbol) ?? null,
      currentPrice: snapshot.currentPrice,
      dataAsOf,
      force,
      requestedTrigger,
      allowInitialGeneration: !this.aiReadInitialGenerationSuppressedSymbols.has(symbol),
      atrPct: snapshot.roleFlipContext?.atrPct,
      tickSize: snapshot.roleFlipContext?.tickSize,
    });
    const previousRefreshState = this.aiReadState.get(symbol) ?? null;
    let automaticRefreshDateKey = newYorkDateKeyForTimestamp(this.options.now?.() ?? Date.now());
    const automaticRefreshCount = Math.max(getAutomaticAiReadRefreshCountForDate(
      previousRefreshState,
      this.options.now?.() ?? Date.now(),
    ), this.options.tradersLinkAiReadRunLedger?.getAutomaticBoundaryRefreshCount?.(symbol, automaticRefreshDateKey) ?? 0);
    if (refreshDecision.pendingBoundaryCross !== undefined) {
      const previousState = this.aiReadState.get(symbol);
      if (previousState) {
        const updatedState = { ...previousState };
        if (refreshDecision.pendingBoundaryCross === null) {
          delete updatedState.pendingAutomaticBoundaryCross;
        } else {
          updatedState.pendingAutomaticBoundaryCross = refreshDecision.pendingBoundaryCross;
        }
        this.aiReadState.set(symbol, updatedState);
        this.watchlistStore.patchEntry(symbol, {
          tradersLinkAiReadBoundaryState: updatedState,
        });
        this.persistWatchlist();
      }
      if (refreshDecision.pendingBoundaryCross) {
        const pending = refreshDecision.pendingBoundaryCross;
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "boundary",
          outcome: "deferred",
          runId,
          reason: `Boundary confirmation pending at ${pending.boundary}.`,
          dedupeKey: `boundary-pending:${symbol}:${pending.direction}:${pending.boundary}:${pending.firstObservedAt}`,
        });
      }
    }
    if (!refreshDecision.shouldRefresh) {
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "not_needed",
        runId,
        reason: "Refresh decision did not require a new AI Read.",
        dedupeKey: `not-needed:${symbol}:${requestedTrigger}:${previousRefreshState?.generatedAt ?? "none"}:${refreshDecision.trigger}:${refreshDecision.automaticRefreshRegime ?? "none"}`,
      });
      return null;
    }
    const hasHigherMappedStructure = [...(snapshot.resistanceZones ?? []), ...(snapshot.ladderResistanceZones ?? [])].some(zone =>
      !isSyntheticResistance(zone) && zone.representativePrice > snapshot.currentPrice &&
      Math.abs(zone.representativePrice - (snapshot.specialLevels?.currentSessionHigh ?? 0)) > zone.representativePrice * 1e-8);
    const suppressNewHighOnly = (historicalHigh: number | null) => !hasHigherMappedStructure && suppressPriceDiscoveryRefresh({
      automatic: requestedTrigger === "automatic", force,
      direction: refreshDecision.confirmedPriorBoundary?.direction,
      currentPrice: snapshot.currentPrice, availableHistoricalHigh: historicalHigh,
    });
    const storedHistoricalHigh = this.aiReadHistoricalHigh.get(symbol);
    const historicalHigh = storedHistoricalHigh?.date === automaticRefreshDateKey
      ? storedHistoricalHigh.high
      : availablePriorHigh(this.chartThesisSeriesMapBySymbol.get(symbol)?.daily.candles ?? [], dataAsOf);
    const skipNewHighOnly = () => {
      this.recordTradersLinkAiReadRunOutcome({ symbol, trigger: "boundary_cross", stage: "boundary", outcome: "not_needed", runId,
        reason: "Price is above available historical highs. A new session high alone does not require another analysis.",
        dedupeKey: `price-discovery:${symbol}:${automaticRefreshDateKey}:${previousRefreshState?.generatedAt}` });
    };
    if (suppressNewHighOnly(historicalHigh)) {
      skipNewHighOnly();
      return null;
    }
    if (
      refreshDecision.trigger === "boundary_cross" &&
      (!this.tradersLinkAiReadBoundaryRefreshSettings.enabled ||
        automaticRefreshCount >= this.tradersLinkAiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate)
    ) {
      console.info(
        `[TradersLinkAiRead] Skipped automatic ${symbol} boundary refresh: ` +
          (this.tradersLinkAiReadBoundaryRefreshSettings.enabled
            ? `daily per-symbol cap of ${this.tradersLinkAiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate} reached.`
            : "automatic boundary refreshes are disabled."),
      );
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: this.tradersLinkAiReadBoundaryRefreshSettings.enabled
          ? `Daily automatic boundary-refresh cap of ${this.tradersLinkAiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate} reached.`
          : "Automatic boundary refreshes are disabled.",
      });
      return null;
    }

    let nextAutomaticRefreshCount = automaticRefreshCount;

    const budgetStatus = this.getTradersLinkAiReadDailyCostBudgetStatus();
    if (!budgetStatus.canStartRequest) {
      console.warn(
        `[TradersLinkAiRead] Skipped ${symbol}: ${budgetStatus.blockReason ?? "daily budget guard blocked the new request"}`,
      );
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "preflight",
        outcome: "skipped",
        runId,
        reason: budgetStatus.blockReason ?? "Daily AI Read budget guard blocked the request.",
      });
      return null;
    }

    this.recordTradersLinkAiReadRunOutcome({
      symbol,
      trigger: requestedTrigger,
      stage: "preparation",
      outcome: "started",
      runId,
      dataAsOf,
    });
    this.aiReadInFlight.add(symbol);
    const cancellation = new AbortController();
    this.cancellableAnalysis.set(symbol, { runId, startedAt: Date.now(), controller: cancellation });
    try {
      const priceActionPromise = preparedPriceAction ? Promise.resolve(preparedPriceAction) : this.buildTradersLinkAiReadPriceActionContext(symbol, dataAsOf);
      const research = await this.researchForAnalysis(symbol, dataAsOf);

      let priceAction: TradersLinkAiReadPriceActionContext;
      try {
        priceAction = await priceActionPromise;
      } catch (error) {
        this.recordTradersLinkAiReadFailure(symbol, "preparation", refreshDecision.trigger, error);
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "preparation",
          outcome: "failed",
          runId,
          reason: error instanceof Error ? error.message : String(error),
          dataAsOf,
        });
        throw error;
      }
      if (suppressNewHighOnly(availablePriorHigh(priceAction.dailyCandles, dataAsOf))) {
        skipNewHighOnly();
        return null;
      }
      let recordedAttemptCount = 0;
      // Preparation can await market/news data. Recheck switches immediately
      // before the paid request so a queued follow-up cannot bypass OFF.
      const requestAvailability = this.getTradersLinkAiReadGenerationAvailability(
        this.options.now?.() ?? Date.now(), { symbol, requestedTrigger },
      );
      const requestEntry = this.watchlistStore.getEntry(symbol);
      const activationChanged = !requestEntry?.active ||
        requestEntry.publicationReview?.cycleId !== entry.publicationReview?.cycleId ||
        this.activationEpochs.get(symbol) !== requestActivationEpoch;
      cancellation.signal.throwIfAborted();
      if (!requestAvailability.allowed || activationChanged) {
        this.recordTradersLinkAiReadRunOutcome({
          symbol, trigger: requestedTrigger, stage: "preflight", outcome: "skipped",
          runId, reason: activationChanged ? "Ticker activation changed before the AI request." : requestAvailability.reason ?? "AI Read generation is unavailable.",
        });
        return null;
      }
      // Reserve only a dispatched request, not failed data/news preparation.
      // Settings may have changed while preparation awaited providers.
      if (refreshDecision.trigger === "boundary_cross") {
        const now = this.options.now?.() ?? Date.now();
        const dateKey = newYorkDateKeyForTimestamp(now);
        const state = this.aiReadState.get(symbol) ?? null;
        const count = Math.max(getAutomaticAiReadRefreshCountForDate(state, now),
          this.options.tradersLinkAiReadRunLedger?.getAutomaticBoundaryRefreshCount?.(symbol, dateKey) ?? 0);
        if (!this.tradersLinkAiReadBoundaryRefreshSettings.enabled ||
          count >= this.tradersLinkAiReadBoundaryRefreshSettings.maxPerTickerPerNewYorkDate) {
          this.recordTradersLinkAiReadRunOutcome({ symbol, trigger: "boundary_cross", stage: "preflight", outcome: "skipped", runId,
            reason: "Automatic boundary refresh is disabled or its daily limit has been reached." });
          return null;
        }
        nextAutomaticRefreshCount = count + 1;
        if (state) {
          automaticRefreshDateKey = dateKey;
          const countedState = { ...state, automaticRefreshDateKey: dateKey, automaticRefreshCount: nextAutomaticRefreshCount };
          this.aiReadState.set(symbol, countedState);
          this.watchlistStore.patchEntry(symbol, { tradersLinkAiReadBoundaryState: countedState });
          this.persistWatchlist();
        }
      }
      // Legacy public tickers also require review of replacements. Persist
      // the gate before dispatch, without inventing a past approved draft.
      if ((this.reviewBeforePublishingEnabled || refreshDecision.trigger === "boundary_cross" || analysisFormat === "simple" || generationAvailability.session === "closed") && !entry.publicationReview?.required) {
        const reviewStore = this.options.tradersLinkAiReadReviewStore;
        if (!reviewStore) throw new Error("Owner review storage is unavailable.");
        const cycleId = randomUUID();
        reviewStore.begin(cycleId, symbol, true, "runtime:replacement", true);
        this.watchlistStore.patchEntry(symbol, { publicationReview: { cycleId, required: true } });
        this.persistWatchlist();
        entry = this.watchlistStore.getEntry(symbol)!;
      }
      const generationId = `${symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const autoPublishThisRequest = refreshDecision.trigger === "boundary_cross" &&
        requestedTrigger === "automatic" && this.autoPublishBoundaryRefreshes;
      const reviewCycleId = entry.publicationReview?.required ? entry.publicationReview.cycleId : undefined;
      const generationAudit = { generationId, runId,
        trigger: refreshDecision.trigger === "boundary_cross" && requestedTrigger === "automatic" ? "boundary_cross" : requestedTrigger,
        model: service.getConfiguredModel(), dataAsOf };
      if (reviewCycleId) {
        if (!this.options.tradersLinkAiReadReviewStore) throw new Error("Owner review storage is unavailable.");
        this.options.tradersLinkAiReadReviewStore.recordGeneration(reviewCycleId, { ...generationAudit, status: "started" });
      }
      let read: TradersLinkAiReadPayload;
      const validationDecisions: Record<string, unknown>[] = [];
      try {
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: refreshDecision.trigger,
          stage: "request",
          outcome: "request_started",
          runId,
          generationId,
          model: service.getConfiguredModel(),
          reasoningEffort: service.getReasoningEffort(),
          dataAsOf,
        });
        read = await service.generate({
          signal: cancellation.signal,
          canStartFallback: () => {
            const current = this.watchlistStore.getEntry(symbol);
            return this.tradersLinkAiReadGenerationSettings.enabled && Boolean(current?.active) &&
              current?.publicationReview?.cycleId === entry?.publicationReview?.cycleId &&
              this.getTradersLinkAiReadDailyCostBudgetStatus().canStartRequest;
          },
          analysisFormat,
          crossedOriginalBreakout: this.crossedPublishedBreakout(symbol,priceAction),
          ownerReviewRequired: Boolean(reviewCycleId),
          onValidationDecision: (decision) => { validationDecisions.push(decision); },
          snapshot,
          research,
          priceAction,
          dataAsOf,
          generationId,
          ...(refreshDecision.confirmedPriorBoundary
            ? { priorPlanBoundary: refreshDecision.confirmedPriorBoundary }
            : {}),
          onAttempt: (attempt) => {
            this.options.tradersLinkAiReadCostLedger?.recordAttempt({
              attempt,
              trigger: refreshDecision.trigger,
            });
            this.recordTradersLinkAiReadRunEvent({
              symbol,
              trigger: refreshDecision.trigger,
              stage: "attempt",
              outcome: attempt.status === "success" ? "success" : "failed",
              runId,
              generationId: attempt.generationId,
              requestId: attempt.requestId,
              clientRequestId: attempt.clientRequestId,
              attemptType: attempt.attemptType,
              model: attempt.model,
              reasoningEffort: attempt.reasoningEffort,
              marketSession: attempt.marketSession,
              dataAsOf: attempt.dataAsOf,
              startedAt: attempt.startedAt,
              receivedAt: attempt.receivedAt,
              durationMs: attempt.durationMs,
              status: attempt.status,
              ...(attempt.failureStage ? { failureStage: attempt.failureStage } : {}),
              estimatedCostUsd: attempt.usage.estimatedTotalCostUsd,
              ...(attempt.error ? { reason: attempt.error } : {}),
            });
            recordedAttemptCount += 1;
          },
        });
      } catch (error) {
        if (reviewCycleId) {
          try { this.options.tradersLinkAiReadReviewStore!.recordGeneration(reviewCycleId, { ...generationAudit, status: "failed" }); }
          catch { console.warn("[TradersLinkAiRead] Generation audit outcome could not be saved."); }
        }
        if (!this.aiReadState.has(symbol)) {
          this.aiReadInitialGenerationSuppressedSymbols.add(symbol);
        }
        this.recordTradersLinkAiReadFailure(symbol, "generation", refreshDecision.trigger, error);
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "validation",
          outcome: "failed",
          runId,
          generationId,
          reason: error instanceof Error ? error.message : String(error),
          dataAsOf,
        });
        throw error;
      }
      cancellation.signal.throwIfAborted();
      // Price may cross the original level while the model request is running.
      read = omitFollowupBreakout(read,this.crossedPublishedBreakout(symbol,priceAction));
      this.cancellableAnalysis.delete(symbol); // Generation is complete; publication is no longer cancellable.
      if (reviewCycleId) this.options.tradersLinkAiReadReviewStore!.recordGeneration(reviewCycleId, { ...generationAudit, status: "completed" });
      if (recordedAttemptCount === 0) {
        this.options.tradersLinkAiReadCostLedger?.record({
          read,
          trigger: refreshDecision.trigger,
        });
      }
      const latestEntry = this.watchlistStore.getEntry(symbol);
      if (refreshDecision.trigger === "boundary_cross") {
        const state = this.aiReadState.get(symbol);
        if (state) {
          const serviced = { ...state, lastAutomaticRefreshRegime: refreshDecision.automaticRefreshRegime };
          this.aiReadState.set(symbol, serviced);
          this.watchlistStore.patchEntry(symbol, { tradersLinkAiReadBoundaryState: serviced });
          this.persistWatchlist();
        }
      }
      if (entry.publicationReview?.required) {
        const reviewStore = this.options.tradersLinkAiReadReviewStore;
        const cycle = reviewStore?.read(entry.publicationReview.cycleId);
        if (!reviewStore || !cycle) throw new Error("Owner review storage is unavailable.");
        reviewStore.saveDraft({
          cycleId: cycle.cycleId, expectedHead: cycle.head, actor: "runtime:generator",
          generationId: read.generationId, payload: read as unknown as Record<string, unknown>, validationDecisions,
        });
        if (latestEntry?.publicationReview?.cycleId === cycle.cycleId && latestEntry.active) {
          this.watchlistStore.patchEntry(symbol, { tradersLinkAiReadFailure: null, operationStatus: "analysis awaiting owner review" });
          this.persistWatchlist();
        }
        this.recordTradersLinkAiReadRunOutcome({
          symbol, trigger: requestedTrigger, stage: "validation", outcome: "success", runId,
          generationId: read.generationId, dataAsOf, reason: "Analysis saved privately for owner review.",
        });
        const saved = reviewStore.read(cycle.cycleId);
        const alreadyListed = saved?.preserveExistingPublication === true || saved?.events.some(event =>
          event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged");
        if (autoPublishThisRequest && this.autoPublishBoundaryRefreshes && alreadyListed &&
            saved?.draft && (saved.draft.body.kind === "original" || saved.draft.body.kind === "edit") &&
            (saved.draft.body.payload as { generationId?: string }).generationId === read.generationId) {
          try {
            await this.approveTradersLinkAiRead({ symbol, cycleId: cycle.cycleId, expectedHead: saved.head,
              draftRevision: saved.draft.revision, actor: "runtime:automatic-boundary", previewHash: "",
              notifyUsers: this.notifyAutomaticAnalysisUpdates });
          } catch {
            // Successful generation is retained; existing publication recovery owns retries.
            console.warn("[Watchlist] Automatic analysis publication needs delivery attention.");
          }
        }
        return read;
      }
      if (!latestEntry?.active || latestEntry.tradersLinkAiReadCardVisible === false) {
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "validation",
          outcome: "skipped",
          runId,
          generationId: read.generationId,
          reason: "Ticker became inactive or its AI Read card was hidden before publication.",
          dataAsOf,
        });
        return null;
      }
      this.recordTradersLinkAiReadRunOutcome({
        symbol,
        trigger: requestedTrigger,
        stage: "validation",
        outcome: "success",
        runId,
        generationId: read.generationId,
        model: read.model,
        dataAsOf,
      });
      const nextRefreshState = {
        ...buildTradersLinkAiReadRefreshState(read),
        lastAutomaticRefreshRegime: refreshDecision.automaticRefreshRegime,
        automaticRefreshDateKey,
        automaticRefreshCount: nextAutomaticRefreshCount,
      };
      const pendingGeneration: PendingTradersLinkAiReadGeneration = {
        generationId: read.generationId,
        createdAt: Date.now(),
        trigger: refreshDecision.trigger,
        boundaryState: nextRefreshState,
      };
      this.watchlistStore.patchEntry(symbol, {
        pendingTradersLinkAiReadGeneration: pendingGeneration,
      });
      this.persistWatchlist();
      try {
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "publishing",
          outcome: "started",
          runId,
          generationId: read.generationId,
          dataAsOf,
        });
        await publisher.publish(buildTradersLinkAiReadPatch({
          read,
          visible: true,
          dipBuyPlanVisible: latestEntry.tradersLinkAiReadDipBuyPlanVisible !== false,
        }));
      } catch (error) {
        this.options.tradersLinkAiReadCostLedger?.recordPublishFailure({
          read,
          trigger: refreshDecision.trigger,
          error,
        });
        this.recordTradersLinkAiReadFailure(symbol, "publishing", refreshDecision.trigger, error);
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: requestedTrigger,
          stage: "publishing",
          outcome: "failed",
          runId,
          generationId: read.generationId,
          reason: error instanceof Error ? error.message : String(error),
          dataAsOf,
        });
        throw error;
      }
      this.aiReadLifecyclePlanBySymbol.set(symbol, read);
      this.acknowledgeTradersLinkAiReadPublication(read);
      return read;
    } finally {
      this.aiReadInFlight.delete(symbol);
      if (this.cancellableAnalysis.get(symbol)?.runId === runId) this.cancellableAnalysis.delete(symbol);
    }
  }

  private acknowledgeTradersLinkAiReadPublication(
    published: TradersLinkAiReadPayload | LiveWatchlistPublishedPatch,
  ): void {
    const read = this.resolvePublishedTradersLinkAiRead(published);
    if (!read) {
      if ("cards" in published) {
        const entry = this.watchlistStore.getEntry(normalizeSymbol(published.symbol));
        const store = this.options.tradersLinkAiReadReviewStore;
        const review = entry?.active && entry.publicationReview?.required
          ? store?.read(entry.publicationReview.cycleId) : undefined;
        const approval = review?.approved;
        if (store && review && !review.cancelled && approval?.body.kind === "approve" &&
          approval.body.draftRevision === 0 && approval.body.publication?.notificationKind === "listing" &&
          JSON.stringify(published) === JSON.stringify(approval.body.publication.website)) {
          store.recordDelivery(review.cycleId, review.head, approval.revision, "website", "acknowledged", `website:${approval.revision}`);
        }
      }
      return;
    }
    const entry = this.watchlistStore.getEntry(read.symbol);
    if (entry?.publicationReview?.required) {
      const store = this.options.tradersLinkAiReadReviewStore;
      const review = store?.read(entry.publicationReview.cycleId);
      const approval = review?.approved;
      const approvedBody = approval?.body;
      const draft = approvedBody?.kind === "approve"
        ? review!.events.find((event) => event.revision === approvedBody.draftRevision)?.body : undefined;
      const deliveredBody = "cards" in published ? published.cards.tradersLinkAiRead?.body :
        "generationId" in published ? JSON.stringify(published) : undefined;
      if (!store || !review || !approval || (draft?.kind !== "original" && draft?.kind !== "edit") ||
        deliveredBody !== JSON.stringify(draft.payload)) return;
      store.recordDelivery(review.cycleId, review.head, approval.revision, "website", "acknowledged", `website:${approval.revision}`);
    }
    this.rememberPublishedBreakout(published);
    const pending = entry?.pendingTradersLinkAiReadGeneration;
    if (!entry || !pending || pending.generationId !== read.generationId) {
      return;
    }
    this.aiReadState.set(read.symbol, pending.boundaryState);
    this.watchlistStore.patchEntry(read.symbol, {
      tradersLinkAiReadBoundaryState: pending.boundaryState,
      pendingTradersLinkAiReadGeneration: null,
      ...(read.confidence ? { tradersLinkAiReadConfidence: read.confidence } : {}),
      tradersLinkAiReadFailure: null,
    });
    this.persistWatchlist();
    this.recordTradersLinkAiReadRunEvent({
      symbol: read.symbol,
      trigger: pending.trigger,
      stage: "publishing",
      outcome: "published",
      generationId: read.generationId,
      model: "model" in published && typeof published.model === "string" ? published.model : undefined,
      dedupeKey: `published:${read.symbol}:${read.generationId}`,
    });
    this.aiReadInitialGenerationSuppressedSymbols.delete(read.symbol);
    // The quote can cross the newly generated plan while the AI request is in
    // flight. Re-run the zero-cost boundary decision immediately after
    // publication so the next read does not depend on another quote tick.
    this.scheduleTradersLinkAiRead(read.symbol, false, "automatic");
  }

  private resolvePublishedTradersLinkAiRead(
    published: TradersLinkAiReadPayload | LiveWatchlistPublishedPatch,
  ): Pick<TradersLinkAiReadPayload, "symbol" | "generationId"> & {
    confidence?: TradersLinkAiReadPayload["confidence"];
  } | null {
    if ("generationId" in published && typeof published.generationId === "string") {
      return {
        symbol: normalizeSymbol(published.symbol),
        generationId: published.generationId,
        confidence: published.confidence,
      };
    }
    if (!("cards" in published)) {
      return null;
    }
    const card = published.cards.tradersLinkAiRead;
    if (!card || typeof card.body !== "string") {
      return null;
    }
    try {
      const body = JSON.parse(card.body) as { symbol?: unknown; generationId?: unknown; confidence?: unknown };
      const generationId = typeof body.generationId === "string"
        ? body.generationId
        : typeof card.metadata?.generationId === "string"
          ? card.metadata.generationId
          : null;
      if (!generationId || typeof body.symbol !== "string") {
        return null;
      }
      const confidence = body.confidence === "low" || body.confidence === "medium" || body.confidence === "high"
        ? body.confidence
        : undefined;
      return { symbol: normalizeSymbol(body.symbol), generationId, ...(confidence ? { confidence } : {}) };
    } catch {
      return null;
    }
  }

  private scheduleTradersLinkAiRead(
    symbol: string,
    force: boolean,
    trigger: TradersLinkAiReadRequestedTrigger,
  ): void {
    const normalizedSymbol = normalizeSymbol(symbol);
    const haltState = this.tickerHaltStateBySymbol.get(normalizedSymbol);
    if (
      !force &&
      trigger === "automatic" &&
      haltState?.status === "halted"
    ) {
      console.info(
        `[TradersLinkAiRead] Deferred automatic ${normalizedSymbol} read while market data is ${haltState.status}.`,
      );
      this.recordTradersLinkAiReadRunOutcome({
        symbol: normalizedSymbol,
        trigger,
        stage: "preflight",
        outcome: "deferred",
        reason: `Market data is ${haltState.status}.`,
        dedupeKey: `halt-deferred:${normalizedSymbol}:${haltState.status}:${newYorkDateKeyForTimestamp(Date.now())}`,
      });
      return;
    }
    const dispatch = (): void => {
      void this.generateTradersLinkAiRead(normalizedSymbol, force, trigger).catch((error) => {
        if (!this.watchlistStore.getEntry(normalizedSymbol)?.tradersLinkAiReadFailure) {
          this.recordTradersLinkAiReadFailure(normalizedSymbol, "unknown", trigger, error);
        }
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[TradersLinkAiRead] Failed to generate ${normalizedSymbol} read: ${message}`);
      });
    };

    if (!force && trigger === "automatic") {
      if (this.pendingAutomaticAiReadSchedules.has(normalizedSymbol)) {
        return;
      }
      const timer = setTimeout(() => {
        this.pendingAutomaticAiReadSchedules.delete(normalizedSymbol);
        dispatch();
      }, TRADERSLINK_AI_READ_AUTOMATIC_SCHEDULE_COALESCE_MS);
      timer.unref?.();
      this.pendingAutomaticAiReadSchedules.set(normalizedSymbol, timer);
      return;
    }

    const pendingAutomatic = this.pendingAutomaticAiReadSchedules.get(normalizedSymbol);
    if (pendingAutomatic) {
      clearTimeout(pendingAutomatic);
      this.pendingAutomaticAiReadSchedules.delete(normalizedSymbol);
    }
    dispatch();
  }

  private recordTradersLinkAiReadFailure(
    symbol: string,
    stage: WatchlistTradersLinkAiReadFailureStage,
    trigger: TradersLinkAiReadRequestedTrigger,
    error: unknown,
  ): void {
    const reason = (error instanceof Error ? error.message : String(error)).trim().slice(0, 500)
      || "Unknown AI Read failure.";
    this.watchlistStore.patchEntry(symbol, {
      tradersLinkAiReadFailure: {
        stage,
        reason,
        trigger,
        failedAt: this.options.now?.() ?? Date.now(),
      },
    });
    this.persistWatchlist();
  }

  async refreshTradersLinkAiRead(symbolInput: string): Promise<TradersLinkAiReadPayload | null> {
    if (!this.isTradersLinkAiReadConfigured()) {
      throw new Error("TradersLink AI Read is not configured.");
    }
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active) {
      throw new Error(`${symbol} is not active.`);
    }
    const generationAvailability = this.getTradersLinkAiReadGenerationAvailability(
      this.options.now?.() ?? Date.now(),
      { symbol, requestedTrigger: "manual" },
    );
    if (!generationAvailability.allowed) {
      throw new Error(generationAvailability.reason ?? "AI Read generation is disabled.");
    }
    return this.generateTradersLinkAiRead(symbol, true, "manual");
  }

  isAnalysisStorageProtected(symbol: string): boolean {
    const entry = this.watchlistStore.getEntry(symbol);
    return Boolean(entry?.active || (entry?.lifecycle && entry.lifecycle !== "inactive") ||
      this.pendingActivations.has(symbol) || this.aiReadInFlight.has(symbol));
  }

  listTradersLinkAiReadHistory(symbolInput: string, after?: string) {
    const store = this.options.tradersLinkAiReadReviewStore;
    if (!store) throw new Error("Owner review storage is unavailable.");
    return store.listCycles(normalizeSymbol(symbolInput), after);
  }

  getHistoricalTradersLinkAiReadReview(symbolInput: string, cycleId: string) {
    const review = this.options.tradersLinkAiReadReviewStore?.read(cycleId);
    if (!review || review.symbol !== normalizeSymbol(symbolInput)) throw new Error("Owner review storage is unavailable.");
    return review;
  }

  getTradersLinkAiReadReview(symbolInput: string) {
    const entry = this.watchlistStore.getEntry(normalizeSymbol(symbolInput));
    if (!entry?.publicationReview) return null;
    const review = this.options.tradersLinkAiReadReviewStore?.read(entry.publicationReview.cycleId);
    if (!review || review.symbol !== entry.symbol) throw new Error("Owner review storage is unavailable.");
    return review;
  }

  listTradersLinkAiReadReviews() {
    return this.watchlistStore.getActiveEntries().filter((entry) => entry.publicationReview?.required).map((entry) => {
      try {
        const review = this.getTradersLinkAiReadReview(entry.symbol);
        if (!review || review.cancelled) return { symbol: entry.symbol, status: "Review unavailable", canReview: false };
        const generation = review.events.findLast(event => event.body.kind === "generation");
        if (generation?.body.kind === "generation" && generation.revision > (review.draft?.revision ?? 0) &&
          generation.revision > (review.approved?.revision ?? 0)) {
          if (generation.body.status === "failed") return { symbol: entry.symbol,
            status: review.draft ? "Replacement failed — previous version available" : "Analysis failed — no analysis available",
            canReview: Boolean(review.draft) };
          if (generation.body.status === "started") return { symbol: entry.symbol,
            status: review.draft ? "Preparing replacement — previous version available" : "Preparing analysis",
            canReview: Boolean(review.draft) };
          if (generation.body.status === "completed") return { symbol: entry.symbol,
            status: "Analysis storage needs attention", canReview: Boolean(review.draft) };
        }
        if (!review.draft) return { symbol: entry.symbol, status: entry.automaticAnalysisEnabled === false ? "Notes ready for review" : entry.tradersLinkAiReadFailure ? "Analysis failed — no analysis available" : "Preparing analysis", canReview: false };
        const approved = review.approved;
        let status = "Ready for review";
        if (approved?.body.kind === "approve") {
          const confirmed = (channel: "website" | "discord") => review.events.some((event) => event.body.kind === "delivery" && event.body.approvalRevision === approved.revision && event.body.channel === channel && event.body.status === "acknowledged");
          if (approved.body.draftRevision !== review.draft.revision) status = "New draft — awaiting review";
          else status = confirmed("website") && (approved.body.publication?.notifyUsers === false || confirmed("discord"))
            ? (remainingGeneratedSectionOmissions(review, approved.body.draftRevision).length ? "Published with omissions" : "Published")
            : approvedDiscordRetryAt(review) !== null ? "Approved — waiting for Discord cooldown; delivery will retry automatically" : "Approved — delivery needs attention";
        }
        return { symbol: entry.symbol, status, canReview: true };
      } catch { return { symbol: entry.symbol, status: "Review storage unavailable", canReview: false }; }
    }).map(item => {
      try {
        const review = this.getTradersLinkAiReadReview(item.symbol);
        const listed = review?.preserveExistingPublication === true || Boolean(review?.events.some(event =>
          event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged"));
        const listingApproval = review?.approved?.body.kind === "approve" && review.approved.body.draftRevision === 0;
        const listingDeliveryComplete = listed && (review?.approved?.body.kind === "approve" && review.approved.body.publication?.notifyUsers === false || review?.events.some(event => event.body.kind === "delivery" &&
          event.body.channel === "discord" && event.body.approvalRevision === review.approved?.revision && event.body.status === "acknowledged"));
        return { ...item, ...(listingApproval && !listingDeliveryComplete ? { status: "Approved — delivery needs attention" }
          : listed && !review?.draft ? { status: "Published without analysis" } : {}),
          listed, cycleId: review?.cycleId, expectedHead: review?.head, draftRevision: review?.draft?.revision,
          canPublishWithoutAnalysis: Boolean(review && !review.cancelled && !listed && (!review.approved ||
            (review.approved.body.kind === "approve" && review.approved.body.draftRevision === 0))) };
      } catch { return { ...item, listed: false, canPublishWithoutAnalysis: false }; }
    });
  }

  saveTradersLinkAiReadOwnerEdit(input: { symbol: string; cycleId: string; expectedHead: number; patch: unknown; actor: string }) {
    const symbol = normalizeSymbol(input.symbol);
    const entry = this.watchlistStore.getEntry(symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !store) throw new Error("Ticker review changed. Reload before saving.");
    const review = this.getTradersLinkAiReadReview(symbol);
    if (!review || review.cancelled || review.head !== input.expectedHead) throw new Error("Draft changed. Reload before saving.");
    const draft = review.draft?.body;
    if (draft?.kind !== "original" && draft?.kind !== "edit") throw new Error("No analysis draft is available to edit.");
    const edited = applyOwnerAnalysisEdit(draft.payload as unknown as TradersLinkAiReadPayload, input.patch);
    store.saveDraft({ cycleId: input.cycleId, expectedHead: input.expectedHead, actor: input.actor,
      payload: edited.payload as unknown as Record<string, unknown> });
    return { review: this.getTradersLinkAiReadReview(symbol), warnings: edited.warnings, changedPaths: edited.changedPaths };
  }

  private buildReviewedWebsitePatch(read: TradersLinkAiReadPayload): LiveWatchlistCardPatch {
    const snapshot = this.applyLiveTraderReadCardVisibility(buildLiveWatchlistSnapshotPatch(
      this.buildLevelSnapshotPayload(read.symbol, read.generatedAt, read.currentPrice),
      { pullbackReadEnabled: this.options.pullbackReadEnabled },
    ));
    const analysis = buildTradersLinkAiReadPatch({ read, visible: true,
      dipBuyPlanVisible: this.watchlistStore.getEntry(read.symbol)?.tradersLinkAiReadDipBuyPlanVisible !== false });
    return { ...snapshot, ...analysis, cards: { ...snapshot.cards, ...analysis.cards } };
  }

  getTradersLinkAiReadPublicationPreview(symbolInput: string) {
    const review = this.getTradersLinkAiReadReview(symbolInput);
    const draft = review?.draft;
    if (!review || review.cancelled || !draft || (draft.body.kind !== "original" && draft.body.kind !== "edit")) throw new Error("No analysis draft is available to preview.");
    const existing = review.approved?.body;
    const read = draft.body.payload as unknown as TradersLinkAiReadPayload;
    const alreadyListed = review.preserveExistingPublication === true || review.events.some(event =>
      event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged");
    const audience = currentDiscordAudience();
    // Initial analysis approval also publishes the owner's saved notes. Once
    // listed, notes have their own explicit publication action: an analysis
    // refresh must not expose later private notes edits or erase public notes.
    const frozenPublication = existing?.kind === "approve" && existing.draftRevision === draft.revision
      ? existing.publication : undefined;
    const website = frozenPublication ? null : this.buildReviewedWebsitePatch(read);
    if (website && !alreadyListed) {
      website.cards.traderNotes = this.buildTraderNotesCard(
        this.watchlistStore.getEntry(read.symbol)?.traderNotesDraft ?? "",
      );
    }
    const categoryMoveNote = this.categoryMoves().analysisNote(read.symbol,review.cycleId,review.approved?.at ?? 0);
    const analysisUpdateContext = alreadyListed ? {...analysisUpdateContextForDraft(review, read.currentPrice), ...(categoryMoveNote ? {categoryMoveNote} : {})} : undefined;
    const publication: ReviewPublication = frozenPublication
      ? frozenPublication
      : { website: website as unknown as Record<string, unknown>, discordChunks: renderApprovedAnalysisDiscord(read, alreadyListed, audience, analysisUpdateContext).map((chunk,index)=>index===0&&categoryMoveNote ? chunk.replace("\n", "\n"+categoryMoveNote+"\n") : chunk), analysisUpdateContext, discordAudience: audience, discordWatchlistGroup: this.watchlistStore.getEntry(read.symbol)?.watchlistGroup, analysisImageVersion: 1 };
    return { cycleId: review.cycleId, expectedHead: review.head, draftRevision: draft.revision,
      publication, failureRecoveryVisible: this.failureRecoveryVisible, previewHash: publicationPreviewHash(publication) };
  }

  async approveTradersLinkAiReadForWebsite(input: { symbol: string; cycleId: string; expectedHead: number; draftRevision: number; actor: string; previewHash?: string; notifyUsers?: boolean; discordText?: string; attachments?: WatchlistPostAttachments }) {
    const symbol = normalizeSymbol(input.symbol);
    if (this.watchlistStore.getEntry(symbol)?.watchlistGroup === "private") throw new Error("Move this ticker out of Private before publishing.");
    const entry = this.watchlistStore.getEntry(symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    const publisher = this.liveWatchlistPublisher;
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !store || !publisher) throw new Error("Ticker review or publisher is unavailable.");
    const review = this.getTradersLinkAiReadReview(symbol);
    const draft = review?.draft;
    if (!draft || draft.revision !== input.draftRevision || (draft.body.kind !== "original" && draft.body.kind !== "edit")) throw new Error("Draft changed. Review the latest version.");
    const read = draft.body.payload as unknown as TradersLinkAiReadPayload;
    const preview = this.getTradersLinkAiReadPublicationPreview(symbol);
    // The owner approves the selected saved analysis, not a hash of changing live
    // cards, confidence or audience settings. Freeze the publication at approval.
    const currentReview = store.read(input.cycleId)!;
    const alreadyListed = currentReview.preserveExistingPublication === true || currentReview.events.some(event =>
      event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged");
    const frozen = currentReview.approved?.body;
    // Non-draft audit events must not require another owner approval. The store
    // still verifies the exact selected draft and keeps approved payloads frozen.
    const approval = store.approve(input.cycleId, currentReview.head, input.draftRevision, input.actor,
      frozen?.kind === "approve" && frozen.draftRevision === input.draftRevision && frozen.publication ? frozen.publication : {
      ...preview.publication,
      ...(preview.publication.analysisUpdateContext ? { analysisUpdateContext: { ...preview.publication.analysisUpdateContext, automatic: input.actor === "runtime:automatic-boundary" } } : {}),
      attachments: input.attachments,
      analysisImageVersion: input.actor === "runtime:automatic-boundary" || input.attachments?.includeGenerated === false ? undefined : preview.publication.analysisImageVersion,
      discordChunks: attributeOwnerApprovedDiscord(preview.publication.discordChunks, input.actor).map((chunk,index)=>index===0?applyDiscordOwnerText(chunk,input.discordText):chunk),
      website: { ...preview.publication.website, watchlistGroup: entry.watchlistGroup,
        ...(!alreadyListed ? { firstPostedAt: this.options.now?.() ?? Date.now(), publicationPrice: this.publicationPrice(symbol), indicatorPublicationIdentity: watchlistIndicatorPublicationIdentity(entry.indicatorPublicationIdentity) } : {}),
      },
      notifyUsers: alreadyListed ? input.notifyUsers === true : input.notifyUsers !== false,
      notificationKind: alreadyListed ? "analysis" : "listing",
    });
    if (approval.body.kind !== "approve" || !approval.body.publication) throw new Error("Approved publication payload is unavailable.");
    const patch = approval.body.publication.website as unknown as LiveWatchlistCardPatch;
    const claim = store.claimDelivery(input.cycleId, store.read(input.cycleId)!.head, approval.revision, "website");
    if (claim.shouldSend) {
      this.watchlistStore.patchEntry(symbol, { pendingTradersLinkAiReadGeneration: {
        generationId: read.generationId, createdAt: this.options.now?.() ?? Date.now(),
        trigger: input.actor === "runtime:automatic-boundary" ? "boundary_cross" : "manual",
        boundaryState: { ...buildTradersLinkAiReadRefreshState(read),
          automaticRefreshDateKey: entry.tradersLinkAiReadBoundaryState?.automaticRefreshDateKey,
          automaticRefreshCount: entry.tradersLinkAiReadBoundaryState?.automaticRefreshCount,
          lastAutomaticRefreshRegime: entry.tradersLinkAiReadBoundaryState?.lastAutomaticRefreshRegime,
        },
      } });
      this.persistWatchlist();
      // A transport error may have reached the provider. Leave the claim
      // uncertain; retry the durable publisher item, never buy another read.
      await publisher.publish(patch);
      const delivered = store.read(input.cycleId)!;
      store.recordDelivery(input.cycleId, delivered.head, approval.revision, "website", "acknowledged", claim.deliveryKey);
      this.acknowledgeTradersLinkAiReadPublication(read);
      this.watchlistStore.patchEntry(symbol, { tradersLinkAiReadCardVisible: true });
      this.persistWatchlist();
    } else if (claim.reason === "uncertain") {
      await publisher.replayPending?.();
    }
    void this.refreshPublishedCompanyInfo(symbol);
    return this.getTradersLinkAiReadReview(symbol);
  }

  private publicationPrice(symbol: string): number | null {
    const price = this.watchlistStore.getEntry(symbol)?.lastPrice;
    return typeof price === "number" && Number.isFinite(price) && price > 0 ? price : null;
  }

  private buildTraderNotesCard(text: string): import("../live-watchlist/live-watchlist-types.js").LiveWatchlistCardContent | null {
    return text.trim() ? { title: "Trader notes", body: text, updatedAt: this.options.now?.() ?? Date.now(), priceWhenPosted: null, source: "owner" } : null;
  }

  async saveTraderNotes(input: { symbol: string; cycleId: string; text: string; publish: boolean; actor: string; notifyUsers?: boolean; id?: string }) {
    const symbol = normalizeSymbol(input.symbol);
    const entry = this.watchlistStore.getEntry(symbol);
    const review = this.getTradersLinkAiReadReview(symbol);
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !review || review.cancelled) throw new Error("Ticker review changed. Reload the ticker.");
    if (typeof input.text !== "string" || input.text.length > 12000) throw new Error("Notes must be at most 12,000 characters.");
    const listed = review.preserveExistingPublication === true || review.events.some(event => event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged");
    if (entry.watchlistGroup === "private") input = { ...input, publish: false };
    if (input.publish && !listed) throw new Error("Save your notes, then publish the ticker.");
    if (input.publish && input.id) return this.notesPublications().publish({ ...input, symbol, id: input.id });
    this.watchlistStore.patchEntry(symbol, { traderNotesDraft: input.text });
    this.persistWatchlist();
    if (input.publish) {
      if (!this.liveWatchlistPublisher) throw new Error("Website publisher is unavailable. Your draft is saved.");
      await this.liveWatchlistPublisher.publish({ symbol, updatedAt: this.options.now?.() ?? Date.now(), cards: { traderNotes: this.buildTraderNotesCard(input.text) } });
    }
    return { saved: true, published: input.publish };
  }

  private notesPublicationService?: WatchlistNotesPublication;
  private notesPublications(): WatchlistNotesPublication {
    return this.notesPublicationService ??= new WatchlistNotesPublication({
      current: symbol => {
        const entry = this.watchlistStore.getEntry(symbol), review = this.getTradersLinkAiReadReview(symbol);
        return { active: Boolean(entry?.active && review && !review.cancelled), cycleId: entry?.publicationReview?.cycleId ?? "",
          group: entry?.watchlistGroup ?? "main", listed: Boolean(review?.preserveExistingPublication || review?.events.some(event => event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged")) };
      },
      saveDraft: (symbol, text) => { this.watchlistStore.patchEntry(symbol, { traderNotesDraft: text }); this.persistWatchlist(); },
      publish: async (symbol, text, at) => {
        if (!this.liveWatchlistPublisher) throw Error("Website publisher is unavailable. Your draft is saved.");
        await this.liveWatchlistPublisher.publish({symbol,updatedAt:at,cards:{traderNotes:text.trim()?{...this.buildTraderNotesCard(text)!,updatedAt:at}:null}});
      },
      send: input => this.options.discordAlertRouter.routeApprovedAnalysisChunk(input),
      receipt: (symbol,cycleId,group,receipt) => this.categoryMoves().recordLateReceipt(symbol,cycleId,group,receipt),
    }, undefined, this.options.now ?? Date.now);
  }
  getNotesPublication(symbol: string, id: string, actor: string) { return this.notesPublications().status(normalizeSymbol(symbol),id,actor); }
  sendNotesNotification(symbol: string, id: string, actor: string) { return this.notesPublications().send(normalizeSymbol(symbol),id,actor); }

  async publishTickerWithoutAnalysis(input: { symbol: string; cycleId: string; expectedHead: number; actor: string; notifyUsers?: boolean; discordText?: string; attachments?: WatchlistPostAttachments }) {
    const symbol = normalizeSymbol(input.symbol);
    if (this.watchlistStore.getEntry(symbol)?.watchlistGroup === "private") throw new Error("Move this ticker out of Private before publishing.");
    const entry = this.watchlistStore.getEntry(symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    const publisher = this.liveWatchlistPublisher;
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !store || !publisher) throw new Error("Ticker review changed.");
    const snapshot = this.applyLiveTraderReadCardVisibility(buildLiveWatchlistSnapshotPatch(
      this.buildLevelSnapshotPayload(symbol, this.options.now?.() ?? Date.now()),
      { pullbackReadEnabled: this.options.pullbackReadEnabled },
    ));
    snapshot.watchlistGroup = entry.watchlistGroup;
    delete snapshot.cards.tradersLinkAiRead;
    snapshot.tradersLinkAiReadCardVisible = false;
    snapshot.cards.traderNotes = this.buildTraderNotesCard(entry.traderNotesDraft ?? "");
    const currentReview = store.read(input.cycleId)!;
    const alreadyListed = currentReview.preserveExistingPublication === true || currentReview.events.some(event =>
      event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged");
    if (!alreadyListed) {
      snapshot.firstPostedAt = this.options.now?.() ?? Date.now();
      snapshot.publicationPrice = this.publicationPrice(symbol);
      snapshot.indicatorPublicationIdentity = watchlistIndicatorPublicationIdentity(entry.indicatorPublicationIdentity);
    }
    const audience = currentDiscordAudience();
    const approval = store.approveListingOnly(input.cycleId,store.read(input.cycleId)!.head,input.actor, {
      discordWatchlistGroup: entry.watchlistGroup, website: snapshot as unknown as Record<string,unknown>, discordChunks: attributeOwnerApprovedDiscord([appendDiscordMentions(buildWatchlistDiscordLinkMessage(symbol), audience)], input.actor).map(chunk=>applyDiscordOwnerText(chunk,input.discordText)), discordAudience: audience,
      attachments: input.attachments, notificationKind: "listing", notifyUsers: input.notifyUsers !== false,
    });
    if (approval.body.kind !== "approve" || !approval.body.publication) throw new Error("Listing publication unavailable.");
    const claim=store.claimDelivery(input.cycleId,store.read(input.cycleId)!.head,approval.revision,"website");
    if (claim.shouldSend) {
      await publisher.publish(approval.body.publication.website as unknown as LiveWatchlistCardPatch);
      store.recordDelivery(input.cycleId,store.read(input.cycleId)!.head,approval.revision,"website","acknowledged",claim.deliveryKey);
    } else if (claim.reason === "uncertain") { await publisher.replayPending?.(); }
    void this.refreshPublishedCompanyInfo(symbol);
    return this.publishApprovedTradersLinkAiReadToDiscord({ symbol,cycleId:input.cycleId,approvalRevision:approval.revision });
  }

  async exportFreeChatPublication(input: { symbol: string; cycleId: string; approvalRevision: number }) {
    const symbol = normalizeSymbol(input.symbol);
    if (this.watchlistStore.getEntry(symbol)?.watchlistGroup === "private") throw new Error("Move this ticker out of Private before publishing.");
    const entry = this.watchlistStore.getEntry(symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !store) throw new Error("Ticker review changed.");
    const state = store.read(input.cycleId);
    const approval = state?.events.find(event => event.revision === input.approvalRevision && event.body.kind === "approve");
    if (!state || state.cancelled || !approval || approval.body.kind !== "approve" || !approval.body.publication) throw new Error("Approved analysis unavailable.");
    if (!state.events.some(event => event.body.kind === "delivery" && event.body.approvalRevision === approval.revision && event.body.channel === "website" && event.body.status === "acknowledged")) throw new Error("Analysis has not been published.");
    const cards = approval.body.publication.website.cards as { tradersLinkAiRead?: { body?: string } };
    if (!cards.tradersLinkAiRead?.body) throw new Error("No published analysis available.");
    const images = await approvedAnalysisImages(store.imageDirectory(input.cycleId), approval.revision, approval.body.publication, symbol, undefined, "light-two");
    const earlier = state.events.some(event => event.revision < approval.revision && event.body.kind === "approve"
      && state.events.some(receipt => receipt.body.kind === "delivery" && receipt.body.approvalRevision === event.revision && receipt.body.channel === "website" && receipt.body.status === "acknowledged"));
    return { symbol, cycleId: input.cycleId, approvalRevision: approval.revision, updated: earlier,
      images: images.map(image => ({ filename: image.filename, description: image.description, base64: Buffer.from(image.bytes).toString("base64") })) };
  }

  async publishApprovedTradersLinkAiReadToDiscord(input: { symbol: string; cycleId: string; approvalRevision: number }) {
    const symbol = normalizeSymbol(input.symbol);
    if (this.watchlistStore.getEntry(symbol)?.watchlistGroup === "private") throw new Error("Move this ticker out of Private before publishing.");
    const entry = this.watchlistStore.getEntry(symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !store) throw new Error("Ticker review changed.");
    const state = store.read(input.cycleId);
    const approval = state?.approved;
    if (!state || state.cancelled || approval?.revision !== input.approvalRevision || approval.body.kind !== "approve" || !approval.body.publication) throw new Error("Publication approval changed.");
    if (approval.body.publication.notifyUsers === false) return state;
    if (!state.events.some((event) => event.body.kind === "delivery" && event.body.approvalRevision === approval.revision && event.body.channel === "website" && event.body.status === "acknowledged")) throw new Error("Website delivery must be confirmed before Discord publication.");
    let images: AnalysisImage[] = [];
    // Render only the frozen approved website read; never today's editable draft.
    // Do this before claiming a send so an image failure cannot hold up the links.
    if (approval.body.publication.analysisImageVersion === 1 && !state.events.some(event =>
      event.body.kind === "discord_chunk" && event.body.approvalRevision === approval.revision && event.body.index === 0 && event.body.status === "acknowledged")) {
      try {
        images = await approvedAnalysisImages(store.imageDirectory(input.cycleId), approval.revision, approval.body.publication, symbol);
      } catch {
        console.warn(`[Watchlist analysis image] ${symbol}: image rendering unavailable; sending the approved linked message only.`);
      }
    }
    images.push(...watchlistPostUploadFiles(symbol, approval.body.publication.attachments));
    const channelClaim = store.claimDelivery(input.cycleId, state.head, approval.revision, "discord");
    if (channelClaim.reason === "acknowledged") return state;
    for (let index = 0; index < approval.body.publication.discordChunks.length; index++) {
      const current = this.watchlistStore.getEntry(symbol);
      if (!current?.active || current.publicationReview?.cycleId !== input.cycleId) throw new Error("Ticker review changed.");
      const claim = store.claimDiscordChunk(input.cycleId, store.read(input.cycleId)!.head, approval.revision, index);
      if (claim.reason === "acknowledged") continue;
      if (claim.reason === "cooldown") return store.read(input.cycleId);
      if (!claim.shouldSend) throw new Error("Discord delivery is awaiting confirmation. It has not been sent again.");
      let receipt;
      try {
        receipt = await this.options.discordAlertRouter.routeApprovedAnalysisChunk({ symbol, deliveryKey: claim.deliveryKey, content: claim.content, audience: approval.body.publication.discordAudience, watchlistGroup: approval.body.publication.discordWatchlistGroup,
          ...(index === 0 && images.length ? { attachments: images } : {}) });
      } catch (error) {
        if (error instanceof DiscordPreparationFailure) {
          store.rejectDiscordChunk(input.cycleId, store.read(input.cycleId)!.head, approval.revision, index, 400);
        }
        if (error instanceof DiscordConfirmedRejection) {
          store.rejectDiscordChunk(input.cycleId, store.read(input.cycleId)!.head, approval.revision, index, error.status, error.rateLimit);
        }
        throw error;
      }
      store.acknowledgeDiscordChunk(input.cycleId, store.read(input.cycleId)!.head, approval.revision, index, receipt);
      try{await this.categoryMoves().recordLateReceipt(symbol,input.cycleId,approval.body.publication.discordWatchlistGroup ?? 'main',receipt);}catch{console.warn('Late Discord receipt cleanup could not complete.');}
    }
    store.recordDelivery(input.cycleId, store.read(input.cycleId)!.head, approval.revision, "discord", "acknowledged", channelClaim.deliveryKey);
    return store.read(input.cycleId);
  }

  async verifyTradersLinkAiReadDiscordReceipt(input: { symbol: string; cycleId: string; expectedHead: number; approvalRevision: number; index: number; messageId: string; actor: string }) {
    const symbol = normalizeSymbol(input.symbol);
    const store = this.options.tradersLinkAiReadReviewStore;
    const requireCurrent = () => {
      const entry = this.watchlistStore.getEntry(symbol);
      const state = store?.read(input.cycleId);
      if (!entry?.active || entry.publicationReview?.cycleId !== input.cycleId || !state || state.cancelled || state.approved?.revision !== input.approvalRevision) throw new Error("Publication approval changed.");
      return state;
    };
    const state = requireCurrent();
    if (state.head !== input.expectedHead) throw new Error("Review changed. Reload before saving.");
    const approval = state.approved!;
    const claim = state.events.findLast(event => event.body.kind === "discord_chunk" && event.body.approvalRevision === input.approvalRevision && event.body.index === input.index);
    const content = approval.body.kind === "approve" ? approval.body.publication?.discordChunks[input.index] : undefined;
    if (!Number.isSafeInteger(input.index) || input.index < 0 || !content || claim?.body.kind !== "discord_chunk" || claim.body.status !== "started") throw new Error("Discord delivery is not awaiting confirmation.");
    const receipt = await this.options.discordAlertRouter.verifyApprovedAnalysisMessage({ symbol, content, deliveryKey: claim.body.deliveryKey, watchlistGroup: approval.body.kind === "approve" ? approval.body.publication?.discordWatchlistGroup : undefined }, input.messageId, claim.at);
    const current = requireCurrent();
    if (current.head !== state.head) throw new Error("Review changed. Reload before saving.");
    store!.acknowledgeDiscordChunk(input.cycleId, current.head, input.approvalRevision, input.index, receipt, input.actor);
    return store!.read(input.cycleId);
  }

  async approveTradersLinkAiRead(input: { symbol: string; cycleId: string; expectedHead: number; draftRevision: number; actor: string; previewHash: string; notifyUsers?: boolean; discordText?: string; attachments?: WatchlistPostAttachments }) {
    const review = await this.approveTradersLinkAiReadForWebsite(input);
    if (!review?.approved) throw new Error("Publication approval is unavailable.");
    return this.publishApprovedTradersLinkAiReadToDiscord({ symbol: input.symbol, cycleId: input.cycleId, approvalRevision: review.approved.revision });
  }

  private async researchForAnalysis(symbol: string, dataAsOf: number) {
    const targetSessionDate = newYorkDateKeyForTimestamp(dataAsOf);
    const emptyResearch = { ticker: symbol, businessDays: 5, count: 0, articles: [] };
    const officialSource = targetSessionDate
      ? await (this.options.officialWatchlistArticleSourceLookup ?? lookupOfficialWatchlistArticleSource)({
          symbol,
          targetSessionDate,
          referenceTimeMs: dataAsOf,
        })
      : {
          status: "lookup_unavailable" as const,
          error: "invalid_target_session_date",
          research: emptyResearch,
        };
    let research = officialSource.research;
    if (officialSource.status === "no_eligible_article") {
      try {
        research = await applyStockTitanRssFallback({
          localResearch: research,
          symbol,
          referenceTimeMs: dataAsOf,
          authorizedBy: "no_eligible_article",
          lookup: this.options.stockTitanCatalystFeedLookup,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[TradersLinkAiRead] StockTitan fallback failed for ${symbol}: ${message}`);
      }
    } else if (officialSource.status === "lookup_unavailable") {
      console.warn(
        `[TradersLinkAiRead] Canonical article lookup unavailable for ${symbol}: ${officialSource.error}`,
      );
    }
    return { ...research, officialArticleSourceStatus: officialSource.status };
  }

  /** A member request has its own result. Only the official workflow changes review or publication state. */
  async generateMemberAnalysis(
    symbol: string,
    activation: string,
    jobId: string,
    previousData?: string,
  ) {
    const eligible = () =>
      this.getTradersLinkAiReadGenerationAvailability(undefined, { requestedTrigger: "manual" }).allowed &&
      this.getTradersLinkAiReadDailyCostBudgetStatus().canStartRequest;
    const service = this.options.tradersLinkAiReadService;
    if (activation !== "company" || !service || !eligible()) throw new Error("Analysis unavailable.");
    const resumeAfter = overnightResumeAfter(this.options.now?.() ?? Date.now());
    const overnight =
      resumeAfter && this.options.overnightLivePricesEnabled?.()
        ? await readAlpacaCompanyOvernightTrade(symbol, resumeAfter).catch(() => null)
        : null;
    const quote = overnight ?? (await resolveStockLevelsReferencePrice(symbol, fetch, "same_session_trade"));
    if (!quote) throw new Error("No reference trade available.");
    const history = this.options.correctionHistory ?? this.options.candleFetchService;
    const levels = await generateWithCurrentAlpacaHistory({
      symbol,
      history,
      generate: (historicalFetchService) =>
        this.generateLevelsWithWatchlistConfiguration({
          symbol,
          referencePriceOverride: quote.price,
          historicalFetchService,
        }),
    });
    const packet = {
      dataAsOf: quote.asOf,
      snapshot: buildLevelSnapshotPayloadFromEngineOutput({
        symbol,
        output: levels.output,
        currentPrice: quote.price,
        timestamp: quote.asOf,
      }),
      priceAction: await this.buildTradersLinkAiReadPriceActionContext(symbol, quote.asOf, levels),
    };
    const research = await this.researchForAnalysis(symbol, packet.dataAsOf);
    if (!eligible()) throw new Error("Analysis unavailable.");
    let data: string | undefined;
    const read = await service.generate({
      snapshot: packet.snapshot,
      priceAction: packet.priceAction,
      dataAsOf: packet.dataAsOf,
      research,
      analysisFormat: this.analysisFormat,
      generationId: jobId,
      resultDestination: "company_owner",
      previousMemberMarketData: previousData,
      onMemberMarketData: value => { data = value; },
      canStartFallback: eligible,
      onAttempt: (attempt) => {
        this.options.tradersLinkAiReadCostLedger?.recordAttempt({ attempt, trigger: "member_request" });
      },
    });
    if (!data) throw new Error("Member analysis data package is unavailable.");
    return { read, packet: { symbol, generationId: jobId, data } };
  }

  /**
   * Builds the exact local AI Read input without invoking a model, publishing a
   * card, changing the Watchlist, or recording a generation outcome. This is
   * intentionally limited to the local experiment route.
   */
  async prepareTradersLinkAiReadExperiment(
    symbolInput: string,
    options: Readonly<{ dailyCandleLimit?: number }> = {},
  ): Promise<Readonly<{
    symbol: string;
    snapshot: LevelSnapshotPayload;
    priceAction: TradersLinkAiReadPriceActionContext;
    dataAsOf: number;
  }>> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active) {
      throw new Error(`${symbol} is not active.`);
    }
    const currentPrice = entry.lastPrice;
    const dataAsOf = entry.lastPriceUpdateAt ?? Date.now();
    if (!Number.isFinite(currentPrice) || (currentPrice ?? 0) <= 0) {
      throw new Error(`${symbol} has no valid current price.`);
    }
    const snapshot = this.buildLevelSnapshotPayload(symbol, dataAsOf, currentPrice);
    if (!Number.isFinite(snapshot.currentPrice) || snapshot.currentPrice <= 0) {
      throw new Error(`${symbol} has no valid level snapshot price.`);
    }
    const priceAction = await this.buildTradersLinkAiReadPriceActionContext(symbol, dataAsOf);
    const dailyCandleLimit = options.dailyCandleLimit;
    if (
      dailyCandleLimit !== undefined &&
      (!Number.isInteger(dailyCandleLimit) || dailyCandleLimit < 60 || dailyCandleLimit > 180)
    ) {
      throw new Error("Experiment daily candle limit must be an integer from 60 through 180.");
    }
    return Object.freeze({
      symbol,
      snapshot,
      priceAction: dailyCandleLimit === undefined
        ? priceAction
        : {
            ...priceAction,
            dailyCandles: priceAction.dailyCandles.slice(-dailyCandleLimit),
          },
      dataAsOf,
    });
  }

  async setTradersLinkAiReadCardVisible(
    symbolInput: string,
    visible: boolean,
  ): Promise<WatchlistEntry | null> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.patchEntry(symbol, {
      tradersLinkAiReadCardVisible: visible,
    });
    if (!entry) {
      return null;
    }
    this.persistWatchlist();
    if (this.liveWatchlistPublisher) {
      await this.liveWatchlistPublisher.publish(
        buildTradersLinkAiReadVisibilityPatch({ symbol, visible }),
      );
    }
    if (visible) {
      this.scheduleTradersLinkAiRead(symbol, true, "visibility_enabled");
    }
    return entry;
  }

  async setIndicatorCardVisible(symbolInput: string, visible: boolean): Promise<WatchlistEntry | null> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.patchEntry(symbol, { indicatorCardVisible: visible });
    if (!entry) return null;
    this.persistWatchlist();
    if (this.liveWatchlistPublisher && this.isWatchlistPublicationApproved({ symbol, cards: {} })) {
      await this.liveWatchlistPublisher.publish({ symbol, updatedAt: this.options.now?.() ?? Date.now(), indicatorCardVisible: visible, cards: {} });
    }
    return entry;
  }

  async setTradersLinkAiReadDipBuyPlanVisible(
    symbolInput: string,
    visible: boolean,
  ): Promise<WatchlistEntry | null> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.patchEntry(symbol, {
      tradersLinkAiReadDipBuyPlanVisible: visible,
    });
    if (!entry) {
      return null;
    }
    this.persistWatchlist();
    if (this.liveWatchlistPublisher) {
      await this.liveWatchlistPublisher.publish(
        buildTradersLinkAiReadVisibilityPatch({ symbol, dipBuyPlanVisible: visible }),
      );
    }
    return entry;
  }

  private loadMarketStructureStoryMemory(): void {
    if (!this.marketStructureStoryMemoryPath || !existsSync(this.marketStructureStoryMemoryPath)) {
      return;
    }

    try {
      const snapshot = JSON.parse(
        readFileSync(this.marketStructureStoryMemoryPath, "utf8"),
      ) as MarketStructureStoryMemorySnapshot;
      this.marketStructureStoryMemory.hydrate(snapshot);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[ManualWatchlistRuntimeManager] Failed to load market structure story memory: ${message}`);
    }
  }

  private persistMarketStructureStoryMemory(): void {
    if (!this.marketStructureStoryMemoryPath) {
      return;
    }

    try {
      mkdirSync(dirname(this.marketStructureStoryMemoryPath), { recursive: true });
      writeFileSync(
        this.marketStructureStoryMemoryPath,
        `${JSON.stringify(this.marketStructureStoryMemory.toSnapshot(), null, 2)}\n`,
        "utf8",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[ManualWatchlistRuntimeManager] Failed to persist market structure story memory: ${message}`);
    }
  }

  private setEntryOperation(symbol: string, operationStatus: string | null): void {
    this.watchlistStore.patchEntry(symbol, {
      operationStatus: operationStatus ?? undefined,
    });
  }

  private setLevelsReadyOperation(symbol: string): void {
    const entry = this.watchlistStore.getEntry(symbol);
    this.setEntryOperation(
      symbol,
      entry?.active && entry.lifecycle === "active" ? "monitoring live price" : "levels ready",
    );
  }

  private markSeededLevelsReady(symbol: string): void {
    const entry = this.watchlistStore.getEntry(symbol);
    if (
      !entry?.active ||
      entry.lifecycle === "activating" ||
      entry.lifecycle === "activation_failed" ||
      entry.lifecycle === "inactive"
    ) {
      return;
    }

    this.watchlistStore.patchEntry(symbol, {
      lifecycle: "active",
      refreshPending: false,
      lastError: null,
      operationStatus: "monitoring live price",
    });
  }

  private isEntryActive(symbol: string): boolean {
    const entry = this.watchlistStore.getEntry(symbol);
    return Boolean(entry?.active && entry.lifecycle !== "inactive" && entry.lifecycle !== "activation_failed");
  }

  private isEntryAvailableForActivationWork(symbol: string): boolean {
    const entry = this.watchlistStore.getEntry(symbol);
    return Boolean(
      entry &&
      (this.isEntryActive(symbol) ||
        (!entry.active && entry.lifecycle === "activating")),
    );
  }

  private markSnapshotReady(symbol: string, timestamp?: number): void {
    const entry = this.watchlistStore.getEntry(symbol);
    const pendingActivation = entry?.active === false && entry.lifecycle === "activating";
    this.watchlistStore.patchEntry(symbol, pendingActivation
      ? {
          ...(timestamp !== undefined ? { lastLevelPostAt: timestamp } : {}),
          refreshPending: true,
          lastError: null,
          operationStatus: "snapshot ready; preparing live monitoring",
        }
      : {
          active: true,
          lifecycle: "active",
          ...(timestamp !== undefined ? { lastLevelPostAt: timestamp } : {}),
          refreshPending: false,
          lastError: null,
          operationStatus: "monitoring live price",
        });
  }

  private nextActivationEpoch(symbol: string): number {
    const normalizedSymbol = normalizeSymbol(symbol);
    const nextEpoch = (this.activationEpochs.get(normalizedSymbol) ?? 0) + 1;
    this.activationEpochs.set(normalizedSymbol, nextEpoch);
    return nextEpoch;
  }

  private isActivationCurrent(symbol: string, epoch: number | undefined): boolean {
    return epoch === undefined || this.activationEpochs.get(normalizeSymbol(symbol)) === epoch;
  }

  private assertActivationCurrent(symbol: string, epoch: number | undefined): void {
    if (epoch === undefined) {
      return;
    }

    const entry = this.watchlistStore.getEntry(symbol);
    if (
      !this.isActivationCurrent(symbol, epoch) ||
      !entry ||
      entry.lifecycle === "inactive"
    ) {
      throw new ActivationCancelledError(symbol);
    }
  }

  private resolveSnapshotReferencePrice(
    symbol: string,
    timestamp: number,
    referencePriceOverride?: number,
  ): SnapshotReferencePrice {
    const levels = this.options.levelStore.getLevels(symbol);
    const metadataReferencePrice = levels?.metadata.referencePrice;

    if (
      typeof referencePriceOverride === "number" &&
      Number.isFinite(referencePriceOverride) &&
      referencePriceOverride > 0
    ) {
      return {
        price: referencePriceOverride,
        source: "override",
        metadataReferencePrice,
      };
    }

    const entry = this.watchlistStore.getEntry(symbol);
    if (
      typeof entry?.lastPrice === "number" &&
      Number.isFinite(entry.lastPrice) &&
      entry.lastPrice > 0 &&
      typeof entry.lastPriceUpdateAt === "number" &&
      Number.isFinite(entry.lastPriceUpdateAt)
    ) {
      const livePriceAgeMs = Math.max(0, timestamp - entry.lastPriceUpdateAt);
      // lastPrice is the newest timestamped quote selected by the stock-context
      // resolver or live feed. Wall-clock age does not make a prior postmarket
      // trade less current when no newer trade exists (for example, overnight
      // or on a weekend).
      return {
        price: entry.lastPrice,
        source: "live_price",
        livePriceAgeMs,
        metadataReferencePrice,
      };
    }

    return {
      price: metadataReferencePrice ?? 0,
      source: "level_metadata",
      metadataReferencePrice,
    };
  }

  private buildLevelSnapshotPayload(
    symbol: string,
    timestamp: number,
    referencePriceOverride?: number,
  ): LevelSnapshotPayload {
    const referencePrice = this.resolveSnapshotReferencePrice(
      symbol,
      timestamp,
      referencePriceOverride,
    );
    const currentPrice = referencePrice.price;
    const normalizedPrice = Math.max(currentPrice, 0);
    const tolerance = snapshotPriceTolerance(Math.max(normalizedPrice, 0.0001));
    const levelsOutput = this.options.levelStore.getLevels(symbol);
    const websiteSpecialLevels = this.resolveWebsiteSpecialLevels(symbol, levelsOutput);
    const priorRegularClose = this.priorRegularCloseBySymbol.get(symbol) ?? null;
    const forwardResistanceRangePct = snapshotForwardResistanceRangePct(normalizedPrice);
    const maxForwardResistancePrice =
      normalizedPrice * (1 + forwardResistanceRangePct);
    const surfacedSupportZones = this.options.levelStore.getSupportZones(symbol);
    const surfacedResistanceZones = this.options.levelStore.getResistanceZones(symbol);
    const extensionSupportCandidates = levelsOutput?.extensionLevels.support ?? [];
    const extensionResistanceCandidates = levelsOutput?.extensionLevels.resistance ?? [];
    const fullLadderSupportCandidates = [
      ...surfacedSupportZones,
      ...(levelsOutput?.fullLadderLevels?.support ?? []),
      ...extensionSupportCandidates,
    ];
    const fullLadderResistanceCandidates = [
      ...surfacedResistanceZones,
      ...(levelsOutput?.fullLadderLevels?.resistance ?? []),
      ...extensionResistanceCandidates,
    ].filter(zone => !isSyntheticResistance(zone));
    const displayableSupportBase = fullLadderSupportCandidates.filter((zone) =>
      isSnapshotZoneDisplayableForSide(zone, normalizedPrice, tolerance, "support"),
    );
    const displayableResistanceBase = fullLadderResistanceCandidates.filter(
      (zone) =>
        isSnapshotZoneDisplayableForSide(zone, normalizedPrice, tolerance, "resistance") &&
        zone.zoneLow <= maxForwardResistancePrice,
    );
    const supportCandidatesForDisplay = buildSnapshotSideZones({
      primaryZones: displayableSupportBase,
      oppositeZones: fullLadderResistanceCandidates,
      currentPrice: normalizedPrice,
      tolerance,
      side: "support",
      maxForwardResistancePrice,
    });
    const resistanceCandidatesForDisplay = buildSnapshotSideZones({
      primaryZones: displayableResistanceBase,
      oppositeZones: fullLadderSupportCandidates,
      currentPrice: normalizedPrice,
      tolerance,
      side: "resistance",
      maxForwardResistancePrice,
    });
    const verifiedFiftyTwoWeekLow = buildVerifiedFiftyTwoWeekLow({
      timestamp,
      tolerance,
      yahooSessionRange: this.yahooCurrentSessionSupportFallbackBySymbol.get(symbol),
    });
    const yahooCurrentSessionSupportFallback = buildYahooCurrentSessionLowSupportFallback({
      symbol,
      tolerance,
      timestamp,
      yahooSessionRange: this.yahooCurrentSessionSupportFallbackBySymbol.get(symbol),
      existingSupportZones: supportCandidatesForDisplay,
    });
    const yahooSessionLowIsAtOrBelowPrice =
      yahooCurrentSessionSupportFallback !== null &&
      yahooCurrentSessionSupportFallback.representativePrice <= normalizedPrice + tolerance;
    const supportCandidatesWithYahooFallback = yahooSessionLowIsAtOrBelowPrice
      ? [...supportCandidatesForDisplay, yahooCurrentSessionSupportFallback]
      : supportCandidatesForDisplay;
    const yahooCurrentSessionResistanceFallback = buildYahooCurrentSessionHighResistanceFallback({
      symbol,
      currentPrice: normalizedPrice,
      tolerance,
      timestamp,
      yahooSessionRange: this.yahooCurrentSessionSupportFallbackBySymbol.get(symbol),
      existingResistanceZones: resistanceCandidatesForDisplay,
    });
    const resistanceCandidatesWithYahooFallback = yahooCurrentSessionResistanceFallback
      ? [...resistanceCandidatesForDisplay, yahooCurrentSessionResistanceFallback]
      : resistanceCandidatesForDisplay;
    const resistanceCandidatesWithOuterAnchor = addSnapshotStructuralOuterResistanceAnchor({
      zones: resistanceCandidatesWithYahooFallback,
      allCandidates: fullLadderResistanceCandidates,
      currentPrice: normalizedPrice,
      tolerance,
      maxForwardResistancePrice,
    });
    const supportProvenancePolicy = applySnapshotLevelProvenancePolicy({
      zones: supportCandidatesWithYahooFallback,
      currentPrice: normalizedPrice,
      timestamp,
      side: "support",
      mode: this.levelProvenanceMode,
    });
    const resistanceProvenancePolicy = applySnapshotLevelProvenancePolicy({
      zones: resistanceCandidatesWithOuterAnchor,
      currentPrice: normalizedPrice,
      timestamp,
      side: "resistance",
      mode: this.levelProvenanceMode,
    });
    const supportZones = compactSnapshotZones(
      supportProvenancePolicy.zones,
      normalizedPrice,
      "support",
    );
    const ladderSupportZones = sortSnapshotZones(
      supportProvenancePolicy.zones,
      "support",
    );
    const resistanceZones = compactSnapshotZones(
      resistanceProvenancePolicy.zones,
      normalizedPrice,
      "resistance",
    );
    const ladderResistanceZones = sortSnapshotZones(
      resistanceProvenancePolicy.zones,
      "resistance",
    );
    const supportDisplayZones = buildSnapshotDisplayZones(supportZones, normalizedPrice, "support");
    const resistanceDisplayZones = buildSnapshotDisplayZones(
      resistanceZones,
      normalizedPrice,
      "resistance",
    );
    const ladderSupportDisplayZones = buildSnapshotDisplayZones(
      ladderSupportZones,
      normalizedPrice,
      "support",
    );
    const ladderResistanceDisplayZones = buildSnapshotDisplayZones(
      ladderResistanceZones,
      normalizedPrice,
      "resistance",
    );
    const technicalContext = this.technicalContextBySymbol.get(symbol) ?? null;
    const refreshedTechnicalContext = technicalContext === null
      ? null
      : refreshTechnicalContextForPrice(technicalContext, normalizedPrice);
    const availableTimeframes = levelsOutput?.metadata.availableTimeframes ??
      (["daily", "4h", "5m"] as const).filter(
        (timeframe) => levelsOutput?.metadata.providerByTimeframe[timeframe] !== undefined,
      );
    const levelCoverage = levelsOutput?.metadata.coverage ??
      (availableTimeframes.length === 3 ? "full" : "limited");
    const roleFlipCandles = this.technicalContextCandleStore.getCandles(symbol);

    return buildLevelSnapshotPayloadFromEngineOutput({
      output: levelsOutput,
      symbol,
      currentPrice: normalizedPrice,
      supportZones: supportDisplayZones,
      resistanceZones: resistanceDisplayZones,
      ladderSupportZones: ladderSupportDisplayZones,
      ladderResistanceZones: ladderResistanceDisplayZones,
      timestamp,
      audit: buildSnapshotAudit({
        currentPrice: normalizedPrice,
        tolerance,
        maxForwardResistancePrice,
        referencePriceSource: referencePrice.source,
        livePriceAgeMs: referencePrice.livePriceAgeMs,
        metadataReferencePrice: referencePrice.metadataReferencePrice,
        surfacedSupportZones: yahooSessionLowIsAtOrBelowPrice
          ? [...surfacedSupportZones, yahooCurrentSessionSupportFallback]
          : surfacedSupportZones,
        surfacedResistanceZones: yahooCurrentSessionResistanceFallback
          ? [...surfacedResistanceZones, yahooCurrentSessionResistanceFallback]
          : surfacedResistanceZones,
        fullLadderSupportZones: levelsOutput?.fullLadderLevels?.support ?? [],
        fullLadderResistanceZones: levelsOutput?.fullLadderLevels?.resistance ?? [],
        extensionSupportZones: extensionSupportCandidates,
        extensionResistanceZones: extensionResistanceCandidates,
        displayedSupportZones: supportZones,
        displayedResistanceZones: resistanceZones,
        supportProvenancePolicy,
        resistanceProvenancePolicy,
      }),
      marketStructure: this.getMarketStructureSnapshot(symbol),
      potentialMoveRead: this.potentialMoveReadBySymbol.get(symbol) ?? null,
      tradeSetupThesisRead: this.tradeSetupThesisReadBySymbol.get(symbol) ?? null,
      ...(verifiedFiftyTwoWeekLow ? { verifiedFiftyTwoWeekLow } : {}),
      ...(yahooCurrentSessionSupportFallback &&
      yahooCurrentSessionSupportFallback.notes.includes("reliable_52_week_low") &&
      yahooCurrentSessionSupportFallback.representativePrice > normalizedPrice + tolerance
        ? {
            lastDetectableSupport: {
              price: yahooCurrentSessionSupportFallback.representativePrice,
              sourceLabel: "52-week low",
            },
          }
        : {}),
      technicalContext: refreshedTechnicalContext,
      priorRegularClosePrice: priorRegularClose?.price ?? null,
      priorRegularCloseSource: priorRegularClose?.source ?? null,
      specialLevels: websiteSpecialLevels,
      levelDataQuality: {
        status: levelCoverage,
        availableTimeframes: [...availableTimeframes],
        flags: levelsOutput?.metadata.dataQualityFlags ?? [],
        ...(levelCoverage === "limited"
          ? { message: "Limited-history map: use the available intraday structure, but verify higher-timeframe levels manually." }
          : {}),
      },
      roleFlipContext: {
        ...buildRecentAtrRoleFlipContext(roleFlipCandles, normalizedPrice, timestamp),
        tickSize: inferredSmallCapTickSize(normalizedPrice),
      },
    });
  }

  private resolveWebsiteSpecialLevels(
    symbolInput: string,
    levelsOutput: LevelEngineOutput | null | undefined = this.options.levelStore.getLevels(symbolInput),
  ): LevelSnapshotPayload["specialLevels"] {
    const symbol = normalizeSymbol(symbolInput);
    const liveCandles = this.technicalContextCandleStore.getCandles(symbol);
    const liveSpecialLevels = liveCandles.length > 0
      ? buildSpecialLevelCandidates(symbol, liveCandles, []).summary
      : undefined;
    return mergeWebsiteSpecialLevels(levelsOutput?.specialLevels, liveSpecialLevels);
  }

  private buildLevelExtensionPayload(
    symbol: string,
    side: LevelExtensionSide,
    timestamp: number,
  ): LevelExtensionPayload | null {
    const rawZones =
      side === "resistance"
        ? this.options.levelStore.getExtensionResistanceZones(symbol)
        : this.options.levelStore.getExtensionSupportZones(symbol);
    const snapshotState = this.activeSnapshotState.get(symbol);
    const levelsOutput = this.options.levelStore.getLevels(symbol);
    const referencePrice =
      snapshotState?.referencePrice ?? levelsOutput?.metadata.referencePrice ?? null;
    const entry = this.watchlistStore.getEntry(symbol);
    const livePrice =
      typeof entry?.lastPrice === "number" &&
      Number.isFinite(entry.lastPrice) &&
      entry.lastPrice > 0 &&
      typeof entry.lastPriceUpdateAt === "number" &&
      Number.isFinite(entry.lastPriceUpdateAt) &&
      Math.max(0, timestamp - entry.lastPriceUpdateAt) <= EXTENSION_LIVE_REFERENCE_MAX_AGE_MS
        ? entry.lastPrice
        : null;
    const referenceTolerance =
      typeof referencePrice === "number" && Number.isFinite(referencePrice) && referencePrice > 0
        ? snapshotPriceTolerance(referencePrice)
        : 0;
    const referenceFilteredZones =
      typeof referencePrice === "number" && Number.isFinite(referencePrice) && referencePrice > 0
        ? rawZones.filter((zone) =>
            side === "resistance"
              ? zone.zoneHigh > referencePrice + referenceTolerance
              : zone.zoneLow < referencePrice - referenceTolerance,
          )
        : rawZones;
    const clearedLevel =
      side === "resistance"
        ? snapshotState?.lastClearedResistance ?? null
        : snapshotState?.lastClearedSupport ?? null;
    const clearedFilteredZones =
      typeof clearedLevel === "number" && Number.isFinite(clearedLevel) && clearedLevel > 0
        ? referenceFilteredZones.filter((zone) => {
            const tolerance = snapshotPriceTolerance(clearedLevel);
            return side === "resistance"
              ? zone.zoneHigh > clearedLevel + tolerance
              : zone.zoneLow < clearedLevel - tolerance;
          })
        : referenceFilteredZones;
    const liveFilteredZones =
      livePrice !== null
        ? clearedFilteredZones.filter((zone) => {
            const tolerance = snapshotPriceTolerance(livePrice);
            return side === "resistance"
              ? zone.zoneHigh > livePrice + tolerance
              : zone.zoneLow < livePrice - tolerance;
          })
        : [];
    const zones = liveFilteredZones.length > 0 ? liveFilteredZones : clearedFilteredZones;
    const levels = uniqueSortedLevels(
      zones.map((zone) => zone.representativePrice),
      side === "resistance" ? "asc" : "desc",
    );

    if (levels.length === 0) {
      return null;
    }

    return {
      symbol,
      side,
      levels,
      timestamp,
    };
  }

  private async postLevelSnapshot(
    symbol: string,
    threadId: string,
    timestamp: number,
    referencePriceOverride?: number,
    allowPendingActivation = false,
  ): Promise<LevelSnapshotPayload | null> {
    if (
      !this.isEntryActive(symbol) &&
      !(allowPendingActivation && this.isEntryAvailableForActivationWork(symbol))
    ) {
      return null;
    }

    this.setEntryOperation(symbol, "posting level snapshot");
    const payload = this.buildLevelSnapshotPayload(symbol, timestamp, referencePriceOverride);
    if (payload.audit?.referencePriceSource === "live_price" && payload.currentPrice > 0) {
      const entry = this.watchlistStore.getEntry(symbol);
      const quoteTimestamp =
        typeof entry?.lastPriceUpdateAt === "number" && Number.isFinite(entry.lastPriceUpdateAt)
          ? entry.lastPriceUpdateAt
          : payload.timestamp;
      this.publishLiveTickerData({
        symbol,
        timestamp: quoteTimestamp,
        lastPrice: payload.currentPrice,
      }, { force: true });
    }
    const snapshotKey = buildLevelSnapshotKey(payload);
    const existingState = this.activeSnapshotState.get(symbol);
    const candidateLevelCount =
      (payload.audit?.supportCandidates.length ?? 0) +
      (payload.audit?.resistanceCandidates.length ?? 0);
    const hasDisplayedLevels =
      payload.supportZones.length > 0 || payload.resistanceZones.length > 0;

    if (!hasDisplayedLevels && candidateLevelCount > 0) {
      this.activeSnapshotState.set(symbol, {
        lastSnapshot: snapshotKey,
        highestResistance: null,
        lowestSupport: null,
        referencePrice: payload.currentPrice,
        displayedSupportZones: payload.supportZones,
        displayedResistanceZones: payload.resistanceZones,
        lastRefreshTriggerResistance: null,
        lastRefreshTriggerSupport: null,
        lastRefreshTimestamp: timestamp,
        lastExtensionPostKey: null,
        lastExtensionPostTimestamp: null,
        extensionPostInFlightKey: null,
      });
      this.markSnapshotReady(symbol);
      this.emitLifecycle("alert_suppressed", {
        symbol,
        threadId,
        details: {
          eventType: "level_snapshot",
          reason: "snapshot_no_actionable_levels",
          supportCount: payload.supportZones.length,
          resistanceCount: payload.resistanceZones.length,
          candidateLevelCount,
          currentPrice: payload.currentPrice,
        },
      });
      return null;
    }

    if (existingState?.lastSnapshot === snapshotKey) {
      if (
        !this.isEntryActive(symbol) &&
        !(allowPendingActivation && this.isEntryAvailableForActivationWork(symbol))
      ) {
        return null;
      }
      this.activeSnapshotState.set(symbol, {
        ...existingState,
        highestResistance: payload.resistanceZones.at(-1)?.representativePrice ?? null,
        lowestSupport: payload.supportZones.at(-1)?.representativePrice ?? null,
        referencePrice: payload.currentPrice,
        displayedSupportZones: payload.supportZones,
        displayedResistanceZones: payload.resistanceZones,
      });
      this.markSnapshotReady(symbol, timestamp);
      return payload;
    }

    await this.options.discordAlertRouter.routeLevelSnapshot(threadId, payload);
    if (
      !this.isEntryActive(symbol) &&
      !(allowPendingActivation && this.isEntryAvailableForActivationWork(symbol))
    ) {
      return null;
    }
    this.recordLiveThreadPost({
      symbol,
      timestamp,
      kind: "snapshot",
      critical: true,
      eventType: null,
      whyPosted: "level snapshot posted after candle seeding",
    });
    const postedMarketStructureKeys = this.marketStructureStoryMemory.markPosted(
      symbol,
      timestamp,
      payload.marketStructure,
    );
    if (postedMarketStructureKeys.length > 0) {
      this.persistMarketStructureStoryMemory();
    }
    this.emitLifecycle("snapshot_posted", {
      symbol,
      threadId,
      details: {
        supportCount: payload.supportZones.length,
        resistanceCount: payload.resistanceZones.length,
        currentPrice: payload.currentPrice,
        referencePriceSource: payload.audit?.referencePriceSource ?? null,
        metadataReferencePrice: payload.audit?.metadataReferencePrice ?? null,
      },
    });
    this.activeSnapshotState.set(symbol, {
      lastSnapshot: snapshotKey,
      highestResistance: payload.resistanceZones.at(-1)?.representativePrice ?? null,
      lowestSupport: payload.supportZones.at(-1)?.representativePrice ?? null,
      referencePrice: payload.currentPrice,
      displayedSupportZones: payload.supportZones,
      displayedResistanceZones: payload.resistanceZones,
      lastRefreshTriggerResistance: null,
      lastRefreshTriggerSupport: null,
      lastRefreshTimestamp: timestamp,
      lastExtensionPostKey: null,
      lastExtensionPostTimestamp: null,
      extensionPostInFlightKey: null,
    });
    this.markSnapshotReady(symbol, timestamp);
    return payload;
  }

  private prepareLevelSnapshotForSameDayReactivation(
    symbol: string,
    timestamp: number,
  ): LevelSnapshotPayload {
    const payload = this.buildLevelSnapshotPayload(symbol, timestamp);
    this.activeSnapshotState.set(symbol, {
      lastSnapshot: buildLevelSnapshotKey(payload),
      highestResistance: payload.resistanceZones.at(-1)?.representativePrice ?? null,
      lowestSupport: payload.supportZones.at(-1)?.representativePrice ?? null,
      referencePrice: payload.currentPrice,
      displayedSupportZones: payload.supportZones,
      displayedResistanceZones: payload.resistanceZones,
      lastRefreshTriggerResistance: null,
      lastRefreshTriggerSupport: null,
      lastRefreshTimestamp: timestamp,
      lastExtensionPostKey: null,
      lastExtensionPostTimestamp: null,
      extensionPostInFlightKey: null,
    });
    this.markSnapshotReady(symbol, timestamp);
    return payload;
  }

  private triggerAutoCleanRead(params: {
    symbol: string;
    threadId: string;
    payload: LevelSnapshotPayload | null;
  }): void {
    const autoCleanReadGenerator = this.options.autoCleanReadGenerator;
    if (!autoCleanReadGenerator || !params.payload) {
      return;
    }

    const ladderText = formatLevelLadderMessage(params.payload);
    if (!ladderText) {
      return;
    }

    const entry = this.watchlistStore.getEntry(params.symbol);
    this.emitLifecycle("ai_clean_read_requested", {
      symbol: params.symbol,
      threadId: params.threadId,
      details: {
        currentPrice: params.payload.currentPrice,
        hasPromptNotes: Boolean(entry?.note),
      },
    });

    const input = {
      symbol: params.symbol,
      currentPrice: formatSnapshotLevel(params.payload.currentPrice),
      ladderText,
      aiPromptNotes: entry?.note,
    };

    void (async () => {
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= AUTO_CLEAN_READ_MAX_ATTEMPTS; attempt += 1) {
        try {
          if (attempt > 1) {
            this.emitLifecycle("ai_clean_read_retrying", {
              symbol: params.symbol,
              threadId: params.threadId,
              details: {
                attempt,
                maxAttempts: AUTO_CLEAN_READ_MAX_ATTEMPTS,
              },
            });
          }

          const result = await autoCleanReadGenerator(input);
          if (attempt > 1) {
            this.emitLifecycle("ai_clean_read_retry_succeeded", {
              symbol: params.symbol,
              threadId: params.threadId,
              details: {
                attempt,
                recordId: result?.id ?? null,
                model: result?.model ?? null,
              },
            });
          }
          return result;
        } catch (error) {
          lastError = error;
          if (attempt < AUTO_CLEAN_READ_MAX_ATTEMPTS && isAbortLikeError(error)) {
            await delay(AUTO_CLEAN_READ_RETRY_DELAY_MS);
            continue;
          }
          throw error;
        }
      }

      throw lastError;
    })()
      .then((result) => {
        this.emitLifecycle("ai_clean_read_generated", {
          symbol: params.symbol,
          threadId: params.threadId,
          details: {
            recordId: result?.id ?? null,
            model: result?.model ?? null,
          },
        });
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        this.emitLifecycle("ai_clean_read_failed", {
          symbol: params.symbol,
          threadId: params.threadId,
          details: {
            error: message,
          },
        });
        console.error(`[ManualWatchlistRuntimeManager] Failed to generate AI clean read for ${params.symbol}: ${message}`);
      });
  }

  private async refreshPublishedCompanyInfo(symbolInput: string): Promise<void> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    const provider = this.options.stockContextProvider;
    const publisher = this.liveWatchlistPublisher;
    const cycleId = entry?.publicationReview?.cycleId;
    const epoch = this.activationEpochs.get(symbol);
    const canPublish = () => {
      const current = this.watchlistStore.getEntry(symbol);
      return current?.active === true && current.publicationReview?.cycleId === cycleId &&
        this.activationEpochs.get(symbol) === epoch &&
        this.isWatchlistPublicationApproved({ symbol, cards: {} });
    };
    if (!provider || !publisher || !canPublish() || this.companyInfoRefreshInFlight.has(symbol)) return;
    this.companyInfoRefreshInFlight.add(symbol);
    try {
      const preview = await provider.getThreadPreview(symbol);
      if (!canPublish()) return;
      const timestamp = this.options.now?.() ?? Date.now();
      const context = buildLiveWatchlistAlertPatch({ ...buildFinnhubThreadPreviewPayload(preview), timestamp });
      const card = context?.cards.companyInfo;
      if (!card || context?.symbol !== symbol) return;
      // Website-only enrichment: never route through Discord, modify the frozen
      // approval, reset Added time, or republish an analysis/private notes draft.
      await publisher.publish({ symbol, updatedAt: timestamp, cards: { companyInfo: card } });
    } catch (error) {
      console.warn("[ManualWatchlistRuntimeManager] Company Info unavailable for " + symbol + ": " + (error instanceof Error ? error.message : String(error)));
    } finally {
      this.companyInfoRefreshInFlight.delete(symbol);
    }
  }

  private async maybePostStockContext(
    symbol: string,
    threadId: string,
    timestamp: number,
  ): Promise<void> {
    const stockContextProvider = this.options.stockContextProvider;
    if (!stockContextProvider) {
      return;
    }

    try {
      const preview = await stockContextProvider.getThreadPreview(symbol);
      // A provider quote timestamp can be the regular-session close while this
      // context is being posted hours later in extended trading. The website
      // treats the first stock-context patch as the ticker's Added time, so
      // preserve the activation/posting timestamp here rather than the quote's
      // last-trade timestamp.
      const payload = {
        ...buildFinnhubThreadPreviewPayload(preview),
        timestamp,
      };
      const currentPrice = resolveStockContextCurrentPrice(preview);
      const priorRegularClose = resolvePriorRegularCloseReference(preview);
      if (priorRegularClose) {
        this.priorRegularCloseBySymbol.set(symbol, priorRegularClose);
      } else {
        this.priorRegularCloseBySymbol.delete(symbol);
      }
      if (currentPrice) {
        this.watchlistStore.patchEntry(symbol, {
          lastPrice: currentPrice.price,
          lastPriceUpdateAt: currentPrice.timestamp ?? timestamp,
        });
      }
      await this.options.discordAlertRouter.routeAlert(threadId, payload);
      this.recordLiveThreadPost({
        symbol,
        timestamp,
        kind: "stock_context",
        critical: false,
        budgeted: false,
        eventType: null,
        whyPosted: payload.metadata?.whyPosted ?? "stock context posted after activation",
      });
      this.clearDeliveryFailure(symbol, timestamp);
      this.emitLifecycle("stock_context_posted", {
        symbol,
        threadId,
        details: {
          exchange: preview.profile.exchange?.trim() || null,
          industry: preview.profile.finnhubIndustry?.trim() || null,
          marketCap: preview.profile.marketCapitalization ?? null,
          yahooMarketCap: preview.yahoo?.summary?.marketCap ?? preview.yahoo?.quote?.marketCap ?? null,
          yahooFloatShares: preview.yahoo?.summary?.floatShares ?? null,
          currentPrice: currentPrice?.price ?? null,
          currentPriceSource: currentPrice?.source ?? null,
          currentPriceTimestamp: currentPrice?.timestamp ?? null,
          priorRegularClose: priorRegularClose?.price ?? null,
          priorRegularCloseSource: priorRegularClose?.source ?? null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.emitLifecycle("stock_context_post_failed", {
        symbol,
        threadId,
        details: {
          error: message,
        },
      });
      console.error(`[ManualWatchlistRuntimeManager] Failed to post stock context for ${symbol}: ${message}`);
    }
  }

  private async postLevelExtension(
    symbol: string,
    threadId: string,
    side: LevelExtensionSide,
    timestamp: number,
  ): Promise<"posted" | "duplicate" | "unavailable"> {
    if (!this.isEntryActive(symbol)) {
      return "unavailable";
    }

    const payload = this.buildLevelExtensionPayload(symbol, side, timestamp);
    if (!payload) {
      return "unavailable";
    }

    const extensionKey = JSON.stringify({
      symbol: payload.symbol,
      side: payload.side,
      levels: payload.levels,
    });
    const existingState = this.activeSnapshotState.get(symbol);
    if (
      existingState?.extensionPostInFlightKey === extensionKey ||
      existingState?.lastExtensionPostKey === extensionKey
    ) {
      return "duplicate";
    }

    this.activeSnapshotState.set(symbol, {
      lastSnapshot: existingState?.lastSnapshot ?? "",
      highestResistance: existingState?.highestResistance ?? null,
      lowestSupport: existingState?.lowestSupport ?? null,
      referencePrice: existingState?.referencePrice ?? null,
      displayedSupportZones: existingState?.displayedSupportZones,
      displayedResistanceZones: existingState?.displayedResistanceZones,
      lastRefreshTriggerResistance: existingState?.lastRefreshTriggerResistance ?? null,
      lastRefreshTriggerSupport: existingState?.lastRefreshTriggerSupport ?? null,
      lastRefreshTimestamp: existingState?.lastRefreshTimestamp ?? null,
      lastExtensionPostKey: existingState?.lastExtensionPostKey ?? null,
      lastExtensionPostTimestamp: existingState?.lastExtensionPostTimestamp ?? null,
      extensionPostInFlightKey: extensionKey,
      lastClearedResistance: existingState?.lastClearedResistance ?? null,
      lastClearedSupport: existingState?.lastClearedSupport ?? null,
      lastLevelClearTimestamp: existingState?.lastLevelClearTimestamp ?? null,
    });

    try {
      await this.options.discordAlertRouter.routeLevelExtension(threadId, payload);
      if (!this.isEntryActive(symbol)) {
        return "unavailable";
      }
      this.recordLiveThreadPost({
        symbol,
        timestamp,
        kind: "extension",
        critical: true,
        eventType: null,
        whyPosted: "level extension posted after price moved beyond snapshot ladder",
      });
      this.emitLifecycle("extension_posted", {
        symbol,
        threadId,
        details: {
          side,
          levelCount: payload.levels.length,
        },
      });
      const activatedZones = this.options.levelStore.activateExtensionLevels(symbol, side);
      const nextDisplayedResistanceZones =
        side === "resistance"
          ? buildSnapshotDisplayZones(activatedZones, existingState?.referencePrice ?? payload.levels[0] ?? 0, "resistance")
          : existingState?.displayedResistanceZones;
      const nextDisplayedSupportZones =
        side === "support"
          ? buildSnapshotDisplayZones(activatedZones, existingState?.referencePrice ?? payload.levels[0] ?? 0, "support")
          : existingState?.displayedSupportZones;
      this.activeSnapshotState.set(symbol, {
        lastSnapshot: existingState?.lastSnapshot ?? "",
        highestResistance:
          side === "resistance"
            ? activatedZones.at(-1)?.representativePrice ?? existingState?.highestResistance ?? null
            : existingState?.highestResistance ?? null,
        lowestSupport:
          side === "support"
            ? activatedZones.at(-1)?.representativePrice ?? existingState?.lowestSupport ?? null
            : existingState?.lowestSupport ?? null,
        referencePrice: existingState?.referencePrice ?? null,
        displayedSupportZones: nextDisplayedSupportZones,
        displayedResistanceZones: nextDisplayedResistanceZones,
        lastRefreshTriggerResistance: existingState?.lastRefreshTriggerResistance ?? null,
        lastRefreshTriggerSupport: existingState?.lastRefreshTriggerSupport ?? null,
        lastRefreshTimestamp: existingState?.lastRefreshTimestamp ?? null,
        lastExtensionPostKey: extensionKey,
        lastExtensionPostTimestamp: timestamp,
        extensionPostInFlightKey: null,
        lastClearedResistance: existingState?.lastClearedResistance ?? null,
        lastClearedSupport: existingState?.lastClearedSupport ?? null,
        lastLevelClearTimestamp: existingState?.lastLevelClearTimestamp ?? null,
      });
      this.watchlistStore.patchEntry(symbol, {
        lifecycle: "active",
        lastExtensionPostAt: timestamp,
        operationStatus: "monitoring live price",
      });
      this.publishWebsiteSnapshotRefresh(symbol, timestamp);
      return "posted";
    } catch (error) {
      this.activeSnapshotState.set(symbol, {
        lastSnapshot: existingState?.lastSnapshot ?? "",
        highestResistance: existingState?.highestResistance ?? null,
        lowestSupport: existingState?.lowestSupport ?? null,
        referencePrice: existingState?.referencePrice ?? null,
        displayedSupportZones: existingState?.displayedSupportZones,
        displayedResistanceZones: existingState?.displayedResistanceZones,
        lastRefreshTriggerResistance: existingState?.lastRefreshTriggerResistance ?? null,
        lastRefreshTriggerSupport: existingState?.lastRefreshTriggerSupport ?? null,
        lastRefreshTimestamp: existingState?.lastRefreshTimestamp ?? null,
        lastExtensionPostKey: existingState?.lastExtensionPostKey ?? null,
        lastExtensionPostTimestamp: existingState?.lastExtensionPostTimestamp ?? null,
        extensionPostInFlightKey: null,
        lastClearedResistance: existingState?.lastClearedResistance ?? null,
        lastClearedSupport: existingState?.lastClearedSupport ?? null,
        lastLevelClearTimestamp: existingState?.lastLevelClearTimestamp ?? null,
      });
      throw error;
    }
  }

  private async refreshLevelsIfNeeded(symbol: string, timestamp: number): Promise<boolean> {
    const current = this.options.levelStore.getLevels(symbol);
    const decision = decideLevelRefresh({
      output: current,
      referenceTimestamp: timestamp,
    });

    if (!decision.shouldRefresh) {
      return false;
    }

    this.watchlistStore.patchEntry(symbol, {
      lifecycle: "refresh_pending",
      refreshPending: true,
      operationStatus: "refreshing stale levels",
    });
    try {
      await this.seedLevelsForSymbol(symbol, { force: true });
    } catch (error) {
      const existingLevels = this.options.levelStore.getLevels(symbol);
      if (existingLevels) {
        this.watchlistStore.patchEntry(symbol, {
          lifecycle: "active",
          refreshPending: false,
          operationStatus: "monitoring live price",
        });
      }
      throw error;
    }
    return true;
  }

  private shouldTriggerResistanceRefresh(
    update: LivePriceUpdate,
    snapshotState: ActiveLevelSnapshotState,
  ): boolean {
    const refreshBoundary = this.resistanceMapRefreshBoundary(snapshotState);
    if (!refreshBoundary) {
      return false;
    }

    const crossedAbove =
      update.lastPrice > refreshBoundary * (1 + FAST_LEVEL_CLEAR_CONFIRM_PCT);
    const distancePct = crossedAbove
      ? (update.lastPrice - refreshBoundary) / Math.max(refreshBoundary, 0.0001)
      : (refreshBoundary - update.lastPrice) / Math.max(refreshBoundary, 0.0001);

    if (
      distancePct < 0 ||
      (!crossedAbove && distancePct > LEVEL_REFRESH_THRESHOLD_PCT)
    ) {
      return false;
    }

    if (
      snapshotState.lastRefreshTriggerResistance === refreshBoundary &&
      snapshotState.lastRefreshTimestamp !== null &&
      update.timestamp - snapshotState.lastRefreshTimestamp < LEVEL_REFRESH_COOLDOWN_MS
    ) {
      return false;
    }

    return true;
  }

  private resistanceMapRefreshBoundary(snapshotState: ActiveLevelSnapshotState): number | null {
    const zones = (snapshotState.displayedResistanceZones ?? [])
      .map((zone) => zone.representativePrice)
      .filter((price) => Number.isFinite(price))
      .sort((left, right) => left - right);
    if (zones.length >= 2) {
      return zones[zones.length - 2] ?? null;
    }
    return snapshotState.highestResistance;
  }

  private shouldTriggerSupportRefresh(
    update: LivePriceUpdate,
    snapshotState: ActiveLevelSnapshotState,
  ): boolean {
    const refreshBoundary = this.supportMapRefreshBoundary(snapshotState);
    if (!refreshBoundary) {
      return false;
    }

    const crossedBelow =
      update.lastPrice < refreshBoundary * (1 - FAST_LEVEL_CLEAR_CONFIRM_PCT);

    const distancePct = crossedBelow
      ? (refreshBoundary - update.lastPrice) / Math.max(refreshBoundary, 0.0001)
      : (update.lastPrice - refreshBoundary) / Math.max(refreshBoundary, 0.0001);

    if (distancePct < 0 || (!crossedBelow && distancePct > LEVEL_REFRESH_THRESHOLD_PCT)) {
      return false;
    }

    if (
      snapshotState.lastRefreshTriggerSupport === refreshBoundary &&
      snapshotState.lastRefreshTimestamp !== null &&
      update.timestamp - snapshotState.lastRefreshTimestamp < LEVEL_REFRESH_COOLDOWN_MS
    ) {
      return false;
    }

    return true;
  }

  private supportMapRefreshBoundary(snapshotState: ActiveLevelSnapshotState): number | null {
    const zones = (snapshotState.displayedSupportZones ?? [])
      .map((zone) => zone.representativePrice)
      .filter((price) => Number.isFinite(price))
      .sort((left, right) => right - left);
    if (zones.length >= 2) {
      return zones[zones.length - 2] ?? null;
    }
    return snapshotState.lowestSupport;
  }

  private hasRecentCriticalPost(symbol: string, timestamp: number, eventType: string): boolean {
    return this.pruneLiveThreadPosts(symbol, timestamp).critical.some(
      (entry) =>
        entry.eventType === eventType &&
        Math.abs(timestamp - entry.timestamp) <= OPTIONAL_POST_CRITICAL_PREEMPT_WINDOW_MS,
    );
  }

  private mergeFastLevelReferences(zones: FastLevelReference[]): FastLevelReference[] {
    const sorted = [...zones]
      .filter((zone) => Number.isFinite(zone.representativePrice) && zone.representativePrice > 0)
      .sort((left, right) => left.representativePrice - right.representativePrice);
    const merged: FastLevelReference[] = [];

    for (const zone of sorted) {
      const existing = merged.find(
        (candidate) =>
          Math.abs(candidate.representativePrice - zone.representativePrice) <=
          snapshotPriceTolerance(zone.representativePrice),
      );
      if (!existing) {
        merged.push({ ...zone });
        continue;
      }

      if (
        fastLevelStrengthRank(zone.strengthLabel) >
        fastLevelStrengthRank(existing.strengthLabel)
      ) {
        existing.strengthLabel = zone.strengthLabel;
      }
      if (
        fastLevelSourceRank(zone.sourceLabel) >
        fastLevelSourceRank(existing.sourceLabel)
      ) {
        existing.sourceLabel = zone.sourceLabel;
      }
    }

    return merged;
  }

  private mergeDisplayedLevelReferenceMetadata(
    displayedZones: FastLevelReference[],
    supplementalZones: FastLevelReference[],
  ): FastLevelReference[] {
    const merged = displayedZones.map((zone) => ({ ...zone }));
    for (const zone of supplementalZones) {
      const existing = merged.find(
        (candidate) =>
          Math.abs(candidate.representativePrice - zone.representativePrice) <=
          snapshotPriceTolerance(zone.representativePrice),
      );
      if (!existing) {
        continue;
      }
      if (
        fastLevelStrengthRank(zone.strengthLabel) >
        fastLevelStrengthRank(existing.strengthLabel)
      ) {
        existing.strengthLabel = zone.strengthLabel;
      }
      if (
        fastLevelSourceRank(zone.sourceLabel) >
        fastLevelSourceRank(existing.sourceLabel)
      ) {
        existing.sourceLabel = zone.sourceLabel;
      }
    }
    return merged;
  }

  private getFastResistanceReferences(
    symbol: string,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference[] {
    return this.mergeFastLevelReferences([
      ...(snapshotState?.displayedResistanceZones ?? []),
      ...this.options.levelStore.getResistanceZones(symbol).map(withFastLevelSourceLabel),
      ...this.options.levelStore.getExtensionResistanceZones(symbol).map(withFastLevelSourceLabel),
    ]);
  }

  private getWebsiteTickerResistanceReferences(
    symbol: string,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference[] {
    return this.mergeFastLevelReferences([
      ...(snapshotState?.displayedResistanceZones ?? []),
      ...this.options.levelStore.getResistanceZones(symbol).map(withFastLevelSourceLabel),
      // Re-select the website path from historical structure as price moves,
      // even when it was outside the earlier tactical/displayed selection.
      ...(this.options.levelStore.getLevels(symbol)?.fullLadderLevels?.resistance ?? []).map(withFastLevelSourceLabel),
      ...this.options.levelStore.getExtensionResistanceZones(symbol).map(withFastLevelSourceLabel),
    ]);
  }

  private getFastSupportReferences(
    symbol: string,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference[] {
    return this.mergeFastLevelReferences([
      ...(snapshotState?.displayedSupportZones ?? []),
      ...this.options.levelStore.getSupportZones(symbol).map(withFastLevelSourceLabel),
      ...this.options.levelStore.getExtensionSupportZones(symbol).map(withFastLevelSourceLabel),
    ]);
  }

  private getWebsiteTickerSupportReferences(
    symbol: string,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference[] {
    return this.mergeFastLevelReferences([
      ...(snapshotState?.displayedSupportZones ?? []),
      ...this.options.levelStore.getSupportZones(symbol).map(withFastLevelSourceLabel),
      ...(this.options.levelStore.getLevels(symbol)?.fullLadderLevels?.support ?? []).map(withFastLevelSourceLabel),
      ...this.options.levelStore.getExtensionSupportZones(symbol).map(withFastLevelSourceLabel),
    ]);
  }

  private findNextResistanceAbove(
    symbol: string,
    clearedLevel: number,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference | null {
    return this.getFastResistanceReferences(symbol, snapshotState)
      .filter((zone) => zone.representativePrice > clearedLevel + snapshotPriceTolerance(clearedLevel))
      .sort((left, right) => left.representativePrice - right.representativePrice)[0] ?? null;
  }

  private findNextWebsiteResistanceAbove(
    symbol: string,
    clearedLevel: number,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference | null {
    return this.getWebsiteTickerResistanceReferences(symbol, snapshotState)
      .filter((zone) => zone.representativePrice > clearedLevel + snapshotPriceTolerance(clearedLevel))
      .sort((left, right) => left.representativePrice - right.representativePrice)[0] ?? null;
  }

  private findNextSupportBelow(
    symbol: string,
    clearedLevel: number,
    snapshotState?: ActiveLevelSnapshotState,
  ): FastLevelReference | null {
    return this.getFastSupportReferences(symbol, snapshotState)
      .filter((zone) => zone.representativePrice < clearedLevel - snapshotPriceTolerance(clearedLevel))
      .sort((left, right) => right.representativePrice - left.representativePrice)[0] ?? null;
  }

  private findTightLevelCluster(zones: FastLevelReference[]): FastLevelReference[] {
    const cluster: FastLevelReference[] = [];
    for (const zone of zones) {
      const levels = [...cluster, zone].map((candidate) => candidate.representativePrice);
      if (cluster.length > 0 && relativeLevelSpan(levels) > FAST_LEVEL_CLUSTER_MAX_SPAN_PCT) {
        break;
      }
      cluster.push(zone);
    }
    return cluster;
  }

  private findFastClearedResistanceCluster(
    symbol: string,
    snapshotState: ActiveLevelSnapshotState,
    lastPrice: number,
    timestamp: number,
  ): FastLevelReference[] {
    const zones = this.getFastResistanceReferences(symbol, snapshotState)
      .sort((left, right) => left.representativePrice - right.representativePrice);
    const lastCleared = this.highestRecentlyPostedResistanceClear(symbol, timestamp, snapshotState);
    const candidates = zones.filter((zone) => {
      const level = zone.representativePrice;
      const clearLine = Math.max(fastLevelHigh(zone), zone.representativePrice);
      if (
        lastCleared !== null &&
        level <= lastCleared + snapshotPriceTolerance(lastCleared)
      ) {
        return false;
      }
      return lastPrice >= clearLine * (1 + FAST_LEVEL_CLEAR_CONFIRM_PCT);
    });

    return this.findTightLevelCluster(candidates);
  }

  private findFastLostSupportCluster(
    symbol: string,
    snapshotState: ActiveLevelSnapshotState,
    lastPrice: number,
    timestamp: number,
  ): FastLevelReference[] {
    const zones = this.getFastSupportReferences(symbol, snapshotState)
      .sort((left, right) => right.representativePrice - left.representativePrice);
    const lastCleared = this.lowestRecentlyPostedSupportClear(symbol, timestamp, snapshotState);
    const candidates = zones.filter((zone) => {
      const level = zone.representativePrice;
      const clearLine = Math.min(fastLevelLow(zone), zone.representativePrice);
      if (
        lastCleared !== null &&
        level >= lastCleared - snapshotPriceTolerance(lastCleared)
      ) {
        return false;
      }
      return lastPrice <= clearLine * (1 - FAST_LEVEL_CLEAR_CONFIRM_PCT);
    });

    return this.findTightLevelCluster(candidates);
  }

  private async maybePostFastLevelClear(update: LivePriceUpdate): Promise<void> {
    const symbol = normalizeSymbol(update.symbol);
    const entry = this.watchlistStore.getEntry(symbol);
    const snapshotState = this.activeSnapshotState.get(symbol);

    if (!entry?.active || !entry.discordThreadId || !snapshotState) {
      return;
    }

    const resistanceCluster = this.findFastClearedResistanceCluster(
      symbol,
      snapshotState,
      update.lastPrice,
      update.timestamp,
    );
    const resistanceZone = resistanceCluster[resistanceCluster.length - 1] ?? null;
    const resistanceLevels = resistanceCluster.map((zone) => zone.representativePrice);
    const isResistanceCluster = resistanceLevels.length > 1;
    const resistance = resistanceZone?.representativePrice ?? null;
    const resistanceBreakLine =
      resistanceCluster.length > 0
        ? Math.max(...resistanceCluster.map((zone) => Math.max(fastLevelHigh(zone), zone.representativePrice)))
        : null;
    const lastClearedResistance = snapshotState.lastClearedResistance ?? null;
    const suppressRepeatedResistance =
      resistance !== null &&
      lastClearedResistance !== null &&
      Math.abs(resistance - lastClearedResistance) <= snapshotPriceTolerance(resistance);
    if (
      resistance !== null &&
      !suppressRepeatedResistance &&
      !this.shouldSuppressSameOrLowerValueLevelStory({
        symbol,
        level: resistance,
        eventType: "breakout",
        timestamp: update.timestamp,
      }) &&
      (
        !this.hasRecentCriticalPost(symbol, update.timestamp, "breakout") ||
        (
          lastClearedResistance !== null &&
          resistance > lastClearedResistance + snapshotPriceTolerance(lastClearedResistance)
        )
      )
    ) {
      const levelClearDecision = this.shouldPostLevelClearUpdate({
        symbol,
        timestamp: update.timestamp,
        eventType: "breakout",
        level: resistance,
        triggerPrice: update.lastPrice,
        majorChange: isResistanceCluster,
      });
      if (!levelClearDecision.shouldPost) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_clear_update",
            reason: levelClearDecision.reason,
          },
        });
        return;
      }
      if (
        !this.shouldAllowCriticalLivePost({
          symbol,
          timestamp: update.timestamp,
          kind: "level_clear_update",
          eventType: "breakout",
          majorChange: isResistanceCluster,
        })
      ) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_clear_update",
            reason: "critical_burst_governor",
          },
        });
        return;
      }

      const nextResistance = this.findNextWebsiteResistanceAbove(symbol, resistance, snapshotState);
      const pullbackSupport = this.findNextSupportBelow(symbol, resistance, snapshotState);
      const nextResistanceText = formatFastLevelZone(nextResistance, "resistance");
      const missingResistanceText = "higher resistance needs a fresh level check before treating the path as open";
      const pullbackSupportLevel =
        pullbackSupport ? formatSnapshotLevel(pullbackSupport.representativePrice) : null;
      const pullbackIsTinyStep =
        pullbackSupport !== null && isTinySmallCapLevelStep(resistance, pullbackSupport.representativePrice);
      const resistanceLine = formatSnapshotLevel(resistanceBreakLine ?? resistance);
      const resistanceRange = formatFastLevelRange(resistanceLevels);
      const title = isResistanceCluster
        ? `${symbol} resistance cluster crossed`
        : `${symbol} resistance crossed`;
      const bodyBase = isResistanceCluster ? [
        `price pushed through nearby resistance cluster ${resistanceRange}${nextResistanceText ? `; nearby resistance above is ${nextResistanceText}` : ""}`,
        "",
        "Old resistance is being tested as support.",
        "",
        "What it means:",
        `- ${resistanceRange} was resistance. Now buyers need that area to hold as support`,
        nextResistanceText
          ? `- nearby resistance above is ${nextResistanceText}`
          : `- ${missingResistanceText}`,
        "",
        "What to watch:",
        `- holding above ${resistanceLine} keeps the breakout attempt alive`,
        `- falling back into ${resistanceRange} means the cluster is still acting like resistance`,
        pullbackSupportLevel
          ? pullbackIsTinyStep
            ? `- if price cannot hold ${resistanceRange}, treat this as a tight support/retest area rather than a fresh downside story`
            : `- if price cannot hold ${resistanceRange}, the breakout needs to rebuild; broader support is ${pullbackSupportLevel}`
          : `- if price cannot hold ${resistanceLine}, the breakout needs to rebuild`,
        "",
        "Key levels:",
        `- Breakout support: ${resistanceRange}`,
        nextResistanceText
          ? `- Resistance above: ${nextResistanceText}`
          : "- Resistance above: needs fresh level check",
      ].join("\n") : [
        `price pushed above ${resistanceLine}${nextResistanceText ? `; nearby resistance above is ${nextResistanceText}` : ""}`,
        "",
        "Old resistance is being tested as support.",
        "",
        "What it means:",
        `- ${resistanceLine} was resistance. Now buyers need it to hold as support`,
        nextResistanceText
          ? `- nearby resistance above is ${nextResistanceText}`
          : `- ${missingResistanceText}`,
        "",
        "What to watch:",
        `- holding above ${resistanceLine} keeps the breakout attempt alive`,
        `- falling back below ${resistanceLine} means the level is still acting like resistance`,
        pullbackSupportLevel
          ? pullbackIsTinyStep
            ? `- if price cannot hold ${resistanceLine}, treat this as a tight support/retest area rather than a fresh downside story`
            : `- if price cannot hold ${resistanceLine}, the breakout needs to rebuild; broader support is ${pullbackSupportLevel}`
          : `- if price cannot hold ${resistanceLine}, the breakout needs to rebuild`,
        "",
        "Key levels:",
        `- Breakout support: ${resistanceLine}`,
        nextResistanceText
          ? `- Resistance above: ${nextResistanceText}`
          : "- Resistance above: needs fresh level check",
      ].join("\n");
      const marketStructureStoryDecision = this.resolveMarketStructureStoryDecision(
        symbol,
        update.timestamp,
      );
      const body = marketStructureStoryDecision.includeStory
        ? appendMarketStructureSection(
            bodyBase,
            marketStructureStoryDecision.snapshot,
            marketStructureStoryDecision.keys,
          )
        : bodyBase;
      const marketStructureStoryVisible = body !== bodyBase;
      if (this.cancelPendingLevelTouchAlert(symbol)) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_touch",
            reason: "superseded_by_fast_level_clear",
          },
        });
      }
      this.activeSnapshotState.set(symbol, {
        ...snapshotState,
        lastClearedResistance: resistance,
        lastLevelClearTimestamp: update.timestamp,
      });
      const payload: AlertPayload = {
        title,
        body,
        symbol,
        timestamp: update.timestamp,
        metadata: {
          messageKind: "level_clear_update",
          eventType: "breakout",
          signalCategory: "breakout_reclaim_quality",
          signalCategoryLiveEnabled: isSignalCategoryLiveEnabled("breakout_reclaim_quality"),
          targetSide: "resistance",
          targetPrice: resistance,
          crossedLevels: isResistanceCluster ? resistanceLevels : undefined,
          clusterLow: isResistanceCluster ? Math.min(...resistanceLevels) : undefined,
          clusterHigh: isResistanceCluster ? Math.max(...resistanceLevels) : undefined,
          clusteredLevelClear: isResistanceCluster ? true : undefined,
          whyPosted: isResistanceCluster ? "nearby resistance cluster crossed" : "new resistance level crossed",
          postBudgetSymbolType: classifyRuntimePostBudgetSymbolType(update.lastPrice),
          noLevelReason: nextResistance ? undefined : "higher resistance not available in active snapshot or extension cache",
          needsFreshLevelCheck: nextResistance ? undefined : true,
          marketStructureStoryVisible,
          runtimeMarketStructure: marketStructureStoryDecision.snapshot,
        },
      };
      this.annotateMarketStructureStoryPayload(
        payload,
        marketStructureStoryDecision,
        "level_clear",
      );
      const releaseMarketStructureCarrier = this.reserveMarketStructureStoryCarrier(
        symbol,
        payload.metadata?.marketStructureStoryKeys,
      );
      try {
        await this.options.discordAlertRouter.routeAlert(entry.discordThreadId, payload);
        this.markMarketStructureStoryPosted(
          symbol,
          update.timestamp,
          payload,
          marketStructureStoryDecision,
        );
      } finally {
        releaseMarketStructureCarrier();
      }
      this.recordLevelClearUpdate({
        symbol,
        timestamp: update.timestamp,
        eventType: "breakout",
        level: resistance,
        triggerPrice: update.lastPrice,
        majorChange: isResistanceCluster,
      });
      this.recordLiveThreadPost({
        symbol,
        timestamp: update.timestamp,
        kind: "level_clear_update",
        critical: true,
        eventType: "breakout",
        whyPosted: isResistanceCluster ? "nearby resistance cluster crossed" : "new resistance level crossed",
      });
      this.recordDominantLevelStory({
        symbol,
        level: resistance,
        eventType: "breakout",
        timestamp: update.timestamp,
        label: "cleared",
      });
      return;
    }

    const supportCluster = this.findFastLostSupportCluster(
      symbol,
      snapshotState,
      update.lastPrice,
      update.timestamp,
    );
    const supportZone = supportCluster[supportCluster.length - 1] ?? null;
    const supportLevels = supportCluster.map((zone) => zone.representativePrice);
    const isSupportCluster = supportLevels.length > 1;
    const support = supportZone?.representativePrice ?? null;
    const lastClearedSupport = snapshotState.lastClearedSupport ?? null;
    const suppressRepeatedSupport =
      support !== null &&
      lastClearedSupport !== null &&
      Math.abs(support - lastClearedSupport) <= snapshotPriceTolerance(support);
    if (
      support !== null &&
      !suppressRepeatedSupport &&
      !this.shouldSuppressSameOrLowerValueLevelStory({
        symbol,
        level: support,
        eventType: "breakdown",
        timestamp: update.timestamp,
      }) &&
      (
        !this.hasRecentCriticalPost(symbol, update.timestamp, "breakdown") ||
        (
          lastClearedSupport !== null &&
          support < lastClearedSupport - snapshotPriceTolerance(lastClearedSupport)
        )
      )
    ) {
      const levelClearDecision = this.shouldPostLevelClearUpdate({
        symbol,
        timestamp: update.timestamp,
        eventType: "breakdown",
        level: support,
        triggerPrice: update.lastPrice,
        majorChange: isSupportCluster,
      });
      if (!levelClearDecision.shouldPost) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_clear_update",
            reason: levelClearDecision.reason,
          },
        });
        return;
      }
      if (
        !this.shouldAllowCriticalLivePost({
          symbol,
          timestamp: update.timestamp,
          kind: "level_clear_update",
          eventType: "breakdown",
          majorChange: isSupportCluster,
        })
      ) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_clear_update",
            reason: "critical_burst_governor",
          },
        });
        return;
      }

      const nextSupport = this.findNextSupportBelow(symbol, support, snapshotState);
      const nextSupportText = formatFastLevelZone(nextSupport, "support");
      const missingSupportText = "lower support needs a fresh level check before treating the path as open";
      const nextSupportLevel = formatFastLevelOnly(nextSupport);
      const nextSupportIsTinyStep =
        nextSupport !== null && isTinySmallCapLevelStep(support, nextSupport.representativePrice);
      const supportRange = formatFastLevelRange(supportLevels);
      const supportRepairLine = formatSnapshotLevel(Math.max(...supportLevels));
      const title = isSupportCluster
        ? `${symbol} support cluster crossed lower`
        : `${symbol} support crossed lower`;
      const bodyBase = isSupportCluster ? [
        `price slipped through nearby support cluster ${supportRange}${nextSupportText ? `; nearby support below is ${nextSupportText}` : ""}`,
        "",
        "Old support is now overhead.",
        "",
        "What it means:",
        `- ${supportRange} was support. Price is below it now, so buyers need a reclaim to repair the zone`,
        nextSupportText
          ? `- nearby support below is ${nextSupportText}`
          : `- ${missingSupportText}`,
        "",
        "What to watch:",
        `- reclaiming ${supportRepairLine} is needed to repair the zone`,
        nextSupportText
          ? `- nearby support reaction area: ${nextSupportText}; buyers need stabilization there or a reclaim of ${supportRepairLine}`
          : "- buyers need stabilization or a fresh lower-support check before the path is treated as open",
        nextSupportLevel
          ? nextSupportIsTinyStep
            ? `- below ${supportRange}, this is still a tight support area; the cleaner story changes on a broader failure or a reclaim`
            : `- below ${supportRange}, the next broader support area is ${nextSupportLevel}`
          : `- below ${supportRange}, risk stays elevated until a new support forms`,
      ].join("\n") : [
        `price slipped below ${formatSnapshotLevel(support)}${nextSupportText ? `; nearby support below is ${nextSupportText}` : ""}`,
        "",
        "Old support is now overhead.",
        "",
        "What it means:",
        `- ${formatSnapshotLevel(support)} was support. Price is below it now, so buyers need a reclaim to repair the level`,
        nextSupportText
          ? `- nearby support below is ${nextSupportText}`
          : `- ${missingSupportText}`,
        "",
        "What to watch:",
        `- reclaiming ${formatSnapshotLevel(support)} is needed to repair the level`,
        nextSupportText
          ? `- nearby support reaction area: ${nextSupportText}; buyers need stabilization there or a reclaim of ${formatSnapshotLevel(support)}`
          : "- buyers need stabilization or a fresh lower-support check before the path is treated as open",
        nextSupportLevel
          ? nextSupportIsTinyStep
            ? `- below ${formatSnapshotLevel(support)}, this is still a tight support area; the cleaner story changes on a broader failure or a reclaim`
            : `- below ${formatSnapshotLevel(support)}, the next broader support area is ${nextSupportLevel}`
          : `- below ${formatSnapshotLevel(support)}, risk stays elevated until a new support forms`,
      ].join("\n");
      const marketStructureStoryDecision = this.resolveMarketStructureStoryDecision(
        symbol,
        update.timestamp,
      );
      const body = marketStructureStoryDecision.includeStory
        ? appendMarketStructureSection(
            bodyBase,
            marketStructureStoryDecision.snapshot,
            marketStructureStoryDecision.keys,
          )
        : bodyBase;
      const marketStructureStoryVisible = body !== bodyBase;
      if (this.cancelPendingLevelTouchAlert(symbol)) {
        this.emitLifecycle("alert_suppressed", {
          symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: "level_touch",
            reason: "superseded_by_fast_level_clear",
          },
        });
      }
      this.activeSnapshotState.set(symbol, {
        ...snapshotState,
        lastClearedSupport: support,
        lastLevelClearTimestamp: update.timestamp,
      });
      const payload: AlertPayload = {
        title,
        body,
        symbol,
        timestamp: update.timestamp,
        metadata: {
          messageKind: "level_clear_update",
          eventType: "breakdown",
          signalCategory: "breakout_reclaim_quality",
          signalCategoryLiveEnabled: isSignalCategoryLiveEnabled("breakout_reclaim_quality"),
          targetSide: "support",
          targetPrice: support,
          crossedLevels: isSupportCluster ? supportLevels : undefined,
          clusterLow: isSupportCluster ? Math.min(...supportLevels) : undefined,
          clusterHigh: isSupportCluster ? Math.max(...supportLevels) : undefined,
          clusteredLevelClear: isSupportCluster ? true : undefined,
          whyPosted: isSupportCluster ? "nearby support cluster crossed lower" : "new support level crossed lower",
          postBudgetSymbolType: classifyRuntimePostBudgetSymbolType(update.lastPrice),
          noLevelReason: nextSupport ? undefined : "lower support not available in active snapshot or extension cache",
          needsFreshLevelCheck: nextSupport ? undefined : true,
          marketStructureStoryVisible,
          runtimeMarketStructure: marketStructureStoryDecision.snapshot,
        },
      };
      this.annotateMarketStructureStoryPayload(
        payload,
        marketStructureStoryDecision,
        "level_clear",
      );
      const releaseMarketStructureCarrier = this.reserveMarketStructureStoryCarrier(
        symbol,
        payload.metadata?.marketStructureStoryKeys,
      );
      try {
        await this.options.discordAlertRouter.routeAlert(entry.discordThreadId, payload);
        this.markMarketStructureStoryPosted(
          symbol,
          update.timestamp,
          payload,
          marketStructureStoryDecision,
        );
      } finally {
        releaseMarketStructureCarrier();
      }
      this.recordLevelClearUpdate({
        symbol,
        timestamp: update.timestamp,
        eventType: "breakdown",
        level: support,
        triggerPrice: update.lastPrice,
        majorChange: isSupportCluster,
      });
      this.recordLiveThreadPost({
        symbol,
        timestamp: update.timestamp,
        kind: "level_clear_update",
        critical: true,
        eventType: "breakdown",
        whyPosted: isSupportCluster ? "nearby support cluster crossed lower" : "new support level crossed lower",
      });
      this.recordDominantLevelStory({
        symbol,
        level: support,
        eventType: "breakdown",
        timestamp: update.timestamp,
        label: "cleared",
      });
    }
  }

  private scheduleFastLevelClear(update: LivePriceUpdate): void {
    if (this.fastLevelClearCoalesceMs <= 0) {
      void this.maybePostFastLevelClear(update).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntimeManager] Failed to post fast level clear: ${message}`);
      });
      return;
    }

    const symbol = normalizeSymbol(update.symbol);
    const existing = this.pendingFastLevelClearAlerts.get(symbol);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      this.pendingFastLevelClearAlerts.delete(symbol);
      void this.maybePostFastLevelClear(update).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[ManualWatchlistRuntimeManager] Failed to post fast level clear: ${message}`);
      });
    }, this.fastLevelClearCoalesceMs);

    this.pendingFastLevelClearAlerts.set(symbol, { timer, update });
  }

  private async maybeRefreshLevelSnapshot(update: LivePriceUpdate): Promise<void> {
    const symbol = normalizeSymbol(update.symbol);
    if (this.extensionRefreshInFlight.has(symbol)) {
      return;
    }

    const entry = this.watchlistStore.getEntry(symbol);
    const snapshotState = this.activeSnapshotState.get(symbol);

    if (
      !entry?.active ||
      !entry.discordThreadId ||
      !snapshotState ||
      (snapshotState.highestResistance === null && snapshotState.lowestSupport === null)
    ) {
      return;
    }

    const triggeredResistance = this.shouldTriggerResistanceRefresh(update, snapshotState);
    const triggeredSupport = this.shouldTriggerSupportRefresh(update, snapshotState);

    if (!triggeredResistance && !triggeredSupport) {
      return;
    }

    const side: LevelExtensionSide = triggeredResistance ? "resistance" : "support";
    const boundary =
      side === "resistance"
        ? this.resistanceMapRefreshBoundary(snapshotState)
        : this.supportMapRefreshBoundary(snapshotState);

    this.extensionRefreshInFlight.add(symbol);
    try {
      this.watchlistStore.patchEntry(symbol, {
        lifecycle: "extension_pending",
        operationStatus: `checking next ${side} levels`,
      });

      const consumingOuterResistanceMap =
        side === "resistance" &&
        boundary !== null &&
        update.lastPrice > boundary * (1 + FAST_LEVEL_CLEAR_CONFIRM_PCT);
      const consumingOuterSupportMap =
        side === "support" &&
        boundary !== null &&
        update.lastPrice < boundary * (1 - FAST_LEVEL_CLEAR_CONFIRM_PCT);
      const shouldRefreshCandlesBeforeExtension =
        consumingOuterResistanceMap || consumingOuterSupportMap;

      if (shouldRefreshCandlesBeforeExtension) {
        this.watchlistStore.patchEntry(symbol, {
          lifecycle: "extension_pending",
          operationStatus: consumingOuterResistanceMap
            ? "refreshing candles for higher resistance"
            : "refreshing candles for lower support",
        });
        await this.seedLevelsForSymbol(symbol, {
          force: true,
          graceOnTimeout: true,
        });
      }

      let extensionResult = await this.postLevelExtension(
        symbol,
        entry.discordThreadId,
        side,
        update.timestamp,
      );

      if (extensionResult === "unavailable" && !this.options.levelStore.getLevels(symbol)) {
        this.watchlistStore.patchEntry(symbol, {
          lifecycle: "extension_pending",
          operationStatus: `refreshing ${side} levels`,
        });
        await this.seedLevelsForSymbol(symbol, {
          graceOnTimeout: true,
        });
        extensionResult = await this.postLevelExtension(
          symbol,
          entry.discordThreadId,
          side,
          update.timestamp,
        );
      }

      const refreshedState = this.activeSnapshotState.get(symbol);
      this.activeSnapshotState.set(symbol, {
        lastSnapshot: refreshedState?.lastSnapshot ?? snapshotState.lastSnapshot,
        highestResistance: refreshedState?.highestResistance ?? snapshotState.highestResistance,
        lowestSupport: refreshedState?.lowestSupport ?? snapshotState.lowestSupport,
        referencePrice: refreshedState?.referencePrice ?? snapshotState.referencePrice,
        displayedSupportZones: refreshedState?.displayedSupportZones ?? snapshotState.displayedSupportZones,
        displayedResistanceZones: refreshedState?.displayedResistanceZones ?? snapshotState.displayedResistanceZones,
        lastRefreshTriggerResistance:
          side === "resistance" ? boundary : refreshedState?.lastRefreshTriggerResistance ?? snapshotState.lastRefreshTriggerResistance,
        lastRefreshTriggerSupport:
          side === "support" ? boundary : refreshedState?.lastRefreshTriggerSupport ?? snapshotState.lastRefreshTriggerSupport,
        lastRefreshTimestamp: update.timestamp,
        lastExtensionPostKey: refreshedState?.lastExtensionPostKey ?? snapshotState.lastExtensionPostKey,
        lastExtensionPostTimestamp:
          refreshedState?.lastExtensionPostTimestamp ?? snapshotState.lastExtensionPostTimestamp,
        extensionPostInFlightKey:
          refreshedState?.extensionPostInFlightKey ?? snapshotState.extensionPostInFlightKey,
        lastClearedResistance: refreshedState?.lastClearedResistance ?? snapshotState.lastClearedResistance ?? null,
        lastClearedSupport: refreshedState?.lastClearedSupport ?? snapshotState.lastClearedSupport ?? null,
        lastLevelClearTimestamp:
          refreshedState?.lastLevelClearTimestamp ?? snapshotState.lastLevelClearTimestamp ?? null,
      });

      if (extensionResult !== "posted") {
        this.watchlistStore.patchEntry(symbol, {
          lifecycle: "active",
          operationStatus: "monitoring live price",
        });
      }
    } finally {
      this.extensionRefreshInFlight.delete(symbol);
    }
  }

  private recordLevelSeedStarted(symbol: string): number {
    const startedAt = Date.now();
    this.levelSeedStats.attempts += 1;
    this.levelSeedStats.inFlight += 1;
    this.levelSeedStats.lastSymbol = symbol;
    this.levelSeedStats.lastStartedAt = startedAt;
    this.levelSeedStats.lastError = null;
    return startedAt;
  }

  private recordLevelSeedCompleted(symbol: string, startedAt: number): void {
    const completedAt = Date.now();
    const durationMs = Math.max(0, completedAt - startedAt);
    this.levelSeedStats.successes += 1;
    this.levelSeedStats.inFlight = Math.max(0, this.levelSeedStats.inFlight - 1);
    this.levelSeedStats.totalDurationMs += durationMs;
    this.levelSeedStats.lastDurationMs = durationMs;
    this.levelSeedStats.lastSymbol = symbol;
    this.levelSeedStats.lastCompletedAt = completedAt;
    this.levelSeedStats.lastError = null;
  }

  private recordLevelSeedFailed(symbol: string, startedAt: number, error: unknown): void {
    const completedAt = Date.now();
    const durationMs = Math.max(0, completedAt - startedAt);
    this.levelSeedStats.failures += 1;
    this.levelSeedStats.inFlight = Math.max(0, this.levelSeedStats.inFlight - 1);
    this.levelSeedStats.totalDurationMs += durationMs;
    this.levelSeedStats.lastDurationMs = durationMs;
    this.levelSeedStats.lastSymbol = symbol;
    this.levelSeedStats.lastCompletedAt = completedAt;
    this.levelSeedStats.lastError = error instanceof Error ? error.message : String(error);
  }

  private recordLevelSeedTimeout(symbol: string, error: unknown): void {
    if (!(error instanceof LevelSeedTimeoutError)) {
      return;
    }

    this.levelSeedStats.timeouts += 1;
    this.levelSeedStats.lastSymbol = symbol;
    this.levelSeedStats.lastError = error.message;
  }

  private getLevelSeedStats(): ManualWatchlistLevelSeedStats {
    const completed = this.levelSeedStats.successes + this.levelSeedStats.failures;
    return {
      attempts: this.levelSeedStats.attempts,
      successes: this.levelSeedStats.successes,
      failures: this.levelSeedStats.failures,
      timeouts: this.levelSeedStats.timeouts,
      inFlight: this.levelSeedStats.inFlight,
      averageDurationMs:
        completed > 0 ? Math.round(this.levelSeedStats.totalDurationMs / completed) : null,
      lastDurationMs: this.levelSeedStats.lastDurationMs,
      lastSymbol: this.levelSeedStats.lastSymbol,
      lastStartedAt: this.levelSeedStats.lastStartedAt,
      lastCompletedAt: this.levelSeedStats.lastCompletedAt,
      lastError: this.levelSeedStats.lastError,
    };
  }

  private resolveLevelSeedReferencePrice(symbol: string): number | undefined {
    const entry = this.watchlistStore.getEntry(symbol);
    if (
      typeof entry?.lastPrice !== "number" ||
      !Number.isFinite(entry.lastPrice) ||
      entry.lastPrice <= 0 ||
      typeof entry.lastPriceUpdateAt !== "number" ||
      !Number.isFinite(entry.lastPriceUpdateAt)
    ) {
      return undefined;
    }

    // Seed against the latest known trade even when the quote belongs to the
    // most recently completed extended-hours session. Falling back to a newer
    // wall-clock calculation can otherwise replace Friday postmarket with the
    // older Friday regular close during a weekend activation.
    return entry.lastPrice;
  }

  private refreshPotentialMoveReadForSymbol(
    symbol: string,
    output: LevelEngineOutput,
    seriesMap: Record<CandleTimeframe, CandleProviderResponse>,
  ): PotentialMoveRead | null {
    const normalizedSymbol = normalizeSymbol(symbol);
    const catalystCardFreshness = this.recentWebsiteArticleFreshnessBySymbol.get(normalizedSymbol);
    const catalystContext = this.pressReleaseCatalystContextBySymbol.get(normalizedSymbol);
    const currentPrice =
      output.metadata.referencePrice ??
      seriesMap["5m"].candles.at(-1)?.close ??
      seriesMap["4h"].candles.at(-1)?.close ??
      seriesMap.daily.candles.at(-1)?.close ??
      0;
    const potentialMoveRead = buildWatchlistChartThesisRead({
      symbol: normalizedSymbol,
      currentPrice,
      seriesMap,
      ...(catalystCardFreshness || catalystContext
        ? {
            activeRunnerContext: {
              activeRunner: this.isEntryActive(normalizedSymbol),
              catalystCardFreshness,
              catalystContext,
            },
          }
        : {}),
    });

    if (potentialMoveRead) {
      this.potentialMoveReadBySymbol.set(normalizedSymbol, potentialMoveRead);
    } else {
      this.potentialMoveReadBySymbol.delete(normalizedSymbol);
    }
    this.refreshTradeSetupThesisReadForSymbol({
      symbol: normalizedSymbol,
      currentPrice,
      baseSeriesMap: seriesMap,
      fiveMinuteCandles: seriesMap["5m"].candles,
      evaluatedAt: Date.now(),
    });
    return potentialMoveRead;
  }

  private refreshTradeSetupThesisReadForSymbol(params: {
    symbol: string;
    currentPrice: number;
    baseSeriesMap?: Record<CandleTimeframe, CandleProviderResponse>;
    fiveMinuteCandles: Candle[];
    evaluatedAt: number;
  }): PotentialMoveRead | null {
    const normalizedSymbol = normalizeSymbol(params.symbol);
    const baseSeriesMap = params.baseSeriesMap ??
      this.chartThesisSeriesMapBySymbol.get(normalizedSymbol);
    if (!baseSeriesMap) {
      this.tradeSetupThesisReadBySymbol.delete(normalizedSymbol);
      return null;
    }
    const seriesMap = buildLiveTradeSetupSeriesMap({
      baseSeriesMap,
      fiveMinuteCandles: params.fiveMinuteCandles,
      evaluatedAt: params.evaluatedAt,
    });
    const catalystCardFreshness = this.recentWebsiteArticleFreshnessBySymbol.get(normalizedSymbol);
    const catalystContext = this.pressReleaseCatalystContextBySymbol.get(normalizedSymbol);
    const completedPrice = seriesMap["5m"].candles.at(-1)?.close ?? params.currentPrice;
    const tradeSetupThesisRead = buildTradeSetupChartThesisRead({
      symbol: normalizedSymbol,
      currentPrice: completedPrice,
      seriesMap,
      activeRunnerContext: {
        activeRunner: this.isEntryActive(normalizedSymbol),
        ...(catalystCardFreshness ? { catalystCardFreshness } : {}),
        ...(catalystContext ? { catalystContext } : {}),
      },
    });
    if (tradeSetupThesisRead) {
      this.tradeSetupThesisReadBySymbol.set(normalizedSymbol, tradeSetupThesisRead);
    } else {
      this.tradeSetupThesisReadBySymbol.delete(normalizedSymbol);
    }
    return tradeSetupThesisRead;
  }

  private refreshPotentialMoveReadFromStoredChartContext(symbol: string): PotentialMoveRead | null {
    const normalizedSymbol = normalizeSymbol(symbol);
    const output = this.chartThesisLevelOutputBySymbol.get(normalizedSymbol);
    const seriesMap = this.chartThesisSeriesMapBySymbol.get(normalizedSymbol);
    if (!output || !seriesMap) {
      return null;
    }
    return this.refreshPotentialMoveReadForSymbol(normalizedSymbol, output, seriesMap);
  }

  private storeTechnicalContextForSymbol(
    symbol: string,
    output: LevelEngineOutput,
    seriesMap: Record<CandleTimeframe, CandleProviderResponse>,
  ): void {
    const fiveMinute = seriesMap["5m"];
    const normalizedSymbol = normalizeSymbol(symbol);
    this.chartThesisLevelOutputBySymbol.set(normalizedSymbol, output);
    this.chartThesisSeriesMapBySymbol.set(normalizedSymbol, seriesMap);
    this.refreshPotentialMoveReadForSymbol(normalizedSymbol, output, seriesMap);
    this.technicalContextProviderBySymbol.set(normalizedSymbol, fiveMinute.provider);
    this.technicalContextDataQualityFlagsBySymbol.set(
      normalizedSymbol,
      output.metadata.dataQualityFlags,
    );
    const candles = this.technicalContextCandleStore.setHistoricalCandles(
      normalizedSymbol,
      fiveMinute.candles,
    );
    const context = this.rebuildTechnicalContextForSymbol({
      symbol: normalizedSymbol,
      candles,
      currentPrice: output.metadata.referencePrice ?? null,
      provider: fiveMinute.provider,
      dataQualityFlags: output.metadata.dataQualityFlags,
    });
    this.scheduleTechnicalContextBootstrapRetryIfNeeded(normalizedSymbol, context);
  }

  private rebuildTechnicalContextForSymbol(params: {
    symbol: string;
    candles: CandleProviderResponse["candles"];
    currentPrice: number | null | undefined;
    provider: string | null | undefined;
    dataQualityFlags: string[];
  }): TechnicalContext {
    const context = buildTechnicalContextFromCandles({
      candles: params.candles,
      currentPrice: params.currentPrice ?? null,
      provider: params.provider ?? null,
      dataQualityFlags: technicalContextDataQualityFlags(
        params.dataQualityFlags,
        params.candles.length,
      ),
    });
    this.technicalContextBySymbol.set(params.symbol, context);
    return context;
  }

  private currentTechnicalContextPrice(
    symbol: string,
    fallback?: number | null,
  ): number | null {
    const entry = this.watchlistStore.getEntry(symbol);
    const livePrice =
      typeof entry?.lastPrice === "number" &&
      Number.isFinite(entry.lastPrice) &&
      entry.lastPrice > 0
        ? entry.lastPrice
        : null;
    if (livePrice !== null) {
      // The quote resolver already chooses the newest available session by its
      // market timestamp. Keep that price authoritative across closed periods;
      // Evaluation time is not evidence of a newer trade.
      return livePrice;
    }

    if (typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0) {
      return fallback;
    }

    return livePrice;
  }

  private clearTechnicalContextBootstrapRetry(symbolInput: string): void {
    const symbol = normalizeSymbol(symbolInput);
    const timer = this.technicalContextBootstrapRetryTimers.get(symbol);
    if (timer) {
      clearTimeout(timer);
    }
    this.technicalContextBootstrapRetryTimers.delete(symbol);
    this.technicalContextBootstrapRetryAttempts.delete(symbol);
    this.technicalContextBootstrapRefreshInFlight.delete(symbol);
  }

  private scheduleTechnicalContextBootstrapRetryIfNeeded(
    symbolInput: string,
    context: TechnicalContext,
  ): void {
    const symbol = normalizeSymbol(symbolInput);
    if (isTechnicalContextDisplayReady(context)) {
      this.clearTechnicalContextBootstrapRetry(symbol);
      return;
    }

    if (
      this.technicalContextBootstrapRetryTimers.has(symbol) ||
      this.technicalContextBootstrapRefreshInFlight.has(symbol)
    ) {
      return;
    }

    const attempt = this.technicalContextBootstrapRetryAttempts.get(symbol) ?? 0;
    const delayMs = TECHNICAL_CONTEXT_BOOTSTRAP_RETRY_DELAYS_MS[attempt];
    if (delayMs === undefined) {
      return;
    }

    const timer = setTimeout(() => {
      this.technicalContextBootstrapRetryTimers.delete(symbol);
      void this.refreshTechnicalContextHistoricalCandles(symbol).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          `[ManualWatchlistRuntimeManager] Failed to refresh 5m technical context candles for ${symbol}: ${message}`,
        );
      });
    }, delayMs);
    timer.unref?.();
    this.technicalContextBootstrapRetryTimers.set(symbol, timer);
  }

  private async refreshTechnicalContextHistoricalCandles(symbolInput: string): Promise<void> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active) {
      this.clearTechnicalContextBootstrapRetry(symbol);
      return;
    }

    this.technicalContextBootstrapRefreshInFlight.add(symbol);
    try {
      const response = await this.options.candleFetchService.fetchCandles({
        symbol,
        timeframe: "5m",
        lookbackBars: this.historicalLookbackBars["5m"],
      });
      this.technicalContextProviderBySymbol.set(symbol, response.provider);
      const dataQualityFlags = response.validationIssues.map((issue) => `5m:${issue.code}`);
      this.technicalContextDataQualityFlagsBySymbol.set(symbol, dataQualityFlags);
      const candles = this.technicalContextCandleStore.setHistoricalCandles(symbol, response.candles);
      const context = this.rebuildTechnicalContextForSymbol({
        symbol,
        candles,
        currentPrice: this.currentTechnicalContextPrice(symbol),
        provider: response.provider,
        dataQualityFlags,
      });
      if (isTechnicalContextDisplayReady(context)) {
        this.clearTechnicalContextBootstrapRetry(symbol);
        return;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] 5m technical context retry failed for ${symbol}: ${message}`,
      );
    } finally {
      this.technicalContextBootstrapRefreshInFlight.delete(symbol);
    }

    const attempt = (this.technicalContextBootstrapRetryAttempts.get(symbol) ?? 0) + 1;
    this.technicalContextBootstrapRetryAttempts.set(symbol, attempt);
    const context = this.technicalContextBySymbol.get(symbol);
    if (context) {
      this.scheduleTechnicalContextBootstrapRetryIfNeeded(symbol, context);
    }
  }

  private pullbackReadEnabled(): boolean {
    return false; // Legacy-only Yahoo polling is retired; Indicators use their own loader.
  }

  private pullbackReadPollIntervalMs(): number {
    if (this.options.indicatorCandleLoader) return 120_000;
    const configured = this.options.pullbackReadPollIntervalMs;
    return typeof configured === "number" && Number.isFinite(configured) && configured > 0
      ? configured
      : PULLBACK_READ_INTRADAY_POLL_INTERVAL_MS;
  }

  private startPullbackReadIntradayPolling(): void {
    if (
      (!this.options.indicatorCandleLoader && (!this.pullbackReadEnabled() || !this.options.recentIntradayCandleFetchService)) ||
      this.pullbackReadIntradayPollTimer
    ) {
      return;
    }

    void this.pollPullbackReadIntradayCandles();
    this.pullbackReadIntradayPollTimer = setInterval(() => {
      void this.pollPullbackReadIntradayCandles();
    }, this.pullbackReadPollIntervalMs());
    this.pullbackReadIntradayPollTimer.unref?.();
  }

  private stopPullbackReadIntradayPolling(): void {
    if (this.pullbackReadIntradayPollTimer) {
      clearInterval(this.pullbackReadIntradayPollTimer);
      this.pullbackReadIntradayPollTimer = null;
    }
    this.pullbackReadIntradayPollInFlight = false;
  }

  private startHaltConfirmationPolling(): void {
    if (this.haltConfirmationTimer) return;
    void this.pollHaltConfirmation();
    this.haltConfirmationTimer = setInterval(() => {
      void this.pollHaltConfirmation();
    }, HALT_CONFIRMATION_POLL_INTERVAL_MS);
    this.haltConfirmationTimer.unref?.();
  }

  private stopHaltConfirmationPolling(): void {
    if (this.haltConfirmationTimer) {
      clearInterval(this.haltConfirmationTimer);
      this.haltConfirmationTimer = null;
    }
    this.haltConfirmationInFlight = false;
  }

  private async pollHaltConfirmation(): Promise<void> {
    if (this.haltConfirmationInFlight) return;
    const now = this.options.now?.() ?? Date.now();
    if (!isUsEquityHaltDetectionWindow(now)) return;
    const candidates = this.watchlistStore.getActiveEntries().filter((entry) => {
      const age = entry.lastPriceUpdateAt === undefined ? Infinity : Math.max(0, now - entry.lastPriceUpdateAt);
      return age >= HALT_SUSPECT_AFTER_MS || this.tickerHaltStateBySymbol.has(normalizeSymbol(entry.symbol));
    });
    if (candidates.length === 0) return;

    this.haltConfirmationInFlight = true;
    try {
      const result = await this.tradingHaltLookup({
        symbols: candidates.map((entry) => normalizeSymbol(entry.symbol)),
        now,
      });
      for (const entry of candidates) {
        const symbol = normalizeSymbol(entry.symbol);
        const record = result.bySymbol[symbol];
        const age = entry.lastPriceUpdateAt === undefined ? Infinity : Math.max(0, now - entry.lastPriceUpdateAt);
        const next: WatchlistTickerHaltState = record?.state === "halted"
          ? {
              status: "halted",
              reason: `Nasdaq Trader confirms an active trading halt${record.reasonCode ? ` (${record.reasonCode})` : ""}. Last EODHD trade may not be the final sale before the halt.`,
              updatedAt: now,
            }
          : {
              status: "stale",
              reason: result.available
                ? "No recent EODHD trade; market data is stale."
                : `No recent EODHD trade; market data freshness could not be verified${result.error ? ` (${result.error})` : ""}.`,
              updatedAt: now,
            };
        const previous = this.tickerHaltStateBySymbol.get(symbol);
        if (!previous || previous.status !== next.status || previous.reason !== next.reason) {
          this.tickerHaltStateBySymbol.set(symbol, next);
          if (entry.lastPrice && entry.lastPriceUpdateAt) {
            this.publishLiveTickerData({
              symbol,
              lastPrice: entry.lastPrice,
              timestamp: entry.lastPriceUpdateAt,
            }, { force: true });
          }
        }
      }
    } catch (error) {
      console.warn(`[ManualWatchlistRuntimeManager] Halt confirmation failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.haltConfirmationInFlight = false;
    }
  }

  private async pollPullbackReadIntradayCandles(): Promise<void> {
    if (
      this.pullbackReadIntradayPollInFlight ||
      (!this.options.indicatorCandleLoader && (!this.pullbackReadEnabled() || !this.options.recentIntradayCandleFetchService))
    ) {
      return;
    }

    this.pullbackReadIntradayPollInFlight = true;
    try {
      for (const entry of this.watchlistStore.getActiveEntries()) {
        await this.refreshPullbackReadIntradayCandles(entry.symbol);
        if (this.options.indicatorCandleLoader) await delay(500);
      }
    } finally {
      this.pullbackReadIntradayPollInFlight = false;
    }
  }

  private async refreshPullbackReadIntradayCandles(symbolInput: string): Promise<void> {
    const service = this.options.recentIntradayCandleFetchService;
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if ((!service && !this.options.indicatorCandleLoader) || !entry?.active || entry.indicatorCardVisible === false) {
      return;
    }

    const endTimeMs = Date.now();
    try {
      const publicationTime = this.options.indicatorCandleLoader
        ? watchlistIndicatorPublicationTime(entry.activatedAt, entry.publicationReview?.required === true,
          entry.publicationReview?.required ? this.getTradersLinkAiReadReview(symbol) : null)
        : null;
      if (this.options.indicatorCandleLoader && publicationTime === null) return;
      const identity = watchlistIndicatorPublicationIdentity(entry.indicatorPublicationIdentity);
      if (this.options.indicatorCandleLoader && !identity) return;
      const shared = publicationTime !== null && identity
        ? await this.options.indicatorCandleLoader?.({ symbol, indicatorPublicationIdentity: identity, asOfTimeMs: endTimeMs })
        : undefined;
      if (shared?.handled && !shared.candles.length) return;
      // Compatibility fallback only when the new Platform bridge itself is unavailable.
      if (!shared?.handled && (!service || !this.pullbackReadEnabled())) return;
      const fiveMinute = shared?.handled ? null : await service!.fetchCandles({
        symbol,
        timeframe: "5m",
        lookbackBars: PULLBACK_READ_5M_LOOKBACK_BARS,
        endTimeMs,
        preferredProvider: "yahoo",
      });
      const normalizedFiveMinuteCandles = normalizePullbackCandles(shared?.handled ? shared.candles : fiveMinute!.candles);
      const oneMinute = !shared?.handled && !hasUsableRecentPullbackCandles(normalizedFiveMinuteCandles, endTimeMs)
        ? await service!.fetchCandles({
            symbol,
            timeframe: "1m",
            lookbackBars: PULLBACK_READ_1M_LOOKBACK_BARS,
            endTimeMs,
            preferredProvider: "yahoo",
          })
        : null;
      const aggregatedOneMinuteCandles =
        oneMinute && hasUsableRecentPullbackCandles(oneMinute.candles, endTimeMs)
          ? aggregateCandlesToFiveMinute(oneMinute.candles)
          : [];
      const fiveMinuteCandles = hasUsableRecentPullbackCandles(normalizedFiveMinuteCandles, endTimeMs)
        ? normalizedFiveMinuteCandles
        : aggregatedOneMinuteCandles;
      if (fiveMinuteCandles.length === 0) {
        return;
      }

      if (!hasUsableRecentPullbackCandles(fiveMinuteCandles, endTimeMs)) {
        return;
      }

      const currentEntry = this.watchlistStore.getEntry(symbol);
      if (!currentEntry?.active || currentEntry.activatedAt !== entry.activatedAt) return;

      const provider = shared?.handled ? shared.provider ?? "yahoo" : "yahoo";
      this.technicalContextProviderBySymbol.set(symbol, provider);
      const dataQualityFlags = [
        ...(fiveMinute?.validationIssues.map((issue) => `5m:${issue.code}`) ?? []),
        ...(oneMinute?.validationIssues.map((issue) => `1m:${issue.code}`) ?? []),
        ...(oneMinute ? ["5m:derived_from_1m_yahoo"] : []),
      ];
      this.technicalContextDataQualityFlagsBySymbol.set(symbol, dataQualityFlags);
      const candles = this.technicalContextCandleStore.setHistoricalCandles(symbol, fiveMinuteCandles);
      const latestCandle = candles.at(-1);
      const currentPrice = this.currentTechnicalContextPrice(symbol, latestCandle?.close ?? null);
      const context = this.rebuildTechnicalContextForSymbol({
        symbol,
        candles,
        currentPrice,
        provider,
        dataQualityFlags,
      });
      const volumeRead = entry.tags.includes("auto-reversal-watch") ? this.resolveLiveVolumeRead(
        symbol,
        buildPullbackVolumeRead(fiveMinuteCandles, { nowMs: endTimeMs }),
        endTimeMs,
      ) : null;
      if (currentPrice !== null) {
        const timestamp = endTimeMs;
        this.publishWebsiteTechnicalContext({
          symbol,
          timestamp,
          lastPrice: currentPrice,
          volume: latestCandle?.volume,
        });
        this.publishWebsitePullbackTraderRead({
          symbol,
          timestamp,
          currentPrice,
          technicalContext: context,
          volumeRead,
        });
        this.publishWebsiteSnapshotRefresh(symbol, timestamp);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Yahoo pullback intraday candle refresh failed for ${symbol}: ${message}`,
      );
    }
  }

  private ingestLiveTechnicalContextPrice(update: LivePriceUpdate): void {
    const symbol = normalizeSymbol(update.symbol);
    const hadStoredCandles = this.technicalContextCandleStore.getCandles(symbol).length > 0;
    const existingContext = this.technicalContextBySymbol.get(symbol);
    if (!hadStoredCandles && existingContext && existingContext.candleCount > 0) {
      return;
    }

    const candles = this.technicalContextCandleStore.updateFromLivePrice({
      ...update,
      symbol,
    });
    const provider = this.technicalContextProviderBySymbol.get(symbol) ?? "live_stream";
    const dataQualityFlags = this.technicalContextDataQualityFlagsBySymbol.get(symbol) ?? [];
    const context = this.rebuildTechnicalContextForSymbol({
      symbol,
      candles,
      currentPrice: update.lastPrice,
      provider,
      dataQualityFlags,
    });
    this.scheduleTechnicalContextBootstrapRetryIfNeeded(symbol, context);
  }

  private buildLevelSeedHistoricalRequests(
    symbol: string,
    candleFetchService: Pick<CandleFetchService, "getProviderName">,
  ): Record<CandleTimeframe, HistoricalFetchRequest> {
    const providerName = candleFetchService.getProviderName();
    const now = Date.now();

    const buildRequest = (timeframe: CandleTimeframe): HistoricalFetchRequest => {
      const endTimeMs = providerName === "eodhd"
        ? resolveEodhdConfirmedLevelRequestEndTimeMs(timeframe, now)
        : undefined;

      return {
        symbol,
        timeframe,
        lookbackBars: this.historicalLookbackBars[timeframe],
        ...(endTimeMs === undefined ? {} : { endTimeMs }),
      };
    };

    return {
      daily: buildRequest("daily"),
      "4h": buildRequest("4h"),
      "5m": buildRequest("5m"),
    };
  }

  private async refreshYahooCurrentSessionSupportFallback(symbolInput: string): Promise<void> {
    const symbol = normalizeSymbol(symbolInput);
    const service = this.options.levelIntradayFallbackCandleFetchService;
    if (!service) {
      this.yahooCurrentSessionSupportFallbackBySymbol.delete(symbol);
      return;
    }

    const observedAt = Date.now();
    try {
      const [intradayResult, dailyResult] = await Promise.all([
        service.fetchCandles({
          symbol,
          timeframe: "5m",
          lookbackBars: YAHOO_SESSION_SUPPORT_5M_LOOKBACK_BARS,
          endTimeMs: observedAt,
        }),
        this.options.candleFetchService.fetchCandles({
          symbol,
          timeframe: "daily",
          lookbackBars: YAHOO_SESSION_SUPPORT_DAILY_LOOKBACK_BARS,
          endTimeMs: observedAt,
        }),
      ]);
      const intradayCandles = normalizePullbackCandles(intradayResult.candles);
      const dailyCandles = normalizePullbackCandles(dailyResult.candles);
      const currentSessionLevels = buildSpecialLevelCandidates(symbol, intradayCandles, []).summary;
      const currentSessionLow = currentSessionLevels.currentSessionLow;
      const currentSessionHigh = currentSessionLevels.currentSessionHigh;
      if (
        typeof currentSessionLow !== "number" ||
        !Number.isFinite(currentSessionLow) ||
        currentSessionLow <= 0 ||
        typeof currentSessionHigh !== "number" ||
        !Number.isFinite(currentSessionHigh) ||
        currentSessionHigh <= 0
      ) {
        console.warn(
          `[ManualWatchlistRuntimeManager] ${service.getProviderName()} returned no accepted current-session range for ${symbol}; preserving the last accepted range.`,
        );
        return;
      }

      this.yahooCurrentSessionSupportFallbackBySymbol.set(symbol, {
        low: currentSessionLow,
        high: currentSessionHigh,
        dailyCandles,
        observedAt,
        sameDayProvider: intradayResult.provider,
        dailyProvider: dailyResult.provider,
      });
    } catch (error) {
      console.warn(
        `[ManualWatchlistRuntimeManager] ${service.getProviderName()} current-session support fallback failed for ${symbol}; preserving the last accepted range: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private beginSeedLevelsForSymbol(symbol: string): Promise<void> {
    const startedAt = this.recordLevelSeedStarted(symbol);
    return (async (): Promise<void> => {
      try {
        if (this.options.seedSymbolLevels) {
          await this.options.seedSymbolLevels(symbol);
          this.markSeededLevelsReady(symbol);
          this.emitLifecycle("levels_seeded", {
            symbol,
          });
          this.recordLevelSeedCompleted(symbol, startedAt);
          return;
        }

        const referencePriceOverride = this.resolveLevelSeedReferencePrice(symbol);
        const { output, seriesMap } = await this.generateLevelsWithWatchlistConfiguration({
          symbol,
          referencePriceOverride,
        });
        await this.refreshYahooCurrentSessionSupportFallback(symbol);

        this.options.levelStore.setLevels(output);
        this.storeTechnicalContextForSymbol(symbol, output, seriesMap);
        this.options.monitor.seedMarketStructure(symbol, seriesMap);
        this.markSeededLevelsReady(symbol);
        this.emitLifecycle("levels_seeded", {
          symbol,
          details: {
            generatedAt: output.generatedAt,
          },
        });
        this.recordLevelSeedCompleted(symbol, startedAt);
      } catch (error) {
        this.recordLevelSeedFailed(symbol, startedAt, error);
        throw error;
      }
    })();
  }

  /**
   * The one pure LevelEngine call used by Watchlist seeding and the isolated
   * Stock Levels runtime boundary. Callers receive the untouched engine result;
   * only Watchlist seeding continues into its store/monitor lifecycle.
   */
  async generateLevelsWithWatchlistConfiguration(input: {
    symbol: string;
    referencePriceOverride: number | undefined;
    calculationProfile?: "watchlist" | "dashboard_eodhd_daily_4h" | "scanner-regular-4h-v1";
    acceptedEvidence?: boolean;
    historicalFetchService?: Pick<CandleFetchService, "fetchCandles" | "getProviderName">;
  }) {
    const scannerEvidence = input.calculationProfile === "scanner-regular-4h-v1";
    const dashboardHistoricalOnly = scannerEvidence || input.calculationProfile === "dashboard_eodhd_daily_4h";
    if (scannerEvidence && (input.historicalFetchService ?? this.options.candleFetchService).getProviderName() !== "alpaca") {
      throw new Error("Scanner evidence requires the selected Alpaca source.");
    }
    const historicalRequests = this.buildLevelSeedHistoricalRequests(
      input.symbol,
      input.historicalFetchService ?? this.options.candleFetchService,
    );
    if (scannerEvidence || dashboardHistoricalOnly && input.acceptedEvidence === true) {
      historicalRequests.daily = { ...historicalRequests.daily, acceptedEvidence: true };
      historicalRequests["4h"] = { ...historicalRequests["4h"], acceptedEvidence: true,
        ...(scannerEvidence ? { sessionMode: "regular" as const } : {}) };
    }
    return this.levelEngine.generateLevelsWithCandleSeries({
      symbol: input.symbol,
      historicalRequests,
      referencePriceOverride: input.referencePriceOverride,
      ...(input.historicalFetchService ? { historicalFetchService: input.historicalFetchService } : {}),
      ...(dashboardHistoricalOnly ? { includeFiveMinute: false } : {}),
    });
  }

  private async seedLevelsForSymbol(
    symbol: string,
    options: { force?: boolean; graceOnTimeout?: boolean } = {},
  ): Promise<void> {
    if (!options.force && this.options.levelStore.getLevels(symbol)) {
      this.setLevelsReadyOperation(symbol);
      return;
    }

    this.setEntryOperation(symbol, "loading candles and building levels");
    const seedOperation = this.beginSeedLevelsForSymbol(symbol);

    if (this.levelSeedTimeoutMs <= 0) {
      await seedOperation;
      this.setLevelsReadyOperation(symbol);
      return;
    }

    try {
      await withTimeout(
        seedOperation,
        this.levelSeedTimeoutMs,
        () => new LevelSeedTimeoutError(symbol, this.levelSeedTimeoutMs),
      );
    } catch (error) {
      this.recordLevelSeedTimeout(symbol, error);
      if (
        options.graceOnTimeout &&
        error instanceof LevelSeedTimeoutError &&
        this.queuedActivationSeedGraceTimeoutMs > 0
      ) {
        await withTimeout(
          seedOperation,
          this.queuedActivationSeedGraceTimeoutMs,
          () =>
            new LevelSeedTimeoutError(
              symbol,
              this.levelSeedTimeoutMs + this.queuedActivationSeedGraceTimeoutMs,
            ),
        );
      } else {
        throw error;
      }
    }
    this.setLevelsReadyOperation(symbol);
  }

  private async restoreLevelsFromStartupCache(symbol: string): Promise<boolean> {
    if (!this.startupCachedLevelEngine) {
      return false;
    }

    if (this.options.levelStore.getLevels(symbol)) {
      return false;
    }

    try {
      const { output, seriesMap } = await this.startupCachedLevelEngine.generateLevelsWithCandleSeries({
        symbol,
        historicalRequests: this.buildLevelSeedHistoricalRequests(
          symbol,
          this.options.startupCachedCandleFetchService ?? this.options.candleFetchService,
        ),
        referencePriceOverride: this.resolveLevelSeedReferencePrice(symbol),
      });
      await this.refreshYahooCurrentSessionSupportFallback(symbol);
      this.options.levelStore.setLevels(output);
      this.storeTechnicalContextForSymbol(symbol, output, seriesMap);
      this.options.monitor.seedMarketStructure(symbol, seriesMap);
      this.markSeededLevelsReady(symbol);
      this.startupCacheWarmingSymbols.add(symbol);
      this.startupCacheRestoredAt.set(symbol, Date.now());
      this.startupCacheFreshRefreshFailures.delete(symbol);
      this.watchlistStore.patchEntry(symbol, {
        lifecycle: "refresh_pending",
        refreshPending: true,
        operationStatus: "levels restored from cache, refreshing candles",
      });
      this.emitLifecycle("levels_seeded", {
        symbol,
        details: {
          generatedAt: output.generatedAt,
          source: "startup_cache",
          warming: true,
        },
      });
      return true;
    } catch (error) {
      this.emitLifecycle("restore_skipped", {
        symbol,
        details: {
          source: "startup_cache",
          error: error instanceof Error ? error.message : String(error),
        },
      });
      return false;
    }
  }

  private recapCooldownMs(): number {
    return this.options.symbolRecapCooldownMs ?? SYMBOL_RECAP_COOLDOWN_MS;
  }

  private continuityLabelRank(label: string): number {
    switch (label) {
      case "setup_forming":
        return 0;
      case "confirmation":
        return 1;
      case "continuation":
        return 2;
      case "weakening":
        return 3;
      case "failed":
        return 4;
      default:
        return 0;
    }
  }

  private getLiveThreadPostState(symbol: string): SymbolLiveThreadPostState {
    const existing = this.liveThreadPostState.get(symbol);
    if (existing) {
      return existing;
    }

    const created: SymbolLiveThreadPostState = {
      critical: [],
      optional: [],
    };
    this.liveThreadPostState.set(symbol, created);
    return created;
  }

  private pruneLiveThreadPosts(symbol: string, timestamp: number): SymbolLiveThreadPostState {
    const state = this.getLiveThreadPostState(symbol);
    state.critical = state.critical.filter((entry) => timestamp - entry.timestamp <= OPTIONAL_LIVE_POST_WINDOW_MS);
    state.optional = state.optional.filter((entry) => timestamp - entry.timestamp <= OPTIONAL_LIVE_POST_WINDOW_MS);
    return state;
  }

  private hasRecentLiveThreadPost(params: {
    symbol: string;
    timestamp: number;
    kinds?: LiveThreadPostKind[];
    critical?: boolean;
    withinMs: number;
  }): boolean {
    const state = this.pruneLiveThreadPosts(params.symbol, params.timestamp);
    const posts = params.critical === true
      ? state.critical
      : params.critical === false
        ? state.optional
        : [...state.critical, ...state.optional];
    return posts.some((entry) => {
      if (params.kinds && !params.kinds.includes(entry.kind)) {
        return false;
      }

      return params.timestamp - entry.timestamp >= 0 && params.timestamp - entry.timestamp < params.withinMs;
    });
  }

  private recordLiveThreadPost(params: {
    symbol: string;
    timestamp: number;
    kind: LiveThreadPostKind;
    critical: boolean;
    budgeted?: boolean;
    eventType?: string | null;
    whyPosted?: string | null;
    tradeStoryState?: string | null;
    triggerPrice?: number | null;
  }): void {
    const state = this.pruneLiveThreadPosts(params.symbol, params.timestamp);
    if (params.budgeted !== false) {
      const target = params.critical ? state.critical : state.optional;
      target.push({
        kind: params.kind,
        timestamp: params.timestamp,
        eventType: params.eventType ?? null,
      });
    }
    this.lastThreadPostAt = params.timestamp;
    this.lastThreadPostSymbol = params.symbol;
    this.lastThreadPostKind = params.kind;
    const patch: Partial<WatchlistEntry> = {
      lastThreadPostAt: params.timestamp,
      lastThreadPostKind: params.kind,
      operationStatus: "monitoring live price",
    };
    if (params.tradeStoryState) {
      patch.lastTradeStoryState = params.tradeStoryState;
      patch.lastTradeStoryAt = params.timestamp;
    }
    if (typeof params.triggerPrice === "number" && Number.isFinite(params.triggerPrice)) {
      patch.lastTriggerPrice = params.triggerPrice;
    }
    this.watchlistStore.patchEntry(params.symbol, patch);
  }

  private getDeliveryPressureState(symbol: string): SymbolDeliveryPressureState {
    const existing = this.deliveryPressureState.get(symbol);
    if (existing) {
      return existing;
    }

    const created: SymbolDeliveryPressureState = {
      lastFailureAt: null,
      lastFailureMessage: null,
    };
    this.deliveryPressureState.set(symbol, created);
    return created;
  }

  private recordDeliveryFailure(symbol: string, timestamp: number, message: string): void {
    const state = this.getDeliveryPressureState(symbol);
    state.lastFailureAt = timestamp;
    state.lastFailureMessage = message;
    this.deliveryPressureState.set(symbol, state);
    this.lastDeliveryFailureAt = timestamp;
    this.lastDeliveryFailureSymbol = symbol;
    this.lastDeliveryFailureMessage = message;
  }

  private clearDeliveryFailure(symbol: string, timestamp: number): void {
    const state = this.getDeliveryPressureState(symbol);
    if (state.lastFailureAt !== null && timestamp - state.lastFailureAt > DELIVERY_FAILURE_BACKOFF_MS) {
      state.lastFailureAt = null;
      state.lastFailureMessage = null;
      this.deliveryPressureState.set(symbol, state);
    }
  }

  private getStuckActivations(timestamp: number = Date.now()): ManualWatchlistStuckActivation[] {
    if (this.activationStuckWarningMs <= 0) {
      return [];
    }

    return this.watchlistStore
      .getActiveEntries()
      .filter((entry) => entry.lifecycle === "activating")
      .map((entry) => {
        const activatedAt = entry.activatedAt ?? null;
        return {
          symbol: entry.symbol,
          threadId: entry.discordThreadId ?? null,
          activatedAt,
          stuckForMs: activatedAt ? Math.max(0, timestamp - activatedAt) : 0,
          reason: "waiting on IBKR level seeding",
        };
      })
      .filter((entry) => entry.activatedAt !== null && entry.stuckForMs >= this.activationStuckWarningMs);
  }

  private runActivationWatchdog(timestamp: number = Date.now()): void {
    const stuckActivations = this.getStuckActivations(timestamp);
    const activeStuckSymbols = new Set(stuckActivations.map((entry) => entry.symbol));
    let changed = false;

    for (const entry of stuckActivations) {
      if (this.stuckActivationWarnings.has(entry.symbol)) {
        continue;
      }

      const minutes = Math.max(1, Math.round(entry.stuckForMs / 60_000));
      const message = `Still activating after ${minutes} minute${minutes === 1 ? "" : "s"}; ${entry.reason}.`;
      this.watchlistStore.patchEntry(entry.symbol, {
        lastError: message,
      });
      this.stuckActivationWarnings.add(entry.symbol);
      changed = true;
      this.emitLifecycle("activation_stuck", {
        symbol: entry.symbol,
        threadId: entry.threadId,
        details: {
          stuckForMs: entry.stuckForMs,
          reason: entry.reason,
        },
      });
    }

    for (const symbol of [...this.stuckActivationWarnings]) {
      if (!activeStuckSymbols.has(symbol)) {
        this.stuckActivationWarnings.delete(symbol);
      }
    }

    if (changed) {
      this.persistWatchlist();
    }
  }

  private startActivationWatchdog(): void {
    if (this.activationWatchdogTimer || this.activationStuckWarningMs <= 0) {
      return;
    }

    this.runActivationWatchdog();
    this.activationWatchdogTimer = setInterval(
      () => this.runActivationWatchdog(),
      ACTIVATION_WATCHDOG_INTERVAL_MS,
    );
    this.activationWatchdogTimer.unref();
  }

  private async retryApprovedDiscordDeliveries(): Promise<void> {
    if (this.approvedDiscordRetryRunning) return;
    this.approvedDiscordRetryRunning = true;
    try {
      for (const entry of this.watchlistStore.getActiveEntries()) {
        if (!this.approvedDiscordRetryTimer) break;
        try {
          const review = this.getTradersLinkAiReadReview(entry.symbol);
          const retryAt = approvedDiscordRetryAt(review);
          if (retryAt === null || retryAt > Date.now() || !review?.approved) continue;
          await this.publishApprovedTradersLinkAiReadToDiscord({ symbol: entry.symbol, cycleId: review.cycleId, approvalRevision: review.approved.revision });
        } catch (error) {
          // A further 429 saves its new cooldown. Uncertain sends retain their
          // started claim and are never automatically replayed.
          console.warn(`[Watchlist Discord retry] ${entry.symbol}: ${error instanceof DiscordConfirmedRejection ? error.message : "Delivery requires receipt verification; no blind retry."}`);
        }
      }
    } finally { this.approvedDiscordRetryRunning = false; }
  }

  private stopActivationWatchdog(): void {
    if (!this.activationWatchdogTimer) {
      return;
    }

    clearInterval(this.activationWatchdogTimer);
    this.activationWatchdogTimer = null;
  }

  private cancelPendingLevelTouchAlert(symbol: string): boolean {
    const normalizedSymbol = normalizeSymbol(symbol);
    const timer = this.pendingLevelTouchAlerts.get(normalizedSymbol);
    if (!timer) {
      return false;
    }

    clearTimeout(timer);
    this.pendingLevelTouchAlerts.delete(normalizedSymbol);
    return true;
  }

  private hasPendingLevelTouchAlert(symbol: string): boolean {
    return this.pendingLevelTouchAlerts.has(normalizeSymbol(symbol));
  }

  private isSameStoryLevel(left: number, right: number): boolean {
    const tolerance = Math.max(
      SAME_LEVEL_PRICE_TOLERANCE_ABSOLUTE,
      Math.max(Math.abs(left), Math.abs(right)) * SAME_LEVEL_PRICE_TOLERANCE_PCT,
    );
    return Math.abs(left - right) <= tolerance;
  }

  private getStoryPriority(eventType: string, label?: string | null): number {
    if (
      (eventType === "breakout" || eventType === "breakdown") &&
      (label === "failed" || label === "degrading")
    ) {
      return 100;
    }

    if (eventType === "fake_breakout" || eventType === "fake_breakdown" || eventType === "rejection") {
      return 95;
    }

    if (eventType === "breakout" || eventType === "breakdown" || eventType === "reclaim") {
      return 80;
    }

    if (eventType === "compression") {
      return 45;
    }

    if (eventType === "level_touch") {
      return 30;
    }

    return 10;
  }

  private pruneDominantLevelStories(symbol: string, timestamp: number): SymbolDominantLevelStory[] {
    const normalizedSymbol = normalizeSymbol(symbol);
    const stories = (this.dominantLevelStories.get(normalizedSymbol) ?? []).filter(
      (story) => timestamp - story.timestamp <= SAME_LEVEL_STORY_WINDOW_MS,
    );
    this.dominantLevelStories.set(normalizedSymbol, stories);
    return stories;
  }

  private recordDominantLevelStory(params: {
    symbol: string;
    level: number;
    eventType: string;
    timestamp: number;
    label?: string | null;
  }): void {
    if (!Number.isFinite(params.level)) {
      return;
    }

    const normalizedSymbol = normalizeSymbol(params.symbol);
    const priority = this.getStoryPriority(params.eventType, params.label);
    const stories = this.pruneDominantLevelStories(normalizedSymbol, params.timestamp).filter(
      (story) => !this.isSameStoryLevel(story.level, params.level) || story.priority > priority,
    );

    stories.push({
      level: params.level,
      eventType: params.eventType,
      timestamp: params.timestamp,
      priority,
      label: params.label ?? null,
    });
    this.dominantLevelStories.set(normalizedSymbol, stories);
  }

  private shouldSuppressLowerValueLevelStory(params: {
    symbol: string;
    level: number;
    eventType: string;
    timestamp: number;
    label?: string | null;
  }): boolean {
    if (!Number.isFinite(params.level)) {
      return false;
    }

    const priority = this.getStoryPriority(params.eventType, params.label);
    return this.pruneDominantLevelStories(params.symbol, params.timestamp).some(
      (story) =>
        this.isSameStoryLevel(story.level, params.level) &&
        story.priority > priority &&
        story.timestamp <= params.timestamp,
    );
  }

  private shouldSuppressSameOrLowerValueLevelStory(params: {
    symbol: string;
    level: number;
    eventType: string;
    timestamp: number;
    label?: string | null;
  }): boolean {
    if (!Number.isFinite(params.level)) {
      return false;
    }

    const priority = this.getStoryPriority(params.eventType, params.label);
    return this.pruneDominantLevelStories(params.symbol, params.timestamp).some(
      (story) =>
        story.label !== "cleared" &&
        this.isSameStoryLevel(story.level, params.level) &&
        story.priority >= priority &&
        story.timestamp <= params.timestamp,
    );
  }

  private highestRecentlyPostedResistanceClear(
    symbol: string,
    timestamp: number,
    snapshotState: ActiveLevelSnapshotState,
  ): number | null {
    const recentPosted = this.pruneDominantLevelStories(symbol, timestamp)
      .filter((story) =>
        (story.eventType === "breakout" || story.eventType === "reclaim") &&
        story.timestamp <= timestamp &&
        Number.isFinite(story.level),
      )
      .map((story) => story.level);
    const levels = [
      ...(typeof snapshotState.lastClearedResistance === "number" ? [snapshotState.lastClearedResistance] : []),
      ...recentPosted,
    ];
    return levels.length > 0 ? Math.max(...levels) : null;
  }

  private lowestRecentlyPostedSupportClear(
    symbol: string,
    timestamp: number,
    snapshotState: ActiveLevelSnapshotState,
  ): number | null {
    const recentPosted = this.pruneDominantLevelStories(symbol, timestamp)
      .filter((story) =>
        story.eventType === "breakdown" &&
        story.timestamp <= timestamp &&
        Number.isFinite(story.level),
      )
      .map((story) => story.level);
    const levels = [
      ...(typeof snapshotState.lastClearedSupport === "number" ? [snapshotState.lastClearedSupport] : []),
      ...recentPosted,
    ];
    return levels.length > 0 ? Math.min(...levels) : null;
  }

  private cancelPendingFastLevelClearIfSameStory(params: {
    symbol: string;
    eventType: string;
    level: number;
  }): boolean {
    const normalizedSymbol = normalizeSymbol(params.symbol);
    const pending = this.pendingFastLevelClearAlerts.get(normalizedSymbol);
    const snapshotState = this.activeSnapshotState.get(normalizedSymbol);
    if (!pending || !snapshotState || !Number.isFinite(params.level)) {
      return false;
    }

    let pendingLevel: number | null = null;
    if (params.eventType === "breakout" || params.eventType === "reclaim") {
      const cluster = this.findFastClearedResistanceCluster(
        normalizedSymbol,
        snapshotState,
        pending.update.lastPrice,
        pending.update.timestamp,
      );
      pendingLevel = cluster.at(-1)?.representativePrice ?? null;
    } else if (params.eventType === "breakdown") {
      const cluster = this.findFastLostSupportCluster(
        normalizedSymbol,
        snapshotState,
        pending.update.lastPrice,
        pending.update.timestamp,
      );
      pendingLevel = cluster.at(-1)?.representativePrice ?? null;
    }

    if (pendingLevel === null || !this.isSameStoryLevel(pendingLevel, params.level)) {
      return false;
    }

    clearTimeout(pending.timer);
    this.pendingFastLevelClearAlerts.delete(normalizedSymbol);
    return true;
  }

  private isDeliveryBackoffActive(symbol: string, timestamp: number): boolean {
    const state = this.getDeliveryPressureState(symbol);
    if (state.lastFailureAt === null) {
      return false;
    }

    if (timestamp - state.lastFailureAt > DELIVERY_FAILURE_BACKOFF_MS) {
      state.lastFailureAt = null;
      state.lastFailureMessage = null;
      this.deliveryPressureState.set(symbol, state);
      return false;
    }

    return true;
  }

  private getNarrationBurstState(symbol: string): SymbolNarrationBurstState {
    const existing = this.narrationBurstState.get(symbol);
    if (existing) {
      return existing;
    }

    const created: SymbolNarrationBurstState = [];
    this.narrationBurstState.set(symbol, created);
    return created;
  }

  private pruneNarrationBurstState(symbol: string, timestamp: number): SymbolNarrationBurstState {
    const state = this.getNarrationBurstState(symbol).filter(
      (entry) => timestamp - entry.timestamp <= NARRATION_BURST_WINDOW_MS,
    );
    this.narrationBurstState.set(symbol, state);
    return state;
  }

  private recordNarrationAttempt(params: {
    symbol: string;
    timestamp: number;
    kind: NarrationBurstKind;
    eventType?: string | null;
  }): void {
    const state = this.pruneNarrationBurstState(params.symbol, params.timestamp);
    state.push({
      kind: params.kind,
      eventType: params.eventType ?? null,
      timestamp: params.timestamp,
    });
    this.narrationBurstState.set(params.symbol, state);
  }

  private getStoryCriticalState(symbol: string): SymbolStoryCriticalState {
    const existing = this.storyCriticalState.get(symbol);
    if (existing) {
      return existing;
    }

    const created: SymbolStoryCriticalState = [];
    this.storyCriticalState.set(symbol, created);
    return created;
  }

  private pruneStoryCriticalState(symbol: string, timestamp: number): SymbolStoryCriticalState {
    const state = this.getStoryCriticalState(symbol).filter(
      (entry) => timestamp - entry.timestamp <= CONTINUITY_UPDATE_COOLDOWN_MS,
    );
    this.storyCriticalState.set(symbol, state);
    return state;
  }

  private recordStoryCriticalAttempt(params: {
    symbol: string;
    timestamp: number;
    kind: StoryCriticalKind;
  }): void {
    const state = this.pruneStoryCriticalState(params.symbol, params.timestamp);
    state.push({
      kind: params.kind,
      timestamp: params.timestamp,
    });
    this.storyCriticalState.set(params.symbol, state);
  }

  private shouldYieldOptionalPostToFreshCritical(params: {
    symbol: string;
    timestamp: number;
    eventType?: string | null;
    progressLabel?: OpportunityProgressUpdate["progressLabel"] | null;
    directionalReturnPct?: number | null;
  }): boolean {
    const timestampForPrune = params.timestamp + OPTIONAL_POST_CRITICAL_PREEMPT_WINDOW_MS;
    const recentStoryCritical = this.pruneStoryCriticalState(params.symbol, timestampForPrune);
    if (
      recentStoryCritical.some(
        (entry) =>
          entry.timestamp <= timestampForPrune &&
          Math.abs(entry.timestamp - params.timestamp) <= OPTIONAL_POST_CRITICAL_PREEMPT_WINDOW_MS,
      )
    ) {
      return true;
    }

    const recentCriticalPosts = this.pruneLiveThreadPosts(params.symbol, timestampForPrune).critical;
    return recentCriticalPosts.some((entry) => {
      if (entry.timestamp > timestampForPrune) {
        return false;
      }

      if (Math.abs(entry.timestamp - params.timestamp) > OPTIONAL_POST_CRITICAL_PREEMPT_WINDOW_MS) {
        return false;
      }

      if (params.eventType === null || params.eventType === undefined) {
        return true;
      }

      return entry.eventType === null || entry.eventType === params.eventType;
    });
  }

  private shouldAllowNarrationBurst(params: {
    symbol: string;
    timestamp: number;
    kind: NarrationBurstKind;
    eventType?: string | null;
  }): boolean {
    return decideNarrationBurst({
      state: this.pruneNarrationBurstState(params.symbol, params.timestamp),
      timestamp: params.timestamp,
      kind: params.kind,
      eventType: params.eventType,
      narrationBurstWindowMs: NARRATION_BURST_WINDOW_MS,
      recapBurstWindowMs: NARRATION_RECAP_BURST_WINDOW_MS,
      continuityCooldownMs: CONTINUITY_UPDATE_COOLDOWN_MS,
    }).shouldPost;
  }

  private pruneFollowThroughPostState(symbol: string, timestamp: number): SymbolFollowThroughPostState {
    const state = this.followThroughPostState.get(symbol) ?? [];
    const pruned = pruneFollowThroughStoryRecords(state, timestamp, this.postingPolicySettings);
    this.followThroughPostState.set(symbol, pruned);
    return pruned;
  }

  private decideFollowThroughUpdate(evaluation: EvaluatedOpportunity): FollowThroughPostDecision {
    const recent = this.pruneFollowThroughPostState(evaluation.symbol, evaluation.evaluatedAt);
    return decideFollowThroughPost({ records: recent, evaluation, settings: this.postingPolicySettings });
  }

  private pruneIntelligentAlertPostState(symbol: string, timestamp: number): IntelligentAlertStoryRecord[] {
    const state = this.intelligentAlertPostState.get(symbol) ?? [];
    const pruned = pruneIntelligentAlertStoryRecords(state, timestamp, this.postingPolicySettings);
    this.intelligentAlertPostState.set(symbol, pruned);
    return pruned;
  }

  private reserveIntelligentAlertPost(alert: IntelligentAlert): IntelligentAlertStoryRecord[] {
    const previous = [...this.pruneIntelligentAlertPostState(alert.symbol, alert.event.timestamp)];
    const levelImportance = alert.zone
      ? assessFinalLevelImportance({ zone: alert.zone, price: alert.event.triggerPrice })
      : null;
    this.intelligentAlertPostState.set(alert.symbol, [
      ...previous,
      buildIntelligentAlertStoryRecord({
        timestamp: alert.event.timestamp,
        eventType: alert.event.eventType,
        level: alert.event.level,
        triggerPrice: alert.event.triggerPrice,
        severity: alert.severity,
        score: alert.score,
        practicalStructureState: alert.event.eventContext.tradeStructure?.state,
        practicalZoneKey: alert.event.eventContext.tradeStructure?.practicalZoneKey,
        stableMarketStructureState: alert.event.eventContext.stableMarketStructureState,
        stableMarketStructureKey: alert.event.eventContext.stableMarketStructureKey,
        formalStructureEventType: alert.event.eventContext.formalStructureEventType,
        formalStructureKey: alert.event.eventContext.formalStructureKey,
        formalStructureMaterialChange: alert.event.eventContext.formalStructureMaterialChange,
        selectedFormalStructureEventType: alert.event.eventContext.selectedFormalStructureEventType,
        selectedFormalStructureKey: alert.event.eventContext.selectedFormalStructureKey,
        selectedFormalStructureMaterialChange: alert.event.eventContext.selectedFormalStructureMaterialChange,
        tradeStoryState: alert.event.eventContext.tradeStoryState,
        rangeBoxLabel: alert.event.eventContext.rangeBox?.label,
        acceptanceLabel: alert.event.eventContext.acceptance?.label,
        behaviorBudgetLabel: alert.event.eventContext.behaviorBudget?.label,
        primaryTradeAreaLocked: alert.event.eventContext.primaryTradeArea?.locked,
        primaryTradeAreaEscapeSide: alert.event.eventContext.primaryTradeArea?.escapeSide,
        primaryTradeAreaEscapeConfidence: alert.event.eventContext.primaryTradeArea?.escapeConfidence,
        failedLevelOutcome: alert.event.eventContext.failedLevelMemory?.outcome,
        levelImportanceLabel: levelImportance?.label,
      }),
    ]);
    return previous;
  }

  private pruneThreadStoryPhaseState(symbol: string, timestamp: number): ThreadStoryPhaseRecord[] {
    const state = this.threadStoryPhaseState.get(symbol) ?? [];
    const pruned = pruneThreadStoryPhaseRecords(state, timestamp, this.postingPolicySettings);
    this.threadStoryPhaseState.set(symbol, pruned);
    return pruned;
  }

  private shouldPostThreadStoryPhase(params: {
    symbol: string;
    timestamp: number;
    eventType?: string | null;
    level: number;
    triggerPrice: number;
    practicalStructureState?: PracticalTradeStructureState;
    practicalZoneKey?: string;
    practicalStructureMaterialChange?: boolean;
    followThroughLabel?: string | null;
    zoneKind?: "support" | "resistance" | null;
    majorChange?: boolean;
  }): { shouldPost: boolean; reason: string; record?: ThreadStoryPhaseRecord } {
    const phase = deriveThreadStoryPhase({
      eventType: params.eventType,
      practicalStructureState: params.practicalStructureState,
      followThroughLabel: params.followThroughLabel,
      zoneKind: params.zoneKind,
    });
    if (!phase) {
      return { shouldPost: true, reason: "no_phase" };
    }

    const areaKey = buildThreadStoryPhaseAreaKey({
      eventType: params.eventType,
      level: params.level,
      practicalZoneKey: params.practicalZoneKey,
    });
    const decision = decideThreadStoryPhasePost({
      records: this.pruneThreadStoryPhaseState(params.symbol, params.timestamp),
      timestamp: params.timestamp,
      phase,
      areaKey,
      triggerPrice: params.triggerPrice,
      eventType: params.eventType,
      materialChange: params.practicalStructureMaterialChange,
      majorChange: params.majorChange,
      settings: this.postingPolicySettings,
    });
    if (!decision.shouldPost) {
      return { shouldPost: false, reason: decision.reason };
    }

    return {
      shouldPost: true,
      reason: decision.reason,
      record: buildThreadStoryPhaseRecord({
        timestamp: params.timestamp,
        phase,
        areaKey,
        triggerPrice: params.triggerPrice,
        eventType: params.eventType,
      }),
    };
  }

  private reserveThreadStoryPhase(params: {
    symbol: string;
    record?: ThreadStoryPhaseRecord;
  }): ThreadStoryPhaseRecord[] {
    const previous = [...(this.threadStoryPhaseState.get(params.symbol) ?? [])];
    if (params.record) {
      this.threadStoryPhaseState.set(params.symbol, [...previous, params.record]);
    }
    return previous;
  }

  private shouldPostIntelligentAlert(alert: IntelligentAlert): { shouldPost: boolean; reason: string } {
    const recent = this.pruneIntelligentAlertPostState(alert.symbol, alert.event.timestamp);
    const levelImportance = alert.zone
      ? assessFinalLevelImportance({ zone: alert.zone, price: alert.event.triggerPrice })
      : null;
    const decision = decideIntelligentAlertPost({
      records: recent,
      timestamp: alert.event.timestamp,
      eventType: alert.event.eventType,
      level: alert.event.level,
      triggerPrice: alert.event.triggerPrice,
      severity: alert.severity,
      score: alert.score,
      practicalStructureState: alert.event.eventContext.tradeStructure?.state,
      practicalZoneKey: alert.event.eventContext.tradeStructure?.practicalZoneKey,
      practicalStructureMaterialChange: alert.event.eventContext.tradeStructure?.isMaterialStateChange,
      stableMarketStructureState: alert.event.eventContext.stableMarketStructureState,
      stableMarketStructureKey: alert.event.eventContext.stableMarketStructureKey,
      stableMarketStructureMaterialChange: alert.event.eventContext.stableMarketStructureMaterialChange,
      stableMarketStructureConfidence: alert.event.eventContext.stableMarketStructureConfidence,
      formalStructureEventType: alert.event.eventContext.formalStructureEventType,
      formalStructureKey: alert.event.eventContext.formalStructureKey,
      formalStructureMaterialChange: alert.event.eventContext.formalStructureMaterialChange,
      formalStructureTimeframe: alert.event.eventContext.formalStructureTimeframe,
      formalStructureConfidence: alert.event.eventContext.formalStructureConfidence,
      selectedFormalStructureEventType: alert.event.eventContext.selectedFormalStructureEventType,
      selectedFormalStructureKey: alert.event.eventContext.selectedFormalStructureKey,
      selectedFormalStructureMaterialChange: alert.event.eventContext.selectedFormalStructureMaterialChange,
      selectedFormalStructureTimeframe: alert.event.eventContext.selectedFormalStructureTimeframe,
      selectedFormalStructureConfidence: alert.event.eventContext.selectedFormalStructureConfidence,
      tradeStoryState: alert.event.eventContext.tradeStoryState,
      rangeBoxLabel: alert.event.eventContext.rangeBox?.label,
      acceptanceLabel: alert.event.eventContext.acceptance?.label,
      behaviorBudgetLabel: alert.event.eventContext.behaviorBudget?.label,
      primaryTradeAreaLocked: alert.event.eventContext.primaryTradeArea?.locked,
      primaryTradeAreaEscapeSide: alert.event.eventContext.primaryTradeArea?.escapeSide,
      primaryTradeAreaEscapeConfidence: alert.event.eventContext.primaryTradeArea?.escapeConfidence,
      failedLevelOutcome: alert.event.eventContext.failedLevelMemory?.outcome,
      levelImportanceLabel: levelImportance?.label,
      settings: this.postingPolicySettings,
    });
    if (!decision.shouldPost) {
      return { shouldPost: false, reason: decision.reason };
    }

    const phaseDecision = this.shouldPostThreadStoryPhase({
      symbol: alert.symbol,
      timestamp: alert.event.timestamp,
      eventType: alert.event.eventType,
      level: alert.event.level,
      triggerPrice: alert.event.triggerPrice,
      practicalStructureState: alert.event.eventContext.tradeStructure?.state,
      practicalZoneKey: alert.event.eventContext.tradeStructure?.practicalZoneKey,
      zoneKind: alert.event.zoneKind,
      majorChange:
        alert.event.eventType === "breakout" ||
        alert.event.eventType === "breakdown" ||
        alert.event.eventType === "reclaim" ||
        alert.severity === "critical" ||
        (alert.severity === "high" && alert.confidence === "high"),
    });
    return {
      shouldPost: phaseDecision.shouldPost,
      reason: phaseDecision.shouldPost ? decision.reason : `phase_${phaseDecision.reason}`,
    };
  }

  private shouldPostLevelClearUpdate(params: {
    symbol: string;
    timestamp: number;
    eventType: "breakout" | "breakdown";
    level: number;
    triggerPrice: number;
    majorChange?: boolean;
  }): { shouldPost: boolean; reason: string } {
    const recent = this.pruneIntelligentAlertPostState(params.symbol, params.timestamp);
    const decision = decideIntelligentAlertPost({
      records: recent,
      timestamp: params.timestamp,
      eventType: params.eventType,
      level: params.level,
      triggerPrice: params.triggerPrice,
      ladderStepUpdate: true,
      practicalStructureMaterialChange: params.majorChange === true,
      settings: this.postingPolicySettings,
    });
    if (!decision.shouldPost) {
      return { shouldPost: false, reason: decision.reason };
    }

    const phaseDecision = this.shouldPostThreadStoryPhase({
      symbol: params.symbol,
      timestamp: params.timestamp,
      eventType: params.eventType,
      level: params.level,
      triggerPrice: params.triggerPrice,
      zoneKind: params.eventType === "breakdown" ? "support" : "resistance",
      majorChange: params.majorChange,
    });
    return {
      shouldPost: phaseDecision.shouldPost,
      reason: phaseDecision.shouldPost ? decision.reason : `phase_${phaseDecision.reason}`,
    };
  }

  private recordLevelClearUpdate(params: {
    symbol: string;
    timestamp: number;
    eventType: "breakout" | "breakdown";
    level: number;
    triggerPrice: number;
    majorChange?: boolean;
  }): void {
    const previous = this.pruneIntelligentAlertPostState(params.symbol, params.timestamp);
    this.intelligentAlertPostState.set(params.symbol, [
      ...previous,
      buildIntelligentAlertStoryRecord({
        timestamp: params.timestamp,
        eventType: params.eventType,
        level: params.level,
        triggerPrice: params.triggerPrice,
      }),
    ]);
    const phaseDecision = this.shouldPostThreadStoryPhase({
      symbol: params.symbol,
      timestamp: params.timestamp,
      eventType: params.eventType,
      level: params.level,
      triggerPrice: params.triggerPrice,
      zoneKind: params.eventType === "breakdown" ? "support" : "resistance",
      majorChange: params.majorChange,
    });
    if (phaseDecision.shouldPost) {
      this.reserveThreadStoryPhase({
        symbol: params.symbol,
        record: phaseDecision.record,
      });
    }
  }

  private shouldAllowCriticalLivePost(params: {
    symbol: string;
    timestamp: number;
    kind: CriticalLivePostKind;
    eventType?: string | null;
    majorChange: boolean;
  }): boolean {
    const state = this.pruneLiveThreadPosts(params.symbol, params.timestamp);
    return decideCriticalLivePost({
      criticalPosts: state.critical,
      timestamp: params.timestamp,
      kind: params.kind,
      eventType: params.eventType,
      majorChange: params.majorChange,
      settings: this.postingPolicySettings,
    }).shouldPost;
  }

  private reserveFollowThroughUpdate(evaluation: EvaluatedOpportunity): SymbolFollowThroughPostState {
    const previous = [...this.pruneFollowThroughPostState(evaluation.symbol, evaluation.evaluatedAt)];
    this.followThroughPostState.set(evaluation.symbol, [
      ...previous,
      buildFollowThroughStoryRecord(evaluation),
    ]);
    return previous;
  }

  private shouldAllowOptionalLivePost(params: {
    symbol: string;
    timestamp: number;
    kind: "continuity" | "follow_through_state" | "recap";
    majorChange: boolean;
    eventType?: string | null;
    progressLabel?: OpportunityProgressUpdate["progressLabel"] | null;
    directionalReturnPct?: number | null;
  }): boolean {
    const state = this.pruneLiveThreadPosts(params.symbol, params.timestamp);
    return decideOptionalLivePost({
      criticalPosts: state.critical,
      optionalPosts: state.optional,
      narrationAttempts: this.pruneNarrationBurstState(params.symbol, params.timestamp),
      timestamp: params.timestamp,
      kind: params.kind,
      majorChange: params.majorChange,
      eventType: params.eventType,
      progressLabel: params.progressLabel,
      directionalReturnPct: params.directionalReturnPct,
      deliveryBackoffActive: this.isDeliveryBackoffActive(params.symbol, params.timestamp),
      optionalDensityLimit: this.postingPolicySettings.optionalLivePostDensityLimit,
      optionalKindLimit: this.postingPolicySettings.optionalLivePostKindLimit,
      continuityCooldownMs: CONTINUITY_UPDATE_COOLDOWN_MS,
      continuityMajorTransitionCooldownMs: CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS,
      narrationBurstWindowMs: NARRATION_BURST_WINDOW_MS,
      settings: this.postingPolicySettings,
    }).shouldPost;
  }

  private shouldPostContinuityUpdate(params: {
    symbol: string;
    label: string;
    message: string;
    timestamp: number;
    eventType?: string | null;
  }): boolean {
    const priorStoryCritical = this.pruneStoryCriticalState(params.symbol, params.timestamp).filter(
      (entry) => entry.timestamp < params.timestamp,
    );
    const recentNarration = this.pruneNarrationBurstState(params.symbol, params.timestamp);
    const recentFollowThroughState =
      (params.label === "setup_forming" ||
        params.label === "confirmation" ||
        params.label === "weakening") &&
      recentNarration.some(
        (entry) =>
          entry.kind === "follow_through_state" &&
          params.timestamp - entry.timestamp <= CONTINUITY_UPDATE_COOLDOWN_MS &&
          (params.eventType === null || params.eventType === undefined || entry.eventType === params.eventType),
      );
    const existing = this.continuityState.get(params.symbol);
    const recentStoryPost = priorStoryCritical.some(
      (entry) => params.timestamp - entry.timestamp < CONTINUITY_AFTER_STORY_MIN_GAP_MS,
    );
    if (recentStoryPost) {
      return false;
    }

    if (!existing) {
      if (
        recentFollowThroughState ||
        params.label === "setup_forming" &&
        priorStoryCritical.length > 0
      ) {
        return false;
      }

      const initialMajorChange = params.label === "failed" || params.label === "confirmation";
      return this.shouldAllowOptionalLivePost({
        symbol: params.symbol,
        timestamp: params.timestamp,
        kind: "continuity",
        majorChange: initialMajorChange,
        eventType: params.eventType ?? null,
      });
    }

    const age =
      existing.lastPostedAt === null ? Number.POSITIVE_INFINITY : params.timestamp - existing.lastPostedAt;
    const previousRank = this.continuityLabelRank(existing.lastLabel ?? "setup_forming");
    const nextRank = this.continuityLabelRank(params.label);

    if (
      recentFollowThroughState
    ) {
      return false;
    }

    const recentSameMessageAt = existing.recentMessages?.[params.message] ?? null;
    if (
      recentSameMessageAt !== null &&
      params.timestamp - recentSameMessageAt < CONTINUITY_EXACT_MESSAGE_COOLDOWN_MS
    ) {
      return false;
    }

    if (
      params.label === "setup_forming" &&
      priorStoryCritical.length > 0
    ) {
      return false;
    }

    if (
      params.label === "setup_forming" &&
      previousRank >= this.continuityLabelRank("confirmation") &&
      age < CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS
    ) {
      return false;
    }

    if (
      params.label === "confirmation" &&
      previousRank >= this.continuityLabelRank("continuation") &&
      age < CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS
    ) {
      return false;
    }

    if (
      params.label === "weakening" &&
      existing.lastLabel === "failed" &&
      age < CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS
    ) {
      return false;
    }

    const majorChange =
      params.label === "failed" ||
      params.label === "confirmation";
    const labelChanged = existing.lastLabel !== params.label;
    const meaningfullyReworded =
      existing.lastMessage !== params.message &&
      existing.lastPostedAt !== null &&
      params.timestamp - existing.lastPostedAt >= CONTINUITY_MAJOR_TRANSITION_COOLDOWN_MS;
    if (!labelChanged && !meaningfullyReworded) {
      return false;
    }

    if (
      !this.shouldAllowOptionalLivePost({
        symbol: params.symbol,
        timestamp: params.timestamp,
        kind: "continuity",
        majorChange,
        eventType: params.eventType ?? null,
      })
    ) {
      return false;
    }

    return true;
  }

  private mapInterpretationTypeToContinuityLabel(
    interpretation: OpportunityInterpretation,
  ): string {
    switch (interpretation.type) {
      case "pre_zone":
      case "in_zone":
        return "setup_forming";
      case "confirmation":
        return "confirmation";
      case "breakout_context":
        return "continuation";
      case "weakening":
        return "weakening";
      default:
        return "setup_forming";
    }
  }

  private buildContinuityUpdateFromInterpretation(
    interpretation: OpportunityInterpretation,
  ): {
    symbol: string;
    timestamp: number;
    continuityType: string;
    message: string;
    confidence: number;
    eventType: string;
    level?: number;
    zoneKind?: "support" | "resistance";
  } {
    const continuityType = this.mapInterpretationTypeToContinuityLabel(interpretation);
    return {
      symbol: interpretation.symbol,
      timestamp: interpretation.timestamp,
      continuityType,
      confidence: interpretation.confidence,
      eventType: interpretation.eventType,
      level: interpretation.level,
      zoneKind: interpretation.zoneKind,
      message:
        continuityType === "setup_forming"
          ? `${interpretation.message}; the setup is still forming, so price still needs a cleaner decision.`
          : continuityType === "confirmation"
            ? `${interpretation.message}; the setup is now moving into confirmation and needs acceptance to hold.`
            : continuityType === "continuation"
              ? `${interpretation.message}; the setup is following through, so confirmation matters more than fresh anticipation.`
              : `${interpretation.message}; the setup is weakening and needs a better reaction.`,
    };
  }

  private buildContinuityUpdateFromProgress(
    progressUpdate: OpportunityProgressUpdate,
  ): {
    symbol: string;
    timestamp: number;
    continuityType: string;
    message: string;
    eventType: string;
  } | null {
    const directional = progressUpdate.directionalReturnPct ?? 0;
    const eventLabel = progressUpdate.eventType.replaceAll("_", " ");
    const longCautionEvent = this.isLongCautionEventType(progressUpdate.eventType);

    if (progressUpdate.progressLabel === "improving") {
      if (directional < 0.2) {
        return null;
      }

      if (longCautionEvent) {
        return {
          symbol: progressUpdate.symbol,
          timestamp: progressUpdate.timestamp,
          continuityType: directional >= 0.45 ? "continuation" : "confirmation",
          eventType: progressUpdate.eventType,
          message:
            directional >= 0.45
              ? `${eventLabel} caution is still active, so the setup needs stabilization or a reclaim before it looks cleaner.`
              : `${eventLabel} caution is improving, so longs still need confirmation before stepping back in.`,
        };
      }

      return {
        symbol: progressUpdate.symbol,
        timestamp: progressUpdate.timestamp,
        continuityType: directional >= 0.45 ? "continuation" : "confirmation",
        eventType: progressUpdate.eventType,
        message:
          directional >= 0.45
            ? `${eventLabel} is still improving, so the setup is moving from early confirmation into follow-through.`
            : `${eventLabel} is improving, so the setup is moving toward real confirmation.`,
      };
    }

    if (progressUpdate.progressLabel === "stalling") {
      if (directional >= 0.15) {
        return null;
      }

      return {
        symbol: progressUpdate.symbol,
        timestamp: progressUpdate.timestamp,
        continuityType: "weakening",
        eventType: progressUpdate.eventType,
        message: longCautionEvent
          ? `${eventLabel} caution is stalling, so the long-side risk signal needs fresh confirmation.`
          : `${eventLabel} is stalling, so the setup is weakening and needs a better reaction.`,
      };
    }

    return {
      symbol: progressUpdate.symbol,
      timestamp: progressUpdate.timestamp,
      continuityType: "failed",
      eventType: progressUpdate.eventType,
      message: longCautionEvent
        ? `${eventLabel} caution is fading, so the chart needs a cleaner long-side decision.`
        : `${eventLabel} is degrading enough that the setup is now close to failure unless it stabilizes.`,
    };
  }

  private isLongCautionEventType(eventType: string): boolean {
    return eventType === "breakdown" || eventType === "fake_breakout" || eventType === "rejection";
  }

  private buildContinuityUpdateFromEvaluation(
    evaluation: EvaluatedOpportunity,
  ): {
    symbol: string;
    timestamp: number;
    continuityType: string;
    message: string;
    eventType: string;
  } {
    const eventLabel = evaluation.eventType.replaceAll("_", " ");
    const longCautionEvent = this.isLongCautionEventType(evaluation.eventType);

    if (evaluation.followThroughLabel === "strong" || evaluation.followThroughLabel === "working") {
      return {
        symbol: evaluation.symbol,
        timestamp: evaluation.evaluatedAt,
        continuityType: "continuation",
        eventType: evaluation.eventType,
        message: longCautionEvent
          ? `${eventLabel} caution stayed active; the setup needs stabilization or a reclaim before it looks cleaner.`
          : `${eventLabel} kept working, so the setup still has follow-through instead of fading immediately.`,
      };
    }

    if (evaluation.followThroughLabel === "stalled") {
      return {
        symbol: evaluation.symbol,
        timestamp: evaluation.evaluatedAt,
        continuityType: "weakening",
        eventType: evaluation.eventType,
        message: longCautionEvent
          ? `${eventLabel} caution stalled, so the long-side risk signal is less urgent but still needs confirmation.`
          : `${eventLabel} stalled, so the setup weakened instead of following through cleanly.`,
      };
    }

    return {
      symbol: evaluation.symbol,
      timestamp: evaluation.evaluatedAt,
      continuityType: "failed",
      eventType: evaluation.eventType,
      message: longCautionEvent
        ? `${eventLabel} caution failed, so the chart needs a fresh setup before acting.`
        : `${eventLabel} failed, so the setup should be treated as failed until a new setup forms.`,
    };
  }

  private postContinuityUpdate(update: {
    symbol: string;
    timestamp: number;
    continuityType: string;
    message: string;
    confidence?: number;
    eventType?: string | null;
    level?: number;
    zoneKind?: "support" | "resistance";
  }): boolean {
    if (
      !this.shouldPostContinuityUpdate({
        symbol: update.symbol,
        label: update.continuityType,
        message: update.message,
        timestamp: update.timestamp,
        eventType: update.eventType ?? null,
      })
    ) {
      return false;
    }

    const entry = this.watchlistStore.getEntry(update.symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return false;
    }

    if (
      !this.shouldAllowNarrationBurst({
        symbol: update.symbol,
        timestamp: update.timestamp,
        kind: "continuity",
        eventType: update.eventType ?? null,
      })
    ) {
      return false;
    }

    this.recordNarrationAttempt({
      symbol: update.symbol,
      timestamp: update.timestamp,
      kind: "continuity",
      eventType: update.eventType ?? null,
    });

    const previousState = this.continuityState.get(update.symbol);
    const recentMessages = Object.fromEntries(
      Object.entries(previousState?.recentMessages ?? {}).filter(
        ([, postedAt]) => update.timestamp - postedAt < CONTINUITY_EXACT_MESSAGE_COOLDOWN_MS,
      ),
    );
    recentMessages[update.message] = update.timestamp;
    this.continuityState.set(update.symbol, {
      lastLabel: update.continuityType,
      lastPostedAt: update.timestamp,
      lastMessage: update.message,
      recentMessages,
    });

    const payload = formatContinuityUpdateAsPayload({
      update,
    });

    void (async (): Promise<boolean> => {
      if (this.optionalPostSettleDelayMs > 0) {
        await delay(this.optionalPostSettleDelayMs);
        if (
          this.shouldYieldOptionalPostToFreshCritical({
            symbol: update.symbol,
            timestamp: update.timestamp,
            eventType: update.eventType ?? null,
          })
        ) {
          if (previousState) {
            this.continuityState.set(update.symbol, previousState);
          } else {
            this.continuityState.delete(update.symbol);
          }
          return false;
        }
      }

      await this.options.discordAlertRouter.routeAlert(entry.discordThreadId!, payload);
      return true;
    })()
      .then((posted) => {
        if (!posted) {
          return;
        }
        this.recordLiveThreadPost({
          symbol: update.symbol,
          timestamp: update.timestamp,
          kind: "continuity",
          critical: false,
          eventType: update.eventType ?? null,
          whyPosted: payload.metadata?.whyPosted ?? null,
        });
        this.clearDeliveryFailure(update.symbol, update.timestamp);
        this.emitLifecycle("continuity_posted", {
          symbol: update.symbol,
          threadId: entry.discordThreadId,
          details: {
            continuityType: update.continuityType,
            confidence: update.confidence ?? null,
          },
        });
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        if (previousState) {
          this.continuityState.set(update.symbol, previousState);
        } else {
          this.continuityState.delete(update.symbol);
        }
        this.emitLifecycle("continuity_post_failed", {
          symbol: update.symbol,
          threadId: entry.discordThreadId,
          details: {
            continuityType: update.continuityType,
            error: message,
          },
        });
        this.recordDeliveryFailure(update.symbol, update.timestamp, message);
        console.error(`[ManualWatchlistRuntimeManager] Failed to route continuity update: ${message}`);
      });

    return true;
  }

  private emitTraderFacingInterpretations(
    interpretations?: ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>["interpretations"],
    options?: {
      suppressPosting?: boolean;
      freshCriticalPosted?: boolean;
      matchingEvent?: Pick<MonitoringEvent, "eventType" | "level" | "zoneKind">;
    },
  ): void {
    for (const interpretation of interpretations ?? []) {
      console.log(JSON.stringify({
        type: "trader_continuity_interpretation",
        symbol: interpretation.symbol,
        continuityType: interpretation.type,
        confidence: interpretation.confidence,
        message: interpretation.message,
        timestamp: interpretation.timestamp,
      }));

      const continuityUpdate = this.buildContinuityUpdateFromInterpretation(interpretation);
      if (options?.suppressPosting) {
        continue;
      }

      if (
        options?.matchingEvent &&
        !this.doesInterpretationMatchEvent(interpretation, options.matchingEvent)
      ) {
        continue;
      }

      if (
        options?.freshCriticalPosted &&
        (continuityUpdate.continuityType === "setup_forming" ||
          continuityUpdate.continuityType === "weakening")
      ) {
        continue;
      }

      this.postContinuityUpdate(continuityUpdate);
    }
  }

  private doesInterpretationMatchEvent(
    interpretation: OpportunityInterpretation,
    event: Pick<MonitoringEvent, "eventType" | "level" | "zoneKind">,
  ): boolean {
    if (interpretation.eventType !== event.eventType) {
      return false;
    }

    if (interpretation.zoneKind && interpretation.zoneKind !== event.zoneKind) {
      return false;
    }

    if (
      typeof interpretation.level === "number" &&
      Math.abs(interpretation.level - event.level) > 0.02
    ) {
      return false;
    }

    return true;
  }

  private postFollowThroughStateUpdate(progressUpdate: OpportunityProgressUpdate): boolean {
    const entry = this.watchlistStore.getEntry(progressUpdate.symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return false;
    }

    if (
      (progressUpdate.eventType === "breakout" || progressUpdate.eventType === "breakdown") &&
      progressUpdate.progressLabel === "stalling" &&
      Math.abs(progressUpdate.directionalReturnPct ?? 0) < MIN_DIRECTIONAL_STATE_UPDATE_PCT
    ) {
      return false;
    }

    if (
      this.shouldSuppressLowerValueLevelStory({
        symbol: progressUpdate.symbol,
        level: progressUpdate.entryPrice,
        eventType: progressUpdate.eventType,
        timestamp: progressUpdate.timestamp,
        label: progressUpdate.progressLabel,
      })
    ) {
      return false;
    }

    if (
      !this.shouldAllowOptionalLivePost({
        symbol: progressUpdate.symbol,
        timestamp: progressUpdate.timestamp,
        kind: "follow_through_state",
        majorChange: progressUpdate.progressLabel === "degrading",
        eventType: progressUpdate.eventType,
        progressLabel: progressUpdate.progressLabel,
        directionalReturnPct: progressUpdate.directionalReturnPct,
      })
    ) {
      return false;
    }

    const existing = this.followThroughStatePosts.get(progressUpdate.symbol);
    const age =
      existing?.lastPostedAt === null || existing?.lastPostedAt === undefined
        ? Number.POSITIVE_INFINITY
        : progressUpdate.timestamp - existing.lastPostedAt;
    const previousDirectional = existing?.lastDirectionalReturnPct ?? null;
    const directionalDelta =
      previousDirectional === null || progressUpdate.directionalReturnPct === null
        ? Number.POSITIVE_INFINITY
        : Math.abs(progressUpdate.directionalReturnPct - previousDirectional);
    const minimumDelta =
      progressUpdate.progressLabel === "improving"
        ? 0.45
        : progressUpdate.progressLabel === "stalling"
          ? 0.35
          : 0.25;

    if (
      existing &&
      existing.lastLabel === progressUpdate.progressLabel &&
      age < FOLLOW_THROUGH_STATE_UPDATE_COOLDOWN_MS
    ) {
      return false;
    }

    if (
      existing &&
      existing.lastLabel !== progressUpdate.progressLabel &&
      age < CONTINUITY_UPDATE_COOLDOWN_MS &&
      directionalDelta < minimumDelta
    ) {
      return false;
    }

    if (
      !this.shouldAllowNarrationBurst({
        symbol: progressUpdate.symbol,
        timestamp: progressUpdate.timestamp,
        kind: "follow_through_state",
        eventType: progressUpdate.eventType,
      })
    ) {
      return false;
    }

    this.recordNarrationAttempt({
      symbol: progressUpdate.symbol,
      timestamp: progressUpdate.timestamp,
      kind: "follow_through_state",
      eventType: progressUpdate.eventType,
    });

    const marketStructureStoryDecision = this.resolveMarketStructureStoryDecision(
      progressUpdate.symbol,
      progressUpdate.timestamp,
    );
    const payload = formatFollowThroughStateUpdateAsPayload({
      symbol: progressUpdate.symbol,
      timestamp: progressUpdate.timestamp,
      eventType: progressUpdate.eventType,
      progressLabel: progressUpdate.progressLabel,
      directionalReturnPct: progressUpdate.directionalReturnPct,
      entryPrice: progressUpdate.entryPrice,
      currentPrice: progressUpdate.currentPrice,
      marketStructure: marketStructureStoryDecision.snapshot,
      includeMarketStructureStory: marketStructureStoryDecision.includeStory,
      marketStructureStoryKeys: marketStructureStoryDecision.keys,
    });
    this.annotateMarketStructureStoryPayload(
      payload,
      marketStructureStoryDecision,
      "follow_through_state",
    );
    const releaseMarketStructureCarrier = this.reserveMarketStructureStoryCarrier(
      progressUpdate.symbol,
      payload.metadata?.marketStructureStoryKeys,
    );

    void (async (): Promise<boolean> => {
      if (this.optionalPostSettleDelayMs > 0) {
        await delay(this.optionalPostSettleDelayMs);
        if (
          this.shouldYieldOptionalPostToFreshCritical({
            symbol: progressUpdate.symbol,
            timestamp: progressUpdate.timestamp,
            eventType: progressUpdate.eventType,
          })
        ) {
          return false;
        }
      }

      await this.options.discordAlertRouter.routeAlert(entry.discordThreadId!, payload);
      return true;
    })()
      .then((posted) => {
        if (!posted) {
          return;
        }
        this.recordLiveThreadPost({
          symbol: progressUpdate.symbol,
          timestamp: progressUpdate.timestamp,
          kind: "follow_through_state",
          critical: false,
          eventType: progressUpdate.eventType,
          whyPosted: payload.metadata?.whyPosted ?? null,
        });
        this.markMarketStructureStoryPosted(
          progressUpdate.symbol,
          progressUpdate.timestamp,
          payload,
          marketStructureStoryDecision,
        );
        this.clearDeliveryFailure(progressUpdate.symbol, progressUpdate.timestamp);
        this.followThroughStatePosts.set(progressUpdate.symbol, {
          lastLabel: progressUpdate.progressLabel,
          lastPostedAt: progressUpdate.timestamp,
          lastDirectionalReturnPct: progressUpdate.directionalReturnPct,
        });
        this.emitLifecycle("follow_through_state_posted", {
          symbol: progressUpdate.symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: progressUpdate.eventType,
            progressLabel: progressUpdate.progressLabel,
            directionalReturnPct: progressUpdate.directionalReturnPct,
          },
        });
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        this.emitLifecycle("follow_through_state_post_failed", {
          symbol: progressUpdate.symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: progressUpdate.eventType,
            error: message,
          },
        });
        this.recordDeliveryFailure(progressUpdate.symbol, progressUpdate.timestamp, message);
        console.error(`[ManualWatchlistRuntimeManager] Failed to route follow-through state update: ${message}`);
      })
      .finally(releaseMarketStructureCarrier);

    return true;
  }

  private maybeBypassRecapCooldown(params: {
    interpretation?: OpportunityInterpretation;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): boolean {
    const evaluationMove =
      params.evaluation?.directionalReturnPct === null || params.evaluation?.directionalReturnPct === undefined
        ? 0
        : Math.abs(params.evaluation.directionalReturnPct);
    const progressMove =
      params.progressUpdate?.directionalReturnPct === null || params.progressUpdate?.directionalReturnPct === undefined
        ? 0
        : Math.abs(params.progressUpdate.directionalReturnPct);
    return (
      ((params.evaluation?.followThroughLabel === "failed" || params.evaluation?.followThroughLabel === "strong") &&
        evaluationMove >= FOLLOW_THROUGH_MAJOR_MOVE_PCT) ||
      (params.progressUpdate?.progressLabel === "degrading" && progressMove >= FOLLOW_THROUGH_MAJOR_MOVE_PCT) ||
      params.interpretation?.type === "weakening"
    );
  }

  private hasMeaningfulRecapCatalyst(params: {
    interpretation?: OpportunityInterpretation;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): boolean {
    if (params.interpretation?.type === "confirmation" || params.interpretation?.type === "weakening") {
      return true;
    }

    const progressMove =
      params.progressUpdate?.directionalReturnPct === null || params.progressUpdate?.directionalReturnPct === undefined
        ? 0
        : Math.abs(params.progressUpdate.directionalReturnPct);
    if (
      params.progressUpdate &&
      (params.progressUpdate.progressLabel === "improving" || params.progressUpdate.progressLabel === "degrading") &&
      progressMove >= this.postingPolicySettings.minFollowThroughStateMovePct
    ) {
      return true;
    }

    const evaluationMove =
      params.evaluation?.directionalReturnPct === null || params.evaluation?.directionalReturnPct === undefined
        ? 0
        : Math.abs(params.evaluation.directionalReturnPct);
    return Boolean(
      params.evaluation &&
        (params.evaluation.followThroughLabel === "failed" || params.evaluation.followThroughLabel === "strong") &&
        evaluationMove >= FOLLOW_THROUGH_MAJOR_MOVE_PCT,
    );
  }

  private describeWhatMattersNext(
    topOpportunity:
      | ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>["top"][number]
      | undefined,
  ): string | null {
    if (!topOpportunity) {
      return null;
    }

    const eventType = (topOpportunity.eventType ?? topOpportunity.type).replaceAll("_", " ");
    if (topOpportunity.clearanceLabel === "tight") {
      return `${eventType} is working with tight room, so buyers need a cleaner reaction.`;
    }

    if (topOpportunity.pathQualityLabel === "choppy") {
      return `${eventType} is working through a choppy path, so acceptance still needs to get cleaner.`;
    }

    if (
      topOpportunity.exhaustionLabel === "worn" ||
      topOpportunity.exhaustionLabel === "spent"
    ) {
      return `${eventType} is still near an important level, but weak reactions are less trustworthy here.`;
    }

    return `${eventType} still needs clean acceptance for the move to stay constructive.`;
  }

  private buildSymbolRecapBody(params: {
    symbol: string;
    timestamp: number;
    snapshot: ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>;
    interpretation?: OpportunityInterpretation;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): string | null {
    const topOpportunity = (params.snapshot.top ?? []).find((opportunity) => opportunity.symbol === params.symbol);
    const parts: string[] = [];

    if (topOpportunity) {
      const eventType = (topOpportunity.eventType ?? topOpportunity.type).replaceAll("_", " ");
      const level = topOpportunity.level >= 1 ? topOpportunity.level.toFixed(2) : topOpportunity.level.toFixed(4);
      parts.push(
        `${eventType} is still the main read near ${level}; quality is ${topOpportunity.classification.replaceAll("_", " ")}.`,
      );

      const pathLine =
        topOpportunity.pathQualityLabel === "choppy"
          ? "Path still looks messy beyond the first barrier, so chop risk remains high."
          : topOpportunity.pathQualityLabel === "layered"
            ? "Path is still layered beyond the first barrier, so follow-through may need to stair-step."
            : topOpportunity.clearanceLabel === "open"
              ? "Room still looks open enough for clean follow-through if the move holds."
              : topOpportunity.clearanceLabel === "limited"
                ? "Room still looks limited, so the move needs tighter follow-through."
                : null;
      if (pathLine) {
        parts.push(pathLine);
      }

      if (topOpportunity.exhaustionLabel === "worn" || topOpportunity.exhaustionLabel === "spent") {
        parts.push(
          `That level still matters, but it looks ${topOpportunity.exhaustionLabel}, so weak reactions are less trustworthy than fresh ones.`,
        );
      }

      const nextStepLine = this.describeWhatMattersNext(topOpportunity);
      if (nextStepLine) {
        parts.push(nextStepLine);
      }
    }

    if (params.interpretation) {
      parts.push(`${params.interpretation.message}.`);
    }

    if (params.progressUpdate) {
      parts.push(
        `Follow-through is ${params.progressUpdate.progressLabel}; price change from the watched level is ${
          params.progressUpdate.directionalReturnPct === null
            ? "still unclear"
            : `${params.progressUpdate.directionalReturnPct >= 0 ? "+" : "-"}${Math.abs(params.progressUpdate.directionalReturnPct).toFixed(2)}%`
        }.`,
      );
    } else if (params.evaluation) {
      parts.push(
        `Follow-through is ${params.evaluation.followThroughLabel}; price change from the watched level is ${
          params.evaluation.directionalReturnPct === null
            ? "n/a"
            : `${params.evaluation.directionalReturnPct >= 0 ? "+" : "-"}${Math.abs(params.evaluation.directionalReturnPct).toFixed(2)}%`
        }.`,
      );
    }

    if (parts.length === 0) {
      return null;
    }

    return parts.join("\n");
  }

  private buildRecapSignature(params: {
    snapshot: ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>;
    symbol: string;
    interpretation?: OpportunityInterpretation;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): string {
    const topOpportunity = (params.snapshot.top ?? []).find((opportunity) => opportunity.symbol === params.symbol);
    return JSON.stringify({
      topEventType: topOpportunity?.eventType ?? topOpportunity?.type ?? null,
      classification: topOpportunity?.classification ?? null,
      clearance: topOpportunity?.clearanceLabel ?? null,
      pathQuality: topOpportunity?.pathQualityLabel ?? null,
      exhaustion: topOpportunity?.exhaustionLabel ?? null,
      interpretationType: params.interpretation?.type ?? null,
      progressLabel: params.progressUpdate?.progressLabel ?? null,
      followThroughLabel: params.evaluation?.followThroughLabel ?? null,
    });
  }

  private buildAiSignalCommentaryBody(payload: AlertPayload): string {
    const blockedLinePatterns = [
      /\blimited downside\b/i,
      /\bdownside\b/i,
      /\bFirst support\b/i,
      /\bNext support\b/i,
      /\bRisk support\b/i,
    ];
    const lines = payload.body.split("\n");
    const cleanedLines: string[] = [];
    let skippingLevelSection = false;

    for (const line of lines) {
      if (/^(Next levels|Key levels):/i.test(line.trim())) {
        skippingLevelSection = true;
        continue;
      }

      if (skippingLevelSection) {
        if (/^(Signal|Importance):/i.test(line.trim()) || /^(?:Trigger|Triggered near):/i.test(line.trim())) {
          skippingLevelSection = false;
        } else {
          continue;
        }
      }

      if (blockedLinePatterns.some((pattern) => pattern.test(line))) {
        continue;
      }

      cleanedLines.push(line);
    }

    return cleanedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  private buildAiSignalCommentaryMetadata(payload: AlertPayload): Record<string, unknown> | null {
    if (!payload.metadata) {
      return null;
    }

    const {
      nextBarrierSide,
      nextBarrierDistancePct,
      targetSide,
      targetPrice,
      targetDistancePct,
      roomToRiskRatio,
      ...safeMetadata
    } = payload.metadata;
    return safeMetadata;
  }

  private pruneAiSignalStoryState(symbol: string, timestamp: number): AiSignalStoryRecord[] {
    const normalizedSymbol = normalizeSymbol(symbol);
    const state = this.aiSignalStoryState.get(normalizedSymbol) ?? [];
    const pruned = pruneAiSignalStoryRecords(state, timestamp, this.postingPolicySettings);
    this.aiSignalStoryState.set(normalizedSymbol, pruned);
    return pruned;
  }

  private reserveAiSignalStory(symbol: string, timestamp: number, storyKey: string): AiSignalStoryRecord[] {
    const normalizedSymbol = normalizeSymbol(symbol);
    const previous = [...this.pruneAiSignalStoryState(normalizedSymbol, timestamp)];
    this.aiSignalStoryState.set(normalizedSymbol, [
      ...previous,
      {
        storyKey,
        reservedAt: timestamp,
      },
    ]);
    return previous;
  }

  private async maybePostSignalCommentaryWithAI(params: {
    threadId: string;
    alert: IntelligentAlert;
    deterministicPayload: AlertPayload;
  }): Promise<void> {
    const aiCommentaryService = this.options.aiCommentaryService;
    if (!aiCommentaryService) {
      return;
    }

    const storyKey = buildAiSignalStoryKey({
      symbol: params.alert.symbol,
      eventType: params.alert.event.eventType,
      level: params.alert.event.level,
      title: params.deterministicPayload.title,
    });
    const recentAiStories = this.pruneAiSignalStoryState(params.alert.symbol, params.alert.event.timestamp);
    const aiDecision = decideAiSignalPost({
      records: recentAiStories,
      symbolAiRecords: recentAiStories,
      timestamp: params.alert.event.timestamp,
      storyKey,
      severity: params.alert.severity,
      confidence: params.alert.confidence,
      score: params.alert.score,
      settings: this.postingPolicySettings,
    });
    if (!aiDecision.shouldPost) {
      return;
    }

    if (
      !this.shouldAllowOptionalLivePost({
        symbol: params.alert.symbol,
        timestamp: params.alert.event.timestamp,
        kind: "recap",
        majorChange: false,
        eventType: params.alert.event.eventType,
      }) ||
      !this.shouldAllowNarrationBurst({
        symbol: params.alert.symbol,
        timestamp: params.alert.event.timestamp,
        kind: "recap",
        eventType: params.alert.event.eventType,
      })
    ) {
      return;
    }

    const previousAiState = this.reserveAiSignalStory(
      params.alert.symbol,
      params.alert.event.timestamp,
      storyKey,
    );
    this.recordNarrationAttempt({
      symbol: params.alert.symbol,
      timestamp: params.alert.event.timestamp,
      kind: "recap",
      eventType: params.alert.event.eventType,
    });

    try {
      const operatorNote = this.watchlistStore.getEntry(params.alert.symbol)?.note;
      const commentary = await aiCommentaryService.explainSignal({
        symbol: params.alert.symbol,
        title: params.deterministicPayload.title,
        deterministicBody: this.buildAiSignalCommentaryBody(params.deterministicPayload),
        eventType: params.alert.event.eventType,
        severity: params.alert.severity,
        confidence: params.alert.confidence,
        score: params.alert.score,
        operatorNote,
        metadata: this.buildAiSignalCommentaryMetadata(params.deterministicPayload),
      });

      if (!commentary?.text) {
        return;
      }

      const commentaryLagMs = Date.now() - params.alert.event.timestamp;
      if (
        isEpochTimestamp(params.alert.event.timestamp) &&
        commentaryLagMs > AI_SIGNAL_COMMENTARY_MAX_DELIVERY_LAG_MS
      ) {
        this.aiSignalStoryState.set(normalizeSymbol(params.alert.symbol), previousAiState);
        this.emitLifecycle("ai_commentary_suppressed", {
          symbol: params.alert.symbol,
          threadId: params.threadId,
          details: {
            commentaryType: "intelligent_alert",
            eventType: params.alert.event.eventType,
            reason: "stale_ai_commentary",
            lagMs: commentaryLagMs,
          },
        });
        return;
      }

      this.aiCommentaryGeneratedCount += 1;
      this.lastAiCommentaryGeneratedAt = Date.now();
      this.lastAiCommentaryGeneratedSymbol = params.alert.symbol;
      this.lastAiCommentaryGeneratedModel = commentary.model;
      this.emitLifecycle("ai_commentary_generated", {
        symbol: params.alert.symbol,
        threadId: params.threadId,
        details: {
          model: commentary.model,
          commentaryType: "intelligent_alert",
          eventType: params.alert.event.eventType,
        },
      });

      const currentEntry = this.watchlistStore.getEntry(params.alert.symbol);
      if (!currentEntry?.active || currentEntry.discordThreadId !== params.threadId) {
        return;
      }

      const signalCategory = routeMessageKindToSignalCategory({
        messageKind: "ai_signal_commentary",
        eventType: params.alert.event.eventType,
      }).primaryCategory;

      await this.options.discordAlertRouter.routeAlert(params.threadId, {
        title: `${params.alert.symbol} setup read`,
        body: commentary.text,
        event: params.alert.event,
        symbol: params.alert.symbol,
        timestamp: params.alert.event.timestamp,
        metadata: {
          eventType: params.alert.event.eventType,
          messageKind: "ai_signal_commentary",
          signalCategory,
          signalCategoryLiveEnabled: isSignalCategoryLiveEnabled(signalCategory),
          supportingSignalCategories: [resolvePrimarySignalCategoryForAlert(params.alert)],
          severity: params.alert.severity,
          confidence: params.alert.confidence,
          score: params.alert.score,
          targetPrice: params.alert.event.level,
          aiGenerated: true,
          suppressEmbeds: true,
        },
      });

      this.recordLiveThreadPost({
        symbol: params.alert.symbol,
        timestamp: params.alert.event.timestamp,
        kind: "ai_signal_commentary",
        critical: false,
        eventType: params.alert.event.eventType,
        whyPosted: "AI commentary posted after deterministic alert",
      });
    } catch (error) {
      this.aiSignalStoryState.set(normalizeSymbol(params.alert.symbol), previousAiState);
      const message = error instanceof Error ? error.message : String(error);
      this.aiCommentaryFailedCount += 1;
      this.lastAiCommentaryFailedAt = Date.now();
      this.lastAiCommentaryFailedSymbol = params.alert.symbol;
      this.lastAiCommentaryFailureMessage = message;
      this.emitLifecycle("ai_commentary_failed", {
        symbol: params.alert.symbol,
        threadId: params.threadId,
        details: {
          error: message,
          commentaryType: "intelligent_alert",
          eventType: params.alert.event.eventType,
        },
      });
      console.error(`[ManualWatchlistRuntimeManager] Failed to build AI signal commentary: ${message}`);
    }
  }

  private async maybeBuildRecapBodyWithAI(params: {
    symbol: string;
    deterministicBody: string;
    snapshot: ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): Promise<{
    body: string;
    aiGenerated: boolean;
  }> {
    const aiCommentaryService = this.options.aiCommentaryService;
    if (!aiCommentaryService) {
      return {
        body: params.deterministicBody,
        aiGenerated: false,
      };
    }

    try {
      const operatorNote = this.watchlistStore.getEntry(params.symbol)?.note;
      const commentary = await aiCommentaryService.summarizeSymbolThread({
        symbol: params.symbol,
        deterministicRecap: params.deterministicBody,
        operatorNote,
        topOpportunity: (params.snapshot.top ?? []).find((opportunity) => opportunity.symbol === params.symbol) ?? null,
        latestProgress: params.progressUpdate ?? null,
        latestEvaluation: params.evaluation ?? null,
      });

      if (!commentary?.text) {
        return {
          body: params.deterministicBody,
          aiGenerated: false,
        };
      }

      this.aiCommentaryGeneratedCount += 1;
      this.lastAiCommentaryGeneratedAt = Date.now();
      this.lastAiCommentaryGeneratedSymbol = params.symbol;
      this.lastAiCommentaryGeneratedModel = commentary.model;
      this.emitLifecycle("ai_commentary_generated", {
        symbol: params.symbol,
        details: {
          model: commentary.model,
          commentaryType: "symbol_thread_recap",
        },
      });

      return {
        body: `${params.deterministicBody}\n\n${commentary.text}`,
        aiGenerated: true,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.aiCommentaryFailedCount += 1;
      this.lastAiCommentaryFailedAt = Date.now();
      this.lastAiCommentaryFailedSymbol = params.symbol;
      this.lastAiCommentaryFailureMessage = message;
      this.emitLifecycle("ai_commentary_failed", {
        symbol: params.symbol,
        details: {
          error: message,
          commentaryType: "symbol_thread_recap",
        },
      });
      console.error(`[ManualWatchlistRuntimeManager] Failed to build AI recap commentary: ${message}`);
      return {
        body: params.deterministicBody,
        aiGenerated: false,
      };
    }
  }

  private maybePostSymbolRecap(params: {
    symbol: string;
    timestamp: number;
    snapshot: ReturnType<OpportunityRuntimeController["processMonitoringEvent"]>;
    interpretation?: OpportunityInterpretation;
    progressUpdate?: OpportunityProgressUpdate;
    evaluation?: EvaluatedOpportunity;
  }): void {
    const entry = this.watchlistStore.getEntry(params.symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return;
    }

    if (
      this.hasRecentLiveThreadPost({
        symbol: params.symbol,
        timestamp: params.timestamp,
        critical: true,
        withinMs: RECAP_AFTER_STORY_MIN_GAP_MS,
      })
    ) {
      return;
    }

    if (
      this.pruneStoryCriticalState(params.symbol, params.timestamp).some(
        (entry) => params.timestamp - entry.timestamp >= 0 && params.timestamp - entry.timestamp < RECAP_AFTER_STORY_MIN_GAP_MS,
      )
    ) {
      return;
    }

    if (
      this.hasRecentLiveThreadPost({
        symbol: params.symbol,
        timestamp: params.timestamp,
        kinds: ["ai_signal_commentary"],
        critical: false,
        withinMs: AI_SIGNAL_COMMENTARY_COOLDOWN_MS,
      })
    ) {
      return;
    }

    const deterministicBody = this.buildSymbolRecapBody(params);
    if (!deterministicBody) {
      return;
    }

    if (!this.hasMeaningfulRecapCatalyst(params)) {
      return;
    }

    const signature = this.buildRecapSignature(params);
    const recapState = this.recapState.get(params.symbol) ?? {
      lastSignature: null,
      lastPostedAt: null,
      lastAiBody: null,
    };
    const recentlyPosted =
      recapState.lastPostedAt !== null &&
      params.timestamp - recapState.lastPostedAt < this.recapCooldownMs();

    if (recentlyPosted && recapState.lastSignature === signature) {
      return;
    }

    if (
      recentlyPosted &&
      !this.maybeBypassRecapCooldown({
        interpretation: params.interpretation,
        progressUpdate: params.progressUpdate,
        evaluation: params.evaluation,
      })
    ) {
      return;
    }

    if (
      !this.shouldAllowOptionalLivePost({
        symbol: params.symbol,
        timestamp: params.timestamp,
        kind: "recap",
        majorChange: this.maybeBypassRecapCooldown({
          interpretation: params.interpretation,
          progressUpdate: params.progressUpdate,
          evaluation: params.evaluation,
        }),
        eventType:
          params.evaluation?.eventType ??
          params.progressUpdate?.eventType ??
          params.interpretation?.eventType ??
          null,
      })
    ) {
      return;
    }

    if (
      !this.shouldAllowNarrationBurst({
        symbol: params.symbol,
        timestamp: params.timestamp,
        kind: "recap",
        eventType:
          params.evaluation?.eventType ??
          params.progressUpdate?.eventType ??
          params.interpretation?.eventType ??
          null,
      })
    ) {
      return;
    }

    this.recordNarrationAttempt({
      symbol: params.symbol,
      timestamp: params.timestamp,
      kind: "recap",
      eventType:
        params.evaluation?.eventType ??
        params.progressUpdate?.eventType ??
        params.interpretation?.eventType ??
        null,
    });

    void this.maybeBuildRecapBodyWithAI({
      symbol: params.symbol,
      deterministicBody,
      snapshot: params.snapshot,
      progressUpdate: params.progressUpdate,
      evaluation: params.evaluation,
    }).then(({ body, aiGenerated }) => {
      const payload = formatSymbolRecapAsPayload({
        symbol: params.symbol,
        timestamp: params.timestamp,
        body,
        aiGenerated,
      });

      void this.options.discordAlertRouter
        .routeAlert(entry.discordThreadId!, payload)
        .then(() => {
        this.recapState.set(params.symbol, {
          lastSignature: signature,
          lastPostedAt: params.timestamp,
          lastAiBody: aiGenerated ? body : null,
        });
        this.recordLiveThreadPost({
          symbol: params.symbol,
          timestamp: params.timestamp,
          kind: "recap",
          critical: false,
          eventType:
            params.evaluation?.eventType ??
            params.progressUpdate?.eventType ??
            params.interpretation?.eventType ??
            null,
          whyPosted: payload.metadata?.whyPosted ?? null,
        });
        this.clearDeliveryFailure(params.symbol, params.timestamp);
        this.emitLifecycle("recap_posted", {
            symbol: params.symbol,
            threadId: entry.discordThreadId,
            details: {
              aiGenerated,
            },
          });
        })
        .catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          this.emitLifecycle("recap_post_failed", {
            symbol: params.symbol,
            threadId: entry.discordThreadId,
            details: {
              error: message,
            },
          });
          this.recordDeliveryFailure(params.symbol, params.timestamp, message);
          console.error(`[ManualWatchlistRuntimeManager] Failed to route symbol recap: ${message}`);
        });
    });
  }

  private async ensureLevelsForActiveEntries(
    entries: WatchlistEntry[],
    options: { seedMissingLevels?: boolean } = {},
  ): Promise<WatchlistEntry[]> {
    const startableEntries: WatchlistEntry[] = [];
    const seedMissingLevels = options.seedMissingLevels ?? true;

    for (const entry of entries) {
      const currentEntry = this.watchlistStore.getEntry(entry.symbol);
      if (!currentEntry?.active) {
        continue;
      }

      if (
        currentEntry.lifecycle === "activation_failed" ||
        currentEntry.lifecycle === "activating" ||
        currentEntry.lifecycle === "restoring"
      ) {
        continue;
      }

      if (!this.options.levelStore.getLevels(currentEntry.symbol)) {
        if (!seedMissingLevels) {
          continue;
        }

        this.watchlistStore.patchEntry(currentEntry.symbol, {
          lifecycle: "refresh_pending",
          refreshPending: true,
        });

        try {
          await this.seedLevelsForSymbol(currentEntry.symbol);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error(
            `[ManualWatchlistRuntimeManager] Failed to seed levels for ${currentEntry.symbol} during monitoring restart: ${message}`,
          );
          continue;
        }
      }

      const refreshedEntry = this.watchlistStore.getEntry(currentEntry.symbol);
      if (refreshedEntry?.active && refreshedEntry.lifecycle !== "activating") {
        startableEntries.push(refreshedEntry);
      }
    }

    return startableEntries;
  }

  private marketStructureSnapshotCoverageScore(snapshot: RuntimeMarketStructureSnapshot | null | undefined): number {
    if (!snapshot) {
      return 0;
    }

    let score = 0;
    if (snapshot.timeframes?.["4h"]?.formal) score += 40;
    if (snapshot.timeframes?.["4h"]?.stable) score += 20;
    if (snapshot.timeframes?.["5m"]?.formal) score += 12;
    if (snapshot.timeframes?.["5m"]?.stable) score += 8;
    if (snapshot.formal) score += 4;
    if (snapshot.stable) score += 2;
    return score;
  }

  private getMarketStructureSnapshot(symbol: string): RuntimeMarketStructureSnapshot | null {
    const monitor = this.options.monitor as WatchlistMonitor & {
      getMarketStructureSnapshot?: (symbolInput: string) => RuntimeMarketStructureSnapshot | null;
    };

    if (typeof monitor.getMarketStructureSnapshot !== "function") {
      return null;
    }

    return monitor.getMarketStructureSnapshot(symbol);
  }

  private resolveMarketStructureStoryDecision(
    symbol: string,
    timestamp: number,
  ): MarketStructureStoryDecision {
    this.recordExpiredMarketStructureStories(symbol, timestamp);
    return this.marketStructureStoryMemory.decide(
      symbol,
      timestamp,
      this.getMarketStructureSnapshot(symbol),
    );
  }

  private captureFreshMarketStructureStory(symbol: string, timestamp: number): string[] {
    this.recordExpiredMarketStructureStories(symbol, timestamp);
    const snapshot = this.getMarketStructureSnapshot(symbol);
    const capturedKeys = this.marketStructureStoryMemory.capture(
      symbol,
      timestamp,
      snapshot,
    );
    if (capturedKeys.length > 0) {
      this.persistMarketStructureStoryMemory();
    }
    const freshBosChochKeys = getFreshFormalBosChochMarketStructureStoryKeys(snapshot);
    return capturedKeys.filter((key) => freshBosChochKeys.includes(key));
  }

  private recordExpiredMarketStructureStories(symbol: string, timestamp: number): void {
    const expired = this.marketStructureStoryMemory.consumeExpired(symbol, timestamp);
    if (expired.length > 0) {
      this.persistMarketStructureStoryMemory();
    }
    for (const story of expired) {
      this.emitLifecycle("market_structure_story_expired", {
        symbol,
        details: {
          storyKey: story.key,
          capturedAt: story.capturedAt,
          expiresAt: story.expiresAt,
          expiredAt: story.expiredAt,
        },
      });
    }
  }

  private marketStructureStoryKeysForPayload(
    payload: AlertPayload,
    decision?: MarketStructureStoryDecision,
  ): string[] {
    if (
      payload.metadata?.marketStructureStoryVisible !== true &&
      decision?.includeStory !== true
    ) {
      return [];
    }

    const snapshotKeys = getMaterialMarketStructureStoryKeys(
      payload.metadata?.runtimeMarketStructure ?? decision?.snapshot ?? null,
    );
    if (decision?.keys && decision.keys.length > 0) {
      const selectedKeys = snapshotKeys.filter((key) => decision.keys.includes(key));
      return selectedKeys.length > 0 ? selectedKeys : decision.keys;
    }

    return snapshotKeys;
  }

  private annotateMarketStructureStoryPayload(
    payload: AlertPayload,
    decision: MarketStructureStoryDecision,
    source: string,
  ): void {
    payload.metadata = {
      ...payload.metadata,
      marketStructureStoryReason: decision.reason,
      marketStructureStoryKeys: this.marketStructureStoryKeysForPayload(payload, decision),
      marketStructureStorySource: source,
    };
  }

  private markMarketStructureStoryPosted(
    symbol: string,
    timestamp: number,
    payload: AlertPayload,
    decision?: MarketStructureStoryDecision,
  ): void {
    if (payload.metadata?.marketStructureStoryVisible !== true) {
      return;
    }

    const postedKeys = this.marketStructureStoryMemory.markPosted(
      symbol,
      timestamp,
      payload.metadata.runtimeMarketStructure ?? decision?.snapshot ?? null,
      payload.metadata.marketStructureStoryKeys,
    );
    if (postedKeys.length > 0) {
      this.persistMarketStructureStoryMemory();
    }
  }

  private reserveMarketStructureStoryCarrier(symbolInput: string, keysInput: string[] | undefined): () => void {
    const keys = keysInput?.filter((key) => key.trim().length > 0) ?? [];
    if (keys.length === 0) {
      return () => undefined;
    }

    const symbol = normalizeSymbol(symbolInput);
    const inFlight = this.marketStructureCarrierInFlightKeys.get(symbol) ?? new Set<string>();
    keys.forEach((key) => inFlight.add(key));
    this.marketStructureCarrierInFlightKeys.set(symbol, inFlight);

    return () => {
      const current = this.marketStructureCarrierInFlightKeys.get(symbol);
      if (!current) {
        return;
      }

      keys.forEach((key) => current.delete(key));
      if (current.size === 0) {
        this.marketStructureCarrierInFlightKeys.delete(symbol);
      }
    };
  }

  private hasMarketStructureCarrierInFlight(symbolInput: string, keys: string[]): boolean {
    const inFlight = this.marketStructureCarrierInFlightKeys.get(normalizeSymbol(symbolInput));
    if (!inFlight) {
      return false;
    }

    return keys.some((key) => inFlight.has(key));
  }

  private clearPendingMarketStructureStandalonePost(symbolInput: string): void {
    const symbol = normalizeSymbol(symbolInput);
    const pending = this.pendingMarketStructureStandalonePosts.get(symbol);
    if (!pending) {
      return;
    }

    clearTimeout(pending);
    this.pendingMarketStructureStandalonePosts.delete(symbol);
  }

  private marketStructureStandalonePostDelayMs(): number {
    return this.marketStructureStandalonePostMode === "testing"
      ? MARKET_STRUCTURE_STANDALONE_TESTING_POST_DELAY_MS
      : MARKET_STRUCTURE_STANDALONE_POST_DELAY_MS;
  }

  private marketStructureStandaloneRepeatCooldownMs(): number {
    return this.marketStructureStandalonePostMode === "testing"
      ? MARKET_STRUCTURE_STANDALONE_TESTING_REPEAT_COOLDOWN_MS
      : MARKET_STRUCTURE_STANDALONE_REPEAT_COOLDOWN_MS;
  }

  private scheduleStandaloneMarketStructurePost(
    symbolInput: string,
    timestamp: number,
    delayMs?: number,
  ): void {
    if (this.marketStructureStandalonePostMode === "off") {
      return;
    }

    const symbol = normalizeSymbol(symbolInput);
    if (this.pendingMarketStructureStandalonePosts.has(symbol)) {
      return;
    }

    const effectiveDelayMs = Math.max(0, delayMs ?? this.marketStructureStandalonePostDelayMs());
    const timer = setTimeout(() => {
      this.pendingMarketStructureStandalonePosts.delete(symbol);
      void this.maybePostStandaloneMarketStructureUpdate(symbol, timestamp);
    }, effectiveDelayMs);
    timer.unref();
    this.pendingMarketStructureStandalonePosts.set(symbol, timer);
  }

  private maybePostStandaloneMarketStructureUpdate = async (
    symbol: string,
    timestamp: number,
  ): Promise<void> => {
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return;
    }

    if (this.marketStructureStandalonePostMode === "off") {
      this.emitLifecycle("market_structure_post_suppressed", {
        symbol,
        threadId: entry.discordThreadId,
        details: {
          reason: "standalone_mode_off",
        },
      });
      return;
    }

    const decision = this.resolveMarketStructureStoryDecision(symbol, timestamp);
    if (!decision.includeStory || !decision.snapshot) {
      return;
    }

    const freshBosChochKeys = getFreshFormalBosChochMarketStructureStoryKeys(decision.snapshot)
      .filter((key) => decision.keys.length === 0 || decision.keys.includes(key));
    if (freshBosChochKeys.length === 0) {
      return;
    }

    if (this.hasMarketStructureCarrierInFlight(symbol, freshBosChochKeys)) {
      this.scheduleStandaloneMarketStructurePost(
        symbol,
        timestamp,
        MARKET_STRUCTURE_STANDALONE_RETRY_DELAY_MS,
      );
      return;
    }

    if (
      this.shouldYieldOptionalPostToFreshCritical({
        symbol,
        timestamp,
      })
    ) {
      this.scheduleStandaloneMarketStructurePost(
        symbol,
        timestamp,
        MARKET_STRUCTURE_STANDALONE_RETRY_DELAY_MS,
      );
      return;
    }

    if (
      this.hasRecentLiveThreadPost({
        symbol,
        timestamp,
        kinds: ["market_structure_update"],
        critical: false,
        withinMs: this.marketStructureStandaloneRepeatCooldownMs(),
      })
    ) {
      this.emitLifecycle("market_structure_post_suppressed", {
        symbol,
        threadId: entry.discordThreadId,
        details: {
          reason: "standalone_repeat_cooldown",
          storyKeys: freshBosChochKeys.join(","),
          mode: this.marketStructureStandalonePostMode,
        },
      });
      return;
    }

    const payload = formatMarketStructureUpdateAsPayload({
      symbol,
      timestamp,
      marketStructure: decision.snapshot,
      storyReason: decision.reason,
      storyKeys: freshBosChochKeys,
      storySource: "standalone_structure_update",
    });
    if (payload.metadata?.signalCategoryLiveEnabled === false) {
      this.emitLifecycle("market_structure_post_suppressed", {
        symbol,
        threadId: entry.discordThreadId,
        details: {
          reason: "signal_category_not_live",
          signalCategory: payload.metadata.signalCategory ?? null,
        },
      });
      return;
    }

    const releaseCarrier = this.reserveMarketStructureStoryCarrier(symbol, freshBosChochKeys);
    try {
      await this.options.discordAlertRouter.routeAlert(entry.discordThreadId, payload);
      this.recordLiveThreadPost({
        symbol,
        timestamp,
        kind: "market_structure_update",
        critical: false,
        eventType: null,
        whyPosted: payload.metadata?.whyPosted ?? null,
      });
      this.markMarketStructureStoryPosted(symbol, timestamp, payload, decision);
      this.clearDeliveryFailure(symbol, timestamp);
      this.emitLifecycle("market_structure_posted", {
        symbol,
        threadId: entry.discordThreadId,
        details: {
          reason: decision.reason,
          storyKeys: freshBosChochKeys.join(","),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.emitLifecycle("market_structure_post_failed", {
        symbol,
        threadId: entry.discordThreadId,
        details: {
          error: message,
          storyKeys: freshBosChochKeys.join(","),
        },
      });
      this.recordDeliveryFailure(symbol, timestamp, message);
      console.error(`[ManualWatchlistRuntimeManager] Failed to route market structure update: ${message}`);
    } finally {
      releaseCarrier();
    }
  };

  private hydrateEventRuntimeMarketStructure(event: MonitoringEvent): void {
    const storyDecision = this.resolveMarketStructureStoryDecision(event.symbol, event.timestamp);
    const currentSnapshot = storyDecision.snapshot;
    if (!currentSnapshot) {
      return;
    }

    const existingSnapshot = event.eventContext.runtimeMarketStructure;
    if (
      storyDecision.includeStory ||
      this.marketStructureSnapshotCoverageScore(currentSnapshot) >
      this.marketStructureSnapshotCoverageScore(existingSnapshot)
    ) {
      event.eventContext.runtimeMarketStructure = currentSnapshot;
    }
  }

  private handleMonitoringEvent = (event: MonitoringEvent): void => {
    const entry = this.watchlistStore.getEntry(event.symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return;
    }

    this.hydrateEventRuntimeMarketStructure(event);

    const supersedesLevelTouch =
      event.eventType === "breakout" ||
      event.eventType === "breakdown" ||
      event.eventType === "reclaim" ||
      event.eventType === "fake_breakout" ||
      event.eventType === "fake_breakdown" ||
      event.eventType === "rejection";
    if (supersedesLevelTouch && this.cancelPendingLevelTouchAlert(event.symbol)) {
      this.emitLifecycle("alert_suppressed", {
        symbol: event.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: "level_touch",
          reason: "superseded_by_resolution",
        },
      });
    }

    const levels = this.options.levelStore.getLevels(event.symbol);
    const alertResult = this.alertIntelligenceEngine.processEvent(event, levels);
    if (alertResult.formatted) {
      const marketStructureStoryDecision = this.resolveMarketStructureStoryDecision(
        event.symbol,
        event.timestamp,
      );
      if (marketStructureStoryDecision.snapshot) {
        alertResult.rawAlert.event.eventContext.runtimeMarketStructure =
          marketStructureStoryDecision.snapshot;
      }
      const alert = formatIntelligentAlertAsPayload(alertResult.rawAlert, {
        marketStructureStoryVisibility: marketStructureStoryDecision.includeStory
          ? "always"
          : "metadata_only",
        marketStructureStoryKeys: marketStructureStoryDecision.keys,
      });
      alert.metadata = {
        ...alert.metadata,
        postingFamily: alertResult.delivery.family,
        postingDecisionReason: alertResult.delivery.reason,
      };
      this.annotateMarketStructureStoryPayload(
        alert,
        marketStructureStoryDecision,
        "intelligent_alert",
      );
      const postAlert = (): void => {
        const alertPostDecision = this.shouldPostIntelligentAlert(alertResult.rawAlert);
        if (!alertPostDecision.shouldPost) {
          this.emitLifecycle("alert_suppressed", {
            symbol: event.symbol,
            threadId: entry.discordThreadId,
            details: {
              eventType: event.eventType,
              level: alertResult.rawAlert.event.level,
              triggerPrice: alertResult.rawAlert.event.triggerPrice,
              zoneKind: alertResult.rawAlert.event.zoneKind,
              severity: alertResult.rawAlert.severity,
              confidence: alertResult.rawAlert.confidence,
              score: alertResult.rawAlert.score,
              reason: alertPostDecision.reason,
              whyNotPosted: alertPostDecision.reason,
              tradeStoryState: alertResult.rawAlert.event.eventContext.tradeStoryState ?? null,
              rangeBoxLabel: alertResult.rawAlert.event.eventContext.rangeBox?.label ?? null,
              acceptanceLabel: alertResult.rawAlert.event.eventContext.acceptance?.label ?? null,
              behaviorBudgetLabel: alertResult.rawAlert.event.eventContext.behaviorBudget?.label ?? null,
              primaryTradeAreaLocked: alertResult.rawAlert.event.eventContext.primaryTradeArea?.locked ?? null,
              primaryTradeAreaEscapeSide: alertResult.rawAlert.event.eventContext.primaryTradeArea?.escapeSide ?? null,
            },
          });
          return;
        }

        const criticalMajorChange =
          event.eventType === "breakout" ||
          event.eventType === "breakdown" ||
          event.eventType === "reclaim" ||
          alertResult.rawAlert.severity === "critical" ||
          (alertResult.rawAlert.severity === "high" && alertResult.rawAlert.confidence === "high");
        if (
          !this.shouldAllowCriticalLivePost({
            symbol: event.symbol,
            timestamp: event.timestamp,
            kind: "intelligent_alert",
            eventType: event.eventType,
            majorChange: criticalMajorChange,
          })
        ) {
          this.emitLifecycle("alert_suppressed", {
            symbol: event.symbol,
            threadId: entry.discordThreadId,
            details: {
              eventType: event.eventType,
              level: alertResult.rawAlert.event.level,
              triggerPrice: alertResult.rawAlert.event.triggerPrice,
              zoneKind: alertResult.rawAlert.event.zoneKind,
              severity: alertResult.rawAlert.severity,
              confidence: alertResult.rawAlert.confidence,
              score: alertResult.rawAlert.score,
              reason: "critical_burst_governor",
              whyNotPosted: "critical_burst_governor",
              tradeStoryState: alertResult.rawAlert.event.eventContext.tradeStoryState ?? null,
              rangeBoxLabel: alertResult.rawAlert.event.eventContext.rangeBox?.label ?? null,
              acceptanceLabel: alertResult.rawAlert.event.eventContext.acceptance?.label ?? null,
              behaviorBudgetLabel: alertResult.rawAlert.event.eventContext.behaviorBudget?.label ?? null,
              primaryTradeAreaLocked: alertResult.rawAlert.event.eventContext.primaryTradeArea?.locked ?? null,
              primaryTradeAreaEscapeSide: alertResult.rawAlert.event.eventContext.primaryTradeArea?.escapeSide ?? null,
            },
          });
          return;
        }

        const alertPhaseDecision = this.shouldPostThreadStoryPhase({
          symbol: alertResult.rawAlert.symbol,
          timestamp: alertResult.rawAlert.event.timestamp,
          eventType: alertResult.rawAlert.event.eventType,
          level: alertResult.rawAlert.event.level,
          triggerPrice: alertResult.rawAlert.event.triggerPrice,
          practicalStructureState: alertResult.rawAlert.event.eventContext.tradeStructure?.state,
          practicalZoneKey: alertResult.rawAlert.event.eventContext.tradeStructure?.practicalZoneKey,
          practicalStructureMaterialChange: alertResult.rawAlert.event.eventContext.tradeStructure?.isMaterialStateChange,
          zoneKind: alertResult.rawAlert.event.zoneKind,
          majorChange: criticalMajorChange,
        });
        if (!alertPhaseDecision.shouldPost) {
          this.emitLifecycle("alert_suppressed", {
            symbol: event.symbol,
            threadId: entry.discordThreadId,
            details: {
              eventType: event.eventType,
              level: alertResult.rawAlert.event.level,
              triggerPrice: alertResult.rawAlert.event.triggerPrice,
              zoneKind: alertResult.rawAlert.event.zoneKind,
              severity: alertResult.rawAlert.severity,
              confidence: alertResult.rawAlert.confidence,
              score: alertResult.rawAlert.score,
              reason: `phase_${alertPhaseDecision.reason}`,
              whyNotPosted: `phase_${alertPhaseDecision.reason}`,
              tradeStoryState: alertResult.rawAlert.event.eventContext.tradeStoryState ?? null,
              rangeBoxLabel: alertResult.rawAlert.event.eventContext.rangeBox?.label ?? null,
              acceptanceLabel: alertResult.rawAlert.event.eventContext.acceptance?.label ?? null,
              behaviorBudgetLabel: alertResult.rawAlert.event.eventContext.behaviorBudget?.label ?? null,
              primaryTradeAreaLocked: alertResult.rawAlert.event.eventContext.primaryTradeArea?.locked ?? null,
              primaryTradeAreaEscapeSide: alertResult.rawAlert.event.eventContext.primaryTradeArea?.escapeSide ?? null,
            },
          });
          return;
        }

        const previousIntelligentAlertPostState = this.reserveIntelligentAlertPost(alertResult.rawAlert);
        const previousThreadStoryPhaseState = this.reserveThreadStoryPhase({
          symbol: alertResult.rawAlert.symbol,
          record: alertPhaseDecision.record,
        });
        this.recordStoryCriticalAttempt({
          symbol: event.symbol,
          timestamp: event.timestamp,
          kind: "intelligent_alert",
        });
        const releaseMarketStructureCarrier = this.reserveMarketStructureStoryCarrier(
          event.symbol,
          alert.metadata?.marketStructureStoryKeys,
        );
        void this.options.discordAlertRouter
          .routeAlert(entry.discordThreadId!, alert)
          .then(() => {
            this.recordDominantLevelStory({
              symbol: event.symbol,
              level: alertResult.rawAlert.event.level,
              eventType: event.eventType,
              timestamp: event.timestamp,
            });
            if (
              this.cancelPendingFastLevelClearIfSameStory({
                symbol: event.symbol,
                eventType: event.eventType,
                level: alertResult.rawAlert.event.level,
              })
            ) {
              this.emitLifecycle("alert_suppressed", {
                symbol: event.symbol,
                threadId: entry.discordThreadId,
                details: {
                  eventType: "level_clear_update",
                  reason: "superseded_by_full_alert",
                },
              });
            }
            this.recordLiveThreadPost({
              symbol: event.symbol,
              timestamp: event.timestamp,
              kind: "intelligent_alert",
              critical: true,
              eventType: event.eventType,
              whyPosted: alert.metadata?.whyPosted ?? alertResult.delivery.reason,
              tradeStoryState: alertResult.rawAlert.event.eventContext.tradeStoryState,
              triggerPrice: alertResult.rawAlert.event.triggerPrice,
            });
            this.markMarketStructureStoryPosted(
              event.symbol,
              event.timestamp,
              alert,
              marketStructureStoryDecision,
            );
            this.clearDeliveryFailure(event.symbol, event.timestamp);
            this.emitLifecycle("alert_posted", {
              symbol: event.symbol,
              threadId: entry.discordThreadId,
              details: {
                eventType: event.eventType,
                severity: alertResult.rawAlert.severity,
                confidence: alertResult.rawAlert.confidence,
                score: alertResult.rawAlert.score,
                family: alertResult.delivery.family ?? null,
                reason: alertResult.delivery.reason,
                clearanceLabel: alertResult.rawAlert.nextBarrier?.clearanceLabel ?? null,
                barrierClutterLabel: alertResult.rawAlert.nextBarrier?.clutterLabel ?? null,
                nearbyBarrierCount: alertResult.rawAlert.nextBarrier?.nearbyBarrierCount ?? null,
                nextBarrierSide: alertResult.rawAlert.nextBarrier?.side ?? null,
                nextBarrierDistancePct: alertResult.rawAlert.nextBarrier?.distancePct ?? null,
                tacticalRead: alertResult.rawAlert.tacticalRead ?? null,
                pathQualityLabel: alertResult.rawAlert.pathQuality?.label ?? null,
                pathConstraintScore: alertResult.rawAlert.pathQuality?.pathConstraintScore ?? null,
                pathWindowDistancePct: alertResult.rawAlert.pathQuality?.pathWindowDistancePct ?? null,
                dipBuyQualityLabel: alertResult.rawAlert.dipBuyQuality?.label ?? null,
                exhaustionLabel: alertResult.rawAlert.exhaustion?.label ?? null,
              },
            });
            void this.maybePostSignalCommentaryWithAI({
              threadId: entry.discordThreadId!,
              alert: alertResult.rawAlert,
              deterministicPayload: alert,
            });
          })
          .catch((error) => {
            const message = error instanceof Error ? error.message : String(error);
            this.intelligentAlertPostState.set(event.symbol, previousIntelligentAlertPostState);
            this.threadStoryPhaseState.set(event.symbol, previousThreadStoryPhaseState);
            this.emitLifecycle("alert_post_failed", {
              symbol: event.symbol,
              threadId: entry.discordThreadId,
              details: {
                eventType: event.eventType,
                error: message,
              },
            });
            this.recordDeliveryFailure(event.symbol, event.timestamp, message);
            console.error(`[ManualWatchlistRuntimeManager] Failed to route Discord alert: ${message}`);
          })
          .finally(releaseMarketStructureCarrier);
      };

      if (event.eventType === "level_touch") {
        this.cancelPendingLevelTouchAlert(event.symbol);
        if (this.levelTouchSupersedeDelayMs === 0) {
          postAlert();
          return;
        }
        const timer = setTimeout(() => {
          this.pendingLevelTouchAlerts.delete(normalizeSymbol(event.symbol));
          postAlert();
        }, this.levelTouchSupersedeDelayMs);
        timer.unref();
        this.pendingLevelTouchAlerts.set(normalizeSymbol(event.symbol), timer);
      } else {
        postAlert();
      }
    } else {
      this.emitLifecycle("alert_suppressed", {
        symbol: event.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: event.eventType,
          level: alertResult.rawAlert.event.level,
          triggerPrice: alertResult.rawAlert.event.triggerPrice,
          zoneKind: alertResult.rawAlert.event.zoneKind,
          severity: alertResult.rawAlert.severity,
          confidence: alertResult.rawAlert.confidence,
          score: alertResult.rawAlert.score,
          family: alertResult.delivery.family ?? null,
          reason: alertResult.delivery.reason,
          clearanceLabel: alertResult.rawAlert.nextBarrier?.clearanceLabel ?? null,
          barrierClutterLabel: alertResult.rawAlert.nextBarrier?.clutterLabel ?? null,
          nearbyBarrierCount: alertResult.rawAlert.nextBarrier?.nearbyBarrierCount ?? null,
          nextBarrierSide: alertResult.rawAlert.nextBarrier?.side ?? null,
          nextBarrierDistancePct: alertResult.rawAlert.nextBarrier?.distancePct ?? null,
          tacticalRead: alertResult.rawAlert.tacticalRead ?? null,
          pathQualityLabel: alertResult.rawAlert.pathQuality?.label ?? null,
          pathConstraintScore: alertResult.rawAlert.pathQuality?.pathConstraintScore ?? null,
          pathWindowDistancePct: alertResult.rawAlert.pathQuality?.pathWindowDistancePct ?? null,
          dipBuyQualityLabel: alertResult.rawAlert.dipBuyQuality?.label ?? null,
          exhaustionLabel: alertResult.rawAlert.exhaustion?.label ?? null,
          whyNotPosted: alertResult.delivery.reason,
          tradeStoryState: alertResult.rawAlert.event.eventContext.tradeStoryState ?? null,
          rangeBoxLabel: alertResult.rawAlert.event.eventContext.rangeBox?.label ?? null,
          acceptanceLabel: alertResult.rawAlert.event.eventContext.acceptance?.label ?? null,
          behaviorBudgetLabel: alertResult.rawAlert.event.eventContext.behaviorBudget?.label ?? null,
          primaryTradeAreaLocked: alertResult.rawAlert.event.eventContext.primaryTradeArea?.locked ?? null,
          primaryTradeAreaEscapeSide: alertResult.rawAlert.event.eventContext.primaryTradeArea?.escapeSide ?? null,
        },
      });
    }

    const snapshot = this.options.opportunityRuntimeController.processMonitoringEvent(event);
    this.emitTraderFacingInterpretations(snapshot.interpretations, {
      freshCriticalPosted: Boolean(alertResult.formatted),
      matchingEvent: event,
    });
    if (snapshot.newOpportunity && this.options.opportunityDiagnosticsEnabled) {
      console.log(JSON.stringify(
        buildOpportunityDiagnosticsLogEntry("opportunity_snapshot", snapshot, {
          symbol: event.symbol,
          timestamp: event.timestamp,
        }),
      ));
    }
    this.maybePostSymbolRecap({
      symbol: event.symbol,
      timestamp: event.timestamp,
      snapshot,
      interpretation: (snapshot.interpretations ?? []).find((interpretation) => interpretation.symbol === event.symbol),
    });
  };

  private postFollowThroughUpdate(evaluation: EvaluatedOpportunity): boolean {
    const entry = this.watchlistStore.getEntry(evaluation.symbol);
    if (!entry?.active || !entry.discordThreadId) {
      return false;
    }

    if (
      this.shouldSuppressLowerValueLevelStory({
        symbol: evaluation.symbol,
        level: evaluation.entryPrice,
        eventType: evaluation.eventType,
        timestamp: evaluation.evaluatedAt,
        label: evaluation.followThroughLabel,
      })
    ) {
      this.emitLifecycle("alert_suppressed", {
        symbol: evaluation.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: evaluation.eventType,
          followThroughLabel: evaluation.followThroughLabel,
          level: evaluation.entryPrice,
          triggerPrice: evaluation.outcomePrice,
          directionalReturnPct: evaluation.directionalReturnPct,
          reason: "lower_value_follow_through_story",
          whyNotPosted: "lower_value_follow_through_story",
        },
      });
      return false;
    }

    const followThroughDecision = this.decideFollowThroughUpdate(evaluation);
    if (!followThroughDecision.shouldPost) {
      this.emitLifecycle("alert_suppressed", {
        symbol: evaluation.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: evaluation.eventType,
          followThroughLabel: evaluation.followThroughLabel,
          level: evaluation.entryPrice,
          triggerPrice: evaluation.outcomePrice,
          directionalReturnPct: evaluation.directionalReturnPct,
          reason: followThroughDecision.reason,
          whyNotPosted: followThroughDecision.reason,
        },
      });
      return false;
    }

    const followThroughMajorChange =
      evaluation.followThroughLabel === "failed" ||
      evaluation.followThroughLabel === "strong" ||
      (evaluation.directionalReturnPct !== null &&
        Math.abs(evaluation.directionalReturnPct) >= FOLLOW_THROUGH_MAJOR_MOVE_PCT);
    const phaseDecision = this.shouldPostThreadStoryPhase({
      symbol: evaluation.symbol,
      timestamp: evaluation.evaluatedAt,
      eventType: evaluation.eventType,
      level: evaluation.entryPrice,
      triggerPrice: evaluation.outcomePrice,
      followThroughLabel: evaluation.followThroughLabel,
      practicalStructureMaterialChange: followThroughDecision.reason === "materially_new",
      zoneKind: evaluation.eventType === "breakdown" ? "support" : "resistance",
      majorChange: followThroughMajorChange,
    });
    if (!phaseDecision.shouldPost) {
      this.emitLifecycle("alert_suppressed", {
        symbol: evaluation.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: evaluation.eventType,
          followThroughLabel: evaluation.followThroughLabel,
          reason: `phase_${phaseDecision.reason}`,
        },
      });
      return false;
    }

    if (
      !this.shouldAllowCriticalLivePost({
        symbol: evaluation.symbol,
        timestamp: evaluation.evaluatedAt,
        kind: "follow_through",
        eventType: evaluation.eventType,
        majorChange: followThroughMajorChange,
      })
    ) {
      this.emitLifecycle("alert_suppressed", {
        symbol: evaluation.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: evaluation.eventType,
          followThroughLabel: evaluation.followThroughLabel,
          reason: "critical_burst_governor",
        },
      });
      return false;
    }

    if (
      !this.shouldAllowNarrationBurst({
        symbol: evaluation.symbol,
        timestamp: evaluation.evaluatedAt,
        kind: "follow_through",
        eventType: evaluation.eventType,
      })
    ) {
      return false;
    }

    const previousFollowThroughPostState = this.reserveFollowThroughUpdate(evaluation);
    const previousThreadStoryPhaseState = this.reserveThreadStoryPhase({
      symbol: evaluation.symbol,
      record: phaseDecision.record,
    });
    this.recordNarrationAttempt({
      symbol: evaluation.symbol,
      timestamp: evaluation.evaluatedAt,
      kind: "follow_through",
      eventType: evaluation.eventType,
    });
    this.recordStoryCriticalAttempt({
      symbol: evaluation.symbol,
      timestamp: evaluation.evaluatedAt,
      kind: "follow_through",
    });
    this.recordDominantLevelStory({
      symbol: evaluation.symbol,
      level: evaluation.entryPrice,
      eventType: evaluation.eventType,
      timestamp: evaluation.evaluatedAt,
      label: evaluation.followThroughLabel,
    });

    const followThrough = deriveTraderFollowThroughContext({
      eventType: evaluation.eventType,
      returnPct: evaluation.returnPct,
      directionalReturnPct: evaluation.directionalReturnPct,
      followThroughLabel: evaluation.followThroughLabel,
    });
    const marketStructureStoryDecision = this.resolveMarketStructureStoryDecision(
      evaluation.symbol,
      evaluation.evaluatedAt,
    );
    const payload = formatFollowThroughUpdateAsPayload({
      symbol: evaluation.symbol,
      timestamp: evaluation.evaluatedAt,
      followThrough,
      entryPrice: evaluation.entryPrice,
      outcomePrice: evaluation.outcomePrice,
      repeatedOutcomeUpdate: followThroughDecision.reason === "materially_new",
      marketStructure: marketStructureStoryDecision.snapshot,
      includeMarketStructureStory: marketStructureStoryDecision.includeStory,
      marketStructureStoryKeys: marketStructureStoryDecision.keys,
    });
    this.annotateMarketStructureStoryPayload(
      payload,
      marketStructureStoryDecision,
      "follow_through",
    );
    if (payload.metadata?.signalCategoryLiveEnabled === false) {
      this.followThroughPostState.set(evaluation.symbol, previousFollowThroughPostState);
      this.threadStoryPhaseState.set(evaluation.symbol, previousThreadStoryPhaseState);
      this.emitLifecycle("alert_suppressed", {
        symbol: evaluation.symbol,
        threadId: entry.discordThreadId,
        details: {
          eventType: evaluation.eventType,
          followThroughLabel: evaluation.followThroughLabel,
          reason: "signal_category_not_live",
          signalCategory: payload.metadata.signalCategory ?? null,
        },
      });
      return false;
    }

    const releaseMarketStructureCarrier = this.reserveMarketStructureStoryCarrier(
      evaluation.symbol,
      payload.metadata?.marketStructureStoryKeys,
    );
    void this.options.discordAlertRouter
      .routeAlert(entry.discordThreadId, payload)
      .then(() => {
        this.recordLiveThreadPost({
          symbol: evaluation.symbol,
          timestamp: evaluation.evaluatedAt,
          kind: "follow_through",
          critical: true,
          eventType: evaluation.eventType,
          whyPosted: payload.metadata?.whyPosted ?? null,
        });
        this.markMarketStructureStoryPosted(
          evaluation.symbol,
          evaluation.evaluatedAt,
          payload,
          marketStructureStoryDecision,
        );
        this.clearDeliveryFailure(evaluation.symbol, evaluation.evaluatedAt);
        this.emitLifecycle("follow_through_posted", {
          symbol: evaluation.symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: evaluation.eventType,
            followThroughLabel: evaluation.followThroughLabel,
            directionalReturnPct: evaluation.directionalReturnPct,
            rawReturnPct: evaluation.returnPct,
          },
        });
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        this.followThroughPostState.set(evaluation.symbol, previousFollowThroughPostState);
        this.threadStoryPhaseState.set(evaluation.symbol, previousThreadStoryPhaseState);
        this.emitLifecycle("follow_through_post_failed", {
          symbol: evaluation.symbol,
          threadId: entry.discordThreadId,
          details: {
            eventType: evaluation.eventType,
            error: message,
          },
        });
        this.recordDeliveryFailure(evaluation.symbol, evaluation.evaluatedAt, message);
        console.error(`[ManualWatchlistRuntimeManager] Failed to route follow-through update: ${message}`);
      })
      .finally(releaseMarketStructureCarrier);

    return true;
  }

  private handlePriceUpdate = (update: LivePriceUpdate): void => {
    const existingPriceTime = this.watchlistStore.getEntry(update.symbol)?.lastPriceUpdateAt;
    if (existingPriceTime !== undefined && update.timestamp < existingPriceTime) return;
    const overnight = this.watchlistStore.getEntry(update.symbol)?.overnightLevelReference;
    const releasedOvernight = overnight && (isFreshDaySessionQuote(overnight, update.timestamp)
      || hasNewerLiveOvernightPrice({ overnightEnabled: this.options.overnightLivePricesEnabled?.() === true,
        referenceCheckedAt: overnight.checkedAt, referenceObservedAt: overnight.observedAt,
        observedAt: update.timestamp, now: this.options.now?.() ?? Date.now() }));
    if (releasedOvernight) {
      this.watchlistStore.patchEntry(update.symbol, { overnightLevelReference: undefined });
      this.persistWatchlist();
    }
    this.lastPriceUpdateAt = update.timestamp;
    this.lastPriceUpdateSymbol = update.symbol;
    const freshStructureKeys = this.captureFreshMarketStructureStory(update.symbol, update.timestamp);
    if (freshStructureKeys.length > 0) {
      this.scheduleStandaloneMarketStructurePost(update.symbol, update.timestamp);
    }
    this.watchlistStore.patchEntry(update.symbol, {
      lastPriceUpdateAt: update.timestamp,
      lastPrice: update.lastPrice,
      operationStatus: "monitoring live price",
    });
    this.crossedPublishedBreakout(update.symbol);
    this.tickerHaltStateBySymbol.set(normalizeSymbol(update.symbol), {
      status: "live",
      reason: null,
      updatedAt: update.timestamp,
    });
    this.ingestLiveTechnicalContextPrice(update);
    this.publishLiveTickerData(update);
    if (releasedOvernight && this.liveWatchlistPublisher && this.options.levelStore.getLevels(update.symbol)) {
      const fresh = buildLiveWatchlistSnapshotPatch(this.buildLevelSnapshotPayload(update.symbol, update.timestamp, update.lastPrice));
      void this.liveWatchlistPublisher.publish({ symbol: update.symbol, updatedAt: update.timestamp, cards: { nearestSupportResistance: fresh.cards.nearestSupportResistance, fullLadder: fresh.cards.fullLadder } }).catch(() => undefined);
    }
    if (
      this.lastPriceUpdatePersistAt === null ||
      update.timestamp - this.lastPriceUpdatePersistAt >= PRICE_UPDATE_PERSIST_INTERVAL_MS
    ) {
      this.persistWatchlist();
      this.lastPriceUpdatePersistAt = update.timestamp;
    }

    this.scheduleFastLevelClear(update);

    void this.maybeRefreshLevelSnapshot(update).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[ManualWatchlistRuntimeManager] Failed to refresh level snapshot: ${message}`);
    }).finally(() => {
      this.scheduleTradersLinkAiRead(update.symbol, false, "automatic");
    });

    const snapshot = this.options.opportunityRuntimeController.processPriceUpdate(update);
    if (!snapshot) {
      return;
    }

    this.emitTraderFacingInterpretations(snapshot.interpretations, {
      suppressPosting: true,
    });
    if (
      this.options.opportunityDiagnosticsEnabled &&
      (
        snapshot.completedEvaluations.length > 0 ||
        snapshot.progressUpdates.length > 0
      )
    ) {
      console.log(JSON.stringify(
        buildOpportunityDiagnosticsLogEntry("evaluation_update", snapshot, {
          symbol: update.symbol,
          timestamp: update.timestamp,
        }),
      ));
    }

    const completedEvaluationKeys = new Set(
      snapshot.completedEvaluations.map((evaluation) => `${evaluation.symbol}:${evaluation.eventType}`),
    );
    for (const evaluation of snapshot.completedEvaluations) {
      this.recordDominantLevelStory({
        symbol: evaluation.symbol,
        level: evaluation.entryPrice,
        eventType: evaluation.eventType,
        timestamp: evaluation.evaluatedAt,
        label: evaluation.followThroughLabel,
      });
    }

    for (const progressUpdate of snapshot.progressUpdates) {
      if (completedEvaluationKeys.has(`${progressUpdate.symbol}:${progressUpdate.eventType}`)) {
        continue;
      }
      if (
        (progressUpdate.eventType === "breakout" || progressUpdate.eventType === "breakdown") &&
        progressUpdate.progressLabel === "stalling" &&
        Math.abs(progressUpdate.directionalReturnPct ?? 0) < MIN_DIRECTIONAL_STATE_UPDATE_PCT
      ) {
        continue;
      }
      if (
        progressUpdate.eventType === "level_touch" &&
        this.hasPendingLevelTouchAlert(progressUpdate.symbol)
      ) {
        continue;
      }

      const followThroughStatePosted = this.postFollowThroughStateUpdate(progressUpdate);
      const continuityUpdate = this.buildContinuityUpdateFromProgress(progressUpdate);
      if (
        continuityUpdate &&
        !followThroughStatePosted &&
        continuityUpdate.continuityType === "failed"
      ) {
        this.postContinuityUpdate(continuityUpdate);
      }
      this.maybePostSymbolRecap({
        symbol: progressUpdate.symbol,
        timestamp: progressUpdate.timestamp,
        snapshot,
        progressUpdate,
        interpretation: (snapshot.interpretations ?? []).find((interpretation) => interpretation.symbol === progressUpdate.symbol),
      });
    }

    for (const evaluation of snapshot.completedEvaluations) {
      this.postFollowThroughUpdate(evaluation);
      this.maybePostSymbolRecap({
        symbol: evaluation.symbol,
        timestamp: evaluation.evaluatedAt,
        snapshot,
        evaluation,
        interpretation: (snapshot.interpretations ?? []).find((interpretation) => interpretation.symbol === evaluation.symbol),
      });
    }
  };

  private async performRestartMonitoring(): Promise<void> {
    await this.options.monitor.stop();
    const activeEntries = this.watchlistStore.getActiveEntries();

    if (activeEntries.length === 0) {
      this.emitLifecycle("monitor_restart_completed", {
        details: {
          activeSymbolCount: 0,
          startableSymbolCount: 0,
        },
      });
      return;
    }

    const startableEntries = await this.ensureLevelsForActiveEntries(activeEntries, {
      seedMissingLevels: true,
    });
    if (startableEntries.length === 0) {
      this.emitLifecycle("monitor_restart_completed", {
        details: {
          activeSymbolCount: activeEntries.length,
          startableSymbolCount: 0,
        },
      });
      return;
    }

    await this.options.monitor.start(
      startableEntries,
      this.handleMonitoringEvent,
      this.handlePriceUpdate,
    );
    this.emitLifecycle("monitor_restart_completed", {
      details: {
        activeSymbolCount: activeEntries.length,
        startableSymbolCount: startableEntries.length,
      },
    });
  }

  private async restartMonitoring(): Promise<void> {
    const restartTask = this.monitoringRestartQueue
      .catch(() => undefined)
      .then(() => this.performRestartMonitoring());
    this.monitoringRestartQueue = restartTask;
    await restartTask;
  }

  private async restartMonitoringForPreparedActivation(entry: WatchlistEntry): Promise<void> {
    const restartTask = this.monitoringRestartQueue
      .catch(() => undefined)
      .then(async () => {
        await this.options.monitor.stop();
        const activeEntries = await this.ensureLevelsForActiveEntries(
          this.watchlistStore.getActiveEntries(),
          { seedMissingLevels: true },
        );
        const preparedEntry: WatchlistEntry = {
          ...entry,
          active: true,
          lifecycle: "active",
          refreshPending: false,
          operationStatus: "monitoring live price",
        };
        const startableEntries = [
          ...activeEntries.filter((candidate) => candidate.symbol !== preparedEntry.symbol),
          preparedEntry,
        ];
        await this.options.monitor.start(
          startableEntries,
          this.handleMonitoringEvent,
          this.handlePriceUpdate,
        );
        this.emitLifecycle("monitor_restart_completed", {
          symbol: preparedEntry.symbol,
          details: {
            activeSymbolCount: activeEntries.length,
            startableSymbolCount: startableEntries.length,
            preparedActivation: true,
          },
        });
      });
    this.monitoringRestartQueue = restartTask;
    await restartTask;
  }

  private async restartMonitoringWithReadyEntriesOnly(): Promise<void> {
    const restartTask = this.monitoringRestartQueue
      .catch(() => undefined)
      .then(async () => {
        await this.options.monitor.stop();
        const activeEntries = this.watchlistStore.getActiveEntries();
        const startableEntries = await this.ensureLevelsForActiveEntries(activeEntries, {
          seedMissingLevels: false,
        });
        if (startableEntries.length === 0) {
          this.emitLifecycle("monitor_restart_completed", {
            details: {
              activeSymbolCount: activeEntries.length,
              startableSymbolCount: 0,
              readyOnly: true,
            },
          });
          return;
        }

        await this.options.monitor.start(
          startableEntries,
          this.handleMonitoringEvent,
          this.handlePriceUpdate,
        );
        this.emitLifecycle("monitor_restart_completed", {
          details: {
            activeSymbolCount: activeEntries.length,
            startableSymbolCount: startableEntries.length,
            readyOnly: true,
          },
        });
      });
    this.monitoringRestartQueue = restartTask;
    await restartTask;
  }

  /** Provider switching waits for data preparation; it never changes review/approval rules. */
  hasActiveMarketDataPreparation(): boolean {
    return this.aiReadInFlight.size > 0 || this.pendingActivations.size > 0;
  }

  async switchLivePriceProvider(provider: LivePriceProvider, transition?: { commit: () => void; rollback: () => void }): Promise<void> {
    const restartTask = this.monitoringRestartQueue
      .catch(() => undefined)
      .then(async () => {
        const activeEntries = this.watchlistStore.getActiveEntries();
        const startableEntries = this.isStarted
          ? await this.ensureLevelsForActiveEntries(activeEntries, {
              seedMissingLevels: false,
            })
          : [];
        await this.options.monitor.stop();
        const previousProvider = this.options.monitor.setLivePriceProvider(provider);
        let transitionStarted = false;
        try {
          if (transition && this.hasActiveMarketDataPreparation()) throw new Error("Market data preparation is running.");
          transitionStarted = Boolean(transition);
          transition?.commit();
          if (!this.isStarted) return;
          if (startableEntries.length === 0) {
            this.emitLifecycle("monitor_restart_completed", {
              details: {
                activeSymbolCount: activeEntries.length,
                startableSymbolCount: 0,
                liveProviderSwitched: true,
                readyOnly: true,
              },
            });
            return;
          }

          await this.options.monitor.start(
            startableEntries,
            this.handleMonitoringEvent,
            this.handlePriceUpdate,
          );
          this.emitLifecycle("monitor_restart_completed", {
            details: {
              activeSymbolCount: activeEntries.length,
              startableSymbolCount: startableEntries.length,
              liveProviderSwitched: true,
              readyOnly: true,
            },
          });
        } catch (error) {
          await provider.stop().catch((stopError) => {
            const message = stopError instanceof Error ? stopError.message : String(stopError);
            console.warn(`[ManualWatchlistRuntimeManager] Failed to stop rejected live provider: ${message}`);
          });
          this.options.monitor.setLivePriceProvider(previousProvider);
          if (transitionStarted) transition?.rollback();
          if (startableEntries.length > 0) {
            try {
              await this.options.monitor.start(
                startableEntries,
                this.handleMonitoringEvent,
                this.handlePriceUpdate,
              );
            } catch (restoreError) {
              const message = restoreError instanceof Error ? restoreError.message : String(restoreError);
              console.error(`[ManualWatchlistRuntimeManager] Failed to restore previous live provider: ${message}`);
            }
          }
          throw error;
        }
      });
    this.monitoringRestartQueue = restartTask;
    if (transition) this.providerProfileTransition = restartTask;
    try { await restartTask; }
    finally { if (this.providerProfileTransition === restartTask) this.providerProfileTransition = null; }
  }

  async start(): Promise<void> {
    if (this.isStarted) {
      return;
    }

    const persistedEntries = this.watchlistStatePersistence.load();
    if (persistedEntries) {
      this.watchlistStore.setEntries(persistedEntries);
    }
    await this.liveWatchlistPublisher?.replayPending?.();
    const orphanedAiReadGenerations = this.watchlistStore
      .getEntries()
      .filter((entry) => entry.pendingTradersLinkAiReadGeneration);
    for (const entry of orphanedAiReadGenerations) {
      const pending = entry.pendingTradersLinkAiReadGeneration!;
      this.recordTradersLinkAiReadRunOutcome({
        symbol: entry.symbol,
        trigger: pending.trigger,
        stage: "startup",
        outcome: "missing",
        generationId: pending.generationId,
        dedupeKey: `startup-interrupted:${pending.generationId}`,
        occurredAt: this.options.now?.() ?? Date.now(),
        reason: "Generation interrupted before publication acknowledgement; provider outcome may be unknown. No automatic replacement requested.",
      });
      this.watchlistStore.patchEntry(entry.symbol, {
        pendingTradersLinkAiReadGeneration: null,
        // Replay has not acknowledged this generation. Clearing its pending
        // marker must not turn a previous paid attempt into a fresh activation.
        // Preserve an existing failure; otherwise require an explicit refresh
        // while automatic follow-ups are OFF, across subsequent restarts too.
        tradersLinkAiReadFailure: entry.tradersLinkAiReadFailure ?? {
          stage: "generation",
          reason: "Previous AI request was interrupted before publication was acknowledged. Use manual refresh for another analysis.",
          trigger: entry.pendingTradersLinkAiReadGeneration!.trigger,
          failedAt: this.options.now?.() ?? Date.now(),
        },
      });
      console.warn(
        `[TradersLinkAiRead] Cleared interrupted ${entry.symbol} generation after the publish outbox was replayed.`,
      );
    }
    if (orphanedAiReadGenerations.length > 0) {
      this.persistWatchlist();
    }

    for (const entry of this.watchlistStore.getEntries()) {
      if (entry.lifecycle !== "activating" && entry.lifecycle !== "activation_failed") {
        continue;
      }
      const interrupted = entry.lifecycle === "activating";
      this.watchlistStore.patchEntry(entry.symbol, {
        active: false,
        lifecycle: "activation_failed",
        refreshPending: false,
        lastError: interrupted
          ? entry.lastError ?? "Activation was interrupted before readiness acknowledgement."
          : entry.lastError,
        operationStatus: interrupted
          ? "activation interrupted; retry required"
          : entry.operationStatus ?? "activation failed",
      });
      this.emitLifecycle("restore_skipped", {
        symbol: entry.symbol,
        threadId: entry.discordThreadId ?? null,
        details: {
          error: interrupted
            ? entry.lastError ?? "Activation was interrupted before readiness acknowledgement."
            : entry.lastError ?? "Activation failed before restart. Retry manually to restore.",
          source: "startup",
        },
      });
    }

    const activeEntries = this.watchlistStore.getActiveEntries();
    this.restoreTradersLinkAiReadRefreshStates(activeEntries);
    if (!this.options.tradersLinkAiReadStartupRefreshEnabled) {
      for (const entry of activeEntries) {
        this.aiReadInitialGenerationSuppressedSymbols.add(entry.symbol);
      }
    }
    for (const entry of activeEntries) {
      if (entry.publicationReview?.required && !this.isWatchlistPublicationApproved({ symbol: entry.symbol, cards: {} })) {
        this.aiReadInitialGenerationSuppressedSymbols.add(entry.symbol);
        this.watchlistStore.patchEntry(entry.symbol, { operationStatus: "private analysis awaiting owner review" });
        continue;
      }
      const thread = await this.options.discordAlertRouter.ensureThread(
        entry.symbol,
        entry.discordThreadId,
      );
      this.emitLifecycle("thread_ready", {
        symbol: entry.symbol,
        threadId: thread.threadId,
        details: {
          reused: thread.reused,
          recovered: thread.recovered,
          created: thread.created,
          source: "startup",
        },
      });
      this.watchlistStore.upsertManualEntry({
        symbol: entry.symbol,
        note: entry.note,
        discordThreadId: thread.threadId,
        active: true,
        lifecycle: "restoring",
        activatedAt: entry.lifecycle === "activating" ? Date.now() : entry.activatedAt ?? Date.now(),
        refreshPending: true,
        operationStatus: "validating Discord thread",
      });
      this.emitLifecycle("restore_started", {
        symbol: entry.symbol,
        threadId: thread.threadId,
      });
    }

    this.isStarted = true;
    // Restore company cards for already-published review-mode entries. One
    // serial, nonblocking pass; no AI request, approval, or notification replay.
    void (async () => {
      for (const entry of this.watchlistStore.getActiveEntries()) {
        if (entry.publicationReview?.required) await this.refreshPublishedCompanyInfo(entry.symbol);
      }
    })();
    if (this.pathCorrections && this.liveWatchlistPublisher) {
      const poll = () => { void this.pathCorrections!.poll().catch(error =>
        console.warn("[PotentialPath] Revision check failed", error instanceof Error ? error.name : "error")); };
      poll();
      this.pathCorrectionTimer = setInterval(poll, 30_000);
      this.pathCorrectionTimer.unref();
    }
    this.startActivationWatchdog();
    this.approvedDiscordRetryTimer = setInterval(() => void this.retryApprovedDiscordDeliveries(), 30_000);
    this.approvedDiscordRetryTimer.unref();
    this.emitLifecycle("runtime_started", {
      details: {
        activeSymbolCount: this.watchlistStore.getActiveEntries().length,
        startupRestoreInProgress: true,
      },
    });

    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (entry.lifecycle === "activation_failed") {
        continue;
      }

      if (entry.publicationReview?.required && !this.isWatchlistPublicationApproved({ symbol: entry.symbol, cards: {} })) {
        try { await this.seedLevelsForSymbol(entry.symbol); }
        catch (error) { this.recordTradersLinkAiReadFailure(entry.symbol, "preparation", "startup", error); }
        continue;
      }

      if (entry.discordThreadId) {
        try {
          if (!this.isEntryActive(entry.symbol)) {
            continue;
          }
          await this.restoreLevelsFromStartupCache(entry.symbol);
          if (!this.isEntryActive(entry.symbol)) {
            continue;
          }
          const refreshedLevels = await this.refreshLevelsIfNeeded(entry.symbol, Date.now());
          if (!this.isEntryActive(entry.symbol)) {
            continue;
          }
          const restoredFromCache = this.startupCacheWarmingSymbols.has(entry.symbol);
          if (restoredFromCache && refreshedLevels) {
            this.startupCacheWarmingSymbols.delete(entry.symbol);
            this.startupCacheFreshRefreshFailures.delete(entry.symbol);
          }
          if (
            !this.options.levelStore.getLevels(entry.symbol) ||
            (restoredFromCache && !refreshedLevels)
          ) {
            await this.seedLevelsForSymbol(entry.symbol, {
              graceOnTimeout: true,
              force: restoredFromCache,
            });
            this.startupCacheWarmingSymbols.delete(entry.symbol);
            this.startupCacheFreshRefreshFailures.delete(entry.symbol);
          }
          if (!this.isEntryActive(entry.symbol)) {
            continue;
          }
          this.setEntryOperation(entry.symbol, "posting startup snapshot");
          await this.postLevelSnapshot(entry.symbol, entry.discordThreadId, Date.now());
          this.refreshPriorRegularClose(entry.symbol, Date.now());
          this.emitLifecycle("restore_completed", {
            symbol: entry.symbol,
            threadId: entry.discordThreadId,
          });
          await this.restartMonitoringWithReadyEntriesOnly();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const restoredFromCache = this.startupCacheWarmingSymbols.has(entry.symbol);
          if (!restoredFromCache && this.options.levelStore.getLevels(entry.symbol) && entry.discordThreadId) {
            this.setEntryOperation(entry.symbol, "posting startup snapshot");
            await this.postLevelSnapshot(entry.symbol, entry.discordThreadId, Date.now());
            this.refreshPriorRegularClose(entry.symbol, Date.now());
            this.emitLifecycle("restore_completed", {
              symbol: entry.symbol,
              threadId: entry.discordThreadId,
              details: {
                recoveredAfterTimeout: true,
              },
            });
            await this.restartMonitoringWithReadyEntriesOnly();
          } else {
            if (restoredFromCache) {
              this.startupCacheFreshRefreshFailures.set(entry.symbol, message);
            }
            this.watchlistStore.patchEntry(entry.symbol, {
              lifecycle: "refresh_pending",
              refreshPending: true,
              lastError: message,
              operationStatus: restoredFromCache
                ? "levels restored from cache, fresh candle refresh failed"
                : "restore needs retry",
            });
            this.emitLifecycle("restore_failed", {
              symbol: entry.symbol,
              threadId: entry.discordThreadId ?? null,
              details: {
                error: message,
                cachedLevelsHeldForOperator: restoredFromCache,
              },
            });
            console.error(
              `[ManualWatchlistRuntimeManager] Failed to restore active symbol ${entry.symbol} on startup: ${message}`,
            );
            await this.restartMonitoringWithReadyEntriesOnly();
          }
        }
      }
    }

    this.recordMissingTradersLinkAiReadsOnStartup();
    this.persistWatchlist();
    await this.restartMonitoring();
    // Populate halt state before the persisted-boundary recovery checks below
    // so automatic AI reads are deferred when the quote is frozen.
    this.startHaltConfirmationPolling();
    if (this.isTradersLinkAiReadConfigured() && this.liveWatchlistPublisher) {
      for (const entry of this.watchlistStore.getActiveEntries()) {
        if (entry.publicationReview?.required && !this.isWatchlistPublicationApproved({ symbol: entry.symbol, cards: {} })) continue;
        await this.liveWatchlistPublisher.publish(
          buildTradersLinkAiReadVisibilityPatch({
            symbol: entry.symbol,
            visible: entry.tradersLinkAiReadCardVisible !== false,
            dipBuyPlanVisible: entry.tradersLinkAiReadDipBuyPlanVisible !== false,
          }),
        );
        // Existing boundary state must be re-evaluated after restart. This is
        // a zero-cost decision check for unchanged tickers, but it recovers a
        // boundary crossed while the process was down or before a halt.
        if (this.aiReadState.has(entry.symbol)) {
          this.scheduleTradersLinkAiRead(entry.symbol, false, "automatic");
        } else if (this.options.tradersLinkAiReadStartupRefreshEnabled) {
          this.scheduleTradersLinkAiRead(entry.symbol, false, "startup");
        }
      }
    }
    this.startPullbackReadIntradayPolling();
    this.emitLifecycle("runtime_started", {
      details: {
        activeSymbolCount: this.watchlistStore.getActiveEntries().length,
        startupRestoreInProgress: false,
      },
    });
  }

  async stop(): Promise<void> {
    clearInterval(this.pathCorrectionTimer);
    this.pathCorrections?.reset();
    for (const symbol of this.activationEpochs.keys()) this.nextActivationEpoch(symbol);
    this.stopPullbackReadIntradayPolling();
    this.stopHaltConfirmationPolling();
    this.stopActivationWatchdog();
    if (this.approvedDiscordRetryTimer) clearInterval(this.approvedDiscordRetryTimer);
    this.approvedDiscordRetryTimer = null;
    for (const timer of this.pendingAutomaticAiReadSchedules.values()) {
      clearTimeout(timer);
    }
    this.pendingAutomaticAiReadSchedules.clear();
    for (const timer of this.pendingLevelTouchAlerts.values()) {
      clearTimeout(timer);
    }
    this.pendingLevelTouchAlerts.clear();
    for (const pending of this.pendingFastLevelClearAlerts.values()) {
      clearTimeout(pending.timer);
    }
    this.pendingFastLevelClearAlerts.clear();
    for (const pending of this.pendingMarketStructureStandalonePosts.values()) {
      clearTimeout(pending);
    }
    this.pendingMarketStructureStandalonePosts.clear();
    for (const timer of this.technicalContextBootstrapRetryTimers.values()) {
      clearTimeout(timer);
    }
    this.technicalContextBootstrapRetryTimers.clear();
    this.technicalContextBootstrapRetryAttempts.clear();
    this.technicalContextBootstrapRefreshInFlight.clear();
    this.technicalContextCandleStore.clearAll();
    this.aiReadInitialGenerationSuppressedSymbols.clear();
    this.persistMarketStructureStoryMemory();
    await this.options.monitor.stop();
    await this.liveWatchlistPublisher?.flushPending?.();
    this.isStarted = false;
  }

  getActiveEntries(): WatchlistEntry[] {
    return this.watchlistStore.getActiveEntries();
  }

  getEntries(): WatchlistEntry[] {
    return this.watchlistStore.getEntries();
  }

  getDayTradeAdapterMarketContext(symbolInput: string): DayTradeAdapterMarketContext {
    const symbol = normalizeSymbol(symbolInput);
    const timestamp = this.options.now?.() ?? Date.now();
    const entry = this.watchlistStore.getEntry(symbol);
    const levels = this.options.levelStore.getLevels(symbol) ?? null;
    const currentPrice =
      typeof entry?.lastPrice === "number" && Number.isFinite(entry.lastPrice) && entry.lastPrice > 0
        ? entry.lastPrice
        : levels?.metadata.referencePrice ?? 0;
    const candles = this.technicalContextCandleStore.getCandles(symbol);
    const atr = buildRecentAtrRoleFlipContext(candles, currentPrice, timestamp);
    const technicalContext = this.technicalContextBySymbol.get(symbol) ?? null;
    return {
      symbol,
      timestamp,
      currentPrice,
      livePriceUpdatedAt: entry?.lastPriceUpdateAt ?? null,
      levels,
      technicalContext: technicalContext
        ? refreshTechnicalContextForPrice(technicalContext, currentPrice)
        : null,
      atr: {
        value: atr.atrValue ?? null,
        pct: atr.atrPct ?? null,
        period: atr.atrPeriod ?? 14,
        timeframe: atr.atrTimeframe ?? "5m",
        completedCandleCount: atr.atrCompletedCandleCount ?? 0,
        reliability: atr.atrReliability ?? "unavailable",
        reason: atr.atrReason ?? null,
      },
    };
  }

  private categoryMoveService?: CategoryMoveService;
  private categoryMoves(): CategoryMoveService {
    return this.categoryMoveService ??= new CategoryMoveService({
      entry:symbol=>this.watchlistStore.getEntry(symbol),review:symbol=>this.getTradersLinkAiReadReview(symbol)??null,
      place:(symbol,group)=>this.moveSymbolToWatchlistGroup(symbol,group as WatchlistGroup),
      send:input=>this.options.discordAlertRouter.routeApprovedAnalysisChunk(input),
      verify:(input,messageId,at)=>this.options.discordAlertRouter.verifyApprovedAnalysisMessage(input,messageId,at),
      additionalReceipts:(symbol,cycleId,group)=>this.notesPublications().receipts(symbol,cycleId,group),
    });
  }
  async getDiscordGeneratedImages(symbol: string) {
    const { publication } = this.getTradersLinkAiReadPublicationPreview(symbol);
    if (publication.analysisImageVersion !== 1) return [];
    const website = publication.website as unknown as LiveWatchlistCardPatch;
    const read = JSON.parse(website.cards.tradersLinkAiRead!.body) as TradersLinkAiReadPayload;
    const images = await renderAnalysisImages(read, website.tradersLinkAiReadDipBuyPlanVisible !== false);
    return images.map(image => ({ description: image.description, base64: Buffer.from(image.bytes).toString("base64") }));
  }
  getDiscordTextPreview(symbol:string,kind:string,to:string,actor:string){
    symbol=normalizeSymbol(symbol);
    let content:string;
    let followingChunks: string[] = [];
    if(kind==='analysis') [content,...followingChunks]=attributeOwnerApprovedDiscord(this.getTradersLinkAiReadPublicationPreview(symbol).publication.discordChunks,actor);
    else if(kind==='listing')content=attributeOwnerApprovedDiscord([appendDiscordMentions(buildWatchlistDiscordLinkMessage(symbol),currentDiscordAudience())],actor)[0];
    else if(kind==='move'){const copy=categoryMoveCopy(symbol,to),linked=buildWatchlistDiscordLinkMessage(symbol);content=appendDiscordMentions(copy.title+'\n'+copy.body+linked.slice(linked.indexOf('\n\n')),currentDiscordAudience());}
    else throw Error('Invalid Discord preview.');
    const parts=discordTextParts(formatWatchlistDiscordHeading(content));return {...parts,followingChunks,maxLength:2000-parts.suffix.length};
  }
  getCategoryMoves(symbol:string){return this.categoryMoves().status(normalizeSymbol(symbol));}
  async moveCategory(input:{symbol:string;id:string;to:string;notify:boolean;cycleId?:string;deleteSource?:boolean;freeChat?:boolean;actor:string;messageId?:string;discordText?:string;attachments?:WatchlistPostAttachments;retryOnly?:boolean}){
    const symbol=normalizeSymbol(input.symbol),entry=this.watchlistStore.getEntry(symbol);
    if(input.cycleId&&entry?.publicationReview?.cycleId!==input.cycleId&&!(input.to==='private'&&this.getCategoryMoves(symbol).some(move=>move.id===input.id&&move.current&&move.cycleId===input.cycleId)))throw new Error('Ticker activation changed. Reload its controls.');
    if(watchlistGroupForActivation({symbol,watchlistGroup:input.to as WatchlistGroup})!==input.to)throw new Error("Invalid Watchlist category.");
    if(input.retryOnly||input.to==="private"||entry?.watchlistGroup!=="private")return this.categoryMoves().execute(input);
    await this.moveSymbolToWatchlistGroup(symbol,input.to as WatchlistGroup);
    return {notice:"Moved. Review and publish when ready.",destination:"skipped"};
  }

  async moveSymbolToWatchlistGroup(
    symbolInput: string,
    watchlistGroup: WatchlistGroup,
  ): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(symbolInput);
    const existing = this.watchlistStore.getEntry(symbol);
    if (!existing?.active || existing.lifecycle !== "active") {
      throw new Error(`${symbol} must be active before it can be moved to another watchlist.`);
    }
    if (this.privateTransitionMarkers.has(symbol)) throw new Error("A Private move is already in progress. Check the ticker before retrying.");
    if (watchlistGroup === "private") {
      if (existing.watchlistGroup === "private") return existing;
      const store=this.options.tradersLinkAiReadReviewStore;
      if(!store || !this.liveWatchlistPublisher) throw new Error("Private storage is unavailable.");
      const marker: LiveWatchlistCardPatch = {symbol,updatedAt:this.options.now?.()??Date.now(),watchlistGroup:"private",cards:{}};
      // The website must acknowledge concealment before changing the local
      // category or review cycle. Only this exact marker may publish meanwhile.
      this.privateTransitionMarkers.set(symbol,marker);
      try {
        await this.liveWatchlistPublisher.publish(marker);
        const current=this.watchlistStore.getEntry(symbol);
        if(!current?.active || current.lifecycle!=="active") throw new Error("Ticker changed while moving. The website remains hidden; check the ticker before retrying.");
        const previous=this.getTradersLinkAiReadReview(symbol),draft=previous?.draft;
        const cycleId=randomUUID();
        const begin = store.begin(cycleId,symbol,true,"runtime:private:"+(previous?.cycleId??""));
        // A new cycle must start with its original analysis, not an edit.
        // Reuse the existing generation identity and audit; do not generate or
        // copy a public approval into the private cycle.
        const original = previous?.events.findLast(event => event.body.kind === "original");
        if (original?.body.kind === "original") {
          const copied = store.saveDraft({ cycleId, expectedHead: begin.revision, actor: "runtime:private",
            generationId: original.body.generationId, payload: original.body.payload,
            validationDecisions: original.body.validationDecisions });
          if (draft?.body.kind === "edit") {
            store.saveDraft({ cycleId, expectedHead: copied.revision, actor: "runtime:private", payload: draft.body.payload });
          }
        }
        const moved=this.watchlistStore.patchEntry(symbol,{watchlistGroup,publicationReview:{cycleId,required:true},discordThreadId:null})!;
        this.persistWatchlist();
        return moved;
      } finally {
        // Failed outbox markers cannot replay later against a public entry.
        this.privateTransitionMarkers.delete(symbol);
      }
    }
    // Moving changes placement only: keep the review cycle, notes, analysis and
    // original tracking time. Do not run activation or schedule an AI request.
    const moved = this.watchlistStore.patchEntry(symbol, {
      watchlistGroup,
      ...(existing.tags.includes("auto") ? { tags: ["manual"] } : {}),
    })!;
    this.persistWatchlist();
    if (this.liveWatchlistPublisher && this.isWatchlistPublicationApproved({ symbol, cards: {} })) {
      await this.liveWatchlistPublisher.publish(buildLiveWatchlistStatusPatch({
        symbol, status: "live", watchlistGroup,
        topRegularWatchlistVisible: this.topRegularWatchlistVisible,
      }));
    }
    return moved;
  }

  ingestPremarketVolumeSnapshots(
    snapshots: Array<{ symbol: string; cumulativeVolume: number; observedAt: number }>,
  ): void {
    for (const snapshot of snapshots) {
      const symbol = normalizeSymbol(snapshot.symbol);
      const cumulativeVolume = Math.round(snapshot.cumulativeVolume);
      const observedAt = snapshot.observedAt;
      if (
        !symbol ||
        !Number.isFinite(cumulativeVolume) ||
        cumulativeVolume <= 0 ||
        !Number.isFinite(observedAt) ||
        classifyUsEquityMarketSession(observedAt).session !== "premarket"
      ) {
        continue;
      }

      const prior = this.premarketVolumeTrackers.get(symbol);
      if (!prior) {
        this.premarketVolumeTrackers.set(symbol, {
          lastObservedAt: observedAt,
          lastCumulativeVolume: cumulativeVolume,
          bucketVolumeByTimestamp: new Map(),
        });
        continue;
      }
      if (observedAt <= prior.lastObservedAt) {
        continue;
      }

      const elapsedMs = observedAt - prior.lastObservedAt;
      const delta = cumulativeVolume - prior.lastCumulativeVolume;
      prior.lastObservedAt = observedAt;
      prior.lastCumulativeVolume = cumulativeVolume;
      if (delta < 0 || elapsedMs > 3 * 60 * 1000) {
        prior.bucketVolumeByTimestamp.clear();
        this.premarketVolumeReadBySymbol.delete(symbol);
        continue;
      }
      const bucketTimestamp = Math.floor(observedAt / (5 * 60 * 1000)) * 5 * 60 * 1000;
      if (delta > 0) {
        prior.bucketVolumeByTimestamp.set(
          bucketTimestamp,
          (prior.bucketVolumeByTimestamp.get(bucketTimestamp) ?? 0) + delta,
        );
      }
      for (const timestamp of prior.bucketVolumeByTimestamp.keys()) {
        if (timestamp < observedAt - 2 * 60 * 60 * 1000) {
          prior.bucketVolumeByTimestamp.delete(timestamp);
        }
      }

      const volumeCandles: Candle[] = [...prior.bucketVolumeByTimestamp.entries()]
        .sort(([left], [right]) => left - right)
        .map(([timestamp, volume]) => ({
          timestamp,
          open: 1,
          high: 1,
          low: 1,
          close: 1,
          volume,
        }));
      if ((prior.bucketVolumeByTimestamp.get(bucketTimestamp) ?? 0) <= 0) {
        continue;
      }
      const read = buildPullbackVolumeRead(volumeCandles, {
        nowMs: observedAt,
        minBaselineBars: 3,
      });
      if (read.label === "unknown" || read.relativeVolumeRatio === null) {
        continue;
      }
      this.premarketVolumeReadBySymbol.set(symbol, { observedAt, read });

      const entry = this.watchlistStore.getEntry(symbol);
      const technicalContext = this.technicalContextBySymbol.get(symbol);
      const currentPrice = this.currentTechnicalContextPrice(symbol, null);
      if (entry?.active && technicalContext && currentPrice !== null) {
        this.publishWebsitePullbackTraderRead({
          symbol,
          timestamp: observedAt,
          currentPrice,
          technicalContext: refreshTechnicalContextForPrice(technicalContext, currentPrice),
          volumeRead: read,
        });
      }
    }
  }

  async setAutoWatchlistFollowup(
    symbolInput: string,
    followup: boolean,
    options: {
      reversalWatchEligible?: boolean;
      reversalWatchAttemptReady?: boolean;
    } = {},
  ): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(symbolInput);
    const existing = this.watchlistStore.getEntry(symbol);
    if (!existing?.active) {
      throw new Error(`${symbol} is not active.`);
    }
    const tags = new Set(existing.tags);
    if (followup) {
      tags.add("auto-followup");
      if (options.reversalWatchEligible === true) {
        tags.add("auto-reversal-watch");
        if (options.reversalWatchAttemptReady === true) {
          tags.add("auto-reversal-attempt-ready");
        } else {
          tags.delete("auto-reversal-attempt-ready");
        }
      } else {
        tags.delete("auto-reversal-watch");
        tags.delete("auto-reversal-attempt-ready");
      }
    } else {
      tags.delete("auto-followup");
      tags.delete("auto-reversal-watch");
      tags.delete("auto-reversal-attempt-ready");
    }
    const entry = this.watchlistStore.patchEntry(symbol, {
      tags: [...tags],
      operationStatus: followup ? "follow-up monitoring" : "monitoring live price",
    }) ?? existing;
    this.persistWatchlist();
    if (this.liveWatchlistPublisher) {
      await this.liveWatchlistPublisher.publish(buildLiveWatchlistStatusPatch({
        symbol,
        status: "live",
        updatedAt: Date.now(),
        watchlistSlotState: followup ? "followup" : "active",
        reversalWatchEligible: followup && options.reversalWatchEligible === true,
        reversalWatchAttemptReady:
          followup && options.reversalWatchAttemptReady === true,
        reversalWatchlistVisible: this.reversalWatchlistVisible,
      }));
    }
    return entry;
  }

  async setLiveTraderReadCardVisible(visible: boolean): Promise<{
    visible: boolean;
    refreshedSymbols: string[];
  }> {
    visible = false; // Compatibility endpoint cannot revive retired UI.
    this.liveTraderReadCardVisible = false;
    this.options.liveTraderReadCardVisibilityListener?.(visible);
    const refreshedSymbols = this.watchlistStore.getActiveEntries().map((entry) => entry.symbol);
    const timestamp = Date.now();

    for (const symbol of refreshedSymbols) {
      this.lastWebsitePullbackReadPublishAt.delete(symbol);
      this.lastWebsitePullbackReadStateKey.delete(symbol);
      if (visible) {
        this.publishWebsiteSnapshotRefresh(symbol, timestamp);
      } else {
        await this.publishLiveTraderReadCardRemoval(symbol, timestamp);
      }
    }

    return {
      visible: this.liveTraderReadCardVisible,
      refreshedSymbols,
    };
  }

  async setFailureRecoveryVisible(visible: boolean): Promise<void> {
    this.failureRecoveryVisible = visible;
    if (!this.liveWatchlistPublisher) return;
    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (entry.watchlistGroup === "private") continue;
      const review = this.getTradersLinkAiReadReview(entry.symbol);
      if (entry.publicationReview?.required && !review?.events.some(event => event.body.kind === "delivery" && event.body.channel === "website" && event.body.status === "acknowledged") && !review?.preserveExistingPublication) continue;
      await this.liveWatchlistPublisher.publish({ symbol: entry.symbol, status: "live", updatedAt: Date.now(), failureRecoveryVisible: visible, cards: {} });
    }
  }

  async setPotentialGainCardVisible(visible: boolean): Promise<{
    visible: boolean;
    refreshedSymbols: string[];
  }> {
    this.potentialGainCardVisible = visible;
    const refreshedSymbols = this.watchlistStore.getActiveEntries().map((entry) => entry.symbol);
    const timestamp = Date.now();

    for (const symbol of refreshedSymbols) {
      if (!this.liveWatchlistPublisher) {
        break;
      }
      await this.liveWatchlistPublisher.publish({
        symbol,
        status: "live",
        updatedAt: timestamp,
        potentialGainCardVisible: visible,
        cards: {},
      });
    }

    return {
      visible: this.potentialGainCardVisible,
      refreshedSymbols,
    };
  }

  async setWatchlistLifecycleLabelsVisible(visible: boolean): Promise<{
    visible: boolean;
    refreshedSymbols: string[];
  }> {
    visible = false;
    this.watchlistLifecycleLabelsVisible = false;
    const entries = this.watchlistStore.getActiveEntries();
    const refreshedSymbols = entries.map((entry) => entry.symbol);
    const timestamp = Date.now();

    for (const entry of entries) {
      if (!this.liveWatchlistPublisher) {
        break;
      }
      await this.liveWatchlistPublisher.publish({
        symbol: entry.symbol,
        status: "live",
        updatedAt: timestamp,
        watchlistLifecycleLabelsVisible:
          this.lifecycleLabelsVisibleForSymbol(entry.symbol, timestamp),
        cards: {},
      });
      this.lastWebsitePullbackReadPublishAt.delete(entry.symbol);
      this.lastWebsitePullbackReadStateKey.delete(entry.symbol);
      const technicalContext = this.technicalContextBySymbol.get(entry.symbol);
      if (
        this.lifecycleLabelsVisibleForSymbol(entry.symbol, timestamp) &&
        technicalContext &&
        typeof entry.lastPrice === "number" &&
        entry.lastPrice > 0
      ) {
        this.publishWebsitePullbackTraderRead({
          symbol: entry.symbol,
          timestamp,
          currentPrice: entry.lastPrice,
          technicalContext: refreshTechnicalContextForPrice(technicalContext, entry.lastPrice),
          volumeRead: buildPullbackVolumeRead(
            this.technicalContextCandleStore.getCandles(entry.symbol),
            { nowMs: timestamp },
          ),
        });
      }
    }

    return {
      visible: this.watchlistLifecycleLabelsVisible,
      refreshedSymbols,
    };
  }

  async setReversalWatchlistVisible(visible: boolean): Promise<{
    visible: boolean;
    refreshedSymbols: string[];
  }> {
    this.reversalWatchlistVisible = visible;
    const refreshedSymbols = this.watchlistStore.getActiveEntries().map((entry) => entry.symbol);
    const timestamp = Date.now();

    for (const symbol of refreshedSymbols) {
      if (!this.liveWatchlistPublisher) {
        break;
      }
      await this.liveWatchlistPublisher.publish(buildLiveWatchlistStatusPatch({
        symbol,
        status: "live",
        updatedAt: timestamp,
        reversalWatchlistVisible: visible,
      }));
    }

    return {
      visible: this.reversalWatchlistVisible,
      refreshedSymbols,
    };
  }

  async setTopRegularWatchlistVisible(visible: boolean): Promise<{
    visible: boolean;
    refreshedSymbols: string[];
  }> {
    this.topRegularWatchlistVisible = visible;
    const refreshedSymbols = this.watchlistStore.getActiveEntries().map((entry) => entry.symbol);
    const timestamp = Date.now();

    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (!this.liveWatchlistPublisher) {
        break;
      }
      await this.liveWatchlistPublisher.publish(buildLiveWatchlistStatusPatch({
        symbol: entry.symbol,
        status: "live",
        updatedAt: timestamp,
        watchlistGroup: getWatchlistEntrySessionGroup(entry),
        topRegularWatchlistVisible: visible,
      }));
    }

    return {
      visible: this.topRegularWatchlistVisible,
      refreshedSymbols,
    };
  }

  getRunningAnalysisCount(): number {
    return this.aiReadInFlight.size;
  }

  /** Status reads never generate, approve, retry or contact delivery providers. */
  getAnalysisOperationsSummary() {
    const snapshot = this.options.tradersLinkAiReadRunLedger?.readSnapshot() ?? null;
    const discord = emptyDeliveryCounts("Watchlist Discord");
    const moves = emptyDeliveryCounts("Move posts");
    if (!this.options.tradersLinkAiReadReviewStore) discord.available = false;
    for (const entry of this.watchlistStore.getActiveEntries()) {
      if (entry.watchlistGroup === "private") continue;
      if (entry.publicationReview) {
        try { countReviewDelivery(discord, this.getTradersLinkAiReadReview(entry.symbol)); }
        catch { discord.available = false; }
      }
      try {
        for (const move of this.getCategoryMoves(entry.symbol).filter(move => move.current && move.notify)) {
          if (move.destination === "failed") moves.failed++;
          else if (move.destination === "pending") moves.pending++;
          else if (move.destination === "sending" || move.destination === "uncertain") moves.uncertain++;
        }
      } catch { moves.available = false; }
    }
    return {
      refreshedAt: this.options.now?.() ?? Date.now(),
      lastSuccessfulAnalysis: snapshot ? latestSuccessfulAnalysis(snapshot.events) : null,
      analysisHistoryAvailable: snapshot?.complete === true,
      deliveries: [discord, moves],
    };
  }

  getRuntimeHealth(): ManualWatchlistRuntimeHealth {
    const lifecycleCounts: Record<WatchlistLifecycleState, number> = {
      inactive: 0,
      activating: 0,
      restoring: 0,
      activation_failed: 0,
      active: 0,
      stale: 0,
      refresh_pending: 0,
      extension_pending: 0,
    };

    for (const entry of this.watchlistStore.getEntries()) {
      if (!entry.active) {
        lifecycleCounts.inactive += 1;
        continue;
      }
      const lifecycle = entry.lifecycle ?? (entry.active ? "active" : "inactive");
      lifecycleCounts[lifecycle] += 1;
    }
    const pendingActivationCount = [...this.pendingActivations.entries()].filter(
      ([symbol, pending]) =>
        this.isActivationCurrent(symbol, pending.epoch) &&
        this.watchlistStore.getEntry(symbol)?.lifecycle === "activating",
    ).length;

    return {
      isStarted: this.isStarted,
      pendingActivationCount,
      liveTraderReadCardVisible: this.liveTraderReadCardVisible,
      potentialGainCardVisible: this.potentialGainCardVisible,
      failureRecoveryVisible: this.failureRecoveryVisible,
      // This is the saved operator preference used to hydrate the admin toggle.
      // Per-entry website visibility is additionally gated by AI Read availability.
      watchlistLifecycleLabelsVisible: this.watchlistLifecycleLabelsVisible,
      reversalWatchlistVisible: this.reversalWatchlistVisible,
      topRegularWatchlistVisible: this.topRegularWatchlistVisible,
      tradersLinkAiReadGenerationSettings: this.getTradersLinkAiReadGenerationSettings(),
      tradersLinkAiReadBoundaryRefreshSettings:
        this.getTradersLinkAiReadBoundaryRefreshSettings(),
      tradersLinkAiReadGenerationAvailability:
        this.getTradersLinkAiReadGenerationAvailability(),
      lifecycleCounts,
      lastPriceUpdateAt: this.lastPriceUpdateAt,
      lastPriceUpdateSymbol: this.lastPriceUpdateSymbol,
      lastThreadPostAt: this.lastThreadPostAt,
      lastThreadPostSymbol: this.lastThreadPostSymbol,
      lastThreadPostKind: this.lastThreadPostKind,
      lastDeliveryFailureAt: this.lastDeliveryFailureAt,
      lastDeliveryFailureSymbol: this.lastDeliveryFailureSymbol,
      lastDeliveryFailureMessage: this.lastDeliveryFailureMessage,
      stuckActivations: this.getStuckActivations(),
      providerHealth: this.buildProviderHealth(pendingActivationCount),
      aiCommentary: {
        serviceAvailable: Boolean(this.options.aiCommentaryService),
        generatedCount: this.aiCommentaryGeneratedCount,
        failedCount: this.aiCommentaryFailedCount,
        lastGeneratedAt: this.lastAiCommentaryGeneratedAt,
        lastGeneratedSymbol: this.lastAiCommentaryGeneratedSymbol,
        lastGeneratedModel: this.lastAiCommentaryGeneratedModel,
        lastFailedAt: this.lastAiCommentaryFailedAt,
        lastFailedSymbol: this.lastAiCommentaryFailedSymbol,
        lastFailureMessage: this.lastAiCommentaryFailureMessage,
        route: "symbol_recaps_and_live_alert_ai_reads",
      },
    };
  }

  getLiveFiveMinuteVolumeConfirmation(symbolInput: string): {
    available: boolean;
    label: LiveWatchlistPullbackVolumeRead["label"];
    currentVolume: number | null;
    averageVolume: number | null;
    relativeVolumeRatio: number | null;
    partial: boolean;
    reason: string;
  } {
    const symbol = normalizeSymbol(symbolInput);
    const timestamp = this.options.now?.() ?? Date.now();
    const read = this.resolveLiveVolumeRead(
      symbol,
      buildPullbackVolumeRead(this.technicalContextCandleStore.getCandles(symbol), {
        nowMs: timestamp,
      }),
      timestamp,
    );
    return {
      available: read?.label !== "unknown" && read?.relativeVolumeRatio !== null,
      label: read?.label ?? "unknown",
      currentVolume: read?.currentVolume ?? null,
      averageVolume: read?.averageVolume ?? null,
      relativeVolumeRatio: read?.relativeVolumeRatio ?? null,
      partial: read?.partial === true,
      reason: read?.reason ?? "No reliable live 5-minute volume confirmation is cached for this ticker.",
    };
  }

  private buildProviderHealth(pendingActivationCount: number): ManualWatchlistProviderHealth {
    const now = this.options.now?.() ?? Date.now();
    const marketSession = classifyUsEquityMarketSession(now).session;
    const lastPriceAgeMs = this.lastPriceUpdateAt === null ? null : Math.max(0, now - this.lastPriceUpdateAt);
    const lastPostAgeMs = this.lastThreadPostAt === null ? null : Math.max(0, now - this.lastThreadPostAt);
    const stuckActivationCount = this.getStuckActivations().length;
    const notes: string[] = [];

    const priceFeedStatus = watchlistPriceFeedStatus({ now, regularSessionsClosed: marketSession === "closed",
      overnightEnabled: this.options.overnightLivePricesEnabled?.() === true, lastPriceAgeMs,
      transport: this.options.monitor.getLivePriceFeedHealth?.() });
    if (priceFeedStatus === "closed") {
      notes.push("market session is closed; live price silence is expected");
    } else if (priceFeedStatus === "waiting") {
      notes.push("waiting for first live price");
    } else if (priceFeedStatus === "stale") {
      notes.push("last live price is stale");
    }

    const failureAfterLastPost =
      this.lastDeliveryFailureAt !== null &&
      (this.lastThreadPostAt === null || this.lastDeliveryFailureAt >= this.lastThreadPostAt);
    const discordStatus =
      failureAfterLastPost && now - this.lastDeliveryFailureAt! <= 15 * 60 * 1000
        ? "recent_failure"
        : this.lastThreadPostAt === null
          ? "waiting"
          : "ready";
    if (discordStatus === "recent_failure") {
      notes.push("recent Discord delivery failure");
    } else if (discordStatus === "waiting") {
      notes.push("waiting for first Discord post");
    }

    const historicalDataStatus =
      stuckActivationCount > 0
        ? "degraded"
        : pendingActivationCount > 0
          ? "waiting"
          : "active";
    if (historicalDataStatus === "degraded") {
      notes.push(`${stuckActivationCount} stuck activation${stuckActivationCount === 1 ? "" : "s"}`);
    } else if (historicalDataStatus === "waiting") {
      notes.push(`${pendingActivationCount} activation${pendingActivationCount === 1 ? "" : "s"} still seeding`);
    }
    const startupCache = this.buildStartupCacheHealth(now);
    if (startupCache.warmingSymbols.length > 0) {
      notes.push(
        `${startupCache.warmingSymbols.length} symbol${startupCache.warmingSymbols.length === 1 ? "" : "s"} restored from cache and warming fresh candles`,
      );
    }
    if (startupCache.blockedSnapshotSymbols.length > 0) {
      notes.push(
        `${startupCache.blockedSnapshotSymbols.length} cached startup snapshot${startupCache.blockedSnapshotSymbols.length === 1 ? "" : "s"} blocked until fresh candles`,
      );
    }

    return {
      priceFeedStatus,
      lastPriceAgeMs,
      lastPriceSymbol: this.lastPriceUpdateSymbol,
      discordStatus,
      lastPostAgeMs,
      historicalDataStatus,
      pendingActivationCount,
      stuckActivationCount,
      seedStats: this.getLevelSeedStats(),
      startupCache,
      restartReadiness: this.buildRestartReadiness(now),
      notes,
    };
  }

  private buildStartupCacheHealth(now: number): ManualWatchlistStartupCacheHealth {
    return {
      enabled: this.startupCachedLevelEngine !== null,
      warmingSymbols: [...this.startupCacheWarmingSymbols].sort(),
      restoredSymbols: [...this.startupCacheRestoredAt.entries()]
        .map(([symbol, restoredAt]) => ({
          symbol,
          restoredAt,
          ageMs: Math.max(0, now - restoredAt),
        }))
        .sort((left, right) => left.symbol.localeCompare(right.symbol)),
      blockedSnapshotSymbols: [...this.startupCacheFreshRefreshFailures.entries()]
        .map(([symbol, reason]) => ({ symbol, reason }))
        .sort((left, right) => left.symbol.localeCompare(right.symbol)),
      discordSnapshotPolicy: "fresh_candles_required",
    };
  }

  private buildRestartReadiness(now: number): ManualWatchlistRestartReadiness[] {
    const marketSession = classifyUsEquityMarketSession(now).session;
    return this.watchlistStore.getActiveEntries()
      .map((entry): ManualWatchlistRestartReadiness => {
        const symbol = normalizeSymbol(entry.symbol);
        const lifecycle = entry.lifecycle ?? "active";
        const hasLevels = Boolean(this.options.levelStore.getLevels(symbol));
        const isSeeding =
          this.pendingActivations.has(symbol) ||
          lifecycle === "activating" ||
          lifecycle === "restoring" ||
          lifecycle === "refresh_pending" ||
          lifecycle === "extension_pending";
        const levelStatus: ManualWatchlistRestartReadiness["levelStatus"] =
          hasLevels
            ? "ready"
            : lifecycle === "activation_failed"
              ? "failed"
              : isSeeding
                ? "seeding"
                : "waiting";
        const lastPriceAgeMs =
          entry.lastPriceUpdateAt === undefined ? null : Math.max(0, now - entry.lastPriceUpdateAt);
        const lastLevelPostAgeMs =
          entry.lastLevelPostAt === undefined ? null : Math.max(0, now - entry.lastLevelPostAt);
        const feedStatus = watchlistPriceFeedStatus({ now, regularSessionsClosed: marketSession === "closed",
          overnightEnabled: this.options.overnightLivePricesEnabled?.() === true, lastPriceAgeMs });
        const priceStatus: ManualWatchlistRestartReadiness["priceStatus"] = feedStatus === "live" ? "fresh" : feedStatus;
        const discordStatus: ManualWatchlistRestartReadiness["discordStatus"] =
          entry.discordThreadId ? "ready" : "missing_thread";
        const isCacheWarming = this.startupCacheWarmingSymbols.has(symbol);
        const reason =
          entry.lastError ||
          (priceStatus === "closed"
            ? "market session closed; ready for the next live session"
            : entry.operationStatus) ||
          (isCacheWarming
            ? "levels restored from cache, waiting for fresh candles"
            : null) ||
          (discordStatus === "missing_thread"
            ? "waiting for Discord thread"
            : levelStatus !== "ready"
              ? "waiting for candles and levels"
              : priceStatus !== "fresh"
                ? "waiting for fresh live price"
                : "ready for live monitoring");

        return {
          symbol,
          lifecycle,
          levelStatus,
          priceStatus,
          discordStatus,
          operationStatus: entry.operationStatus ?? null,
          lastError: entry.lastError ?? null,
          lastPriceAgeMs,
          lastLevelPostAgeMs,
          reason,
        };
      })
      .sort((a, b) => {
        const score = (item: ManualWatchlistRestartReadiness): number => {
          if (item.levelStatus === "failed") return 0;
          if (item.discordStatus === "missing_thread") return 1;
          if (item.levelStatus !== "ready") return 2;
          if (item.priceStatus !== "fresh") return 3;
          return 4;
        };
        const scoreDelta = score(a) - score(b);
        return scoreDelta !== 0 ? scoreDelta : a.symbol.localeCompare(b.symbol);
      });
  }

  private async performActivation(
    input: ManualWatchlistActivationInput,
    rollbackEntries: WatchlistEntry[],
    preparedThread?: DiscordThreadRoutingResult | null,
    activationEpoch?: number,
  ): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(input.symbol);
    const existing = this.watchlistStore.getEntry(symbol);
    const now = this.options.now?.() ?? Date.now();
    const autoReadmissionBlockedUntil = input.source === "auto"
      ? getManualWatchlistAutoReadmissionBlockedUntil(existing, now)
      : null;
    if (autoReadmissionBlockedUntil !== null) {
      throw new Error(
        `${symbol} cannot be automatically re-added until ${new Date(autoReadmissionBlockedUntil).toISOString()} after manual deactivation.`,
      );
    }
    if (existing?.active && existing.lifecycle === "active") {
      return existing;
    }
    // This is the normal (non-private) admission path. An inactive ticker's
    // previous review cycle belongs to its old post, not this new addition.
    // Keep the immutable review files; detach only the current publication gate.
    if (existing?.publicationReview) {
      this.watchlistStore.patchEntry(symbol, { publicationReview: undefined });
      this.persistWatchlist();
    }
    this.aiReadInitialGenerationSuppressedSymbols.delete(symbol);
    const reuseExistingSameDayContext = input.reuseExistingSameDayContext !== false &&
      !existing?.active &&
      Boolean(existing?.discordThreadId) &&
      isSameNewYorkTradingDate(input.preservedActivatedAt ?? existing?.activatedAt, Date.now());
    if (reuseExistingSameDayContext && existing?.tradersLinkAiReadBoundaryState) {
      this.aiReadState.set(symbol, existing.tradersLinkAiReadBoundaryState);
    } else if (!reuseExistingSameDayContext) {
      // Yesterday's published boundaries are useful evidence, but they must
      // not silently suppress a fresh activation on a new New York trading
      // date. The request and spend guards below remain date-scoped.
      this.aiReadState.delete(symbol);
      this.watchlistStore.patchEntry(symbol, {
        tradersLinkAiReadBoundaryState: undefined,
        pendingTradersLinkAiReadGeneration: undefined,
        tradersLinkAiReadFailure: null,
      });
    }

    try {
      this.emitLifecycle("activation_started", {
        symbol,
        threadId: preparedThread?.threadId ?? existing?.discordThreadId ?? null,
      });
      if (preparedThread && !reuseExistingSameDayContext) {
        await this.maybePostStockContext(symbol, preparedThread.threadId, Date.now());
      }
      this.assertActivationCurrent(symbol, activationEpoch);
      if (this.options.levelStore.getLevels(symbol)) {
        this.setEntryOperation(symbol, "levels ready");
      } else if (preparedThread) {
        this.setEntryOperation(symbol, "loading candles and building levels");
        const seedOperation = this.beginSeedLevelsForSymbol(symbol);
        try {
          if (this.levelSeedTimeoutMs <= 0) {
            await seedOperation;
          } else {
            await withTimeout(
              seedOperation,
              this.levelSeedTimeoutMs,
              () => new LevelSeedTimeoutError(symbol, this.levelSeedTimeoutMs),
            );
          }
        } catch (error) {
          this.recordLevelSeedTimeout(symbol, error);
          if (
            error instanceof LevelSeedTimeoutError &&
            this.queuedActivationSeedGraceTimeoutMs > 0
          ) {
            await withTimeout(
              seedOperation,
              this.queuedActivationSeedGraceTimeoutMs,
              () =>
                new LevelSeedTimeoutError(
                  symbol,
                  this.levelSeedTimeoutMs + this.queuedActivationSeedGraceTimeoutMs,
                ),
            );
          } else {
            throw error;
          }
        }
      } else {
        await this.seedLevelsForSymbol(symbol);
      }
      if (preparedThread && !this.isEntryAvailableForActivationWork(symbol)) {
        throw new ActivationCancelledError(symbol);
      }
      this.assertActivationCurrent(symbol, activationEpoch);
      const threadRouting =
        preparedThread ??
        await this.options.discordAlertRouter.ensureThread(
          symbol,
          existing?.discordThreadId,
        );
      const threadId = threadRouting.threadId;
      if (!preparedThread) {
        this.emitLifecycle("thread_ready", {
          symbol,
          threadId,
          details: {
            reused: Boolean(existing?.discordThreadId),
            recovered: false,
            created: !existing?.discordThreadId,
            source: "activation",
          },
        });
      }

      const entry = this.watchlistStore.upsertManualEntry({
        symbol,
        aiReadAdmission: input.aiReadAdmission,
        automaticAnalysisEnabled: input.generateAnalysis !== false, traderNotesDraft: input.traderNotes ?? "",
        tags: watchlistTagsForActivation(input),
        watchlistGroup: watchlistGroupForActivation(input),
        note: input.note,
        discordThreadId: threadId,
        active: false,
        lifecycle: "activating",
        activatedAt: input.preservedActivatedAt ?? Date.now(),
        refreshPending: true,
        lastError: null,
        operationStatus: "posting level snapshot",
      });

      await this.captureOvernightLevelReference(symbol, activationEpoch);
      this.assertActivationCurrent(symbol, activationEpoch);
      let snapshotPayload: LevelSnapshotPayload | null = null;
      if (reuseExistingSameDayContext) {
        snapshotPayload = this.prepareLevelSnapshotForSameDayReactivation(symbol, Date.now());
      } else {
        try {
          snapshotPayload = await this.postLevelSnapshot(symbol, threadId, Date.now(), undefined, true);
        } catch (error) {
          if (preparedThread) {
            throw error;
          }

          await delay(INITIAL_SNAPSHOT_RETRY_DELAY_MS);
          snapshotPayload = await this.postLevelSnapshot(symbol, threadId, Date.now(), undefined, true);
        }
      }
      this.assertActivationCurrent(symbol, activationEpoch);
      this.persistWatchlist();
      const preparedEntry = this.watchlistStore.getEntry(symbol) ?? entry;
      await this.restartMonitoringForPreparedActivation(preparedEntry);
      this.assertActivationCurrent(symbol, activationEpoch);
      await this.publishActivationWebsiteSnapshot(symbol, Date.now(), reuseExistingSameDayContext);
      this.assertActivationCurrent(symbol, activationEpoch);
      if (threadRouting.created && !reuseExistingSameDayContext) {
        await this.options.discordAlertRouter.announceTickerAdded(symbol);
      }
      const activatedEntry = this.watchlistStore.patchEntry(symbol, {
        active: true,
        lifecycle: "active",
        manualDeactivatedAt: undefined,
        refreshPending: false,
        lastError: null,
        operationStatus: "monitoring live price",
      }) ?? preparedEntry;
      this.persistWatchlist();
      this.emitLifecycle("activation_completed", {
        symbol,
        threadId,
        details: {
          reusedSameDayContext: reuseExistingSameDayContext,
        },
      });
      if (!reuseExistingSameDayContext) {
        this.triggerAutoCleanRead({
          symbol,
          threadId,
          payload: snapshotPayload,
        });
        await this.publishRecentWebsiteArticles(symbol);
      }
      if (this.isTradersLinkAiReadConfigured() && this.liveWatchlistPublisher) {
        const latestEntry = this.watchlistStore.getEntry(symbol) ?? activatedEntry;
        void this.liveWatchlistPublisher.publish(
          buildTradersLinkAiReadVisibilityPatch({
            symbol,
            visible: latestEntry.tradersLinkAiReadCardVisible !== false,
            dipBuyPlanVisible: latestEntry.tradersLinkAiReadDipBuyPlanVisible !== false,
          }),
        ).catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(
            `[ManualWatchlistRuntimeManager] Failed to publish AI Read visibility for ${symbol}: ${message}`,
          );
        });
      }
      const activationAiReadSchedule = decideTradersLinkAiReadActivationSchedule(
        this.aiReadState.get(symbol) ?? null,
      );
      if (activationAiReadSchedule.force && this.getTradersLinkAiReadGenerationAvailability(undefined,
        { symbol, requestedTrigger: activationAiReadSchedule.trigger }).allowed) {
        const activatedAt = (this.watchlistStore.getEntry(symbol) ?? activatedEntry).activatedAt;
        this.recordTradersLinkAiReadRunOutcome({
          symbol,
          trigger: activationAiReadSchedule.trigger,
          stage: "activation",
          outcome: "expected",
          reason: "Activation completed and an initial AI Read was expected to start.",
          dedupeKey: `activation-expected:${symbol}:${activatedAt ?? "unknown"}`,
        });
      }
      this.scheduleTradersLinkAiRead(
        symbol,
        activationAiReadSchedule.force,
        activationAiReadSchedule.trigger,
      );
      return this.watchlistStore.getEntry(symbol) ?? activatedEntry;
    } catch (error) {
      if (error instanceof ActivationCancelledError) {
        this.persistWatchlist();
        this.emitLifecycle("activation_failed", {
          symbol,
          threadId: preparedThread?.threadId ?? existing?.discordThreadId ?? null,
          details: {
            error: error.message,
          },
        });
        throw error;
      }

      this.watchlistStore.setEntries(rollbackEntries);
      this.activeSnapshotState.delete(symbol);
      this.potentialMoveReadBySymbol.delete(symbol);
      this.tradeSetupThesisReadBySymbol.delete(symbol);
      this.chartThesisLevelOutputBySymbol.delete(symbol);
      this.chartThesisSeriesMapBySymbol.delete(symbol);
      this.aiReadHistoricalHigh.delete(symbol);
      this.recentWebsiteArticleFreshnessBySymbol.delete(symbol);
      this.pressReleaseCatalystContextBySymbol.delete(symbol);
      this.priorRegularCloseBySymbol.delete(symbol);
      this.priorRegularCloseRefreshInFlight.delete(symbol);
      this.lastPriorRegularCloseRefreshAt.delete(symbol);
      await this.restartMonitoring().catch((restartError) => {
        const restartMessage = restartError instanceof Error ? restartError.message : String(restartError);
        console.error(
          `[ManualWatchlistRuntimeManager] Failed to remove incomplete activation ${symbol} from monitoring: ${restartMessage}`,
        );
      });
      const message = error instanceof Error ? error.message : String(error);
      if (preparedThread) {
        this.watchlistStore.upsertManualEntry({
          symbol,
          tags: watchlistTagsForActivation(input),
          watchlistGroup: watchlistGroupForActivation(input),
          note: input.note,
          discordThreadId: preparedThread.threadId,
          active: false,
          lifecycle: "activation_failed",
          activatedAt: Date.now(),
          refreshPending: false,
          lastError: message,
          operationStatus: "activation failed",
        });
        this.emitLifecycle("activation_marked_failed", {
          symbol,
          threadId: preparedThread.threadId,
          details: {
            error: message,
          },
        });
        if (/no usable candle series|no candles were returned|candle validation failed/i.test(message)) {
          const currentEntry = this.watchlistStore.getEntry(symbol);
          void this.liveWatchlistPublisher?.publish(
            buildLiveWatchlistLevelsUnavailablePatch({
              symbol,
              timestamp: Date.now(),
              currentPrice: currentEntry?.lastPrice ?? null,
            }),
          ).catch((publishError) => {
            const publishMessage = publishError instanceof Error ? publishError.message : String(publishError);
            console.warn(
              `[ManualWatchlistRuntimeManager] Failed to publish unavailable level state for ${symbol}: ${publishMessage}`,
            );
          });
        }
      }
      this.persistWatchlist();
      this.emitLifecycle("activation_failed", {
        symbol,
        threadId: preparedThread?.threadId ?? existing?.discordThreadId ?? null,
        details: {
          error: message,
        },
      });
      throw error;
    }
  }

  private async publishRecentWebsiteArticles(symbol: string): Promise<void> {
    const normalizedSymbol = normalizeSymbol(symbol);
    try {
      const result = await publishRecentWebsiteArticlesForSymbol({
        symbol: normalizedSymbol,
        publisher: this.liveWatchlistPublisher,
        execFileImpl: this.options.recentWebsiteArticlesExecFileImpl,
      });
      if (result) {
        this.aiReadResearchBySymbol.set(normalizedSymbol, result);
      }
      const freshness = result
        ? deriveRecentWebsiteArticleCatalystFreshness({ result })
        : "lookup_unavailable";
      const catalystContext = await this.lookupPressReleaseCatalystContext(normalizedSymbol);
      const previousFreshness = this.recentWebsiteArticleFreshnessBySymbol.get(normalizedSymbol);
      const previousCatalystContext = this.pressReleaseCatalystContextBySymbol.get(normalizedSymbol);
      this.recentWebsiteArticleFreshnessBySymbol.set(normalizedSymbol, freshness);
      if (catalystContext) {
        this.pressReleaseCatalystContextBySymbol.set(normalizedSymbol, catalystContext);
      } else {
        this.pressReleaseCatalystContextBySymbol.delete(normalizedSymbol);
      }
      if (
        previousFreshness === freshness &&
        JSON.stringify(previousCatalystContext ?? null) === JSON.stringify(catalystContext ?? null)
      ) {
        return;
      }
      this.refreshPotentialMoveReadFromStoredChartContext(normalizedSymbol);
      this.publishWebsiteSnapshotRefresh(normalizedSymbol, Date.now());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to refresh catalyst-aware trader read for ${normalizedSymbol}: ${message}`,
      );
    }
  }

  private pressReleaseCatalystContextEnabled(): boolean {
    if (this.options.pressReleaseCatalystContextEnabled !== undefined) {
      return this.options.pressReleaseCatalystContextEnabled;
    }
    const raw = process.env.TRADERSLINK_PRESS_RELEASE_CATALYST_CONTEXT_ENABLED?.trim().toLowerCase();
    return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
  }

  private async lookupPressReleaseCatalystContext(symbol: string): Promise<PressReleaseCatalystContext | null> {
    if (!this.pressReleaseCatalystContextEnabled()) {
      return null;
    }
    const referenceDate = newYorkDateKeyForTimestamp(Date.now());
    if (!referenceDate) {
      return null;
    }
    const context = await lookupPressReleaseCatalystContextForSymbol({
      symbol,
      referenceDate,
      lookbackDays: 7,
      lookaheadDays: 1,
      enabled: true,
      execFileImpl: this.options.pressReleaseCatalystExecFileImpl,
    });
    return context.timing === "lookup_unavailable" ? null : context;
  }

  private publishWebsiteSnapshotRefresh(symbol: string, timestamp: number): void {
    if (!this.liveWatchlistPublisher || !this.isEntryActive(symbol) || !this.options.levelStore.getLevels(symbol)) {
      return;
    }

    const patch = this.applyLiveTraderReadCardVisibility(
      buildLiveWatchlistSnapshotPatch(
        this.buildLevelSnapshotPayload(symbol, timestamp),
        { pullbackReadEnabled: this.options.pullbackReadEnabled },
      ),
    );
    void this.liveWatchlistPublisher.publish(patch).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish catalyst-aware website snapshot for ${symbol}: ${message}`,
      );
    });
  }

  private async publishActivationWebsiteSnapshot(
    symbol: string,
    timestamp: number,
    preserveExistingOnReactivation = false,
  ): Promise<void> {
    if (!this.liveWatchlistPublisher || !this.options.levelStore.getLevels(symbol)) {
      return;
    }
    const patch = this.applyLiveTraderReadCardVisibility(
      buildLiveWatchlistSnapshotPatch(
        this.buildLevelSnapshotPayload(symbol, timestamp),
        { pullbackReadEnabled: this.options.pullbackReadEnabled },
      ),
    );
    await this.liveWatchlistPublisher.publish({
      ...patch,
      firstPostedAt: timestamp,
      publicationPrice: this.publicationPrice(symbol),
      indicatorPublicationIdentity: watchlistIndicatorPublicationIdentity(this.watchlistStore.getEntry(symbol)?.indicatorPublicationIdentity),
      watchlistGroup: getWatchlistEntrySessionGroup(
        this.watchlistStore.getEntry(symbol) ?? {
          activatedAt: timestamp,
          tags: [],
          note: undefined,
          watchlistGroup: "main",
        },
      ),
      watchlistSlotState: "active",
      reversalWatchEligible: false,
      reversalWatchAttemptReady: false,
      reversalWatchlistVisible: this.reversalWatchlistVisible,
      topRegularWatchlistVisible: this.topRegularWatchlistVisible,
      ...(preserveExistingOnReactivation ? { preserveExistingOnReactivation: true } : {}),
    });
  }

  private readonly overnightQuoteAttemptEpochs = new Map<string, { epoch: number; attemptedAt: number; reference?: WatchlistEntry["overnightLevelReference"] }>();

  private async captureOvernightLevelReference(symbol: string, activationEpoch?: number): Promise<void> {
    const now = this.options.now?.() ?? Date.now();
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry || overnightResumeAfter(now) === null || (entry.overnightQuoteAttemptedAt ?? 0) >= (entry.activatedAt ?? now)) return;
    const attempted = this.overnightQuoteAttemptEpochs.get(symbol);
    if (activationEpoch !== undefined && attempted?.epoch === activationEpoch) {
      this.watchlistStore.patchEntry(symbol, { overnightQuoteAttemptedAt: attempted.attemptedAt, overnightLevelReference: attempted.reference });
      this.persistWatchlist();
      return;
    }
    if (activationEpoch !== undefined) this.overnightQuoteAttemptEpochs.set(symbol, { epoch: activationEpoch, attemptedAt: now });
    const cycleId = entry.publicationReview?.cycleId;
    this.watchlistStore.patchEntry(symbol, { overnightQuoteAttemptedAt: now, overnightLevelReference: undefined });
    this.persistWatchlist();
    const reference = await loadPlatformOvernightQuote(symbol, now);
    this.assertActivationCurrent(symbol, activationEpoch);
    const current = this.watchlistStore.getEntry(symbol);
    if (!current || current.lifecycle === "inactive" || current.activatedAt !== entry.activatedAt || current.publicationReview?.cycleId !== cycleId || current.overnightQuoteAttemptedAt !== now) return;
    if (reference && !isFreshDaySessionQuote(reference, current.lastPriceUpdateAt ?? 0)
      && !hasNewerLiveOvernightPrice({ overnightEnabled: this.options.overnightLivePricesEnabled?.() === true,
        referenceCheckedAt: reference.checkedAt, referenceObservedAt: reference.observedAt, observedAt: current.lastPriceUpdateAt ?? 0,
        now: this.options.now?.() ?? Date.now() })) {
      if (activationEpoch !== undefined) this.overnightQuoteAttemptEpochs.set(symbol, { epoch: activationEpoch, attemptedAt: now, reference });
      this.watchlistStore.patchEntry(symbol, { overnightLevelReference: reference });
      this.persistWatchlist();
    }
  }

  private overnightLevelPatch(symbol: string, timestamp: number): LiveWatchlistCardPatch | null {
    const reference = this.watchlistStore.getEntry(symbol)?.overnightLevelReference;
    if (!reference) return null;
    const patch = buildLiveWatchlistSnapshotPatch(this.buildLevelSnapshotPayload(symbol, timestamp, reference.price), { pullbackReadEnabled: this.options.pullbackReadEnabled });
    if (patch.levelMap) patch.levelMap = { ...patch.levelMap, overnightReference: reference };
    return patch;
  }

  private applyLiveTraderReadCardVisibility(patch: LiveWatchlistCardPatch): LiveWatchlistCardPatch {
    const overnight = patch.levelMap ? this.overnightLevelPatch(patch.symbol, patch.updatedAt) : null;
    if (overnight?.levelMap) {
      const cards = { ...patch.cards };
      for (const key of ["nearestSupportResistance", "fullLadder"] as const) {
        const mapped = overnight.cards[key];
        if (mapped) cards[key] = { ...mapped, priceWhenPosted: patch.cards[key]?.priceWhenPosted ?? null };
      }
      patch = { ...patch, levelMap: overnight.levelMap, cards };
    }
    const entry = this.watchlistStore.getEntry(patch.symbol);
    const lifecycleLabelsVisible = this.lifecycleLabelsVisibleForSymbol(
      patch.symbol,
      patch.updatedAt,
    );
    const websitePatch = {
      ...patch,
      ...(entry ? { watchlistGroup: getWatchlistEntrySessionGroup(entry), indicatorCardVisible: entry.indicatorCardVisible !== false } : {}),
      potentialGainCardVisible: this.potentialGainCardVisible,
      failureRecoveryVisible: this.failureRecoveryVisible,
      watchlistLifecycleLabelsVisible: lifecycleLabelsVisible,
      reversalWatchlistVisible: this.reversalWatchlistVisible,
      topRegularWatchlistVisible: this.topRegularWatchlistVisible,
    };
    if (this.liveTraderReadCardVisible) {
      return websitePatch;
    }
    return {
      ...websitePatch,
      cards: {
        ...websitePatch.cards,
        liveTraderRead: null,
      },
    };
  }

  private async publishLiveTraderReadCardRemoval(symbol: string, timestamp: number): Promise<void> {
    if (!this.liveWatchlistPublisher) {
      return;
    }

    try {
      await this.liveWatchlistPublisher.publish({
        symbol,
        status: "live",
        updatedAt: timestamp,
        cards: {
          liveTraderRead: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to hide website trader read card for ${symbol}: ${message}`,
      );
    }
  }

  private publishWebsiteTickerStatus(
    symbol: string,
    status: LiveWatchlistStatus,
    firstPostedAt?: number | null,
  ): void {
    if (!this.liveWatchlistPublisher) {
      return;
    }

    const patch = buildLiveWatchlistStatusPatch({
      symbol,
      status,
      firstPostedAt,
      ...(this.watchlistStore.getEntry(symbol)
        ? {
            watchlistGroup: getWatchlistEntrySessionGroup(
              this.watchlistStore.getEntry(symbol)!,
            ),
          }
        : {}),
      potentialGainCardVisible: this.potentialGainCardVisible,
      failureRecoveryVisible: this.failureRecoveryVisible,
      watchlistLifecycleLabelsVisible:
        this.lifecycleLabelsVisibleForSymbol(symbol),
      reversalWatchlistVisible: this.reversalWatchlistVisible,
      topRegularWatchlistVisible: this.topRegularWatchlistVisible,
    });
    void this.liveWatchlistPublisher.publish(patch).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish website status for ${symbol}: ${message}`,
      );
    });
  }

  private async publishWebsiteTickerDeactivation(symbol: string, timestamp: number): Promise<void> {
    if (!this.liveWatchlistPublisher) {
      return;
    }

    const normalizedSymbol = normalizeSymbol(symbol);
    const levels = this.options.levelStore.getLevels(normalizedSymbol);
    // Never attach newly prepared private data to a removal. The existing
    // public snapshot, if any, is sufficient for the website's archive.
    const review = this.watchlistStore.getEntry(normalizedSymbol)?.publicationReview;
    const patch = review?.required
      ? { symbol: normalizedSymbol, status: "deactivated" as const, updatedAt: timestamp, cards: {} }
      : levels
      ? {
          ...this.applyLiveTraderReadCardVisibility(
            buildLiveWatchlistSnapshotPatch(
              this.buildLevelSnapshotPayload(normalizedSymbol, timestamp),
              { pullbackReadEnabled: this.options.pullbackReadEnabled },
            ),
          ),
          status: "deactivated" as const,
          updatedAt: timestamp,
        }
      : buildLiveWatchlistStatusPatch({
          symbol: normalizedSymbol,
          status: "deactivated",
          updatedAt: timestamp,
        });

    try {
      await this.liveWatchlistPublisher.publish(patch);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish website deactivation for ${normalizedSymbol}: ${message}`,
      );
    }
  }

  private technicalContextStateKey(context: TechnicalContext): string {
    return [
      context.confidence,
      context.aboveVwap,
      context.aboveEma9,
      context.aboveEma20,
      this.technicalContextDistanceBucket(context.priceVsVwapPct),
      this.technicalContextDistanceBucket(context.priceVsEma9Pct),
      this.technicalContextDistanceBucket(context.priceVsEma20Pct),
    ].join("|");
  }

  private technicalContextDistanceBucket(value: number | null): string {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return "n/a";
    }

    const absValue = Math.abs(value);
    if (absValue <= 0.5) {
      return "testing";
    }
    if (absValue <= 2) {
      return "near";
    }
    if (absValue <= 5) {
      return "approaching";
    }
    return "extended";
  }

  private pullbackVolumeRatioBucket(value: unknown): string {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return "n/a";
    }
    if (value < 0.75) {
      return "thin";
    }
    if (value < 1.2) {
      return "normal";
    }
    if (value < 1.4) {
      return "building";
    }
    if (value < 2) {
      return "expanding";
    }
    if (value < 4) {
      return "strong";
    }
    return "surge";
  }

  private publishWebsiteTechnicalContext(update: LivePriceUpdate): void {
    if (!this.liveWatchlistPublisher) {
      return;
    }

    const technicalContext = this.technicalContextBySymbol.get(update.symbol);
    if (!technicalContext) {
      return;
    }

    const refreshedContext = refreshTechnicalContextForPrice(technicalContext, update.lastPrice);
    const stateKey = this.technicalContextStateKey(refreshedContext);
    const previousStateKey = this.lastWebsiteTechnicalContextStateKey.get(update.symbol);
    const firstPublish = previousStateKey === undefined;
    const relationChanged = !firstPublish && previousStateKey !== stateKey;
    const lastPublishedAt = this.lastWebsiteTechnicalContextPublishAt.get(update.symbol) ?? 0;
    if (
      !firstPublish &&
      !relationChanged &&
      update.timestamp - lastPublishedAt < WEBSITE_TECHNICAL_CONTEXT_PUBLISH_INTERVAL_MS
    ) {
      return;
    }

    const patch = buildLiveWatchlistTechnicalContextPatch({
      symbol: update.symbol,
      timestamp: update.timestamp,
      currentPrice: update.lastPrice,
      technicalContext: refreshedContext,
    });
    if (!patch) {
      return;
    }

    this.lastWebsiteTechnicalContextPublishAt.set(update.symbol, update.timestamp);
    this.lastWebsiteTechnicalContextStateKey.set(update.symbol, stateKey);
    void this.liveWatchlistPublisher.publish(patch).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish technical context for ${update.symbol}: ${message}`,
      );
    });
  }

  private pullbackReadStateKey(patch: NonNullable<ReturnType<typeof buildLiveWatchlistPullbackReadPatch>>): string {
    const metadata = patch.cards.liveTraderRead?.metadata ?? {};
    return [
      patch.watchlistLifecycle?.status,
      patch.watchlistLifecycle?.reason,
      metadata.pullbackPhase,
      metadata.pullbackConfidence,
      metadata.pullbackFallback1,
      metadata.pullbackFallback2,
      metadata.pullbackFallback3,
      metadata.pullbackContinuationTrigger,
      metadata.pullbackNextPathResistance,
      metadata.pullbackVolumeLabel,
      metadata.tradeSetupReadMode,
      metadata.tradeSetupThesisSource,
      metadata.tradeSetupType,
      metadata.tradeSetupState,
      metadata.tradeSetupActionable,
      metadata.tradeSetupZoneLow,
      metadata.tradeSetupZoneHigh,
      metadata.tradeSetupTrigger,
      metadata.tradeSetupInvalidation,
      metadata.tradeSetupTarget1,
      metadata.tradeSetupFirstTargetRewardRisk,
      metadata.tradeSetupFirstObstacle,
      metadata.tradeSetupNearestBarrierRewardRisk,
      metadata.tradeSetupInterveningBarrierCount,
      metadata.tradeSetupPrimaryBlocker,
      metadata.tradeSetupMarketStructureBias,
      metadata.tradeSetupMarketStructureFormalTimeframes,
      metadata.tradeSetupMarketStructureStable5mState,
      metadata.tradeSetupMarketStructureTacticalFormalMetadataOnly,
      this.pullbackVolumeRatioBucket(metadata.pullbackVolumeRatio),
      this.technicalContextDistanceBucket(
        typeof metadata.pullbackPriceVsVwapPct === "number" ? metadata.pullbackPriceVsVwapPct : null,
      ),
      this.technicalContextDistanceBucket(
        typeof metadata.pullbackPriceVsEma9Pct === "number" ? metadata.pullbackPriceVsEma9Pct : null,
      ),
      this.technicalContextDistanceBucket(
        typeof metadata.pullbackPriceVsEma20Pct === "number" ? metadata.pullbackPriceVsEma20Pct : null,
      ),
    ].join("|");
  }

  private publishWebsitePullbackTraderRead(args: {
    symbol: string;
    timestamp: number;
    currentPrice: number;
    technicalContext: TechnicalContext;
    volumeRead?: LiveWatchlistPullbackVolumeRead | null;
  }): void {
    const pullbackReadEnabled = this.pullbackReadEnabled();
    const tradeSetupReadMode = resolveLiveWatchlistTradeSetupReadMode();
    const watchlistEntry = this.watchlistStore.getEntry(args.symbol);
    const lifecycleLabelsVisible = this.lifecycleLabelsVisibleForSymbol(
      args.symbol,
      args.timestamp,
    );
    const reversalWatchEntry = watchlistEntry?.tags.includes("auto-reversal-watch") === true;
    // Only the separate reversal workflow still consumes this legacy calculation.
    if (!reversalWatchEntry) return;
    if (
      !this.liveWatchlistPublisher ||
      (!pullbackReadEnabled && tradeSetupReadMode === "off" && !reversalWatchEntry) ||
      (!this.liveTraderReadCardVisible &&
        !lifecycleLabelsVisible &&
        !reversalWatchEntry)
    ) {
      return;
    }

    const snapshotState = this.activeSnapshotState.get(args.symbol);
    const levelsOutput = this.options.levelStore.getLevels(args.symbol);
    const availableTimeframes = levelsOutput?.metadata.availableTimeframes ??
      (["daily", "4h", "5m"] as const).filter(
        (timeframe) => levelsOutput?.metadata.providerByTimeframe[timeframe] !== undefined,
      );
    const levelCoverage = levelsOutput?.metadata.coverage ??
      (availableTimeframes.length === 3 ? "full" : "limited");
    const roleFlipCandles = this.technicalContextCandleStore.getCandles(args.symbol);
    const priorRegularClose = this.priorRegularCloseBySymbol.get(args.symbol) ?? null;
    this.refreshTradeSetupThesisReadForSymbol({
      symbol: args.symbol,
      currentPrice: args.currentPrice,
      fiveMinuteCandles: roleFlipCandles,
      evaluatedAt: args.timestamp,
    });
    const patch = buildLiveWatchlistPullbackReadPatch({
      symbol: args.symbol,
      timestamp: args.timestamp,
      currentPrice: args.currentPrice,
      supportZones: this.getWebsiteTickerSupportReferences(args.symbol, snapshotState),
      resistanceZones: this.getWebsiteTickerResistanceReferences(args.symbol, snapshotState),
      technicalContext: args.technicalContext,
      volumeRead: args.volumeRead,
      potentialMoveRead: this.potentialMoveReadBySymbol.get(args.symbol) ?? null,
      tradeSetupThesisRead: this.tradeSetupThesisReadBySymbol.get(args.symbol) ?? null,
      marketStructure: this.getMarketStructureSnapshot(args.symbol),
      pullbackReadEnabled,
      includeLifecycle: lifecycleLabelsVisible || reversalWatchEntry,
      tradeSetupReadMode,
      specialLevels: this.resolveWebsiteSpecialLevels(args.symbol, levelsOutput),
      priorRegularClosePrice: priorRegularClose?.price ?? null,
      aiRead: this.aiReadLifecyclePlanBySymbol.get(args.symbol) ?? null,
      dataQuality: {
        status: levelCoverage,
        availableTimeframes: [...availableTimeframes],
        flags: levelsOutput?.metadata.dataQualityFlags ?? [],
      },
      roleFlipContext: {
        ...buildRecentAtrRoleFlipContext(roleFlipCandles, args.currentPrice, args.timestamp),
        tickSize: inferredSmallCapTickSize(args.currentPrice),
      },
    });
    if (!patch) {
      return;
    }

    const websitePatch = this.applyLiveTraderReadCardVisibility(patch);
    const stateKey = this.pullbackReadStateKey(websitePatch);
    const previousStateKey = this.lastWebsitePullbackReadStateKey.get(args.symbol);
    const lastPublishedAt = this.lastWebsitePullbackReadPublishAt.get(args.symbol) ?? 0;
    if (
      previousStateKey === stateKey &&
      args.timestamp - lastPublishedAt < WEBSITE_PULLBACK_READ_PUBLISH_INTERVAL_MS
    ) {
      return;
    }

    this.lastWebsitePullbackReadStateKey.set(args.symbol, stateKey);
    this.lastWebsitePullbackReadPublishAt.set(args.symbol, args.timestamp);
    void this.liveWatchlistPublisher.publish(websitePatch).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish pullback trader read for ${args.symbol}: ${message}`,
      );
    });
  }

  private resolveLiveVolumeRead(
    symbol: string,
    fallback: LiveWatchlistPullbackVolumeRead | null,
    timestamp: number,
  ): LiveWatchlistPullbackVolumeRead | null {
    if (fallback && fallback.label !== "unknown" && fallback.relativeVolumeRatio !== null) {
      return fallback;
    }
    const premarketRead = this.premarketVolumeReadBySymbol.get(symbol);
    if (
      classifyUsEquityMarketSession(timestamp).session === "premarket" &&
      premarketRead &&
      timestamp - premarketRead.observedAt <= 6 * 60 * 1000
    ) {
      return premarketRead.read;
    }
    return null;
  }

  private refreshPriorRegularClose(symbolInput: string, timestamp = Date.now()): void {
    const symbol = normalizeSymbol(symbolInput);
    if (this.priorRegularCloseBySymbol.has(symbol) || this.priorRegularCloseRefreshInFlight.has(symbol)) {
      return;
    }
    const stockContextProvider = this.options.stockContextProvider;
    if (!stockContextProvider) {
      return;
    }
    const lastAttemptAt = this.lastPriorRegularCloseRefreshAt.get(symbol) ?? 0;
    if (lastAttemptAt > 0 && timestamp - lastAttemptAt < PRIOR_REGULAR_CLOSE_REFRESH_INTERVAL_MS) {
      return;
    }

    this.lastPriorRegularCloseRefreshAt.set(symbol, timestamp);
    this.priorRegularCloseRefreshInFlight.add(symbol);
    void stockContextProvider.getThreadPreview(symbol)
      .then((preview) => {
        const priorRegularClose = resolvePriorRegularCloseReference(preview);
        if (priorRegularClose) {
          this.priorRegularCloseBySymbol.set(symbol, priorRegularClose);
          const entry = this.watchlistStore.getEntry(symbol);
          if (
            entry?.active &&
            typeof entry.lastPrice === "number" &&
            Number.isFinite(entry.lastPrice) &&
            entry.lastPrice > 0 &&
            typeof entry.lastPriceUpdateAt === "number" &&
            Number.isFinite(entry.lastPriceUpdateAt) &&
            entry.lastPriceUpdateAt > 0
          ) {
            this.publishLiveTickerData({
              symbol,
              // Prior-close lookup changes card context, not the quote itself.
              // Reuse the actual price observation so stale restored data can
              // never outrank a newer trade in the website's monotonic store.
              timestamp: entry.lastPriceUpdateAt,
              lastPrice: entry.lastPrice,
            }, { force: true });
          }
        } else {
          this.priorRegularCloseBySymbol.delete(symbol);
        }
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[ManualWatchlistRuntimeManager] Failed to refresh prior regular close for ${symbol}: ${message}`);
      })
      .finally(() => {
        this.priorRegularCloseRefreshInFlight.delete(symbol);
      });
  }

  private publishLiveTickerData(
    update: LivePriceUpdate,
    options: { force?: boolean } = {},
  ): void {
    if (!this.liveWatchlistPublisher?.publishTickerData) {
      return;
    }
    if (this.watchlistStore.getEntry(update.symbol)?.lifecycle === "inactive") {
      return;
    }

    const lastPublishedAt = this.lastWebsiteTickerDataPublishAt.get(update.symbol) ?? 0;
    // Unit fixtures use small synthetic timestamps; keep those deterministic
    // while applying the production throttle to epoch-millisecond observations.
    const isProductionTimestamp = update.timestamp >= 1_000_000_000_000;
    if (
      !options.force &&
      this.options.realtimeTickerPrices?.() !== true &&
      isProductionTimestamp &&
      update.timestamp - lastPublishedAt < WEBSITE_TICKER_DATA_PUBLISH_INTERVAL_MS
    ) {
      return;
    }

    const snapshotState = this.activeSnapshotState.get(update.symbol);
    this.refreshPriorRegularClose(update.symbol, update.timestamp);
    const priorRegularClose = this.priorRegularCloseBySymbol.get(update.symbol) ?? null;
    const levelsOutput = this.options.levelStore.getLevels(update.symbol);
    const availableTimeframes = levelsOutput?.metadata.availableTimeframes ??
      (["daily", "4h", "5m"] as const).filter(
        (timeframe) => levelsOutput?.metadata.providerByTimeframe[timeframe] !== undefined,
      );
    const levelCoverage = levelsOutput?.metadata.coverage ??
      (availableTimeframes.length === 3 ? "full" : "limited");
    const storedTechnicalContext = this.technicalContextBySymbol.get(update.symbol) ?? null;
    const refreshedTechnicalContext = storedTechnicalContext
      ? refreshTechnicalContextForPrice(storedTechnicalContext, update.lastPrice)
      : null;
    const roleFlipCandles = this.technicalContextCandleStore.getCandles(update.symbol);
    const previousMarketDataRevision = this.lastWebsiteTickerDataRevision.get(update.symbol) ?? -1;
    const previousMarketDataObservedAt = this.lastWebsiteTickerDataObservedAt.get(update.symbol);
    const observedAtRevisionBase = Math.max(0, Math.trunc(update.timestamp)) * 1_000;
    const marketDataRevision =
      previousMarketDataObservedAt === undefined || update.timestamp > previousMarketDataObservedAt
        ? Math.max(observedAtRevisionBase, previousMarketDataRevision + 1)
        : options.force || this.options.realtimeTickerPrices?.() === true
          ? previousMarketDataRevision + 1
          : previousMarketDataRevision;
    const haltState = this.tickerHaltStateBySymbol.get(normalizeSymbol(update.symbol));
    const patch = buildLiveWatchlistTickerDataPatch({
      symbol: update.symbol,
      lastPrice: update.lastPrice,
      timestamp: update.timestamp,
      marketDataRevision,
      marketDataStatus: haltState?.status ?? "live",
      marketDataStatusUpdatedAt: haltState?.updatedAt,
      marketDataStatusReason: haltState?.reason,
      supportZones: this.getWebsiteTickerSupportReferences(update.symbol, snapshotState),
      resistanceZones: this.getWebsiteTickerResistanceReferences(update.symbol, snapshotState),
      volume: update.volume,
      priorRegularClosePrice: priorRegularClose?.price ?? null,
      priorRegularCloseSource: priorRegularClose?.source ?? null,
      specialLevels: this.resolveWebsiteSpecialLevels(update.symbol, levelsOutput),
      technicalContext: refreshedTechnicalContext,
      dataQuality: {
        status: levelCoverage,
        availableTimeframes: [...availableTimeframes],
        flags: levelsOutput?.metadata.dataQualityFlags ?? [],
        ...(levelCoverage === "limited"
          ? { message: "Limited-history map: verify missing higher-timeframe structure manually." }
          : {}),
      },
      roleFlipContext: {
        ...buildRecentAtrRoleFlipContext(roleFlipCandles, update.lastPrice, update.timestamp),
        tickSize: inferredSmallCapTickSize(update.lastPrice),
      },
    });
    if (!patch) {
      return;
    }

    const overnight = this.overnightLevelPatch(update.symbol, update.timestamp);
    if (overnight?.levelMap) {
      patch.levelMap = overnight.levelMap;
      patch.nearestSupport = overnight.levelMap.nearestSupport?.price ?? null;
      patch.nearestResistance = overnight.levelMap.nearestResistance?.price ?? null;
      patch.nearestSupportLabel = overnight.levelMap.nearestSupport?.label ?? null;
      patch.nearestResistanceLabel = overnight.levelMap.nearestResistance?.label ?? null;
    }
    this.lastWebsiteTickerDataPublishAt.set(update.symbol, update.timestamp);
    if (
      previousMarketDataObservedAt === undefined ||
      update.timestamp > previousMarketDataObservedAt ||
      marketDataRevision > previousMarketDataRevision
    ) {
      this.lastWebsiteTickerDataObservedAt.set(update.symbol, update.timestamp);
      this.lastWebsiteTickerDataRevision.set(update.symbol, marketDataRevision);
    }
    // Keep technical context in memory for ATR/role-flip and AI boundary
    // calculations, but do not continuously publish the hidden legacy card.
    // It is still published when that surface or lifecycle/reversal context is
    // explicitly enabled.
    const publishTechnicalContext =
      this.liveTraderReadCardVisible ||
      this.watchlistLifecycleLabelsVisible ||
      this.watchlistStore.getEntry(update.symbol)?.tags.includes("auto-reversal-watch") === true;
    if (publishTechnicalContext) {
      this.publishWebsiteTechnicalContext(update);
    }
    const technicalContext = this.technicalContextBySymbol.get(update.symbol);
    if (technicalContext && this.watchlistStore.getEntry(update.symbol)?.tags.includes("auto-reversal-watch") === true) {
      const yahooLiveVolumeRead =
        typeof update.volume === "number" && Number.isFinite(update.volume) && update.volume > 0
          ? buildPullbackVolumeRead(this.technicalContextCandleStore.getCandles(update.symbol), {
              nowMs: update.timestamp,
            })
          : null;
      const liveVolumeRead = this.resolveLiveVolumeRead(
        update.symbol,
        yahooLiveVolumeRead,
        update.timestamp,
      );
      this.publishWebsitePullbackTraderRead({
        symbol: update.symbol,
        timestamp: update.timestamp,
        currentPrice: update.lastPrice,
        technicalContext: refreshTechnicalContextForPrice(technicalContext, update.lastPrice),
        volumeRead: liveVolumeRead,
      });
    }
    void this.liveWatchlistPublisher.publishTickerData({
      ...patch,
      ...(this.watchlistStore.getEntry(update.symbol)
        ? {
            watchlistGroup: getWatchlistEntrySessionGroup(
              this.watchlistStore.getEntry(update.symbol)!,
            ),
          }
        : {}),
      potentialGainCardVisible: this.potentialGainCardVisible,
      failureRecoveryVisible: this.failureRecoveryVisible,
      watchlistLifecycleLabelsVisible:
        this.lifecycleLabelsVisibleForSymbol(update.symbol, update.timestamp),
      reversalWatchlistVisible: this.reversalWatchlistVisible,
      topRegularWatchlistVisible: this.topRegularWatchlistVisible,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[ManualWatchlistRuntimeManager] Failed to publish live ticker data for ${update.symbol}: ${message}`,
      );
    });
  }

  private shouldAutoRetryActivation(error: unknown, attempt: number): boolean {
    return error instanceof LevelSeedTimeoutError && attempt < this.activationMaxAutoRetries;
  }

  private buildRetryThread(thread: DiscordThreadRoutingResult): DiscordThreadRoutingResult {
    return {
      threadId: thread.threadId,
      reused: true,
      recovered: thread.recovered,
      created: false,
    };
  }

  private async runQueuedActivationWithRetry(
    input: ManualWatchlistActivationInput,
    initialRollbackEntries: WatchlistEntry[],
    thread: DiscordThreadRoutingResult,
    activationEpoch: number,
  ): Promise<void> {
    const symbol = normalizeSymbol(input.symbol);
    let attempt = 0;
    let retryThread = thread;
    let rollbackEntries = initialRollbackEntries;

    while (true) {
      try {
        await this.performActivation(input, rollbackEntries, retryThread, activationEpoch);
        return;
      } catch (error) {
        if (!this.shouldAutoRetryActivation(error, attempt)) {
          throw error;
        }

        attempt += 1;
        const message = error instanceof Error ? error.message : String(error);
        const retryMessage = `Retrying after level seeding timeout (${attempt}/${this.activationMaxAutoRetries}).`;
        this.watchlistStore.upsertManualEntry({
          symbol,
          tags: watchlistTagsForActivation(input),
          watchlistGroup: watchlistGroupForActivation(input),
          note: input.note,
          discordThreadId: thread.threadId,
          active: false,
          lifecycle: "activation_failed",
          activatedAt: this.watchlistStore.getEntry(symbol)?.activatedAt ?? Date.now(),
          refreshPending: false,
          lastError: `${retryMessage} Last error: ${message}`,
          operationStatus: "waiting to retry activation",
        });
        this.persistWatchlist();
        this.emitLifecycle("activation_retry_scheduled", {
          symbol,
          threadId: thread.threadId,
          details: {
            attempt,
            maxRetries: this.activationMaxAutoRetries,
            retryDelayMs: this.activationAutoRetryDelayMs,
            error: message,
          },
        });

        if (this.activationAutoRetryDelayMs > 0) {
          await delay(this.activationAutoRetryDelayMs);
        }
        this.assertActivationCurrent(symbol, activationEpoch);

        this.watchlistStore.upsertManualEntry({
          symbol,
          tags: watchlistTagsForActivation(input),
          watchlistGroup: watchlistGroupForActivation(input),
          note: input.note,
          discordThreadId: thread.threadId,
          active: false,
          lifecycle: "activating",
          activatedAt: this.watchlistStore.getEntry(symbol)?.activatedAt ?? Date.now(),
          refreshPending: true,
          lastError: retryMessage,
          operationStatus: "retrying activation",
        });
        this.persistWatchlist();
        retryThread = this.buildRetryThread(thread);
        rollbackEntries = this.watchlistStore.getEntries();
      }
    }
  }

  async activateSymbol(input: ManualWatchlistActivationInput): Promise<WatchlistEntry> {
    if (this.shouldPreparePrivateActivation(input)) return this.preparePrivateActivation(input);
    return this.performActivation({ ...input, aiReadAdmission: this.captureAiReadAdmission(input) }, this.watchlistStore.getEntries());
  }

  private captureAiReadAdmission(input?: Pick<ManualWatchlistActivationInput, "source">): NonNullable<WatchlistEntry["aiReadAdmission"]> {
    const timestamp = this.options.now?.() ?? Date.now();
    const session = classifyUsEquityMarketSession(timestamp).session;
    const settings = this.tradersLinkAiReadGenerationSettings;
    return { timestamp, session, initialGenerationEnabled: !(session === "closed" && input?.source === "auto") && requiresInitialWatchlistReview({
      reviewEnabled: true, generationEnabled: settings.enabled, session,
      premarketEnabled: settings.premarketEnabled, regularEnabled: settings.regularEnabled,
      postmarketEnabled: settings.postmarketEnabled,
    }) };
  }

  private shouldPreparePrivateActivation(input: ManualWatchlistActivationInput): boolean {
    if (this.watchlistStore.getEntry(normalizeSymbol(input.symbol))?.active) return false;
    if (input.watchlistGroup === "private" || input.generateAnalysis === false) return true;
    if (input.source === "auto" && classifyUsEquityMarketSession(this.options.now?.() ?? Date.now()).session === "closed") return false;
    const settings = this.tradersLinkAiReadGenerationSettings;
    return requiresInitialWatchlistReview({
      reviewEnabled: this.reviewBeforePublishingEnabled || this.analysisFormat === "simple", generationEnabled: settings.enabled,
      session: classifyUsEquityMarketSession(this.options.now?.() ?? Date.now()).session,
      premarketEnabled: settings.premarketEnabled, regularEnabled: settings.regularEnabled,
      postmarketEnabled: settings.postmarketEnabled,
    });
  }

  private async preparePrivateActivation(input: ManualWatchlistActivationInput, waitForCompletion = true): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(input.symbol);
    const reviewStore = this.options.tradersLinkAiReadReviewStore;
    if (!reviewStore) throw new Error("Owner review storage is unavailable.");
    const now = this.options.now?.() ?? Date.now();
    const existing = this.watchlistStore.getEntry(symbol);
    if (input.source === "auto" && getManualWatchlistAutoReadmissionBlockedUntil(existing, now) !== null) {
      throw new Error(`${symbol} is still in its manual-deactivation cooldown.`);
    }
    const cycleId = randomUUID();
    const activationEpoch = this.nextActivationEpoch(symbol);
    reviewStore.begin(cycleId, symbol, true, "runtime:activation");
    this.watchlistStore.upsertManualEntry({
      symbol, tags: watchlistTagsForActivation(input), watchlistGroup: watchlistGroupForActivation(input),
      note: input.note, active: true, lifecycle: "active", activatedAt: now, discordThreadId: null,
      indicatorPublicationIdentity: randomUUID(),
      lastError: null,
      publicationReview: { cycleId, required: true }, refreshPending: false,
      aiReadAdmission: { ...this.captureAiReadAdmission(input), ...(input.generateAnalysis === false ? { initialGenerationEnabled: false } : {}) },
      automaticAnalysisEnabled: input.generateAnalysis !== false, traderNotesDraft: input.traderNotes ?? "",
      tradersLinkAiReadCardVisible: input.generateAnalysis !== false,
      pendingTradersLinkAiReadGeneration: null, operationStatus: "preparing analysis",
    });
    this.watchlistStore.patchEntry(symbol, { tradersLinkAiReadBoundaryState: undefined, tradersLinkAiReadFailure: null, overnightLevelReference: undefined, overnightQuoteAttemptedAt: undefined });
    this.aiReadState.delete(symbol);
    this.aiReadInitialGenerationSuppressedSymbols.delete(symbol);
    this.persistWatchlist();
    if (input.watchlistGroup === "private") await this.liveWatchlistPublisher?.publish({symbol,updatedAt:now,watchlistGroup:"private",cards:{}});
    const assertCurrent = () => {
      this.assertActivationCurrent(symbol, activationEpoch);
      const current = this.watchlistStore.getEntry(symbol);
      if (!current?.active || current.publicationReview?.cycleId !== cycleId) throw new ActivationCancelledError(symbol);
      return current;
    };
    const completion = (async () => {
    try {
      await this.captureOvernightLevelReference(symbol, activationEpoch);
      assertCurrent();
      await this.seedLevelsForSymbol(symbol);
      await this.restartMonitoringForPreparedActivation(assertCurrent());
      if (input.generateAnalysis === false) {
        this.watchlistStore.patchEntry(symbol, { operationStatus: "notes ready for review" });
        this.persistWatchlist();
        return assertCurrent();
      }
      const priceAction = await this.buildTradersLinkAiReadPriceActionContext(symbol, now);
      assertCurrent();
      const reference = resolveTradersLinkAiReadReferenceQuote(priceAction, 0, now);
      if (!(reference.price > 0)) throw new Error("Analysis preparation failed: no usable price was returned for the requested trading session.");
      const current = assertCurrent();
      if (!current.lastPriceUpdateAt || current.lastPriceUpdateAt <= reference.dataAsOf) {
        this.watchlistStore.patchEntry(symbol, { lastPrice: reference.price, lastPriceUpdateAt: reference.dataAsOf });
      }
      this.persistWatchlist();
      const read = await this.generateTradersLinkAiRead(symbol, true, "activation", priceAction);
      assertCurrent();
      if (!read) throw new Error("Analysis could not be prepared. Review settings and refresh manually.");
    } catch (error) {
      const current = this.watchlistStore.getEntry(symbol);
      if (current?.publicationReview?.cycleId === cycleId && current.active) {
        if (!current.tradersLinkAiReadFailure) this.recordTradersLinkAiReadFailure(symbol, "preparation", "activation", error);
        this.watchlistStore.patchEntry(symbol, { operationStatus: "analysis preparation failed" });
        this.persistWatchlist();
      }
      throw error;
    }
    return assertCurrent();
    })();
    if (waitForCompletion) return completion;
    // The durable held entry is the acknowledgement. Provider work must not
    // keep the HTTP add request open; failures are recorded above for review.
    void completion.catch(() => undefined);
    return assertCurrent();
  }

  async queueActivation(input: ManualWatchlistActivationInput): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(input.symbol);
    if (input.source === "auto" && input.watchlistGroup === "top_regular") {
      throw new Error("Top Regular Hour Watches is manual-only.");
    }
    if (this.shouldPreparePrivateActivation(input)) return this.preparePrivateActivation(input, false);
    const existing = this.watchlistStore.getEntry(symbol);
    const pending = this.pendingActivations.get(symbol);
    const queuedAt = Date.now();
    const autoReadmissionBlockedUntil = input.source === "auto"
      ? getManualWatchlistAutoReadmissionBlockedUntil(existing, this.options.now?.() ?? queuedAt)
      : null;
    if (autoReadmissionBlockedUntil !== null) {
      throw new Error(
        `${symbol} cannot be automatically re-added until ${new Date(autoReadmissionBlockedUntil).toISOString()} after manual deactivation.`,
      );
    }
    const reuseExistingSameDayContext = shouldReuseSameDayActivationContext({
      entry: existing,
      activation: input,
      now: queuedAt,
    });
    const activationInput: ManualWatchlistActivationInput = {
      ...input,
      symbol,
      aiReadAdmission: this.captureAiReadAdmission(input),
      reuseExistingSameDayContext,
      ...(reuseExistingSameDayContext && existing?.activatedAt !== undefined
        ? { preservedActivatedAt: existing.activatedAt }
        : {}),
    };

    if (pending && existing?.lifecycle === "activating" && this.isActivationCurrent(symbol, pending.epoch)) {
      if (input.source === "auto") {
        await pending.promise;
        const activatedEntry = this.watchlistStore.getEntry(symbol);
        if (!activatedEntry?.active || activatedEntry.lifecycle !== "active") {
          throw new Error(`${symbol} activation did not reach ready state.`);
        }
        return activatedEntry;
      }
      return (
        existing ??
        this.watchlistStore.upsertManualEntry({
          symbol,
          tags: watchlistTagsForActivation(input),
          watchlistGroup: watchlistGroupForActivation(input),
          note: input.note,
          active: false,
          lifecycle: "activating",
          activatedAt: Date.now(),
          refreshPending: true,
          lastError: null,
        })
      );
    }

    if (existing?.active && existing.lifecycle === "active") {
      const requestedGroup = watchlistGroupForActivation(input);
      const existingGroup = getWatchlistEntrySessionGroup(existing);
      if (requestedGroup === "private" || existingGroup === "private") {
        return this.moveSymbolToWatchlistGroup(symbol, requestedGroup);
      }
      const groupChanged = requestedGroup !== existingGroup;
      if (
        groupChanged ||
        (input.source !== "auto" && existing.tags.includes("auto"))
      ) {
        const pinned = this.watchlistStore.patchEntry(symbol, {
          watchlistGroup: requestedGroup,
          ...(input.source !== "auto" && existing.tags.includes("auto")
            ? {
                tags: ["manual"],
                note:
                  input.note?.trim() ||
                  "Manually pinned; prior automatic selection retained in the lifecycle audit.",
              }
            : {}),
        });
        this.persistWatchlist();
        if (groupChanged && pinned && this.liveWatchlistPublisher) {
          await this.liveWatchlistPublisher.publish(buildLiveWatchlistStatusPatch({
            symbol,
            status: "live",
            watchlistGroup: requestedGroup,
            topRegularWatchlistVisible: this.topRegularWatchlistVisible,
          }));
        }
        if (groupChanged && requestedGroup === "top_regular") {
          this.scheduleTradersLinkAiRead(symbol, true, "activation");
        }
        return pinned ?? existing;
      }
      return existing;
    }

    const existingReservation = this.activationReservations.get(symbol);
    if (existingReservation) {
      await existingReservation;
      return this.queueActivation(input);
    }

    let releaseReservation = (): void => undefined;
    const reservation = new Promise<void>((resolve) => {
      releaseReservation = resolve;
    });
    this.activationReservations.set(symbol, reservation);
    try {
      const activationEpoch = this.nextActivationEpoch(symbol);
      const rollbackEntries = this.watchlistStore.getEntries();
      this.watchlistStore.patchEntry(symbol, { overnightLevelReference: undefined, overnightQuoteAttemptedAt: undefined });
      // Thread creation also checks the publication gate, so detach the old
      // inactive cycle before that first external operation on a normal re-add.
      if (existing?.publicationReview) {
        this.watchlistStore.patchEntry(symbol, { publicationReview: undefined });
        this.persistWatchlist();
      }
      const thread = await this.options.discordAlertRouter.ensureThread(
        symbol,
        existing?.discordThreadId,
      );
    this.emitLifecycle("thread_ready", {
      symbol,
      threadId: thread.threadId,
      details: {
        reused: thread.reused,
        recovered: thread.recovered,
        created: thread.created,
        source: "queue",
      },
    });
    const queuedEntry = this.watchlistStore.upsertManualEntry({
      symbol,
      aiReadAdmission: activationInput.aiReadAdmission,
      automaticAnalysisEnabled: input.generateAnalysis !== false, traderNotesDraft: input.traderNotes ?? "",
      tags: watchlistTagsForActivation(input),
      watchlistGroup: watchlistGroupForActivation(input),
      note: input.note,
      discordThreadId: thread.threadId,
      active: false,
      lifecycle: "activating",
      activatedAt: activationInput.preservedActivatedAt ?? queuedAt,
      indicatorPublicationIdentity: randomUUID(),
      refreshPending: true,
      lastError: null,
      operationStatus: "queued for activation",
    });
    this.persistWatchlist();
    this.emitLifecycle("activation_queued", {
      symbol,
      threadId: thread.threadId,
    });

    const activationTask = this.runQueuedActivationWithRetry(
      activationInput,
      rollbackEntries,
      thread,
      activationEpoch,
    ).finally(() => {
      if (this.pendingActivations.get(symbol)?.epoch === activationEpoch) {
        this.pendingActivations.delete(symbol);
      }
    });

    this.pendingActivations.set(symbol, { promise: activationTask, epoch: activationEpoch });
    if (input.source === "auto") {
      await activationTask;
      const activatedEntry = this.watchlistStore.getEntry(symbol);
      if (!activatedEntry?.active || activatedEntry.lifecycle !== "active") {
        throw new Error(`${symbol} activation did not reach ready state.`);
      }
      return activatedEntry;
    }

    void activationTask.catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(
          `[ManualWatchlistRuntimeManager] Background activation failed for ${symbol}: ${message}`,
        );
      });
      return queuedEntry;
    } finally {
      if (this.activationReservations.get(symbol) === reservation) {
        this.activationReservations.delete(symbol);
      }
      releaseReservation();
    }
  }

  async refreshSymbolLevels(symbolInput: string): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active) {
      throw new Error(`${symbol} is not active.`);
    }

    this.watchlistStore.patchEntry(symbol, {
      lifecycle: "refresh_pending",
      refreshPending: true,
      operationStatus: "manual level refresh started",
      lastError: null,
    });
    this.persistWatchlist();
    await this.seedLevelsForSymbol(symbol, { force: true });
    if (entry.discordThreadId) {
      await this.postLevelSnapshot(symbol, entry.discordThreadId, Date.now());
    }
    await this.restartMonitoring();
    this.persistWatchlist();
    return this.watchlistStore.getEntry(symbol) ?? entry;
  }

  async repostLevelSnapshot(symbolInput: string): Promise<WatchlistEntry> {
    const symbol = normalizeSymbol(symbolInput);
    const entry = this.watchlistStore.getEntry(symbol);
    if (!entry?.active) {
      throw new Error(`${symbol} is not active.`);
    }
    if (!entry.discordThreadId) {
      throw new Error(`${symbol} does not have a Discord thread yet.`);
    }
    if (!this.options.levelStore.getLevels(symbol)) {
      this.watchlistStore.patchEntry(symbol, {
        lifecycle: "refresh_pending",
        refreshPending: true,
        operationStatus: "building levels before repost",
      });
      await this.seedLevelsForSymbol(symbol);
    }

    this.activeSnapshotState.delete(symbol);
    this.potentialMoveReadBySymbol.delete(symbol);
    this.tradeSetupThesisReadBySymbol.delete(symbol);
    this.chartThesisLevelOutputBySymbol.delete(symbol);
    this.chartThesisSeriesMapBySymbol.delete(symbol);
    this.aiReadHistoricalHigh.delete(symbol);
    const pendingFastClear = this.pendingFastLevelClearAlerts.get(symbol);
    if (pendingFastClear) {
      clearTimeout(pendingFastClear.timer);
      this.pendingFastLevelClearAlerts.delete(symbol);
    }
    await this.postLevelSnapshot(symbol, entry.discordThreadId, Date.now());
    this.persistWatchlist();
    return this.watchlistStore.getEntry(symbol) ?? entry;
  }

  private prepareSymbolDeactivation(normalizedSymbol: string): WatchlistEntry | null {
    this.nextActivationEpoch(normalizedSymbol);
    this.pendingActivations.delete(normalizedSymbol);
    const entry = this.watchlistStore.deactivateSymbol(normalizedSymbol);
    if (!entry) {
      return null;
    }

    this.activeSnapshotState.delete(normalizedSymbol);
    this.potentialMoveReadBySymbol.delete(normalizedSymbol);
    this.tradeSetupThesisReadBySymbol.delete(normalizedSymbol);
    this.priorRegularCloseBySymbol.delete(normalizedSymbol);
    this.priorRegularCloseRefreshInFlight.delete(normalizedSymbol);
    this.lastPriorRegularCloseRefreshAt.delete(normalizedSymbol);
    const pendingFastClear = this.pendingFastLevelClearAlerts.get(normalizedSymbol);
    if (pendingFastClear) {
      clearTimeout(pendingFastClear.timer);
      this.pendingFastLevelClearAlerts.delete(normalizedSymbol);
    }
    this.extensionRefreshInFlight.delete(normalizedSymbol);
    this.aiReadInitialGenerationSuppressedSymbols.delete(normalizedSymbol);
    this.recapState.delete(normalizedSymbol);
    this.continuityState.delete(normalizedSymbol);
    this.followThroughStatePosts.delete(normalizedSymbol);
    this.followThroughPostState.delete(normalizedSymbol);
    this.intelligentAlertPostState.delete(normalizedSymbol);
    this.threadStoryPhaseState.delete(normalizedSymbol);
    this.liveThreadPostState.delete(normalizedSymbol);
    this.narrationBurstState.delete(normalizedSymbol);
    this.storyCriticalState.delete(normalizedSymbol);
    this.deliveryPressureState.delete(normalizedSymbol);
    this.technicalContextBySymbol.delete(normalizedSymbol);
    this.potentialMoveReadBySymbol.delete(normalizedSymbol);
    this.tradeSetupThesisReadBySymbol.delete(normalizedSymbol);
    this.chartThesisLevelOutputBySymbol.delete(normalizedSymbol);
    this.chartThesisSeriesMapBySymbol.delete(normalizedSymbol);
    this.aiReadHistoricalHigh.delete(normalizedSymbol);
    this.recentWebsiteArticleFreshnessBySymbol.delete(normalizedSymbol);
    this.pressReleaseCatalystContextBySymbol.delete(normalizedSymbol);
    this.aiReadResearchBySymbol.delete(normalizedSymbol);
    this.technicalContextCandleStore.clear(normalizedSymbol);
    this.technicalContextProviderBySymbol.delete(normalizedSymbol);
    this.technicalContextDataQualityFlagsBySymbol.delete(normalizedSymbol);
    this.clearTechnicalContextBootstrapRetry(normalizedSymbol);
    this.lastWebsiteTechnicalContextPublishAt.delete(normalizedSymbol);
    this.lastWebsiteTechnicalContextStateKey.delete(normalizedSymbol);
    this.lastWebsitePullbackReadPublishAt.delete(normalizedSymbol);
    this.lastWebsitePullbackReadStateKey.delete(normalizedSymbol);
    this.marketStructureStoryMemory.clear(normalizedSymbol);
    this.marketStructureCarrierInFlightKeys.delete(normalizedSymbol);
    this.clearPendingMarketStructureStandalonePost(normalizedSymbol);
    return entry;
  }

  async deactivateSymbols(
    symbolInputs: string[],
    options: { source?: ManualWatchlistDeactivationSource } = {},
  ): Promise<WatchlistEntry[]> {
    const normalizedSymbols = [...new Set(symbolInputs.map(normalizeSymbol).filter(Boolean))];
    const deactivatedAt = this.options.now?.() ?? Date.now();
    type RemovalReview = { symbol: string; review: import("../ai/traderslink-ai-read-review-store.js").ReviewState | null };
    const removalReviews: RemovalReview[] = normalizedSymbols.flatMap((symbol): RemovalReview[] => {
      const entry = this.watchlistStore.getEntry(symbol), store = this.options.tradersLinkAiReadReviewStore;
      if (!entry?.active) return [];
      if (!store) return [{symbol,review:null}];
      const reviews: RemovalReview[] = [];
      try {
        let cursor: string | undefined;
        do { const page = store.listCycles(symbol, cursor);
          for (const cycle of page.cycles) if (cycle.cycleId === entry.publicationReview?.cycleId || (entry.activatedAt !== undefined && cycle.startedAt >= entry.activatedAt)) {
            const review = store.read(cycle.cycleId); if(review) reviews.push({symbol,review});
          }
          cursor = page.nextCursor ?? undefined;
        } while(cursor);
      } catch { console.warn("Discord removal receipts could not be read for " + symbol); }
      return reviews.length ? reviews : [{symbol,review:null}];
    });
    const entries = normalizedSymbols
      .map((symbol) => this.prepareSymbolDeactivation(symbol))
      .filter((entry): entry is WatchlistEntry => entry !== null);
    if (entries.length === 0) {
      return [];
    }

    if (options.source !== "auto" && options.source !== "clear") {
      for (const entry of entries) {
        this.watchlistStore.patchEntry(entry.symbol, { manualDeactivatedAt: deactivatedAt });
      }
    }
    this.persistMarketStructureStoryMemory();
    this.persistWatchlist();
    for(const entry of entries)queueCategoryMoveRemovals(entry.symbol,this.notesPublications().receipts(entry.symbol));
    for(const item of removalReviews)if(item.review)queueCategoryMoveRemovals(item.symbol,this.categoryMoves().removalReceipts(item.symbol,item.review.cycleId));
    for (const item of removalReviews) {
      queueDiscordRemoval(item.symbol,item.review);
      let ancestor=item.review;const seen=new Set<string>();
      while(ancestor){
        const actor=ancestor.events[0]?.actor??"";
        const previous=actor.startsWith("runtime:private:")?actor.slice("runtime:private:".length):"";
        if(!previous||seen.has(previous))break;seen.add(previous);
        ancestor=this.options.tradersLinkAiReadReviewStore?.read(previous)??null;
        if(ancestor){queueDiscordRemoval(item.symbol,ancestor);queueCategoryMoveRemovals(item.symbol,this.categoryMoves().removalReceipts(item.symbol,ancestor.cycleId));}
      }
    }
    for (const entry of entries) {
      await this.publishWebsiteTickerDeactivation(entry.symbol, deactivatedAt);
    }
    await this.restartMonitoring();
    for (const entry of entries) {
      this.emitLifecycle("deactivated", {
        symbol: entry.symbol,
        threadId: entry.discordThreadId ?? null,
        details: {
          reason: options.source === "auto"
            ? "automatic watchlist removal"
            : options.source === "clear"
              ? "admin cleared watchlist group"
            : entries.length > 1
              ? "bulk watchlist removal"
              : "manual watchlist removal",
        },
      });
    }
    return entries.map((entry) => this.watchlistStore.getEntry(entry.symbol) ?? entry);
  }

  async deactivatePublishedSymbols(symbolInputs: string[]): Promise<string[]> {
    const normalizedSymbols = [...new Set(symbolInputs.map(normalizeSymbol).filter(Boolean))];
    if (normalizedSymbols.length === 0) {
      return [];
    }

    const deactivatedAt = this.options.now?.() ?? Date.now();
    for (const symbol of normalizedSymbols) {
      await this.publishWebsiteTickerDeactivation(symbol, deactivatedAt);
      queueDiscordRemoval(symbol, null);
    }
    return normalizedSymbols;
  }

  async deactivateSymbol(
    symbol: string,
    options: { source?: ManualWatchlistDeactivationSource } = {},
  ): Promise<WatchlistEntry | null> {
    return (await this.deactivateSymbols([symbol], options))[0] ?? null;
  }

  async removeSymbolFromWatchlist(symbol: string): Promise<WatchlistEntry | null> {
    return this.deactivateSymbol(symbol, { source: "auto" });
  }

  async resetDiscordThreadState(): Promise<{
    entryCount: number;
    clearedThreadIds: number;
    clearedPostMarkers: number;
  }> {
    for (const entry of this.watchlistStore.getActiveEntries()) {
      this.nextActivationEpoch(entry.symbol);
      this.pendingActivations.delete(entry.symbol);
    }

    let clearedThreadIds = 0;
    let clearedPostMarkers = 0;
    const entries = this.watchlistStore.getEntries().map((entry) => {
      if (entry.discordThreadId) {
        clearedThreadIds += 1;
      }
      if (entry.lastLevelPostAt !== undefined) {
        clearedPostMarkers += 1;
      }
      if (entry.lastThreadPostAt !== undefined) {
        clearedPostMarkers += 1;
      }
      if (entry.lastThreadPostKind !== undefined) {
        clearedPostMarkers += 1;
      }

      return {
        ...entry,
        active: false,
        lifecycle: "inactive" as const,
        discordThreadId: null,
        lastLevelPostAt: undefined,
        lastThreadPostAt: undefined,
        lastThreadPostKind: undefined,
        refreshPending: false,
        operationStatus: undefined,
      };
    });

    this.watchlistStore.setEntries(entries);
    this.activeSnapshotState.clear();
    this.potentialMoveReadBySymbol.clear();
    this.tradeSetupThesisReadBySymbol.clear();
    this.chartThesisLevelOutputBySymbol.clear();
    this.chartThesisSeriesMapBySymbol.clear();
    this.aiReadHistoricalHigh.clear();
    this.recentWebsiteArticleFreshnessBySymbol.clear();
    this.pressReleaseCatalystContextBySymbol.clear();
    this.aiReadResearchBySymbol.clear();
    this.priorRegularCloseBySymbol.clear();
    this.priorRegularCloseRefreshInFlight.clear();
    this.lastPriorRegularCloseRefreshAt.clear();
    for (const pending of this.pendingFastLevelClearAlerts.values()) {
      clearTimeout(pending.timer);
    }
    this.pendingFastLevelClearAlerts.clear();
    for (const pending of this.pendingLevelTouchAlerts.values()) {
      clearTimeout(pending);
    }
    this.pendingLevelTouchAlerts.clear();
    this.extensionRefreshInFlight.clear();
    this.recapState.clear();
    this.continuityState.clear();
    this.followThroughStatePosts.clear();
    this.followThroughPostState.clear();
    this.intelligentAlertPostState.clear();
    this.threadStoryPhaseState.clear();
    this.aiSignalStoryState.clear();
    this.dominantLevelStories.clear();
    this.liveThreadPostState.clear();
    this.narrationBurstState.clear();
    this.storyCriticalState.clear();
    this.deliveryPressureState.clear();
    this.marketStructureStoryMemory.clearAll();
    this.persistMarketStructureStoryMemory();
    this.marketStructureCarrierInFlightKeys.clear();
    for (const pending of this.pendingMarketStructureStandalonePosts.values()) {
      clearTimeout(pending);
    }
    this.pendingMarketStructureStandalonePosts.clear();
    this.lastThreadPostAt = null;
    this.lastThreadPostSymbol = null;
    this.lastThreadPostKind = null;
    this.lastDeliveryFailureAt = null;
    this.lastDeliveryFailureSymbol = null;
    this.lastDeliveryFailureMessage = null;
    this.technicalContextBySymbol.clear();
    this.potentialMoveReadBySymbol.clear();
    this.tradeSetupThesisReadBySymbol.clear();
    this.chartThesisLevelOutputBySymbol.clear();
    this.chartThesisSeriesMapBySymbol.clear();
    this.aiReadHistoricalHigh.clear();
    this.recentWebsiteArticleFreshnessBySymbol.clear();
    this.pressReleaseCatalystContextBySymbol.clear();
    this.aiReadResearchBySymbol.clear();
    this.technicalContextCandleStore.clearAll();
    this.technicalContextProviderBySymbol.clear();
    this.technicalContextDataQualityFlagsBySymbol.clear();
    for (const timer of this.technicalContextBootstrapRetryTimers.values()) {
      clearTimeout(timer);
    }
    this.technicalContextBootstrapRetryTimers.clear();
    this.technicalContextBootstrapRetryAttempts.clear();
    this.technicalContextBootstrapRefreshInFlight.clear();
    this.lastWebsiteTechnicalContextPublishAt.clear();
    this.lastWebsiteTechnicalContextStateKey.clear();
    this.lastWebsitePullbackReadPublishAt.clear();
    this.lastWebsitePullbackReadStateKey.clear();
    this.persistWatchlist();
    const deactivatedAt = Date.now();
    for (const entry of entries) {
      await this.publishWebsiteTickerDeactivation(entry.symbol, deactivatedAt);
    }
    await this.restartMonitoring();
    this.emitLifecycle("deactivated", {
      details: {
        reason: "discord channel cleared",
        entryCount: entries.length,
        clearedThreadIds,
      },
    });

    return {
      entryCount: entries.length,
      clearedThreadIds,
      clearedPostMarkers,
    };
  }
}
