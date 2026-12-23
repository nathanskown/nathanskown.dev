// The "Get in touch" form on /career/.
//   GET  /api/contact  -> { open: true|false }  the page shows the form only when this says it can deliver
//   POST /api/contact  { name, email, message, site, ms } -> { ok: true } once Cloudflare has accepted the email
//
// Nothing is stored and nothing about a message is logged: it goes out as one email or the visitor is told it did not.
//
// SETUP (owner, once, in the Cloudflare dashboard):
//   1. nathanskown.dev > Email > Email Routing: turn it on, add your inbox under Destination addresses, and click the
//      link in the email Cloudflare sends there. Sending to a verified address is free on every plan.
//   2. Workers & Pages > nathanskown-dev > Settings > Variables and Secrets: add a Secret named CONTACT_TO holding that
//      same address. Never write the address in this repo: the repo is public.
import { readJson } from "./music.js";
import { allowLocal, rateKey, tooMany } from "./guard.js";

const FROM = { email: "contact@nathanskown.dev", name: "nathanskown.dev contact form" };
const MAX_BODY = 20000;
const PER_MINUTE = 3;
const MIN_MS = 3000; // a person needs longer than this to fill in three fields

const json = (body, status = 200) => new Response(JSON.stringify(body), { status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const oneLine = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, max);

// -> { name, email, message } or { error: "name" | "email" | "message" }
export function cleanMessage(b) {
  if (!b || typeof b !== "object") return { error: "message" };
  const name = oneLine(b.name, 100), email = oneLine(b.email, 200);
  const message = String(b.message == null ? "" : b.message).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (!name) return { error: "name" };
  if (!/^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\.]{2,}$/.test(email)) return { error: "email" };
  if (message.length < 10 || message.length > 5000) return { error: "message" };
  return { name, email, message };
}

export async function handleContact(request, env, url) {
  const open = !!(env.EMAIL && typeof env.EMAIL.send === "function" && env.CONTACT_TO);
  if (request.method === "GET") return json({ open });
  if (request.method !== "POST") return json({ error: "method" }, 405);
  // only this site's own page may post here
  if (request.headers.get("origin") !== url.origin) return json({ error: "origin" }, 403);
  if (!open) return json({ error: "closed" }, 503);
  if (!allowLocal(rateKey(request.headers.get("CF-Connecting-IP"), "contact"), PER_MINUTE)) return tooMany();
  let b;
  try { b = await readJson(request, MAX_BODY); } catch (e) { return json({ error: e && e.tooBig ? "message" : "bad_json" }, 400); }
  // "site" is a field people never see; scripts fill in everything. Say plainly that it was
  // not sent: a real person whose browser filled that field in must never be told their message arrived.
  if (b && (b.site || !(Number(b.ms) >= MIN_MS))) return json({ error: "not_sent" }, 400);
  const m = cleanMessage(b);
  if (m.error) return json({ error: m.error }, 400);
  try {
    await env.EMAIL.send({
      to: env.CONTACT_TO, from: FROM, replyTo: { email: m.email, name: m.name },
      subject: "Website message from " + m.name,
      text: m.message + "\n\n--\n" + m.name + " <" + m.email + ">\nSent from the form at nathanskown.dev/career/. Reply to this email to answer.",
    });
  } catch (e) {
    console.error("contact form: email not accepted", String((e && e.code) || "error"));
    return json({ error: "not_sent" }, 502);
  }
  return json({ ok: true });
}
