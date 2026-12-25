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
const timeline = await import("../family-timeline.js");
const pages = await import("../family-pages.js");
const site = (await import("../index.js")).default;

/* ---------- fakes ---------- */

// D1-shaped wrapper around node:sqlite
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const dir = new URL("../family-migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => /^\d{4}_[a-z0-9_]+\.sql$/.test(x)).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
    _q: () => (/^\s*SELECT/i.test(sql) ? { results: db.prepare(sql).all(...args) } : (db.prepare(sql).run(...args), { success: true })),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => list.map((x) => x._q()), raw: db };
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
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ada-example', 'Ada', 'Example', 'Testperson', 1901, '1980-03-02', 0, 'Example', 'Fake bio.', 'confirmed', 'Made-up test record', '${now}');
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('bob-sample', 'Bob', 'Sample', NULL, 1899, '1975', 0, 'Example', NULL, 'unconfirmed', 'https://example.com/fake', '${now}');
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('cy-example', 'Cy', 'Testperson', NULL, 1990, NULL, 1, 'Example', NULL, 'confirmed', 'Made-up test record', '${now}');
    INSERT INTO deceased_places VALUES ('ada-example', 'Faketown', NULL, NULL);
    INSERT INTO relationships VALUES ('ada-example', 'cy-example', 'parent', 'confirmed', 'fake', '${now}');
    INSERT INTO relationships VALUES ('ada-example', 'bob-sample', 'spouse', 'unconfirmed', 'fake', '${now}');
    INSERT INTO items (id, type, title, date, caption, mime, r2_original, r2_thumb, status, source, updated_at) VALUES ('0123456789abcdef', 'photo', 'Fake picnic', '1950', 'Not a real photo.', 'image/jpeg', 'items/0123456789abcdef/original.jpg', 'items/0123456789abcdef/thumb.webp', 'confirmed', 'test', '${now}');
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
  "/family/timeline/", "/family/timeline/?unconfirmed=1", "/family/map/", "/family/map/?view=eu",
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
  assert.ok(!/Timeline|\/family\/map/.test(page), "login page has no Timeline or Map link");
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
  assert.match(html, /The Family Tree/);
  assert.match(html, /Ada Example \(Testperson\)/);

  const media = await call(env, "/family-media/items/0123456789abcdef/thumb.webp", { cookie });
  assert.equal(media.status, 200);
  assert.equal(media.headers.get("content-type"), "image/webp");
  assertFamilyHeaders(media);
  assert.equal(await media.text(), "WEBPDATA");

  const nokey = await call(env, "/family-media/secret.html", { cookie });
  assert.equal(nokey.status, 404, "only item keys can be read from the bucket");

  const ask = await call(env, "/family/logout", { cookie });
  assert.equal(ask.status, 200, "a plain visit to /family/logout asks first");
  assert.equal(ask.headers.getSetCookie().length, 0);
  assert.match(await ask.text(), /<form class="lof" method="post" action="\/family\/logout">/);

  const names = await call(env, "/family/names.json", { cookie });
  assert.equal(names.status, 200);
  assertFamilyHeaders(names);
  assert.ok((await names.json()).some((n) => n[1] === "Ada Example (Testperson)"));
  assert.equal((await call(env, "/family/names.json")).status, 303, "the name list needs the login too");

  const out = await call(env, "/family/logout", { method: "POST", cookie });
  assert.equal(out.status, 303);
  assert.ok(out.headers.getSetCookie().every((c) => /Max-Age=0/.test(c)));
});

test("another site cannot sign a relative out", async () => {
  const env = makeEnv();
  const r = await site.fetch(new Request(BASE + "/family/logout", { method: "POST", headers: { origin: "https://evil.example" }, redirect: "manual" }), env, {});
  assert.equal(r.status, 403);
  assert.equal(r.headers.getSetCookie().length, 0);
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
  assert.match(ada, /<h1 class="name">Ada Example \(Testperson\)<\/h1>/, "maiden surname first, married in parentheses");
  assert.ok(!/née/.test(ada));
  assert.match(ada, /alt="[^"]*Not a real photo\."/, "photo alt text comes from the title and caption");
  assert.match(ada, /Made-up test record/);
  assert.match(ada, /Faketown/);
  assert.match(ada, /loading="lazy"/);
  assert.match(ada, /\/family-media\/items\/0123456789abcdef\/thumb\.webp/);
  assert.match(ada, /Spouses[\s\S]*Bob Sample[\s\S]*>Not yet confirmed</);

  const cy = await (await call(env, "/family/p/cy-example", { cookie })).text();
  assert.match(cy, /Cy Testperson/);
  assert.match(cy, /1990/);
  assert.match(cy, /Parents[\s\S]*Ada Example \(Testperson\)/);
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
  db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('liv-one', 'Liv', NULL, NULL, 1985, NULL, 1, 'Example', NULL, 'confirmed', 'fake', 'x')`);
  assert.throws(() => db.exec(`INSERT INTO deceased_places VALUES ('liv-one', 'Faketown', NULL, NULL)`), /living/);
  db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('old-one', 'Old', NULL, NULL, 1885, '1950', 0, 'Example', NULL, 'confirmed', 'fake', 'x')`);
  db.exec(`INSERT INTO deceased_places VALUES ('old-one', 'Faketown', NULL, NULL)`);
  assert.throws(() => db.exec(`UPDATE persons SET is_living = 1, death_date = NULL WHERE id = 'old-one'`), /living/);
  assert.throws(() => db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('no-src', 'X', NULL, NULL, 1900, NULL, 0, 'Example', NULL, 'confirmed', '  ', 'x')`));
  assert.throws(() => db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('no-sts', 'X', NULL, NULL, 1900, NULL, 0, 'Example', NULL, 'maybe', 'fake', 'x')`));
  assert.throws(() => db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('liv-two', 'X', NULL, NULL, 1990, NULL, 1, 'Example', 'a bio', 'confirmed', 'fake', 'x')`));
  const cols = db.prepare("SELECT name FROM pragma_table_info('persons')").all().map((r) => r.name);
  assert.ok(!cols.some((c) => /place|city|residence|address|lat|lon|coord/.test(c)), "no place column on persons");
});

const tree = await import("../family-tree.js");

// a made-up family: "me", two parents, four grandparents, one great-grandparent, an aunt and her child, an in-law
const P = (id, given, maiden, married, birth_year, extra = {}) => ({ id, given_name: given, maiden_name: maiden, married_name: married, birth_year, death_date: null, is_living: 0, status: "confirmed", ...extra });
const FAM = [
  P("gg", "Gus", "Alder", null, 1850), P("ga", "Abe", "Alder", null, 1880), P("gb", "Bea", "Birch", "Alder", 1882),
  P("gc", "Cal", "Cedar", null, 1885), P("gd", "Dot", "Dunn", "Cedar", 1887),
  P("dad", "Ed", "Alder", null, 1910), P("mom", "Fay", "Cedar", "Alder", 1912), P("aunt", "Gil", "Alder", null, 1914),
  P("cousin", "Hal", "Alder", null, 1940), P("inlaw", "Ivy", "Elm", null, 1916), P("me", "Jo", "Alder", null, 1945, { is_living: 1 }),
  P("stray", "Kit", "Fir", null, 1900),
];
const R = (a, b, type = "parent") => ({ person_a: a, person_b: b, type });
const FAM_RELS = [
  R("gg", "ga"), R("ga", "dad"), R("gb", "dad"), R("ga", "aunt"), R("gb", "aunt"), R("gc", "mom"), R("gd", "mom"),
  R("dad", "me"), R("mom", "me"), R("aunt", "cousin"), R("ga", "gb", "spouse"), R("gc", "gd", "spouse"),
  R("dad", "mom", "spouse"), R("aunt", "inlaw", "spouse"),
];

test("tree: four family lines from the grandparents, father's side first", () => {
  const g = tree.familyGraph(FAM, FAM_RELS);
  assert.equal(tree.chooseRoot(g, "me"), "me");
  const lines = tree.familyLines(g, "me");
  assert.deepEqual(lines.map((l) => l.gp), ["ga", "gb", "gc", "gd"]);
  assert.deepEqual(lines.map((l) => l.key), ["alder", "birch", "cedar", "dunn"]);
  const alder = lines[0].members;
  for (const id of ["gg", "ga", "dad", "aunt", "cousin", "inlaw", "me"]) assert.ok(alder.has(id), id);
  assert.ok(!alder.has("gc") && !alder.has("stray"));
  assert.ok(lines[2].members.has("mom") && !lines[2].members.has("aunt"));
});

test("tree: parents above children, spouses side by side, nobody overlaps, loops do not hang", () => {
  const g = tree.familyGraph(FAM, FAM_RELS);
  const ids = new Set(FAM.map((p) => p.id));
  const lay = tree.layoutTree(g, ids, "me");
  assert.equal(lay.pos.size, FAM.length, "everyone placed once");
  for (const [par, kid] of FAM_RELS.filter((r) => r.type === "parent").map((r) => [r.person_a, r.person_b])) {
    assert.ok(lay.pos.get(par).y < lay.pos.get(kid).y, `${par} above ${kid}`);
  }
  assert.equal(lay.pos.get("dad").y, lay.pos.get("mom").y);
  const boxes = [...lay.pos.values()];
  for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) {
    const a = boxes[i], b = boxes[k];
    assert.ok(a.y !== b.y || Math.abs(a.x - b.x) >= tree.BOX.w, "boxes on a row do not overlap");
  }
  assert.ok(lay.pos.get("stray").y >= Math.max(...FAM.filter((p) => p.id !== "stray").map((p) => lay.pos.get(p.id).y)), "unconnected people go last");
  const paths = tree.treePaths(lay);
  assert.ok(paths.families.length >= 4 && paths.couples.length >= 3);
  // a family with no link to the main tree still gets parents above children, below the main tree
  const apart = tree.familyGraph([...FAM, P("st-kid", "Lu", "Fir", null, 1930)], [...FAM_RELS, R("stray", "st-kid")]);
  const al = tree.layoutTree(apart, new Set([...ids, "st-kid"]), "me");
  assert.ok(al.pos.get("stray").y < al.pos.get("st-kid").y);
  assert.ok(al.pos.get("stray").y > al.pos.get("me").y);
  const loop = tree.familyGraph([P("p", "P", null, null, 1), P("q", "Q", null, null, 2)], [R("p", "q"), R("q", "p")]);
  assert.ok(tree.layoutTree(loop, new Set(["p", "q"]), "p"));
});

test("tree page: whole family, line filter without JavaScript, names escaped in the drawing and the data", async () => {
  const evil = P("evil", `<img src=x onerror=alert(1)>`, `</script><script>alert(2)//`, null, 1950);
  const view = pages.buildTreeView([...FAM, evil], [...FAM_RELS, R("aunt", "evil")], "me");
  assert.equal(view.root, "me");
  assert.deepEqual(Object.keys(view.layouts).sort(), ["alder", "all", "birch", "cedar", "dunn"]);

  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  db.exec("DELETE FROM item_people; DELETE FROM relationships; DELETE FROM deceased_places; DELETE FROM persons;");
  const ins = db.prepare("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, 'Example', NULL, 'confirmed', 'Made-up test record', '2026-12-01')");
  for (const p of [...FAM, evil]) ins.run(p.id, p.given_name, p.maiden_name, p.married_name, p.birth_year, p.is_living);
  const rel = db.prepare("INSERT INTO relationships VALUES (?, ?, ?, 'confirmed', 'fake', '2026-12-01')");
  for (const r of [...FAM_RELS, R("aunt", "evil")]) rel.run(r.person_a, r.person_b, r.type);
  db.exec("INSERT INTO settings VALUES ('root_person', 'me')");
  const cookie = cookieFrom(await login(env));

  const people = await (await call(env, "/family/people", { cookie })).text();
  assert.match(people, /Spouse of Gil Alder, [^<]*’s aunt or uncle/, "an in-law is named as a spouse, not given the partner's own label");

  const home = await (await call(env, "/family/", { cookie })).text();
  assert.match(home, /The Family Tree/);
  assert.match(home, /aria-current="true"[^>]*>[\s\S]*?Whole family/);
  for (const s of ["Alder", "Birch", "Cedar", "Dunn"]) assert.match(home, new RegExp(`href="/family/\\?line=${s.toLowerCase()}"`));
  assert.match(home, /href="\/family\/p\/cousin"/, "every name is a link, so the tree works without JavaScript");
  assert.ok(!home.includes("<img src=x"), "names are escaped in the drawing");
  assert.ok(!home.includes("</script><script>alert(2)"), "names cannot close the data block");
  const data = JSON.parse(/<script type="application\/json" id="tree-data">([^<]*)<\/script>/.exec(home)[1]);
  assert.equal(data.sel, "all");
  assert.equal(data.lay.all.n, FAM.length, "everyone with a recorded link is drawn");
  assert.match(home, /Not yet connected to the tree[\s\S]*href="\/family\/p\/stray"/, "someone with no link is listed under the tree");
  assert.match(home, /<button type="button" id="vhome">Start with Jo<\/button><button type="button" id="vall">Whole tree<\/button>/);
  const az = await (await call(env, "/family/people", { cookie })).text();
  assert.match(az, /Everyone in the archive/);
  assert.match(az, /Everyone, A–Z[\s\S]*href="\/family\/p\/stray"[\s\S]*Grandparents · \d+/);

  const cedar = await (await call(env, "/family/?line=cedar", { cookie })).text();
  assert.match(cedar, /href="\/family\/\?line=cedar" data-l="cedar" class="on" aria-current="true"/);
  const cdata = JSON.parse(/id="tree-data">([^<]*)</.exec(cedar)[1]);
  assert.equal(cdata.sel, "cedar");
  assert.ok(cdata.lay.cedar.p.mom && !cdata.lay.cedar.p.aunt);
  assert.match(cedar, /class="pl[^"]*gone[^"]*" data-id="aunt"/, "people outside the line are hidden, not removed");
  const bad = await (await call(env, "/family/?line=%22%3E%3Cb%3E", { cookie })).text();
  assert.ok(!bad.includes('"><b>'));

  const focus = await (await call(env, "/family/?focus=cousin", { cookie })).text();
  assert.equal(JSON.parse(/id="tree-data">([^<]*)</.exec(focus)[1]).focus, "cousin");

  // profile: the headline says how this person is related, in words that never guess anyone's sex
  const gg = await (await call(env, "/family/p/gg", { cookie })).text();
  assert.match(gg, /Jo’s great-grandparent/);
  assert.match(gg, /Alder line/);
  const cousin = await (await call(env, "/family/p/cousin", { cookie })).text();
  assert.match(cousin, /Jo’s 1st cousin/);
  const me = await (await call(env, "/family/p/me", { cookie })).text();
  assert.ok(!/Died|Birthplace|Buried/.test(me));
  assert.match(me, /All four family lines/);
});

test("profile: the researcher's text is split into story, life spans, notes and sources without changing words", () => {
  const bio = "Lived in St. Louis for years. Worked at a mill.\n\nBorn: 1 May 1900 – 2 June 1970 (Confirmed) (Confirmed)\nDied: 1 May 1900 – 2 June 1970 (Confirmed)\n\nMarriage (Confirmed): Married in 1925.\n\nResearch note: Census (Unconfirmed)\nOne census lists a Fred.\n\nSources:\n- A record: https://example.com/a\n- https://example.com/b";
  const b = pages.parseBio(bio);
  assert.equal(b.lede, "Lived in St. Louis for years. Worked at a mill.");
  assert.equal(b.vitals.Born, "1 May 1900 – 2 June 1970 (Confirmed) (Confirmed)");
  assert.deepEqual(b.events, [{ label: "Marriage", conf: "Confirmed", text: "Married in 1925." }]);
  assert.deepEqual(b.research, [{ title: "Census", conf: "Unconfirmed", text: "One census lists a Fred." }]);
  assert.deepEqual(b.sources, ["A record: https://example.com/a", "https://example.com/b"]);
  const g = tree.familyGraph(FAM, FAM_RELS);
  assert.equal(pages.relationTo(g, "me", "ga").text, "grandparent");
  assert.deepEqual(pages.relationTo(g, "me", "inlaw"), { text: "aunt or uncle", who: "aunt", name: "Gil Alder", role: "Spouse" },
    "an in-law is worded through the marriage, with neutral words when no sex is recorded");
  assert.equal(pages.relationTo(g, "me", "stray"), null, "no connection, no label");
  assert.equal(pages.relationTo(g, "me", "me"), null);
});

test("profile: the researcher's summary leads and the portrait shows beside the name; never for living people", async () => {
  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  db.exec("UPDATE persons SET summary = 'Ada ran a made-up bakery.', portrait = '0123456789abcdef' WHERE id = 'ada-example'");
  assert.throws(() => db.exec("UPDATE persons SET summary = 'x' WHERE id = 'cy-example'"), /living/);
  assert.throws(() => db.exec("UPDATE persons SET portrait = '0123456789abcdef' WHERE id = 'cy-example'"), /living/);
  assert.throws(() => db.exec("UPDATE persons SET portrait = 'no-such-item' WHERE id = 'ada-example'"));
  const cookie = cookieFrom(await login(env));
  const ada = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(ada, /<p class="stand">Ada ran a made-up bakery\.<\/p>/);
  assert.match(ada, /Research summary[\s\S]*In the researcher’s words[\s\S]*<p>Fake bio\.<\/p>/, "the researcher's own text stays on the page, further down");
  assert.match(ada, /<header class="hero pic">[\s\S]*<img src="\/family-media\/items\/0123456789abcdef\/thumb\.webp" alt="Photo of Ada Example \(Testperson\)"/);
  const cy = await (await call(env, "/family/p/cy-example", { cookie })).text();
  assert.ok(!cy.includes('class="hero pic"'));
});

test("kinship: plain words from the recorded sex, step-ancestors, cousins with degree", () => {
  const S = (p, sex) => ({ ...p, sex });
  const people = [
    S(P("g1", "Gus", "Alder", null, 1820), "male"), S(P("g2", "Una", "Moss", "Alder", 1822), "female"),
    S(P("g2b", "Vi", "Reed", "Alder", 1830), "female"),
    S(P("a1", "Al", "Alder", null, 1850), "male"), S(P("b1", "Bo", "Alder", null, 1852), "male"),
    S(P("a2", "Cy", "Alder", null, 1880), "male"), S(P("b2", "Di", "Alder", null, 1882), "female"),
    S(P("a3", "Ed", "Alder", null, 1910), "male"), S(P("b3", "Flo", "Alder", null, 1912), "female"),
    S(P("me2", "Jo", "Alder", null, 1940), "male"), S(P("b4", "Hy", "Alder", null, 1942), "female"),
    S(P("sib", "Kay", "Alder", null, 1945), "female"), P("nosex", "Lee", "Alder", null, 1915),
  ];
  const rels = [
    R("g1", "a1"), R("g2", "a1"), R("g1", "b1"), R("g2", "b1"), R("g1", "g2", "spouse"), R("g1", "g2b", "spouse"),
    R("a1", "a2"), R("a2", "a3"), R("a3", "me2"), R("a3", "sib"), R("b1", "b2"), R("b2", "b3"), R("b3", "b4"),
    R("a2", "nosex"),
  ];
  const g = tree.familyGraph(people, rels);
  const t = (id) => (pages.relationTo(g, "me2", id) || {}).text;
  assert.equal(t("g1"), "great-great-grandfather");
  assert.equal(t("g2"), "great-great-grandmother");
  assert.equal(t("g2b"), "step-great-great-grandmother", "married to an ancestor, not recorded as that line's parent");
  assert.equal(t("a2"), "grandfather");
  assert.equal(t("a1"), "great-grandfather");
  assert.equal(t("b1"), "great-great-uncle");
  assert.equal(t("b2"), "1st cousin twice removed");
  assert.equal(t("b3"), "2nd cousin once removed");
  assert.equal(t("b4"), "3rd cousin");
  assert.equal(t("sib"), "sister");
  assert.equal(t("nosex"), "aunt or uncle", "no recorded sex: both words, never a guess");
  assert.equal(pages.relationTo(g, "a3", "b1").text, "great-uncle");
});

test("names, sibling links and labels: export names everywhere, dashed unconfirmed siblings, one capitalised label", async () => {
  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  db.exec(`UPDATE persons SET display_name = 'Ada (Adeline) Example (Testperson)', sex = 'female' WHERE id = 'ada-example';
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at, display_name)
      VALUES ('mary-a', 'Mary A.', NULL, 'Sample', 1850, '1900', 0, 'Example', 'Born: About 1850 (Unconfirmed as a vital date)\nDied: 1900 (Confirmed)', 'unconfirmed', 'fake', 'x', 'Mary A. Sample');
    INSERT INTO relationships VALUES ('bob-sample', 'mary-a', 'sibling', 'unconfirmed', 'fake', 'x');
    INSERT INTO context (id, kind, title, body, url, date, status, source, updated_at) VALUES
      ('00000000000000aa', 'note', 'A made-up lead', 'See https://example.com/lead', NULL, NULL, 'unconfirmed', 'fake', 'x'),
      ('00000000000000bb', 'link', 'A made-up postcard', NULL, 'https://example.com/card', NULL, 'unconfirmed', 'fake', 'x');`);
  const cookie = cookieFrom(await login(env));
  const home = await (await call(env, "/family/", { cookie })).text();
  assert.match(home, /Ada \(Adeline\) Example \(Testperson\)/);
  const data = JSON.parse(/id="tree-data">([^<]*)</.exec(home)[1]);
  assert.equal(data.nm["ada-example"][0], "Ada (Adeline) Example (Testperson)", "the embedded data uses the same name");
  assert.match(home, /<path class="s u" d="[^"]+" data-p="(bob-sample mary-a|mary-a bob-sample)"/, "an unconfirmed sibling link is drawn dashed");
  assert.ok(!/\(unconfirmed\)|, unconfirmed|· unconfirmed/.test(home), "no lowercase labels");
  assert.match(home, /Research notes and links[\s\S]*A made-up lead[\s\S]*href="https:\/\/example\.com\/lead"[\s\S]*href="https:\/\/example\.com\/card"/);
  const search = await (await call(env, "/family/?q=adeline", { cookie })).text();
  assert.match(search, /1 found/);
  const mary = await (await call(env, "/family/p/mary-a", { cookie })).text();
  assert.match(mary, /<h1 class="name">Mary A\. Sample<\/h1>/);
  assert.match(mary, /<dt>Born<\/dt><dd>About 1850 <span class="b warn">Not yet confirmed<\/span><\/dd>/, "the label shows once, as the standard tag");
  assert.ok(!/\(unconfirmed\)|Unconfirmed as a vital date\)<\/dd>/.test(mary));
  assert.equal((mary.match(/>Not yet confirmed</g) || []).length >= 1, true);
});

test("review fixes: readable links, one label word, relationship chain, spelling variants", () => {
  assert.match(pages.linkify("see https://en.wikipedia.org/wiki/Fourth_(Union) here"), /href="https:\/\/en\.wikipedia\.org\/wiki\/Fourth_\(Union\)"[^>]*>en\.wikipedia\.org<\/a> here/, "a balanced ) stays in the address");
  assert.match(pages.linkify("(see https://example.org/a)"), /href="https:\/\/example\.org\/a"[^>]*>example\.org<\/a>\)/, "a closing ) outside the address stays text");
  const people = [{ ...P("gp", "Gus", "Alder", null, 1880), sex: "male" }, { ...P("dad", "Al", "Alder", null, 1910), sex: "male" },
    { ...P("unc", "Bo", "Alder", null, 1912), sex: "male" }, { ...P("me", "Jo", "Alder", null, 1940), sex: "male" },
    { ...P("aw", "Cy", "Moss", "Alder", 1915), sex: "female" }, { ...P("cz", "Di", "Alder", null, 1945), sex: "female" }];
  const g = tree.familyGraph(people, [R("gp", "dad"), R("gp", "unc"), R("dad", "me"), R("unc", "cz"), R("unc", "aw", "spouse")]);
  const c = pages.relationChain(g, "me", "unc");
  assert.deepEqual([c.role, c.who, c.term], ["Brother", "dad", "father"], "uncle: brother of the father");
  const w = pages.relationChain(g, "me", "aw");
  assert.deepEqual([w.role, w.who, w.term], ["Wife", "unc", "uncle"]);
  assert.equal(pages.relationChain(g, "me", "gp"), null, "direct ancestors need no chain");
  // a link still in doubt anywhere on the way says so; one between two living people does not count
  const U = (x, y, ty = "parent") => ({ ...R(x, y, ty), status: "unconfirmed" });
  const doubt = tree.familyGraph(people, [U("gp", "dad"), R("gp", "unc"), R("dad", "me"), R("unc", "cz"), R("unc", "aw", "spouse")]);
  assert.deepEqual(pages.relationTo(doubt, "me", "gp"), { text: "grandfather", unc: true });
  assert.deepEqual(pages.relationTo(doubt, "me", "dad"), { text: "father" });
  assert.equal(pages.relationTo(doubt, "me", "aw").unc, true, "through the uncle, whose tie is in doubt");
  assert.equal(pages.relationChain(doubt, "me", "aw").termUnc, true);
  const alive = people.map((p) => (["gp", "dad"].includes(p.id) ? { ...p, is_living: 1 } : { ...p, is_living: 0 }));
  assert.deepEqual(pages.relationTo(tree.familyGraph(alive, [U("gp", "dad"), R("dad", "me")]), "me", "gp"), { text: "grandfather" });
  const ps = [{ ...P("m1", "Ann", "Moses", null, 1850), bio: "Story.\n\nOther spellings: Mozis" }, P("m2", "Bea", "Mosses", null, 1860)];
  assert.deepEqual(pages.searchPeople(ps, "mosses").map((p) => p.id), ["m1", "m2"], "doubled letters fold together");
  assert.deepEqual(pages.searchPeople(ps, "mozis").map((p) => p.id), ["m1"], "other spellings are searched");
});

test("link check: two failures in a row mark a link dead; sites that refuse scripts do not count", async () => {
  const links = await import("../family-links.js");
  assert.deepEqual(links.linksIn("see https://a.example/x (and https://b.example/w_(y)) done."), ["https://a.example/x", "https://b.example/w_(y)"]);
  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  db.exec(`UPDATE persons SET bio = 'Story.\n\nNote: https://gone.example/a https://blocked.example/b https://down.example/c https://fine.example/d' WHERE id = 'ada-example'`);
  const answers = { "https://gone.example/a": 404, "https://blocked.example/b": 403, "https://fine.example/d": 200 };
  const fetchFn = async (url) => { if (!(url in answers)) throw new Error("no answer"); return { status: answers[url] }; };
  const first = await links.checkFamilyLinks(env, { fetchFn, now: new Date("2026-12-01T09:07:00Z") });
  assert.equal(first.checked, 4);
  assert.equal((await links.deadLinks(env.FAMILY_DB)).size, 0, "one failure is not enough");
  await links.checkFamilyLinks(env, { fetchFn, now: new Date("2026-12-02T09:07:00Z") });
  assert.deepEqual([...(await links.deadLinks(env.FAMILY_DB))].sort(), ["https://down.example/c", "https://gone.example/a"]);
  const cookie = cookieFrom(await login(env));
  const ada = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(ada, />gone\.example<\/a> <span class="dead">link may be dead<\/span>/);
  assert.ok(!/>blocked\.example<\/a> <span class="dead">/.test(ada) && !/>fine\.example<\/a> <span class="dead">/.test(ada));
  answers["https://gone.example/a"] = 200;
  await links.checkFamilyLinks(env, { fetchFn, now: new Date("2026-12-03T09:07:00Z") });
  assert.ok(!(await links.deadLinks(env.FAMILY_DB)).has("https://gone.example/a"), "a link that works again is cleared");
});

test("thin pages and next leads; item pages show the viewing copy with the original to download", async () => {
  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  db.exec(`UPDATE persons SET bio = 'Short story.\n\nNext lead: Look for a made-up record.', birth_year = NULL, death_date = NULL WHERE id = 'ada-example';
    UPDATE items SET r2_view = 'items/0123456789abcdef/view-1600.webp'`);
  const cookie = cookieFrom(await login(env));
  const ada = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(ada, /<dt>Dates<\/dt><dd><span class="muted">Not yet found<\/span>/, "no empty Born and Died boxes");
  assert.match(ada, /What we are looking for[\s\S]*Look for a made-up record/);
  const it = await (await call(env, "/family/i/0123456789abcdef", { cookie })).text();
  assert.match(it, /src="\/family-media\/items\/0123456789abcdef\/view-1600\.webp"/);
  assert.match(it, /href="\/family-media\/items\/0123456789abcdef\/original\.jpg" download>Download original/);
});

test("record citations fold under the entry word for word; a different label stays in the sentence", async () => {
  const pages = await import("../family-pages.js");
  const t = "Born 1 May 1900 in Faketown (Confirmed, a made-up census index entry, example.org). Buried at Nowhere Hill (Unconfirmed as a burial place, a made-up grave listing on example.com). Lived in Smallville (or nearby).";
  const r = pages.splitCites(t, "Confirmed");
  assert.equal(r.main, "Born 1 May 1900 in Faketown. Buried at Nowhere Hill (Unconfirmed). Lived in Smallville (or nearby).");
  assert.deepEqual(r.cites, ["Confirmed, a made-up census index entry, example.org", "Unconfirmed as a burial place, a made-up grave listing on example.com"]);
  assert.equal(pages.splitCites("Short (a made-up census index entry).", "").main, "Short (a made-up census index entry).", "too little left: nothing moves");
  assert.equal(pages.splitCites("A made-up son of Fake Sr. (Confirmed, a made-up census index entry).", "Confirmed").main, "A made-up son of Fake Sr.");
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

test("research-process sentences fold under the entry word for word; the story keeps the rest", async () => {
  const { splitNotes } = await import("../family-pages.js");
  const t = "Fake Sample farmed near Exampleton for forty years. The 1901 register has now been read. Mrs. Sample kept the store.";
  const r = splitNotes(t);
  assert.equal(r.main, "Fake Sample farmed near Exampleton for forty years. Mrs. Sample kept the store.");
  assert.deepEqual(r.notes, ["The 1901 register has now been read."]);
  assert.deepEqual(splitNotes("Short. This pass found nothing.").notes, [], "too little would be left, so nothing moves");
});

/* ---------- timeline and map (fake data only) ---------- */

function seedTimeline(db) {
  db.raw.exec(`
    INSERT INTO places VALUES ('faketown', 'Faketown, Illinois, United States', 'town', 'Illinois', 'United States', 40.1, -89.2, 1);
    INSERT INTO places VALUES ('adel-fake', 'Adelnau (now Odolanow), Greater Poland, Poland', 'town', 'Greater Poland', 'Poland', 51.57, 17.67, 1);
    INSERT INTO places VALUES ('hidden-town', 'Hidden Town', 'town', NULL, NULL, 10, 10, 0);
    INSERT INTO places VALUES ('nd-fake', 'North Dakota, United States', 'state', 'North Dakota', 'United States', 47.5, -100.5, 1);
    INSERT INTO places VALUES ('ua-fake', 'Ukraine', 'country', NULL, 'Ukraine', 49.0, 32.0, 1);
    INSERT INTO places VALUES ('pin-oak-fake', 'Pin Oak', 'town', NULL, NULL, 38.0, -90.0, 1);
    INSERT INTO life_events VALUES ('e-ada-birth', 'ada-example', NULL, 'birth', '2 March 1901', 1901, 3, 2, 'day', 'faketown', 'structured', 'confirmed', 'Made-up birth record', NULL);
    INSERT INTO life_events VALUES ('e-ada-death', 'ada-example', NULL, 'death', 'about 1980', 1980, NULL, NULL, 'about', 'adel-fake', 'structured', 'unconfirmed', 'Made-up death record', NULL);
    INSERT INTO life_events VALUES ('e-bob-birth', 'bob-sample', NULL, 'birth', '1899', 1899, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'Made-up census', NULL);
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at)
      VALUES ('barbara-gassman', 'Barbara', 'Gassman', NULL, 1900, '1964', 0, 'Gassman', NULL, 'confirmed', 'Made-up test record', 'x');
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at)
      VALUES ('brick-one', 'Ira', 'Brickie', NULL, 1870, '1940', 0, 'Brickie', NULL, 'confirmed', 'Made-up test record', 'x');
    INSERT INTO life_events VALUES ('e-brick-origin', 'brick-one', NULL, 'origin', 'about 1870', 1870, NULL, NULL, 'about', 'ua-fake', 'structured', 'unconfirmed', 'Family memory', NULL);
    INSERT INTO life_events VALUES ('e-brick-death', 'brick-one', NULL, 'death', '1940', 1940, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'Made-up death record', NULL);
    INSERT INTO life_events VALUES ('e-bob-state', 'bob-sample', NULL, 'residence', '1905', 1905, NULL, NULL, 'year', 'nd-fake', 'structured', 'confirmed', 'Made-up state record', NULL);
    INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at)
      VALUES ('emma-hoech', 'Emma', 'Hoech', NULL, 1880, '1950', 0, 'Hoech', NULL, 'confirmed', 'Made-up test record', 'x');
    INSERT INTO life_events VALUES ('e-emma-burial', 'emma-hoech', NULL, 'burial', '1950', 1950, NULL, NULL, 'year', 'pin-oak-fake', 'structured', 'confirmed', 'Made-up burial record', 'Pin Oak');
    INSERT INTO life_events VALUES ('e-barb-birth', 'barbara-gassman', NULL, 'birth', '1900', 1900, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'Made-up birth record', NULL);
    INSERT INTO life_events VALUES ('e-barb-death', 'barbara-gassman', NULL, 'death', '1964', 1964, NULL, NULL, 'year', NULL, 'structured', 'confirmed', 'Made-up death record', NULL);
    INSERT INTO life_events VALUES ('e-ada-arrive', 'ada-example', NULL, 'immigration', '1901', 1901, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'Made-up arrival', NULL);
    INSERT INTO life_events VALUES ('e-ada-live', 'ada-example', NULL, 'residence', '1901', 1901, NULL, NULL, 'year', 'adel-fake', 'structured', 'confirmed', 'Made-up residence', NULL);
    INSERT INTO life_events VALUES ('e-ada-undated', 'ada-example', NULL, 'census', 'undated', NULL, NULL, NULL, 'unknown', NULL, 'structured', 'confirmed', 'Made-up undated census', NULL);
  `);
}

test("St. before a capitalized name is Saint, and a real street is still scrubbed", () => {
  assert.equal(timeline.scrubShown("buried at St. Louis"), "buried at St. Louis");
  assert.equal(timeline.scrubShown("Burial note (no street address given)"), "Burial note (no street address given)");
  assert.equal(timeline.scrubShown("Residence, no address given"), "Residence, no address given");
  assert.equal(timeline.scrubShown("[snippet withheld: sensitive wording]"), "Source withheld");
  assert.ok(!/\(0 sources/.test(timeline.scrubShown("County record (0 sources")));
  assert.ok(!/\($/.test(timeline.scrubShown("County record (")));
  assert.ok(!/Oak Street/.test(timeline.scrubShown("Lived on Oak Street, no street address given")));
  assert.equal(timeline.scrubShown("buried at St. Mary Cemetery"), "buried at St. Mary Cemetery");
  assert.ok(!/Oak St/.test(timeline.scrubShown("Lived on Oak St. for years")));
  assert.ok(!/12 Oak Street/.test(timeline.scrubShown("12 Oak Street, Othertown")));
});

test("timeline and map stay locked, keep family headers, and leak no event data", async () => {
  const env = makeEnv();
  seedTimeline(env.FAMILY_DB);
  for (const path of ["/family/timeline/", "/family/map/", "/family/timeline/?unconfirmed=1"]) {
    const r = await call(env, path);
    assert.equal(r.status, 303, path);
    assert.match(r.headers.get("location"), /^\/family\/login\?next=/);
    assertFamilyHeaders(r, path);
    const text = await r.text();
    assert.ok(!/Faketown|Adelnau|Ada Example|life_events/.test(text), path);
  }
  const missing = await call(env, "/family/timeline/nope");
  assert.equal(missing.status, 303);
  assertFamilyHeaders(missing);
  const cookie = cookieFrom(await login(env));
  const post = await call(env, "/family/timeline/", { method: "POST", cookie });
  assert.equal(post.status, 405);
  assertFamilyHeaders(post);
  const nf = await call(env, "/family/timeline/extra", { cookie });
  assert.equal(nf.status, 404);
  assertFamilyHeaders(nf);
});

test("D1 refuses living people, unapproved places, bio rows without approval, and Barbara Gassman death places", () => {
  const db = fakeD1().raw;
  db.exec(`INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at)
    VALUES ('liv-one', 'Liv', NULL, NULL, 1985, NULL, 1, 'Example', NULL, 'confirmed', 'fake', 'x'),
           ('old-one', 'Old', NULL, NULL, 1885, '1950', 0, 'Example', NULL, 'confirmed', 'fake', 'x'),
           ('barbara-gassman', 'Barbara', 'Gassman', NULL, 1900, '1964', 0, 'Gassman', NULL, 'confirmed', 'fake', 'x'),
           ('emma-hoech', 'Emma', 'Hoech', NULL, 1880, '1950', 0, 'Hoech', NULL, 'confirmed', 'fake', 'x');
    INSERT INTO places VALUES ('faketown', 'Faketown', 'town', NULL, NULL, 40.1, -89.2, 1);
    INSERT INTO places VALUES ('pin-oak-fake', 'Pin Oak', 'town', NULL, NULL, 38.0, -90.0, 1);
    INSERT INTO places VALUES ('adams-fake', 'Adams County', 'county', NULL, NULL, 39.9, -91.4, 1);
    INSERT INTO places VALUES ('nope', 'Nope', 'town', NULL, NULL, 1, 1, 0);`);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x1', 'liv-one', NULL, 'birth', '1985', 1985, NULL, NULL, 'year', NULL, 'structured', 'confirmed', 'fake', NULL)`), /living/);
  db.exec(`INSERT INTO life_events VALUES ('x2', 'old-one', NULL, 'birth', '1885', 1885, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'fake', NULL)`);
  assert.throws(() => db.exec(`UPDATE persons SET is_living = 1, death_date = NULL WHERE id = 'old-one'`), /living/);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x3', 'old-one', 'liv-one', 'marriage', '1910', 1910, NULL, NULL, 'year', NULL, 'structured', 'confirmed', 'fake', NULL)`), /living/);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x4', 'old-one', NULL, 'death', '1950', 1950, NULL, NULL, 'year', 'nope', 'structured', 'confirmed', 'fake', NULL)`), /not approved/);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x5', 'old-one', NULL, 'census', '1910', 1910, NULL, NULL, 'year', 'faketown', 'bio_reviewed', 'confirmed', 'fake', NULL)`), /not approved/);
  db.exec(`INSERT INTO bio_place_approvals VALUES ('ap1', 'old-one', 'census', '1910', 'Faketown', 'approved', 'fake')`);
  db.exec(`INSERT INTO life_events VALUES ('x5', 'old-one', NULL, 'census', '1910', 1910, NULL, NULL, 'year', 'faketown', 'bio_reviewed', 'confirmed', 'fake', NULL)`);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x6', 'barbara-gassman', NULL, 'death', '1964', 1964, NULL, NULL, 'year', 'faketown', 'structured', 'confirmed', 'fake', NULL)`), /barbara-gassman/);
  assert.throws(() => db.exec(`INSERT INTO life_events VALUES ('x7', 'barbara-gassman', NULL, 'burial', '1964', 1964, NULL, NULL, 'year', NULL, 'structured', 'confirmed', 'fake', 'Adams County')`), /barbara-gassman/);
  db.exec(`INSERT INTO life_events VALUES ('x8', 'emma-hoech', NULL, 'burial', '1950', 1950, NULL, NULL, 'year', 'adams-fake', 'structured', 'confirmed', 'fake', 'Adams County')`);
  assert.throws(() => db.exec(`INSERT INTO places VALUES ('bad', 'Bad', 'street', NULL, NULL, 0, 0, 1)`));
});

test("timeline and map: confirmed by default, unconfirmed marked, same filters, header links, list fallback", async () => {
  const env = makeEnv();
  seedTimeline(env.FAMILY_DB);
  const cookie = cookieFrom(await login(env));
  const home = await (await call(env, "/family/", { cookie })).text();
  assert.match(home, /href="\/family\/timeline\/"/);
  assert.match(home, /href="\/family\/map\/"/);
  assert.match(home, /<details class="menu">[\s\S]*Timeline[\s\S]*Map/);

  const tl = await (await call(env, "/family/timeline/", { cookie })).text();
  assert.match(tl, /<h1>Timeline<\/h1>/);
  assert.match(tl, /Ada Example \(Testperson\)/);
  assert.match(tl, /Faketown, Illinois, United States/);
  assert.match(tl, /2 March 1901/);
  assert.ok(!/about 1980/.test(tl), "unconfirmed death hidden by default");
  assert.ok(!/Cy Testperson/.test(tl), "living people never appear");
  assert.ok(!/informant|cause of death|funeral home|mortuary|undertaker/i.test(tl));
  assert.match(tl, /Show unconfirmed events/);
  assert.match(tl, /href="\/family\/timeline\/\?unconfirmed=1"/);

  const tlU = await (await call(env, "/family/timeline/?unconfirmed=1&from=1900", { cookie })).text();
  assert.match(tlU, /about 1980/);
  assert.match(tlU, /Unconfirmed/);
  assert.match(tlU, /class="tl-item unc"/);
  assert.match(tlU, /Hide unconfirmed events/);
  assert.match(tlU, /href="\/family\/timeline\/\?from=1900"/, "the toggle keeps the other filters");
  assert.match(tlU, /name="unconfirmed" value="1"/);
  assert.match(tlU, /Adelnau \(now Odolanow\)/);

  const map = await (await call(env, "/family/map/", { cookie })).text();
  assert.match(map, /role="group"/);
  assert.match(map, /aria-labelledby="map-title map-desc"/);
  assert.match(map, /aria-current="true">North America/);
  assert.match(map, /<summary>Filters<\/summary>/);
  assert.match(map, /<option value="1909">1900s<\/option>/, "a decade runs to its last year");
  assert.ok(!/class="leg/.test(map), "migration lines stay off until one person is filtered");
  assert.match(map, /Places A–Z/);
  assert.match(map, /Faketown, Illinois, United States/);
  assert.match(map, /See these events on the timeline/);
  assert.ok(!/about 1980/.test(map));
  assert.ok(!/Hidden Town/.test(map));
  assert.match(map, /Natural Earth/);
  assert.ok(!/aria-label="North Dakota/.test(map), "state-level places are not pins");
  assert.ok(!/aria-label="Ukraine/.test(map), "the Brickie origin is never a pin");
  const tlState = await (await call(env, "/family/timeline/", { cookie })).text();
  assert.match(tlState, /North Dakota, United States/, "state-level events stay on the timeline");
  const emma = await (await call(env, "/family/timeline/?person=emma-hoech", { cookie })).text();
  assert.match(emma, /1950 · Buried/);
  assert.match(emma, /Pin Oak/, "Emma Hoech's burial place is shown");
  const mapFiltered = await (await call(env, "/family/map/?type=birth&ancestors=1&person=ada-example", { cookie })).text();
  assert.match(mapFiltered, /<option value="birth" selected>/);
  assert.match(mapFiltered, /name="ancestors" value="1" checked/);
  assert.match(mapFiltered, /Showing <b>Ada Example \(Testperson\) and their ancestors · Born<\/b>/, "the page says whose map it is");
  assert.match(mapFiltered, /Clear filters/);

  const mapU = await (await call(env, "/family/map/?unconfirmed=1", { cookie })).text();
  assert.match(mapU, /Unconfirmed/);
  assert.match(mapU, /Adelnau \(now Odolanow\)/);

  const brick = await (await call(env, "/family/timeline/", { cookie })).text();
  assert.ok(!/Family memory/.test(brick), "Brickie origin stays hidden by default");
  const brickU = await (await call(env, "/family/timeline/?unconfirmed=1&person=brick-one", { cookie })).text();
  assert.match(brickU, /Origin/);
  assert.match(brickU, /Unconfirmed/);
  const brickMap = await (await call(env, "/family/map/?unconfirmed=1&person=brick-one", { cookie })).text();
  assert.ok(!/aria-label="Ukraine/.test(brickMap), "country-level origin is never a pin");
  assert.match(brickMap, /Unconfirmed/);
  assert.match(brickMap, /class="leg unc"/, "an origin line is dashed and marked Unconfirmed");
  const brickHidden = await (await call(env, "/family/map/?person=brick-one", { cookie })).text();
  assert.ok(!/class="leg/.test(brickHidden), "the origin line stays hidden until unconfirmed events are shown");
  const legs = timeline.migrationLegs(
    { persons: [], rels: [], stored: null },
    [
      { person_id: "brick-one", kind: "origin", year: 1870, place_id: "ua", lat: 49, lon: 32, level: "country", status: "unconfirmed" },
      { person_id: "brick-one", kind: "birth", year: 1870, place_id: "home", lat: 40, lon: -89, level: "town", status: "confirmed" },
      { person_id: "brick-one", kind: "death", year: 1940, place_id: "away", lat: 41, lon: -90, level: "town", status: "confirmed" },
    ],
    { person: "brick-one" },
  );
  assert.equal(legs.filter((leg) => leg.originLine).length, 1);
  assert.ok(legs.filter((leg) => !leg.originLine).every((leg) => leg.from.kind !== "origin" && leg.to.kind !== "origin"));
  assert.ok(legs.find((leg) => leg.originLine).unconfirmed);
  const sameYear = await (await call(env, "/family/timeline/?person=ada-example&unconfirmed=1", { cookie })).text();
  assert.ok(sameYear.indexOf("· Born") < sameYear.indexOf("· Died"), "the timeline lists birth before death");
  assert.ok(sameYear.indexOf("· Immigrated") < sameYear.indexOf("· Lived"), "arrival comes before residence in the same year");
  assert.match(sameYear, /Date unknown · Census/);
  assert.ok(!/>undated</.test(sameYear) && !/undated ·/.test(sameYear), "the page does not show the word undated");

  const barb = await (await call(env, "/family/timeline/?person=barbara-gassman", { cookie })).text();
  assert.match(barb, /1964 · Died/);
  assert.ok(!/1964 · Died[\s\S]{0,120}Faketown/.test(barb), "Barbara Gassman's death has no place");
  const barbMap = await (await call(env, "/family/map/?person=barbara-gassman&unconfirmed=1", { cookie })).text();
  assert.ok(!/Died · <a href="\/family\/p\/barbara-gassman">/.test(barbMap) || !/Faketown[\s\S]{0,200}Died · <a href="\/family\/p\/barbara-gassman">/.test(barbMap));

  const filters = "line=&person=ada-example&type=birth&from=1900&to=1910";
  const a = await (await call(env, `/family/timeline/?${filters}`, { cookie })).text();
  const b = await (await call(env, `/family/map/?${filters}`, { cookie })).text();
  assert.match(a, /2 March 1901/);
  assert.match(b, /2 March 1901/);
  assert.ok(!/1899 · Born/.test(a) && !/1899 · Born/.test(b), "Bob Sample's 1899 birth is outside these filters");

  const empty = makeEnv();
  const c2 = cookieFrom(await login(empty));
  const emptyMap = await (await call(empty, "/family/map/", { cookie: c2 })).text();
  assert.match(emptyMap, /No places yet/);
  const emptyTl = await (await call(empty, "/family/timeline/", { cookie: c2 })).text();
  assert.match(emptyTl, /No timeline events yet/);
});


test("a wedding recorded under both spouses shows once, with both names and the fuller date", () => {
  const person = (id) => ({ id, given_name: id, is_living: 0 });
  const wed = (id, who, x) => ({ id, person_id: who, kind: "marriage", year: 1930, month: null, day: null, status: "confirmed", source: "x", place_name: null, ...x });
  const archive = {
    persons: [person("ann"), person("bo"), person("cy")], stored: null,
    rels: [{ person_a: "ann", person_b: "bo", type: "spouse", status: "confirmed" }],
    events: [wed("w1", "ann", { place_name: "Faketown" }), wed("w2", "bo", { month: 5, day: 3, date_text: "3 May 1930" }), wed("w3", "cy", {})],
  };
  const got = timeline.filterEvents(archive, {});
  assert.equal(got.length, 2, "the couple's wedding is one entry and the stranger's is kept");
  const one = got.find((e) => e.spouse);
  assert.equal(one.date_text, "3 May 1930");
  assert.equal(one.place_name, "Faketown");
  assert.equal(timeline.filterEvents(archive, { person: "ann" }).length, 1);
  assert.equal(timeline.filterEvents(archive, { person: "bo" }).length, 1);
  archive.events[1].status = "unconfirmed";
  assert.equal(timeline.filterEvents(archive, { unconfirmed: true }).length, 3, "records that disagree stay apart");
});

test("events in one year run by month, and undated ones stay inside the person's life", () => {
  const e = (id, kind, month, who = "ann") => ({ id, person_id: who, kind, year: 1900, month, day: null, status: "confirmed", source: "x" });
  const archive = {
    persons: [{ id: "ann", is_living: 0 }, { id: "bo", is_living: 0 }], rels: [], stored: null,
    events: [e("died", "death", 3), e("lived", "residence", null), e("bo-born", "birth", 5, "bo"), e("bo-moved", "residence", 9, "bo"), e("bo-wed", "marriage", 7, "bo")],
  };
  assert.deepEqual(timeline.filterEvents(archive, {}).map((x) => x.id), ["lived", "died", "bo-born", "bo-wed", "bo-moved"]);
});

test("map: pins sit outside the zoomed group, and a failed read never looks like an empty archive", async () => {
  const env = makeEnv();
  seedTimeline(env.FAMILY_DB);
  const cookie = cookieFrom(await login(env));
  const map = await (await call(env, "/family/map/", { cookie })).text();
  assert.match(map, /<\/g><g id="fam-pins">/);
  const script = /<script>(\(\(\)=>\{[\s\S]*?)<\/script>/.exec(map)[1];
  assert.doesNotThrow(() => new Function(script), "the map script parses");
  const one = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(one, /href="\/family\/timeline\/\?person=ada-example"/);
  assert.match(one, /href="\/family\/map\/\?person=ada-example"/);
  const living = await (await call(env, "/family/p/cy-example", { cookie })).text();
  assert.ok(!/timeline\/\?person=/.test(living), "a living person has no timeline link");
  env.FAMILY_DB.raw.exec("DROP TABLE life_events");
  const broken = await (await call(env, "/family/timeline/", { cookie })).text();
  assert.match(broken, /could not be loaded just now/);
  assert.equal((await call(env, "/family/p/ada-example", { cookie })).status, 200, "profiles still open without the timeline tables");
});

test("person page: documents, then the story, then places with a present-day note, then family and records", async () => {
  const env = makeEnv();
  seedTimeline(env.FAMILY_DB);
  const db = env.FAMILY_DB.raw;
  db.exec("UPDATE persons SET summary = 'Ada ran a made-up bakery.\n\nShe may have moved to <b>Faketown</b>.' WHERE id = 'ada-example'");
  db.exec("INSERT INTO place_notes VALUES ('faketown', 'A made-up town of 12 people.', 'https://example.com/faketown')");
  assert.throws(() => db.exec("INSERT INTO place_notes VALUES ('no-such-place', 'x', 'y')"), /FOREIGN KEY/);
  assert.throws(() => db.exec("INSERT INTO place_notes VALUES ('nd-fake', '', 'y')"), /CHECK/);
  const cookie = cookieFrom(await login(env));
  const html = await (await call(env, "/family/p/ada-example", { cookie })).text();
  const at = (t) => { const i = html.indexOf(t); assert.ok(i > 0, `${t} is on the page`); return i; };
  const order = ['class="facts"', 'id="documents"', 'class="stand"', "Places, then and now", ">Family<", 'id="records"'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "the page reads in this order");
  assert.match(html, /<p class="tell">She may have moved to &lt;b&gt;Faketown&lt;\/b&gt;\.<\/p>/, "each paragraph is escaped text of its own");
  assert.match(html, /<h3>Faketown, Illinois<\/h3><p>Born here: 2 March 1901<\/p><p>Arrived here: 1901<\/p><\/div><p class="now"><b>Today:<\/b> A made-up town of 12 people\.<\/p>/);
  assert.ok(!/Died here/.test(html), "an unconfirmed place of death is not listed");
  assert.match(html, /class="tile lead" href="\/family\/i\/0123456789abcdef"/, "the first document is shown large");
  const living = await (await call(env, "/family/p/cy-example", { cookie })).text();
  assert.ok(!/then and now|class="story"/.test(living), "nothing about places or a life story for the living");
  const barbara = await (await call(env, "/family/p/barbara-gassman", { cookie })).text();
  assert.ok(!/Died here|Buried here/.test(barbara));
  db.exec("DROP TABLE place_notes");
  const without = await call(env, "/family/p/ada-example", { cookie });
  assert.equal(without.status, 200, "the page opens before the notes table exists");
  assert.match(await without.text(), /Born here: 2 March 1901/);
});

test("person page: a long set of documents folds after the first seven, and repeated years join up", async () => {
  const env = makeEnv();
  const db = env.FAMILY_DB.raw;
  for (let i = 0; i < 9; i++) db.exec(`INSERT INTO items (id, type, title, date, caption, mime, r2_original, r2_thumb, status, source, updated_at) VALUES ('000000000000000${i}', 'photo', 'Fake ${i}', NULL, NULL, 'image/jpeg', 'items/000000000000000${i}/original.jpg', 'items/000000000000000${i}/thumb.webp', 'confirmed', 'Made-up test record', 'x'); INSERT INTO item_people VALUES ('000000000000000${i}', 'ada-example')`);
  const cookie = cookieFrom(await login(env));
  const html = await (await call(env, "/family/p/ada-example", { cookie })).text();
  assert.match(html, /<summary>Show 3 more<\/summary>/);
  assert.equal((html.match(/class="tile( lead)?"/g) || []).length, 10, "every document is on the page once");
  // the big one is a confirmed photo of this person alone, and its caption does not stop at an initial
  db.exec("INSERT INTO persons (id, given_name, sex, birth_year, is_living, branch, status, source, updated_at) SELECT 'made-up-kin', 'Fake', sex, birth_year, is_living, branch, status, source, updated_at FROM persons WHERE id = 'ada-example'");
  for (let i = 0; i < 9; i++) if (i !== 5) db.exec(`INSERT INTO item_people VALUES ('000000000000000${i}', 'made-up-kin')`);
  db.exec("UPDATE items SET caption = 'Signed by J. Q. Fake, a made-up clerk. More words.' WHERE id = '0000000000000005'; UPDATE items SET status = 'unconfirmed' WHERE id NOT LIKE '000000000000000%'");
  const lead = /class="tile lead"[\s\S]*?<\/a>/.exec(await (await call(env, "/family/p/ada-example", { cookie })).text())[0];
  assert.match(lead, /\/family\/i\/0000000000000005/);
  assert.match(lead, /Signed by J\. Q\. Fake, a made-up clerk\.</);
  const e = (kind, date_text, year, name, level = "town") => ({ kind, date_text, year, place_id: name, display_name: name, level });
  const out = pages.placesHtml([e("residence", "1950", 1950, "Faketown, Illinois, United States"), e("residence", "1940", 1940, "Faketown, Illinois, United States"),
    e("census", "1940", 1940, "Faketown, Illinois, United States"), e("death", "1960", 1960, "Illinois, United States", "state"), e("origin", "", null, "Ukraine", "country")]);
  assert.match(out, /Lived here: 1940 and 1950/);
  assert.ok(!/Ukraine/.test(out));
  assert.equal(pages.placesHtml([]), "");
});

test("headings drop the researcher's round names, and their process notes fold away", async () => {
  const { plainLabel, splitNotes } = await import("../family-pages.js");
  assert.equal(plainLabel("1900 census (image read, Sprint 3)"), "1900 census (image read)");
  assert.equal(plainLabel("1880 census image read (Sprint 2)"), "1880 census image read");
  assert.equal(plainLabel("Sprint 3 routes (24 December 2026)"), "Research routes (24 December 2026)");
  assert.equal(plainLabel("Second helper review (24 December 2026)"), "Second review (24 December 2026)");
  assert.equal(plainLabel("Marriage"), "Marriage");
  const cut = splitNotes("He was born in Faketown in 1901. Which Ada she is remains Nathan's merge question.");
  assert.equal(cut.main, "He was born in Faketown in 1901.");
  assert.equal(cut.notes.length, 1);
});
