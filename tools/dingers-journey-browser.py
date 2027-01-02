"""Run with Python Playwright and Chromium. Uses an isolated, temporary browser profile."""
from functools import partial
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

webgl = "--webgl" in sys.argv
root = Path(__file__).resolve().parents[1] / "wip" / "dingers"
with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--enable-unsafe-swiftshader" if webgl else "--disable-webgl"])
        page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True, reduced_motion="reduce")
        errors = []
        page.set_default_timeout(45000 if webgl else 15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""if (!localStorage.getItem('dingers.v2'))
          localStorage.setItem('dingers.v2',JSON.stringify({team:'DGR',tutorialDone:true,sound:false}))""")
        page.goto(f"http://127.0.0.1:{server.server_port}/?{'' if webgl else 'flat&'}debug&step=1")
        if webgl:
            assert page.evaluate("!!__dg.stage")
        page.wait_for_selector("#home:not([hidden]) #careerBtn")
        page.evaluate("()=>DingersCareerLoad()") # Career is fetched on demand
        page.evaluate("""()=>{const C=DingersCareer,c=C.newCareer({seed:'auditdec0',style:'power',personality:'quiet'},Date.UTC(2026,11,17));C.autopilot(c,x=>x.level==='MLB'&&C.next(x).k==='schedule'&&x.season.played>=24); localStorage.setItem('dingers.career.v1',JSON.stringify(c))}""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        try:
            for w,h in [(320,568),(375,812),(390,844),(430,932),(740,360),(768,1024),(1366,768),(1920,1080)]:
                page.set_viewport_size({"width":w,"height":h})
                for tab in ["player","club","stats","feed","more","home"]:
                    page.click("#crTab-"+tab)
                    assert page.evaluate("crBody.scrollWidth<=crBody.clientWidth+1"),(w,tab)
            page.evaluate("""()=>{let c=DingersCareerUI.car;DingersCareer.J.start(c);c.summer.key="summer-auditdec0-2032";localStorage.setItem('dingers.career.v1',JSON.stringify(c))}""")
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            # the Summer Derby's stand-in score (0-99) must never be shown, spoken or put on the big board; the pitch below is a homer
            page.evaluate("""()=>{ const said=window.__said=[], D=DingersPitching.derby, play=D.play, st=__dg.stage;
              // Pin both sides of the wall for this pitch. Keep the real flight and scoring logic.
              D.play=(g,gs,ab,i)=>{
                const swing=under=>play(g,gs,ab,{...i,action:'swing',dt:0,under,side:0});
                const out=swing(.2), homer=swing(.32);
                window.__flight=[out.res.kind,out.res.dist,homer.res.kind,homer.res.dist];
                return homer;
              };
              for(const id of ['live','call','rLine','rNote','broadcast','wipe']) new MutationObserver(()=>said.push(document.getElementById(id).textContent)).observe(document.getElementById(id),{childList:true,subtree:true,characterData:true});
              if(st){ const b=st.board; st.board=function(o){ said.push(JSON.stringify(o)); return b.call(this,o); }; } }""")
            page.click('[data-a=summerBat]')
            page.wait_for_timeout(1100)
            if page.is_visible("#coachGo"):page.click("#coachGo")
            page.click("#pitchBtn")
            page.evaluate("""()=>{ const c=__dg.cur; for(const t of ["releaseAt","endAt","resultAt"]) __dg.frame(c[t]+30); }""")
            page.wait_for_timeout(120)
            assert page.evaluate("__flight")==["OUT",396,"HR",407]
            said = page.evaluate("__said")
            assert any("ome run" in s for s in said), said
            import re
            assert not [s for s in said if re.search(r"\b99\b|RBI|\"score\"|\b0 points", s)], said
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            assert page.evaluate('DingersCareerUI.car.summer.pitches===1')
            page.click('[data-a=summerSim]')
            assert page.evaluate('DingersCareerUI.car.summer.results.length===7')
            # Generate a free-agent winter for an expired contract, revise one deal and reload before signing.
            page.evaluate("""()=>{
              const C=DingersCareer,c=DingersCareerUI.car;
              sessionStorage.beforeWinter=JSON.stringify(c);
              c.svc=6;c.contract=null;c.summer=null;c.scenes=[];c.pending=[];c.stage="winter";
              if(DingersCareerLife.winter(c,()=>.55)!=="fa")throw Error("no free agency");
              localStorage.setItem("dingers.career.v1",JSON.stringify(c));
            }""")
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            counter=page.locator("[data-a=counterFA]").first
            index=int(counter.get_attribute("data-v"))
            salary=page.evaluate("i=>DingersCareerUI.car.offers[i].salary",index)
            page.once("dialog",lambda d:d.accept())
            counter.click()
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            assert page.locator("[data-a=counterFA]").count()==0
            revised=page.evaluate("i=>DingersCareerUI.car.offers[i]",index)
            assert revised["salary"]==round(salary*1.05) and revised["bonus"]==0
            # Simulate through retirement and verify optional films are read-only.
            page.evaluate("""()=>{
              const C=DingersCareer,c=JSON.parse(sessionStorage.beforeWinter);
              C.autopilot(c,null,{retireAt:38});
              if(!c.retired)throw Error("retirement fixture failed");
              localStorage.setItem("dingers.career.v1",JSON.stringify(c));
            }""")
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            before=page.evaluate("JSON.stringify(DingersCareerUI.car.retired)")
            page.click("[data-a=documentary]")
            page.click("[data-a=sceneNext]")
            page.click("[data-a=sceneSkip]")
            if page.is_visible("[data-a=ballot]"):
                page.click("[data-a=ballot]")
                assert "vote" in page.inner_text("#crBody")
                page.click("[data-a=sceneNext]")
            assert page.evaluate("JSON.stringify(DingersCareerUI.car.retired)")==before
            assert not errors,errors
            print('OK')
        finally:
            print(errors)
    finally:
        server.shutdown()
