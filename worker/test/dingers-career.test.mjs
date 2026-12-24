// Dingers Career's online backup: the server's own limits, and that two devices never lose a career. No network.
// Run: node --test worker/test/dingers-career.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { register, createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";

register("data:text/javascript," + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx) { this.ctx = ctx; } }", shortCircuit: true };
  return next(spec, ctx);
}`));
const { StudySync, LIMITS: STUDY_LIMITS } = await import("../study.js");
const { handleCareer, LIMITS } = await import("../dingers-career.js");
const Sync = createRequire(import.meta.url)("../../wip/dingers/js/career-sync.js");

const K = "dingers.career.v1", LINK = "dingers.career.link";
function server() {
  const db = new DatabaseSync(":memory:"), names = [];
  const box = new StudySync({ storage: { sql: { exec: (s, ...x) => { const rows = db.prepare(s).all(...x); return { toArray: () => rows }; } } } });
  const env = { STUDY: { idFromName: (n) => { names.push(n); return n; }, get: () => box } };
  const net = { down: false, loseAnswer: false, calls: 0, sent: [] };
  globalThis.fetch = async (path, o) => {
    if (net.down) throw new TypeError("offline");
    net.calls++; net.sent.push(o.body);
    const r = await handleCareer(new Request("https://nathanskown.dev" + path, { method: "POST", headers: { Origin: "https://nathanskown.dev", "CF-Connecting-IP": "1.1.1.1" }, body: o.body }), env);
    if (net.before) { const f = net.before; net.before = null; await f(); }
    if (net.loseAnswer) { net.loseAnswer = false; throw new TypeError("offline"); }
    return r;
  };
  return { net, names, db };
}
function device(start) {
  const store = new Map(), d = { store, took: 0, play: false, spare: null };
  if (start) store.set(K, start);
  d.sync = Sync.make({
    key: () => K, get: (k) => store.get(k) ?? null, put: (k, v) => { store.set(k, v); return true; }, del: (k) => store.delete(k),
    ok: (raw) => JSON.parse(raw).v === 4, took: () => { d.took++; }, busy: () => d.play, paint() {},
  });
  d.link = () => JSON.parse(store.get(LINK) || "null");
  d.raw = () => store.get(K);
  d.set = (raw) => store.set(K, raw);
  d.open = async (code) => { const c = await d.sync.fetchCopy(code); return d.sync.join(K, code, c); };
  return d;
}
const save = (n, seed = "a") => JSON.stringify({ v: 4, seed, n, p: { name: "José Ñame" } });
async function pair() {
  const s = server(), a = device(save(1)), b = device();
  assert.equal(await a.sync.turnOn(), "ok");
  await b.open(a.link().code);
  return { ...s, a, b };
}

test("a private link brings the career to another device, and both keep up with each other", async () => {
  const { a, b, names } = await pair();
  assert.equal(b.raw(), save(1));
  a.set(save(2)); assert.equal(await a.sync.sync(), "ok");
  assert.equal(await b.sync.sync(), "ok"); assert.equal(b.raw(), save(2)); assert.equal(b.took, 1);
  b.set(save(3)); await b.sync.sync(); await a.sync.sync();
  assert.equal(a.raw(), save(3));
  assert.ok(names.every((n) => n === "dingers-career"), "kept apart from the study tool");
});
test("the server never sees the code, the name or the career", async () => {
  const { a, net, db } = await pair(), code = a.link().code, all = net.sent.join("") + JSON.stringify(db.prepare("SELECT * FROM copies").all());
  for (const secret of [code, "José", "seed", '"n":']) assert.ok(!all.includes(secret), secret);
});
test("two devices that both played on: nothing is replaced until the player picks", async () => {
  for (const pick of ["here", "online"]) {
    const { a, b } = await pair();
    a.set(save(5)); await a.sync.sync();
    b.set(save(9)); assert.equal(await b.sync.sync(), "clash");
    assert.equal(b.raw(), save(9)); assert.equal(b.sync.clash().raw, save(5));
    assert.equal(await b.sync.sync(), "clash", "still waiting");
    let spare; assert.equal(await b.sync.choose(pick, (raw) => { spare = raw; return true; }), "ok");
    const [won, lost] = pick === "here" ? [save(9), save(5)] : [save(5), save(9)];
    assert.equal(b.raw(), won); assert.equal(spare, lost);
    await a.sync.sync(); assert.equal(a.raw(), won);
  }
});
test("no room for the spare copy: choosing changes nothing", async () => {
  const { a, b } = await pair();
  a.set(save(5)); await a.sync.sync(); b.set(save(9)); await b.sync.sync();
  assert.equal(await b.sync.choose("online", () => false), "nospace");
  assert.equal(b.raw(), save(9)); assert.ok(b.sync.clash());
});
test("a save whose answer got lost isn't mistaken for another device", async () => {
  const { a, net } = await pair();
  a.set(save(2)); net.loseAnswer = true; assert.equal(await a.sync.sync(), "offline");
  a.set(save(3)); net.loseAnswer = true; assert.equal(await a.sync.sync(), "offline");
  a.set(save(4)); assert.equal(await a.sync.sync(), "ok");
  assert.equal((await a.sync.fetchCopy(a.link().code)).raw, save(4));
});
test("playing on while a newer copy is on its way doesn't lose the new swing", async () => {
  const { a, b, net } = await pair();
  a.set(save(2)); await a.sync.sync();
  net.before = () => b.set(save(7));
  assert.equal(await b.sync.sync(), "clash"); assert.equal(b.raw(), save(7)); assert.equal(b.took, 0);
});
test("a newer copy waits until the at-bat is over", async () => {
  const { a, b } = await pair();
  a.set(save(2)); await a.sync.sync();
  b.play = true; assert.equal(await b.sync.sync(), "waiting"); assert.equal(b.raw(), save(1));
  b.play = false; assert.equal(await b.sync.sync(), "ok"); assert.equal(b.raw(), save(2));
});
test("a cleared save comes back; another career in the slot is never sent over the backup", async () => {
  const { a, b } = await pair();
  a.store.delete(K); await a.sync.sync(); assert.equal(a.raw(), save(1));
  a.set(save(1, "other")); await a.sync.sync();
  assert.equal(a.link(), null); assert.equal((await b.sync.fetchCopy(b.link().code)).raw, save(1));
});
test("offline, deleted, and a copy from a newer game all leave the career alone", async () => {
  const { a, b, net } = await pair();
  net.down = true; a.set(save(2)); assert.equal(await a.sync.sync(), "offline"); assert.ok(a.link()); net.down = false;
  a.set(JSON.stringify({ v: 5, seed: "a" })); await a.sync.sync();
  assert.equal(await b.sync.sync(), "newer"); assert.equal(b.raw(), save(1));
  assert.equal(await a.sync.remove(), "ok");
  assert.equal(await b.sync.sync(), "deleted"); assert.equal(b.raw(), save(1)); assert.equal(b.link(), null);
});
test("nothing changed: nothing is downloaded or saved again", async () => {
  const { a, net } = await pair();
  net.sent.length = 0; await a.sync.sync();
  assert.equal(net.sent.length, 1); assert.equal(JSON.parse(net.sent[0]).a, "get");
});
test("links survive pasting", () => {
  const c = Sync.newCode();
  assert.equal(Sync.readCode("https://nathanskown.dev/wip/dingers/#c=" + c), c);
  assert.equal(Sync.readCode(" " + c.toLowerCase().match(/.{4}/g).join("-") + " "), c);
  assert.equal(Sync.readCode("https://nathanskown.dev/wip/dingers/"), null);
  assert.equal(Sync.readCode("#c=" + c.slice(1)), null);
});
test("its limits are its own", async () => {
  server();
  assert.notEqual(LIMITS.copies, STUDY_LIMITS.copies);
  for (let i = 0; i < LIMITS.newPerDay; i++) assert.equal(await device(save(i)).sync.turnOn(), "ok");
  assert.equal(await device(save(99)).sync.turnOn(), "many");
  assert.equal((await handleCareer(new Request("https://x/", { method: "POST", headers: { Origin: "https://nathanskown.dev" }, body: "x".repeat(LIMITS.bytes + 1) }), { STUDY: {} })).status, 413);
});
