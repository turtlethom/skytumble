import { describe, expect, it } from 'vitest';
import { GROVES, NEAR, openGrass, rabbitSpots } from '../src/render/grove';
import { EYES, ROUND, rabbitAt, rabbitRound, squirrelAt } from '../src/render/secret';

describe("First Glade's shy animals", () => {
  it('squirrels show their eyes, run about, dive back in, and never jump from place to place', () => {
    const nook = { stops: [[0, 0], [2.3, 0], [-1, 2], [-1, -2]] as [number, number][], size: 1.8 };
    expect(squirrelAt(nook, 0).out).toBe(0);
    expect(squirrelAt(nook, 1.5).out).toBe(EYES);
    expect(squirrelAt(nook, 4)).toMatchObject({ out: 1, running: false });
    expect(squirrelAt(nook, ROUND - 0.5).out).toBe(0);
    const at = (t: number) => {
      const { from, to, hop, out } = squirrelAt(nook, t);
      return [from[0] + (to[0] - from[0]) * hop, from[1] + (to[1] - from[1]) * hop, out];
    };
    let ran = 0;
    for (let t = 0; t < ROUND; t += 1 / 60) {
      const [a, b] = [at(t), at(t + 1 / 60)];
      const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      expect(step, `at ${t}`).toBeLessThan(0.12);
      expect(Math.abs(b[2] - a[2]), `at ${t}`).toBeLessThan(0.1);
      ran += step;
    }
    expect(ran).toBeGreaterThan(8);
  });

  it('one hill tree in five is pink', () => {
    const trees = GROVES.flatMap((g) => g.trees);
    expect(trees.filter((t) => t[5]).length / trees.length).toBeCloseTo(0.2, 1);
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
