import * as THREE from 'three';
import { Facets } from './facets';
import { skin, type Lump } from './skin';

/**
 * Copperhill Mines' bats (2026-12-27): little brown bats, chunky and matte as the other worlds' animals. Furry brown with
 * a paler belly, big round ears, and dark leathery wings with the long finger bones showing through. Some fly loops round
 * the shaft, beating their wings and gliding; the rest hang asleep by their feet, wrapped in their wings.
 */

const FUR = new THREE.Color(0x8b6240);
const CREAM = new THREE.Color(0xc79f74);
const FACE = new THREE.Color(0x4a3226);
const EAR = new THREE.Color(0xa06c58);
const SKIN = new THREE.Color(0x594638);
const BONE = new THREE.Color(0x9a7c60);
const EYE = new THREE.Color(0x0b0807);
const LIGHT = new THREE.Vector3(-0.35, 0.8, 0.5).normalize();
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

type Paint = (x: number, y: number, z: number) => THREE.Color;

/** A smooth skin in flat patches of color, lit by hand. */
function furred(lumps: Lump[], paint: Paint, into: Facets): void {
  const g = skin(lumps, 0.075);
  const at = g.getAttribute('position');
  const index = g.getIndex()!;
  const p = (i: number) => new THREE.Vector3().fromBufferAttribute(at, index.getX(i));
  for (let i = 0; i < index.count; i += 3) solid(into, p(i), p(i + 1), p(i + 2), paint);
  g.dispose();
}
/** One facet, shaded by which way it faces. */
function solid(into: Facets, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, paint: Paint, lift = 1): void {
  const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  const m = a.clone().add(b).add(c).divideScalar(3);
  const k = paint(m.x, m.y, m.z);
  into.tri(a, b, c, () => k, lift * (0.5 + 0.5 * Math.max(0, n.dot(LIGHT))));
}
/** An ear: a cupped leaf, pink inside. */
function ear(into: Facets, root: THREE.Vector3, tip: THREE.Vector3, out: THREE.Vector3): void {
  const [l, r] = [root.clone().add(out), root.clone().sub(out)];
  const [ml, mr] = [root.clone().lerp(tip, 0.55).addScaledVector(out, 1.15), root.clone().lerp(tip, 0.55).addScaledVector(out, -1.05)];
  into.quad(l, r, mr, ml, () => EAR, 0.8), into.tri(ml, mr, tip, () => EAR, 0.9);
  const back = v(0, 0, 0.05);
  into.quad(r.clone().add(back), l.clone().add(back), ml.clone().add(back), mr.clone().add(back), () => FUR, 0.6), into.tri(mr.clone().add(back), ml.clone().add(back), tip, () => FUR, 0.65);
}
function eyes(into: Facets, y: number, z: number): void {
  for (const s of [-1, 1]) into.rock(v(s * 0.13, y, z), 0.045, 0.045, () => 0.5, () => EYE);
}

/** Its body, flying toward -z. */
export function batBody(): THREE.BufferGeometry {
  const f = new Facets();
  furred(
    [
      { at: [0, 0, 0.12], size: [0.3, 0.27, 0.48], k: 0.1 },
      { at: [0, 0.05, -0.18], size: [0.33, 0.29, 0.3], k: 0.15 },
      { at: [0, 0.12, -0.56], size: [0.25, 0.23, 0.24], k: 0.1 },
      { at: [0, 0.05, -0.76], size: [0.12, 0.1, 0.12], k: 0.08 },
    ],
    (x, y, z) => (z < -0.72 ? FACE : y < -0.06 ? CREAM : Math.abs(x) < 0.1 && z > -0.3 ? SKIN : FUR),
    f,
  );
  for (const s of [-1, 1]) {
    ear(f, v(s * 0.17, 0.26, -0.52), v(s * 0.32, 0.7, -0.46), v(0.13, 0, 0));
    f.quad(v(s * 0.08, -0.02, 0.5), v(s * 0.2, -0.02, 0.5), v(s * 0.2, -0.04, 0.8), v(s * 0.12, -0.04, 0.8), () => FACE, 0.9);
  }
  f.tri(v(-0.1, 0, 0.5), v(0.1, 0, 0.5), v(0, 0, 0.95), () => SKIN, 0.8);
  eyes(f, 0.16, -0.75);
  return f.geometry();
}

/** How far out the wrist is, where the wing folds. */
export const WRIST = 0.95;
/** The wing from body to wrist, and from wrist to tip, out along +x from its own joint: skin stretched between the bones. */
export function batWing(): [inner: THREE.BufferGeometry, outer: THREE.BufferGeometry] {
  const bone = (f: Facets, a: THREE.Vector3, b: THREE.Vector3, w: number) => {
    const s = v(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(w);
    for (const y of [0.018, -0.018]) f.quad(a.clone().sub(s).setY(a.y + y), a.clone().add(s).setY(a.y + y), b.clone().addScaledVector(s, 0.5).setY(b.y + y), b.clone().addScaledVector(s, -0.5).setY(b.y + y), () => BONE, 0.95);
  };
  /** Skin between two bones from one joint, its free edge drawn in as a scallop. */
  const web = (f: Facets, joint: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, tone: number) => {
    const mid = a.clone().add(b).multiplyScalar(0.5).lerp(joint, 0.2);
    f.tri(joint, a, mid, () => SKIN, tone), f.tri(joint, mid, b, () => SKIN, tone * 0.9);
  };
  const inner = new Facets();
  const [root, elbow, wrist, foot] = [v(0, 0, -0.32), v(0.42, 0.02, -0.12), v(WRIST, 0, -0.5), v(0, 0, 0.55)];
  const heel = v(0.72, 0, 0.62);
  inner.tri(root, elbow, wrist, () => SKIN, 0.95);
  inner.tri(root, foot, elbow, () => SKIN, 0.75);
  web(inner, elbow, foot, heel, 0.85);
  inner.tri(elbow, heel, wrist, () => SKIN, 0.95);
  bone(inner, root, elbow, 0.05), bone(inner, elbow, wrist, 0.045), bone(inner, wrist, heel, 0.03);
  const outer = new Facets();
  const hand = v(0, 0, -0.5);
  const tips = [v(1.35, 0, -0.42), v(1.12, 0, 0.12), v(0.52, 0, 0.52), v(0.72 - WRIST, 0, 0.62)];
  for (let i = 0; i < 3; i++) web(outer, hand, tips[i], tips[i + 1], 1 - i * 0.08);
  outer.tri(hand, v(0.7, 0, -0.68), tips[0], () => SKIN, 1.1);
  bone(outer, hand, v(0.7, 0, -0.68), 0.05), bone(outer, v(0.7, 0, -0.68), tips[0], 0.035), bone(outer, hand, tips[1], 0.035), bone(outer, hand, tips[2], 0.035);
  // The thumb's little claw.
  outer.tri(hand.clone().add(v(-0.05, 0.01, 0)), hand.clone().add(v(0.06, 0.01, 0)), hand.clone().add(v(-0.02, 0.06, -0.2)), () => BONE, 1);
  return [inner.geometry(), outer.geometry()];
}

/** Asleep: hanging by its feet from y = 0, wrapped in its wings, facing +z. */
export function batAsleep(): THREE.BufferGeometry {
  const f = new Facets();
  furred(
    [
      { at: [0, -0.72, 0], size: [0.24, 0.5, 0.24], k: 0.1 },
      { at: [0, -1.38, 0.05], size: [0.25, 0.23, 0.24], k: 0.12 },
      { at: [0, -1.44, 0.26], size: [0.12, 0.1, 0.12], k: 0.08 },
    ],
    (_x, y, z) => (z > 0.27 ? FACE : z > 0.12 && y < -1 && y > -1.25 ? CREAM : FUR),
    f,
  );
  for (const s of [-1, 1]) {
    // A wing folded round each side: the forearm down its edge, creases fanning from the wrist at the bottom.
    const [ankle, wrist] = [v(s * 0.12, -0.2, 0.1), v(s * 0.36, -1.16, 0.16)];
    const front = [v(s * 0.05, -0.32, 0.27), v(s * 0.03, -0.62, 0.35), v(s * 0.06, -0.92, 0.33)];
    const side = [v(s * 0.34, -0.42, 0.02), v(s * 0.45, -0.75, -0.02)];
    const back = [v(s * 0.1, -0.34, -0.26), v(s * 0.13, -0.95, -0.32)];
    const all = [ankle, ...front, wrist];
    for (let i = 0; i + 1 < all.length; i++) solid(f, side[i < 2 ? 0 : 1], ...(s > 0 ? [all[i + 1], all[i]] : [all[i], all[i + 1]]) as [THREE.Vector3, THREE.Vector3], () => SKIN, i % 2 ? 1.25 : 1.05);
    solid(f, side[0], ...(s > 0 ? [side[1], front[1]] : [front[1], side[1]]) as [THREE.Vector3, THREE.Vector3], () => SKIN, 1.15);
    for (const [a, b, d] of [[side[0], back[0], side[1]], [back[0], back[1], side[1]], [side[1], back[1], wrist], [side[0], ankle, back[0]]]) solid(f, a, ...(s > 0 ? [d, b] : [b, d]) as [THREE.Vector3, THREE.Vector3], () => SKIN, 1);
    for (const [a, b] of [[side[0], side[1]], [side[1], wrist], [ankle, front[1]], [side[1], front[2]]]) {
      const w = v(s * 0.025, 0, 0.012);
      const o = v(s * 0.012, 0, 0.022);
      f.quad(a.clone().sub(w).add(o), a.clone().add(w).add(o), b.clone().add(w).add(o), b.clone().sub(w).add(o), () => BONE, 0.85);
    }
    // Feet gripping the timber.
    for (const x of [0.06, 0.13]) f.quad(v(s * x, -0.3, 0.02), v(s * (x + 0.05), -0.3, 0.02), v(s * (x + 0.05), 0.05, 0.03), v(s * x, 0.05, 0.03), () => FACE, 1);
    ear(f, v(s * 0.16, -1.52, 0.04), v(s * 0.3, -1.94, 0.08), v(0.12, 0, 0));
    // Eyes shut: a dark line each.
    f.quad(v(s * 0.09, -1.35, 0.275), v(s * 0.18, -1.36, 0.225), v(s * 0.18, -1.33, 0.235), v(s * 0.09, -1.32, 0.285), () => EYE, 1);
  }
  return f.geometry();
}

/** The wing beat at `t` seconds: how far up the wing is, and how far the hand folds on the way up. A few strokes, then a glide. */
export function wingBeat(t: number): { lift: number; fold: number } {
  const glide = THREE.MathUtils.smoothstep(Math.sin(t * 1.1), 0.55, 0.9);
  const a = t * 13;
  const beat = 1 - glide;
  return { lift: beat * (0.12 + 0.75 * Math.sin(a)) + glide * 0.2, fold: beat * (0.15 + 0.55 * Math.max(0, Math.cos(a))) + glide * 0.12 };
}

/** Bats in the air, and bats asleep. The world sets where each one is with `fly` and `hang`. */
export class Bats {
  readonly group = new THREE.Group();
  private bodies: THREE.InstancedMesh;
  private inner: THREE.InstancedMesh;
  private outer: THREE.InstancedMesh;
  private asleep: THREE.InstancedMesh;
  private at = new THREE.Object3D();
  private joint = new THREE.Object3D();
  private m = new THREE.Matrix4();

  constructor(flying: number, asleep: number, material: THREE.Material) {
    const [inner, outer] = batWing();
    this.bodies = new THREE.InstancedMesh(batBody(), material, flying);
    this.inner = new THREE.InstancedMesh(inner, material, flying * 2);
    this.outer = new THREE.InstancedMesh(outer, material, flying * 2);
    this.asleep = new THREE.InstancedMesh(batAsleep(), material, asleep);
    for (const mesh of [this.bodies, this.inner, this.outer, this.asleep]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  fly(i: number, x: number, y: number, z: number, yaw: number, pitch: number, bank: number, size: number, t: number): void {
    const { at, joint, m } = this;
    const { lift, fold } = wingBeat(t);
    // The body bobs against the stroke.
    at.position.set(x, y - lift * 0.14 * size, z);
    at.rotation.set(pitch, yaw, bank, 'YXZ');
    at.scale.setScalar(size);
    at.updateMatrix();
    this.bodies.setMatrixAt(i, at.matrix);
    for (const side of [0, 1]) {
      const s = side ? -1 : 1;
      // Mirrored for the left wing.
      joint.position.set(s * 0.2, 0.1, 0);
      joint.scale.set(s, 1, 1);
      joint.rotation.set(0, 0, s * lift);
      joint.updateMatrix();
      this.inner.setMatrixAt(i * 2 + side, m.multiplyMatrices(at.matrix, joint.matrix));
      joint.position.set(WRIST, 0, 0);
      joint.scale.setScalar(1);
      joint.rotation.set(0, 0, -fold);
      joint.updateMatrix();
      this.outer.setMatrixAt(i * 2 + side, m.multiply(joint.matrix));
    }
    for (const mesh of [this.bodies, this.inner, this.outer]) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Swaying a little, its feet staying put. */
  hang(i: number, place: THREE.Vector3, yaw: number, size: number, sway: number): void {
    this.at.position.copy(place);
    this.at.rotation.set(sway * 0.6, yaw, sway, 'YXZ');
    // Slow breaths.
    this.at.scale.set(size * (1 + sway * 0.25), size, size * (1 + sway * 0.25));
    this.at.updateMatrix();
    this.asleep.setMatrixAt(i, this.at.matrix);
    this.asleep.instanceMatrix.needsUpdate = true;
  }
}

/** The bats up close, for approving them (`?sheet=mine&bats`): one flying round the middle, two asleep under a beam. */
export function batsCloseUp(middle: THREE.Vector3): { group: THREE.Group; update(seconds: number): void } {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const bats = new Bats(1, 2, material);
  const group = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0x4a3a2c }));
  beam.position.set(middle.x, 4.4, middle.z - 1.5);
  group.add(bats.group, beam);
  return {
    group,
    update(seconds) {
      const a = seconds * 0.6;
      bats.fly(0, middle.x + Math.cos(a) * 3.4, 2, middle.z + 1 + Math.sin(a) * 2.4, -a + Math.PI, 0, 0.25, 1.3, seconds);
      for (const i of [0, 1]) bats.hang(i, new THREE.Vector3(middle.x - 1 + i * 2, 4.2, middle.z - 1.5), i * 0.5 - 0.2, 1.7, 0.05 * Math.sin(seconds * 0.8 + i * 2));
    },
  };
}
