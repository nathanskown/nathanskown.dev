// Quest tracker: /zombies/*. Open to anyone with the link, no password (owner's choice, Dec 30, 2026), but unlisted: the
// answers say noindex and no public page links to it.
//
// Progress is saved in the visitor's own browser. Safari may delete what a page saves after 7 days without a visit, so
// /zombies/copy also hands the same progress back as a cookie, which Safari keeps. Nothing is stored on the server.

import { readCookie, sameOrigin } from "./family.js";
import { renderTracker } from "./zombies-page.js";
import quests from "./zombies-quests.json";

export const COPY = ["nskn_quests_a", "nskn_quests_b"];
const COPY_DAYS = 400; // the longest browsers allow
const CHUNK = 3500; // a browser keeps about 4,096 bytes per cookie
const COPY_VALUE = /^[01]\.[A-Za-z0-9_-]{1,6900}$/;

export function isZombiesPath(pathname) {
  return pathname === "/zombies" || pathname.startsWith("/zombies/");
}

const text = (body, status, extra = {}) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", ...extra } });

// The visitor's own progress, packed by the page: POST turns it into cookies, GET reads those cookies back.
async function handleCopy(request, url) {
  if (request.method === "GET") {
    const v = COPY.map((n) => readCookie(request, n) || "").join("");
    return COPY_VALUE.test(v) ? text(v, 200) : new Response(null, { status: 204 });
  }
  if (request.method !== "POST") return text("Not allowed.\n", 405, { allow: "GET, POST" });
  if (!sameOrigin(request, url)) return text("Not allowed.\n", 403);
  const v = Number(request.headers.get("content-length") || 0) > 2 * CHUNK ? "" : await request.text();
  if (!COPY_VALUE.test(v)) return text("Bad copy.\n", 400);
  const h = new Headers();
  COPY.forEach((n, i) => {
    const part = v.slice(i * CHUNK, (i + 1) * CHUNK);
    h.append("set-cookie", `${n}=${part}; Path=/zombies; HttpOnly; Secure; SameSite=Lax; Max-Age=${part ? COPY_DAYS * 86400 : 0}`);
  });
  return new Response(null, { status: 204, headers: h });
}

// Answers every /zombies request. The caller adds the site's security headers and familyHeaders() (no index, no store).
export async function handleZombies(request, env, url) {
  const p = url.pathname;
  if (p === "/zombies/copy") return handleCopy(request, url);
  if (request.method !== "GET" && request.method !== "HEAD") return text("Not allowed.\n", 405, { allow: "GET" });
  if (p === "/zombies/") return new Response(renderTracker(), { headers: { "content-type": "text/html; charset=utf-8" } });
  if (p === "/zombies/quests.json") return Response.json(quests);
  return new Response(null, { status: 303, headers: { location: "/zombies/" } });
}
