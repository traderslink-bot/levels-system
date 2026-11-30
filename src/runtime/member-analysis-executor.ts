import { randomUUID } from "node:crypto";
import type { TradersLinkAiReadPayload } from "../lib/live-watchlist/live-watchlist-types.js";

type Task = { symbol: string; activation: string; finishedAt?: number } & (
  { status: "running" | "failed" } | { status: "succeeded"; read: TradersLinkAiReadPayload }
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
    ) => Promise<TradersLinkAiReadPayload>,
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
      ...(task?.status === "succeeded" ? { read: task.read } : {}),
    };
  }
  start(id: string, symbol: string, activation: string, boot: string, dispatchedAt: number) {
    if (boot !== this.boot) throw new Error("Runtime changed.");
    this.lookup(id);
    const previous = this.tasks.get(id);
    if (previous) {
      if (previous.symbol !== symbol || previous.activation !== activation) throw new Error("Request differs.");
      return this.lookup(id);
    }
    if (
      !Number.isSafeInteger(dispatchedAt) ||
      dispatchedAt < this.now() - 5 * 60_000 ||
      dispatchedAt > this.now() + 30_000
    )
      throw new Error("Request expired.");
    this.tasks.set(id, { symbol, activation, status: "running" });
    void Promise.resolve()
      .then(() => this.generate(symbol, activation, id))
      .then(
        (read) => this.tasks.set(id, { symbol, activation, status: "succeeded", read, finishedAt: this.now() }),
        () => this.tasks.set(id, { symbol, activation, status: "failed", finishedAt: this.now() }),
      );
    return this.lookup(id);
  }
}
