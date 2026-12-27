"""Checks for the study tool (/study/): every flashcard and question is complete and rests on a confirmed or derived note,
every sum shown in an explanation is recomputed, and every story is close to exam length with its exhibits in place.

Run after changing anything in study/data/ or src/study/notes/:  python3 tools/check_study.py
Add -v to also list number choices that no shown sum produces.
"""
import json
import pathlib
import re
import sys
from datetime import date

import build_study_notes
from study_math import first_number, sums

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA, NOTES = ROOT / "study/data", ROOT / "src/study/notes"
bad = []

status = {}
for f in NOTES.glob("*.md"):
    for m in re.finditer(r"^\*\*([A-Z]+-[A-Z]+\d+) \[(\w+)\]\*\*", f.read_text(), re.M):
        if m[1] in status:
            bad.append(f"{f.name}: note {m[1]} appears twice")
        if m[2] not in ("confirmed", "derived", "flagged"):
            bad.append(f"{f.name}: note {m[1]} has unknown status {m[2]}")
        status[m[1]] = m[2]

plan = json.loads((DATA / "plan.json").read_text())
for key in ("start", "review", "lastDay"):
    date.fromisoformat(plan[key])
seen, used = set(), set()
for t in plan["topics"]:
    if date.fromisoformat(t["week"]).weekday():
        bad.append(f"plan: {t['name']} does not start on a Monday")
    if "cards" not in t:
        continue
    deck = json.loads((DATA / t["cards"]).read_text())
    if deck["topic"] != t["id"]:
        bad.append(f"{t['cards']}: topic is {deck['topic']}, plan says {t['id']}")
    for c in deck["cards"]:
        where = f"{t['cards']} {c.get('id')}"
        if c["id"] in seen:
            bad.append(f"{where}: id used twice")
        seen.add(c["id"])
        used.add(c["note"])
        if not (c.get("q") and c.get("a") and all(c["a"]) and c.get("why") and c.get("module")):
            bad.append(f"{where}: missing question, answer, reason or module")
        if status.get(c["note"]) not in ("confirmed", "derived"):
            bad.append(f"{where}: note {c['note']} is {status.get(c['note'], 'missing')}")

TOPICS = {t["id"] for t in plan["topics"]}
files = [(t["sets"], t["id"]) for t in plan["topics"] if "sets" in t] + [(m["file"], None) for m in plan.get("mocks", [])]
nsets = nq = nsums = 0
look = []
place = [0, 0, 0]
MODULES = json.loads((DATA / "modules.json").read_text())["topics"]
module = {n: m["id"] for t in MODULES for m in t["modules"] for n, _ in m["notes"]}
practice = dict.fromkeys(module.values(), 0)
for name, topic in files:
    d = json.loads((DATA / name).read_text())
    if topic is None and len(d["sets"]) != 22:
        bad.append(f"{name}: a mock needs 22 sets, has {len(d['sets'])}")
    for s in d["sets"]:
        nsets += 1
        if s["id"] in seen:
            bad.append(f"{s['id']}: id used twice")
        seen.add(s["id"])
        if s["topic"] not in TOPICS or topic not in (None, s["topic"]) or not s["text"] or len(s["questions"]) != 4:
            bad.append(f"{s['id']}: wrong topic, no story, or not 4 questions")
        for t in s.get("tables", []):
            if any(len(r) != len(t["head"]) for r in t["rows"]):
                bad.append(f"{s['id']}: table {t['title']} has uneven rows")
        # the story's markup: "## heading", "- bullet", "[1]" where exhibit 1 goes
        words = sum(len(p.split()) for p in s["text"]) + sum(len(" ".join(r).split()) for t in s.get("tables", []) for r in t["rows"])
        if words < 200:
            bad.append(f"{s['id']}: the story has {words} words, the exam's are far longer (aim for 250 to 400)")
        tables = [str(n + 1) for n in range(len(s.get("tables", [])))]
        if [p[1:-1] for p in s["text"] if re.fullmatch(r"\[\d\]", p)] != tables:
            bad.append(f"{s['id']}: each exhibit needs its place in the story, in order")
        for n in re.findall(r"Exhibits? (\d)(?: and (\d))?", " ".join(s["text"] + [q["q"] for q in s["questions"]])):
            if any(x and x not in tables for x in n):
                bad.append(f"{s['id']}: mentions an exhibit it doesn't have")
        for i, q in enumerate(s["questions"], 1):
            where = f"{s['id']} question {i}"
            nq += 1
            place[q["answer"]] += 1
            used.add(q["note"])
            if topic and q["note"] in module:
                practice[module[q["note"]]] += 1
            if status.get(q["note"]) not in ("confirmed", "derived"):
                bad.append(f"{where}: note {q['note']} is {status.get(q['note'], 'missing')}")
            if len(q["choices"]) != 3 or len(q["why"]) != 3 or not all(q["choices"]) or not all(q["why"]) or not q["c"]:
                bad.append(f"{where}: needs 3 choices, 3 reasons and a concept")
            if q["q"].count("*") % 2 or q["q"][-1] not in ":?" and not q["q"].endswith("that") or "*" in "".join(q["choices"]):
                bad.append(f"{where}: emphasis isn't closed, or the question doesn't end in : or ?")
            yes = re.match(r"(Yes|No)\b", q["choices"][q["answer"]])
            if yes and re.search(r"\bviolat", q["q"]) and re.search(r"\b(should have|must)\b", q["choices"][q["answer"]]) and yes[1] == "No":
                bad.append(f"{where}: asks about a violation, but the right answer says No and then what went wrong")
            if len(set(q["choices"])) != 3:
                bad.append(f"{where}: two choices are the same")
            numeric = all(first_number(c) is not None for c in q["choices"])
            results = {first_number(r) for w in q["why"] for _, r, _ in sums(w)}
            for c, why in zip(q["choices"], q["why"]):
                for left, right, ok in sums(why):
                    nsums += 1
                    if ok is not True:
                        bad.append(f"{where}: {'wrong sum' if ok is False else 'unreadable sum'}: {left} = {right}")
                if numeric and first_number(c) not in results:
                    look.append(f"look: {where}: no sum gives the choice {c}")

if len(practice) != 51:
    bad.append(f"modules.json has {len(practice)} modules, the 2027 outline has 51")
bad += [f"module {m}: {n} practice questions, needs at least 20" for m, n in practice.items() if n < 20]

bad += [f"{p}: doesn't match the notes, run python3 tools/build_study_notes.py" for p in build_study_notes.stale()]

if "-v" in sys.argv:
    print("\n".join(look))
for n, s in sorted(status.items()):
    if s != "flagged" and n not in used:
        print(f"note not used yet: {n}")
print(f"{nsets} sets, {nq} questions, {nsums} sums recomputed, right answers by letter {place}")
print(f"{len(seen) - nsets} cards, {len(status)} notes ({sum(s == 'flagged' for s in status.values())} flagged)")
if bad:
    print("\n".join("FAIL " + b for b in bad))
    sys.exit(1)
print("OK")
