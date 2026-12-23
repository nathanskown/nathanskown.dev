// Playoff scenario lab (Playoff odds, NFL): decide one remaining game and see the division race move.
window.pageExtra = c => {
  const L = c.lab, host = document.querySelector('[data-extra=lab]');
  if (!host) return;
  if (!L || L.lg !== 'nfl' || !L.m?.odds || !L.index) return Extra.clear(host);
  const all = L.index.leagues.nfl.slice().sort((a, b) => a.name.localeCompare(b.name)), odds = L.m.odds;
  const root = Extra.root(host, 'lab:' + L.m.season, `<style>
  details{border-bottom:1px solid var(--edge);margin-bottom:16px;padding-bottom:4px}.body{padding:4px 0 20px}
  .pick{display:grid;grid-template-columns:1fr 1.4fr auto;gap:12px;align-items:end}.pick label{display:grid;gap:4px;min-width:0}.pick select{width:100%}
  .out{display:grid;grid-template-columns:minmax(180px,1fr) 1.7fr;gap:32px;align-items:center;margin:20px 0 12px}
  .big{font-size:clamp(44px,5vw,60px);line-height:1.1;letter-spacing:-.05em;font-weight:650}
  .bar{display:grid;grid-template-columns:44px 1fr 60px;gap:10px;align-items:center;margin-top:12px}.bar>:last-child{text-align:right;font-weight:650}
  .track{height:14px;border-radius:8px;background:var(--hair);position:relative}.track i{display:block;height:100%;border-radius:8px;background:var(--mid);transition:width .5s}
  .bar.me b,.bar.me>:last-child{color:var(--accent)}.bar.me i{background:var(--accent)}
  .track:after{content:'' / '';position:absolute;left:var(--base);top:-4px;width:2px;height:22px;background:var(--ink);box-shadow:0 0 0 1px var(--paper)}
  @media(prefers-reduced-motion:reduce){.track i{transition:none}}
  @media(max-width:760px){.pick{grid-template-columns:1fr}.out{grid-template-columns:1fr;gap:12px;margin-top:16px}}</style>
  <details><summary>Playoff scenario lab: what if one game goes the other way?</summary><div class="body">
  <div class="pick"><label><span class="sub">Team</span><select id="team"></select></label><label><span class="sub">Remaining game</span><select id="game"></select></label>
  <div class="set" role="group" aria-label="Result"><button id="win" aria-pressed="false">Win</button><button id="loss" aria-pressed="false">Loss</button><button id="reset">Reset</button></div></div>
  <p id="msg" class="sub" role="status" style="margin-top:12px"></p>
  <div id="view" hidden><div class="out"><div aria-live="polite"><div class="sub" id="what"></div><div class="big num" id="big"></div><b id="diff"></b></div><div><div class="row sub"><span id="race"></span><span>│ before the result</span></div><div id="bars"></div></div></div>
  <p class="sub" id="note"></p></div></div></details>`);
  if (!root) return;
  const $ = s => root.querySelector(s), box = $('details');
  let race, base, id, ask = 0, result = null;
  for (const t of all) $('#team').add(new Option(t.name, t.id));
  // open on a team the visitor follows, or else on the closest division race
  const mine = SD.follows().find(f => f.lg === 'nfl' && odds[f.id]);
  const near = x => Math.abs((odds[x.id]?.div ?? 0) - .5);
  id = mine ? String(mine.id) : all.slice().sort((a, b) => near(a) - near(b))[0].id;
  $('#team').value = id;
  const name = k => all.find(t => t.id === k);
  async function choose() {
    const mark = ++ask, g = NFLRace.group(L.index, id);
    $('#view').hidden = true; $('#game').replaceChildren(); buttons(true); $('#msg').textContent = 'Loading the four schedules…';
    try {
      const games = await NFLRace.load(g.teams, L.m.season);
      if (mark !== ask) return;
      race = NFLRace.build(g.teams, games, L.m);
    } catch { if (mark === ask) $('#msg').textContent = 'The schedule feed did not respond. Choose a team to try again.'; return; }
    const own = race.left.map((x, i) => ({ x, i })).filter(({ x }) => x.h === id || x.a === id);
    if (!own.length || !race.ok) { $('#msg').textContent = own.length ? 'These games cannot be projected right now.' : name(id).short + ' has no regular-season games left.'; return; }
    base = NFLRace.chances(race);
    $('#msg').textContent = '';
    for (const { x, i } of own) $('#game').add(new Option((x.h === id ? 'vs. ' + x.aAbbr : 'at ' + x.hAbbr) + ' · ' + NFLRace.when(x), i));
    $('#race').textContent = g.name + ', chance to win the division';
    $('#bars').innerHTML = race.ids.map(k => `<div class="bar${k === id ? ' me' : ''}" data-k="${k}" style="--base:${100 * base[k]}%"><b>${Extra.esc(name(k).abbr)}</b><div class="track"><i></i></div><span class="num"></span></div>`).join('');
    $('#note').textContent = 'Counts every way the ' + race.left.length + ' remaining ' + (race.left.length === 1 ? 'game' : 'games') + ' in this division can finish, using the house win chance for each and sharing ties for first equally. The table below comes from a fuller simulation with NFL tiebreakers and ratings that move, and has the ' + name(id).short + ' at ' + NFLRace.pct(odds[id]?.div ?? 0) + '.';
    buttons(false); $('#view').hidden = false; result = null; draw();
  }
  function buttons(off) { for (const b of ['#win', '#loss', '#reset']) $(b).disabled = off; }
  function draw() {
    const j = +$('#game').value, g = race.left[j], home = g.h === id, now = result === null ? base : NFLRace.chances(race, j, result === home);
    const d = 100 * (now[id] - base[id]), t = name(id);
    $('#win').setAttribute('aria-pressed', result === true); $('#loss').setAttribute('aria-pressed', result === false); $('#reset').disabled = result === null;
    $('#what').textContent = result === null ? t.short + ' division chances today' : t.short + (result ? ' beat ' : ' lose to ') + (home ? g.aAbbr : g.hAbbr);
    $('#big').textContent = NFLRace.pct(now[id]);
    $('#diff').textContent = result === null ? 'Choose a win or a loss' : Math.abs(d) < .05 ? 'No change' : (d > 0 ? '↑ Up ' : '↓ Down ') + Math.abs(d).toFixed(1) + ' points from ' + NFLRace.pct(base[id]);
    $('#diff').className = result === null || Math.abs(d) < .05 ? 'sub' : d > 0 ? 'up' : 'dn';
    root.querySelectorAll('.bar').forEach(b => { const v = now[b.dataset.k]; b.querySelector('i').style.width = 100 * v + '%'; b.lastElementChild.textContent = NFLRace.pct(v); });
  }
  $('#team').onchange = e => { id = e.target.value; choose(); };
  $('#game').onchange = () => { result = null; draw(); };
  $('#win').onclick = () => { result = true; draw(); }; $('#loss').onclick = () => { result = false; draw(); }; $('#reset').onclick = () => { result = null; draw(); };
  let started = false;
  const start = () => { if (box.open && !started) { started = true; choose(); } };
  box.addEventListener('toggle', start);
  if (innerWidth > 760) { box.open = true; start(); }
};
