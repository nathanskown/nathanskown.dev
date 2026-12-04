"""Redrawn: the 50 puzzles, the guess catalog and the schedule (the source for wip/redrawn/data/).

Each scene is a simple original diagram of a cover's big shapes on a 100 x 100 grid, built from five primitives:
  R(x, y, w, h, color)        rectangle
  C(cx, cy, r, color)         circle
  E(cx, cy, rx, ry, color)    ellipse
  P([(x, y), ...], color)     polygon
  L([(x, y), ...], width, color)  line or polyline
plus two smooth helpers that turn into those: B(points, color) a rounded blob, SL(points, width, color) a curved stroke.
These are placeholders for testing, not the art. They are not traced, cropped or filtered from any official sleeve:
every shape below was written by hand from a one-sentence description of the layout.

`scene` text is what the alt text describes mid-game. It must never name the album, the artist, or a famous
person or place that would give the answer away.
"""

def R(x, y, w, h, c): return ("R", x, y, w, h, c)
def C(cx, cy, r, c): return ("C", cx, cy, r, c)
def E(cx, cy, rx, ry, c): return ("E", cx, cy, rx, ry, c)
def P(pts, c): return ("P", pts, c)
def L(pts, w, c): return ("L", pts, w, c)


def spline(p, k=7, closed=True):
    """A smooth curve through the given points (Catmull-Rom), as many short straight steps."""
    m = len(p)
    out = []
    for i in range(m if closed else m - 1):
        p0 = p[(i - 1) % m] if closed or i > 0 else p[i]
        p1, p2 = p[i], p[(i + 1) % m]
        p3 = p[(i + 2) % m] if closed or i + 2 < m else p2
        for j in range(k):
            t = j / k
            t2, t3 = t * t, t * t * t
            out.append(tuple(.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
                             for a, b, c, d in zip(p0, p1, p2, p3)))
    if not closed:
        out.append(p[-1])
    return out


def B(pts, c): return P(spline(pts), c)                    # smooth closed blob through the points
def SL(pts, w, c): return L(spline(pts, closed=False), w, c)  # smooth open stroke through the points


def ribbon(center, widths, c, k=6):
    """A tapered band along a smooth center line; widths are sampled evenly from end to end."""
    line = spline(center, k, closed=False)
    m = len(line)
    left, right = [], []
    for i, (x, y) in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(m - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = (dx * dx + dy * dy) ** .5 or 1
        t = i / (m - 1) * (len(widths) - 1)
        j = min(int(t), len(widths) - 2)
        w = widths[j] + (widths[j + 1] - widths[j]) * (t - j)
        left.append((x - dy / ln * w / 2, y + dx / ln * w / 2))
        right.append((x + dy / ln * w / 2, y - dx / ln * w / 2))
    return P(left + right[::-1], c)


SKIN = ["#e8c3a0", "#c68a5e", "#8d5a3b", "#f1d2b6", "#a86f48"]


def fig(x, y, h, body, legs=None, head="#e8c3a0", hair=None, step=0.0, shoes="#1b1b1b", hair_len=0, beard=None, face=1):
    """A standing figure whose feet are at (x, y), h tall. step spreads the legs (walking); face -1 looks left."""
    legs = legs or body
    s = h / 100
    out = []
    for side in (-1, 1):
        st = step * side
        hx, fx = x + side * 4.6 * s, x + side * 4 * s + st * s
        out.append(L([(hx, y - 47 * s), ((hx + fx) / 2 + st * s * .1, y - 24 * s), (fx, y - 3 * s)], 8.4 * s, legs))
        out.append(E(fx + face * 2 * s, y - 2.2 * s, 5.4 * s, 2.6 * s, shoes))
    if hair and hair_len:
        out.append(B([(x - 9.6 * s, y - 94 * s), (x + 9.6 * s, y - 94 * s), (x + 10.4 * s, y - (92 - hair_len) * s), (x - 10.4 * s, y - (92 - hair_len) * s)], hair))
    out.append(B([(x - 13 * s, y - 75 * s), (x, y - 78 * s), (x + 13 * s, y - 75 * s), (x + 12 * s, y - 60 * s), (x + 11 * s, y - 44 * s),
                  (x, y - 42 * s), (x - 11 * s, y - 44 * s), (x - 12 * s, y - 60 * s)], body))
    for side in (-1, 1):
        sw = -step * side * .55
        hand = (x + side * 15.5 * s + sw * s, y - 45 * s)
        out.append(L([(x + side * 12 * s, y - 73 * s), (x + side * 15.5 * s + sw * .5 * s, y - 59 * s), hand], 6 * s, body))
        out.append(C(hand[0], hand[1] + 1.5 * s, 3 * s, head))
    out.append(R(x - 3.2 * s, y - 85 * s, 6.4 * s, 9 * s, head))
    out.append(E(x + face * .8 * s, y - 90 * s, 8 * s, 9.6 * s, head))
    if beard:
        out.append(B([(x - 7.8 * s, y - 88 * s), (x - 4 * s, y - 86.4 * s), (x + 4 * s, y - 86.4 * s), (x + 7.8 * s, y - 88 * s), (x + 6 * s, y - 82 * s),
                      (x, y - 79 * s), (x - 6 * s, y - 82 * s)], beard))
    if hair:
        out.append(B([(x - 8.8 * s, y - 89 * s), (x - 8.4 * s, y - 97 * s), (x, y - 101.2 * s), (x + 8.4 * s, y - 97 * s), (x + 8.8 * s, y - 89 * s),
                      (x + 6.4 * s, y - 95.6 * s), (x - 6.4 * s, y - 95.6 * s)], hair))
    if face and h >= 30:
        for ex in (-3, 3):
            out.append(C(x + (ex + face * 1.2) * s, y - 91.5 * s, .95 * s, "#2a1c14"))
    return out


def scenes():
    S = {}

    stripes = [P([(18 + i * 9.2, 71), (22.6 + i * 9.2, 71), (24 + i * 9.8, 91), (18.6 + i * 9.8, 91)], "#efefe9") for i in range(8)]
    S["abbey-road"] = dict(bg="#b9cfdc", scene="Four people walk in single file across a striped road crossing on a leafy street, a white car parked on the far side at the left.",
        shapes=[R(0, 0, 100, 50, "#b9cfdc"), R(30, 38, 40, 12, "#c9c2b2"), R(36, 34, 12, 6, "#bdb4a2"),
                R(0, 50, 100, 50, "#6f6f6c"), P([(0, 50), (40, 50), (0, 62)], "#a9a49a"), P([(60, 50), (100, 50), (100, 60)], "#a9a49a"),
                R(14, 22, 2.2, 32, "#4a3b2a"), *[C(cx, cy, r, "#4c7339") for cx, cy, r in ((4, 12, 12), (18, 8, 11), (28, 18, 10), (10, 28, 11), (24, 30, 9))],
                *[C(cx, cy, r, "#5d8946") for cx, cy, r in ((10, 12, 6), (22, 16, 5.5), (16, 26, 5))],
                R(86, 22, 2.2, 32, "#4a3b2a"), *[C(cx, cy, r, "#43692f") for cx, cy, r in ((96, 10, 12), (82, 8, 10), (72, 20, 9), (88, 28, 11), (76, 32, 8))],
                *[C(cx, cy, r, "#578640") for cx, cy, r in ((90, 14, 6), (78, 20, 5), (86, 26, 5))],
                L([(76, 52), (76, 24)], .9, "#2b2b2b"), C(76, 23, 1.4, "#e8e2c8"),
                B([(4, 60), (6, 54.5), (12, 52.4), (19, 54.5), (22, 60)], "#f2f1ea"), R(3, 58, 20, 4, "#f2f1ea"),
                B([(8, 55.8), (12, 53.6), (16, 55.8), (12, 57)], "#a9c2d2"), C(7.5, 62, 2.3, "#1e1e1e"), C(18, 62, 2.3, "#1e1e1e"),
                B([(80, 57), (82, 53), (90, 52), (95, 55), (96, 58), (80, 58.5)], "#2a2a2c"), C(83, 58.6, 1.5, "#111"), C(93, 58.6, 1.5, "#111"),
                *stripes,
                *fig(24, 88, 38, "#f4f4ef", hair="#7a5634", hair_len=12, beard="#7a5634", step=7, shoes="#f4f4ef", face=-1),
                *fig(42, 88, 37, "#1d1d1f", hair="#3b2716", beard="#3b2716", step=-6, face=-1),
                *fig(59, 88, 38, "#55575b", hair="#2a1a10", step=6, shoes="#e8c3a0", face=-1),
                *fig(77, 88, 38, "#3f5d84", legs="#2f4a6e", hair="#2a1a10", hair_len=10, beard="#2a1a10", step=-7, face=-1)])

    crowd = []
    hats = ["#2a2a2a", "#7a5a3a", None, "#c9b27a", None, "#3a3a5a", None, "#8a2a2a"]
    coats = ["#3a3a44", "#6a4a3a", "#2a4a6a", "#7a7a6a", "#5a2a2a", "#2f3f2f", "#8a7a5a", "#444"]
    for row, (y, sc) in enumerate(((13, 6.2), (21, 6.6), (29.5, 7), (38, 7.4))):
        for i in range(12 - row):
            x = 4 + i * (92 / (11 - row)) + (row % 2) * 2.5
            k = (i * 5 + row * 3) % 8
            crowd += [B([(x - sc * .9, y + sc * 1.4), (x, y + sc * .7), (x + sc * .9, y + sc * 1.4), (x + sc, y + sc * 2.2), (x - sc, y + sc * 2.2)], coats[k]),
                      E(x, y, sc * .5, sc * .62, SKIN[(i + row * 2) % 5])]
            if hats[k]:
                crowd.append(P([(x - sc * .62, y - sc * .3), (x + sc * .62, y - sc * .3), (x + sc * .4, y - sc * .95), (x - sc * .4, y - sc * .95)], hats[k]))
            else:
                crowd.append(E(x, y - sc * .45, sc * .52, sc * .28, ["#3a2a1a", "#c9a24a", "#6a3a1a"][(i + row) % 3]))
    uniforms = [(34, "#f0c419", "#2f6fd1"), (45, "#e98bb3", "#f0c419"), (56, "#2f6fd1", "#e8562a"), (67, "#e8562a", "#f0c419")]
    band = []
    for x, coat, trim in uniforms:
        band += fig(x, 80, 36, coat, hair="#3a2414", hair_len=4)
        band += [E(x - 4.2, 80 - 27, 2.2, 1.1, trim), E(x + 4.2, 80 - 27, 2.2, 1.1, trim), R(x - .5, 80 - 27, 1, 10, trim),
                 E(x, 80 - 30.6, 2.2, .7, "#3a2414")]
    S["sgt-pepper"] = dict(bg="#6fa7d8", scene="A packed crowd of cut-out faces, some in hats, fills the top under a blue sky. In front, four figures in bright satin uniforms with mustaches stand behind a big painted drum, with somber dark-suited figures to the left and a bed of red and yellow flowers below.",
        shapes=[R(0, 0, 100, 100, "#6fa7d8"), R(0, 0, 100, 8, "#8fbde4"), *crowd,
                *[s_ for x in (8, 15, 22) for s_ in fig(x, 80, 34, "#262628", head="#d9cbb8", hair="#2a1a10")],
                *band,
                C(51, 77, 13.5, "#b8282e"), C(51, 77, 12.4, "#f3e7c9"), C(51, 77, 9, "#e8c33a"), C(51, 77, 7.6, "#f3e7c9"),
                B([(51, 73), (55, 71.5), (56.5, 75), (51, 81), (45.5, 75), (47, 71.5)], "#b8282e"),
                R(0, 86, 100, 14, "#3a7a2e"),
                *[C(5 + i * 5.6, 89.5 + (i % 2) * 1.2, 1.9, "#d8262e") for i in range(17)],
                *[C(7.8 + i * 5.6, 95 - (i % 2) * 1.2, 1.7, "#f2c12e") for i in range(16)],
                *[P([(x, 86), (x - 4, 64), (x - 1, 70), (x, 58), (x + 1, 70), (x + 4, 64)], "#2f6a2a") for x in (4, 96)]])

    speck = [(40, 60), (47, 51), (53, 44), (44, 57.5), (58, 37), (36, 67), (61, 33.5), (50, 48)]
    S["velvet-underground-nico"] = dict(bg="#f7f4ec", scene="A single ripe yellow banana, flecked with small brown spots, leans diagonally on a plain white field, its stem at the top right. A small scrawled signature sits low on the right.",
        shapes=[R(0, 0, 100, 100, "#f7f4ec"),
                ribbon([(31, 80), (35, 67), (42, 54), (52, 41), (62, 30), (70, 21)], [3, 10, 12, 11, 8, 4], "#f2cf2e"),
                ribbon([(33, 78), (37, 66), (44, 53), (54, 40), (63, 30), (69, 22.5)], [1.5, 4, 4.6, 4.2, 3, 1.4], "#e0b21e"),
                L([(32, 79), (38, 64), (46, 51), (57, 37), (68, 23)], .55, "#b88f16"),
                *[E(x, y, .8, .55, "#7a4f1c") for x, y in speck],
                ribbon([(69.5, 21.5), (73, 16.5), (75.5, 12.5)], [3.6, 2.6, 2.4], "#7a5a24"), R(74.2, 10.6, 3, 2.8, "#4a3214"),
                P([(29.5, 79.5), (32.5, 82.5), (30.5, 84), (28, 81.5)], "#4a3214"),
                SL([(76, 86), (78, 83), (80, 87), (82, 83.5), (85, 86.5), (89, 84)], .5, "#1c1c1c"),
                SL([(77, 16), (80, 15.5), (84, 16.2)], .35, "#6a6a6a")])

    fan = ["#e0412b", "#f28c28", "#f2d22e", "#4caf50", "#2f7bd8", "#7b4fc4"]
    fan = ["#e0412b", "#f28c28", "#f2d22e", "#4caf50", "#2f7bd8", "#7b4fc4"]
    S["dark-side-of-the-moon"] = dict(bg="#050505", scene="A triangle sits on a black field. A thin white line comes in from the left and leaves the triangle as a fan of six colored bands.",
        shapes=[R(0, 0, 100, 100, "#050505"), L([(0, 62), (40.5, 50.5)], 1.5, "#f2f2f2"),
                P([(40.5, 50.5), (58.5, 45.5), (58.5, 52.5)], "#1d1d1d"),
                *[P([(58.5, 45.6 + i * 1.15), (100, 38 + i * 5.2), (100, 43.2 + i * 5.2), (58.5, 46.75 + i * 1.15)], c) for i, c in enumerate(fan)],
                L([(50, 27), (72, 67), (28, 67), (50, 27)], 1.6, "#d4d4d4")])

    paper = [R(x, 0, 4, 100, "#c6b993" if (x // 4) % 2 else "#cfc3a0") for x in range(0, 100, 4)]
    S["led-zeppelin-iv"] = dict(bg="#cbbf9c", scene="An old framed painting hangs on a wall of faded, striped wallpaper that is peeling away in patches. In the painting, a bent old man with a white beard carries a big bundle of sticks on his back, leaning on a stick.",
        shapes=[R(0, 0, 100, 100, "#cbbf9c"), *paper,
                B([(0, 62), (12, 58), (20, 66), (16, 80), (6, 86), (0, 84)], "#e4dccb"), B([(82, 4), (96, 2), (100, 14), (92, 22), (80, 16)], "#e4dccb"),
                B([(70, 80), (84, 76), (94, 86), (84, 96), (72, 92)], "#a99a72"), B([(2, 14), (10, 10), (14, 20), (6, 26)], "#a99a72"),
                R(24, 14, 52, 62, "#5c4220"), R(26.5, 16.5, 47, 57, "#a88444"), R(28.5, 18.5, 43, 53, "#5c4220"),
                R(30, 20, 40, 50, "#d2cdb0"), B([(30, 50), (42, 44), (56, 48), (70, 44), (70, 70), (30, 70)], "#8a8a5a"), R(30, 60, 40, 10, "#6f6a44"),
                ribbon([(44, 41), (56, 31), (66, 24)], [6, 7, 5], "#7a5a30"), *[L([(43 + d, 42 - d * .3), (66 + d * .3, 23 + d * .6)], .45, "#4a3418") for d in (-1.5, 0, 1.5)],
                B([(46, 66), (45, 54), (47, 44), (53, 40), (58, 44), (56, 54), (57, 66)], "#4e4a34"),
                C(48, 40.5, 3.4, "#d8b898"), B([(45, 41), (51, 41), (50, 47), (47, 48)], "#efefe8"), P([(44, 38.6), (52, 38.6), (49, 35), (46, 35)], "#3a3022"),
                L([(43, 50), (41, 67)], .9, "#3a2a18"), L([(56, 52), (60, 52)], 2, "#4e4a34"),
                E(48, 67, 2.6, 1, "#2a2218"), E(55, 67, 2.6, 1, "#2a2218")])

    script = [SL([(8 + i * 10, 13), (10 + i * 10, 6), (13 + i * 10, 9), (11 + i * 10, 15), (15 + i * 10, 12), (17 + i * 10, 7)], 1.1, "#1c1c1c") for i in range(8)]
    S["rumours"] = dict(bg="#efece6", scene="On a pale field a very tall man in a dark waistcoat and pale leggings stands beside a woman in a flowing black dress, who leans on him with one knee raised. Curly lettering runs across the top.",
        shapes=[R(0, 0, 100, 100, "#efece6"), *script, SL([(70, 93), (73, 88), (76, 92), (80, 89), (84, 92), (88, 89)], .9, "#1c1c1c"),
                *fig(36, 97, 88, "#ebe5d8", legs="#e6e0d2", hair="#5a3e26", hair_len=8, beard="#5a3e26", shoes="#2a2420"),
                B([(26.5, 32), (36, 30.5), (45.5, 32), (44.5, 54), (36, 58), (27.5, 54)], "#2e2a28"),
                B([(29, 52), (43, 52), (44, 64), (36, 66), (28, 64)], "#3a3330"),
                L([(36, 64), (36, 72)], .35, "#3b2a1a"), C(34.8, 73.5, 1.7, "#8a5a2e"), C(37.4, 74.5, 1.7, "#8a5a2e"),
                B([(58, 38), (66, 36), (70, 48), (82, 90), (64, 94), (50, 92), (54, 66)], "#141414"),
                B([(50, 62), (60, 58), (66, 64), (48, 74), (40, 72)], "#1d1d1d"),
                L([(48, 72), (38, 70), (40, 86)], 3.2, "#efd8c4"), E(40.5, 87.5, 2.6, 1.3, "#1c1c1c"),
                L([(59, 42), (50, 38), (44, 34)], 2.8, "#efd8c4"), C(43.5, 33.8, 1.8, "#efd8c4"),
                B([(57, 22), (66, 20), (70, 30), (68, 44), (58, 44), (55, 32)], "#e0c27a"),
                E(62.5, 29, 4.8, 6, "#efd8c4"), B([(57.5, 25), (62, 20.5), (67.5, 24), (66, 27), (59, 27)], "#e8cc88")])

    bolt = [(36, 21), (52, 40), (45, 42), (62, 62), (53, 62), (66, 84), (41, 56), (49, 56), (31, 36), (41, 34)]
    S["aladdin-sane"] = dict(bg="#f2f1ee", scene="A pale face with closed eyes and a red-orange mullet, bare shoulders below. A red lightning bolt edged in blue cuts down across the face, and a single clear teardrop rests on the collarbone.",
        shapes=[R(0, 0, 100, 100, "#f2f1ee"),
                B([(24, 40), (28, 16), (50, 8), (72, 16), (76, 40), (78, 62), (70, 74), (30, 74), (22, 62)], "#d9541e"),
                B([(8, 100), (14, 86), (36, 80), (64, 80), (86, 86), (92, 100)], "#f1d6c6"), R(42, 70, 16, 14, "#ecc9b5"),
                E(50, 50, 18, 24, "#f3dccd"),
                B([(30, 34), (36, 18), (50, 13), (64, 18), (70, 34), (64, 26), (52, 22), (38, 26)], "#e36a2c"),
                SL([(37, 44), (41, 42.6), (45, 44)], .7, "#a8705a"), SL([(55, 44), (59, 42.6), (63, 44)], .7, "#a8705a"),
                SL([(37, 49), (41, 50.6), (45, 49)], .8, "#5a3a30"), SL([(55, 49), (59, 50.6), (63, 49)], .8, "#5a3a30"),
                SL([(50, 50), (49, 58), (51.5, 60)], .6, "#c99a86"), B([(44, 66), (50, 64.6), (56, 66), (50, 68.6)], "#c76a6a"),
                P([(x + 1.6 * (1 if i < 5 else -1), y) for i, (x, y) in enumerate(bolt)], "#2b6fb3"), P(bolt, "#d8262e"),
                E(57, 90, 1.6, 2.4, "#cfe3ec"), C(56.6, 89, .6, "#ffffff")])

    S["goodbye-yellow-brick-road"] = dict(bg="#3f7cc4", scene="A figure in tall platform boots steps out of a poster on a wall, onto a glowing yellow road that runs away into the distance.",
        shapes=[R(0, 0, 100, 100, "#3f7cc4"), R(0, 60, 100, 40, "#2a4a2a"), P([(36, 100), (64, 100), (54, 60), (46, 60)], "#f2cc2e"),
                R(8, 18, 34, 46, "#e8e2cf"), R(10, 20, 30, 42, "#7ab0e0"), *fig(26, 72, 46, "#f0f0f0", legs="#d8262e", hair="#7a4a22"),
                R(20, 68, 5, 6, "#d8262e"), R(27, 68, 5, 6, "#d8262e"), C(80, 20, 8, "#f6e9a0")])

    S["breakfast-in-america"] = dict(bg="#e9873a", scene="A smiling waitress in a white uniform holds a glass of orange juice high like a torch, in front of a skyline made of small boxes and bottles, under an orange sky.",
        shapes=[R(0, 0, 100, 100, "#e9873a"), *[R(4 + i * 10, 64 - (i * 7) % 18, 8, 40, c) for i, c in enumerate(["#d9d4c8", "#b9b2a4", "#c9c2b2", "#e0dbd0", "#aaa398", "#d4cdbe", "#bfb8aa", "#cfc8b9", "#b0a999", "#dcd6c9"])],
                R(0, 88, 100, 12, "#5a4d44"), *fig(50, 92, 62, "#f6f4ef", hair="#d8a040"),
                L([(57, 52), (64, 26)], 5, "#efd2b4"), R(60, 16, 8, 11, "#f28c28"), R(40, 52, 7, 9, "#7aa0c8")])

    pink = [R(2, 8, 9, 12, "#f19ac0"), C(6.5, 30, 5, "#f19ac0"), C(6.5, 30, 2.2, "#121212"), R(2, 39, 9, 12, "#f19ac0"), R(4.5, 41.5, 4, 7, "#121212"),
            B([(2, 54), (8, 54), (11, 59), (8, 65), (2, 65)], "#f19ac0"), C(6.5, 74, 5, "#f19ac0"), C(6.5, 74, 2.2, "#121212"), R(2, 83, 9, 10, "#f19ac0")]
    green = [R(16 + i * 11.5, 88, 9.5, 10, "#62b562") for i in range(7)] + [R(18.5 + i * 11.5, 90.5, 4.5, 5, "#121212") for i in (1, 4)]
    S["london-calling"] = dict(bg="#121212", scene="A grainy black-and-white shot of a figure on a dark stage, bent double and swinging a bass guitar down onto the floor by its neck. Pink block lettering runs down the left edge and green lettering across the bottom.",
        shapes=[R(0, 0, 100, 100, "#121212"), E(64, 18, 30, 16, "#262626"), E(62, 20, 14, 8, "#353535"), R(13, 78, 87, 9, "#2c2c2c"),
                L([(66, 50), (72, 64), (78, 80)], 6.4, "#3c3c3c"), L([(60, 52), (60, 66), (58, 80)], 6.4, "#4a4a4a"),
                E(79, 81, 4.4, 1.8, "#0c0c0c"), E(57, 81, 4.4, 1.8, "#0c0c0c"),
                B([(56, 54), (54, 42), (48, 34), (40, 32), (36, 38), (44, 44), (52, 54), (68, 56), (70, 46), (62, 36)], "#d6d6d6"),
                B([(58, 34), (66, 36), (71, 48), (68, 56), (56, 56), (52, 44)], "#c8c8c8"),
                E(38, 42, 5, 5.6, "#a8a8a8"), B([(32, 40), (34, 35), (40, 33), (44, 36), (43, 40), (38, 38)], "#1a1a1a"),
                L([(50, 40), (42, 50), (34, 58)], 4, "#d6d6d6"), L([(56, 42), (46, 54), (37, 61)], 4, "#c0c0c0"), C(34.5, 59, 2.4, "#a8a8a8"), C(37, 61.5, 2.4, "#a8a8a8"),
                L([(38, 58), (20, 74)], 2.2, "#e8e8e8"), R(31, 55, 4, 2.6, "#e8e8e8"),
                B([(10, 76), (14, 70), (19, 71), (22, 68), (26, 72), (25, 78), (28, 84), (20, 88), (12, 86), (8, 82)], "#efefef"),
                B([(14, 78), (20, 76), (22, 82), (16, 84)], "#bdbdbd"), L([(16, 74), (24, 82)], .5, "#555"),
                L([(26, 64), (30, 70)], .6, "#6a6a6a"), L([(22, 66), (25, 72)], .6, "#6a6a6a"), L([(30, 60), (34, 66)], .6, "#6a6a6a"),
                *pink, *green])

    S["tapestry"] = dict(bg="#3a2a1e", scene="In a dim, wood-toned room a woman with long curly hair sits barefoot on a window seat in a gray sweater and jeans, a small woven piece in her lap. Bright window light pours in at the upper right, and a big gray tabby cat sits on the cushion in the foreground.",
        shapes=[R(0, 0, 100, 100, "#3a2a1e"), R(54, 0, 46, 64, "#e6dcc0"), E(78, 28, 22, 30, "#f6f0dc"),
                *[L([(x, 0), (x, 64)], 1.4, "#4a3626") for x in (66, 78, 90)], *[L([(54, y), (100, y)], 1.4, "#4a3626") for y in (21, 42)],
                L([(54, 0), (54, 64)], 2.4, "#2a1c12"), R(0, 0, 54, 64, "#4a3828"), R(0, 76, 100, 24, "#22180f"),
                R(20, 62, 80, 14, "#5e4834"), R(20, 62, 80, 3, "#7a5e44"),
                SL([(6, 8), (10, 6), (14, 8), (18, 6), (22, 8)], .5, "#cdbb9c"), SL([(26, 8), (30, 6), (34, 8), (38, 6)], .5, "#cdbb9c"),
                B([(36, 24), (40, 14), (48, 11), (56, 15), (58, 26), (58, 44), (52, 46), (50, 28), (44, 28), (42, 46), (36, 44)], "#5a3a22"),
                E(47.5, 26, 5, 6.4, "#e2bc98"), C(45.6, 26, .6, "#3a2414"), C(49.6, 26, .6, "#3a2414"),
                B([(38, 40), (47, 36), (56, 40), (59, 54), (56, 64), (40, 64), (36, 54)], "#8c8a84"),
                L([(42, 62), (34, 54), (28, 66)], 6, "#5a6a88"), L([(52, 62), (44, 56), (36, 68)], 6, "#4e5e7c"),
                E(27, 68, 3, 1.8, "#e2bc98"), E(35, 70, 3, 1.8, "#e2bc98"),
                R(41, 55, 15, 8, "#b85a3a"), *[R(41, 56 + k * 2, 15, .8, c) for k, c in enumerate(("#e0b24a", "#4a7a5a", "#3a4a7a"))],
                L([(56, 46), (54, 56)], 4, "#8c8a84"), C(53.5, 57, 2, "#e2bc98"),
                E(76, 70, 13, 8, "#6c6862"), C(87, 62, 5.4, "#6c6862"), P([(83, 58.5), (84, 53.5), (87, 57.5)], "#6c6862"), P([(88, 57.5), (91, 53.5), (91.5, 59)], "#6c6862"),
                *[SL([(68 + k * 4, 64), (69 + k * 4, 70), (68 + k * 4, 76)], .9, "#3e3a36") for k in range(4)],
                C(85.4, 62, .8, "#d8c84a"), C(89, 62, .8, "#d8c84a"), SL([(64, 74), (58, 76), (56, 72)], 2, "#6c6862")])

    import math as _m

    def pulses(rows, gap, width, depth):
        out = []
        for i in range(rows):
            y = 21 + i * gap
            pts = []
            for k in range(49):
                x = 27 + k
                env = _m.exp(-((x - 50) / 8.5) ** 2)
                wob = (_m.sin(x * .9 + i * 1.7) + _m.sin(x * 2.3 + i * .6) * .6 + _m.sin(x * .37 + i * 2.9) * .8)
                peak = 9 * _m.exp(-((x - (46 + (i * 7) % 9)) / 1.6) ** 2) * (0.5 + 0.5 * _m.sin(i * 1.3))
                pts.append((x, y - env * (3.2 + abs(wob) * 2.4 + peak) * depth - abs(_m.sin(x * 1.7 + i)) * .25))
            out.append(P(pts + [(75, y + 3), (27, y + 3)], "#050505"))
            out.append(L(pts, width, "#efefef"))
        return out

    S["unknown-pleasures"] = dict(bg="#050505", scene="About forty thin white lines are stacked tightly on a black field. Each is flat at the edges and rises into jagged, overlapping peaks in the middle, like a mountain range.",
        shapes=[R(0, 0, 100, 100, "#050505"), *pulses(36, 1.62, .42, 1)],
        coarse=[R(0, 0, 100, 100, "#050505"), *pulses(13, 4.5, 1.5, 1.6)])

    stripes = [L([(x, 50.5), (x + 1, 55.5)], .9, "#2a1a10") for x in (71, 74, 77, 80)]
    S["thriller"] = dict(bg="#0b0b0d", scene="On a black backdrop a young man in a bright white suit reclines across the whole frame, legs stretched off to the left, a dark shirt open at the neck, one arm resting across his waist. Gold script lettering floats at the top left.",
        shapes=[R(0, 0, 100, 100, "#0b0b0d"), E(80, 18, 34, 26, "#25252a"),
                SL([(8, 14), (12, 8), (15, 15), (19, 9), (22, 15), (26, 9), (29, 15), (33, 10)], 1.1, "#d9b25a"),
                SL([(16, 24), (20, 19), (24, 25), (28, 20), (32, 25), (36, 20), (40, 24)], 1.3, "#e2c27a"),
                B([(0, 72), (20, 64), (42, 68), (52, 82), (46, 97), (20, 100), (0, 100)], "#f3f1ea"),
                L([(42, 56), (30, 62), (22, 72)], 7, "#ecEAe2"),
                B([(42, 52), (58, 44), (80, 46), (93, 58), (95, 82), (88, 100), (50, 100), (40, 84), (38, 66)], "#f7f5ef"),
                SL([(44, 70), (52, 84), (50, 98)], .6, "#c9c6bd"), SL([(20, 72), (30, 84), (28, 98)], .6, "#c9c6bd"),
                P([(58, 47), (74, 47), (70, 66), (64, 84), (60, 70)], "#151515"),
                P([(40, 79), (62, 85), (62, 89.5), (40, 83.5)], "#151515"), C(52, 85, 1.6, "#9a9a9a"),
                P([(79, 62), (84, 59.5), (84.5, 64)], "#e08a8a"),
                L([(87, 60), (85, 78), (70, 89)], 8, "#eeece5"), E(65.5, 89.5, 4.4, 2.8, "#7a4a2e"),
                R(63, 39, 8, 10, "#7a4a2e"), E(67, 30, 9, 11, "#7a4a2e"),
                B([(56, 31), (55.5, 20), (61, 14), (70, 13), (78, 18), (79.5, 28), (76.5, 25), (70, 20.5), (62, 21.5), (59, 30)], "#1a1210"),
                C(63.6, 31, .8, "#1a1210"), C(69.6, 31, .8, "#1a1210"), SL([(64, 37), (67, 37.6), (70, 37)], .5, "#4a2a1a")])

    bricks = [L([(0, y), (100, y)], .35, "#3c2050") for y in range(6, 70, 5)]
    flowers = [C(x, y, r, c) for x, y, r, c in ((4, 80, 3, "#f4a6c6"), (10, 84, 3.4, "#f4f0f6"), (16, 79, 2.8, "#e85a9a"), (7, 90, 3, "#f2d24a"),
                                                (14, 92, 3.2, "#f4a6c6"), (21, 88, 2.8, "#f4f0f6"), (26, 94, 3, "#e85a9a"), (3, 96, 3, "#f4f0f6"))]
    S["purple-rain"] = dict(bg="#4c2a6a", scene="A man in a purple coat over a white ruffled shirt sits astride a motorcycle angled toward the viewer, in a purple-tinted alley. Behind him a woman stands in a dark arched doorway in a brick wall, and flowers crowd the lower left corner.",
        shapes=[R(0, 0, 100, 100, "#4c2a6a"), R(0, 0, 100, 70, "#5c3478"), *bricks,
                B([(8, 70), (8, 32), (20, 22), (32, 32), (32, 70)], "#1c0f2a"), *fig(20, 68, 38, "#a58cc0", head="#c9a6d8", hair="#3a2448", hair_len=10),
                E(64, 40, 26, 22, "#7a4aa0"), R(0, 70, 100, 30, "#2e1a40"),
                C(40, 80, 10, "#140a1e"), C(40, 80, 4.4, "#8c84a0"), C(84, 80, 10, "#140a1e"), C(84, 80, 4.4, "#8c84a0"),
                B([(40, 76), (54, 66), (72, 64), (86, 70), (82, 76), (60, 78)], "#3a1f58"), B([(58, 62), (68, 60), (72, 66), (60, 68)], "#8a3ab8"),
                L([(84, 70), (90, 60)], 1.6, "#b8b0c8"), C(90, 66, 3.2, "#fff2b8"),
                L([(64, 54), (60, 64), (54, 74)], 5.6, "#2a1a3a"), E(53, 75.5, 3.6, 1.6, "#111"),
                B([(56, 30), (68, 30), (71, 46), (68, 58), (58, 58), (55, 46)], "#6a2a9a"), B([(60, 31), (64, 31), (64.5, 42), (59.5, 42)], "#f4f0f6"),
                L([(68, 34), (78, 46), (88, 58)], 4.6, "#6a2a9a"), C(88.5, 59, 2.2, "#8a5a3e"),
                R(60.4, 24, 3.6, 6, "#8a5a3e"), E(62, 20, 5, 6, "#8a5a3e"), B([(56, 18), (58, 11), (63, 9.5), (68, 12), (68.5, 19), (66, 15), (59, 15.5)], "#120a12"),
                C(60.4, 20, .6, "#120a12"), C(63.8, 20, .6, "#120a12"), *flowers])

    S["like-a-virgin"] = dict(bg="#d8cab6", scene="In soft sepia tones a woman with big, messy curls reclines on dark satin pillows in a white lace bustier, a wide tulle wedding skirt spreading across the bottom and a bouquet of white flowers at the left. Thin lettering sits at the upper left.",
        shapes=[R(0, 0, 100, 100, "#d8cab6"), R(0, 0, 100, 10, "#c4b49c"), E(76, 30, 30, 22, "#4a4038"), E(20, 46, 26, 14, "#5e5248"), E(94, 52, 12, 18, "#3a322c"),
                SL([(10, 32), (14, 29), (18, 32), (22, 29), (26, 32), (30, 29)], .7, "#3a322c"), SL([(14, 38), (17, 36), (20, 38), (23, 36), (26, 38)], .5, "#6a5e52"),
                E(54, 86, 60, 20, "#f1ece3"), *[C(x, y, .9, "#d2c7b8") for x, y in ((14, 84), (26, 92), (38, 80), (50, 94), (62, 82), (74, 92), (86, 84), (94, 94), (32, 98), (68, 98), (20, 76), (80, 76))],
                SL([(10, 80), (30, 76), (50, 82), (70, 76), (92, 80)], .5, "#cfc4b4"),
                B([(46, 46), (60, 42), (74, 46), (76, 60), (70, 70), (50, 70), (44, 60)], "#f6f1e8"),
                *[C(48 + (i % 7) * 4, 50 + (i // 7) * 5, .55, "#cfc2ae") for i in range(28)],
                E(60, 43, 15, 5, "#e8d2b8"), L([(46, 44), (40, 56), (34, 66)], 5, "#e8d2b8"), L([(74, 44), (80, 52), (78, 62)], 4.6, "#e8d2b8"),
                E(78, 64, 3, 4, "#f4f0e8"),
                *[C(x, y, r, c) for x, y, r, c in ((22, 66, 3.4, "#f8f4ec"), (28, 64, 3, "#ece6da"), (18, 72, 3, "#f4f0e6"), (26, 71, 3.4, "#f8f4ec"), (32, 69, 2.8, "#e6dfd2"),
                                                   (14, 66, 2.4, "#ece6da"), (20, 60, 2.4, "#f4f0e6"), (34, 74, 2.2, "#ece6da"))],
                *[L([(x, y), (x - 3, y + 4)], .7, "#6a6a52") for x, y in ((24, 62), (30, 66), (16, 69), (22, 75), (34, 70))],
                R(56.5, 30, 7, 13, "#e8d2b8"), L([(57, 40), (60, 44), (63, 40)], .4, "#3a3028"), L([(60, 44), (60, 48)], .5, "#3a3028"), L([(58.6, 46), (61.4, 46)], .5, "#3a3028"),
                E(59, 24, 9, 11, "#ead6be"),
                B([(46, 32), (44, 18), (50, 8), (60, 5), (70, 8), (75, 18), (73, 30), (69, 36), (68, 24), (62, 17), (55, 18), (51, 26), (52, 36)], "#2e2620"),
                *[C(x, y, 4.2, "#2e2620") for x, y in ((46, 25), (47, 15), (53, 8), (61, 6), (68, 9), (73, 15), (74, 23), (71, 31), (48, 33), (44, 20), (76, 19))],
                C(56, 25, .8, "#2a2018"), C(62, 25, .8, "#2a2018"), SL([(57, 30.5), (59, 31.2), (61, 30.5)], .5, "#8a5a4a"), C(68.5, 30, .9, "#f4f0e8")])

    graves = []
    for row in range(4):
        for i in range(7 - row):
            x = 10 + i * (13 + row * 2.5) + row * 6
            y = 92 - row * 8
            graves += [L([(x, y), (x, y - 8 + row)], 1.6, "#f2f2f2"), L([(x - 3, y - 5 + row / 2), (x + 3, y - 5 + row / 2)], 1.4, "#f2f2f2"),
                       L([(x, y - 8 + row), (40 + i * 4, 14)], 0.4, "#d8262e")]
    S["master-of-puppets"] = dict(bg="#c45a2c", scene="Rows of small white crosses fill a field under a burning orange sky. Thin red strings rise from each cross to a pair of hands in the clouds.",
        shapes=[R(0, 0, 100, 100, "#c45a2c"), E(50, 18, 50, 16, "#e08a4a"), R(0, 60, 100, 40, "#3e4a3a"),
                P([(36, 8), (46, 6), (48, 16), (38, 18)], "#e8c8a0"), P([(54, 6), (64, 8), (62, 18), (52, 16)], "#e8c8a0"), *graves])

    S["low-end-theory"] = dict(bg="#0a0a0a", scene="On a black field a kneeling figure in profile, back curved, is drawn only in glowing red lines, with a ring-shaped emblem near the knee. Green lettering runs diagonally down the upper right.",
        shapes=[R(0, 0, 100, 100, "#0a0a0a"), B([(18, 96), (20, 70), (30, 46), (44, 32), (56, 30), (64, 40), (62, 54), (72, 66), (78, 82), (76, 96)], "#2a0806"),
                *[SL([(18 + d, 96), (21 + d, 72), (30 + d, 50), (42 + d * .6, 36 + d * .4), (52, 31 + d), (60 - d * .3, 36 + d)], .8, "#d8352a") for d in (0, 2.4, 4.8, 7.2)],
                *[SL([(50 + d * .5, 44 + d), (60 + d * .4, 58 + d * .5), (70, 72 + d * .3), (76 - d * .3, 92)], .8, "#d8352a") for d in (0, 2.4, 4.8)],
                *[SL([(18, 96 - d), (46, 95 - d), (76, 96 - d)], .8, "#d8352a") for d in (0, 2.4)],
                *[SL([(50 + d, 26 - d * .4), (56, 18 - d), (63 + d * .4, 21), (64, 30 + d * .3), (58, 34)], .8, "#d8352a") for d in (0, 2.2)],
                C(78, 74, 6, "#d8352a"), C(78, 74, 4.6, "#0a0a0a"), C(78, 74, 3.2, "#5ac83a"), C(78, 74, 2, "#0a0a0a"),
                *[SL([(54 + k * 4.4, 6 + k * 3.8), (56 + k * 4.4, 4.5 + k * 3.8), (57.4 + k * 4.4, 8 + k * 3.8)], 1.3, "#6ad04a") for k in range(10)]])

    blocks = [R(4 + i * 12, 58 - (i % 3) * 8, 10, 46, "#7c7c80" if i % 2 else "#9a9aa0") for i in range(8)]
    S["illmatic"] = dict(bg="#6a5a4c", scene="A warm, faded sepia photo of a young boy's serious face fills the frame, laid over a ghostly street of apartment blocks. A dark red gothic logo sits at the top right.",
        shapes=[R(0, 0, 100, 100, "#6a5a4c"), *[R(2 + i * 13, 50 - (i % 3) * 10, 10, 60, "#7e6e5c") for i in range(8)],
                *[R(4 + i * 13, 54 - (i % 3) * 10 + k * 9, 5, 3, "#5a4a3c") for i in range(8) for k in range(5)],
                E(14, 58, 5, 8, "#8a5c3e"), E(78, 58, 5, 8, "#8a5c3e"), E(46, 56, 32, 38, "#9a6a48"),
                B([(16, 46), (18, 30), (28, 20), (46, 16), (64, 20), (74, 30), (76, 46), (70, 34), (56, 28), (36, 28), (22, 34)], "#2a1c14"),
                SL([(28, 44), (34, 42), (40, 44)], 1.4, "#3a2618"), SL([(52, 44), (58, 42), (64, 44)], 1.4, "#3a2618"),
                E(34, 50, 5, 2.6, "#e8dccc"), E(58, 50, 5, 2.6, "#e8dccc"), C(34.6, 50, 2, "#1c120c"), C(57.4, 50, 2, "#1c120c"),
                P([(44, 52), (48, 52), (52, 64), (46, 67), (40, 64)], "#86583c"), E(46, 66, 6, 2.4, "#6a4028"),
                E(46, 76, 9, 3, "#6a3a28"), L([(38, 76), (54, 76)], .6, "#4a2418"),
                P([(70, 4), (98, 4), (98, 20), (94, 17), (90, 21), (86, 17), (82, 21), (78, 17), (74, 21), (70, 18)], "#7a1e1a"),
                *[L([(74 + k * 6, 6), (74 + k * 6, 17)], 1.2, "#4a0e0c") for k in range(4)],
                R(4, 88, 6, 6, "#e8dccc"), R(11, 90, 10, 4, "#c8b8a4")])

    S["weezer-blue"] = dict(bg="#3aa6ef", scene="Five people stand side by side in a straight row against a flat, bright blue wall.",
        shapes=[R(0, 0, 100, 100, "#3aa6ef"), R(0, 90, 100, 10, "#2c86c4"),
                *fig(16, 92, 70, "#f2f2f2", legs="#30343c", hair="#3a2a1a"), *fig(33, 92, 72, "#8a8f98", legs="#30343c", hair="#2a1a0a"),
                *fig(50, 92, 74, "#2a2a2a", legs="#4a5260", hair="#5a3a1a"), *fig(67, 92, 70, "#b04a3a", legs="#30343c", hair="#2a1a0a"),
                *fig(84, 92, 72, "#d8d0b8", legs="#30343c", hair="#6a4a22")])

    grain = [L([(0, 10 + i * 9), (30, 12 + i * 9), (60, 8 + i * 9), (100, 11 + i * 9)], 1, "#7a4e2a") for i in range(11)]
    S["miseducation"] = dict(bg="#9c6a3c", scene="The wood-grain lid of an old school desk, with a portrait of a face scratched into the wood like a carving.",
        shapes=[R(0, 0, 100, 100, "#9c6a3c"), *grain, E(50, 48, 20, 26, "#8a5a30"),
                L([(30, 48), (34, 30), (50, 20), (66, 30), (70, 48), (64, 66), (50, 74), (36, 66), (30, 48)], 1.4, "#4a2a12"),
                L([(40, 44), (46, 44)], 1.2, "#4a2a12"), L([(54, 44), (60, 44)], 1.2, "#4a2a12"), L([(46, 60), (54, 60)], 1.2, "#4a2a12")])

    S["american-idiot"] = dict(bg="#0a0a0a", scene="On a black field, a stark white hand rises from the bottom right, its fingers wrapped around a blood-red heart-shaped hand grenade dripping red. Bold white and red lettering blocks fill the top left.",
        shapes=[R(0, 0, 100, 100, "#0a0a0a"),
                R(6, 6, 32, 9, "#f4f4f4"), R(6, 17, 28, 9, "#f4f4f4"), SL([(6, 32), (10, 28), (14, 32), (18, 28), (22, 32), (26, 28), (30, 32)], 1.6, "#d01a20"),
                SL([(6, 40), (10, 36), (14, 40), (18, 36), (22, 40)], 1.6, "#d01a20"),
                P([(34, 100), (62, 100), (74, 76), (60, 64), (46, 72)], "#f4f4f4"),
                B([(62, 70), (50, 56), (42, 42), (43, 30), (50, 23), (58, 24), (63, 31), (68, 24), (77, 23), (83, 30), (83, 42), (75, 56)], "#c8161d"),
                *[L([(48 + k * 7, 30 + (k % 2) * 4), (52 + k * 6, 56)], .7, "#8a0c10") for k in range(5)],
                R(60, 15, 7, 7, "#b8b8b8"), L([(66, 17), (76, 8)], 1.6, "#b8b8b8"), C(78, 7, 2.6, "#0a0a0a"), L([(76, 5), (80, 5), (80, 9)], .8, "#b8b8b8"),
                E(88, 36, 6, 3.2, "#f4f4f4"), E(89, 44, 6, 3.2, "#f4f4f4"), E(87, 52, 6, 3.2, "#f4f4f4"), E(82, 60, 5.4, 3, "#f4f4f4"),
                P([(82, 32), (92, 32), (93, 62), (76, 76), (70, 70)], "#f4f4f4"), L([(54, 70), (46, 58)], 5, "#f4f4f4"),
                L([(60, 66), (58, 78), (59, 86)], 1.6, "#c8161d"), L([(66, 66), (66, 74)], 1.4, "#c8161d"), C(59, 87, 1.4, "#c8161d")])

    hoods = []
    for i, (x, y) in enumerate([(25, 27), (75, 27), (25, 77), (75, 77)]):
        hoods += [E(x, y, 18, 21, "#1a1a1a"), E(x, y + 2, 10, 12, ["#bfe0b0", "#e8c3a0", "#c69a6a", "#d8d0c0"][i]),
                  C(x - 4, y, 2.2, "#0a0a0a"), C(x + 4, y, 2.2, "#0a0a0a")]
    S["demon-days"] = dict(bg="#3a3a3a", scene="A grid of four square panels, each showing a cartoon face peering out from a black hood.",
        shapes=[R(0, 0, 100, 100, "#3a3a3a"), R(2, 2, 46, 46, "#6a6a6a"), R(52, 2, 46, 46, "#6a6a6a"), R(2, 52, 46, 46, "#6a6a6a"), R(52, 52, 46, 46, "#6a6a6a"), *hoods])

    S["graduation"] = dict(bg="#c46bcb", scene="A small bear seen from behind faces a huge sunset and a bright, candy-colored city of clouds and round flowers.",
        shapes=[R(0, 0, 100, 100, "#c46bcb"), C(50, 40, 18, "#f6a33a"), *[E(10 + i * 20, 30 + (i % 2) * 6, 12, 7, "#f6d6f0") for i in range(5)],
                *[R(4 + i * 12, 54 - (i % 3) * 6, 9, 30, c) for i, c in enumerate(["#38c6e8", "#f04aa0", "#f6d63a", "#5ad06a", "#f04aa0", "#38c6e8", "#f6d63a", "#5ad06a"])],
                *[C(8 + i * 12, 82, 5, c) for i, c in enumerate(["#f6d63a", "#f04aa0", "#38c6e8", "#ffffff", "#f6d63a", "#f04aa0", "#38c6e8", "#ffffff"])],
                E(50, 90, 8, 9, "#7a4a2a"), C(50, 80, 6, "#7a4a2a"), C(45, 75, 2.5, "#7a4a2a"), C(55, 75, 2.5, "#7a4a2a")])

    S["back-to-black"] = dict(bg="#1d2633", scene="Against a dark blue-gray wall, a slim woman with a towering black beehive sits on a tall wooden stool, knees together, in a pale top and short light skirt with white heels. Handwritten white lettering sits at the left.",
        shapes=[R(0, 0, 100, 100, "#1d2633"), R(0, 82, 100, 18, "#141a22"),
                SL([(6, 50), (10, 44), (14, 50), (18, 44), (22, 50), (26, 44), (30, 50), (34, 44), (38, 50)], 1.4, "#e8e8e8"),
                SL([(10, 58), (14, 54), (18, 58), (22, 54), (26, 58), (30, 54)], .8, "#d0d0d0"),
                L([(48, 62), (44, 92)], 1.6, "#7a5838"), L([(60, 62), (64, 92)], 1.6, "#7a5838"), L([(46, 80), (62, 80)], 1.2, "#7a5838"), R(44, 60, 20, 3, "#8a6844"),
                L([(50, 64), (50, 90)], 3.4, "#e2c2a6"), L([(55, 64), (55, 90)], 3.4, "#e2c2a6"),
                E(49, 92, 3, 1.5, "#f4f4f4"), E(56, 92, 3, 1.5, "#f4f4f4"),
                P([(45, 52), (61, 52), (63, 64), (43, 64)], "#d6c4a4"),
                B([(46, 34), (54, 32), (61, 36), (61, 52), (45, 52)], "#ece4d4"),
                L([(46, 36), (42, 48), (47, 58)], 2.6, "#e2c2a6"), L([(60, 36), (64, 48), (59, 58)], 2.6, "#e2c2a6"),
                B([(46.5, 30), (44, 14), (48, 3), (56, 2), (61, 8), (61, 26), (59.5, 36), (57, 30), (57, 22), (49, 22), (49, 30), (48, 36)], "#0c0c0e"),
                R(51.5, 27, 3, 6, "#e2c2a6"), E(53, 25, 4.4, 5.4, "#e8ccb4"),
                C(51.4, 24.5, .5, "#141414"), C(55, 24.5, .5, "#141414"), L([(50, 23.6), (52.4, 23.4)], .6, "#141414"), L([(54, 23.4), (56.4, 23.6)], .6, "#141414")])

    crowd2 = []
    for i in range(11):
        crowd2 += fig(8 + i * 8.4, 92 - (i % 2) * 4, 40 + (i % 3) * 4, ["#1c1c1c", "#3a3a3a", "#595959"][i % 3], head="#5a5a5a")
    S["to-pimp-a-butterfly"] = dict(bg="#bdbdbd", scene="A black-and-white snapshot of a crowd of people posed shoulder to shoulder on a lawn in front of a large white building with columns.",
        shapes=[R(0, 0, 100, 100, "#9a9a9a"), R(10, 10, 80, 44, "#eeeeee"), P([(10, 10), (50, 0), (90, 10)], "#e0e0e0"),
                *[R(18 + i * 13, 18, 3, 36, "#c4c4c4") for i in range(6)], R(0, 54, 100, 46, "#3c3c3c"), *crowd2])

    S["lemonade"] = dict(bg="#55666a", scene="A woman with tight braids bows her head into a huge, shaggy pale fur coat that fills most of the frame, against a cool blue-gray background. Small white block lettering sits in the middle.",
        shapes=[R(0, 0, 100, 100, "#55666a"), R(0, 0, 100, 22, "#6e8084"), R(60, 60, 40, 40, "#3a4648"),
                B([(0, 38), (14, 30), (30, 32), (42, 40), (52, 52), (64, 46), (80, 50), (96, 58), (100, 70), (100, 100), (0, 100)], "#bdb2a0"),
                B([(0, 40), (16, 34), (34, 38), (40, 46), (30, 54), (10, 56), (0, 52)], "#cfc5b2"),
                *[SL([(x, y), (x + 2.5, y + 4), (x + 1, y + 8)], .8, "#8e8272") for x, y in ((4, 44), (12, 40), (20, 46), (28, 42), (8, 60), (18, 66), (30, 62), (40, 70), (52, 66),
                                                                                                (62, 74), (74, 62), (86, 70), (94, 80), (12, 80), (26, 86), (46, 84), (70, 86), (84, 90), (56, 58))],
                *[SL([(x, y), (x + 2, y + 3.5), (x + .5, y + 7)], .7, "#e6dcc8") for x, y in ((8, 50), (16, 56), (24, 52), (36, 58), (48, 76), (60, 64), (78, 76), (90, 66), (20, 74), (34, 78))],
                E(54, 40, 13, 11, "#8a7864"), *[SL([(42 + i * 3, 34 + abs(i - 4) * .6), (44 + i * 3, 40), (45 + i * 3, 47 - abs(i - 4) * .6)], .7, "#5a4c3c") for i in range(8)],
                E(62, 46, 2.4, 3, "#9a6e50"),
                B([(40, 46), (48, 50), (58, 52), (66, 50), (72, 56), (60, 60), (46, 58)], "#cfc5b2"),
                R(44, 60, 12, 2.4, "#f4f4f4")])

    S["igor"] = dict(bg="#f2a3c4", scene="A head-and-shoulders portrait on a flat, bright pink field: a young man with dark skin and short, bleached platinum hair stares straight ahead in a dark top. Tiny text sits low on the chest.",
        shapes=[R(0, 0, 100, 100, "#f2a3c4"), P([(6, 100), (14, 80), (36, 72), (64, 72), (86, 80), (94, 100)], "#141414"),
                R(43, 60, 14, 14, "#2c1a12"), E(50, 46, 16, 20, "#2c1a12"), E(34.5, 48, 2.6, 4.6, "#2c1a12"), E(65.5, 48, 2.6, 4.6, "#2c1a12"),
                B([(33, 38), (34, 28), (42, 23), (50, 22), (58, 23), (66, 28), (67, 38), (62, 32), (50, 30), (38, 32)], "#ece6d6"),
                *[L([(38 + k * 4, 25), (37 + k * 4, 31)], .5, "#c8c0ac") for k in range(7)],
                E(43.4, 46, 3, 1.8, "#e8e2da"), E(56.6, 46, 3, 1.8, "#e8e2da"), C(43.4, 46, 1.2, "#0c0806"), C(56.6, 46, 1.2, "#0c0806"),
                SL([(40, 42), (43.4, 41.2), (47, 42)], .6, "#0c0806"), SL([(53, 42), (56.6, 41.2), (60, 42)], .6, "#0c0806"),
                P([(48.6, 47), (51.4, 47), (53, 54), (47, 54)], "#24140e"), E(50, 59, 5, 1.8, "#3a2018"),
                R(40, 84, 20, 1, "#6a6a6a"), R(43, 87, 14, 1, "#6a6a6a")])

    S["when-we-all-fall-asleep"] = dict(bg="#2a2a2c", scene="In a dark room, a figure in loose white clothes sits on the edge of a white bed, dark hair falling forward, eyes pale and blank.",
        shapes=[R(0, 0, 100, 100, "#2a2a2c"), P([(8, 60), (92, 54), (96, 72), (12, 80)], "#ecebe6"), R(10, 78, 4, 18, "#cfcfc8"), R(90, 70, 4, 22, "#cfcfc8"),
                P([(38, 34), (60, 34), (64, 66), (34, 66)], "#f4f4f0"), L([(40, 66), (36, 92)], 6, "#f4f4f0"), L([(56, 66), (60, 92)], 6, "#f4f4f0"),
                C(49, 26, 8, "#e6d2c2"), E(49, 22, 11, 9, "#141414"), C(46, 27, 1.6, "#f8f8f8"), C(52, 27, 1.6, "#f8f8f8")])

    S["after-hours"] = dict(bg="#1c1813", scene="Seen from slightly below against a dark, blurry room with a few warm lights, a man with a big dark afro and a beard grins wide, his nose and teeth bloodied, a red jacket at the bottom edge.",
        shapes=[R(0, 0, 100, 100, "#1c1813"), E(12, 34, 12, 30, "#3e3c2e"), E(88, 26, 12, 26, "#4a4434"), E(24, 6, 22, 6, "#5c5a48"), E(80, 4, 16, 5, "#6a6450"),
                P([(2, 100), (16, 88), (84, 88), (98, 100)], "#b0141c"), P([(36, 88), (64, 88), (50, 100)], "#140c0c"),
                R(40, 74, 20, 16, "#6a4230"),
                E(50, 50, 21, 26, "#7a4e34"),
                B([(26, 44), (22, 28), (28, 14), (40, 6), (54, 4), (68, 8), (78, 18), (80, 32), (76, 46), (72, 36), (66, 28), (50, 27), (36, 29), (30, 38)], "#17110d"),
                *[C(x, y, 3.4, "#17110d") for x, y in ((24, 26), (30, 14), (42, 6), (56, 5), (68, 9), (77, 19), (79, 32), (23, 38))],
                B([(30, 56), (36, 64), (44, 68), (56, 68), (64, 64), (70, 56), (70, 66), (64, 78), (50, 84), (36, 78), (30, 66)], "#1a120e"),
                SL([(38, 41), (42, 40), (46, 41)], .9, "#1a120e"), SL([(54, 41), (58, 40), (62, 41)], .9, "#1a120e"),
                P([(48, 42), (52, 42), (54, 54), (50, 56), (46, 54)], "#8a5a3c"), E(50, 54, 4, 2.2, "#5e3020"),
                L([(48, 46), (50, 50), (47, 54)], 1, "#9a1a14"), L([(52, 47), (53, 52)], .8, "#9a1a14"),
                B([(38, 60), (44, 58), (56, 58), (62, 60), (58, 66), (50, 68), (42, 66)], "#efe2c4"),
                L([(42, 60.5), (58, 60.5)], .5, "#b8a070"), L([(45, 59), (44, 64)], 1, "#a8161a"), L([(53, 59), (54, 65)], 1, "#a8161a"), L([(49, 66), (50, 70)], 1.2, "#a8161a"),
                C(28, 58, 1.3, "#f4f4f4"), C(72, 58, 1.3, "#f4f4f4")])

    S["sos"] = dict(bg="#8b97a1", scene="A tiny figure in a dark wetsuit sits at the far end of a long white diving board, above a wide gray sea under a gray sky.",
        shapes=[R(0, 0, 100, 100, "#a4adb4"), R(0, 52, 100, 48, "#6c7a86"), *[L([(0, 60 + i * 8), (100, 58 + i * 8)], 0.6, "#8a98a4") for i in range(5)],
                P([(0, 54), (66, 50), (66, 53), (0, 58)], "#f2f2f0"), R(4, 56, 6, 40, "#d8d8d4"),
                C(62, 42, 2.8, "#1a1a1a"), P([(59, 45), (65, 45), (66, 50), (58, 50)], "#1a1a1a")])
    from redrawn_scenes_iconic import add_iconic
    return add_iconic(S)


# id, album, artist, year, decade, genre, Wikipedia page, composition sentence, aliases, artist aliases
PUZZLES = [
    ("abbey-road", "Abbey Road", "The Beatles", 1969, "rock", "Abbey_Road", "Four figures cross a zebra crossing in single file, trees on both sides.", [], ["beatles"]),
    ("sgt-pepper", "Sgt. Pepper's Lonely Hearts Club Band", "The Beatles", 1967, "rock", "Sgt._Pepper%27s_Lonely_Hearts_Club_Band", "A packed crowd of faces behind four uniformed figures, a bass drum and a flowerbed.", ["sgt pepper", "sergeant pepper", "sgt peppers", "sergeant peppers lonely hearts club band"], ["beatles"]),
    ("velvet-underground-nico", "The Velvet Underground & Nico", "The Velvet Underground & Nico", 1967, "rock", "The_Velvet_Underground_%26_Nico", "A single banana on a white field.", ["vu and nico", "banana album", "velvet underground and nico", "the banana album"], ["velvet underground", "the velvet underground", "nico"]),
    ("dark-side-of-the-moon", "The Dark Side of the Moon", "Pink Floyd", 1973, "rock", "The_Dark_Side_of_the_Moon", "A triangular prism on a black field; a thin white beam enters from the left and leaves as a fan of spectral colors.", ["dark side of the moon", "dsotm", "dark side"], []),
    ("led-zeppelin-iv", "Led Zeppelin IV", "Led Zeppelin", 1971, "rock", "Led_Zeppelin_IV", "A hunched figure carrying a bundle of sticks, shown as a framed picture on a peeling wall.", ["iv", "zoso", "led zeppelin 4", "lz iv", "lz4", "untitled"], ["zeppelin"]),
    ("rumours", "Rumours", "Fleetwood Mac", 1977, "rock", "Rumours_(album)", "Two figures mid-dance on a pale field, curly lettering shapes above them.", ["rumors"], []),
    ("aladdin-sane", "Aladdin Sane", "David Bowie", 1973, "rock", "Aladdin_Sane", "A pale face with closed eyes, split by a red-and-blue lightning bolt.", [], ["bowie"]),
    ("goodbye-yellow-brick-road", "Goodbye Yellow Brick Road", "Elton John", 1973, "pop", "Goodbye_Yellow_Brick_Road", "A figure in platform boots steps out of a wall poster onto a yellow road.", ["gybr"], []),
    ("breakfast-in-america", "Breakfast in America", "Supertramp", 1979, "rock", "Breakfast_in_America", "A waitress raises a glass of orange juice like a torch before a skyline of diner condiments.", [], []),
    ("london-calling", "London Calling", "The Clash", 1979, "punk", "London_Calling", "A bassist bends low and smashes a guitar, with block-color bars along two edges.", [], ["clash"]),
    ("tapestry", "Tapestry", "Carole King", 1971, "pop", "Tapestry_(Carole_King_album)", "A woman with long curly hair sits barefoot on a window seat in a dim wooden room, bright window at the upper right, a woven piece in her lap and a gray tabby cat in front.", [], []),
    ("unknown-pleasures", "Unknown Pleasures", "Joy Division", 1979, "rock", "Unknown_Pleasures", "Stacked white waveform lines peak in the middle of a black field.", [], []),
    ("thriller", "Thriller", "Michael Jackson", 1982, "pop", "Thriller_(album)", "A young man in a bright white suit reclines across a black backdrop, dark shirt open, gold script at the top left.", [], ["mj"]),
    ("purple-rain", "Purple Rain", "Prince", 1984, "pop", "Purple_Rain_(album)", "A rider on a motorcycle swallowed by purple haze.", [], ["prince and the revolution"]),
    ("like-a-virgin", "Like a Virgin", "Madonna", 1984, "pop", "Like_a_Virgin_(album)", "Sepia photo: a woman with big curls reclines on dark satin pillows in a white lace bustier, tulle wedding skirt below, white bouquet at the left.", [], []),
    ("master-of-puppets", "Master of Puppets", "Metallica", 1986, "metal", "Master_of_Puppets", "Rows of white crosses, red strings rising from them to hands in a burning sky.", [], []),
    ("low-end-theory", "The Low End Theory", "A Tribe Called Quest", 1991, "hip-hop", "The_Low_End_Theory", "A kneeling figure in profile drawn only in glowing red lines on black, a ring emblem by the knee, green lettering diagonally at the upper right.", ["low end theory"], ["tribe called quest", "atcq", "tribe"]),
    ("illmatic", "Illmatic", "Nas", 1994, "hip-hop", "Illmatic", "A young boy's serious face, warm faded sepia, over a ghostly street of apartment blocks; a dark red gothic logo at the top right.", [], []),
    ("weezer-blue", "Weezer", "Weezer", 1994, "rock", "Weezer_(Blue_Album)", "Five people in a row against a flat, bright blue wall.", ["blue album", "the blue album", "weezer blue", "weezer blue album"], []),
    ("miseducation", "The Miseducation of Lauryn Hill", "Lauryn Hill", 1998, "r&b", "The_Miseducation_of_Lauryn_Hill", "A portrait carved into the wood-grain lid of a school desk.", ["miseducation", "miseducation of lauryn hill"], []),
    ("american-idiot", "American Idiot", "Green Day", 2004, "punk", "American_Idiot", "A stark white hand from the bottom right grips a red heart-shaped grenade dripping red, on black; white and red lettering blocks top left.", [], []),
    ("demon-days", "Demon Days", "Gorillaz", 2005, "alternative", "Demon_Days", "Four cartoon faces in black hoods, one per square panel.", [], []),
    ("graduation", "Graduation", "Kanye West", 2007, "hip-hop", "Graduation_(album)", "A small bear seen from behind faces a sunset and a candy-colored city.", [], ["kanye", "ye"]),
    ("back-to-black", "Back to Black", "Amy Winehouse", 2006, "soul", "Back_to_Black", "A woman with a towering black beehive sits on a tall wooden stool against a dark blue-gray wall, pale top, light skirt, white heels.", [], []),
    ("to-pimp-a-butterfly", "To Pimp a Butterfly", "Kendrick Lamar", 2015, "hip-hop", "To_Pimp_a_Butterfly", "A black-and-white crowd posed on a lawn in front of a white columned building.", ["tpab"], ["kendrick"]),
    ("lemonade", "Lemonade", "Beyoncé", 2016, "r&b", "Lemonade_(Beyonc%C3%A9_album)", "A woman with braids bows her head into a huge pale fur coat that fills the frame, cool blue-gray background.", [], []),
    ("igor", "Igor", "Tyler, the Creator", 2019, "hip-hop", "Igor_(album)", "A young man with short bleached platinum hair, dark top, staring straight out on a flat bright pink field.", [], ["tyler the creator", "tyler"]),
    ("when-we-all-fall-asleep", "When We All Fall Asleep, Where Do We Go?", "Billie Eilish", 2019, "pop", "When_We_All_Fall_Asleep,_Where_Do_We_Go%3F", "A figure in white sits on the edge of a white bed in a dark room, eyes blank.", ["when we all fall asleep", "wwafawdwg"], ["billie"]),
    ("after-hours", "After Hours", "The Weeknd", 2020, "r&b", "After_Hours_(album)", "A grinning man with an afro and beard, nose and teeth bloodied, red jacket, dark blurry room, seen from below.", [], ["weeknd"]),
    ("sos", "SOS", "SZA", 2022, "r&b", "SOS_(SZA_album)", "A tiny figure in a dark wetsuit at the end of a diving board over a gray sea.", ["s.o.s."], []),
]
from redrawn_scenes_iconic import ICONIC  # noqa: E402  (20 more, added December 2026)
PUZZLES += ICONIC

# Well-known albums that are not puzzles yet, so a reasonable wrong guess still counts as a turn.
EXTRAS = [
    ("Wish You Were Here", "Pink Floyd", 1975), ("The Wall", "Pink Floyd", 1979), ("Revolver", "The Beatles", 1966),
    ("Let It Be", "The Beatles", 1970), ("Led Zeppelin II", "Led Zeppelin", 1969), ("Back in Black", "AC/DC", 1980),
    ("Hotel California", "Eagles", 1976), ("Born to Run", "Bruce Springsteen", 1975), ("Born in the U.S.A.", "Bruce Springsteen", 1984),
    ("The Joshua Tree", "U2", 1987), ("OK Computer", "Radiohead", 1997), ("Kid A", "Radiohead", 2000),
    ("Nevermind", "Nirvana", 1991), ("Appetite for Destruction", "Guns N' Roses", 1987), ("Bad", "Michael Jackson", 1987),
    ("Off the Wall", "Michael Jackson", 1979), ("1989", "Taylor Swift", 2014), ("Folklore", "Taylor Swift", 2020),
    ("21", "Adele", 2011), ("Blonde", "Frank Ocean", 2016), ("Channel Orange", "Frank Ocean", 2012),
    ("Good Kid, M.A.A.D City", "Kendrick Lamar", 2012), ("DAMN.", "Kendrick Lamar", 2017),
    ("My Beautiful Dark Twisted Fantasy", "Kanye West", 2010), ("The College Dropout", "Kanye West", 2004),
    ("Ready to Die", "The Notorious B.I.G.", 1994), ("The Chronic", "Dr. Dre", 1992), ("Random Access Memories", "Daft Punk", 2013),
    ("Discovery", "Daft Punk", 2001), ("AM", "Arctic Monkeys", 2013), ("Is This It", "The Strokes", 2001),
    ("Elephant", "The White Stripes", 2003), ("Ctrl", "SZA", 2017), ("Renaissance", "Beyoncé", 2022),
    ("Future Nostalgia", "Dua Lipa", 2020), ("Melodrama", "Lorde", 2017), ("Born This Way", "Lady Gaga", 2011),
    ("Remain in Light", "Talking Heads", 1980), ("Bitches Brew", "Miles Davis", 1970), ("Kind of Blue", "Miles Davis", 1959),
    ("Songs in the Key of Life", "Stevie Wonder", 1976), ("Legend", "Bob Marley & The Wailers", 1984),
    ("Arrival", "ABBA", 1976), ("Paranoid", "Black Sabbath", 1970), ("Ten", "Pearl Jam", 1991),
    ("Hounds of Love", "Kate Bush", 1985), ("Tragic Kingdom", "No Doubt", 1995), ("Un Verano Sin Ti", "Bad Bunny", 2022),
    ("Starboy", "The Weeknd", 2016), ("Happier Than Ever", "Billie Eilish", 2021),
    # well-known albums by the puzzle artists, so a near-miss guess counts as a guess instead of "not in the list"
    ("Yeezus", "Kanye West", 2013), ("Graduation", "Kanye West", 2007), ("The Life of Pablo", "Kanye West", 2016),
    ("Ye", "Kanye West", 2018), ("Watch the Throne", "Jay-Z & Kanye West", 2011), ("Reasonable Doubt", "Jay-Z", 1996),
    ("The Black Album", "Jay-Z", 2003), ("4:44", "Jay-Z", 2017), ("Section.80", "Kendrick Lamar", 2011),
    ("Mr. Morale & the Big Steppers", "Kendrick Lamar", 2022), ("GNX", "Kendrick Lamar", 2024),
    ("The Eminem Show", "Eminem", 2002), ("Recovery", "Eminem", 2010), ("Encore", "Eminem", 2004),
    ("Take Care", "Drake", 2011), ("Views", "Drake", 2016), ("Nothing Was the Same", "Drake", 2013),
    ("Rodeo", "Travis Scott", 2015), ("Birds in the Trap Sing McKnight", "Travis Scott", 2016),
    ("The Fame Monster", "Lady Gaga", 2009), ("Chromatica", "Lady Gaga", 2020), ("Artpop", "Lady Gaga", 2013),
    ("19", "Adele", 2008), ("25", "Adele", 2015), ("30", "Adele", 2021),
    ("Endless", "Frank Ocean", 2016), ("Pure Heroine", "Lorde", 2013), ("Solar Power", "Lorde", 2021),
    ("Dua Lipa", "Dua Lipa", 2017), ("Radical Optimism", "Dua Lipa", 2024), ("Emails I Can't Send", "Sabrina Carpenter", 2022),
    ("Man's Best Friend", "Sabrina Carpenter", 2025), ("Lonerism", "Tame Impala", 2012), ("The Slow Rush", "Tame Impala", 2020),
    ("Innerspeaker", "Tame Impala", 2010), ("Discovery", "Daft Punk", 2001), ("Human After All", "Daft Punk", 2005),
    ("Speakerboxxx/The Love Below", "OutKast", 2003), ("ATLiens", "OutKast", 1996), ("2001", "Dr. Dre", 1999),
    ("Siamese Dream", "The Smashing Pumpkins", 1993), ("Gish", "The Smashing Pumpkins", 1991),
    ("In Utero", "Nirvana", 1993), ("Bleach", "Nirvana", 1989), ("MTV Unplugged in New York", "Nirvana", 1994),
    ("Definitely Maybe", "Oasis", 1994), ("Be Here Now", "Oasis", 1997), ("White Blood Cells", "The White Stripes", 2001),
    ("Favourite Worst Nightmare", "Arctic Monkeys", 2007), ("Whatever People Say I Am, That's What I'm Not", "Arctic Monkeys", 2006),
    ("Meteora", "Linkin Park", 2003), ("Minutes to Midnight", "Linkin Park", 2007), ("By the Way", "Red Hot Chili Peppers", 2002),
    ("Stadium Arcadium", "Red Hot Chili Peppers", 2006), ("Oops!... I Did It Again", "Britney Spears", 2000),
    ("Blackout", "Britney Spears", 2007), ("Highway to Hell", "AC/DC", 1979), ("New Jersey", "Bon Jovi", 1988),
    ("Insomniac", "Green Day", 1995), ("21st Century Breakdown", "Green Day", 2009), ("Beggars Banquet", "The Rolling Stones", 1968),
    ("Some Girls", "The Rolling Stones", 1978), ("Blonde on Blonde", "Bob Dylan", 1966), ("Blood on the Tracks", "Bob Dylan", 1975),
    ("Let's Get It On", "Marvin Gaye", 1973), ("Doggumentary", "Snoop Dogg", 2011), ("The Massacre", "50 Cent", 2005),
    ("Spirits Having Flown", "Bee Gees", 1979), ("Don't Look Back", "Boston", 1978), ("Escape", "Journey", 1981),
    ("Lover", "Taylor Swift", 2019), ("Folklore", "Taylor Swift", 2020), ("Midnights", "Taylor Swift", 2022),
    ("Renaissance", "Beyoncé", 2022), ("Cowboy Carter", "Beyoncé", 2024), ("Starboy", "The Weeknd", 2016),
    ("Ctrl", "SZA", 2017), ("Flower Boy", "Tyler, the Creator", 2017), ("Call Me If You Get Lost", "Tyler, the Creator", 2021),
    ("Frank", "Amy Winehouse", 2003), ("Bad", "Michael Jackson", 1987), ("Off the Wall", "Michael Jackson", 1979),
    ("True Blue", "Madonna", 1986), ("Ray of Light", "Madonna", 1998), ("Ride the Lightning", "Metallica", 1984),
    ("Metallica", "Metallica", 1991), ("Let It Be", "The Beatles", 1970), ("The White Album", "The Beatles", 1968),
    ("The Piper at the Gates of Dawn", "Pink Floyd", 1967), ("Animals", "Pink Floyd", 1977), ("Hunky Dory", "David Bowie", 1971),
    ("Low", "David Bowie", 1977), ("Heroes", "David Bowie", 1977), ("OK Computer", "Radiohead", 1997), ("In Rainbows", "Radiohead", 2007),
    ("Tusk", "Fleetwood Mac", 1979), ("Gorillaz", "Gorillaz", 2001), ("Plastic Beach", "Gorillaz", 2010),
    ("Damn the Torpedoes", "Tom Petty and the Heartbreakers", 1979), ("Use Your Illusion I", "Guns N' Roses", 1991),
    ("Led Zeppelin II", "Led Zeppelin", 1969), ("Houses of the Holy", "Led Zeppelin", 1973), ("Paranoid", "Black Sabbath", 1970),
    ("Thank Me Later", "Drake", 2010), ("Damn.", "Kendrick Lamar", 2017),
    # famous albums added to the guess list on Dec 4, 2026 (practice playtest: "Red" was rejected)
    ('Red', 'Taylor Swift', 2012),
    ('Fearless', 'Taylor Swift', 2008),
    ('Reputation', 'Taylor Swift', 2017),
    ('Taylor Swift', 'Taylor Swift', 2006),
    ('Evermore', 'Taylor Swift', 2020),
    ('The Tortured Poets Department', 'Taylor Swift', 2024),
    ('Beyoncé', 'Beyoncé', 2013),
    ('Dangerously in Love', 'Beyoncé', 2003),
    ('Rubber Soul', 'The Beatles', 1965),
    ('Help!', 'The Beatles', 1965),
    ("A Hard Day's Night", 'The Beatles', 1964),
    ('Magical Mystery Tour', 'The Beatles', 1967),
    ('Please Please Me', 'The Beatles', 1963),
    ('With the Beatles', 'The Beatles', 1963),
    ("Let's Dance", 'David Bowie', 1983),
    ('Blackstar', 'David Bowie', 2016),
    ('Station to Station', 'David Bowie', 1976),
    ('Led Zeppelin III', 'Led Zeppelin', 1970),
    ('Black Sabbath', 'Black Sabbath', 1970),
    ('Master of Reality', 'Black Sabbath', 1971),
    ('Hysteria', 'Def Leppard', 1987),
    ('Pyromania', 'Def Leppard', 1983),
    ("Kill 'Em All", 'Metallica', 1983),
    ('...And Justice for All', 'Metallica', 1988),
    ('Rust in Peace', 'Megadeth', 1990),
    ('Reign in Blood', 'Slayer', 1986),
    ('The Number of the Beast', 'Iron Maiden', 1982),
    ('Ace of Spades', 'Motörhead', 1980),
    ('British Steel', 'Judas Priest', 1980),
    ('Dr. Feelgood', 'Mötley Crüe', 1989),
    ('Use Your Illusion II', "Guns N' Roses", 1991),
    ('Badmotorfinger', 'Soundgarden', 1991),
    ('Superunknown', 'Soundgarden', 1994),
    ('Facelift', 'Alice in Chains', 1990),
    ('Vs.', 'Pearl Jam', 1993),
    ('Core', 'Stone Temple Pilots', 1992),
    ('Purple', 'Stone Temple Pilots', 1994),
    ('Nimrod', 'Green Day', 1997),
    ('Smash', 'The Offspring', 1994),
    ('Americana', 'The Offspring', 1998),
    ('The Bends', 'Radiohead', 1995),
    ('Pablo Honey', 'Radiohead', 1993),
    ('Amnesiac', 'Radiohead', 2001),
    ('Turn On the Bright Lights', 'Interpol', 2002),
    ("Sam's Town", 'The Killers', 2006),
    ('Parachutes', 'Coldplay', 2000),
    ('X&Y', 'Coldplay', 2005),
    ('Viva la Vida or Death and All His Friends', 'Coldplay', 2008),
    ('Origin of Symmetry', 'Muse', 2001),
    ('Absolution', 'Muse', 2003),
    ('Black Holes and Revelations', 'Muse', 2006),
    ('Parklife', 'Blur', 1994),
    ('Blur', 'Blur', 1997),
    ('Urban Hymns', 'The Verve', 1997),
    ('The Stone Roses', 'The Stone Roses', 1989),
    ('Different Class', 'Pulp', 1995),
    ('Screamadelica', 'Primal Scream', 1991),
    ('Loveless', 'My Bloody Valentine', 1991),
    ('Doolittle', 'Pixies', 1989),
    ('Surfer Rosa', 'Pixies', 1988),
    ('Murmur', 'R.E.M.', 1983),
    ('Automatic for the People', 'R.E.M.', 1992),
    ('Out of Time', 'R.E.M.', 1991),
    ('War', 'U2', 1983),
    ('The Unforgettable Fire', 'U2', 1984),
    ('Achtung Baby', 'U2', 1991),
    ('Nebraska', 'Bruce Springsteen', 1982),
    ('Darkness on the Edge of Town', 'Bruce Springsteen', 1978),
    ('Full Moon Fever', 'Tom Petty', 1989),
    ('Wildflowers', 'Tom Petty', 1994),
    ('Harvest', 'Neil Young', 1972),
    ('After the Gold Rush', 'Neil Young', 1970),
    ('Rust Never Sleeps', 'Neil Young & Crazy Horse', 1979),
    ('Déjà Vu', 'Crosby, Stills, Nash & Young', 1970),
    ('Bringing It All Back Home', 'Bob Dylan', 1965),
    ('Astral Weeks', 'Van Morrison', 1968),
    ('Moondance', 'Van Morrison', 1970),
    ('Sweet Baby James', 'James Taylor', 1970),
    ('Court and Spark', 'Joni Mitchell', 1974),
    ('Tattoo You', 'The Rolling Stones', 1981),
    ('Are You Experienced', 'The Jimi Hendrix Experience', 1967),
    ('Electric Ladyland', 'The Jimi Hendrix Experience', 1968),
    ('Axis: Bold as Love', 'The Jimi Hendrix Experience', 1967),
    ('The Doors', 'The Doors', 1967),
    ('L.A. Woman', 'The Doors', 1971),
    ('Pearl', 'Janis Joplin', 1971),
    ("Cosmo's Factory", 'Creedence Clearwater Revival', 1970),
    ('Green River', 'Creedence Clearwater Revival', 1969),
    ('Bridge over Troubled Water', 'Simon & Garfunkel', 1970),
    ('Graceland', 'Paul Simon', 1986),
    ("Who's Next", 'The Who', 1971),
    ('Tommy', 'The Who', 1969),
    ('Quadrophenia', 'The Who', 1973),
    ('Machine Head', 'Deep Purple', 1972),
    ('Toys in the Attic', 'Aerosmith', 1975),
    ('Rocks', 'Aerosmith', 1976),
    ('Destroyer', 'Kiss', 1976),
    ('Frampton Comes Alive!', 'Peter Frampton', 1976),
    ('A Night at the Opera', 'Queen', 1975),
    ('News of the World', 'Queen', 1977),
    ('The Game', 'Queen', 1980),
    ('Queen II', 'Queen', 1974),
    ('Sheer Heart Attack', 'Queen', 1974),
    ('Electric Warrior', 'T. Rex', 1971),
    ('Transformer', 'Lou Reed', 1972),
    ('Raw Power', 'The Stooges', 1973),
    ('Marquee Moon', 'Television', 1977),
    ("Never Mind the Bollocks, Here's the Sex Pistols", 'Sex Pistols', 1977),
    ('The Clash', 'The Clash', 1977),
    ('The Cars', 'The Cars', 1978),
    ('Hi Infidelity', 'REO Speedwagon', 1980),
    ('Toto IV', 'Toto', 1982),
    ('Business as Usual', 'Men at Work', 1981),
    ('Dire Straits', 'Dire Straits', 1978),
    ('Meddle', 'Pink Floyd', 1971),
    ('Selling England by the Pound', 'Genesis', 1973),
    ('Invisible Touch', 'Genesis', 1986),
    ('Face Value', 'Phil Collins', 1981),
    ('No Jacket Required', 'Phil Collins', 1985),
    ('So', 'Peter Gabriel', 1986),
    ('Fragile', 'Yes', 1971),
    ('Close to the Edge', 'Yes', 1972),
    ('2112', 'Rush', 1976),
    ('Moving Pictures', 'Rush', 1981),
    ('Aqualung', 'Jethro Tull', 1971),
    ('Tubular Bells', 'Mike Oldfield', 1973),
    ('Songs from the Big Chair', 'Tears for Fears', 1985),
    ('Rio', 'Duran Duran', 1982),
    ('Synchronicity', 'The Police', 1983),
    ('The Queen Is Dead', 'The Smiths', 1986),
    ('Disintegration', 'The Cure', 1989),
    ('Violator', 'Depeche Mode', 1990),
    ('Pretty Hate Machine', 'Nine Inch Nails', 1989),
    ('The Downward Spiral', 'Nine Inch Nails', 1994),
    ('Antichrist Superstar', 'Marilyn Manson', 1996),
    ('Korn', 'Korn', 1994),
    ('Follow the Leader', 'Korn', 1998),
    ('Significant Other', 'Limp Bizkit', 1999),
    ('Chocolate Starfish and the Hot Dog Flavored Water', 'Limp Bizkit', 2000),
    ('Slipknot', 'Slipknot', 1999),
    ('Iowa', 'Slipknot', 2001),
    ('White Pony', 'Deftones', 2000),
    ('Around the Fur', 'Deftones', 1997),
    ('Rage Against the Machine', 'Rage Against the Machine', 1992),
    ('Evil Empire', 'Rage Against the Machine', 1996),
    ('The Battle of Los Angeles', 'Rage Against the Machine', 1999),
    ('Mezmerize', 'System of a Down', 2005),
    ('Fallen', 'Evanescence', 2003),
    ('Rock Steady', 'No Doubt', 2001),
    ('Pinkerton', 'Weezer', 1996),
    ('Sixteen Stone', 'Bush', 1994),
    ('Cracked Rear View', 'Hootie & the Blowfish', 1994),
    ('August and Everything After', 'Counting Crows', 1993),
    ('Throwing Copper', 'Live', 1994),
    ('Jagged Little Pill', 'Alanis Morissette', 1995),
    ('Silver Side Up', 'Nickelback', 2001),
    ('All Killer No Filler', 'Sum 41', 2001),
    ('Take Off Your Pants and Jacket', 'blink-182', 2001),
    ('Dude Ranch', 'blink-182', 1997),
    ('Three Cheers for Sweet Revenge', 'My Chemical Romance', 2004),
    ('From Under the Cork Tree', 'Fall Out Boy', 2005),
    ('Infinity on High', 'Fall Out Boy', 2007),
    ("A Fever You Can't Sweat Out", 'Panic! at the Disco', 2005),
    ('Brand New Eyes', 'Paramore', 2009),
    ('Paramore', 'Paramore', 2013),
    ('After Laughter', 'Paramore', 2017),
    ('Tell All Your Friends', 'Taking Back Sunday', 2002),
    ('The Young and the Hopeless', 'Good Charlotte', 2002),
    ('Funeral', 'Arcade Fire', 2004),
    ('The Suburbs', 'Arcade Fire', 2010),
    ('For Emma, Forever Ago', 'Bon Iver', 2007),
    ('Bon Iver, Bon Iver', 'Bon Iver', 2011),
    ('Fleet Foxes', 'Fleet Foxes', 2008),
    ('Merriweather Post Pavilion', 'Animal Collective', 2009),
    ('Oracular Spectacular', 'MGMT', 2007),
    ('Sigh No More', 'Mumford & Sons', 2009),
    ('Babel', 'Mumford & Sons', 2012),
    ('The Lumineers', 'The Lumineers', 2012),
    ('Evolve', 'Imagine Dragons', 2017),
    ('Vessel', 'Twenty One Pilots', 2013),
    ('Blurryface', 'Twenty One Pilots', 2015),
    ('Brothers', 'The Black Keys', 2010),
    ('El Camino', 'The Black Keys', 2011),
    ('Franz Ferdinand', 'Franz Ferdinand', 2004),
    ('Hopes and Fears', 'Keane', 2004),
    ('Hozier', 'Hozier', 2014),
    ('Lungs', 'Florence and the Machine', 2009),
    ('Ultraviolence', 'Lana Del Rey', 2014),
    ('Lust for Life', 'Lana Del Rey', 2017),
    ('Norman Fucking Rockwell!', 'Lana Del Rey', 2019),
    ('Sweetener', 'Ariana Grande', 2018),
    ('Thank U, Next', 'Ariana Grande', 2019),
    ('Dangerous Woman', 'Ariana Grande', 2016),
    ('One of the Boys', 'Katy Perry', 2008),
    ('Prism', 'Katy Perry', 2013),
    ('Good Girl Gone Bad', 'Rihanna', 2007),
    ('Loud', 'Rihanna', 2010),
    ('Anti', 'Rihanna', 2016),
    ('Circus', 'Britney Spears', 2008),
    ('Stripped', 'Christina Aguilera', 2002),
    ('Justified', 'Justin Timberlake', 2002),
    ('FutureSex/LoveSounds', 'Justin Timberlake', 2006),
    ('My World 2.0', 'Justin Bieber', 2010),
    ('Justice', 'Justin Bieber', 2021),
    ('Harry Styles', 'Harry Styles', 2017),
    ('Fine Line', 'Harry Styles', 2019),
    ("Harry's House", 'Harry Styles', 2022),
    ('Up All Night', 'One Direction', 2011),
    ('Midnight Memories', 'One Direction', 2013),
    ('÷', 'Ed Sheeran', 2017),
    ('x', 'Ed Sheeran', 2014),
    ("Hollywood's Bleeding", 'Post Malone', 2019),
    ('Beauty Behind the Madness', 'The Weeknd', 2015),
    ('Kiss Land', 'The Weeknd', 2013),
    ('Dawn FM', 'The Weeknd', 2022),
    ('Nostalgia, Ultra', 'Frank Ocean', 2011),
    ('Guts', 'Olivia Rodrigo', 2023),
    ('Fleetwood Mac', 'Fleetwood Mac', 1975),
    ('Their Greatest Hits (1971–1975)', 'Eagles', 1976),
    ('The Stranger', 'Billy Joel', 1977),
    ('Glass Houses', 'Billy Joel', 1980),
    ('An Innocent Man', 'Billy Joel', 1983),
    ('Captain Fantastic and the Brown Dirt Cowboy', 'Elton John', 1975),
    ('Madman Across the Water', 'Elton John', 1971),
    ('Innervisions', 'Stevie Wonder', 1973),
    ('Talking Book', 'Stevie Wonder', 1972),
    ('1999', 'Prince', 1982),
    ("Sign o' the Times", 'Prince', 1987),
    ('Madonna', 'Madonna', 1983),
    ('Like a Prayer', 'Madonna', 1989),
    ('Confessions on a Dance Floor', 'Madonna', 2005),
    ('Whitney Houston', 'Whitney Houston', 1985),
    ('The Bodyguard', 'Whitney Houston', 1992),
    ('Music Box', 'Mariah Carey', 1993),
    ('Daydream', 'Mariah Carey', 1995),
    ('The Emancipation of Mimi', 'Mariah Carey', 2005),
    ('Rhythm Nation 1814', 'Janet Jackson', 1989),
    ('CrazySexyCool', 'TLC', 1994),
    ("The Writing's on the Wall", "Destiny's Child", 1999),
    ('Survivor', "Destiny's Child", 2001),
    ('My Life', 'Mary J. Blige', 1994),
    ('8701', 'Usher', 2001),
    ('Songs in A Minor', 'Alicia Keys', 2001),
    ('The Diary of Alicia Keys', 'Alicia Keys', 2003),
    ('Voodoo', "D'Angelo", 2000),
    ('Baduizm', 'Erykah Badu', 1997),
    ('Life After Death', 'The Notorious B.I.G.', 1997),
    ('Me Against the World', '2Pac', 1995),
    ('Enter the Wu-Tang (36 Chambers)', 'Wu-Tang Clan', 1993),
    ('Vol. 2... Hard Knock Life', 'Jay-Z', 1998),
    ('Paid in Full', 'Eric B. & Rakim', 1987),
    ('It Takes a Nation of Millions to Hold Us Back', 'Public Enemy', 1988),
    ('Licensed to Ill', 'Beastie Boys', 1986),
    ("Paul's Boutique", 'Beastie Boys', 1989),
    ('Raising Hell', 'Run-DMC', 1986),
    ('3 Feet High and Rising', 'De La Soul', 1989),
    ('Midnight Marauders', 'A Tribe Called Quest', 1993),
    ("People's Instinctive Travels and the Paths of Rhythm", 'A Tribe Called Quest', 1990),
    ('The Score', 'Fugees', 1996),
    ('Southernplayalisticadillacmuzik', 'Outkast', 1994),
    ('Tha Carter II', 'Lil Wayne', 2005),
    ('Donda', 'Kanye West', 2021),
    ('KOD', 'J. Cole', 2018),
    ('Born Sinner', 'J. Cole', 2013),
    ('The Off-Season', 'J. Cole', 2021),
    ("If You're Reading This It's Too Late", 'Drake', 2015),
    ('Certified Lover Boy', 'Drake', 2021),
    ('Her Loss', 'Drake & 21 Savage', 2022),
    ('Legends Never Die', 'Juice WRLD', 2020),
    ('Eternal Atake', 'Lil Uzi Vert', 2020),
    ('Luv Is Rage 2', 'Lil Uzi Vert', 2017),
    ('17', 'XXXTentacion', 2017),
    ('Die Lit', 'Playboi Carti', 2018),
    ('Whole Lotta Red', 'Playboi Carti', 2020),
    ('Coloring Book', 'Chance the Rapper', 2016),
    ('Goblin', 'Tyler, the Creator', 2011),
    ('Chromakopia', 'Tyler, the Creator', 2024),
    ('Malibu', 'Anderson .Paak', 2016),
    ('Black on Both Sides', 'Mos Def', 1999),
    ('Madvillainy', 'Madvillain', 2004),
    ('Pink Friday', 'Nicki Minaj', 2010),
    ('The Pinkprint', 'Nicki Minaj', 2014),
    ('Invasion of Privacy', 'Cardi B', 2018),
    ('Nellyville', 'Nelly', 2002),
    ('Play', 'Moby', 1999),
    ('The Fat of the Land', 'The Prodigy', 1997),
    ('Dig Your Own Hole', 'The Chemical Brothers', 1997),
    ("You've Come a Long Way, Baby", 'Fatboy Slim', 1998),
    ('Mezzanine', 'Massive Attack', 1998),
    ('Dummy', 'Portishead', 1994),
    ('Cross', 'Justice', 2007),
    ('Settle', 'Disclosure', 2013),
    ('True', 'Avicii', 2013),
    ('Clarity', 'Zedd', 2012),
    ('Since I Left You', 'The Avalanches', 2000),
    ('Ys', 'Joanna Newsom', 2006),
    ('Come On Over', 'Shania Twain', 1997),
    ('Fly', 'Dixie Chicks', 1999),
    ('Wide Open Spaces', 'Dixie Chicks', 1998),
    ('No Fences', 'Garth Brooks', 1990),
    ("Ropin' the Wind", 'Garth Brooks', 1991),
    ('Golden Hour', 'Kacey Musgraves', 2018),
    ('Some Hearts', 'Carrie Underwood', 2005),
    ('At Folsom Prison', 'Johnny Cash', 1968),
    ('American IV: The Man Comes Around', 'Johnny Cash', 2002),
    ('Red Headed Stranger', 'Willie Nelson', 1975),
    ('Coat of Many Colors', 'Dolly Parton', 1971),
    ('Jolene', 'Dolly Parton', 1974),
    ('Live Like You Were Dying', 'Tim McGraw', 2004),
    ("This One's for You", 'Luke Combs', 2017),
    ("Gettin' Old", 'Luke Combs', 2023),
    ('My Kinda Party', 'Jason Aldean', 2010),
    ('Zach Bryan', 'Zach Bryan', 2023),
    ('Metamodern Sounds in Country Music', 'Sturgill Simpson', 2014),
    ('From A Room: Volume 1', 'Chris Stapleton', 2017),
    ('A Love Supreme', 'John Coltrane', 1965),
    ('Giant Steps', 'John Coltrane', 1960),
    ('Blue Train', 'John Coltrane', 1958),
    ('Time Out', 'The Dave Brubeck Quartet', 1959),
    ('Mingus Ah Um', 'Charles Mingus', 1959),
    ("Moanin'", 'Art Blakey and the Jazz Messengers', 1958),
    ('Getz/Gilberto', 'Stan Getz & João Gilberto', 1964),
    ('Ella and Louis', 'Ella Fitzgerald & Louis Armstrong', 1956),
    ('In the Wee Small Hours', 'Frank Sinatra', 1955),
    ("Songs for Swingin' Lovers!", 'Frank Sinatra', 1956),
    ('Elvis Presley', 'Elvis Presley', 1956),
    ('Exodus', 'Bob Marley & The Wailers', 1977),
    ('Catch a Fire', 'The Wailers', 1973),
    ('Buena Vista Social Club', 'Buena Vista Social Club', 1997),
    ('YHLQMDLG', 'Bad Bunny', 2020),
    ('X 100pre', 'Bad Bunny', 2018),
    ('Debí Tirar Más Fotos', 'Bad Bunny', 2025),
    ('Laundry Service', 'Shakira', 2001),
]

# Launch order: mixes decades and genres, and keeps the two Beatles records three weeks apart.
ORDER = [
    "dark-side-of-the-moon", "illmatic", "rumours", "after-hours", "abbey-road", "back-to-black", "master-of-puppets",
    "igor", "tapestry", "american-idiot", "low-end-theory", "aladdin-sane", "sos", "london-calling",
    "thriller", "weezer-blue", "velvet-underground-nico", "graduation", "like-a-virgin", "unknown-pleasures", "lemonade",
    "breakfast-in-america", "demon-days", "sgt-pepper", "miseducation", "purple-rain", "when-we-all-fall-asleep",
    "goodbye-yellow-brick-road", "to-pimp-a-butterfly", "led-zeppelin-iv",
    "hotel-california", "kid-a", "ramones", "1989", "pet-sounds", "the-wall", "kind-of-blue",
    "appetite-for-destruction", "blue-joni", "ziggy-stardust", "born-in-the-usa", "crimson-king", "random-access-memories",
    "freewheelin", "parallel-lines", "physical-graffiti", "horses", "bat-out-of-hell", "joshua-tree", "wish-you-were-here",
]
START = "2026-12-07"  # a Monday; before it the page leads with Practice
