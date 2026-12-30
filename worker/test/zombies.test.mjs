// Tests for the quest tracker (worker/zombies.js): open but unlisted, the progress copy, and the list.
// Run: node --test worker/test/zombies.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync } from "node:fs";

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

const z = await import("../zombies.js");
const site = (await import("../index.js")).default;
const quests = JSON.parse(readFileSync(new URL("../zombies-quests.json", import.meta.url), "utf8"));
const O = "https://nathanskown.dev";
const ask = (path, init = {}) => site.fetch(new Request(O + path, { redirect: "manual", ...init }), {}, { waitUntil() {} });

test("opens without a password, with no secrets set, and stays out of search engines", async () => {
  const page = await ask("/zombies/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
  assert.match(await page.text(), /Zombies Main Quest Tracker/);
  assert.deepEqual(await (await ask("/zombies/quests.json")).json(), quests);
  for (const p of ["/zombies", "/zombies/login", "/zombies/x"]) assert.equal((await ask(p)).headers.get("location"), "/zombies/");
  assert.equal((await ask("/zombies/", { method: "POST" })).status, 405);
});

test("the family archive is still locked", async () => {
  assert.match((await ask("/family/")).headers.get("location"), /^\/family\/login/);
});

test("the progress copy comes back whole, long or short, and junk is refused", async () => {
  const post = (body, h = {}) => ask("/zombies/copy", { method: "POST", headers: { origin: O, ...h }, body });
  assert.equal((await ask("/zombies/copy")).status, 204);
  for (const v of ["1.abc", "1." + "x".repeat(6900)]) {
    const r = await post(v);
    assert.equal(r.status, 204);
    const set = r.headers.getSetCookie();
    for (const c of set) assert.ok(c.length < 4096);
    const cookie = set.map((c) => c.split(";")[0]).join("; ");
    assert.equal(await (await ask("/zombies/copy", { headers: { cookie } })).text(), v);
  }
  assert.equal((await post("1.a; Path=/")).status, 400);
  assert.equal((await post("1." + "x".repeat(6901))).status, 400);
  assert.equal((await post("1.abc", { origin: "https://evil.example" })).status, 403);
});

test("the list: every quest has a name and an id of its own", () => {
  const all = quests.games.flatMap((g) => g.maps.flatMap((m) => m.quests));
  assert.equal(new Set(all.map((q) => q.id)).size, all.length);
  assert.ok(all.every((q) => q.name && /^[a-z0-9-]+$/.test(q.id)));
  assert.match(quests.source.url, /^https:\/\/callofduty\.fandom\.com\//);
});
