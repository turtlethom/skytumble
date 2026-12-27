import * as THREE from 'three';
import { Facets } from './facets';

/** Coral Cay's big swimmers: a green turtle rowing across the near water, and a manta ray that passes under the board, each now and then. Both face +x. */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const c = (hex: number) => new THREE.Color(hex);
const [SHELL, SCUTE, SEAM, SKIN, PALE, INK, BLUE, WHITE] = [0x7a6436, 0xa88a48, 0x453a22, 0x7d9a5c, 0xe0d8a8, 0x1f3040, 0x33506a, 0xdfe9ec].map(c);

/** For the shader the reef shares: nothing on these sways. */
function still(f: Facets): THREE.BufferGeometry {
  const g = f.geometry();
  return g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
}

export class Turtle {
  readonly group = new THREE.Group();
  private front: THREE.Object3D[] = [];
  private back: THREE.Object3D[] = [];

  constructor(material: THREE.Material) {
    const f = new Facets();
    // The shell: a teardrop dome in scutes, dark seams between them.
    const [ROUND, UP] = [30, 8];
    const dome = (i: number, j: number) => {
      const [a, k] = [(i / ROUND) * Math.PI * 2, j / UP];
      const r = Math.sin(k * Math.PI * 0.5);
      const x = Math.cos(a) * r * (Math.cos(a) < 0 ? 1.75 : 1.4);
      return v(x, Math.cos(k * Math.PI * 0.5) * 0.72, Math.sin(a) * r * 1.22 * (1 - Math.max(0, -x) * 0.16));
    };
    for (let j = 0; j < UP; j++)
      for (let i = 0; i < ROUND; i++) {
        const rim = j >= 6;
        const seam = rim ? i % 3 === 0 : j === 2 || j === 5 ? true : i % 5 === 0 && j > 2;
        f.quad(dome(i, j), dome(i, j + 1), dome(i + 1, j + 1), dome(i + 1, j), () => (seam ? SEAM : rim ? SHELL : SCUTE), seam ? 1 : 0.88 + 0.24 * (((i * 7 + j * 3) % 5) / 5));
      }
    f.rock(v(1.72, 0.12, 0), 0.36, 0.28, () => 0.3, () => SKIN);
    f.rock(v(1.4, 0.05, 0), 0.32, 0.24, () => 0.6, () => PALE);
    f.tri(v(-1.6, 0, 0.12), v(-1.6, 0, -0.12), v(-2.05, -0.02, 0), () => SKIN);
    this.group.add(new THREE.Mesh(still(f), material));
    for (const side of [1, -1]) {
      // Long front flippers swept back, small paddles behind, speckled.
      const flipper = (points: number[][]) => {
        const g = new Facets();
        for (let i = 1; i < points.length / 2; i++) {
          const [a, b, d, e] = [points[i - 1], points[i], points[points.length - i], points[points.length - 1 - i]].map(([x, z]) => v(x, 0, z));
          g.quad(a, b, e, d, () => (i % 2 ? SKIN : PALE), i % 2 ? 1 : 0.8);
        }
        const mesh = new THREE.Mesh(still(g), material);
        const hinge = new THREE.Group();
        hinge.scale.z = side;
        hinge.add(mesh);
        this.group.add(hinge);
        return hinge;
      };
      const front = flipper([[0.3, 0], [0.42, 0.6], [0.2, 1.15], [-0.3, 1.7], [-0.75, 2.05], [-0.8, 2.02], [-0.72, 1.5], [-0.42, 0.9], [-0.22, 0.45], [-0.2, 0]]);
      front.position.set(0.95, 0.02, side * 0.72);
      const back = flipper([[0.2, 0], [0.12, 0.4], [-0.3, 0.75], [-0.6, 0.7], [-0.4, 0.35], [-0.2, 0]]);
      back.position.set(-1.15, 0, side * 0.55);
      this.front.push(front);
      this.back.push(back);
    }
  }

  /** Rowing: the front flippers sweep down and back together, then lift and glide. */
  update(seconds: number): void {
    const beat = (seconds * 0.42) % 1;
    const stroke = beat < 0.45 ? 0.5 - 0.5 * Math.cos((beat / 0.45) * Math.PI) : 0.5 + 0.5 * Math.cos(((beat - 0.45) / 0.55) * Math.PI);
    this.front.forEach((h, i) => h.rotation.set((i ? 1 : -1) * (0.5 - stroke * 0.95), (i ? 1 : -1) * (0.3 - stroke * 0.65), 0));
    this.back.forEach((h, i) => h.rotation.set(0, (i ? -1 : 1) * 0.22 * Math.sin(seconds * 1.7), 0));
  }
}

export class Manta {
  readonly group = new THREE.Group();
  private inner: THREE.Object3D[] = [];
  private outer: THREE.Object3D[] = [];

  constructor(material: THREE.Material) {
    const f = new Facets();
    // The body: a flat spindle, pale shoulder marks, the two horns forward and the whip of a tail.
    const line = [[-1.7, 0.1, 0.1], [-1, 0.5, 0.26], [0, 0.75, 0.42], [0.9, 0.72, 0.4], [1.5, 0.55, 0.22]];
    for (let i = 1; i < line.length; i++)
      for (const s of [-1, 1]) {
        const [[x0, w0, h0], [x1, w1, h1]] = [line[i - 1], line[i]];
        f.quad(v(x0, h0, 0), v(x1, h1, 0), v(x1, 0, s * w1), v(x0, 0, s * w0), () => (i === 3 ? WHITE : INK), i === 3 ? 0.75 : 1);
      }
    for (const s of [-1, 1]) f.quad(v(1.45, 0.1, s * 0.55), v(1.4, 0.1, s * 0.3), v(2.1, 0, s * 0.36), v(2.1, 0, s * 0.5), () => INK);
    f.quad(v(-1.6, 0.05, 0.07), v(-1.6, 0.05, -0.07), v(-4.4, 0, -0.02), v(-4.4, 0, 0.02), () => INK);
    this.group.add(new THREE.Mesh(still(f), material));
    for (const side of [1, -1]) {
      const [near, far] = [new Facets(), new Facets()];
      near.quad(v(1.4, 0, 0), v(0.85, 0, 1.5), v(0.1, 0.02, 1.5), v(0.1, 0.1, 0), () => BLUE);
      near.quad(v(0.1, 0.1, 0), v(0.1, 0.02, 1.5), v(-0.75, 0, 1.5), v(-1.1, 0, 0), () => INK);
      far.quad(v(0.85, 0, 0), v(0.1, 0, 1.3), v(-0.35, 0, 1.3), v(0.1, 0.02, 0), () => BLUE, 0.9);
      far.quad(v(0.1, 0.02, 0), v(-0.35, 0, 1.3), v(-0.65, 0, 1.1), v(-0.75, 0, 0), () => INK);
      far.tri(v(0.1, 0, 1.3), v(-0.95, 0, 2.1), v(-0.5, 0, 1.2), () => BLUE, 0.8);
      const [inner, outer] = [new THREE.Group(), new THREE.Group()];
      inner.scale.z = side;
      inner.position.z = side * 0.6;
      outer.position.z = 1.5;
      outer.add(new THREE.Mesh(still(far), material));
      inner.add(new THREE.Mesh(still(near), material), outer);
      this.group.add(inner);
      this.inner.push(inner);
      this.outer.push(outer);
    }
  }

  /** Slow, deep strokes, the tips following. */
  update(seconds: number): void {
    const [lift, tip] = [0.05 + Math.sin(seconds * 1.7) * 0.26, 0.08 + Math.sin(seconds * 1.7 - 0.9) * 0.26];
    this.inner.forEach((w) => (w.rotation.x = -lift * w.scale.z));
    this.outer.forEach((w) => (w.rotation.x = -tip));
  }
}
