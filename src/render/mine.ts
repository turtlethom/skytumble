// The mine's pieces on screen (World 10, phase 1, 2026-12-19, the fuse a press; a stand-in look until the timber
// mine's tile sheet): the bomb, a powder crate with a flame on its lid; fuse switches; rubble walls of rough laid
// stone; the blast, with a crater left behind for show; and while a crate is on the board, the tiles its blast
// reaches glowing faintly and what it would break outlined. Phase 2: slingers, a catapult arm on a timber frame
// with its flight line always drawn, the fling, and the 3×1 tunnel blast through rubble.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Blast, Fling, flingPath, holed, tileAt } from '../game/rules';
import { DIR_DELTA, DIRS, Dir, Level, State, Tile } from '../game/types';
import type { SoundId } from '../audio/sfx';

const CRATE = 0.88;
/** A cracked wall's height: a little under a raised wall's (1.92), well over a standing block's middle. */
const WALL_H = 1.6;
const CRATE_Y = CRATE / 2;
const KICK_MS = 300;
const FALL_MS = 800;
const BLAST_MS = 900;
const CRUMBLE_MS = 900;
const WOOD = 0x8a5a32;
// Shared by every blast (2026-12-20, the user on chain reactions' cost): one box for all debris, scaled per
// piece, drawn as one instanced mesh per material per blast; the fireball's spheres.
const BIT = new THREE.BoxGeometry(1, 1, 1);
const BALL = new THREE.SphereGeometry(0.5, 20, 14);
const CORE = new THREE.SphereGeometry(0.3, 16, 12);
let debris: { wood: THREE.MeshStandardMaterial; rock: THREE.MeshStandardMaterial } | null = null;
const debrisMats = () => (debris ??= { wood: new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.9 }), rock: new THREE.MeshStandardMaterial({ color: 0x7d7062, roughness: 0.95, flatShading: true }) });
const STRAP = 0x3b2a1c;
const REACH = 0xff8a2a;
/** Between one mine of a chain and the next. */
const CHAIN_MS = 130;
const HOLE_MS = 900;
/** A charge's island falls away from it in a wave: this long a tile further out. */
const WAVE_MS = 45;
/**
 * A fresh crate waits in the shaft until the blast has cleared, then rises slowly enough to watch (the user,
 * 2026-12-20: at 620 ms with no wait, "you can't even see the bomb popping out animation").
 */
const RISE_DELAY_MS = 750;
/** 1.3 s until the user's "speed up the crate rising animation slightly" (2026-12-20); `crateRise` is timed to it. */
const RISE_MS = 1040;

type Tween = (ms: number, update: (t: number) => void) => Promise<void>;

const easeOut = (t: number) => 1 - (1 - t) ** 2;
/**
 * The crate's sides (the user, 2026-12-19: not "a solid brown square"): planks with seams and grain, a darker
 * frame of battens round the edge, a diagonal brace, nail heads and a stenciled warning band.
 */
function crateSide(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const planks = ['#9a6a3c', '#8d5f34', '#a2723f', '#93653a'];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = planks[i];
    g.fillRect(0, i * 32, 128, 32);
    // Grain: a few faint streaks along each plank.
    g.strokeStyle = 'rgba(60, 36, 18, 0.25)';
    g.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      const y = i * 32 + 7 + k * 9 + ((i * 5 + k * 3) % 4);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(40, y - 2, 80, y + 2, 128, y);
      g.stroke();
    }
  }
  // Seams between the planks.
  g.strokeStyle = '#4a2f1a';
  g.lineWidth = 3;
  for (const y of [32, 64, 96]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  // A diagonal brace, then the frame over its ends.
  g.fillStyle = '#7a4f2b';
  g.save();
  g.translate(64, 64);
  g.rotate(-Math.PI / 4);
  g.fillRect(-90, -9, 180, 18);
  g.strokeStyle = '#4a2f1a';
  g.lineWidth = 2;
  g.strokeRect(-90, -9, 180, 18);
  g.restore();
  g.strokeStyle = '#5c3a20';
  g.lineWidth = 18;
  g.strokeRect(9, 9, 110, 110);
  g.strokeStyle = '#3b2a1c';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 126);
  g.strokeRect(18, 18, 92, 92);
  // Nail heads at the frame's corners and middles.
  g.fillStyle = '#2a2420';
  for (const [x, y] of [[9, 9], [119, 9], [9, 119], [119, 119], [64, 9], [64, 119], [9, 64], [119, 64]]) {
    g.beginPath();
    g.arc(x, y, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A canvas face: the crate's top (a flame mark) or a fuse plate. */
class Face {
  readonly texture: THREE.CanvasTexture;
  private canvas = document.createElement('canvas');
  constructor() {
    this.canvas.width = this.canvas.height = 128;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  crate(): void {
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = '#9a6a3c';
    g.fillRect(0, 0, 128, 128);
    // Planks.
    g.strokeStyle = '#6e4626';
    g.lineWidth = 3;
    for (const y of [32, 64, 96]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
    g.strokeStyle = '#3b2a1c';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 118, 118);
    // A black powder flame stenciled on the lid.
    flame(g, '#2a1a10');
    this.texture.needsUpdate = true;
  }

  fuse(): void {
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#2b2018';
    g.beginPath();
    g.arc(64, 64, 60, 0, Math.PI * 2);
    g.fill();
    // A coiled fuse round a powder flame.
    g.strokeStyle = '#c9a36a';
    g.lineWidth = 7;
    g.beginPath();
    for (let a = 0; a < Math.PI * 3.6; a += 0.1) {
      const r = 52 - a * 1.6;
      const [x, y] = [64 + Math.cos(a - 1.2) * r, 64 + Math.sin(a - 1.2) * r];
      if (a === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.save();
    g.translate(64, 64);
    g.scale(0.55, 0.55);
    g.translate(-64, -64);
    flame(g, '#ffcf6a');
    g.restore();
    this.texture.needsUpdate = true;
  }
}

/**
 * A dispense button's plate (2026-12-20): a square iron plate, apart from the fuse's round one, with a crate
 * stenciled on it and a chevron rising out of it.
 */
export function makeDispenseButton(): THREE.Object3D {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a3632';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#c8c0b2';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 116, 116);
  // The crate: a box with a brace.
  g.fillStyle = '#b07a44';
  g.fillRect(40, 58, 48, 44);
  g.strokeStyle = '#3b2a1c';
  g.lineWidth = 4;
  g.strokeRect(40, 58, 48, 44);
  g.beginPath();
  g.moveTo(42, 100);
  g.lineTo(86, 60);
  g.stroke();
  // Up out of the ground.
  g.strokeStyle = '#ffcf6a';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(44, 44);
  g.lineTo(64, 24);
  g.lineTo(84, 44);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.76), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.6, metalness: 0.4 }));
  base.position.y = 0.035;
  base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.072;
  group.add(base, top);
  return group;
}

/** The powder flame, drawn on a 128-pixel face. */
function flame(g: CanvasRenderingContext2D, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(64, 26);
  g.bezierCurveTo(88, 52, 92, 70, 86, 86);
  g.bezierCurveTo(80, 102, 48, 102, 42, 86);
  g.bezierCurveTo(36, 70, 46, 58, 56, 48);
  g.bezierCurveTo(56, 60, 62, 66, 66, 66);
  g.bezierCurveTo(70, 56, 64, 40, 64, 26);
  g.fill();
}

/** A fuse switch's plate, on its floor tile: a dark disc with a coiled fuse round a powder flame. */
export function makeFusePlate(): THREE.Object3D {
  const face = new Face();
  face.fuse();
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.07, 28), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9 }));
  base.position.y = 0.035;
  base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), new THREE.MeshStandardMaterial({ map: face.texture, roughness: 0.8 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.072;
  g.add(base, top);
  return g;
}

/**
 * A buried mine (the minefield, 2026-12-20; a stand-in until the mine's tile sheet): a domed iron lid flush with
 * the floor, ringed in pale steel, with four bolts and a pressure cap in the middle. It reads apart from a fuse
 * plate (a dark disc with a bright coil and flame) by its pale ring and bolts, in gray too.
 */
export function makeMineLid(): THREE.Object3D {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x34302c, roughness: 0.55, metalness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8b0a2, roughness: 0.45, metalness: 0.6 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 32), steel);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.012;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron);
  dome.scale.y = 0.18;
  dome.position.y = 0.0;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.05, 14), steel);
  cap.position.y = 0.075;
  g.add(rim, dome, cap);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), steel);
    bolt.position.set(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2);
    g.add(bolt);
  }
  g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
  return g;
}

/**
 * A charge (World 10, the charge, 2026-12-20): a crate buried in its island, set apart from a mine's round iron
 * lid by its square: the crate's planked top flush in a dark iron frame, two red straps crossed over it, and a
 * brass detonator cap where they meet, wired to the island. Only the lid shows (the user: "Only the lid").
 */
export function makeChargeLid(): THREE.Object3D {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2824, roughness: 0.6, metalness: 0.45 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 0.85 });
  const seam = new THREE.MeshStandardMaterial({ color: 0x6e4626, roughness: 0.9 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.6 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a24a, roughness: 0.35, metalness: 0.7 });
  for (const [w, d, x, z] of [[0.7, 0.06, 0, -0.32], [0.7, 0.06, 0, 0.32], [0.06, 0.58, -0.32, 0], [0.06, 0.58, 0.32, 0]] as const) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), iron);
    b.position.set(x, 0.02, z);
    g.add(b);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.025, 0.58), wood);
  top.position.y = 0.0125;
  g.add(top);
  for (const z of [-0.145, 0.145]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.028, 0.014), seam);
    line.position.set(0, 0.013, z);
    g.add(line);
  }
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.034, 0.075), red);
    strap.rotation.y = a;
    strap.position.y = 0.02;
    g.add(strap);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 16), brass);
  cap.position.y = 0.05;
  g.add(cap);
  g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
  return g;
}

/**
 * The crate's dispenser (the user, 2026-12-20: a fresh crate "dropping in from a ground dispenser" in place of
 * one falling from the sky): a hatch in place of the floor tile at the crate's start, a timber frame round an
 * open shaft, and two iron shutters that roll back into the frame as a crate rises. `shutters` are scaled along
 * x from their outer edges.
 */
export function makeHatch(floorColor: number): { group: THREE.Group; shutters: THREE.Object3D[] } {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.9 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3e3a36, roughness: 0.6, metalness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1 });
  const none = new THREE.MeshBasicMaterial({ visible: false });
  // The floor's rim round the shaft, a timber lip inside it.
  for (const [w, d, x, z] of [[0.98, 0.04, 0, -0.47], [0.98, 0.04, 0, 0.47], [0.04, 0.9, -0.47, 0], [0.04, 0.9, 0.47, 0]] as const) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), frame);
    b.position.set(x, -0.09, z);
    b.receiveShadow = true;
    g.add(b);
  }
  for (const [w, d, x, z] of [[0.9, 0.05, 0, -0.425], [0.9, 0.05, 0, 0.425], [0.05, 0.8, -0.425, 0], [0.05, 0.8, 0.425, 0]] as const) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), timber);
    b.position.set(x, 0.0, z);
    b.receiveShadow = true;
    g.add(b);
  }
  // The shaft, open at the top: its walls hide a crate on its way up.
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.0, 0.94), [dark, dark, none, dark, dark, dark]);
  shaft.material.forEach((m) => (m.side = THREE.BackSide));
  shaft.position.y = -0.5;
  g.add(shaft);
  const outside = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 0.95), [timber, timber, none, timber, timber, timber]);
  outside.position.y = -0.58;
  g.add(outside);
  const shutters: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.4, -0.015, 0);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.8), iron);
    leaf.position.x = -side * 0.2;
    leaf.receiveShadow = true;
    pivot.add(leaf);
    // Slats across it.
    for (const z of [-0.26, 0, 0.26]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.04), timber);
      slat.position.set(-side * 0.2, 0.02, z);
      pivot.add(slat);
    }
    g.add(pivot);
    shutters.push(pivot);
  }
  return { group: g, shutters };
}

/** Rubble's stone tones: warm greys and browns, mixed stone by stone. */
const RUBBLE_TONES = [0x8a7d6c, 0x7a6e60, 0x9a8b76, 0x6e6458, 0x857565, 0x93887a, 0x75695b];
/**
 * Rock dust settled on the rubble (the user, 2026-12-21, on the tile sheet's open question: green moss read wrong
 * down a mine; Claude's call): pale drifts on the top course and little heaps at the foot, the dust of the blast
 * that brought it down.
 */
const DUST = 0xc4baa8;
const DUST_HEAP = 0xb2a794;
const CRACK = 0x1c1611;
/** The mortar showing between stones: dark, but a stone's shadow, not a hole. */
const MORTAR = 0x4a3f34;

/**
 * Rubble (the user, 2026-12-19: "more defined and natural looking rather than clean stone bricks. i like the
 * stone bricks look, but they look very plain"): courses of rough laid stones, two or three to a course with
 * the joints staggered, each a lumpy box with chipped corners in its own tone, deep dark gaps between them, a
 * jagged crack running down through them, rock dust on top and at the foot, and pebbles round it. The full tile,
 * as a raised wall fills it. One mesh, colored per vertex, so a dozen walls cost a dozen draws.
 *
 * With a piece buried under it (World 10, phase 3, the face settled 2026-12-20 as "glow and tip"): over a switch,
 * its color glows through the joints and down the crack, and its shape is inlaid on top (a disc for a press
 * switch, a cross for a heavy one, corner brackets for a held one); over a fuse, the same in the fuse's amber,
 * with the fuse plate's coil and flame inlaid on top (the user, 2026-12-21, after Mother Lode: a buried fuse
 * showed only small brass tips, unreadable beside the switches' marks), and a brass fuse tip still pokes out of
 * a course on every face, its cord's end glowing.
 */
export interface BuriedMark {
  kind: 'press' | 'heavy' | 'held' | 'fuse';
  /** The switch's group color; unused for a fuse, which glows in FUSE_GLOW. */
  color: number;
}

/** A buried fuse's glow through its rubble: the amber of the fuse plate's coil and its cord's lit end. */
const FUSE_GLOW = 0xffa040;

/** The fuse plate's coil and flame on a clear ground, lit, for the inlay on a buried fuse's rubble. Made once. */
let fuseInlay: THREE.CanvasTexture | undefined;
function fuseInlayTexture(): THREE.CanvasTexture {
  if (fuseInlay) return fuseInlay;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#ffb860';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  for (let a = 0; a < Math.PI * 3.6; a += 0.1) {
    const r = 52 - a * 1.6;
    const [x, y] = [64 + Math.cos(a - 1.2) * r, 64 + Math.sin(a - 1.2) * r];
    if (a === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.save();
  g.translate(64, 64);
  g.scale(0.55, 0.55);
  g.translate(-64, -64);
  flame(g, '#ffd27a');
  g.restore();
  fuseInlay = new THREE.CanvasTexture(c);
  fuseInlay.colorSpace = THREE.SRGBColorSpace;
  fuseInlay.anisotropy = 4;
  return fuseInlay;
}

export function makeCrackedWall(jitter: number, mark?: BuriedMark): THREE.Group {
  const W = 0.98;
  let seed = Math.floor(jitter * 1000) + 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // A small seed's first few draws come out near 0: let them go.
  for (let i = 0; i < 4; i++) rand();
  const parts: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  const paint = (g: THREE.BufferGeometry, hex: number, vary = 0.06, topLift = 0.08): THREE.BufferGeometry => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.computeVertexNormals();
    const n = flat.attributes.position.count;
    const colors = new Float32Array(n * 3);
    const base = new THREE.Color(hex).offsetHSL(0, 0, (rand() - 0.5) * vary * 2);
    const normals = flat.attributes.normal;
    for (let i = 0; i < n; i++) {
      // Faces turned up catch the light: a little paler, as weathered tops are.
      color.copy(base).offsetHSL(0, 0, normals.getY(i) > 0.6 ? topLift : 0);
      colors.set([color.r, color.g, color.b], i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    flat.deleteAttribute('uv');
    return flat;
  };
  /** A rough stone: a subdivided box, its corners chipped in and its faces lumpy. */
  const stone = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => {
    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    const p = g.attributes.position;
    const [hw, hh, hd] = [w / 2, h / 2, d / 2];
    for (let i = 0; i < p.count; i++) {
      let [vx, vy, vz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const corners = (Math.abs(Math.abs(vx) - hw) < 1e-4 ? 1 : 0) + (Math.abs(Math.abs(vy) - hh) < 1e-4 ? 1 : 0) + (Math.abs(Math.abs(vz) - hd) < 1e-4 ? 1 : 0);
      // Corners chipped in hardest, edges a little, face middles bulge or dip.
      const pull = corners === 3 ? 0.03 + rand() * 0.03 : corners === 2 ? 0.008 + rand() * 0.014 : -0.012 + rand() * 0.02;
      const len = Math.hypot(vx / hw, vy / hh, vz / hd) || 1;
      vx -= (vx / hw / len) * pull * Math.min(1, hw * 4);
      vy -= (vy / hh / len) * pull * Math.min(1, hh * 4);
      vz -= (vz / hd / len) * pull;
      p.setXYZ(i, vx, vy, vz);
    }
    g.translate(x, y, z);
    parts.push(paint(g, hex));
  };
  // Courses of uneven heights, the joints staggered as in laid stone.
  const heights = [0.3, 0.26, 0.28, 0.24, 0.22].map((h) => h * (0.85 + rand() * 0.3));
  const scale = (WALL_H - 0.02) / heights.reduce((a, b) => a + b, 0);
  let y = 0.01;
  heights.forEach((ch, c) => {
    const h = ch * scale;
    const count = rand() < 0.45 ? 3 : 2;
    const cuts = count === 2 ? [0, c % 2 ? 0.36 + rand() * 0.12 : 0.52 + rand() * 0.12, 1] : [0, 0.28 + rand() * 0.1, 0.62 + rand() * 0.1, 1];
    for (let k = 0; k < count; k++) {
      const [x0, x1] = [cuts[k], cuts[k + 1]];
      const tone = RUBBLE_TONES[Math.floor(rand() * RUBBLE_TONES.length)];
      // Deep gaps between stones: the dark core shows through every joint.
      stone((x1 - x0) * W - 0.025, h - 0.025, W - 0.01 - rand() * 0.04, -W / 2 + ((x0 + x1) / 2) * W, y + h / 2, (rand() - 0.5) * 0.03, tone);
    }
    y += h;
  });
  // The dark core between the stones, its top under the top course's. Over a buried switch it takes only a hint
  // of the switch's color, unlit (the user, 2026-12-20: the all-glowing core made the wall "so orange"; it should
  // look like the wall, with the crack and the inlay saying something is underneath).
  const glows = !!mark;
  const hue = mark ? (mark.kind === 'fuse' ? FUSE_GLOW : mark.color) : 0;
  const glow: THREE.BufferGeometry[] = [];
  const core = new THREE.BoxGeometry(W - 0.06, WALL_H - 0.06, W - 0.06).translate(0, (WALL_H - 0.06) / 2, 0);
  parts.push(paint(core, glows ? new THREE.Color(MORTAR).lerp(new THREE.Color(hue), 0.22).getHex() : MORTAR, 0, 0));
  // A jagged crack down the faces, zigzagging through the stones: thin dark slivers just proud of them.
  for (const face of [0, 1, 2, 3]) {
    let cx = (rand() - 0.5) * 0.4;
    let cy = WALL_H - 0.14;
    const segs = 4 + Math.floor(rand() * 2);
    for (let i = 0; i < segs && cy > 0.15; i++) {
      const ny = cy - (0.22 + rand() * 0.18);
      const nx = Math.max(-0.38, Math.min(0.38, cx + (rand() - 0.5) * 0.36));
      const len = Math.hypot(nx - cx, ny - cy);
      const sliver = new THREE.BoxGeometry(0.03, len + 0.01, 0.02);
      sliver.rotateZ(Math.atan2(nx - cx, cy - ny));
      sliver.translate((cx + nx) / 2, (cy + ny) / 2, W / 2 + 0.006);
      sliver.rotateY((face * Math.PI) / 2);
      if (glows) glow.push(sliver);
      else parts.push(paint(sliver, CRACK, 0, 0));
      [cx, cy] = [nx, ny];
    }
  }
  // Rock dust in flat drifts on the top and in heaps at the foot, and pebbles round it.
  const lump = (r: number, x: number, yy: number, z: number, squash: number, hex: number) => {
    const g = new THREE.DodecahedronGeometry(r, 0);
    g.scale(1, squash, 1);
    g.rotateY(rand() * Math.PI);
    g.translate(x, yy, z);
    parts.push(paint(g, hex, 0.08, 0.04));
  };
  for (let i = 0; i < 4; i++) {
    // Over a buried piece, the dust keeps to the corners, clear of what's inlaid on top.
    const [mx, mz] = mark ? [(i % 2 ? 1 : -1) * (0.34 + rand() * 0.06), (i < 2 ? 1 : -1) * (0.34 + rand() * 0.06)] : [(rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7];
    lump(0.09 + rand() * 0.06, mx, WALL_H + 0.002, mz, 0.2, DUST);
  }
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2;
    const side = Math.floor(rand() * 4);
    const along = (rand() - 0.5) * 0.9;
    const [px, pz] = side < 2 ? [along, (side ? 1 : -1) * 0.5] : [(side === 2 ? 1 : -1) * 0.5, along];
    lump(0.04 + rand() * 0.05, px + Math.cos(a) * 0.02, 0.03, pz + Math.sin(a) * 0.02, 0.6, rand() < 0.4 ? DUST_HEAP : RUBBLE_TONES[Math.floor(rand() * RUBBLE_TONES.length)]);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  const wall = new THREE.Group();
  wall.add(mesh);
  if (mark) wall.add(buriedFace(mark, glow));
  return wall;
}

/** What shows of a buried piece on its rubble: the glowing core and crack and the inlay, or the fuse tips. */
function buriedFace(mark: BuriedMark, glow: THREE.BufferGeometry[]): THREE.Object3D {
  const g = new THREE.Group();
  if (mark.kind === 'fuse') {
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: 0.35, metalness: 0.7 });
    const cord = new THREE.MeshStandardMaterial({ color: 0x5a2a1c, roughness: 0.8 });
    const ember = new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xff7a1a, emissiveIntensity: 1.4 });
    const tips: THREE.BufferGeometry[] = [];
    const cords: THREE.BufferGeometry[] = [];
    const embers: THREE.BufferGeometry[] = [];
    for (let face = 0; face < 4; face++) {
      // A brass ferrule poking out of the second course, a short cord bent down out of it, a glowing end.
      const y = 0.55 + (face % 2) * 0.12;
      const x = face % 2 ? 0.16 : -0.14;
      tips.push(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 14).rotateX(Math.PI / 2).translate(x, y, 0.53).rotateY((face * Math.PI) / 2));
      tips.push(new THREE.TorusGeometry(0.08, 0.018, 6, 14).translate(x, y, 0.6).rotateY((face * Math.PI) / 2));
      cords.push(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 8).rotateX(-0.9).translate(x, y - 0.05, 0.66).rotateY((face * Math.PI) / 2));
      embers.push(new THREE.SphereGeometry(0.035, 10, 8).translate(x, y - 0.11, 0.71).rotateY((face * Math.PI) / 2));
    }
    for (const [geos, mat] of [[tips, brass], [cords, cord], [embers, ember]] as const) {
      const m = new THREE.Mesh(mergeGeometries(geos)!, mat);
      m.castShadow = true;
      g.add(m);
    }
    // As over a switch: the crack lit in the fuse's amber, and on top, in a dark bed, the fuse plate's own mark.
    const amber = new THREE.Color(FUSE_GLOW);
    const lit = new THREE.MeshStandardMaterial({ color: amber, emissive: amber, emissiveIntensity: 0.6, roughness: 0.5 });
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.03, 24).translate(0, WALL_H + 0.005, 0), new THREE.MeshStandardMaterial({ color: CRACK, roughness: 1 }));
    bed.receiveShadow = true;
    const map = fuseInlayTexture();
    const icon = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 28),
      new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.7, transparent: true, roughness: 0.5 }),
    );
    icon.rotation.x = -Math.PI / 2;
    icon.position.y = WALL_H + 0.022;
    g.add(bed, icon, new THREE.Mesh(mergeGeometries(glow)!, lit));
    return g;
  }
  const color = new THREE.Color(mark.color);
  const lit = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.5 });
  // The inlay on top: the switch's own shape, in its color, set in a dark bed.
  const inlay: THREE.BufferGeometry[] = [];
  const top = WALL_H + 0.025;
  if (mark.kind === 'press') inlay.push(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 24).translate(0, top, 0));
  else if (mark.kind === 'heavy') for (const a of [Math.PI / 4, -Math.PI / 4]) inlay.push(new THREE.BoxGeometry(0.5, 0.04, 0.12).rotateY(a).translate(0, top, 0));
  else {
    inlay.push(new THREE.BoxGeometry(0.28, 0.04, 0.28).translate(0, top, 0));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      inlay.push(new THREE.BoxGeometry(0.14, 0.04, 0.04).translate(sx * 0.21, top, sz * 0.25));
      inlay.push(new THREE.BoxGeometry(0.04, 0.04, 0.14).translate(sx * 0.25, top, sz * 0.21));
    }
  }
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.03, 24).translate(0, WALL_H + 0.005, 0), new THREE.MeshStandardMaterial({ color: CRACK, roughness: 1 }));
  bed.receiveShadow = true;
  const shape = new THREE.Mesh(mergeGeometries(inlay)!, lit);
  const core = new THREE.Mesh(mergeGeometries(glow)!, lit);
  g.add(bed, shape, core);
  return g;
}

/** How a slinger is turned: its frame is built flinging along +x. */
const SLING_YAW: Record<Dir, number> = { right: 0, up: Math.PI / 2, left: Math.PI, down: -Math.PI / 2 };
/** The arm's angle about its axle: cocked back low, and thrown forward past upright. */
const ARM_COCKED = 0.42;
const ARM_THROWN = -1.9;
const FLING_MS = 200;
/**
 * The flight (the user, 2026-12-20: the loading is fine, the crate in the air should travel faster, and a bit
 * straighter, keeping some of the arc): about half the old 200 ms + 70 a tile, with a lower peak.
 */
/** The height of the burst a slinger's line marks on a wall it hits: low enough for the low stone's face. */
const WALL_BURST_Y = 0.28;
const FLY_MS = 110;
const FLY_MS_PER_TILE = 32;
const FLY_PEAK = 0.7;
const FLY_PEAK_PER_TILE = 0.06;
const FLIGHT = 0xffc46b;

/**
 * A slinger (phase 2; the user: "it shouldn't look like a launch pad"): a low timber frame along its way, two
 * uprights with a crossbar the arm stops against, and the arm on its axle, cocked back, a cup at its end.
 * Built flinging along +x; `arm` is the part that swings.
 */
export function makeSlinger(dir: Dir): { group: THREE.Group; arm: THREE.Group } {
  const g = new THREE.Group();
  const timber = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3d3d42, roughness: 0.5, metalness: 0.6 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    return b;
  };
  // Two rails along the way, joined by sleepers.
  for (const z of [-0.3, 0.3]) box(0.9, 0.1, 0.1, dark, 0, 0.05, z);
  for (const x of [-0.36, 0.36]) box(0.1, 0.08, 0.7, dark, x, 0.08, 0);
  // Uprights at the front, a crossbar the thrown arm stops on, braces back to the rails.
  for (const z of [-0.3, 0.3]) {
    box(0.1, 0.78, 0.1, timber, 0.16, 0.44, z);
    const brace = box(0.08, 0.5, 0.08, timber, -0.02, 0.28, z);
    brace.rotation.z = -0.75;
  }
  box(0.1, 0.1, 0.72, timber, 0.16, 0.86, 0);
  // The axle, low between the uprights, and the arm on it.
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), iron);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0.16, 0.3, 0);
  g.add(axle);
  const arm = new THREE.Group();
  arm.position.set(0.16, 0.3, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.1), timber);
  beam.position.x = -0.35;
  beam.castShadow = true;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.1, 12, 1, true), iron);
  cup.position.set(-0.68, 0.06, 0);
  (cup.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), iron);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-0.68, 0.015, 0);
  arm.add(beam, cup, floor);
  arm.rotation.z = ARM_COCKED;
  g.add(arm);
  g.rotation.y = SLING_YAW[dir];
  return { group: g, arm };
}

interface Slinger {
  x: number;
  y: number;
  dir: Dir;
  arm: THREE.Group;
  /** Its flight line on the board, and what the line was built for (rebuilt only when that changes). */
  line: THREE.Mesh | null;
  key: string;
}

interface Crack {
  index: number;
  x: number;
  y: number;
  wall: THREE.Object3D;
  /** The tile's group, where the crumbling chunks go. */
  tile: THREE.Object3D;
}

export class MineView {
  readonly group = new THREE.Group();
  private crate = new THREE.Group();
  private face = new Face();
  private reach: THREE.Mesh[] = [];
  private outlines: THREE.Mesh[] = [];
  private craters: THREE.Mesh[] = [];
  private cracks: Crack[] = [];
  private slingers: Slinger[] = [];
  private lineMat = new THREE.MeshBasicMaterial({ color: FLIGHT, transparent: true, opacity: 0.75, depthWrite: false });
  private shards: THREE.Object3D[] = [];
  private flash = new THREE.PointLight(0xff9a40, 0, 6);
  /** The blast that has the light: the latest one. */
  private flashBy = 0;
  private warm: THREE.InstancedMesh[] = [];
  private epoch = 0;
  private shown: State['bomb'];
  /** A crate flung to a stop, still in the air: its stand-in, until it lands. */
  /** The minefield: each mine's lid, and the tiles a blast can blow out, by cell. */
  private mines: { index: number; x: number; y: number; lid: THREE.Object3D }[] = [];
  /** The charges' lids (World 10, the charge). */
  private charges: { x: number; y: number; lid: THREE.Object3D }[] = [];
  private cells = new Map<number, THREE.Object3D>();
  private shutters: THREE.Object3D[] = [];
  /** Bumped when anything else takes the crate over (a kick, a blast, a fall), so a rise in progress stops. */
  private riseId = 0;
  private introRose = false;

  constructor(
    private level: Level,
    private tween: Tween,
    private sound: (id: SoundId, delay?: number, rate?: number) => void,
  ) {
    const wood = new THREE.MeshStandardMaterial({ map: crateSide(), roughness: 0.85 });
    const strap = new THREE.MeshStandardMaterial({ color: STRAP, roughness: 0.6, metalness: 0.3 });
    this.face.crate();
    const lid = new THREE.MeshStandardMaterial({ map: this.face.texture, roughness: 0.8 });
    // The box's top face carries the lid; the other faces are plain wood.
    const body = new THREE.Mesh(new THREE.BoxGeometry(CRATE, CRATE, CRATE), [wood, wood, lid, wood, wood, wood]);
    body.castShadow = body.receiveShadow = true;
    this.crate.add(body);
    // Iron bands round it near two edges, clear of the braces.
    for (const along of [-0.33, 0.33]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(CRATE + 0.02, CRATE + 0.02, 0.05), strap);
      band.position.z = along;
      this.crate.add(band);
    }
    // A short fuse on top.
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: 0.9 }));
    fuse.position.set(0.31, CRATE / 2 + 0.08, -0.31);
    this.crate.add(fuse);
    this.group.add(this.crate);
    // The blasts' one light, on the board from the start and dark between blasts: a light added per blast
    // changes the scene's light count, and three.js recompiles every lit material for it, a stutter on each
    // blast of a chain.
    this.flash.position.y = 1;
    this.group.add(this.flash);
    // The debris's instanced shaders, compiled with the board (`renderer.compile` sees only what shows), then
    // hidden once the intro starts: the first blast mustn't compile them.
    const mats = debrisMats();
    this.warm = [mats.wood, mats.rock].map((m) => {
      const k = new THREE.InstancedMesh(BIT, m, 1);
      k.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0));
      k.frustumCulled = false;
      this.group.add(k);
      return k;
    });
    const glow = new THREE.MeshBasicMaterial({ color: REACH, transparent: true, opacity: 0.32, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), glow);
      q.rotation.x = -Math.PI / 2;
      q.visible = false;
      this.group.add(q);
      this.reach.push(q);
      const ring = new THREE.Mesh(squareRing(0.5, 0.06), new THREE.MeshBasicMaterial({ color: REACH, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.group.add(ring);
      this.outlines.push(ring);
    }
  }

  /** A slinger built with its tile; its arm swings when it flings. */
  addSlinger(x: number, y: number, dir: Dir, arm: THREE.Group): void {
    this.slingers.push({ x, y, dir, arm, line: null, key: '' });
  }

  /**
   * Each slinger's flight line, always drawn (the second grilling): dashes along the floor from the slinger
   * to where a bomb flung now would end, with a mark there: a burst at rubble or on a wall it would blow up against,
   * an arrow on past the board's edge. The block in the way ends it beside the block.
   */
  private showLines(state: State): void {
    const { bomb: _b, ...board } = state;
    for (const s of this.slingers) {
      s.arm.rotation.z = ARM_COCKED;
      const f = flingPath(holed(this.level, state), board, s);
      const key = f ? `${f.to.x},${f.to.y},${f.end}` : '-';
      if (key === s.key) continue;
      s.key = key;
      s.line?.removeFromParent();
      s.line?.geometry.dispose();
      s.line = null;
      if (!f) continue;
      const { dx, dy } = DIR_DELTA[f.dir];
      const parts: THREE.BufferGeometry[] = [];
      const along = Math.abs(f.to.x - s.x) + Math.abs(f.to.y - s.y);
      // At rubble or off the map the line runs to the edge of the last tile; to the block or a wall, onto the tile before.
      const length = f.end === 'rubble' || f.end === 'lost' ? along - 0.5 : along;
      for (let t = 0.55; t < length - 0.05; t += 0.28) {
        const d = new THREE.PlaneGeometry(0.16, 0.06);
        d.rotateX(-Math.PI / 2);
        d.rotateY(Math.atan2(-dy, dx));
        d.translate(s.x + dx * t, 0.045, s.y + dy * t);
        parts.push(d);
      }
      const [ex, ey] = [s.x + dx * length, s.y + dy * length];
      if (f.end === 'block') {
        const r = new THREE.RingGeometry(0.16, 0.22, 20);
        r.rotateX(-Math.PI / 2);
        r.translate(ex, 0.046, ey);
        parts.push(r);
      } else if (f.end === 'rubble' || f.end === 'wall') {
        // A burst on the face of what it hits, toward the slinger: it blows up there (a wall, 2026-12-20).
        const star = burstShape();
        star.rotateY(Math.atan2(-dx, -dy));
        const face = f.end === 'wall' ? 0.47 : -0.03;
        star.translate(ex + dx * face, f.end === 'wall' ? WALL_BURST_Y : 0.9, ey + dy * face);
        parts.push(star);
      } else {
        const a = arrowShape();
        a.scale(0.8, 0.8, 1);
        a.rotateX(-Math.PI / 2);
        a.rotateY(Math.atan2(-dy, dx));
        a.translate(ex - dx * 0.1, 0.046, ey - dy * 0.1);
        parts.push(a);
      }
      if (!parts.length) continue;
      const m = new THREE.Mesh(mergeGeometries(parts.map((p) => p.index ? p.toNonIndexed() : p))!, this.lineMat);
      m.renderOrder = 2;
      this.group.add(m);
      s.line = m;
    }
  }

  /**
   * The kick into a slinger and the fling, played on a stand-in copy of the crate, so that a fling into nothing
   * can play on while the block moves (the user, 2026-12-19; main.ts waits for one that hits something): the
   * real crate is free for a fresh one dropping in.
   * The arm swings over and the crate arcs along its line. At rubble, a wall or the block, `atEnd` plays the blast as
   * it gets there; lost, it flies on off the board and falls. Resolves when it gets where it's going.
   */
  async fling(kick: { from: { x: number; y: number }; to: { x: number; y: number } }, f: Fling, atEnd?: () => void): Promise<void> {
    const epoch = this.epoch;
    this.stopRise();
    const ghost = this.crate.clone();
    ghost.visible = true;
    ghost.scale.setScalar(1);
    ghost.rotation.set(0, 0, 0);
    ghost.position.set(kick.from.x, CRATE_Y, kick.from.y);
    this.group.add(ghost);
    this.shards.push(ghost);
    this.crate.visible = false;
    this.shown = undefined;
    const gone = () => epoch !== this.epoch || !ghost.parent;
    this.sound('crateKick');
    await this.tween(KICK_MS * 0.7, (t) => {
      if (gone()) return;
      const k = easeOut(t);
      ghost.position.set(kick.from.x + (kick.to.x - kick.from.x) * k, CRATE_Y, kick.from.y + (kick.to.y - kick.from.y) * k);
    });
    if (gone()) return;
    const s = this.slingers.find((k) => k.x === f.from.x && k.y === f.from.y);
    this.sound('fling');
    const tiles = Math.abs(f.to.x - f.from.x) + Math.abs(f.to.y - f.from.y);
    const peak = FLY_PEAK + tiles * FLY_PEAK_PER_TILE;
    if (s) {
      void this.tween(FLING_MS, (t) => {
        if (epoch === this.epoch) s.arm.rotation.z = ARM_COCKED + (ARM_THROWN - ARM_COCKED) * easeOut(t);
      }).then(() =>
        // The arm settles back, cocked for the next one.
        this.tween(500, (t) => {
          if (epoch === this.epoch) s.arm.rotation.z = ARM_THROWN + (ARM_COCKED - ARM_THROWN) * t;
        }),
      );
    }
    await this.tween(FLY_MS + FLY_MS_PER_TILE * tiles, (k) => {
      if (gone()) return;
      ghost.position.set(f.from.x + (f.to.x - f.from.x) * k, CRATE_Y + 0.3 + peak * 4 * k * (1 - k), f.from.y + (f.to.y - f.from.y) * k);
      ghost.rotation.set((f.to.y - f.from.y) * k * 0.6, 0, -(f.to.x - f.from.x) * k * 0.6);
    });
    if (gone()) return;
    if (f.end === 'lost') {
      const { dx, dy } = DIR_DELTA[f.dir];
      this.tumble(ghost, dx * 2, dy * 2);
      return;
    }
    ghost.removeFromParent();
    atEnd?.();
  }

  /** A cracked wall built with its tile, so it rises in with the island. */
  addCrack(index: number, x: number, y: number, tile: THREE.Object3D, wall: THREE.Object3D): void {
    this.cracks.push({ index, x, y, wall, tile });
  }

  /** A mine built with its tile: its lid. */
  addMine(index: number, x: number, y: number, lid: THREE.Object3D): void {
    this.mines.push({ index, x, y, lid });
  }

  /** A charge built with its tile: its lid. */
  addCharge(x: number, y: number, lid: THREE.Object3D): void {
    this.charges.push({ x, y, lid });
  }

  /**
   * A tile in some mine's cross, which a blast blows out. Nothing marks it (the user, 2026-12-20: marks on the
   * tiles a mine would take were "way too obvious and too physical"; a full outline of each cross before them
   * was a lattice): the lid alone shows a mine, and How To Play teaches its cross.
   */
  addCell(x: number, y: number, tile: THREE.Object3D): void {
    this.cells.set(y * this.level.width + x, tile);
  }

  /** The dispenser's shutters, built with its tile. */
  addHatch(shutters: THREE.Object3D[]): void {
    this.shutters = shutters;
  }

  /** The tiles blown out and the mines gone off, as a state has them. */
  private showField(state: State): void {
    const board = holed(this.level, state);
    for (const [i, obj] of this.cells) {
      obj.visible = tileAt(board, i % this.level.width, Math.floor(i / this.level.width)) !== Tile.Empty;
      obj.rotation.set(0, 0, 0);
    }
    for (const m of this.mines) m.lid.visible = !(((state.blown ?? 0) >> m.index) & 1);
    for (const c of this.charges) c.lid.visible = !state.dropped?.includes(c.y * this.level.width + c.x);
  }

  /** The board as a state has it: the crate, the open walls, the reach. No animation. */
  sync(state: State): void {
    this.epoch++;
    for (const s of this.shards) s.removeFromParent();
    this.shards = [];
    for (const c of this.cracks) {
      c.wall.visible = !(((state.opened ?? 0) >> c.index) & 1);
      c.wall.position.set(0, 0, 0);
      c.wall.scale.setScalar(1);
    }
    // Craters are only for show: they go when the board is back to its start (a restart).
    if (!state.opened && (state.stones?.length ?? 0) === (this.level.stones?.length ?? 0) && state.bomb?.x === this.level.bomb?.x && state.bomb?.y === this.level.bomb?.y) this.clearCraters();
    this.riseId++;
    this.flash.intensity = 0;
    this.place(state.bomb);
    this.showField(state);
    this.openShutters(0);
    this.showReach(state);
  }

  /** Where the crate stands, and its lid: hidden while a fresh one waits. */
  private place(bomb: State['bomb']): void {
    this.shown = bomb;
    this.crate.visible = !!bomb;
    if (!bomb) return;
    this.crate.position.set(bomb.x, CRATE_Y, bomb.y);
    this.crate.rotation.set(0, 0, 0);
    this.crate.scale.setScalar(1);
  }

  /**
   * The crate's reach, always shown while it's on the board (the fuse is a press since 2026-12-19, so there's
   * no held moment to wait for): its four tiles glow faintly, and what a blast would break is outlined.
   */
  showReach(state: State): void {
    this.showLines(state);
    const b = state.bomb;
    const board = holed(this.level, state);
    DIRS.forEach((d, i) => {
      const q = this.reach[i];
      const ring = this.outlines[i];
      q.visible = ring.visible = false;
      if (!b) return;
      const [x, y] = [b.x + DIR_DELTA[d].dx, b.y + DIR_DELTA[d].dy];
      const t = x >= 0 && y >= 0 && x < this.level.width && y < this.level.height ? board.tiles[y * this.level.width + x] : Tile.Empty;
      const crack = t === Tile.Cracked && !(((state.opened ?? 0) >> this.level.groups[y * this.level.width + x]) & 1);
      const stone = !!state.stones?.includes(y * this.level.width + x);
      q.visible = t !== Tile.Empty || crack;
      // Over a fuse, above its plate.
      q.position.set(x, crack ? 0.9 : t === Tile.Fuse ? 0.085 : 0.06, y);
      if (crack || stone) {
        ring.visible = true;
        ring.position.set(x, crack ? 0.92 : 0.76, y);
      }
    });
  }

  hideReach(): void {
    for (const q of [...this.reach, ...this.outlines]) q.visible = false;
  }

  /**
   * The crate rises out of its dispenser as the block drops in at the level's start (`intro`), `t` from 0 to 1:
   * the shutters roll back, it comes up, and they close under it.
   */
  introDrop(t: number): void {
    for (const k of this.warm) k.visible = false;
    if (!this.shown) return;
    if (t === 0) this.introRose = false;
    if (t < 1) return this.hideUntilRise();
    // Once the block has landed, the crate comes up out of the ground.
    if (!this.introRose) (this.introRose = true), void this.drop(this.shown, 150);
  }

  /**
   * The crate isn't seen until it comes up: from the board's build to its rise in the intro, and while a fresh one
   * waits in the shaft (the user, 2026-12-20: on a level's load it showed, blinked out, then rose, since the tiles
   * rise in from far below and the crate waiting under the floor hung in the air over them).
   */
  hideUntilRise(): void {
    if (!this.shown) return;
    this.rise(0);
    this.crate.visible = false;
  }

  /** The shutters open by `k`, 0 shut to 1 rolled back into the frame. */
  private openShutters(k: number): void {
    for (const s of this.shutters) s.scale.x = 1 - 0.92 * k;
  }

  /** The crate on its way up out of the shaft, `k` from 0 (shut, the crate below) to 1 (up, shut under it). */
  private rise(k: number): void {
    const open = k < 0.2 ? k / 0.2 : k > 0.85 ? (1 - k) / 0.15 : 1;
    this.openShutters(open);
    const up = Math.min(Math.max((k - 0.15) / 0.65, 0), 1);
    // Up past the floor with a little overshoot, then settling onto the shut shutters.
    const e = up < 1 ? 1 - (1 - up) ** 3 : 1;
    this.crate.position.y = CRATE_Y - (CRATE + 0.05) * (1 - e) + Math.sin(up * Math.PI) * 0.06;
  }

  /** The bomb, kicked: it slides a tile, as a stone does; lost, it slides on and falls. */
  async kick(from: { x: number; y: number }, to: { x: number; y: number }, lost: boolean): Promise<void> {
    const epoch = this.epoch;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    this.stopRise();
    this.sound('crateKick');
    await this.tween(KICK_MS, (t) => {
      if (epoch !== this.epoch) return;
      const k = easeOut(t);
      this.crate.position.set(from.x + dx * k, CRATE_Y, from.y + dy * k);
    });
    if (epoch !== this.epoch) return;
    if (lost) await this.fallAway(dx, dy);
  }

  /**
   * Over an edge or into a gap: a copy of the crate tumbles down out of sight while play goes on (the crate
   * itself is free at once, for the fresh one that drops in).
   */
  private fallAway(dx: number, dy: number): Promise<void> {
    this.stopRise();
    const ghost = this.crate.clone();
    this.group.add(ghost);
    this.shards.push(ghost);
    this.crate.visible = false;
    this.shown = undefined;
    this.tumble(ghost, dx, dy);
    return Promise.resolve();
  }

  /** A copy of the crate tumbling down out of sight. */
  private tumble(ghost: THREE.Object3D, dx: number, dy: number): void {
    const epoch = this.epoch;
    const start = ghost.position.clone();
    this.sound('crateLost');
    void this.tween(FALL_MS, (t) => {
      if (epoch !== this.epoch) return;
      ghost.position.set(start.x + dx * t * 0.5, start.y - 12 * t * t, start.z + dy * t * 0.5);
      ghost.rotation.set(dy * t * 2.6, 0, -dx * t * 2.6);
      if (t === 1) ghost.removeFromParent();
    });
  }

  /** A press took the floor from under it. */
  sink(): Promise<void> {
    return this.fallAway(0, 0);
  }

  /**
   * A fresh bomb rises out of the dispenser at its start (2026-12-20: it used to drop in from the sky). After a
   * blast it waits for the smoke to clear; a button pressed with the board quiet raises it almost at once.
   */
  async drop(at: { x: number; y: number }, delay = RISE_DELAY_MS): Promise<void> {
    const epoch = this.epoch;
    const id = ++this.riseId;
    this.place({ ...at });
    this.hideUntilRise();
    await new Promise((r) => window.setTimeout(r, delay));
    if (epoch !== this.epoch || id !== this.riseId) return;
    this.crate.visible = true;
    // One clip timed to the rise: the shutters, the lift, the crate settling (the user, 2026-12-20: it should have a sound).
    this.sound('crateRise');
    await this.tween(RISE_MS, (t) => {
      if (epoch !== this.epoch || id !== this.riseId) return;
      this.rise(t);
    });
  }

  /** Something else takes the crate over: a rise in progress stops, and it's up, the shutters shut under it. */
  private stopRise(): void {
    this.riseId++;
    if (this.shown) this.crate.visible = true;
    this.openShutters(0);
    this.crate.position.y = CRATE_Y;
  }

  /**
   * The minefield's part of a move: each mine that went off, in the order the chain reached them, a beat apart.
   * A mine's lid goes up in a blast as the crate's does (without a crater: its cross drops away, tile by tile);
   * a crate the chain reached goes off where it stands. Resolves as the blast that throws the block fires, or as
   * the last one does: the throw or the fall starts then, and the rest plays on.
   */
  async mineBlasts(blasts: Blast[], stoneShattered: (c: { x: number; y: number }) => void): Promise<void> {
    const epoch = this.epoch;
    for (const [k, b] of blasts.entries()) {
      if (epoch !== this.epoch) return;
      if (k) await new Promise((r) => window.setTimeout(r, CHAIN_MS));
      if (epoch !== this.epoch) return;
      if (b.holes) {
        const m = (b.charge ? this.charges : this.mines).find((n) => n.x === b.x && n.y === b.y);
        if (m) m.lid.visible = false;
        // A crate kicked onto the mine goes off with it (the user, 2026-12-21: it was left floating over the hole).
        const crateHere = this.crate.visible && Math.round(this.crate.position.x) === b.x && Math.round(this.crate.position.z) === b.y;
        if (crateHere) {
          this.stopRise();
          this.hideReach();
          this.crate.visible = false;
          this.shown = undefined;
        }
        void this.blast(b, stoneShattered, false, k);
        // A charge's island falls away in a wave out from it, a beat a tile (the user: the blast "fun to watch").
        for (const h of b.holes) this.blowOut(h.x, h.y, b, b.charge ? WAVE_MS * (Math.abs(h.x - b.x) + Math.abs(h.y - b.y)) : 0);
      } else void this.blast(b, stoneShattered, true);
      if (b.launch) return;
    }
  }

  /** A tile in a mine's cross blown out: it drops away tumbling, away from the mine, and is gone. */
  private blowOut(x: number, y: number, from: { x: number; y: number }, delay = 0): void {
    const obj = this.cells.get(y * this.level.width + x);
    this.craters = this.craters.filter((c) => (Math.round(c.position.x) === x && Math.round(c.position.z) === y ? (c.removeFromParent(), false) : true));
    if (!obj) return;
    const epoch = this.epoch;
    if (delay) {
      window.setTimeout(() => epoch === this.epoch && this.blowOut(x, y, from), delay);
      return;
    }
    const [dx, dy] = [Math.sign(x - from.x), Math.sign(y - from.y)];
    const y0 = obj.position.y;
    const spin = (Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) - 0.5;
    void this.tween(HOLE_MS, (t) => {
      if (epoch !== this.epoch) return;
      obj.position.y = y0 + 1.2 * t - 14 * t * t;
      obj.rotation.set(dy * t * 2 + spin * t, 0, -dx * t * 2 + spin * t);
      if (t === 1) {
        obj.visible = false;
        obj.position.y = y0;
        obj.rotation.set(0, 0, 0);
      }
    });
  }

  /**
   * The blast: a flash and a fireball, smoke, the crate in splinters, cracked walls tumbling apart and stones
   * shattering, and a scorched crater left on the floor. Resolves at once, so the throw (if any) starts with
   * the fireball; the rest plays on.
   */
  async blast(b: Blast, stoneShattered: (c: { x: number; y: number }) => void, own = true, chain = 0): Promise<void> {
    const epoch = this.epoch;
    // A flung crate's blast (`own` false) is its stand-in's: the crate on the board may be a fresh one by now.
    if (own) {
      this.stopRise();
      this.hideReach();
      this.crate.visible = false;
      this.shown = undefined;
    }
    // A charge drops its island, a mine is smaller and higher, a step higher each down a chain; anything else is a crate.
    if (b.charge) this.sound('chargeDrop');
    else if (b.holes) this.sound('mineBlast', 0, Math.min(1.5, 1 + 0.07 * chain));
    else this.sound('crateBlast');
    // A piece buried under rubble it opened glints as the dust clears.
    if (b.opened.some((c) => this.level.cracks?.some((w) => w.x === c.x && w.y === c.y && w.under))) this.sound('unearth', 0.35);
    // An orange shell round a white-hot core, painted over the scene (added light washes out on a bright sky).
    const glow = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    const ball = new THREE.Mesh(BALL, glow(0xff7a1a));
    const core = new THREE.Mesh(CORE, glow(0xfff0b0));
    ball.add(core);
    // A tunnel's fireball sits in the middle of its 3×1, at the rubble, and swells wider.
    const into = b.tunnel ? DIR_DELTA[b.tunnel] : { dx: 0, dy: 0 };
    const [bx, by] = [b.x + into.dx * 0.5, b.y + into.dy * 0.5];
    const big = b.tunnel ? 1.5 : 1;
    ball.position.set(bx, b.tunnel ? 0.8 : 0.4, by);
    const flashId = ++this.flashBy;
    this.flash.position.set(bx, 1, by);
    this.group.add(ball);
    this.shards.push(ball);
    // Splinters of the crate, and chunks of what broke: one instanced mesh each, no shadows.
    type Bit = { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; spin: THREE.Vector3; size: THREE.Vector3 };
    const wood: Bit[] = [];
    const rock: Bit[] = [];
    const spray = (into: Bit[], x: number, y: number, n: number, size: number, up: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 2.5;
        into.push({
          p: new THREE.Vector3(x + (Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.4, y + (Math.random() - 0.5) * 0.5),
          v: new THREE.Vector3(Math.cos(a) * sp, up + Math.random() * 3, Math.sin(a) * sp),
          r: new THREE.Euler(),
          spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
          size: new THREE.Vector3(size * (0.6 + Math.random()), size * (0.5 + Math.random() * 0.6), size * (0.6 + Math.random())),
        });
      }
    };
    spray(wood, bx, by, 14, 0.12, 4);
    for (const c of b.opened) {
      const crack = this.cracks.find((k) => k.x === c.x && k.y === c.y);
      if (crack) crack.wall.visible = false;
      spray(rock, c.x, c.y, 10, 0.2, 2);
    }
    for (const c of b.shattered) {
      stoneShattered(c);
      spray(rock, c.x, c.y, 9, 0.18, 2.5);
    }
    const mats = debrisMats();
    const sets = ([[wood, mats.wood], [rock, mats.rock]] as const).filter(([bits]) => bits.length).map(([bits, mat]) => {
      const mesh = new THREE.InstancedMesh(BIT, mat, bits.length);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.shards.push(mesh);
      return { bits, mesh };
    });
    const place = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const draw = (shrink: number) => {
      for (const { bits, mesh } of sets) {
        bits.forEach((bit, i) => mesh.setMatrixAt(i, place.compose(bit.p, turn.setFromEuler(bit.r), bit.size.clone().multiplyScalar(shrink))));
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    draw(1);
    // No scorch on the hatch: its iron shutters, scorched, read as an open pit.
    const hatch = this.level.bomb && b.x === this.level.bomb.x && b.y === this.level.bomb.y;
    if (!b.tunnel && !b.holes && !hatch) this.crater(b.x, b.y);
    const g = 14;
    let last = 0;
    const flying = this.tween(BLAST_MS + CRUMBLE_MS, (t) => {
      if (epoch !== this.epoch) return;
      const ms = t * (BLAST_MS + CRUMBLE_MS);
      const dt = (ms - last) / 1000;
      last = ms;
      for (const { bits } of sets) {
        for (const bit of bits) {
          if (bit.p.y <= 0.05 && bit.v.y < 0) {
            bit.v.multiplyScalar(0.6);
            bit.v.y = 0;
            bit.p.y = 0.05;
          } else bit.v.y -= g * dt;
          bit.p.addScaledVector(bit.v, dt);
          bit.r.set(bit.r.x + bit.spin.x * dt, bit.r.y + bit.spin.y * dt, bit.r.z + bit.spin.z * dt);
        }
      }
      draw(t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1);
    });
    void flying.then(() => {
      for (const { mesh } of sets) {
        mesh.removeFromParent();
        mesh.dispose();
      }
    });
    const fire = this.tween(BLAST_MS, (t) => {
      if (epoch !== this.epoch) return;
      ball.scale.setScalar((0.4 + 2.6 * easeOut(Math.min(t * 2.5, 1))) * big);
      // Holds full and fiery while it swells, then darkens to a sooty red as it thins.
      (ball.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.min(1, Math.max(0, (1 - t) / 0.6));
      (ball.material as THREE.MeshBasicMaterial).color.setHSL(0.075 - t * 0.06, 1, 0.52 - t * 0.32);
      (core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * 2.5);
      // The latest blast has the light.
      if (flashId === this.flashBy) this.flash.intensity = 40 * Math.max(0, 1 - t * 2);
    });
    void fire.then(() => {
      ball.removeFromParent();
      (ball.material as THREE.Material).dispose();
      (core.material as THREE.Material).dispose();
      if (flashId === this.flashBy) this.flash.intensity = 0;
    });
    // The throw starts with the fireball (the user, 2026-12-19: at the same moment, as if the blast hit the block).
  }

  private crater(x: number, y: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0x120c08, transparent: true, opacity: 0.6, depthWrite: false });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.012 + this.craters.length * 0.001, y);
    this.group.add(m);
    this.craters.push(m);
    // A few pebbles of rubble round it.
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05 + Math.random() * 0.04), new THREE.MeshStandardMaterial({ color: 0x5a4c40, roughness: 1, flatShading: true }));
      const a = Math.random() * Math.PI * 2;
      p.position.set(Math.cos(a) * (0.25 + Math.random() * 0.15), 0.03, Math.sin(a) * (0.25 + Math.random() * 0.15));
      m.add(p);
      p.rotation.x = Math.PI / 2;
    }
  }

  private clearCraters(): void {
    for (const c of this.craters) c.removeFromParent();
    this.craters = [];
  }

  dispose(): void {
    this.epoch++;
    this.group.removeFromParent();
  }
}

function squareRing(half: number, width: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-half, -half);
  s.lineTo(half, -half);
  s.lineTo(half, half);
  s.lineTo(-half, half);
  s.closePath();
  const h = new THREE.Path();
  const i = half - width;
  h.moveTo(-i, -i);
  h.lineTo(-i, i);
  h.lineTo(i, i);
  h.lineTo(i, -i);
  h.closePath();
  s.holes.push(h);
  return new THREE.ShapeGeometry(s);
}

/** A flat eight-pointed burst facing +z, for where a flung bomb will hit rubble. */
function burstShape(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 0.1 : 0.26;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

/** A flat arrow pointing along +x (rotated into place). */
function arrowShape(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.3, -0.08);
  s.lineTo(0.05, -0.08);
  s.lineTo(0.05, -0.2);
  s.lineTo(0.32, 0);
  s.lineTo(0.05, 0.2);
  s.lineTo(0.05, 0.08);
  s.lineTo(-0.3, 0.08);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}
