// Runs in <head> of the Markets and Sports landing pages, before anything paints.
(() => {
  const root = document.documentElement, sports = location.pathname.startsWith('/sports/');
  const main = sports ? '/sports/scores/' : '/finance/overview/';
  const go = to => location.replace(to + location.search + location.hash);
  // Links to one league, or to the follow list, were made when the scores lived at this address.
  if (sports && (new URLSearchParams(location.search).has('lg') || location.hash === '#follow')) return go(main);
  // A start page chosen in Markets settings still opens first for anyone arriving from outside Markets.
  if (!sports && !/\/finance\//.test(document.referrer)) {
    let home = '';
    try { home = JSON.parse(localStorage.getItem('nskn.fin.home')); } catch {}
    if (['digest','headlines','quote','ownership','earnings','macro'].includes(home)) return go('/finance/' + home + '/');
  }
  // Classic Terminal has no landing pages: it opens on the dashboard and the scores, as it always has.
  if (root.dataset.home === 'classic') go(main);
})();
