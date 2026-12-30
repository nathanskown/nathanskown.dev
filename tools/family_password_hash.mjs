#!/usr/bin/env node
// Turns the family password into the hash string the Worker checks (secret FAMILY_PASSWORD_HASH).
// The password is typed in hidden and never saved anywhere; only the hash is printed.
//
//   node tools/family_password_hash.mjs
//   npx wrangler secret put FAMILY_PASSWORD_HASH      (paste the printed line)
//
// The quest tracker (worker/zombies.js) uses the same format, sent straight to Cloudflare:
//   node tools/family_password_hash.mjs "Quest tracker" | npx wrangler secret put ZOMBIES_PASSWORD_HASH
//
// Format: pbkdf2_sha256$<rounds>$<salt>$<hash> (PBKDF2-SHA256, 16-byte random salt, 100,000 rounds: the most the
// Workers runtime allows). Same code as hashPassword() in worker/family.js.
import { webcrypto as crypto } from "node:crypto";
import { pathToFileURL } from "node:url";

const b64url = (bytes) => Buffer.from(bytes).toString("base64url");

export async function makeHash(password, iterations = 100000) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const hash = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
  return `pbkdf2_sha256$${iterations}$${b64url(salt)}$${b64url(hash)}`;
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    process.stderr.write(question);
    if (!input.isTTY) { // piped in: read one line
      let data = "";
      input.setEncoding("utf8");
      input.on("data", (c) => { data += c; });
      input.on("end", () => resolve(data.split(/\r?\n/)[0]));
      return;
    }
    let value = "";
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          input.setRawMode(false); input.pause(); input.off("data", onData);
          process.stderr.write("\n");
          return resolve(value);
        }
        if (ch === "\u0003") { input.setRawMode(false); process.stderr.write("\n"); return reject(new Error("cancelled")); }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    input.on("data", onData);
  });
}

async function main() {
  const pw = await askHidden(`${process.argv[2] || "Family"} password (hidden): `);
  if (process.stdin.isTTY) {
    const again = await askHidden("Type it again: ");
    if (again !== pw) { console.error("The two did not match. Nothing was made."); process.exit(1); }
  }
  if (pw.length < 12) { console.error("Use at least 12 characters (a few random words works well). Nothing was made."); process.exit(1); }
  console.log(await makeHash(pw));
  if (!process.argv[2]) console.error("\nNext: npx wrangler secret put FAMILY_PASSWORD_HASH   and paste the line above. Don't save it in the repo.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
