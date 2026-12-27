import { describe, expect, it } from 'vitest';
import { type Landmarks, makeBed } from '../src/render/reef';
import { galleonGeometry } from '../src/render/galleon';

const at: Landmarks = { wreck: { x: 40, z: -70 }, atoll: { x: 70, z: 40 }, hole: { x: -40, z: 75 }, kelp: { x: -75, z: -40 } };

describe("Coral Cay's reef", () => {
  const bed = makeBed(at);
  const round = (spot: { x: number; z: number }, r: number) => Array.from({ length: 48 }, (_, i) => bed(spot.x + Math.cos((i / 48) * 6.2832) * r, spot.z + Math.sin((i / 48) * 6.2832) * r));

  it('stays under water everywhere but the atoll', () => {
    for (let x = -160; x <= 160; x += 4) for (let z = -160; z <= 160; z += 4) if (Math.hypot(x - at.atoll.x, z - at.atoll.z) > 22) expect(bed(x, z).depth).toBeGreaterThan(2);
  });

  it('raises a ring of dry sand round shallows, and sinks a shaft', () => {
    const dry = [11, 12, 13, 14, 15].flatMap((r) => round(at.atoll, r)).filter((b) => b.depth < 0);
    expect(dry.length).toBeGreaterThan(20);
    expect(bed(at.atoll.x, at.atoll.z).depth).toBeGreaterThan(2);
    expect(bed(at.hole.x, at.hole.z).depth).toBeGreaterThan(40);
    for (const b of round(at.hole, 12)) expect(b.depth).toBeLessThan(8);
  });

  it('keeps the wreck and the kelp on open sand, clear of the channels', () => {
    for (const spot of [at.wreck, at.kelp]) for (const r of [0, 5, 9]) for (const b of round(spot, r)) {
      expect(b.coral).toBeLessThan(0.1);
      expect(b.depth).toBeLessThan(18);
    }
  });

  it('builds the galleon whole', () => {
    const p = galleonGeometry().attributes.position;
    expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
    expect(p.count).toBeGreaterThan(3000);
  });
});
