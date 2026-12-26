import * as THREE from 'three';
import { canvas, seeded } from './scenery';

/**
 * Starfall's planets, in the storybook way: strong shapes, few colors, one lit side. Each surface is painted as a map all the
 * way round, and a shader wraps it onto a globe that slowly turns, under its fixed shade, air and rings. They hang so far
 * off that a flat picture facing the board looks round from every turn.
 */
type Ctx = CanvasRenderingContext2D;
type Rnd = () => number;
const TAU = Math.PI * 2;

export interface PlanetLook {
  /** Its main color, the color of its shaded side, and the glow of its air. */
  base: string;
  shade: string;
  air: string;
  /** Its map, all the way round: 4R wide (it meets itself) and 2R tall, the middle at 0,0. */
  surface: (ctx: Ctx, R: number, rnd: Rnd) => void;
  /** Its rings' colors, inner to outer. */
  ring?: string[];
  /** Seconds for one turn. */
  day: number;
}

/** How far a map stretches sideways at this height, so shapes keep their width near the poles. */
const stretch = (y: number, R: number): number => 1 / Math.max(Math.cos((y / R) * (Math.PI / 2)), 0.35);

/** An uneven closed shape round a spot. */
function blob(ctx: Ctx, R: number, x: number, y: number, r: number, flat: number, rnd: Rnd): void {
  const waves = [2, 3, 5, 7].map((n) => [n, rnd() * TAU, 0.34 / n]);
  const wide = stretch(y, R);
  ctx.beginPath();
  for (let k = 0; k <= 40; k++) {
    const a = (k / 40) * TAU;
    const out = r * waves.reduce((sum, [n, at, size]) => sum + size * Math.sin(n * a + at), 1);
    ctx.lineTo(x + Math.cos(a) * out * wide, y + Math.sin(a) * out * flat);
  }
  ctx.closePath();
}

/** Wavy bands of color round the globe, top to bottom. */
function bands(colors: string[]) {
  return (ctx: Ctx, R: number, rnd: Rnd) => {
    const step = (R * 2) / colors.length;
    colors.forEach((color, i) => {
      const [y, a, b] = [-R + i * step, rnd() * TAU, rnd() * TAU];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-2 * R, R);
      for (let k = 0; k <= 120; k++) {
        const u = (k / 120) * TAU;
        ctx.lineTo((k / 30 - 2) * R, i ? y + R * (0.035 * Math.sin(u * 3 + a) + 0.022 * Math.sin(u * 8 + b)) : -R);
      }
      ctx.lineTo(2 * R, R);
      ctx.fill();
    });
  };
}

function storm(ctx: Ctx, R: number, colors: string[]): void {
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(R * 0.3, R * 0.36, R * (0.24 - i * 0.07), R * (0.12 - i * 0.035), 0, 0, TAU);
    ctx.fill();
  });
}

/** Glowing lines wandering over the disc and forking. */
function veins(ctx: Ctx, R: number, rnd: Rnd, count: number, passes: [string, number][]): void {
  const lines: number[][][] = [];
  const grow = (x: number, y: number, a: number, steps: number) => {
    const line = [[x, y]];
    for (let k = 0; k < steps; k++) {
      a += (rnd() - 0.5) * 1.1;
      line.push([(x += Math.cos(a) * R * 0.13), (y += Math.sin(a) * R * 0.13)]);
      if (steps > 3 && rnd() < 0.3) grow(x, y, a + (rnd() < 0.5 ? 1 : -1), steps - k - 1);
    }
    lines.push(line);
  };
  for (let i = 0; i < count; i++) grow((rnd() * 4 - 2) * R, (rnd() * 2 - 1) * R * 0.7, rnd() * TAU, 8);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [color, width] of passes) {
    ctx.strokeStyle = color;
    ctx.lineWidth = R * width;
    ctx.beginPath();
    for (const line of lines) line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
}

function craters(ctx: Ctx, R: number, rnd: Rnd, color: string, rim: string, count: number): void {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [(rnd() * 4 - 2) * R, (rnd() * 2 - 1) * R * 0.75, R * (0.04 + rnd() ** 2 * 0.13)];
    const wide = stretch(y, R);
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.18 * wide, r * 1.18, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, r * wide, r, 0, 0, TAU);
    ctx.fill();
  }
}

export const PLANETS = {
  /** The giant: coral and cream bands, a storm, wide rings. */
  giant: {
    day: 80, base: '#f3b38a', shade: '#4a1f5e', air: '#ffc9a0', ring: ['#e8a07a', '#ffe0b0', '#f2b8c6', '#b48ad8'],
    surface: (ctx, R, rnd) => {
      bands(['#ffd9ac', '#f6a97c', '#ffe7c4', '#ec8a6e', '#fcc795', '#e0766e', '#f8b98d', '#c9647a'])(ctx, R, rnd);
      storm(ctx, R, ['#ffe7c4', '#e0766e', '#c04f63']);
    },
  },
  /** A cooler giant in violet and blue, with one thin ring. */
  dusk: {
    day: 95, base: '#8f7be0', shade: '#1d1550', air: '#b7a6ff', ring: ['#9fd8f0', '#d9c8ff'],
    surface: bands(['#c9b8ff', '#8f7be0', '#a99af0', '#6a5cc8', '#8fb4ee', '#7266d0', '#5546ac']),
  },
  /** Dark rock split by glowing lava. */
  lava: {
    day: 120, base: '#5a2338', shade: '#220a24', air: '#ff8a4a',
    surface: (ctx, R, rnd) => {
      ctx.fillStyle = '#74303c';
      for (let i = 0; i < 18; i++) {
        blob(ctx, R, (rnd() * 4 - 2) * R, (rnd() * 4 - 2) * R, R * (0.15 + rnd() * 0.22), 0.8, rnd);
        ctx.fill();
      }
      veins(ctx, R, rnd, 13, [['#ff5a2a66', 0.11], ['#ff7a35', 0.05], ['#ffd76a', 0.02]]);
    },
  },
  /** Pale ice with white caps and blue cracks. */
  ice: {
    day: 110, base: '#a8ddf2', shade: '#254a94', air: '#d4f4ff',
    surface: (ctx, R, rnd) => {
      ctx.fillStyle = '#c8ecf8';
      for (let i = 0; i < 13; i++) {
        blob(ctx, R, (rnd() * 4 - 2) * R, (rnd() * 2 - 1) * R * 0.6, R * (0.2 + rnd() * 0.2), 0.45, rnd);
        ctx.fill();
      }
      veins(ctx, R, rnd, 8, [['#6fb4dc', 0.022]]);
      ctx.fillStyle = '#ffffff';
      for (const pole of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-2 * R, pole * R);
        for (let k = 0; k <= 120; k++) {
          const u = (k / 120) * TAU;
          ctx.lineTo((k / 30 - 2) * R, pole * R * (0.62 + 0.05 * Math.sin(u * 5 + pole) + 0.03 * Math.sin(u * 11)));
        }
        ctx.lineTo(2 * R, pole * R);
        ctx.fill();
      }
    },
  },
  /** A green ocean world with islands and cloud. */
  ocean: {
    day: 100, base: '#2fb8a0', shade: '#0d3a66', air: '#a4ffdc',
    surface: (ctx, R, rnd) => {
      const lands = Array.from({ length: 13 }, () => [(rnd() * 4 - 2) * R, (rnd() * 2 - 1) * R * 0.8, R * (0.14 + rnd() * 0.24)]);
      for (const [grown, color] of [[1.25, '#5ad8b4'], [1, '#c8e070'], [0.6, '#8cc255']] as const) {
        const same = seeded(77);
        ctx.fillStyle = color;
        for (const [x, y, r] of lands) {
          blob(ctx, R, x, y, r * grown, 0.75, same);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#ffffffcc';
      for (let i = 0; i < 12; i++) {
        blob(ctx, R, (rnd() * 4 - 2) * R, (rnd() * 2 - 1) * R * 0.8, R * (0.14 + rnd() * 0.16), 0.22, rnd);
        ctx.fill();
      }
    },
  },
  /** A dark world lit by its own glowing lines. */
  glow: {
    day: 130, base: '#2a2768', shade: '#0d0b34', air: '#5ff0ff',
    surface: (ctx, R, rnd) => {
      ctx.fillStyle = '#383488';
      for (let i = 0; i < 12; i++) {
        blob(ctx, R, (rnd() * 4 - 2) * R, (rnd() * 4 - 2) * R, R * (0.2 + rnd() * 0.2), 0.8, rnd);
        ctx.fill();
      }
      veins(ctx, R, rnd, 12, [['#35e0ff40', 0.1], ['#4ff0ff', 0.03], ['#e4ffff', 0.012]]);
    },
  },
  /** A little rosy moon, and a teal one. */
  rose: { day: 70, base: '#f29ab4', shade: '#582060', air: '#ffc4d6', surface: (ctx, R, rnd) => craters(ctx, R, rnd, '#d9708f', '#ffbccd', 26) },
  teal: { day: 60, base: '#7fd8d0', shade: '#1a3f74', air: '#c4fff4', surface: (ctx, R, rnd) => craters(ctx, R, rnd, '#4fb0b4', '#a8f0e4', 24) },
} satisfies Record<string, PlanetLook>;

export type PlanetName = keyof typeof PLANETS;

/** How much of its painting's width a planet's disc takes: a ringed one needs room for the rings. */
export const discShare = (name: PlanetName): number => ('ring' in PLANETS[name] ? 0.46 : 0.74);

/** A planet's map all the way round, drawn three times side by side, so what crosses its edge comes in on the other. */
function paintMap(look: PlanetLook, tall: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = tall * 2;
  c.height = tall;
  const ctx = c.getContext('2d')!;
  const R = tall / 2;
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, c.width, tall);
  for (const lap of [-1, 0, 1]) {
    ctx.save();
    ctx.translate(tall + lap * tall * 2, R);
    look.surface(ctx, R, seeded(seed));
    ctx.restore();
  }
  return c;
}

/** What stays still: behind the globe its glow and the far half of its rings; before it the shade, its air and the near half. */
function paintStill(look: PlanetLook, share: number, size: number, front: boolean): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const R = (size * share) / 2;
  ctx.translate(size / 2, size / 2);
  const rings = () => {
    if (!look.ring) return;
    ctx.save();
    ctx.rotate(-TILT);
    const wide = (R * 0.72) / look.ring.length;
    look.ring.forEach((color, i) => {
      const r = R * 1.32 + wide * (i + 0.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = wide * 0.8;
      ctx.beginPath();
      // The halves overlap a little, so no seam shows at the ends.
      ctx.ellipse(0, 0, r, r * 0.26, 0, front ? -0.04 : Math.PI, front ? Math.PI + 0.04 : TAU);
      ctx.stroke();
    });
    ctx.restore();
  };
  if (!front) {
    const halo = ctx.createRadialGradient(0, 0, R * 0.96, 0, 0, R * 1.33);
    halo.addColorStop(0, `${look.air}70`);
    halo.addColorStop(0.35, `${look.air}28`);
    halo.addColorStop(1, `${look.air}00`);
    ctx.fillStyle = halo;
    ctx.fillRect(-size / 2, -size / 2, size, size);
    rings();
    return c;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.clip();
  // The lit side up and to the left; the shade in two soft steps, as a storybook would paint it.
  for (const [at, strength] of [[0.42, '88'], [0.72, 'b0']] as const) {
    const dusk = ctx.createRadialGradient(-R * at, -R * at, R * 1.18, -R * at, -R * at, R * 1.3);
    dusk.addColorStop(0, `${look.shade}00`);
    dusk.addColorStop(1, `${look.shade}${strength}`);
    ctx.fillStyle = dusk;
    ctx.fillRect(-R, -R, R * 2, R * 2);
  }
  // Its air, bright along the lit edge.
  const rim = ctx.createRadialGradient(R * 0.1, R * 0.1, R * 0.92, R * 0.1, R * 0.1, R * 1.14);
  rim.addColorStop(0, `${look.air}00`);
  rim.addColorStop(1, `${look.air}c0`);
  ctx.fillStyle = rim;
  ctx.fillRect(-R, -R, R * 2, R * 2);
  ctx.restore();
  rings();
  return c;
}

/** Every globe leans this far, rings and all. */
const TILT = 0.3;

/** A planet's material, for a flat square facing the board. `time` is shared, so one update turns them all; `dim` darkens it. */
export function planetMaterial(name: PlanetName, time: { value: number }, dim = 1): THREE.ShaderMaterial {
  const look: PlanetLook = PLANETS[name];
  // Colors go to the screen as painted, so no color space on these.
  const texture = (c: HTMLCanvasElement) => {
    const made = new THREE.CanvasTexture(c);
    // Colors already multiplied by their cover, or the empty parts bleed black into every edge.
    made.premultiplyAlpha = true;
    return made;
  };
  const map = texture(paintMap(look, 512, 7));
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const share = discShare(name);
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uBack: { value: texture(paintStill(look, share, 512, false)) },
      uFront: { value: texture(paintStill(look, share, 512, true)) },
      uTime: time,
      uDay: { value: look.day },
      uShare: { value: share },
      uDim: { value: dim },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uBack;
      uniform sampler2D uFront;
      uniform float uTime;
      uniform float uDay;
      uniform float uShare;
      uniform float uDim;
      varying vec2 vUv;
      // One layer laid over another.
      vec4 over(vec4 top, vec4 under) {
        return top + under * (1.0 - top.a);
      }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0 / uShare;
        float r = length(p);
        float soft = fwidth(r);
        p *= min(1.0, 0.999 / max(r, 0.001));
        float c = cos(${TILT.toFixed(3)});
        float s = sin(${TILT.toFixed(3)});
        vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
        float deep = sqrt(max(1.0 - dot(q, q), 0.0));
        vec2 at = vec2(atan(q.x, deep) / 6.28319 - uTime / uDay, asin(clamp(q.y, -1.0, 1.0)) / 3.14159 + 0.5);
        vec4 globe = vec4(texture2D(uMap, at).rgb, 1.0) * (1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.5, r));
        vec4 all = over(texture2D(uFront, vUv), over(globe, texture2D(uBack, vUv)));
        gl_FragColor = vec4(all.rgb / max(all.a, 0.001) * uDim, all.a);
      }`,
  });
}
