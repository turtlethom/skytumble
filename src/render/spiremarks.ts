import * as THREE from 'three';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';

/**
 * Amethyst Spires' landmarks (2026-12-27), so no two sides look alike. The first two turns have the geode islands
 * (geodeisle.ts); then, turning with E: a ring of huge leaning spires with the whales' way behind it, and a natural arch
 * of crystal standing over the board. Both are placed from the camera's own turns, inside the whales' ring, and each
 * stands on its turn's far side.
 */
const [TIP, MIDDLE, FOOT] = [0xffb0e4, 0xb868e0, 0x6c44c0].map((c) => new THREE.Color(c));

/** Which turn each stands across from the camera on. */
export const RING_TURN = 2;
export const ARCH_TURN = 3;
/** The arch's half span and how far its legs run down, in its own units. */
const SPAN = 27;
const LEGS = 74;
/** Room between a landmark and the middle of the whales' way. */
const WHALE_ROOM = 9;

export interface Ball {
  x: number;
  y: number;
  z: number;
  r: number;
}
/** Where one landmark stands: in the scene's units, turned to face its own turn's camera. */
export interface MarkSpot {
  at: THREE.Vector3;
  size: number;
}
export interface Marks {
  ring: MarkSpot;
  arch: MarkSpot;
  /** Their room, for anything that must float clear of them. */
  balls: Ball[];
}

/** Place both from the camera's turns. `way` is the whales' ring. */
export function placeMarks(views: THREE.PerspectiveCamera[], center: THREE.Vector3, scale: number, way: number): Marks {
  /** The point seen at (nx, ny) from a turn, at a distance `out` across from the board's middle, in the scene's units. */
  const seen = (turn: number, nx: number, ny: number, out: number): THREE.Vector3 => {
    const cam = views[turn];
    const ray = new THREE.Vector3(nx, ny, 0.5).unproject(cam).sub(cam.position);
    const away = new THREE.Vector3(-Math.sin((turn * Math.PI) / 2), 0, -Math.cos((turn * Math.PI) / 2));
    const from = cam.position.clone().sub(center);
    const t = (out * scale - from.dot(away)) / ray.dot(away);
    return from.addScaledVector(ray, t).divideScalar(scale);
  };
  /** How far a point is from the line straight away from the camera. */
  const aside = (turn: number, p: THREE.Vector3) => Math.abs(p.x * Math.cos((turn * Math.PI) / 2) - p.z * Math.sin((turn * Math.PI) / 2));

  // The ring's tips crowd the sky over the board.
  const ring = { at: seen(RING_TURN, 0, 0.6, 38), size: 1 };

  // The arch stands with a leg either side of the board, as far off as the whales leave room.
  let arch: MarkSpot = { at: new THREE.Vector3(), size: 1 };
  for (let far = 46; far >= 22; far -= 2) {
    const crown = seen(ARCH_TURN, 0, 0.77, far);
    const leg = aside(ARCH_TURN, seen(ARCH_TURN, 0.78, 0.2, far));
    arch = { at: crown, size: leg / SPAN };
    if (Math.hypot(far, leg) + 3.5 * arch.size < way - WHALE_ROOM + 4.2) break;
  }

  const balls: Ball[] = [];
  for (let i = 0; i <= 3; i++) balls.push({ x: ring.at.x, y: ring.at.y - i * 9, z: ring.at.z, r: 16 - i * 2 });
  const side = new THREE.Vector3(Math.cos((ARCH_TURN * Math.PI) / 2), 0, -Math.sin((ARCH_TURN * Math.PI) / 2));
  for (let i = 0; i <= 16; i++) {
    const p = archWay(i / 16);
    const q = arch.at.clone().addScaledVector(side, p.x * arch.size);
    balls.push({ x: q.x, y: arch.at.y + p.y * arch.size, z: q.z, r: 5 * arch.size });
  }
  return { ring, arch, balls };
}

/** Along the arch from one foot (0) to the other (1), its crown at the middle of its own space. */
function archWay(t: number): THREE.Vector3 {
  const a = Math.PI * (1 - t);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  // Flatter over the top, its legs splaying a little as they go down.
  const down = Math.pow(1 - s, 1.25) * LEGS;
  return new THREE.Vector3(Math.sign(c) * Math.pow(Math.abs(c), 0.72) * SPAN * (0.9 + down * 0.0028), -down, 1.6 * Math.sin(t * 9));
}

const mixed = new THREE.Color();
const violet = (from: number, to: number): Paint => (_x, y) => {
  const t = THREE.MathUtils.clamp((from - y) / (from - to), 0, 1);
  return t < 0.45 ? mixed.lerpColors(TIP, MIDDLE, t / 0.45) : mixed.lerpColors(MIDDLE, FOOT, (t - 0.45) / 0.55);
};

/** The arch: one great bent crystal, ridged and faceted, others sprouting off its back and hanging under its crown. */
export function archGeometry(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(311);
  const paint = violet(4, -46);
  f.glow = (_x, y) => 0.1 * THREE.MathUtils.clamp(1 + y / 40, 0, 1);
  const [ALONG, AROUND] = [30, 7];
  const rings = Array.from({ length: ALONG + 1 }, (_, i) => {
    const t = i / ALONG;
    const p = archWay(t);
    const way = archWay(Math.min(1, t + 0.01)).sub(archWay(Math.max(0, t - 0.01))).normalize();
    const out = new THREE.Vector3(0, 0, 1).cross(way).normalize();
    const back = way.clone().cross(out);
    const thick = 3.1 + 1.9 * Math.abs(t - 0.5) * 2 + (rnd() - 0.5) * 0.7;
    return Array.from({ length: AROUND }, (_, k) => {
      const a = (k / AROUND) * Math.PI * 2;
      const r = thick * (0.86 + rnd() * 0.28);
      return p.clone().addScaledVector(out, Math.cos(a) * r).addScaledVector(back, Math.sin(a) * r * 0.9);
    });
  });
  for (let i = 0; i < ALONG; i++)
    for (let k = 0; k < AROUND; k++) {
      const j = (k + 1) % AROUND;
      const lift = 0.84 + rnd() * 0.3;
      f.tri(rings[i][k], rings[i + 1][k], rings[i + 1][j], paint, lift);
      f.tri(rings[i][k], rings[i + 1][j], rings[i][j], paint, lift * (0.94 + rnd() * 0.12));
    }
  // Clusters growing up off its back, tallest over one shoulder, and a few points hanging under the crown.
  for (const [t, tall, count] of [[0.2, 9, 4], [0.31, 10, 5], [0.43, 8, 4], [0.62, 7, 3], [0.71, 9, 5], [0.84, 8, 4]]) {
    for (let i = 0; i < count; i++) {
      const p = archWay(t + (rnd() - 0.5) * 0.045);
      const wide = tall * (0.1 + rnd() * 0.05);
      const way = new THREE.Vector3((p.x / SPAN) * 0.3 + (rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.7).normalize();
      f.shaft(p, way, tall * (i ? 0.45 + rnd() * 0.4 : 1) + 2, wide, paint, rnd);
    }
  }
  for (const t of [0.37, 0.42, 0.5, 0.55, 0.64]) f.shaft(archWay(t), new THREE.Vector3((rnd() - 0.5) * 0.2, -1, 0).normalize(), 4.5 + rnd() * 3, 0.55 + rnd() * 0.3, paint, rnd);
  return f.geometry();
}

/** Seven huge spires leaning out of one ring like a crown, smaller ones between them and a glow in the middle. */
export function ringGeometry(): { geometry: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const f = new Facets();
  const rnd = seeded(331);
  const paint = violet(3, -38);
  f.glow = (x, y, z) => 0.3 * THREE.MathUtils.clamp(1 - Math.hypot(x, z) / 13, 0, 1) * THREE.MathUtils.clamp(1 + y / 40, 0, 1) + 0.05;
  const tips: THREE.Vector3[] = [];
  const COUNT = 7;
  for (let i = 0; i < COUNT * 2; i++) {
    const small = i % 2 === 1;
    const a = (i / (COUNT * 2)) * Math.PI * 2 + 0.3 + (rnd() - 0.5) * 0.16;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const lean = small ? 0.3 : 0.17 + rnd() * 0.07;
    const long = small ? 33 + rnd() * 6 : 50 + rnd() * 7;
    const way = new THREE.Vector3(c * lean, 1, s * lean).normalize();
    tips.push(f.shaft(new THREE.Vector3(c * 7, -51, s * 7), way, long, small ? 1.2 + rnd() * 0.5 : 2.3 + rnd() * 0.7, paint, rnd));
  }
  return { geometry: f.geometry(), tips };
}
