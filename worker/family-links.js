// Outbound-link check for the private family archive. Runs once a day from the site's cron (worker/index.js) and
// tests a small batch of the web addresses that appear in the archive's text, oldest-checked first, so every link is
// seen about once a month. A link is marked dead only after two failed checks in a row: 404 or 410, no answer, or a
// server error. Sites that turn scripts away (401, 403, 429) are treated as working. Only the address is requested;
// nothing from the archive is sent anywhere.

export const LINK_RE = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:)\]]\)?/g;
const BATCH = 30;
const TIMEOUT_MS = 8000;

// every address in a piece of text, with an unbalanced closing ")" dropped (the same rule the pages use)
export function linksIn(text) {
  return (String(text || "").match(LINK_RE) || []).map((u) =>
    u.endsWith(")") && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length ? u.slice(0, -1) : u);
}

// 0 = fine, 1 = a failure (counts towards "dead")
export function failed(status) {
  if (status == null) return 1;
  if (status === 401 || status === 403 || status === 429) return 0;
  return status === 404 || status === 410 || status >= 500 ? 1 : 0;
}

async function probe(url, fetchFn) {
  const opts = (method) => ({ method, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "Mozilla/5.0 (compatible; link check)" } });
  try {
    let r = await fetchFn(url, opts("HEAD"));
    if (r.status === 405 || r.status === 501) r = await fetchFn(url, opts("GET"));
    if (r.body && r.body.cancel) r.body.cancel().catch(() => {});
    return r.status;
  } catch (e) {
    return null;
  }
}

export async function checkFamilyLinks(env, { now = new Date(), fetchFn = fetch, batch = BATCH } = {}) {
  const db = env && env.FAMILY_DB;
  if (!db) return { checked: 0 };
  const [a, b, c, d] = await db.batch([
    db.prepare("SELECT bio AS t FROM persons WHERE is_living = 0 AND bio IS NOT NULL"),
    db.prepare("SELECT caption AS t FROM items WHERE caption IS NOT NULL"),
    db.prepare("SELECT source AS t FROM relationships"),
    db.prepare("SELECT coalesce(body, '') || ' ' || coalesce(url, '') AS t FROM context"),
  ]);
  const urls = new Set();
  for (const res of [a, b, c, d]) for (const row of res.results) for (const u of linksIn(row.t)) if (u.length <= 2000) urls.add(u);
  const { results: known } = await db.prepare("SELECT url FROM link_checks").all();
  const have = new Set(known.map((r) => r.url));
  const add = [...urls].filter((u) => !have.has(u));
  const gone = [...have].filter((u) => !urls.has(u));
  const writes = [
    ...add.map((u) => db.prepare("INSERT OR IGNORE INTO link_checks (url) VALUES (?1)").bind(u)),
    ...gone.map((u) => db.prepare("DELETE FROM link_checks WHERE url = ?1").bind(u)),
  ];
  if (writes.length) await db.batch(writes);
  const { results: due } = await db.prepare(
    "SELECT url, fails FROM link_checks ORDER BY checked_at IS NOT NULL, checked_at LIMIT ?1").bind(batch).all();
  const at = now.toISOString().replace(/\.\d+Z$/, "Z");
  const checked = await Promise.all(due.map(async (r) => {
    const status = await probe(r.url, fetchFn);
    const fails = failed(status) ? r.fails + 1 : 0;
    return db.prepare("UPDATE link_checks SET status = ?2, fails = ?3, dead = ?4, checked_at = ?5 WHERE url = ?1")
      .bind(r.url, status, fails, fails >= 2 ? 1 : 0, at);
  }));
  if (checked.length) await db.batch(checked);
  return { checked: checked.length, known: urls.size };
}

// the addresses currently marked dead (an empty set if the table is missing)
export async function deadLinks(db) {
  try {
    const { results } = await db.prepare("SELECT url FROM link_checks WHERE dead = 1").all();
    return new Set(results.map((r) => r.url));
  } catch (e) {
    return new Set();
  }
}
