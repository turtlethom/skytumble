import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Scenery, canvas, fbm, noise2, seeded, softDot } from './scenery';

/**
 * Cinderfall's surroundings (world 9; DESIGN.md *World 9*: "a volcano crater. Gaps show dark depths
 * (smoke, dark rock, a faint glow), so bright lava is only on the board and the far crater walls"). The
 * board hangs inside a crater: a round wall of basalt columns, oxidised maroon in patches, stands far back
 * all round, beyond the camera, with a broken rim against the smoky sky. Lava pours from notches under the
 * rim and falls down the wall into the dark. Below the board there's only darkness with a faint ember glow
 * breathing far down, smoke rising out of it past the board's edges, and sparks drifting up.
 *
 * Like the Hollow's chasm, the rock fades by screen height, so the wall shows only in the top band and the
 * depths open behind and below the board. Nothing hides or appears while the view turns: the ring and its
 * falls look much the same from every side. If it runs slowly, cut the smoke first, then the sparks.
 */

/** Basalt, lit from above; the maroon of the board's oxidised rock; what it all sinks into. */
const ROCK = new THREE.Color(0x1f1b1c);
const ROCK_LIT = new THREE.Color(0x4a4243);
const MAROON = new THREE.Color(0x5e2f29);
const DEEP = new THREE.Color(0x0e0807);
/** The glow far below, on the rock's lower reaches and over the bottom of the screen. */
const EMBER = new THREE.Color(0xc2401a);
const SMOKE = 0x8d7d74;
/** Rock lit by lava beside it. */
const HOT = new THREE.Color(0xd8501c);
const SPARK = 0xffa040;

/**
 * The crater: its wall this far from the board's middle, from its rim (local 0) down into the dark. The
 * camera looks steeply down, so the rim shows only well below the board: `frame` sets it just under the
 * top of the screen from the camera's worst resting turn (RIM_AT), with the smoky sky above it.
 */
const RADIUS = 46;
const RIM = 0;
const BOTTOM = -180;
/** Where the rim sits up the screen, in the view's -1…1 height, and never higher than this under the board. */
const RIM_AT = 0.74;
const RIM_HIGHEST = -12;
/** Columns of the wall's mesh round the ring. */
const AROUND = 480;
/** Rock fades into the dark lower down the screen (see the Hollow's SCREEN_DARK). */
const SCREEN_DARK = 0.42;
const SCREEN_LIT = 0.9;

/** Lava falls down the wall: how many, how wide, how fast the lava runs down them. */
const FALLS = 9;
const FALL_SPEED = 0.16;

/** A pool on a rock ledge at the top of each fall: its radius (stretched along the wall), where it sits out from the rock, and the lip the fall leaves from. */
const POOL_R = 1.4;
const POOL_STRETCH = 1.3;
const LEDGE_Z = 1.6;
const LIP = LEDGE_Z + POOL_R + 0.35;
/** The trickle feeding a pool from a crack above it. */
const TRICKLE = 2.4;
/**
 * The ledge each pool sits on runs along the wall either side of it (the user, 2026-12-09: salamanders on
 * the rim's thin peaks looked strange): its half length, how far its top reaches out past the columns, and
 * how far in the columns stand from the wall's broad shape (`bulge`).
 */
const LEDGE_HALF = 9;
const LEDGE_OUT = 1.9;
const COLUMNS = 1.3;
/**
 * Salamanders, one on each ledge: how big, how far out on the ledge they walk, and how near the pool they
 * come: far enough that the tail (2.3 long, before scaling) never lies over the lava, even turning round.
 */
const SALAMANDER = 1.1;
const WALK_OUT = 0.95;
const POOL_CLEAR = POOL_R * POOL_STRETCH + 2.5 * SALAMANDER;
/** A salamander's stride: how far it goes in one step of each leg. */
const STRIDE = 0.75;

/**
 * Cracks glowing down the wall between the falls (the user, 2026-12-09: "a bit more of a glow of lava in the
 * backdrop ... something a bit more that doesn't make the backdrop look plain"): how many, and how slowly
 * they brighten and dim.
 */
const VEINS = 16;
const VEIN_PULSE = 0.45;

/** Motion. Smoke goes first if it runs slowly (kept thin: the user liked the crater darker). */
const SMOKE_PUFFS = 12;
const SMOKE_RISE = 1.1;
const SMOKE_LIFE = 16;
const HAZE_PUFFS = 6;
const SPARKS = 70;
const SPARK_LIFE = 7;

interface Puff {
  sprite: THREE.Sprite;
  age: number;
  x: number;
  z: number;
}

interface Spark {
  age: number;
  life: number;
  x: number;
  z: number;
  y: number;
  rise: number;
  phase: number;
}

interface FallSpec {
  a: number;
  width: number;
  top: number;
  length: number;
  fall: THREE.Mesh;
  trickle: THREE.Mesh;
  shelf: THREE.Group;
  ledge: THREE.Mesh;
  /** The ledge's own shape: x along the wall, z out from the columns; bent onto the wall by `layoutFalls`. */
  base: Float32Array;
}

/**
 * A salamander on the ledge beside a pool: it scuttles a while along the ledge, turns, and basks by the pool
 * or out at the ledge's end. `at` and `to` are distances along the wall from the pool, always on its `side`,
 * so it never walks through the lava. Its legs step in diagonal pairs and its body and tail sway as it goes
 * (the user: a stiff one "looks like a static 3d png").
 */
interface Salamander {
  root: THREE.Group;
  neck: THREE.Group;
  tail: THREE.Group[];
  /** Hips, front left, front right, back left, back right; each leg's side (+1 or -1 in z). */
  legs: { hip: THREE.Group; side: number; lead: number }[];
  fall: number;
  side: number;
  at: number;
  to: number;
  rest: number;
  speed: number;
  phase: number;
  /** Where it is in its stride (radians), and which way it faces: 0 along the wall's +angle, PI the other way. */
  gait: number;
  turn: number;
}

interface Haze {
  sprite: THREE.Sprite;
  angle: number;
  speed: number;
  /** Height over the rim, and the height that gives (frame). */
  rise: number;
  y: number;
}

/** Lava running down a fall: bright streaks and dark crust, repeating down its length. */
function fallTexture(): THREE.CanvasTexture {
  const [w, h] = [64, 256];
  const [c, ctx] = canvas(256);
  c.width = w;
  c.height = h;
  const rnd = seeded(41);
  ctx.fillStyle = '#ff6a1e';
  ctx.fillRect(0, 0, w, h);
  const streak = (color: string, count: number, width: number) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const [x, y, len, wd] = [rnd() * w, rnd() * h, 30 + rnd() * 90, width * (0.4 + rnd())];
      for (const dy of [-h, 0, h]) ctx.fillRect(x - wd / 2, y + dy, wd, len);
    }
  };
  streak('#ffb03a', 26, 5);
  streak('#d23a12', 18, 6);
  streak('#ffe27a', 14, 2);
  streak('rgba(60, 18, 8, 0.75)', 9, 4);
  // Darker toward the edges, where the lava is thin over the rock.
  const edge = ctx.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgba(70, 14, 4, 0.9)');
  edge.addColorStop(0.22, 'rgba(70, 14, 4, 0)');
  edge.addColorStop(0.78, 'rgba(70, 14, 4, 0)');
  edge.addColorStop(1, 'rgba(70, 14, 4, 0.9)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A pool's slow lava: bright crust lines on orange, drifting. */
function poolTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = canvas(size);
  const rnd = seeded(47);
  ctx.fillStyle = '#ff7424';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 6 + rnd() * 16];
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        const hot = rnd() < 0.5;
        g.addColorStop(0, hot ? 'rgba(255, 220, 110, 0.8)' : 'rgba(120, 30, 10, 0.55)');
        g.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dark basalt, its top lit, with a hot rim where the pool's glow catches it. */
/** A crack's glow across its width: clear at the edges, orange, a yellow-white core. */
function veinTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64);
  c.height = 4;
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,90,20,0)');
  g.addColorStop(0.3, 'rgba(255,100,30,0.55)');
  g.addColorStop(0.5, 'rgba(255,220,140,1)');
  g.addColorStop(0.7, 'rgba(255,100,30,0.55)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A crack glowing down the wall, bent onto it by `layoutFalls`. */
interface Vein {
  a: number;
  top: number;
  length: number;
  width: number;
  mesh: THREE.Mesh;
  phase: number;
}

function shadeRock(geo: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  const n = noise2(seed);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const colors: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const up = nor.getY(i);
    const grain = fbm(n, pos.getX(i) * 0.8 + 9, pos.getZ(i) * 0.8 + pos.getY(i) * 0.5, 2);
    c.copy(ROCK).lerp(ROCK_LIT, Math.max(0, up) * 0.8).multiplyScalar(0.7 + grain * 0.6);
    if (up > 0.5) c.lerp(EMBER, 0.35);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** A rock ledge jutting from the wall to hold a pool: a flat top tapering to a point beneath, set into the rock behind. */
function ledgeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(POOL_R + 0.45, (POOL_R + 0.45) * 0.55, 1.4, 14, 2).toNonIndexed();
  const n = noise2(61);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + (fbm(n, x * 0.9 + 5, z * 0.9 + y * 0.4, 2) - 0.5) * 0.35;
    p.setXYZ(i, x * k * POOL_STRETCH, y - 0.7, z * k + LEDGE_Z);
  }
  geo.computeVertexNormals();
  return shadeRock(geo, 63);
}

/**
 * The ledge a pool sits on, in its own frame: x along the wall (-LEDGE_HALF..LEDGE_HALF), y up from its top,
 * z out from the columns. A flat top with a broken front edge over a tapering underside, reaching back into
 * the rock, and sinking into the wall at both ends. Lit warm round the pool.
 */
function walkwayGeometry(): THREE.BufferGeometry {
  const n = noise2(71);
  const steps = 48;
  const ring = (k: number): [number, number][] => {
    const x = (k / steps - 0.5) * 2 * LEDGE_HALF;
    const end = 1 - THREE.MathUtils.smoothstep(Math.abs(x), LEDGE_HALF * 0.7, LEDGE_HALF);
    const front = (LEDGE_OUT + (fbm(n, x * 0.45 + 3, 5, 2) - 0.5) * 0.9) * end - 0.6 * (1 - end);
    const deep = 0.7 + end * 0.6 + fbm(n, x * 0.3 + 11, 9, 2) * 0.5;
    const top = (fbm(n, x * 0.8, 13, 2) - 0.5) * 0.08;
    return [[-2.2, top], [front, top], [front + 0.12, top - 0.28], [front * 0.45, top - deep], [-2.2, top - deep * 1.7]];
  };
  const xs = (k: number) => (k / steps - 0.5) * 2 * LEDGE_HALF;
  const pos: number[] = [];
  for (let k = 0; k < steps; k++) {
    const [p, q] = [ring(k), ring(k + 1)];
    for (let j = 0; j < p.length - 1; j++) {
      const a = [xs(k), p[j][1], p[j][0]];
      const b = [xs(k), p[j + 1][1], p[j + 1][0]];
      const c = [xs(k + 1), q[j + 1][1], q[j + 1][0]];
      const d = [xs(k + 1), q[j][1], q[j][0]];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  shadeRock(geo, 73);
  const col = geo.attributes.color;
  const c = new THREE.Color();
  for (let i = 0; i < col.count; i++) {
    const x = geo.attributes.position.getX(i);
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(HOT, Math.exp(-(x * x) / 10) * 0.45);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  return geo;
}

/** Black with bright orange spots (they glow, so a salamander reads against dark rock and against the pool). */
function spotted(geo: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  const g = geo.toNonIndexed();
  geo.dispose();
  const pos = g.attributes.position;
  const colors: number[] = [];
  const dark = new THREE.Color(0x231916);
  const spot = new THREE.Color(0xff8a2a);
  const n = noise2(seed);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const c = y > 0.02 && fbm(n, x * 3 + 20, z * 3 + 20, 2) > 0.56 ? spot : dark;
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/**
 * A fire salamander, nose toward +x, its feet at y = 0: a low body, a head on a neck that turns, a tail in
 * two pieces that sway, and four legs on hips that swing and lift.
 */
function makeSalamander(mat: THREE.Material): Pick<Salamander, 'root' | 'neck' | 'tail' | 'legs'> {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.26;
  root.add(body);
  body.add(new THREE.Mesh(spotted(new THREE.SphereGeometry(0.5, 12, 6).scale(1.5, 0.36, 0.5), 67), mat));
  const neck = new THREE.Group();
  neck.position.x = 0.62;
  neck.add(new THREE.Mesh(spotted(new THREE.SphereGeometry(0.32, 10, 6).scale(1.1, 0.55, 0.95).translate(0.22, 0.04, 0), 68), mat));
  body.add(neck);
  const tail: THREE.Group[] = [];
  let parent = body;
  let [x, from] = [-0.62, 0.17];
  for (const [to, len] of [[0.1, 0.8], [0.015, 0.9]]) {
    const seg = new THREE.Group();
    seg.position.x = x;
    seg.add(new THREE.Mesh(spotted(new THREE.CylinderGeometry(to, from, len, 7).rotateZ(Math.PI / 2).scale(1, 0.7, 1).translate(-len / 2, 0, 0), 69), mat));
    parent.add(seg);
    tail.push(seg);
    parent = seg;
    [x, from] = [-len + 0.03, to];
  }
  // Front left, front right, back left, back right; diagonal pairs step together.
  const legs = [[0.4, 1, 0], [0.4, -1, Math.PI], [-0.38, 1, Math.PI], [-0.38, -1, 0]].map(([hx, side, lead]) => {
    const hip = new THREE.Group();
    hip.position.set(hx, -0.04, side * 0.18);
    const leg = new THREE.Group();
    // Upper leg, shin and foot as one mesh (2026-12-12: one draw a leg, not three).
    const parts = [
      spotted(new THREE.BoxGeometry(0.12, 0.09, 0.34).translate(0, 0, side * 0.17), 70),
      spotted(new THREE.BoxGeometry(0.09, 0.24, 0.09).translate(0, -0.1, side * 0.32), 70),
      spotted(new THREE.BoxGeometry(0.2, 0.04, 0.13).translate(0.04, -0.21, side * 0.34), 70),
    ];
    leg.add(new THREE.Mesh(mergeGeometries(parts)!, mat));
    parts.forEach((g) => g.dispose());
    hip.add(leg);
    body.add(hip);
    return { hip, side, lead };
  });
  root.scale.setScalar(SALAMANDER);
  return { root, neck, tail, legs };
}

/** A soft puff of smoke: lumps inside a round, fading edge, so a turned sprite never shows its square. */
function smokeTexture(seed: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  const rnd = seeded(seed);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * size * 0.2;
    const [x, y, r] = [size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, size * (0.12 + rnd() * 0.14)];
    const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, `rgba(255, 255, 255, ${0.35 + rnd() * 0.3})`);
    puff.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = puff;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalCompositeOperation = 'destination-in';
  const edge = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  edge.addColorStop(0, 'rgba(0, 0, 0, 1)');
  edge.addColorStop(0.6, 'rgba(0, 0, 0, 0.8)');
  edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CraterScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = { uHeight: { value: 1 }, uGlow: { value: 1 } };
  private puffs: Puff[] = [];
  private sparks: Spark[] = [];
  /** All the sparks as one set of points: a spark fades by its color, since they add light (one draw for 70). */
  private sparkPoints: THREE.Points | null = null;
  private sparkColor = new THREE.Color(SPARK);
  private haze: Haze[] = [];
  private fallMap = fallTexture();
  private poolMap = poolTexture();
  private fallSpecs: FallSpec[] = [];
  /** Where each fall's pool sits, worked out first so the wall can be lit around it. */
  private plan: { a: number; width: number; top: number; length: number }[] = [];
  private salamanders: Salamander[] = [];
  private veinPlan: { a: number; top: number; length: number; width: number }[] = [];
  private veins: Vein[] = [];
  private spread = 6;
  /** How far the wall is pushed out for this board, as a factor of RADIUS. */
  private reach = 1;
  private ring: THREE.Mesh;
  private falls: THREE.Group;
  /** The wall and its falls, raised or sunk by `frame` so the rim shows. */
  private bowl = new THREE.Group();
  private ray = new THREE.Vector3();

  constructor() {
    this.plan = this.planFalls();
    this.veinPlan = this.planVeins();
    this.ring = this.makeWall();
    this.falls = this.makeFalls();
    this.bowl.add(this.ring, this.falls);
    this.bowl.position.y = RIM_HIGHEST - 8;
    this.group.add(this.bowl);
    this.makeSmoke();
    this.makeHaze();
    this.makeSparks();
  }

  /** Unlit: fades into the dark lower down the screen, with the ember glow rising over the bottom. */
  private fadeMaterial(mat: THREE.MeshBasicMaterial, dark: number, lit: number, glow: number, clear = false): THREE.MeshBasicMaterial {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHeight = this.uniforms.uHeight;
      shader.uniforms.uGlow = this.uniforms.uGlow;
      const v = (c: THREE.Color) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uHeight;\nuniform float uGlow;\nvoid main() {')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  float up = gl_FragCoord.y / uHeight;
  ${clear ? 'gl_FragColor.a' : 'gl_FragColor.rgb = mix(' + v(DEEP) + ', gl_FragColor.rgb,'} ${clear ? '*=' : ''} smoothstep(${dark.toFixed(2)}, ${lit.toFixed(2)}, up)${clear ? '' : ')'};
  gl_FragColor.rgb += ${v(EMBER)} * (1.0 - smoothstep(0.0, 0.5, up)) * ${glow.toFixed(2)} * uGlow;`);
    };
    return mat;
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.group.position.set(center.x, 0, center.z);
    this.spread = viewSize * 0.5;
    // A big board's camera stands farther out: push the wall out with it, so it never comes between.
    this.reach = Math.max(1, (viewSize * 0.9 + 28) / RADIUS);
    this.ring.scale.set(this.reach, 1, this.reach);
    this.ring.updateMatrix();
    this.layoutFalls();
    const rnd = seeded(9);
    this.puffs.forEach((p, i) => {
      this.respawn(p, rnd);
      p.age = (i / this.puffs.length) * SMOKE_LIFE;
    });
    this.sparks.forEach((s, i) => {
      this.respawnSpark(s, rnd);
      s.age = (i / this.sparks.length) * s.life;
    });
  }

  /** Sink the crater until its rim shows just under the top of the screen from every resting turn. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const c = this.group.position;
    // Where the rock mostly stands: a little in from RADIUS, since bulges come toward the middle.
    const r = (RADIUS - 7) * this.reach;
    let rim = RIM_HIGHEST;
    for (const cam of views) {
      cam.updateMatrixWorld();
      const p = cam.position;
      const d = this.ray.set(0, RIM_AT, 0.5).unproject(cam).sub(p).normalize();
      const [ox, oz] = [p.x - c.x, p.z - c.z];
      const a = d.x * d.x + d.z * d.z;
      const b = 2 * (ox * d.x + oz * d.z);
      const k = ox * ox + oz * oz - r * r;
      const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * k))) / (2 * a);
      rim = Math.min(rim, p.y + t * d.y);
    }
    this.bowl.position.y = rim;
    for (const h of this.haze) h.y = rim + h.rise;
  }

  update(seconds: number, dt: number, canvasHeight: number): void {
    this.uniforms.uHeight.value = canvasHeight;
    // The glow far below breathes slowly.
    this.uniforms.uGlow.value = 0.85 + Math.sin(seconds * 0.7) * 0.1 + Math.sin(seconds * 1.9) * 0.05;
    this.fallMap.offset.y = seconds * FALL_SPEED;
    for (const v of this.veins) (v.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(seconds * VEIN_PULSE + v.phase) * 0.25;
    this.poolMap.offset.set(seconds * 0.01, seconds * 0.006);
    for (const sal of this.salamanders) this.crawl(sal, seconds, dt);
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age > SMOKE_LIFE) {
        this.respawn(p, Math.random);
        p.age = 0;
      }
      const t = p.age / SMOKE_LIFE;
      p.sprite.position.set(p.x + t * 3, -18 + p.age * SMOKE_RISE, p.z);
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.1;
      p.sprite.visible = t > 0.01 && t < 0.99;
      p.sprite.scale.setScalar(6 + t * 8);
    }
    const geo = this.sparkPoints?.geometry;
    if (geo) {
      const [pos, col] = [geo.attributes.position, geo.attributes.color];
      const c = this.sparkColor;
      this.sparks.forEach((s, i) => {
        s.age += dt;
        if (s.age > s.life) {
          this.respawnSpark(s, Math.random);
          s.age = 0;
        }
        const t = s.age / s.life;
        pos.setXYZ(i, s.x + Math.sin(seconds * 1.3 + s.phase) * 0.8, s.y + s.age * s.rise, s.z + Math.cos(seconds * 1.1 + s.phase) * 0.6);
        const k = Math.sin(t * Math.PI) * (0.75 + Math.sin(seconds * 9 + s.phase * 5) * 0.25);
        col.setXYZ(i, c.r * k, c.g * k, c.b * k);
      });
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }
    for (const h of this.haze) {
      h.angle += h.speed * dt;
      const r = (RADIUS - 8) * this.reach;
      h.sprite.position.set(Math.cos(h.angle) * r, h.y, Math.sin(h.angle) * r);
    }
  }

  /** Scuttle along the ledge, stepping in diagonal pairs with the body swaying; turn round on the spot; bask. */
  private crawl(sal: Salamander, seconds: number, dt: number): void {
    const dir = Math.sign(sal.to - sal.at) || (sal.turn < Math.PI / 2 ? 1 : -1);
    const facing = dir > 0 ? 0 : Math.PI;
    let stepping = 0;
    if (sal.rest > 0) sal.rest -= dt;
    else if (Math.abs(sal.turn - facing) > 0.02) {
      // Turning round: a few quick steps on the spot.
      const k = Math.min(Math.abs(facing - sal.turn), dt * 2.6);
      sal.turn += Math.sign(facing - sal.turn) * k;
      stepping = k * 0.9;
    } else {
      const step = sal.speed * dt;
      const left = sal.to - sal.at;
      if (Math.abs(left) <= step) {
        sal.at = sal.to;
        sal.rest = 1.5 + Math.random() * 5;
        // Next: somewhere else on its own side of the pool, sometimes right up to the pool's edge to bask.
        const near = Math.random() < 0.3 ? POOL_CLEAR : THREE.MathUtils.lerp(POOL_CLEAR, LEDGE_HALF - 1.6, Math.random());
        sal.to = sal.side * near;
      } else {
        sal.at += Math.sign(left) * step;
        stepping = step;
      }
    }
    sal.gait += (stepping / STRIDE) * Math.PI;
    const walking = stepping > 0;
    const [ang, out] = this.onLedge(sal.fall, sal.at, WALK_OUT);
    const top = this.fallSpecs[sal.fall].top;
    sal.root.position.set(Math.cos(ang) * out, top, Math.sin(ang) * out);
    const g = sal.gait;
    // The body snakes from side to side with the stride; at rest, a slow sway and the head looking about.
    const sway = walking ? Math.sin(g) * 0.16 : Math.sin(seconds * 0.6 + sal.phase) * 0.04;
    sal.root.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang)) + sal.turn + sway;
    sal.neck.rotation.y = walking ? -Math.sin(g) * 0.22 : Math.sin(seconds * 0.45 + sal.phase) * 0.45;
    sal.tail.forEach((seg, k) => {
      seg.rotation.y = walking ? Math.sin(g - 1.2 - k * 1.1) * (0.35 + k * 0.15) : Math.sin(seconds * 0.8 + sal.phase - k) * (0.12 + k * 0.1);
    });
    for (const { hip, side, lead } of sal.legs) {
      // Swing the foot forward and back; lift it while it comes forward.
      const swing = walking ? Math.sin(g + lead) * 0.6 : 0;
      const lift = walking ? Math.max(0, Math.cos(g + lead)) * 0.5 : 0;
      hip.rotation.y = THREE.MathUtils.lerp(hip.rotation.y, side * swing, walking ? 1 : Math.min(1, dt * 6));
      hip.rotation.x = THREE.MathUtils.lerp(hip.rotation.x, -side * lift, walking ? 1 : Math.min(1, dt * 6));
    }
  }

  private respawn(p: Puff, rnd: () => number): void {
    // Just past the board's edges, all round: smoke rises out of the dark beside it, never over it.
    const a = rnd() * Math.PI * 2;
    const r = this.spread + 3 + rnd() * (this.spread + 8);
    p.x = Math.cos(a) * r;
    p.z = Math.sin(a) * r;
  }

  private respawnSpark(s: Spark, rnd: () => number): void {
    const a = rnd() * Math.PI * 2;
    const r = this.spread + 2 + rnd() * (this.spread + 10);
    s.x = Math.cos(a) * r;
    s.z = Math.sin(a) * r;
    s.y = -16 - rnd() * 10;
    s.rise = 2.2 + rnd() * 2;
    s.life = SPARK_LIFE * (0.7 + rnd() * 0.6);
    s.phase = rnd() * 10;
  }

  /**
   * The crater wall: a ring of rock facing the middle, built from upright basalt columns (ridges round the
   * ring), rough with noise, with a few ledges and a broken rim; oxidised maroon in patches, reddened by
   * the glow lower down, shaded by hand into vertex colors.
   */
  /** The rim's height at angle `a`: broken, with a few deep notches. */
  private rimAt(a: number): number {
    const n = this.rimNoise;
    const u = (((a / (Math.PI * 2)) % 1) + 1) % 1;
    // Round the ring without a seam: sample the noise on a circle.
    const [x, z] = [Math.cos(u * Math.PI * 2) * 30 + 40, Math.sin(u * Math.PI * 2) * 30 + 40];
    return RIM + (fbm(n, x * 0.5, z * 0.5, 3) - 0.5) * 15 + (fbm(n, x * 3, z * 3, 2) - 0.5) * 2.5;
  }
  private rimNoise = noise2(59);

  private makeWall(): THREE.Mesh {
    const n = noise2(53);
    const [around, down] = [AROUND, 80];
    const light = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
    const positions: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= down; j++) {
      const v = j / down;
      for (let i = 0; i <= around; i++) {
        const a = ((i % around) / around) * Math.PI * 2;
        const u = (i % around) * ((Math.PI * 2 * RADIUS) / around);
        // Each column runs from its own top on the broken rim, so a deep notch never folds the rock over.
        const top = this.rimAt(a);
        const y = top + (BOTTOM - top) * v ** 1.35;
        // Columns: narrow upright ridges, a little irregular; bulges, gullies and ledge bands over them.
        const col = Math.abs(Math.sin(u * 1.1 + fbm(n, u * 0.05, y * 0.02, 2) * 5)) ** 0.35 * 1.4;
        const rough = fbm(n, u * 0.04, y * 0.04, 4) * 12;
        const band = Math.max(0, Math.sin(y * 0.09 + fbm(n, u * 0.015, 7, 2) * 5)) ** 8 * 4;
        const r = RADIUS - rough - band - col;
        positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      }
    }
    const row = around + 1;
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < around; i++) {
        const [p, q] = [j * row + i, (j + 1) * row + i];
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const normal = new THREE.Vector3();
    const inward = new THREE.Vector3();
    const c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const [x, y, z] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
      normal.fromBufferAttribute(nor, k);
      inward.set(-x, 0, -z).normalize();
      if (normal.dot(inward) < 0) normal.negate();
      const lit = Math.max(0, normal.dot(light));
      const u = Math.atan2(z, x) * RADIUS;
      const grain = fbm(n, u * 0.3, y * 0.3, 2);
      // The dark seams between columns.
      const seam = Math.abs(Math.sin(u * 1.1 + fbm(n, u * 0.05, y * 0.02, 2) * 5));
      const rust = THREE.MathUtils.smoothstep(fbm(n, u * 0.02 + 50, y * 0.025, 3), 0.52, 0.68);
      c.copy(ROCK).lerp(MAROON, rust * 0.8).lerp(ROCK_LIT, lit * 0.75).multiplyScalar((0.7 + grain * 0.6) * (0.45 + 0.55 * seam ** 0.4));
      // The glow far below reddens the rock's lower reaches.
      c.lerp(EMBER, THREE.MathUtils.smoothstep(-y, 30, 150) * 0.35);
      // Lava lights the rock round it, so pools and falls sit on the cliff instead of floating in front of it.
      c.lerp(HOT, this.lavaLight(Math.atan2(z, x), y));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = this.fadeMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), SCREEN_DARK, SCREEN_LIT, 0.22);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  /** How far the rock face stands in from RADIUS at angle `a` and height `y` (the wall's bulges and ledges, not its columns). */
  private bulge(a: number, y: number): number {
    const n = this.wallNoise;
    return fbm(n, a * RADIUS * 0.04, y * 0.04, 4) * 12 + Math.max(0, Math.sin(y * 0.09 + fbm(n, a * RADIUS * 0.015, 7, 2) * 5)) ** 8 * 4;
  }
  private wallNoise = noise2(53);

  /**
   * Lava falls down the wall, each spilling from the lip of a pool on a rock ledge under the rim, the pool
   * fed by a trickle from a crack above it (the user, 2026-12-09: "it seems like the falls come out of
   * nothing"). Spaced round the ring, so every turn of the view shows a couple on the far wall. Built once
   * here; `layoutFalls` bends them onto the wall for each board, since the wall is pushed out with it and
   * the ledges and salamanders keep their own size.
   */
  private makeFalls(): THREE.Group {
    const group = new THREE.Group();
    const rnd = seeded(29);
    // Fades out (to clear, not to the dark: over the glow-reddened rock a dark fall showed as a black line) lower down.
    const lava = this.fadeMaterial(new THREE.MeshBasicMaterial({ map: this.fallMap, color: 0xe8d0c0, side: THREE.DoubleSide, transparent: true, depthWrite: false }), 0.42, 0.8, 0, true);
    const pool = this.fadeMaterial(new THREE.MeshBasicMaterial({ map: this.poolMap, color: 0xf0d8c8 }), SCREEN_DARK, SCREEN_LIT, 0);
    const rock = this.fadeMaterial(new THREE.MeshBasicMaterial({ vertexColors: true }), SCREEN_DARK, SCREEN_LIT, 0);
    const heat = new THREE.SpriteMaterial({ map: softDot(), color: 0xff8a30, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    const ledge = ledgeGeometry();
    const surface = new THREE.CircleGeometry(POOL_R, 24).rotateX(-Math.PI / 2).scale(POOL_STRETCH, 1, 1);
    const lizard = this.fadeMaterial(new THREE.MeshBasicMaterial({ vertexColors: true }), SCREEN_DARK, SCREEN_LIT, 0);
    const walkway = walkwayGeometry();
    for (const { a, width, top, length } of this.plan) {
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(width, length, 1, 40), lava);
      const trickle = new THREE.Mesh(new THREE.PlaneGeometry(0.5, TRICKLE, 1, 6), lava);
      const shelf = new THREE.Group();
      const glow = new THREE.Sprite(heat);
      glow.position.set(0, 0.5, LEDGE_Z + 0.4);
      glow.scale.set(POOL_R * 4, POOL_R * 2.2, 1);
      const surf = new THREE.Mesh(surface, pool);
      surf.position.set(0, 0.06, LEDGE_Z);
      shelf.add(new THREE.Mesh(ledge, rock), surf, glow);
      // Each ledge its own copy, bent onto the wall for each board.
      const geo = walkway.clone();
      const path = new THREE.Mesh(geo, rock);
      const salamander = makeSalamander(lizard);
      group.add(fall, trickle, path, shelf, salamander.root);
      this.fallSpecs.push({ a, width, top, length, fall, trickle, shelf, ledge: path, base: Float32Array.from(geo.attributes.position.array) });
      const side = rnd() < 0.5 ? -1 : 1;
      const at = side * THREE.MathUtils.lerp(POOL_CLEAR, LEDGE_HALF - 1.6, rnd());
      this.salamanders.push({ ...salamander, fall: this.fallSpecs.length - 1, side, at, to: at, rest: rnd() * 6, speed: 0.7 + rnd() * 0.5, phase: rnd() * 10, gait: 0, turn: side > 0 ? 0 : Math.PI });
    }
    const glowMap = veinTexture();
    const rv = seeded(43);
    for (const plan of this.veinPlan) {
      const mat = this.fadeMaterial(new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0.42, 0.8, 0, true);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 36), mat);
      group.add(mesh);
      this.veins.push({ ...plan, mesh, phase: rv() * 10 });
    }
    return group;
  }

  private planFalls(): { a: number; width: number; top: number; length: number }[] {
    const rnd = seeded(23);
    return Array.from({ length: FALLS }, (_, f) => {
      const a = ((f + 0.3 + rnd() * 0.4) / FALLS) * Math.PI * 2;
      return { a, width: 0.9 + rnd() * 0.7, top: this.rimAt(a) - 2.2 - rnd() * 1.2, length: 70 + rnd() * 30 };
    });
  }

  /** Cracks between the falls, from just under the rim a long way down; never across a fall. */
  private planVeins(): { a: number; top: number; length: number; width: number }[] {
    const rnd = seeded(37);
    const veins: { a: number; top: number; length: number; width: number }[] = [];
    for (let i = 0; i < VEINS; i++) {
      // Two between each pair of falls, spread so neither touches one.
      const f = this.plan[i % this.plan.length];
      const next = this.plan[(i + 1) % this.plan.length];
      let gap = next.a - f.a;
      if (gap <= 0) gap += Math.PI * 2;
      const a = f.a + gap * (i < this.plan.length ? 0.3 + rnd() * 0.12 : 0.6 + rnd() * 0.12);
      veins.push({ a, top: this.rimAt(a) - 2.5 - rnd() * 5, length: 14 + rnd() * 22, width: 0.7 + rnd() * 0.5 });
    }
    return veins;
  }

  /** How strongly the lava lights the rock at angle `a` and height `y`: round each pool, the crack feeding it, down each fall. */
  private lavaLight(a: number, y: number): number {
    let light = 0;
    for (const f of this.plan) {
      let d = Math.abs(a - f.a) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      const arc = d * RADIUS;
      if (arc > 10) continue;
      const dy = y - f.top;
      light += Math.exp(-(arc * arc) / 18 - (dy * dy) / 12) * 0.75;
      if (dy < 0) light += Math.exp(-(arc * arc) / 4.5) * Math.exp(dy / 45) * 0.6;
      else if (dy < TRICKLE + 0.8) light += Math.exp(-(arc * arc) / 0.8) * 0.5;
    }
    for (const v of this.veinPlan) {
      let d = Math.abs(a - v.a) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      const arc = d * RADIUS;
      if (arc > 6) continue;
      const down = v.top - y;
      if (down < -1 || down > v.length + 2) continue;
      // Along the crack, dimmer toward its ends (its zigzag stays within a couple of units).
      const along = Math.sin(Math.PI * THREE.MathUtils.clamp(down / v.length, 0, 1));
      light += Math.exp(-(arc * arc) / 5) * along * 0.4;
    }
    return Math.min(0.8, light);
  }

  /** Bend each fall onto the wall as it stands for this board, from the lip of its pool's ledge. */
  private layoutFalls(): void {
    const n = this.wallNoise;
    for (const [f, { a, width, top, length, fall, trickle, shelf, ledge }] of this.fallSpecs.entries()) {
      // The wall's face here, in this board's units (the ring is scaled out by reach, its height kept).
      const face = (y: number) => (RADIUS - this.bulge(a, y)) * this.reach;
      const turn = -a - Math.PI / 2;
      const put = (geo: THREE.BufferGeometry, from: number, len: number, out: (drop: number) => number, wander: number, wide: (drop: number) => number) => {
        const p = geo.attributes.position as THREE.BufferAttribute;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        for (let i = 0; i < p.count; i++) {
          // PlaneGeometry's own x and y, kept in the uv; rebuilt from them every layout.
          const v = geo.attributes.uv.getY(i);
          const y = from - len * (1 - v);
          const drop = from - y;
          const x = (geo.attributes.uv.getX(i) - 0.5) * wide(drop) + (fbm(n, f * 13 + y * 0.03, 77, 2) - 0.5) * wander;
          const z = -(face(y) - out(drop));
          // Turned to face the middle from angle a.
          p.setXYZ(i, x * c + z * s, y, -x * s + z * c);
        }
        p.needsUpdate = true;
        geo.computeBoundingSphere();
      };
      // The fall leaves the pool's front lip and settles against the rock within a few units.
      // Spilling wide over the lip, it narrows to its stream as it settles against the rock.
      const spill = (drop: number) => 1 - THREE.MathUtils.smoothstep(drop, 0, 5);
      put(fall.geometry, top, length, (drop) => 1 + (LIP - 1) * (1 - THREE.MathUtils.smoothstep(drop, 0, 3.5)), 1.5, (drop) => width + (POOL_R * 1.3 - width) * spill(drop));
      put(trickle.geometry, top + TRICKLE, TRICKLE, () => 0.7, 0, () => 0.5);
      const r = face(top);
      shelf.position.set(Math.cos(a) * r, top, Math.sin(a) * r);
      shelf.rotation.y = turn;
      // The ledge follows the columns along the wall, so it never stands off the rock or sinks into it.
      const p = ledge.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [this.fallSpecs[f].base[i * 3], this.fallSpecs[f].base[i * 3 + 1], this.fallSpecs[f].base[i * 3 + 2]];
        const [ang, out] = this.onLedge(f, x, z);
        p.setXYZ(i, Math.cos(ang) * out, top + y, Math.sin(ang) * out);
      }
      p.needsUpdate = true;
      ledge.geometry.computeBoundingSphere();
    }
    // Cracks: a jagged line down the face of the columns, widest in the middle, closing at both ends.
    for (const [k, { a, top, length, width, mesh }] of this.veins.entries()) {
      const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const uv = mesh.geometry.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const v = uv.getY(i);
        const y = top - length * (1 - v);
        const open = Math.sin(Math.PI * v) ** 0.6;
        const jag = (fbm(n, k * 11 + 3, y * 0.22, 3) - 0.5) * 4;
        const along = jag + (uv.getX(i) - 0.5) * width * (0.3 + open);
        const ang = a + along / ((RADIUS - this.bulge(a, y)) * this.reach);
        const out = (RADIUS - this.bulge(ang, y) - COLUMNS - 0.15) * this.reach;
        p.setXYZ(i, Math.cos(ang) * out, y, Math.sin(ang) * out);
      }
      p.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
  }

  /** A point on fall f's ledge, `along` the wall from its pool and `out` from the columns: its angle and distance from the middle. */
  private onLedge(f: number, along: number, out: number): [number, number] {
    const { a, top } = this.fallSpecs[f];
    const ang = a + along / ((RADIUS - this.bulge(a, top)) * this.reach);
    return [ang, (RADIUS - this.bulge(ang, top) - COLUMNS) * this.reach - out];
  }

  private makeSmoke(): void {
    const map = smokeTexture(67);
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: SMOKE, transparent: true, opacity: 0, depthWrite: false }));
      sprite.material.rotation = i * 1.9;
      this.group.add(sprite);
      this.puffs.push({ sprite, age: 0, x: 0, z: 0 });
    }
  }

  /** Smoke drifting slowly round the crater under its rim, in the top band. */
  private makeHaze(): void {
    const map = smokeTexture(71);
    const rnd = seeded(31);
    for (let i = 0; i < HAZE_PUFFS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x9a6250, transparent: true, opacity: 0.08, depthWrite: false }));
      sprite.material.rotation = rnd() * 6;
      sprite.scale.set(34 + rnd() * 20, 14 + rnd() * 8, 1);
      this.group.add(sprite);
      const rise = -3 + rnd() * 6;
      this.haze.push({ sprite, angle: (i / HAZE_PUFFS) * Math.PI * 2 + rnd(), speed: 0.006 + rnd() * 0.006, rise, y: RIM_HIGHEST + rise });
    }
  }

  private makeSparks(): void {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
    // As big on screen as the sprites were (0.32 across): points size by the screen's height, sprites by the view's.
    const size = 0.32 / Math.tan((38 / 2) * (Math.PI / 180));
    const mat = new THREE.PointsMaterial({ map: softDot(), vertexColors: true, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.sparkPoints = new THREE.Points(geo, mat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);
    for (let i = 0; i < SPARKS; i++) this.sparks.push({ age: 0, life: SPARK_LIFE, x: 0, z: 0, y: 0, rise: 3, phase: 0 });
  }
}
