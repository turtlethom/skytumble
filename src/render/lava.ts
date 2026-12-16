// Lava (a stand-in look for the Lava Lab, 2026-12-04): glowing rock with dark crust. A still pool's crust is
// round plates that barely stir; a stream's is drawn out along the flow and drifts downstream, so a still
// frame shows which is which. Under it lies the bed, dark dry rock, seen while a stream's source is cut.
import * as THREE from 'three';

/** The lava's top and the bed's: both a little under the floor, so a stream reads as a channel. */
export const LAVA_TOP = -0.03;
const BED_TOP = -0.08;
/**
 * How long a stream takes to flow one tile: slower than water's streaks (`STREAM_FAST_MS`), as lava should be.
 * The stones it carries ride well ahead of that: at its pace, or only a bit faster, they felt slow (the user, 2026-12-04).
 */
const LAVA_MS_PER_TILE = 1600;
export const LAVA_RIDE_MS_PER_TILE = 450;
/** Runoff creeps down the sides much slower: it's a trickle, beside pools too. */
const RUNOFF_MS = 3400;
const BED = 0x3a3335;
const BED_RIM = '#6d6060';
const BED_GROOVE = '#171314';
const VENT_STONE = 0x564b4c;
/** The tile a source stands on: darker than its cone, so the cone stands out. */
const VENT_BASE = 0x2a2426;
/** The rust-red of the rock round a source's crater. */
const VENT_HOT = 0x7a3424;
/** A still pool's crust repeats every this many tiles, so its tiles join into one surface. */
const POOL_SPAN = 3;

/** Crust over glow, tiling both ways: the gaps between `count` plates glow, stretched `long` times along +x. */
function crustTexture(seed: number, count: number, long: number, glow: number): THREE.CanvasTexture {
  const size = 192;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let r = seed;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const plates = [...Array(count).keys()].map(() => [rand(), rand(), rand()]);
  const wrap = (d: number) => Math.abs(d - Math.round(d));
  const stops = [[255, 226, 120], [255, 140, 32], [222, 62, 14], [122, 30, 18]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // The edges waver, so no plate has a ruled side.
      const [u, v] = [x / size + 0.012 * Math.sin((y / size) * Math.PI * 8), y / size + 0.012 * Math.sin((x / size) * Math.PI * 6)];
      let [near, next, shade] = [9, 9, 0];
      for (const [px, py, s] of plates) {
        const d = Math.hypot(wrap(u - px) / long, wrap(v - py));
        if (d < near) [next, near, shade] = [near, d, s];
        else if (d < next) next = d;
      }
      // 0 in the crack between two plates, 1 well inside one.
      const k = Math.min(((next - near) * Math.sqrt(count)) / glow, 1) * (2.2 + shade * 0.8);
      const i = Math.min(Math.floor(k), 2);
      const f = k - i;
      const o = (y * size + x) * 4;
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = stops[i][ch] + (stops[i + 1][ch] - stops[i][ch]) * Math.min(f, 1);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * A bed tile's top (the user, 2026-12-04: "there should be a border, not just pure blackish/gray"): mottled dark
 * rock with a groove round its edge and a paler rim inside it, so a dry bed counts out tile by tile like the floor.
 */
function bedTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = BED_GROOVE;
  ctx.fillRect(0, 0, size, size);
  const [groove, rim] = [size * 0.022, size * 0.07];
  ctx.fillStyle = BED_RIM;
  ctx.fillRect(groove, groove, size - 2 * groove, size - 2 * groove);
  ctx.fillStyle = `#${BED.toString(16)}`;
  ctx.fillRect(rim, rim, size - 2 * rim, size - 2 * rim);
  let r = 29;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const s = 3 + rand() * 9;
    const [x, y] = [rim + s + rand() * (size - 2 * (rim + s)), rim + s + rand() * (size - 2 * (rim + s))];
    ctx.fillStyle = i % 2 ? 'rgba(255,235,225,0.045)' : 'rgba(0,0,0,0.1)';
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.7, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

interface LavaMats {
  stream: THREE.MeshBasicMaterial;
  pool: THREE.MeshBasicMaterial;
  fall: THREE.MeshBasicMaterial;
  /** A source's tongue of lava, seen from both sides as it runs down the cone. */
  fallSolid: THREE.MeshBasicMaterial;
  bed: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  runoff: THREE.MeshBasicMaterial;
  /** Runoff gone cold and dark, left on the sides of a dry bed. */
  crust: THREE.MeshStandardMaterial;
}
let MAPS: { stream: THREE.Texture; runoff: THREE.Texture; pool: THREE.Texture; bed: THREE.Texture } | null = null;
/** Made fresh for each level, like the water's, from textures painted once. */
let MATS: LavaMats | null = null;

export function lavaMaterials(): LavaMats {
  if (MATS) return MATS;
  if (!MAPS) {
    const stream = crustTexture(17, 9, 2.6, 0.75);
    // The same picture, moving at its own pace.
    MAPS = { stream, runoff: stream.clone(), pool: crustTexture(5, 34, 1, 0.55), bed: bedTexture() };
  }
  MATS = {
    stream: new THREE.MeshBasicMaterial({ map: MAPS.stream }),
    pool: new THREE.MeshBasicMaterial({ map: MAPS.pool }),
    fall: new THREE.MeshBasicMaterial({ map: MAPS.stream, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide }),
    fallSolid: new THREE.MeshBasicMaterial({ map: MAPS.stream, side: THREE.DoubleSide }),
    bed: new THREE.MeshStandardMaterial({ map: MAPS.bed, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: VENT_BASE, roughness: 0.9 }),
    runoff: new THREE.MeshBasicMaterial({ map: MAPS.runoff, side: THREE.DoubleSide }),
    crust: new THREE.MeshStandardMaterial({ color: BED, roughness: 1, side: THREE.DoubleSide }),
  };
  return MATS;
}

export function resetLava(): void {
  MATS = null;
}

/** The streams drift, and pools glow slowly brighter and darker. */
export function updateLava(now: number): void {
  if (!MATS) return;
  MATS.stream.map!.offset.x = -((now / LAVA_MS_PER_TILE) % 1);
  MATS.runoff.map!.offset.x = -((now / RUNOFF_MS) % 1);
  MATS.pool.color.setScalar(0.93 + 0.07 * Math.sin(now / 900));
}

const BED_BOX = new THREE.BoxGeometry(1, 0.18, 1);
{
  // Only its top wears the border: the sides take the plain rock at the picture's middle.
  const [uv, normal] = [BED_BOX.getAttribute('uv'), BED_BOX.getAttribute('normal')];
  for (let k = 0; k < uv.count; k++) if (normal.getY(k) < 0.5) uv.setXY(k, 0.5, 0.5);
}
const SURFACE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** A pool tile's piece of the shared crust. */
const POOL_SURFACES = new Map<number, THREE.BufferGeometry>();
function poolSurface(x: number, y: number): THREE.BufferGeometry {
  const [i, j] = [x % POOL_SPAN, y % POOL_SPAN];
  let g = POOL_SURFACES.get(j * POOL_SPAN + i);
  if (!g) {
    g = SURFACE.clone();
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + i) / POOL_SPAN, (uv.getY(k) + POOL_SPAN - 1 - j) / POOL_SPAN);
    POOL_SURFACES.set(j * POOL_SPAN + i, g);
  }
  return g;
}

/** One lava tile: the bed, and the lava over it, which sinks and hides while the stream is cut. `turn` is null for a pool. */
export function makeLava(x: number, y: number, turn: number | null): { bed: THREE.Object3D; lava: THREE.Group } {
  const mats = lavaMaterials();
  const bed = new THREE.Mesh(BED_BOX, mats.bed);
  bed.position.y = BED_TOP - 0.09;
  bed.receiveShadow = true;
  const lava = new THREE.Group();
  const top = new THREE.Mesh(turn === null ? poolSurface(x, y) : SURFACE, turn === null ? mats.pool : mats.stream);
  top.position.y = LAVA_TOP;
  if (turn !== null) top.rotation.y = turn;
  lava.add(top);
  return { bed, lava };
}

/** The shore: how far the ground round lava reaches in over it, on average, and how much that wanders. */
const SHORE = 0.1;
const SHORE_WANDER = 0.045;
/** How far apart the points the shore's line is traced through are. */
const SHORE_STEPS = 18;
/** The runoff over an edge: how far it bulges out, its shortest and longest drips, and the true end of a stream. */
const RUNOFF_OUT = 0.05;
const RUNOFF_MIN = 0.1;
const RUNOFF_MAX = 0.62;
const POUR_LENGTH = 2.6;

/** Smooth noise over the board, 0 to 1. Read at world points, so lines drawn with it run on from tile to tile. */
function noise(x: number, z: number): number {
  const hash = (i: number, j: number) => Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - i), ease(z - j)];
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

/** What lies on the neighbouring tile at an offset: ground the shore grows from, open air, or more lava (or the source feeding it). */
export type LavaSide = 'land' | 'air' | 'lava';

/**
 * A lava tile's surroundings (the user, 2026-12-04: no stone edge like the water's, but "a more natural looking
 * border", wider, in the texture of the tiles beside it, "with runoff on the adjacent air tiles"). The ground
 * next to it reaches in over the lava to a wandering line, rounded at the corners; toward open air there is no
 * shore, and the lava spills over in drips. `pour` is the side a stream ends on, where it falls away instead.
 */
export function makeShore(x: number, y: number, side: (dx: number, dz: number) => LavaSide, pour: { dx: number; dy: number } | null): { top: THREE.BufferGeometry; slope: THREE.BufferGeometry; spill: THREE.BufferGeometry[]; fall: THREE.BufferGeometry | null } {
  const land: [number, number][] = [];
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) if ((dx || dz) && side(dx, dz) === 'land') land.push([dx, dz]);
  /** Above zero on land, below it over lava. Distances blend, so the shore rounds where two sides meet. */
  const ground = (px: number, pz: number): number => {
    let near = 0;
    for (const [dx, dz] of land) near += Math.exp(-Math.hypot(Math.max(Math.abs(px - dx) - 0.5, 0), Math.max(Math.abs(pz - dz) - 0.5, 0)) * 18);
    if (!near) return -1;
    return SHORE + SHORE_WANDER * 2 * (noise((x + px) * 3.1 + 40, (y + pz) * 3.1 + 40) - 0.5) + Math.log(near) / 18;
  };

  const top: number[] = [];
  const uv: number[] = [];
  const slope: number[] = [];
  type P = [number, number];
  /** Where the bank meets the lava below a point on the shore's line: a little further out from the ground. */
  const foot = ([px, pz]: P): P => {
    const e = 0.01;
    const [gx, gz] = [ground(px + e, pz) - ground(px - e, pz), ground(px, pz + e) - ground(px, pz - e)];
    const len = Math.hypot(gx, gz) || 1;
    return [Math.min(Math.max(px - (gx / len) * 0.035, -0.5), 0.5), Math.min(Math.max(pz - (gz / len) * 0.035, -0.5), 0.5)];
  };
  const wall = (a: P, b: P, a2: P, b2: P, bottom: number) =>
    slope.push(a[0], 0, a[1], a2[0], bottom, a2[1], b[0], 0, b[1], b[0], 0, b[1], a2[0], bottom, a2[1], b2[0], bottom, b2[1]);
  const at = (k: number) => k / SHORE_STEPS - 0.5;
  const g = [...Array(SHORE_STEPS + 1).keys()].map((j) => [...Array(SHORE_STEPS + 1).keys()].map((i) => ground(at(i), at(j))));
  for (let j = 0; j < SHORE_STEPS && land.length; j++) {
    for (let i = 0; i < SHORE_STEPS; i++) {
      // Walk round the little square, keeping the part that's land and the two points where the line crosses it.
      const corners: [number, number][] = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
      const poly: P[] = [];
      const line: P[] = [];
      corners.forEach(([ci, cj], k) => {
        const [ni, nj] = corners[(k + 1) % 4];
        const [va, vb] = [g[cj][ci], g[nj][ni]];
        if (va > 0) poly.push([at(ci), at(cj)]);
        if (va > 0 === vb > 0) return;
        const t = va / (va - vb);
        const p: P = [at(ci) + (at(ni) - at(ci)) * t, at(cj) + (at(nj) - at(cj)) * t];
        poly.push(p);
        line.push(p);
      });
      for (let k = 1; k + 1 < poly.length; k++) {
        for (const p of [poly[0], poly[k], poly[k + 1]]) {
          top.push(p[0], 0, p[1]);
          uv.push(p[0] + 0.5, 0.5 - p[1]);
        }
      }
      if (line.length === 2) wall(line[0], line[1], foot(line[0]), foot(line[1]), BED_TOP - 0.01);
      // Its sides are closed, as deep as a floor tile: they show over open air, and keep the glow under the
      // shore from shining out of the seams.
      for (let k = 0; k < poly.length; k++) {
        const [a, b] = [poly[k], poly[(k + 1) % poly.length]];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const on = (p: P) => Math.abs((dx ? p[0] * dx : p[1] * dz) - 0.5) < 1e-6;
          if (!on(a) || !on(b) || side(dx, dz) === 'lava') continue;
          top.push(a[0], 0, a[1], a[0], -0.18, a[1], b[0], 0, b[1], b[0], 0, b[1], a[0], -0.18, a[1], b[0], -0.18, b[1]);
          for (let n = 0; n < 6; n++) uv.push(0.5, 0.5);
        }
      }
    }
  }

  const spill: THREE.BufferGeometry[] = [];
  let fall: THREE.BufferGeometry | null = null;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (side(dx, dz) !== 'air') continue;
    const ends = !!pour && pour.dx === dx && pour.dy === dz;
    const sheet = runoff(x, y, dx, dz, ends, ground, side);
    if (ends) fall = sheet;
    else spill.push(sheet);
  }
  const geometry = (points: number[], uvs?: number[]) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    if (uvs) b.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    b.computeVertexNormals();
    return b;
  };
  return { top: geometry(top, uv), slope: geometry(slope), spill, fall };
}

/** Lava going over one side of its tile: round the lip, then down in drips of uneven length, or falling away where a stream ends. */
function runoff(x: number, y: number, dx: number, dz: number, ends: boolean, ground: (px: number, pz: number) => number, side: (dx: number, dz: number) => LavaSide): THREE.BufferGeometry {
  const [across, down] = [28, ends ? 10 : 9];
  // Along the side, so that the sheet's outside faces out.
  const [ax, az] = [dz, -dx];
  const [position, uv, color, index]: number[][] = [[], [], [], []];
  for (let i = 0; i <= across; i++) {
    const s = i / across - 0.5;
    const [ex, ez] = [dx * 0.5 + ax * s, dz * 0.5 + az * s];
    // Nothing runs over the shore; right beside it, only a little does.
    const wet = Math.min(Math.max(-ground(ex, ez) / 0.1, 0), 1);
    const n = noise((x + ex) * 5.3, (y + ez) * 5.3);
    const length = ends ? POUR_LENGTH : RUNOFF_MIN + (RUNOFF_MAX - RUNOFF_MIN) * n * n * (3 - 2 * n) * (0.35 + 0.65 * noise((x + ex) * 1.7 + 9, (y + ez) * 1.7));
    for (let j = 0; j <= down; j++) {
      // The first rows go round the lip, the rest straight down, thinning to the drip's end.
      const lip = [[-0.05, 0.001], [0.01, -0.004], [0.75, -0.03], [1, -0.07]][j];
      const k = Math.max(j - 3, 0) / (down - 3);
      const out = wet * RUNOFF_OUT * (lip ? lip[0] : ends ? 1 : Math.sqrt(1 - k * 0.8));
      const drop = wet * (lip ? lip[1] : -0.07 - (length - 0.07) * k);
      // Round an outside corner the two sides' sheets meet.
      const corner = Math.abs(s) === 0.5 && side(Math.sign(s) * ax, Math.sign(s) * az) === 'air' ? Math.sign(s) * out : 0;
      position.push(ex + dx * out + ax * corner, LAVA_TOP + drop, ez + dz * out + az * corner);
      uv.push(0.02 - drop, s + 0.5);
      color.push(1, 1, 1, ends ? Math.max(1 - k * 1.1, 0) : 1);
      if (i < across && j < down) {
        const p = i * (down + 1) + j;
        index.push(p, p + 1, p + down + 1, p + 1, p + down + 2, p + down + 1);
      }
    }
  }
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  b.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  b.setIndex(index);
  b.computeVertexNormals();
  return b;
}

/** How far the lava sinks as it drains away: just under the bed. */
export const LAVA_DRAIN = LAVA_TOP - BED_TOP + 0.02;
/** How far a source's lava sinks when cut: down past its basin's floor, the spill over the sill with it. */
export const VENT_DRAIN = 0.3;

/** The source's basin: its floor (seen once its lava has sunk), the brim its lava fills to, its walls' height and its sill's. */
const BASIN_FLOOR = 0.14;
const VENT_BRIM = 0.4;
const VENT_WALL = 0.52;
const VENT_SILL = 0.33;

/**
 * A slab of rough rock: a box whose faces are broken up and jittered by where they are (`at`, its centre), so
 * every source is its own and slabs that meet still close. Each face is one shade of basalt, rust-red toward
 * the top (`hot`), where the heat is.
 */
function rockSlab(w: number, h: number, d: number, at: [number, number, number], rough: number, hot: number, color: number | null = null): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(w, h, d, Math.max(Math.round(w / 0.12), 1), Math.max(Math.round(h / 0.12), 1), Math.max(Math.round(d / 0.12), 1)).translate(...at);
  const flat = box.toNonIndexed();
  const pos = flat.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    // Nothing moves below the tile's top: the slabs stand flat on it.
    if (y < 0.005) continue;
    const j = (k: number) => rough * (noise(x * 11 + k * 3.1, z * 11 + y * 7 + k * 5.3) - 0.5);
    // The top is the most broken: a jagged rim.
    pos.setXYZ(i, x + j(1), y + j(2) * (y > at[1] + h / 2 - 0.01 ? 2.2 : 0.6), z + j(3));
  }
  flat.computeVertexNormals();
  const colors: number[] = [];
  const [cool, warm, c] = [new THREE.Color(color ?? VENT_STONE), new THREE.Color(VENT_HOT), new THREE.Color()];
  for (let f = 0; f < pos.count; f += 3) {
    const y = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const shade = color === null ? 0.55 + 0.8 * noise(pos.getX(f) * 23 + 7, pos.getZ(f) * 23 + y * 7) : 0.85 + 0.25 * noise(pos.getX(f) * 19, pos.getZ(f) * 19);
    c.lerpColors(cool, warm, color === null ? hot * Math.max((y - 0.25) / 0.3, 0) : 0).multiplyScalar(shade);
    for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
  }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return flat;
}

/**
 * A source (the user, 2026-12-04: "more rocky and volcanic", then "somewhat rectangular", with the lava's way out
 * "wider"): a square basin of rough basalt, jagged along its top and rust-red near it, open in front over a low
 * sill nearly as wide as the basin. Its lava brims, spills over the sill and runs down the front into the stream.
 * One a switch works wears its color along the tops of its walls. Built facing +x; `lava` sinks into the basin
 * and hides while it's cut.
 */
export function makeVent(color: number | null, turn: number, seed = 0): { body: THREE.Group; lava: THREE.Group } {
  const mats = lavaMaterials();
  const body = new THREE.Group();
  const face = new THREE.Group();
  face.rotation.y = turn;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 0.98), mats.stone);
  base.position.y = -0.09;
  base.receiveShadow = true;
  // The rock's jitter follows the board, so two sources side by side differ; the face group turns it to the flow.
  const o = seed * 0.37;
  const wall = VENT_WALL;
  const slabs = [
    rockSlab(0.17, wall, 0.94, [-0.385 + o, wall / 2, 0], 0.05, 0.8),
    rockSlab(0.94, wall, 0.17, [o, wall / 2, -0.385], 0.05, 0.8),
    rockSlab(0.94, wall, 0.17, [o, wall / 2, 0.385], 0.05, 0.8),
    rockSlab(0.17, VENT_SILL, 0.62, [0.38 + o, VENT_SILL / 2, 0], 0.025, 0.9),
    rockSlab(0.62, BASIN_FLOOR, 0.62, [o, BASIN_FLOOR / 2, 0], 0.02, 0),
  ].map((g) => g.translate(-o, 0, 0));
  const rock = new THREE.Mesh(mergeFlat(slabs), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  rock.castShadow = rock.receiveShadow = true;
  face.add(rock);
  if (color !== null) {
    const collar = [
      rockSlab(0.2, 0.13, 0.98, [-0.39 + o, wall + 0.05, 0], 0.025, 0, color),
      rockSlab(0.98, 0.13, 0.2, [o, wall + 0.05, -0.39], 0.025, 0, color),
      rockSlab(0.98, 0.13, 0.2, [o, wall + 0.05, 0.39], 0.025, 0, color),
    ].map((g) => g.translate(-o, 0, 0));
    const band = new THREE.Mesh(mergeFlat(collar), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true }));
    band.castShadow = true;
    face.add(band);
  }
  const lava = new THREE.Group();
  lava.rotation.y = turn;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2), mats.stream);
  pool.position.set(-0.03, VENT_BRIM, 0);
  {
    // In tiles along the flow, as the spill is, so the crust runs on over the sill without a seam.
    const [p, uv] = [pool.geometry.getAttribute('position'), pool.geometry.getAttribute('uv')];
    for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) - 0.03 - 0.25, 0.5 + p.getZ(k));
  }
  // The spill: over the sill, then down the basin's front, as wide as its opening and widening to the stream. It
  // hugs the front, inside the tile, so as it sinks it slides down into the tile's base and none of it shows.
  const path: [number, number, number][] = [[0.25, VENT_BRIM, 0.3], [0.33, VENT_BRIM + 0.02, 0.3], [0.42, VENT_SILL + 0.075, 0.305], [0.47, VENT_SILL + 0.02, 0.31], [0.488, VENT_SILL - 0.06, 0.32], [0.489, 0.03, 0.33], [0.5, LAVA_TOP, 0.34]];
  const points: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let along = 0;
  path.forEach(([x, y, w], i) => {
    if (i) along += Math.hypot(x - path[i - 1][0], y - path[i - 1][1]);
    points.push(x, y, -w, x, y, w);
    // In tiles, like the stream's, so its crust runs on into the stream at the same size.
    uv.push(along, 0.5 - w, along, 0.5 + w);
    if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  });
  const spillGeo = new THREE.BufferGeometry();
  spillGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  spillGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  spillGeo.setIndex(index);
  lava.add(pool, new THREE.Mesh(spillGeo, mats.fallSolid));
  body.add(base, face, lava);
  return { body, lava };
}

/** Flat-shaded pieces, each already in place, as one geometry: one draw for a source's rock. */
function mergeFlat(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const [pos, nor, col]: number[][] = [[], [], []];
  for (const g of parts) {
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    col.push(...(g.getAttribute('color').array as Float32Array));
    g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return m;
}

const FLAMES = 18;
/** Flames for a burning block: low-poly tongues, set round it by `playFlames`. */
export function makeFlames(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(0.14, 0.55, 6).translate(0, 0.25, 0);
  for (let i = 0; i < FLAMES; i++) {
    const color = [0xffd257, 0xff8a24, 0xf04e16][i % 3];
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false })));
  }
  return g;
}

/** The flames at `t` (0 to 1) of a burn over a block covering `w` by `d`: up fast, licking, then gone. */
export function playFlames(g: THREE.Group, t: number, w: number, d: number, height: number): void {
  const size = Math.min(t * 5, 1) * Math.min((1 - t) * 2.5, 1);
  g.children.forEach((f, i) => {
    // Every third stands on top and sinks with the block; the rest lick up round its foot, clear of its faces.
    const a = (i / FLAMES) * Math.PI * 2;
    const top = i % 3 === 0;
    const out = top ? 0.28 : 0.62;
    const c = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    f.position.set((Math.cos(a) / c) * (w - 1 + 2 * out) * 0.5, top ? height * (1 - Math.max((t - 0.3) / 0.7, 0) ** 2) - 0.05 : 0, (Math.sin(a) / c) * (d - 1 + 2 * out) * 0.5);
    const lick = 0.8 + 0.4 * Math.sin(t * 34 + i * 2.1);
    f.scale.set(Math.max(size, 0.001), Math.max(size * lick * 1.7, 0.001), Math.max(size, 0.001));
    ((f as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * size;
  });
}

/** How long the smoke off a bed just cut lasts: it's only there to be noticed, and nothing waits for it. */
export const SMOKE_MS = 1500;
const PUFFS = 4;
const SMOKE_PALE = new THREE.Color(0xe4ddd8);
const SMOKE_DARK = new THREE.Color(0x8b8280);
let PUFF: THREE.CanvasTexture | null = null;
/**
 * One material for every puff, never disposed: a material thrown away with its last puff took its compiled
 * shader with it, and the next puff stalled a frame building it again (the user: 60 fps down to 22, 2026-12-12).
 */
let SMOKE_MAT: THREE.MeshBasicMaterial | null = null;

/** A soft round puff, thinning out to nothing at its edge. */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.17)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export interface Smoke {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Show it at `t` (0 to 1), its puffs facing the camera. */
  play: (t: number, camera: THREE.Camera) => void;
  dispose: () => void;
}

/** Smoke curling off the rock where lava has just drained (the user, 2026-12-04): a few puffs a tile, all in one mesh. */
export function makeSmoke(cells: { x: number; y: number }[]): Smoke {
  PUFF ??= puffTexture();
  const puffs = cells.flatMap((c) => [...Array(PUFFS).keys()].map((i) => {
    const r = (k: number) => noise(c.x * 7.3 + i * 3.7 + k * 11.1, c.y * 5.9 + i * 8.3 + k * 4.7);
    // One in each quarter of the tile, so every tile smokes however the numbers fall.
    return { x: c.x + (i % 2 ? 0.23 : -0.23) + (r(1) - 0.5) * 0.3, z: c.y + (i > 1 ? 0.23 : -0.23) + (r(2) - 0.5) * 0.3, wait: r(3) * 0.35, rise: 0.55 + r(4) * 0.5, size: 0.27 + r(5) * 0.2, sway: r(6) * 6.28 };
  }));
  const position = new THREE.BufferAttribute(new Float32Array(puffs.length * 12), 3);
  const color = new THREE.BufferAttribute(new Float32Array(puffs.length * 16), 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', position);
  geo.setAttribute('color', color);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(puffs.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geo.setIndex(puffs.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
  SMOKE_MAT ??= new THREE.MeshBasicMaterial({ map: PUFF, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, SMOKE_MAT);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const [right, up, tint] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const play = (t: number, camera: THREE.Camera) => {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    puffs.forEach((p, i) => {
      const k = Math.min(Math.max((t - p.wait) / (1 - 0.35), 0), 1);
      const size = p.size * (0.7 + 1.1 * k);
      // Drawn out upward as it climbs, so it reads as a wisp rather than a ball.
      const tall = size * (1.1 + 0.7 * k);
      const [x, y, z] = [p.x + Math.sin(p.sway + k * 3) * 0.09 * k, 0.04 + p.rise * (1 - (1 - k) ** 2), p.z];
      // Quick to show, slow to thin out; darker at first, close to the rock.
      const alpha = 0.6 * Math.min(k * 6, 1) * (1 - k) ** 1.3;
      tint.lerpColors(SMOKE_DARK, SMOKE_PALE, Math.min(k * 2, 1));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => {
        position.setXYZ(i * 4 + j, x + right.x * a * size + up.x * b * tall, y + right.y * a * size + up.y * b * tall, z + right.z * a * size + up.z * b * tall);
        color.setXYZW(i * 4 + j, tint.r, tint.g, tint.b, alpha);
      });
    });
    position.needsUpdate = color.needsUpdate = true;
  };
  return { mesh, play, dispose: () => { mesh.removeFromParent(); geo.dispose(); } };
}
