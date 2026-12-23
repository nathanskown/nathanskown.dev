"""Draws assets/fonts/nskn-icons.ttf: the site's arrows and small symbols, as text glyphs.

Every arrow on the Light and Dark pages comes from this one set, so they all share a 24-unit box, a 1.7-unit line and
rounded ends. Pages keep writing plain → and ↗. Standard library only: python3 tools/make_icon_font.py"""
import math
import struct
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets" / "fonts" / "nskn-icons.ttf"
EM, BOX, LINE = 1000, 24, 1.7
SCALE = 1100 / BOX
ICONS = {
    0x2190: ["M21 12 3 12", "M10 5 3 12 10 19"],
    0x2191: ["M12 21 12 3", "M5 10 12 3 19 10"],
    0x2192: ["M3 12 21 12", "M14 5 21 12 14 19"],
    0x2193: ["M12 3 12 21", "M5 14 12 21 19 14"],
    0x2197: ["M5 19 19 5", "M6 5 19 5 19 18"],
    0x2399: ["M7 9 7 3 17 3 17 9", "M7 17 4 17 4 9 20 9 20 17 17 17", "M7 14 17 14 17 21 7 21 7 14"],
    0x2699: ["M4 8 12 8", "M18 8 20 8", "M4 16 6 16", "M12 16 20 16", "O15 8 2.6", "O9 16 2.6"],
    0x2715: ["M5 5 19 19", "M19 5 5 19"],
}


def capsule(a, b, r=LINE / 2, n=6):
    """One line segment with round ends, clockwise."""
    t = math.atan2(b[1] - a[1], b[0] - a[0])
    pts = [(b[0] + r * math.cos(t + math.pi / 2 - math.pi * i / n), b[1] + r * math.sin(t + math.pi / 2 - math.pi * i / n)) for i in range(n + 1)]
    return pts + [(a[0] + r * math.cos(t - math.pi / 2 - math.pi * i / n), a[1] + r * math.sin(t - math.pi / 2 - math.pi * i / n)) for i in range(n + 1)]


def contours(strokes):
    out = []
    for s in strokes:
        v = [float(x) for x in s[1:].split()]
        if s[0] == "O":
            for r, way in ((v[2] + LINE / 2, -1), (v[2] - LINE / 2, 1)):
                out.append([(v[0] + r * math.cos(way * math.tau * i / 20), 24 - v[1] + r * math.sin(way * math.tau * i / 20)) for i in range(20)])
        else:
            p = [(v[i], 24 - v[i + 1]) for i in range(0, len(v), 2)]   # y points up in a font
            out += [capsule(p[i], p[i + 1]) for i in range(len(p) - 1)]
    # centre the box on the middle of a capital letter
    return [[(round((x - 1.2) * SCALE), round((y - 12) * SCALE + 350)) for x, y in c] for c in out]


def glyph(cs):
    xs, ys = [x for c in cs for x, _ in c], [y for c in cs for _, y in c]
    box = (min(xs), min(ys), max(xs), max(ys))
    ends, n = [], -1
    for c in cs:
        n += len(c)
        ends.append(n)
    pts = [p for c in cs for p in c]
    flags = bytes([0x41] + [1] * (len(pts) - 1))   # on-curve; the first says that strokes overlap
    dx = [b - a for a, b in zip([0] + [p[0] for p in pts], [p[0] for p in pts])]
    dy = [b - a for a, b in zip([0] + [p[1] for p in pts], [p[1] for p in pts])]
    data = struct.pack(">hhhhh", len(cs), *box) + struct.pack(f">{len(ends)}H", *ends) + struct.pack(">H", 0) + flags
    data += struct.pack(f">{len(dx)}h", *dx) + struct.pack(f">{len(dy)}h", *dy)
    return data + b"\0" * (-len(data) % 4), box, len(pts), len(cs)


def main():
    codes = sorted(ICONS)
    made = [glyph(contours(ICONS[c])) for c in codes]
    adv = round((BOX - 2.4) * SCALE)
    glyf, loca = b"", [0, 0]                       # glyph 0 (.notdef) is empty
    for data, *_ in made:
        glyf += data
        loca.append(len(glyf))
    boxes = [m[1] for m in made]
    bb = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    count = len(codes) + 1
    segs = [(c, c, (i + 1 - c) & 0xFFFF) for i, c in enumerate(codes)] + [(0xFFFF, 0xFFFF, 1)]
    k = len(segs)
    power = 2 ** int(math.log2(k))
    sub = struct.pack(">HHHH", 2 * k, 2 * power, int(math.log2(power)), 2 * k - 2 * power)
    sub += struct.pack(f">{k}H", *[s[1] for s in segs]) + b"\0\0" + struct.pack(f">{k}H", *[s[0] for s in segs])
    sub += struct.pack(f">{k}H", *[s[2] for s in segs]) + b"\0\0" * k
    cmap = struct.pack(">HHHHL", 0, 1, 3, 1, 12) + struct.pack(">HHH", 4, len(sub) + 6, 0) + sub
    names = [(1, "NSKN Icons"), (2, "Regular"), (3, "NSKN Icons 1"), (4, "NSKN Icons"), (5, "Version 1.0"), (6, "NSKNIcons")]
    text, recs = b"", b""
    for i, s in names:
        e = s.encode("utf-16-be")
        recs += struct.pack(">HHHHHH", 3, 1, 0x409, i, len(e), len(text))
        text += e
    tables = {
        b"OS/2": struct.pack(">HhHHHhhhhhhhhhhh10sLLLL4sHHHhhhHHLLhhHHH", 4, adv, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0, b"\0" * 10,
                             0, 0, 0, 0, b"NSKN", 0x40, codes[0], codes[-1], 800, -200, 0, 900, 250, 1, 0, 500, 700, 0, 32, 1),
        b"cmap": cmap, b"glyf": glyf,
        b"head": struct.pack(">LLLLHHqqhhhhHHhhh", 0x10000, 0x10000, 0, 0x5F0F3CF5, 0xB, EM, 0, 0, *bb, 0, 8, 2, 1, 0),
        b"hhea": struct.pack(">LhhhHhhhhhhhhhhhH", 0x10000, 800, -200, 0, adv, bb[0], 0, bb[2], 1, 0, 0, 0, 0, 0, 0, 0, count),
        b"hmtx": struct.pack(">Hh", adv, 0) + b"".join(struct.pack(">Hh", adv, b[0]) for b in boxes),
        b"loca": struct.pack(f">{len(loca)}L", *loca),
        b"maxp": struct.pack(">LHHHHHHHHHHHHHH", 0x10000, count, max(m[2] for m in made), max(m[3] for m in made), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
        b"name": struct.pack(">HHH", 0, len(names), 6 + len(recs)) + recs + text,
        b"post": struct.pack(">LLhhLLLLL", 0x30000, 0, -100, 50, 0, 0, 0, 0, 0),
    }
    total = lambda b: sum(struct.unpack(f">{len(b) // 4}L", b)) & 0xFFFFFFFF  # noqa: E731
    pad = lambda b: b + b"\0" * (-len(b) % 4)  # noqa: E731
    p2 = 2 ** int(math.log2(len(tables)))
    head = struct.pack(">LHHHH", 0x10000, len(tables), p2 * 16, int(math.log2(p2)), len(tables) * 16 - p2 * 16)
    at, dirs, body, head_at = 12 + 16 * len(tables), b"", b"", 0
    for tag, data in tables.items():
        if tag == b"head":
            head_at = at + len(body)
        dirs += tag + struct.pack(">LLL", total(pad(data)), at + len(body), len(data))
        body += pad(data)
    font = head + dirs + body
    font = font[:head_at + 8] + struct.pack(">L", (0xB1B0AFBA - total(font)) & 0xFFFFFFFF) + font[head_at + 12:]
    OUT.write_bytes(font)
    print("wrote", OUT.name, len(font), "bytes")


if __name__ == "__main__":
    main()
