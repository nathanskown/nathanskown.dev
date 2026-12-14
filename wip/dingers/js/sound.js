/* Dingers sound: everything is synthesized with Web Audio (no files). Starts on the first tap; a mute button turns it off. */
(function (root) {
  "use strict";
  let ctx = null, master = null, crowd = null, crowdGain = null, on = true, noiseBuf = null;
  function init() {
    if (ctx || !on) return;
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = b * 6 + w * 0.15; }
    // the crowd: a bed of filtered noise that swells with excitement
    crowd = ctx.createBufferSource(); crowd.buffer = noiseBuf; crowd.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.05;
    crowd.connect(bp).connect(crowdGain).connect(master); crowd.start();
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
  function swell(level, secs) {
    if (!ctx) return; const t = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(level, t + 0.25); crowdGain.gain.linearRampToValueAtTime(0.05, t + 0.25 + secs);
  }
  const SFX = {
    crack(power) { // the bat: a sharp transient plus a woody ring
      noise(0.09, 2600, 1.2, 1.4); noise(0.05, 5200, 2, 0.8);
      tone(power ? 1150 : 900, 380, 0.12, 0.5, "triangle"); tone(240, 120, 0.18, 0.4, "sine");
    },
    foul() { noise(0.06, 2000, 1.5, 0.7); tone(700, 300, 0.08, 0.25, "triangle"); },
    whoosh() { noise(0.22, 900, 0.7, 0.35, "bandpass"); },
    pop() { noise(0.07, 420, 1.4, 1.2); tone(160, 70, 0.09, 0.6, "sine"); }, // ball into the mitt
    release() { noise(0.12, 1400, 0.9, 0.18); },
    click() { tone(1800, 1200, 0.03, 0.08, "square"); },
    roar(big) { swell(big ? 0.7 : 0.35, big ? 3.5 : 1.8); },
    groan() { swell(0.16, 1); },
    organ() { // a little charge riff
      if (!ctx) return; const t = ctx.currentTime;
      [392, 523.25, 659.25, 783.99, 659.25, 783.99].forEach((f, i) => { tone(f, f, i === 5 ? 0.5 : 0.16, 0.12, "square", t + i * 0.16); tone(f / 2, f / 2, i === 5 ? 0.5 : 0.16, 0.08, "sawtooth", t + i * 0.16); });
    },
    ump() { tone(220, 180, 0.35, 0.18, "sawtooth"); tone(330, 240, 0.35, 0.1, "square"); },
    boom() { noise(0.9, 120, 0.7, 1.4, "lowpass"); noise(0.5, 3000, 0.5, 0.25); },
    swish() { noise(0.35, 1800, 0.6, 0.2, "highpass"); },
  };
  root.DingersSound = {
    unlock() { init(); if (ctx && ctx.state === "suspended") ctx.resume(); },
    play(name, a) { if (!on || !ctx) return; try { SFX[name](a); } catch (e) { /* audio is optional */ } },
    get on() { return on; },
    set(v) { on = !!v; if (ctx) { if (on) ctx.resume(); else ctx.suspend(); } else if (on) init(); },
    pause() { if (ctx && ctx.state === "running") ctx.suspend(); },
    resume() { if (ctx && on) ctx.resume(); },
  };
})(self);
