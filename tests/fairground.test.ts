import { describe, expect, it } from 'vitest';
import { blockGeometry } from '../src/render/blocks';
import { jackAt, runAt } from '../src/render/fairground';

describe("Toybox's brick block", () => {
  /** The part of the picture each side takes, in tiles. */
  const spans = (cubes: number, look: 'bricks' | 'planks', height: number) => {
    const { uv, normal } = blockGeometry(look, cubes).attributes;
    const [side, end] = [[] as number[], [] as number[]];
    for (let i = 0; i < uv.count; i++) (Math.abs(normal.getY(i)) > 0.5 ? end : side).push(uv.getY(i) * height);
    return [side, end].map((v) => [Math.min(...v), Math.max(...v)]);
  };

  it('has a side of its own for a cube, the normal block and the tall one, so none is squashed', () => {
    // An end, then sides of one, two and three cubes, from the top: v runs up.
    const at = { 1: [5, 6], 2: [3, 5], 3: [0, 3] };
    for (const [cubes, [low, high]] of Object.entries(at)) {
      const [side, end] = spans(Number(cubes), 'bricks', 7);
      expect(side[0]).toBeCloseTo(low, 1);
      expect(side[1]).toBeCloseTo(high, 1);
      expect(end[0]).toBeCloseTo(6, 1);
      expect(end[1]).toBeCloseTo(7, 1);
    }
  });

  it('leaves the worlds whose block never changes length as they were', () => {
    expect(spans(2, 'planks', 3).flat().map(Math.round)).toEqual([0, 2, 2, 3]);
    expect(blockGeometry('planks', 3)).toBe(blockGeometry('planks', 2));
  });
});

describe('the toy fair', () => {
  it('rolls its marbles down, never up', () => {
    let last = Infinity;
    for (let t = 0; t <= 1; t += 0.05) {
      const { y } = runAt(t);
      expect(y).toBeLessThan(last);
      last = y;
    }
  });

  it('keeps each jack shut most of the time, and never springs it through the floor of its box', () => {
    const ups = Array.from({ length: 400 }, (_, i) => jackAt(i * 0.21, 3).up);
    expect(ups.filter((up) => up > 0.02).length / ups.length).toBeLessThan(0.35);
    expect(Math.max(...ups)).toBeGreaterThan(0.95);
    expect(Math.min(...ups)).toBeGreaterThanOrEqual(0);
  });
});
