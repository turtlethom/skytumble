import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { skin, skinAt, type Lump } from './skin';

type P3 = [number, number, number];
const smooth = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};

/** Seconds between the cat's stretches, when in that time one starts, and how long it lasts. */
const [STRETCH_EVERY, STRETCH_AT, STRETCH] = [44, 12, 4.6];
/** The same for washing its face: every other round, well clear of the stretch. */
const [WASH_EVERY, WASH_AT, WASH] = [88, 25, 9.5];

/** How far into a stretch the cat is, 0 (curled up) to 1 (all the way out): slowly out, held, and back. */
export function stretchAt(seconds: number): number {
  const t = ((seconds % STRETCH_EVERY) - STRETCH_AT) / STRETCH;
  if (t <= 0 || t >= 1) return 0;
  return smooth(Math.min(1, t / 0.35, (1 - t) / 0.3));
}

/**
 * Washing its face: how far the paw is up (0 to 1), whether it's at the mouth (0) or the cheek (1), each lick
 * (0 to 1), and how far down the face the paw has wiped (0 by the ear, 1 by the mouth). Four licks, then three wipes.
 */
export function washAt(seconds: number): { up: number; cheek: number; lick: number; wipe: number } {
  const t = (seconds % WASH_EVERY) - WASH_AT;
  if (t <= 0 || t >= WASH) return { up: 0, cheek: 0, lick: 0, wipe: 0 };
  const up = smooth(Math.min(1, t / 1.1, (WASH - t) / 1.2));
  const cheek = smooth(Math.min(1, (t - 4) / 0.6, (WASH - 0.5 - t) / 0.9));
  const lick = t > 1.2 && t < 4 ? Math.sin(((t - 1.2) / 0.7) * Math.PI) ** 2 : 0;
  const wipe = t > 4.6 && t < 8.2 ? Math.sin(((t - 4.6) / 1.2) * Math.PI) ** 2 : 0;
  return { up, cheek, lick, wipe };
}

/** Its coat. The ginger is a brown one, well away from the orange paint. */
export const COAT = { white: 0xf0e9dc, ginger: 0xb97a48, black: 0x2a2625, pink: 0xd99a94, eye: 0xbfd64e, dark: 0x0c0c0c };

/** A patch's edge: inside a ball at `c` of radius `r`, its outline wandering a little (positive inside). */
const patch = ([x, y, z]: P3, c: P3, r: number, seed: number) =>
  r - Math.hypot(x - c[0], y - c[1], z - c[2]) + 0.1 * Math.sin(x * 3.1 + seed) + 0.08 * Math.sin(z * 4.3 + seed * 2) + 0.05 * Math.sin((x + y) * 6 + seed);

/** Where the ginger and the black lie on the body, as distances inside a patch's edge. */
const bodyCoat = (p: P3): [number, number] => [
  Math.max(patch(p, [0.75, 2.0, -0.75], 0.98, 1), patch(p, [-1.5, 1.0, 1.5], 0.95, 4)),
  // The rump's black runs down into the tail.
  Math.max(patch(p, [-1.55, 2.1, -0.65], 1.25, 2), patch(p, [-2.1, 1.0, -0.85], 0.72, 3), patch(p, [0.35, 1.75, 1.15], 0.72, 5)),
];

/** The face is halved: ginger on its right, black on its left, a white blaze between that opens over the muzzle and chin. */
const headCoat = ([x, y, z]: P3): [number, number] => {
  const front = smooth((x + 0.1) / 0.5);
  const blaze = front * (0.06 + 0.07 * smooth((0.75 - y) / 0.6)) + 0.6 * front * smooth((0.02 - y) / 0.4) + 0.03 * Math.sin(y * 7);
  const low = y + 0.42 + 0.06 * Math.sin(x * 5);
  return [Math.min(z - blaze, low), Math.min(-z - blaze, low)];
};

/** Give a shape what the fur's shader reads: its plain color, and how far inside the ginger and the black each point is. */
function dress(geom: THREE.BufferGeometry, color: number, coat: (p: P3, k: number) => [number, number] = () => [-1, -1]): THREE.BufferGeometry {
  const pos = geom.attributes.position;
  const c = new THREE.Color(color);
  const tint: number[] = [];
  const fur: number[] = [];
  for (let k = 0; k < pos.count; k++) {
    tint.push(c.r, c.g, c.b);
    fur.push(...coat([pos.getX(k), pos.getY(k), pos.getZ(k)], k));
  }
  geom.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  geom.setAttribute('fur', new THREE.Float32BufferAttribute(fur, 2));
  geom.deleteAttribute('uv');
  return geom;
}

/** Matte fur, its patches cut clean at any size: the edge is worked out per pixel, so nothing is raised or blurred. */
function furMaterial(): THREE.Material {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGinger = { value: new THREE.Color(COAT.ginger) };
    shader.uniforms.uBlack = { value: new THREE.Color(COAT.black) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fur;\nvarying vec2 vFur;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFur = fur;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFur;\nuniform vec3 uGinger;\nuniform vec3 uBlack;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 inFur = clamp(vFur / max(fwidth(vFur), vec2(1e-4)) + 0.5, 0.0, 1.0);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, uGinger, inFur.x), uBlack, inFur.y);`,
      );
  };
  mat.customProgramCacheKey = () => 'calico';
  return mat;
}

const both = (make: (z: number) => Lump): Lump[] => [make(-1), make(1)];
const BODY: Lump[] = [
  { at: [-1.1, 1.22, 0], size: [1.4, 1.2, 1.18], k: 0.1 },
  { at: [0.55, 1.12, 0], size: [1.6, 1.02, 1.0], k: 0.5 },
  { at: [1.6, 1.05, 0], size: [0.66, 0.88, 0.74], k: 0.35 },
  { from: [1.3, 1.45, 0], to: [2.05, 2.15, 0], thick: [0.8, 0.66], k: 0.4 },
  // Shoulders, haunches, and the hind feet out from under them.
  ...both((z) => ({ at: [1.0, 0.95, z * 0.68], size: [0.62, 0.82, 0.46], k: 0.16 })),
  ...both((z) => ({ at: [-1.05, 0.86, z * 0.93], size: [0.98, 0.84, 0.52], k: 0.12 })),
  ...both((z) => ({ at: [-0.22, 0.22, z * 1.12], size: [0.62, 0.23, 0.29], k: 0.1 })),
  // The tail's root, on the side of the rump the board sees, so the tail visibly grows out of it.
  { from: [-1.6, 1.15, -0.5], to: [-2.12, 0.76, -1.0], thick: [0.55, 0.33], k: 0.4 },
];
const HEAD: Lump[] = [
  { at: [0, 0, 0], size: [0.92, 0.85, 0.99], k: 0.1 },
  ...both((z) => ({ at: [0.3, -0.3, z * 0.46], size: [0.55, 0.45, 0.5], k: 0.25 })),
  { at: [0.7, -0.08, 0], size: [0.32, 0.3, 0.26], k: 0.3 },
  { at: [0.7, -0.5, 0], size: [0.24, 0.17, 0.24], k: 0.12 },
  ...both((z) => ({ at: [0.8, -0.32, z * 0.18], size: [0.28, 0.21, 0.25], k: 0.07 })),
];

const ball = new THREE.SphereGeometry(1, 20, 14);
const bead = (color: number, at: P3, size: P3, turn = 0) => dress(ball.clone().scale(...size).rotateY(turn).translate(...at), color);

/** The parts that never change shape, made once. */
let shapes: { body: THREE.BufferGeometry; head: THREE.BufferGeometry; lids: THREE.BufferGeometry; eyes: THREE.BufferGeometry; ears: THREE.BufferGeometry[] } | null = null;
function catShapes() {
  if (shapes) return shapes;
  const body = dress(skin(BODY, 0.14), COAT.white, bodyCoat);
  const face = dress(skin(HEAD, 0.095), COAT.white, headCoat);
  const nose = bead(COAT.pink, [1.07, -0.16, 0], [0.08, 0.065, 0.11]);
  const head = mergeGeometries([face, nose])!;
  const lids = mergeGeometries([-1, 1].map((z) => bead(COAT.dark, [0.785, 0, z * 0.38], [0.13, 0.215, 0.245], -z * 0.35)))!;
  const eyes = mergeGeometries(
    [-1, 1].flatMap((z) => [
      bead(COAT.eye, [0.825, 0, z * 0.38], [0.13, 0.182, 0.212], -z * 0.35),
      bead(COAT.dark, [0.935, 0, z * 0.4], [0.04, 0.14, 0.055]),
      bead(0xffffff, [0.955, 0.06, z * 0.35], [0.025, 0.028, 0.028]),
    ]),
  )!;
  const ears = [-1, 1].map((z) => {
    const outer = dress(new THREE.ConeGeometry(0.47, 0.9, 20).scale(0.6, 1, 1), z < 0 ? COAT.black : COAT.ginger);
    const inner = dress(new THREE.ConeGeometry(0.31, 0.62, 20).scale(0.35, 1, 1).translate(0.14, -0.08, 0), COAT.pink);
    return mergeGeometries([outer, inner])!;
  });
  return (shapes = { body, head, lids, eyes, ears });
}

/** A soft limb swept along a curve, bent afresh whenever `bend` is called: the tail and the forelegs. */
class Limb {
  readonly mesh: THREE.Mesh;
  /** Per point: how far along the limb, and its place round the middle, side to side and up. */
  private along: number[] = [];
  private round: [number, number][] = [];

  constructor(mat: THREE.Material, private rings: number, private sides: number, size: (t: number, turn: number) => [number, number], coat: (t: number, turn: number) => [number, number]) {
    const index: number[] = [];
    const coats: [number, number][] = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < sides; j++) {
      // Rings crowd toward the far end, so it closes round.
      const t = 1 - (1 - i / rings) ** 1.7;
      const turn = (j / sides) * Math.PI * 2;
      const [wide, tall] = size(t, turn);
      this.along.push(t);
      this.round.push([Math.cos(turn) * wide, Math.sin(turn) * tall]);
      coats.push(coat(t, turn));
      if (i === rings) continue;
      const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)];
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(this.along.length * 3), 3));
    geom.setIndex(index);
    this.mesh = new THREE.Mesh(dress(geom, COAT.white, (_, k) => coats[k]), mat);
  }

  bend(curve: THREE.Curve<THREE.Vector3>): void {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const [at, way, side, up] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let i = 0; i <= this.rings; i++) {
      const t = this.along[i * this.sides];
      curve.getPoint(t, at);
      curve.getTangent(t, way);
      // Side to side stays level, whichever way the limb runs.
      side.set(-way.z, 0, way.x);
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
      side.normalize();
      up.crossVectors(side, way).normalize();
      for (let j = 0; j < this.sides; j++) {
        const k = i * this.sides + j;
        const [w, h] = this.round[k];
        pos.setXYZ(k, at.x + side.x * w + up.x * h, at.y + side.y * w + up.y * h, at.z + side.z * w + up.z * h);
      }
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** A foreleg's thickness: down to the wrist, out again into a paw with three toes, and closed at the tip. */
const legSize = (t: number, turn: number): [number, number] => {
  const paw = smooth((t - 0.6) / 0.2);
  const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
  const toes = 1 - 0.26 * smooth((t - 0.8) / 0.12) * Math.max(0, Math.sin(turn)) * Math.cos(Math.cos(turn) * 9.4) ** 2;
  const r = (0.36 - 0.12 * smooth(t / 0.6)) * end;
  return [r * (1 + 0.42 * paw) * toes, r * (1 + 0.08 * paw) * toes];
};

/** From inside the rump, down over the haunch and forward along its side, touching the body all the way to the hind foot. */
const TAIL: P3[] = [
  [-1.75, 1.05, -0.62],
  [-2.16, 0.72, -1.04],
  [-1.85, 0.4, -1.38],
  [-1.05, 0.29, -1.5],
  [-0.1, 0.25, -1.55],
  [0.9, 0.25, -1.3],
  [1.65, 0.26, -1.0],
];

const tailThick = (t: number) => 0.33 - 0.12 * t;

/** How much sofa shows between the body and the tail at a point along it (0 or less: they touch). */
export function tailGap(t: number): number {
  const p = new THREE.CatmullRomCurve3(TAIL.map((q) => new THREE.Vector3(...q))).getPoint(t);
  return skinAt(BODY, p.x, p.y, p.z) - tailThick(t);
}

/**
 * Splatter Studio's cat, a calico lying in a loaf (the user, 2026-12-27; until then a black-and-white tuxedo, whose size,
 * pose, spot and face were signed off on 2026-11-22 and are kept). White, with big flat patches of black and a brown
 * ginger clear of the orange paint, and a halved face. One smooth skin with a neck, shoulders, haunches and hind feet, and a
 * tail that grows out of the rump and lies round its side. It breathes, looks about, blinks, twitches an ear, flicks its tail
 * tip, has a long stretch, and now and then licks a paw and washes its face. Built at about 6 units long, facing +x; the caller scales it.
 */
export class StudioCat {
  readonly group = new THREE.Group();
  private head = new THREE.Group();
  private body: THREE.Mesh;
  /** The dark rims, which close to a line, and the eyes, which sink behind it. */
  private lids: THREE.Mesh;
  private eyes: THREE.Mesh;
  private tongue: THREE.Mesh;
  private ears: THREE.Object3D[];
  private tail: Limb;
  private tailCurve = new THREE.CatmullRomCurve3(TAIL.map((p) => new THREE.Vector3(...p)));
  private legs: { side: number; limb: Limb; curve: THREE.CubicBezierCurve3; posed: number }[];

  constructor() {
    const fur = furMaterial();
    const { body, head, lids, eyes, ears } = catShapes();
    this.body = new THREE.Mesh(body, fur);
    this.eyes = new THREE.Mesh(eyes, fur);
    this.lids = new THREE.Mesh(lids, fur);
    this.lids.position.y = this.eyes.position.y = 0.14;
    this.tongue = new THREE.Mesh(bead(COAT.pink, [0, 0, 0], [0.16, 0.05, 0.1]), fur);
    this.head.add(new THREE.Mesh(head, fur), this.lids, this.eyes, this.tongue);
    this.ears = ears.map((geom, i) => {
      const z = i ? 1 : -1;
      const ear = new THREE.Mesh(geom, fur);
      ear.position.set(0.05, 0.84, z * 0.5);
      ear.rotation.set(z * 0.38, 0, -0.12);
      this.head.add(ear);
      return ear;
    });
    // Black, as the rump it grows from, so the two read as one.
    this.tail = new Limb(
      fur,
      40,
      14,
      (t) => Array(2).fill(tailThick(t) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.94) / 0.06) ** 2))) as [number, number],
      () => [-1, 1],
    );
    this.legs = [-1, 1].map((side) => {
      const limb = new Limb(fur, 26, 30, legSize, () => [-1, -1]);
      const curve = new THREE.CubicBezierCurve3(...([0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]));
      return { side, limb, curve, posed: -1 };
    });
    this.group.add(this.body, this.head, this.tail.mesh, ...this.legs.map((l) => l.limb.mesh));
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  update(seconds: number): void {
    // Breathing.
    const breath = 1 + 0.02 * Math.sin(seconds * 1.6);
    // Every so often a long stretch (paws out in front, chest down, nose up), or a wash.
    const s = stretchAt(seconds);
    const { up, cheek, lick, wipe } = washAt(seconds);
    this.body.scale.set(1 + 0.09 * s, breath * (1 - 0.06 * s), breath);
    this.body.rotation.z = -0.09 * s;
    this.head.position.set(2.25 + 0.55 * s, 2.36 - 0.62 * s - 0.1 * up, 0);
    // The head looks about slowly, and now and then tips a little; washing, it bends to the paw, nods with each lick and leans into each wipe.
    const about = (1 - s) * (1 - up);
    this.head.rotation.y = (0.5 * Math.sin(seconds * 0.23) + 0.2 * Math.sin(seconds * 0.61)) * about + 0.12 * up;
    this.head.rotation.z = 0.08 * Math.sin(seconds * 0.4) * (1 - up) + 0.34 * s - up * (0.16 + 0.12 * lick + 0.1 * wipe);
    this.head.rotation.x = -up * cheek * (0.16 + 0.12 * wipe);
    // Eyes shut for a wipe, half shut for a lick, and a blink every few seconds.
    const blink = Math.max(0, 1 - Math.abs((seconds % 5.3) - 4) / 0.12);
    const shut = Math.max(blink, up * cheek, 0.45 * up, 0.55 * s);
    this.lids.scale.y = this.eyes.scale.y = 1 - 0.86 * shut;
    this.eyes.position.x = -0.16 * smooth((shut - 0.55) / 0.4);
    this.tongue.visible = lick > 0.05;
    this.tongue.position.set(0.86 + 0.2 * lick, -0.45, -0.02);

    for (const leg of this.legs) {
      const w = leg.side < 0 ? up : 0;
      // Lying still, it needs no new shape.
      if (s === 0 && w === 0 && leg.posed === 0) continue;
      leg.posed = s + w;
      const { v0, v1, v2, v3 } = leg.curve;
      const z = leg.side;
      v0.set(1.25 + 0.1 * s, 0.75, z * 0.55);
      v1.set(1.75 + 0.3 * s, 0.28, z * 0.52);
      v2.set(2.3 + 0.7 * s, 0.27, z * 0.44);
      v3.set(2.95 + 0.95 * s, 0.25, z * 0.4);
      if (w === 0) {
        leg.limb.bend(leg.curve);
        continue;
      }
      // The paw goes to the mouth, then from by the ear down over the cheek, carried along with the head.
      const paw = new THREE.Vector3(1.36, -0.36 + 0.1 * lick, -0.08).lerp(new THREE.Vector3(0.62 + 0.42 * wipe, 0.62 - 0.85 * wipe, -1.0 + 0.12 * wipe), cheek);
      paw.applyEuler(this.head.rotation).add(this.head.position);
      const wrist = paw.clone().add(new THREE.Vector3(0.05, -0.75, -0.12 - 0.1 * cheek));
      v1.lerp(new THREE.Vector3(2.3, 0.5, -0.95), w);
      v2.lerp(wrist, w);
      v3.lerp(paw, w);
      leg.limb.bend(leg.curve);
    }

    // The tail tip lifts and sways; the rest of the tail lies still.
    const lift = Math.max(0, Math.sin(seconds * 1.7));
    const sway = Math.sin(seconds * 2.2);
    TAIL.forEach(([x, y, z], i) => {
      const k = Math.max(0, (i - 4) / 2) ** 2;
      this.tailCurve.points[i].set(x + k * 0.16 * sway, y + k * 0.28 * lift, z - k * 0.32 * (sway + 0.4));
    });
    this.tail.bend(this.tailCurve);
    // An ear twitch every few seconds.
    const twitch = Math.max(0, Math.sin(seconds * 0.9) - 0.96) * 12;
    this.ears[0].rotation.z = -0.12 - twitch * 0.5;
  }
}
