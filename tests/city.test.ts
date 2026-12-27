import { describe, expect, it } from 'vitest';
import { blockGeometry } from '../src/render/blocks';
import { LANDMARKS, WALL, buildCity } from '../src/render/city';
import { LOWEST_DOOR, gutter, wispGlow } from '../src/render/hollow';
import { raptorFlare, raptorPose } from '../src/render/raptor';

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

  it('fades wisps in and out at the doors, and flies the hunter without a jerk', () => {
    expect([wispGlow(0), wispGlow(0.5), wispGlow(1)]).toEqual([0, 1, 0]);
    const frames = 4.5 * 60;
    for (let i = 1; i <= frames; i++) {
      const [a, b] = [raptorPose((i - 1) / frames), raptorPose(i / frames)];
      expect(Math.abs(a.lift - b.lift)).toBeLessThan(0.1);
      expect(Math.abs(a.tuck - b.tuck)).toBeLessThan(0.05);
    }
  });

  it('keeps the hunter dark for most of its way, with one good flare in it', () => {
    for (const at of [0.28, 0.36, 0.44, 0.5]) {
      const light = Array.from({ length: 200 }, (_, i) => raptorFlare(i / 199, at));
      expect(Math.max(...light)).toBeGreaterThan(0.9);
      expect(Math.min(...light)).toBeGreaterThanOrEqual(0);
      expect(light.filter((l) => l < 0.05).length).toBeGreaterThan(100);
      expect([light[0], light[199]]).toEqual([0, 0]);
    }
  });

  it('gives a split cube and a tall block limestone sides of their own', () => {
    expect(new Set([1, 2, 3].map((n) => blockGeometry('limestone', n))).size).toBe(3);
  });
});
