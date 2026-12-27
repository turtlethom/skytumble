import * as THREE from 'three';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';
import { type Box, clearOf, type Outline } from './spires';

/**
 * The floor of Amethyst Spires and the still water lying on it (2026-12-27; the user: the world should "not look so
 * desolate, but remain natural", then the water in the islands' own purple, never through a crystal, and everything down
 * there grounded). Low violet stone, swelling round the feet of the spires so they grow out of it, sinks into the haze
 * with them. Pools lie on it inside pale shores with crystal rooted along them, only where no spire comes up. The geode
 * islands' falls land in two of them, and now and then a ring spreads on the others. The mist stays, and the whales pass over.
 */
export const POOL_Y = -65;
const MOST = 9;
/** Sizes a pool may take, biggest first, and how far out it may lie. */
const SIZES = [18, 15.5, 13, 11, 9.5, 8, 6.5, 5, 4];
const DISTS = [16, 21, 26, 31, 36, 42, 48, 54, 61, 68, 76, 84, 93, 104];
/** The pools a fall lands in. */
const FALL_SIZES = [13, 11, 9.5, 8, 6.5, 5.5];
const PER_POOL = 11;
/** How far the shore reaches past the water, by the pool's size. */
const SHORE = 1.42;
/** Where the ground lies between its swells, and how far out it goes. */
const GROUND_Y = POOL_Y - 0.7;
const GROUND_HALF = 210;
const GROUND_CELLS = 84;

/** Something standing on the floor: its foot, and the room it takes there. */
export interface Foot {
  x: number;
  z: number;
  r: number;
  /** The spire cluster it belongs to, which may give way to a pool; a landmark never does. */
  spire?: number;
}

/** The clusters a pool there would need gone, or null if a landmark stands in it. */
function wet(feet: Foot[], x: number, z: number, r: number): Set<number> | null {
  const hit = new Set<number>();
  for (const f of feet) {
    if (Math.hypot(f.x - x, f.z - z) > f.r + r + 0.6) continue;
    if (f.spire === undefined) return null;
    hit.add(f.spire);
  }
  return hit;
}

/** The clusters that give way to these pools: they aren't drawn on this level. */
export const givingWay = (pools: PoolSpot[], feet: Foot[]): Set<number> => new Set(pools.flatMap((p) => [...(wet(feet, p.x, p.z, p.r) ?? [])]));

/** How far a pool's edge lies from its middle that way, by its size: wandering in and out, never past 1. */
const shoreAt = (a: number, seed: number) => 0.84 + 0.09 * Math.sin(a * 2 + seed) + 0.045 * Math.sin(a * 3 - seed * 2.1) + 0.025 * Math.sin(a * 5 + seed * 3.7);

export interface PoolSpot {
  x: number;
  z: number;
  r: number;
  /** A fall lands in it. */
  fall: boolean;
}

/** Where the pools lie: one under each fall that has room, then up to two more for each turn, each the biggest that shows there clear of the board from every turn, and there of what's in front of it (`over`: the geodes and the buttons), and of everything standing on the floor (`feet`). */
export function settlePools(views: THREE.PerspectiveCamera[], outlines: Outline[], center: THREE.Vector3, scale: number, falls: { x: number; z: number }[], over: Box[][], feet: Foot[]): PoolSpot[] {
  const p = new THREE.Vector3();
  const pools: PoolSpot[] = [];
  const boxAt = (v: number, x: number, z: number, r: number) => {
    p.set(center.x + x * scale, POOL_Y * scale, center.z + z * scale).project(views[v]);
    if (p.z > 1) return null;
    const [cx, cy] = [p.x, p.y];
    const side = new THREE.Vector3().setFromMatrixColumn(views[v].matrixWorld, 0).multiplyScalar(r * scale);
    p.set(center.x + x * scale, POOL_Y * scale, center.z + z * scale).add(side).project(views[v]);
    const wide = Math.abs(p.x - cx);
    return { x0: cx - wide, x1: cx + wide, y0: cy - wide * views[v].aspect * 0.75, y1: cy + wide * views[v].aspect * 0.75 };
  };
  const shows = (b: ReturnType<typeof boxAt>) => !!b && b.x1 > -1 && b.x0 < 1 && b.y1 > -1 && b.y0 < 1;
  const whole = (b: ReturnType<typeof boxAt>) => !!b && b.x0 > -1.05 && b.x1 < 1.05 && b.y0 > -1 && b.y1 < 0.6;
  const offBoard = (x: number, z: number, r: number) => views.every((_, w) => { const b = boxAt(w, x, z, r); return !shows(b) || clearOf(outlines[w], b!); });
  for (const f of falls) {
    // Leaving the other fall room for its own.
    const fits = (k: number) => falls.every((o) => o === f || Math.hypot(o.x - f.x, o.z - f.z) >= (k + 3.2) * SHORE) && (wet(feet, f.x, f.z, k)?.size ?? 9) <= 4 && !pools.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < (q.r + k) * SHORE);
    // Clear of the board if it can be; behind it rather than none, since water has to land somewhere.
    const r = FALL_SIZES.find((k) => fits(k) && offBoard(f.x, f.z, k)) ?? [...FALL_SIZES.slice(2), 4, 3].find(fits);
    if (r) pools.push({ ...f, r, fall: true });
  }
  for (let round = 0; round < 2; round++)
    for (let v = 0; v < views.length && pools.length < MOST; v++) {
      if (pools.filter((q) => whole(boxAt(v, q.x, q.z, q.r))).length > round) continue;
      let best: (PoolSpot & { score: number }) | null = null;
      for (let deg = 0; deg < 360; deg += 10)
        for (const dist of DISTS) {
          const [x, z] = [Math.cos((deg * Math.PI) / 180) * dist, Math.sin((deg * Math.PI) / 180) * dist];
          for (const r of SIZES) {
            const own = boxAt(v, x, z, r);
            if (!own || !whole(own)) continue;
            const wide = own.x1 - own.x0;
            if (best && wide <= best.score) break;
            if (over[v].some((o) => own.x0 < o.x1 && own.x1 > o.x0 && own.y0 < o.y1 && own.y1 > o.y0)) continue;
            if (pools.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + r) * SHORE)) continue;
            // A clear spot first; one spire may give way, two at the most.
            const lost = wet(feet, x, z, r)?.size ?? 9;
            const score = wide * (1 - 0.3 * lost);
            if (lost > 2 || (best && score <= best.score)) continue;
            if (!offBoard(x, z, r)) continue;
            best = { x, z, r, fall: false, score };
            break;
          }
        }
      if (best) pools.push({ x: best.x, z: best.z, r: best.r, fall: false });
    }
  return pools;
}

export class MistPools {
  readonly group = new THREE.Group();
  private water: THREE.Mesh;
  private ground: THREE.Mesh;
  private banks: THREE.InstancedMesh;

  constructor(uniforms: Record<string, { value: number }>, stone: THREE.Material, crystal: THREE.Material) {
    this.water = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial(uniforms));
    // Under both sheets of mist, which drift over it.
    this.water.renderOrder = -5;
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), stone);
    this.banks = new THREE.InstancedMesh(bankGeometry(), crystal, MOST * PER_POOL);
    for (const mesh of [this.ground, this.water, this.banks]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  place(pools: PoolSpot[], feet: Foot[]): void {
    this.water.geometry.dispose();
    this.water.geometry = waterGeometry(pools);
    this.ground.geometry.dispose();
    this.ground.geometry = groundGeometry(pools, feet);
    const [m, q, lean, at, size] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
    const rnd = seeded(83);
    this.banks.count = pools.length * PER_POOL;
    pools.forEach((pool, i) => {
      // Crystal in clumps along the shore, with gaps of open bank between them, its roots well down in the stone.
      for (let k = 0; k < PER_POOL; k++) {
        const a = (Math.floor(k / 3) / 4) * Math.PI * 2 + i * 1.3 + (k % 3) * 0.24 + rnd() * 0.1;
        const s = (0.5 + rnd() * 0.75) * (0.55 + pool.r / 24);
        const out = pool.r * shoreAt(a, seedOf(pool)) + 1.3 * s + 0.5 + rnd() * 0.12 * pool.r;
        m.compose(at.set(pool.x + Math.cos(a) * out, POOL_Y - 0.25, pool.z + Math.sin(a) * out), q.setFromEuler(lean.set(0, rnd() * 6.28, 0)), size.set(s, s * (0.8 + rnd() * 0.5), s));
        this.banks.setMatrixAt(i * PER_POOL + k, m);
      }
    });
    this.banks.instanceMatrix.needsUpdate = true;
  }
}

const seedOf = (p: PoolSpot) => p.x * 0.37 + p.z * 0.61;

/** Every pool's water in one mesh: rings from the middle (0) to the shore (1). */
function waterGeometry(pools: PoolSpot[]): THREE.BufferGeometry {
  const [N, RINGS] = [48, 4];
  const [pos, edge, mid, kind, index] = [[], [], [], [], []] as number[][];
  for (const p of pools) {
    const base = edge.length;
    const add = (x: number, z: number, e: number) => {
      pos.push(p.x + x, POOL_Y, p.z + z);
      edge.push(e);
      mid.push(x / p.r, z / p.r);
      kind.push(seedOf(p), p.fall ? 1 : 0);
    };
    add(0, 0, 0);
    for (let r = 1; r <= RINGS; r++)
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        // A little under the shore, so the stone draws its edge.
        const out = (shoreAt(a, seedOf(p)) * p.r + (r === RINGS ? 0.3 : 0)) * (r / RINGS);
        add(Math.cos(a) * out, Math.sin(a) * out, r / RINGS);
      }
    const at = (r: number, i: number) => base + (r ? 1 + (r - 1) * N + (i % N) : 0);
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < N; i++) index.push(at(r, i), at(r + 1, i + 1), at(r + 1, i), ...(r ? [at(r, i), at(r, i + 1), at(r + 1, i + 1)] : []));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 2));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 2));
  g.setIndex(index);
  return g;
}

/** The floor in flat facets, swelling round everything that stands on it and lying low by the water, and the pools' shores. */
function groundGeometry(pools: PoolSpot[], feet: Foot[]): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(29);
  const N = GROUND_CELLS;
  const step = (GROUND_HALF * 2) / N;
  const high = new Float32Array((N + 1) * (N + 1));
  const [xs, zs] = [new Float32Array(high.length), new Float32Array(high.length)];
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const k = i * (N + 1) + j;
      const x = (xs[k] = -GROUND_HALF + (i + (rnd() - 0.5) * 0.6) * step);
      const z = (zs[k] = -GROUND_HALF + (j + (rnd() - 0.5) * 0.6) * step);
      high[k] = 0.9 + 0.8 * Math.sin(x * 0.07 + z * 0.045) + 0.7 * Math.sin(z * 0.1 - x * 0.03 + 2) + rnd() * 0.9;
      // It falls away far out, into the haze, so no edge shows against the sky.
      high[k] -= 48 * Math.max(0, (Math.hypot(x, z) - 85) / 100) ** 1.6;
    }
  const near = (x: number, z: number, r: number, each: (k: number, d: number) => void) => {
    const [i0, i1, j0, j1] = [x - r, x + r, z - r, z + r].map((v, n) => THREE.MathUtils.clamp(Math.round((v + GROUND_HALF) / step) + (n % 2 ? 1 : -1), 0, N));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * (N + 1) + j; each(k, Math.hypot(xs[k] - x, zs[k] - z)); }
  };
  for (const t of feet) near(t.x, t.z, t.r + 9, (k, d) => { high[k] = Math.max(high[k], 1.2 + 3 * (1 - THREE.MathUtils.smoothstep(d, t.r * 0.6, t.r + 9))); });
  // Down to the water's level, and under it where the shore's own stone lies.
  for (const p of pools) near(p.x, p.z, p.r * 2 + 8, (k, d) => { high[k] = Math.min(high[k] * THREE.MathUtils.smoothstep(d, p.r * SHORE, p.r * 2 + 8), high[k]) - (d < p.r * SHORE + 1 ? 0.5 : 0); });

  const mixed = new THREE.Color();
  const [low, top, sand, wet] = [0x9a74bc, 0xcfa2d4, 0xd6a8dc, 0x9a70c4].map((c) => new THREE.Color(c));
  const stone: Paint = (_x, y) => mixed.lerpColors(low, top, THREE.MathUtils.clamp((y - GROUND_Y) / 4.5, 0, 1));
  const [a, b, c, d] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const point = (v: THREE.Vector3, i: number, j: number) => { const k = i * (N + 1) + j; return v.set(xs[k], GROUND_Y + high[k], zs[k]); };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      point(a, i, j); point(b, i, j + 1); point(c, i + 1, j + 1); point(d, i + 1, j);
      f.tri(a, b, c, stone, 0.9 + rnd() * 0.2);
      f.tri(a, c, d, stone, 0.9 + rnd() * 0.2);
    }
  // The shores: a wet edge just under the water, a pale lip, then down into the ground.
  const M = 40;
  const beach: Paint = (_x, y) => mixed.lerpColors(wet, sand, THREE.MathUtils.clamp((y - POOL_Y + 0.35) / 0.8, 0, 1));
  for (const p of pools) {
    const wave = Array.from({ length: M }, () => rnd());
    const ring = (n: number, i: number) => {
      const t = ((i % M) / M) * Math.PI * 2;
      const w = wave[i % M];
      const edge = shoreAt(t, seedOf(p)) * p.r;
      const out = [edge - 0.5, edge + 0.7 + w * 0.5, edge + 2 + p.r * 0.1 + w, Math.max(edge + 3.4, p.r * SHORE + 2.5)][n];
      return new THREE.Vector3(p.x + Math.cos(t) * out, POOL_Y + [-0.35, 0.32 + w * 0.2, 0.35 + w * 0.5, -1.9][n], p.z + Math.sin(t) * out);
    };
    for (let n = 0; n < 3; n++) for (let i = 0; i < M; i++) f.quad(ring(n, i), ring(n, i + 1), ring(n + 1, i + 1), ring(n + 1, i), n < 2 ? beach : (x, y, z) => (y > POOL_Y ? beach(x, y, z) : stone(x, y, z)), 0.93 + rnd() * 0.12);
  }
  return f.geometry();
}

/** A clump of crystal standing in its own stones, tallest in the middle, about five high; its feet run on below. */
function bankGeometry(): THREE.BufferGeometry {
  const f = new Facets();
  const rnd = seeded(91);
  const [tip, foot, mixed] = [new THREE.Color(0xffc0f0), new THREE.Color(0x8a4cd8), new THREE.Color()];
  const paint: Paint = (_x, y) => mixed.lerpColors(foot, tip, THREE.MathUtils.clamp(y / 5, 0, 1));
  f.shaft(new THREE.Vector3(0, -2, 0), new THREE.Vector3(0.05, 1, 0).normalize(), 7.4, 0.8, paint, rnd);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd() * 0.6;
    const way = new THREE.Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize();
    f.shaft(new THREE.Vector3(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7).addScaledVector(way, -2), way, 3.9 + rnd() * 1.8, 0.42 + rnd() * 0.2, paint, rnd);
  }
  const rock = new THREE.Color(0xb490cc);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.7;
    f.rock(new THREE.Vector3(Math.cos(a) * 1.35, -0.1, Math.sin(a) * 1.35), 0.6 + rnd() * 0.4, 0.5 + rnd() * 0.35, rnd, () => rock);
  }
  return f.geometry();
}

/** The islands' own water (geodeisle.ts), lying still. */
function waterMaterial(uniforms: Record<string, { value: number }>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float edge; attribute vec2 mid; attribute vec2 kind;
      varying float vEdge; varying vec2 vP; varying vec2 vAt; varying vec2 vKind;
      void main() { vEdge = edge; vP = mid; vAt = position.xz; vKind = kind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uHeight; uniform float uAspect;
      varying float vEdge; varying vec2 vP; varying vec2 vAt; varying vec2 vKind;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float ripple(float d, float age, float reach) {
        // One ring spreading and fading, a fainter one inside it.
        float r = age * reach;
        return (exp(-pow((d - r) * 16.0, 2.0)) + 0.5 * exp(-pow((d - r * 0.62) * 18.0, 2.0))) * (1.0 - age) * smoothstep(0.0, 0.08, age);
      }
      void main() {
        vec3 c = mix(vec3(0.74, 0.43, 0.97), vec3(0.47, 0.20, 0.83), smoothstep(0.1, 0.95, vEdge));
        // Two nets of light sliding over each other.
        vec2 q = vAt * 0.5;
        float n = abs(noise(q + noise(q * 0.7 + uTime * 0.2)) - 0.5) + abs(noise(q * 1.6 - uTime * 0.17 + 9.0) - 0.5);
        float net = 1.0 - smoothstep(0.05, 0.3, n);

        // Where a fall lands: rings one after another, and a pale churn. Elsewhere one now and then, each time in a new place.
        float d = length(vP);
        float rings;
        if (vKind.y > 0.5) {
          rings = ripple(d, fract(uTime * 0.28), 0.8) + ripple(d, fract(uTime * 0.28 + 0.33), 0.8) + ripple(d, fract(uTime * 0.28 + 0.66), 0.8);
          rings += (1.0 - smoothstep(0.02, 0.16, d + 0.05 * noise(vP * 14.0 + uTime))) * 0.6;
        } else {
          float beat = uTime * 0.11 + vKind.x;
          vec2 where_ = (vec2(hash(vec2(floor(beat), vKind.x)), hash(vec2(vKind.x, floor(beat)))) - 0.5) * 0.8;
          rings = ripple(length(vP - where_), clamp(fract(beat) * 2.2, 0.0, 1.0), 0.45);
        }
        c = mix(c, vec3(1.0, 0.97, 1.0), clamp(net * 0.26 + rings * 0.7, 0.0, 1.0));
        // A bright line where it laps the shore.
        c = mix(c, vec3(1.0, 0.94, 1.0), smoothstep(0.92, 0.97, vEdge + 0.012 * sin(uTime * 1.4 + vAt.x)) * 0.7);

        // The mist opens and closes over it.
        float open = mix(0.8, 1.0, smoothstep(0.25, 0.6, noise(vAt * 0.07 + vec2(uTime * 0.03, vKind.x))));
        vec2 at = vec2(gl_FragCoord.x / (uHeight * uAspect) - 0.5, gl_FragCoord.y / uHeight - 0.5) * 2.0;
        float calm = mix(0.65, 1.0, smoothstep(0.35, 0.85, length(at))) * (1.0 - 0.5 * smoothstep(0.2, 1.0, at.y));
        gl_FragColor = vec4(c, open * calm);
        #include <colorspace_fragment>
      }`,
  });
}
