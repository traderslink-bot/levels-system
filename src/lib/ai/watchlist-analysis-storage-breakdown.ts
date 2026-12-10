import { createHash } from "node:crypto";
import { lstatSync, readdirSync, unlinkSync } from "node:fs";
import { lstat, opendir } from "node:fs/promises";
import { join } from "node:path";

async function existingStat(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function watchlistStorageFileBytes(path: string): Promise<number> {
  const stat = await existingStat(path);
  return stat?.isFile() ? stat.size : 0;
}

export async function watchlistCandleCacheBytes(path: string): Promise<number> {
  if (!(await existingStat(path))?.isDirectory()) return 0;
  let bytes = 0;
  for await (const entry of await opendir(path)) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) bytes += await watchlistCandleCacheBytes(child);
    else if (entry.isFile() && entry.name.endsWith(".json")) bytes += await watchlistStorageFileBytes(child);
  }
  return bytes;
}

const candleProviders = ["ibkr", "eodhd", "yahoo", "moomoo", "alpaca", "stub"] as const;
const candleTimeframes = ["1m", "5m", "4h", "daily"] as const;

function statIfPresent(path: string) {
  try { return lstatSync(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

function tickerCacheFiles(root: string, symbol: string) {
  const files: { path: string; bytes: number; modified: number; inode: number }[] = [];
  if (!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(symbol) || !statIfPresent(root)?.isDirectory()) return files;
  for (const provider of candleProviders) {
    const providerDirectory = join(root, provider);
    if (!statIfPresent(providerDirectory)?.isDirectory()) continue;
    const tickerDirectory = join(providerDirectory, symbol);
    if (!statIfPresent(tickerDirectory)?.isDirectory()) continue;
    for (const timeframe of candleTimeframes) {
      const directory = join(tickerDirectory, timeframe);
      if (!statIfPresent(directory)?.isDirectory()) continue;
      for (const name of readdirSync(directory).sort()) {
        if (!/^\d+-\d+\.json$/.test(name)) continue;
        const path = join(directory, name);
        const stat = statIfPresent(path);
        if (stat?.isFile()) files.push({ path, bytes: stat.size, modified: stat.mtimeMs, inode: stat.ino });
      }
    }
  }
  return files;
}

function cacheRevision(files: ReturnType<typeof tickerCacheFiles>) {
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}

export function listRemovedTickerCandleCaches(root: string, removedSymbols: ReadonlySet<string>) {
  if (!statIfPresent(root)?.isDirectory()) return [];
  return Array.from(removedSymbols, symbol => {
    const files = tickerCacheFiles(root, symbol);
    return { symbol, bytes: files.reduce((bytes, file) => bytes + file.bytes, 0),
      files: files.length, revision: cacheRevision(files) };
  }).filter(ticker => ticker.files > 0).sort((a, b) => b.bytes - a.bytes || a.symbol.localeCompare(b.symbol));
}

export function clearRemovedTickerCandleCache(root: string, symbol: string, revision: string,
  isRemoved: (symbol: string) => boolean): boolean {
  if (!isRemoved(symbol)) return false;
  const files = tickerCacheFiles(root, symbol);
  if (!files.length || cacheRevision(files) !== revision || !isRemoved(symbol)) return false;
  for (const file of files) unlinkSync(file.path);
  return true;
}
