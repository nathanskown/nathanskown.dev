// Tests for the private family archive (worker/family.js): nothing under /family or /family-media without a session,
// wrong passwords refused and throttled, no-index headers everywhere, and the public site left as it was.
// Fake data only. The database is a real SQLite copy of worker/family-migrations, run in memory.
// Run: node --test worker/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true };
    return next(spec, ctx);
  }
  // wrangler bundles plain JSON imports (worker/redrawn.js); Node wants an import attribute, so load them here
  export async function load(url, ctx, next) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const { readFile } = await import("node:fs/promises");
      return { format: "json", source: await readFile(new URL(url), "utf8"), shortCircuit: true };
    }
    return next(url, ctx);
  }`));
// the Workers HTMLRewriter (adds script nonces) does not exist in Node; pages pass through unchanged here
globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };

const fam = await import("../family.js");
const pages = await import("../family-pages.js");
const site = (await import("../index.js")).default;

/* ---------- fakes ---------- */

// D1-shaped wrapper around node:sqlite
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const dir = new URL("../family-migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}

function fakeR2(files) {
  return {
    async get(key) {
      if (!(key in files)) return null;
      const bytes = new TextEncoder().encode(files[key]);
      return { body: bytes, size: bytes.length, range: undefined };
    },
  };
}

const PASSWORD = "correct horse battery staple (test only)";
const HASH = await fam.hashPassword(PASSWORD, 50000); // fewer rounds than production keeps the tests quick
const SECRET = "test-secret-".padEnd(48, "x");

function seed(db) {
  const now = "2026-12-01T00:00:00Z";
  db.raw.exec(`
    INSERT INTO persons VALUES ('ada-example', 'Ada', 'Example', 'Testperson', 1901, '1980-03-02', 0, 'Example', 'Fake bio.', 'confirmed', 'Made-up test record', '${now}');
    INSERT INTO persons VALUES ('bob-sample', 'Bob', 'Sample', NULL, 1899, '1975', 0, 'Example', NULL, 'unconfirmed', 'https://example.com/fake', '${now}');
    INSERT INTO persons VALUES ('cy-example', 'Cy', 'Testperson', NULL, 1990, NULL, 1, 'Example', NULL, 'confirmed', 'Made-up test record', '${now}');
    INSERT INTO deceased_places VALUES ('ada-example', 'Faketown', NULL, NULL);
    INSERT INTO relationships VALUES ('ada-example', 'cy-example', 'parent', 'confirmed', 'fake', '${now}');
    INSERT INTO relationships VALUES ('ada-example', 'bob-sample', 'spouse', 'unconfirmed', 'fake', '${now}');
    INSERT INTO items VALUES ('0123456789abcdef', 'photo', 'Fake picnic', '1950', 'Not a real photo.', 'image/jpeg', 'items/0123456789abcdef/original.jpg', 'items/0123456789abcdef/thumb.webp', 'confirmed', 'test', '${now}');
    INSERT INTO item_people VALUES ('0123456789abcdef', 'ada-example');
    INSERT INTO item_people VALUES ('0123456789abcdef', 'cy-example');
  `);
}

function makeEnv(extra = {}) {
  const db = fakeD1();
  seed(db);
  return {
    FAMILY_PASSWORD_HASH: HASH,
    FAMILY_SESSION_SECRET: SECRET,
    FAMILY_SESSION_VERSION: "1",
    FAMILY_DB: db,
    FAMILY_MEDIA: fakeR2({ "items/0123456789abcdef/original.jpg": "JPEGDATA", "items/0123456789abcdef/thumb.webp": "WEBPDATA" }),
    ASSETS: { fetch: async (req) => new Response("<!doctype html><title>public</title><p>public page</p>", { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } }) },
    ...extra,
  };
}

const BASE = "https://nathanskown.dev";
let ipCounter = 0;
function req(path, { method = "GET", cookie, body, ip } = {}) {
  const headers = { "CF-Connecting-IP": ip || `198.51.100.${(ipCounter++ % 250) + 1}` };
  if (cookie) headers.cookie = cookie;
  if (body != null) headers["content-type"] = "application/x-www-form-urlencoded";
  return new Request(BASE + path, { method, headers, body, redirect: "manual" });
}
const call = (env, path, opts) => site.fetch(req(path, opts), env, { waitUntil() {} });

async function login(env, password = PASSWORD, ip) {
  return call(env, "/family/login", { method: "POST", body: new URLSearchParams({ password, next: "/family/" }).toString(), ip });
}

function cookieFrom(resp) {
  const all = resp.headers.getSetCookie();
  const one = all.find((c) => c.includes("Path=/family;"));
  return one ? one.split(";")[0] : null;
}

const PROTECTED = [
  "/family", "/family/", "/family/?q=ada", "/family/p/ada-example", "/family/p/nobody-here", "/family/i/0123456789abcdef",
  "/family/i/ffffffffffffffff", "/family/anything/else", "/family/logoutx", "/family-media", "/family-media/",
  "/family-media/items/0123456789abcdef/original.jpg", "/family-media/items/0123456789abcdef/thumb.webp",
  "/family-media/../family/", "/family/p/ada-example/",
];

function assertFamilyHeaders(resp, path) {
  assert.equal(resp.headers.get("x-robots-tag"), "noindex, nofollow, noarchive", path);
  assert.equal(resp.headers.get("cache-control"), "private, no-store", path);
}

/* ---------- tests ---------- */

test("password hash: right password passes, wrong ones fail, bad hash strings never pass", async () => {
  assert.ok(await fam.verifyPassword(PASSWORD, HASH));
  assert.ok(!(await fam.verifyPassword(PASSWORD + " ", HASH)));
  assert.ok(!(await fam.verifyPassword("", HASH)));
  assert.ok(!(await fam.verifyPassword(PASSWORD, "")));
  assert.ok(!(await fam.verifyPassword(PASSWORD, "plain-text-password")));
  assert.ok(!(await fam.verifyPassword(PASSWORD, HASH.replace("$50000$", "$1000$")))); // too few rounds refused
  assert.match(HASH, /^pbkdf2_sha256\$50000\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
  assert.ok(fam.constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2])));
  assert.ok(!fam.constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3])));
  assert.ok(!fam.constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])));
});

test("the hash script writes the same format the Worker reads", async () => {
  const { makeHash } = await import("../../tools/family_password_hash.mjs");
  const h = await makeHash("another fake password", 50000);
  assert.ok(await fam.verifyPassword("another fake password", h));
  assert.ok(!(await fam.verifyPassword("another fake passwore", h)));
});

test("session cookie: signed, versioned, expires after 90 days", async () => {
  const env = { FAMILY_SESSION_SECRET: SECRET, FAMILY_SESSION_VERSION: "1" };
  const v = await fam.makeSession(env);
  assert.ok(await fam.checkSession(env, v));
  assert.ok(!(await fam.checkSession({ ...env, FAMILY_SESSION_VERSION: "2" }, v)), "bumping the version logs everyone out");
  assert.ok(!(await fam.checkSession({ ...env, FAMILY_SESSION_SECRET: SECRET + "y" }, v)), "other secret");
  const [ver, exp, sig] = v.split(".");
  assert.ok(!(await fam.checkSession(env, `${ver}.${Number(exp) + 1}.${sig}`)), "edited expiry");
  assert.ok(!(await fam.checkSession(env, v, Date.now() + 91 * 86400e3)), "expired");
  assert.ok(await fam.checkSession(env, v, Date.now() + 89 * 86400e3));
  assert.ok(!(await fam.checkSession(env, "1.9999999999.AAAA")));
  assert.equal(await fam.makeSession({ FAMILY_SESSION_SECRET: "short" }), null, "a short secret keeps it locked");
  const cookies = fam.sessionCookies(v);
  for (const c of cookies) assert.match(c, /HttpOnly; Secure; SameSite=Lax; Max-Age=7776000$/);
  assert.deepEqual(cookies.map((c) => /Path=([^;]+)/.exec(c)[1]), ["/family", "/family-media"]);
});

test("without a session every /family and /family-media path is locked", async () => {
  const env = makeEnv();
  for (const cookie of [undefined, "nskn_family=garbage", "nskn_family=1.9999999999.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "other=1"]) {
    for (const path of PROTECTED) {
      for (const method of ["GET", "HEAD", "POST"]) {
        const r = await call(env, path, { method, cookie });
        const text = await r.text();
        assertFamilyHeaders(r, path);
        assert.ok([301, 303, 401].includes(r.status), `${method} ${path} -> ${r.status}`);
        if (r.status === 303) assert.match(r.headers.get("location"), /^\/family\/login/, path);
        if (r.status === 301) assert.equal(r.headers.get("location"), "https://nathanskown.dev/family/", path); // /family/.. normalised
        assert.ok(!/Ada|Bob|Testperson|Fake picnic|JPEGDATA|WEBPDATA/.test(text), `${method} ${path} leaked data`);
      }
    }
  }
});

test("media paths never redirect to a page and never answer without a session", async () => {
  const env = makeEnv();
  const r = await call(env, "/family-media/items/0123456789abcdef/original.jpg");
  assert.equal(r.status, 401);
  assertFamilyHeaders(r);
});

test("the login page is the only thing served without a session, and it is marked noindex", async () => {
  const env = makeEnv();
  const r = await call(env, "/family/login");
  assert.equal(r.status, 200);
  assertFamilyHeaders(r);
  const page = await r.text();
  assert.match(page, /type="password"/);
  assert.match(page, /noindex/);
  assert.ok(!/Ada|Example branch/.test(page));
});

test("a wrong password is refused and gives no cookie; the right one logs in", async () => {
  const env = makeEnv();
  const bad = await login(env, "wrong password");
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.getSetCookie().length, 0);
  assertFamilyHeaders(bad);
  const good = await login(env);
  assert.equal(good.status, 303);
  assert.equal(good.headers.get("location"), "/family/");
  assertFamilyHeaders(good);
  const cookie = cookieFrom(good);
  assert.ok(cookie && cookie.startsWith("nskn_family="));

  const home = await call(env, "/family/", { cookie });
  assert.equal(home.status, 200);
  assertFamilyHeaders(home);
  const html = await home.text();
  assert.match(html, /Example branch/);
  assert.match(html, /Ada Testperson/);

  const media = await call(env, "/family-media/items/0123456789abcdef/thumb.webp", { cookie });
  assert.equal(media.status, 200);
  assert.equal(media.headers.get("content-type"), "image/webp");
  assertFamilyHeaders(media);
  assert.equal(await media.text(), "WEBPDATA");

  const nokey = await call(env, "/family-media/secret.html", { cookie });
  assert.equal(nokey.status, 404, "only item keys can be read from the bucket");

  const out = await call(env, "/family/logout", { cookie });
  assert.equal(out.status, 303);
  assert.ok(out.headers.getSetCookie().every((c) => /Max-Age=0/.test(c)));
});

test("a login from another site is refused", async () => {
  const env = makeEnv();
  const r = await site.fetch(new Request(BASE + "/family/login", {
    method: "POST", body: "password=" + encodeURIComponent(PASSWORD),
    headers: { origin: "https://evil.example", "content-type": "application/x-www-form-urlencoded" },
  }), env, {});
  assert.equal(r.status, 403);
  assert.equal(r.headers.getSetCookie().length, 0);
});

test("after-login address stays inside /family/", () => {
  assert.equal(fam.safeNext("/family/p/ada-example"), "/family/p/ada-example");
  assert.equal(fam.safeNext("https://evil.example/"), "/family/");
  assert.equal(fam.safeNext("//evil.example/family/"), "/family/");
  assert.equal(fam.safeNext("/family//evil.example"), "/family/");
  assert.equal(fam.safeNext("/family/../wip/"), "/family/");
  assert.equal(fam.safeNext("/family/login"), "/family/");
});

test("the throttle trips after 10 wrong guesses in 15 minutes, even for the right password", async () => {
  const env = makeEnv();
  const ip = "203.0.113.77";
  for (let i = 0; i < fam.THROTTLE.perVisitor; i++) assert.equal((await login(env, "wrong " + i, ip)).status, 401, "try " + i);
  const blocked = await login(env, "wrong again", ip);
  assert.equal(blocked.status, 429);
  assertFamilyHeaders(blocked);
  const right = await login(env, PASSWORD, ip);
  assert.equal(right.status, 429, "locked out, right password or not");
  assert.equal(right.headers.getSetCookie().length, 0);
  // another visitor is not affected
  assert.equal((await login(env, PASSWORD, "203.0.113.78")).status, 303);
  // stored as a keyed hash, never the raw address
  const keys = env.FAMILY_DB.raw.prepare("SELECT k FROM login_throttle").all().map((r) => r.k);
  assert.ok(keys.every((k) => !k.includes("203.0.113")));
  // the window ends after 15 minutes
  const later = Date.now() + 16 * 60e3;
  const tk = [{ k: keys.find((k) => k.startsWith("ip:")), limit: fam.THROTTLE.perVisitor }];
  assert.ok(await fam.isThrottled(env.FAMILY_DB, tk));
  assert.ok(!(await fam.isThrottled(env.FAMILY_DB, tk, later)));
});

test("everyone together is capped too (many addresses guessing)", async () => {
  const db = fakeD1();
  const keys = [{ k: "all", limit: fam.THROTTLE.everyone }];
  for (let i = 0; i < fam.THROTTLE.everyone; i++) await fam.recordFailure(db, keys);
  assert.ok(await fam.isThrottled(db, keys));
});

test("not set up (a secret or the database missing) means locked, never open", async () => {
  for (const missing of ["FAMILY_PASSWORD_HASH", "FAMILY_SESSION_SECRET", "FAMILY_DB"]) {
    const env = makeEnv({ [missing]: undefined });
    const r = await login(env);
    assert.equal(r.status, 503, missing);
    assert.equal(r.headers.getSetCookie().length, 0);
    assert.equal((await call(env, "/family/")).status, 303, missing);
    assert.equal((await call(env, "/family-media/items/0123456789abcdef/original.jpg")).status, 401, missing);
  }
});

test("pages: person, item, search, living people show only name, birth year and relationships", async () => {
  const env = makeEnv();
  const cookie = cookieFrom(await login(env));
  const ada = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(ada, />Confirmed</);
  assert.match(ada, /Made-up test record/);
  assert.match(ada, /Faketown/);
  assert.match(ada, /loading="lazy"/);
  assert.match(ada, /\/family-media\/items\/0123456789abcdef\/thumb\.webp/);
  assert.match(ada, /Spouses[\s\S]*Bob Sample[\s\S]*>Unconfirmed</);

  const cy = await (await call(env, "/family/p/cy-example", { cookie })).text();
  assert.match(cy, /Cy Testperson/);
  assert.match(cy, /1990/);
  assert.match(cy, /Parents[\s\S]*Ada Testperson/);
  assert.ok(!/Died|Birthplace|Buried|Place of death/.test(cy), "no death or place fields for the living");

  const item = await (await call(env, "/family/i/0123456789abcdef", { cookie })).text();
  assert.match(item, /Fake picnic/);
  assert.match(item, /Not a real photo\./);
  assert.match(item, /src="\/family-media\/items\/0123456789abcdef\/original\.jpg"/);

  const search = await (await call(env, "/family/?q=testPERSON", { cookie })).text();
  assert.match(search, /2 found/);
  const none = await call(env, "/family/p/nobody-here", { cookie });
  assert.equal(none.status, 404);
  assertFamilyHeaders(none);

  const xss = await (await call(env, "/family/?q=%3Cscript%3Ealert(1)%3C/script%3E", { cookie })).text();
  assert.ok(!xss.includes("<script>alert"));
});

test("the database refuses place fields for living people and records without status or source", () => {
  const db = fakeD1().raw;
  db.exec(`INSERT INTO persons VALUES ('liv-one', 'Liv', NULL, NULL, 1985, NULL, 1, 'Example', NULL, 'confirmed', 'fake', 'x')`);
  assert.throws(() => db.exec(`INSERT INTO deceased_places VALUES ('liv-one', 'Faketown', NULL, NULL)`), /living/);
  db.exec(`INSERT INTO persons VALUES ('old-one', 'Old', NULL, NULL, 1885, '1950', 0, 'Example', NULL, 'confirmed', 'fake', 'x')`);
  db.exec(`INSERT INTO deceased_places VALUES ('old-one', 'Faketown', NULL, NULL)`);
  assert.throws(() => db.exec(`UPDATE persons SET is_living = 1, death_date = NULL WHERE id = 'old-one'`), /living/);
  assert.throws(() => db.exec(`INSERT INTO persons VALUES ('no-src', 'X', NULL, NULL, 1900, NULL, 0, 'Example', NULL, 'confirmed', '  ', 'x')`));
  assert.throws(() => db.exec(`INSERT INTO persons VALUES ('no-sts', 'X', NULL, NULL, 1900, NULL, 0, 'Example', NULL, 'maybe', 'fake', 'x')`));
  assert.throws(() => db.exec(`INSERT INTO persons VALUES ('liv-two', 'X', NULL, NULL, 1990, NULL, 1, 'Example', 'a bio', 'confirmed', 'fake', 'x')`));
  const cols = db.prepare("SELECT name FROM pragma_table_info('persons')").all().map((r) => r.name);
  assert.ok(!cols.some((c) => /place|city|residence|address|lat|lon|coord/.test(c)), "no place column on persons");
});

test("tree: parents above children, spouses on one line, everyone once", () => {
  const P = (id, birth_year, branch = "Example") => ({ id, given_name: id, birth_year, branch, is_living: 0, status: "confirmed" });
  const persons = [P("a", 1900), P("b", 1902), P("c", 1930), P("d", 1932), P("e", 1960), P("x", 1950, "Other")];
  const rels = [
    { person_a: "a", person_b: "b", type: "spouse" }, { person_a: "a", person_b: "c", type: "parent" },
    { person_a: "b", person_b: "c", type: "parent" }, { person_a: "a", person_b: "d", type: "parent" },
    { person_a: "c", person_b: "e", type: "parent" }, { person_a: "e", person_b: "x", type: "spouse" },
  ];
  const trees = pages.buildTrees(persons, rels);
  const ex = trees.find((t) => t.branch === "Example");
  assert.equal(ex.roots.length, 1);
  assert.equal(ex.roots[0].person.id, "a");
  assert.deepEqual(ex.roots[0].spouses.map((s) => s.id), ["b"]);
  assert.deepEqual(ex.roots[0].children.map((c) => c.person.id), ["c", "d"]);
  assert.equal(ex.roots[0].children[0].children[0].person.id, "e");
  const ids = [];
  const walk = (n) => { ids.push(n.person.id); n.children.forEach(walk); };
  ex.roots.forEach(walk);
  assert.deepEqual(ids.sort(), ["a", "c", "d", "e"]);
  // a loop in the data does not hang the page
  assert.ok(pages.buildTrees([P("p", 1), P("q", 2)], [{ person_a: "p", person_b: "q", type: "parent" }, { person_a: "q", person_b: "p", type: "parent" }]));
});

test("public site unchanged: no family headers, no family cookie, same security headers", async () => {
  const env = makeEnv();
  for (const path of ["/", "/finance/", "/sports/", "/music/", "/about/", "/familyx", "/families/", "/wip/"]) {
    const r = await call(env, path, { cookie: "nskn_family=whatever" });
    assert.equal(r.status, 200, path);
    assert.equal(r.headers.get("x-robots-tag"), null, path);
    assert.notEqual(r.headers.get("cache-control"), "private, no-store", path);
    assert.equal(r.headers.getSetCookie().length, 0, path);
    assert.ok(r.headers.get("content-security-policy"), path);
    assert.equal(r.headers.get("referrer-policy"), "strict-origin-when-cross-origin", path);
    assert.equal(await r.text(), "<!doctype html><title>public</title><p>public page</p>", path);
  }
  const www = await site.fetch(new Request("https://www.nathanskown.dev/family/p/x"), env, {});
  assert.equal(www.status, 301);
  assertFamilyHeaders(www);
});

test("robots.txt keeps crawlers out; sitemap and public pages never mention the archive", () => {
  const root = new URL("../../", import.meta.url);
  const robots = readFileSync(new URL("robots.txt", root), "utf8");
  assert.match(robots, /^Disallow: \/family$/m);
  assert.ok(!/family/i.test(readFileSync(new URL("sitemap.xml", root), "utf8")));
  for (const page of ["index.html", "about/index.html", "status/index.html", "under-the-hood/index.html", "wip/index.html", "404.html"]) {
    assert.ok(!/\/family\b|family-media/i.test(readFileSync(new URL(page, root), "utf8")), page);
  }
});
