// Pre-rendered 8-direction characters (src/art/chars.js). A Rig is a separate sprite drawn on top of a
// game object (player, zombie, boss). The game object keeps its old size, physics body and gameplay; it
// is just hidden, and the rig copies its position, depth, alpha, tint, scale and angle every frame.

import { CHARS } from '../art/chars.js';
import { RES } from '../art/res.js';
import { assetUrl, sheetFile } from '../art/assets.js';

const DIR_BY_OCTANT = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']; // octant 0 = east, clockwise (y points down)
const LINEAR = 0; // Phaser.Textures.FilterMode.LINEAR

const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const tex = (key, anim) => `${key}__${anim}`;
const animKey = (key, anim, dir) => `${key}__${anim}_${dir}`;

export const BOSS_CHARS = Object.keys(CHARS).filter((k) => CHARS[k].boss);
export const REGULAR_CHARS = Object.keys(CHARS).filter((k) => !CHARS[k].boss);

// Ready = every animation of the character is loaded (a zombie never walks around frozen on its idle pose).
export function charReady(scene, key) {
  const c = CHARS[key];
  return !!c && Object.keys(c.anims).every((name) => scene.anims.exists(animKey(key, name, c.dirs[0])));
}

// Queue a character's sheets on a scene's loader (Boot's preload only: the title screen needs them right away).
export function loadChar(scene, key) {
  const c = CHARS[key];
  if (!c) return;
  for (const [name, a] of Object.entries(c.anims)) {
    if (!scene.textures.exists(tex(key, name))) {
      scene.load.spritesheet(tex(key, name), sheetFile(a.file), { frameWidth: a.cell, frameHeight: a.cell });
    }
  }
}

// Everything else loads in the background, outside any scene (scenes restart between floors and would cancel
// their own loader). ensureChars() starts what's missing and resolves once all of it is ready to use.
const loading = new Map(); // character key -> Promise

export function ensureChars(game, keys) {
  return Promise.all(keys.filter((k) => CHARS[k]).map((key) => {
    if (loading.has(key)) return loading.get(key);
    const scene = game.scene.getScenes(false)[0];
    if (charReady(scene, key)) return Promise.resolve();
    const c = CHARS[key];
    const p = Promise.all(Object.entries(c.anims).map(([name, a]) => new Promise((done) => {
      if (game.textures.exists(tex(key, name))) { done(); return; }
      const img = new Image();
      img.onload = () => {
        if (!game.textures.exists(tex(key, name))) game.textures.addSpriteSheet(tex(key, name), img, { frameWidth: a.cell, frameHeight: a.cell });
        done();
      };
      img.onerror = () => { console.warn('[Zombie Tower] could not load', a.file); done(); };
      img.src = assetUrl(sheetFile(a.file));
    }))).then(() => { defineChar(scene, key); loading.delete(key); });
    loading.set(key, p);
    return p;
  }));
}

// After loading: smooth filtering (these are painted 3D renders, not pixel art) and one animation per direction.
export function defineChar(scene, key) {
  const c = CHARS[key];
  if (!c || !scene.textures.exists(tex(key, 'idle'))) return false;
  for (const [name, a] of Object.entries(c.anims)) {
    if (!scene.textures.exists(tex(key, name))) continue;
    scene.textures.get(tex(key, name)).setFilter(LINEAR);
    c.dirs.forEach((dir, r) => {
      const k = animKey(key, name, dir);
      if (scene.anims.exists(k)) return;
      scene.anims.create({
        key: k,
        frames: scene.anims.generateFrameNumbers(tex(key, name), { start: r * a.frames, end: r * a.frames + a.frames - 1 }),
        frameRate: 1000 / a.ms,
        repeat: a.loop ? -1 : 0,
      });
    });
  }
  return true;
}

// Free a character's memory (bosses, once their floor is over).
export function unloadChar(scene, key) {
  const c = CHARS[key];
  if (!c || loading.has(key)) return;
  for (const name of Object.keys(c.anims)) {
    c.dirs.forEach((dir) => scene.anims.remove(animKey(key, name, dir)));
    if (scene.textures.exists(tex(key, name))) scene.textures.remove(tex(key, name));
  }
}

export function dirFrom(vx, vy) {
  const oct = Math.round(Math.atan2(vy, vx) / (Math.PI / 4));
  return DIR_BY_OCTANT[(oct + 8) % 8];
}

const DIR_ANGLE = Object.fromEntries(DIR_BY_OCTANT.map((d, i) => [d, i * (Math.PI / 4)]));
const HYSTERESIS = Math.PI / 8 + 0.16; // ~31 degrees: stay on a direction until clearly past the boundary

// Like dirFrom, but sticks to the current direction near the boundary (no flicker between two facings).
function dirSticky(cur, vx, vy) {
  const ang = Math.atan2(vy, vx);
  if (cur in DIR_ANGLE) {
    let d = Math.abs(ang - DIR_ANGLE[cur]) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < HYSTERESIS) return cur;
  }
  return dirFrom(vx, vy);
}

// A plain decorative sprite (menu, end screen) playing one animation in one direction.
export function charSprite(scene, x, y, key, anim, dir, scale = 1) {
  const a = CHARS[key].anims[anim];
  const s = scene.add.sprite(x, y, tex(key, anim)).setOrigin(a.ground[0] / a.cell, a.ground[1] / a.cell).setScale(scale * a.scale);
  s.play(animKey(key, anim, dir));
  return s;
}

export class Rig {
  constructor(host, key) {
    const scene = host.scene;
    this.host = host;
    this.scene = scene;
    this.dir = 'S';
    this.anim = '';
    this.lockUntil = 0;
    this.sheetScale = 1 / RES;
    this.dead = false;
    this.shadow = scene.textures.exists('fx_shadow') ? scene.add.image(host.x, host.y, 'fx_shadow') : null;
    // readability ring at the feet, above the room's darkness: teal for Rook (also above blackout), faint for zombies
    const hero = key === 'rook';
    this.ring = scene.textures.exists('fx_ring') ? scene.add.image(host.x, host.y, 'fx_ring').setBlendMode('ADD')
      .setTint(hero ? 0x3dffc5 : 0xe8e2d4).setDepth(hero ? 949 : 942) : null;
    this.ringAlpha = hero ? 0.85 : 0.22;
    this.hero = hero;
    if (hero) {
      // Rook must be easy to find in a crowd at phone size: a soft teal pool of light at his feet, and a small
      // teal arrow over his head when zombies crowd him (and for the first moments of each floor).
      this.pool = scene.textures.exists('fx_glow') ? scene.add.image(host.x, host.y, 'fx_glow').setBlendMode('ADD')
        .setTint(0x3dffc5).setDepth(948) : null;
      this.mark = scene.textures.exists('fx_chevron') ? scene.add.image(host.x, host.y, 'fx_chevron').setTint(0x3dffc5)
        .setDepth(960).setAlpha(0) : null;
      this.markUntil = scene.time.now + 2500;
      this.markAlpha = 0;
      this.crowdCheck = 0;
    }
    this.spr = scene.add.sprite(host.x, host.y, tex(key, 'idle'));
    this.setKey(key);
    host.setVisible(false); // the old sprite still exists for physics; the rig is what you see
    if (!scene.rigs) {
      scene.rigs = new Set();
      const sync = () => { for (const r of scene.rigs) r.sync(); };
      scene.events.on('postupdate', sync);
      scene.events.once('shutdown', () => { scene.events.off('postupdate', sync); scene.rigs = null; });
    }
    scene.rigs.add(this);
    host.once('destroy', () => this.destroy());
  }

  setKey(key) {
    this.key = key;
    this.c = CHARS[key];
    this.anim = '';
    this.lockUntil = 0;
    const w = this.c.anims.walk || this.c.anims.idle;
    // figure height in world px, and how fast the walk cycle carries the feet (so legs match real speed)
    this.figure = w.ground[1] * w.scale;
    this.strideSpeed = w ? (this.figure * 1.25) / ((w.frames * w.ms) / 1000) : 60;
    this.show('idle');
  }

  has(name) { return !!this.c.anims[name]; }

  // Switch animation/direction without restarting a loop that's already playing.
  show(name, restart = false) {
    if (!this.has(name)) return false;
    const a = this.c.anims[name];
    const k = animKey(this.key, name, this.dir);
    if (!this.scene.anims.exists(k)) return false;
    if (this.anim !== name) { this.spr.setOrigin(a.ground[0] / a.cell, a.ground[1] / a.cell); this.sheetScale = a.scale; }
    const cur = this.spr.anims.currentAnim;
    if (restart || cur?.key !== k) {
      // keep the walk cycle in step when only the direction changes
      const progress = !restart && this.anim === name && cur ? this.spr.anims.getProgress() : 0;
      this.spr.play(k);
      if (progress > 0 && a.loop) this.spr.anims.setProgress(progress);
    }
    this.anim = name;
    return true;
  }

  face(vx, vy) {
    if (vx || vy) this.dir = dirSticky(this.dir, vx, vy);
  }

  // Walk/idle toward (vx, vy). `faceX/faceY` (optional) overrides which way the body points.
  loco(vx, vy, time, still = 6, faceX, faceY) {
    if (this.dead || time < this.lockUntil) return;
    const moving = Math.hypot(vx, vy) >= still;
    if (faceX !== undefined) this.face(faceX, faceY);
    else if (moving) this.face(vx, vy);
    this.show(moving ? 'walk' : 'idle');
  }

  hold(ax, ay, time) {
    if (this.dead || time < this.lockUntil) return;
    this.face(ax, ay);
    this.show('idle');
  }

  // One-off animation stretched to `ms` (or its natural length); walking is locked out meanwhile.
  play(name, ms, time, opts = {}) {
    if (this.dead || !this.has(name)) return false;
    const a = this.c.anims[name];
    if (opts.faceX !== undefined) this.face(opts.faceX, opts.faceY);
    const k = animKey(this.key, name, this.dir);
    if (!this.scene.anims.exists(k)) return false;
    this.spr.setOrigin(a.ground[0] / a.cell, a.ground[1] / a.cell);
    this.sheetScale = a.scale;
    const natural = a.frames * a.ms;
    const frameRate = opts.loop || !ms ? 1000 / a.ms : Math.min(60, a.frames / (ms / 1000));
    this.spr.play({ key: k, repeat: opts.loop ? -1 : 0, frameRate });
    this.anim = name;
    this.lockUntil = time + (ms || natural);
    return true;
  }

  // Freeze on the first frame of an animation (bosses winding up).
  freeze(name, ms, time) {
    if (this.dead || !this.show(name, true)) return;
    this.spr.anims.pause(this.spr.anims.currentAnim.frames[0]);
    this.lockUntil = time + ms;
  }

  die() {
    if (this.dead) return;
    if (this.has('death')) this.show('death', true);
    this.dead = true;
    this.lockUntil = Infinity;
  }

  sync() {
    const h = this.host, s = this.spr;
    if (!h.active) return;
    const b = h.body;
    // feet: bottom of the physics circle (falls back to the sprite position)
    const fx = b ? b.center.x : h.x;
    const fy = b ? b.center.y + b.halfHeight * 0.8 : h.y;
    s.setPosition(fx, fy);
    s.setDepth(h.depth);
    s.setAlpha(h.alpha);
    s.setAngle(h.angle);
    s.setScale(h.scaleX * this.sheetScale, h.scaleY * this.sheetScale);
    s.setVisible(h.rigHidden !== true);
    // walk cycle speed follows how fast the body really moves (no sliding or moonwalking feet)
    if (this.anim === 'walk' && b && !this.dead) {
      const v = Math.hypot(b.velocity.x, b.velocity.y) / Math.max(0.3, Math.abs(h.scaleX));
      s.anims.timeScale = Math.min(2.2, Math.max(0.55, v / this.strideSpeed));
      // walking backwards (aiming one way, moving the other): run the cycle backwards
      const d = DIR_ANGLE[this.dir];
      s.anims.inReverse = v > 5 && (Math.cos(d) * b.velocity.x + Math.sin(d) * b.velocity.y) < -0.35 * v;
    } else if (s.anims.timeScale !== 1) s.anims.timeScale = 1;
    if (this.shadow) {
      const sh = this.shadow;
      const k = (this.figure / 64) * Math.abs(h.scaleX);
      sh.setPosition(fx, fy - 1).setScale(k * 1.15, k * 0.9).setDepth(h.depth - 0.5);
      sh.setAlpha(h.alpha * (this.dead ? 0.35 : 0.55)).setVisible(h.rigHidden !== true);
    }
    if (this.ring) {
      const k = (this.figure / 64) * Math.abs(h.scaleX);
      const big = this.hero ? 1.2 : 1;
      this.ring.setPosition(fx, fy - 1).setScale(k * 1.05 * big, k * 0.8 * big)
        .setAlpha(this.dead ? 0 : h.alpha * this.ringAlpha).setVisible(h.rigHidden !== true && !this.dead);
    }
    if (this.hero) this.syncHero(h, fx, fy);
    if (h.isTinted) {
      s.tintFill = h.tintFill;
      s.setTint(h.tintTopLeft);
    } else if (s.isTinted) s.clearTint();
  }

  syncHero(h, fx, fy) {
    const show = h.rigHidden !== true && !this.dead;
    const k = (this.figure / 64) * Math.abs(h.scaleX);
    this.pool?.setPosition(fx, fy - 2).setScale(k * 1.5, k * 0.7).setAlpha(show ? h.alpha * 0.3 : 0).setVisible(show);
    if (!this.mark) return;
    const now = this.scene.time.now;
    // count zombies close to Rook a few times a second (not every frame)
    if (now >= this.crowdCheck) {
      this.crowdCheck = now + 200;
      let near = 0;
      const zs = this.scene.zombies?.getChildren?.() || [];
      for (const z of zs) {
        if (z.active && z.alive !== false && z.body && Math.abs(z.body.center.x - fx) < 90 && Math.abs(z.body.center.y - fy) < 90) near++;
      }
      this.crowded = near >= 3;
    }
    const want = show && (this.crowded || now < this.markUntil) ? 1 : 0;
    this.markAlpha += (want - this.markAlpha) * 0.15;
    const bob = STILL ? 0 : Math.sin(now / 180) * 2;
    const top = fy - this.figure * Math.abs(h.scaleX) - 9;
    this.mark.setPosition(fx, top + bob).setAlpha(this.markAlpha * 0.95).setVisible(this.markAlpha > 0.02);
  }

  destroy() {
    this.scene.rigs?.delete(this);
    // while the scene shuts down, its display list destroys everything itself; removing sprites from it
    // mid-loop would skip entries and crash
    if (this.scene.sys.settings.status >= Phaser.Scenes.SHUTDOWN) return;
    this.shadow?.destroy();
    this.ring?.destroy();
    this.pool?.destroy();
    this.mark?.destroy();
    this.spr.destroy();
  }
}

// Attach a rig if the character's art is loaded; returns null otherwise (placeholder stays visible).
export function makeRig(host, key) {
  return charReady(host.scene, key) ? new Rig(host, key) : null;
}
