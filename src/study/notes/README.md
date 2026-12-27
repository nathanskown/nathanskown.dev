# Level II topic notes

Working notes behind the study tool at `/study/`. One file per topic, written in our own words.
The pages at `/study/notes/` are made from these files by `python3 tools/build_study_notes.py`. Run it after any change.

**The bar for every formula, rule and concept**
- Each entry has an id (`FSA-IC2`), a status and a short bold heading. Sources go in *italics* after it: the site leaves italics and
  flagged entries out. Another entry's code (`IC2`, or `CORP-CR11` in backticks from another topic) becomes a link.
- `[confirmed]`: checked in at least two independent sources, named by key in the entry.
- Ethics is the one exception: its rules have a single owner. See the top of `ethics.md`.
- `[derived]`: follows by arithmetic or logic from confirmed entries, with the reasoning shown.
- `[flagged]`: one source only, sources disagree, or unsure. **Never used for a card or a question.**
- Every flashcard names the entry it rests on. `python3 tools/check_study.py` fails if that entry is missing or flagged.

**Writing rules**
- Never copy or closely paraphrase the CFA curriculum, mocks, Practice Pack, prep providers or anyone's question set.
- The official outline is marked not for distribution. Use it as a scope checklist and never paste it here.
- OpenStax is not used: its terms bar feeding the book to AI tools without permission.
- Nothing about what appeared on an actual exam, ever.

**Where things stand**: all ten topics have notes, flashcards and item sets (264 practice sets and two mock exams of 22). Every confirmed or
derived note has at least one question, and each of the 51 official modules has at least 20 practice questions, mocks not counted. The nine notes still
flagged were searched twice without a second source, and are left out for good. On December 23, 2026 every question was worked again
and every story was rewritten at close to exam length. Topics, weights and format follow the 2027 outline (first exam window May 2027).
On December 27, 2026 the notes were compared with the 2027 outline module by module and with CFA Institute's notice of corrections to
the 2027 curriculum. Read that notice again before the exam: https://www.cfainstitute.org/programs/cfa-program/candidate-resources/level-ii-exam

**Writing an item set the way the exam frames one** (style learned from CFA Institute's free sample, wording never copied)
- The story runs 250 to 400 words: named people, a reason for the work, short headings, numbered exhibits, and some true detail that no
  question needs. Extra detail must never change an answer or make a second choice arguable.
- In `text`, one entry is a paragraph, `## a heading`, `- a bullet`, or `[1]` where exhibit 1 goes. Exhibits live in `tables`.
- A question about a number ends "is *closest* to:". Others use *most likely*, *best*, *most* appropriate or *first*, in asterisks.
- Read each question with each choice after it. "Did X violate…?" and "Did X comply…?" need opposite answers.
- Number choices rise from A to C where possible. The right choice shouldn't be the longest more often than chance.
- Never change the order of questions or choices, or an id: saved progress points at them by position.
