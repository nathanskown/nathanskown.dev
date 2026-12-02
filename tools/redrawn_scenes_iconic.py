"""Redrawn: 20 more iconic covers (added December 2026). Same rules and primitives as redrawn_scenes.py:
original hand-written diagrams of each cover's big shapes, never traced from the sleeve, and the `scene` text never
names the album, the artist, or a famous person or place.
"""
import math

from redrawn_scenes import R, C, E, P, L, B, SL, ribbon, fig


def squiggle(x, y, n, step, h, w, c):
    """A run of looping marks that reads as lettering without spelling anything."""
    return [SL([(x + i * step, y), (x + i * step + step * .3, y - h), (x + i * step + step * .6, y - h * .2),
                (x + i * step + step * .85, y - h * .8)], w, c) for i in range(n)]


def blocks(x, y, n, step, w, h, c):
    """Chunky block letters (no real words)."""
    return [R(x + i * step, y, w, h, c) for i in range(n)]


def add_iconic(S):
    # 1 -------------------------------------------------------------------------------------------------------------
    flames = [B([(58, 92), (54, 74), (52, 56), (55, 42), (58, 32), (61, 22), (64, 30), (67, 18), (70, 34), (73, 44), (74, 60), (72, 78), (70, 92)], "#e8621e"),
              B([(60, 88), (57, 70), (58, 52), (61, 40), (64, 32), (67, 42), (70, 54), (70, 72), (68, 88)], "#f4a52a")]
    tongues = [B([(54, 60), (56, 44), (58, 50), (60, 34), (63, 42), (66, 30), (69, 44), (72, 38), (72, 58), (63, 62)], "#f08a26"),
               B([(57, 50), (59, 40), (61, 46), (63, 36), (65, 46), (67, 40), (68, 52), (62, 54)], "#f6d24a"),
               B([(60, 30), (62, 22), (64, 28), (66, 20), (67, 30), (63, 33)], "#f6d24a"),
               B([(56, 70), (58, 62), (60, 68), (59, 76)], "#f6d24a")]
    S["wish-you-were-here"] = dict(bg="#cfc8b6", scene="On an empty studio lot, two men in dark business suits shake hands. One of them is on fire, flames rising from his body, and neither seems to notice.",
        shapes=[R(0, 0, 100, 58, "#cfc8b6"), R(0, 30, 28, 30, "#8c877c"), R(72, 24, 28, 36, "#9a948a"),
                *[R(4 + i * 8, 36 + j * 9, 4, 5, "#6c675e") for i in range(3) for j in range(2)],
                *[R(76 + i * 8, 30 + j * 9, 4, 5, "#7a746a") for i in range(3) for j in range(3)],
                R(0, 58, 100, 42, "#8f8574"), *[L([(0, 70 + i * 9), (100, 66 + i * 9)], .4, "#7f7666") for i in range(4)],
                flames[0],
                *fig(37, 94, 64, "#2e2e31", hair="#3a2a1a", face=1, shoes="#141414"),
                *fig(63, 94, 64, "#2e2e31", hair="#6a4a2a", face=-1, shoes="#141414"),
                L([(44.5, 48), (48, 58), (50, 64)], 4, "#2e2e31"), L([(55.5, 48), (52, 58), (50, 64)], 4, "#2e2e31"),
                C(50, 64.5, 2.4, "#e8c3a0"), flames[1], *tongues,
                R(35.6, 43.6, 2.8, 8, "#f2f0ea"), P([(37, 44), (36, 52), (38, 52)], "#5a1a1a")])

    # 2 -------------------------------------------------------------------------------------------------------------
    stripes = [R(x, 0, 7.7, 100, "#c8202e" if i % 2 == 0 else "#f2ece0") for i, x in enumerate([k * 7.7 for k in range(13)])]
    S["born-in-the-usa"] = dict(bg="#c8202e", scene="A close crop from behind: a white T-shirt tucked into faded blue jeans, a red cap stuffed in the back pocket, against broad upright red and white stripes.",
        shapes=[R(0, 0, 100, 100, "#c8202e"), *stripes,
                B([(16, 0), (84, 0), (86, 30), (14, 30)], "#f4f2ec"), L([(30, 6), (36, 26)], .5, "#d8d4ca"), L([(70, 8), (64, 28)], .5, "#d8d4ca"),
                B([(13, 30), (50, 32), (87, 30), (90, 56), (88, 84), (80, 100), (20, 100), (12, 84), (10, 56)], "#6f8fb8"),
                R(12, 28, 76, 5, "#5d7ea8"), *[R(x, 27, 2.4, 8, "#5d7ea8") for x in (20, 36, 62, 78)],
                L([(50, 33), (50, 52), (51, 100)], .8, "#4a6a92"),
                SL([(14, 60), (30, 66), (48, 62)], .6, "#4a6a92"), SL([(52, 62), (70, 66), (86, 60)], .6, "#4a6a92"),
                P([(20, 46), (42, 44), (43, 66), (32, 72), (21, 66)], "#7d9cc4"), P([(58, 44), (80, 46), (79, 66), (68, 72), (57, 66)], "#7d9cc4"),
                L([(20, 46), (42, 44)], .5, "#c8a050"), L([(58, 44), (80, 46)], .5, "#c8a050"),
                B([(60, 38), (70, 34), (80, 38), (80, 50), (70, 54), (60, 50)], "#c8202e"), E(64, 50, 7, 3, "#a8161f"),
                L([(66, 36), (72, 46)], .5, "#8a1018"), *[E(x, y, 4, 3, "#9ab4d4") for x, y in ((30, 84), (72, 86), (40, 40))]])

    # 3 -------------------------------------------------------------------------------------------------------------
    S["kind-of-blue"] = dict(bg="#0c2633", scene="A teal-tinted photo of a musician in profile, eyes closed and head bowed, playing a trumpet that angles down and to the right. Pale lettering sits in the top corner.",
        shapes=[R(0, 0, 100, 100, "#0c2633"), R(0, 0, 100, 100, "#123444"), E(30, 50, 40, 46, "#0f2e3d"),
                *blocks(6, 6, 4, 6, 4, 6, "#7ac6d8"), *squiggle(6, 20, 5, 5, 4, .8, "#d8eef2"),
                B([(22, 100), (24, 78), (34, 70), (52, 72), (62, 84), (64, 100)], "#1d4a5c"), P([(36, 72), (46, 72), (42, 86)], "#e6f2f4"),
                R(36, 58, 10, 14, "#3d7486"), B([(26, 40), (30, 26), (42, 22), (54, 30), (57, 42), (54, 54), (48, 62), (36, 62), (28, 54)], "#4a8496"),
                B([(26, 40), (28, 28), (40, 22), (50, 24), (44, 28), (32, 32)], "#0a1e28"), SL([(44, 40), (48, 41), (51, 40)], .7, "#0a1e28"),
                L([(53, 51), (66, 60), (78, 68)], 2.2, "#a8d6e0"), B([(76, 62), (90, 66), (94, 76), (82, 78), (74, 72)], "#c4e6ec"),
                E(86, 72, 5, 4, "#4a8496"), R(62, 54, 6, 2.6, "#a8d6e0"), *[R(63 + i * 2, 50, 1, 5, "#c4e6ec") for i in range(3)],
                B([(58, 60), (66, 56), (70, 62), (64, 68), (58, 66)], "#4a8496"), C(54, 52, 2.2, "#2a5a6a")])

    # 4 -------------------------------------------------------------------------------------------------------------
    S["freewheelin"] = dict(bg="#b8b2a4", scene="A young couple walks arm in arm down the middle of a snowy city street toward the camera, he hunched in a suede jacket with hands in his pockets, she in a green coat. Parked cars and brownstones line the street.",
        shapes=[R(0, 0, 100, 100, "#b8b2a4"), R(0, 0, 100, 40, "#c8c4ba"),
                P([(0, 0), (26, 0), (30, 62), (0, 74)], "#5a4636"), P([(100, 0), (74, 0), (70, 62), (100, 74)], "#6a5444"),
                *[R(4 + (i % 2) * 10, 8 + (i // 2) * 14, 6, 9, "#3a2c22") for i in range(8)], *[R(78 + (i % 2) * 10, 8 + (i // 2) * 14, 6, 9, "#42342a") for i in range(8)],
                P([(30, 62), (70, 62), (100, 100), (0, 100)], "#ece9e2"), P([(46, 62), (54, 62), (60, 100), (40, 100)], "#d8d4cc"),
                B([(0, 70), (8, 64), (20, 64), (26, 70), (26, 78), (0, 80)], "#3a3c42"), B([(76, 66), (90, 62), (100, 64), (100, 76), (78, 76)], "#4a3a32"),
                B([(2, 63), (10, 61), (20, 62), (24, 66), (2, 66)], "#f4f2ee"),
                *fig(43, 96, 58, "#9a6e40", legs="#2e3240", hair="#5a3e26", face=1, shoes="#2a2420"),
                *fig(56, 96, 54, "#4f6e4e", legs="#3a3a3a", hair="#b07a3e", hair_len=9, face=-1, shoes="#2a2420"),
                L([(51, 56), (48, 60)], 3.4, "#4f6e4e"), C(36.5, 66, 2, "#7a5432"), C(49.5, 66, 2, "#7a5432")])

    # 5 -------------------------------------------------------------------------------------------------------------
    brick = [L([(0, y), (100, y)], .45, "#6a6a6a") for y in range(4, 100, 5)] + \
            [L([(x + (5 if (y // 5) % 2 else 0), y), (x + (5 if (y // 5) % 2 else 0), y + 5)], .4, "#6a6a6a") for y in range(4, 95, 5) for x in range(0, 100, 10)]
    band = []
    for x, h, hl in ((19, 82, 12), (39, 86, 9), (61, 84, 11), (81, 80, 7)):
        band += fig(x, 102, h, "#151515", legs="#8e8e8e", head="#cfcfcf", hair="#141414", hair_len=hl, shoes="#2a2a2a")
        band += [P([(x - 2.4, 102 - h * .76), (x + 2.4, 102 - h * .76), (x, 102 - h * .6)], "#e4e4e4"), L([(x - 6, 102 - h * .7), (x - 2, 102 - h * .52)], .5, "#555")]
    S["ramones"] = dict(bg="#9a9a9a", scene="A grainy black-and-white photo of four young men in black leather jackets, ripped jeans and sneakers, slouching in a row against a brick wall.",
        shapes=[R(0, 0, 100, 100, "#9a9a9a"), *brick, B([(0, 40), (30, 30), (70, 34), (100, 40), (100, 100), (0, 100)], "#8a8a8a"), *band],
        coarse=[R(0, 0, 100, 100, "#9a9a9a"), *[L([(0, y), (100, y)], 1, "#727272") for y in range(6, 100, 8)], *band])

    # 6 -------------------------------------------------------------------------------------------------------------
    sky = [R(0, y, 100, 7, c) for y, c in ((0, "#1d2440"), (7, "#2a2c4a"), (14, "#4a3a54"), (21, "#7a4a52"), (28, "#a85a48"), (35, "#d07a42"), (42, "#e89a4a"), (49, "#f0b85a"))]
    palms = []
    for x0, top, lean in ((12, 8, -4), (24, 14, 3), (78, 10, -3), (90, 6, 5), (64, 22, 2)):
        tx = x0 + lean
        palms.append(SL([(x0, 100), (x0 + lean * .4, 60), (tx, top)], 1.4, "#1a120e"))
        for a in range(0, 360, 40):
            r = math.radians(a)
            palms.append(SL([(tx, top), (tx + math.cos(r) * 5, top + math.sin(r) * 2.5 - 1.5), (tx + math.cos(r) * 9, top + math.sin(r) * 4 + 2)], .9, "#1a120e"))
    S["hotel-california"] = dict(bg="#e89a4a", scene="A grand old hotel at dusk, its windows glowing warm yellow, seen through tall, thin palm trees silhouetted against an orange and violet sky.",
        shapes=[R(0, 0, 100, 100, "#1d2440"), *sky, R(0, 56, 100, 44, "#2a1c18"),
                R(14, 50, 72, 24, "#4a3028"), R(40, 38, 20, 36, "#56362c"), P([(38, 38), (62, 38), (50, 30)], "#3a241e"),
                *[R(18 + i * 6, 54 + j * 6, 3, 3, "#f2c46a") for i in range(11) for j in range(3) if (i * 3 + j) % 4],
                *[R(43 + i * 5, 42 + j * 6, 2.6, 3, "#f6d27a") for i in range(3) for j in range(4)],
                R(0, 74, 100, 26, "#1a120e"), *palms, E(50, 86, 30, 3, "#2a1c18")])

    # 7 -------------------------------------------------------------------------------------------------------------
    S["bat-out-of-hell"] = dict(bg="#a8281c", scene="Under a blood-red sky, a long-haired rider on a gleaming motorcycle bursts up out of a broken grave in the ground, while a huge dark winged creature perches on a tall tower behind.",
        shapes=[R(0, 0, 100, 100, "#a8281c"), R(0, 0, 100, 30, "#7a1a16"), C(24, 22, 10, "#f2c46a"), C(24, 22, 7, "#f8e2a0"),
                R(74, 18, 14, 60, "#2a1414"), P([(72, 18), (90, 18), (81, 6)], "#2a1414"),
                P([(81, 12), (60, 2), (66, 10), (58, 14), (68, 16), (62, 22), (81, 16), (100, 22), (94, 16), (100, 12), (96, 8), (100, 2)], "#140a0a"),
                C(81, 12, 2.6, "#140a0a"), C(80, 11.4, .5, "#f2c43a"), C(82, 11.4, .5, "#f2c43a"),
                P([(0, 72), (30, 64), (60, 70), (100, 66), (100, 100), (0, 100)], "#3a1c14"),
                P([(18, 82), (30, 70), (52, 68), (66, 76), (58, 90), (26, 92)], "#140a08"),
                *[P([(x, y), (x + 4, y - 3), (x + 6, y + 1), (x + 2, y + 3)], "#5a3a2a") for x, y in ((14, 78), (62, 70), (8, 90), (70, 84), (36, 94))],
                C(30, 66, 9, "#151515"), C(30, 66, 5, "#8a8a8a"), C(56, 46, 9, "#151515"), C(56, 46, 5, "#8a8a8a"),
                B([(30, 64), (40, 52), (52, 44), (60, 44), (54, 54), (40, 64)], "#c8c8d0"), B([(36, 58), (44, 50), (50, 54), (42, 62)], "#e8e8f0"),
                L([(56, 46), (60, 36)], 1.6, "#d8d8e0"), C(60, 35, 2.6, "#f8f2c8"),
                B([(38, 50), (42, 38), (48, 32), (54, 36), (50, 48), (44, 54)], "#1a1414"), L([(50, 38), (58, 38)], 3, "#e8c3a0"),
                C(48, 28, 4.4, "#e8c3a0"), B([(43, 26), (48, 21), (53, 25), (54, 34), (50, 30), (44, 32), (40, 36)], "#d8b24a"),
                L([(42, 52), (34, 62)], 3.6, "#1a1414")])

    # 8 -------------------------------------------------------------------------------------------------------------
    pl = [R(x, 0, 2.6, 100, "#121212") for x in range(1, 100, 5)]
    men = []
    for x in (14, 31, 69, 86):
        men += fig(x, 118, 108, "#141414", head="#e2c8b0", hair="#2a1a10", shoes="#141414")
        men += [P([(x - 3.6, 118 - 108 * .76), (x + 3.6, 118 - 108 * .76), (x, 118 - 108 * .55)], "#f4f4f4"), L([(x, 118 - 108 * .74), (x, 118 - 108 * .52)], 1.4, "#141414")]
    S["parallel-lines"] = dict(bg="#f4f4f4", scene="Four men in sharp black suits, white shirts and thin black ties stand grinning in a row against a backdrop of bold black and white vertical stripes. A woman with platinum hair in a short white dress stands in front, hands on her hips.",
        shapes=[R(0, 0, 100, 100, "#f4f4f4"), *pl, *men,
                *fig(50, 120, 116, "#f6f6f6", legs="#ecd6c4", head="#ecd6c4", hair="#f2e6a8", hair_len=14, shoes="#f6f6f6"),
                L([(43, 44), (40, 56), (44, 62)], 4.2, "#ecd6c4"), L([(57, 44), (60, 56), (56, 62)], 4.2, "#ecd6c4"),
                B([(41, 30), (50, 28), (59, 30), (58, 50), (50, 52), (42, 50)], "#f6f6f6"), R(42, 52, 16, 2, "#bdbdbd")],
        coarse=[R(0, 0, 100, 100, "#f4f4f4"), *[R(x, 0, 4, 100, "#121212") for x in range(2, 100, 8)], *men,
                *fig(50, 120, 116, "#f6f6f6", legs="#ecd6c4", head="#ecd6c4", hair="#f2e6a8", hair_len=14, shoes="#f6f6f6")])

    # 9 -------------------------------------------------------------------------------------------------------------
    sweaters = ["#e8e2d0", "#2a4a7a", "#d8a43a", "#8a3a2a", "#f2f2ee"]
    boys = []
    for i, c in enumerate(sweaters):
        x = 14 + i * 18
        boys += [B([(x - 8, 100), (x - 7, 74), (x, 70), (x + 7, 74), (x + 8, 100)], c), R(x - 2, 64, 4, 7, "#e8c3a0"),
                 E(x, 60, 5, 6, "#e8c3a0"), B([(x - 5, 58), (x - 4, 53), (x, 52), (x + 4, 53), (x + 5, 58), (x + 2, 56), (x - 2, 56)], ["#c8a04a", "#3a2a1a", "#c8a04a", "#5a3a1a", "#7a5a2a"][i]),
                 C(x - 1.8, 60, .6, "#2a1c14"), C(x + 1.8, 60, .6, "#2a1c14")]
        if i == 1:
            boys += [L([(x + 1, 66), (x + 8, 78)], .4, "#f2f2ee"), L([(x - 6, 76), (x + 6, 76)], .4, "#f2f2ee")]
    goats = [B([(28, 96), (30, 86), (36, 82), (42, 86), (40, 96)], "#f2eee4"), P([(31, 83), (29, 76), (33, 82)], "#9a8a6a"), P([(39, 83), (41, 76), (37, 82)], "#9a8a6a"),
             C(34, 90, .8, "#2a2a2a"), C(38, 90, .8, "#2a2a2a"),
             B([(62, 98), (64, 88), (70, 84), (76, 88), (74, 98)], "#8a6a4a"), P([(65, 85), (63, 78), (67, 84)], "#4a3a2a"), P([(73, 85), (75, 78), (71, 84)], "#4a3a2a"),
             C(68, 92, .8, "#1a1a1a"), C(72, 92, .8, "#1a1a1a")]
    S["pet-sounds"] = dict(bg="#3a6a2a", scene="Five young men in sweaters crowd together at a petting zoo, holding out food to goats, a big white goat stretching up in front, with thick green leaves behind them. A pale band of bold lettering runs across the top.",
        shapes=[R(0, 0, 100, 100, "#3a6a2a"), *[C(x, y, r, c) for x, y, r, c in ((10, 34, 12, "#2a5a1e"), (34, 30, 13, "#4a7a32"), (60, 32, 12, "#2f6224"), (86, 36, 13, "#4a7a32"), (22, 46, 10, "#2a5a1e"), (72, 46, 11, "#2a5a1e"), (48, 44, 9, "#5a8a3a"))],
                R(0, 0, 100, 22, "#f2eed8"), *blocks(6, 4, 7, 7, 5.5, 7, "#3aa64a"), *blocks(54, 4, 6, 7, 5.5, 7, "#7a4a2a"), *squiggle(8, 19, 12, 7, 3, .7, "#2a2a2a"),
                *boys, *goats,
                B([(30, 100), (32, 84), (40, 78), (54, 76), (64, 80), (68, 92), (66, 100)], "#f6f4ee"),
                B([(52, 78), (54, 66), (58, 58), (63, 60), (62, 70), (60, 80)], "#f6f4ee"), P([(56, 60), (54, 52), (58, 58)], "#c8bca0"), P([(61, 59), (63, 51), (62, 58)], "#c8bca0"),
                C(57.4, 64, .7, "#2a2a2a"), E(61.6, 70.5, 1.4, .9, "#e8b8b0")])

    # 10 ------------------------------------------------------------------------------------------------------------
    S["crimson-king"] = dict(bg="#5a78b8", scene="An extreme close-up of a terrified face in hot pink and red, filling the whole square: bulging eyes with tiny pupils, flared nostrils and a huge open, screaming mouth with bared teeth. Blue at the edges.",
        shapes=[R(0, 0, 100, 100, "#5a78b8"), B([(4, 10), (30, 2), (70, 2), (96, 12), (100, 50), (96, 90), (70, 100), (30, 100), (4, 90), (0, 50)], "#e8806e"),
                B([(10, 18), (40, 8), (60, 8), (90, 20), (92, 40), (8, 40)], "#d8685e"),
                E(28, 26, 12, 8, "#f6f0f2"), E(72, 26, 12, 8, "#f6f0f2"), C(29, 27, 2.2, "#2a1a3a"), C(71, 27, 2.2, "#2a1a3a"),
                SL([(14, 20), (28, 15), (42, 21)], 1.2, "#8a2a3a"), SL([(58, 21), (72, 15), (86, 20)], 1.2, "#8a2a3a"),
                SL([(14, 32), (28, 37), (42, 31)], .9, "#b8404a"), SL([(58, 31), (72, 37), (86, 32)], .9, "#b8404a"),
                B([(40, 36), (50, 30), (60, 36), (62, 48), (38, 48)], "#e87a6a"), E(44, 47, 4, 3, "#3a0a14"), E(56, 47, 4, 3, "#3a0a14"),
                B([(16, 62), (34, 54), (50, 56), (66, 54), (84, 62), (78, 86), (50, 96), (22, 86)], "#6a0a1a"),
                B([(22, 62), (36, 57), (50, 59), (64, 57), (78, 62), (70, 66), (30, 66)], "#f4f0e6"),
                B([(28, 84), (50, 80), (72, 84), (60, 90), (40, 90)], "#f4f0e6"),
                E(50, 74, 6, 6, "#b8203a"), C(50, 68, 2.4, "#d84a5a"),
                L([(6, 52), (14, 60)], 1, "#b8404a"), L([(94, 52), (86, 60)], 1, "#b8404a")])

    # 11 ------------------------------------------------------------------------------------------------------------
    pal = ["#2a1a14", "#e8c44a", "#4a7ab8", "#c84a3a", "#f2e6c8", "#3a6a3a", "#1a1a1a", "#d88ab0"]
    wins = []
    for col in range(8):
        for row in range(5):
            x, y = 7 + col * 11.4, 24 + row * 13
            if col in (3, 4) and row == 2:
                continue
            wins += [R(x - .8, y - .8, 7.6, 10.6, "#e8dcc0"), R(x, y, 6, 9, pal[(col * 3 + row * 5) % 8])]
            if (col + row) % 3 == 0:
                wins.append(B([(x + 2, y + 9), (x + 1.4, y + 4), (x + 3, y + 2), (x + 4.6, y + 4), (x + 4, y + 9)], "#e8c3a0"))
    S["physical-graffiti"] = dict(bg="#a6bcd0", scene="The front of a tan brick tenement block, five stories of evenly spaced windows, with little colorful scenes and people showing through some of them. A pale sky above the cornice.",
        shapes=[R(0, 0, 100, 100, "#a6bcd0"), R(0, 16, 100, 84, "#b08654"), R(0, 14, 100, 4, "#8a6440"), *[R(x, 10, 7, 6, "#8a6440") for x in range(2, 100, 14)],
                *[L([(0, y), (100, y)], .3, "#9a7448") for y in range(20, 100, 3)],
                *wins, R(30, 88, 40, 12, "#5a3e28"), R(36, 90, 12, 10, "#2a1c14"), R(52, 90, 12, 10, "#2a1c14"),
                *[L([(x, 22), (x, 86)], .7, "#3a2a1e") for x in (50,)], *[L([(46, 30 + k * 13), (54, 30 + k * 13)], .7, "#3a2a1e") for k in range(5)]],
        coarse=[R(0, 0, 100, 100, "#a6bcd0"), R(0, 16, 100, 84, "#b08654"), R(0, 14, 100, 4, "#8a6440"), *wins, R(30, 88, 40, 12, "#5a3e28")])

    # 12 ------------------------------------------------------------------------------------------------------------
    def wall(w, gap):
        out = [R(0, 0, 100, 100, "#f2f1ec")]
        for i, y in enumerate(range(0, 101, gap)):
            out.append(L([(0, y), (100, y)], w, "#b8b6ae"))
            off = (gap * 2) if i % 2 else 0
            for x in range(off, 104, gap * 4):
                out.append(L([(x, y), (x, y + gap)], w, "#b8b6ae"))
        out += [R(0, 0, 100, 6, "#e6e4de"), E(80, 90, 12, 4, "#e6e4de")]
        return out + [SL(pts, w * 2.6, "#c41e2a") for pts in (
            [(10, 14), (12, 6), (15, 12), (18, 5), (20, 13), (24, 7), (26, 14), (30, 6)],
            [(12, 24), (14, 17), (18, 23), (21, 16), (24, 24), (28, 18), (31, 25)],
            [(14, 34), (17, 28), (20, 34), (24, 27), (27, 34)],
            [(12, 46), (15, 38), (18, 46), (22, 39), (25, 47), (29, 39), (32, 46)])]
    S["the-wall"] = dict(bg="#f2f1ec", scene="A plain wall of white bricks filling the square edge to edge, thin gray mortar lines between them, with a red hand-scrawled graffiti in the top-left corner.",
        shapes=wall(.55, 5), coarse=wall(1.4, 10))

    # 13 ------------------------------------------------------------------------------------------------------------
    S["ziggy-stardust"] = dict(bg="#232a3a", scene="A hand-tinted night photo: a slim figure in a blue-green jumpsuit holding a guitar, one foot on a step, under a glowing white shop sign on a dark city street, with cardboard boxes piled on the right.",
        shapes=[R(0, 0, 100, 100, "#232a3a"), R(0, 0, 100, 60, "#3a3a44"), R(60, 0, 40, 64, "#4a3e36"),
                *[R(64 + i * 9, 30 + j * 12, 5, 8, "#2a2622") for i in range(4) for j in range(2)],
                R(28, 10, 34, 10, "#f2f0e0"), *blocks(31, 12.5, 6, 5, 3.4, 5, "#4a4a5a"), E(45, 22, 26, 8, "#5a5a54"),
                C(56, 26, 2.6, "#f6e7a0"), E(56, 30, 9, 4, "#7a7258"),
                R(0, 62, 100, 38, "#2c2a2a"), R(30, 72, 34, 6, "#4a4644"), *[L([(0, y), (100, y)], .4, "#3a3634") for y in (80, 88, 96)],
                *[R(x, y, w, h, c) for x, y, w, h, c in ((72, 70, 14, 10, "#a88a5a"), (84, 66, 12, 14, "#b8986a"), (76, 58, 10, 12, "#9a7a4a"), (88, 78, 10, 10, "#a88a5a"))],
                *fig(42, 74, 52, "#3a8a8a", legs="#3a8a8a", head="#e8d0b8", hair="#d8641e", step=4, shoes="#2a3a4a"),
                B([(36, 52), (46, 48), (52, 54), (48, 60), (38, 60)], "#d8b28a"), L([(46, 52), (58, 42)], 1.4, "#3a2a1a"), C(37.5, 56, 3, "#c89a6a")])

    # 14 ------------------------------------------------------------------------------------------------------------
    S["blue-joni"] = dict(bg="#0a1630", scene="A head-and-shoulders portrait washed entirely in deep blue: long straight hair, eyes closed, lips slightly parted, face tilted gently, against a dark background. Small pale lettering at the top.",
        shapes=[R(0, 0, 100, 100, "#0a1630"), B([(20, 100), (22, 40), (34, 12), (50, 8), (66, 12), (78, 40), (80, 100)], "#132a5c"),
                B([(16, 100), (26, 84), (40, 80), (60, 80), (74, 84), (84, 100)], "#2a4a8a"), R(43, 66, 14, 16, "#4a6eac"),
                E(50, 46, 15, 21, "#5a80c0"), B([(35, 40), (38, 22), (50, 16), (62, 22), (65, 40), (60, 28), (50, 24), (40, 28)], "#16306a"),
                SL([(40, 44), (44, 45.6), (48, 44.4)], .7, "#1a2c58"), SL([(52, 44.4), (56, 45.6), (60, 44)], .7, "#1a2c58"),
                SL([(39, 40), (44, 38.4), (48, 40)], .5, "#2a4480"), SL([(52, 40), (56, 38.4), (61, 40)], .5, "#2a4480"),
                SL([(50, 46), (49, 54), (51, 55)], .5, "#3a5a9a"), B([(44, 60), (50, 58.6), (56, 60), (50, 63.4)], "#2c4c8e"), L([(45, 60.6), (55, 60.6)], .4, "#14285a"),
                *squiggle(36, 6, 6, 5, 3, .6, "#c8d6f0"), B([(22, 100), (20, 70), (26, 50), (30, 70), (32, 100)], "#132a5c")])

    # 15 ------------------------------------------------------------------------------------------------------------
    S["horses"] = dict(bg="#e6e5e0", scene="A stark black-and-white portrait against a white wall lit by a triangle of sunlight: a thin figure with messy dark hair, a plain white shirt with a loose thin ribbon at the collar, and a black jacket slung over one shoulder.",
        shapes=[R(0, 0, 100, 100, "#d8d7d2"), P([(0, 0), (64, 0), (30, 100), (0, 100)], "#f2f1ee"),
                B([(20, 100), (24, 70), (36, 60), (50, 58), (64, 60), (76, 70), (80, 100)], "#f6f6f4"),
                L([(40, 62), (42, 70), (40, 80)], .6, "#c8c8c4"), L([(60, 62), (58, 70), (60, 80)], .6, "#c8c8c4"),
                SL([(47, 60), (46, 70), (44, 82)], .7, "#151515"), SL([(53, 60), (55, 70), (57, 84)], .7, "#151515"),
                B([(62, 60), (74, 56), (84, 66), (88, 100), (70, 100), (66, 76)], "#121212"), L([(66, 58), (64, 48)], 2, "#d4d0cc"), C(64, 46, 2.2, "#c8c4c0"),
                R(45, 46, 10, 14, "#cfcac6"), E(50, 36, 11, 14, "#d8d4d0"),
                B([(36, 36), (37, 20), (46, 14), (58, 16), (66, 24), (65, 40), (64, 48), (60, 34), (48, 26), (40, 30), (38, 46)], "#1a1a1a"),
                C(46, 37, .8, "#1a1a1a"), C(54, 37, .8, "#1a1a1a"), L([(46, 44.5), (54, 44.5)], .6, "#6a6a6a"),
                L([(36, 64), (30, 80), (34, 94)], 4, "#f6f6f4"), C(35, 94, 2.4, "#d4d0cc")])

    # 16 ------------------------------------------------------------------------------------------------------------
    jt = []
    for x, h, c in ((14, 40, "#1a1a1a"), (24, 43, "#2a2a2a"), (34, 41, "#141414"), (44, 39, "#222222")):
        jt += fig(x, 74, h, c, legs="#141414", head="#cfcfcb", hair="#1a1a1a", hair_len=4, shoes="#0a0a0a")
    photo = [R(0, 0, 100, 100, "#0a0a0a"), *blocks(30, 12, 8, 5.4, 3.6, 3.2, "#c9a24a"), R(0, 24, 100, 52, "#9a9a96"),
             P([(0, 50), (30, 44), (60, 48), (100, 40), (100, 76), (0, 76)], "#6a6a66"), P([(0, 60), (40, 56), (100, 54), (100, 76), (0, 76)], "#a8a8a2"),
             *[L([(0, y), (100, y - 2)], .35, "#8a8a86") for y in (64, 70)]]
    S["joshua-tree"] = dict(bg="#0a0a0a", scene="A wide black-and-white photo strip across a black sleeve: four men in dark coats stand in a loose row in a vast, empty desert, barren hills behind them. A line of small gold lettering sits above.",
        shapes=[*photo, *jt], coarse=[*photo, *jt])

    # 17 ------------------------------------------------------------------------------------------------------------
    def skull(x, y, r, hat=None, hair=None):
        out = []
        if hair:
            out.append(B([(x - r * 1.3, y + r * 1.2), (x - r * 1.2, y - r * .6), (x, y - r * 1.3), (x + r * 1.2, y - r * .6), (x + r * 1.3, y + r * 1.2)], hair))
        out += [C(x, y, r, "#ece6d6"), R(x - r * .55, y + r * .6, r * 1.1, r * .7, "#ece6d6"),
                E(x - r * .38, y, r * .26, r * .3, "#141414"), E(x + r * .38, y, r * .26, r * .3, "#141414"), P([(x, y + r * .3), (x - r * .12, y + r * .52), (x + r * .12, y + r * .52)], "#141414"),
                *[L([(x + k * r * .22, y + r * .75), (x + k * r * .22, y + r * 1.25)], r * .06, "#6a6a6a") for k in (-1, 0, 1)]]
        if hat:
            out += [E(x, y - r * .8, r * 1.3, r * .3, hat), R(x - r * .7, y - r * 2, r * 1.4, r * 1.25, hat)]
        return out
    S["appetite-for-destruction"] = dict(bg="#0c0c0c", scene="On a black field, a dark cross edged in gold with a ring around its center, five grinning white skulls set on it, one in the middle and one on each arm, each with its own hair or hat.",
        shapes=[R(0, 0, 100, 100, "#0c0c0c"), R(41, 5, 18, 90, "#c9a24a"), R(9, 29, 82, 18, "#c9a24a"), R(42, 6, 16, 88, "#2e2620"), R(10, 30, 80, 16, "#2e2620"),
                C(50, 38, 22, "#2e2620"), C(50, 38, 17, "#0c0c0c"), R(42, 21, 16, 34, "#2e2620"), R(33, 30, 34, 16, "#2e2620"),
                *blocks(2, 54, 1, 0, 6, 40, "#c41e2a"), *[R(3, 56 + k * 8, 4, 5, "#0c0c0c") for k in range(5)],
                *blocks(86, 54, 1, 0, 5, 40, "#c41e2a"), *[R(87, 57 + k * 8, 3, 4, "#0c0c0c") for k in range(5)],
                *[L([(42 + d, 6), (42 + d, 94)], .4, "#d8b24a") for d in (0, 16)], *[L([(10, 30 + d), (90, 30 + d)], .4, "#d8b24a") for d in (0, 16)],
                *skull(50, 37, 6.6, hair="#2a1a10"), *skull(50, 14, 5.4, hat="#141414", hair="#3a2414"), *skull(50, 70, 5.4, hair="#e8d0a0"),
                *skull(20, 37, 5.4, hair="#141414"), *skull(80, 37, 5.4, hair="#8a2a1a"),
                *[C(50 + 14 * math.cos(a), 38 + 14 * math.sin(a), .8, "#d8b24a") for a in [k * math.pi / 6 for k in range(12)]]])

    # 18 ------------------------------------------------------------------------------------------------------------
    S["kid-a"] = dict(bg="#2a2420", scene="A cold, smeared landscape of jagged white and pale-blue mountain peaks under a dark, smoky sky, with an orange glow of fire breaking out at the upper left. Pale bold lettering sits at the top.",
        shapes=[R(0, 0, 100, 100, "#2a2420"), R(0, 22, 100, 20, "#4a3a34"), B([(4, 30), (12, 18), (24, 16), (30, 26), (22, 36), (8, 38)], "#c8541e"),
                B([(10, 28), (16, 22), (22, 24), (20, 32), (12, 33)], "#f2a02a"), C(36, 30, 4, "#a8401a"),
                *blocks(30, 8, 5, 8, 6, 8, "#f2f2ee"), *blocks(42, 4, 4, 4.4, 3, 2, "#c84a3a"),
                P([(0, 62), (8, 40), (14, 50), (24, 28), (32, 46), (42, 32), (52, 54), (64, 22), (74, 44), (84, 34), (94, 46), (100, 40), (100, 100), (0, 100)], "#f4f6f8"),
                P([(24, 28), (20, 60), (16, 54), (8, 40), (10, 66)], "#7a9ac0"), P([(64, 22), (58, 60), (52, 54), (48, 70)], "#6a8ab8"),
                P([(84, 34), (80, 64), (94, 46), (100, 60)], "#8aa8cc"), P([(42, 32), (38, 66), (32, 46)], "#a8c0d8"),
                R(0, 74, 100, 26, "#dfe6ee"), *[P([(x, 76), (x + 10, 82), (x + 6, 98), (x + 3, 98)], "#1a1c22") for x in (6, 40, 70)],
                *[L([(0, y), (100, y + 1)], .5, "#9ab0c8") for y in (80, 88)]])

    # 19 ------------------------------------------------------------------------------------------------------------
    def helmet():
        out = [R(0, 0, 100, 100, "#060606")]
        shell = [(50, 12), (68, 16), (80, 32), (82, 56), (76, 78), (62, 90), (50, 92), (38, 90), (24, 78), (18, 56), (20, 32), (32, 16)]
        left = [p for p in shell if p[0] <= 50] + [(50, 12)]
        out.append(B(shell, "#2a2a2a"))
        out.append(P([(50, 12), (32, 16), (20, 32), (18, 56), (24, 78), (38, 90), (50, 92)], "#c8ccd4"))
        out.append(P([(50, 12), (68, 16), (80, 32), (82, 56), (76, 78), (62, 90), (50, 92)], "#d8a83a"))
        out += [P([(50, 16), (36, 20), (26, 34), (26, 50), (50, 50)], "#e8ecf2"), P([(50, 16), (64, 20), (74, 34), (74, 50), (50, 50)], "#f2cc6a")]
        out += [P([(22, 44), (50, 42), (50, 64), (26, 64)], "#0e0e10"), P([(78, 44), (50, 42), (50, 64), (74, 64)], "#141008")]
        out += [L([(24, 46), (48, 44)], .8, "#5a5e66"), L([(76, 46), (52, 44)], .8, "#8a6a2a")]
        out += [R(30, 70, 8, 3, "#8a8e96"), R(62, 70, 8, 3, "#a87a22"), L([(50, 12), (50, 92)], .6, "#0a0a0a")]
        return out
    S["random-access-memories"] = dict(bg="#060606", scene="On a black field, one robot-style helmet made of two halves: the left half polished silver, the right half gold, a dark visor across the middle and a thin seam down the center.",
        shapes=helmet())

    # 20 ------------------------------------------------------------------------------------------------------------
    gulls = [SL([(x - 2, y), (x - 1, y - 1.2), (x, y), (x + 1, y - 1.2), (x + 2, y)], .6, "#f2f2ee") for x, y in
             ((20, 80), (30, 86), (40, 78), (60, 84), (70, 78), (80, 86), (26, 94), (50, 92), (74, 94), (88, 80))]
    S["1989"] = dict(bg="#f4f2ec", scene="A square instant photo with a thick white border and a wide bottom margin carrying a handwritten scrawl. The photo is cropped at the nose: red lips, a chin, light hair, and a dark sweater printed with small white birds.",
        shapes=[R(0, 0, 100, 100, "#f4f2ec"), R(8, 6, 84, 74, "#b8c4cc"),
                B([(8, 50), (18, 6), (82, 6), (92, 50), (92, 80), (8, 80)], "#e0c88a"), E(50, 22, 22, 34, "#ecc8ae"), B([(44, 6), (56, 6), (55, 18), (50, 21), (45, 18)], "#e4bea2"), E(47, 19, 1.6, .9, "#b08a74"), E(53, 19, 1.6, .9, "#b08a74"),
                B([(38, 34), (50, 32), (62, 34), (56, 39), (50, 40), (44, 39)], "#c41e2a"), L([(40, 35.4), (60, 35.4)], .5, "#7a0e16"),
                SL([(42, 6), (48, 10), (52, 10), (58, 6)], .6, "#c89a7e"),
                B([(8, 80), (10, 60), (28, 52), (50, 56), (72, 52), (90, 60), (92, 80)], "#1d2440"),
                *[SL([(x - 2, y), (x - 1, y - 1.2), (x, y), (x + 1, y - 1.2), (x + 2, y)], .6, "#f2f2ee") for x, y in ((20, 66), (34, 72), (50, 64), (66, 72), (80, 66), (28, 76), (60, 77), (86, 76))],
                R(0, 80, 100, 20, "#f4f2ec"), *squiggle(18, 92, 9, 7, 5, .9, "#3a3a3a")])
    return S


# id, album, artist, year, genre, Wikipedia page, composition sentence, aliases, artist aliases
ICONIC = [
    ("wish-you-were-here", "Wish You Were Here", "Pink Floyd", 1975, "rock", "Wish_You_Were_Here_(Pink_Floyd_album)", "Two suited men shake hands on a studio lot; one of them is on fire.", ["wywh"], []),
    ("born-in-the-usa", "Born in the U.S.A.", "Bruce Springsteen", 1984, "rock", "Born_in_the_U.S.A.", "Faded jeans and a white T-shirt seen from behind, a red cap in the back pocket, against flag stripes.", ["born in the usa"], ["springsteen", "the boss"]),
    ("kind-of-blue", "Kind of Blue", "Miles Davis", 1959, "jazz", "Kind_of_Blue", "A trumpeter in profile, eyes shut, in a teal-tinted photo.", [], ["miles"]),
    ("freewheelin", "The Freewheelin' Bob Dylan", "Bob Dylan", 1963, "folk", "The_Freewheelin%27_Bob_Dylan", "A couple walks arm in arm down a snowy city street.", ["freewheelin", "the freewheelin", "freewheeling", "the freewheeling bob dylan"], ["dylan"]),
    ("ramones", "Ramones", "Ramones", 1976, "punk", "Ramones_(album)", "Four young men in leather jackets slouch against a brick wall.", ["the ramones"], ["the ramones"]),
    ("hotel-california", "Hotel California", "Eagles", 1976, "rock", "Hotel_California_(album)", "A grand hotel at dusk seen through tall palm trees.", [], ["the eagles"]),
    ("bat-out-of-hell", "Bat Out of Hell", "Meat Loaf", 1977, "rock", "Bat_Out_of_Hell", "A rider on a motorcycle bursts from a grave under a red sky, a giant bat on a tower.", [], ["meatloaf"]),
    ("parallel-lines", "Parallel Lines", "Blondie", 1978, "rock", "Parallel_Lines", "Four men in black suits and a woman in white in front of black and white stripes.", [], []),
    ("pet-sounds", "Pet Sounds", "The Beach Boys", 1966, "pop", "Pet_Sounds", "Five young men feed goats at a petting zoo, a white goat in front.", [], ["beach boys"]),
    ("crimson-king", "In the Court of the Crimson King", "King Crimson", 1969, "rock", "In_the_Court_of_the_Crimson_King", "A screaming face fills the whole square.", ["court of the crimson king", "in the court of the crimson king an observation by king crimson"], []),
    ("physical-graffiti", "Physical Graffiti", "Led Zeppelin", 1975, "rock", "Physical_Graffiti", "A brick tenement front with little scenes in its windows.", [], ["zeppelin"]),
    ("the-wall", "The Wall", "Pink Floyd", 1979, "rock", "The_Wall", "A white brick wall, edge to edge, red scrawl in one corner.", ["wall"], []),
    ("ziggy-stardust", "The Rise and Fall of Ziggy Stardust and the Spiders from Mars", "David Bowie", 1972, "rock", "The_Rise_and_Fall_of_Ziggy_Stardust_and_the_Spiders_from_Mars", "A figure with a guitar under a glowing shop sign on a night street.", ["ziggy stardust", "ziggy", "rise and fall of ziggy stardust"], ["bowie"]),
    ("blue-joni", "Blue", "Joni Mitchell", 1971, "folk", "Blue_(Joni_Mitchell_album)", "A portrait washed entirely in deep blue, eyes closed.", [], ["joni"]),
    ("horses", "Horses", "Patti Smith", 1975, "punk", "Horses_(album)", "A black-and-white portrait, white shirt, jacket over one shoulder, against a sunlit wall.", [], []),
    ("joshua-tree", "The Joshua Tree", "U2", 1987, "rock", "The_Joshua_Tree", "Four men in dark coats in a desert, a black-and-white strip on a black sleeve.", ["joshua tree"], []),
    ("appetite-for-destruction", "Appetite for Destruction", "Guns N' Roses", 1987, "metal", "Appetite_for_Destruction", "Five skulls set on a dark cross on black, red lettering at the sides.", ["appetite"], ["guns and roses", "gnr", "guns n roses"]),
    ("kid-a", "Kid A", "Radiohead", 2000, "alternative", "Kid_A", "Jagged white peaks under a pale sky streaked with red.", [], []),
    ("random-access-memories", "Random Access Memories", "Daft Punk", 2013, "electronic", "Random_Access_Memories", "One robot helmet, half silver and half gold, on black.", ["ram"], []),
    ("1989", "1989", "Taylor Swift", 2014, "pop", "1989_(album)", "An instant photo cropped at the nose: red lips and a sweater with white birds.", ["nineteen eighty nine"], ["taylor"]),
]
