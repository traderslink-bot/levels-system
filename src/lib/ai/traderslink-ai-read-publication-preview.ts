import type { WatchlistPostAttachments } from "../alerts/watchlist-post-attachments.js";
import { ANALYSIS_UPDATE_EXPLANATION, type AnalysisUpdateContext } from "./watchlist-analysis-update-context.js";
import { createHash } from "node:crypto";
import { appendDiscordMentions, type WatchlistDiscordAudience } from "../alerts/watchlist-discord-mentions.js";
import { buildWatchlistDiscordLinkMessage } from "../alerts/watchlist-discord-link-message.js";
import type { TradersLinkAiReadPayload } from "../live-watchlist/live-watchlist-types.js";

export type ReviewPublication = {
  analysisUpdateContext?: AnalysisUpdateContext;
  discordWatchlistGroup?: string;
  discordAudience?: WatchlistDiscordAudience;
  /** Missing fields preserve historical approved delivery behavior. */
  notifyUsers?: boolean;
  notificationKind?: "listing" | "analysis";
  website: Record<string, unknown>;
  discordChunks: string[];
  attachments?: WatchlistPostAttachments;
  /** Only new owner-approved publications opt into image attachments. */
  analysisImageVersion?: 1;
};

export function publicationPreviewHash(publication: ReviewPublication): string {
  // Delivery choice is frozen by approval, not part of the content preview.
  // A retry with the original preview must still identify that same content.
  const content = { ...publication };
  delete content.notifyUsers;
  delete content.notificationKind;
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

/** Split without truncating, dropping lines or changing the previewed text.
 * UTF-16 surrogate pairs stay together. Joining the chunks reproduces the text.
 */
export function splitApprovedAnalysisText(text: string): string[] {
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 2_000) {
    const newline = remaining.lastIndexOf("\n", 1_999);
    let end = newline >= 1_000 ? newline + 1 : 2_000;
    if (/[\uD800-\uDBFF]/.test(remaining[end - 1]!)) end--;
    chunks.push(remaining.slice(0, end));
    remaining = remaining.slice(end);
  }
  if (remaining.length) chunks.push(remaining);
  return chunks;
}

/** Preserve the established linked notification; analysis belongs on the website. */
export function renderApprovedAnalysisDiscord(read: TradersLinkAiReadPayload, analysisUpdate = false, audience?: WatchlistDiscordAudience, context?: AnalysisUpdateContext): string[] {
  const linked = buildWatchlistDiscordLinkMessage(read.symbol).replace("\n\n", "\n\nImages show part of the analysis. View full analysis in the app 👇\n\n");
  const firstAnalysis = analysisUpdate && context?.hasPreviousAnalysis === false;
  return [appendDiscordMentions(firstAnalysis ? `${read.symbol} Analysis published\nThe first analysis is now available. View the setups and levels in the app.` + linked.slice(linked.indexOf("\n\n")) : analysisUpdate ? [`${read.symbol} Analysis updated`, ANALYSIS_UPDATE_EXPLANATION].join("\n") + linked.slice(linked.indexOf("\n\n")) : linked, audience ?? { everyone: false, roles: [] })];
}

/** Apply only when freezing a new, authenticated owner approval. */
export function attributeOwnerApprovedDiscord(chunks: string[], actor: string): string[] {
  if (actor === "runtime:automatic-boundary") return chunks.map((chunk,index) => index === 0
    ? chunk.replace(/^(\S+ Analysis updated)(\r?\n|$)/, '$1 — Auto updated by AI$2').replace('Images show part of the analysis. View full analysis in the app 👇', 'View full analysis in the app 👇') : chunk);
  if (!/^platform-owner:[0-9a-f-]{36}$/i.test(actor)) return chunks;
  return chunks.map((chunk, index) => index === 0
    ? chunk.replace(/^([^\n]+?)(\.?)(\r?\n|$)/, (_match, title, period, ending) =>
      `${title} by "This Guy"${period}${ending}`)
    : chunk);
}
