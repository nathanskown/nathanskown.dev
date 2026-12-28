/* Sources and credits for Games. */
(function () {
  "use strict";

  const ABOUT =
    "<p><b>About.</b> The Games section is a free personal project. It has no ads, no paid features and no accounts. " +
    "Your personal bests stay in your own browser. If you choose to post a daily score to the leaderboard, the name you type " +
    "and your score are stored on Cloudflare and shown publicly (use any name you like, not your real one if you prefer); your " +
    "connection address is kept only as a one-way hash for about a day to limit spam. Cloudflare Web Analytics also measures page views and load times.</p>";

  const OWNERSHIP =
    "<p><b>Ownership.</b> Song titles, artist names, artwork and trademarks belong to their respective owners. " +
    "Deezer, Last.fm and MusicBrainz names and logos belong to them. This site is not affiliated with, sponsored by " +
    "or endorsed by Deezer, Last.fm, MusicBrainz or any artist, label or publisher.</p>";

  const REMOVE =
    "<p><b>Want something removed?</b> If you are an artist, label or rights holder and would like a song or artist " +
    "taken out, open an issue on <a href='https://github.com/nathanskown/nathanskown.dev/issues'>GitHub</a> and it will be removed promptly.</p>";

  const AUDIO =
    "<p><b>Audio.</b> Song previews are 30-second clips streamed directly from Deezer's servers. " +
    "Streaming is for private, personal listening only. Clips are never downloaded, copied or stored on this site, " +
    "and every revealed song links back to Deezer.</p>";

  const DATA =
    '<p><b>Data.</b> Artist, track, genre-tag and ranking data comes from Last.fm. Release dates and countries come ' +
    "from MusicBrainz. Each revealed artist links back to its Last.fm page.</p>";

  const BADGES = {
    track: '<a class="badge" href="https://www.deezer.com" target="_blank" rel="noopener">Audio previews: Deezer</a>',
    artist: '<a class="badge" href="https://www.last.fm" target="_blank" rel="noopener">Data: Last.fm</a>',
    hub:
      '<a class="badge" href="https://www.deezer.com" target="_blank" rel="noopener">Audio previews: Deezer</a>' +
      '<a class="badge" href="https://www.last.fm" target="_blank" rel="noopener">Data: Last.fm</a>'
  };

  function build(kind) {
    let body = ABOUT;
    if (kind === "track" || kind === "hub") body += AUDIO;
    if (kind === "artist" || kind === "hub") body += DATA;
    body += OWNERSHIP + REMOVE;
    const live = (window.MUSIC_CONFIG || {}).MODE === "live";
    return (
      "<details open><summary>SOURCES &amp; CREDITS</summary>" + body +
      '<div class="credit">' + BADGES[kind] + "" + "</div>" +
      "</details>"
    );
  }

  MX.renderCredits = function (id, kind) {
    const el = MX.$(id);
    if (!el) return;
    el.className = "panel credits";
    el.innerHTML = build(kind);
  };

  MX.renderFooter = function (id) {
    const el = MX.$(id);
    if (!el) return;
    const live = (window.MUSIC_CONFIG || {}).MODE === "live";
    el.className = "mx-status";
    el.innerHTML =
      (live ? "" : "<span>GAMES &middot; MOCK DATA</span>") +
      '<span><a href="/">&larr; Home</a> &middot; <a href="/music/">Games</a> &middot; <a href="/career/#contact">Contact</a></span>' +
      "<span>&copy; 2026 NATHAN SKOWN</span>";
    if (MX.tape) MX.tape();
  };
})();
