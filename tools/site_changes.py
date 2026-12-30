#!/usr/bin/env python3
"""Write data/changes.json: the site's latest changes for "What's new" on Under the Hood, from the commit history.

Runs in .github/workflows/stamp-updated.yml on every site change (needs the history: checkout with fetch-depth).
Data refreshes, automatic stamps and rebuilds, merges, internal-only work and bot commits are left out, the same
filter the page used when it read GitHub's API directly. Nothing is written if the history can't be read.
"""
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "changes.json"
KEEP = 20
SKIP = re.compile(r"^(data[:\s]|refresh |daily challenge|sports data|music: daily|merge |stamp |rebuild generated|lab[:\s-]|test[s:\s]|chore|ci[:\s]|wip[:\s])", re.I)
# private work that never appears in the public "What's new" list (commit subject starts with it, or mentions it)
PRIVATE = re.compile(r"\bfamily\b|\bstudy\b|\bunfinished\b|quest tracker", re.I)
# work on the machinery rather than on something a visitor can see
INTERNAL = re.compile(r"\b(audit|worker|stamps?|workflow|refactor|playtest|review findings|expectations|regression|held|heading levels?|browsers?|page checker|pipeline|lint|deploy|canonical|favicons?|landmarks|semantics|sitemap|www address|named sizes|layout shift|retr(?:y|ies)|page errors)\b|\bround \d+", re.I)
BOT = re.compile(r"\[bot\]|-bot\b|github-actions", re.I)


def main():
    log = subprocess.run(["git", "log", "-n", "400", "--format=%ct%x1f%an%x1f%ae%x1f%s", "HEAD"],
                         cwd=ROOT, capture_output=True, text=True)
    if log.returncode != 0:
        sys.exit("git log failed: " + log.stderr.strip()[:200])
    items = []
    for line in log.stdout.splitlines():
        parts = line.split("\x1f")
        if len(parts) != 4:
            continue
        at, name, email, msg = parts
        msg = msg.strip()
        if not msg or SKIP.search(msg) or PRIVATE.search(msg) or INTERNAL.search(msg) or BOT.search(name + " " + email):
            continue
        msg = re.sub(r"\s*\(#\d+\)$", "", msg)
        # a long subject is cut at a word, with an ellipsis, never mid-word (audit S-M2)
        if len(msg) > 200:
            msg = msg[:200].rsplit(" ", 1)[0].rstrip(",;:·-") + "…"
        items.append({"at": datetime.fromtimestamp(int(at), timezone.utc).isoformat(timespec="seconds"), "msg": msg})
        if len(items) == KEEP:
            break
    if not items:
        sys.exit("no site changes found in the history; data/changes.json left as it was")
    out = {"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "items": items}
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(items)} changes, newest {items[0]['at']}")


if __name__ == "__main__":
    main()
