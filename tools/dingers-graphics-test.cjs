// The pictures, checked without a graphics card: every head, cap and helmet is a sound shape, every career set builds, everyone
// in one stands on the floor and in front of its camera, and every card of the story asks for a place that exists.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const J = path.join(__dirname, "../wip/dingers/js/"), S = require(J + "sim.js");
global.location = { search: "?debug" }; global.self = { DingersSim: S };
const pen = new Proxy({}, { get: (t, k) => t[k] ?? (k === "measureText" ? () => ({ width: 40 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === "getImageData" ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: (t, k, v) => ((t[k] = v), true) });
global.document = { createElement: () => ({ getContext: () => pen }) };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world", "sets", "career-sets"]) require(J + f + ".js");
const H = self.DingersHeads, SP = self.DingersStage.Stage.prototype, { SETS, POSES, CAMS, EXTRAS } = self.DingersSets, { Person } = self.__poses;

// Breathing only affects the set. The stretch and both handednesses keep their release point.
const { deliver, pitcherPose } = self.DingersMotion;
for (const ph of ["L", "R"]) for (const runners of [[], [1]]) {
  const ab = { ph, runners };
  assert.deepEqual(deliver(0, 0, ab, 2, true), pitcherPose(0, 0));
  assert.notDeepEqual(deliver(0, 0, ab, 2, false).pelvis, pitcherPose(0, 0).pelvis);
  for (const w of [.15, .17, .35, .75, 1]) {
    assert.deepEqual(deliver(w, 0, ab, 2, false), deliver(w, 0, ab, 5, true));
  }
  assert.deepEqual(deliver(1, 0, ab, 2, false), pitcherPose(1, 0));
}
// A hard cut to the plate should leave no semi-transparent gear over the zone.
const player = { seen: 1, drawables: [{}, {}], hide(hidden) { this.hidden = hidden; } };
SP.crew(player, true, .2);
assert(player.hidden && player.drawables.every(it => it.diss === 1));
SP.crew(player, false, .2);
assert(!player.hidden && player.drawables.every(it => it.diss === 0));

// a shape: no holes in the numbers, unit normals, no index past the end
let verts = 0;
function sound(g, name, far = 3) {
  assert(g.p.length && g.p.length === g.n.length, name + " size"); const n = g.p.length / 3; verts += n;
  for (let k = 0; k < g.p.length; k++) assert(Number.isFinite(g.p[k]) && Math.abs(g.p[k]) < far, `${name} point ${k}: ${g.p[k]}`);
  for (let k = 0; k < g.n.length; k += 3) { const L = Math.hypot(g.n[k], g.n[k + 1], g.n[k + 2]); assert(L < 1.01 && (L > 0.98 || L === 0), `${name} normal ${k / 3}: ${L}`); }
  for (const i of g.i) assert(i >= 0 && i < n, name + " index");
}
sound(H.headGeo(), "head"); sound(H.headGeo(40, 32), "distant head"); sound(H.capGeo(), "cap"); sound(H.helmetGeo(), "helmet"); sound(H.earGeo(), "ear");

// a renderer that only counts what it is asked to hold, so a set that leaks shows up
let held = 0; const r = { mesh: (g) => { held++; sound(g, "set piece", 90); return { dispose() { held--; } }; }, texture: () => { held++; return {}; }, gl: { deleteTexture() { held--; } } };
const person = (role) => Object.assign(Object.create(Person.prototype), { role, look: { helmet: true, skin: [.6, .4, .3], hair: [.1, .1, .1] }, st: { time: 0 }, bat: { hidden: false }, drawables: [], pos: [0, 0, 0], yaw: 0, mirror: false, hide(v) { this.hidden = v; }, head: { mat: {} },
  ...Object.fromEntries(["lid", "brim", "capMark", "jerseyS", "pantsS", "armS", "sockS", "handL", "handR"].map((k) => [k, { mesh: k + " as worn", mat: { as: k } }])), pose(q) { this.q = q; } });
const hand = {}, batter = person("batter"), runners = [0, 1, 2].map(() => person("runner"));
for (const p of [batter, ...runners]) for (const h of [p.handL, p.handR]) { h.mesh = hand; h.fine = null; }
const stage = Object.assign(Object.create(SP), { r, m: { quad: {}, cap: {}, capMark: {}, hand, cube: {} }, faceTex: {}, batter, runners, people: [batter, ...runners], teamA: [.1, .2, .5], teamB: [.8, .2, .1], time: 0, toBox() { this.back = true; } });
const look = (p) => JSON.stringify([p.look, p.lid, p.brim, p.jerseyS, p.pantsS, p.armS, p.handL]), before = [batter, ...runners].map(look);

let shots = 0; const rows = [];
for (const set in SETS) for (const cam in CAMS[set]) for (const act of Object.keys(POSES)) rows.push({ set, cam, act });
for (const set in SETS) for (const extra of Object.keys(EXTRAS)) rows.push({ set, cam: "wide", act: "stand", extra, mlb: 1, champ: 1 });
rows.push({ set: "tunnel", cam: "wide", act: "walk" });
for (const row of rows) for (const reducedMotion of [false, true]) {
  stage.shotState = { name: "set", t0: stage.time, name1: "MORENO", num: "27", club: "Club", wear: shots % 2 ? "plain" : "", ...row };
  for (const t of [0, .7, 2.6, 9]) {
    stage.time += t; const st = { mode: "club", reducedMotion }; assert.equal(stage.playSet(st), true);
    for (const p of stage.setNow.cast) {
      assert(Object.values(p.q).flat().every(Number.isFinite), `${row.set}/${row.act} pose`); assert(p.q.footL[1] >= -.01 && p.q.footR[1] >= -.01, `${row.act}: a foot is through the floor`);
      for (const [hip, foot] of [["L", p.q.footL], ["R", p.q.footR]]) assert(Math.hypot(p.q.pelvis[0] - foot[0], p.q.pelvis[1] - foot[1], p.q.pelvis[2] - foot[2]) < 3.85, `${row.act}: leg ${hip} is too long`);
    }
    for (const aspect of [.46, .8, 1.78, 2.2]) { const c = stage.setCam(stage.shotState, stage.time - stage.shotState.t0, aspect, st); assert([...c.eye, ...c.at, c.fov].every(Number.isFinite) && c.fov > 15 && c.fov < 80, `${row.set}/${row.cam} lens ${c.fov}`); assert(c.eye[1] > .5, "camera under the floor");
      const d = self.DGL.V.norm(self.DGL.V.sub(c.at, c.eye)), to = self.DGL.V.norm(self.DGL.V.sub([batter.pos[0], 4, batter.pos[2]], c.eye)); assert(self.DGL.V.dot(d, to) > .8, `${row.set}/${row.cam}: the camera has lost your player`); }
  }
  shots++;
}
// leaving gives everything back: clothes, helmet, memory, and the batter to the box
stage.shotState = { name: "plate", t0: 0 }; assert.equal(stage.playSet({ mode: "club" }), false);
assert.equal(held, 0, "a set left something behind"); assert(stage.back); assert.deepEqual([batter, ...runners].map(look), before);
// never over a live at-bat
stage.shotState = { name: "set", set: "hall", t0: 0 }; assert.equal(stage.playSet({ mode: "play" }), false);

// the story's map of places
const ui = fs.readFileSync(J + "career-ui.js", "utf8"), map = ui.slice(ui.indexOf("const PLACE = {"), ui.indexOf("function placeFor(")); let cards = 0;
for (const [, set, cam, act] of map.matchAll(/\["(\w+)", "(\w+)", "(\w+)"/g)) { assert(SETS[set], set); assert(CAMS[set][cam], `${set}/${cam}`); assert(act === "walk" || POSES[act], act); cards++; }
assert(cards > 25);
// and every picture the crossroads ask for, before the question, over it, after each answer and when it comes back
{ const X = fs.readFileSync(J + "career-crossroads.js", "utf8"); let n = 0;
  for (const [, set, cam, act] of X.matchAll(/\["(\w+)", "(\w+)", "(\w+)"(?:, [^"\]]*(?:"[^"]*"[^"\]]*)*|)\]/g)) if (SETS[set]) { assert(CAMS[set][cam], `${set}/${cam}`); assert(act === "walk" || POSES[act], act); n++; }
  for (const [, x] of X.matchAll(/extra: "(\w+)"/g)) assert(EXTRAS[x], x);
  assert(n > 45, "crossroads pictures: " + n); cards += n; }
console.log(`Graphics: ${Math.round(verts / 1000)}k points sound, ${shots} set-ups in ${Object.keys(SETS).length} places, ${cards} story cards placed`);

// The barrel response starts strictly after impact. Keep the authored eye line
// at contact and leave misses and reduced-motion swings on their original arc.
{
  const motion = self.DingersMotion;
  for (const height of [1.6, 2.5, 3.4]) {
    const pose = (swing, hit, reducedMotion) => {
      const q = motion.batterPose(1, swing, height);
      motion.styleSwing(q, {}, { swing, hit, reducedMotion }, 1);
      return q;
    };
    const at = motion.CONTACT, after = at + .044;
    assert.deepEqual(pose(at, true, false), motion.batterPose(1, at, height));
    assert.equal(pose(after, false, false).az, pose(after, true, true).az);
    assert.ok(pose(after, true, false).az < pose(after, false, false).az);
    assert.equal(pose(.6, true, false).az, pose(.6, false, false).az);
  }
}

// Who wears what. At home your club is in whites and the park is yours. On the road in Career it's the other way round: greys on
// you, whites on them, their wall, seats and dugout roofs. The celebration for your homer stays in your colours either way.
{
  const TM = self.DingersTeams, SEA = TM.byId.SEA, CHC = TM.byId.CHC, hex = TM.hex;
  const dressed = (road, top) => {
    const worn = [], words = [];
    const st = Object.create(SP);
    Object.assign(st, { items: [], surfPool: new Proxy({}, { get: () => [] }), padMat: {}, fenceMat: {}, dugRoof: {}, r: { gl: { deleteTexture() {} }, texture: () => ({}) }, paintWall() {},
      lookFor(club, home) { worn.push([club.id, home]); throw Object.assign(new Error("dressed"), { stop: true }); } });
    try { st.setCast({ road, top, team: SEA, opp: CHC, name: "RIVERS", number: 27, gear: {} }); } catch (e) { if (!e.stop) throw e; }
    return { st, worn };
  };
  for (const top of [false, true]) for (const road of [false, true]) {
    const { st, worn } = dressed(road, top), host = road ? CHC : SEA;
    assert.deepEqual(worn[0], top ? ["CHC", road] : ["SEA", !road], `batter, road ${road}, top ${top}`);
    assert.deepEqual(st.teamAs, hex(host.a)); assert.equal(st.homeWall.wall, host.wall); assert.equal(st.homeWall.ivy, host.ivy);
    assert.deepEqual(st.mineA, dressed(false, top).st.mineA);
  }
  assert.notDeepEqual(dressed(true).st.teamA, dressed(true).st.mineA);
  const src = fs.readFileSync(J + "app.js", "utf8"), ui = fs.readFileSync(J + "career-ui.js", "utf8"), world = fs.readFileSync(J + "world.js", "utf8");
  assert.match(src, /road: !o\.sc\.home && !o\.sc\.summer/); // the Summer Derby has no visitors' club
  assert.equal((ui.match(/road: (!!g && )?!g\.home/g) || []).length, 2); // the live plays in the field, and the walk to the plate
  for (const part of ["fld, top !== road", "bat, top === road", "team, !road, { capTex"]) assert(world.includes(`lookFor(${part}`), part);
}
