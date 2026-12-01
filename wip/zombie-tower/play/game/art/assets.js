// Where art comes from.
// - Every art URL gets the game's version (?v=, written into index.html's import map by the website's
//   tools/stamp_assets.py), so a new deploy never shows stale cached art and the server can cache it for a year.
// - Character sheets, icons, painted floors and scene paintings exist as .avif (small) and .png/.jpg (fallback);
//   detectAvif() runs once before the game starts. tools/make_avif.sh writes the .avif copies.

const V = new URL(import.meta.url).searchParams.get('v') || '';

export const assetUrl = (url) => (V && typeof url === 'string' && /^art\//.test(url) && !url.includes('?') ? `${url}?v=${V}` : url);

export let IMG_EXT = 'png';

export function detectAvif() {
  return new Promise((done) => {
    const img = new Image();
    const end = () => { clearTimeout(t); done(); };
    const t = setTimeout(end, 1500);
    img.onload = () => { if (img.width > 0) IMG_EXT = 'avif'; end(); };
    img.onerror = end;
    img.src = 'data:image/avif;base64,AAAAGGZ0eXBhdmlmAAAAAGF2aWZtaWYxAAAB4W1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABhdjAxAAAAABVpbmZlAgAAAQACAABhdjAxAAAAABppcmVmAAAAAAAAAA5hdXhsAAIAAQABAAABBGlwcnAAAADZaXBjbwAAABNjb2xybmNseAACAAIABoAAAAAMY2xsaQDLAEAAAAAUaXNwZQAAAAAAAAACAAAAAgAAAChjbGFwAAAAAQAAAAEAAAABAAAAAf/AAAAAgAAA/8AAAACAAAAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAADnBpeGkAAAAAAQgAAAA3YXV4QwAAAAB1cm46bXBlZzpoZXZjOjIwMTU6YXV4aWQ6MQAAAAAMAAAACE4BpQQAAf5AAAAADGF2MUOBAAwAAAAADGF2MUOBABwAAAAAI2lwbWEAAAAAAAAAAgABB4ECAwaJhIUAAgYDB4iKhIUAAAAsaWxvYwAAAABEAAACAAEAAAABAAACCQAAACoAAgAAAAEAAAIzAAAAJQAAAAFtZGF0AAAAAAAAAF8SAAoMAAAAAAZ//AgQEDQgMhgQAb4ASSSSKANzJfI9F1WuGpyCv8tePXESAAoIAAAAAAZ//BUyFxABjgAgigrS50SN//nQGVuZuZYiAU6A';
  });
}

const HAS_AVIF = /^art\/(?:chars|icons|floors|scenes)\/[^?]*\.(?:png|jpg)$/;
export const imgFile = (file) => (IMG_EXT === 'avif' && typeof file === 'string' && HAS_AVIF.test(file) ? file.replace(/\.(?:png|jpg)$/, '.avif') : file);
export const sheetFile = imgFile;

// Load images outside any scene (so leaving a scene can't cancel them) and add them as textures.
// Resolves when all are done; a failed file is skipped (the game draws its placeholder instead).
export function loadImages(game, list, onEach = () => {}) {
  return Promise.all(list.map(([key, file]) => new Promise((done) => {
    if (game.textures.exists(key)) { done(); return; }
    const img = new Image();
    img.onload = () => { if (!game.textures.exists(key)) { game.textures.addImage(key, img); onEach(key); } done(); };
    img.onerror = () => { console.warn('[Zombie Tower] could not load', file); done(); };
    img.src = assetUrl(imgFile(file));
  })));
}
