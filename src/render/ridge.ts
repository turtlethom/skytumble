import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AURORA_GLOW } from './aurora';
import { cabinGeometry } from './cabin';
import { Facets, Paint } from './facets';
import { fbm, intoTheSky, noise2, seeded, softDot } from './scenery';

/** Frost Isle's life: one long snowy ridge behind the board, the reindeer that walk its crest, the pines and the cabin along it, and the old mine's cable towers. */

const ROCK = 0x34437e;
const SNOW = 0x8aa4dd;

/**
 * The ridge, in units that scale with the level. It runs right around the board, because the camera can look from any side, but only
 * the far part shows: the camera looks down at about 48 degrees, so that part sits near the top of the screen, against the sky.
 */
const CREST_RADIUS = 38;
const INNER_FALL = 11;
const OUTER_FALL = 30;
const CREST_DROP = 30;
/** How low the crest stands below the board, per unit of the level's scale: about the same height on the screen on every level, small or wide. */
const CREST_BELOW = 24;
/** The side of the ridge that faces away from the camera fades out, by how far round from straight behind the board it is. */
const FAR_FADE: [number, number] = [0.12, 0.5];

/** How far below the crest its slopes thin away. */
const SLOPE_FADE: [number, number] = [2.5, 9];

const lumps = noise2(29);
const peaks = noise2(41);

/** Where the crest runs at an angle around the board: never quite a circle, and rising and falling a little. */
export function crestPoint(a: number): THREE.Vector3 {
  const r = CREST_RADIUS * (1 + 0.04 * Math.sin(a * 2 + 1) + 0.025 * Math.sin(a * 5));
  return new THREE.Vector3(Math.cos(a) * r, 0.9 * Math.sin(a * 3 + 0.7), Math.sin(a) * r);
}

/** Height of the ridge's surface, across it (`d`, negative toward the board) and along it (angle `a`). */
function ridgeHeight(a: number, d: number): number {
  const crest = crestPoint(a).y;
  const [cx, sz] = [Math.cos(a) * 3, Math.sin(a) * 3];
  const fall = d < 0 ? (-d / INNER_FALL) ** 2 : (d / OUTER_FALL) ** 1.6;
  // A flat path along the crest, with soft rolling ground either side.
  const off = THREE.MathUtils.smoothstep(Math.abs(d), 1.5, 5);
  const roll = (fbm(lumps, cx + d * 0.08 + 9, sz + d * 0.08 + 9, 3) - 0.5) * 9 * off;
  // Soft summits stand on the far side of the path, so the skyline isn't one even line.
  const behind = THREE.MathUtils.smoothstep(d, 3, 11) * (1 - THREE.MathUtils.smoothstep(d, 14, OUTER_FALL));
  const rise = Math.max(fbm(peaks, cx * 1.7 + 4, sz * 1.7 + 4, 2) - 0.46, 0) * 34 * behind;
  return crest - fall * CREST_DROP + roll + rise;
}

function ridgeGeometry(): THREE.BufferGeometry {
  const ACROSS = 34;
  const ALONG = 340;
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const [rock, snow] = [new THREE.Color(ROCK), new THREE.Color(SNOW)];
  const color = new THREE.Color();
  for (let i = 0; i <= ALONG; i++) {
    const a = (i / ALONG) * Math.PI * 2;
    const crest = Math.hypot(crestPoint(a).x, crestPoint(a).z);
    for (let j = 0; j <= ACROSS; j++) {
      const d = -INNER_FALL + (j / ACROSS) * (INNER_FALL + OUTER_FALL);
      const y = ridgeHeight(a, d);
      positions.push(Math.cos(a) * (crest + d), y, Math.sin(a) * (crest + d));
      // The same ragged snow line as the ridges around it.
      const line = -11 + 4 * (fbm(lumps, Math.cos(a) * 6 + d * 0.3, Math.sin(a) * 6, 2) - 0.5) * 2;
      color.copy(rock).lerp(snow, THREE.MathUtils.smoothstep(y, line - 1, line + 1.5));
      colors.push(color.r, color.g, color.b);
    }
  }
  const row = ACROSS + 1;
  for (let i = 0; i < ALONG; i++) {
    for (let j = 0; j < ACROSS; j++) {
      const [p, q, r, t] = [i * row + j, i * row + j + 1, (i + 1) * row + j, (i + 1) * row + j + 1];
      index.push(p, r, q, q, r, t);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(index);
  geom.computeVertexNormals();
  return geom;
}

/** Shader lines that thin a lit material away on the sides of the ridge that aren't behind the board. */
function farFade(
  mat: THREE.Material,
  center: THREE.IUniform,
  key: string,
  extra: (shader: THREE.WebGLProgramParametersWithUniforms) => void = () => {},
  range: [number, number] = FAR_FADE,
): void {
  mat.transparent = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCenter = center;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nuniform vec3 uCenter;')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        float behindBoard = dot(normalize(vWorld.xz - uCenter.xz), normalize(uCenter.xz - cameraPosition.xz));
        gl_FragColor.a *= smoothstep(${range[0].toFixed(2)}, ${range[1].toFixed(2)}, behindBoard);
        if (gl_FragColor.a < 0.01) discard;`,
      );
    extra(shader);
  };
  mat.customProgramCacheKey = () => key;
}

// ---------------------------------------------------------------------------
// Reindeer: one mesh with every part, walked in the vertex shader, so a herd is a single draw.

/** Parts of a reindeer, stored per vertex. Feet at y = 0, walking along +x, about 1.2 long and 1.5 tall to the antler tips. */
const BODY = 0;
const LEGS = [1, 2, 3, 4];
const HEAD = 5;
const SHADOW = 6;

/** The painted herd's colors (backdrops.ts), so the reindeer on the map and in the level are the same animals. */
const COAT = 0x80644f;
const COAT_DARK = 0x6b5245;
const BELLY = 0xa68b74;
const RUFF = 0xddd3cb;
const TAIL = 0xe9e6ea;
const ANTLER = 0xd9c19c;
const DARK = 0x241d2c;

/** `paint`: one color, or two, the second below `split` (a pale belly under a brown back). */
function tagged(geom: THREE.BufferGeometry, part: number, pivot: [number, number], paint: number | [number, number, number], knee = 0): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  const pivots = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const [above, below, split] = Array.isArray(paint) ? paint : [paint, paint, 0];
  const [top, under] = [new THREE.Color(above), new THREE.Color(below)];
  for (let i = 0; i < n; i++) {
    pivots.set([pivot[0], pivot[1], knee], i * 3);
    // Whole triangles, so the line between the two is crisp.
    const t = i - (i % 3);
    const y = (g.attributes.position.getY(t) + g.attributes.position.getY(t + 1) + g.attributes.position.getY(t + 2)) / 3;
    (y < split ? under : top).toArray(colors, i * 3);
  }
  g.setAttribute('aPivot', new THREE.BufferAttribute(pivots, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** A tapered limb between two points. */
function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides = 7): THREE.BufferGeometry {
  const len = from.distanceTo(to);
  const geom = new THREE.CylinderGeometry(r1, r0, len, sides);
  geom.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  geom.applyQuaternion(q);
  geom.translate(from.x, from.y, from.z);
  return geom;
}

/** A soft-ended blob: a sphere stretched to `scale`, at a point. */
function blob(x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt = 0): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(1, 16, 11);
  geom.scale(sx, sy, sz);
  geom.rotateZ(tilt);
  geom.translate(x, y, z);
  return geom;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

let reindeerShape: THREE.BufferGeometry | null = null;

function reindeerGeometry(): THREE.BufferGeometry {
  if (reindeerShape) return reindeerShape.clone();
  const parts: THREE.BufferGeometry[] = [];
  const add = (geom: THREE.BufferGeometry, part: number, pivot: [number, number], paint: number | [number, number, number], knee = 0) =>
    parts.push(tagged(geom, part, pivot, paint, knee));
  // One smooth barrel from rump to chest, turned on a lathe along the body and flattened, deep at the chest.
  const outline = [[0, -0.47], [0.1, -0.45], [0.18, -0.36], [0.195, -0.15], [0.19, 0.05], [0.215, 0.22], [0.205, 0.33], [0.13, 0.42], [0, 0.46]]
    .map(([r, y]) => v3(r, y, 0));
  const barrel = new THREE.LatheGeometry(new THREE.CatmullRomCurve3(outline).getPoints(26).map((p) => new THREE.Vector2(Math.max(p.x, 0), p.y)), 20);
  barrel.rotateZ(-Math.PI / 2);
  barrel.scale(1, 1, 0.74);
  barrel.translate(0, 0.74, 0);
  add(barrel, BODY, [0, 0], [COAT, BELLY, 0.63]);
  // A white rump and a short tail.
  add(blob(-0.47, 0.8, 0, 0.075, 0.075, 0.07, 0.5), BODY, [0, 0], TAIL);

  // Neck and head, which nod together from the shoulders, with the shaggy pale ruff down the front of the neck.
  const neckBase: [number, number] = [0.34, 0.82];
  const head = (geom: THREE.BufferGeometry, paint: number | [number, number, number]) => add(geom, HEAD, neckBase, paint);
  head(limb(v3(0.26, 0.8, 0), v3(0.58, 1.12, 0), 0.15, 0.08, 12), COAT);
  head(blob(0.45, 0.8, 0, 0.12, 0.2, 0.125, -0.5), RUFF);
  head(blob(0.55, 0.95, 0, 0.08, 0.14, 0.092, -0.5), RUFF);
  head(blob(0.65, 1.15, 0, 0.14, 0.085, 0.078, -0.36), COAT);
  head(blob(0.78, 1.095, 0, 0.075, 0.055, 0.055, -0.36), RUFF);
  head(blob(0.845, 1.09, 0, 0.026, 0.026, 0.03), DARK);
  for (const side of [-1, 1]) {
    head(blob(0.69, 1.185, side * 0.068, 0.02, 0.022, 0.014), DARK);
    const ear = blob(0, 0, 0, 0.085, 0.032, 0.024);
    ear.rotateY(side * 0.7);
    ear.translate(0.5, 1.2, side * 0.12);
    head(ear, COAT_DARK);
    // Antlers: a main beam sweeping up and back, with tines off its front.
    const points = [v3(0.6, 1.2, side * 0.03), v3(0.53, 1.33, side * 0.1), v3(0.44, 1.45, side * 0.15), v3(0.4, 1.58, side * 0.15), v3(0.44, 1.69, side * 0.11)];
    points.slice(1).forEach((p, i) => head(limb(points[i], p, 0.03 - i * 0.004, 0.025 - i * 0.004, 6), ANTLER));
    const tines: [THREE.Vector3, THREE.Vector3][] = [
      [points[1], v3(0.69, 1.41, side * 0.09)],
      [points[2], v3(0.57, 1.56, side * 0.18)],
      [points[2], v3(0.31, 1.49, side * 0.17)],
      [points[3], v3(0.54, 1.66, side * 0.2)],
    ];
    for (const [from, to] of tines) head(limb(from, to, 0.02, 0.009, 5), ANTLER);
  }

  // Legs, in walking order: hind left, fore left, hind right, fore right. Each has a hip and a knee.
  const legs: [number, number, number, boolean][] = [
    [LEGS[0], -0.32, 1, true],
    [LEGS[1], 0.27, 1, false],
    [LEGS[2], -0.32, -1, true],
    [LEGS[3], 0.27, -1, false],
  ];
  for (const [part, x, side, hind] of legs) {
    const z = side * 0.095;
    const hip: [number, number] = [x, 0.72];
    const kneeY = hind ? 0.38 : 0.34;
    // Hind legs have a thick thigh and a hock that juts backward; forelegs run nearly straight.
    const knee = v3(x + (hind ? -0.07 : 0.01), kneeY, z);
    const top = v3(x + (hind ? 0.03 : 0), 0.76, z);
    add(limb(top, knee, hind ? 0.115 : 0.085, 0.042, 9), part, hip, COAT_DARK, kneeY);
    const foot = v3(x + (hind ? -0.015 : 0.015), 0.05, z);
    add(limb(knee, foot, 0.042, 0.034, 7), part, hip, COAT_DARK, kneeY);
    // Broad hooves, as reindeer have for walking on snow.
    add(blob(foot.x + 0.014, 0.04, z, 0.06, 0.042, 0.05), part, hip, DARK, kneeY);
  }

  // A soft patch of shade on the snow.
  const shade = new THREE.CircleGeometry(1, 20);
  shade.rotateX(-Math.PI / 2);
  shade.scale(0.5, 1, 0.2);
  shade.translate(0, 0.012, 0);
  add(shade, SHADOW, [0, 0], DARK);
  reindeerShape = mergeGeometries(parts)!;
  return reindeerShape.clone();
}

const reindeerVertex = `
  attribute float aPart;
  attribute vec3 aPivot;
  attribute float aPhase;
  attribute vec3 aColor;
  varying vec3 vCoat;
  uniform float uTime;
  uniform float uStride;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  varying vec3 vWorld;
  varying float vPart;

  vec2 turn(vec2 p, vec2 about, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    p -= about;
    return about + vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }

  void main() {
    vPart = aPart;
    vCoat = aColor;
    vec3 p = position;
    vec3 n = normal;
    float cycle = (uTime * uStride + aPhase) * 6.2832;
    if (aPart > 0.5 && aPart < 4.5) {
      // A four-beat walk: hind left, fore left, hind right, fore right, each a quarter of a stride apart.
      float leg = cycle - (aPart - 1.0) * 1.5708;
      float swing = sin(leg);
      // The knee folds as the leg comes forward, off the ground.
      float fold = max(cos(leg), 0.0);
      fold = fold * fold * 0.95;
      if (position.y < aPivot.z) {
        p.xy = turn(p.xy, vec2(aPivot.x - 0.03, aPivot.z), -fold);
      }
      p.xy = turn(p.xy, aPivot.xy, 0.34 * swing + fold * 0.3);
      n.xy = turn(n.xy, vec2(0.0), 0.34 * swing);
    }
    float bob = sin(cycle * 2.0) * 0.012;
    if (aPart < 0.5) p.y += bob;
    if (aPart > 4.5 && aPart < 5.5) {
      // The head nods with the stride, and turns a little now and then.
      float nod = sin(cycle * 2.0 + 0.6) * 0.045;
      p.xy = turn(p.xy, aPivot.xy, nod);
      n.xy = turn(n.xy, vec2(0.0), nod);
      p.y += bob;
    }
    vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
    vViewW = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const reindeerFragment = `
  uniform vec3 uNight;
  uniform vec3 uHaze;
  uniform float uFar;
  uniform vec3 uWarm;
  varying vec3 vCoat;
  uniform vec3 uSun;
  uniform vec3 uShade;
  uniform vec3 uCenter;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  varying vec3 vWorld;
  varying float vPart;
  void main() {
    // Thinning away where the ridge does, far out to the sides.
    float fade = smoothstep(FADE_FROM, FADE_TO, dot(normalize(vWorld.xz - uCenter.xz), normalize(uCenter.xz - cameraPosition.xz)));
    fade = mix(1.0, fade, uFar);
    if (fade < 0.01) discard;
    if (vPart > 5.5) {
      gl_FragColor = vec4(uShade, 0.3 * fade);
      #include <colorspace_fragment>
      return;
    }
    vec3 n = normalize(vNormalW);
    // Its own colors in the dusk: blue on the shaded side, with the northern lights along its edge.
    float light = smoothstep(-0.7, 0.8, dot(n, uSun));
    float rim = pow(1.0 - max(dot(n, normalize(vViewW)), 0.0), 2.6);
    vec3 color = vCoat * mix(uNight, vec3(1.12, 1.06, 1.02), light);
    color += uWarm * rim * light * 0.22;
    color = mix(color, uHaze, 0.1 * uFar);
    gl_FragColor = vec4(color, fade);
    #include <colorspace_fragment>
  }`.replace('FADE_FROM', FAR_FADE[0].toFixed(2)).replace('FADE_TO', FAR_FADE[1].toFixed(2));

/** A herd in one draw. Set each animal's place with `setAt`, and advance it with `uniforms.uTime`. */
export function makeHerd(count: number): { mesh: THREE.InstancedMesh; uniforms: Record<string, THREE.IUniform> } {
  const geom = reindeerGeometry();
  const rnd = seeded(61);
  geom.setAttribute('aPhase', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, () => rnd()), 1));
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uStride: { value: 0.36 },
    uFar: { value: 1 },
    uNight: { value: new THREE.Color(0.42, 0.46, 0.78) },
    uHaze: { value: new THREE.Color(0x5f78bd) },
    uWarm: { value: new THREE.Color(0xa8f0dc) },
    uSun: { value: new THREE.Vector3(-0.7, 0.35, 0.62).normalize() },
    uShade: { value: new THREE.Color(0x3b4c8c) },
    uCenter: { value: new THREE.Vector3() },
  };
  const mesh = new THREE.InstancedMesh(
    geom,
    new THREE.ShaderMaterial({ uniforms, vertexShader: reindeerVertex, fragmentShader: reindeerFragment, transparent: true }),
    count,
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// The old mine: rusted lattice towers and slack cable.

const RUST = [0x7b4a32, 0x5c3a2a, 0x8d5a3c];

/** A leaning rusted lattice tower, base at y = 0, about 7 tall with a crossarm and two pulley wheels. */
export function towerGeometry(seed: number): THREE.BufferGeometry {
  const rnd = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  const add = (geom: THREE.BufferGeometry, tint?: number) => {
    const g = geom.index ? geom.toNonIndexed() : geom;
    g.deleteAttribute('uv');
    color.set(tint ?? RUST[Math.floor(rnd() * RUST.length)]);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const HEIGHT = 7;
  const at = (x: number, z: number, y: number) => {
    const w = 1 - (y / HEIGHT) * 0.72;
    return v3(x * w, y, z * w);
  };
  const corners: [number, number][] = [[-0.95, -0.95], [0.95, -0.95], [0.95, 0.95], [-0.95, 0.95]];
  for (const [x, z] of corners) add(limb(at(x, z, 0), at(x, z, HEIGHT), 0.07, 0.045, 5));
  const LEVELS = 6;
  for (let l = 0; l < LEVELS; l++) {
    const [y0, y1] = [(l / LEVELS) * HEIGHT, ((l + 1) / LEVELS) * HEIGHT];
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      add(limb(at(x, z, y1), at(nx, nz, y1), 0.03, 0.03, 4));
      // Zigzag bracing, with one missing here and there: this has stood a long time.
      if (rnd() > 0.1) add(limb(at(x, z, l % 2 ? y0 : y1), at(nx, nz, l % 2 ? y1 : y0), 0.022, 0.022, 4));
    });
  }
  add(limb(v3(-1.5, HEIGHT, 0), v3(1.5, HEIGHT, 0), 0.075, 0.075, 5));
  for (const x of [-1.5, 1.5]) {
    const wheel = new THREE.CylinderGeometry(0.21, 0.21, 0.1, 14);
    wheel.rotateX(Math.PI / 2);
    wheel.translate(x, HEIGHT - 0.14, 0);
    add(wheel, 0x4a2f24);
  }
  // Snow caught on the crossarm.
  const snow = new THREE.BoxGeometry(2.7, 0.06, 0.15);
  snow.translate(0, HEIGHT + 0.08, 0);
  add(snow, SNOW);
  const merged = mergeGeometries(parts)!;
  // It leans, a little differently each time.
  merged.rotateZ((rnd() - 0.5) * 0.14);
  merged.rotateX((rnd() - 0.5) * 0.1);
  return merged;
}

/** A slack cable hanging between two points. */
export function cableGeometry(from: THREE.Vector3, to: THREE.Vector3, sag: number, radius = 0.03): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = from.clone().lerp(to, t);
    p.y -= sag * 4 * t * (1 - t);
    points.push(p);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, radius, 5, false);
}

// ---------------------------------------------------------------------------
// Frosted pines along the crest.

const PINE = new THREE.Color(0x0f4a48);
const PINE_FROST = new THREE.Color(0xb9dcdf);
const TRUNK = new THREE.Color(0x54301f);
const mixed = new THREE.Color();
const between = (a: THREE.Color, b: THREE.Color, t: number) => mixed.lerpColors(a, b, THREE.MathUtils.clamp(t, 0, 1));

/** A four-sided point: a tree's trunk. */
function spike(f: Facets, foot: THREE.Vector3, length: number, radius: number, paint: Paint): void {
  const tip = foot.clone().setY(foot.y + length);
  for (let i = 0; i < 4; i++) {
    const p = (n: number) => v3(foot.x + Math.cos((n * Math.PI) / 2) * radius, foot.y, foot.z + Math.sin((n * Math.PI) / 2) * radius);
    f.tri(p(i + 1), p(i), tip, paint);
  }
}

/** A pine in tiers, its boughs dark underneath and laden at their tips. */
function pine(f: Facets, x: number, foot: number, z: number, height: number, rnd: () => number): void {
  const SIDES = 9;
  const TIERS = 4;
  spike(f, v3(x, foot, z), height * 0.6, height * 0.05, () => TRUNK);
  for (let t = 0; t < TIERS; t++) {
    const y0 = foot + height * (0.14 + t * 0.2);
    const y1 = y0 + height * 0.36;
    const r = height * (0.3 - t * 0.058);
    const spin = rnd() * 6.28;
    const rims = Array.from({ length: SIDES }, (_, i) => {
      const a = spin + (i / SIDES) * Math.PI * 2;
      const out = r * (i % 2 ? 0.8 : 1.06);
      return v3(x + Math.cos(a) * out, y0 - (i % 2 ? 0 : height * 0.025), z + Math.sin(a) * out);
    });
    const top = v3(x, y1, z);
    const heart = v3(x, y0 + height * 0.05, z);
    const bough: Paint = (px, py, pz) => {
      const out = Math.hypot(px - x, pz - z) / r;
      return between(PINE, PINE_FROST, py === y1 && t === TIERS - 1 ? 0.9 : out > 0.95 ? 0.8 : 0.12);
    };
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [rims[i], rims[(i + 1) % SIDES]];
      f.tri(b, a, top, bough, 0.85 + rnd() * 0.25);
      f.tri(a, b, heart, () => PINE, 0.7);
    }
  }
}

/** The cabin: behind the path, a little to the right in the opening view, between two of the cable towers. */
const CABIN_AT = -Math.PI / 2 + 0.2;
const CABIN_BEHIND = 5.6;
const CABIN_SIZE = 5.6;
const PUFFS = 6;

/** Groves behind the path, so the herd walks in front of them, with open snow between. */
const GROVES = 17;

function groveGeometry(): THREE.BufferGeometry {
  const rnd = seeded(97);
  const f = new Facets();
  const plant = (a: number, d: number, height: number) => {
    const crest = crestPoint(a);
    // Not up on a summit, whose top thins into the sky and would leave them hanging there.
    if (ridgeHeight(a, d) > crest.y + 1.2) return;
    const r = Math.hypot(crest.x, crest.z) + d;
    pine(f, Math.cos(a) * r, ridgeHeight(a, d) - 0.15, Math.sin(a) * r, height, rnd);
  };
  // A pine at each end of the cabin, one of them well back.
  plant(CABIN_AT - 0.1, CABIN_BEHIND + 1.5, 6);
  plant(CABIN_AT + 0.095, CABIN_BEHIND - 0.3, 4.4);
  for (let g = 0; g < GROVES; g++) {
    const a = ((g + (rnd() - 0.5) * 0.5) / GROVES) * Math.PI * 2;
    const trees = 2 + Math.floor(rnd() * 4);
    for (let i = 0; i < trees; i++) {
      const at = a + (i - (trees - 1) / 2) * 0.055 + (rnd() - 0.5) * 0.02;
      const [d, height] = [4.6 + rnd() * 3.6, 3.6 + rnd() * 2.8];
      // Room for the cabin.
      const off = Math.atan2(Math.sin(at - CABIN_AT), Math.cos(at - CABIN_AT));
      if (Math.abs(off) > 0.17) plant(at, d, height);
    }
  }
  return f.geometry();
}

// ---------------------------------------------------------------------------
// The whole of it, around a level.

/** Evenly spaced groups, so there's seldom more than one behind the board. */
const GROUPS = 3;
const GROUP = 3;
const REINDEER_SIZE = 2.5;
/** The calf walks in the middle, as on the map. */
const SIZES = [1, 0.68, 0.94];
/** How fast each group walks, in radians a second around the ridge, and how far apart its animals are. */
const WALK_TURN = 0.024;
const ANIMAL_GAP = 0.092;
/** Cable towers along the far edge of the path, and their size against the rest. */
const TOWERS = 14;
const TOWER_SIZE = 0.42;
const TOWER_BEHIND = 3.4;
/** The cable line fades sooner than the ridge: further out it would run across the level's text at the top of the screen. */
const LINE_FADE: [number, number] = [0.72, 0.92];
const LINE_HAZE = 0.28;
const PINE_FADE: [number, number] = [0.5, 0.75];

/** One long snowy ridge around the board, with reindeer on its crest and the old cable line behind them. */
export class FrostRidge {
  readonly group = new THREE.Group();
  private center = { value: new THREE.Vector3() };
  private herd = makeHerd(GROUP * GROUPS);
  private dummy = new THREE.Object3D();
  private smoke!: THREE.Points;
  private smokeFrom = new THREE.Vector3();
  private windows!: THREE.PointsMaterial;

  constructor(uniforms: { uHeight: { value: number }; uTime: { value: number }; uHaze: { value: THREE.Color } }) {
    this.herd.uniforms.uCenter = this.center;
    const ridgeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    farFade(ridgeMat, this.center, 'frost-ridge', (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vDrop;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDrop = -position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;\nvarying float vDrop;${AURORA_GLOW}`)
        .replace(
          'float behindBoard',
          `// Sinking into the same dusk haze as the ridges around it, with only the top standing clear.
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 0.08 + 0.3 * smoothstep(1.0, 8.0, vDrop));
          gl_FragColor.rgb += auroraGlow(vWorld.xz - uCenter.xz) * gl_FragColor.b * 0.6;
          // Its slopes thin away a little below the crest, so the ridges you know still fill the view under it.
          gl_FragColor.a *= 1.0 - smoothstep(SLOPE_FADE_FROM, SLOPE_FADE_TO, vDrop);
          ${intoTheSky(0.02, 0.2, 0.76, 0.9, 1.02)}
          float behindBoard`.replace('SLOPE_FADE_FROM', SLOPE_FADE[0].toFixed(1)).replace('SLOPE_FADE_TO', SLOPE_FADE[1].toFixed(1)),
        );
    });
    const ridge = new THREE.Mesh(ridgeGeometry(), ridgeMat);
    ridge.frustumCulled = false;
    // After the cloud, since it blends over it as it thins.
    ridge.renderOrder = -2.4;

    // The old cable line: towers just behind the path, each carrying a slack cable on to the next.
    const towerMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // In a little of the haze, so the line stays in the distance.
    const hazed = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uHaze;')
        .replace('float behindBoard', `gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, ${LINE_HAZE.toFixed(2)});\nfloat behindBoard`);
    };
    farFade(towerMat, this.center, 'frost-towers', hazed, LINE_FADE);
    const towers = new THREE.InstancedMesh(towerGeometry(5), towerMat, TOWERS);
    towers.frustumCulled = false;
    const tops: THREE.Vector3[] = [];
    const place = new THREE.Object3D();
    for (let i = 0; i < TOWERS; i++) {
      const a = (i / TOWERS) * Math.PI * 2 + 0.2;
      const crest = crestPoint(a);
      const radial = Math.hypot(crest.x, crest.z);
      const r = radial + TOWER_BEHIND;
      place.position.set(Math.cos(a) * r, ridgeHeight(a, TOWER_BEHIND) - 0.2, Math.sin(a) * r);
      // The crossarm lies across the ridge, with a wheel over each cable.
      place.rotation.y = -a;
      place.scale.setScalar(TOWER_SIZE);
      place.updateMatrix();
      towers.setMatrixAt(i, place.matrix);
      tops.push(new THREE.Vector3(0, 7 - 0.05, 0).applyMatrix4(place.matrix));
    }
    const cables = tops.map((from, i) => cableGeometry(from, tops[(i + 1) % TOWERS], 1.3, 0.04));
    const cableMat = new THREE.MeshLambertMaterial({ color: 0x4a3a3c });
    farFade(cableMat, this.center, 'frost-cables', hazed, LINE_FADE);
    const cable = new THREE.Mesh(mergeGeometries(cables)!, cableMat);
    cable.frustumCulled = false;

    const pineMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    farFade(pineMat, this.center, 'frost-pines', hazed, PINE_FADE);
    const pines = new THREE.Mesh(groveGeometry(), pineMat);
    pines.frustumCulled = false;

    this.group.add(...this.makeCabin(hazed));

    // A lamp still burns at each tower's top.
    const lamps = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(tops),
      new THREE.PointsMaterial({ color: 0xffb347, map: softDot(), size: 2.1, depthWrite: false }),
    );
    farFade(lamps.material, this.center, 'frost-lamps', () => {}, LINE_FADE);
    lamps.frustumCulled = false;
    this.group.add(lamps);

    this.herd.mesh.renderOrder = 0;
    this.group.add(ridge, pines, towers, cable, this.herd.mesh);
  }

  private makeCabin(hazed: (shader: THREE.WebGLProgramParametersWithUniforms) => void): THREE.Object3D[] {
    const { solid, lit, panes, chimney } = cabinGeometry();
    const crest = crestPoint(CABIN_AT);
    const r = Math.hypot(crest.x, crest.z) + CABIN_BEHIND;
    const stand = new THREE.Object3D();
    stand.position.set(Math.cos(CABIN_AT) * r, ridgeHeight(CABIN_AT, CABIN_BEHIND) - 0.25, Math.sin(CABIN_AT) * r);
    stand.scale.setScalar(CABIN_SIZE);
    stand.updateMatrix();
    const put = (g: THREE.BufferGeometry) => g.applyMatrix4(stand.matrix);
    const logs = new THREE.MeshLambertMaterial({ vertexColors: true });
    farFade(logs, this.center, 'frost-pines', hazed, PINE_FADE);
    const glass = new THREE.MeshBasicMaterial({ vertexColors: true });
    farFade(glass, this.center, 'frost-windows', () => {}, PINE_FADE);
    // The windows' glow, and the light they throw on the snow in front.
    this.windows = new THREE.PointsMaterial({ color: 0xffa044, map: softDot(), size: 3.4, depthWrite: false, blending: THREE.AdditiveBlending });
    farFade(this.windows, this.center, 'frost-window-glow', () => {}, PINE_FADE);
    const glow = new THREE.Points(put(new THREE.BufferGeometry().setFromPoints(panes)), this.windows);
    // Puffs on their way up (`update`), each point's own fourth color channel its strength.
    const puffs = new THREE.BufferGeometry();
    puffs.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3));
    puffs.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PUFFS * 4).fill(1), 4));
    const air = new THREE.PointsMaterial({ color: 0xc9d4f2, map: softDot(), size: 1.7, vertexColors: true, depthWrite: false });
    farFade(air, this.center, 'frost-smoke', () => {}, PINE_FADE);
    this.smoke = new THREE.Points(puffs, air);
    this.smokeFrom.copy(chimney).applyMatrix4(stand.matrix);
    const all = [new THREE.Mesh(put(solid), logs), new THREE.Mesh(put(lit), glass), glow, this.smoke];
    for (const part of all) part.frustumCulled = false;
    return all;
  }

  place(center: THREE.Vector3, viewSize: number): void {
    const scale = viewSize / 14;
    this.center.value.copy(center).setY(0);
    this.group.scale.setScalar(scale);
    this.group.position.y = -CREST_BELOW * scale;
  }

  update(seconds: number): void {
    this.herd.uniforms.uTime.value = seconds;
    this.windows.opacity = 0.7 + 0.05 * Math.sin(seconds * 5.1) + 0.04 * Math.sin(seconds * 8.3);
    const { position, color } = this.smoke.geometry.attributes;
    for (let i = 0; i < PUFFS; i++) {
      const t = (seconds * 0.13 + i / PUFFS) % 1;
      position.setXYZ(i, this.smokeFrom.x + t * t * 1.8, this.smokeFrom.y + 0.2 + t * 3.4, this.smokeFrom.z);
      color.setW(i, 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (1 - t * 0.5));
    }
    position.needsUpdate = color.needsUpdate = true;
    const { dummy, herd } = this;
    for (let g = 0; g < GROUPS; g++) {
      for (let i = 0; i < GROUP; i++) {
        const a = seconds * WALK_TURN + (g * Math.PI * 2) / GROUPS - i * ANIMAL_GAP;
        const here = crestPoint(a);
        const ahead = crestPoint(a + 0.02);
        dummy.position.copy(here);
        dummy.rotation.y = -Math.atan2(ahead.z - here.z, ahead.x - here.x);
        dummy.scale.setScalar(REINDEER_SIZE * SIZES[i]);
        dummy.updateMatrix();
        herd.mesh.setMatrixAt(g * GROUP + i, dummy.matrix);
      }
    }
    herd.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** `?sheet=frost&summit`: a reindeer walking big and at real size, up close on a strip of floor. */
export class ReindeerCloseUp {
  readonly group = new THREE.Group();
  private herd = makeHerd(2);
  private dummy = new THREE.Object3D();

  constructor(private center: THREE.Vector3) {
    // Up close, nothing thins it away.
    this.herd.uniforms.uFar.value = 0;
    this.group.add(this.herd.mesh);
  }

  update(seconds: number): void {
    this.herd.uniforms.uTime.value = seconds;
    const { center, dummy, herd } = this;
    // Walking along the floor, wrapping off the ends of it.
    const span = 13;
    dummy.position.set(center.x + ((seconds * 0.85) % span) - span / 2, 0, center.z + 1);
    dummy.scale.setScalar(2);
    dummy.updateMatrix();
    herd.mesh.setMatrixAt(0, dummy.matrix);
    dummy.position.set(center.x + span / 2 - ((seconds * 0.5) % span), 0, center.z - 0.8);
    dummy.rotation.y = Math.PI;
    dummy.scale.setScalar(0.95);
    dummy.updateMatrix();
    dummy.rotation.y = 0;
    herd.mesh.setMatrixAt(1, dummy.matrix);
    herd.mesh.instanceMatrix.needsUpdate = true;
  }
}
