// Timeline and map of the private family archive. Both pages read the same
// filtered life_events rows, so a set of URL filters always shows the same events.
// Drawn on the server in the archive's own heirloom look. Map outlines are
// public-domain Natural Earth, stored in worker/family-map-data.js: no tiles,
// fonts or other outside requests.

import { ancestorsOf, chooseRoot, familyGraph, familyLines } from "./family-tree.js";
import { ADMIN1, COUNTRIES } from "./family-map-data.js";
import { displayName, shell } from "./family-pages.js";

const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const KIND = {
  birth: "Born", marriage: "Married", death: "Died", burial: "Buried",
  immigration: "Immigrated", census: "Census", residence: "Lived",
  naturalization: "Naturalized", military: "Military", origin: "Origin",
  registration: "Registered for the draft",
};
const STAGE = {
  origin: 0, birth: 1,
  immigration: 2,
  residence: 3, census: 3, marriage: 3, military: 3,
  registration: 3, naturalization: 3,
  death: 4, burial: 5,
};
const SENSITIVE = /funeral|undertaker|mortuar|informant|cause[\s-]*of[\s-]*death|obituar/i;
const STREET = /\b(?:\d{1,6}\s+)?[A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+)*\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct)\b\.?/g;
const LINE_COLOR = ["var(--l0)", "var(--l1)", "var(--l2)", "var(--l3)"];

// Each view: its middle, how many degrees tall it is, and how much narrower a degree
// of longitude is there, so land keeps its true shape.
const VIEWS = {
  world: { label: "World", lon: 10, lat: 11, span: 138, squeeze: 0.72 },
  na: { label: "North America", lon: -97, lat: 39, span: 34, squeeze: 0.777 },
  eu: { label: "Europe", lon: 13, lat: 50.5, span: 20, squeeze: 0.636 },
};
const W = 900, H = 480;

export function scrubShown(text) {
  const s = String(text || "");
  if (SENSITIVE.test(s) || /\[snippet withheld:/i.test(s)) return "Source withheld";
  const held = [];
  const protectedText = s.replace(/\bno(?:\s+street)?\s+address(?:\s+given)?\b/gi, (phrase) => {
    held.push(phrase);
    return `\u0000${held.length - 1}\u0000`;
  });
  let out = protectedText.replace(STREET, (match, offset, whole) => {
    const saint = /\bSt\.?$/.test(match) && (match.endsWith(".") ? /^\s+[A-Z]/.test(whole.slice(offset + match.length)) : /^\.\s+[A-Z]/.test(whole.slice(offset + match.length)));
    return saint ? match : "";
  }).replace(/\[street address omitted\]/gi, "").replace(/\s+/g, " ").trim();
  held.forEach((phrase, i) => { out = out.replace(`\u0000${i}\u0000`, phrase); });
  out = out.replace(/\(\s*0\s+sources?\b[^)]*\)?/gi, " ").replace(/\(\s*$/g, " ").replace(/\s+/g, " ").trim();
  if ((out.match(/\(/g) || []).length > (out.match(/\)/g) || []).length) out = out.slice(0, out.lastIndexOf("(")).trim();
  return out;
}

function shownDate(text) {
  const s = String(text || "").trim();
  if (!s || /^undated$/i.test(s)) return "Date unknown";
  return s;
}

export function parseFilters(params) {
  const g = (k) => String(params.get(k) || "").trim();
  const from = g("from"), to = g("to");
  return {
    line: g("line"),
    person: g("person"),
    ancestors: g("ancestors") === "1",
    type: g("type"),
    from: /^\d{3,4}$/.test(from) ? Number(from) : null,
    to: /^\d{3,4}$/.test(to) ? Number(to) : null,
    unconfirmed: g("unconfirmed") === "1",
    view: VIEWS[g("view")] ? g("view") : "", // "" lets the map choose
  };
}

export function filterQuery(f, extra = {}) {
  const q = new URLSearchParams();
  const all = { ...f, ...extra };
  if (all.line) q.set("line", all.line);
  if (all.person) q.set("person", all.person);
  if (all.ancestors) q.set("ancestors", "1");
  if (all.type) q.set("type", all.type);
  if (all.from != null) q.set("from", String(all.from));
  if (all.to != null) q.set("to", String(all.to));
  if (all.unconfirmed) q.set("unconfirmed", "1");
  if (all.view) q.set("view", all.view);
  const s = q.toString();
  return s ? `?${s}` : "";
}

function decadeOf(year) {
  return year == null ? null : Math.floor(year / 10) * 10;
}

async function safeAll(db, sql, failed) {
  try {
    return (await db.prepare(sql).all()).results || [];
  } catch (e) {
    console.error("family timeline read failed", e && e.message);
    failed.push(true);
    return [];
  }
}

async function rootSetting(db) {
  try {
    const r = await db.prepare("SELECT value FROM settings WHERE key = 'root_person'").first();
    return r ? r.value : null;
  } catch (e) {
    return null;
  }
}

export async function loadArchive(db) {
  const failed = [];
  const [persons, rels, events, places, stored] = await Promise.all([
    safeAll(db, "SELECT * FROM persons", failed),
    safeAll(db, "SELECT person_a, person_b, type, status FROM relationships", failed),
    safeAll(db, `SELECT e.*, COALESCE(p.display_name, e.place_label) AS place_name, p.level, p.lat, p.lon, p.approved
                 FROM life_events e LEFT JOIN places p ON p.place_id = e.place_id`, failed),
    safeAll(db, "SELECT * FROM places WHERE approved = 1", failed),
    rootSetting(db),
  ]);
  return { persons, rels, events, places, stored, failed: failed.length > 0 };
}

function lineIndex(persons, rels, stored) {
  const g = familyGraph(persons, rels);
  const root = chooseRoot(g, stored);
  const lines = familyLines(g, root);
  return { g, root, lines };
}

// One wedding can be recorded once under each spouse. When the tree says two people married and their
// records agree, show it once, keeping the more exact date.
function mergeMarriages(events, rels) {
  const couples = new Set(rels.filter((r) => r.type === "spouse").flatMap((r) => [`${r.person_a}|${r.person_b}`, `${r.person_b}|${r.person_a}`]));
  const agree = (a, b, k) => a[k] == null || b[k] == null || a[k] === b[k];
  const exact = (e) => (e.day != null ? 4 : 0) + (e.month != null ? 2 : 0) + (e.spouse_id ? 1 : 0);
  const gone = new Set(), joined = new Map();
  const weddings = events.filter((e) => e.kind === "marriage" && e.year != null);
  for (const a of weddings) {
    if (gone.has(a.id) || joined.has(a.id)) continue;
    const b = weddings.find((x) => x.id !== a.id && !gone.has(x.id) && !joined.has(x.id) && couples.has(`${a.person_id}|${x.person_id}`)
      && x.status === a.status && x.year === a.year && agree(a, x, "month") && agree(a, x, "day") && agree(a, x, "place_name")
      && (!a.spouse_id || a.spouse_id === x.person_id) && (!x.spouse_id || x.spouse_id === a.person_id));
    if (!b) continue;
    const [keep, drop] = exact(b) > exact(a) ? [b, a] : [a, b];
    const at = keep.place_name ? keep : drop;
    joined.set(keep.id, { ...keep, spouse_id: drop.person_id, place_id: at.place_id, place_name: at.place_name, place_label: at.place_label, level: at.level, lat: at.lat, lon: at.lon, approved: at.approved });
    gone.add(drop.id);
  }
  return events.filter((e) => !gone.has(e.id)).map((e) => joined.get(e.id) || e);
}

// Oldest first. Within a year, by month; an entry with no month goes mid-year, but never before
// that person's own birth or after their own death.
function chronological(list) {
  const born = new Map(), died = new Map();
  for (const e of list) {
    if (e.kind === "birth") born.set(`${e.person_id}|${e.year}`, e.month ?? 0);
    if (e.kind === "death") died.set(`${e.person_id}|${e.year}`, e.month ?? 13);
  }
  const when = (e) => {
    if (e.month != null) return e.month;
    if (e.kind === "birth" || e.kind === "origin") return 0;
    if (e.kind === "death" || e.kind === "burial") return 13;
    const k = `${e.person_id}|${e.year}`;
    return Math.min(Math.max(6.5, born.get(k) ?? 0), died.get(k) ?? 13);
  };
  return list.map((e) => ({ e, m: when(e) })).sort((a, b) => (a.e.year ?? 9999) - (b.e.year ?? 9999)
    || a.m - b.m || (a.e.day ?? 0) - (b.e.day ?? 0)
    || (STAGE[a.e.kind] ?? 2) - (STAGE[b.e.kind] ?? 2)
    || String(a.e.person_id).localeCompare(String(b.e.person_id)) || a.e.kind.localeCompare(b.e.kind)).map((x) => x.e);
}

export function filterEvents(archive, filters) {
  const { persons, rels, stored } = archive;
  const events = mergeMarriages(archive.events, rels);
  const byId = new Map(persons.map((p) => [p.id, p]));
  const { g, lines } = lineIndex(persons, rels, stored);
  const line = lines.find((l) => l.key === filters.line);
  let ancestorSet = null;
  if (filters.person && filters.ancestors && g.byId.has(filters.person)) {
    ancestorSet = ancestorsOf(g, filters.person);
    ancestorSet.add(filters.person);
  }
  const out = [];
  for (const raw of events) {
    let e = raw;
    const p = byId.get(e.person_id);
    if (!p || p.is_living) continue;
    const spouse = e.spouse_id ? byId.get(e.spouse_id) : null;
    if (spouse && spouse.is_living) continue;
    if (e.person_id === "barbara-gassman" && (e.kind === "death" || e.kind === "burial")) {
      e = { ...e, place_id: null, place_name: null, place_label: null, lat: null, lon: null, level: null };
    }
    if (!filters.unconfirmed && e.status !== "confirmed") continue;
    if (filters.type && e.kind !== filters.type) continue;
    if (filters.person && !filters.ancestors && e.person_id !== filters.person && e.spouse_id !== filters.person) continue;
    if (ancestorSet && !ancestorSet.has(e.person_id) && !(e.spouse_id && ancestorSet.has(e.spouse_id))) continue;
    if (line && !line.members.has(e.person_id) && !(e.spouse_id && line.members.has(e.spouse_id))) continue;
    if (filters.from != null && (e.year == null || e.year < filters.from)) continue;
    if (filters.to != null && (e.year == null || e.year > filters.to)) continue;
    if (e.place_id && e.approved !== 1 && e.approved !== true) {
      e = { ...e, place_id: null, place_name: null, lat: null, lon: null };
    }
    out.push({
      ...e,
      person: p,
      spouse,
      place_name: e.place_name || null,
      source: scrubShown(e.source),
    });
  }
  return chronological(out);
}

export function eventIds(events) {
  return events.map((e) => e.id);
}

function statusBadge(status) {
  return status === "confirmed"
    ? `<span class="b ok">Confirmed</span>`
    : `<span class="b warn">Unconfirmed</span>`;
}

function personLink(p) {
  return `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>`;
}

// who an event is about: both people for a wedding
const eventPeople = (e) => personLink(e.person) + (e.spouse ? ` and ${personLink(e.spouse)}` : "");

// A source line only when it says something; otherwise point to the profile, where the full sources are.
function sourceHtml(e) {
  const s = String(e.source || "").replace(/^…\S*\s+/, "… ").trim();
  if (s.length < 16 || /^(?:Source withheld|See the person.s record)/.test(s)) {
    return `<a class="src-link" href="/family/p/${esc(e.person_id)}">Sources on the profile</a>`;
  }
  return `<details class="src"><summary>Source</summary><p>${esc(s)}</p></details>`;
}

// "Showing …" line: what the filters are doing, how many events, and how many are held back
function showing(archive, filters, events, path) {
  const { persons, rels, stored } = archive;
  const p = persons.find((x) => x.id === filters.person && !x.is_living);
  const line = filters.line && lineIndex(persons, rels, stored).lines.find((l) => l.key === filters.line);
  const parts = [];
  if (p) parts.push(`${displayName(p)}${filters.ancestors ? " and their ancestors" : ""}`);
  if (line) parts.push(`${line.surname} line`);
  if (KIND[filters.type]) parts.push(KIND[filters.type]);
  if (filters.from != null || filters.to != null) {
    parts.push(filters.from == null ? `up to ${filters.to}` : filters.to == null ? `from ${filters.from}` : `${filters.from} to ${filters.to}`);
  }
  const held = filters.unconfirmed ? 0 : filterEvents(archive, { ...filters, unconfirmed: true }).filter((e) => e.status !== "confirmed").length;
  const count = `${events.length} event${events.length === 1 ? "" : "s"}${held ? ` · ${held} unconfirmed hidden` : ""}`;
  const clear = parts.length ? ` <a href="${esc(path + filterQuery({ unconfirmed: filters.unconfirmed, view: filters.view }))}">Clear filters</a>` : "";
  return `<p class="showing">${parts.length ? `Showing <b>${esc(parts.join(" · "))}</b> · ` : ""}${count}${clear}</p>`;
}

function filterForm(archive, filters, action) {
  const { persons, rels, stored } = archive;
  const { lines } = lineIndex(persons, rels, stored);
  const deceased = persons.filter((p) => !p.is_living).sort((a, b) => displayName(a).localeCompare(displayName(b)));
  const kinds = Object.keys(KIND);
  const hid = (k, v) => (v ? `<input type="hidden" name="${k}" value="${esc(v)}">` : "");
  const decades = decadesOf(archive.events);
  const pick = (name, value, end) => {
    const opts = decades.map((d) => [d + end, `${d}s`]);
    if (value != null && !opts.some(([v]) => v === value)) opts.push([value, String(value)]);
    return `<select name="${name}"><option value="">Any time</option>${opts.sort((a, b) => a[0] - b[0]).map(([v, t]) =>
      `<option value="${v}"${v === value ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  };
  return `<details class="tl-filterbox"><summary>Filters</summary><form class="tl-filters" method="get" action="${esc(action)}">
<label>Family line <select name="line"><option value="">Whole family</option>${lines.map((l) =>
    `<option value="${esc(l.key)}"${filters.line === l.key ? " selected" : ""}>${esc(l.surname)}</option>`).join("")}</select></label>
<label>Person <select name="person"><option value="">Anyone</option>${deceased.map((p) =>
    `<option value="${esc(p.id)}"${filters.person === p.id ? " selected" : ""}>${esc(displayName(p))}</option>`).join("")}</select></label>
<label class="chk"><input type="checkbox" name="ancestors" value="1"${filters.ancestors ? " checked" : ""}> And their ancestors</label>
<label>Event <select name="type"><option value="">Every kind</option>${kinds.map((k) =>
    `<option value="${k}"${filters.type === k ? " selected" : ""}>${KIND[k]}</option>`).join("")}</select></label>
<label>From ${pick("from", filters.from, 0)}</label>
<label>To ${pick("to", filters.to, 9)}</label>
${filters.unconfirmed ? hid("unconfirmed", "1") : ""}
${action.endsWith("/map/") && filters.view ? hid("view", filters.view) : ""}
<button type="submit">Apply filters</button>
</form></details><script>if(matchMedia("(min-width:641px)").matches)document.querySelector(".tl-filterbox").open=true</script>`;
}

function toggleLink(path, filters) {
  const next = { ...filters, unconfirmed: !filters.unconfirmed };
  const href = path + filterQuery(next);
  return filters.unconfirmed
    ? `<a class="tl-toggle" href="${esc(href)}">Hide unconfirmed events</a>`
    : `<a class="tl-toggle" href="${esc(href)}">Show unconfirmed events</a>`;
}

const PAGE_CSS = `
.tl-filterbox{margin:0 0 8px}
.tl-filterbox>summary{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;font:600 16px var(--sans)}
.tl-filterbox>summary::-webkit-details-marker{display:none}.tl-filterbox>summary::before{content:"+";display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:1px solid var(--ink);font:500 18px/1 var(--sans)}.tl-filterbox[open]>summary::before{content:"−"}
.showing{margin:0 0 14px;color:var(--ink2)}.showing b{color:var(--ink)}.showing a{display:inline-flex;align-items:center;min-height:44px;margin-left:8px}
.tl-filters{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:end;margin:0 0 18px;padding:14px 0;border-top:1px solid var(--ink);border-bottom:1px solid var(--line)}
.tl-filters label{display:flex;flex-direction:column;gap:4px;font:600 15px var(--sans);color:var(--ink2)}
.tl-filters .chk{flex-direction:row;align-items:center;min-height:44px;gap:8px}
.tl-filters select,.tl-filters input[type=text],.tl-filters input:not([type=checkbox]){min-height:44px;font-size:16px;padding:0 10px;border:1px solid var(--line2);background:transparent;color:var(--ink)}
.tl-filters button,.tl-toggle,.map-views a,.map-tools button,.decade a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);text-decoration:none;font:600 15px var(--sans);cursor:pointer}
.tl-toggle{margin:0 0 18px}
.decade{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 22px}
.decade a{min-width:44px;padding:0 10px}
.tl-dec{margin:0 0 28px}
.tl-dec h2{margin:0 0 8px;font:600 17px var(--sans);position:sticky;top:61px;z-index:1;background:var(--bg);padding:8px 0}
.tl-dec,.place-list>li{scroll-margin-top:72px}
.tl-item{display:grid;grid-template-columns:18px minmax(0,1fr);gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}
.tl-item .mk{width:12px;height:12px;border-radius:50%;border:2px solid var(--ink);background:var(--ink);margin-top:8px}
.tl-item.unc{border-bottom-style:dashed}
.tl-item.unc .mk{background:transparent}
.tl-item .when{font:600 15px var(--sans);color:var(--ink2)}
.tl-item .what{font:500 20px/1.3 var(--serif);margin:2px 0}
.tl-item .meta{display:flex;flex-wrap:wrap;align-items:center;gap:0 16px;min-height:44px}
.tl-item .src[open]{flex-basis:100%}.tl-item .src p{margin:0 0 8px;overflow-wrap:anywhere}
.src-link{display:inline-flex;align-items:center;min-height:44px;font:600 15px var(--sans)}
.tl-item .src summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font:600 15px var(--sans)}
.map-wrap{position:relative;border:1px solid var(--line);background:var(--soft);margin:0 0 18px}
.map-wrap svg{display:block;width:100%;height:auto;max-height:72vh}
.map-views,.map-tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.map-tools{display:none;position:absolute;right:10px;bottom:10px;flex-direction:column}
.js .map-tools{display:flex}
.map-views a[aria-current]{background:var(--ink);color:var(--bg)}
.map-tools button{width:44px;padding:0}
.land{fill:var(--line);stroke:var(--ink3);stroke-width:.6;vector-effect:non-scaling-stroke}
.admin{fill:none;stroke:var(--line2);stroke-width:.6;vector-effect:non-scaling-stroke}
#fam-map{--z:1;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none}
#fam-map.moved{touch-action:none}#fam-map.drag{cursor:grabbing}
.pin,.pin text{cursor:pointer;text-decoration:none}
.pin .hit{fill:transparent!important;stroke:none!important}
.pin:focus-visible{outline:none}.pin:focus-visible circle:not(.hit){stroke:var(--ink);stroke-width:4;paint-order:stroke}
.pin circle{fill:var(--ink);stroke:var(--bg);stroke-width:1.5}
.pin.unc circle{fill:var(--bg);stroke:var(--ink);stroke-dasharray:3 2}
.pin text{fill:var(--bg);font:600 12px var(--sans);text-anchor:middle}
.pin.unc text{fill:var(--ink)}
.leg{fill:none;stroke-width:calc(1.8px*var(--z))}
.leg.unc{stroke-dasharray:calc(5px*var(--z)) calc(4px*var(--z))}
.unc-leg{fill:var(--ink);font:600 12px var(--sans);font-size:calc(12px*var(--z))}
.cluster circle{fill:var(--ink)}
.cluster text{fill:var(--bg);font:600 12px var(--sans);text-anchor:middle}
.place-list{list-style:none;margin:0;padding:0}
.place-list>li{border-bottom:1px solid var(--line);padding:12px 0}
.place-list h3{margin:0 0 6px;font:500 20px var(--serif)}
.place-list summary{display:flex;align-items:baseline;gap:4px 14px;flex-wrap:wrap;min-height:44px;cursor:pointer;padding:6px 0}
.place-list summary h3{margin:0}.place-list summary span{font:500 15px var(--sans);color:var(--ink2)}
.place-list>li{padding:4px 0}
.map-pick{margin:0 0 18px;padding:12px 0;border-bottom:1px solid var(--line)}.map-pick:empty{display:none}
.map-pick h2{margin:0 0 6px;font:600 17px var(--sans)}
.map-pick ul{list-style:none;margin:0;padding:0;columns:260px;column-gap:28px}
.map-pick li a{display:flex;align-items:center;min-height:44px}
.evline{margin:0 0 6px}
@media (max-width:640px){
.tl-dec h2{top:0}.tl-dec,.place-list>li{scroll-margin-top:12px}
.tl-filters label{flex:1 1 140px}.tl-filters select{width:100%}
.map-wrap svg{height:300px;max-height:58vh}
}
@media print{.tl-filterbox,.tl-toggle,.decade,.map-tools,.map-views,.map-pick{display:none!important}.tl-dec h2{position:static}
.place-list details::details-content{content-visibility:visible;block-size:auto}}
`;

function decadesOf(events) {
  return [...new Set(events.map((e) => decadeOf(e.year)).filter((d) => d != null))].sort((a, b) => a - b);
}

const LOAD_FAILED = `<p class="muted">The records could not be loaded just now. Nothing is lost: please try again in a minute.</p>`;

export async function renderTimeline(db, params) {
  const archive = await loadArchive(db);
  const filters = parseFilters(params);
  const events = filterEvents(archive, filters);
  const decades = decadesOf(events);
  const jump = decades.length
    ? `<nav class="decade" aria-label="Jump to a decade">${decades.map((d) => `<a href="#d-${d}">${d}s</a>`).join("")}${events.some((e) => e.year == null) ? `<a href="#d-unknown">Undated</a>` : ""}</nav>`
    : "";
  const groups = new Map();
  for (const e of events) {
    const k = e.year == null ? "unknown" : decadeOf(e.year);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  let body = "";
  if (archive.failed) {
    body = LOAD_FAILED;
  } else if (!archive.events.length) {
    body = `<p class="muted">No timeline events yet.</p>`;
  } else if (!events.length) {
    body = `<p class="muted">No events match these filters.</p>`;
  } else {
    for (const [k, list] of groups) {
      const title = k === "unknown" ? "Date unknown" : `${k}s`;
      const id = k === "unknown" ? "d-unknown" : `d-${k}`;
      body += `<section class="tl-dec" id="${id}"><h2>${title}</h2>` + list.map((e) => {
        const unc = e.status !== "confirmed";
        return `<article class="tl-item${unc ? " unc" : ""}"><span class="mk" aria-hidden="true"></span><div>`
          + `<div class="when">${esc(shownDate(e.date_text))} · ${esc(KIND[e.kind] || e.kind)}</div>`
          + `<div class="what">${eventPeople(e)}${e.place_name ? ` · ${esc(e.place_name)}` : ""}</div>`
          + `<div class="meta">${statusBadge(e.status)}${sourceHtml(e)}</div></div></article>`;
      }).join("") + `</section>`;
    }
  }
  body = `<style>${PAGE_CSS}</style><h1>Timeline</h1>`
    + `<p class="lede">Life events of people who have died, oldest first. Unconfirmed events stay hidden until you ask to see them.</p>`
    + filterForm(archive, filters, "/family/timeline/")
    + showing(archive, filters, events, "/family/timeline/")
    + toggleLink("/family/timeline/", filters)
    + jump + body;
  return shell({ title: "Timeline", body, sub: `<a class="crumb" href="/family/">← The family tree</a>` });
}

function project(lon, lat, view, w, h) {
  const v = VIEWS[view] || VIEWS.na, s = h / v.span;
  return [w / 2 + (lon - v.lon) * s * v.squeeze, h / 2 - (lat - v.lat) * s];
}
const inFrame = ([x, y]) => x >= -20 && x <= W + 20 && y >= -20 && y <= H + 20;

function ringPath(ring, view, w, h) {
  if (!ring.length) return "";
  return ring.map((p, i) => {
    const [x, y] = project(p[0], p[1], view, w, h);
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("") + "Z";
}

function landSvg(view, w, h) {
  let d = "";
  for (const c of COUNTRIES) for (const r of c.r) d += ringPath(r, view, w, h);
  let a = "";
  if (view !== "world") {
    for (const c of ADMIN1) for (const r of c.r) a += ringPath(r, view, w, h);
  }
  return `<path class="land" d="${d}"/>` + (a ? `<path class="admin" d="${a}"/>` : "");
}

function lineColor(archive, personId) {
  const { lines } = lineIndex(archive.persons, archive.rels, archive.stored);
  const i = lines.findIndex((l) => l.members.has(personId));
  return i >= 0 ? LINE_COLOR[i % LINE_COLOR.length] : "var(--ink2)";
}

function pinnable(e) {
  if (!e.place_id || e.lat == null || e.lon == null || e.approved !== 1) return false;
  if (e.kind === "origin") return false;
  return e.level === "town" || e.level === "county";
}

function linePoint(e) {
  if (e.year == null || e.kind === "burial" || e.kind === "origin") return false;
  if (!e.place_id || e.lat == null || e.lon == null) return false;
  return e.level === "town" || e.level === "county";
}

function originPoint(e) {
  if (e.kind !== "origin" || e.year == null) return false;
  return Boolean(e.place_id && e.lat != null && e.lon != null);
}

export function migrationLegs(archive, events, filters = {}) {
  if (!filters.person || filters.ancestors) return [];
  const byPerson = new Map();
  const origins = new Map();
  for (const e of events) {
    if (originPoint(e)) {
      if (!origins.has(e.person_id)) origins.set(e.person_id, e);
      continue;
    }
    if (!linePoint(e)) continue;
    if (!byPerson.has(e.person_id)) byPerson.set(e.person_id, []);
    byPerson.get(e.person_id).push(e);
  }
  const legs = [];
  for (const [pid, list] of byPerson) {
    const placed = chronological(list);
    for (let i = 1; i < placed.length; i++) {
      const a = placed[i - 1], b = placed[i];
      if (a.place_id === b.place_id) continue;
      legs.push({
        person_id: pid, from: a, to: b,
        unconfirmed: a.status !== "confirmed" || b.status !== "confirmed",
        originLine: false,
        color: lineColor(archive, pid),
      });
    }
  }
  for (const [pid, origin] of origins) {
    const next = chronological(byPerson.get(pid) || [])[0];
    if (!next || next.place_id === origin.place_id) continue;
    legs.push({
      person_id: pid, from: origin, to: next,
      unconfirmed: true,
      originLine: true,
      color: lineColor(archive, pid),
    });
  }
  return legs;
}

function clusterPins(pins, px = 24) {
  const used = new Array(pins.length).fill(false);
  const clusters = [];
  for (let i = 0; i < pins.length; i++) {
    if (used[i]) continue;
    const group = [pins[i]];
    used[i] = true;
    for (let j = i + 1; j < pins.length; j++) {
      if (used[j]) continue;
      const dx = pins[i].x - pins[j].x, dy = pins[i].y - pins[j].y;
      if (dx * dx + dy * dy <= px * px) {
        group.push(pins[j]);
        used[j] = true;
      }
    }
    clusters.push(group);
  }
  return clusters;
}

function curve(x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.min(40, Math.hypot(x2 - x1, y2 - y1) / 4);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

const MAP_JS = String.raw`(()=>{
document.documentElement.classList.add("js");
const reveal=(id)=>{
  const el=id&&document.getElementById(id); if(!el||!id.startsWith("place-"))return;
  const d=el.querySelector("details"); if(d)d.open=true;
  el.scrollIntoView({block:"start"});
};
const fromHash=()=>reveal(decodeURIComponent(location.hash.slice(1)));
addEventListener("hashchange",fromHash); if(location.hash)fromHash();
const svg=document.getElementById("fam-map");if(!svg)return;
const cam=document.getElementById("fam-cam"),host=document.getElementById("fam-pins"),pick=document.getElementById("map-pick");
const pins=JSON.parse(document.getElementById("fam-pin-data").textContent||"[]");
const W=900,H=480,MAX=60,coarse=matchMedia("(pointer:coarse)").matches;
// The camera is kept in the drawing's own units, so it moves exactly with the pointer at any screen size.
let k=1,x=0,y=0,groups=[],frame=0;
const unit=()=>{const r=svg.getBoundingClientRect();return Math.max(W/(r.width||W),H/(r.height||H));};
const at=(cx,cy)=>{const r=svg.getBoundingClientRect(),u=unit();return [(cx-r.left-r.width/2)*u+W/2,(cy-r.top-r.height/2)*u+H/2];};
const safe=(s)=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const plural=(n,w)=>n+" "+w+(n===1?"":"s");
const draw=()=>{
  frame=0;
  const u=unit(),near=(coarse?38:30)*u,used=pins.map(()=>false);
  cam.setAttribute("transform","translate("+x+" "+y+") scale("+k+")");
  svg.style.setProperty("--z",u/k);
  svg.classList.toggle("moved",k>1);
  const pos=pins.map(p=>[x+k*p.x,y+k*p.y]);
  groups=[];
  pins.forEach((p,i)=>{
    if(used[i])return; const g=[i]; used[i]=true;
    for(let j=i+1;j<pins.length;j++)if(!used[j]&&Math.hypot(pos[i][0]-pos[j][0],pos[i][1]-pos[j][1])<=near){g.push(j);used[j]=true;}
    groups.push(g);
  });
  host.innerHTML=groups.map((g,i)=>{
    const cx=(g.reduce((s,j)=>s+pos[j][0],0)/g.length).toFixed(1),cy=g.reduce((s,j)=>s+pos[j][1],0)/g.length;
    const n=g.reduce((s,j)=>s+pins[j].n,0),unc=g.every(j=>pins[j].unc),one=pins[g[0]];
    const label=g.length===1?one.name+": "+plural(n,"event"):plural(g.length,"place")+", "+plural(n,"event")+". Zoom in";
    const c='<circle cx="'+cx+'" cy="'+cy.toFixed(1)+'" r="';
    return '<a class="pin'+(g.length>1?" cluster":"")+(unc?" unc":"")+'" href="#place-'+safe(one.id)+'" data-pin="'+i+'" tabindex="0" aria-label="'+safe(label)+'">'
      +c+(22*u).toFixed(1)+'" class="hit"/>'+c+((g.length>1?16:Math.min(15,10+n))*u).toFixed(1)+'"/>'
      +'<text x="'+cx+'" y="'+(cy+4.3*u).toFixed(1)+'" style="font-size:'+(12*u).toFixed(1)+'px">'+n+'</text><title>'+safe(label)+'</title></a>';
  }).join("");
};
const paint=()=>{if(!frame)frame=requestAnimationFrame(draw);};
const hold=()=>{x=Math.min(0,Math.max(W-W*k,x));y=Math.min(0,Math.max(H-H*k,y));};
const zoomAt=(f,cx,cy)=>{const n=Math.min(MAX,Math.max(1,k*f));x=cx-(cx-x)*n/k;y=cy-(cy-y)*n/k;k=n;hold();paint();};
const fit=(list,top)=>{
  const xs=list.map(p=>p.x),ys=list.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  k=Math.min(top,Math.max(1,Math.min(W*.6/Math.max(1,x1-x0),H*.6/Math.max(1,y1-y0))));
  x=W/2-k*(x0+x1)/2;y=H/2-k*(y0+y1)/2;hold();paint();
};
const choose=(a)=>{
  const g=(groups[+a.dataset.pin]||[]).map(i=>pins[i]); if(!g.length)return;
  if(g.length===1){pick.innerHTML="";history.replaceState(null,"","#place-"+g[0].id);reveal("place-"+g[0].id);return;}
  pick.innerHTML="<h2>"+plural(g.length,"place")+" here</h2><ul>"+g.slice().sort((p,q)=>p.name.localeCompare(q.name)).map(p=>'<li><a href="#place-'+safe(p.id)+'">'+safe(p.name)+" ("+p.n+")</a></li>").join("")+"</ul>";
  fit(g,MAX);
};
pick.addEventListener("click",e=>{const a=e.target.closest("a");if(a)reveal(a.getAttribute("href").slice(1));});
document.getElementById("mz-in").addEventListener("click",()=>zoomAt(1.6,W/2,H/2));
document.getElementById("mz-out").addEventListener("click",()=>zoomAt(1/1.6,W/2,H/2));
document.getElementById("mz-fit").addEventListener("click",()=>{k=1;x=0;y=0;pick.innerHTML="";paint();});
// A press only becomes a drag after a few pixels, so a click on a pin stays a click.
const down=new Map();let dragged=false,gap=0;
svg.addEventListener("pointerdown",e=>{if(e.button)return;if(!down.size)dragged=false;down.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY});gap=0;});
svg.addEventListener("pointermove",e=>{
  const p=down.get(e.pointerId);if(!p)return;
  const [ax,ay]=at(p.x,p.y),[bx,by]=at(e.clientX,e.clientY);
  if(!dragged){
    if(down.size<2&&Math.hypot(e.clientX-p.sx,e.clientY-p.sy)<6)return;
    dragged=true;svg.classList.add("drag");
  }
  try{svg.setPointerCapture(e.pointerId);}catch(_){}
  p.x=e.clientX;p.y=e.clientY;
  if(down.size===2){
    const [m,n]=[...down.values()],d=Math.hypot(m.x-n.x,m.y-n.y),[cx,cy]=at((m.x+n.x)/2,(m.y+n.y)/2);
    if(gap)zoomAt(d/gap,cx,cy);gap=d;
    x+=(bx-ax)/2;y+=(by-ay)/2;
  }else{x+=bx-ax;y+=by-ay;}
  hold();paint();
});
const up=e=>{down.delete(e.pointerId);gap=0;if(!down.size)svg.classList.remove("drag");};
for(const t of ["pointerup","pointercancel","lostpointercapture"])svg.addEventListener(t,up);
addEventListener("pointerup",up);
svg.addEventListener("click",e=>{
  const a=e.target.closest("[data-pin]");
  if(dragged){dragged=false;if(e.detail){e.preventDefault();return;}}
  if(a&&!e.metaKey&&!e.ctrlKey){e.preventDefault();choose(a);}
});
svg.addEventListener("dragstart",e=>e.preventDefault());
svg.addEventListener("dblclick",e=>{if(!e.target.closest("[data-pin]"))zoomAt(2,...at(e.clientX,e.clientY));});
// Plain scrolling still moves the page; a trackpad pinch, or Ctrl or Command with the wheel, zooms.
svg.addEventListener("wheel",e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoomAt(Math.exp(-e.deltaY*.01),...at(e.clientX,e.clientY));},{passive:false});
svg.addEventListener("keydown",e=>{const a=e.target.closest("[data-pin]");if(a&&(e.key==="Enter"||e.key===" ")){e.preventDefault();choose(a);}});
addEventListener("resize",paint);
if(svg.dataset.fit&&pins.length)fit(pins,8);
draw();
})();`;

export async function renderMap(db, params) {
  const archive = await loadArchive(db);
  const filters = parseFilters(params);
  const events = filterEvents(archive, filters);
  const placed = events.filter(pinnable);
  // one person's map opens where their places are; everyone's opens on North America
  const sees = (v) => placed.every((e) => inFrame(project(e.lon, e.lat, v, W, H)));
  const view = filters.view || (filters.person && !sees("na") ? (sees("eu") ? "eu" : "world") : "na");
  const byPlace = new Map();
  for (const e of placed) {
    if (!byPlace.has(e.place_id)) byPlace.set(e.place_id, { place_id: e.place_id, name: e.place_name, lat: e.lat, lon: e.lon, level: e.level, events: [] });
    byPlace.get(e.place_id).events.push(e);
  }
  const broad = events.filter((e) => e.place_name && !pinnable(e));
  const pins = [...byPlace.values()].map((p) => {
    const [x, y] = project(p.lon, p.lat, view, W, H);
    return { ...p, x, y };
  }).filter((p) => inFrame([p.x, p.y]));

  const legs = migrationLegs(archive, events, filters).filter((leg) => filters.unconfirmed || !leg.unconfirmed);
  let legsSvg = "";
  for (const leg of legs) {
    const [x1, y1] = project(leg.from.lon, leg.from.lat, view, W, H);
    const [x2, y2] = project(leg.to.lon, leg.to.lat, view, W, H);
    const midX = ((x1 + x2) / 2).toFixed(1), midY = ((y1 + y2) / 2 - 8).toFixed(1);
    legsSvg += `<g><path class="leg${leg.unconfirmed ? " unc" : ""}" d="${curve(x1, y1, x2, y2)}" stroke="${leg.color}" marker-end="url(#arr)"/>`
      + (leg.unconfirmed ? `<title>Unconfirmed</title><text class="unc-leg" x="${midX}" y="${midY}">Unconfirmed</text>` : "") + `</g>`;
  }

  const clusters = clusterPins(pins);
  let pinsSvg = "";
  clusters.forEach((group, i) => {
    const x = group.reduce((s, p) => s + p.x, 0) / group.length;
    const y = group.reduce((s, p) => s + p.y, 0) / group.length;
    const n = group.reduce((s, p) => s + p.events.length, 0);
    const unc = group.every((p) => p.events.some((e) => e.status !== "confirmed"));
    if (group.length === 1) {
      const p = group[0];
      const label = `${p.name}: ${p.events.length} event${p.events.length === 1 ? "" : "s"}`;
      pinsSvg += `<a class="pin${unc ? " unc" : ""}" href="#place-${esc(p.place_id)}" data-pin tabindex="0" aria-label="${esc(label)}">`
        + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.min(16, 8 + p.events.length)}"/>`
        + `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${p.events.length}</text>`
        + `<title>${esc(label)}</title></a>`;
    } else {
      const label = `${group.length} places, ${n} events`;
      pinsSvg += `<a class="cluster pin" href="#place-${esc(group[0].place_id)}" data-pin tabindex="0" aria-label="${esc(label)}">`
        + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16"/>`
        + `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${n}</text>`
        + `<title>${esc(label)}</title></a>`;
    }
  });

  const views = `<nav class="map-views" aria-label="Map view">${Object.entries(VIEWS).map(([k, v]) => {
    const href = "/family/map/" + filterQuery({ ...filters, view: k });
    return `<a href="${esc(href)}"${view === k ? ' aria-current="true"' : ""}>${esc(v.label)}</a>`;
  }).join("")}</nav>`;

  const yearsLink = `/family/timeline/${filterQuery({ ...filters, view: null })}`;
  const outside = byPlace.size - pins.length;
  const outsideNote = outside > 0
    ? `<p class="note">${outside} more place${outside === 1 ? " is" : "s are"} outside this view. <a href="${esc("/family/map/" + filterQuery({ ...filters, view: "world" }))}">See the world view</a></p>` : "";

  const listPlaces = [...byPlace.values()].sort((a, b) => a.name.localeCompare(b.name));
  const broadGroups = new Map();
  for (const e of broad) {
    const key = e.place_id || e.place_name;
    if (!broadGroups.has(key)) broadGroups.set(key, { name: e.place_name, events: [] });
    broadGroups.get(key).events.push(e);
  }
  const openAll = listPlaces.length + broadGroups.size <= 12;
  const placeItem = (p, id) => `<li${id ? ` id="place-${esc(id)}"` : ""}><details${openAll ? " open" : ""}><summary><h3>${esc(p.name)}</h3><span>${p.events.length} event${p.events.length === 1 ? "" : "s"}</span></summary>`
    + p.events.map((e) => `<p class="evline">${esc(shownDate(e.date_text))} · ${esc(KIND[e.kind] || e.kind)} · ${eventPeople(e)} ${statusBadge(e.status)}</p>`).join("")
    + `</details></li>`;
  let list = "";
  if (archive.failed) {
    list = LOAD_FAILED;
  } else if (!archive.places.length) {
    list = `<p class="muted">No places yet.</p>`;
  } else if (!listPlaces.length && !broadGroups.size) {
    list = `<p class="muted">No places match these filters.</p>`;
  } else {
    list = `<ol class="place-list">${listPlaces.map((p) => placeItem(p, p.place_id)).join("")}</ol>`;
    if (broadGroups.size) {
      list += `<h3 class="label">Not pinned</h3><p class="note">The records name only a state or country here, or the place is not confirmed.</p>`
        + `<ol class="place-list">${[...broadGroups.values()].sort((a, b) => a.name.localeCompare(b.name)).map((p) => placeItem(p)).join("")}</ol>`;
    }
  }

  const pinData = JSON.stringify(pins.map((p) => ({
    id: p.place_id, name: p.name, x: p.x, y: p.y, n: p.events.length,
    unc: p.events.every((e) => e.status !== "confirmed"),
  }))).replace(/</g, "\\u003c");
  const mapBlock = !archive.places.length
    ? (archive.failed ? "" : `<p class="muted">No places yet.</p>`)
    : `<div class="map-wrap"><svg id="fam-map" viewBox="0 0 ${W} ${H}"${filters.person ? ' data-fit="1"' : ""} role="group" aria-labelledby="map-title map-desc">`
      + `<title id="map-title">Family places</title><desc id="map-desc">One pin for each town or county, numbered by how many events happened there. The list below names every place.</desc>`
      + `<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>`
      + `<g id="fam-cam">${landSvg(view, W, H)}${legsSvg}</g><g id="fam-pins">${pinsSvg}</g></svg>`
      + `<div class="map-tools"><button type="button" id="mz-in" aria-label="Zoom in">+</button>`
      + `<button type="button" id="mz-out" aria-label="Zoom out">−</button>`
      + `<button type="button" id="mz-fit" aria-label="Show the whole view">⤢</button></div></div><div class="map-pick" id="map-pick" role="status"></div>`;

  const body = `<style>${PAGE_CSS}</style><h1>Map</h1>`
    + `<p class="lede">Where the family lived, married and were buried. The number on a pin is how many events happened there. Choose one to see who.</p>`
    + filterForm(archive, filters, "/family/map/")
    + showing(archive, filters, events, "/family/map/")
    + toggleLink("/family/map/", filters)
    + views
    + mapBlock
    + outsideNote
    + `<p><a href="${esc(yearsLink)}">See these events on the timeline</a></p>`
    + `<section class="card" aria-labelledby="places-h"><div class="card-h"><h2 id="places-h">Places A–Z</h2></div><div class="card-b">${list}</div></section>`
    + `<p class="note">Map outlines: Natural Earth, public domain.</p>`;
  const script = archive.places.length
    ? `<script type="application/json" id="fam-pin-data">${pinData}</script><script>${MAP_JS}</script>`
    : "";
  return shell({ title: "Map", body, sub: `<a class="crumb" href="/family/">← The family tree</a>`, script });
}
