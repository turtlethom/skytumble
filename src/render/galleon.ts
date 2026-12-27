import * as THREE from 'three';
import { Facets } from './facets';
import { seeded } from './scenery';

/** Coral Cay's sunken galleon (reef.ts): broken in two on the sand, ribs bare at the break, a mast fallen over its side, its hold spilled. The bow lies toward +x. */

const WOOD = [0x8a6a48, 0x775939, 0x9a7a56, 0x6a4e33].map((c) => new THREE.Color(c));
const DECK = [0xb59468, 0xa28258, 0xc2a378].map((c) => new THREE.Color(c));
const DARK = new THREE.Color(0x2f2419);
const WEED = new THREE.Color(0x6f8f52);
const SAIL = new THREE.Color(0xd8d2bc);
const GOLD = new THREE.Color(0xffd24a);
const IRON = new THREE.Color(0x3a4246);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Half the ship's beam at x (-13 the stern to 13 the bow), and its hull from keel (t 0) to rail (t 1). */
const beam = (x: number) => 4.4 * (x > 0 ? Math.sqrt(Math.max(0, 1 - (x / 13.2) ** 2.4)) : 1 - 0.28 * (x / -13) ** 2);
const rail = (x: number) => 4.6 + (x < 0 ? 1.1 : 0.8) * (x / 13) ** 2;
const hullAt = (x: number, t: number, side: number) => v(x, rail(x) * t ** 1.25, side * beam(x) * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI * 0.5));

/** A spar from a to b. */
function spar(f: Facets, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: THREE.Color): void {
  const way = b.clone().sub(a).normalize();
  const across = v(0, 1, 0).cross(way).lengthSq() < 0.01 ? v(1, 0, 0) : v(0, 1, 0).cross(way).normalize();
  const up = way.clone().cross(across);
  const at = (p: THREE.Vector3, r: number, i: number) => p.clone().addScaledVector(across, Math.cos((i / 6) * Math.PI * 2) * r).addScaledVector(up, Math.sin((i / 6) * Math.PI * 2) * r);
  for (let i = 0; i < 6; i++) f.quad(at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i), () => color, 0.85 + 0.05 * i);
}

function half(f: Facets, from: number, to: number, torn: number, rnd: () => number): void {
  const paint = new THREE.Color();
  const STEP = 0.8;
  const weedy = (c: THREE.Color, k: number) => paint.copy(c).lerp(WEED, k);
  for (let x = from; x < to - 0.01; x += STEP) {
    const x1 = Math.min(to, x + STEP);
    const nearTear = 1 - Math.min(1, Math.abs((x + x1) / 2 - torn) / 3.4);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        // Planks sprung off, more of them toward the break.
        if (rnd() < 0.05 + nearTear * 0.62) continue;
        const [t, t1] = [j / 7, (j + 0.93) / 7];
        const k = rnd() < 0.3 ? 0.25 + rnd() * 0.35 : 0.08;
        const c = WOOD[Math.floor(rnd() * 4)];
        f.quad(hullAt(x, t, side), hullAt(x1, t, side), hullAt(x1, t1, side), hullAt(x, t1, side), () => weedy(c, k), 0.8 + rnd() * 0.3);
      }
      // The ribs, standing on past the planks.
      for (let j = 0; j < 7; j++) spar(f, hullAt(x, j / 7, side * 0.97), hullAt(x, (j + 1) / 7 + (j === 6 ? 0.06 : 0), side * 0.97), 0.13, 0.13, WOOD[1]);
      if (nearTear < 0.7) spar(f, hullAt(x, 1.03, side), hullAt(x1, 1.03, side), 0.17, 0.17, DECK[2]);
    }
    // Deck boards, laid along the ship: whole lengths gone, the hold black below.
    const y = rail(x) - 1.1;
    const w = Math.min(beam(x), beam(x1)) * 0.93;
    const BOARDS = 8;
    f.quad(v(x, y - 1.6, -w), v(x1, y - 1.6, -w), v(x1, y - 1.6, w), v(x, y - 1.6, w), () => DARK);
    for (let b = 0; b < BOARDS; b++) {
      if (rnd() < 0.1 + nearTear * 0.75) continue;
      const [z, z1] = [-w + (b / BOARDS) * 2 * w, -w + ((b + 0.9) / BOARDS) * 2 * w];
      const c = DECK[(b + Math.floor(x / 2.4)) % 3 < 0 ? 0 : (b + Math.floor((x + 20) / 2.4)) % 3];
      f.quad(v(x, y, z), v(x1, y, z), v(x1, y, z1), v(x, y, z1), () => weedy(c, rnd() < 0.15 ? 0.4 : 0.05), 0.9 + rnd() * 0.2);
    }
  }
}

export function galleonGeometry(): THREE.BufferGeometry {
  const rnd = seeded(19);
  // The stern half: rolled a little, its raised castle at the end.
  const stern = new Facets();
  half(stern, -13, -0.6, -0.6, rnd);
  const [y0, y1] = [rail(-13) - 0.6, rail(-13) + 2.6];
  for (const side of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const [x, x1] = [-13 + k * 0.95, -13 + (k + 0.94) * 0.95];
      if (k === 4 && side > 0) continue;
      stern.quad(v(x, y0, side * beam(x)), v(x1, y0, side * beam(x1)), v(x1, y1 - k * 0.08, side * beam(x1) * 0.93), v(x, y1, side * beam(x) * 0.93), () => WOOD[k % 4], 1);
      stern.quad(v(x, y1 - 0.5, -beam(x) * 0.9 * (side < 0 ? 1 : 0)), v(x1, y1 - 0.5, -beam(x) * 0.9 * (side < 0 ? 1 : 0)), v(x1, y1 - 0.5, beam(x) * 0.9 * (side < 0 ? 0 : 1)), v(x, y1 - 0.5, beam(x) * 0.9 * (side < 0 ? 0 : 1)), () => DECK[k % 3], 1.05);
      spar(stern, v(x, y1, side * beam(x) * 0.93), v(x1, y1, side * beam(x1) * 0.93), 0.17, 0.17, DECK[2]);
    }
  // The stern's flat face, its row of windows black.
  const face = beam(-13);
  stern.quad(v(-13.05, 1.2, -face * 0.7), v(-13.05, 1.2, face * 0.7), v(-13.05, y1, face * 0.93), v(-13.05, y1, -face * 0.93), () => WOOD[0], 0.9);
  for (let i = -1; i <= 1; i++) stern.quad(v(-13.12, 4.6, i * 1.7 - 0.5), v(-13.12, 4.6, i * 1.7 + 0.5), v(-13.12, 5.9, i * 1.7 + 0.5), v(-13.12, 5.9, i * 1.7 - 0.5), () => DARK);
  // The mainmast snapped short, the mizzen still up with what's left of its sail.
  spar(stern, v(-3.6, 2, 0), v(-3.3, 8, 0.3), 0.42, 0.36, WOOD[2]);
  spar(stern, v(-9, 4, 0), v(-9.8, 13.5, 0.6), 0.32, 0.2, WOOD[2]);
  spar(stern, v(-9.5, 10.6, -3.6), v(-9.5, 10.9, 4.4), 0.15, 0.12, WOOD[2]);
  for (let i = 0; i < 6; i++) {
    const [z, long] = [-3.1 + i * 1.1, [3.6, 2, 4.2, 3, 1.3, 2.6][i]];
    stern.quad(v(-9.4, 10.6, z), v(-9.4, 10.6, z + 1.02), v(-8.7, 10.6 - long, z + 0.9), v(-8.6, 10.6 - long * 0.85, z + 0.1), () => SAIL, 0.9 + 0.1 * (i % 2));
  }
  // The bow half, fallen away the other way.
  const bow = new Facets();
  half(bow, 1.4, 12.6, 1.4, rnd);
  spar(bow, v(11.5, 4.6, 0), v(17.5, 7.4, 0.2), 0.3, 0.14, WOOD[2]);
  // The foremast, down over the side with its crow's nest and yard.
  spar(bow, v(6, 3.8, -0.5), v(8.5, 1.6, 13), 0.4, 0.22, WOOD[2]);
  spar(bow, v(5.4, 1.7, 8.6), v(10.6, 2.6, 8.2), 0.17, 0.14, WOOD[2]);
  for (let i = 0; i < 8; i++) {
    const at = (k: number, r: number, d: number) => v(8 + Math.cos((k / 8) * 6.283) * r, 2 + Math.sin((k / 8) * 6.283) * r, 10.6 + d);
    bow.quad(at(i, 0.7, 0), at(i + 1, 0.7, 0), at(i + 1, 1, 1), at(i, 1, 1), () => WOOD[i % 4]);
  }
  // Spilled between the halves: guns, barrels, and a glint of gold.
  const spill = new Facets();
  for (const [x, z, a] of [[0.6, 5.6, 0.5], [2.6, 6.8, 2.1], [-1.5, -5.4, 1.1]]) spar(spill, v(x, 0.35, z), v(x + Math.cos(a) * 1.9, 0.45, z + Math.sin(a) * 1.9), 0.34, 0.22, IRON);
  for (const [x, z] of [[1.2, 3.2], [3.6, 5.2], [-0.2, -4.2], [0.9, -6.3]]) spar(spill, v(x, 0.4, z), v(x + 1, 0.45, z + 0.5), 0.5, 0.5, WOOD[2]);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [i * 2.4, Math.sqrt(i / 26) * 1.5];
    const at = v(0.5 + Math.cos(a) * r, 0.12 + (1.5 - r) * 0.42, 0.6 + Math.sin(a) * r);
    spill.rock(at, 0.17, 0.1, rnd, () => GOLD);
  }

  const parts = [
    { f: stern, roll: 0.24, yaw: 0, pitch: 0.05, y: -0.7, x: 0, z: 0 },
    { f: bow, roll: -0.36, yaw: -0.3, pitch: -0.09, y: -0.8, x: 1.4, z: 1.2 },
    { f: spill, roll: 0, yaw: 0, pitch: 0, y: -0.2, x: 0, z: 0 },
  ].map(({ f, roll, yaw, pitch, y, x, z }) => f.geometry().applyMatrix4(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, 'YXZ')), v(1, 1, 1))));
  const whole = new THREE.BufferGeometry();
  for (const name of ['position', 'color', 'normal']) {
    const all = parts.flatMap((g) => Array.from(g.attributes[name].array));
    whole.setAttribute(name, new THREE.Float32BufferAttribute(all, 3));
  }
  whole.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(whole.attributes.position.count), 1));
  // Three-quarters to the view, so its deck and its broken side both show.
  return whole.rotateY(0.5);
}
