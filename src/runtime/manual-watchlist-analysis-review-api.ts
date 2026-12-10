import { readWatchlistPostAttachments } from "../lib/alerts/watchlist-post-attachments.js";
import { DiscordPostDraftStore } from '../lib/alerts/watchlist-discord-drafts.js';
import { applyDiscordOwnerText } from '../lib/alerts/watchlist-discord-owner-text.js';
import { discordRemovalStatus, setDiscordRemoval, retryFailedDiscordRemovals } from "../lib/alerts/watchlist-discord-removal.js";
import { createHash } from "node:crypto";
import type { ManualWatchlistRuntimeManager } from "../lib/monitoring/manual-watchlist-runtime-manager.js";
import { DiscordConfirmedRejection } from "../lib/alerts/discord-confirmed-rejection.js";
import { loadDiscordMentions, saveDiscordMentions } from "../lib/alerts/watchlist-discord-mentions.js";

type ReviewManager = Pick<ManualWatchlistRuntimeManager,
  "getDiscordTextPreview" | "getCategoryMoves" | "moveCategory" | "getTradersLinkAiReadReview" | "getTradersLinkAiReadPublicationPreview" | "listTradersLinkAiReadReviews" |
  "listTradersLinkAiReadHistory" | "getHistoricalTradersLinkAiReadReview" |
  "getAutomaticAnalysisEvents" | "getDiscordGeneratedImages" | "exportFreeChatPublication" | "cancelAnalysisGeneration" |
  "getNotesPublication" | "sendNotesNotification" | "saveTraderNotes" | "saveTradersLinkAiReadOwnerEdit" | "approveTradersLinkAiRead" | "publishTickerWithoutAnalysis" |
  "verifyTradersLinkAiReadDiscordReceipt" |
  "publishApprovedTradersLinkAiReadToDiscord">;

export const ANALYSIS_REVIEW_PATHS = new Set([
  "/api/watchlist/analysis-review/notes-notification",
  "/api/watchlist/analysis-review/discord-text",
  "/api/watchlist/analysis-review/category-move",
  "/api/watchlist/analysis-review/cancel-generation",
  "/api/watchlist/analysis-review/free-chat-publication",
  "/api/watchlist/automatic-analysis-events",
  "/api/watchlist/published-analysis-history",
  "/api/watchlist/analysis-review/discord-mentions",
  "/api/watchlist/analysis-review/publish-without-analysis",
  "/api/watchlist/analysis-review/verify-discord",
  "/api/watchlist/analysis-review/history",
  "/api/watchlist/analysis-review/export",
  "/api/watchlist/analysis-review/queue",
  "/api/watchlist/analysis-review/settings",
  "/api/watchlist/analysis-review", "/api/watchlist/analysis-review/preview",
  "/api/watchlist/analysis-review/save-notes",
  "/api/watchlist/analysis-review/save", "/api/watchlist/analysis-review/approve",
  "/api/watchlist/analysis-review/retry-discord",
]);

/** Called only after runtime bearer authentication. Actor is supplied by the
 * authenticated Platform owner proxy, never copied from the request body.
 */
export async function dispatchAnalysisReviewRequest(input: {
  method: string; pathname: string; searchParams: URLSearchParams;
  body?: unknown; actor: string | undefined;
}, manager: ReviewManager, controls?: {
  get(): { automaticUpdatesEnabled: boolean; reviewBeforePublishingEnabled: boolean; analysisFormat?: "current" | "simple" };
  save(input: { automaticUpdatesEnabled: boolean; reviewBeforePublishingEnabled: boolean; analysisFormat?: "current" | "simple"; failureRecoveryVisible?: boolean; notifyAutomaticAnalysisUpdates?: boolean; autoPublishBoundaryRefreshes?: boolean; ownerReviewNotificationsEnabled?: boolean; ownerReviewDiscordEnabled?: boolean }): unknown;
  exportAudit?(symbol: string, generationId: string, cycleId?: string): unknown;
}): Promise<{ status: number; body: unknown }> {
  // Runtime bearer authentication has already succeeded. Unlike the private
  // review API, this projection returns only acknowledged public time/price rows.
  if (input.pathname === "/api/watchlist/automatic-analysis-events") {
    if (input.method !== "GET") return { status: 405, body: { error: "Method not allowed." } };
    return { status: 200, body: manager.getAutomaticAnalysisEvents() };
  }
  if (input.pathname === "/api/watchlist/published-analysis-history") {
    if (input.method !== "GET") return { status: 405, body: { error: "Method not allowed." } };
    const symbol = input.searchParams.get("symbol") ?? "";
    const digest = input.searchParams.get("bodyHash") ?? "";
    if (!/^[A-Za-z0-9.^-]{1,16}$/.test(symbol) || !/^[a-f0-9]{64}$/.test(digest)) return { status: 400, body: { error: "Invalid history request." } };
    try {
      const review = await manager.getTradersLinkAiReadReview(symbol);
      const events = review?.events ?? [];
      const acknowledged = new Set(events.filter(e => e.body.kind === "delivery" && e.body.channel === "website" && e.body.status === "acknowledged").map(e => e.body.kind === "delivery" ? e.body.approvalRevision : -1));
      const approvals = events.filter(e => e.body.kind === "approve" && acknowledged.has(e.revision)).sort((a, b) => a.revision - b.revision);
      const rows: { generatedAt: number; publishedAt?: number; price: number }[] = [];
      const seen = new Set<string>();
      let matched = false;
      for (const event of approvals) {
        if (event.body.kind !== "approve") continue;
        const cards = event.body.publication?.website.cards as { tradersLinkAiRead?: { body?: unknown } } | undefined;
        const body = cards?.tradersLinkAiRead?.body;
        if (typeof body !== "string" || !body) continue;
        const read = JSON.parse(body) as { generationId?: string; generatedAt?: number; currentPrice?: number };
        const time = read.generatedAt, price = read.currentPrice;
        if (typeof time !== "number" || !Number.isFinite(time) || time <= 0 || typeof price !== "number" || !Number.isFinite(price) || price <= 0) continue;
        const key = `${read.generationId ?? time}:${price}`;
        const publication = events.find(e => e.body.kind === "delivery" && e.body.channel === "website" &&
          e.body.status === "acknowledged" && e.body.approvalRevision === event.revision);
        const publishedAt = publication?.at;
        if (!seen.has(key)) {
          rows.push({ generatedAt: time, price,
            ...(typeof publishedAt === "number" && Number.isFinite(publishedAt) && publishedAt > 0 ? { publishedAt } : {}),
          });
          seen.add(key);
        }
        if (createHash("sha256").update(body).digest("hex") === digest) { matched = true; break; }
      }
      return { status: 200, body: { rows: matched ? rows : [] } };
    } catch { return { status: 503, body: { error: "Published analysis history is unavailable." } }; }
  }
  if (!input.actor || !/^platform-owner:[A-Za-z0-9_-]{1,128}$/.test(input.actor)) return { status: 403, body: { error: "Owner review authorization is required." } };
  if (!ANALYSIS_REVIEW_PATHS.has(input.pathname)) return { status: 404, body: { error: "Not found." } };
  const drafts = new DiscordPostDraftStore();
  const draftIdentity = (symbol: string, kind: string, to = '') => {
    symbol = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol) || !['listing','analysis','move'].includes(kind)) throw Error('Invalid post draft.');
    const review = manager.getTradersLinkAiReadReview(symbol);
    if (!review || review.cancelled) throw Error('Ticker review is unavailable.');
    const original = kind === 'analysis' ? review.events.filter(event => event.body.kind === 'original').at(-1)?.revision : 0;
    if (kind === 'analysis' && !original) throw Error('No analysis draft is available to edit.');
    return { key: JSON.stringify([symbol, review.cycleId, kind, original, kind === 'move' ? to : '']), cycleId: review.cycleId };
  };
  const savedAttachments = (symbol: string, kind: string, to = "") =>
    drafts.read(draftIdentity(symbol,kind,to).key)?.attachments;
  const savedText = (symbol: string, kind: string, to = '', supplied?: unknown) => {
    const saved = drafts.read(draftIdentity(symbol,kind,to).key);
    return saved ? saved.text ?? undefined : supplied as string | undefined;
  };
  if(input.pathname.endsWith('/discord-text')){
    if(!['GET','POST'].includes(input.method))return {status:405,body:{error:'Method not allowed.'}};
    try {
      const fields = input.method === 'GET' ? Object.fromEntries(input.searchParams) : input.body as Record<string,unknown>;
      if (!fields || typeof fields.symbol !== 'string' || typeof fields.kind !== 'string' || (fields.to !== undefined && typeof fields.to !== 'string')) throw Error('Invalid post draft.');
      const symbol=fields.symbol.trim().toUpperCase(),kind=fields.kind,to=typeof fields.to==='string'?fields.to:'';
      const identity=draftIdentity(symbol,kind,to);
      if (input.method === 'GET' && kind === 'analysis' && input.searchParams.get('generatedImages') === '1') {
        return {status:200,body:{images:await manager.getDiscordGeneratedImages(symbol)}};
      }
      const generated=manager.getDiscordTextPreview(symbol,kind,to,input.actor);
      let saved=drafts.read(identity.key);
      if(input.method==='POST') {
        if(fields.identity!==identity.key || (fields.revision!==null && typeof fields.revision!=='string')) throw Error('This post changed. Reopen the editor before saving.');
        if(fields.text!==null) applyDiscordOwnerText(generated.text+generated.suffix,fields.text);
        if(fields.text!==null && typeof fields.text!=='string') throw Error('Enter Discord post text.');
        saved=drafts.save(identity.key,fields.text as string|null,fields.revision as string|null,input.actor, readWatchlistPostAttachments(fields.attachments));
      }
      return {status:200,body:{...generated,identity:identity.key,revision:saved?.revision??null,draftText:saved?.text??null,attachments:saved?.attachments}};
    } catch(error) {
      const message=error instanceof Error?error.message:'';
      const safe=['Post text changed in another window. Reopen it before saving.','This post changed. Reopen the editor before saving.','Enter Discord post text.','Use Discord notification settings for mentions.','Discord post text is too long.'];
      return {status:409,body:{error:safe.includes(message)?message:'Post text could not be loaded or saved. Your last saved text is unchanged.'}};
    }
  }
  if(input.pathname.endsWith('/category-move')){
    try{
      if(input.method==='GET')return {status:200,body:{moves:manager.getCategoryMoves(input.searchParams.get('symbol')??'')}};
      if(input.method!=='POST')return {status:405,body:{error:'Method not allowed.'}};
      const body=input.body as Record<string,unknown>;
      if(!body||typeof body.symbol!=='string'||typeof body.id!=='string'||typeof body.to!=='string'||typeof body.notify!=='boolean'||(body.messageId!==undefined&&typeof body.messageId!=='string'))return {status:400,body:{error:'Invalid move request.'}};
      if((body.deleteSource!==undefined&&typeof body.deleteSource!=='boolean')||(body.freeChat!==undefined&&typeof body.freeChat!=='boolean')||(body.cycleId!==undefined&&(typeof body.cycleId!=='string'||body.cycleId.length>200)))return {status:400,body:{error:'Invalid move choices.'}};
      const retry=input.searchParams.get('retry');
      if(retry!==null&&retry!=='destination')return {status:400,body:{error:'Invalid delivery retry.'}};
      const move=await manager.moveCategory({symbol:body.symbol,id:body.id,to:body.to,notify:body.notify,cycleId:body.cycleId as string|undefined,deleteSource:body.deleteSource===true,freeChat:body.notify&&body.freeChat===true,actor:input.actor,messageId:body.messageId as string|undefined,discordText:retry?undefined:savedText(body.symbol,'move',body.to,body.discordText),...(retry?{retryOnly:true}:{attachments:savedAttachments(body.symbol,'move',body.to)})});
      return {status:200,body:{ok:true,move}};
    }catch{return {status:400,body:{error:'Move could not complete. Refresh the ticker list and check move delivery status before retrying.'}};}
  }
  if (input.pathname.endsWith("/notes-notification")) {
    if(input.method!=="GET" && input.method!=="POST")return {status:405,body:{error:"Method not allowed."}};
    const fields = input.method === "GET" ? Object.fromEntries(input.searchParams) : input.body as Record<string,unknown>;
    if (!fields || Object.keys(fields).some(key=>!["symbol","id"].includes(key)) || typeof fields.symbol!=="string" || typeof fields.id!=="string" || !/^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,2})?$/.test(fields.symbol) || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(fields.id)) return {status:400,body:{error:"Invalid notes request."}};
    try { return {status:200,body:{notesPublication:input.method==="GET"?manager.getNotesPublication(fields.symbol,fields.id,input.actor!):await manager.sendNotesNotification(fields.symbol,fields.id,input.actor!)}}; }
    catch { return {status:503,body:{error:"Notes notification status is unavailable. Your notes remain saved."}}; }
  }
  if (input.pathname.endsWith("/discord-mentions")) {
    if (input.method !== "GET" && input.method !== "POST") return { status: 405, body: { error: "Method not allowed." } };
    try {
      const body = input.body as { deletePostsOnRemoval?: unknown; retryFailedDeletions?: unknown } | undefined;
      if (input.method === "POST" && body && Object.keys(body).length === 1 && body.retryFailedDeletions === true) retryFailedDiscordRemovals();
      else if (input.method === "POST" && body && Object.keys(body).length === 1 && "deletePostsOnRemoval" in body) setDiscordRemoval(body.deletePostsOnRemoval);
      else if(input.method === "POST") saveDiscordMentions(input.body);
      return { status: 200, body: { settings: loadDiscordMentions(), deletion: discordRemovalStatus() } };
    }
    catch { return { status: 400, body: { error: "Mention settings could not be read or saved. Check unique role IDs, labels and on/off choices, then try again." } }; }
  }
  if (input.pathname.endsWith("/free-chat-publication")) {
    if (input.method !== "GET") return { status: 405, body: { error: "Method not allowed." } };
    const symbol = input.searchParams.get("symbol") ?? "";
    const cycleId = input.searchParams.get("cycleId") ?? "";
    const approvalRevision = Number(input.searchParams.get("approvalRevision"));
    if (!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol) || !cycleId || cycleId.length > 200 || !Number.isSafeInteger(approvalRevision) || approvalRevision < 1) return { status: 400, body: { error: "Invalid publication request." } };
    try { return { status: 200, body: { publication: await manager.exportFreeChatPublication({ symbol, cycleId, approvalRevision }) } }; }
    catch { return { status: 409, body: { error: "Published analysis is unavailable for Free Chat." } }; }
  }
  if (input.pathname.endsWith("/cancel-generation")) {
    if (input.method !== "POST") return { status: 405, body: { error: "Method not allowed." } };
    const body = input.body as { symbol?: unknown; runId?: unknown } | undefined;
    if (typeof body?.symbol !== "string" || !/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(body.symbol) || typeof body.runId !== "string" || body.runId.length > 200) return { status: 400, body: { error: "Invalid cancellation request." } };
    try { return { status: 200, body: manager.cancelAnalysisGeneration(body.symbol, body.runId) }; }
    catch { return { status: 409, body: { error: "That analysis is no longer running. Refresh the ticker controls." } }; }
  }
  const settingsRequest = input.pathname.endsWith("/settings");
  const queueRequest = input.pathname.endsWith("/queue");
  const exportRequest = input.pathname.endsWith("/export");
  const historyRequest = input.pathname.endsWith("/history");
  const readOnly = historyRequest || exportRequest || queueRequest || input.pathname === "/api/watchlist/analysis-review" || input.pathname.endsWith("/preview") || (settingsRequest && input.method === "GET");
  if (input.method !== (readOnly ? "GET" : "POST")) return { status: 405, body: { error: "Method not allowed." } };
  try {
    // Historical selection belongs only to read/export. Never silently return
    // a current preview (or execute an action) for a historical-cycle URL.
    if (input.searchParams.has("cycleId") &&
      !(input.method === "GET" && (exportRequest || input.pathname === "/api/watchlist/analysis-review"))) {
      throw new Error("Invalid review request.");
    }
    if (queueRequest) return { status: 200, body: { tickers: manager.listTradersLinkAiReadReviews() } };
    if (settingsRequest) {
      if (!controls) throw new Error("Review controls unavailable.");
      if (readOnly) return { status: 200, body: { settings: controls.get() } };
      const settings = input.body as Record<string, unknown> | undefined;
      if (!settings || Array.isArray(settings) || typeof settings.automaticUpdatesEnabled !== "boolean" || typeof settings.reviewBeforePublishingEnabled !== "boolean" ||
        (settings.analysisFormat !== undefined && settings.analysisFormat !== "current" && settings.analysisFormat !== "simple") ||
        ["autoPublishBoundaryRefreshes", "notifyAutomaticAnalysisUpdates", "failureRecoveryVisible", "ownerReviewNotificationsEnabled", "ownerReviewDiscordEnabled"].some(key => settings[key] !== undefined && typeof settings[key] !== "boolean") ||
        Object.keys(settings).some((key) => !["automaticUpdatesEnabled", "reviewBeforePublishingEnabled", "analysisFormat", "autoPublishBoundaryRefreshes", "notifyAutomaticAnalysisUpdates", "failureRecoveryVisible", "ownerReviewNotificationsEnabled", "ownerReviewDiscordEnabled"].includes(key))) throw new Error("Invalid review request.");
      return { status: 200, body: { settings: await controls.save({ automaticUpdatesEnabled: settings.automaticUpdatesEnabled, reviewBeforePublishingEnabled: settings.reviewBeforePublishingEnabled,
        ...(settings.analysisFormat ? {analysisFormat:settings.analysisFormat as "current" | "simple"} : {}),
        ...(typeof settings.failureRecoveryVisible === "boolean" ? { failureRecoveryVisible: settings.failureRecoveryVisible } : {}),
        ...(typeof settings.notifyAutomaticAnalysisUpdates === "boolean" ? { notifyAutomaticAnalysisUpdates: settings.notifyAutomaticAnalysisUpdates } : {}),
        ...(typeof settings.autoPublishBoundaryRefreshes === "boolean" ? { autoPublishBoundaryRefreshes: settings.autoPublishBoundaryRefreshes } : {}),
        ...(typeof settings.ownerReviewNotificationsEnabled === "boolean" ? { ownerReviewNotificationsEnabled: settings.ownerReviewNotificationsEnabled } : {}),
        ...(typeof settings.ownerReviewDiscordEnabled === "boolean" ? { ownerReviewDiscordEnabled: settings.ownerReviewDiscordEnabled } : {}),
      }) } };
    }
    const body = readOnly ? { symbol: input.searchParams.get("symbol") } : input.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid review request.");
    const fields = body as Record<string, unknown>;
    const symbol = typeof fields.symbol === "string" ? fields.symbol.trim().toUpperCase() : "";
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,19}$/.test(symbol)) throw new Error("Invalid review request.");
    const selectedCycle = readOnly ? input.searchParams.get("cycleId") ?? undefined : undefined;
    if (selectedCycle !== undefined && (!selectedCycle || selectedCycle.length > 200)) throw new Error("Invalid review request.");
    if (historyRequest) {
      const after = input.searchParams.get("after") ?? undefined;
      if (after !== undefined && !/^[a-f0-9]{64}$/.test(after)) throw new Error("Invalid review request.");
      return { status: 200, body: manager.listTradersLinkAiReadHistory(symbol, after) };
    }
    if (exportRequest) {
      const generationId = input.searchParams.get("generationId");
      if (!generationId || generationId.length > 200) throw new Error("Invalid review request.");
      if (!controls?.exportAudit) throw new Error("Audit export unavailable.");
      return { status: 200, body: { audit: controls.exportAudit(symbol, generationId, selectedCycle) } };
    }
    if (readOnly) return { status: 200, body: input.pathname.endsWith("/preview")
      ? manager.getTradersLinkAiReadPublicationPreview(symbol)
      : { review: selectedCycle ? manager.getHistoricalTradersLinkAiReadReview(symbol, selectedCycle) : manager.getTradersLinkAiReadReview(symbol), historical: Boolean(selectedCycle) } };
    const action = input.pathname.split("/").at(-1);
    const allowed = action === "save-notes" ? ["symbol", "cycleId", "text", "publish", "notifyUsers", "id"]
      : action === "publish-without-analysis" ? ["symbol", "cycleId", "expectedHead", "notifyUsers", "discordText"]
      : action === "save" ? ["symbol", "cycleId", "expectedHead", "patch"]
      : action === "approve" ? ["symbol", "cycleId", "expectedHead", "draftRevision", "previewHash", "notifyUsers", "discordText"]
      : action === "verify-discord" ? ["symbol", "cycleId", "expectedHead", "approvalRevision", "index", "messageId"]
      : ["symbol", "cycleId", "approvalRevision"];
    if (Object.keys(fields).some((key) => !allowed.includes(key))) throw new Error("Invalid review request.");
    const cycleId = fields.cycleId;
    if (typeof cycleId !== "string" || !cycleId || cycleId.length > 200) throw new Error("Invalid review request.");
    const revision = (key: string) => {
      const value = fields[key];
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw new Error("Invalid review request.");
      return value;
    };
    if (action === "save-notes") {
      if (typeof fields.text !== "string" || fields.text.length > 12000 || typeof fields.publish !== "boolean" || (fields.notifyUsers !== undefined && typeof fields.notifyUsers !== "boolean") || (fields.id !== undefined && (typeof fields.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(fields.id))) || (fields.notifyUsers === true && (!fields.id || !fields.publish))) throw new Error("Invalid notes request.");
      return { status: 200, body: await manager.saveTraderNotes({ symbol, cycleId, text: fields.text, publish: fields.publish, actor: input.actor, ...(fields.id ? {id:fields.id as string} : {}), ...(fields.notifyUsers !== undefined ? {notifyUsers:fields.notifyUsers as boolean} : {}) }) };
    }
    if (action === "publish-without-analysis" && fields.notifyUsers !== undefined && typeof fields.notifyUsers !== "boolean") throw new Error("Invalid review request.");
    if (action === "publish-without-analysis") return { status: 200, body: { review: await manager.publishTickerWithoutAnalysis({
      symbol, cycleId, expectedHead: revision("expectedHead"), actor: input.actor, notifyUsers: fields.notifyUsers as boolean | undefined, discordText: savedText(symbol,'listing','',fields.discordText), attachments:savedAttachments(symbol,'listing'),
    }) } };
    if (action === "save") return { status: 200, body: manager.saveTradersLinkAiReadOwnerEdit({
      symbol, cycleId, expectedHead: revision("expectedHead"), patch: fields.patch, actor: input.actor,
    }) };
    if (action === "verify-discord") {
      if (typeof fields.index !== "number" || !Number.isSafeInteger(fields.index) || fields.index < 0 ||
        typeof fields.messageId !== "string" || !/^\d{17,20}$/.test(fields.messageId)) throw new Error("Invalid review request.");
      return { status: 200, body: { review: await manager.verifyTradersLinkAiReadDiscordReceipt({
        symbol, cycleId, expectedHead: revision("expectedHead"), approvalRevision: revision("approvalRevision"),
        index: fields.index, messageId: fields.messageId, actor: input.actor,
      }) } };
    }
    if (action === "approve") {
      if (fields.notifyUsers !== undefined && typeof fields.notifyUsers !== "boolean") throw new Error("Invalid review request.");
      // Legacy clients may supply this display token; it is not approval authority.
      const previewHash = typeof fields.previewHash === "string" ? fields.previewHash : "";
      return { status: 200, body: { review: await manager.approveTradersLinkAiRead({ symbol, cycleId,
        expectedHead: revision("expectedHead"), draftRevision: revision("draftRevision"), previewHash, actor: input.actor, notifyUsers: fields.notifyUsers as boolean | undefined, discordText: savedText(symbol,'analysis','',fields.discordText), attachments:savedAttachments(symbol,'analysis'),
      }) } };
    }
    return { status: 200, body: { review: await manager.publishApprovedTradersLinkAiReadToDiscord({ symbol, cycleId, approvalRevision: revision("approvalRevision") }) } };
  } catch (error) {
    if (error instanceof DiscordConfirmedRejection) return {
      status: 503,
      body: { error: error.status === 429
        ? "Your analysis is approved and published on the website. Discord is temporarily rate-limiting delivery. Delivery will retry automatically after the cooldown; you do not need to approve again."
        : "Your analysis is approved. Discord could not accept the notification (HTTP " + error.status + "). Your approval is saved." },
    };
    const message = error instanceof Error ? error.message : "";
    if (message === "Invalid review request." || message === "Invalid notes request.") return { status: 400, body: { error: message } };
    // Only fixed product messages are exposed. Provider errors can contain
    // response bodies or private paths and must not be returned to the browser.
    const safe = new Set([
      "Notes request changed. Reopen your notes.", "Save your notes, then publish the ticker.", "Notes publication status unavailable.",
      "Enter Discord post text.", "Use Discord notification settings for mentions.", "Discord post text is too long.",
      "Draft changed. Review the latest version.", "Draft changed. Reload before saving.",
      "Publication preview changed. Review it before publishing.", "Review changed. Reload before saving.",
      "Discord message does not match the approved delivery. No delivery status was changed.",
      "Discord delivery is not awaiting confirmation.",
      "Ticker review changed. Reload before saving.", "Publication approval changed.",
      "Discord delivery is awaiting confirmation. It has not been sent again.",
      "Website delivery must be confirmed before Discord publication.",
      "No analysis draft is available to preview.", "No analysis draft is available to edit.",
    ]);
    return { status: safe.has(message) ? 409 : 503, body: { error: safe.has(message) ? message : "Analysis review could not complete. Previously saved versions are preserved; reload to check delivery status." } };
  }
}
