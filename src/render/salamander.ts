import * as THREE from 'three';
import { canvas, seeded } from './scenery';
import type { Ledge } from './volcano';

/**
 * Cinderfall's fire salamanders (2026-12-27): the real animal in the other worlds' animals' style (the user found the first,
 * glossy one "doesn't look like any of the other animals"): chunky, matte, flat charcoal with a few bold yellow patches, a
 * broad head with big eyes, stout legs and a thick tail. The body is one smooth skin over a spine that bends as it walks, and each foot stays
 * where it was put down until its next step.
 *
 * All of them are one mesh, reshaped every frame (about 5,000 corners).
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

/** Along the body from the nose (0) to the tail's tip (1): half its width, half its height, and how high its middle is carried. */
const SHAPE = [
  [0, 0.012, 0.01, 0.07],
  [0.012, 0.046, 0.026, 0.071],
  [0.04, 0.078, 0.042, 0.075],
  [0.08, 0.095, 0.052, 0.08],
  [0.12, 0.093, 0.054, 0.082],
  [0.155, 0.076, 0.052, 0.08],
  [0.2, 0.078, 0.06, 0.08],
  [0.28, 0.094, 0.07, 0.084],
  [0.37, 0.094, 0.07, 0.084],
  [0.45, 0.08, 0.063, 0.08],
  [0.52, 0.06, 0.053, 0.072],
  [0.6, 0.048, 0.046, 0.062],
  [0.72, 0.038, 0.038, 0.05],
  [0.85, 0.028, 0.029, 0.038],
  [0.95, 0.018, 0.019, 0.028],
  [1, 0.004, 0.004, 0.024],
];
const RINGS = 40;
const AROUND = 14;
/** Where the spine is held; it bends ahead of here and behind. */
const ROOT = 0.33;
const LEGS = [
  { s: 0.19, side: 1, lead: 0 },
  { s: 0.19, side: -1, lead: 0.5 },
  { s: 0.47, side: 1, lead: 0.5 },
  { s: 0.47, side: -1, lead: 0 },
];
/** How far a foot travels under the body in a step, and how much of each stride it's on the ground. */
const STRIDE = 0.13;
const DOWN = 0.66;
/** Its foot's place beside the body, and its bones. */
const FOOT_OUT = 0.165;
const [UPPER, LOWER] = [0.088, 0.092];

function shapeAt(s: number): [number, number, number] {
  const k = SHAPE.findIndex(([at]) => at >= s);
  if (k <= 0) return [SHAPE[0][1], SHAPE[0][2], SHAPE[0][3]];
  const [a, b] = [SHAPE[k - 1], SHAPE[k]];
  const t = (s - a[0]) / (b[0] - a[0]);
  return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
}
/** Rings lie closer together at the head. */
const ringAt = (i: number) => (i / RINGS) ** 1.35;

/** The skin: along the body left to right, round it top to bottom (the back in the middle); the legs' own strip below. */
export const SKIN_BODY = 0.78;
function skinTexture(): THREE.CanvasTexture {
  const [W, H] = [512, 320];
  const [c, ctx] = canvas(W);
  c.height = H;
  const body = H * SKIN_BODY;
  // Flat colors and a few bold patches, as the other worlds' animals have: charcoal, a paler belly, yellow.
  const [BLACK, BELLY, YELLOW] = ['#2c2829', '#4e4645', '#ffb02a'];
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BELLY;
  ctx.fillRect(0, 0, W, body * 0.13);
  ctx.fillRect(0, body * 0.87, W, body * 0.13);
  const patch = (x: number, y: number, rx: number, ry: number) => {
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.ellipse(x * W, y * body, rx * W, ry * body, 0, 0, TAU);
    ctx.fill();
  };
  // One over each gland behind the eyes, then big ones down the back, first one side and then the other, smaller along the tail.
  for (const m of [-1, 1]) patch(0.125, 0.5 + m * 0.14, 0.024, 0.055);
  [[0.215, 1, 0.032, 0.09], [0.275, -1, 0.034, 0.095], [0.345, 1, 0.036, 0.095], [0.415, -1, 0.032, 0.09], [0.485, 1, 0.032, 0.09], [0.57, -1, 0.034, 0.1], [0.665, 1, 0.034, 0.1], [0.76, -1, 0.032, 0.1], [0.85, 1, 0.028, 0.1]].forEach(([x, m, rx, ry]) => patch(x, 0.5 + m * 0.1, rx, ry));
  // The legs' strip, a patch at each shoulder.
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, body, W, H - body);
  ctx.fillStyle = YELLOW;
  ctx.fillRect(0.14 * W, body, 0.17 * W, H - body);
  ctx.fillStyle = '#0d0a0a';
  ctx.fillRect(0.93 * W, body, 0.07 * W, H - body);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** One salamander's place and mood. */
export interface Walker {
  ledge: Ledge;
  size: number;
  /** Where the middle of its trunk is on the ledge, and which way it faces (0 along it, toward +x; a quarter turn is out from the wall). */
  x: number;
  z: number;
  facing: number;
  goal: [number, number];
  rest: number;
  /** Strides taken, and how fast it's going now. */
  gait: number;
  pace: number;
  bend: number;
  look: number;
  seed: number;
}

export function newWalker(ledge: Ledge, size: number, seed: number): Walker {
  const { x0, x1, z0, z1 } = ledge.walk;
  const rnd = seeded(seed * 31 + 7);
  for (let i = 0; i < 3; i++) rnd();
  const [x, z] = [lerp(x0, x1, 0.25 + rnd() * 0.5), lerp(z0, z1, rnd())];
  return { ledge, size, x, z, facing: rnd() < 0.5 ? 0.2 : Math.PI - 0.2, goal: [x, z], rest: rnd() * 5, gait: rnd(), pace: 0, bend: 0, look: 0, seed };
}

const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Walk on by `dt`: to its goal in a curve, slowing to turn, then a rest with a look about, and somewhere new. */
export function walk(w: Walker, seconds: number, dt: number, rnd: () => number = Math.random): void {
  const { walk: room } = w.ledge;
  const [dx, dz] = [w.goal[0] - w.x, w.goal[1] - w.z];
  const left = Math.hypot(dx, dz);
  let [speed, turn] = [0, 0];
  if (w.rest > 0) {
    w.rest -= dt;
    if (w.rest <= 0) {
      // Somewhere at the other end, as often as not.
      const far = w.x < (room.x0 + room.x1) / 2 ? lerp(0.55, 1, rnd()) : lerp(0, 0.45, rnd());
      w.goal = [lerp(room.x0, room.x1, far), lerp(room.z0, room.z1, rnd())];
    }
  } else if (left < 0.12 * w.size * 0.5) w.rest = 2.5 + rnd() * 6;
  else {
    const off = turnTo(w.facing, Math.atan2(dz, dx));
    turn = clamp(off * 1.6, -0.85, 0.85);
    speed = 0.17 * w.size * (0.3 + 0.7 * Math.max(0, Math.cos(off))) * smoothstep(left, 0, 0.35 * w.size * 0.5 + 0.2);
    speed = Math.max(speed, 0.045 * w.size);
  }
  const ease = 1 - Math.exp(-dt * 4);
  w.pace += (speed - w.pace) * ease;
  if (w.pace < 0.003 * w.size) w.pace = 0;
  w.facing += turn * dt;
  w.bend += (turn - w.bend) * ease;
  w.x = clamp(w.x + Math.cos(w.facing) * w.pace * dt, room.x0 - 0.3, room.x1 + 0.3);
  w.z = clamp(w.z + Math.sin(w.facing) * w.pace * dt, room.z0 - 0.2, room.z1 + 0.2);
  w.gait += ((w.pace / w.size) * dt * DOWN) / STRIDE;
  // Standing still, it looks slowly one way and the other.
  const about = w.rest > 0 ? 0.5 * Math.sin(seconds * 0.55 + w.seed * 2.1) * smoothstep(Math.sin(seconds * 0.23 + w.seed), -0.2, 0.5) : 0;
  w.look += (about - w.look) * (1 - Math.exp(-dt * 2));
}

/** The spine as it bends now, in body lengths, facing +x from the trunk's middle: each ring's place and heading. */
export function spineOf(w: Pick<Walker, 'gait' | 'pace' | 'bend' | 'look' | 'size' | 'seed'>, seconds: number): { x: number; z: number; way: number }[] {
  const go = Math.min(1, w.pace / (0.1 * w.size));
  const way = (s: number) => {
    // A wave runs down it as it walks, wider toward the tail; the turn it's making shows all along it.
    const wave = Math.sin(TAU * (w.gait - s * 1.05) + 0.9) * (0.13 + 0.42 * smoothstep(s, 0.45, 1)) * go;
    const idle = Math.sin(seconds * 0.7 + w.seed - s * 3) * 0.3 * smoothstep(s, 0.5, 1) * (1 - go) + 0.5 * Math.sin(w.seed * 1.7) * smoothstep(s, 0.5, 1) * (1 - go);
    return wave + idle - w.bend * (s - ROOT) * 1.5 + w.look * (1 - smoothstep(s, 0.09, 0.2));
  };
  const spine = Array.from({ length: RINGS + 1 }, (_, i) => ({ x: 0, z: 0, way: way(ringAt(i)) }));
  let root = 0;
  while (ringAt(root) < ROOT) root++;
  for (const dir of [-1, 1])
    for (let i = root + dir; i >= 0 && i <= RINGS; i += dir) {
      const [p, q] = [spine[i - dir], spine[i]];
      const [d, a] = [ringAt(i - dir) - ringAt(i), (p.way + q.way) / 2];
      q.x = p.x + Math.cos(a) * d;
      q.z = p.z + Math.sin(a) * d;
    }
  return spine;
}

/** Where a foot is beside its hip, `k` of the way through its stride: how far forward, and how high. */
export function footAt(k: number): [number, number] {
  const t = ((k % 1) + 1) % 1;
  if (t < DOWN) return [STRIDE * (0.5 - t / DOWN), 0];
  const u = (t - DOWN) / (1 - DOWN);
  return [STRIDE * (smoothstep(u, 0, 1) - 0.5), 0.03 * Math.sin(Math.PI * u)];
}

const LIMB = 6;
const EYE: [number, number] = [6, 5];

export class Salamanders {
  readonly group = new THREE.Group();
  readonly uniforms = { uHeight: { value: 1 }, uLift: { value: 1 } };
  private walkers: Walker[];
  private geo = new THREE.BufferGeometry();
  private position: Float32Array;
  private normal: Float32Array;
  private warm: Float32Array;
  private shadow: THREE.BufferGeometry;
  /** Corners to one salamander, and the one being written. */
  private each: number;
  private k = 0;

  constructor(ledges: Ledge[], size: number, private rnd: () => number = Math.random) {
    this.walkers = ledges.map((l, i) => newWalker(l, size, i + 1));
    const uv: number[] = [];
    const index: number[] = [];
    let count = 0;
    /** A tube's corners, `rows` rings of `n` and one more to close it. */
    const tube = (rows: number, n: number, at: (r: number, i: number) => [number, number]) => {
      for (let r = 0; r < rows; r++) for (let i = 0; i <= n; i++) uv.push(...at(r, i));
      for (let r = 0; r < rows - 1; r++)
        for (let i = 0; i < n; i++) {
          const [a, b] = [count + r * (n + 1) + i, count + (r + 1) * (n + 1) + i];
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      count += rows * (n + 1);
    };
    const legV = (v: number) => (1 - SKIN_BODY) * v;
    tube(RINGS + 1, AROUND, (r, i) => [ringAt(r), 1 - SKIN_BODY + SKIN_BODY * (i / AROUND)]);
    for (let e = 0; e < 2; e++) tube(EYE[1] + 1, EYE[0], () => [0.97, legV(0.5)]);
    for (let l = 0; l < 4; l++) {
      tube(5, LIMB, (r, i) => [0.05 + r * 0.17, legV(0.2 + (0.6 * i) / LIMB)]);
      for (let t = 0; t < 5; t++) {
        for (let i = 0; i < 5; i++) uv.push(0.8, legV(0.5));
        for (let i = 0; i < 4; i++) index.push(count + i, count + ((i + 1) % 4), count + 4);
        count += 5;
      }
    }
    this.each = count;
    const all = this.walkers.length;
    const [uvs, tris] = [new Float32Array(uv.length * all), new Uint32Array(index.length * all)];
    for (let w = 0; w < all; w++) {
      uvs.set(uv, uv.length * w);
      index.forEach((v, i) => (tris[index.length * w + i] = v + count * w));
    }
    this.position = new Float32Array(count * all * 3);
    this.normal = new Float32Array(count * all * 3);
    this.warm = new Float32Array(count * all * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.normal, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('warm', new THREE.BufferAttribute(this.warm, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geo.setIndex(new THREE.BufferAttribute(tris, 1));
    const skin = new THREE.Mesh(this.geo, this.skinMaterial());
    this.shadow = new THREE.BufferGeometry();
    this.shadow.setAttribute('position', new THREE.BufferAttribute(new Float32Array(all * 18), 3).setUsage(THREE.DynamicDrawUsage));
    const corner = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
    this.shadow.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: all }, () => corner).flat(), 2));
    const shade = new THREE.Mesh(this.shadow, shadowMaterial());
    skin.frustumCulled = shade.frustumCulled = false;
    this.group.add(shade, skin);
  }

  /** Matte, as the other animals are: soft light from above, and the lava's from the pool beside it. Only its eyes shine. */
  private skinMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uSkin: { value: skinTexture() }, uLift: this.uniforms.uLift },
      vertexShader: `
attribute vec3 warm;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vWarm; varying vec3 vEye;
void main() {
  vUv = uv; vNormal = mat3(modelMatrix) * normal; vWarm = warm;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vEye = cameraPosition - at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
      fragmentShader: `
uniform sampler2D uSkin; uniform float uLift;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vWarm; varying vec3 vEye;
void main() {
  vec3 n = normalize(vNormal), eye = normalize(vEye);
  vec3 key = normalize(vec3(-0.35, 0.9, 0.2));
  vec3 skin = texture2D(uSkin, vUv).rgb;
  float sky = 0.5 + 0.5 * n.y;
  float heat = length(vWarm);
  vec3 to = heat > 0.0 ? vWarm / heat : vec3(0.0);
  float lit = max(0.0, dot(n, to) * 0.8 + 0.2) * heat;
  vec3 color = skin * (0.3 + 0.75 * sky) + skin * vec3(1.5, 0.7, 0.3) * lit;
  float eyeball = step(0.93, vUv.x) * step(vUv.y, 0.215);
  color += eyeball * smoothstep(0.965, 0.98, dot(n, normalize(key + eye)));
  gl_FragColor = vec4(color * uLift, 1.0);
  #include <colorspace_fragment>
}`,
    });
  }

  update(seconds: number, dt: number): void {
    const step = Math.min(dt, 0.05);
    this.walkers.forEach((w, i) => {
      walk(w, seconds, step, this.rnd);
      this.shape(w, i, seconds);
    });
    for (const name of ['position', 'normal', 'warm']) this.geo.attributes[name].needsUpdate = true;
    this.shadow.attributes.position.needsUpdate = true;
  }

  /** Lay one salamander's skin over its spine and set its legs. */
  private shape(w: Walker, index: number, seconds: number): void {
    const { at, along, toward, pool } = w.ledge;
    const [cf, sf] = [Math.cos(w.facing), Math.sin(w.facing)];
    const { size } = w;
    this.k = index * this.each * 3;
    // From the body (forward, up, to its right) to the ledge, then the crater.
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      const [lx, lz] = [w.x + (x * cf - z * sf) * size, w.z + (x * sf + z * cf) * size];
      const [ax, az] = [nx * cf - nz * sf, nx * sf + nz * cf];
      const [px, py, pz] = [pool.x - lx, 0.7 - y * size, pool.z - lz];
      const far = Math.hypot(px, py, pz);
      const heat = 1.3 / (1 + (far / 3.2) ** 2) / far;
      const { k, position, normal, warm } = this;
      position[k] = at.x + along.x * lx + toward.x * lz;
      position[k + 1] = at.y + y * size;
      position[k + 2] = at.z + along.z * lx + toward.z * lz;
      const long = Math.hypot(ax, ny, az) || 1;
      normal[k] = (along.x * ax + toward.x * az) / long;
      normal[k + 1] = ny / long;
      normal[k + 2] = (along.z * ax + toward.z * az) / long;
      warm[k] = (along.x * px + toward.x * pz) * heat;
      warm[k + 1] = py * heat;
      warm[k + 2] = (along.z * px + toward.z * pz) * heat;
      this.k += 3;
    };
    const spine = spineOf(w, seconds);
    const still = 1 - Math.min(1, w.pace / (0.1 * size));
    // It breathes at the throat, and lifts its head a little while it looks about.
    const throat = Math.max(0, Math.sin(seconds * 6 + w.seed)) * 0.006 * still;
    const raise = 0.012 + 0.016 * still;
    const [bobbed, headUp] = [0.003 * Math.sin(w.gait * TAU * 2), (s: number) => raise * (1 - smoothstep(s, 0.05, 0.2))];
    for (let r = 0; r <= RINGS; r++) {
      const s = ringAt(r);
      const [wide, high, up] = shapeAt(s);
      const { x, z, way } = spine[r];
      const [c, d] = [Math.cos(way), Math.sin(way)];
      const [ahead] = shapeAt(Math.min(1, s + 0.02));
      const slope = (ahead - wide) / 0.02;
      for (let i = 0; i <= AROUND; i++) {
        // Round from its belly, up its left side, over its back and down its right.
        const a = (i / AROUND) * TAU;
        const [side, top] = [-Math.sin(a), -Math.cos(a)];
        const flat = top < 0 ? 0.72 : 1;
        const sag = top < 0 && s > 0.05 && s < 0.16 ? throat : 0;
        const [sx, sy] = [side * wide * (1 + 0.1 * (1 - Math.abs(top))), up + headUp(s) + bobbed + top * high * flat - sag];
        put(x - d * sx, Math.max(sy, 0.004), z + c * sx, -d * side + c * slope * 0.8, top / (flat * Math.max(0.35, high / wide)), c * side + d * slope * 0.8);
      }
    }
    const nearest = (s: number) => spine[Math.round(s ** (1 / 1.35) * RINGS)];
    for (const m of [-1, 1]) {
      const { x, z, way } = nearest(0.062);
      const [c, d] = [Math.cos(way), Math.sin(way)];
      const [ex, ey, ez] = [x - d * m * 0.066, 0.115 + headUp(0.05) + bobbed, z + c * m * 0.066];
      for (let r = 0; r <= EYE[1]; r++)
        for (let i = 0; i <= EYE[0]; i++) {
          const [p, q] = [(r / EYE[1]) * Math.PI, (i / EYE[0]) * TAU];
          const [nx, ny, nz] = [Math.sin(p) * Math.cos(q), Math.cos(p), Math.sin(p) * Math.sin(q)];
          put(ex + nx * 0.024, ey + ny * 0.024, ez + nz * 0.024, nx, ny, nz);
        }
    }
    LEGS.forEach(({ s, side, lead }, l) => {
      const { x, z, way } = nearest(s);
      const [wide, , up] = shapeAt(s);
      const [c, d] = [Math.cos(way), Math.sin(way)];
      const hip = [x - d * side * wide * 0.7, up + 0.002 + bobbed, z + c * side * wide * 0.7];
      const [forward, lift] = footAt(w.gait + lead);
      // Front feet reach ahead of the shoulder, back feet trail the hip a little.
      const foot = [x + (l < 2 ? 0.02 : -0.008) + forward, 0.018 + lift, z + side * FOOT_OUT];
      const [vx, vy, vz] = [foot[0] - hip[0], foot[1] - hip[1], foot[2] - hip[2]];
      const reach = Math.min(Math.hypot(vx, vy, vz), UPPER + LOWER - 0.002);
      const mid = (UPPER * UPPER - LOWER * LOWER + reach * reach) / (2 * reach);
      const out = Math.sqrt(Math.max(0, UPPER * UPPER - mid * mid));
      // The elbow bends up and out: ahead for a front leg's, back for a hind leg's.
      const knee = [hip[0] + (vx / reach) * mid + (l < 2 ? -0.35 : 0.35) * out, hip[1] + (vy / reach) * mid + out * 0.9, hip[2] + (vz / reach) * mid];
      const line = [hip, [0, 1, 2].map((i) => lerp(hip[i], knee[i], 0.55)), knee, [0, 1, 2].map((i) => lerp(knee[i], foot[i], 0.55)), foot];
      const thick = [0.038, 0.037, 0.032, 0.029, 0.027];
      line.forEach((p, r) => {
        const [a, b] = [line[Math.max(0, r - 1)], line[Math.min(4, r + 1)]];
        const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        const over = new THREE.Vector3(0, 1, 0).addScaledVector(t, -t.y).normalize();
        const by = new THREE.Vector3().crossVectors(t, over);
        for (let i = 0; i <= LIMB; i++) {
          const q = (i / LIMB) * TAU;
          const [nx, ny, nz] = [over.x * Math.cos(q) + by.x * Math.sin(q), over.y * Math.cos(q) + by.y * Math.sin(q), over.z * Math.cos(q) + by.z * Math.sin(q)];
          put(p[0] + nx * thick[r], Math.max(0.002, p[1] + ny * thick[r]), p[2] + nz * thick[r], nx, ny, nz);
        }
      });
      // Toes, splayed: four in front, five behind (the fifth of a front foot tucks into its fourth).
      for (let t = 0; t < 5; t++) {
        const count = l < 2 ? 4 : 5;
        const fan = side * (0.95 - (Math.min(t, count - 1) / (count - 1)) * 1.9) + side * 0.45;
        const [fc, fs] = [Math.cos(fan), Math.sin(fan)];
        const long = 0.046 + 0.008 * Math.sin((t / 4) * Math.PI);
        const [bx, by, bz] = foot;
        const half = 0.0125;
        put(bx - fs * half, by, bz + fc * half, -fs, 0.4, fc);
        put(bx, by + half * 1.3, bz, 0, 1, 0);
        put(bx + fs * half, by, bz - fc * half, fs, 0.4, -fc);
        put(bx, by - half * 0.6, bz, 0, -1, 0);
        put(bx + fc * long, Math.max(0.006, by - 0.01), bz + fs * long, fc, 0.6, fs);
      }
    });
    const p = this.shadow.attributes.position as THREE.BufferAttribute;
    const corners = [[-0.68, -0.24], [0.4, -0.24], [0.4, 0.24], [-0.68, -0.24], [0.4, 0.24], [-0.68, 0.24]];
    corners.forEach(([x, z], i) => {
      const [lx, lz] = [w.x + (x * cf - z * sf) * size, w.z + (x * sf + z * cf) * size];
      p.setXYZ(index * 6 + i, at.x + along.x * lx + toward.x * lz, at.y + 0.07, at.z + along.z * lx + toward.z * lz);
    });
  }
}

/** Soft dark under the body, longer than it's wide. */
function shadowMaterial(): THREE.MeshBasicMaterial {
  const [c, ctx] = canvas(64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(6,3,2,0.85)');
  g.addColorStop(0.5, 'rgba(6,3,2,0.5)');
  g.addColorStop(1, 'rgba(6,3,2,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide });
}

/** On the floor beside the block, for `?sheet=crater&salamander`: the ledge they walk, with a pool beside it that isn't drawn. */
export function salamanderCloseUp(middle: THREE.Vector3): Salamanders {
  const at = (z: number) => middle.clone().add(new THREE.Vector3(0, 0.02, z));
  const ledge = (z: number, x0: number, x1: number): Ledge => ({ at: at(z), along: new THREE.Vector3(1, 0, 0), toward: new THREE.Vector3(0, 0, 1), walk: { x0, x1, z0: -0.5, z1: 0.5 }, pool: { x: -7, z: 1, r: 1 } });
  return new Salamanders([ledge(-1.4, -3, 4), ledge(1.2, -3, 4)], 3.4);
}
