/* Dingers: the player cards. A card front is a photograph of the actual 3D player, in the uniform of that day, inside one of
   six designs: which one depends on what the card remembers. Everything printed on it was saved with the memory, so an old
   card never changes. Pure drawing: nothing here reads or writes the career. */
(function (root) {
  "use strict";
  const W = 1080, H = 1350, IN = 44; // the photo sits inside a border this wide
  const DESIGNS = {
    prospect: { tag: "PROSPECT", foil: ["#6ca2cc", "#ecffff", "#80accb", "#def5ff", "#7fb0d6"], pose: "face" },
    power: { tag: "LONG BALL", foil: ["#b8431f", "#ffd9a0", "#e8702c", "#fff0c9", "#b8431f"], pose: "swing" },
    debut: { tag: "THE SHOW", foil: ["#8f97a6", "#ffffff", "#aab4c6", "#f3f7ff", "#8f97a6"], pose: "hero" },
    honor: { tag: "HONORS", foil: ["#af7029", "#fff4b6", "#d49539", "#fff9de", "#af7029"], pose: "hero" },
    legend: { tag: "CAREER", foil: ["#6d4a22", "#e2bd7b", "#94692f", "#f0d9a4", "#6d4a22"], pose: "face" },
    base: { tag: "", foil: ["#8b98ad", "#f2f6fb", "#a4b1c4", "#ffffff", "#8b98ad"], pose: "stance" },
  };
  // which design a memory gets
  function designOf(kind, m) {
    const id = String((m && m.id) || "");
    if (kind === "retire" || /^(retire|hof|rafters)$/.test(id)) return "legend";
    if (/^(proHR|mlbHR)$/.test(id)) return "power";
    if (/^(debut|callup)$/.test(id)) return "debut";
    if (/^(aim-|mvp|allstar|champ|captain|week|summer)/.test(id)) return "honor";
    if (/^(commit|draft|lv)/.test(id)) return "prospect";
    return "base";
  }
  const poseOf = (kind, m) => (/^(draft|lv)/.test(String((m && m.id) || "")) ? "stance" : DESIGNS[designOf(kind, m)].pose);
  // the number on the back of the card: the year and the game it happened in, so it is the same forever
  function serial(m, car) {
    // Several events can share the same game. Use the immutable event ID,
    // independent of book order, player name and the selected privacy mode.
    const code = m ? Array.from(String(m.id)).reduce((v,ch)=>
      (Math.imul(v,31)+ch.codePointAt(0))>>>0,0).toString(36).toUpperCase() : "NOW";
    return `DG ${m ? m.y : car.year}-${String(m ? m.n || 0 : car.n || 0).padStart(3, "0")}-${code}`;
  }
  const lum = (h) => { const n = parseInt(String(h).replace("#", ""), 16) || 0; return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const font = (w, s) => `${w} ${s}px "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif`;

  function foilOf(g, d, x0, y0, x1, y1) { const f = g.createLinearGradient(x0, y0, x1, y1); d.foil.forEach((c, i) => f.addColorStop(i / (d.foil.length - 1), c)); return f; }
  // text that shrinks to its space instead of being squeezed
  function fit(g, text, x, y, size, max, weight = 900) {
    let s = size; g.font = font(weight, s);
    while (s > size * 0.45 && g.measureText(text).width > max) { s -= 2; g.font = font(weight, s); }
    g.fillText(text, x, y, max); return s;
  }
  // the diamond with your spot on the field lit up
  const SPOT = { P: [0, 0.06], C: [0, 0.62], "1B": [0.52, 0.02], "2B": [0.24, -0.3], SS: [-0.24, -0.3], "3B": [-0.52, 0.02], LF: [-0.66, -0.62], CF: [0, -0.84], RF: [0.66, -0.62] };
  function field(g, x, y, r, pos, color) {
    g.save(); g.translate(x, y);
    g.lineWidth = r * 0.07; g.strokeStyle = "rgba(255,255,255,.85)"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(0, r * 0.62); g.lineTo(-r * 0.98, -r * 0.36); g.quadraticCurveTo(0, -r * 1.55, r * 0.98, -r * 0.36); g.closePath();
    g.fillStyle = "rgba(5,16,32,.72)"; g.fill(); g.stroke();
    g.beginPath(); for (const [a, b] of [[0, 0.62], [0.42, 0.16], [0, -0.28], [-0.42, 0.16]]) g.lineTo(a * r, b * r); g.closePath(); g.lineWidth = r * 0.045; g.stroke();
    const p = SPOT[pos];
    if (p) { g.beginPath(); g.arc(p[0] * r, p[1] * r, r * 0.17, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = r * 0.05; g.strokeStyle = "#fff"; g.stroke(); }
    g.restore();
  }
  function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }

  // the old jersey drawing, for a phone that can't show the 3D park
  function jersey(g, ink, trim, num) {
    g.beginPath();
    for (const [x, y] of [[435, 290], [320, 330], [170, 487], [287, 592], [340, 543], [340, 792], [740, 792], [740, 543], [793, 592], [910, 487], [760, 330], [645, 290]]) g.lineTo(x, y);
    g.quadraticCurveTo(540, 420, 435, 290); g.closePath(); g.fillStyle = ink; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 10; g.stroke();
    g.save(); g.clip(); g.fillStyle = "#ffffff12"; for (let x = 160; x < 920; x += 28) g.fillRect(x, 280, 3, 520);
    g.fillStyle = trim; for (const x of [173, 770]) { g.fillRect(x, 505, 138, 13); g.fillRect(x, 525, 138, 5); } g.fillRect(339, 755, 403, 5); g.fillRect(339, 768, 403, 10); g.restore();
    g.textAlign = "center"; g.fillStyle = "#fff"; fit(g, String(num), 540, 705, 242, 342);
  }

  /* o: { design, photo, name, num, pos, team, year, title, scope, stats, ink, trim, serial, edition, bats, throws, level } */
  function front(cv, o) {
    const g = cv.getContext("2d"), d = DESIGNS[o.design], legend = o.design === "legend", foil = foilOf(g, d, 0, 0, W, H);
    const accent = lum(o.trim) > 0.42 ? o.trim : "#ffd17a", ink = lum(o.ink) > 0.45 ? "#14233c" : o.ink; // white lettering always has something dark under it
    g.fillStyle = foil; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(IN, IN, W - 2 * IN, H - 2 * IN); g.clip();
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#0b1a31"); bg.addColorStop(0.55, ink); bg.addColorStop(1, "#0a1428"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (o.photo) { // fill the window, keeping the player's head where it was framed
      const w = W - 2 * IN, h = H - 2 * IN, k = Math.max(w / o.photo.width, h / o.photo.height), pw = o.photo.width * k, ph = o.photo.height * k;
      g.imageSmoothingQuality = "high"; g.drawImage(o.photo, IN + (w - pw) / 2, IN + (h - ph) / 2, pw, ph);
    } else jersey(g, ink, accent, o.num);
    if (legend) { g.globalCompositeOperation = "color"; g.fillStyle = "rgba(150,104,52,.82)"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }
    // light coming off the foil: rays on an honor, streaks behind a home run, one soft sheen on the rest. Kept off the face
    g.globalCompositeOperation = "screen";
    if (o.design === "honor" || o.design === "debut") {
      g.save(); g.translate(540, 520);
      for (let i = 0; i < 28; i++) { g.rotate(Math.PI / 14); const r = g.createLinearGradient(0, 300, 0, 1000); r.addColorStop(0, "rgba(255,236,170,0)"); r.addColorStop(1, o.design === "honor" ? "rgba(255,214,120,.5)" : "rgba(200,222,255,.38)"); g.fillStyle = r; g.beginPath(); g.moveTo(-6, 300); g.lineTo(6, 300); g.lineTo(46, 1000); g.lineTo(-46, 1000); g.fill(); }
      g.restore();
    } else if (o.design === "power") {
      for (let i = 0; i < 9; i++) { const y = 90 + i * 118, r = g.createLinearGradient(0, 0, 420, 0), flip = i % 2; r.addColorStop(0, "rgba(255,140,50,.5)"); r.addColorStop(1, "rgba(255,140,50,0)"); g.save(); if (flip) { g.translate(W, 0); g.scale(-1, 1); } g.fillStyle = r; g.beginPath(); g.moveTo(0, y); g.lineTo(330 + (i * 61) % 90, y - 40); g.lineTo(0, y + 26 + (i * 17) % 22); g.fill(); g.restore(); }
    } else { const r = g.createLinearGradient(80, 0, 760, 620); r.addColorStop(0.3, "rgba(255,255,255,0)"); r.addColorStop(0.42, "rgba(255,255,255,.17)"); r.addColorStop(0.5, "rgba(255,255,255,.04)"); r.addColorStop(0.56, "rgba(255,255,255,.12)"); r.addColorStop(0.66, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, W, 760); }
    g.globalCompositeOperation = "source-over";
    const top = g.createLinearGradient(0, IN, 0, 250); top.addColorStop(0, "rgba(4,12,26,.86)"); top.addColorStop(1, "rgba(4,12,26,0)"); g.fillStyle = top; g.fillRect(0, 0, W, 250);
    const low = g.createLinearGradient(0, 760, 0, 1010); low.addColorStop(0, "rgba(4,12,26,0)"); low.addColorStop(1, "rgba(4,12,26,.94)"); g.fillStyle = low; g.fillRect(0, 760, W, H);

    // the nameplate: a slanted slab in the club's color for most, a plaque for a career
    if (legend) { g.fillStyle = "#2b1d10"; g.fillRect(96, 912, 888, 268); g.strokeStyle = foil; g.lineWidth = 6; g.strokeRect(108, 924, 864, 244); for (const x of [130, 950]) for (const y of [946, 1146]) { g.fillStyle = foil; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); } }
    else { g.fillStyle = foil; g.beginPath(); g.moveTo(0, 932); g.lineTo(W, 892); g.lineTo(W, 1070); g.lineTo(0, 1096); g.fill(); g.fillStyle = ink; g.beginPath(); g.moveTo(0, 942); g.lineTo(W, 902); g.lineTo(W, 1061); g.lineTo(0, 1087); g.fill(); g.fillStyle = "rgba(4,12,26,.3)"; g.fill(); }
    if (o.design === "prospect") { // the season's prospects wear their level down the side
      g.save(); g.fillStyle = "rgba(4,12,26,.78)"; g.fillRect(IN, 150, 92, 700); g.fillStyle = foil; g.fillRect(IN + 92, 150, 6, 700); g.translate(IN + 66, 500); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillStyle = "#fff"; fit(g, `${d.tag}  •  ${o.level}`, 0, 0, 56, 660); g.restore();
    }
    // top line
    g.textAlign = "left"; g.fillStyle = "#fff"; g.font = `italic ${font(900, 58)}`; g.fillText("DINGERS", 84, 122);
    g.textAlign = "right"; g.font = font(900, 58); g.fillStyle = accent; g.fillText(String(o.year), 996, 122);
    if (d.tag && o.design !== "prospect") { g.textAlign = "center"; const t = o.design === "legend" && o.hof ? "HALL OF FAME" : d.tag; g.font = font(900, 42); const w = Math.min(420, g.measureText(t).width + 88); g.fillStyle = foil; g.beginPath(); g.moveTo(540 - w / 2, 80); g.lineTo(540 + w / 2, 80); g.lineTo(540 + w / 2 - 22, 134); g.lineTo(540 - w / 2 + 22, 134); g.fill(); g.fillStyle = "#1a1208"; fit(g, t, 540, 121, 42, w - 60); }
    // name, club, spot on the field
    const cx = 540; g.fillStyle = "#fff";
    if (legend) { g.textAlign = "center"; fit(g, o.name.toUpperCase(), cx, 1032, 104, 800); g.fillStyle = "#f0d9a4"; fit(g, `${o.pos}  •  ${o.team}`, cx, 1112, 48, 800, 700); }
    else {
      g.save(); g.textAlign = "left"; g.translate(0, 0); g.transform(1, -0.034, 0, 1, 0, 0); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 8;
      fit(g, o.name.toUpperCase(), 250, 1042, 108, 610); g.restore();
      field(g, 152, 1010, 82, o.pos, accent);
      g.textAlign = "right"; g.fillStyle = "#fff"; g.save(); g.transform(1, -0.034, 0, 1, 0, 0); fit(g, String(o.num), 1004, 1046, 112, 130); g.restore();
      g.textAlign = "left"; g.fillStyle = accent; fit(g, `${o.pos}  •  ${o.team}`, 84, 1146, 46, 912, 800);
    }
    // what the card is for, and the line as it stood that day
    g.textAlign = legend ? "center" : "left"; g.fillStyle = "#fff"; if (o.title) fit(g, o.title.toUpperCase(), legend ? cx : 84, legend ? 1228 : 1204, legend ? 40 : 48, 912);
    g.fillStyle = "rgba(255,255,255,.92)"; const s = o.stats; fit(g, s && s.ab ? `${o.scope}   ${o.avg} AVG   ${s.hr} HR   ${s.rbi} RBI` : "THE JOURNEY BEGINS", legend ? cx : 84, legend ? 1280 : 1262, 42, 912, 700);
    g.restore();
    g.lineWidth = 3; g.strokeStyle = "rgba(4,12,26,.65)"; g.strokeRect(IN, IN, W - 2 * IN, H - 2 * IN);
    if (o.design === "honor" || legend) { g.fillStyle = "#1a1208"; for (const [x, y] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]]) star(g, x, y, 15); }
    return cv;
  }

  function back(cv, o) {
    const g = cv.getContext("2d"), d = DESIGNS[o.design], foil = foilOf(g, d, 0, 0, W, H), ink = lum(o.ink) > 0.45 ? "#14233c" : o.ink;
    g.fillStyle = foil; g.fillRect(0, 0, W, H);
    g.fillStyle = "#f3ecdc"; g.fillRect(IN, IN, W - 2 * IN, H - 2 * IN); // card stock: the back of a card is paper
    g.fillStyle = ink; g.fillRect(IN, IN, W - 2 * IN, 236);
    field(g, 170, 176, 84, o.pos, lum(o.trim) > 0.42 ? o.trim : "#ffd17a");
    g.textAlign = "left"; g.fillStyle = "#fff"; fit(g, o.name.toUpperCase(), 290, 160, 84, 700); fit(g, `#${o.num}  •  ${o.pos}  •  ${o.team}`, 290, 228, 44, 700, 700);
    g.fillStyle = "#1c2636"; let y = 356; fit(g, `${o.title ? o.title + "  •  " : ""}${o.year}`, 92, y, 52, 896);
    y += 58; g.fillStyle = "#4a5568"; fit(g, [o.bats && `Bats ${o.bats}`, o.throws && `Throws ${o.throws}`, o.height, o.town && `From ${o.town}`].filter(Boolean).join("   •   ") || o.scope, 92, y, 40, 896, 700);
    y += 74; g.fillStyle = ink; g.fillRect(92, y - 46, 896, 64); g.fillStyle = "#fff"; fit(g, `${o.scope.toUpperCase()} BATTING`, 116, y, 42, 850);
    const s = o.stats; [["HITS", s.h], ["AT-BATS", s.ab], ["AVERAGE", s.ab ? o.avg : "—"], ["HOME RUNS", s.hr], ["RUNS BATTED IN", s.rbi]].forEach(([label, v], i) => {
      const yy = y + 88 + i * 84; if (i % 2 === 0) { g.fillStyle = "rgba(20,35,60,.07)"; g.fillRect(92, yy - 56, 896, 84); }
      g.textAlign = "left"; g.fillStyle = "#1c2636"; g.font = font(700, 44); g.fillText(label, 116, yy); g.textAlign = "right"; g.fillStyle = ink; g.font = font(900, 60); g.fillText(String(v ?? "—"), 964, yy + 4);
    });
    // what was written down that day, in as many lines as fit
    if (o.story) { g.textAlign = "left"; g.fillStyle = "#1c2636"; let size = 42, rows; do { g.font = `italic ${font(400, size)}`; rows = []; let line = ""; for (const w of o.story.split(/\s+/)) { const t = line ? line + " " + w : w; if (g.measureText(t).width > 896 && line) { rows.push(line); line = w; } else line = t; } rows.push(line); size -= 2; } while (rows.length > 5 && size > 38); if (rows.length > 5) { rows.length = 5; rows[4] = rows[4].replace(/\s+\S*$/, "") + "…"; } rows.forEach((r, i) => g.fillText(r, 92, 1004 + i * 50)); }
    g.fillStyle = ink; g.fillRect(IN, H - IN - 92, W - 2 * IN, 92); g.fillStyle = "#fff"; g.textAlign = "left"; g.font = font(900, 42); g.fillText(o.serial, 84, H - 76, 515); g.textAlign = "right"; g.font = font(700, 38); g.fillText(o.edition || "nathanskown.dev", 996, H - 76);
    return cv;
  }
  const api = { DESIGNS, designOf, poseOf, serial, front, back };
  root.DingersCareerCards = api; if (typeof module !== "undefined") module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
