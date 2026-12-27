import { describe, expect, it } from 'vitest';
import { blockGeometry } from '../src/render/blocks';
import { BOLT_LASTS, ERUPT_LASTS, eruption, flicker } from '../src/render/crater';
import { footAt, newWalker, walk } from '../src/render/salamander';
import { seeded } from '../src/render/scenery';
import { DESIGNED_FOR, LANDMARKS, buildVolcano } from '../src/render/volcano';

describe("Cinderfall's waking volcano", () => {
  const { rock, lava, ledges, summit } = buildVolcano();

  it('stays below the board and clear of the middle, light enough for a laptop', () => {
    let corners = 0;
    for (const at of [rock.attributes.position, lava.attributes.position]) {
      corners += at.count;
      let [nearest, highest] = [Infinity, -Infinity];
      for (let i = 0; i < at.count; i++) {
        const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
        if (!Number.isFinite(x + y + z)) throw new Error(`corner ${i} is nowhere`);
        // The camera stands 14.65 out and looks down past the middle: nothing may come between it and the board.
        if (y > -DESIGNED_FOR) nearest = Math.min(nearest, Math.hypot(x, z));
        highest = Math.max(highest, y);
      }
      expect(nearest).toBeGreaterThan(25);
      expect(highest).toBeLessThan(0);
    }
    expect(corners / 3).toBeLessThan(100_000);
  });

  it('has a landmark to every turn, and ledges all round for its salamanders', () => {
    expect(LANDMARKS).toHaveLength(4);
    expect(summit.y).toBeGreaterThan(-24);
    expect(ledges).toHaveLength(8);
    const bearings = ledges.map((l) => Math.atan2(l.at.x, -l.at.z)).sort((a, b) => a - b);
    bearings.forEach((b, i) => {
      const next = i < 7 ? bearings[i + 1] : bearings[0] + 2 * Math.PI;
      expect(next - b).toBeLessThan(1.6);
    });
  });

  it('keeps every salamander on its ledge and out of its pool', () => {
    ledges.forEach((ledge, i) => {
      const rnd = seeded(i + 40);
      const w = newWalker(ledge, 6.6, i + 1);
      let [walked, x, z] = [0, w.x, w.z];
      for (let t = 0; t < 240; t += 1 / 30) {
        walk(w, t, 1 / 30, rnd);
        walked += Math.hypot(w.x - x, w.z - z);
        [x, z] = [w.x, w.z];
        const { x0, x1, z0, z1 } = ledge.walk;
        expect(x >= x0 - 0.31 && x <= x1 + 0.31 && z >= z0 - 0.21 && z <= z1 + 0.21).toBe(true);
        expect(Math.hypot(x - ledge.pool.x, z - ledge.pool.z)).toBeGreaterThan(ledge.pool.r);
      }
      expect(walked).toBeGreaterThan(5);
    });
  });

  it('plants a foot for most of a stride and swings it forward for the rest, without a jump', () => {
    let down = 0;
    for (let k = 0; k < 1; k += 0.01) {
      const [[x, up], [next]] = [footAt(k), footAt(k + 0.01)];
      if (up < 1e-9) down++;
      expect(up).toBeGreaterThanOrEqual(0);
      expect(Math.abs(next - x)).toBeLessThan(0.05);
    }
    expect(down).toBeGreaterThan(50);
  });

  it('erupts and flickers softly: up from nothing, back to nothing, never in jumps', () => {
    for (const [light, lasts] of [[eruption, ERUPT_LASTS], [flicker, BOLT_LASTS]] as const) {
      expect(light(0)).toBe(0);
      expect(light(lasts)).toBe(0);
      let [peak, swings, rising] = [0, 0, true];
      for (let t = 0; t <= lasts; t += lasts / 2000) {
        const [a, b] = [light(t), light(t + lasts / 2000)];
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(1);
        expect(Math.abs(b - a)).toBeLessThan(0.05);
        peak = Math.max(peak, a);
        if (rising && b < a - 1e-6) swings++;
        if (Math.abs(b - a) > 1e-6) rising = b > a;
      }
      expect(peak).toBeGreaterThan(0.8);
      // Three flashes a second is where flicker starts to hurt.
      expect(swings).toBeLessThanOrEqual(3);
    }
    expect(BOLT_LASTS).toBeGreaterThan(0.6);
  });

  it('gives a split cube and a tall block sides of their own', () => {
    expect(new Set([1, 2, 3].map((n) => blockGeometry('molten', n))).size).toBe(3);
  });
});
