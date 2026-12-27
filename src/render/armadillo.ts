import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Facets, Paint } from './facets';
import { NOTCH, SHORE } from './geodeisle';
import { seeded } from './scenery';
import { skin, type Lump } from './skin';

type P3 = [number, number, number];
/**
 * Amethyst Spires' armadillo (2026-12-27, the user's idea, in place of the fox): a three-banded armadillo whose shell is
 * amethyst. It drinks and noses about on the geode island's shore, and now and then rolls up into a crystal ball, rolls
 * round the pool and opens again. The shell is seven bands that slide under each other: spread, they close into a ball.
 * Built a unit or so long, looking along +x, its feet at y = 0.
 */
const [SKIN, SKIN_DARK, PALE, CLAW, EYE] = [0xe0a58c, 0xb87868, 0xf6d6c0, 0x6a4454, 0x20142c].map((c) => new THREE.Color(c));
const [DEEP, BODY, LIT, EDGE] = [0xd0489c, 0xf070b8, 0xff9ccc, 0xfff0f8].map((c) => new THREE.Color(c));
const BANDS = 7;
/** The ball's radius, and the middle's height standing. */
const R = 0.5;
const HUB = 0.52;
/** One round: it stands, rolls over to the other place, stands there, and rolls back. */
const ROUND = 40;
/** The two places on the shore, as angles round it, and how far out. */
const [HERE, THERE] = [NOTCH + 0.62, NOTCH + 1.85];
const OUT = 0.585;
const SIZE = 0.255;
const { smoothstep, lerp } = THREE.MathUtils;
const both = (make: (z: number) => Lump): Lump[] => [make(-1), make(1)];

function dress(g: THREE.BufferGeometry, paint: (p: THREE.Vector3) => THREE.Color): THREE.BufferGeometry {
  const plain = g.index ? g.toNonIndexed() : g;
  const at = plain.attributes.position;
  const p = new THREE.Vector3();
  const color = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) paint(p.fromBufferAttribute(at, i)).toArray(color, i * 3);
  plain.setAttribute('color', new THREE.BufferAttribute(color, 3));
  plain.deleteAttribute('uv');
  return plain;
}
const mixed = new THREE.Color();
const ball = (at: P3, size: P3, color: THREE.Color) => dress(new THREE.SphereGeometry(1, 12, 10).scale(...size).translate(...at), () => color);

/** One band of the shell, a slice of the ball over the top from side to side: rows of cut plates, a pale edge, points along its ridge. */
function bandGeometry(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(77);
  const [HALF, SIDE] = [(27.5 * Math.PI) / 180, 9];
  const at = (u: number, v: number, r = R) => {
    // Its pole-to-pole way runs side to side (z), a little flattened there, so the ball is a touch wide.
    const [a, s] = [Math.PI / 2 - u * HALF, v * Math.PI];
    return new THREE.Vector3(Math.cos(a) * Math.sin(s) * r, Math.sin(a) * Math.sin(s) * r, Math.cos(s) * r * 1.04);
  };
  const US = [-1, -0.62, 1];
  f.glow = () => 0.16;
  for (let j = 0; j < SIDE; j++) {
    const [v0, v1] = [j / SIDE, (j + 1) / SIDE];
    for (let k = 0; k < 2; k++) {
      const tone = k === 0 ? EDGE : [BODY, LIT, BODY, DEEP][(j + Math.floor(rnd() * 2)) % 4];
      const color = tone.clone();
      const paint: Paint = () => color;
      const [a, b, c, d] = [at(US[k], v0), at(US[k], v1), at(US[k + 1], v1), at(US[k + 1], v0)];
      if (k === 0) f.quad(a, d, c, b, paint);
      else {
        // Each plate is cut like a stone, up to a low peak.
        const peak = at((US[k] + US[k + 1]) / 2, (v0 + v1) / 2, R * 1.018);
        [[a, d], [d, c], [c, b], [b, a]].forEach(([p, q], n) => f.tri(p, q, peak, paint, [1.2, 1.05, 0.82, 0.95][n]));
      }
    }
  }
  const point: Paint = (x, y) => mixed.lerpColors(BODY, EDGE, THREE.MathUtils.clamp((Math.hypot(x, y) - R) * 9, 0, 1));
  for (const [v, long] of [[0.5, 0.1], [0.34, 0.07], [0.66, 0.07]]) {
    const foot = at(0.25, v, R * 0.98);
    f.shaft(foot, foot.clone().setX(foot.x + 0.12).normalize(), long, 0.036, point, rnd);
  }
  return f.geometry();
}

const HEAD: Lump[] = [
  { at: [0.05, 0, 0], size: [0.19, 0.16, 0.15], k: 0.05 },
  // A long snout, tipped with its nose.
  { from: [0.14, -0.02, 0], to: [0.44, -0.1, 0], thick: [0.115, 0.05], k: 0.1 },
  { from: [0, -0.02, 0], to: [-0.3, -0.03, 0], thick: [0.13, 0.17], k: 0.08 },
];
const LEGS: [number, number][] = [[0.34, 0.2], [0.34, -0.2], [-0.36, 0.22], [-0.36, -0.22]];

function headGeometry(): THREE.BufferGeometry {
  const face = dress(skin(HEAD, 0.034), (p) => mixed.lerpColors(PALE, SKIN, smoothstep(p.y + p.x * 0.25, -0.09, 0.0)));
  const ear = (s: number) => {
    const place = (g: THREE.BufferGeometry) => g.rotateX(s * 0.28).rotateZ(0.22).translate(-0.06, 0.24, s * 0.1);
    return [place(ball([0, 0, 0], [0.035, 0.13, 0.062], SKIN_DARK)), place(ball([0.022, -0.005, 0], [0.024, 0.1, 0.042], PALE))];
  };
  const eyes = [-1, 1].flatMap((s) => [ball([0.155, 0.045, s * 0.115], [0.034, 0.038, 0.028], EYE), ball([0.172, 0.06, s * 0.133], [0.011, 0.012, 0.01], new THREE.Color(0xffffff))]);
  // The small shield on its brow, of the shell's own crystal.
  const f = new Facets();
  const [top, rim] = [new THREE.Vector3(0.08, 0.19, 0), Array.from({ length: 7 }, (_, i) => new THREE.Vector3(0.07 + Math.cos((i / 7) * 6.283) * 0.15, 0.135 - Math.cos((i / 7) * 6.283) * 0.02, Math.sin((i / 7) * 6.283) * 0.115))];
  rim.forEach((p, i) => f.tri(rim[(i + 1) % 7], p, top, () => [BODY, LIT, DEEP][i % 3]));
  return mergeGeometries([face, ball([0.485, -0.105, 0], [0.032, 0.03, 0.036], CLAW), ...[-1, 1].flatMap(ear), ...eyes, f.geometry()])!;
}

function tailGeometry(): THREE.BufferGeometry {
  // Ringed with crystal, thinning to a point, held out behind and down.
  const f = new Facets();
  const N = 7;
  const mid = (t: number) => new THREE.Vector3(-t * 0.5, -0.2 * t ** 1.4, 0);
  const ring = (t: number, k: number) => {
    const [a, r] = [(k / 7) * Math.PI * 2, lerp(0.11, 0.018, t)];
    return mid(t).add(new THREE.Vector3(0, Math.cos(a) * r, Math.sin(a) * r));
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < 7; k++) f.quad(ring(i / N, k), ring((i + 1) / N, k), ring((i + 1) / N, k + 1), ring(i / N, k + 1), () => (i % 2 ? SKIN : BODY), 0.9 + 0.2 * ((k * 3) % 4) / 4);
  return f.geometry();
}

function legsGeometry(): THREE.BufferGeometry {
  return mergeGeometries(
    LEGS.flatMap(([x, z]) => [
      dress(skin([{ from: [x, 0.3, z], to: [x + 0.02, 0.07, z * 1.12], thick: [0.12, 0.085], k: 0.05 }, { from: [x + 0.02, 0.05, z * 1.12], to: [x + 0.11, 0.045, z * 1.14], thick: [0.07, 0.05], k: 0.05 }], 0.045), (p) => mixed.lerpColors(SKIN_DARK, SKIN, smoothstep(p.y, 0.05, 0.25))),
      ...[-1, 0, 1].map((n) => dress(new THREE.ConeGeometry(0.02, 0.085, 5).rotateZ(-Math.PI / 2 - 0.25).translate(x + 0.18, 0.032, z * 1.14 + n * 0.038), () => CLAW)),
    ]),
  )!;
}

export class Armadillo {
  readonly group = new THREE.Group();
  /** The ball turns as it rolls, and all that's on it goes round with it. */
  private turning = new THREE.Group();
  private shell: THREE.InstancedMesh;
  private belly: THREE.Mesh;
  private head: THREE.Mesh;
  private tail: THREE.Mesh;
  private legs: THREE.Mesh;

  constructor() {
    const soft = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc07060, emissiveIntensity: 0.16 });
    const crystal = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70, specular: 0xffe0f4, emissive: 0xc03c90, emissiveIntensity: 0.22, side: THREE.DoubleSide });
    this.shell = new THREE.InstancedMesh(bandGeometry(), crystal, BANDS);
    this.shell.frustumCulled = false;
    const lumps: Lump[] = [{ at: [0, 0, 0], size: [0.44, 0.33, 0.4], k: 0.1 }, ...both((z) => ({ at: [0.3, -0.05, z * 0.1], size: [0.18, 0.2, 0.2], k: 0.1 }) as Lump)];
    this.belly = new THREE.Mesh(dress(skin(lumps, 0.07), (p) => mixed.lerpColors(PALE, SKIN, smoothstep(p.y, -0.25, 0))), soft);
    this.head = new THREE.Mesh(headGeometry(), soft);
    this.tail = new THREE.Mesh(tailGeometry(), soft);
    this.legs = new THREE.Mesh(legsGeometry(), soft);
    this.turning.add(this.shell, this.belly, this.head, this.tail);
    this.group.add(this.turning, this.legs);
    this.group.scale.setScalar(SIZE);
    this.update(0);
  }

  update(seconds: number): void {
    const half = ROUND / 2;
    const [t, going] = [seconds % half, Math.floor(seconds / half) % 2 === 0];
    // Stand for eleven seconds, shut, roll across, open.
    const shut = smoothstep(t, 11, 12) * (1 - smoothstep(t, 16.2, 17.4));
    const u = THREE.MathUtils.clamp((t - 12.2) / 3.8, 0, 1);
    const gone = u * u * (3 - 2 * u);
    const [from, to] = going ? [HERE, THERE] : [THERE, HERE];
    const a = lerp(from, to, gone);
    this.group.position.set(Math.cos(a) * OUT, SHORE, Math.sin(a) * OUT);
    // It faces the way it goes, then, open again, looks round to the way back.
    const facing = (dir: number) => -(a + (dir * Math.PI) / 2);
    const about = going ? 1 : -1;
    this.group.rotation.y = facing(about) + Math.PI * smoothstep(t, 18, 19.6);

    const breath = Math.sin(seconds * 2.1) * 0.012 * (1 - shut);
    const [long, high] = [lerp(1.26, 1, shut), lerp(0.94, 1, shut) + breath];
    this.turning.scale.set(long, high, 1);
    this.turning.position.y = lerp(HUB, R * 1.04, shut);
    // Rolled as far as it has gone.
    this.turning.rotation.z = (-Math.abs(to - from) * OUT * gone) / (SIZE * R);
    // Rounded to whole turns, so it opens the right way up.
    const turns = Math.round((Math.abs(to - from) * OUT) / (SIZE * R) / (Math.PI * 2));
    this.turning.rotation.z = -turns * Math.PI * 2 * gone;
    for (let i = 0; i < BANDS; i++) {
      const k = i - (BANDS - 1) / 2;
      const turn = -lerp(k * 20.5, k * (360 / BANDS), shut) * (Math.PI / 180);
      m.makeRotationZ(turn).scale(v.setScalar(1 + i * lerp(0.026, 0.002, shut)));
      this.shell.setMatrixAt(i, m);
    }
    this.shell.instanceMatrix.needsUpdate = true;
    this.belly.scale.setScalar(lerp(1, 0.85, shut));

    // Nose down to the water, up to look about, down again.
    const down = smoothstep(t, 1.5, 2.3) * (1 - smoothstep(t, 5, 5.8)) + smoothstep(t, 7.6, 8.2) * (1 - smoothstep(t, 9.8, 10.6));
    const sip = down * Math.sin(seconds * 7) * 0.05;
    this.head.position.set(lerp(0.52, 0.05, shut), lerp(-0.02 - down * 0.1, 0, shut), 0);
    this.head.rotation.set(0, (1 - down) * (1 - shut) * Math.sin(seconds * 0.9) * 0.45, lerp(0.1 - down * 0.62 + sip, -1.4, shut), 'YZX');
    this.head.scale.set(lerp(1 / 1.26, 0.6, shut), lerp(1, 0.6, shut), lerp(1, 0.6, shut));
    this.tail.position.set(lerp(-0.42, 0, shut), lerp(-0.08, 0, shut), 0);
    this.tail.rotation.y = Math.sin(seconds * 1.3) * 0.12 * (1 - shut);
    this.tail.scale.setScalar(lerp(1, 0.4, shut));
    this.head.visible = this.tail.visible = shut < 0.97;
    this.legs.scale.set(1, lerp(1, 0.15, shut), lerp(1, 0.7, shut));
    this.legs.position.y = lerp(0, 0.25, shut);
    this.legs.visible = shut < 0.9;
  }
}
const [m, v] = [new THREE.Matrix4(), new THREE.Vector3()];
