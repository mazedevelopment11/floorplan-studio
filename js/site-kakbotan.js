// "Kak Botan — Sitak" villa site, DESIGNED option 1 (proposal of 13 Dec).
// Every coordinate below was read from the vector PDF: plot drawn at 1:~584 (4.8721 pt per metre,
// checked against the 124.4433 m boundary dimension), rotated 8.78° so the site grid is square.
// x = east (m), z = south (m). Levels are metres relative to ±0.00 = 938.00 (street).
// Drawing dimensions honoured: house wings 18.00 / 16.50 / 7.60 / 8.00, entry 8.00 × 2.97,
// open court 16.80 × 12.20, kitchen 6.20 × 12.20, sitting area 8.00 × 5.00, pool 12.00 × 6.00
// in a 16.80 × 9.20 surround, pool deck 21.15, stair 15.40 × 2.00, padel 20.00 × 10.00,
// gate house 11.60 × 7.10, gardener house 6.00 × 4.00 + 3.00 × 4.00 + 2.00 × 1.60, 32 cars.
import { levelAt } from './geom.js';

const r2 = (v) => Math.round(v * 1000) / 1000;
let n = 0;
const id = (p) => `${p}${++n}`;

// ground profile (also used for the terrain mesh): measured across the retaining wall line
const WALL_A = [-37.33, 31.72], WALL_B = [63.65, 34.37];
const WL = Math.hypot(WALL_B[0] - WALL_A[0], WALL_B[1] - WALL_A[1]);
const DIR = [-(WALL_B[1] - WALL_A[1]) / WL, (WALL_B[0] - WALL_A[0]) / WL];
const TERRAIN = { o: WALL_A, dir: DIR, prof: [[-200, 0], [-66, 0], [-63.5, 0.2], [-62, -0.8], [-38, -0.8], [-0.3, -1.0], [0.35, -9.0], [33, -13.0], [200, -13.0]] };
const ground = (x, z) => levelAt(TERRAIN, x, z);

// inset a closed rectilinear-ish polygon by d (positive = inwards)
function inset(P, d) {
  let A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; }
  const sgn = A > 0 ? 1 : -1, L = P.length, lines = [];
  for (let i = 0; i < L; i++) {
    const a = P[i], b = P[(i + 1) % L], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    const nx = (-dz / l) * sgn, nz = (dx / l) * sgn; // inward
    lines.push({ p: [a[0] + nx * d, a[1] + nz * d], v: [dx, dz] });
  }
  return lines.map((ln, i) => {
    const pr = lines[(i - 1 + L) % L], den = pr.v[0] * ln.v[1] - pr.v[1] * ln.v[0];
    if (Math.abs(den) < 1e-9) return ln.p;
    const t = ((ln.p[0] - pr.p[0]) * ln.v[1] - (ln.p[1] - pr.p[1]) * ln.v[0]) / den;
    return [r2(pr.p[0] + pr.v[0] * t), r2(pr.p[1] + pr.v[1] * t)];
  });
}

export function siteKakBotan() {
  n = 0;
  const walls = [], openings = [], rooms = [], items = [], labels = [], dims = [];
  const room = (name, floor, poly, extra = {}) => { const r = { id: id('r_'), name, floor, poly: poly.map(([x, z]) => [r2(x), r2(z)]), outdoor: true, ...extra }; rooms.push(r); return r; };
  const item = (type, x, z, o = {}) => items.push({ id: id('i_'), type, x: r2(x), z: r2(z), rot: 0, ...o });
  const label = (text, at) => labels.push({ text, at });

  // closed building outline -> walls whose OUTER face sits on the drawn line
  function building(outline, t, base, name, floor, opts = {}) {
    const mid = inset(outline, t / 2), inner = inset(outline, t), ids = [];
    for (let i = 0; i < mid.length; i++) {
      const w = { id: id('w_'), a: mid[i], b: mid[(i + 1) % mid.length], t, base };
      if (opts.h) w.h = opts.h;
      walls.push(w); ids.push(w);
    }
    room(name, floor, inner, { outdoor: false, elev: base, labelAt: opts.labelAt });
    return ids;
  }
  const wlen = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  // spread `count` openings evenly along a wall
  function spread(w, kind, count, ow, oh, sill = 0, extra = {}) {
    const L = wlen(w);
    for (let k = 0; k < count; k++) openings.push({ id: id('o_'), wall: w.id, kind, pos: r2((L * (k + 0.5)) / count), w: ow, h: oh, sill, ...extra });
  }
  // free-standing wall run, split so each piece sits on the ground under it
  function fence(pts, h, t = 0.2, kind = 'retain', maxSeg = 3) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / maxSeg));
      for (let j = 0; j < k; j++) {
        const p = [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k], q = [a[0] + (b[0] - a[0]) * (j + 1) / k, a[1] + (b[1] - a[1]) * (j + 1) / k];
        const g0 = Math.min(ground(...p), ground(...q)), g1 = Math.max(ground(...p), ground(...q));
        walls.push({ id: id('f_'), a: p.map(r2), b: q.map(r2), t, base: r2(g0 - 0.05), h: r2(h + (g1 - g0) + 0.05), kind });
      }
    }
  }

  // ---------------- ground zones ----------------
  room('Street', 'asphalt', [[-21.35, -30.72], [-18.26, -34.5], [-13.81, -36.3], [-0.46, -37.12], [24.34, -37.68], [44.04, -37.92], [47.67, -32.08], [40.69, -31.91], [-0.24, -31.1], [-12.41, -30.37], [-14.58, -29.5], [-16.23, -27.48]], { elev: 0, labelAt: [12, -34.3] });
  room('Upper garden level', 'paving', [[-24.1, -6.7], [-24.73, -4.94], [-27.04, 0.87], [-29.11, 7.1], [-31.66, 14.57], [-33.74, 20.75], [-35.87, 26.85], [-36.8, 30.4], [-37.33, 31.72], [63.64, 34.36], [63.26, 33.26], [59.77, 21.24], [55.13, 7.33], [50.43, -7.19]],
    { slope: { a: [0, -6.7], b: [0, 33], ea: -0.8, eb: -1.0 }, labelAt: [44, 0] });
  room('Parking · 32 cars', 'asphalt', [[-12.41, -30.37], [-0.24, -31.1], [13.25, -31.32], [24.28, -31.46], [40.58, -31.7], [42.18, -29.14], [45.31, -22.26], [47.99, -14.64], [50.43, -7.19], [-24.1, -6.7], [-22.56, -11.05], [-20.41, -16.42], [-18.25, -22.02], [-17.22, -24.94], [-16.07, -27.36], [-14.46, -29.33]],
    { elev: -0.8, skirt: 0.3, labelAt: [30, -18] });
  room('Entrance ramp', 'paving', [[13.4, -31.32], [23.1, -31.46], [23.1, -26.5], [13.4, -26.5]], { slope: { a: [18, -31.4], b: [18, -26.5], ea: 0.2, eb: -0.8 }, labelAt: [18.2, -28.8] });
  // planted islands in the car park
  room('Planting', 'grass', [[-11.1, -22.68], [-9.45, -23.82], [-9.77, -29.38], [-12.13, -29.19], [-15.21, -26.81], [-16.32, -24.5]], { elev: -0.65, skirt: 0.2, noLabel: true });
  room('Planting', 'grass', [[-13.94, -12.25], [-14.44, -13.22], [-19.87, -15.13], [-22.53, -8.06], [-21.59, -6.7], [-13.93, -6.74]], { elev: -0.65, skirt: 0.2, noLabel: true });
  room('Planting', 'grass', [[36.88, -30.64], [39.18, -30.68], [40.48, -29.97], [41.3, -28.67], [43.24, -24.38], [38.27, -22.7], [36.92, -25.13]], { elev: -0.65, skirt: 0.2, noLabel: true });
  room('Planting', 'grass', [[40.83, -12.26], [41.5, -13.2], [46.73, -14.98], [48.85, -8.71], [47.43, -6.72], [40.8, -6.75]], { elev: -0.65, skirt: 0.2, noLabel: true });
  room('Planting', 'grass', [[-1.94, -24.26], [-2.26, -29.76], [0.24, -29.83], [0.31, -23.87]], { elev: -0.65, skirt: 0.2, noLabel: true });

  // gardens either side of the house
  room('West garden', 'grass', [[-23.9, -6.43], [-5.12, -6.43], [-5.12, -2.16], [-13.34, -2.16], [-13.34, 10.68], [-5.11, 10.68], [-5.11, 15.23], [4.0, 15.23], [4.0, 17.7], [3.2, 18.41], [-5.6, 18.2], [-5.56, 16.69], [-17.59, 16.37], [-17.76, 23.09], [-5.73, 23.41], [-5.66, 20.8], [3.12, 21.02], [4.14, 21.74], [3.85, 32.48], [-37.11, 31.42], [-26.75, 0.98]],
    { slope: { a: [0, -6.4], b: [0, 31.5], ea: -0.8, eb: -1.0 }, labelAt: [-22, 12] });
  room('East garden', 'grass', [[36.5, -3.76], [37.51, -4.76], [48.42, -4.71], [49.36, -4.02], [57.86, 21.83], [59.34, 30.94], [58.35, 32.21], [26.41, 31.38], [25.44, 30.35], [25.48, 27.15], [25.71, 19.47], [25.81, 16.21], [26.81, 15.24], [35.51, 15.37], [36.51, 14.37]],
    { slope: { a: [0, -4.7], b: [0, 32.2], ea: -0.8, eb: -1.0 }, labelAt: [44, 14] });

  // house platform: 1.60 m paved band round the house, FFL -0.60
  room('Paved terrace', 'stone', [[-4.81, -6.38], [13.3, -6.38], [13.3, -6.87], [21.34, -6.87], [21.34, -6.38], [34.5, -6.38], [34.5, 13.37], [23.27, 13.37], [23.27, 4.46], [6.42, 4.46], [6.42, 14.89], [-4.81, 14.89]], { elev: -0.6, skirt: 0.25, labelAt: [33.6, 3] });
  room('Kitchen link', 'stone', [[-6.81, -1.86], [-4.81, -1.86], [-4.81, 10.38], [-6.81, 10.38]], { elev: -0.6, skirt: 0.25, noLabel: true });
  room('Open court 16.80 × 12.20', 'grass', [[6.45, 4.46], [23.25, 4.46], [23.25, 16.66], [6.45, 16.66]], { elev: -0.65, labelAt: [14.85, 8.6] });
  // pool deck, -1.00
  room('Pool deck', 'stone', [[4.0, 15.27], [26.81, 15.24], [25.81, 16.21], [25.48, 30.35], [26.41, 31.38], [28.36, 33.44], [3.85, 32.79]], { elev: -1.0, skirt: 0.2, labelAt: [14.85, 31.6] });
  room('Pool surround', 'stone', [[6.45, 16.7], [23.25, 16.7], [23.25, 25.9], [6.45, 25.9]], { elev: -0.98, noLabel: true });
  room('Pool 12.00 × 6.00', 'water', [[8.85, 18.9], [20.85, 18.9], [20.85, 24.9], [8.85, 24.9]], { elev: -0.97, labelAt: [14.85, 21.9] });
  room('Planter', 'grass', [[8.63, 28.21], [21.1, 28.21], [21.1, 30.94], [8.63, 30.94]], { elev: -0.6, skirt: 0.42, noLabel: true });
  // path + sitting area (west)
  room('Garden path', 'stone', [[-5.6, 18.2], [3.2, 18.41], [4.1, 17.7], [4.14, 21.74], [3.12, 21.02], [-5.66, 20.8]], { elev: -0.92, noLabel: true });
  room('Sitting area', 'deck', [[-17.59, 16.37], [-5.56, 16.69], [-5.73, 23.41], [-17.76, 23.09]], { elev: -0.85, skirt: 0.2, labelAt: [-11.6, 16.9] });

  room('Olive orchard', 'soil', [[-37.33, 31.72], [63.64, 34.36], [65.27, 38.91], [67.48, 44.67], [70.39, 53.62], [73.37, 62.85], [75.89, 70.15], [-48.2, 64.12], [-46.84, 59.19], [-44.09, 50.25], [-41.09, 41.68], [-39.04, 35.85]],
    { slope: { o: WALL_A, dir: DIR, prof: [[0.35, -9.0], [33, -13.0]] }, labelAt: [30, 52] });
  // lower level: the long stair 15.40 × 2.00 runs along the retaining wall, -1.00 (east) to -9.00 (west)
  room('Stair 15.40 × 2.00', 'stone', [[13.2, 33.05], [28.6, 33.45], [28.6, 35.45], [13.2, 35.05]], { slope: { a: [28.6, 34.45], b: [13.2, 34.05], ea: -1.0, eb: -9.0 }, steps: 52, labelAt: [20.7, 36.2] });
  room('Landing + path', 'stone', [[10.9, 32.98], [13.2, 33.05], [13.2, 35.6], [12.84, 36.75], [10.77, 38.7], [-2.81, 38.35], [-2.76, 36.34], [8.82, 36.64], [10.9, 34.69]], { slope: { a: [11.8, 36], b: [-2.8, 37.4], ea: -9.0, eb: -9.3 }, skirt: 0.3, noLabel: true });
  room('Padel court 20.00 × 10.00', 'court', [[-24.34, 37.07], [-4.1, 37.61], [-4.37, 47.83], [-24.62, 47.3]], { elev: -9.3, skirt: 1.5, labelAt: [-14.4, 49] });
  room('Gardener yard', 'paving', [[56.8, 57.7], [72.4, 57.7], [72.4, 68.9], [56.8, 68.9]], { elev: -12.6, skirt: 0.8, labelAt: [69.8, 59] });

  // ---------------- buildings ----------------
  // main house (single storey, FFL -0.60): U around the open court, recessed entry 8.00 × 2.97
  const H = building([[-3.21, -4.76], [13.33, -4.76], [13.33, -3.39], [21.33, -3.39], [21.33, -4.76], [32.89, -4.76], [32.89, 11.74], [24.89, 11.74], [24.89, 2.84], [4.79, 2.84], [4.79, 13.24], [-3.21, 13.24]], 0.3, -0.6, 'House', 'marble', { labelAt: [0.8, 4.2] });
  const [hN1, hE1, hEntry, hE2, hN2, hE, hS2, hCE, hCN, hCW, hS1, hW] = H;
  spread(hN1, 'window', 4, 1.8, 1.6, 0.9);
  openings.push({ id: id('o_'), wall: hEntry.id, kind: 'door', pos: r2(wlen(hEntry) / 2), w: 1.6, h: 2.5, sill: 0 });
  openings.push({ id: id('o_'), wall: hEntry.id, kind: 'window', pos: 1.6, w: 2.0, h: 2.5, sill: 0 });
  openings.push({ id: id('o_'), wall: hEntry.id, kind: 'window', pos: r2(wlen(hEntry) - 1.6), w: 2.0, h: 2.5, sill: 0 });
  spread(hN2, 'window', 3, 1.8, 1.6, 0.9);
  spread(hE, 'window', 4, 1.8, 1.6, 0.9);
  spread(hS2, 'slide', 2, 2.6, 2.5);
  spread(hCE, 'slide', 3, 2.2, 2.5);
  spread(hCN, 'slide', 5, 3.0, 2.5);
  spread(hCW, 'slide', 3, 2.6, 2.5);
  spread(hS1, 'slide', 2, 2.6, 2.5);
  spread(hW, 'window', 4, 1.8, 1.6, 0.9);
  // kitchen pavilion 6.20 × 12.20 (inside), west of the house
  const K = building([[-13.34, -2.16], [-6.54, -2.16], [-6.54, 10.64], [-13.34, 10.64]], 0.3, -0.6, 'Kitchen 6.20 × 12.20', 'tile', { labelAt: [-9.9, 4.2] });
  spread(K[1], 'slide', 2, 2.4, 2.4); spread(K[0], 'window', 2, 1.6, 1.4, 1.0); spread(K[2], 'window', 2, 1.6, 1.4, 1.0); spread(K[3], 'window', 3, 1.6, 1.4, 1.0);
  // gate house 11.60 × 7.10 by the entrance, +0.20
  const G = building([[1.22, -30.91], [13.22, -31.19], [13.4, -23.69], [1.4, -23.41]], 0.2, 0.2, 'Gate house 11.60 × 7.10', 'tile', { labelAt: [7.3, -27.3] });
  openings.push({ id: id('o_'), wall: G[1].id, kind: 'door', pos: 2.2, w: 1.0, h: 2.2, sill: 0 });
  spread(G[2], 'window', 3, 1.8, 1.3, 1.0); spread(G[1], 'window', 1, 1.6, 1.3, 1.0);
  // gardener house: 6.00 × 4.00 room, 3.00 × 4.00 room, 2.00 × 1.60 bath
  const gb = -12.6, gw = 0.2;
  const GA = building([[61.0 - gw, 59.4 - gw], [67.0 + gw, 59.4 - gw], [67.0 + gw, 63.4 + gw], [61.0 - gw, 63.4 + gw]], gw, gb, 'Gardener room 6.00 × 4.00', 'tile');
  const GB = building([[57.8 - gw, 59.4 - gw], [60.8 + gw, 59.4 - gw], [60.8 + gw, 63.4 + gw], [57.8 - gw, 63.4 + gw]], gw, gb, 'Room 3.00 × 4.00', 'tile');
  const GC = building([[61.0 - gw, 63.6], [63.0 + gw, 63.6], [63.0 + gw, 65.2 + gw], [61.0 - gw, 65.2 + gw]], gw, gb, 'Bath 2.00 × 1.60', 'tile');
  openings.push({ id: id('o_'), wall: GA[2].id, kind: 'door', pos: 4.2, w: 0.9, h: 2.1, sill: 0 });
  spread(GA[0], 'window', 2, 1.4, 1.2, 1.0); spread(GA[1], 'window', 1, 1.4, 1.2, 1.0);
  openings.push({ id: id('o_'), wall: GB[2].id, kind: 'door', pos: 1.7, w: 0.9, h: 2.1, sill: 0 });
  spread(GB[0], 'window', 1, 1.2, 1.2, 1.0);
  openings.push({ id: id('o_'), wall: GC[3].id, kind: 'door', pos: 1.0, w: 0.8, h: 2.1, sill: 0 });

  // ---------------- site walls ----------------
  // boundary wall 2.0 m (gaps: pedestrian gate and the 9.80 m vehicle entrance)
  fence([[-12.41, -30.37], [-9.18, -30.63]], 2.0);
  fence([[-6.42, -30.76], [-0.24, -31.1], [1.22, -31.12]], 2.0);
  fence([[24.28, -31.46], [40.58, -31.7], [42.18, -29.14], [45.31, -22.26], [47.99, -14.64], [50.43, -7.19], [55.13, 7.33], [59.77, 21.24], [63.26, 33.26], [65.27, 38.91], [67.48, 44.67], [70.39, 53.62], [73.37, 62.85], [75.89, 70.15], [-48.2, 64.12], [-46.84, 59.19], [-44.09, 50.25], [-41.09, 41.68], [-39.04, 35.85], [-36.8, 30.4], [-35.87, 26.85], [-33.74, 20.75], [-31.66, 14.57], [-29.11, 7.1], [-27.04, 0.87], [-24.73, -4.94], [-22.56, -11.05], [-20.41, -16.42], [-18.25, -22.02], [-17.22, -24.94], [-16.07, -27.36], [-14.46, -29.33], [-12.41, -30.37]], 2.0, 0.2, 'retain', 4);
  // retaining wall between the garden level (-1.00) and the orchard (-9.00), glass rail on top,
  // open where the stair starts (east end of the flight)
  const RW = (a, b) => { walls.push({ id: id('rw_'), a, b, t: 0.3, base: -9.4, h: 8.4, kind: 'retain' }); walls.push({ id: id('rl_'), a, b, t: 0.08, base: -1.0, h: 1.05, kind: 'rail' }); };
  const onWall = (x) => [x, r2(WALL_A[1] + (x - WALL_A[0]) * (WALL_B[1] - WALL_A[1]) / (WALL_B[0] - WALL_A[0]) + 0.05)];
  RW([-37.2, onWall(-37.2)[1]], onWall(26.4));
  RW(onWall(28.6), [63.5, onWall(63.5)[1]]);
  // stair side wall: stepped parapet 0.90 m above the treads on the open (south) side
  for (let k = 0; k < 13; k++) {
    const L = 15.4 / 13, x0 = 28.6 - k * L, x1 = x0 - L, z0 = 35.55 - k * 0.032, z1 = z0 - 0.032, top = -1.0 - (8 * 4 * k) / 52;
    walls.push({ id: id('sw_'), a: [r2(x0), r2(z0)], b: [r2(x1), r2(z1)], t: 0.2, base: -9.4, h: r2(top + 0.9 + 9.4), kind: 'retain' });
  }

  // ---------------- planting, cars, furniture ----------------
  const TREES = [[17.11, 11.49], [9.8, 14.17], [-33.71, 58.76], [-38.06, 51.63], [-36.13, 43.62], [-39.0, 37.44], [-28.26, 58.54], [-6.99, 56.25], [7.28, 47.64], [18.81, 60.76], [7.72, 61.47], [2.47, 50.01], [31.77, 43.71], [25.75, 56.22], [24.14, 41.26], [48.52, 39.11], [57.19, 46.81], [50.43, 59.97], [44.15, 64.8], [43.05, 49.68], [40.68, 37.83], [51.87, 51.8], [27.56, 49.6], [16.33, 48.87], [20.99, 46.65], [22.46, 44.76], [32.28, 63.6], [-18.14, 56.97], [-43.46, 59.72], [31.75, 38.02], [6.84, 43.5], [-10.88, 34.22], [-31.77, 36.52], [63.35, 48.34], [59.73, 39.44], [43.69, -10.42], [38.48, -25.61], [-13.07, -26.42], [-20.46, -9.63]];
  for (const [x, z] of TREES) item('tree', x, z, { w: 3.0, d: 3.0, h: 4.0, locked: true });
  // 32 car bays (+ the gardener's car), positions/directions from the drawing
  const CARS = [[35.62, -27.95, 90], [33.12, -27.91, 90], [30.61, -27.87, 90], [28.11, -27.84, 90], [25.6, -27.8, 90], [-0.86, -27.16, 90], [-3.36, -27.01, 90], [-5.86, -26.86, 90], [-8.36, -26.72, 90],
    [-14.08, -22.42, 21], [-14.91, -20.05, 21], [-15.75, -17.69, 21], [-16.58, -15.32, 21], [41.25, -22.39, -21], [42.06, -20.01, -21], [42.86, -17.64, -21], [43.67, -15.26, -21],
    [7.38, -9.69, 90], [4.87, -9.68, 90], [2.37, -9.67, 90], [-0.14, -9.65, 90], [-2.65, -9.64, 90], [-5.15, -9.63, 90], [-7.66, -9.61, 90], [-10.17, -9.6, 90], [-12.67, -9.59, 90],
    [27.03, -9.65, 90], [29.54, -9.64, 90], [32.04, -9.63, 90], [34.55, -9.62, 90], [37.06, -9.61, 90], [39.56, -9.6, 90], [71.32, 67.6, 0]];
  const CARCOL = ['#e9e9e6', '#1d2024', '#8a9099', '#5b6b7a', '#e9e9e6', '#2b2f33', '#a33a2c', '#c9ccd0'];
  CARS.forEach(([x, z, rot], i) => item('car', x, z, { rot, w: 4.45, d: 1.85, h: 1.45, color: CARCOL[i % CARCOL.length] }));
  item('fountain', 18.55, -15.95, { w: 5, d: 5, h: 1.8 });
  for (const [x, z] of [[14.3, -24.5], [22.4, -24.5], [11.2, -12.0], [26.0, -12.0], [-4, -16.5], [36, -16.5]]) item('streetLight', x, z, { w: 0.3, d: 0.3, h: 4 });
  // padel court 20 × 10 (tilted 1.5° like the drawing)
  item('padel', -14.36, 42.45, { rot: 1.5, w: 20, d: 10, h: 4, locked: true });
  // pool deck
  for (const z of [19.6, 21.9, 24.2]) { item('lounger', 5.3, z, { rot: 90, w: 0.7, d: 1.95, h: 0.4, color: '#f2efe9' }); item('lounger', 24.4, z, { rot: -90, w: 0.7, d: 1.95, h: 0.4, color: '#f2efe9' }); }
  item('umbrella', 5.3, 17.8, { w: 2.7, d: 2.7, h: 2.5, color: '#efe6d6' }); item('umbrella', 24.4, 17.8, { w: 2.7, d: 2.7, h: 2.5, color: '#efe6d6' });
  // sitting area 8.00 × 5.00
  item('sofaL', -11.6, 19.2, { rot: 0, w: 3.0, d: 2.0, h: 0.8, color: '#e7dfd2' });
  item('roundCoffee', -11.4, 21.1, { w: 1.0, d: 1.0, h: 0.38 });
  item('armchair', -8.6, 21.0, { rot: -90, w: 0.82, d: 0.85, h: 0.8, color: '#e7dfd2' });
  item('armchair', -14.6, 21.0, { rot: 90, w: 0.82, d: 0.85, h: 0.8, color: '#e7dfd2' });
  item('umbrella', -6.9, 17.6, { w: 2.7, d: 2.7, h: 2.5, color: '#efe6d6' });
  for (const x of [-15.5, -7.5]) item('plant', x, 22.7, { w: 0.6, d: 0.6, h: 1.5 });
  // court + terrace benches, planters on the house terrace
  item('bench', 14.85, 15.6, { rot: 180, w: 1.8, d: 0.5, h: 0.45 });
  item('bench', -2.5, 37.4, { rot: 0, w: 1.8, d: 0.5, h: 0.45 });
  for (const x of [-4.0, 8.0]) item('planter', x, -5.6, { w: 2.0, d: 0.8, h: 0.5 });
  for (const x of [24.0, 31.6]) item('planter', x, -5.6, { w: 2.0, d: 0.8, h: 0.5 });
  // kitchen fit-out (inside 6.20 × 12.20)
  item('kitchenBase', -12.5, 1.4, { rot: 90, w: 2.4, d: 0.6, h: 0.9 });
  item('kitchenSink', -12.5, 3.1, { rot: 90, w: 0.9, d: 0.6, h: 0.9 });
  item('kitchenHob', -12.5, 4.0, { rot: 90, w: 0.9, d: 0.6, h: 0.9 });
  item('kitchenBase', -12.5, 5.3, { rot: 90, w: 1.8, d: 0.6, h: 0.9 });
  item('fridge', -12.5, 6.75, { rot: 90, w: 0.9, d: 0.7, h: 1.85 });
  item('island', -9.8, 3.6, { rot: 90, w: 2.8, d: 1.0, h: 0.9 });
  item('diningTable6', -9.8, 7.8, { rot: 90, w: 2.2, d: 1.0, h: 0.75 });
  for (const dz of [-0.7, 0, 0.7]) { item('chair', -10.55, 7.8 + dz, { rot: 90 }); item('chair', -9.05, 7.8 + dz, { rot: -90 }); }
  item('chair', -9.8, 9.1, { rot: 180 }); item('chair', -9.8, 6.5, { rot: 0 });
  item('linearPendant', -9.8, 7.8, { rot: 90, elev: 2.2, w: 1.6, d: 0.08, h: 0.06 });
  // house living (open plan — no interior partitions are drawn yet)
  item('sofaL', 14.0, -1.0, { rot: 0, w: 3.6, d: 2.2, h: 0.82 });
  item('rug', 14.2, 0.4, { w: 4.0, d: 3.0 });
  item('roundCoffee', 14.2, 0.6, { w: 1.1, d: 1.1, h: 0.38 });
  item('armchair', 11.2, 0.6, { rot: 90 }); item('armchair', 17.4, 0.6, { rot: -90 });
  item('diningTable6', 0.8, 0.5, { rot: 90, w: 2.4, d: 1.0, h: 0.75 });
  for (const dz of [-0.8, 0, 0.8]) { item('chair', 0.05, 0.5 + dz, { rot: 90 }); item('chair', 1.55, 0.5 + dz, { rot: -90 }); }
  item('pendant', 0.8, 0.5, { elev: 2.3 });
  item('bedKing', 28.9, 6.3, { rot: -90 }); item('nightstand', 31.95, 4.75, { rot: -90 }); item('nightstand', 31.95, 7.85, { rot: -90 });
  item('wardrobe', 28.9, -3.95, { rot: 0, w: 3.0 });
  item('bedQueen', -1.8, 9.5, { rot: 90 }); item('nightstand', -2.6, 7.95, { rot: 90 }); item('nightstand', -2.6, 11.05, { rot: 90 });
  item('desk', 3.8, 9.5, { rot: -90 }); item('officeChair', 3.0, 9.5, { rot: 90 });
  // gardener house
  item('bedSingle', 66.3, 61.4, { rot: -90 }); item('wardrobe', 61.8, 59.8, { w: 1.2, d: 0.6, h: 2.2 }); item('diningTable4', 63.6, 62.3, {});
  item('sofa2', 59.3, 59.9, { w: 1.7, d: 0.85 });
  item('toilet', 62.6, 64.75, { rot: -90 }); item('shower', 61.5, 64.7, { w: 0.8, d: 0.8 });
  item('ceilingLight', 64.0, 61.4, { elev: 2.73 });

  // ---------------- levels + key dimensions ----------------
  label('FFL +0.20', [19.6, -30.2]); label('FFL -0.80 · car park', [20.2, -8.6]); label('FFL -0.60 · house', [17.6, -4.6]);
  label('FFL -1.00 · pool', [14.85, 27.2]); label('FFL -9.00', [17.2, 40.6]); label('FFL -9.30 · padel', [-14.4, 36.4]); label('FFL -13.00', [-8.3, 61.0]);
  label('±0.00 = 938.00 (street)', [12, -39.2]); label('R5.00 roundabout', [18.55, -12.6]);
  dims.push({ a: [-5.6, -4.76], b: [-5.6, 13.24] }, { a: [34.0, -4.76], b: [34.0, 11.74] }, { a: [-3.21, 14.2], b: [4.79, 14.2] }, { a: [6.45, 3.9], b: [23.25, 3.9] }, { a: [8.85, 26.5], b: [20.85, 26.5] }, { a: [22.2, 18.9], b: [22.2, 24.9] },
    { a: [-24.36, 49.4], b: [-4.36, 49.4] }, { a: [-26.0, 37.2], b: [-26.0, 47.2] }, { a: [13.2, 31.9], b: [28.6, 31.9] }, { a: [13.25, -33.4], b: [23.05, -33.4] }, { a: [13.33, -7.6], b: [21.33, -7.6] });

  return {
    name: 'Kak Botan — Sitak villa (option 1)', wallHeight: 3.2, style: 'warm',
    walls, openings, rooms, items, labels, dims, terrain: TERRAIN,
    underlay: { src: 'assets/kakbotan-option1.jpg', x: UL.x, z: UL.z, mpp: UL.mpp, opacity: 0.55, visible: false },
    spawn: { x: 18.2, z: -29.5, yaw: Math.PI },
  };
}
// underlay image (the PDF page re-rendered square to the site grid): top-left corner + metres per pixel
const UL = { x: -60, z: -45, mpp: 0.06 };
