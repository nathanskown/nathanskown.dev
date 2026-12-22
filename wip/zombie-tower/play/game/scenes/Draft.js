// Between floors: pick 1 of 3 cards (gear after normal floors, perks after bosses).

import { W, H, TEAL, TEAL_HEX, MAX_BUILT_FLOOR, TOUCH, HINT, LOCKED, REDUCED, txt, button } from '../config.js';
import { iconKey } from '../art/manifest.js';
import { fadeIn, fadeOut } from '../game/motion.js';
import { gearDraft, perkDraft, needsReplaceChoice, applyCard } from '../game/cards.js';
import { derived, saveCheckpoint, isElevator, runSeed, ELEVATOR_PERK_AFTER } from '../state/run.js';
import { MOD_BY_ID } from '../data/mods.js';
import { CREW_BY_ID } from '../data/crew.js';
import { withSeed } from '../state/rng.js';
import { WEAPONS } from '../data/weapons.js';
import { themeFor, FLOORS } from '../data/floors.js';
import { ARMOR } from '../data/armor.js';

const KIND_COLOR = { weapon: 0xff8a2a, armor: 0x66a3ff, perk: TEAL, mod: 0xc77dff };
const KIND_HEX = { weapon: '#ff8a2a', armor: '#66a3ff', perk: TEAL_HEX, mod: '#c77dff' };

export class DraftScene extends Phaser.Scene {
  constructor() { super('Draft'); }

  init(data) {
    this.run = data.run;
    this.kind = data.kind; // 'gear' | 'perk'
    this.second = !!data.second; // Elevator Run: second pick after the same stop
    this.locked = false;
    this.replacePanel = null; // the scene object is reused between drafts
    this.overLift = !!data.overLift || (this.scene.isActive('Lift') && this.scene.get('Lift').phase === 'draft');
  }

  // Fade this scene in/out. Over the elevator, fade only the cards (the doors stay visible behind them).
  // (with reduced motion on, both switch at once)
  fadeIn(ms) {
    if (this.overLift && !REDUCED) { this.cameras.main.setAlpha(0); this.tweens.add({ targets: this.cameras.main, alpha: 1, duration: ms }); }
    else { this.cameras.main.setAlpha(1); fadeIn(this, ms); }
  }

  fadeOut(ms, then) {
    if (this.overLift && !REDUCED) this.tweens.add({ targets: this.cameras.main, alpha: 0, duration: ms, onComplete: then });
    else fadeOut(this, ms, then);
  }

  // On to the next floor: ride the elevator if it's waiting, else start the floor directly.
  toGame(run) {
    if (this.overLift && this.scene.isActive('Lift')) {
      this.scene.get('Lift').rideTo(run);
      this.scene.stop();
    } else this.scene.start('Game', { run });
  }

  create() {
    this.fadeIn(250);
    if (this.overLift) this.add.rectangle(W / 2, H / 2, W, H, 0x0d0b12, 0.55);
    else {
      this.add.tileSprite(W / 2, H / 2, W, H, `floor_${themeFor(Math.min(50, this.run.floor + 1))}`).setAlpha(0.25);
      this.add.rectangle(W / 2, H / 2, W, H, 0x0d0b12, 0.7);
    }

    const isPerk = this.kind === 'perk';
    const elev = isElevator(this.run);
    const head = isPerk && !elev ? 'BOSS DEFEATED' : elev ? `STOP ${this.run.step + 1} CLEARED` : `FLOOR ${this.run.floor} CLEARED`;
    txt(this, W / 2, TOUCH ? 12 : 34, head, 18, isPerk ? '#ff8a2a' : '#ffffff', { ox: 0.5 });
    const sub = isPerk ? 'CHOOSE A PERK' : elev ? `PICK ${this.second ? 2 : 1} OF 2` : 'CHOOSE ONE: WEAPON, ARMOR OR MOD';
    txt(this, W / 2, TOUCH ? 38 : 64, sub, 10, TEAL_HEX, { ox: 0.5 });

    const nextFloor = elev ? this.run.route[this.run.step + 1] || this.run.floor : this.run.floor + 1;
    const cards = withSeed(runSeed(this.run, `${this.kind}${this.second ? 2 : 1}`), () => (isPerk ? perkDraft(this.run)
      : gearDraft(this.run, elev ? Math.max(nextFloor, this.run.step * 2 + 2) : nextFloor)));
    if (!cards.length) { this.proceed(); return; }

    if (TOUCH) {
      // Phones: one card per row, full width, so the text can be 16px.
      const rh = 114, gap = 6;
      cards.forEach((card, i) => this.makeRow(card, W / 2, 62 + rh / 2 + i * (rh + gap), W - 24, rh, i));
    } else {
      const cw = 224, ch = 270, gap = 20;
      const total = cards.length * cw + (cards.length - 1) * gap;
      cards.forEach((card, i) => {
        const x = (W - total) / 2 + cw / 2 + i * (cw + gap);
        this.makeCard(card, x, 96 + ch / 2, cw, ch, i);
      });
    }

    // hotkeys 1-3
    this.input.keyboard.on('keydown', (e) => {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= cards.length && !this.replacePanel) this.choose(cards[n - 1]);
    });

    // footer: current loadout
    const w = this.run.weapons.map((s) => (s ? `${WEAPONS[s.id].name} L${s.lvl}` : '—')).join('  |  ');
    const a = Object.values(this.run.armor).filter(Boolean).map((p) => `${ARMOR[p.id].name} L${p.lvl}`).join(', ') || 'none';
    const mods = (this.run.mods || []).map((m) => `${MOD_BY_ID[m.id].name} L${m.lvl}`).join(', ') || 'none';
    const crew = (this.run.crew || []).map((id) => CREW_BY_ID[id].name).join(', ');
    const foot = isPerk ? (elev ? 'FULL HEAL AFTER THIS PICK' : 'CHECKPOINT SAVES AFTER THIS PICK · FULL HEAL')
      : elev && !this.second ? 'ONE MORE PICK AFTER THIS' : 'YOU HEAL 25% AFTER PICKING';
    if (TOUCH) { // phones: the cards fill the screen, so just the note (each card compares against your gear)
      txt(this, W / 2, H - 22, foot, 8, '#4ade80', { ox: 0.5 });
      return;
    }
    txt(this, W / 2, H - 98, `GUNS: ${w}`, 8, HINT, { ox: 0.5 });
    txt(this, W / 2, H - 82, `ARMOR: ${a}`, 8, HINT, { ox: 0.5 });
    txt(this, W / 2, H - 66, `MODS: ${mods}`, 8, '#c77dff', { ox: 0.5 });
    if (crew) txt(this, W / 2, H - 50, `CREW: ${crew}`, 8, '#ffc27f', { ox: 0.5 });
    txt(this, W / 2, H - 16, foot, 8, '#4ade80', { ox: 0.5 });
  }

  makeCard(card, x, y, w, h, i) {
    const color = KIND_COLOR[card.kind];
    const c = this.add.container(x, y);
    const bg = this.add.rectangle(0, 0, w, h, 0x14111c, 1).setStrokeStyle(3, color);
    const band = this.add.rectangle(0, -h / 2 + 14, w - 6, 22, color, 0.25);
    const tag = card.kind === 'perk' ? 'PERK'
      : `${card.kind.toUpperCase()} · ${card.upgrade ? `UPGRADE L${card.toLvl}` : card.toLvl > 1 ? `NEW L${card.toLvl}` : 'NEW'}`;
    const tagT = txt(this, 0, -h / 2 + 14, tag, 8, KIND_HEX[card.kind], { ox: 0.5, oy: 0.5 });
    const icon = this.add.image(0, -h / 2 + 76, iconKey(this, card.icon));
    if (icon.texture.key.startsWith('icon_')) icon.setScale(Math.min(100 / icon.width, 62 / icon.height));
    else icon.setScale(card.kind === 'weapon' ? 96 / icon.width : 2.4);
    const title = txt(this, 0, -h / 2 + 122, card.title.toUpperCase(), 10, '#ffffff', { ox: 0.5, align: 'center', wrap: w - 20 });
    const desc = txt(this, 0, -h / 2 + 146, card.desc, 8, HINT, { ox: 0.5, align: 'center', wrap: w - 24 });
    const lines = txt(this, 0, -h / 2 + 196, card.lines.join('\n'), 8, '#ffe066', { ox: 0.5, align: 'center', wrap: w - 12, lineSpacing: 4 });
    const key = txt(this, 0, h / 2 - 16, `[${i + 1}]`, 8, LOCKED, { ox: 0.5, oy: 0.5 });
    c.add([bg, band, tagT, icon, title, desc, lines, key]);

    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => { bg.setFillStyle(0x221c30, 1); this.tweens.add({ targets: c, scale: 1.03, duration: 80 }); });
    bg.on('pointerout', () => { bg.setFillStyle(0x14111c, 1); this.tweens.add({ targets: c, scale: 1, duration: 80 }); });
    bg.on('pointerdown', () => this.choose(card));

    c.setAlpha(0).setY(y + 20);
    this.tweens.add({ targets: c, alpha: 1, y, delay: 80 * i, duration: 220 });
  }

  // Phones: a full-width row. Icon on the left; name and tag, then what it does, then the numbers.
  makeRow(card, x, y, w, h, i) {
    const color = KIND_COLOR[card.kind];
    const c = this.add.container(x, y);
    const bg = this.add.rectangle(0, 0, w, h, 0x14111c, 1).setStrokeStyle(3, color);
    const left = -w / 2;
    const icon = this.add.image(left + 46, 0, iconKey(this, card.icon));
    if (icon.texture.key.startsWith('icon_')) icon.setScale(Math.min(76 / icon.width, 56 / icon.height)); // painted art
    else icon.setScale(card.kind === 'weapon' ? 72 / icon.width : 2);
    const tx = left + 96, tw = w - 108;
    const tag = card.kind === 'perk' ? 'PERK'
      : `${card.kind.toUpperCase()} · ${card.upgrade ? `UP L${card.toLvl}` : card.toLvl > 1 ? `NEW L${card.toLvl}` : 'NEW'}`;
    const title = txt(this, tx, -h / 2 + 8, card.title.toUpperCase(), 10, '#ffffff');
    const tagT = txt(this, w / 2 - 10, -h / 2 + 8, tag, 8, KIND_HEX[card.kind], { ox: 1 });
    const desc = txt(this, tx, -h / 2 + 32, card.desc, 8, HINT, { wrap: tw, lineSpacing: 4 });
    const stats = card.lines.join(' · ');
    const lines = txt(this, tx, -h / 2 + 32 + (desc.height > 24 ? 42 : 22), stats, 8, '#ffe066', { wrap: tw, lineSpacing: 4 });
    c.add([bg, icon, title, tagT, desc, lines]);
    // too much text for the row: drop the stat lines down to the card's own comparison line
    if (lines.y + lines.height > h / 2 - 4 && card.lines.length > 1) lines.setText(card.lines[card.lines.length - 1]);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x221c30, 1));
    bg.on('pointerout', () => bg.setFillStyle(0x14111c, 1));
    bg.on('pointerdown', () => this.choose(card));
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, delay: 80 * i, duration: 200 });
  }

  choose(card) {
    if (this.locked) return;
    if (needsReplaceChoice(this.run, card)) { this.showReplace(card); return; }
    this.finish(card, null);
  }

  showReplace(card) {
    const objs = [];
    objs.push(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7).setInteractive());
    const T = TOUCH; // phones: taller buttons, bigger panel
    objs.push(this.add.rectangle(W / 2, H / 2, T ? 600 : 420, T ? 330 : 220, 0x14111c, 1).setStrokeStyle(3, 0xff8a2a));
    objs.push(txt(this, W / 2, H / 2 - (T ? 146 : 80), `TAKE ${WEAPONS[card.id].name.toUpperCase()}?`, 10, '#ffffff', { ox: 0.5 }));
    objs.push(txt(this, W / 2, H / 2 - (T ? 118 : 58), 'YOUR HANDS ARE FULL. DROP ONE:', 8, HINT, { ox: 0.5 }));
    this.run.weapons.forEach((s, i) => {
      objs.push(button(this, W / 2, H / 2 + (T ? -56 + i * 66 : -14 + i * 50), `DROP ${WEAPONS[s.id].name.toUpperCase()} L${s.lvl}`, () => this.finish(card, i), { w: 360, color: 0xff8a2a, size: 8 }));
    });
    objs.push(button(this, W / 2, H / 2 + (T ? 120 : 82), 'CANCEL', () => { objs.forEach((o) => o.destroy()); this.replacePanel = null; }, { w: 160, color: 0x6b6580, size: 8 }));
    this.replacePanel = objs;
  }

  finish(card, replaceSlot) {
    if (this.locked) return;
    this.locked = true;
    applyCard(this.run, card, replaceSlot);
    this.proceed();
  }

  proceed() {
    const run = this.run;
    if (isElevator(run)) { this.proceedElevator(); return; }
    run.floor += 1;
    const maxHp = derived(run).maxHp;
    if (this.kind === 'perk') {
      run.hp = maxHp;
      saveCheckpoint(run);
    } else if (run.floor % 10 === 6) {
      // Halfway through each zone: a second checkpoint, so a death costs at most 5 floors.
      run.hp = Math.min(maxHp, run.hp + Math.round(maxHp * 0.25));
      saveCheckpoint(run);
    } else if (FLOORS[run.floor]?.boss) {
      run.hp = maxHp; // walk into every boss fight at full health
    } else {
      run.hp = Math.min(maxHp, run.hp + Math.round(maxHp * 0.25));
    }
    this.fadeOut(250, () => {
      if (run.floor > MAX_BUILT_FLOOR) { this.scene.stop('Lift'); this.scene.start('End', { mode: 'victory', run }); }
      else this.toGame(run);
    });
  }

  proceedElevator() {
    const run = this.run;
    if (this.kind === 'gear' && !this.second) {
      this.fadeOut(150, () => this.scene.restart({ run, kind: 'gear', second: true, overLift: this.overLift }));
      return;
    }
    if (this.kind === 'gear' && run.step === ELEVATOR_PERK_AFTER && !run.perkTaken) {
      run.perkTaken = true;
      this.fadeOut(150, () => this.scene.restart({ run, kind: 'perk', overLift: this.overLift }));
      return;
    }
    run.step += 1;
    run.floor = run.route[run.step];
    const maxHp = derived(run).maxHp;
    if (this.kind === 'perk' || FLOORS[run.floor]?.boss) run.hp = maxHp;
    else run.hp = Math.min(maxHp, run.hp + Math.round(maxHp * 0.25));
    this.fadeOut(250, () => this.toGame(run));
  }
}
