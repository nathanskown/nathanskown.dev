# Dingers 2.0: handoff to Codex

For whoever does the graphics, 3D, animation, cinematics, cameras, stadiums, visual interface and sound next.
The rules, stories, records and data are in place. Everything below can be drawn from without touching a rule.

**The one rule that matters most:** `js/sim.js`, `js/innings.js` and `js/pitching.js` are unchanged. Pitch timing, contact,
ball physics, scoring and difficulty are identical to the live game. Keep them that way. Nothing you add may feed back into a result.

## 1. What is built

| Area | What it does |
|---|---|
| Story | 218 separate events (134 in the pool, 15 crossroads, 30 seasonal moments, 21 season openings, 18 long arcs with 72 scenes). Each career is dealt its own share by its seed. Nothing in the dealt parts repeats. |
| Relationships | Old managers, roommates and teammates are kept (18 at most) and turn up again, remembering how you left. |
| Rivalries | Pitchers you face are remembered (36 at most) with real head-to-head numbers. A rivalry starts, builds and ends in one of several ways. It never changes a pitch. |
| Trust and chemistry | Each level says in words what it does today. Both drift back over a winter, so nobody is stuck. |
| Specialties | Nine, one at a time, three levels, each with a cost. One change a year. On top of the 30-skill tree, which is unchanged. |
| Sponsors | 37 made-up companies in 12 categories, with a promise to keep, one per category, renewals with raises, termination, a cooling-off period, a signature model and a rare lifetime deal. |
| Contracts | No-trade clauses, opt-outs, big-market offers and loyalty terms on top of the existing free agency and arbitration. |
| League | The same made-up stars, 17 hitters a league, age and retire over the years. League and club record books, ten legends, champions and MVPs kept. |
| Milestones | Earned once, with opponent, pitcher, inning, score and park. Career, club and league records only when passed. |
| Museum | Career by club, records, stories told, promises kept, comparison with the legends, life after baseball. |
| News and interviews | 12 voices, 122 lines, 9 postgame questions with Showman, Grinder, Clown and Quiet answers. Cooldowns carry over seasons. |
| Three Innings | Club rosters, scouting, box score, player of the game, recap, 24 park challenges, lifetime book. |
| Home Run Derby | Round report, 16 feats, lifetime log, daily and casual kept apart. The daily is still the same for everybody. |
| Shared | Booth commentary, one presentation event system, 12 share-card shapes, short tips shown once to newer players. |

## 2. Partly built

- **Share cards.** The data for all 12 kinds exists (`DingersBooth.card`, `DingersCareerDeep.cardFor`). The old Career picture cards still draw
  from their own code. The new kinds have no picture yet.
- **Pitch events in Career.** Each at-bat you finish is announced. `BATTER_INTRO`, `PITCHER_INTRO`, `INNING_START`, `INNING_END`,
  `GAME_START` and `GAME_END` are not sent in Career.
- **Hall and club visuals** (retired number, statue): the facts are in the museum, and no scene draws them beyond the existing sets.

## 3. Left out on purpose

- The original Daily Challenge. It was retired on main on Dec 27, 2026 and nothing here brings it back.
- Public leaderboards beyond the existing Derby one, accounts, payments, logos.
- Attributes that change the player's own swing.

## 4. Files

New in `wip/dingers/js/`:

| File | Global | Job |
|---|---|---|
| `moments.js` | `DingersMoments` | Presentation events |
| `booth.js` | `DingersBooth` | Commentary, share-card shapes, tips |
| `scorebook.js` | `DingersScorebook` | Three Innings and Derby reports, challenges, feats, lifetime books |
| `clubhouse.js` | `DingersClubhouse` | Made-up rosters and scouting for the 30 clubs |
| `career-deep.js` | `DingersCareerDeep` | Specialties, milestones, objectives, headquarters and museum data |
| `career-arcs.js` | `DingersCareerArcs` | The 18 long stories |
| `career-tales.js` | `DingersCareerTales` | Standalone stories, seasonal moments, season openings |
| `career-ties.js` | `DingersCareerTies` | Rivalries and old colleagues |
| `career-deals.js` | `DingersCareerDeals` | Sponsor identities and promises |
| `career-voices.js` | `DingersCareerVoices` | Media voices and interviews |
| `career-league.js` | `DingersCareerLeague` | The lasting league, records, legends |
| `career-rooms.js` | `DingersCareerRooms` | Plain lists for all of the above. **Replace freely.** It only reads data |

Changed: `app.js`, `storage.js`, `index.html`, `css/dingers.css` (a few plain rules), `career.js`, `career-life.js`, `career-world.js`, `career-story.js`,
`career-crossroads.js`, `career-load.js`, `career-ui.js`, `career-panes.js`. Tests: `tools/dingers-depth-test.cjs` and
`tools/dingers-career-depth-test.cjs` are new; `dingers-career-audit.cjs`, `dingers-crossroads-test.cjs` and `dingers-browser.py` were updated.
No rendering, shader, camera, animation or stadium file was changed by this work.

## 5. Saves

- Career save version is now **5** (was 4). `C.READS` lists every version that opens, and both the loader and the import code use it. Never shorten it.
- `migrate()` adds nothing by force. New fields start empty, and round numbers already passed are never celebrated late. The previous save goes to `dingers.career.bak` first.
- New fields on a career, all optional: `miles`, `mk`, `recs`, `hist`, `mgrs`, `ask`, `sgoal`, `spec`, `foes`, `folk`, `arcs`, `beats`, `chaps`, `vox`, `press`, `spLoyal`, `sig`, `phase`. Each has a size limit.
- `dingers.v2` gains `book` (Three Innings), `dbook` (Derby) and `tips`. Two open tabs merge rather than overwrite.
- A finished career is about 185 KB, 201 KB at most in the test.
- A version 5 career can't be opened by an older copy of the page. An old open tab says so and leaves the save alone; reloading fixes it.

## 6. Presentation events

```js
const stop = DingersMoments.on((e) => { if (e.type === "HOME_RUN") playSomething(e); });   // stop() ends it
DingersMoments.recent(10);   // the last few, newest last
```

- One-way. A listener that throws is ignored. With no listeners the game plays the same. Never wait on an animation before a result.
- Ids are built from the game and the pitch, so a refresh, a resumed game or a second tab can't announce one twice.
- `intensity` runs 0 (a line of text) to 3 (stop everything). Use it to choose how much to do.
- Every scene must be skippable and respect reduced motion and the sound setting.

Types: `GAME_START GAME_END BATTER_INTRO PITCHER_INTRO INNING_START INNING_END HIGH_LEVERAGE STRIKEOUT BASE_HIT DOUBLE TRIPLE HOME_RUN GRAND_SLAM
RUN_SCORED LEAD_CHANGE WALK_OFF PERSONAL_RECORD CAREER_MILESTONE PROMOTION DEMOTION MLB_CALL_UP MLB_DEBUT AWARD_WON CONTRACT_SIGNED SPONSOR_SIGNED
RIVALRY_EVENT CHAMPIONSHIP DERBY_STREAK DERBY_LONGEST DERBY_RECORD RETIREMENT HALL_OF_FAME`

## 7. Example payloads

A promotion:

```json
{ "id": "career|doc|up-2029-17|PROMOTION", "type": "PROMOTION", "mode": "career", "key": "doc", "seq": "up-2029-17",
  "player": { "name": "Casey Rivers", "num": 27, "pos": "SS", "age": 22, "look": { "skin": 0, "hair": 0, "eyeBlack": true, "bat": "ash", "helmet": "gloss" } },
  "team": { "id": "EVE", "name": "Everett AquaSox", "level": "A+", "club": "SEA" }, "opponent": null, "stadium": null, "situation": null, "stats": null,
  "significance": "Single-A to High-A", "intensity": 2, "text": "", "replay": null, "data": { "from": "A", "to": "A+" } }
```

A milestone as saved (`car.miles`):

```json
{ "id": "m1", "k": "colHit", "t": "First college hit", "y": 2027, "age": 20, "lv": "COL", "team": "Lakeshore Lancers", "opp": "Northern Pines Timberwolves",
  "by": "Bo Varga", "ph": "R", "inn": 3, "us": 0, "them": 2, "on": 2, "outs": 0, "what": "Single to left", "park": "bay", "home": false }
```

A sponsor, ready to draw (`DingersCareerDeals.look(car)`):

```json
{ "id": "tires", "category": "Cars", "main": "#2f2f2f", "trim": "#f2b705", "character": "dependable", "copy": "We'll get you to the next series.", "gear": null,
  "brand": "Longhaul Tire Co.", "pay": 437500, "left": 2, "since": 2034, "kept": 1, "duty": { "t": "Play 125 games in a season", "v": 30, "n": 125, "ok": false }, "signature": null }
```

A share card always has this shape: `{ v, kind, title, name, club, date, big, lines[], stats[[label, value]], link, caption }`.

## 8. Where the data is

- **Cinematic scenes:** the events above, `car.scenes` (scenes waiting to play), `car.miles`, `car.retired`.
- **Player cards:** `DEEP.cardFor(car, kind)` for `player season draft promotion debut milestone award championship retirement hof`; `DingersBooth.inningsCard` and `derbyCard`. It returns null when there is nothing to show yet.
- **Broadcast graphics:** `DingersScorebook.report(game, me, opp)`, `DingersClubhouse.scout`, `DingersBooth.line` and `call`.
- **Headquarters:** `DEEP.hq(car)`: `player club team level levelName year age stage phase record form last5 last10 season bigSeason career mlb ratings next priorities standing manager relationships rivals sponsors contract readiness milestone objectives specialty storylines awards news action`. `action` is the suggested next step.
- **Museum:** `DEEP.museum(car)`.
- **Sponsor visuals:** `DEAL.look(car)`, `DEAL.meta(id)`. Colours and copy only. No logos exist; don't imitate a real one.
- **Replays and highlights:** `e.replay` is `{ key, log }`, where `log` is the pitch's place in the game's log. `DingersScorebook.flight` gives speed, angle, distance and direction.

In the page these are `DingersCareer.DEEP`, `.DEAL`, `.TIES`, `.ARC` and `.TALE`. Call `DingersCareerLoad()` first: Career's files load only when needed.

## 9. Good places to start

1. Home: replace `DingersCareerRooms.today` with a real headquarters built on `DEEP.hq`.
2. Listen for intensity 3 events and give each its own scene.
3. Draw the new share cards.
4. The museum as a place to walk through, from `DEEP.museum`.
5. Sponsor colours on banners, gloves and the signature model.

## 10. Performance

- At a quarter of this Mac's speed, every new screen builds in about 2 ms, and so does saving a career.
- Career adds about 9 scripts, loaded on demand. Home, the Derby and Three Innings don't wait for them.
- The league is worked out from the seed when asked for, not stored. Cache it if you draw it every frame.

## 11. Known limits

- A very long career still shares about 48% of its stories with the next (34% up to the fourth big league year).
- Players who hit well reach the Hall of Fame often: 29 of 48 in one comparison, the same before and after this work. The bar was left alone.
- Every test career that played its own at-bats became captain. That was also true before.
- Test careers are simulated. Nobody has played a full career by hand on this branch.
- From the new clubhouse design, not changed here: some home screen labels are 11px (the site's floor is 12px), a few buttons are 42 or 43px
  tall (the floor is 44px), and at 320px wide the menus in Settings run off the right edge.
- Checked in Chrome at phone and desktop sizes. Not checked on a real iPhone or in Safari.
- The leaderboard and online backup screens can't reach their servers from a local copy.

## 12. Tests

```
node tools/dingers-career-depth-test.cjs 48     whole careers, about 15 seconds
node tools/dingers-depth-test.cjs               Three Innings, Derby, events, cards
node tools/dingers-test.cjs
node tools/dingers-career-audit.cjs
node tools/dingers-career-cohort.cjs
node tools/dingers-journey-test.cjs
node tools/dingers-crossroads-test.cjs
node tools/dingers-plays-test.cjs
node tools/dingers-spacing-test.cjs
node tools/dingers-graphics-test.cjs
node tools/dingers-career-totals-test.cjs       level totals, strike-swinging counts, promotion goals
node --test worker/test/*.test.mjs
python3 tools/dingers-browser.py [--webgl]          needs Playwright and a server on port 8797
python3 tools/dingers-journey-browser.py [--webgl]
```

Last run Dec 27, 2026, on this branch rebased onto main with the new clubhouse design. All of the above passed, with and without 3D.

- 48 simulated careers: 48 finished, 48 reached the majors. 749 full seasons averaged .283 and 24 homers. The best season was .401.
- MVPs in 4 careers, Hall of Fame in 32, a title in 22. About 10 long stories a career, all 18 seen, none left hanging.
- 9 saves made by the live version (college, draft, minors, mid at-bat, majors, October, an open offer, winter, retired) opened in Chrome with their numbers intact.
- Pitches and fielding plays compared with the live version: identical output.

## 13. Run it yourself

From the top folder, `python3 -m http.server 8797`, then open `http://127.0.0.1:8797/wip/dingers/`. Useful endings: `?career=1`, `?flat` (no 3D), `?debug`.
Use `127.0.0.1`, not `localhost`: saves are kept apart by address.

Branch: `feat/dingers-depth`. Last code commit: 437bfbf2a.

## 14. Next-generation round (branch `feat/dingers-next-gen`)

Results and known problems: `docs/Dingers-next-gen-review.md`. This round did change rendering, animation and cameras. The rule files are untouched.

| File | Job |
|---|---|
| `homer.js` | What a home run meant: title, cameras, fireworks |
| `matchday.js` | Three Innings matchup board, lineups, Player of the Game |
| `career-fans.js` | Regulars, heckles, letters, second tellings |
| `career-cards.js` | Card designs, backs, serials. The photo comes from `A.cardPhoto` in `app.js` |
| `career-aims.js` | Optional long aims and chapter scenes |

- Optional save fields, no version change: `card.lk` (look frozen on the card), `letters`, `aim`, `aimed`, `once.turned`.
- Uniform folds are `foldH` in `engine.js`. Player tab photo is `portraitUp` in `career-ui.js`.
- New checks: `dingers-homer-test`, `dingers-matchday-test`, `dingers-cards-test`, `dingers-aims-test`, and `dingers-career-voices` (repeat and save-size limits).
