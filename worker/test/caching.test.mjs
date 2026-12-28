// A file rule in _headers also covers "not found" and half-finished updates, so nothing there may be locked in for long.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const text = await readFile(new URL("../../_headers", import.meta.url), "utf8");
const rules = [...text.matchAll(/^(\/\S+)\n\s+Cache-Control:\s*(.+)$/gm)].map((m) => [m[1], m[2]]);

test("scripts and styles are re-checked within 10 minutes, and data requires validation", () => {
  const code = rules.filter(([p]) => /\.(?:js|css)$/.test(p));
  assert.equal(code.length, 4);
  for (const [p, v] of code) assert.equal(v, "public, max-age=600", p);
  for (const [p, v] of rules) {
    assert.doesNotMatch(v, /immutable/, p);
    if (p === "/data/*") { assert.equal(v, "public, no-cache"); continue; }
    if (p === "/assets/fonts/*.woff2" || p === "/assets/fonts/*.ttf") { assert.equal(v, "public, max-age=31536000"); continue; }
    assert.ok(Number(/max-age=(\d+)/.exec(v)[1]) <= 604800, p);
  }
});
