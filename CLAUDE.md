# nathanskown.dev: rules for this site

Nathan Skown’s portfolio: Markets, Sports and Games (still at /music/). Plain HTML/CSS/JS served by a
Cloudflare Worker. **Every push to `main` is live within a minute or two**, and data bots push to `main` every hour.
The owner is not a programmer: explain changes in plain words, one sentence each.

## How pages are made
- `finance/` and `sports/` pages are **generated**. Edit the design in `src/<section>/*.dc.html`, register routes,
  titles and descriptions in `tools/build_pages.py`, then run `python3 tools/build_pages.py`. Never hand-edit
  `finance/**/index.html` or `sports/**/index.html`.
- Home, About, Career, Under the Hood, Status, Editions and `music/` are hand-written HTML.
- After changing anything in `assets/` or `music/assets/`, run `python3 tools/stamp_assets.py` (build_pages does it for you).
- After a change to a project under `/wip/` is committed, run `python3 tools/stamp_wip.py`: it writes each card's "Last changed" date from git. Never type one.
- `data/` is written by GitHub Actions (`pipeline/`, `.github/workflows/`). Don't hand-edit data files. The one
  exception is `data/finance/editorial.json` (see Sources).
- Anything that shouldn't be served as a public file goes in `.assetsignore`.

## Look (every public page)
- Light and Dark share one layout. Classic Terminal keeps the original page styles, commands, clocks and numbering.
- `assets/appearance.js` resolves the saved choice before paint, handles Back and supplies shared navigation and Appearance ("Match my device" is the default). `assets/navigation.css` styles both and holds the line colors: `--edge` for separators and controls (3:1 against the page), `--hair` for faint table rules.
- The homepage uses `index.html`, `assets/portfolio.css` and `assets/portfolio.js`. Keep all four animations pausable, reduced-motion aware and idle off-screen.
- `assets/interior.js` and `assets/interior.css` adapt the other pages. Scope modern rules to html.modern. The generated dashboards also use `assets/dc-runtime.js` for inline palette mapping.
- Light uses warm paper #faf9f5, ink #1e1e26, violet #5035c7, market green #146244 and sports rust #a83b14. Dark uses #091215, ink #f2f6f4 and mint #89f6cd, with green, peach and lavender project accents. Use semantic success, warning and error colors with text labels.
- Modern pages use DM Sans, small labels included (13px, sentence case). IBM Plex Mono is for figures only. Source Serif 4 italic appears in exactly two places: "Skown" on the homepage and "The seat in between" on Career. Never in other headings.
- Structure comes from a heading and a thin rule, not boxes inside boxes. Corners are 8px (controls), 16px (cards) or a full pill. Sentence case, not capitals, in Light and Dark.
- Shared pieces: `NSKN.footer` and `NSKN.icon` (`assets/appearance.js`), the search and section bar (`assets/interior.js`), arrows from `assets/fonts/nskn-icons.ttf` (made by `tools/make_icon_font.py`). Reuse them.
- Search in Light and Dark is one window (`assets/search.js`, opened by `NSKN.search`): stocks, teams, games and pages. Add a new page to `NSKN.pages` in `assets/appearance.js`; Classic's command line and HELP read the same list. In Classic an exact ticker wins over a page name, and `GO` forces the page.
- Motion has one setting, `NSKN.motion` (`nskn.pause`). Every pause button sets it and everything that moves listens to it. Never add a separate one.
- Interactive extras on the generated pages (owner's picks, Dec 23, 2026; Light and Dark only) hook on in `tools/build_pages.py` (`extra`) and share `assets/page-extra.js`: ownership explorer (IR), chart annotations (Company), panel dragging (Markets), beat the model (Game), team stars and game importance (Scores), head-to-head reveal (Simulator), scenario lab (Playoff odds, NFL), season rewind (NFL teams). Each reads the page's own data. NFL division chances come only from the house model (`assets/nfl-race.js`), never a betting market.
- Homepage extras: the knot turns by hand, project cards open into moving scenes, a waterfront follows the visitor's clock, "Today on NSKN" shows live facts with their time, and "Pick up where you left off" (`NSKN.recent`) stays in the browser for 7 days.
- When a feed is late, the note goes beside the figure (`.f-late`), with the date of the figures. A new page or job also goes in the `MAP` list in `status/index.html`, which shows the pages each feed supplies.
- Wide team tables fold into tap-to-open rows on phones (`.s-fold` in `Tool.dc.html`).
- The game card on `/music/` (`music/assets/game-card.js`) only reads each game's own save. Never write to one from there, and never add scores from different games together.
- A "Challenge a friend" link holds the songs and the sender's score after the `#`, nothing about the person. Practice rounds only.
- Wording or markup that differs by theme uses `modern-only` / `classic-only`, or `{{modern}}` / `{{classic}}` in the `.dc.html` designs. A page's modern layout never changes Classic.
- On a phone (375x812) the main thing comes early: Markets and Company charts by 550px, the first game on Scores by 500px, the first Games Play button by 600px, the Career rings by 450px.
- Homepage knot, Markets skyline (`assets/market-skyline.js`, decorative and never tied to prices) and Sports ball (`assets/sports-orbit.js`) are the owner's chosen graphics.
- Every page has one signature drawing, chosen by the owner (Light and Dark only): Home knot (no lines from it to the projects: the owner removed them), About margin notes, Career train map, Markets sky (follows NYSE hours, never prices), Sports playing surface, Games arcade machines, Company certificate, IR share register, Earnings bars, Macro weather map, Screener sieve, Team pennants, Simulator head-to-head reveal, Playoff climb, Track record squares, Under the hood layers, Status pulse, Editions time slider (`assets/editions/v4-*` is the Dec 23, 2026 look), WIP pegboard. Those built from data live in `assets/page-art.js` (`<page-art kind data-v>`), the rest in `assets/interior.js` and `assets/portfolio.js`. Keep them drawn from the page's own data. Only a section's landing page may show another page's drawing.
- `/finance/`, `/sports/` and `/music/` are landing pages where the visitor picks a page (owner's choice, Dec 23, 2026): a whole city under the New York sky, the ball on its field, a dark arcade of four machines. Markets and Sports: `src/<section>/Landing.html`, `assets/section-landing.*`, with the pages' own drawings at full width (`data-size`). Games: `assets/games-preview.*` and the machine builder in `assets/interior.js`. The market overview is `/finance/overview/` and the scores are `/sports/scores/`; `assets/section-gate.js` forwards old links and sends Classic straight there. The owner's digest sign-up banner shows only on the Sports landing page.
- **Exception: the private family archive (`/family/`, `worker/family-pages.js`)** has its own design on
  purpose (owner's choice): sleek black-and-white editorial look (system serif and sans fonts, hairline rules, small
  uppercase labels), light/dark to match the device, no terminal chrome. Its only colours are the four family-line
  colours. The home page is a zoomable top-down tree (`worker/family-tree.js` lays it out) filtered by the four
  grandparent lines; profiles lead with headline facts. Don't restyle it to match the site.
- **Exception: the Dingers game (`/wip/dingers/`)** has its own design on purpose (owner's choice): a 3D night-game
  ballpark drawn with WebGL (`js/engine.js`, `js/world.js`), broadcast-style glass panels, system condensed fonts and
  the real clubs as close to life as possible (owner's choice): real names, colours, home whites and road greys,
  pinstripes, jersey wordmarks and cap letters in generic lettering, and each home park's wall. Career mode (`js/career.js`) also uses the real minor league affiliates' names (names only, in the parent club's colours); its colleges, players and pitchers are made up. Club logo artwork is
  never drawn or copied (trademarks); only official licensed image files the owner supplies may add logos. No terminal chrome. Its text-size names
  and contrast rules still apply. Don't restyle it to match the site. A day's jam never changes once that day has
  begun: edit the jam list only by adding a new era that starts tomorrow (`JAM_ERAS` in `js/sim.js`).
  Career's optional online backup (`js/career-sync.js`, `worker/dingers-career.js`) follows the study sync's rule: the server only
  gets locked data, never the code, the key or a readable career. It shares `worker/study.js`, so run both tests after changing that.
- **Exception: the quest tracker (`/zombies/`, `worker/zombies.js`, `worker/zombies-page.js`)** is open to anyone with the link
  (no password, owner's choice) but unlisted: noindex, and never linked or named on another page unless the owner asks. Its quest list is `worker/zombies-quests.json`,
  copied from the Call of Duty Wiki page named in that file, never from memory. Never change a quest's `id`: saved progress
  is tied to it. Progress stays in the visitor's browser, plus a cookie copy because Safari can clear the first after a week.
- Classic Terminal only: black background, glowing monospace text: **IBM Plex Mono** for text, **VT323** for big numbers and headlines.
  Terminal fonts are served from `assets/fonts/` (`fonts.css`), never from Google Fonts. Keep Classic square-cornered. No stock photos.
- Classic Terminal chrome: title bar (`1-NSKN` brand, live dot, clock), command line, colored function-key bar,
  section sub-bar, numbered panels with a colored header band. Scanlines as a `body::after` overlay.
- Reuse the section's stylesheet and classes. Don't invent new chrome:
  Markets and Sports use `assets/finance.css` / `assets/sports.css` (`.t-*` classes), home and story pages use
  `assets/site.css` (`.nk-*`), Games uses `music/assets/music.css` (`.mx-*`).
- Phone: works at 375px wide with no sideways scrolling, tap targets at least 44px, inputs at 16px (stops iOS zoom).

## Work in progress
- Unfinished projects (everything under `/wip/`) are linked and named only under `/wip/`, with two exceptions:
  the homepage has a single small "Work in progress" link, and the Games section (`/music/` and its menu) shows Dingers and
  Zombie Tower (owner's choice, Dec 23, 2026). No other page, footer, menu, card or description mentions them.

## Type (text sizes)
- **Use the named sizes, never a raw pixel size under 16px.** They're defined at the top of each section stylesheet
  (and in the `<style>` of the standalone pages: About, Under the Hood, Status, Career, Editions):

  | Name | Desktop | Phone (≤760px) | Use for |
  |---|---|---|---|
  | `var(--fs-xs)` | 12px | 12px | tiny keys and badges only (`GO`, `START HERE`) |
  | `var(--fs-sm)` | 13px | 13.5px | secondary notes, captions |
  | `var(--fs)` | 14px | 15px | body text, table rows, most labels |
  | `var(--fs-md)` | 15px | 16px | panel titles, emphasized lines |
  | `var(--fs-lg)` | 16px | 17px | lead sentences |

  16px and up in Classic (inputs, headlines, VT323 big numbers) may stay as fixed sizes.
- **Light and Dark** take every size above 18px, every line height and every gap from the names at the top of
  `assets/navigation.css`: `--fs-h3` 20, `--fs-h2` 24, `--fs-num` 32, `--fs-h1` 48, `--fs-hero` 66 (phone 18, 22, 28, 36, 44);
  `--lh-num` 1, `--lh-tight` 1.1, `--lh-snug` 1.3, `--lh-body` 1.5; `--space-1` to `--space-8`, and `--space-section`
  (48, phone 40) between sections. Styles shared with Classic write `var(--fs-h2,24px)` so Classic keeps its own number.
  The homepage name and the scoreboard numerals are the only larger sizes.
- **Nothing under 12px**, ever. Relative sizes (`.82em`, `<small>`) are written as `max(var(--fs-xs), .82em)`.
- **Wide letter-spacing** (`.08em` and up, mostly on uppercase labels) is written `calc(.12em*var(--ls,1))` so it
  tightens on phones (`--ls` is .55 there) instead of wrapping.
- **Glow** (Classic only): body and table text gets only a faint 3px glow, so small text stays sharp. Headlines (`h1`) and big numbers
  (`.big`) keep the full glow. Scanlines stay light (about 9-10% dark).
- **Fonts**: buttons and form fields inherit the page font. Markets and Sports set this with
  `:where(.t) :where(button,input,select,textarea){font-family:inherit…}`, so nothing falls back to Arial.
- Text meant to be read must contrast at least 4.5:1 with its background. Decoration-only shades (`--deco` in Music,
  `--mute` in Home/Markets/Sports) are never used for text people need to read.

## Classic Terminal colors (locked)
| Section | Main color | Where |
|---|---|---|
| Home, About, Career, Under the Hood, Status, 404 | green `#8dff9c` | `assets/site.css` `--g` |
| Markets (`finance/`) | amber `#ffb84d` | `assets/finance.css` `--a` |
| Sports (`sports/`) | cyan `#3df2ff` | `assets/sports.css` `--a` (the "v2 look" block; the older `#66e6f2` above it is overridden) |
| Games (`music/`) | purple `#d58bff` | `music/assets/music.css` `--g` |

- Shades (highlight, dim, lines, bands) are always derived from the section color, never picked freely.
- Up / good = green `#4ade80`. Down / bad = red `#ff5f56`. Warning = `#ffb84d`. Same on every page.
- Music keeps green/red only for correct/wrong answers.
- When a page links to another section (homepage cards, Under the Hood tiles), that link uses the other section's color.
- The homepage, About, Editions and Under the Hood draw their Markets links in `#ffbf3a` (a hair warmer than `#ffb84d`).
  That's today's look and stays. Use `#ffb84d` on Markets pages themselves.

## Data sources
- **Every number on a page is read from a file in `data/` or an `/api/` call when the page loads.** No numbers typed
  into HTML or JS, not even as "fallback" starting values.
  - Three exceptions. Written editorial (`data/finance/editorial.json`): hand-typed numbers are allowed there only
    with a source link beside them and the date it was written shown on the page. The study tool (`/study/`): practice
    questions use made-up company figures, and every study page says they are fictional (see Study tool). The ownership
    example on Career (`#case`): one made-up company, labeled as made up above the figures. Never base it on a client or a real company.
- Approved sources: SEC EDGAR, FRED, the White House (OMB) release schedule, Yahoo Finance, U.S. Treasury, Nasdaq, Kalshi, iShares, Wikipedia (index lists),
  ESPN public API, MLB Stats API, NHL API (api-web.nhle.com, api.nhle.com), MoneyPuck, nflverse, CollegeFootballData, The Odds API, SportsGameOdds,
  Deezer, Last.fm, MusicBrainz, Federal Reserve, CNBC, MarketWatch, PR Newswire (headlines),
  OpenFIGI, Open-Meteo. X only as its own embedded list on `/finance/wire/`, loaded after a click.
- **New source → stop and ask the owner first.** If approved, it must be free and public, its terms must allow
  automated use, and it gets added to the "Sources and what they feed" table on `under-the-hood/index.html` in
  the same change (plus the CSP `connect-src` in `worker/index.js` if the browser calls it directly).
- A new data file needs a check in `tools/validate_data.py`, so bad data is held back instead of published.
- Every data panel shows its source and when it was last updated. Labels stay true: market prices "delayed
  ~15 min", 13F "lags a quarter".

## Data freshness (what "today" means)
Stale numbers shown as current are the most common way this site is wrong. These rules hold on every page.
- **Markets run on New York time.** "Today" is the current NYSE session. Before 9:30 AM ET, on weekends and on
  holidays, every move on the site is the **prior session's**: label it as the prior close (e.g. "Mon close"),
  never as today's, and never under today's date as if it were live.
- **Every number shows its as-of time**: date and time in the visitor's zone, from the data itself (`updated`,
  `asOf`, a quote's trade time), not a generic "updated hourly".
- **Digest**: an edition appears only under the date it was written for. The hand-written edition
  (`editorial.json`) shows only when its date matches today's digest; otherwise the auto story, or "loading" while
  `digest.json` loads. Never paint an old edition first. No pre-market wording ("futures point", "before the open")
  after 9:30 ET; before the open, describe the prior session in past tense and lead with futures.
- **Earnings**: a company leaves "Upcoming" once its report time has passed (before-the-open names at 9:30 ET,
  after-the-close names by about 5:30 PM ET), even if the EPS hasn't arrived yet: show "reported, results pending".
- **Nightly files are prior-session numbers.** `data/finance/quotes/index.json` (written ~6 AM CT) may be used for
  first paint only, labeled as the prior close, until live data replaces it. Same for the dashboard watchlist.
- **After the close**, the homepage and dashboard (both read `data/finance/dashboard.json`) must show the closing
  numbers, not an intraday snapshot.
- **IR view**: 13F holdings are valued at the quarter-end close, never today's price. Ticker pages use one address, `?sym=`; name lookups use `/api/ticker`, not the full ticker list.
- **When a source fails**, keep the last good value with its real date. Never re-date old data, never guess.
- **Check it**: run `python3 tools/check_freshness.py` (`/check-data`) after changing finance pages, `pipeline/` or
  a workflow, and before every `/ship`. Anything STALE blocks shipping unless the owner says to go ahead.
  The NYSE holiday list (`pipeline/nyse.py`, copied in `assets/dc-runtime.js` and `worker/nyse.js`) covers 2026-2028; extend it each December.

## Must never appear
On any page:
- **Investment advice**: no buy/sell/hold calls, price targets or "you should". Market pages say "Not investment advice."
- **Unlabeled delayed or stale data**: delays are labeled, and every panel shows when it was last updated.
- **Placeholder or mock numbers**: no lorem ipsum, sample data, `MODE: "mock"`, made-up or hand-typed figures.
  A blank or `—` is better than a guess.

On the site **or anywhere in the public repo** (including commit messages):
- **Secrets**: API keys, `MUSIC_ADMIN_TOKEN`, passwords. They live only in GitHub and Cloudflare secrets.
- **Music daily-challenge answers or schedule**: only the Worker knows them.
- **The owner's private info**: nothing from the private dashboard (calendar, reminders, mail), no personal
  email, phone or address. Public contact is the form on `/career/` (`worker/contact.js`; where it delivers is the `CONTACT_TO`
  Cloudflare secret, never written here), the GitHub link, the LinkedIn profile and the digest address on the Sports page.
- **Employer confidential info**: nothing non-public from the owner's investor-relations work.

## Study tool (`/study/`)
CFA Level II study pages, public but not in the main menu (`noindex` until the owner links them). Site green in Classic.
- Pages: `study/`, `study/notes/` (generated, see below), `study/cards/`, `study/sets/` (practice), `study/mocks/`, `study/mistakes/`, `study/checklist/` and `study/results/` (both `assets/study-progress.js`). Shared code: `assets/study-sync.js` (all pages), `assets/study.js` (home and
  cards), `assets/study-sets.js` (the other three), `assets/study.css`. Review timing: ts-fsrs (MIT), kept in
  `assets/vendor/`. Cards and the week-by-week calendar: `study/data/` (hand-written, not touched by the data bots).
- Notes come first: `src/study/notes/` (rules in its README). A card or question may rest only on a note marked confirmed in
  two independent sources, or derived from ones that are (Ethics has one owner, see its notes). Run `python3 tools/check_study.py` after any
  change: it also recomputes every sum shown in an explanation.
- `study/notes/` is **generated** from `src/study/notes/*.md`: run `python3 tools/build_study_notes.py` after changing a note (and after
  `stamp_assets.py`), never edit those pages by hand. Every unflagged note has a short heading. The page's address for a note is its id
  (`/study/notes/fsa/#fsa-ic2`), and each question and card links to its own note.
- Questions: `study/data/sets-<topic>.json` (practice) and `mock-1.json`, `mock-2.json` (22 sets each, never shown in practice until that mock
  is taken). Every choice has its own reason, with the math. Never move a question between files or change a set's `id`,
  or the order of its questions or choices: saved answers are kept by position. Stories are 250 to 400 words with numbered exhibits, and
  questions use the exam's phrasing (*closest*, *most likely*). The markup and writing rules are in the notes README.
- The bar with the clock (and, up to 860px, the Story and Questions tabs) stays at the top while a set is open. Each tab keeps its place.
- Modules: `study/data/modules.json` (51 official modules and the notes in each) is **generated** by `build_study_notes.py`. The check
  fails if a module has under 20 practice questions. `/study/sets/?module=<id>` practices one module. The checklist's marks live in
  `state.marks` (`{id: [value, when]}`, latest wins). The levels it suggests (12 tried and 70% right, 20 tried and 85%) are our own rule of thumb.
- Study sources are listed in the notes, not on Under the Hood. No OpenStax: its terms bar AI use.
- Write everything from scratch. Never copy or closely paraphrase the CFA curriculum, outlines, mocks, prep providers or
  other people's question sets. Never publish anything about what appeared on an actual exam.
- Every study page says the site isn't affiliated with or endorsed by CFA Institute. Say the owner "passed the Level I CFA
  exam", never "Level II candidate", until the owner says they've registered.
- Never change a card's `id`: saved progress is tied to it. Progress is in the visitor's browser. The backup file holds cards and sets.
- Private sync is optional and off by default: `assets/study-sync.js` (merging, the code, encryption) and `worker/study.js` (`/api/study`,
  its own Durable Object). The server only ever gets encrypted text: never send it the code, the key or readable progress, and never put
  the code in an address the server sees. New fields in saved progress need a merge rule there and a test (`node --test worker/test/study.test.mjs`).
- Never call a mock score a predicted exam score. The questions haven't been tested on candidates.

## Betting lines
**Never show betting lines or anything worked out from them** (owner's rule, Dec 23, 2026): no lines, totals, market-implied
chances, over/under inputs, closing-price comparisons, units or returns, on any page. Win chances, margins, totals and ranges
from the house model are fine. The pipeline may still keep closing prices internally; pages must not load or mention them.
They live in unserved files (`_*` under `data/sports/`, `model/lines_*`; see `.assetsignore`), which are kept in the private data repo (`tools/private_data.sh`), never in this one, and `tools/validate_data.py` holds back a public file that has them.

## Shipping
- Never push, merge or deploy without the owner's explicit "yes" for that specific change. Use `/ship`.
- Approved changes go straight to `main`: `git pull --rebase origin main` first (bots push hourly), never force-push.
- Check on a phone size (375×812) and desktop before asking for approval.
- `node tools/site-sweep.mjs` checks every page in a real browser (accessibility, taps, focus, titles, overflow). How to run it is at the top of the file.

## Skills
- `/new-page`: build a page that follows these rules.
- `/ship`: preview on phone and desktop, then push live only after approval.
- `/audit-data`: list every number on a page and where it comes from.
- `/check-data`: flag stale data (yesterday's moves as today's, old Digest, already-reported earnings, homepage behind the close).
