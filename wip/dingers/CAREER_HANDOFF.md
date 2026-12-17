# Dingers Career mode: handoff

Career mode follows one made-up hitter from a college showcase to retirement and the Hall of Fame vote. This file
is for the next builder. It is listed in `.assetsignore`, so it is never served on the site.

## The rules this build kept

- **Batting is unchanged.** Nothing in `sim.js`, `pitching.js`, `innings.js`, `engine.js` or `field.js` changed.
  The only link from Career to the swing is the old small nudge in `app.js` (`boost`, built from `car.r`: contact,
  eye, power and clutch). The six new development attributes live in `car.dx` and are read only through
  `DingersCareerLife.dev()`. They feed promotion, scouting, contracts, the simulated games and the story, never the swing.
- **The Daily Challenge is unchanged.** `same.js` (19 days replayed: 0 different) and `?check` (732 games, 0
  problems) both pass. Career keeps its own `localStorage` keys and never reads or writes the daily ones.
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
   player's development ratings, blended with up to 60% of their own last 80 played at-bats, so how you actually hit counts.
   Includes the All-Star break, the trade deadline, a possible trade, an option to Triple-A for a slump (once a season),
   the October bracket, the awards (batting title, home run and RBI leaders, MVP, Rookie of the Year, World Series MVP).
4. **Winter**: sponsor offers, arbitration, extension offers (only after a good year), free agency, a training focus.
5. **Retirement**: allowed after 3 big league seasons or at 35. Forced at 42, or at 36+ after a season nobody will pay
   for. Then the Hall of Fame vote: 100 points to get in, 125 on the first ballot, from longevity, production,
   awards, titles, milestones, records and reputation. Finished careers go to the Hall of Careers on the device.

Typical pace (from the tests): a great player reaches the majors in about 34 featured games, an average one in
about 53, a weak one in about 64.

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

## Testing

- `tools/dingers-test.cjs` runs everything (the original game tests plus Career). Career part: three careers
  (great, average, struggling) played start to finish with `autopilot()`, checking the swing nudge formula,
  ranges, scenes, at least 12 events, time to the majors (great 25–60 games, struggling slower), that only the great
  career makes the Hall, determinism, the shop (no double buys, no buying without cash), daily goals (3, one swap),
  migration from version 1 and refusing bad import codes.
- Last results: great .415/1.138, 408 HR, Hall 167. Average .322/.922, Hall 159 (this tier's simulated player trains
  well; it still makes the majors much later). Struggling .212/.609, Hall 36.
- Checked by hand in the browser at 375×812, 390×844, 320×568, 740×360 and 1280×800: every tab and sub-tab, the
  shop, a played game, simulated games, recaps, cutscenes, offers, October, the winter, retirement and the share
  card. No console errors, no sideways scrolling, no text under 12px, no tap target under 44px.

## Not built (on purpose or for later)

- Public leaderboards (the brief said not yet). Multiplayer.
- Logos of any kind.
- Development attributes affecting the swing. If that is ever wanted, it needs the owner's OK and its own
  difficulty testing, since it would change how hard batting feels.
- The average-tier test career ends up stronger than a typical player would. The career balance could use a
  real playtest with the owner.
