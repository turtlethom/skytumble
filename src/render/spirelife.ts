import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';
import { clearOf, type Outline } from './spires';

/**
 * Amethyst Spires' animals (2026-12-25, the user's pick): a great whale with amethyst growing along her back and her
 * calf, swimming slowly through the haze under the board, and the armadillo on its geode island (armadillo.ts). The whales keep to a ring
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

  /** The tightest ring clear of the board from every turn, given back; 0, and they stay away. */
  settle(views: THREE.PerspectiveCamera[], outlines: Outline[], center: THREE.Vector3, scale: number): number {
    this.ring = whaleRing(views, outlines, center, scale) ?? 0;
    this.group.visible = this.ring > 0;
    return this.ring;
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

/** Half width, half height and middle at any place along her. */
function girthAt(x: number): [wide: number, high: number, mid: number] {
  const s = Math.max(1, SECTIONS.findIndex((k) => k[0] <= x));
  const at = (i: number) => SECTIONS[THREE.MathUtils.clamp(i, 0, SECTIONS.length - 1)];
  const [o, p, q, r] = [at(s - 2), at(s - 1), at(s), at(s + 1)];
  const t = THREE.MathUtils.clamp((p[0] - x) / (p[0] - q[0]), 0, 1);
  return [1, 2, 3].map((k) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(p[k], q[k], t), 0.5 * (2 * p[k] + (q[k] - o[k]) * t + (2 * o[k] - 5 * p[k] + 4 * q[k] - r[k]) * t * t + (3 * p[k] - o[k] - 3 * q[k] + r[k]) * t ** 3), s > 1 ? 1 : 0)) as [number, number, number];
}
/** A point on her skin: `a` runs round her from her left side (0) over the back (a quarter turn). */
function skinPoint(x: number, a: number, out = 1): THREE.Vector3 {
  const [wide, high, mid] = girthAt(x);
  const s = Math.sin(a);
  // Fuller above than below: a broad back over a flatter belly.
  return new THREE.Vector3(x, mid + s * high * (s < 0 ? 0.85 : 1) * out, Math.cos(a) * wide * out);
}
/** Her mouth, as how far round her it runs at each place: from the snout, dipping, then up to its corner under the eye. */
const MOUTH_END = 5.7;
const mouthAt = (x: number) => {
  const t = THREE.MathUtils.clamp((9.5 - x) / (9.5 - MOUTH_END), 0, 1);
  return 0.32 - 0.3 * Math.sin(t * Math.PI * 0.62) + 0.12 * t ** 3;
};
const smooth = THREE.MathUtils.smoothstep;

/** A smooth closed shape from rings of points, colored point by point. */
function loft(rings: THREE.Vector3[][], paint: (p: THREE.Vector3, ring: number, i: number) => THREE.Color): THREE.BufferGeometry {
  const n = rings[0].length;
  const index: number[] = [];
  const color: number[] = [];
  rings.forEach((ring, s) =>
    ring.forEach((p, i) => {
      const k = paint(p, s, i);
      color.push(k.r, k.g, k.b);
      if (s + 1 === rings.length) return;
      const [a, b] = [s * n + i, s * n + ((i + 1) % n)];
      index.push(a, b, a + n, b, b + n, a + n);
    }),
  );
  const g = new THREE.BufferGeometry().setFromPoints(rings.flat());
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function whaleGeometry(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(71);
  const mixed = new THREE.Color();
  const [ALONG, AROUND] = [76, 64];
  // Closer together toward the nose, where her face is.
  const xs = Array.from({ length: ALONG + 1 }, (_, s) => THREE.MathUtils.lerp(9.58, -9.6, (s / ALONG) ** 1.25));
  /** How far under the jaw a point is, and how deep in one of the long grooves of her throat. */
  const throat = (x: number, a: number) => smooth(-Math.sin(a), 0.06, 0.3) * smooth(x, -0.4, 1.6) * (1 - smooth(x, 8.4, 9.1));
  const groove = (x: number, a: number) => throat(x, a) * Math.max(0, Math.cos(a * 22)) ** 3;
  const rings = xs.map((x) =>
    Array.from({ length: AROUND }, (_, i) => {
      const a = (i / AROUND) * Math.PI * 2;
      return skinPoint(x, a, 1 - 0.055 * groove(x, a));
    }),
  );
  const body = loft(rings, (_p, s, i) => {
    const a = (i / AROUND) * Math.PI * 2;
    const [x, up] = [xs[s], Math.sin(a)];
    mixed.lerpColors(FLANK, BACK, THREE.MathUtils.clamp(up * 1.3 + 0.3, 0, 1));
    // Pale from the lower jaw back along the belly, narrowing to the tail, its edge wandering.
    const edge = x > MOUTH_END ? Math.sin(mouthAt(x)) - 0.03 : 0.05 - 0.55 * smooth(-x, -MOUTH_END, 8) + 0.05 * Math.sin(x * 1.7);
    mixed.lerp(BELLY, 1 - smooth(up, edge - 0.09, edge + 0.05));
    return mixed.lerp(GROOVE, 0.55 * groove(x, a));
  });

  // Her fins: rounded blades whose roots start inside her and flare into her side.
  type Rib = [x: number, y: number, z: number, chord: number, thick: number];
  const fin = (ribs: Rib[], side: number, sweep: number, under: THREE.Color): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(ribs.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const N = 18;
    const rounds = Array.from({ length: 15 }, (_, s) => {
      const t = s / 14;
      const p = curve.getPoint(t);
      const u = t * (ribs.length - 1);
      const k = Math.min(ribs.length - 2, Math.floor(u));
      const at = (c: number) => THREE.MathUtils.lerp(ribs[k][c], ribs[k + 1][c], smooth(u - k, 0, 1));
      const [chord, thick] = [at(3), at(4)];
      const ring = Array.from({ length: N }, (_, i) => {
        const b = (i / N) * Math.PI * 2;
        // The front edge stays round, the back one runs out thin.
        const lean = Math.cos(b) < 0 ? 0.55 : 1;
        return new THREE.Vector3(p.x + Math.cos(b) * chord, p.y + Math.sin(b) * thick * lean, (p.z - Math.cos(b) * chord * sweep) * side);
      });
      return side > 0 ? ring : ring.reverse();
    });
    return loft(rounds, (_p, s, i) => {
      const above = Math.sin(((side > 0 ? i : N - 1 - i) / N) * Math.PI * 2);
      mixed.lerpColors(under, FLANK, smooth(above, -0.5, 0.1));
      // Paler toward the tip, as on a humpback.
      return mixed.lerp(BELLY, 0.4 * smooth(s / 14, 0.55, 1));
    });
  };
  const fins = [1, -1].flatMap((side) => [
    fin([[4.1, -0.55, 1.2, 1.75, 0.85], [3.7, -0.75, 2.5, 1.2, 0.42], [3, -0.95, 4, 0.95, 0.26], [2.1, -1, 5.6, 0.68, 0.17], [1.1, -1, 7, 0.12, 0.05]], side, 0.45, BELLY),
    fin([[-8.6, 0.38, -0.1, 0.95, 0.3], [-9.3, 0.38, 0.9, 1.05, 0.2], [-10.2, 0.38, 2.3, 0.8, 0.13], [-11.6, 0.4, 3.9, 0.1, 0.04]], side, 0.35, FLANK),
  ]);

  // Pale freckles over the shoulders and flanks, small and scattered.
  for (let i = 0; i < 60; i++) {
    const [x, a] = [8.4 - rnd() * 11, Math.PI * (0.06 + rnd() * 0.88)];
    f.rock(skinPoint(x, a, 0.985), 0.07 + rnd() * 0.1, 0.05, rnd, () => SPOT);
  }
  for (const side of [1, -1]) {
    const on = (x: number, a: number, out: number) => skinPoint(x, side > 0 ? a : Math.PI - a, out);
    // Her mouth, one dark line lying in the skin, turned up a little at its corner.
    const LINE = 22;
    const line = Array.from({ length: LINE + 1 }, (_, i) => {
      const x = THREE.MathUtils.lerp(9.46, MOUTH_END, i / LINE);
      const w = 0.045 * (1 - 0.5 * (i / LINE));
      return [on(x, mouthAt(x) + w, 1.012), on(x, mouthAt(x) - w, 1.012)];
    });
    for (let i = 0; i < LINE; i++) {
      const [[a, b], [c, d]] = [line[i], line[i + 1]];
      if (side > 0) f.quad(a, c, d, b, () => EYE);
      else f.quad(b, d, c, a, () => EYE);
    }
  }
  // Her eyes, above the corners of the mouth: a pale lid's rim, a dark eye, a light in it.
  const eyes = [1, -1].flatMap((side) => {
    const [ex, ea] = [5.45, 0.44];
    const at = skinPoint(ex, side > 0 ? ea : Math.PI - ea, 1);
    const bead = (size: [number, number, number], out: number, up: number, ahead: number, color: THREE.Color) => {
      const g = new THREE.SphereGeometry(1, 16, 12).scale(...size).translate(at.x + ahead, at.y + up, at.z + out * side).toNonIndexed();
      g.deleteAttribute('uv');
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [color.r, color.g, color.b]).flat(), 3));
      return g;
    };
    return [bead([0.46, 0.34, 0.16], -0.05, 0, 0, SPOT), bead([0.3, 0.25, 0.17], 0.03, -0.01, 0, EYE), bead([0.075, 0.075, 0.05], 0.18, 0.09, 0.08, WHITE)];
  });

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
  return mergeGeometries([body, ...fins, ...eyes, f.geometry()])!;
}

const EYE = new THREE.Color(0x1c1838);
const WHITE = new THREE.Color(0xffffff);
const GROOVE = new THREE.Color(0x8d7fc4);
