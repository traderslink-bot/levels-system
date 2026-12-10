import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export type AiReadAuditEvent = {
  generationId: string;
  requestId: string;
  symbol: string;
  phase: "request" | "response" | "transport_error" | "validation" | "prepared_payload";
  at: number;
  payload: unknown;
};

export type AiReadAuditResult = { saved: boolean; reason?: "oversize" | "capacity" | "storage_error" };

function terminalEvent(event: AiReadAuditEvent): boolean {
  return event.phase === "transport_error" || event.phase === "prepared_payload" ||
    (event.phase === "validation" && event.payload !== null && typeof event.payload === "object" &&
      "valid" in event.payload && event.payload.valid === false);
}

/** Diagnostic artifacts only. Owner revisions must use separate durable storage. */
export class TradersLinkAiReadAuditStore {
  private readonly directory: string;
  private readonly maxArtifactBytes: number;
  private readonly maxTotalBytes: number;
  private readonly retentionMs: number;

  constructor(options: { directory: string; maxArtifactBytes?: number; maxTotalBytes?: number; retentionMs?: number }) {
    this.directory = resolve(options.directory);
    this.maxArtifactBytes = options.maxArtifactBytes ?? 2 * 1024 * 1024;
    this.maxTotalBytes = options.maxTotalBytes ?? 256 * 1024 * 1024;
    this.retentionMs = options.retentionMs ?? 14 * 24 * 60 * 60 * 1000;
  }

  private key(generationId: string): string {
    return createHash("sha256").update(generationId).digest("hex");
  }

  private files(): Array<{ name: string; bytes: number; modified: number }> {
    return readdirSync(this.directory).filter((name) => /^[a-f0-9]{64}\.(json|complete)$/.test(name))
      .flatMap((name) => {
        const stat = lstatSync(join(this.directory, name));
        return stat.isFile() && !stat.isSymbolicLink()
          ? [{ name, bytes: stat.size, modified: stat.mtimeMs }] : [];
      });
  }

  private makeSpace(requiredBytes: number, currentKey: string, now: number): boolean {
    const files = this.files();
    let total = files.reduce((sum, file) => sum + file.bytes, 0);
    const candidates = files.filter((f) => f.name.endsWith(".json") &&
      !f.name.startsWith(currentKey)).sort((a, b) => a.modified - b.modified);
    for (const file of candidates) {
      if (now - file.modified <= this.retentionMs && total + requiredBytes <= this.maxTotalBytes) continue;
      // A marker can be missing after a crash or stale after a resumed capture.
      // Inspect only candidates that need eviction; never infer completion from age.
      if (!this.completedCapture(file.name)) continue;
      // Names come only from the strict generated-file allowlist above. Never
      // walk another directory or prune owner version/history records here.
      unlinkSync(join(this.directory, file.name));
      const marker = `${file.name.slice(0, 64)}.complete`;
      const markerFile = files.find((f) => f.name === marker);
      if (markerFile) unlinkSync(join(this.directory, marker));
      total -= file.bytes + (markerFile?.bytes ?? 0);
    }
    return total + requiredBytes <= this.maxTotalBytes;
  }

  private completedCapture(name: string): boolean {
    try {
      const path = join(this.directory, name);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > this.maxArtifactBytes) return false;
      const record = JSON.parse(readFileSync(path, "utf8"));
      if (record.version !== 1 || !Array.isArray(record.events) || record.events.length === 0 ||
        record.events.some((event: AiReadAuditEvent) => !event || typeof event.generationId !== "string" ||
          `${this.key(event.generationId)}.json` !== name)) return false;
      for (let index = record.events.length - 1; index >= 0; index--) {
        const event = record.events[index] as AiReadAuditEvent;
        if (terminalEvent(event)) return true;
        if (event.phase === "request") return false;
      }
      return false;
    } catch { return false; }
  }

  save(event: AiReadAuditEvent): AiReadAuditResult {
    let temporaryPath: string | undefined;
    try {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      if (lstatSync(this.directory).isSymbolicLink()) return { saved: false, reason: "storage_error" };
      const key = this.key(event.generationId);
      const path = join(this.directory, `${key}.json`);
      let events: AiReadAuditEvent[] = [];
      let previousBytes = 0;
      if (existsSync(path)) {
        const stat = lstatSync(path);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > this.maxArtifactBytes) {
          return { saved: false, reason: "storage_error" };
        }
        const existing = JSON.parse(readFileSync(path, "utf8")) as { version: number; events: AiReadAuditEvent[] };
        if (existing.version !== 1 || !Array.isArray(existing.events) ||
          existing.events.some((item) => item.generationId !== event.generationId)) {
          return { saved: false, reason: "storage_error" };
        }
        events = existing.events;
        previousBytes = stat.size;
      }
      const serialized = JSON.stringify({ version: 1, events: [...events, event] });
      const bytes = Buffer.byteLength(serialized);
      if (bytes > this.maxArtifactBytes) return { saved: false, reason: "oversize" };
      if (!this.makeSpace(Math.max(0, bytes - previousBytes) + 1, key, event.at)) {
        return { saved: false, reason: "capacity" };
      }
      temporaryPath = join(this.directory, `${key}.${randomUUID()}.tmp`);
      const fd = openSync(temporaryPath, "wx", 0o600);
      try { writeFileSync(fd, serialized, "utf8"); fsyncSync(fd); } finally { closeSync(fd); }
      renameSync(temporaryPath, path);
      temporaryPath = undefined;
      // Section/normalization/usage records are intermediate: success is not
      // terminal until the prepared payload exists. Never prune an in-flight
      // capture merely because it has emitted its first validation decision.
      if (terminalEvent(event)) {
        const marker = join(this.directory, `${key}.complete`);
        if (!existsSync(marker)) writeFileSync(marker, "1", { flag: "wx", mode: 0o600 });
      }
      return { saved: true };
    } catch {
      // Do not expose filesystem details or retry OpenAI because capture failed.
      return { saved: false, reason: "storage_error" };
    } finally {
      if (temporaryPath) { try { unlinkSync(temporaryPath); } catch { /* best-effort own temp cleanup */ } }
    }
  }

  listArchives(offset: number, now = Date.now(), isProtected: (symbol: string) => boolean = () => false) {
    const files = this.archiveFiles();
    const names = new Set(files.map(file => file.name));
    const completed = files.filter(file => file.name.endsWith(".json") && file.bytes <= this.maxArtifactBytes &&
      names.has(file.name.replace(/\.json$/, ".complete")))
      .sort((left, right) => right.modified - left.modified || left.name.localeCompare(right.name));
    return {
      bytes: files.reduce((sum, file) => sum + file.bytes, 0),
      count: completed.length,
      archives: completed.slice(offset, offset + 25).flatMap(file => {
        const id = file.name.slice(0, 64);
        try {
          const record = JSON.parse(readFileSync(join(this.directory, file.name), "utf8"));
          const symbol = record.events?.[0]?.symbol;
          return [{ id, symbol: typeof symbol === "string" && /^[A-Z0-9.-]{1,16}$/.test(symbol) ? symbol : "Unknown",
            bytes: file.bytes, modified: file.modified, deletable: typeof symbol === "string" && !isProtected(symbol) && this.canRemoveArchive(file, now) }];
        } catch { return []; }
      }),
    };
  }

  private archiveFiles() {
    if (!existsSync(this.directory)) return [];
    const directory = lstatSync(this.directory);
    if (!directory.isDirectory() || directory.isSymbolicLink()) throw new Error("Archive unavailable.");
    return this.files();
  }

  private canRemoveArchive(file: { name: string; modified: number }, now: number) {
    // A failed attempt can still be followed by another request with the same generation ID.
    return now - file.modified >= 3_600_000 && this.completedCapture(file.name);
  }

  private archiveFile(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) return null;
    const files = this.archiveFiles();
    if (!files.some(file => file.name === id + ".complete")) return null;
    const file = files.find(file => file.name === id + ".json");
    return file && file.bytes <= this.maxArtifactBytes ? file : null;
  }

  readArchive(id: string): unknown {
    const file = this.archiveFile(id);
    if (!file || !this.completedCapture(file.name)) return null;
    return JSON.parse(readFileSync(join(this.directory, file.name), "utf8"));
  }

  deleteArchive(id: string, expectedModified: number, now = Date.now(), isProtected: (symbol: string) => boolean = () => false): boolean {
    const file = this.archiveFile(id);
    if (!file || file.modified !== expectedModified || !this.canRemoveArchive(file, now)) return false;
    const record = JSON.parse(readFileSync(join(this.directory, file.name), "utf8")) as { events: AiReadAuditEvent[] };
    if (record.events.some(event => typeof event.symbol !== "string" || isProtected(event.symbol))) return false;
    unlinkSync(join(this.directory, file.name));
    unlinkSync(join(this.directory, id + ".complete"));
    return true;
  }

  async measureCapturedPackets() {
    const bytes = { requests: 0, responses: 0, other: 0, unreadable: 0 };
    for (const file of this.archiveFiles()) {
      if (!file.name.endsWith(".json")) { bytes.other += file.bytes; continue; }
      if (file.bytes > this.maxArtifactBytes) { bytes.unreadable += file.bytes; continue; }
      try {
        const text = await readFile(join(this.directory, file.name), "utf8");
        const record = JSON.parse(text);
        if (record.version !== 1 || !Array.isArray(record.events)) throw new Error("Invalid capture.");
        let requestBytes = 0;
        let responseBytes = 0;
        for (const event of record.events) {
          if (event?.phase === "request") requestBytes += Buffer.byteLength(JSON.stringify(event));
          else if (event?.phase === "response") responseBytes += Buffer.byteLength(JSON.stringify(event));
        }
        bytes.requests += requestBytes;
        bytes.responses += responseBytes;
        bytes.other += Math.max(0, Buffer.byteLength(text) - requestBytes - responseBytes);
      } catch { bytes.unreadable += file.bytes; }
    }
    return bytes;
  }

  read(generationId: string): { version: 1; events: AiReadAuditEvent[] } | null {
    if (existsSync(this.directory) && lstatSync(this.directory).isSymbolicLink()) throw new Error("Audit unavailable");
    const path = join(this.directory, `${this.key(generationId)}.json`);
    if (!existsSync(path)) return null;
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > this.maxArtifactBytes) throw new Error("Audit unavailable");
    const record = JSON.parse(readFileSync(path, "utf8"));
    if (record.version !== 1 || !Array.isArray(record.events) ||
      record.events.some((event: AiReadAuditEvent) => event.generationId !== generationId)) throw new Error("Audit unavailable");
    return record;
  }
}
