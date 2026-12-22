// Resolve before first paint. Shared links can override the saved preference.
(() => {
  const url = new URL(location.href);
  let saved;
  try { saved = localStorage.getItem('nskn.home'); } catch {}
  const requested = url.searchParams.get('theme') || saved;
  const panel = location.pathname==='/' && ['#digest', '#contact'].includes(url.hash);
  document.documentElement.dataset.home = panel || requested === 'classic'
    ? 'classic' : requested === 'dark' ? 'dark' : 'light';
})();
