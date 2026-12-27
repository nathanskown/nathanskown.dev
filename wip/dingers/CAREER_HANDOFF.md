# Dingers Career mode: handoff

Career mode follows one made-up hitter from a college showcase to retirement and the Hall of Fame vote. This file
is for the next builder. It is listed in `.assetsignore`, so it is never served on the site.

## The rules this build kept

- **Batting** uses the current main branch sim.js unchanged. Career passes inputs straight through.
  Scout and development ratings apply to progression and simulation only.
- **Daily Challenge** uses the existing simulation and separate saves. The browser test checks the daily
  save before and after a Career interruption and reload.
- **Free.** The shop and bank use game money earned by playing. No real money, ads or paywalls.
- **Fictional people.** Players, pitchers, coaches, colleges, broadcasters, sponsors and reporters are made up.
  Clubs use real names and colours only (no logos), as the rest of Dingers does.
- **The player is "you" or their name in all text.** Made-up NPCs may be "he".

## Files

| File | What it owns |
|---|---|
| `js/career.js` | The career itself: levels, the schedule, promotion readiness, demotions, the call-up, big league seasons, the All-Star break, the trade deadline, October, awards, the winter, retirement, save migration, import/export, `autopilot()` for tests |
| `js/career-life.js` | Development attributes, standing (fans, clubhouse, manager...), daily goals, the shop, sponsors, contracts, arbitration, free agency, Hall of Fame scoring, the 42 extra trophies |
| `js/career-world.js` | The league around you: standings, playoff brackets, league leaders, rival stat lines |
| `js/career-events.js` | 44 story events (with `career-story.js`'s own, 66 in all) |
| `js/career-story.js` | Personality, walk-up songs, looks, the first 64 trophies, the original events |
| `js/career-panes.js` | The hub's five tabs (Home, Player, Stats, Clubhouse, More) and the 1080×1350 share card. Read-only views |
| `js/career-ui.js` | The flow: taps, saving, recaps, offers, the winter, cutscenes, retirement, backups, the dev sandbox |
| `css/dingers.css` | All `.cr-*` classes (at the end of the file) |
| `js/sound.js` | `crowdSize(v)`: Career makes the crowd louder at bigger parks. Every other mode keeps 1 |
| `tools/dingers-test.cjs` | The career tests (see Testing) |

Load order in `index.html`: career-story, career-events, career-world, career-life, career (before app.js);
career-panes, career-ui (after it).

## How a career goes

1. **College showcase**: three games. The draft pick comes from those games and the player's tools.
2. **Minors**: rookie ball, Single-A, High-A, Double-A, Triple-A. A high pick with good tools starts higher. Each
   level has a **promotion readiness** meter: performance (blended so one hot week isn't everything), manager trust,
   scout reputation and level objectives (three per level). The Home tab says what's holding you back and roughly
   how many games are left. A very hot hitter can skip a level. A struggling one can be sent down (Double-A and up only).
   An earned promotion is never taken back.
3. **The call-up and big league seasons**: 25 featured games a season. The games in between are simulated from the
   player's development ratings, blended with up to 53.3% of their own last 80 played at-bats, so how you actually hit counts.
   Includes the All-Star break, the trade deadline, a possible trade, an option to Triple-A for a slump (once a season),
   the October bracket, the awards (batting title, home run and RBI leaders, MVP, Rookie of the Year, World Series MVP).
4. **Winter**: sponsor offers, arbitration, extension offers (only after a good year), free agency, a training focus.
5. **Retirement**: allowed after 3 big league seasons or at 35. Forced at 42, or at 36+ after a season nobody will pay
   for. Then the Hall of Fame vote: 100 points to get in, 125 on the first ballot, from longevity, production,
   awards, titles, milestones, records and reputation. Finished careers go to the Hall of Careers on the device.

In three seeded runs the great, average and struggling hitters reached MLB in 49, 48 and 82 featured
games. These are individual examples. Different draft placements and story choices affect the climb.
One pre-debut demotion is possible. MLB options are handled separately.

## Saves

- Keys: `dingers.career.v1` (the save; the name kept for old players), `.bak` (the backup), `.hall` (finished
  careers), `.prefs` (cutscene setting), `.dev` (the sandbox copy).
- `VERSION = 2`. `C.migrate()` upgrades a version 1 save; the old save is copied to `.bak` first. Version 1's
  "done" stage becomes a big league career; a version 1 player mid-climb keeps their level.
- More → Settings: copy a backup code, download a backup file, restore from either, bring back the previous save,
  or retire/start over (the old career goes to the Hall, not the bin).
- **Any new save field needs a default in `migrate()`**, and bump `VERSION` if old saves need changing.

## Screens

- **Hub**: header (level, club, record, player, standing chips, the next game) and five tabs.
  - Home: readiness or the playoff race, today's three career goals (one swap a day), the Dingers Network paper, the feed.
  - Player: card, development bars, standing, contract, tools, scouting report.
  - Stats: career, season (with game log), league (standings and leaders).
  - Clubhouse: people (relationships and rivals), shop (with a confirm step), bank (sponsors and history).
  - More: trophies, scrapbook (each memory shareable), news, the Hall, settings.
- **Cutscenes**: every one has Skip. The "Big moments only" setting skips the small ones. Reduced motion (the
  device setting or the game's own) keeps the camera still and turns off confetti and fireworks.
- **Story decisions** come up at most every few games, not after each one.

## Dev sandbox (localhost only)

Open `http://localhost:<port>/wip/dingers/?careerdev`. More → Settings then shows jump buttons (Double-A, the majors,
October, the winter, retirement, and leave the sandbox). They work on a **copy** in `dingers.career.dev`, under a "Sandbox copy" banner:
the real save, the Hall and the Daily Challenge are never touched. The sandbox can't be turned on in production.

## Integration checks

- Run `node tools/dingers-test.cjs` from the repo root. This includes three careers, comparison of each
  manual pitch with standard batting results and 200 simulated games with baserunner checks.
- Run `python tools/dingers-browser.py` with Playwright and Chromium for mobile navigation, interrupted
  at-bat recovery, corrupted primary save recovery and regression tests for the other modes.
- The locker camera in camera.js accepts portrait options full, face and back. The look editor and
  storyboard use these options in WebGL. The fallback keeps the story and skip controls.
- Physical device performance testing remains outstanding. The player salutes or celebrates in selected
  scenes. Draft, farewell and induction replays are available from the scrapbook.
- Career passes the crowd multiplier to the renderer each frame. Other modes default to full attendance.

## Playtest rounds 20 and 21 (branch feat/dingers-career-round20-21)

Rebuilt from the "Dingers playtest" doc's notes (its own fix files couldn't be reached).
- Sim vs. playing: `car.simShare` tracks how much of a career the sim bats. Simulated at-bats lose a little
  (more strikeouts, fewer hits and homers) as that share grows, and played at-bats count for less after 32.
  A sim-only career now hits about .530 OPS and stays out of the Hall. A line under the sim buttons says so.
- Aging: from 33, contact, power and eye drop each winter, injury risk rises, and the walk-up line shows bat
  speed. None of it touches the swing you take yourself (timing, contact windows, physics are unchanged).
- Service time counts a season only with 150+ big league plate appearances. The Hall needs 10 seasons;
  production counts from .820 OPS. After retiring, a ballot runs up to five winters: 75% in, under 5% off.
  The Player tab has a Hall of Fame watch with what's left.
- Releases: poor seasons can end in a release. You choose a minor league deal (0 to 2 clubs) or retire.
  Coming back from one earns the Comeback trophy. Minor league options are counted and shown.
- Leaders and awards: 17 rival hitters per league, 3 stars, one of them a real batting-title threat. MVP
  needs No. 1 in OPS (or No. 2 with a contender and a crown). All-Star picks use the full season's ranks.
- Team scoring: the stronger club now scores more, and your own at-bats replace a share of the lineup's
  runs instead of adding on top. In October, club strength counts for more.
- Draft: combine numbers from your showcase swings, and a "Let the draft decide" button (three interested
  clubs, one takes you). Draft night wording depends on the round.
- Money and Leadership: Legacy purchases ($5M to $50M) count toward Leadership and the Hall. Free agency
  offers are tagged Most money, Best chance to win, or Biggest role. Captain after 5 seasons.
- Stories: each one at most four times a career; bus trouble never in the majors; team dinner once per
  level; the duplicate "family" and "kid" names fixed (the $300 tickets work now); ten veteran stories
  (camp, day off, first base, mic'd up, old teammate's team, farewell trip, a rookie's bat, contract
  year, coaching offer, last season). Rival news twice a season at most; headline and scout lines rotate.
- Screens: one Leadership number, player card art, no left-throwing infielders, no school offered twice,
  hand an unfinished at-bat to the sim, a line on what happened between your at-bats, "You're on base"
  after a walk or hit, "Continue · name, level" on the home button, the hub keeps one height on every tab.
- Daily game, labels only: the pitch list shows the count before each pitch, the two-strike hint explains
  the +15 and waits between pitches, the batter tag updates right after an out, the home Continue button
  shows outs and count, and the park note is reworded. The pitch mix label stays "in this count": the
  mix does change with the count (sim.js mixFor), just not at even counts.
- The four items left open after those rounds are now done (branch feat/dingers-outstanding):
  - Scoreboard: the call ("Strike three", "Ball") clears its words once it fades, so nothing stale stays in the
    page for the next batter. A ball, strike or foul no longer also takes over the big screen with the same word;
    only the end of a plate appearance does (app.js clearCall, boardPayload).
  - Stats calendar: days before No. 1 and after today are blank, missed days look different from played-late
    days, today has a dashed outline (in progress or not), and a started-but-unfinished day has a bar. Every day
    from No. 1 to today is a button: the calendar is the archive. Old days count as played late, as before.
  - Locker: six pieces of gear unlock with feats instead of streaks (ACH in app.js): a walk-off, a 450-foot
    homer, 3 and 8 park stamps, 10 daily homers, 20 in a Derby. Without 3D (?flat) the Locker shows a flat
    picture of your gear. Still only for looks.
  - Mentoring (career-life.js mentorCheck/mentorWork/mentorWinter, career.js mentorWinter): from age 30 with 4
    big league seasons the club pairs you with a made-up prospect. Three story scenes (menteeFilm, menteeVisit,
    menteeSlump) are your time with him; each winter he may move up. Reaching the majors gives Leadership and
    the Mentor trophy. Up to two a career. Shown on the People tab.
- Round 22: the other builder's commits on main covered the tab bar, crowds, injuries, sponsor cooldown,
  hometown night, salary line and labels. This branch adds the rest: rival news says who's ahead, no double
  period after a brand, no promo/mascot/crowd lines in rookie ball, no hitting coach sharing a surname with the
  manager or roommate, practice drills keep the jam's own goal, and the Derby park hover is no longer gold.

## Playtest round 23 (branch feat/dingers-round23)
- Repeats: rival ace starts capped (3 a season in the minors, 2 in the majors, never two in a row); at most 2 injuries a season, 30 games apart; a second slump in a season is a news line, not a card; one-off gags (tacos, rain, mascot and so on) happen once a career (`GAG` in career-story.js).
- Hall of Fame: ten winters on the ballot (`ballot()` in career-life.js). Only an overwhelming case goes in on the first ballot; the Production score charges for an OPS under .840.
- Numbers and wording: milestone trophies count big league hits and homers only; fans don't drop after a win or a game with a hit; "No Hits, Still the Hero" headline for a winning RBI without a hit; each sponsor has its own shoot line; rival meetings are counted ("the first meeting", "round 3").
- Baseball logic: college picks start at Single-A or High-A, never rookie ball; college games are played at the college's own field; story cards from the minors are dropped on a promotion (`move()`); college Leadership training becomes Contact; the 3-hit goal is the same at every level.
- Names: a new manager, roommate or coach never shares a surname with anyone you already know (`castName()` in career.js). Older saves keep the names they already have.
- New: a result card after every decision and offer (what happened and what changed: fans, money, clubhouse, trust, confidence, relationships). Simulated at-bats name the out or hit ("Grounder to short", "Double into the gap"); the words use their own dice, so game results are unchanged. A "years in between" card before the college showcase.
- Pictures: `js/career-art.js` draws everything in code (no image files): 19 scenes in your club's colours with day, dusk, night or storm light, picked the same way every time for the same event; faces made from a name (staff in your cap, the agent in a suit, the reporter with a press badge); college pennants with initials and a one-line campus note. Decisions show "who's in this story". Tapping a person on People opens their profile (head to head for the rival pitcher, and every note between you).
- Not changed: the full-screen cutscenes keep their 3D ballpark behind them, so they get no drawing. "Score read 0-0 after a 2-0 inning" was not reproduced.

## Round 23 pictures, part two (branch feat/dingers-round24)
- Rival card: before a game the rival ace starts, the home screen shows his card (face, hand, pitch mix, top speed, meeting number, your record against him, the last note between you). `rivalCard()` in career-ui.js.
- Ballpark scenes grow: the drawn ballpark has a bleacher and a small board in rookie ball, then more rows, light towers, an upper deck and a big video board up to the majors, a little bigger each big league season (`parkSize()` in career-ui.js, `c.size` in career-art.js).
- Trophy case: the Trophies screen opens with a drawn wooden cabinet; earned trophies are gold or silver, the rest faint outlines (`shelf()` in career-art.js).
- Cutscenes with no 3D ballpark behind them (flat mode, no WebGL) show a drawn scene with a slow pan; reduced motion keeps it still. With 3D on, the 3D shot stays the picture.
- After a mid-season promotion, the home screen's stat line says "At Double-A:" so it isn't mistaken for the whole season.

## Round 24 fixes (repeats and placeholder text)
- `car.once` holds things that happen once a career. Seasons never reset it (`car.flags` still resets each season); `migrate()` fills it from the current season's flags for older saves. Side-story `scene()` checks it, so the first paycheck, the broadcast booth, Opening Day and Giveaway night show once.
- Story choices: each of the 10 stories once a career, at most one a season, never in rookie ball, after 4 games, with its own setup line naming the teammate (`setups` in career-journey.js).
- Local events: 9 small moments, each once a career (`locals` in career-journey.js). Jersey swap once per club; the Double Take nickname once, and never when the player already has a nickname.
- Slumps: the hitting coach has four ideas (`SLUMP` in career.js), one per sit-down; after four, a slump is a news line.
- Rival desk: big league hits at 100 and every 500; in the minors "has N hits this season", every 100, at least 45 games apart. Rookie-ball rival games stay inside one complex league.
- Feed likes are whole numbers. Scouting notes: twice a season at most, never the same opponent twice. The Summer Derby invitation counts your invitations.

## Round 25 fixes (the season pushes back)
- Injured-list stints near the end of a big league season count the simulated games not yet dated, so a
  season never runs past game 162 (`simUndated` in `simGames`).
- The new-player protection keeps the roster spot, not the everyday job: after one full big league season
  (450+ PA before this one), a protected hitter under a .580 OPS sits half the simulated games until the OPS
  is back to .620 (`benchCheck`, `BENCH_SKIP`). About 500 PA a year instead of about 650.
- Summer Derby: only the league's top 8 home run hitters at the break with 15+, or an All-Star with 18+.
- Player of the Week: at most once a season (`car.season.potw`).
- Scouting notes count this season's balls (`c.zonesY`); the spray report keeps the career total.
- The manager's catchphrase no longer sits under every story card; practice-field drills drop the
  personality answer; "Let the draft decide" uses `dg-cta`.

## Round 26 (owner requests, Dec 19)
- Personality answer ("Clubhouse clown · Break the tension" and the others) shows only on stories whose title fits
  that personality (`FITS` in career-story.js): about 1 in 4 story cards instead of every one.
- Standings: the Career home screen shows your division (majors) or your farm league plus the big league club's
  division (`C.parentLeague`, rebuilt from the seed, never saved). The Stats → League pane shows it too.
- Rating ceilings: `C.maxed` (a rating at its own ceiling, never above 80). Training buttons, the three-game plan and
  the skill tree show "Maxed" and won't spend on it; the skill tree also refuses points within half a point of 80.
- October: every postseason game was already played one at a time (with "Sim this game"). New: a drawn October park
  (`ART.october`: bunting, the round on a banner, series lights per team, confetti and a cup for champions) on the
  home screen, each postseason result and the end-of-October screen, plus a "Road to the title" list.
- Career's Summer Derby hides the game scoreboard, count, outs, pitch-guess and swing-type controls and the per-pitch
  points (`data-summer` in app.js and dingers.css); the tag reads round, pitch and homers. The Derby screen text reads
  "You vs. …", with the other matchups and results below.

## Round 27 (owner requests, Dec 19)
- The club's winter (`clubWinter` in career.js): at each winter (and at the end of a minors season, for the big league
  club), 1-3 lineup regulars leave (free agency, trade, retirement, non-tender) and made-up replacements arrive, plus
  two pitching-staff moves and an outlook from next year's projected team strength. Shown on the winter screen and
  the minors season-end screen. Arrivals replace players in the big league lineup (`car.roster`), are marked "new this
  year", and stay at least a season. Your roommate never moves.
- Sponsors rotate: a brand that pitched you in the last three years waits its turn (`car.spAsked`), new brands get a
  boost, and five more made-up national partners widen the big league pool (25 brands in all).

## Round 28 (whole-game audit and graphics, Dec 22)
- Uniforms crease like cloth (`foldH` in engine.js, close-up players only; `uP.w` on a material = how snug it fits).
  The pitcher and catcher wear numbers. Padded, club-coloured wall with made-up signs behind the plate (`padMat`).
- Laptops: on a deep fly the control panel slides away (`data-watch`), so the park fills the screen.
- New menu art without the baked-in logo: `img/tile-career.jpg`, `tile-park.jpg`, `tile-derby.jpg`. `tile.jpg` stays:
  the site's /wip/ page uses it.
- Career: college offers never share a description (`ART.campuses`), the October picture tops the playoff game card,
  and the retirement page opens with the career line and the Hall of Fame verdict.

## Round 29 (the rest of the audit, Dec 22)
- **Career loads on demand** (`js/career-load.js`, the only Career file in index.html). It fetches the nine Career files in
  order when someone reaches for the Career card, or quietly on the home screen when a save exists. A new Career file must be
  added to its `FILES` list. app.js must look up `self.DingersCareer` when it needs it, never at start-up.
- Creating a player goes straight to colleges; the look screen is optional. Long tabs use `P.fold` (remembers what you
  opened) and `cut`/`rest` (short lists with a "Show more" button).
- The big screen in the park shows the last pitch, not the score and count the corner bug already has. On a homer the call
  sits below DINGER! (`cur.boardUp`), and the fireworks no longer grey the picture.
- Fielders and runners wear made-up numbers (small jersey textures). Parks are drawn from above in colour (`parkShape`).
- `og.jpg` and `tile.jpg` are new. Change the `?v=` on the og:image link when the picture changes.

## Round 30 (saving and online backup, Dec 24)
- **Online backup** (optional, one tap, no account): `js/career-sync.js` (codes, locking, matching two copies; no screens),
  the screens in `career-ui.js`, and `worker/dingers-career.js` (`POST /api/dingers/career`), which reuses the study tool's
  Durable Object class in an instance of its own. The server only ever gets locked data: never send it the code, the key or a
  readable career. The code sits after the `#` in the private link, and `career-load.js` takes it out of the address at once.
- Careers are never merged or silently replaced. If both copies moved on, the player picks (`renderClash`) and the other one
  becomes that slot's previous save. Nothing is replaced during an at-bat. A backup belongs to one career (`seed`), so a new or
  restored different career in the slot is never sent over it.
- Each slot has its own link (`dingers.career.link`, `.2`, `.3`). Sent at most every 30 seconds, after each game, and on leaving.
- Smaller fixes: a half-made player is kept (`dingers.career.draft`), Home shows when the career was last saved
  (`car.savedAt`), the browser is asked not to clear saves, and people inside Instagram and similar apps are told to open the
  game in Safari or Chrome first. The backup is offered after three games, then once more 40 games later.
- Tests: `node --test worker/test/dingers-career.test.mjs`.

## Live plays, milestones, rival, rings and the season film (Dec 26)
- **Live plays** (`career-plays.js` decides, `career-live.js` acts them out in the park): at most one a game, after an at-bat you
  played yourself, on the bases or at your position. Never when a run is riding on it, so the score, the box score (except a stolen
  base) and the swing never change. The chance on the button is the chance used, and leaving mid-play never gives a second try.
- A clip is a script: actors with timed marks, looks and poses, and a ball. `bag:` and `step:` plant a foot on a base. Two cameras at most.
  With reduced motion or short scenes it goes straight to a still picture of how it ended; without 3D it is words and a drawing.
- **Round numbers** (`Y.MARKS`): a countdown on Home when close, then a scene and a curtain call. Older saves are never told about ones
  already passed. **Rings** on the next Opening Day with the same club. **Rival** card once a game. **Season film** at season's end.
  New sets: `numbers` and `statue` in `career-sets.js`. Set pieces must stay within 90 feet of the middle (the graphics test checks).
- The far crowd is drawn as small heads and shoulders (`speck` in `engine.js`), near seats as real 3D people (`crowd.js`).
- Slow-motion replays play after homers and walk-offs (owner's choice, Dec 26, 2026), from one camera with no cuts. "Slow-motion replays" in Settings turns them off, and so does "Short highlights". With a replay coming, a homer stays on the seats and skips the trot shot: hit, seats, replay. The trot then plays behind the result card.
- Tests: `node tools/dingers-plays-test.cjs`.
- `node tools/dingers-spacing-test.cjs` acts out real plays and fails if fielders and runners pass through each other; it also covers RBI on double plays and the league RBI race.

## Dingers 2.0: depth (Dec 27)
- The full account is `docs/DINGERS-CODEX-HANDOFF.md`: new files, events, data for whoever draws it, saves and tests.
- Save version 5. `C.READS` in `career.js` is the only list of versions that open. A second list in the screens once turned every version 4 save away
  before release, so never add another.
- `career-rooms.js` is plain on purpose and safe to replace. The rest of the new Career files hold rules and words, not looks.
- Rivalries, specialties and chemistry never touch a pitch you see (`dingers-career-depth-test.cjs` checks it).

## Not built (on purpose or for later)

- Public leaderboards (the brief said not yet). Multiplayer.
- Logos of any kind.
- Development attributes affecting the swing. If that is ever wanted, it needs the owner's OK and its own
  difficulty testing, since it would change how hard batting feels.
- The average-tier test career ends up stronger than a typical player would. The career balance could use a
  real playtest with the owner.
