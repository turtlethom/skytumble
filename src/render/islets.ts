import * as THREE from 'three';
import { Facets, Paint } from './facets';
import { Box, hudBoxes, settleGeodes } from './spires';
import { ridgeTop } from './ridge';
import { seeded, softDot } from './scenery';

/**
 * Frost Isle's near things: small snowy islets floating round the board, one with a cabin whose windows are lit, the
 * rest with frosted pines and spires of ice. `frame` settles each where it's clear of the board from all four of the
 * camera's turns (Amethyst Spires' search), or leaves it out, so none ever crosses the puzzle.
 */

export const ISLETS = 8;
/** Sizes are for a board ten tiles across, as in spires.ts, whose search places these. */
const BASE = 10;
/** Everything on an islet keeps inside this, as the search counts it. */
export const ISLET_REACH = 1.55;
/** Drawn this much bigger than the search's own size: an islet fills less of the sphere it counts. */
export const FILL = 1.05;
const TOP = -0.35;

const SNOW = new THREE.Color(0xdfeafc);
const SNOW_SHADE = new THREE.Color(0xa3b9e4);
const WARM = new THREE.Color(0xffc98a);
const ROCK = new THREE.Color(0x55659c);
const ROCK_DARK = new THREE.Color(0x36437a);
const PINE = new THREE.Color(0x0f4a48);
const PINE_FROST = new THREE.Color(0xb9dcdf);
const ICE = new THREE.Color(0xd6f4ff);
const ICE_DEEP = new THREE.Color(0x5cb0e6);
const LOG = new THREE.Color(0x7a4a34);
const LOG_DARK = new THREE.Color(0x54301f);

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mixed = new THREE.Color();
const between = (a: THREE.Color, b: THREE.Color, t: number) => mixed.lerpColors(a, b, THREE.MathUtils.clamp(t, 0, 1));
const flat = (c: THREE.Color): Paint => () => c;

/** How far out the snow reaches at an angle. */
const rim = (a: number, seed: number) => 1.12 + 0.08 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 + seed * 2);

/** The ground: a low dome of snow on rock that tapers down to a few points, hung with icicles. `glow` warms the snow round a place. */
function ground(f: Facets, seed: number, rnd: () => number, glow?: THREE.Vector3): void {
  const N = 18;
  const snow: Paint = (x, y, z) => {
    const c = between(SNOW_SHADE, SNOW, (y - TOP + 0.12) / 0.2);
    return glow ? c.lerp(WARM, 0.75 * Math.max(0, 1 - Math.hypot(x - glow.x, z - glow.z) / 0.62)) : c;
  };
  const rock: Paint = (_x, y) => between(ROCK_DARK, ROCK, (y + 1.3) / 1);
  const RINGS: [number, number][] = [[0, 0.06], [0.45, 0.05], [0.8, 0], [1, -0.1], [0.94, -0.2]];
  const at = (i: number, ring: number) => {
    const a = (i / N) * Math.PI * 2;
    const [k, y] = RINGS[ring];
    const r = rim(a, seed) * k;
    return v3(Math.cos(a) * r, TOP + y, Math.sin(a) * r);
  };
  const DEEP: [number, number][] = [[0.9, -0.2], [0.66, -0.52], [0.3, -0.86]];
  const jag = Array.from({ length: N * 3 }, () => 0.82 + rnd() * 0.36);
  const under = (i: number, ring: number) => {
    const j = i % N;
    const a = (j / N) * Math.PI * 2;
    const [k, y] = DEEP[ring];
    const r = rim(a, seed) * k * (ring ? jag[j + ring * N] : 1);
    return v3(Math.cos(a) * r, TOP + y * (ring ? jag[j + (ring - 1) * N] : 1), Math.sin(a) * r);
  };
  for (let i = 0; i < N; i++) {
    for (let k = 1; k < RINGS.length; k++) f.quad(at(i, k - 1), at(i + 1, k - 1), at(i + 1, k), at(i, k), snow);
    for (let k = 1; k < DEEP.length; k++) f.quad(under(i, k - 1), under(i + 1, k - 1), under(i + 1, k), under(i, k), rock, 0.85 + rnd() * 0.3);
    f.tri(under(i, 2), under(i + 1, 2), v3(0.05, TOP - 1.08, 0), rock);
    if (i % 2) {
      const a = (i / N) * Math.PI * 2 + rnd() * 0.2;
      const r = rim(a, seed) * 0.93;
      const foot = v3(Math.cos(a) * r, TOP - 0.17, Math.sin(a) * r);
      spike(f, foot, -(0.16 + rnd() * 0.24), 0.035, (_x, y) => between(ICE_DEEP, ICE, 1 + (y - foot.y) * 3));
    }
  }
}

/** A four-sided point: an icicle, or a tree's trunk. */
function spike(f: Facets, foot: THREE.Vector3, length: number, radius: number, paint: Paint): void {
  const tip = foot.clone().setY(foot.y + length);
  for (let i = 0; i < 4; i++) {
    const p = (n: number) => v3(foot.x + Math.cos((n * Math.PI) / 2) * radius, foot.y, foot.z + Math.sin((n * Math.PI) / 2) * radius);
    // Wound so its faces look outward whichever way it points.
    if (length < 0) f.tri(p(i), p(i + 1), tip, paint);
    else f.tri(p(i + 1), p(i), tip, paint);
  }
}

/** A pine in tiers, its boughs dark underneath and laden at their tips. */
function pine(f: Facets, x: number, z: number, height: number, rnd: () => number): void {
  const SIDES = 9;
  const TIERS = 4;
  const foot = TOP + 0.02;
  spike(f, v3(x, foot, z), height * 0.6, height * 0.05, flat(LOG_DARK));
  for (let t = 0; t < TIERS; t++) {
    const y0 = foot + height * (0.14 + t * 0.2);
    const y1 = y0 + height * 0.36;
    const r = height * (0.3 - t * 0.058);
    const spin = rnd() * 6.28;
    const rims = Array.from({ length: SIDES }, (_, i) => {
      const a = spin + (i / SIDES) * Math.PI * 2;
      const out = r * (i % 2 ? 0.8 : 1.06);
      return v3(x + Math.cos(a) * out, y0 - (i % 2 ? 0 : height * 0.025), z + Math.sin(a) * out);
    });
    const top = v3(x, y1, z);
    const heart = v3(x, y0 + height * 0.05, z);
    const bough: Paint = (px, py, pz) => {
      const out = Math.hypot(px - x, pz - z) / r;
      return between(PINE, PINE_FROST, py === y1 && t === TIERS - 1 ? 0.9 : out > 0.95 ? 0.8 : 0.12);
    };
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [rims[i], rims[(i + 1) % SIDES]];
      f.tri(b, a, top, bough, 0.85 + rnd() * 0.25);
      f.tri(a, b, heart, flat(PINE), 0.7);
    }
  }
}

const turned = (p: THREE.Vector3, turn: number, at: THREE.Vector3) => p.applyAxisAngle(v3(0, 1, 0), turn).add(at);

/** A box standing on `y0`, turned about its own middle. */
function box(f: Facets, at: THREE.Vector3, turn: number, [x0, x1]: number[], [y0, y1]: number[], [z0, z1]: number[], paint: Paint): void {
  const p = (x: number, y: number, z: number) => turned(v3(x, y, z), turn, at);
  f.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), paint);
  f.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), paint, 0.8);
  f.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), paint, 0.9);
  f.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), paint, 0.9);
  f.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), paint, 1.05);
}

const CABIN = v3(-0.12, TOP + 0.03, 0);
/** Turned a little, so its front and one side both show from the opening view. */
const CABIN_TURN = -0.45;
const CHIMNEY = v3(0.24, 0.78, -0.12);

/** A log cabin under a thick roof of snow, its windows and door lit (kept apart, so nothing shades them). */
function cabin(f: Facets, lit: Facets): THREE.Vector3[] {
  const [w, h, d] = [0.42, 0.34, 0.31];
  const COURSES = 5;
  for (let i = 0; i < COURSES; i++) {
    const out = i % 2 ? 0.012 : 0;
    box(f, CABIN, CABIN_TURN, [-w - out, w + out], [(i / COURSES) * h, ((i + 1) / COURSES) * h], [-d - out, d + out], flat(i % 2 ? LOG_DARK : LOG));
  }
  const p = (x: number, y: number, z: number) => turned(v3(x, y, z), CABIN_TURN, CABIN);
  const ridge = h + 0.36;
  const [ex, ez] = [w + 0.09, d + 0.12];
  // Gables, then the roof: two thick slabs of snow, their ridge running side to side.
  for (const s of [-1, 1]) {
    const g = [p(s * w, h, -d), p(s * w, h, d), p(s * w, ridge - 0.06, 0)];
    if (s > 0) f.tri(g[1], g[0], g[2], flat(LOG));
    else f.tri(g[0], g[1], g[2], flat(LOG));
  }
  const thick = 0.1;
  for (const s of [-1, 1]) {
    const eave = h - 0.05;
    const c = [p(-ex, eave, s * ez), p(ex, eave, s * ez), p(ex, ridge, 0), p(-ex, ridge, 0)];
    const u = c.map((q) => q.clone().setY(q.y + thick));
    const put = (a: THREE.Vector3, b: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, paint: Paint) => (s > 0 ? f.quad(a, b, q, r, paint) : f.quad(b, a, r, q, paint));
    put(u[0], u[1], u[2], u[3], flat(SNOW));
    put(c[0], c[1], u[1], u[0], flat(SNOW_SHADE));
    put(c[1], c[2], u[2], u[1], flat(SNOW_SHADE));
    put(c[3], c[0], u[0], u[3], flat(SNOW_SHADE));
    put(c[1], c[0], c[3], c[2], flat(LOG_DARK));
  }
  const { x, y, z } = CHIMNEY;
  box(f, CABIN, CABIN_TURN, [x - 0.06, x + 0.06], [h, y], [z - 0.06, z + 0.06], flat(ROCK));
  box(f, CABIN, CABIN_TURN, [x - 0.075, x + 0.075], [y, y + 0.04], [z - 0.075, z + 0.075], flat(SNOW));

  const light = flat(new THREE.Color(0xffd27a));
  const pane = (x0: number, x1: number, y0: number, y1: number, side: boolean) => {
    const out = 0.02;
    const c = side
      ? [p(w + out, y0, x1), p(w + out, y0, x0), p(w + out, y1, x0), p(w + out, y1, x1)]
      : [p(x0, y0, d + out), p(x1, y0, d + out), p(x1, y1, d + out), p(x0, y1, d + out)];
    lit.quad(c[0], c[1], c[2], c[3], light);
    return c[0].clone().add(c[2]).multiplyScalar(0.5);
  };
  box(f, CABIN, CABIN_TURN, [-0.07, 0.07], [0, 0.25], [d, d + 0.025], flat(new THREE.Color(0x9c3f2c)));
  return [pane(-0.32, -0.15, 0.11, 0.25, false), pane(0.15, 0.32, 0.11, 0.25, false), pane(-0.1, 0.1, 0.11, 0.25, true)];
}

/** A little snowy owl, about 0.2 tall, its feet at the origin and its face to +z. The head is its own, to turn. */
function owl(mat: THREE.Material): { group: THREE.Group; head: THREE.Group } {
  const white = new THREE.Color(0xf6f9ff);
  const blob = (sx: number, sy: number, sz: number, y: number, z: number, paint: THREE.Color) => {
    const g = new THREE.SphereGeometry(1, 10, 8).scale(sx, sy, sz).translate(0, y, z);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => paint.toArray()).flat(), 3));
    return g;
  };
  const group = new THREE.Group();
  const head = new THREE.Group();
  group.add(new THREE.Mesh(blob(0.068, 0.095, 0.062, 0.09, 0, white), mat), head);
  head.position.y = 0.185;
  head.add(new THREE.Mesh(blob(0.058, 0.052, 0.052, 0, 0, white), mat));
  for (const s of [-1, 1]) {
    const eye = blob(0.013, 0.015, 0.008, 0.006, 0.05, new THREE.Color(0xffb400));
    eye.translate(s * 0.024, 0, 0);
    head.add(new THREE.Mesh(eye, mat));
  }
  head.add(new THREE.Mesh(blob(0.007, 0.012, 0.01, -0.012, 0.054, new THREE.Color(0x27304a)), mat));
  return { group, head };
}

/** Everything standing on an islet, as one shape: the cabin on the first, and pines and ice in turn on the rest. */
export function isletGeometry(i: number): { solid: THREE.BufferGeometry; lit: THREE.BufferGeometry | null; panes: THREE.Vector3[] } {
  const rnd = seeded(211 + i * 13);
  const f = new Facets();
  if (i === 0) {
    const lit = new Facets();
    ground(f, i, rnd, turned(v3(0, 0, 0.55), CABIN_TURN, CABIN));
    const panes = cabin(f, lit);
    pine(f, -0.82, -0.3, 1.15, rnd);
    pine(f, 0.62, -0.5, 0.95, rnd);
    pine(f, 0.88, 0.05, 0.62, rnd);
    return { solid: f.geometry(), lit: lit.geometry(), panes };
  }
  ground(f, i * 1.7, rnd);
  const ice: Paint = (_x, y) => between(ICE_DEEP, ICE, (y - TOP) / 1.1);
  if (i % 2) {
    // A grove, and a shard or two of ice at its edge.
    const spots: [number, number, number][] = [[-0.1, -0.35, 1.45], [-0.68, 0.05, 1.05], [0.52, 0.02, 1.2], [0.05, 0.52, 0.75], [-0.62, 0.62, 0.55]];
    for (const [x, z, h] of spots.slice(0, 4 + (i % 4 === 1 ? 1 : 0))) pine(f, x + (rnd() - 0.5) * 0.12, z + (rnd() - 0.5) * 0.12, h, rnd);
    f.shaft(v3(0.85, TOP - 0.05, 0.5), v3(0.25, 1, 0.1).normalize(), 0.42, 0.09, ice, rnd);
  } else {
    // Spires of ice, with one tree in their lee.
    const spires: [number, number, number, number][] = [[-0.05, -0.1, 1.55, 0.17], [-0.42, 0.12, 1.05, 0.14], [0.36, 0.14, 1.15, 0.13], [0.1, 0.45, 0.62, 0.1], [-0.3, -0.45, 0.8, 0.11]];
    for (const [x, z, l, r] of spires) f.shaft(v3(x, TOP - 0.05, z), v3(x * 0.35, 1, z * 0.35).normalize(), l, r, ice, rnd);
    pine(f, 0.78, -0.38, 0.75, rnd);
  }
  return { solid: f.geometry(), lit: null, panes: [] };
}

/** Nearer in than the ridge, where the big boards leave room, a smaller islet looks as large as one further out. */
const LAST_SIZES = [1.4, 1.2, 1.05, 0.9];
/** The lowest any islet's foot can hang, in the scene's own units. */
export const ISLET_FOOT = -28 - 4.2 * ISLET_REACH;

/** Amethyst Spires' search, refusing any spot where the long ridge would swallow the islet. */
export function settleIslets(views: THREE.PerspectiveCamera[], board: THREE.Vector3[], center: THREE.Vector3, scale: number, viewSize: number, hud: Box[]) {
  return settleGeodes(views, board, center, scale, ISLETS, hud, (x, y, z, size) => {
    const r = size * ISLET_REACH;
    return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => ridgeTop((x + dx) * scale, (z + dz) * scale, viewSize) < (y - r) * scale);
  }, LAST_SIZES);
}

interface Islet {
  group: THREE.Group;
  y: number;
  phase: number;
}

const PUFFS = 5;

export class SnowIslets {
  readonly group = new THREE.Group();
  private islets: Islet[] = [];
  private halos: THREE.Sprite[] = [];
  private smoke: THREE.Sprite[] = [];
  private smokeFrom = turned(v3(CHIMNEY.x, CHIMNEY.y + 0.06, CHIMNEY.z), CABIN_TURN, CABIN);
  private head: THREE.Group;
  private center = new THREE.Vector3();
  private scale = 1;
  private viewSize = BASE;

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const dot = softDot();
    for (let i = 0; i < ISLETS; i++) {
      const group = new THREE.Group();
      const { solid, lit, panes } = isletGeometry(i);
      group.add(new THREE.Mesh(solid, mat));
      if (lit) group.add(new THREE.Mesh(lit, new THREE.MeshBasicMaterial({ vertexColors: true })));
      for (const at of panes) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffa044, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
        halo.position.copy(at);
        halo.scale.setScalar(0.5);
        group.add(halo);
        this.halos.push(halo);
      }
      group.visible = false;
      this.group.add(group);
      this.islets.push({ group, y: 0, phase: i * 1.9 });
    }
    const home = this.islets[0].group;
    for (let i = 0; i < PUFFS; i++) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xc9d4f2, transparent: true, opacity: 0, depthWrite: false }));
      home.add(puff);
      this.smoke.push(puff);
    }
    const bird = owl(mat);
    // On the roof's ridge, at the end away from the chimney.
    bird.group.position.copy(turned(v3(-0.3, 0.79, 0), CABIN_TURN, CABIN));
    bird.group.scale.setScalar(1.25);
    this.head = bird.head;
    home.add(bird.group);
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.center.set(center.x, 0, center.z);
    this.viewSize = viewSize;
    this.scale = THREE.MathUtils.clamp(viewSize, 8, 30) / BASE;
    this.group.scale.setScalar(this.scale);
  }

  frame(views: THREE.PerspectiveCamera[], board: THREE.Vector3[], hud: Box[] = hudBoxes()): void {
    const spots = settleIslets(views, board, this.center, this.scale, this.viewSize, hud);
    this.islets.forEach((islet, i) => {
      const spot = spots[i];
      islet.group.visible = !!spot;
      if (!spot) return;
      islet.y = spot.y;
      islet.group.position.set(spot.x, spot.y, spot.z);
      islet.group.scale.setScalar(spot.size * FILL);
    });
  }

  update(seconds: number): void {
    for (const { group, y, phase } of this.islets) {
      if (!group.visible) continue;
      group.position.y = y + Math.sin(seconds * 0.4 + phase) * 0.25;
      group.rotation.y = Math.sin(seconds * 0.11 + phase) * 0.1;
    }
    this.halos.forEach((h, i) => (h.material.opacity = 0.4 + 0.05 * Math.sin(seconds * 5.1 + i * 2) + 0.04 * Math.sin(seconds * 8.3 + i)));
    this.smoke.forEach((s, i) => {
      const t = (seconds * 0.16 + i / PUFFS) % 1;
      s.position.set(this.smokeFrom.x + t * t * 0.22, this.smokeFrom.y + t * 0.42, this.smokeFrom.z);
      s.scale.setScalar(0.07 + t * 0.17);
      s.material.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (1 - t * 0.5);
    });
    // The owl looks one way, then another, holding still between, as owls do.
    const looks = [0, 0.9, 0.9, -0.5, 0, -1.2, -1.2, 0.3];
    const beat = seconds / 2.2;
    const at = Math.floor(beat);
    const ease = THREE.MathUtils.smoothstep(beat - at, 0, 0.14);
    this.head.rotation.y = THREE.MathUtils.lerp(looks[at % looks.length], looks[(at + 1) % looks.length], ease);
  }
}
