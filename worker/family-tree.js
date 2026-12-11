// Layout of the private family archive's big tree (/family/). Pure functions, no database and no HTML: given people
// and relationships it works out generations, the four grandparent lines of the archive's root person, and x/y
// positions for a classic top-down chart (oldest generation at the top, couples side by side, children hanging
// below their parents). worker/family-pages.js draws the result.

export const BOX = { w: 204, h: 86 };   // one name plaque (sized so names read at 19px and years at 15px)
const SPOUSE_GAP = 26;                    // between husband and wife (room for the marriage link)
const UNIT_GAP = 40;                      // between neighbouring couples or single people
const ROW_H = 148;                        // top of one generation to the top of the next
const MARGIN = 60;

/* ---------- graph ---------- */

export function familyGraph(persons, rels) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const parents = new Map(), kids = new Map(), spouses = new Map(), sibs = new Map(), status = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(v)) m.get(k).push(v); };
  for (const r of rels) {
    const a = r.person_a, b = r.person_b;
    if (!byId.has(a) || !byId.has(b) || a === b) continue;
    status.set(linkKey(r.type, a, b), r.status === "confirmed" ? "confirmed" : r.status ? "unconfirmed" : null);
    if (r.type === "parent") { add(kids, a, b); add(parents, b, a); }
    else if (r.type === "spouse") { add(spouses, a, b); add(spouses, b, a); }
    else if (r.type === "sibling") { add(sibs, a, b); add(sibs, b, a); }
  }
  const get = (m, id) => m.get(id) || [];
  return {
    byId, persons,
    parentsOf: (id) => get(parents, id), kidsOf: (id) => get(kids, id),
    spousesOf: (id) => get(spouses, id), sibsOf: (id) => get(sibs, id),
    // "confirmed", "unconfirmed", or null when the data carried no status
    statusOf: (type, a, b) => status.get(linkKey(type, a, b)) ?? null,
  };
}
const linkKey = (type, a, b) => (type === "parent" ? `${type}|${a}|${b}` : `${type}|${[a, b].sort().join("|")}`);

function walk(start, next) {
  const seen = new Set(), stack = [...start];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const n of next(id)) if (!seen.has(n)) stack.push(n);
  }
  return seen;
}

export const ancestorsOf = (g, id) => { const s = walk(g.parentsOf(id), g.parentsOf); s.delete(id); return s; };
export const descendantsOf = (g, id) => { const s = walk(g.kidsOf(id), g.kidsOf); s.delete(id); return s; };

// The archive's own person (the tree is drawn around them). Stored in the database's settings table; without it, the
// living person with the most ancestors on record, which is the youngest generation of the best-researched family.
export function chooseRoot(g, stored) {
  if (stored && g.byId.has(stored)) return stored;
  let best = null, n = -1;
  for (const p of [...g.persons].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!p.is_living) continue;
    const k = ancestorsOf(g, p.id).size;
    if (k > n) { best = p.id; n = k; }
  }
  return best || (g.persons[0] && g.persons[0].id) || null;
}

const surname = (p) => (p && (p.maiden_name || p.married_name)) || "";
// a man has no married name in this archive, so a parent without one is drawn first (on the left)
const fatherFirst = (g) => (a, b) => (g.byId.get(a).married_name ? 1 : 0) - (g.byId.get(b).married_name ? 1 : 0) || a.localeCompare(b);
export const lineKey = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "line";

// The root person's four grandparents, each with everyone on that side: the grandparent's ancestors, all of their
// descendants (aunts, uncles, cousins, and the root's own family), the spouses of all of those, and anyone recorded as
// a sibling of one of them.
export function familyLines(g, root) {
  if (!root) return [];
  const gps = [];
  for (const parent of [...g.parentsOf(root)].sort(fatherFirst(g))) gps.push(...[...g.parentsOf(parent)].sort(fatherFirst(g)));
  const used = new Set();
  return gps.map((gp) => {
    const top = new Set([gp, ...ancestorsOf(g, gp)]);
    const members = new Set(top);
    for (const a of top) for (const d of descendantsOf(g, a)) members.add(d);
    for (const m of [...members]) for (const x of [...g.spousesOf(m), ...g.sibsOf(m)]) members.add(x);
    const p = g.byId.get(gp);
    let key = lineKey(surname(p) || p.given_name);
    while (used.has(key)) key += "-2";
    used.add(key);
    return { key, gp, surname: surname(p) || p.given_name, given: p.given_name, members };
  });
}

/* ---------- layout ---------- */

// generations by walking out from one person: parents one row up, children one row down, spouses and siblings on the
// same row. The first answer for each person wins, so a loop in the data cannot move anyone twice.
function generations(g, ids, start) {
  const gen = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift(), k = gen.get(id);
    const step = (list, d) => { for (const n of list) if (ids.has(n) && !gen.has(n)) { gen.set(n, k + d); queue.push(n); } };
    step(g.spousesOf(id), 0); step(g.sibsOf(id), 0); step(g.parentsOf(id), -1); step(g.kidsOf(id), 1);
  }
  return gen;
}

// Lays out the people in `ids`. Returns positions (top-left corner of each plaque), the lines between them and the
// size of the whole drawing. `side` gives each person a number (their line, left to right) used for the first order.
export function layoutTree(g, ids, root, side = () => 0) {
  ids = new Set([...ids].filter((id) => g.byId.has(id)));
  const out = { pos: new Map(), gen: new Map(), couples: [], families: [], siblings: [], width: 0, height: 0, looseRow: null };
  if (!ids.size) return out;

  // main tree from the root; anyone not connected to it goes on one extra row at the bottom
  const start = ids.has(root) ? root : [...ids].sort()[0];
  const gen = generations(g, ids, start);
  const loose = [...ids].filter((id) => !gen.has(id)).sort((a, b) => (g.byId.get(a).birth_year || 9999) - (g.byId.get(b).birth_year || 9999) || a.localeCompare(b));
  const minGen = Math.min(...gen.values()), maxGen = Math.max(...gen.values());
  const rows = [];
  for (let k = minGen; k <= maxGen; k++) rows.push([]);
  for (const [id, k] of gen) rows[k - minGen].push(id);

  // couples (and chains of marriages) on one row become one unit that moves together
  const unitOf = new Map();
  const units = rows.map((row) => {
    const inRow = new Set(row), seen = new Set(), list = [];
    for (const id of row) {
      if (seen.has(id)) continue;
      const group = [...walk([id], (x) => g.spousesOf(x).filter((s) => inRow.has(s)))];
      group.forEach((x) => seen.add(x));
      // order a chain so each spouse sits next to the one they married: start from an end of the chain
      const deg = (x) => g.spousesOf(x).filter((s) => group.includes(s)).length;
      const ends = group.filter((x) => deg(x) <= 1).sort();
      const ordered = [], done = new Set();
      const visit = (x) => { if (done.has(x)) return; done.add(x); ordered.push(x); g.spousesOf(x).filter((s) => group.includes(s)).sort().forEach(visit); };
      visit(ends[0] || group.sort()[0]);
      group.forEach(visit);
      const u = { members: ordered, x: 0 };
      ordered.forEach((x) => unitOf.set(x, u));
      list.push(u);
    }
    return list;
  });

  const birth = (id) => g.byId.get(id).birth_year || 9999;
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  // first order: by line (left to right), then by birth year
  for (const row of units) {
    row.forEach((u) => { u.key = avg(u.members.map(side)); u.b = Math.min(...u.members.map(birth)); });
    row.sort((a, b) => a.key - b.key || a.b - b.b || a.members[0].localeCompare(b.members[0]));
  }

  const width = (u) => u.members.length * BOX.w + (u.members.length - 1) * SPOUSE_GAP;
  const offset = (u, id) => u.members.indexOf(id) * (BOX.w + SPOUSE_GAP);
  const cx = (id) => { const u = unitOf.get(id); return u.x + offset(u, id) + BOX.w / 2; };
  const rowOf = (id) => gen.get(id) - minGen;
  const pack = (row) => { let x = 0; for (const u of row) { u.x = x; x += width(u) + UNIT_GAP; } };

  // reorder each row by where its relatives sit (parents for a downward pass, children for an upward one)
  const index = new Map();
  const reindex = () => units.forEach((row) => row.forEach((u, i) => u.members.forEach((m, j) => index.set(m, i + j / (u.members.length + 1)))));
  const sweep = (r, rel, dir) => {
    const row = units[r];
    for (const u of row) {
      const near = u.members.flatMap((m) => rel(m).filter((x) => gen.has(x) && rowOf(x) === r + dir).map((x) => index.get(x)));
      u.bary = near.length ? avg(near) : null;
      // husband and wife: the one whose own family sits further left goes on the left
      if (u.members.length === 2) {
        const at = (m) => { const n = rel(m).filter((x) => gen.has(x) && rowOf(x) === r + dir).map((x) => index.get(x)); return n.length ? avg(n) : null; };
        const [a, b] = u.members, pa = at(a), pb = at(b);
        if (pa != null && pb != null && pa > pb) u.members.reverse();
      }
    }
    const cur = row.map((u, i) => (u.bary == null ? i : u.bary));
    const order = row.map((u, i) => [u, cur[i], i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
    units[r] = order;
  };
  for (let it = 0; it < 6; it++) {
    reindex();
    for (let r = 1; r < units.length; r++) { sweep(r, g.parentsOf, -1); reindex(); }
    for (let r = units.length - 2; r >= 0; r--) { sweep(r, g.kidsOf, 1); reindex(); }
  }
  // the four lines keep their left-to-right order on the rows above the root (ancestors never cross sides)
  units.forEach((row) => row.forEach((u) => { u.key = avg(u.members.map(side)); }));
  const rootRow = gen.has(root) ? rowOf(root) : units.length;
  for (let r = 0; r < Math.min(rootRow, units.length); r++) {
    const idx = new Map(units[r].map((u, i) => [u, i]));
    units[r].sort((a, b) => a.key - b.key || idx.get(a) - idx.get(b));
  }
  units.forEach(pack);

  // x positions. Each unit is pulled toward the middle of its parents above and its children below. For one row at a
  // time, the best positions that keep the row's order and spacing are found exactly (isotonic regression by "pool
  // adjacent violators"); repeating that row by row settles on a tidy chart instead of spreading it out.
  const place = (row, want, wt) => {
    const n = row.length;
    if (!n) return;
    const s = new Array(n);
    for (let i = 0, acc = 0; i < n; i++) { s[i] = acc; acc += width(row[i]) + UNIT_GAP; }
    const blocks = [];
    for (let i = 0; i < n; i++) {
      blocks.push({ v: want[i] - s[i], w: wt[i], n: 1 });
      while (blocks.length > 1 && blocks[blocks.length - 2].v > blocks[blocks.length - 1].v) {
        const b = blocks.pop(), a = blocks[blocks.length - 1];
        a.v = (a.v * a.w + b.v * b.w) / (a.w + b.w); a.w += b.w; a.n += b.n;
      }
    }
    let i = 0;
    for (const b of blocks) for (let k = 0; k < b.n; k++, i++) row[i].x = b.v + s[i];
  };
  const pull = (u, r) => {
    let sum = 0, w = 0;
    for (const m of u.members) {
      const up = g.parentsOf(m).filter((x) => gen.has(x) && rowOf(x) === r - 1);
      if (up.length) { sum += 3 * (avg(up.map(cx)) - offset(u, m) - BOX.w / 2); w += 3; }
      const down = g.kidsOf(m).filter((x) => gen.has(x) && rowOf(x) === r + 1);
      if (down.length) { sum += avg(down.map(cx)) - width(u) / 2; w += 1; }
    }
    return w ? [sum / w, w] : [u.x, 0.05];
  };
  for (let it = 0; it < 40; it++) {
    const order = it % 2 ? [...units.keys()].reverse() : [...units.keys()];
    for (const r of order) {
      const t = units[r].map((u) => pull(u, r));
      place(units[r], t.map((x) => x[0]), t.map((x) => x[1]));
    }
  }

  // shift everything so the drawing starts at the margin
  const all = units.flat();
  const minX = Math.min(...all.map((u) => u.x));
  all.forEach((u) => { u.x += MARGIN - minX; });
  units.forEach((row, r) => row.forEach((u) => u.members.forEach((m) => {
    out.pos.set(m, { x: Math.round(u.x + offset(u, m)), y: MARGIN + r * ROW_H });
    out.gen.set(m, r);
  })));

  // people not connected to the main tree: each group gets a small tree of its own (so parents still sit above
  // their children), the groups side by side below the main tree
  const subCouples = [];
  if (loose.length) {
    const ls = new Set(loose), seen = new Set(), groups = [];
    for (const id of loose) {
      if (seen.has(id)) continue;
      const group = walk([id], (x) => [...g.spousesOf(x), ...g.parentsOf(x), ...g.kidsOf(x), ...g.sibsOf(x)].filter((s) => ls.has(s)));
      group.forEach((x) => seen.add(x));
      groups.push(group);
    }
    out.looseRow = MARGIN + units.length * ROW_H + 40;
    const mainW = Math.max(...[...out.pos.values()].map((q) => q.x + BOX.w), 0);
    const subs = groups.map((grp) => layoutTree(g, grp, [...grp].sort((a, b) => birth(a) - birth(b) || a.localeCompare(b))[0], side));
    const total = subs.reduce((t, l) => t + l.width - MARGIN, 0) - UNIT_GAP;
    let x = Math.max(MARGIN, (mainW + MARGIN - total) / 2);
    for (const l of subs) {
      for (const [m, q] of l.pos) {
        out.pos.set(m, { x: Math.round(x + q.x - MARGIN), y: out.looseRow + 34 + q.y - MARGIN });
        out.gen.set(m, units.length + 1 + l.gen.get(m));
      }
      subCouples.push(...l.couples);
      x += l.width - MARGIN + UNIT_GAP;
    }
  }

  // marriage links: neighbours in a unit who are married
  for (const u of all) for (let i = 1; i < u.members.length; i++) {
    const a = u.members[i - 1], b = u.members[i];
    if (g.spousesOf(a).includes(b)) out.couples.push({ a, b });
  }
  out.couples.push(...subCouples);
  // families: children grouped by their pair (or single) of parents shown in the drawing
  const fam = new Map();
  for (const id of out.pos.keys()) {
    const ps = g.parentsOf(id).filter((p) => out.pos.has(p) && out.pos.get(p).y < out.pos.get(id).y).sort();
    if (!ps.length) continue;
    const k = ps.join("|");
    if (!fam.has(k)) fam.set(k, { parents: ps, kids: [] });
    fam.get(k).kids.push(id);
  }
  out.families = [...fam.values()];
  // sibling links between people who share no parent in the drawing: grouped, so four siblings get one bracket
  const shown = (a, b) => out.families.some((f) => f.kids.includes(a) && f.kids.includes(b));
  const sibEdges = [];
  for (const a of out.pos.keys()) for (const b of g.sibsOf(a)) if (a < b && out.pos.has(b) && !shown(a, b)) sibEdges.push([a, b]);
  const sibSeen = new Set();
  out.siblings = [];
  for (const [a] of sibEdges) {
    if (sibSeen.has(a)) continue;
    const grp = [...walk([a], (x) => sibEdges.filter((e) => e.includes(x)).map((e) => (e[0] === x ? e[1] : e[0])))];
    grp.forEach((x) => sibSeen.add(x));
    const links = sibEdges.filter((e) => grp.includes(e[0]));
    out.siblings.push({ members: grp, unconfirmed: links.some(([x, y]) => g.statusOf("sibling", x, y) !== "confirmed") });
  }
  out.width = Math.round(Math.max(...[...out.pos.values()].map((p) => p.x + BOX.w)) + MARGIN);
  out.height = Math.round(Math.max(...[...out.pos.values()].map((p) => p.y + BOX.h)) + MARGIN);
  return out;
}

// The lines of the drawing as SVG path data: one path per family (from the parents down to each child) and one per
// marriage. Right angles only, as on a classic chart.
export function treePaths(lay) {
  const P = (id) => lay.pos.get(id);
  const couples = lay.couples.map(({ a, b }) => {
    const pa = P(a), pb = P(b), y = pa.y + BOX.h / 2;
    const x1 = Math.min(pa.x, pb.x) + BOX.w, x2 = Math.max(pa.x, pb.x);
    return { a, b, d: `M${x1} ${y}H${x2}`, mx: (x1 + x2) / 2, my: y };
  });
  const families = lay.families.map(({ parents, kids }) => {
    const ps = parents.map(P);
    let x0, y0, d = "";
    const married = parents.length === 2 && lay.couples.some((c) => (c.a === parents[0] && c.b === parents[1]) || (c.a === parents[1] && c.b === parents[0]));
    if (married && ps[0].y === ps[1].y) {
      x0 = (Math.min(ps[0].x, ps[1].x) + BOX.w + Math.max(ps[0].x, ps[1].x)) / 2; y0 = ps[0].y + BOX.h / 2;
    } else if (parents.length === 1) {
      x0 = ps[0].x + BOX.w / 2; y0 = ps[0].y + BOX.h;
    } else {
      // two parents not drawn side by side: a short joining line under both, the family hangs from its middle
      const y = Math.max(...ps.map((p) => p.y)) + BOX.h + 14;
      const xs = ps.map((p) => p.x + BOX.w / 2);
      d += ps.map((p, i) => `M${xs[i]} ${p.y + BOX.h}V${y}`).join("") + `M${Math.min(...xs)} ${y}H${Math.max(...xs)}`;
      x0 = avg2(xs); y0 = y;
    }
    const ks = kids.map(P), top = Math.min(...ks.map((k) => k.y));
    const barY = Math.max(y0 + 12, top - 38);  // the horizontal bar sits just above the children
    const xs = ks.map((k) => k.x + BOX.w / 2);
    d += `M${x0} ${y0}V${barY}`;
    const lo = Math.min(x0, ...xs), hi = Math.max(x0, ...xs);
    if (hi > lo) d += `M${lo} ${barY}H${hi}`;
    for (let i = 0; i < ks.length; i++) d += `M${xs[i]} ${barY}V${ks[i].y}`;
    return { parents, kids, d };
  });
  // a sibling group: a bracket above them, a short drop to each
  const siblings = (lay.siblings || []).map(({ members, unconfirmed }) => {
    const ps = members.map(P), y = Math.min(...ps.map((p) => p.y)) - 26;
    const xs = ps.map((p) => p.x + BOX.w / 2);
    const d = `M${Math.min(...xs)} ${y}H${Math.max(...xs)}` + ps.map((p, i) => `M${xs[i]} ${y}V${p.y}`).join("");
    return { members, unconfirmed, d };
  });
  return { couples, families, siblings };
}
const avg2 = (a) => a.reduce((s, x) => s + x, 0) / a.length;
