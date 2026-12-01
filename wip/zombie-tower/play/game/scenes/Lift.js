// The elevator between floors, rebuilt from the builder package's transition layers (art/lift, made by
// tools/import_lifts.py) and its timing sheets, drawn over the real game:
//   close: a teal beam splits the floor, the doors slam shut (shake, flash, sparks), the floor display lights up
//   draft: the card draft is shown over the closed doors
//   ride:  zone changes ride up in that zone's cabin, looking out at the tower; same-zone floors show light
//          bands sweeping down the closed doors. The display counts up to the new floor.
//   open:  ding, the doors part and a teal scanline reveals the next floor.

import { W, H, TEAL } from '../config.js';
import { zoneOf } from '../data/floors.js';
import { RES } from '../art/res.js';
import { setting } from '../state/settings.js';

const shakeOn = () => setting('shake'); // the pause menu's SHAKE switch covers the elevator too

// Source layer facts (1280x720), from each transition's <id>_timing.json.
export const LIFTS = {
  generic: { seam: 643, light: 0xbfd9ff },
  z1_z2: { seam: 641, win: [410, 217, 866, 596], fx: 'rain', light: 0xffb86b },
  z2_z3: { seam: 640, win: [446, 245, 834, 482], fx: 'papers', light: 0xffd99a },
  z3_z4: { seam: 672, win: [211, 24, 1068, 593], fx: 'mist', light: 0xc7ebff },
  z4_z5: { seam: 641, win: [387, 241, 892, 429], fx: 'strobe', light: 0xff4a40 },
};
const SW = 1280, SH = 720;
const K = Math.max(W / SW, H / SH); // cover the 800x480 world (crops a little off the sides)
const OX = (W - SW * K) / 2, OY = (H - SH * K) / 2;
const BEZEL = { x: 640, y: 70 }; // centre of the floor display (floor_number_slot)

// Which transition plays when going from one floor to another.
export function liftId(from, to) {
  const a = zoneOf(from).id, b = zoneOf(to).id;
  const id = `z${a}_z${b}`;
  return a !== b && LIFTS[id] ? id : 'generic';
}

const parts = (id) => ['doors', ...(LIFTS[id].win ? ['strip', 'cabin'] : [])];

// Start loading a transition's layers in the background (call when a floor starts).
const pending = new Set(); // keys already on their way (a quick restart must not load them twice)

export function queueLift(scene, id) {
  let n = 0;
  const mine = [];
  const add = (key, file) => {
    if (scene.textures.exists(key) || pending.has(key)) return;
    pending.add(key);
    mine.push(key);
    scene.load.once(`filecomplete-image-${key}`, () => pending.delete(key));
    scene.load.image(key, file);
    n++;
  };
  // if this scene ends before they arrive, let the next floor ask again
  scene.events.once('shutdown', () => mine.forEach((k) => { if (!scene.textures.exists(k)) pending.delete(k); }));
  scene.load.once('loaderror', (f) => pending.delete(f.key));
  add('lift_bezel', 'art/lift/bezel.png');
  for (const p of parts(id)) add(`lift_${id}_${p}`, `art/lift/${id}/${p}.${p === 'cabin' ? 'png' : 'jpg'}`);
  if (n && !scene.load.isLoading()) scene.load.start();
}

export function liftReady(scene, id) {
  return scene.textures.exists('lift_bezel') && parts(id).every((p) => scene.textures.exists(`lift_${id}_${p}`));
}

export class LiftScene extends Phaser.Scene {
  constructor() { super('Lift'); }

  init(data) {
    this.id = data.id;
    this.L = LIFTS[data.id];
    this.from = data.from;
    this.to = data.to;
    this.draft = data.draft; // { run, kind } for the Draft scene
    this.phase = 'close';
    this.base = null;
    this.rideStart = 0;
    this.speed = 0;
  }

  create() {
    for (const p of parts(this.id)) this.textures.get(`lift_${this.id}_${p}`).setFilter(0);
    this.textures.get('lift_bezel').setFilter(0);
    const st = this.stage = this.add.container(OX, OY).setScale(K);
    const L = this.L;

    // ---- ride view (zone transitions): scenery strip behind the cabin's window
    if (L.win) {
      const [x0, y0, x1, y1] = L.win;
      this.ride = this.add.container(0, 0).setAlpha(0);
      st.add(this.ride);
      const strip = this.add.image((x0 + x1) / 2, 0, `lift_${this.id}_strip`).setOrigin(0.5, 0);
      const sc = ((x1 - x0) * 1.12) / strip.width;
      strip.setScale(sc);
      this.stripY0 = y1 - strip.height * sc;
      this.stripTravel = Math.min(900 * sc, strip.height * sc - (y1 - y0));
      strip.y = this.stripY0;
      this.strip = strip;
      this.streaks = this.add.graphics().setBlendMode('ADD');
      this.ride.add([strip, this.streaks]);
      this.zoneFx(this.ride, L);
      this.ride.add(this.add.image(0, 0, `lift_${this.id}_cabin`).setOrigin(0, 0));
      // light from the floor slabs sweeping down over the cabin as it climbs
      this.slab = this.add.image(SW / 2, -100, 'fx_glow').setScale(40, 3).setBlendMode('ADD').setTint(L.light).setAlpha(0.22);
      this.ride.add(this.slab);
    }

    // ---- doors (one painting split at the seam; each half slides in from off-screen)
    const dk = `lift_${this.id}_doors`;
    this.doors = this.add.container(0, 0);
    this.doorL = this.add.image(0, 0, dk).setOrigin(0, 0).setCrop(0, 0, L.seam, SH);
    this.doorR = this.add.image(0, 0, dk).setOrigin(0, 0).setCrop(L.seam, 0, SW - L.seam, SH);
    this.doorL.x = -L.seam - 20;
    this.doorR.x = SW - L.seam + 20;
    this.seamGlow = this.add.image(L.seam, SH / 2, 'fx_glow').setScale(0.6, 14).setBlendMode('ADD').setTint(TEAL).setAlpha(0);
    this.seamCore = this.add.rectangle(L.seam, SH / 2, 3, SH, 0xbfffee).setBlendMode('ADD').setAlpha(0);
    this.bands = this.add.image(SW / 2, -100, 'fx_glow').setScale(26, 2.2).setBlendMode('ADD').setTint(L.light).setAlpha(0);
    this.doors.add([this.doorL, this.doorR, this.bands, this.seamGlow, this.seamCore]);
    st.add(this.doors);

    // ---- floor display
    this.bezel = this.add.container(BEZEL.x, BEZEL.y).setAlpha(0);
    this.bezel.add(this.add.image(0, 0, 'lift_bezel'));
    this.num = this.add.text(0, 2, String(this.from), { fontFamily: '"Press Start 2P"', fontSize: '40px', color: '#3dffc5' })
      .setOrigin(0.5).setResolution(2).setShadow(0, 0, '#3dffc5', 12, false, true);
    this.bezel.add(this.num);
    st.add(this.bezel);

    // ---- screen-space effects
    this.flashRect = this.add.rectangle(W / 2, H / 2, W, H, TEAL).setBlendMode('ADD').setAlpha(0);
    this.dim = this.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0, 0).setAlpha(0);
    this.scan = this.add.graphics();
    this.sparks = this.add.particles(0, 0, 'fx_dot', {
      speed: { min: 80, max: 360 }, angle: { min: 0, max: 360 }, lifespan: { min: 200, max: 600 },
      scale: { start: 0.35, end: 0 }, blendMode: 'ADD', tint: [0xffd27a, 0xffb84d, TEAL, 0xffffff], emitting: false, gravityY: 300,
    });
    this.dust = this.add.particles(0, 0, 'fx_dot', {
      speed: { min: 10, max: 60 }, angle: { min: 0, max: 360 }, lifespan: { min: 500, max: 1100 },
      scale: { start: 0.8, end: 1.8 }, alpha: { start: 0.25, end: 0 }, tint: 0x9a90a8, emitting: false,
    });

    this.close();
  }

  // stage (1280x720) -> world
  sx(x) { return OX + x * K; }

  close() {
    const L = this.L;
    // beam: a teal seam splits the screen
    this.tweens.add({ targets: [this.seamGlow, this.seamCore], alpha: { from: 0, to: 1 }, duration: 260 });
    this.tweens.add({ targets: this.stage, scale: { from: K, to: K * 1.01 }, duration: 260 });
    // slam
    this.tweens.add({ targets: this.doorL, x: 0, delay: 260, duration: 300, ease: 'Cubic.easeIn' });
    this.tweens.add({
      targets: this.doorR, x: 0, delay: 260, duration: 300, ease: 'Cubic.easeIn', onComplete: () => {
        this.stage.setScale(K);
        if (shakeOn()) this.cameras.main.shake(220, 0.012);
        this.flashRect.setAlpha(0.16);
        this.tweens.add({ targets: this.flashRect, alpha: 0, duration: 140 });
        const x = this.sx(L.seam);
        for (let i = 0; i < 8; i++) {
          this.sparks.explode(6, x, OY + (H * (i + 0.5)) / 8);
          this.dust.explode(5, x, OY + (H * (i + 0.5)) / 8);
        }
        this.tweens.add({ targets: this.seamGlow, alpha: 0.45, duration: 300 });
        this.tweens.add({ targets: this.seamCore, alpha: 0.25, duration: 300 });
        this.tweens.add({ targets: this.bezel, alpha: 1, duration: 250 });
        this.time.delayedCall(550, () => this.toDraft());
      },
    });
  }

  toDraft() {
    this.phase = 'draft';
    this.tweens.add({ targets: this.bezel, alpha: 0, duration: 200 }); // the draft's title sits there
    this.scene.stop('Game');
    this.scene.launch('Draft', { ...this.draft, overLift: true });
    this.scene.bringToTop('Draft');
  }

  // Called by the Draft scene once a card is picked.
  rideTo(run) {
    this.phase = 'ride';
    this.to = run.floor;
    this.rideStart = this.time.now;
    this.gameReady = false;
    this.tweens.add({ targets: this.bezel, alpha: 1, duration: 200 });
    // the next floor builds underneath while we ride; it stays frozen until the doors open
    this.scene.launch('Game', { run });
    this.scene.bringToTop();
    const g = this.scene.get('Game');
    g.events.once('create', () => { g.scene.pause(); this.gameReady = true; });

    const zone = !!this.L.win;
    this.rideMs = zone ? 2100 : 1700;
    if (zone) {
      // whip up into the cabin
      this.tweens.add({ targets: this.doors, y: -140, alpha: 0, duration: 200, ease: 'Quad.easeIn' });
      this.tweens.add({ targets: this.ride, alpha: 1, duration: 160 });
      this.ride.y = 120;
      this.tweens.add({ targets: this.ride, y: 0, duration: 220, ease: 'Quad.easeOut' });
    }
    // count the display up to the new floor
    const from = this.from, to = Math.max(from + 1, this.to);
    const steps = Math.min(6, to - from);
    for (let i = 1; i <= steps; i++) {
      this.time.delayedCall((this.rideMs * i) / (steps + 1), () => {
        this.num.setText(String(Math.round(from + ((to - from) * i) / steps)));
        this.bezel.setScale(1.08);
        this.tweens.add({ targets: this.bezel, scale: 1, duration: 120 });
      });
    }
  }

  update(time) {
    if (this.phase === 'draft') {
      this.seamGlow.setAlpha(0.35 + 0.15 * Math.sin(time / 260));
    }
    if (this.phase !== 'ride') return;
    const t = Math.min(1, (time - this.rideStart) / this.rideMs);
    const e = t * t * (3 - 2 * t); // smoothstep
    this.speed = 6 * t * (1 - t); // 0 -> 1.5 -> 0
    // rumble (on top of the camera's normal centring)
    const cam = this.cameras.main;
    this.base = this.base || { x: cam.scrollX, y: cam.scrollY };
    const r = shakeOn() ? 1.5 * this.speed : 0;
    cam.setScroll(this.base.x + (Math.random() - 0.5) * r, this.base.y + (Math.random() - 0.5) * r);
    if (this.L.win) {
      this.strip.y = this.stripY0 + this.stripTravel * e;
      const [x0, y0, x1, y1] = this.L.win;
      const g = this.streaks.clear();
      const n = Math.floor(30 * this.speed);
      for (let i = 0; i < n; i++) {
        g.fillStyle(0xffffff, 0.08 + Math.random() * 0.12);
        g.fillRect(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), 1.5, 30 + 90 * this.speed);
      }
      this.slab.y = ((time - this.rideStart) * 0.9) % (SH + 400) - 200;
      if (this.L.fx === 'strobe') this.fxRect.setAlpha(Math.max(0, Math.sin(time / 90)) * 0.18);
    } else {
      this.bands.setAlpha(0.3 * Math.min(1, this.speed));
      this.bands.y = ((time - this.rideStart) * 1.1) % (SH + 300) - 150;
    }
    if (t >= 1 && this.gameReady) this.open();
  }

  open() {
    this.phase = 'open';
    if (this.base) this.cameras.main.setScroll(this.base.x, this.base.y);
    const zone = !!this.L.win;
    const go = () => {
      // ding
      this.num.setText(String(this.to));
      this.bezel.setScale(1.15);
      this.tweens.add({ targets: this.bezel, scale: 1, duration: 160 });
      if (shakeOn()) this.cameras.main.shake(120, 0.004);
      this.seamCore.setAlpha(0.9);
      this.time.delayedCall(220, () => this.part());
    };
    if (zone) {
      // whip back down to the doors
      this.tweens.add({ targets: this.ride, y: -140, alpha: 0, duration: 200, ease: 'Quad.easeIn' });
      this.doors.y = 140;
      this.tweens.add({ targets: this.doors, y: 0, alpha: 1, duration: 220, ease: 'Quad.easeOut', onComplete: go });
    } else go();
  }

  part() {
    const L = this.L;
    const g = this.scene.get('Game');
    if (g?.scene.isPaused()) g.scene.resume();
    // arrival zoom on the new floor
    const cam = g?.cameras?.main;
    if (cam) {
      cam.setZoom(RES * 1.06);
      this.tweens.add({ targets: cam, zoom: RES, duration: 750, ease: 'Cubic.easeOut' });
    }
    this.tweens.add({ targets: [this.bezel, this.seamGlow, this.seamCore], alpha: 0, duration: 200 });
    // unlatch jolt, then the doors part
    this.tweens.add({
      targets: this.doorL, x: { from: 0, to: -6 }, duration: 70, yoyo: true, onComplete: () => {
        this.tweens.add({ targets: this.doorL, x: -L.seam - 20, duration: 470, ease: 'Sine.easeInOut' });
        this.tweens.add({ targets: this.doorR, x: SW - L.seam + 20, duration: 470, ease: 'Sine.easeInOut' });
      },
    });
    this.tweens.add({ targets: this.doorR, x: { from: 0, to: 6 }, duration: 70, yoyo: true });
    // teal scanline sweeping down; below it the floor is still dim
    this.scanY = 0;
    this.tweens.add({
      targets: this, scanY: H, duration: 680, delay: 60, ease: 'Sine.easeInOut',
      onUpdate: () => this.drawScan(),
      onComplete: () => this.scene.stop(),
    });
  }

  drawScan() {
    const y = this.scanY;
    const g = this.scan.clear();
    g.fillStyle(0x000000, 0.62);
    g.fillRect(0, y, W, H - y);
    g.fillStyle(TEAL, 0.05);
    g.fillRect(0, y, W, H - y);
    g.fillStyle(0x000000, 0.25);
    for (let yy = y; yy < H; yy += 3) g.fillRect(0, yy, W, 1);
    g.fillStyle(TEAL, 0.12);
    g.fillRect(0, y - 30, W, 30);
    g.fillStyle(TEAL, 0.25);
    g.fillRect(0, y - 8, W, 8);
    g.fillStyle(0xdffff6, 0.95);
    g.fillRect(0, y - 1, W, 2);
  }

  // Weather or atmosphere outside the cabin window while riding.
  zoneFx(layer, L) {
    const [x0, y0, x1, y1] = L.win;
    const area = { x: { min: x0 - 40, max: x1 + 40 }, y: { min: y0 - 40, max: y0 } };
    if (L.fx === 'rain') {
      layer.add(this.add.particles(0, 0, 'fx_rain', {
        ...area, lifespan: 600, speedY: { min: 900, max: 1200 }, speedX: -220, rotate: 11, scale: { min: 1.5, max: 2.6 },
        alpha: { start: 0.5, end: 0.2 }, frequency: 10, quantity: 3,
      }));
    } else if (L.fx === 'papers') {
      layer.add(this.add.particles(0, 0, 'fx_shell', {
        x: area.x, y: { min: y1, max: y1 + 20 }, lifespan: 1400, speedY: { min: -420, max: -250 }, speedX: { min: -60, max: 60 },
        rotate: { start: 0, end: 540 }, scaleX: { min: 2, max: 4 }, scaleY: { min: 3, max: 5 }, tint: 0xf0ece0, alpha: 0.8,
        frequency: 90,
      }));
      layer.add(this.add.particles(0, 0, 'fx_dot', {
        x: area.x, y: area.y, lifespan: 500, speedY: { min: 300, max: 600 }, scale: { start: 0.4, end: 0 },
        blendMode: 'ADD', tint: [0xffd27a, 0xffffff], frequency: 220, quantity: 4,
      }));
    } else if (L.fx === 'mist') {
      layer.add(this.add.particles(0, 0, 'fx_dot', {
        x: area.x, y: { min: y0, max: y1 }, lifespan: 1500, speedY: { min: 200, max: 400 }, scale: { min: 4, max: 9 },
        alpha: { start: 0.12, end: 0 }, blendMode: 'ADD', tint: [TEAL, 0x9ffff0], frequency: 60,
      }));
    } else if (L.fx === 'strobe') {
      this.fxRect = this.add.rectangle(SW / 2, SH / 2, SW, SH, 0xff2a20).setBlendMode('ADD').setAlpha(0);
      layer.add(this.fxRect);
      layer.add(this.add.particles(0, 0, 'fx_dot', {
        x: area.x, y: area.y, lifespan: 500, speedY: { min: 400, max: 800 }, scale: { start: 0.4, end: 0 },
        blendMode: 'ADD', tint: [0xffb84d, 0xff5a4a], frequency: 120, quantity: 3,
      }));
    }
  }
}
