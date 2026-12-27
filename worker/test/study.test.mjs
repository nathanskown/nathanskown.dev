// Private study sync: the server rules, and that merging two devices never loses work. No network.
// Run: node --test worker/test/study.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import vm from "node:vm";

register("data:text/javascript," + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx) { this.ctx = ctx; } }", shortCircuit: true };
  return next(spec, ctx);
}`));
const { StudySync, handleStudy, problem, LIMITS } = await import("../study.js");

function board() {
  const db = new DatabaseSync(":memory:");
  return new StudySync({ storage: { sql: { exec: (s, ...x) => { const rows = db.prepare(s).all(...x); return { toArray: () => rows }; } } } });
}
const id = (n) => n.toString(16).padStart(32, "0"), DAY = 864e5;
const put = (i, base, data = "QUJD") => ({ a: "put", id: id(i), base, data });

test("saves, reads, refuses stale saves and deletes", () => {
  const b = board();
  assert.equal(b.run({ a: "get", id: id(1) }, "x")[1], 404);
  assert.deepEqual(b.run(put(1, 0), "x"), [{ v: 1 }, 200]);
  assert.equal(b.run(put(1, 0), "x")[1], 409);
  assert.deepEqual(b.run(put(1, 1, "REVG"), "x"), [{ v: 2 }, 200]);
  assert.equal(b.run(put(1, 1), "x")[1], 409);
  assert.equal(b.run({ a: "get", id: id(1) }, "x")[0].data, "REVG");
  b.run({ a: "delete", id: id(1) }, "x");
  assert.equal(b.run(put(1, 2), "x")[1], 404, "a deleted copy doesn't come back");
});
test("limits new copies and drops ones left unused", () => {
  const b = board(), t = 1e12;
  for (let i = 1; i <= LIMITS.newPerDay; i++) assert.equal(b.run(put(i, 0), "x", t)[1], 200);
  assert.equal(b.run(put(50, 0), "x", t)[1], 429);
  assert.equal(b.run(put(50, 0), "y", t)[1], 200);
  assert.equal(b.run(put(51, 0), "x", t + 2 * DAY)[1], 200);
  for (let i = 100; i < 100 + LIMITS.copies; i++) b.run(put(i, 0), "v" + i, t + 2 * DAY);
  assert.equal(b.run(put(999, 0), "z", t + 2 * DAY)[1], 507);
  assert.equal(b.run(put(999, 0), "z", t + (LIMITS.keepDays + 3) * DAY)[1], 200);
});
test("refuses bad requests and other sites", async () => {
  assert.equal(problem({ a: "get", id: "zz" }), "bad_request");
  assert.equal(problem({ ...put(1, 0), data: "<b>" }), "bad_request");
  assert.equal(problem(put(1, 0)), null);
  const send = (body, origin = "https://nathanskown.dev", method = "POST") => handleStudy(new Request("https://nathanskown.dev/api/study", { method, headers: origin ? { Origin: origin } : {}, body: method === "GET" ? undefined : body }), { STUDY: {} });
  assert.equal((await send("{}", "https://evil.example")).status, 403);
  assert.equal((await send("{}", null)).status, 403);
  assert.equal((await send("", undefined, "GET")).status, 405);
  assert.equal((await send("nope")).status, 400);
  assert.equal((await send("x".repeat(LIMITS.bytes + 1))).status, 413);
});

/* ---------- merging ---------- */
const box = { window: {}, document: { addEventListener() {} }, addEventListener() {}, localStorage: { getItem: () => null }, crypto, TextEncoder, TextDecoder };
vm.runInNewContext(readFileSync(new URL("../../assets/study-sync.js", import.meta.url), "utf8"), box);
const S = box.window.StudySync, copy = (x) => JSON.parse(JSON.stringify(x));
const card = (t) => ({ stability: 1, difficulty: 1, state: 1, due: new Date(t + DAY).toISOString(), last_review: new Date(t).toISOString() });
const review = (s, c, t, g = 3) => { s.cards[c] = card(t); s.log.push([c, t, g]); };
const cards = (a, b) => S.mergeCards(copy(a), copy(b)), sets = (a, b) => S.mergeSets(copy(a), copy(b));

test("cards: both devices' reviews are kept, latest wins", () => {
  const a = S.blankCards(), b = S.blankCards();
  review(a, "x", 100); review(b, "x", 200, 1); review(b, "y", 150);
  const m = cards(a, b);
  assert.deepEqual(copy(m.log), [["x", 100, 3], ["y", 150, 3], ["x", 200, 1]]);
  assert.equal(+new Date(m.cards.x.last_review), 200);
});
test("checklist: the mark changed last wins, and unchecking sticks", () => {
  const a = S.blankCards(), b = S.blankCards();
  a.marks = { "fsa-1": [2, 100], "FSA-IC1": [1, 50] }; b.marks = { "fsa-1": [0, 200], "quant-1": [1, 10] };
  for (const m of [cards(a, b), cards(b, a)]) assert.deepEqual(copy(m.marks), { "fsa-1": [0, 200], "FSA-IC1": [1, 50], "quant-1": [1, 10] });
  assert.deepEqual(copy(cards(S.blankCards(), a).marks), a.marks);
  assert.equal(S.validCards(a), true);
  assert.equal(S.validCards({ ...a, marks: { x: 1 } }), false);
});
test("cards: an undone review stays undone", () => {
  const server = S.blankCards(); review(server, "x", 100); review(server, "x", 200, 1); review(server, "new", 210);
  const a = S.blankCards(); review(a, "x", 100); a.undone = ["x|200", "new|210"];
  for (const m of [cards(a, server), cards(server, a), cards(cards(server, a), server)]) {
    assert.equal(m.log.length, 1); assert.equal(m.cards.new, undefined);
  }
  assert.equal(+new Date(cards(a, server).cards.x.last_review), 100);
});
const run = (at, t, picks, more) => ({ at, t, ids: ["s1", "s2"], i: 0, picks, spent: {}, left: 700, ...more });
test("runs: finished ones don't return, real answers beat an accidental start", () => {
  const a = { ...S.blankSets(), runs: { "mock-1": run(1, 50, { s1: [1, 2] }) } };
  const done = { ...S.blankSets(), ended: { 1: 60 } };
  assert.equal(sets(a, done).runs["mock-1"], undefined);
  const slip = { ...S.blankSets(), runs: { "mock-1": run(9, 90, {}) } };
  assert.equal(sets(a, slip).runs["mock-1"].at, 1);
  assert.equal(sets(slip, a).runs["mock-1"].at, 1);
  const further = { ...S.blankSets(), runs: { "mock-1": run(1, 80, { s1: [1, 2, 0] }) } };
  const mine = copy(a), held = mine.runs["mock-1"];
  S.mergeSets(mine, copy(further));
  assert.equal(mine.runs["mock-1"], held, "the page keeps its object");
  assert.equal(held.t, 80);
});
test("tries: the later reason wins", () => {
  const t = (edited, why) => ({ v: 1, runs: {}, tries: [{ set: "s", at: 5, picks: [0], why, edited }] });
  for (const m of [sets(t(1, { 0: 1 }), t(2, {})), sets(t(2, {}), t(1, { 0: 1 }))]) assert.deepEqual(copy(m.tries[0].why), {});
});
test("merging gives one answer in any order and is safe to repeat", () => {
  let seed = 5; const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const someCards = () => { const s = S.blankCards(); for (let i = r(12); i--;) review(s, "c" + r(4), 1000 + r(30), 1 + r(4)); for (let i = r(3); i--;) (s.undone ||= []).push("c" + r(4) + "|" + (1000 + r(30)));
    if (r(2)) for (let i = r(4); i--;) (s.marks ||= {})["m" + r(3)] = [r(3), r(4)];
    if (r(2)) s.extra = { day: r(2), n: r(9) }; return S.mergeCards(s, S.blankCards()); };
  const someSets = () => { const s = S.blankSets(); for (let i = r(5); i--;) s.tries.push({ set: "s" + r(3), at: r(5), picks: [1], why: { 0: r(3) }, edited: r(3) || undefined });
    for (const k of ["practice", "mock-1"]) if (r(2)) s.runs[k] = run(1 + r(3), r(3), { s1: [r(2) ? 1 : null] }, { left: r(4) }); if (r(3) === 0) s.ended = { [1 + r(3)]: 1 }; return S.mergeSets(copy(s), S.blankSets()); };
  for (let i = 0; i < 3000; i++) for (const [make, merge] of [[someCards, cards], [someSets, sets]]) {
    const a = make(), b = make();
    const dup = (s) => s.tries && new Set(s.tries.map((t) => t.set + t.at)).size !== s.tries.length;
    if (dup(a) || dup(b)) continue;
    const ab = merge(a, b), ba = merge(b, a);
    assert.equal(S.same(ab), S.same(ba));
    assert.equal(S.same(merge(ab, b)), S.same(ab));
    assert.equal(S.same(merge(ab, ab)), S.same(ab));
  }
});
test("codes survive typing", () => {
  const c = S.newCode();
  assert.equal(c.length, 28);
  assert.equal(S.readCode(" " + S.showCode(c).toLowerCase() + " "), c);
  assert.equal(S.readCode(c.slice(1)), null);
});
