import { describe, expect, it } from 'vitest';
import { NEAR, openGrass, rabbitSpots } from '../src/render/grove';
import { EYES, peek, rabbitAt, rabbitRound } from '../src/render/secret';

describe("First Glade's shy animals", () => {
  it('squirrels show their eyes, come out, hide again, and never jump', () => {
    expect(peek(0)).toBe(0);
    expect(peek(2)).toBe(EYES);
    expect(peek(7)).toBe(1);
    expect(peek(12)).toBe(0);
    for (let t = 0; t < 17; t += 1 / 60) expect(Math.abs(peek(t + 1 / 60) - peek(t))).toBeLessThan(0.1);
  });

  it('rabbits have a round on each side of every near hill, and keep to open grass without skipping', () => {
    for (const g of NEAR) {
      for (const side of [-1, 1]) {
        const spots = rabbitSpots(g, side);
        expect(spots.length, `hill at ${g.x},${g.z} side ${side}`).toBeGreaterThan(2);
        const round = rabbitRound({ spots, ground: () => 0, size: 1.7 });
        let last = rabbitAt(round, 0);
        let off = 0;
        let skips = 0;
        for (let t = 0; t < round.seconds * 1.1; t += 1 / 30) {
          const now = rabbitAt(round, t);
          if (!openGrass(g, now.x, now.z)) off++;
          if (Math.hypot(now.x - last.x, now.z - last.z) > 0.2) skips++;
          last = now;
        }
        // A sliver between two checked points may brush a bush's edge.
        expect(off).toBeLessThan(5);
        expect(skips).toBe(0);
      }
    }
  });
});
