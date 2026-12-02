"""Redrawn's style renderers: one scene (a list of flat shapes) in, one finished SVG out.

Each style really draws differently instead of tinting the same picture:
  sampled styles   stained glass and mosaic (Voronoi tiles), embroidery (cross-stitch), pixel and brick (grids),
                   oil (brushstrokes). They read colors off the scene, so detail survives as tiles, stitches or strokes.
  drawn styles     charcoal and crayon (hatching), IKEA, blueprint and textbook (line work and callouts),
                   woodblock, illuminated manuscript, cave, clay, cut paper, comic and poster.
Every picture is drawn from the scene shapes in redrawn_scenes.py. Nothing is traced from an official cover.
"""
import colorsys
import math
import random

# ---------------------------------------------------------------- numbers and colors


def n(v):
    s = ("%.2f" % v).rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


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


def mix(a, b, t):
    ra, rb = hex2rgb(a), hex2rgb(b)
    return rgb2hex(*(x + (y - x) * t for x, y in zip(ra, rb)))


def by_lum(h, ramp):
    return ramp[min(len(ramp) - 1, int(lum(h) * len(ramp)))]


def nearest(h, palette):
    r, g, b = hex2rgb(h)
    return min(palette, key=lambda p: sum((a - c) ** 2 for a, c in zip((r, g, b), hex2rgb(p))))


def posterize(h, levels=6):
    return rgb2hex(*(round(v * (levels - 1)) / (levels - 1) for v in hex2rgb(h)))


# ---------------------------------------------------------------- shapes


def pts(p):
    out = []
    for x, y in p:
        q = f"{n1(x)},{n1(y)}"
        if not out or out[-1] != q:
            out.append(q)
    return " ".join(out)


def poly_d(p):
    """A closed path, one decimal (a tenth of a pixel-ish at full size), repeated points dropped to keep files small."""
    out = []
    for x, y in p:
        q = f"{n1(x)} {n1(y)}"
        if not out or out[-1] != q:
            out.append(q)
    if len(out) > 1 and out[-1] == out[0]:
        out.pop()
    return "M" + " ".join(out) + "Z"


def n1(v):
    s = ("%.1f" % v).rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def is_full(s):
    return s[0] == "R" and s[1] <= 0 and s[2] <= 0 and s[1] + s[3] >= 100 and s[2] + s[4] >= 100


def shape_svg(s, fill=None, stroke=None, sw=0.0, extra=""):
    kind = s[0]
    col = s[-1]
    f = fill(col) if callable(fill) else (col if fill is None else fill)
    st = stroke(col) if callable(stroke) else stroke
    if kind == "L":
        w = s[2]
        if fill == "none":
            if not st:
                return ""
            return (f'<polyline points="{pts(s[1])}" fill="none" stroke="{st}" stroke-width="{n(max(sw, min(w, sw * 3)))}" '
                    f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')
        out = f'<polyline points="{pts(s[1])}" fill="none" stroke="{f}" stroke-width="{n(w)}" stroke-linecap="round" stroke-linejoin="round"{extra}/>'
        if st and sw:
            out = (f'<polyline points="{pts(s[1])}" fill="none" stroke="{st}" stroke-width="{n(w + sw * 2)}" stroke-linecap="round" '
                   f'stroke-linejoin="round"{extra}/>') + out
        return out
    paint = f'fill="{f}"' + (f' stroke="{st}" stroke-width="{n(sw)}" stroke-linejoin="round"' if st else "")
    if kind == "R":
        _, x, y, w, h, _ = s
        return f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" {paint}{extra}/>'
    if kind == "C":
        _, x, y, r, _ = s
        return f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" {paint}{extra}/>'
    if kind == "E":
        _, x, y, rx, ry, _ = s
        return f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(ry)}" {paint}{extra}/>'
    if kind == "P":
        return f'<polygon points="{pts(s[1])}" {paint}{extra}/>'
    return ""


def outline(s, k=36):
    kind = s[0]
    if kind == "R":
        _, x, y, w, h, _ = s
        return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)], True
    if kind == "C":
        _, cx, cy, r, _ = s
        return [(cx + r * math.cos(2 * math.pi * i / k), cy + r * math.sin(2 * math.pi * i / k)) for i in range(k)], True
    if kind == "E":
        _, cx, cy, rx, ry, _ = s
        return [(cx + rx * math.cos(2 * math.pi * i / k), cy + ry * math.sin(2 * math.pi * i / k)) for i in range(k)], True
    if kind == "P":
        return list(s[1]), True
    return list(s[1]), False


def bbox(s):
    p, _ = outline(s, 16)
    pad = s[2] / 2 if s[0] == "L" else 0
    xs, ys = [x for x, _ in p], [y for _, y in p]
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad


def center(s):
    x0, y0, x1, y1 = bbox(s)
    return (x0 + x1) / 2, (y0 + y1) / 2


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
        p, m, c = s[1], len(s[1]), False
        for i in range(m):
            (x1, y1), (x2, y2) = p[i], p[i - 1]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                c = not c
        return c
    if k == "L":
        return any(seg_dist(x, y, s[1][i], s[1][i + 1]) <= max(s[2], 1.0) / 2 for i in range(len(s[1]) - 1))
    return False


class Sampler:
    """Answers 'what color is the scene at (x, y)' quickly, with each shape's bounding box precomputed."""

    def __init__(self, scene):
        self.bg = scene["bg"]
        self.shapes = scene["shapes"]
        self.boxes = [bbox(s) for s in self.shapes]
        self.cache = {}

    def hit(self, x, y):
        key = (round(x, 2), round(y, 2))
        if key in self.cache:
            return self.cache[key]
        col, idx = self.bg, -1
        for i, (s, (x0, y0, x1, y1)) in enumerate(zip(self.shapes, self.boxes)):
            if x0 <= x <= x1 and y0 <= y <= y1 and inside(s, x, y):
                col, idx = s[-1], i
        self.cache[key] = (col, idx)
        return col, idx

    def __call__(self, x, y):
        return self.hit(x, y)[0]

    def cell(self, x0, y0, step, sub=3):
        """The color a cell should take: the most common one, but a thin line crossing it wins."""
        counts, thin = {}, None
        for a in range(sub):
            for b in range(sub):
                c, i = self.hit(x0 + (a + .5) * step / sub, y0 + (b + .5) * step / sub)
                counts[c] = counts.get(c, 0) + 1
                if i >= 0 and self.shapes[i][0] == "L" and self.shapes[i][2] < step * 1.2:
                    thin = c
        return thin or max(counts, key=counts.get)


# ---------------------------------------------------------------- shared texture pieces


def noise_filter(fid, freq, octaves, seed, color, a, b, kind="fractalNoise"):
    r, g, bl = hex2rgb(color)
    return (f'<filter id="{fid}" x="0" y="0" width="100%" height="100%"><feTurbulence type="{kind}" baseFrequency="{freq}" '
            f'numOctaves="{octaves}" seed="{seed}"/><feColorMatrix values="0 0 0 0 {n(r)} 0 0 0 0 {n(g)} 0 0 0 0 {n(bl)} 0 0 0 {a} {b}"/></filter>')


def texture(fid, freq, octaves, seed, color, a, b, opacity=1.0):
    """A full-canvas noise layer: (defs, element)."""
    return noise_filter(fid, freq, octaves, seed, color, a, b), f'<rect width="100" height="100" filter="url(#{fid})" opacity="{opacity}"/>'


def rough(fid, scale, freq=0.04, octaves=2, seed=3):
    return (f'<filter id="{fid}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="{freq}" '
            f'numOctaves="{octaves}" seed="{seed}"/><feDisplacementMap in="SourceGraphic" scale="{scale}" xChannelSelector="R" yChannelSelector="G"/></filter>')


def grain_mask(fid, freq=1.6, strength="-1.6 1.35", seed=4):
    """Eats random specks out of whatever it's applied to: chalky, grainy edges."""
    return (f'<filter id="{fid}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="{freq}" numOctaves="2" seed="{seed}" result="n"/>'
            f'<feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 {strength}" result="m"/>'
            f'<feComposite in="SourceGraphic" in2="m" operator="in"/></filter>')


def thick(scene, k, least=0.0):
    """The same scene with every line drawn k times wider (crude media can't draw hairlines)."""
    sh = [("L", s[1], max(least, s[2] * k), s[3]) if s[0] == "L" else s for s in scene["shapes"]]
    return dict(scene, shapes=sh)


def body(scene, skip_full=True, **kw):
    return "".join(shape_svg(s, **kw) for s in scene["shapes"] if not (skip_full and is_full(s)))


def solid_shapes(scene):
    return [s for s in scene["shapes"] if not is_full(s)]


# ---------------------------------------------------------------- Voronoi tiles (stained glass, mosaic)


def clip_half(poly, a, b, c):
    """Keep the part of a polygon where a*x + b*y <= c."""
    out = []
    m = len(poly)
    for i in range(m):
        p, q = poly[i], poly[(i + 1) % m]
        dp = a * p[0] + b * p[1] - c
        dq = a * q[0] + b * q[1] - c
        if dp <= 0:
            out.append(p)
        if dp * dq < 0:
            t = dp / (dp - dq)
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out


def edge_points(s, spacing):
    p, closed = outline(s, 48)
    segs = list(zip(p, p[1:] + (p[:1] if closed else [])))
    out = []
    for (x1, y1), (x2, y2) in segs:
        ln = math.hypot(x2 - x1, y2 - y1)
        if ln == 0:
            continue
        nx, ny = -(y2 - y1) / ln, (x2 - x1) / ln
        m = max(1, int(ln / spacing + .5))
        for i in range(m):
            t = (i + .5) / m
            out.append((x1 + t * (x2 - x1), y1 + t * (y2 - y1), nx, ny))
    return out


def tile_seeds(scene, base, edge, rnd):
    """Seeds hugging every shape's edge (so outlines survive) plus a loose jittered grid for the open areas."""
    cell = edge * .55
    taken = {}
    out = []

    def add(x, y, force=False):
        if not (.3 < x < 99.7 and .3 < y < 99.7):
            return
        k = (int(x / cell), int(y / cell))
        if not force:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    if (k[0] + dx, k[1] + dy) in taken:
                        q = taken[(k[0] + dx, k[1] + dy)]
                        if (q[0] - x) ** 2 + (q[1] - y) ** 2 < cell * cell:
                            return
        taken[k] = (x, y)
        out.append((x, y))

    off = edge * .42
    for s in solid_shapes(scene):
        for x, y, nx, ny in edge_points(s, edge):
            if s[0] == "L":
                w = s[2] / 2 + off
                if s[2] >= edge * .45:
                    add(x, y)
                add(x + nx * w, y + ny * w)
                add(x - nx * w, y - ny * w)
            else:
                add(x + nx * off, y + ny * off)
                add(x - nx * off, y - ny * off)
    m = int(100 / base)
    for j in range(m):
        for i in range(m):
            x = (i + .5 + rnd.uniform(-.38, .38)) * base
            y = (j + .5 + rnd.uniform(-.38, .38)) * base
            k = (int(x / cell), int(y / cell))
            near = False
            r = max(1, int(base * .5 / cell) + 1)
            for dx in range(-r, r + 1):
                for dy in range(-r, r + 1):
                    q = taken.get((k[0] + dx, k[1] + dy))
                    if q and (q[0] - x) ** 2 + (q[1] - y) ** 2 < (base * .5) ** 2:
                        near = True
                        break
                if near:
                    break
            if not near:
                taken[k] = (x, y)
                out.append((x, y))
    return out


def voronoi(seeds, k=26):
    bucket = 4.0
    grid = {}
    for i, (x, y) in enumerate(seeds):
        grid.setdefault((int(x / bucket), int(y / bucket)), []).append(i)
    cells = []
    for i, (x, y) in enumerate(seeds):
        bx, by = int(x / bucket), int(y / bucket)
        cand, ring = [], 0
        while True:
            for dx in range(-ring, ring + 1):
                for dy in range(-ring, ring + 1):
                    if max(abs(dx), abs(dy)) == ring:
                        cand += grid.get((bx + dx, by + dy), [])
            if (len(cand) > k and ring >= 2) or ring > 26:
                break
            ring += 1
        cand = sorted((j for j in cand if j != i), key=lambda j: (seeds[j][0] - x) ** 2 + (seeds[j][1] - y) ** 2)[:k]
        poly = [(0, 0), (100, 0), (100, 100), (0, 100)]
        for j in cand:
            sx, sy = seeds[j]
            poly = clip_half(poly, sx - x, sy - y, (sx * sx + sy * sy - x * x - y * y) / 2)
            if len(poly) < 3:
                break
        cells.append(poly)
    return cells


def shrink(poly, f):
    cx = sum(x for x, _ in poly) / len(poly)
    cy = sum(y for _, y in poly) / len(poly)
    return [(cx + (x - cx) * f, cy + (y - cy) * f) for x, y in poly]


def group_paths(items, attr):
    """items: (color, path data) -> one <path> per color, so the file stays small."""
    by = {}
    for c, d in items:
        by.setdefault(c, []).append(d)
    return "".join(f'<path d="{"".join(ds)}" {attr.format(c=c)}/>' for c, ds in by.items())


# ---------------------------------------------------------------- styles


def st_stained_glass(scene, rnd, smp):
    defs = [texture("stone", .9, 3, 11, "#000000", "-.9", ".75")[0],
            '<clipPath id="win"><path d="M7 97V38Q7 8 50 4Q93 8 93 38V97Z"/></clipPath>',
            '<radialGradient id="glow" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".28"/>'
            '<stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>',
            '<filter id="glass" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".35" numOctaves="2" seed="5"/>'
            '<feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 -.9 .45"/></filter>']
    seeds = tile_seeds(scene, 9, 3.4, rnd)
    cells = voronoi(seeds)
    items = []
    for (x, y), poly in zip(seeds, cells):
        if len(poly) < 3:
            continue
        c = adjust(smp(x, y), 1.45, rnd.choice([-.07, -.03, 0, .03, .06]))
        items.append((c, poly_d(poly)))
    leads = "".join(poly_d(p) for p in cells if len(p) >= 3)
    out = ['<rect width="100" height="100" fill="#3a3632"/><rect width="100" height="100" filter="url(#stone)"/>',
           '<g clip-path="url(#win)">', group_paths(items, 'fill="{c}"'),
           '<rect width="100" height="100" filter="url(#glass)" opacity=".5"/>',
           f'<path d="{leads}" fill="none" stroke="#141414" stroke-width=".95" stroke-linejoin="round"/>',
           '<rect width="100" height="100" fill="url(#glow)"/>',
           '<path d="M7 62H93M50 4V97" stroke="#141414" stroke-width="1.6" opacity=".9"/></g>',
           '<path d="M7 97V38Q7 8 50 4Q93 8 93 38V97Z" fill="none" stroke="#1a1a1a" stroke-width="2.6"/>',
           '<path d="M7 97V38Q7 8 50 4Q93 8 93 38V97Z" fill="none" stroke="#7d756a" stroke-width=".8"/>']
    return defs, out


def st_mosaic(scene, rnd, smp):
    d, grout = texture("grout", 1.3, 2, 9, "#000000", "-.8", ".5", .35)
    seeds = tile_seeds(scene, 3.1, 2.1, rnd)
    cells = voronoi(seeds, 22)
    items = []
    for (x, y), poly in zip(seeds, cells):
        if len(poly) < 3:
            continue
        c = adjust(smp(x, y), rnd.uniform(.85, 1.1), rnd.uniform(-.06, .05))
        items.append((c, poly_d(shrink(poly, rnd.uniform(.72, .82)))))
    defs = [d, '<filter id="tile"><feDropShadow dx=".12" dy=".16" stdDeviation=".1" flood-opacity=".45"/></filter>',
            '<linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>']
    out = ['<rect width="100" height="100" fill="#cdc4b2"/>', grout,
           f'<g filter="url(#tile)">{group_paths(items, "fill=" + chr(34) + "{c}" + chr(34))}</g>',
           '<rect width="100" height="100" fill="url(#sheen)"/>']
    return defs, out


def st_embroidery(scene, rnd, smp):
    m = 38
    step = 92 / m
    light_bg = lum(scene["bg"]) > .72
    rows = []
    colors = {}
    for j in range(m):
        row = []
        for i in range(m):
            x0, y0 = 4 + i * step, 4 + j * step
            cx, cy = x0 + step / 2, y0 + step / 2
            if (cx - 50) ** 2 + (cy - 50) ** 2 > 44.5 ** 2:
                row.append(None)
                continue
            c = smp.cell((x0 - 4) / .92, (y0 - 4) / .92, step / .92)
            if light_bg and c == scene["bg"]:
                row.append(None)
                continue
            c = adjust(c, 1.05, -.02)
            colors.setdefault(c, len(colors))
            row.append(c)
        rows.append(row)
    defs = ['<pattern id="aida" width="1.2" height="1.2" patternUnits="userSpaceOnUse"><rect width="1.2" height="1.2" fill="#eee6d4"/>'
            '<path d="M0 .6H1.2M.6 0V1.2" stroke="#d6cbb2" stroke-width=".28"/><circle cx="0" cy="0" r=".18" fill="#c9bea4"/></pattern>',
            '<clipPath id="hp"><circle cx="50" cy="50" r="45.5"/></clipPath>',
            '<radialGradient id="hoopshade" cx="50%" cy="50%" r="50%"><stop offset=".86" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient>']
    for c, k in colors.items():
        hi = adjust(c, 1, .1)
        lo = adjust(c, 1, -.08)
        i0, i1 = n(step * .14), n(step * .86)
        defs.append(f'<pattern id="x{k}" x="4" y="4" width="{n(step)}" height="{n(step)}" patternUnits="userSpaceOnUse">'
                    f'<path d="M{i0} {i0}L{i1} {i1}" stroke="{lo}" stroke-width="{n(step * .36)}" stroke-linecap="round"/>'
                    f'<path d="M{i1} {i0}L{i0} {i1}" stroke="{hi}" stroke-width="{n(step * .36)}" stroke-linecap="round"/></pattern>')
    runs = []
    for j, row in enumerate(rows):
        i = 0
        while i < m:
            c = row[i]
            if c is None:
                i += 1
                continue
            k = i
            while k < m and row[k] == c:
                k += 1
            runs.append(f'<rect x="{n(4 + i * step)}" y="{n(4 + j * step)}" width="{n((k - i) * step)}" height="{n(step)}" fill="url(#x{colors[c]})"/>')
            i = k
    out = ['<rect width="100" height="100" fill="#5b3d2a"/>',
           '<rect width="100" height="100" fill="#000" opacity=".15"/>',
           '<circle cx="50" cy="50" r="47.6" fill="#b48a58"/><circle cx="50" cy="50" r="46.2" fill="#d4ab74"/>',
           '<circle cx="50" cy="50" r="45.5" fill="url(#aida)"/>',
           f'<g clip-path="url(#hp)">{"".join(runs)}</g>',
           '<circle cx="50" cy="50" r="45.5" fill="url(#hoopshade)"/>',
           '<circle cx="50" cy="50" r="46.6" fill="none" stroke="#8a6238" stroke-width=".5"/>',
           '<rect x="46" y="0" width="8" height="5.5" rx="1" fill="#9c9c9c"/><rect x="47.2" y="1.2" width="5.6" height="1.4" fill="#6a6a6a"/>']
    return defs, out


def grid_runs(rows, step, ox=0.0, oy=0.0, fill=lambda c: c):
    out = []
    for j, row in enumerate(rows):
        i = 0
        while i < len(row):
            c = row[i]
            k = i
            while k < len(row) and row[k] == c:
                k += 1
            out.append(f'<rect x="{n(ox + i * step)}" y="{n(oy + j * step)}" width="{n((k - i) * step + .04)}" height="{n(step + .04)}" fill="{fill(c)}"/>')
            i = k
    return "".join(out)


def st_pixel(scene, rnd, smp):
    m = 32
    step = 100 / m
    rows = [[posterize(adjust(smp.cell(i * step, j * step, step), 1.15, 0), 7) for i in range(m)] for j in range(m)]
    # dark sprite outline wherever a light area meets a much darker one
    shade = []
    for j in range(m):
        for i in range(m):
            c = rows[j][i]
            for di, dj in ((1, 0), (0, 1)):
                if i + di < m and j + dj < m:
                    d = rows[j + dj][i + di]
                    if abs(lum(c) - lum(d)) > .28:
                        a, b = (i, j) if lum(c) < lum(d) else (i + di, j + dj)
                        shade.append((a, b))
    s = .8  # art box is 80 units wide
    art = grid_runs(rows, step * s, 10, 11)
    marks = "".join(f'<rect x="{n(10 + a * step * s)}" y="{n(11 + b * step * s)}" width="{n(step * s)}" height="{n(step * s)}" fill="#000" opacity=".28"/>' for a, b in set(shade))
    defs = ['<pattern id="scan" width="2.5" height="2.5" patternUnits="userSpaceOnUse"><rect width="2.5" height=".55" fill="#000" opacity=".16"/></pattern>',
            '<linearGradient id="box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2f6b"/><stop offset="1" stop-color="#11132e"/></linearGradient>']
    out = ['<rect width="100" height="100" fill="url(#box)"/>',
           '<path d="M0 0H100V8.5H0Z" fill="#e4252d"/><path d="M0 8.5H100V9.6H0Z" fill="#ffd23d"/>',
           '<text x="4" y="6.4" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="5" fill="#fff" letter-spacing=".3">SUPER 16-BIT</text>',
           '<rect x="80" y="1.6" width="16" height="5.4" rx="1" fill="#fff"/><text x="88" y="5.6" font-family="Arial,sans-serif" font-weight="700" font-size="3.4" fill="#e4252d" text-anchor="middle">GAME</text>',
           '<rect x="9" y="10" width="82" height="82" fill="#000"/>', art, marks,
           '<rect x="10" y="11" width="80" height="80" fill="url(#scan)"/>',
           '<rect x="9.3" y="10.3" width="81.4" height="81.4" fill="none" stroke="#ffd23d" stroke-width=".7"/>',
           '<text x="10" y="97.6" font-family="Arial,sans-serif" font-weight="700" font-size="3.2" fill="#c8ccff">1-2 PLAYERS</text>',
           '<rect x="74" y="93.6" width="16" height="5" fill="#ffd23d"/><text x="82" y="97.3" font-family="Arial,sans-serif" font-weight="700" font-size="3" fill="#11132e" text-anchor="middle">PRESS ▶</text>']
    return defs, out


def st_lego(scene, rnd, smp):
    m = 24
    step = 100 / m
    bricks = ["#c4281c", "#0d69ac", "#f5cd30", "#237841", "#f2f3f3", "#1b2a34", "#a0a5a9", "#da8541", "#7c503a", "#e4adc8",
              "#6c81b7", "#d7c599", "#ff9f00", "#9c5fae", "#635f52", "#5a93db", "#4b974b", "#e8c3a0", "#a05f35", "#ffffff", "#000000", "#923978",
              "#9fc3e9", "#b4d2e3", "#8a929a", "#cfd3d6", "#3c4a2e", "#7ab648", "#f6d7b3", "#8d4f2f", "#352100", "#ff6d77", "#e8e1cc"]
    rows = [[nearest(smp.cell(i * step, j * step, step), bricks) for i in range(m)] for j in range(m)]
    used = sorted({c for r in rows for c in r})
    ids = {c: k for k, c in enumerate(used)}
    defs = []
    for c, k in ids.items():
        hi, lo = adjust(c, 1, .14), adjust(c, 1, -.16)
        r = step * .3
        defs.append(f'<pattern id="b{k}" width="{n(step)}" height="{n(step)}" patternUnits="userSpaceOnUse">'
                    f'<rect width="{n(step)}" height="{n(step)}" fill="{c}"/>'
                    f'<path d="M0 {n(step)}V0H{n(step)}" fill="none" stroke="{hi}" stroke-width=".3"/>'
                    f'<path d="M{n(step)} 0V{n(step)}H0" fill="none" stroke="{lo}" stroke-width=".35"/>'
                    f'<circle cx="{n(step / 2 + .25)}" cy="{n(step / 2 + .3)}" r="{n(r)}" fill="#000" opacity=".28"/>'
                    f'<circle cx="{n(step / 2)}" cy="{n(step / 2)}" r="{n(r)}" fill="{c}" stroke="{lo}" stroke-width=".2"/>'
                    f'<path d="M{n(step / 2 - r * .7)} {n(step / 2 - r * .1)}A{n(r * .72)} {n(r * .72)} 0 0 1 {n(step / 2 + r * .1)} {n(step / 2 - r * .7)}" '
                    f'fill="none" stroke="{hi}" stroke-width=".35" stroke-linecap="round"/></pattern>')
    out = [grid_runs(rows, step, fill=lambda c: f"url(#b{ids[c]})")]
    return defs, out


def st_oil(scene, rnd, smp):
    strokes = []

    def angle_at(x, y):
        return (math.sin(x * .06 + 1.3) + math.cos(y * .045)) * 1.05

    for layer, (sp, ln, w) in enumerate(((3.4, 6.0, 3.6), (1.7, 3.0, 1.8))):
        m = int(100 / sp)
        for j in range(m):
            for i in range(m):
                x = (i + .5 + rnd.uniform(-.45, .45)) * sp
                y = (j + .5 + rnd.uniform(-.45, .45)) * sp
                c = smp(x, y)
                a = angle_at(x, y)
                if layer:
                    e = 1.3
                    cx = smp(x + e, y) != smp(x - e, y)
                    cy = smp(x, y + e) != smp(x, y - e)
                    if not (cx or cy):
                        continue
                    a = math.pi / 2 if cx and not cy else 0 if cy and not cx else rnd.choice([math.pi / 4, -math.pi / 4])
                    a += rnd.uniform(-.2, .2)
                c = adjust(c, .82, rnd.choice([-.07, -.03, 0, .03]) - .03, rnd.choice([0, .01, -.01]))
                dx, dy = math.cos(a) * ln / 2, math.sin(a) * ln / 2
                strokes.append(((layer, c), f"M{n(x - dx)} {n(y - dy)}L{n(x + dx)} {n(y + dy)}"))
    by = {}
    for k, d in strokes:
        by.setdefault(k, []).append(d)
    paint = "".join(f'<path d="{"".join(ds)}" stroke="{c}" stroke-width="{3.6 if layer == 0 else 1.8}" stroke-linecap="round" fill="none"/>'
                    for (layer, c), ds in sorted(by.items(), key=lambda kv: kv[0][0]))
    thin = "".join(shape_svg(s, fill=lambda c: adjust(c, .82, -.04)) for s in scene["shapes"] if s[0] == "L" and s[2] < 2.4)
    d1, canvas = texture("canvas", 1.1, 2, 21, "#3a2410", "-.7", ".42", .55)
    defs = [rough("brush", 1.4, .25, 2, 8), d1,
            '<radialGradient id="vg" cx="50%" cy="45%" r="72%"><stop offset="50%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#140800" stop-opacity=".72"/></radialGradient>']
    out = [f'<rect width="100" height="100" fill="{adjust(scene["bg"], .82, -.05)}"/>',
           f'<g filter="url(#brush)">{paint}{thin}</g>', canvas,
           '<rect width="100" height="100" fill="#a8641c" opacity=".14"/><rect width="100" height="100" fill="url(#vg)"/>']
    return defs, out


def st_charcoal(scene, rnd, smp):
    scene = thick(scene, 1.5, 1.4)
    ramp = ["#202020", "#3e3e3e", "#666", "#9a9a9a", "#cfccc4", "#eeebe3"]
    defs = [rough("ch", 1.6, .09, 3, rnd.randint(1, 50)), grain_mask("gr", 1.4, "-2.5 2.3"),
            '<pattern id="h1" width="1.4" height="1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 .7H1.4" stroke="#1c1c1c" stroke-width=".42"/></pattern>',
            '<pattern id="h2" width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(-48)"><path d="M0 .75H1.5" stroke="#1c1c1c" stroke-width=".45"/></pattern>',
            '<pattern id="h3" width="1.1" height="1.1" patternUnits="userSpaceOnUse" patternTransform="rotate(84)"><path d="M0 .55H1.1" stroke="#141414" stroke-width=".5"/></pattern>',
            '<filter id="smudge"><feGaussianBlur stdDeviation="1.6"/></filter>']
    d2, paper = texture("paper", .9, 3, 6, "#6b5a40", "-.8", ".42", .5)
    defs.append(d2)
    layers = []
    for s in scene["shapes"]:
        L = lum(s[-1])
        layers.append(shape_svg(s, fill=by_lum(s[-1], ramp)))
        if s[0] != "L":
            for lim, pid in ((.7, "h1"), (.45, "h2"), (.22, "h3"))[:1 if is_full(s) else 3]:
                if L < lim:
                    layers.append(shape_svg(s, fill=f"url(#{pid})"))
    lines = body(scene, fill="none", stroke="#151515", sw=.45)
    out = ['<rect width="100" height="100" fill="#ece7dc"/>', paper,
           f'<g filter="url(#smudge)" opacity=".35">{body(scene, skip_full=False, fill=lambda c: by_lum(c, ramp))}</g>',
           f'<g filter="url(#gr)"><g filter="url(#ch)">{"".join(layers)}{lines}</g></g>']
    return defs, out


def st_crayon(scene, rnd, smp):
    scene = thick(scene, 1.5, 1.8)
    defs = [rough("cr", 2.6, .05, 2, rnd.randint(1, 50)), grain_mask("wax", 1.9, "-1.8 1.45", 7)]
    pats = {}

    def pat(c):
        c = adjust(c, 1.35, .04)
        if c not in pats:
            k = len(pats)
            ang = rnd.choice([28, 35, 42, -30, -38])
            defs.append(f'<pattern id="c{k}" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate({ang})">'
                        f'<path d="M-.2 1.1C.6 .8 1.4 1.4 2.4 1.1" stroke="{c}" stroke-width="1.35" fill="none" stroke-linecap="round"/></pattern>')
            pats[c] = f"url(#c{k})"
        return pats[c]

    parts = []
    bg = scene["bg"]
    if lum(bg) < .85:
        parts.append(f'<rect x="2" y="2" width="96" height="96" fill="{pat(bg)}"/>')
    for s in scene["shapes"]:
        if is_full(s):
            continue
        if s[0] == "L":
            parts.append(shape_svg(s, fill=lambda c: adjust(c, 1.3, -.05)))
        else:
            parts.append(shape_svg(s, fill="#fbf6ea"))
            parts.append(shape_svg(s, fill=pat(s[-1]), stroke=lambda c: adjust(c, 1.3, -.16), sw=.9))
    out = ['<rect width="100" height="100" fill="#fbf6ea"/>',
           ''.join(f'<path d="M0 {y}H100" stroke="#b9cde8" stroke-width=".25"/>' for y in range(8, 100, 7)),
           '<path d="M12 0V100" stroke="#eab0b0" stroke-width=".3"/>',
           f'<g filter="url(#wax)"><g filter="url(#cr)">{"".join(parts)}</g></g>']
    return defs, out


def st_cave(scene, rnd, smp):
    scene = thick(scene, 2, 2.6)
    ramp = ["#241510", "#4e2617", "#8a3218", "#a84f22", "#c98a4a", "#dcb27c"]
    defs = [rough("cv", 2.8, .06, 2, 7), grain_mask("chalk", 1.2, "-1.5 1.25", 3),
            '<filter id="rock" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="2" result="t"/>'
            '<feDiffuseLighting in="t" surfaceScale="6" lighting-color="#e8c79a"><feDistantLight azimuth="235" elevation="38"/></feDiffuseLighting></filter>',
            '<filter id="spray"><feGaussianBlur stdDeviation=".8"/></filter>']

    def hand(x, y, rot, sc):
        fingers = "".join(f'<ellipse cx="{n(fx)}" cy="{n(fy)}" rx="1.3" ry="3.6" transform="rotate({fr} {n(fx)} {n(fy)})"/>'
                          for fx, fy, fr in ((-4, -6, -18), (-1.5, -8, -6), (1.2, -8.4, 4), (3.8, -7, 14), (6, -2, 50)))
        return (f'<g transform="translate({x} {y}) rotate({rot}) scale({sc})" fill="#9c3a1c" opacity=".38" filter="url(#spray)">'
                f'<ellipse cx="0" cy="0" rx="4.6" ry="5.2"/>{fingers}</g>')

    cracks = "".join(f'<path d="M{n(rnd.uniform(0, 100))} {n(rnd.uniform(0, 100))}l{n(rnd.uniform(-14, 14))} {n(rnd.uniform(-14, 14))}l{n(rnd.uniform(-10, 10))} {n(rnd.uniform(-10, 10))}" '
                     f'stroke="#3b2a1c" stroke-width=".35" fill="none" opacity=".5"/>' for _ in range(6))
    figs = body(scene, fill=lambda c: by_lum(c, ramp))
    out = ['<rect width="100" height="100" fill="#b8936a"/><rect width="100" height="100" filter="url(#rock)" opacity=".75"/>',
           cracks, hand(10, 86, -12, 1.1), hand(88, 14, 160, .9),
           f'<g filter="url(#chalk)" opacity=".9"><g filter="url(#cv)">{figs}</g></g>']
    return defs, out


def callout_target(scene):
    """A small, distinct detail near the middle: what an instruction sheet would blow up in a circle."""
    bg = hex2rgb(scene["bg"])
    best, score = None, -1
    for s in solid_shapes(scene):
        x0, y0, x1, y1 = bbox(s)
        a = (x1 - x0) * (y1 - y0)
        if not 6 < a < 500:
            continue
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        contrast = math.sqrt(sum((p - q) ** 2 for p, q in zip(hex2rgb(s[-1]), bg)))
        sc = (.35 + contrast) * (1 - math.hypot(cx - 50, cy - 55) / 75) * min(1, a / 60)
        if sc > score:
            best, score = (cx, cy), sc
    return best or (50, 50)


def st_ikea(scene, rnd, smp):
    ramp = ["#9d9d9d", "#c6c6c6", "#e4e4e4", "#ffffff"]
    art = '<rect width="100" height="100" fill="#fff"/>' + body(scene, fill=lambda c: by_lum(c, ramp), stroke="#161616", sw=.5)
    tx, ty = callout_target(scene)
    cx, cy = max(((82, 20), (18, 20), (82, 80), (18, 80)), key=lambda p: (p[0] - tx) ** 2 + (p[1] - ty) ** 2)
    r, k = 14, 2.3
    defs = [f'<g id="art">{art}</g>', f'<clipPath id="zc"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>']
    out = ['<use href="#art" xlink:href="#art"/>',
           f'<circle cx="{n(tx)}" cy="{n(ty)}" r="{n(r / k)}" fill="none" stroke="#161616" stroke-width=".5"/>',
           f'<path d="M{n(tx)} {n(ty)}L{cx} {cy}" stroke="#161616" stroke-width=".4" stroke-dasharray="1.4 .9"/>',
           f'<circle cx="{cx}" cy="{cy}" r="{r + .8}" fill="#fff"/>',
           f'<g clip-path="url(#zc)"><use href="#art" xlink:href="#art" transform="translate({cx} {cy}) scale({k}) translate({n(-tx)} {n(-ty)})"/></g>',
           f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#161616" stroke-width=".7"/>',
           f'<text x="{cx + r * .55}" y="{cy + r + 4.5}" font-family="Arial,sans-serif" font-weight="700" font-size="4.2" fill="#161616">2x</text>',
           '<rect x="1.6" y="1.6" width="10" height="13" fill="#fff"/>',
           '<text x="3.6" y="12.6" font-family="Arial,sans-serif" font-weight="700" font-size="11" fill="#161616">1</text>',
           f'<g transform="translate({12 if cx > 50 else 88} 92)" stroke="#161616" stroke-width=".45" fill="#fff"><circle cx="0" cy="-5.4" r="1.6"/>'
           '<path d="M0 -3.8V.6M-2.2 -2.4H2.2M0 .6L-1.6 4M0 .6L1.6 4" fill="none" stroke-linecap="round"/></g>',
           '<rect x="1" y="1" width="98" height="98" fill="none" stroke="#161616" stroke-width=".3"/>']
    return defs, out


def st_blueprint(scene, rnd, smp):
    defs = ['<pattern id="bp" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="#8cb8ee" stroke-width=".18" stroke-opacity=".55"/></pattern>',
            '<pattern id="bh" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 .8H1.6" stroke="#eaf3ff" stroke-width=".22" stroke-opacity=".7"/></pattern>',
            '<marker id="ar" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="3" markerHeight="3" orient="auto-start-reverse"><path d="M0 0L6 3L0 6Z" fill="#eaf3ff"/></marker>']
    s_ = solid_shapes(scene)
    lines = []
    for s in s_:
        lines.append(shape_svg(s, fill="none", stroke="#eaf3ff", sw=.42))
        if s[0] != "L" and lum(s[-1]) < .35:
            lines.append(shape_svg(s, fill="url(#bh)"))
        if s[0] in ("C", "E"):
            x, y = s[1], s[2]
            lines.append(f'<path d="M{n(x - 1.6)} {n(y)}H{n(x + 1.6)}M{n(x)} {n(y - 1.6)}V{n(y + 1.6)}" stroke="#eaf3ff" stroke-width=".22"/>')
    boxes = [bbox(s) for s in s_ if not (bbox(s)[2] - bbox(s)[0] > 95 and bbox(s)[3] - bbox(s)[1] > 40)]
    if boxes:
        x0 = max(3, min(b[0] for b in boxes))
        x1 = min(97, max(b[2] for b in boxes))
        y0 = max(3, min(b[1] for b in boxes))
        y1 = min(82, max(b[3] for b in boxes))
    else:
        x0, x1, y0, y1 = 10, 90, 10, 80
    dims = (f'<path d="M{n(x0)} 84.5H{n(x1)}" stroke="#eaf3ff" stroke-width=".3" marker-start="url(#ar)" marker-end="url(#ar)"/>'
            f'<path d="M{n(x0)} 82.6V86.4M{n(x1)} 82.6V86.4" stroke="#eaf3ff" stroke-width=".25"/>'
            f'<text x="{n((x0 + x1) / 2)}" y="83.6" font-family="Courier New,monospace" font-size="2.8" fill="#eaf3ff" text-anchor="middle">{int((x1 - x0) * 12)}</text>'
            f'<path d="M97.5 {n(y0)}V{n(y1)}" stroke="#eaf3ff" stroke-width=".3" marker-start="url(#ar)" marker-end="url(#ar)"/>')
    title = ('<g font-family="Courier New,monospace" fill="#eaf3ff" font-size="2.4"><rect x="62" y="88" width="35" height="10" fill="#1c4f8f" stroke="#eaf3ff" stroke-width=".35"/>'
             '<path d="M62 93H97M80 88V98" stroke="#eaf3ff" stroke-width=".25"/>'
             '<text x="63.2" y="91.6">DWG NO. 01</text><text x="81.2" y="91.6">REV A</text><text x="63.2" y="96.6">SCALE 1:12</text><text x="81.2" y="96.6">SHEET 1/1</text></g>')
    out = ['<rect width="100" height="100" fill="#1d4f8c"/><rect width="100" height="100" fill="url(#bp)"/>',
           '<rect x="1.5" y="1.5" width="97" height="97" fill="none" stroke="#eaf3ff" stroke-width=".4"/>',
           "".join(lines), dims, title]
    return defs, out


def st_schematic(scene, rnd, smp):
    ramp = ["#8d979f", "#b9c1c7", "#dce1e4", "#f4f6f7"]
    k = .82
    art = body(scene, fill=lambda c: by_lum(c, ramp), stroke="#33404a", sw=.45 / k)
    big = sorted(solid_shapes(scene), key=lambda s: -(bbox(s)[2] - bbox(s)[0]) * (bbox(s)[3] - bbox(s)[1]))
    picks = [s for s in big if (bbox(s)[2] - bbox(s)[0]) < 90][:4]
    labels = []
    for i, s in enumerate(picks):
        cx, cy = center(s)
        x, y = 3 + cx * k, 4 + cy * k
        ly = 12 + i * 15
        labels.append(f'<circle cx="{n(x)}" cy="{n(y)}" r=".7" fill="#33404a"/><path d="M{n(x)} {n(y)}L88 {ly}H91" fill="none" stroke="#33404a" stroke-width=".3"/>'
                      f'<text x="92.5" y="{ly + 1.3}" font-family="Georgia,serif" font-style="italic" font-size="4" fill="#33404a">{"abcd"[i]}</text>')
    out = ['<rect width="100" height="100" fill="#fbfaf6"/>',
           f'<g transform="translate(3 4) scale({k})"><rect width="100" height="100" fill="{by_lum(scene["bg"], ramp)}" stroke="#33404a" stroke-width=".6"/>{art}</g>',
           "".join(labels),
           '<text x="3" y="96" font-family="Georgia,serif" font-size="3.6" fill="#33404a"><tspan font-weight="700">Fig. 2.1</tspan> '
           '<tspan font-style="italic">General arrangement, parts a–d.</tspan></text>']
    return defs_none(), out


def defs_none():
    return []


def st_ukiyo_e(scene, rnd, smp):
    pal = ["#1f2f4a", "#2f5d7c", "#7a9fae", "#a9c4c8", "#c2452d", "#e07a5f", "#e9a6a0", "#d98b3a", "#e8c35a",
           "#e8d9b5", "#f3ead6", "#3a5a40", "#6f8f5a", "#5b4a7a", "#7b5a3a", "#151515"]
    ink = lambda c: nearest(c, pal)
    bgc = ink(scene["bg"])
    defs = [rough("cut", .7, .2, 1, 4),
            f'<linearGradient id="boka" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{adjust(bgc, 1, -.22)}"/><stop offset=".4" stop-color="{bgc}" stop-opacity="0"/></linearGradient>',
            '<pattern id="wave" width="8" height="4" patternUnits="userSpaceOnUse"><path d="M0 4Q2 0 4 4T8 4" fill="none" stroke="#f3ead6" stroke-width=".35" stroke-opacity=".35"/></pattern>']
    d2, washi = texture("washi", .5, 3, 13, "#7a5a30", "-.6", ".3", .45)
    defs.append(d2)
    fibers = "".join(f'<path d="M{n(rnd.uniform(0, 100))} {n(rnd.uniform(0, 100))}q{n(rnd.uniform(-3, 3))} {n(rnd.uniform(-3, 3))} {n(rnd.uniform(-6, 6))} {n(rnd.uniform(-6, 6))}" '
                     f'stroke="#fffaf0" stroke-width=".18" fill="none" opacity=".6"/>' for _ in range(40))
    script = "".join(f'<path d="M{n(90.5 + rnd.uniform(-.6, .6))} {n(y)}q{n(rnd.uniform(-1.4, 1.4))} 1 {n(rnd.uniform(-1, 1))} 2.4" stroke="#151515" stroke-width=".55" fill="none" stroke-linecap="round"/>'
                     for y in (9, 12.5, 16, 19.5, 23, 26.5))
    out = [f'<rect width="100" height="100" fill="{bgc}"/>', '<rect width="100" height="100" fill="url(#wave)"/>',
           '<rect width="100" height="100" fill="url(#boka)"/>',
           f'<g filter="url(#cut)">{body(scene, fill=ink, stroke="#151515", sw=.75)}</g>', washi, fibers,
           '<rect x="87" y="5" width="7.4" height="26" fill="#f3ead6" stroke="#151515" stroke-width=".4"/>', script,
           '<rect x="5" y="86" width="8" height="8" fill="#c2302a" opacity=".88"/>',
           '<path d="M6.6 88.2h4.8M9 87.6v5M6.8 91.2h4.4M7.4 93h3.2" stroke="#f3ead6" stroke-width=".55" fill="none"/>',
           '<rect x="1.2" y="1.2" width="97.6" height="97.6" fill="none" stroke="#151515" stroke-width=".8"/>']
    return defs, out


def st_illuminated(scene, rnd, smp):
    defs = ['<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc85"/><stop offset=".5" stop-color="#c9992e"/><stop offset="1" stop-color="#f0cf6a"/></linearGradient>',
            '<clipPath id="arch"><path d="M16 86V34Q16 15 50 12Q84 15 84 34V86Z"/></clipPath>',
            '<pattern id="diaper" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M2.5 0L5 2.5L2.5 5L0 2.5Z" fill="none" stroke="#d6aa3a" stroke-width=".3"/>'
            '<circle cx="2.5" cy="2.5" r=".45" fill="#d6aa3a"/></pattern>']
    d2, vellum = texture("vellum", .6, 3, 17, "#7a5a2a", "-.7", ".38", .5)
    defs.append(d2)
    vine = []
    for side in range(4):
        pts_ = []
        for i in range(19):
            t = i / 18
            w = math.sin(t * math.pi * 6) * 2.2
            if side == 0:
                pts_.append((10 + t * 80, 8.5 + w))
            elif side == 1:
                pts_.append((91.5 + w, 10 + t * 80))
            elif side == 2:
                pts_.append((90 - t * 80, 91.5 + w))
            else:
                pts_.append((8.5 + w, 90 - t * 80))
        vine.append(f'<polyline points="{pts(pts_)}" fill="none" stroke="#2f6b3a" stroke-width=".55"/>')
        for i, (x, y) in enumerate(pts_[1:-1:2]):
            col = ["#2a52a8", "#b8282e", "#2f6b3a"][i % 3]
            vine.append(f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="1.5" ry=".8" fill="{col}" transform="rotate({(i * 47) % 180} {n(x)} {n(y)})"/>')
        for x, y in pts_[2:-1:4]:
            vine.append(f'<circle cx="{n(x)}" cy="{n(y)}" r=".9" fill="url(#gold)" stroke="#7a5a1a" stroke-width=".15"/>')
    art = body(scene, skip_full=False, fill=lambda c: adjust(c, .9, 0), stroke="#3a2412", sw=.6 / .68)
    out = ['<rect width="100" height="100" fill="#efe2c0"/>', vellum,
           '<rect x="3" y="3" width="94" height="94" fill="none" stroke="url(#gold)" stroke-width="1.8"/>',
           '<rect x="5" y="5" width="90" height="90" fill="none" stroke="#b8282e" stroke-width=".4"/>',
           "".join(vine),
           "".join(f'<circle cx="{x}" cy="{y}" r="2.4" fill="url(#gold)" stroke="#7a5a1a" stroke-width=".3"/><circle cx="{x}" cy="{y}" r=".9" fill="#2a52a8"/>'
                   for x in (4, 96) for y in (4, 96)),
           '<g clip-path="url(#arch)">',
           f'<g transform="translate(16 12) scale(.68 .74)">{art}</g>',
           '<rect width="100" height="100" fill="url(#diaper)" opacity=".35"/></g>',
           '<path d="M16 86V34Q16 15 50 12Q84 15 84 34V86Z" fill="none" stroke="url(#gold)" stroke-width="2"/>',
           '<path d="M16 86V34Q16 15 50 12Q84 15 84 34V86Z" fill="none" stroke="#b8282e" stroke-width=".4"/>']
    return defs, out


def st_clay(scene, rnd, smp):
    defs = ['<filter id="clay" x="-15%" y="-15%" width="130%" height="130%">'
            '<feGaussianBlur in="SourceGraphic" stdDeviation=".7" result="b"/>'
            '<feColorMatrix in="b" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 14 -6" result="g"/>'
            '<feGaussianBlur in="g" stdDeviation="1.3" result="gb"/>'
            '<feDiffuseLighting in="gb" surfaceScale="2.4" diffuseConstant="1.05" lighting-color="#fff" result="d"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting>'
            '<feComposite in="g" in2="d" operator="arithmetic" k1="1" result="lit"/>'
            '<feSpecularLighting in="gb" surfaceScale="2.4" specularConstant=".55" specularExponent="14" lighting-color="#fff" result="s"><feDistantLight azimuth="225" elevation="52"/></feSpecularLighting>'
            '<feComposite in="s" in2="g" operator="in" result="s2"/>'
            '<feComposite in="lit" in2="s2" operator="arithmetic" k2="1" k3=".6" result="out"/>'
            '<feDropShadow in="out" dx=".7" dy="1" stdDeviation=".7" flood-opacity=".45"/></filter>',
            '<filter id="clayline"><feDropShadow dx=".5" dy=".7" stdDeviation=".5" flood-opacity=".4"/></filter>',
            f'<radialGradient id="set" cx="45%" cy="35%" r="75%"><stop offset="0" stop-color="{adjust(scene["bg"], .7, .08)}"/>'
            f'<stop offset="1" stop-color="{adjust(scene["bg"], .7, -.12)}"/></radialGradient>']
    d2, prints = texture("thumb", 2.2, 2, 23, "#000000", "-.9", ".55", .22)
    defs.append(d2)
    parts = []
    for s in scene["shapes"]:
        if is_full(s):
            continue
        f = "clayline" if s[0] == "L" else "clay"
        parts.append(f'<g filter="url(#{f})">{shape_svg(s, fill=lambda c: adjust(c, .78, .03))}</g>')
    out = ['<rect width="100" height="100" fill="url(#set)"/>', "".join(parts), prints]
    return defs, out


def st_papercraft(scene, rnd, smp):
    defs = ['<filter id="torn" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="9" result="t"/>'
            '<feDisplacementMap in="SourceGraphic" in2="t" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="d"/>'
            '<feDropShadow in="d" dx=".55" dy=".75" stdDeviation=".45" flood-opacity=".5"/></filter>']
    d2, fiber = texture("fiber", .7, 3, 19, "#5a4a30", "-.8", ".38", .55)
    defs.append(d2)
    paper = lambda c: adjust(c, .8, .03)
    parts = [f'<g transform="rotate({n(rnd.uniform(-1.6, 1.6))} 50 50)" filter="url(#torn)">{shape_svg(s, fill=paper)}</g>'
             for s in scene["shapes"] if not is_full(s)]
    out = [f'<rect width="100" height="100" fill="{paper(scene["bg"])}"/>', "".join(parts), fiber]
    return defs, out


def st_comics(scene, rnd, smp):
    defs = []
    pats = {}

    def dots(c):
        c = adjust(c, 1.25)
        if lum(c) < .16 or lum(c) > .93:
            return c
        if c not in pats:
            k = len(pats)
            defs.append(f'<pattern id="d{k}" width="1.7" height="1.7" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">'
                        f'<rect width="1.7" height="1.7" fill="{adjust(c, 1, .16)}"/><circle cx=".85" cy=".85" r=".62" fill="{c}"/></pattern>')
            pats[c] = f"url(#d{k})"
        return pats[c]

    inner = (f'<rect width="100" height="100" fill="{dots(scene["bg"])}"/>' + body(scene, fill=dots, stroke="#111", sw=1.0))
    out = ['<rect width="100" height="100" fill="#f4efe2"/>',
           f'<g transform="translate(4 4) scale(.92)">{inner}<rect width="100" height="100" fill="none" stroke="#111" stroke-width="1.8"/></g>',
           '<path d="M4.9 4.9H40V13H4.9Z" fill="#ffe55a" stroke="#111" stroke-width=".6"/>',
           '<text x="7" y="10.6" font-family="Comic Sans MS,Chalkboard SE,Arial,sans-serif" font-weight="700" font-size="4.2" fill="#111">MEANWHILE…</text>']
    return defs, out


def st_poster(scene, rnd, smp):
    d1, grain = texture("pg", 1.4, 2, 27, "#3a2a10", "-.8", ".45", .4)
    ink = lambda c: adjust(c, .88, .01)
    defs = [d1, '<filter id="mis"><feOffset dx=".7" dy=".5"/></filter>']
    dark = "".join(shape_svg(s, fill="none", stroke="#1c1a2a", sw=.5) for s in solid_shapes(scene) if s[0] != "L")
    out = ['<rect width="100" height="100" fill="#efe6cf"/>',
           f'<g transform="translate(4.5 4.5) scale(.91)"><rect width="100" height="100" fill="{ink(scene["bg"])}"/>'
           f'{body(scene, fill=ink)}<g filter="url(#mis)" opacity=".55">{dark}</g></g>',
           grain, '<rect x="4.5" y="4.5" width="91" height="91" fill="none" stroke="#1c1a2a" stroke-width=".25" opacity=".4"/>']
    return defs, out


RENDERERS = {
    "stained-glass": st_stained_glass, "mosaic": st_mosaic, "embroidery": st_embroidery, "pixel": st_pixel, "lego": st_lego,
    "oil": st_oil, "charcoal": st_charcoal, "crayon": st_crayon, "cave": st_cave, "ikea": st_ikea, "blueprint": st_blueprint,
    "schematic": st_schematic, "ukiyo-e": st_ukiyo_e, "illuminated": st_illuminated, "clay": st_clay,
    "papercraft": st_papercraft, "comics": st_comics, "poster": st_poster,
}


SAMPLED = {"stained-glass", "mosaic", "embroidery", "pixel", "lego", "oil", "charcoal"}


def svg(style, scene, seed):
    """A scene may carry `coarse` shapes: a bolder version for styles that can't hold fine detail (tiles, stitches, pixels)."""
    rnd = random.Random(seed)
    if style in SAMPLED and scene.get("coarse"):
        scene = dict(scene, shapes=scene["coarse"])
    defs, out = RENDERERS[style](scene, rnd, Sampler(scene))
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" width="1024" height="1024">'
            + (f"<defs>{''.join(defs)}</defs>" if defs else "") + "".join(out) + "</svg>\n")
