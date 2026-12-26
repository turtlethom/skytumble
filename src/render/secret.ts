import * as THREE from 'three';
import { Part, mergeParts, movePart, partGeometry, vertexNormals } from './parts';

/**
 * First Glade's secret (the theme pass, 2026-12-26): golden sunbeams, a lantern-lit door in the great tree with a path
 * up to it, and rabbits hopping about the hills and red squirrels running over the treetops: real animals, built as plainly as the other
 * worlds' (the user, on the invented creatures tried first: "characters we've seen in other games"). All of it is calm on purpose: the world teaches new players, and the user loves its quiet.
 */

/** A shape in one flat color. Above 1, a color glows: the light can't darken it below full. */
function tinted(geom: THREE.BufferGeometry, hex: number, glow = 1): Part {
  const position = geom.attributes.position.array as Float32Array;
  const color = new Float32Array(position.length);
  const c = new THREE.Color(hex).multiplyScalar(glow);
  for (let i = 0; i < color.length; i += 3) c.toArray(color, i);
  return { position, normal: geom.attributes.normal.array as Float32Array, color, index: geom.index!.array };
}

const matrix = new THREE.Matrix4();
const moved = (part: Part, x: number, y: number, z: number) => {
  movePart(part, matrix.makeTranslation(x, y, z));
  return part;
};
const ball = (r: number, sx = 1, sy = 1, sz = 1, around = 12, down = 8) => new THREE.SphereGeometry(r, around, down).scale(sx, sy, sz);

const PAPER = 0xffb83e;
const STONE = 0x9a9c86;
const WOOD = 0x5b3b26;

/** A paper lantern hanging on its cord, its middle at the origin. */
export function hangingLantern(): Part {
  return mergeParts([
    tinted(ball(0.34, 1, 1.15, 1, 10, 6), PAPER, 2.2),
    moved(tinted(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), WOOD), 0, 0.4, 0),
    moved(tinted(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), WOOD), 0, 1, 0),
  ]);
}

/** A squat stone lantern, foot at the origin, its light at about 0.75. */
export function stoneLantern(): Part {
  return mergeParts([
    moved(tinted(new THREE.CylinderGeometry(0.14, 0.24, 0.55, 6), STONE), 0, 0.27, 0),
    moved(tinted(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 6), PAPER, 2.2), 0, 0.73, 0),
    moved(tinted(new THREE.ConeGeometry(0.4, 0.3, 6), 0x5a4636), 0, 1.07, 0),
  ]);
}

/** The door at the great tree's foot: a round glowing doorway in a wooden frame, in the front of a grassy burrow, foot at the origin, facing +z. */
export function treeDoor(): Part {
  const parts = [
    moved(tinted(ball(1.35, 1.15, 1.2, 1.1, 18, 12), 0x86bd62), 0, 0.42, -1.62),
    // Amber at the rim, bright within, with a dark lattice across it.
    moved(tinted(new THREE.CircleGeometry(0.72, 20), 0xe8841e, 1.5), 0, 0.85, 0.02),
    moved(tinted(new THREE.CircleGeometry(0.52, 20), PAPER, 1.9), 0, 0.85, 0.04),
    moved(tinted(new THREE.BoxGeometry(0.09, 1.44, 0.06), WOOD), 0, 0.85, 0.06),
    moved(tinted(new THREE.BoxGeometry(1.44, 0.09, 0.06), WOOD), 0, 0.98, 0.06),
    moved(tinted(new THREE.TorusGeometry(0.78, 0.17, 6, 20), WOOD), 0, 0.85, 0),
    moved(tinted(ball(0.3, 3.4, 0.55, 1.2), 0x6fae4c), 0, 1.72, 0),
    moved(tinted(new THREE.BoxGeometry(1.7, 0.16, 0.7), STONE), 0, 0.02, 0.4),
  ];
  const door = mergeParts(parts);
  // Leaning back into the flare of the trunk, which also turns it up toward the camera.
  movePart(door, matrix.makeRotationX(-0.42));
  return door;
}

export function steppingStone(size: number): Part {
  return tinted(ball(size, 1, 0.22, 0.75, 8, 5), 0xc3c2a8);
}

/** The soft light round every lantern, one set of points, breathing a little. They sway with the crowns they hang from. */
export function lanternGlow(at: THREE.Vector3[], uniforms: Record<string, THREE.IUniform>, sway: string): THREE.Points {
  const geom = new THREE.BufferGeometry().setFromPoints(at);
  const mat = new THREE.PointsMaterial({ color: 0xffc04a, map: softGlow(), size: 9, transparent: true, opacity: 0.8, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway}`)
      // Drawn as if a little nearer, or each would be cut by the lantern it's inside.
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = (projectionMatrix * (mvPosition + vec4(0.0, 0.0, 1.2, 0.0))).z / (projectionMatrix * (mvPosition + vec4(0.0, 0.0, 1.2, 0.0))).w * gl_Position.w;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * (1.0 + 0.09 * sin(uTime * 1.7 + position.x * 3.0) + 0.05 * sin(uTime * 4.1 + position.z * 5.0));');
  };
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;
  points.renderOrder = -0.45;
  return points;
}

function softGlow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** How strong the sunbeams are at most, and how far below the board's middle they stand: over the forest, never over a tile. */
const BEAM_STRENGTH = 0.42;
const BEHIND = 4;

/** Broad golden shafts slanting across the forest from the sun, slowly opening and closing as leaves would let them. One sheet. */
export class Sunbeams {
  readonly mesh: THREE.Mesh;
  private uniforms = { uTime: { value: 0 }, uSun: { value: new THREE.Vector2(-0.8, 1.5) }, uAspect: { value: 1.6 }, uDepth: { value: 0.9 } };
  private spot = new THREE.Vector3();
  private reach = 6;

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uDepth;
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          gl_Position = vec4(position.xy, uDepth, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec2 uSun; uniform float uAspect;
        varying vec2 vAt;
        void main() {
          vec2 from = vec2((vAt.x - uSun.x) * uAspect, vAt.y - uSun.y);
          float a = atan(from.x, -from.y);
          float far = length(from);
          float shafts = 0.5 + 0.5 * sin(a * 15.0 + uTime * 0.05 + 1.4 * sin(a * 6.0 - uTime * 0.03));
          float fine = 0.5 + 0.5 * sin(a * 37.0 - uTime * 0.07 + 2.0);
          float light = smoothstep(0.35, 1.0, shafts) * (0.7 + 0.3 * fine);
          light *= 1.0 - smoothstep(0.9, 2.9, far);
          // A wash of warm light near the sun itself, so the shafts come out of something.
          light += 0.4 * (1.0 - smoothstep(0.3, 1.3, far));
          gl_FragColor = vec4(1.0, 0.92, 0.62, min(light, 1.0) * ${BEAM_STRENGTH.toFixed(2)});
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -0.4;
  }

  place(viewSize: number): void {
    this.reach = viewSize * 0.6 + BEHIND;
  }

  update(seconds: number, camera: THREE.Camera, center: THREE.Vector3): void {
    this.uniforms.uTime.value = seconds;
    const yaw = Math.atan2(camera.position.x - center.x, camera.position.z - center.z);
    // On the left at the opening view, where the board's shadows come from, and round to the right from behind.
    this.uniforms.uSun.value.x = -0.8 * Math.cos(yaw);
    if (camera instanceof THREE.PerspectiveCamera) this.uniforms.uAspect.value = camera.aspect;
    // As deep as a spot past the far side of the board, straight on from the camera, so tiles are always in front.
    camera.getWorldDirection(this.spot).multiplyScalar(camera.position.distanceTo(center) + this.reach).add(camera.position).project(camera);
    this.uniforms.uDepth.value = Math.min(this.spot.z, 0.9999);
  }
}

/** Where a squirrel lives: the spots it sits at, coming out at the first and back in at the last, on leaves whose top `foot` gives. */
export interface Nook {
  stops: [number, number][];
  foot: (x: number, z: number, seconds: number) => THREE.Vector3;
  /** How far under the leaves it hides. */
  hide: number;
  size: number;
}

const { smoothstep } = THREE.MathUtils;

/** How far out a squirrel comes at first: its ears and eyes over the leaves. */
export const EYES = 0.65;
/** Its round, in seconds: when it climbs right out, and when it first runs. Then a sit at each stop, and a last look before it dives in. */
const CLIMB = 2.2;
const FIRST_RUN = 4.6;
const SITS = 2.1;
const LAST_LOOK = 0.7;
const DIVE = 0.38;
export const ROUND = 17;
/** One bound: how far at most (for a squirrel 1 tall), how high, how long in the air, and the touch of the leaves before the next. */
const BOUND = 0.62;
const BOUND_HEIGHT = 0.2;
const BOUND_AIR = 0.27;
const TOUCH = 0.07;
const SQUIRREL_TURN = 0.22;

export interface SquirrelPose {
  /** Between these two spots on the leaves, `hop` of the way (0 while it sits). */
  from: [number, number];
  to: [number, number];
  hop: number;
  /** How far out of the leaves, 0 to 1. */
  out: number;
  facing: number;
  /** On all fours; otherwise it sits up. */
  running: boolean;
  diving: boolean;
}

/** What a squirrel is doing `t` seconds into its round: eyes first, out, runs from stop to stop with a look about at each, and a dive back in. */
export function squirrelAt({ stops, size }: Pick<Nook, 'stops' | 'size'>, t: number): SquirrelPose {
  const way = (i: number) => Math.atan2(stops[i + 1][0] - stops[i][0], stops[i + 1][1] - stops[i][1]);
  const still = (i: number, facing: number, out: number): SquirrelPose => ({ from: stops[i], to: stops[i], hop: 0, out, facing, running: false, diving: false });
  if (t < FIRST_RUN) {
    const out = t < CLIMB ? EYES * smoothstep(t, 0, 0.6) : EYES + (1 - EYES) * smoothstep(t, CLIMB, CLIMB + 0.45);
    return still(0, way(0) + 0.9, out);
  }
  let start = FIRST_RUN;
  let was = way(0) + 0.9;
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, b] = [stops[i], stops[i + 1]];
    const bounds = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (BOUND * size)));
    const run = SQUIRREL_TURN + bounds * (BOUND_AIR + TOUCH);
    const last = i === stops.length - 2;
    const into = t - start;
    if (into < SQUIRREL_TURN) {
      const turn = Math.atan2(Math.sin(way(i) - was), Math.cos(way(i) - was));
      return still(i, was + turn * smoothstep(into, 0, SQUIRREL_TURN), 1);
    }
    if (into < run) {
      const n = Math.floor((into - SQUIRREL_TURN) / (BOUND_AIR + TOUCH));
      const hop = Math.min((into - SQUIRREL_TURN - n * (BOUND_AIR + TOUCH)) / BOUND_AIR, 1);
      const at = (k: number): [number, number] => [a[0] + ((b[0] - a[0]) * k) / bounds, a[1] + ((b[1] - a[1]) * k) / bounds];
      return { from: at(n), to: at(n + 1), hop, out: 1, facing: way(i), running: true, diving: false };
    }
    const sit = last ? LAST_LOOK : SITS + ((i * 1.7 + size) % 0.9);
    if (into < run + sit) return still(i + 1, way(i), 1);
    was = way(i);
    start += run + sit;
  }
  const end = stops.length - 1;
  return { ...still(end, was, 1 - smoothstep(t, start, start + DIVE)), running: true, diving: true };
}

const DARK = 0x1d1613;

/** An animal in two pieces, foot at the origin and face to +z, about 1 tall. The head is its own, to look about. */
interface Animal {
  body: Part;
  head: Part;
  /** Where the head turns. */
  neck: [number, number, number];
}

/** One rounded shape: its half-sizes, where it is, and how far it leans forward. */
function lump(hex: number, [sx, sy, sz]: number[], [x, y, z]: number[], lean = 0, side = 0): Part {
  const part = tinted(new THREE.SphereGeometry(1, 14, 10).scale(sx, sy, sz), hex);
  if (lean) movePart(part, matrix.makeRotationX(lean));
  if (side) movePart(part, matrix.makeRotationZ(side));
  return moved(part, x, y, z);
}
const both = (make: (s: number) => Part) => [make(-1), make(1)];

/** A wild rabbit sitting up: round haunches, a slim chest, tall ears and a white tail. */
function rabbit(): Animal {
  const [FUR, BACK, PALE, EAR] = [0x9c7650, 0x856242, 0xdcc6a4, 0xc99a86];
  return {
    body: mergeParts([
      lump(BACK, [0.25, 0.26, 0.31], [0, 0.27, -0.14], -0.25),
      lump(FUR, [0.17, 0.27, 0.18], [0, 0.34, 0.12], 0.25),
      lump(PALE, [0.11, 0.2, 0.09], [0, 0.32, 0.23], 0.15),
      ...both((s) => lump(FUR, [0.11, 0.17, 0.2], [s * 0.2, 0.18, -0.08])),
      ...both((s) => lump(FUR, [0.07, 0.05, 0.16], [s * 0.18, 0.05, 0.1])),
      ...both((s) => lump(FUR, [0.045, 0.16, 0.05], [s * 0.08, 0.14, 0.24])),
      lump(0xf6f0e4, [0.1, 0.1, 0.09], [0, 0.26, -0.46]),
    ]),
    head: mergeParts([
      lump(FUR, [0.125, 0.125, 0.17], [0, 0.05, 0.05], 0.2),
      lump(PALE, [0.075, 0.06, 0.07], [0, 0, 0.17]),
      lump(0x7a4a40, [0.022, 0.016, 0.014], [0, 0.03, 0.238]),
      ...both((s) => lump(DARK, [0.016, 0.03, 0.028], [s * 0.112, 0.07, 0.1])),
      ...both((s) => lump(BACK, [0.052, 0.2, 0.026], [s * 0.065, 0.31, -0.06], -0.22, -s * 0.14)),
      ...both((s) => lump(EAR, [0.03, 0.155, 0.012], [s * 0.066, 0.31, -0.036], -0.22, -s * 0.14)),
    ]),
    neck: [0, 0.6, 0.16],
  };
}

/** Its tail's line, up and back: up the back and curling away as it sits, streaming out behind as it runs. */
const TAIL_UP = [[0.07, -0.16], [0.16, -0.32], [0.38, -0.35], [0.6, -0.27], [0.8, -0.27], [0.88, -0.4], [0.8, -0.5]];
const TAIL_BACK = [[0.26, -0.3], [0.31, -0.45], [0.41, -0.62], [0.48, -0.82], [0.47, -1.0], [0.4, -1.14]];

/** A squirrel's tail in one sweep: slim at its root, fullest halfway, and away to a point. Darker down its middle. */
function brush(line: number[][], edge: number, middle: number): Part {
  const path = new THREE.CatmullRomCurve3(line.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const [STEPS, AROUND] = [22, 12];
  const part = tinted(new THREE.TubeGeometry(path, STEPS, 1, AROUND), edge);
  const dark = new THREE.Color(middle);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const at = path.getPointAt(t);
    const r = 0.165 * Math.sqrt(Math.min(1, t / 0.4 + 0.08)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2.2));
    for (let k = 0; k <= AROUND; k++) {
      const v = (i * (AROUND + 1) + k) * 3;
      const [x, y, z] = [part.position[v], part.position[v + 1] - at.y, part.position[v + 2] - at.z];
      part.position.set([x * r * 0.8, at.y + y * r, at.z + z * r], v);
      if (Math.abs(x) < 0.55) dark.toArray(part.color, v);
    }
  }
  part.normal = vertexNormals(part.position, part.index);
  return part;
}

const [RED, RED_BACK, CREAM, BRUSH] = [0xb4572a, 0x9a4620, 0xf0dfc2, 0xc46a35];

/** A red squirrel sitting up with its paws to its chest and its brush up its back. */
function squirrel(): Animal {
  const [FUR, BACK, PALE] = [RED, RED_BACK, CREAM];
  return {
    body: mergeParts([
      lump(BACK, [0.18, 0.22, 0.2], [0, 0.22, -0.04]),
      lump(FUR, [0.14, 0.25, 0.14], [0, 0.4, 0.04], 0.12),
      lump(PALE, [0.095, 0.22, 0.07], [0, 0.36, 0.135], 0.1),
      ...both((s) => lump(FUR, [0.08, 0.13, 0.15], [s * 0.14, 0.13, 0.03])),
      ...both((s) => lump(BACK, [0.045, 0.035, 0.12], [s * 0.12, 0.035, 0.14])),
      ...both((s) => lump(FUR, [0.032, 0.1, 0.035], [s * 0.085, 0.4, 0.18], -0.7)),
      brush(TAIL_UP, BRUSH, FUR),
    ]),
    head: mergeParts([
      lump(FUR, [0.115, 0.11, 0.14], [0, 0.04, 0.03]),
      lump(PALE, [0.06, 0.045, 0.06], [0, -0.01, 0.12]),
      lump(DARK, [0.016, 0.014, 0.012], [0, 0.02, 0.178]),
      ...both((s) => lump(DARK, [0.015, 0.028, 0.026], [s * 0.1, 0.065, 0.085])),
      ...both((s) => lump(BACK, [0.03, 0.085, 0.022], [s * 0.07, 0.17, -0.01], -0.1, -s * 0.2)),
    ]),
    neck: [0, 0.66, 0.08],
  };
}

/** The same squirrel at full stretch: long and low, paws reaching, its brush out behind. */
function runningSquirrel(): Animal {
  return {
    body: mergeParts([
      lump(RED, [0.13, 0.135, 0.31], [0, 0.27, 0.02], -0.06),
      lump(RED_BACK, [0.155, 0.17, 0.19], [0, 0.27, -0.17]),
      lump(CREAM, [0.085, 0.075, 0.24], [0, 0.19, 0.08]),
      ...both((s) => lump(RED, [0.06, 0.1, 0.14], [s * 0.13, 0.2, -0.2], -0.5)),
      ...both((s) => lump(RED_BACK, [0.036, 0.034, 0.14], [s * 0.13, 0.07, -0.32], 0.35)),
      ...both((s) => lump(RED, [0.036, 0.034, 0.15], [s * 0.09, 0.13, 0.32], 0.45)),
      brush(TAIL_BACK, BRUSH, RED),
    ]),
    head: squirrel().head,
    neck: [0, 0.36, 0.33],
  };
}

/** A rabbit's round: the spots it sits at, in order and back to the first, on ground whose height `ground` gives. */
export interface Patch {
  spots: [number, number][];
  ground: (x: number, z: number) => number;
  size: number;
}

/** One hop: how far at most (for a rabbit 1 tall), how high, how long in the air, and the crouch before the next. */
const HOP = 0.75;
const HOP_HEIGHT = 0.26;
const AIR = 0.34;
const CROUCH = 0.16;
/** Turning toward the next spot, once it has sat a while. */
const TURN = 0.35;

interface Leg {
  from: [number, number];
  to: [number, number];
  hops: number;
  sit: number;
  /** Facing before and after the turn. */
  was: number;
  way: number;
  start: number;
}

/** The round as a timetable, so where a rabbit is depends only on the time. */
export function rabbitRound({ spots, size }: Patch): { legs: Leg[]; seconds: number } {
  const way = (i: number) => {
    const [a, b] = [spots[i % spots.length], spots[(i + 1) % spots.length]];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  let start = 0;
  const legs = spots.map((from, i) => {
    const to = spots[(i + 1) % spots.length];
    const hops = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (HOP * size)));
    const leg = { from, to, hops, sit: 1.6 + ((i * 2.7 + spots.length) % 3.1), was: way(i + spots.length - 1), way: way(i), start };
    start += leg.sit + TURN + hops * (AIR + CROUCH);
    return leg;
  });
  return { legs, seconds: start };
}

/** Where on its round a rabbit is: over the ground, how far into a hop (0 to 1, 0 on the ground), its facing, and whether it's sitting. */
export function rabbitAt(round: ReturnType<typeof rabbitRound>, seconds: number): { x: number; z: number; hop: number; facing: number; sitting: boolean } {
  const t = seconds % round.seconds;
  const leg = round.legs.filter((l) => t >= l.start).pop()!;
  let into = t - leg.start - leg.sit;
  const [x, z] = leg.from;
  if (into < 0) return { x, z, hop: 0, facing: leg.was, sitting: true };
  const turn = Math.atan2(Math.sin(leg.way - leg.was), Math.cos(leg.way - leg.was));
  if (into < TURN) return { x, z, hop: 0, facing: leg.was + turn * smoothstep(into, 0, TURN), sitting: false };
  into -= TURN;
  const n = Math.min(Math.floor(into / (AIR + CROUCH)), leg.hops - 1);
  const hop = Math.min((into - n * (AIR + CROUCH)) / AIR, 1);
  const along = (n + hop) / leg.hops;
  return { x: x + (leg.to[0] - x) * along, z: z + (leg.to[1] - z) * along, hop: hop % 1, facing: leg.way, sitting: false };
}

/** Quick turns of the head with stillness between, as small wary animals look about, and a twitch of the nose. */
function lookAbout(head: THREE.Object3D, t: number, seed: number): void {
  const look = Math.sin(t * 1.1 + seed);
  head.rotation.y = 0.65 * Math.sign(look) * smoothstep(Math.abs(look), 0.25, 0.5);
  head.rotation.x = 0.03 * Math.sin(t * 14) * smoothstep(Math.sin(t * 0.9), 0.3, 0.6);
}

interface Figure {
  group: THREE.Group;
  head: THREE.Mesh;
}

/** Rabbits hopping about their patches of the hills, and squirrels that take turns coming out of the treetops for a run over the leaves. */
export class ShyAnimals {
  readonly group = new THREE.Group();
  private squirrels: { nook: Nook; sitting: Figure; running: Figure; start: number }[] = [];
  private rabbits: { patch: Patch; round: ReturnType<typeof rabbitRound>; group: THREE.Group; head: THREE.Mesh; start: number }[] = [];

  constructor(patches: Patch[], nooks: Nook[]) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const maker = (animal: Animal) => {
      const [body, face] = [partGeometry(animal.body), partGeometry(animal.head)];
      return (size: number): Figure => {
        const group = new THREE.Group();
        const head = new THREE.Mesh(face, mat);
        head.position.set(...animal.neck);
        group.add(new THREE.Mesh(body, mat), head);
        group.scale.setScalar(size);
        this.group.add(group);
        return { group, head };
      };
    };
    const newRabbit = maker(rabbit());
    const [sitting, running] = [maker(squirrel()), maker(runningSquirrel())];
    this.rabbits = patches.map((patch, i) => ({ patch, round: rabbitRound(patch), start: i * 7.3, ...newRabbit(patch.size) }));
    this.squirrels = nooks.map((nook, i) => ({ nook, start: (i * ROUND * 0.382) % ROUND, sitting: sitting(nook.size), running: running(nook.size) }));
  }

  update(seconds: number): void {
    for (const { patch, round, group, head, start } of this.rabbits) {
      const { x, z, hop, facing, sitting } = rabbitAt(round, seconds + start);
      group.position.set(x, patch.ground(x, z) + Math.sin(hop * Math.PI) * HOP_HEIGHT * patch.size, z);
      // Nose up as it springs, down as it lands.
      group.rotation.set(hop > 0 ? -0.38 * Math.cos(hop * Math.PI) : 0, facing, 0, 'YXZ');
      if (sitting) lookAbout(head, seconds + start, start);
      else head.rotation.set(0, 0, 0);
    }
    for (const { nook, sitting, running, start } of this.squirrels) {
      const t = (seconds + start) % ROUND;
      const pose = squirrelAt(nook, t);
      const seen = pose.out > 0.01 || nook.hide === 0;
      sitting.group.visible = seen && !pose.running;
      running.group.visible = seen && pose.running;
      if (!seen) continue;
      const { group, head } = pose.running ? running : sitting;
      // From one touch of the leaves to the next, so it leaps the dips between crowns.
      const from = nook.foot(...pose.from, seconds);
      const to = nook.foot(...pose.to, seconds);
      const slope = pose.running ? Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z) || 1) : 0;
      group.position.lerpVectors(from, to, pose.hop);
      group.position.y += Math.sin(pose.hop * Math.PI) * BOUND_HEIGHT * nook.size - nook.hide * (1 - pose.out);
      if (pose.running) {
        const nose = pose.diving ? 1.1 * smoothstep(1 - pose.out, 0, 0.35) : -slope * 0.8 - 0.35 * Math.cos(pose.hop * Math.PI) * Math.sign(pose.hop);
        group.rotation.set(nose, pose.facing, 0, 'YXZ');
      } else {
        // It wriggles as it climbs out of the leaves.
        const climbing = Math.sin(Math.PI * smoothstep(pose.out, EYES, 1)) + Math.sin(Math.PI * smoothstep(pose.out, 0, EYES));
        group.rotation.set(0.25 * climbing, pose.facing + 0.2 * climbing * Math.sin(t * 17), 0.12 * climbing * Math.sin(t * 17 + 1), 'YXZ');
        lookAbout(head, t, start);
      }
    }
  }
}
