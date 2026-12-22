// Records: personal bests on the left, fastest boss floors on the right, the Daily Climb below.
// Everything here is saved in this browser only.

import { W, H, TEAL, TEAL_HEX, TOUCH, HINT, LOCKED, txt, button, menuKeys } from '../config.js';
import { fadeIn } from '../game/motion.js';
import { loadMeta, dayStreak, daysAgo, clock } from '../state/meta.js';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export class RecordsScene extends Phaser.Scene {
  constructor() { super('Records'); }

  create() {
    fadeIn(this, 200);
    this.add.tileSprite(W / 2, H / 2, W, H, 'floor_garage');
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0b12, 0.85);
    const m = loadMeta();
    txt(this, W / 2, 14, 'YOUR RECORDS', 20, '#ffffff', { ox: 0.5, stroke: '#000', strokeThickness: 5 });

    const row = (x, w, y, label, value) => {
      txt(this, x, y, label, 10, HINT);
      txt(this, x + w, y, value || '-', 10, value ? '#ffe066' : LOCKED, { ox: 1 });
    };
    const top = 54, gap = 30;
    [['BEST FLOOR', m.best ? `${m.best}/50` : ''],
      ['LONGEST STREAK', m.streak ? String(m.streak) : ''],
      ['MOST KILLS', m.kills ? String(m.kills) : ''],
      ['ELEVATOR RUN', m.elevatorMs ? clock(m.elevatorMs) : ''],
      ['TOWER WINS', m.wins ? String(m.wins) : ''],
    ].forEach(([l, v], i) => row(28, 346, top + i * gap, l, v));
    [10, 20, 30, 40, 50].forEach((f, i) => row(426, 346, top + i * gap, `FLOOR ${f} BOSS`, m.times[f] ? clock(m.times[f]) : ''));

    // Daily Climb: the last 7 days
    const y = 214;
    this.add.rectangle(W / 2, y, W - 56, 2, TEAL, 0.5);
    const run = dayStreak(m);
    txt(this, 28, y + 14, 'DAILY CLIMB', 10, TEAL_HEX);
    txt(this, W - 28, y + 14, `${run} ${run === 1 ? 'DAY' : 'DAYS'} IN A ROW · BEST ${m.dailyBest || 0}`, 10, run ? '#ffe066' : HINT, { ox: 1 });
    const cw = 100, cg = 7, x0 = (W - 7 * cw - 6 * cg) / 2;
    for (let i = 0; i < 7; i++) {
      const key = daysAgo(6 - i), d = m.daily[key], today = i === 6;
      const x = x0 + i * (cw + cg) + cw / 2;
      this.add.rectangle(x, y + 94, cw, 96, 0x14111c, 1).setStrokeStyle(2, d?.won ? 0xffe066 : d ? TEAL : 0x3a3548);
      const dow = DAYS[new Date(`${key}T12:00:00`).getDay()];
      txt(this, x, y + 54, today ? 'TODAY' : dow, 10, today ? '#ffffff' : HINT, { ox: 0.5 });
      txt(this, x, y + 84, d ? String(d.score) : '-', 10, d ? '#ffe066' : LOCKED, { ox: 0.5 });
      txt(this, x, y + 112, d ? `${d.stops}/10` : '', 10, d?.won ? '#ffe066' : TEAL_HEX, { ox: 0.5 });
    }
    txt(this, W / 2, y + 156, 'SAVED IN THIS BROWSER', 8, HINT, { ox: 0.5 });

    const back = button(this, W / 2, TOUCH ? 432 : 420, 'BACK', () => this.scene.start('Menu'), { w: 240, color: 0x6b6580 });
    menuKeys(this, [back]);
    this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
  }
}
