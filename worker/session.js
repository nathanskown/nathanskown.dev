// One rule for "which session is this price from, and what is it measured against" (same as pipeline/src_market.py settle).
// Yahoo's quote block has been seen (Dec 22, 2026) naming a close two sessions old as the previous close, and rolling an
// index price back to the day before while its chart already showed today. The bars are the reference for both.

const HOUR = 3600;

/* The close just before the session `at` belongs to. days: [[time, close or null], ...] daily bars, oldest first.
   When that bar is still empty, the quote block's own figure is used only if it is not simply an older session's close. */
export function prevClose(days, at, quoted, maxGapDays = 0) {
  let k = -1;
  (days || []).forEach(([ts], i) => { if (ts <= at + HOUR / 6) k = i; });
  if (k < 1) return null;
  const [ts, close] = days[k - 1];
  if (maxGapDays && at - ts > maxGapDays * 24 * HOUR) return null;   // a session is missing from the bars
  if (close !== null && close !== undefined) return close;
  if (!quoted) return null;
  const older = days.slice(0, k - 1).some(([, c]) => c && Math.abs(c / quoted - 1) < 1e-4);
  return older ? null : quoted;
}

/* {price, time, prev}: the newer of the quote and the last chart bar, with a verified comparison close (null when it cannot be verified). */
export function settle(ch, days, maxGapDays = 0) {
  const m = ch.meta || {}, n = (ch.c || []).length;
  let price = m.regularMarketPrice ?? null, time = m.regularMarketTime ?? null;
  if (n && (price === null || !time || ch.t[n - 1] > time + HOUR / 4)) { price = ch.c[n - 1]; time = ch.t[n - 1]; }
  const prev = price === null || !time ? null : prevClose(days, time, m.chartPreviousClose ?? m.previousClose ?? null, maxGapDays);
  return { price, time, prev };
}
