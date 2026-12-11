// Phone controls. Two schemes (pause menu, see controlsMode in game/aim.js):
//
//   ONE THUMB (default)
//     Drag anywhere to move (a floating stick appears under your thumb). Rook aims and fires on his own.
//     Flick (a quick swipe) to dash that way. Double-tap, or tap with a second finger while moving, to shove.
//     Buttons: SUPER (big, when the super meter is full) and SWAP.
//
//   TWO STICKS (the older layout)
//     Left half of the screen: drag to move. Right half: aim / fire (how depends on the aim mode, see game/aim.js).
//     Buttons: shove-dash (big), reload, swap.
//
// Buttons sit in the bottom-right corner. When the phone is wide enough that the game has black bars at the
// sides (80+ CSS px), they move out of the game into the right-hand bar (the #pad buttons in index.html), so they
// never cover the floor. Hidden until the first touch, so desktop players never see any of it.

import { W, H, TOUCH, TEAL, txt } from '../config.js';
import { PAUSE_HIT } from './Hud.js';
import { RES } from '../art/res.js';
import { controlsMode } from './aim.js';

// The canvas is RES x the 800x480 world; touch maths works in world units.
const toWorld = (p) => ({ id: p.id, x: p.x / RES, y: p.y / RES });

const SIDE_BAR_MIN = 80; // CSS px

const STICK_R = 46;
const D = 1100;

// One-thumb gestures (world px and ms)
const TAP_MS = 230;      // a press shorter than this that barely moved is a tap
const TAP_MOVE = 14;
const DOUBLE_MS = 320;   // two taps this close together = shove
const FLICK_MS = 260;    // a quick swipe released within this time...
const FLICK_MOVE = 30;   // ...that travelled at least this far = dash

export class TouchControls {
  constructor(scene) {
    this.scene = scene;
    this.mode = controlsMode();
    this.enabled = false;
    this.move = { x: 0, y: 0 };
    this.aim = { x: 0, y: 0, mag: 0 };
    this.movePtr = null;
    this.aimPtr = null;
    this.moveOrigin = null;
    this.aimOrigin = null;
    this.pressed = { reload: false, swap: false, melee: false, super: false };
    this.dashAng = null; // a flick's direction, read with the 'melee' press
    this.press = null;   // the move thumb's touch-down (for taps and flicks)
    this.lastTap = 0;
    this.superFill = 0;  // 0..1, drawn on the SUPER button

    this.g = scene.add.graphics().setDepth(D).setVisible(false);
    // in-game buttons (used when there are no side bars); bigger on phones so 16px labels fit
    const big = TOUCH ? 6 : 0;
    this.allButtons = this.mode === 'one'
      ? [
        { id: 'super', x: W - 70, y: H - 124, r: 40 + big, label: 'SUPER' },
        { id: 'swap', x: W - 52, y: H - 232, r: 28 + big * 1.5, label: 'SWAP' },
      ]
      : [
        { id: 'melee', x: W - 70, y: H - 124, r: 40 + big, label: 'SHOVE' },
        { id: 'reload', x: W - 172, y: H - 84, r: 28 + big * 1.5, label: 'RELOAD' },
        { id: 'swap', x: W - 52, y: H - 232, r: 28 + big * 1.5, label: 'SWAP' },
      ];
    this.buttons = this.allButtons;
    this.labels = this.buttons.map((b) =>
      txt(scene, b.x, b.y + 1, b.label, 8, '#ffffff', { ox: 0.5, oy: 0.5 }).setDepth(D + 1).setVisible(false));

    scene.input.addPointer(2);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);

    // side-bar buttons (index.html shows the ones for this scheme)
    this.pad = document.getElementById('pad');
    if (this.pad) this.pad.dataset.mode = this.mode;
    this.padSuper = this.pad?.querySelector('[data-act="super"]');
    this.padDown = (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b || !this.enabled) return;
      e.preventDefault();
      this.pressed[b.dataset.act] = true;
    };
    this.pad?.addEventListener('pointerdown', this.padDown);
    this.layout = () => this.place();
    scene.scale.on('resize', this.layout);
    window.addEventListener('resize', this.layout);
    scene.events.on('pause', this.layout);
    scene.events.on('resume', this.layout);
  }

  get oneThumb() { return this.mode === 'one'; }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.g.setVisible(true);
    this.place();
  }

  // Buttons in the side bar when it is wide enough, otherwise in the game.
  place() {
    const canvas = this.scene.game.canvas;
    const bar = canvas ? (window.innerWidth - canvas.getBoundingClientRect().width) / 2 : 0;
    this.side = !!this.pad && bar >= SIDE_BAR_MIN;
    const live = this.enabled && this.scene.scene.isActive();
    if (this.pad) {
      this.pad.hidden = !(this.side && live);
      this.pad.style.width = `${Math.floor(bar)}px`;
    }
    this.buttons = this.side ? [] : this.allButtons;
    this.labels.forEach((l) => l.setVisible(this.enabled && !this.side));
  }

  onDown(ptr) {
    if (!ptr.wasTouch) return;
    const p = toWorld(ptr);
    this.enable();
    // ignore the HUD pause button area
    if (p.x > W - PAUSE_HIT && p.y < PAUSE_HIT) return;
    const btn = this.buttons.find((b) => Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 10);
    if (btn) { this.pressed[btn.id] = true; btn.down = p.id; return; }
    if (this.oneThumb) {
      if (this.movePtr === null) {
        this.movePtr = p.id;
        this.moveOrigin = { x: p.x, y: p.y };
        this.press = { x: p.x, y: p.y, t: performance.now(), far: 0 };
      } else {
        this.pressed.melee = true; // a second finger while moving: shove right away
        this.dashAng = null;
      }
      return;
    }
    if (p.x < W / 2 && this.movePtr === null) {
      this.movePtr = p.id;
      this.moveOrigin = { x: p.x, y: p.y };
    } else if (p.x >= W / 2 && this.aimPtr === null) {
      this.aimPtr = p.id;
      this.aimOrigin = { x: p.x, y: p.y };
    }
  }

  onMove(ptr) {
    const p = toWorld(ptr);
    if (p.id === this.movePtr) {
      const v = this.vec(this.moveOrigin, p);
      this.move = { x: v.x, y: v.y };
      if (this.press) this.press.far = Math.max(this.press.far, Math.hypot(p.x - this.press.x, p.y - this.press.y));
    } else if (p.id === this.aimPtr) {
      const v = this.vec(this.aimOrigin, p);
      this.aim = v;
    }
  }

  onUp(ptr) {
    const p = toWorld(ptr);
    if (p.id === this.movePtr) {
      if (this.oneThumb && this.press) this.gesture(p);
      this.movePtr = null; this.move = { x: 0, y: 0 }; this.press = null;
    }
    if (p.id === this.aimPtr) { this.aimPtr = null; this.aim = { x: 0, y: 0, mag: 0 }; }
    for (const b of this.buttons) if (b.down === p.id) b.down = null;
  }

  // One thumb: what did that touch mean? A quick swipe dashes, two quick taps shove.
  gesture(up) {
    const now = performance.now();
    const ms = now - this.press.t;
    const dx = up.x - this.press.x, dy = up.y - this.press.y;
    const dist = Math.hypot(dx, dy);
    if (ms < FLICK_MS && dist >= FLICK_MOVE) {
      this.pressed.melee = true;
      this.dashAng = Math.atan2(dy, dx);
      this.lastTap = 0;
    } else if (ms < TAP_MS && this.press.far < TAP_MOVE) {
      if (now - this.lastTap < DOUBLE_MS) { this.pressed.melee = true; this.dashAng = null; this.lastTap = 0; }
      else this.lastTap = now;
    }
  }

  vec(o, p) {
    let dx = p.x - o.x, dy = p.y - o.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) { // drag the base along so the stick stays responsive
      o.x = p.x - (dx / len) * STICK_R;
      o.y = p.y - (dy / len) * STICK_R;
      dx = p.x - o.x; dy = p.y - o.y;
    }
    const mag = Math.min(1, len / STICK_R);
    return { x: (dx / STICK_R), y: (dy / STICK_R), mag };
  }

  // One-shot button presses (cleared once read).
  take(id) {
    const v = this.pressed[id];
    this.pressed[id] = false;
    return v;
  }

  // The direction of the flick that asked for this dash (null: dash the usual way). Cleared once read.
  takeDashAng() {
    const a = this.dashAng;
    this.dashAng = null;
    return a;
  }

  get firing() { return this.aimPtr !== null && this.aim.mag > 0.35; }

  setSuper(fill) {
    this.superFill = fill;
    this.padSuper?.classList.toggle('ready', fill >= 1);
    if (this.padSuper) this.padSuper.style.setProperty('--fill', `${Math.round(fill * 100)}%`);
  }

  draw(time = 0) {
    if (!this.enabled) return;
    const g = this.g;
    g.clear();
    const stick = (o, v) => {
      g.fillStyle(0xffffff, 0.08).fillCircle(o.x, o.y, STICK_R);
      g.lineStyle(2, 0xffffff, 0.25).strokeCircle(o.x, o.y, STICK_R);
      g.fillStyle(0xffffff, 0.35).fillCircle(o.x + v.x * STICK_R, o.y + v.y * STICK_R, 18);
    };
    if (this.movePtr !== null) stick(this.moveOrigin, this.move);
    if (this.aimPtr !== null) stick(this.aimOrigin, this.aim);
    for (const b of this.buttons) {
      if (b.id === 'super') {
        const ready = this.superFill >= 1;
        g.fillStyle(ready ? TEAL : 0x14111c, ready ? 0.35 + 0.15 * Math.abs(Math.sin(time / 200)) : 0.55).fillCircle(b.x, b.y, b.r);
        // charge shown as a teal arc around the edge
        if (this.superFill > 0) {
          g.lineStyle(4, TEAL, ready ? 1 : 0.8).beginPath();
          g.arc(b.x, b.y, b.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.superFill), false).strokePath();
        }
        g.lineStyle(2, 0xffffff, ready ? 0.8 : 0.35).strokeCircle(b.x, b.y, b.r);
        continue;
      }
      g.fillStyle(b.down != null ? 0x3dffc5 : 0x14111c, b.down != null ? 0.5 : 0.55).fillCircle(b.x, b.y, b.r);
      g.lineStyle(2, 0xffffff, 0.35).strokeCircle(b.x, b.y, b.r);
    }
  }

  destroy() {
    if (this.pad) this.pad.hidden = true;
    this.pad?.removeEventListener('pointerdown', this.padDown);
    this.scene.scale.off('resize', this.layout);
    window.removeEventListener('resize', this.layout);
    this.scene.events.off('pause', this.layout);
    this.scene.events.off('resume', this.layout);
    const i = this.scene.input;
    i.off('pointerdown', this.onDown, this);
    i.off('pointermove', this.onMove, this);
    i.off('pointerup', this.onUp, this);
    i.off('pointerupoutside', this.onUp, this);
  }
}
