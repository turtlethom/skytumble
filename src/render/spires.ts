import * as THREE from 'three';
import { Facets, Paint } from './facets';
import { Armadillo } from './armadillo';
import { GEODE_REACH, geodeGeometry } from './geode';
import { FALL_LONG, ISLE, NOTCH, geodeIsleGeometry, makeFalls, makePool } from './geodeisle';
import { type Foot, MistPools, givingWay, POOL_Y, settlePools } from './mistpools';
import { Scenery, cloudTexture, seeded } from './scenery';
import { type Box, type IslandShape, type IslandSpot, settle } from './settle';
import { WHALE_SWIM, WhalePod } from './spirelife';
import { ARCH_TURN, type Ball, type MarkSpot, RING_TURN, archGeometry, placeMarks, ringGeometry } from './spiremarks';

/**
 * Amethyst Spires' surroundings (world 11): clusters of tall crystal, violet at the foot and pink at the tip, some
 * grown out of stone, rising from a rose haze far under the board; cracked-open geodes floating round it, lined with
 * crystal, two of them islands with a pool that spills over; a floor of violet stone far below with still water on it, through thin mist (mistpools.ts); and a glint now and then off a tip. Calmer than the beams on purpose: they stay the brightest
 * thing on screen. These crystals are six-sided, since the four-sided ones are pieces of the puzzle.
 *
 * Everything is solid and sinks into the page's own sky (`skyAt`, the same gradient the page draws), so nothing shows
 * through anything else. Geodes never hide while the view turns: `frame` settles them as Coral Cay's islands are
 * (settle.ts), each turn with its own, whole on screen and clear of the board from all four turns. If it runs slowly, cut the mist first, then the glints.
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

/** Sizes are for a board ten tiles across; `place` scales the whole scene with the board. */
const BASE = 10;
const SHAPES = 5;
const PER_SHAPE = 19;
const FIELD_RADIUS = 150;
/** The spires' tips, near and far, and how far down one shows before the haze has it. */
const TOP_NEAR = -44;
const TOP_FAR = -30;
const DEPTH = 46;
/** The geodes, biggest first, by radius: the two islands (the first belongs in the opening view), then the rest. */
const ISLES = 2;
const GEODE_SIZES = [6.9, 5.8, 3.6, 3.5, 3.3, 3.2, 3, 2.9];
/** Where they may float. */
const GEODE_DISTS = [20, 23, 26, 30, 34, 38, 43, 48, 54, 60];
const GEODE_TOPS = [-6, -10, -14, -18, -22, -26];
/** The way the whales' ring is counted when no board leaves them one, how deep they swim, and the room they take. */
const NO_WHALES = 60;
const WHALE_Y = -36;
const WHALE_ROOM = 6;
const MIST_LEVELS = [-59.5, -52];

const glsl = (hex: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;
const SKY_AT = `
  uniform float uHeight;
  uniform float uAspect;
  varying float vDeep;
  varying float vShine;
  vec3 skyAt(float down) {
    vec3 c = ${glsl(SKY[0][1])};
    ${SKY.slice(1)
      .map(([at, color], i) => `c = mix(c, ${glsl(color)}, clamp((down - ${SKY[i][0].toFixed(3)}) / ${(at - SKY[i][0]).toFixed(3)}, 0.0, 1.0));`)
      .join('\n    ')}
    return c;
  }`;

interface Geode {
  group: THREE.Group;
  shape: IslandShape;
  y: number;
  /** The way it faces: its turn's camera. */
  way: number;
  phase: number;
  /** An island's fall, stretched to its room. */
  fall?: THREE.Mesh;
  /** Which stretch of its fall passes behind the board from each turn. */
  behind?: ([number, number] | null)[];
}

/** The whales and the armadillo's island up close on a strip of floor, for `?sheet=crystal&whale`. */
export function makeSpireLifeCloseUp(): { group: THREE.Group; update(seconds: number, canvasHeight: number): void } {
  const scene = new SpiresScenery();
  return scene.closeUp();
}

export class SpiresScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = { uTime: { value: 0 }, uHeight: { value: 1 }, uAspect: { value: 1 }, uScale: { value: 1 } };
  private mist: THREE.CanvasTexture[] = [];
  private geodes: Geode[] = [];
  private armadillo = new Armadillo();
  private pools!: MistPools;
  private spires: THREE.InstancedMesh[] = [];
  private spireGlints!: THREE.Points;
  /** Which way the camera looks from at each of its four turns. */
  private sides: THREE.Vector3[] = [];
  private marks!: Record<'ring' | 'arch', THREE.Group>;
  cue?: (sound: string, into?: number) => boolean;
  private pod = new WhalePod((mat, swim) => this.hazed(mat, 34, 84, 0.95, 1, WHALE_SWIM, swim), this.uniforms);
  private center = new THREE.Vector3();
  private scale = 1;

  constructor() {
    this.pod.onBreath = () => this.cue?.('whaleBreath');
    this.makeSpires();
    this.makeMist();
    this.makeGeodes();
    this.makeMarks();
    this.pools = new MistPools(
      this.uniforms,
      this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xb070d0, emissiveIntensity: 0.16 }), 46, 96, 0.92, 0.5, '', {}, 1),
      this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc070d0, emissiveIntensity: 0.22 }), 52, 106, 0.95, 0.6),
    );
    this.group.add(this.pools.group);
    this.group.add(this.pod.group);
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.center.set(center.x, 0, center.z);
    this.scale = THREE.MathUtils.clamp(viewSize, 8, 30) / BASE;
    this.uniforms.uScale.value = this.scale;
    this.group.position.copy(this.center);
    this.group.scale.setScalar(this.scale);
    this.pod.start();
  }

  /** Settle the whales, the landmarks and the geodes for this level's board. */
  frame(views: THREE.PerspectiveCamera[], board: THREE.Vector3[]): void {
    // The whales keep clear of the board itself; the headroom over it is only air.
    const floor = board.filter((c) => c.y <= 0);
    const outlines = views.map((cam) => outlineOf(cam, floor));
    const way = this.pod.settle(views, outlines, this.center, this.scale) || NO_WHALES;
    const { balls, ...marks } = placeMarks(views, this.center, this.scale, way);
    for (const key of ['ring', 'arch'] as const) {
      this.marks[key].position.copy(marks[key].at);
      this.marks[key].scale.setScalar(marks[key].size);
    }
    const spots = settleGeodes(views, board, this.center, this.scale, this.geodes.map((g) => g.shape), hudBoxes(), balls, way);
    this.geodes.forEach((g, i) => {
      const spot = spots[i];
      g.group.visible = !!spot;
      if (!spot) return;
      const size = GEODE_SIZES[i] * spot.k;
      g.y = spot.top;
      g.way = (spot.turn * Math.PI) / 2;
      g.group.position.set(spot.x, spot.top, spot.z);
      g.group.scale.setScalar(size);
      if (!g.fall) return;
      // A small island's water keeps its body, or from far off it thins to a line.
      g.fall.scale.x = g.fall.scale.z = THREE.MathUtils.clamp(0.85 / spot.k, 1, 2);
      g.fall.scale.y = ((spot.top - POOL_Y) * spot.reach) / (size * FALL_LONG);
      const foot = footOf(spot, i);
      g.behind = views.map((cam, v) => fallBehind(cam, outlines[v], foot, spot, this.center, this.scale));
    });
    this.sides = views.map((cam) => cam.position.clone().sub(this.center).setY(0).normalize());
    const feet = [...SPIRES.flatMap((s) => s.feet), ...marksFeet(marks, balls)];
    const pools = settlePools(views, outlines, this.center, this.scale, fallsOf(spots), coveredBy(views, spots, this.center, this.scale, hudBoxes()), feet);
    const gone = givingWay(pools, feet);
    this.standSpires(gone);
    this.pools.place(pools, feet.filter((f) => f.spire === undefined || !gone.has(f.spire)));
    // A fall with a pool to land in keeps some body to the end; any other thins to nothing.
    this.geodes.forEach((g, i) => {
      const spot = spots[i];
      if (!g.fall || !spot) return;
      const foot = footOf(spot, i);
      (g.fall.material as THREE.ShaderMaterial).uniforms.uEnd.value = pools.some((p) => p.fall && p.x === foot.x && p.z === foot.z) ? 0.45 : 0;
    });
  }

  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.uniforms.uTime.value = seconds;
    if (camera instanceof THREE.PerspectiveCamera) this.uniforms.uAspect.value = camera.aspect;
    this.uniforms.uHeight.value = canvasHeight;
    this.mist.forEach((tex, i) => tex.offset.set(seconds * (i ? 0.004 : -0.0025), seconds * 0.0012));
    this.armadillo.update(seconds);
    this.pod.update(seconds, dt, camera, this.center, this.scale);
    // How square the camera is to each of its four sides, easing between them as it turns.
    const [ex, ez] = [camera.position.x - this.center.x, camera.position.z - this.center.z];
    const near = this.sides.map((s) => Math.max(0, (s.x * ex + s.z * ez) / (Math.hypot(ex, ez) || 1)) ** 6);
    const total = near.reduce((a, b) => a + b, 0) || 1;
    for (const g of this.geodes) {
      if (!g.group.visible) continue;
      if (g.fall && g.behind) {
        let [from, to, much] = [0, 0, 0];
        g.behind.forEach((b, v) => {
          if (!b) return;
          const w = near[v] / total;
          from += b[0] * w;
          to += b[1] * w;
          much += w;
        });
        (g.fall.material as THREE.ShaderMaterial).uniforms.uBehind.value.set(much ? from / much : 0, much ? to / much : 1, much);
      }
      g.group.position.y = g.y + Math.sin(seconds * 0.45 + g.phase) * 0.3;
      // An island only sways; the others turn a little each way, their hollows to the turn they're for.
      const swing = g.fall ? 0.03 : 0.5;
      g.group.rotation.set(g.fall ? 0 : Math.sin(seconds * 0.3 + g.phase) * 0.05, g.way + (g.fall ? 0 : HOLLOW) + Math.sin(seconds * 0.11 + g.phase) * swing, 0);
    }
  }

  /** The first whale, the calf and the armadillo's island, side by side near the board. */
  closeUp(): { group: THREE.Group; update(seconds: number, canvasHeight: number): void } {
    const group = new THREE.Group();
    const isle = this.geodes[0].group;
    isle.visible = true;
    isle.position.set(-3, 1.2, 0.2);
    isle.scale.setScalar(2.4);
    group.add(isle, this.pod.pose(0.42));
    return {
      group,
      update: (seconds, canvasHeight) => {
        this.uniforms.uTime.value = seconds;
        this.uniforms.uHeight.value = canvasHeight;
        this.armadillo.update(seconds);
        this.pod.swim(seconds);
      },
    };
  }

  /** A material that sinks into the sky with depth (`from` clear, `to` gone; group units) and toward the top of the screen, and shows only this much (`behind`) in the middle, where the board is. `top` is how much the top of the screen takes. `bend` moves its points first, with its `own` uniforms. */
  private hazed<T extends THREE.Material>(mat: T, from: number, to: number, most: number, behind = 1, bend = '', own = {}, top = 0.6): T {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms, own);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uScale;\nuniform float uSwim;\nvarying float vDeep;\nattribute float shine;\nvarying float vShine;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvShine = shine;\n${bend}`)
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
        #ifdef USE_COLOR
          // Light of its own, from within.
          gl_FragColor.rgb += vColor.rgb * vShine;
        #endif
        float up = gl_FragCoord.y / uHeight;
        float clear = ${most.toFixed(3)} * (1.0 - smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, vDeep)) * (1.0 - ${top.toFixed(2)} * smoothstep(0.55, 1.0, up));
        vec2 mid = vec2(gl_FragCoord.x / (uHeight * uAspect) - 0.5, up - 0.5) * 2.0;
        clear *= mix(${behind.toFixed(3)}, 1.0, smoothstep(0.45, 0.95, length(mid)));
        gl_FragColor.rgb = mix(skyAt(1.0 - up), gl_FragColor.rgb, clear);`,
      );
    };
    // Each depth range is its own shader.
    mat.customProgramCacheKey = () => `spires ${from} ${to} ${most} ${behind} ${bend.length} ${top}`;
    return mat;
  }

  /** The clusters, a few shapes many times over, and the glints on their tips. */
  private makeSpires(): void {
    const mat = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc070d0, emissiveIntensity: 0.22 }), -TOP_FAR + 8, -TOP_NEAR + 42, 0.95, 0.55);
    this.spires = CLUSTERS.map((c) => new THREE.InstancedMesh(c.geometry, mat, PER_SHAPE));
    this.spireGlints = this.makeGlints(SPIRES.map((s) => s.at), 1.7);
    this.group.add(this.spireGlints);
    this.standSpires(new Set());
    for (const mesh of this.spires) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** Stand every cluster in its place but those that gave way to a pool, which stay under the floor. */
  private standSpires(gone: Set<number>): void {
    const [m, q, up, at] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
    const glints = this.spireGlints.geometry.getAttribute('position');
    SPIRES.forEach((s, i) => {
      at.copy(s.at);
      if (gone.has(i)) at.y -= 120;
      this.spires[i % SHAPES].setMatrixAt(Math.floor(i / SHAPES), m.compose(at, q.setFromAxisAngle(up, s.turn), new THREE.Vector3(s.size, s.tall, s.size)));
      glints.setXYZ(i, at.x, at.y, at.z);
    });
    glints.needsUpdate = true;
    for (const mesh of this.spires) mesh.instanceMatrix.needsUpdate = true;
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
    const mat = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xb060c0, emissiveIntensity: 0.06 }), 200, 201, 0.94, 1, '', {}, 0.4);
    GEODE_SIZES.forEach((size, i) => {
      const group = new THREE.Group();
      const isle = i < ISLES;
      const { geometry, tips } = isle ? geodeIsleGeometry(41 + i * 6) : geodeGeometry(i);
      group.add(new THREE.Mesh(geometry, mat), this.makeGlints(tips, 1.1));
      const geode: Geode = { group, shape: isle ? isleShape(size) : geodeShape(size, i), y: 0, way: 0, phase: i * 2.1 };
      if (isle) {
        const { spring, fall } = makeFalls(this.uniforms);
        group.add(makePool(this.uniforms), spring, fall);
        geode.fall = fall;
      }
      if (i === 0) group.add(this.armadillo.group);
      group.visible = false;
      this.group.add(group);
      this.geodes.push(geode);
    });
  }

  /** The landmarks across from the third and fourth turns (spiremarks.ts), each facing its own. */
  private makeMarks(): void {
    const mat = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc070d0, emissiveIntensity: 0.16 }), 30, 80, 0.8, 0.5, '', {}, 0.45);
    const stand = (turn: number, ...parts: THREE.Object3D[]) => {
      const group = new THREE.Group();
      group.rotation.y = (turn * Math.PI) / 2;
      group.add(...parts);
      this.group.add(group);
      return group;
    };
    const ring = ringGeometry();
    this.marks = {
      ring: stand(RING_TURN, new THREE.Mesh(ring.geometry, mat), this.makeGlints(ring.tips, 2)),
      arch: stand(ARCH_TURN, new THREE.Mesh(archGeometry(), mat)),
    };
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

const mixed = new THREE.Color();
const stone: Paint = (x, y, z) => mixed.lerpColors(STONE_DARK, STONE, 0.5 + 0.5 * Math.sin(x * 1.3 + y * 0.9 + z * 1.7));

/** A cluster with its tallest point at the origin, running down out of sight: a main crystal, others leaning off it, and stone on some. */
interface Shaft {
  foot: THREE.Vector3;
  way: THREE.Vector3;
  length: number;
  radius: number;
}

function clusterGeometry(shape: number): { geometry: THREE.BufferGeometry; shafts: Shaft[] } {
  const shafts: Shaft[] = [];
  const rnd = seeded(101 + shape * 7);
  const f = new Facets();
  const paint: Paint = (_x, y) => {
    const t = Math.min(1, -y / 34);
    return t < 0.4 ? mixed.lerpColors(TIP, MIDDLE, t / 0.4) : mixed.lerpColors(MIDDLE, FOOT, (t - 0.4) / 0.6);
  };
  const grow = (foot: THREE.Vector3, way: THREE.Vector3, length: number, radius: number) => {
    f.shaft(foot, way, length, radius, paint, rnd);
    shafts.push({ foot, way, length, radius });
  };
  grow(new THREE.Vector3(0, -DEPTH, 0), new THREE.Vector3(0, 1, 0), DEPTH, 2.5 + rnd() * 0.9);
  const others = 4 + (shape % 3);
  for (let i = 0; i < others; i++) {
    const a = (i / others) * Math.PI * 2 + rnd() * 0.7;
    const lean = 0.1 + rnd() * 0.28;
    const way = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const drop = 6 + rnd() * 17;
    const length = DEPTH - drop;
    // It leans out from where it stands, so its point ends `drop` under the main one.
    grow(new THREE.Vector3(Math.cos(a) * 1.6, -DEPTH, Math.sin(a) * 1.6), way, length, 1.1 + rnd() * 1.1);
  }
  if (shape % 2) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      f.rock(new THREE.Vector3(Math.cos(a) * 4, -22 - rnd() * 7, Math.sin(a) * 4), 3 + rnd() * 1.6, 5 + rnd() * 4, rnd, stone);
    }
  }
  return { geometry: f.geometry(), shafts };
}

const CLUSTERS = Array.from({ length: SHAPES }, (_, i) => clusterGeometry(i));

/** Where every cluster stands, and where its crystals and stones come up through the floor. */
export const SPIRES = (() => {
  const rnd = seeded(37);
  const count = SHAPES * PER_SHAPE;
  return Array.from({ length: count }, (_, i) => {
    const reach = ((i + 0.5) / count) ** 0.62;
    const a = i * Math.PI * (3 - Math.sqrt(5)) + rnd() * 0.3;
    const r = 8 + (FIELD_RADIUS - 8) * reach;
    const at = new THREE.Vector3(Math.cos(a) * r, THREE.MathUtils.lerp(TOP_NEAR, TOP_FAR, reach) - rnd() * 14, Math.sin(a) * r);
    // Kept under the whales' way round (spirelife.ts).
    if (r > 28 && r < 80) at.y = Math.min(at.y, -43);
    // And clear of the ring of leaning ones (spiremarks.ts).
    if (Math.hypot(at.x, at.z - 38) < 16) at.y -= 26;
    const size = 0.95 + rnd() * 0.55 + reach * 0.6;
    const turn = rnd() * 6.28;
    const tall = size * (0.9 + rnd() * 0.3);
    const y = (POOL_Y - at.y) / tall;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const feet: Foot[] = CLUSTERS[i % SHAPES].shafts.flatMap(({ foot, way, length, radius }) => {
      const up = (y - foot.y) / way.y;
      if (up < 0 || up > length) return [];
      const [x, z] = [foot.x + way.x * up, foot.z + way.z * up];
      return [{ x: at.x + (x * c + z * s) * size, z: at.z + (z * c - x * s) * size, r: (radius / way.y) * size, spire: i }];
    });
    // The stones round the odd ones' feet.
    if (i % SHAPES % 2 && y > -38 && y < -13) feet.push({ x: at.x, z: at.z, r: 8.6 * size, spire: i });
    return { at, size, tall, turn, feet };
  });
})();

/** Where the landmarks stand: the ring's middle, the arch's two legs. */
export const marksFeet = ({ ring, arch }: { ring: MarkSpot; arch: MarkSpot }, balls: Ball[]): Foot[] => [
  { x: ring.at.x, z: ring.at.z, r: 14 * ring.size },
  ...[balls[balls.length - 17], balls[balls.length - 1]].map((b) => ({ x: b.x, z: b.z, r: 5 * arch.size })),
];

/**
 * The board's outline on screen: every line through two of its corners with the rest all on one side, as
 * [x, y, offset] pointing outward. A box past any one of them is clear of the board.
 */
export type { Box };
export type Outline = [number, number, number][];

export function outlineOf(cam: THREE.PerspectiveCamera, board: THREE.Vector3[]): Outline {
  const at = board.map((c) => c.clone().project(cam));
  const sides: Outline = [];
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
}

export const clearOf = (outline: Outline, b: Box) => outline.some(([nx, ny, off]) => nx * (nx > 0 ? b.x0 : b.x1) + ny * (ny > 0 ? b.y0 : b.y1) > off + 0.02);

/** A geode's hollow faces +x as it's made; this turns it to the camera. */
const HOLLOW = -Math.PI / 2;
const isleShape = (size: number): IslandShape => ({ radius: size * ISLE.reach, depth: size * ISLE.depth, tall: size * ISLE.tall, fallAngle: NOTCH - Math.PI / 2, fallAt: size, faces: true });
const geodeShape = (size: number, kind: number): IslandShape => {
  const [side, up] = GEODE_REACH[kind % 3];
  return { radius: size * side, depth: size * up, tall: size * up, fallAngle: 0, fallAt: 0 };
};
/** Every geode's room, for the tests. */
export const GEODE_SHAPES = GEODE_SIZES.map((size, i) => (i < ISLES ? isleShape(size) : geodeShape(size, i)));

/** What covers the water at each turn: the geodes and the buttons, as boxes on screen. */
export function coveredBy(views: THREE.PerspectiveCamera[], spots: (IslandSpot | null)[], center: THREE.Vector3, scale: number, hud: Box[]): Box[][] {
  const p = new THREE.Vector3();
  return views.map((cam) => [
    ...hud,
    ...spots.flatMap((s, i) => {
      if (!s) return [];
      p.set(center.x + s.x * scale, s.top * scale, center.z + s.z * scale).applyMatrix4(cam.matrixWorldInverse);
      const deep = -p.z;
      if (deep < cam.near) return [];
      const [px, py] = [cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]];
      const r = GEODE_SHAPES[i].radius * s.k * scale * 0.85;
      return [{ x0: ((p.x - r) * px) / deep, x1: ((p.x + r) * px) / deep, y0: ((p.y - r) * py) / deep, y1: ((p.y + r) * py) / deep }];
    }),
  ]);
}

/** Where the islands' falls come down, those that reach the water. */
export const fallsOf = (spots: (IslandSpot | null)[]) => spots.slice(0, ISLES).flatMap((s, i) => (s && s.reach === 1 ? [footOf(s, i)] : []));

/** Where an island's fall comes down. */
export function footOf(s: IslandSpot, i: number): { x: number; z: number } {
  const a = NOTCH - (s.turn * Math.PI) / 2;
  const out = GEODE_SIZES[i] * s.k * 1.18;
  return { x: s.x + Math.cos(a) * out, z: s.z + Math.sin(a) * out };
}

/** Which stretch of a fall passes behind the board from a turn (from, to: 0 at the lip, 1 at its foot), if any does: it dims there, since among lasers bright water seen through a gap in the board reads as a beam. */
export function fallBehind(cam: THREE.PerspectiveCamera, outline: Outline, foot: { x: number; z: number }, spot: IslandSpot, center: THREE.Vector3, scale: number): [number, number] | null {
  const p = new THREE.Vector3();
  let [from, to] = [Infinity, -1];
  for (let i = 0; i <= 50; i++) {
    p.set(center.x + foot.x * scale, (spot.top + (POOL_Y - spot.top) * spot.reach * (i / 50)) * scale, center.z + foot.z * scale).project(cam);
    if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
    if (outline.some(([nx, ny, off]) => nx * p.x + ny * p.y > off + 0.03)) continue;
    from = Math.min(from, i / 50);
    to = i / 50;
  }
  return to < 0 ? null : [from, to];
}


/** Where the geodes float, by Coral Cay's rules for its islands (settle.ts), clear of the landmarks (`balls`) and the whales' `way` too. */
export function settleGeodes(views: THREE.PerspectiveCamera[], board: THREE.Vector3[], center: THREE.Vector3, scale: number, islands: IslandShape[], hud: Box[], balls: Ball[], way: number): (IslandSpot | null)[] {
  const blocked = (x: number, top: number, z: number, r: number, d: number) =>
    (top - d < WHALE_Y + WHALE_ROOM && Math.abs(Math.hypot(x, z) - way) < r + WHALE_ROOM) || balls.some((b) => Math.hypot(b.x - x, b.y - top, b.z - z) < b.r + r);
  return settle({ views, board, center, scale, seaY: POOL_Y, islands, routes: [], hud, dists: GEODE_DISTS, tops: GEODE_TOPS, apart: 3, still: true, opening: true, wholeFalls: true, blocked }).islands;
}

/** The HUD's boxes on screen (the title, the score, the buttons), so geodes float clear of them. */
export function hudBoxes(): Box[] {
  const stage = document.getElementById('stage')?.getBoundingClientRect();
  if (!stage?.width) return [];
  // Dev mode's corner fills in after the level is up, so its place is kept (#dev in style.css).
  const dev = document.body.classList.contains('dev') ? [{ x0: 1 - 640 / stage.width, x1: 1, y0: 1 - 390 / stage.height, y1: 1 - 192 / stage.height }] : [];
  const hud = ['.top .brand', '.top .score', '.bottom .actions', '.bottom .help'].flatMap((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    if (!r?.width) return [];
    const nx = (px: number) => ((px - stage.left) / stage.width) * 2 - 1;
    const ny = (py: number) => 1 - ((py - stage.top) / stage.height) * 2;
    return [{ x0: nx(r.left), x1: nx(r.right), y0: ny(r.bottom), y1: ny(r.top) }];
  });
  return [...hud, ...dev];
}
