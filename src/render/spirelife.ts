import * as THREE from 'three';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';
import { clearOf, type Outline } from './spires';

/**
 * Amethyst Spires' animals (2026-12-25, the user's pick): a great whale with amethyst growing along her back and her
 * calf, swimming slowly through the haze under the board, and one fox asleep in a geode. The whales keep to a ring
 * that's clear of the board from all four turns, so they never pass behind the puzzle; out of sight, they hurry round.
 */

/** Seen from above against rose haze, so the back is the darkest thing down there. */
const BACK = new THREE.Color(0x4a4a9c);
const FLANK = new THREE.Color(0x7070bc);
const BELLY = new THREE.Color(0xd9cdf0);
const SPOT = new THREE.Color(0x9a94dc);
const CRYSTAL_TIP = new THREE.Color(0xffb4e6);
const CRYSTAL_FOOT = new THREE.Color(0xa050d8);

/** How deep they swim, and the rings they may take. */
const DEEP = -36;
const RINGS = [44, 47, 50, 52, 54, 56, 58, 60, 62, 64, 66, 69, 72, 76, 80];
/** The room she needs either side of her way, as it looks from the camera. */
const GIRTH = 4.2;
/** Units a second along the ring, and how much faster out of sight. */
const SPEED = 3.5;
const HURRY = 3.5;
/** The calf: its size, how far behind, and how far outside her. */
const CALF = 0.42;
const CALF_BEHIND = 10;
const CALF_OUT = 4;
const BREATH_EVERY = 15;
const BREATH_SECONDS = 3.2;

/** The swim, in the vertex shader: a slow wave running back along the body, growing toward the flukes, and flippers that beat with it. */
export const WHALE_SWIM = `
  float back = clamp((5.0 - transformed.x) / 15.0, 0.0, 1.0);
  transformed.y += sin(uSwim + transformed.x * 0.26) * (0.12 + 1.35 * back * back);
  float limb = transformed.x > -3.5 ? max(0.0, abs(transformed.z) - 2.1) : 0.0;
  transformed.y += sin(uSwim - 0.9) * limb * 0.26;`;

type Haze = (mat: THREE.MeshLambertMaterial, own: { uSwim: { value: number } }) => THREE.MeshLambertMaterial;

interface Whale {
  group: THREE.Group;
  swim: { value: number };
  breath: { value: number };
  size: number;
}

export class WhalePod {
  readonly group = new THREE.Group();
  private whales: Whale[];
  private angle = 0;
  private ring = 0;
  private at = new THREE.Vector3();
  /** The great whale breathes out in view. */
  onBreath: () => void = () => {};

  constructor(haze: Haze, shared: Record<string, { value: number }>) {
    const body = whaleGeometry();
    this.whales = [1, CALF].map((size) => {
      const [swim, breath] = [{ value: 0 }, { value: 1 }];
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(body, haze(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x6a50b0, emissiveIntensity: 0.18 }), { uSwim: swim }));
      mesh.frustumCulled = false;
      group.add(mesh, makeBreath(breath, shared));
      group.scale.setScalar(size);
      this.group.add(group);
      return { group, swim, breath, size };
    });
  }

  /** A new level: just out of the opening view, about to swim in. */
  start(): void {
    this.angle = -2.45;
  }

  /** The tightest ring clear of the board from every turn; none, and they stay away. */
  settle(views: THREE.PerspectiveCamera[], outlines: Outline[], center: THREE.Vector3, scale: number): void {
    this.ring = whaleRing(views, outlines, center, scale) ?? 0;
    this.group.visible = this.ring > 0;
  }

  update(seconds: number, dt: number, camera: THREE.Camera, center: THREE.Vector3, scale: number): void {
    if (!this.ring) return;
    const still = this.whales[0].breath.value === 1;
    this.swim(seconds);
    const p = this.at.set(Math.cos(this.angle) * this.ring, DEEP, Math.sin(this.angle) * this.ring).multiplyScalar(scale).add(center).project(camera);
    const seen = p.z < 1 && Math.abs(p.x) < 1.45 && Math.abs(p.y) < 1.5;
    if (still && this.whales[0].breath.value < 1 && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05) this.onBreath();
    this.angle = (this.angle + ((SPEED * (seen ? 1 : HURRY)) / this.ring) * dt) % (Math.PI * 2);
    this.whales.forEach((w, i) => {
      const r = this.ring + (i ? CALF_OUT : 0);
      const a = this.angle - (i ? CALF_BEHIND / this.ring : 0);
      w.group.position.set(Math.cos(a) * r, DEEP + Math.sin(seconds * 0.23 + i * 2) * 0.6 + (i ? 1.2 : 0), Math.sin(a) * r);
      // Nose along the ring, leaning into the turn, the calf wandering a little.
      w.group.rotation.set(0.1, -a - Math.PI / 2 + (i ? Math.sin(seconds * 0.31) * 0.12 : 0), Math.sin(seconds * 0.23 + i * 2 + 1.4) * 0.05, 'YXZ');
    });
  }

  /** The strokes and the breaths, wherever they are. */
  swim(seconds: number): void {
    this.whales.forEach((w, i) => {
      w.swim.value = seconds * (i ? 2.2 : 1.25);
      w.breath.value = Math.min(1, ((seconds + BREATH_EVERY - 5 - i * 4) % BREATH_EVERY) / BREATH_SECONDS);
    });
  }

  /** Mother and calf side by side at this size, for the close-up. */
  pose(size: number): THREE.Group {
    const group = new THREE.Group();
    this.whales.forEach((w, i) => {
      w.group.position.set(i ? -3 : 0, i ? 0.6 : 0, i ? 7.5 : 0);
      w.group.rotation.set(0, 0, 0);
      group.add(w.group);
    });
    group.scale.setScalar(size);
    group.position.set(4, 2.2, -0.6);
    return group;
  }
}

/** The tightest ring (in the scene's own units) that keeps both whales clear of the board from every turn, or null. */
export function whaleRing(views: THREE.PerspectiveCamera[], outlines: Outline[], center: THREE.Vector3, scale: number): number | null {
  const p = new THREE.Vector3();
  return (
    RINGS.find((ring) =>
      views.every((cam, v) => {
        const [px, py] = [cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]];
        for (let deg = 0; deg < 360; deg += 5) {
          const a = (deg * Math.PI) / 180;
          p.set(center.x + Math.cos(a) * ring * scale, DEEP * scale, center.z + Math.sin(a) * ring * scale).applyMatrix4(cam.matrixWorldInverse);
          const near = -p.z - GIRTH * scale;
          if (near < cam.near) continue;
          const [x, y, rx, ry] = [(p.x * px) / -p.z, (p.y * py) / -p.z, (GIRTH * scale * px) / near, (GIRTH * scale * py) / near];
          if (x - rx > 1 || x + rx < -1 || y - ry > 1 || y + ry < -1) continue;
          if (!clearOf(outlines[v], { x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry })) return false;
        }
        return true;
      }),
    ) ?? null
  );
}

/** Glittering dust breathed out: up in a plume, then drifting apart. */
function makeBreath(breath: { value: number }, shared: Record<string, { value: number }>): THREE.Points {
  const GRAINS = 46;
  const rnd = seeded(19);
  const way = new Float32Array(GRAINS * 3);
  for (let i = 0; i < GRAINS; i++) {
    const [a, out] = [rnd() * 6.283, Math.sqrt(rnd()) * 1.9];
    way.set([Math.cos(a) * out - 1, 2.4 + rnd() * 4, Math.sin(a) * out], i * 3);
  }
  const geom = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(way, 3));
  const points = new THREE.Points(
    geom,
    new THREE.ShaderMaterial({
      uniforms: { ...shared, uBreath: breath },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uBreath; uniform float uHeight; uniform float uScale; uniform float uTime;
        varying float vShow;
        void main() {
          float rise = 1.0 - pow(1.0 - uBreath, 2.5);
          vec4 p = modelViewMatrix * vec4(vec3(5.6, 2.0, 0.0) + position * vec3(rise, rise, rise), 1.0);
          gl_Position = projectionMatrix * p;
          float twinkle = 0.6 + 0.4 * sin(uTime * 7.0 + position.x * 31.0 + position.z * 17.0);
          vShow = uBreath >= 1.0 ? 0.0 : smoothstep(0.0, 0.06, uBreath) * (1.0 - smoothstep(0.45, 1.0, uBreath)) * twinkle;
          gl_PointSize = 0.62 * uScale * uHeight * 1.45 / -p.z;
        }`,
      fragmentShader: `
        varying float vShow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(1.0, 0.94, 1.0, vShow * (1.0 - smoothstep(0.35, 1.0, d)));
        }`,
    }),
  );
  points.frustumCulled = false;
  return points;
}

/** Her shape along the body, nose to tail: where, half width, half height, and the middle's height. */
const SECTIONS: [x: number, wide: number, high: number, mid: number][] = [
  [9.6, 0.05, 0.05, -0.1],
  [9.3, 0.85, 0.5, -0.1],
  [8.4, 1.55, 0.95, -0.1],
  [7, 2.05, 1.4, -0.05],
  [5.2, 2.4, 1.8, 0],
  [3, 2.55, 2.05, 0],
  [0.8, 2.4, 2, 0.05],
  [-1.4, 2, 1.7, 0.15],
  [-3.6, 1.45, 1.28, 0.25],
  [-5.6, 0.92, 0.88, 0.32],
  [-7.4, 0.52, 0.58, 0.36],
  [-8.8, 0.3, 0.36, 0.38],
  [-9.6, 0.22, 0.2, 0.38],
];

function whaleGeometry(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(71);
  const AROUND = 16;
  const ring = ([x, wide, high, mid]: (typeof SECTIONS)[number]) =>
    Array.from({ length: AROUND }, (_, i) => {
      const a = (i / AROUND) * Math.PI * 2;
      // Fuller above than below: a broad back over a flatter belly.
      return new THREE.Vector3(x, mid + Math.sin(a) * high * (Math.sin(a) < 0 ? 0.85 : 1), Math.cos(a) * wide);
    });
  const rings = SECTIONS.map(ring);
  const mixed = new THREE.Color();
  for (let s = 0; s + 1 < rings.length; s++) {
    for (let i = 0; i < AROUND; i++) {
      const j = (i + 1) % AROUND;
      const up = Math.sin(((i + 0.5) / AROUND) * Math.PI * 2);
      // Dark back into a lighter flank, and a pale belly.
      const paint: Paint = () => (up < -0.35 ? BELLY : mixed.lerpColors(FLANK, BACK, THREE.MathUtils.clamp(up * 1.3 + 0.3, 0, 1)));
      f.quad(rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i], paint, 0.92 + rnd() * 0.14);
    }
  }
  // Pale freckles over the shoulders and flanks, small and scattered.
  for (let i = 0; i < 60; i++) {
    const [x, a] = [8.4 - rnd() * 11, Math.PI * (0.06 + rnd() * 0.88)];
    const s = SECTIONS.findIndex((k) => k[0] <= x);
    const [p, q] = [SECTIONS[s - 1], SECTIONS[s]];
    const t = (p[0] - x) / (p[0] - q[0]);
    const [wide, high, mid] = [1, 2, 3].map((k) => THREE.MathUtils.lerp(p[k], q[k], t));
    f.rock(new THREE.Vector3(x, mid + Math.sin(a) * high * 0.985, Math.cos(a) * wide * 0.985), 0.07 + rnd() * 0.1, 0.05, rnd, () => SPOT);
  }
  // Flippers and flukes: thin blades, thickest down the middle.
  const blade = (lead: number[][], trail: number[][], thick: number, side: number) => {
    const v = ([x, y, z]: number[], up = 0) => new THREE.Vector3(x, y + up, z * side);
    const middle = lead.map((l, i) => l.map((c, k) => (c + trail[i][k]) / 2));
    for (let i = 0; i + 1 < lead.length; i++) {
      const [t0, t1] = [thick * (1 - i / lead.length), thick * (1 - (i + 1) / lead.length)];
      for (const face of [1, -1]) {
        const paint: Paint = () => (face < 0 ? BELLY : FLANK);
        const quads = [
          [v(lead[i]), v(lead[i + 1]), v(middle[i + 1], t1 * face), v(middle[i], t0 * face)],
          [v(middle[i], t0 * face), v(middle[i + 1], t1 * face), v(trail[i + 1]), v(trail[i])],
        ];
        for (const [a, b, c, d] of quads) {
          if (face * side > 0) f.quad(d, c, b, a, paint, 0.95 + rnd() * 0.1);
          else f.quad(a, b, c, d, paint, 0.95 + rnd() * 0.1);
        }
      }
    }
  };
  for (const side of [1, -1]) {
    blade([[5, -0.7, 2], [4.2, -0.9, 4], [2.6, -1, 5.8], [1, -1, 6.8]], [[2.6, -0.7, 2.1], [2, -0.9, 3.9], [1.2, -1, 5.5], [0.8, -1, 6.8]], 0.3, side);
    blade([[-8.6, 0.38, 0], [-9.3, 0.38, 1.6], [-10.6, 0.38, 3.1], [-12, 0.38, 3.9]], [[-10.3, 0.38, 0], [-10.9, 0.38, 1.4], [-11.5, 0.38, 2.7], [-12, 0.38, 3.9]], 0.24, side);
    // Her eye, low behind the corner of the jaw.
    f.rock(new THREE.Vector3(6.9, -0.35, side * 2.02), 0.17, 0.17, rnd, () => EYE);
  }
  // Amethyst along the back, tallest over the shoulders, leaning toward the tail.
  const crystal: Paint = (_x, y) => mixed.lerpColors(CRYSTAL_FOOT, CRYSTAL_TIP, THREE.MathUtils.clamp((y - 1.6) / 1.9, 0, 1));
  for (let i = 0; i < 21; i++) {
    const x = 4.3 - i * 0.44;
    const row = (i % 3) - 1;
    const z = row * (0.75 - i * 0.02) + (rnd() - 0.5) * 0.3;
    const tall = (1 - Math.abs(i - 5) / 19) * (row ? 0.62 : 1);
    const skin = x > 0.8 ? 1.75 : THREE.MathUtils.lerp(1.85, 1, (0.8 - x) / 6);
    f.shaft(new THREE.Vector3(x, skin - Math.abs(z) * 0.45, z), new THREE.Vector3(-0.35 - rnd() * 0.25, 1, row * 0.42).normalize(), 0.75 + tall * 1.75, 0.2 + tall * 0.24, crystal, rnd);
  }
  return f.geometry();
}

const EYE = new THREE.Color(0x1c1838);
const FUR = new THREE.Color(0xcf96ea);
const FUR_DARK = new THREE.Color(0xb47ad8);
const CREAM = new THREE.Color(0xffffff);
const NAP = 26;
const AWAKE = 6;

/** One lilac fox curled asleep in a geode, crystal at its ears and its tail's tip. Now and then it wakes, looks about, and settles. */
export class GeodeFox {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private head = new THREE.Group();
  private eyes: THREE.Mesh;

  constructor() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc080c8, emissiveIntensity: 0.2 });
    this.body = new THREE.Mesh(foxBody(), mat);
    const { face, eyes } = foxHead();
    this.eyes = new THREE.Mesh(eyes, mat);
    this.eyes.position.y = 0.055;
    this.head.add(new THREE.Mesh(face, mat), this.eyes);
    this.head.scale.setScalar(1.55);
    this.group.add(this.body, this.head);
    // In the hollow, tipped with it (geodeGeometry leans it the same way).
    this.group.rotation.z = -0.4;
    this.group.position.set(-0.1, -0.36, 0);
    this.group.scale.setScalar(0.96);
  }

  update(seconds: number): void {
    const t = seconds % NAP;
    const awake = THREE.MathUtils.smoothstep(t, 9, 10.2) * (1 - THREE.MathUtils.smoothstep(t, 9 + AWAKE, 10.6 + AWAKE));
    this.body.scale.set(1, 1 + Math.sin(seconds * 1.5) * 0.045 * (1 - awake * 0.5), 1);
    this.head.position.set(0.24, 0.25 + awake * 0.17, 0.14);

    // Asleep, its chin is on its tail; awake it looks one way, then the other.
    this.head.rotation.set(0, 0.45 * (1 - awake) + awake * Math.sin((t - 9) * 1.35) * 0.8, -0.12 + awake * 0.2, 'YXZ');
    // Shut, its eyes are thin dark lines.
    this.eyes.scale.y = awake > 0.5 && !(t > 12.4 && t < 12.55) ? 1 : 0.22;
  }
}

/** Curled round: haunches, back and shoulders in one tapering coil, and the brush of its tail across its feet. */
function foxBody(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(5);
  const tube = (from: number, to: number, bend: (t: number) => number, size: (t: number) => number, low: number, paint: (t: number, up: number) => THREE.Color) => {
    const [STEPS, AROUND] = [16, 8];
    const ring = (s: number) => {
      const t = s / STEPS;
      const a = THREE.MathUtils.lerp(from, to, t);
      const r = Math.max(0.001, size(t));
      return Array.from({ length: AROUND }, (_, i) => {
        const b = (i / AROUND) * Math.PI * 2;
        const out = bend(t) + Math.cos(b) * r;
        return new THREE.Vector3(Math.cos(a) * out, low + r * 0.85 + Math.sin(b) * r, Math.sin(a) * out);
      });
    };
    for (let s = 0; s < STEPS; s++) {
      const [p, q] = [ring(s), ring(s + 1)];
      for (let i = 0; i < AROUND; i++) {
        const j = (i + 1) % AROUND;
        const k = paint((s + 0.5) / STEPS, Math.sin(((i + 0.5) / AROUND) * Math.PI * 2));
        f.quad(p[i], p[j], q[j], q[i], () => k, 0.94 + rnd() * 0.1);
      }
    }
  };
  // Shoulders, a slightly slimmer waist, and round haunches.
  const round = (t: number, from: number) => (t > from ? Math.sqrt(Math.max(0, 1 - ((t - from) / (1 - from)) ** 2)) : 1);
  tube(0.75, 5.15, () => 0.2, (t) => (0.185 + 0.045 * THREE.MathUtils.smoothstep(t, 0.35, 0.8)) * round(1 - t, 0.85) * round(t, 0.8), 0, (_t, up) => (up > 0.5 ? FUR_DARK : FUR));
  // The brush grows out of the haunches, slim at the root, fullest past its middle, and sweeps round the front to a
  // point under the chin.
  const reach = (t: number) => THREE.MathUtils.lerp(0.21, 0.43, THREE.MathUtils.smoothstep(t, 0, 0.45));
  const [root, tip] = [4.75, 7.05];
  tube(root, tip, reach, (t) => (0.06 + 0.1 * THREE.MathUtils.smoothstep(t, 0.05, 0.55)) * round(t, 0.55), 0, (t) => (t > 0.6 ? CREAM : FUR));
  f.shaft(new THREE.Vector3(Math.cos(tip) * 0.43, 0.02, Math.sin(tip) * 0.43), new THREE.Vector3(-Math.sin(tip), 0.2, Math.cos(tip)).normalize(), 0.12, 0.03, () => CRYSTAL_TIP, rnd);
  return f.geometry();
}

/** The head looks along +x: a wedge of a face with pale cheeks, a dark nose, and tall ears tipped with crystal. */
function foxHead(): { face: THREE.BufferGeometry; eyes: THREE.BufferGeometry } {
  const f = new Facets();
  const e = new Facets();
  const rnd = seeded(9);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const nose = v(0.3, -0.03, 0);
  const [crown, back, chin] = [v(0.02, 0.13, 0), v(-0.15, 0.03, 0), v(0.02, -0.09, 0)];
  for (const s of [1, -1]) {
    const [brow, cheek] = [v(0.06, 0.09, s * 0.1), v(-0.01, -0.02, s * 0.18)];
    const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, k: THREE.Color) => (s > 0 ? f.tri(a, b, c, () => k) : f.tri(a, c, b, () => k));
    face(crown, brow, nose, FUR);
    face(brow, cheek, nose, CREAM);
    face(cheek, chin, nose, CREAM);
    face(crown, back, brow, FUR_DARK);
    face(back, cheek, brow, FUR_DARK);
    face(back, chin, cheek, FUR);
    // An ear: fur below, crystal above, seen from both sides.
    const [p, q, r, t] = [v(0.04, 0.09, s * 0.03), v(0, 0.06, s * 0.15), v(-0.07, 0.07, s * 0.09), v(-0.02, 0.33, s * 0.13)];
    const cut = (a: THREE.Vector3) => a.clone().lerp(t, 0.58);
    for (const [a, b] of [[p, q], [q, r], [r, p]]) {
      const inner = a === p ? CREAM : FUR_DARK;
      face(a, cut(b), b, inner);
      face(a, cut(a), cut(b), inner);
      face(cut(a), t, cut(b), CRYSTAL_TIP);
    }
    e.rock(v(0.115, 0, s * 0.075), 0.026, 0.03, rnd, () => EYE);
  }
  f.rock(v(0.295, -0.015, 0), 0.042, 0.036, rnd, () => EYE);
  return { face: f.geometry(), eyes: e.geometry() };
}
