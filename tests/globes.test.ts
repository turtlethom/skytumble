import { describe, expect, it } from 'vitest';
import { cloudPixels, moonPixels, rows, worldPixels } from '../src/render/globes';
import { fbm, noise2 } from '../src/render/scenery';

/** FNV-1a over the bytes. */
function hash(data: Uint8ClampedArray): number {
  let h = 2166136261;
  for (const v of data) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}

describe("Starfall's home world and moon", () => {
  it('work out a row of noise exactly as fbm does a pixel at a time', () => {
    const [size, noise] = [64, noise2(23)];
    const row = rows(size, { seed: 23, octaves: 3, sx: 12, ox: 2, sy: 9, oy: -1 });
    const out = new Float64Array(size);
    for (const py of [0, 17, 63]) {
      row(py, out);
      const y = (py / size) * 2 - 1;
      expect([...out]).toEqual(Array.from({ length: size }, (_, px) => fbm(noise, ((px / size) * 2 - 1) * 12 + 2, y * 9 - 1, 3)));
    }
  });

  // The pixels the old, slow painting made (2026-12-03). If the look changes on purpose, take the new numbers.
  it('look as approved, to the pixel', () => {
    expect(hash(worldPixels(128))).toBe(576525187);
    expect(hash(moonPixels(128))).toBe(4264940862);
    expect(hash(cloudPixels(128))).toBe(2655225515);
  });
});
