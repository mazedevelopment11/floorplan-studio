// Furniture catalogue. Every item is built from its real dimensions (metres):
// w = width (local x), d = depth (local z, front faces +z), h = height. Origin = centre of footprint at floor.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';

// ---------- build helpers ----------
function mesh(geo, m) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; }
function B(g, w, h, d, m, x = 0, y = 0, z = 0, r = 0) {
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)) : new THREE.BoxGeometry(w, h, d);
  const o = mesh(geo, m); o.position.set(x, y + h / 2, z); g.add(o); return o;
}
function C(g, rt, rb, h, m, x = 0, y = 0, z = 0, seg = 28, open = false) {
  const o = mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), m); o.position.set(x, y + h / 2, z); g.add(o); return o;
}
function S(g, r, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const o = mesh(new THREE.SphereGeometry(r, 20, 14), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o;
}
function legs(g, w, d, inset, h, size, m, round = true) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    if (round) C(g, size / 2, size / 2.6, h, m, x, 0, z, 12); else B(g, size, h, size, m, x, 0, z);
  }
}
function doorsFront(g, w, h, y, z, n, M, handle = 'v') {
  const pw = w / n;
  for (let i = 1; i < n; i++) B(g, 0.004, h, 0.004, M.dark, -w / 2 + i * pw, y, z);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + pw * (i + 0.5) + (i % 2 ? -1 : 1) * (pw / 2 - 0.05) * (n > 1 ? 1 : 0);
    if (handle === 'v') B(g, 0.012, Math.min(0.28, h * 0.5), 0.02, M.metal, n > 1 ? cx : w / 2 - 0.06, y + h * 0.42, z + 0.01);
    else B(g, Math.min(0.3, pw * 0.5), 0.012, 0.02, M.metal, -w / 2 + pw * (i + 0.5), y + h - 0.06, z + 0.01);
  }
}

// ---------- builders ----------
function sofa(g, { w, d, h }, M, opt = {}) {
  const leg = 0.09, arm = opt.noArms ? 0 : Math.min(0.17, w * 0.1), back = Math.min(0.22, d * 0.24);
  const seatTop = Math.min(0.45, h * 0.53), baseH = seatTop - 0.14 - leg;
  legs(g, w - 0.06, d - 0.06, 0.05, leg, 0.035, M.metal);
  B(g, w, baseH, d, M.main, 0, leg, 0, 0.02);
  if (arm) for (const s of [-1, 1]) B(g, arm, h * 0.74 - leg, d, M.main, s * (w / 2 - arm / 2), leg, 0, 0.05);
  B(g, w - 2 * arm, h - leg, back, M.main, 0, leg, -d / 2 + back / 2, 0.05);
  const n = opt.n || (w - 2 * arm > 1.9 ? 3 : w - 2 * arm > 1.1 ? 2 : 1), cw = (w - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + arm + cw * (i + 0.5);
    B(g, cw - 0.012, 0.15, d - back - 0.02, M.main, x, leg + baseH, back / 2 + 0.005, 0.05);
    const bc = B(g, cw - 0.03, Math.min(0.42, h - seatTop - 0.02), 0.18, M.main, x, seatTop, -d / 2 + back + 0.08, 0.07);
    bc.rotation.x = -0.12;
  }
}
function sofaL(g, dims, M) {
  const { w, d, h } = dims, sd = 0.95, cw = 0.95, leg = 0.09, seatTop = 0.45, arm = 0.16;
  const sub = new THREE.Group(); sofa(sub, { w: w - cw + arm, d: sd, h }, M); sub.position.set(-(cw - arm) / 2, 0, -d / 2 + sd / 2);
  // remove right arm: rebuild simply by overlaying chaise
  g.add(sub);
  const chaiseD = d;
  legs(g, cw - 0.06, chaiseD - 0.06, 0.05, leg, 0.035, M.metal);
  const cg = new THREE.Group(); cg.position.set(w / 2 - cw / 2, 0, 0); g.add(cg);
  B(cg, cw, seatTop - 0.14 - leg, chaiseD, M.main, 0, leg, 0, 0.02);
  B(cg, arm, h * 0.74 - leg, chaiseD, M.main, cw / 2 - arm / 2, leg, 0, 0.05);
  B(cg, cw - arm, h - leg, 0.22, M.main, -arm / 2, leg, -chaiseD / 2 + 0.11, 0.05);
  B(cg, cw - arm - 0.02, 0.15, chaiseD - 0.24, M.main, -arm / 2, seatTop - 0.15, 0.11, 0.05);
}
function armchair(g, dims, M) { sofa(g, dims, M, { n: 1 }); }
function bed(g, { w, d, h }, M) {
  const head = 0.08, frameH = 0.3, mat = 0.24;
  B(g, w, frameH, d - head, M.main, 0, 0.0, head / 2, 0.02);
  B(g, w, h, head, M.main, 0, 0, -d / 2 + head / 2, 0.03);
  B(g, w - 0.06, mat, d - head - 0.08, M.linen, 0, frameH, head / 2, 0.06);
  B(g, w - 0.02, 0.07, (d - head) * 0.66, M.throw, 0, frameH + mat - 0.03, d / 2 - (d - head) * 0.33 - 0.03, 0.03);
  B(g, w - 0.01, 0.02, 0.32, M.accent, 0, frameH + mat + 0.035, d / 2 - 0.32, 0.01);
  const np = w > 1.2 ? 2 : 1, pw = Math.min(0.62, (w - 0.16) / np);
  for (let i = 0; i < np; i++) {
    const x = np === 1 ? 0 : (i ? 1 : -1) * (pw / 2 + 0.03);
    const p = B(g, pw, 0.14, 0.38, M.linen, x, frameH + mat - 0.01, -d / 2 + head + 0.26, 0.06); p.rotation.x = -0.25;
  }
}
function cabinet(g, { w, d, h }, M, opt = {}) {
  const legH = opt.legs ?? 0.1, top = opt.top || 0;
  if (legH) legs(g, w - 0.04, d - 0.04, 0.04, legH, 0.03, M.metal, false);
  B(g, w, h - legH - top, d, M.main, 0, legH, 0, 0.006);
  if (opt.drawers) {
    const n = opt.drawers, dh = (h - legH - top) / n;
    for (let i = 1; i < n; i++) B(g, w - 0.01, 0.004, 0.004, M.dark, 0, legH + dh * i, d / 2);
    for (let i = 0; i < n; i++) B(g, Math.min(0.24, w * 0.4), 0.012, 0.02, M.metal, 0, legH + dh * (i + 0.5), d / 2 + 0.01);
  } else doorsFront(g, w - 0.01, h - legH - top - 0.02, legH + 0.01, d / 2, opt.doors || Math.max(1, Math.round(w / 0.6)), M, opt.handle);
  if (top) B(g, w + 0.01, top, d + 0.01, M.stone, 0, h - top, 0);
}
function wardrobe(g, dims, M) { cabinet(g, dims, M, { legs: 0.0, doors: Math.max(2, Math.round(dims.w / 0.6)) }); B(g, dims.w, 0.06, dims.d - 0.04, M.dark, 0, 0, -0.02); }
function table(g, { w, d, h }, M, opt = {}) {
  const t = 0.04;
  if (opt.round) {
    C(g, w / 2, w / 2, t, M.main, 0, h - t, 0, 48);
    C(g, 0.05, 0.05, h - t - 0.03, M.metal, 0, 0.03, 0, 16);
    C(g, Math.min(0.28, w * 0.3), Math.min(0.3, w * 0.32), 0.03, M.metal, 0, 0, 0, 32);
  } else {
    B(g, w, t, d, M.main, 0, h - t, 0, 0.008);
    const ls = opt.leg || 0.05;
    legs(g, w, d, ls / 2 + 0.06, h - t, ls, opt.legMat || M.metal, false);
  }
}
function coffeeTable(g, { w, d, h }, M) {
  B(g, w, 0.035, d, M.stone, 0, h - 0.035, 0, 0.01);
  B(g, w - 0.1, 0.02, d - 0.1, M.main, 0, 0.1, 0, 0.005);
  legs(g, w, d, 0.05, h - 0.035, 0.03, M.metal, false);
}
function roundTable(g, dims, M) { table(g, dims, M, { round: true }); }
function chair(g, { w, d, h }, M) {
  const seat = 0.46, st = 0.05;
  legs(g, w - 0.04, d - 0.04, 0.03, seat - st, 0.03, M.wood);
  B(g, w, st, d, M.main, 0, seat - st, 0, 0.02);
  for (const s of [-1, 1]) B(g, 0.03, h - seat, 0.03, M.wood, s * (w / 2 - 0.035), seat, -d / 2 + 0.03);
  const bk = B(g, w - 0.02, Math.min(0.32, h - seat - 0.04), 0.04, M.main, 0, h - Math.min(0.32, h - seat - 0.04) - 0.02, -d / 2 + 0.04, 0.02);
  bk.rotation.x = -0.08;
}
function stool(g, { w, h }, M) {
  C(g, w / 2, w / 2 - 0.02, 0.05, M.main, 0, h - 0.05, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, r = w / 2 - 0.05;
    const l = C(g, 0.012, 0.012, h - 0.05, M.metal, Math.cos(a) * r, 0, Math.sin(a) * r, 8);
  }
  const ring = mesh(new THREE.TorusGeometry(w / 2 - 0.06, 0.008, 6, 24), M.metal); ring.rotation.x = Math.PI / 2; ring.position.y = 0.28; g.add(ring);
}
function officeChair(g, { w, d, h }, M) {
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const b = B(g, w / 2 - 0.02, 0.025, 0.04, M.dark, Math.cos(a) * w / 4, 0.04, Math.sin(a) * w / 4); b.rotation.y = -a; }
  C(g, 0.025, 0.025, 0.36, M.metal, 0, 0.06, 0, 12);
  B(g, w * 0.85, 0.08, d * 0.8, M.main, 0, 0.42, 0.03, 0.03);
  const bk = B(g, w * 0.8, h - 0.58, 0.06, M.main, 0, 0.56, -d / 2 + 0.08, 0.03); bk.rotation.x = -0.1;
}
function nightstand(g, dims, M) { cabinet(g, dims, M, { legs: 0.08, drawers: 2 }); }
function dresser(g, dims, M) { cabinet(g, dims, M, { legs: 0.1, drawers: 3 }); }
function sideboard(g, dims, M) { cabinet(g, dims, M, { legs: 0.14, handle: 'v' }); }
function tvUnit(g, dims, M) { cabinet(g, dims, M, { legs: 0.12, doors: 3, handle: 'h' }); }
function desk(g, dims, M) { table(g, dims, M, { leg: 0.04 }); }
function tv(g, { w, d, h }, M) {
  B(g, w, h, d * 0.5, M.dark, 0, 0, -d / 4, 0.005);
  B(g, w - 0.016, h - 0.016, 0.004, M.screen, 0, 0.008, d * 0.002 + 0.0);
}
function bookshelf(g, { w, d, h }, M) {
  const t = 0.025, n = Math.max(3, Math.round(h / 0.38));
  for (const s of [-1, 1]) B(g, t, h, d, M.main, s * (w / 2 - t / 2), 0, 0);
  B(g, w, t, d, M.main, 0, h - t, 0); B(g, w - 2 * t, h, 0.01, M.main, 0, 0, -d / 2 + 0.005);
  const r = mulberry(w * 1000 + h * 10);
  const cols = ['#7d5a44', '#3d5a6c', '#b49b6b', '#8a3b34', '#556b4f', '#d8d2c4', '#2f2f2f'];
  for (let i = 0; i < n; i++) {
    const y = (h - t) * i / n; B(g, w - 2 * t, t, d - 0.01, M.main, 0, y, 0);
    let x = -w / 2 + t + 0.02;
    while (x < w / 2 - t - 0.08) {
      if (r() < 0.18) { x += 0.08 + r() * 0.12; continue; }
      const bw = 0.02 + r() * 0.03, bh = (h / n) * (0.55 + r() * 0.3);
      B(g, bw, bh, d * 0.7, matCache(cols[(r() * cols.length) | 0]), x + bw / 2, y + t, 0.01);
      x += bw + 0.002;
    }
  }
}
function rug(g, { w, d, h }, M) {
  const o = B(g, w, h, d, M.main, 0, 0, 0); o.castShadow = false;
  const i = B(g, w - 0.16, h + 0.002, d - 0.16, M.rugInner, 0, 0, 0); i.castShadow = false;
}
function plant(g, { w, h }, M) {
  const ph = Math.min(0.45, h * 0.32), pr = w * 0.36;
  C(g, pr, pr * 0.78, ph, M.pot, 0, 0, 0, 24);
  C(g, pr * 0.94, pr * 0.94, 0.01, M.soil, 0, ph - 0.03, 0, 24);
  const r = mulberry(w * 97 + h * 31);
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rr = r() * w * 0.28, y = ph + (h - ph) * (0.35 + r() * 0.55);
    C(g, 0.006, 0.008, y - ph, M.stem, Math.cos(a) * rr * 0.4, ph, Math.sin(a) * rr * 0.4, 5);
    S(g, w * (0.16 + r() * 0.1), M.leaf, Math.cos(a) * rr, y, Math.sin(a) * rr, 1, 0.75, 1);
  }
}
function kitchenBase(g, { w, d, h }, M, opt = {}) {
  const plinth = 0.1, top = 0.04;
  B(g, w, plinth, d - 0.07, M.dark, 0, 0, -0.035);
  B(g, w, h - plinth - top, d - 0.02, M.main, 0, plinth, -0.01, 0.004);
  if (opt.hob) {
    B(g, w - 0.04, 0.38, 0.004, M.screen, 0, plinth + 0.1, d / 2 - 0.02);
    B(g, w * 0.6, 0.012, 0.02, M.metal, 0, plinth + 0.52, d / 2 - 0.01);
  } else doorsFront(g, w - 0.01, h - plinth - top - 0.01, plinth, d / 2 - 0.02, Math.max(1, Math.round(w / 0.6)), M, 'h');
  B(g, w, top, d, M.stone, 0, h - top, 0);
  if (opt.sink) {
    B(g, Math.min(0.6, w - 0.2), 0.006, 0.42, M.chrome, 0, h + 0.0005, 0.02);
    B(g, Math.min(0.54, w - 0.26), 0.004, 0.36, M.dark, 0, h + 0.004, 0.02);
    C(g, 0.015, 0.018, 0.3, M.chrome, 0, h, -d / 2 + 0.1, 12);
    const sp = B(g, 0.022, 0.022, 0.2, M.chrome, 0, h + 0.28, -d / 2 + 0.2);
  }
  if (opt.hob) {
    B(g, Math.min(0.58, w - 0.02), 0.006, 0.51, M.screen, 0, h + 0.0005, 0);
    for (const [x, z, r] of [[-0.14, -0.12, 0.09], [0.14, -0.12, 0.07], [-0.14, 0.12, 0.07], [0.14, 0.12, 0.1]]) {
      const ring = mesh(new THREE.TorusGeometry(r, 0.004, 4, 32), M.hobRing); ring.rotation.x = Math.PI / 2; ring.position.set(x, h + 0.008, z); g.add(ring);
    }
  }
}
function kitchenSink(g, dims, M) { kitchenBase(g, dims, M, { sink: true }); }
function kitchenHob(g, dims, M) { kitchenBase(g, dims, M, { hob: true }); }
function island(g, { w, d, h }, M) {
  const over = Math.min(0.3, d * 0.33), cd = d - over;
  B(g, w - 0.04, 0.1, cd - 0.07, M.dark, 0, 0, -d / 2 + cd / 2);
  B(g, w - 0.02, h - 0.14, cd, M.main, 0, 0.1, -d / 2 + cd / 2, 0.004);
  B(g, w + 0.02, 0.04, d, M.stone, 0, h - 0.04, 0);
  B(g, 0.04, h - 0.04, over, M.stone, -w / 2 + 0.01, 0, d / 2 - over / 2);
  B(g, 0.04, h - 0.04, over, M.stone, w / 2 - 0.01, 0, d / 2 - over / 2);
}
function wallCabinet(g, dims, M) { cabinet(g, dims, M, { legs: 0, handle: 'h' }); }
function fridge(g, { w, d, h }, M) {
  B(g, w, h, d, M.steel, 0, 0, 0, 0.01);
  B(g, w - 0.01, 0.006, 0.006, M.dark, 0, h * 0.62, d / 2);
  for (const [y, l] of [[h * 0.66, 0.35], [h * 0.3, 0.3]]) B(g, 0.02, l, 0.03, M.chrome, w / 2 - 0.06, y, d / 2 + 0.015);
}
function hood(g, { w, d, h }, M) {
  B(g, w, 0.08, d, M.steel, 0, 0, 0);
  B(g, w * 0.4, h - 0.08, d * 0.5, M.steel, 0, 0.08, -d / 4);
}
function toilet(g, { w, d, h }, M) {
  B(g, w, h, 0.18, M.ceramic, 0, 0, -d / 2 + 0.09, 0.03);
  C(g, w * 0.36, w * 0.28, 0.38, M.ceramic, 0, 0, 0.06, 28).scale.z = 1.35;
  C(g, w * 0.48, w * 0.48, 0.03, M.ceramic, 0, 0.38, 0.06, 28).scale.z = 1.3;
  C(g, 0.02, 0.02, 0.01, M.chrome, 0, h, -d / 2 + 0.09, 12);
}
function vanity(g, { w, d, h }, M) {
  B(g, w, 0.45, d, M.main, 0, h - 0.5, 0, 0.006);
  B(g, w - 0.01, 0.004, 0.004, M.dark, 0, h - 0.28, d / 2);
  B(g, w + 0.01, 0.03, d + 0.01, M.stone, 0, h - 0.05, 0);
  C(g, 0.19, 0.16, 0.13, M.ceramic, 0, h - 0.02, 0.03, 32);
  C(g, 0.17, 0.17, 0.005, M.dark, 0, h + 0.105, 0.03, 32);
  C(g, 0.012, 0.012, 0.28, M.chrome, 0, h - 0.02, -d / 2 + 0.07, 12);
  B(g, 0.02, 0.02, 0.14, M.chrome, 0, h + 0.24, -d / 2 + 0.13);
}
function mirror(g, { w, d, h }, M) { B(g, w, h, d, M.dark, 0, 0, 0, 0.004); B(g, w - 0.03, h - 0.03, 0.004, M.mirror, 0, 0.015, d / 2); }
function shower(g, { w, d, h }, M) {
  B(g, w, 0.05, d, M.ceramic, 0, 0, 0, 0.01);
  B(g, w * 0.7, 0.003, d * 0.1, M.dark, 0, 0.05, 0);
  const gl = B(g, w, h - 0.05, 0.01, M.glass, 0, 0.05, d / 2 - 0.005); gl.castShadow = false;
  const gs = B(g, 0.01, h - 0.05, d, M.glass, -w / 2 + 0.005, 0.05, 0); gs.castShadow = false;
  B(g, w, 0.02, 0.02, M.chrome, 0, h - 0.02, d / 2 - 0.01);
  C(g, 0.012, 0.012, 1.2, M.chrome, w / 2 - 0.1, 0.9, -d / 2 + 0.06, 10);
  C(g, 0.11, 0.11, 0.012, M.chrome, w / 2 - 0.25, 2.06, -d / 2 + 0.25, 24);
  B(g, 0.02, 0.02, 0.22, M.chrome, w / 2 - 0.25, 2.07, -d / 2 + 0.14);
}
function bathtub(g, { w, d, h }, M) {
  const t = 0.07;
  B(g, w, 0.06, d, M.ceramic, 0, 0, 0, 0.02);
  B(g, w, h, t, M.ceramic, 0, 0, -d / 2 + t / 2, 0.02); B(g, w, h, t, M.ceramic, 0, 0, d / 2 - t / 2, 0.02);
  B(g, t, h, d, M.ceramic, -w / 2 + t / 2, 0, 0, 0.02); B(g, t, h, d, M.ceramic, w / 2 - t / 2, 0, 0, 0.02);
  C(g, 0.012, 0.012, 0.12, M.chrome, w / 2 - 0.15, h, 0, 10);
}
function washer(g, { w, d, h }, M) {
  B(g, w, h, d, M.ceramic, 0, 0, 0, 0.02);
  const ring = mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 32), M.chrome); ring.position.set(0, h * 0.45, d / 2 + 0.01); g.add(ring);
  const gl = mesh(new THREE.CircleGeometry(0.17, 32), M.screen); gl.position.set(0, h * 0.45, d / 2 + 0.012); g.add(gl);
  B(g, w - 0.04, 0.08, 0.005, M.dark, 0, h - 0.11, d / 2);
}
// ---- lighting (each returns a light anchor at userData.lightY) ----
function pendant(g, { w, h }, M, it, ctx) {
  const cord = Math.max(0, ctx.ceiling - (it.elev || 0) - h);
  C(g, 0.004, 0.004, cord, M.dark, 0, h, 0, 6);
  C(g, 0.05, 0.05, 0.02, M.dark, 0, h + cord - 0.02, 0, 16);
  const sh = C(g, 0.03, w / 2, h * 0.85, M.shadeOut, 0, h * 0.15, 0, 32, true);
  const inner = C(g, 0.028, w / 2 - 0.004, h * 0.85, M.shadeIn, 0, h * 0.15, 0, 32, true); inner.material = M.shadeIn;
  S(g, 0.045, M.bulb, 0, h * 0.2, 0);
  g.userData.lightY = h * 0.12;
}
function linearPendant(g, { w, d, h }, M, it, ctx) {
  const cord = Math.max(0, ctx.ceiling - (it.elev || 0) - h);
  for (const s of [-1, 1]) C(g, 0.003, 0.003, cord, M.dark, s * w * 0.38, h, 0, 6);
  B(g, w, h, d, M.metalBlack, 0, 0, 0, 0.01);
  B(g, w - 0.04, 0.004, d - 0.03, M.bulb, 0, -0.003, 0);
  g.userData.lightY = -0.05;
}
function floorLamp(g, { w, h }, M) {
  C(g, w * 0.4, w * 0.42, 0.025, M.metalBlack, 0, 0, 0, 32);
  C(g, 0.012, 0.012, h - 0.34, M.metalBlack, 0, 0.02, 0, 10);
  C(g, w / 2 - 0.02, w / 2, 0.32, M.shadeOut, 0, h - 0.34, 0, 32, true);
  C(g, w / 2 - 0.024, w / 2 - 0.004, 0.32, M.shadeIn, 0, h - 0.34, 0, 32, true);
  S(g, 0.04, M.bulb, 0, h - 0.2, 0);
  g.userData.lightY = h - 0.2;
}
function tableLamp(g, { w, h }, M) {
  C(g, w * 0.22, w * 0.3, h * 0.45, M.ceramicAccent, 0, 0, 0, 24);
  C(g, 0.008, 0.008, h * 0.15, M.chrome, 0, h * 0.45, 0, 8);
  C(g, w * 0.36, w / 2, h * 0.42, M.shadeOut, 0, h * 0.58, 0, 32, true);
  C(g, w * 0.36 - 0.004, w / 2 - 0.004, h * 0.42, M.shadeIn, 0, h * 0.58, 0, 32, true);
  S(g, 0.03, M.bulb, 0, h * 0.72, 0);
  g.userData.lightY = h * 0.72;
}
function ceilingLight(g, { w, h }, M) {
  C(g, w / 2, w / 2, h, M.white, 0, 0, 0, 40);
  C(g, w / 2 - 0.02, w / 2 - 0.02, 0.004, M.bulb, 0, -0.003, 0, 40);
  g.userData.lightY = -0.1;
}
function wallSconce(g, { w, d, h }, M) {
  B(g, 0.08, 0.12, 0.02, M.metalBlack, 0, h * 0.3, -d / 2 + 0.01);
  C(g, w / 2 - 0.01, w / 2, h * 0.6, M.shadeOut, 0, h * 0.3, 0.02, 24, true);
  S(g, 0.03, M.bulb, 0, h * 0.55, 0.02);
  g.userData.lightY = h * 0.6;
}
function column(g, { w, d, h }, M) { B(g, w, h, d, M.wall, 0, 0, 0); }
function curtain(g, { w, d, h }, M) {
  const rod = C(g, 0.012, 0.012, w, M.metalBlack, 0, 0, 0, 8); rod.rotation.z = Math.PI / 2; rod.position.y = h - 0.04;
  const folds = Math.round(w / 0.12);
  for (let i = 0; i < folds; i++) {
    const c = C(g, 0.035, 0.035, h - 0.06, M.main, -w / 2 + (i + 0.5) * (w / folds), 0, (i % 2 ? 0.02 : -0.02), 10);
  }
}
function stairs(g, { w, d, h }, M) {
  // dog-leg stair: landing on the -x end; flight A (front half) rises towards the landing,
  // flight B (back half) continues up from the landing towards +x.
  const fw = d / 2 - 0.04, landing = 1.0, run = w - landing, n = 10, tr = run / n, rise = 0.17;
  for (let i = 0; i < n; i++) {
    const x = w / 2 - tr * (i + 0.5), y = rise * (i + 1);
    B(g, tr + 0.01, y, fw, M.stair, x, 0, d / 4);
  }
  const lh = rise * (n + 1);
  B(g, landing, lh, d, M.stair, -w / 2 + landing / 2, 0, 0);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + landing + tr * (i + 0.5), y = lh + rise * (i + 1);
    B(g, tr + 0.01, 0.05, fw, M.stair, x, y - 0.05, -d / 4);
    B(g, tr + 0.01, Math.min(y, 0.3), fw, M.stairSide, x, y - Math.min(y, 0.3) - 0.05, -d / 4);
  }
  B(g, run, 0.9, 0.04, M.glass, landing / 2, lh * 0 + 0.9, 0).castShadow = false;
  B(g, run, 0.04, 0.06, M.metalBlack, landing / 2, 1.8, 0);
}


// ---------- outdoor ----------
function car(g, { w, d, h }, M) {
  // w = length along local x, d = width
  const body = B(g, w, h * 0.42, d, M.main, 0, 0.18, 0, 0.12);
  const cab = B(g, w * 0.5, h * 0.36, d * 0.86, matCache('#20262c'), -w * 0.04, 0.18 + h * 0.42 - 0.02, 0, 0.12);
  B(g, w * 0.46, 0.03, d * 0.8, M.main, -w * 0.04, 0.18 + h * 0.78 - 0.04, 0, 0.01);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wh = mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18), matCache('#151515')); wh.rotation.x = Math.PI / 2;
    wh.position.set(sx * w * 0.32, 0.33, sz * (d / 2 - 0.12)); g.add(wh);
  }
  void body; void cab;
}
function tree(g, { w, d, h }, M, it) {
  const r = mulberry((it?.x || 1) * 97 + (it?.z || 1) * 31), trunkH = h * 0.38;
  const bark = matCache('#6b5440'), leaf = matCache(it?.color || '#7d9a52'), leaf2 = matCache('#93ad66');
  const t = C(g, 0.09 * w / 3, 0.15 * w / 3, trunkH + 0.2, bark, 0, 0, 0, 8); t.rotation.z = (r() - 0.5) * 0.15;
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(), rr = w * 0.22 * (0.5 + r() * 0.5);
    S(g, w * (0.22 + r() * 0.1), i % 2 ? leaf : leaf2, Math.cos(a) * rr, trunkH + h * 0.25 + r() * h * 0.2, Math.sin(a) * rr, 1, 0.75, 1);
  }
  S(g, w * 0.3, leaf, 0, trunkH + h * 0.42, 0, 1, 0.8, 1);
}
function padel(g, { w, d, h }, M) {
  // 20 × 10 court: glass back walls 3 m + first 2 m of the sides, mesh elsewhere
  const blue = matCache('#2f6fb0'), white = matCache('#ffffff'), post = matCache('#1d1d1d');
  B(g, w, 0.02, d, blue, 0, 0, 0);
  for (const [x, z, ww, dd] of [[0, -d / 2 + 0.05, w, 0.05], [0, d / 2 - 0.05, w, 0.05], [-w / 2 + 0.05, 0, 0.05, d], [w / 2 - 0.05, 0, 0.05, d], [-6.95, 0, 0.05, d], [6.95, 0, 0.05, d], [0, 0, 13.9, 0.05]])
    B(g, ww, 0.004, dd, white, x, 0.02, z);
  B(g, 0.05, 0.88, d, matCache('#222'), 0, 0.02, 0);
  for (const sx of [-1, 1]) {
    B(g, 0.02, 3, d, M.glass, sx * w / 2, 0, 0).castShadow = false;
    for (const sz of [-1, 1]) B(g, 2, 3, 0.02, M.glass, sx * (w / 2 - 1), 0, sz * d / 2).castShadow = false;
    B(g, 0.06, 4, 0.06, post, sx * w / 2, 0, -d / 2); B(g, 0.06, 4, 0.06, post, sx * w / 2, 0, d / 2);
  }
  const mesh2 = matCache('#30363b');
  for (const sz of [-1, 1]) {
    B(g, w - 4, 0.05, 0.05, mesh2, 0, 3.95, sz * d / 2);
    for (let x = -w / 2 + 2; x <= w / 2 - 2 + 1e-6; x += 2) B(g, 0.05, 4, 0.05, post, x, 0, sz * d / 2);
  }
}
function lounger(g, { w, d, h }, M) {
  B(g, w, 0.06, d * 0.7, M.main, 0, 0.3, d * 0.15, 0.02);
  const back = B(g, w, 0.06, d * 0.32, M.main, 0, 0.42, -d * 0.33, 0.02); back.rotation.x = 0.6;
  legs(g, w, d, 0.05, 0.3, 0.035, M.metal);
}
function umbrella(g, { w, h }, M) {
  C(g, 0.025, 0.025, h, M.metal, 0, 0, 0, 8);
  const c = mesh(new THREE.ConeGeometry(w / 2, 0.45, 16, 1, true), M.main); c.position.y = h - 0.15; g.add(c);
  C(g, 0.25, 0.3, 0.08, M.dark, 0, 0, 0, 12);
}
function fountain(g, { w, h }, M) {
  const stone = matCache('#d6d0c4'), water = matCache('#5cc3dd');
  C(g, w / 2, w / 2, 0.45, stone, 0, 0, 0, 48); C(g, w / 2 - 0.25, w / 2 - 0.25, 0.4, water, 0, 0.06, 0, 48);
  C(g, w * 0.18, w * 0.22, h * 0.55, stone, 0, 0, 0, 24); C(g, w * 0.26, w * 0.14, 0.18, stone, 0, h * 0.55, 0, 24);
  C(g, 0.06, 0.08, h * 0.35, stone, 0, h * 0.6, 0, 12);
}
function streetLight(g, { h }, M) {
  C(g, 0.06, 0.08, h, matCache('#2a2a2a'), 0, 0, 0, 10);
  const lamp = B(g, 0.5, 0.08, 0.2, matCache('#2a2a2a'), 0.2, h - 0.08, 0); void lamp;
  B(g, 0.44, 0.02, 0.16, M.bulb || M.main, 0.2, h - 0.1, 0);
}
function bench(g, { w, d, h }, M) {
  for (let i = 0; i < 4; i++) B(g, w, 0.035, 0.09, M.main, 0, 0.42, -d / 2 + 0.06 + i * 0.11, 0.01);
  for (const sx of [-1, 1]) B(g, 0.06, 0.42, d * 0.85, M.metal, sx * (w / 2 - 0.15), 0, 0);
}
function planter(g, { w, d, h }, M) {
  B(g, w, h, d, matCache('#8d8a84'), 0, 0, 0, 0.02);
  B(g, w - 0.1, 0.04, d - 0.1, matCache('#5e4532'), 0, h - 0.04, 0);
  const r = mulberry(w * 100 + d);
  for (let i = 0; i < Math.max(3, Math.round(w * d * 3)); i++) S(g, 0.18 + r() * 0.12, matCache(i % 2 ? '#5f8c3c' : '#77a24c'), (r() - 0.5) * (w - 0.3), h + 0.15, (r() - 0.5) * (d - 0.3), 1, 0.8, 1);
}
function gateHouse(g, { w, d, h }, M) {
  // open-sided gate canopy: 4 columns + flat roof slab
  const col = matCache('#e9e5dd'), roof = matCache('#d9d3c8');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.4, h - 0.4, 0.4, col, sx * (w / 2 - 0.2), 0, sz * (d / 2 - 0.2));
  B(g, w + 0.6, 0.4, d + 0.6, roof, 0, h - 0.4, 0);
}

// cached flat-colour materials for books etc.
const _mc = new Map();
function matCache(c) { if (!_mc.has(c)) _mc.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); return _mc.get(c); }
function mulberry(a) { a = Math.floor(a) >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- catalogue ----------
// main: which material kind the item's colour drives (fabric | wood | lacquer | metal | ceramic)
export const CATALOG = [
  // Living
  { type: 'sofa3', name: 'Sofa 3-seat', cat: 'Living', w: 2.2, d: 0.95, h: 0.85, main: 'fabric', glyph: 'sofa', build: sofa },
  { type: 'sofa2', name: 'Sofa 2-seat', cat: 'Living', w: 1.7, d: 0.9, h: 0.85, main: 'fabric', glyph: 'sofa', build: sofa },
  { type: 'sofaL', name: 'Corner sofa (L)', cat: 'Living', w: 2.8, d: 1.7, h: 0.85, main: 'fabric', glyph: 'sofaL', build: sofaL },
  { type: 'armchair', name: 'Armchair', cat: 'Living', w: 0.82, d: 0.85, h: 0.8, main: 'fabric', glyph: 'sofa', build: armchair },
  { type: 'coffeeTable', name: 'Coffee table', cat: 'Living', w: 1.2, d: 0.6, h: 0.4, main: 'wood', glyph: 'table', build: coffeeTable },
  { type: 'roundCoffee', name: 'Round coffee table', cat: 'Living', w: 0.9, d: 0.9, h: 0.4, main: 'wood', round: true, glyph: 'round', build: roundTable },
  { type: 'sideTable', name: 'Side table', cat: 'Living', w: 0.5, d: 0.5, h: 0.55, main: 'wood', round: true, glyph: 'round', build: roundTable },
  { type: 'tvUnit', name: 'TV unit', cat: 'Living', w: 2.0, d: 0.45, h: 0.5, main: 'wood', glyph: 'cabinet', build: tvUnit },
  { type: 'tv', name: 'TV 65"', cat: 'Living', w: 1.45, d: 0.06, h: 0.84, elev: 0.95, main: 'metal', glyph: 'tv', build: tv },
  { type: 'bookshelf', name: 'Bookshelf', cat: 'Living', w: 1.0, d: 0.35, h: 2.0, main: 'wood', glyph: 'shelf', build: bookshelf },
  { type: 'rug', name: 'Rug', cat: 'Living', w: 2.4, d: 1.7, h: 0.012, main: 'fabric', glyph: 'rug', build: rug },
  { type: 'plant', name: 'Plant (tall)', cat: 'Living', w: 0.5, d: 0.5, h: 1.4, main: 'ceramic', round: true, glyph: 'plant', build: plant },
  { type: 'plantSmall', name: 'Plant (small)', cat: 'Living', w: 0.35, d: 0.35, h: 0.7, main: 'ceramic', round: true, glyph: 'plant', build: plant },
  { type: 'curtain', name: 'Curtain', cat: 'Living', w: 2.0, d: 0.12, h: 2.8, main: 'fabric', glyph: 'curtain', build: curtain },
  // Dining
  { type: 'diningTable6', name: 'Dining table (6)', cat: 'Dining', w: 1.8, d: 0.9, h: 0.75, main: 'wood', glyph: 'table', build: table },
  { type: 'diningTable4', name: 'Dining table (4)', cat: 'Dining', w: 1.2, d: 0.8, h: 0.75, main: 'wood', glyph: 'table', build: table },
  { type: 'roundTable', name: 'Round table Ø110', cat: 'Dining', w: 1.1, d: 1.1, h: 0.75, main: 'wood', round: true, glyph: 'round', build: roundTable },
  { type: 'chair', name: 'Dining chair', cat: 'Dining', w: 0.45, d: 0.52, h: 0.85, main: 'fabric', glyph: 'chair', build: chair },
  { type: 'barStool', name: 'Bar stool', cat: 'Dining', w: 0.4, d: 0.4, h: 0.75, main: 'wood', round: true, glyph: 'round', build: stool },
  { type: 'sideboard', name: 'Sideboard', cat: 'Dining', w: 1.6, d: 0.45, h: 0.8, main: 'wood', glyph: 'cabinet', build: sideboard },
  // Bedroom
  { type: 'bedQueen', name: 'Bed 160×200', cat: 'Bedroom', w: 1.7, d: 2.15, h: 1.05, main: 'fabric', glyph: 'bed', build: bed },
  { type: 'bedKing', name: 'Bed 180×200', cat: 'Bedroom', w: 1.9, d: 2.15, h: 1.05, main: 'fabric', glyph: 'bed', build: bed },
  { type: 'bedSingle', name: 'Bed 90×200', cat: 'Bedroom', w: 1.0, d: 2.1, h: 0.9, main: 'fabric', glyph: 'bed', build: bed },
  { type: 'nightstand', name: 'Nightstand', cat: 'Bedroom', w: 0.5, d: 0.4, h: 0.55, main: 'wood', glyph: 'cabinet', build: nightstand },
  { type: 'wardrobe', name: 'Wardrobe', cat: 'Bedroom', w: 2.4, d: 0.62, h: 2.4, main: 'lacquer', glyph: 'wardrobe', build: wardrobe },
  { type: 'dresser', name: 'Dresser', cat: 'Bedroom', w: 1.2, d: 0.5, h: 0.8, main: 'wood', glyph: 'cabinet', build: dresser },
  { type: 'desk', name: 'Desk', cat: 'Bedroom', w: 1.2, d: 0.6, h: 0.75, main: 'wood', glyph: 'table', build: desk },
  { type: 'officeChair', name: 'Office chair', cat: 'Bedroom', w: 0.62, d: 0.62, h: 1.0, main: 'fabric', glyph: 'chair', build: officeChair },
  // Kitchen
  { type: 'kitchenBase', name: 'Base cabinet + worktop', cat: 'Kitchen', w: 1.2, d: 0.6, h: 0.9, main: 'lacquer', glyph: 'counter', build: kitchenBase },
  { type: 'kitchenSink', name: 'Sink unit', cat: 'Kitchen', w: 0.9, d: 0.6, h: 0.9, main: 'lacquer', glyph: 'sink', build: kitchenSink },
  { type: 'kitchenHob', name: 'Hob + oven', cat: 'Kitchen', w: 0.6, d: 0.6, h: 0.9, main: 'lacquer', glyph: 'hob', build: kitchenHob },
  { type: 'wallCabinet', name: 'Wall cabinet', cat: 'Kitchen', w: 1.2, d: 0.35, h: 0.7, elev: 1.45, main: 'lacquer', glyph: 'upper', build: wallCabinet },
  { type: 'fridge', name: 'Fridge', cat: 'Kitchen', w: 0.7, d: 0.7, h: 1.85, main: 'metal', glyph: 'fridge', build: fridge },
  { type: 'hood', name: 'Cooker hood', cat: 'Kitchen', w: 0.6, d: 0.5, h: 0.75, elev: 1.6, main: 'metal', glyph: 'upper', build: hood },
  { type: 'island', name: 'Kitchen island', cat: 'Kitchen', w: 2.0, d: 0.9, h: 0.9, main: 'lacquer', glyph: 'counter', build: island },
  // Bathroom
  { type: 'toilet', name: 'Toilet', cat: 'Bathroom', w: 0.38, d: 0.7, h: 0.78, main: 'ceramic', glyph: 'toilet', build: toilet },
  { type: 'vanity', name: 'Vanity + basin', cat: 'Bathroom', w: 0.8, d: 0.5, h: 0.85, main: 'wood', glyph: 'sink', build: vanity },
  { type: 'mirror', name: 'Mirror', cat: 'Bathroom', w: 0.7, d: 0.03, h: 0.9, elev: 1.15, main: 'metal', glyph: 'tv', build: mirror },
  { type: 'shower', name: 'Shower 90×90', cat: 'Bathroom', w: 0.9, d: 0.9, h: 2.0, main: 'ceramic', glyph: 'shower', build: shower },
  { type: 'bathtub', name: 'Bathtub 170×75', cat: 'Bathroom', w: 1.7, d: 0.75, h: 0.58, main: 'ceramic', glyph: 'tub', build: bathtub },
  { type: 'washer', name: 'Washing machine', cat: 'Bathroom', w: 0.6, d: 0.6, h: 0.85, main: 'ceramic', glyph: 'washer', build: washer },
  // Lighting
  { type: 'pendant', name: 'Pendant lamp Ø40', cat: 'Lighting', w: 0.4, d: 0.4, h: 0.3, elev: 2.0, main: 'metal', round: true, glyph: 'light', build: pendant, light: { intensity: 7, distance: 7 } },
  { type: 'linearPendant', name: 'Linear pendant 120', cat: 'Lighting', w: 1.2, d: 0.08, h: 0.06, elev: 1.95, main: 'metal', glyph: 'lightBar', build: linearPendant, light: { intensity: 7, distance: 6 } },
  { type: 'ceilingLight', name: 'Ceiling light Ø50', cat: 'Lighting', w: 0.5, d: 0.5, h: 0.07, elev: 2.93, main: 'metal', round: true, glyph: 'light', build: ceilingLight, light: { intensity: 9, distance: 8 } },
  { type: 'floorLamp', name: 'Floor lamp', cat: 'Lighting', w: 0.4, d: 0.4, h: 1.65, main: 'metal', round: true, glyph: 'light', build: floorLamp, light: { intensity: 4, distance: 5 } },
  { type: 'tableLamp', name: 'Table lamp', cat: 'Lighting', w: 0.3, d: 0.3, h: 0.5, elev: 0.55, main: 'ceramic', round: true, glyph: 'light', build: tableLamp, light: { intensity: 2.2, distance: 3.5 } },
  { type: 'wallSconce', name: 'Wall sconce', cat: 'Lighting', w: 0.16, d: 0.16, h: 0.26, elev: 1.75, main: 'metal', glyph: 'light', build: wallSconce, light: { intensity: 2, distance: 3 } },
  // Structure
  { type: 'column', name: 'Column', cat: 'Structure', w: 0.25, d: 0.25, h: 3.0, main: 'lacquer', glyph: 'column', build: column, structural: true },
  { type: 'stairs', name: 'Stairs (dog-leg)', cat: 'Structure', w: 4.2, d: 2.25, h: 3.0, main: 'wood', glyph: 'stairs', build: stairs, structural: true },
  // Outdoor
  { type: 'car', name: 'Car 4.45 × 1.85', cat: 'Outdoor', w: 4.45, d: 1.85, h: 1.45, main: 'metal', glyph: 'car', build: car },
  { type: 'tree', name: 'Olive tree Ø3', cat: 'Outdoor', w: 3.0, d: 3.0, h: 4.0, main: 'wood', round: true, glyph: 'tree', build: tree, walkable: true },
  { type: 'treeSmall', name: 'Tree Ø1.8', cat: 'Outdoor', w: 1.8, d: 1.8, h: 2.8, main: 'wood', round: true, glyph: 'tree', build: tree, walkable: true },
  { type: 'padel', name: 'Padel court 20 × 10', cat: 'Outdoor', w: 20, d: 10, h: 4, main: 'metal', glyph: 'padel', build: padel, structural: true, walkable: true },
  { type: 'lounger', name: 'Sun lounger', cat: 'Outdoor', w: 0.7, d: 1.95, h: 0.4, main: 'fabric', glyph: 'lounger', build: lounger },
  { type: 'umbrella', name: 'Parasol Ø2.7', cat: 'Outdoor', w: 2.7, d: 2.7, h: 2.5, main: 'fabric', round: true, glyph: 'light', build: umbrella, walkable: true },
  { type: 'fountain', name: 'Fountain Ø5', cat: 'Outdoor', w: 5, d: 5, h: 1.8, main: 'ceramic', round: true, glyph: 'round', build: fountain },
  { type: 'streetLight', name: 'Street light 4 m', cat: 'Outdoor', w: 0.3, d: 0.3, h: 4, main: 'metal', round: true, glyph: 'light', build: streetLight, light: { intensity: 25, distance: 14 } },
  { type: 'bench', name: 'Garden bench', cat: 'Outdoor', w: 1.6, d: 0.5, h: 0.45, main: 'wood', glyph: 'cabinet', build: bench },
  { type: 'planter', name: 'Planter', cat: 'Outdoor', w: 2.0, d: 0.8, h: 0.5, main: 'ceramic', glyph: 'cabinet', build: planter },
  { type: 'gateHouse', name: 'Gate canopy', cat: 'Outdoor', w: 11.6, d: 7.1, h: 4.2, main: 'lacquer', glyph: 'column', build: gateHouse, structural: true, walkable: true },
];
export const BY_TYPE = Object.fromEntries(CATALOG.map((c) => [c.type, c]));
export const CATEGORIES = [...new Set(CATALOG.map((c) => c.cat))];

// ---------- 2D plan glyphs (local metres, centred, front = +z) ----------
export function drawGlyph(g, it, def, px) {
  const w = it.w, d = it.d, hw = w / 2, hd = d / 2, lw = 1 / px;
  const R = (x, y, ww, hh) => g.strokeRect(x, y, ww, hh);
  g.lineWidth = lw;
  switch (def?.glyph) {
    case 'round': g.beginPath(); g.ellipse(0, 0, hw, hd, 0, 0, Math.PI * 2); g.fill(); g.stroke(); return;
    case 'light': g.beginPath(); g.arc(0, 0, Math.min(hw, hd), 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-hw * 0.7, -hd * 0.7); g.lineTo(hw * 0.7, hd * 0.7); g.moveTo(hw * 0.7, -hd * 0.7); g.lineTo(-hw * 0.7, hd * 0.7); g.stroke(); return;
    case 'tree': g.save(); g.fillStyle = 'rgba(140,175,80,0.55)'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, rr = hw * (i % 2 ? 0.85 : 1); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.restore(); g.beginPath(); g.arc(0, 0, hw * 0.08, 0, Math.PI * 2); g.stroke(); return;
    case 'car': g.beginPath(); g.roundRect?.(-hw, -hd, w, d, 0.35); g.fill(); g.stroke(); g.strokeRect(-w * 0.27, -hd + 0.15, w * 0.5, d - 0.3); return;
    case 'plant': g.beginPath(); g.arc(0, 0, hw, 0, Math.PI * 2); g.fill(); g.stroke();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.ellipse(Math.cos(a) * hw * 0.45, Math.sin(a) * hw * 0.45, hw * 0.4, hw * 0.18, a, 0, Math.PI * 2); g.stroke(); } return;
  }
  g.fillRect(-hw, -hd, w, d); R(-hw, -hd, w, d);
  switch (def?.glyph) {
    case 'sofa': {
      const arm = Math.min(0.17, w * 0.1), back = Math.min(0.22, d * 0.24);
      R(-hw, -hd, w, back); R(-hw, -hd, arm, d); R(hw - arm, -hd, arm, d);
      const n = w - 2 * arm > 1.9 ? 3 : w - 2 * arm > 1.1 ? 2 : 1, cw = (w - 2 * arm) / n;
      for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(-hw + arm + cw * i, -hd + back); g.lineTo(-hw + arm + cw * i, hd); g.stroke(); }
      break;
    }
    case 'sofaL': R(-hw, -hd, w, 0.22); R(hw - 0.95, -hd, 0.95, d); R(-hw, -hd, 0.16, 0.95); g.beginPath(); g.moveTo(-hw, -hd + 0.95); g.lineTo(hw - 0.95, -hd + 0.95); g.stroke(); break;
    case 'bed': {
      R(-hw, -hd, w, 0.08);
      const np = w > 1.2 ? 2 : 1, pw = Math.min(0.62, (w - 0.16) / np);
      for (let i = 0; i < np; i++) { const x = np === 1 ? 0 : (i ? 1 : -1) * (pw / 2 + 0.03); R(x - pw / 2, -hd + 0.12, pw, 0.32); }
      g.beginPath(); g.moveTo(-hw, -hd + 0.62); g.lineTo(hw, -hd + 0.62); g.moveTo(-hw, -hd + 0.62); g.lineTo(-hw + 0.3, -hd + 0.82); g.lineTo(hw - 0.3, -hd + 0.82); g.lineTo(hw, -hd + 0.62); g.stroke();
      break;
    }
    case 'chair': R(-hw, -hd, w, Math.min(0.08, d * 0.2)); break;
    case 'cabinet': case 'counter': g.beginPath(); g.moveTo(-hw, hd - 0.04); g.lineTo(hw, hd - 0.04); g.stroke(); break;
    case 'wardrobe': g.beginPath(); g.moveTo(-hw, 0); g.lineTo(hw, 0); g.moveTo(-hw, -hd); g.lineTo(hw, hd); g.stroke(); break;
    case 'upper': g.setLineDash([0.06, 0.04]); g.beginPath(); g.moveTo(-hw, -hd); g.lineTo(hw, hd); g.moveTo(hw, -hd); g.lineTo(-hw, hd); g.stroke(); g.setLineDash([]); break;
    case 'sink': g.beginPath(); g.roundRect?.(-Math.min(0.28, hw - 0.06), -hd + 0.1, Math.min(0.56, w - 0.12), d - 0.2, 0.05); g.stroke(); break;
    case 'hob': for (const [x, z, r] of [[-0.14, -0.12, 0.09], [0.14, -0.12, 0.07], [-0.14, 0.12, 0.07], [0.14, 0.12, 0.1]]) { g.beginPath(); g.arc(x * w / 0.6, z, r, 0, Math.PI * 2); g.stroke(); } break;
    case 'fridge': g.beginPath(); g.moveTo(-hw, hd - 0.05); g.lineTo(hw, hd - 0.05); g.moveTo(-hw, -hd); g.lineTo(hw, hd - 0.05); g.stroke(); break;
    case 'toilet': R(-hw, -hd, w, 0.18); g.beginPath(); g.ellipse(0, 0.08, hw * 0.85, d * 0.33, 0, 0, Math.PI * 2); g.stroke(); break;
    case 'shower': g.beginPath(); g.moveTo(-hw, -hd); g.lineTo(hw, hd); g.moveTo(hw, -hd); g.lineTo(-hw, hd); g.stroke(); g.beginPath(); g.arc(0, 0, 0.04, 0, Math.PI * 2); g.stroke(); break;
    case 'tub': g.beginPath(); g.roundRect?.(-hw + 0.07, -hd + 0.07, w - 0.14, d - 0.14, 0.2); g.stroke(); break;
    case 'washer': g.beginPath(); g.arc(0, 0.02, Math.min(hw, hd) * 0.6, 0, Math.PI * 2); g.stroke(); break;
    case 'tv': g.lineWidth = 3 * lw; g.beginPath(); g.moveTo(-hw, 0); g.lineTo(hw, 0); g.stroke(); break;
    case 'shelf': for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(-hw + w * i / 4, -hd); g.lineTo(-hw + w * i / 4, hd); g.stroke(); } break;
    case 'rug': g.setLineDash([0.08, 0.05]); R(-hw + 0.08, -hd + 0.08, w - 0.16, d - 0.16); g.setLineDash([]); break;
    case 'lightBar': g.beginPath(); g.moveTo(-hw, 0); g.lineTo(hw, 0); g.stroke(); break;
    case 'padel': { g.save(); g.fillStyle = '#9cc0e6'; g.fillRect(-hw, -hd, w, d); g.restore(); R(-hw, -hd, w, d); g.beginPath(); g.moveTo(0, -hd); g.lineTo(0, hd); g.moveTo(-6.95, -hd); g.lineTo(-6.95, hd); g.moveTo(6.95, -hd); g.lineTo(6.95, hd); g.moveTo(-6.95, 0); g.lineTo(6.95, 0); g.stroke(); break; }
    case 'lounger': R(-hw, -hd, w, d * 0.32); break;
    case 'column': g.beginPath(); g.moveTo(-hw, -hd); g.lineTo(hw, hd); g.moveTo(hw, -hd); g.lineTo(-hw, hd); g.stroke(); break;
    case 'curtain': g.beginPath(); for (let x = -hw; x < hw; x += 0.12) { g.moveTo(x, 0); g.quadraticCurveTo(x + 0.03, -hd, x + 0.06, 0); g.quadraticCurveTo(x + 0.09, hd, x + 0.12, 0); } g.stroke(); break;
    case 'stairs': {
      const landing = 1.0, run = w - landing, n = 10, tr = run / n;
      g.beginPath(); g.moveTo(-hw + landing, -hd); g.lineTo(-hw + landing, hd); g.moveTo(-hw + landing, 0); g.lineTo(hw, 0);
      for (let i = 1; i < n; i++) { const x = -hw + landing + tr * i; g.moveTo(x, -hd); g.lineTo(x, hd); }
      g.stroke();
      g.beginPath(); g.moveTo(hw - 0.2, d / 4); g.lineTo(-hw + 0.5, d / 4); g.lineTo(-hw + 0.5, -d / 4); g.lineTo(hw - 0.3, -d / 4); g.stroke();
      g.beginPath(); g.moveTo(hw - 0.3, -d / 4 - 0.08); g.lineTo(hw - 0.18, -d / 4); g.lineTo(hw - 0.3, -d / 4 + 0.08); g.stroke();
      break;
    }
  }
}
