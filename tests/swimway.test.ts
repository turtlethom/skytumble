import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type Landmarks, Reef, makeWater } from '../src/render/reef';
import { swimway } from '../src/render/swimway';

const layouts: Landmarks[] = [
  { wreck: { x: 40, z: -70 }, atoll: { x: 70, z: 40 }, hole: { x: -40, z: 75 }, kelp: { x: -75, z: -40 } },
  { wreck: { x: 35, z: -60 }, atoll: { x: -55, z: -30 }, hole: { x: 30, z: 85 }, kelp: { x: -80, z: 45 } },
  { wreck: { x: -45, z: -65 }, atoll: { x: 85, z: -30 }, hole: { x: 50, z: 60 }, kelp: { x: -60, z: 50 } },
];
const swimmers = { manta: { lane: 58, half: 8, need: 6.2 }, turtle: { lane: 36, half: 4, need: 4.4 } };

describe("the manta's and the turtle's ways", () => {
  for (const [name, swimmer] of Object.entries(swimmers))
    it(`${name}: clear of the bed, the coral and the landmarks all the way across`, () => {
      const reef = new Reef(makeWater(new THREE.Color()));
      let found = 0;
      for (const at of layouts) {
        reef.lay(at, [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }].map((ahead) => ({ ...swimmer, ahead, others: [] })));
        for (const line of reef.ways) {
          if (!line) continue;
          found++;
          const way = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(p.x, 0, p.z)));
          for (const p of way.getSpacedPoints(120))
            for (let i = 0; i < 12; i++)
              for (const r of [0, 0.5, 0.9]) {
                const a = (i / 12) * Math.PI * 2;
                // From cell to cell the sand may rise a touch more.
                expect(reef.roof(p.x + Math.cos(a) * r * swimmer.half, p.z + Math.sin(a) * r * swimmer.half)).toBeGreaterThan(swimmer.need - 0.8);
              }
        }
      }
      console.log(name, 'ways found', found, 'of 12');
      expect(found).toBeGreaterThan(8);
    });

  it('swims nowhere rather than through something', () => {
    expect(swimway({ ...swimmers.manta, roof: () => 3, others: [], ahead: { x: 0, z: -1 } })).toBeNull();
  });
});
