import { fbm, noise2, noiseTable } from './scenery';

/**
 * The pictures on Starfall's home world and moon (render/starfall.ts), painted pixel by pixel when the world is
 * first opened: some 14 million noise samples, which froze the game for half a second or more (2026-12-03).
 * So the noise is worked out a row at a time (`rows`), with the same sums in the same order as `fbm`:
 * tests/globes.test.ts holds the pixels to the ones the user approved.
 */

/** How high the land stands at a spot on the home world is `fbm` of this; above COAST it's land. */
export const LAND = { seed: 11, scale: 7, offset: 4, octaves: 4 };
export const COAST = 0.51;

const smooth = (t: number) => t * t * (3 - 2 * t);
/** THREE.MathUtils.smoothstep. */
const step = (x: number, lo: number, hi: number) => (x <= lo ? 0 : x >= hi ? 1 : smooth((x - lo) / (hi - lo)));

interface Noise {
  seed: number;
  octaves: number;
  /** The noise is read at (x · sx + ox, y · sy + oy) for a pixel at (x, y), both −1 to 1 across the picture. */
  sx: number;
  ox: number;
  sy: number;
  oy: number;
}

/** `fbm` along one row of pixels after another: the returned function fills `out` with row `py`. */
export function rows(size: number, n: Noise): (py: number, out: Float64Array) => void {
  const table = noiseTable(n.seed);
  // Where each column falls in each octave's grid never changes from row to row.
  const cells: Int32Array[] = [];
  const eased: Float64Array[] = [];
  for (let o = 0; o < n.octaves; o++) {
    cells.push(new Int32Array(size));
    eased.push(new Float64Array(size));
  }
  for (let px = 0; px < size; px++) {
    let x = ((px / size) * 2 - 1) * n.sx + n.ox;
    for (let o = 0; o < n.octaves; o++) {
      const ix = Math.floor(x);
      cells[o][px] = ix;
      eased[o][px] = smooth(x - ix);
      x = x * 2.03 + 17;
    }
  }
  return (py, out) => {
    out.fill(0);
    let y = ((py / size) * 2 - 1) * n.sy + n.oy;
    let [amp, total] = [0.5, 0];
    for (let o = 0; o < n.octaves; o++) {
      const iy = Math.floor(y);
      const v = smooth(y - iy);
      const [above, below] = [(iy & 255) << 8, ((iy + 1) & 255) << 8];
      const [cell, ease] = [cells[o], eased[o]];
      // One grid cell's run of pixels at a time: its four corners stay the same along it.
      for (let px = 0; px < size; ) {
        const ix = cell[px];
        const l = ix & 255;
        const r = (ix + 1) & 255;
        const a = table[above | l];
        const da = table[above | r] - a;
        const b = table[below | l];
        const db = table[below | r] - b;
        for (; px < size && cell[px] === ix; px++) {
          const u = ease[px];
          const top = a + da * u;
          out[px] += (top + (b + db * u - top) * v) * amp;
        }
      }
      total += amp;
      amp *= 0.5;
      y = y * 2.03 + 9;
    }
    for (let px = 0; px < size; px++) out[px] /= total;
  };
}

/** A picture-book globe: deep dusky seas with a paler shore, and land in two soft greens. Flat shapes, clean edges. */
export function worldPixels(size: number): Uint8ClampedArray {
  const { seed, scale, offset, octaves } = LAND;
  const land = rows(size, { seed, octaves, sx: scale, ox: offset, sy: scale, oy: offset });
  const tone = rows(size, { seed: 23, octaves: 2, sx: 12, ox: 2, sy: 12, oy: 0 });
  const [deep, shore, low, high] = [[27, 58, 112], [38, 84, 136], [44, 104, 90], [66, 128, 100]];
  const data = new Uint8ClampedArray(size * size * 4);
  const [heights, tones] = [new Float64Array(size), new Float64Array(size)];
  for (let py = 0, i = 0; py < size; py++) {
    land(py, heights);
    tone(py, tones);
    for (let px = 0; px < size; px++, i += 4) {
      const h = heights[px];
      const inshore = step(h, COAST - 0.05, COAST - 0.04);
      const green = step(tones[px], 0.5, 0.53);
      const dry = step(h, COAST - 0.004, COAST + 0.004);
      for (let c = 0; c < 3; c++) {
        const sea = deep[c] + (shore[c] - deep[c]) * inshore;
        const ground = low[c] + (high[c] - low[c]) * green;
        data[i + c] = sea + (ground - sea) * dry;
      }
      data[i + 3] = 255;
    }
  }
  return data;
}

/** The moon's ground, before its craters: muted silver with soft darker seas. */
export function moonPixels(size: number): Uint8ClampedArray {
  const seas = rows(size, { seed: 7, octaves: 4, sx: 2.2, ox: 3, sy: 2.2, oy: 0 });
  const grain = rows(size, { seed: 19, octaves: 2, sx: 26, ox: 0, sy: 26, oy: 0 });
  const [ground, sea] = [[104, 110, 136], [84, 90, 116]];
  const data = new Uint8ClampedArray(size * size * 4);
  const [low, specks] = [new Float64Array(size), new Float64Array(size)];
  for (let py = 0, i = 0; py < size; py++) {
    seas(py, low);
    grain(py, specks);
    for (let px = 0; px < size; px++, i += 4) {
      const t = step(low[px], 0.5, 0.56);
      const speck = (specks[px] - 0.5) * 12;
      for (let c = 0; c < 3; c++) data[i + c] = ground[c] + (sea[c] - ground[c]) * t + speck;
      data[i + 3] = 255;
    }
  }
  return data;
}

/** Soft swirls of pale cloud, clear between. */
export function cloudPixels(size: number): Uint8ClampedArray {
  const cloud = noise2(53);
  const warp = rows(size, { seed: 71, octaves: 2, sx: 5, ox: 0, sy: 5, oy: 0 });
  const data = new Uint8ClampedArray(size * size * 4);
  const bend = new Float64Array(size);
  for (let py = 0, i = 0; py < size; py++) {
    warp(py, bend);
    const y = (py / size) * 2 - 1;
    for (let px = 0; px < size; px++, i += 4) {
      // Warped so the clouds swirl instead of lying in blobs, which puts every pixel at a spot of its own.
      const w = bend[px] * 1.6;
      const c = fbm(cloud, ((px / size) * 2 - 1) * 9 + w, y * 9 - w, 3);
      data[i] = 150;
      data[i + 1] = 170;
      data[i + 2] = 208;
      data[i + 3] = step(c, 0.6, 0.66) * 175;
    }
  }
  return data;
}
