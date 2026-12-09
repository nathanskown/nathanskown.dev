// Pages of the private family archive, drawn on the server from the D1 database (worker/family.js decides who sees
// them). On purpose this does NOT use the public site's terminal look: it is a quiet, neutral design of its own
// (system fonts, light and dark to match the device), so nothing about it ties it to the public site. No page here
// is a static file, and no script runs on these pages.

const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
:root{color-scheme:light dark;
--bg:#f6f5f2;--card:#ffffff;--ink:#1c1b19;--ink2:#57534e;--ink3:#6f6a64;--line:#e5e2dc;--line2:#d6d2ca;
--soft:#efede8;--accent:#3f3b36;--accent-ink:#ffffff;--stage:#e9e6e0;
--ok-bg:#e6f0e3;--ok-ink:#2f5a2a;--warn-bg:#f6ecd9;--warn-ink:#7a5212;--bad:#a8322a;
--radius:14px;--shadow:0 1px 2px rgba(28,27,25,.04),0 4px 16px rgba(28,27,25,.05);
--sans:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
--serif:ui-serif,"New York",Charter,"Iowan Old Style",Georgia,serif}
@media (prefers-color-scheme:dark){:root{
--bg:#161514;--card:#1f1e1c;--ink:#efece7;--ink2:#b9b4ac;--ink3:#9c968d;--line:#2e2c29;--line2:#3a3834;
--soft:#262522;--accent:#e9e5de;--accent-ink:#161514;--stage:#121110;
--ok-bg:#24321f;--ok-ink:#b5d8a8;--warn-bg:#3a2f1a;--warn-ink:#ebc982;--bad:#f08a80;
--shadow:0 1px 2px rgba(0,0,0,.3)}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration-color:var(--line2);text-underline-offset:3px}
a:hover{text-decoration-color:currentColor}
:where(a,button,input):focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
:where(button,input){font:inherit;color:inherit}
.skip{position:absolute;left:12px;top:-60px;background:var(--accent);color:var(--accent-ink);padding:10px 14px;border-radius:8px;z-index:9}.skip:focus{top:12px}
header.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 86%,transparent);-webkit-backdrop-filter:saturate(1.4) blur(12px);backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid var(--line)}
.top-in{max-width:1080px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:16px}
.mark{font-family:var(--serif);font-size:20px;letter-spacing:-.01em;text-decoration:none;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px}
.search{flex:1 1 auto;max-width:420px;margin-left:auto;position:relative}
.search input{width:100%;min-height:44px;font-size:16px;padding:0 16px 0 40px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--ink);outline:0;-webkit-appearance:none;appearance:none}
.search input:focus{border-color:var(--ink3)}
.search input::placeholder{color:var(--ink3)}
.search svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:16px;height:16px;stroke:var(--ink3);fill:none;stroke-width:2}
.out{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:var(--ink2);text-decoration:none;white-space:nowrap}
.out:hover{color:var(--ink)}
main{max-width:1080px;margin:0 auto;padding:28px 20px 72px}
.crumb{display:inline-flex;align-items:center;min-height:44px;color:var(--ink2);text-decoration:none;margin:-8px 0 4px}
.crumb:hover{color:var(--ink)}
h1{font-family:var(--serif);font-weight:500;font-size:clamp(30px,5vw,44px);line-height:1.15;letter-spacing:-.015em;margin:0 0 6px;overflow-wrap:anywhere}
.lede{color:var(--ink2);margin:0 0 24px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 24px}
.chips a{display:inline-flex;align-items:center;min-height:36px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:var(--card);text-decoration:none;color:var(--ink2);font-size:14px}
.chips a:hover{color:var(--ink);border-color:var(--line2)}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);margin:0 0 20px;overflow:hidden}
.card-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 20px 0}
.card-h h2{margin:0;font-size:17px;font-weight:600;letter-spacing:-.005em}
.card-h .meta{color:var(--ink3);font-size:14px}
.card-b{padding:12px 20px 20px}
.muted{color:var(--ink2)}
.note{color:var(--ink3);font-size:14px}
.b{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:600;line-height:1.5;white-space:nowrap;vertical-align:middle}
.b::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.b.ok{background:var(--ok-bg);color:var(--ok-ink)}.b.warn{background:var(--warn-bg);color:var(--warn-ink)}
dl.v{display:grid;grid-template-columns:minmax(110px,max-content) minmax(0,1fr);gap:10px 24px;margin:0}
dl.v dt{color:var(--ink3)}dl.v dd{margin:0;overflow-wrap:anywhere}
dl.v dd a{display:inline-flex;align-items:center;min-height:44px}
.bio{margin:18px 0 0;padding-top:16px;border-top:1px solid var(--line);max-width:68ch;white-space:pre-line;font-family:var(--serif);font-size:17px;line-height:1.6}
ul.tree,ul.tree ul{list-style:none;margin:0;padding:0}
ul.tree ul{margin-left:11px;padding-left:20px;border-left:1px solid var(--line2)}
ul.tree li{position:relative}
ul.tree ul>li::before{content:"";position:absolute;left:-20px;top:22px;width:14px;border-top:1px solid var(--line2)}
/* names flow as text so long lines wrap cleanly; the vertical padding gives each link a 44px tap area */
.who{padding:10px 0;line-height:1.5}
.who a{text-decoration:none;font-weight:500;padding:11px 0}
.y{margin-left:6px}
.who a:hover{text-decoration:underline}
.y{color:var(--ink3);font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.sp{display:block;color:var(--ink3);padding-left:16px}
.sp .y{white-space:nowrap}
.sp a{font-weight:400;color:var(--ink2)}
.rel{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:4px 28px}
.rel h3{margin:6px 0 2px;font-size:13px;color:var(--ink3);font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.rel ul{list-style:none;margin:0;padding:0}
.rel li{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;padding:6px 0;border-bottom:1px solid var(--line)}
.rel li:last-child{border-bottom:0}
.rel li a{display:inline-flex;align-items:center;min-height:44px;font-weight:500;text-decoration:none}
.rel li a:hover{text-decoration:underline}
.rel .note{flex-basis:100%;margin-top:-8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(170px,44%),1fr));gap:16px}
.tile{display:flex;flex-direction:column;gap:8px;text-decoration:none;min-width:0}
.tile .im{aspect-ratio:1;border-radius:10px;background:var(--soft);display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid var(--line)}
.tile img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .25s ease}
.tile:hover img{transform:scale(1.03)}
.tile .doc{font-size:13px;font-weight:600;letter-spacing:.08em;color:var(--ink3)}
.tile .t{font-size:15px;font-weight:500;line-height:1.35;overflow-wrap:anywhere}
.tile .d{display:block;color:var(--ink3);font-size:13px;margin-top:2px}
.stage{background:var(--stage);display:flex;justify-content:center;padding:20px}
.full{display:block;max-width:100%;max-height:82vh;height:auto;border-radius:6px;box-shadow:0 6px 30px rgba(0,0,0,.18)}
iframe.pdf{width:100%;height:80vh;border:0;border-radius:6px;background:#fff}
.stage-f{padding:12px 20px;border-top:1px solid var(--line)}
.stage-f a{display:inline-flex;align-items:center;min-height:44px}
.hits{list-style:none;margin:0;padding:0}.hits li{border-bottom:1px solid var(--line)}.hits li:last-child{border-bottom:0}
.login-wrap{min-height:calc(100vh - 140px);display:flex;align-items:center;justify-content:center}
.login{width:100%;max-width:380px;padding:32px 28px}
.login h1{font-size:30px;margin-bottom:4px}
.login form{display:flex;flex-direction:column;gap:12px;margin-top:20px}
.login label{font-size:14px;font-weight:500;color:var(--ink2)}
.login input[type=password]{min-height:48px;font-size:16px;padding:0 14px;border:1px solid var(--line2);border-radius:10px;background:var(--bg);color:var(--ink);outline:0}
.login input[type=password]:focus{border-color:var(--ink3);background:var(--card)}
.login button{min-height:48px;border:0;border-radius:10px;background:var(--accent);color:var(--accent-ink);font-weight:600;cursor:pointer}
.login button:hover{opacity:.9}
.err{color:var(--bad);margin:0;font-size:15px}
footer{max-width:1080px;margin:0 auto;padding:0 20px 36px;color:var(--ink3);font-size:13px}
@media (max-width:640px){
.top-in{flex-wrap:wrap;padding:8px 16px;gap:4px 12px}
.search{order:3;flex-basis:100%;max-width:none;margin:0 0 6px}
.out{margin-left:auto}
main{padding:20px 16px 56px}
.card-h{padding:14px 16px 0}.card-b{padding:10px 16px 16px}
dl.v{grid-template-columns:1fr;gap:2px}dl.v dd{margin-bottom:10px}
.stage{padding:12px}
}
`;

const SEARCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

function shell({ title, body, signedIn = true, sub = "", q = "" }) {
  const top = signedIn
    ? `<header class="top"><div class="top-in"><a class="mark" href="/family/">Family Archive</a>`
      + `<form class="search" method="get" action="/family/" role="search">${SEARCH_ICON}<input id="q" name="q" type="search" value="${esc(q)}" placeholder="Search by name" aria-label="Search by name" autocomplete="off" enterkeyhint="search"></form>`
      + `<a class="out" href="/family/logout">Log out</a></div></header>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="same-origin">
<title>${esc(title)} · Private</title>
<meta name="theme-color" content="#f6f5f2" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161514" media="(prefers-color-scheme: dark)">
<style>${CSS}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${top}
<main id="main">
${sub}
${body}
</main>
${signedIn ? `<footer>Private. Shared only with family.</footer>` : ""}
</body>
</html>`;
}

/* ---------- shared bits ---------- */

export function badge(status) {
  return status === "confirmed" ? `<span class="b ok">Confirmed</span>` : `<span class="b warn">Unconfirmed</span>`;
}

// a source that is just a web address becomes a link (opened without telling that site where the visitor came from)
export function sourceHtml(src) {
  const s = String(src || "").trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return `<a href="${esc(s)}" rel="noopener noreferrer nofollow" target="_blank">${esc(s)}</a>`;
  return esc(s);
}

export function displayName(p) {
  const last = p.married_name || p.maiden_name || "";
  const nee = p.married_name && p.maiden_name && p.married_name !== p.maiden_name ? ` (née ${p.maiden_name})` : "";
  return `${p.given_name}${last ? " " + last : ""}${nee}`;
}

function years(p) {
  const b = p.birth_year ? String(p.birth_year) : "?";
  if (p.is_living) return p.birth_year ? `b. ${b}` : "";
  const d = p.death_date ? String(p.death_date).slice(0, 4) : "?";
  return `${b}–${d}`;
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : "—");
const byBirth = (a, b) => (a.birth_year || 9999) - (b.birth_year || 9999) || displayName(a).localeCompare(displayName(b));
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "branch";
const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function panel(n, title, inner, meta = "", id = "", bodyCls = "card-b") {
  return `<section class="card"${id ? ` id="${esc(id)}"` : ""} aria-labelledby="h${n}"><div class="card-h"><h2 id="h${n}">${title}</h2>${meta ? `<span class="meta">${meta}</span>` : ""}</div><div class="${bodyCls}">${inner}</div></section>`;
}

/* ---------- login ---------- */

export function renderLogin({ next = "/family/", ready = true, error = "" } = {}) {
  const inner = ready
    ? `<form method="post" action="/family/login">
<input type="hidden" name="next" value="${esc(next)}">
<label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
<button type="submit">Continue</button>
</form>
<p class="note">You'll stay signed in on this device for 90 days.</p>`
    : `<p class="muted">Not available yet.</p>`;
  return shell({ title: "Sign in", signedIn: false, body: `<div class="login-wrap"><section class="card login"><h1>Private</h1><p class="muted" style="margin:0">Enter the password to continue.</p>${inner}</section></div>` });
}

export function renderNotFound(msg = "Nothing here. It may have been moved or removed.") {
  return shell({ title: "Not found", body: `<h1>Not found</h1><p class="lede">${esc(msg)}</p><p><a href="/family/">Back to the family tree</a></p>` });
}

/* ---------- home: tree by branch + search ---------- */

// Each branch: the people with no parent in that branch are the tops; children hang under their parents, spouses sit
// on the same line. Everyone is drawn once.
export function buildTrees(persons, rels) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const kids = new Map(), parents = new Map(), spouses = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const r of rels) {
    if (!byId.has(r.person_a) || !byId.has(r.person_b)) continue;
    if (r.type === "parent") { add(kids, r.person_a, r.person_b); add(parents, r.person_b, r.person_a); }
    else if (r.type === "spouse") { add(spouses, r.person_a, r.person_b); add(spouses, r.person_b, r.person_a); }
  }
  const branches = new Map();
  for (const p of persons) add(branches, p.branch, p);
  const out = [];
  for (const [branch, people] of [...branches.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const seen = new Set();
    const inBranch = (id) => byId.get(id) && byId.get(id).branch === branch;
    const node = (p) => {
      seen.add(p.id);
      const sp = (spouses.get(p.id) || []).map((id) => byId.get(id)).sort(byBirth);
      for (const s of sp) if (inBranch(s.id) && !(parents.get(s.id) || []).some(inBranch)) seen.add(s.id);
      const children = [];
      const kidIds = new Set([p.id, ...sp.filter((s) => inBranch(s.id)).map((s) => s.id)].flatMap((id) => kids.get(id) || []));
      for (const id of kidIds) { const c = byId.get(id); if (c && c.branch === branch && !seen.has(id)) children.push(c); }
      children.sort(byBirth);
      return { person: p, spouses: sp, children: children.map((c) => (seen.has(c.id) ? null : node(c))).filter(Boolean) };
    };
    const tops = people.filter((p) => !(parents.get(p.id) || []).some(inBranch)).sort(byBirth);
    const roots = [];
    for (const p of tops) if (!seen.has(p.id)) roots.push(node(p));
    for (const p of people.sort(byBirth)) if (!seen.has(p.id)) roots.push(node(p)); // anyone left by a loop in the data
    out.push({ branch, count: people.length, roots });
  }
  return out;
}

// a person's name, years and (in the tree and search) an UNCONFIRMED badge when their record is unconfirmed
function whoLine(p, extra = "", withBadge = true) {
  const y = years(p);
  return `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>${y ? `<span class="y">${esc(y)}</span>` : ""}${withBadge && p.status !== "confirmed" ? ` ${badge(p.status)}` : ""}${extra}`;
}

function treeHtml(nodes, cls = "") {
  if (!nodes.length) return "";
  return `<ul${cls ? ` class="${cls}"` : ""}>${nodes.map((n) => {
    const sp = n.spouses.map((s) => `<span class="sp">&amp; ${whoLine(s)}</span>`).join(" ");
    return `<li><div class="who">${whoLine(n.person)}${sp ? " " + sp : ""}</div>${treeHtml(n.children)}</li>`;
  }).join("")}</ul>`;
}

export function searchPeople(persons, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return persons.filter((p) => {
    const hay = fold([p.given_name, p.maiden_name, p.married_name, p.id].join(" "));
    return words.every((w) => hay.includes(w));
  }).sort(byBirth);
}

export async function renderHome(db, q) {
  const [{ results: persons }, { results: rels }, counts] = await Promise.all([
    db.prepare("SELECT id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, status, updated_at FROM persons").all(),
    db.prepare("SELECT person_a, person_b, type FROM relationships").all(),
    db.prepare("SELECT COUNT(*) AS items, MAX(updated_at) AS last FROM items").first(),
  ]);
  const updated = persons.reduce((m, p) => (p.updated_at > m ? p.updated_at : m), (counts && counts.last) || "");
  const trees = buildTrees(persons, rels);
  let body = `<h1>Family tree</h1><p class="lede">${persons.length} ${persons.length === 1 ? "person" : "people"} · ${(counts && counts.items) || 0} photos, documents and clippings · updated ${esc(day(updated))}</p>`;
  let n = 1;
  const query = String(q || "").slice(0, 80);
  if (query.trim()) {
    const hits = searchPeople(persons, query);
    body += panel(n++, `Search: ${esc(query)}`, hits.length
      ? `<ul class="hits">${hits.map((p) => `<li><div class="who">${whoLine(p, ` <span class="note">${esc(p.branch)}</span>`)}</div></li>`).join("")}</ul>`
      : `<p class="muted">No one matches “${esc(query)}”.</p>`, `${hits.length} found`);
  }
  if (!persons.length) body += panel(n++, "Tree", `<p class="muted">No one has been added yet.</p>`);
  for (const t of trees) {
    body += panel(n++, `${esc(t.branch)} branch`, treeHtml(t.roots, "tree"), `${t.count} ${t.count === 1 ? "person" : "people"}`, "b-" + slug(t.branch));
  }
  // branch shortcuts go between the summary line and the first card
  const chips = trees.length > 1 ? `<nav class="chips" aria-label="Branches">${trees.map((t) => `<a href="#b-${esc(slug(t.branch))}">${esc(t.branch)}</a>`).join("")}</nav>` : "";
  body = body.replace("</p>", "</p>" + chips);
  return shell({ title: query ? `Search: ${query}` : "Family archive", body, q: query });
}

/* ---------- person page ---------- */

export async function renderPerson(db, id) {
  const p = await db.prepare("SELECT * FROM persons WHERE id = ?1").bind(id).first();
  if (!p) return null;
  const cols = "p.id, p.given_name, p.maiden_name, p.married_name, p.birth_year, p.death_date, p.is_living, p.status AS person_status";
  const [places, { results: rels }, { results: viaParents }, { results: items }] = await Promise.all([
    p.is_living ? null : db.prepare("SELECT birth_place, death_place, burial_place FROM deceased_places WHERE person_id = ?1").bind(id).first(),
    db.prepare(
      `SELECT x.kind, x.status, x.source, ${cols} FROM (
         SELECT 'parent' AS kind, person_a AS other, status, source FROM relationships WHERE type = 'parent' AND person_b = ?1
         UNION ALL SELECT 'child', person_b, status, source FROM relationships WHERE type = 'parent' AND person_a = ?1
         UNION ALL SELECT type, CASE WHEN person_a = ?1 THEN person_b ELSE person_a END, status, source FROM relationships
           WHERE type IN ('spouse', 'sibling') AND (person_a = ?1 OR person_b = ?1)
       ) x JOIN persons p ON p.id = x.other`
    ).bind(id).all(),
    db.prepare(
      `SELECT DISTINCT ${cols} FROM relationships r1 JOIN relationships r2 ON r2.person_a = r1.person_a AND r2.type = 'parent'
       JOIN persons p ON p.id = r2.person_b WHERE r1.type = 'parent' AND r1.person_b = ?1 AND r2.person_b <> ?1`
    ).bind(id).all(),
    db.prepare(
      `SELECT i.id, i.type, i.title, i.date, i.mime, i.r2_thumb, i.status FROM items i JOIN item_people ip ON ip.item_id = i.id
       WHERE ip.person_id = ?1 ORDER BY i.date IS NULL, i.date, i.title`
    ).bind(id).all(),
  ]);

  // vitals: a living person shows only name, birth year and relationships
  const v = [["Born", p.birth_year || "—"]];
  if (!p.is_living) {
    v.push(["Died", p.death_date || "—"]);
    if (places && places.birth_place) v.push(["Birthplace", places.birth_place]);
    if (places && places.death_place) v.push(["Place of death", places.death_place]);
    if (places && places.burial_place) v.push(["Buried", places.burial_place]);
  } else v.push(["", "Living. Other details are kept private."]);
  v.push(["Branch", p.branch]);
  if (p.maiden_name && p.married_name) v.push(["Surname at birth", p.maiden_name]);
  v.push(["Record", badge(p.status)], ["Source", sourceHtml(p.source)]);
  const vitals = `<dl class="v">${v.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${k === "Record" || k === "Source" ? val : esc(val)}</dd>`).join("")}</dl>`
    + (!p.is_living && p.bio ? `<p class="bio">${esc(p.bio)}</p>` : "");

  const groups = { parent: [], spouse: [], sibling: [], child: [] };
  for (const r of rels) (groups[r.kind] || []).push(r);
  const sib = new Set(groups.sibling.map((r) => r.id));
  for (const s of viaParents) if (!sib.has(s.id)) { sib.add(s.id); groups.sibling.push({ ...s, status: null, source: "shares a parent in this archive" }); }
  const label = { parent: "Parents", spouse: "Spouses", sibling: "Siblings", child: "Children" };
  const relHtml = Object.keys(label).filter((k) => groups[k].length).map((k) => `<div><h3>${label[k]}</h3><ul>${groups[k]
    .sort(byBirth)
    .map((r) => `<li>${whoLine(r, "", false)}${r.status ? ` ${badge(r.status)}` : ""} <span class="note">${sourceHtml(r.source)}</span></li>`).join("")}</ul></div>`).join("");

  const tiles = items.map((it) => {
    const im = it.r2_thumb
      ? `<img src="/family-media/${esc(it.r2_thumb)}" alt="" loading="lazy" decoding="async">`
      : `<span class="doc">${it.mime === "application/pdf" ? "PDF" : "IMAGE"}</span>`;
    return `<a class="tile" href="/family/i/${esc(it.id)}"><span class="im">${im}</span><span class="t">${esc(it.title)}<span class="d">${esc(it.date || "Undated")} · ${esc(it.type)}${it.status === "confirmed" ? "" : " · unconfirmed"}</span></span></a>`;
  }).join("");

  const body = `<h1>${esc(displayName(p))}</h1>`
    + panel(1, "Details", vitals, `Updated ${esc(day(p.updated_at))}`)
    + panel(2, "Family", relHtml ? `<div class="rel">${relHtml}</div>` : `<p class="muted">None recorded yet.</p>`)
    + panel(3, "Photos, documents and clippings", tiles ? `<div class="grid">${tiles}</div>` : `<p class="muted">Nothing here yet.</p>`, `${items.length} item${items.length === 1 ? "" : "s"}`);
  return shell({ title: displayName(p), body, sub: `<a class="crumb" href="/family/#b-${esc(slug(p.branch))}">← ${esc(p.branch)} branch</a>` });
}

/* ---------- item viewer ---------- */

export async function renderItem(db, id) {
  const it = await db.prepare("SELECT * FROM items WHERE id = ?1").bind(id).first();
  if (!it) return null;
  const { results: people } = await db.prepare(
    `SELECT p.id, p.given_name, p.maiden_name, p.married_name, p.birth_year, p.death_date, p.is_living, p.status
     FROM item_people ip JOIN persons p ON p.id = ip.person_id WHERE ip.item_id = ?1`
  ).bind(id).all();
  people.sort(byBirth);
  const src = `/family-media/${esc(it.r2_original)}`;
  const view = it.mime === "application/pdf"
    ? `<div class="stage"><iframe class="pdf" src="${src}" title="${esc(it.title)}"></iframe></div><div class="stage-f"><a href="${src}">Open the PDF full screen</a></div>`
    : `<div class="stage"><a href="${src}"><img class="full" src="${src}" alt="${esc(it.title)}"></a></div>`;
  const info = `<dl class="v"><dt>Type</dt><dd>${esc(it.type)}</dd><dt>Date</dt><dd>${esc(it.date || "undated")}</dd>`
    + `<dt>Record</dt><dd>${badge(it.status)}</dd><dt>Source</dt><dd>${sourceHtml(it.source)}</dd>`
    + `<dt>People</dt><dd>${people.length ? people.map((p) => `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>`).join(", ") : "—"}</dd></dl>`
    + (it.caption ? `<p class="bio">${esc(it.caption)}</p>` : "");
  const body = `<h1>${esc(it.title)}</h1><p class="lede">${esc(it.date || "Undated")} · ${esc(it.type)}</p>`
    + `<section class="card">${view}</section>` + panel(2, "About this item", info, `Updated ${esc(day(it.updated_at))}`);
  const back = people[0] ? `<a class="crumb" href="/family/p/${esc(people[0].id)}">← ${esc(displayName(people[0]))}</a>` : `<a class="crumb" href="/family/">← Family tree</a>`;
  return shell({ title: it.title, body, sub: back });
}
