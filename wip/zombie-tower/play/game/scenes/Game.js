// One floor of the tower: build the map, spawn waves, fight, unlock the stairs.

import { bossCard, loadBossArt, unloadBossArt, ensureBossArt } from '../game/bossCard.js';
import { THEMES } from '../art/themes.js';
import { liftId, liftReady, queueLift } from './Lift.js';
import { FLOOR_TINT, PAINTED_FLOORS } from '../art/manifest.js';
import { extrasReady } from './Boot.js';
import { TILE, COLS, ROWS, W, H, TEAL, TEAL_HEX, TOUCH, MIN_TEXT, REDUCED, txt } from '../config.js';
import { FLOORS, floorPlan, zoneOf, TOP_FLOOR, twistFor, TWISTS } from '../data/floors.js';
import { ENEMIES, ZONE_NEW, ZONE_MINIONS, pickEnemy, zombiesForFloor } from '../data/enemies.js';
import { Player, DASH_MS } from '../game/Player.js';
import { MAX_LVL, WEAPONS } from '../data/weapons.js';
import { BURN, CRYO, BOOM, PIERCE, RICOCHET, RICOCHET_DMG, CHAIN } from '../data/mods.js';
import { crewOnFloor, HOLD_MS, CONTACT_DRAIN } from '../data/crew.js';
import { setting, buzz } from '../state/settings.js';
import { recordFloor, recordWin, recordBests, recordFloorTime, recordDaily, loadMeta, clock } from '../state/meta.js';
import { withSeed } from '../state/rng.js';
import { canvasTexture } from '../art/pixel.js';
import { Zombie } from '../game/Zombie.js';
import { BOSS_CLASSES } from '../game/Bosses.js';
import { BOSS_CHARS, unloadChar, charReady, charSprite, ensureChars } from '../game/rig.js';
import { FlowField } from '../game/FlowField.js';
import { Hud } from '../game/Hud.js';
import { TouchControls } from '../game/Touch.js';
import { aimMode, autoTarget, assistTarget, controlsMode } from '../game/aim.js';
import { decorate } from '../game/decorate.js';
import { fadeIn, fadeOut } from '../game/motion.js';
import { clearCheckpoint, saveResume, clearResume, MAX_MERCY, MERCY_STEP, normalizeRun, isElevator, ELEVATOR_EFFECTIVE, derived, runSeed } from '../state/run.js';

const SOLID = new Set(['#', 'p', 'c', 'd', 'o']);

// Super meter: fills with kills, energy orbs and close calls. Full = one SHOCKWAVE (phone button, F key).
const SUPER_PER_KILL = 1 / 30;
const SUPER_PER_ORB = 1 / 15;
const SUPER_PER_DODGE = 1 / 10;
const SUPER_REACH = 170;
// Combo: kills less than COMBO_MS apart keep the streak going; getting hit ends it.
// Every 5 kills in a streak adds 10% damage, up to +50%.
const COMBO_MS = 2600;
// One thumb: standing still steadies the aim, so Rook fires faster.
const STEADY_MS = 160;
const STEADY_FIRE = 0.7; // time between shots x0.7 (about 40% more shots)
// Energy orbs dropped by zombies: pulled toward Rook when he gets close.
const ORB_ODDS = 0.35;
const ORB_PULL = 95;
const ORB_MS = 7000;
const MEDKIT_PULL = 70;
// Close call: dashing through a bite or a shot slows time for a moment.
const SLOWMO_MS = 520;   // real milliseconds
const SLOWMO_SCALE = 0.3;
const SLOWMO_COOLDOWN = 2500;
const ONCE_KEY = 'zombieTower.oneThumbTips';
const TAUGHT_KEY = 'zombieTower.floor1Cleared'; // floor 1 shows its how-to-play prompts until it has been cleared once
// Floor 1 is the teaching floor (site review G-H1: 14 zombies at once killed new players in seconds):
// fewer zombies, at most 5 at a time, slower, and a 4 s quiet start.
const FLOOR1 = { total: 12, maxAlive: 5, spawnMs: 1400, speed: 0.85, graceMs: 4000 };

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) {
    this.run = normalizeRun(data.run);
    this.floorN = this.run.floor;
    this.def = FLOORS[this.floorN];
    this.elevator = isElevator(this.run);
    if (this.elevator) {
      // difficulty follows the stop number; the zombies come from the real floor's zone
      this.plan = floorPlan(ELEVATOR_EFFECTIVE[this.run.step]);
      this.plan.pick = () => pickEnemy(this.floorN);
      this.plan.minions = ZONE_MINIONS[zoneOf(this.floorN).id];
      // Stop 3 (step 2) is the first zone-2 stop: crawlers and spitters, on a floor-6 plan.
      // It was killing test runs, so this stop only is a step easier than the 10% health cut it had:
      // health is 25% under the floor-6 plan (1.60 -> 1.20, was 1.44), the wave is 8 zombies shorter
      // (34 -> 26, and the elite twist still trims that to 20), and 3 fewer are on screen (17 -> 14).
      // Stop 5 still plays as floor 11, which floorPlan already softens. No other stop changes.
      if (this.run.step === 2) {
        this.plan.hpScale *= 0.75;
        this.plan.total = Math.max(12, this.plan.total - 8);
        this.plan.maxAlive = Math.max(8, this.plan.maxAlive - 3);
      }
    } else this.plan = floorPlan(this.floorN);
    if (this.run.nightShift) { // after beating the tower: tougher everything, no retry bonus
      this.plan.hpScale *= 1.45;
      this.plan.dmgScale *= 1.35;
      this.plan.maxAlive += 3;
    }
    const mercy = this.elevator || this.run.nightShift ? 0 : Math.min(MAX_MERCY, this.run.mercy || 0);
    this.mercyHp = 1 - MERCY_STEP * mercy; // retry bonus
    this.isBossFloor = !!this.def.boss;
    this.isFinalFloor = this.elevator ? this.run.step === this.run.route.length - 1 : this.floorN >= TOP_FLOOR;
    this.twist = twistFor(this.floorN, this.run);
    this.zSpeedMul = 1;
    this.teaching = this.floorN === 1 && !this.elevator && !this.run.nightShift;
    if (this.teaching) {
      Object.assign(this.plan, { total: FLOOR1.total, maxAlive: FLOOR1.maxAlive, spawnMs: FLOOR1.spawnMs });
      this.zSpeedMul = FLOOR1.speed;
    }
    this.survivor = null;
    this.eliteSpawned = false;
    this.eliteAt = 0;
    this.dark = null;
    this.lockEnd = 0;
    this.lockdownOver = false; // the scene object is reused between floors: reset everything
    this.over = false;
    this.cinematic = false;
    this.leaving = false;
    this.cleared = false;
    this.bossDead = false;
    this.boss = null;
    this.aliveCount = 0;
    this.lastInput = 'mouse';
    this.target = null;
    this.lullSince = 0;
    this.prevRight = false;
    this.wheelSwap = false;
    this.clouds = [];
    this.nextToxic = 0;
    this.combo = 0;
    this.comboUntil = 0;
    this.slowEnd = 0;
    this.nextSlowmo = 0;
    this.steadySince = 0;
    this.superWasReady = false;
    this.floorMs = 0; // fighting time on this floor (pauses don't count)
    this.streakToBeat = loadMeta().streak;
    this.run.superCharge = this.run.superCharge || 0;
  }

  // Bosses' art is big, so each boss is loaded only for its own floor (and dropped afterwards).
  bossChars() {
    const b = this.def?.boss;
    return !b ? [] : b === 'founder' ? ['founder', 'founder2'] : [b];
  }

  // Every character a floor can show: Rook, its zone's zombies, what its boss summons, the boss itself.
  charsFor(n) {
    const def = FLOORS[n];
    if (!def) return [];
    const boss = !def.boss ? [] : def.boss === 'founder' ? ['founder', 'founder2'] : [def.boss];
    return ['rook', ...zombiesForFloor(n, zoneOf(n).id), ...boss];
  }

  preload() {
    const need = this.bossChars();
    for (const k of BOSS_CHARS) if (!need.includes(k)) unloadChar(this, k);
    unloadBossArt(this, need);
    for (const k of need) loadBossArt(this, k);
  }

  // The floor is built once its characters are in. They normally are already: each floor starts loading the
  // next one's in the background (see build), so LOADING only shows on a slow connection.
  create() {
    this.ready = false;
    const missing = this.charsFor(this.floorN).filter((k) => !charReady(this, k));
    const floorArt = this.textures.exists(`pfloor_${this.def?.theme}`) || !PAINTED_FLOORS.includes(this.def?.theme);
    if (!missing.length && floorArt) { this.build(); return; }
    const t = txt(this, W / 2, H / 2, 'LOADING', 12, '#e8e2d4', { ox: 0.5, oy: 0.5 });
    const run = this.run;
    Promise.all([ensureChars(this.game, missing), floorArt ? null : extrasReady]).then(() => {
      if (this.run !== run || this.sys.settings.status >= Phaser.Scenes.SHUTDOWN) return; // left meanwhile
      t.destroy();
      this.build();
    });
  }

  build() {
    // physics stops at the floor's edges (the canvas is RES x bigger than the world, so the default would not)
    this.physics.world.setBounds(0, 0, W, H);
    if (!this.scene.isActive('Lift')) fadeIn(this, 300); // else the elevator doors reveal it
    this.buildMap();

    this.splats = this.add.graphics().setDepth(1);
    this.zombies = this.physics.add.group();
    this.bullets = this.physics.add.group();
    this.shots = this.physics.add.group();
    this.medkits = this.physics.add.group();
    this.crates = this.physics.add.group();
    this.orbs = this.add.group();
    const cam = this.cameras.main, shake = cam.shake.bind(cam);
    cam.shake = (...a) => (setting('shake') ? shake(...a) : cam); // pause-menu toggle

    this.player = new Player(this, this.startPos.x, this.startPos.y, this.run);
    this.flow = new FlowField(this.solid, COLS, ROWS);
    // Rook's flashlight: a soft cone along the aim, brighter on darker floors (drawn over the darkness layer)
    const dk = THEMES[this.def.theme]?.darkAlpha ?? 0.4;
    this.flashlight = this.add.image(0, 0, 'fx_cone').setOrigin(0, 0.5).setBlendMode('ADD').setDepth(941)
      .setTint(0xfff1d6).setAlpha(0.06 + dk * 0.22).setScale(0.95, 0.8);
    this.selfLight = this.add.image(0, 0, 'fx_glow').setBlendMode('ADD').setDepth(941).setTint(0xffe8c8)
      .setAlpha(0.04 + dk * 0.1).setScale(2.2);
    this.flow.update(this.player.cx, this.player.cy);

    // collisions
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.zombies, this.walls);
    this.physics.add.collider(this.zombies, this.zombies);
    this.physics.add.collider(this.player, this.zombies, (_p, z) => this.onBite(z));
    // bullets vs walls and zombies: see bulletHits()
    this.physics.add.collider(this.shots, this.walls, (s) => this.shotHitWall(s));
    this.physics.add.overlap(this.player, this.shots, (_p, s) => this.onShotHit(s));
    this.physics.add.overlap(this.player, this.medkits, (_p, m) => this.pickMedkit(m));
    this.physics.add.overlap(this.player, this.crates, (_p, c) => this.pickCrate(c));
    this.physics.add.overlap(this.player, this.stairsZone, () => {
      if (this.cleared && !this.leaving && !this.over) this.leaveFloor();
    });

    // effects
    const fx = (tint) => this.add.particles(0, 0, 'px', {
      speed: { min: 40, max: 170 }, lifespan: { min: 220, max: 520 },
      scale: { start: 1.1, end: 0 }, tint, emitting: false,
    }).setDepth(900);
    this.emitters = {
      goo: fx([TEAL, 0x7fa37a, 0x5c7d5a]),
      spark: fx([0xffe066, 0xffb84d]),
      dust: fx([0xbbbbbb, 0x888888]),
      fire: fx([0xff8a2a, 0xffe066, 0xff5f56]),
      ice: fx([0x9fe8ff, 0xffffff]),
      // spent casings fly out sideways and skitter to a stop
      shells: this.add.particles(0, 0, 'fx_shell', {
        speed: { min: 60, max: 110 }, angle: { min: 0, max: 360 }, lifespan: 700, rotate: { min: 0, max: 720 },
        alpha: { start: 1, end: 0 }, scale: 0.6, gravityY: 0, emitting: false,
      }).setDepth(3),
      // soft additive glow puffs for impacts
      glow: this.add.particles(0, 0, 'fx_dot', {
        speed: { min: 20, max: 90 }, lifespan: { min: 120, max: 260 }, scale: { start: 0.9, end: 0 }, blendMode: 'ADD',
        tint: [0xffe9a0, 0xffb84d], emitting: false,
      }).setDepth(901),
    };
    this.numPool = [];
    this.bolts = this.add.graphics().setDepth(946);
    this.add.image(W / 2, H / 2, 'vignette').setDepth(950);

    // UI + input
    this.hud = new Hud(this, this.player, this.run, this.def);
    this.hud.pauseHit.on('pointerdown', () => this.pauseGame());
    this.touch = new TouchControls(this);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R,Q,E,F,SPACE,ESC,ONE,TWO');
    // remember touch vs mouse across floors, so phone auto-aim works from the first frame
    this.lastInput = this.registry.get('lastInput') || 'mouse';
    if (this.lastInput === 'touch') this.touch.enable();
    const setInput = (p) => { this.lastInput = p.wasTouch ? 'touch' : 'mouse'; this.registry.set('lastInput', this.lastInput); };
    this.input.on('pointermove', setInput);
    this.input.on('pointerdown', setInput);
    this.reticle = this.add.graphics().setDepth(947);
    this.input.on('wheel', () => { this.wheelSwap = true; });
    this.events.on('resume', () => this.input.keyboard.resetKeys());
    this.events.once('shutdown', () => { this.touch.destroy(); this.endSlowmo(); this.bankScore(); }); // (quitting counts too)
    if (this.isBossFloor) {
      window.NSKNClips?.start(this.game.canvas, 'tower');
      this.events.once('shutdown', () => window.NSKNClips?.stop());
    }
    if (!this.floorOneTips()) this.oneThumbTips();

    // Pause on its own when the player is interrupted: tab hidden, app switched, window loses focus,
    // or the phone turned upright (the page then shows a "turn your phone" screen).
    const portrait = typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)') : null;
    const interrupt = () => this.pauseGame();
    const onVis = () => { if (document.hidden) interrupt(); };
    const onTurn = () => { if (TOUCH && portrait.matches) interrupt(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', interrupt);
    portrait?.addEventListener('change', onTurn);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', interrupt);
      portrait?.removeEventListener('change', onTurn);
    });
    // started while upright (or in a background tab): wait on the pause screen
    if ((TOUCH && portrait?.matches) || document.hidden) this.time.delayedCall(0, interrupt);

    // waves
    this.queue = [];
    const total = this.twist === 'elite' ? Math.round(this.plan.total * 0.75) : this.plan.total;
    withSeed(runSeed(this.run, 'zombies'), () => {
      for (let i = 0; i < total; i++) this.queue.push(this.isBossFloor ? this.plan.minions[0] : this.plan.pick());
    });
    // From the game's own clock (the one update() gets): the scene clock still holds the time this scene last ran,
    // which made the quiet start before the first zombie zero on every floor.
    this.spawnStart = this.game.loop.time + (this.teaching ? FLOOR1.graceMs : 1500);
    this.nextSpawn = this.spawnStart;
    if (this.twist) this.setupTwist();
    this.setupSurvivor();
    recordFloor(this.run);
    saveResume(this.run); // climbs: CONTINUE picks up from the start of this floor

    // intro banners
    const zone = zoneOf(this.floorN);
    if (this.twist) {
      const tw = TWISTS[this.twist];
      this.hud.banner(tw.name, tw.sub);
    } else if (this.elevator) {
      this.hud.banner(`${this.run.daily ? 'DAILY' : 'STOP'} ${this.run.step + 1} OF ${this.run.route.length}`, `${this.def.name.toUpperCase()} · FLOOR ${this.floorN}`);
    } else if (this.floorN === zone.from && this.floorN > 1) {
      this.hud.banner(`ZONE ${zone.id}`, `${zone.name.toUpperCase()} · FLOOR ${this.floorN}`);
      const fresh = ZONE_NEW[zone.id];
      if (fresh) this.time.delayedCall(2300, () => this.toast(`NEW: ${fresh.map((k) => ENEMIES[k].name.toUpperCase()).join(', ')}`, '#ffb84d'));
    } else {
      this.hud.banner(`FLOOR ${this.floorN}`, this.def.name.toUpperCase());
    }
    if (this.isBossFloor) {
      this.spawnBoss();
      bossCard(this, this.def.boss, this.boss.bossName, this.elevator ? 'BOSS STOP' : `FLOOR ${this.floorN} · BOSS`);
    }
    if (!this.isFinalFloor) queueLift(this, liftId(this.floorN, this.nextFloorN())); // load the elevator in the background
    if (this.floorN % 10 === 6 && !this.elevator) this.time.delayedCall(1800, () => this.toast('CHECKPOINT', '#4ade80'));
    if (!this.isFinalFloor) {
      const nxt = FLOORS[this.nextFloorN()];
      // Boss paintings are large. Start them on the floor before the fight so the boss floor does not sit on LOADING.
      if (nxt?.boss) ensureBossArt(this.game, nxt.boss === 'founder' ? ['founder', 'founder2'] : [nxt.boss]);
      ensureChars(this.game, this.charsFor(this.nextFloorN())); // next floor's characters, in the background
    }
    this.ready = true;
  }

  // ------------------------------------------------------------------ map
  buildMap() {
    const theme = this.def.theme;
    const map = this.def.map;
    this.solid = map.map((row) => [...row].map((ch) => SOLID.has(ch)));
    this.hazard = new Set();
    this.walls = this.physics.add.staticGroup();
    this.spawns = [];
    const center = (c, r) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 });
    const hash = (c, r) => (((c * 73856093) ^ (r * 19349663) ^ (this.floorN * 83492791)) >>> 0) % 100;
    const usedCar = new Set();
    const cars = [];
    let carColor = 0;
    // one painted, seamless floor under the whole arena (replaces the per-tile pixel floor)
    const painted = this.textures.exists(`pfloor_${theme}`);
    if (painted) {
      this.add.tileSprite(0, 0, W, H, `pfloor_${theme}`).setOrigin(0, 0).setTileScale(0.5).setDepth(0)
        .setTint(FLOOR_TINT[theme] ?? 0xffffff);
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = map[r][c];
        const { x, y } = center(c, r);
        const h = hash(c, r);
        let floorKey = `floor_${theme}`;
        if (ch === 'S') floorKey = `spawn_${theme}`;
        else if (ch === 'h') { floorKey = `hazard_${theme}`; this.hazard.add(`${c},${r}`); }
        else if (h >= 80) floorKey = `floor_${theme}_${h < 90 ? 1 : h < 98 ? 2 : 3}`;
        if (ch !== '#' && !(painted && floorKey.startsWith('floor_'))) this.add.image(x, y, floorKey).setDepth(0);

        if (SOLID.has(ch)) this.walls.create(x, y, 'blank32').setVisible(false);

        if (ch === '#') {
          const below = map[r + 1]?.[c];
          let key = `wall_${theme}`;
          if (below && below !== '#') {
            key = `wallface_${theme}`;
            if (r === 0 && h % 10 < 3) key += `_${1 + (h % 4)}`;
          }
          this.add.image(x, y, key).setDepth(2);
        } else if (ch === 'p') this.add.image(x, y, `pillar_${theme}`).setDepth(y + 14);
        else if (ch === 'd') this.add.image(x, y, `desk_${theme}`).setDepth(y + 14);
        else if (ch === 'o') this.add.image(x, y, `pod_${theme}`).setDepth(y + 14);
        else if (ch === 'S') this.spawns.push({ x, y });
        else if (ch === 'P') this.startPos = { x, y };
        else if (ch === 'B') this.bossPos = { x, y };
        else if (ch === 'E') {
          this.stairs = this.add.image(x, y, 'stairs_locked').setDepth(1);
          this.stairsZone = this.physics.add.staticImage(x, y, 'blank32').setVisible(false);
          this.stairsZone.body.setSize(20, 20);
        } else if (ch === 'c' && !usedCar.has(`${c},${r}`)) {
          usedCar.add(`${c},${r}`);
          const col = carColor++ % 3;
          if (map[r][c + 1] === 'c' && !usedCar.has(`${c + 1},${r}`)) {
            usedCar.add(`${c + 1},${r}`);
            this.add.image(x + TILE / 2, y, `car_h_${col}`).setDepth(y + 14);
            cars.push({ x: x + TILE / 2, y, horiz: true });
          } else if (map[r + 1]?.[c] === 'c') {
            usedCar.add(`${c},${r + 1}`);
            this.add.image(x, y + TILE / 2, `car_v_${col}`).setDepth(y + TILE + 14);
            cars.push({ x, y: y + TILE / 2, horiz: false });
          } else {
            this.add.image(x, y, `desk_${theme}`).setDepth(y + 14);
          }
        }
      }
    }
    decorate(this, map, theme, this.floorN, cars);
  }

  // --------------------------------------------------------------- spawning
  spawnZombie(type, forceAnywhere = false) {
    const p = this.player;
    let pts = this.spawns.filter((s) => Math.hypot(s.x - p.cx, s.y - p.cy) > 170);
    if (!pts.length || forceAnywhere) pts = this.spawns;
    const s = pts[Math.floor(Math.random() * pts.length)];
    this.emitters.dust.explode(6, s.x, s.y + 8);
    return this.spawnAt(type, s.x + (Math.random() * 10 - 5), s.y + (Math.random() * 10 - 5));
  }

  spawnAt(type, x, y) {
    const z = new Zombie(this, x, y, type, this.plan.hpScale * this.mercyHp, this.plan.dmgScale);
    this.zombies.add(z);
    z.initBody();
    this.aliveCount++;
    return z;
  }

  spawnBoss() {
    const Cls = BOSS_CLASSES[this.def.boss];
    const b = new Cls(this, this.bossPos.x, this.bossPos.y, 1);
    // retry bonus / Night Shift / Elevator Run (one try, so its boss is a bit lighter)
    const bossMul = this.mercyHp * (this.run.nightShift ? 1.45 : 1) * (this.elevator ? 0.75 : 1);
    if (bossMul !== 1) { b.maxHp = Math.round(b.maxHp * bossMul); b.hp = b.maxHp; }
    this.zombies.add(b);
    b.initBody();
    this.boss = b;
    this.aliveCount++;
  }

  // Boss calls in extra zombies right now.
  summon(n, types = this.plan.minions) {
    for (let i = 0; i < n; i++) this.spawnZombie(types[i % types.length], true);
  }

  // ----------------------------------------------------------------- update
  update(time, delta) {
    if (!this.ready) return; // still loading
    if (this.over) { this.flashlight?.setVisible(false); this.selfLight?.setVisible(false); if (this.slowEnd) this.endSlowmo(); return; }
    this.loopNow = time; // real (unscaled) time, for slow motion
    if (this.cinematic) return; // boss card on screen
    const p = this.player;
    if (this.flashlight) {
      this.flashlight.setPosition(p.gun.x, p.gun.y).setRotation(p.aim);
      this.selfLight.setPosition(p.cx, p.cy - 6);
    }
    const k = this.keys;
    const t = this.touch;
    p.tickReloads(time);

    // move
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (t.movePtr !== null) { mx = t.move.x; my = t.move.y; }
    if (this.leaving) { mx = 0; my = 0; }
    p.move(mx, my, time, delta);

    // aim + shoot
    const mouse = this.input.mousePointer;
    let fire;
    if (this.lastInput === 'touch') fire = t.oneThumb ? this.oneThumbAim(mx, my) : this.touchAim(mx, my);
    else {
      this.target = null;
      if (this.lastInput === 'mouse') p.aim = Math.atan2(mouse.worldY - p.handY, mouse.worldX - p.cx);
      else if (mx || my) p.aim = Math.atan2(my, mx);
      fire = mouse.leftButtonDown();
    }
    this.drawReticle(time);
    if (fire && !this.leaving) this.tryFire(time);

    // reload / swap / melee / pause
    const JD = Phaser.Input.Keyboard.JustDown;
    if (JD(k.R) | t.take('reload')) p.startReload(time);
    if (JD(k.Q) | t.take('swap') | this.wheelSwap) { if (p.swap()) this.hud.refreshLoadout(); }
    this.wheelSwap = false;
    if (JD(k.ONE)) { p.selectSlot(0); this.hud.refreshLoadout(); }
    if (JD(k.TWO)) { p.selectSlot(1); this.hud.refreshLoadout(); }
    const right = this.lastInput === 'mouse' && mouse.rightButtonDown();
    if ((JD(k.SPACE) | JD(k.E) | t.take('melee')) || (right && !this.prevRight)) this.melee(time, t.takeDashAng());
    this.prevRight = right;
    if ((JD(k.F) | t.take('super')) && this.run.superCharge >= 1 && !this.leaving) this.superBlast();
    if (JD(k.ESC)) { this.pauseGame(); return; }

    p.updateVisual(time);
    this.flow.update(p.cx, p.cy);
    for (const z of this.zombies.getChildren().slice()) { z.updateAI(time, delta, this); this.keepInside(z, time); }
    this.keepInside(p, time, 100); // round body can slip past cover corners: pop the player out fast

    for (const b of this.bullets.getChildren().slice()) {
      if (time > b.dieAt) { if (b.blast) this.explode(b.x, b.y + b.lift, b.blast, b.dmg); b.destroy(); }
    }
    this.bulletHits();
    for (const s of this.shots.getChildren().slice()) {
      if (time > s.dieAt) s.destroy();
      else if (s.spin) s.rotation += delta * 0.015;
    }
    for (const m of this.medkits.getChildren().slice()) {
      const left = m.expireAt - time;
      if (left <= 0) m.destroy();
      else {
        if (left < 3000) m.setAlpha(REDUCED ? 0.6 : Math.floor(time / 120) % 2 ? 0.3 : 1); // about to vanish
        if (p.hp < p.stats.maxHp) this.pull(m, MEDKIT_PULL, delta);
      }
    }
    this.updateOrbs(time, delta);
    if (this.combo && time > this.comboUntil) this.endCombo();
    if (this.slowEnd && time > this.slowEnd) this.endSlowmo();
    this.updateToxic(time);
    this.updateBurns(time);
    if (this.twist) this.updateTwist(time);
    if (this.survivor) this.updateSurvivor(time, delta);

    // spawner
    if (time > this.nextSpawn && this.queue.length && this.aliveCount - (this.boss?.alive ? 1 : 0) < this.plan.maxAlive) {
      this.spawnZombie(this.queue.pop());
      this.nextSpawn = time + this.plan.spawnMs * (0.6 + Math.random() * 0.8);
    }

    if (!this.cleared && !this.leaving && time > this.spawnStart) { this.floorMs += delta; this.run.ms = (this.run.ms || 0) + delta; }

    // floor clear?
    if (!this.cleared && time > this.spawnStart && this.queue.length === 0 && this.aliveCount <= 0 &&
        (!this.isBossFloor || this.bossDead) && (this.twist !== 'elite' || this.eliteSpawned)) {
      this.unlockStairs();
      if (this.teaching) { try { localStorage.setItem(TAUGHT_KEY, '1'); } catch { /* fine */ } }
    }

    let remaining = this.queue.length + Math.max(0, this.aliveCount);
    if (this.twist === 'lockdown' && !this.cleared) remaining = `SURVIVE ${Math.max(0, Math.ceil((this.lockEnd - time) / 1000))}s`;
    this.hud.update(time, remaining, this.boss);
    const sc = this.run.superCharge;
    if (sc >= 1 && !this.superWasReady) { this.toast('SUPER READY!', TEAL_HEX); buzz([10, 40, 10]); }
    this.superWasReady = sc >= 1;
    t.setSuper(sc);
    t.draw(time);
  }

  // ----------------------------------------------------------------- toxic
  updateToxic(time) {
    const p = this.player;
    this.clouds = this.clouds.filter((c) => {
      if (time > c.until) return false;
      if (time > this.nextToxic && Math.hypot(p.cx - c.x, p.cy - c.y) < c.r) this.toxicTick(time, c.dmg);
      return true;
    });
    if (this.hazard.size && time > this.nextToxic) {
      const key = `${Math.floor(p.cx / TILE)},${Math.floor(p.cy / TILE)}`;
      if (this.hazard.has(key)) this.toxicTick(time, 4 * this.plan.dmgScale);
    }
  }

  toxicTick(time, dmg) {
    this.nextToxic = time + 500;
    this.damagePlayer(dmg * this.player.stats.toxicMul, true);
    this.emitters.goo.explode(3, this.player.cx, this.player.cy + 6);
  }

  toxicCloud(x, y, r, ms, scale = 1) {
    const img = this.add.image(x, y, 'cloud').setDepth(943).setScale(0.3).setAlpha(0.85);
    this.tweens.add({ targets: img, scale: (r * 2) / img.width, duration: 300, ease: 'Back.Out' });
    this.tweens.add({ targets: img, angle: 40, duration: ms });
    this.tweens.add({ targets: img, alpha: 0, delay: ms - 500, duration: 500, onComplete: () => img.destroy() });
    this.clouds.push({ x, y, r, until: this.time.now + ms, dmg: 4.5 * scale });
  }

  // ----------------------------------------------------------------- combat
  // Knockback, blasts or crowd shoves can squeeze a zombie into or past a wall, where nothing can
  // reach it and the floor never clears. If one sits inside a wall for a moment, put it on the
  // nearest open tile.
  keepInside(z, time, wait = 300) {
    if (z.alive === false || !z.body) return;
    const c = Math.floor(z.cx / TILE), r = Math.floor(z.cy / TILE);
    const open = r >= 0 && r < ROWS && c >= 0 && c < COLS && !this.solid[r][c];
    if (open) { z.stuckSince = 0; return; }
    if (!z.stuckSince) { z.stuckSince = time; return; }
    if (time - z.stuckSince < wait) return;
    const sc = Phaser.Math.Clamp(c, 0, COLS - 1), sr = Phaser.Math.Clamp(r, 0, ROWS - 1);
    const seen = new Set([`${sc},${sr}`]), q = [[sc, sr]];
    while (q.length) {
      const [qc, qr] = q.shift();
      if (!this.solid[qr][qc]) {
        const dx = qc * TILE + TILE / 2 - z.cx, dy = qr * TILE + TILE / 2 - z.cy;
        z.body.reset(z.x + dx, z.y + dy);
        z.stuckSince = 0;
        return;
      }
      for (const [ac, ar] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = qc + ac, nr = qr + ar, k = `${nc},${nr}`;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || seen.has(k)) continue;
        seen.add(k); q.push([nc, nr]);
      }
    }
  }

  // One thumb: Rook picks his own target and fires whenever one is in sight.
  oneThumbAim(mx, my) {
    const p = this.player;
    const range = this.twist === 'blackout' ? Math.min(210, p.cur().st.range) : p.cur().st.range;
    const c = autoTarget(this, range, this.target);
    this.target = c?.z || null;
    if (c) { p.aim = c.ang; this.lullSince = 0; return true; }
    if (mx || my) p.aim = Math.atan2(my, mx);
    const now = this.time.now, s = p.cur();
    if (!this.lullSince) this.lullSince = now;
    else if (now - this.lullSince > 600 && s.ammo < s.st.mag * 0.5) p.startReload(now);
    return false;
  }

  // One thumb: has Rook been standing still long enough to steady his aim?
  steady(time) {
    const still = this.player.body.velocity.length() < 12;
    if (!still) { this.steadySince = 0; return false; }
    if (!this.steadySince) this.steadySince = time;
    return time - this.steadySince >= STEADY_MS;
  }

  // Phone aiming (see game/aim.js). Returns whether to fire this frame.
  touchAim(mx, my) {
    const p = this.player, t = this.touch;
    const range = this.twist === 'blackout' ? Math.min(210, p.cur().st.range) : p.cur().st.range;
    const thumb = t.aimPtr !== null;
    const pointed = thumb && t.aim.mag > 0.2 ? Math.atan2(t.aim.y, t.aim.x) : null;
    if (aimMode() === 'auto') {
      if (thumb) { // manual override while the right thumb is down
        this.target = null;
        if (pointed !== null) p.aim = pointed;
        return true;
      }
      const c = autoTarget(this, range, this.target);
      this.target = c?.z || null;
      if (c) { p.aim = c.ang; this.lullSince = 0; }
      else {
        if (mx || my) p.aim = Math.atan2(my, mx);
        // nothing in sight for a moment: top up a half-empty magazine
        const now = this.time.now, s = p.cur();
        if (!this.lullSince) this.lullSince = now;
        else if (now - this.lullSince > 600 && s.ammo < s.st.mag * 0.5) p.startReload(now);
      }
      return !!c;
    }
    // assist
    if (pointed !== null) p.aim = pointed;
    else if (!thumb && (mx || my)) p.aim = Math.atan2(my, mx);
    const c = thumb ? assistTarget(this, range, p.aim) : null;
    this.target = c?.z || null;
    if (c) p.aim = c.ang;
    return thumb;
  }

  // Phone players: when this gun is empty or reloading, switch to the other one if it's loaded.
  // The empty gun keeps reloading in the background.
  autoSwap(time) {
    const p = this.player, other = p.slots[1 - p.slotIdx];
    if (!other || other.ammo <= 0 || other.reloadEnd > time) return;
    if (p.swap()) this.hud.refreshLoadout();
  }

  // Small corner brackets around whatever aim help has locked onto.
  drawReticle(time) {
    const g = this.reticle;
    g.clear();
    const z = this.target;
    if (!z || !z.alive || !z.body) { this.target = null; return; }
    const r = Math.max(12, z.body.halfWidth + 6) + Math.sin(time / 120) * 1.5;
    const L = 5;
    g.lineStyle(2, TEAL, 0.9);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = z.cx + sx * r, y = z.cy + sy * r;
      g.lineBetween(x, y, x - sx * L, y);
      g.lineBetween(x, y, x, y - sy * L);
    }
  }

  tryFire(time) {
    const p = this.player;
    const s = p.cur();
    const touch = this.lastInput === 'touch';
    if (p.isReloading(time)) { if (touch) this.autoSwap(time); return; }
    const steady = touch && this.touch.oneThumb && this.steady(time);
    if (time - s.lastShot < s.st.fireMs * (steady ? STEADY_FIRE : 1)) return;
    if (s.ammo <= 0) { p.startReload(time); if (touch) this.autoSwap(time); return; }
    s.lastShot = time;
    const rounds = s.st.burst || 1;
    this.fireRound(s);
    for (let i = 1; i < rounds; i++) {
      this.time.delayedCall(i * 70, () => {
        if (!this.over && !this.leaving && s.ammo > 0 && p.cur() === s && !p.isReloading(this.time.now)) this.fireRound(s);
      });
    }
  }

  fireRound(s) {
    const p = this.player;
    const time = this.time.now;
    s.ammo--;
    const mods = p.stats.mods;
    const lastRound = s.ammo === 0 && mods.boom;
    const { x: mx, y: my } = p.muzzle();
    const lift = p.cy - p.handY; // gun height above the feet
    for (let i = 0; i < s.st.pellets; i++) {
      const ang = p.aim + (Math.random() * 2 - 1) * s.st.spread;
      const tracer = !s.st.proj;
      const b = this.bullets.create(mx, my, tracer ? 'fx_tracer' : s.st.proj);
      b.setRotation(ang).setDepth(945);
      if (tracer) b.setBlendMode('ADD').setScale(s.st.pellets > 1 ? 0.5 : 0.7, 0.8);
      b.body.setSize(6, 6);
      b.lift = lift;
      b.px = p.cx; b.py = p.cy; // hit test starts at the shooter's feet, so point-blank shots land
      b.body.setVelocity(Math.cos(ang) * s.st.speed, Math.sin(ang) * s.st.speed);
      const crit = Math.random() < p.stats.crit;
      b.dmg = s.st.dmg * (crit ? 2 : 1);
      if (crit) b.setTint(0xff66ff);
      b.crit = crit;
      b.pierceLeft = s.st.pierce + PIERCE[mods.pierce || 0];
      if (mods.pierce === 2) b.dmg *= 1.15;
      b.hit = new Set();
      b.knock = s.st.knock;
      b.blast = s.st.blast || 0;
      b.speed = s.st.speed;
      b.bounces = s.st.flame ? 0 : RICOCHET[mods.ricochet || 0];
      b.chainOdds = mods.chain ? 0.4 / s.st.pellets : 0; // ~40% of shots arc, however many pellets
      if (lastRound && i === 0) { // Last Round Boom
        b.blast = Math.max(b.blast, 64);
        b.dmg *= BOOM[mods.boom];
        b.setTint(0xff5f56).setScale(1.6);
      }
      const life = (s.st.range / s.st.speed) * 1000 * (0.9 + Math.random() * 0.2);
      b.dieAt = time + life;
      if (s.st.flame) {
        b.setScale(0.6).setAngle(Math.random() * 360);
        this.tweens.add({ targets: b, scale: 1.6, alpha: 0.2, duration: life });
      }
    }
    if (!s.st.flame) this.muzzleFlash(mx, my, p.aim, s);
    if (s.st.pellets > 1 || s.st.shake) this.cameras.main.shake(60, 0.003);
    if (s.ammo <= 0) p.startReload(time);
  }

  // Muzzle flash: a bright star at the barrel, a brief warm light on the floor, and a spent shell.
  muzzleFlash(x, y, ang, s) {
    const big = s.st.pellets > 1 || s.st.blast || s.st.dmg >= 60;
    const col = s.st.proj === 'plasma' || s.st.proj === 'rail' ? 0x7ff5ff : 0xffc870;
    const star = this.add.image(x, y, 'fx_muzzle').setOrigin(0.1, 0.5).setRotation(ang).setDepth(946)
      .setBlendMode('ADD').setTint(col === 0xffc870 ? 0xffffff : col).setScale(big ? 0.6 : 0.42, (big ? 0.6 : 0.42) * (0.8 + Math.random() * 0.4));
    const light = this.add.image(x, y, 'fx_glow').setDepth(5).setBlendMode('ADD').setTint(col)
      .setScale(big ? 2 : 1.3).setAlpha(big ? 0.45 : 0.3);
    this.tweens.add({ targets: light, alpha: 0, duration: 110, onComplete: () => light.destroy() });
    this.time.delayedCall(40, () => star.destroy());
    if (!s.st.proj) {
      const deg = Phaser.Math.RadToDeg(ang) + (Math.cos(ang) >= 0 ? 100 : -100); // ejected to the gun's right side
      this.emitters.shells.setEmitterAngle({ min: deg - 25, max: deg + 25 });
      this.emitters.shells.emitParticleAt(this.player.gun.x, this.player.gun.y, s.st.pellets > 1 ? 1 : 1);
    }
  }

  bulletHitWall(b) {
    if (b.bounces > 0 && !b.blast && this.ricochet(b)) return;
    if (b.blast) this.explode(b.x, b.y + b.lift, b.blast, b.dmg);
    else { this.emitters.spark.explode(3, b.x, b.y); this.emitters.glow.explode(2, b.x, b.y); }
    b.destroy();
  }

  // Bullets are drawn at gun height, but everything they hit is tested at foot level: zombies' physics circles
  // and the floor's solid tiles (the same grid auto-aim uses for line of sight). Each bullet's ground point
  // (b.y + b.lift) is checked along the whole path it moved this frame, so fast rounds can't skip through.
  bulletHits() {
    const zs = this.zombies.getChildren();
    for (const b of this.bullets.getChildren().slice()) {
      if (!b.active) continue;
      const x1 = b.x, y1 = b.y + b.lift, x0 = b.px, y0 = b.py;
      b.px = x1; b.py = y1;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), l2 = len * len || 1;
      // first solid tile along the path (if any): nothing beyond it can be hit
      let wallT = Infinity, freeT = 0;
      for (let d = 0; d <= len; d += 4) {
        const t = len ? d / len : 0;
        const c = Math.floor((x0 + dx * t) / TILE), r = Math.floor((y0 + dy * t) / TILE);
        if (this.solid[r]?.[c] !== false) { wallT = t; freeT = len ? Math.max(0, d - 4) / len : 0; break; }
      }
      const hits = [];
      for (const z of zs) {
        if (!z.alive || !z.body || b.hit.has(z)) continue;
        const zx = z.body.center.x, zy = z.body.center.y;
        const t = Math.max(0, Math.min(1, ((zx - x0) * dx + (zy - y0) * dy) / l2));
        if (t <= wallT && Math.hypot(x0 + dx * t - zx, y0 + dy * t - zy) <= z.body.halfWidth + 3) hits.push([t, z]);
      }
      hits.sort((a, c) => a[0] - c[0]);
      for (const [, z] of hits) { if (!b.active) break; this.onBulletHit(b, z); }
      if (b.active && wallT !== Infinity) {
        // stop it just short of the wall (ground point), then bounce or burst there
        const t = freeT;
        b.setPosition(x0 + dx * t, y0 + dy * t - b.lift);
        b.px = b.x; b.py = b.y + b.lift;
        this.bulletHitWall(b);
      }
    }
  }

  onBulletHit(b, z) {
    if (!b.active || !z.alive || b.hit.has(z)) return;
    if (b.blast) { this.explode(b.x, b.y + b.lift, b.blast, b.dmg); b.destroy(); return; }
    if (z.blocks?.(b)) {
      this.emitters.spark.explode(5, b.x, b.y);
      z.shieldHit(b.dmg, this);
      b.destroy();
      return;
    }
    b.hit.add(z);
    const kx = Math.cos(b.rotation) * b.knock, ky = Math.sin(b.rotation) * b.knock;
    this.emitters.goo.explode(4, b.x, b.y);
    const dmg = b.dmg * this.comboMul();
    z.hurt(dmg, kx, ky, this);
    this.hitNum(z, dmg, b.crit);
    this.applyHitMods(z, b.dmg, b);
    if (b.pierceLeft > 0) b.pierceLeft--;
    else b.destroy();
  }

  // Area damage from launcher / plasma rounds. Never hurts the player.
  explode(x, y, r, dmg) {
    this.emitters.fire.explode(18, x, y);
    this.emitters.dust.explode(8, x, y);
    this.ring(x, y, r, 0xff8a2a);
    this.cameras.main.shake(90, 0.006);
    for (const z of this.zombies.getChildren().slice()) {
      if (!z.alive) continue;
      const dx = z.cx - x, dy = z.cy - y, d = Math.hypot(dx, dy) || 1;
      if (d > r + (z.isBoss ? 26 : 8)) continue;
      const hit = dmg * (d < r * 0.5 ? 1 : 0.6) * this.comboMul();
      z.hurt(hit, (dx / d) * 220, (dy / d) * 220, this);
      this.hitNum(z, hit, false);
    }
  }

  // Shove-dash (the old melee button): dash a short way where you're moving (or aiming), then
  // shove everything around you away. Shoved zombies are dazed: they can't move, bite or dodge.
  // A shove breaks a riot shield outright, and Executives stay dazed longer.
  melee(time, flick = null) {
    const p = this.player;
    if (time - p.lastMelee < p.stats.meleeCd || this.leaving) return;
    p.lastMelee = time;
    const v = p.body.velocity;
    const ang = flick ?? (v.length() > 30 ? Math.atan2(v.y, v.x) : p.aim);
    p.dash(ang, time);
    buzz(12);
    this.emitters.dust.explode(8, p.cx, p.cy + 8);
    this.time.delayedCall(DASH_MS, () => this.shoveBurst());
  }

  shoveBurst() {
    if (this.over) return;
    const p = this.player;
    const reach = 66;
    this.ring(p.cx, p.cy, reach, 0xffffff);
    this.cameras.main.shake(70, 0.004);
    for (const z of this.zombies.getChildren().slice()) {
      if (!z.alive) continue;
      const dx = z.cx - p.cx, dy = z.cy - p.cy;
      const d = Math.hypot(dx, dy) || 1;
      const rad = z.isBoss ? z.width * 0.4 : 0;
      if (d > reach + rad) continue;
      this.emitters.dust.explode(6, z.cx, z.cy);
      if (z.shield && z.shieldHp > 0) z.shieldHit(1e9, this); // shields can't take a shove
      const dmg = p.stats.meleeDmg * this.meleeScale() * this.comboMul();
      z.hurt(dmg, (dx / d) * 300, (dy / d) * 300, this);
      this.hitNum(z, dmg, false);
      if (z.alive && !z.isBoss) z.stagger(z.kind === 'executive' ? 1500 : 500);
    }
  }

  // Melee keeps up a bit as the tower gets tougher.
  meleeScale() { return 1 + (this.plan.hpScale - 1) * 0.5; }

  onBite(z) {
    const time = this.time.now;
    if (this.over || !z.canBite(time) || time - z.lastHit < 700) return;
    if (this.dodging(time)) { z.lastHit = time; this.closeCall(z.cx, z.cy); return; }
    z.lastHit = time;
    const dmg = z.isBoss ? z.contactDamage() : z.dmg;
    z.attackAnim?.(time);
    if (z.isBoss && (z.state === 'charge' || z.contactKnock)) {
      const dx = this.player.cx - z.cx, dy = this.player.cy - z.cy, d = Math.hypot(dx, dy) || 1;
      this.player.knock((dx / d) * 450, (dy / d) * 450, 220);
    }
    this.damagePlayer(dmg);
  }

  damagePlayer(dmg, quiet = false) {
    const r = this.player.hurt(dmg, this.time.now, quiet);
    if (r === 'dead') this.onPlayerDeath();
    else if (r === 'revived') { this.toast('SECOND WIND!', '#ffe066'); this.cameras.main.flash(300, 255, 230, 100); }
    else if (r === 'laststand') { this.toast('MARCUS PULLS YOU UP!', '#ffc27f'); this.cameras.main.flash(300, 255, 194, 127); buzz(80); }
    else if (r > 0 && !quiet) { this.cameras.main.shake(90, 0.005); buzz(25); if (this.combo) this.endCombo(true); }
  }

  // ------------------------------------------------------- enemy projectiles
  enemyShot(x, y, ang, o) {
    const s = this.shots.create(x, y, o.key || 'goo');
    s.setDepth(944).setRotation(ang);
    if (this.anims.exists(`${o.key}_play`)) s.play(`${o.key}_play`);
    const r = 4;
    s.body.setCircle(r, s.width / 2 - r, s.height / 2 - r);
    s.body.setVelocity(Math.cos(ang) * o.speed, Math.sin(ang) * o.speed);
    s.dmg = o.dmg;
    s.toxic = !!o.toxic;
    s.root = o.root || 0;
    s.spin = !!o.spin;
    s.dieAt = this.time.now + (o.life || 3500);
    return s;
  }

  shotHitWall(s) {
    (s.toxic ? this.emitters.goo : this.emitters.dust).explode(5, s.x, s.y);
    s.destroy();
  }

  onShotHit(s) {
    if (!s.active || this.over) return;
    const p = this.player;
    if (this.dodging(this.time.now)) { this.closeCall(s.x, s.y); s.destroy(); return; }
    this.damagePlayer(s.toxic ? s.dmg * p.stats.toxicMul : s.dmg);
    if (s.root) { p.root(s.root); this.toast('PINNED!', '#ff8a2a'); }
    (s.toxic ? this.emitters.goo : this.emitters.spark).explode(6, s.x, s.y);
    s.destroy();
  }

  onEnemyKilled(z) {
    this.aliveCount--;
    this.run.kills++;
    const p = this.player;
    this.addCombo();
    this.addSuper(SUPER_PER_KILL);
    if (!z.isBoss && Math.random() < ORB_ODDS) this.dropOrb(z.cx, z.cy);
    if (z.elite) this.eliteDown(z);
    if (!z.isBoss && !this.lockdownOver) this.tickMeter();
    if (p.stats.leech) p.heal(p.stats.leech);
    const big = z.isBoss;
    this.emitters.goo.explode(big ? 40 : 14, z.cx, z.cy);
    this.splats.fillStyle(0x2a4a34, 0.55);
    for (let i = 0; i < (big ? 9 : 4); i++) {
      this.splats.fillCircle(z.cx + (Math.random() * 2 - 1) * (big ? 30 : 10), z.cy + (Math.random() * 2 - 1) * 8, 2 + Math.random() * (big ? 8 : 5));
    }
    z.body.enable = false;
    if (z.rig) {
      z.setAngle(0).clearTint();
      z.rig.die();
      this.tweens.add({ targets: z, alpha: 0, delay: big ? 1600 : 650, duration: 400, onComplete: () => z.destroy() });
    } else if (z.real && this.anims.exists(`${z.artKey}_death`)) {
      z.animLock = Infinity;
      z.setAngle(0).setScale(1).clearTint();
      z.play(`${z.artKey}_death`);
      this.tweens.add({ targets: z, alpha: 0, delay: big ? 1600 : 650, duration: 400, onComplete: () => z.destroy() });
    } else {
      this.tweens.add({ targets: z, alpha: 0, scaleX: 1.3, scaleY: 0.25, y: z.y + 8, duration: 280, onComplete: () => z.destroy() });
    }

    if (z.isBoss) {
      this.bossDead = true;
      window.NSKNClips?.finish('Zombie Tower · Floor ' + this.floorN + ' boss defeated');
      this.queue = [];
      this.cameras.main.shake(400, 0.02);
      this.cameras.main.flash(250, 61, 255, 197);
      buzz([40, 30, 80]);
      for (const o of this.zombies.getChildren().slice()) if (o !== z && o.alive) o.hurt(1e9, 0, 0, this);
      for (const s of this.shots.getChildren().slice()) s.destroy();
      this.clouds = [];
      if (this.isFinalFloor) this.victory();
      else this.dropMedkit(z.cx, z.cy, true);
    } else if (Math.random() < 0.03 * (p.stats.scavenger ? 2 : 1)) {
      this.dropMedkit(z.cx, z.cy);
    }
  }

  dropMedkit(x, y, big = false, heal = 0, ms = 0) {
    const m = this.medkits.create(x, y, 'medkit').setDepth(5);
    m.heal = Math.round((heal || (big ? 40 : 15)) * this.player.stats.medkitMul);
    m.expireAt = this.time.now + (ms || (big ? 60000 : 12000));
    if (big) m.setScale(1.5);
  }

  pickMedkit(m) {
    if (!m.active) return;
    const p = this.player;
    if (p.hp >= p.stats.maxHp) return;
    p.heal(m.heal);
    this.toast(`+${m.heal} HP`, '#4ade80');
    buzz(15);
    m.destroy();
  }

  // ------------------------------------------------------------- weapon mods
  applyHitMods(z, dmg, b) {
    const mods = this.player.stats.mods;
    const now = this.time.now;
    if (mods.burn && z.alive) {
      // keep the stronger burn if one is already going (bosses start without these fields)
      const still = z.burnUntil > now ? z.burnDps || 0 : 0;
      z.burnDps = Math.max(still, (dmg * BURN[mods.burn]) / 2);
      z.burnUntil = now + 2000;
    }
    if (mods.cryo && z.alive && !z.isBoss) {
      z.slowUntil = now + 1000;
      z.slowMul = 1 - CRYO[mods.cryo];
      this.emitters.ice.explode(3, z.cx, z.cy);
    }
    if (mods.chain && b.chainOdds && Math.random() < b.chainOdds) this.chainFrom(z, dmg * CHAIN, mods.chain);
  }

  // Chain Shock: arc to the nearest other zombies.
  chainFrom(z, dmg, n) {
    const near = this.zombies.getChildren()
      .filter((o) => o !== z && o.alive && o.body && Math.hypot(o.cx - z.cx, o.cy - z.cy) < 120)
      .sort((a, c) => Math.hypot(a.cx - z.cx, a.cy - z.cy) - Math.hypot(c.cx - z.cx, c.cy - z.cy))
      .slice(0, n);
    if (!near.length) return;
    const g = this.add.graphics().setDepth(946);
    g.lineStyle(2, 0x66d9ff, 1);
    let from = { x: z.cx, y: z.cy };
    for (const o of near) {
      // jagged bolt
      g.beginPath(); g.moveTo(from.x, from.y);
      for (let i = 1; i < 4; i++) {
        const t = i / 4;
        g.lineTo(from.x + (o.cx - from.x) * t + (Math.random() * 10 - 5), from.y + (o.cy - from.y) * t + (Math.random() * 10 - 5));
      }
      g.lineTo(o.cx, o.cy); g.strokePath();
      o.hurt(dmg, 0, 0, this);
      this.hitNum(o, dmg, false);
      from = { x: o.cx, y: o.cy };
    }
    this.tweens.add({ targets: g, alpha: 0, duration: 140, onComplete: () => g.destroy() });
  }

  // Incendiary: burning zombies take damage every quarter second.
  updateBurns(time) {
    for (const z of this.zombies.getChildren()) {
      if (!z.alive || !(z.burnUntil > time) || time < (z.nextBurn || 0) || !(z.burnDps > 0)) continue;
      z.nextBurn = time + 250;
      this.emitters.fire.explode(2, z.cx, z.cy - 4);
      z.hurt(z.burnDps / 4, 0, 0, this);
    }
  }

  // Ricochet: bounce toward the nearest zombie in sight, or straight back if none.
  ricochet(b) {
    b.bounces--;
    b.dmg *= RICOCHET_DMG[this.player.stats.mods.ricochet || 1];
    const range = 320;
    let best = null, bd = Infinity;
    for (const z of this.zombies.getChildren()) {
      if (!z.alive || !z.body || b.hit.has(z)) continue;
      const d = Math.hypot(z.cx - b.x, z.cy - (b.y + b.lift));
      if (d < bd && d < range) { best = z; bd = d; }
    }
    const ang = best ? Math.atan2(best.cy - (b.y + b.lift), best.cx - b.x) : b.rotation + Math.PI;
    b.body.setVelocity(Math.cos(ang) * b.speed, Math.sin(ang) * b.speed);
    b.setRotation(ang);
    b.dieAt = this.time.now + (range / b.speed) * 1000;
    this.emitters.spark.explode(3, b.x, b.y);
    return true;
  }

  // ------------------------------------------------- combo, super, orbs, slow-mo
  comboMul() { return 1 + Math.min(0.5, Math.floor(this.combo / 5) * 0.1); }

  addCombo() {
    const now = this.time.now;
    this.combo = now < this.comboUntil ? this.combo + 1 : 1;
    this.comboUntil = now + COMBO_MS;
    this.run.topStreak = Math.max(this.run.topStreak || 0, this.combo);
    if (this.combo === this.streakToBeat + 1 && this.streakToBeat >= 5) this.toast(`${this.combo} IN A ROW: YOUR BEST STREAK YET!`, TEAL_HEX);
    if (this.combo >= 3) this.hud.combo(this.combo, this.comboMul());
    if (this.combo === 10 || this.combo === 25 || this.combo === 50 || (this.combo > 50 && this.combo % 25 === 0)) {
      if (this.combo !== this.streakToBeat + 1) this.toast(`${this.combo} STREAK!`, '#ffe066');
      this.addSuper(SUPER_PER_ORB);
    }
  }

  endCombo(hit = false) {
    if (this.combo >= 3) this.hud.comboEnd(hit);
    if (this.combo > this.streakToBeat) { recordBests(this.run); this.streakToBeat = this.combo; }
    this.combo = 0;
    this.comboUntil = 0;
  }

  addSuper(n) { this.run.superCharge = Math.min(1, (this.run.superCharge || 0) + n); }

  // SHOCKWAVE: a big blast around Rook. Heavy damage, throws zombies back and dazes them, wipes out spit and
  // bullets in the air, and a moment of slow motion.
  superBlast() {
    const p = this.player;
    this.run.superCharge = 0;
    this.superWasReady = false;
    this.ring(p.cx, p.cy, SUPER_REACH, TEAL);
    this.ring(p.cx, p.cy, SUPER_REACH * 0.6, 0xffffff);
    this.emitters.glow.explode(30, p.cx, p.cy);
    this.emitters.goo.explode(20, p.cx, p.cy);
    if (!REDUCED) this.cameras.main.flash(160, 61, 255, 197);
    this.cameras.main.shake(260, 0.012);
    buzz([30, 30, 60]);
    this.toast('SHOCKWAVE!', TEAL_HEX);
    for (const s of this.shots.getChildren().slice()) s.destroy();
    const base = (60 + 25 * this.floorN / 10) * this.meleeScale();
    for (const z of this.zombies.getChildren().slice()) {
      if (!z.alive) continue;
      const dx = z.cx - p.cx, dy = z.cy - p.cy, d = Math.hypot(dx, dy) || 1;
      if (d > SUPER_REACH + (z.isBoss ? z.width * 0.4 : 8)) continue;
      if (z.shield && z.shieldHp > 0) z.shieldHit(1e9, this);
      const dmg = (z.isBoss ? base * 1.5 : base * 2.5) * (d < SUPER_REACH * 0.5 ? 1 : 0.7);
      z.hurt(dmg, (dx / d) * 420, (dy / d) * 420, this);
      this.hitNum(z, dmg, false);
      if (z.alive && !z.isBoss) z.stagger(1400);
    }
    p.invulnUntil = Math.max(p.invulnUntil, this.time.now + 500);
    this.slowmo(380, 0.4);
  }

  dropOrb(x, y) {
    if (this.orbs.getLength() >= 24) return;
    // drawn above the room's darkness (like Rook's ring), so orbs show on blackout floors too
    const o = this.add.image(x, y, 'fx_glow').setBlendMode('ADD').setTint(TEAL).setScale(0.5).setDepth(943);
    o.core = this.add.image(x, y, 'fx_dot').setBlendMode('ADD').setTint(0xc8fff0).setScale(0.8).setDepth(943);
    o.vx = (Math.random() * 2 - 1) * 60; o.vy = (Math.random() * 2 - 1) * 60; // pops out a little
    o.born = this.time.now;
    o.expireAt = this.time.now + ORB_MS;
    this.orbs.add(o);
  }

  updateOrbs(time, delta) {
    const p = this.player, dt = delta / 1000, now = this.time.now;
    for (const o of this.orbs.getChildren().slice()) {
      const left = o.expireAt - now;
      if (left <= 0) { o.core.destroy(); o.destroy(); continue; }
      const dx = p.cx - o.x, dy = p.cy - o.y, d = Math.hypot(dx, dy) || 1;
      if (d < 14) {
        this.addSuper(SUPER_PER_ORB);
        this.emitters.glow.explode(4, o.x, o.y);
        o.core.destroy(); o.destroy();
        continue;
      }
      if (d < ORB_PULL && now - o.born > 250) {
        // pulled in, faster the closer it gets
        const pull = 260 + (1 - d / ORB_PULL) * 520;
        o.vx = (dx / d) * pull; o.vy = (dy / d) * pull;
      } else { o.vx *= 0.9; o.vy *= 0.9; }
      o.x += o.vx * dt; o.y += o.vy * dt;
      const bob = REDUCED ? 0 : Math.sin(now / 160 + o.born) * 1.5;
      const fade = left < 2000 ? (REDUCED ? 0.6 : Math.floor(now / 120) % 2 ? 0.35 : 1) : 1;
      o.setPosition(o.x, o.y).setAlpha(0.8 * fade);
      o.core.setPosition(o.x, o.y + bob).setAlpha(fade);
    }
  }

  // Medkits slide toward Rook when he is close (and hurt), like the orbs.
  pull(m, reach, delta) {
    const p = this.player;
    const dx = p.cx - m.x, dy = p.cy - m.y, d = Math.hypot(dx, dy) || 1;
    if (d > reach || d < 4) { m.body?.setVelocity(0, 0); return; }
    const sp = 200 + (1 - d / reach) * 360;
    m.body?.setVelocity((dx / d) * sp, (dy / d) * sp);
  }

  // Dashing (or just finished a dash): bites and shots pass through.
  dodging(time) {
    const p = this.player;
    return p.isDashing(time) || (time < p.invulnUntil && time < p.dashUntil + 60);
  }

  // Close call: dashed through an attack. Time slows for a moment and the super meter gets a boost.
  closeCall(x, y) {
    const now = this.time.now;
    if (now < this.nextSlowmo) return;
    this.nextSlowmo = now + SLOWMO_COOLDOWN;
    this.addSuper(SUPER_PER_DODGE);
    this.emitters.glow.explode(6, x, y);
    this.toast('CLOSE CALL!', TEAL_HEX);
    buzz(20);
    this.slowmo(SLOWMO_MS, SLOWMO_SCALE);
  }

  // Slow everything on this floor for `ms` real milliseconds. Rook keeps firing at full speed.
  slowmo(ms, scale) {
    this.slowEnd = Math.max(this.slowEnd, (this.loopNow ?? this.game.loop.time) + ms);
    this.time.timeScale = scale;
    this.tweens.timeScale = scale;
    this.physics.world.timeScale = 1 / scale; // arcade physics: bigger = slower
    this.anims.globalTimeScale = scale;
    this.hud.slowmo(true);
  }

  endSlowmo() {
    this.slowEnd = 0;
    if (this.time) this.time.timeScale = 1;
    if (this.tweens) this.tweens.timeScale = 1;
    if (this.physics?.world) this.physics.world.timeScale = 1;
    if (this.anims) this.anims.globalTimeScale = 1;
    this.hud?.slowmo(false);
  }

  // Floor 1, until it has been cleared once: how to play, in the words of the controls in use.
  floorOneTips() {
    if (!this.teaching) return false;
    try { if (localStorage.getItem(TAUGHT_KEY)) return false; } catch { return false; }
    const t = this.touch;
    const tips = this.lastInput !== 'touch' && !TOUCH
      ? ['WASD TO MOVE', 'AIM WITH THE MOUSE. HOLD LEFT CLICK TO SHOOT', 'R TO RELOAD. SPACE TO SHOVE THEM BACK', 'KILLS FILL YOUR SUPER. F TO FIRE IT']
      : t.oneThumb
        ? ['DRAG ANYWHERE TO MOVE. ROOK SHOOTS FOR YOU', 'STAND STILL TO SHOOT FASTER', 'FLICK TO DASH. DOUBLE-TAP TO SHOVE', 'KILLS AND TEAL ORBS CHARGE YOUR SUPER']
        : ['LEFT THUMB MOVES', 'RIGHT THUMB AIMS. ROOK SHOOTS', 'SHOVE PUSHES THEM BACK. RELOAD IS AUTOMATIC TOO', 'KILLS AND TEAL ORBS CHARGE YOUR SUPER'];
    tips.forEach((m, i) => this.time.delayedCall(900 + i * 2600, () => !this.over && this.toast(m, '#e8e2d4')));
    try { localStorage.setItem(ONCE_KEY, '1'); } catch { /* fine */ } // these cover the one-thumb tips too
    return true;
  }

  // First time on a phone with one-thumb controls: how to play, once per device.
  oneThumbTips() {
    if (!this.touch.oneThumb || this.lastInput !== 'touch') return;
    try { if (localStorage.getItem(ONCE_KEY)) return; localStorage.setItem(ONCE_KEY, '1'); } catch { return; }
    const tips = ['DRAG ANYWHERE TO MOVE. ROOK SHOOTS FOR YOU', 'STAND STILL TO SHOOT FASTER', 'FLICK TO DASH. DOUBLE-TAP TO SHOVE', 'GRAB THE TEAL ORBS TO CHARGE YOUR SUPER'];
    tips.forEach((m, i) => this.time.delayedCall(2200 + i * 2300, () => !this.over && this.toast(m, '#e8e2d4')));
  }

  // ------------------------------------------------------------ medkit meter
  // Every N kills, a medkit lands near you.
  tickMeter() {
    const p = this.player;
    this.run.meter = (this.run.meter || 0) + 1;
    if (this.run.meter < p.stats.meterNeed) return;
    this.run.meter = 0;
    const spot = this.openTileNear(p.cx, p.cy, 60, 150);
    if (!spot) return;
    this.dropMedkit(spot.x, spot.y, false, Math.round(p.stats.maxHp * 0.15), 20000);
    this.ring(spot.x, spot.y, 26, 0x4ade80);
    this.toast('MEDKIT DROPPED!', '#4ade80');
  }

  // A random open floor tile between minD and maxD from (x, y).
  openTileNear(x, y, minD, maxD) {
    const spots = [];
    for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
      if (this.solid[r][c] || this.hazard.has(`${c},${r}`)) continue;
      const cx = c * TILE + TILE / 2, cy = r * TILE + TILE / 2;
      const d = Math.hypot(cx - x, cy - y);
      if (d >= minD && d <= maxD) spots.push({ x: cx, y: cy });
    }
    return spots.length ? spots[Math.floor(Math.random() * spots.length)] : null;
  }

  // ----------------------------------------------------------------- twists
  setupTwist() {
    const t = this.twist;
    if (t === 'blackout') {
      canvasTexture(this, 'light', 300, 300, (ctx) => {
        const g = ctx.createRadialGradient(150, 150, 20, 150, 150, 150);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 300, 300);
      });
      canvasTexture(this, 'light_s', 120, 120, (ctx) => {
        const g = ctx.createRadialGradient(60, 60, 6, 60, 60, 60);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 120, 120);
      });
      this.dark = this.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(948);
    } else if (t === 'lockdown') {
      this.lockEnd = this.spawnStart + 45000;
      this.plan = { ...this.plan, spawnMs: this.plan.spawnMs * 0.85 };
    } else if (t === 'elite') {
      this.eliteAt = this.spawnStart + 7000;
    } else if (t === 'flooded') {
      this.zSpeedMul = 0.75;
      this.player.speedMul = 0.8;
      this.add.rectangle(W / 2, H / 2, W, H, 0x2a6fbf, 0.22).setDepth(1.5);
      for (let i = 0; i < 14; i++) { // ripples
        const e = this.add.ellipse(Math.random() * W, Math.random() * H, 30, 10).setStrokeStyle(1, 0xbfe3ff, 0.5).setDepth(1.6);
        this.tweens.add({ targets: e, scale: 2.2, alpha: 0, duration: 1600 + Math.random() * 900, repeat: -1, delay: Math.random() * 1500 });
      }
    }
  }

  updateTwist(time) {
    const t = this.twist;
    const p = this.player;
    if (t === 'blackout') {
      const d = this.dark;
      d.clear();
      d.fill(0x05040a, TOUCH ? 0.86 : 0.92); // dark, but Rook (lit, with his ring on top) always shows
      d.erase('light', p.cx - 150 + Math.cos(p.aim) * 45, p.cy - 150 + Math.sin(p.aim) * 45);
      if (this.cleared) d.erase('light_s', this.stairs.x - 60, this.stairs.y - 60);
      for (const m of this.medkits.getChildren()) d.erase('light_s', m.x - 60, m.y - 60);
      for (const o of this.orbs.getChildren()) d.erase('light_s', o.x - 60, o.y - 60); // orbs glow through the dark
    } else if (t === 'lockdown' && !this.cleared) {
      if (this.queue.length < 4) for (let i = 0; i < 6; i++) this.queue.push(this.plan.pick());
      if (time > this.lockEnd) {
        this.lockdownOver = true;
        this.queue = [];
        for (const z of this.zombies.getChildren().slice()) if (z.alive) z.hurt(1e9, 0, 0, this);
        this.toast('LOCKDOWN LIFTED', TEAL_HEX);
        this.unlockStairs();
      }
    } else if (t === 'elite' && !this.eliteSpawned && time > this.spawnStart && (time > this.eliteAt || this.queue.length === 0)) {
      this.spawnElite();
    }
  }

  spawnElite() {
    this.eliteSpawned = true;
    let type;
    do { type = this.plan.pick(); } while (type === 'blob' || type === 'spitter');
    const z = this.spawnZombie(type, true);
    z.elite = true;
    z.maxHp = z.hp = Math.round(z.maxHp * 8);
    z.dmg = Math.round(z.dmg * 1.5);
    z.speed *= 0.9;
    z.baseScale = 1.5;
    z.setScale(1.5).setTint(0xffc94a);
    if (z.shield) z.shieldHp *= 3;
    this.time.delayedCall(400, () => this.toast(`ELITE ${ENEMIES[type].name.toUpperCase()}!`, '#ffc94a'));
  }

  eliteDown(z) {
    buzz(50);
    const c = this.crates.create(z.cx, z.cy, 'crate').setDepth(6);
    this.tweens.add({ targets: c, y: c.y - 4, yoyo: true, repeat: -1, duration: 400 });
    this.toast('UPGRADE CRATE!', '#ffc94a');
  }

  // Elite's crate: +1 level on your current gun (or the other one), else a big heal.
  pickCrate(c) {
    if (!c.active) return;
    c.destroy();
    const p = this.player;
    const order = [p.slotIdx, 1 - p.slotIdx];
    for (const i of order) {
      const s = p.slots[i];
      if (!s || s.lvl >= MAX_LVL) continue;
      const ns = p.makeSlot({ id: s.id, lvl: s.lvl + 1 });
      ns.ammo = ns.st.mag;
      p.slots[i] = ns;
      this.hud.refreshLoadout();
      this.toast(`${WEAPONS[s.id].short} UPGRADED TO L${s.lvl + 1}!`, '#ffc94a');
      buzz(40);
      return;
    }
    p.heal(p.stats.maxHp * 0.5);
    this.toast('GUNS MAXED: +50% HP', '#4ade80');
  }

  // --------------------------------------------------------------- survivor
  setupSurvivor() {
    if (this.elevator || this.isBossFloor) return;
    const who = crewOnFloor(this.floorN);
    if (!who || this.run.crew.includes(who.id)) return;
    // an open tile far from you and the zombie spawns
    const spots = [];
    for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
      if (this.solid[r][c] || this.hazard.has(`${c},${r}`)) continue;
      const x = c * TILE + TILE / 2, y = r * TILE + TILE / 2;
      if (Math.hypot(x - this.startPos.x, y - this.startPos.y) < 260) continue;
      if (this.spawns.some((sp) => Math.hypot(sp.x - x, sp.y - y) < 96)) continue;
      if (Math.hypot(x - this.stairs.x, y - this.stairs.y) < 64) continue;
      spots.push({ x, y });
    }
    if (!spots.length) return;
    const at = spots[Math.floor(Math.random() * spots.length)];
    const img = (charReady(this, 'rook') ? charSprite(this, at.x, at.y + 13, 'rook', 'idle', 'S') : this.add.sprite(at.x, at.y, 'rook'))
      .setTint(0xffc27f).setDepth(at.y);
    const help = txt(this, at.x, at.y - 30, 'HELP!', 8, '#ffc27f', { ox: 0.5, stroke: '#000', strokeThickness: 3 }).setDepth(940);
    this.tweens.add({ targets: help, y: at.y - 34, yoyo: true, repeat: -1, duration: 350 });
    const bar = this.add.graphics().setDepth(940);
    this.survivor = { who, img, help, bar, x: at.x, y: at.y, hold: 100 };
    this.time.delayedCall(2600, () => this.toast(`${who.name.toUpperCase()} NEEDS HELP! REACH THEM`, '#ffc27f'));
  }

  updateSurvivor(time, delta) {
    const s = this.survivor, p = this.player;
    if (time < this.spawnStart) return;
    s.hold -= (100 / HOLD_MS) * delta; // they can only hold out so long
    for (const z of this.zombies.getChildren()) {
      if (z.alive && !z.isBoss && z.body && Math.hypot(z.cx - s.x, z.cy - s.y) < 22) s.hold -= (CONTACT_DRAIN * delta) / 1000;
    }
    s.bar.clear();
    s.bar.fillStyle(0x000000, 0.8).fillRect(s.x - 15, s.y - 22, 30, 5);
    s.bar.fillStyle(s.hold > 35 ? 0xffc27f : 0xff5f56, 1).fillRect(s.x - 14, s.y - 21, 28 * Math.max(0, s.hold) / 100, 3);
    if (Math.hypot(p.cx - s.x, p.cy - s.y) < 28) return this.endSurvivor(true);
    if (s.hold <= 0) this.endSurvivor(false);
  }

  endSurvivor(saved) {
    const s = this.survivor;
    this.survivor = null;
    s.bar.destroy(); s.help.destroy();
    if (saved) {
      this.run.crew.push(s.who.id);
      this.player.stats = derived(this.run); // crew passives start now
      this.player.slots.forEach((sl) => { if (sl) { const a = sl.ammo; Object.assign(sl, this.player.makeSlot(sl)); sl.ammo = Math.min(a, sl.st.mag); } });
      this.toast(`${s.who.name.toUpperCase()} JOINS YOUR CREW!`, '#ffc27f');
      this.time.delayedCall(1300, () => this.toast(s.who.perk.toUpperCase(), '#ffe066'));
      this.ring(s.x, s.y, 30, 0xffc27f);
      buzz(40);
      this.tweens.add({ targets: s.img, alpha: 0, y: s.y - 20, duration: 500, onComplete: () => s.img.destroy() });
    } else {
      this.toast(`${s.who.name.toUpperCase()} DIDN'T MAKE IT`, '#ff5f56');
      s.img.setTint(0xff5f56);
      this.tweens.add({ targets: s.img, alpha: 0, angle: 90, duration: 700, onComplete: () => s.img.destroy() });
    }
  }

  // ------------------------------------------------------------ hit numbers
  // Damage numbers pop off zombies. Hits within a moment add up, so shotguns show one number.
  hitNum(z, dmg, crit) {
    if (!setting('numbers') || !z.body) return;
    z._numAcc = (z._numAcc || 0) + dmg;
    z._numCrit = z._numCrit || crit;
    if (z._numTimer) return;
    z._numTimer = true;
    const x = z.cx, y = z.cy - 14;
    this.time.delayedCall(60, () => {
      const total = Math.round(z._numAcc), c = z._numCrit;
      z._numAcc = 0; z._numCrit = false; z._numTimer = false;
      if (total < 1) return;
      let t = this.numPool.find((n) => !n.visible);
      if (!t) {
        if (this.numPool.length < 40) { t = txt(this, 0, 0, '', 10, '#ffffff', { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 3 }).setDepth(960); this.numPool.push(t); }
        else t = this.numPool.shift(), this.numPool.push(t);
      }
      this.tweens.killTweensOf(t);
      const desk = c ? 14 : total >= 100 ? 12 : 10;
      // On a phone the world is drawn smaller, so 10 game px is about 8 CSS px. MIN_TEXT is the size that still reads as 12 CSS px.
      const size = TOUCH ? Math.max(desk, MIN_TEXT) : desk;
      t.setText(String(total)).setPosition(x + (Math.random() * 10 - 5), y).setVisible(true).setAlpha(1)
        .setFontSize(size).setColor(c ? '#ff66ff' : total >= 100 ? '#ffe066' : '#ffffff').setScale(1.4);
      this.tweens.add({ targets: t, scale: 1, duration: 90 });
      this.tweens.add({ targets: t, y: y - 20, alpha: 0, delay: 200, duration: 380, onComplete: () => t.setVisible(false) });
    });
  }

  // ------------------------------------------------------------- effects api
  burst(x, y, color, n) {
    const e = color === 0xbbbbbb ? this.emitters.dust : color === 0xffe066 ? this.emitters.spark : this.emitters.goo;
    e.explode(n, x, y);
  }

  ring(x, y, r, color = 0xff5f56) {
    const c = this.add.circle(x, y, r).setStrokeStyle(4, color).setDepth(870).setScale(0.1);
    this.tweens.add({ targets: c, scale: 1, alpha: 0, duration: 320, onComplete: () => c.destroy() });
  }

  slash(x, y, ang, r) {
    const g = this.add.graphics().setDepth(870);
    g.lineStyle(8, 0xff5f56, 0.9);
    g.beginPath();
    g.arc(x, y, r - 20, ang - 0.65, ang + 0.65);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  toast(msg, color) { this.hud.toast(msg, color); }

  // ------------------------------------------------------------ floor flow
  unlockStairs() {
    this.cleared = true;
    this.run.stopsDone = Math.max(this.run.stopsDone || 0, (this.run.step || 0) + 1);
    this.bankScore();
    // fastest clears are kept for the climb only, and not for Lockdown (its length is fixed)
    const timed = !this.elevator && this.twist !== 'lockdown';
    const prev = timed ? recordFloorTime(this.floorN, this.floorMs) : 0;
    if (this.isFinalFloor) return;
    this.stairs.setTexture('stairs_open');
    this.tweens.add({ targets: this.stairs, scale: 1.15, yoyo: true, repeat: -1, duration: 450 });
    const t = clock(this.floorMs);
    this.toast(!timed ? (this.isBossFloor ? 'BOSS DOWN! TAKE THE STAIRS' : 'FLOOR CLEAR! TAKE THE STAIRS')
      : !prev ? `CLEAR IN ${t}! TAKE THE STAIRS`
        : this.floorMs < prev ? `CLEAR IN ${t}: NEW BEST! TAKE THE STAIRS`
          : `CLEAR IN ${t} (BEST ${clock(prev)}) TAKE THE STAIRS`, TEAL_HEX);
  }

  // Saves personal bests and the daily score so far, so quitting or closing the tab never loses them.
  bankScore() {
    recordBests(this.run);
    recordDaily(this.run);
  }

  victory() {
    this.leaving = true;
    if (this.elevator) this.hud.banner('RUN COMPLETE', 'THE ELEVATOR REACHES THE TOP');
    else this.hud.banner('TOWER CONQUERED', 'THE FOUNDER HAS FALLEN');
    this.run.won = true;
    this.run.stopsDone = this.elevator ? this.run.route.length : 0;
    recordWin(this.run);
    this.bankScore();
    this.time.delayedCall(3000, () => {
      this.player.writeBack();
      if (!this.elevator) { clearCheckpoint(); clearResume(); }
      fadeOut(this, 800, () => this.scene.start('End', { mode: 'victory', run: this.run }));
    });
  }

  // The floor the stairs lead to (for picking the elevator transition).
  nextFloorN() {
    return this.elevator ? this.run.route[this.run.step + 1] || this.floorN : this.floorN + 1;
  }

  leaveFloor() {
    this.leaving = true;
    this.player.body.setVelocity(0, 0);
    this.player.writeBack();
    const draft = { run: this.run, kind: this.isBossFloor && !this.elevator ? 'perk' : 'gear' };
    const id = liftId(this.floorN, this.nextFloorN());
    if (!REDUCED && liftReady(this, id)) {
      // the elevator doors slam shut over this floor; the draft shows over the closed doors
      this.scene.launch('Lift', { id, from: this.floorN, to: this.nextFloorN(), draft });
      this.scene.bringToTop('Lift');
      return;
    }
    fadeOut(this, 450, () => {
      this.scene.start('Draft', { run: this.run, kind: this.isBossFloor && !this.elevator ? 'perk' : 'gear' });
    });
  }

  onPlayerDeath() {
    this.over = true;
    this.bankScore();
    buzz([60, 40, 140]);
    this.physics.pause();
    const p = this.player;
    p.gun.setVisible(false);
    if (p.rig) { p.clearTint(); p.setAlpha(1); p.rig.die(); } else if (p.real) { p.setScale(1).play('rook_death'); } else {
      p.setTint(0xff5f56);
      this.tweens.add({ targets: p, angle: 90, duration: 400 });
    }
    const t = txt(this, W / 2, H / 2, 'YOU DIED', 28, '#ff5f56', { ox: 0.5, oy: 0.5, stroke: '#000', strokeThickness: 6 }).setDepth(2000).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 400 });
    this.time.delayedCall(1500, () => {
      fadeOut(this, 500, () => this.scene.start('End', { mode: 'dead', run: this.run }));
    });
  }

  pauseGame() {
    if (this.over || this.leaving || !this.scene.isActive()) return;
    this.scene.launch('Pause');
    this.scene.pause();
  }
}
