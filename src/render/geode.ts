import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';

/**
 * Amethyst Spires' geodes (2026-12-27): rough knobbly stone outside, then bands of agate, then a thick bed of amethyst
 * points that glow from within. Some are bowls, some split in two halves drifting apart, some nearly whole. The two
 * biggest are islands with water in them (geodeisle.ts).
 */
export const CRUST = ['#8d7f8c', '#766879', '#9c8c93', '#665a70'].map((c) => new THREE.Color(c));
/** The broken edge from the crust inward: how far in each band starts (a share of the radius), and its color. */
export const BANDS: [share: number, color: THREE.Color][] = (
  [
    [1, '#54475f'],
    [0.962, '#f3e6e4'],
    [0.925, '#a3a2d6'],
    [0.9, '#fbf4fa'],
    [0.862, '#cf9be2'],
    [0.836, '#f0d8f6'],
    [0.81, '#7d3fc6'],
  ] as [number, string][]
).map(([share, c]) => [share, new THREE.Color(c)]);
const WALL = 0.77;
const DEEP = new THREE.Color('#4a1f9a');
const BODY = new THREE.Color('#9a45e6');
const POINT = new THREE.Color('#f6b6ff');
const mixed = new THREE.Color();
const crystal: Paint = (x, y, z) => {
  const t = THREE.MathUtils.clamp((WALL + 0.02 - Math.hypot(x, y / 0.92, z)) / 0.3, 0, 1);
  return t < 0.5 ? mixed.lerpColors(DEEP, BODY, t * 2) : mixed.lerpColors(BODY, POINT, t * 2 - 1);
};

interface Shell {
  seed: number;
  /** How far above the middle the broken edge runs, as an angle, at each way round (0 is +x). */
  edge: (a: number) => number;
  points: number;
}

/** One broken shell a unit in radius, open at the top. `tips` are places a glint may catch. */
function shell({ seed, edge, points }: Shell): { geometry: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const rnd = seeded(seed);
  const f = new Facets();
  const [AROUND, DOWN] = [26, 9];
  const crack = Array.from({ length: AROUND }, (_, i) => edge((i / AROUND) * Math.PI * 2) + (rnd() - 0.5) * 0.16);
  const wander = Array.from({ length: AROUND }, (_, i) => 0.016 * Math.sin((i / AROUND) * Math.PI * 6 + seed) + (rnd() - 0.5) * 0.014);
  const lumps = Array.from({ length: (DOWN + 1) * AROUND }, () => (rnd() - 0.5) * 0.07);
  const at = (i: number, down: number, share: number) => {
    const k = i % AROUND;
    const a = (k / AROUND) * Math.PI * 2;
    const drop = THREE.MathUtils.lerp(Math.PI / 2 - crack[k], Math.PI, down / DOWN);
    const [x, y, z] = [Math.cos(a) * Math.sin(drop), Math.cos(drop), Math.sin(a) * Math.sin(drop)];
    let r = share;
    if (share === 1) {
      // Big knobs, then small ones.
      r += 0.055 * Math.sin(x * 5.3 + seed) + 0.055 * Math.sin(y * 6.1 + z * 2.3 + seed * 1.7) + 0.05 * Math.sin(z * 5.9 - x * 2.1 + seed * 0.6);
      r += down === DOWN ? 0 : lumps[down * AROUND + k];
    } else if (share > WALL) r += wander[k];
    return new THREE.Vector3(x * r, y * r * 0.92, z * r);
  };
  for (let i = 0; i < AROUND; i++) {
    for (let d = 0; d < DOWN; d++) {
      const rough = CRUST[Math.floor(rnd() * CRUST.length)];
      f.tri(at(i, d, 1), at(i + 1, d, 1), at(i + 1, d + 1, 1), () => rough, 0.86 + rnd() * 0.24);
      f.tri(at(i, d, 1), at(i + 1, d + 1, 1), at(i, d + 1, 1), () => rough, 0.86 + rnd() * 0.24);
      f.quad(at(i, d + 1, WALL), at(i + 1, d + 1, WALL), at(i + 1, d, WALL), at(i, d, WALL), () => DEEP);
    }
    BANDS.forEach(([share, color], b) => {
      const inner = BANDS[b + 1]?.[0] ?? WALL;
      f.quad(at(i, 0, inner), at(i + 1, 0, inner), at(i + 1, 0, share), at(i, 0, share), () => color, 0.97 + rnd() * 0.06);
    });
  }

  // The bed: points crowding the whole hollow, growing in from the wall, brightest deep down.
  f.glow = (x, y, z) => 0.16 + 0.5 * THREE.MathUtils.clamp((WALL - Math.hypot(x, y, z)) * 2.4, 0, 1);
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < points; i++) {
    const a = i * 2.399963 + rnd() * 0.3;
    const k = Math.floor(((((a / (Math.PI * 2)) % 1) + 1) % 1) * AROUND);
    const top = Math.min(crack[k], crack[(k + 1) % AROUND]) - 0.1;
    // Even over the hollow, from the floor up to the edge.
    const up = THREE.MathUtils.lerp(-1, Math.sin(top), (i + 0.5) / points);
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const foot = new THREE.Vector3(Math.cos(a) * flat, up * 0.92, Math.sin(a) * flat).multiplyScalar(WALL + 0.02);
    const way = foot.clone().multiplyScalar(-1.2).add(new THREE.Vector3((rnd() - 0.5) * 0.5, 0.25, (rnd() - 0.5) * 0.5)).normalize();
    const big = i % 9 === 4 ? 1.55 : 1;
    const wide = (0.058 + rnd() * 0.034) * big;
    const tip = f.shaft(foot, way, wide * 3.1 + rnd() * 0.1, wide, crystal, rnd);
    if (i % 17 === 4) tips.push(tip);
  }
  return { geometry: f.geometry(), tips };
}

/** How far each kind of geode reaches from its middle, sideways and up: bowl, split, nearly whole. */
export const GEODE_REACH: [side: number, up: number][] = [[1.25, 0.6], [1.5, 0.9], [1.2, 0.95]];

/** A geode about one unit in radius, its hollow toward +x. */
export function geodeGeometry(kind: number): { geometry: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const seed = 211 + kind * 11;
  const placed = (s: ReturnType<typeof shell>, m: THREE.Matrix4) => ({ geometry: s.geometry.applyMatrix4(m), tips: s.tips.map((t) => t.applyMatrix4(m)) });
  const turn = (x: number, z: number, y = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
  if (kind % 3 === 1) {
    // Split in two, the halves drifting apart, each showing its inside.
    const half = (n: number) => shell({ seed: seed + n, points: 110, edge: (a) => 0.1 * Math.sin(a * 3 + n) });
    const parts = [
      placed(half(0), new THREE.Matrix4().makeTranslation(-0.66, -0.14, 0).multiply(turn(0.25, -0.62)).scale(new THREE.Vector3(0.82, 0.82, 0.82))),
      placed(half(5), new THREE.Matrix4().makeTranslation(0.68, 0.2, -0.1).multiply(turn(-0.15, 0.75)).scale(new THREE.Vector3(0.7, 0.7, 0.7))),
    ];
    return { geometry: mergeGeometries(parts.map((p) => p.geometry))!, tips: parts.flatMap((p) => p.tips) };
  }
  // A long bowl, or one nearly whole with its side broken in.
  const whole = kind % 3 === 2;
  const s = shell({ seed, points: whole ? 170 : 130, edge: whole ? (a) => 0.24 - 0.34 * Math.cos(a) : (a) => 0.16 + 0.14 * Math.sin(a * 2 + kind) });
  return placed(s, turn(0, whole ? -0.3 : -0.4).scale(new THREE.Vector3(whole ? 0.98 : 1.18, whole ? 1.08 : 0.92, 1)));
}
