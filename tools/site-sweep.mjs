/* Checks every page the way a visitor's browser sees it. Development only: tools/ is never served.

   node tools/site-sweep.mjs [--url=http://localhost:8787] [--theme=light|dark|classic] [--width=375] [--pages=/finance/,/sports/]

   Needs a preview running (npx wrangler dev, so titles, canonical links and 404s are the real ones) and two packages that
   the site itself does not use: npm i --no-save playwright axe-core
   It looks for: script errors and failed requests, sideways scrolling, accessibility problems (axe), headings and
   landmarks, one address and a unique title per page, taps under 44px, text under 12px, keyboard focus that can't be seen,
   endless animation with reduced motion on, unfinished projects or betting words outside their place, and how many text
   sizes and line heights a page uses. Exit code 1 when anything is found. */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const need = createRequire(import.meta.url);
const { chromium } = need("playwright");
const axeSource = readFileSync(need.resolve("axe-core/axe.min.js"), "utf8");
const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").slice(name.length + 3) || fallback;
const base = arg("url", "http://localhost:8787"), theme = arg("theme", "light"), width = Number(arg("width", "375"));
const phone = width < 760;

const TEAMS = ["lions", "pistons", "red-wings", "tigers", "msu-football", "msu-basketball", "msu-hockey"];
const LEAGUES = { nfl: "football/nfl", nhl: "hockey/nhl", nba: "basketball/nba", mlb: "baseball/mlb", ncaab: "basketball/mens-college-basketball" };
const PAGES = ["/", "/finance/", "/finance/overview/", "/finance/digest/", "/finance/headlines/", "/finance/wire/", "/finance/quote/", "/finance/quote/?sym=AAPL",
  "/finance/quote/?sym=%5EGSPC&range=1Y", "/finance/ir/?sym=AAPL", "/finance/ownership/?sym=AAPL", "/finance/index-calendar/", "/finance/notes/",
  "/finance/earnings/", "/finance/macro/", "/finance/screener/", "/finance/fed/", "/sports/", "/sports/scores/", "/sports/teams/", "/sports/teams/?lg=nfl",
  "/sports/odds/", "/sports/simulator/", "/sports/injuries/", "/sports/luck-watch/", "/sports/schedule-strength/", "/sports/track-record/",
  "/sports/methodology/", "/sports/model-history/", ...TEAMS.map((t) => `/sports/team/${t}/`), "/sports/team/?lg=ncaab&id=2011", "/sports/game/",
  "/under-the-hood/", "/music/", "/music/track/", "/music/artist/", "/music/leaderboard/", "/editions/", "/about/", "/career/", "/status/", "/wip/", "/404"];

// one current game per league, from the same scoreboard the site reads
async function games() {
  const found = await Promise.all(Object.entries(LEAGUES).map(async ([lg, path]) => {
    try {
      const r = await fetch(`${base}/api/espn/site/v2/sports/${path}/scoreboard`);
      const id = (await r.json()).events?.[0]?.id;
      return id ? `/sports/game/?lg=${lg}&id=${id}` : null;
    } catch { return null; }
  }));
  return found.filter(Boolean);
}

// runs inside the page
function inspect({ path, phone, classic }) {
  const out = [], text = document.body.innerText, main = document.querySelector("main");
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0"; };
  const count = (sel) => [...document.querySelectorAll(sel)].filter(seen).length;
  const name = (e) => `${e.tagName.toLowerCase()} "${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 24)}"`;
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`scrolls sideways: ${document.documentElement.scrollWidth}px wide`);

  const wip = path.startsWith("/wip/");
  // The Games section is allowed Dingers and Zombie Tower (owner's exception, see CLAUDE.md).
  const games = path.startsWith("/music/");
  const links = document.querySelectorAll('a[href*="/wip"]' + (games ? ':not([href="/wip/dingers/"],[href="/wip/zombie-tower/"])' : "")).length;
  if (path === "/" ? links !== 1 : !wip && links) out.push(`${links} links to unfinished projects`);
  const project = !wip && text.match(games ? /Redrawn|Breach\b|Please Hold/i : /Dingers|Zombie Tower|Redrawn|Breach\b|Please Hold|walk-off/i);
  if (project) out.push(`names an unfinished project: ${project[0]}`);
  const bets = text.match(/market-informed|Draft ?Kings|sportsbook|closing (?:total|line|price)|betting line|Your line|no-vig|Vs\. the close/gi);
  if (bets && !path.startsWith("/finance/")) out.push(`betting words: ${[...new Set(bets)].join(", ")}`);
  if (classic) return { out };

  if (count("h1") !== 1) out.push(`${count("h1")} main headings`);
  if (document.querySelectorAll("main").length !== 1) out.push("not exactly one main area");
  if (document.documentElement.lang !== "en") out.push("no page language");
  for (const rel of ["apple-touch-icon", "manifest"]) if (document.querySelectorAll(`link[rel=${rel}]`).length !== 1) out.push(`${rel} link missing or doubled`);
  const tables = [...document.querySelectorAll("table")].filter(seen).filter((t) => !t.caption && !t.getAttribute("aria-label") && !t.getAttribute("aria-labelledby")).length;
  if (tables) out.push(`${tables} tables without a caption`);
  const images = [...document.querySelectorAll("img:not([width]):not([height])")].filter(seen).length;
  if (images) out.push(`${images} images without a size`);

  if (phone) {
    const inSentence = (e) => getComputedStyle(e).display === "inline" &&
      [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.data.replace(/[\s·|›»,.()–-]/g, "").length > 3);
    const small = [];
    for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]")) {
      if (!seen(e) || e.closest("[aria-hidden=true],[inert]") || inSentence(e)) continue;
      const r = (e.closest("label") || e).getBoundingClientRect();
      if (r.right > 0 && r.bottom + scrollY > 0 && (r.width < 43.5 || r.height < 43.5)) small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (small.length) out.push(`${small.length} taps under 44px: ${small.slice(0, 3).join("; ")}`);
  }

  const sizes = new Set(), heights = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let tiny = 0;
  while (walk.nextNode()) {
    const e = walk.currentNode.parentElement;
    if (!walk.currentNode.data.trim() || e.closest("svg,script,style,noscript") || !seen(e)) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    if (!px) continue;
    sizes.add(px.toFixed(1));
    heights.add(s.lineHeight === "normal" ? "normal" : (parseFloat(s.lineHeight) / px).toFixed(2));
    if (px < 11.9 && !e.closest("[aria-hidden=true]")) tiny++;
  }
  if (tiny) out.push(`${tiny} pieces of text under 12px`);
  if (!wip && !phone && sizes.size > 12) out.push(`${sizes.size} text sizes (12 at most)`);
  if (!wip && !phone && heights.size > 6) out.push(`${heights.size} line heights (6 at most)`);
  const moving = document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length;
  if (moving) out.push(`${moving} endless animations with reduced motion on`);
  const robots = document.querySelector("meta[name=robots]")?.content || "", hidden = wip || ["/status/", "/404"].includes(path);
  if (hidden !== /noindex/.test(robots)) out.push(hidden ? "should be hidden from search" : "is hidden from search");
  const canonical = document.querySelectorAll("link[rel=canonical]");
  if (path !== "/404" && canonical.length !== 1) out.push(`${canonical.length} canonical links`);
  return { out, title: document.title, about: document.querySelector("meta[name=description]")?.content || "" };
}

async function focusWalk(page) {
  const hidden = new Set(), bare = new Set();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      let e = document.activeElement;
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      if (!e || e === document.body) return null;
      const r = e.getBoundingClientRect(), s = getComputedStyle(e), box = e.closest("label") || e;
      // the middle of the part that is on screen above the ticker: a scrolling table can be taller than the window
      const low = Math.min(innerHeight, document.querySelector(".f-tape,.s-crawl,.mx-tape")?.getBoundingClientRect().top || innerHeight);
      const y1 = Math.max(r.top, 0), y2 = r.height > 200 ? Math.min(r.bottom, low) : r.bottom;
      const top = e.getRootNode().elementFromPoint(r.left + r.width / 2, (y1 + y2) / 2);
      const ring = [s, getComputedStyle(box), getComputedStyle(e.parentElement || e)].some((x) => x.outlineStyle !== "none" || x.boxShadow !== "none");
      return { name: (e.textContent || e.ariaLabel || e.tagName).trim().slice(0, 24), covered: !(top && (box.contains(top) || top.contains(e))), ring };
    });
    if (at?.covered) hidden.add(at.name);
    if (at && !at.ring) bare.add(at.name);
  }
  return [...(hidden.size ? [`focus covered: ${[...hidden].slice(0, 3).join("; ")}`] : []), ...(bare.size ? [`no focus ring: ${[...bare].slice(0, 3).join("; ")}`] : [])];
}

const list = arg("pages") ? arg("pages").split(",") : [...PAGES, ...(await games())];
// show permanent scrollbars, as a mouse user sees them: hidden ones let an 8px sideways scroll pass (Dec 23, 2026)
const BARS = { ignoreDefaultArgs: ["--hide-scrollbars"] };
const browser = await chromium.launch({ channel: "chrome", ...BARS }).catch(() => chromium.launch(BARS));
const titles = new Map(), abouts = new Map(), queue = [...list];
let problems = 0, limited = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const path = queue.shift(), found = [];
    const context = await browser.newContext({ viewport: { width, height: phone ? 812 : 800 }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", bypassCSP: true });
    const page = await context.newPage();
    page.on("pageerror", (e) => found.push(`script error: ${e.message.slice(0, 120)}`));
    page.on("response", (r) => { if (r.status() === 429) limited++; else if (r.status() >= 400 && path !== "/404" && r.url().startsWith(base)) found.push(`${r.status()} ${r.url().slice(base.length, base.length + 80)}`); });
    try {
      await page.addInitScript((t) => localStorage.setItem("nskn.home", t), theme);
      const answer = await page.goto(base + path, { waitUntil: "load", timeout: 30000 });
      if ((answer.status() === 404) !== (path === "/404")) found.push(`answered ${answer.status()}`);
      await page.waitForTimeout(2200);
      const seen = await page.evaluate(inspect, { path, phone, classic: theme === "classic" });
      found.push(...seen.out);
      for (const [map, value, what] of [[titles, seen.title, "title"], [abouts, seen.about, "description"]]) {
        if (!value || path === "/404") continue;
        if (map.has(value)) found.push(`same ${what} as ${map.get(value)}`);
        map.set(value, path);
      }
      if (theme !== "classic") {
        await page.evaluate(axeSource);
        const result = await page.evaluate((tags) => window.axe.run(document, { runOnly: tags }), ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]);
        for (const v of result.violations) found.push(`axe ${v.id}: ${v.nodes.length}, first ${v.nodes[0].target.join(" ").slice(0, 100)}`);
        await page.evaluate(() => scrollTo(0, 0));
        found.push(...await focusWalk(page));
      }
    } catch (e) { found.push(`could not check: ${e.message.slice(0, 120)}`); }
    await context.close();
    problems += found.length;
    for (const f of new Set(found)) console.log(`${path}  ${f}`);
  }
}));
await browser.close();
if (limited) console.log(`${limited} requests met the site's own rate limit: some pages were checked without live data. Check fewer pages at a time with --pages.`);
console.log(`${list.length} pages, ${theme}, ${width}px: ${problems ? problems + " things to look at" : "nothing found"}`);
process.exit(problems ? 1 : 0);
