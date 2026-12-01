// The intro cinematic (builder package v2, 04_cutscenes/intro_animated/intro_share.mp4, re-encoded to
// art/video/intro.mp4 at 854x480 by tools/encode_video.swift). Played in a plain <video> over the game, skippable.
// Its sound is effects only (rain, thunder, heartbeat), so there are no captions to show.

import { assetUrl } from '../art/assets.js';

export const INTRO_MB = 3.9; // shown on the WATCH INTRO link
// The last shot leaves an empty "logo-safe" area of sky; the title is laid over it from 44.2 s.

const SEEN = 'zombieTower.introSeen';
const LOGO_AT = 44.2;
const LOGO_RECT = [70, 60, 560, 300]; // in the 1280x720 frame

export function introSeen() {
  try { return localStorage.getItem(SEEN) === '1'; } catch { return true; }
}

export function playIntro(done) {
  try { localStorage.setItem(SEEN, '1'); } catch { /* private mode: fine */ }
  const wrap = document.createElement('div');
  Object.assign(wrap.style, {
    position: 'fixed', inset: '0', background: '#000', zIndex: '50', display: 'flex',
    alignItems: 'center', justifyContent: 'center', opacity: '0', transition: 'opacity 400ms',
  });
  const box = document.createElement('div');
  Object.assign(box.style, { position: 'relative', width: 'min(100vw, calc(100vh * 16 / 9))', aspectRatio: '16 / 9' });
  const v = document.createElement('video');
  v.src = assetUrl('art/video/intro.mp4');
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'auto';
  Object.assign(v.style, { width: '100%', height: '100%', display: 'block' });

  const logo = document.createElement('div');
  const [lx, ly, lw, lh] = LOGO_RECT;
  Object.assign(logo.style, {
    position: 'absolute', left: `${(lx / 1280) * 100}%`, top: `${(ly / 720) * 100}%`, width: `${(lw / 1280) * 100}%`,
    height: `${(lh / 720) * 100}%`, display: 'flex', flexDirection: 'column', justifyContent: 'center',
    fontFamily: '"Press Start 2P", monospace', fontSize: 'min(5.2vw, 9.2vh)', lineHeight: '1.25', opacity: '0',
    transition: 'opacity 900ms, transform 1400ms', transform: 'scale(0.96)', pointerEvents: 'none',
    textShadow: '0 0 18px rgba(61,255,197,0.55), 0 4px 0 #000',
  });
  logo.innerHTML = '<span style="color:#fff">ZOMBIE</span><span style="color:#3dffc5">TOWER</span>';

  const skip = document.createElement('button');
  skip.textContent = 'SKIP ›';
  Object.assign(skip.style, {
    position: 'fixed', right: 'max(18px, env(safe-area-inset-right))', bottom: 'max(16px, env(safe-area-inset-bottom))',
    zIndex: '51', minHeight: '48px', padding: '0 18px', cursor: 'pointer',
    font: '14px "Press Start 2P", monospace', color: '#e8e2d4', background: 'rgba(13,11,18,0.8)',
    border: '2px solid #3dffc5', borderRadius: '4px',
  });

  box.append(v, logo);
  wrap.append(box, skip);
  document.body.append(wrap);
  requestAnimationFrame(() => { wrap.style.opacity = '1'; });

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    wrap.style.opacity = '0';
    v.pause();
    setTimeout(() => { wrap.remove(); done(); }, 420);
  };
  const onTime = () => {
    if (v.currentTime >= LOGO_AT) { logo.style.opacity = '1'; logo.style.transform = 'scale(1)'; }
  };
  v.addEventListener('timeupdate', onTime);
  v.addEventListener('ended', () => setTimeout(finish, 1200));
  v.addEventListener('error', finish);
  skip.addEventListener('click', finish);
  const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { window.removeEventListener('keydown', onKey); finish(); } };
  window.addEventListener('keydown', onKey);
  // started from a button press, so sound is allowed; if the browser still refuses, play muted
  v.play().catch(() => { v.muted = true; v.play().catch(finish); });
}
