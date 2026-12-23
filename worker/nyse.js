// Full-day NYSE closures: a copy of the list in pipeline/nyse.py. Extend both each December;
// tools/test_pipeline.py fails if the two differ.
const HOLIDAYS = new Set([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03",
  "2026-09-07", "2026-11-26", "2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26",
  "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24", "2028-01-17",
  "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04", "2028-11-23",
  "2028-12-25",
]);
const NY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/* the New York date (YYYY-MM-DD) of a time in seconds */
export const nyDay = (at) => NY.format(new Date(at * 1000));

/* the NYSE session before the one a price stamped `at` belongs to */
export function priorSession(at) {
  const d = new Date(nyDay(at) + "T12:00:00Z");
  do d.setUTCDate(d.getUTCDate() - 1); while (d.getUTCDay() % 6 === 0 || HOLIDAYS.has(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}
