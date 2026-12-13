// Procedural canvas textures (no image assets). Each texture covers `size` metres so
// floors using world-unit UVs can set repeat = 1/size.
import * as THREE from 'three';

const cache = new Map();
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(key, px, draw, size) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); draw(g, px);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.repeat.set(1 / size, 1 / size);
  t.userData.size = size;
  cache.set(key, t); return t;
}
const shade = (hex, f) => {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, clamp01(hsl.l * f)); return '#' + c.getHexString();
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// oak/walnut planks: 2 m square, planks 0.19 m wide
export function woodTex(base = '#b98a5e', seed = 7) {
  return canvasTex('wood' + base + seed, 1024, (g, P) => {
    const r = rng(seed), ppm = P / 2, pw = 0.19 * ppm;
    for (let col = 0; col * pw < P; col++) {
      let y = -r() * 1.4 * ppm;
      while (y < P) {
        const len = (0.9 + r() * 1.1) * ppm;
        g.fillStyle = shade(base, 0.86 + r() * 0.26);
        g.fillRect(col * pw, y, pw, len);
        g.globalAlpha = 0.18;
        for (let k = 0; k < 9; k++) {
          g.strokeStyle = shade(base, 0.6 + r() * 0.3); g.lineWidth = 0.6 + r() * 1.4;
          const x = col * pw + r() * pw; g.beginPath(); g.moveTo(x, y);
          g.bezierCurveTo(x + (r() - .5) * 6, y + len * .3, x + (r() - .5) * 6, y + len * .7, x + (r() - .5) * 4, y + len); g.stroke();
        }
        g.globalAlpha = 1; g.fillStyle = 'rgba(40,25,10,0.35)';
        g.fillRect(col * pw, y, pw, 1.5); g.fillRect(col * pw, y, 1.2, len);
        y += len;
      }
    }
  }, 2);
}

// square tiles with grout; size = tile edge in metres, texture spans 4 tiles
export function tileTex(base = '#d9d6d0', tile = 0.6, grout = '#b9b5ae') {
  return canvasTex('tile' + base + tile + grout, 1024, (g, P) => {
    const r = rng(11), n = 4, s = P / n;
    g.fillStyle = grout; g.fillRect(0, 0, P, P);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade(base, 0.96 + r() * 0.08);
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      for (let k = 0; k < 160; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.04})`; g.fillRect(i * s + r() * s, j * s + r() * s, 3, 3); }
    }
  }, tile * 4);
}

export function marbleTex(base = '#efece6', vein = '#9c968c') {
  return canvasTex('marble' + base + vein, 1024, (g, P) => {
    const r = rng(23); g.fillStyle = base; g.fillRect(0, 0, P, P);
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = vein; g.globalAlpha = 0.08 + r() * 0.22; g.lineWidth = 0.6 + r() * 2.4;
      let x = r() * P, y = 0; g.beginPath(); g.moveTo(x, y);
      while (y < P) { x += (r() - 0.5) * 60; y += 20 + r() * 40; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
    g.strokeRect(0, 0, P / 2, P / 2); g.strokeRect(P / 2, 0, P / 2, P / 2); g.strokeRect(0, P / 2, P / 2, P / 2); g.strokeRect(P / 2, P / 2, P / 2, P / 2);
  }, 1.8);
}

export function carpetTex(base = '#cfc6b8') {
  return canvasTex('carpet' + base, 512, (g, P) => {
    const r = rng(5); g.fillStyle = base; g.fillRect(0, 0, P, P);
    for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${r() > .5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`; g.fillRect(r() * P, r() * P, 2, 2); }
  }, 1);
}

export function deckTex(base = '#a37b58') {
  return canvasTex('deck' + base, 1024, (g, P) => {
    const r = rng(3), ppm = P / 2, pw = 0.14 * ppm;
    for (let i = 0; i * pw < P; i++) {
      g.fillStyle = shade(base, 0.85 + r() * 0.25); g.fillRect(i * pw, 0, pw - 4, P);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(i * pw + pw - 4, 0, 4, P);
    }
  }, 2);
}

export function fabricTex(base = '#bdb3a4') {
  return canvasTex('fabric' + base, 256, (g, P) => {
    const r = rng(9); g.fillStyle = base; g.fillRect(0, 0, P, P);
    for (let y = 0; y < P; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.03})`; g.fillRect(0, y, P, 1); }
    for (let x = 0; x < P; x += 2) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`; g.fillRect(x, 0, 1, P); }
  }, 0.25);
}

export function plasterTex(base = '#f2eee8') {
  return canvasTex('plaster' + base, 512, (g, P) => {
    const r = rng(17); g.fillStyle = base; g.fillRect(0, 0, P, P);
    for (let k = 0; k < 2200; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.025})`; const s = 2 + r() * 8; g.fillRect(r() * P, r() * P, s, s); }
  }, 1.5);
}

function noiseTex(key, base, size, specks, seed, extra) {
  return canvasTex(key, 512, (g, P) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, P, P);
    for (const [col, n, s0, s1, a] of specks) for (let k = 0; k < n; k++) { g.globalAlpha = a * (0.4 + r() * 0.6); g.fillStyle = col; const s = s0 + r() * (s1 - s0); g.fillRect(r() * P, r() * P, s, s * (0.6 + r())); }
    g.globalAlpha = 1; extra && extra(g, P, r);
  }, size);
}
export const grassTex = () => noiseTex('grass', '#6f9a45', 3, [['#5a8a35', 2600, 2, 7, 0.6], ['#8bb85a', 1800, 1, 5, 0.5], ['#4c7a2c', 700, 3, 10, 0.35]], 21);
export const soilTex = () => noiseTex('soil', '#c98d55', 3, [['#a8703f', 2200, 2, 8, 0.5], ['#ddb07b', 1400, 1, 4, 0.5], ['#8a5a33', 300, 3, 9, 0.3]], 23,
  (g, P) => { g.strokeStyle = 'rgba(120,76,40,0.25)'; g.lineWidth = 3; for (let y = 0; y < P; y += P / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(P, y + 8); g.stroke(); } });
export const asphaltTex = () => noiseTex('asphalt', '#55575a', 2, [['#6d6f72', 3000, 1, 3, 0.7], ['#3f4144', 2000, 1, 3, 0.6]], 25);
export const courtTex = () => noiseTex('court', '#2f6fb0', 2, [['#3a7cc0', 1500, 1, 3, 0.5], ['#285f99', 1500, 1, 3, 0.5]], 27);
export function pavingTex() {
  return canvasTex('paving', 1024, (g, P) => {
    const r = rng(29), ppm = P / 2.4, sw = 0.6 * ppm, sh = 0.3 * ppm;
    g.fillStyle = '#a9a294'; g.fillRect(0, 0, P, P);
    for (let row = 0; row * sh < P; row++) for (let col = -1; col * sw < P; col++) {
      const x = col * sw + (row % 2 ? sw / 2 : 0); g.fillStyle = shade('#d8d0bf', 0.9 + r() * 0.15); g.fillRect(x + 3, row * sh + 3, sw - 6, sh - 6);
    }
  }, 2.4);
}

export function floorTexture(kind, style) {
  switch (kind) {
    case 'grass': return grassTex();
    case 'soil': return soilTex();
    case 'asphalt': return asphaltTex();
    case 'paving': return pavingTex();
    case 'court': return courtTex();
    case 'stone': return tileTex('#d9d2c4', 0.8, '#b5ad9d');
    case 'tile': return tileTex(style.tile, 0.6, style.grout);
    case 'marble': return marbleTex(style.marble, style.vein);
    case 'carpet': return carpetTex(style.carpet);
    case 'deck': return deckTex(style.deck);
    case 'concrete': return tileTex('#a9a7a2', 1.2, '#97948e');
    default: return woodTex(style.wood, 7);
  }
}
