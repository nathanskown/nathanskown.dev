/* "Your game card" on the Games page: one stub per game, filled from what each game already saves in this browser.
   Read only: it never writes to a game's save, and a missing or damaged save shows as not played. */
(function () {
  "use strict";
  var row = document.getElementById("gcRow"), sum = document.getElementById("gcSum");
  if (!row || !document.documentElement.classList.contains("modern")) return;
  var esc = MX.esc;
  var read = function (k) { try { var v = JSON.parse(localStorage.getItem(k)); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  var obj = function (v) { return v && typeof v === "object" ? v : {}; };
  var num = function (v) { return typeof v === "number" && isFinite(v) && v > 0 ? v : 0; };
  var n = function (v) { return Math.round(v).toLocaleString("en-US"); };
  var many = function (v, one, more) { return n(v) + " " + (v === 1 ? one : more || one + "s"); };
  var d = new Date(), two = function (x) { return String(x).padStart(2, "0"); };
  var today = d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());   // Dingers and Zombie Tower use the player's own day

  function music(game, name, href, icon) {
    var g = MX.stats.get(game), t = MX.stats.dailyToday(game);
    return { name: name, href: href, icon: icon, played: !!(g && num(g.plays)), today: t ? t.dailyScore + " / " + t.dailyMax : "",
      big: g && g.bestMax ? g.best + " / " + g.bestMax : "", bigK: "Best round", more: g ? [many(num(g.plays), "round") + " played"] : [] };
  }
  function dingers() {
    var s = read("dingers.v2"), days = obj(s.days), derby = obj(s.derby);
    var done = Object.keys(days).filter(function (k) { return obj(days[k]).done; });
    var best = 0, wins = 0;
    done.forEach(function (k) { best = Math.max(best, num(days[k].pts)); if (days[k].end === "win") wins++; });
    var t = obj(days[today]), more = [];
    if (done.length) more.push(many(done.length, "daily", "dailies") + " finished, " + many(wins, "walk-off"));
    if (num(derby.best)) more.push("Derby best: " + many(derby.best, "point"));
    return { name: "Dingers", href: "/wip/dingers/", icon: "ball", played: !!(done.length || num(derby.best)), today: t.done ? many(num(t.pts), "point") : "",
      big: done.length ? many(best, "point") : num(derby.best) ? many(derby.best, "point") : "", bigK: done.length ? "Best daily" : "Best Derby", more: done.length ? more : [] };
  }
  function tower() {
    var m = read("zombieTower.meta.v1"), t = obj(obj(m.daily)[today]), more = [];
    var won = num(m.wins);
    try { if (localStorage.getItem("zombieTower.conquered")) won = Math.max(won, 1); } catch (e) { /* storage blocked */ }
    if (won) more.push("Reached the roof " + (won === 1 ? "once" : n(won) + " times"));
    if (num(m.kills)) more.push("Most zombies in a climb: " + n(m.kills));
    if (num(m.dailyBest)) more.push("Best daily: " + n(m.dailyBest));
    return { name: "Zombie Tower", href: "/wip/zombie-tower/", icon: "tower", played: !!(num(m.best) || won || num(m.dailyBest) || num(m.elevatorWins)), today: num(t.score) ? n(t.score) : "",
      big: num(m.best) ? "Floor " + n(m.best) : "", bigK: "Highest floor", more: more };
  }
  var I = {
    note: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    face: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="M6 5.5c3 4 3 9 0 13M18 5.5c-3 4-3 9 0 13"/>',
    tower: '<path d="M6 21V4h12v17M3 21h18M10 8h.01M14 8h.01M10 12h.01M14 12h.01M11 21v-4h2v4"/>'
  };
  function draw() {
    var all = [music("track", "Guess the Track", "/music/track/", "note"), music("artist", "Guess the Artist", "/music/artist/", "face"), dingers(), tower()];
    var got = all.filter(function (g) { return g.today; }).length, any = all.some(function (g) { return g.played; });
    sum.innerHTML = any ? "<b>" + got + " of 4</b> dailies played today" : "Play any game and its best score is kept here.";
    row.innerHTML = all.map(function (g) {
      return '<li class="gc-stub' + (g.today ? " done" : "") + '"><a href="' + g.href + '"><span class="gc-h"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[g.icon] + "</svg><b>" + esc(g.name) + "</b></span>" +
        (g.big ? '<span class="gc-k">' + g.bigK + '</span><span class="gc-v">' + esc(g.big) + "</span>" : '<span class="gc-k">' + (g.played ? "Played" : "Not played yet") + '</span><span class="gc-v gc-0">—</span>') +
        '<span class="gc-m">' + g.more.map(esc).join("<br>") + "</span>" +
        '<span class="gc-t">' + (g.today ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Today: ' + esc(g.today) : "Today’s daily: not played") + "</span></a></li>";
    }).join("");
  }
  draw();
  // coming back from a game with the Back button shows this page from memory: read the saves again
  addEventListener("pageshow", function (e) { if (e.persisted) draw(); });
  addEventListener("storage", draw);
})();
