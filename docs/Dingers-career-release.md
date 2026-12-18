# Dingers Career | Posting package

**Release candidate on feature/career-stories.** This record supersedes the implementation statuses in the combined design draft. Publish the announcement only after the release is live.

## Announcement

Your Dingers career just got a little more personal. Teammates remember your choices, fans write about your games, and big first halves can earn a spot in the Summer Derby.

Pick a training plan, chase the call-up and share five years of highlights. Free on your phone.

https://nathanskown.dev/wip/dingers/?career=1

## What players can try

- **Home and Feed.** Read the next matchup, follow changing standings, answer fan mail, keep a letter or earn a clipping on seven different days. Older interactive posts can resurface above the fold. Repeated posts are filtered within saved history.
- **Player and Club.** Pick a three-game training plan, follow a specialty, meet a named lineup and see what the manager values. Ten longer stories bring a teammate back five featured games later. A teammate can remember your decision after you change teams. The first roommate can reach the majors or leave to coach.
- **Summer Derby.** MLB All-Stars and hitters with at least 12 first-half homers qualify at the selection checkpoint. Play, simulate or decline. Eight entrants, three knockout rounds and five pitches per matchup. Takes use a pitch. Each homer counts once. Ties extend both hitters by one pitch each. Progress, the winner and the commemorative card stay in Career.
- **Stats.** Compare club stints and expand recent games to see simulated supporting hitters. The supporting simulation respects the player’s line and result. Follow measured spray direction, travel, local food, landmarks and favorite parks. Miles are straight-line estimates between consecutive recorded major league cities. No device location is collected.
- **Career world.** Farm parks get alternate silhouettes. Day games change the horizon. October brings pennants. The calendar includes a linked doubleheader when a midseason series fits. Look for new scenes around paychecks, broadcasts, a former club, contracts, leadership, records and retirement. Existing skip and motion settings apply.
- **Bank and sponsors.** Twenty fictional brands, launch targets, conflict handling, training investments, community callbacks and contract reviews. Fictional money only.
- **More.** Compare three careers on the same device, browse season honors or select up to five snapshot years to share as text with the game link. Individual cards retain the team and number from their recording. Save codes and private decisions stay out of the timeline.
- **Existing players.** Version 4 accepts versions 1–3 and backs up older local saves before upgrading. New logs start with newly recorded games. Missing historical data is not reconstructed.

## Limits and remaining playtests

The Derby uses the existing practice-pitch swing in a Career-only bracket. Daily results and the normal batting rules remain separate. The new broadcast calls and story scenes use written captions and the existing cameras. There is no recorded commentary or library of new 3D character animations. The Derby cosmetic is a chrome helmet. The road diagram covers known major league cities and lists other stops. Day games retain night-game pitch visibility settings.

The milestone safeguard moves featured games forward when one hit or homer away and spare schedule slots exist. A multi-hit simulated game, the final series or an injury can still take a player past a mark. The career tracks a selection of other players and moves, without a full independent league simulation. Some arcs change dialogue, bonds or trust alone. A chosen supporter affects the new paycheck scene. Existing family scenes retain their original scripts. Gear memories and community scenes use the current artwork. A physical-phone review, a full accessibility pass and a week of return play with two different builds remain before claiming those experiences are verified.

## Release checks

Run from the repository root.

- node tools/dingers-test.cjs
- node tools/dingers-career-audit.cjs
- node tools/dingers-career-cohort.cjs
- node tools/dingers-journey-test.cjs
- python tools/dingers-browser.py
- python tools/dingers-journey-browser.py
- python tools/dingers-journey-browser.py --webgl

Before publication, fetch and rebase on the latest main, resolve any overlapping edits with the other builder, rerun checks and verify asset stamps. Keep the branch private until approved. A rollback should retain version 4 saves and their backups.

## Simulation results

Six careers shared 15 of 107 observed story IDs (14%). The most frequent tracked cover template appeared three times in one career. All six opening sponsor trios differed. A separate 12-career run checked 112 MLB season endings at 162 games, covered 5,161 featured-game observations and found a maximum five-game gap in the interactive feed. These are automated results. The headline count covers authored game covers, not all news or quotes.
