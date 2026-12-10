type Bar = { timestamp: number; high: number; low: number; close: number };
type PriceAction = { intradayCandles: Bar[]; dailyCandles: Bar[] };
export type PostDropBreakout = { low: number; high: number } | null | undefined;

/** Undefined means normal selection, null means a selloff without a tested local ceiling. */
export function postDropBreakout(action: PriceAction, price: number, asOf: number): PostDropBreakout {
  const bars = action.intradayCandles.filter(bar => bar.timestamp + 300_000 <= asOf &&
    bar.timestamp >= asOf - 48 * 3_600_000 && Number.isFinite(bar.high) && bar.low > 0 &&
    bar.high >= bar.low && bar.close >= bar.low && bar.close <= bar.high)
    .sort((a, b) => a.timestamp - b.timestamp);
  let peak = Math.max(0, ...action.dailyCandles.filter(bar => bar.timestamp < (bars[0]?.timestamp ?? asOf) &&
    asOf - bar.timestamp <= 96 * 3_600_000 && Number.isFinite(bar.high)).map(bar => bar.high));
  let trough = Infinity, reset = -1;
  for (const [index, bar] of bars.entries()) {
    if (bar.high > peak) { peak = bar.high; trough = Infinity; reset = -1; }
    if (bar.low <= peak * 0.8 && bar.low < trough) { trough = bar.low; reset = index; }
  }
  if (!peak || price > peak * 0.8) return undefined;
  if (reset === -1) return null;
  const range = bars.slice(reset + 1);
  for (let right = range.length - 2; right >= 2; right--) {
    const high = range[right].high;
    if (high <= price || range[right].close >= high * 0.995 || range[right + 1].high > high * 1.015 ||
        range.slice(right + 1).some(bar => bar.close > high * 1.015)) continue;
    for (let left = right - 2; left >= 0; left--) {
      const first = range[left];
      if (Math.abs(first.high - high) > high * 0.015 || first.close >= first.high * 0.995 ||
          !range.slice(left + 1, right).some(bar => bar.close <= high * 0.98)) continue;
      return { low: Math.min(first.high, high), high: Math.max(first.high, high) };
    }
  }
  return null;
}

export function breakoutFitsPostDrop(ceiling: PostDropBreakout, price: number | null | undefined): boolean {
  return ceiling === undefined || Boolean(ceiling && price && price >= ceiling.low && price <= ceiling.high * 1.01);
}
