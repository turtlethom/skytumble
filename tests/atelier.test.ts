import { describe, expect, it } from 'vitest';
import { EASELS, FLOOR_Y, M, WALL, WHEEL, fromWall, furnish } from '../src/render/atelier';
import { blockGeometry } from '../src/render/blocks';
import { stretchAt } from '../src/render/cat';
import { dripAt } from '../src/render/splatter';

const every = (seconds: number) => Array.from({ length: seconds * 60 }, (_, i) => i / 60);

describe("Splatter Studio's atelier", () => {
  const { geometry, footings } = furnish();

  it('keeps everything inside its walls and on its floor', () => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeGreaterThan(FLOOR_Y - 0.5);
    for (const v of [-min.x, max.x, -min.z, max.z]) expect(v).toBeLessThanOrEqual(WALL + 0.01);
    // Far under the board, and light enough for a laptop.
    expect(max.y).toBeLessThan(FLOOR_Y + 3 * M);
    expect(geometry.attributes.position.count / 3).toBeLessThan(80_000);
  });

  it('stands the easels clear of each other and of the furniture', () => {
    const others = footings.slice(0, -EASELS.length);
    EASELS.forEach(([x, z], i) => {
      EASELS.slice(i + 1).forEach(([a, b]) => expect(Math.hypot(a - x, b - z)).toBeGreaterThan(1.8 * M));
      for (const o of others) expect(Math.hypot(o.x - x, o.z - z), `easel ${i}`).toBeGreaterThan(0.5 * M + Math.min(o.w, o.d));
    });
  });

  it('measures places out from each wall into the room', () => {
    const at = fromWall(WHEEL.wall, WHEEL.x, WHEEL.top, WHEEL.z);
    expect([at.x, at.y, at.z].map(Math.round)).toEqual([WALL - WHEEL.z * M, FLOOR_Y + WHEEL.top * M, WHEEL.x * M].map(Math.round));
  });

  it('drips off the scaffold: a drop swells, falls and spreads, over and over', () => {
    let last = dripAt(0);
    let landed = 0;
    for (const t of every(12)) {
      const now = dripAt(t);
      if (last.size && !now.size && last.fallen) landed++;
      // It never climbs back up, and never spreads before it lands.
      if (now.size && last.size && last.fallen) expect(now.fallen).toBeGreaterThan(last.fallen);
      if (now.ring >= 0) expect(now.size).toBe(0);
      last = now;
    }
    expect(landed).toBeGreaterThanOrEqual(3);
  });

  it('gives the cat a long stretch now and then, never with a jump', () => {
    const s = every(90).map(stretchAt);
    expect(Math.max(...s)).toBe(1);
    expect(s.filter((v) => v > 0).length / s.length).toBeLessThan(0.15);
    for (let i = 1; i < s.length; i++) expect(Math.abs(s[i] - s[i - 1])).toBeLessThan(0.03);
  });

  it('gives a split cube a plaster side of its own', () => {
    expect(blockGeometry('plaster', 1)).not.toBe(blockGeometry('plaster', 2));
  });
});
