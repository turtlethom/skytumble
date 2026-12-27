import * as THREE from 'three';
import { fbm, noise2, seeded } from './scenery';

/**
 * The Hollow Deep's drowned city (2026-12-26): a forgotten city cut into the chasm's four walls, stepping down in terraces
 * until the dark takes it. Every wall has its landmark, one for each turn of the view: a temple front, a broken aqueduct,
 * a waterfall out of a great arch, and a domed hall broken open. Houses, towers and stairs fill in between, and nobody has
 * mended any of it for a thousand years: roofs down, walls breached, corners gone, rubble where it fell, dead vines over it all.
 *
 * All of it is one mesh, shaded by hand into vertex colors (the board's light never touches it), its courses of masonry
 * drawn by the material (hollow.ts). Places are measured on a wall as the viewer sees it: `u` to the right, `v` up, `w` out
 * from the cliff toward the middle.
 */

/** The cliffs' distance from the middle. `frame` in hollow.ts scales the whole city with the board. */
export const WALL = 56;
/** How far below the board the whole city hangs, so its landmarks stand clear along the top of the screen. */
const SUNK = 9;
/** The terraces: how high each floor lies, and how far out it reaches. */
export const TERRACES = [
  { v: -21, w: 6 },
  { v: -32, w: 11 },
  { v: -44, w: 16 },
  { v: -58, w: 21 },
  { v: -76, w: 25 },
];
const BOTTOM = -150;
/** Where each landmark's middle is, and the ground it keeps to itself on the terraces it stands before. */
export const LANDMARKS = [
  { name: 'temple', u: 2, v: -24, clear: 21 },
  { name: 'aqueduct', u: 0, v: -24, clear: 0 },
  { name: 'falls', u: -8, v: -27, clear: 17 },
  { name: 'rotunda', u: -9, v: -26, clear: 15 },
];

export interface Spot {
  side: number;
  u: number;
  v: number;
  w: number;
}

export interface City {
  geometry: THREE.BufferGeometry;
  /** Doorways the wisps go between. */
  doors: Spot[];
}

/** A place on a wall, in the scene: side 0 is north, then east, south and west. */
export function onWall({ side, u, v: up, w }: Spot, out = new THREE.Vector3()): THREE.Vector3 {
  const [d, v] = [WALL - w, up - SUNK];
  if (side === 0) return out.set(u, v, -d);
  if (side === 1) return out.set(d, v, u);
  if (side === 2) return out.set(-u, v, d);
  return out.set(-d, v, -u);
}

const STONE = new THREE.Color(0x8fa39b);
const PALE = new THREE.Color(0xb4c3b8);
const ROOF = new THREE.Color(0x6c8583);
const ROCK = new THREE.Color(0x5d6f6b);
const DARK = new THREE.Color(0x070b0b);
const VINE = new THREE.Color(0x3d5a48);
/** Moonlight from high up on the left, a little in front of the wall, the same on all four. */
const MOON = new THREE.Vector3(-0.45, 0.72, 0.53).normalize();

type P = [number, number, number];

/** Flat-colored faces on one wall, gathered up. `course` is 1 on built stone, which gets masonry, 0 on
 * bare stone, and -1 in the shadow of an opening, which no light reaches. */
class Mason {
  readonly position: number[] = [];
  readonly color: number[] = [];
  readonly course: number[] = [];
  readonly wall: number[] = [];
  side = 0;
  /** The landmarks catch the moon; the city round them stays dim, so they stand out from it and the board from both. */
  bright = 1;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private n = new THREE.Vector3();
  private at = new THREE.Vector3();

  /** How much light reaches a place: moonlight round the landmark, less with every terrace down. */
  private light(u: number, v: number): number {
    const mark = LANDMARKS[this.side];
    const pool = Math.exp(-(((u - mark.u) / 24) ** 2) - ((v - mark.v - 4) / 17) ** 2);
    return this.bright * (0.45 + 0.75 * pool) * THREE.MathUtils.smoothstep(v, -84, -20);
  }

  vertex([u, v, w]: P, color: THREE.Color, k: number, course: number): void {
    onWall({ side: this.side, u, v, w }, this.at);
    this.position.push(this.at.x, this.at.y, this.at.z);
    const lit = k * this.light(u, v);
    this.color.push(color.r * lit, color.g * lit, color.b * lit);
    this.course.push(color === DARK ? -1 : course);
    this.wall.push(u, v, w);
  }

  tri(p: P, q: P, r: P, color: THREE.Color, course = 1, lift = 1): void {
    this.a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    this.b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
    this.n.crossVectors(this.a, this.b).normalize();
    const k = (0.2 + 0.85 * Math.max(0, this.n.dot(MOON))) * lift;
    for (const c of [p, q, r]) this.vertex(c, color, k, course);
  }

  /** Corners counterclockwise as seen from its lit side. */
  quad(p: P, q: P, r: P, s: P, color: THREE.Color, course = 1, lift = 1): void {
    this.tri(p, q, r, color, course, lift);
    this.tri(p, r, s, color, course, lift);
  }

  /** A block standing on `v`, its back at `w`, `u` its middle; `lean` tips it over sideways, `turn` spins it on the spot. */
  box(u: number, v: number, w: number, du: number, dv: number, dw: number, color = STONE, course = 1, lift = 1, lean = 0, turn = 0): void {
    const [cl, sl, ct, st] = [Math.cos(lean), Math.sin(lean), Math.cos(turn), Math.sin(turn)];
    const at = (x: number, y: number, z: number): P => {
      const [a, b] = [x * du, y * dv];
      const [lu, lv, lw] = [a * cl - b * sl, a * sl + b * cl, (z - 0.5) * dw];
      return [u + lu * ct + lw * st, v + lv, w + dw / 2 - lu * st + lw * ct];
    };
    const [a, b, c, d] = [at(-0.5, 0, 1), at(0.5, 0, 1), at(0.5, 1, 1), at(-0.5, 1, 1)];
    const [e, f, g, h] = [at(-0.5, 0, 0), at(0.5, 0, 0), at(0.5, 1, 0), at(-0.5, 1, 0)];
    this.quad(a, b, c, d, color, course, lift);
    this.quad(d, c, g, h, color, course, lift);
    this.quad(b, f, g, c, color, course, lift);
    this.quad(e, a, d, h, color, course, lift);
    if (turn || lean) this.quad(f, e, h, g, color, course, lift);
  }

  /** A round column: foot, a shaft narrowing upward, and its capital. `h` short of `full` is broken off at a slant. */
  column(u: number, v: number, w: number, r: number, h: number, full = h): void {
    const N = 12;
    this.box(u, v, w - r * 1.35, r * 2.7, r * 0.6, r * 2.7, PALE, 0);
    const [y0, whole] = [v + r * 0.6, h === full];
    const y1 = v + h - (whole ? r * 0.8 : 0);
    const top = r * (1 - 0.16 * (h / full));
    const ring = (i: number, rr: number, y: number): P => {
      const a = (i / N) * Math.PI * 2;
      return [u + Math.cos(a) * rr, whole || y === y0 ? y : y + Math.cos(a) * r * 0.8 + (i % 2) * 0.4, w + Math.sin(a) * rr];
    };
    for (let i = 0; i < N; i++) {
      // Every other face darker: its flutes, as far off as this.
      this.quad(ring(i + 1, r, y0), ring(i, r, y0), ring(i, top, y1), ring(i + 1, top, y1), PALE, 0, i % 2 ? 1 : 0.72);
      if (!whole) this.tri([u, y1, w], ring(i + 1, top, y1), ring(i, top, y1), PALE, 0, 0.9);
    }
    if (whole) {
      this.box(u, y1, w - r * 1.15, r * 2.3, r * 0.4, r * 2.3, PALE, 0);
      this.box(u, y1 + r * 0.4, w - r * 1.4, r * 2.8, r * 0.4, r * 2.8, PALE, 0);
    }
  }

  /** A drum of a fallen column on its side. */
  drum(u: number, v: number, w: number, r: number, l: number, turn: number): void {
    const N = 10;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (i: number, x: number, k = 1): P => {
      const a = (i / N) * Math.PI * 2;
      const z = Math.sin(a) * r * k;
      return [u + x * c + z * s, v + r + Math.cos(a) * r * k, w - x * s + z * c];
    };
    for (let i = 0; i < N; i++) {
      this.quad(at(i, -l / 2), at(i + 1, -l / 2), at(i + 1, l / 2), at(i, l / 2), PALE, 0, i % 2 ? 1 : 0.75);
      this.tri(at(0, l / 2, 0), at(i, l / 2), at(i + 1, l / 2), PALE, 0);
      this.tri(at(0, -l / 2, 0), at(i + 1, -l / 2), at(i, -l / 2), PALE, 0);
    }
  }

  /** An arch-topped window or doorway in a wall facing the viewer: always dark. */
  opening(u: number, v: number, w: number, width: number, height: number): void {
    const r = width / 2;
    const spring = v + Math.max(0, height - r);
    const rim: P[] = [[u - r, v, w], [u + r, v, w]];
    for (let i = 0; i <= 6; i++) rim.push([u + Math.cos((i / 6) * Math.PI) * r, spring + Math.sin((i / 6) * Math.PI) * Math.min(r, height), w]);
    for (let i = 1; i < rim.length - 1; i++) this.tri(rim[0], rim[i], rim[i + 1], DARK, 0, 1);
  }

  /** A ragged hole knocked through a wall, stones hanging loose round its edge. */
  breach(u: number, v: number, w: number, r: number, rnd: () => number): void {
    const N = 11;
    const rim = Array.from({ length: N }, (_, i): P => {
      const [a, out] = [(i / N) * Math.PI * 2, r * (i % 2 ? 0.62 + rnd() * 0.2 : 0.9 + rnd() * 0.35)];
      return [u + Math.cos(a) * out, v + Math.sin(a) * out, w];
    });
    rim.forEach((p, i) => {
      this.tri([u, v, w], p, rim[(i + 1) % N], DARK, 0);
      if (i % 2 && rnd() < 0.8) this.box(p[0], p[1] - 0.4, w - 0.3, 0.7 + rnd() * 0.7, 0.75, 0.5 + rnd() * 0.5, STONE, 0, 0.7 + rnd() * 0.3, (rnd() - 0.5) * 0.35);
    });
  }

  /** What's left of a wall: courses of stone from `v` up to a broken top, `height(k)` tall along it (k from 0 to 1). */
  ragged(u: number, v: number, w: number, width: number, depth: number, height: (k: number) => number, tone: number): void {
    const n = Math.max(2, Math.round(width / 1.05));
    for (let i = 0; i < n; i++) {
      const h = Math.round(height((i + 0.5) / n) / 0.95) * 0.95;
      if (h > 0) this.box(u + ((i + 0.5) / n - 0.5) * width, v, w, width / n, h, depth, STONE, 1, tone);
    }
  }

  /** Stones lying where they fell, heaped highest in the middle. */
  rubble(u: number, v: number, w: number, spread: number, count: number, rnd: () => number): void {
    for (let i = 0; i < count; i++) {
      const [x, z] = [(rnd() + rnd() - 1) * spread, (rnd() + rnd() - 1) * Math.min(spread, 2.4)];
      const size = 0.5 + rnd() ** 2 * 1.7;
      this.box(u + x, v - 0.2 + (1 - Math.abs(x) / spread) * rnd() * spread * 0.3, w + z - size / 2, size * 1.3, size * 0.75, size, i % 4 ? STONE : ROCK, 0, 0.75 + rnd() * 0.35, (rnd() - 0.5) * 1, rnd() * 3);
    }
  }

  /** A dead vine hanging down a wall. */
  vine(u: number, v: number, w: number, length: number, rnd: () => number): void {
    const n = 4;
    let [x, wide] = [u, 0.2 + rnd() * 0.16];
    for (let i = 0; i < n; i++) {
      const [next, y0, y1, thin] = [x + (rnd() - 0.5) * 0.5, v - (length * i) / n, v - (length * (i + 1)) / n, wide * 0.72];
      this.quad([next - thin, y1, w], [next + thin, y1, w], [x + wide, y0, w], [x - wide, y0, w], VINE, 0, 1.1);
      const s = rnd() < 0.5 ? -1 : 1;
const [a, b, c]: P[] = [[x, y0 - 0.1, w + 0.06], [x + s * 0.34, y0 - 0.8, w + 0.1], [x + s * 0.04, y0 - 0.95, w + 0.06]];
      if (s < 0) this.tri(a, b, c, VINE, 0, 0.9);
      else this.tri(a, c, b, VINE, 0, 0.9);
      [x, wide] = [next, thin];
    }
  }

  /** A wall with one real arch through it, from `v` up, `depth` thick, its front at `w`. */
  arch(u: number, v: number, w: number, width: number, height: number, depth: number, open: number, spring: number, color = STONE): void {
    const r = open / 2;
    const pier = (width - open) / 2;
    this.box(u - r - pier / 2, v, w - depth, pier, height, depth, color);
    this.box(u + r + pier / 2, v, w - depth, pier, height, depth, color);
    const N = 10;
    const at = (i: number, k = 1): [number, number] => [u - Math.cos((i / N) * Math.PI) * r * k, v + spring + Math.sin((i / N) * Math.PI) * r * k];
    for (let i = 0; i < N; i++) {
      const [[x0, y0], [x1, y1]] = [at(i), at(i + 1)];
      const top = v + height;
      this.quad([x0, y0, w], [x1, y1, w], [x1, top, w], [x0, top, w], color);
      this.quad([x0, y0, w - depth], [x1, y1, w - depth], [x1, y1, w], [x0, y0, w], color, 0, 0.7);
      // The ring of cut stones round it stands a little proud.
      const [[a0, b0], [a1, b1]] = [at(i + 0.06, 1.16), at(i + 0.94, 1.16)];
      const [[c0, d0], [c1, d1]] = [at(i + 0.06), at(i + 0.94)];
      this.quad([c0, d0, w + 0.12], [c1, d1, w + 0.12], [a1, b1, w + 0.12], [a0, b0, w + 0.12], PALE, 0, i % 2 ? 1.05 : 0.85);
    }
    this.quad([u - r, v + height, w], [u + r, v + height, w], [u + r, v + height, w - depth], [u - r, v + height, w - depth], color);
  }

  /** A three-cornered front with its roof running back, as over a temple; `cut` takes that much off its right end. */
  gable(u: number, v: number, w: number, width: number, height: number, depth: number, cut = 0, color = STONE): void {
    const [l, r] = [u - width / 2, u + width / 2];
    const edge = (x: number) => v + height * (1 - Math.abs(x - u) / (width / 2));
    const end = r - cut;
    const front: P[] = [[l, v, w], [end, v, w], ...(cut ? [[end - 0.9, v + (edge(end) - v) * 0.5, w] as P, [end + 0.2, edge(end), w] as P] : []), [u, v + height, w]];
    for (let i = 1; i < front.length - 1; i++) this.tri(front[0], front[i], front[i + 1], color, 1, 0.8);
    const e = 0.7;
    const slope = (x0: number, x1: number) => {
      const [y0, y1] = [edge(x0), edge(x1)];
      this.quad([x0, y0 + e, w + e], [x1, y1 + e, w + e], [x1, y1 + e, w - depth], [x0, y0 + e, w - depth], ROOF, 1);
      this.quad([x0, y0 - 0.2, w + e], [x1, y1 - 0.2, w + e], [x1, y1 + e, w + e], [x0, y0 + e, w + e], PALE, 0);
    };
    slope(l - 0.9, u);
    slope(u, cut ? end : r + 0.9);
  }

  dome(u: number, v: number, w: number, r: number): void {
    const [N, M] = [12, 4];
    const at = (i: number, j: number): P => {
      const [a, b] = [(i / N) * Math.PI * 2, (j / M) * (Math.PI / 2)];
      return [u + Math.cos(a) * Math.cos(b) * r, v + Math.sin(b) * r * 0.9, w + Math.sin(a) * Math.cos(b) * r];
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) this.quad(at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1), ROOF, 0, i % 2 ? 1 : 0.86);
    this.box(u, v + r * 0.86, w - 0.25, 0.5, 1.1, 0.5, PALE, 0);
  }

  /** Steps from one place to another along a wall, each a slab `deep` out from it; some have crumbled away. */
  stairs([u0, v0]: number[], [u1, v1]: number[], w: number, deep: number, rnd: () => number): void {
    const n = Math.round(Math.abs(v1 - v0) / 0.7);
    const [du, dv] = [(u1 - u0) / n, (v1 - v0) / n];
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.07) continue;
      this.box(u0 + du * (i + 0.5), Math.min(v0, v1) + Math.abs(dv) * (dv > 0 ? i : n - 1 - i) - 1.6, w, Math.abs(du) + 0.05, 1.6 + Math.abs(dv), deep, STONE, 0, 0.8 + rnd() * 0.2);
    }
  }
}

export function buildCity(): City {
  const m = new Mason();
  const n = noise2(31);
  const doors: Spot[] = [];

  /** The bare cliff behind the terraces, broken along its top. */
  const cliff = () => {
    const [NU, NV, TOP] = [44, 9, 9];
    const at = (i: number, j: number): P => {
      const u = (i / NU - 0.5) * 2 * (WALL + 6);
      const v = TOP - (j / NV) * 42;
      const rough = fbm(n, u * 0.11 + m.side * 40, v * 0.13, 3);
      return [u, v + (j ? 0 : (fbm(n, u * 0.12, 99 + m.side, 3) - 0.5) * 16), rough * 11 - 4.5];
    };
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const lift = 0.8 + n(i * 3.7, j * 5.1 + m.side * 9) * 0.35;
        m.tri(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), ROCK, 0, lift);
        m.tri(at(i, j + 1), at(i + 1, j), at(i, j), ROCK, 0, lift * 1.07);
      }
    }
  };

  /** A house or tower on a terrace, and what the years have done to it. */
  const house = (u: number, v: number, front: number, width: number, height: number, depth: number, rnd: () => number) => {
    const tone = 0.8 + rnd() * 0.3;
    const back = front - depth;
    const fate = rnd();
    // How tall the front still stands, k along it.
    let standing = (_: number) => height;
    if (fate < 0.5) {
      // An empty shell: its roof gone, its walls broken down toward one corner.
      const [from, seed] = [rnd() < 0.5 ? 0 : 1, rnd() * 50];
      const low = 0.25 + rnd() * 0.35;
      standing = (k) => height * THREE.MathUtils.clamp(low + (1 - low) * 1.5 * Math.abs(k - from) + (n(k * 6 + seed, 5) - 0.5) * 0.4, 0.2, 1);
      m.ragged(u, v, front - 0.8, width, 0.8, standing, tone);
      for (const side of [-1, 1]) {
        const edge = standing(side < 0 ? 0 : 1);
        for (let i = 0; i < 3; i++) m.box(u + side * (width / 2 - 0.4), v, back + (i * (depth - 0.8)) / 3, 0.8, edge + (height - edge) * (1 - i / 3) * 0.8 - rnd(), (depth - 0.8) / 3, STONE, 1, tone);
      }
      m.box(u, v, back, width - 1.6, 0.6, depth - 0.8, DARK, 0);
      // A roof beam or two still leaning in there.
      for (let i = 0; i < 2; i++) m.box(u + (rnd() - 0.5) * width * 0.5, v + 0.5, back + 0.6 + rnd(), 0.4, height * (0.7 + rnd() * 0.4), 0.4, ROOF, 0, 0.6, (rnd() - 0.5) * 1.1);
    } else {
      m.box(u, v, back, width, height, depth, STONE, 1, tone);
      const top = v + height;
      if (fate < 0.8) {
        // Half its roof has fallen in.
        const [side, cutOff] = [rnd() < 0.5 ? 1 : -1, width * (0.4 + rnd() * 0.25)];
        m.box(u + side * (width / 2 - cutOff / 2), top + 0.02, back + 0.4, cutOff - 0.8, 0.02, depth - 1, DARK, 0);
        if (side > 0) m.gable(u, top, front, width, width * 0.32, depth, cutOff);
        else m.ragged(u, top, front - 0.8, width, 0.8, (k) => (k > 0.4 ? 1 + rnd() * 2.2 : rnd() * 1.2), tone);
      } else if (fate < 0.88) m.dome(u, top, front - depth / 2, Math.min(width, depth) * 0.44);
      else for (let x = -width / 2 + 0.5; x < width / 2; x += 1.5) if (rnd() < 0.6) m.box(u + x, top, front - 0.7, 0.9, 0.6 + rnd() * 0.6, 0.7, STONE, 0, tone, (rnd() - 0.5) * 0.2);
    }
    // A hole knocked through, well up the wall.
    const hole = rnd() < 0.45 && width > 4.4 ? { u: u + (rnd() - 0.5) * (width - 3.4), v: v + height * (0.45 + rnd() * 0.3), r: 1 + rnd() * 0.9 } : null;
    const sound = (x: number, y: number, tall: number) =>
      [-0.6, 0, 0.6].every((d) => y + tall + 0.5 < v + standing(THREE.MathUtils.clamp((x + d - u) / width + 0.5, 0, 1))) && !(hole && Math.hypot(x - hole.u, y + tall / 2 - hole.v) < hole.r + 1.3);
    if (hole && [-1, 0, 1].every((d) => hole.v + hole.r * 1.2 < v + standing(THREE.MathUtils.clamp((hole.u + d * hole.r - u) / width + 0.5, 0, 1)))) m.breach(hole.u, hole.v, front + 0.08, hole.r, rnd);
    if (sound(u, v, 3)) {
      m.opening(u, v, front + 0.06, 1.7, 3);
      doors.push({ side: m.side, u, v: v + 1.4, w: front + 0.4 });
    }
    const cols = Math.max(1, Math.floor(width / 2.6));
    for (let y = v + 4.4; y < v + height - 2.2; y += 3.4) {
      for (let c = 0; c < cols; c++) {
        const at = u + ((c + 0.5) / cols - 0.5) * (width - 0.8);
        if (!sound(at, y, 1.9)) continue;
        m.opening(at, y, front + 0.06, 1, 1.9);
        if (rnd() < 0.6) m.box(at, y - 0.3, front, 1.5, 0.3, 0.4, PALE, 0, tone);
      }
    }
    if (rnd() < 0.75) m.rubble(u + (rnd() - 0.5) * width, v, front + 0.9, 1.6 + rnd() * 1.6, 5 + Math.floor(rnd() * 7), rnd);
    if (fate > 0.5) for (let i = rnd() * 5; i > 1; i--) m.vine(u + (rnd() - 0.5) * width * 0.9, v + height, front + 0.3, 1.5 + rnd() * height * 0.6, rnd);
  };

  const terraces = (rnd: () => number) => {
    const { u: mid, clear } = LANDMARKS[m.side];
    TERRACES.forEach(({ v, w }, level) => {
      const half = WALL - w;
      const next = TERRACES[level + 1];
      const back = level ? TERRACES[level - 1].w : -4;
      const drop = next ? v - next.v : v - BOTTOM;
      // Its paving, and the wall under it in arches, all the way round into the corners.
      m.quad([-half, v, w], [half, v, w], [WALL - back, v, back], [back - WALL, v, back], STONE, 1, 0.62);
      m.quad([-half, v - drop, w], [half, v - drop, w], [half, v, w], [-half, v, w], STONE, 1, 0.75);
      // Its lip, with lengths of it gone, and vines hanging over.
      for (let u = -half + 1.4; u < half - 1; u += 2.8) {
        if (rnd() < 0.72) m.box(u, v - 0.7, w, 2.78, 0.95, 0.5, PALE, 0, 0.75 + rnd() * 0.25);
        if (level < 4) for (let i = rnd() * 3.4; i > 1.6; i--) m.vine(u + rnd() * 2, v - 0.1, w + 0.55, 2 + rnd() * drop * 0.6, rnd);
      }
      if (next) {
        for (let u = -half + 3.5; u < half - 2; u += 5.4) {
          if (rnd() < 0.8) m.opening(u, v - drop, w + 0.05, 3.4, drop * 0.62);
          else {
            // This one has come down.
            m.breach(u, v - drop * 0.6, w + 0.06, 2.6, rnd);
            m.rubble(u, next.v, w + 1.6, 3, 14, rnd);
          }
        }
      }
      // A flight down to the next one.
      if (next) {
        const [from, dir] = [(level % 2 ? 1 : -1) * (clear + 4 > half - 14 ? half - 16 : clear + 3), level % 2 ? 1 : -1];
        if (m.side !== 1) m.stairs([from, v], [from + dir * 13, next.v], w, 2.4, rnd);
      }
      if (level > 3) return;
      for (let u = -half + 4; u < half - 3; ) {
        const width = 4.6 + rnd() * 4;
        const middle = u + width / 2;
        u += width + 0.2 + rnd() * 1.6;
        // The landmark's own ground, on the terraces it stands on or is seen over.
        const before = Math.abs(middle - mid) < clear + width / 2;
        if (level < 2 && before) continue;
        if (middle > half - 5) continue;
        const tower = rnd() < 0.22;
        // Low roofs in front of a landmark, so it stands clear over them.
        const height = before && clear && level > 1 ? 4.4 + rnd() * 1.4 : tower ? 11 + rnd() * 5 : 5.5 + rnd() * 4.5;
        house(middle, v, w - 1.4 - rnd() * 0.8, tower ? 4.2 : width, height, 3.4, rnd);
      }
    });
  };

  const temple = (rnd: () => number) => {
    const { u, side } = { ...LANDMARKS[0], side: 0 };
    const [base, front] = [-35.4, 17];
    // Its own rock to stand on, and broad steps up.
    m.box(u, base - 40, 0, 42, 40, front + 1, STONE, 1, 0.8);
    for (let i = 0; i < 5; i++) m.box(u, base + i * 0.7, 0, 40 - i * 1.3, 0.7, front + 0.6 - i * 0.9, PALE, 0, 0.8 + (i % 2) * 0.12);
    const floor = base + 3.5;
    const H = 13.5;
    // The hall inside: standing on the left, broken down to the right.
    m.box(u - 5, floor, 0, 19, H, 11.6, STONE, 1, 0.6);
    m.ragged(u + 9.6, floor, 10.6, 10.2, 1, (k) => H * (0.86 - 0.62 * k + (n(k * 7, 3) - 0.5) * 0.3), 0.6);
    m.box(u + 9.6, floor, 0, 10, 0.5, 10.4, DARK, 0);
    m.opening(u, floor, 11.66, 6, 10.5);
    m.opening(u - 9.3, floor + 3, 11.66, 2.6, 6);
    doors.push({ side, u, v: floor + 3, w: 13 });
    const stand = [H, H, H, H, H * 0.62, H * 0.3];
    stand.forEach((h, i) => m.column(u - 15.5 + i * 6.2, floor, front - 3.4, 1.25, h, H));
    // Over the broken columns it has all come down: the beams end in the air, and the roof with them.
    m.box(u - 6, floor + H, 4, 25, 1.6, front - 5.6, PALE, 1);
    m.box(u - 6.6, floor + H + 1.6, 4, 24.8, 1, front - 5.1, STONE, 0);
    m.gable(u, floor + H + 2.6, front - 1.6, 36, 5.6, front - 5, 13.4);
    // Holes in what roof is left, its rafters showing.
    for (const [x, z, size] of [[-9.5, 9, 2.6], [-4, 5.5, 1.9], [-13.6, 5, 1.6], [2.2, 10, 1.7]]) {
      const lie = (dx: number, dz: number): P => {
        const at = x + dx;
        return [u + at, floor + H + 2.6 + 5.6 * (1 - Math.abs(at) / 18) + 0.78, z + dz];
      };
      const rim = Array.from({ length: 9 }, (_, k) => {
        const [a, out] = [(-k / 9) * Math.PI * 2, size * (k % 2 ? 0.6 : 0.8 + rnd() * 0.5)];
        return lie(Math.cos(a) * out, Math.sin(a) * out * 0.9);
      });
      rim.forEach((q, k) => m.tri(lie(0, 0), q, rim[(k + 1) % 9], DARK, 0));
      for (const d of [-0.5, 0.35]) {
        const [a, b, c, e] = [lie(d * size, -size * 0.8), lie(d * size, size * 0.8), lie(d * size + 0.3, size * 0.8), lie(d * size + 0.3, -size * 0.8)].map(([a0, b0, c0]): P => [a0, b0 + 0.05, c0]);
        m.quad(a, b, c, e, ROOF, 0, 0.8);
      }
    }
    // Fallen on the steps: drums, a length of beam, the pediment's corner.
    for (const [x, y, z, l, turn] of [[15.8, -0.4, front - 1, 3.6, 0.5], [10.6, -1.6, front + 0.4, 2.8, -0.7], [18, -2.4, front - 0.4, 2.4, 1.2], [5, -2.2, front + 0.6, 2.2, 0.2]]) m.drum(u + x, floor + y, z, 1.15, l, turn);
    m.box(u + 11.5, floor - 0.6, 12.4, 8, 1.7, 2.4, PALE, 1, 1, 0.24, 0.35);
    m.box(u + 17, floor - 1, 9.5, 5, 3, 1.6, STONE, 1, 1, -0.5, -0.4);
    m.rubble(u + 13, floor - 0.6, front - 4, 7, 34, rnd);
    m.rubble(u - 17, base + 1.4, front - 1, 3, 9, rnd);
    for (let x = -17; x < 4; x += 1.1) if (rnd() < 0.5) m.vine(u + x, floor + H + 2.4, front - 0.9, 1.5 + rnd() * 6, rnd);
    // Braziers gone cold, either side of the steps, one knocked over.
    m.box(u - 20, base, front - 3, 2.6, 5, 2.6, STONE);
    m.box(u - 20, base + 5, front - 3.4, 3.4, 0.8, 3.4, PALE, 0);
    m.box(u + 20.5, base, front - 3, 2.6, 2.2, 2.6, STONE);
    m.box(u + 22.4, base + 0.3, front - 2.4, 3.4, 0.8, 3.4, PALE, 0, 1, 0.9);
  };

  const aqueduct = (rnd: () => number) => {
    const [front, deck, foot] = [19, -17, -86];
    const STEP = 9.4;
    for (let i = -4; i <= 4; i++) {
      const u = i * STEP - 1.5;
      if (Math.abs(u) > WALL - front + 9) continue;
      // The gap: its middle span is gone, one pier left standing alone.
      const [low, high] = [i !== 1, i !== 0 && i !== 1];
      m.box(u - STEP / 2, foot, front - 4.6, 3.4, -36 - foot, 4.6, STONE);
      if (low) m.arch(u, -48, front, STEP, 13, 4, 6.2, 7);
      if (high) {
        m.arch(u, -35, front - 0.4, STEP, 16, 3.2, 6.6, 9.6);
        m.box(u, deck - 2, front - 4, STEP, 1, 4.2, PALE, 0);
        for (const w of [front - 0.6, front - 4]) for (let k = -1; k <= 1; k++) if (rnd() < 0.62) m.box(u + (k * STEP) / 3, deck - 1, w, STEP / 3, 0.7 + rnd() * 0.8, 0.6, STONE);
        if (rnd() < 0.5) m.breach(u + STEP / 2 - 0.4, deck - 4.5 - rnd() * 3, front - 0.32, 1.3 + rnd() * 0.8, rnd);
        for (let k = rnd() * 7; k > 0; k--) m.vine(u + (rnd() - 0.5) * STEP, deck - 1.4, front + 0.3, 2 + rnd() * 9, rnd);
      }
    }
    // Broken ends: stones still hanging on, stepping out over nothing.
    for (const [edge, dir] of [[-1.5 - STEP / 2, 1], [-1.5 + STEP * 1.5, -1]]) {
      for (let k = 0; k < 13; k++) {
        const y = -20 - k * 1.15;
        const out = rnd() * (3 - k * 0.2);
        for (const w of [front - 3.4, front - 2]) m.box(edge + (dir * out) / 2, y, w, out * (0.6 + rnd() * 0.4), 1.1, 1.4, STONE, 0, 0.55 + rnd() * 0.3);
      }
    }
    m.rubble(4, -32, 13, 7, 26, rnd);
    for (let i = 0; i < 7; i++) m.box(-1.5 - STEP / 2 + rnd() * STEP * 1.6, -35 + rnd() * 0.4, front - 3.4 + rnd(), 0.9 + rnd() * 1.6, 0.7 + rnd(), 1 + rnd(), STONE, 0, 1, (rnd() - 0.5) * 0.8, rnd() * 3);
  };

  const falls = (rnd: () => number) => {
    const { u } = LANDMARKS[2];
    // A gatehouse over the river's mouth, two towers beside it, and the ledge the water breaks on.
    m.box(u, -58, 2, 24, 33, 9, STONE);
    m.arch(u, -25, 11, 24, 16, 9, 11, 6.5);
    m.quad([u - 6, -25, 6.2], [u + 6, -25, 6.2], [u + 6, -10, 6.2], [u - 6, -10, 6.2], DARK, 0);
    m.box(u, -9, 1.6, 25.4, 1, 10, PALE, 0);
    m.ragged(u, -8, 10, 25, 1.3, (k) => (k > 0.7 ? 0 : 0.6 + n(k * 9, 8) * 4.4), 1);
    m.breach(u + 8.6, -13.4, 11.08, 2.3, rnd);
    m.breach(u - 8.4, -21, 11.08, 1.6, rnd);
    m.rubble(u + 6, -40.9, 14, 5, 22, rnd);
    for (let x = -12; x < 12; x += 0.9) if (rnd() < 0.28) m.vine(u + x, -8.2, 11.9, 2 + rnd() * 7, rnd);
    for (const s of [-1, 1]) {
      // One tower still at its height, near enough; the other snapped off halfway.
      const tall = s < 0 ? 47 : 34;
      m.box(u + s * 14.4, -58, 4, 6.4, tall, 9.4, STONE, 1, 1.05);
      m.box(u + s * 14.4, -58 + tall + 0.02, 4.8, 4.8, 0.02, 7.8, DARK, 0);
      for (const [z, k] of [[12.4, 1], [4, 0]]) m.ragged(u + s * 14.4, -58 + tall, z, 6.4, 1, (t) => (k ? 0.4 : 1.5) + n(t * 5 + s * 9, z) * 5 * (s < 0 ? 1 - t : t), 1.05);
      m.opening(u + s * 14.4, -30, 13.46, 1.4, 3.4);
      if (s < 0) m.opening(u + s * 14.4, -20, 13.46, 1.4, 3.4);
    }
    m.box(u, -25.6, 8, 12.4, 0.7, 4.4, PALE, 0);
    m.box(u, -58, 8, 21, 17, 11, STONE, 1, 0.9);
    for (let i = 0; i < 10; i++) m.box(u - 9 + i * 2 + rnd(), -41.4, 15 + rnd() * 3, 1.4 + rnd() * 1.6, 1 + rnd() * 1.6, 1.6 + rnd() * 1.4, ROCK, 0, 1.1, (rnd() - 0.5) * 0.5, rnd() * 3);
  };

  const rotunda = (rnd: () => number) => {
    const { u } = LANDMARKS[3];
    const [w, R, base, spring] = [15.5, 12, -38, -25.5];
    const N = 28;
    const at = (i: number, r: number, y: number): P => {
      const a = (i / N) * Math.PI * 2;
      return [u + Math.cos(a) * r, y, w + Math.sin(a) * r];
    };
    const wall = (i: number, r: number, y0: number, y1: number, tone: number, color = STONE, course = 1) => m.quad(at(i + 1, r, y0), at(i, r, y0), at(i, r, y1), at(i + 1, r, y1), color, course, tone);
    // The drum it stands on, down into the dark, and a step round its foot.
    for (let i = 0; i < N; i++) {
      wall(i, R + 1.6, -90, base, 0.8);
      m.quad(at(i + 1, R + 1.6, base), at(i, R + 1.6, base), at(i, 0, base), at(i + 1, 0, base), STONE, 0, 0.7);
    }
    // Its wall: a tall arch between every two piers, the front right torn away.
    const gone = (i: number) => i >= 1 && i <= 5;
    for (let i = 0; i < N; i++) {
      const pier = i % 2 === 0;
      const top = gone(i) ? base + 1 + Math.abs(i - 3) * 1.7 + rnd() * 1.6 : spring;
      if (pier) {
        wall(i, R, base, top, 1);
        wall(i, R - 1.2, base, top, 0.5);
      } else if (!gone(i)) {
        wall(i, R, spring - 3, top, 0.9);
        wall(i, R - 1.2, spring - 3, top, 0.45);
      }
      if (!gone(i)) {
        m.quad(at(i + 1, R + 0.7, spring), at(i, R + 0.7, spring), at(i, R - 1.4, spring), at(i + 1, R - 1.4, spring), PALE, 0, 0.9);
        wall(i, R + 0.7, spring - 1, spring, 0.9, PALE, 0);
      }
    }
    // The dome: ribs all round, the shell between them fallen in but for the back and a few ragged patches.
    const M = 8;
    const over = (i: number, j: number, r = R - 0.4): P => {
      const b = (j / M) * (Math.PI / 2) * 0.86;
      return at(i, r * Math.cos(b), spring + r * Math.sin(b) * 0.95);
    };
    for (let i = 0; i < N; i++) {
      const away = Math.sin(((i + 0.5) / N) * Math.PI * 2);
      for (let j = 0; j < M; j++) {
        if (gone(i) || n(i * 0.55 + 3, j * 0.6 + 7) + away * 0.42 + j * 0.035 > 0.52) continue;
        m.quad(over(i + 1, j), over(i, j), over(i, j + 1), over(i + 1, j + 1), ROOF, 0, 0.8 + rnd() * 0.3);
      }
      if (i % 4 || gone(i)) continue;
      const reach = away > 0.3 ? 3 + Math.floor(rnd() * 3) : M;
      for (let j = 0; j < reach; j++) {
        const [a, b] = [over(i - 0.16, j, R + 0.2), over(i + 0.16, j, R + 0.2)];
        const [c, d] = [over(i + 0.16, j + 1, R + 0.2), over(i - 0.16, j + 1, R + 0.2)];
        const [a1, b1, c1, d1] = [over(i - 0.16, j, R - 1), over(i + 0.16, j, R - 1), over(i + 0.16, j + 1, R - 1), over(i - 0.16, j + 1, R - 1)];
        m.quad(b, a, d, c, PALE, 0, 1);
        m.quad(a, a1, d1, d, PALE, 0, 0.8);
        m.quad(b1, b, c, c1, PALE, 0, 0.8);
        m.quad(a1, b1, c1, d1, PALE, 0, 0.6);
      }
    }
    // What was the roof, on the floor inside and spilled out of the gap.
    m.rubble(u, base, w, 7, 40, rnd);
    m.rubble(u + 5, base, w + 8, 5, 26, rnd);
    for (const [x, z, turn] of [[-4, 3, 0.4], [3.4, -2, 1.5]]) m.box(u + x, base + 0.4, w + z, 5, 1, 1.2, PALE, 0, 0.9, 0.3, turn);
    for (let i = 7; i < N; i++) if (rnd() < 0.6) {
      const [x, y, z] = at(i + rnd(), R + 0.8, spring - 0.9);
      if (z > w - 4) m.vine(x, y, z, 2 + rnd() * 6, rnd);
    }
    // The wisps go in and out of it.
    doors.push({ side: 3, u, v: base + 4, w }, { side: 3, u: u + 4, v: base + 3, w: w + 8 }, { side: 3, u: u - 5, v: base + 5, w: w - 2 });
  };

  [temple, aqueduct, falls, rotunda].forEach((landmark, side) => {
    m.side = side;
    const rnd = seeded(41 + side * 17);
    m.bright = 0.12;
    cliff();
    terraces(rnd);
    landmark(rnd);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(m.position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(m.color, 3));
  geometry.setAttribute('course', new THREE.Float32BufferAttribute(m.course, 1));
  geometry.setAttribute('wall', new THREE.Float32BufferAttribute(m.wall, 3));
  return { geometry, doors };
}
