// Pages of the private family archive, drawn on the server from the D1 database (worker/family.js decides who sees
// them). On purpose this does NOT use the public site's terminal look: it is a classic heirloom design of its own
// (parchment and ink, serif names, light and dark to match the device), so nothing about it ties it to the public
// site. No page here is a static file. The only script is the tree's zoom and pan on /family/; every page, the tree
// included, works without it.

import { deadLinks } from "./family-links.js";
import { BOX, familyGraph, chooseRoot, familyLines, layoutTree, treePaths, ancestorsOf } from "./family-tree.js";

export const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
:root{color-scheme:light dark;
--bg:#ffffff;--card:#ffffff;--ink:#0b0b0b;--ink2:#3a3a3a;--ink3:#646464;--line:#e7e7e7;--line2:#cdcdcd;
--soft:#f5f5f4;--accent:#0b0b0b;--accent-ink:#ffffff;--stage:#f3f3f2;--bad:#a8322a;
--paper:#ffffff;--dots:#e2e2e2;--plaque:#ffffff;--frame:#0b0b0b;--frame2:#bdbdbd;--gold:#0b0b0b;
--l0:#a5473f;--l1:#3e7a55;--l2:#3a6597;--l3:#a8782a;--lm:#8a8a8a;
--sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Inter,Roboto,"Helvetica Neue",Arial,sans-serif;
--serif:"New York",ui-serif,"Iowan Old Style","Charter","Source Serif Pro",Georgia,serif;
--ease:cubic-bezier(.2,.75,.2,1)}
@media (prefers-color-scheme:dark){:root{
--bg:#0a0a0a;--card:#0f0f0f;--ink:#f3f3f1;--ink2:#cfcfcc;--ink3:#a2a29e;--line:#232323;--line2:#3a3a3a;
--soft:#161616;--accent:#f3f3f1;--accent-ink:#0a0a0a;--stage:#050505;--bad:#f08a80;
--paper:#0a0a0a;--dots:#1f1f1f;--plaque:#101010;--frame:#ecece9;--frame2:#4a4a4a;--gold:#f3f3f1;
--l0:#e48f86;--l1:#8fcaa0;--l2:#93b6e6;--l3:#e2b872;--lm:#8f8f8b}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition-duration:.01ms!important;animation-duration:.01ms!important}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 var(--sans);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
a{color:inherit;text-decoration:underline;text-decoration-thickness:1px;text-decoration-color:var(--line2);text-underline-offset:4px;transition:text-decoration-color .2s}
a:hover{text-decoration-color:currentColor}
:where(a,button,input,summary,[tabindex]):focus-visible{outline:2px solid var(--ink);outline-offset:3px;border-radius:2px}
:where(button,input){font:inherit;color:inherit}
.dead{display:inline-block;margin-left:4px;padding:0 6px;border:1px dashed var(--ink3);font:600 12px/1.6 var(--sans);letter-spacing:.06em;color:var(--ink2);white-space:nowrap}
::selection{background:var(--ink);color:var(--bg)}
.skip{position:absolute;left:12px;top:-60px;background:var(--ink);color:var(--bg);padding:10px 14px;z-index:9}.skip:focus{top:12px}
.eyebrow,.label{font:600 15px/1.4 var(--sans);letter-spacing:.01em;color:var(--ink2)}
header.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 88%,transparent);-webkit-backdrop-filter:saturate(1.2) blur(14px);backdrop-filter:saturate(1.2) blur(14px);border-bottom:1px solid var(--line)}
.top-in{max-width:1240px;margin:0 auto;padding:8px 28px;display:flex;align-items:center;gap:20px}
.mark{font:500 21px/1 var(--serif);letter-spacing:-.01em;text-decoration:none;white-space:nowrap;display:inline-flex;align-items:center;gap:10px;min-height:44px}
.mark::before{content:"";width:9px;height:9px;border:1.5px solid currentColor;transform:rotate(45deg)}
.search{flex:1 1 auto;max-width:380px;margin-left:auto;position:relative}
.search input{width:100%;min-height:44px;font-size:16px;padding:0 14px 0 38px;border:1px solid var(--line);border-radius:2px;background:transparent;color:var(--ink);outline:0;-webkit-appearance:none;appearance:none;transition:border-color .2s}
.search input:focus{border-color:var(--ink)}
.search input::placeholder{color:var(--ink3)}
.search svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);width:16px;height:16px;stroke:var(--ink3);fill:none;stroke-width:2}
.out{display:inline-flex;align-items:center;min-height:44px;padding:0 2px;color:var(--ink2);text-decoration:none;white-space:nowrap;font:600 16px var(--sans)}
.out:hover{color:var(--ink)}
.lof{margin:0;display:inline-flex}.lof button{background:none;border:0;cursor:pointer;min-height:44px;padding:0 2px;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:3px}
header .lof button{text-decoration:none;font:600 16px var(--sans);color:var(--ink2)}header .lof button:hover{color:var(--ink)}
.sugg{position:absolute;left:0;right:0;top:calc(100% + 4px);margin:0;padding:4px 0;list-style:none;background:var(--bg);border:1px solid var(--ink);z-index:40;max-height:60vh;overflow:auto}
.sugg[hidden]{display:none}
.lof .big{border:1px solid var(--ink);padding:0 22px;font:600 17px var(--sans);text-decoration:none;min-height:48px;margin:8px 0 24px}
.sugg a{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:48px;padding:0 14px;text-decoration:none;font:500 18px/1.3 var(--serif);color:var(--ink)}
.sugg a span{color:var(--ink2);font:15px var(--sans);white-space:nowrap}
.sugg a.sel,.sugg a:hover{background:var(--ink);color:var(--bg)}.sugg a.sel span,.sugg a:hover span{color:var(--bg)}
main{max-width:1240px;margin:0 auto;padding:40px 28px 96px}
.crumb{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:var(--ink2);text-decoration:none;font:600 16px var(--sans);margin:-12px 0 12px}
.crumb:hover{color:var(--ink)}
h1{font-family:var(--serif);font-weight:500;font-size:clamp(34px,5.2vw,60px);line-height:1.04;letter-spacing:-.02em;margin:0 0 10px;overflow-wrap:anywhere}
.lede{color:var(--ink2);margin:0 0 28px;font-size:17px}
.card{border-top:1px solid var(--ink);margin:0 0 56px}
.card-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 0 0}
.card-h h2{margin:0;font:600 17px/1.4 var(--sans);color:var(--ink)}
.card-h .meta{color:var(--ink3);font-size:14px}
.card-b{padding:22px 0 0}
.muted{color:var(--ink2)}
.note{color:var(--ink3);font-size:14px}
.b{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:2px;font:600 14px/1.6 var(--sans);letter-spacing:.02em;white-space:nowrap;vertical-align:middle;border:1px solid var(--ink)}
.b{border-color:var(--line2);color:var(--ink2)}
.b.ok::before{content:"";width:5px;height:9px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg);margin-right:2px}
.b.warn{border-style:dashed;border-color:var(--ink3);color:var(--ink)}
dl.v{display:grid;grid-template-columns:minmax(120px,max-content) minmax(0,1fr);gap:12px 28px;margin:0}
dl.v dt{color:var(--ink2);font:600 15px/1.9 var(--sans)}dl.v dd{margin:0;overflow-wrap:anywhere}
dl.v dd a{display:inline-flex;align-items:center;min-height:44px}
.bio{margin:0;max-width:66ch;white-space:pre-line;font-size:18px;line-height:1.7}
.who{padding:10px 0;line-height:1.5;display:flex;flex-wrap:wrap;align-items:baseline;column-gap:10px}
.who a{text-decoration:none;font:500 19px var(--serif);padding:8px 0}
.who .w2{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin:-4px 0 4px}
.who .w2 .y{white-space:normal}
.who a:hover{text-decoration:underline}
.y{color:var(--ink3);font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(200px,44%),1fr));gap:28px 20px}
.dot{width:8px;height:8px;border-radius:50%;flex:none;display:inline-block}
.d0{background:var(--l0)}.d1{background:var(--l1)}.d2{background:var(--l2)}.d3{background:var(--l3)}
.tile{display:flex;flex-direction:column;gap:10px;text-decoration:none;min-width:0}
.tile .im{aspect-ratio:4/5;background:var(--soft);display:flex;align-items:center;justify-content:center;overflow:hidden}
.tile img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .6s var(--ease),filter .6s var(--ease)}
.tile:hover img{transform:scale(1.04)}
.tile .doc{font:600 12px var(--sans);letter-spacing:.16em;color:var(--ink3)}
.tile .t{font:500 17px/1.35 var(--serif);overflow-wrap:anywhere}
.tile .d{display:block;color:var(--ink2);font:15px/1.5 var(--sans);margin-top:4px}
.stage{background:var(--stage);display:flex;justify-content:center;padding:32px}
.full{display:block;max-width:100%;max-height:82vh;height:auto;box-shadow:0 20px 60px rgba(0,0,0,.18)}
iframe.pdf{width:100%;height:80vh;border:0;background:#fff}
.stage-f{padding:12px 0}
.stage-f a{display:inline-flex;align-items:center;min-height:44px}
.hits{list-style:none;margin:0;padding:0}.hits li{border-bottom:1px solid var(--line)}.hits li:last-child{border-bottom:0}
.login-wrap{min-height:calc(100vh - 120px);display:flex;align-items:center;justify-content:center}
.login{width:100%;max-width:400px;padding:8px 0 0;border-top:1px solid var(--ink)}
.login h1{font-size:44px;margin:18px 0 6px}
.login form{display:flex;flex-direction:column;gap:12px;margin-top:28px}
.login label{font:600 16px var(--sans);color:var(--ink2)}
.login input[type=password]{min-height:50px;font-size:16px;padding:0 14px;border:1px solid var(--line2);border-radius:2px;background:transparent;color:var(--ink);outline:0;transition:border-color .2s}
.login input[type=password]:focus{border-color:var(--ink)}
.login input[type=password]:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.login-wrap{flex-direction:column}
.home-link{display:inline-flex;align-items:center;min-height:44px;width:100%;max-width:400px;font:600 15px var(--sans);color:var(--ink2)}
.login button{min-height:50px;border:0;border-radius:2px;background:var(--ink);color:var(--bg);font:600 17px var(--sans);cursor:pointer;transition:opacity .2s}
.login button:hover{opacity:.86}
.err{color:var(--bad);margin:0;font-size:15px}
@media print{
:root{color-scheme:light;--bg:#fff;--card:#fff;--ink:#000;--ink2:#222;--ink3:#444;--line:#ccc;--line2:#999;--soft:#f2f2f2;--paper:#fff;--plaque:#fff;--frame:#000;--dots:transparent;--stage:#fff;--l0:#a5473f;--l1:#3e7a55;--l2:#3a6597;--l3:#a8782a;--lm:#8a8a8a}
body{font-size:11.5pt;line-height:1.5}
header.top,.skip,.crumb,footer form,.tools,.views,.find,.hint,.menu,.more-notes>summary,.see{display:none!important}
main,main.wide{max-width:none;padding:0}
a{text-decoration:none}
.card{margin-bottom:28px}
.ev,.fam li,ol.src li,.who,.tile{break-inside:avoid}
.tv{height:auto;min-height:0;border:0;background:none;overflow:visible}
.full{box-shadow:none;max-height:none}
}
footer{max-width:1240px;margin:0 auto;padding:28px 28px 40px;color:var(--ink3);font:15px/1.6 var(--sans);display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 24px;border-top:1px solid var(--line)}
.sbtn{display:none}
.menu{display:none;position:relative}
.menu summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 2px;font:600 16px var(--sans);color:var(--ink2)}
.menu summary::-webkit-details-marker{display:none}
.menu summary::after{content:"";width:8px;height:8px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:translateY(-2px) rotate(45deg)}
.menu[open] summary::after{transform:translateY(2px) rotate(-135deg)}
.menu-p{position:absolute;right:0;top:calc(100% + 6px);min-width:210px;background:var(--bg);border:1px solid var(--ink);z-index:50;display:flex;flex-direction:column}
.menu-p a,.menu-p button{display:flex;align-items:center;min-height:48px;padding:0 16px;border:0;border-bottom:1px solid var(--line);background:none;text-decoration:none;font:600 16px var(--sans);color:var(--ink);text-align:left;width:100%;cursor:pointer}
.menu-p form{margin:0}.menu-p form button{border-bottom:0;text-decoration:none}
.menu-p a:hover,.menu-p button:hover{background:var(--ink);color:var(--bg)}
@media (max-width:640px){
body{font-size:17px}
header.top{position:static}
.top-in{flex-wrap:wrap;padding:6px 18px;gap:2px 12px}
.mark{font-size:19px}
.sbtn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:auto}
.sbtn svg{width:22px;height:22px;stroke:var(--ink);fill:none;stroke-width:2}
.search{display:none;order:3;flex-basis:100%;max-width:none;margin:0 0 8px}
.search:target,.search:focus-within,.search:has(input:not(:placeholder-shown)){display:block}
.lof.lo,.out.wide-only{display:none}
.menu{display:block}
main{padding:28px 18px 64px}
footer{padding:24px 18px 32px}
dl.v{grid-template-columns:1fr;gap:2px}dl.v dd{margin-bottom:12px}
.stage{padding:14px}
}
`;

const SEARCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

// The header search suggests names as you type (like the tree's own find box); Enter without a pick still lists every
// match. The names come from /family/names.json, behind the same login, and are fetched only when the box is used.
const SEARCH_JS = String.raw`(()=>{const f=document.getElementById("sf"),q=document.getElementById("q");if(!f||!q)return;
const ul=document.createElement("ul");ul.id="sl";ul.className="sugg";ul.setAttribute("role","listbox");ul.setAttribute("aria-label","Matching names");ul.hidden=true;f.append(ul);
q.setAttribute("role","combobox");q.setAttribute("aria-controls","sl");q.setAttribute("aria-expanded","false");q.setAttribute("aria-autocomplete","list");
let N=null,hits=[],sel=-1;const fold=s=>String(s).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
async function load(){if(N)return N;try{N=(await(await fetch("/family/names.json",{credentials:"same-origin"})).json()).map(n=>[...n,fold(n[1]+" "+n[0]+" "+(n[3]||""))])}catch(e){N=[]}return N}
function draw(){ul.innerHTML="";hits.forEach((h,i)=>{const li=document.createElement("li"),a=document.createElement("a");a.href="/family/p/"+h[0];a.id="sl"+i;a.setAttribute("role","option");if(i===sel){a.className="sel";a.setAttribute("aria-selected","true")}a.append(h[1]);if(h[2]){const s=document.createElement("span");s.textContent=h[2];a.append(s)}li.append(a);ul.append(li)});
ul.hidden=!hits.length;q.setAttribute("aria-expanded",hits.length?"true":"false");if(sel>=0)q.setAttribute("aria-activedescendant","sl"+sel);else q.removeAttribute("aria-activedescendant")}
q.addEventListener("focus",load,{once:true});
q.addEventListener("input",async()=>{const w=fold(q.value).split(/\s+/).filter(Boolean);const n=await load();hits=w.length?n.filter(x=>w.every(y=>x[4].includes(y))).slice(0,8):[];sel=-1;draw()});
q.addEventListener("keydown",e=>{if((e.key==="ArrowDown"||e.key==="ArrowUp")&&hits.length){e.preventDefault();sel=e.key==="ArrowDown"?(sel+1)%hits.length:(sel<=0?hits.length-1:sel-1);draw()}
else if(e.key==="Enter"&&sel>=0){e.preventDefault();location.href="/family/p/"+hits[sel][0]}else if(e.key==="Escape"){hits=[];sel=-1;draw()}});
document.addEventListener("click",e=>{if(!f.contains(e.target)&&hits.length){hits=[];sel=-1;draw()}});})();`;

// every person's name for the header search: [id, name, years, other names]
export async function namesJson(db) {
  const { results } = await db.prepare("SELECT * FROM persons").all();
  return JSON.stringify(results.sort((a, b) => displayName(a).localeCompare(displayName(b))).map((p) => [p.id, displayName(p), years(p), otherNames(p)]));
}

// GET /family/logout (an old link or bookmark) asks first; the button sends the POST that signs out
export function renderLogout() {
  return shell({ title: "Log out", signedIn: false, body: `<h1>Log out?</h1><p class="lede">You will need the password to come back in on this device.</p><form class="lof" method="post" action="/family/logout"><button type="submit" class="big">Log out</button></form><p><a href="/family/">Back to the family tree</a></p>` });
}

export function shell({ title, body, signedIn = true, sub = "", q = "", wide = false, script = "" }) {
  const top = signedIn
    ? `<header class="top${wide ? " wide" : ""}"><div class="top-in"><a class="mark" href="/family/">Family Archive</a>`
      + `<a class="sbtn" href="#sf" aria-label="Search by name">${SEARCH_ICON}</a>`
      + `<form class="search" id="sf" method="get" action="/family/" role="search">${SEARCH_ICON}<input id="q" name="q" type="search" value="${esc(q)}" placeholder="Search by name" aria-label="Search by name" autocomplete="off" enterkeyhint="search"></form>`
      + `<a class="out wide-only" href="/family/timeline/">Timeline</a><a class="out wide-only" href="/family/map/">Map</a>`
      + `<a class="out wide-only" href="/family/people">People A–Z</a><form class="lof lo" method="post" action="/family/logout"><button class="out" type="submit">Log out</button></form>`
      + `<details class="menu"><summary aria-label="Menu">Menu</summary><div class="menu-p"><a href="/family/timeline/">Timeline</a><a href="/family/map/">Map</a><a href="/family/people">People A–Z</a><a href="/family/">The family tree</a><form class="lof" method="post" action="/family/logout"><button type="submit">Log out</button></form></div></details></div></header>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="same-origin">
<title>${esc(title)} · Private</title>
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)">
<style>${CSS}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${top}
<main id="main"${wide ? ' class="wide"' : ""}>
${sub}
${body}
</main>
${signedIn ? `<footer${wide ? ' class="wide"' : ""}><span>Private. Shared only with family.</span><form class="lof" method="post" action="/family/logout"><button type="submit">Log out</button></form></footer>` : ""}
${signedIn ? `<script>${SEARCH_JS}addEventListener("beforeprint",()=>document.querySelectorAll("details").forEach((d)=>{d.open=true}));</script>` : ""}
${script}
</body>
</html>`;
}

/* ---------- shared bits ---------- */

export function badge(status) {
  return status === "confirmed" ? `<span class="b ok">Confirmed</span>` : `<span class="b warn">Not yet confirmed</span>`;
}

// a source that is just a web address becomes a link (opened without telling that site where the visitor came from)
export function sourceHtml(src) {
  const s = String(src || "").trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return `<a href="${esc(s)}" rel="noopener noreferrer nofollow" target="_blank">${esc(s)}</a>`;
  return esc(s);
}

// The name as the researcher's export writes it: women under their surname at birth, the married surname in
// parentheses ("Ada (Adeline) Example (Testperson)"). Records imported before display names existed are put in
// the same form from their parts.
export function displayName(p) {
  if (p.display_name) return p.display_name;
  const m = p.maiden_name, w = p.married_name;
  if (m && w && m !== w) return `${p.given_name} ${m} (${w})`;
  return `${p.given_name}${m || w ? " " + (m || w) : ""}`;
}
// the part of the display name after the given name, for the second line of a name plaque
function restOfName(p) {
  const full = displayName(p), given = String(p.given_name || "");
  if (given && full.startsWith(given)) return full.slice(given.length).trim();
  return [p.maiden_name, p.married_name && p.married_name !== p.maiden_name ? `(${p.married_name})` : ""].filter(Boolean).join(" ");
}

function years(p) {
  const b = p.birth_year ? String(p.birth_year) : "?";
  if (p.is_living) return p.birth_year ? `b. ${b}` : "";
  const d = p.death_date ? String(p.death_date).slice(0, 4) : "?";
  return b === "?" && d === "?" ? "" : `${b}–${d}`;
}

const day = (iso) => (iso ? String(iso).slice(0, 10) : "—");
const byBirth = (a, b) => (a.birth_year || 9999) - (b.birth_year || 9999) || displayName(a).localeCompare(displayName(b));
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
  return shell({ title: "Sign in", signedIn: false, body: `<div class="login-wrap"><a class="home-link" href="/">← nathanskown.dev</a><section class="card login"><h1>Private</h1><p class="muted" style="margin:0">Enter the password to continue.</p>${inner}</section></div>` });
}

export function renderNotFound(msg = "Nothing here. It may have been moved or removed.") {
  return shell({ title: "Not found", body: `<h1>Not found</h1><p class="lede">${esc(msg)}</p><p><a href="/family/">Back to the family tree</a></p>` });
}

/* ---------- home: the big family tree ---------- */

const clip = (t, n) => { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
const firstWord = (t) => String(t || "").split(/\s+/)[0];

// the tree page's own look: a framed parchment chart with name plaques
const TREE_CSS = `
main.wide{max-width:none;padding:36px 28px 40px}
footer.wide{max-width:none}
header.wide .top-in{max-width:none}
.tree-head{max-width:1600px;margin:0 auto 16px;display:flex;align-items:flex-end;justify-content:space-between;gap:8px 24px;flex-wrap:wrap}
.tree-head h1{font-size:clamp(36px,5vw,64px);margin:6px 0 0;line-height:1}
.tree-head .lede{margin:0 0 6px;text-align:right;font-size:15px;color:var(--ink2);max-width:36ch}
.lines{display:flex;gap:0;flex-wrap:wrap;margin:0 auto;max-width:1600px;border-top:1px solid var(--ink);border-bottom:1px solid var(--line)}
.lines a{position:relative;display:flex;flex-direction:column;justify-content:center;gap:2px;min-height:58px;padding:10px 22px 10px 0;margin-right:22px;text-decoration:none;color:var(--ink2);transition:color .3s var(--ease)}
.lines a .s{font:500 21px/1.15 var(--serif);color:var(--ink);display:flex;align-items:center;gap:9px}
.lines a small{font:500 15px var(--sans);color:var(--ink2)}
.lines a .n{font:400 13px var(--sans);color:var(--ink3);font-variant-numeric:tabular-nums}
.lines a::after{content:"";position:absolute;left:0;right:22px;bottom:-1px;height:2px;background:var(--ink);transform:scaleX(0);transform-origin:left;transition:transform .5s var(--ease)}
.lines a:hover::after{transform:scaleX(.35)}
.lines a.on::after{transform:scaleX(1)}
.lines a:not(.on) .s{color:var(--ink2)}
.dot{width:8px;height:8px;border-radius:50%;flex:none}
.d0{background:var(--l0)}.d1{background:var(--l1)}.d2{background:var(--l2)}.d3{background:var(--l3)}
.dall{background:conic-gradient(var(--l0) 0 25%,var(--l1) 0 50%,var(--l2) 0 75%,var(--l3) 0)}
.tree-wrap{position:relative;max-width:1600px;margin:0 auto}
.tv{position:relative;margin:0 auto;max-width:1600px;height:calc(100svh - 410px);min-height:440px;overflow:auto;border:1px solid var(--line);
background-color:var(--paper);background-image:radial-gradient(var(--dots) 1px,transparent 1.2px);background-size:22px 22px}
.js .tv{overflow:hidden;touch-action:none;cursor:grab}
.js .tv.drag{cursor:grabbing}
#tree{display:block}
.js #tree{width:100%;height:100%}
.pl{transition:transform 1s var(--ease),opacity .6s ease}
.pl.gone{opacity:0;pointer-events:none}
.pl a{text-decoration:none;outline:none}
.pl .o{fill:var(--plaque);stroke:var(--frame);stroke-width:1;vector-effect:non-scaling-stroke}
.pl .i{display:none}
.pl .band{fill:var(--lm)}
.pl.l0 .band{fill:var(--l0)}.pl.l1 .band{fill:var(--l1)}.pl.l2 .band{fill:var(--l2)}.pl.l3 .band{fill:var(--l3)}
.pl .nm{fill:var(--ink);font-family:var(--serif);font-size:19px;font-weight:500}
.pl .sn{fill:var(--ink);font-family:var(--serif);font-size:19px}
.pl .yr{fill:var(--ink2);font-family:var(--sans);font-size:15px;letter-spacing:.02em}
.pl.unc .o{stroke-dasharray:4 3}
.pl.me .o{fill:var(--ink);stroke:var(--ink)}
.pl.me .nm,.pl.me .sn{fill:var(--bg)}
.pl.me .yr{fill:var(--bg);opacity:.75}
.pl .o,.pl text,.pl .band{transition:fill .4s ease,opacity .4s ease,stroke-width .2s}
.pl a:hover .o{stroke-width:2.2}
.pl a:focus-visible .o{stroke-width:3}
.edges{opacity:0;transition:opacity .3s ease;pointer-events:none}
.edges.on{opacity:1;transition:opacity .8s ease .5s}
.edges path{fill:none;stroke:var(--frame);stroke-width:1.1;stroke-linejoin:miter;vector-effect:non-scaling-stroke;transition:stroke .25s,stroke-width .25s,opacity .3s}
.edges .m{stroke-width:1.1}
.edges .u{stroke-dasharray:6 5}
.edges .ring{fill:var(--paper);stroke:var(--frame);stroke-width:1.1;vector-effect:non-scaling-stroke}
.edges .lz{fill:var(--ink2);font:600 16px var(--sans);letter-spacing:.02em}
.edges .lzl{stroke:var(--line2);stroke-dasharray:2 6}
.hl .pl:not(.hi){opacity:.16}
.hl .pl.gone{opacity:0}
.hl .edges path:not(.hi){opacity:.1}
.edges path.hi{stroke-width:2.4}
.pl.pulse .o{animation:pulse 1.8s var(--ease)}
@keyframes pulse{0%,100%{stroke-width:1}25%,65%{stroke-width:6}45%,85%{stroke-width:1.5}}
.far .pl text{opacity:0}
.far .pl .o{stroke-width:0}
.far .pl.l0 .o{fill:var(--l0)}.far .pl.l1 .o{fill:var(--l1)}.far .pl.l2 .o{fill:var(--l2)}.far .pl.l3 .o{fill:var(--l3)}.far .pl.lm .o,.far .pl:not(.l0):not(.l1):not(.l2):not(.l3) .o{fill:var(--lm)}
.far .pl.me .o{fill:var(--ink);stroke:var(--ink);stroke-width:4}
.far .pl .band,.far .edges .ring,.far .lzl{opacity:0}
.far .edges path{stroke-width:.9}
.big{opacity:0;transform:translateY(calc(var(--lv,0) * -34px / var(--k,1)));transition:opacity .45s ease;font-family:var(--sans);font-weight:600;letter-spacing:.2em;fill:var(--ink);paint-order:stroke;stroke:var(--paper);stroke-width:calc(5px / var(--k,1));font-size:calc(15px / var(--k,1));pointer-events:none}
.big tspan{font-family:var(--serif);font-weight:400;font-style:italic;letter-spacing:0;fill:var(--ink3);font-size:1.15em}
.far .big{opacity:1}
.intro .pl:not(.gone){animation:rise .8s var(--ease) both;animation-delay:var(--d)}
@keyframes rise{from{opacity:0}}
.intro .edges.on path:not(.u){stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.8s ease-out forwards .3s}
@keyframes draw{to{stroke-dashoffset:0}}
.tools,.hint,.views{display:none}
/* the two starting views sit on the tree itself, top left, so they cost no space above it */
.js .views{display:flex;flex-wrap:wrap;gap:8px;position:absolute;left:14px;top:14px;z-index:3;max-width:calc(100% - 90px)}
.views button{min-height:44px;padding:0 16px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);font:600 15px/1 var(--sans);cursor:pointer;box-shadow:0 1px 0 var(--bg)}
.views button:hover{background:var(--ink);color:var(--bg)}
.js .tools{display:flex;position:absolute;right:14px;top:14px;flex-direction:column;z-index:2;border:1px solid var(--ink);background:var(--bg)}
.tools button{width:46px;height:46px;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .2s,color .2s}
.tools button:last-child{border-bottom:0}
.tools button:hover{background:var(--ink);color:var(--bg)}
.tools svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.6}
.find{display:none}
.js .find{display:block;position:relative;max-width:1600px;margin:14px auto 14px;z-index:4}
.js .find input{max-width:480px}
.find ul{position:absolute;left:0;width:min(480px,100%)}
.find input{width:100%;min-height:46px;font-size:16px;padding:0 14px;border:1px solid var(--ink);border-radius:0;background:var(--bg);color:var(--ink);outline:0;-webkit-appearance:none;appearance:none}
.find input::placeholder{color:var(--ink3)}
.find ul{list-style:none;margin:-1px 0 0;padding:0;border:1px solid var(--ink);background:var(--bg);max-height:50vh;overflow:auto}
.find ul:empty{display:none}
.find button{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;min-height:46px;padding:0 14px;border:0;border-bottom:1px solid var(--line);background:none;text-align:left;cursor:pointer;font:500 17px var(--serif)}
.find li:last-child button{border-bottom:0}
.find button span{color:var(--ink2);font:15px var(--sans);white-space:nowrap}
.find button:hover,.find button.sel{background:var(--ink);color:var(--bg)}
.find button:hover span,.find button.sel span{color:inherit;opacity:.7}
.js .hint{display:block;position:absolute;left:50%;top:14px;transform:translateX(-50%);margin:0;padding:8px 14px;background:var(--bg);border:1px solid var(--line);color:var(--ink2);font:500 15px var(--sans);white-space:nowrap;pointer-events:none;transition:opacity 1s}
.hint.off{opacity:0}
@media (max-width:1100px){.js .hint{display:none}}
.tch{display:none}
@media (hover:none){.hov{display:none!important}.tch{display:inline}.key .tch{display:inline-flex}}
@media (max-width:640px){.js .views{left:10px;top:10px;gap:6px}.views button{padding:0 12px;font-size:14px}}
.key{max-width:1600px;margin:14px auto 0;display:flex;gap:10px 26px;flex-wrap:wrap;color:var(--ink2);font-size:16px}
.key span{display:inline-flex;align-items:center;gap:8px}
.key i{display:inline-block;width:24px;height:13px;border:1px solid var(--ink);background:var(--plaque)}
.key i.u{border-style:dashed}.key i.r{background:var(--ink)}
.results{max-width:1600px;margin:0 auto 40px}
.results .card{margin-bottom:0}
.ctx{max-width:1600px;margin:56px auto 0;border-top:1px solid var(--ink);padding-top:14px}
.ctx h2{margin:0 0 4px;color:var(--ink)}
.ctx details,.ctx .cl{border-bottom:1px solid var(--line);padding:4px 0}
.ctx summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:56px;font:500 18px/1.35 var(--serif)}
.ctx summary::-webkit-details-marker{display:none}
.ctx .cb{white-space:pre-line;max-width:72ch;color:var(--ink2);overflow-wrap:anywhere;margin:4px 0 10px}
.ctx .cl{padding:12px 0}
.ctx .cl a{font:500 18px var(--serif)}
.ctx .note{margin:4px 0 10px}
@media (max-width:640px){
main.wide{padding:20px 14px 30px}
.tree-head{margin-bottom:12px}
.tree-head .eyebrow{display:none}
.tree-head h1{margin-top:0}
.tree-head .lede{text-align:left;font-size:15px}
.lines{display:grid;grid-template-columns:1fr 1fr}
.lines a{min-height:52px;margin-right:12px;padding:6px 0}
.lines a .s{font-size:19px}
.lines a::after{right:0}
.js .find{margin:12px auto}
.tv{height:calc(100svh - 280px);min-height:420px}
.js .tools{right:10px;top:10px}
.js .hint{display:none}
.big{display:none}
}
@media (prefers-reduced-motion:reduce){.pl,.edges,.edges.on{transition:none}.intro .pl,.intro .edges path{animation:none}}
`;

const ZOOM_ICONS = {
  in: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  out: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>`,
  fit: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
};

// one name plaque: band in the colour of its family line, given name, surname, then years (and née)
function plaque(p, pos, cls, delay) {
  const last = restOfName(p);
  const y = p.is_living ? (p.birth_year ? `b. ${p.birth_year}` : "Living") : years(p);
  const third = y;
  const mid = BOX.w / 2;
  const label = `${displayName(p)}${y ? ", " + y : ""}${p.status === "confirmed" ? "" : " · Not yet confirmed"}`;
  return `<g class="pl ${cls}" data-id="${esc(p.id)}" style="transform:translate(${pos.x}px,${pos.y}px);--d:${delay}ms">`
    + `<a href="/family/p/${esc(p.id)}" aria-label="${esc(label)}">`
    + `<rect class="o" width="${BOX.w}" height="${BOX.h}" rx="1"/><rect class="i" x="4" y="4" width="${BOX.w - 8}" height="${BOX.h - 8}" rx="4"/>`
    + `<rect class="band" x="0" y="0" width="3" height="${BOX.h}"/>`
    + `<text text-anchor="middle"><tspan class="nm" x="${mid}" y="31">${esc(clip(p.given_name.replace(/"([^"]+)"/g, "“$1”"), 20))}</tspan>`
    + `<tspan class="sn" x="${mid}" y="54">${esc(clip(last, 21))}</tspan>`
    + `<tspan class="yr" x="${mid}" y="76">${esc(clip(third, 24))}</tspan></text>`
    + `<title>${esc(label)}</title></a></g>`;
}

function edgesSvg(key, lay, on, labels) {
  const { couples, families, siblings } = treePaths(lay);
  let out = `<g class="edges${on ? " on" : ""}" data-l="${esc(key)}">`;
  // large family names over each line's oldest people, shown when zoomed far out: one baseline above the tree,
  // and a name that would land on its neighbour's is lifted one level
  const top = Math.min(...[...lay.pos.values()].map((p) => p.y));
  const marks = labels.map((l) => {
    const tops = [...l.top].map((id) => lay.pos.get(id)).filter(Boolean);
    return tops.length ? { l, x: (Math.min(...tops.map((p) => p.x)) + Math.max(...tops.map((p) => p.x)) + BOX.w) / 2 } : null;
  }).filter(Boolean).sort((a, b) => a.x - b.x);
  const near = Math.max(1800, lay.width * 0.12);
  marks.forEach((m, i) => { m.lv = i && m.x - marks[i - 1].x < near ? marks[i - 1].lv + 1 : 0; });
  for (const { l, x, lv } of marks) {
    out += `<text class="big" style="--lv:${lv}" x="${Math.round(x)}" y="${top - 30}" text-anchor="middle">${esc(l.surname.toUpperCase())} <tspan>${esc(firstWord(l.given))}’s line</tspan></text>`;
  }
  for (const f of families) out += `<path class="f" pathLength="1" d="${f.d}" data-p="${esc(f.parents.join(" "))}" data-c="${esc(f.kids.join(" "))}"/>`;
  for (const sb of siblings) out += `<path class="s${sb.unconfirmed ? " u" : ""}" d="${sb.d}" data-p="${esc(sb.members.join(" "))}" data-c="${esc(sb.members.join(" "))}"><title>${sb.unconfirmed ? "Siblings · Unconfirmed" : "Siblings"}</title></path>`;
  for (const c of couples) out += `<path class="m" pathLength="1" d="${c.d}" data-p="${esc(c.a + " " + c.b)}" data-c="${esc(c.a + " " + c.b)}"/><circle class="ring" cx="${c.mx}" cy="${c.my}" r="4.5"/>`;
  if (lay.looseRow != null) {
    out += `<path class="lzl" pathLength="1" d="M60 ${lay.looseRow - 6}H${lay.width - 60}"/>`
      + `<text class="lz" x="${lay.width / 2}" y="${lay.looseRow + 18}" text-anchor="middle">Families not yet joined to the main tree</text>`;
  }
  return out + `</g>`;
}

async function rootSetting(db) {
  try {
    const r = await db.prepare("SELECT value FROM settings WHERE key = 'root_person'").first();
    return r ? r.value : null;
  } catch (e) {
    return null; // table not created yet: fall back to the automatic choice
  }
}

// everything the tree page needs, worked out from people and relationships
export function buildTreeView(persons, rels, storedRoot) {
  const g = familyGraph(persons, rels);
  const root = chooseRoot(g, storedRoot);
  const lines = familyLines(g, root);
  const sides = new Map();
  for (const p of persons) {
    const s = lines.map((l, i) => (l.members.has(p.id) ? i : null)).filter((x) => x != null);
    if (s.length) sides.set(p.id, s.reduce((a, b) => a + b, 0) / s.length);
  }
  // in-laws on no line sit on the side of the nearest relative who is on one
  let frontier = [...sides.keys()];
  while (frontier.length) {
    const next = [];
    for (const id of frontier) for (const n of [...g.parentsOf(id), ...g.kidsOf(id), ...g.spousesOf(id), ...g.sibsOf(id)]) {
      if (!sides.has(n)) { sides.set(n, sides.get(id)); next.push(n); }
    }
    frontier = next;
  }
  const side = (id) => (sides.has(id) ? sides.get(id) : (lines.length - 1) / 2);
  const layouts = { all: layoutTree(g, new Set(persons.map((p) => p.id)), root, side) };
  for (const l of lines) layouts[l.key] = layoutTree(g, l.members, root, side);
  const lineOf = (id) => {
    const s = lines.map((l, i) => (l.members.has(id) ? i : null)).filter((x) => x != null);
    return s.length === 1 ? `l${s[0]}` : s.length > 1 ? "lm" : "";
  };
  return { g, root, lines, layouts, lineOf };
}

const TREE_JS = String.raw`(()=>{
const D=JSON.parse(document.getElementById("tree-data").textContent);
const R=document.documentElement;R.classList.add("js");
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const tv=document.getElementById("tv"),svg=document.getElementById("tree"),cam=document.getElementById("cam");
const W=D.box[0],H=D.box[1];
const nodes=new Map([...svg.querySelectorAll(".pl")].map(n=>[n.dataset.id,n]));let rove=null;
const chips=[...document.querySelectorAll(".lines a")];
const count=document.getElementById("count");
let cur=D.sel,v={x:0,y:0,k:1},anim=0,glideRaf=0,tgt=null,inertia=0;
svg.removeAttribute("width");svg.removeAttribute("height");svg.removeAttribute("viewBox");
const clampK=k=>Math.min(2.4,Math.max(0.05,k));
let far=null;
const apply=()=>{cam.setAttribute("transform","translate("+v.x.toFixed(2)+","+v.y.toFixed(2)+") scale("+v.k.toFixed(4)+")");
svg.style.setProperty("--k",v.k.toFixed(4));const f=v.k<.34;if(f!==far){far=f;svg.classList.toggle("far",f)}};
const box=()=>svg.getBoundingClientRect();
const vw=document.querySelector(".views"),top=()=>vw&&vw.offsetHeight?vw.offsetTop+vw.offsetHeight:0;
const stop=()=>{cancelAnimationFrame(anim);cancelAnimationFrame(glideRaf);cancelAnimationFrame(inertia);anim=glideRaf=inertia=0;tgt=null};
function near(l){const L=D.lay[l],ps=(D.home||[]).map(id=>L.p[id]).filter(Boolean);if(ps.length<2)return fit(l);
const b=box(),pad=b.width<640?20:60,T=top(),x0=Math.min(...ps.map(p=>p[0])),y0=Math.min(...ps.map(p=>p[1])),x1=Math.max(...ps.map(p=>p[0]))+D.box[0],y1=Math.max(...ps.map(p=>p[1]))+D.box[1];
let k=clampK(Math.min((b.width-pad*2)/(x1-x0),(b.height-T-pad*2)/(y1-y0),1));
const me=L.p[D.home[0]],READ=b.width<640?.85:1;  // names open at full reading size (19px names, 15px years)
if(k<READ&&me){k=READ;const x=b.width/2-(me[0]+D.box[0]/2)*k,y=T+12-y0*k;  // the oldest row of the group just under the buttons
return (me[1]+D.box[1])*k+y<=b.height-12?{k,x,y}:{k,x,y:b.height-28-(me[1]+D.box[1])*k}}
return{k,x:b.width/2-(x0+x1)/2*k,y:T+(b.height-T)/2-(y0+y1)/2*k}}
const fit=(l,pad)=>{const L=D.lay[l],b=box(),T=top();pad=pad==null?(b.width<640?16:44):pad;const k=clampK(Math.min((b.width-pad*2)/L.w,(b.height-T-pad*2)/L.h,1.1));return{k,x:(b.width-L.w*k)/2,y:T+(b.height-T-L.h*k)/2}};
// one family line that fits the width with its names readable opens on its oldest generation; otherwise the usual view
const named=(l,other)=>{const L=D.lay[l],b=box(),k=Math.min((b.width-88)/L.w,.75);return l==="all"||k<.55||fit(l).k>=k?other(l):{k,x:(b.width-L.w*k)/2,y:top()+20}};
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function to(t,ms){stop();if(reduce||!ms){v={...t};apply();return}
const f={...v},b=box(),cx=b.width/2,cy=b.height/2,t0=performance.now();
const fwx=(cx-f.x)/f.k,fwy=(cy-f.y)/f.k,twx=(cx-t.x)/t.k,twy=(cy-t.y)/t.k;
const step=now=>{const p=Math.min(1,(now-t0)/ms),e=ease(p),k=f.k*Math.pow(t.k/f.k,e),wx=fwx+(twx-fwx)*e,wy=fwy+(twy-fwy)*e;
v={k,x:cx-wx*k,y:cy-wy*k};apply();anim=p<1?requestAnimationFrame(step):0};anim=requestAnimationFrame(step)}
function glide(){const a=reduce?1:.22;v={k:v.k+(tgt.k-v.k)*a,x:v.x+(tgt.x-v.x)*a,y:v.y+(tgt.y-v.y)*a};apply();
if(Math.abs(tgt.k-v.k)<1e-4&&Math.abs(tgt.x-v.x)<.3&&Math.abs(tgt.y-v.y)<.3){v={...tgt};apply();tgt=null;glideRaf=0;return}
glideRaf=requestAnimationFrame(glide)}
function zoomAt(px,py,f){cancelAnimationFrame(anim);cancelAnimationFrame(inertia);const s=tgt||v,k=clampK(s.k*f),wx=(px-s.x)/s.k,wy=(py-s.y)/s.k;
tgt={k,x:px-wx*k,y:py-wy*k};if(!glideRaf)glideRaf=requestAnimationFrame(glide)}
const hint=document.getElementById("hint");let hinted=false;const used=()=>{if(!hinted){hinted=true;hint.classList.add("off")}};
tv.addEventListener("wheel",e=>{e.preventDefault();used();const b=box();let d=e.deltaY*(e.deltaMode===1?16:1);
if(!e.ctrlKey&&Math.abs(e.deltaX)>Math.abs(e.deltaY)*0.8&&!e.shiftKey){cancelAnimationFrame(anim);tgt=null;cancelAnimationFrame(glideRaf);glideRaf=0;v.x-=e.deltaX;v.y-=e.deltaY;apply();return}
zoomAt(e.clientX-b.left,e.clientY-b.top,Math.exp(-d*(e.ctrlKey?.01:.0016)))},{passive:false});
const pts=new Map();let moved=0,last=null,vel={x:0,y:0},pinch=null,suppress=false;
tv.addEventListener("pointerdown",e=>{if(e.target.closest(".tools,.find"))return;if(e.button>0)return;stop();pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=0;suppress=false;vel={x:0,y:0};last={t:performance.now(),x:e.clientX,y:e.clientY};
if(pts.size===2){const[a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),mx:(a.x+b.x)/2,my:(a.y+b.y)/2}}});
tv.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId),dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
if(moved>6&&!suppress){suppress=true;tv.classList.add("drag");used();try{tv.setPointerCapture(e.pointerId)}catch(_){}}
if(!suppress)return;
if(pts.size===2&&pinch){const[a,b]=[...pts.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2,bb=box();
const k=clampK(v.k*d/pinch.d),wx=(pinch.mx-bb.left-v.x)/v.k,wy=(pinch.my-bb.top-v.y)/v.k;v={k,x:mx-bb.left-wx*k,y:my-bb.top-wy*k};pinch={d,mx,my};apply();return}
v.x+=dx;v.y+=dy;apply();const now=performance.now(),dt=Math.max(1,now-last.t);vel={x:.8*dx/dt*16+.2*vel.x,y:.8*dy/dt*16+.2*vel.y};last={t:now,x:e.clientX,y:e.clientY}});
const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(pts.size)return;tv.classList.remove("drag");
if(suppress&&!reduce&&performance.now()-last.t<80&&Math.hypot(vel.x,vel.y)>1.5){const run=()=>{vel.x*=.93;vel.y*=.93;v.x+=vel.x;v.y+=vel.y;apply();inertia=Math.hypot(vel.x,vel.y)>.3?requestAnimationFrame(run):0};inertia=requestAnimationFrame(run)}};
tv.addEventListener("pointerup",up);tv.addEventListener("pointercancel",up);
svg.addEventListener("click",e=>{if(suppress){e.preventDefault();e.stopPropagation();suppress=false;return}
const n=e.target.closest(".pl");if(n&&far){e.preventDefault();e.stopPropagation();used();fly(n.dataset.id,false)}},true);
svg.addEventListener("dblclick",e=>{if(e.target.closest(".pl"))return;e.preventDefault();const b=box();zoomAt(e.clientX-b.left,e.clientY-b.top,1.9)});
const center=f=>{const b=box();zoomAt(b.width/2,b.height/2,f)};
document.getElementById("zin").onclick=()=>{used();center(1.5)};
document.getElementById("zout").onclick=()=>{used();center(1/1.5)};
document.getElementById("zfit").onclick=()=>to(fit(cur),800);
const vh=document.getElementById("vhome"),va=document.getElementById("vall");if(vh)vh.onclick=()=>{used();to(near(cur),800)};if(va)va.onclick=()=>{used();to(fit(cur),800)};
// keyboard: one tab stop for the whole tree (the archive's own person, or the last name visited); on a name the arrow
// keys move between relatives: up to a parent, down to a child, left and right along the same generation
const pls=[...svg.querySelectorAll(".pl a")];pls.forEach(a=>a.setAttribute("tabindex","-1"));
const r0=svg.querySelector('.pl[data-id="'+(D.focus||D.home[0]||"")+'"]:not(.gone) a')||svg.querySelector(".pl:not(.gone) a");if(r0){rove=r0;pls.forEach(a=>a.setAttribute("tabindex",a===rove?"0":"-1"))}
function goTo(id){const a=svg.querySelector('.pl[data-id="'+id+'"]:not(.gone) a');if(!a)return false;if(rove)rove.setAttribute("tabindex","-1");rove=a;a.setAttribute("tabindex","0");a.focus({preventScroll:true});fly(id,false);return true}
function rowMove(id,dir){const L=D.lay[cur].p,me=L[id];if(!me)return;const row=Object.entries(L).filter(([x,q])=>q[1]===me[1]).sort((a,b)=>a[1][0]-b[1][0]).map(([x])=>x);const i=row.indexOf(id)+dir;if(i>=0&&i<row.length)goTo(row[i])}
tv.addEventListener("keydown",e=>{if(e.target.closest(".find"))return;const pl=e.target.closest&&e.target.closest(".pl");
if(pl&&/^Arrow/.test(e.key)){e.preventDefault();used();const id=pl.dataset.id;
if(e.key==="ArrowUp")(D.par[id]||[]).some(goTo);else if(e.key==="ArrowDown")(D.kid[id]||[]).some(goTo);else rowMove(id,e.key==="ArrowLeft"?-1:1);return}
const m={"+":()=>center(1.4),"=":()=>center(1.4),"-":()=>center(1/1.4),"0":()=>to(fit(cur),700),ArrowLeft:()=>pan(120,0),ArrowRight:()=>pan(-120,0),ArrowUp:()=>pan(0,120),ArrowDown:()=>pan(0,-120)}[e.key];if(m){e.preventDefault();m()}});
function pan(dx,dy){to({k:v.k,x:v.x+dx,y:v.y+dy},260)}
function lineage(id){const s=new Set([id]);for(const[m,dir]of[[D.par,1],[D.kid,1]]){const st=[id];while(st.length){const x=st.pop();for(const y of m[x]||[])if(!s.has(y)){s.add(y);st.push(y)}}}return s}
let hiId=null;
function hi(id){if(id===hiId)return;hiId=id;if(!id){svg.classList.remove("hl");return}const s=lineage(id);svg.classList.add("hl");
for(const[k,n]of nodes)n.classList.toggle("hi",s.has(k));
for(const p of svg.querySelectorAll(".edges.on path[data-p]")){const ps=p.dataset.p.split(" "),cs=p.dataset.c.split(" ");p.classList.toggle("hi",ps.some(x=>s.has(x))&&cs.some(x=>s.has(x)))}}
svg.addEventListener("pointerover",e=>{if(e.pointerType==="touch"||pts.size)return;const n=e.target.closest(".pl");hi(n&&!n.classList.contains("gone")?n.dataset.id:null)});
svg.addEventListener("pointerleave",()=>hi(null));
svg.addEventListener("focusin",e=>{const n=e.target.closest(".pl");if(n){hi(n.dataset.id);const p=D.lay[cur].p[n.dataset.id],b=box();if(p){const sx=v.x+p[0]*v.k,sy=v.y+p[1]*v.k;if(sx<0||sy<0||sx+W*v.k>b.width||sy+H*v.k>b.height)fly(n.dataset.id,false)}}});
svg.addEventListener("focusout",()=>hi(null));
function show(l,first){if(!D.lay[l])l="all";const L=D.lay[l];
for(const a of chips){const on=a.dataset.l===l;a.classList.toggle("on",on);on?a.setAttribute("aria-current","true"):a.removeAttribute("aria-current")}
for(const g of svg.querySelectorAll(".edges"))g.classList.toggle("on",g.dataset.l===l);
for(const[id,n]of nodes){const p=L.p[id],a=n.querySelector("a");
if(p){n.style.transitionDelay=reduce||first?"0s":(Math.min(p[1]/L.h,1)*.22).toFixed(3)+"s";n.style.transform="translate("+p[0]+"px,"+p[1]+"px)";n.classList.remove("gone");n.removeAttribute("aria-hidden");a.setAttribute("tabindex",a===rove?"0":"-1")}
else{n.style.transitionDelay="0s";n.classList.add("gone");n.setAttribute("aria-hidden","true");a.setAttribute("tabindex","-1");if(a===rove)rove=null}}
if(!rove){rove=svg.querySelector(".pl:not(.gone) a");if(rove)rove.setAttribute("tabindex","0")}
cur=l;if(count)count.textContent=L.n+(l==="all"?" on the tree":" in this line");const ic=document.getElementById("icount");if(ic&&L.i!=null)ic.textContent=L.i;
if(!first){history.replaceState(null,"",l==="all"?location.pathname:"?line="+encodeURIComponent(l));to(named(l,fit),1100)}}
for(const a of chips)a.addEventListener("click",e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||document.querySelector(".results"))return;e.preventDefault();hi(null);used();show(a.dataset.l,false)});
function fly(id,pulse){const p=D.lay[cur].p[id];if(!p)return;const b=box(),k=Math.max(v.k,b.width<640?.75:.95);
to({k,x:b.width/2-(p[0]+W/2)*k,y:b.height/2-(p[1]+H/2)*k},900);
if(pulse){const n=nodes.get(id);n.classList.remove("pulse");void n.getBBox();setTimeout(()=>n.classList.add("pulse"),650);setTimeout(()=>n.classList.remove("pulse"),2600)}}
const fold=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/(.)\1+/g,"$1");
const names=Object.entries(D.nm).map(([id,n])=>[id,n[0],n[1],fold(n[0]+" "+id+" "+(n[2]||""))]);
const fi=document.getElementById("find-q"),fl=document.getElementById("find-l");let sel=-1,hits=[];
function list(){const w=fold(fi.value).split(/\s+/).filter(Boolean);hits=w.length?names.filter(n=>w.every(x=>n[3].includes(x))).slice(0,8):[];sel=hits.length?0:-1;
fl.innerHTML="";hits.forEach((h,i)=>{const li=document.createElement("li"),b=document.createElement("button");b.type="button";if(i===sel)b.className="sel";
b.append(h[1]);const s=document.createElement("span");s.textContent=h[2];b.append(s);b.onclick=()=>pick(h[0]);li.append(b);fl.append(li)})}
function pick(id){fi.value="";list();fi.blur();if(!D.lay[cur].p[id]){show("all",false);setTimeout(()=>fly(id,true),1150)}else fly(id,true)}
fi.addEventListener("input",list);
fi.addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(!hits.length)return;sel=(sel+(e.key==="ArrowDown"?1:hits.length-1))%hits.length;[...fl.querySelectorAll("button")].forEach((b,i)=>b.classList.toggle("sel",i===sel))}
else if(e.key==="Enter"){e.preventDefault();if(hits[sel])pick(hits[sel][0])}else if(e.key==="Escape"){fi.value="";list()}});
show(cur,true);v=named(cur,near);apply();
if(!reduce){svg.classList.add("intro");setTimeout(()=>svg.classList.remove("intro"),2600)}
if(D.focus&&D.lay[cur].p[D.focus])setTimeout(()=>fly(D.focus,true),reduce?0:900);
let rt=0;addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{if(!hinted)to(named(cur,near),0)},150)});
})();`;

export async function renderHome(db, q, line = "", focus = "") {
  linkify.dead = await deadLinks(db);
  const [{ results: persons }, { results: rels }, counts, stored] = await Promise.all([
    db.prepare("SELECT * FROM persons").all(),
    db.prepare("SELECT person_a, person_b, type, status FROM relationships").all(),
    db.prepare("SELECT COUNT(*) AS items, MAX(updated_at) AS last FROM items").first(),
    rootSetting(db),
  ]);
  let itemPeople = [];
  try { itemPeople = (await db.prepare("SELECT item_id, person_id FROM item_people").all()).results; } catch (e) { /* none yet */ }
  let context = [];
  try {
    context = (await db.prepare("SELECT kind, title, body, url, date, status, source FROM context ORDER BY kind DESC, title").all()).results;
  } catch (e) { /* table not created yet */ }
  const updated = persons.reduce((m, p) => (p.updated_at > m ? p.updated_at : m), (counts && counts.last) || "");
  const query = String(q || "").slice(0, 80);
  let results = "";
  if (query.trim()) {
    const hits = searchPeople(persons, query);
    const also = searchMentions(persons, query, new Set(hits.map((p) => p.id))).slice(0, 30);
    const g0 = familyGraph(persons, rels), r0 = chooseRoot(g0, stored), rp = r0 ? g0.byId.get(r0) : null;
    const relOf = (p) => { const r = rp && relationTo(g0, r0, p.id); return r && r.text !== "relative" ? `<span class="y">${r.role ? `${esc(r.role)} of ${esc(r.name)}, ${lower(kinWords(rp, r))}` : kinWords(rp, r)}</span>` : ""; };
    results = `<div class="results">` + panel(1, `Results for “${esc(query)}”`, (hits.length
      ? `<ul class="hits">${hits.map((p) => `<li><div class="who">${whoLine(p, relOf(p))}</div></li>`).join("")}</ul>`
      : `<p class="muted">No one is named “${esc(query)}”. Try part of the name or another spelling, or browse <a href="/family/people">People A–Z</a>.</p>`)
      + (also.length ? `<h3 class="label">Mentioned in the research notes of</h3><ul class="hits">${also.map((p) => `<li><div class="who">${whoLine(p, relOf(p))}</div></li>`).join("")}</ul>` : ""),
      `${hits.length} found`) + `</div>`;
  }
  // people with at least one recorded link are drawn on the tree; the rest are listed under it
  const linkedAll = new Set(rels.flatMap((r) => [r.person_a, r.person_b]));
  const onTree = persons.filter((p) => linkedAll.has(p.id) || p.id === stored).length;
  const head = `<div class="tree-head"><div><p class="eyebrow">The family archive · four lines</p><h1>The Family Tree</h1></div>`
    + `<p class="lede">${persons.length} ${persons.length === 1 ? "person" : "people"} (<span id="count">${onTree} on the tree</span>) · <span id="icount">${(counts && counts.items) || 0}</span> photos, documents and clippings · updated ${esc(longDate(day(updated)))}</p></div>`;
  if (!persons.length) {
    return shell({ title: "Family archive", body: head + results + panel(2, "Tree", `<p class="muted">No one has been added yet.</p>`), q: query, wide: true });
  }

  const linkedIds = new Set(rels.flatMap((r) => [r.person_a, r.person_b]));
  const apart = persons.filter((p) => !linkedIds.has(p.id) && p.id !== stored).sort(byBirth);
  const view = buildTreeView(persons.filter((p) => !apart.includes(p)), rels, stored);
  const sel = view.layouts[line] && line !== "all" ? line : "all";
  const L = view.layouts[sel];
  const byId = view.g.byId;
  // photos, documents and clippings that show someone in a line
  const itemsIn = (pos) => new Set(itemPeople.filter((x) => pos.has(x.person_id)).map((x) => x.item_id)).size;
  const chips = `<nav class="lines" aria-label="Family lines">`
    + `<a href="/family/" data-l="all"${sel === "all" ? ' class="on" aria-current="true"' : ""}><span class="s"><i class="dot dall"></i>Whole family</span><small>Everyone · ${persons.length}</small></a>`
    + view.lines.map((l, i) => `<a href="/family/?line=${esc(l.key)}" data-l="${esc(l.key)}"${sel === l.key ? ' class="on" aria-current="true"' : ""}>`
      + `<span class="s"><i class="dot d${i}"></i>${esc(l.surname)}</span><small>${esc(firstWord(l.given))}’s line · ${l.members.size}</small></a>`).join("")
    + `</nav>`;

  // every person is drawn once; people outside the chosen line wait (hidden) at their place in the whole tree
  const allPos = view.layouts.all.pos;
  let plaques = "";
  for (const p of [...persons].filter((x) => !apart.includes(x)).sort((a, b) => a.id.localeCompare(b.id))) {
    const here = L.pos.get(p.id), pos = here || allPos.get(p.id);
    const cls = [view.lineOf(p.id), p.status === "confirmed" ? "" : "unc", p.id === view.root ? "me" : "", here ? "" : "gone"].filter(Boolean).join(" ");
    plaques += plaque(p, pos, cls, Math.round(((L.gen.get(p.id) ?? 0) * 90)));
  }
  const tops = view.lines.map((l) => ({ ...l, top: new Set([l.gp, ...ancestorsOf(view.g, l.gp)]) }));
  const edges = Object.entries(view.layouts).map(([k, lay]) => edgesSvg(k, lay, k === sel, k === "all" ? tops : tops.filter((l) => l.key === k))).join("");
  const data = {
    box: [BOX.w, BOX.h], sel, focus: byId.has(focus) ? focus : null,
    // the opening view: the archive's own person with their siblings, parents and grandparents
    home: view.root ? [...new Set([view.root, ...view.g.sibsOf(view.root), ...view.g.parentsOf(view.root),
      ...view.g.parentsOf(view.root).flatMap((x) => [...view.g.parentsOf(x)])])] : [],
    lay: Object.fromEntries(Object.entries(view.layouts).map(([k, lay]) => [k, { w: lay.width, h: lay.height, n: lay.pos.size, i: k === "all" ? (counts && counts.items) || 0 : itemsIn(lay.pos), p: Object.fromEntries([...lay.pos].map(([id, q]) => [id, [q.x, q.y]])) }])),
    par: Object.fromEntries(persons.map((p) => [p.id, view.g.parentsOf(p.id)]).filter((x) => x[1].length)),
    kid: Object.fromEntries(persons.map((p) => [p.id, view.g.kidsOf(p.id)]).filter((x) => x[1].length)),
    nm: Object.fromEntries(persons.filter((p) => !apart.includes(p)).map((p) => [p.id, [displayName(p), years(p), otherNames(p)]])),
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const rootP = view.root ? view.g.byId.get(view.root) : null;
  const views = rootP ? `<div class="views"><button type="button" id="vhome">Start with ${esc(nick(rootP))}</button><button type="button" id="vall">Whole tree</button></div>` : "";
  const finder = `<div class="find"><input id="find-q" type="search" placeholder="Find someone on the tree" aria-label="Find someone on the tree" autocomplete="off" enterkeyhint="go"><ul id="find-l"></ul></div>`;
  const tree = finder + `<div class="tree-wrap">${views}<section class="tv" id="tv" tabindex="0" aria-label="Family tree. Drag to move, pinch or scroll to zoom, press a name to open it. With a keyboard, tab to a name, then use the arrow keys to move to parents, children and the same generation.">`
    + `<svg id="tree" xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" role="group" aria-label="Family tree">`
    + `<g id="cam">${edges}${plaques}</g></svg>`
    + `<div class="tools"><button type="button" id="zin" aria-label="Zoom in">${ZOOM_ICONS.in}</button><button type="button" id="zout" aria-label="Zoom out">${ZOOM_ICONS.out}</button><button type="button" id="zfit" aria-label="Show the whole tree">${ZOOM_ICONS.fit}</button></div>`
    + `<p class="hint" id="hint"><span class="hov">Drag to move · scroll to zoom · click a name to open it</span><span class="tch">Tap a name to open it · use + and − to zoom</span></p></section></div>`
    + `<div class="key"><span><i></i>Confirmed</span><span><i class="u"></i>Not yet confirmed: not proven by a record yet</span>${byId.get(view.root) ? `<span><i class="r"></i>${esc(nick(byId.get(view.root)))}</span>` : ""}<span class="hov">Point at a name to see their direct line</span><span class="tch">Tap a name to open their page · drag with one finger to move</span><span>Zoomed out, colours show the four family lines</span></div>`;
  const general = context.length ? `<section class="ctx" aria-labelledby="ctx-h"><h2 id="ctx-h" class="label">Research notes and links</h2>`
    + `<p class="note">Not tied to one person.</p>`
    + context.map((c) => c.kind === "note"
      ? `<details><summary><span>${esc(c.title)}</span>${badge(c.status)}</summary><p class="cb">${linkify(c.body)}</p>`
        + (c.date || plainSource(c.source) ? `<p class="note">${c.date ? `${esc(c.date)}${plainSource(c.source) ? " · " : ""}` : ""}${plainSource(c.source) ? `Source: ${linkify(plainSource(c.source))}` : ""}</p>` : "") + `</details>`
      : `<div class="cl"><a href="${esc(c.url)}" rel="noopener noreferrer nofollow" target="_blank">${esc(c.title)}</a> ${badge(c.status)}`
        + `<p class="note">${c.date ? `${esc(c.date)} · ` : ""}${esc(c.source)}</p></div>`).join("") + `</section>`
    : "";
  const apartHtml = apart.length ? `<section class="ctx" aria-labelledby="apart-h"><h2 id="apart-h" class="label">Not yet connected to the tree</h2>`
    + `<p class="note">These people are in the archive, but no family link is recorded for them yet.</p><ul class="hits">${apart.map((p) => `<li><div class="who">${whoLine(p)}</div></li>`).join("")}</ul></section>` : "";
  const body = `<style>${TREE_CSS}</style>` + results + head + chips + tree + apartHtml + general;
  const script = `<script type="application/json" id="tree-data">${json}</script><script>${TREE_JS}</script>`;
  return shell({ title: query ? `Search: ${query}` : "Family tree", body, q: query, wide: true, script });
}

// a person's name and years, with an Unconfirmed badge when their record is unconfirmed
function whoLine(p, extra = "", withBadge = true) {
  const y = years(p);
  // name and years first; how they're related and the record's status on a line of their own, always in that order
  const sub = `${extra}${withBadge && p.status !== "confirmed" ? badge(p.status) : ""}`;
  return `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>${y ? `<span class="y">${esc(y)}</span>` : ""}${sub ? `<span class="w2">${sub}</span>` : ""}`;
}

// spelling variants fold together: accents dropped, doubled letters single ("Mosses" finds "Moses")
const vfold = (s) => fold(s).replace(/(.)\1+/g, "$1");
// other spellings and name notes recorded in a deceased person's text
export function otherNames(p) {
  if (p.is_living || !p.bio) return "";
  const v = parseBio(p.bio).vitals;
  return [v["Other spellings"], v["Name note"]].filter(Boolean).join(" ");
}
export function searchPeople(persons, q) {
  const words = vfold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return persons.filter((p) => {
    const hay = vfold([displayName(p), p.given_name, p.maiden_name, p.married_name, p.id, otherNames(p)].join(" ").replace(/[()"“”]/g, " "));
    return words.every((w) => hay.includes(w));
  }).sort(byBirth);
}
// people whose research text mentions every word (for record spellings such as "Haech" or "Ullrich")
export function searchMentions(persons, q, except = new Set()) {
  const words = vfold(q).split(/\s+/).filter((w) => w.length > 2);
  if (!words.length) return [];
  return persons.filter((p) => !except.has(p.id) && !p.is_living && p.bio && words.every((w) => vfold(p.bio).includes(w))).sort(byBirth);
}

/* ---------- person page ---------- */

/* ---------- person page ---------- */

const PERSON_CSS = `
main{max-width:1080px}
.hero{padding:4px 0 40px}
.hero .eyebrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
.hero .eyebrow .dot{width:8px;height:8px}
.hero .name{font-size:clamp(46px,8.4vw,108px);line-height:.94;letter-spacing:-.035em;margin:18px 0 16px;font-weight:500}
.hero .aka{font:italic 400 clamp(19px,2.2vw,24px)/1.3 var(--serif);color:var(--ink2);margin:0 0 8px}
.hero .span{font:300 clamp(26px,3.6vw,40px)/1.1 var(--serif);margin:0;font-variant-numeric:lining-nums;letter-spacing:-.01em}
.hero .rel{margin:26px 0 0;display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:12px 18px;border:1px solid var(--ink);font:400 20px/1.45 var(--serif);max-width:40em}
.hero .rel a{text-decoration-color:var(--line2)}
.hero.pic{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,320px);gap:56px;align-items:end}
.portrait{display:block;margin:0}
.portrait .im{display:block;aspect-ratio:4/5;overflow:hidden;background:var(--soft)}
.portrait img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .8s var(--ease)}
.portrait .im:hover img{transform:scale(1.03)}
.portrait figcaption{margin-top:10px;font-size:15px;line-height:1.45;color:var(--ink3)}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));margin:0 0 72px;border-top:1px solid var(--ink)}
.facts>div{padding:18px 24px 22px 0;border-bottom:1px solid var(--line)}
.facts dt{font:600 16px/1.4 var(--sans);color:var(--ink2)}
.facts dd{margin:8px 0 0;font:400 21px/1.35 var(--serif);overflow-wrap:anywhere}
.facts dd .b{margin-top:4px}
.unc-note{font-size:16px;color:var(--ink2);margin:0 0 8px;max-width:60ch}
.story{margin:0 0 80px}
#records{scroll-margin-top:76px}
.story .stand{font:400 clamp(22px,2.7vw,30px)/1.45 var(--serif);max-width:32em;margin:0 0 28px;letter-spacing:-.01em}
.story .tell{font:400 20px/1.7 var(--serif);max-width:36em;margin:0 0 20px;overflow-wrap:anywhere}
.story .how{margin:26px 0 0;font-size:15px;line-height:1.6;color:var(--ink3);max-width:60ch}
.story .how a{display:inline-block;padding:4px 0}
.docs{margin:0 0 72px}
.docs .hd{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 16px;margin:0 0 18px}
.docs h2{margin:0;font:500 clamp(24px,3vw,32px)/1.2 var(--serif);letter-spacing:-.01em}
.docs .hd span{font-size:15px;color:var(--ink3)}
.wall{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px 24px}
.docs .tile .im{aspect-ratio:1/1;padding:14px;border:1px solid var(--line)}
.docs .tile img{object-fit:contain}
.docs .tile:hover img{transform:scale(1.02)}
.docs .tile.lead{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:28px;align-items:end}
.docs .tile.lead .im{aspect-ratio:auto;height:min(56vh,480px)}
.docs .tile.lead .t{font-size:24px;line-height:1.3}
.docs .cap{display:block;margin-top:8px;font:400 16px/1.55 var(--sans);color:var(--ink2)}
.docs .open{display:inline-flex;align-items:center;min-height:44px;margin-top:6px;font:600 16px var(--sans);text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:4px}
.docs details{margin-top:28px}
.docs summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border:1px solid var(--ink);font:600 16px var(--sans)}
.docs summary::-webkit-details-marker{display:none}
.docs details[open]>summary{margin-bottom:28px}
.pl{list-style:none;margin:0;padding:0}
.pl li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6px 40px;padding:20px 0;border-bottom:1px solid var(--line)}
.pl li:last-child{border-bottom:0}
.pl h3{margin:0 0 6px;font:500 21px/1.3 var(--serif)}
.pl p{margin:0;font-size:17px;line-height:1.6;color:var(--ink2)}
.pl .now b{font-weight:600;color:var(--ink)}
.story .stand::first-letter{float:left;font-size:3.3em;line-height:.82;padding:6px 12px 0 0;font-weight:500}
.story .more{font:400 19px/1.75 var(--serif);max-width:38em;margin:0;color:var(--ink2);overflow-wrap:anywhere}
.ev{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:10px 40px;padding:24px 0;border-bottom:1px solid var(--line)}
.ev:last-child{border-bottom:0}
.ev h3{margin:0 0 10px;font:500 19px/1.3 var(--serif)}
.ev p{margin:0;max-width:66ch;font-size:17px;line-height:1.75;color:var(--ink2);overflow-wrap:anywhere}
.see{display:flex;flex-wrap:wrap;gap:0 24px;margin:10px 0 0}.see a{display:inline-flex;align-items:center;min-height:44px;font:600 16px var(--sans)}
:is(.ev,.story) .more-notes summary{cursor:pointer;margin:12px 0 0;font:600 16px/1.4 var(--sans);min-height:44px;display:flex;align-items:center}
:is(.ev,.story) .more-notes p{margin-top:8px}
.story .more-notes>.more{margin-top:16px}
:is(.ev,.story) .more-notes summary{list-style:none;gap:10px;text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:4px}
:is(.ev,.story) .more-notes summary::-webkit-details-marker{display:none}
:is(.ev,.story) .more-notes summary::before{content:"+";display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:1px solid var(--ink);font:500 18px/1 var(--sans);text-decoration:none}
:is(.ev,.story) .more-notes[open]>summary::before{content:"−"}
:is(.ev,.story) .cites{margin:8px 0 0;padding-left:1.2em;max-width:66ch;font-size:16px;line-height:1.65;color:var(--ink2);overflow-wrap:anywhere}:is(.ev,.story) .cites li{margin:0 0 6px}
.hero .rel .sep{color:var(--ink3)}
.muted{color:var(--ink3)}
.fam{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px 48px}
.fam h3{margin:0 0 4px}
.fam ul{list-style:none;margin:0 0 20px;padding:0}
.fam li{padding:14px 0;border-bottom:1px solid var(--line)}
.fam li:last-child{border-bottom:0}
.pc{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;text-decoration:none;min-height:30px}
.pc .pn{font:500 21px/1.25 var(--serif)}
.pc:hover .pn{text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:1px}
.pc .py{font-size:16px;color:var(--ink3);font-variant-numeric:tabular-nums}
.fam .why{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:6px;font-size:15px;color:var(--ink3);overflow-wrap:anywhere}
.notes details{border-bottom:1px solid var(--line)}
.notes details:last-child{border-bottom:0}
.notes summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:20px;min-height:60px;padding:12px 0;font:500 19px/1.35 var(--serif)}
.notes summary::-webkit-details-marker{display:none}
.notes summary::after{content:"";flex:none;width:12px;height:12px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg) translateY(-3px);transition:transform .35s var(--ease)}
.notes details[open] summary::after{transform:rotate(-135deg) translateY(-3px)}
.notes details p{margin:0 0 22px;max-width:66ch;font-size:17px;line-height:1.75;color:var(--ink2);white-space:pre-line;overflow-wrap:anywhere}
ol.src{margin:0;padding:0;list-style:none;counter-reset:s;columns:2 340px;column-gap:48px}
ol.src li{counter-increment:s;break-inside:avoid;display:grid;grid-template-columns:2.4em minmax(0,1fr);padding:10px 0;border-bottom:1px solid var(--line);font-size:15px;line-height:1.55;color:var(--ink2);overflow-wrap:anywhere}
ol.src li::before{content:counter(s,decimal-leading-zero);font:600 15px/1.6 var(--sans);color:var(--ink3)}
.living{font:italic 400 19px var(--serif);color:var(--ink2);margin:0 0 64px}
.colophon{margin-top:24px;color:var(--ink3);font-size:14px;overflow-wrap:anywhere}
@media (max-width:640px){
.hero{padding-bottom:28px}
.hero.pic{grid-template-columns:1fr;gap:22px}
.hero.pic .portrait{order:-1;width:min(64%,260px)}
.facts{grid-template-columns:1fr 1fr;column-gap:18px}
.facts>div{padding:14px 0 16px}
.facts dd{font-size:19px}
.ev,.pl li{grid-template-columns:1fr;gap:4px}
.pl li{gap:8px}
.docs{margin-bottom:52px}
.wall{grid-template-columns:1fr 1fr;gap:24px 14px}
.docs .tile .im{padding:8px}
.docs .tile.lead{grid-template-columns:1fr;gap:12px}
.docs .tile.lead .im{height:min(62vh,420px)}
.docs .tile.lead .t{font-size:21px}
.story .tell{font-size:19px}
.story .stand::first-letter{font-size:3em}
}
`;

// web addresses inside text become links (escaped first, so nothing in the text can become markup)
export function linkify(t) {
  return esc(t).replace(/https?:\/\/[^\s<>"']+[^\s<>"'.,;:)\]]\)?/g, (u) => {
    // a ")" belongs to the address only when the address opened one: "…Regiment_(Union)" yes, "(see https://x.org)" no
    if (u.endsWith(")") && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) return linkify.a(u.slice(0, -1)) + ")";
    return linkify.a(u);
  });
}
// the link text is the site's name ("familysearch.org"), so a paragraph reads as words, not addresses
linkify.a = (u) => {
  const raw = u.replace(/&amp;/g, "&"), host = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(raw);
  const dead = linkify.dead.has(raw) ? ` <span class="dead">link may be dead</span>` : "";
  return `<a href="${u}" rel="noopener noreferrer nofollow" target="_blank" title="${u}">${esc(host ? host[1] : u)}</a>${dead}`;
};
// addresses the daily link check has marked dead (worker/family-links.js); set at the start of each page
linkify.dead = new Set();

const VITAL = /^(Born|Died|Buried|Religion|Religion and occupation|Other spellings|Name note): /;

// The importer stores a person's story with its research in one text: the life story first, then the recorded
// wording of birth, death and burial, then labelled sections ("Label (Confirmed): text"), research notes and the
// source list. Pull those apart so the page can show each in its own place; anything else stays plain text.
export function parseBio(bio) {
  const out = { lede: "", vitals: {}, events: [], research: [], sources: [], other: [] };
  const paras = String(bio || "").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  paras.forEach((p, i) => {
    const lines = p.split("\n");
    if (/^Sources:$/.test(lines[0])) {
      out.sources.push(...lines.slice(1).map((l) => l.replace(/^- /, "").trim()).filter(Boolean));
    } else if (lines[0].startsWith("Research note: ")) {
      const h = lines[0].slice(15), m = /^(.*?)(?: \((Confirmed|Unconfirmed)\))?$/.exec(h);
      out.research.push({ title: m[1], conf: m[2] || "", text: lines.slice(1).join("\n") });
    } else if (lines.every((l) => VITAL.test(l))) {
      for (const l of lines) { const m = /^([^:]+): (.*)$/.exec(l); out.vitals[m[1]] = m[2]; }
    } else if (i === 0) {
      out.lede = p;
    } else {
      const m = /^([^:\n]{2,90}?)(?: \((Confirmed|Unconfirmed)\))?: ([\s\S]+)$/.exec(p);
      if (m && !/^https?$/i.test(m[1])) out.events.push({ label: m[1].replace(/^Note$/, "Note"), conf: m[2] || "", text: m[3] });
      else out.other.push(p);
    }
  });
  return out;
}

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
// "great-" steps: 0 → "", 1 → "great-", 2 → "great-great-", 3 → "3rd great-", …
const greats = (n) => (n <= 0 ? "" : n === 1 ? "great-" : n === 2 ? "great-great-" : `${ordinal(n)} great-`);
// a word by recorded sex: male, female, or the neutral word when the export records none
const bySex = (p, m, f, n) => (p && p.sex === "male" ? m : p && p.sex === "female" ? f : n);
const TIMES = ["", "once", "twice"];

// A link marked unconfirmed is in doubt. Between two living people it is not: their records are kept off the site on
// purpose, so the mark there says nothing about the family.
const inDoubt = (g, type, a, b) => !!g.statusOf && g.statusOf(type, a, b) === "unconfirmed"
  && !((g.byId.get(a) || {}).is_living && (g.byId.get(b) || {}).is_living);

// one person's ancestors with how many generations up each is (the person themself at 0); `sure` follows only the
// parent links that are not in doubt
function upward(g, id, sure = false) {
  const depth = new Map([[id, 0]]), queue = [id];
  while (queue.length) {
    const x = queue.shift();
    for (const p of g.parentsOf(x)) if (!depth.has(p) && !(sure && inDoubt(g, "parent", p, x))) { depth.set(p, depth.get(x) + 1); queue.push(p); }
  }
  return depth;
}

// kinship by blood: the plain word for how `id` is related to `root`, or null when they share no ancestor
function bloodTerm(g, root, id, up = upward(g, root)) {
  const mine = upward(g, id);
  let best = null;
  for (const [a, d2] of mine) if (up.has(a)) {
    const d1 = up.get(a);
    if (!best || d1 + d2 < best[0] + best[1] || (d1 + d2 === best[0] + best[1] && d1 < best[0])) best = [d1, d2];
  }
  // a sibling link with no parent recorded counts like a shared parent
  if (!best) for (const s of g.sibsOf(id)) if (up.has(s)) { const d = up.get(s); if (!best || d + 1 < best[0]) best = [d + 1, 1]; }
  if (!best) return null;
  const p = g.byId.get(id), [d1, d2] = best;
  if (d1 === 0 && d2 === 0) return null;
  if (d2 === 0) return greats(d1 - 2) + (d1 === 1 ? bySex(p, "father", "mother", "parent") : bySex(p, "grandfather", "grandmother", "grandparent"));
  if (d1 === 0) return greats(d2 - 2) + (d2 === 1 ? bySex(p, "son", "daughter", "child") : bySex(p, "grandson", "granddaughter", "grandchild"));
  if (d1 === 1 && d2 === 1) {
    const shared = g.parentsOf(root).filter((x) => g.parentsOf(id).includes(x)).length;
    const half = shared === 1 && g.parentsOf(root).length === 2 && g.parentsOf(id).length === 2 ? "half-" : "";
    return half + bySex(p, "brother", "sister", "sibling");
  }
  if (d2 === 1) return greats(d1 - 2) + bySex(p, "uncle", "aunt", "aunt or uncle");
  if (d1 === 1) return greats(d2 - 2) + bySex(p, "nephew", "niece", "nephew or niece");
  const removed = Math.abs(d1 - d2);
  return `${ordinal(Math.min(d1, d2) - 1)} cousin${removed ? ` ${TIMES[removed] || removed + " times"} removed` : ""}`;
}

// Does the blood tie hang on a link still in doubt? No, when some shared ancestor is reached by sure links on both
// sides over the same number of steps; and for a sibling link standing in for unknown parents, when that link is sure.
function bloodInDoubt(g, root, id) {
  const steps = (up, mine) => Math.min(...[...mine].filter(([a]) => up.has(a)).map(([a, d]) => d + up.get(a)));
  const all = steps(upward(g, root), upward(g, id)), sure = upward(g, root, true);
  if (all !== Infinity) return steps(sure, upward(g, id, true)) !== all;
  return !g.sibsOf(id).some((s) => sure.has(s) && !inDoubt(g, "sibling", s, id));
}

// "Nathan’s great-grandfather", or "Possibly Nathan’s 3rd great-grandfather" when a link on the way is in doubt
const lower = (s) => s.replace(/^Possibly /, "possibly ");
const kinWords = (root, r) => `${r.unc ? "Possibly " : ""}${esc(nick(root))}’s ${esc(r.text)}`;

// How someone is related to the archive's own person, in plain kinship words. By blood first; otherwise through
// a marriage (step-ancestors, and the husband or wife of a relative); otherwise "relative" if the two are connected
// at all. `unc` is set when the tie runs through a link still in doubt. Returns null for the root person and for people with no connection.
export function relationTo(g, root, id) {
  if (!root || !id || id === root || !g.byId.has(root) || !g.byId.has(id)) return null;
  const up = upward(g, root), p = g.byId.get(id);
  const blood = bloodTerm(g, root, id, up);
  const mark = (r, unc) => (unc ? { ...r, unc: true } : r);
  if (blood) return mark({ text: blood }, bloodInDoubt(g, root, id));
  if (g.spousesOf(root).includes(id)) return { text: bySex(p, "husband", "wife", "spouse") };
  // married to one of the root's ancestors without being recorded as that line's parent: a step-ancestor
  const anc = g.spousesOf(id).filter((x) => up.has(x)).sort((a, b) => up.get(a) - up.get(b))[0];
  if (anc) {
    const d = up.get(anc);
    return mark({ text: "step-" + greats(d - 2) + (d === 1 ? bySex(p, "father", "mother", "parent") : bySex(p, "grandfather", "grandmother", "grandparent")) },
      bloodInDoubt(g, root, anc) || inDoubt(g, "spouse", id, anc));
  }
  // the husband or wife of a blood relative
  for (const sp of g.spousesOf(id)) {
    const t = bloodTerm(g, root, sp, up);
    if (t) return mark({ text: t, who: sp, name: displayName(g.byId.get(sp)), role: bySex(p, "Husband", "Wife", "Spouse") }, bloodInDoubt(g, root, sp));
  }
  // anyone else connected through the recorded links
  const seen = new Set([root]), stack = [root];
  while (stack.length) {
    const x = stack.pop();
    for (const y of [...g.parentsOf(x), ...g.kidsOf(x), ...g.spousesOf(x), ...g.sibsOf(x)]) {
      if (y === id) return { text: "relative" };
      if (!seen.has(y)) { seen.add(y); stack.push(y); }
    }
  }
  return null;
}

// the common ancestor behind a blood relation: { a, d1, d2 } (generations up from the root and from the person)
function commonAncestor(g, root, id, up) {
  const mine = upward(g, id);
  let best = null;
  for (const [a, d2] of mine) if (up.has(a)) {
    const d1 = up.get(a);
    if (!best || d1 + d2 < best.d1 + best.d2 || (d1 + d2 === best.d1 + best.d2 && d1 < best.d1)) best = { a, d1, d2 };
  }
  return best;
}
const ROLE = {
  parent: (p) => bySex(p, "Father", "Mother", "Parent"), child: (p) => bySex(p, "Son", "Daughter", "Child"),
  spouse: (p) => bySex(p, "Husband", "Wife", "Spouse"), sibling: (p) => bySex(p, "Brother", "Sister", "Sibling"),
};
// The short chain behind a relationship, through one person who is closer to the root:
// "Brother of Al Alder, Jo’s grandfather". Returns { role, who, term, unc } or null.
export function relationChain(g, root, id) {
  if (!root || !id || id === root || !g.byId.has(id)) return null;
  const up = upward(g, root), p = g.byId.get(id);
  if (up.has(id)) return null; // a direct ancestor needs no chain
  // a person's own kinship word; someone related only by marriage has none of their own
  const kinOf = (x) => { const r = x === root ? null : relationTo(g, root, x); return r && !r.role && r.text !== "relative" ? r : null; };
  const termOf = (x) => (kinOf(x) || {}).text || null;
  const link = (role, who, type, a, b) => ({ role, who, term: termOf(who), ...(kinOf(who) && kinOf(who).unc ? { termUnc: true } : {}), unc: g.statusOf && g.statusOf(type, a, b) === "unconfirmed" });
  const c = commonAncestor(g, root, id, up);
  if (c && c.d1 > 0 && c.d2 > 0) {
    const lineKid = [...up].find(([x, d]) => d === c.d1 - 1 && g.parentsOf(x).includes(c.a));
    const L = lineKid && lineKid[0];
    if (c.d2 === 1 && L && L !== root) return link(ROLE.sibling(p), L, "parent", c.a, id);
    if (c.d2 === 2 && L && L !== root) {
      const mid = g.parentsOf(id).find((x) => g.parentsOf(x).includes(c.a));
      return link(bySex(p, "Nephew", "Niece", "Nephew or niece"), L, "parent", mid || c.a, id);
    }
    if (c.d2 >= 2) return { role: greats(c.d2 - 2).replace(/^g/, "G") + (c.d2 === 2 ? bySex(p, "Grandson", "Granddaughter", "Grandchild") : bySex(p, "grandson", "granddaughter", "grandchild")), who: c.a, term: termOf(c.a), ...(kinOf(c.a) && kinOf(c.a).unc ? { termUnc: true } : {}), unc: false };
  }
  // married to a relative: "Wife of …, Jo’s 3rd great-grandfather"
  const sp = g.spousesOf(id).map((x) => [x, relationTo(g, root, x)]).filter(([x, r]) => r && r.text !== "relative" && !r.role)
    .sort((a, b) => (up.has(b[0]) ? 1 : 0) - (up.has(a[0]) ? 1 : 0))[0];
  if (sp) return link(ROLE.spouse(p), sp[0], "spouse", id, sp[0]);
  // anyone else: the recorded link to the closest neighbour who has a relationship of their own
  for (const [type, list, rec] of [["parent", g.kidsOf(id), (x) => ["parent", id, x]], ["child", g.parentsOf(id), (x) => ["parent", x, id]],
    ["spouse", g.spousesOf(id), (x) => ["spouse", id, x]], ["sibling", g.sibsOf(id), (x) => ["sibling", id, x]]]) {
    for (const x of list) {
      if (x === root || termOf(x)) return link(ROLE[type](p), x, ...rec(x));
    }
  }
  for (const [type, list, rec] of [["parent", g.kidsOf(id), (x) => ["parent", id, x]], ["child", g.parentsOf(id), (x) => ["parent", x, id]],
    ["spouse", g.spousesOf(id), (x) => ["spouse", id, x]], ["sibling", g.sibsOf(id), (x) => ["sibling", id, x]]]) {
    if (list.length) return link(ROLE[type](p), list[0], ...rec(list[0]));
  }
  return null;
}

const nick = (p) => { const m = /["“]([^"”]+)["”]/.exec(p.given_name || ""); return m ? m[1] : firstWord(p.given_name); };
const short = (t, n = 64) => (t && t.length <= n ? t : null);
// "15 May 1908 – 2 November 1982 (Confirmed)" → ["15 May 1908 – 2 November 1982", "Confirmed"]; repeated marks fold into one
const stripConf = (t) => {
  let s = String(t || "").trim(), c = "";
  // trailing marks: "(Unconfirmed)", "(Confirmed) (Confirmed)", "(Unconfirmed as a vital date)"
  for (let m; (m = /^(.*?)\s*\((Confirmed|Unconfirmed)\b[^()]*\)$/.exec(s));) { s = m[1]; c = c === "Unconfirmed" ? c : m[2]; }
  // a line that is only a mark, such as "Dates Unconfirmed", carries no date
  const only = /^(?:dates?\s+)?(Confirmed|Unconfirmed)$/i.exec(s);
  if (only) return ["", only[1][0].toUpperCase() + only[1].slice(1).toLowerCase()];
  const lead = /^(Confirmed|Unconfirmed):?\s+(.+)$/.exec(s);
  if (lead) { s = lead[2]; c = c === "Confirmed" && lead[1] === "Unconfirmed" ? "Unconfirmed" : c || lead[1]; }
  return [s, c];
};
// the export writes a life span on its "Born" line; split it at the dash (or ", to ") into birth and death wording
const splitSpan = (t) => { const m = /^(.+?)(?: – |, to )(.+)$/.exec(t); return m ? [m[1].trim(), m[2].trim()] : [t, ""]; };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// a stored date (YYYY, YYYY-MM or YYYY-MM-DD) in words: "1886-03-26" → "26 March 1886"
const longDate = (d) => { const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(d || "")); if (!m) return d || ""; return [m[3] ? +m[3] : "", m[2] ? MONTHS[+m[2] - 1] : "", m[1]].filter(Boolean).join(" "); };
// a value and its record label, shown once as the standard Unconfirmed badge
const withMark = (t, c) => (t ? { v: String(t).replace(/^(Born|Died|Buried)\s+/i, ""), unc: c === "Unconfirmed" } : null);

// A3: when the badge already says Confirmed or Unconfirmed, the text does not start with the same word.
// D4: a long entry shows its opening and folds the rest behind "Read the research notes".
// Record citations in brackets ("(Confirmed, a compiled Social Security NUMIDENT and Death Master File index …)") are
// hard going for a family reader. They move, word for word, into a "Where this comes from" fold under the entry. A
// bracket that carries a label different from the entry's own badge leaves that label behind in the sentence, so an
// Unconfirmed detail inside a Confirmed entry (or the reverse) still reads as such.
const CITE = /^\((?:Confirmed|Unconfirmed)\b|\b(?:index|indexed|NUMIDENT|Death Master|entry|census|certificate|register|record|registry|page|film|FamilySearch|Find a Grave|obituary|newspaper|https?:\/\/|[a-z0-9-]+\.(?:org|gov|com|net))\b/i;
export function splitCites(t, conf = "") {
  let main = "", depth = 0, start = -1;
  const cites = [];
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === "(") { if (depth === 0) start = i; depth++; continue; }
    if (ch === ")" && depth > 0) {
      depth--;
      if (depth === 0) {
        const grp = t.slice(start, i + 1);
        if (grp.length > 24 && CITE.test(grp)) {
          cites.push(grp.slice(1, -1).trim());
          const lab = /^\((Confirmed|Unconfirmed)\b/i.exec(grp);
          main = main.replace(/\s+$/, "");
          if (lab && lab[1].toLowerCase() !== String(conf).toLowerCase()) main += ` (${lab[1][0].toUpperCase()}${lab[1].slice(1).toLowerCase()})`;
        } else main += grp;
      }
      continue;
    }
    if (depth === 0) main += ch;
  }
  if (depth > 0) main += t.slice(start); // an unclosed bracket stays as written
  main = main.replace(/\s+([.,;:])/g, "$1").replace(/([A-Za-z])\.([.,;])/g, "$1$2").replace(/ {2,}/g, " ").trim();
  return main.length >= 20 && cites.length ? { main, cites } : { main: t, cites: [] };
}

// Sentences about how the research was done ("… have now been read", "… are not given here", "returned HTTP 500")
// are for the researcher, not the family. They move, word for word, into the same "Where this comes from" fold.
// the first sentence, not stopping at an initial or a short title such as "St."
const FIRST = /^[\s\S]*?(?<!\b(?:[A-Z]|No|St|Mr|Mrs|Dr|Rev|Jr|Sr|Co))[.!?](?=\s|$)/;
const PROCESS = /\b(?:not given here|not listed here|not stated on this page|already on this Page|ha(?:s|ve) now been read|returned (?:a bot-check|HTTP \d+|an error)|kitodo|this pass|could not be opened from this environment|remains deferred|research log|Sprint \d+|(?:Evidence|question|decision) for Nathan|(?:until|pending) (?:Nathan|he) decides|while Nathan decides|Nathan['’]s (?:merge )?(?:question|decision|go-ahead)|second researcher|HTTP [45]\d\d|bot[- ](?:wall|check))\b|\bmedia\/[a-z-]+\//i;
const SENT = /(?<=(?<!\b(?:St|Ste|Mt|Ft|Dr|Mr|Mrs|Ms|Jr|Sr|Rev|Co|No|Nr|Bros|Capt|Sgt|Lt|Gen|Prof|Jno|Wm|geb|verh|verw|ca|abt|[A-Z]))[.!?][”"’)]?)\s+(?=[A-Z“"(])/;
// a heading keeps what the entry is, without the researcher's names for their own working rounds
export const plainLabel = (t) => String(t || "").replace(/^Sprint \d+\s+/i, "Research ").replace(/,?\s*\bSprint \d+\b/gi, "").replace(/\(\s*[;,]?\s*\)/g, "")
  .replace(/\(\s*[;,]\s*/g, "(").replace(/\bhelper (reading|review)\b/gi, (m, w) => (/second/i.test(t) ? w : `second ${w}`)).replace(/\s{2,}/g, " ").trim();
export function splitNotes(t) {
  const parts = String(t || "").split(SENT), keep = [], notes = [];
  for (const x of parts) (PROCESS.test(x) ? notes : keep).push(x);
  const main = keep.join(" ").trim();
  return main.length >= 20 && notes.length ? { main, notes } : { main: String(t || ""), notes: [] };
}
const whereFold = (cites, notes) => (cites.length || notes.length
  ? `<details class="more-notes"><summary>Where this comes from</summary><ul class="cites">${[...cites, ...notes].map((c) => `<li>${linkify(c)}</li>`).join("")}</ul></details>` : "");
// a long story shows its opening; the rest folds behind "Read the full story", word for word
function moreText(t) {
  if (!t) return "";
  if (t.split(/\s+/).length <= 220) return `<p class="more">${linkify(t)}</p>`;
  const cut = /^([\s\S]{500,1200}?[.;])\s+(?=[A-Z(“"])([\s\S]+)$/.exec(t);
  if (!cut) return `<p class="more">${linkify(t)}</p>`;
  return `<p class="more">${linkify(cut[1])}</p><details class="more-notes"><summary>Read the full story</summary><p class="more">${linkify(cut[2])}</p></details>`;
}
// a story paragraph with its citations and research notes folded away
function storyText(t) {
  const a = splitCites(String(t || "")), b = splitNotes(a.main);
  return { text: b.main, cites: a.cites, notes: b.notes };
}

function evText(e) {
  let t = String(e.text || "");
  const m = /^(Confirmed|Unconfirmed)[:,]?\s+(.+)$/s.exec(t);
  if (m && e.conf && m[1].toLowerCase() === e.conf.toLowerCase()) t = m[2][0].toUpperCase() + m[2].slice(1);
  const { main, cites } = splitCites(t, e.conf);
  const { main: plain, notes } = splitNotes(main);
  const where = whereFold(cites, notes);
  t = plain;
  if (t.split(/\s+/).length <= 140) return `<p>${linkify(t)}</p>${where}`;
  const cut = /^([\s\S]{200,700}?[.;])\s+(?=[A-Z(“"])([\s\S]+)$/.exec(t);
  if (!cut) return `<p>${linkify(t)}</p>${where}`;
  return `<p>${linkify(cut[1])}</p><details class="more-notes"><summary>Read the research notes</summary><p>${linkify(cut[2])}</p></details>${where}`;
}
// the shorter entries folded into a Born or Died row, word for word, with their own status when it differs
const alsoHtml = (e) => (e.also ? `<details class="more-notes"><summary>Also recorded</summary>${e.also.map((x) => `<p>${x.conf && x.conf !== e.conf ? `${badge(x.conf.toLowerCase())} ` : ""}${linkify(splitCites(String(x.text)).main)}</p>`).join("")}</details>` : "");
// the export's own name for itself is not a source a relative can use: leave it out of family rows (D7)
const plainSource = (src) => String(src || "").replace(/(?:^|;\s*)[^;]*\(researcher's export\)\s*$/, "").replace(/^No source recorded in the researcher's export$/, "").trim();
// alt text: the title, then the caption's first sentence when it adds to it (A6)
const altText = (it) => {
  const first = (FIRST.exec(String(it.caption || "")) || [String(it.caption || "")])[0].trim();
  return first && !first.startsWith(it.title) ? `${it.title}. ${first}` : first || it.title;
};
// the caption's first sentence, when it says more than the title does
const firstLine = (it) => {
  const first = (FIRST.exec(String(it.caption || "")) || [String(it.caption || "")])[0].trim();
  return !first || first.startsWith(String(it.title).replace(/…$/, "")) || first.length > 260 || PROCESS.test(first) ? "" : first;
};
const dateWords = (d) => (/^\d{4}(-\d{2}){0,2}$/.test(String(d || "")) ? longDate(d) : d || "");

// The documents and photos of one life, high on the page: the first one large, a few more beside it, the rest one tap away.
const WALL = 7;
function documentsHtml(items) {
  if (!items.length) return "";
  const tile = (it, lead) => {
    const file = lead ? it.r2_view || it.r2_thumb : it.r2_thumb;
    const im = file ? `<img src="/family-media/${esc(file)}" alt="${esc(altText(it))}" loading="lazy" decoding="async">`
      : `<span class="doc">${it.mime === "application/pdf" ? "PDF" : "IMAGE"}</span>`;
    const cap = lead ? firstLine(it) : "";
    return `<a class="tile${lead ? " lead" : ""}" href="/family/i/${esc(it.id)}"><span class="im">${im}</span><span class="t">${esc(it.title)}`
      + `<span class="d">${esc(dateWords(it.date) || "Undated")} · ${esc(it.type)}</span>${it.status === "confirmed" ? "" : `<span class="d">${badge("unconfirmed")}</span>`}`
      + `${cap ? `<span class="cap">${esc(cap)}</span>` : ""}${lead ? `<span class="open">Open it full size</span>` : ""}</span></a>`;
  };
  // the big one: a confirmed photo if there is one, else a confirmed document, else the first;
  // the fewer people an item is about, the more it is about this one
  const ok = items.filter((i) => i.status === "confirmed").sort((a, b) => a.people - b.people);
  const big = ok.find((i) => i.type === "photo") || ok[0] || items[0];
  const order = [big, ...items.filter((i) => i !== big)], top = order.slice(0, WALL), rest = order.slice(WALL);
  return `<section class="docs" id="documents" aria-labelledby="h-docs"><div class="hd"><h2 id="h-docs">Documents &amp; photos</h2><span>${items.length} item${items.length === 1 ? "" : "s"}</span></div>`
    + `<div class="wall">${top.map((it, i) => tile(it, i === 0)).join("")}</div>`
    + (rest.length ? `<details><summary>Show ${rest.length} more</summary><div class="wall">${rest.map((it) => tile(it, false)).join("")}</div></details>` : "") + `</section>`;
}

// "Places, then and now": what the confirmed records put at each place, beside what the place is today.
const PLACE_VERB = { birth: "Born here", marriage: "Married here", death: "Died here", burial: "Buried here", immigration: "Arrived here", census: "Lived here",
  residence: "Lived here", naturalization: "Became a citizen here", military: "Military service", registration: "Registered for the draft here" };
const PLACE_ORDER = ["birth", "immigration", "residence", "marriage", "naturalization", "military", "registration", "death", "burial"];
export function placesHtml(events, notes = new Map()) {
  const by = new Map();
  for (const e of events) {
    if (!PLACE_VERB[e.kind] || e.level === "country") continue;
    if (!by.has(e.place_id)) by.set(e.place_id, { id: e.place_id, name: e.display_name, first: 9999, kinds: new Map() });
    const p = by.get(e.place_id), k = e.kind === "census" ? "residence" : e.kind;
    // a birthplace comes first and a burial place last, whatever the dates say
    p.first = Math.min(p.first, k === "birth" ? 0 : k === "burial" ? 9998 : e.year || 9997);
    if (!p.kinds.has(k)) p.kinds.set(k, []);
    const d = /^(?:undated|unknown)?$/i.test(String(e.date_text || "")) ? "" : dateWords(e.date_text), list = p.kinds.get(k);
    if (d && !list.some((x) => x.d === d)) list.push({ d, y: e.year || 9999 });
  }
  // an entry that only repeats a place's state ("Missouri" beside "Kansas City, … Missouri") adds nothing
  const all = [...by.values()], kept = all.filter((p) => !all.some((o) => o !== p && o.name.endsWith(`, ${p.name}`)));
  if (!kept.length) return "";
  const when = (list) => { const d = list.sort((a, b) => a.y - b.y).map((x) => x.d.replace(/^About/, "about")); return d.length > 1 ? `${d.slice(0, -1).join(", ")} and ${d[d.length - 1]}` : d[0] || ""; };
  return `<ul class="pl">${kept.sort((a, b) => a.first - b.first).map((p) => {
    const did = PLACE_ORDER.filter((k) => p.kinds.has(k)).map((k) => { const w = when(p.kinds.get(k)); return `${PLACE_VERB[k]}${w ? `: ${w}` : ""}`; });
    const now = notes.get(p.id);
    return `<li><div><h3>${esc(p.name.replace(/, United States$/, ""))}</h3>${did.map((t) => `<p>${esc(t)}</p>`).join("")}</div>${now ? `<p class="now"><b>Today:</b> ${esc(now)}</p>` : ""}</li>`;
  }).join("")}</ul>`;
}

export async function renderPerson(db, id) {
  const p = await db.prepare("SELECT * FROM persons WHERE id = ?1").bind(id).first();
  if (!p) return null;
  linkify.dead = await deadLinks(db);
  const cols = "p.id, p.given_name, p.maiden_name, p.married_name, p.display_name, p.sex, p.birth_year, p.death_date, p.is_living, p.status AS person_status";
  const [places, { results: rels }, { results: viaParents }, { results: items }, { results: everyone }, { results: allRels }, stored, portrait] = await Promise.all([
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
      `SELECT i.id, i.type, i.title, i.date, i.caption, i.mime, i.r2_thumb, i.r2_view, i.status,
         (SELECT COUNT(*) FROM item_people x WHERE x.item_id = i.id) AS people
       FROM items i JOIN item_people ip ON ip.item_id = i.id
       WHERE ip.person_id = ?1 ORDER BY i.date IS NULL, i.date, i.title`
    ).bind(id).all(),
    db.prepare("SELECT * FROM persons").all(),
    db.prepare("SELECT person_a, person_b, type, status FROM relationships").all(),
    rootSetting(db),
    p.portrait && !p.is_living ? db.prepare("SELECT id, title, date, r2_thumb FROM items WHERE id = ?1").bind(p.portrait).first() : null,
  ]);

  // where this person sits: their family line(s) and how they are related to the archive's own person
  const g = familyGraph(everyone, allRels);
  const root = chooseRoot(g, stored);
  const lines = familyLines(g, root);
  const mine = lines.map((l, i) => ({ ...l, i })).filter((l) => l.members.has(p.id));
  const lineTag = mine.length === lines.length && lines.length > 1 ? "All four family lines".replace("four", lines.length === 4 ? "four" : String(lines.length))
    : mine.map((l) => `${l.surname} line`).join(" · ");
  const dots = mine.map((l) => `<i class="dot d${l.i}"></i>`).join("");
  const rel = relationTo(g, root, p.id);
  const rootP = root ? g.byId.get(root) : null;
  const chain = rootP ? relationChain(g, root, p.id) : null;
  const who = (x) => `<a href="/family/p/${esc(x)}">${esc(displayName(g.byId.get(x)))}</a>`;
  const chainHtml = chain
    ? `${esc(chain.role)} of ${who(chain.who)}${chain.term ? `, ${lower(kinWords(rootP, { text: chain.term, unc: chain.termUnc }))}` : ""}${chain.unc ? ` ${badge("unconfirmed")}` : ""}`
    : "";
  const termHtml = rel && rootP && rel.text !== "relative" && !rel.role ? kinWords(rootP, rel) : "";
  const relHtml = [termHtml, chainHtml].filter(Boolean).map((x) => `<span>${x}</span>`).join(`<span class="sep" aria-hidden="true">—</span>`) || (rel && rootP ? `${esc(nick(rootP))}’s relative` : "");

  const name = displayName(p);
  const bioV = p.is_living ? {} : parseBio(p.bio).vitals;
  const aka = [bioV["Name note"], bioV["Other spellings"] ? `Also written: ${bioV["Other spellings"]}` : ""].filter(Boolean).join(" · ");
  const span = p.is_living ? (p.birth_year ? `Born ${p.birth_year} · Living` : "Living") : `${p.birth_year || "?"} — ${p.death_date ? String(p.death_date).slice(0, 4) : "?"}`;
  const bio = p.is_living ? parseBio("") : parseBio(p.bio);

  // headline facts, in the style of a museum record: label above value
  const facts = [];
  if (p.is_living) {
    if (p.birth_year) facts.push(["Born", p.birth_year]);
  } else {
    const [bs, bc] = stripConf(bio.vitals.Born), [ds, dc] = stripConf(bio.vitals.Died), [bu] = stripConf(bio.vitals.Buried);
    const [b1, b2] = splitSpan(bs);
    const d2 = ds ? splitSpan(ds) : null;
    const bt = withMark(short(b1), bc) || withMark(p.birth_year, bc), dt = (d2 ? withMark(short(d2[1] || d2[0]), dc) : withMark(short(b2), bc)) || withMark(longDate(p.death_date), d2 ? dc : bc);
    const noDates = !bt && !dt;
    if (noDates) facts.push(["Dates", { v: "Not yet found", muted: true }]);
    else facts.push(["Born", bt || "—"]);
    if (places && places.birth_place && !String((bt && bt.v) || "").includes(places.birth_place)) facts.push(["Birthplace", places.birth_place]);
    if (!noDates) facts.push(["Died", dt || "—"]);
    if (places && places.death_place && !String((dt && dt.v) || "").includes(places.death_place)) facts.push(["Place of death", places.death_place]);
    if ((places && places.burial_place) || short(bu)) facts.push(["Buried", (places && places.burial_place) || short(bu)]);
    const [rl, rc] = stripConf(bio.vitals.Religion || "");
    // the first sentence that says something about religion, not about how the records were searched
    const rlS = rl ? splitNotes(rl).main : "";
    const rl1 = rlS && !PROCESS.test(rlS) ? (/^[\s\S]{3,}?[a-z0-9)\]][.;](?=\s|$)/.exec(rlS) || [rlS])[0].replace(/[.;]$/, "") : "";
    // only a first sentence that names a faith or a church is a headline; otherwise the details are in the records below
    const FAITH = /\b(?:Catholic|Lutheran|Baptist|Methodist|Protestant|Jewish|Reformed|Evangelical|Presbyterian|Episcopal|Christian|Orthodox|Mennonite|Quaker|church|parish|congregation|denomination|religion|pastor|minister)\b/i;
    const NONE = /^(?:No religion|Religion is not named|Religion not named)/i;
    // a cemetery's name or a birth in a "Catholic parish" says where, not what the person believed
    const ASIDE = /\b(?:cemetery|memorial park|entombment|buried|burial|was born|were born)\b/i;
    const faith = rl1 && FAITH.test(rl1) && !ASIDE.test(rl1) && !NONE.test(rl1);
    facts.push(["Religion", faith ? withMark(clip(rl1.replace(/,?\s*(?:an?\s+)?Unconfirmed$/i, "").replace(/\s*\(Confirmed[^()]*\)\.?$/, ""), 140), rc === "Unconfirmed" || /Unconfirmed$/i.test(rl1) ? "Unconfirmed" : rc)
      : rl1 && !NONE.test(rl1) ? { v: "Not yet confirmed", muted: true } : { v: "Not stated in the records read", muted: true }]);
  }
  // B1: the record can be Confirmed while its only links to the family are not
  const linkSt = rels.map((r) => r.status).filter(Boolean);
  facts.push(["Records", badge(p.status)]);
  if (linkSt.length && linkSt.every((x) => x !== "confirmed")) facts.push(["Link to the family", badge("unconfirmed")]);
  // a headline fact keeps its words but not its web addresses: the full entry, with its sources, is in Life & records
  const factText = (t) => splitCites(String(t)).main.replace(/\s*\([^()]*https?:\/\/[^()]*\)/g, "").replace(/\s*https?:\/\/\S+/g, "").replace(/\s+([.,;:])/g, "$1").trim();
  const cell = (k, v) => (/^(Records|Link to the family)$/.test(k) ? v : v && v.muted ? `<span class="muted">${esc(v.v)}</span>` : v && typeof v === "object" ? `${esc(factText(v.v))}${v.unc ? ` ${badge("unconfirmed")}` : ""}` : esc(factText(v)));
  const factsHtml = `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${cell(k, v)}</dd></div>`).join("")}</dl>`;

  // this person's own events, on the timeline and the map (no link for anyone with none)
  const hasEvents = p.is_living ? null : await db.prepare("SELECT MAX(place_id IS NOT NULL) AS placed FROM life_events WHERE status = 'confirmed' AND (person_id = ?1 OR spouse_id = ?1) HAVING COUNT(*) > 0")
    .bind(id).first().catch(() => null);
  const seeHtml = hasEvents
    ? `<p class="see"><a href="/family/timeline/?person=${esc(encodeURIComponent(id))}">Timeline of this life</a>${hasEvents.placed ? `<a href="/family/map/?person=${esc(encodeURIComponent(id))}">Map of this life</a>` : ""}</p>` : "";

  // the confirmed places of this life, and a short present-day note for each (the page still opens without either table)
  const [placed, notes] = p.is_living ? [[], new Map()] : await Promise.all([
    db.prepare("SELECT e.kind, e.date_text, e.year, e.place_id, pl.display_name, pl.level FROM life_events e JOIN places pl ON pl.place_id = e.place_id AND pl.approved = 1 WHERE e.status = 'confirmed' AND (e.person_id = ?1 OR e.spouse_id = ?1)")
      .bind(id).all().then((r) => r.results, () => []),
    db.prepare("SELECT place_id, today FROM place_notes").all().then((r) => new Map(r.results.map((x) => [x.place_id, x.today])), () => new Map()),
  ]);

  const pic = portrait && portrait.r2_thumb
    ? `<figure class="portrait"><a class="im" href="/family/i/${esc(portrait.id)}"><img src="/family-media/${esc(portrait.r2_thumb)}" alt="${esc(`Photo of ${displayName(p)}`)}" decoding="async"></a>`
      + `<figcaption>${esc(portrait.title)}${portrait.date ? ` · ${esc(portrait.date)}` : ""}</figcaption></figure>`
    : "";
  const hero = `<header class="hero${pic ? " pic" : ""}"><div><p class="eyebrow">${dots ? `<span style="display:inline-flex;gap:5px">${dots}</span>` : ""}<span>${esc(lineTag || "Family archive")}</span></p>`
    + `<h1 class="name">${esc(name.replace(/"([^"]+)"/g, "“$1”"))}</h1>${aka ? `<p class="aka">${esc(aka)}</p>` : ""}${/^[?\s—–-]*$/.test(span) ? "" : `<p class="span">${esc(span)}</p>`}`
    + (relHtml ? `<p class="rel">${relHtml}</p>` : "") + seeHtml + `</div>${pic}</header>`;

  let n = 1;
  const sections = [];
  if (p.summary && !p.is_living) {
    // the plain-language story leads, one paragraph after another; the researcher's own opening text is kept, word for
    // word, under "Research summary" further down
    const [first, ...rest] = String(p.summary).split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
    sections.push(`<section class="story" aria-label="Life story"><p class="stand">${linkify(first)}</p>${rest.map((t) => `<p class="tell">${linkify(t)}</p>`).join("")}`
      + `<p class="how">Written from the records on this page. “May” and “probably” mark what is not proven.${bio.lede || bio.events.length ? ` <a href="#records">See the records</a>` : ""}</p></section>`);
  } else if (bio.lede) {
    // the opening sentence is the standfirst; the rest of the story follows at reading size
    const st = storyText(bio.lede);
    const m = /^([\s\S]{40,320}?(?<!\b(?:St|Ste|Mt|Ft|Dr|Mr|Mrs|Ms|Jr|Sr|Rev|Co|No|Nr|Bros|Capt|Sgt|Lt|Gen|Prof|Jno|Wm|geb|verh|verw|ca|abt|[A-Z]))[.!?])\s+(?=[A-Z“"(])([\s\S]+)$/.exec(st.text);
    const [first, rest] = m ? [m[1], m[2]] : [st.text, ""];
    sections.push(`<section class="story" aria-label="Life story"><p class="stand">${linkify(first)}</p>${rest ? moreText(rest) : ""}${whereFold(st.cites, st.notes)}</section>`);
  }
  if (p.is_living) sections.push(`<p class="living">Only names and family connections are shown for people who are living.</p>`);
  const placeList = placesHtml(placed, notes);
  if (placeList) sections.push(panel(n++, "Places, then and now", placeList));

  const groups = { parent: [], spouse: [], sibling: [], child: [] };
  for (const r of rels) (groups[r.kind] || []).push(r);
  const sib = new Set(groups.sibling.map((r) => r.id));
  for (const s of viaParents) if (!sib.has(s.id)) { sib.add(s.id); groups.sibling.push({ ...s, status: null, source: "Shares a parent on the tree" }); }
  const label = { parent: "Parents", spouse: "Spouses", sibling: "Siblings", child: "Children" };
  const famHtml = Object.keys(label).filter((k) => groups[k].length).map((k) => `<div><h3 class="label">${label[k]}</h3><ul>${groups[k]
    .sort(byBirth)
    .map((r) => `<li><a class="pc" href="/family/p/${esc(r.id)}"><span class="pn">${esc(displayName(r))}</span><span class="py">${esc(years(r))}</span></a>`
      + `<div class="why">${r.status ? badge(r.status) : ""}${plainSource(r.source) ? `<span>${linkify(plainSource(r.source))}</span>` : ""}</div></li>`).join("")}</ul></div>`).join("");
  sections.push(panel(n++, "Family", famHtml ? `<div class="fam">${famHtml}</div>` : `<p class="muted">None recorded yet.</p>`));
  const events = [];
  for (const e0 of [...bio.events, ...bio.other.map((t) => ({ label: "", conf: "", text: t }))]) {
    const m = /^(.*?),\s+(Confirmed|Unconfirmed)$/.exec(e0.label);
    const e = m && m[1] && (!e0.conf || e0.conf === m[2]) ? { ...e0, label: m[1], conf: m[2] } : e0;
    const twin = e.label && events.find((x) => x.label && x.text === e.text && x.conf === e.conf);
    if (twin) twin.label += ` and ${e.label.toLowerCase()}`;
    else events.push({ ...e, label: /^label$/i.test(e.label) ? "" : plainLabel(e.label) });
  }
  // the export can hold "Birth" and "Death" entries beside fuller "Born" and "Died" ones: show one row each, with the
  // shorter entry's words kept under it as "Also recorded" (nothing is dropped)
  const bornE = events.find((e) => /^born$/i.test(e.label)), diedE = events.find((e) => /^died$/i.test(e.label));
  for (const e of [...events]) {
    const into = /^birth$/i.test(e.label) ? bornE : /^death$/i.test(e.label) ? diedE : /^(birth|death) and (birth|death)$/i.test(e.label) ? bornE || diedE : null;
    if (!into) continue;
    if (!String(into.text).includes(e.text)) (into.also = into.also || []).push(e);
    events.splice(events.indexOf(e), 1);
  }
  // D8: a short record reads as "What we know", and the researcher's next leads get their own section
  const thin = !p.is_living && String(p.bio || "").length < 1600;
  const leads = events.filter((e) => /^next leads?$/i.test(e.label));
  if (leads.length) events.splice(0, events.length, ...events.filter((e) => !leads.includes(e)));
  if (events.length) {
    const uncNote = events.some((e) => /unconfirmed/i.test(`${e.conf} ${e.text}`)) || p.status !== "confirmed"
      ? `<p class="note unc-note">“Not yet confirmed” and “Unconfirmed” both mean the records found so far do not prove that detail. It is not a sign the detail is wrong.</p>` : "";
    sections.push(panel(n++, thin ? "What we know" : "Life &amp; records", uncNote + events.map((e) => `<div class="ev"><div>${e.label ? `<h3>${esc(e.label)}</h3>` : ""}${e.conf ? badge(e.conf.toLowerCase()) : ""}</div><div>${evText(e)}${alsoHtml(e)}</div></div>`).join(""), `${events.length} entr${events.length === 1 ? "y" : "ies"}`, "records"));
  }
  // with a story on the page, the researcher's opening text sits here, unchanged
  if (p.summary && !p.is_living && bio.lede) {
    sections.push(panel(n++, "Research summary", `<div class="ev"><div><h3>In the researcher’s words</h3></div><div>${evText({ text: bio.lede, conf: "" })}</div></div>`, "", events.length ? "" : "records"));
  }

  if (leads.length) sections.push(panel(n++, "What we are looking for", leads.map((e) => `<div class="ev"><div>${e.conf ? badge(e.conf.toLowerCase()) : ""}</div><div>${evText(e)}</div></div>`).join("")));

  if (bio.research.length) {
    sections.push(panel(n++, "Research notes", `<div class="notes">${bio.research.map((r) => `<details><summary>${esc(r.title)}</summary>${r.conf ? `<p>${badge(r.conf.toLowerCase())}</p>` : ""}<p>${linkify(r.text)}</p></details>`).join("")}</div>`, `${bio.research.length}`));
  }
  const srcs = [p.source, ...bio.sources.filter((s) => s !== p.source)].map(plainSource).filter(Boolean);
  if (!p.is_living && srcs.length) {
    sections.push(panel(n++, "Sources", `<ol class="src">${srcs.map((s) => `<li><span>${/^https?:\/\/\S+$/.test(s) ? `Record on ${linkify(s)}` : linkify(s)}</span></li>`).join("")}</ol>`, `${srcs.length}`));
  }
  const colophon = `<p class="colophon">${p.is_living && plainSource(p.source) ? `Source: ${sourceHtml(plainSource(p.source))} · ` : ""}Site updated ${esc(longDate(day(p.updated_at)))}</p>`;
  const body = `<style>${PERSON_CSS}</style>${hero}${factsHtml}${documentsHtml(items)}${sections.join("")}${colophon}`;
  return shell({ title: displayName(p), body, sub: `<a class="crumb" href="/family/?focus=${esc(p.id)}">← The family tree</a>` });
}

/* ---------- everyone, A–Z (D2) ---------- */

export async function renderPeople(db) {
  const [{ results: persons }, { results: rels }, stored] = await Promise.all([
    db.prepare("SELECT * FROM persons").all(),
    db.prepare("SELECT person_a, person_b, type, status FROM relationships").all(),
    rootSetting(db),
  ]);
  const g = familyGraph(persons, rels), root = chooseRoot(g, stored), rp = root ? g.byId.get(root) : null;
  const lines = familyLines(g, root);
  const dots = (id) => lines.map((l, i) => (l.members.has(id) ? `<i class="dot d${i}" aria-hidden="true"></i>` : "")).join("");
  const relOf = (p) => { const r = rp && relationTo(g, root, p.id); return r && r.text !== "relative" ? `<span class="y">${r.role ? `${esc(r.role)} of ${esc(r.name)}, ${lower(kinWords(rp, r))}` : kinWords(rp, r)}</span>` : ""; };
  const surname = (p) => fold(p.maiden_name || p.married_name || p.given_name);
  const sorted = [...persons].sort((a, b) => surname(a).localeCompare(surname(b)) || byBirth(a, b));
  const groups = new Map();
  for (const p of sorted) { const k = (surname(p)[0] || "#").toUpperCase(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  const az = `<nav class="az" aria-label="Jump to a letter">${[...groups.keys()].map((k) => `<a href="#l-${esc(k)}">${esc(k)}</a>`).join("")}</nav>`
    + [...groups].map(([k, ps]) => `<h3 class="label" id="l-${esc(k)}">${esc(k)}</h3><ul class="hits">${ps.map((p) => `<li><div class="who">${dots(p.id)}${whoLine(p, relOf(p))}</div></li>`).join("")}</ul>`).join("");
  // direct ancestors, generation by generation
  const depth = root ? upward(g, root) : new Map();
  const gens = [];
  for (const [id, d] of depth) if (d > 0) (gens[d] = gens[d] || []).push(g.byId.get(id));
  const genHtml = gens.map((ps, d) => (ps ? `<h3 class="label">${esc(d === 1 ? "Parents" : d === 2 ? "Grandparents" : `${greats(d - 2)}grandparents`.replace(/^./, (c) => c.toUpperCase()))} · ${ps.length}</h3>`
    + `<ul class="hits">${ps.sort(byBirth).map((p) => `<li><div class="who">${dots(p.id)}${whoLine(p, relOf(p))}</div></li>`).join("")}</ul>` : "")).join("");
  const body = `<style>.az{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 18px}.az a{min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line);text-decoration:none;font:600 15px var(--sans)}.who .dot{margin-right:6px}</style>`
    + `<h1>Everyone in the archive</h1><p class="lede">${persons.length} people, by surname at birth</p>`
    + (genHtml ? `<p class="note"><a href="#gens">Jump to ${rp ? esc(nick(rp)) + "’s" : "direct"} ancestors by generation</a></p>` : "")
    + panel(1, "Everyone, A–Z", az)
    + (genHtml ? panel(2, `${rp ? esc(nick(rp)) + "’s" : "Direct"} ancestors by generation`, genHtml, "", "gens") : "");
  return shell({ title: "People A–Z", body, sub: `<a class="crumb" href="/family/">← The family tree</a>` });
}

/* ---------- item viewer ---------- */

export async function renderItem(db, id) {
  const it = await db.prepare("SELECT * FROM items WHERE id = ?1").bind(id).first();
  if (!it) return null;
  linkify.dead = await deadLinks(db);
  const { results: people } = await db.prepare(
    `SELECT p.id, p.given_name, p.maiden_name, p.married_name, p.display_name, p.birth_year, p.death_date, p.is_living, p.status
     FROM item_people ip JOIN persons p ON p.id = ip.person_id WHERE ip.item_id = ?1`
  ).bind(id).all();
  people.sort(byBirth);
  const src = `/family-media/${esc(it.r2_original)}`;
  const view = it.mime === "application/pdf"
    ? `<div class="stage"><iframe class="pdf" src="${src}" title="${esc(it.title)}"></iframe></div><div class="stage-f"><a href="${src}">Open the PDF full screen</a></div>`
    : `<div class="stage"><a href="${src}"><img class="full" src="${it.r2_view ? `/family-media/${esc(it.r2_view)}` : src}" alt="${esc(altText(it))}" decoding="async"></a></div>`
      + `<div class="stage-f"><a href="${src}" download>Download original</a></div>`;
  const kind = String(it.type || "").replace(/^./, (c) => c.toUpperCase());
  const info = `<dl class="v"><dt>Type</dt><dd>${esc(kind)}</dd><dt>Date</dt><dd>${esc(dateWords(it.date) || "Undated")}</dd>`
    + `<dt>Record</dt><dd>${badge(it.status)}</dd>${plainSource(it.source) ? `<dt>Source</dt><dd>${linkify(plainSource(it.source))}</dd>` : ""}`
    + `<dt>People</dt><dd>${people.length ? people.map((p) => `<a href="/family/p/${esc(p.id)}">${esc(displayName(p))}</a>`).join(", ") : "—"}</dd></dl>`
    + (it.caption && it.caption.trim() !== String(it.title).trim() ? `<p class="bio">${linkify(it.caption)}</p>` : "");
  const body = `<h1>${esc(it.title)}</h1><p class="lede">${esc(dateWords(it.date) || "Undated")} · ${esc(kind)}</p>`
    + `<section class="card">${view}</section>` + panel(2, "About this item", info, `Site updated ${esc(longDate(day(it.updated_at)))}`);
  const back = people[0] ? `<a class="crumb" href="/family/p/${esc(people[0].id)}">← ${esc(displayName(people[0]))}</a>` : `<a class="crumb" href="/family/">← Family tree</a>`;
  return shell({ title: it.title, body, sub: back });
}
