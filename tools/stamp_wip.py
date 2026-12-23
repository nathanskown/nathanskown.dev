#!/usr/bin/env python3
"""Writes the "Last changed" date on each card of /wip/, from the project's own history in git.

    python3 tools/stamp_wip.py          # update wip/index.html
    python3 tools/stamp_wip.py --check  # say what would change, change nothing

Site-wide edits (more than ten files outside the project) and changes that only update the ?v= version stamps don't
count: they aren't work on the project.
Run it when a project under wip/ changes, after committing that change."""
import re, subprocess, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "wip/index.html"
git = lambda *a: subprocess.run(["git", "-C", str(ROOT), *a], capture_output=True, text=True, errors="replace", check=True).stdout
plain = lambda s: re.sub(r"\?v=[0-9a-f]+", "", s)


def last_change(folder):
    for line in git("log", "--no-merges", "--format=%H %cs", "--", folder).splitlines():
        commit, day = line.split()
        elsewhere = [f for f in git("show", "--format=", "--name-only", commit).splitlines() if f and not f.startswith(folder)]
        if len(elsewhere) > 10:
            continue
        out = git("show", "--format=", "--unified=0", commit, "--", folder)
        if "Binary files" in out:
            return day
        old = sorted(plain(x[1:]) for x in out.splitlines() if x.startswith("-") and not x.startswith("---"))
        new = sorted(plain(x[1:]) for x in out.splitlines() if x.startswith("+") and not x.startswith("+++"))
        if old != new:
            return day
    return None


def main():
    text = PAGE.read_text()

    def card(m):
        day = last_change(m.group(1).strip("/"))
        if not day:
            return m.group(0)
        d = date.fromisoformat(day)
        stamp = f'<span class="nk-wip-when">Last changed <time datetime="{day}">{d:%b} {d.day}, {d.year}</time></span>'
        body = re.sub(r'\s*(?:· )?<span class="nk-wip-when">.*?</span>', "", m.group(0), count=1)
        return re.sub(r'(<p class="nk-wip-status">[^<]*?)\s*</p>', lambda s: f"{s.group(1)} · {stamp}</p>", body, count=1)

    new = re.sub(r'<a class="nk-wip-card" href="(/wip/[^"]+/)">.*?</a>', card, text, flags=re.S)
    if new != text and "--check" not in sys.argv:
        PAGE.write_text(new)
    print("wip dates:", ", ".join(re.findall(r'<time datetime="([^"]+)"', new)), "(changed)" if new != text else "(already current)")


if __name__ == "__main__":
    main()
