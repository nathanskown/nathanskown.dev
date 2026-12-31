# Dingers next-generation round: review

Branch `feat/dingers-next-gen`, built on main at `84574c5c1`. Not merged, not deployed. Pictures are in `docs/dingers-next-gen-2026-12/`.
`sim.js`, `innings.js`, `pitching.js` and `parks.js` have no changes at all: pitch speed, timing, contact, scoring and park distances are the live game's.

## 1. What changed

**Players.** Jersey and trouser cloth now drapes and pulls instead of reading as smooth plastic. Jaws are separate from necks and head shapes vary.
**Animation.** After a swing and miss the batter carries through, drops the bat and resets (it used to freeze, then snap back). New recovery and reaction moves. The swing up to contact and the pitching delivery are unchanged.
**Ballparks.** Varied evenings and skies. College and farm parks have their own surroundings.
**Home runs.** Titles, cameras and fireworks follow what the homer meant (slam, walk-off, first, milestone).
**Derby.** Every homer replays in 3D, rebuilt from numbers already saved, so saves don't grow. The scoreboard calls the last out, gold ball, streaks and records. Breaking the park best is celebrated mid-round. Varied crowd roars.
**Three Innings.** Matchup board, lineups, due up, Player of the Game card.
**Career.** Regulars and roommates remember you. Fan letters have voices. Far fewer repeated posts. Seven optional long aims. One-time chapter scenes at turning points of a big league career. All skippable.
**Cards.** Six designs with a real 3D photo of your player, foil, field-position diamond, serial and a written back. The look is frozen when the card is earned. The Player tab uses the same photo.
**Screens.** Side panels fit their contents. The count shows whole on the smallest sideways phone. The big call never hides behind the result card.

## 2. Before and after

`players.jpg`, `uniform-cloth.jpg`, `derby-panel.jpg`. New features (nothing to compare with): `cards.jpg`, `player-tab-and-share.jpg`, `three-innings.jpg`, `derby-scoreboards.jpg`, `derby-3d-replays.jpg`, `grand-slam.jpg`, `walk-off.jpg`, `career-chapters.jpg`, `farm-parks.jpg`, `evenings.jpg`, `sizes-phones.jpg`, `sizes-wide.jpg`.

## 3. Animation sequences

`sequence-swing-and-miss.jpg` (clear change), `sequence-swing.jpg` (compare the finish), `sequence-pitch.jpg` (motion unchanged, cloth only).
At 30, 60 and 120 frames a second the batter and pitcher end in the same position, right- and left-handed.

## 4. Speed

390x844 at 2x on one Mac with Chrome. Milliseconds per frame, two runs each. Not measured on a real phone.

| View | Live | Branch |
|---|---|---|
| Batting | 9.4, 9.6 | 9.6, 9.6 |
| Pitch | 8.1, 8.1 | 8.2, 8.2 |
| Close-up | 8.0, 8.0 | 8.3, 8.3 |
| Wide | 7.9, 8.2 | 8.1, 8.1 |
| Crowd | 4.4, 4.0 | 4.1, 4.2 |

Draw calls match except Wide (346 to 354). No new graphics objects per frame. Taking 24 card photos in a row leaked nothing.
Compressed download, measured before the cloth and Player tab changes: core 386.5 to 401.4 KB, Career 400.8 to 420.5 KB. A card photo takes about 0.3 seconds.

## 5. Career simulations

- Text audit, 60 careers: no broken text, 46 reached the majors. Largest save 203.9 KB (was about 197.6).
- Exact repeats within a career, before to after: news 2,285 to 998, posts 7,425 to 1,336, events 436 to 51.
- Second set of 60 careers: 787 seasons, 253 injuries, 591 midseason level changes, 102 minor league deals or deadline moves, 12 retired before the majors, none stuck.
- Time by level (a third set): college 16%, A 6%, A+ 11%, AA 9%, AAA 18%, majors 40%. Pacing was left alone.
- None of the second set reached the Hall of Fame, because the automatic hitter is weak. `dingers-test.cjs` covers induction with a great career.

## 6. Tests

All pass: 16 node checks, and four browser runs (standard, WebGL, journey, replay). `dingers-visual.py` captured without errors.
`dingers-even.cjs` was not run: it generates a schedule for the retired jam and is not a test.
No existing test was loosened. New: `dingers-homer-test`, `dingers-matchday-test`, `dingers-cards-test`, `dingers-aims-test`, `dingers-career-voices`.
The browser scripts ran through a local stand-in for Python Playwright that drives real Chrome, because Playwright for Python isn't installed here.
Also checked:
- 24 saves made by the live game open with nothing lost and play on to retirement.
- Leaving mid at-bat resumes at the same count. Reloading during a transition, and switching slots, lose nothing.
- A card shared with the name hidden shows no name or hometown.
- Main screens drawn at all ten sizes. Real play filmed at 390x844, 375x667 (reduced motion) and 844x390, not at all ten.

## 7. Known problems

- The umpire stays crouched on home runs.
- "Free swinger up" wraps to two lines at 320 wide.
- The Three Innings recap is long on a phone.
- A few news lines can still appear up to five times in a long career.
- The "first professional home run" card shows whole-career totals, college included (older than this branch).

## 8. Skipped, and why

- Optional Derby spectator cinematics: the 3D replays cover most of it, and it risked slowing fast swingers.
- Pitching delivery and pre-contact swing: already sound in the frame check, and closest to the timing you asked to protect.
- Pictures for the 12 newer share-card shapes, and base coaches: not reached.

## 9. Honest assessment

This is strong for a free browser game, and the presentation, cards and Career are the best parts. It is not at console level. Faces are stylised, hands are simple up close, the crowd is blocky at close range, and motion is hand-written rather than captured. This round's visible gains are cloth, recovery animation, home runs and cards, not a new generation of player model.

## 10. Next builder

1. Test on real mid-range phones first. Everything here was measured on a Mac.
2. Crowd figures in close shots, then hands.
3. Umpire and base coach reactions.
4. Pictures for the remaining share-card shapes.
5. Shorten the Three Innings recap on phones.
