"""Lock and unlock the Redrawn daily schedule so the answers never sit readable in the public repo.

  python3 tools/redrawn_schedule.py lock     worker/redrawn-schedule.private.json -> worker/redrawn-schedule.lock.json
  python3 tools/redrawn_schedule.py unlock   the reverse (to get the private copy back on a new computer)

The private copy is in .gitignore and never committed. The locked copy is committed and bundled into the Worker, which
unlocks it with the REDRAWN_KEY Worker secret (Cloudflare dashboard > nathanskown-dev > Settings > Variables and
Secrets). The same key, 64 hex characters, is read here from $REDRAWN_KEY or ~/.config/nskn/redrawn.key.
The key also orders the daily shuffle after the hand-made schedule ends, so those days can't be worked out either.

Format: AES-256-CTR, then HMAC-SHA256 over iv + ciphertext (encrypt-then-MAC). Keys are derived from the secret with
HMAC-SHA256(secret, "redrawn-enc" / "redrawn-mac"); worker/redrawn.js does the same with WebCrypto. Uses openssl.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "worker" / "redrawn-schedule.private.json"
LOCKED = ROOT / "worker" / "redrawn-schedule.lock.json"


def secret():
    k = os.environ.get("REDRAWN_KEY") or (Path.home() / ".config" / "nskn" / "redrawn.key").read_text()
    k = k.strip()
    if len(k) != 64:
        sys.exit("REDRAWN_KEY must be 64 hex characters")
    return bytes.fromhex(k)


def sub(k, label):
    return hmac.new(k, label.encode(), hashlib.sha256).digest()


def ctr(key, iv, data):
    r = subprocess.run(["openssl", "enc", "-aes-256-ctr", "-K", key.hex(), "-iv", iv.hex()], input=data, capture_output=True, check=True)
    return r.stdout


def lock():
    k = secret()
    plain = json.dumps(json.loads(PRIVATE.read_text()), separators=(",", ":")).encode()
    iv = secrets.token_bytes(16)
    ct = ctr(sub(k, "redrawn-enc"), iv, plain)
    mac = hmac.new(sub(k, "redrawn-mac"), iv + ct, hashlib.sha256).digest()
    b64 = lambda b: base64.b64encode(b).decode()
    LOCKED.write_text(json.dumps({"v": 1, "iv": b64(iv), "data": b64(ct), "mac": b64(mac)}) + "\n")
    assert json.loads(unlocked()) == json.loads(plain)
    print("locked", LOCKED.relative_to(ROOT))


def unlocked():
    k = secret()
    d = json.loads(LOCKED.read_text())
    iv, ct, mac = (base64.b64decode(d[x]) for x in ("iv", "data", "mac"))
    if not hmac.compare_digest(mac, hmac.new(sub(k, "redrawn-mac"), iv + ct, hashlib.sha256).digest()):
        sys.exit("wrong key, or the locked file was changed")
    return ctr(sub(k, "redrawn-enc"), iv, ct).decode()


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "lock":
        lock()
    elif cmd == "unlock":
        PRIVATE.write_text(json.dumps(json.loads(unlocked()), indent=1) + "\n")
        print("wrote", PRIVATE.relative_to(ROOT))
    else:
        sys.exit(__doc__)
