import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/levels';
import { AerieRing, makeStructure } from '../src/render/aerie';
import { HUB, millSails, millTower } from '../src/render/gale';
import { millSpots, pillars, settleMills } from '../src/render/peaks';
import { framed, HUD } from './framed';

it("Windy Peaks' landmark rocks face outward, not inside out", () => {
  for (const kind of ['arch', 'stacks', 'tall', 'stout'] as const) {
    for (const rock of makeStructure(kind, 3).children.slice(0, 2) as THREE.Mesh[]) {
      const at = rock.geometry.getAttribute('position');
      const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      let volume = 0;
      for (let i = 0; i < at.count; i += 3) volume += a.fromBufferAttribute(at, i).dot(b.fromBufferAttribute(at, i + 1).cross(c.fromBufferAttribute(at, i + 2)));
      expect(volume, kind).toBeGreaterThan(0);
    }
  }
});

it("a windmill's sails turn clear of its tower", () => {
  const sails = millSails().getAttribute('position');
  const tower = millTower().getAttribute('position');
  let [back, reach] = [-Infinity, 0];
  for (let i = 0; i < sails.count; i++) {
    back = Math.max(back, HUB.z + sails.getZ(i));
    reach = Math.max(reach, Math.hypot(sails.getX(i), sails.getY(i)));
  }
  // Everything the sails sweep past, but the axle they hang on.
  for (let i = 0; i < tower.count; i++) {
    const out = Math.hypot(tower.getX(i), tower.getY(i) - HUB.y);
    if (out > 0.2 && out < reach + 0.1) expect(tower.getZ(i)).toBeGreaterThan(back + 0.08);
  }
});

describe("Windy Peaks' far windmills", () => {
  const tops = millSpots(pillars());
  const ring = new AerieRing({ uTime: { value: 0 } });
  for (const { id, level } of CHAPTERS.find((c) => c.id === 'wind')!.levels) {
    it(`${id}: keep clear of the board and the landmark's mill, from any turn`, () => {
      const { views, board, center, size } = framed(level, 1600 / 810);
      ring.place(center, size);
      ring.group.position.copy(center);
      const landmarks = views.map((cam) => ring.millBehind(cam));
      const mills = settleMills(tops, views, board, center, HUD, landmarks);
      // The widest boards leave no room in the opening view; the landmark's own mill still shows there.
      if (size < 15.5) expect(mills[0].length, 'in the opening view').toBeGreaterThan(1);
      const slab = new THREE.Box3().setFromPoints(board);
      const ray = new THREE.Raycaster();
      views.forEach((cam, v) => {
        const big = landmarks[v].clone().project(cam);
        for (const mill of mills[v]) {
          const on = (h: number) => mill.clone().add(center).setY(mill.y + h).project(cam);
          expect(Math.hypot(on(3.7).x - big.x, on(3.7).y - big.y)).toBeGreaterThan(0.5);
          for (const at of [0, 3.7, 7.8].map(on)) {
            ray.setFromCamera(new THREE.Vector2(at.x, at.y), cam);
            expect(ray.ray.intersectsBox(slab)).toBe(false);
          }
        }
      });
    });
  }
});
