// Title screen.

import { playIntro, INTRO_MB } from '../game/introVideo.js';
import { W, H, TEAL_HEX, MAX_BUILT_FLOOR, TOUCH, HINT, REDUCED, txt, button, menuKeys } from '../config.js';
import { charReady, charSprite } from '../game/rig.js';
import { loadCheckpoint, loadResume, newElevatorRun, newDailyRun, dayKey } from '../state/run.js';
import { loadMeta } from '../state/meta.js';
import { aimMode, controlsMode } from '../game/aim.js';
import { fadeIn, fadeOut } from '../game/motion.js';

// What the phone controls do, matching the aim mode on the pause screen.
export function phoneHint() {
  if (controlsMode() === 'one') return 'PHONE: DRAG ANYWHERE TO MOVE · ROOK SHOOTS FOR YOU · FLICK TO DASH';
  return aimMode() === 'auto'
    ? 'PHONE: LEFT THUMB MOVES · AUTO-AIM SHOOTS · DRAG RIGHT SIDE TO AIM'
    : 'PHONE: LEFT THUMB MOVES · RIGHT THUMB AIMS + SHOOTS';
}

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    fadeIn(this, 300);
    // a way back to the project page, on the title screen only
    const back = document.getElementById('back');
    if (back) { back.hidden = false; this.events.once('shutdown', () => { back.hidden = true; }); }
    if (this.textures.exists('scene_key_art')) {
      // the package's key art behind the menu, slowly drifting (still with reduced motion)
      this.textures.get('scene_key_art').setFilter(0);
      const art = this.add.image(W / 2, H / 2, 'scene_key_art');
      const k = Math.max(W / art.width, H / art.height);
      art.setScale(k * 1.04);
      if (!REDUCED) this.tweens.add({ targets: art, scale: k * 1.12, x: W / 2 + 12, duration: 22000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.add.rectangle(W / 2, H / 2, W, H, 0x0d0b12, 0.5);
    } else {
      this.add.tileSprite(W / 2, H / 2, W, H, 'floor_garage');
      this.add.rectangle(W / 2, H / 2, W, H, 0x0d0b12, 0.55);
    }

    // shuffling zombies across the bottom
    for (let i = 0; i < 5; i++) {
      const key = ['shambler', 'valet', 'shambler', 'valet', 'shambler'][i]; // the ones loaded at startup
      const y = H - 70 - (i % 2) * 18;
      const z = charReady(this, key) ? charSprite(this, -40 - i * 140, y + 30, key, 'walk', 'E', 1.6)
        : this.add.sprite(-40 - i * 140, y, key).setScale(2);
      this.tweens.add({ targets: z, x: W + 60, duration: 16000 + i * 1500, repeat: -1, delay: i * 900 });
      if (charReady(this, key)) { /* walking via charSprite */ } else if (this.anims.exists(`${key}_side`)) z.play(`${key}_side`);
      else this.tweens.add({ targets: z, scaleY: 2.15, yoyo: true, repeat: -1, duration: 300 + i * 40 });
    }
    this.add.image(W / 2, H / 2, 'vignette');

    // phones: buttons are taller, so everything sits a little higher
    const top = TOUCH ? 34 : 60;
    txt(this, W / 2, top, 'ZOMBIE', 40, '#ffffff', { ox: 0.5, stroke: '#000', strokeThickness: 8 });
    txt(this, W / 2, top + 52, 'TOWER', 40, TEAL_HEX, { ox: 0.5, stroke: '#000', strokeThickness: 8 });
    txt(this, W / 2, top + 108, 'FIGHT YOUR WAY UP 50 FLOORS', 10, '#e8e2d4', { ox: 0.5 });

    const meta = loadMeta();
    const today = meta.daily[dayKey()];
    const stats = [meta.wins ? `* TOWER CONQUERED${meta.wins > 1 ? ' x' + meta.wins : ''} *` : '', meta.best && !meta.wins ? `BEST FLOOR ${meta.best}` : '',
      meta.streak >= 5 ? `STREAK ${meta.streak}` : '', today ? `TODAY ${today.score}` : ''].filter(Boolean).join('  ·  ');
    if (stats) txt(this, W / 2, top + 132, stats, 8, '#ffe066', { ox: 0.5 });

    // Continue: the save from the start of your latest floor, else your last checkpoint.
    const res = loadResume();
    const cp = res && res.floor > 1 ? res : loadCheckpoint();
    const step = TOUCH ? 66 : 48;
    // two buttons to a row, so four choices (five with CONTINUE) fit on a phone
    const bw = TOUCH ? 250 : 220, bx = bw / 2 + 6;
    let y = TOUCH ? 222 : 232;
    const buttons = [];
    if (cp && cp.floor > 1) {
      const label = `CONTINUE · FLOOR ${Math.min(cp.floor, MAX_BUILT_FLOOR)}${cp.nightShift ? ' (NIGHT)' : ''}`;
      buttons.push(button(this, W / 2, y, label, () => this.startRun(cp), { w: bw * 2 + 12 }));
      y += step;
    }
    // The intro movie (INTRO_MB) plays only from the WATCH INTRO link, so the first load stays small.
    buttons.push(button(this, W / 2 - bx, y, 'NEW CLIMB', () => this.scene.start('Setup'), { w: bw }),
      button(this, W / 2 + bx, y, 'DAILY CLIMB', () => this.startRun(newDailyRun()), { w: bw, color: 0xffe066 }));
    y += step;
    buttons.push(button(this, W / 2 - bx, y, 'ELEVATOR RUN', () => this.startRun(newElevatorRun()), { w: bw, color: 0xe8a020 }),
      button(this, W / 2 + bx, y, 'RECORDS', () => this.scene.start('Records'), { w: bw, color: 0x6b6580 }));
    txt(this, W / 2, y + (TOUCH ? 38 : 30), 'DAILY: 10 FLOORS, THE SAME FOR EVERYONE TODAY', 8, '#ffe066', { ox: 0.5 });
    menuKeys(this, buttons);

    // replay the intro: top-right corner, with a thumb-sized tap area
    const label = `> WATCH INTRO · ${INTRO_MB} MB${REDUCED ? ' · FLASHING LIGHTS' : ''}`;
    const watch = txt(this, W - 14, 16, label, 8, TEAL_HEX, { ox: 1, oy: 0.5 });
    this.add.zone(W - 14 - watch.width / 2, 16, Math.max(watch.width + 20, 120), 44)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.intro());
    if (TOUCH) {
      txt(this, W / 2, H - 52, phoneHint(), 8, HINT, { ox: 0.5, align: 'center', wrap: W - 40 });
    } else {
      txt(this, W / 2, H - 34, 'WASD MOVE · MOUSE AIM + SHOOT · R RELOAD · Q SWAP · SPACE SHOVE · F SUPER', 8, HINT, { ox: 0.5 });
      txt(this, W / 2, H - 18, phoneHint(), 8, HINT, { ox: 0.5 });
    }
  }

  intro(next) {
    this.input.enabled = false;
    this.sound?.pauseAll?.();
    playIntro(() => {
      this.input.enabled = true;
      if (next) this.scene.start(next);
    });
  }

  startRun(run) {
    fadeOut(this, 250, () => {
      if (run.floor > MAX_BUILT_FLOOR) this.scene.start('End', { mode: 'victory', run });
      else this.scene.start('Game', { run });
    });
  }
}
