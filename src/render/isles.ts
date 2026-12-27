import * as THREE from 'three';
import { fbm, noise2, seeded } from './scenery';

/**
 * Coral Cay's floating islands: a green hill whose spring tumbles over rocks into a pool, and a creek winding from it through
 * the sand, over the edge and down to the sea. The ground is one height map with the water's bed dug into it, so every shore
 * is where the water meets the sand; the water, the falls and the splash are shaders. Local y = 0 is about the sand; +u runs
 * from the hill to the fall. All that's solid is one mesh, the palms' crowns another, swaying by the `sway` attribute.
 */

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;
const col = (hex: number) => new THREE.Color(hex);
const [SAND, SAND_DARK, WET, BED, GRASS, LUSH, DRY, MOSS] = [0xefd49a, 0xd6b272, 0xb08c58, 0xe9dcae, 0x74b04c, 0x3f8a3a, 0x9cbb58, 0x5a8a42].map(col);
const [ROCK, ROCK_LIGHT, ROCK_DARK, STONE, STONE_DARK] = [0xb58658, 0xd9ae7a, 0x7c5638, 0xaaa092, 0x7b7469].map(col);
const [BARK, BARK_DARK, HUSK, NUT, THATCH, THATCH_DARK, WOOD] = [0xa58a68, 0x6f573e, 0xb89a5c, 0x6b4a2a, 0xd2b06c, 0x9c7a42, 0x8a6240].map(col);
const FRONDS = [0x3f9440, 0x56a946, 0x2f7f3c, 0x6fb84c].map(col);
const LEAVES = [0x2f7f3e, 0x3f9648, 0x57a84a].map(col);
const FLOWERS = [0xf0567e, 0xffd45a, 0xffffff, 0xf58a4a].map(col);

/** Numbers a corner has here: where it is, which way it faces, its color, how far the wind moves it. */
const EACH = 10;

/** Triangles with a flat color each, and how far the wind moves each corner, kept in one array: islands are built as a level loads. */
class Soup {
  private data = new Float32Array(3000 * EACH);
  private used = 0;

  private room(more: number): void {
    if (this.used + more <= this.data.length) return;
    const bigger = new Float32Array(Math.max(this.data.length * 2, this.used + more));
    bigger.set(this.data);
    this.data = bigger;
  }

  /** One corner: [x, y, z, how far it sways]. */
  corner(p: number[], nx: number, ny: number, nz: number, red: number, green: number, blue: number): void {
    this.room(EACH);
    const { data } = this;
    let o = this.used;
    data[o++] = p[0];
    data[o++] = p[1];
    data[o++] = p[2];
    data[o++] = nx;
    data[o++] = ny;
    data[o++] = nz;
    data[o++] = red;
    data[o++] = green;
    data[o++] = blue;
    data[o++] = p[3] ?? 0;
    this.used = o;
  }

  tri(a: number[], b: number[], c: number[], k: THREE.Color, lift = 1): void {
    const [ux, uy, uz] = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const [vx, vy, vz] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= long;
    ny /= long;
    nz /= long;
    this.corner(a, nx, ny, nz, k.r * lift, k.g * lift, k.b * lift);
    this.corner(b, nx, ny, nz, k.r * lift, k.g * lift, k.b * lift);
    this.corner(c, nx, ny, nz, k.r * lift, k.g * lift, k.b * lift);
  }

  quad(a: number[], b: number[], c: number[], d: number[], k: THREE.Color, lift = 1): void {
    this.tri(a, b, c, k, lift);
    this.tri(a, c, d, k, lift);
  }

  /** Another's triangles, turned about y, sized and moved. */
  add(o: Soup, x: number, y: number, z: number, turn: number, size: number, lift = 1): void {
    const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
    this.room(o.used);
    const { data } = this;
    const from = o.data;
    for (let i = 0, to = this.used; i < o.used; i += EACH, to += EACH) {
      data[to] = x + from[i] * c + from[i + 2] * s;
      data[to + 1] = y + from[i + 1] * size;
      data[to + 2] = z - from[i] * s + from[i + 2] * c;
      data[to + 3] = (from[i + 3] * c + from[i + 5] * s) / size;
      data[to + 4] = from[i + 4];
      data[to + 5] = (from[i + 5] * c - from[i + 3] * s) / size;
      for (let n = 6; n < 9; n++) data[to + n] = from[i + n] * lift;
      data[to + 9] = from[i + 9] * size;
    }
    this.used += o.used;
  }

  /** A boulder, or with a leaf color a clump of leaves. */
  lump(x: number, y: number, z: number, sx: number, sy: number, seed: number, light: THREE.Color, dark: THREE.Color): void {
    const ball = sx < 0.5 ? PEBBLE : BALL;
    const at = (i: number) => {
      const [px, py, pz] = [ball[i * 3], ball[i * 3 + 1], ball[i * 3 + 2]];
      const f = 0.8 + 0.32 * Math.abs(Math.sin(px * 9.7 + py * 6.1 + pz * 17.3 + seed));
      return [x + px * sx * f, y + py * sy * f, z + pz * sx * f];
    };
    const mixed = new THREE.Color();
    for (let i = 0; i * 3 < ball.length; i += 3) {
      const up = (ball[i * 3 + 1] + ball[i * 3 + 4] + ball[i * 3 + 7]) / 3;
      this.tri(at(i), at(i + 1), at(i + 2), mixed.copy(dark).lerp(light, clamp(0.5 + up * 0.8, 0, 1)), 0.93 + 0.14 * Math.abs(Math.sin(i * 1.7 + seed)));
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const all = new THREE.InterleavedBuffer(this.data.slice(0, this.used), EACH);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(all, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(all, 3, 3));
    g.setAttribute('color', new THREE.InterleavedBufferAttribute(all, 3, 6));
    g.setAttribute('sway', new THREE.InterleavedBufferAttribute(all, 1, 9));
    return g;
  }
}
const BALL = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
const PEBBLE = new THREE.IcosahedronGeometry(1, 0).attributes.position.array;

/** A palm's crown: feathered fronds arching out and down, each a rib with leaflets either side, dry ones hanging under them, coconuts. */
function crown(seed: number): THREE.BufferGeometry {
  const s = new Soup();
  const rnd = seeded(seed);
  const frond = (turn: number, len: number, rise: number, fall: number, k: THREE.Color, wind: number) => {
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const LEAF = 11;
    const rib = (t: number) => [t * len * (1 - 0.18 * t * t), rise * t - fall * t * t];
    const at = (t: number, along: number, side: number, down: number) => {
      const [out, y] = rib(t);
      return [(out + along) * c - side * n, y - down, (out + along) * n + side * c, wind * t * t];
    };
    for (let i = 0; i < LEAF; i++) {
      const [t, t1] = [0.1 + (i / LEAF) * 0.9, 0.1 + ((i + 1) / LEAF) * 0.9];
      const long = len * 0.34 * Math.sin(Math.PI * (0.16 + 0.8 * t)) ** 0.8;
      s.quad(at(t, 0, -0.045, 0), at(t1, 0, -0.03, 0), at(t1, 0, 0.03, 0), at(t, 0, 0.045, 0), k, 1.25);
      for (const side of [1, -1]) s.tri(at(t, 0, 0, 0), at(t1 + 0.015, 0, 0, 0), at(t, long * 0.62, side * long, long * 0.34), k, (side > 0 ? 1.06 : 0.88) * (0.92 + 0.16 * (i % 2)));
    }
  };
  for (let i = 0; i < 9; i++) frond((i / 9) * TAU + rnd() * 0.3, 3.3 + rnd() * 0.7, 1 + rnd() * 0.5, 2.6 + rnd() * 0.7, FRONDS[i % 3], 0.3);
  for (let i = 0; i < 5; i++) frond((i / 5) * TAU + 0.5 + rnd() * 0.3, 2.5 + rnd() * 0.5, 2.3 + rnd() * 0.4, 2.2, FRONDS[1 + (i % 3)], 0.24);
  for (let i = 0; i < 3; i++) frond(i * 2.2 + rnd(), 2.1, -0.6, 2.2, HUSK, 0.1);
  for (let i = 0; i < 5; i++) s.lump(Math.cos(i * 1.3) * 0.3, -0.24 - (i % 2) * 0.12, Math.sin(i * 1.3) * 0.3, 0.21, 0.23, i, NUT, BARK_DARK);
  return s.geometry();
}

/** A trunk from (x, y, z), flared at its foot, ringed, curving up to its crown: where that sits. */
function trunk(s: Soup, x: number, y: number, z: number, height: number, lean: number, way: number): number[] {
  const [ROUND, UP] = [7, 13];
  const at = (i: number, j: number, wide: number) => {
    const t = j / UP;
    const out = lean * (t * 0.35 + t * t * 0.65);
    const r = (0.3 - 0.12 * t + 0.26 * Math.exp(-t * 9)) * wide;
    const a = (i / ROUND) * TAU;
    return [x + Math.cos(way) * out + Math.cos(a) * r, y - 0.2 + t * (height + 0.2), z + Math.sin(way) * out + Math.sin(a) * r];
  };
  const k = new THREE.Color();
  for (let j = 0; j < UP; j++)
    // Each length a little wider at its top, as the old fronds left it.
    for (let i = 0; i < ROUND; i++) s.quad(at(i, j, 0.94), at(i, j + 1, 1.12), at(i + 1, j + 1, 1.12), at(i + 1, j, 0.94), k.copy(j % 2 ? BARK : BARK_DARK).lerp(BARK, 0.45), 0.92 + 0.12 * (i % 2));
  return [x + Math.cos(way) * lean, y + height, z + Math.sin(way) * lean];
}

/** A thatched hut on stilts, its door towards +x. */
function hut(): Soup {
  const s = new Soup();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: THREE.Color) => {
    s.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], k, 1.1);
    s.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k);
    s.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k, 0.85);
    s.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k, 0.95);
    s.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k, 0.8);
  };
  for (const x of [-1.05, 1.5]) for (const z of [-0.95, 0.95]) box(x - 0.08, x + 0.08, -0.6, 0.55, z - 0.08, z + 0.08, BARK_DARK);
  for (let i = 0; i < 7; i++) box(-1.2 + i * 0.41, -0.83 + i * 0.41, 0.5, 0.6, -1.1, 1.1, i % 2 ? WOOD : BARK);
  for (let i = 0; i < 8; i++) for (const z of [-0.9, 0.86]) box(-1.05 + i * 0.24, -0.84 + i * 0.24, 0.6, 1.9, z, z + 0.05, i % 2 ? THATCH_DARK : HUSK);
  for (let i = 0; i < 7; i++) {
    box(-1.08, -1.03, 0.6, 1.9, -0.88 + i * 0.25, -0.66 + i * 0.25, i % 2 ? THATCH_DARK : HUSK);
    if (i < 2 || i > 4) box(0.84, 0.89, 0.6, 1.9, -0.88 + i * 0.25, -0.66 + i * 0.25, i % 2 ? THATCH_DARK : HUSK);
  }
  // Thatch in three ragged courses.
  for (let j = 0; j < 3; j++) {
    const [r0, r1, y0, y1] = [2.05 - j * 0.6, 1.3 - j * 0.6, 1.72 + j * 0.52, 2.5 + j * 0.52];
    for (let i = 0; i < 22; i++) {
      const [a, b] = [(i / 22) * TAU, ((i + 1) / 22) * TAU];
      const rag = r0 + (i % 3) * 0.07;
      s.quad([Math.cos(a) * rag * 1.12, y0 - (i % 2) * 0.1, Math.sin(a) * rag], [Math.cos(a) * Math.max(0.04, r1) * 1.12, y1, Math.sin(a) * Math.max(0.04, r1)], [Math.cos(b) * Math.max(0.04, r1) * 1.12, y1, Math.sin(b) * Math.max(0.04, r1)], [Math.cos(b) * rag * 1.12, y0, Math.sin(b) * rag], i % 3 ? THATCH : THATCH_DARK, 0.94 + 0.1 * (i % 2));
    }
  }
  return s;
}

/** A dugout canoe drawn up on the sand, pointing along x. */
function canoe(): Soup {
  const s = new Soup();
  const N = 10;
  const rim = (i: number, side: number, k: number, y: number) => {
    const t = (i / N) * 2 - 1;
    return [t * 1.7, y + 0.28 * t ** 4, side * 0.42 * k * Math.sqrt(Math.max(0, 1 - t ** 4))];
  };
  for (let i = 0; i < N; i++)
    for (const side of [1, -1]) {
      s.quad(rim(i, side, 0.45, 0.05), rim(i + 1, side, 0.45, 0.05), rim(i + 1, side, 1, 0.5), rim(i, side, 1, 0.5), WOOD, side > 0 ? 1.1 : 0.85);
      s.quad(rim(i, side, 0.8, 0.5), rim(i + 1, side, 0.8, 0.5), rim(i + 1, 0, 0, 0.16), rim(i, 0, 0, 0.16), BARK_DARK, 1.1);
      s.quad(rim(i, side, 1, 0.5), rim(i + 1, side, 1, 0.5), rim(i + 1, side, 0.8, 0.5), rim(i, side, 0.8, 0.5), THATCH);
    }
  for (const x of [-0.6, 0.6]) s.quad([x - 0.12, 0.47, -0.36], [x - 0.12, 0.47, 0.36], [x + 0.12, 0.47, 0.36], [x + 0.12, 0.47, -0.36], THATCH_DARK);
  return s;
}

/** The lay of an island's land and water, in (u, v): u from its hill to its fall, v across. */
export function makeIsle(radius: number, seed: number) {
  const rnd = seeded(seed);
  const [p1, p2, p3, bend] = [rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() < 0.5 ? 1 : -1];
  const rough = noise2(400 + seed);
  /** Its outline, `a` from the way the fall goes. */
  const edge = (a: number) => radius * (1 + 0.1 * Math.sin(a * 2 + p1) + 0.07 * Math.sin(a * 3 + p2) + 0.03 * Math.sin(a * 7 + p3));
  const lip = edge(0);
  const pool = { u: radius * 0.2, long: radius * 0.33, wide: radius * 0.36 };
  /** The middle of the creek, winding, and straight again at the lip. */
  const middle = (u: number) => {
    const t = clamp((u - pool.u) / (lip - pool.u), 0, 1);
    return bend * radius * 0.085 * Math.sin(t * TAU) * smoothstep(t, 0, 0.3);
  };
  const creek = (u: number) => 0.72 + 0.26 * smoothstep(u, lip - 2, lip) + 0.12 * Math.sin(u * 1.9 + p3);
  /** How far a point is from the water's edge: below 0, in it. */
  const shore = (u: number, v: number) => {
    const a = Math.atan2(v, u - pool.u);
    const ragged = 1 + 0.13 * Math.sin(a * 2 + p2) + 0.09 * Math.sin(a * 3 + p1) + 0.04 * Math.sin(a * 6 + p3);
    const still = (Math.sqrt(((u - pool.u) / pool.long) ** 2 + (v / pool.wide) ** 2) / ragged - 1) * pool.wide;
    if (u < pool.u) return still;
    const run = Math.abs(v - middle(u)) - creek(u);
    // The creek leaves the pool without a corner.
    const near = Math.max(0, 0.9 - Math.abs(still - run)) / 0.9;
    return Math.min(still, run) - near * near * 0.22;
  };
  /** The water's own height: the pool lies level, the creek runs down to the lip. */
  const level = (u: number) => 0.1 - 0.4 * smoothstep(u, pool.u + pool.long, lip);
  const ground = (u: number, v: number) => {
    const out = Math.sqrt(u * u + v * v) / edge(Math.atan2(v, u));
    const hill = radius * 0.3 * Math.exp(-(((u + radius * 0.48) / (radius * 0.36)) ** 2) - (v / (radius * 0.52)) ** 2);
    const land = 0.55 + hill + (fbm(rough, u * 0.4 + 30, v * 0.4 + 30, 2) - 0.5) * 0.7 - 0.75 * smoothstep(out, 0.8, 1) ** 2;
    const m = shore(u, v);
    const top = level(u);
    if (m < 0) return top - Math.min(1.1, -m * 0.55);
    // A beach shelving up to the land.
    return Math.min(land, top + 0.02 + m * 0.3 + Math.max(0, m - 1) ** 2 * 1.2);
  };
  return { edge, lip, pool, middle, creek, shore, level, ground, spring: pool.u - pool.long * 0.93 };
}

export interface IsleParts {
  solid: THREE.BufferGeometry;
  /** Its palms' crowns, all alike on one island: the shape and where each sits. */
  crown: THREE.BufferGeometry;
  crowns: THREE.Matrix4[];
  water: THREE.BufferGeometry;
  /** Where the creek leaves the edge: how far out, how high, how wide. */
  lip: { out: number; y: number; wide: number };
  /** The spring's own little fall into the pool. */
  spring: { out: number; y: number; drop: number; wide: number };
}

/** The palms' crowns, shared by every island (built once). */
const crowns: THREE.BufferGeometry[] = [];

/** Build an island, its fall towards `fallAngle`. `kind`: 0 has a hut on it, 1 a canoe. */
export function buildIsle(radius: number, depth: number, seed: number, fallAngle: number, kind: number): IsleParts {
  const isle = makeIsle(radius, seed);
  const { edge, lip, pool, shore, level, ground } = isle;
  const rnd = seeded(seed + 500);
  const [c, s] = [Math.cos(fallAngle), Math.sin(fallAngle)];
  const place = (u: number, v: number, y: number, w = 0) => [u * c - v * s, y, u * s + v * c, w];
  const soup = new Soup();
  const blot = noise2(77);

  // Where things stand, spread out, off the water and off the way of the spring.
  const stands: { u: number; v: number; r: number }[] = [];
  const spot = (r: number, dry: number, far: number, ok: (u: number, v: number) => boolean = () => true) => {
    for (let tries = 0; tries < 60; tries++) {
      const [a, k] = [rnd() * TAU, Math.sqrt(rnd()) * far];
      const [u, v] = [Math.cos(a) * edge(a) * k, Math.sin(a) * edge(a) * k];
      if (shore(u, v) < dry || (Math.abs(v) < 1.6 && u < pool.u) || !ok(u, v)) continue;
      if (stands.some((o) => (o.u - u) ** 2 + (o.v - v) ** 2 < (o.r + r) ** 2)) continue;
      stands.push({ u, v, r });
      return { u, v, y: ground(u, v) };
    }
    return null;
  };
  if (kind === 0) {
    const at = spot(2.4, 1.6, 0.66, (u) => u > -radius * 0.3 && u < radius * 0.45);
    if (at) {
      const [x, y, z] = place(at.u, at.v, at.y);
      // Its door towards the pool.
      const [px, , pz] = place(pool.u, 0, 0);
      soup.add(hut(), x, y + 0.25, z, -Math.atan2(pz - z, px - x), 1);
    }
  }
  if (kind === 1) {
    const at = spot(1.9, 1, 0.76, (u) => u > 0);
    if (at) {
      const [x, y, z] = place(at.u, at.v, at.y);
      soup.add(canoe(), x, y - 0.05, z, rnd() * TAU, 1);
    }
  }
  const [kinds, heads] = [seed % 3, [] as THREE.Matrix4[]];
  const shades: { x: number; z: number; r: number }[] = [];
  const palms = radius > 7.5 ? 4 : 3;
  for (let i = 0; i < palms; i++) {
    // Round the back and the sides, so the pool and the creek lie open.
    const at = spot(1.7, 1.5, 0.84, (u, v) => u < radius * 0.1 && (u < -radius * 0.3 || Math.abs(v) > radius * 0.45));
    if (!at) continue;
    const height = 5.2 + rnd() * 2.6 - at.y * 0.4;
    const [x, y, z] = place(at.u, at.v, at.y);
    // Leaning out over the sea.
    const way = Math.atan2(z, x) + (rnd() - 0.5) * 0.9;
    const top = trunk(soup, x, y, z, height, 0.7 + rnd() * 1.6, way);
    const size = 0.95 + rnd() * 0.3;
    heads.push(new THREE.Matrix4().makeRotationY(rnd() * TAU).scale(new THREE.Vector3(size, size, size)).setPosition(top[0], top[1], top[2]));
    shades.push({ x: top[0] - 0.9, z: top[2] - 0.7, r: 2.9 * size });
  }

  // The land: rings of corners out to the edge, then its lip turned down over the rock.
  const [ROUND, OUT] = [60, 24];
  const at: number[][] = [];
  const paints: number[] = [];
  const k = new THREE.Color();
  for (let j = 0; j <= OUT + 1; j++)
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * TAU;
      const f = Math.min(1, j / OUT);
      const r = edge(a) * f;
      const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
      const y = ground(u, v);
      at.push(place(u, v, j > OUT ? y - 0.7 : y));
      const m = shore(u, v);
      const n = blot(u * 0.55 + 60, v * 0.55 + 60);
      k.copy(SAND_DARK).lerp(SAND, 0.35 + 0.65 * n);
      // Grass over the hill and the middle, thinning to dry tufts at its edges.
      const green = smoothstep(m + (n - 0.5) * 1.8, 1, 1.9) * (1 - smoothstep(f + (n - 0.5) * 0.3, 0.76, 0.88));
      k.lerp(DRY, Math.min(1, green * 1.6)).lerp(n > 0.5 ? GRASS : LUSH, smoothstep(green, 0.5, 1) * 0.9);
      // Dark where the water has just been, pale under it.
      if (m < 0) k.copy(BED);
      else k.lerp(WET, 0.75 * (1 - smoothstep(m, 0.1, 0.55)));
      const [x, , z] = place(u, v, 0);
      let shade = 0;
      for (const p of shades) shade = Math.max(shade, 1 - smoothstep(Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2) / p.r, 0.45, 1.05));
      k.multiplyScalar((1 - 0.3 * shade) * (j > OUT ? 0.8 : 1));
      paints.push(k.r, k.g, k.b);
    }
  const index: number[] = [];
  for (let j = 0; j <= OUT; j++)
    for (let i = 0; i < ROUND; i++) {
      const q = j * (ROUND + 1) + i;
      index.push(q, q + 1, q + ROUND + 1, q + 1, q + ROUND + 2, q + ROUND + 1);
    }
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap((p) => p.slice(0, 3)), 3));
  land.setIndex(index);
  land.computeVertexNormals();
  const facing = land.attributes.normal.array;
  for (const n of index) soup.corner(at[n], facing[n * 3], facing[n * 3 + 1], facing[n * 3 + 2], paints[n * 3], paints[n * 3 + 1], paints[n * 3 + 2]);

  // The rock below: a tapering keel in beds of sandstone, some standing proud, with lesser spires hanging round it.
  const keel = (cu: number, cv: number, wide: (a: number) => number, top: number, long: number, round: number, up: number, sharp: number) => {
    const wob = rnd() * TAU;
    const jag = Array.from({ length: (up + 1) * round }, () => (rnd() - 0.5) * 0.2);
    const point = (i: number, j: number) => {
      const t = j / up;
      const a = (i / round) * TAU;
      const ledge = j % 3 === 1 ? 1.07 : j % 3 === 2 ? 0.95 : 1;
      const r = wide(a) * (1 - t) ** sharp * ledge * (1 + jag[j * round + (i % round)] * Math.min(1, t * 5)) * (1 + 0.07 * Math.min(1, t * 4) * Math.sin(a * 5 + wob));
      return place(cu + Math.cos(a) * r, cv + Math.sin(a) * r, top - t * long);
    };
    for (let j = 0; j < up; j++)
      for (let i = 0; i < round; i++) {
        const bed = j % 3 === 0 ? ROCK_LIGHT : j % 3 === 1 ? ROCK : ROCK_DARK;
        k.copy(bed).lerp(ROCK, 0.35);
        if (j < 2) k.lerp(MOSS, 0.6 * blot(i * 0.8 + cu, j + 9));
        soup.quad(point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), k, (0.9 + 0.2 * Math.abs(Math.sin(i * 2.3 + j * 5.1))) * (1 - 0.25 * (j / up)));
      }
  };
  keel(0, 0, (a) => edge(a) * 0.985, -0.75, depth - 0.75, 30, 11, 0.95);
  for (let i = 0; i < 5; i++) {
    const a = 0.7 + (i / 5) * TAU * 0.86 + rnd() * 0.3;
    const r = edge(a) * 0.62;
    const w = radius * (0.2 + rnd() * 0.1);
    keel(Math.cos(a) * r, Math.sin(a) * r, () => w, -depth * 0.12, depth * (0.4 + rnd() * 0.22), 9, 6, 0.85);
  }

  // Leafy vines over the edge, not across the fall.
  for (let i = 0; i < 11; i++) {
    const a = 0.45 + (i / 11) * (TAU - 0.9) + rnd() * 0.15;
    const long = 1.6 + rnd() * 3.6;
    const r = edge(a) * 1.01 + 0.05;
    const [tu, tv] = [-Math.sin(a), Math.cos(a)];
    const N = Math.ceil(long / 0.42);
    const hang = (n: number, side: number, out = 0) => {
      const w = Math.sin(n * 0.9 + i) * 0.14 + side;
      return place(Math.cos(a) * (r + out) + tu * w, Math.sin(a) * (r + out) + tv * w, -0.05 - (n / N) * long, 0.12 * (n / N));
    };
    for (let n = 0; n < N; n++) {
      soup.quad(hang(n, -0.04), hang(n + 1, -0.04), hang(n + 1, 0.04), hang(n, 0.04), LEAVES[0]);
      const big = 0.36 * (1 - (n / N) * 0.5);
      for (const side of [1, -1]) soup.tri(hang(n, 0), hang(n + 0.75, side * big, 0.12), hang(n + 0.9, side * big * 0.2), LEAVES[(n + i) % 3], side > 0 ? 1.1 : 0.9);
    }
  }

  // The rocks the spring comes out of, stepped up the hill either side of it, and stones along the shores.
  const { spring } = isle;
  const springY = level(0) + radius * 0.2;
  const rock = (u: number, v: number, size: number, tall: number, sink: number) => {
    const [x, y, z] = place(u, v, ground(u, v) + size * tall * sink);
    soup.lump(x, y, z, size, size * tall, rnd() * 9, STONE, STONE_DARK);
  };
  const big = radius / 9;
  for (const side of [1, -1]) {
    rock(spring + 0.15 * big, side * 1.25 * big, 0.8 * big, 0.9, 0.35);
    rock(spring - 0.55 * big, side * 1.15 * big, 1.05 * big, 1.15, 0.6);
    rock(spring - 0.3 * big, side * 2.2 * big, 0.75 * big, 0.8, 0.3);
    rock(spring - 1.5 * big, side * 0.95 * big, 0.95 * big, 1, 0.45);
  }
  // The ledge it spills over, and the rock face behind the water.
  {
    const [x, , z] = place(spring - 0.95 * big, 0, 0);
    soup.lump(x, springY - 1.25 * big, z, 1.0 * big, 1.25 * big, 3, STONE, STONE_DARK);
  }
  for (let i = 0; i < 15; i++) {
    const u = pool.u - pool.long * 0.6 + rnd() * (lip - pool.u + pool.long * 0.3);
    const side = rnd() < 0.5 ? 1 : -1;
    // Walk out from the water's middle to its edge.
    let v = isle.middle(u);
    while (shore(u, v) < 0 && Math.abs(v) < radius) v += side * 0.1;
    rock(u, v + side * (rnd() - 0.35) * 0.4, 0.16 + rnd() ** 2 * 0.42, 0.7, 0.2);
  }
  // At the lip a stone either side, which the water pours between.
  for (const side of [1, -1]) rock(lip - 0.35, side * (isle.creek(lip) + 0.42), 0.55, 0.85, 0.25);
  for (let i = 0; i < 5; i++) {
    const p = spot(0.6, 1, 0.9);
    if (p) rock(p.u, p.v, 0.35 + rnd() * 0.5, 0.75, 0.25);
  }

  // Undergrowth: bushes, broad leaves, reeds by the water, tufts, flowers.
  const leaf = (x: number, y: number, z: number, a: number, long: number, wide: number, up: number, tone: THREE.Color) => {
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const on = (o: number, w: number, h: number, wind: number) => [x + ca * o - sa * w, y + h, z + sa * o + ca * w, wind];
    const [foot, rib, tip] = [on(0, 0, 0, 0), on(long * 0.5, 0, up, 0.04), on(long, 0, up * 0.7, 0.12)];
    for (const side of [1, -1]) {
      const rim = on(long * 0.48, side * wide, up * 1.18, 0.05);
      soup.tri(foot, rim, rib, tone, side > 0 ? 1.12 : 0.9);
      soup.tri(rib, rim, tip, tone, side > 0 ? 1.06 : 0.86);
    }
  };
  for (let i = 0; i < 9; i++) {
    const p = spot(0.55, 0.9, 0.78);
    if (!p) continue;
    const [x, y, z] = place(p.u, p.v, p.y);
    if (i % 3 === 0) for (let n = 0; n < 9; n++) leaf(x, y, z, n * 2.4, 1.1 + rnd() * 0.5, 0.26, 0.75 + rnd() * 0.5, LEAVES[n % 3]);
    else {
      for (let n = 0; n < 4; n++) soup.lump(x + Math.cos(n * 1.9) * 0.42, y + 0.28 + (n % 2) * 0.2, z + Math.sin(n * 1.9) * 0.42, 0.42 + rnd() * 0.18, 0.4, n + i, LEAVES[(n + i) % 3], LEAVES[0]);
      const bloom = FLOWERS[i % FLOWERS.length];
      if (i % 3 === 1) for (let n = 0; n < 7; n++) {
        const [fx, fy, fz] = [x + Math.cos(n * 2.4) * 0.55, y + 0.55 + (n % 3) * 0.12, z + Math.sin(n * 2.4) * 0.55];
        for (let q = 0; q < 5; q++) soup.tri([fx, fy, fz], [fx + Math.cos(q * 1.26) * 0.17, fy + 0.07, fz + Math.sin(q * 1.26) * 0.17], [fx + Math.cos(q * 1.26 + 0.9) * 0.17, fy + 0.07, fz + Math.sin(q * 1.26 + 0.9) * 0.17], bloom);
      }
    }
  }
  for (let i = 0; i < 46; i++) {
    const [a, f] = [rnd() * TAU, Math.sqrt(rnd()) * 0.8];
    const [u, v] = [Math.cos(a) * edge(a) * f, Math.sin(a) * edge(a) * f];
    const m = shore(u, v);
    const reeds = m > 0.05 && m < 0.6 && u < pool.u + pool.long;
    if (!reeds && m < 1.2) continue;
    const [x, y, z] = place(u, v, ground(u, v));
    const tall = reeds ? 1 + rnd() * 0.5 : 0.35 + rnd() * 0.25;
    for (let n = 0; n < 6; n++) {
      const [b, o] = [n * 1.05 + i, 0.1 + rnd() * 0.12];
      const [bx, bz] = [x + Math.cos(b) * o, z + Math.sin(b) * o];
      soup.tri([bx - 0.05, y, bz], [bx + 0.05, y, bz], [bx + Math.cos(b) * tall * 0.4, y + tall, bz + Math.sin(b) * tall * 0.4, tall * 0.12], n % 2 ? GRASS : LEAVES[1], 1.05);
    }
  }

  return {
    crown: (crowns[kinds] ??= crown(50 + kinds)),
    crowns: heads,
    solid: soup.geometry(),
    water: waterGeometry(isle, place, spring),
    lip: { out: lip, y: level(lip), wide: isle.creek(lip) },
    spring: { out: spring - 0.12 * big, y: springY, drop: springY - level(0), wide: 0.62 * big },
  };
}

/** The pool and the creek: a sheet at the water's height, each corner told how deep it is there, how it flows, and how it foams. */
function waterGeometry(isle: ReturnType<typeof makeIsle>, place: (u: number, v: number, y: number) => number[], spring: number): THREE.BufferGeometry {
  const { pool, lip, shore, level, ground, middle, creek } = isle;
  const [ALONG, ACROSS] = [44, 24];
  const [position, wet, flow, index]: number[][] = [[], [], [], []];
  const from = pool.u - pool.long * 1.35;
  for (let i = 0; i <= ALONG; i++) {
    const u = lerp(from, lip + 0.12, i / ALONG);
    // As wide as the pool, narrowing to the creek, so its corners go where they're wanted.
    const w = lerp(pool.wide * 1.45, creek(u) + 0.25, smoothstep(u, pool.u, pool.u + pool.long * 1.5));
    for (let j = 0; j <= ACROSS; j++) {
      const v = middle(u) + ((j / ACROSS) * 2 - 1) * w;
      const y = level(u);
      position.push(...place(u, v, y).slice(0, 3));
      const run = smoothstep(u, pool.u + pool.long * 0.5, pool.u + pool.long * 1.3);
      const foot = Math.exp(-(((u - spring - 0.45) ** 2 + v * v * 0.7) / 0.9));
      wet.push(u > lip - 0.3 ? Math.min(0.4, -shore(u, v) * 0.55) : y - ground(u, v), Math.max(foot, run * 0.32, smoothstep(u, lip - 1.4, lip) * 0.7));
      // Out from the spring's foot, gathering into the creek.
      const speed = 0.25 + run * 1.5 + foot * 0.6;
      const veer = lerp(v * 0.12, (middle(u + 0.1) - middle(u - 0.1)) / 0.2, run);
      const f = place(speed, veer * speed, 0);
      flow.push(f[0], f[2]);
    }
  }
  for (let i = 0; i < ALONG; i++)
    for (let j = 0; j < ACROSS; j++) {
      const q = i * (ACROSS + 1) + j;
      const corners = [q, q + 1, q + ACROSS + 1, q + ACROSS + 2];
      if (corners.every((n) => wet[n * 2] < -0.05)) continue;
      index.push(q, q + 1, q + ACROSS + 1, q + 1, q + ACROSS + 2, q + ACROSS + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('wet', new THREE.Float32BufferAttribute(wet, 2));
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
  g.setIndex(index);
  return g;
}

export type IsleUniforms = { uHeight: { value: number }; uHaze: { value: THREE.Color }; uTime: { value: number } };

const NOISE = `
uniform float uTime; uniform float uHeight; uniform vec3 uHaze;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Into the haze up the screen, as the islands go. */
void sink() {
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, mix(0.05, 0.25, smoothstep(0.0, 0.9, gl_FragCoord.y / uHeight)));
}`;

/** The pool's and creek's water: clear at its shores, turquoise where it's deep, its ripples carried along by the flow. */
export function poolMaterial(uniforms: IsleUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
attribute vec2 wet; attribute vec2 flow;
varying vec2 vWet; varying vec2 vFlow; varying vec2 vAt;
void main() { vWet = wet; vFlow = flow; vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${NOISE}
varying vec2 vWet; varying vec2 vFlow; varying vec2 vAt;
float ripples(vec2 p) {
  float a = noise(p * 1.05), b = noise(p * 1.9 + 7.0);
  return smoothstep(0.8, 1.0, 1.0 - abs(a * 1.1 + b * 0.9 - 1.0));
}
void main() {
  float deep = vWet.x + (noise(vAt * 2.3 + uTime * 0.25) - 0.5) * 0.035;
  if (deep < 0.0) discard;
  // Two copies of the ripples, each drifting with the flow, one fading in as the other starts again.
  float a = fract(uTime * 0.35), b = fract(uTime * 0.35 + 0.5);
  float net = mix(ripples(vAt - vFlow * a * 1.6), ripples(vAt + 3.7 - vFlow * b * 1.6), abs(a * 2.0 - 1.0));
  float froth = mix(noise((vAt - vFlow * a * 1.6) * 4.6), noise((vAt + 3.7 - vFlow * b * 1.6) * 4.6), abs(a * 2.0 - 1.0));
  vec3 col = mix(vec3(0.32, 0.78, 0.70), vec3(0.012, 0.33, 0.44), smoothstep(0.03, 0.95, deep));
  col += net * vec3(0.10, 0.17, 0.16) * (0.4 + 0.6 * smoothstep(0.0, 0.3, deep)) * (1.0 + vWet.y);
  float foam = smoothstep(1.02 - vWet.y * 0.8, 1.12 - vWet.y * 0.55, froth + 0.25);
  foam = max(foam, 0.55 * (1.0 - smoothstep(0.012, 0.05, deep)));
  col = mix(col, vec3(0.92, 1.0, 0.98), foam);
  gl_FragColor = vec4(col, max(foam * 0.9, mix(0.34, 0.9, smoothstep(0.0, 0.7, deep))) * smoothstep(0.0, 0.03, deep));
  sink();
}`,
  });
}

/** A fall's sheet: x across (-1 to 1), y how far down (0 to 1, closer together at the lip, where it bends). */
export function fallGeometry(): THREE.BufferGeometry {
  const [ACROSS, DOWN] = [8, 26];
  const g = new THREE.PlaneGeometry(2, 1, ACROSS, DOWN);
  const p = g.attributes.position;
  for (let j = 0, v = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++, v++) p.setXYZ(v, (i / ACROSS) * 2 - 1, (j / DOWN) ** 2, 0);
  return g;
}

/** How far out from its lip a fall has got, this far down: it leaves level and bends over. */
export const fallOut = (down: number, kick: number): number => kick * Math.sqrt(down);

/**
 * Falling water: it leaves its lip level, bends over, speeds up, frays at its sides and breaks into strands and mist.
 * `misty`: how much of its length goes to mist at the end. Local z is out.
 */
export function fallMaterial(uniforms: IsleUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uDrop: { value: 10 }, uWide: { value: 1 }, uKick: { value: 0.4 }, uMisty: { value: 0.3 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
uniform float uDrop; uniform float uWide; uniform float uKick;
varying vec2 vAt; varying float vDown;
void main() {
  float down = position.y * uDrop;
  vDown = position.y;
  vAt = vec2(position.x, sqrt(down));
  // Rounded, so it shows from the side too, and spreading as it goes.
  float w = uWide * (1.0 + 0.4 * position.y);
  vec3 p = vec3(position.x * w, -down, uKick * sqrt(down) - position.x * position.x * w * 0.42 * min(1.0, down));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `${NOISE}
uniform float uDrop; uniform float uMisty; uniform float uWide;
varying vec2 vAt; varying float vDown;
void main() {
  // Down it by the root of its depth: the same step takes less time the faster it falls.
  float fast = vAt.y * 2.0 - uTime * 4.4;
  float strands = noise(vec2(vAt.x * 5.0 * (0.6 + uWide * 0.4) + 9.0, fast * 0.55));
  float fine = noise(vec2(vAt.x * 13.0 + 4.0, fast * 1.1));
  float body = strands * 0.62 + fine * 0.38;
  float side = 1.0 - smoothstep(0.62, 1.0, abs(vAt.x) + (strands - 0.5) * 0.45);
  // Whole at the lip, more and more broken below.
  float torn = smoothstep(0.0, 0.5, vDown);
  float a = mix(0.86, smoothstep(0.26, 0.72, body), torn) * side;
  a *= 1.0 - smoothstep(1.0 - uMisty, 1.0, vDown + (fine - 0.5) * 0.12);
  vec3 col = mix(vec3(0.16, 0.62, 0.66), vec3(0.90, 0.99, 1.0), clamp(body * 1.25 + smoothstep(0.1, 1.6, vAt.y) * 0.35 - 0.22, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
  sink();
}`,
  });
}

/** Where a fall meets the sea: churned foam in the middle, rings spreading from it. A unit square. */
export function splashMaterial(uniforms: IsleUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${NOISE}
varying vec2 vAt;
void main() {
  float r = length(vAt);
  // Foam pushed out from the middle: two copies spreading, one fading in as the other starts again.
  float a0 = fract(uTime * 0.6), b0 = fract(uTime * 0.6 + 0.5);
  float n = mix(noise(vAt * (9.0 - a0 * 3.6)), noise(vAt * (9.0 - b0 * 3.6) + 5.0), abs(a0 * 2.0 - 1.0));
  n = n * 0.7 + 0.3 * noise(vAt * 17.0 + uTime * 0.7);
  float churn = smoothstep(0.42, 0.95, n + 0.72 - r * 1.8);
  float wave = pow(0.5 + 0.5 * sin(r * 24.0 - uTime * 3.2 + n * 2.0), 5.0) * smoothstep(1.0, 0.35, r) * smoothstep(0.15, 0.35, r);
  float a = max(churn * 0.92, wave * 0.42);
  gl_FragColor = vec4(vec3(0.92, 1.0, 1.0), a);
  sink();
}`,
  });
}
