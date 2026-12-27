import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Scenery, intoTheSky, seeded, softDot } from './scenery';
import { Box, GULL_MIN, settle } from './settle';
import { ATOLL_R, type Landmarks, type Spot, Reef, makeWater, underwater } from './reef';
import { Manta, Turtle } from './reeflife';
import { buildIsle, makeIsle, fallGeometry, fallMaterial, fallOut, poolMaterial, splashMaterial } from './isles';

/**
 * Coral Cay's surroundings (world 8): the board floats high over a clear lagoon. Far below the glinting surface lies a living
 * reef with a landmark to each turn (reef.ts). Off and low, sandstone islands float over it, each with a hill, palms, and a
 * spring whose creek runs to the edge and pours off into the sea (isles.ts). Gulls wheel round the islands; sailboats, dolphins, a school of rays, and shoals of fish keep to the
 * open sea, and a manta ray and a turtle cross the view now and then (reeflife.ts).
 *
 * Nothing ever hides while the view turns. `frame` gets the camera at its four resting turns, and every
 * island and every route at sea is settled, once per level, where it shows clear of the board from all
 * four (or not at all, on a board that leaves no room). Everything scales with the board, since a big
 * board's camera stands farther back. If it runs slowly, cut the boats first, then the fish, then palm sway.
 */

/** The sea's lit crests, and the pale haze it fades into up the screen. */
const CREST = 'rgba(232, 255, 252, 0.34)';
const HAZE = 0xcfeef0;

/** Sizes are for a board ten tiles across (BASE); `place` scales the whole scene with the board. */
const BASE = 10;
/** The sea far below the board, and how wide it spreads. */
const SEA_Y = -60;
const SEA_RADIUS = 340;
/**
 * How many islands are built (more than show); settle.ts has where they may go. The camera looks steeply
 * down (about 48°), so there's no horizon: far off and low, an island shows in the band above the board.
 */
const ISLANDS = 8;
/** A gull's size round a full-size island; smaller round smaller ones. */
const GULL_SIZE = 1.1;
/** Routes at sea: boats sail round loops, rays and fish swim round theirs, dolphins leap along theirs. */
const BOATS = 3;
const RAY_SCHOOLS = 2;
const RAYS_PER_SCHOOL = 7;
const SHOALS = 2;
const FISH_PER_SHOAL = 60;
const PODS = 2;
const PER_POD = 3;
const SPARKLES = 260;
/**
 * The big swimmers' passes: the first this soon, one every so often, edge to edge in this long (seconds); how far down they swim,
 * how far out they'd rather, half their span, and the water they need under it all, wings down and banking (swimway.ts).
 */
const PASS_EVERY = 46;
const MANTA = { first: 11, lasts: 15, deep: 3.2, lane: 58, half: 8, need: 6.2, size: 1.9 };
/** The turtle keeps to the near water, below the board on screen, where it isn't covered. */
const TURTLE = { first: 28, lasts: 27, deep: 1.8, lane: 36, half: 4, need: 4.4, size: 1.7 };
/** Where on screen (NDC) a landmark may lie, best first among equals. */
const LANDMARK_AT = [[0.6, 0.42], [-0.6, 0.42], [0.62, 0.1], [-0.62, 0.1], [0.58, -0.32], [-0.58, -0.32], [0.3, 0.55], [-0.3, 0.55]];
const LEAP_SECONDS = 1.5;
/** How far a waterfall is thrown out from the edge, bending over as it goes. */
const FALL_KICK = 0.42;

type Uniforms = { uHeight: { value: number }; uHaze: { value: THREE.Color }; uTime: { value: number } };

/**
 * A see-through material whose color sinks into the haze up the screen; it thins out into the page's sky
 * only past `fadeFrom` of the screen's height (the sea's far edge; the falls keep to 0.97, so they show).
 */
function hazed<T extends THREE.Material>(mat: T, uniforms: Uniforms, near: number, far: number, fadeFrom: number, fadeTo: number): T {
  mat.transparent = true;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${intoTheSky(near, far, 0.8, fadeFrom, fadeTo)}`);
  };
  return mat;
}

/** A solid material that only sinks into the haze up the screen, never thinning out (see-through rock read as glass); `wind` sways it by its `sway` attribute. */
function hazedSolid<T extends THREE.Material>(mat: T, uniforms: Uniforms, near = 0.05, far = 0.25, wind = false): T {
  mat.customProgramCacheKey = () => `hazed ${near} ${far} ${wind}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (wind)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  float gust = sin(uTime * 0.9 + position.x * 0.35 + position.z * 0.25) + 0.4 * sin(uTime * 2.3 + position.x * 1.3);
  transformed += sway * vec3(gust, -0.35 * abs(gust), gust * 0.6);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, mix(${near.toFixed(3)}, ${far.toFixed(3)}, smoothstep(0.0, 0.9, gl_FragCoord.y / uHeight)));`,
      );
  };
  return mat;
}

/** One color on every vertex (or one per vertex), so many parts merge into one mesh. */
function colored(geom: THREE.BufferGeometry, color: THREE.Color | number | ((x: number, y: number, z: number) => THREE.Color)): THREE.BufferGeometry {
  const plain = geom.index ? geom.toNonIndexed() : geom;
  plain.deleteAttribute('uv');
  if (!plain.attributes.normal) plain.computeVertexNormals();
  const pos = plain.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const fixed = typeof color === 'number' ? new THREE.Color(color) : color;
  for (let i = 0; i < pos.count; i++) {
    const c = typeof fixed === 'function' ? fixed(pos.getX(i), pos.getY(i), pos.getZ(i)) : fixed;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return plain;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Small waves on the sea: lit crests in twos and threes on clear water, on a big sheet so they don't show as squares where it repeats. */
function seaTexture(): THREE.CanvasTexture {
  const size = 512;
  const rnd = seeded(41);
  const tex = canvasTexture(size, size, (ctx) => {
    ctx.strokeStyle = CREST;
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const [x, y, w] = [rnd() * size, rnd() * size, 5 + rnd() * 9];
      ctx.lineWidth = 1 + rnd() * 1.4;
      for (let k = 0; k < 1 + (i % 3); k++) {
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            ctx.beginPath();
            ctx.arc(x + ox + k * w * 1.5, y + oy + k * 3, w * (1 - k * 0.2), Math.PI * 1.2, Math.PI * 1.8);
            ctx.stroke();
          }
        }
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(13, 13);
  tex.anisotropy = 4;
  return tex;
}

/** A soft round patch, bright in the middle: spray, a splash, a wake. */
function softDisc(): THREE.CanvasTexture {
  const size = 64;
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** A gull's parts, facing +x: body with head, yellow beak and tail; each wing an arm and a hand hinged at the wrist. */
function gullGeometries(): { body: THREE.BufferGeometry; arm: THREE.BufferGeometry; hand: THREE.BufferGeometry } {
  const white = 0xf7f6f2;
  const grey = new THREE.Color(0xb3bdc4);
  const body = mergeGeometries([
    colored(new THREE.SphereGeometry(0.3, 8, 6).scale(1.9, 0.75, 0.75), white),
    colored(new THREE.SphereGeometry(0.19, 8, 6).translate(0.58, 0.1, 0), white),
    colored(new THREE.CylinderGeometry(0.01, 0.06, 0.3, 5).rotateZ(-Math.PI / 2).translate(0.86, 0.08, 0), 0xf2c23a),
    colored(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.4, 0.1), new THREE.Vector2(-0.95, 0.24), new THREE.Vector2(-0.95, -0.24), new THREE.Vector2(-0.4, -0.1)])).rotateX(-Math.PI / 2), white),
  ]);
  // Wings lie in the xz plane, reaching out along +z (the right wing; the left mirrors it).
  const top = (color: THREE.Color) => (_x: number, y: number) => (y >= 0 ? color : new THREE.Color(white));
  const armShape = new THREE.Shape([new THREE.Vector2(0.3, 0), new THREE.Vector2(0.22, 1.05), new THREE.Vector2(-0.22, 1.05), new THREE.Vector2(-0.3, 0)]);
  const arm = new THREE.ShapeGeometry(armShape).rotateX(Math.PI / 2);
  const handShape = new THREE.Shape([new THREE.Vector2(0.22, 0), new THREE.Vector2(0.05, 1.1), new THREE.Vector2(-0.12, 1.25), new THREE.Vector2(-0.22, 0)]);
  const hand = new THREE.ShapeGeometry(handShape).rotateX(Math.PI / 2);
  // Grey on top, white below (a thin second layer just under), black at the tip.
  const below = (g: THREE.BufferGeometry) => g.clone().translate(0, -0.015, 0);
  const tipped = (_x: number, _y: number, z: number) => (z > 0.75 ? new THREE.Color(0x26282a) : grey);
  return {
    body,
    arm: mergeGeometries([colored(arm.clone().translate(0, 0.015, 0), top(grey)), colored(below(arm), white)]),
    hand: mergeGeometries([colored(hand.clone().translate(0, 0.015, 0), tipped), colored(below(hand), (_x, _y, z) => (z > 0.75 ? new THREE.Color(0x26282a) : new THREE.Color(white)))]),
  };
}

/** A small sailboat: a white hull with a red stripe, a mast and a tall sail, facing +x. */
function boatGeometry(): THREE.BufferGeometry {
  const hull = new THREE.CylinderGeometry(0.55, 0.32, 3, 8, 1).rotateZ(Math.PI / 2).scale(1, 0.7, 1);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.25);
  const stripe = new THREE.BoxGeometry(2.6, 0.12, 0.9).translate(0, 0.32, 0);
  const mast = new THREE.BoxGeometry(0.08, 3.4, 0.08).translate(0.2, 1.9, 0);
  const sail = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 3.1), new THREE.Vector2(-1.7, 0)])).translate(0.15, 0.45, 0);
  return mergeGeometries([colored(hull, 0xf5f2ea), colored(stripe, 0xd2563f), colored(mast, 0x7a5a3c), colored(sail, 0xfffbf0)]);
}

/** A dolphin: a sleek grey-blue body with a dorsal fin and tail flukes, facing +x. */
function dolphinGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.5, 10, 6).scale(2.1, 0.55, 0.6);
  const fin = new THREE.CylinderGeometry(0.01, 0.2, 0.5, 4).rotateZ(-0.5).translate(-0.1, 0.38, 0);
  const tail = new THREE.CylinderGeometry(0.01, 0.32, 0.45, 4).scale(1, 1, 0.25).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(-1.15, 0, 0);
  const color = new THREE.Color();
  const shade = (_x: number, y: number) => color.set(y < -0.1 ? 0xc9d6dc : 0x5e7688);
  return mergeGeometries([colored(body, shade), colored(fin, 0x56707f), colored(tail, 0x56707f)]);
}

/** A ray's shadow under the water: a broad diamond with a thin tail, facing +x. */
function rayGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape([
    new THREE.Vector2(1.1, 0),
    new THREE.Vector2(0.1, 1.7),
    new THREE.Vector2(-0.7, 0.15),
    new THREE.Vector2(-2.8, 0),
    new THREE.Vector2(-0.7, -0.15),
    new THREE.Vector2(0.1, -1.7),
  ]);
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

interface Island {
  group: THREE.Group;
  radius: number;
  depth: number;
  fallAngle: number;
  fallAt: number;
  /** What hangs below the sand and depends on how high the island floats: the fall and the spray, its shade on the sea. */
  fall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How high the creek's lip is over the sand. */
  lip: number;
  /** Builds the island itself, once; null after. */
  build: (() => void) | null;
  spray: THREE.Mesh;
  shade: THREE.Mesh;
  /** Height of the sand once framed (local, base units), and the size it was framed at. */
  top: number;
  size: number;
}
interface Gull {
  group: THREE.Group;
  arms: THREE.Object3D[];
  hands: THREE.Object3D[];
  island: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}
/** A loop on the sea that something keeps to: its middle, radius, and how far round it is. */
interface Route {
  x: number;
  z: number;
  radius: number;
  angle: number;
  speed: number;
}
interface Boat {
  mesh: THREE.Group;
  route: Route;
}
interface Pod {
  route: Route;
  dolphins: { mesh: THREE.Mesh; splash: THREE.Mesh; delay: number }[];
  /** Seconds till the pod's next leap, or into it while leaping (`leaping`). */
  t: number;
  leaping: boolean;
}

export class LagoonScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms: Uniforms = { uHeight: { value: 1 }, uHaze: { value: new THREE.Color(HAZE) }, uTime: { value: 0 } };
  private seaMap = seaTexture();
  private disc = softDisc();
  private islands: Island[] = [];
  private gulls: Gull[] = [];
  private boats: Boat[] = [];
  private schools: { route: Route; mesh: THREE.InstancedMesh; offsets: THREE.Vector3[] }[] = [];
  private shoals: { route: Route; points: THREE.Points; seeds: Float32Array }[] = [];
  private pods: Pod[] = [];
  private water = makeWater(this.uniforms.uHaze.value);
  private reef = new Reef(this.water);
  private swimmers = underwater(this.water, 0.03);
  /** A pass is set as it starts, so turning the view doesn't throw it about: across the view, one way or the other. */
  private passers = [
    { swimmer: new Manta(this.swimmers), ...MANTA, pass: -1, ways: [] as (THREE.CatmullRomCurve3 | null)[], way: null as THREE.CatmullRomCurve3 | null, back: false },
    { swimmer: new Turtle(this.swimmers), ...TURTLE, pass: -1, ways: [] as (THREE.CatmullRomCurve3 | null)[], way: null as THREE.CatmullRomCurve3 | null, back: false },
  ];
  /** The way each resting turn of the camera looks, level. */
  private facing: THREE.Vector3[] = [];
  /** When the next island out of view may be built. */
  private raiseAt = 0;
  private sparkles: THREE.Points[] = [];
  private center = new THREE.Vector3();
  private scale = 1;
  private dummy = new THREE.Object3D();

  constructor() {
    this.reef.group.position.y = SEA_Y;
    this.passers.forEach(({ swimmer, size }) => {
      swimmer.group.visible = false;
      swimmer.group.scale.setScalar(size);
    });
    this.group.add(this.makeSea(), this.reef.group, ...this.passers.map((p) => p.swimmer.group));
    this.makeIslands();
    this.makeSparkles();
    this.makeBoats();
    this.makeGulls();
    this.makeSeaLife();
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.center.set(center.x, 0, center.z);
    this.scale = THREE.MathUtils.clamp(viewSize, 8, 30) / BASE;
    this.group.position.copy(this.center);
    this.group.scale.setScalar(this.scale);
    this.water.uSea.value = SEA_Y * this.scale;
    this.water.uScale.value = this.scale;
    const rnd = seeded(23);
    for (const pts of this.sparkles) {
      const pos = pts.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const [a, r] = [rnd() * Math.PI * 2, 30 + rnd() * 170];
        pos.setXYZ(i, Math.cos(a) * r, SEA_Y + 0.15, Math.sin(a) * r);
      }
      pos.needsUpdate = true;
    }
  }

  /** Settle every island and route where it shows clear of the board from all four resting turns (settle.ts). */
  frame(views: THREE.PerspectiveCamera[], board: THREE.Vector3[]): void {
    const routes = [...this.boats.map(() => 11), ...this.schools.map(() => 9), ...this.pods.map(() => 8), ...this.shoals.map(() => 4)];
    const spots = settle({ views, board, center: this.center, scale: this.scale, seaY: SEA_Y, islands: this.islands, routes, hud: this.hudBoxes() });
    this.islands.forEach((isle, i) => {
      const spot = spots.islands[i];
      isle.group.visible = !!spot;
      if (spot) this.settle(isle, spot.x, spot.top, spot.z, spot.k, spot.reach);
    });
    for (const g of this.gulls) g.group.visible = this.islands[g.island].group.visible;
    let next = 0;
    const route = (radius: number, speed: number): Route | null => {
      const spot = spots.routes[next++];
      return spot && { ...spot, radius, angle: Math.random() * Math.PI * 2, speed };
    };
    for (const b of this.boats) {
      const r = route(11, (Math.random() < 0.5 ? -1 : 1) * 0.05);
      b.mesh.visible = !!r;
      if (r) b.route = r;
    }
    for (const s of this.schools) {
      const r = route(9, (Math.random() < 0.5 ? -1 : 1) * 0.1);
      s.mesh.visible = !!r;
      if (r) s.route = r;
    }
    for (const p of this.pods) {
      const r = route(8, 0.12);
      for (const d of p.dolphins) d.mesh.visible = d.splash.visible = false;
      p.leaping = false;
      p.t = 1 + Math.random() * 3;
      if (r) p.route = r;
      else p.t = Infinity;
    }
    for (const s of this.shoals) {
      const r = route(4, 0.35);
      s.points.visible = !!r;
      if (r) s.route = r;
    }
    const swum = [...this.boats.filter((b) => b.mesh.visible).map((b) => b.route),
      ...this.schools.filter((s) => s.mesh.visible).map((s) => s.route), ...this.pods.filter((p) => Number.isFinite(p.t)).map((p) => p.route)];
    // Each swimmer's way at each turn; the coral keeps low along them.
    const others = [...this.schools.filter((s) => s.mesh.visible), ...this.shoals.filter((s) => s.points.visible)].map(({ route }) => ({ x: route.x, z: route.z, r: route.radius + 4 }));
    this.facing = views.map((cam) => cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
    this.reef.lay(
      this.landmarks(views, board, swum),
      this.passers.flatMap(({ lane, half, need }) => this.facing.map((ahead) => ({ lane, half, need, others, ahead }))),
    );
    this.passers.forEach((p, i) => {
      p.ways = this.facing.map((_, turn) => {
        const way = this.reef.ways[i * views.length + turn];
        return way && new THREE.CatmullRomCurve3(way.map(({ x, z }) => new THREE.Vector3(x, 0, z)));
      });
      // Off to its new way at its next pass.
      p.way = null;
    });
  }

  /** A landmark to each turn: the place on its screen farthest from the board, the islands and the buttons; the atoll, which stands out of the water, clear of everything's route too. */
  private landmarks(views: THREE.PerspectiveCamera[], board: THREE.Vector3[], swum: Route[]): Landmarks {
    const p = new THREE.Vector3();
    const all: Box = { x0: 1, x1: -1, y0: 1, y1: -1 };
    const taken: Spot[] = [];
    const hud = this.hudBoxes();
    // How far a point on screen lies outside a box, in half screen heights.
    const outside = (b: Box, x: number, y: number, aspect: number) => Math.hypot(Math.max(b.x0 - x, x - b.x1, 0) * aspect, Math.max(b.y0 - y, y - b.y1, 0));
    const spots = views.map((cam, turn) => {
      const own: Box = { x0: 1, x1: -1, y0: 1, y1: -1 };
      for (const c of board) {
        p.copy(c).project(cam);
        for (const b of [own, all]) [b.x0, b.x1, b.y0, b.y1] = [Math.min(b.x0, p.x), Math.max(b.x1, p.x), Math.min(b.y0, p.y), Math.max(b.y1, p.y)];
      }
      const isles = this.islands.filter((i) => i.group.visible).map((i) => {
        p.copy(i.group.position).multiplyScalar(this.scale).add(this.center);
        const r = (i.radius * i.size * this.scale) / (p.distanceTo(cam.position) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
        p.project(cam);
        return { x: p.x, y: p.y, r };
      });
      let best = { score: -Infinity, x: 0, z: 0 };
      for (const [x, y] of LANDMARK_AT) {
        p.set(x, y, 0.5).unproject(cam).sub(cam.position);
        const far = ((SEA_Y - 8) * this.scale - cam.position.y) / p.y;
        const at = { x: (cam.position.x + p.x * far - this.center.x) / this.scale, z: (cam.position.z + p.z * far - this.center.z) / this.scale };
        const clear = Math.min(
          outside(own, x, y, cam.aspect),
          ...hud.map((b) => outside(b, x, y, cam.aspect) + 0.1),
          ...isles.map((i) => Math.hypot((i.x - x) * cam.aspect, i.y - y) - i.r),
          ...taken.map((t) => (Math.hypot(t.x - at.x, t.z - at.z) - 34) / 30),
          ...(turn === 1 ? swum.map((r) => (Math.hypot(r.x - at.x, r.z - at.z) - r.radius - ATOLL_R - 6) / 20) : []),
        );
        if (clear > best.score + 0.02) best = { score: clear, ...at };
      }
      taken.push(best);
      return { x: best.x, z: best.z };
    });
    this.water.uCalm.value.set((all.x0 + all.x1) / 2, (all.y0 + all.y1) / 2, (all.x1 - all.x0) / 2, (all.y1 - all.y0) / 2);
    return { wreck: spots[0], atoll: spots[1], hole: spots[2], kelp: spots[3] };
  }

  /** Put an island at (x, top, z) at size k, and hang its fall, spray and shade down to the sea. */
  private settle(isle: Island, x: number, top: number, z: number, k: number, reach: number): void {
    isle.top = top;
    isle.size = k;
    isle.group.position.set(x, top, z);
    isle.group.scale.setScalar(k);
    isle.group.visible = true;
    // In the island's own units, which its size scales.
    const drop = (top - SEA_Y) / k;
    const { lip } = isle;
    const { uDrop, uMisty } = isle.fall.material.uniforms;
    uDrop.value = (drop + lip) * reach;
    // Ending short of the sea, most of it goes to mist.
    uMisty.value = reach < 1 ? 0.6 : 0.16;
    // The splash where it reaches the sea.
    isle.spray.visible = reach === 1;
    const out = isle.fallAt + fallOut(drop + lip, FALL_KICK);
    isle.spray.position.set(Math.cos(isle.fallAngle) * out, -drop + 0.3, Math.sin(isle.fallAngle) * out);
    isle.shade.position.set(0, -drop + 0.06, 0);
  }

  /** The HUD's boxes on screen (the title, the score, the buttons), in NDC, so islands frame clear of them. */
  private hudBoxes(): Box[] {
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

  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.water.uTime.value = seconds % 3600;
    this.raise(seconds, camera);
    this.swim(seconds, camera);
    this.uniforms.uHeight.value = canvasHeight;
    this.uniforms.uTime.value = seconds % 3600;
    this.seaMap.offset.set(seconds * 0.004, seconds * 0.0025);
    this.sparkles.forEach((pts, i) => ((pts.material as THREE.PointsMaterial).opacity = 0.25 + 0.55 * Math.max(0, Math.sin(seconds * 1.3 + i * 2.1))));
    for (const g of this.gulls) if (g.group.visible) this.fly(g, seconds);
    for (const b of this.boats) {
      if (!b.mesh.visible) continue;
      const r = b.route;
      r.angle += r.speed * dt;
      b.mesh.position.set(r.x + Math.cos(r.angle) * r.radius, SEA_Y + 0.2, r.z + Math.sin(r.angle) * r.radius);
      b.mesh.rotation.set(0, -r.angle - Math.sign(r.speed) * (Math.PI / 2), Math.sin(seconds * 0.9 + r.radius) * 0.04);
    }
    for (const s of this.schools) {
      if (!s.mesh.visible) continue;
      const r = s.route;
      r.angle += r.speed * dt;
      const heading = -r.angle - Math.sign(r.speed) * (Math.PI / 2);
      const [cx, cz] = [r.x + Math.cos(r.angle) * r.radius, r.z + Math.sin(r.angle) * r.radius];
      const [hx, hz] = [Math.cos(-heading), Math.sin(-heading)];
      s.offsets.forEach((o, i) => {
        // Each ray keeps its place in the school (behind and beside the lead), drifting a little, flapping slowly.
        const drift = Math.sin(seconds * 0.5 + i * 1.7) * 0.6;
        const [back, side] = [o.x + drift, o.z + Math.cos(seconds * 0.4 + i) * 0.5];
        this.dummy.position.set(cx - hx * back - hz * side, SEA_Y + 0.06 + i * 0.004, cz - hz * back + hx * side);
        this.dummy.rotation.set(0, heading + Math.sin(seconds * 0.6 + i) * 0.12, 0);
        const flap = 1 + Math.sin(seconds * 1.7 + i * 0.9) * 0.2;
        this.dummy.scale.set(o.y, 1, o.y * flap);
        this.dummy.updateMatrix();
        s.mesh.setMatrixAt(i, this.dummy.matrix);
      });
      s.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.shoals) {
      if (!s.points.visible) continue;
      const r = s.route;
      r.angle += r.speed * dt;
      const pos = s.points.geometry.attributes.position;
      // A shoal swirls round its loop: each fish orbits the shoal's middle on its own small, wobbling path.
      const [cx, cz] = [r.x + Math.cos(r.angle) * r.radius, r.z + Math.sin(r.angle) * r.radius];
      for (let i = 0; i < pos.count; i++) {
        const [a0, rr, sp] = [s.seeds[i * 3], s.seeds[i * 3 + 1], s.seeds[i * 3 + 2]];
        const a = a0 + seconds * sp;
        const w = rr * (1 + 0.25 * Math.sin(seconds * 1.1 + a0 * 3));
        pos.setXYZ(i, cx + Math.cos(a) * w * 1.6, SEA_Y + 0.05, cz + Math.sin(a) * w);
      }
      pos.needsUpdate = true;
    }
    for (const p of this.pods) this.leap(p, dt);
  }

  /** Build the islands: any in view at once, so none is ever missing, the others one at a time soon after, so a level opens sooner. */
  private raise(seconds: number, camera: THREE.Camera): void {
    const waiting = this.islands.filter((i) => i.build && i.group.visible);
    if (!waiting.length) return;
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = waiting.filter(({ group: { position: at }, radius, fallAt, size }) => {
      const wide = (Math.max(radius * 1.2, fallAt) + 5) * size;
      const box = new THREE.Box3(new THREE.Vector3(at.x - wide, SEA_Y, at.z - wide), new THREE.Vector3(at.x + wide, at.y + 12 * size, at.z + wide));
      box.min.multiplyScalar(this.scale).add(this.center);
      box.max.multiplyScalar(this.scale).add(this.center);
      return view.intersectsBox(box);
    });
    if (!seen.length && seconds < this.raiseAt) return;
    for (const isle of seen.length ? seen : waiting.slice(0, 1)) {
      isle.build?.();
      isle.build = null;
    }
    this.raiseAt = seconds + 0.4;
  }

  /** The manta and the turtle, each crossing the view now and then, through water deep enough to touch nothing (swimway.ts). */
  private swim(seconds: number, camera: THREE.Camera): void {
    for (const p of this.passers) {
      const { swimmer } = p;
      const clock = seconds + PASS_EVERY - p.first;
      const k = (clock % PASS_EVERY) / p.lasts;
      const pass = Math.floor(clock / PASS_EVERY);
      if (k < 1 && p.pass !== pass) {
        p.pass = pass;
        // The way across the turn you're looking from, one way or the other.
        const ahead = camera.getWorldDirection(new THREE.Vector3());
        const turn = this.facing.reduce((best, f, i) => (f.dot(ahead) > this.facing[best].dot(ahead) ? i : best), 0);
        p.way = p.ways[turn] ?? null;
        p.back = pass % 2 === 0;
      }
      swimmer.group.visible = k < 1 && !!p.way;
      if (k >= 1 || !p.way) continue;
      const along = (t: number) => p.way!.getTangentAt(THREE.MathUtils.clamp(p.back ? 1 - t : t, 0, 1)).multiplyScalar(p.back ? -1 : 1);
      const at = p.way.getPointAt(p.back ? 1 - k : k);
      const [on, next] = [along(k), along(k + 0.02)];
      swimmer.group.position.set(at.x, SEA_Y - p.deep + Math.sin(seconds * 0.7) * 0.3, at.z);
      // Leaning into its turns, a little.
      const lean = THREE.MathUtils.clamp((on.x * next.z - on.z * next.x) * 0.8, -0.05, 0.05);
      swimmer.group.rotation.set(lean, Math.atan2(-on.z, on.x), 0, 'YXZ');
      swimmer.update(seconds);
    }
  }

  /** A gull wheels round its island, mostly gliding with wings bent at the wrist, now and then flapping, banking into the turn. */
  private fly(g: Gull, seconds: number): void {
    const home = this.islands[g.island];
    const isle = home.group.position;
    const a = seconds * g.speed + g.phase;
    // Round a small island, a smaller circle (its size), so they stay by it.
    const [r, h] = [g.radius * Math.max(home.size, GULL_MIN), g.height * Math.max(home.size, GULL_MIN)];
    g.group.position.set(isle.x + Math.cos(a) * r, isle.y + h + Math.sin(seconds * 0.6 + g.phase) * 0.8, isle.z + Math.sin(a) * r);
    g.group.scale.setScalar(GULL_SIZE * Math.max(home.size, GULL_MIN));
    g.group.rotation.set(0, -a - Math.sign(g.speed) * (Math.PI / 2), 0);
    g.group.rotateX(Math.sign(g.speed) * 0.35);
    // Flapping for about a third of the time, in bursts.
    const burst = Math.max(0, Math.sin(seconds * 0.45 + g.phase * 3) - 0.45) / 0.55;
    const beat = Math.sin(seconds * 9 + g.phase * 5);
    const arm = 0.12 + burst * beat * 0.55;
    const hand = -0.3 + burst * Math.sin(seconds * 9 + g.phase * 5 - 0.8) * 0.5;
    g.arms[0].rotation.x = -arm;
    g.arms[1].rotation.x = arm;
    g.hands[0].rotation.x = -hand;
    // The hand is hinged inside the mirrored shoulder, so both turn the same way.
    g.hands[1].rotation.x = -hand;
  }

  /** A pod waits, then its dolphins leap one after another along their loop, a splash ring at each end. */
  private leap(p: Pod, dt: number): void {
    if (!Number.isFinite(p.t)) return;
    p.t -= p.leaping ? -dt : dt;
    if (!p.leaping) {
      if (p.t > 0) return;
      p.leaping = true;
      p.t = 0;
      p.route.angle += 0.8 + Math.random() * 1.5;
    }
    const r = p.route;
    let done = true;
    for (const d of p.dolphins) {
      const t = (p.t - d.delay) / LEAP_SECONDS;
      const mat = d.splash.material as THREE.MeshBasicMaterial;
      if (t < 0 || t > 1.3) {
        d.mesh.visible = false;
        d.splash.visible = false;
        if (t < 0) done = false;
        continue;
      }
      done = false;
      const along = r.angle + (t - 0.5) * 0.7 * Math.sign(r.speed);
      const heading = -along - Math.sign(r.speed) * (Math.PI / 2);
      const [x, z] = [r.x + Math.cos(along) * r.radius, r.z + Math.sin(along) * r.radius];
      d.mesh.visible = t <= 1;
      d.mesh.position.set(x, SEA_Y + Math.sin(Math.min(t, 1) * Math.PI) * 2.6 - 0.4, z);
      d.mesh.rotation.set(0, heading, Math.atan2(Math.cos(Math.min(t, 1) * Math.PI) * 2.6 * Math.PI, 6));
      // A ring where it leaves the water, then one where it comes back down.
      const back = t >= 0.5;
      const ring = back ? (t - 0.5) / 0.8 : t / 0.5;
      const at = r.angle + (back ? 0.35 : -0.35) * Math.sign(r.speed);
      d.splash.visible = true;
      d.splash.position.set(r.x + Math.cos(at) * r.radius, SEA_Y + 0.2, r.z + Math.sin(at) * r.radius);
      d.splash.scale.setScalar(0.8 + ring * 3);
      mat.opacity = Math.max(0, 1 - ring) * 0.8;
    }
    if (done) {
      p.leaping = false;
      p.t = 4 + Math.random() * 6;
    }
  }

  private makeSea(): THREE.Mesh {
    // Only the crests on it: the water's color is the reef's (reef.ts), which reaches nearly to the top of the view, so only a thin band of sky shows above.
    const mat = hazed(new THREE.MeshBasicMaterial({ map: this.seaMap, depthWrite: false }), this.uniforms, 0, 0.3, 0.86, 1.0);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(SEA_RADIUS, 64), mat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = SEA_Y;
    sea.renderOrder = -6;
    sea.frustumCulled = false;
    return sea;
  }

  private makeIslands(): void {
    const rnd = seeded(31);
    const solid = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms, 0.05, 0.25, true);
    const pool = poolMaterial(this.uniforms);
    const splash = splashMaterial(this.uniforms);
    const shadeMat = hazed(new THREE.MeshBasicMaterial({ map: this.disc, color: 0x06324a, depthWrite: false, opacity: 0.34 }), this.uniforms, 0, 0.3, 0.9, 1.0);
    const sheet = fallGeometry();
    for (let i = 0; i < ISLANDS; i++) {
      // Biggest first: they're framed in this order, so the best spots go to the big ones.
      const radius = 9.5 - i * 0.45 + rnd() * 0.6;
      const depth = radius * (1.25 + rnd() * 0.4);
      const fallAngle = rnd() * Math.PI * 2;
      const lay = makeIsle(radius, 70 + i);
      const fallAt = lay.lip;
      const group = new THREE.Group();
      const pour = () => {
        const fall = new THREE.Mesh(sheet, fallMaterial(this.uniforms));
        fall.rotation.y = Math.PI / 2 - fallAngle;
        fall.renderOrder = 1;
        // Its shader hangs it below its own bounds.
        fall.frustumCulled = false;
        fall.visible = false;
        group.add(fall);
        return fall;
      };
      const [spring, fall] = [pour(), pour()];
      // Built when it first comes into view (`raise`): a level opens on only a few of them.
      const build = () => {
        const parts = buildIsle(radius, depth, 70 + i, fallAngle, i % 4);
        const crowns = new THREE.InstancedMesh(parts.crown, solid, parts.crowns.length);
        parts.crowns.forEach((m, n) => crowns.setMatrixAt(n, m));
        group.add(new THREE.Mesh(parts.solid, solid), crowns, new THREE.Mesh(parts.water, pool));
        for (const [mesh, { out, y, wide }] of [[spring, parts.spring], [fall, parts.lip]] as const) {
          mesh.position.set(Math.cos(fallAngle) * out, y, Math.sin(fallAngle) * out);
          mesh.material.uniforms.uWide.value = wide;
        }
        Object.assign(spring.material.uniforms, { uDrop: { value: parts.spring.drop }, uMisty: { value: 0.08 }, uKick: { value: 0.3 } });
        fall.material.uniforms.uKick.value = FALL_KICK;
        spring.visible = fall.visible = true;
      };
      const spray = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.5).rotateX(-Math.PI / 2), splash);
      spray.renderOrder = -3;
      group.add(spray);
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.2, radius * 2.2).rotateX(-Math.PI / 2), shadeMat);
      shade.renderOrder = -5;
      group.add(shade);
      group.visible = false;
      this.islands.push({ group, radius, depth, fallAngle, fallAt, fall, lip: lay.level(lay.lip), build, spray, shade, top: 0, size: 1 });
      this.group.add(group);
    }
  }

  private makeSparkles(): void {
    const map = softDot();
    for (let i = 0; i < 3; i++) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SPARKLES / 3) * 3), 3));
      const pts = new THREE.Points(geom, new THREE.PointsMaterial({ map, color: 0xffffff, size: 0.9, transparent: true, depthWrite: false, opacity: 0.5 }));
      pts.frustumCulled = false;
      this.sparkles.push(pts);
      this.group.add(pts);
    }
  }

  private makeBoats(): void {
    const geom = boatGeometry();
    const mat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms);
    const wakeMat = hazed(new THREE.MeshBasicMaterial({ map: this.disc, color: 0xffffff, depthWrite: false, opacity: 0.5 }), this.uniforms, 0.05, 0.25, 0.97, 1.05);
    for (let i = 0; i < BOATS; i++) {
      const boat = new THREE.Group();
      boat.add(new THREE.Mesh(geom, mat));
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wakeMat);
      wake.scale.set(6, 1, 1.6);
      wake.position.set(-3.5, 0.05, 0);
      boat.add(wake);
      boat.visible = false;
      this.group.add(boat);
      this.boats.push({ mesh: boat, route: { x: 0, z: 0, radius: 1, angle: 0, speed: 0 } });
    }
  }

  private makeGulls(): void {
    const rnd = seeded(71);
    const mat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms, 0.03, 0.15);
    const { body, arm, hand } = gullGeometries();
    // One or two to an island.
    const homes = [0, 0, 1, 2, 2, 3, 4, 5, 6, 7];
    for (const island of homes) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(body, mat));
      const arms: THREE.Object3D[] = [];
      const hands: THREE.Object3D[] = [];
      for (const side of [1, -1]) {
        const shoulder = new THREE.Group();
        shoulder.scale.z = side;
        shoulder.position.set(0.1, 0.05, 0);
        shoulder.add(new THREE.Mesh(arm, mat));
        const wrist = new THREE.Group();
        wrist.position.z = 1.05;
        wrist.add(new THREE.Mesh(hand, mat));
        shoulder.add(wrist);
        group.add(shoulder);
        arms.push(shoulder);
        hands.push(wrist);
      }
      group.visible = false;
      this.group.add(group);
      this.gulls.push({ group, arms, hands, island, radius: 7 + rnd() * 5, height: 6 + rnd() * 4, speed: (rnd() < 0.5 ? -1 : 1) * (0.22 + rnd() * 0.15), phase: rnd() * 6.28 });
    }
  }

  private makeSeaLife(): void {
    const rnd = seeded(81);
    const blank: Route = { x: 0, z: 0, radius: 1, angle: 0, speed: 0 };
    // Fading out with the sea at the top of the screen, if a ray ever swims that far.
    const rayMat = hazed(new THREE.MeshBasicMaterial({ color: 0x06283e, depthWrite: false, opacity: 0.5 }), this.uniforms, 0, 0.3, 0.9, 1.0);
    const rayGeom = rayGeometry();
    for (let s = 0; s < RAY_SCHOOLS; s++) {
      const mesh = new THREE.InstancedMesh(rayGeom, rayMat, RAYS_PER_SCHOOL);
      mesh.renderOrder = -4;
      mesh.frustumCulled = false;
      mesh.visible = false;
      // Places in the school: x behind the lead, z beside it, y the ray's size.
      const offsets = Array.from({ length: RAYS_PER_SCHOOL }, (_, i) => new THREE.Vector3(i === 0 ? 0 : 2 + rnd() * 9, 1.1 + rnd() * 0.6 - i * 0.04, (rnd() - 0.5) * 9));
      this.group.add(mesh);
      this.schools.push({ route: { ...blank }, mesh, offsets });
    }
    const fishMap = softDot();
    for (let s = 0; s < SHOALS; s++) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FISH_PER_SHOAL * 3), 3));
      const points = new THREE.Points(geom, hazed(new THREE.PointsMaterial({ map: fishMap, color: 0xffdc7a, size: 0.8, depthWrite: false, opacity: 0.85 }), this.uniforms, 0, 0.3, 0.9, 1.0));
      points.frustumCulled = false;
      points.renderOrder = -4;
      points.visible = false;
      const seeds = new Float32Array(FISH_PER_SHOAL * 3);
      for (let i = 0; i < FISH_PER_SHOAL; i++) seeds.set([rnd() * Math.PI * 2, 0.4 + Math.sqrt(rnd()) * 2.4, (rnd() < 0.85 ? 1 : -1) * (0.6 + rnd() * 0.5)], i * 3);
      this.group.add(points);
      this.shoals.push({ route: { ...blank }, points, seeds });
    }
    const dolphinGeom = dolphinGeometry();
    const dolphinMat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true }), this.uniforms);
    for (let p = 0; p < PODS; p++) {
      const dolphins = Array.from({ length: PER_POD }, (_, k) => {
        const mesh = new THREE.Mesh(dolphinGeom, dolphinMat);
        mesh.scale.setScalar(1.3 - k * 0.12);
        mesh.visible = false;
        const splash = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.8, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
        splash.visible = false;
        this.group.add(mesh, splash);
        return { mesh, splash, delay: k * 0.45 };
      });
      this.pods.push({ route: { ...blank }, dolphins, t: Infinity, leaping: false });
    }
  }
}
