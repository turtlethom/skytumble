// The crystal world's pieces on screen (World 11, settled 2026-12-21; DESIGN.md *World 11: the crystal world*), the
// tile sheet's look before any scenery, in pinks and purples running into each other, with rough stone: emitters (a
// broad pink crystal among short shards, a lens at beam height), receivers (crystals in their switch color growing out
// of a rock, glowing while lit, smoky while dark), mirrors (a thick cut slab, silvered on both faces, set in a rock),
// prisms (one three-sided crystal column straight out of the tile, pointing its way) and crystal walls (a violet block
// of tall shards). A mirror or prism a switch color turns has a line of that color round its foot, as a moving wall
// has. The beams are drawn from the rules' own trace (`traceLight`), redrawn whenever anything moves, with a faint
// trace on the floor under each so its path reads from the tilted camera; a merged beam is thicker and hotter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BeamRun, crystalColor, mirrorSlant, prismPoints, traceLight } from '../game/beams';
import { tileAt } from '../game/rules';
import { Level, State, Tile } from '../game/types';

/** A beam's height over the floor: over a lying block (0.98) and a cube, into a standing block (1.96) and a raised wall (1.92). */
export const BEAM_Y = 1.4;
/** How far from a receiver's center its crystal's face stands. */
const GEM_FACE = 0.2;
/** Half a mirror's thickness, and how far short of its middle a beam stops: a strong beam's corners stay inside it. */
const MIRROR_HALF = 0.1;
const MIRROR_TRIM = 0.06;
const TURN_MS = 260;
const GLOW_MS = 220;
/** Beams: a warm white core in a gold glow; a merged beam's glow is hotter and wider. */
const CORE = 0xfffbea;
const GLOW = 0xffd25a;
const STRONG_GLOW = 0xff8a1e;
const STONE = 0x77708a;
/** Crystals run from one color at the foot to another at the tip. */
const PINK: Gradient = [0x9a4fc4, 0xff9fd6];
const VIOLET: Gradient = [0x5b35a8, 0xb79bff];
const LILAC: Gradient = [0xc06ad8, 0xffe0f4];
const SLAB: Gradient = [0x6a3fae, 0xf08fd0];
const SILVER = 0xe8eef5;
const FRAME = 0x8a5f86;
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
    wall: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x6a48c8, emissiveIntensity: 0.18, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.92 }),
    slab: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x9048b0, emissiveIntensity: 0.15, roughness: 0.25, flatShading: true }),
    silver: new THREE.MeshStandardMaterial({ color: SILVER, emissive: 0xbfe6ff, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.6 }),
    glow: new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    frame: new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.5, metalness: 0.6 }),
    lens: new THREE.MeshBasicMaterial({ color: CORE }),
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
 * tall ones, in a bed of rock, with a big lens on the side it shines from.
 */
export function makeEmitter(dir: number): THREE.Group {
  const g = new THREE.Group();
  g.add(rock(0.44, 0.24));
  const shards: Shard[] = [
    [0, 0, 0.32, 1.72, 0],
    [-0.29, -0.29, 0.14, 0.72, -0.5],
    [0.29, -0.29, 0.15, 0.52, -0.5],
    [-0.29, 0.29, 0.15, 0.46, -0.5],
    [0.29, 0.29, 0.14, 0.64, -0.5],
  ];
  const crystal = cluster(shards, 0, shared().crystal, PINK);
  crystal.position.y = 0.08;
  const face = new THREE.Group();
  face.rotation.y = YAW[dir];
  // The lens: a bright disc in a dark rose rim, set in a collar so it sits on the crystal's tapering face.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.1, 20).rotateZ(-Math.PI / 2).translate(0.285, BEAM_Y, 0), shared().frame);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 8, 24).rotateY(Math.PI / 2).translate(0.335, BEAM_Y, 0), shared().frame);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24).rotateY(Math.PI / 2).translate(0.345, BEAM_Y, 0), shared().lens);
  face.add(collar, rim, lens);
  g.add(crystal, face);
  return g;
}

export interface ReceiverView {
  cell: number;
  gem: THREE.Mesh;
  halo: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  lit: boolean;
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
  const body = new THREE.Mesh(shade(slab(0.47, 0.12, 1.66, 1.92, MIRROR_HALF * 2 - 0.02), 1.92, SLAB), shared().slab);
  // Both faces turn a beam, so both are silver, a hair proud of the crystal round them.
  const faces = new THREE.Mesh(slab(0.38, 0.5, 1.6, 1.82, MIRROR_HALF * 2), shared().silver);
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
  const TOP = 1.74;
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
export function makeCrystalWall(jitter: number): THREE.Group {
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
  g.add(cluster(shards, (jitter - 0.5) * 0.3, shared().wall, VIOLET));
  return g;
}

interface Turner {
  tile: Tile.Mirror | Tile.Prism;
  group: number;
  turn: THREE.Group;
  yaw: number;
}

/** The crystal pieces of a level and its beams: `sync` redraws the light for a state. */
export class CrystalView {
  readonly group = new THREE.Group();
  private receivers = new Map<number, ReceiverView>();
  private turners: Turner[] = [];
  private beams = new THREE.Group();
  private coreMat = new THREE.MeshBasicMaterial({ color: CORE, transparent: true, opacity: 0.95, depthWrite: false });
  private glowMat = new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
  private strongMat = new THREE.MeshBasicMaterial({ color: STRONG_GLOW, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  private traceMat = new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  private key = '';

  constructor(
    private level: Level,
    private tween: Tween,
  ) {
    this.group.add(this.beams);
  }

  addReceiver(x: number, y: number, r: { gem: THREE.Mesh; halo: THREE.Mesh; mat: THREE.MeshStandardMaterial }): void {
    this.receivers.set(y * this.level.width + x, { cell: y * this.level.width + x, ...r, lit: false });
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

  private yawOf(t: Turner, bridges: number): number {
    if (t.tile === Tile.Mirror) return mirrorYaw(mirrorSlant(t.group, bridges, this.level.bridgesOn));
    return YAW[prismPoints(t.group, bridges, this.level.bridgesOn)];
  }

  /** Redraw the light for this state: beams, receivers lit or dark, mirrors and prisms turned. */
  sync(state: State, animate = true): void {
    const light = traceLight(this.level, state.block, state.bridges, this.level.bridgesOn);
    const key = JSON.stringify(light.runs);
    if (key !== this.key) {
      this.key = key;
      this.drawBeams(light.runs);
    }
    for (const r of this.receivers.values()) {
      const lit = light.litCells.includes(r.cell);
      if (lit === r.lit) continue;
      r.lit = lit;
      const [from, to] = lit ? [0, 1] : [1, 0];
      const show = (t: number) => {
        const k = from + (to - from) * t;
        r.mat.emissiveIntensity = 0.38 * k;
        r.mat.color.set(r.mat.userData.color).multiplyScalar(0.4 + 0.6 * k);
        (r.halo.material as THREE.MeshBasicMaterial).opacity = 0.28 * k;
        r.gem.scale.setScalar(1 + 0.06 * k);
      };
      if (animate) void this.tween(GLOW_MS, (t) => show(easeOut(t)));
      else show(1);
    }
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

  /** The beams as three merged meshes (core, glow, the trace on the floor) and one for the strong ones' glow. */
  private drawBeams(runs: BeamRun[]): void {
    for (const c of this.beams.children) (c as THREE.Mesh).geometry.dispose();
    this.beams.clear();
    const core: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const strong: THREE.BufferGeometry[] = [];
    const trace: THREE.BufferGeometry[] = [];
    const impact: THREE.BufferGeometry[] = [];
    for (const [i, r] of runs.entries()) {
      const dx = Math.sign(r.x1 - r.x0);
      const dz = Math.sign(r.y1 - r.y0);
      // Into a receiver, it ends at the gem's near face, or a strong beam washes out the gem's color.
      // Into or out of a mirror, it stops inside the slab, short of the far face.
      const into = r.edge ? Tile.Empty : tileAt(this.level, r.x1, r.y1);
      const short = into === Tile.Receiver ? GEM_FACE : into === Tile.Mirror ? MIRROR_TRIM : 0;
      const from = tileAt(this.level, r.x0, r.y0) === Tile.Mirror ? MIRROR_TRIM : 0;
      const len = Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0) - short;
      if (len <= 0) continue;
      const along = dx !== 0;
      const bar = (thick: number, length: number, start: number, y = BEAM_Y, flat = false) => {
        const g = flat ? new THREE.BoxGeometry(along ? length : thick, 0.004, along ? thick : length) : new THREE.BoxGeometry(along ? length : thick, thick, along ? thick : length);
        const mid = start + length / 2;
        return g.translate(r.x0 + dx * mid, y, r.y0 + dz * mid);
      };
      // Out of the piece's center, so a run ending at a mirror meets the next one there.
      const w = r.strong ? 1.8 : 1;
      core.push(bar(0.065 * w, len - from, from));
      (r.strong ? strong : glow).push(bar(0.2 * w, len - from, from));
      const next = runs[i + 1];
      if (into === Tile.Mirror && next && next.x0 === r.x1 && next.y0 === r.y1) {
        // Where it turns: a splash on the mirror's lit face, joining the beam in to the beam out.
        const k = MIRROR_HALF / Math.SQRT2;
        impact.push(new THREE.SphereGeometry(0.15 * w, 12, 8).translate(r.x1 + (Math.sign(next.x1 - next.x0) - dx) * k, BEAM_Y, r.y1 + (Math.sign(next.y1 - next.y0) - dz) * k));
      }
      if (!r.edge && (r.x1 % 1 !== 0 || r.y1 % 1 !== 0)) {
        // Stopped against a face (a standing block, a wall): a splash of light there.
        impact.push(new THREE.SphereGeometry(r.strong ? 0.2 : 0.14, 12, 8).translate(r.x1, BEAM_Y, r.y1));
      }
      if (r.edge) {
        // Fading out past the edge: shorter, fainter steps.
        for (let k = 0; k < 4; k++) glow.push(bar(0.11 * w * (1 - k / 5), FADE_TILES / 4, len + (k * FADE_TILES) / 4));
      }
      // The trace on the floor, only over tiles (over a gap it would float).
      for (let s = 0; s < len; s += 0.5) {
        const cx = Math.round(r.x0 + dx * (s + 0.25));
        const cy = Math.round(r.y0 + dz * (s + 0.25));
        if (tileAt(this.level, cx, cy) === Tile.Empty) continue;
        trace.push(bar(0.16 * w, 0.5, s, 0.012, true));
      }
    }
    const add = (parts: THREE.BufferGeometry[], mat: THREE.Material, order: number) => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed())), mat);
      m.renderOrder = order;
      this.beams.add(m);
      for (const p of parts) p.dispose();
    };
    add(trace, this.traceMat, 1);
    add(glow, this.glowMat, 3);
    add(strong, this.strongMat, 3);
    add(core, this.coreMat, 4);
    add(impact, this.glowMat, 3);
  }

  dispose(): void {
    for (const c of this.beams.children) (c as THREE.Mesh).geometry.dispose();
    this.group.removeFromParent();
  }
}

export { crystalColor };
