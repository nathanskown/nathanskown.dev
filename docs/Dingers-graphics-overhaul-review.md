# Dingers graphics and presentation overhaul: review notes

December 30, 2026. Branch `feat/dingers-depth`. **Committed locally, not pushed, not live.**
In every before/after picture the old version is on top and the new one below.

## 1. What changed

**Players**
- The pitcher's glove sits at the chest instead of over the face, and both feet follow the slope of the mound.
- New sleeves, trousers, ears, jaw and eye black; calmer helmet reflections.
- Small smiles keep the lips closed. Before, a slight smile opened the mouth onto a bright white strip.

**Cameras**
- Tall phones: the whole bat is in frame and the cleats clear the controls. The frame holds still during a live pitch.
- The mound close-up is wider, and the center-field distance number no longer sits behind the pitcher's head.
- The scoreboard dims while a pitch is on its way.

**Light and ballparks**
- Smoother background blur, without speckle or halos. Less saturated grass and clay.
- Field wear by level: rough in Rookie ball, clean in the majors.
- The ball is its natural size in close-ups. Its look during a live pitch is unchanged.

**On-screen graphics**
- Sideways phones and desktop: "SWING AND MISS" and "STRIKE THREE" fit the picture instead of running under the controls.
- The commentary line sits under the call instead of on top of it.
- A result banner clears as soon as the next windup starts. It could cover the pitcher at release in Derby.
- The change between batters is a team-color broadcast wipe. A plain layer had been hiding the designed one.
- On sideways phones and desktop the Next button stays in reach on the result card.
- The crowd's arms come down after a home out.

**Career and landing page**
- Sideways phones: tabs stand down the left side, so Play and the first stats show without scrolling.
- Stats show the table first; the filters fold away under it.
- One Dingers logo and one Help button on the landing page (the tutorial is inside Help).
- Three bugs fixed, with regression tests: a career that ends in the minors gets a farewell film of what it really did, not
  zeros from the majors; no promotion date is promised while the review is on hold; promotion totals add up every season at the level.

**Speed**
- Scenery outside the camera's view is no longer sent to the graphics chip.

## 2. Files changed

`wip/dingers/`: `css/dingers.css`, `index.html`, `js/animation.js`, `app.js`, `camera.js`, `career.js`, `career-panes.js`,
`career-ui.js`, `engine.js`, `heads.js`, `world.js`. `tools/dingers-browser.py`, new `tools/dingers-career-totals-test.cjs`,
`docs/DINGERS-CODEX-HANDOFF.md`, this file and its pictures.

## 3. Pictures

| Subject | File |
|---|---|
| Pitching motion | ![](dingers-graphics-2026-12/pitcher.jpg) |
| Swing (poses unchanged) | ![](dingers-graphics-2026-12/swing.jpg) |
| Faces | ![](dingers-graphics-2026-12/faces.jpg) |
| Smile, five strengths | ![](dingers-graphics-2026-12/mouth.jpg) |
| Hands and grip | ![](dingers-graphics-2026-12/hands.jpg) |
| Camera shots | ![](dingers-graphics-2026-12/cameras.jpg) |
| Batting view on phones | ![](dingers-graphics-2026-12/batting-phones.jpg) |
| Ballparks by level | ![](dingers-graphics-2026-12/parks.jpg) |
| Career on sideways phones | ![](dingers-graphics-2026-12/career-sideways.jpg) |
| Transition (new only) | ![](dingers-graphics-2026-12/transition.jpg) |
| Three Innings, Derby, Career in play (new only) | ![](dingers-graphics-2026-12/in-play.jpg) |
| All 11 sizes (new only) | ![](dingers-graphics-2026-12/every-size.jpg) |

## 4. Performance

One Mac, 390x844 at double density. Each draw call is one instruction to the graphics chip.

| View | Draw calls before | after | Triangles before | after |
|---|---|---|---|---|
| Batting | 454 | 307 | 661k | 574k |
| Pitch in flight | 457 | 309 | 663k | 575k |
| Walk-up close-up | 353 | 195 | 1,503k | 1,322k |
| Wide | 488 | 346 | 949k | 858k |
| Crowd | 190 | 67 | 1,118k | 1,103k |

- Whole-frame time on this Mac moved little: batting 10.2 to 10.0 ms, pitch in flight 8.2 to 8.3 ms. Fewer calls should matter more on a phone; that was not measured.
- 40 views across five ballpark set-ups drawn with and without the skipping: no pixel differed by more than 1 step in 255.
- Repeated game and park changes left the count of graphics objects flat. No new objects were made during any measured frame.

## 5. Automated results

- 13 Dingers node suites and the worker tests: pass.
- Browser, journey and replay suites: pass, with the first two also run in full graphics. The visual script ran without errors.
- Old saves: every version 4 and version 5 sample opened. Career cohort and audit runs, which include retirements, pass.
- Release point: within about 0.02 ft of before; the ball's starting point is identical.
- Body clipping: 0.0% of moments over 0.7 in, in all nine kinds of scene.

**Two checks in `dingers-browser.py` were changed; please review them.**
1. It required Career tabs along the bottom at 740x360. They now stand at the side there, so it checks they don't overlap the content.
2. In full graphics it sometimes failed because it waited only half a second for the opening card. The original code failed the same way. It now waits for the card.

## 6. Visual results

Looked at rendered pictures of: all 11 sizes; Three Innings batting and pitching; Derby; a Double-A Career game with a left-handed
batter against a left-handed pitcher; reduced motion; every ballpark level; the pitching motion from two angles; the swing; eight faces.

## 7. Limitations

- Not run on a physical phone. Phone sizes were emulated in desktop Chrome; Safari and Firefox were not tested.
- Films were sampled every half second or so, so a flaw lasting a few frames could be missed.
- Slides, close plays at the plate, walk-offs, championships and retirement scenes are covered by the automated suites but were not all filmed and inspected one by one this round.

## 8. Not done, and why

- Swing motion: left alone because the owner approved it.
- Slow-motion replays and the three-angle home run: left alone at the owner's request.
- Anything that would alter pitch speed, timing, contact or difficulty: ruled out by the brief.
- Hair and cloth that move, and individually modeled fingers in every pose: too heavy for phones in this engine.
- Real club and affiliate names stay. The brief asks for fictional stadiums and colleges; `CLAUDE.md` records real club names, without logos, as the owner's choice.

## 9. For the next audit

1. Play on a real iPhone and a mid-range Android phone: heat, battery and frame rate.
2. Film slides, plays at the plate, walk-offs and championships frame by frame.
3. Check Safari.
4. Merge small same-material pieces of scenery to cut draw calls further.
5. Mid-distance crowd: the change from detailed to simple fans is the most visible remaining shortcut.
