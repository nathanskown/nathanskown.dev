/* Dingers sound: everything is synthesized with Web Audio (no files). Starts on the first tap; a mute button turns it off. */
(function (root) {
  "use strict";
  let ctx = null, master = null, crowd = null, crowdGain = null, on = true, noiseBuf = null, size = 1; // size: how big the crowd is (Career only; 1 everywhere else)
  let murmurGain = null, cheerGain = null, groanGain = null, bed = null;
  const LIMIT_TRIM = 0.73;
  // a moment on the page's clock (performance.now) as a moment on the audio clock, less the time sound takes to reach the
  // speaker, so it's heard when the picture shows it
  function audioTime(at) {
    const lag = Math.min(0.12, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));
    return ctx.currentTime + (at - performance.now()) / 1000 - lag;
  }
  function init() {
    if (ctx || !on) return;
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55;
    // a limiter on the whole mix: a homer's crack, the roar, the organ and the fireworks together used to pass full volume,
    // which a phone speaker turns into a crackle. Quiet moments pass through unchanged
    const lim = ctx.createDynamicsCompressor(), trim = ctx.createGain();
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    trim.gain.value = LIMIT_TRIM; // undo the limiter's built-in boost
    master.connect(lim).connect(trim).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = b * 6 + w * 0.15; }
    // the air of the park: a quiet low rumble under the voices (and the whole crowd until the voices are ready)
    crowd = ctx.createBufferSource(); crowd.buffer = noiseBuf; crowd.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.4;
    bed = ctx.createGain(); bed.gain.value = 0.05;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 1; crowdGain.connect(master);
    crowd.connect(lp).connect(bed).connect(crowdGain); crowd.start();
    murmurGain = ctx.createGain(); murmurGain.gain.value = 0; murmurGain.connect(crowdGain);
    cheerGain = ctx.createGain(); cheerGain.gain.value = 0; cheerGain.connect(master);
    groanGain = ctx.createGain(); groanGain.gain.value = 0; groanGain.connect(master);
    buildCrowd();
  }
  // ---- the crowd, made from voices ----
  // Thousands of people talking at once: each voice is a buzzing vocal cord (a sawtooth at a speaking pitch)
  // shaped by two vowel resonances that change every syllable, in bursts of words with pauses between,
  // spread left and right and blurred by the echo of the stands. Rendered once, off the main thread, into loops.
  const VOWELS = [[800, 1200], [500, 1850], [330, 2250], [520, 900], [350, 780], [660, 1700]];
  function stadiumEcho(oc, secs) { // a decaying cloud of noise: the sound bouncing around the bowl
    const n = Math.floor(oc.sampleRate * secs), ir = oc.createBuffer(2, n, oc.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 80 ? i / 80 : 1); }
    const cv = oc.createConvolver(); cv.buffer = ir; return cv;
  }
  function renderVoices(o) {
    const OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext; if (!OAC) return Promise.resolve(null);
    const sr = 22050, len = o.secs + 1, oc = new OAC(2, sr * len, sr);
    const dry = oc.createGain(), wet = oc.createGain(), echo = stadiumEcho(oc, 1.6), tone = oc.createBiquadFilter();
    tone.type = "lowpass"; tone.frequency.value = o.bright; // far away: the top end rolls off
    dry.gain.value = o.dry; wet.gain.value = 1 - o.dry; dry.connect(tone); wet.connect(echo).connect(tone); tone.connect(oc.destination);
    for (let v = 0; v < o.voices; v++) {
      const deep = Math.random() < 0.55, f0 = (deep ? 95 + Math.random() * 60 : 170 + Math.random() * 90) * o.pitch;
      const osc = oc.createOscillator(); osc.type = "sawtooth";
      const f1 = oc.createBiquadFilter(), f2 = oc.createBiquadFilter(); f1.type = f2.type = "bandpass"; f1.Q.value = 6; f2.Q.value = 9;
      const g2 = oc.createGain(); g2.gain.value = 0.5;
      const amp = oc.createGain(); amp.gain.value = 0;
      const pan = oc.createStereoPanner ? oc.createStereoPanner() : null;
      osc.connect(f1); osc.connect(f2); f2.connect(g2);
      const out = pan || amp; f1.connect(amp); g2.connect(amp);
      if (pan) { pan.pan.value = Math.random() * 1.8 - 0.9; amp.connect(pan); }
      out.connect(dry); out.connect(wet);
      const loud = (0.3 + Math.random() * 0.7) * o.level / Math.sqrt(o.voices);
      let t = Math.random() * 1.2;
      while (t < len) {
        if (o.held) { // a cheer or a groan: one long vowel, rising or falling
          const d = 0.8 + Math.random() * 1.6, [a, b2] = VOWELS[o.held[Math.floor(Math.random() * o.held.length)]];
          osc.frequency.setValueAtTime(f0, t); osc.frequency.linearRampToValueAtTime(f0 * o.slide, t + d);
          f1.frequency.setValueAtTime(a, t); f2.frequency.setValueAtTime(b2, t);
          amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(loud, t + 0.12); amp.gain.setValueAtTime(loud, t + d - 0.3); amp.gain.linearRampToValueAtTime(0, t + d);
          t += d + Math.random() * 0.15;
          continue;
        }
        const words = 2 + Math.floor(Math.random() * 7); // a phrase, then a breath
        for (let w = 0; w < words && t < len; w++) {
          const syl = 0.11 + Math.random() * 0.14, [a, b2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
          const p = f0 * (0.88 + Math.random() * 0.3);
          osc.frequency.setValueAtTime(p, t); osc.frequency.linearRampToValueAtTime(p * (0.93 + Math.random() * 0.1), t + syl);
          f1.frequency.setValueAtTime(a, t); f2.frequency.setValueAtTime(b2, t);
          const pk = loud * (0.6 + Math.random() * 0.4);
          amp.gain.setValueAtTime(0.0001, t); amp.gain.linearRampToValueAtTime(pk, t + 0.03); amp.gain.linearRampToValueAtTime(pk * 0.5, t + syl * 0.75); amp.gain.linearRampToValueAtTime(0.0001, t + syl);
          t += syl + (Math.random() < 0.25 ? 0.05 + Math.random() * 0.1 : 0.01);
        }
        t += 0.25 + Math.random() * 1.4;
      }
      osc.start(0); osc.stop(len);
    }
    return oc.startRendering().then((buf) => loopable(buf, sr));
  }
  function loopable(buf, sr) { // fold the last second over the first, so the loop has no seam
    const fade = sr, n = buf.length - fade, out = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const a = buf.getChannelData(c), o = out.getChannelData(c);
      for (let i = 0; i < n; i++) o[i] = a[i];
      for (let i = 0; i < fade; i++) { const k = i / fade; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); }
    }
    return out;
  }
  function loopInto(buf, gainNode) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(gainNode); s.start(0, Math.random() * buf.duration); }
  function buildCrowd() {
    renderVoices({ voices: 70, secs: 9, level: 1.6, pitch: 1, bright: 2400, dry: 0.35 }).then((b) => {
      if (!b) { bed.gain.value = 0.05; return; } // no offline audio: keep the old bed of noise
      loopInto(b, murmurGain); const t = ctx.currentTime;
      murmurGain.gain.setValueAtTime(0, t); murmurGain.gain.linearRampToValueAtTime(0.7, t + 1.5);
      bed.gain.setValueAtTime(0.05, t); bed.gain.linearRampToValueAtTime(0.025, t + 1.5);
      return renderVoices({ voices: 90, secs: 6, level: 2.2, pitch: 1.35, bright: 3200, dry: 0.45, held: [0, 5, 1], slide: 1.08 });
    }).then((b) => { if (b) loopInto(b, cheerGain);
      return renderVoices({ voices: 60, secs: 5, level: 1.6, pitch: 0.95, bright: 1600, dry: 0.4, held: [3, 4], slide: 0.82 });
    }).then((b) => { if (b) loopInto(b, groanGain); }).catch(() => {});
  }
  function noise(dur, f, q, gain, type, t0) {
    if (!ctx) return; const t = (t0 || ctx.currentTime);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1 + Math.random() * 0.2;
    const fl = ctx.createBiquadFilter(); fl.type = type || "bandpass"; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(f0, f1, dur, gain, type, t0) {
    if (!ctx) return; const t = t0 || ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function rise(g, level, attack, hold, secs, rest) { // a gain swells up and settles back to its resting level
    const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(level, t + attack); g.gain.setValueAtTime(level, t + attack + hold); g.gain.linearRampToValueAtTime(rest || 0, t + attack + hold + secs);
  }
  function swell(level, secs) { // the whole park: the chatter gets louder, a cheer rises over it
    if (!ctx) return;
    rise(crowdGain, size * (1 + level * 1.4), 0.25, 0.2, secs, size);
    rise(cheerGain, level * 3 * size, 0.35, secs * 0.3, secs);
  }
  // One far-off voice on a vowel or two, blurred: a vendor on the stairs, the announcer through the park's speakers
  function voice(words, f0, gain, bright, t0) {
    const osc = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), amp = ctx.createGain(), far = ctx.createBiquadFilter(), slap = ctx.createDelay(1), back = ctx.createGain();
    osc.type = "sawtooth"; f1.type = f2.type = "bandpass"; f1.Q.value = 6; f2.Q.value = 9; far.type = "lowpass"; far.frequency.value = bright;
    slap.delayTime.value = 0.19; back.gain.value = 0.45; amp.gain.value = 0;
    osc.connect(f1).connect(amp); osc.connect(f2).connect(amp); amp.connect(far); far.connect(master); far.connect(slap); slap.connect(back); back.connect(slap); back.connect(master);
    let t = t0;
    for (const [v, pitch, len, gap] of words) {
      osc.frequency.setValueAtTime(f0 * pitch, t); osc.frequency.linearRampToValueAtTime(f0 * pitch * 0.94, t + len);
      f1.frequency.setValueAtTime(VOWELS[v][0], t); f2.frequency.setValueAtTime(VOWELS[v][1], t);
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(gain, t + 0.04); amp.gain.setValueAtTime(gain, t + len * 0.7); amp.gain.linearRampToValueAtTime(0, t + len); t += len + gap;
    }
    osc.onended = () => setTimeout(() => { back.disconnect(); slap.disconnect(); far.disconnect(); }, 1500); // let the echo die away, then take it apart
    osc.start(t0); osc.stop(t + 0.05);
  }
  const SFX = {
    // Short, unpitched broadcast air sweep and the leather catch at the cut.
    transition() {
      const t=ctx.currentTime;
      noise(.19,640,.65,.042,"bandpass",t);
      noise(.16,1650,.85,.031,"bandpass",t+.045);
      noise(.08,235,.75,.074,"lowpass",t+.135);
    },
    dirt() {
      const t=ctx.currentTime;
      noise(.15,1730,.8,.035,"bandpass",t);
      noise(.085,630,1.4,.043,"bandpass",t+.04);
    },
    stands(scale=1) {
      const t=ctx.currentTime;
      for(let i=0;i<5;i++) noise(.27,780+i*118,.86,.025*scale,"bandpass",t+.055*i);
    },
    clap(k = 1) { // thousands of hands, never quite together
      const t = ctx.currentTime; for (let i = 0; i < 7; i++) noise(0.05 + Math.random() * 0.04, 1100 + Math.random() * 1500, 0.8, 0.075 * k * size, "bandpass", t + Math.random() * 0.055);
    },
    echo(k = 1) { const t = ctx.currentTime; noise(0.16, 900, 0.7, 0.13 * k, "bandpass", t + 0.3); noise(0.24, 600, 0.6, 0.06 * k, "bandpass", t + 0.52); }, // the crack coming back off the far seats
    vendor(i = 0) { voice([[[1, 1, .16, .05], [3, 1.26, .2, .03], [0, 1.12, .5, 0]], [[2, 1, .28, .06], [3, 1.2, .55, 0]], [[0, 1.1, .2, .04], [2, 1.3, .16, .03], [1, 1, .5, 0]]][i % 3], 150 + (i % 4) * 22, 0.16 * size, 1700, ctx.currentTime); },
    whistle() { const t = ctx.currentTime; tone(1900, 2900, 0.16, 0.022, "sine", t); tone(2900, 2050, 0.3, 0.022, "sine", t + 0.17); },
    announce(i = 0) { // "now batting": only the tune of it, as it sounds from the seats
      const w = []; for (let j = 0; j < 7; j++) w.push([(i * 3 + j * 2) % 6, [1, 1.06, .94, 1.12, 1, 1.18, .82][j], j > 4 ? .3 : .15, j === 3 ? .16 : .03]); voice(w, 112, 0.13, 1250, ctx.currentTime);
    },
    crack(o) { // the bat: rendered from the hit itself by crack.js (barrel, jam, off the end, foul, tip); the old synth if it's missing
      if (typeof o !== "object" || o === null) o = { kind: "play", ev: o ? 100 : 90, q: 0.8 };
      if (root.DingersCrack) return root.DingersCrack.play(ctx, master, o, o.when);
      if (o.kind !== "play") { noise(0.06, 2000, 1.5, 0.7); tone(700, 300, 0.08, 0.25, "triangle"); return; }
      noise(0.09, 2600, 1.2, 1.4); noise(0.05, 5200, 2, 0.8);
      tone(o.ev >= 98 ? 1150 : 900, 380, 0.12, 0.5, "triangle"); tone(240, 120, 0.18, 0.4, "sine");
    },
    foul() { SFX.crack({ kind: "foul", ev: 80, q: 0.6 }); },
    whoosh() { noise(0.22, 900, 0.7, 0.35, "bandpass"); },
    pop(mph) { if (root.DingersCrack) return root.DingersCrack.mitt(ctx, master, mph || 92); noise(0.07, 420, 1.4, 1.2); tone(160, 70, 0.09, 0.6, "sine"); }, // ball into the mitt
    release(mph = 92) {
      const speed = Math.max(.8, Math.min(1.15, mph/92));
      noise(.13/speed, 1450*speed, .95, .18*speed);
    },
    suspense() {
      rise(crowdGain, 1.55 * size, .7, .16, 1.3, size);
      rise(cheerGain, .48 * size, .72, .18, 1.2);
    },
    cleat() { noise(.055, 800+Math.random()*160, .85, .075);
      noise(.085,3300,.7,.022,"highpass",ctx.currentTime+.024); tone(127, 60, .075, .035, "triangle"); },
    seats(v=1) { noise(.05, 1500, 1.1, .16*v); tone(240, 120, .06, .07*v, "triangle"); }, // a home run coming down on something hard
    splash(v=1) { noise(.4, 900, .6, .16*v); },
    catchBall() { noise(.08, 660+Math.random()*65, 1.3, .26);
      noise(.042,1850,1.5,.08,"bandpass",ctx.currentTime+.012); tone(205, 85, .11, .1, "triangle"); },
    skid() { noise(.29, 2600, .6, .105, "bandpass");
      noise(.18,740,.9,.08,"bandpass",ctx.currentTime+.086); },
    click() { tone(1800, 1200, 0.03, 0.08, "square"); },
    roar(play) {
      const v = 0.9 + Math.random() * 0.22, w = 0.88 + Math.random() * 0.3; // no two cheers are the same size or length
      if (play === true) swell(0.7 * v, 3.5 * w);
      else if (play === "homer") swell(0.52 * v, 2.8 * w);
      else if (play === "extra") swell(0.42 * v, 2.2 * w);
      else swell(0.29 * v, 1.6 * w);
      if (!ctx || (play !== true && play !== "homer")) return;
      // on a big one, hands and a few fingers-in-the-mouth whistles come through the cheer, scattered
      const t = ctx.currentTime, n = play === true ? 3 : 1 + (Math.random() * 2 | 0);
      for (let i = 0; i < n; i++) { const a = t + 0.5 + Math.random() * 1.7, f = 1750 + Math.random() * 700; tone(f, f * 1.45, 0.15, 0.013 * size, "sine", a); tone(f * 1.45, f * 1.05, 0.26, 0.013 * size, "sine", a + 0.16); }
      for (let i = 0; i < 14; i++) noise(0.05, 1200 + Math.random() * 1700, 0.8, 0.028 * size * v, "bandpass", t + 0.6 + i * 0.11 + Math.random() * 0.09);
    },
    // "ohh". deep: the seats really thought it was gone, so it catches first, then falls away slowly
    groan(deep) { if (!ctx) return; if (deep) { rise(crowdGain, size * 0.55, 0.12, 0.35, 2.2, size); rise(groanGain, size * 1.25, 0.42, 0.45, 2.3); } else rise(groanGain, size * (0.75 + Math.random() * 0.3), 0.25, 0.2 + Math.random() * 0.2, 1.1 + Math.random() * 0.5); },
    // the batter's own song over the park's speakers (music.js), while he walks in. o: { secs, gain }
    walkup(name, o) { if (root.DingersMusic) root.DingersMusic.play(ctx, master, name, o); },
    organ() { // a little charge riff
      if (!ctx) return; const t = ctx.currentTime;
      [392, 523.25, 659.25, 783.99, 659.25, 783.99].forEach((f, i) => { tone(f, f, i === 5 ? 0.5 : 0.16, 0.12, "square", t + i * 0.16); tone(f / 2, f / 2, i === 5 ? 0.5 : 0.16, 0.08, "sawtooth", t + i * 0.16); });
    },
    ump() { tone(220, 180, 0.35, 0.18, "sawtooth"); tone(330, 240, 0.35, 0.1, "square"); },
    boom() { noise(0.9, 120, 0.7, 1.4, "lowpass"); noise(0.5, 3000, 0.5, 0.25); },
    swish() { noise(0.35, 1800, 0.6, 0.2, "highpass"); },
  };
  root.DingersSound = {
    unlock() { init(); if (ctx && ctx.state === "suspended") ctx.resume(); if (ctx && root.DingersCrack) root.DingersCrack.warm(ctx); }, // warm() only works once, in the background
    play(name, a) { if (!on || !ctx) return; try { SFX[name](a); } catch (e) { /* audio is optional */ } },
    // line up the crack for the moment the ball reaches the plate (at: performance.now time). Returns a handle with
    // started() and stop(), or null if there's no sound to play
    crackAt(o, at) { if (!on || !ctx || ctx.state !== "running" || !root.DingersCrack) return null; try { return SFX.crack(Object.assign({ when: audioTime(at) }, o)) || null; } catch (e) { return null; } },
    get on() { return on; },
    walkup(name, o) { if (on && ctx && root.DingersMusic) return root.DingersMusic.play(ctx, master, name, o); return Promise.resolve(null); },
    hush(secs) { if (root.DingersMusic) root.DingersMusic.stop(secs); },
    set(v) { on = !!v; if (!on && root.DingersMusic) root.DingersMusic.stop(0.05); if (ctx) { if (on) ctx.resume(); else ctx.suspend(); } else if (on) init(); },
    // Career's crowds: a few hundred in rookie ball, a packed house in October. Everything else plays at 1
    crowdSize(v) { size = Math.max(0.3, Math.min(1.4, Number(v) || 1)); if (ctx && crowdGain) { const t = ctx.currentTime; crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setTargetAtTime(size, t, 0.4); } },
    pause() { if (ctx && ctx.state === "running") ctx.suspend(); },
    resume() { if (ctx && on) ctx.resume(); },
  };
})(self);
