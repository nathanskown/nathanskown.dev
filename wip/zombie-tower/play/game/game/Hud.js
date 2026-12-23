// Heads-up display: health, floor, zombies left, weapons, armor, perks, boss bar,
// plus banners and toasts.

import { W, H, txt, TEAL, TEAL_HEX, TOUCH, LOCKED, REDUCED } from '../config.js';
import { iconKey } from '../art/manifest.js';
import { SLOTS } from '../data/armor.js';
import { WEAPONS } from '../data/weapons.js';

const D = 1000; // HUD depth
// Phones: 16px text needs a taller top and bottom band. TOP/BOT are the band heights.
export const TOP = TOUCH ? 40 : 30;
const BOT = TOUCH ? 46 : 32;
// The pause button's tap area (Touch.js leaves this corner alone).
export const PAUSE_HIT = TOUCH ? 60 : 30;

export class Hud {
  constructor(scene, player, run, floorDef) {
    this.scene = scene;
    this.player = player;
    this.run = run;
    this.g = scene.add.graphics().setDepth(D);

    // top bar
    this.hpText = txt(scene, 102, TOUCH ? 14 : 10, '', 8, '#ffffff', { ox: 0.5, oy: TOUCH ? 0.5 : 0, stroke: '#000', strokeThickness: TOUCH ? 4 : 0 }).setDepth(D + 1);
    const where = run.mode === 'elevator' ? `${run.daily ? 'DAILY' : 'STOP'} ${run.step + 1}/${run.route.length}` : `FLOOR ${run.floor}`;
    // phones: the floor's name is in the opening banner; the bar just says where you are
    const name = TOUCH ? '' : ` · ${floorDef.name.toUpperCase()}`;
    // On a computer the floor label sits centred in the gap between the SUPER meter (ends at x 308) and the zombie
    // count (starts about x 660). Centred on the whole bar, a long floor name ran into "SUPER [F]".
    this.floorText = txt(scene, TOUCH ? 360 : Math.round((216 + 92 + 10 + (W - 140)) / 2), TOUCH ? 12 : 11, `${where}${name}${run.nightShift ? ' · NIGHT' : ''}`, 8, run.nightShift ? '#c77dff' : '#e8e2d4', { ox: 0.5 }).setDepth(D + 1);
    this.leftText = txt(scene, TOUCH ? W - 68 : W - 52, TOUCH ? 12 : 11, '', 8, '#ff8a8a', { ox: 1 }).setDepth(D + 1);

    // pause button (works for mouse and touch); on phones the tap area is a 60x60 corner
    this.pauseBtn = scene.add.rectangle(W - 22, TOUCH ? 20 : 16, 30, 24, 0x14111c, 0.9).setStrokeStyle(2, 0x6b6580).setDepth(D);
    txt(scene, W - 22, TOUCH ? 21 : 17, 'II', 8, '#ffffff', { ox: 0.5, oy: 0.5 }).setDepth(D + 1);
    this.pauseHit = TOUCH ? scene.add.zone(W - PAUSE_HIT / 2, PAUSE_HIT / 2, PAUSE_HIT, PAUSE_HIT).setDepth(D + 3) : this.pauseBtn;
    this.pauseHit.setInteractive({ useHandCursor: true });

    // weapon slots
    this.slotW = TOUCH ? 200 : 150;
    this.slotUi = [0, 1].map((i) => {
      const x = 12 + i * (this.slotW + 8);
      const icon = scene.add.image(x + 22, H - BOT / 2, 'blank32').setDepth(D + 1).setScale(0.9);
      const name = txt(scene, x + 44, H - (TOUCH ? 41 : 26), '', 8, '#ffffff').setDepth(D + 1);
      const ammo = txt(scene, x + 44, H - (TOUCH ? 21 : 14), '', 8, '#ffe066').setDepth(D + 1);
      return { x, icon, name, ammo };
    });

    // armor slots
    this.armorUi = SLOTS.map((slot, i) => {
      const x = (TOUCH ? 440 : 340) + i * (TOUCH ? 36 : 30);
      const icon = scene.add.image(x + 13, H - BOT / 2, 'blank32').setDepth(D + 1).setScale(0.7);
      const lvl = txt(scene, x + (TOUCH ? 30 : 24), H - (TOUCH ? 18 : 10), '', 8, '#ffffff', { ox: 1, stroke: '#000', strokeThickness: 3 }).setDepth(D + 2);
      const empty = txt(scene, x + 13, H - BOT / 2 + 1, slot[0].toUpperCase(), 8, LOCKED, { ox: 0.5, oy: 0.5 }).setDepth(D + 1);
      return { slot, x, icon, lvl, empty };
    });

    // perks (right side, bottom)
    this.perkIcons = [];
    this.modIcons = [];
    this.refreshLoadout();

    // boss bar: inside the top band, in place of the floor label (below it would cover the stairs tile)
    this.bossX = TOUCH ? 360 : W / 2;
    this.bossName = txt(scene, this.bossX, TOUCH ? 2 : 3, '', 8, '#ff8a2a', { ox: 0.5 }).setDepth(D + 1).setVisible(false);

    // super meter (top band, right of the HP bar): fills with kills, orbs and close calls.
    // Phones show the charge on the SUPER button instead (Touch.js), so the top band stays readable.
    this.showSuper = !TOUCH;
    this.superX = 216; this.superW = 92; this.superY = 6; this.superH = 16;
    this.superText = this.showSuper ? txt(scene, this.superX + this.superW / 2, this.superY + this.superH / 2 + 1, 'SUPER [F]', 8, '#ffffff',
      { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 3 }).setDepth(D + 2) : null;

    // combo streak: top left, under the health bar (clear of the stairs at the top centre)
    this.comboText = txt(scene, 12, TOP + (TOUCH ? 12 : 10), '', 10, '#ffe066', { ox: 0, oy: 0.5, stroke: '#000', strokeThickness: 4 })
      .setDepth(D + 4).setAlpha(0);

    // slow motion: a faint teal wash over the floor
    this.slowTint = scene.add.rectangle(W / 2, H / 2, W, H, TEAL, 0.13).setBlendMode('ADD').setDepth(949).setVisible(false);
  }

  combo(n, mul) {
    const t = this.comboText, s = this.scene;
    s.tweens.killTweensOf(t);
    const bonus = mul > 1 ? ` · +${Math.round((mul - 1) * 100)}% DMG` : '';
    t.setText(`${n}x STREAK${bonus}`).setAlpha(1).setScale(REDUCED ? 1 : 1.25);
    t.setColor(n >= 25 ? '#ff66ff' : n >= 10 ? '#ffb84d' : '#ffe066');
    if (!REDUCED) s.tweens.add({ targets: t, scale: 1, duration: 120 });
  }

  comboEnd(hit) {
    const t = this.comboText, s = this.scene;
    s.tweens.killTweensOf(t);
    if (hit) t.setColor('#ff5f56');
    s.tweens.add({ targets: t, alpha: 0, delay: hit ? 300 : 0, duration: 400 });
  }

  slowmo(on) { this.slowTint?.setVisible(on && !REDUCED); }

  refreshLoadout() {
    const p = this.player;
    this.slotUi.forEach((ui, i) => {
      const s = p.slots[i];
      ui.icon.setTexture(s ? iconKey(this.scene, `gun_${s.id}`) : 'blank32');
      ui.icon.setScale(!s ? 0.9 : ui.icon.texture.key.startsWith('icon_') ? Math.min(30 / ui.icon.width, 16 / ui.icon.height) : 29 / ui.icon.width);
      ui.name.setText(s ? `${WEAPONS[s.id].short} L${s.lvl}` : 'EMPTY');
      ui.name.setColor(s ? '#ffffff' : LOCKED);
    });
    this.armorUi.forEach((ui) => {
      const a = this.run.armor[ui.slot];
      ui.icon.setTexture(a ? iconKey(this.scene, `arm_${a.id}`) : 'blank32');
      ui.icon.setScale(ui.icon.texture.key.startsWith('icon_') ? 24 / ui.icon.width : 0.7);
      ui.lvl.setText(a ? String(a.lvl) : '');
      ui.empty.setVisible(!a);
    });
    this.modIcons.forEach((i) => i.destroy());
    this.modIcons = (this.run.mods || []).map((m, i) => {
      const c = this.scene.add.container((TOUCH ? 568 : 452) + i * 26, H - BOT / 2).setDepth(D + 1);
      c.add([this.scene.add.image(0, 0, `mod_${m.id}`).setScale(0.7),
        txt(this.scene, 9, 7, String(m.lvl), 8, '#ffffff', { ox: 1, oy: 1, stroke: '#000', strokeThickness: 3 })]);
      return c;
    });
    this.perkIcons.forEach((i) => i.destroy());
    this.perkIcons = this.run.perks.map((id, i) =>
      this.scene.add.image(W - 22 - i * 28, H - BOT / 2, `perk_${id}`).setScale(0.75).setDepth(D + 1));
  }

  update(time, remaining, boss) {
    const g = this.g;
    const p = this.player;
    g.clear();

    // bands
    g.fillStyle(0x0d0b12, 0.78);
    g.fillRect(0, 0, W, TOP);
    g.fillRect(0, H - BOT, W, BOT);

    // HP
    const frac = Math.max(0, p.hp / p.stats.maxHp);
    const hb = TOUCH ? 22 : 16; // HP bar height
    g.fillStyle(0x2a1f2e, 1).fillRect(12, 4, 180, hb);
    g.fillStyle(frac > 0.5 ? 0x4ade80 : frac > 0.25 ? 0xffb84d : 0xff5f56, 1).fillRect(14, 6, 176 * frac, hb - 4);
    g.lineStyle(2, 0x000000, 1).strokeRect(12, 4, 180, hb);
    // medkit meter: fills with kills, a medkit drops when full
    const mf = Math.min(1, (this.run.meter || 0) / p.stats.meterNeed);
    const my = TOUCH ? 30 : 22;
    g.fillStyle(0x2a1f2e, 1).fillRect(12, my, 180, 5);
    // pulses when nearly full (steady with reduced motion)
    const pulse = mf > 0.85 ? (REDUCED ? 1 : Math.abs(Math.sin(time / 150))) : 0;
    g.fillStyle(0x4ade80, 0.55 + 0.45 * pulse).fillRect(13, my + 1, 178 * mf, 3);
    this.hpText.setText(`HP ${Math.ceil(p.hp)}/${p.stats.maxHp}`);
    // shove recharge dot
    const sh = Math.min(1, (time - p.lastMelee) / p.stats.meleeCd);
    g.fillStyle(sh >= 1 ? 0xffffff : 0x4a4560, 1).fillCircle(204, TOUCH ? 18 : 15, sh >= 1 ? 5 : 2 + 3 * sh);
    // super meter
    if (this.showSuper) this.drawSuper(g, time);

    const label = typeof remaining === 'string';
    this.leftText.setText(label ? remaining : remaining > 0 ? `ZOMBIES ${remaining}` : 'CLEAR');
    this.leftText.setColor(label ? '#ffb84d' : remaining > 0 ? '#ff8a8a' : TEAL_HEX);

    // weapon slots
    this.slotUi.forEach((ui, i) => {
      const s = p.slots[i];
      const activeSlot = i === p.slotIdx;
      const sh2 = BOT - 6, sw = this.slotW;
      g.fillStyle(0x14111c, 0.95).fillRect(ui.x, H - BOT + 3, sw, sh2);
      g.lineStyle(2, activeSlot ? TEAL : 0x3a3550, 1).strokeRect(ui.x, H - BOT + 3, sw, sh2);
      if (!s) { ui.ammo.setText(''); return; }
      if (s.reloadEnd > time) {
        const t = 1 - (s.reloadEnd - time) / s.st.reloadMs;
        g.fillStyle(0xffe066, 0.35).fillRect(ui.x + 2, H - BOT + 5, (sw - 4) * t, sh2 - 4);
        ui.ammo.setText('RELOADING');
      } else {
        ui.ammo.setText(`${s.ammo}/${s.st.mag}`);
      }
    });

    // armor boxes
    this.armorUi.forEach((ui) => {
      const bs = TOUCH ? 32 : 26;
      g.fillStyle(0x14111c, 0.95).fillRect(ui.x, H - BOT / 2 - bs / 2, bs, bs);
      g.lineStyle(2, 0x3a3550, 1).strokeRect(ui.x, H - BOT / 2 - bs / 2, bs, bs);
    });

    // boss bar
    if (boss && boss.alive) {
      this.bossName.setVisible(true).setText(boss.bossName);
      this.floorText.setVisible(false);
      const bf = Math.max(0, boss.hp / boss.maxHp);
      const bw = TOUCH ? 200 : 240, bh = TOUCH ? 8 : 6, by = TOUCH ? 28 : 19, bx = this.bossX - bw / 2;
      g.fillStyle(0x2a1f2e, 1).fillRect(bx, by, bw, bh);
      g.fillStyle(0xff8a2a, 1).fillRect(bx + 1, by + 1, (bw - 2) * bf, bh - 2);
      g.lineStyle(1, 0x000000, 1).strokeRect(bx, by, bw, bh);
    } else {
      this.bossName.setVisible(false);
      this.floorText.setVisible(true);
    }
  }

  drawSuper(g, time) {
    const sf = Math.min(1, this.run.superCharge || 0);
    const { superX: sx, superY: sy, superW: sw, superH: sh } = this;
    g.fillStyle(0x2a1f2e, 1).fillRect(sx, sy, sw, sh);
    const glow = sf >= 1 ? (REDUCED ? 1 : 0.65 + 0.35 * Math.abs(Math.sin(time / 180))) : 0.75;
    g.fillStyle(TEAL, glow).fillRect(sx + 2, sy + 2, (sw - 4) * sf, sh - 4);
    g.lineStyle(2, sf >= 1 ? 0xffffff : 0x000000, 1).strokeRect(sx, sy, sw, sh);
    this.superText.setColor(sf >= 1 ? '#ffffff' : '#c9c3d6');
  }

  banner(title, sub) {
    const s = this.scene;
    const a = txt(s, W / 2, H / 2 - 30, title, 24, '#ffffff', { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 6 }).setDepth(D + 5);
    const b = txt(s, W / 2, H / 2 + 8, sub, 10, TEAL_HEX, { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 4 }).setDepth(D + 5);
    s.tweens.add({ targets: [a, b], alpha: 0, delay: 1500, duration: 500, onComplete: () => { a.destroy(); b.destroy(); } });
  }

  toast(msg, color = '#ffffff') {
    const s = this.scene;
    const t = txt(s, W / 2, TOUCH ? 96 : 84, msg, 10, color, { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 4 }).setDepth(D + 5);
    s.tweens.add({ targets: t, y: t.y - 10, alpha: 0, delay: 1200, duration: 500, onComplete: () => t.destroy() });
  }
}
