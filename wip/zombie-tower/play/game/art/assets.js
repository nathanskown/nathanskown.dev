// Where art comes from.
// - Every art URL gets the game's version (?v=, written into index.html's import map by the website's
//   tools/stamp_assets.py), so a new deploy never shows stale cached art and the server can cache it for a year.
// - Character sheets exist as .avif (small) and .png (fallback); detectAvif() runs once before the game starts.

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

export const sheetFile = (file) => (IMG_EXT === 'avif' ? file.replace(/\.png$/, '.avif') : file);
