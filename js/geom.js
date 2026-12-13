// Geometry helpers. Plan coordinates are metres: x to the right, z downwards (screen),
// which maps 1:1 onto three.js x / z with y up.

export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const round = (v, s = 0.01) => Math.round(v / s) * s;
export const fmtM = (v) => v.toFixed(2) + ' m';
export const fmtCm = (v) => Math.round(v * 100) + '';

// ---- walls -------------------------------------------------------------
// A wall is { a:[x,z], b:[x,z], t, h?, bulge? }. bulge is the sagitta (m) of an arc wall,
// measured along the normal n = (dz,-dx)/L of the chord a->b.
export function arcInfo(w) {
  const [ax, az] = w.a, [bx, bz] = w.b;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  const s = w.bulge, h = L / 2, as = Math.abs(s), sign = Math.sign(s);
  const nx = dz / L, nz = -dx / L;
  const R = (h * h + s * s) / (2 * as);
  const mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const cx = mx - nx * sign * (R - as), cz = mz - nz * sign * (R - as);
  const a0 = Math.atan2(az - cz, ax - cx);
  let d = Math.atan2(bz - cz, bx - cx) - a0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  if (as > h) d -= Math.sign(d) * 2 * Math.PI;
  return { cx, cz, R, a0, d };
}

export function wallPath(w) {
  if (!w.bulge || Math.abs(w.bulge) < 1e-3) {
    const L = dist(w.a, w.b);
    return { pts: [w.a, w.b], cum: [0, L], len: L, arc: null };
  }
  const arc = arcInfo(w);
  const n = Math.max(8, Math.ceil(Math.abs(arc.d) * arc.R / 0.18));
  const pts = [], cum = [];
  for (let i = 0; i <= n; i++) {
    const t = arc.a0 + arc.d * (i / n);
    pts.push([arc.cx + Math.cos(t) * arc.R, arc.cz + Math.sin(t) * arc.R]);
    cum.push(i === 0 ? 0 : cum[i - 1] + dist(pts[i - 1], pts[i]));
  }
  return { pts, cum, len: cum[n], arc };
}

// point + unit tangent at arc-length s along a path
export function pathAt(path, s) {
  const { pts, cum } = path;
  s = clamp(s, 0, path.len);
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1] < s) i++;
  const a = pts[i], b = pts[i + 1], seg = cum[i + 1] - cum[i] || 1;
  const t = (s - cum[i]) / seg;
  const tx = (b[0] - a[0]) / seg, tz = (b[1] - a[1]) / seg;
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], t: [tx, tz], n: [tz, -tx] };
}

// closest point on a path: returns { s, d, p }
export function pathClosest(path, q) {
  let best = { s: 0, d: Infinity, p: path.pts[0] };
  for (let i = 0; i < path.pts.length - 1; i++) {
    const a = path.pts[i], b = path.pts[i + 1];
    const r = segClosest(a, b, q);
    if (r.d < best.d) best = { s: path.cum[i] + r.t * (path.cum[i + 1] - path.cum[i]), d: r.d, p: r.p };
  }
  return best;
}

export function segClosest(a, b, q) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1e-9;
  const t = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2, 0, 1);
  const p = [a[0] + dx * t, a[1] + dz * t];
  return { t, p, d: dist(p, q) };
}

// offset polyline outline of a wall (for 2D fill). Ends extended by t/2 on straight walls so corners close.
export function wallOutline(w, path = wallPath(w)) {
  const h = w.t / 2, pts = path.pts.slice();
  if (!path.arc) {
    const [tx, tz] = [(pts[1][0] - pts[0][0]) / path.len, (pts[1][1] - pts[0][1]) / path.len];
    pts[0] = [pts[0][0] - tx * h, pts[0][1] - tz * h];
    pts[1] = [pts[1][0] + tx * h, pts[1][1] + tz * h];
  }
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = dz / l, nz = -dx / l;
    L.push([pts[i][0] + nx * h, pts[i][1] + nz * h]);
    R.push([pts[i][0] - nx * h, pts[i][1] - nz * h]);
  }
  return L.concat(R.reverse());
}

// ---- polygons ----------------------------------------------------------
export function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}
export function polyCentroid(p) {
  let x = 0, z = 0, a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length];
    const f = x1 * z2 - x2 * z1;
    a += f; x += (x1 + x2) * f; z += (z1 + z2) * f;
  }
  if (Math.abs(a) < 1e-9) return p[0];
  return [x / (3 * a), z / (3 * a)];
}
export function polyBounds(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1, w: x1 - x0, h: z1 - z0 };
}
export function pointInPoly(q, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > q[1]) !== (zj > q[1]) && q[0] < ((xj - xi) * (q[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function isAxisRect(p) {
  if (p.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4];
    if (Math.abs(a[0] - b[0]) > 1e-3 && Math.abs(a[1] - b[1]) > 1e-3) return false;
  }
  return true;
}
export function arcPoints(cx, cz, r, a0, a1, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (a1 - a0) * (i / n);
    out.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]);
  }
  return out;
}

// ---- furniture footprint ----------------------------------------------
export function itemCorners(it) {
  const th = (it.rot || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const hw = it.w / 2, hd = it.d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [it.x + x * c - z * s, it.z + x * s + z * c]);
}
export function toLocal(it, q) {
  const th = -(it.rot || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const x = q[0] - it.x, z = q[1] - it.z;
  return [x * c - z * s, x * s + z * c];
}
export function pointInItem(it, q, pad = 0) {
  const [x, z] = toLocal(it, q);
  return Math.abs(x) <= it.w / 2 + pad && Math.abs(z) <= it.d / 2 + pad;
}

// ray (origin o, unit dir r) vs segment a-b -> distance or Infinity
export function raySeg(o, r, a, b) {
  const sx = b[0] - a[0], sz = b[1] - a[1];
  const den = r[0] * sz - r[1] * sx;
  if (Math.abs(den) < 1e-9) return Infinity;
  const ax = a[0] - o[0], az = a[1] - o[1];
  const t = (ax * sz - az * sx) / den;
  const u = (ax * r[1] - az * r[0]) / den;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}

// Ground level along a slope. Either {a,b,ea,eb} (linear between two points, clamped)
// or {o,dir,prof:[[s,elev],...]} (piecewise profile along a direction from an origin).
export function levelAt(t, x, z) {
  if (!t) return 0;
  if (t.prof) {
    const s = (x - t.o[0]) * t.dir[0] + (z - t.o[1]) * t.dir[1], P = t.prof;
    if (s <= P[0][0]) return P[0][1];
    for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const k = (s - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k; }
    return P[P.length - 1][1];
  }
  const dx = t.b[0] - t.a[0], dz = t.b[1] - t.a[1], L2 = dx * dx + dz * dz || 1;
  const k = Math.max(0, Math.min(1, ((x - t.a[0]) * dx + (z - t.a[1]) * dz) / L2));
  return t.ea + (t.eb - t.ea) * k;
}
