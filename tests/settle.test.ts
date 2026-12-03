import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { IslandShape, SettleInput, settle } from '../src/render/settle';

/** The four resting turns round a board `w` by `d` tiles, framed roughly as the game does. */
function scene(w: number, d: number): SettleInput {
  const board: THREE.Vector3[] = [];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) for (const y of [-0.6, 2]) board.push(new THREE.Vector3(x, y, z));
  const views = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2;
    const cam = new THREE.PerspectiveCamera(40, 1920 / 970, 0.1, 1500);
    const dir = new THREE.Vector3(Math.sin(a), 1.1, Math.cos(a)).normalize();
    cam.position.copy(dir.multiplyScalar(Math.max(w, d) * 2));
    cam.lookAt(0, -0.5, 0);
    cam.updateMatrixWorld();
    return cam;
  });
  const islands: IslandShape[] = [8, 7, 9, 6, 8, 7, 9, 6].map((radius, i) => ({ radius, depth: radius * 1.4, fallAngle: i * 0.8, fallAt: radius * 0.95 }));
  return { views, board, center: new THREE.Vector3(), scale: THREE.MathUtils.clamp(Math.max(w, d), 8, 30) / 10, seaY: -60, islands, routes: [11, 11, 11, 9, 9, 8, 8, 4, 4], hud: [] };
}

describe("Coral Cay's surroundings", () => {
  for (const [w, d] of [[13, 8], [8, 8], [24, 10]]) {
    it(`keep every island's top and every route off a ${w}x${d} board from all four turns`, () => {
      const input = scene(w, d);
      const { islands, routes } = settle(input);
      expect(islands.some(Boolean)).toBe(true);
      expect(routes.some(Boolean)).toBe(true);
      const screen = (cam: THREE.Camera, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(input.scale).project(cam);
      const loops = [
        ...islands.flatMap((s, i) => (s ? [{ x: s.x, y: s.top, z: s.z, r: input.islands[i].radius * s.k }] : [])),
        ...routes.flatMap((s, i) => (s ? [{ x: s.x, y: input.seaY, z: s.z, r: input.routes[i] }] : [])),
      ];
      for (const cam of input.views) {
        const on = input.board.map((c) => c.clone().project(cam));
        const [x0, x1] = [Math.min(...on.map((p) => p.x)), Math.max(...on.map((p) => p.x))];
        const [y0, y1] = [Math.min(...on.map((p) => p.y)), Math.max(...on.map((p) => p.y))];
        for (const l of loops) {
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            const p = screen(cam, l.x + Math.cos(a) * l.r, l.y, l.z + Math.sin(a) * l.r);
            if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
            expect(p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1).toBe(true);
          }
        }
      }
    });
  }

  it('settle fast enough to run on every level load', () => {
    const input = scene(13, 8);
    settle(input);
    // The best of three, so a busy machine doesn't fail it. The version that froze the game took over half a second.
    const best = Math.min(...[0, 1, 2].map(() => {
      const t = performance.now();
      settle(input);
      return performance.now() - t;
    }));
    expect(best).toBeLessThan(250);
  });
});
