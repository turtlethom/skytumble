import * as THREE from 'three';
import { BANDS, CRUST } from './geode';
import { Facets, Paint } from './facets';
import { seeded } from './scenery';

/**
 * Amethyst Spires' geode islands (2026-12-27; the user: "the island should look more like a geode island"): a huge
 * geode broken open like a bowl. Knobbly crust outside, bands of agate round the rim, amethyst points lining the wall,
 * and inside a shore of violet sand round a pool of glowing water. A spring runs down crystal ledges at the back into
 * the pool, which spills through a break in the rim and falls away into the haze. The armadillo (armadillo.ts) lives on
 * the shore. About one unit in radius, its rim at y = 0; +z is the way it faces.
 */
const AROUND = 44;
/** The break in the rim, as an angle from +x toward +z. */
export const NOTCH = 0.98;
/** The shore's height, the water's, and where the wall meets the shore. */
export const SHORE = -0.15;
const WATER = -0.172;
const WALL_FOOT = 0.8;
/** The rim's bands of agate, from the crust in to here. */
const RIM_IN = 0.85;
/** How high its crystals stand, how deep it hangs, and how far it reaches, crust and all. */
export const ISLE = { tall: 0.95, depth: 1.05, reach: 1.1 };
/** How far down its fall runs at most, in its own units. */
export const FALL_LONG = 7;

const [TIP, MIDDLE, FOOT] = [0xffbdf0, 0xb45cec, 0x5a2cb4].map((c) => new THREE.Color(c));
const [SAND, SAND_PALE, WET] = [0xc3a2e2, 0xe6d0f2, 0x8a62c8].map((c) => new THREE.Color(c));

const mixed = new THREE.Color();
const turned = (a: number) => Math.atan2(Math.sin(a - NOTCH), Math.cos(a - NOTCH));
const notch = (a: number) => Math.exp(-((turned(a) / 0.24) ** 2));
/** The pool's edge, running out through the break. */
const pool = (a: number) => 0.4 + 0.035 * Math.sin(a * 3 + 0.6) + 0.02 * Math.sin(a * 5) + 0.85 * Math.exp(-((turned(a) / 0.2) ** 2));
const round = (a: number, r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

export function geodeIsleGeometry(seed: number): { geometry: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const f = new Facets();
  const rnd = seeded(seed);
  const way = (i: number) => ((i % AROUND) / AROUND) * Math.PI * 2;
  // The broken rim: jagged, higher at the back, down to the water at the break.
  const jag = Array.from({ length: AROUND }, () => (rnd() - 0.5) * 0.055);
  const rim = (i: number) => {
    const a = way(i);
    const y = 0.02 + 0.1 * Math.max(0, -Math.sin(a)) + 0.03 * Math.sin(a * 4 + seed) + jag[i % AROUND];
    return THREE.MathUtils.lerp(y, WATER - 0.03, Math.min(1, notch(a) * 1.7));
  };
  const lump = Array.from({ length: 8 * AROUND }, () => (rnd() - 0.5) * 0.075);
  const LEVELS: [y: number, r: number][] = [[0, 1], [-0.14, 1.06], [-0.32, 1.0], [-0.5, 0.86], [-0.68, 0.66], [-0.84, 0.42], [-0.95, 0.2], [-1.02, 0.03]];
  const crust = (i: number, l: number) => {
    const a = way(i);
    const [y, r] = LEVELS[l];
    if (!l) return round(a, r + 0.02 * Math.sin(a * 6 + seed), rim(i));
    const knob = 1 + 0.06 * Math.sin(a * 4 + l * 1.7 + seed) + 0.045 * Math.sin(a * 7 - l * 2.3) + lump[l * AROUND + (i % AROUND)];
    // Cut back under the break, so the water falls clear of it.
    return round(a, r * knob * (1 - 0.13 * notch(a)), y + rim(i) * (1 - l / 7) * 0.8 + lump[(l * 5 + i) % lump.length] * 0.6);
  };
  for (let i = 0; i < AROUND; i++)
    for (let l = 0; l + 1 < LEVELS.length; l++) {
      const tone = CRUST[Math.floor(rnd() * CRUST.length)];
      f.tri(crust(i, l), crust(i + 1, l), crust(i + 1, l + 1), () => tone, 0.84 + rnd() * 0.26);
      f.tri(crust(i, l), crust(i + 1, l + 1), crust(i, l + 1), () => tone, 0.84 + rnd() * 0.26);
    }
  // Agate round the broken edge, every band following the last.
  const inward = (share: number) => THREE.MathUtils.lerp(RIM_IN, 1, (share - 0.81) / 0.19);
  const band = (i: number, share: number) => {
    const a = way(i);
    const r = inward(share);
    const ripple = share < 1 && share > 0.82 ? 0.007 * Math.sin(a * 9 + share * 30) : 0;
    return round(a, (r + ripple) * (1 + 0.02 * Math.sin(a * 6 + seed)), rim(i) - (1 - r) * 0.18);
  };
  BANDS.forEach(([share, color], b) => {
    const inner = BANDS[b + 1]?.[0] ?? 0.81;
    if (inner < share) for (let i = 0; i < AROUND; i++) f.quad(band(i, inner), band(i + 1, inner), band(i + 1, share), band(i, share), () => color, 0.97 + rnd() * 0.06);
  });
  // The wall inside, down to the shore, then the sand, wet at the water's edge.
  f.glow = () => 0.12;
  const foot = (i: number) => round(way(i), Math.max(WALL_FOOT, Math.min(pool(way(i)), 0.97)), Math.min(SHORE, rim(i)));
  const sand = (i: number, t: number) => {
    const [a, b] = [foot(i), round(way(i), Math.min(pool(way(i)), 0.97), WATER - 0.004)];
    return a.lerp(b, t).setY(THREE.MathUtils.lerp(a.y, b.y, t ** 2.5) + (t > 0 && t < 1 ? 0.008 * Math.sin(i * 2.3 + t * 9) : 0));
  };
  for (let i = 0; i < AROUND; i++) {
    f.quad(foot(i), foot(i + 1), band(i + 1, 0.81), band(i, 0.81), () => FOOT, 0.9 + rnd() * 0.2);
    const TS = [0, 0.4, 0.8, 1];
    for (let k = 0; k < 3; k++) {
      const color = k === 2 ? WET : mixed.lerpColors(SAND_PALE, SAND, rnd() * 0.8).clone();
      f.quad(sand(i, TS[k + 1]), sand(i + 1, TS[k + 1]), sand(i + 1, TS[k]), sand(i, TS[k]), () => color, 0.95 + rnd() * 0.08);
    }
  }

  // Amethyst: points lining the wall, great ones at the back, sprouts on the sand, and more breaking through the crust.
  const violet = (from: number, to: number): Paint => (_x, y) => {
    const t = THREE.MathUtils.clamp((from - y) / (from - to), 0, 1);
    return t < 0.45 ? mixed.lerpColors(TIP, MIDDLE, t / 0.45) : mixed.lerpColors(MIDDLE, FOOT, (t - 0.45) / 0.55);
  };
  const tips: THREE.Vector3[] = [];
  f.glow = (_x, y) => 0.2 + 0.3 * THREE.MathUtils.clamp(0.4 - y, 0, 1);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2 + (rnd() - 0.5) * 0.05;
    if (Math.abs(turned(a)) < 0.36) continue;
    const back = Math.max(0, -Math.sin(a));
    const row = i % 2;
    const long = (row ? 0.1 : 0.14) + rnd() * 0.06 + back * 0.1;
    f.shaft(round(a, 0.845 - row * 0.03, SHORE - 0.02 + row * 0.05), new THREE.Vector3(-Math.cos(a) * (0.75 - back * 0.4), 0.8, -Math.sin(a) * (0.75 - back * 0.4)).normalize(), long, 0.028 + rnd() * 0.014, violet(SHORE + long * 0.9, SHORE - 0.06), rnd);
  }
  const great = violet(0.8, -0.2);
  for (let i = 0; i < 17; i++) {
    const t = (i + 0.5) / 17;
    const a = Math.PI * (1.08 + 0.88 * t);
    const tall = (0.26 + 0.78 * Math.sin(Math.PI * t) ** 1.6) * (i % 2 ? 0.5 + rnd() * 0.2 : 0.85 + rnd() * 0.25);
    const r = 0.76 - (i % 2) * 0.07 + rnd() * 0.05;
    tips.push(f.shaft(round(a, r, -0.18), new THREE.Vector3(Math.cos(a) * 0.3 + (rnd() - 0.5) * 0.16, 1, Math.sin(a) * 0.16).normalize(), Math.min(tall, 1.02), 0.045 + tall * 0.075, great, rnd));
  }
  for (const [a, r] of [[0.25, 0.66], [0.02, 0.63], [-0.3, 0.62], [1.5, 0.7], [3.3, 0.66], [3.62, 0.6]])
    for (let k = 0; k < 4; k++) f.shaft(round(a + (rnd() - 0.5) * 0.12, r + (rnd() - 0.5) * 0.06, SHORE - 0.02), new THREE.Vector3((rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9).normalize(), 0.07 + rnd() * 0.12, 0.018 + rnd() * 0.012, violet(0.02, -0.17), rnd);
  // Where the crust has cracked, its crystal shows.
  const deep = (c: THREE.Vector3): Paint => (x, y, z) => mixed.lerpColors(FOOT, TIP, THREE.MathUtils.clamp(Math.hypot(x - c.x, y - c.y, z - c.z) * 3.4, 0, 1));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.5;
    const l = 2 + (i % 4);
    const c = round(a, LEVELS[l][1] * 0.92, LEVELS[l][0]);
    const out = new THREE.Vector3(Math.cos(a), -0.55 - l * 0.2, Math.sin(a)).normalize();
    for (let k = 0; k < 5; k++) f.shaft(c, out.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.9)).normalize(), 0.17 + rnd() * 0.16, 0.03 + rnd() * 0.022, deep(c), rnd);
  }
  // The spring's ledges, stepping down to the pool, and boulders on the shore.
  f.glow = null;
  const stone: Paint = (x, y, z) => mixed.lerpColors(CRUST[1], CRUST[2], 0.5 + 0.5 * Math.sin(x * 23 + y * 31 + z * 19));
  // Broad broken slabs, each lying on the one below, with crystal growing at their ends.
  LEDGES.forEach(([x, y, z], k) => {
    const [wide, deep_, foot] = [0.2 + k * 0.05, 0.1, y - (LEDGES[k + 1]?.[1] ?? WATER) + 0.07];
    const N = 9;
    const edge = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      const s = 0.85 + rnd() * 0.3;
      return new THREE.Vector3(x + Math.cos(a) * wide * s, y - 0.012 + (rnd() - 0.5) * 0.02, z - 0.03 + Math.sin(a) * deep_ * s);
    });
    const low = edge.map((p) => new THREE.Vector3(x + (p.x - x) * (1.08 + rnd() * 0.12), y - foot, z - 0.03 + (p.z - z + 0.03) * 1.2));
    edge.forEach((p, i) => {
      const n = (i + 1) % N;
      f.tri(edge[n], p, new THREE.Vector3(x, y - 0.008, z - 0.03), stone, 1.15);
      f.quad(p, edge[n], low[n], low[i], stone, 0.8 + rnd() * 0.25);
    });
  });
  f.glow = () => 0.25;
  LEDGES.forEach(([x, y, z], k) => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.shaft(new THREE.Vector3(x + s * (0.17 + k * 0.05 + i * 0.03), y - 0.1, z + 0.01 + i * 0.02), new THREE.Vector3(s * (0.25 + rnd() * 0.5), 1, (rnd() - 0.3) * 0.5).normalize(), 0.13 + rnd() * 0.09, 0.024 + rnd() * 0.012, violet(y + 0.08, y - 0.12), rnd);
  });
  f.glow = null;
  for (const [a, r, s] of [[0.42, 0.7, 0.06], [1.38, 0.74, 0.05], [3.0, 0.7, 0.055], [3.12, 0.62, 0.03], [-0.12, 0.7, 0.05]]) f.rock(round(a, r, SHORE), s, s * 0.8, rnd, stone);
  // Splinters of it drifting underneath.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.9 + seed;
    f.rock(round(a, 0.5 + rnd() * 0.4, -0.95 - rnd() * 0.25), 0.03 + rnd() * 0.04, 0.03 + rnd() * 0.04, rnd, stone);
  }
  return { geometry: f.geometry(), tips };
}

/** Where the spring's water stands on its way down: its source, and each ledge it drops from. */
const LEDGES: [number, number, number][] = [[-0.05, 0.22, -0.66], [-0.01, 0.07, -0.53], [0.04, -0.06, -0.41]];

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

/** The pool: glowing water, violet at its edge and paler where it's deep, light rippling over it, rings where the spring lands, running faster to the break. */
export function makePool(uniforms: Record<string, { value: number }>): THREE.Mesh {
  const pos: number[] = [0, WATER, 0];
  const edge: number[] = [0];
  const index: number[] = [];
  const [N, RINGS] = [72, 5];
  for (let r = 1; r <= RINGS; r++)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const p = round(a, Math.min(pool(a) + 0.015, 1.0) * (r / RINGS), WATER);
      pos.push(p.x, p.y, p.z);
      edge.push(r / RINGS);
    }
  const at = (r: number, i: number) => (r ? 1 + (r - 1) * N + (i % N) : 0);
  for (let r = 0; r < RINGS; r++) for (let i = 0; i < N; i++) index.push(at(r, i), at(r + 1, i + 1), at(r + 1, i), ...(r ? [at(r, i), at(r, i + 1), at(r + 1, i + 1)] : []));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(index);
  const land = LEDGES[2];
  return new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute float edge; varying float vEdge; varying vec2 vAt;
        void main() { vEdge = edge; vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime; varying float vEdge; varying vec2 vAt;
        ${NOISE}
        void main() {
          vec2 out_ = vec2(${Math.cos(NOTCH).toFixed(4)}, ${Math.sin(NOTCH).toFixed(4)});
          float along = dot(vAt, out_);
          vec2 p = vec2(along, dot(vAt, vec2(-out_.y, out_.x)));
          float haste = smoothstep(0.25, 0.8, along);
          // Two nets of light sliding over each other.
          vec2 q = p * vec2(mix(11.0, 5.0, haste), mix(11.0, 20.0, haste)) - vec2(uTime * mix(0.25, 1.6, haste), 0.0);
          float n = abs(noise(q + noise(q * 0.7 + uTime * 0.2)) - 0.5) + abs(noise(q * 1.6 - uTime * 0.17 + 9.0) - 0.5);
          float net = 1.0 - smoothstep(0.05, 0.3, n);
          float ring = length(vAt - vec2(${land[0].toFixed(3)}, ${(land[2] + 0.12).toFixed(3)}));
          float rings = smoothstep(0.55, 1.0, sin(ring * 62.0 - uTime * 4.0)) * exp(-ring * 7.0);
          vec3 c = mix(vec3(0.86, 0.60, 0.98), vec3(0.50, 0.24, 0.84), smoothstep(0.35, 1.0, vEdge));
          c = mix(c, vec3(1.0, 0.97, 1.0), clamp(net * 0.42 + rings * 0.7, 0.0, 1.0));
          // A bright line where it laps the sand.
          c = mix(c, vec3(1.0, 0.94, 1.0), smoothstep(0.93, 0.97, vEdge + 0.012 * sin(uTime * 1.4 + vAt.x * 14.0)) * (1.0 - haste) * 0.8);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
}

/** The falling water: the spring's drops from ledge to ledge, and the great fall out of the break (`fall` stretches with its room). */
export function makeFalls(uniforms: Record<string, { value: number }>): { spring: THREE.Mesh; fall: THREE.Mesh } {
  type Sheet = { wide: number; long: number; side: number; out: number; spread: number; across?: boolean };
  const sheets = (list: Sheet[], down: number, gone: number, place: (p: THREE.Vector3, n: number) => THREE.Vector3) => {
    const [pos, uv, seed, index] = [[], [], [], []] as number[][];
    const ACROSS = 6;
    list.forEach(({ wide, long, side, out, spread, across }, n) => {
      const base = pos.length / 3;
      for (let d = 0; d <= down; d++)
        for (let c = 0; c <= ACROSS; c++) {
          const t = (d / down) ** 1.6;
          const s = c / ACROSS - 0.5;
          // Over the lip in a curve, then straight down, spreading a little.
          const z = out * (1 - Math.exp(-t * 16)) - Math.abs(s) * wide * 0.25;
          // One runs across the others once it's over the lip, so the water has body from its side too.
          const over = Math.min(1, t * 12);
          const p = across ? new THREE.Vector3(side + s * wide * (1 - over), -t * long, out * (1 - Math.exp(-t * 16)) + s * wide * (1 + t * spread) * over) : new THREE.Vector3(side + s * wide * (1 + t * spread), -t * long, z);
          pos.push(...place(p, n).toArray());
          uv.push(c / ACROSS, t * long);
          seed.push(n);
        }
      for (let d = 0; d < down; d++)
        for (let c = 0; c < ACROSS; c++) {
          const a = base + d * (ACROSS + 1) + c;
          index.push(a, a + ACROSS + 1, a + 1, a + 1, a + ACROSS + 1, a + ACROSS + 2);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('sheet', new THREE.Float32BufferAttribute(seed, 1));
    g.setIndex(index);
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uEnd: { value: 0 }, uBehind: { value: new THREE.Vector3(0, 1, 0) } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          attribute float sheet; varying vec2 vUv; varying float vSheet;
          void main() { vUv = uv; vSheet = sheet; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uEnd; uniform vec3 uBehind; varying vec2 vUv; varying float vSheet;
          ${NOISE}
          void main() {
            float down = vUv.y;
            // Faster the further it has fallen, as falling water runs.
            float run = sqrt(down + 0.15) * 3.4 - uTime * 1.5;
            float streaks = noise(vec2(vUv.x * 8.0 + vSheet * 7.0, run)) * 0.55 + noise(vec2(vUv.x * 21.0 + vSheet * 3.0, run * 1.8)) * 0.45;
            float across = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 3.0);
            float left = 1.0 - smoothstep(${(gone * 0.12).toFixed(2)}, ${gone.toFixed(2)}, down) * (1.0 - uEnd);
            // Dim where it passes behind the board (from, to, how much), so what shows through a gap is no laser.
            float part = down / ${FALL_LONG.toFixed(1)};
            left *= 1.0 - uBehind.z * 0.72 * smoothstep(uBehind.x - 0.08, uBehind.x, part) * (1.0 - smoothstep(uBehind.y, uBehind.y + 0.08, part));
            // It breaks into strands as it thins.
            float a = across * left * mix(smoothstep(0.25, 0.7, streaks), 1.0, left * 0.75);
            vec3 c = mix(vec3(0.74, 0.44, 0.96), vec3(0.98, 0.90, 1.0), smoothstep(0.3, 0.8, streaks));
            gl_FragColor = vec4(c, a * 0.94);
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.renderOrder = -1;
    return mesh;
  };
  const spring = sheets(
    LEDGES.map(([, y], k) => ({ wide: 0.17 + k * 0.03, long: y - (LEDGES[k + 1]?.[1] ?? WATER) + 0.01, side: 0, out: 0.12, spread: 0.1 })),
    7,
    9,
    (p, n) => p.add(new THREE.Vector3(...LEDGES[n])),
  );
  const turn = Math.PI / 2 - NOTCH;
  const lip = round(NOTCH, 0.985, WATER);
  const fall = sheets(
    [
      { wide: 0.36, long: FALL_LONG, side: 0, out: 0.2, spread: 0.8 },
      { wide: 0.12, long: FALL_LONG * 0.8, side: -0.13, out: 0.25, spread: 0.9 },
      { wide: 0.1, long: FALL_LONG * 0.7, side: 0.13, out: 0.27, spread: 0.9 },
      { wide: 0.32, long: FALL_LONG, side: 0, out: 0.2, spread: 0.8, across: true },
    ],
    30,
    FALL_LONG * 0.95,
    (p) => p,
  );
  fall.rotation.y = turn;
  fall.position.copy(lip);
  return { spring, fall };
}
