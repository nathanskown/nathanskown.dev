/* Dingers: the crack of the bat (and the pop of the mitt), synthesized from how a wood bat actually rings.
   No sound files. Drop-in: load before sound.js; sound.js calls DingersCrack.play() when it's present.

   How a real wood bat sounds:
   - The ball is on the bat for under a millisecond, so contact is a very short, very bright click.
   - The bat then rings in its bending modes (about 170, 570, 1150 and 1900 Hz for a 34-inch maple bat). Hit on the
     sweet spot, the low modes barely move: you hear a short, high, dry CRACK. Hit off the barrel (in on the hands or
     off the end) the low modes ring hard: a dull THUD with a buzz, the "jam" sound.
   - The ball itself squashes and springs back: a short low thump.
   - In a ballpark the sound bounces off the backstop and dugouts within a few hundredths of a second, then comes back
     off the stands and the outfield a third of a second and more later: the slapback that makes a homer sound huge.

   Everything is worked out from the hit itself (exit speed, quality, launch angle), so a barrel and a jam never
   sound alike, and the same hit always makes the same sound. A set of them is made ahead of time (see "the ready-made set"). */
(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // a small seeded random source, so the same hit always sounds the same
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // one-pole filters, run in place
  function lowpass(x, sr, fc) { const a = Math.exp(-2 * Math.PI * fc / sr); let y = 0; for (let i = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; x[i] = y; } return x; }
  function highpass(x, sr, fc) { const a = Math.exp(-2 * Math.PI * fc / sr); let y = 0, px = 0; for (let i = 0; i < x.length; i++) { y = a * (y + x[i] - px); px = x[i]; x[i] = y; } return x; }

  // a small park reverb (four combs and two all-passes), for the diffuse tail of the stands
  function parkTail(x, sr, secs, damp) {
    const out = new Float32Array(x.length), combs = [0.0297, 0.0371, 0.0411, 0.0437].map((d) => Math.round(d * sr * 1.6));
    for (const n of combs) {
      const buf = new Float32Array(n), g = Math.pow(10, (-3 * n) / (sr * secs)); let idx = 0, lp = 0;
      for (let i = 0; i < x.length; i++) { const y = buf[idx]; lp = y * (1 - damp) + lp * damp; buf[idx] = x[i] + lp * g; out[i] += y * 0.25; if (++idx === n) idx = 0; }
    }
    for (const d of [0.005, 0.0017]) {
      const n = Math.round(d * sr), buf = new Float32Array(n), g = 0.6; let idx = 0;
      for (let i = 0; i < out.length; i++) { const b = buf[idx], y = -g * out[i] + b; buf[idx] = out[i] + g * y; out[i] = y; if (++idx === n) idx = 0; }
    }
    return out;
  }

  /* o: { ev (mph exit speed), q (0..1 contact quality), la (launch angle, degrees), kind ("play" | "foul" | "tip"),
          hr (true for a homer, for the biggest echo) }
     Returns [left, right] Float32Arrays at sample rate sr. */
  function render(sr, o) {
    o = o || {};
    const kind = o.kind || "play", ev = clamp(o.ev == null ? 92 : o.ev, 40, 120), q = clamp(o.q == null ? 0.75 : o.q, 0, 1);
    const la = o.la == null ? 15 : o.la;
    const r = rng(hashStr(`${kind}|${Math.round(ev)}|${Math.round(q * 20)}|${Math.round(la / 5)}`));
    // sweet: 1 on the barrel's sweet spot, 0 in on the hands or off the end
    const sweet = kind === "tip" ? 0.6 : clamp((q - 0.55) / 0.35, 0, 1);
    const loud = kind === "tip" ? 0.25 : clamp((ev - 50) / 60, 0.15, 1);
    const big = kind === "play" && (o.hr || (ev >= 100 && la >= 15 && la <= 40));
    const len = Math.round(sr * (big ? 1.6 : kind === "play" ? 0.9 : 0.5));
    const dry = new Float32Array(len);
    const add = (f, amp, decay, phase, start) => { // a damped sine: one ringing mode
      const s0 = Math.round((start || 0) * sr), w = 2 * Math.PI * f / sr, n = Math.min(len - s0, Math.round(decay * 7 * sr));
      for (let i = 0; i < n; i++) dry[s0 + i] += amp * Math.exp(-i / (decay * sr)) * Math.sin(w * i + (phase || 0));
    };

    // 1. contact: under a millisecond of very bright noise
    const click = new Float32Array(Math.round(sr * 0.004));
    for (let i = 0; i < click.length; i++) click[i] = (r() * 2 - 1) * Math.exp(-i / (sr * (0.00035 + 0.0003 * (1 - sweet))));
    highpass(click, sr, 1400 + 1400 * sweet);
    const clickAmp = (kind === "tip" ? 0.5 : 1.1) * (0.45 + 0.55 * sweet) * (0.6 + 0.4 * loud);
    for (let i = 0; i < click.length; i++) dry[i] += click[i] * clickAmp * 3;

    // 2. the crack: the bright crack of wood, strongest on a barrel
    const crackF = [2300, 3150, 4300].map((f) => f * (0.94 + 0.12 * r()) * (0.92 + 0.12 * sweet));
    crackF.forEach((f, k) => add(f, (0.95 - 0.2 * k) * (0.3 + 0.7 * sweet) * loud, 0.005 + 0.005 * sweet, r() * 6.28));

    // 3. the bat ringing in its bending modes: quiet on the sweet spot, loud and long when jammed or off the end
    const endOfBat = q < 0.55 && r() < 0.5; // off the end rings the second mode; in on the hands, the first
    const modes = [
      { f: 172, jam: endOfBat ? 0.35 : 0.9, sw: 0.03, d: 0.085 },
      { f: 575, jam: endOfBat ? 0.9 : 0.5, sw: 0.1, d: 0.055 },
      { f: 1160, jam: 0.18, sw: 0.32, d: 0.026 },
      { f: 1920, jam: 0.06, sw: 0.26, d: 0.016 },
    ];
    for (const m of modes) {
      const amp = (m.jam * (1 - sweet) + m.sw * sweet) * (0.5 + 0.5 * loud) * (kind === "tip" ? 0.4 : 1);
      add(m.f * (0.96 + 0.08 * r()), amp, m.d * (1.1 - 0.45 * sweet), r() * 6.28);
    }
    // a jam buzzes: the handle chatters against the hands
    if (sweet < 0.35 && kind !== "tip") for (let i = 0; i < Math.round(sr * 0.09); i++) dry[i] += (r() * 2 - 1) * 0.08 * (1 - sweet) * Math.exp(-i / (sr * 0.03)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 172 * 2 * i / sr));

    // 4. the ball squashing and springing back: a short low thump, harder the harder it's hit
    add(360 + 120 * sweet, (0.45 - 0.25 * sweet) * loud * (kind === "tip" ? 0.3 : 1), 0.005, 0);
    // and a felt punch under a hard hit
    if (kind === "play") add(82, 0.22 * loud * loud, 0.03, Math.PI / 2);

    // round the very top off and squeeze it a little, like a broadcast mic at the plate
    lowpass(dry, sr, 9000 + 5000 * sweet);
    let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(dry[i]));
    const drive = 1.7, norm = 1 / (pk || 1);
    for (let i = 0; i < len; i++) dry[i] = Math.tanh(drive * dry[i] * norm) / Math.tanh(drive);

    // 5. the ballpark: early bounces off the backstop and dugouts, the slapback off the stands, and a soft tail
    const L = new Float32Array(len), R = new Float32Array(len);
    for (let i = 0; i < len; i++) { L[i] = dry[i]; R[i] = dry[i]; }
    const lp = {}; // each tap's filtered copy of the dry hit, made once per cut-off rather than once per tap (much faster, same sound)
    const tap = (src, delay, gain, pan, fc) => {
      const s0 = Math.round(delay * sr), y = lp[fc] || (lp[fc] = lowpass(Float32Array.from(src), sr, fc));
      for (let i = 0; i + s0 < len; i++) { L[i + s0] += y[i] * gain * (1 - pan); R[i + s0] += y[i] * gain * (1 + pan); }
    };
    [[0.011, 0.22, -0.5], [0.017, 0.17, 0.6], [0.029, 0.12, -0.3], [0.043, 0.08, 0.4]].forEach(([d, g, p]) => tap(dry, d, g, p, 4500));
    if (kind !== "tip") {
      const echo = big ? 1 : kind === "play" ? 0.55 : 0.3;
      // slapback off the stands behind the plate and down the lines, then off the outfield seats; slightly smeared
      for (const [d, g, p] of [[0.31, 0.2, -0.35], [0.325, 0.12, 0.3], [0.62, 0.11, 0.4], [0.64, 0.07, -0.4], [0.95, 0.045, 0]])
        if (d < len / sr) tap(dry, d + r() * 0.01, g * echo * (0.6 + 0.4 * loud), p, 1800);
      const tail = parkTail(dry, sr, big ? 1.8 : 1.1, 0.45);
      for (let i = 0; i < len; i++) { L[i] += tail[i] * 0.22 * echo; R[i] += (i > 7 ? tail[i - 7] : 0) * 0.22 * echo; }
    }
    // overall level: a barrelled 110 mph hit is the loudest thing in the game; a foul tip is a tick
    const level = (kind === "tip" ? 0.35 : kind === "foul" ? 0.7 : 1) * (0.45 + 0.55 * loud);
    let m = 0; for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
    const k = (0.95 / (m || 1)) * level;
    // a 3 ms fade at the very end, so the buffer never clicks off
    const fade = Math.round(sr * 0.003);
    for (let i = 0; i < len; i++) { const f = i > len - fade ? (len - i) / fade : 1; L[i] *= k * f; R[i] *= k * f; }
    return [L, R];
  }

  /* the ball into the catcher's mitt: a leather slap over a low thump (o.mph: the pitch speed) */
  function renderMitt(sr, o) {
    const mph = clamp((o && o.mph) || 92, 70, 102), len = Math.round(sr * 0.35), x = new Float32Array(len), r = rng(hashStr(`mitt|${Math.round(mph)}`));
    const hard = (mph - 70) / 32;
    for (let i = 0; i < Math.round(sr * 0.03); i++) x[i] += (r() * 2 - 1) * Math.exp(-i / (sr * (0.004 + 0.002 * (1 - hard))));
    lowpass(highpass(x, sr, 500), sr, 2600 + 1400 * hard);
    for (let i = 0; i < len; i++) x[i] = x[i] * 1.2 + 0.9 * Math.exp(-i / (sr * 0.018)) * Math.sin(2 * Math.PI * (120 + 40 * hard) * i / sr);
    const L = Float32Array.from(x), R = Float32Array.from(x);
    [[0.012, 0.2], [0.027, 0.12]].forEach(([d, g]) => { const s0 = Math.round(d * sr); for (let i = 0; i + s0 < len; i++) { L[i + s0] += x[i] * g; R[i + s0] += x[i] * g * 0.8; } });
    let m = 0; for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
    const k = (0.6 + 0.3 * hard) / (m || 1);
    for (let i = 0; i < len; i++) { L[i] *= k; R[i] *= k; }
    return [L, R];
  }

  // ---- in the browser: render once per kind of hit, cache, play ----
  const cache = new Map();
  function keyOf(o) { return `${o.kind || "play"}|${Math.round((o.ev == null ? 92 : o.ev) / 4)}|${Math.round((o.q == null ? 0.75 : o.q) * 10)}|${Math.round((o.la == null ? 15 : o.la) / 10)}|${o.hr ? 1 : 0}`; }
  function toBuffer(ctx, ch) { const b = ctx.createBuffer(2, ch[0].length, ctx.sampleRate); b.copyToChannel ? (b.copyToChannel(ch[0], 0), b.copyToChannel(ch[1], 1)) : (b.getChannelData(0).set(ch[0]), b.getChannelData(1).set(ch[1])); return b; }
  function buffer(ctx, o) {
    const k = keyOf(o); let b = cache.get(k);
    if (!b) { b = toBuffer(ctx, render(ctx.sampleRate, o)); if (cache.size > 40) cache.delete(cache.keys().next().value); cache.set(k, b); }
    return b;
  }
  // plays a buffer at `when` on the audio clock (now if it's missing or past). Returns a handle, so a sound that's been
  // lined up can be called off
  function playBuf(ctx, dest, b, gain, when) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = 0.985 + Math.random() * 0.03; g.gain.value = gain;
    const t = Math.max(when || 0, ctx.currentTime);
    s.connect(g).connect(dest); s.start(t);
    return { when: t, started: () => ctx.currentTime >= t, stop() { try { s.stop(); } catch (e) { /* already over */ } g.disconnect(); } };
  }

  /* ---- the ready-made set ----
     Rendering a crack takes 5 to 20 ms on a laptop and several times that on a phone, and half of all good swings are
     tapped as the ball arrives, so there is no time to render then. Instead a set covering the range of real hits is
     rendered beforehand in a background worker (this same file), and each hit plays its nearest match, with the volume
     set for its own exit speed. A hit far from all of them still gets its own render. */
  const PLAYS = [[62, 0.57], [68, 0.57], [73, 0.57], [76, 0.64], [81, 0.62], [81, 0.7], [86, 0.72], [89, 0.78], [93, 0.82], [93, 0.88], [98, 0.88], [99, 0.95], [104, 0.93], [109, 0.96]];
  const SET = PLAYS.map(([ev, q]) => ({ kind: "play", ev, q, la: 10 }))
    .concat([[97, 0.88], [102, 0.91], [105, 0.95], [110, 0.97]].map(([ev, q]) => ({ kind: "play", ev, q, la: 26, hr: true })),
      [[82, 0.5], [87, 0.68], [92, 0.88]].map(([ev, q]) => ({ kind: "foul", ev, q, la: 15 })), [[78, 0.32], [82, 0.48]].map(([ev, q]) => ({ kind: "tip", ev, q, la: 15 })));
  const MITTS = [78, 81, 84, 87, 90, 93, 96, 99];
  const ready = [], mitts = []; // { o, b }
  let started = false;
  const isBig = (o) => (o.kind || "play") === "play" && !!(o.hr || (o.ev >= 100 && o.la >= 15 && o.la <= 40)); // as in render()
  const loudness = (ev) => 0.45 + 0.55 * clamp((ev - 50) / 60, 0.15, 1);
  function nearest(o) {
    const kind = o.kind || "play", big = isBig(o), ev = o.ev == null ? 92 : o.ev, q = o.q == null ? 0.75 : o.q; let best = null, d = 1e9;
    for (const r of ready) {
      if (r.o.kind !== kind || isBig(r.o) !== big) continue;
      const de = Math.abs(r.o.ev - ev), dq = Math.abs(r.o.q - q), x = de / 6 + dq / 0.1;
      if (kind !== "tip" && (de > 9 || dq > 0.15)) continue; // a tip is a tick whatever its numbers
      if (x < d) { d = x; best = r; }
    }
    return best && { b: best.b, gain: kind === "tip" ? 1 : loudness(ev) / loudness(best.o.ev) };
  }
  // prepare the set (call after the audio unlocks). Without workers, one at a time in the page's idle moments
  const SRC = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
  function warm(ctx) {
    if (started) return; started = true;
    const take = (i, ch) => { const b = toBuffer(ctx, ch); if (i < SET.length) ready.push({ o: SET[i], b }); else mitts.push({ mph: MITTS[i - SET.length], b }); };
    const all = SET.length + MITTS.length; let next = 0, slow = false;
    const idle = root.requestIdleCallback ? (f) => root.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 120);
    const onPage = () => { if (slow) return; slow = true; const step = () => { if (next >= all) return; const i = next++; take(i, one(ctx.sampleRate, i)); idle(step); }; idle(step); };
    try {
      const w = new Worker(SRC);
      w.onmessage = (e) => { if (slow) return; next = e.data.i + 1; take(e.data.i, [e.data.l, e.data.r]); if (next >= all) w.terminate(); };
      w.onerror = () => { w.terminate(); onPage(); };
      w.postMessage({ sr: ctx.sampleRate });
    } catch (e) { onPage(); }
  }
  const one = (sr, i) => (i < SET.length ? render(sr, SET[i]) : renderMitt(sr, { mph: MITTS[i - SET.length] }));
  if (typeof WorkerGlobalScope !== "undefined" && root instanceof WorkerGlobalScope) { // this file running as the worker
    root.onmessage = (e) => { for (let i = 0; i < SET.length + MITTS.length; i++) { const [l, r] = one(e.data.sr, i); root.postMessage({ i, l, r }, [l.buffer, r.buffer]); } };
    return;
  }

  const api = {
    render, renderMitt, warm, readyCount: () => ready.length + mitts.length,
    play(ctx, dest, o, when) { if (!ctx) return null; o = o || {}; const n = cache.has(keyOf(o)) ? null : nearest(o); return playBuf(ctx, dest, n ? n.b : buffer(ctx, o), 1.25 * (n ? n.gain : 1), when); },
    mitt(ctx, dest, mph, when) {
      if (!ctx) return null; mph = mph || 92;
      const n = mitts.slice().sort((a, b) => Math.abs(a.mph - mph) - Math.abs(b.mph - mph))[0]; if (n && Math.abs(n.mph - mph) <= 4) return playBuf(ctx, dest, n.b, 1, when);
      const k = `mitt|${Math.round(mph)}`; let b = cache.get(k); if (!b) { b = toBuffer(ctx, renderMitt(ctx.sampleRate, { mph })); cache.set(k, b); } return playBuf(ctx, dest, b, 1, when);
    },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCrack = api;
})(typeof self !== "undefined" ? self : this);
