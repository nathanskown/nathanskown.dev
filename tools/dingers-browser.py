"""Run with Python Playwright and Chromium. Uses an isolated, temporary browser profile."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / "wip" / "dingers"
with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--disable-webgl"])
        page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""if (!localStorage.getItem('dingers.v2'))
          localStorage.setItem('dingers.v2',JSON.stringify({team:'DGR',tutorialDone:true,sound:false}))""")
        page.goto(f"http://127.0.0.1:{server.server_port}/?flat&debug&step=1")
        page.wait_for_function("document.getElementById('homeDiff').textContent.includes('%')")
        page.click("#statsBtn")
        page.select_option("#guide","bold")
        page.check("#steady")
        page.keyboard.press("Escape")
        page.reload()
        assert page.evaluate("document.documentElement.dataset.guide==='bold'")
        page.click("#innBtn")
        page.wait_for_selector("#coachGo")
        assert page.locator("#sequence span").count() >= 3
        page.click("#coachGo")
        # Force only the starting position. Let the rules adjudicate a called third strike.
        page.evaluate("""()=>{
          Object.assign(__dg.game.gs,{inn:2,outs:2,us:9,them:0,s:2,b:0,line:{us:[4,5],them:[0,0]}});
          Object.assign(__dg.cur.ab,{outs:2,s:2,us:9,them:0});
          Object.assign(__dg.cur.ab.pitch,{x:0,z:.5});
        }""")
        page.click("#pitchBtn")
        page.evaluate("__dg.frame(__dg.cur.releaseAt+5);__dg.frame(__dg.cur.endAt+20);__dg.frame(__dg.cur.resultAt+30)")
        page.click("#nextBtn")
        page.wait_for_selector("#day")
        assert "X" in page.inner_text("#dBox")
        assert not page.evaluate("Object.keys(JSON.parse(localStorage['dingers.v2']).days).length")
        page.reload()
        page.click("#playBtn")
        page.wait_for_timeout(450)
        if page.is_visible("#coachGo"):
            page.click("#coachGo")
        page.click("#pitchBtn")
        page.reload()
        page.click("#playBtn")
        assert page.evaluate("__dg.game.log.length===1 && __dg.game.log[0].inp.left")
        assert not errors, errors
        browser.close()
        print("Passed settings, innings, daily isolation and interrupted pitch recovery")
    finally:
        server.shutdown()
