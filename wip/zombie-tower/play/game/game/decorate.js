// Set dressing for a floor: decals (oil, papers, blood...), theme extras
// (parking lines, carpet runner, helipad), and the lighting layer.
// Purely visual: nothing here collides or affects gameplay.

import { TILE, W, H, TOUCH, REDUCED } from '../config.js';
import { THEMES } from '../art/themes.js';
import { seeded } from '../art/pixel.js';

const UPRIGHT = new Set(['cone', 'chair', 'suitcase', 'wine', 'coffee']); // don't spin these

const cx = (c) => c * TILE + TILE / 2;

export function decorate(scene, map, theme, floorN, cars = []) {
  const th = THEMES[theme];
  const rand = seeded(floorN * 7349 + 11);
  const at = (c, r) => map[r]?.[c] ?? '#';
  const open = [];
  for (let r = 1; r < map.length - 1; r++) for (let c = 1; c < map[r].length - 1; c++) if (at(c, r) === '.') open.push([c, r]);

  // ---- theme extras (painted on the floor)
  const g = scene.add.graphics().setDepth(0.4);
  const used = new Set();
  if (theme === 'garage') {
    g.fillStyle(0xe8e2c8, 0.3);
    for (const car of cars) {
      if (car.horiz) {
        g.fillRect(car.x - 38, car.y - 19, 76, 2); g.fillRect(car.x - 38, car.y + 17, 76, 2); g.fillRect(car.x - 38, car.y - 19, 2, 38);
      } else {
        g.fillRect(car.x - 19, car.y - 38, 2, 76); g.fillRect(car.x + 17, car.y - 38, 2, 76); g.fillRect(car.x - 19, car.y + 36, 38, 2);
      }
    }
    for (const r of [4, 10]) if (at(12, r) === '.') { scene.add.image(cx(12), cx(r), 'decal_arrow').setDepth(0.45); used.add(`12,${r}`); }
  } else if (theme === 'lobby') {
    for (let r = 2; r <= 12; r++) if (at(12, r) === '.' || at(12, r) === 'B') { scene.add.image(cx(12), cx(r), 'carpet_runner').setDepth(0.35); used.add(`12,${r}`); }
  } else if (theme === 'rooftop') {
    scene.add.image(cx(12), cx(7), 'helipad').setDepth(0.35);
  }

  // ---- decals
  const entries = Object.entries(th.decals);
  const totalW = entries.reduce((s, [, w]) => s + w, 0);
  const pickKey = () => {
    let x = rand() * totalW;
    for (const [k, w] of entries) { x -= w; if (x <= 0) return k; }
    return entries[0][0];
  };
  const n = Math.min(open.length, 14 + Math.floor(rand() * 8));
  for (let i = 0; i < n; i++) {
    const [c, r] = open[Math.floor(rand() * open.length)];
    if (used.has(`${c},${r}`)) continue;
    used.add(`${c},${r}`);
    const key = pickKey();
    const img = scene.add.image(cx(c) + (rand() - 0.5) * 10, cx(r) + (rand() - 0.5) * 10, `decal_${key}`).setDepth(0.5);
    if (!UPRIGHT.has(key)) img.setAngle(Math.floor(rand() * 4) * 90);
    img.setFlipX(rand() < 0.5);
  }

  shadows(scene, map, cars);
  ambience(scene, theme, rand);
  lights(scene, map, th, rand);
}

// Soft contact shadows: a dark band below every wall face, and a pool under props and cars.
function shadows(scene, map, cars) {
  const at = (c, r) => map[r]?.[c] ?? '#';
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) {
      const ch = at(c, r);
      if (ch === '#' && at(c, r + 1) !== '#') scene.add.image(cx(c), cx(r) + TILE / 2 + 5, 'fx_wallshade').setDepth(0.6);
      if (ch === 'p' || ch === 'd' || ch === 'o') scene.add.image(cx(c) + 2, cx(r) + 11, 'fx_shadow').setScale(0.62, 0.55).setAlpha(0.5).setDepth(0.6);
    }
  }
  for (const car of cars) {
    scene.add.image(car.x + 2, car.y + 4, 'fx_shadow').setScale(car.horiz ? 1.45 : 0.8, car.horiz ? 1.3 : 2.4).setAlpha(0.55).setDepth(0.6);
  }
}

// Drifting particles that give each area some air: dust, spores, embers, gold flecks, rain.
const AMBIENCE = {
  garage: { tint: [0xb8bcc4], n: 1, speed: 6, alpha: 0.35, scale: [0.15, 0.3] },
  lobby: { tint: [0xffe2b0], n: 1, speed: 5, alpha: 0.4, scale: [0.15, 0.3] },
  office: { tint: [0xdfe8ff], n: 1, speed: 6, alpha: 0.3, scale: [0.15, 0.3] },
  labs: { tint: [0x3dffc5, 0x9ffff0], n: 1, speed: 9, alpha: 0.5, scale: [0.15, 0.35], rise: true, add: true },
  containment: { tint: [0xff6a3a, 0xffb84d], n: 1, speed: 14, alpha: 0.6, scale: [0.12, 0.25], rise: true, add: true },
  executive: { tint: [0xe8c060, 0xfff0b0], n: 1, speed: 5, alpha: 0.45, scale: [0.12, 0.25], add: true },
  rooftop: { rain: true },
};

function ambience(scene, theme, rand) {
  const a = AMBIENCE[theme];
  if (!a || !scene.textures.exists('fx_dot')) return;
  if (a.rain) {
    scene.add.particles(0, 0, 'fx_rain', {
      x: { min: -60, max: W + 60 }, y: -20, lifespan: 700, speedY: { min: 640, max: 760 }, speedX: -150,
      rotate: 12, alpha: TOUCH ? { start: 0.38, end: 0.15 } : { start: 0.55, end: 0.25 }, scale: { min: 0.7, max: 1.1 },
      frequency: 8, quantity: TOUCH ? 2 : 3, // lighter on phones: the action has to read through it
    }).setDepth(944);
    // splashes on the ground
    scene.add.particles(0, 0, 'fx_dot', {
      x: { min: 0, max: W }, y: { min: 0, max: H }, lifespan: 220, scale: { start: 0.05, end: 0.35 }, alpha: { start: 0.5, end: 0 },
      tint: 0xbcd4ff, frequency: 25, quantity: 2,
    }).setDepth(0.7);
    // distant lightning: a faint flash now and then
    const flash = () => {
      if (!scene.sys.isActive() || REDUCED) return; // no flashing with reduced motion
      scene.cameras.main.flash(160, 140, 160, 220, true);
      scene.time.delayedCall(220, () => scene.sys.isActive() && scene.cameras.main.flash(120, 120, 140, 200, true));
      scene.time.delayedCall(9000 + Math.random() * 12000, flash);
    };
    scene.time.delayedCall(5000 + rand() * 6000, flash);
    return;
  }
  scene.add.particles(0, 0, 'fx_dot', {
    x: { min: 0, max: W }, y: { min: 0, max: H }, lifespan: { min: 5000, max: 9000 },
    speedX: { min: -a.speed, max: a.speed }, speedY: a.rise ? { min: -a.speed * 1.6, max: -a.speed * 0.4 } : { min: -a.speed, max: a.speed },
    scale: { min: a.scale[0], max: a.scale[1] }, alpha: { values: [0, 1, 1, 0], interpolation: 'linear' },
    tint: a.tint, frequency: 140, quantity: a.n, blendMode: a.add ? 'ADD' : 'NORMAL', advance: 6000,
  }).setDepth(943).setAlpha(a.alpha);
}

function lights(scene, map, th, rand) {
  const dark = scene.add.renderTexture(0, 0, W, H).setOrigin(0, 0).setDepth(940);
  dark.texture.setFilter(0); // smooth (it's drawn at 2x)
  // darker rooms are capped so the characters always read. Computers now share the phone cap: at 0.52 the
  // garage's grey zombies were hard to pick out against its grey floor.
  dark.fill(th.dark, Math.min(th.darkAlpha, 0.42));
  const small = scene.make.image({ key: 'lightmask', add: false });
  const lamps = [];

  for (const r of th.lightGrid.rows) {
    for (const c of th.lightGrid.cols) {
      const x = cx(c) + (rand() - 0.5) * 12, y = cx(r) + (rand() - 0.5) * 12;
      dark.erase('lightmask', x - 112, y - 112);
      const glow = scene.add.image(x, y, 'glow').setTint(th.light).setAlpha(th.glow)
        .setBlendMode(Phaser.BlendModes.ADD).setDepth(1.5);
      lamps.push({ x, y, glow });
    }
  }

  // little pools of light around the stairs, spawn vents, and toxic spills
  map.forEach((row, r) => [...row].forEach((ch, c) => {
    const scale = ch === 'E' ? 0.55 : ch === 'h' ? 0.35 : ch === 'S' ? 0.28 : 0;
    if (!scale) return;
    small.setScale(scale).setPosition(cx(c), cx(r));
    dark.erase(small);
    const tint = ch === 'E' ? 0xffffff : 0x3dffc5;
    scene.add.image(cx(c), cx(r), 'glow').setTint(tint).setScale(scale).setAlpha(ch === 'E' ? 0.08 : 0.12)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1.5);
  }));
  small.destroy();

  // a couple of bad bulbs
  for (let i = 0; i < th.flicker && lamps.length; i++) {
    const L = lamps[Math.floor(rand() * lamps.length)];
    if (L.shade) continue;
    L.shade = scene.add.image(L.x, L.y, 'lightmask').setTint(0x000000).setAlpha(0).setDepth(940.5);
    const flicker = () => {
      if (!L.shade.active) return;
      let k = 0;
      const steps = 2 + Math.floor(Math.random() * 4);
      scene.time.addEvent({
        delay: 60 + Math.random() * 50, repeat: steps * 2 - 1, callback: () => {
          k++;
          const off = k % 2 === 1;
          L.shade.setAlpha(off ? 0.8 : 0);
          L.glow.setAlpha(off ? 0 : th.glow);
        },
      });
      scene.time.delayedCall(2500 + Math.random() * 6000, flicker);
    };
    scene.time.delayedCall(800 + Math.random() * 3000, flicker);
  }
  return dark;
}
