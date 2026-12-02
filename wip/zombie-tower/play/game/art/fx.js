// Soft, smooth effect textures (shadows, glows, tracers, light cone), drawn once at startup.
// These are filtered smoothly (unlike the pixel tiles), so lights and shadows have soft edges.

const LINEAR = 0;

function canvasTex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  draw(t.getContext(), w, h);
  t.refresh();
  t.setFilter(LINEAR);
}

function radial(ctx, cx, cy, r, stops) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function makeFxTextures(scene) {
  // ground shadow under characters (64 px wide at scale 1)
  canvasTex(scene, 'fx_shadow', 64, 32, (ctx, w, h) => {
    ctx.save(); ctx.scale(1, h / w);
    ctx.fillStyle = radial(ctx, w / 2, w / 2, w / 2, [[0, 'rgba(0,0,0,0.85)'], [0.55, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(0, 0, w, w); ctx.restore();
  });
  // soft light ring at a character's feet (tinted; drawn above the room's darkness so everyone stays easy to spot)
  canvasTex(scene, 'fx_ring', 64, 32, (ctx, w, h) => {
    ctx.save(); ctx.scale(1, h / w);
    ctx.fillStyle = radial(ctx, w / 2, w / 2, w / 2, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.05)'],
      [0.74, 'rgba(255,255,255,0.75)'], [0.84, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(0, 0, w, w); ctx.restore();
  });
  // white glow (tinted for muzzle flashes, impacts, lights); additive blend
  canvasTex(scene, 'fx_glow', 64, 64, (ctx, w) => {
    ctx.fillStyle = radial(ctx, w / 2, w / 2, w / 2, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.15)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(0, 0, w, w);
  });
  // muzzle flash star (points right)
  canvasTex(scene, 'fx_muzzle', 48, 32, (ctx, w, h) => {
    ctx.fillStyle = radial(ctx, 10, h / 2, 14, [[0, 'rgba(255,255,240,1)'], [0.5, 'rgba(255,210,120,0.8)'], [1, 'rgba(255,150,60,0)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,230,160,0.95)';
    ctx.beginPath(); ctx.moveTo(4, h / 2 - 3); ctx.lineTo(w, h / 2); ctx.lineTo(4, h / 2 + 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,110,0.7)';
    ctx.beginPath(); ctx.moveTo(6, h / 2); ctx.lineTo(26, 4); ctx.lineTo(12, h / 2); ctx.lineTo(26, h - 4); ctx.fill();
  });
  // bullet tracer: bright head, fading tail (points right, head at the right end)
  canvasTex(scene, 'fx_tracer', 32, 6, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,200,90,0)'); g.addColorStop(0.7, 'rgba(255,220,140,0.6)'); g.addColorStop(1, 'rgba(255,255,230,1)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w - 3, 1); ctx.lineTo(w, h / 2); ctx.lineTo(w - 3, h - 1); ctx.fill();
  });
  // flashlight cone (points right, apex at the left middle)
  canvasTex(scene, 'fx_cone', 256, 160, (ctx, w, h) => {
    ctx.fillStyle = radial(ctx, 0, h / 2, w, [[0, 'rgba(255,255,255,0.9)'], [0.45, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
    ctx.beginPath(); ctx.moveTo(0, h / 2 - 6); ctx.lineTo(w, 0); ctx.lineTo(w, h); ctx.lineTo(0, h / 2 + 6); ctx.closePath(); ctx.fill();
  });
  // small down-pointing arrow over Rook's head (white, tinted teal), with a dark edge so it reads on any floor
  canvasTex(scene, 'fx_chevron', 24, 18, (ctx) => {
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(3, 3); ctx.lineTo(21, 3); ctx.lineTo(12, 15); ctx.closePath();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fill();
  });
  // soft round particle
  canvasTex(scene, 'fx_dot', 16, 16, (ctx, w) => {
    ctx.fillStyle = radial(ctx, w / 2, w / 2, w / 2, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(0, 0, w, w);
  });
  // spent shell casing
  canvasTex(scene, 'fx_shell', 6, 3, (ctx) => {
    ctx.fillStyle = '#d9a440'; ctx.fillRect(0, 0, 6, 3); ctx.fillStyle = '#fff0b0'; ctx.fillRect(1, 0, 4, 1); ctx.fillStyle = '#8a5f1e'; ctx.fillRect(0, 2, 6, 1);
  });
  // soft shade along the foot of a wall (one tile wide)
  canvasTex(scene, 'fx_wallshade', 32, 12, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  // lobby floor: polished marble checkerboard (4x4 squares of 32 world px; drawn at 2x and shown at tileScale 0.5)
  canvasTex(scene, 'pfloor_lobby', 256, 256, (ctx, w) => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const q = w / 4;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const white = (r + c) % 2 === 0;
      const g = ctx.createLinearGradient(c * q, r * q, c * q + q, r * q + q);
      g.addColorStop(0, white ? '#b9b1a3' : '#3b3538'); g.addColorStop(1, white ? '#aca394' : '#322d30');
      ctx.fillStyle = g; ctx.fillRect(c * q, r * q, q, q);
      // veins
      ctx.strokeStyle = white ? 'rgba(120,110,100,0.35)' : 'rgba(200,190,170,0.16)';
      for (let v = 0; v < 3; v++) {
        ctx.lineWidth = 0.6 + rnd();
        ctx.beginPath();
        let x = c * q + rnd() * q, y = r * q;
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * q * 0.5; y += q / 4; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      // grout + polish highlight
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(c * q, r * q + q - 1, q, 1); ctx.fillRect(c * q + q - 1, r * q, 1, q);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(c * q, r * q, q, 1);
    }
  });
  // rain streak
  canvasTex(scene, 'fx_rain', 2, 18, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(180,210,255,0)'); g.addColorStop(1, 'rgba(200,225,255,0.7)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
