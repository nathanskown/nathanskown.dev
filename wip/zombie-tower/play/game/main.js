// Zombie Tower entry point.

import { W, H } from './config.js';
import { RES } from './art/res.js';
import { assetUrl, imgFile, detectAvif } from './art/assets.js';
import { BootScene } from './scenes/Boot.js';
import { MenuScene } from './scenes/Menu.js';
import { GameScene } from './scenes/Game.js';
import { DraftScene } from './scenes/Draft.js';
import { PauseScene } from './scenes/Pause.js';
import { EndScene } from './scenes/End.js';
import { SetupScene } from './scenes/Setup.js';
import { LiftScene } from './scenes/Lift.js';
import { RecordsScene } from './scenes/Records.js';

async function start() {
  // Wait (briefly) for the pixel font so text doesn't render in a fallback font.
  try {
    await Promise.race([
      document.fonts.load('16px "Press Start 2P"'),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fallback font is fine */ }
  await detectAvif(); // smaller art files where the browser supports them

  // every file Phaser loads from art/ carries the game's version (see art/assets.js)
  const addFile = Phaser.Loader.LoaderPlugin.prototype.addFile;
  Phaser.Loader.LoaderPlugin.prototype.addFile = function (file) {
    for (const f of Array.isArray(file) ? file : [file]) if (typeof f.url === 'string') f.url = assetUrl(imgFile(f.url));
    return addFile.call(this, file);
  };

  // eslint-disable-next-line no-new
  window.game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    // drawn at RES x the 800x480 world so the pre-rendered characters keep their detail
    width: W * RES,
    height: H * RES,
    backgroundColor: '#0d0b12',
    // Pixel textures stay sharp (no smoothing), but sprites move in sub-pixel steps so motion is smooth;
    // the pre-rendered characters and painted art switch themselves to smooth filtering.
    antialias: false,
    roundPixels: false,
    // Load images as plain <img> files instead of blob: URLs, which the website's security policy blocks.
    loader: { imageLoadType: 'HTMLImageElement' },
    disableContextMenu: true,
    // the game has no sound yet; skipping audio avoids the browser's "AudioContext was not allowed to start" warning
    audio: { noAudio: true },
    physics: { default: 'arcade', arcade: { debug: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 3 },
    scene: [BootScene, MenuScene, SetupScene, GameScene, DraftScene, PauseScene, EndScene, LiftScene, RecordsScene],
  });
  // Every scene works in 800x480 world units; its camera zooms that up to fill the bigger canvas.
  window.game.events.once('ready', () => {
    for (const s of window.game.scene.scenes) {
      s.sys.events.on('start', () => s.cameras.main.setZoom(RES).centerOn(W / 2, H / 2));
    }
  });
  window.game.events.once('ready', () => {
    window.game.canvas.setAttribute('aria-label', 'Zombie Tower game');
    window.game.canvas.setAttribute('role', 'application');
  });
}

start();
