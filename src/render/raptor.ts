import * as THREE from 'three';
import { Facets } from './facets';

/**
 * The Hollow Deep's hunter (the user, 2026-12-26: "a mythical bird that takes after a strong, apex bird that has been
 * imbued with wisps"): a great black eagle that goes unseen in the dark but for its eyes. Every so often the wisp-light
 * in it flares, running out along the shafts of its feathers from breast to wingtip, and it gutters out again.
 */

const COAL = new THREE.Color(0x2a353a);
const SLATE = new THREE.Color(0x3d4b50);
const PITCH = new THREE.Color(0x202a2e);
const HORN = new THREE.Color(0x56625f);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { smoothstep } = THREE.MathUtils;

/** The parts that glow: each corner's `reach` is how far the light has to spread to get there (0 the breast, 1 the wingtips), `ember` what never goes out, `force` how strongly it glows. */
class Embers {
  position: number[] = [];
  reach: number[] = [];
  ember: number[] = [];
  force: number[] = [];

  tri(points: THREE.Vector3[], reach: number, ember = 0, force = 1): void {
    for (const p of points) {
      this.position.push(p.x, p.y, p.z);
      this.reach.push(reach);
      this.ember.push(ember);
      this.force.push(force);
    }
  }

  /** A line of light from a to b, `w0` wide narrowing to `w1`. */
  line(a: THREE.Vector3, b: THREE.Vector3, w0: number, w1: number, r0: number, r1: number, force = 1): void {
    const across = v(-(b.z - a.z), 0, b.x - a.x).normalize();
    const N = 3;
    for (let i = 0; i < N; i++) {
      const [k, l] = [i / N, (i + 1) / N];
      const [p, q] = [a.clone().lerp(b, k), a.clone().lerp(b, l)];
      const [s, t] = [across.clone().multiplyScalar((w0 + (w1 - w0) * k) / 2), across.clone().multiplyScalar((w0 + (w1 - w0) * l) / 2)];
      const reach = r0 + ((r1 - r0) * (i + 0.5)) / N;
      this.tri([p.clone().add(s), p.clone().sub(s), q.clone().sub(t)], reach, 0, force);
      this.tri([p.clone().add(s), q.clone().sub(t), q.clone().add(t)], reach, 0, force);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('reach', new THREE.Float32BufferAttribute(this.reach, 1));
    g.setAttribute('force', new THREE.Float32BufferAttribute(this.force, 1));
    g.setAttribute('ember', new THREE.Float32BufferAttribute(this.ember, 1));
    return g;
  }
}

/** A round from rings of [z, radius, height], nose to tail. */
function hull(f: Facets, rings: number[][], flat = 0.86): void {
  const N = 10;
  const at = ([z, r, y]: number[], i: number) => v(Math.cos((i / N) * Math.PI * 2) * r, y + Math.sin((i / N) * Math.PI * 2) * r * flat, z);
  for (let k = 1; k < rings.length; k++)
    for (let i = 0; i < N; i++) {
      const up = Math.sin(((i + 0.5) / N) * Math.PI * 2);
      f.quad(at(rings[k - 1], i), at(rings[k - 1], i + 1), at(rings[k], i + 1), at(rings[k], i), () => ((i + k) % 2 ? COAL : SLATE), 0.6 + 0.3 * (up * 0.5 + 0.5));
    }
}

/** One feather from root to tip: two vanes either side of its shaft, the shaft carrying the light. */
function feather(f: Facets, e: Embers | null, root: THREE.Vector3, tip: THREE.Vector3, width: number, tone: number, r0 = 0, r1 = 1): void {
  const across = v(-(tip.z - root.z), 0, tip.x - root.x).normalize().multiplyScalar(width / 2);
  const [near, far] = [root.clone().lerp(tip, 0.3), root.clone().lerp(tip, 0.8)];
  const side = (p: THREE.Vector3, k: number) => p.clone().addScaledVector(across, k).add(v(0, -0.012, 0));
  for (const [s, paint, lift] of [[1, SLATE, tone], [-1, PITCH, tone * 1.15]] as const) {
    f.quad(root, near, side(near, s), side(root, s * 0.7), () => paint, lift);
    f.quad(near, far, side(far, s * 0.86), side(near, s), () => paint, lift * 0.95);
    f.tri(far, tip, side(far, s * 0.86), () => paint, lift * 0.88);
  }
  const up = v(0, 0.012, 0);
  // The vanes glow softly either side of the shaft, so it lights as a whole wing and not as a comb of lines.
  e?.line(root.clone().addScaledVector(up, 0.5), root.clone().lerp(tip, 0.92).addScaledVector(up, 0.5), width, width * 0.55, r0, r1, 0.2);
  e?.line(root.clone().lerp(tip, 0.22).add(up), root.clone().lerp(tip, 0.97).add(up), width * 0.12, width * 0.05, r0 + (r1 - r0) * 0.22, r1);
}

/** How it holds its wings, `k` through its way across (0 to 1): a few strong strokes, a stoop with the wings swept back, and strokes again out of it. */
export function raptorPose(k: number): { lift: number; tuck: number } {
  const power = 1 - smoothstep(k, 0.2, 0.34) + smoothstep(k, 0.64, 0.76);
  return {
    lift: 0.14 + power * Math.sin(k * Math.PI * 2 * 6) * 0.55,
    tuck: smoothstep(k, 0.24, 0.4) * (1 - smoothstep(k, 0.52, 0.66)),
  };
}

/** The wisp-light in it, `k` through its way across: dark, a flicker, a flare, and guttering out. `at` moves the flare along. */
export function raptorFlare(k: number, at = 0.4): number {
  const t = k - at;
  const catches = 0.35 * smoothstep(t, -0.09, -0.07) * (1 - smoothstep(t, -0.055, -0.03));
  const burns = smoothstep(t, -0.015, 0.03) * (1 - smoothstep(t, 0.17, 0.27)) * (0.86 + 0.14 * Math.sin(t * 95));
  const gasps = 0.4 * smoothstep(t, 0.29, 0.31) * (1 - smoothstep(t, 0.32, 0.36));
  return catches + burns + gasps;
}

const WRIST = 0.98;

export class Raptor {
  readonly group = new THREE.Group();
  private wings: { inner: THREE.Group; outer: THREE.Group; side: number }[] = [];
  private flare = { value: 0 };

  /** `material`: colored by its corners. `screen`: the canvas in pixels, for the light to fade low on it with the rest of the chasm. */
  constructor(material: THREE.Material, screen: { value: THREE.Vector2 } = { value: new THREE.Vector2(1, 1) }) {
    const glow = new THREE.ShaderMaterial({
      uniforms: { uFlare: this.flare, uScreen: screen },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float reach; attribute float ember; attribute float force; varying float vReach; varying float vEmber; varying float vForce;\nvoid main() { vReach = reach; vForce = force; vEmber = ember; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // The light spreads out from the breast as it flares, and draws back in as it dies.
      fragmentShader: `uniform float uFlare; uniform vec2 uScreen; varying float vReach; varying float vEmber; varying float vForce;
void main() {
  float lit = max(vEmber, smoothstep(vReach * 0.8, vReach * 0.8 + 0.25, uFlare) * (1.15 - 0.4 * vReach)) * vForce;
  gl_FragColor = vec4(mix(vec3(0.2, 0.78, 0.66), vec3(0.78, 1.0, 0.95), lit * 0.55) * lit * smoothstep(0.3, 0.6, gl_FragCoord.y / uScreen.y), 1.0);
}`,
    });
    const put = (f: Facets, e: Embers, into: THREE.Object3D) => into.add(new THREE.Mesh(f.geometry(), material), new THREE.Mesh(e.geometry(), glow));

    // Flying toward -z: a deep breast, a thick neck, a broad head.
    const [f, e] = [new Facets(), new Embers()];
    hull(f, [[-0.62, 0.16, 0.05], [-0.42, 0.27, 0.01], [-0.12, 0.34, -0.03], [0.25, 0.27, -0.02], [0.62, 0.13, 0.02], [0.8, 0.05, 0.03]]);
    hull(f, [[-1.04, 0.07, 0.07], [-0.98, 0.15, 0.09], [-0.84, 0.19, 0.1], [-0.66, 0.18, 0.07], [-0.52, 0.2, 0.04]]);
    // The beak: deep, and hooked at the end.
    for (const s of [-1, 1]) {
      const [base, brow, mid, hook, chin] = [v(s * 0.075, 0.03, -1), v(0, 0.16, -1.01), v(0, 0.11, -1.2), v(0, -0.08, -1.27), v(0, -0.01, -1.02)];
      f.tri(brow, mid, base, () => HORN, 1.1);
      f.tri(mid, hook, base, () => HORN, 0.9);
      f.tri(hook, chin, base, () => HORN, 0.65);
      // A heavy brow over an eye that never quite goes out.
      f.quad(v(s * 0.05, 0.22, -1.04), v(s * 0.17, 0.17, -0.98), v(s * 0.19, 0.16, -0.78), v(s * 0.08, 0.25, -0.8), () => PITCH, 1);
      const eye = v(s * 0.155, 0.125, -0.975);
      for (let i = 0; i < 6; i++) {
        const at = (a: number) => eye.clone().add(v(s * 0.02 * Math.sin(a), 0.026 * Math.sin(a), 0.052 * Math.cos(a)));
        e.tri([eye.clone().add(v(s * 0.018, 0.012, 0)), at((i / 6) * Math.PI * 2), at(((i + 1) / 6) * Math.PI * 2)], 0.05, 0.75);
      }
      // Feet drawn up beneath, the talons curled.
      for (let c = 0; c < 3; c++) {
        const x = s * (0.09 + c * 0.045);
        f.tri(v(x, -0.27, 0.12), v(x + 0.03, -0.27, 0.16), v(x + 0.01, -0.4, -0.02 - c * 0.02), () => HORN, 0.9);
      }
    }
    // Its crest, laid back along the neck.
    for (let i = -2; i <= 2; i++) feather(f, e, v(i * 0.05, 0.24 - Math.abs(i) * 0.02, -0.82), v(i * 0.15, 0.36 - Math.abs(i) * 0.06, -0.3 + Math.abs(i) * -0.07), 0.085, 1, 0.1, 0.35);
    // The back's mantle, and the breast's own light between its feathers.
    for (let row = 0; row < 4; row++)
      for (let i = -2; i <= 2; i++) {
        const [z, x] = [-0.42 + row * 0.24, i * (0.1 - row * 0.012)];
        const y = 0.27 - Math.abs(i) * 0.05 - row * 0.03;
        feather(f, row < 3 ? e : null, v(x, y, z), v(x * 1.15, y - 0.03, z + 0.34), 0.13, 0.95 + ((i + row) & 1) * 0.15, 0, 0.12 + row * 0.08);
      }
    // The tail: a long wedge.
    for (let i = -3; i <= 3; i++) feather(f, e, v(i * 0.035, 0.03 - Math.abs(i) * 0.006, 0.58), v(i * 0.17, 0, 1.62 - Math.abs(i) * 0.12), 0.19, i % 2 ? 1 : 0.85, 0.35, 0.8);
    put(f, e, this.group);

    for (const side of [1, -1]) {
      // The arm: long flight feathers behind, three rows of coverts laid over their roots.
      const [arm, armGlow] = [new Facets(), new Embers()];
      const front = (x: number) => -0.34 - Math.sin((x / WRIST) * 1.3) * 0.16;
      for (let i = 0; i < 8; i++) {
        const x = 0.02 + (i / 7) * WRIST;
        feather(arm, armGlow, v(x, 0.02, front(x) + 0.14), v(x + 0.06 + (i / 7) ** 2 * 0.42, -0.03, 0.62 - (i / 7) ** 2 * 0.1), 0.27, i % 2 ? 1 : 0.92, 0.15 + x * 0.25, 0.4 + x * 0.25);
      }
      for (const [row, count, length] of [[0, 8, 0.5], [1, 9, 0.34], [2, 10, 0.2]])
        for (let i = 0; i < count; i++) {
          const x = 0.01 + (i / (count - 1)) * (WRIST + 0.08);
          feather(arm, null, v(x, 0.045 + row * 0.022, front(x)), v(x + 0.04 + (i / (count - 1)) ** 2 * 0.2, 0.035 + row * 0.018, front(x) + length), 0.19, 0.9 + ((i + row) & 1) * 0.2);
        }
      arm.quad(v(0, 0.02, front(0)), v(WRIST, 0.02, front(WRIST)), v(WRIST, 0.1, front(WRIST) + 0.09), v(0, 0.11, front(0) + 0.09), () => SLATE, 1.1);
      // The hand: seven great feathers spread like fingers.
      const [hand, handGlow] = [new Facets(), new Embers()];
      const wrist = front(WRIST);
      for (let i = 0; i < 7; i++) {
        const a = 0.2 - i * 0.235;
        const length = [1.28, 1.42, 1.46, 1.38, 1.22, 1.06, 0.94][i];
        const root = v(0.03 + 0.012 * i, 0.03 - i * 0.004, wrist + 0.06 + i * 0.07);
        feather(hand, handGlow, root, v(root.x + Math.cos(a) * length, 0.09 - i * 0.02, root.z - Math.sin(a) * length), 0.23, i % 2 ? 1 : 0.92, 0.5, 1);
      }
      for (let i = 0; i < 6; i++) {
        const a = 0.2 - i * 0.27;
        const root = v(-0.1, 0.075, wrist + 0.05 + i * 0.05);
        feather(hand, null, root, v(root.x + Math.cos(a) * 0.68, 0.075, root.z - Math.sin(a) * 0.68), 0.27, 0.95 + (i & 1) * 0.2);
      }
      const [inner, outer] = [new THREE.Group(), new THREE.Group()];
      inner.position.set(side * 0.16, 0.12, -0.02);
      inner.scale.x = side;
      outer.position.x = WRIST;
      put(arm, armGlow, inner);
      put(hand, handGlow, outer);
      inner.add(outer);
      this.group.add(inner);
      this.wings.push({ inner, outer, side });
    }
  }

  /** `k` through its way across, and how bright the light in it burns. */
  update(k: number, flare: number): void {
    this.flare.value = flare;
    const { lift, tuck } = raptorPose(k);
    // The hands trail behind the stroke; in the stoop the arms draw in and the hands sweep back.
    const trail = raptorPose(Math.max(0, k - 0.03)).lift - 0.14;
    for (const { inner, outer, side } of this.wings) {
      inner.rotation.set(0, side * tuck * 0.32, lift * side);
      outer.rotation.set(0, -tuck * 1.05, trail * 0.75 + 0.08);
    }
  }
}
