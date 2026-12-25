# Family archive: setup and import

The private family archive lives at `nathanskown.dev/family/`. Everything in it (people, relationships, photos,
documents, clippings) is stored in Cloudflare, never in this repo. This folder holds the tool that puts content in.

- People, relationships and items: D1 database `family` (binding `FAMILY_DB`).
- Files: private R2 bucket `family-archive` (binding `FAMILY_MEDIA`), no public access, no custom domain.
  The Worker streams a file at `/family-media/<key>` only after checking the login cookie.
- Login: one shared password. Its hash is the Worker secret `FAMILY_PASSWORD_HASH`; the cookie is signed with the
  secret `FAMILY_SESSION_SECRET`. Change `FAMILY_SESSION_VERSION` in `wrangler.jsonc` (1 → 2) after a password
  change to log everyone out.

All of this stays on Cloudflare's free tier (R2: 10 GB, D1: 5 GB, no Workers Paid features).

## One-time setup (run on your computer, in the repo folder)

```sh
npx wrangler login                                   # opens the browser once
npx wrangler r2 bucket create family-archive          # private by default: don't turn on r2.dev or a custom domain
npx wrangler d1 create family                         # prints a database_id: paste it into wrangler.jsonc
                                                      #   in place of REPLACE_WITH_FAMILY_D1_ID
npx wrangler d1 migrations apply family --remote      # creates the tables
node tools/family_password_hash.mjs                   # type the family password; prints one line
npx wrangler secret put FAMILY_PASSWORD_HASH          # paste that line
openssl rand -base64 48 | npx wrangler secret put FAMILY_SESSION_SECRET
```

The password itself is never stored anywhere. Pick a long one (four or five random words works well).

## Importing

You need Python 3 with Pillow and pypdf, `pdftoppm` for PDFs, and Node.js (for wrangler):

```sh
python3 -m pip install -r tools/family_import/requirements.txt
brew install poppler                                  # Mac; gives pdftoppm
```

Create a Cloudflare API token (dashboard → My Profile → API Tokens → Create Token → custom token with
**Account › D1 › Edit** and **Account › Workers R2 Storage › Edit**), then:

```sh
export CLOUDFLARE_API_TOKEN=...                        # only in your terminal, never in a file in the repo
python3 tools/family_import/family_import.py family-handoff --dry-run --out family-import-out
python3 tools/family_import/family_import.py family-handoff --out family-import-out
```

`--dry-run` checks and cleans everything and writes `import.sql`, but uploads nothing. Run it first and read the
summary. `family-handoff/` and `family-import-out/` are in `.gitignore` and `.assetsignore`: they never go in git and
are never served. Delete `family-import-out/` when you're done.

Running the import again is safe: people, relationships and items are updated in place, never duplicated, and files
already uploaded are not uploaded again. To fix a record, edit its JSON and run the import again.

## Handoff folder format

```
family-handoff/
  people/
    ada-example.json
    bob-sample.json
  files/
    ada-example/
      picnic-1950.jpg
      letter.pdf
    bob-sample/
      clipping.png
```

One JSON file per person, named `<person-id>.json`. A person id is 2–64 characters of `a-z`, `0-9` and `-`
(for example `ada-example-1901`); it appears in page addresses, so don't put anything private in it.

```json
{
  "id": "ada-example",
  "given_name": "Ada",
  "maiden_name": "Example",
  "married_name": "Testperson",
  "birth_year": 1901,
  "death_date": "1980-03-02",
  "is_living": false,
  "branch": "Example",
  "bio": "A short paragraph.",
  "birth_place": "Faketown",
  "death_place": null,
  "burial_place": null,
  "status": "confirmed",
  "source": "1910 census, sheet 4B",
  "relationships": [
    { "type": "parent", "person": "cy-example", "status": "confirmed", "source": "birth certificate" },
    { "type": "spouse", "person": "bob-sample", "status": "unconfirmed", "source": "family story" }
  ],
  "items": [
    {
      "file": "picnic-1950.jpg",
      "type": "photo",
      "title": "Picnic",
      "date": "1950-07",
      "caption": "Who is in it and what is happening.",
      "status": "confirmed",
      "source": "Aunt Example's album",
      "people": ["cy-example", "bob-sample"]
    }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | must match the file name |
| `given_name` | yes | |
| `maiden_name` | no | surname at birth |
| `married_name` | no | |
| `birth_year` | no | a year only; full birth dates are not stored |
| `death_date` | no | `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; not allowed for living people |
| `is_living` | yes | `true` or `false` |
| `branch` | yes | the family line this person belongs to, usually a surname (the tree is grouped by this) |
| `bio` | no | short text; left out for living people |
| `display_name` | no | the name exactly as the researcher writes it: women under their surname at birth, the married surname in parentheses, e.g. `Ada (Adeline) Example (Testperson)` |
| `sex` | no | `male` or `female` as recorded; used only to word relationships (great-aunt, 3rd great-grandmother); left out when not recorded |
| `summary` | no | two to four plain sentences shown at the top of the profile; only facts already in the record; left out for living people |
| `portrait` | no | file name of one of this person's own `items` (type `photo`) showing them, shown beside their name; left out for living people |
| `birth_place`, `death_place`, `burial_place` | no | **only for people who have died** |
| `status` | yes | `confirmed` or `unconfirmed` |
| `source` | yes | where this comes from (text, or a web address) |
| `relationships` | no | list, see below |
| `items` | no | list, see below |

**Relationships**: `type` is `parent` (this person is the other's parent), `child` (this person is the other's
child), `spouse` or `sibling`; `person` is the other person's id; `status` and `source` are required. A relationship
may be listed by both people; it is stored once. Siblings who share a parent in the archive are shown automatically.

**Items**: `file` is a file name inside `files/<person-id>/`; `type` is `photo`, `document` or `clipping`; `title`,
`status` and `source` are required; `date` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`), `caption` and `people` (ids of the
other people in it) are optional. Files: JPEG, PNG, TIFF, WebP, GIF, BMP or PDF (convert HEIC to JPEG first). The same
file listed under two people becomes one item linked to both.

## What the import refuses (and prints)

- Any person, relationship or item without `status` or `source`, or with a status other than confirmed/unconfirmed.
- Any place field on a living person: `birth_place`, `death_place`, `burial_place`, or anything like city,
  residence, address, location or coordinates. The whole person is skipped until it is removed.
- Fields it doesn't know (catches typos and extra personal details).
- A `death_date` on a living person, or a full date in `birth_year`.
- Relationships or item links to a person id that is not in the handoff or already in the archive.
- Any picture that still has GPS, EXIF, XMP or IPTC after cleaning.

The summary at the end lists what was added, what was updated, and everything skipped with the reason.

## How files are cleaned

- **Pictures** are rebuilt from their pixels only: the photo is turned upright first (the camera's rotation tag),
  colors are converted to plain sRGB, and then a new file is written that has no EXIF, GPS, XMP, IPTC, comments or
  color profile. JPEGs stay JPEG (quality 92); everything else becomes PNG. Each gets a WebP thumbnail, 768 pixels on
  its longest side. The tool then reads both files back and refuses them if any metadata is left.
- **PDFs** are redrawn page by page as pictures (150 dpi) and saved as a new PDF without document info or XMP, so
  nothing hidden in the original survives (including GPS inside embedded phone scans). Text in the PDF is no longer
  selectable afterwards.
- File names in storage are `items/<16-character id>/original.<ext>` and `items/<id>/thumb.webp`: no names, no dates.

## Researcher export → handoff (`convert_export.py`)

Family Tree Bot's export (`site-export/people/<slug>.json`) uses the researcher format (`full_name`, `is_living`, nested `birth` / `death` / `burial`, `spouses[]`, prose `events[]`, `bio`). The importer reads the handoff format. Convert first:

```sh
python3 tools/family_import/convert_export.py site-export --out family-handoff
```

This writes `family-handoff/people/<id>.json` (the existing importer accepts these unchanged) and `family-handoff/timeline/events.json` (structured birth, death, burial and marriage events for people who have died). Living people keep names and relationships only. Prose is never copied into timeline events. An event with no label is stored as unconfirmed and listed. An event with no usable source is skipped and listed. Each marriage is counted once per couple. `site-export/` and the output folder stay git-ignored.

## Timeline and map import

Coordinates come from a places file kept outside git. It is never committed. Its columns are exactly:

```
place_name,level,lat,lon
```

`place_name` matches the normalized or corrected place string exactly. `level` is `town`, `county`, `state` or `country`. Town and county get pins. State and country never get pins, but they can be migration-line endpoints and they show the place name on the timeline. An approved row with no match in the places file still imports to the timeline with its place name and no pin. The dry-run summary counts those as unmatched. Centroids come from public-domain Natural Earth or from GeoNames (CC BY 4.0, which needs attribution). Never geocode, and never take coordinates from a person file.

Polish places read the historic name first, e.g. `Adelnau (now Odolanów), Posen`.

Bio-extracted places wait until a person marks them approved. The review file is `bio-places-review.csv` (never committed). Its header is:

```
origin,person_slug,person_name,context,approx_year,place_as_found,proposed_normalized_place,confidence,ambiguous,mentions,source_field,source_snippet,review_status,reviewer_note,corrected_place,review_label,review_note
```

Only rows with `review_status` exactly `approved` are used. The place is `corrected_place` when that is non-empty, otherwise `proposed_normalized_place`. The label is `review_label` (`Confirmed` or `Unconfirmed`). `origin` says whether the row is a structured field or from the prose. A row whose origin is `structured field` never creates an event. It updates the matching structured event, matched by person, event kind, and year or raw place text. The reviewed label wins when it differs from the export. A structured event with no approved review row, or whose review row was rejected, keeps no place, so raw place text is never shown. An approved prose row merges into a matching event instead of always creating a second one. If `reviewer_note` or `review_note` mentions census, residence or household, the row is a residence for its `approx_year`, whatever the context, marriage included. Birth, death and burial merge by person and kind when the years are missing or differ by at most 1. A larger year gap is held out and listed as `year conflict, held`, unless the note says the row is the person's own birth, death or burial. A census, residence or household note still wins over that exception. Marriage merges when the person matches and the years are equal or one is missing. Residence, census, immigration, military and naturalization merge only when person, kind, year and place are the same. A Confirmed event does not take a place from an Unconfirmed row. Separate Unconfirmed birth, death and burial events are decided only after every merge into Confirmed events. Create one only if the Confirmed event still has no place. If it has the same place, drop the Unconfirmed row as a duplicate. If it has a different place, keep the Unconfirmed event. A place that is not in the places file is held out and listed. Barbara Gassman's death and burial stay excluded. If a note says the place is the person's own birthplace, deathplace or burial place, or that it comes from a birth, death or burial certificate or record, the row keeps that kind and the person's event year. The census, residence and household rule applies only to the other notes. If no structured event exists, collapsed prose rows become one event, Confirmed if any of those rows is Confirmed. Rows whose context is `other mention` stay ignored. `person_slug` is the person, `context` is the event kind, and `approx_year` is the date. `source_snippet` may be shown only after scrubbing. Re-run the same import later; no code change is needed.

The import keeps an exclusion list, matched by person and event type. Barbara Gassman's death and burial places stay off.

State and country rows that were rejected only because they cannot be pins can still go on the timeline. Either add a `timeline_status` column to the review CSV and set it to `approved`, or pass a separate `--state-country` CSV with the same columns. The place must be in the places file at `state` or `country`. The timeline shows the name. The map does not pin it and does not draw a line to it. Origin is the exception: an origin line may start at a country point, and that line is dashed, marked Unconfirmed, and hidden until the Unconfirmed toggle is on.

A place is stored as level `country` only when the places file says `country`, or the whole place name is a country or a known alias. A town whose name merely starts with a country word stays at the level in the places file.

A draft registration is stored as kind `registration` and shown as "Registered for the draft". It is not a residence. Only a row whose own event is a draft registration becomes that kind. A birth, death, marriage, burial or enlistment stays that kind even when the citation is a draft card. A structured event is never reclassified from its source text.

Each event keeps only the source that matches its kind, date or keywords. If nothing matches and the person's list is long, the event says "See the person's record". Funeral, informant and cause-of-death wording is still withheld.

Optional overrides live in `event-overrides.csv` (never committed). The match key is `person_id` + `kind` + `event_key`. `event_key` is the source row id (`structured:<person>:<kind>:<date>:<spouse>` or `bio:<csv line>`), the event id, or the event's `date_text`. Leave `event_key` blank only when that person and kind match exactly one event. Columns:

```
person_id,kind,event_key,drop,year,date_text,new_kind,place_id,place_name,clear_place,clear_date,status,note
```

`drop` removes the event. The other columns set the year or date, change the kind, set a place by id or name, clear the place, clear the date, set Confirmed or Unconfirmed, or replace the note shown as the source. Set `clear_date` to `1`, or set `year` or `date_text` to `undated`, to store no date. The page then shows "Date unknown". A replacement note is scrubbed before it is stored: a real street is removed, and a phrase such as "no street address given" is kept. The dry run lists every override that was applied and every one that matched nothing.

When a Confirmed birth or death has no place, and an Unconfirmed event of the same kind and a compatible year has a place, the import keeps one event: the place stays, and the label is Unconfirmed, so it stays hidden until the toggle is on. The dry run lists each of those merges.

The SQL deletes every `life_events` row and every `bio_place_approvals` row, then inserts the current set. A re-import therefore removes events that were merged, dropped or given a new id. The dry run prints the event count after the import. It does not read the live database, so the count before is known only when the SQL is applied.

```sh
python3 tools/family_import/family_timeline_import.py family-handoff --places places.csv --bio-places bio-places-review.csv --overrides event-overrides.csv --state-country state-country.csv --dry-run --out family-timeline-out
# read the summary, then after migrations 0006 and 0007 are applied:
npx wrangler d1 execute family --remote --file family-timeline-out/import.sql
```

`--dry-run` prints events by kind and status, mapped places, unmatched places, skipped living people, ignored unapproved rows, flagged text, merged rows, and unconfirmed places that were not merged. A place with no match in the places file is stored with its place name and no pin. House numbers, street addresses and lat/lon pairs are refused. Barbara Gassman's death and burial places are left off. A Brickie-line Ukrainian origin is stored as country-level and unconfirmed, and it is never a pin. Running the import again updates rows in place.

The Worker code can go live before this import. Until the migration and import run, `/family/timeline/` and `/family/map/` show an empty timeline and "No places yet".

## After merge (not part of the pull request)

These steps need Cloudflare access to the account that holds D1 `family`: `npx wrangler login`, or a `CLOUDFLARE_API_TOKEN` with **D1 Edit**. The token stays in the terminal, never in the repo or in chat.

1. `npx wrangler d1 migrations apply family --remote` (through `0008_place_notes.sql`, the present-day place notes on person pages)
2. `python3 tools/family_import/convert_export.py <export folder> --out <handoff folder>`
3. `python3 tools/family_import/family_timeline_import.py <handoff folder> --places <places.csv> --bio-places <bio-places-review.csv> --overrides <event-overrides.csv> --state-country <state-country.csv> --dry-run`
4. `npx wrangler d1 execute family --remote --file family-timeline-out/import.sql`

## Tests

```sh
python3 -m unittest tools/family_import/test_family_import.py   # import rules and cleaning, fake files only
python3 -m unittest tools/family_import/test_timeline.py        # conversion, dates, timeline import, fake files only
node --test worker/test/family.test.mjs                         # login, throttle, headers, pages, timeline and map
```

## General notes and links (`general.json`, optional)

Research notes and links that belong to no one person go in `family-handoff/general.json`. They are listed under
"Also in the archive" on the tree page. When the file is present it replaces the whole list on each import.

```json
{
  "notes": [{ "title": "A lead", "text": "What the record says.", "date": null, "status": "unconfirmed", "source": "where it came from" }],
  "links": [{ "title": "A postcard", "url": "https://example.com/card", "date": null, "status": "unconfirmed", "source": "why it is a link only" }]
}
```
