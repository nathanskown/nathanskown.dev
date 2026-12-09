// Pages of the private family archive, drawn on the server from the D1 database (worker/family.js decides who sees
// them). Same terminal look as the rest of the site, in the home green. No page here is a static file.

const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
:root{--fs-xs:12px;--fs-sm:13px;--fs:14px;--fs-md:15px;--fs-lg:16px;--ls:1}@media (max-width:760px){:root{--fs-sm:13.5px;--fs:15px;--fs-md:16px;--fs-lg:17px;--ls:.55}}
:root{--g:#8dff9c;--bg:#020402;--ok:#4ade80;--warn:#ffb84d;--bad:#ff5f56;
--hi:color-mix(in srgb,var(--g) 55%,#ffffff);--dim:color-mix(in srgb,var(--g) 76%,#000000);
--line:color-mix(in srgb,var(--g) 22%,#000000);--band:color-mix(in srgb,var(--g) 15%,#000000);
--hover:color-mix(in srgb,var(--g) 11%,#000000);--glow:color-mix(in srgb,var(--g) 38%,transparent)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--g);font:var(--fs)/1.5 'IBM Plex Mono',ui-monospace,monospace;text-shadow:0 0 3px color-mix(in srgb,var(--g) 20%,transparent);-webkit-font-smoothing:antialiased;overflow-x:hidden}
body::after{content:"";pointer-events:none;position:fixed;inset:0;z-index:96;background:repeating-linear-gradient(180deg,rgba(0,0,0,0) 0,rgba(0,0,0,0) 2px,rgba(0,0,0,.09) 3px,rgba(0,0,0,0) 4px)}
a{color:var(--hi)}
a:focus-visible,button:focus-visible,input:focus-visible{outline:1px solid var(--hi);outline-offset:2px}
::selection{background:var(--g);color:#000}
:where(button,input){font-family:inherit;color:inherit}
.skip{position:absolute;left:8px;top:-60px;background:var(--g);color:#000;padding:8px 14px;z-index:99}.skip:focus{top:8px}
.tb{display:flex;align-items:center;gap:8px;min-height:30px;padding:0 10px;background:#0a0d0a;border-bottom:1px solid var(--line);white-space:nowrap;overflow:hidden}
.brand{font-weight:600;color:var(--hi);letter-spacing:.05em;text-decoration:none}
.chip{border:1px solid var(--line);background:#000;padding:1px 8px;color:var(--dim)}
.live{display:inline-flex;align-items:center;gap:6px;color:var(--hi);margin-left:auto}
.dot{width:7px;height:7px;border-radius:50%;background:var(--g);box-shadow:0 0 8px var(--g)}
.cmd{display:flex;align-items:stretch;margin:6px 10px 8px;border:1px solid var(--line);background:#000;min-height:44px}
.cmd:focus-within{border-color:var(--g)}
.prompt{display:flex;align-items:center;padding:0 12px;background:var(--g);color:#000;text-shadow:none;font-weight:600;letter-spacing:calc(.08em*var(--ls,1));white-space:nowrap}
.cmd input{flex:1 1 auto;min-width:0;background:transparent;border:0;outline:0;color:var(--hi);font-size:16px;padding:0 12px;caret-color:var(--g)}
.cmd input::placeholder{color:var(--dim);opacity:1}
.cmd button{min-width:64px;padding:0 16px;background:none;border:0;border-left:1px solid var(--line);color:var(--hi);font-weight:600;letter-spacing:calc(.12em*var(--ls,1));cursor:pointer}
.cmd button:hover{background:var(--g);color:#000;text-shadow:none}
.fbar{display:flex;align-items:stretch;flex-wrap:wrap;background:var(--g);color:#000;text-shadow:none;font-size:var(--fs-lg);font-weight:500}
.fbar a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-left:1px solid rgba(0,0,0,.35);color:#000;text-decoration:none}
.fbar a:first-child{border-left:0}
.fbar a:hover{background:#000;color:var(--g)}
.fbar .r{margin-left:auto}
.sub{display:flex;gap:6px 18px;flex-wrap:wrap;align-items:center;padding:4px 10px;border-bottom:1px solid var(--line);color:var(--hi)}
.sub a{display:inline-flex;align-items:center;min-height:44px;text-decoration:none;color:var(--g)}
.sub a:hover{color:var(--hi);text-decoration:underline}
main{max-width:1100px;margin:0 auto;padding:14px 10px 60px}
h1{font-family:VT323,monospace;font-weight:400;font-size:52px;line-height:1;margin:6px 0 8px;color:#fff;text-shadow:0 0 14px var(--glow);overflow-wrap:anywhere}
.p{border:1px solid var(--line);background:#000;margin:0 0 16px}
.ph{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:3px 12px;min-height:32px;background:var(--band);color:var(--hi);font-size:var(--fs-md)}
.ph h2{margin:0;font:inherit;font-weight:600;letter-spacing:calc(.1em*var(--ls,1));text-transform:uppercase}
.ph .n{color:#000;background:var(--g);padding:0 6px;font-weight:600;text-shadow:none}
.ph .meta{margin-left:auto;color:var(--dim);font-size:var(--fs-sm)}
.pb{padding:12px}
.dim{color:var(--dim)}
.note{color:var(--dim);font-size:var(--fs-sm)}
.b{display:inline-block;padding:0 7px;font-size:var(--fs-xs);font-weight:600;letter-spacing:calc(.08em*var(--ls,1));color:#000;text-shadow:none;vertical-align:middle}
.b.ok{background:var(--ok)}.b.warn{background:var(--warn)}
dl.v{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:4px 16px;margin:0}
dl.v dt{color:var(--dim)}dl.v dd{margin:0;color:var(--hi);overflow-wrap:anywhere}
.bio{color:var(--hi);margin:12px 0 0;max-width:72ch;white-space:pre-line}
ul.tree,ul.tree ul{list-style:none;margin:0;padding:0}
ul.tree ul{margin-left:9px;padding-left:14px;border-left:1px solid var(--line)}
ul.tree li{position:relative}
ul.tree ul>li::before{content:"";position:absolute;left:-14px;top:22px;width:10px;border-top:1px solid var(--line)}
.who{display:flex;align-items:center;flex-wrap:wrap;gap:2px 10px;min-height:44px}
.who a{color:var(--hi);text-decoration:none}.who a:hover{text-decoration:underline}
.who .y{color:var(--dim)}
.sp{color:var(--dim)}.sp a{color:var(--g)}
.rel h3{margin:10px 0 4px;font-size:var(--fs);color:var(--dim);font-weight:500;letter-spacing:calc(.12em*var(--ls,1));text-transform:uppercase}
.rel h3:first-child{margin-top:0}
.rel ul{list-style:none;margin:0;padding:0}
.rel li{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;min-height:44px;border-bottom:1px solid var(--line)}
.rel li a{color:var(--hi)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(160px,45%),1fr));gap:10px}
.tile{display:flex;flex-direction:column;border:1px solid var(--line);color:var(--hi);text-decoration:none;min-width:0}
.tile:hover{border-color:var(--g)}
.tile .im{aspect-ratio:1;background:#050a05;display:flex;align-items:center;justify-content:center;overflow:hidden}
.tile img{width:100%;height:100%;object-fit:cover;display:block}
.tile .doc{font-family:VT323,monospace;font-size:34px;color:var(--g)}
.tile .cap{padding:6px 8px;font-size:var(--fs-sm);overflow-wrap:anywhere}
.tile .cap .dim{display:block}
.full{display:block;max-width:100%;height:auto;margin:0 auto;background:#050a05}
iframe.pdf{width:100%;height:80vh;border:1px solid var(--line);background:#fff}
.hits{list-style:none;margin:0;padding:0}.hits li{border-bottom:1px solid var(--line)}
form.login{display:flex;flex-direction:column;gap:12px;max-width:420px}
form.login label{color:var(--hi)}
form.login input[type=password]{font-size:16px;min-height:44px;padding:0 12px;background:#000;border:1px solid var(--line);color:var(--hi)}
form.login input[type=password]:focus{border-color:var(--g);outline:0}
form.login button{min-height:44px;background:var(--g);color:#000;border:0;font-weight:600;letter-spacing:calc(.12em*var(--ls,1));cursor:pointer;text-shadow:none}
.err{color:var(--bad)}
footer{padding:14px 10px 30px;color:var(--dim);font-size:var(--fs-sm);max-width:1100px;margin:0 auto}
@media (max-width:760px){h1{font-size:42px}.tb .chip{display:none}.fbar a{padding:0 11px}}
/* tap targets on phones and touch screens: at least 44px (site rule) */
@media (max-width:760px),(pointer:coarse){
.tb .brand,.who a,.rel li a,dl.v dd a,.pb p a,.sub a{display:inline-flex;align-items:center;min-height:44px}
.cmd{min-height:46px}
}
`;

const CLOCK = `<script>(function(){var e=document.getElementById('clk');function t(){e.textContent=new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});}t();setInterval(t,15000);})();</script>`;

function shell({ title, body, signedIn = true, sub = "", q = "" }) {
  const cmd = signedIn
    ? `<form class="cmd" method="get" action="/family/" role="search"><label class="prompt" for="q">FAMILY&gt;</label><input id="q" name="q" type="search" value="${esc(q)}" placeholder="search a name" autocomplete="off" enterkeyhint="search"><button type="submit">GO</button></form>`
    : "";
  const fbar = signedIn
    ? `<nav class="fbar" aria-label="Archive"><a href="/family/">F1 TREE</a><a href="#q">F2 SEARCH</a><a class="r" href="/family/logout">F10 LOG OUT</a></nav>`
    : `<nav class="fbar" aria-label="Site"><a href="/">F1 HOME</a></nav>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="same-origin">
<title>${esc(title)} · Private</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#020402">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<style>${CSS}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="tb"><a class="brand" href="${signedIn ? "/family/" : "/"}">1-NSKN</a><span class="chip">PRIVATE ARCHIVE</span><span class="live"><span class="dot" aria-hidden="true"></span><span id="clk"></span></span></div>
${cmd}
${fbar}
${sub ? `<nav class="sub" aria-label="Sections">${sub}</nav>` : ""}
<main id="main">
${body}
</main>
<footer>${signedIn ? "Private family archive. Not indexed, not shared, not linked from the public site." : "Private. Not indexed."}</footer>
${CLOCK}
</body>
</html>`;
}

/* ---------- shared bits ---------- */

export function badge(status) {
  return status === "confirmed" ? `<span class="b ok">CONFIRMED</span>` : `<span class="b warn">UNCONFIRMED</span>`;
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

function panel(n, title, inner, meta = "", id = "") {
  return `<section class="p"${id ? ` id="${esc(id)}"` : ""} aria-labelledby="h${n}"><div class="ph"><span class="n">${String(n).padStart(2, "0")}</span><h2 id="h${n}">${title}</h2>${meta ? `<span class="meta">${meta}</span>` : ""}</div><div class="pb">${inner}</div></section>`;
}

/* ---------- login ---------- */

export function renderLogin({ next = "/family/", ready = true, error = "" } = {}) {
  const inner = ready
    ? `<form class="login" method="post" action="/family/login">
<input type="hidden" name="next" value="${esc(next)}">
<label for="pw">Family password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
<button type="submit">LOG IN</button>
</form>
<p class="note">You stay logged in on this device for 90 days.</p>`
    : `<p>This archive is not set up yet.</p>`;
  return shell({ title: "Log in", signedIn: false, body: `<h1>PRIVATE</h1>${panel(1, "Log in", inner)}` });
}

export function renderNotFound(msg = "Nothing here. It may have been moved or removed.") {
  return shell({ title: "Not found", body: `<h1>NOT FOUND</h1>${panel(1, "Not found", `<p>${esc(msg)}</p><p><a href="/family/">Back to the tree</a></p>`)}` });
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
  return `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>${y ? ` <span class="y">${esc(y)}</span>` : ""}${withBadge && p.status !== "confirmed" ? ` ${badge(p.status)}` : ""}${extra}`;
}

function treeHtml(nodes, cls = "") {
  if (!nodes.length) return "";
  return `<ul${cls ? ` class="${cls}"` : ""}>${nodes.map((n) => {
    const sp = n.spouses.map((s) => `<span class="sp">∞ ${whoLine(s)}</span>`).join(" ");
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
  let body = `<h1>FAMILY ARCHIVE</h1><p class="dim">${persons.length} people · ${(counts && counts.items) || 0} photos, documents and clippings · records updated ${esc(day(updated))}</p>`;
  let n = 1;
  const query = String(q || "").slice(0, 80);
  if (query.trim()) {
    const hits = searchPeople(persons, query);
    body += panel(n++, `Search: ${esc(query)}`, hits.length
      ? `<ul class="hits">${hits.map((p) => `<li><div class="who">${whoLine(p, ` <span class="dim">${esc(p.branch)}</span>`)}</div></li>`).join("")}</ul>`
      : `<p>No one matches “${esc(query)}”.</p>`, `${hits.length} found`);
  }
  if (!persons.length) body += panel(n++, "Tree", `<p>No one has been added yet.</p>`);
  for (const t of trees) {
    body += panel(n++, `${esc(t.branch)} branch`, treeHtml(t.roots, "tree"), `${t.count} ${t.count === 1 ? "person" : "people"}`, "b-" + slug(t.branch));
  }
  const sub = trees.map((t) => `<a href="#b-${esc(slug(t.branch))}">${esc(t.branch)}</a>`).join("");
  return shell({ title: query ? `Search: ${query}` : "Family archive", body, sub, q: query });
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
  const relHtml = Object.keys(label).filter((k) => groups[k].length).map((k) => `<h3>${label[k]}</h3><ul>${groups[k]
    .sort(byBirth)
    .map((r) => `<li>${whoLine(r, "", false)}${r.status ? ` ${badge(r.status)}` : ""} <span class="note">${sourceHtml(r.source)}</span></li>`).join("")}</ul>`).join("");

  const tiles = items.map((it) => {
    const im = it.r2_thumb
      ? `<img src="/family-media/${esc(it.r2_thumb)}" alt="" loading="lazy" decoding="async">`
      : `<span class="doc">${it.mime === "application/pdf" ? "PDF" : "IMG"}</span>`;
    return `<a class="tile" href="/family/i/${esc(it.id)}"><span class="im">${im}</span><span class="cap">${esc(it.title)}<span class="dim">${esc(it.date || "undated")} · ${esc(it.type)}${it.status === "confirmed" ? "" : " · unconfirmed"}</span></span></a>`;
  }).join("");

  const body = `<h1>${esc(displayName(p))}</h1>`
    + panel(1, "Vitals", vitals, `updated ${esc(day(p.updated_at))}`)
    + panel(2, "Relationships", relHtml ? `<div class="rel">${relHtml}</div>` : `<p class="dim">None recorded yet.</p>`)
    + panel(3, "Photos, documents and clippings", tiles ? `<div class="grid">${tiles}</div>` : `<p class="dim">Nothing here yet.</p>`, `${items.length} item${items.length === 1 ? "" : "s"}`);
  return shell({ title: displayName(p), body, sub: `<a href="/family/#b-${esc(slug(p.branch))}">« ${esc(p.branch)} branch</a>` });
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
    ? `<iframe class="pdf" src="${src}" title="${esc(it.title)}"></iframe><p><a href="${src}">Open the PDF on its own</a></p>`
    : `<a href="${src}"><img class="full" src="${src}" alt="${esc(it.title)}"></a>`;
  const info = `<dl class="v"><dt>Type</dt><dd>${esc(it.type)}</dd><dt>Date</dt><dd>${esc(it.date || "undated")}</dd>`
    + `<dt>Record</dt><dd>${badge(it.status)}</dd><dt>Source</dt><dd>${sourceHtml(it.source)}</dd>`
    + `<dt>People</dt><dd>${people.length ? people.map((p) => `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>`).join(", ") : "—"}</dd></dl>`
    + (it.caption ? `<p class="bio">${esc(it.caption)}</p>` : "");
  const body = `<h1>${esc(it.title)}</h1>` + panel(1, esc(it.type), view) + panel(2, "About this item", info, `updated ${esc(day(it.updated_at))}`);
  const back = people[0] ? `<a href="/family/p/${esc(people[0].id)}">« ${esc(displayName(people[0]))}</a>` : `<a href="/family/">« Tree</a>`;
  return shell({ title: it.title, body, sub: back });
}
