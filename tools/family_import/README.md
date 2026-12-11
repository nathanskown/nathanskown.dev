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

## Tests

```sh
python3 -m unittest tools/family_import/test_family_import.py   # import rules and cleaning, fake files only
node --test worker/test/family.test.mjs                         # login, throttle, headers, pages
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
