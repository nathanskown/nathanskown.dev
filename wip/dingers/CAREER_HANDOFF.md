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

## Not built (on purpose or for later)

- Public leaderboards (the brief said not yet). Multiplayer.
- Logos of any kind.
- Development attributes affecting the swing. If that is ever wanted, it needs the owner's OK and its own
  difficulty testing, since it would change how hard batting feels.
- The average-tier test career ends up stronger than a typical player would. The career balance could use a
  real playtest with the owner.
