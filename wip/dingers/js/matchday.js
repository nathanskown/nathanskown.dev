/* Dingers: the television side of Three Innings. The matchup board before the first pitch (both clubs, both starters, both
   lineups), who is due up each half, and the Player of the Game's card. Words and markup only: names come from clubhouse.js,
   numbers from the game itself, and nothing here is saved or changes a pitch. */
(function (root) {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const surname = (n) => String(n || "").split(" ").slice(1).join(" ") || String(n || "");
  const KIND = { slugger: "Slugger", contact: "Contact", patient: "Patient", free: "Free swinger", low: "Low ball", high: "High ball" };
  const color = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : "#3a5f8a");

  // o: { me:{id,name,color}, opp:{...}, scout (clubhouse.scout), mine (your nine), arm (your pitcher), sc, bat, num, jersey }
  function versus(o) {
    const S = o.scout, met = S.met, club = (t, arm, a, side) => `<div class="mu-club" style="--c:${color(t.color)}"><b>${esc(t.id)}</b><span>${esc(t.name)}</span>
      ${arm ? `<p><small>${side}</small>${esc(surname(arm.name))}<em>${a.ph === "L" ? "Left" : "Right"}-handed${a.velo ? ` · to ${a.velo + 1} mph` : ""}</em></p>` : ""}</div>`;
    const list = (nine, f) => `<ol>${nine.map((p, i) => `<li>${esc(surname(p.name))}<small>${esc(f(p, i))}</small></li>`).join("")}</ol>`;
    return `<div class="mu-top">${club(o.opp, S.starter, o.sc.starter, "Starting")}<i aria-hidden="true">at</i>${club(o.me, o.bat ? null : o.arm, o.sc.arm || {}, "You throw as")}</div>
      <p class="mu-note">${met && met.w + met.l ? (met.w > met.l ? `You lead this matchup ${met.w}-${met.l}.` : met.w < met.l ? `They lead this matchup ${met.l}-${met.w}.` : `This matchup is even, ${met.w}-${met.l}.`) : "First time you've met."} ${esc(S.style)} Watch <b>${esc(surname(S.watch.name))}</b>, who ${esc(S.watch.habit)}.</p>
      <details class="mu-nines"><summary>Lineups</summary><div><section><h4>${esc(o.opp.name)}</h4>${list(S.lineup, (p) => `${p.bats} · ${KIND[p.kind] || ""}`)}</section><section><h4>${esc(o.me.name)}</h4>${list(o.mine, (p) => `${p.bats} · ${p.pos}`)}</section></div></details>`;
  }
  // the next three hitters. nine: the lineup, at: whose turn it is
  function dueUp(nine, at) {
    const next = [0, 1, 2].map((i) => nine[(at + i) % nine.length]).filter(Boolean);
    return next.length ? `<p class="mu-due"><small>Due up</small>${next.map((p) => `<span>${esc(surname(p.name))}<em>${p.bats}</em></span>`).join("")}</p>` : "";
  }
  // G: scorebook's star(). club: { id, name, color, second }
  function starCard(G, club) {
    if (!G) return "";
    return `<div class="mu-star" style="--c:${color(club.color)};--d:${color(club.second)}"><small>Player of the Game</small><b>${esc(G.name)}</b><span>${esc(club.name)} · ${G.role === "arm" ? "On the mound" : "At the plate"}</span>
      <ul>${G.line.split(", ").slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p>${esc(G.why)}</p></div>`;
  }
  const api = { versus, dueUp, starCard, surname };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersMatchday = api;
})(typeof self !== "undefined" ? self : globalThis);
