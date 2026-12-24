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

const VIEWS = {
  world: { label: "World", lon0: -170, lon1: 190, lat0: -58, lat1: 80 },
  na: { label: "North America", lon0: -140, lon1: -50, lat0: 14, lat1: 72 },
  eu: { label: "Europe", lon0: -12, lon1: 42, lat0: 34, lat1: 72 },
};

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
    view: VIEWS[g("view")] ? g("view") : "na",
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
  if (all.view && all.view !== "na") q.set("view", all.view);
  const s = q.toString();
  return s ? `?${s}` : "";
}

function decadeOf(year) {
  return year == null ? null : Math.floor(year / 10) * 10;
}

async function safeAll(db, sql) {
  try {
    return (await db.prepare(sql).all()).results || [];
  } catch (e) {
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
  const [persons, rels, events, places, stored] = await Promise.all([
    safeAll(db, "SELECT * FROM persons"),
    safeAll(db, "SELECT person_a, person_b, type, status FROM relationships"),
    safeAll(db, `SELECT e.*, COALESCE(p.display_name, e.place_label) AS place_name, p.level, p.lat, p.lon, p.approved
                 FROM life_events e LEFT JOIN places p ON p.place_id = e.place_id`),
    safeAll(db, "SELECT * FROM places WHERE approved = 1"),
    rootSetting(db),
  ]);
  return { persons, rels, events, places, stored };
}

function lineIndex(persons, rels, stored) {
  const g = familyGraph(persons, rels);
  const root = chooseRoot(g, stored);
  const lines = familyLines(g, root);
  return { g, root, lines };
}

export function filterEvents(archive, filters) {
  const { persons, rels, events, stored } = archive;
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
    if (e.spouse_id) {
      const sp = byId.get(e.spouse_id);
      if (sp && sp.is_living) continue;
    }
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
      place_name: e.place_name || null,
      source: scrubShown(e.source),
    });
  }
  out.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999)
    || (STAGE[a.kind] ?? 2) - (STAGE[b.kind] ?? 2)
    || (a.month ?? 0) - (b.month ?? 0)
    || (a.day ?? 0) - (b.day ?? 0) || a.person_id.localeCompare(b.person_id) || a.kind.localeCompare(b.kind));
  return out;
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

function filterForm(archive, filters, action) {
  const { persons, rels, stored } = archive;
  const { lines } = lineIndex(persons, rels, stored);
  const deceased = persons.filter((p) => !p.is_living).sort((a, b) => displayName(a).localeCompare(displayName(b)));
  const kinds = Object.keys(KIND);
  const hid = (k, v) => (v ? `<input type="hidden" name="${k}" value="${esc(v)}">` : "");
  return `<details class="tl-filterbox"><summary>Filters</summary><form class="tl-filters" method="get" action="${esc(action)}">
<label>Family line <select name="line"><option value="">Whole family</option>${lines.map((l) =>
    `<option value="${esc(l.key)}"${filters.line === l.key ? " selected" : ""}>${esc(l.surname)}</option>`).join("")}</select></label>
<label>Person <select name="person"><option value="">Anyone</option>${deceased.map((p) =>
    `<option value="${esc(p.id)}"${filters.person === p.id ? " selected" : ""}>${esc(displayName(p))}</option>`).join("")}</select></label>
<label class="chk"><input type="checkbox" name="ancestors" value="1"${filters.ancestors ? " checked" : ""}> And their ancestors</label>
<label>Event <select name="type"><option value="">Every kind</option>${kinds.map((k) =>
    `<option value="${k}"${filters.type === k ? " selected" : ""}>${KIND[k]}</option>`).join("")}</select></label>
<label>From year <input name="from" inputmode="numeric" value="${filters.from ?? ""}" maxlength="4"></label>
<label>To year <input name="to" inputmode="numeric" value="${filters.to ?? ""}" maxlength="4"></label>
${filters.unconfirmed ? hid("unconfirmed", "1") : ""}
${action.endsWith("/map/") && filters.view !== "na" ? hid("view", filters.view) : ""}
<button type="submit">Apply filters</button>
</form></details>`;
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
.tl-filterbox>summary{display:none}
.tl-filters{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:end;margin:0 0 18px;padding:14px 0;border-top:1px solid var(--ink);border-bottom:1px solid var(--line)}
.tl-filters label{display:flex;flex-direction:column;gap:4px;font:600 15px var(--sans);color:var(--ink2)}
.tl-filters .chk{flex-direction:row;align-items:center;min-height:44px;gap:8px}
.tl-filters select,.tl-filters input[type=text],.tl-filters input:not([type=checkbox]){min-height:44px;font-size:16px;padding:0 10px;border:1px solid var(--line2);background:transparent;color:var(--ink)}
.tl-filters button,.tl-toggle,.map-views a,.map-tools button,.decade a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);text-decoration:none;font:600 15px var(--sans);cursor:pointer}
.tl-toggle{margin:0 0 18px}
.decade{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 22px}
.decade a{min-width:44px;padding:0 10px}
.tl-dec{margin:0 0 28px}
.tl-dec h2{margin:0 0 8px;font:600 17px var(--sans);position:sticky;top:0;background:var(--bg);padding:8px 0}
.tl-item{display:grid;grid-template-columns:18px minmax(0,1fr);gap:12px;padding:14px 0;border-bottom:1px solid var(--line)}
.tl-item .mk{width:12px;height:12px;border-radius:50%;border:2px solid var(--ink);background:var(--ink);margin-top:8px}
.tl-item.unc{border-bottom-style:dashed}
.tl-item.unc .mk{background:transparent}
.tl-item .when{font:600 15px var(--sans);color:var(--ink2)}
.tl-item .what{font:500 20px/1.3 var(--serif);margin:2px 0}
.tl-item .src summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font:600 15px var(--sans)}
.map-wrap{position:relative;border:1px solid var(--line);background:var(--soft);margin:0 0 18px}
.map-wrap svg{display:block;width:100%;height:auto;max-height:72vh}
.map-views,.map-tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.map-tools{display:none;position:absolute;right:10px;bottom:10px;flex-direction:column}
.js .map-tools{display:flex}
.map-tools button{width:44px;padding:0}
.land{fill:var(--line);stroke:var(--ink3);stroke-width:.4}
.admin{fill:none;stroke:var(--line2);stroke-width:.3}
.pin{cursor:pointer}
.pin circle{fill:var(--ink);stroke:var(--bg);stroke-width:1.5}
.pin.unc circle{fill:var(--bg);stroke:var(--ink);stroke-dasharray:3 2}
.pin text{fill:var(--bg);font:600 12px var(--sans);text-anchor:middle}
.pin.unc text{fill:var(--ink)}
.leg{fill:none;stroke-width:1.6}
.leg.unc{stroke-dasharray:5 4}
.unc-leg{fill:var(--ink);font:600 12px var(--sans)}
.cluster circle{fill:var(--ink)}
.cluster text{fill:var(--bg);font:600 12px var(--sans);text-anchor:middle}
.place-list{list-style:none;margin:0;padding:0}
.place-list>li{border-bottom:1px solid var(--line);padding:12px 0}
.place-list h3{margin:0 0 6px;font:500 20px var(--serif)}
.evline{margin:0 0 6px}
.decade-read{font:600 15px var(--sans);margin:0 0 8px}
@media (max-width:640px){
.tl-filterbox>summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font:600 15px var(--sans)}
.tl-filterbox:not([open]) .tl-filters{display:none}
.tl-filters label{flex:1 1 140px}.map-wrap svg{max-height:58vh}
}
@media (min-width:641px){
.tl-filterbox>.tl-filters,.tl-filterbox>form.tl-filters{display:flex!important}
}
`;

function decadesOf(events) {
  return [...new Set(events.map((e) => decadeOf(e.year)).filter((d) => d != null))].sort((a, b) => a - b);
}

export async function renderTimeline(db, params) {
  const archive = await loadArchive(db);
  const filters = parseFilters(params);
  const events = filterEvents(archive, filters);
  const decades = decadesOf(events);
  const jump = decades.length
    ? `<nav class="decade" aria-label="Jump to a decade">${decades.map((d) => `<a href="#d-${d}">${d}s</a>`).join("")}</nav>`
    : "";
  const groups = new Map();
  for (const e of events) {
    const k = e.year == null ? "unknown" : decadeOf(e.year);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  let body = "";
  if (!archive.events.length) {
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
          + `<div class="what">${personLink(e.person)}${e.place_name ? ` · ${esc(e.place_name)}` : ""}</div>`
          + `${statusBadge(e.status)}`
          + (e.source ? `<details class="src"><summary>Source</summary><p>${esc(e.source)}</p></details>` : "")
          + `</div></article>`;
      }).join("") + `</section>`;
    }
  }
  body = `<style>${PAGE_CSS}</style><h1>Timeline</h1>`
    + `<p class="lede">Life events of people who have died, oldest first. Unconfirmed events stay hidden until you ask to see them.</p>`
    + filterForm(archive, filters, "/family/timeline/")
    + toggleLink("/family/timeline/", filters)
    + jump + body;
  return shell({ title: "Timeline", body, sub: `<a class="crumb" href="/family/">← The family tree</a>` });
}

function project(lon, lat, view, w, h) {
  const v = VIEWS[view] || VIEWS.na;
  const x = ((lon - v.lon0) / (v.lon1 - v.lon0)) * w;
  const y = ((v.lat1 - lat) / (v.lat1 - v.lat0)) * h;
  return [x, y];
}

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
  const order = (a, b) => (a.year ?? 9999) - (b.year ?? 9999)
    || (STAGE[a.kind] ?? 2) - (STAGE[b.kind] ?? 2)
    || (a.month ?? 0) - (b.month ?? 0);
  for (const [pid, list] of byPerson) {
    const placed = list.slice().sort(order);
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
    const next = (byPerson.get(pid) || []).slice().sort(order)[0];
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
const svg=document.getElementById("fam-map");if(!svg)return;
const cam=document.getElementById("fam-cam");
let k=1,x=0,y=0;
const pinHost=document.getElementById("fam-pins");
const pinData=JSON.parse((document.getElementById("fam-pin-data")||{}).textContent||"[]");
const drawPins=()=>{
  if(!pinHost)return;
  const px=24/k, used=pinData.map(()=>false), groups=[];
  for(let i=0;i<pinData.length;i++){
    if(used[i])continue;
    const g=[pinData[i]]; used[i]=true;
    for(let j=i+1;j<pinData.length;j++){
      if(used[j])continue;
      const dx=pinData[i].x-pinData[j].x, dy=pinData[i].y-pinData[j].y;
      if(dx*dx+dy*dy<=px*px){g.push(pinData[j]); used[j]=true;}
    }
    groups.push(g);
  }
  const safe=(s)=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  pinHost.innerHTML=groups.map(g=>{
    const x=g.reduce((s,p)=>s+p.x,0)/g.length, y=g.reduce((s,p)=>s+p.y,0)/g.length;
    const n=g.reduce((s,p)=>s+p.n,0), unc=g.some(p=>p.unc);
    if(g.length===1){
      const p=g[0], label=safe(p.name)+": "+p.n+" event"+(p.n===1?"":"s");
      return '<a class="pin'+(unc?" unc":"")+'" href="#place-'+safe(p.id)+'" data-pin tabindex="0" aria-label="'+label+'"><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+Math.min(16,8+p.n)+'"/><text x="'+x.toFixed(1)+'" y="'+(y+4).toFixed(1)+'">'+p.n+'</text><title>'+label+'</title></a>';
    }
    const label=g.length+" places, "+n+" events";
    return '<a class="cluster pin" href="#place-'+g[0].id+'" data-pin tabindex="0" aria-label="'+label+'"><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="16"/><text x="'+x.toFixed(1)+'" y="'+(y+4).toFixed(1)+'">'+g.length+'</text><title>'+label+'</title></a>';
  }).join("");
};
const apply=()=>{cam.setAttribute("transform","translate("+x+" "+y+") scale("+k+")"); drawPins();};
const zoom=(f)=>{k=Math.min(8,Math.max(1,k*f));apply();};
const decadeForm=document.querySelector(".decade-form");
if(decadeForm){
  const show=()=>{
    const from=decadeForm.querySelector("[name=from]"), to=decadeForm.querySelector("[name=to]");
    from.setAttribute("aria-valuetext", from.value);
    to.setAttribute("aria-valuetext", to.value);
    const read=document.getElementById("decade-read");
    if(read) read.textContent="Years "+from.value+" to "+to.value;
  };
  decadeForm.addEventListener("input", show);
  show();
}
document.getElementById("mz-in")?.addEventListener("click",()=>zoom(1.4));
document.getElementById("mz-out")?.addEventListener("click",()=>zoom(1/1.4));
document.getElementById("mz-fit")?.addEventListener("click",()=>{k=1;x=0;y=0;apply();});
drawPins();
let drag=null;
svg.addEventListener("pointerdown",e=>{drag={x:e.clientX-x,y:e.clientY-y};svg.setPointerCapture(e.pointerId);});
svg.addEventListener("pointermove",e=>{if(!drag)return;x=e.clientX-drag.x;y=e.clientY-drag.y;apply();});
svg.addEventListener("pointerup",()=>{drag=null;});
svg.addEventListener("keydown",e=>{
  const t=e.target.closest("[data-pin]");
  if(t&&(e.key==="Enter"||e.key===" ")){e.preventDefault();location.hash=t.getAttribute("href").slice(1);}
});
})();`;

export async function renderMap(db, params) {
  const archive = await loadArchive(db);
  const filters = parseFilters(params);
  const events = filterEvents(archive, filters);
  const W = 900, H = 480;
  const view = filters.view;
  const placed = events.filter(pinnable);
  const byPlace = new Map();
  for (const e of placed) {
    if (!byPlace.has(e.place_id)) byPlace.set(e.place_id, { place_id: e.place_id, name: e.place_name, lat: e.lat, lon: e.lon, level: e.level, events: [] });
    byPlace.get(e.place_id).events.push(e);
  }
  const broad = events.filter((e) => e.place_name && (!e.place_id || e.level === "state" || e.level === "country" || e.kind === "origin"));
  const pins = [...byPlace.values()].map((p) => {
    const [x, y] = project(p.lon, p.lat, view, W, H);
    return { ...p, x, y };
  }).filter((p) => p.x >= -20 && p.x <= W + 20 && p.y >= -20 && p.y <= H + 20);

  const legs = migrationLegs(archive, events, filters).filter((leg) => filters.unconfirmed || !leg.unconfirmed);
  let legsSvg = "";
  for (const leg of legs) {
    const [x1, y1] = project(leg.from.lon, leg.from.lat, view, W, H);
    const [x2, y2] = project(leg.to.lon, leg.to.lat, view, W, H);
    const midX = ((x1 + x2) / 2).toFixed(1), midY = ((y1 + y2) / 2 - 8).toFixed(1);
    legsSvg += `<path class="leg${leg.unconfirmed ? " unc" : ""}" d="${curve(x1, y1, x2, y2)}" stroke="${leg.color}" marker-end="url(#arr)"/>`
      + (leg.unconfirmed ? `<title>Unconfirmed</title><text class="unc-leg" x="${midX}" y="${midY}">Unconfirmed</text>` : "");
  }

  const clusters = clusterPins(pins);
  let pinsSvg = "";
  clusters.forEach((group, i) => {
    const x = group.reduce((s, p) => s + p.x, 0) / group.length;
    const y = group.reduce((s, p) => s + p.y, 0) / group.length;
    const n = group.reduce((s, p) => s + p.events.length, 0);
    const unc = group.some((p) => p.events.some((e) => e.status !== "confirmed"));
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
        + `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${group.length}</text>`
        + `<title>${esc(label)}</title></a>`;
    }
  });

  const views = `<nav class="map-views" aria-label="Map view">${Object.entries(VIEWS).map(([k, v]) => {
    const href = "/family/map/" + filterQuery({ ...filters, view: k });
    return `<a href="${esc(href)}"${view === k ? ' aria-current="true"' : ""}>${esc(v.label)}</a>`;
  }).join("")}</nav>`;

  const yearsLink = `/family/timeline/${filterQuery({ ...filters, view: null })}`;
  const decades = decadesOf(events);
  const slider = decades.length
    ? `<form class="tl-filters decade-form" method="get" action="/family/map/"><p class="decade-read" id="decade-read">Years ${filters.from ?? decades[0]} to ${filters.to ?? (decades[decades.length - 1] + 9)}</p>`
      + `<label>From decade <input type="range" name="from" min="${decades[0]}" max="${decades[decades.length - 1]}" step="10" value="${filters.from ?? decades[0]}" aria-valuetext="${filters.from ?? decades[0]}"></label>`
      + `<label>To decade <input type="range" name="to" min="${decades[0]}" max="${decades[decades.length - 1] + 9}" step="10" value="${filters.to ?? (decades[decades.length - 1] + 9)}" aria-valuetext="${filters.to ?? (decades[decades.length - 1] + 9)}"></label>`
      + (filters.line ? `<input type="hidden" name="line" value="${esc(filters.line)}">` : "")
      + (filters.person ? `<input type="hidden" name="person" value="${esc(filters.person)}">` : "")
      + (filters.ancestors ? `<input type="hidden" name="ancestors" value="1">` : "")
      + (filters.type ? `<input type="hidden" name="type" value="${esc(filters.type)}">` : "")
      + (filters.unconfirmed ? `<input type="hidden" name="unconfirmed" value="1">` : "")
      + `<button type="submit">Show these years</button></form>`
    : "";

  const listPlaces = [...byPlace.values()].sort((a, b) => a.name.localeCompare(b.name));
  const broadGroups = new Map();
  for (const e of broad) {
    const key = e.place_id || e.place_name;
    if (!broadGroups.has(key)) broadGroups.set(key, { name: e.place_name, events: [] });
    broadGroups.get(key).events.push(e);
  }
  let list = "";
  if (!archive.places.length) {
    list = `<p class="muted">No places yet.</p>`;
  } else if (!listPlaces.length && !broadGroups.size) {
    list = `<p class="muted">No places match these filters.</p>`;
  } else {
    list = `<ol class="place-list">${listPlaces.map((p) => `<li id="place-${esc(p.place_id)}"><h3>${esc(p.name)}</h3>`
      + p.events.map((e) => `<p class="evline">${esc(shownDate(e.date_text))} · ${esc(KIND[e.kind] || e.kind)} · ${personLink(e.person)} ${statusBadge(e.status)}</p>`).join("")
      + `</li>`).join("")}</ol>`;
    if (broadGroups.size) {
      list += `<h3 class="label">Known only by state or country</h3><p class="note">These events stay on the timeline. They are not drawn as pins.</p>`
        + `<ol class="place-list">${[...broadGroups.values()].sort((a, b) => a.name.localeCompare(b.name)).map((p) => `<li><h3>${esc(p.name)}</h3>`
          + p.events.map((e) => `<p class="evline">${esc(shownDate(e.date_text))} · ${esc(KIND[e.kind] || e.kind)} · ${personLink(e.person)} ${statusBadge(e.status)}</p>`).join("")
          + `</li>`).join("")}</ol>`;
    }
  }

  const pinData = JSON.stringify(pins.map((p) => ({
    id: p.place_id, name: p.name, x: p.x, y: p.y, n: p.events.length,
    unc: p.events.some((e) => e.status !== "confirmed"),
  }))).replace(/</g, "\\u003c");
  const mapBlock = !archive.places.length
    ? `<p class="muted">No places yet.</p>`
    : `<div class="map-wrap"><svg id="fam-map" viewBox="0 0 ${W} ${H}" role="group" aria-labelledby="map-title map-desc">`
      + `<title id="map-title">Family places</title><desc id="map-desc">Town and county pins from the approved place table. The list below names every place.</desc>`
      + `<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>`
      + `<g id="fam-cam">${landSvg(view, W, H)}${legsSvg}<g id="fam-pins">${pinsSvg}</g></g></svg>`
      + `<div class="map-tools"><button type="button" id="mz-in" aria-label="Zoom in">+</button>`
      + `<button type="button" id="mz-out" aria-label="Zoom out">−</button>`
      + `<button type="button" id="mz-fit" aria-label="Show the whole view">⤢</button></div></div>`;

  const body = `<style>${PAGE_CSS}</style><h1>Map</h1>`
    + `<p class="lede">Places at town or county level. Pins use centroids from the approved place table, never a street address.</p>`
    + filterForm(archive, filters, "/family/map/")
    + toggleLink("/family/map/", filters)
    + views
    + `<p><a href="${esc(yearsLink)}">See these years on the timeline</a></p>`
    + slider
    + mapBlock
    + `<section class="card" aria-labelledby="places-h"><div class="card-h"><h2 id="places-h">Places A–Z</h2></div><div class="card-b">${list}</div></section>`
    + `<p class="note">Map outlines: Natural Earth, public domain.</p>`;
  const script = archive.places.length
    ? `<script type="application/json" id="fam-pin-data">${pinData}</script><script>${MAP_JS}</script>`
    : "";
  return shell({ title: "Map", body, sub: `<a class="crumb" href="/family/">← The family tree</a>`, script });
}
