// The crystal world's pieces on screen (World 11, settled 2026-12-21; DESIGN.md *World 11: the crystal world*), the
// tile sheet's look before any scenery, in pinks and purples running into each other, with rough stone: emitters (a
// broad pink crystal among short shards, a clear point at beam height), receivers (crystals in their switch color growing out
// of a rock, glowing while lit, smoky while dark), mirrors (a thick cut slab, silvered on both faces, set in a rock),
// prisms (one three-sided crystal column straight out of the tile, pointing its way) and crystal walls (a violet block
// of tall shards). A mirror or prism a switch color turns has a line of that color round its foot, as a moving wall
// has. The beams are drawn from the rules' own trace (`traceLight`), redrawn whenever anything moves, with a faint
// trace on the floor under each so its path reads from the tilted camera; a merged beam is thicker and hotter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SoundId, StopSound } from '../audio/sfx';
import { BeamRun, emitterOn, mirrorSlant, prismPoints, traceLight } from '../game/beams';
import { holed, tileAt } from '../game/rules';
import { Level, State, Tile } from '../game/types';

/** A beam's height over the floor: over a lying block (0.98) and a cube, into a standing block (1.96) and a raised wall (1.92). As low as that allows, so mirrors can be short (the user, 2026-12-24). */
export const BEAM_Y = 1.2;
/** How far from a receiver's center its crystal's face stands. */
const GEM_FACE = 0.2;
/** Half a mirror's thickness, and how far short of its middle a beam stops: a strong beam's corners stay inside it. */
const MIRROR_HALF = 0.1;
const MIRROR_TRIM = 0.06;
const TURN_MS = 260;
const GLOW_MS = 220;
/**
 * Light travels (the user, 2026-12-23: "an animation of the laser transitioning on, into the mirrors, and reacting with
 * the crystal"), in tiles a millisecond: slowly enough to watch when an emitter comes on, quickly when a shadow lifts or
 * falls, since the block may be on its way to what the light works. An emitter glows up for a moment before it fires.
 */
const FIRE_SPEED = 0.042;
const RELIGHT_SPEED = 0.1;
const DRAIN_SPEED = 0.12;
const CHARGE_MS = 140;
/** The flash where a beam meets a mirror, and the splinters of light off a receiver as it wakes. */
const FLASH_MS = 260;
const SPARK_MS = 480;
/**
 * A crystal wall evaporating (the user, 2026-12-24: "more of an evaporating effect then a melting effect"): it swells
 * bright white, then comes apart from the top into drifting dust. Each wall touching one that goes starts `CHAIN_MS` later.
 */
const MELT_MS = 850;
const WHITE_PART = 0.36;
const CHAIN_MS = 130;
/** How much of it must be over before the block may roll on: the last grains go while it tips over. */
const CLEAR_PART = 0.85;
const DUST = 110;
const WALL_EMISSIVE = 0x6a48c8;
const SPARKS = 14;
/**
 * Beams: hot pink, as the crystal they come out of, with a pale line down the middle (the user, 2026-12-23: "a
 * different color"; gold washed out on the sky and on orange bridges). Solid, with no haze round it, so two side by
 * side stay two lines. A merged beam is wider and its middle whiter.
 */
const CORE = 0xffe3f4;
const GLOW = 0xff1f9c;
const STRONG_GLOW = 0xe0007f;
const STONE = 0x77708a;
const STUB: Gradient = [0x8f6fe0, 0xd9c4ff];
const PANE_COLOR = 0xffb4e2;
/** Crystals run from one color at the foot to another at the tip. */
const PINK: Gradient = [0x9a4fc4, 0xff9fd6];
/** The clear point a beam leaves an emitter by, pale at its tip. */
const CLEAR: Gradient = [0xff6fc4, 0xfff2fb];
const VIOLET: Gradient = [0x5b35a8, 0xb79bff];
const LILAC: Gradient = [0xc06ad8, 0xffe0f4];
const SLAB: Gradient = [0x6a3fae, 0xf08fd0];
const SILVER = 0xe8eef5;
/** A beam running off the map fades out over this many tiles. */
const FADE_TILES = 1.6;

type Gradient = [foot: number, tip: number];
type Tween = (ms: number, f: (t: number) => void) => Promise<void>;

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
/** The way a beam runs, as a turn about y: DIRS order up, down, left, right, with north as -z. */
const YAW = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];

let mats: Record<string, THREE.Material> | null = null;
const shared = () =>
  (mats ??= {
    stone: new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.9, flatShading: true }),
    // Colored by `shade`; the glow is even, so the feet don't go black in shadow.
    crystal: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xd060b8, emissiveIntensity: 0.16, roughness: 0.18, metalness: 0.05, flatShading: true, transparent: true, opacity: 0.92 }),
    wall: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: WALL_EMISSIVE, emissiveIntensity: 0.18, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.92 }),
    slab: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x9048b0, emissiveIntensity: 0.15, roughness: 0.25, flatShading: true }),
    silver: new THREE.MeshStandardMaterial({ color: SILVER, emissive: 0xbfe6ff, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.6 }),
    lens: new THREE.MeshBasicMaterial({ color: CORE }),
    stub: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x6a48c8, emissiveIntensity: 0.25, roughness: 0.2, flatShading: true }),
    frame: new THREE.MeshStandardMaterial({ color: 0xd9b8ec, emissive: 0x9a6cc8, emissiveIntensity: 0.35, roughness: 0.3 }),
  });

/**
 * A four-sided shaft with its faces square to the grid (the user, 2026-12-22: the crystals "a bit more square"): `half`
 * is half its width at the foot, `top` at the head, as fractions of it; a `cone` closes to a point.
 */
function square(half: number, h: number, top = 1, cone = false): THREE.BufferGeometry {
  const r = half * Math.SQRT2;
  return (cone ? new THREE.ConeGeometry(r, h, 4) : new THREE.CylinderGeometry(r * top, r, h, 4)).rotateY(Math.PI / 4).translate(0, h / 2, 0);
}

/** Color a shape by height: `foot` at y = 0 running to `tip` at y = h. */
function shade(g: THREE.BufferGeometry, h: number, [foot, tip]: Gradient): THREE.BufferGeometry {
  const [a, b, c] = [new THREE.Color(foot), new THREE.Color(tip), new THREE.Color()];
  const at = g.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) c.lerpColors(a, b, Math.min(1, Math.max(0, at.getY(i) / h))).toArray(colors, i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** A rough natural rock, `half` wide and `h` high, sitting flat on the tile; `seed` varies its lumps. */
function rock(half: number, h: number, seed = 0): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    // The same lump for every copy of a corner, so the faces stay joined; pushed out toward the tile's corners.
    const lump = 0.88 + 0.2 * Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 21.7 + seed * 3.1));
    const box = Math.min(1.25, 1 / Math.max(Math.abs(x), Math.abs(z), 0.8));
    at.setXYZ(i, x * half * lump * box, Math.max(0, (y + 0.35) / 1.35) * h * lump, z * half * lump * box);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, shared().stone);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** The line of a switch color round a turning piece's foot, as a moving wall has. */
function band(color: number): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(0.96, 0.07, 0.07).translate(0, 0.035, side * 0.445), new THREE.BoxGeometry(0.07, 0.07, 0.82).translate(side * 0.445, 0.035, 0));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.4 }));
}

/** One four-sided shard: x, z, half width, height, and how far it leans out from the middle. */
type Shard = [number, number, number, number, number];

/** Pointed four-sided shards in one mesh, square to the grid: the crystal walls' and the emitters' shape. */
function cluster(shards: Shard[], twist: number, mat: THREE.Material, colors: Gradient): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z, half, h, lean] of shards) {
    const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-z * lean * 0.35, twist, x * lean * 0.35));
    parts.push(
      square(half, h, 0.82).applyMatrix4(turn).translate(x, 0, z).toNonIndexed(),
      square(half * 0.82, half * 1.5, 1, true).translate(0, h, 0).applyMatrix4(turn).translate(x, 0, z).toNonIndexed(),
    );
  }
  const tallest = Math.max(...shards.map(([, , half, h]) => h + half * 1.2));
  const m = new THREE.Mesh(shade(mergeGeometries(parts), tallest, colors), mat);
  m.castShadow = true;
  return m;
}

/**
 * An emitter: the crystal wall's kin (the user, 2026-12-22, of the first thin pillar: "way too skinny"), told from it
 * by being pink where a wall is violet, one broad crystal standing over short shards where a wall is an even block of
 * tall ones, in a bed of rock, with a clear crystal point on the side it shines from.
 */
export function makeEmitter(dir: number, color: number | null): { group: THREE.Group; mat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.add(rock(0.44, 0.24));
  // One a switch works has that color's line round its foot, as a moving wall has. Its own material: it dims when off.
  if (color !== null) g.add(band(color));
  const mat = (shared().crystal as THREE.MeshStandardMaterial).clone();
  const shards: Shard[] = [
    [0, 0, 0.32, 1.72, 0],
    [-0.29, -0.29, 0.14, 0.72, -0.5],
    [0.29, -0.29, 0.15, 0.52, -0.5],
    [-0.29, 0.29, 0.15, 0.46, -0.5],
    [0.29, 0.29, 0.14, 0.64, -0.5],
  ];
  const crystal = cluster(shards, 0, mat, PINK);
  crystal.position.y = 0.08;
  const face = new THREE.Group();
  face.rotation.y = YAW[dir];
  // Where the beam leaves: clear crystal points growing out of the face, the big one along the beam, the small ones
  // splayed round it (the user, 2026-12-23, of the rimmed lens: "too man-made").
  const points: Shard[] = [
    [0, 0, 0.15, 0.16, 0],
    [0.17, 0.09, 0.075, 0.17, -1.5],
    [-0.16, 0.12, 0.07, 0.14, -1.5],
    [-0.1, -0.17, 0.075, 0.16, -1.5],
    [0.13, -0.15, 0.06, 0.13, -1.5],
  ];
  const lens = cluster(points, 0, mat, CLEAR);
  lens.rotation.z = -Math.PI / 2;
  lens.position.set(0.12, BEAM_Y, 0);
  face.add(lens);
  g.add(crystal, face);
  showEmitter(mat, 0);
  return { group: g, mat };
}

/** An emitter dark (`k` 0), shining (1), or flaring as it fires (over 1). */
function showEmitter(mat: THREE.MeshStandardMaterial, k: number): void {
  mat.color.setScalar(0.5 + 0.5 * Math.min(k, 1));
  mat.emissiveIntensity = 0.22 * k;
}

export interface ReceiverView {
  cell: number;
  gem: THREE.Mesh;
  halo: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  lit: boolean;
  /** How bright it shows now, 0 to 1, so going dark starts from there. */
  shown: number;
  /** Bumped by every change, so an older flare never outruns the light. */
  turn: number;
}

/** A receiver: crystals in its switch color growing out of a rock, the tall one standing in the beam's way. */
export function makeReceiver(color: number): { group: THREE.Group; gem: THREE.Mesh; halo: THREE.Mesh; mat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.add(rock(0.42, 0.62, 1));
  // Dark, they're a dull smoky version of their color; lit, their full color glowing (`CrystalView.sync`).
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.4), vertexColors: true, emissive: color, emissiveIntensity: 0, roughness: 0.3, flatShading: true });
  mat.userData.color = color;
  const shards: Shard[] = [
    // One large crystal with four smaller ones round it (the user, 2026-12-23), splayed out like a natural cluster.
    [0, 0, 0.22, 1.12, 0],
    [-0.19, -0.19, 0.12, 0.62, -5],
    [0.19, -0.19, 0.12, 0.7, -4.5],
    [-0.19, 0.19, 0.12, 0.54, -5.5],
    [0.19, 0.19, 0.12, 0.48, -6],
  ];
  const gem = cluster(shards, 0.2, mat, [0x6c6478, 0xffffff]);
  gem.position.y = 0.36;
  // Lit, a glow round them in their color.
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = BEAM_Y;
  halo.renderOrder = 5;
  g.add(gem, halo);
  return { group: g, gem, halo, mat };
}

/** A mirror: a thick slab of cut crystal, silvered on both faces, set diagonally in a rock; `turn` is what a turn rotates. */
export function makeMirror(color: number | null): { group: THREE.Group; turn: THREE.Group } {
  const g = new THREE.Group();
  g.add(rock(0.36, 0.42, 2));
  if (color !== null) g.add(band(color));
  const turn = new THREE.Group();
  // An upright slab with its top corners cut to a blunt point.
  const slab = (half: number, foot: number, shoulder: number, top: number, depth: number) => {
    const shape = new THREE.Shape([[-half, foot], [half, foot], [half, shoulder], [half * 0.45, top], [-half * 0.45, top], [-half, shoulder]].map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  };
  const body = new THREE.Mesh(shade(slab(0.47, 0.12, 1.32, 1.5, MIRROR_HALF * 2 - 0.02), 1.5, SLAB), shared().slab);
  // Both faces turn a beam, so both are silver, a hair proud of the crystal round them.
  const faces = new THREE.Mesh(slab(0.38, 0.42, 1.27, 1.42, MIRROR_HALF * 2), shared().silver);
  body.castShadow = true;
  turn.add(body, faces);
  g.add(turn);
  return { group: g, turn };
}

/** A mirror's turn about y for its slant: `/` runs from south-west to north-east. */
export const mirrorYaw = (slant: number) => (slant ? -Math.PI / 4 : Math.PI / 4);

/**
 * A prism: one three-sided crystal column straight out of the tile (the user, 2026-12-23: "more crystal and flush"),
 * its point toward its way; `turn` is what a turn rotates.
 */
export function makePrism(color: number | null): { group: THREE.Group; turn: THREE.Group } {
  const g = new THREE.Group();
  if (color !== null) g.add(band(color));
  const turn = new THREE.Group();
  // A triangle with one corner at +x (the point) and its back face toward -x: a three-sided cylinder turned so.
  const tri = (top: number, foot: number, h: number, y: number, x = 0) => new THREE.CylinderGeometry(top, foot, h, 3).rotateY(Math.PI / 2).translate(x, y + h / 2, 0);
  const TOP = 1.42;
  const parts = [tri(0.4, 0.46, TOP, 0), tri(0.3, 0.4, 0.1, TOP)].map((p) => p.toNonIndexed());
  const body = new THREE.Mesh(shade(mergeGeometries(parts), TOP, LILAC), shared().crystal);
  body.castShadow = true;
  // Its way, bright from any camera turn: the pointed edge at beam height, and an arrowhead cut into the top.
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06).rotateY(Math.PI / 4).translate(0.4, BEAM_Y, 0), shared().lens);
  const arrow = new THREE.Mesh(tri(0.2, 0.2, 0.02, TOP + 0.1, 0.05), shared().lens);
  turn.add(body, edge, arrow);
  g.add(turn);
  return { group: g, turn };
}

/**
 * A crystal wall: a full block of tall four-sided shards filling the tile, taller than the beam, squared to the grid
 * (the user, 2026-12-22: "a bit fuller and just a tad more square").
 */
export function makeCrystalWall(jitter: number): { group: THREE.Group; body: THREE.Mesh; mat: THREE.MeshStandardMaterial; gone: { value: number } } {
  const g = new THREE.Group();
  // One big shaft, four at the corners, four between them.
  const shards: Shard[] = [
    [0, 0, 0.24, 1.88, 0],
    [-0.24, -0.24, 0.17, 1.45, 0.5],
    [0.24, -0.24, 0.18, 1.62, -0.4],
    [-0.24, 0.24, 0.17, 1.3, -0.5],
    [0.24, 0.24, 0.19, 1.55, 0.4],
    [0, -0.3, 0.15, 1.2, 0.3],
    [0.3, 0, 0.15, 1.35, -0.3],
    [0, 0.3, 0.16, 1.15, -0.2],
    [-0.3, 0, 0.15, 1.28, 0.2],
  ];
  // Its own material: it whitens, then loses fine grains of itself, the top first.
  const mat = (shared().wall as THREE.MeshStandardMaterial).clone();
  const gone = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGone = gone;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;\nuniform float uGone;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uGone > 0.0) {
          vec3 cell = floor(vGrain * 22.0);
          float grain = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (0.45 * grain + 0.55 * (1.0 - clamp(vGrain.y / 2.1, 0.0, 1.0)) < uGone) discard;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'crystalWall';
  const body = cluster(shards, (jitter - 0.5) * 0.3, mat, VIOLET);
  g.add(body);
  // What's left in the floor: the shards' cut feet, flat enough to roll over. Under the wall until it goes.
  const cuts = shards.map(([x, z, half], n) => new THREE.CylinderGeometry(half * 1.12, half * 1.3, 0.022, 4).rotateY(Math.PI / 4 + (jitter - 0.5) * 0.3 + (n % 3) * 0.12).translate(x, 0.004 + 0.0025 * n, z).toNonIndexed());
  const stub = new THREE.Mesh(shade(mergeGeometries(cuts), 0.04, STUB), shared().stub);
  stub.receiveShadow = true;
  g.add(stub);
  return { group: g, body, mat, gone };
}

/** A light pane's light coming on or going out. */
const PANE_MS = 160;
/** How much of a pane must have filled before it holds the block. */
const PANE_HOLDS = 0.5;

/**
 * A light pane (World 11, 2026-12-24): a slim frame of pale crystal round a gap. Out of the light only the frame shows,
 * so it reads as a hole; under a beam the frame fills with a thick slab of pink light, plainly something to stand on.
 */
export function makePane(): { group: THREE.Group; slab: THREE.Mesh; mat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const bars: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    bars.push(new THREE.BoxGeometry(0.96, 0.09, 0.06).translate(0, -0.05, side * 0.45), new THREE.BoxGeometry(0.06, 0.09, 0.84).translate(side * 0.45, -0.05, 0));
  }
  g.add(new THREE.Mesh(mergeGeometries(bars), shared().frame));
  const mat = new THREE.MeshStandardMaterial({ color: PANE_COLOR, emissive: GLOW, emissiveIntensity: 0.5, roughness: 0.25, transparent: true, opacity: 0.9 });
  // It fills by growing: the world's fades set every material's opacity themselves.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.84).translate(0, -0.08, 0), mat);
  slab.receiveShadow = true;
  slab.visible = false;
  g.add(slab);
  return { group: g, slab, mat };
}

/**
 * A crystal tile (World 11, 2026-12-24), which turns the block to clear crystal and back: a round soft switch by its
 * shape, as it works like one, cut like a gem and pale pink, in a stone ring.
 */
export function makeGemTile(): { group: THREE.Group; gem: THREE.Mesh } {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.43, 0.05, 8).rotateY(Math.PI / 8).translate(0, 0.025, 0), shared().frame);
  ring.receiveShadow = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff9fd6, emissiveIntensity: 0.3, roughness: 0.12, flatShading: true });
  // A brilliant seen from above: a flat table with sloped facets round it.
  const cut = new THREE.CylinderGeometry(0.16, 0.34, 0.08, 8).toNonIndexed().translate(0, 0.08, 0);
  const at = cut.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 3) {
    const c = new THREE.Color([0xffd9f0, 0xe79bd8, 0xfff4fb, 0xc98ae0][Math.floor(i / 6) % 4]);
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  cut.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  cut.computeVertexNormals();
  const gem = new THREE.Mesh(cut, mat);
  gem.receiveShadow = true;
  g.add(ring, gem);
  return { group: g, gem };
}

interface Turner {
  tile: Tile.Mirror | Tile.Prism;
  group: number;
  turn: THREE.Group;
  yaw: number;
}

/** Where each run starts and ends counted in tiles of light still to come, 0 or less where it's there already. */
interface Reach {
  start: number;
  end: number;
}

/**
 * How far light has to travel to each run of `runs`, from the nearest point of `old` it grows out of: a run carrying
 * on where an old one stopped starts there. `charge` is a new emitter's wait. The other way round, it gives how far
 * the dark has to travel along beams that went out.
 */
export function reachOf(runs: BeamRun[], old: BeamRun[], charge: number): Reach[] {
  const out: Reach[] = [];
  const way = (r: BeamRun) => `${r.x0},${r.y0},${Math.sign(r.x1 - r.x0)},${Math.sign(r.y1 - r.y0)},${r.strong}`;
  const length = (r: BeamRun) => Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0);
  const before = new Map(old.map((r) => [way(r), length(r)]));
  for (const r of runs) {
    const len = length(r);
    const had = before.get(way(r));
    const start = had !== undefined ? -had : r.by < 0 ? charge : Math.max(0, out[r.by].end);
    out.push({ start, end: start + len });
  }
  return out;
}

/** The beams as far as their light has got: what's on screen if they're cut before they arrive. */
export function arrived(runs: BeamRun[], reach: Reach[], front: number): BeamRun[] {
  return runs.map((r, i) => {
    if (reach[i].end <= front) return r;
    const len = Math.max(0, front - reach[i].start);
    return { ...r, x1: r.x0 + Math.sign(r.x1 - r.x0) * len, y1: r.y0 + Math.sign(r.y1 - r.y0) * len, edge: false };
  });
}

/**
 * A beam material that shows only the light that has arrived: each point knows how far it is along the way (`aAt`, in
 * tiles), and `front` runs along it. A dying beam's shows only what the dark hasn't reached yet.
 */
function travelling(color: number, opacity: number, front: { value: number }, dying: boolean): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFront = front;
    shader.vertexShader = `attribute float aAt;\nvarying float vAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = aAt;');
    shader.fragmentShader = `uniform float uFront;\nvarying float vAt;\n${shader.fragmentShader}`.replace('void main() {', `void main() {\nif (${dying ? 'vAt < uFront' : 'vAt > uFront'}) discard;`);
  };
  mat.customProgramCacheKey = () => `beam-${dying}`;
  return mat;
}

/** One set of beams: the light there now, or the light going out. */
interface BeamSet {
  group: THREE.Group;
  front: { value: number };
  core: THREE.Material;
  glow: THREE.Material;
  strong: THREE.Material;
  trace: THREE.Material;
}

function beamSet(dying: boolean): BeamSet {
  const front = { value: 0 };
  return {
    group: new THREE.Group(),
    front,
    core: travelling(CORE, 0.95, front, dying),
    glow: travelling(GLOW, 0.88, front, dying),
    strong: travelling(STRONG_GLOW, 0.88, front, dying),
    trace: travelling(GLOW, 0.4, front, dying),
  };
}

interface EmitterView {
  group: number;
  mat: THREE.MeshStandardMaterial;
  on: boolean;
}

/** The crystal pieces of a level and its beams: `sync` redraws the light for a state. */
export class CrystalView {
  readonly group = new THREE.Group();
  private receivers = new Map<number, ReceiverView>();
  private emitters: EmitterView[] = [];
  private walls: { cell: number; body: THREE.Mesh; mat: THREE.MeshStandardMaterial; dust: { value: number }; gone: boolean; turn: number; clearAt: number }[] = [];
  private panes: { cell: number; slab: THREE.Mesh; mat: THREE.MeshStandardMaterial; lit: boolean; shown: number; turn: number; holdsAt: number }[] = [];
  /** The board as it stands, melted walls gone. */
  private board: Level;
  private turners: Turner[] = [];
  private live = beamSet(false);
  private dying = beamSet(true);
  private runs: BeamRun[] = [];
  private reach: Reach[] = [];
  /** Bumped by every change of light, so an older one's animation stops where it is. */
  private turn = 0;
  /** Nothing shines until the board has risen and the block has landed (`ignite`). */
  private waiting = true;
  private last: State | null = null;
  /** Milliseconds until each receiver's color answers the last change of light. */
  private delays = new Map<number, number>();
  /** Sounds still to come, called off if the light changes at a jump (an undo). */
  private pending: StopSound[] = [];

  constructor(
    private level: Level,
    private tween: Tween,
    private heard: (id: SoundId, delay?: number) => StopSound,
  ) {
    this.board = level;
    this.group.add(this.live.group, this.dying.group);
    // One empty beam of each kind, never seen, so the shaders compile with the level and not on the first shot.
    for (const set of [this.live, this.dying]) {
      const g = new THREE.PlaneGeometry(0.01, 0.01);
      g.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array(4).fill(set === this.live ? 1e9 : -1e9), 1));
      this.group.add(new THREE.Mesh(g, set.glow));
    }
  }

  addEmitter(group: number, mat: THREE.MeshStandardMaterial): void {
    this.emitters.push({ group, mat, on: false });
  }

  addReceiver(x: number, y: number, r: { gem: THREE.Mesh; halo: THREE.Mesh; mat: THREE.MeshStandardMaterial }): void {
    this.receivers.set(y * this.level.width + x, { cell: y * this.level.width + x, ...r, lit: false, shown: 0, turn: 0 });
  }

  addWall(x: number, y: number, w: { body: THREE.Mesh; mat: THREE.MeshStandardMaterial; gone: { value: number } }): void {
    this.walls.push({ cell: y * this.level.width + x, body: w.body, mat: w.mat, dust: w.gone, gone: false, turn: 0, clearAt: 0 });
  }

  addPane(x: number, y: number, p: { slab: THREE.Mesh; mat: THREE.MeshStandardMaterial }): void {
    this.panes.push({ cell: y * this.level.width + x, ...p, lit: false, shown: 0, turn: 0, holdsAt: 0 });
  }

  addTurner(tile: Tile.Mirror | Tile.Prism, group: number, turn: THREE.Group): void {
    const t: Turner = { tile, group, turn, yaw: 0 };
    t.yaw = this.yawOf(t, this.level.bridgesOn);
    turn.rotation.y = t.yaw;
    this.turners.push(t);
  }

  /** Whether a level needs one. */
  static wanted(level: Level): boolean {
    return level.tiles.some((t) => t >= Tile.Emitter && t <= Tile.CrystalWall);
  }

  /** How fast the light is travelling now, in tiles a millisecond. */
  private speed = FIRE_SPEED;

  /** The block is sinking into the goal: the light still changes, but without a sound, under the win's own. */
  private quiet = false;

  private sound(id: SoundId, delay?: number): StopSound {
    return this.quiet ? () => {} : this.heard(id, delay);
  }

  /**
   * The block going into the goal (the user, 2026-12-25: "the beams aren't just stuck crossing each other"). As it
   * starts to sink, a crystal block stops splitting the light; once its top is `under` the beam, the beam runs on
   * over the goal as if nothing stood there. Only a picture: the game is won, so nothing melts and no gate moves.
   */
  sink(under: boolean): void {
    const was = this.last;
    if (!was || this.waiting) return;
    this.quiet = true;
    this.sync({ ...was, gem: undefined, block: under ? { ...was.block, o: 'X' } : was.block });
    this.last = was;
  }

  /** The cell where the block stands stopping a beam, or null. */
  private blocked: string | null = null;

  /** The board is set: the emitters that shine from the start fire. */
  ignite(): void {
    if (!this.waiting) return;
    this.waiting = false;
    if (this.last) this.sync(this.last);
  }

  /** How long after the last change of light a color's bridges and walls should answer: when the light, or the dark, gets there. */
  gateDelay(color: number): number {
    return this.delays.get(color) ?? 0;
  }

  private yawOf(t: Turner, bridges: number): number {
    if (t.tile === Tile.Mirror) return mirrorYaw(mirrorSlant(t.group, bridges, this.level.bridgesOn));
    return YAW[prismPoints(t.group, bridges, this.level.bridgesOn)];
  }

  /** Redraw the light for this state: beams, emitters, receivers lit or dark, mirrors and prisms turned. */
  sync(state: State, animate = true): void {
    this.last = state;
    this.delays.clear();
    this.turnPieces(state, animate);
    if (this.waiting) return;
    if (!animate) {
      this.quiet = false;
      for (const stop of this.pending) stop();
      this.pending = [];
    }
    this.board = holed(this.level, state);
    const light = traceLight(this.board, state.block, state.bridges, this.level.bridgesOn, state.gem);
    let [fired, cut] = [false, false];
    for (const e of this.emitters) {
      const on = emitterOn(e.group, state.bridges, this.level.bridgesOn);
      if (on !== e.on) {
        e.on = on;
        if (on) fired = true;
        else cut = true;
        // It glows up, flares as the beam leaves, and settles; going off, it just dims.
        if (animate) void this.tween(CHARGE_MS + GLOW_MS, (t) => e.on === on && showEmitter(e.mat, on ? (t < 0.4 ? 2.6 * (t / 0.4) : 2.6 - 1.6 * easeOut((t - 0.4) / 0.6)) : 1 - easeOut(t)));
      }
      if (!animate) showEmitter(e.mat, on ? 1 : 0);
    }
    if (animate && fired) this.pending.push(this.sound('beamOn'));
    if (animate && cut) this.pending.push(this.sound('beamOff'));

    if (JSON.stringify(light.runs) !== JSON.stringify(this.runs) || !animate) {
      const old = arrived(this.runs, this.reach, this.live.front.value);
      this.runs = light.runs;
      const turn = ++this.turn;
      const speed = (this.speed = fired ? FIRE_SPEED : RELIGHT_SPEED);
      const coming = reachOf(light.runs, old, CHARGE_MS * speed);
      const going = reachOf(old, light.runs, 0);
      this.reach = coming;
      this.draw(this.live, light.runs, coming);
      this.draw(this.dying, animate ? old : [], going);
      const [far, gone] = [Math.max(0, ...coming.map((r) => r.end)) + FADE_TILES, Math.max(0, ...going.map((r) => r.end)) + FADE_TILES];
      this.live.front.value = animate ? 0 : far;
      this.dying.front.value = 0;
      if (animate) {
        void this.tween(far / speed, (t) => turn === this.turn && (this.live.front.value = far * t));
        void this.tween(gone / DRAIN_SPEED, (t) => {
          if (turn !== this.turn) return;
          this.dying.front.value = gone * t;
          if (t === 1) this.draw(this.dying, [], []);
        });
        light.runs.forEach((r, i) => {
          if (coming[i].end <= 0 || r.edge) return;
          const next = light.runs.find((n) => n.by === i);
          if (tileAt(this.board, r.x1, r.y1) === Tile.Mirror && Number.isInteger(r.x1) && Number.isInteger(r.y1) && next) this.flash(splash(r, next), coming[i].end / speed, turn);
        });
      }
      for (const r of this.receivers.values()) {
        const lit = light.litCells.includes(r.cell);
        if (lit === r.lit) continue;
        const color = this.level.groups[r.cell];
        const ends = (runs: BeamRun[], reach: Reach[]) => Math.min(...runs.flatMap((b, i) => (b.y1 * this.level.width + b.x1 === r.cell && Number.isInteger(b.x1) && Number.isInteger(b.y1) ? [Math.max(0, reach[i].end)] : [])));
        const ms = !animate ? 0 : lit ? ends(light.runs, coming) / speed : ends(old, going) / DRAIN_SPEED;
        this.wake(r, lit, Number.isFinite(ms) ? ms : 0, animate);
        if (animate && Number.isFinite(ms)) this.delays.set(color, ms);
      }
    }
    this.soundBlocked(state, light.runs, animate);
    if (!this.quiet) this.meltWalls(animate, light.runs);
    this.lightPanes(animate, light.panes, light.runs);
  }

  /** A beam landing on the block as it stands up into one, or as one is fired at it (the user, 2026-12-24). */
  private soundBlocked(state: State, runs: BeamRun[], animate: boolean): void {
    const { x, y, o } = state.block;
    // A crystal block takes the beam in to its middle; a solid one stops it at its face.
    const i = o !== 'S' ? -1 : runs.findIndex((r) => !r.edge && Math.abs(r.x1 - x) + Math.abs(r.y1 - y) === (state.gem ? 0 : 0.5));
    const was = this.blocked;
    this.blocked = i < 0 ? null : `${x},${y}${state.gem ? ' gem' : ''}`;
    if (animate && this.blocked && this.blocked !== was) this.pending.push(this.sound(state.gem ? 'beamSplit' : 'beamBlocked', Math.max(0, this.reach[i]?.end ?? 0) / this.speed / 1000));
  }

  /** Fill the light panes a beam is over as it gets to each, and empty the ones it has left at once: those are holes now. */
  private lightPanes(animate: boolean, lit: number[], runs: BeamRun[]): void {
    // One sound for each lane filling, as the light gets to its first pane, and one for all that go out together.
    const lanes = new Map<number, number>();
    let out = false;
    for (const p of this.panes) {
      const on = lit.includes(p.cell);
      if (on === p.lit && animate) continue;
      p.lit = on;
      p.holdsAt = 0;
      const turn = ++p.turn;
      const from = p.shown;
      const show = (k: number) => {
        p.shown = k;
        p.slab.visible = k > 0.01;
        p.slab.scale.set(Math.max(0.01, k), 1, Math.max(0.01, k));
        p.mat.emissiveIntensity = 0.5 + 0.7 * Math.sin(Math.PI * k);
      };
      if (!animate) {
        show(on ? 1 : 0);
        continue;
      }
      const [x, y] = [p.cell % this.level.width, Math.floor(p.cell / this.level.width)];
      const i = runs.findIndex((r) => x >= Math.min(r.x0, r.x1) - 0.5 && x <= Math.max(r.x0, r.x1) + 0.5 && y >= Math.min(r.y0, r.y1) - 0.5 && y <= Math.max(r.y0, r.y1) + 0.5 && (r.x0 === r.x1 ? x === r.x0 : y === r.y0));
      const at = on && i >= 0 ? Math.max(0, this.reach[i].start + Math.abs(x - runs[i].x0) + Math.abs(y - runs[i].y0)) / this.speed : 0;
      if (on) p.holdsAt = performance.now() + at + PANE_MS * PANE_HOLDS;
      if (on) lanes.set(i, Math.min(at, lanes.get(i) ?? Infinity));
      else out = true;
      void this.tween(at + PANE_MS, (t) => {
        const k = (t * (at + PANE_MS) - at) / PANE_MS;
        if (p.turn === turn && k >= 0) show(from + ((on ? 1 : 0) - from) * Math.min(1, k));
      });
    }
    for (const at of lanes.values()) this.pending.push(this.sound('paneOn', at / 1000));
    if (out) this.pending.push(this.sound('paneOff', 0.03));
  }

  /** Evaporate the crystal walls gone from the board, each in its turn (`wallTimes`), and put back any an undo brought back. */
  private meltWalls(animate: boolean, runs: BeamRun[]): void {
    const when = this.wallTimes(runs, animate ? this.walls.filter((w) => !w.gone && this.board.tiles[w.cell] !== Tile.CrystalWall).map((w) => w.cell) : []);
    for (const w of this.walls) {
      const gone = this.board.tiles[w.cell] !== Tile.CrystalWall;
      if (gone === w.gone && (animate || w.turn === 0)) continue;
      w.gone = gone;
      const turn = ++w.turn;
      const show = (t: number) => {
        const white = Math.min(1, t / WHITE_PART);
        w.body.visible = t < 1;
        w.body.castShadow = t < 0.7;
        w.body.scale.setScalar(1 + 0.07 * easeOut(white));
        w.mat.emissive.set(WALL_EMISSIVE).lerp(new THREE.Color(0xffffff), white);
        w.mat.emissiveIntensity = 0.18 + 1.6 * white * white;
        w.dust.value = Math.max(0, (t - WHITE_PART) / (1 - WHITE_PART));
      };
      w.clearAt = 0;
      if (!animate || !gone) {
        show(gone ? 1 : 0);
        continue;
      }
      const at = when.get(w.cell) ?? 0;
      w.clearAt = performance.now() + at + MELT_MS * CLEAR_PART;
      this.pending.push(this.sound('crystalMelt', at / 1000));
      void this.tween(at + MELT_MS, (t) => {
        const k = (t * (at + MELT_MS) - at) / MELT_MS;
        if (w.turn === turn && k > 0) show(Math.min(1, k));
      });
      this.dust(w, at + MELT_MS * WHITE_PART, turn);
    }
  }

  /**
   * How long until none of these cells has a crystal wall still going, in milliseconds: the block waits for the dust.
   */
  clearIn(cells: [number, number][]): number {
    const on = new Set(cells.map(([x, y]) => y * this.level.width + x));
    return Math.max(0, ...this.walls.map((w) => (on.has(w.cell) ? w.clearAt - performance.now() : 0)));
  }

  /** How long until every crystal wall going now has gone, in milliseconds. */
  allClearIn(): number {
    return Math.max(0, ...this.walls.map((w) => w.clearAt - performance.now()));
  }

  /**
   * The light panes the light is still on its way to, and how long until each holds: until then it's a gap, whatever
   * the rules say (the user, 2026-12-24: "just make the block fall if they don't wait").
   */
  panesAwaited(): { cell: number; ms: number }[] {
    const now = performance.now();
    return this.panes.flatMap((p) => (p.holdsAt > now ? [{ cell: p.cell, ms: p.holdsAt - now }] : []));
  }

  /** When each wall going now starts to: as the strong beam gets to it, or just after a wall touching it. */
  private wallTimes(runs: BeamRun[], going: number[]): Map<number, number> {
    const when = new Map<number, number>();
    for (const cell of going) {
      const [x, y] = [cell % this.level.width, Math.floor(cell / this.level.width)];
      const i = runs.findIndex((r) => r.strong && x >= Math.min(r.x0, r.x1) && x <= Math.max(r.x0, r.x1) && y >= Math.min(r.y0, r.y1) && y <= Math.max(r.y0, r.y1));
      if (i >= 0) when.set(cell, Math.max(0, this.reach[i].start + Math.abs(x - runs[i].x0) + Math.abs(y - runs[i].y0) - 0.5) / this.speed);
    }
    for (let changed = true; changed; ) {
      changed = false;
      for (const [a, ms] of [...when]) {
        for (const b of going) {
          const d = Math.abs((a % this.level.width) - (b % this.level.width)) + Math.abs(Math.floor(a / this.level.width) - Math.floor(b / this.level.width));
          if (d !== 1 || (when.get(b) ?? Infinity) <= ms + CHAIN_MS) continue;
          when.set(b, ms + CHAIN_MS);
          changed = true;
        }
      }
    }
    return when;
  }

  /** The dust a wall leaves: grains lifting off it from the top down, drifting up and out as they fade. */
  private dust(w: { cell: number; turn: number }, at: number, turn: number): void {
    const long = MELT_MS * 1.8;
    const [cx, cz] = [w.cell % this.level.width, Math.floor(w.cell / this.level.width)];
    const from = new Float32Array(DUST * 3);
    const pos = new Float32Array(DUST * 3).fill(-99);
    const tint = new Float32Array(DUST * 4);
    const drift: [number, number, number, number, number][] = [];
    const [white, pink, c] = [new THREE.Color(0xffffff), new THREE.Color(0xd77bff), new THREE.Color()];
    for (let i = 0; i < DUST; i++) {
      const h = Math.random();
      from.set([cx + (Math.random() - 0.5) * 0.8, h * 1.9, cz + (Math.random() - 0.5) * 0.8], i * 3);
      const out = Math.random() * Math.PI * 2;
      // Its birth follows the wall's own crumbling, the top first.
      drift.push([Math.cos(out) * 0.35 * Math.random(), 0.35 + 0.75 * Math.random(), Math.sin(out) * 0.35 * Math.random(), 0.45 * (1 - h) + 0.1 * Math.random(), Math.random() * 6]);
      c.lerpColors(white, pink, Math.random() * 0.75).toArray(tint, i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(tint, 4));
    const mat = new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, depthWrite: false });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 5;
    this.group.add(points);
    void this.tween(at + long, (t) => {
      const k = (t * (at + long) - at) / long;
      if (t >= 1 || w.turn !== turn) {
        points.removeFromParent();
        geo.dispose();
        mat.dispose();
        return;
      }
      if (k <= 0) return;
      drift.forEach(([dx, dy, dz, born, sway], i) => {
        const age = (k - born) / (1 - born);
        const go = age <= 0 ? 0 : 1 - (1 - age) * (1 - age);
        pos[i * 3] = from[i * 3] + dx * go + 0.05 * Math.sin(sway + age * 5) * go;
        pos[i * 3 + 1] = from[i * 3 + 1] + dy * go;
        pos[i * 3 + 2] = from[i * 3 + 2] + dz * go;
        tint[i * 4 + 3] = age <= 0 ? 0 : Math.min(1, age * 8) * (1 - age);
      });
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    });
  }

  /** A receiver answers the light, `ms` from now: it swells and blazes, throwing splinters of light, then settles to a glow; or it goes dull. */
  private wake(r: ReceiverView, lit: boolean, ms: number, animate: boolean): void {
    r.lit = lit;
    const turn = ++r.turn;
    const show = (k: number, flare = 0) => {
      r.shown = k;
      r.mat.emissiveIntensity = 0.38 * k + 0.9 * flare;
      r.mat.color.set(r.mat.userData.color).multiplyScalar(0.4 + 0.6 * k);
      (r.halo.material as THREE.MeshBasicMaterial).opacity = 0.28 * k + 0.45 * flare;
      r.halo.scale.setScalar(1 + 0.5 * flare);
      r.gem.scale.setScalar(1 + 0.06 * k + 0.12 * flare);
    };
    if (!animate) return show(lit ? 1 : 0);
    this.pending.push(this.sound(lit ? 'crystalLit' : 'crystalDark', ms / 1000));
    const long = lit ? SPARK_MS : GLOW_MS;
    let sparked = false;
    const bright = r.shown;
    void this.tween(ms + long, (t) => {
      const k = (t * (ms + long) - ms) / long;
      if (k < 0 || r.turn !== turn) return;
      if (lit && !sparked) {
        sparked = true;
        if (k < 1) this.sparks(r);
      }
      if (lit) show(easeOut(Math.min(1, k * 2.5)), Math.sin(Math.PI * Math.min(1, k) ** 0.45));
      else show(bright * (1 - easeOut(Math.min(1, k))));
    });
  }

  /** Splinters of light flying off a waking receiver, in its color. */
  private sparks(r: ReceiverView): void {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(r.mat.userData.color).lerp(new THREE.Color(0xffffff), 0.3), transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1), mat, SPARKS);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    const [x, z] = [r.cell % this.level.width, Math.floor(r.cell / this.level.width)];
    const at = new THREE.Object3D();
    const place = (t: number) => {
      for (let i = 0; i < SPARKS; i++) {
        const way = i * 2.4;
        const out = (0.4 + 0.85 * easeOut(t)) * (0.75 + 0.25 * ((i * 7) % 5) / 4);
        at.position.set(x + Math.cos(way) * out, BEAM_Y + (((i * 5) % SPARKS) / SPARKS - 0.35) * 1.7 * easeOut(t) - 0.35 * t * t, z + Math.sin(way) * out);
        at.rotation.set(way, way * 2 + t * 5, 0);
        at.scale.set(1 - t, 1.9 * (1 - t), 1 - t);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mat.opacity = 1 - t * t;
    };
    place(0);
    this.group.add(mesh);
    void this.tween(SPARK_MS, (t) => {
      place(Math.min(t, 0.999));
      mesh.visible = r.lit;
      if (t < 1) return;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
      mat.dispose();
    });
  }

  /** A flash on a mirror's face as the beam gets there. */
  private flash(at: THREE.Vector3, ms: number, turn: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: CORE, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), mat);
    m.position.copy(at);
    m.renderOrder = 5;
    this.group.add(m);
    void this.tween(ms + FLASH_MS, (t) => {
      const k = turn === this.turn ? (t * (ms + FLASH_MS) - ms) / FLASH_MS : 1;
      mat.opacity = k <= 0 ? 0 : 0.9 * (1 - k);
      m.scale.setScalar(0.5 + 1.3 * easeOut(Math.max(0, Math.min(1, k))));
      if (t < 1) return;
      m.removeFromParent();
      m.geometry.dispose();
      mat.dispose();
    });
  }

  private turnPieces(state: State, animate: boolean): void {
    for (const t of this.turners) {
      const yaw = this.yawOf(t, state.bridges);
      if (yaw === t.yaw) continue;
      // The short way round.
      let from = t.yaw;
      while (yaw - from > Math.PI) from += Math.PI * 2;
      while (from - yaw > Math.PI) from -= Math.PI * 2;
      t.yaw = yaw;
      if (animate) void this.tween(TURN_MS, (k) => (t.turn.rotation.y = from + (yaw - from) * easeOut(k)));
      else t.turn.rotation.y = yaw;
    }
  }

  /** Beams as merged meshes (core, glow, the trace on the floor, the strong ones' glow), each point marked with how far off its light is. */
  private draw(set: BeamSet, runs: BeamRun[], reach: Reach[]): void {
    for (const c of set.group.children) (c as THREE.Mesh).geometry.dispose();
    set.group.clear();
    const core: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const strong: THREE.BufferGeometry[] = [];
    const trace: THREE.BufferGeometry[] = [];
    for (const [i, r] of runs.entries()) {
      // The dying set draws only what went out: the rest is in the live one.
      if (set === this.dying && reach[i].end <= 0) continue;
      const dx = Math.sign(r.x1 - r.x0);
      const dz = Math.sign(r.y1 - r.y0);
      // Into a receiver, it ends at the gem's near face, or a strong beam washes out the gem's color.
      // Into or out of a mirror, it stops inside the slab, short of the far face.
      const into = r.edge ? Tile.Empty : tileAt(this.board, r.x1, r.y1);
      const short = into === Tile.Receiver ? GEM_FACE : into === Tile.Mirror ? MIRROR_TRIM : 0;
      const from = tileAt(this.board, r.x0, r.y0) === Tile.Mirror ? MIRROR_TRIM : 0;
      const len = Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0) - short;
      if (len <= 0) continue;
      const along = dx !== 0;
      const mark = (g: THREE.BufferGeometry, fixed?: number) => {
        const p = g.getAttribute('position');
        const at = new Float32Array(p.count);
        for (let v = 0; v < p.count; v++) at[v] = fixed ?? reach[i].start + (p.getX(v) - r.x0) * dx + (p.getZ(v) - r.y0) * dz;
        return g.setAttribute('aAt', new THREE.BufferAttribute(at, 1));
      };
      const bar = (thick: number, length: number, start: number, y = BEAM_Y, flat = false) => {
        const g = flat ? new THREE.BoxGeometry(along ? length : thick, 0.004, along ? thick : length) : new THREE.BoxGeometry(along ? length : thick, thick, along ? thick : length);
        const mid = start + length / 2;
        return mark(g.translate(r.x0 + dx * mid, y, r.y0 + dz * mid));
      };
      // Out of the piece's center, so a run ending at a mirror meets the next one there.
      const w = r.strong ? 1.8 : 1;
      core.push(bar(r.strong ? 0.09 : 0.035, len - from, from));
      (r.strong ? strong : glow).push(bar(0.1 * w, len - from, from));
      const next = runs.find((n) => n.by === i);
      if (into === Tile.Mirror && next) {
        // Where it turns: a splash on the mirror's lit face, joining the beam in to the beam out.
        const at = splash(r, next);
        glow.push(mark(new THREE.SphereGeometry(0.09 * w, 12, 8).translate(at.x, at.y, at.z), reach[i].end));
      }
      if (!r.edge && (r.x1 % 1 !== 0 || r.y1 % 1 !== 0)) {
        // Stopped against a face (a standing block, a wall): a splash of light there.
        glow.push(mark(new THREE.SphereGeometry(r.strong ? 0.17 : 0.11, 12, 8).translate(r.x1, BEAM_Y, r.y1), reach[i].end));
      }
      if (r.edge) {
        // Fading out past the edge: shorter, fainter steps.
        for (let k = 0; k < 4; k++) glow.push(bar(0.09 * w * (1 - k / 5), FADE_TILES / 4, len + (k * FADE_TILES) / 4));
      }
      // The trace on the floor, only over tiles (over a gap it would float): thin dashes, so it never reads as a beam.
      for (let s = 0; s < len; s += 0.5) {
        const cx = Math.round(r.x0 + dx * (s + 0.25));
        const cy = Math.round(r.y0 + dz * (s + 0.25));
        if (tileAt(this.board, cx, cy) === Tile.Empty) continue;
        trace.push(bar(0.05 * w, 0.22, s + 0.14, 0.012, true));
      }
    }
    const add = (parts: THREE.BufferGeometry[], mat: THREE.Material, order: number) => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed())), mat);
      m.renderOrder = order;
      set.group.add(m);
      for (const p of parts) p.dispose();
    };
    add(trace, set.trace, 1);
    add(glow, set.glow, 3);
    add(strong, set.strong, 3);
    add(core, set.core, 4);
  }

  dispose(): void {
    this.turn++;
    for (const stop of this.pending) stop();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const set of [this.live, this.dying]) for (const m of [set.core, set.glow, set.strong, set.trace]) m.dispose();
    this.group.removeFromParent();
  }
}

/** The point on a mirror's lit face where run `r` turns into `next`. */
function splash(r: BeamRun, next: BeamRun): THREE.Vector3 {
  const k = MIRROR_HALF / Math.SQRT2;
  return new THREE.Vector3(r.x1 + (Math.sign(next.x1 - next.x0) - Math.sign(r.x1 - r.x0)) * k, BEAM_Y, r.y1 + (Math.sign(next.y1 - next.y0) - Math.sign(r.y1 - r.y0)) * k);
}
