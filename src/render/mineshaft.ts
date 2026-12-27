import * as THREE from 'three';
import { fbm, noise2, seeded } from './scenery';

/**
 * Copperhill Mines' shaft as a working copper mine (2026-12-27; DESIGN.md *Copperhill Mines, the working mine*): a square
 * shaft planked from post to post, a landmark to each turn of the view: a great seam of raw copper broken through the
 * planks, a cart track on a trestle, a waterwheel working a pump, and the lift's landing. Below them the galleries go down,
 * level under level, their lanterns smaller each time, until the dark takes them.
 *
 * Everything standing is one mesh of flat faces, lit by hand from its lanterns (`bake`; the board's light never touches it),
 * its wood grain drawn by the material (workings.ts). What moves is built here too, each in its own place, and moved there.
 * Places are measured on a wall as the viewer sees it: `u` to the right, `y` up, `w` out from the wall toward the middle.
 */

/** The camera's distance this was drawn for: `frame` in workings.ts scales it all with the board. */
export const DESIGNED_FOR = 22;
/** The walls' distance from the middle. */
export const WALL = 50;
const TOP = -7;
const BOTTOM = -150;
export const LANDMARKS = ['seam', 'trestle', 'waterwheel', 'lift'] as const;
export const [SEAM, TRESTLE, WATER, LIFT] = [0, 1, 2, 3];
/** The galleries: how high each one's floor is, and how far out it reaches. */
export const GALLERIES = [
  { y: -50, w: 8 },
  { y: -67, w: 10.5 },
  { y: -86, w: 13 },
  { y: -108, w: 15.5 },
];
/** The cart track: its rails' height, how far out it runs, and half the trestle's width. */
export const TRACK = { y: -31, w: 8, half: 2.3 };
/** The waterwheel, the pin on its axle, and the rocker it pushes over the pump. */
export const WHEEL = { u: -5, y: -33.5, w: 5, r: 8.4, wide: 3.2 };
export const PIN = { r: 2.3, w: 9.4 };
export const ROCKER = { u: 18, y: -32.5, arm: 5, w: 9.4 };
/** The lift: where its cage hangs, the landing's floor, and how far down it goes. */
export const CAGE = { u: -13, w: 17, landing: -31, low: -104, wide: 7.6, tall: 8.6, deep: 5.4 };
export const LANDING = { y: -31, w: 12.6, from: -26, to: 27 };
/** The wheel the lift's rope runs over: the cage hangs off one side of it, the counterweight off the other. */
export const SHEAVE = { y: -13.8, r: 2.85 };

export type P = [u: number, y: number, w: number];

/** A place on a wall, in the scene: side 0 is the opening view's far side, then clockwise from above. */
export function onWall(side: number, [u, y, w]: P, to = new THREE.Vector3()): THREE.Vector3 {
  const out = WALL - w;
  if (side === 0) return to.set(u, y, -out);
  if (side === 1) return to.set(out, y, u);
  if (side === 2) return to.set(-u, y, out);
  return to.set(-out, y, -u);
}

const PLANK = new THREE.Color(0x7d6a55);
const POST = new THREE.Color(0x695643);
const PALE = new THREE.Color(0xa08a6c);
const DECK = new THREE.Color(0x857058);
const IRON = new THREE.Color(0x4b4a4c);
const RUST = new THREE.Color(0x7a4a34);
const ROCK = new THREE.Color(0x57504c);
const SLATE = new THREE.Color(0x3f3b3b);
const COPPER = new THREE.Color(0xd8743c);
const BRIGHT = new THREE.Color(0xf7ab78);
const UMBER = new THREE.Color(0x7c3a22);
const GREEN = new THREE.Color(0x4fa088);
const MINT = new THREE.Color(0x86c4a6);
const BLACK = new THREE.Color(0x050403);
const GLASS = new THREE.Color(0xffd590);
export const LAMPLIGHT = new THREE.Color(1, 0.67, 0.36);

const { smoothstep, clamp, lerp } = THREE.MathUtils;
type Paint = THREE.Color | ((p: P) => THREE.Color);

/** Light from a lantern, in the scene. */
interface Lamp {
  at: THREE.Vector3;
  power: number;
  reach: number;
}
/** What a face is made of, for the material to finish: bare, wood, or something that shines by itself. */
export const [BARE, WOOD, LIT] = [0, 1, 2];

interface Look {
  /** WOOD unless said. */
  kind?: number;
  lift?: number;
  /** Cut along its length, so lantern light can fall off along it. */
  every?: number;
}

/** Where the camera stands on its four turns (a little nearer and farther makes no odds): a face none of them sees is left out. */
const EYES = [0, 1, 2, 3].map((side) => onWall(side, [0, 16.4, WALL + 14.7]));

/** Flat faces on the walls, gathered up. */
export class Carpenter {
  private position: number[] = [];
  private base: number[] = [];
  private grain: number[] = [];
  side = 0;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();
  /** `turns`: it will turn once built, so every face of it may be seen. */
  constructor(private rnd: () => number, private turns = false) {}

  /** `g` is where each corner is along and across its grain. Closed shapes wind counterclockwise from outside, and the faces nobody sees are dropped. */
  tri(a: P, b: P, c: P, paint: Paint, kind = BARE, lift = 1, closed = false, g?: [number, number][]): void {
    // Called for every face of the mine as it loads, so nothing here makes an object.
    onWall(this.side, a, this.a);
    onWall(this.side, b, this.b);
    onWall(this.side, c, this.c);
    if (closed && !this.turns && !this.seen()) return;
    const flat = typeof paint === 'function' ? null : paint;
    for (let i = 0; i < 3; i++) {
      const at = i === 0 ? this.a : i === 1 ? this.b : this.c;
      this.position.push(at.x, at.y, at.z);
      const k = flat ?? (paint as (p: P) => THREE.Color)(i === 0 ? a : i === 1 ? b : c);
      this.base.push(k.r * lift, k.g * lift, k.b * lift);
      this.grain.push(g ? g[i][0] : 0, g ? g[i][1] : 0, kind);
    }
  }
  /** Whether the face just placed turns toward any of the four views. */
  private seen(): boolean {
    const { a, b, c } = this;
    const [ux, uy, uz, vx, vy, vz] = [b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const eye of EYES) if (nx * (eye.x - a.x) + ny * (eye.y - a.y) + nz * (eye.z - a.z) > 0) return true;
    return false;
  }
  quad(a: P, b: P, c: P, d: P, paint: Paint, kind = BARE, lift = 1, closed = false, g?: [number, number][]): void {
    this.tri(a, b, c, paint, kind, lift, closed, g && [g[0], g[1], g[2]]);
    this.tri(a, c, d, paint, kind, lift, closed, g && [g[0], g[2], g[3]]);
  }

  /** A timber (or bar) from one place to another: `wide` as it faces out from the wall, `deep` the other way. */
  beam(from: P, to: P, wide: number, deep: number, paint: Paint, { kind = WOOD, lift = 1, every = 6 }: Look = {}): void {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const length = way.length();
    way.divideScalar(length);
    const s = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), way);
    if (s.lengthSq() < 0.01) s.set(1, 0, 0);
    s.normalize().multiplyScalar(wide / 2);
    const t = new THREE.Vector3().crossVectors(way, s).normalize().multiplyScalar(deep / 2);
    const cuts = Math.max(1, Math.ceil(length / every));
    const tone = lift * (0.9 + this.rnd() * 0.2);
    const [g0, g1] = [this.rnd() * 90, this.rnd() * 90];
    const RING = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (k: number, i: number): P => {
      const [x, y] = RING[i % 4];
      const p = a.clone().addScaledVector(way, (k / cuts) * length).addScaledVector(s, x).addScaledVector(t, y);
      return [p.x, p.y, p.z];
    };
    for (let i = 0; i < 4; i++) {
      const across = i % 2 ? deep : wide;
      for (let k = 0; k < cuts; k++) {
        const [l0, l1] = [g0 + (k / cuts) * length, g0 + ((k + 1) / cuts) * length];
        const v = g1 + i * 7;
        this.quad(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i), paint, kind, tone * (i % 2 ? 0.92 : 1), true, [[l0, v], [l0, v + across], [l1, v + across], [l1, v]]);
      }
    }
    // Sawn ends, paler.
    this.quad(at(0, 3), at(0, 2), at(0, 1), at(0, 0), paint, BARE, tone * 1.1, true);
    this.quad(at(cuts, 0), at(cuts, 1), at(cuts, 2), at(cuts, 3), paint, BARE, tone * 1.1, true);
  }

  /** A block standing on `y`, `u` its middle, its back at `w`. */
  box(u: number, y: number, w: number, du: number, dy: number, dw: number, paint: Paint, look: Look = {}): void {
    if (dy > du) this.beam([u, y, w + dw / 2], [u, y + dy, w + dw / 2], du, dw, paint, look);
    else this.beam([u - du / 2, y + dy / 2, w + dw / 2], [u + du / 2, y + dy / 2, w + dw / 2], dy, dw, paint, look);
  }

  /** A round bar or drum between two places. */
  round(from: P, to: P, r0: number, r1: number, paint: Paint, n = 8, kind = BARE, lift = 1): void {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a).normalize();
    const s = new THREE.Vector3().crossVectors(Math.abs(way.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), way).normalize();
    const t = new THREE.Vector3().crossVectors(way, s);
    const at = (end: THREE.Vector3, r: number, i: number): P => {
      const k = (i / n) * Math.PI * 2;
      const p = end.clone().addScaledVector(s, Math.cos(k) * r).addScaledVector(t, Math.sin(k) * r);
      return [p.x, p.y, p.z];
    };
    for (let i = 0; i < n; i++) {
      this.quad(at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i), paint, kind, lift * (i % 2 ? 1 : 0.88), true);
      if (r1) this.tri([b.x, b.y, b.z], at(b, r1, i), at(b, r1, i + 1), paint, kind, lift * 1.05, true);
      if (r0) this.tri([a.x, a.y, a.z], at(a, r0, i + 1), at(a, r0, i), paint, kind, lift * 0.9, true);
    }
  }

  /** A rough lump of rock or ore. */
  lump(at: P, r: number, paint: Paint, squash = 0.8, detail = 0): void {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position');
    const [seed, turn] = [this.rnd() * 9, this.rnd() * 6.28];
    const corner = (i: number): P => {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = r * (0.76 + 0.36 * Math.abs(Math.sin(x * 9.7 + y * 6.1 + z * 17.3 + seed)));
      return [at[0] + (x * Math.cos(turn) - z * Math.sin(turn)) * k, at[1] + y * k * squash, at[2] + (x * Math.sin(turn) + z * Math.cos(turn)) * k];
    };
    for (let i = 0; i < p.count; i += 3) this.tri(corner(i), corner(i + 1), corner(i + 2), paint, BARE, 0.92 + this.rnd() * 0.16, true);
    g.dispose();
  }

  /** Raw ore: copper lumps, one in a few green with weather, among plain rock. */
  ore(at: P, r: number, rich = 0.6): void {
    const k = this.rnd();
    this.lump(at, r, k < rich * 0.55 ? COPPER : k < rich * 0.8 ? UMBER : k < rich * 0.9 ? BRIGHT : k < rich ? GREEN : ROCK);
  }
  /** A heap of it, highest in the middle. */
  heap(u: number, y: number, w: number, du: number, dw: number, high: number, count: number, rich = 0.6): void {
    for (let i = 0; i < count; i++) {
      const [a, r] = [this.rnd() * 6.28, Math.sqrt(this.rnd())];
      const size = 0.55 + this.rnd() * 0.6;
      this.ore([u + Math.cos(a) * r * du, y + size * 0.3 + (1 - r) * high * (0.7 + this.rnd() * 0.3), w + Math.sin(a) * r * dw], size, rich);
    }
  }

  /** Light every corner by the lamps and the little daylight that falls down the shaft. `even` lights all sides alike, for what turns. */
  bake(lamps: Lamp[], even = false): THREE.BufferGeometry {
    const { position, base } = this;
    const color = new Float32Array(position.length);
    const flat = new Float32Array(lamps.flatMap((l) => [l.at.x, l.at.y, l.at.z, l.reach, l.power]));
    const near = new Int32Array(lamps.length);
    const [a, b, c, n, mid, key] = Array.from({ length: 6 }, () => new THREE.Vector3());
    for (let i = 0; i < position.length; i += 9) {
      a.fromArray(position, i);
      b.fromArray(position, i + 3);
      c.fromArray(position, i + 6);
      n.crossVectors(key.copy(b).sub(a), mid.copy(c).sub(a)).normalize();
      mid.copy(a).add(b).add(c).divideScalar(3);
      // Only the faces turned to the middle are ever seen.
      if (n.x * -mid.x + n.y * (14 - mid.y) + n.z * -mid.z < 0) n.negate();
      const [ix, iz] = Math.abs(mid.x) > Math.abs(mid.z) ? [-Math.sign(mid.x), 0] : [0, -Math.sign(mid.z)];
      key.set(ix * 0.5 - iz * 0.42, 0.76, iz * 0.5 + ix * 0.42).normalize();
      const day = even ? 0.13 + 0.16 * Math.abs(n.z) : 0.045 + 0.17 * Math.max(0, n.dot(key));
      const size = Math.sqrt(Math.max(a.distanceToSquared(mid), b.distanceToSquared(mid), c.distanceToSquared(mid)));
      let count = 0;
      for (let l = 0; l < flat.length; l += 5) {
        const far = flat[l + 3] + size;
        const dy = flat[l + 1] - mid.y;
        if (dy > far || dy < -far) continue;
        const dx = flat[l] - mid.x;
        const dz = flat[l + 2] - mid.z;
        if (dx * dx + dy * dy + dz * dz < far * far) near[count++] = l;
      }
      for (let k = 0; k < 9; k += 3) {
        const [x, y, z] = [position[i + k], position[i + k + 1], position[i + k + 2]];
        if (this.grain[i + k + 2] === LIT) {
          for (let q = 0; q < 3; q++) color[i + k + q] = base[i + k + q];
          continue;
        }
        let warm = 0;
        for (let j = 0; j < count; j++) {
          const l = near[j];
          const dx = flat[l] - x;
          const dy = flat[l + 1] - y;
          const dz = flat[l + 2] - z;
          const reach = flat[l + 3];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          if (d > reach) continue;
          const fall = 1 - d / reach;
          warm += flat[l + 4] * fall * fall * (even ? 0.7 : 0.25 + 0.75 * Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / d));
        }
        warm = (warm * 2.5) / (1 + 0.5 * warm);
        // The tunnels go dark a little way in, and the shaft with every level down.
        const inside = 1 - smoothstep(Math.max(Math.abs(x), Math.abs(z)), WALL + 1, WALL + 14);
        const dim = day * lerp(0.12, 1, smoothstep(y, -84, -32)) * inside;
        color[i + k] = base[i + k] * (dim * 0.92 + LAMPLIGHT.r * warm);
        color[i + k + 1] = base[i + k + 1] * (dim * 0.98 + LAMPLIGHT.g * warm);
        color[i + k + 2] = base[i + k + 2] * (dim * 1.06 + LAMPLIGHT.b * warm);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('base', new THREE.Float32BufferAttribute(base, 3));
    geo.setAttribute('grain', new THREE.Float32BufferAttribute(this.grain, 3));
    return geo;
  }
}

/** A lantern's halo: where, how big and how strong. */
export interface Halo {
  at: THREE.Vector3;
  size: number;
  power: number;
}
/** A place a bat sleeps, hanging from the timber over it. */
export interface Roost {
  at: THREE.Vector3;
  side: number;
}
export interface Mineshaft {
  geometry: THREE.BufferGeometry;
  halos: Halo[];
  /** Where the copper catches the light. */
  glints: THREE.Vector3[];
  roosts: Roost[];
}

/** A gap in a wall's planks: at a height, from where to where along it. */
type Gap = (y: number) => [number, number] | null;
interface Mouth {
  u: number;
  y: number;
  wide: number;
  tall: number;
  deep: number;
  lamp: number;
}
const POSTS = [-49.2, -37, -24.5, -12.3, 0, 12.3, 24.5, 37, 49.2];

/** The tunnels: on every wall the ones its landmark needs, then the galleries' own. */
const MOUTHS: Mouth[][] = [
  // The track runs out of the seam's wall, along the next, and into the wall after.
  [{ u: WALL - TRACK.w, y: TRACK.y, wide: 9, tall: 8.6, deep: 16, lamp: 0.8 }],
  [],
  [{ u: TRACK.w - WALL, y: TRACK.y, wide: 9, tall: 8.6, deep: 16, lamp: 0.8 }],
  [{ u: 6, y: LANDING.y, wide: 9.5, tall: 8.8, deep: 15, lamp: 1 }],
];
const LOWER: [level: number, u: number][][] = [
  [[0, -31], [0, 18], [1, 6], [1, -18], [2, -8], [2, 18], [3, 6]],
  [[0, -18], [0, 31], [1, -6], [1, 18], [2, 6], [2, -18], [3, -6]],
  [[0, 31], [0, -31], [1, -18], [1, 6], [2, 18], [2, -8], [3, 6]],
  [[0, 31], [0, 6], [1, 18], [1, -31], [2, 6], [2, 18], [3, 6]],
];

/** The seam's broken edge at a height: how far left and right the planks are gone. */
function seamGap(y: number): [number, number] | null {
  const t = (y + 31) / 14;
  if (Math.abs(t) > 1) return null;
  const half = 21 * Math.sqrt(1 - t * t * 0.82);
  return [-half - 2 + 2.6 * Math.sin(y * 2.3), half + 1 + 2.4 * Math.sin(y * 3.1 + 1)];
}

/** How far out the seam's rock stands, and what it is there: 1 pure copper, 0 plain rock. */
function seamAt(noise: (x: number, y: number) => number) {
  // The seam runs down across the wall from the left, swelling in the middle, with two thinner strings off it.
  const band = (u: number, y: number) => {
    const wave = 2.2 * Math.sin(u * 0.2 + 0.8) + 3 * (fbm(noise, u * 0.12 + 7, y * 0.12 + 3, 3) - 0.5);
    const main = 1 - Math.abs(y + 30.5 + u * 0.22 - wave) / (4.7 + 1.6 * Math.cos(u * 0.13));
    const string = 1 - Math.abs(y + 22.5 - u * 0.3 - wave) / 1.3;
    const lower = 1 - Math.abs(y + 41 - u * 0.12 + wave) / 1.1;
    return Math.max(main, string * 0.9, lower * 0.8);
  };
  return {
    band,
    out: (u: number, y: number) => {
      const rough = fbm(noise, u * 0.33 + 20, y * 0.33 + 9, 3);
      return -1.6 + 3.4 * rough + 2.6 * clamp(band(u, y) * 1.6, 0, 1) * (0.6 + 0.8 * noise(u * 0.5 + 3, y * 0.5));
    },
  };
}

export function buildShaft(): Mineshaft {
  const rnd = seeded(91);
  const c = new Carpenter(rnd);
  const noise = noise2(29);
  const lamps: Lamp[] = [];
  const halos: Halo[] = [];
  const glints: THREE.Vector3[] = [];
  const roosts: Roost[] = [];

  /** A lantern hung by its ring from `y`. Lower down each is dimmer, as if farther off. */
  const lantern = (u: number, y: number, w: number, power = 1, reach = 17) => {
    const s = 0.85 + 0.15 * power;
    c.beam([u, y, w], [u, y - 0.9 * s, w], 0.1, 0.1, IRON, { kind: BARE });
    c.round([u, y - 1.25 * s, w], [u, y - 0.85 * s, w], 0.62 * s, 0.16 * s, IRON, 6);
    c.round([u, y - 2.3 * s, w], [u, y - 1.25 * s, w], 0.42 * s, 0.42 * s, GLASS, 6, LIT, 0.75 + 0.35 * power);
    c.round([u, y - 2.6 * s, w], [u, y - 2.3 * s, w], 0.6 * s, 0.6 * s, IRON, 6);
    const at = onWall(c.side, [u, y - 1.8 * s, w + 0.5]);
    lamps.push({ at: onWall(c.side, [u, y - 1.8 * s, w + 1.6]), power, reach });
    halos.push({ at, size: 3.4 * s, power });
  };
  const roost = (u: number, y: number, w: number) => roosts.push({ at: onWall(c.side, [u, y, w]), side: c.side });
  /** A pick or shovel leaning on the wall. */
  const tool = (u: number, y: number, w: number, lean: number, pick: boolean) => {
    const top: P = [u + lean, y + 4.6, w - 1.3];
    c.beam([u, y, w], top, 0.28, 0.28, PALE);
    if (pick) {
      c.beam([top[0] - 1.5, top[1] - 0.65, top[2]], [top[0], top[1], top[2]], 0.34, 0.3, IRON, { kind: BARE, lift: 1.5 });
      c.beam([top[0], top[1], top[2]], [top[0] + 1.5, top[1] - 0.65, top[2]], 0.34, 0.3, IRON, { kind: BARE, lift: 1.5 });
    } else c.box(top[0], top[1] - 0.3, top[2] - 0.1, 1.15, 1.5, 0.2, IRON, { kind: BARE, lift: 1.5 });
  };
  const barrel = (u: number, y: number, w: number, r = 1.25, h = 3) => {
    c.round([u, y, w], [u, y + h / 2, w], r * 0.84, r, DECK, 10);
    c.round([u, y + h / 2, w], [u, y + h, w], r, r * 0.84, DECK, 10);
    for (const k of [0.22, 0.78]) c.round([u, y + h * k - 0.13, w], [u, y + h * k + 0.13, w], r * 0.98, r * 0.98, IRON, 10);
  };
  const crate = (u: number, y: number, w: number, s: number) => {
    c.box(u, y, w, s, s * 0.85, s, PLANK);
    for (const k of [-1, 1]) c.box(u + k * s * 0.42, y - 0.02, w + s, s * 0.14, s * 0.9, 0.12, POST);
  };
  const ladder = (u: number, from: number, to: number, w: number) => {
    for (const s of [-1, 1]) c.beam([u + s, from, w], [u + s, to, w - 0.6], 0.3, 0.3, POST, { every: 9 });
    for (let y = from + 1; y < to; y += 1.35) c.beam([u - 1, y, w - (0.6 * (y - from)) / (to - from)], [u + 1, y, w - (0.6 * (y - from)) / (to - from)], 0.2, 0.2, PALE);
  };

  /** A tunnel back into the rock: floor, sides and roof, timbers down it, a lantern by its mouth. */
  const bore = ({ u, y, wide, tall, deep, lamp }: Mouth) => {
    const [l, r, N] = [u - wide / 2, u + wide / 2, 4];
    const jag = Array.from({ length: (N + 1) * 2 }, () => rnd() * 0.8 - 0.2);
    for (let i = 0; i < N; i++) {
      const [a, b] = [-(i / N) * deep, -((i + 1) / N) * deep];
      const [la, lb, ra, rb] = [l - jag[i], l - jag[i + 1], r + jag[i + N + 1], r + jag[i + N + 2] || r];
      c.quad([l, y, a], [r, y, a], [r, y, b], [l, y, b], SLATE, BARE, 1.25);
      c.quad([la, y, a], [lb, y, b], [lb, y + tall, b], [la, y + tall, a], ROCK, BARE, 0.9 + rnd() * 0.2);
      c.quad([ra, y, a], [rb, y, b], [rb, y + tall, b], [ra, y + tall, a], ROCK, BARE, 0.8 + rnd() * 0.2);
    }
    c.quad([l - 1, y, -deep], [r + 1, y, -deep], [r + 1, y + tall, -deep], [l - 1, y + tall, -deep], BLACK, LIT);
    for (const [k, w] of [0.5, -deep * 0.34, -deep * 0.68].entries()) {
      const t = k ? 0.8 : 1.15;
      for (const s of [-1, 1]) c.beam([u + s * (wide / 2 + 0.25), y, w], [u + s * (wide / 2 - 0.1), y + tall, w], t, t, k ? POST : PALE);
      c.box(u, y + tall - (k ? t : 0), w - t / 2, wide + (k ? 0.6 : 3), t, t, k ? POST : PALE);
    }
    if (lamp) lantern(u + wide / 2 - 1.5, y + tall, 1.3, lamp, 11 + lamp * 6);
  };

  // The walls: long planks from post to post, the joints behind the posts, so they read as timber and never as brick.
  const gaps: Gap[][] = [[seamGap], [], [], []];
  const mouths = MOUTHS.map((own, side) => [
    ...own,
    ...LOWER[side].map(([level, u]): Mouth => ({ u, y: GALLERIES[level].y, wide: 7.4 - level * 0.4, tall: 7.6 - level * 0.3, deep: 10, lamp: [0.62, 0.42, 0.28, 0.17][level] })),
  ]);
  for (let side = 0; side < 4; side++) {
    c.side = side;
    for (const m of mouths[side]) gaps[side].push((y) => (y > m.y && y < m.y + m.tall ? [m.u - m.wide / 2, m.u + m.wide / 2] : null));
    let row = 0;
    for (let y = TOP; y > BOTTOM; row++) {
      // Wider planks below, where nobody can count them.
      const h = y > GALLERIES[0].y ? 1.9 + rnd() * 0.7 : 3.2 + rnd() * 0.8;
      const [low, middle] = [y - h, y - h / 2];
      let spans: [number, number][] = [];
      for (let i = row % 2 ? 0 : -1; i < POSTS.length - 1; i += 2) spans.push([i < 0 ? -WALL : POSTS[i], i + 2 >= POSTS.length ? WALL : POSTS[i + 2]]);
      for (const gap of gaps[side]) {
        const cut = gap(middle);
        if (cut) spans = spans.flatMap(([a, b]): [number, number][] => (cut[1] <= a || cut[0] >= b ? [[a, b]] : [[a, cut[0]], [cut[1], b]])).filter(([a, b]) => b - a > 0.5);
      }
      // The dark behind the planks, left open where a tunnel or the seam is.
      let dark: [number, number][] = [[-WALL, WALL]];
      for (const gap of gaps[side]) {
        const cut = gap(middle);
        if (cut) dark = dark.flatMap(([a, b]): [number, number][] => (cut[1] <= a || cut[0] >= b ? [[a, b]] : [[a, cut[0]], [cut[1], b]])).filter(([a, b]) => b > a);
      }
      for (const [a, b] of dark) c.quad([a, low, -0.45], [b, low, -0.45], [b, y, -0.45], [a, y, -0.45], BLACK, LIT);
      for (const [a, b] of spans) {
        const [sag, out] = [(rnd() - 0.5) * 0.16, rnd() * 0.22];
        // A board gone here and there, with only the dark behind it.
        const short = y < -12 && rnd() < 0.035 ? 2 + rnd() * 3 : 0;
        c.beam([a + short, middle + sag, out], [b, middle - sag, out], h - 0.16, 0.7, PLANK, { lift: 0.84 + rnd() * 0.26, every: y > GALLERIES[0].y ? 4.5 : 9 });
      }
      y = low;
    }
    const inGap = (u: number, y0: number, y1: number) => gaps[side].some((g) => [y0, (y0 + y1) / 2, y1].some((y) => {
      const cut = g(y);
      return cut && u > cut[0] - 0.6 && u < cut[1] + 0.6;
    }));
    for (const [i, u] of POSTS.entries()) {
      const t = i % 2 ? 1.25 : 1.6;
      for (let y = TOP; y > BOTTOM; y -= 6) if (!inGap(u, y - 6, y)) c.beam([u, y - 6, 1], [u, y, 1], t, 1.3, POST, { every: 3 });
    }
  }

  // The galleries, going down.
  for (const [level, { y, w }] of GALLERIES.entries())
    for (let side = 0; side < 4; side++) {
      c.side = side;
      const reach = side === TRESTLE && level === 0 ? 12.5 : w;
      const end = side % 2 ? WALL - w : WALL;
      const board = 2 + level * 0.5;
      for (let u = -end + board / 2; u < end; u += board) {
        if (rnd() < 0.012) continue;
        const [a, b]: P[] = [[u, y - 0.25, 0.3], [u + (rnd() - 0.5) * 0.15, y - 0.25, reach + rnd() * 0.5]];
        c.beam(a, b, board - 0.14, 0.5, DECK, { lift: 0.85 + rnd() * 0.25, every: 7 });
      }
      c.box(0, y - 1.5, reach - 1, end * 2, 1, 1, POST, { every: 5 });
      for (const u of POSTS) if (Math.abs(u) < end) c.beam([u, y - 7, 1.4], [u, y - 1, reach - 1], 0.8, 0.8, POST);
      // A rail along its edge.
      for (let u = -end + reach; u <= end - reach + 0.1; u += (2 * (end - reach)) / 8) c.beam([u, y, reach - 0.3], [u, y + 3, reach - 0.3], 0.4, 0.4, POST);
      for (const h of [1.6, 3]) c.box(0, y + h - 0.2, reach - 0.45, 2 * (end - reach), 0.34, 0.3, PALE, { every: 6 });
      // Lanterns along the rails of the lower levels, smaller and dimmer each time: how far down it goes.
      if (level)
        for (const k of [-2, 0, 2]) {
          const u = ((k + (level % 2 ? 1 : 0)) / 4) * (end - reach);
          if (Math.abs(u - CAGE.u) < 7 && side === LIFT) continue;
          c.beam([u, y + 2.8, reach - 0.3], [u, y + 4.8, reach - 0.3], 0.3, 0.3, POST), c.beam([u, y + 4.7, reach - 0.4], [u, y + 4.7, reach + 0.9], 0.24, 0.24, POST);
          lantern(u, y + 4.7, reach + 0.7, [0, 0.5, 0.34, 0.2][level], [0, 13, 11, 9][level]);
        }
      for (const u of [-1, 1]) if (level < 3) ladder(u * (side % 2 ? 24.5 : 12.3) + 3, GALLERIES[level + 1].y, y, 4.6);
      if (level < 3) c.heap(side * 9 - 20, y, 4, 2.6, 1.6, 1.5, 14 - level * 3, 0.5);
      if (level < 2) barrel(28 - side * 7, y, 3.4);
    }
  for (let side = 0; side < 4; side++) {
    c.side = side;
    mouths[side].forEach(bore);
  }

  // The seam: rock and raw copper bulging out where the planks have given way.
  {
    c.side = SEAM;
    const { band, out } = seamAt(noise);
    const tint = new THREE.Color();
    const [N, M] = [46, 30];
    const paint = ([u, y]: P): THREE.Color => {
      const [b, speck] = [band(u, y), 0.7 * noise(u * 0.34 + 40, y * 0.42) + 0.3 * noise(u * 1.1, y * 1.1 + 70)];
      // Weathered green where the damp gets at it: along its lower edge.
      if (b > -0.2 && b < 0.3 && noise(u * 0.2 + 60, y * 0.3) > 0.6) return speck > 0.6 ? MINT : GREEN;
      if (b > 0.1) return tint.copy(UMBER).lerp(COPPER, smoothstep(speck, 0.2, 0.48)).lerp(BRIGHT, smoothstep(speck, 0.55, 0.8) * 0.8).clone();
      return tint.copy(SLATE).lerp(ROCK, smoothstep(speck, 0.3, 0.7)).clone();
    };
    const at = (i: number, j: number): P => {
      const [jx, jy] = [(noise(i * 1.7, j * 1.3 + 50) - 0.5) * 0.8, (noise(i * 1.1 + 30, j * 1.9) - 0.5) * 0.7];
      const [u, y] = [-25 + (i / N) * 50 + jx, -46 + (j / M) * 30 + jy];
      return [u, y, out(u, y) - 1.2];
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const [a, b, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        // One color to a facet, so the metal looks broken and not painted.
        for (const t of [[a, b, d], [a, d, e]] as P[][]) {
          const m: P = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, 0];
          c.tri(t[0], t[1], t[2], paint(m), BARE, 0.94 + rnd() * 0.12);
        }
      }
    // Knuckles of pure copper standing out of it.
    for (let i = 0; i < 46; i++) {
      const u = -18 + rnd() * 36;
      const y = -30.5 - u * 0.22 + (rnd() - 0.5) * 8;
      if (band(u, y) < 0.35) continue;
      const [r, w] = [0.7 + rnd() * 1.5, out(u, y) - 1.2];
      c.lump([u, y, w], r, tint.copy(COPPER).lerp(BRIGHT, rnd() * 0.6).clone(), 0.8, 1);
      if (glints.length < 26) glints.push(onWall(SEAM, [u + r * 0.2, y + r * 0.5, w + r]));
    }
    // Planks sprung loose round the hole, props holding up what's left.
    for (const [u, y, lean, long] of [[-20, -24, -0.5, 7], [19, -22, 0.6, 6], [-23, -37, 0.3, 6], [22, -38, -0.45, 7], [4, -17.6, 0.16, 9]]) c.beam([u, y, 1.4], [u + Math.cos(lean) * long * Math.sign(u), y + Math.sin(lean) * long, 2.6], 1.7, 0.45, PLANK);
    c.box(0, -16.6, 1, 50, 1.7, 1.7, PALE, { every: 4 });
    for (const u of [-23.5, 23.5]) c.beam([u * 1.02, -50, 3.4], [u, -16.6, 1.8], 1.5, 1.5, PALE, { every: 4 });
    // A staging to work it from, and what's been cut down lying below.
    const S = -41;
    for (let u = -9; u <= 13; u += 1.8) c.beam([u, S, 2], [u, S, 6.6], 1.64, 0.4, DECK);
    for (const u of [-9, 2, 13]) c.beam([u, -50, 6], [u, S + (u === 2 ? 0 : 3.4), 6], 0.7, 0.7, POST);
    for (const [a, b] of [[-9, 2], [13, 2]]) c.beam([a, -49, 6], [b, S - 0.6, 6], 0.4, 0.4, POST);
    ladder(10, -50, S + 1.4, 8);
    tool(-5, S, 4.6, 1, true);
    c.heap(6, S + 0.2, 4.4, 2, 1.2, 1, 9, 0.9);
    c.heap(-3, -50, 5, 8, 2.4, 2.8, 60, 0.85);
    tool(17, -50, 4.6, -1.2, false);
    lantern(-14, -16.4, 4.2, 1.15, 23);
    lantern(12, -16.4, 4.2, 1.15, 23);
    lantern(1.8, -36.8, 6.9, 0.9, 13);
    c.beam([-14, -16, 1], [-14, -16, 4.6], 0.4, 0.4, IRON, { kind: BARE });
    c.beam([12, -16, 1], [12, -16, 4.6], 0.4, 0.4, IRON, { kind: BARE });
    c.beam([1.8, -40, 6], [1.8, -36.6, 7], 0.4, 0.4, POST);
    // A bar over the right of it, where three sleep.
    c.beam([28, -18.4, 1], [28, -18.4, 6], 0.8, 0.8, POST), c.beam([38, -18.4, 1], [38, -18.4, 6], 0.8, 0.8, POST);
    c.box(33, -18.8, 5, 12, 0.8, 0.9, POST);
    for (const u of [30, 32.7, 36]) roost(u, -18.8, 5.5);
  }

  // The trestle, and the chute that fills its carts.
  {
    c.side = TRESTLE;
    const { y, w, half } = TRACK;
    for (const r of [-1, 1]) {
      c.box(0, y - 0.35, w + r * 1.45 - 0.16, 2 * WALL + 26, 0.42, 0.32, IRON, { kind: BARE, lift: 1.9, every: 4 });
      c.box(0, y - 2.1, w + r * 1.7 - 0.45, 2 * WALL, 1.2, 0.9, POST, { every: 5 });
    }
    for (let u = -WALL - 10; u <= WALL + 10; u += 1.7) c.beam([u, y - 0.65, w - half], [u, y - 0.65, w + half + 0.5 * rnd()], 0.85, 0.5, DECK);
    const foot = GALLERIES[0].y;
    for (let u = -40; u <= 40; u += 10) {
      for (const s of [-1, 1]) c.beam([u, foot, w + s * 3.7], [u, y - 2, w + s * 1.7], 1, 1, POST);
      c.beam([u, y - 2.5, w - 2.6], [u, y - 2.5, w + 2.6], 1, 1, POST);
      c.beam([u, foot + 7.4, w - 3.1], [u, foot + 7.4, w + 3.1], 0.7, 0.7, POST);
      if (u < 40) {
        c.beam([u, foot + 0.6, w + 3.5], [u + 10, y - 2.8, w + 1.9], 0.55, 0.4, PLANK);
        c.beam([u + 10, foot + 0.6, w + 3.6], [u, y - 2.8, w + 2], 0.55, 0.4, PLANK);
      }
    }
    // The chute: a hopper on the wall, its lip over the track, ore behind the gate.
    const U = -17;
    const top = [[U - 5.5, 0.6], [U + 5.5, 0.6], [U + 5.5, 7.2], [U - 5.5, 7.2]] as const;
    const lip = [[U - 1.9, 5.2], [U + 1.9, 5.2], [U + 1.9, 9], [U - 1.9, 9]] as const;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      for (let k = 0; k < 4; k++) {
        const at = (e: number, v: number): P => [lerp(top[e][0], lip[e][0], v), lerp(-15, -24.6, v), lerp(top[e][1], lip[e][1], v)];
        c.quad(at(i, k / 4), at(j, k / 4), at(j, (k + 1) / 4 - 0.02), at(i, (k + 1) / 4 - 0.02), PLANK, WOOD, 0.9 + rnd() * 0.2, false, [[0, k * 3], [9, k * 3], [9, k * 3 + 2.5], [0, k * 3 + 2.5]]);
      }
    }
    for (const s of [-1, 1]) c.beam([U + s * 5.4, -15, 7.2], [U + s * 2, -24.6, 9], 0.6, 0.6, POST), c.beam([U + s * 5, -29, 1], [U + s * 5, -15, 6.4], 0.9, 0.9, POST);
    c.box(U, -15.6, 6.8, 11.8, 0.9, 0.7, PALE), c.box(U, -24.9, 8.9, 4.4, 0.8, 0.3, IRON, { kind: BARE, lift: 1.5 });
    c.heap(U, -16.4, 3.9, 4.8, 2.8, 2.4, 40, 0.8);
    for (let i = 0; i < 6; i++) glints.push(onWall(TRESTLE, [U - 4 + i * 1.6, -14 - (i % 2), 6.6]));
    // Spilt ore on the gallery, a spare pair of wheels, tools.
    c.heap(U + 2, foot, 10, 4, 1.4, 1.6, 26, 0.75);
    c.round([20, foot + 1, 3], [23.4, foot + 1, 3], 0.2, 0.2, IRON, 6);
    for (const u of [20.4, 23]) c.round([u - 0.2, foot + 1, 3], [u + 0.2, foot + 1, 3], 1, 1, RUST, 10);
    tool(27, foot, 3.4, 0.9, false), tool(29.5, foot, 3.4, -0.7, true);
    lantern(-29.5, -19.4, 4.6, 1.1, 21), lantern(8, -19.4, 4.6, 1.15, 23), lantern(33, -19.4, 4.6, 1, 20);
    for (const u of [-29.5, 8, 33]) c.beam([u, -19.2, 1], [u, -19.2, 5.2], 0.6, 0.6, POST), c.beam([u, -22.6, 1.2], [u, -19.4, 4], 0.4, 0.4, POST);
    lantern(0, y - 3, w + 2.2, 0.8, 13);
    for (const u of [13, 15.6, 24.5]) roost(u, y - 2.1, w + 1.7);
  }

  // The waterwheel's stand, its flume, and the pump it works.
  {
    c.side = WATER;
    const { u, y, w, r, wide } = WHEEL;
    // The flume: out of the rock on the left, along brackets, its end just past the top of the wheel.
    const F = y + r + 1.4;
    for (const s of [-1, 1]) c.beam([-37, F + 1.7, w + s * 1.6], [u + 0.6, F + 1.1, w + s * 1.6], 1.6, 0.3, PALE, { every: 4 });
    c.beam([-37, F + 0.75, w], [u + 0.6, F + 0.15, w], 0.35, 3.2, DECK, { every: 4 });
    for (const x of [-34, -26, -18]) c.beam([x, F - 6, 1.2], [x, F + 0.2, w + 1.4], 0.7, 0.7, POST), c.beam([x, F + 0.1, 0.6], [x, F + 0.1, w + 2.4], 0.7, 0.7, POST);
    c.round([-37, F + 1.9, -1], [-37, F + 1.9, 2.4], 2.5, 2.5, RUST, 12);
    c.round([-37, F + 1.9, 2.42], [-37, F + 1.9, 2.5], 1.9, 1.9, BLACK, 12, LIT, 0);
    c.quad([-38.6, F + 0.9, w - 1.4], [-35, F + 0.9, w - 1.4], [-35, F + 0.9, w + 1.4], [-38.6, F + 0.9, w + 1.4], DECK, WOOD);
    c.box(-38.6, F, w - 1.7, 0.4, 2.4, 3.4, PALE);
    for (const x of [-31, -28.4, -21.6]) roost(x, F - 0.2, w + 1.9);
    // Its stand: two trestles either side, bearings on top.
    const foot = GALLERIES[0].y;
    for (const z of [w - wide / 2 - 0.9, w + wide / 2 + 0.9]) {
      for (const s of [-1, 1]) c.beam([u + s * 6.5, foot, z], [u + s * 0.5, y - 0.6, z], 1, 0.8, POST, { every: 4 });
      c.box(u, y - 1.2, z - 0.55, 3, 1.4, 1.1, PALE), c.box(u, foot + 5, z - 0.3, 8.4, 0.7, 0.6, POST);
    }
    // The tail race under it, and its spout over the gallery's edge.
    for (const s of [-1, 1]) c.box(u + 1, foot, w + s * 2.4 - 0.2, 20, 1.9, 0.4, PALE, { every: 4 });
    c.box(u - 9, foot, w - 2.4, 0.4, 1.9, 4.8, PALE);
    c.beam([u + 11, foot + 0.6, w], [u + 11, foot + 0.2, 10.6], 4.4, 0.4, DECK);
    for (const s of [-1, 1]) c.beam([u + 11 + s * 2.2, foot + 1.2, w - 2.4], [u + 11 + s * 2.2, foot + 0.9, 10.6], 1.6, 0.3, PALE);
    // The pump: a stand for the rocker, and pipes going down the shaft.
    const p = ROCKER;
    for (const z of [p.w - 1.5, p.w + 1.5]) for (const s of [-1, 1]) c.beam([p.u + s * 3.6, foot, z - 2], [p.u + s * 0.35, p.y + 0.4, z], 0.8, 0.7, POST);
    c.beam([p.u, p.y, p.w - 2.2], [p.u, p.y, p.w + 2.2], 0.7, 0.7, IRON, { kind: BARE, lift: 1.4 });
    c.box(p.u + 1, foot, 0.4, 12, 0.6, 11.4, POST);
    const pipe = p.u + p.arm;
    c.round([pipe, BOTTOM + 40, p.w], [pipe, foot + 6, p.w], 0.95, 0.95, RUST, 9, BARE, 1.1);
    for (const h of [foot + 6, foot + 2, -62, -78, -95]) c.round([pipe, h - 0.5, p.w], [pipe, h, p.w], 1.4, 1.4, IRON, 9, BARE, 1.4);
    c.round([pipe, foot + 4.4, p.w], [30, foot + 4.4, p.w - 3], 0.7, 0.7, RUST, 8), c.round([30, foot + 4.8, p.w - 3], [30, foot + 3, p.w - 3], 0.75, 0.75, RUST, 8);
    barrel(30, foot, p.w - 3, 1.8, 2.6);
    c.round([30, foot + 2.62, p.w - 3], [30, foot + 2.66, p.w - 3], 1.35, 1.35, SLATE, 10);
    crate(37, foot, 2, 3), crate(39.6, foot, 3.4, 2.2), tool(33, foot, 3.2, 0.9, true);
    lantern(9.5, -19.5, 4.6, 1.15, 23), lantern(-17.5, -29, 4.6, 1.05, 20), lantern(27, -21, 4.6, 1.05, 21);
    for (const [x, h] of [[9.5, -19.3], [-17.5, -28.8], [27, -20.8]]) c.beam([x, h, 1], [x, h, 5.2], 0.6, 0.6, POST), c.beam([x, h - 3.4, 1.2], [x, h - 0.2, 4], 0.4, 0.4, POST);
  }

  // The lift: its landing with ore waiting to go up, the guides, and the winding gear over it.
  {
    c.side = LIFT;
    const { y, w, from, to } = LANDING;
    for (let u = from + 1; u < to; u += 2) c.beam([u, y - 0.3, 0.3], [u, y - 0.3, w + rnd() * 0.4], 1.86, 0.6, DECK, { lift: 0.85 + rnd() * 0.25, every: 4 });
    for (const z of [w - 1.6, w / 2]) c.box((from + to) / 2, y - 2, z, to - from, 1.4, 1.2, POST, { every: 4 });
    for (const u of [-24.5, -12.3, 0, 12.3, 24.5]) c.beam([u, y - 12, 1.4], [u, y - 1.6, w - 1.4], 1.1, 1.1, POST, { every: 4 });
    // The rail, open where the cage comes in.
    const gate = [CAGE.u - 5.4, CAGE.u + 5.4];
    for (const [a, b] of [[from + 0.4, gate[0]], [gate[1], to - 0.4]]) {
      const n = Math.max(1, Math.round((b - a) / 5));
      for (let i = 0; i <= n; i++) c.beam([lerp(a, b, i / n), y, w - 0.5], [lerp(a, b, i / n), y + 3.4, w - 0.5], 0.55, 0.55, POST);
      for (const h of [1.8, 3.4]) c.beam([a, y + h, w - 0.5], [b, y + h, w - 0.5], 0.42, 0.36, PALE, { every: 4 });
    }
    // Guides for the cage, tied back to the wall at every level.
    for (const s of [-1, 1]) {
      const g = CAGE.u + s * (CAGE.wide / 2 + 0.75);
      c.beam([g, BOTTOM, CAGE.w], [g, TOP - 1, CAGE.w], 0.8, 0.9, PALE, { every: 5 });
      for (const h of [-11, ...GALLERIES.map((k) => k.y - 0.8)]) c.beam([g, h, 0.6], [g, h, CAGE.w], 0.9, 0.9, POST);
    }
    c.box(CAGE.u, -11.6, CAGE.w - 1.7, CAGE.wide + 5, 1.2, 0.9, PALE), c.box(CAGE.u, -11.6, CAGE.w + 0.9, CAGE.wide + 5, 1.2, 0.9, PALE);
    // Rails from the tunnel to the gate, a cart waiting on them, ore and tools.
    for (const r of [-1.2, 1.2]) c.beam([6 + r, y + 0.2, -14], [6 + r, y + 0.2, 9.4], 0.3, 0.36, IRON, { kind: BARE, lift: 1.9, every: 3 });
    for (let z = -12; z < 9; z += 1.8) c.box(6, y, z, 3.8, 0.24, 0.8, POST);
    cart(c, [6, y + 0.35, 4.4], true);
    c.heap(17.5, y, 5.6, 5.2, 3.2, 4.2, 95, 0.8);
    for (let i = 0; i < 8; i++) glints.push(onWall(LIFT, [14.4 + (i % 4) * 2.1, y + 1.6 + (i % 3) * 0.9, 8.2]));
    crate(-22.6, y, 1.6, 3.4), crate(-22.2, y + 2.9, 2, 2.4), barrel(-18.4, y, 3), barrel(-4.4, y, 2.8), barrel(-1.6, y, 3.2, 1, 2.4);
    tool(24.6, y, 3.6, 0.8, true), tool(-7.4, y, 3, 0.7, false);
    // The signal bell by the gate.
    c.beam([-5.6, y, 1.4], [-5.6, y + 8.6, 1.4], 0.6, 0.6, POST), c.beam([-5.6, y + 8.3, 1.4], [-5.6, y + 8.3, 4.2], 0.45, 0.45, POST);
    c.round([-5.6, y + 6.6, 3.7], [-5.6, y + 7.9, 3.7], 0.95, 0.4, BRIGHT, 10, BARE, 0.9);
    lantern(-19.5, -19.2, 4.6, 1.1, 21), lantern(16.5, -19.2, 4.6, 1.2, 23), lantern(34, -24, 4.6, 0.9, 17);
    for (const [u, h] of [[-19.5, -19], [16.5, -19], [34, -23.8]]) c.beam([u, h, 1], [u, h, 5.2], 0.6, 0.6, POST), c.beam([u, h - 3.4, 1.2], [u, h - 0.2, 4], 0.4, 0.4, POST);
    c.box(25.5, -18.6, 5, 9, 0.8, 0.9, POST);
    for (const u of [22, 29]) c.beam([u, -18.2, 1], [u, -18.2, 6], 0.7, 0.7, POST);
    for (const u of [23.6, 26.8]) roost(u, -18.6, 5.5);
  }
  return { geometry: c.bake(lamps), halos, glints, roosts };
}

/** A mine cart, its wheels on the rails at `y`: `out` runs it out from the wall instead of along it. */
function cart(c: Carpenter, [u, y, w]: P, out: boolean): void {
  const at = (a: number, h: number, b: number): P => (out ? [u + b, y + h, w + a] : [u + a, y + h, w + b]);
  // A tub wider at the top, its iron straps, a heap of ore.
  const ring = (l: number, b: number, h: number) => [at(-l, h, b), at(l, h, b), at(l, h, -b), at(-l, h, -b)];
  const [low, high] = [ring(2, 1.35, 1), ring(2.65, 1.95, 3.7)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    c.quad(low[i], low[j], high[j], high[i], RUST, BARE, i % 2 ? 0.95 : 1.12);
    c.beam(high[i], high[j], 0.36, 0.36, IRON, { kind: BARE, lift: 1.5 });
    c.beam(low[i], high[i], 0.3, 0.3, IRON, { kind: BARE, lift: 1.3 });
  }
  for (const a of [-0.9, 0.9]) for (const b of [-1, 1]) c.beam(at(a, 1, b * 1.4), at(a * 1.15, 3.7, b * 2), 0.3, 0.14, IRON, { kind: BARE, lift: 1.3 });
  c.beam(at(-2.9, 0.95, 0), at(2.9, 0.95, 0), 0.4, 1.6, IRON, { kind: BARE });
  for (const a of [-1.35, 1.35]) for (const b of [-1.45, 1.45]) c.round(at(a, 0.75, b - 0.16), at(a, 0.75, b + 0.16), 0.75, 0.75, IRON, 10, BARE, 1.35);
  const [du, dw] = out ? [1.4, 2] : [2, 1.4];
  c.heap(u, y + 3.3, w, du, dw, 1.1, 22, 0.95);
}

/**
 * What moves is built on side 0's wall at u = 0, and stands in a group turned to its own side (workings.ts); the wheels and
 * rods, which turn, are built about their own middles.
 */
const lampOn = (at: P, power: number, reach: number): Lamp => ({ at: onWall(0, at), power, reach });

/** Three loaded carts coupled together, the middle one at u = 0, running toward +u, a lantern on the first. */
export const TRAIN = { gap: 6.6, half: 9.6, lamp: [9.7, 4.9, 0] as P };
export function buildTrain(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(23));
  for (let i = -1; i <= 1; i++) {
    cart(c, [i * TRAIN.gap, TRACK.y, TRACK.w], false);
    if (i < 1) c.beam([i * TRAIN.gap + 2.7, TRACK.y + 0.95, TRACK.w], [(i + 1) * TRAIN.gap - 2.7, TRACK.y + 0.95, TRACK.w], 0.25, 0.25, IRON, { kind: BARE, lift: 1.5 });
  }
  const [u, h] = [TRAIN.lamp[0] - 0.3, TRACK.y + TRAIN.lamp[1]];
  c.beam([TRAIN.gap + 2.6, TRACK.y + 3.6, TRACK.w], [u, h + 0.7, TRACK.w], 0.24, 0.24, IRON, { kind: BARE });
  c.round([u, h - 0.5, TRACK.w], [u, h + 0.5, TRACK.w], 0.4, 0.4, GLASS, 6, LIT, 1.1);
  c.round([u, h + 0.5, TRACK.w], [u, h + 0.9, TRACK.w], 0.6, 0.15, IRON, 6);
  return c.bake([-26, 0, 26].map((x) => lampOn([x, TRACK.y + 9, TRACK.w + 6], 0.55, 24)));
}

/** The wheel about its axle, turning in the plane of the wall: two rims, spokes, and buckets between them. */
export function buildWheel(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(31), true);
  const { r, wide } = WHEEL;
  const N = 20;
  const spot = (a: number, d: number, z: number): P => [Math.sin(a) * d, Math.cos(a) * d, WALL + z];
  for (const z of [-wide / 2, wide / 2])
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
      c.beam(spot(a, r - 0.75, z), spot(b, r - 0.75, z), 1.5, 0.4, i % 2 ? PALE : DECK);
      if (i % 5 === 0) c.beam(spot(a, 0, z), spot(a, r - 1, z), 0.85, 0.5, DECK, { every: 3 });
      if (i % 5 === 0) c.beam(spot(a, r * 0.56, z), spot(a + (Math.PI * 2 * 5) / N, r * 0.56, z), 0.5, 0.35, POST);
    }
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    // Each a trough open toward the way it turns, so it fills at the top and spills at the bottom.
    const [p, q, s] = [spot(a, r - 1.7, 0), spot(a + 0.05, r - 0.8, 0), spot(a - 0.16, r + 0.1, 0)];
    c.beam(p, q, 0.22, wide - 0.4, PLANK), c.beam(q, s, 0.22, wide - 0.4, DECK);
  }
  c.round([0, 0, WALL - wide / 2 - 2], [0, 0, WALL + PIN.w - WHEEL.w - 0.7], 0.85, 0.85, POST, 10);
  c.round([0, 0, WALL - wide / 2 - 0.5], [0, 0, WALL + wide / 2 + 0.5], 1.7, 1.7, IRON, 12, BARE, 1.3);
  // The crank, and its pin.
  const front = WALL + PIN.w - WHEEL.w;
  c.beam([0, -0.8, front - 0.75], [0, PIN.r + 0.5, front - 0.75], 1, 0.5, IRON, { kind: BARE, lift: 1.6 });
  c.round([0, PIN.r, front - 0.8], [0, PIN.r, front + 0.6], 0.36, 0.36, IRON, 8, BARE, 2);
  return c.bake([], true);
}

/** The rod from the wheel's pin to the rocker, lying along +u from its own end. */
export const ROD_LONG = 23.8;
export function buildRod(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(37), true);
  c.beam([0, 0, WALL], [ROD_LONG, 0, WALL], 0.7, 0.5, PALE);
  for (const u of [0, ROD_LONG]) c.round([u, 0, WALL - 0.35], [u, 0, WALL + 0.4], 0.75, 0.75, IRON, 10, BARE, 1.6);
  return c.bake([], true);
}
/** The rocker about its pivot: one arm up, one out to the right over the pump. */
export function buildRocker(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(41), true);
  const n = ROCKER.arm;
  for (const z of [-0.55, 0.55]) {
    c.beam([0, -0.4, WALL + z], [0, n + 0.4, WALL + z], 0.9, 0.36, PALE), c.beam([-0.4, 0, WALL + z], [n + 0.4, 0, WALL + z], 0.9, 0.36, PALE);
    c.beam([0, n * 0.8, WALL + z], [n * 0.8, 0, WALL + z], 0.55, 0.3, DECK);
  }
  for (const [u, y] of [[0, 0], [0, n], [n, 0]]) c.round([u, y, WALL - 0.9], [u, y, WALL + 0.9], 0.6, 0.6, IRON, 10, BARE, 1.6);
  return c.bake([], true);
}
/** The pump's own rod, hanging from the rocker's end down into the pipe. */
export function buildPlunger(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(43), true);
  c.beam([0, 0.3, WALL], [0, -16, WALL], 0.42, 0.42, IRON, { kind: BARE, lift: 2 });
  return c.bake([], true);
}

/** The lift's cage, its floor at the middle of u and y, and its ropes going up out of sight. */
export const CAGE_LAMP: P = [0, CAGE.tall - 2.3, 0];
export function buildCage(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(47));
  const { wide, tall, deep, w } = CAGE;
  const [x, z] = [wide / 2 - 0.3, deep / 2 - 0.3];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.beam([sx * x, 0, w + sz * z], [sx * x, tall, w + sz * z], 0.62, 0.62, PALE);
  for (let i = 0; i < 4; i++) c.box(-x + 0.9 + i * ((2 * x - 1.8) / 3), -0.5, w - z - 0.3, 1.7, 0.5, deep, DECK);
  // A pitched iron roof with a gap for the rope.
  for (const s of [-1, 1]) c.quad([-x - 0.6, tall - 0.2, w + s * (z + 0.7)], [x + 0.6, tall - 0.2, w + s * (z + 0.7)], [x + 0.6, tall + 1.5, w], [-x - 0.6, tall + 1.5, w], RUST, BARE, s > 0 ? 1 : 1.2);
  for (const h of [1.5, 3.1]) {
    for (const s of [-1, 1]) c.beam([s * x, h, w - z], [s * x, h, w + z], 0.3, 0.3, IRON, { kind: BARE, lift: 1.5 });
    c.box(0, h - 0.15, w + z - 0.15, 2 * x, 0.3, 0.3, IRON, { kind: BARE, lift: 1.5 });
  }
  for (const s of [-1, 1]) c.beam([s * x, 3.1, w + z], [s * (x - 2.6), tall, w + z], 0.36, 0.3, POST);
  c.box(0, tall - 0.5, w + z - 0.3, 2 * x, 0.6, 0.6, PALE), c.box(0, tall - 0.5, w - z - 0.3, 2 * x, 0.6, 0.6, PALE);
  c.round([0, CAGE_LAMP[1] - 0.6, w], [0, CAGE_LAMP[1] + 0.6, w], 0.5, 0.5, GLASS, 6, LIT, 1.1);
  c.round([0, CAGE_LAMP[1] + 0.6, w], [0, CAGE_LAMP[1] + 1.1, w], 0.75, 0.2, IRON, 6), c.beam([0, CAGE_LAMP[1] + 1, w], [0, tall + 1.4, w], 0.14, 0.14, IRON, { kind: BARE });
  heapIn(c, w);
  return c.bake([lampOn([0, CAGE_LAMP[1], w + 1], 1, 13)], false);
}
/** A little ore riding up on its floor. */
function heapIn(c: Carpenter, w: number): void {
  c.heap(1.3, 0, w - 0.6, 1.5, 1.2, 1.2, 16, 0.95);
}
/** The counterweight: an iron block in a frame, hung from its middle. */
export function buildCounterweight(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(59));
  c.box(0, -5, CAGE.w - 0.6, 1.2, 4.2, 1.2, IRON, { kind: BARE, lift: 1.4 });
  c.box(0, -0.8, CAGE.w - 0.4, 0.5, 0.9, 0.8, RUST, { kind: BARE });
  return c.bake([]);
}
/** The wheel the rope runs over, about its axle. */
export function buildSheave(): THREE.BufferGeometry {
  const c = new Carpenter(seeded(53), true);
  const { r } = SHEAVE;
  const spot = (a: number, d: number, z = 0): P => [Math.sin(a) * d, Math.cos(a) * d, WALL + z];
  for (let i = 0; i < 16; i++) {
    const [a, b] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
    c.beam(spot(a, r), spot(b, r), 0.42, 0.6, IRON, { kind: BARE, lift: 1.7 });
    if (i % 4 === 0) c.beam(spot(a, 0), spot(a, r), 0.36, 0.3, RUST, { kind: BARE, lift: 1.3 });
  }
  c.round([0, 0, WALL - 0.5], [0, 0, WALL + 0.5], 0.6, 0.6, IRON, 8, BARE, 1.6);
  return c.bake([], true);
}

/** The water's faces: `run` is how far down its way a corner is, `edge` 0 at the sides of a stream. */
export function buildWater(): THREE.BufferGeometry {
  const position: number[] = [];
  const flow: number[] = [];
  let long = 0;
  const run = (path: P[], wide: (k: number) => number, along: 'u' | 'w', thin: (k: number) => number) => {
    for (let i = 0; i + 1 < path.length; i++) {
      const step = Math.hypot(...[0, 1, 2].map((a) => path[i + 1][a] - path[i][a]));
      const corner = (j: number, s: number) => {
        const [u, y, w] = path[j];
        const half = wide(j / (path.length - 1)) / 2;
        const at = onWall(WATER, along === 'w' ? [u, y, w + s * half] : [u + s * half, y, w]);
        position.push(at.x, at.y, at.z);
        flow.push(s * half, long + (j > i ? step : 0), 1 - Math.abs(s), thin(j / (path.length - 1)));
      };
      for (const [s, t] of [[-1, 0], [0, 1]]) for (const [j, k] of [[i, s], [i, t], [i + 1, t], [i, s], [i + 1, t], [i + 1, s]]) corner(j, k);
      long += step;
    }
  };
  const { u, y, w, r } = WHEEL;
  const F = y + r + 1.4;
  const foot = GALLERIES[0].y;
  run([[-37, F + 1.75, w], [-18, F + 1.4, w], [u + 0.6, F + 1.1, w]], () => 3, 'w', () => 1);
  // Over the lip and down with the buckets, thinning as they carry it off.
  const over: P[] = [[u + 0.6, F + 1.1, w], [u + 1.6, F + 0.8, w]];
  for (let a = 0.32; a < 2.75; a += 0.16) over.push([u + Math.sin(a) * (r + 0.45), y + Math.cos(a) * (r + 0.45), w]);
  run(over, () => 2.7, 'w', (k) => 0.95 - 0.5 * k);
  run([[u + 3.6, y - r + 0.2, w], [u + 3.9, foot + 1.3, w]], () => 2.6, 'w', () => 0.45);
  run([[u - 8.6, foot + 1.25, w], [u + 11, foot + 1.2, w]], () => 4.4, 'w', () => 0.8);
  // Out of the spout, and down the shaft until it's lost.
  const fall: P[] = [[u + 11, foot + 1.15, w - 2], [u + 11, foot + 0.9, 10.6]];
  for (let t = 0.25; t < 3.6; t += 0.25) fall.push([u + 11, foot + 0.9 - t * t * 5.5, 10.6 + t * 1.5]);
  run(fall, (k) => 3.6 + 1.6 * k, 'u', (k) => 0.9 * (1 - k));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
  return geo;
}
