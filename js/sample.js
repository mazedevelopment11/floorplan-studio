// Sample: the stamped first-floor apartment plan (+4.00 level, 140 m²), read from the drawing.
// Interior faces: left x=0, right x=8.25, top z=0, bottom z=16.75. Outer walls 25 cm, partitions 15 cm.
// Known drawing dimensions: bedroom 4.10 × 4.00, stair 2.31, void 2.56 × 2.20, bath 2.20,
// dining 4.30, corridor 1.75, kitchen 2.20, hall 11.75, grid A–E 5.18 / 5.50 / 4.02 / 2.33.
import { arcPoints } from './geom.js';

const T = 0.25, t = 0.15;
// curved façade: tangent to the straight left wall at z=10.30, meets the bottom wall at x=3.93 (interior)
const ARC_C = [7.258, 10.3], R_IN = 7.258;

function arcIn() {
  // from (0,10.3) to (3.93,16.75): angles from PI decreasing to atan2(6.45,-3.328)
  const a1 = Math.atan2(16.75 - 10.3, 3.93 - 7.258);
  return arcPoints(ARC_C[0], ARC_C[1], R_IN, Math.PI, a1, 28);
}

export function samplePlan() {
  const walls = [
    { id: 'w_top', a: [-0.125, -0.125], b: [8.375, -0.125], t: T },
    { id: 'w_right', a: [8.375, -0.125], b: [8.375, 16.875], t: T },
    { id: 'w_left', a: [-0.125, -0.125], b: [-0.125, 10.3], t: T },
    { id: 'w_arc', a: [-0.125, 10.3], b: [3.9, 16.875], t: T, bulge: -1.086 },
    { id: 'w_bottom', a: [3.9, 16.875], b: [8.375, 16.875], t: T },
    // partitions
    { id: 'w_stair', a: [-0.125, 2.385], b: [5.975, 2.385], t },
    { id: 'w_core', a: [5.975, -0.125], b: [5.975, 5.075], t },
    { id: 'w_void', a: [5.975, 2.635], b: [8.375, 2.635], t },
    { id: 'w_bathS', a: [5.975, 5.075], b: [8.375, 5.075], t },
    { id: 'w_bedE', a: [4.175, 2.385], b: [4.175, 6.535], t },
    { id: 'w_bedS', a: [-0.125, 6.535], b: [4.25, 6.535], t },
    // terrace balustrade (glass, 1.0 m high)
    { id: 'r_1', a: [3.95, 17.0], b: [3.95, 19.5], t: 0.08, h: 1.0, kind: 'rail' },
    { id: 'r_2', a: [3.95, 19.5], b: [8.4, 21.45], t: 0.08, h: 1.0, kind: 'rail' },
    { id: 'r_3', a: [8.4, 21.45], b: [8.4, 17.0], t: 0.08, h: 1.0, kind: 'rail' },
  ];
  const openings = [
    { id: 'o_win_bed', wall: 'w_left', kind: 'window', pos: 4.6, w: 2.2, h: 1.5, sill: 0.9 },
    { id: 'o_win_din', wall: 'w_left', kind: 'window', pos: 8.35, w: 1.8, h: 1.5, sill: 0.9 },
    { id: 'o_bay', wall: 'w_arc', kind: 'window', pos: 3.3, w: 2.2, h: 2.2, sill: 0.4 },
    { id: 'o_win_arc2', wall: 'w_arc', kind: 'window', pos: 6.1, w: 1.6, h: 1.8, sill: 0.6 },
    { id: 'o_terrace', wall: 'w_bottom', kind: 'slide', pos: 2.2, w: 2.6, h: 2.3, sill: 0 },
    { id: 'o_entry', wall: 'w_stair', kind: 'door', pos: 5.4, w: 0.95, h: 2.15, sill: 0, flip: true, hinge: 'end' },
    { id: 'o_bed', wall: 'w_bedS', kind: 'door', pos: 3.72, w: 0.9, h: 2.1, sill: 0, hinge: 'end' },
    { id: 'o_bath', wall: 'w_bathS', kind: 'door', pos: 0.55, w: 0.8, h: 2.1, sill: 0 },
    { id: 'o_bath_win', wall: 'w_void', kind: 'window', pos: 1.25, w: 0.6, h: 0.6, sill: 1.7 },
  ];
  const arc = arcIn();
  const rooms = [
    { id: 'r_stair', name: 'Stair hall', floor: 'marble', poly: [[0, 0], [5.9, 0], [5.9, 2.31], [0, 2.31]], noCeiling: true },
    { id: 'r_void', name: 'Open (void)', floor: 'void', poly: [[6.05, 0], [8.25, 0], [8.25, 2.56], [6.05, 2.56]], void: true },
    { id: 'r_bath', name: 'Bath', floor: 'tile', poly: [[6.05, 2.71], [8.25, 2.71], [8.25, 5.0], [6.05, 5.0]] },
    { id: 'r_bed', name: 'Bedroom', floor: 'wood', poly: [[0, 2.46], [4.1, 2.46], [4.1, 6.46], [0, 6.46]] },
    {
      id: 'r_living', name: 'Living · Dining · Kitchen', floor: 'wood',
      poly: [[4.25, 2.46], [5.9, 2.46], [5.9, 5.15], [8.25, 5.15], [8.25, 16.75], [3.93, 16.75], ...arc.slice(1, -1).reverse(), [0, 10.3], [0, 6.61], [4.25, 6.61]],
    },
    { id: 'r_terrace', name: 'Terrace', floor: 'deck', poly: [[3.99, 17.0], [8.36, 17.0], [8.36, 21.36], [3.99, 19.48]], outdoor: true },
  ];
  // fix ordering of the living polygon: walk the arc from bottom (3.93,16.75) back up to (0,10.3)
  rooms[4].poly = [[4.25, 2.46], [5.9, 2.46], [5.9, 5.15], [8.25, 5.15], [8.25, 16.75], ...arc.slice().reverse(), [0, 6.61], [4.25, 6.61]];

  const labels = [
    { text: 'KITCHEN', at: [7.15, 9.9] }, { text: 'DINING', at: [2.0, 10.0] }, { text: 'HALL', at: [5.6, 15.9] },
  ];
  const dims = [
    { a: [0, 2.0], b: [4.1, 2.0], off: 0, auto: false, ref: 'Bedroom 4.10' },
    { a: [0, 6.95], b: [4.3, 6.95], off: 0, ref: 'Dining 4.30' },
    { a: [4.25, 6.95], b: [6.05, 6.95], off: 0 },
    { a: [6.05, 6.95], b: [8.25, 6.95], off: 0 },
    { a: [7.7, 5.0], b: [7.7, 16.75], off: 0, ref: 'Hall 11.75' },
    { a: [0, -0.6], b: [8.25, -0.6], off: 0 },
    { a: [9.0, 0], b: [9.0, 16.75], off: 0 },
  ];

  const I = (type, x, z, rot = 0, extra = {}) => ({ type, x, z, rot, ...extra });
  const items = [
    I('stairs', 2.6, 1.155, 0, { w: 4.2, d: 2.25 }),
    I('column', 3.98, 10.3),
    // bedroom 4.10 × 4.00
    I('bedQueen', 1.55, 3.535, 0),
    I('nightstand', 0.4, 2.66, 0), I('nightstand', 2.7, 2.66, 0),
    I('tableLamp', 0.4, 2.66, 0), I('tableLamp', 2.7, 2.66, 0),
    I('wardrobe', 3.79, 3.75, 90),
    I('rug', 1.55, 4.35, 0, { w: 2.2, d: 1.6 }),
    I('dresser', 1.0, 6.21, 180),
    I('floorLamp', 0.3, 5.3, 0),
    I('ceilingLight', 2.05, 4.46, 0),
    I('curtain', 0.08, 4.475, 90, { w: 2.6, h: 2.85 }),
    // corridor
    I('sideboard', 4.425, 3.7, -90, { w: 1.1, d: 0.35, h: 0.9 }),
    I('wallSconce', 5.82, 3.6, 90),
    // bath 2.20 × 2.29
    I('vanity', 6.55, 2.96, 0),
    I('mirror', 6.55, 2.725, 0),
    I('shower', 7.8, 3.16, 0),
    I('toilet', 7.9, 4.35, 90),
    I('ceilingLight', 7.1, 3.9, 0, { w: 0.35, d: 0.35 }),
    // kitchen run along the east wall (facing west)
    I('fridge', 7.9, 5.5, 90),
    I('kitchenBase', 7.95, 6.45, 90, { w: 1.2 }),
    I('kitchenSink', 7.95, 7.5, 90, { w: 0.9 }),
    I('kitchenHob', 7.95, 8.25, 90, { w: 0.6 }),
    I('kitchenBase', 7.95, 9.0, 90, { w: 0.9 }),
    I('wallCabinet', 8.075, 6.45, 90, { w: 1.2 }),
    I('wallCabinet', 8.075, 7.5, 90, { w: 0.9 }),
    I('hood', 8.0, 8.25, 90),
    I('wallCabinet', 8.075, 9.0, 90, { w: 0.9 }),
    I('island', 6.2, 7.5, 90, { w: 2.0, d: 0.9 }),
    I('barStool', 5.5, 6.85, -90), I('barStool', 5.5, 7.5, -90), I('barStool', 5.5, 8.15, -90),
    I('pendant', 6.25, 7.0, 0, { elev: 1.95, w: 0.3, d: 0.3 }), I('pendant', 6.25, 8.0, 0, { elev: 1.95, w: 0.3, d: 0.3 }),
    // dining 4.30 wide
    I('sideboard', 1.4, 6.835, 0),
    I('diningTable6', 2.0, 8.6, 0),
    I('chair', 1.4, 7.97, 0), I('chair', 2.0, 7.97, 0), I('chair', 2.6, 7.97, 0),
    I('chair', 1.4, 9.23, 180), I('chair', 2.0, 9.23, 180), I('chair', 2.6, 9.23, 180),
    I('linearPendant', 2.0, 8.6, 0),
    I('plant', 0.4, 9.95, 0),
    I('curtain', 0.08, 8.225, 90, { w: 2.2, h: 2.85 }),
    // living / hall
    I('rug', 5.7, 13.4, 90, { w: 3.0, d: 2.2 }),
    I('sofa3', 4.6, 13.4, -90, { w: 2.4 }),
    I('coffeeTable', 5.95, 13.4, 90),
    I('armchair', 6.15, 11.8, 0),
    I('armchair', 6.15, 15.0, 180),
    I('sideTable', 4.6, 14.95, 0),
    I('floorLamp', 4.45, 11.85, 0),
    I('tvUnit', 8.025, 13.4, 90),
    I('tv', 8.2, 13.4, 90),
    I('bookshelf', 8.075, 11.1, 90),
    I('pendant', 5.7, 13.4, 0, { w: 0.55, d: 0.55, h: 0.35, elev: 2.2 }),
    I('plant', 7.95, 16.4, 0), I('plantSmall', 1.6, 12.6, 0), I('plant', 4.3, 16.35, 0),
    I('ceilingLight', 5.1, 4.0, 0, { w: 0.35, d: 0.35 }),
    // terrace
    I('roundTable', 6.6, 18.7, 0, { w: 0.7, d: 0.7, h: 0.72, color: '#2f2f2f' }),
    I('armchair', 6.6, 17.85, 0, { w: 0.7, d: 0.72, h: 0.75, color: '#8c8478' }),
    I('armchair', 6.6, 19.6, 180, { w: 0.7, d: 0.72, h: 0.75, color: '#8c8478' }),
    I('plant', 8.05, 17.35, 0), I('plantSmall', 4.3, 17.35, 0),
  ];

  return {
    version: 1,
    name: 'Apartment +4.00 (140 m²)',
    wallHeight: 3.0,
    style: 'warm',
    walls, openings, rooms, items, labels, dims,
    underlay: { src: 'assets/sample-plan.jpg', x: -245 / 64, z: -80 / 64, mpp: 1 / 64, opacity: 0.0, visible: false },
    spawn: { x: 5.2, z: 3.2, yaw: 0 },
  };
}
