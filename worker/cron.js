// Backup clock for the data bots. GitHub runs scheduled workflows late or not at all when it is busy (since mid-Nov 2026
// most hourly finance and sports runs were dropped), so the site Worker also starts them itself through GitHub's
// "workflow_dispatch" API, at the same times the workflow files list.
//
// How it fires: wrangler.jsonc has ONE Cloudflare Cron Trigger, "7,17,23,37,41,47 * * * *" (the six minutes-past-the-hour any
// workflow schedule uses). The free plan allows only a few cron triggers per account, so instead of one trigger per
// schedule, scheduled() runs at each of those minutes and dispatchesFor() below decides which workflows are due.
// The SCHEDULES table copies the "cron:" lines in .github/workflows/refresh-finance.yml and refresh-sports.yml, and the
// job names each one runs today (pipeline/run.py pick() and pipeline/sports/run.py pick()). When a workflow's cron line
// changes, change it here too, and add its minute to the trigger in wrangler.jsonc if it is a new minute.
// If GitHub's own schedule also fires, the workflow's concurrency group queues the second run and the bot skips commits
// that change nothing, so a double start costs a few Actions minutes, not bad data.
//
// OWNER SET-UP (one time, nothing happens until this is done):
//   1. GitHub > your avatar > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate.
//      Repository access: "Only select repositories" > nathanskown.dev. Permissions > Repository > Actions: Read and write.
//      Nothing else. Pick an expiry (e.g. 1 year) and set a reminder to renew it.
//   2. Cloudflare dashboard > Workers & Pages > nathanskown-dev > Settings > Variables and Secrets > Add >
//      type "Secret", name GH_DISPATCH_TOKEN, value = the token. (Or: npx wrangler secret put GH_DISPATCH_TOKEN.)
//   Never put the token in a file in this repo. Without the secret the Worker logs one line and does nothing.

const REPO = "nathanskown/nathanskown.dev";
const REF = "main";

// [workflow file, cron line (UTC, same syntax as GitHub), value for the workflow's "jobs" input]
export const SCHEDULES = [
  ["refresh-finance.yml", "7 13-21 * * 1-5", "market fed"],               // hourly through the US trading day
  ["refresh-finance.yml", "41 13,14 * * 1-5", "market fed"],              // 9:41 AM ET: first post-open Digest by 9:45
  ["refresh-finance.yml", "47 12,13 * * 1-5", "macro"],                   // 8:47 AM ET: economic releases (skips if none)
  ["refresh-finance.yml", "17 14,15 * * 1-5", "macro"],                   // 10:17 AM ET: 10:00 releases, late 8:30 ones
  ["refresh-finance.yml", "37 21 * * 1-5", "market"],                     // after the close
  ["refresh-finance.yml", "7 14,22 * * 0,6", "market fed"],               // weekend headlines
  ["refresh-finance.yml", "17 11 * * *", "daily screener notes fed"],     // daily: quotes, earnings, macro
  ["refresh-finance.yml", "23 9 1,4,9,12,16,20,24,28 3,6,9,12 *", "quarterly"],       // after each SEC 13F data set is posted
  ["refresh-sports.yml", "17 0-6,14-23 * * *", "live"],                   // standings, injuries, house model
  ["refresh-sports.yml", "47 0-5,15-23 * * *", "live"],                   // half-hour runs through the game window (pre-game refresh)
  ["refresh-sports.yml", "17 9 * * *", "live"],                           // overnight catch-up
  ["refresh-sports.yml", "41 10 * * *", "daily"],                         // teams index, leaders, then everything
];

// One cron field ("7", "13-21", "0,6", "*", "*/5", "1-10/2") against a number.
export function fieldMatches(field, n) {
  return String(field).split(",").some((part) => {
    const [range, stepTxt] = part.split("/");
    const step = stepTxt ? parseInt(stepTxt, 10) : 1;
    if (!(step > 0)) return false;
    let lo, hi;
    if (range === "*") { lo = 0; hi = 99; }
    else if (range.includes("-")) [lo, hi] = range.split("-").map((x) => parseInt(x, 10));
    else { lo = hi = parseInt(range, 10); if (stepTxt) hi = 99; }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return false;
    return n >= lo && n <= hi && (n - lo) % step === 0;
  });
}

// Does a 5-field cron line fire at this UTC minute? Day of month and day of week combine like GitHub/Vixie cron:
// when both are restricted, either one matching is enough.
export function cronMatches(line, date) {
  const [mi, ho, dom, mon, dow] = String(line).trim().split(/\s+/);
  if (!fieldMatches(mi, date.getUTCMinutes()) || !fieldMatches(ho, date.getUTCHours()) || !fieldMatches(mon, date.getUTCMonth() + 1)) return false;
  const d = date.getUTCDay();
  const domOk = fieldMatches(dom, date.getUTCDate());
  const dowOk = fieldMatches(dow, d) || (d === 0 && fieldMatches(dow, 7));
  if (dom !== "*" && dow !== "*") return domOk || dowOk;
  return domOk && dowOk;
}

// -> [{ workflow, jobs }] due at this minute, one per workflow (job lists merged if two lines share a minute)
export function dispatchesFor(date, schedules = SCHEDULES) {
  const byWf = new Map();
  for (const [wf, line, jobs] of schedules) {
    if (!cronMatches(line, date)) continue;
    const have = byWf.get(wf) || [];
    for (const j of jobs.split(/\s+/)) if (j && !have.includes(j)) have.push(j);
    byWf.set(wf, have);
  }
  return [...byWf].map(([workflow, jobs]) => ({ workflow, jobs: jobs.join(" ") }));
}

let warnedNoToken = false;

async function dispatch(token, workflow, jobs) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "nathanskown-dev-cron",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref: REF, inputs: { jobs } }),
    signal: AbortSignal.timeout(15000),
  });
  // 204 = started. 401/403 = token missing rights or expired; 404 = wrong repo/file or token can't see the repo;
  // 422 = the workflow has no "jobs" input (or no workflow_dispatch). Only the status goes to the log, never the token.
  if (res.status === 204) console.log("cron dispatch ok", workflow, jobs);
  else console.error("cron dispatch failed", workflow, jobs, "HTTP", res.status);
  return res.status;
}

export async function runScheduled(scheduledTime, env) {
  const due = dispatchesFor(new Date(scheduledTime));
  if (!due.length) return [];
  const token = env && env.GH_DISPATCH_TOKEN;
  if (!token) {
    if (!warnedNoToken) console.warn("cron: GH_DISPATCH_TOKEN is not set, so the data workflows were not started (see worker/cron.js)");
    warnedNoToken = true;
    return [];
  }
  return Promise.all(due.map(({ workflow, jobs }) => dispatch(token, workflow, jobs).catch((e) => {
    console.error("cron dispatch error", workflow, String((e && e.name) || "error"));
    return 0;
  })));
}
