import * as THREE from 'three';
import { Part, mergeParts, movePart, movePositions, partGeometry, setShade, vertexNormals } from './parts';
import { hangingLantern, lanternGlow, steppingStone, stoneLantern, treeDoor } from './secret';
import { fbm, intoTheSky, noise2, seeded } from './scenery';

/** First Glade's landmarks and small life: grassy hills crowned with old trees around the board, and butterflies beyond its edges. */

const BARK = [0x4f3a2c, 0x6b5240, 0x86694f];
/** Shade, middle and lit. Cooler than the moss on the board, with gold where the sun catches them. */
const LEAVES = [0x3f7f68, 0x65ab78, 0xc2dd84];
const BLOSSOM = [0xb8658a, 0xee90b4, 0xffcadb];
const GRASS = [0x5c9860, 0x82b86a, 0xc3da7c];
export const FOREST_DEPTHS = 0x4f8a78;

/** Sizes in a tree's own units. */
const TRUNK_LENGTH = 12;
const TRUNK_RADIUS = 3.1;
/** How much a limb narrows along its length. A fork starts at about the width its parent ends at, so joints don't step. */
const TAPER = 0.38;

/** How finely a tree is built. Only the great tree behind the opening view gets the finest, so all eight groves cost about what one did. */
interface Quality {
  depth: number;
  segments: number;
  sides: number;
  padAround: number;
  padDown: number;
  /** Extra smaller pads around each big one. */
  extraPads: number;
  padSize: number;
}
const FINE: Quality = { depth: 3, segments: 11, sides: 12, padAround: 14, padDown: 9, extraPads: 3, padSize: 1 };
const MEDIUM: Quality = { depth: 3, segments: 7, sides: 8, padAround: 14, padDown: 9, extraPads: 2, padSize: 1.1 };
const SIMPLE: Quality = { depth: 2, segments: 7, sides: 8, padAround: 14, padDown: 9, extraPads: 2, padSize: 1.55 };

const barkNoise = noise2(83);
const { smoothstep } = THREE.MathUtils;
const toColors = (hexes: number[]) => hexes.map((c) => new THREE.Color(c));
const BARK_COLORS = toColors(BARK);
const LEAF_PAD_COLORS = toColors(LEAVES);
const BLOSSOM_COLORS = toColors(BLOSSOM);
const GRASS_COLORS = toColors(GRASS);
const matrix = new THREE.Matrix4();

/** One limb: a ring swept along a wandering path, tapering, with knots and furrows in its surface. Grows its children, and leaf pads at its tips. */
function growBranch(
  parts: Part[],
  tips: THREE.Vector3[],
  rnd: () => number,
  start: THREE.Vector3,
  heading: THREE.Vector3,
  length: number,
  radius: number,
  depth: number,
  quality: Quality,
): void {
  const { segments, sides } = quality;
  const isTrunk = depth === quality.depth;
  const row = sides + 1;
  const position = new Float32Array((segments + 1) * row * 3);
  const color = new Float32Array(position.length);
  const index: number[] = [];
  const [dark, mid, light] = BARK_COLORS;
  let v = 0;
  const at = start.clone();
  const dir = heading.clone().normalize();
  // Carried along the limb and kept square to it. Worked out afresh from a near-vertical heading, it flips, twisting the limb into spikes.
  const side = new THREE.Vector3(dir.z, 0, -dir.x);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  const across = new THREE.Vector3();
  const spots: THREE.Vector3[] = [];
  const wobble = new THREE.Vector3((rnd() - 0.5) * 2, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 2);
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    across.crossVectors(dir, side).normalize();
    // The foot of the trunk flares out into roots; everything else just narrows.
    const flare = isTrunk ? 1 + 1.3 * Math.max(1 - u * 3.2, 0) ** 2 : 1;
    const r = radius * (1 - u * TAPER) * flare;
    for (let j = 0; j <= sides; j++) {
      // The last corner is the first again, exactly: the knots don't come round to where they began, and left a slit up the trunk.
      const a = ((j % sides) / sides) * Math.PI * 2;
      // Buttresses at the foot, furrows running along the limb, and an occasional knot.
      const roots = isTrunk ? 0.26 * Math.max(1 - u * 2.4, 0) * Math.sin(a * 5 + 1) : 0;
      const furrows = 0.07 * Math.sin(a * 7 + u * 3 + start.x);
      const knots = 0.16 * (fbm(barkNoise, a * 1.4 + start.x, u * 6 + start.y, 2) - 0.5) * 2;
      const rr = r * (1 + roots + furrows + knots);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      position[v] = at.x + (side.x * cos + across.x * sin) * rr;
      position[v + 1] = at.y + (side.y * cos + across.y * sin) * rr;
      position[v + 2] = at.z + (side.z * cos + across.z * sin) * rr;
      const tone = 0.5 + 0.5 * Math.sin(a * 7 + u * 3 + start.x) + (knots / 0.16) * 0.4;
      setShade(color, v, dark, mid, light, smoothstep(tone, 0.1, 0.6), smoothstep(tone, 0.7, 1.2));
      v += 3;
    }
    spots.push(at.clone());
    if (i < segments) {
      // Wander, as old limbs do, with a slow pull toward the light.
      const t = u * Math.PI * 2 + start.x;
      dir.addScaledVector(wobble, 0.09 * Math.sin(t * 1.3)).add(new THREE.Vector3(0, 0.022, 0)).normalize();
      at.addScaledVector(dir, length / segments);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < sides; j++) {
      const p = i * row + j;
      const r = p + row;
      index.push(p, r, p + 1, p + 1, r, r + 1);
    }
  }
  parts.push({ position, normal: vertexNormals(position, index), color, index });

  if (depth === 0) {
    tips.push(at.clone());
    return;
  }
  // The trunk parts into several great limbs reaching out; later forks are narrower.
  const children = isTrunk ? 5 : 2 + Math.floor(rnd() * 2);
  const turn = rnd() * 6.28;
  for (let c = 0; c < children; c++) {
    const a = turn + (c / children) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const out = new THREE.Vector3(Math.cos(a), isTrunk ? 0.42 : 0.3 + rnd() * 0.3, Math.sin(a));
    const next = dir.clone().multiplyScalar(isTrunk ? 0.35 : 0.75).add(out).normalize();
    const from = spots[isTrunk ? segments - 1 - (c % 3) : segments - (c % 2) * 2];
    growBranch(parts, tips, rnd, from, next, length * (isTrunk ? 0.72 : 0.68) * (0.85 + rnd() * 0.3), radius * (1 - TAPER) * (isTrunk ? 0.86 : 0.92), depth - 1, quality);
  }
}

/** A round ball to make leaf pads from, and the lumpy ones already made of it: pads with the same seed differ only in size. */
interface Ball {
  position: Float32Array;
  index: ArrayLike<number>;
  lumpy: Map<number, { position: Float32Array; dapple: Float64Array }>;
}
const balls = new Map<string, Ball>();

function ballFor(around: number, down: number): Ball {
  const key = `${around} ${down}`;
  let ball = balls.get(key);
  if (!ball) {
    const geom = new THREE.SphereGeometry(1, around, down);
    ball = { position: geom.attributes.position.array as Float32Array, index: geom.index!.array, lumpy: new Map() };
    balls.set(key, ball);
  }
  return ball;
}

function lumpyBall(ball: Ball, seed: number): { position: Float32Array; dapple: Float64Array } {
  let lumpy = ball.lumpy.get(seed);
  if (!lumpy) {
    const position = new Float32Array(ball.position.length);
    const dapple = new Float64Array(position.length / 3);
    const rnd = seeded(Math.floor(seed * 100) + 3);
    for (let i = 0; i < position.length; i += 3) {
      const px = ball.position[i];
      const py = ball.position[i + 1];
      const pz = ball.position[i + 2];
      const clumps = 0.13 * Math.sin(px * 6 + seed) * Math.sin(py * 5 + seed * 2) * Math.sin(pz * 6 - seed) + 0.05 * Math.sin(px * 15 + pz * 13 + seed);
      const k = 1 + clumps;
      position[i] = px * k;
      position[i + 1] = py * k;
      position[i + 2] = pz * k;
      dapple[i / 3] = (rnd() - 0.5) * 0.22;
    }
    lumpy = { position, dapple };
    ball.lumpy.set(seed, lumpy);
  }
  return lumpy;
}

/** A pad of foliage: a flattened lumpy dome, dark underneath and sunlit on top, in layers like a very old tree's crown. */
function leafPad(x: number, y: number, z: number, sx: number, sy: number, sz: number, seed: number, around: number, down: number, colors = LEAF_PAD_COLORS): Part {
  const ball = ballFor(around, down);
  const { position: lumps, dapple } = lumpyBall(ball, seed);
  const position = lumps.slice();
  movePositions(position, matrix.makeScale(sx, sy, sz));
  const color = new Float32Array(position.length);
  const pad = { position, normal: vertexNormals(position, ball.index), color, index: ball.index };
  movePart(pad, matrix.makeTranslation(x, y, z));
  const [shade, mid, lit] = colors;
  for (let v = 0; v < dapple.length; v++) {
    const up = pad.normal[v * 3 + 1] + dapple[v];
    setShade(color, v * 3, shade, mid, lit, smoothstep(up, -0.35, 0.3), smoothstep(up, 0.45, 1));
  }
  return pad;
}

/** One tree on its own, foot at the origin, and where its branches end. */
function makeTree(seed: number, quality: Quality, colors: THREE.Color[]): { tree: Part; tips: THREE.Vector3[] } {
  const rnd = seeded(seed);
  const parts: Part[] = [];
  const tips: THREE.Vector3[] = [];
  growBranch(parts, tips, rnd, new THREE.Vector3(), new THREE.Vector3(0.05, 1, 0.02), TRUNK_LENGTH, TRUNK_RADIUS, quality.depth, quality);
  const { padAround: around, padDown: down, extraPads, padSize } = quality;
  // A few overlapping pads over each branch end, smaller than the crown's limbs are long, so they read as foliage and not as single shapes.
  tips.forEach((tip, i) => {
    const size = (2.5 + rnd() * 1.1) * padSize;
    parts.push(leafPad(tip.x, tip.y + 0.4, tip.z, size, size * 0.52, size, i * 1.7, around, down, colors));
    for (let k = 0; k < extraPads; k++) {
      const a = rnd() * 6.28;
      const r = size * (0.7 + rnd() * 0.4);
      const small = size * (0.5 + rnd() * 0.25);
      parts.push(leafPad(tip.x + Math.cos(a) * r, tip.y - 0.4 + rnd() * 1.2, tip.z + Math.sin(a) * r, small, small * 0.55, small, i * 2.3 + k + 1, around, down, colors));
    }
  });
  return { tree: mergeParts(parts), tips };
}

/** Across and back from the hill's top, how big, its own shape, how finely it's built, and whether it's in flower. */
type TreeSpot = [number, number, number, number, Quality, 'blossom'?];

interface Grove {
  /** Where the hill's top stands, relative to the board's middle. */
  x: number;
  z: number;
  radius: number;
  height: number;
  /** How much canopy to take away around it: treetops in front would otherwise hide its top. */
  clearing: number;
  trees: TreeSpot[];
}

/**
 * Hills placed in the world, not scaled with the level, as the canopy is. The camera's steep angle puts a spot about 31 from the board's
 * middle just behind the board, so the four nearest are what you see behind it in each view; the others stand off to the sides.
 */
export const GROVES: Grove[] = [
  // Behind the board at a level's starting view: the great tree and three companions.
  { x: 0, z: -31, radius: 18, height: 9, clearing: 10, trees: [[0, 0, 0.5, 37, FINE], [-7.5, 0.5, 0.3, 53, MEDIUM, 'blossom'], [7, -1.5, 0.27, 71, MEDIUM], [2.5, -7, 0.24, 19, MEDIUM]] },
  { x: 31, z: 2, radius: 16, height: 8, clearing: 9, trees: [[0, 1, 0.45, 11, MEDIUM], [-6, -3, 0.34, 23, SIMPLE, 'blossom'], [5, 4, 0.3, 29, SIMPLE]] },
  { x: -2, z: 31, radius: 20, height: 8.5, clearing: 11, trees: [[3, 0, 0.38, 41, MEDIUM], [-6, 2, 0.35, 47, SIMPLE, 'blossom'], [8, -4, 0.3, 59, SIMPLE], [-1, -7, 0.26, 61, SIMPLE]] },
  { x: -31, z: -3, radius: 15, height: 9.5, clearing: 8.5, trees: [[0, 0, 0.48, 67, MEDIUM], [5.5, 2, 0.28, 73, SIMPLE, 'blossom']] },
  // Smaller ones further out, at the sides of the view.
  { x: 34, z: -33, radius: 12, height: 7, clearing: 7, trees: [[0, 0, 0.38, 79, SIMPLE], [-4, 3, 0.28, 83, SIMPLE]] },
  { x: 36, z: 35, radius: 11, height: 6.5, clearing: 6.5, trees: [[1, 0, 0.42, 89, SIMPLE]] },
  { x: -35, z: 34, radius: 13, height: 7.5, clearing: 7.5, trees: [[-2, 0, 0.36, 97, SIMPLE], [3, -2, 0.32, 101, SIMPLE]] },
  { x: -33, z: -36, radius: 10, height: 6, clearing: 6, trees: [[0, 0, 0.4, 103, SIMPLE]] },
];

/** The four hills that stand behind the board, one in each view. */
export const NEAR = GROVES.slice(0, 4);

/** The canopy's slow roll, so a hill rises the same amount above the treetops wherever it is. */
export function canopyRoll(x: number, z: number): number {
  return Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06) * 4;
}

const HILL_TOP = -25;
/** Below this far under a hill's top, it takes the shade of the forest floor, so it can't show as stray grass between crowns. */
const HILL_SHADE: [number, number] = [3, 5.5];
const HILL_EDGE_PAST_CLEARING = 3;
/** How far a trunk's roots reach, and how high up it they start to run down to the grass, in the tree's own units. */
const FOOT = 7.5;
const ROOTS_FROM = 6;

/** A soft grassy dome, sinking away under the treetops past its clearing. Height is relative to its top. */
export function hillHeight(g: Grove, x: number, z: number): number {
  const r = Math.hypot(x, z * 1.1) / g.radius;
  const lump = 0.07 * Math.sin(x * 0.28 + g.x) * Math.cos(z * 0.31 + g.z) + 0.03 * Math.sin(x * 0.7 + z * 0.6 + g.z);
  // A second, offset swell, so no two hills have the same outline, and none is a perfect ball.
  const shoulder = 0.16 * Math.exp(-(((x - g.radius * 0.35 * Math.sin(g.x)) / (g.radius * 0.45)) ** 2) - ((z - g.radius * 0.3 * Math.cos(g.z)) / (g.radius * 0.5)) ** 2);
  // It holds up under a tree near its rim, whose foot would otherwise stand over the drop.
  const held = Math.max(...g.trees.map(([tx, tz, size]) => 1 - smoothstep(Math.hypot(x - tx, z - tz), size * FOOT, size * FOOT + 3)));
  const under = 12 * smoothstep(Math.hypot(x, z), g.clearing - 1.5, g.clearing + HILL_EDGE_PAST_CLEARING) * (1 - held);
  return g.height * (Math.exp(-r * r * 2.6) - 1 + shoulder + lump * Math.max(1 - r, 0)) - under;
}

function makeHill(g: Grove): Part {
  const RINGS = 28;
  const AROUND = 56;
  const edge = g.clearing + HILL_EDGE_PAST_CLEARING;
  const positions: number[] = [0, hillHeight(g, 0, 0), 0];
  const index: number[] = [];
  for (let i = 1; i <= RINGS; i++) {
    const r = (edge * i) / RINGS;
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      positions.push(x, hillHeight(g, x, z), z);
    }
  }
  for (let j = 0; j < AROUND; j++) index.push(0, 1 + (j + 1) % AROUND, 1 + j);
  for (let i = 0; i < RINGS - 1; i++) {
    for (let j = 0; j < AROUND; j++) {
      const [a, b] = [1 + i * AROUND + j, 1 + i * AROUND + (j + 1) % AROUND];
      const [c, d] = [a + AROUND, b + AROUND];
      index.push(a, b, c, b, d, c);
    }
  }
  const position = Float32Array.from(positions);
  const normal = vertexNormals(position, index);
  const color = new Float32Array(position.length);
  const [shade, mid, lit] = GRASS_COLORS;
  const depths = new THREE.Color(FOREST_DEPTHS);
  const tint = new THREE.Color();
  for (let i = 0; i < position.length; i += 3) {
    const dapple = fbm(barkNoise, position[i] * 0.5 + g.x + 40, position[i + 2] * 0.5 + g.z, 2) - 0.5;
    const up = normal[i + 1] + dapple * 0.5;
    tint.copy(shade).lerp(mid, smoothstep(up, 0.55, 0.85)).lerp(lit, smoothstep(up, 0.9, 1.15));
    tint.lerp(depths, smoothstep(-position[i + 1], HILL_SHADE[0], HILL_SHADE[1])).toArray(color, i);
  }
  return { position, normal, color, index };
}

/** The ground at a spot on a grove's hill (across and back from its top), relative to the board's middle. */
export function onHill(g: Grove, x: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(g.x + x, HILL_TOP + canopyRoll(g.x, g.z) + hillHeight(g, x, z), g.z + z);
}

/** A hill's bushes: across and back from its top, and how big. */
function bushes(g: Grove): [number, number, number][] {
  const rnd = seeded(Math.floor(g.x * 7 + g.z * 3) + 200);
  return Array.from({ length: Math.round(g.radius / 2.5) }, () => {
    const a = rnd() * 6.28;
    const r = g.radius * (0.2 + rnd() * 0.24);
    return [Math.cos(a) * r, Math.sin(a) * r, 0.7 + rnd() * 0.6];
  });
}

/** Whether a rabbit has room at a spot on a hill: on open grass, clear of trunks, bushes, the burrow and its path. */
export function openGrass(g: Grove, x: number, z: number): boolean {
  if (Math.hypot(x, z) > g.clearing - 2.6) return false;
  if (g.trees.some(([tx, tz, size]) => Math.hypot(x - tx, z - tz) < size * 5.5 + 0.7)) return false;
  if (bushes(g).some(([bx, bz, size]) => Math.hypot(x - bx, z - bz) < size + 0.7)) return false;
  return g !== GROVES[0] || z < -1 || Math.abs(x) > 3.1;
}

/** A round of spots on one side of a hill (`side` -1 or 1, as seen from the board) that a rabbit can hop between in straight lines. */
export function rabbitSpots(g: Grove, side: number): [number, number][] {
  const rnd = seeded(Math.floor(g.x * 5 + g.z * 11) + 400 + side);
  const front = new THREE.Vector3(-g.x, 0, -g.z).normalize();
  const open = (x: number, z: number) => {
    // Its own half of the hill, so two never meet, and not round the back, where nobody would see it.
    const [across, near] = [x * front.z - z * front.x, x * front.x + z * front.z];
    return across * side > 0.7 && near > -2 && openGrass(g, x, z);
  };
  const clear = (a: [number, number], b: [number, number]) => {
    for (let k = 0; k <= 12; k++) if (!open(a[0] + ((b[0] - a[0]) * k) / 12, a[1] + ((b[1] - a[1]) * k) / 12)) return false;
    return true;
  };
  const spots: [number, number][] = [];
  for (let tries = 0; tries < 1500 && spots.length < 7; tries++) {
    const at: [number, number] = [(rnd() * 2 - 1) * g.clearing, (rnd() * 2 - 1) * g.clearing];
    const last = spots[spots.length - 1];
    if (!last) {
      if (open(...at)) spots.push(at);
    } else if (Math.hypot(at[0] - last[0], at[1] - last[1]) > 1.6 && clear(last, at) && clear(at, spots[0])) spots.push(at);
  }
  return spots;
}

/** How many lanterns hang from the biggest tree on each of the four near hills. */
const HUNG = 6;

/** Lanterns under the ends of a tree's branches on the board's side, where the camera sees them. Adds their lights to `glow`. */
function hangLanterns(parts: Part[], glow: THREE.Vector3[], g: Grove, tips: THREE.Vector3[]): void {
  const toBoard = new THREE.Vector3(-g.x, 0, -g.z).normalize();
  const near = tips.map((t) => ({ t, k: t.x * toBoard.x + t.z * toBoard.z - t.y * 0.6 })).sort((a, b) => b.k - a.k);
  const chosen: THREE.Vector3[] = [];
  for (const { t } of near) {
    if (chosen.length >= HUNG) break;
    const at = t.clone().addScaledVector(toBoard, 1.5).add(new THREE.Vector3(0, -1.5, 0));
    if (chosen.every((c) => c.distanceTo(at) > 1.9)) chosen.push(at);
  }
  for (const at of chosen) {
    const lantern = hangingLantern();
    movePart(lantern, matrix.makeTranslation(at.x, at.y, at.z));
    parts.push(lantern);
    glow.push(at);
  }
}

/** The way up to the great tree's door: stepping stones winding down the front of its hill, with stone lanterns beside them. */
function secretPath(parts: Part[], glow: THREE.Vector3[], g: Grove): void {
  const place = (part: Part, x: number, y: number, z: number, scale = 1) => {
    movePart(part, matrix.makeScale(scale, scale, scale));
    movePart(part, matrix.makeTranslation(x, y, z));
    parts.push(part);
  };
  const DOOR_Z = 2.35;
  place(treeDoor(), 0, hillHeight(g, 0, DOOR_Z) + 0.15, DOOR_Z, 1.25);
  glow.push(new THREE.Vector3(0, hillHeight(g, 0, DOOR_Z) + 1.3, DOOR_Z + 0.6));
  const across = (z: number) => 1.5 * Math.sin((z - DOOR_Z) * 0.75);
  for (let i = 0; i < 8; i++) {
    const z = DOOR_Z + 1.1 + i * 0.78;
    const x = across(z);
    place(steppingStone(0.42 + 0.06 * Math.sin(i * 2.4)), x, hillHeight(g, x, z) + 0.05, z);
    if (i % 2 === 0) {
      const side = x + (i % 4 ? -1.15 : 1.15);
      const y = hillHeight(g, side, z) - 0.05;
      place(stoneLantern(), side, y, z, 1.35);
      glow.push(new THREE.Vector3(side, y + 1, z));
    }
  }
}

/** A grove's tree standing on its hill: on a slope its roots run down to the grass all the way round, so no side of it hangs in the air. */
export function plantTree(g: Grove, [x, z, size, seed, quality, blossom]: TreeSpot): { tree: Part; tips: THREE.Vector3[] } {
  const { tree, tips } = makeTree(seed, quality, blossom ? BLOSSOM_COLORS : LEAF_PAD_COLORS);
  const middle = hillHeight(g, x, z);
  // Sunk in, so the roots grow out of the grass and their thin ends stay under it.
  const foot = middle - 0.25 - size * 1.4;
  const stand = new THREE.Matrix4().makeTranslation(x, foot, z).multiply(new THREE.Matrix4().makeRotationY(seed)).multiply(new THREE.Matrix4().makeScale(size, size, size));
  movePart(tree, stand);
  const { position } = tree;
  for (let v = 0; v < position.length; v += 3) {
    const low = 1 - smoothstep(position[v + 1] - foot, 0, size * ROOTS_FROM);
    if (low > 0) position[v + 1] += Math.min(hillHeight(g, position[v], position[v + 2]) - middle, 0) * low;
  }
  return { tree, tips: tips.map((t) => t.applyMatrix4(stand)) };
}

/** One hill with its trees, bushes and lanterns, in coordinates relative to the board's middle. */
function groveGeometry(g: Grove, lights: THREE.Vector3[]): THREE.BufferGeometry {
  const parts: Part[] = [makeHill(g)];
  const glow: THREE.Vector3[] = [];
  g.trees.forEach((spot, i) => {
    const { tree, tips } = plantTree(g, spot);
    parts.push(tree);
    if (i === 0 && NEAR.includes(g)) hangLanterns(parts, glow, g, tips);
  });
  if (g === GROVES[0]) secretPath(parts, glow, g);
  bushes(g).forEach(([x, z, size], i) => parts.push(leafPad(x, hillHeight(g, x, z) + size * 0.2, z, size, size * 0.6, size, i * 3.1, 8, 5)));
  const merged = mergeParts(parts);
  const top = new THREE.Vector3(g.x, HILL_TOP + canopyRoll(g.x, g.z), g.z);
  movePart(merged, matrix.makeTranslation(top.x, top.y, top.z));
  lights.push(...glow.map((at) => at.add(top)));
  return partGeometry(merged);
}

/** Only the crowns move, and very slowly, as the canopy around them does. */
const CROWN_SWAY = `
        float reach = max(position.y - ${(HILL_TOP + 4).toFixed(1)}, 0.0);
        transformed.xz += vec2(sin(uTime * 0.4 + position.x * 0.1), cos(uTime * 0.33 + position.z * 0.1)) * reach * 0.02;`;

/** Every grove, one mesh each, so the ones out of view aren't drawn. */
export function makeGroves(uniforms: Record<string, THREE.IUniform>): THREE.Group {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>${CROWN_SWAY}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.07, 0.2, 0.76, 0.93, 1.05)}`);
  };
  const group = new THREE.Group();
  const lights: THREE.Vector3[] = [];
  for (const g of GROVES) {
    const mesh = new THREE.Mesh(groveGeometry(g, lights), mat);
    mesh.renderOrder = -0.5;
    group.add(mesh);
  }
  group.add(lanternGlow(lights, uniforms, CROWN_SWAY));
  balls.clear();
  return group;
}

/** A monarch's wing: orange cells between black veins, with a black border and white spots. Hinged at the texture's left edge. */
function wingTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.beginPath();
  ctx.moveTo(4, 118);
  ctx.bezierCurveTo(60, 8, 190, -10, 248, 34);
  ctx.bezierCurveTo(250, 80, 214, 118, 150, 128);
  ctx.bezierCurveTo(186, 158, 180, 222, 112, 246);
  ctx.bezierCurveTo(70, 252, 22, 200, 4, 138);
  ctx.closePath();
  ctx.fillStyle = '#17120f';
  ctx.fill();
  ctx.fillStyle = '#e8622a';
  ctx.beginPath();
  ctx.moveTo(12, 122);
  ctx.bezierCurveTo(64, 34, 150, 22, 214, 46);
  ctx.bezierCurveTo(206, 80, 180, 104, 132, 118);
  ctx.bezierCurveTo(158, 152, 150, 200, 110, 222);
  ctx.bezierCurveTo(76, 224, 36, 182, 12, 136);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#17120f';
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  for (const [x, y, cx, cy] of [[214, 46, 120, 62], [190, 84, 120, 88], [132, 118, 80, 110], [150, 170, 84, 140], [110, 222, 70, 160], [60, 186, 46, 150]]) {
    ctx.beginPath();
    ctx.moveTo(10, 128);
    ctx.quadraticCurveTo(cx, cy, x, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff7ea';
  for (const [x, y, r] of [[232, 42, 6], [222, 66, 5], [206, 92, 5], [182, 112, 4], [166, 170, 4], [150, 208, 4], [120, 236, 4], [84, 228, 3]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** How big a wing is, how fast it beats, and how far past the board's bounds a butterfly's patch of air lies: more than it ever wanders. */
const WING = 0.36;
const FLAP_RATE = 19;
const WING_SWING = 0.85;
const OUT = 3;
const FLY_HEIGHT = 0.8;
/** Which side of the board each lives on, as an angle, so one is near whichever way you've turned. */
const HOMES = [0.1, 2.2, 4.3];

/** A few butterflies meandering in the air around the board, each over its own patch beyond the tiles. */
export class Butterflies {
  readonly group = new THREE.Group();
  private flies: { group: THREE.Group; hinges: THREE.Group[]; home: THREE.Vector3; phase: number }[] = [];
  private ahead = new THREE.Vector3();

  constructor() {
    // Spanning out along +z from the body at the origin, forewing leading toward +x.
    const wingGeometry = new THREE.PlaneGeometry(1, 1);
    wingGeometry.rotateX(-Math.PI / 2);
    wingGeometry.rotateY(Math.PI / 2);
    wingGeometry.translate(0, 0, 0.5);
    const wingMaterial = new THREE.MeshLambertMaterial({ map: wingTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
    const bodyGeometry = new THREE.CapsuleGeometry(0.035, 0.34, 3, 8);
    const bodyMaterial = new THREE.MeshLambertMaterial({ color: 0x17120f });
    HOMES.forEach((_, i) => {
      const group = new THREE.Group();
      const hinges = [1, -1].map((side) => {
        const hinge = new THREE.Group();
        hinge.scale.z = side;
        hinge.userData.side = side;
        hinge.add(new THREE.Mesh(wingGeometry, wingMaterial));
        group.add(hinge);
        return hinge;
      });
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.rotation.z = Math.PI / 2;
      group.add(body);
      group.scale.setScalar(WING);
      this.flies.push({ group, hinges, home: new THREE.Vector3(), phase: i * 17.3 });
      this.group.add(group);
    });
  }

  /** Stand each on its patch of air, just outside a square around the whole board, relative to its middle. */
  place(viewSize: number): void {
    const reach = viewSize / 2 + OUT;
    this.flies.forEach((f, i) => {
      const [c, s] = [Math.cos(HOMES[i]), Math.sin(HOMES[i])];
      // Out to the square's edge in that direction, not a circle's, so a corner of the board is never under it.
      const k = reach / Math.max(Math.abs(c), Math.abs(s));
      f.home.set(c * k, FLY_HEIGHT, s * k);
    });
  }

  update(seconds: number): void {
    for (const f of this.flies) {
      const t = seconds + f.phase;
      // Meandering, with the little dips butterflies make as they beat.
      const at = (time: number, out: THREE.Vector3) =>
        out.set(Math.sin(time * 0.37) * 1.5 + Math.sin(time * 0.91) * 0.4, Math.sin(time * 0.6) * 0.3 + Math.sin(time * 2.3) * 0.09, Math.cos(time * 0.29) * 1.7).add(f.home);
      const here = at(t, f.group.position);
      const ahead = at(t + 0.05, this.ahead);
      f.group.rotation.y = -Math.atan2(ahead.z - here.z, ahead.x - here.x);
      // Quick deep beats from nearly closed to just past flat, easing off now and then into a short glide.
      const glide = 0.45 + 0.55 * Math.max(0, Math.sin(t * 0.8 + 1)) ** 0.4;
      const angle = 0.55 + Math.sin(t * FLAP_RATE) * WING_SWING * glide;
      for (const hinge of f.hinges) hinge.rotation.x = -hinge.userData.side * angle;
    }
  }
}
