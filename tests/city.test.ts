import { describe, expect, it } from 'vitest';
import { blockGeometry } from '../src/render/blocks';
import { LANDMARKS, WALL, buildCity } from '../src/render/city';
import { LOWEST_DOOR, gutter, wispGlow } from '../src/render/hollow';
import { owlWings } from '../src/render/owl';

describe("The Hollow Deep's drowned city", () => {
  const { geometry, doors } = buildCity();

  it('stays on its four walls, below the board and clear of the middle', () => {
    const at = geometry.attributes.position;
    let nearest = Infinity;
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      expect(Number.isFinite(x + y + z)).toBe(true);
      nearest = Math.min(nearest, Math.max(Math.abs(x), Math.abs(z)));
      if (y > 12) throw new Error(`too high: ${y}`);
    }
    expect(nearest).toBeGreaterThan(WALL * 0.45);
    // Light enough for a laptop.
    expect(at.count / 3).toBeLessThan(100_000);
  });

  it('gives every wall a landmark, and doors for its wisps to go between', () => {
    expect(LANDMARKS).toHaveLength(4);
    LANDMARKS.forEach((_, side) => {
      expect(doors.filter((d) => d.side === side && d.v > LOWEST_DOOR).length, `wall ${side}`).toBeGreaterThan(5);
    });
  });

  it('keeps every wisp guttering: nearly out now and then, flaring at times, never negative', () => {
    for (let wisp = 0; wisp < 12; wisp++) {
      const light = Array.from({ length: 60 * 60 }, (_, i) => gutter(i / 60, wisp));
      expect(Math.min(...light)).toBeGreaterThan(0);
      expect(Math.min(...light)).toBeLessThan(0.15);
      expect(Math.max(...light)).toBeGreaterThan(1.2);
    }
  });

  it('fades wisps in and out at the doors, and flies the owl without a jerk', () => {
    expect([wispGlow(0), wispGlow(0.5), wispGlow(1)]).toEqual([0, 1, 0]);
    for (let i = 1; i < 60 * 14; i++) expect(Math.abs(owlWings(i / 60) - owlWings((i - 1) / 60))).toBeLessThan(0.1);
  });

  it('gives a split cube and a tall block limestone sides of their own', () => {
    expect(new Set([1, 2, 3].map((n) => blockGeometry('limestone', n))).size).toBe(3);
  });
});
