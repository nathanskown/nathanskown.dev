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
class GameHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.split("?")[0] == "/assets/highlights.js":
            return str(root.parents[1] / "assets" / "highlights.js")
        return super().translate_path(path)

with ThreadingHTTPServer(("127.0.0.1", 0), partial(GameHandler, directory=str(root))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        browser = pw.chromium.launch(executable_path=which("chromium"), args=["--enable-unsafe-swiftshader" if webgl else "--disable-webgl"])
        page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True, reduced_motion="reduce")
        errors = []
        page.set_default_timeout(150000 if webgl else 15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""if (!localStorage.getItem('dingers.v2'))
          localStorage.setItem('dingers.v2',JSON.stringify({team:'DGR',tutorialDone:true,sound:false}))""")
        page.goto(f"http://127.0.0.1:{server.server_port}/?{'' if webgl else 'flat&'}debug&step=1")
        # Queue two different taps before the first load resolves.
        page.evaluate("()=>{careerGuideBtn.click();careerSlotsBtn.click()}")
        page.wait_for_selector("#careerSlots[open]")
        assert not page.locator("#careerGuide[open],[aria-busy=true]#careerGuideBtn").count()
        page.keyboard.press("Escape")
        page.evaluate("()=>DingersCareerLoad()")
        if webgl:
            assert page.evaluate("!!__dg.stage")
        page.wait_for_selector("#home:not([hidden]) #careerBtn")
        page.click("#careerGuideBtn")
        for i in range(5):
            assert f"{i+1} / 5" in page.text_content("#guideStep")
            page.click("#guideNext")
        assert not page.is_visible("#careerGuide")
        page.click("#settingsBtn")
        page.set_viewport_size({"width":320,"height":568})
        assert page.evaluate("settingsDlg.scrollWidth<=settingsDlg.clientWidth+1")
        # the picture settings are open exactly when the 3D park is up, and the note agrees; menus are 16px so a phone doesn't zoom in
        for name in ("pregame","camera","replayView","graphics"):
            assert page.evaluate("id=>document.getElementById(id).disabled===!__dg.stage",name),name
            assert page.evaluate("id=>parseFloat(getComputedStyle(document.getElementById(id)).fontSize)>=16",name),name
        assert page.evaluate("graphicsNote.textContent.includes('2D field')===!__dg.stage")
        page.check("#shortReplay")
        assert page.is_disabled("#autoReplay") and not page.is_checked("#autoReplay")
        page.uncheck("#shortReplay")
        assert page.is_enabled("#autoReplay")
        page.set_viewport_size({"width":390,"height":844})
        page.select_option("#guide","bold")
        page.check("#steady")
        page.keyboard.press("Escape")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        assert page.evaluate("document.documentElement.dataset.guide==='bold'")
        page.click("#innBtn")
        page.click("#innPlay")
        page.wait_for_selector("#coachGo")
        page.click("#coachGo")
        # Ahead in the top of the 3rd with two outs and two strikes: a called third strike ends it without a last at-bat.
        page.evaluate("""()=>{
          Object.assign(__dg.game.gs,{inn:3,outs:2,us:9,them:0,s:2,b:0,line:{us:[4,5],them:[0,0,0]}});
          const ab={...__dg.cur.ab,inning:"B1",top:false};
          __dg.game.log.push({ab,inp:{action:"take"},pts:0,res:{kind:"KL",label:"Strike three",paEnd:true,runs:0}});
          __dg.game.log.push({ab:{...ab,inning:"B2"},inp:{action:"take"},pts:0,res:{kind:"KL",label:"Second strikeout",paEnd:true,runs:0}});
          const P=DingersPitching, release=P.release;
          P.release=(...a)=>{ const r=release(...a); Object.assign(r.pitch,{x:0,z:.5}); return r; };
          P.bat=()=>({action:"take"});
        }""")
        page.click("#pitchBtn")
        page.evaluate("""()=>{ const c=__dg.cur; for(const t of ["releaseAt","endAt","resultAt"]) __dg.frame(c[t]+30); }""")
        page.wait_for_selector("#day")
        assert "X" in page.inner_text("#dBox")
        before_drill=page.evaluate("JSON.stringify([__dg.game.gs,__dg.game.log])")
        page.click("#pitchReview summary")
        page.click("#pitchMap button")
        page.select_option("#labPick",index=0)
        for attempt in range(3):
            page.click("#labGo")
            page.click("#labGo")
        assert page.is_disabled("#labGo")
        page.click("#pitchLab form button")
        assert page.evaluate("JSON.stringify([__dg.game.gs,__dg.game.log])")==before_drill
        page.click("#pitchReview summary")
        with page.expect_download() as highlight:
            page.click("#savePlay")
        assert highlight.value.suggested_filename=="dingers-highlight.png"
        assert highlight.value.path().stat().st_size>10000
        page.click("#inningsBox summary")
        assert "Opponent pitching" in page.inner_text("#inningsBox")
        page.click("#inningsBox summary")
        assert "pitch" not in page.inner_text("#stars").lower()
        assert "Your pitching" in page.inner_text("#teamPitching")
        assert "Strike three" in page.inner_text("#reelLabel")
        assert page.is_hidden("#reelSlow")
        page.evaluate("""()=>{ const draw=DingersField.drawFilm; window.progs=[];
          DingersField.drawFilm=(...args)=>{progs.push(args[3]);return draw(...args)}; }""")
        page.locator("#dsClips button").nth(1).click()
        assert page.evaluate("progs.at(-1)===1")
        with page.expect_download() as result:
            page.click("#dsDownload")
        assert result.value.suggested_filename == "dingers-final.png"
        assert result.value.path().read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
        page.click("#reelAgain")
        before_rematch=page.evaluate("""()=>[__dg.game.key,__dg.game.sc.park,__dg.game.report.facts.opp]""")
        page.click("#runItBack")
        assert page.evaluate("""([key,park,opp])=>__dg.game.key!==key && __dg.game.sc.park===park &&
          DingersTeams.opponent('DGR',__dg.game.key).id===opp""",before_rematch)
        assert not page.evaluate("Object.keys(JSON.parse(localStorage['dingers.v2']).days).length")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        assert not page.locator("#playBtn,#yestBtn,#archivePlay,#cal").count()
        page.click("#statsBtn")
        assert "Wins" in page.inner_text("#statsGrid")
        page.keyboard.press("Escape")
        for width,height in [(320,568),(390,844),(568,320),(667,375),(740,360),(812,375),(844,390),(915,412),(768,1024),(1366,768)]:
            page.set_viewport_size({"width":width,"height":height})
            assert page.evaluate("home.scrollWidth<=home.clientWidth+1")
            assert page.evaluate("""()=>{const b=careerBtn.getBoundingClientRect(), p=careerBtn.closest('.dg-feature').getBoundingClientRect();
              return b.height>=44 && b.bottom<=p.bottom+1 && innBtn.getBoundingClientRect().top>=home.getBoundingClientRect().top-1}""")
        assert not page.evaluate("Object.keys(JSON.parse(localStorage['dingers.v2']).days).length")
        page.set_viewport_size({"width":320,"height":568})
        page.route("**/api/dingers/**",lambda r:r.fulfill(json=dict(today=[],week=[],month=[],all=[])))
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#derbyBtn")
        page.click("#dkPlay")
        page.wait_for_timeout(450)
        if page.is_visible("#coachGo"):
            page.click("#coachGo")
        page.evaluate("""()=>{const g=__dg.game;
          Object.assign(g.gs,{outs:9,hr:2,bestRun:1,far:410,score:3,feet:797});
          g.drives=[{angle:-32,feet:387,hr:true,gold:true,ev:103,la:26},{angle:5,feet:410,hr:true}];
        }""")
        page.click("#pitchBtn")
        page.evaluate("""()=>{const c=__dg.cur;
          __dg.frame(c.releaseAt+1);
          const key=new KeyboardEvent("keydown",{key:" ",bubbles:true});
          Object.defineProperty(key,"timeStamp",{value:c.releaseAt+1});
          document.dispatchEvent(key);
          __dg.frame(c.endAt+40);
          __dg.frame(c.resultAt+40);
        }""")
        page.wait_for_selector("#spray", timeout=150000 if webgl else 3000)
        assert "410 ft" in page.inner_text("#spray")
        assert "410 ft" in page.inner_text("#dsFeature")
        assert page.input_value(".dg-drive select")=="1"
        page.select_option(".dg-drive select","0")
        assert float(page.get_attribute("#spray svg circle:last-child","cx")) < 130
        assert "387 ft · Left field · 103 mph · 26°" in page.inner_text(".dg-drive b")
        assert not page.is_visible(".dg-drive .dg-cta")
        page.click(".dg-drive button[aria-pressed]")
        page.select_option(".dg-drive select","1")
        assert "410 ft" in page.get_attribute(".dg-drive canvas","aria-label")
        assert page.is_visible(".dg-drive button[aria-pressed=true]")
        with page.expect_download() as result:
            page.click("#dsDownload")
        assert result.value.suggested_filename == "dingers-derby.png"
        assert result.value.path().read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
        assert page.evaluate("JSON.parse(localStorage['dingers.v2']).derby.far===410")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#derbyBtn")
        page.click("#dkBook > details:first-child > summary")
        assert "410 ft" in page.locator("#dkBook .dg-nums").first.inner_text()
        page.select_option("#dkBook select:last-child","Custom")
        assert "No recorded rounds" in page.locator("#dkBook").inner_text()
        page.select_option("#dkBook select:last-child","Daily")
        assert page.locator(".dg-bars span").count()==1
        assert "played · best" in page.locator("#dkParks .is-got").first.inner_text().lower()
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#freeBtn")
        page.click('#training button[value="start"]')
        # the situation card opens once the walk-up ends, later on a busy machine; the buttons are only meant to be clear after it
        page.wait_for_selector("#coachGo",state="visible",timeout=15000)
        # held sideways, an opening card's button never covers its words, and every word is there without scrolling
        for w,h in ((568,320),(740,360),(844,390),(390,844)):
            page.set_viewport_size({"width":w,"height":h})
            page.wait_for_timeout(150)
            card = page.evaluate("""()=>{const b=document.getElementById('coachBody'),g=document.getElementById('coachGo').getBoundingClientRect(),c=document.getElementById('coach').getBoundingClientRect();
              return {over:b.getBoundingClientRect().bottom-g.top, cut:b.scrollHeight-b.clientHeight, off:c.bottom-innerHeight, tap:g.height}}""")
            assert card["over"]<=1 and card["cut"]<=2 and card["off"]<=0 and card["tap"]>=43.5,(w,h,card)
        page.click("#coachGo")
        page.wait_for_selector("#coachGo",state="hidden")
        for width,height in [(667,375),(812,375),(844,390),(932,430),(320,568),(390,844)]:
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(300)
            assert page.evaluate("""()=>{
              const a=sitHands.getBoundingClientRect(), b=abTag.getBoundingClientRect();
              return a.right<=b.left||a.bottom<=b.top||b.bottom<=a.top;
            }"""), (width,height)
            assert page.evaluate("""()=>[...document.querySelectorAll("button[data-sit],#pitchBtn")].every(b=>{
              const r=b.getBoundingClientRect(), x=r.x+r.width/2;
              return r.height>=40 && [6,r.height/2,r.height-6].every(y=>b.contains(document.elementFromPoint(x,r.y+y)));
            })"""), (width,height)
        page.reload()
        records="""()=>{const s=JSON.parse(localStorage['dingers.v2']);return [s.rounds,s.derby,s.days,s.innings,s.held]}"""
        before=page.evaluate(records)
        page.click("#freeBtn")
        page.select_option("#trainSit","zone")
        page.click('#training button[value="start"]')
        page.click("#coachGo")
        for i in range(10):
            page.evaluate("(i)=>Object.assign(__dg.cur.ab.pitch,{x:i%2?0:1.4,z:.5})",i)
            page.click("#pitchBtn")
            page.evaluate("""i=>{const c=__dg.cur;
              __dg.frame(c.releaseAt+1);
              if(i<2){
                const key=new KeyboardEvent("keydown",{key:" ",bubbles:true});
                Object.defineProperty(key,"timeStamp",{value:c.releaseAt+1});
                document.dispatchEvent(key);
              }
              __dg.frame(c.endAt+40);
              __dg.frame(c.resultAt+40);
            }""",i)
            page.wait_for_selector("#nextBtn")
            if i==9:
                assert "5/10" in page.inner_text("#rBanner")
                assert "Chased 1 of 5" in page.inner_text("#rNote")
            page.click("#nextBtn")
        page.wait_for_selector("#training")
        assert page.evaluate(records)==before
        # Career must never carry its player, progress or pitch state into Daily.
        page.goto(f"http://127.0.0.1:{server.server_port}/?{'' if webgl else 'flat&'}debug&step=1")
        page.evaluate("()=>DingersCareerLoad()")
        if webgl:
            assert page.evaluate("!!__dg.stage")
        # A split season needs weighted rates. No at-bats is different from no hits.
        assert page.evaluate("""()=>{
          const C=DingersCareer, p=DingersCareerPanes;
          const a={...C.blank(),g:1,pa:1,ab:1,h:1}, b={...C.blank(),g:1,pa:3,ab:3};
          const walk={...C.blank(),g:1,pa:1,bb:1};
          const car={seasons:[{year:2027,byLevel:{AA:a,AAA:b}}],
            season:{year:2028,byLevel:{MLB:walk}},career:C.add(C.add({...a},b),walk)};
          const view=(statYear,statLevel,statSource)=>{
            const d=document.createElement("div");
            d.innerHTML=p.stats(car,{sub:{},statYear,statLevel,statSource});
            return d;
          };
          car.seasons[0].bySource={AA:{featured:a},AAA:{between:b}};
          return view("","","featured").querySelector("tfoot").textContent.includes("1.000")
            && view("","","between").querySelector("tfoot").textContent.includes(".000")
            && view("2028","","featured").textContent.includes("1 older game")
            && view("2027","").querySelector("tfoot").textContent.includes(".250")
            && view("2028","MLB").querySelector("tbody").textContent.includes("——")
            && view("2027","MLB").textContent.includes("No games at this level")
            && view("","AAA").querySelectorAll("tbody tr").length===1;
        }""")
        daily = page.evaluate("localStorage.getItem('dingers.v2')")
        page.click("#careerBtn")
        def career(action):
            page.locator(f'#crBody [data-a="{action}"]').first.click()
        career("create")
        page.fill("#crName","Alex River")
        career("toLook")
        for profile in ("long","high","classic","broad"):
            choice=page.locator(f'[data-lk="look.profile"][data-v="{profile}"]')
            choice.click()
            assert choice.get_attribute("aria-pressed")=="true"
        career("toCollege")
        # The first saved game can fail in private browsing or at quota.
        page.evaluate("""() => {
          window.originalWrite=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v) {
            if(k==="dingers.career.v1") throw new DOMException("Full","QuotaExceededError");
            return originalWrite.call(this,k,v);
          };
        }""")
        career("college")
        career("sceneSkip")
        assert page.is_visible("#crSaveWarn")
        assert "Progress not saved" in page.inner_text("#crSaved")
        with page.expect_download() as emergency:
            page.click("#crEmergency")
        assert emergency.value.path().stat().st_size > 100
        page.evaluate("Storage.prototype.setItem=originalWrite;true")
        page.click("#crRetry")
        assert not page.is_visible("#crSaveWarn")
        assert page.evaluate("!!JSON.parse(localStorage['dingers.career.v1']).savedAt")
        assert page.evaluate("JSON.parse(localStorage['dingers.career.v1']).p.look.profile==='broad'")
        assert not page.is_visible("#home")
        page.click("#crTab-feed")
        assert page.locator(".cr-feed li").count() >= 2
        page.click("#crTab-home")
        page.get_by_text("Pin a career milestone",exact=True).first.click()
        page.click('button[data-a="focusGoal"][data-v="hr"]')
        assert page.evaluate("JSON.parse(localStorage['dingers.career.v1']).focusGoal.k==='hr'")
        assert page.locator(".cr-pinned progress").evaluate("el=>el.value===0 && el.max===10")
        page.click('button[data-a="focusGoal"]:not([data-v])')
        assert page.evaluate("!JSON.parse(localStorage['dingers.career.v1']).focusGoal")
        page.click('.cr-route button[data-v="A+"]')
        assert page.locator('[id="crStop-A+"]').is_visible()
        page.click('.cr-route button[data-v="COL"]')
        assert not page.locator('[id="crStop-A+"]').is_visible()
        assert "Current level" in page.inner_text("#crStop-COL")
        page.click('.cr-route button[data-v="COL"]')
        # A long college name must leave the primary button above the fixed tabs.
        page.set_viewport_size({"width":320,"height":568})
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))")
        assert page.evaluate("""() => {
          const h=crBody.querySelector('.cr-head h2'), title=h.textContent;
          h.textContent='Red Mesa State Roadrunners';
          crBody.scrollTop=0;
          const b=crBody.querySelector('[data-a="play"]'), r=b.getBoundingClientRect();
          const ok=r.bottom<=crBody.querySelector('.cr-tabs').getBoundingClientRect().top &&
            b.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-4));
          h.textContent=title;
          return ok;
        }""")
        page.set_viewport_size({"width":390,"height":844})
        career("skills")
        assert page.locator("#skillTree button").count()==6
        page.click('[data-sub="player"][data-v="profile"]')
        career("share")
        page.select_option("#crEdition","commit")
        assert "?career=1" in page.inner_text("#crBody")
        assert page.eval_on_selector(".cr-share-img","e=>e.naturalWidth===1080")
        front=page.get_attribute(".cr-share-img","src")
        career("flipCard")
        assert page.get_attribute(".cr-share-img","src")!=front
        assert "RBI" in page.get_attribute(".cr-share-img","alt")
        page.evaluate("""()=>{
          const ctx=CanvasRenderingContext2D.prototype;
          window.drawn=[]; window.originalText=ctx.fillText;
          ctx.fillText=function(t,...args){if(this.canvas.width===1080) drawn.push(String(t));return originalText.call(this,t,...args)};
        }""")
        career("maskCard")
        assert "Alex River" not in page.get_attribute(".cr-share-img","alt")
        career("flipCard")
        assert page.evaluate("""()=>drawn.includes("DINGERS PLAYER") && !drawn.some(t=>/alex river/i.test(t)) &&
          DingersCareerUI.car.p.name==="Alex River" """)
        page.evaluate("CanvasRenderingContext2D.prototype.fillText=originalText; true")
        career("maskCard")
        assert "Alex River" in page.get_attribute(".cr-share-img","alt")
        career("shareDone")
        page.click("#crTab-more")
        page.get_by_text("Share up to five years",exact=True).click()
        page.locator('input[name="timeline"]').first.check()
        career("timeline")
        assert page.locator(".cr-dl").get_attribute("download")=="dingers-timeline.png"
        original=page.get_attribute(".cr-share-img","src")
        career("maskCard")
        assert page.get_attribute(".cr-share-img","src")!=original
        assert "Alex River" not in page.inner_text("#crBody")
        career("editTimeline")
        assert page.locator('input[name="timeline"]:checked').count()==1
        career("timeline")
        assert "Dingers player" in page.inner_text("#crBody")
        career("shareDone")
        page.click("#crTab-player")
        page.click(".cr-open-kit")
        page.click('[data-lk="look.profile"][data-v="long"]')
        assert page.evaluate("DingersCareerUI.car.p.look.profile==='broad'")
        career("lookCancel")
        assert page.evaluate("DingersCareerUI.car.p.look.profile==='broad'")
        page.click(".cr-open-kit")
        page.click('[data-lk="look.profile"][data-v="high"]')
        career("lookDone")
        assert page.evaluate("JSON.parse(localStorage['dingers.career.v1']).p.look.profile==='high'")
        for width,height in [(320,568),(375,812),(740,360),(390,844)]:
            page.set_viewport_size({"width":width,"height":height})
            for tab in ("player","stats","feed","club","more","home"):
                page.click("#crTab-"+tab)
                assert page.eval_on_selector("#crBody","el=>el.scrollWidth<=el.clientWidth+1"), (width,tab)
            assert page.eval_on_selector(".cr-tabs","el=>el.scrollWidth<=el.clientWidth+1 && [...el.children].every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)"),(width,height)
            page.click("#crTab-club")
            page.click('[data-sub="club"][data-v="bank"]')
            assert page.eval_on_selector("#crBody","""el=>{
              el.scrollTop=el.scrollHeight;
              const tabs=el.querySelector(".cr-tabs").getBoundingClientRect();
              const last=el.querySelector(".cr-tx").getBoundingClientRect();
              // sideways phones stand the tabs down the left side; everything else has them along the bottom
              return innerWidth>innerHeight && innerHeight<=520 ? tabs.right<=last.left && tabs.bottom<=innerHeight && last.bottom<=innerHeight :
                Math.abs(tabs.bottom-innerHeight)<3 && last.bottom<=tabs.top;
            }"""), (width,height)
            page.click("#crTab-home")
        # Group related notes, persist read state and resolve a shared feed decision once.
        page.set_viewport_size({"width":320,"height":568})
        page.evaluate("""()=>{
          const c=DingersCareerUI.car,L=DingersCareerLife;
          L.rel(c,"agent",3,"Called after the game");
          L.rel(c,"ace",-2,"Exchanged words");
          L.rel(c,"agent",2,"Backed your decision");
          c.feed.unshift({id:"inbox-test",who:"@Test",kind:"fan",t:"One reply",likes:0,y:c.year,act:[["like","Like","Chemistry"]]});
        }""")
        page.click("#crTab-club")
        inbox='[data-sub="club"][data-v="inbox"]'
        page.click(inbox)
        agent='[data-a="person"][data-v="agent"]'
        assert page.locator(agent).count()==1 and "2 new" in page.text_content(agent)
        assert page.eval_on_selector("#crBody","el=>el.scrollWidth<=el.clientWidth+1")
        page.click(agent)
        assert "Called after the game" in page.text_content(".cr-profile")
        assert "Closer" in page.text_content(".cr-profile")
        career("personBack")
        assert "Read" in page.text_content(agent)
        assert page.evaluate("""()=>{
          const p=JSON.parse(localStorage['dingers.career.v1']).people;
          return !p.agent.notes.some(n=>n.unread) && p.ace.notes[0].unread;
        }""")
        reply='[data-a="feed"][data-id="inbox-test"]'
        page.click(reply)
        assert page.locator(reply).count()==0
        assert page.evaluate("""()=>{
          const c=DingersCareerUI.car;
          return c.feed.find(x=>x.id==="inbox-test").done==="like" &&
            !DingersCareerLife.feedAct(c,"inbox-test","like",DingersCareer.helpers(c));
        }""")
        page.set_viewport_size({"width":390,"height":844})
        page.click("#crTab-home")
        for action in ("play","hub","play","stepIn"):
            career(action)
        page.wait_for_function("__dg.game?.mode==='career'")
        # Simulate leaving on the result screen, before pressing Continue.
        page.evaluate("""() => {
          const g=__dg.game, rules=DingersCareer.rules;
          while(!g.gs.over) {
            const ab=rules.nextAB(g.sc,g.gs), inp={action:"take"};
            const o=rules.play(g.sc,g.gs,ab,inp);
            g.log.push({ab,inp,res:o.res}); g.gs=o.gs;
          }
          DingersCareerUI.pitched(g);
        }""")
        # Keep the original interrupted save intact while creating a second player.
        original = page.evaluate("localStorage['dingers.career.v1']")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerSlotsBtn")
        page.click('[data-slot="2"]')
        career("create")
        page.fill("#crName","Casey Lake")
        for action in ("toLook","toCollege","college","sceneSkip"):
            career(action)
        assert original == page.evaluate("localStorage['dingers.career.v1']")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        assert page.evaluate("DingersCareerUI.car.p.name==='Casey Lake'")
        page.click("#crTab-more")
        page.click('[data-sub="more"][data-v="set"]')
        career("slots")
        page.click('[data-slot="1"]')
        assert page.evaluate("DingersCareerUI.car.p.name==='Alex River' && DingersCareerUI.car.game.pas.length===1")
        assert page.evaluate("JSON.parse(localStorage['dingers.career.v1.2']).p.name==='Casey Lake'")
        first = page.evaluate("localStorage['dingers.career.v1']")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerSlotsBtn")
        page.click('[data-slot="2"]')
        page.click("#crTab-more")
        page.click('[data-sub="more"][data-v="set"]')
        page.once("dialog", lambda d: d.accept())
        career("wipe")
        assert page.evaluate("!localStorage['dingers.career.v1.2'] && JSON.parse(localStorage['dingers.career.bak.2']).p.name==='Casey Lake'")
        assert first == page.evaluate("localStorage['dingers.career.v1']")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerSlotsBtn")
        page.click('[data-slot="1"]')
        for attempt in range(2):
            page.reload()
            page.evaluate("()=>DingersCareerLoad()")
            page.click("#careerBtn")
            assert page.evaluate("DingersCareerUI.car.game.pas.length === 1 && !DingersCareerUI.car.live")
        assert daily == page.evaluate("localStorage.getItem('dingers.v2')")
        page.evaluate("""() => {
          const k="dingers.career.v1", c=JSON.parse(localStorage.getItem(k));
          localStorage.setItem(k+".checkpoint1",JSON.stringify(c));
          c.p.name="Older Player"; c.seed="different"; c.savedAt=Date.now()+3600000;
          localStorage.setItem("dingers.career.bak",JSON.stringify(c));
          localStorage.setItem("dingers.career.v1", "{broken");
        }""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        choices=page.locator('#crBody [data-a="recover"]')
        assert choices.count()>=2 and "Older Player" not in choices.first.inner_text()
        career("recover")
        assert page.evaluate("DingersCareerUI.car.p.name!=='Older Player'")
        assert page.evaluate("DingersCareerUI.car.game.pas.length === 1")
        page.evaluate("""()=>{
          const C=DingersCareer,c=C.newCareer({name:"Sky Test",seed:"choices",style:"power",num:24},Date.UTC(2026,11,17));
          C.autopilot(c,x=>C.next(x).k==="draft");
          c.scenes=[];localStorage.setItem("dingers.career.v1",JSON.stringify(c));
        }""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        career("draftPick")
        page.click("summary:has-text('Choose three finalists')")
        career("draftThree")
        assert "different clubs" in page.inner_text("#draftError")
        for i,club in enumerate(["SEA","KC","ARI"]):
            page.locator("[data-finalist]").nth(i).select_option(club)
        career("draftThree")
        assert page.evaluate("['SEA','KC','ARI'].includes(DingersCareerUI.car.club)")
        # Replaying a saved ceremony must never repeat the corresponding transaction.
        page.evaluate("""() => {
          const C=DingersCareer, c=C.newCareer({name:"Alex River",num:24,style:"power",seed:"night"},Date.UTC(2026,11,17));
          C.autopilot(c, x=>x.stage==="draft");
          C.drafted(c,"SEA");
          localStorage.setItem("dingers.career.v1",JSON.stringify(c));
        }""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        career("sceneNext")
        career("sceneNext")
        assert "Seattle" in page.locator(".cr-selection").text_content()
        career("sceneSkip")
        page.evaluate("""() => {
          const c=DingersCareerUI.car;
          DingersCareer.autopilot(c,x=>x.stage==="retired",{retireAt:35});
          for(const e of c.pending.slice()) DingersCareer.resolve(c,e.id,e.choices[0][0]); // the job after baseball
          c.scenes=[];
          localStorage.setItem("dingers.career.v1",JSON.stringify(c));
        }""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        page.click('[data-tab="more"]')
        page.click('[data-sub="case"][data-v="earned"]')
        assert page.locator('.cr-trophies .is-got').count()
        page.click('[data-sub="more"][data-v="book"]')
        before = page.evaluate("JSON.stringify(DingersCareerUI.car)")
        for reel in ("draft","retire"):
            page.click(f'[data-a="relive"][data-v="{reel}"]')
            if reel == "retire":
                assert page.locator(".cr-legacy dd").count() == 4
            career("sceneSkip")
            assert before == page.evaluate("JSON.stringify(DingersCareerUI.car)")
        page.evaluate("""()=>{const C=DingersCareer,c=C.newCareer({name:'Alex River',seed:'audit2',style:'balanced'},Date.UTC(2026,11,17));
          C.autopilot(c,x=>x.stage==='callup'); c.scenes=[];c.pending=[];c.offers=[];
          const g=C.startDebut(c),sc=C.moment(c,g);c.live={sc,gs:DingersSim.newState(sc),log:[]};
          localStorage.setItem('dingers.career.v1',JSON.stringify(c))}""")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#careerBtn")
        career("simLive")
        assert page.evaluate("DingersCareerUI.car.mlb.g===1 && !DingersCareerUI.car.game")
        page.reload()
        page.evaluate("()=>DingersCareerLoad()")
        page.click("#freeBtn")
        page.select_option("#trainPitch","SL")
        page.select_option("#trainSit","bases")
        page.click("#training [value=start]")
        page.wait_for_function("__dg.cur?.ab?.pitch?.t==='SL' && __dg.game.gs.runners.every(Boolean)")
        assert not errors, errors
        browser.close()
        print("Passed settings, innings, retired challenge isolation, Derby records and Career recovery")
    finally:
        server.shutdown()
