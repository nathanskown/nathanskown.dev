"""Turn the topic notes (src/study/notes/*.md) into the pages at /study/notes/.

Run after changing a note:  python3 tools/build_study_notes.py
tools/check_study.py fails if the pages don't match the notes. Never edit the pages by hand.

What a page leaves out: flagged notes, the source named in *italics* after each note, and "Open flags". The page's head
and footer come from study/mistakes/index.html, so the study pages share one frame and one set of file stamps.
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NOTES, OUT = ROOT / "src/study/notes", ROOT / "study/notes"
FRAME = ROOT / "study/mistakes/index.html"
NOTE = re.compile(r"\*\*([A-Z]+-[A-Z]+\d+) \[(\w+)\]\*\* (?:\*\*([^*]+?)\.?\*\* )?(.*)", re.S)
MAP = ROOT / "study/data/modules.json"
# Where the notes split one official module into several sections. Every other section is one official module.
MERGE = {"econ": [("Exchange rates", 3), ("Economic growth", 1)], "deriv": [("Forwards, futures and swaps", 2), ("Options", 3)]}
ETHICS = ("These rules belong to CFA Institute, so no outside source can confirm them. They're restated here in this site's own words. "
          "For the exact wording, use the official Code and Standards.")
CHECKED = "Each point was checked in at least two independent sources, or worked out from points that were."


def math(s, code=True):
    """Math typed on a keyboard, as readers expect to see it. `s` is already escaped."""
    if code:
        s = s.replace(" x ", " × ").replace(" / ", " ÷ ")
    s = re.sub(r"(?<=[\w)%\]]) x (?=[\d(])", " × ", s)
    s = re.sub(r"(?<=[\w)%\]&;]) - (?=[\w(\[$*])", " − ", s)
    s = re.sub(r"(?<![\w.)%])-(?=[\d$(.]|[a-zNS]\w* ?[(×])", "−", s)
    if code:
        s = re.sub(r"(?:^|(?<=[=(] )|(?<=[(]))-(?=\w)", "−", s)
    s = re.sub(r"(?<=\b[tT])-1\b", "−1", s)
    s = s.replace("sqrt(", "√(")
    s = re.sub(r"\^\(((?:[^()]|\([^()]*\))*)\)", r"<sup>\1</sup>", s)
    s = re.sub(r"\^(-?[\w.]*\w)", r"<sup>\1</sup>", s)
    s = re.sub(r"(?<=\b[A-Za-z])_\(([^()]*)\)|(?<=\b[A-Z]{2})_\(([^()]*)\)", lambda m: f"<sub>{m[1] or m[2]}</sub>", s)
    return re.sub(r"(?:(?<=\b[A-Za-z])|(?<=\b[A-Z]{2}))_(\w+)", r"<sub>\1</sub>", s)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


class Topic:
    def __init__(self, plan):
        self.id, self.name = plan["id"], plan["name"]
        text = (NOTES / f"{self.id}.md").read_text()
        self.head, rest = text.split("\n## 1. ", 1)
        self.parts = [p.split("\n", 1) for p in re.split(r"\n## (?:\d+\. )?", "\n## 1. " + rest)[1:]]
        self.parts = [(t.strip(), re.sub(r"\n---\n", "\n", b)) for t, b in self.parts if t.strip() != "Open flags"]
        self.weight = re.search(r"Exam weight ([\d-]+%)", self.head)[1].replace("-", "–")
        self.notes = {}
        for m in re.finditer(r"^\*\*([A-Z]+-[A-Z]+\d+) \[(\w+)\]\*\* (?:\*\*([^*]+?)\.?\*\*)?", text, re.M):
            if m[2] != "flagged":
                if not m[3]:
                    raise SystemExit(f"{self.id}: note {m[1]} has no heading")
                self.notes[m[1]] = m[3]
        self.prefix = next(iter(self.notes)).split("-")[0]
        self.modules = [t for t, _ in self.parts if t not in ("Common traps", "How Level II tests this topic")]


class Build:
    def __init__(self):
        plan = json.loads((ROOT / "study/data/plan.json").read_text())
        self.topics = [Topic(t) for t in plan["topics"]]
        self.where = {n: t for t in self.topics for n in t.notes}

    def link(self, note, here):
        t = self.where[note]
        title = re.sub(r"^[IV]+\([A-E]\) ", "", t.notes[note])
        return f'<a href="{"" if t is here else f"/study/notes/{t.id}/"}#{note.lower()}">{html.escape(title, quote=False)}</a>'

    def inline(self, s, t, links=True, code=False):
        """One stretch of text: `math`, **bold**, *source* (left out) and a note's code (EO5), which becomes a link."""
        out = []
        for i, p in enumerate(re.split(r"`([^`]+)`", s)):
            if i % 2:
                out.append(self.link(p, t) if p in self.where else f'<span class="m">{math(html.escape(p, quote=False))}</span>')
                continue
            p = math(html.escape(p, quote=False), code)
            p = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", p)
            if links:
                p = re.sub(r"\b[A-Z]{2}\d+\b", lambda m: self.link(f"{t.prefix}-{m[0]}", t) if f"{t.prefix}-{m[0]}" in t.notes else m[0], p)
            out.append(p)
        return "".join(out)

    def body(self, s, t):
        s = re.sub(r"(?<![*\w])\*(?![*\s])[^*]+\*(?!\*)", "", s)
        s = re.sub(r" ?\(\s*\)", "", " ".join(s.split()))
        out, text = [], ""

        def flush():
            nonlocal text
            if text.strip(" ."):
                out.append(f"<p>{self.inline(text.strip(), t)}</p>")
            text = ""
        # a formula that stands as its own sentence gets its own line
        for i, p in enumerate(re.split(r"`([^`]+)`", s)):
            if i % 2 == 0:
                text += p
                continue
            after = s.split(f"`{p}`", 1)[1]
            alone = (not text.strip() or re.search(r"[.:]\s*$", text)) and re.match(r"\.?(\s+[A-Z`(]|\s*$)", after)
            if alone and re.search(r" [=/] ", p):
                flush()
                p = p[0].upper() + p[1:] if re.match(r"[a-z]{3}", p) else p
                out.append(f'<p class="formula">{math(html.escape(p, quote=False))}</p>')
                text = ""
            else:
                text += f"`{p}`"
        flush()
        return re.sub(r"<p>[.,]?\s+", "<p>", "".join(out)).replace("<p>. ", "<p>")

    def blocks(self, body, t):
        out, example, quiet = [], False, False
        for b in re.split(r"\n\s*\n", body.strip()):
            b = b.strip()
            m = NOTE.match(b)
            if m:
                quiet = m[2] == "flagged"
                if not quiet:
                    out.append(f'<div class="note" id="{m[1].lower()}"><h3>{html.escape(m[3], quote=False)}</h3>{self.body(m[4], t)}</div>')
                continue
            if b.startswith("### "):
                title, _, b = b[4:].partition("\n")
                example = title.startswith("Worked")
                out.append(f"<h3>{title}</h3>")
                b = b.strip()
            if not b:
                continue
            items, para = [], []
            for line in b.split("\n"):
                if re.match(r"\s*- ", line):
                    items.append([len(line) - len(line.lstrip()), line.strip()[2:]])
                elif items and line.startswith("  "):
                    items[-1][1] += " " + line.strip()
                elif items and example is False:
                    items[-1][1] += " " + line.strip()
                elif items:
                    raise SystemExit(f"{t.id}: text after a list needs a blank line: {line[:50]}")
                else:
                    para.append(line)
            if para:
                # in an example, each line that starts a new sentence is its own step
                text = re.sub(r"(?<=[.])\n(?=[A-Z$\d(])" if example else r"\n", "\x00" if example else " ", "\n".join(para))
                out += [f"<p>{self.inline(' '.join(x.split()), t, not example, example)}</p>" for x in text.split("\x00")]
            if items:
                out.append("<ul>" + "".join(f"<li>{self.inline(x, t, not example, example)}</li>" for _, x in items) + "</ul>")
        return "\n".join(out)

    def sources(self, t):
        rows = re.findall(r"^\| (?!Key|-)(.+?) \| (.+?) \|$", t.head, re.M)
        return ('<details class="sources"><summary>Sources</summary><ul>'
                + "".join(f"<li>{html.escape(re.sub(r' ?[(]only ever a second source[)]', '', s), quote=False)}</li>" for _, s in rows) + "</ul></details>")

    def page(self, title, desc, path, main):
        f = FRAME.read_text()
        head, rest = f.split("<body>", 1)
        head = re.sub(r'<script src="/assets/study-[^\n]*\n', "", head)
        head = head.replace("Mistake log", title).replace("Every missed Level II practice question, by topic and reason.", desc).replace("/study/mistakes/", path)
        top = rest[:rest.index("<main")].replace("Mistake log", title)
        legal = re.search(r'<p class="legal">.*?</p>', rest)[0]
        return f'{head}<body>{top}<main id="main" class="study">\n{main}\n{legal}\n</main>{rest.split("</main>", 1)[1]}'

    def files(self):
        rows = "".join(f'<a href="/study/notes/{t.id}/"><b>{t.name}</b><span>{", ".join(m if i == 0 or m[:2].isupper() else m[0].lower() + m[1:] for i, m in enumerate(t.modules))}</span></a>\n'
                       for t in self.topics)
        yield "index.html", self.page("Study notes", "Level II concepts, formulas, worked examples and traps, by topic.", "/study/notes/",
            '<p class="crumb"><a href="/study/">Study home</a></p>\n<h1>Study notes</h1>\n'
            '<p class="lead">Read a topic here, then practice it. Each has the ideas, formulas, worked examples and common traps.</p>\n'
            f'<div class="links topics">\n{rows}</div>')
        for n, t in enumerate(self.topics):
            extra = re.findall(r"^(?:Symbols:|Quotes here).*(?:\n(?!\n).+)*", t.head, re.M)
            intro = "".join(f"<p>{self.inline(' '.join(x.split()), t, False)}</p>\n" for x in extra)
            toc = "".join(f'<li><a href="#{slug(x)}">{x}</a></li>' for x, _ in t.parts)
            body = "\n".join(f'<section aria-labelledby="{slug(x)}">\n<h2 id="{slug(x)}">{x}</h2>\n{self.blocks(b, t)}\n</section>' for x, b in t.parts)
            after = self.topics[n + 1] if n + 1 < len(self.topics) else None
            yield f"{t.id}/index.html", self.page(f"{t.name} notes", f"{t.name} for Level II: concepts, formulas, worked examples and traps.", f"/study/notes/{t.id}/",
                '<p class="crumb"><a href="/study/">Study home</a> <a href="/study/notes/">All notes</a></p>\n'
                f'<h1>{t.name}</h1>\n<p class="lead">{t.weight} of the exam.</p>\n'
                f'<div class="backup"><a class="st-btn main" href="/study/sets/?topic={t.id}">Practice this topic</a></div>\n'
                f'<div class="reader">\n<nav class="toc" aria-label="On this page"><h2>On this page</h2><ul>{toc}</ul></nav>\n<div class="text">\n'
                f'<p class="dim">{ETHICS if t.id == "ethics" else CHECKED}</p>\n{intro}{body}\n{self.sources(t)}\n'
                f'<div class="backup"><a class="st-btn main" href="/study/sets/?topic={t.id}">Practice this topic</a>'
                + (f'<a class="st-btn" href="/study/notes/{after.id}/">Next: {after.name}</a>' if after else "") + "</div>\n</div>\n</div>")


def modules():
    """The 51 modules of the 2027 outline, in our own names, each with its key points: {note id, heading}."""
    out = []
    for t in Build().topics:
        parts = [[name, [[m[1], m[3]] for m in re.finditer(r"^\*\*([A-Z]+-[A-Z]+\d+) \[(\w+)\]\*\* (?:\*\*([^*]+?)\.?\*\*)?", body, re.M) if m[2] != "flagged"]]
                 for name, body in t.parts if name in t.modules]
        for name, n in MERGE.get(t.id, []):
            group, parts = parts[:n], parts[n:]
            parts.append([name, [x for _, notes in group for x in notes]])
        out.append({"id": t.id, "modules": [{"id": f"{t.id}-{i}", "name": name, "notes": notes} for i, (name, notes) in enumerate(parts, 1)]})
    return json.dumps({"made by": "tools/build_study_notes.py, from the notes. Don't edit.", "topics": out}, ensure_ascii=False, separators=(",", ":")) + "\n"


def stale():
    """The pages, and the module map, that don't match the notes."""
    return ([] if MAP.is_file() and MAP.read_text() == modules() else ["study/data/modules.json"]) + [f"study/notes/{name}" for name, text in Build().files() if not (OUT / name).is_file() or (OUT / name).read_text() != text]


if __name__ == "__main__":
    n = 0
    MAP.write_text(modules())
    for name, text in Build().files():
        p = OUT / name
        p.parent.mkdir(parents=True, exist_ok=True)
        if not p.is_file() or p.read_text() != text:
            p.write_text(text)
            n += 1
    print(f"wrote {n} pages")
    sys.exit(0)
