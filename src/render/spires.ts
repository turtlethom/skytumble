import * as THREE from 'three';
import { Scenery, cloudTexture, seeded } from './scenery';

/**
 * Amethyst Spires' surroundings (world 11): clusters of tall crystal, violet at the foot and pink at the tip, some
 * grown out of stone, rising from a rose haze far under the board; cracked-open geodes floating round it, lined with
 * crystal; thin mist; and a glint now and then off a tip. Calmer than the beams on purpose: they stay the brightest
 * thing on screen. These crystals are six-sided, since the four-sided ones are pieces of the puzzle.
 *
 * Everything is solid and sinks into the page's own sky (`skyAt`, the same gradient the page draws), so nothing shows
 * through anything else. Geodes never hide while the view turns: `frame` settles each where it's clear of the board
 * from all four turns, or leaves it out. If it runs slowly, cut the mist first, then the glints.
 */

/** The page's sky from top to bottom, as in style.css for this world (a test holds the two together). */
export const SKY: [at: number, color: string][] = [
  [0, '#7fb0f0'],
  [0.2, '#a9b9f0'],
  [0.45, '#c6b8ea'],
  [0.72, '#dcbfe6'],
  [1, '#eccde2'],
];

const TIP = new THREE.Color(0xffb0e4);
const MIDDLE = new THREE.Color(0xb868e0);
const FOOT = new THREE.Color(0x6c44c0);
const STONE = new THREE.Color(0x8d829c);
const STONE_DARK = new THREE.Color(0x6a607c);
const AGATE = new THREE.Color(0xf4e6f2);

/** Sizes are for a board ten tiles across; `place` scales the whole scene with the board. */
const BASE = 10;
const SHAPES = 5;
const PER_SHAPE = 19;
const FIELD_RADIUS = 150;
/** The spires' tips, near and far, and how far down one shows before the haze has it. */
const TOP_NEAR = -44;
const TOP_FAR = -30;
const DEPTH = 46;
const GEODES = 8;
/** The sizes a geode may take, biggest first, and where it may float. */
const GEODE_SIZES = [4.2, 3.5, 2.9, 2.4, 2, 1.7];
const GEODE_DISTS = [18, 21, 24, 27, 30, 34, 38, 43, 48, 54, 60];
const GEODE_TOPS = [-8, -12, -16, -20, -24, -28];
/** What a geode sweeps as it bobs and turns, chips and all, in its own sizes. */
const GEODE_REACH = 1.55;
const MIST_LEVELS = [-64, -52];

const glsl = (hex: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;
const SKY_AT = `
  uniform float uHeight;
  uniform float uAspect;
  varying float vDeep;
  vec3 skyAt(float down) {
    vec3 c = ${glsl(SKY[0][1])};
    ${SKY.slice(1)
      .map(([at, color], i) => `c = mix(c, ${glsl(color)}, clamp((down - ${SKY[i][0].toFixed(3)}) / ${(at - SKY[i][0]).toFixed(3)}, 0.0, 1.0));`)
      .join('\n    ')}
    return c;
  }`;

interface Geode {
  group: THREE.Group;
  y: number;
  phase: number;
}

export class SpiresScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = { uTime: { value: 0 }, uHeight: { value: 1 }, uAspect: { value: 1 }, uScale: { value: 1 } };
  private mist: THREE.CanvasTexture[] = [];
  private geodes: Geode[] = [];
  private center = new THREE.Vector3();
  private scale = 1;

  constructor() {
    const tips = this.makeSpires();
    this.group.add(this.makeGlints(tips, 1.7));
    this.makeMist();
    this.makeGeodes();
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.center.set(center.x, 0, center.z);
    this.scale = THREE.MathUtils.clamp(viewSize, 8, 30) / BASE;
    this.uniforms.uScale.value = this.scale;
    this.group.position.copy(this.center);
    this.group.scale.setScalar(this.scale);
  }

  /** Settle each geode where it floats whole on screen from one turn, and clear of the board and the others from all four. */
  frame(views: THREE.PerspectiveCamera[], board: THREE.Vector3[]): void {
    const spots = settleGeodes(views, board, this.center, this.scale, GEODES, hudBoxes());
    this.geodes.forEach((g, i) => {
      const spot = spots[i];
      g.group.visible = !!spot;
      if (!spot) return;
      g.y = spot.y;
      g.group.position.set(spot.x, spot.y, spot.z);
      g.group.scale.setScalar(spot.size);
    });
  }

  update(seconds: number, _dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.uniforms.uTime.value = seconds;
    if (camera instanceof THREE.PerspectiveCamera) this.uniforms.uAspect.value = camera.aspect;
    this.uniforms.uHeight.value = canvasHeight;
    this.mist.forEach((tex, i) => tex.offset.set(seconds * (i ? 0.004 : -0.0025), seconds * 0.0012));
    for (const g of this.geodes) {
      if (!g.group.visible) continue;
      g.group.position.y = g.y + Math.sin(seconds * 0.45 + g.phase) * 0.35;
      g.group.rotation.set(Math.sin(seconds * 0.3 + g.phase) * 0.05, seconds * 0.05 + g.phase, 0);
    }
  }

  /** A material that sinks into the sky with depth (`from` clear, `to` gone; group units) and toward the top of the screen, and shows only this much (`behind`) in the middle, where the board is. */
  private hazed<T extends THREE.Material>(mat: T, from: number, to: number, most: number, behind = 1): T {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uScale;\nvarying float vDeep;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec4 deep = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            deep = instanceMatrix * deep;
          #endif
          vDeep = -(modelMatrix * deep).y / uScale;`,
        );
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SKY_AT}`).replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float up = gl_FragCoord.y / uHeight;
        float clear = ${most.toFixed(3)} * (1.0 - smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, vDeep)) * (1.0 - 0.6 * smoothstep(0.55, 1.0, up));
        vec2 mid = vec2(gl_FragCoord.x / (uHeight * uAspect) - 0.5, up - 0.5) * 2.0;
        clear *= mix(${behind.toFixed(3)}, 1.0, smoothstep(0.45, 0.95, length(mid)));
        gl_FragColor.rgb = mix(skyAt(1.0 - up), gl_FragColor.rgb, clear);`,
      );
    };
    // Each depth range is its own shader.
    mat.customProgramCacheKey = () => `spires ${from} ${to} ${most} ${behind}`;
    return mat;
  }

  /** The clusters, a few shapes many times over; returns the tips glints may catch on. */
  private makeSpires(): THREE.Vector3[] {
    const mat = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc070d0, emissiveIntensity: 0.22 }), -TOP_FAR + 8, -TOP_NEAR + 42, 0.95, 0.55);
    const rnd = seeded(37);
    const meshes = Array.from({ length: SHAPES }, (_, i) => new THREE.InstancedMesh(clusterGeometry(i), mat, PER_SHAPE));
    const [m, q, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
    const count = SHAPES * PER_SHAPE;
    const tips: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const reach = ((i + 0.5) / count) ** 0.62;
      const a = i * Math.PI * (3 - Math.sqrt(5)) + rnd() * 0.3;
      const r = 8 + (FIELD_RADIUS - 8) * reach;
      const at = new THREE.Vector3(Math.cos(a) * r, THREE.MathUtils.lerp(TOP_NEAR, TOP_FAR, reach) - rnd() * 14, Math.sin(a) * r);
      const size = 0.95 + rnd() * 0.55 + reach * 0.6;
      m.compose(at, q.setFromAxisAngle(up, rnd() * 6.28), new THREE.Vector3(size, size * (0.9 + rnd() * 0.3), size));
      meshes[i % SHAPES].setMatrixAt(Math.floor(i / SHAPES), m);
      tips.push(at);
    }
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    return tips;
  }

  /** Thin sheets of mist lying among the spires. */
  private makeMist(): void {
    MIST_LEVELS.forEach((y, i) => {
      const tex = cloudTexture(61 + i * 13);
      tex.repeat.set(3, 3);
      this.mist.push(tex);
      const mat = this.hazed(new THREE.MeshBasicMaterial({ color: 0xfbeaf6, map: tex, transparent: true, depthWrite: false, opacity: 0.42 }), 200, 201, 0.85);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_RADIUS * 2.6, FIELD_RADIUS * 2.6), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.y = y;
      plane.renderOrder = -3 + i;
      plane.frustumCulled = false;
      this.group.add(plane);
    });
  }

  private makeGeodes(): void {
    const mat = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xb060c0, emissiveIntensity: 0.12 }), 200, 201, 0.88);
    for (let i = 0; i < GEODES; i++) {
      const group = new THREE.Group();
      const { geometry, tips } = geodeGeometry(i);
      group.add(new THREE.Mesh(geometry, mat), this.makeGlints(tips, 1.1));
      group.visible = false;
      this.group.add(group);
      this.geodes.push({ group, y: 0, phase: i * 2.1 });
    }
  }

  /** Small four-pointed glints, each flaring for a moment every several seconds. */
  private makeGlints(at: THREE.Vector3[], size: number): THREE.Points {
    const geom = new THREE.BufferGeometry().setFromPoints(at);
    const rnd = seeded(at.length + 5);
    geom.setAttribute('phase', new THREE.Float32BufferAttribute(at.map(() => rnd() * 6.283), 1));
    const points = new THREE.Points(
      geom,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          uniform float uTime; uniform float uHeight; uniform float uScale;
          attribute float phase;
          varying float vFlare;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            // A little toward the camera, so a tip doesn't cut its own glint in half.
            p.xyz *= 1.0 - 0.8 * uScale / max(length(p.xyz), 1.0);
            gl_Position = projectionMatrix * p;
            vFlare = pow(max(0.0, sin(uTime * 0.75 + phase)), 26.0);
            gl_PointSize = ${size.toFixed(2)} * uScale * uHeight * 1.45 * (0.5 + 0.5 * vFlare) / -p.z;
          }`,
        fragmentShader: `
          uniform float uHeight;
          varying float vFlare;
          void main() {
            vec2 d = abs(gl_PointCoord - 0.5) * 2.0;
            float star = max(0.0, 1.0 - (d.x + d.y) - 9.0 * d.x * d.y) + 0.8 * max(0.0, 1.0 - length(d) * 3.5);
            gl_FragColor = vec4(1.0, 0.97, 1.0, min(1.0, star * 1.3) * vFlare * (1.0 - 0.6 * smoothstep(0.6, 1.0, gl_FragCoord.y / uHeight)));
          }`,
      }),
    );
    points.frustumCulled = false;
    points.renderOrder = -1;
    return points;
  }
}

type Paint = (x: number, y: number, z: number) => THREE.Color;

/** Triangles with one flat color each, gathered into one mesh. */
class Facets {
  private position: number[] = [];
  private color: number[] = [];

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, paint: Paint, lift = 1): void {
    for (const p of [a, b, c]) {
      this.position.push(p.x, p.y, p.z);
      const k = paint(p.x, p.y, p.z);
      this.color.push(k.r * lift, k.g * lift, k.b * lift);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, lift = 1): void {
    this.tri(a, b, c, paint, lift);
    this.tri(a, c, d, paint, lift);
  }

  /** A six-sided crystal from `foot` along `way`, its point cut a little off center, as quartz grows. */
  shaft(foot: THREE.Vector3, way: THREE.Vector3, length: number, radius: number, paint: Paint, rnd: () => number): THREE.Vector3 {
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
    const at = (r: number, y: number, a: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(turn).add(foot);
    const spin = rnd() * 6.28;
    const point = radius * (1.7 + rnd() * 0.8);
    const tip = at(radius * 0.3, length, rnd() * 6.28);
    const cuts = Array.from({ length: 6 }, () => length - point - rnd() * radius * 0.7);
    for (let i = 0; i < 6; i++) {
      const [a, b] = [spin + (i / 6) * Math.PI * 2, spin + ((i + 1) / 6) * Math.PI * 2];
      const [p, s] = [at(radius, 0, a), at(radius, 0, b)];
      const [t, u] = [at(radius * 0.86, cuts[i], a), at(radius * 0.86, cuts[(i + 1) % 6], b)];
      const lift = 0.86 + rnd() * 0.26;
      this.quad(p, t, u, s, paint, lift);
      this.tri(t, tip, u, paint, lift * 1.1);
    }
    return tip;
  }

  /** A rough boulder. */
  rock(center: THREE.Vector3, sx: number, sy: number, rnd: () => number, paint: Paint): void {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const at = g.getAttribute('position');
    const seed = rnd() * 9;
    const corner = (i: number) => {
      const p = new THREE.Vector3().fromBufferAttribute(at, i);
      const lump = 0.82 + 0.3 * Math.abs(Math.sin(p.x * 9.7 + p.y * 6.1 + p.z * 17.3 + seed));
      return new THREE.Vector3(p.x * sx, p.y * sy, p.z * sx).multiplyScalar(lump).add(center);
    };
    for (let i = 0; i < at.count; i += 3) this.tri(corner(i), corner(i + 1), corner(i + 2), paint, 0.88 + rnd() * 0.24);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.computeVertexNormals();
    return g;
  }
}

const mixed = new THREE.Color();
const stone: Paint = (x, y, z) => mixed.lerpColors(STONE_DARK, STONE, 0.5 + 0.5 * Math.sin(x * 1.3 + y * 0.9 + z * 1.7));

/** A cluster with its tallest point at the origin, running down out of sight: a main crystal, others leaning off it, and stone on some. */
function clusterGeometry(shape: number): THREE.BufferGeometry {
  const rnd = seeded(101 + shape * 7);
  const f = new Facets();
  const paint: Paint = (_x, y) => {
    const t = Math.min(1, -y / 34);
    return t < 0.4 ? mixed.lerpColors(TIP, MIDDLE, t / 0.4) : mixed.lerpColors(MIDDLE, FOOT, (t - 0.4) / 0.6);
  };
  f.shaft(new THREE.Vector3(0, -DEPTH, 0), new THREE.Vector3(0, 1, 0), DEPTH, 2.5 + rnd() * 0.9, paint, rnd);
  const others = 4 + (shape % 3);
  for (let i = 0; i < others; i++) {
    const a = (i / others) * Math.PI * 2 + rnd() * 0.7;
    const lean = 0.1 + rnd() * 0.28;
    const way = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const drop = 6 + rnd() * 17;
    const length = DEPTH - drop;
    // It leans out from where it stands, so its point ends `drop` under the main one.
    f.shaft(new THREE.Vector3(Math.cos(a) * 1.6, -DEPTH, Math.sin(a) * 1.6), way, length, 1.1 + rnd() * 1.1, paint, rnd);
  }
  if (shape % 2) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      f.rock(new THREE.Vector3(Math.cos(a) * 4, -22 - rnd() * 7, Math.sin(a) * 4), 3 + rnd() * 1.6, 5 + rnd() * 4, rnd, stone);
    }
  }
  return f.geometry();
}

/** A geode one unit in radius, cracked open upward and to one side: rough stone, a pale banded rim, and crystals lining the hollow. */
function geodeGeometry(shape: number): { geometry: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const rnd = seeded(211 + shape * 11);
  const f = new Facets();
  const AROUND = 16;
  const DOWN = 6;
  // How far up the crack runs at each angle, and the shell's lumps.
  const crack = Array.from({ length: AROUND }, (_, i) => 0.12 + 0.13 * Math.sin((i / AROUND) * Math.PI * 4 + shape) + rnd() * 0.16);
  const lumps = Array.from({ length: (DOWN + 1) * AROUND }, () => 0.93 + rnd() * 0.13);
  // From the rim (down = 0) to the bottom, at a share of the outer radius.
  const at = (i: number, down: number, share: number) => {
    const k = i % AROUND;
    const a = (k / AROUND) * Math.PI * 2;
    const drop = THREE.MathUtils.lerp(Math.PI / 2 - crack[k], Math.PI, down / DOWN);
    const r = share * (share === 1 ? lumps[down * AROUND + (down === DOWN ? 0 : k)] : 0.97);
    return new THREE.Vector3(Math.cos(a) * Math.sin(drop) * r, Math.cos(drop) * r * 0.9, Math.sin(a) * Math.sin(drop) * r);
  };
  const [pale, violet, inner] = [() => AGATE, () => MIDDLE, () => FOOT];
  for (let i = 0; i < AROUND; i++) {
    for (let d = 0; d < DOWN; d++) {
      f.quad(at(i, d, 1), at(i + 1, d, 1), at(i + 1, d + 1, 1), at(i, d + 1, 1), stone, 0.86 + rnd() * 0.26);
      f.quad(at(i, d + 1, 0.74), at(i + 1, d + 1, 0.74), at(i + 1, d, 0.74), at(i, d, 0.74), inner);
    }
    // The broken edge: stone's pale agate band, then violet.
    f.quad(at(i, 0, 0.88), at(i + 1, 0, 0.88), at(i + 1, 0, 1), at(i, 0, 1), pale, 0.95 + rnd() * 0.08);
    f.quad(at(i, 0, 0.74), at(i + 1, 0, 0.74), at(i + 1, 0, 0.88), at(i, 0, 0.88), violet, 1.05);
  }
  const tips: THREE.Vector3[] = [];
  const lining: Paint = (x, y, z) => mixed.lerpColors(MIDDLE, TIP, THREE.MathUtils.clamp(1.25 - Math.hypot(x, y, z) * 1.3, 0, 1));
  const CRYSTALS = 34;
  for (let i = 0; i < CRYSTALS; i++) {
    // Spread over the hollow, each growing in from the wall toward the opening.
    const down = Math.PI * (0.56 + 0.44 * Math.sqrt((i + 0.5) / CRYSTALS));
    const a = i * 2.399963 + rnd() * 0.4;
    const foot = new THREE.Vector3(Math.cos(a) * Math.sin(down), Math.cos(down) * 0.9, Math.sin(a) * Math.sin(down)).multiplyScalar(0.76);
    const way = new THREE.Vector3(-foot.x * 0.8, 0.5 - foot.y, -foot.z * 0.8).normalize();
    const tip = f.shaft(foot, way, 0.34 + rnd() * 0.34, 0.09 + rnd() * 0.06, lining, rnd);
    if (i % 5 === 0) tips.push(tip);
  }
  // Chips that broke off, hanging where they split away.
  for (let i = 0; i < 3; i++) {
    const a = shape + i * 0.55;
    const p = new THREE.Vector3(Math.cos(a) * 1.22, 0.42 + i * 0.13, Math.sin(a) * 1.22);
    if (i === 1) f.shaft(p, new THREE.Vector3(0.4, 1, 0.2).normalize(), 0.3, 0.08, lining, rnd);
    else f.rock(p, 0.13 + rnd() * 0.06, 0.1, rnd, stone);
  }
  // Tipped, so the hollow shows from every turn but isn't seen square on.
  const tilt = new THREE.Matrix4().makeRotationZ(-0.4);
  return { geometry: f.geometry().applyMatrix4(tilt), tips: tips.map((t) => t.applyMatrix4(tilt)) };
}

export type Box = { x0: number; x1: number; y0: number; y1: number };
export interface GeodeSpot {
  x: number;
  y: number;
  z: number;
  size: number;
}

/**
 * Where the geodes float, in the scene's own units: going round the turns, each takes the spot that shows it biggest
 * and whole from its turn, and from the other turns it's whole and clear too, or off screen. Null: no room.
 */
export function settleGeodes(views: THREE.PerspectiveCamera[], board: THREE.Vector3[], center: THREE.Vector3, scale: number, count: number, hud: Box[]): (GeodeSpot | null)[] {
  const p = new THREE.Vector3();
  // The board's outline on screen from each turn: every line through two of its corners with the rest all on one side,
  // as [x, y, offset] pointing outward. A box past any one of them is clear of the board.
  const outlines = views.map((cam) => {
    const at = board.map((c) => p.copy(c).project(cam).clone());
    const sides: [number, number, number][] = [];
    for (const a of at) {
      for (const b of at) {
        const [nx, ny] = [b.y - a.y, a.x - b.x];
        const l = Math.hypot(nx, ny);
        if (l < 1e-6) continue;
        const off = (nx * a.x + ny * a.y) / l;
        if (at.every((c) => (nx * c.x + ny * c.y) / l <= off + 1e-6)) sides.push([nx / l, ny / l, off]);
      }
    }
    return sides;
  });
  const clearOf = (v: number, b: Box) => outlines[v].some(([nx, ny, off]) => nx * (nx > 0 ? b.x0 : b.x1) + ny * (ny > 0 ? b.y0 : b.y1) > off + 0.02);
  const shown: Box[][] = views.map(() => []);
  const taken: GeodeSpot[] = [];
  const meets = (a: Box, b: Box, pad: number) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

  /** The geode's box on screen from a turn: null if it's off screen, false if it's cut off or in the way. */
  const boxAt = (v: number, x: number, y: number, z: number, size: number): Box | null | false => {
    const cam = views[v];
    p.set(center.x + x * scale, y * scale, center.z + z * scale).applyMatrix4(cam.matrixWorldInverse);
    const reach = size * GEODE_REACH * scale;
    const near = -p.z - reach;
    if (near < cam.near) return -p.z + reach < cam.near ? null : false;
    const [px, py] = [cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]];
    const [cx, cy, rx, ry] = [(p.x * px) / -p.z, (p.y * py) / -p.z, (reach * px) / near, (reach * py) / near];
    const b = { x0: cx - rx, x1: cx + rx, y0: cy - ry, y1: cy + ry };
    if (b.x0 > 1 || b.x1 < -1 || b.y0 > 1 || b.y1 < -1) return null;
    if (b.x0 < -0.98 || b.x1 > 0.98 || b.y0 < -0.96 || b.y1 > 0.97) return false;
    if (!clearOf(v, b) || hud.some((h) => meets(b, h, 0.01)) || shown[v].some((o) => meets(b, o, 0.05))) return false;
    return b;
  };

  return Array.from({ length: count }, (_, i) => {
    const v = i % views.length;
    let best: (GeodeSpot & { score: number; boxes: (Box | null)[] }) | null = null;
    for (let deg = 0; deg < 360; deg += 6) {
      const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      for (const dist of GEODE_DISTS) {
        for (const y of GEODE_TOPS) {
          const [x, z] = [cos * dist, sin * dist];
          for (const size of GEODE_SIZES) {
            if (taken.some((t) => Math.hypot(t.x - x, t.y - y, t.z - z) < (t.size + size) * GEODE_REACH)) continue;
            const own = boxAt(v, x, y, z, size);
            if (!own) continue;
            const score = own.x1 - own.x0;
            if (best && score <= best.score) break;
            const boxes = views.map((_, w) => (w === v ? own : boxAt(w, x, y, z, size)));
            if (boxes.some((b) => b === false)) continue;
            best = { x, y, z, size, score, boxes: boxes as (Box | null)[] };
            break;
          }
        }
      }
    }
    if (!best) return null;
    best.boxes.forEach((b, w) => b && shown[w].push(b));
    const spot = { x: best.x, y: best.y, z: best.z, size: best.size };
    taken.push(spot);
    return spot;
  });
}

/** The HUD's boxes on screen (the title, the score, the buttons), so geodes float clear of them. */
function hudBoxes(): Box[] {
  const stage = document.getElementById('stage')?.getBoundingClientRect();
  if (!stage?.width) return [];
  return ['.top .brand', '.top .score', '.bottom .actions', '.bottom .help'].flatMap((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (!r?.width) return [];
    const nx = (px: number) => ((px - stage.left) / stage.width) * 2 - 1;
    const ny = (py: number) => 1 - ((py - stage.top) / stage.height) * 2;
    return [{ x0: nx(r.left), x1: nx(r.right), y0: ny(r.bottom), y1: ny(r.top) }];
  });
}
