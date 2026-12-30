// Tests for the private quest tracker (worker/zombies.js): locked without its own password, the progress copy, and the list.
// Run: node --test worker/test/zombies.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject {}", shortCircuit: true };
    return next(spec, ctx);
  }
  export async function load(url, ctx, next) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const { readFile } = await import("node:fs/promises");
      return { format: "json", source: await readFile(new URL(url), "utf8"), shortCircuit: true };
    }
    return next(url, ctx);
  }`));
globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };

const fam = await import("../family.js");
const z = await import("../zombies.js");
const site = (await import("../index.js")).default;
const quests = JSON.parse(readFileSync(new URL("../zombies-quests.json", import.meta.url), "utf8"));

const PASSWORD = "four plain test words";
const HASH = await fam.hashPassword(PASSWORD, 50000);
const O = "https://nathanskown.dev";

function env(extra = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE login_throttle (k TEXT PRIMARY KEY, n INTEGER NOT NULL, window_start INTEGER NOT NULL)");
  const stmt = (sql, a = []) => ({ bind: (...b) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, run: async () => { db.prepare(sql).run(...a); } });
  return { ZOMBIES_PASSWORD_HASH: HASH, FAMILY_PASSWORD_HASH: HASH, FAMILY_SESSION_SECRET: "s".repeat(48), FAMILY_DB: { prepare: (s) => stmt(s) },
    ASSETS: { fetch: async () => new Response("static", { status: 200 }) }, ...extra };
}
const ask = (e, path, init = {}) => site.fetch(new Request(O + path, { redirect: "manual", ...init }), e, { waitUntil() {} });
const login = (e, password, headers = {}) => ask(e, "/zombies/login", { method: "POST", headers: { origin: O, "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams({ password }) });
const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

test("locked without a session: only the login page answers, never the tracker or the list", async () => {
  for (const e of [env(), env({ ZOMBIES_PASSWORD_HASH: undefined }), env({ FAMILY_SESSION_SECRET: "" }), env({ FAMILY_DB: undefined })]) {
    for (const p of ["/zombies", "/zombies/", "/zombies/index.html", "/zombies/quests.json", "/zombies/copy", "/zombies/x"]) {
      const r = await ask(e, p);
      assert.ok(r.status === 303 || r.status === 401, p + " " + r.status);
      assert.doesNotMatch(await r.text(), /Fly Trap|Main Quest|static/);
      assert.match(r.headers.get("x-robots-tag"), /noindex/);
      assert.match(r.headers.get("cache-control"), /no-store/);
    }
  }
  assert.match(await (await ask(env({ ZOMBIES_PASSWORD_HASH: undefined }), "/zombies/login")).text(), /Not available yet/);
});

test("the right password opens it; a wrong one, another site's form and too many guesses do not", async () => {
  const e = env();
  assert.equal((await login(e, "nope")).status, 401);
  assert.equal((await login(e, PASSWORD, { origin: "https://evil.example" })).status, 403);
  const r = await login(e, PASSWORD);
  assert.equal(r.status, 303);
  assert.match(r.headers.get("set-cookie"), /Path=\/zombies; HttpOnly; Secure; SameSite=Lax; Max-Age=7776000/);
  const cookie = cookieOf(r);
  const page = await ask(e, "/zombies/", { headers: { cookie } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Zombies Main Quest Tracker/);
  assert.deepEqual(await (await ask(e, "/zombies/quests.json", { headers: { cookie } })).json(), quests);
  for (let i = 0; i < fam.THROTTLE.perVisitor; i++) await login(e, "nope");
  assert.equal((await login(e, PASSWORD)).status, 429);
});

test("a changed password, a forged date and the family's cookie are all refused", async () => {
  const e = env(), good = await z.makeSession(e);
  assert.equal(await z.checkSession(e, good), true);
  assert.equal(await z.checkSession(env({ ZOMBIES_PASSWORD_HASH: await fam.hashPassword("another one", 50000) }), good), false);
  assert.equal(await z.checkSession(e, good.replace(/^\d+/, (n) => +n - 5)), false);
  assert.equal(await z.checkSession(e, good, Date.now() + 91 * 86400e3), false);
  const family = await fam.makeSession(e);
  assert.equal(await z.checkSession(e, family), false);
  assert.equal(await fam.checkSession(e, good), false);
  assert.equal((await ask(e, "/zombies/", { headers: { cookie: `nskn_family=${family}` } })).status, 303);
});

test("the progress copy comes back whole, long or short, and junk is refused", async () => {
  const e = env(), s = `${z.COOKIE}=${await z.makeSession(e)}`;
  const post = (body, h = {}) => ask(e, "/zombies/copy", { method: "POST", headers: { cookie: s, origin: O, ...h }, body });
  assert.equal((await ask(e, "/zombies/copy", { headers: { cookie: s } })).status, 204);
  for (const v of ["1.abc", "1." + "x".repeat(6900)]) {
    const r = await post(v);
    assert.equal(r.status, 204);
    for (const c of r.headers.getSetCookie()) assert.ok(c.length < 4096);
    assert.equal(await (await ask(e, "/zombies/copy", { headers: { cookie: s + "; " + cookieOf(r) } })).text(), v);
  }
  assert.equal((await post("1.a; Path=/")).status, 400);
  assert.equal((await post("1." + "x".repeat(6901))).status, 400);
  assert.equal((await post("1.abc", { origin: "https://evil.example" })).status, 403);
});

test("logging out clears the session but not the saved progress", async () => {
  const r = await ask(env(), "/zombies/logout", { method: "POST", headers: { origin: O } });
  assert.match(r.headers.get("set-cookie"), /^nskn_quests=; .*Max-Age=0/);
  assert.equal(r.headers.getSetCookie().length, 1);
});

test("the list: every quest has a name and an id of its own", () => {
  const all = quests.games.flatMap((g) => g.maps.flatMap((m) => m.quests));
  assert.equal(new Set(all.map((q) => q.id)).size, all.length);
  assert.ok(all.every((q) => q.name && /^[a-z0-9-]+$/.test(q.id)));
  assert.match(quests.source.url, /^https:\/\/callofduty\.fandom\.com\//);
});
