/* Dingers: Career mode's pictures, all drawn in code (no image files). Painted scenes for decisions and offers,
   faces for the people in your career, and college pennants. Everything is made up: no real places, people or
   logos. The same event always gets the same picture, and the same person always gets the same face.
   Pictures are decoration: each one is aria-hidden, and the words around it carry the meaning. */
(function (root) {
  "use strict";
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (s) => { let x = hash(s) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; };
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- light: day, dusk, night or storm ---------- */
  const SKY = { day: ["#5aa7e8", "#bfe2ff"], dusk: ["#3b2a5c", "#f08a5d"], night: ["#060b1e", "#1b2a52"], storm: ["#262c38", "#59606e"] };
  const sky = (id, light) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[light][0]}"/><stop offset="1" stop-color="${SKY[light][1]}"/></linearGradient></defs><rect width="360" height="160" fill="url(#${id})"/>`;
  const stars = (r) => Array.from({ length: 14 }, () => `<circle cx="${(r() * 360).toFixed(0)}" cy="${(r() * 60).toFixed(0)}" r="${(0.6 + r()).toFixed(1)}" fill="#fff" opacity=".7"/>`).join("");
  const lights = (x, y) => `<g><rect x="${x}" y="${y}" width="3" height="46" fill="#30384a"/><rect x="${x - 9}" y="${y - 8}" width="21" height="10" rx="2" fill="#e9f0ff"/></g>`;
  const person = (x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-26" r="6" fill="#c99a76"/><path d="M-8 -18h16l3 22h-22z" fill="${col}"/><path d="M-6 4h5v18h-5zM1 4h5v18h-5z" fill="#2b3345"/></g>`;

  /* ---------- the scenes ---------- */
  const SCENES = {
    // the park grows with the career: a bleacher and a little board in rookie ball, two decks, more lights and a video board in the majors (c.size 0..1)
    ballpark: (c, L, r) => { const z = c.size == null ? 1 : c.size, top = 70 - Math.round(z * 34), rows = 1 + Math.round(z * 4), bw = 40 + Math.round(z * 80), bh = 16 + Math.round(z * 18);
      const seats = Array.from({ length: rows * 30 }, (_, i) => `<circle cx="${6 + (i % 30) * 12}" cy="${100 - Math.floor(i / 30) * 7 - (i % 3)}" r="3" fill="${i % 4 ? c.a : c.b}" opacity="${(0.55 + 0.35 * z).toFixed(2)}"/>`).join("");
      return `${L === "night" ? stars(r) : ""}<path d="M0 ${top + 10} Q180 ${top - 18} 360 ${top + 10} V110 H0Z" fill="#2d3548"/>${seats}${z > 0.6 ? `<path d="M20 ${top + 4} Q180 ${top - 26} 340 ${top + 4} v6 Q180 ${top - 20} 20 ${top + 10}z" fill="#3c465e"/>` : ""}${lights(40, Math.max(12, top - 30))}${lights(316, Math.max(12, top - 30))}${z > 0.45 ? lights(88, Math.max(14, top - 26)) + lights(268, Math.max(14, top - 26)) : ""}<rect y="104" width="360" height="56" fill="#2f8a3e"/><path d="M180 112 L250 150 H110Z" fill="#b5835a"/><rect x="${180 - bw / 2}" y="${Math.max(4, top - 14 - bh)}" width="${bw}" height="${bh}" rx="2" fill="#0c1222" stroke="${z > 0.8 ? c.b : "#222a3a"}" stroke-width="${z > 0.8 ? 1.5 : 1}"/><text x="180" y="${Math.max(4, top - 14 - bh) + bh / 2 + 4}" font-size="${12 + Math.round(z * 2)}" text-anchor="middle" fill="${c.b}" font-family="sans-serif" font-weight="800">${esc(c.short || "HOME")}</text>`; },
    college: (c, L, r) => `${L === "night" ? stars(r) : ""}<rect y="96" width="360" height="64" fill="#3a9147"/><path d="M40 96 v-22 h120 v22z" fill="#8a929e"/>${[0, 1, 2].map((k) => `<rect x="${44 + k * 4}" y="${76 + k * 6}" width="${112 - k * 8}" height="3" fill="#c3c9d2"/>`).join("")}<rect x="220" y="40" width="90" height="56" fill="#8b3a2e"/><path d="M215 42 l50 -22 l50 22z" fill="#6c2a21"/><rect x="258" y="66" width="14" height="30" fill="#2a1a14"/><path d="M180 108 L230 150 H130Z" fill="#b5835a"/><path d="M330 20 v30 l16 -8z" fill="${c.a}"/>`,
    clubhouse: (c) => `<rect width="360" height="160" fill="#2a2f3b"/>${Array.from({ length: 7 }, (_, i) => `<g><rect x="${14 + i * 50}" y="30" width="42" height="96" fill="#3b4252" stroke="#151922"/><rect x="${20 + i * 50}" y="44" width="30" height="34" fill="${i === 3 ? c.a : "#f4f1ea"}" opacity=".9"/><rect x="${18 + i * 50}" y="104" width="34" height="6" fill="#151922"/></g>`).join("")}<rect y="126" width="360" height="34" fill="#4a3b2e"/>`,
    bus: (c, L, r) => `${L === "night" ? stars(r) : ""}<rect y="120" width="360" height="40" fill="#3b3f47"/><path d="M0 128 h360" stroke="#e6c34a" stroke-dasharray="18 14" stroke-width="3"/><rect x="70" y="62" width="200" height="56" rx="8" fill="${c.a}"/><rect x="70" y="62" width="200" height="8" rx="4" fill="${c.b}"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="${82 + k * 36}" y="74" width="28" height="18" rx="2" fill="#bcd7ef"/>`).join("")}<circle cx="110" cy="120" r="11" fill="#14161b"/><circle cx="236" cy="120" r="11" fill="#14161b"/>`,
    hotel: (c, L, r) => `${L === "night" ? stars(r) : ""}<rect x="90" y="24" width="180" height="120" fill="#5b6273"/>${Array.from({ length: 24 }, (_, i) => `<rect x="${102 + (i % 6) * 28}" y="${34 + Math.floor(i / 6) * 24}" width="16" height="12" fill="${r() < 0.4 ? "#ffd977" : "#2c3240"}"/>`).join("")}<rect x="153" y="8" width="54" height="16" fill="#e44"/><text x="180" y="20.5" font-size="12" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="800">MOTEL</text><rect y="144" width="360" height="16" fill="#2e333d"/>`,
    press: (c) => `<rect width="360" height="160" fill="#1d2433"/>${Array.from({ length: 24 }, (_, i) => `<rect x="${(i % 8) * 46}" y="${Math.floor(i / 8) * 34 + 6}" width="44" height="30" fill="${i % 2 ? c.a : "#2a3347"}" opacity=".55"/>`).join("")}<rect x="110" y="100" width="140" height="60" fill="#3a3027"/>${[0, 1, 2].map((k) => `<path d="M${150 + k * 30} 100 v-14" stroke="#111" stroke-width="3"/><ellipse cx="${150 + k * 30}" cy="84" rx="5" ry="7" fill="#222"/>`).join("")}`,
    office: (c) => `<rect width="360" height="160" fill="#d8cbb5"/><rect x="40" y="20" width="120" height="70" fill="#9cc6e8" stroke="#6b5a44" stroke-width="6"/><path d="M40 70 Q100 55 160 72" stroke="#3a7d44" stroke-width="10" fill="none"/><rect x="200" y="30" width="110" height="60" fill="#fff" opacity=".85"/><path d="M210 80 L240 60 L260 70 L300 40" stroke="${c.a}" stroke-width="4" fill="none"/><rect x="20" y="110" width="320" height="50" fill="#6b4a2e"/>`,
    home: (c, L, r) => `${L === "night" ? stars(r) : ""}<rect y="116" width="360" height="44" fill="#4f9a49"/><rect x="110" y="64" width="140" height="70" fill="#e8dcc4"/><path d="M100 66 L180 22 L260 66z" fill="#8b4a3a"/><rect x="168" y="96" width="24" height="38" fill="#5a3b2a"/><rect x="124" y="80" width="28" height="22" fill="${L === "night" ? "#ffd977" : "#9cc6e8"}"/><rect x="208" y="80" width="28" height="22" fill="${L === "night" ? "#ffd977" : "#9cc6e8"}"/><path d="M290 116 v-30" stroke="#5a3b2a" stroke-width="6"/><circle cx="290" cy="78" r="18" fill="#3e7f3a"/>`,
    rain: () => `<rect y="110" width="360" height="50" fill="#2f6e38"/><rect x="60" y="100" width="240" height="18" fill="#9aa3ad" opacity=".85"/>${Array.from({ length: 70 }, (_, i) => `<path d="M${(i * 37) % 360} ${(i * 23) % 150} l-4 12" stroke="#cfe2f5" stroke-width="1.4" opacity=".7"/>`).join("")}`,
    snow: () => `<rect y="110" width="360" height="50" fill="#eef3f8"/><rect x="40" y="60" width="90" height="50" fill="#6b7280"/>${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 41) % 360}" cy="${(i * 29) % 150}" r="2" fill="#fff"/>`).join("")}`,
    fans: (c) => `<rect width="360" height="160" fill="#20283a"/>${Array.from({ length: 36 }, (_, i) => person(16 + (i % 12) * 30, 70 + Math.floor(i / 12) * 34, i % 3 ? c.a : c.b, 0.9)).join("")}<rect x="120" y="8" width="120" height="26" rx="3" fill="#f4f1ea"/><text x="180" y="26" font-size="13" text-anchor="middle" fill="${c.a}" font-family="sans-serif" font-weight="900">GO GO GO</text>`,
    trainer: () => `<rect width="360" height="160" fill="#dfe8ee"/><rect x="60" y="86" width="200" height="20" rx="4" fill="#3b6ea5"/><path d="M80 106v40M240 106v40" stroke="#6b7480" stroke-width="6"/><rect x="290" y="30" width="44" height="70" fill="#fff" stroke="#b8c2cc"/><path d="M300 50h24M312 38v24" stroke="#d9363e" stroke-width="6"/><circle cx="160" cy="66" r="14" fill="#9ec5e8"/>`,
    phone: (c, L) => `<rect width="360" height="160" fill="${L === "night" ? "#0d1324" : "#2a3142"}"/><rect x="140" y="12" width="80" height="140" rx="12" fill="#111"/><rect x="146" y="22" width="68" height="118" rx="4" fill="#e9eef6"/><rect x="152" y="34" width="50" height="12" rx="6" fill="#cfd8e6"/><rect x="160" y="54" width="48" height="12" rx="6" fill="${c.a}"/><rect x="152" y="74" width="44" height="12" rx="6" fill="#cfd8e6"/><rect x="166" y="94" width="42" height="12" rx="6" fill="${c.a}"/>`,
    diner: () => `<rect width="360" height="160" fill="#f3e3c3"/><rect y="0" width="360" height="40" fill="#c43a3a"/><text x="180" y="27" font-size="16" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="900">EAT</text><rect x="20" y="92" width="320" height="16" fill="#9a2f2f"/>${[0, 1, 2, 3, 4, 5].map((k) => `<g><rect x="${44 + k * 50}" y="108" width="6" height="36" fill="#555"/><ellipse cx="${47 + k * 50}" cy="108" rx="14" ry="5" fill="#d33"/></g>`).join("")}<rect x="60" y="76" width="18" height="16" fill="#fff"/><rect x="250" y="70" width="22" height="22" rx="11" fill="#e8b23a"/>`,
    airport: (c, L, r) => `${L === "night" ? stars(r) : ""}<rect y="120" width="360" height="40" fill="#5a606b"/><path d="M40 80 h200 q30 0 30 12 h-230z" fill="#eef1f5"/><path d="M120 82 l40 -34 h16 l-20 34z" fill="${c.a}"/><path d="M120 92 l40 26 h16 l-20 -26z" fill="${c.a}"/><path d="M40 80 l-14 -24 h12 l22 24z" fill="${c.b}"/>`,
    family: () => `<rect width="360" height="160" fill="#e9d9bd"/><rect x="60" y="20" width="70" height="50" fill="#9cc6e8" stroke="#6b5a44" stroke-width="4"/><rect x="40" y="96" width="280" height="14" fill="#7a5233"/><path d="M60 110v40M300 110v40" stroke="#5a3b22" stroke-width="6"/>${[0, 1, 2, 3, 4].map((k) => person(80 + k * 50, 96, ["#2f6db3", "#b33b3b", "#3b8a4a", "#8a5ab3", "#d08a2a"][k], 0.95)).join("")}<ellipse cx="180" cy="94" rx="22" ry="6" fill="#c76b3a"/>`,
    draft: (c) => `<rect width="360" height="160" fill="#2e2620"/><rect x="100" y="16" width="160" height="96" rx="6" fill="#111"/><rect x="108" y="24" width="144" height="80" fill="${c.a}"/><rect x="118" y="60" width="124" height="16" fill="#fff"/><rect x="118" y="82" width="80" height="10" fill="${c.b}"/><rect x="40" y="120" width="280" height="40" fill="#6b4a33"/>${[0, 1, 2].map((k) => person(110 + k * 70, 150, ["#456", "#843", "#385"][k], 0.8)).join("")}`,
    studio: (c) => `<rect width="360" height="160" fill="#0c1222"/>${[60, 180, 300].map((x) => `<path d="M${x} 0 L${x - 50} 160 H${x + 50}Z" fill="#ffffff" opacity=".05"/>`).join("")}<rect x="70" y="96" width="220" height="40" fill="${c.a}"/><rect x="70" y="96" width="220" height="5" fill="${c.b}"/>${[0, 1].map((k) => person(140 + k * 80, 96, "#2b3345", 1)).join("")}`,
    city: (c, L, r) => `${L === "night" ? stars(r) : ""}${Array.from({ length: 12 }, (_, i) => { const h = 40 + ((i * 53) % 80); return `<rect x="${i * 30}" y="${150 - h}" width="28" height="${h}" fill="${i % 3 ? "#39415a" : "#2d3449"}"/>` + Array.from({ length: Math.floor(h / 16) }, (_, j) => `<rect x="${i * 30 + 6}" y="${150 - h + 8 + j * 16}" width="6" height="6" fill="${r() < 0.5 ? "#ffd977" : "#1f2536"}"/>`).join(""); }).join("")}<rect y="150" width="360" height="10" fill="#22283a"/>`,
  };
  const KINDS = Object.keys(SCENES);
  // the last light on in an empty clubhouse: a film's quiet ending. Only ever asked for by name, so no event changes its picture
  SCENES.lastlight = (c) => `<rect width="360" height="160" fill="#0d1220"/>${[0, 1, 2, 3, 4].map((i) => { const on = i === 2; return `<rect x="${14 + i * 68}" y="18" width="60" height="106" rx="3" fill="${on ? "#5b4026" : "#1c2233"}"/><rect x="${20 + i * 68}" y="24" width="48" height="94" fill="${on ? "#241a12" : "#121726"}"/>${on ? `<path d="M${30 + i * 68} 44 l10 -7 h8 l10 7 -5 9 -4 -2 v28 h-10 v-28 l-4 2z" fill="${c.a}" stroke="${c.b}" stroke-width="1.5"/>` : ""}`; }).join("")}<path d="M180 0 L128 132 H232Z" fill="#ffe6a8" opacity=".13"/><rect y="132" width="360" height="28" fill="#090d18"/><rect x="146" y="122" width="68" height="7" rx="2" fill="#4a3320"/>`;
  // without the 3D park, which drawing stands in for each of a film's shots
  const FILM = { open: "ballpark", long: "ballpark", rail: "ballpark", rush: "fans", party: "fans", alone: "lastlight", sit: "lastlight", walk: "ballpark", best: "fans", end: "lastlight" };
  // what kind of picture an event gets: by its id first, then by words in its title
  const BY_ID = { mattress: "hotel", bus: "bus", hotel: "hotel", luggage: "airport", bagGone: "airport", snow: "snow", rain: "rain", rainout: "rain", tacos: "diner", breakfast: "diner", dinner: "diner",
    family: "family", familyTown: "family", hometown: "home", grandma: "home", proposal: "fans", kid: "fans", kidfence: "fans", kidBack: "fans", autograph: "fans", bobble: "fans", mascot: "fans", mascotWed: "fans",
    podcast: "studio", commercial: "studio", ad: "studio", radio: "studio", vetMic: "studio", marv: "press", rumor: "press", pressure: "press", deadline: "office", coachOffer: "office", contractYear: "office", agentShoe: "office",
    groupchat: "phone", menteeFilm: "phone", roomUp: "phone", callupNews: "phone", almost: "clubhouse", rookieAsk: "clubhouse", dressup: "clubhouse", legkick: "clubhouse", challenge: "clubhouse", vetBat: "clubhouse",
    injury: "trainer", knees: "trainer", vetRest: "trainer", slump: "clubhouse", vet: "clubhouse", menteeVisit: "college", menteeSlump: "phone", vetHS: "college", class: "college", library: "college", vetFarewell: "ballpark", lastYear: "ballpark",
    spons: "studio", arb: "office", ext: "office", fa: "office", rel: "office", draft: "draft", vetCamp: "college", charity: "city", gift: "ballpark" };
  const BY_WORD = [[/bus|van|ride/i, "bus"], [/hotel|motel|room/i, "hotel"], [/rain/i, "rain"], [/snow|cold/i, "snow"], [/dinner|breakfast|lunch|taco|food/i, "diner"], [/family|mom|dad|grand/i, "family"],
    [/phone|text|call|chat/i, "phone"], [/press|reporter|interview|podcast|tv|commercial|mic/i, "studio"], [/agent|contract|offer|deal|general manager|front office/i, "office"], [/injur|sore|trainer|knee/i, "trainer"],
    [/fan|crowd|kid|autograph|night/i, "fans"], [/college|class|campus|school/i, "college"], [/plane|flight|airport|luggage|bag/i, "airport"], [/draft/i, "draft"], [/city|town/i, "city"]];
  function kindFor(id, title) {
    if (BY_ID[id]) return BY_ID[id];
    for (const [re, k] of BY_WORD) if (re.test(title || "")) return k;
    return pick(rng(id + "|" + title), ["ballpark", "clubhouse", "ballpark", "city"]);
  }
  // one scene: kind, colours and a light picked from the event, so the same event always looks the same
  function scene(o) {
    const kind = SCENES[o.kind] ? o.kind : kindFor(o.id || "", o.title || ""), r = rng(`${o.id}|${o.title}|${o.seed || ""}`);
    const light = o.light || (kind === "rain" ? "storm" : ["clubhouse", "press", "office", "trainer", "diner", "family", "studio", "draft"].includes(kind) ? "day" : pick(r, ["day", "dusk", "night", "night"]));
    const c = { a: o.a || "#1d3f8f", b: o.b || "#e8b23a", short: o.short || "", size: o.size }, sid = "sk" + (hash(kind + light + (o.id || "")) % 100000);
    return `<svg class="cr-art" viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${sky(sid, light)}${SCENES[kind](c, light, r)}</svg>`;
  }

  /* ---------- faces: drawn from a name, the same every time ---------- */
  const SKINS = ["#f1c9a5", "#e0ac83", "#c68a5e", "#a8693f", "#7d4b2a", "#5a3520"], HAIRS = ["#1d1a17", "#3a2616", "#6b4423", "#a8742f", "#d9b36a", "#8a8a8a"];
  // dress: "cap" (staff and teammates, in your club's colours), "suit" (the agent), "press" (a reporter), "plain"
  function face(name, o) {
    o = o || {}; const r = rng("face|" + name), skin = pick(r, SKINS), hair = pick(r, HAIRS), shape = Math.floor(r() * 3), beard = r() < 0.3, gray = !!o.gray;
    const hc = gray ? "#b9b9b9" : hair, a = o.a || "#1d3f8f", b = o.b || "#e8b23a";
    const top = o.dress === "cap" ? `<path d="M10 19 a14 13 0 0 1 28 0z" fill="${a}" stroke="${b}" stroke-width="1.2"/><rect x="24" y="16" width="16" height="4" rx="2" fill="${a}" stroke="${b}" stroke-width="1"/><circle cx="24" cy="8" r="1.6" fill="${b}"/>`
      : shape === 0 ? `<path d="M10 21 q14 -16 28 0 v-4 q-14 -12 -28 0z" fill="${hc}"/>` : shape === 1 ? `<path d="M9 22 q2 -14 15 -14 q13 0 15 14 q-6 -6 -15 -6 q-9 0 -15 6z" fill="${hc}"/>` : `<rect x="11" y="9" width="26" height="8" rx="4" fill="${hc}"/>`;
    const body = o.dress === "suit" ? `<path d="M6 48 q18 -16 36 0z" fill="#2b2f3a"/><path d="M21 38 l3 6 l3 -6z" fill="#fff"/><path d="M23.5 40 l.5 6 l.5 -6z" fill="#b33"/>`
      : o.dress === "press" ? `<path d="M6 48 q18 -16 36 0z" fill="#5b6b7a"/><rect x="28" y="40" width="7" height="6" fill="#fff"/><rect x="29" y="42" width="5" height="1.4" fill="#333"/>`
      : `<path d="M6 48 q18 -16 36 0z" fill="${o.dress === "cap" ? a : pick(r, ["#4a6b8a", "#7a4a4a", "#4a7a5a", "#6a5a8a"])}"/>`;
    return `<svg class="cr-face" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="24" fill="#53627e"/>${body}<ellipse cx="24" cy="24" rx="11" ry="12.5" fill="${skin}"/>${beard ? `<path d="M14 26 q10 14 20 0 q-2 8 -10 9 q-8 -1 -10 -9z" fill="${hc}" opacity=".85"/>` : ""}<circle cx="20" cy="23" r="1.4" fill="#1b1b1b"/><circle cx="28" cy="23" r="1.4" fill="#1b1b1b"/><path d="M20 30 q4 3 8 0" stroke="#5a3424" stroke-width="1.4" fill="none"/>${top}</svg>`;
  }

  /* ---------- the trophy case: a wooden cabinet that fills up, one shape per trophy ---------- */
  // ids: every trophy in order; got: the set of earned ids. Earned ones are drawn in gold or silver, the rest as faint outlines.
  function shelf(ids, got, o) {
    o = o || {}; const per = 12, rows = Math.ceil(ids.length / per), W = 360, rowH = 40, H = rows * rowH + 24, gold = "#e8b23a", silver = "#c9ced8";
    const shapes = [
      (x, y, f) => `<path d="M${x - 7} ${y - 24} h14 v6 a7 7 0 0 1 -14 0z M${x - 2} ${y - 12} h4 v6 h-4z M${x - 6} ${y - 6} h12 v4 h-12z" fill="${f}"/>`, // cup
      (x, y, f) => `<rect x="${x - 7}" y="${y - 22}" width="14" height="18" rx="1.5" fill="${f}"/><rect x="${x - 4}" y="${y - 18}" width="8" height="6" fill="#4a2e17" opacity=".5"/><rect x="${x - 8}" y="${y - 4}" width="16" height="3" fill="${f}"/>`, // plaque
      (x, y, f) => `<circle cx="${x}" cy="${y - 15}" r="6" fill="#f4f1ea"/><path d="M${x - 4} ${y - 19} q4 4 0 8 M${x + 4} ${y - 19} q-4 4 0 8" stroke="#c43a3a" stroke-width="1" fill="none"/><path d="M${x - 5} ${y - 8} h10 l2 6 h-14z" fill="${f}"/>`, // ball on a stand
      (x, y, f) => `<path d="M${x - 1} ${y - 26} q3 0 3 4 l-1 18 h-4 l-1 -18 q0 -4 3 -4z" fill="#c9915c" transform="rotate(18 ${x} ${y - 14})"/><rect x="${x - 7}" y="${y - 4}" width="14" height="3" fill="${f}"/>`, // a bat on a base
      (x, y, f) => `<path d="M${x} ${y - 24} l3 6 6 1 -4.5 4.5 1 6.5 -5.5 -3 -5.5 3 1 -6.5 -4.5 -4.5 6 -1z" fill="${f}"/><rect x="${x - 2}" y="${y - 9}" width="4" height="5" fill="${f}"/><rect x="${x - 7}" y="${y - 4}" width="14" height="3" fill="${f}"/>`, // star
    ];
    let out = `<svg class="cr-shelf" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><rect width="${W}" height="${H}" rx="8" fill="#4a2e17"/><rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="4" fill="#1c1410"/>`;
    for (let rI = 0; rI < rows; rI++) { const y = 12 + (rI + 1) * rowH; out += `<rect x="8" y="${y - 2}" width="${W - 16}" height="5" fill="#6b4423"/>`; }
    ids.forEach((id, i) => { const x = 26 + (i % per) * ((W - 52) / (per - 1)), y = 12 + (Math.floor(i / per) + 1) * rowH - 2, k = hash("trophy|" + id) % shapes.length;
      out += got.has(id) ? shapes[k](x, y, hash(id) % 3 ? gold : silver) : `<g opacity=".16">${shapes[k](x, y, "#c9ced8")}</g>`; });
    return out + `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="4" fill="url(#crGlass)" opacity=".18"/><defs><linearGradient id="crGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient></defs></svg>`;
  }

  /* ---------- October: a night park in bunting, the round on the banner, the series in lights ---------- */
  // o: { round (0-3), title, a, b (your colours), oa, ob (theirs), wa, wb, best, champ, out, seed }
  function october(o) {
    o = o || {}; const r = rng("oct|" + (o.seed || "") + "|" + o.round), a = o.a || "#1d3f8f", b = o.b || "#e8b23a", oa = o.oa || "#6b7280", gold = "#ffd257";
    const need = Math.ceil((o.best || 7) / 2), sid = "oc" + (hash(String(o.seed) + o.round + (o.champ ? "c" : "")) % 100000);
    // bunting: half-fans in your colours and gold along the upper deck
    const bunt = Array.from({ length: 9 }, (_, i) => { const x = 20 + i * 40, c1 = i % 2 ? a : gold; return `<path d="M${x - 16} 58 a16 14 0 0 0 32 0z" fill="${c1}"/><path d="M${x - 10} 58 a10 8 0 0 0 20 0z" fill="#f4f1ea"/><path d="M${x - 5} 58 a5 4 0 0 0 10 0z" fill="${i % 2 ? gold : a}"/>`; }).join("");
    const crowd = Array.from({ length: 90 }, (_, i) => `<circle cx="${4 + (i % 45) * 8}" cy="${84 - Math.floor(i / 45) * 7 - (i % 2)}" r="2.6" fill="${r() < 0.55 ? a : r() < 0.5 ? b : "#f4f1ea"}" opacity=".8"/>`).join("");
    const pips = (w, col, y) => Array.from({ length: need }, (_, i) => `<circle cx="${180 - (need - 1) * 9 + i * 18}" cy="${y}" r="6" fill="${i < w ? col : "none"}" stroke="${col}" stroke-width="2"/>`).join("");
    const confetti = o.champ ? Array.from({ length: 14 }, () => `<rect x="${(r() * 360).toFixed(0)}" y="${(r() * 150).toFixed(0)}" width="4" height="7" fill="${pick(r, [gold, a, b, "#f4f1ea"])}" transform="rotate(${Math.round(r() * 90)} ${(r() * 360).toFixed(0)} ${(r() * 150).toFixed(0)})"/>`).join("") : "";
    const cup = o.champ ? `<g transform="translate(76 -18) scale(1.3)"><path d="M168 98 h24 v8 a12 12 0 0 1 -24 0z M177 118 h6 v8 h-6z M171 126 h18 v5 h-18z" fill="${gold}"/></g>` : "";
    const lit = o.out ? 0.45 : 1;
    return `<svg class="cr-art cr-october" viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs><linearGradient id="${sid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04081a"/><stop offset="1" stop-color="#1b2550"/></linearGradient></defs><rect width="360" height="160" fill="url(#${sid})"/>${stars(r)}
      <path d="M0 52 Q180 30 360 52 V96 H0Z" fill="#2d3548"/>${crowd}<rect x="0" y="52" width="360" height="6" fill="#3c465e"/>${bunt}${lights(30, 6)}${lights(326, 6)}
      <rect y="96" width="360" height="64" fill="#2f7a3a" opacity="${lit}"/><path d="M180 160 L110 112 L180 98 L250 112Z" fill="#b9875a" opacity=".55"/>
      <rect x="96" y="10" width="168" height="22" rx="3" fill="#0b0f1c" stroke="${gold}" stroke-width="1.5"/><text x="180" y="26" font-size="12" text-anchor="middle" fill="${gold}" font-family="sans-serif" font-weight="900" letter-spacing="1.5">${esc(String(o.title || "OCTOBER").toUpperCase())}</text>
      ${o.wa != null ? `<rect x="${180 - need * 9 - 50}" y="104" width="${need * 18 + 64}" height="40" rx="6" fill="#0b0f1c" opacity=".85"/><text x="${180 - need * 9 - 14}" y="119" font-size="12" text-anchor="end" fill="${gold}" font-family="sans-serif" font-weight="800">${esc(o.usId || "YOU")}</text><text x="${180 - need * 9 - 14}" y="137" font-size="12" text-anchor="end" fill="#c9ced8" font-family="sans-serif" font-weight="800">${esc(o.themId || "OPP")}</text>${pips(o.wa, gold, 115)}${pips(o.wb || 0, "#c9ced8", 133)}` : ""}${cup}${confetti}</svg>`;
  }

  /* ---------- college pennants ---------- */
  function pennant(c) {
    const ini = String(c.name).split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
    return `<svg class="cr-pennant" viewBox="0 0 64 36" aria-hidden="true" focusable="false"><rect x="0" y="2" width="4" height="34" fill="#8a6a44"/><path d="M4 4 L62 18 L4 32z" fill="${c.a}"/><path d="M4 4 L62 18 L4 32" fill="none" stroke="${c.b}" stroke-width="2"/><text x="22" y="22.5" font-size="12" font-family="sans-serif" font-weight="900" fill="${c.b}" text-anchor="middle">${esc(ini)}</text></svg>`;
  }
  // a line about each campus, the same every time
  const CAMPUS = ["Brick dorms, a bell tower and a cage that's open all night.", "A cow pasture past the left field fence. The cows have seen a lot of homers.", "Sea air, a wooden press box and a coach who has won everywhere.",
    "A small town that shuts down on game days.", "Turf field, new weight room, and an equipment manager who irons the uniforms.", "The oldest ballpark in the conference. The dugouts flood. Nobody minds.",
    "Pine trees behind the outfield and a pep band that never stops.", "A city campus. You can see the skyline from the on-deck circle.", "Mountains in every direction. The ball carries.", "A lake behind right field. The record is four balls in one game."];
  const campus = (c) => CAMPUS[hash(c.id + c.name) % CAMPUS.length];
  // the four offers side by side: a line that suits the school's name when there is one, and never the same line twice
  const SUITS = [[/pine|timber|forest|wood/i, 6], [/mountain|summit|peak|granite|mesa|ridge|canyon/i, 8], [/lake/i, 9], [/coast|sea|harbor|bay|gulf|tide/i, 2], [/city|metro|capital/i, 7], [/plains|prairie|farm|valley/i, 1]];
  const campuses = (list) => { const used = new Set(), out = list.map((c) => { const m = SUITS.find(([re, k]) => re.test(c.name) && !used.has(k)); if (m) used.add(m[1]); return m ? m[1] : -1; });
    return out.map((k, i) => { if (k < 0) { k = hash(list[i].id + list[i].name) % CAMPUS.length; while (used.has(k)) k = (k + 1) % CAMPUS.length; used.add(k); } return CAMPUS[k]; }); };

  root.DingersCareerArt = { scene, face, pennant, campus, campuses, shelf, october, kindFor, KINDS, FILM };
  if (typeof module !== "undefined" && module.exports) module.exports = root.DingersCareerArt;
})(typeof self !== "undefined" ? self : globalThis);
