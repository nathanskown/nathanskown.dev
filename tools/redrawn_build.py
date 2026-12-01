"""Build Redrawn's placeholder art and data files.

    python3 tools/redrawn_build.py

Writes wip/redrawn/img/puzzles/<id>/0N-<style>.svg (six per puzzle) and wip/redrawn/data/{puzzles,catalog,schedule}.json
from tools/redrawn_scenes.py. Every picture is an original diagram of a cover's big shapes, re-rendered in a style.
They are labeled PLACEHOLDER for testers; real drawings replace them later under the same file names.
"""
import colorsys
import hashlib
import json
import math
import pathlib
import random
import sys
from datetime import date, timedelta

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from redrawn_scenes import scenes, PUZZLES, EXTRAS, ORDER, START  # noqa: E402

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
FINAL = ["poster", "comics", "papercraft"]  # true colors and clean shapes: fair as the last, most faithful rung


# ---------------------------------------------------------------- colors
def hex2rgb(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def rgb2hex(r, g, b):
    return "#%02x%02x%02x" % tuple(max(0, min(255, round(v * 255))) for v in (r, g, b))


def lum(h):
    r, g, b = hex2rgb(h)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def adjust(h, s_mul=1.0, l_add=0.0, hue_add=0.0):
    r, g, b = hex2rgb(h)
    hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
    return rgb2hex(*colorsys.hls_to_rgb((hh + hue_add) % 1, max(0, min(1, ll + l_add)), max(0, min(1, ss * s_mul))))


def by_lum(h, ramp):
    """Map a color to a ramp (dark -> light) by its brightness."""
    return ramp[min(len(ramp) - 1, int(lum(h) * len(ramp)))]


def nearest(h, palette):
    r, g, b = hex2rgb(h)
    return min(palette, key=lambda p: sum((a - c) ** 2 for a, c in zip((r, g, b), hex2rgb(p))))


# ---------------------------------------------------------------- shapes -> svg / raster
def pts(p):
    return " ".join(f"{x:.2f},{y:.2f}" for x, y in p)


def shape_svg(s, fill=None, stroke=None, sw=0.0, extra=""):
    kind = s[0]
    col = s[-1]
    f = fill(col) if callable(fill) else (col if fill is None else fill)
    st = stroke(col) if callable(stroke) else stroke
    if kind == "L":
        w = s[2]
        c = st if st and fill == "none" else f
        if fill == "none" and not st:
            return ""
        return f'<polyline points="{pts(s[1])}" fill="none" stroke="{c}" stroke-width="{max(w, sw) if fill == "none" else w:.2f}" stroke-linecap="round" stroke-linejoin="round"{extra}/>'
    paint = f'fill="{f}"' + (f' stroke="{st}" stroke-width="{sw:.2f}" stroke-linejoin="round"' if st else "")
    if kind == "R":
        _, x, y, w, h, _ = s
        return f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" {paint}{extra}/>'
    if kind == "C":
        _, x, y, r, _ = s
        return f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r:.2f}" {paint}{extra}/>'
    if kind == "E":
        _, x, y, rx, ry, _ = s
        return f'<ellipse cx="{x:.2f}" cy="{y:.2f}" rx="{rx:.2f}" ry="{ry:.2f}" {paint}{extra}/>'
    if kind == "P":
        return f'<polygon points="{pts(s[1])}" {paint}{extra}/>'
    return ""


def seg_dist(px, py, a, b):
    (x1, y1), (x2, y2) = a, b
    dx, dy = x2 - x1, y2 - y1
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - x1 - t * dx, py - y1 - t * dy)


def inside(s, x, y):
    k = s[0]
    if k == "R":
        return s[1] <= x <= s[1] + s[3] and s[2] <= y <= s[2] + s[4]
    if k == "C":
        return (x - s[1]) ** 2 + (y - s[2]) ** 2 <= s[3] ** 2
    if k == "E":
        return ((x - s[1]) / s[3]) ** 2 + ((y - s[2]) / s[4]) ** 2 <= 1
    if k == "P":
        p, n, c = s[1], len(s[1]), False
        for i in range(n):
            (x1, y1), (x2, y2) = p[i], p[i - 1]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                c = not c
        return c
    if k == "L":
        return any(seg_dist(x, y, s[1][i], s[1][i + 1]) <= max(s[2], 1.2) / 2 for i in range(len(s[1]) - 1))
    return False


def sample(scene, x, y):
    col = scene["bg"]
    for s in scene["shapes"]:
        if inside(s, x, y):
            col = s[-1]
    return col


def grid(scene, n):
    step = 100 / n
    return [[sample(scene, (i + .5) * step, (j + .5) * step) for i in range(n)] for j in range(n)], step


# ---------------------------------------------------------------- styles
def label_band(text):
    return (f'<rect x="0" y="91" width="100" height="9" fill="#000" fill-opacity=".72"/>'
            f'<text x="50" y="97.2" font-family="IBM Plex Mono,ui-monospace,monospace" font-size="3.6" fill="#fff" '
            f'text-anchor="middle">PLACEHOLDER · {text}</text>')


def rough(fid, scale, freq=0.04, octaves=2, seed=3):
    return (f'<filter id="{fid}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="{freq}" '
            f'numOctaves="{octaves}" seed="{seed}"/><feDisplacementMap in="SourceGraphic" scale="{scale}"/></filter>')


def body(scene, **kw):
    return "".join(shape_svg(s, **kw) for s in scene["shapes"])


def render(style, scene, rnd):
    defs, out = [], []
    bg = scene["bg"]
    S = scene["shapes"]
    if style == "poster":
        pal = sorted({s[-1] for s in S} | {bg}, key=lum)
        out += [f'<rect width="100" height="100" fill="{bg}"/>', body(scene)]
    elif style == "comics":
        defs.append('<pattern id="dots" width="2.2" height="2.2" patternUnits="userSpaceOnUse"><circle cx="1.1" cy="1.1" r=".45" fill="#000" fill-opacity=".28"/></pattern>')
        out += [f'<rect width="100" height="100" fill="#f4efe2"/>', f'<g transform="translate(4 4) scale(.92)"><rect width="100" height="100" fill="{adjust(bg, 1.2)}"/>',
                body(scene, fill=lambda c: adjust(c, 1.25), stroke="#111", sw=0.9),
                '<rect width="100" height="100" fill="url(#dots)"/><rect width="100" height="100" fill="none" stroke="#111" stroke-width="1.6"/></g>']
    elif style == "papercraft":
        defs.append('<filter id="sh"><feDropShadow dx=".8" dy="1" stdDeviation=".5" flood-opacity=".55"/></filter>')
        g = "".join(f'<g transform="rotate({rnd.uniform(-2, 2):.1f} {50} {50})" filter="url(#sh)">{shape_svg(s, fill=lambda c: adjust(c, .85, .03))}</g>' for s in S[1:])
        out += [f'<rect width="100" height="100" fill="{adjust(bg, .85, .03)}"/>', g]
    elif style == "oil":
        defs += [rough("oil", 1.6, .09, 3), '<radialGradient id="vg" cx="50%" cy="45%" r="70%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#1a0d00" stop-opacity=".75"/></radialGradient>']
        out += [f'<g filter="url(#oil)"><rect width="100" height="100" fill="{adjust(bg, .8, -.06, .02)}"/>', body(scene, fill=lambda c: adjust(c, .8, -.06, .02)), "</g>",
                '<rect width="100" height="100" fill="#a8641c" fill-opacity=".16"/><rect width="100" height="100" fill="url(#vg)"/>']
    elif style == "clay":
        defs.append('<filter id="clay"><feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/><feSpecularLighting in="b" surfaceScale="3" specularConstant=".7" specularExponent="16" result="s"><fePointLight x="-40" y="-60" z="120"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k2="1" k3=".55"/></filter>')
        out += [f'<rect width="100" height="100" fill="{adjust(bg, .7, .04)}"/>',
                "".join(f'<g filter="url(#clay)">{shape_svg(s, fill=lambda c: adjust(c, .75, .04))}</g>' for s in S[1:])]
    elif style == "crayon":
        defs += [rough("cr", 2.4, .06, 2, rnd.randint(1, 50)),
                 '<pattern id="hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="2" height="2" fill="#fff" fill-opacity=".0"/><line x1="0" y1="0" x2="0" y2="2" stroke="#f3ead2" stroke-width=".7"/></pattern>']
        kid = lambda c: adjust(c, 1.4, .05, rnd.choice([0, 0, .08, -.08]))
        out += ['<rect width="100" height="100" fill="#f3ead2"/>', '<g filter="url(#cr)">',
                body(scene, fill=kid, stroke=lambda c: adjust(c, 1.2, -.12), sw=1.1),
                "".join(shape_svg(s, fill="url(#hatch)") for s in S if s[0] != "L"), "</g>"]
    elif style == "cave":
        defs += [rough("cv", 3, .05, 2, 7), '<filter id="rock"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="3" seed="2"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .38  0 0 0 0 .22  0 0 0 .55 0"/></filter>']
        ramp = ["#2a1a10", "#5a2e1a", "#8e3b1f", "#b8692f", "#d9a96a"]
        out += ['<rect width="100" height="100" fill="#c49a6a"/><rect width="100" height="100" filter="url(#rock)"/>',
                f'<g filter="url(#cv)" opacity=".92">{body(scene, fill=lambda c: by_lum(c, ramp))}</g>']
        out[-1] = out[-1].replace(shape_svg(S[0], fill=lambda c: by_lum(c, ramp)), "", 1)
    elif style == "ikea":
        nums = "".join(f'<circle cx="{8 + i * 10}" cy="8" r="3.6" fill="#fff" stroke="#111" stroke-width=".5"/><text x="{8 + i * 10}" y="9.4" font-family="Arial,sans-serif" font-size="4" text-anchor="middle" fill="#111">{i + 1}</text>' for i in range(3))
        out += ['<rect width="100" height="100" fill="#fbfbf9"/>', body(scene, fill="none", stroke="#111", sw=.6).replace(shape_svg(S[0], fill="none", stroke="#111", sw=.6), "", 1), nums]
        for i, s in enumerate(S[1:4]):
            cx, cy = center(s)
            out.append(f'<line x1="{8 + i * 10}" y1="11.6" x2="{cx:.1f}" y2="{cy:.1f}" stroke="#111" stroke-width=".3" stroke-dasharray="1 .8"/>')
    elif style == "blueprint":
        defs.append('<pattern id="bp" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="#7fb0e8" stroke-width=".2" stroke-opacity=".6"/></pattern>')
        out += ['<rect width="100" height="100" fill="#1c4f8f"/><rect width="100" height="100" fill="url(#bp)"/>',
                body(scene, fill="none", stroke="#eaf3ff", sw=.5).replace(shape_svg(S[0], fill="none", stroke="#eaf3ff", sw=.5), "", 1),
                '<path d="M6 88H94M6 86V90M94 86V90" stroke="#eaf3ff" stroke-width=".4" fill="none"/>']
    elif style == "schematic":
        out += ['<rect width="100" height="100" fill="#fdfdfb"/>',
                body(scene, fill=lambda c: by_lum(c, ["#9aa4ad", "#c3cad0", "#e2e6e9", "#f4f6f7"]), stroke="#3a4650", sw=.45).replace(
                    shape_svg(S[0], fill=lambda c: by_lum(c, ["#9aa4ad", "#c3cad0", "#e2e6e9", "#f4f6f7"]), stroke="#3a4650", sw=.45), "", 1)]
        for i, s in enumerate(S[1:4]):
            cx, cy = center(s)
            out.append(f'<line x1="{cx:.1f}" y1="{cy:.1f}" x2="94" y2="{10 + i * 8}" stroke="#3a4650" stroke-width=".3"/><text x="95" y="{11.4 + i * 8}" font-family="Arial,sans-serif" font-size="3.6" fill="#3a4650">{"ABC"[i]}</text>')
    elif style == "embroidery":
        stitch = lambda c: adjust(c, .7, .05)
        segs = []
        for s in S[1:]:
            if s[0] == "L":
                segs.append(shape_svg(s, fill="none", stroke=stitch, sw=s[2], extra=' stroke-dasharray="1.6 .7"'))
            else:
                segs.append(shape_svg(s, fill="none", stroke=stitch, sw=1.4, extra=' stroke-dasharray="1.6 .7"'))
                segs.append(shape_svg(s, fill=stitch, extra=' fill-opacity=".35"'))
        defs.append('<pattern id="linen" width="1.5" height="1.5" patternUnits="userSpaceOnUse"><path d="M0 .75H1.5M.75 0V1.5" stroke="#cfc4ab" stroke-width=".25"/></pattern>')
        out += ['<rect width="100" height="100" fill="#3a2f26"/><circle cx="50" cy="50" r="47" fill="#ece3cf"/><circle cx="50" cy="50" r="47" fill="url(#linen)"/>',
                '<clipPath id="hoop"><circle cx="50" cy="50" r="46"/></clipPath>' if False else "",
                f'<g clip-path="url(#hp)">{"".join(segs)}</g>', '<circle cx="50" cy="50" r="47" fill="none" stroke="#a87b4a" stroke-width="2.4"/>']
        defs.append('<clipPath id="hp"><circle cx="50" cy="50" r="46"/></clipPath>')
    elif style == "charcoal":
        defs += [rough("ch", 2.2, .08, 3, rnd.randint(1, 50))]
        ramp = ["#1d1d1d", "#3c3c3c", "#6a6a6a", "#a3a3a3", "#e9e6df"]
        out += ['<rect width="100" height="100" fill="#ece8df"/>', f'<g filter="url(#ch)">',
                body(scene, fill=lambda c: by_lum(c, ramp), stroke="#1d1d1d", sw=.35).replace(shape_svg(S[0], fill=lambda c: by_lum(c, ramp), stroke="#1d1d1d", sw=.35), "", 1),
                "</g>"]
    elif style == "ukiyo-e":
        pal = ["#1f2f4a", "#2f5d7c", "#7a9fae", "#c2452d", "#d98b3a", "#e8d9b5", "#f3ead6", "#3a5a40", "#151515"]
        defs.append('<pattern id="wave" width="8" height="4" patternUnits="userSpaceOnUse"><path d="M0 4Q2 0 4 4T8 4" fill="none" stroke="#f3ead6" stroke-width=".35" stroke-opacity=".5"/></pattern>')
        out += [f'<rect width="100" height="100" fill="{nearest(bg, pal)}"/><rect width="100" height="100" fill="url(#wave)"/>',
                body(scene, fill=lambda c: nearest(c, pal), stroke="#151515", sw=.7).replace(shape_svg(S[0], fill=lambda c: nearest(c, pal), stroke="#151515", sw=.7), "", 1)]
    elif style == "stained-glass":
        jewel = lambda c: adjust(c, 1.6, -.04)
        leads = "".join(f'<line x1="{rnd.uniform(0, 100):.1f}" y1="0" x2="{rnd.uniform(0, 100):.1f}" y2="100" stroke="#111" stroke-width="1.2"/>' for _ in range(5))
        leads += "".join(f'<line x1="0" y1="{rnd.uniform(0, 100):.1f}" x2="100" y2="{rnd.uniform(0, 100):.1f}" stroke="#111" stroke-width="1.2"/>' for _ in range(4))
        out += [f'<rect width="100" height="100" fill="{jewel(bg)}"/>', leads, body(scene, fill=jewel, stroke="#111", sw=1.8).replace(shape_svg(S[0], fill=jewel, stroke="#111", sw=1.8), "", 1),
                '<rect width="100" height="100" fill="none" stroke="#111" stroke-width="3"/>']
    elif style == "illuminated":
        out += ['<rect width="100" height="100" fill="#efe2c0"/><rect x="3" y="3" width="94" height="94" fill="none" stroke="#c9a032" stroke-width="2"/>',
                "".join(f'<circle cx="{x}" cy="{y}" r="1.8" fill="#c9a032"/>' for x in (3, 50, 97) for y in (3, 50, 97) if (x, y) != (50, 50)),
                '<g transform="translate(10 10) scale(.8)">', body(scene, fill=lambda c: adjust(c, .9, 0), stroke="#3a2412", sw=.6), "</g>"]
    elif style in ("pixel", "mosaic", "lego"):
        n = {"pixel": 24, "mosaic": 30, "lego": 16}[style]
        g, step = grid(scene, n)
        if style == "pixel":
            pal = sorted({s[-1] for s in S} | {bg})
            for j, row in enumerate(g):
                for i, c in enumerate(row):
                    out.append(f'<rect x="{i * step:.3f}" y="{j * step:.3f}" width="{step + .05:.3f}" height="{step + .05:.3f}" fill="{adjust(c, 1.3, 0)}"/>')
        elif style == "mosaic":
            out.append('<rect width="100" height="100" fill="#d8d2c4"/>')
            for j, row in enumerate(g):
                for i, c in enumerate(row):
                    jx, jy = rnd.uniform(-.25, .25), rnd.uniform(-.25, .25)
                    out.append(f'<rect x="{i * step + .35 + jx:.2f}" y="{j * step + .35 + jy:.2f}" width="{step - .7:.2f}" height="{step - .7:.2f}" fill="{adjust(c, 1, rnd.uniform(-.05, .05))}"/>')
        else:
            bricks = ["#c4281c", "#0d69ac", "#f5cd30", "#237841", "#f2f3f3", "#1b2a34", "#a0a5a9", "#da8541", "#7c503a", "#e4adc8", "#6c81b7", "#d7c599", "#ff9f00", "#9c5fae"]
            for j, row in enumerate(g):
                for i, c in enumerate(row):
                    b = nearest(c, bricks)
                    out.append(f'<rect x="{i * step:.2f}" y="{j * step:.2f}" width="{step:.2f}" height="{step:.2f}" fill="{b}" stroke="#000" stroke-opacity=".25" stroke-width=".2"/>'
                               f'<circle cx="{(i + .5) * step:.2f}" cy="{(j + .5) * step:.2f}" r="{step * .3:.2f}" fill="{adjust(b, 1, .08)}" stroke="#000" stroke-opacity=".2" stroke-width=".15"/>')
    else:
        raise ValueError(style)
    return defs, out


def center(s):
    k = s[0]
    if k == "R":
        return s[1] + s[3] / 2, s[2] + s[4] / 2
    if k in ("C", "E"):
        return s[1], s[2]
    p = s[1]
    return sum(x for x, _ in p) / len(p), sum(y for _, y in p) / len(p)


def svg(style, scene, seed):
    rnd = random.Random(seed)
    defs, out = render(style, scene, rnd)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024">'
            + (f"<defs>{''.join(defs)}</defs>" if defs else "") + "".join(out) + label_band(STYLES[style][0]) + "</svg>\n")


def ladder(pid):
    """Six styles for one puzzle: two far, two middle, two close; the last always true-color and clean."""
    rnd = random.Random(int(hashlib.sha256(pid.encode()).hexdigest()[:8], 16))
    t1 = [s for s, (_, t) in STYLES.items() if t == 1]
    t2 = [s for s, (_, t) in STYLES.items() if t == 2]
    t3 = [s for s, (_, t) in STYLES.items() if t == 3 and s not in FINAL]
    final = rnd.choice(FINAL)
    return rnd.sample(t1, 2) + rnd.sample(t2, 2) + [rnd.choice(t3 + [f for f in FINAL if f != final])] + [final]


def main():
    S = scenes()
    puzzles = []
    for pid, album, artist, year, genre, wiki, comp, aliases, artist_aliases in PUZZLES:
        scene = S[pid]
        folder = GAME / "img" / "puzzles" / pid
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.svg"):
            old.unlink()
        styles = []
        for i, st in enumerate(ladder(pid)):
            name = f"0{i + 1}-{st}.svg"
            (folder / name).write_text(svg(st, scene, f"{pid}:{st}"))
            label = STYLES[st][0]
            styles.append({"id": st, "label": label, "src": f"img/puzzles/{pid}/{name}",
                           "alt": f"{label} (placeholder). {scene['scene']}"})
        puzzles.append({"id": pid, "album": album, "artist": artist, "year": year, "aliases": aliases,
                        "artistAliases": artist_aliases, "decade": year // 10 * 10, "genre": genre,
                        "creditUrl": f"https://en.wikipedia.org/wiki/{wiki}", "creditLabel": "Wikipedia",
                        "composition": comp, "styles": styles})
    ids = {p["id"] for p in puzzles}
    assert len(puzzles) == 30 and set(ORDER) == ids and len(ORDER) == len(ids), "ORDER must list every puzzle once"
    assert not {"nevermind", "houses-of-the-holy"} & ids
    catalog = [{"id": p["id"], "album": p["album"], "artist": p["artist"], "year": p["year"], "aliases": p["aliases"],
                "artistAliases": p["artistAliases"]} for p in puzzles]
    seen = {(c["album"].lower(), c["artist"].lower()) for c in catalog}
    for album, artist, year in EXTRAS:
        if (album.lower(), artist.lower()) in seen:
            continue
        slug = "".join(ch if ch.isalnum() else "-" for ch in f"{album}-{artist}".lower()).strip("-")
        while "--" in slug:
            slug = slug.replace("--", "-")
        catalog.append({"id": slug, "album": album, "artist": artist, "year": year, "aliases": [], "artistAliases": []})
    start = date.fromisoformat(START)
    schedule = {(start + timedelta(days=i)).isoformat(): pid for i, pid in enumerate(ORDER)}
    data = GAME / "data"
    data.mkdir(parents=True, exist_ok=True)
    (data / "puzzles.json").write_text(json.dumps({"puzzles": puzzles}, ensure_ascii=False, indent=1) + "\n")
    (data / "catalog.json").write_text(json.dumps({"albums": catalog}, ensure_ascii=False, indent=1) + "\n")
    (data / "schedule.json").write_text(json.dumps({"start": START, "days": schedule}, indent=1) + "\n")
    print(f"{len(puzzles)} puzzles, {len(catalog)} catalog albums, schedule {START} to {max(schedule)}")


if __name__ == "__main__":
    main()
