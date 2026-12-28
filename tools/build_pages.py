"""Build static pages from the .dc.html design files in src/.

Usage:  python3 tools/build_pages.py
Each page in SECTIONS below becomes <section>/<route>/index.html. The page
markup ships as a JSON tree that assets/dc-runtime.js renders, so the design
files stay the single source of truth. Generated files are committed as-is;
the host needs no build step.

Links inside a design use the design file names (e.g. "Game.dc.html?mode=1").
ROUTES maps those names to real URLs; a link with no page renders as text.
"""
import html
import json
import pathlib
import re
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent

# The site serves its own fonts (assets/fonts/fonts.css): no Google Fonts request in front of the first paint.
FONTS = "/assets/fonts/fonts.css"

TOOLS = {
    "Simulator": "simulator", "Odds": "odds", "Injuries": "injuries",
    "LuckWatch": "luck-watch", "Schedule": "schedule-strength", "TrackRecord": "track-record",
    "Methodology": "methodology",
}
TOOL_TITLES = {
    "Simulator": "Matchup simulator", "Odds": "Playoff odds", "Injuries": "Injuries",
    "LuckWatch": "Luck watch", "Schedule": "Schedule strength", "TrackRecord": "Track record", "Methodology": "Methodology",
}
# Every team and game page is the generic Team/Game design reading ?lg=&id= (ESPN ids).
# These older short URLs stay as presets so existing links keep working.
TEAM_PRESETS = {
    "lions": ("nfl", "8", "Detroit Lions"), "tigers": ("mlb", "6", "Detroit Tigers"),
    "pistons": ("nba", "8", "Detroit Pistons"), "red-wings": ("nhl", "5", "Detroit Red Wings"),
    "msu-football": ("ncaaf", "127", "Michigan State Football"), "msu-basketball": ("ncaab", "127", "Michigan State Basketball"),
    "msu-hockey": ("ncaah", "127", "Michigan State Hockey"),
}
GAME_PRESETS = {"football": "nfl", "baseball": "mlb", "basketball": "nba", "hockey": "nhl"}

# The public X list shown on /finance/wire/. Change it here, then run python3 tools/build_pages.py.
# Use the https://x.com/<user>/lists/<slug-or-number> form. X's embed fails on https://x.com/i/lists/<number>; to get
# the right form, open https://publish.x.com/oembed?url=<that link> and copy its "url".
# Empty, or not in that form: the page shows the headlines fallback.
WIRE_LIST_URL = "https://x.com/VinceVegaTwits/lists/2131173496793239744"

# section -> css, theme color, and pages: (route, source file, props, title)
SECTIONS = {
    "finance": {
        "desc": "Market dashboard, headlines, quotes for any US ticker, 13F ownership, earnings, macro and a stock screener, refreshed through the trading day.",
        "css": "assets/finance.css",
        "theme": "#070402",
        "scripts": ["/assets/finance-ui.js", "/assets/glossary.js", "/assets/page-art.js"],
        "pages": [
            ("", "Landing.html", {}, "Markets"),
            ("overview", "Dashboard.dc.html", {}, "Market dashboard"),
            ("digest", "Digest.dc.html", {}, "Market digest"),
            ("headlines", "News.dc.html", {}, "Headlines"),
            ("quote", "Main.dc.html", {}, "Stock quote"),
            ("ownership", "Ownership.dc.html", {}, "13F ownership tracker"),
            ("ir", "IR.dc.html", {}, "IR view"),
            ("index-calendar", "Calendar.dc.html", {}, "Index event calendar"),
            ("notes", "Notes.dc.html", {}, "Data notes"),
            ("earnings", "Earnings.dc.html", {}, "Earnings dashboard"),
            ("macro", "Macro.dc.html", {}, "Macro monitor"),
            ("screener", "Screener.dc.html", {}, "Stock screener"),
            ("fed", "Fed.dc.html", {}, "Fed Day Redline"),
            ("wire", "Wire.dc.html", {"list": WIRE_LIST_URL}, "Wire"),
        ],
        "routes": {
            "Dashboard.dc.html": "/finance/overview/", "Digest.dc.html": "/finance/digest/", "News.dc.html": "/finance/headlines/", "Main.dc.html": "/finance/quote/",
            "Ownership.dc.html": "/finance/ownership/", "IR.dc.html": "/finance/ir/", "Calendar.dc.html": "/finance/index-calendar/", "Notes.dc.html": "/finance/notes/", "Earnings.dc.html": "/finance/earnings/",
            "Macro.dc.html": "/finance/macro/", "Screener.dc.html": "/finance/screener/", "Fed.dc.html": "/finance/fed/",
            "Wire.dc.html": "/finance/wire/",
        },
    },
    "sports": {
        "desc": "Scores for every major league, game centers, team pages, playoff odds, a matchup simulator and injury reports.",
        "css": "assets/sports.css",
        "theme": "#020607",
        "scripts": ["/assets/sports-data.js", "/assets/glossary.js", "/assets/page-art.js"],
        "pages": [("", "Landing.html", {}, "Sports"),
                  ("scores", "Main.dc.html", {}, "Scores & schedule"),
                  ("teams", "Teams.dc.html", {}, "All teams"),
                  ("team", "Team.dc.html", {}, "Team"),
                  ("game", "Game.dc.html", {}, "Game center"),
                  ("model-history", "History.dc.html", {}, "Model history")]
        + [(f"team/{slug}", "Team.dc.html", {"lg": lg, "id": tid}, name) for slug, (lg, tid, name) in TEAM_PRESETS.items()]
        + [(f"game/{sport}", "Game.dc.html", {"lg": lg}, f"Game center · {lg.upper()}") for sport, lg in GAME_PRESETS.items()]
        + [(slug, "Tool.dc.html", {"tool": key}, TOOL_TITLES[key]) for key, slug in TOOLS.items()],
        "routes": {"Main.dc.html": "/sports/scores/", "Teams.dc.html": "/sports/teams/", "Team.dc.html": "/sports/team/",
                   "Game.dc.html": "/sports/game/", "History.dc.html": "/sports/model-history/"}
        | {f"{k}.dc.html": f"/sports/{v}/" for k, v in TOOLS.items()},
    },
}

# One description per page (search results and link previews), falling back to the section's.
PAGE_DESC = {
    ("finance", ""): "Choose a Markets page: the market overview, quotes for any US ticker, who owns a stock, earnings season, the economy and a stock screener.",
    ("finance", "overview"): "US market dashboard: indices, sectors, movers, Treasury yields, economic data, earnings calendar and headlines, refreshed through the trading day.",
    ("finance", "digest"): "The day's market brief: futures, overnight markets, what moved yesterday and what's on today's calendar.",
    ("finance", "headlines"): "Market headlines from publications, press wires and SEC 8-K filings, filterable by watchlist and notable news.",
    ("finance", "quote"): "Quote and company page for any US ticker: price chart, financials, insider and activist filings, index membership and 13F ownership.",
    ("finance", "ownership"): "13F institutional ownership for US stocks: who owns it, who bought and sold last quarter, and how much index funds hold.",
    ("finance", "earnings"): "Earnings season tracker for the S&P 500: beat rates, surprises, stock reactions and the reporting calendar.",
    ("finance", "macro"): "The US economy in numbers from FRED: inflation, jobs, growth, rates, recession signals and the release calendar.",
    ("finance", "screener"): "Stock screener for the US market: filter by valuation, growth, margins, momentum and ownership, with every data gap shown.",
    ("finance", "wire"): "Wire: a live feed of market posts from a public X list, with the site's own headlines when X can't load.",
    ("finance", "fed"): "Every FOMC statement marked up against the one before it, a plain-English summary of what changed, and how stocks, Treasury yields and the dollar moved after each release.",
    ("sports", ""): "Choose a Sports page: scores, teams, a matchup simulator, playoff odds, injuries and the house model's graded track record.",
    ("sports", "scores"): "Scores and schedules for the NFL, MLB, NBA, NHL, college sports, soccer, golf and tennis, with house win probabilities.",
    ("sports", "teams"): "Every team in the NFL, MLB, NBA, NHL and college sports, with records and house-model ratings.",
    ("sports", "simulator"): "Pick any two teams and see the house model's projected margin and win probability.",
    ("sports", "odds"): "Playoff, division and title odds from 10,000 simulations of the rest of the season.",
    ("sports", "injuries"): "Injury reports across the major leagues.",
    ("sports", "track-record"): "Every house-model pick, logged before the game and graded after the final.",
    ("sports", "model-history"): "How the house sports model improved: each ingredient added in turn and scored on seasons it never saw, with a timeline of the data that went in.",
    ("sports", "methodology"): "How the house sports ratings, projections and simulations work.",
}
PAGE_DESC.update({
    ("finance", "ir"): "Investor-relations view of a US stock: who owns it, which institutions bought and sold last quarter, and how its price compares.",
    ("finance", "index-calendar"): "Calendar of index events: S&P 500, Nasdaq-100 and Russell additions, deletions and reconstitution dates.",
    ("finance", "notes"): "How the market data is sourced, refreshed and checked, and where the known gaps are.",
    ("sports", "team"): "Team page: record, schedule and results, standings, injuries, leaders and house-model ratings.",
    ("sports", "game"): "Game center: score, box score, plays, win probability and the house-model pick for one game.",
    ("sports", "luck-watch"): "Which teams are winning more or less than their play deserves, from point differential and the house model.",
    ("sports", "schedule-strength"): "Schedule strength for every team: opponents played, opponents left, and how hard the rest of the year is.",
})
for _slug, _name, _what in [("lions", "Detroit Lions", "NFL"), ("tigers", "Detroit Tigers", "MLB"), ("pistons", "Detroit Pistons", "NBA"),
                            ("red-wings", "Detroit Red Wings", "NHL"), ("msu-football", "Michigan State football", "college football"),
                            ("msu-basketball", "Michigan State basketball", "college basketball"), ("msu-hockey", "Michigan State hockey", "college hockey")]:
    PAGE_DESC[("sports", "team/" + _slug)] = f"{_name} ({_what}): record, schedule and results, standings, injuries, leaders and house-model ratings."
for _slug, _lg in [("football", "NFL"), ("baseball", "MLB"), ("basketball", "NBA"), ("hockey", "NHL")]:
    PAGE_DESC[("sports", "game/" + _slug)] = f"{_lg} game center: score, box score, plays, win probability and the house-model pick."
SITE = "https://nathanskown.dev"
OG_IMAGE = {"finance": "/assets/og/markets.png", "sports": "/assets/og/sports.png"}

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class TreeBuilder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = {"t": "#root", "a": {}, "c": []}
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = {"t": tag, "a": {k: (v if v is not None else "") for k, v in attrs}, "c": []}
        self.stack[-1]["c"].append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1]["c"].append({"t": tag, "a": {k: (v if v is not None else "") for k, v in attrs}, "c": []})

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i]["t"] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not data.strip() and "\n" in data:
            return
        self.stack[-1]["c"].append(data)


def between(src, start, end):
    i = src.index(start) + len(start)
    return src[i:src.index(end, i)]


# The no-JavaScript block: readable terminal text without JavaScript, off screen (as before) with it.
PRE_CSS = (".dc-pre{max-width:980px;margin:0 auto;padding:20px 16px 40px;min-height:0}"
           ".dc-pre h1{font-family:'VT323',ui-monospace,monospace;font-size:40px;font-weight:400;color:var(--hi);margin:0 0 6px}"
           ".dc-pre h2{font-size:var(--fs-md);color:var(--hi);margin:22px 0 6px;letter-spacing:calc(.08em*var(--ls,1));text-transform:uppercase}"
           ".dc-pre p,.dc-pre li{margin:4px 0}.dc-pre ul{padding-left:18px}.dc-nav a{display:inline-block;padding:10px 12px 10px 0}"
           ".dc-pre table{width:100%;max-width:560px}.dc-pre td,.dc-pre th{padding:4px 12px 4px 0;text-align:left;font-weight:400}.dc-pre .r{text-align:right}"
           ".js .dc-pre{position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden;min-height:0;padding:0}")


def build_page(path, cfg, props, title, section="", route=""):
    src = path.read_text()
    landing = path.name == "Landing.html"
    if landing:   # a plain page: no renderer tree, its numbers come from assets/section-landing.js
        src = f"<helmet></helmet>{src}</x-dc><script type=\"text/x-dc\" data-dc-script data-props='{{}}'></script>"
    body = between(src, "</helmet>", "</x-dc>")
    m = re.search(r"<script type=\"text/x-dc\" data-dc-script data-props='([^']*)'>([\s\S]*?)</script>", src)
    defaults = json.loads(html.unescape(m.group(1)))
    for k, v in props.items():
        defaults[k] = {"default": v}
    tb = TreeBuilder()
    tb.feed(body)
    tree = json.dumps(tb.root["c"], separators=(",", ":")).replace("</", "<\\/")
    routes = json.dumps(cfg["routes"], separators=(",", ":"))
    scripts = "".join(f'<script src="{src}"></script>\n' for src in cfg.get("scripts", []))
    if section == "finance" and route == "overview":
        scripts += '<script src="/assets/market-skyline.js"></script>\n'
    if section == "sports" and route == "scores":
        scripts += '<script src="/assets/sports-orbit.js"></script>\n'
    if section == "finance" and route in ("", "overview", "quote", "ir"):
        scripts += '<script src="/assets/ticker-box.js"></script>\n'
    # Interactive extras, Light and Dark only (assets/page-extra.js runs them after the page draws)
    # Scores loads game flow and division races on demand in sports/Main.dc.html.
    extra = {
        ("finance", "overview"): ["desk"], ("finance", "ir"): ["share-graphic", "ownership-explorer"], ("finance", "quote"): ["share-graphic", "chart-explorer", "annotations"],
        ("finance", "headlines"): ["long-lists"], ("finance", "index-calendar"): ["long-lists"],
        ("sports", "track-record"): ["accuracy"], ("sports", "game"): ["picks"], ("sports", "team"): ["nfl-race", "rewind"],
        ("sports", "simulator"): ["matchup"], ("sports", "odds"): ["nfl-race", "scenarios"],
    }.get((section, route.split("/")[0]), [])
    if extra:
        scripts += "".join(f'<script src="/assets/{name}.js"></script>\n' for name in ["page-extra", *extra])
    desc = PAGE_DESC.get((section, route), cfg.get("desc", ""))
    url = f"{SITE}/{section}/" + (f"{route}/" if route else "")
    if route.startswith("team/") and "lg" in props:  # old short team URLs: the one canonical address is the query-string one
        url = f"{SITE}/sports/team/?lg={props['lg']}&id={props['id']}"
    og = OG_IMAGE.get(section, "/assets/og/home.png")
    full = f"{title} · Nathan Skown"
    # pages that show one ticker, team or game from the query string have no single canonical URL
    dynamic = route in ("quote", "ownership", "team", "game") or route.startswith("game/")
    canon = "" if dynamic and route not in ("quote", "ownership") else f'<link rel="canonical" href="{html.escape(url)}">\n'
    ld = json.dumps({"@context": "https://schema.org", "@type": "WebPage", "name": full, "description": desc, "url": url,
                     "isPartOf": {"@type": "WebSite", "name": "Nathan Skown", "url": SITE + "/"},
                     "author": {"@type": "Person", "name": "Nathan Skown", "url": SITE + "/about/"}}, separators=(",", ":")).replace("</", "<\\/")
    # What a visitor without JavaScript (and a crawler or link preview) sees: the title, summary, links and a snapshot
    # of the latest data. The Worker (worker/snapshot.js) fills the data-snap slot as the page is served. With JavaScript
    # on, the class set in <head> moves this block off screen before it paints, and the runtime replaces it on mount.
    snap = props.get("lg") and props.get("id") and f"team:{props['lg']}:{props['id']}" or section
    # Static readers get the relevant section of each tool rather than a generic market or score feed.
    headings = []
    for match in re.findall(r'<h[23][^>]*>(.*?)</h[23]>', body, re.S):
        label = html.unescape(re.sub(r"<[^>]+>", "", match)).strip()
        if label and "{{" not in label and label not in headings:
            headings.append(label)
    intro = "<ul>" + "".join("<li>"+html.escape(x)+"</li>" for x in headings[:8]) + "</ul>" if headings and path.name != "Tool.dc.html" else ""
    if route == "methodology":
        block = body[body.find("A backtest replays"):]
        intro = "".join("<p>"+html.escape(html.unescape(re.sub(r"<[^>]+>", "", line)))+"</p>" for line in re.findall(r'<p>(.*?)</p>',block) if "{{" not in line)
    pre = (f'<div id="app"><div class="t dc-pre">'
           f'<h1>{html.escape(title)}</h1><p>{html.escape(desc)}</p>'
           f'<p class="dc-nav"><a href="/">Home</a> <a href="/finance/">Markets</a> <a href="/sports/">Sports</a> <a href="/music/">Games</a> <a href="/about/">About</a> <a href="/career/">Career</a> <a href="/under-the-hood/">Under the hood</a></p>'
           f'{intro}<div class="dc-snap" data-snap="{html.escape(snap)}"></div>'
           f'<noscript><p class="dim">Turn on JavaScript for live data and interactive controls.</p></noscript></div></div>')
    head_js = '<link rel="stylesheet" href="/assets/team-identity.css">' if section == "sports" and route.split("/")[0] == "team" else ""
    if (section, route) == ("finance","screener"):
        head_js += '<link rel="preload" href="/data/finance/screener-preview.json" as="fetch" crossorigin>'
    if (section, route) in {("finance", "overview"), ("finance", "quote"), ("finance", "ir"), ("sports", "scores"), ("sports", "track-record")}:
        head_js += '<link rel="stylesheet" href="/assets/page-states.css">'
    hook = "if (document.documentElement.classList.contains('modern') && window.enhancePage) enhancePage(Component);" if extra else ""
    mount = f"<script>\n{m.group(2).strip()}\n{hook}DC.mount(Component, {json.dumps(defaults)});\n</script>\n"
    if landing:
        pre, tree, mount = body.strip(), "null", ""
        art = {"finance": "district", "sports": "sports-orbit"}[section]
        head_js = f'<script src="/assets/section-gate.js"></script>\n<link rel="stylesheet" href="/assets/section-landing.css"><link rel="stylesheet" href="/assets/portals.css">\n'
        if section == "finance": head_js += '<link rel="stylesheet" href="/assets/district.css">'
        scripts += f'<script src="/assets/{art}.js"></script>\n<script src="/assets/section-landing.js"></script>\n'
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(full)}</title>
<meta name="description" content="{html.escape(desc)}">
{canon}<meta property="og:type" content="website">
<meta property="og:site_name" content="Nathan Skown">
<meta property="og:title" content="{html.escape(full)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{html.escape(url)}">
<meta property="og:image" content="{SITE}{og}">
<meta property="og:image:alt" content="{html.escape(full)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/app/icon-180.png">
<link rel="manifest" href="/assets/app/manifest.json">
<meta name="theme-color" content="{cfg["theme"]}">

<link rel="preload" href="/assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{FONTS}">
<script type="application/ld+json">{ld}</script>
<link rel="stylesheet" href="/{cfg["css"]}">
<script>document.documentElement.className+=' js'</script>
<style>{PRE_CSS}</style>
<link rel="stylesheet" href="/assets/interior.css">
<script src="/assets/appearance.js"></script>
{head_js}<link rel="stylesheet" href="/assets/navigation.css">
</head>
<body>
<script src="/assets/interior.js"></script>
{pre}
<script>window.DC_ROUTES={routes};window.DC_TREE={tree};</script>
<script src="/assets/dc-runtime.js"></script>
{scripts}{mount}</body>
</html>
"""


def entity_sitemap():
    from urllib.parse import quote
    teams = json.loads((ROOT/"data/sports/teams.json").read_text())["leagues"]
    members = json.loads((ROOT/"data/finance/members.json").read_text())["sp500"]
    urls = {f"/sports/team/?lg={quote(lg)}&id={quote(str(t['id']))}" for lg, entries in teams.items() for t in entries if t.get("id")}
    urls.update("/finance/quote/?sym="+quote(s) for s in members)
    lines = ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines.extend(f"  <url><loc>{html.escape(SITE+u)}</loc></url>" for u in sorted(urls))
    (ROOT/"entities.xml").write_text("\n".join(lines+["</urlset>",""]))


def team_sitemap():
    """Keep one-design-for-every-team addresses out of sitemap.xml: 743 of them crowded out the site's own pages.
    Search engines still reach each team through /sports/teams/, and the Worker titles each one."""
    path = ROOT / "sitemap.xml"
    if not path.is_file():
        return
    text = path.read_text()
    new = re.sub(r"  <!-- teams -->\n[\s\S]*?  <!-- /teams -->\n", "", text)
    if new != text:
        path.write_text(new)


def main():
    for name, cfg in SECTIONS.items():
        for route, src_name, props, title in cfg["pages"]:
            out = ROOT / name / route / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(build_page(ROOT / "src" / name / src_name, cfg, props, title, name, route))
            print("built", out.relative_to(ROOT))
    team_sitemap()
    entity_sitemap()


if __name__ == "__main__":
    main()
    import stamp_assets
    stamp_assets.main()
