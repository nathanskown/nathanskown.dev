# Dingers Career review

**Local draft for playtesting**
My recommendation is to lead with Career and keep the daily game one tap away. The three-game showcase makes a clear promise. Every later visit should offer a similarly specific reason to take the next at-bat.

## What I checked

I traced the game rules, training, promotions, relationships, pay, story triggers and end-of-career calculations. I ran the existing simulated careers, added skill and save tests, reviewed the home screen at four sizes, and tested the guide, player card, invite link and independent saves in Chromium. These are scripted players, not audience retention data.

| Test hitter | Draft pick | Featured games to MLB | MLB seasons | AVG / OPS | Titles | Story event types encountered |
|---|---:|---:|---:|---|---:|---:|
| Strong | 8 | 27 | 15 | .369 / 1.004 | 0 | 65 |
| Average | 257 | 48 | 8 | .258 / .730 | 1 | 57 |
| Struggling | 404 | 60 | 2 | .227 / .653 | 0 | 40 |

Each row comes from one repeatable run with a different player build and batting performance. The test players left the optional skill points unspent. These examples show possible outcomes. They cannot estimate typical completion times, how many people come back tomorrow, or the ideal balance of the new tree.

## Where I would keep playing

**The three-game audition.** A name, a uniform and a draft projection give the first few swings stakes. Keep creation skippable wherever possible. A quick-start player could accept the defaults, pick a college and customize later.

**A real reason to face the same pitcher again.** A rival who remembers an earlier matchup is more compelling than an anonymous harder opponent. Put the previous result and one piece of scouting information on the next matchup card. Use the stored head-to-head record, without revealing the pitch.

**A promotion with a reason.** The game considers several hitting profiles, so a contact hitter can progress without chasing homers. Performance leads the readiness calculation. Trust and reputation can each add 15 points. Objectives add five each. Display the closest unfinished objective beside Play, then show exactly what moved afterward.

**An uncertain ending.** The strongest test hitter never won a championship. The average hitter did. That gives the postseason independent meaning. Save a card for a ring even if the individual batting line was ordinary.

**A second story late in a career.** Mentoring becomes available at age 30 with at least four seasons of MLB service. A prospect can advance because of decisions you made. This is a better use of the relationship system than another generic press conference. Bring one smaller recurring relationship into the first minor league season.

## What loses me

| Area | Finding | Recommended change |
|---|---|---|
| Middle of the minors | The average run took 48 featured games to reach MLB. Even with the draft, promotions and events, “play four more at-bats” can feel repetitive. | Build short stories across two or three games. Give the final game a recap that remembers the opening decision. |
| Daily goals | There are already three, one reroll and several rewards. An opponent-specific goal can require waiting for a matchup. | Lead with a goal possible right now. Explain when a goal requires a named opponent. Keep days away penalty-free. |
| Simulation | At the highest simulation share, the home run probability in simulated play is reduced by 40% relative to the base rate. Batting manually is unaffected. | Explain the tradeoff beside Sim ahead and show how many games it will skip. Stop before a rivalry or promotion decision. I left the formula untouched. |
| Recap and training | A pending decision can replace the training prompt. A player can finish a game without understanding where training went. | Let the player return to an unclaimed training opportunity after the story. Limit it to one per eligible game and save it across reloads. |
| Development | A tool rating, a development grade and a standing score can all look like the same number. The old Fielding focus had no clear effect on current batting, lineup or promotion calculations. | Lead with the action and outcome. Keep the raw scouting sheet collapsed. The draft substitutes Leadership for Fielding training. |
| Personal relationships | People remember notes and labels, but a friendly label by itself is often just flavor. Chemistry and manager trust are separate. | Show a concrete callback or a consequence next to the last interaction. Avoid implying every teammate can influence a promotion. |
| Wealth | Spending on a coach or an academy has a visible effect. A novelty item often delivers a single joke. Money has less purpose once earnings dwarf shop prices. | Keep inexpensive jokes. Give expensive purchases a lasting presence in the locker, a charity update or an alumni scene. |
| News and inbox | A recap, headline and relationship note can repeat the same event. | One lead story per game. Reserve the inbox for personal reactions and decisions. Put the rest in an archive. |
| Trophies and sharing | Rare firsts are memorable. A count of trophies rarely tells a friend what happened. | Feature a few firsts, the best season and the final team on the player page. Keep the complete list available. |
| Save safety | Slots are local to a browser. A shared image cannot recover a lost player. | Offer a backup reminder at the draft, call-up and retirement. Keep save codes separate from public links. |

## How the draft works

- **Home** gives Career the lead action. A saved hitter brings back the name, level and club. When available, the panel includes an unfinished daily goal or promotion progress. Daily Jam and all other modes remain accessible.
- **Guide** offers five optional screens from the landing page, introduction and Career Home. It explains the showcase, training, promotions, chemistry, captaincy, sharing and local saves.
- **Standing** has real consequences. When the club assigns the chemistry objective, becoming liked earns five readiness points. Defending a teammate in the feed improves chemistry and leadership. The captain check happens at the start of a new season with five MLB service seasons, positive chemistry and at least 52 Leadership. Chemistry also contributes to the Hall assessment.
- **Skill tree** earns one point at 3, 8, 16, 30, 50 and 80 finished featured games, including simulated featured games. Existing players get credit for their game count. Each purchase is optional and permanent within that save. A second skill requires the first or its rating ceiling. Each gives up to two rating points. Bat control offers Contact then Discipline. Extra bases offers Power then Speed. Clubhouse offers Leadership then Consistency. These choices affect career development and simulations. They leave live timing and Daily rules alone.
- **Cards** use a jersey illustration and a 1080 × 1350 image. New milestone records preserve the player, team, number, year and batting totals available when recorded. Earlier memories remain shareable as stories. No invented historical stats. The invitation carries no save code. The name and player details on the preview are public if shared. The actual mobile share sheet and delivery through specific messaging apps still need device testing.

## What I would test next

1. **Make the next game personal.** After a cold series, a roommate offers extra cage work. Accept for a training opportunity, or rest to improve form. After two games, bring back the same roommate with a response tied to what happened.
2. **Make player builds matter longer.** The current six points eventually buy every skill. Watch the first two choices. If almost everyone starts with Power, improve the value of the other routes before adding more nodes. Later, consider one signature perk per career with an offseason chance to switch.
3. **Put sharing at the right moment.** Offer one optional card preview immediately after a draft, debut or title. Allow hiding the player name and show the game invitation separately for apps that strip captions. Never auto-post.
4. **Check whether changes help.** Measure the share of new players reaching their first at-bat, finishing the showcase, returning on another day and reaching their first promotion. For cards, distinguish opening a preview, invoking Share and opening an invitation. A share-sheet tap alone does not prove delivery. No tracking was added in this draft.
