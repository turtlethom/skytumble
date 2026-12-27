import * as THREE from 'three';

// Low-poly shapes with one flat color a facet, for Amethyst Spires' crystals, geodes and animals.
export type Paint = (x: number, y: number, z: number) => THREE.Color;

/** Triangles with one flat color each, gathered into one mesh. */
export class Facets {
  private position: number[] = [];
  private color: number[] = [];
  private shine: number[] = [];
  /** How much of its own light each point gives (0: only what falls on it). Set before drawing the pieces it's for. */
  glow: ((x: number, y: number, z: number) => number) | null = null;

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, paint: Paint, lift = 1): void {
    for (const p of [a, b, c]) {
      this.position.push(p.x, p.y, p.z);
      const k = paint(p.x, p.y, p.z);
      this.color.push(k.r * lift, k.g * lift, k.b * lift);
      this.shine.push(this.glow ? this.glow(p.x, p.y, p.z) : 0);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, lift = 1): void {
    this.tri(a, b, c, paint, lift);
    this.tri(a, c, d, paint, lift);
  }

  /** A six-sided crystal from `foot` along `way`, its point cut a little off center, as quartz grows. */
  shaft(foot: THREE.Vector3, way: THREE.Vector3, length: number, radius: number, paint: Paint, rnd: () => number): THREE.Vector3 {
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
    const at = (r: number, y: number, a: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(turn).add(foot);
    const spin = rnd() * 6.28;
    const point = radius * (1.7 + rnd() * 0.8);
    const tip = at(radius * 0.3, length, rnd() * 6.28);
    const cuts = Array.from({ length: 6 }, () => length - point - rnd() * radius * 0.7);
    for (let i = 0; i < 6; i++) {
      const [a, b] = [spin + (i / 6) * Math.PI * 2, spin + ((i + 1) / 6) * Math.PI * 2];
      const [p, s] = [at(radius, 0, a), at(radius, 0, b)];
      const [t, u] = [at(radius * 0.86, cuts[i], a), at(radius * 0.86, cuts[(i + 1) % 6], b)];
      const lift = 0.86 + rnd() * 0.26;
      this.quad(p, t, u, s, paint, lift);
      this.tri(t, tip, u, paint, lift * 1.1);
    }
    return tip;
  }

  /** A rough boulder. */
  rock(center: THREE.Vector3, sx: number, sy: number, rnd: () => number, paint: Paint): void {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const at = g.getAttribute('position');
    const seed = rnd() * 9;
    const corner = (i: number) => {
      const p = new THREE.Vector3().fromBufferAttribute(at, i);
      const lump = 0.82 + 0.3 * Math.abs(Math.sin(p.x * 9.7 + p.y * 6.1 + p.z * 17.3 + seed));
      return new THREE.Vector3(p.x * sx, p.y * sy, p.z * sx).multiplyScalar(lump).add(center);
    };
    for (let i = 0; i < at.count; i += 3) this.tri(corner(i), corner(i + 1), corner(i + 2), paint, 0.88 + rnd() * 0.24);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    // Only where something glows, so plain shapes still merge with each other.
    if (this.shine.some((v) => v > 0)) g.setAttribute('shine', new THREE.Float32BufferAttribute(this.shine, 1));
    g.computeVertexNormals();
    return g;
  }
}
