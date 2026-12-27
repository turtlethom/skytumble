import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './scenery';

/** What makes Windy Peaks' wind visible: windmills, strings of pennants, kites, and heather petals carried past. */

/** Pennant and kite colors: cloth reds, yellows and creams, none of them a switch's, a pad's or a belt's own. */
const CLOTH = [0xe0564b, 0xf2c14e, 0xfff4de, 0x5a9e93].map((c) => new THREE.Color(c));
const CORD = new THREE.Color(0x7a5a44);
const PETALS = [0xe58fc2, 0xf3b4d8, 0xd070ae, 0xfbd3e8];
const PETAL_COUNT = 34;
/** Radians a second for a mill's sails near the board. */
const SAIL_SPEED = 0.9;

type P3 = [number, number, number];

/** Triangles with a color, and `sway`: how far each corner gives to the wind. */
class Cloth {
  private pos: number[] = [];
  private col: number[] = [];
  private sway: number[] = [];

  tri(a: P3, b: P3, c: P3, color: THREE.Color, [sa, sb, sc]: P3): this {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(color.r, color.g, color.b);
    this.sway.push(sa, sb, sc);
    return this;
  }

  /** A thin cord, crossed so it shows from any side. */
  cord(a: P3, b: P3, width: number, sway: [number, number] = [0, 0]): this {
    for (const [dy, dz] of [[width, 0], [0, width]]) {
      const [a2, b2]: P3[] = [[a[0], a[1] + dy, a[2] + dz], [b[0], b[1] + dy, b[2] + dz]];
      this.tri(a, b, b2, CORD, [sway[0], sway[1], sway[1]]).tri(a, b2, a2, CORD, [sway[0], sway[1], sway[0]]);
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.computeVertexNormals();
    return g;
  }
}

export interface Wind {
  uTime: { value: number };
}

/** Cloth that streams along `wind` (in the mesh's own space) and ripples; a little of the world's haze over it. */
export function clothMaterial(uniforms: Wind, wind: THREE.Vector3, haze: THREE.Color, amount: number): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = { value: wind };
    shader.uniforms.uClothHaze = { value: haze };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uTime;\nuniform vec3 uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ripple = sin(uTime * 6.0 - position.x * 2.3 - position.y * 1.7);
        float gust = 0.75 + 0.25 * sin(uTime * 0.9 + position.x * 0.4);
        transformed += uWind * sway * (gust + 0.22 * ripple);
        transformed.y += sway * (0.35 * gust + 0.2 * ripple);
        transformed.z += sway * 0.3 * ripple;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uClothHaze;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uClothHaze, ${amount.toFixed(3)});`);
  };
  mat.customProgramCacheKey = () => `cloth-${amount}`;
  return mat;
}

/** A sagging cord between two points, hung with pennants. */
export function pennants(from: THREE.Vector3, to: THREE.Vector3, sag: number, size: number): THREE.BufferGeometry {
  const cloth = new Cloth();
  const at = (t: number): P3 => [
    THREE.MathUtils.lerp(from.x, to.x, t),
    THREE.MathUtils.lerp(from.y, to.y, t) - sag * 4 * t * (1 - t),
    THREE.MathUtils.lerp(from.z, to.z, t),
  ];
  const count = Math.max(4, Math.round(from.distanceTo(to) / (size * 1.25)));
  for (let i = 0; i < count; i++) {
    cloth.cord(at(i / count), at((i + 1) / count), 0.045);
    const [a, b] = [at((i + 0.14) / count), at((i + 0.86) / count)];
    const tip: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - size * 1.25, (a[2] + b[2]) / 2];
    cloth.tri(a, b, tip, CLOTH[i % CLOTH.length], [0, 0, size * 0.75]);
  }
  return cloth.build();
}

/** A kite on its cord from the origin: a diamond in four panels, with a tail of bows. */
export function kite(at: THREE.Vector3, size: number, first: number): THREE.BufferGeometry {
  const cloth = new Cloth();
  const { x, y, z } = at;
  const lean = Math.sign(x) || 1;
  const point = (u: number, v: number): P3 => [x + (u + v * 0.35 * lean) * size, y + (v - u * 0.35 * lean) * size, z];
  const [top, left, right, bottom, mid] = [point(0, 1), point(-0.72, 0.25), point(0.72, 0.25), point(0, -1.1), point(0, 0.25)];
  const [a, b] = [CLOTH[first], CLOTH[(first + 1) % CLOTH.length]];
  cloth.tri(top, left, mid, a, [0, 0, 0]).tri(top, mid, right, b, [0, 0, 0]).tri(bottom, mid, left, b, [0, 0, 0]).tri(bottom, right, mid, a, [0, 0, 0]);
  cloth.cord([0, 0, 0], mid, 0.035);
  let last = bottom;
  for (let i = 1; i <= 6; i++) {
    const next: P3 = [bottom[0] - lean * i * 0.1 * size, bottom[1] - i * 0.34 * size, z];
    cloth.cord(last, next, 0.03, [(i - 1) * 0.13 * size, i * 0.13 * size]);
    const w = 0.17 * size;
    const s = i * 0.13 * size;
    cloth.tri(next, [next[0] - w, next[1] + w * 0.7, z], [next[0] - w, next[1] - w * 0.7, z], CLOTH[(first + i) % 4], [s, s, s]);
    cloth.tri(next, [next[0] + w, next[1] - w * 0.7, z], [next[0] + w, next[1] + w * 0.7, z], CLOTH[(first + i) % 4], [s, s, s]);
    last = next;
  }
  return cloth.build();
}

function paint(geom: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const plain = geom.index ? geom.toNonIndexed() : geom;
  plain.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = plain.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return plain;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

/** Where a mill's sails turn, on its front (its -z side): out far enough on their axle to pass the tower's wide foot and its door. */
export const HUB = new THREE.Vector3(0, 2.3, -1.02);

/** A windmill about three units tall: a tapered plaster tower on a stone foot, a red cap, a door and windows, facing -z. */
export function millTower(): THREE.BufferGeometry {
  const cap = new THREE.ConeGeometry(0.62, 0.8, 10).translate(0, 2.95, 0);
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.86, 0.94, 0.4, 10).translate(0, 0.1, 0), 0x9b8372),
    paint(new THREE.CylinderGeometry(0.5, 0.8, 2.4, 10).translate(0, 1.45, 0), 0xfaf1df),
    paint(new THREE.CylinderGeometry(0.62, 0.58, 0.14, 10).translate(0, 2.55, 0), 0x8a4a38),
    paint(cap, 0xc2553f),
    box(0.36, 0.66, 0.1, 0, 0.6, -0.76, 0x7a4a30),
    box(0.22, 0.26, 0.08, 0, 1.5, -0.65, 0x5b4a4a),
    paint(new THREE.CylinderGeometry(0.09, 0.13, 0.7, 8).rotateX(-Math.PI / 2).translate(0, HUB.y, HUB.z + 0.29), 0x6b4630),
  ])!;
}

/** Its four sails round the origin, in the xy plane: a spar each, with a cloth on a lattice. */
export function millSails(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const arm = [
      box(0.08, 1.9, 0.06, 0, 0.95, 0, 0x6b4630),
      box(0.42, 1.3, 0.03, 0.24, 1.18, 0.01, i % 2 ? 0xfff4de : 0xe0665a),
      ...[0.55, 0.98, 1.41, 1.82].map((y) => box(0.46, 0.05, 0.05, 0.24, y, -0.01, 0x6b4630)),
      box(0.05, 1.32, 0.05, 0.45, 1.18, -0.01, 0x6b4630),
    ];
    for (const part of arm) parts.push(part.rotateZ((i * Math.PI) / 2));
  }
  return mergeGeometries(parts)!;
}

export const sailAngle = (seconds: number, i: number) => seconds * SAIL_SPEED * (0.85 + (i % 3) * 0.12) + i * 0.7;

/** Heather petals streaming downwind past the board, tumbling: one mesh, moved entirely on the graphics card. */
export function makePetals(uniforms: Wind & { uSpread: { value: number } }): THREE.InstancedMesh {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.quadraticCurveTo(-0.1, 0.42, 0.5, 0);
  shape.quadraticCurveTo(-0.1, -0.42, -0.5, 0);
  const geom = new THREE.ShapeGeometry(shape, 4);
  const rnd = seeded(61);
  const seeds = new Float32Array(PETAL_COUNT * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  geom.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSpread = uniforms.uSpread;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 seed;\nuniform float uTime;\nuniform float uSpread;\nvarying float vEnds;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float along = fract(seed.x + uTime * (0.055 + 0.04 * seed.w));
        vEnds = smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.92, along);
        float spin = uTime * (1.6 + 2.0 * seed.w) + seed.x * 40.0;
        transformed *= 0.17 + 0.12 * seed.y;
        transformed.yz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * transformed.yz;
        transformed.xy = mat2(cos(spin * 0.6), sin(spin * 0.6), -sin(spin * 0.6), cos(spin * 0.6)) * transformed.xy;
        transformed += vec3((along * 2.0 - 1.0) * uSpread * 1.8, seed.y * 7.0 - 4.5, (seed.z * 2.0 - 1.0) * uSpread * 1.6);
        transformed.y += 0.6 * sin(uTime * 1.1 + seed.x * 30.0);
        transformed.z += 0.5 * sin(uTime * 0.8 + seed.w * 30.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEnds;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vEnds;');
  };
  const petals = new THREE.InstancedMesh(geom, mat, PETAL_COUNT);
  const color = new THREE.Color();
  for (let i = 0; i < PETAL_COUNT; i++) {
    petals.setMatrixAt(i, new THREE.Matrix4());
    petals.setColorAt(i, color.setHex(PETALS[i % PETALS.length]));
  }
  petals.frustumCulled = false;
  return petals;
}
