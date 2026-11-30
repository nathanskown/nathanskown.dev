"""Redrawn: the 30 launch puzzles, the guess catalog and the schedule (the source for wip/redrawn/data/).

Each scene is a simple original diagram of a cover's big shapes on a 100 x 100 grid, built from five primitives:
  R(x, y, w, h, color)        rectangle
  C(cx, cy, r, color)         circle
  E(cx, cy, rx, ry, color)    ellipse
  P([(x, y), ...], color)     polygon
  L([(x, y), ...], width, color)  line or polyline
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

SKIN = ["#e8c3a0", "#c68a5e", "#8d5a3b", "#f1d2b6", "#a86f48"]


def fig(x, y, h, body, legs=None, head="#e8c3a0", hair=None, step=0.0):
    """A standing figure whose feet are at (x, y), h tall. step > 0 spreads the legs (walking)."""
    legs = legs or body
    s = h / 100
    out = [
        L([(x - 4 * s, y - 34 * s), (x - 4 * s - step * s, y)], 7 * s, legs),
        L([(x + 4 * s, y - 34 * s), (x + 4 * s + step * s, y)], 7 * s, legs),
        P([(x - 12 * s, y - 72 * s), (x + 12 * s, y - 72 * s), (x + 10 * s, y - 32 * s), (x - 10 * s, y - 32 * s)], body),
        L([(x - 12 * s, y - 70 * s), (x - 16 * s, y - 44 * s)], 6 * s, body),
        L([(x + 12 * s, y - 70 * s), (x + 16 * s, y - 44 * s)], 6 * s, body),
        C(x, y - 84 * s, 10 * s, head),
    ]
    if hair:
        out.append(E(x, y - 90 * s, 10.5 * s, 6 * s, hair))
    return out


def scenes():
    S = {}

    S["abbey-road"] = dict(bg="#a9c7d8", scene="Four people walk in single file across a striped road crossing, trees on both sides and a white car parked at the left.",
        shapes=[R(0, 0, 100, 44, "#a9c7d8"), E(10, 30, 16, 18, "#4f7a3a"), E(92, 28, 14, 20, "#5b8742"),
                R(0, 44, 100, 56, "#6e6e6e"), *[R(4 + i * 12, 64, 7, 22, "#f2f2f2") for i in range(8)],
                R(2, 52, 16, 9, "#f2f2ee"), C(6, 61, 2.4, "#222"), C(15, 61, 2.4, "#222"),
                *fig(26, 84, 40, "#f4f4f0", step=7, hair="#6b4a2b"), *fig(44, 84, 40, "#1c1c1c", step=7, hair="#5a3c22"),
                *fig(62, 84, 40, "#3d3d40", step=7, hair="#3a2a1a"), *fig(80, 84, 40, "#405a80", step=7, hair="#3a2a1a")])

    crowd = []
    for row in range(4):
        for i in range(12):
            crowd.append(C(4 + i * 8.4 + (row % 2) * 4, 10 + row * 9, 4, SKIN[(i + row) % 5]))
    S["sgt-pepper"] = dict(bg="#5f9fd6", scene="A packed crowd of faces fills the top. In front, four figures in bright uniforms stand behind a large drum, above a bed of red and yellow flowers.",
        shapes=[R(0, 0, 100, 100, "#5f9fd6"), *crowd, *fig(30, 70, 34, "#f2c12e"), *fig(43, 70, 34, "#3a7bd5"),
                *fig(57, 70, 34, "#e85d9a"), *fig(70, 70, 34, "#e0412b"), C(50, 74, 13, "#efe6cf"),
                C(50, 74, 10, "#d84a3a"), C(50, 74, 8, "#efe6cf"), R(0, 86, 100, 14, "#3d7a2e"),
                *[C(6 + i * 9, 90, 3.5, "#e0412b" if i % 2 else "#f2c12e") for i in range(11)]])

    S["velvet-underground-nico"] = dict(bg="#f6f3ea", scene="A single banana lies diagonally on a plain white field, its tip a darker brown.",
        shapes=[R(0, 0, 100, 100, "#f6f3ea"),
                P([(24, 72), (34, 58), (48, 44), (64, 32), (78, 26), (82, 30), (70, 40), (56, 54), (42, 68), (30, 80)], "#f3d23b"),
                P([(78, 26), (84, 20), (87, 23), (82, 30)], "#6b4a1f"), P([(24, 72), (30, 80), (25, 82), (21, 76)], "#8a6a2a"),
                L([(30, 74), (46, 58), (62, 44), (76, 32)], 1.2, "#c9a82a")])

    fan = ["#e0412b", "#f28c28", "#f2d22e", "#4caf50", "#2f7bd8", "#7b4fc4"]
    S["dark-side-of-the-moon"] = dict(bg="#050505", scene="A triangle sits on a black field. A thin white line comes in from the left and leaves the triangle as a fan of six colored bands.",
        shapes=[R(0, 0, 100, 100, "#050505"), L([(0, 62), (44, 50)], 1.6, "#f2f2f2"),
                *[P([(57, 47 + i * 1.2), (100, 40 + i * 5), (100, 45 + i * 5), (57, 48.2 + i * 1.2)], c) for i, c in enumerate(fan)],
                L([(50, 28), (70, 66), (30, 66), (50, 28)], 1.8, "#c9c9c9")])

    S["led-zeppelin-iv"] = dict(bg="#c7bb9f", scene="A framed picture hangs on a wall with peeling paper. Inside the frame, a bent old figure carries a bundle of sticks on their back.",
        shapes=[R(0, 0, 100, 100, "#c7bb9f"), E(18, 80, 18, 12, "#8f8366"), E(85, 22, 14, 10, "#9b8f72"),
                R(22, 16, 56, 66, "#5a4a30"), R(26, 20, 48, 58, "#a8986e"), R(26, 60, 48, 18, "#7d7450"),
                P([(44, 70), (48, 44), (58, 40), (62, 52), (60, 70)], "#4a3a26"), C(46, 40, 4, "#6e5a3e"),
                L([(50, 36), (70, 30)], 2.5, "#6b5530"), L([(50, 38), (71, 35)], 2.5, "#6b5530"), L([(52, 34), (68, 26)], 2.5, "#6b5530"),
                L([(42, 46), (40, 72)], 1.2, "#3a2c1c")])

    S["rumours"] = dict(bg="#f1ede4", scene="Two figures pose mid-dance on a pale field: a tall one in dark trousers on the left, and one in a flowing black dress with a raised knee on the right. Dark curly marks run across the top.",
        shapes=[R(0, 0, 100, 100, "#f1ede4"), *[E(14 + i * 9, 10, 4, 5, "#1c1c1c") for i in range(8)],
                *fig(36, 92, 74, "#efe9dc", legs="#1c1c1c", hair="#4a3622"),
                P([(56, 40), (68, 40), (78, 88), (50, 90)], "#151515"), C(62, 32, 7, "#efd2b4"), E(62, 26, 9, 6, "#d8b46a"),
                L([(66, 70), (82, 60)], 5, "#efd2b4"), L([(57, 44), (44, 52)], 4, "#efd2b4")])

    S["aladdin-sane"] = dict(bg="#f2ebe6", scene="A pale face with closed eyes and short red-orange hair, cut diagonally by a red lightning bolt edged in blue.",
        shapes=[R(0, 0, 100, 100, "#f2ebe6"), E(50, 58, 26, 34, "#efd0bd"), E(50, 26, 30, 16, "#e36a2c"),
                P([(36, 22), (52, 40), (44, 42), (60, 62), (50, 62), (66, 84), (40, 56), (48, 56), (30, 36), (40, 34)], "#2b6fb3"),
                P([(38, 24), (52, 40), (46, 42), (60, 62), (52, 62), (64, 82), (42, 56), (49, 56), (32, 36), (42, 34)], "#d8262e"),
                L([(36, 56), (44, 57)], 1.2, "#8a5a44"), L([(56, 57), (64, 56)], 1.2, "#8a5a44"), E(50, 80, 7, 2, "#c98a7a")])

    S["goodbye-yellow-brick-road"] = dict(bg="#3f7cc4", scene="A figure in tall platform boots steps out of a poster on a wall, onto a glowing yellow road that runs away into the distance.",
        shapes=[R(0, 0, 100, 100, "#3f7cc4"), R(0, 60, 100, 40, "#2a4a2a"), P([(36, 100), (64, 100), (54, 60), (46, 60)], "#f2cc2e"),
                R(8, 18, 34, 46, "#e8e2cf"), R(10, 20, 30, 42, "#7ab0e0"), *fig(26, 72, 46, "#f0f0f0", legs="#d8262e", hair="#7a4a22"),
                R(20, 68, 5, 6, "#d8262e"), R(27, 68, 5, 6, "#d8262e"), C(80, 20, 8, "#f6e9a0")])

    S["breakfast-in-america"] = dict(bg="#e9873a", scene="A smiling waitress in a white uniform holds a glass of orange juice high like a torch, in front of a skyline made of small boxes and bottles, under an orange sky.",
        shapes=[R(0, 0, 100, 100, "#e9873a"), *[R(4 + i * 10, 64 - (i * 7) % 18, 8, 40, c) for i, c in enumerate(["#d9d4c8", "#b9b2a4", "#c9c2b2", "#e0dbd0", "#aaa398", "#d4cdbe", "#bfb8aa", "#cfc8b9", "#b0a999", "#dcd6c9"])],
                R(0, 88, 100, 12, "#5a4d44"), *fig(50, 92, 62, "#f6f4ef", hair="#d8a040"),
                L([(57, 52), (64, 26)], 5, "#efd2b4"), R(60, 16, 8, 11, "#f28c28"), R(40, 52, 7, 9, "#7aa0c8")])

    S["london-calling"] = dict(bg="#111111", scene="A black-and-white figure bends low and swings a guitar down toward the floor. A pink bar runs down the left edge and a green bar along the bottom.",
        shapes=[R(0, 0, 100, 100, "#111111"), R(0, 0, 12, 100, "#f19ac0"), R(0, 86, 100, 14, "#62b562"),
                *[R(2, 6 + i * 16, 8, 10, "#111") for i in range(5)], *[R(16 + i * 16, 88, 10, 10, "#111") for i in range(5)],
                P([(44, 30), (62, 24), (70, 50), (56, 62), (46, 52)], "#d8d8d8"), C(58, 20, 6, "#bdbdbd"),
                L([(48, 60), (40, 80)], 5, "#9a9a9a"), L([(58, 60), (66, 80)], 5, "#9a9a9a"),
                L([(46, 40), (24, 72)], 3, "#efefef"), E(22, 76, 7, 4, "#cfcfcf")])

    S["tapestry"] = dict(bg="#6e5340", scene="A woman in a gray sweater sits in a sunny window nook with a cat beside her. A woven wall hanging covers the wall to her right.",
        shapes=[R(0, 0, 100, 100, "#6e5340"), R(6, 10, 40, 56, "#efe6c9"), L([(26, 10), (26, 66)], 1.5, "#8a7a5a"), L([(6, 38), (46, 38)], 1.5, "#8a7a5a"),
                R(58, 8, 36, 52, "#b8463a"), R(62, 12, 28, 10, "#e0b24a"), R(62, 26, 28, 10, "#4a7a5a"), R(62, 40, 28, 14, "#3a4a7a"),
                R(0, 70, 100, 30, "#4a3a2c"), P([(24, 82), (46, 82), (44, 54), (26, 54)], "#8f8f8f"), C(35, 46, 7, "#d8b08a"), E(35, 40, 9, 5, "#8a5a2a"),
                L([(28, 82), (22, 94)], 5, "#3a3a4a"), L([(42, 82), (48, 94)], 5, "#3a3a4a"), E(60, 88, 7, 4, "#c9a272"), C(66, 84, 3, "#c9a272")])

    waves = []
    for i in range(22):
        y = 18 + i * 3.3
        pts = []
        for k in range(21):
            x = 22 + k * 2.8
            mid = 1 - abs(k - 10) / 10
            bump = mid ** 2 * (6 + ((i * 7 + k * 3) % 5)) * (1 if k % 3 else 0.7)
            pts.append((x, y - bump))
        waves.append(P(pts + [(78, y + 2), (22, y + 2)], "#050505"))
        waves.append(L(pts, 0.6, "#efefef"))
    S["unknown-pleasures"] = dict(bg="#050505", scene="About twenty thin white lines are stacked on a black field. Each line is flat at the edges and spikes into jagged peaks in the middle.",
        shapes=[R(0, 0, 100, 100, "#050505"), *waves])

    S["thriller"] = dict(bg="#efe9e0", scene="A figure in a white suit reclines across the bottom of a pale, warmly lit room, with a small orange striped cat by the knee.",
        shapes=[R(0, 0, 100, 100, "#efe9e0"), R(0, 70, 100, 30, "#e2d6c2"), P([(18, 70), (74, 62), (78, 74), (20, 80)], "#fafaf6"),
                C(16, 60, 7, "#8d5a3b"), E(16, 54, 7, 4, "#1c1c1c"), L([(76, 70), (92, 76)], 5, "#fafaf6"), L([(20, 70), (34, 56)], 4, "#fafaf6"),
                E(62, 56, 10, 6, "#e08a2a"), C(70, 52, 4.5, "#e08a2a"), *[L([(56 + i * 4, 51), (57 + i * 4, 61)], 1, "#1c1c1c") for i in range(3)]])

    S["purple-rain"] = dict(bg="#4c2276", scene="A rider on a motorcycle sits in a thick purple haze, the bike's headlight glowing in the gloom.",
        shapes=[R(0, 0, 100, 100, "#4c2276"), E(50, 40, 46, 30, "#7a3ea8"), C(24, 76, 11, "#1a1020"), C(76, 76, 11, "#1a1020"),
                C(24, 76, 5, "#5a4a6a"), C(76, 76, 5, "#5a4a6a"), P([(26, 70), (70, 66), (80, 72), (60, 76), (30, 76)], "#2a1a3a"),
                *fig(52, 68, 40, "#6a2a8a", legs="#2a1a3a", hair="#1a1010"), C(84, 64, 5, "#f8f0c8"), R(0, 88, 100, 12, "#2c1440")])

    S["like-a-virgin"] = dict(bg="#ece6e1", scene="A figure in a white wedding dress reclines on rumpled pale satin, looking straight out, with a dark belt buckle at the waist.",
        shapes=[R(0, 0, 100, 100, "#ece6e1"), E(30, 30, 30, 18, "#d9d1cb"), E(76, 74, 30, 20, "#d6cec7"),
                E(54, 64, 34, 20, "#fbf9f6"), P([(36, 40), (60, 36), (64, 56), (40, 60)], "#fbf9f6"), C(44, 30, 8, "#efd2b4"),
                E(42, 24, 11, 7, "#6a4a2a"), R(48, 50, 10, 4, "#1c1c1c"), C(53, 52, 2.2, "#b8b8b8")])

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

    S["low-end-theory"] = dict(bg="#0b0b0b", scene="A figure on a black field is broken into overlapping blocks of orange, olive green and black, traced with thin light lines.",
        shapes=[R(0, 0, 100, 100, "#0b0b0b"), P([(30, 20), (56, 14), (70, 40), (62, 88), (34, 90), (26, 56)], "#2a2a22"),
                P([(30, 20), (56, 14), (52, 44), (28, 48)], "#e2582c"), P([(52, 44), (70, 40), (66, 70), (48, 72)], "#7a8a3a"),
                P([(28, 48), (52, 44), (48, 72), (32, 76)], "#c43a1a"), C(48, 10, 7, "#2a2a22"),
                L([(30, 20), (56, 14), (70, 40), (62, 88), (34, 90), (26, 56), (30, 20)], 0.7, "#e6e0c8")])

    blocks = [R(4 + i * 12, 58 - (i % 3) * 8, 10, 46, "#7c7c80" if i % 2 else "#9a9aa0") for i in range(8)]
    S["illmatic"] = dict(bg="#6a6e78", scene="A child's face, large and faded, floats above a curved, fish-eye view of tall brick apartment blocks.",
        shapes=[R(0, 0, 100, 100, "#6a6e78"), *blocks, *[R(6 + i * 12, 62 - (i % 3) * 8 + k * 8, 6, 3, "#3c3e44") for i in range(8) for k in range(4)],
                E(50, 34, 24, 28, "#8a5a3b"), E(41, 32, 3.5, 2.5, "#1c1c1c"), E(59, 32, 3.5, 2.5, "#1c1c1c"), E(50, 50, 6, 2, "#5a3020")])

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

    S["american-idiot"] = dict(bg="#0a0a0a", scene="On a black field, a pale hand reaches up from the bottom gripping a red, heart-shaped hand grenade.",
        shapes=[R(0, 0, 100, 100, "#0a0a0a"), P([(40, 100), (58, 100), (60, 70), (42, 70)], "#d9d6d0"),
                E(50, 68, 12, 7, "#d9d6d0"), P([(50, 66), (30, 40), (34, 24), (44, 22), (50, 30), (56, 22), (66, 24), (70, 40)], "#c8161d"),
                R(47, 16, 6, 6, "#9a9a9a"), L([(52, 18), (62, 10)], 1.5, "#9a9a9a")])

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

    S["back-to-black"] = dict(bg="#d7d1c6", scene="A seated figure in a short black dress, with a tall beehive of dark hair, sits on a plain chair against a pale wall.",
        shapes=[R(0, 0, 100, 100, "#d7d1c6"), R(30, 60, 40, 5, "#5a4632"), L([(34, 64), (34, 96)], 2.5, "#5a4632"), L([(66, 64), (66, 96)], 2.5, "#5a4632"),
                R(62, 30, 4, 34, "#5a4632"), P([(40, 34), (58, 34), (62, 64), (38, 64)], "#141414"),
                L([(44, 64), (40, 94)], 4, "#e8c8b0"), L([(54, 64), (58, 94)], 4, "#e8c8b0"), C(49, 26, 7, "#e8c8b0"), E(49, 12, 10, 12, "#141414")])

    crowd2 = []
    for i in range(11):
        crowd2 += fig(8 + i * 8.4, 92 - (i % 2) * 4, 40 + (i % 3) * 4, ["#1c1c1c", "#3a3a3a", "#595959"][i % 3], head="#5a5a5a")
    S["to-pimp-a-butterfly"] = dict(bg="#bdbdbd", scene="A black-and-white snapshot of a crowd of people posed shoulder to shoulder on a lawn in front of a large white building with columns.",
        shapes=[R(0, 0, 100, 100, "#9a9a9a"), R(10, 10, 80, 44, "#eeeeee"), P([(10, 10), (50, 0), (90, 10)], "#e0e0e0"),
                *[R(18 + i * 13, 18, 3, 36, "#c4c4c4") for i in range(6)], R(0, 54, 100, 46, "#3c3c3c"), *crowd2])

    S["lemonade"] = dict(bg="#1c1c1c", scene="A black-and-white portrait of a person in a thick pale fur coat, braided hair, head bowed with a downward gaze.",
        shapes=[R(0, 0, 100, 100, "#1c1c1c"), E(50, 84, 44, 30, "#d8d4cc"), E(30, 76, 14, 18, "#e6e2da"), E(70, 76, 14, 18, "#e6e2da"),
                E(50, 40, 15, 20, "#7a7470"), *[L([(38 + i * 4, 22), (39 + i * 4, 34)], 1.6, "#2a2a2a") for i in range(7)],
                L([(43, 44), (47, 45)], 1.2, "#2a2a2a"), L([(53, 45), (57, 44)], 1.2, "#2a2a2a")])

    S["igor"] = dict(bg="#f2a3c4", scene="A head-and-shoulders portrait on a flat, bright pink field: a blonde bob wig, a dark suit, and eyes glancing sideways.",
        shapes=[R(0, 0, 100, 100, "#f2a3c4"), P([(14, 100), (24, 74), (76, 74), (86, 100)], "#161616"), P([(44, 74), (56, 74), (50, 90)], "#f4f4f4"),
                E(50, 50, 16, 20, "#7a4a2e"), P([(30, 60), (30, 30), (50, 20), (70, 30), (70, 60), (62, 58), (62, 36), (38, 36), (38, 58)], "#f4d548"),
                E(44, 48, 3, 2, "#f4f4f4"), E(56, 48, 3, 2, "#f4f4f4"), C(46, 48, 1.4, "#111"), C(58, 48, 1.4, "#111")])

    S["when-we-all-fall-asleep"] = dict(bg="#2a2a2c", scene="In a dark room, a figure in loose white clothes sits on the edge of a white bed, dark hair falling forward, eyes pale and blank.",
        shapes=[R(0, 0, 100, 100, "#2a2a2c"), P([(8, 60), (92, 54), (96, 72), (12, 80)], "#ecebe6"), R(10, 78, 4, 18, "#cfcfc8"), R(90, 70, 4, 22, "#cfcfc8"),
                P([(38, 34), (60, 34), (64, 66), (34, 66)], "#f4f4f0"), L([(40, 66), (36, 92)], 6, "#f4f4f0"), L([(56, 66), (60, 92)], 6, "#f4f4f0"),
                C(49, 26, 8, "#e6d2c2"), E(49, 22, 11, 9, "#141414"), C(46, 27, 1.6, "#f8f8f8"), C(52, 27, 1.6, "#f8f8f8")])

    S["after-hours"] = dict(bg="#c4141b", scene="On a solid red field, a figure in a red jacket shows a face wrapped in white bandages and a wide grin.",
        shapes=[R(0, 0, 100, 100, "#c4141b"), P([(12, 100), (24, 70), (76, 70), (88, 100)], "#8e0c12"), E(50, 44, 18, 24, "#8a5a3b"),
                R(34, 34, 32, 6, "#f0ece4"), R(36, 56, 28, 5, "#f0ece4"), P([(52, 22), (60, 22), (40, 60), (34, 58)], "#f0ece4"),
                E(50, 52, 8, 3, "#f4f4f4"), E(50, 22, 18, 7, "#1a1010")])

    S["sos"] = dict(bg="#8b97a1", scene="A tiny figure in a dark wetsuit sits at the far end of a long white diving board, above a wide gray sea under a gray sky.",
        shapes=[R(0, 0, 100, 100, "#a4adb4"), R(0, 52, 100, 48, "#6c7a86"), *[L([(0, 60 + i * 8), (100, 58 + i * 8)], 0.6, "#8a98a4") for i in range(5)],
                P([(0, 54), (66, 50), (66, 53), (0, 58)], "#f2f2f0"), R(4, 56, 6, 40, "#d8d8d4"),
                C(62, 42, 2.8, "#1a1a1a"), P([(59, 45), (65, 45), (66, 50), (58, 50)], "#1a1a1a")])
    return S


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
    ("tapestry", "Tapestry", "Carole King", 1971, "pop", "Tapestry_(Carole_King_album)", "A woman sits in a sunny window nook with a cat, beside a woven wall hanging.", [], []),
    ("unknown-pleasures", "Unknown Pleasures", "Joy Division", 1979, "rock", "Unknown_Pleasures", "Stacked white waveform lines peak in the middle of a black field.", [], []),
    ("thriller", "Thriller", "Michael Jackson", 1982, "pop", "Thriller_(album)", "A reclining figure in a white suit, a tiger cub by the knee, in a warm, pale room.", [], ["mj"]),
    ("purple-rain", "Purple Rain", "Prince", 1984, "pop", "Purple_Rain_(album)", "A rider on a motorcycle swallowed by purple haze.", [], ["prince and the revolution"]),
    ("like-a-virgin", "Like a Virgin", "Madonna", 1984, "pop", "Like_a_Virgin_(album)", "A figure in a white wedding dress reclines on rumpled satin, looking at the camera.", [], []),
    ("master-of-puppets", "Master of Puppets", "Metallica", 1986, "metal", "Master_of_Puppets", "Rows of white crosses, red strings rising from them to hands in a burning sky.", [], []),
    ("low-end-theory", "The Low End Theory", "A Tribe Called Quest", 1991, "hip-hop", "The_Low_End_Theory", "A figure broken into overlapping blocks of orange, olive and black.", ["low end theory"], ["tribe called quest", "atcq", "tribe"]),
    ("illmatic", "Illmatic", "Nas", 1994, "hip-hop", "Illmatic", "A child's face floats above a fish-eye view of tall apartment blocks.", [], []),
    ("weezer-blue", "Weezer", "Weezer", 1994, "rock", "Weezer_(Blue_Album)", "Five people in a row against a flat, bright blue wall.", ["blue album", "the blue album", "weezer blue", "weezer blue album"], []),
    ("miseducation", "The Miseducation of Lauryn Hill", "Lauryn Hill", 1998, "r&b", "The_Miseducation_of_Lauryn_Hill", "A portrait carved into the wood-grain lid of a school desk.", ["miseducation", "miseducation of lauryn hill"], []),
    ("american-idiot", "American Idiot", "Green Day", 2004, "punk", "American_Idiot", "A hand grips a red, heart-shaped hand grenade on a black field.", [], []),
    ("demon-days", "Demon Days", "Gorillaz", 2005, "alternative", "Demon_Days", "Four cartoon faces in black hoods, one per square panel.", [], []),
    ("graduation", "Graduation", "Kanye West", 2007, "hip-hop", "Graduation_(album)", "A small bear seen from behind faces a sunset and a candy-colored city.", [], ["kanye", "ye"]),
    ("back-to-black", "Back to Black", "Amy Winehouse", 2006, "soul", "Back_to_Black", "A seated figure in a black dress with a tall beehive of hair, on a plain chair.", [], []),
    ("to-pimp-a-butterfly", "To Pimp a Butterfly", "Kendrick Lamar", 2015, "hip-hop", "To_Pimp_a_Butterfly", "A black-and-white crowd posed on a lawn in front of a white columned building.", ["tpab"], ["kendrick"]),
    ("lemonade", "Lemonade", "Beyoncé", 2016, "r&b", "Lemonade_(Beyonc%C3%A9_album)", "A black-and-white portrait in a fur coat, braided hair, head bowed.", [], []),
    ("igor", "Igor", "Tyler, the Creator", 2019, "hip-hop", "Igor_(album)", "A blonde bob wig, a dark suit and a sideways glance on a bright pink field.", [], ["tyler the creator", "tyler"]),
    ("when-we-all-fall-asleep", "When We All Fall Asleep, Where Do We Go?", "Billie Eilish", 2019, "pop", "When_We_All_Fall_Asleep,_Where_Do_We_Go%3F", "A figure in white sits on the edge of a white bed in a dark room, eyes blank.", ["when we all fall asleep", "wwafawdwg"], ["billie"]),
    ("after-hours", "After Hours", "The Weeknd", 2020, "r&b", "After_Hours_(album)", "A grinning face wrapped in white bandages, a red jacket, a solid red field.", [], ["weeknd"]),
    ("sos", "SOS", "SZA", 2022, "r&b", "SOS_(SZA_album)", "A tiny figure in a dark wetsuit at the end of a diving board over a gray sea.", ["s.o.s."], []),
]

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
]

# Launch order: mixes decades and genres, and keeps the two Beatles records three weeks apart.
ORDER = [
    "dark-side-of-the-moon", "illmatic", "rumours", "after-hours", "abbey-road", "back-to-black", "master-of-puppets",
    "igor", "tapestry", "american-idiot", "low-end-theory", "aladdin-sane", "sos", "london-calling",
    "thriller", "weezer-blue", "velvet-underground-nico", "graduation", "like-a-virgin", "unknown-pleasures", "lemonade",
    "breakfast-in-america", "demon-days", "sgt-pepper", "miseducation", "purple-rain", "when-we-all-fall-asleep",
    "goodbye-yellow-brick-road", "to-pimp-a-butterfly", "led-zeppelin-iv",
]
START = "2026-12-07"  # a Monday; before it the page leads with Practice
