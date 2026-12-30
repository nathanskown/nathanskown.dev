"""Capture actual rendered frames from an isolated local game using Playwright.
Usage: python tools/dingers-visual.py OUT [GAME_DIR] [--sets] [--pitch]
The pitch sequence samples the pose system; it is not a real-time benchmark.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("out", type=Path)
parser.add_argument("root", type=Path, nargs="?", default=Path(__file__).resolve().parents[1] / "wip" / "dingers")
parser.add_argument("--sets", action="store_true")
parser.add_argument("--pitch", action="store_true")
parser.add_argument("--shots", nargs="*", default=["plate","mug","mound","celebrate","home","locker"])
args = parser.parse_args()
root = args.root
with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True, reduced_motion="reduce")
        errors = []
        page.set_default_timeout(150000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""if (!localStorage.getItem('dingers.v2'))
          localStorage.setItem('dingers.v2',JSON.stringify({team:'DGR',tutorialDone:true,sound:false}))""")
        page.on("console",lambda m:print(m.text[:500],flush=True) if "ERROR:" in m.text else None)
        page.goto(f"http://127.0.0.1:{server.server_port}/?debug&step=1")
        assert page.evaluate("!!__dg.stage")
        page.wait_for_selector("#home:not([hidden]) #careerBtn")
        out=args.out
        out.mkdir(parents=True,exist_ok=True)
        def snap(name):
            page.screenshot(path=str(out/(name+".jpg")),quality=94,animations="disabled")
            print(name,errors,flush=True)
        page.evaluate("__dg.stage.r.post.fade=0;__dg.frame(1000)")
        snap("menu")
        page.click("#freeBtn")
        page.click('#training button[value="start"]')
        page.wait_for_timeout(900)
        if page.is_visible("#coachGo"):page.click("#coachGo")
        page.evaluate("__dg.frame(2000);__dg.stage.shot('plate');__dg.frame(3100)")
        snap("game")
        page.set_viewport_size({"width":800,"height":450})
        page.add_style_tag(content="body *:not(#stage):not(:has(#stage)){visibility:hidden!important}")
        page.evaluate("""()=>{const s=__dg.stage;s.r.post.fade=0;
          window.shoot=(name,t,extra={})=>{
            const gl=s.r.gl;
            s.viewGoal=null;s.view={x:0,y:0,w:innerWidth,h:innerHeight};
            s.time=t;s.shot(name,{who:"batter",portrait:"face",...extra});
            s.shotState.t0-=1.3;
            const start=performance.now();
            s.frame(t*1000,{mode:name==="set"?"career":"play",quality:1,reducedMotion:true,...extra.pose});
            const px=new Uint8Array(4);
            gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
            if(gl.getError()!==0)throw Error("Rendering error in "+name);
            return Math.round(performance.now()-start);
          }
        }""")
        for i,name in enumerate(args.shots):
            if name=="cup":
                elapsed=page.evaluate("""t=>shoot("locker",t,{portrait:"full",ceremony:"cup"})""",10+i*2)
                assert page.evaluate("!__dg.stage.prize.hidden")
            else:
                elapsed=page.evaluate("([name,t])=>shoot(name,t)",[name,10+i*2])
                assert page.evaluate("__dg.stage.prize.hidden")
            print(name,elapsed,flush=True)
            snap(name)
        if args.sets:
            for i,name in enumerate(["office","draft","clubhouse","bus"]):
                page.evaluate("""([name,t])=>shoot('set',t,{set:name,cam:'wide',name1:'CASEY',num:27,club:'HARBOR',act:({bus:'window',office:'listen',clubhouse:'look'})[name]||'stand',mlb:true})""",[name,35+i*2])
                snap(name)
        if args.pitch:
            page.set_viewport_size({"width":432,"height":244})
            for i in range(15):
                page.evaluate("""i=>shoot('mound',50+i/12,{pose:{
                    reducedMotion:false,wind:Math.min(i/11,1),post:Math.max(0,(i-11)/10)
                }})""",i)
                snap(f"pitch{i:02}")
        assert not errors,errors
    finally:
        server.shutdown()
