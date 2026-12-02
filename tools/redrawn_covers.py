"""Find each Redrawn puzzle's real cover on Deezer (an approved source) and save the links.

    python3 tools/redrawn_covers.py          # look up only puzzles that have no saved cover yet
    python3 tools/redrawn_covers.py --all    # look them all up again

Writes tools/redrawn_covers.json: {puzzle id: {"cover": image URL, "link": album page, "title": the source's title}}.
Hand-picked covers: add "manual": true to an entry (for an album Deezer lacks, or a better image). This script never
touches manual entries, even with --all. The image's site must be allowed in the CSP img-src in worker/index.js.
redrawn_build.py copies these into puzzles.json; the game shows the real cover only after a game ends.
The image itself is never copied into the repo: the browser loads it from Deezer's image server.
"""
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from redrawn_scenes import PUZZLES  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parent / "redrawn_covers.json"
API = "https://api.deezer.com/search/album"


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s).replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def search(q):
    url = API + "?" + urllib.parse.urlencode({"q": q, "limit": 25})
    req = urllib.request.Request(url, headers={"User-Agent": "redrawn-build/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r).get("data", [])


def pick(hits, album, artist):
    """The best hit: same artist, title matches, and not a live/deluxe/karaoke edition when a plain one exists."""
    a, t = norm(artist), norm(album)
    best, score = None, -1
    for h in hits:
        ha, ht = norm(h.get("artist", {}).get("name", "")), norm(h.get("title", ""))
        if not (a in ha or ha in a):
            continue
        if ht == t:
            s = 100
        elif ht.startswith(t) or t.startswith(ht):
            s = 60
        else:
            continue
        if re.search(r"live|karaoke|tribute|instrumental|demo", ht) and "live" not in t:
            s -= 50
        raw = h.get("title", "").lower()
        if re.search(r"deluxe|anniversary|expanded|edition|remaster|version|mix", raw):
            s -= 10  # re-recordings and reissues sometimes have a different cover
        if raw == album.lower():
            s += 5
        if s > score:
            best, score = h, s
    return best


def main():
    redo = "--all" in sys.argv
    saved = json.loads(OUT.read_text()) if OUT.exists() else {}
    missing = []
    more = json.loads((pathlib.Path(__file__).resolve().parent / "redrawn_more.json").read_text())["albums"]
    for pid, album, artist, *_ in list(PUZZLES) + [(m["id"], m["album"], m["artist"]) for m in more]:
        if pid in saved and (not redo or saved[pid].get("manual")):
            continue
        hit = None
        for q in (f'artist:"{artist}" album:"{album}"', f"{album} {artist}"):
            hit = pick(search(q), album, artist)
            if hit:
                break
            time.sleep(.3)
        if hit and hit.get("cover_xl"):
            saved[pid] = {"cover": hit["cover_xl"].replace("1000x1000", "600x600"), "link": hit["link"], "title": hit["title"]}
            print(f"ok   {pid}: {hit['title']} / {hit['artist']['name']}")
        else:
            missing.append(pid)
            print(f"MISS {pid}")
        time.sleep(.3)
    OUT.write_text(json.dumps(dict(sorted(saved.items())), indent=1, ensure_ascii=False) + "\n")
    print(f"{len(saved)} covers saved, {len(missing)} missing: {', '.join(missing) or 'none'}")


if __name__ == "__main__":
    main()
