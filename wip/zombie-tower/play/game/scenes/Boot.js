// Loads any real art from the manifest, then fills every missing key with placeholders.

import { REAL_ART, ICONS, PAINTED_FLOORS } from '../art/manifest.js';
import { SHEETS, IMAGES } from '../art/sheets.js';
import { defineAnims } from '../game/anim.js';
import { makePlaceholders } from '../art/placeholders.js';
import { makeFxTextures } from '../art/fx.js';
import { validateFloors } from '../data/floors.js';
import { loadChar, defineChar } from '../game/rig.js';
import { W, H } from '../config.js';
import { RES } from '../art/res.js';

// Only what the title screen and the first floors need; every other character loads in the background as
// you climb (scenes/Game.js), so the first visit stays a small download.
const START_CHARS = ['rook', 'shambler', 'valet'];

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.cameras.main.setZoom(RES).centerOn(W / 2, H / 2);
    const bar = this.add.rectangle(W / 2 - 150, H / 2, 0, 6, 0x3dffc5).setOrigin(0, 0.5);
    this.add.rectangle(W / 2, H / 2, 304, 10).setStrokeStyle(1, 0x6b6580);
    this.load.on('progress', (v) => bar.setSize(300 * v, 6));
    for (const k of START_CHARS) loadChar(this, k);
    for (const k of ICONS) this.load.image(`icon_${k}`, `art/icons/${k}.png`);
    for (const t of PAINTED_FLOORS) this.load.image(`pfloor_${t}`, `art/floors/${t}.jpg`);
    this.load.image('scene_key_art', 'art/scenes/key_art.jpg');
    for (const [key, path] of Object.entries(REAL_ART)) this.load.image(key, path);
    for (const [key, file] of Object.entries(IMAGES)) if (!REAL_ART[key]) this.load.image(key, file);
    for (const [key, s] of Object.entries(SHEETS)) {
      if (!REAL_ART[key]) this.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    }
    // a missing file just falls back to the placeholder
    this.load.on('loaderror', (f) => console.warn('[Zombie Tower] art missing, using placeholder:', f.key));
  }

  create() {
    makePlaceholders(this);
    makeFxTextures(this);
    defineAnims(this);
    for (const k of START_CHARS) defineChar(this, k);
    for (const k of ICONS) if (this.textures.exists(`icon_${k}`)) this.textures.get(`icon_${k}`).setFilter(0);
    for (const t of PAINTED_FLOORS) if (this.textures.exists(`pfloor_${t}`)) this.textures.get(`pfloor_${t}`).setFilter(0);
    validateFloors();
    this.scene.start('Menu');
  }
}
