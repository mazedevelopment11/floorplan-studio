// 2D plan editor on a canvas: walls, openings, rooms, furniture, dimensions, underlay tracing.
import { BY_TYPE, drawGlyph } from './catalog.js';
import {
  wallPath, wallOutline, pathAt, pathClosest, polyArea, polyCentroid, polyBounds, pointInPoly, isAxisRect,
  itemCorners, pointInItem, toLocal, raySeg, dist, uid, round,
} from './geom.js';

const FLOOR_FILL = { wood: '#f1e6d6', tile: '#e6edf1', marble: '#f3f2ef', carpet: '#eee7f2', deck: '#ebe2d2', concrete: '#e7e6e3', void: '#3a3a3a', grass: '#b9d89a', soil: '#e7b483', asphalt: '#c9cacc', paving: '#ece6da', court: '#9cc0e6', water: '#8fd3ea', stone: '#ebe6dc' };

export class Plan2D {
  constructor(canvas, app) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.app = app;
    this.view = { s: 40, ox: 60, oy: 60 };
    this.tool = 'select'; this.hover = null; this.draft = null; this.snap = true;
    this.img = null; this.imgSrc = null;
    this._bind();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }
  get plan() { return this.app.plan; }
  resize() {
    const r = this.cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.cv.width = Math.max(1, r.width * dpr); this.cv.height = Math.max(1, r.height * dpr);
    this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
    this.dpr = dpr; this.draw();
  }
  fit() {
    const pts = [];
    for (const w of this.plan.walls) pts.push(...wallPath(w).pts);
    for (const r of this.plan.rooms) pts.push(...r.poly);
    const W = this.cv.width / this.dpr, H = this.cv.height / this.dpr;
    if (!pts.length) { this.view = { s: 40, ox: W / 2, oy: H / 2 }; return this.draw(); }
    const b = polyBounds(pts), pad = 70;
    const s = Math.min((W - pad * 2) / Math.max(b.w, 1), (H - pad * 2) / Math.max(b.h, 1));
    this.view = { s, ox: W / 2 - ((b.x0 + b.x1) / 2) * s, oy: H / 2 - ((b.z0 + b.z1) / 2) * s };
    this.draw();
  }
  toScreen([x, z]) { return [x * this.view.s + this.view.ox, z * this.view.s + this.view.oy]; }
  toWorld(sx, sy) { return [(sx - this.view.ox) / this.view.s, (sy - this.view.oy) / this.view.s]; }
  evPt(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  snapPt(p, e) {
    if (e?.altKey || !this.snap) return p;
    // endpoint snap
    const tol = 10 / this.view.s;
    for (const w of this.plan.walls) for (const q of [w.a, w.b]) if (dist(q, p) < tol) return [q[0], q[1]];
    return [round(p[0], 0.05), round(p[1], 0.05)];
  }

  // ---------------- drawing ----------------
  draw() {
    const g = this.g, dpr = this.dpr, W = this.cv.width / dpr, H = this.cv.height / dpr, s = this.view.s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#fbfaf8'; g.fillRect(0, 0, W, H);
    // grid
    const step = s > 60 ? 0.5 : s > 20 ? 1 : 5;
    const [x0, z0] = this.toWorld(0, 0), [x1, z1] = this.toWorld(W, H);
    g.lineWidth = 1;
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) { const sx = Math.round(x * s + this.view.ox) + 0.5; g.strokeStyle = Math.abs(x % (step * 2)) < 1e-6 ? '#ebe7e1' : '#f2efea'; g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, H); g.stroke(); }
    for (let z = Math.floor(z0 / step) * step; z <= z1; z += step) { const sy = Math.round(z * s + this.view.oy) + 0.5; g.strokeStyle = Math.abs(z % (step * 2)) < 1e-6 ? '#ebe7e1' : '#f2efea'; g.beginPath(); g.moveTo(0, sy); g.lineTo(W, sy); g.stroke(); }

    g.save(); g.translate(this.view.ox, this.view.oy); g.scale(s, s);
    // underlay
    const u = this.plan.underlay;
    if (u?.src && u.visible) {
      if (this.imgSrc !== u.src) { this.imgSrc = u.src; this.img = new Image(); this.img.onload = () => this.draw(); this.img.src = u.src; }
      if (this.img?.complete && this.img.naturalWidth) { g.globalAlpha = u.opacity ?? 0.5; g.drawImage(this.img, u.x, u.z, this.img.naturalWidth * u.mpp, this.img.naturalHeight * u.mpp); g.globalAlpha = 1; }
    }
    const sel = this.app.selection;
    // rooms
    for (const r of this.plan.rooms) {
      g.beginPath(); r.poly.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.closePath();
      g.fillStyle = FLOOR_FILL[r.floor] || FLOOR_FILL.wood; g.globalAlpha = u?.visible ? 0.45 : 1; g.fill(); g.globalAlpha = 1;
      if (r.void) { g.save(); g.clip(); g.strokeStyle = '#555'; g.lineWidth = 1 / s; const b = polyBounds(r.poly); for (let k = -b.h; k < b.w; k += 0.25) { g.beginPath(); g.moveTo(b.x0 + k, b.z0); g.lineTo(b.x0 + k + b.h, b.z1); g.stroke(); } g.restore(); }
      if (sel?.kind === 'room' && sel.id === r.id) { g.strokeStyle = '#ff6a2b'; g.lineWidth = 2.5 / s; g.stroke(); }
    }
    // walls
    for (const w of this.plan.walls) {
      const path = wallPath(w), out = wallOutline(w, path);
      g.beginPath(); out.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.closePath();
      g.fillStyle = w.kind === 'rail' ? '#8fb2c0' : '#2e2c2a'; g.fill();
      if (sel?.kind === 'wall' && sel.id === w.id) { g.strokeStyle = '#ff6a2b'; g.lineWidth = 3 / s; g.stroke(); }
      else if (this.hover?.kind === 'wall' && this.hover.id === w.id) { g.strokeStyle = '#ff9a6b'; g.lineWidth = 2 / s; g.stroke(); }
    }
    // openings
    for (const o of this.plan.openings) this._drawOpening(o, sel);
    // items (lights last so they sit on top)
    const items = [...this.plan.items].sort((a, b) => (BY_TYPE[a.type]?.cat === 'Lighting') - (BY_TYPE[b.type]?.cat === 'Lighting') || (a.type === 'rug' ? -1 : b.type === 'rug' ? 1 : 0));
    for (const it of items) {
      const def = BY_TYPE[it.type];
      g.save(); g.translate(it.x, it.z); g.rotate((it.rot || 0) * Math.PI / 180);
      const isSel = sel?.kind === 'item' && sel.id === it.id;
      const upper = (it.elev || 0) > 1.0;
      g.fillStyle = it.type === 'rug' ? 'rgba(200,185,160,0.35)' : def?.structural ? '#e3e0db' : upper ? 'rgba(255,255,255,0.35)' : '#ffffff';
      g.strokeStyle = isSel ? '#ff6a2b' : this.hover?.id === it.id ? '#ff9a6b' : '#5a5650';
      if (upper && def?.cat !== 'Lighting') g.setLineDash([4 / s, 3 / s]);
      drawGlyph(g, it, def, s / (isSel ? 2 : 1));
      g.setLineDash([]);
      g.restore();
      if (isSel) this._drawItemMeasures(it);
    }
    // labels + room names
    this._drawRoomLabels();
    for (const l of this.plan.labels || []) this._text(l.text, l.at, 11, '#8a847c', true);
    // dimensions
    for (const d of this.plan.dims || []) this._drawDim(d.a, d.b, sel?.kind === 'dim' && sel.d === d);
    // wall lengths for the selected wall
    if (sel?.kind === 'wall') { const w = this.plan.walls.find((x) => x.id === sel.id); if (w) this._wallDims(w); }
    // drafts
    this._drawDraft();
    // walker
    const wk = this.app.walker?.();
    if (wk) {
      g.save(); g.translate(wk.x, wk.z); g.rotate(-wk.yaw);
      g.fillStyle = 'rgba(255,106,43,0.18)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 2.2, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); g.closePath(); g.fill();
      g.fillStyle = '#ff6a2b'; g.beginPath(); g.arc(0, 0, 0.22, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.restore();
    // scale bar
    this._scaleBar(W, H);
  }
  _drawOpening(o, sel) {
    const g = this.g, s = this.view.s, w = this.plan.walls.find((x) => x.id === o.wall); if (!w) return;
    const path = wallPath(w), at = pathAt(path, o.pos), [tx, tz] = at.t, [nx, nz] = at.n, h = o.w / 2, t = w.t / 2 + 0.01;
    // P follows the wall's own path, so openings in curved walls bend with the wall
    const P = (u, v) => { const q = pathAt(path, o.pos + u); return [q.p[0] + q.n[0] * v, q.p[1] + q.n[1] * v]; };
    const N = path.arc ? 10 : 1, along = (v) => Array.from({ length: N + 1 }, (_, i) => P(-h + (2 * h * i) / N, v));
    const quad = [...along(-t), ...along(t).reverse()];
    g.beginPath(); quad.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.closePath(); g.fillStyle = '#fbfaf8'; g.fill();
    const isSel = sel?.kind === 'opening' && sel.id === o.id;
    g.strokeStyle = isSel ? '#ff6a2b' : '#2e2c2a'; g.lineWidth = (isSel ? 2.4 : 1.2) / s;
    const line = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
    const run = (v) => { g.beginPath(); along(v).forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); };
    line(P(-h, -t), P(-h, t)); line(P(h, -t), P(h, t));
    if (o.kind === 'window') { run(-0.03); run(0.03); run(-t); run(t); }
    else if (o.kind === 'slide') { line(P(-h, -0.03), P(0.05, -0.03)); line(P(-0.05, 0.03), P(h, 0.03)); }
    else if (o.kind === 'door') {
      const hu = o.hinge === 'end' ? h : -h, sv = o.flip ? -1 : 1, lw = o.w;
      const hinge = P(hu, sv * t), tip = P(hu, sv * (t + lw));
      line(hinge, tip);
      g.beginPath();
      const a0 = Math.atan2(tip[1] - hinge[1], tip[0] - hinge[0]), closed = P(-hu, sv * t), a1 = Math.atan2(closed[1] - hinge[1], closed[0] - hinge[0]);
      let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      g.setLineDash([3 / s, 3 / s]); g.arc(hinge[0], hinge[1], lw, a0, a0 + d, d < 0); g.stroke(); g.setLineDash([]);
    }
    if (isSel || this.app.showOpeningSizes) this._text(`${Math.round(o.w * 100)}`, P(0, (o.flip ? 1 : -1) * (t + 0.22)), 10, '#ff6a2b');
  }
  _drawRoomLabels() {
    const s = this.view.s;
    for (const r of this.plan.rooms) {
      const c = r.labelAt || polyCentroid(r.poly), b = polyBounds(r.poly), A = polyArea(r.poly);
      if (b.w * s < 40 || r.noLabel) continue;
      const fs = Math.max(10, Math.min(15, s * 0.32));
      this._text(r.name.toUpperCase(), [c[0], c[1] - 10 / s], fs, r.void ? '#ddd' : '#2e2c2a', true, 700);
      const sz = isAxisRect(r.poly) ? `${b.w.toFixed(2)} × ${b.h.toFixed(2)} m` : '';
      this._text([sz, A.toFixed(1) + ' m²'].filter(Boolean).join('  ·  '), [c[0], c[1] + 8 / s], Math.max(9, fs - 3), r.void ? '#bbb' : '#7c766e', true);
    }
  }
  _text(t, [x, z], size = 11, color = '#333', center = true, weight = 500) {
    const g = this.g, s = this.view.s;
    g.save(); g.translate(x, z); g.scale(1 / s, 1 / s);
    g.font = `${weight} ${size}px Inter, system-ui, sans-serif`; g.textAlign = center ? 'center' : 'left'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(251,250,248,0.75)'; const m = g.measureText(t).width;
    if (color !== '#ddd' && color !== '#bbb') g.fillRect(center ? -m / 2 - 3 : -3, -size / 2 - 2, m + 6, size + 4);
    g.fillStyle = color; g.fillText(t, 0, 0); g.restore();
  }
  _drawDim(a, b, sel, color = '#c2410c') {
    const g = this.g, s = this.view.s, L = dist(a, b); if (L < 0.01) return;
    const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = tz, nz = -tx, k = 5 / s;
    g.strokeStyle = sel ? '#ff6a2b' : color; g.lineWidth = (sel ? 2 : 1) / s;
    g.beginPath(); g.moveTo(...a); g.lineTo(...b);
    for (const p of [a, b]) { g.moveTo(p[0] - (tx - nx) * k, p[1] - (tz - nz) * k); g.lineTo(p[0] + (tx - nx) * k, p[1] + (tz - nz) * k); g.moveTo(p[0] + nx * k * 1.6, p[1] + nz * k * 1.6); g.lineTo(p[0] - nx * k * 1.6, p[1] - nz * k * 1.6); }
    g.stroke();
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let ang = Math.atan2(tz, tx); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    g.save(); g.translate(m[0], m[1]); g.rotate(ang); g.scale(1 / s, 1 / s);
    g.font = '600 11px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    const txt = L.toFixed(2); const tw = g.measureText(txt).width;
    g.fillStyle = 'rgba(251,250,248,0.9)'; g.fillRect(-tw / 2 - 3, -15, tw + 6, 13);
    g.fillStyle = sel ? '#ff6a2b' : color; g.fillText(txt, 0, -3); g.restore();
  }
  _wallDims(w) {
    const path = wallPath(w), ops = this.plan.openings.filter((o) => o.wall === w.id).sort((a, b) => a.pos - b.pos);
    const off = w.t / 2 + 0.35;
    const P = (sv) => { const at = pathAt(path, sv); return [at.p[0] + at.n[0] * off, at.p[1] + at.n[1] * off]; };
    if (path.arc) { this._text(`arc ${path.len.toFixed(2)} m · R ${path.arc.R.toFixed(2)}`, P(path.len / 2), 11, '#c2410c'); return; }
    let cur = 0;
    for (const o of ops) { if (o.pos - o.w / 2 > cur) this._drawDim(P(cur), P(o.pos - o.w / 2), false, '#0f766e'); this._drawDim(P(o.pos - o.w / 2), P(o.pos + o.w / 2), false, '#0f766e'); cur = o.pos + o.w / 2; }
    if (ops.length && cur < path.len) this._drawDim(P(cur), P(path.len), false, '#0f766e');
    const off2 = off + 0.35, Q = (sv) => { const at = pathAt(path, sv); return [at.p[0] + at.n[0] * off2, at.p[1] + at.n[1] * off2]; };
    this._drawDim(Q(0), Q(path.len), true);
  }
  _drawItemMeasures(it) {
    // distance from each side of the item to the nearest wall face, along the item's own axes
    const th = (it.rot || 0) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
    const dirs = [[1, 0, it.w / 2], [-1, 0, it.w / 2], [0, 1, it.d / 2], [0, -1, it.d / 2]];
    for (const [lx, lz, half] of dirs) {
      const r = [lx * c - lz * sn, lx * sn + lz * c];
      const o = [it.x + r[0] * half, it.z + r[1] * half];
      let best = Infinity;
      for (const w of this.plan.walls) {
        const path = wallPath(w);
        for (let i = 0; i < path.pts.length - 1; i++) {
          const t = raySeg(o, r, path.pts[i], path.pts[i + 1]);
          if (t < Infinity) best = Math.min(best, t - w.t / 2);
        }
      }
      if (best < 8 && best > 0.005) this._drawDim(o, [o[0] + r[0] * best, o[1] + r[1] * best], false, '#2563eb');
    }
    // own size
    const cs = itemCorners(it);
    const g = this.g, s = this.view.s;
    this._drawDim(...offsetEdge(cs[0], cs[1], -0.18), false, '#ff6a2b');
    this._drawDim(...offsetEdge(cs[1], cs[2], -0.18), false, '#ff6a2b');
    // rotate handle
    const hp = this.rotHandle(it);
    g.fillStyle = '#ff6a2b'; g.beginPath(); g.arc(hp[0], hp[1], 6 / s, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ff6a2b'; g.lineWidth = 1 / s; g.beginPath(); g.moveTo(it.x, it.z); g.lineTo(...hp); g.stroke();
  }
  rotHandle(it) {
    const th = (it.rot || 0) * Math.PI / 180, r = it.d / 2 + 26 / this.view.s;
    return [it.x - Math.sin(th) * r, it.z + Math.cos(th) * r];
  }
  _drawDraft() {
    const d = this.draft, g = this.g, s = this.view.s; if (!d) return;
    if (d.kind === 'wall' && d.pts.length) {
      g.strokeStyle = '#ff6a2b'; g.lineWidth = 0.15; g.globalAlpha = 0.5;
      g.beginPath(); [...d.pts, d.cur].forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); g.globalAlpha = 1;
      const last = d.pts[d.pts.length - 1]; this._drawDim(last, d.cur, true);
      if (d.typed) this._text('⌨ ' + d.typed + ' m', [d.cur[0], d.cur[1] + 20 / s], 12, '#ff6a2b');
    }
    if ((d.kind === 'room' || d.kind === 'measure' || d.kind === 'calib') && d.a && d.cur) {
      if (d.kind === 'room') {
        const [a, b] = [d.a, d.cur];
        g.fillStyle = 'rgba(255,106,43,0.08)'; g.strokeStyle = '#ff6a2b'; g.lineWidth = 2 / s;
        g.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
        g.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
        this._drawDim([Math.min(a[0], b[0]), Math.min(a[1], b[1]) - 0.3], [Math.max(a[0], b[0]), Math.min(a[1], b[1]) - 0.3], true);
        this._drawDim([Math.max(a[0], b[0]) + 0.3, Math.min(a[1], b[1])], [Math.max(a[0], b[0]) + 0.3, Math.max(a[1], b[1])], true);
      } else this._drawDim(d.a, d.cur, true, d.kind === 'calib' ? '#7c3aed' : '#c2410c');
    }
    if (d.kind === 'ghost' && d.cur) {
      g.globalAlpha = 0.5; g.save(); g.translate(...d.cur); g.fillStyle = '#fff'; g.strokeStyle = '#ff6a2b';
      g.lineWidth = 1 / s; g.strokeRect(-d.w / 2, -d.d / 2, d.w, d.d); g.restore(); g.globalAlpha = 1;
    }
  }
  _scaleBar(W, H) {
    const g = this.g, s = this.view.s; const m = s > 80 ? 0.5 : s > 30 ? 1 : s > 12 ? 2 : 5;
    const x = 16, y = H - 18;
    g.fillStyle = '#2e2c2a'; g.fillRect(x, y, m * s, 4); g.fillStyle = '#fff'; g.fillRect(x + m * s / 2, y + 1, m * s / 2 - 1, 2);
    g.font = '600 11px Inter, system-ui'; g.fillStyle = '#2e2c2a'; g.textAlign = 'left'; g.fillText(`${m} m`, x + m * s + 6, y + 5);
  }

  // ---------------- hit testing ----------------
  hit(p) {
    const tol = 6 / this.view.s, plan = this.plan;
    const items = [...plan.items].reverse();
    const sel = this.app.selection;
    if (sel?.kind === 'item') { const it = plan.items.find((i) => i.id === sel.id); if (it && dist(this.rotHandle(it), p) < 9 / this.view.s) return { kind: 'rotate', id: it.id }; }
    for (const o of plan.openings) {
      const w = plan.walls.find((x) => x.id === o.wall); if (!w) continue;
      const c = pathClosest(wallPath(w), p);
      if (c.d < w.t / 2 + tol && Math.abs(c.s - o.pos) < o.w / 2) return { kind: 'opening', id: o.id };
    }
    // small/high items above big ones
    const lights = items.filter((i) => BY_TYPE[i.type]?.cat === 'Lighting');
    for (const it of [...lights, ...items.filter((i) => !lights.includes(i) && i.type !== 'rug'), ...items.filter((i) => i.type === 'rug')]) if (pointInItem(it, p, tol * 0.5)) return { kind: 'item', id: it.id };
    for (const w of plan.walls) { const c = pathClosest(wallPath(w), p); if (c.d < w.t / 2 + tol) return { kind: 'wall', id: w.id, s: c.s }; }
    for (const d of plan.dims || []) { const L = dist(d.a, d.b); if (L > 0 && distToSeg(p, d.a, d.b) < tol) return { kind: 'dim', d }; }
    for (const r of [...plan.rooms].reverse()) if (pointInPoly(p, r.poly)) return { kind: 'room', id: r.id };
    return null;
  }

  // ---------------- input ----------------
  _bind() {
    const cv = this.cv;
    let drag = null;
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [sx, sy] = this.evPt(e), before = this.toWorld(sx, sy);
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      this.view.s = Math.max(4, Math.min(600, this.view.s * f));
      this.view.ox = sx - before[0] * this.view.s; this.view.oy = sy - before[1] * this.view.s; this.draw();
    }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch {}
      const sp = this.evPt(e), p = this.toWorld(...sp);
      if (e.button === 1 || e.button === 2 || this.spaceDown) { drag = { kind: 'pan', sp, ox: this.view.ox, oy: this.view.oy }; return; }
      const tool = this.tool;
      if (tool === 'select') {
        const h = this.hit(p);
        if (h?.kind === 'rotate') { drag = { kind: 'rotate', id: h.id }; return; }
        if (h?.kind === 'item') {
          this.app.select(h);
          const it = this.app.getItem(h.id);
          if (e.altKey) { const c = this.app.duplicate(it, false); drag = { kind: 'item', id: c.id, off: [c.x - p[0], c.z - p[1]] }; }
          else if (!this.app.isLocked(h.id)) drag = { kind: 'item', id: h.id, off: [it.x - p[0], it.z - p[1]] };
          return;
        }
        if (h?.kind === 'opening') { this.app.select(h); drag = { kind: 'opening', id: h.id }; return; }
        if (h?.kind === 'wall') {
          this.app.select(h);
          const w = this.plan.walls.find((x) => x.id === h.id);
          const end = dist(w.a, p) < 0.35 ? 'a' : dist(w.b, p) < 0.35 ? 'b' : null;
          drag = end ? { kind: 'wallEnd', id: w.id, end, orig: [...w[end]] } : { kind: 'wallMove', id: w.id, start: p, a: [...w.a], b: [...w.b] };
          return;
        }
        if (h) { this.app.select(h); drag = { kind: 'pan', sp, ox: this.view.ox, oy: this.view.oy, clickSelect: true }; return; }
        this.app.select(null); drag = { kind: 'pan', sp, ox: this.view.ox, oy: this.view.oy };
        return;
      }
      if (tool === 'wall') {
        const q = this.snapPt(p, e);
        if (!this.draft) this.draft = { kind: 'wall', pts: [q], cur: q, typed: '' };
        else { this._commitWallSeg(this.draft.cur); }
        this.draw(); return;
      }
      if (tool === 'room' || tool === 'measure' || tool === 'calib') { const q = tool === 'calib' ? p : this.snapPt(p, e); this.draft = { kind: tool, a: q, cur: q }; drag = { kind: 'draft' }; return; }
      if (tool === 'door' || tool === 'window' || tool === 'slide') {
        const h = this.hit(p);
        const wid = h?.kind === 'wall' ? h.id : null;
        if (wid) {
          const w = this.plan.walls.find((x) => x.id === wid), L = wallPath(w).len;
          const def = { door: { w: 0.9, h: 2.1, sill: 0 }, window: { w: 1.4, h: 1.4, sill: 0.9 }, slide: { w: 2.4, h: 2.3, sill: 0 } }[tool];
          const o = { id: uid('o'), wall: wid, kind: tool, pos: Math.max(def.w / 2, Math.min(L - def.w / 2, round(h.s, 0.01))), ...def };
          this.plan.openings.push(o); this.app.select({ kind: 'opening', id: o.id }); this.app.commit();
        } else this.app.toast('Click on a wall to place it');
        return;
      }
      if (tool === 'walk') { drag = { kind: 'walk', a: p }; return; }
      if (tool === 'place' && this.placing) {
        const q = [round(p[0], 0.01), round(p[1], 0.01)];
        const it = this.app.addItem(this.placing, q[0], q[1]);
        if (!e.shiftKey) { this.app.setTool('select'); }
        this.app.select({ kind: 'item', id: it.id });
        return;
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const sp = this.evPt(e), p = this.toWorld(...sp);
      this.mouse = p;
      if (!drag) {
        if (this.tool === 'select') {
          const h = this.hit(p); const k = h ? h.kind + (h.id || '') : '';
          cv.style.cursor = h?.kind === 'item' || h?.kind === 'opening' ? 'move' : h?.kind === 'rotate' ? 'grab' : h?.kind === 'wall' ? 'pointer' : 'default';
          if (k !== this._hk) { this._hk = k; this.hover = h; this.draw(); }
        } else cv.style.cursor = 'crosshair';
        if (this.draft?.kind === 'wall') {
          let q = this.snapPt(p, e);
          const last = this.draft.pts[this.draft.pts.length - 1];
          if (!e.shiftKey) { // angle snap 15°
            const L = dist(last, q), a = Math.round(Math.atan2(q[1] - last[1], q[0] - last[0]) / (Math.PI / 12)) * (Math.PI / 12);
            q = [round(last[0] + Math.cos(a) * L, 0.01), round(last[1] + Math.sin(a) * L, 0.01)];
          }
          this.draft.cur = q; this.draft.typed = ''; this.draw();
        }
        if (this.tool === 'place' && this.placing) { const def = BY_TYPE[this.placing]; this.draft = { kind: 'ghost', cur: p, w: def.w, d: def.d }; this.draw(); }
        return;
      }
      if (drag.kind === 'pan') { this.view.ox = drag.ox + sp[0] - drag.sp[0]; this.view.oy = drag.oy + sp[1] - drag.sp[1]; this.draw(); return; }
      if (drag.kind === 'item') {
        const it = this.app.getItem(drag.id);
        let x = p[0] + drag.off[0], z = p[1] + drag.off[1];
        if (!e.altKey) { x = round(x, 0.01); z = round(z, 0.01); }
        it.x = x; it.z = z; drag.moved = true; this.app.change(); return;
      }
      if (drag.kind === 'rotate') {
        const it = this.app.getItem(drag.id);
        let a = Math.atan2(-(p[0] - it.x), p[1] - it.z) * 180 / Math.PI;
        if (!e.altKey) a = Math.round(a / 15) * 15;
        it.rot = ((a % 360) + 360) % 360; drag.moved = true; this.app.change(); return;
      }
      if (drag.kind === 'opening') {
        const o = this.plan.openings.find((x) => x.id === drag.id), w = this.plan.walls.find((x) => x.id === o.wall);
        const path = wallPath(w), c = pathClosest(path, p);
        o.pos = Math.max(o.w / 2, Math.min(path.len - o.w / 2, round(c.s, 0.01))); drag.moved = true; this.app.change(); return;
      }
      if (drag.kind === 'wallEnd') {
        const w = this.plan.walls.find((x) => x.id === drag.id), q = this.snapPt(p, e);
        // move connected endpoints too
        for (const o of this.plan.walls) for (const k of ['a', 'b']) if (o !== w && dist(o[k], drag.orig) < 1e-3) o[k] = [...q];
        w[drag.end] = q; drag.orig = [...q]; drag.moved = true; this.app.change(); return;
      }
      if (drag.kind === 'wallMove') {
        const w = this.plan.walls.find((x) => x.id === drag.id);
        let dx = p[0] - drag.start[0], dz = p[1] - drag.start[1];
        if (!e.altKey) { dx = round(dx, 0.05); dz = round(dz, 0.05); }
        if (Math.hypot(dx, dz) < 1e-6 && !drag.moved) return;
        // move perpendicular only (keeps connected walls attached)
        const L = dist(drag.a, drag.b), nx = (drag.b[1] - drag.a[1]) / L, nz = -(drag.b[0] - drag.a[0]) / L, k = dx * nx + dz * nz;
        const na = [round(drag.a[0] + nx * k, 0.005), round(drag.a[1] + nz * k, 0.005)], nb = [round(drag.b[0] + nx * k, 0.005), round(drag.b[1] + nz * k, 0.005)];
        for (const o of this.plan.walls) if (o !== w) for (const kk of ['a', 'b']) { if (dist(o[kk], w.a) < 1e-3) o[kk] = [...na]; else if (dist(o[kk], w.b) < 1e-3) o[kk] = [...nb]; }
        w.a = na; w.b = nb; drag.moved = true; this.app.change(); return;
      }
      if (drag.kind === 'draft') { this.draft.cur = this.tool === 'calib' ? p : this.snapPt(p, e); this.draw(); return; }
      if (drag.kind === 'walk') { drag.b = p; this.draw(); return; }
    });
    const up = (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.moved) this.app.commit();
      if (d.kind === 'draft') {
        const { a, cur } = this.draft;
        if (this.tool === 'room' && Math.abs(cur[0] - a[0]) > 0.3 && Math.abs(cur[1] - a[1]) > 0.3) this.app.addRoomRect(Math.min(a[0], cur[0]), Math.min(a[1], cur[1]), Math.abs(cur[0] - a[0]), Math.abs(cur[1] - a[1]));
        if (this.tool === 'measure' && dist(a, cur) > 0.05) { this.plan.dims.push({ a, b: cur }); this.app.commit(); }
        if (this.tool === 'calib' && dist(a, cur) > 0.05) this.app.calibrate(a, cur);
        this.draft = null; this.draw();
      }
      if (d.kind === 'walk') { const b = d.b || [d.a[0], d.a[1] + 1]; this.app.walkFrom(d.a[0], d.a[1], Math.atan2(-(b[0] - d.a[0]), -(b[1] - d.a[1]))); }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('dblclick', (e) => { if (this.tool === 'wall') this.finishWall(); });
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select')) return;
      if (e.code === 'Space') this.spaceDown = true;
      if (this.draft?.kind === 'wall') {
        if (/^[0-9.]$/.test(e.key)) { this.draft.typed += e.key; this.draw(); e.preventDefault(); return; }
        if (e.key === 'Backspace') { this.draft.typed = this.draft.typed.slice(0, -1); this.draw(); e.preventDefault(); return; }
        if (e.key === 'Enter') {
          if (this.draft.typed) {
            const L = parseFloat(this.draft.typed), last = this.draft.pts[this.draft.pts.length - 1], c = this.draft.cur;
            const l0 = dist(last, c) || 1, dir = l0 > 1e-3 ? [(c[0] - last[0]) / l0, (c[1] - last[1]) / l0] : [1, 0];
            this._commitWallSeg([round(last[0] + dir[0] * L, 0.001), round(last[1] + dir[1] * L, 0.001)]);
            this.draft.typed = ''; this.draw();
          } else this.finishWall();
          e.preventDefault(); return;
        }
      }
      if (e.key === 'Escape') { if (this.draft?.kind === 'wall') this.finishWall(); this.draft = null; if (this.tool !== 'select') this.app.setTool('select'); this.draw(); }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.spaceDown = false; });
  }
  _commitWallSeg(q) {
    const last = this.draft.pts[this.draft.pts.length - 1];
    if (dist(last, q) < 0.05) return;
    this.plan.walls.push({ id: uid('w'), a: [...last], b: [...q], t: this.app.defaultWallT || 0.2 });
    this.draft.pts.push(q); this.draft.cur = q;
    this.app.commit();
    // closing the loop finishes
    if (dist(q, this.draft.pts[0]) < 1e-3 && this.draft.pts.length > 2) this.finishWall();
  }
  finishWall() { this.draft = null; this.draw(); }
}

function offsetEdge(a, b, o) {
  const L = dist(a, b), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
  return [[a[0] + nx * o, a[1] + nz * o], [b[0] + nx * o, b[1] + nz * o]];
}
function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]);
}
