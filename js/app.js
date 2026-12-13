import { CATALOG, BY_TYPE, CATEGORIES, drawGlyph } from './catalog.js';
import { Plan2D } from './plan2d.js';
import { View3D, STYLES } from './view3d.js';
import { samplePlan } from './sample.js';
import { siteKakBotan } from './site-kakbotan.js';
import { uid, wallPath, polyArea, polyBounds, isAxisRect, dist, round } from './geom.js';

const KEY = 'floorplan-studio:v1';
const $ = (s) => document.querySelector(s);

class App {
  constructor() {
    const want = new URLSearchParams(location.search).get('plan');
    this.plan = want === 'kakbotan' ? this.normalize(siteKakBotan()) : want === 'sample' ? this.normalize(samplePlan()) : this.load() || this.normalize(siteKakBotan());
    this.selection = null; this.undo = []; this.redo = []; this.defaultWallT = 0.2;
    this.lastSnap = JSON.stringify(this.plan);
    this.p2 = new Plan2D($('#plan'), this);
    this.v3 = new View3D($('#pane3d'), this);
    this.buildCatalog(); this.bindUI();
    this.sync(); this.p2.fit(); this.v3.frame();
    this.renderProps();
    window.__fs = this; // dev/inspection handle
  }

  // ---------- model ----------
  normalize(p) {
    p.walls ||= []; p.openings ||= []; p.rooms ||= []; p.items ||= []; p.dims ||= []; p.labels ||= [];
    p.wallHeight ||= 2.8; p.style ||= 'warm'; p.name ||= 'Untitled plan';
    for (const w of p.walls) { w.id ||= uid('w'); w.t ||= 0.2; }
    for (const o of p.openings) o.id ||= uid('o');
    for (const r of p.rooms) { r.id ||= uid('r'); r.floor ||= 'wood'; }
    for (const it of p.items) {
      const def = BY_TYPE[it.type] || {};
      it.id ||= uid('i'); it.w ??= def.w; it.d ??= def.d; it.h ??= def.h; it.rot ??= 0;
      if (it.elev == null && def.elev != null) it.elev = def.type === 'ceilingLight' ? p.wallHeight - def.h : def.elev;
    }
    return p;
  }
  load() { try { const s = localStorage.getItem(KEY); return s ? this.normalize(JSON.parse(s)) : null; } catch { return null; } }
  save() {
    clearTimeout(this._st);
    this._st = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(this.plan)); }
      catch { const u = this.plan.underlay; if (u?.src?.startsWith('data:')) { const c = { ...this.plan, underlay: { ...u, src: null } }; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {} this.toast('Saved (plan image too big to keep in the browser — use Save file)'); } }
    }, 300);
  }
  getItem(id) { return this.plan.items.find((i) => i.id === id); }
  isLocked(id) { return !!this.getItem(id)?.locked; }
  change() { this.sync(); if (this.selection) this.refreshPropsValues(); }
  commit() {
    const snap = JSON.stringify(this.plan);
    if (snap !== this.lastSnap) { this.undo.push(this.lastSnap); if (this.undo.length > 120) this.undo.shift(); this.redo = []; this.lastSnap = snap; this.save(); }
    this.sync(); this.renderProps();
  }
  restore(snap) { this.plan = this.normalize(JSON.parse(snap)); this.lastSnap = snap; if (this.selection && !this.selValid()) this.selection = null; this.sync(); this.renderProps(); this.save(); }
  doUndo() { if (!this.undo.length) return; this.redo.push(this.lastSnap); this.restore(this.undo.pop()); }
  doRedo() { if (!this.redo.length) return; this.undo.push(this.lastSnap); this.restore(this.redo.pop()); }
  setPlan(p, msg) { this.undo.push(this.lastSnap); this.plan = this.normalize(p); this.lastSnap = JSON.stringify(this.plan); this.selection = null; this.v3.walk.reset = true; this.sync(); this.p2.fit(); this.v3.frame(); this.renderProps(); this.save(); if (msg) this.toast(msg); }
  sync() { this.p2.draw(); this.v3.sync(); $('#planName').value = this.plan.name; this.syncUnderlayBar(); }
  selValid() {
    const s = this.selection; if (!s) return false;
    if (s.kind === 'item') return !!this.getItem(s.id);
    if (s.kind === 'wall') return this.plan.walls.some((w) => w.id === s.id);
    if (s.kind === 'opening') return this.plan.openings.some((w) => w.id === s.id);
    if (s.kind === 'room') return this.plan.rooms.some((w) => w.id === s.id);
    if (s.kind === 'dim') return this.plan.dims.includes(s.d);
    return false;
  }
  select(s) { this.selection = s; this.p2.draw(); this.v3._updateSelection(); this.renderProps(); }
  addItem(type, x, z) {
    const def = BY_TYPE[type];
    const it = { id: uid('i'), type, x, z, rot: 0, w: def.w, d: def.d, h: def.h };
    if (def.elev != null) it.elev = type === 'ceilingLight' ? this.plan.wallHeight - def.h : def.elev;
    if (type === 'column' || type === 'stairs') it.h = this.plan.wallHeight;
    this.plan.items.push(it); this.commit(); return it;
  }
  duplicate(it, commit = true) {
    const c = { ...JSON.parse(JSON.stringify(it)), id: uid('i'), x: round(it.x + 0.3), z: round(it.z + 0.3) };
    this.plan.items.push(c); if (commit) { this.commit(); this.select({ kind: 'item', id: c.id }); } return c;
  }
  deleteSelection() {
    const s = this.selection; if (!s) return;
    const p = this.plan;
    if (s.kind === 'item') p.items = p.items.filter((i) => i.id !== s.id);
    if (s.kind === 'opening') p.openings = p.openings.filter((o) => o.id !== s.id);
    if (s.kind === 'wall') { p.walls = p.walls.filter((w) => w.id !== s.id); p.openings = p.openings.filter((o) => o.wall !== s.id); }
    if (s.kind === 'room') p.rooms = p.rooms.filter((r) => r.id !== s.id);
    if (s.kind === 'dim') p.dims = p.dims.filter((d) => d !== s.d);
    this.selection = null; this.commit();
  }
  addRoomRect(x, z, w, h, name) {
    const t = this.defaultWallT, p = this.plan, o = t / 2;
    const A = [x - o, z - o], B = [x + w + o, z - o], C = [x + w + o, z + h + o], D = [x - o, z + h + o];
    const has = (a, b) => p.walls.some((q) => (dist(q.a, a) < 0.02 && dist(q.b, b) < 0.02) || (dist(q.a, b) < 0.02 && dist(q.b, a) < 0.02));
    for (const [a, b] of [[A, B], [B, C], [C, D], [D, A]]) if (!has(a, b)) p.walls.push({ id: uid('w'), a, b, t });
    const r = { id: uid('r'), name: name || 'Room ' + (p.rooms.length + 1), floor: 'wood', poly: [[x, z], [x + w, z], [x + w, z + h], [x, z + h]].map(([a, b]) => [round(a, 0.001), round(b, 0.001)]) };
    p.rooms.push(r); this.commit(); this.select({ kind: 'room', id: r.id });
    return r;
  }
  calibrate(a, b) {
    const measured = dist(a, b);
    this.dialog(`<h3>Set the drawing scale</h3><p>You measured <b>${measured.toFixed(2)} m</b> on the image. Type its real length from the drawing (e.g. the bedroom wall 4.10).</p>
      <div class="fld"><label>Real length</label><div class="unit"><input name="len" type="number" step="0.01" value="${measured.toFixed(2)}" autofocus><em>m</em></div></div>`, (f) => {
      const real = parseFloat(f.len.value); if (!(real > 0)) return;
      const u = this.plan.underlay, k = real / measured;
      u.x = a[0] - (a[0] - u.x) * k; u.z = a[1] - (a[1] - u.z) * k; u.mpp *= k;
      this.setTool('select'); this.commit(); this.p2.fit(); this.toast(`Scale set: 1 px = ${(u.mpp * 100).toFixed(2)} cm`);
    });
  }
  walker() { return this.v3?.mode === 'walk' ? this.v3.walk : null; }
  onWalkerChange() { if (!this.p2) return; const now = performance.now(); if (now - (this._wt || 0) > 50) { this._wt = now; this.p2.draw(); } }
  walkFrom(x, z, yaw) {
    if (this.view === '2d') this.setView('split');
    this.v3.walkFrom(x, z, yaw); this.setMode('walk'); this.setTool('select');
  }

  // ---------- UI ----------
  toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('show'), 2600); }
  hint(t) { const el = $('#hint2d'); el.textContent = t || ''; el.classList.toggle('show', !!t); }
  dialog(html, onOk, okLabel = 'OK') {
    const d = $('#dlg'), f = $('#dlgForm');
    f.innerHTML = html + `<div class="row"><button value="cancel" formnovalidate>Cancel</button><button value="ok" class="primary">${okLabel}</button></div>`;
    d.onclose = () => { if (d.returnValue === 'ok') onOk(f.elements); };
    d.returnValue = ''; d.showModal();
  }
  setTool(t) {
    this.p2.tool = t; this.p2.draft = null;
    if (t !== 'place') { this.p2.placing = null; document.querySelectorAll('.cat-item.on').forEach((e) => e.classList.remove('on')); }
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    const hints = {
      wall: 'Click to start, click for each corner · type a length (e.g. 4.10) + Enter · Shift = free angle · Esc / double-click to finish',
      room: 'Drag a rectangle — the size shown is the inside size of the room',
      door: 'Click on a wall to add a door (90 cm)', window: 'Click on a wall to add a window (140 cm)', slide: 'Click on a wall to add a sliding glass door',
      measure: 'Drag between two points to add a dimension', calib: 'Drag along a dimension you know on the image (e.g. a 4.10 m wall)',
      walk: 'Click where to stand · drag to choose the direction you look', place: 'Click on the plan to place it · Shift-click to place several · Esc to cancel',
    };
    this.hint(hints[t]); this.p2.draw();
  }
  setView(v) {
    this.view = v; const st = $('#stage'); st.classList.remove('split', 'v2d', 'v3d'); st.classList.add(v === 'split' ? 'split' : v === '2d' ? 'v2d' : 'v3d');
    document.querySelectorAll('#viewSeg button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    requestAnimationFrame(() => { this.p2.resize(); });
  }
  setMode(m) {
    this.v3.setMode(m); document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m)); this.p2.draw();
  }
  syncUnderlayBar() {
    const u = this.plan.underlay; $('#underlayBar').classList.toggle('hide', !u?.src);
    if (u?.src) { $('#ulShow').checked = !!u.visible; $('#ulOpacity').value = u.opacity ?? 0.5; }
  }

  buildCatalog() {
    const host = $('#catalog');
    const render = (q = '') => {
      host.innerHTML = ''; q = q.toLowerCase();
      for (const cat of CATEGORIES) {
        const list = CATALOG.filter((c) => c.cat === cat && (!q || c.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q)));
        if (!list.length) continue;
        const h = document.createElement('h4'); h.textContent = cat; host.appendChild(h);
        for (const def of list) {
          const el = document.createElement('div'); el.className = 'cat-item'; el.draggable = true; el.dataset.type = def.type;
          el.innerHTML = `<canvas width="68" height="68"></canvas><div><b>${def.name}</b><span>${Math.round(def.w * 100)} × ${Math.round(def.d * 100)} × ${Math.round(def.h * 100)} cm</span></div>`;
          host.appendChild(el);
          const cv = el.querySelector('canvas'), g = cv.getContext('2d'), sc = 56 / Math.max(def.w, def.d);
          g.translate(34, 34); g.scale(sc, sc); g.fillStyle = '#fff'; g.strokeStyle = '#5a5650';
          drawGlyph(g, { w: def.w, d: def.d }, def, sc);
          el.addEventListener('click', () => {
            if (this.view === '3d') { const c = this.v3.controls.target; const it = this.addItem(def.type, round(c.x), round(c.z)); this.select({ kind: 'item', id: it.id }); return; }
            this.setTool('place'); this.p2.placing = def.type; el.classList.add('on');
          });
          el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-item', def.type); e.dataTransfer.effectAllowed = 'copy'; });
        }
      }
    };
    render(); $('#catSearch').addEventListener('input', (e) => render(e.target.value));
    const cv = $('#plan');
    cv.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    cv.addEventListener('drop', (e) => {
      e.preventDefault(); const type = e.dataTransfer.getData('text/x-item'); if (!BY_TYPE[type]) return;
      const p = this.p2.toWorld(...this.p2.evPt(e)); const it = this.addItem(type, round(p[0]), round(p[1])); this.select({ kind: 'item', id: it.id });
    });
  }

  bindUI() {
    document.querySelectorAll('#tools button').forEach((b) => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    document.querySelectorAll('#viewSeg button').forEach((b) => b.addEventListener('click', () => this.setView(b.dataset.view)));
    document.querySelectorAll('#modeSeg button').forEach((b) => b.addEventListener('click', () => this.setMode(b.dataset.mode)));
    document.querySelectorAll('#lightSeg button').forEach((b) => b.addEventListener('click', () => { this.v3.setNight(b.dataset.light === 'night'); document.querySelectorAll('#lightSeg button').forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#cutBtn').addEventListener('click', (e) => { e.target.classList.toggle('on'); this.v3.setCutaway(e.target.classList.contains('on')); });
    $('#lblBtn').addEventListener('click', (e) => { e.target.classList.toggle('on'); this.v3.showLabels = e.target.classList.contains('on'); this.v3._buildRoomLabels(); });
    const ss = $('#styleSel'); ss.innerHTML = Object.entries(STYLES).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
    ss.value = this.plan.style; ss.addEventListener('change', () => { this.plan.style = ss.value; this.commit(); });
    $('#shotBtn').addEventListener('click', () => { const a = document.createElement('a'); a.href = this.v3.screenshot(); a.download = (this.plan.name || 'plan') + '.png'; a.click(); });
    $('#planName').addEventListener('change', (e) => { this.plan.name = e.target.value; this.commit(); });
    this.setView('split');

    document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => this.act(b.dataset.act)));
    $('#fileImg').addEventListener('change', (e) => this.loadImage(e.target.files[0]));
    $('#fileJson').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { this.setPlan(JSON.parse(await f.text()), 'Plan opened'); } catch { this.toast('That file is not a plan (.json)'); }
      e.target.value = '';
    });
    $('#ulShow').addEventListener('change', (e) => { this.plan.underlay.visible = e.target.checked; this.commit(); });
    $('#ulOpacity').addEventListener('input', (e) => { this.plan.underlay.opacity = +e.target.value; this.plan.underlay.visible = true; this.p2.draw(); });
    $('#ulOpacity').addEventListener('change', () => this.commit());
    $('#ulCalib').addEventListener('click', () => { this.plan.underlay.visible = true; this.setTool('calib'); this.p2.draw(); });
    $('#ulMove').addEventListener('click', () => {
      const u = this.plan.underlay;
      this.dialog(`<h3>Position the plan image</h3><p>Offset of the image's top-left corner, in metres.</p><div class="grid2">
        <div class="fld"><label>X</label><input name="x" type="number" step="0.01" value="${u.x.toFixed(3)}"></div>
        <div class="fld"><label>Z</label><input name="z" type="number" step="0.01" value="${u.z.toFixed(3)}"></div></div>`, (f) => { u.x = +f.x.value; u.z = +f.z.value; this.commit(); });
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select') || $('#dlg').open) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), walking = this.v3.mode === 'walk' && this.view !== '2d';
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? this.doRedo() : this.doUndo(); return; }
      if (mod && k === 'y') { e.preventDefault(); this.doRedo(); return; }
      if (mod && k === 'd') { e.preventDefault(); const it = this.selection?.kind === 'item' && this.getItem(this.selection.id); if (it) this.duplicate(it); return; }
      if ((k === 'delete' || k === 'backspace') && this.selection && !this.p2.draft) { e.preventDefault(); this.deleteSelection(); return; }
      if (walking) return;
      const it = this.selection?.kind === 'item' && this.getItem(this.selection.id);
      if (it && k === 'r') { it.rot = (((it.rot || 0) + (e.shiftKey ? 15 : 90)) % 360); this.commit(); return; }
      if (it && k.startsWith('arrow')) {
        e.preventDefault(); const st = e.shiftKey ? 0.1 : 0.01;
        if (k === 'arrowleft') it.x = round(it.x - st); if (k === 'arrowright') it.x = round(it.x + st);
        if (k === 'arrowup') it.z = round(it.z - st); if (k === 'arrowdown') it.z = round(it.z + st);
        this.change(); clearTimeout(this._nt); this._nt = setTimeout(() => this.commit(), 400); return;
      }
      if (this.p2.draft?.kind === 'wall') return;
      const tk = { v: 'select', w: 'wall', m: 'measure' }[k];
      if (tk && !mod) this.setTool(tk);
    });
  }

  act(a) {
    if (a === 'undo') return this.doUndo();
    if (a === 'redo') return this.doRedo();
    if (a === 'site') return this.setPlan(siteKakBotan(), 'Kak Botan site loaded — option 1, sizes and levels from the 13 Dec proposal');
    if (a === 'sample') return this.setPlan(samplePlan(), 'Sample plan loaded — measurements taken from the stamped drawing');
    if (a === 'image') return $('#fileImg').click();
    if (a === 'import') return $('#fileJson').click();
    if (a === 'export') {
      const blob = new Blob([JSON.stringify(this.plan, null, 1)], { type: 'application/json' });
      const el = document.createElement('a'); el.href = URL.createObjectURL(blob); el.download = (this.plan.name || 'plan').replace(/[^\w\- ]+/g, '') + '.json'; el.click(); return;
    }
    if (a === 'new') {
      this.dialog(`<h3>New plan from a size</h3><p>Inside dimensions of the space. You can add rooms by size after, or draw walls.</p>
        <div class="fld"><label>Name</label><input name="name" value="My apartment"></div>
        <div class="grid2"><div class="fld"><label>Width</label><div class="unit"><input name="w" type="number" step="0.01" value="8.25" required><em>m</em></div></div>
        <div class="fld"><label>Length</label><div class="unit"><input name="l" type="number" step="0.01" value="12.00" required><em>m</em></div></div>
        <div class="fld"><label>Ceiling height</label><div class="unit"><input name="h" type="number" step="0.01" value="2.80"><em>m</em></div></div>
        <div class="fld"><label>Wall thickness</label><div class="unit"><input name="t" type="number" step="1" value="25"><em>cm</em></div></div></div>`, (f) => {
        const w = +f.w.value, l = +f.l.value; if (!(w > 0 && l > 0)) return;
        this.setPlan({ name: f.name.value, wallHeight: +f.h.value || 2.8, style: this.plan.style, walls: [], openings: [], rooms: [], items: [], dims: [], spawn: { x: w / 2, z: l - 1, yaw: 0 } });
        this.defaultWallT = (+f.t.value || 25) / 100;
        this.addRoomRect(0, 0, w, l, 'Space'); this.defaultWallT = 0.12; this.p2.fit(); this.v3.frame();
        this.toast('Shell created — add rooms with “Add room by size” or draw walls');
      }, 'Create');
    }
  }
  loadImage(file) {
    if (!file) return;
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 2200, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const src = c.toDataURL('image/jpeg', 0.85);
      const b = this.plan.walls.length ? polyBounds(this.plan.walls.flatMap((w) => wallPath(w).pts)) : { x0: 0, z0: 0 };
      this.plan.underlay = { src, x: b.x0, z: b.z0, mpp: 12 / c.width, opacity: 0.55, visible: true };
      this.commit(); this.p2.fit(); this.setView(this.view === '3d' ? 'split' : this.view);
      this.setTool('calib');
      this.toast('Now drag along a dimension you can read on the drawing, to set the scale');
      $('#fileImg').value = '';
    };
    img.src = url;
  }

  // ---------- properties panel ----------
  renderProps() {
    const el = $('#props'), s = this.selection, p = this.plan;
    document.body.classList.toggle('nosel', !s);
    const num = (name, label, val, unit, step = 1, extra = '') => `<div class="fld"><label>${label}</label><div class="unit"><input data-k="${name}" type="number" step="${step}" value="${val}" ${extra}><em>${unit}</em></div></div>`;
    if (s?.kind === 'item') {
      const it = this.getItem(s.id), def = BY_TYPE[it.type];
      const sw = ['#cdbfab', '#e9e4dc', '#8a8f86', '#2f4a3f', '#3d4a5c', '#9a6a44', '#5b3b26', '#2a2a2a', '#b5562e', '#f3f1ec'];
      el.innerHTML = `<h3>${def?.name || it.type}</h3><div class="sub">${def?.cat || ''} · real size</div>
        <div class="grid3">${num('w', 'Width', cm(it.w), 'cm')}${num('d', 'Depth', cm(it.d), 'cm')}${num('h', 'Height', cm(it.h), 'cm')}</div>
        <h5>Position</h5>
        <div class="grid3">${num('x', 'X', it.x.toFixed(2), 'm', 0.01)}${num('z', 'Y', it.z.toFixed(2), 'm', 0.01)}${num('rot', 'Turn', Math.round(it.rot || 0), '°', 15)}</div>
        <div class="grid2" style="margin-top:8px">${num('elev', 'Off the floor', cm(it.elev || 0), 'cm')}<div class="fld"><label>Colour</label><input type="color" data-k="color" value="${it.color || '#cdbfab'}"></div></div>
        <div class="swatches">${sw.map((c) => `<button data-sw="${c}" style="background:${c}"></button>`).join('')}<button data-sw="" title="Style default" style="background:linear-gradient(135deg,#fff 45%,#d33 50%,#fff 55%)"></button></div>
        <div class="row"><button data-a="rot">Turn 90°</button><button data-a="dup">Duplicate</button><button data-a="lock">${it.locked ? 'Unlock' : 'Lock'}</button><button data-a="del" class="danger">Delete</button></div>
        <h5>Tips</h5><div class="kbd">Drag to move · blue lines = distance to the walls · <b>R</b> turn · arrows nudge 1 cm (<b>Shift</b> 10 cm) · <b>Alt</b>-drag copy</div>`;
      this.bindFields(el, (k, v) => {
        if (['w', 'd', 'h', 'elev'].includes(k)) it[k] = Math.max(0, v / 100);
        else if (k === 'color') it.color = v; else it[k] = v;
      });
      el.querySelectorAll('[data-sw]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.sw) it.color = b.dataset.sw; else delete it.color; this.commit(); }));
      el.querySelector('[data-a=rot]').onclick = () => { it.rot = ((it.rot || 0) + 90) % 360; this.commit(); };
      el.querySelector('[data-a=dup]').onclick = () => this.duplicate(it);
      el.querySelector('[data-a=lock]').onclick = () => { it.locked = !it.locked; this.commit(); };
      el.querySelector('[data-a=del]').onclick = () => this.deleteSelection();
      return;
    }
    if (s?.kind === 'wall') {
      const w = p.walls.find((x) => x.id === s.id), path = wallPath(w);
      el.innerHTML = `<h3>${w.kind === 'rail' ? 'Balustrade' : 'Wall'}</h3><div class="sub">${path.arc ? `Curved · R ${path.arc.R.toFixed(2)} m` : 'Straight'} · centre-line ${path.len.toFixed(2)} m</div>
        <div class="grid2">${num('len', 'Length', path.len.toFixed(2), 'm', 0.01, path.arc ? 'disabled' : '')}${num('t', 'Thickness', cm(w.t), 'cm')}
        ${num('h', 'Height', cm(w.h ?? p.wallHeight), 'cm')}${num('bulge', 'Curve (bow)', (w.bulge || 0).toFixed(2), 'm', 0.05)}</div>
        <div class="row"><button data-a="door">+ Door</button><button data-a="win">+ Window</button><button data-a="del" class="danger">Delete wall</button></div>
        <h5>Tips</h5><div class="kbd">Drag the wall to slide it (connected walls follow) · drag an end to move a corner</div>`;
      this.bindFields(el, (k, v) => {
        if (k === 'len' && v > 0.05) { const L = path.len, d = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], old = [...w.b]; w.b = [round(w.a[0] + d[0] * v, 0.001), round(w.a[1] + d[1] * v, 0.001)]; for (const o of p.walls) for (const kk of ['a', 'b']) if (o !== w && dist(o[kk], old) < 1e-3) o[kk] = [...w.b]; }
        if (k === 't') w.t = Math.max(0.05, v / 100);
        if (k === 'h') { if (Math.abs(v / 100 - p.wallHeight) < 1e-3) delete w.h; else w.h = v / 100; }
        if (k === 'bulge') w.bulge = v || 0;
      });
      const add = (kind) => { const def = kind === 'door' ? { w: 0.9, h: 2.1, sill: 0 } : { w: 1.4, h: 1.4, sill: 0.9 }; const o = { id: uid('o'), wall: w.id, kind, pos: round(path.len / 2), ...def }; p.openings.push(o); this.select({ kind: 'opening', id: o.id }); this.commit(); };
      el.querySelector('[data-a=door]').onclick = () => add('door');
      el.querySelector('[data-a=win]').onclick = () => add('window');
      el.querySelector('[data-a=del]').onclick = () => this.deleteSelection();
      return;
    }
    if (s?.kind === 'opening') {
      const o = p.openings.find((x) => x.id === s.id), w = p.walls.find((x) => x.id === o.wall), L = wallPath(w).len;
      el.innerHTML = `<h3>${{ door: 'Door', window: 'Window', slide: 'Sliding door', opening: 'Opening' }[o.kind]}</h3><div class="sub">on a ${L.toFixed(2)} m wall</div>
        <div class="fld"><label>Type</label><select data-k="kind">${['door', 'window', 'slide', 'opening'].map((k) => `<option ${k === o.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
        <div class="grid3" style="margin-top:8px">${num('w', 'Width', cm(o.w), 'cm')}${num('h', 'Height', cm(o.h), 'cm')}${num('sill', 'Sill', cm(o.sill || 0), 'cm')}</div>
        <div class="grid2" style="margin-top:8px">${num('start', 'From wall start', (o.pos - o.w / 2).toFixed(2), 'm', 0.01)}${num('end', 'To wall end', (L - o.pos - o.w / 2).toFixed(2), 'm', 0.01)}</div>
        <div class="row">${o.kind === 'door' ? '<button data-a="flip">Flip swing</button><button data-a="hinge">Swap hinge</button>' : ''}<button data-a="del" class="danger">Delete</button></div>`;
      this.bindFields(el, (k, v) => {
        if (k === 'kind') o.kind = v;
        if (k === 'w') { o.w = Math.max(0.3, v / 100); }
        if (k === 'h') o.h = v / 100; if (k === 'sill') o.sill = v / 100;
        if (k === 'start') o.pos = v + o.w / 2; if (k === 'end') o.pos = L - v - o.w / 2;
        o.pos = Math.max(o.w / 2, Math.min(L - o.w / 2, o.pos));
      });
      const f = el.querySelector('[data-a=flip]'); if (f) f.onclick = () => { o.flip = !o.flip; this.commit(); };
      const hg = el.querySelector('[data-a=hinge]'); if (hg) hg.onclick = () => { o.hinge = o.hinge === 'end' ? 'start' : 'end'; this.commit(); };
      el.querySelector('[data-a=del]').onclick = () => this.deleteSelection();
      return;
    }
    if (s?.kind === 'room') {
      const r = p.rooms.find((x) => x.id === s.id), b = polyBounds(r.poly), A = polyArea(r.poly);
      el.innerHTML = `<h3>${r.name}</h3><div class="sub">${isAxisRect(r.poly) ? b.w.toFixed(2) + ' × ' + b.h.toFixed(2) + ' m' : 'Shaped room'}</div>
        <div class="big">${A.toFixed(2)} m²</div>
        <div class="fld" style="margin-top:10px"><label>Name</label><input data-k="name" value="${r.name}"></div>
        <div class="fld" style="margin-top:8px"><label>Floor</label><select data-k="floor">${['wood', 'tile', 'marble', 'carpet', 'deck', 'concrete', 'stone', 'paving', 'asphalt', 'grass', 'soil', 'water', 'court'].map((k) => `<option ${k === r.floor ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
        ${isAxisRect(r.poly) ? `<div class="grid2" style="margin-top:8px">${num('rw', 'Inside width', b.w.toFixed(2), 'm', 0.01)}${num('rl', 'Inside length', b.h.toFixed(2), 'm', 0.01)}</div><div class="kbd" style="margin-top:6px">Changes the floor area only — move walls to match.</div>` : ''}
        <div class="row"><button data-a="del" class="danger">Delete room</button></div>`;
      this.bindFields(el, (k, v) => {
        if (k === 'name') r.name = v; if (k === 'floor') r.floor = v;
        if (k === 'rw' && v > 0) r.poly = r.poly.map(([x, z]) => [x > b.x0 + 1e-3 ? b.x0 + v : x, z]);
        if (k === 'rl' && v > 0) r.poly = r.poly.map(([x, z]) => [x, z > b.z0 + 1e-3 ? b.z0 + v : z]);
      });
      el.querySelector('[data-a=del]').onclick = () => this.deleteSelection();
      return;
    }
    if (s?.kind === 'dim') {
      el.innerHTML = `<h3>Dimension</h3><div class="big">${dist(s.d.a, s.d.b).toFixed(2)} m</div><div class="row"><button data-a="del" class="danger">Delete</button></div>`;
      el.querySelector('[data-a=del]').onclick = () => this.deleteSelection();
      return;
    }
    // overview
    const rooms = p.rooms.map((r) => ({ r, A: polyArea(r.poly), b: polyBounds(r.poly) }));
    const inside = rooms.filter((x) => !x.r.outdoor && !x.r.void).reduce((a, x) => a + x.A, 0);
    const outside = rooms.filter((x) => x.r.outdoor).reduce((a, x) => a + x.A, 0);
    el.innerHTML = `<h3>${p.name}</h3><div class="sub">${p.walls.length} walls · ${p.openings.length} doors & windows · ${p.items.length} items</div>
      <div class="grid2"><div><div class="big">${inside.toFixed(1)} m²</div><div class="sub">Inside floor (net)</div></div>${outside ? `<div><div class="big">${outside.toFixed(1)} m²</div><div class="sub">Terrace</div></div>` : ''}</div>
      <h5>Rooms</h5><table class="rooms">${rooms.map(({ r, A, b }) => `<tr data-room="${r.id}"><td>${r.name}</td><td>${isAxisRect(r.poly) ? b.w.toFixed(2) + '×' + b.h.toFixed(2) + ' · ' : ''}${A.toFixed(1)} m²</td></tr>`).join('')}</table>
      <div class="row"><button data-a="addroom">+ Add room by size</button></div>
      <h5>Building</h5><div class="grid2">${num('wallHeight', 'Ceiling height', cm(p.wallHeight), 'cm')}${num('wt', 'New wall thickness', cm(this.defaultWallT), 'cm')}</div>
      <h5>Shortcuts</h5><div class="kbd"><b>V</b> select · <b>W</b> wall · <b>M</b> measure · <b>R</b> turn · <b>Del</b> delete · <b>Ctrl Z</b> undo · <b>Space</b>/right-drag pan · wheel zoom<br>3D: double-click a floor to walk there.</div>`;
    el.querySelectorAll('[data-room]').forEach((tr) => tr.addEventListener('click', () => this.select({ kind: 'room', id: tr.dataset.room })));
    this.bindFields(el, (k, v) => { if (k === 'wallHeight' && v > 150) p.wallHeight = v / 100; if (k === 'wt' && v > 4) this.defaultWallT = v / 100; });
    el.querySelector('[data-a=addroom]').onclick = () => this.addRoomBySize();
  }
  addRoomBySize() {
    this.dialog(`<h3>Add a room by size</h3><p>Inside dimensions. It is placed to the right of the plan — drag its walls to position it.</p>
      <div class="fld"><label>Name</label><input name="name" value="Bedroom"></div>
      <div class="grid2"><div class="fld"><label>Width</label><div class="unit"><input name="w" type="number" step="0.01" value="4.10"><em>m</em></div></div>
      <div class="fld"><label>Length</label><div class="unit"><input name="l" type="number" step="0.01" value="4.00"><em>m</em></div></div></div>`, (f) => {
      const w = +f.w.value, l = +f.l.value; if (!(w > 0 && l > 0)) return;
      const pts = this.plan.walls.flatMap((x) => wallPath(x).pts); const b = pts.length ? polyBounds(pts) : { x1: -0.5, z0: 0 };
      this.addRoomRect(round(b.x1 + 1), round(b.z0 + this.defaultWallT), w, l, f.name.value); this.p2.fit();
    }, 'Add');
  }
  bindFields(el, apply) {
    el.querySelectorAll('[data-k]').forEach((inp) => {
      const ev = inp.type === 'color' ? 'input' : 'change';
      inp.addEventListener(ev, () => { const v = inp.type === 'number' ? parseFloat(inp.value) : inp.value; if (inp.type === 'number' && !isFinite(v)) return; apply(inp.dataset.k, v); this.commit(); });
    });
  }
  refreshPropsValues() {
    const s = this.selection; if (s?.kind !== 'item') return;
    const it = this.getItem(s.id), el = $('#props'); if (!it) return;
    const set = (k, v) => { const i = el.querySelector(`[data-k="${k}"]`); if (i && document.activeElement !== i) i.value = v; };
    set('x', it.x.toFixed(2)); set('z', it.z.toFixed(2)); set('rot', Math.round(it.rot || 0));
  }
}
const cm = (m) => Math.round(m * 100);

new App();
