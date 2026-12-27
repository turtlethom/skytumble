import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './scenery';

/**
 * Splatter Studio's grand atelier (2026-12-26, the user's pick): everything that stands in the room, a landmark to each
 * wall, all in one mesh. North, the living corner with the cat's sofa; west, the long worktable under a wall of paint tins;
 * south, a mural half painted behind its scaffold; east, against the evening sun, the pottery corner and its plaster busts.
 * Easels stand out on the floor between them. The walls, windows and floor are painted in atelierart.ts.
 */

/** The room: how far its walls stand from the board, how far down its floor lies, how high the walls rise. */
export const WALL = 104;
export const FLOOR_Y = -110;
/**
 * Furniture scale: one meter in world units, so furniture reads at the windows' scale (the user's call: at 7 units a meter
 * it all looked toy-sized).
 */
export const M = 20;

/** Paint colors for the room's mess, a little muted so the board's colors stay the brightest thing on screen. */
export const MESS = [0xb8473e, 0x3e64b0, 0xd9b84a, 0x7b52a0, 0xd4803e, 0x4e8f57, 0x8a6a4a, 0xd8cdb4];

/** Walls, by the quarter turns from the north one. */
export const [NORTH, WEST, SOUTH, EAST] = [0, 1, 2, 3];

/** A place in the room from a wall: `x` meters along it (left to right, facing it), `z` out from it, `y` up from the floor. */
export function fromWall(wall: number, x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x * M, FLOOR_Y + y * M, -WALL + z * M).applyAxisAngle(new THREE.Vector3(0, 1, 0), (wall * Math.PI) / 2);
}

/** Where a thing stands on the floor, for its shadow there: its middle, half sizes and turn, in world units. */
export interface Footing {
  x: number;
  z: number;
  w: number;
  d: number;
  turn: number;
}

/** Things that move, by where they are: splatter.ts makes and moves them. */
export const SOFA = { wall: NORTH, x: -2.5, z: 0.6 };
export const WHEEL = { wall: EAST, x: 1.55, z: 1.75, top: 0.72 };
/** The tin tipped over at the scaffold's edge: its lip, which drips onto the floor. */
export const DRIP = { wall: SOUTH, x: 0.42, y: 1.36, z: 1.28 };
export const MOBILES = [
  { wall: NORTH, x: 1.2, y: 1.95, z: 0.7 },
  { wall: WEST, x: 2.2, y: 2.0, z: 0.7 },
  { wall: EAST, x: -2.25, y: 2.15, z: 0.8 },
];
/** Easels out on the floor: where, in world units, and the picture on each. */
export const EASELS: [x: number, z: number, art: number][] = [[60, -48, 3], [14, -64, 0], [-48, 50, 2], [38, 58, 7], [-4, 60, 8]];

/** The pictures in atelierart.ts, three by three, and beside them a white strip that plain colors take. */
const ART = 9;
const ART_WIDTH = 0.96;

type Add = (g: THREE.BufferGeometry, color: number, art?: number) => void;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
/** A cushioned box. Thin things get one step of rounding: nobody sees more from up at the board. */
const soft = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, r > 0.05 ? 3 : 1, r).translate(x, y + h / 2, z);
const cyl = (r: number, h: number, x: number, y: number, z: number, top = r, sides = 14) => new THREE.CylinderGeometry(top, r, h, sides).translate(x, y + h / 2, z);
const ball = (r: number, x: number, y: number, z: number) => new THREE.SphereGeometry(r, 14, 10).translate(x, y, z);
const [WOOD, LIGHT_WOOD, METAL, PLASTER, CLAY] = [0x5a3d29, 0xb48b5c, 0x8f8a82, 0xe4dccd, 0xa9623f];

/** A bar between two points. */
function bar(add: Add, a: number[], b: number[], r: number, color: number): void {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  add(g.translate(...from.add(to).multiplyScalar(0.5).toArray()), color);
}

/** Something thrown on the wheel: its outline from the foot up, as [radius, height] pairs. */
const thrown = (outline: number[][], size: number, x: number, y: number, z: number) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(outline.map(([r, h]) => new THREE.Vector2(r * size, h * size))).getPoints(9), 14).translate(x, y, z);
export const POTS = [
  [[0.3, 0], [0.5, 0.35], [0.42, 0.8], [0.18, 1.05], [0.26, 1.25]],
  [[0.22, 0], [0.4, 0.2], [0.55, 0.5], [0.6, 0.62]],
  [[0.26, 0], [0.34, 0.5], [0.3, 1.0], [0.22, 1.3], [0.3, 1.5]],
  [[0.3, 0], [0.42, 0.25], [0.4, 0.6], [0.44, 0.8]],
];

/** A tin of paint, its color showing on top and run down one side. */
function tin(add: Add, x: number, y: number, z: number, r: number, color: number): void {
  add(cyl(r, r * 2, x, y, z), 0xc9c3b8);
  add(cyl(r * 0.88, r * 0.12, x, y + r * 2, z), color);
  add(cyl(r * 1.02, r * 1.1, x, y + r * 0.45, z), color);
  add(box(r * 0.3, r * 0.6, r * 0.2, x + r * 0.3, y + r * 1.4, z + r * 0.9), color);
}

/** Brushes standing in a jar. */
function brushes(add: Add, x: number, y: number, z: number, seed: number): void {
  const rnd = seeded(seed);
  add(cyl(0.075, 0.18, x, y, z), METAL);
  for (let i = 0; i < 6; i++) {
    const [dx, dz] = [(rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2];
    const top = 0.36 + rnd() * 0.12;
    bar(add, [x, y + 0.1, z], [x + dx, y + top, z + dz], 0.01, LIGHT_WOOD);
    add(ball(0.024, x + dx * 1.05, y + top + 0.025, z + dz * 1.05).scale(1, 1, 1), MESS[Math.floor(rnd() * MESS.length)]);
  }
}

function stool(add: Add, x: number, z: number): void {
  add(cyl(0.2, 0.05, x, 0.6, z), LIGHT_WOOD);
  for (const a of [0.4, 2, 3.5, 5.1]) bar(add, [x + Math.cos(a) * 0.12, 0.6, z + Math.sin(a) * 0.12], [x + Math.cos(a) * 0.22, 0, z + Math.sin(a) * 0.22], 0.018, WOOD);
  add(new THREE.TorusGeometry(0.175, 0.012, 6, 18).rotateX(Math.PI / 2).translate(x, 0.25, z), WOOD);
}

/** A leafy plant in a clay pot: long leaves arching over from the middle. */
function plant(add: Add, x: number, z: number, tall: number, seed: number): void {
  const rnd = seeded(seed);
  add(cyl(0.17, 0.36, x, 0, z, 0.24), CLAY);
  add(cyl(0.25, 0.06, x, 0.34, z, 0.26), CLAY);
  add(cyl(0.22, 0.02, x, 0.385, z), 0x4a3526);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + rnd() * 0.4;
    const [out, up] = [0.22 + (i / 15) * 0.36, tall * (1.05 - (i / 15) * 0.55)];
    const leaf = new THREE.PlaneGeometry(1, 1, 2, 7);
    const pos = leaf.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const t = pos.getY(v) + 0.5;
      const across = pos.getX(v) * 2;
      const wide = 0.1 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * across;
      const reach = out * t * (0.4 + 0.9 * t);
      pos.setXYZ(v, reach, 0.38 + up * Math.sin(t * 1.9) + Math.abs(across) * 0.02, wide);
    }
    leaf.computeVertexNormals();
    add(leaf.rotateY(a).translate(x, 0, z), [0x5d8449, 0x4b7040, 0x6f9455][i % 3]);
  }
}

/** A plaster head on its shoulders, on a tall stand. */
function bust(add: Add, x: number, z: number, stand: number, turn: number, long: boolean): void {
  add(soft(0.42, 0.08, 0.42, x, 0, z, 0.02), 0xc9bda6);
  add(box(0.34, stand - 0.08, 0.34, x, 0.08, z), 0xd6cbb6);
  add(soft(0.42, 0.07, 0.42, x, stand, z, 0.02), 0xc9bda6);
  const head: THREE.BufferGeometry[] = [
    thrown([[0.09, 0], [0.08, 0.1], [0.17, 0.17], [0.25, 0.3], [0.2, 0.4], [0.075, 0.46]], 1, 0, 0, 0).scale(1.15, 1, 0.66),
    cyl(0.075, 0.16, 0, 0.42, 0),
    new THREE.SphereGeometry(0.125, 18, 14).scale(0.92, 1.25, 1.02).translate(0, 0.68, 0.01),
    new THREE.ConeGeometry(0.03, 0.09, 5).rotateX(-0.25).translate(0, 0.67, 0.14),
    ball(0.045, 0, 0.575, 0.085),
    new THREE.SphereGeometry(0.05, 8, 6).scale(1.7, 0.35, 0.5).translate(0, 0.735, 0.105),
  ];
  const rnd = seeded(long ? 5 : 9);
  // Curls over the top and back, or long hair down to the shoulders.
  for (let i = 0; i < 26; i++) {
    const [a, up] = [Math.PI * (1 + rnd()), rnd()];
    const low = long ? 0.5 : 0.68;
    const y = low + (0.84 - low) * up;
    const r = 0.125 * Math.sqrt(Math.max(0.05, 1 - ((y - 0.68) / 0.17) ** 2));
    head.push(ball(0.036 + rnd() * 0.02, Math.cos(a) * Math.max(r, long && y < 0.66 ? 0.1 : 0), y, Math.sin(a) * r + 0.02));
  }
  for (const g of head) add(g.rotateY(turn).translate(x, stand + 0.07, z), PLASTER);
}

function buildLiving(add: Add): void {
  const [FABRIC, SEAM, LEATHER] = [0x748060, 0x66714f, 0xa5703f];
  const { x: sx, z: sz } = SOFA;
  // The rug, with a border and stripes across its ends.
  add(box(3.3, 0.02, 2.2, sx, 0, sz + 1.3), 0x8a4f3e);
  add(box(3.1, 0.02, 2.0, sx, 0.008, sz + 1.3), 0xd9c7a2);
  for (const side of [-1, 1]) for (const [at, color] of [[1.36, 0x8a4f3e], [1.24, 0x58708a], [1.12, 0xb98a45]]) add(box(0.05, 0.02, 2.0, sx + side * at, 0.014, sz + 1.3), color);
  // The sofa.
  for (const x of [-0.98, 0.98]) for (const z of [-0.36, 0.38]) add(cyl(0.03, 0.12, sx + x, 0, sz + z), WOOD);
  add(soft(2.24, 0.34, 0.95, sx, 0.11, sz, 0.07), SEAM);
  for (const x of [-0.48, 0.48]) add(soft(0.95, 0.17, 0.8, sx + x, 0.44, sz + 0.07, 0.07), FABRIC);
  for (const x of [-0.48, 0.48]) add(soft(0.95, 0.52, 0.24, 0, 0, 0, 0.1).rotateX(-0.16).translate(sx + x, 0.55, sz - 0.3), FABRIC);
  for (const x of [-1.06, 1.06]) add(soft(0.24, 0.52, 0.97, sx + x, 0.3, sz, 0.1), FABRIC);
  add(soft(0.4, 0.4, 0.13, 0, -0.2, 0, 0.06).rotateZ(0.3).rotateX(-0.35).translate(sx + 0.72, 0.84, sz - 0.06), 0xc79a4d);
  // A throw over the far arm, down its side.
  add(soft(0.29, 0.03, 0.55, sx + 1.06, 0.815, sz + 0.1, 0.014), 0xa9533f);
  add(soft(0.03, 0.5, 0.55, sx + 1.2, 0.33, sz + 0.1, 0.014), 0xa9533f);
  // The armchair, turned to the sofa.
  const chair: Add = (g, color) => add(g.rotateY(0.95).translate(sx - 1.85, 0, sz + 1.3), color);
  for (const x of [-0.38, 0.38]) for (const z of [-0.34, 0.34]) chair(cyl(0.03, 0.14, x, 0, z), WOOD);
  chair(soft(0.98, 0.3, 0.88, 0, 0.13, 0, 0.07), 0x8f5f36);
  chair(soft(0.7, 0.16, 0.7, 0, 0.42, 0.06, 0.07), LEATHER);
  chair(soft(0.92, 0.62, 0.22, 0, 0, 0, 0.1).rotateX(-0.15).translate(0, 0.45, -0.32), LEATHER);
  for (const x of [-0.42, 0.42]) chair(soft(0.18, 0.4, 0.86, x, 0.34, 0, 0.08), LEATHER);
  // The low table: a teapot, a cup and an open sketchbook.
  add(cyl(0.48, 0.05, sx + 0.1, 0.38, sz + 1.4, 0.48, 28), LIGHT_WOOD);
  for (const a of [0.5, 2.6, 4.7]) bar(add, [sx + 0.1 + Math.cos(a) * 0.2, 0.38, sz + 1.4 + Math.sin(a) * 0.2], [sx + 0.1 + Math.cos(a) * 0.38, 0, sz + 1.4 + Math.sin(a) * 0.38], 0.022, WOOD);
  add(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 0.8, 1).translate(sx + 0.3, 0.51, sz + 1.3), 0x6f8b93);
  add(ball(0.022, sx + 0.3, 0.6, sz + 1.3), 0x6f8b93);
  bar(add, [sx + 0.38, 0.5, sz + 1.3], [sx + 0.46, 0.58, sz + 1.33], 0.018, 0x6f8b93);
  add(cyl(0.04, 0.07, sx + 0.12, 0.43, sz + 1.62, 0.05), PLASTER);
  for (const [side, art] of [[-1, 3], [1, 0]]) add(new THREE.PlaneGeometry(0.2, 0.27).rotateX(-Math.PI / 2).rotateZ(side * 0.08).translate(sx - 0.1 + side * 0.1, 0.45, sz + 1.4), 0xffffff, art);
  // The floor lamp, lit, at the sofa's far end.
  add(cyl(0.17, 0.03, sx + 1.5, 0, 0.32), WOOD);
  add(cyl(0.015, 1.55, sx + 1.5, 0, 0.32), WOOD);
  add(cyl(0.26, 0.34, sx + 1.5, 1.5, 0.32, 0.16, 20), 0xffe3a8);
  // The bookcase in the corner.
  const bx = -4.52;
  add(box(1.2, 2.2, 0.05, bx, 0, 0.06), 0x4a3222);
  for (const x of [-0.6, 0.6]) add(box(0.06, 2.25, 0.36, bx + x, 0, 0.21), WOOD);
  const rnd = seeded(37);
  const books = [0x7a4a3c, 0x9b958c, 0xb98f4e, 0x5e6b72, 0xdccba6, 0x74805e, 0x86603f];
  for (let shelf = 0; shelf < 6; shelf++) {
    add(box(1.2, 0.04, 0.36, bx, shelf * 0.44, 0.21), WOOD);
    if (shelf === 5) continue;
    let x = -0.55;
    while (x < 0.46) {
      const w = 0.045 + rnd() * 0.05;
      add(box(w, 0.25 + rnd() * 0.12, 0.24, bx + x + w / 2, shelf * 0.44 + 0.04, 0.22), books[Math.floor(rnd() * books.length)]);
      x += w + (rnd() < 0.12 ? 0.14 : 0.006);
    }
  }
  // Pictures between the windows, and on the right a chest with a gramophone.
  frame(add, 0.0, 1.35, 0.95, 0.75, 6);
  frame(add, -0.32, 2.2, 0.6, 0.5, 4);
  frame(add, 0.4, 2.25, 0.62, 0.72, 2);
  add(soft(1.5, 0.75, 0.5, 2.4, 0.1, 0.35, 0.03), 0x8d6440);
  for (let row = 0; row < 3; row++) for (const x of [-0.36, 0.36]) {
    add(soft(0.68, 0.2, 0.03, 2.4 + x, 0.14 + row * 0.23, 0.6, 0.012), 0xa77a50);
    add(ball(0.022, 2.4 + x, 0.24 + row * 0.23, 0.625), 0xd9b56a);
  }
  add(soft(0.44, 0.16, 0.4, 2.65, 0.85, 0.35, 0.02), WOOD);
  add(cyl(0.17, 0.02, 2.65, 1.01, 0.37, 0.17, 20), 0x2c2826);
  add(new THREE.LatheGeometry([[0.02, 0], [0.04, 0.16], [0.09, 0.3], [0.24, 0.42]].map(([r, h]) => new THREE.Vector2(r, h)), 16).rotateX(0.85).translate(2.65, 1.12, 0.2), 0xd0a350);
  add(new THREE.LatheGeometry([[0.235, 0.42], [0.085, 0.3], [0.035, 0.16], [0.015, 0]].map(([r, h]) => new THREE.Vector2(r, h)), 16).rotateX(0.85).translate(2.65, 1.12, 0.2), 0x9c7433);
  add(thrown(POTS[0], 0.24, 2.05, 0.85, 0.35), 0x6f8b93);
  plant(add, 4.4, 0.75, 1.05, 3);
}

function buildWorkshop(add: Add): void {
  // Shelves of paint, sorted by color, the way a painter would.
  const rainbow = [
    [0x9e3a34, 0xb8473e, 0xc86a4e, 0xd4803e, 0xd99a48],
    [0xd9b84a, 0xe0cc7a, 0xa9a552, 0x7c9a55, 0x4e8f57],
    [0x3f7a6a, 0x4a8791, 0x4f7bb4, 0x3e64b0, 0x3b4f8c],
    [0x5c4b96, 0x7b52a0, 0x9a6aa6, 0xb06f8c, 0xc48f98],
    [0xe6dcc6, 0xd8cdb4, 0xb39a78, 0x8a6a4a, 0x5a4a40],
  ];
  for (const x of [-1.32, 0, 1.32]) add(box(0.06, 2.55, 0.34, x, 0, 0.19), WOOD);
  add(box(2.7, 2.5, 0.04, 0, 0, 0.03), 0x4a3222);
  rainbow.forEach((colors, row) => {
    const y = 2.02 - row * 0.4;
    add(box(2.7, 0.04, 0.36, 0, y - 0.04, 0.2), WOOD);
    for (let i = 0; i < 12; i++) tin(add, -1.18 + i * 0.205 + (i > 5 ? 0.1 : 0), y, 0.21, 0.085, colors[Math.floor((i / 12) * colors.length)]);
  });
  // The long table on trestles.
  const tz = 1.45;
  for (const x of [-1.25, 1.25]) for (const side of [-1, 1]) {
    bar(add, [x, 0.84, tz + side * 0.08], [x - 0.22, 0, tz + side * 0.38], 0.03, WOOD);
    bar(add, [x, 0.84, tz + side * 0.08], [x + 0.22, 0, tz + side * 0.38], 0.03, WOOD);
  }
  add(box(3.3, 0.08, 1.0, 0, 0.84, tz), LIGHT_WOOD);
  const rnd = seeded(91);
  const y = 0.92;
  [-1.45, -1.2, -1.32, 0.35, 0.62, 1.42].forEach((x, i) => tin(add, x, y, tz + [-0.25, -0.15, 0.15, -0.3, -0.2, 0.22][i], 0.1, MESS[(i * 3) % 8]));
  brushes(add, -0.75, y, tz - 0.25, 3);
  brushes(add, 1.05, y, tz - 0.28, 8);
  // The palette, thumb hole and all, with its dabs.
  add(cyl(0.3, 0.02, 0, 0, 0, 0.3, 24).scale(1.25, 1, 0.85).translate(0.75, y, tz + 0.18), 0xd2ae7c);
  add(cyl(0.05, 0.022, 0.95, y, tz + 0.3), 0x6b4a30);
  for (let i = 0; i < 7; i++) {
    const a = 2.2 + i * 0.55;
    add(new THREE.SphereGeometry(0.05, 10, 6).scale(1, 0.4, 0.8).translate(0.75 + Math.cos(a) * 0.27, y + 0.025, tz + 0.18 + Math.sin(a) * 0.17), MESS[i]);
  }
  // Work in hand, lying flat, and rolls of canvas.
  add(new THREE.PlaneGeometry(0.72, 0.52).rotateX(-Math.PI / 2).rotateY(0.12).translate(-0.3, y + 0.012, tz + 0.14), 0xffffff, 5);
  for (let i = 0; i < 4; i++) add(cyl(0.05, 0.95, 0, -0.475, 0).rotateX(Math.PI / 2).rotateY(1.4 + i * 0.05).translate(1.0 + rnd() * 0.05, 0.05 + (i > 2 ? 0.09 : 0), tz - 0.12 + (i % 3) * 0.12), [0xe4d9c2, 0xd8cab0, 0xece2cd, 0xe0d4bb][i]);
  tin(add, -0.7, 0, tz + 0.1, 0.17, MESS[1]);
  tin(add, -0.25, 0, tz - 0.1, 0.17, MESS[2]);
  stool(add, -0.6, tz + 0.95);
  // Canvases leaning against the wall under the windows.
  leaning(add, -2.55, [[1.0, 0.8, 0], [0.8, 0.95, 7], [0.6, 0.6, 1]]);
  leaning(add, -4.2, [[0.8, 1.1, 3], [0.9, 0.7, 8]]);
  leaning(add, 2.75, [[0.9, 0.75, 6], [0.6, 0.8, 4]]);
}

function buildMural(add: Add): void {
  // The scaffold: a deck on a steel frame, braced, on castors.
  const [x0, x1, z0, z1, deck] = [0.35, 2.75, 0.5, 1.25, 1.2];
  for (const x of [x0, x1]) for (const z of [z0, z1]) {
    bar(add, [x, 0.1, z], [x, 2.15, z], 0.028, 0x9a948a);
    add(ball(0.07, x, 0.07, z), 0x4b4540);
  }
  for (const z of [z0, z1]) {
    for (const y of [0.3, deck, 2.1]) bar(add, [x0, y, z], [x1, y, z], 0.02, 0x9a948a);
    bar(add, [x0, 0.3, z], [x1, deck, z], 0.016, 0x857f76);
    bar(add, [x1, 0.3, z], [x0, deck, z], 0.016, 0x857f76);
  }
  for (const x of [x0, x1]) for (const y of [0.3, 0.6, 0.9, deck, 1.5, 1.8, 2.1]) bar(add, [x, y, z0], [x, y, z1], 0.017, 0x9a948a);
  for (let i = 0; i < 4; i++) add(box(x1 - x0 + 0.1, 0.05, 0.18, (x0 + x1) / 2, deck, z0 + 0.09 + i * 0.19), i % 2 ? 0xb48b5c : 0xa67f52);
  tin(add, 1.35, deck + 0.05, 0.9, 0.11, MESS[1]);
  tin(add, 1.7, deck + 0.05, 1.05, 0.11, MESS[5]);
  tin(add, 2.35, deck + 0.05, 0.75, 0.11, MESS[7]);
  brushes(add, 2.05, deck + 0.05, 1.0, 12);
  // The tin tipped over at the edge, mouth out, its paint pooled on the boards and running off them.
  const { x, y, z } = DRIP;
  add(cyl(0.12, 0.26, 0, -0.13, 0).rotateX(Math.PI / 2).translate(x + 0.2, deck + 0.17, z - 0.16), 0xc9c3b8);
  add(cyl(0.105, 0.27, 0, -0.13, 0).rotateX(Math.PI / 2).translate(x + 0.2, deck + 0.17, z - 0.155), MESS[4]);
  add(new THREE.SphereGeometry(0.2, 16, 8).scale(1.2, 0.09, 0.7).translate(x + 0.12, deck + 0.055, z - 0.08), MESS[4]);
  add(soft(0.07, 0.3, 0.035, x, y - 0.38, z - 0.01, 0.017), MESS[4]);
  add(soft(0.05, 0.17, 0.03, x + 0.15, y - 0.27, z - 0.01, 0.014), MESS[4]);
  // The stepladder at the mural's finished end.
  const lx = -2.2;
  for (const dx of [-0.28, 0.28]) {
    bar(add, [lx + dx, 0, 1.25], [lx + dx * 0.75, 1.75, 0.8], 0.03, LIGHT_WOOD);
    bar(add, [lx + dx, 0, 0.3], [lx + dx * 0.75, 1.72, 0.76], 0.024, WOOD);
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.8) / 6.2;
    add(box(0.54 - t * 0.12, 0.035, 0.13, lx, 1.75 * t, 1.25 - 0.45 * t), LIGHT_WOOD);
  }
  add(box(0.46, 0.04, 0.3, lx, 1.74, 0.78), LIGHT_WOOD);
  tin(add, lx, 1.78, 0.78, 0.1, MESS[0]);
  // Buckets and a roller tray along the foot of the wall.
  for (const [bx, bz, r, c] of [[-1.35, 0.8, 0.17, 2], [-0.95, 1.05, 0.14, 0], [-0.55, 0.65, 0.17, 1], [3.35, 0.9, 0.17, 3], [3.7, 0.6, 0.14, 5]]) tin(add, bx, 0, bz, r, MESS[c]);
  leaning(add, 4.3, [[1.0, 0.8, 5], [0.8, 0.9, 1]]);
  leaning(add, -4.1, [[0.9, 1.1, 8], [1.1, 0.7, 2], [0.6, 0.7, 7]]);
}

function buildPottery(add: Add): void {
  // Two sets of shelves between the three windows, with pots drying on them.
  const rnd = seeded(17);
  const glazes = [CLAY, 0xc58a62, 0xd9cbb0, 0x6f8b93, 0x8a9a78, 0xb87f5c, 0xe4dccd];
  for (const sx of [-1.52, 1.52]) {
    for (const x of [-0.5, 0.5]) add(box(0.05, 2.1, 0.36, sx + x, 0, 0.2), LIGHT_WOOD);
    for (let row = 0; row < 4; row++) {
      const y = 0.14 + row * 0.52;
      add(box(1.05, 0.04, 0.4, sx, y, 0.22), LIGHT_WOOD);
      for (let i = 0; i < 4; i++) add(thrown(POTS[Math.floor(rnd() * 4)], 0.2 + rnd() * 0.06, sx - 0.37 + i * 0.245, y + 0.04, 0.22), glazes[Math.floor(rnd() * glazes.length)]);
    }
  }
  // The wheel's bench: a splash pan on a sturdy frame. The wheel and the pot on it turn (splatter.ts).
  const { x, z, top } = WHEEL;
  for (const dx of [-0.36, 0.36]) for (const dz of [-0.3, 0.3]) add(box(0.09, top - 0.14, 0.09, x + dx, 0, z + dz), WOOD);
  add(soft(0.92, 0.1, 0.8, x, top - 0.16, z, 0.03), LIGHT_WOOD);
  add(new THREE.TorusGeometry(0.37, 0.035, 8, 28).rotateX(Math.PI / 2).translate(x, top - 0.02, z), 0x7e6a58);
  add(cyl(0.36, 0.03, x, top - 0.07, z, 0.36, 28), 0x9a8068);
  add(cyl(0.3, 0.06, x, 0.08, z, 0.3, 24), 0x75695d);
  add(cyl(0.05, top - 0.1, x, 0.05, z), METAL);
  stool(add, x + 0.05, z + 0.85);
  // A bucket of slip and a bag of clay with a lump cut from it.
  add(cyl(0.16, 0.3, x + 0.72, 0, z + 0.1, 0.19), 0x8b9499);
  add(cyl(0.17, 0.02, x + 0.72, 0.29, z + 0.1), 0xb59b80);
  add(soft(0.42, 0.34, 0.34, x - 0.85, 0, z + 0.2, 0.1), 0xa08672);
  add(soft(0.2, 0.17, 0.2, x - 0.8, 0.33, z + 0.22, 0.06), 0xb08d72);
  // The busts, with the light behind them, looking into the room.
  bust(add, -0.42, 0.75, 1.0, 0.25, false);
  bust(add, 0.36, 0.95, 0.78, -0.35, true);
  bust(add, -3.05, 0.8, 0.9, 0.35, true);
  plant(add, -2.25, 1.0, 0.8, 7);
  plant(add, 3.35, 0.75, 1.1, 11);
  // Big jars on the floor.
  add(thrown(POTS[2], 0.62, -1.45, 0, 0.95), CLAY);
  add(thrown(POTS[0], 0.55, -0.95, 0, 1.35), 0xd9cbb0);
}

/** A picture on the wall in a wooden frame. */
function frame(add: Add, x: number, y: number, w: number, h: number, art: number): void {
  add(soft(w + 0.12, h + 0.12, 0.06, x, y - h / 2 - 0.06, 0.04, 0.02), 0x8d6440);
  add(new THREE.PlaneGeometry(w, h).translate(x, y, 0.075), 0xffffff, art);
}

/** Canvases leaning on the wall one in front of another: width, height and picture, the back one first. */
function leaning(add: Add, x: number, canvases: number[][]): void {
  canvases.forEach(([w, h, art], i) => {
    const lean = (g: THREE.BufferGeometry) => g.rotateX(-0.16).translate(x + (i % 2 ? 0.16 : -0.1), 0, 0.24 + i * 0.12);
    add(lean(box(w, h, 0.05, 0, 0, 0)), 0xe2d6bf);
    add(lean(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0.027)), 0xffffff, art);
  });
}

/** An easel with its canvas, a stool and a few tins: the painter has just stepped away. */
function easel(add: Add, art: number, i: number): void {
  for (const side of [-1, 1]) bar(add, [side * 0.1, 1.95, -0.1], [side * 0.42, 0, 0.2], 0.026, LIGHT_WOOD);
  bar(add, [0, 1.9, -0.14], [0, 0, -0.65], 0.026, WOOD);
  bar(add, [-0.34, 0.5, 0.13], [0.34, 0.5, 0.13], 0.02, LIGHT_WOOD);
  add(box(0.95, 0.05, 0.14, 0, 0.74, 0.12), LIGHT_WOOD);
  const [w, h] = i % 2 ? [0.95, 0.8] : [0.8, 1.0];
  const lean = (g: THREE.BufferGeometry) => g.rotateX(-0.15).translate(0, 0.79, 0.13);
  add(lean(box(w, h, 0.05, 0, 0, 0)), 0xe2d6bf);
  add(lean(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0.027)), 0xffffff, art);
  // The first two stand close together: one stool between them.
  if (i) stool(add, i % 2 ? 0.55 : -0.5, 0.95);
  tin(add, i % 2 ? -0.62 : 0.66, 0, 0.35, 0.12, MESS[(i * 3 + 1) % 8]);
  tin(add, i % 2 ? -0.8 : 0.85, 0, 0.62, 0.1, MESS[(i * 5 + 2) % 8]);
}

/** Everything standing in the room, in one geometry (colors, and pictures from the art sheet), and where it all stands. */
export function furnish(): { geometry: THREE.BufferGeometry; footings: Footing[] } {
  const parts: THREE.BufferGeometry[] = [];
  const footings: Footing[] = [];
  const color = new THREE.Color();
  const place = (at: THREE.Vector3, turn: number, build: (add: Add) => void) => {
    const m = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(M, M, M));
    build((g, hex, art = ART) => {
      const plain = g.index ? g.toNonIndexed() : g;
      plain.applyMatrix4(m);
      const { position, uv } = plain.attributes;
      // Pictures a little brighter than their white: they hang turned from the sun as often as to it.
      color.set(hex).multiplyScalar(art === ART ? 1 : 1.3);
      const colors = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        colors.set([color.r, color.g, color.b], i * 3);
        if (art === ART) uv.setXY(i, 0.985, 0.5);
        else uv.setXY(i, ((art % 3) + 0.01 + uv.getX(i) * 0.98) * (ART_WIDTH / 3), 1 - (Math.floor(art / 3) + 1 - 0.01 - uv.getY(i) * 0.98) / 3);
      }
      plain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(plain);
    });
  };
  [buildLiving, buildWorkshop, buildMural, buildPottery].forEach((build, wall) => place(fromWall(wall, 0, 0, 0), (wall * Math.PI) / 2, build));
  const stands = (wall: number, x: number, z: number, w: number, d: number) => {
    const at = fromWall(wall, x, 0, z);
    footings.push({ x: at.x, z: at.z, w: (w * M) / 2, d: (d * M) / 2, turn: (wall * Math.PI) / 2 });
  };
  stands(NORTH, SOFA.x, SOFA.z, 2.3, 1);
  stands(NORTH, SOFA.x - 1.85, SOFA.z + 1.3, 1.1, 1.1);
  stands(NORTH, SOFA.x + 0.1, SOFA.z + 1.4, 0.9, 0.9);
  stands(NORTH, 2.4, 0.35, 1.5, 0.5);
  stands(NORTH, -4.52, 0.2, 1.2, 0.4);
  stands(NORTH, 4.4, 0.75, 0.6, 0.6);
  stands(WEST, 0, 1.45, 3.3, 1);
  stands(WEST, 0, 0.2, 2.7, 0.4);
  stands(SOUTH, 1.55, 0.87, 2.5, 0.8);
  stands(SOUTH, -2.2, 0.8, 0.6, 1);
  stands(EAST, WHEEL.x, WHEEL.z, 1, 0.8);
  for (const [x, z] of [[-0.42, 0.75], [0.36, 0.95], [-3.05, 0.8], [-2.25, 1], [3.35, 0.75], [-1.45, 0.95], [-0.95, 1.35]]) stands(EAST, x, z, 0.5, 0.5);
  EASELS.forEach(([x, z, art], i) => {
    // Its picture faces the middle of the room, turned a little aside.
    const turn = Math.atan2(-x, -z) + (i % 2 ? 0.35 : -0.3);
    place(new THREE.Vector3(x, FLOOR_Y, z), turn, (add) => easel(add, art, i));
    footings.push({ x, z, w: 0.5 * M, d: 0.45 * M, turn });
  });
  return { geometry: mergeGeometries(parts)!, footings };
}
