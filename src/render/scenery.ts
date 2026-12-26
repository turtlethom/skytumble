import * as THREE from 'three';

export interface SceneryTiles {
  ice: { x: number; z: number }[];
  pads: { x: number; z: number }[];
  /** Every ground tile that's always there, so not bridges. */
  solid: { x: number; z: number }[];
}

/** A world's surroundings: what's around and below the board. Decoration only, never rules. */
export interface Scenery {
  readonly group: THREE.Group;
  /** Center it on a level. `tiles` lists tiles that scenery plays on or keeps clear of. */
  place(center: THREE.Vector3, viewSize: number, tiles: SceneryTiles): void;
  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void;
  /**
   * After `place`, and again when the window's shape changes: the camera at each of its four resting
   * turns, and the corners of the box it frames (the board), so scenery can settle where it never shows
   * beside the board from any turn, instead of hiding while the view turns.
   */
  frame?(views: THREE.PerspectiveCamera[], board: THREE.Vector3[]): void;
  /**
   * Set by the world: call it as something on screen makes its sound (a world sound marked `cue`), `into` seconds of it
   * already past. False if it couldn't be heard now (no key pressed yet, a menu open): a long one can try again.
   */
  cue?: (sound: string, into?: number) => boolean;
}

/**
 * Shader lines for distant things: up the screen means farther away, so a surface sinks into the
 * haze (`uHaze`), then thins out into the page's sky behind the canvas. Needs `uHeight` and `uHaze`.
 */
export function intoTheSky(hazeNear: number, hazeFar: number, hazeTo = 0.76, fadeFrom = 0.7, fadeTo = 0.9): string {
  return `
  float up = gl_FragCoord.y / uHeight;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, mix(${hazeNear.toFixed(3)}, ${hazeFar.toFixed(3)}, smoothstep(0.0, ${hazeTo.toFixed(3)}, up)));
  gl_FragColor.a *= 1.0 - smoothstep(${fadeFrom.toFixed(3)}, ${fadeTo.toFixed(3)}, up);`;
}

/** A small repeatable random sequence, so a world looks the same on every visit. */
export function seeded(seed: number): () => number {
  let s = seed * 7919;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

/** Soft puffs that wrap at the edges, so the sheet tiles and scrolls without a seam. */
export function cloudTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const rnd = seeded(seed);
  for (let i = 0; i < 42; i++) {
    const [x, y, r, alpha] = [rnd() * size, rnd() * size, 30 + rnd() * 70, 0.12 + rnd() * 0.24];
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const puff = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        puff.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        puff.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = puff;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function softDot(): THREE.CanvasTexture {
  const size = 32;
  const [c, ctx] = canvas(size);
  const dot = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  dot.addColorStop(0, 'rgba(255, 255, 255, 1)');
  dot.addColorStop(0.55, 'rgba(255, 255, 255, 0.85)');
  dot.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = dot;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/** The random values `noise2` runs smoothly between: 256 by 256, repeating. */
export function noiseTable(seed: number): Float32Array {
  const rnd = seeded(seed);
  return Float32Array.from({ length: 256 * 256 }, () => rnd());
}

/** Smooth random values over a plane. */
export function noise2(seed: number): (x: number, y: number) => number {
  const table = noiseTable(seed);
  const at = (x: number, y: number) => table[((y & 255) << 8) | (x & 255)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    // Called hundreds of thousands of times while a world is built, so nothing here makes an array (nor in `fbm`).
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = ease(x - ix);
    const v = ease(y - iy);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
    return top + (bottom - top) * v;
  };
}

export function fbm(n: (x: number, y: number) => number, x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += n(x, y) * amp;
    total += amp;
    amp *= 0.5;
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
  }
  return sum / total;
}
