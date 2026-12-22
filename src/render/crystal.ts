// The crystal world's pieces on screen (World 11, settled 2026-12-21; DESIGN.md *World 11: the crystal world*), the
// tile sheet's look before any scenery: emitters (a crystal pillar with a lens at beam height), receivers (a crystal
// on a pedestal in its switch color, bright and haloed while lit, dull while dark), mirrors (a silver pane on a post,
// standing diagonally), prisms (a three-sided crystal pointing its way) and crystal walls (a cluster of tall shards).
// A mirror or prism a switch color turns has a band of that color round its foot, as a moving wall has its line. The
// beams are drawn from the rules' own trace (`traceLight`), redrawn whenever anything moves, with a faint trace on the
// floor under each so its path reads from the tilted camera; a merged beam is thicker and hotter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BeamRun, crystalColor, mirrorSlant, prismPoints, traceLight } from '../game/beams';
import { tileAt } from '../game/rules';
import { Level, State, Tile } from '../game/types';

/** A beam's height over the floor: over a lying block (0.98) and a cube, into a standing block (1.96) and a raised wall (1.92). */
export const BEAM_Y = 1.4;
const TURN_MS = 260;
const GLOW_MS = 220;
/** Beams: a warm white core in a gold glow; a merged beam's glow is hotter and wider. */
const CORE = 0xfffbea;
const GLOW = 0xffd25a;
const STRONG_GLOW = 0xff8a1e;
const CRYSTAL = 0xc9f1ff;
const CRYSTAL_DEEP = 0x7fc6e6;
const PLINTH = 0x6f6c80;
const SILVER = 0xe8eef5;
const FRAME = 0x9a8a6a;
/** A beam running off the map fades out over this many tiles. */
const FADE_TILES = 1.6;

type Tween = (ms: number, f: (t: number) => void) => Promise<void>;

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
/** The way a beam runs, as a turn about y: DIRS order up, down, left, right, with north as -z. */
const YAW = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];

let mats: Record<string, THREE.Material> | null = null;
const shared = () =>
  (mats ??= {
    plinth: new THREE.MeshStandardMaterial({ color: PLINTH, roughness: 0.75, flatShading: true }),
    crystal: new THREE.MeshStandardMaterial({ color: CRYSTAL, emissive: CRYSTAL_DEEP, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.88 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xd9ccff, emissive: 0x8a74d0, emissiveIntensity: 0.25, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.9 }),
    silver: new THREE.MeshStandardMaterial({ color: SILVER, emissive: 0xbfe6ff, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.6 }),
    back: new THREE.MeshStandardMaterial({ color: 0x3a3548, roughness: 0.7 }),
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

/** A low square stone the pieces stand on. */
function plinth(r = 0.4, h = 0.16): THREE.Mesh {
  const m = new THREE.Mesh(square(r, h, 0.92), shared().plinth);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** The band of a switch color round a turning piece's foot, as a moving wall has its line. */
function band(color: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.355, 4).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2).translate(0, 0.163, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.4 }));
  // And round its side, so it shows from low angles too.
  const side = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * Math.SQRT2 * 0.95, 0.4 * Math.SQRT2 * 0.96, 0.07, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.1, 0), ring.material);
  ring.add(side);
  return ring;
}

/** An emitter: a hexagonal crystal pillar, its lens at beam height facing its way. */
export function makeEmitter(dir: number): THREE.Group {
  const g = new THREE.Group();
  g.add(plinth());
  const pillar = new THREE.Mesh(square(0.22, 1.5, 0.9).translate(0, 0.16, 0), shared().crystal);
  const tip = new THREE.Mesh(square(0.198, 0.3, 1, true).translate(0, 0.16 + 1.5, 0), shared().crystal);
  pillar.castShadow = tip.castShadow = true;
  const face = new THREE.Group();
  face.rotation.y = YAW[dir];
  // The lens: a bright disc in a brass rim, on the side it shines from.
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 20), shared().frame);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), shared().lens);
  for (const m of [rim, lens]) {
    m.rotation.y = Math.PI / 2;
    m.position.set(0.215, BEAM_Y, 0);
  }
  lens.position.x = 0.235;
  face.add(rim, lens);
  g.add(pillar, tip, face);
  return g;
}

export interface ReceiverView {
  cell: number;
  gem: THREE.Mesh;
  halo: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  lit: boolean;
}

/** A receiver: a crystal in its switch color on a slim pedestal, at beam height. */
export function makeReceiver(color: number): { group: THREE.Group; gem: THREE.Mesh; halo: THREE.Mesh; mat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.add(plinth());
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, BEAM_Y - 0.3, 8).translate(0, 0.16 + (BEAM_Y - 0.3) / 2, 0), shared().frame);
  // A cup of brass prongs holding the gem.
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.08, 0.16, 8, 1, true).translate(0, BEAM_Y - 0.2, 0), shared().frame);
  // Dark, the gem is a dull smoky version of its color; lit, its full color glowing (`CrystalView.sync`).
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.4), emissive: color, emissiveIntensity: 0, roughness: 0.35, flatShading: true });
  mat.userData.color = color;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mat);
  gem.scale.y = 1.25;
  gem.position.y = BEAM_Y;
  gem.castShadow = true;
  // Lit, a glow round the gem in its color.
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = BEAM_Y;
  halo.renderOrder = 5;
  post.castShadow = true;
  g.add(post, cup, gem, halo);
  return { group: g, gem, halo, mat };
}

/** A mirror: a silver pane in a brass frame on a post, set diagonally; `turn` is what a turn rotates. */
export function makeMirror(color: number | null): { group: THREE.Group; turn: THREE.Group } {
  const g = new THREE.Group();
  g.add(plinth());
  if (color !== null) g.add(band(color));
  const turn = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.9, 8).translate(0, 0.16 + 0.45, 0), shared().frame);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.03).translate(0, BEAM_Y, 0.012), shared().silver);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.86, 0.04).translate(0, BEAM_Y, -0.018), shared().frame);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.03).translate(0, BEAM_Y, -0.048), shared().silver);
  // Both faces turn a beam, so both are silver; the frame's dark core between them shows its edge.
  pane.castShadow = true;
  turn.add(post, pane, frame, back);
  g.add(turn);
  return { group: g, turn };
}

/** A mirror's turn about y for its slant: `/` runs from south-west to north-east. */
export const mirrorYaw = (slant: number) => (slant ? -Math.PI / 4 : Math.PI / 4);

/** A prism: a three-sided crystal at beam height, its point toward its way; `turn` is what a turn rotates. */
export function makePrism(color: number | null): { group: THREE.Group; turn: THREE.Group } {
  const g = new THREE.Group();
  g.add(plinth());
  if (color !== null) g.add(band(color));
  const turn = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, BEAM_Y - 0.5, 8).translate(0, 0.16 + (BEAM_Y - 0.5) / 2, 0), shared().frame);
  // A triangle with one corner at +x (the point) and its back face toward -x: a three-sided cylinder turned so.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 3).rotateY(Math.PI / 2).translate(0.06, BEAM_Y, 0), shared().crystal);
  body.castShadow = true;
  // A bright dot on the point, so its way reads from any camera turn.
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), shared().lens);
  dot.position.set(0.5, BEAM_Y, 0);
  turn.add(post, body, dot);
  g.add(turn);
  return { group: g, turn };
}

/**
 * A crystal wall: a full block of tall four-sided shards filling the tile, taller than the beam, squared to the grid
 * (the user, 2026-12-22: "a bit fuller and just a tad more square").
 */
export function makeCrystalWall(jitter: number): THREE.Group {
  const g = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  // x, z, half width, height, lean: one big shaft, four at the corners, four between them.
  const shards: [number, number, number, number, number][] = [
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
  for (const [x, z, half, h, lean] of shards) {
    const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-z * lean * 0.35, (jitter - 0.5) * 0.3, x * lean * 0.35));
    const body = square(half, h, 0.82).applyMatrix4(turn).translate(x, 0, z);
    const tip = square(half * 0.82, half * 1.5, 1, true).translate(0, h, 0).applyMatrix4(turn).translate(x, 0, z);
    parts.push(body.toNonIndexed(), tip.toNonIndexed());
  }
  const m = new THREE.Mesh(mergeGeometries(parts), shared().wall);
  m.castShadow = true;
  g.add(m);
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
        r.mat.emissiveIntensity = 1.1 * k;
        r.mat.color.set(r.mat.userData.color).multiplyScalar(0.4 + 0.6 * k);
        (r.halo.material as THREE.MeshBasicMaterial).opacity = 0.4 * k;
        r.gem.scale.setScalar(1 + 0.12 * k);
        r.gem.scale.y = 1.25 * (1 + 0.12 * k);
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
    for (const r of runs) {
      const dx = Math.sign(r.x1 - r.x0);
      const dz = Math.sign(r.y1 - r.y0);
      const len = Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0);
      if (len <= 0) continue;
      const along = dx !== 0;
      const bar = (thick: number, length: number, start: number, y = BEAM_Y, flat = false) => {
        const g = flat ? new THREE.BoxGeometry(along ? length : thick, 0.004, along ? thick : length) : new THREE.BoxGeometry(along ? length : thick, thick, along ? thick : length);
        const mid = start + length / 2;
        return g.translate(r.x0 + dx * mid, y, r.y0 + dz * mid);
      };
      // Out of the piece's center, so a run ending at a mirror meets the next one there.
      const w = r.strong ? 1.8 : 1;
      core.push(bar(0.065 * w, len, 0));
      (r.strong ? strong : glow).push(bar(0.2 * w, len, 0));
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
