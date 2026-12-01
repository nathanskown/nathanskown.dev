// How many canvas pixels per world pixel (the world is 800x480).
// Phones draw at 1x: a 2x canvas costs about 4x the drawing work (15 fps vs 57 fps at 844x390 in testing).
// Desktops use 2x only when the screen really shows that many pixels. ?res=1 or ?res=2 forces it (testing).

import { TOUCH } from '../config.js';

function pick() {
  const forced = Number(new URLSearchParams(location.search).get('res'));
  if (forced === 1 || forced === 2) return forced;
  if (TOUCH) return 1;
  const shown = Math.min(innerWidth / 800, innerHeight / 480) * 800; // CSS px the canvas will be wide
  return Math.max(1, Math.min(2, Math.round(((window.devicePixelRatio || 1) * shown) / 800)));
}

export const RES = pick();
