# Dingers Career | Combined audit and change draft

**Review branch**  `feature/career-stories` · Local only · No production approval implied

**Recommendation.** Test the branch before adding a new mode. Spend the next round on stories that players can recognize as their own. A shortstop and a catcher should tell friends different stories about the same pennant race. The test is whether a player can remember a choice and point to something it changed weeks later.

## Reading the draft

**Built** means implemented on the local branch. **Partial** describes exactly what works and specifies the remaining work. **Design** means proposed behavior only. The first audit measured schedules, progression, money and mobile layout. The supplied audit measured variation and proposed a first batch and a follow-up. The two sets of simulations used different players. Their numbers are useful signals rather than a controlled comparison.

### How to try it

1. Create a catcher and a center fielder in separate slots. Choose different towns and personalities. Watch for a position decision and the extra personality response. Open the lineup and compare the coach and teammates.
2. Simulate one game. Open the game log, then Stats for recent games. Check the opponent, whether you played and the batting line. Look for follow-ups in Feed.
3. Compare your first three offers. After the call-up, compare the standings with Home and check the MLB line against the Season tab. Try Sim ahead when a rival or old club is coming up.
4. At 80 featured games, open Player → Skill tree. At the end of the year, open My cards and check that the season card stays frozen after the next season begins.

### What must survive every release

Keep the existing featured swing and optional simulation. Freeze pitch speed, recognition, timing, contact windows, physics, scoring and Daily seeds. Career saves, challenges, rewards and any future Derby remain separate from Daily, Jam, Derby and three-inning records. Keep the draft, promotion report, prospect ranking, rival pitcher, draft rival, trades, contracts, mentor, farewell and ten-year Hall ballot. Preserve Priya’s statistical voice and Lou’s humor, the decision result, scrapbook, trophies, illustrated scenes, portraits and card flip.

All additions are free. No ads, paywalls, paid currency, external services, dependencies or public rankings. Use invented people, brands, colleges, parks and broadcasters. Existing permitted club names and colors stay. No team logos. Keep the player's text gender-neutral. New scenes are optional, skippable and respect motion and sound preferences. Fetch and rebase before further builds and again before a separately authorized push. Never force-push.

## 1 · First release decisions

| Area | Evaluation and draft | Verification |
|---|---|---|
| Calendar and recalls · Built | Preserve MLB standings during an option. Recompute the remaining featured games on return from a minor league contract. Allocate background dates against the real dates left, including injury absences. Normal new full seasons remain 54 featured games across 162 team dates. | End the MLB year exactly on day 162 after recalls, late injuries and transfers. Keep the schedule of older short-format saves. |
| Records and awards · Partial | Home and Season use the standings and level-specific lines. Avoid adding the active season twice. Use MLB batting results for contract calculations and homer incentives. Determine the decisive RBI from inning order. World Series MVP uses the final series. | Next, record club-specific batting stints at trades, display both teams and a total. Track rookie eligibility separately from service time. A short debut should leave eligibility intact until the agreed threshold, proposed at 130 prior MLB at-bats. |
| Headlines · Built | The current game already used a 25-featured-game cooldown and a twice-per-season cap. Keep both, add three lifetime uses per cover template and a literal title limit, and vary the wording. A routine box can stand alone. | Count authored cover headlines separately from transaction notices, recaps and quotes. There is no blanket cap on all generated news. Watch for sparse late-career coverage. Add new conditional headlines before relaxing the cap. |
| Draft rival · Partial | Remove periodic stat recitations. Announce changes in level, overtaking the player and 100-hit marks. Use a conservative 30-featured-game interval. The rival pitcher still appears for actual matchups. | Move this to a calendar month when simulated dates are available. Add an injury or recovery only when the rival has that actual state. Never recycle an obsolete lead. |
| Bookends · Built | Rotate five spring notes involving the coach, teammate, town, song and prior numbers. Save the best featured game by total bases, RBI and walks, longest featured hitless stretch and an actual quote. Add a frozen season card. | Winter and scrapbook tell the same story. Present the review as a newspaper front page in the next design pass. |
| Sponsorships · Built | Twenty fictional brands. Use town, style, personality, market, prior campaigns and level. Keep national offers in MLB and local or regional offers in the minors. Keep existing exclusivity, cooldown, negotiation and payouts. | Six distinct opening trios in the sample. This is a variety target, not a cross-device guarantee. A deterministic replay must reproduce the same offers. |
| Position · Built | Five cards each for catchers, middle infielders, center fielders, other corners and first base. Field notes reflect actual practice decisions. No new fielding controls. | A catcher handles signs. An infielder handles the turn at second. Neither gets the other's scene. Never invent an official error or defensive award. |
| Personality · Partial | Every newly generated story card has a fourth-style response matching the player and a result line. Showman takes the mic, Grinder puts in work, Clown breaks tension, Quiet talks privately. Manager style can affect trust. | Contract, medical and mandatory decisions keep their own options. Next, give major events bespoke responses that resolve the event’s underlying situation. A joke must not erase a contract decision. |
| Simulated games · Partial | Expand a recent game to see opponent, W/L, player line, highlight, and a teammate reaction for background games. Keep 48 entries. Featured games include final scores. | Background simulation currently computes W/L and a player line. It does not produce team run totals or a nine-player box. Add complete boxes only with a consistent supporting simulation. Never invent a final score to fill a blank. |
| Story-led appearances · Partial | Explain the rival, college rematch, old team, milestones, hometown crowd, postseason and style chase. Sim ahead stops before a flagged game. Direct simulation remains available. | Next, protect the actual milestone opportunity inside a background series. Pause before resolving the next decisive appearance, present Play or Sim, then resume exactly once. Preserve the game seed, score and base state. |
| Feed and phone · Built | Two recent posts on Home, full Feed tab, longer load-on-demand history, duplicate suppression, and contextual opportunities for replies. Move the landscape play control above the fold. | Keep the newest copy when updating an old feed. Check all visible handles, counts, long names and response buttons. Keep the decision history for acknowledged responses. |
| Training and money · Partial | Retain all six opening skills. At 80 games unlock 24 advanced choices. Earn 18 points by game 500. Limit donations and clubhouse spreads to once a season. | Confirm skill ownership and available points survive upgrade. The early purchase exploit is closed. Long-term relationship balance still needs human playtesting. |

## 2 · Make a specific career worth returning to

### Chapter goals and progression · Partial

Keep the college → draft → rookie or Single-A → High-A → Double-A → Triple-A route. A strong draft can skip an assignment. The first professional goal should reference the actual starting level. In MLB the branch shows status, season phase, team dates and the next hit milestone. The next version should show one achievable objective at a time.

| Chapter | What the player sees | Lasting reward |
|---|---|---|
| College and draft | Scout attention, three showcase games and the rival's draft projection | Commitment and draft cards |
| Rookie and Single-A | Learn the daily routine, help a teammate, meet a coach target | First paycheck and a hometown clipping |
| High-A and Double-A | A style challenge and a problem specific to the position | Named supporter and a scouting report |
| Triple-A | One visible remaining promotion objective | Call-up ticket and first TV introduction |
| MLB rookie | Establish a role through appearances, trust and performance | Debut jersey and a named veteran |
| Breakout | Chase a personal best, award race or first All-Star selection | New introduction and a local sponsor callback |
| Prime | Compete for an award, contract promise or pennant | Signature collection and national interview |
| Franchise icon | Championships, leadership or sustained club records | Giveaway night or captain ceremony |
| Veteran | Mentor a prospect, adapt training and return to former clubs | A former teammate's letter and a farewell tour |
| Final season and retirement | Final at-bat, career timeline and Hall ballot | Legacy card, speech and conditional number retirement |

Keep opportunity visible when a milestone is unreachable. An elite contact hitter can advance via hits and average. A power hitter can chase distance and homers. A speed specialist can target steals through simulated baserunning. A balanced player can pursue on-base and extra-base targets.

**Skill design.** Advanced paths currently cover power, contact, discipline, athleticism, leadership and consistency. Preserve the restricted point budget. Add optional identities at the first advanced purchase. Slugger unlocks a distance scrapbook, Technician a streak log, Complete Hitter a balanced challenge, Showman signature presentation, Captain mentoring scenes. Let the final two coexist with any batting build. Put fame rewards outside the batting ratings. Explain that training changes simulated output, recovery or story opportunities. Offer an optional three-game training plan with before-and-after ratings and a pause for injuries.

### Recurring stories · Partial

The branch stores up to three decisions per season and can bring them back in the feed. Next, bind the callback to a lasting consequence. On a new season, carry one unresolved choice and retire expired prompts. Give each season two main arcs and one optional local story. A story gets an opening, a choice, evidence of the effect and a later payoff. Avoid a stretch longer than eight featured games without a meaningful opportunity. One prompt per break is enough.

| Opening | Choice and cost | Return |
|---|---|---|
| A veteran is losing starts | Share film for chemistry or request a bigger role for trust | The veteran backs your extension or competes for the lineup spot |
| A highly rated rookie arrives | Mentor the rookie or keep your routine | The rookie remembers during a pennant race |
| Manager under pressure | Defend the staff or ask privately for a change | A new manager remembers the interview |
| Contract leak | Correct the story publicly or let the agent handle it | Fan reaction or a changed negotiation |
| Deadline rumor | Ask to stay, explore or request a trade | Promise tracked through the deadline and former-club reunion |
| Slump and disagreement | Try a teammate’s routine or work with the coach | One later conversation changes with the next five results |
| Rival race | Accept a playful challenge or keep it private | Actual head-to-head stats and a postgame response |
| Rebuilding club | Stay to lead or ask for a contender | Teammate loyalty, a playoff return or a trade |
| Record chase | Invite the hometown group or avoid attention | Crowd callback at the real milestone |
| Teammate approaching a milestone | Organize a tribute or let the rookie plan it | Saved broadcast call or a letter at retirement |

**Example.** A catcher who corrected a rookie’s upside-down wrist card gets a message years later. “First start tomorrow. I checked the card twice.” If the player printed a replacement, the rookie sends a photo of the old one taped inside the locker. The player can save either to the scrapbook. A changed number alone is an inadequate callback.

### Clubhouse and identity · Partial

The branch adds eight fictional teammates with individual traits, a lineup showing the player's slot, named comments and three manager philosophies. The current order is illustrative. Turn it into a persistent roster keyed by club and season, retaining a player through promotion or trade when appropriate. Use actual simulated teammate production before claiming anyone drove in a run.

- Give each teammate a bond and a memory. Show chemistry and trust on a readable scale. Keep existing internal values until a migration can preserve promotion thresholds. Anchor the midpoint at neutral. Fade toward neutral on a trade. A dinner can lift morale once, never purchase a friendship.
- Old-school managers reward preparation, numbers-first managers value film and discipline, players’ managers value team support. Show their preferences before a decision. Provide every personality a route to earn trust. Trust may unlock meeting, lineup and leadership opportunities. It must never alter the player's swing.
- Give the roommate two credible endings, a call-up or a life after baseball. Let the coach manage a former club. Have the skeptical reporter cite prior interviews in the Hall column. Offer family stories through a voluntary setting with equally substantial friend or mentor alternatives.
- Assign a fictional hometown writer. Resurface the player’s own nickname, song and celebration in broadcasts. Offer a new press nickname after an actual feat, with accept or decline. Resolve a number conflict with a swap, fictional cash or a new number. Preserve the old number on historical cards.
- Height, build and stance belong in portraits, observations and gear fit. Age the portrait gradually from the player’s actual starting look. Never change the batting camera or strike zone. Use optional clubhouse court for funny disputes, press-day questions for personality, and old gear as memories. A cracked favorite bat can be repaired, retired or framed without loss of paid benefits.

### Social and the world · Partial

Give recurring accounts consistent knowledge. A hometown loyalist remembers the first trip, a hostile rival quotes the matchup, an analyst uses real figures, a beat reporter covers the club, a retired analyst explains strategy, an insider reports confirmed moves, a former roommate has shared memories and a childhood friend knows the first park. Priya checks the math. Lou asks who stole the mascot’s rental car.

Use a three-message thread with a choice to reply, thank, ignore or save. Surface one active thread when older interactive posts fall below the preview. Generate fan mail from a stat and a saved decision. Trigger viral moments from actual walk-offs, record shots, trades, controversy and rival games. Archive one radio line per landmark with an optional local replay when input data exists. Mark simulated plays as such. Popularity unlocks requests and expectations, not an external popularity ranking.

Track a small set of other prospects, one rival, division trades and award races on fixed calendar dates. Show only changed standings, completed transactions or roster moves. Do not simulate an entire league of persistent people on every frame. Next test target is a new actionable item every eight featured games or fewer without repeat wording or forced responses.

## 3 · Calendar, play and presentation

**Calendar · Partial.** Use actual team dates as the source of truth. March has camp, roster choices and media day. April has Opening Day. May focuses on roles and early rivalries. June brings vote updates. July holds All-Star selection, Derby and trade discussions. August features fatigue, slumps and mentor work. September features call-ups and records. October shows series state and elimination stakes. November covers awards and contract promises. December covers free agency and training. A doubleheader is two linked games. Day games change lighting and text only after testing pitch visibility.

**Career Derby · Design.** Invite eligible MLB players at the All-Star break. Use eight fictional entrants and three knockout rounds. Save bracket, order, pitch count and progress in Career. Offer Play, Sim and Decline. Simulate the other hitters with a separate seeded draw. Break ties with equal extra chances. Save the winner, a collectible card, celebration, optional uniform and next-day reactions. Never write Daily Derby entries, records, leaderboard data or swing settings. Resume from a closed tab without awarding a second trophy.

**Scouting · Design.** Use the existing splits as a starting point. Chart only balls with a measured direction or an explicit named destination. Show strikeouts and unknown locations separately. Label approximate zones rather than implying exact landing coordinates. Let opposing scouts mention trends and simulated opponents respond in background story copy. Keep recognition cues, motion, pitch selection and physics unchanged for playable at-bats.

**Parks and travel · Partial.** The draft logs park visits, wins, hits, homers, quirks and the venue with the most featured hits. Next, retain distinct venue IDs by host, a favorite chosen by the player, and a map with approximate miles from bundled town coordinates. Never request device location. Add a local meal and landmark to each affiliate stop. Examples include a lakeside pie stand by the water tower and a late shift sandwich by the old kilns. Label invented local color as fiction. Use a route list instead of a map when a coordinate is missing. Retirement totals include only trips actually logged.

| Venue | Art and broadcast pass |
|---|---|
| College and complex | Campus tower, folding chairs, hand-changed scoreboard, bullpen practice and a few scouts |
| Single-A and High-A | Grass berm, picnic tables, mascot, toy giveaway and fictional local signs |
| Double-A | Brick offices, populated concourse and rooftop fans |
| Triple-A | Suites, hotel balconies, camera crews and illuminated signage |
| MLB | Full decks, introductions on the giant board and an arrival lighting sequence |
| October and World Series | Rally towels, original pennant markings, crowd color blocks, trophy and fireworks |

Build at least two visual variants per farm level before adding another tier. Reuse meshes and lighting, limit crowd animation on phones and keep the batter’s eye clear. Preserve playable dimensions. Playtest switching Career to Daily, including the 2D fallback.

**Scene list · Design.** First paycheck shows the deposit and a call home. First TV game shows the announcer setting the lineup. First MLB Opening Day goes from the tunnel to the whole stadium. Former-club return cuts to an old teammate. Standing ovation follows a real milestone. Major contract shows the signed promise. Captain night reveals the jersey. Homers 100, 300 and 500 return to earlier parks. Giveaway night shows a child holding a miniature version of the player. Farewell includes the final away trip and final at-bat. Retire a number only when earned. Hall induction thanks people named in the save. Use two to four short beats with skip, captions, static alternatives and no automatic audio override.

## 4 · Money, return visits and legacy

**Economy · Partial.** Keep existing training, charity and legacy purchases. Review outcomes before adding more ways to spend. All amounts are simulated career earnings. Display the price, limit, actual benefit and duration in advance.

| Investment | Proposed payoff |
|---|---|
| Personal hitting coach and private recovery facility | Training plan and a simulated rehab option |
| Custom cleats and signature bat | Visible gear, a launch event and provenance on the item |
| Shoe deal or documentary | A campaign objective based on a real milestone, unlock a cosmetic or retrospective |
| Offseason retreat | A teammate conversation, no instant maximum chemistry |
| Foundation, scholarship, academy or youth tournament | Return visit with a named prospect after two seasons |
| Hometown field renovation | Permanent cosmetic improvement in the relevant hometown scene |
| Statue or retired number | Earn through club loyalty and achievement. Money alone cannot unlock either |

Offer contracts with one verifiable promise such as mentor access, a role review or a farewell ceremony. Keep the original payout visible. Every campaign needs a sponsor, an objective, a deadline and a clear end. A dropped gear deal must cancel its pending campaign. Compare alternative offers by actual guaranteed money and commitments.

**Daily and weekly · Design.** Keep Career goals separate. Draw one reachable personal target, one team goal and one optional social goal. Examples include snapping a slump, reaching a rival, approaching 20 homers and winning a series. Replace impossible goals without a penalty. Offer a seven-step story that advances on days played, preserves progress across absences and gives a clipping or cosmetic. Never take away progress for missing a day.

**Collectibles · Partial.** Keep commitment, draft, promotions, call-up, debut, All-Star and championship cards. The branch adds season snapshots. Extend the set to first pro homer, every major milestone, rare postseason treatments and retirement. Save player identity, jersey, year, club, scope and numbers at unlock. A new team must not recolor an old card. Export an optional timeline with five chosen cards, one line per year and a link to start a new game. Do not share a save code or private choices by default.

**Retirement · Partial.** The branch adds a career tally and a speech using known characters. Finish with a shelf of visible trophies grouped by season and a final front page showing the player’s best year, records, teams, supporters, travel, signature moment and ballot. Compare the three local save slots for career average with minimum at-bats, homers, titles, salary, fastest promotion, best season and Hall score. Keep this private. Export and import already exist. Improve discovery and test old codes before adding another format.

## 5 · Release checks and outstanding decisions

1. **Branch only.** Review the six-player run, legacy saves and phone behavior before any release. Keep the prior social improvements included. Do not merge or deploy without explicit approval.
2. **First playtest.** Use two different builds. After a week ask which teammate the player remembers, what a past choice changed, and what goal will bring them back. A meaningful reply is stronger evidence than a large story count.
3. **Second build.** Persistent teammate arcs, delayed outcomes, series calendar, milestone interruption and trade-specific accounting come before the Derby. The latter adds a new save and resume flow. Keep the current six-point opening, 18-point lifetime budget and existing batting difficulty during evaluation.
4. **Accessibility.** Check 320, 375 and 390 portrait plus short landscape. No horizontal page or tab scroll. Test long names, zoom, large text, 44-pixel controls, a 12-pixel text floor, 4.5 to 1 contrast, keyboard access, reduced motion, muted sound and reachable last rows. Automated viewport checks do not certify every state.
5. **Regression.** Keep simulated outcomes deterministic. Replay the same inputs after a reload. Test late injuries, options, trades, minor deals, postseason elimination, decline and retirement, full storage, recovery from a broken save, three slots, old backup strings and repeated migration. Protect Daily, Derby and innings results. Add no outside services.

### Evidence and scope

- First audit baseline used twelve automated careers. It found 25 shortened MLB endings in 117, an 80-game story gap, chemistry at its ceiling in 94% of MLB observations, and a median retirement balance of $64.5 million. Automated choices are not human behavior.
- Supplied audit reported 53 of 76 cards shared by six careers. That source did not provide its six seeds. The new test compares the intersection with the union of observed story IDs, excluding mandatory scenes and transactions. It uses seeded random story answers, the standard simulated batting path and automatic acceptance of sponsor offers.
- The branch test found **14 shared out of 108 observed** (13.0%), six distinct opening trios, 28 recalls, 61 MLB season endings at 162 and at most three uses per game-cover template. The broader 12-career rerun found zero short endings in 98 and no exact duplicates across 4,435 MLB feed checks. It still found up to 24 featured games between new interactive posts. Career lengths changed, so these are separate cohorts.
- Existing saves keep their original choices and previous outcomes. A migration cannot reconstruct missing past plays, travel or clubs. Count new records forward. Correct old saves only where the prior data establishes the answer.
- Reproduce from the repository root with `node tools/dingers-career-audit.cjs`, `node tools/dingers-test.cjs` and `python tools/dingers-browser.py`. Run the wider cohort with `node tools/dingers-career-cohort.cjs`. The first two runs cover simulations. The phone run uses Chromium in its flat rendering mode. Physical-device performance and full visual accessibility remain release checks.
