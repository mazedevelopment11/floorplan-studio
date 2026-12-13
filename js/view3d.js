// 3D view: dollhouse orbit + first-person walk-through, built 1:1 in metres from the plan.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { BY_TYPE } from './catalog.js';
import { wallPath, pathAt, polyCentroid, polyBounds, polyArea, isAxisRect, segClosest, toLocal, pointInPoly, levelAt } from './geom.js';
import { floorTexture, fabricTex } from './textures.js';

export const STYLES = {
  warm: { name: 'Warm modern', wall: '#efe9e1', wood: '#b98a5e', furnWood: '#9a6a44', fabric: '#cdbfab', accent: '#8a5a3b', lacquer: '#ebe6de', metal: '#2a2a2a', brass: false, stone: '#e9e5de', tile: '#dcd8d1', grout: '#bdb7ae', marble: '#f0ede7', vein: '#a39b8f', carpet: '#cfc6b8', deck: '#a37b58', throw: '#d8ccbb', rug: '#8f7c66', rugInner: '#c7b49b', shade: '#f4e8d2', pot: '#d8ccbc', door: '#e9e3da', frame: '#2b2b2b', ceiling: '#f7f5f1', stair: '#e8e4dd' },
  scandi: { name: 'Scandinavian', wall: '#f6f6f3', wood: '#d6b98f', furnWood: '#cfae80', fabric: '#c9cbc8', accent: '#6e8a8f', lacquer: '#fafaf8', metal: '#3a3a3a', brass: false, stone: '#f3f3f1', tile: '#eceeee', grout: '#cfd3d3', marble: '#f5f5f3', vein: '#b8bcbc', carpet: '#d9d9d4', deck: '#b3916c', throw: '#e3e1db', rug: '#c9c6bd', rugInner: '#e6e3dc', shade: '#ffffff', pot: '#e9e6e0', door: '#ffffff', frame: '#ffffff', ceiling: '#ffffff', stair: '#efe9df' },
  luxe: { name: 'Dark luxe', wall: '#3b3a38', wood: '#5b3b26', furnWood: '#3e2a1d', fabric: '#2f4a3f', accent: '#b08d57', lacquer: '#2b2a29', metal: '#b08d57', brass: true, stone: '#d9d2c5', tile: '#4a4846', grout: '#2c2b2a', marble: '#e8e2d6', vein: '#7a6a55', carpet: '#5b5048', deck: '#5b4030', throw: '#c9b28a', rug: '#6a5844', rugInner: '#8a7660', shade: '#e7cf9c', pot: '#1f1f1f', door: '#2a2827', frame: '#b08d57', ceiling: '#2f2e2c', stair: '#d9d2c5' },
  concrete: { name: 'Industrial', wall: '#c9c6c0', wood: '#8a6a4c', furnWood: '#5e4633', fabric: '#8a7f73', accent: '#b5562e', lacquer: '#d6d3cd', metal: '#1f1f1f', brass: false, stone: '#9e9b95', tile: '#a8a6a1', grout: '#8f8c86', marble: '#c9c6c0', vein: '#8f8c86', carpet: '#7d746a', deck: '#6f5640', throw: '#b9ad9c', rug: '#9b5a3c', rugInner: '#b97958', shade: '#2b2b2b', pot: '#7a7670', door: '#3a3a3a', frame: '#1f1f1f', ceiling: '#bdbab4', stair: '#9e9b95' },
};

export class View3D {
  constructor(el, app) {
    this.el = el; this.app = app;
    this.mode = 'orbit'; this.night = false; this.cutaway = false; this.showLabels = true;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace; r.localClippingEnabled = true;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 1500);
    this.camera.position.set(4, 18, 26);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.47; this.controls.minDistance = 2; this.controls.maxDistance = 450;

    this.hemi = new THREE.HemisphereLight('#ffffff', '#b7a68e', 1.2); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff3e0', 2.4); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.ambient = new THREE.AmbientLight('#ffffff', 0.25); this.scene.add(this.ambient);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#d5d8cf', roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.position.y = -0.03; this.ground.receiveShadow = true; this.scene.add(this.ground);

    this.structure = new THREE.Group(); this.itemsGroup = new THREE.Group(); this.helpers = new THREE.Group();
    this.scene.add(this.structure, this.itemsGroup, this.helpers);
    this.itemObjs = new Map(); this.structKey = ''; this.collide = []; this.floors = [];
    this.clip = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.25)];
    this.matCache = new Map(); this.lampMats = [];

    // walk state
    this.walk = { x: 0, z: 0, yaw: 0, pitch: 0, keys: new Set(), joy: [0, 0], eye: 1.6, target: null };
    this.labelsEl = document.createElement('div'); this.labelsEl.className = 'labels3d'; el.appendChild(this.labelsEl);
    this.selLabel = document.createElement('div'); this.selLabel.className = 'sel3d'; el.appendChild(this.selLabel);
    this._bindInput();
    this._resize(); new ResizeObserver(() => this._resize()).observe(el);
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this._tick());
  }

  // ---------------- materials ----------------
  get style() { return STYLES[this.app.plan.style] || STYLES.warm; }
  mat(key, make) { const k = this.app.plan.style + '|' + key; if (!this.matCache.has(k)) this.matCache.set(k, make()); return this.matCache.get(k); }
  std(color, rough = 0.6, metal = 0, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); }
  itemMats(def, it) {
    const S = this.style;
    const mainDefault = { fabric: S.fabric, wood: S.furnWood, lacquer: S.lacquer, metal: S.metal, ceramic: '#f3f1ec' }[def.main] || S.fabric;
    let color = it.color || (def.type === 'rug' ? S.rug : def.type.startsWith('plant') ? S.pot : mainDefault);
    const main = this.mat('main:' + def.main + color, () => {
      if (def.main === 'fabric') return this.std(color, 0.92, 0, { map: fabricTex('#e6e6e6') });
      if (def.main === 'metal') return this.std(color, 0.35, 0.6);
      if (def.main === 'ceramic') return this.std(color, 0.3, 0);
      if (def.main === 'lacquer') return this.std(color, 0.45, 0);
      return this.std(color, 0.55, 0);
    });
    const metalCol = S.brass ? '#b08d57' : '#1e1e1e';
    const M = {
      main,
      wood: this.mat('wood', () => this.std(S.furnWood, 0.55)),
      metal: this.mat('metal', () => this.std(metalCol, 0.32, 0.85)),
      metalBlack: this.mat('metalBlack', () => this.std(S.brass ? '#b08d57' : '#1b1b1b', 0.4, 0.7)),
      dark: this.mat('dark', () => this.std('#161616', 0.6, 0.1)),
      chrome: this.mat('chrome', () => this.std('#e6e6e6', 0.12, 1)),
      steel: this.mat('steel', () => this.std('#c9cbcc', 0.3, 0.85)),
      stone: this.mat('stone', () => this.std(S.stone, 0.25, 0)),
      linen: this.mat('linen', () => this.std('#f6f4ef', 0.9, 0, { map: fabricTex('#ececec') })),
      throw: this.mat('throw', () => this.std(S.throw, 0.95, 0, { map: fabricTex('#e6e6e6') })),
      accent: this.mat('accent', () => this.std(S.accent, 0.9)),
      glass: this.mat('glass', () => this.std('#cfe3ea', 0.05, 0, { transparent: true, opacity: 0.18, depthWrite: false })),
      mirror: this.mat('mirror', () => this.std('#ffffff', 0.02, 1)),
      screen: this.mat('screen', () => this.std('#0b0d10', 0.15, 0.3)),
      ceramic: this.mat('ceramic', () => this.std('#f7f6f2', 0.25, 0)),
      ceramicAccent: this.mat('ceramicAccent', () => this.std(S.accent, 0.4, 0)),
      leaf: this.mat('leaf', () => this.std('#4e7a3f', 0.75)),
      stem: this.mat('stem', () => this.std('#5c4a33', 0.8)),
      pot: main, soil: this.mat('soil', () => this.std('#3a2c22', 1)),
      white: this.mat('white', () => this.std('#f4f3ef', 0.5)),
      wall: this.mat('wallItem', () => this.std(S.wall, 0.9)),
      stair: this.mat('stair', () => this.std(S.stair, 0.35)),
      stairSide: this.mat('stairSide', () => this.std(S.wall, 0.9)),
      rugInner: this.mat('rugInner' + (it.color || ''), () => this.std(it.color ? new THREE.Color(it.color).offsetHSL(0, -0.05, 0.12) : S.rugInner, 1, 0, { map: fabricTex('#e6e6e6') })),
      hobRing: this.mat('hobRing', () => this.std('#555', 0.4)),
      shadeOut: this.mat('shadeOut', () => this.std(S.shade, 0.8, 0, { side: THREE.DoubleSide })),
      shadeIn: this.mat('shadeIn', () => { const m = this.std(S.shade, 0.8, 0, { side: THREE.DoubleSide, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0 }); this.lampMats.push(m); return m; }),
      bulb: this.mat('bulb', () => { const m = this.std('#fff6e5', 0.3, 0, { emissive: new THREE.Color('#ffe2b0'), emissiveIntensity: 0.2 }); this.lampMats.push(m); return m; }),
    };
    return M;
  }

  // ---------------- sync from plan ----------------
  sync() {
    const p = this.app.plan;
    const key = JSON.stringify([p.walls, p.openings, p.rooms, p.wallHeight, p.style, p.terrain, this.cutaway]);
    if (key !== this.structKey) { this.structKey = key; this._buildStructure(); }
    const seen = new Set();
    for (const it of p.items) {
      seen.add(it.id);
      const def = BY_TYPE[it.type]; if (!def) continue;
      const k = JSON.stringify([it.type, it.w, it.d, it.h, it.color, it.elev, p.style, p.wallHeight]);
      let o = this.itemObjs.get(it.id);
      if (!o || o.userData.key !== k) {
        if (o) { this.itemsGroup.remove(o); disposeTree(o); }
        o = new THREE.Group(); o.userData = { itemId: it.id, key: k };
        def.build(o, { w: it.w, d: it.d, h: it.h }, this.itemMats(def, it), it, { ceiling: p.wallHeight });
        if (def.light) { o.userData.light = def.light; }
        this.itemsGroup.add(o); this.itemObjs.set(it.id, o);
      }
      o.position.set(it.x, (it.elev || 0) + (it.abs ? 0 : this.floorAt(it.x, it.z)), it.z);
      o.rotation.y = -(it.rot || 0) * Math.PI / 180;
    }
    for (const [id, o] of this.itemObjs) if (!seen.has(id)) { this.itemsGroup.remove(o); disposeTree(o); this.itemObjs.delete(id); }
    this._applyLighting();
    this._updateSelection();
    this._buildRoomLabels();
  }

  _buildStructure() {
    const p = this.app.plan, S = this.style, H = p.wallHeight;
    disposeTree(this.structure); this.structure.clear(); this.collide = []; this.floors = [];
    this.lampMats = this.lampMats.filter(() => false); this.matCache.forEach((m, k) => { if (k.includes('shadeIn') || k.includes('bulb')) this.lampMats.push(m); });
    const clip = this.cutaway ? this.clip : null;
    const wallMat = this.std(S.wall, 0.92, 0, { clippingPlanes: clip });
    const frameMat = this.std(S.frame, 0.4, S.frame === '#ffffff' ? 0 : 0.6, { clippingPlanes: clip });
    const doorMat = this.std(S.door, 0.5, 0, { clippingPlanes: clip });
    const glassMat = this.std('#bcd6df', 0.03, 0, { transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: clip });
    const railGlass = this.std('#cfe3ea', 0.05, 0, { transparent: true, opacity: 0.22, depthWrite: false });
    const railTop = this.std('#2a2a2a', 0.4, 0.7);
    const handleMat = this.std('#c9c9c9', 0.2, 1);
    const retainMat = this.std('#b9b4aa', 0.95);
    const wallsById = Object.fromEntries(p.walls.map((w) => [w.id, w]));

    for (const w of p.walls) {
      const path = wallPath(w), wh = w.h ?? H, rail = w.kind === 'rail', base = w.base || 0;
      const ops = p.openings.filter((o) => o.wall === w.id).map((o) => ({ ...o, s0: o.pos - o.w / 2, s1: o.pos + o.w / 2, y0: o.sill || 0, y1: Math.min(wh, (o.sill || 0) + o.h) })).sort((a, b) => a.s0 - b.s0);
      const n = path.pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = path.pts[i], b = path.pts[i + 1], L = path.cum[i + 1] - path.cum[i];
        const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, ang = -Math.atan2(dz, dx);
        const e0 = i === 0 && !path.arc ? w.t / 2 : 0.006, e1 = i === n - 1 && !path.arc ? w.t / 2 : 0.006;
        const start = path.cum[i] - e0, end = path.cum[i + 1] + e1;
        const pieces = []; let cur = start;
        for (const o of ops) {
          if (o.s1 <= start || o.s0 >= end) continue;
          if (o.s0 > cur) pieces.push([cur, o.s0, 0, wh]);
          const oa = Math.max(o.s0, start), ob = Math.min(o.s1, end);
          if (o.y0 > 0) pieces.push([oa, ob, 0, o.y0]);
          if (o.y1 < wh) pieces.push([oa, ob, o.y1, wh]);
          cur = Math.max(cur, ob);
        }
        if (cur < end) pieces.push([cur, end, 0, wh]);
        for (const [sA, sB, yA, yB] of pieces) {
          if (sB - sA < 1e-4 || yB - yA < 1e-4) continue;
          const sc = (sA + sB) / 2 - path.cum[i];
          const cx = a[0] + dx * sc, cz = a[1] + dz * sc;
          if (rail) {
            const g = new THREE.Mesh(new THREE.BoxGeometry(sB - sA, yB - 0.05, 0.02), railGlass); g.position.set(cx, base + (yB - 0.05) / 2, cz); g.rotation.y = ang; this.structure.add(g);
            const tp = new THREE.Mesh(new THREE.BoxGeometry(sB - sA, 0.05, 0.06), railTop); tp.position.set(cx, base + yB - 0.025, cz); tp.rotation.y = ang; this.structure.add(tp);
          } else {
            const m = new THREE.Mesh(new THREE.BoxGeometry(sB - sA, yB - yA, w.t), w.kind === 'retain' ? retainMat : wallMat);
            m.position.set(cx, base + (yA + yB) / 2, cz); m.rotation.y = ang; m.castShadow = m.receiveShadow = true; m.userData.wall = w.id;
            this.structure.add(m);
          }
          if (yA < 0.3) {
            const pa = [a[0] + dx * (sA - path.cum[i]), a[1] + dz * (sA - path.cum[i])], pb = [a[0] + dx * (sB - path.cum[i]), a[1] + dz * (sB - path.cum[i])];
            this.collide.push({ a: pa, b: pb, r: w.t / 2, y0: base + yA, y1: base + yB });
          }
        }
      }
      // fixtures
      for (const o of ops) {
        const at = pathAt(path, o.pos), g = new THREE.Group();
        g.position.set(at.p[0], base, at.p[1]); g.rotation.y = -Math.atan2(at.t[1], at.t[0]);
        const W = o.w, y0 = o.y0, Hh = o.y1 - o.y0, ft = 0.05, fd = Math.min(0.09, w.t * 0.6);
        const box = (bw, bh, bd, m, x, y, z) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); mm.position.set(x, y, z); mm.castShadow = true; g.add(mm); return mm; };
        if (o.kind === 'window' || o.kind === 'slide') {
          box(W, ft, fd, frameMat, 0, y0 + ft / 2, 0); box(W, ft, fd, frameMat, 0, y0 + Hh - ft / 2, 0);
          box(ft, Hh, fd, frameMat, -W / 2 + ft / 2, y0 + Hh / 2, 0); box(ft, Hh, fd, frameMat, W / 2 - ft / 2, y0 + Hh / 2, 0);
          if (o.kind === 'slide') {
            const pw = W / 2 + 0.03;
            for (const s of [-1, 1]) {
              const px = s * (W / 4 - 0.015), pz = s * 0.022;
              box(pw, Hh - 2 * ft, 0.012, glassMat, px, y0 + Hh / 2, pz).castShadow = false;
              box(0.04, Hh - 2 * ft, 0.03, frameMat, px - s * (pw / 2 - 0.02), y0 + Hh / 2, pz);
            }
          } else {
            const panes = W > 1.3 ? 2 : 1;
            for (let k = 1; k < panes; k++) box(0.04, Hh - 2 * ft, fd * 0.8, frameMat, -W / 2 + W * k / panes, y0 + Hh / 2, 0);
            box(W - 2 * ft, Hh - 2 * ft, 0.012, glassMat, 0, y0 + Hh / 2, 0).castShadow = false;
            box(W + 0.06, 0.025, w.t + 0.06, this.mat('sill', () => this.std(S.stone, 0.3)), 0, y0 - 0.012, 0);
          }
        } else if (o.kind === 'door') {
          box(0.05, Hh + 0.05, w.t + 0.02, doorMat, -W / 2 - 0.025, Hh / 2, 0); box(0.05, Hh + 0.05, w.t + 0.02, doorMat, W / 2 + 0.025, Hh / 2, 0);
          box(W + 0.1, 0.05, w.t + 0.02, doorMat, 0, Hh + 0.025, 0);
          const hingeEnd = o.hinge === 'end', sw = o.flip ? 1 : -1;
          const pivot = new THREE.Group(); pivot.position.set(hingeEnd ? W / 2 : -W / 2, 0, sw * (w.t / 2 - 0.02)); g.add(pivot);
          const lw = W - 0.02, leaf = new THREE.Mesh(new THREE.BoxGeometry(lw, Hh - 0.01, 0.04), doorMat);
          leaf.position.set((hingeEnd ? -1 : 1) * lw / 2, (Hh - 0.01) / 2, 0); leaf.castShadow = true; pivot.add(leaf);
          const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), handleMat); hd.rotation.z = Math.PI / 2;
          hd.position.set((hingeEnd ? -1 : 1) * (lw - 0.08), 1.0, 0.04); pivot.add(hd);
          const hd2 = hd.clone(); hd2.position.z = -0.04; pivot.add(hd2);
          pivot.rotation.y = (hingeEnd ? -1 : 1) * sw * -1.25;
        }
        this.structure.add(g);
      }
    }

    // floors + ceilings
    p.rooms.forEach((room, idx) => {
      const shape = new THREE.Shape(room.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      let mat;
      if (room.void) mat = this.std('#2a2a2a', 1);
      else if (room.floor === 'water') mat = this.mat('water', () => this.std('#3fb7d6', 0.05, 0, { transparent: true, opacity: 0.82, emissive: new THREE.Color('#0d5f78'), emissiveIntensity: 0.35 }));
      else {
        const tex = floorTexture(room.floor, S);
        const rough = { marble: 0.25, tile: 0.25, carpet: 1, grass: 1, soil: 1, asphalt: 0.95, paving: 0.8, court: 0.7 }[room.floor] ?? 0.55;
        mat = this.std('#ffffff', rough, 0, { map: tex });
      }
      if (room.steps && room.slope) { this._buildSteps(room, mat); return; }
      const geo = new THREE.ShapeGeometry(shape), pos = geo.attributes.position, lift = idx * 0.003;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = -pos.getY(i);
        pos.setXYZ(i, x, (room.void ? -0.6 : this.roomY(room, x, z) + 0.001) + lift, z);
      }
      geo.computeVertexNormals();
      if (geo.attributes.normal.getY(0) < 0) geo.index && geo.setIndex([...geo.index.array].reverse()), geo.computeVertexNormals();
      const fl = new THREE.Mesh(geo, mat);
      fl.receiveShadow = true; fl.userData.room = room.id;
      if (room.skirt) this._buildSkirt(room, lift);
      this.structure.add(fl); if (!room.void) this.floors.push(fl);
      if (!room.void && !room.outdoor && !room.noCeiling) {
        const cs = new THREE.Shape(room.poly.map(([x, z]) => new THREE.Vector2(x, z)));
        const c = new THREE.Mesh(new THREE.ShapeGeometry(cs), this.std(S.ceiling, 0.95));
        const c0 = room.poly[0];
        c.rotation.x = Math.PI / 2; c.position.y = this.roomY(room, c0[0], c0[1]) + (room.ceiling ?? H); c.userData.ceiling = true; c.receiveShadow = true;
        this.structure.add(c);
      }
    });
    // terrain (sites) or a slab under the apartment so it doesn't float
    if (this.groundSite) { this.scene.remove(this.groundSite); this.groundSite.geometry.dispose(); this.groundSite = null; }
    const b = this.bounds();
    if (p.terrain) {
      const R = Math.max(b.w, b.h) * 3, g = new THREE.PlaneGeometry(R, R, 90, 900), gp = g.attributes.position;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      for (let i = 0; i < gp.count; i++) { const x = gp.getX(i) + cx, z = -gp.getY(i) + cz; gp.setXYZ(i, x, this.terrainAt(x, z) - 0.06, z); }
      g.computeVertexNormals();
      this.groundSite = new THREE.Mesh(g, this.std('#b9b49a', 1)); this.groundSite.receiveShadow = true;
      this.scene.add(this.groundSite); this.ground.visible = false;
    } else {
      this.ground.visible = true;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.6, 0.3, b.h + 0.6), this.std('#bdb8b0', 0.9));
      slab.position.set((b.x0 + b.x1) / 2, -0.17, (b.z0 + b.z1) / 2); slab.receiveShadow = true; this.structure.add(slab);
    }
    this._setCeilings();
    this._placeSun();
  }

  _buildSkirt(room, lift) {
    const pos = [], P = room.poly, m = this.mat('skirt', () => this.std('#a9a49a', 0.95));
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], ya = this.roomY(room, a[0], a[1]) + lift, yb = this.roomY(room, b[0], b[1]) + lift;
      pos.push(a[0], ya, a[1], b[0], yb, b[1], b[0], yb - room.skirt, b[1], a[0], ya, a[1], b[0], yb - room.skirt, b[1], a[0], ya - room.skirt, a[1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); m.side = THREE.DoubleSide; o.receiveShadow = o.castShadow = true; this.structure.add(o);
  }
  _buildSteps(room, mat) {
    // stair flight between slope.a (elev ea) and slope.b (elev eb), `steps` treads, solid underneath
    const { a, b, ea, eb } = room.slope, n = room.steps, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, B0 = polyBounds(room.poly.map(([x, z]) => [(x - a[0]) * -uz + (z - a[1]) * ux, 0]));
    const width = B0.w, off = (B0.x0 + B0.x1) / 2, tr = L / n, lo = Math.min(ea, eb), ang = -Math.atan2(uz, ux);
    const side = this.mat('skirt', () => this.std('#a9a49a', 0.95));
    for (let i = 0; i < n; i++) {
      const y = ea + (eb - ea) * (i + 0.5) / n, top = this._stepQ(room, y), h = top - lo + 0.3;
      const cx = a[0] + ux * tr * (i + 0.5) - uz * off, cz = a[1] + uz * tr * (i + 0.5) + ux * off;
      const m = new THREE.Mesh(new THREE.BoxGeometry(tr + 0.002, h, width), [side, side, mat, side, side, side]);
      m.position.set(cx, top - h / 2, cz); m.rotation.y = ang; m.castShadow = m.receiveShadow = true; m.userData.room = room.id;
      this.structure.add(m); this.floors.push(m);
    }
  }
  // ---- levels: terrain slope, room levels, floor height under a point ----
  terrainAt(x, z) {
    return levelAt(this.app.plan.terrain, x, z);
  }
  roomY(r, x, z) {
    if (r.slope === true) return this.terrainAt(x, z) + (r.elev || 0);
    if (r.slope) { const y = levelAt(r.slope, x, z); return r.steps ? this._stepQ(r, y) : y; }
    return r.elev || 0;
  }
  _stepQ(r, y) { const lo = Math.min(r.slope.ea, r.slope.eb), hi = Math.max(r.slope.ea, r.slope.eb), st = (hi - lo) / r.steps; return lo + Math.min(r.steps, Math.ceil((y - lo) / st - 1e-6)) * st; }
  floorAt(x, z) {
    const rooms = this.app.plan.rooms;
    for (let i = rooms.length - 1; i >= 0; i--) { const r = rooms[i]; if (!r.void && pointInPoly([x, z], r.poly)) return this.roomY(r, x, z); }
    return this.terrainAt(x, z);
  }

  bounds() {
    const pts = [];
    for (const w of this.app.plan.walls) pts.push(...wallPath(w).pts);
    for (const r of this.app.plan.rooms) pts.push(...r.poly);
    if (!pts.length) return { x0: -5, z0: -5, x1: 5, z1: 5, w: 10, h: 10 };
    return polyBounds(pts);
  }
  _placeSun() {
    const b = this.bounds(), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = Math.max(b.w, b.h) * 0.8 + 4;
    this.sun.position.set(cx - R * 0.6, R * 1.2, cz - R * 0.35); this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 0.5; sc.far = R * 4; sc.updateProjectionMatrix();
  }
  _setCeilings() { this.structure.traverse((o) => { if (o.userData.ceiling) o.visible = this.mode === 'walk'; }); }

  _applyLighting() {
    const night = this.night;
    this.sun.visible = !night;
    this.hemi.intensity = night ? 0.12 : 1.15; this.ambient.intensity = night ? 0.05 : 0.25;
    this.scene.environmentIntensity = night ? 0.15 : 0.7;
    this.scene.background = new THREE.Color(night ? '#0e1422' : '#e4ebf0');
    this.ground.material.color.set(night ? '#20242a' : '#d5d8cf');
    for (const m of this.lampMats) m.emissiveIntensity = night ? (m.color.getHex() === 0xfff6e5 ? 3 : 0.9) : 0.15;
    let count = 0;
    for (const o of this.itemObjs.values()) {
      const L = o.userData.light;
      if (o.userData.pl) { o.remove(o.userData.pl); o.userData.pl = null; }
      if (night && L && count < 16) {
        const pl = new THREE.PointLight('#ffd8a8', L.intensity, L.distance, 2);
        pl.position.set(0, o.userData.lightY ?? 0.2, 0); o.add(pl); o.userData.pl = pl; count++;
      }
    }
  }
  setNight(v) { this.night = v; this._applyLighting(); }
  setCutaway(v) { this.cutaway = v; this.structKey = ''; this.sync(); }

  // ---------------- modes ----------------
  frame() {
    const b = this.bounds(), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = Math.max(b.w, b.h);
    this.controls.target.set(cx, 0, cz);
    this.camera.position.set(cx + R * 0.35, R * 1.05, cz + R * 0.9);
    this.controls.update();
  }
  setMode(m) {
    this.mode = m; this.controls.enabled = m === 'orbit';
    this.el.classList.toggle('walking', m === 'walk');
    if (m === 'walk') {
      const sp = this.app.plan.spawn || { x: 0, z: 0, yaw: 0 };
      if (!this.walk.started || this.walk.reset) { Object.assign(this.walk, { x: sp.x, z: sp.z, yaw: sp.yaw || 0, pitch: 0, started: true, reset: false }); }
      this.camera.fov = 70; this.camera.near = 0.05;
    } else { this.camera.fov = 50; this.frame(); }
    this.camera.updateProjectionMatrix();
    this._setCeilings();
    this.app.onWalkerChange?.();
  }
  walkFrom(x, z, yaw) { Object.assign(this.walk, { x, z, yaw: yaw ?? this.walk.yaw, pitch: 0, started: true }); if (this.mode !== 'walk') this.setMode('walk'); }

  // ---------------- input ----------------
  _bindInput() {
    const dom = this.renderer.domElement;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const setNdc = (e) => { const r = dom.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, this.camera); };
    let down = null;
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    dom.addEventListener('pointerdown', (e) => {
      setNdc(e);
      down = { x: e.clientX, y: e.clientY, yaw: this.walk.yaw, pitch: this.walk.pitch, drag: null };
      if (this.mode === 'orbit') {
        const id = this._pickItem(ray);
        if (id && id === this.app.selectedId && !this.app.isLocked(id)) {
          const it = this.app.getItem(id);
          if (ray.ray.intersectPlane(floorPlane, hit)) { down.drag = { id, ox: it.x - hit.x, oz: it.z - hit.z }; this.controls.enabled = false; dom.setPointerCapture(e.pointerId); }
        }
      } else dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (down.drag) {
        setNdc(e);
        if (ray.ray.intersectPlane(floorPlane, hit)) {
          const it = this.app.getItem(down.drag.id);
          it.x = Math.round((hit.x + down.drag.ox) * 100) / 100; it.z = Math.round((hit.z + down.drag.oz) * 100) / 100;
          down.moved = true; this.app.change();
        }
      } else if (this.mode === 'walk') {
        this.walk.yaw = down.yaw - (e.clientX - down.x) * 0.0045;
        this.walk.pitch = Math.max(-1.2, Math.min(1.2, down.pitch - (e.clientY - down.y) * 0.0035));
      }
    });
    const up = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;
      if (down.drag) { this.controls.enabled = this.mode === 'orbit'; if (down.moved) this.app.commit(); }
      else if (!moved) { setNdc(e); const id = this._pickItem(ray); this.app.select(id ? { kind: 'item', id } : null); }
      down = null;
    };
    dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
    dom.addEventListener('dblclick', (e) => {
      setNdc(e);
      const hits = ray.intersectObjects(this.floors, false);
      if (hits.length) {
        const p = hits[0].point;
        if (this.mode === 'walk') this.walk.target = [p.x, p.z];
        else this.walkFrom(p.x, p.z, Math.atan2(-(p.x - this.camera.position.x), -(p.z - this.camera.position.z)));
      }
    });
    dom.addEventListener('wheel', (e) => {
      if (this.mode !== 'walk') return; e.preventDefault();
      this.camera.fov = Math.max(35, Math.min(90, this.camera.fov + e.deltaY * 0.03)); this.camera.updateProjectionMatrix();
    }, { passive: false });
    window.addEventListener('keydown', (e) => { if (e.target.closest('input,textarea,select')) return; this.walk.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', (e) => this.walk.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.walk.keys.clear());
    // virtual joystick
    const joy = document.createElement('div'); joy.className = 'joy'; joy.innerHTML = '<div class="knob"></div>'; this.el.appendChild(joy);
    const knob = joy.firstChild; let jid = null;
    const jmove = (e) => {
      const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
      let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.walk.joy = [x, y]; knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
    };
    joy.addEventListener('pointerdown', (e) => { jid = e.pointerId; joy.setPointerCapture(jid); jmove(e); e.stopPropagation(); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) jmove(e); });
    const jend = () => { jid = null; this.walk.joy = [0, 0]; knob.style.transform = ''; };
    joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  }
  _pickItem(ray) {
    const hits = ray.intersectObjects(this.itemsGroup.children, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.itemId) o = o.parent; if (o) return o.userData.itemId; }
    return null;
  }

  // ---------------- selection overlay ----------------
  _updateSelection() {
    this.helpers.clear();
    const sel = this.app.selection;
    if (sel?.kind !== 'item') { this.selLabel.style.display = 'none'; return; }
    const it = this.app.getItem(sel.id); if (!it) return;
    const g = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(it.w, it.h, it.d)), new THREE.LineBasicMaterial({ color: '#ff6a2b', depthTest: false, transparent: true }));
    g.position.set(it.x, (it.elev || 0) + (it.abs ? 0 : this.floorAt(it.x, it.z)) + it.h / 2, it.z); g.rotation.y = -(it.rot || 0) * Math.PI / 180; g.renderOrder = 10;
    this.helpers.add(g);
    this.selLabel.innerHTML = `<b>${BY_TYPE[it.type]?.name || it.type}</b> ${Math.round(it.w * 100)} × ${Math.round(it.d * 100)} × ${Math.round(it.h * 100)} cm`;
    this.selLabel.style.display = 'block'; this.selItem = it;
  }
  _buildRoomLabels() {
    this.labelsEl.innerHTML = ''; this.roomLabels = [];
    if (!this.showLabels) return;
    for (const r of this.app.plan.rooms) {
      if (r.void || r.noLabel) continue;
      const c = r.labelAt || polyCentroid(r.poly), b = polyBounds(r.poly), A = polyArea(r.poly);
      const el = document.createElement('div'); el.className = 'rl3d';
      el.innerHTML = `<b>${r.name}</b><span>${isAxisRect(r.poly) ? b.w.toFixed(2) + ' × ' + b.h.toFixed(2) + ' m · ' : ''}${A.toFixed(1)} m²</span>`;
      this.labelsEl.appendChild(el); this.roomLabels.push({ el, p: new THREE.Vector3(c[0], this.roomY(r, c[0], c[1]) + 0.05, c[1]) });
    }
  }

  // ---------------- loop ----------------
  _resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  _collides(x, z, feet = 0) {
    const r = 0.22;
    for (const s of this.collide) if ((s.y1 ?? 9) > feet + 0.35 && (s.y0 ?? 0) < feet + 1.8 && segClosest(s.a, s.b, [x, z]).d < s.r + r) return true;
    for (const it of this.app.plan.items) {
      const def = BY_TYPE[it.type];
      if (!def || it.type === 'rug' || it.abs || def.walkable || (it.elev || 0) > 1.2 || it.h < 0.3 || def.cat === 'Lighting' && it.type !== 'floorLamp') continue;
      if (Math.abs(it.x - x) > it.w + it.d || Math.abs(it.z - z) > it.w + it.d) continue;
      const [lx, lz] = toLocal(it, [x, z]);
      const dx = Math.max(0, Math.abs(lx) - it.w / 2), dz = Math.max(0, Math.abs(lz) - it.d / 2);
      if (Math.hypot(dx, dz) < r - 0.05) return true;
    }
    return false;
  }
  _tick() {
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.mode === 'walk') {
      const W = this.walk, k = W.keys;
      let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - W.joy[1];
      let s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + W.joy[0];
      if (k.has('arrowleft')) W.yaw += 1.8 * dt; if (k.has('arrowright')) W.yaw -= 1.8 * dt;
      if (k.has('q')) W.yaw += 1.8 * dt; if (k.has('e')) W.yaw -= 1.8 * dt;
      if (W.target) {
        const dx = W.target[0] - W.x, dz = W.target[1] - W.z, l = Math.hypot(dx, dz);
        if (l < 0.08 || f || s) W.target = null;
        else { const want = Math.atan2(-dx, -dz); let da = want - W.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; W.yaw += da * Math.min(1, dt * 5); f = Math.min(1, l * 1.5) * Math.max(0, Math.cos(da)); }
      }
      const speed = (k.has('shift') ? 2.8 : 1.4) * (this.app.plan.terrain ? 2 : 1) * dt;
      if (f || s) {
        const fx = -Math.sin(W.yaw), fz = -Math.cos(W.yaw), rx = Math.cos(W.yaw), rz = -Math.sin(W.yaw);
        let mx = (fx * f + rx * s) * speed, mz = (fz * f + rz * s) * speed;
        const ft = this.floorAt(W.x, W.z), inside = this._collides(W.x, W.z, ft);
        if (inside || !this._collides(W.x + mx, W.z + mz, ft)) { W.x += mx; W.z += mz; }
        else if (!this._collides(W.x + mx, W.z, ft)) W.x += mx;
        else if (!this._collides(W.x, W.z + mz, ft)) W.z += mz;
        else W.target = null;
        this.app.onWalkerChange?.();
      }
      const feetY = this.floorAt(W.x, W.z);
      W.y = W.y == null || Math.abs(W.y - feetY) > 3 ? feetY : W.y + (feetY - W.y) * Math.min(1, dt * 8);
      this.camera.position.set(W.x, W.y + W.eye, W.z);
      this.camera.rotation.set(W.pitch, W.yaw, 0, 'YXZ');
    } else this.controls.update();

    // overlay labels
    const w = this.el.clientWidth, h = this.el.clientHeight, v = new THREE.Vector3();
    const showRooms = this.showLabels && this.mode === 'orbit';
    for (const L of this.roomLabels || []) {
      v.copy(L.p).project(this.camera);
      const vis = showRooms && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      L.el.style.display = vis ? 'block' : 'none';
      if (vis) L.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%)`;
    }
    if (this.selLabel.style.display === 'block' && this.selItem) {
      const it = this.selItem; v.set(it.x, (it.elev || 0) + (it.abs ? 0 : this.floorAt(it.x, it.z)) + it.h + 0.15, it.z).project(this.camera);
      if (v.z < 1) this.selLabel.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-100%)`;
    }
    this.renderer.render(this.scene, this.camera);
  }
  screenshot() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
}

function disposeTree(o) {
  o.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
}

