"""Build Redrawn's art and data files.

    python3 tools/redrawn_build.py

Writes wip/redrawn/img/puzzles/<id>/0N-<style>.svg (six per puzzle; skipped where finished 0N-<style>.webp art is already in the folder) and wip/redrawn/data/{puzzles,catalog}.json and worker/redrawn-schedule.private.json (never committed; lock it with tools/redrawn_schedule.py lock so the answers stay private;
note that file has hand-added themes and cycleFrom since this last wrote it)
from tools/redrawn_scenes.py (what each cover shows) and tools/redrawn_art.py (how each style draws it).
Each image link carries a ?v= content hash, so a redrawn image shows up for returning players the same day.
Albums that only have finished artwork (no scene) are listed in tools/redrawn_more.json.
Real-cover links come from tools/redrawn_covers.json (run tools/redrawn_covers.py after adding a puzzle).
Every picture is an original drawing of a cover's big shapes; nothing is traced from the official sleeve.
"""
import hashlib
import json
import pathlib
import random
import sys
from datetime import date, timedelta

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from redrawn_scenes import scenes, PUZZLES, EXTRAS, ORDER, START  # noqa: E402
from redrawn_art import svg  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = ROOT / "wip" / "redrawn"

STYLES = {  # id -> (label, tier). Tier 1 is furthest from the real cover, tier 3 the closest.
    "cave": ("Cave painting", 1), "ikea": ("IKEA-style instructions", 1), "blueprint": ("Blueprint", 1),
    "schematic": ("Science-textbook diagram", 1), "embroidery": ("Embroidery sampler", 1), "charcoal": ("Atelier charcoal study", 1),
    "crayon": ("Kid's crayon drawing", 2), "ukiyo-e": ("Japanese woodblock", 2), "mosaic": ("Mosaic", 2), "pixel": ("16-bit game box", 2),
    "lego": ("Brick-built diorama", 2), "stained-glass": ("Stained glass", 2), "illuminated": ("Illuminated manuscript", 2),
    "oil": ("Renaissance oil painting", 3), "clay": ("Claymation still", 3), "papercraft": ("Cut-paper collage", 3),
    "comics": ("Sunday newspaper comic", 3), "poster": ("Mid-century poster", 3),
}
LOOKS = {  # what each style looks like, for screen readers (never names the album)
    "cave": "Rough ochre and charcoal marks on a cracked rock wall.", "ikea": "Flat line-art assembly diagram with numbered parts.",
    "blueprint": "White technical lines on blueprint blue.", "schematic": "Labeled gray textbook figure with pointer lines.",
    "embroidery": "Cross-stitch on cloth in an embroidery hoop.", "charcoal": "Smudged black-and-white charcoal sketch with hatching.",
    "crayon": "Waxy, scribbly crayon colors on paper.", "ukiyo-e": "Flat woodblock-print colors with dark outlines.",
    "mosaic": "Small stone tiles set in grout.", "pixel": "Chunky 16-bit pixels inside a game-box frame.",
    "lego": "Built from plastic toy bricks.", "stained-glass": "Colored glass pieces in black lead, in an arched window.",
    "illuminated": "A gilded, decorated manuscript page.", "oil": "Thick, textured oil-paint brushstrokes.",
    "clay": "Soft, rounded modeling-clay shapes.", "papercraft": "Layered cut-paper shapes with soft shadows.",
    "comics": "Bold ink outlines and halftone dots, like a newspaper comic.", "poster": "Clean flat shapes in true colors, like a print poster.",
}
EXTRA_ALIASES = {  # nicknames and common misspellings people actually type (the matcher already ignores case and punctuation)
    "abbey-road": ["abbey rd"], "aladdin-sane": ["aladdinsane"], "goodbye-yellow-brick-road": ["yellow brick road"],
    "breakfast-in-america": ["breakfast"], "master-of-puppets": ["puppets"], "back-to-black": ["back 2 black"],
    "after-hours": ["afterhours"], "physical-graffiti": ["physical graffitti", "physical grafitti"], "kid-a": ["kida"],
    "hotel-california": ["hotel cali"], "appetite-for-destruction": ["afd"], "american-idiot": ["idiot"],
    "london-calling": ["london callin"], "bat-out-of-hell": ["bat outta hell"],
    "parallel-lines": ["paralel lines"], "random-access-memories": ["random access memory"], "pet-sounds": ["petsounds"],
}
EXTRA_ARTIST_ALIASES = {
    "kid-a": ["radiohead"], "sos": ["sza"], "back-to-black": ["amy", "winehouse"], "hotel-california": ["eagles"],
    "aladdin-sane": ["david bowie"], "1989": ["taylor swift", "tswift"], "random-access-memories": ["daft punk"],
    "thriller": ["michael jackson", "mj"], "lemonade": ["beyonce", "bey"], "after-hours": ["the weeknd", "weeknd"],
}
FINAL = ["poster", "comics", "papercraft"]  # true colors and clean shapes: fair as the last, most faithful rung

# Difficulty: covers whose shape alone gives them away open on the cave painting (it smudges everything),
# then a plain line drawing. Covers whose main clue is color get embroidery (the one far-off style that keeps
# the real colors) as look 2, so they aren't black-and-white for the first two looks.
GIVEAWAY = {"abbey-road", "dark-side-of-the-moon", "unknown-pleasures", "velvet-underground-nico", "weezer-blue",
            "american-idiot", "igor", "sos"}
COLOR_LED = {"wish-you-were-here", "purple-rain", "kind-of-blue", "blue-joni", "born-in-the-usa", "london-calling", "graduation",
             "after-hours", "master-of-puppets", "breakfast-in-america", "goodbye-yellow-brick-road", "hotel-california", "kid-a",
             "sgt-pepper", "1989", "bat-out-of-hell", "ziggy-stardust"}
MONO = ["ikea", "blueprint", "schematic", "charcoal"]  # tier-1 styles that drop color


def ladder(pid):
    """Six styles for one puzzle: two far, two middle, two close; the last always true-color and clean."""
    rnd = random.Random(int(hashlib.sha256(pid.encode()).hexdigest()[:8], 16))
    t1 = [s for s, (_, t) in STYLES.items() if t == 1]
    t2 = [s for s, (_, t) in STYLES.items() if t == 2]
    t3 = [s for s, (_, t) in STYLES.items() if t == 3 and s not in FINAL]
    final = rnd.choice(FINAL)
    if pid in GIVEAWAY:
        first = ["cave", rnd.choice(["ikea", "schematic", "blueprint"])]
    elif pid in COLOR_LED:
        first = [rnd.choice(MONO), "embroidery"]
    else:
        first = rnd.sample(t1, 2)
    return first + rnd.sample(t2, 2) + [rnd.choice(t3 + [f for f in FINAL if f != final])] + [final]


def main():
    S = scenes()
    covers_file = pathlib.Path(__file__).resolve().parent / "redrawn_covers.json"
    covers = json.loads(covers_file.read_text()) if covers_file.exists() else {}
    art_alt = json.loads((pathlib.Path(__file__).resolve().parent / "redrawn_art_alt.json").read_text())
    more = json.loads((pathlib.Path(__file__).resolve().parent / "redrawn_more.json").read_text())
    rows = list(PUZZLES) + [(m["id"], m["album"], m["artist"], m["year"], m["genre"], m["creditUrl"].rsplit("/wiki/", 1)[1],
                             m["composition"], m["aliases"], m["artistAliases"]) for m in more["albums"]]
    puzzles = []
    for pid, album, artist, year, genre, wiki, comp, aliases, artist_aliases in rows:
        scene = S.get(pid)  # None for albums that only have finished artwork
        folder = GAME / "img" / "puzzles" / pid
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.svg"):
            old.unlink()
        styles = []
        painted = sorted(p for p in folder.glob("*.webp") if " " not in p.name)
        if painted:  # finished artwork (NN-style.webp, alt text in redrawn_art_alt.json) replaces the generated drawings
            assert len(painted) == 6, pid
            for p in painted:
                st = p.stem.split("-", 1)[1]
                label = STYLES[st][0]
                ver = hashlib.sha256(p.read_bytes()).hexdigest()[:8]
                styles.append({"id": st, "label": label, "src": f"img/puzzles/{pid}/{p.name}?v={ver}",
                               "alt": f"{label}: {art_alt[pid][p.stem]}"})
        assert painted or scene, f"{pid} has neither finished art nor a scene"
        for i, st in enumerate([] if painted else ladder(pid)):
            name = f"0{i + 1}-{st}.svg"
            art = svg(st, scene, f"{pid}:{st}")
            (folder / name).write_text(art)
            label = STYLES[st][0]
            ver = hashlib.sha256(art.encode()).hexdigest()[:8]  # changes whenever the drawing does, so browsers never show an old copy
            styles.append({"id": st, "label": label, "src": f"img/puzzles/{pid}/{name}?v={ver}",
                           "alt": f"{label}: {LOOKS[st]} {scene['scene']}"})
        more_al, more_art = more["aliases"].get(pid, [[], []])
        aliases = aliases + [a for a in EXTRA_ALIASES.get(pid, []) + more_al if a not in aliases]
        artist_aliases = artist_aliases + [a for a in EXTRA_ARTIST_ALIASES.get(pid, []) + more_art if a not in artist_aliases]
        aliases = list(dict.fromkeys(aliases))
        artist_aliases = list(dict.fromkeys(artist_aliases))
        puzzles.append({"id": pid, "album": album, "artist": artist, "year": year, "aliases": aliases,
                        "artistAliases": artist_aliases, "decade": year // 10 * 10, "genre": genre,
                        "creditUrl": f"https://en.wikipedia.org/wiki/{wiki}", "creditLabel": "Wikipedia",
                        "composition": comp, "styles": styles})
        real = covers.get(pid)
        if real:  # the official cover, shown only once a game is over (loaded from Deezer, never stored here)
            puzzles[-1].update(cover=real["cover"], coverLink=real["link"])
    ids = {p["id"] for p in puzzles}
    order = ORDER + [m["id"] for m in more["albums"]]  # the painted-only albums run after the original 50 days
    assert set(order) == ids and len(order) == len(ids), "every puzzle must be scheduled exactly once"
    assert "houses-of-the-holy" not in ids, "held back: needs the owner's OK"
    catalog = [{"id": p["id"], "album": p["album"], "artist": p["artist"], "year": p["year"], "aliases": p["aliases"],
                "artistAliases": p["artistAliases"]} for p in puzzles]
    def key(t):
        return "".join(ch for ch in t.lower() if ch.isalnum())
    seen = {key(c["album"]) for c in catalog}
    for album, artist, year in EXTRAS:
        if key(album) in seen:  # already a puzzle (artist spellings can differ, e.g. "Snoop Dogg")
            continue
        seen.add(key(album))
        slug = "".join(ch if ch.isalnum() else "-" for ch in f"{album}-{artist}".lower()).strip("-")
        while "--" in slug:
            slug = slug.replace("--", "-")
        catalog.append({"id": slug, "album": album, "artist": artist, "year": year, "aliases": [], "artistAliases": []})
    start = date.fromisoformat(START)
    schedule = {(start + timedelta(days=i)).isoformat(): pid for i, pid in enumerate(order)}
    data = GAME / "data"
    data.mkdir(parents=True, exist_ok=True)
    (data / "puzzles.json").write_text(json.dumps({"puzzles": puzzles}, ensure_ascii=False, indent=1) + "\n")
    (data / "catalog.json").write_text(json.dumps({"albums": catalog}, ensure_ascii=False, indent=1) + "\n")
    # Never write the readable schedule anywhere git tracks: only the locked copy is committed.
    (ROOT / "worker" / "redrawn-schedule.private.json").write_text(json.dumps({"start": START, "days": schedule}, indent=1) + "\n")
    print("now run: python3 tools/redrawn_schedule.py lock")
    print(f"{len(puzzles)} puzzles, {len(catalog)} catalog albums, schedule {START} to {max(schedule)}")


if __name__ == "__main__":
    main()
