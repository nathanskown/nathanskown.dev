// Pause overlay (runs on top of the paused Game scene).

import { W, H, TEAL, TOUCH, HINT, txt, button } from '../config.js';
import { aimMode, setAimMode, controlsMode, setControlsMode } from '../game/aim.js';
import { setting, toggleSetting } from '../state/settings.js';
import { CREW_BY_ID } from '../data/crew.js';
import { TouchControls } from '../game/Touch.js';

export class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }

  create() {
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setInteractive();
    const run = this.scene.get('Game').run;
    const T = TOUCH; // phones: taller buttons and bigger text, so the layout is tighter
    txt(this, W / 2, T ? 22 : 60, 'PAUSED', 24, '#ffffff', { ox: 0.5, stroke: '#000', strokeThickness: 6 });
    button(this, W / 2, T ? 92 : 124, 'RESUME', () => this.resume(), { w: 300 });
    // controls: ONE THUMB, or TWO STICKS with auto aim or aim assist (one button cycles the three)
    // phones only: a computer always plays with keyboard and mouse, so the setting would do nothing there
    if (T) this.controlsRow(T);
    else txt(this, W / 2, 190, 'WASD MOVE · MOUSE AIM + SHOOT · R RELOAD · Q SWAP · SPACE SHOVE · F SUPER', 8, HINT, { ox: 0.5 });
    [['shake', 'SHAKE'], ['vibrate', 'VIBRATE'], ['numbers', 'NUMBERS']].forEach(([k, label], i) => {
      button(this, W / 2 - (T ? 256 : 200) + i * (T ? 256 : 200), T ? 268 : 244, `${label}: ${setting(k) ? 'ON' : 'OFF'}`, () => {
        toggleSetting(k);
        this.scene.restart();
      }, { w: T ? 240 : 184, h: 34, size: 8, color: setting(k) ? TEAL : 0x6b6580 });
    });
    button(this, W / 2 - 170, T ? 336 : 316, 'QUIT TO MENU', () => {
      this.scene.stop('Game');
      this.scene.start('Menu');
    }, { w: 300, color: 0x6b6580 });
    // the same way out every game on the site has: back to the Games page, with what gets kept spelled out below
    button(this, W / 2 + 170, T ? 336 : 316, 'BACK TO GAMES', () => { location.href = '/music/'; }, { w: 300, color: 0x6b6580 });
    txt(this, W / 2, T ? 372 : 346, run.daily ? 'LEAVING ENDS THIS TRY. YOUR SCORE SO FAR COUNTS' : run.mode === 'elevator' ? 'LEAVING ENDS THIS ELEVATOR RUN' : 'SAVED. CONTINUE LATER FROM THE START OF THIS FLOOR', 8, HINT, { ox: 0.5 });
    const crew = (run.crew || []).map((id) => `${CREW_BY_ID[id].name}: ${CREW_BY_ID[id].perk}`);
    if (crew.length && !T) txt(this, W / 2, 380, 'CREW\n' + crew.join('\n').toUpperCase(), 8, '#ffc27f', { ox: 0.5, align: 'center', lineSpacing: 4 });
    // phones: just the names (the perks are listed in full on a computer)
    if (crew.length && T) txt(this, W / 2, 400, 'CREW: ' + (run.crew || []).map((id) => CREW_BY_ID[id].name).join(', ').toUpperCase(), 8, '#ffc27f', { ox: 0.5, align: 'center', wrap: W - 40 });
    this.input.keyboard.once('keydown-ESC', () => this.resume());
  }

  controlsRow(T) {
    const one = controlsMode() === 'one', auto = aimMode() === 'auto';
    const label = one ? 'CONTROLS: ONE THUMB' : `CONTROLS: 2 STICKS · ${auto ? 'AUTO' : 'ASSIST'}`;
    button(this, W / 2, T ? 158 : 176, label, () => {
      if (one) { setControlsMode('twin'); setAimMode('auto'); }
      else if (auto) setAimMode('assist');
      else setControlsMode('one');
      this.restartGameControls();
    }, { w: T ? 420 : 340, color: 0xe8a020 });
    const hint = one ? 'DRAG TO MOVE, ROOK SHOOTS. FLICK = DASH, DOUBLE-TAP = SHOVE.'
      : auto ? 'LEFT THUMB MOVES. AIMS AND SHOOTS FOR YOU. RIGHT THUMB TAKES OVER.'
        : 'LEFT THUMB MOVES. RIGHT THUMB AIMS. SHOTS SNAP TO TARGETS.';
    txt(this, W / 2, T ? 194 : 202, hint, 8, HINT, { ox: 0.5, align: 'center', wrap: W - 40 });
  }

  // The touch controls are built when the floor starts: rebuild them for the new scheme, then redraw this menu.
  restartGameControls() {
    const g = this.scene.get('Game');
    if (g?.touch) {
      const on = g.touch.enabled;
      g.touch.destroy();
      g.touch.g.destroy();
      g.touch.labels.forEach((l) => l.destroy());
      g.touch = new TouchControls(g);
      if (on) g.touch.enable();
    }
    this.scene.restart();
  }

  resume() {
    this.scene.resume('Game');
    this.scene.stop();
  }
}
