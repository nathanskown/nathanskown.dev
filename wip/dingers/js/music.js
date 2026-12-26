/* Dingers walk-up music: eleven original songs written for this game, played by a small band made of Web Audio (no sound
   files, nothing borrowed). Each song is a few bars that open on the hook, because a batter only takes a few seconds to
   walk in. It is played once in the background to make a recording, sent through the ballpark's speakers (thin at the
   bottom, soft at the top, coming back off the far seats), and kept for the next time he bats. */
(function (root) {
  "use strict";
  const SR = 32000;
  const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (s) => 12 * (+s.slice(-1) + 1) + N[s[0]] + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0), hz = (m) => 440 * 2 ** ((m - 69) / 12);
  // "E4:1 -:.5 G4+B4:2" is a line of notes: pitch (several at once with +), then how many beats; - is a rest
  const line = (s) => { let t = 0; const out = []; for (const w of s.trim().split(/\s+/)) { const [n, d] = w.split(":"), len = +(d || 1); if (n !== "-") out.push({ t, len, notes: n.split("+").map(midi) }); t += len; } return out; };
  // chords by name, voiced close together in the middle of the keyboard
  const SHAPE = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], 5: [0, 7, 12], sus: [0, 5, 7], 9: [0, 4, 10, 14] };
  const chord = (c) => { const m = /^([A-G][#b]?)(.*)$/.exec(c), r = midi(m[1] + "3"); return { root: r - 24 < 28 ? r - 12 : r - 24, notes: SHAPE[m[2]].map((k) => r + k) }; };

  /* Each song: beats a minute, beats in a bar, swing (0 straight, .33 a full shuffle), chords one to a bar, drum lines in
     sixteenths (x a hit, o a soft one), and parts: [instrument, loudness, line of notes]. chords: how the chords are played. */
  const SONGS = {
    "Thunder in the Cornfield": { bpm: 104, bar: 4, chords: ["E5", "E5", "G5", "A5"], kick: "x.....x.x.....x.", snare: "....x.......x...", stomp: "x...x...x...x...", hat: "x.x.x.x.x.x.x.x.", bass: "0:1 0:.5 0:.5 7:1 0:1", comp: ["crunch", .5, "x.....x...x....."], hey: [3.5, 11.5],
      parts: [["banjo", .5, "E4:.25 G4:.25 B4:.25 E5:.25 B4:.25 G4:.25 E4:.25 B4:.25 E4:.25 A4:.25 B4:.25 D5:.25 B4:.25 A4:.25 G4:.25 E4:.25 E4:.25 G4:.25 B4:.25 E5:.25 G5:.25 E5:.25 B4:.25 G4:.25 A4:.25 B4:.25 D5:.25 E5:.25 D5:.25 B4:.25 A4:.25 G4:.25 D4:.25 G4:.25 B4:.25 D5:.25 G5:.25 D5:.25 B4:.25 G4:.25 D4:.25 G4:.25 B4:.25 D5:.25 E5:.25 D5:.25 B4:.25 A4:.25 E4:.25 A4:.25 C#5:.25 E5:.25 A5:.25 E5:.25 C#5:.25 A4:.25 B4:.25 D5:.25 E5:.25 G5:.25 E5:.25 D5:.25 B4:.25 A4:.25"],
        ["fiddle", .42, "B4:1.5 A4:.5 G4:.5 A4:.5 B4:1 E5:2 D5:1 B4:1 D5:1.5 B4:.5 A4:.5 B4:.5 D5:1 E5:1 C#5:1 A4:2"]] },
    "Big League Dreamin'": { bpm: 120, bar: 4, chords: ["C", "G", "Am", "F"], kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x.", bass: "0:.5 0:.5 0:.5 12:.5 0:.5 0:.5 12:.5 7:.5", comp: ["pad", .5, "x.......x......."],
      parts: [["lead", .5, "G4:.5 C5:.5 E5:1 D5:.5 C5:.5 D5:.5 E5:.5 D5:1 B4:.5 G4:1.5 B4:.5 D5:.5 C5:.5 E5:.5 A5:1 G5:.5 E5:.5 D5:.5 C5:.5 A4:1 C5:.5 D5:.5 F5:1 E5:.5 D5:.5"],
        ["pluck", .3, "E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 G5:.5 C6:.5 G5:.5 D5:.5 G5:.5 B5:.5 G5:.5 D5:.5 G5:.5 B5:.5 G5:.5 E5:.5 A5:.5 C6:.5 A5:.5 E5:.5 A5:.5 C6:.5 A5:.5 F5:.5 A5:.5 C6:.5 A5:.5 F5:.5 A5:.5 C6:.5 A5:.5"]] },
    "Sauce Boss": { bpm: 88, bar: 4, chords: ["Dm", "Dm", "Bb", "A"], kick: "x.....x...x.....", clap: "....x.......x...", hat: "x.x.x.xxx.x.xxxx", sub: "0:1.5 0:.5 -:.5 0:1 3:.5", comp: ["brass", .55, "x..x..........x."],
      parts: [["bell", .42, "D5:.5 F5:.25 D5:.25 -:.5 A4:.5 C5:.5 D5:.5 -:1 D5:.5 F5:.25 G5:.25 -:.5 F5:.5 D5:.5 C5:.5 -:1 D5:.5 F5:.25 D5:.25 -:.5 Bb4:.5 C5:.5 D5:.5 -:1 E5:.5 C#5:.5 A4:.5 -:.5 C#5:.25 E5:.25 G5:.5 E5:1"]] },
    "Hold My Bat": { bpm: 138, bar: 4, chords: ["A5", "A5", "C5", "D5"], kick: "x..x..x.x..x..x.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "0:.5 0:.5 0:.5 0:.5 0:.5 0:.5 0:.5 0:.5", crash: true, comp: ["crunch", .45, "x.xx..x.x.xx..x."],
      parts: [["shred", .5, "A4:.5 C5:.25 D5:.25 E5:.5 D5:.25 C5:.25 A4:1 G4:.5 A4:.5 A4:.5 C5:.25 D5:.25 E5:.5 G5:.5 E5:1 D5:.5 C5:.5 G5:.75 E5:.25 C5:.5 E5:.5 G5:1 E5:1 A5:.75 F#5:.25 D5:.5 E5:.5 D5:.5 C5:.5 A4:1"]] },
    "Night Game Lights": { bpm: 106, bar: 4, chords: ["Am", "F", "C", "G"], kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", bass: "0:.25 0:.25 12:.25 0:.25 0:.25 0:.25 12:.25 0:.25 0:.25 0:.25 12:.25 0:.25 0:.25 0:.25 12:.25 0:.25", comp: ["pad", .6, "x..............."],
      parts: [["lead", .46, "E5:1.5 D5:.5 C5:1 A4:1 C5:1.5 A4:.5 F4:1 A4:1 G4:1 C5:1 E5:1 G5:1 F#5:1.5 G5:.5 D5:2"],
        ["pluck", .28, "A4:.25 C5:.25 E5:.25 A5:.25 E5:.25 C5:.25 A4:.25 C5:.25 E5:.25 A5:.25 E5:.25 C5:.25 A4:.25 C5:.25 E5:.25 A5:.25 F4:.25 A4:.25 C5:.25 F5:.25 C5:.25 A4:.25 F4:.25 A4:.25 C5:.25 F5:.25 C5:.25 A4:.25 F4:.25 A4:.25 C5:.25 F5:.25 G4:.25 C5:.25 E5:.25 G5:.25 E5:.25 C5:.25 G4:.25 C5:.25 E5:.25 G5:.25 E5:.25 C5:.25 G4:.25 C5:.25 E5:.25 G5:.25 G4:.25 B4:.25 D5:.25 G5:.25 D5:.25 B4:.25 G4:.25 B4:.25 D5:.25 G5:.25 D5:.25 B4:.25 G4:.25 B4:.25 D5:.25 G5:.25"]] },
    "Grandma's Polka (Club Remix)": { bpm: 128, bar: 4, chords: ["G", "D7", "D7", "G"], kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x.", bass: "0:.5 -:.5 7:.5 -:.5 0:.5 -:.5 7:.5 -:.5", comp: ["accordion", .4, "..x...x...x...x."], hey: [15.5],
      parts: [["accordion", .55, "B4:.5 D5:.5 G5:.5 D5:.5 B4:.25 C5:.25 D5:.5 G5:1 F#5:.5 A5:.5 F#5:.5 D5:.5 C5:.5 D5:.5 A4:1 A4:.5 C5:.5 F#5:.5 C5:.5 A4:.25 B4:.25 C5:.5 E5:1 D5:.5 F#5:.5 A5:.5 F#5:.5 G5:1 -:1"]] },
    "Walk-Off Waltz": { bpm: 172, bar: 3, chords: ["C", "Am", "F", "G7", "C", "Am", "F", "G7"], kick: "x...........", snare: "....o...o...", bass: "0:1 -:2", comp: ["organ", .34, "....x...x..."],
      parts: [["organ", .55, "G4:1 C5:1 E5:1 A5:2 G5:1 F5:1 E5:1 C5:1 D5:3 E5:1 G5:1 C6:1 B5:2 A5:1 A5:1 F5:1 A5:1 G5:3"], ["brass", .3, "-:9 G4+B4:1 A4:1 B4:1 -:9 B4+D5:2 G4:1"]] },
    "Dollar Dog Night": { bpm: 108, bar: 4, chords: ["E7", "E7", "A7", "E7"], kick: "x..x....x.x.....", snare: "....x..o.o..x..o", hat: "xoxoxoxoxoxoxoxo", bass: "0:.75 0:.25 12:.25 -:.25 10:.5 0:.5 3:.25 4:.25 7:.5 10:.25 12:.25", comp: ["clav", .42, "..x..x.x..x..x.."],
      parts: [["brass", .55, "-:1 E4+G#4+B4:.25 -:.25 E4+G#4+D5:.5 -:2 -:1 B4+D5:.25 D5+E5:.25 -:.5 B4+D5:.5 G4+B4:.5 E4+G#4:1 -:1 E4+A4+C#5:.25 -:.25 E4+A4+G5:.5 -:2 B4+E5:.5 D5+G5:.5 B4+E5:.5 -:.5 G4:.25 G#4:.25 B4:.5 E5:1"]] },
    "Sunflower Seed Shuffle": { bpm: 126, bar: 4, swing: .33, chords: ["G7", "G7", "C7", "G7"], kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "0:1 4:1 7:1 9:.5 10:.5", comp: ["organ", .34, "..x...x...x...x."],
      parts: [["harp", .55, "D5:.5 F5:.5 G5:1 F5:.5 D5:.5 -:1 D5:.5 F5:.5 G5:.5 Bb5:.5 G5:1 F5:.5 D5:.5 C5:.5 E5:.5 G5:1 Bb5:.5 G5:.5 E5:.5 C5:.5 D5:.5 F5:.5 D5:.5 Bb4:.5 G4:1.5 -:.5"]] },
    "Rain Delay Blues": { bpm: 84, bar: 4, swing: .33, chords: ["A7", "D7", "A7", "E7"], kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "0:.5 0:.5 4:.5 4:.5 7:.5 7:.5 9:.5 10:.5", comp: ["organ", .4, "x...........x..."],
      parts: [["shred", .5, "E5:.5 G5:.25 A5:1.25 G5:.5 E5:.5 D5:.5 C5:.5 D5:.5 F#5:.5 A5:1 G5:.5 F#5:.5 D5:1 E5:1 C5:.25 D5:.25 C5:.5 A4:1.5 -:.5 G#4:.5 B4:.5 D5:.5 E5:1 D5:.5 B4:.5 G4:.5"]] },
    "Haul Away, Shortstop (Sea Shanty)": { bpm: 116, bar: 3, chords: ["Dm", "C", "Dm", "Am", "F", "C", "Dm", "Dm"], stomp: "x.....x.....", clap: "......x.....", bass: "0:1.5 7:1.5", comp: ["accordion", .34, "x..x..x..x.."], hey: [10.5, 22.5],
      parts: [["accordion", .5, "D5:1 D5:.5 F5:1 E5:.5 E5:1 C5:.5 G4:1 C5:.5 D5:1 D5:.5 F5:.5 G5:.5 A5:.5 A5:1.5 E5:1.5 A5:1 A5:.5 C6:1 A5:.5 G5:1 E5:.5 C5:1 E5:.5 F5:.5 E5:.5 D5:.5 E5:1 C#5:.5 D5:2 -:1"], ["choir", .5, "-:9 A3+E4:1.5 C4+E4:1.5 -:9 D4+F4+A4:2 -:1"]] },
  };
  const NAMES = Object.keys(SONGS);

  function band(oc, out) {
    const len = oc.sampleRate, nb = oc.createBuffer(1, len, oc.sampleRate), nd = nb.getChannelData(0); let seed = 41;
    for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; nd[i] = seed / 1073741823.5 - 1; }
    const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 5); }
    const gain = (v, to) => { const g = oc.createGain(); g.gain.value = v; g.connect(to || out); return g; };
    const env = (to, t, a, peak, len2, rel) => { const g = oc.createGain(), p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a); p.setValueAtTime(peak * 0.85, Math.max(t + a, t + len2)); p.linearRampToValueAtTime(0, Math.max(t + a, t + len2) + rel); g.connect(to || out); return g; };
    const hit = (to, t, peak, d) => { const g = oc.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d); g.connect(to || out); return g; };
    const filt = (type, f, q, to) => { const b = oc.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const osc = (type, f, to, t, end, cents) => { const o = oc.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (cents) o.detune.value = cents; o.connect(to); o.start(t); o.stop(end); return o; };
    const hiss = (to, t, d) => { const s = oc.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(to); s.start(t, (t * 7.3) % 0.9); s.stop(t + d); };
    const wobble = (o, t, end, rate, cents, wait) => { const l = oc.createOscillator(), g = oc.createGain(); l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(cents, t + wait); l.connect(g).connect(o.detune); l.start(t); l.stop(end); };
    const drive = oc.createWaveShaper(); drive.curve = curve; drive.connect(filt("lowpass", 3600, 0.7, gain(0.42)));
    const D = {
      kick(t, v) { const g = hit(out, t, 0.75 * v, 0.26), o = osc("sine", 160, g, t, t + 0.32); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); hiss(filt("lowpass", 2600, 0.5, hit(out, t, 0.25 * v, 0.02)), t, 0.03); },
      snare(t, v) { hiss(filt("bandpass", 2300, 0.6, hit(out, t, 0.75 * v, 0.17)), t, 0.2); const o = osc("triangle", 235, hit(out, t, 0.45 * v, 0.11), t, t + 0.13); o.frequency.exponentialRampToValueAtTime(165, t + 0.08); },
      clap(t, v) { for (const d of [0, 0.011, 0.023]) hiss(filt("bandpass", 1500, 1.1, hit(out, t + d, 0.6 * v, d > 0.02 ? 0.16 : 0.015)), t + d, 0.2); },
      hat(t, v) { hiss(filt("highpass", 6500, 0.7, hit(out, t, 0.2 * v, 0.05)), t, 0.07); },
      stomp(t, v) { const o = osc("sine", 95, hit(out, t, 0.8 * v, 0.2), t, t + 0.22); o.frequency.exponentialRampToValueAtTime(52, t + 0.1); hiss(filt("lowpass", 900, 0.5, hit(out, t, 0.7 * v, 0.07)), t, 0.09); },
      crash(t, v) { hiss(filt("highpass", 3800, 0.4, hit(out, t, 0.3 * v, 1.1)), t, 1.2); },
    };
    // a held note: oscillators [wave, multiple of the pitch, level, detune] into one envelope
    const held = (f, t, d, v, waves, o) => { const g = env(o.to, t, o.a, v, d, o.r), end = t + Math.max(o.a, d) + o.r + 0.02;
      for (const [w, k, lv, c] of waves) { const q = osc(w, f * k, gain(lv, g), t, end, c); if (o.vib) wobble(q, t, end, o.vib[0], o.vib[1], o.vib[2]); if (o.bend) { q.detune.setValueAtTime(o.bend, t); q.detune.linearRampToValueAtTime(c || 0, t + 0.07); } } };
    const I = {
      bass(f, t, d, v) { const l = filt("lowpass", 900, 3, out); l.frequency.setValueAtTime(1100, t); l.frequency.exponentialRampToValueAtTime(260, t + 0.2); held(f, t, d * 0.8, 0.36 * v, [["sawtooth", 1, 0.7], ["sine", 1, 0.55]], { to: l, a: 0.006, r: 0.05 }); },
      sub(f, t, d, v) { const g = hit(out, t, 0.6 * v, Math.max(0.35, d * 1.3)), o = osc("sine", f * 1.6, g, t, t + d * 1.3 + 0.4); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); osc("triangle", f * 2, gain(0.18, g), t, t + d + 0.3); },
      crunch(f, t, d, v) { held(f, t, d * 0.9, 0.3 * v, [["sawtooth", 1, 0.6, -6], ["sawtooth", 1, 0.6, 7]], { to: drive, a: 0.004, r: 0.05 }); },
      shred(f, t, d, v) { held(f, t, d * 0.95, 0.5 * v, [["sawtooth", 1, 0.6, -4], ["square", 1, 0.35, 5]], { to: drive, a: 0.006, r: 0.08, vib: [5.8, 22, 0.25], bend: -90 }); },
      pad(f, t, d, v) { held(f, t, d, 0.12 * v, [["sawtooth", 1, 0.6, -11], ["sawtooth", 1, 0.6, 11], ["sawtooth", 2, 0.25, 4]], { to: filt("lowpass", 1900, 0.8, out), a: 0.03, r: 0.2 }); },
      lead(f, t, d, v) { held(f, t, d * 0.92, 0.3 * v, [["sawtooth", 1, 0.5, -7], ["sawtooth", 1, 0.5, 8], ["square", 0.5, 0.3]], { to: filt("lowpass", 3400, 1.2, out), a: 0.01, r: 0.1, vib: [5.4, 14, 0.3] }); },
      pluck(f, t, d, v) { const g = hit(filt("lowpass", 3800, 1, out), t, 0.4 * v, 0.28); osc("triangle", f, g, t, t + 0.3); osc("square", f, gain(0.25, g), t, t + 0.3, 6); },
      banjo(f, t, d, v) { const g = hit(filt("bandpass", 1800, 0.5, out), t, 0.75 * v, 0.24); osc("sawtooth", f, gain(0.7, g), t, t + 0.26); osc("square", f * 2, gain(0.22, g), t, t + 0.26, 3); hiss(filt("highpass", 3000, 0.5, hit(out, t, 0.12 * v, 0.012)), t, 0.02); },
      bell(f, t, d, v) { const g = hit(out, t, 0.42 * v, 0.7); osc("sine", f, g, t, t + 0.75); osc("sine", f * 3.01, gain(0.3, g), t, t + 0.75); osc("sine", f * 5.4, gain(0.1, g), t, t + 0.4); },
      clav(f, t, d, v) { const l = filt("bandpass", 900, 2.2, out), g = hit(l, t, 0.75 * v, 0.13); l.frequency.setValueAtTime(700, t); l.frequency.exponentialRampToValueAtTime(2300, t + 0.07); osc("sawtooth", f, g, t, t + 0.16); osc("square", f, gain(0.5, g), t, t + 0.16, 5); },
      organ(f, t, d, v) { held(f, t, d * 0.94, 0.2 * v, [["sine", 1, 1], ["sine", 2, 0.7], ["sine", 3, 0.45], ["sine", 4, 0.35], ["sine", 6, 0.16], ["sine", 0.5, 0.5]], { a: 0.008, r: 0.04, vib: [6.4, 9, 0.02] }); },
      brass(f, t, d, v) { const l = filt("lowpass", 900, 1, out); l.frequency.setValueAtTime(700, t); l.frequency.linearRampToValueAtTime(3600, t + 0.05); l.frequency.linearRampToValueAtTime(2000, t + 0.25); held(f, t, d * 0.85, 0.26 * v, [["sawtooth", 1, 0.6, -8], ["sawtooth", 1, 0.6, 7], ["sawtooth", 0.5, 0.35]], { to: l, a: 0.02, r: 0.07, bend: -45 }); },
      accordion(f, t, d, v) { held(f, t, d * 0.88, 0.2 * v, [["sawtooth", 1, 0.45, -13], ["sawtooth", 1, 0.45, 13], ["square", 1, 0.35], ["square", 2, 0.18, 6]], { to: filt("lowpass", 3300, 0.8, out), a: 0.02, r: 0.05 }); },
      harp(f, t, d, v) { held(f, t, d * 0.9, 0.3 * v, [["sawtooth", 1, 0.5], ["square", 1, 0.4, 5]], { to: filt("bandpass", 1700, 0.8, out), a: 0.02, r: 0.06, vib: [5.2, 24, 0.18], bend: -70 }); },
      fiddle(f, t, d, v) { held(f, t, d * 0.96, 0.28 * v, [["sawtooth", 1, 0.8], ["sawtooth", 1, 0.3, 9]], { to: filt("bandpass", 1500, 0.5, out), a: 0.05, r: 0.09, vib: [5.6, 20, 0.2] }); },
      choir(f, t, d, v) { for (const c of [-14, -3, 9, 17]) for (const [b, q, lv] of [[560, 5, 0.9], [940, 7, 0.6], [2500, 8, 0.15]]) held(f, t, d * 0.9, 0.3 * v * lv, [["sawtooth", 1, 0.5, c]], { to: filt("bandpass", b, q, out), a: 0.05, r: 0.1, vib: [4.6 + c / 20, 12, 0.2] }); },
    };
    // the whole ballpark on one short word
    const hey = (t, v) => { for (let i = 0; i < 9; i++) { const f = 125 + ((i * 53) % 150), t1 = t + (i % 4) * 0.008; for (const [b, q, lv] of [[600, 4, 0.9], [1850, 7, 0.55]]) { const g = env(filt("bandpass", b, q, out), t1, 0.02, 0.2 * v * lv, 0.12, 0.12), o = osc("sawtooth", f * 1.1, g, t1, t1 + 0.32); o.frequency.linearRampToValueAtTime(f * 0.86, t1 + 0.28); } } };
    return { D, I, hey };
  }

  const beatsOf = (s) => s.bar * s.chords.length;
  // Everything a song plays, in beats: used to make the recording and by the tests
  function score(name) {
    const s = SONGS[name], total = beatsOf(s), ev = [], per = s.bar * 4;
    const sw = (b) => { const f = b % 1; return s.swing && Math.abs(f - 0.5) < 0.01 ? b + s.swing / 2 : b; };
    const loops = Math.max(1, Math.round(13 / (total * 60 / s.bpm)));
    for (let k = 0; k < loops; k++) { const base = k * total;
      s.chords.forEach((c, i) => { const at = base + i * s.bar, ch = chord(c);
        for (const d of ["kick", "snare", "clap", "hat", "stomp"]) if (s[d]) for (let j = 0; j < per; j++) { const x = s[d][j]; if (x === "x" || x === "o") ev.push({ d, t: sw(at + j / 4), v: x === "x" ? 1 : 0.4 }); }
        for (const b of ["bass", "sub"]) if (s[b]) { let t = 0; for (const w of s[b].split(" ")) { const [n, l] = w.split(":"); if (n !== "-") ev.push({ i: b, m: ch.root + +n, t: sw(at + t), len: +l, v: 1 }); t += +l; } }
        const [ins, v, pat] = s.comp; for (let j = 0; j < per; j++) if (pat[j] === "x") { let n = 1; while (j + n < per && pat[j + n] !== "x") n++; for (const m of ch.notes) ev.push({ i: ins, m, t: sw(at + j / 4), len: Math.min(ins === "pad" ? 4 : 0.75, n / 4), v }); }
      });
      for (const [ins, v, notes] of s.parts) for (const n of line(notes)) for (const m of n.notes) ev.push({ i: ins, m, t: sw(base + n.t), len: n.len, v: v * 1.3, lead: true });
      for (const h of s.hey || []) ev.push({ hey: true, t: base + h, v: 1 });
      ev.push({ d: "crash", t: base, v: s.crash || k ? 1 : 0.5 });
    }
    return { events: ev, beats: total * loops, total, bpm: s.bpm };
  }

  const made = new Map();
  function record(name) { // a promise of the finished recording
    if (made.has(name)) return made.get(name);
    const OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext; if (!OAC) return Promise.resolve(null);
    const sc = score(name), beat = 60 / sc.bpm, secs = sc.beats * beat + 1.4, oc = new OAC(2, Math.ceil(SR * secs), SR);
    // the park's speakers: no real bass, no real sparkle, and the song again a moment later from the other side of the field
    const mix = oc.createGain(), hp = oc.createBiquadFilter(), body = oc.createBiquadFilter(), lp = oc.createBiquadFilter(), lim = oc.createDynamicsCompressor();
    hp.type = "highpass"; hp.frequency.value = 115; body.type = "peaking"; body.frequency.value = 1100; body.Q.value = 0.6; body.gain.value = 2.5; lp.type = "lowpass"; lp.frequency.value = 7200; lp.Q.value = 0.3;
    lim.threshold.value = -16; lim.ratio.value = 5; lim.knee.value = 10; lim.attack.value = 0.004; lim.release.value = 0.16;
    mix.gain.value = 0.5; mix.connect(hp).connect(body).connect(lp).connect(lim); lim.connect(oc.destination);
    for (const [d, g, p, c] of [[0.13, 0.17, -0.7, 2600], [0.21, 0.13, 0.75, 2000], [0.37, 0.07, -0.2, 1400]]) {
      const dl = oc.createDelay(1), dg = oc.createGain(), f = oc.createBiquadFilter(), pn = oc.createStereoPanner ? oc.createStereoPanner() : null;
      dl.delayTime.value = d; dg.gain.value = g; f.type = "lowpass"; f.frequency.value = c; lim.connect(dl).connect(f).connect(dg);
      if (pn) { pn.pan.value = p; dg.connect(pn).connect(oc.destination); } else dg.connect(oc.destination);
    }
    const { D, I, hey } = band(oc, mix);
    for (const e of sc.events) { const t = 0.01 + e.t * beat; if (e.hey) hey(t, e.v); else if (e.d) D[e.d](t, e.v); else I[e.i](hz(e.m), t, e.len * beat, e.v); }
    const p = oc.startRendering().then((buf) => { // every song at the same loudness
      const x = buf.getChannelData(0); let e = 0; for (let i = 0; i < x.length; i += 4) e += x[i] * x[i];
      buf.even = Math.min(1.6, 0.1 / Math.max(0.01, Math.sqrt(e / (x.length / 4)))); return buf; });
    made.set(name, p); p.catch(() => made.delete(name));
    if (made.size > 6) made.delete(made.keys().next().value); // a few songs at a time is plenty on a phone
    return p;
  }

  let now = null, turn = 0;
  function stop(secs = 0.6) {
    turn++; if (!now) return; const { src, g, ctx } = now, t = ctx.currentTime; now = null;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + secs); try { src.stop(t + secs + 0.05); } catch (e) { /* already over */ }
  }
  function play(ctx, out, name, o = {}) {
    stop(0.25); const mine = turn, song = NAMES.includes(name) ? name : NAMES[Math.abs(Number(name) || 0) % 10];
    return record(song).then((buf) => {
      if (!buf || mine !== turn) return null; // he has already stepped in, or somebody else is up
      const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime, secs = Math.min(buf.duration, o.secs || 30), vol = (o.gain ?? 1) * (buf.even || 0.5); src.buffer = buf; src.connect(g).connect(out);
      g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + Math.max(0, secs - 1)); g.gain.linearRampToValueAtTime(0, t + secs);
      src.start(t); src.stop(t + secs + 0.05); now = { src, g, ctx, song }; src.onended = () => { if (now && now.src === src) now = null; };
      return song;
    }).catch(() => null);
  }
  root.DingersMusic = { SONGS, NAMES, score, record, play, stop, get playing() { return now && now.song; } };
  if (typeof module !== "undefined" && module.exports) module.exports = root.DingersMusic;
})(typeof self !== "undefined" ? self : this);
