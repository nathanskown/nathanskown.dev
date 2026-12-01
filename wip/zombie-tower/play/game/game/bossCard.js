// Boss intro cards: the builder package's comic-page boss paintings (art/scenes, from 04_cutscenes), shown
// with a slow push-in, letterbox bars and the boss's name before the fight (and for the Founder's second form).
// The fight is frozen while the card is up; any key or tap skips it.

import { W, H, txt } from '../config.js';
import { loadImages } from '../art/assets.js';

export const BOSS_ART = {
  doorman: 'cs02_boss_doorman',
  manager: 'cs03_boss_manager',
  specimen: 'cs04_boss_specimen_zero',
  warden: 'cs05_boss_warden',
  founder: 'cs06_boss_founder',
  founder2: 'cs07_founder_p2_transform',
};

const texKey = (key) => `scene_${BOSS_ART[key]}`;

export function loadBossArt(scene, key) {
  if (BOSS_ART[key] && !scene.textures.exists(texKey(key))) scene.load.image(texKey(key), `art/scenes/${BOSS_ART[key]}.jpg`);
}

// Load a boss's painting outside the scene loader, so arriving on that floor does not wait on it.
export function ensureBossArt(game, keys) {
  const list = (keys || []).filter((k) => BOSS_ART[k]).map((k) => [texKey(k), `art/scenes/${BOSS_ART[k]}.jpg`]);
  if (!list.length || !game) return Promise.resolve();
  return loadImages(game, list, (key) => { if (game.textures.exists(key)) game.textures.get(key).setFilter(0); });
}

export function unloadBossArt(scene, keep = []) {
  for (const k of Object.keys(BOSS_ART)) if (!keep.includes(k) && scene.textures.exists(texKey(k))) scene.textures.remove(texKey(k));
}

// Show the card; calls `done` when it's gone. Freezes the Game scene meanwhile (scene.cinematic).
export function bossCard(scene, key, title, sub, ms = 2900, done = () => {}) {
  if (!scene.textures.exists(texKey(key))) { done(); return; }
  scene.textures.get(texKey(key)).setFilter(0);
  scene.cinematic = true;
  scene.physics.pause();
  const D = 2000;
  const parts = [];
  const add = (o) => { parts.push(o); return o; };

  const back = add(scene.add.rectangle(W / 2, H / 2, W, H, 0x000000).setDepth(D).setAlpha(0));
  const img = add(scene.add.image(W / 2, H / 2, texKey(key)).setDepth(D + 1).setAlpha(0));
  const k = Math.max(W / img.width, H / img.height);
  img.setScale(k * 1.02);
  const barH = 46;
  const top = add(scene.add.rectangle(W / 2, -barH / 2, W, barH, 0x000000).setDepth(D + 2));
  const bot = add(scene.add.rectangle(W / 2, H + barH / 2, W, barH, 0x000000).setDepth(D + 2));
  const name = add(txt(scene, W / 2 + 60, H - 30, title, 20, '#ff5f56', { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 6 }).setDepth(D + 3).setAlpha(0));
  const subT = add(txt(scene, W / 2, 24, sub, 9, '#3dffc5', { ox: 0.5, oy: 0.5 }).setDepth(D + 3).setAlpha(0));
  const flash = add(scene.add.rectangle(W / 2, H / 2, W, H, 0xffffff).setDepth(D + 4).setBlendMode('ADD').setAlpha(0));

  scene.tweens.add({ targets: back, alpha: 0.9, duration: 180 });
  scene.tweens.add({ targets: img, alpha: 1, duration: 260 });
  // slow push-in with a little drift: the comic page comes alive
  scene.tweens.add({ targets: img, scale: k * 1.1, x: W / 2 - 14, y: H / 2 - 6, duration: ms + 400, ease: 'Sine.easeOut' });
  scene.tweens.add({ targets: top, y: barH / 2, duration: 260, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: bot, y: H - barH / 2, duration: 260, ease: 'Cubic.easeOut' });
  scene.tweens.add({ targets: subT, alpha: 1, delay: 200, duration: 250 });
  scene.time.delayedCall(420, () => {
    flash.setAlpha(0.35);
    scene.tweens.add({ targets: flash, alpha: 0, duration: 220 });
    scene.cameras.main.shake(160, 0.006);
    scene.tweens.add({ targets: name, alpha: 1, x: W / 2, duration: 240, ease: 'Back.easeOut' });
  });

  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    scene.input.keyboard.off('keydown', skip);
    scene.input.off('pointerdown', skip);
    scene.tweens.add({
      targets: parts, alpha: 0, duration: 260, onComplete: () => {
        parts.forEach((p) => p.destroy());
        scene.cinematic = false;
        if (!scene.over) scene.physics.resume();
        done();
      },
    });
  };
  const started = scene.time.now;
  const skip = () => { if (scene.time.now - started > 600) end(); };
  scene.time.delayedCall(ms, end);
  scene.input.keyboard.on('keydown', skip);
  scene.input.on('pointerdown', skip);
}
