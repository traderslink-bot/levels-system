import { createHash, randomUUID } from "node:crypto";
import type { TradersLinkAiReadPayload } from "../lib/live-watchlist/live-watchlist-types.js";

type MemberAnalysisResult = {
  read: TradersLinkAiReadPayload;
  packet: { symbol: string; generationId: string; data: string };
};
type Task = { symbol: string; activation: string; previousDigest: string | null; finishedAt?: number } & (
  { status: "running" | "failed" } | { status: "succeeded"; result: MemberAnalysisResult }
);
export class MemberAnalysisExecutor {
  // Platform owns the durable request. The boot ID prevents reconnects replaying a charged request after a Runtime restart.
  readonly boot = randomUUID();
  private readonly tasks = new Map<string, Task>();
  constructor(
    private readonly generate: (
      symbol: string,
      activation: string,
      id: string,
      previousData?: string,
    ) => Promise<MemberAnalysisResult>,
    private readonly now = Date.now,
  ) {}
  lookup(id: string) {
    for (const [key, task] of this.tasks) {
      if (task.finishedAt !== undefined && this.now() - task.finishedAt > 60 * 60_000) this.tasks.delete(key);
    }
    const task = this.tasks.get(id);
    return {
      boot: this.boot,
      status: task?.status ?? "unknown",
      ...(task?.status === "succeeded" ? task.result : {}),
    };
  }
  start(id: string, symbol: string, activation: string, boot: string, dispatchedAt: number, previousData?: string, previousGenerationId?: string) {
    const previousDigest = previousData === undefined ? null : createHash("sha256").update(JSON.stringify([previousGenerationId, previousData])).digest("hex");
    if (boot !== this.boot) throw new Error("Runtime changed.");
    this.lookup(id);
    const previous = this.tasks.get(id);
    if (previous) {
      if (previous.symbol !== symbol || previous.activation !== activation || previous.previousDigest !== previousDigest) throw new Error("Request differs.");
      return this.lookup(id);
    }
    if (
      !Number.isSafeInteger(dispatchedAt) ||
      dispatchedAt < this.now() - 5 * 60_000 ||
      dispatchedAt > this.now() + 30_000
    )
      throw new Error("Request expired.");
    this.tasks.set(id, { symbol, activation, previousDigest, status: "running" });
    void Promise.resolve()
      .then(() => this.generate(symbol, activation, id, previousData))
      .then(
        (result) => this.tasks.set(id, { symbol, activation, previousDigest, status: "succeeded", result, finishedAt: this.now() }),
        () => this.tasks.set(id, { symbol, activation, previousDigest, status: "failed", finishedAt: this.now() }),
      );
    return this.lookup(id);
  }
}
