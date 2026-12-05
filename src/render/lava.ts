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
const VENT_STONE = 0x4b4144;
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

interface LavaMats {
  stream: THREE.MeshBasicMaterial;
  pool: THREE.MeshBasicMaterial;
  fall: THREE.MeshBasicMaterial;
  bed: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  cold: THREE.MeshStandardMaterial;
  runoff: THREE.MeshBasicMaterial;
  /** Runoff gone cold and dark, left on the sides of a dry bed. */
  crust: THREE.MeshStandardMaterial;
}
let MAPS: { stream: THREE.Texture; runoff: THREE.Texture; pool: THREE.Texture } | null = null;
/** Made fresh for each level, like the water's, from textures painted once. */
let MATS: LavaMats | null = null;

export function lavaMaterials(): LavaMats {
  if (MATS) return MATS;
  if (!MAPS) {
    const stream = crustTexture(17, 9, 2.6, 0.75);
    // The same picture, moving at its own pace.
    MAPS = { stream, runoff: stream.clone(), pool: crustTexture(5, 34, 1, 0.55) };
  }
  MATS = {
    stream: new THREE.MeshBasicMaterial({ map: MAPS.stream }),
    pool: new THREE.MeshBasicMaterial({ map: MAPS.pool }),
    fall: new THREE.MeshBasicMaterial({ map: MAPS.stream, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide }),
    bed: new THREE.MeshStandardMaterial({ color: BED, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: VENT_STONE, roughness: 0.85 }),
    runoff: new THREE.MeshBasicMaterial({ map: MAPS.runoff, side: THREE.DoubleSide }),
    crust: new THREE.MeshStandardMaterial({ color: BED, roughness: 1, side: THREE.DoubleSide }),
    cold: new THREE.MeshStandardMaterial({ color: 0x241f21, roughness: 1 }),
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

/**
 * A source: a dark rock basin with a lowered sill on the side it pours from, brimming with lava. One a switch
 * works wears a thick collar in its color. Built facing +x; `lava` hides while it's cut, leaving the cold basin.
 */
export function makeVent(color: number | null, turn: number): { body: THREE.Group; lava: THREE.Group } {
  const mats = lavaMaterials();
  const body = new THREE.Group();
  const face = new THREE.Group();
  face.rotation.y = turn;
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, parent: THREE.Object3D = face) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  slab(0.98, 0.18, 0.98, 0, -0.09, 0, mats.stone);
  const H = 0.62;
  slab(0.94, H, 0.16, 0, H / 2, -0.39, mats.stone);
  slab(0.94, H, 0.16, 0, H / 2, 0.39, mats.stone);
  slab(0.16, H, 0.62, -0.39, H / 2, 0, mats.stone);
  slab(0.66, 0.1, 0.62, 0.02, 0.05, 0, mats.cold);
  if (color !== null) {
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    slab(0.98, 0.15, 0.2, 0, H, -0.39, paint);
    slab(0.98, 0.15, 0.2, 0, H, 0.39, paint);
    slab(0.2, 0.15, 0.58, -0.39, H, 0, paint);
  }
  const lava = new THREE.Group();
  lava.rotation.y = turn;
  // The brimming pool, then the tongue running down over the sill into the stream.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), mats.stream);
  pool.position.set(0, 0.42, 0);
  const drop = 0.42 - LAVA_TOP;
  const run = 0.22;
  const tongue = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(drop, run), 0.62).rotateX(-Math.PI / 2), mats.stream);
  tongue.position.set(0.31 + run / 2, 0.42 - drop / 2, 0);
  tongue.rotation.z = -Math.atan2(drop, run);
  lava.add(pool, tongue);
  body.add(face, lava);
  return { body, lava };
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
