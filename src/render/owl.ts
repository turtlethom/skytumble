import * as THREE from 'three';
import { Facets } from './facets';

/** The Hollow Deep's barn owl: pale, heart-faced, crossing the chasm on long quiet glides with a few slow beats between. */

const WHITE = new THREE.Color(0xc6d3cc);
const TAN = new THREE.Color(0x8f8670);
const GREY = new THREE.Color(0x73766f);
const EYE = new THREE.Color(0x10130f);
const BEAK = new THREE.Color(0xb3a58e);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A round, from rings of [z, radius, height]: nose to tail along z. */
function hull(f: Facets, rings: number[][], paint: (y: number, z: number) => THREE.Color): void {
  const N = 10;
  const at = ([z, r, y]: number[], i: number) => v(Math.cos((i / N) * Math.PI * 2) * r, y + Math.sin((i / N) * Math.PI * 2) * r * 0.92, z);
  for (let k = 1; k < rings.length; k++) {
    for (let i = 0; i < N; i++) {
      const up = Math.sin(((i + 0.5) / N) * Math.PI * 2);
      f.quad(at(rings[k - 1], i), at(rings[k - 1], i + 1), at(rings[k], i + 1), at(rings[k], i), () => paint(up, rings[k][0]), 0.72 + 0.28 * (up * 0.5 + 0.5));
    }
  }
}

/** Wing feathers from x0 to x1 out along +x, the front edge toward -z: tan above, each feather's tip its own. */
function wing(f: Facets, x0: number, x1: number, chord: (x: number) => [number, number], feathers: number): void {
  for (let i = 0; i < feathers; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / feathers, x0 + ((x1 - x0) * (i + 1)) / feathers];
    const [[f0, t0], [f1, t1]] = [chord(a), chord(b)];
    const [m0, m1] = [f0 + (t0 - f0) * 0.45, f1 + (t1 - f1) * 0.45];
    const tone = i % 2 ? 1 : 0.88;
    f.quad(v(a, 0.05, f0), v(a, 0.07, m0), v(b, 0.07, m1), v(b, 0.05, f1), () => TAN, tone);
    f.quad(v(a, 0.07, m0), v(a, 0, t0 - 0.03), v(b, 0, t1 + 0.02), v(b, 0.07, m1), () => WHITE, tone * 0.95);
    // Bars across the feathers.
    const bar = (k: number) => f.quad(v(a, 0.075, m0 + (t0 - m0) * k), v(a, 0.07, m0 + (t0 - m0) * (k + 0.14)), v(b, 0.07, m1 + (t1 - m1) * (k + 0.14)), v(b, 0.075, m1 + (t1 - m1) * k), () => GREY, 0.95);
    bar(0.3);
    bar(0.66);
  }
}

/** Wing beats over time: mostly gliding, wings a little raised, with a few slow strokes every so often. */
export function owlWings(seconds: number): number {
  const t = seconds % 6;
  const beating = THREE.MathUtils.smoothstep(t, 0, 0.5) * (1 - THREE.MathUtils.smoothstep(t, 2.4, 3));
  return 0.14 + beating * Math.sin(t * 7.2) * 0.62;
}

export class Owl {
  readonly group = new THREE.Group();
  private wings: { inner: THREE.Group; outer: THREE.Mesh; side: number }[] = [];
  /** `material`: colored by its corners; the scenery's fades with the screen. */
  constructor(material: THREE.Material) {
    const f = new Facets();
    // Flying toward -z.
    hull(f, [[-0.5, 0.12, 0.02], [-0.36, 0.27, 0.01], [-0.05, 0.32, -0.02], [0.35, 0.24, -0.02], [0.72, 0.1, 0.01]], (up) => (up > 0.25 ? TAN : WHITE));
    // The head, flat in front: a white heart in a tan rim, dark eyes, a pale beak.
    hull(f, [[-0.84, 0.2, 0.08], [-0.78, 0.27, 0.08], [-0.6, 0.27, 0.08], [-0.42, 0.18, 0.05]], (up) => (up > -0.2 ? TAN : WHITE));
    const heart: number[][] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      heart.push([Math.sin(a) ** 3 * 0.235, 0.09 + (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.0145]);
    }
    heart.forEach(([x, y], i) => {
      const [x1, y1] = heart[(i + 1) % 20];
      f.tri(v(0, 0.08, -0.93), v(x, y, -0.86), v(x1, y1, -0.86), () => WHITE, 1.05);
    });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const [a, b] = [(i / 8) * 6.2832, ((i + 1) / 8) * 6.2832];
        f.tri(v(s * 0.095, 0.12, -0.945), v(s * 0.095 + Math.cos(a) * 0.043, 0.12 + Math.sin(a) * 0.05, -0.925), v(s * 0.095 + Math.cos(b) * 0.043, 0.12 + Math.sin(b) * 0.05, -0.925), () => EYE);
      }
    }
    f.tri(v(-0.025, 0.08, -0.94), v(0.025, 0.08, -0.94), v(0, -0.03, -0.98), () => BEAK);
    // The tail, a short fan.
    for (let i = -2; i <= 2; i++) f.quad(v(i * 0.05 - 0.03, 0.02, 0.6), v(i * 0.05 + 0.03, 0.02, 0.6), v(i * 0.1 + 0.055, 0, 1.08 - Math.abs(i) * 0.04), v(i * 0.1 - 0.055, 0, 1.08 - Math.abs(i) * 0.04), () => (i % 2 ? WHITE : TAN), 0.92);
    this.group.add(new THREE.Mesh(f.geometry(), material));
    for (const side of [1, -1]) {
      const [near, far] = [new Facets(), new Facets()];
      wing(near, 0, 0.95, (x) => [-0.3 - x * 0.12, 0.38 - x * 0.02], 6);
      wing(far, 0, 1.25, (x) => [-0.41 + x * x * 0.3, 0.36 - x * 0.12 - x ** 4 * 0.03], 8);
      const inner = new THREE.Group();
      inner.position.set(side * 0.2, 0.1, -0.02);
      inner.scale.x = side;
      const outer = new THREE.Mesh(far.geometry(), material);
      outer.position.x = 0.95;
      inner.add(new THREE.Mesh(near.geometry(), material), outer);
      this.group.add(inner);
      this.wings.push({ inner, outer, side });
    }
  }

  update(seconds: number): void {
    const lift = owlWings(seconds);
    // The tips trail behind the stroke.
    const tip = owlWings(seconds - 0.13) - 0.14;
    for (const { inner, outer, side } of this.wings) {
      inner.rotation.z = lift * side;
      outer.rotation.z = tip * 0.8 - 0.06;
    }
  }
}
