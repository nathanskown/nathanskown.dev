"""Add ?v=<content hash> to every local CSS/JS reference in the site's HTML pages.

The WIP games load their own files by relative path, so each gets one hash of its own (see GAMES): every
script and stylesheet in the game carries the same ?v=, and Zombie Tower's ES module imports get it through
an import map written into its page.

Browsers keep a versioned file without asking again (10 minutes for code, a year for game art), so a changed
file must change its URL: run this after any edit under assets/ (python3 tools/build_pages.py does it for you; the stamp-updated
workflow runs it on every push to main as a safety net). Files with no change are left untouched.
"""
import hashlib
import os
import pathlib
import re
import subprocess
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parent.parent
REF = re.compile(r'''(["'(])(/(?:assets|music/assets)/[A-Za-z0-9_./-]+\.(?:css|js))(?:\?v=[0-9a-f]{8})?(?=["')])''')
SKIP = {".git", "node_modules", "data", "worker"}


# Mixed into every hash. Change it to give every file a new address at once (Dec 23, 2026: some browsers had stored
# missing or old files for a year).
SALT = b"2"


def digest(rel):
    p = ROOT / rel.lstrip("/")
    return hashlib.sha256(SALT + p.read_bytes()).hexdigest()[:8] if p.is_file() else None


def stamp_text(text):
    def sub(m):
        h = digest(m.group(2))
        return m.group(0) if h is None else f"{m.group(1)}{m.group(2)}?v={h}"
    return REF.sub(sub, text)


# WIP games: folder -> does it need an import map for ES module imports
GAMES = {"wip/nuke-survival-story": False, "wip/redrawn": False, "wip/dingers": False, "wip/zombie-tower/play": True}
LOCAL = re.compile(r'((?:src|href)=")((?![a-z]+:|/)[A-Za-z0-9_./-]+\.(?:css|js))(?:\?v=[^"]*)?(")')
IMAP = re.compile(r"(<!-- import map:[^\n]*-->\n)(.*?)(\s*<!-- /import map -->)", re.S)


ART = (".png", ".jpg", ".jpeg", ".webp", ".avif", ".mp4")


def stamp_game(folder, with_map):
    """One 8-character hash over every .js/.css file in the game (tests excluded) and its art.

    The games add the same ?v= to their art URLs (Zombie Tower: game/art/assets.js), so the hash covers the art
    too: changing a picture gives every file a new URL, and the Worker can cache versioned art for a year."""
    base = ROOT / folder
    files = sorted(p for p in base.rglob("*")
                   if p.suffix in (".js", ".css") + ART and not {"test", "_source"} & set(p.relative_to(base).parts))
    h = hashlib.sha256()
    for p in files:
        h.update(p.relative_to(base).as_posix().encode())
        h.update(p.read_bytes())
    v = h.hexdigest()[:8]
    changed = 0
    pages = sorted(p for p in base.rglob("*.html") if not {"test", "_source"} & set(p.relative_to(base).parts))
    for page in pages:
        t = page.read_text()
        n = LOCAL.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", t)
        if with_map and page == base / "index.html":
            mods = [p.relative_to(base).as_posix() for p in files if p.suffix == ".js"]
            mods = [m for m in mods if m.startswith("game/")]
            entries = ",\n".join(f'      "./{m}": "./{m}?v={v}"' for m in mods)
            block = f'  <script type="importmap">\n  {{\n    "imports": {{\n{entries}\n    }}\n  }}\n  </script>'
            n = IMAP.sub(lambda m: m.group(1) + block + m.group(3), n)
        if n != t:
            page.write_text(n)
            changed += 1
    return changed


LOC = re.compile(r"<loc>https://nathanskown.dev([^<]*)</loc>\s*<lastmod>[^<]*</lastmod>")


def page_path(loc):
    rel = loc[1:] if loc.startswith("/") else loc
    if rel.endswith("/") or rel == "":
        rel += "index.html"
    return rel


def lastmod(rel):
    """The date of the last commit that changed this page. A dirty file counts as today."""
    p = ROOT / rel
    if not p.is_file():
        return None
    if subprocess.run(["git", "diff", "--quiet", "--", rel], cwd=ROOT).returncode != 0:
        return date.today().isoformat()
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", rel], cwd=ROOT, capture_output=True, text=True)
    return out.stdout.strip() or None


def stamp_sitemap():
    path = ROOT / "sitemap.xml"
    if not path.is_file():
        return 0
    text = path.read_text()

    def sub(m):
        day = lastmod(page_path(m.group(1)))
        if not day:
            return m.group(0)
        return f"<loc>https://nathanskown.dev{m.group(1)}</loc><lastmod>{day}</lastmod>"

    n = LOC.sub(sub, text)
    if n != text:
        path.write_text(n)
        return 1
    return 0


def check_handlers():
    from html.parser import HTMLParser
    class Check(HTMLParser):
        def handle_starttag(self, tag, attrs):
            for attr, _ in attrs:
                if re.fullmatch(r"on[a-z]+", attr):
                    raise ValueError(f"{page}: inline {attr} blocked by CSP")
    for folder in ("career","about","finance","sports","music","status","editions","under-the-hood"):
        for page in (ROOT/folder).rglob("index.html"):
            Check().feed(page.read_text())


def main():
    check_handlers()
    nav = ROOT / "assets/navigation.css"
    font = digest("assets/fonts/nskn-icons.ttf")
    if font:
        css = nav.read_text()
        updated = re.sub(r'nskn-icons\.ttf(?:\?v=[0-9a-f]+)?', 'nskn-icons.ttf?v=' + font, css)
        if css != updated:
            nav.write_text(updated)
    changed = sum(stamp_game(f, m) for f, m in GAMES.items())
    # appearance.js loads search.js itself, so it carries that file's stamp. Done before the pages: it changes its own hash.
    loader = ROOT / "assets/appearance.js"
    t = loader.read_text()
    n = stamp_text(t)
    if n != t and not os.environ.get("GITHUB_ACTIONS"):   # the workflow only commits pages: a changed script would block its push
        loader.write_text(n)
    for p in ROOT.rglob("*.html"):
        if SKIP & set(p.relative_to(ROOT).parts):
            continue
        t = p.read_text()
        section = p.relative_to(ROOT).parts[0]
        group = {"sports":"scores", "finance":"markets", "music":"games", "wip":"games"}.get(section)
        styles = ["interior"]
        if group:
            styles.append("interior-" + group)
        styles.append("interior-layout")
        if section in ("about", "career"):
            styles.append("interior-profile")
        styles.append("interior-responsive")
        links = "\n".join(f'<link rel="stylesheet" href="/assets/{style}.css">' for style in styles)
        updated = re.sub(r'(?:<link rel="stylesheet" href="/assets/interior(?:-[a-z]+)?\.css(?:\?v=[a-f0-9]+)?">\n?)+', links + "\n", t)
        n = stamp_text(updated)
        if n != t:
            p.write_text(n)
            changed += 1
    changed += stamp_sitemap()
    print(f"stamped {changed} pages")


if __name__ == "__main__":
    main()
