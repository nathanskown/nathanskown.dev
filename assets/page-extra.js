// Interactive extras for the generated pages (Light and Dark only).
// The page runtime owns its own markup, so each extra lives in a shadow root inside a <div data-extra="…">.
window.enhancePage = function (Component) {
  for (const method of ['componentDidMount', 'componentDidUpdate']) {
    const old = Component.prototype[method];
    Component.prototype[method] = function (...args) {
      old?.apply(this, args);
      if (window.pageExtra) try { window.pageExtra(this); } catch (error) { console.error(error); }
    };
  }
};
window.Extra = (() => {
  const base = `<style>
:host{display:block;min-width:0;font:450 var(--fs,15px)/1.5 var(--sans,Arial,sans-serif);color:var(--ink);--mid:color-mix(in srgb,var(--accent) 50%,var(--paper))}
*{box-sizing:border-box}h2,h3,h4,p{margin:0}h2,h3{font-size:20px;line-height:1.25;letter-spacing:-.025em}h4{font-size:var(--fs-md,15px)}
button,select{min-height:44px;font:inherit;color:inherit;background:var(--sheet);border:1px solid var(--edge)}
button{cursor:pointer;padding:0 16px;border-radius:999px;font-weight:600}select{border-radius:8px;padding:0 12px;font-size:16px;max-width:100%}
@supports (-webkit-touch-callout:none){select{-webkit-appearance:none;appearance:none;padding-right:36px!important;background:var(--sheet) no-repeat right 12px center/12px url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23808890' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 9l7 7 7-7'/%3E%3C/svg%3E")}}
button:hover:enabled{color:var(--accent);background:var(--wash)}button[aria-pressed=true]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
button:disabled{opacity:.55;cursor:default}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button.go{background:var(--ink);color:var(--paper);border-color:var(--ink)}button.go:hover{background:var(--accent);color:var(--paper)}
summary{cursor:pointer;font-weight:650;min-height:44px;display:flex;align-items:center;gap:8px;list-style:none}summary::-webkit-details-marker{display:none}
summary:after{content:'+' / '';margin-left:auto;font-size:22px;color:var(--accent)}details[open]>summary:after{content:'−' / ''}
a{color:var(--accent)}[hidden]{display:none!important}.sub{color:var(--sub);font-size:var(--fs-sm,13px)}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.set{display:flex;gap:8px;flex-wrap:wrap}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.up{color:var(--up)}.dn{color:var(--dn)}.num{font-variant-numeric:tabular-nums}
</style>`;
  function root(host, key, template) {
    if (!host || host.extraKey === key) return null;
    host.extraKey = key;
    const r = host.shadowRoot || host.attachShadow({ mode: 'open' });
    r.innerHTML = base + template;
    return r;
  }
  function clear(host) { if (host?.shadowRoot && host.extraKey) { host.shadowRoot.innerHTML = ''; host.extraKey = ''; } }
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = c => c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  // a team color dark enough for white lettering on it (4.5:1)
  function paint(hex) {
    let c = rgb(String(hex || '').replace('#', '').padEnd(6, '0'));
    if (c.some(isNaN)) c = [24, 67, 76];
    while (1.05 / (lum(c) + .05) < 4.6) c = c.map(v => Math.floor(v * .94));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  const apart = (a, b) => rgb(a.slice(1)).reduce((s, v, i) => s + Math.abs(v - rgb(b.slice(1))[i]), 0);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!window.NSKN?.motion?.paused();
  // Remember how a long list was left (what was open, where the page was), so Back returns to the same place.
  const spot = {
    get: name => (history.state?.nsknSpot || {})[name],
    set(name, value) { history.replaceState({ ...history.state, nsknSpot: { ...history.state?.nsknSpot, [name]: value } }, ''); },
    hold(name) { addEventListener('pagehide', () => spot.set(name + 'Y', Math.round(scrollY))); },
    back(name) { const y = spot.get(name + 'Y'); if (y > 0 && performance.getEntriesByType('navigation')[0]?.type !== 'navigate') requestAnimationFrame(() => requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' }))); }
  };
  return { root, clear, esc, paint, apart, calm, spot };
})();
window.extraRoot = window.Extra.root;
