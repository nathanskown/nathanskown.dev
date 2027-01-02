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
        url = f"http://127.0.0.1:{server.server_port}/?{'' if webgl else 'flat&'}debug&step=1"
        page.goto(url)
        page.evaluate("()=>DingersCareerLoad()")
        key = "dingers.career.v1"
        raw = page.evaluate("""key=>{
          const C=DingersCareer,c=C.newCareer({seed:'auditdec0',style:'power'},Date.UTC(2026,11,17));
          C.autopilot(c,x=>x.level==='MLB' && C.next(x).k==='schedule' && x.season.played>=5);
          c.book=[{id:"one"},null,{id:"two"}]; c.scenes=[null];
          localStorage.setItem(key,JSON.stringify(c)); return JSON.stringify(c);
        }""", key)
        for _ in range(2):
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            assert page.evaluate("k=>localStorage.getItem(k+'.beforeRepair')",key)==raw
            assert page.evaluate("DingersCareerUI.car.book.map(x=>x.id)")[:2]==["one","two"]
            assert page.evaluate("DingersCareerUI.car.scenes.length") == 0

        page.evaluate("""key=>{
          const c=DingersCareerUI.car,C=DingersCareer,g=C.startGame(c),sc=C.moment(c,g),gs=DingersSim.newState(sc);
          gs.b=3; gs.s=2; c.live={sc,gs,log:[]}; c.pending=[]; c.scenes=[];
          localStorage.setItem('dingers.career.prefs',JSON.stringify({scenes:'short'}));
          localStorage.setItem(key,JSON.stringify(c))
        }""",key)
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        if page.is_visible('[data-a=play]'):
            page.click('[data-a=play]')
        page.click('[data-a=resume]')
        page.click('#coachGo')
        page.click('#pitchBtn')
        page.evaluate("""()=>{const c=__dg.cur; for(const t of ["releaseAt","endAt","resultAt"]) __dg.frame(c[t]+30)}""")
        page.wait_for_selector('#rDay:visible')
        for w,h in [(320,568),(740,360),(390,844)]:
            page.set_viewport_size({"width":w,"height":h})
            page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
            assert not any(page.is_visible(s) for s in ["#call","#booth","#abTag"])
            assert page.evaluate("""()=>['nextBtn','rSim','rHub'].every(id=>{
              const b=document.getElementById(id).getBoundingClientRect();
              return b.top>=0 && b.bottom<=innerHeight && b.left>=0 && b.right<=innerWidth;
            })""")
        page.click('#nextBtn')
        # Baserunning and defensive decisions still take priority over quick advance.
        if page.is_visible("[data-a=playPick]"):
            page.locator("[data-a=playPick]").last.click()
            page.click("[data-a=playOk]")
        page.wait_for_selector('#pitchBtn:visible')
        page.wait_for_timeout(300)
        assert not page.is_visible('#coachGo')
        assert page.evaluate('DingersCareerUI.car.game.pas.length')==1

        # Stage one identical homer on each side. Record effect requests even
        # with audio muted, including the delayed organ and second firework.
        for home in (False, True):
            page.evaluate("""([key,raw,home])=>{
              const C=DingersCareer,c=C.migrate(JSON.parse(raw)),g=C.startGame(c);
              g.home=home;
              const sc=C.moment(c,g);
              c.live={sc,gs:DingersSim.newState(sc),log:[]}; c.pending=[]; c.scenes=[];
              localStorage.setItem(key,JSON.stringify(c));
            }""",[key,raw,home])
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            if page.is_visible('[data-a=play]'):
                page.click('[data-a=play]')
            page.click('[data-a=resume]')
            page.click('#coachGo')
            page.evaluate("""()=>{
              window.effects=[];
              DingersSound.play=name=>effects.push(name);
              const rules=DingersCareer.rules, play=rules.play;
              rules.play=(...args)=>{
                const o=play(...args);
                Object.assign(o.res,{banner:"Home run",label:"Home run",kind:"HR",ev:108,
                  dist:435,la:30,spray:2,hit:true,runs:1,paEnd:true,contact:{x:0,z:.5}});
                o.gs.over=true;
                return o;
              };
            }""")
            page.click('#pitchBtn')
            page.evaluate("""()=>{const c=__dg.cur; for(const t of ["releaseAt","endAt","resultAt"]) __dg.frame(c[t]+30)}""")
            page.wait_for_timeout(1100)
            effects=set(page.evaluate("effects"))
            celebration={"boom","organ","roar"}
            if home:
                assert celebration <= effects, effects
            else:
                assert "groan" in effects and not effects.intersection(celebration), effects

        invite=page.evaluate("DingersPitching.derby.daily('2027-01-03')")
        for zone in ["Asia/Tokyo","America/Los_Angeles"]:
            tab=browser.new_page(timezone_id=zone)
            tab.on("pageerror",lambda e:errors.append(str(e)))
            tab.clock.set_fixed_time("2027-01-03T02:00:00Z")
            tab.goto(url+"&derby=12&dv=1&round="+invite)
            tab.wait_for_selector('#derbyDlg[open]')
            if zone=="America/Los_Angeles":
                assert not tab.is_visible('#matchDerby')
                assert "midnight" in tab.inner_text('#dkBeat')
                tab.goto(url)
                tab.clock.set_fixed_time("2027-01-03T08:01:00Z")
                tab.click('#derbyBtn')
            assert tab.is_visible('#matchDerby') and "12" in tab.inner_text('#dkBeat')
            # Refresh after unlocking but before the first swing. The URL
            # has been consumed and there is no held round to restore yet.
            tab.reload()
            tab.click('#derbyBtn')
            assert tab.is_visible('#matchDerby') and "12" in tab.inner_text('#dkBeat')
            tab.close()
        assert not errors,errors
        print("Passed save recovery, mobile results, next at-bat, home/road reactions and Derby invitations")
    finally:
        server.shutdown()
