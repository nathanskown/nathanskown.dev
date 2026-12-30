"""Run with Python Playwright and Chromium. Uses an isolated, temporary browser profile."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / "wip" / "dingers"
class GameHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.split("?")[0] == "/assets/highlights.js":
            return str(root.parents[1] / "assets" / "highlights.js")
        return super().translate_path(path)

with ThreadingHTTPServer(("127.0.0.1", 0), partial(GameHandler, directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width":340, "height":400}, has_touch=True, reduced_motion="reduce")
        errors = []
        page.set_default_timeout(150000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""if (!localStorage.getItem('dingers.v2'))
          localStorage.setItem('dingers.v2',JSON.stringify({team:'DGR',tutorialDone:true,sound:false}))""")
        page.goto(f"http://127.0.0.1:{server.server_port}/?debug&step=1")
        page.on("console",lambda m:print(m.text,flush=True) if m.type=="error" else None)
        page.route("**/api/dingers/**",lambda r:r.fulfill(json=dict(today=[],week=[],month=[],all=[])))
        page.wait_for_selector("#careerBtn")
        print("ready",page.evaluate("!!__dg.stage"),flush=True)
        page.click("#derbyBtn")
        page.click("#dkPlay")
        page.wait_for_timeout(450)
        if page.is_visible("#coachGo"):
            page.click("#coachGo")
        page.evaluate("""()=>{const g=__dg.game;
          Object.assign(g.gs,{outs:9,hr:1,bestRun:1,far:410,score:1});
          g.drives=[{angle:5,feet:410,hr:true}];
        }""")
        page.emulate_media(reduced_motion="no-preference")
        page.wait_for_timeout(300)
        page.click("#pitchBtn")
        page.evaluate("""()=>{const c=__dg.cur;
          __dg.game.driveClip={ab:c.ab,dist:410,lead:130,flight:480,bb:{from:{x:0,y:0,z:3},to:{x:35,y:408,z:22},h:95,uW:.95,hr:true,stay:true,rb:[0,0,0],ra:[0,0,0],dur:2200}};
          __dg.frame(c.releaseAt+1);
          const key=new KeyboardEvent("keydown",{key:" ",bubbles:true});
          Object.defineProperty(key,"timeStamp",{value:c.releaseAt+1});
          document.dispatchEvent(key);
          __dg.frame(c.endAt+40);
          __dg.frame(c.resultAt+40);
        }""")
        page.wait_for_selector("#spray", timeout=150000)

        before=page.evaluate("JSON.stringify(__dg.game.gs)")
        page.click("#dsFeature .dg-cta")
        page.select_option("#dsView","first")
        page.evaluate("__dg.frame(20000);__dg.frame(21100)")
        assert page.input_value("#dsView") == "first"
        assert page.is_visible("#dsTheater")
        page.click("#dsPause")
        assert page.text_content("#dsPause")=="Resume"
        page.set_viewport_size({"width":640,"height":360})
        page.evaluate("__dg.frame(22000)")
        assert page.text_content("#dsPause") == "Resume"
        page.click("#dsPause")
        page.evaluate("__dg.frame(23000)")
        assert page.text_content("#dsPause") == "Pause"
        page.keyboard.press("Escape")
        page.wait_for_selector("#dsTheater",state="hidden")
        assert page.evaluate("JSON.stringify(__dg.game.gs)")==before
        assert not errors,errors
        print("3D replay passed")
    finally:
        print(errors,flush=True)
        server.shutdown()
