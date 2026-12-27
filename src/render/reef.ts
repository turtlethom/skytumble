import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { galleonGeometry } from './galleon';
import { fbm, noise2, seeded } from './scenery';
import { type Swim, swimway } from './swimway';

/**
 * Coral Cay's living reef (2026-12-26, the theme pass): the sea is clear, and below it lies a real seabed, coral gardens on
 * pale rock, sand between them and blue channels where it drops away. A landmark to each turn of the view: a sunken galleon,
 * an atoll, a blue hole and a kelp forest, each set where the board, the islands and the buttons leave it clear (`landmarks`).
 *
 * Everything under water shares one shader (`underwater`): it sinks into blue with depth, sunlight ripples over it, and it goes
 * calmer and darker behind the board, so the coral never competes with the puzzle. Units are lagoon.ts's (a board ten across).
 */

export type Spot = { x: number; z: number };
/** The four landmarks' places, a turn each. */
export interface Landmarks {
  wreck: Spot;
  atoll: Spot;
  hole: Spot;
  kelp: Spot;
}

/** How far out the seabed runs, and how far out coral grows on it. */
const BED = 330;
const CORAL_OUT = 165;
export const ATOLL_R = 13;
const HOLE_R = 9.5;
const KELP_R = 13;
const WRECK_R = 17;
const { smoothstep, clamp, lerp } = THREE.MathUtils;

/** `Math.hypot` is many times slower than this, and these run tens of thousands of times as a level opens. */
const reach = (x: number, z: number) => Math.sqrt(x * x + z * z);

/** How deep the bed lies below the sea at a point (negative: dry sand), and how thickly coral grows there (0 to 1). */
export function makeBed(at: Landmarks): (x: number, z: number) => { depth: number; coral: number } {
  const [wide, fine] = [noise2(311), noise2(97)];
  return (x, z) => {
    const patch = fbm(wide, x * 0.034 + 40, z * 0.034 + 12, 2);
    const lumps = fbm(fine, x * 0.16, z * 0.16, 2);
    let coral = smoothstep(patch, 0.47, 0.58);
    let depth = lerp(12, 7.6, coral) + (lumps - 0.5) * 3.4;
    // Channels winding between the gardens, where the bed drops into the blue.
    const run = Math.abs(fbm(wide, x * 0.0125 + 9, z * 0.0125 + 71, 2) - 0.5);
    const near = (spot: Spot, r: number, soft: number) => {
      const dx = x - spot.x;
      const dz = z - spot.z;
      return Math.abs(dx) > r + soft || Math.abs(dz) > r + soft ? 0 : 1 - smoothstep(Math.sqrt(dx * dx + dz * dz), r, r + soft);
    };
    const kept = Math.max(near(at.wreck, WRECK_R, 12), near(at.atoll, ATOLL_R + 3, 10), near(at.hole, HOLE_R + 5, 10), near(at.kelp, KELP_R, 10));
    const drop = (1 - smoothstep(run, 0.008, 0.085)) * (1 - kept);
    depth += drop * 24;
    coral *= 1 - smoothstep(drop, 0.1, 0.4);
    // The wreck and the kelp stand on open sand.
    const wreck = near(at.wreck, WRECK_R - 4, 7);
    depth = lerp(depth, 11.5 + (lumps - 0.5) * 1.2, wreck);
    const kelp = near(at.kelp, KELP_R - 2, 7);
    depth = lerp(depth, 14 + (lumps - 0.5) * 2, kelp);
    coral *= 1 - Math.max(wreck, kelp);
    // The atoll: a ring of sand just breaking the surface, a gap in it, shallows inside, coral down its outer slope.
    const a = reach(x - at.atoll.x, z - at.atoll.z);
    if (a < ATOLL_R + 14) {
      const way = Math.atan2(z - at.atoll.z, x - at.atoll.x);
      const ring = ATOLL_R * (1 + 0.1 * Math.sin(way * 3 + 1) + 0.05 * Math.sin(way * 5));
      const off = (a - ring) / 2.7;
      const crest = 0.75 + 0.75 * Math.sin(way * 2 + 0.6) - 2.6 * Math.exp(-(((way - 0.9) / 0.26) ** 2));
      const shore = off < 0 ? 5.2 : 9.5;
      const own = lerp(shore, -crest, Math.exp(-off * off));
      const w = 1 - smoothstep(a, ATOLL_R + 5, ATOLL_R + 14);
      depth = lerp(depth, own + (lumps - 0.5) * 0.7, w);
      coral = lerp(coral, off > 1.5 ? 0.9 : 0, w);
    }
    // The blue hole: a round shaft straight down, a crown of coral round its lip.
    const h = reach(x - at.hole.x, z - at.hole.z);
    if (h < HOLE_R + 12) {
      const w = 1 - smoothstep(h, HOLE_R + 4, HOLE_R + 12);
      depth = lerp(depth, 3.8 + (lumps - 0.5) * 1.6, w);
      depth += (1 - smoothstep(h, HOLE_R - 1.8, HOLE_R)) * 44;
      coral = h < HOLE_R + 2.6 ? 0 : lerp(coral, 1, w);
    }
    return { depth, coral };
  };
}

export interface Water {
  /** The sea's height in the world, and the scene's scale. */
  uSea: { value: number };
  uScale: { value: number };
  uTime: { value: number };
  uHaze: { value: THREE.Color };
  /** The board on screen: its middle and half its size, in NDC. */
  uCalm: { value: THREE.Vector4 };
  uCaustics: { value: THREE.Texture };
}

/** Sunlight's net on the bed: bright where two cells meet, tiling. */
function causticTexture(): THREE.DataTexture {
  const [size, cells] = [128, 7];
  const rnd = seeded(5);
  const seeds = Array.from({ length: cells * cells }, () => [rnd(), rnd()]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const cx = Math.floor(u);
      const cy = Math.floor(v);
      let first = 9;
      let second = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const s = seeds[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          const d = reach(cx + i + s[0] - u, cy + j + s[1] - v);
          if (d < first) {
            second = first;
            first = d;
          } else if (d < second) second = d;
        }
      const line = Math.exp(-(second - first) * 4.2) * 255;
      data.fill(line, (y * size + x) * 4, (y * size + x) * 4 + 3);
      data[(y * size + x) * 4 + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function makeWater(haze: THREE.Color): Water {
  return {
    uSea: { value: -60 },
    uScale: { value: 1 },
    uTime: { value: 0 },
    uHaze: { value: haze },
    uCalm: { value: new THREE.Vector4(0, 0, 0.4, 0.4) },
    uCaustics: { value: causticTexture() },
  };
}

/** Anything under water: its corners' colors, sunk into the blue by depth (`murk`: how fast). `bed` adds the sand's ripples, the shaft of the blue hole and foam at the waterline. */
export function underwater(water: Water, murk: number, bed?: { uHole: { value: THREE.Vector2 } }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...water, ...(bed ?? {}), uMurk: { value: murk } },
    defines: bed ? { BED: '' } : {},
    transparent: true,
    vertexColors: true,
    side: bed ? THREE.FrontSide : THREE.DoubleSide,
    vertexShader: `
attribute float sway;
uniform float uTime; uniform float uSea; uniform float uScale;
varying vec3 vTint; varying vec3 vAt; varying vec3 vNormal2; varying vec4 vClip; varying vec2 vPlace;
void main() {
  vec4 at = vec4(position, 1.0);
  vec3 n = normal;
  vTint = color;
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint *= instanceColor;
  #endif
  vPlace = at.xz;
  float wave = uTime * 0.9 + at.x * 0.21 + at.z * 0.17;
  at.x += sway * sin(wave);
  at.z += sway * 0.7 * cos(wave * 0.8 + 1.0);
  vec4 world = modelMatrix * at;
  vAt = vec3(world.x / uScale, (uSea - world.y) / uScale, world.z / uScale);
  vNormal2 = normalize(mat3(modelMatrix) * n);
  gl_Position = vClip = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: `
uniform float uMurk; uniform float uTime; uniform vec3 uHaze; uniform vec4 uCalm; uniform sampler2D uCaustics;
#ifdef BED
uniform vec2 uHole;
#endif
varying vec3 vTint; varying vec3 vAt; varying vec3 vNormal2; varying vec4 vClip; varying vec2 vPlace;
void main() {
  vec3 n = normalize(vNormal2);
  if (!gl_FrontFacing) n = -n;
  vec3 tint = vTint;
  float depth = vAt.y;
  #ifdef BED
    // Ripples in the sand, bent by the currents.
    float bend = sin(vPlace.x * 0.33) * 1.3 + sin(vPlace.y * 0.21 + 2.0) * 1.7;
    tint *= 1.0 + 0.055 * sin(vPlace.x * 1.5 + vPlace.y * 2.6 + bend * 2.0);
    // The shaft's lip, truer than the bed's own corners draw it.
    float in_ = 1.0 - smoothstep(${(HOLE_R - 0.9).toFixed(1)}, ${(HOLE_R + 0.2).toFixed(1)}, length(vPlace - uHole) + 0.35 * sin(atan(vPlace.y - uHole.y, vPlace.x - uHole.x) * 9.0));
    depth = max(depth, in_ * 46.0);
  #endif
  float light = 0.62 + 0.5 * max(0.0, dot(n, normalize(vec3(0.35, 0.85, 0.3))));
  vec2 net = vAt.xz * 0.062 + 0.12 * sin(vAt.zx * 0.35 + uTime * 0.25) * 0.4;
  float caustic = min(texture2D(uCaustics, net + vec2(uTime * 0.008, uTime * 0.005)).r, texture2D(uCaustics, net * 1.31 - vec2(uTime * 0.006, -uTime * 0.007)).r);
  float under = max(depth, 0.0);
  float sun = smoothstep(0.8, 6.0, under) * exp(-under * 0.045) * max(n.y, 0.0);
  vec3 col = tint * (light + caustic * caustic * sun * 1.6);
  vec3 blue = mix(vec3(0.006, 0.27, 0.46), vec3(0.003, 0.05, 0.21), smoothstep(6.0, 30.0, under));
  col = mix(col * mix(vec3(1.0), vec3(0.72, 0.98, 1.0), smoothstep(0.0, 4.0, under)), blue, 1.0 - exp(-under * uMurk));
  #ifdef BED
    // Foam where the sand meets the sea, coming and going.
    float edge = 0.28 + 0.18 * sin(uTime * 1.1 + vPlace.x * 0.6 + vPlace.y * 0.5);
    col = mix(col, vec3(0.93, 1.0, 1.0), 0.85 * (1.0 - smoothstep(0.0, 0.22, abs(vAt.y - edge))));
  #endif
  vec2 screen = vClip.xy / vClip.w;
  // Behind the board: calmer and deeper.
  vec2 off = max(abs(screen - uCalm.xy) - uCalm.zw * 0.7, 0.0) / vec2(0.34, 0.42);
  float calm = 1.0 - smoothstep(0.0, 1.0, length(off));
  // The wreck (hardly any murk) keeps its wood's color, or its dark side turns plain blue.
  col = mix(col, vec3(0.004, 0.14, 0.33), calm * (uMurk < 0.02 ? 0.15 : 0.58));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  float up = screen.y * 0.5 + 0.5;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, mix(0.0, 0.5, smoothstep(0.62, 0.98, up)));
  gl_FragColor.a = 1.0 - smoothstep(0.9, 1.0, up);
}`,
  });
}

/** One shade on every corner (or worked out for each), and how far the water moves it. */
function shaded(geom: THREE.BufferGeometry, tone: (x: number, y: number, z: number) => number, sway: (y: number) => number = () => 0): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom;
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const p = g.attributes.position;
  const [color, move] = [new Float32Array(p.count * 3), new Float32Array(p.count)];
  for (let i = 0; i < p.count; i++) {
    color.fill(tone(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
    move[i] = sway(p.getY(i));
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('sway', new THREE.BufferAttribute(move, 1));
  return g;
}

/** The corals, each about one unit across and standing on y = 0. */
function coralShapes(): THREE.BufferGeometry[] {
  const rnd = seeded(61);
  // Brain coral: a dome, furrowed.
  const brain = new THREE.IcosahedronGeometry(0.6, 2).scale(1, 0.7, 1).translate(0, 0.18, 0);
  // Staghorn: branches splaying out, pale at their tips.
  const horns = Array.from({ length: 11 }, (_, i) => {
    const [a, lean, len] = [i * 2.4, 0.25 + (i / 11) * 0.85, 0.75 + rnd() * 0.45];
    return new THREE.CylinderGeometry(0.035, 0.085, len, 4, 1).translate(0, len / 2, 0).rotateZ(-lean).rotateY(a);
  });
  // Table coral: a broad plate on a stalk, another above it.
  const plate = (r: number, y: number, x: number, z: number) => {
    const g = new THREE.CylinderGeometry(r, r * 0.72, 0.1, 11).translate(x, y, z);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.1 * Math.sin(Math.atan2(p.getZ(i) - z, p.getX(i) - x) * 4 + r * 9);
      p.setXYZ(i, x + (p.getX(i) - x) * k, p.getY(i), z + (p.getZ(i) - z) * k);
    }
    return g;
  };
  const table = [plate(0.72, 0.42, 0, 0), plate(0.42, 0.72, 0.22, 0.1), new THREE.CylinderGeometry(0.12, 0.2, 0.7, 6).translate(0.1, 0.33, 0.04)];
  // Tube sponges: a clutch of chimneys, dark inside.
  const tubes = [[0, 0, 0.95], [0.27, 0.1, 0.7], [-0.22, 0.17, 0.6], [0.04, -0.27, 0.78], [-0.25, -0.15, 0.45]].flatMap(([x, z, h]) => [
    shaded(new THREE.CylinderGeometry(0.15, 0.11, h, 7, 1, true).translate(x, h / 2, z), (_x, y) => 0.62 + 0.45 * (y / h)),
    shaded(new THREE.CircleGeometry(0.12, 7).rotateX(-Math.PI / 2).translate(x, h - 0.05, z), () => 0.22),
  ]);
  // Sea fans: flat, lacy, swaying across the current.
  const fans = [0, 1, 2].map((i) => {
    const g = new THREE.CircleGeometry(0.62, 12, 0.35, Math.PI - 0.7);
    const p = g.attributes.position;
    for (let v = 1; v < p.count; v++) p.setXYZ(v, p.getX(v) * (v % 2 ? 1 : 0.84), p.getY(v) * (v % 2 ? 1.15 : 0.95), 0);
    return g.rotateX(-0.45).rotateY(i * 1.1 - 0.6).translate((i - 1) * 0.3, 0, (i % 2) * 0.25);
  });
  // Soft coral: a tuft of fingers, waving.
  const tuft = Array.from({ length: 16 }, (_, i) => {
    const r = Math.sqrt(i / 16) * 0.5;
    return new THREE.ConeGeometry(0.075, 0.42 + rnd() * 0.2, 4).translate(Math.cos(i * 2.4) * r, 0.24, Math.sin(i * 2.4) * r);
  });
  const rock = new THREE.DodecahedronGeometry(0.62, 0).scale(1, 0.62, 0.86).translate(0, 0.12, 0);
  return [
    shaded(brain, (x, y, z) => 0.7 + 0.35 * y + 0.3 * Math.sin(x * 17 + 3 * Math.sin(z * 9)) * Math.sin(z * 15 + 2 * Math.sin(x * 11))),
    shaded(mergeGeometries(horns), (_x, y) => 0.6 + 0.65 * y),
    shaded(mergeGeometries(table), (x, y, z) => (y > 0.4 ? 0.8 + 0.3 * Math.hypot(x, z) : 0.45)),
    mergeGeometries(tubes),
    shaded(mergeGeometries(fans), (x, y) => 0.72 + 0.4 * y + 0.1 * Math.sin(Math.atan2(y, x) * 14), (y) => y * 0.16),
    shaded(mergeGeometries(tuft), (_x, y) => 0.6 + 1.1 * y, (y) => y * 0.22),
    shaded(rock, (_x, y) => 0.7 + 0.35 * y),
  ];
}

/** What each coral comes in, brightest reef colors; the water mutes them. */
const HUES: number[][] = [
  [0xf0b45c, 0xe58a72, 0xc7d27a, 0xd99ad0],
  [0xff9a6a, 0xf7c566, 0xb9a0f5, 0xffb4c4],
  [0xe88fa8, 0xc58ae0, 0xf2a877, 0x8fd0b8],
  [0xf7d25a, 0xb07ae8, 0xf2795f],
  [0xd458a0, 0xa45fe0, 0xf0684f],
  [0xff8fb0, 0xffc07a, 0xc9f08a],
  [0x8f8a7c, 0x7d8a76, 0x9c8c86],
];
/** How many of each. */
const COUNTS = [330, 420, 260, 190, 230, 300, 260];

/** Cells of `CELL` either way of the middle, for what stands on the bed. */
const CELL = 2;
const TOPS = 180;

export class Reef {
  readonly group = new THREE.Group();
  private hole = { uHole: { value: new THREE.Vector2() } };
  private bed: THREE.Mesh;
  private corals: THREE.InstancedMesh[];
  private kelp: THREE.InstancedMesh;
  private wreck: THREE.Mesh;
  private placed = '';
  private depth: ReturnType<typeof makeBed> | null = null;
  /** The top of what grows or lies in each cell of the sea (its depth), for `roof`. */
  private tops = new Float32Array(TOPS * TOPS);
  /** The sand's depth in each cell, worked out as it's asked for. */
  private sand = new Float32Array(TOPS * TOPS);
  /** How deep all that grows in each cell must keep, for the swimmers' ways. */
  private keep = new Float32Array(TOPS * TOPS);
  /** The way of each swim last asked for; null where there's none. */
  ways: ({ x: number; z: number }[] | null)[] = [];

  constructor(water: Water) {
    const material = underwater(water, 0.045);
    this.bed = new THREE.Mesh(new THREE.BufferGeometry(), underwater(water, 0.072, this.hole));
    this.bed.renderOrder = -9;
    this.corals = coralShapes().map((shape, i) => new THREE.InstancedMesh(shape, material, COUNTS[i]));
    this.kelp = new THREE.InstancedMesh(kelpGeometry(), material, 170);
    this.wreck = new THREE.Mesh(galleonGeometry(), underwater(water, 0.01));
    this.group.add(this.bed, ...this.corals, this.kelp, this.wreck);
    for (const m of [this.bed, ...this.corals, this.kelp, this.wreck]) {
      m.frustumCulled = false;
      if (m !== this.bed) m.renderOrder = -8;
    }
  }

  /**
   * Lay the bed out round the landmarks, y = 0 at the sea; find each swim's way over it, and plant the coral, kept low along
   * them (on its own it left the manta nowhere to swim). Only when they've moved: a window resized often leaves them be.
   */
  lay(at: Landmarks, swims: Omit<Swim, 'roof'>[] = []): void {
    const key = [...Object.values(at), ...(swims[0]?.others ?? [])].map((s) => `${Math.round(s.x)},${Math.round(s.z)}`).join(' ');
    if (key === this.placed) return;
    this.placed = key;
    const bed = (this.depth = makeBed(at));
    this.tops.fill(Infinity);
    this.sand.fill(NaN);
    this.keep.fill(0);
    // The wreck's masts and the kelp reach up to the surface.
    this.top(at.wreck.x, at.wreck.z, WRECK_R, 0);
    this.top(at.kelp.x, at.kelp.z, KELP_R + 2, 0);
    this.ways = swims.map((swim) => swimway({ ...swim, roof: (x, z) => this.roof(x, z) }));
    this.ways.forEach((way, i) => {
      const { half, need } = swims[i];
      way?.forEach((p, n) => {
        const q = way[Math.min(n + 1, way.length - 1)];
        for (const t of [0, 0.5]) this.cells(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t, half + 3, (c) => (this.keep[c] = Math.max(this.keep[c], need)));
      });
    });
    this.hole.uHole.value.set(at.hole.x, at.hole.z);
    this.layBed(bed, at);
    this.plant(bed, at);
    this.wreck.position.set(at.wreck.x, -bed(at.wreck.x, at.wreck.z).depth + 0.4, at.wreck.z);
  }

  /** Every cell within `r` of a point. */
  private cells(x: number, z: number, r: number, each: (cell: number) => void): void {
    const cell = (v: number) => clamp(Math.floor(v / CELL) + TOPS / 2, 0, TOPS - 1);
    const reachAll = (r + CELL * 0.7) ** 2;
    for (let i = cell(x - r); i <= cell(x + r); i++)
      for (let j = cell(z - r); j <= cell(z + r); j++) {
        const dx = (i - TOPS / 2 + 0.5) * CELL - x;
        const dz = (j - TOPS / 2 + 0.5) * CELL - z;
        if (dx * dx + dz * dz <= reachAll) each(i * TOPS + j);
      }
  }

  /** Something reaching up to this depth stands within `r` of here. */
  private top(x: number, z: number, r: number, depth: number): void {
    this.cells(x, z, r, (c) => (this.tops[c] = Math.min(this.tops[c], depth)));
  }

  /** How deep the shallowest thing in a point's cell lies: the sand, or what stands on it. */
  roof(x: number, z: number): number {
    const [i, j] = [Math.floor(x / CELL) + TOPS / 2, Math.floor(z / CELL) + TOPS / 2];
    if (!this.depth || i < 0 || j < 0 || i >= TOPS || j >= TOPS) return 0;
    const c = i * TOPS + j;
    if (Number.isNaN(this.sand[c])) this.sand[c] = this.depth((i - TOPS / 2 + 0.5) * CELL, (j - TOPS / 2 + 0.5) * CELL).depth;
    return Math.min(this.tops[c], this.sand[c]);
  }

  /**
   * Rings of corners, closer together near the board, where they're seen from nearest; the atoll and the blue hole get finer
   * rings of their own, laid over the bed, which sinks out of the way under them (their edges came out jagged).
   */
  private layBed(bed: ReturnType<typeof makeBed>, at: Landmarks): void {
    const fine = [{ ...at.atoll, r: ATOLL_R + 9, sink: 4 }, { ...at.hole, r: HOLE_R + 7, sink: 50 }];
    const grids = [
      { x: 0, z: 0, round: 176, out: 92, r: (k: number) => 8 + (BED - 8) * k ** 1.65, sink: 0 },
      ...fine.map(({ x, z, r }) => ({ x, z, round: 84, out: 28, r: (k: number) => 0.01 + r * k, sink: 1 })),
    ];
    const count = grids.reduce((n, g) => n + (g.round + 1) * (g.out + 1), 0);
    const [position, color] = [new Float32Array(count * 3), new Float32Array(count * 3)];
    const index = new Uint32Array(grids.reduce((n, g) => n + g.round * g.out * 6, 0));
    let e = 0;
    const paint = new THREE.Color();
    const [sand, wet, rock, moss, rose] = [0xf2e2b6, 0xd9cb9e, 0x8d8f78, 0x62805f, 0xa77a86].map((c) => new THREE.Color(c));
    const speckle = noise2(23);
    let v = 0;
    for (const g of grids) {
      const first = v;
      for (let j = 0; j <= g.out; j++) {
        const r = g.r(j / g.out);
        for (let i = 0; i <= g.round; i++, v++) {
          const a = (i / g.round) * Math.PI * 2;
          const x = g.x + Math.cos(a) * r;
          const z = g.z + Math.sin(a) * r;
          const { depth, coral } = bed(x, z);
          // The fine rings' last one tucks under the bed; the bed sinks under them.
          let down = g.sink && j === g.out ? 1.5 : 0;
          if (!g.sink) for (const f of fine) if (reach(x - f.x, z - f.z) < f.r - 4) down = f.sink;
          position[v * 3] = x;
          position[v * 3 + 1] = -depth - down;
          position[v * 3 + 2] = z;
          const s = speckle(x * 0.5 + 90, z * 0.5 + 90);
          paint.copy(sand).lerp(wet, s * 0.8);
          paint.lerp(s > 0.55 ? moss : s < 0.3 ? rose : rock, coral * 0.8);
          paint.toArray(color, v * 3);
        }
      }
      for (let j = 0; j < g.out; j++)
        for (let i = 0; i < g.round; i++) {
          const a = first + j * (g.round + 1) + i;
          const b = a + g.round + 1;
          index[e++] = a;
          index[e++] = a + 1;
          index[e++] = b;
          index[e++] = a + 1;
          index[e++] = b + 1;
          index[e++] = b;
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count), 1));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    this.bed.geometry.dispose();
    this.bed.geometry = g;
  }

  private plant(bed: ReturnType<typeof makeBed>, at: Landmarks): void {
    const rnd = seeded(77);
    const spot = new THREE.Object3D();
    const hue = new THREE.Color();
    // Gardens: a clump is mostly one coral in one color, as colonies grow, with strays among it.
    this.corals.forEach((mesh, kind) => {
      let made = 0;
      const box = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!);
      const spread = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z);
      for (let tries = 0; made < COUNTS[kind] && tries < 6000; tries++) {
        const [a, r] = [rnd() * Math.PI * 2, 16 + rnd() ** 0.75 * (CORAL_OUT - 16)];
        const [mx, mz] = [Math.cos(a) * r, Math.sin(a) * r];
        if (rnd() > bed(mx, mz).coral) continue;
        const color = HUES[kind][Math.floor(rnd() * HUES[kind].length)];
        const many = kind === 6 ? 2 : 3 + Math.floor(rnd() * 6);
        for (let c = 0; c < many && made < COUNTS[kind]; c++) {
          const [x, z] = [mx + (rnd() - 0.5) * 8, mz + (rnd() - 0.5) * 8];
          const here = bed(x, z);
          if (here.coral < 0.35 || here.depth < 2.6) continue;
          const size = (1.1 + rnd() ** 2 * (kind ? 2.2 : 1.6)) * (1 + r / 260);
          spot.position.set(x, -here.depth - 0.12, z);
          spot.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
          // Never through the surface, nor up into a swimmer's way.
          let clear = 1.2;
          this.cells(x, z, spread * size, (cell) => (clear = Math.max(clear, this.keep[cell])));
          if (clear > 1.2) clear += spread * size * 0.2;
          if (here.depth - clear < 0.5) continue;
          spot.scale.set(size, Math.min(size * (0.8 + rnd() * 0.4), (here.depth - clear) / Math.max(1, box.max.y)), size);
          spot.updateMatrix();
          // Leaning adds a little.
          this.top(x, z, spread * size, here.depth - box.max.y * spot.scale.y - spread * size * 0.2);
          mesh.setMatrixAt(made, spot.matrix);
          mesh.setColorAt(made++, hue.set(color).multiplyScalar(0.85 + rnd() * 0.3));
        }
      }
      mesh.count = made;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    for (let i = 0; i < this.kelp.instanceMatrix.count; i++) {
      const [a, r] = [i * 2.39996, Math.sqrt((i + 0.5) / this.kelp.instanceMatrix.count) * KELP_R];
      const [x, z] = [at.kelp.x + Math.cos(a) * r + (rnd() - 0.5) * 1.6, at.kelp.z + Math.sin(a) * r + (rnd() - 0.5) * 1.6];
      const { depth } = bed(x, z);
      spot.position.set(x, -depth, z);
      spot.rotation.set(0, rnd() * Math.PI * 2, 0);
      spot.scale.set(1.5 + rnd() * 0.5, (depth - 1) * (0.62 + rnd() * 0.36) * (1 - (r / KELP_R) ** 4 * 0.35), 1.5 + rnd() * 0.5);
      spot.updateMatrix();
      this.kelp.setMatrixAt(i, spot.matrix);
      this.kelp.setColorAt(i, hue.set([0xb8a83e, 0x8fa03c, 0xd0b84a, 0x6f9040][i % 4]).multiplyScalar(0.9 + rnd() * 0.25));
    }
    this.kelp.instanceMatrix.needsUpdate = true;
    this.kelp.instanceColor!.needsUpdate = true;
  }
}

/** A strand of kelp, one unit tall: a stalk with long blades off it by turns, its top spreading on the surface. */
function kelpGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => position.push(...a, ...b, ...c, ...a, ...c, ...d);
  const LEAVES = 13;
  quad([-0.05, 0, 0], [0.05, 0, 0], [0.03, 1, 0], [-0.03, 1, 0]);
  for (let i = 0; i < LEAVES; i++) {
    const [y, a, len] = [0.1 + (i / LEAVES) * 0.9, i * 2.4, 0.75 + 0.35 * Math.sin(i * 1.9)];
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const at = (out: number, side: number, up: number) => [dx * out - dz * side, y + up, dz * out + dx * side];
    quad(at(0, 0, 0), at(len * 0.45, 0.13, 0.035), at(len, 0, 0), at(len * 0.45, -0.13, 0.035));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  return shaded(g, (_x, y) => 0.45 + 0.75 * clamp(y, 0, 1), (y) => Math.max(0, y) ** 1.6 * 1.5);
}
