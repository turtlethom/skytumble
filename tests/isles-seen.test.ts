import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/levels/index';
import { makeIsle } from '../src/render/isles';
import { seeded } from '../src/render/scenery';
import { type Box, settle } from '../src/render/settle';
import { type Level, Tile } from '../src/game/types';

/** The buttons and titles as they stand at a window's size, in pixels, onto the screen from -1 to 1. */
const hud = (w: number, h: number): Box[] =>
  [[20, 190, 22, 100], [w - 240, w - 20, 17, 86], [22, 805, h - 57, h - 15], [w - 325, w - 28, h - 47, h - 24]].map(([a, b, c, d]) => ({ x0: (a / w) * 2 - 1, x1: (b / w) * 2 - 1, y0: 1 - (d / h) * 2, y1: 1 - (c / h) * 2 }));

/** A level's board and the four resting turns of the camera round it, as the game frames them (`fitCamera` in world.ts). */
function framed(level: Level, w: number, h: number) {
  const xs: number[] = [], zs: number[] = [];
  level.tiles.forEach((t: Tile, i: number) => { if (t !== Tile.Empty) { xs.push(i % level.width); zs.push(Math.floor(i / level.width)); } });
  const [x0, x1, z0, z1] = [Math.min(...xs) - 0.5, Math.max(...xs) + 0.5, Math.min(...zs) - 0.5, Math.max(...zs) + 0.5];
  const center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const board: THREE.Vector3[] = [];
  const tall = level.startShape === 3 || level.tiles.some((t: Tile, i: number) => t === Tile.ShapeSwitch && level.groups[i] === 3);
  for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [-0.6, tall ? 3 : 2]) board.push(new THREE.Vector3(x, y, z));
  const views = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2;
    const cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 500);
    const dir = new THREE.Vector3(Math.sin(a), 1.12, Math.cos(a)).normalize();
    const look = new THREE.Vector3(center.x, -0.5, center.z);
    const put = (d: number) => { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); };
    let [lo, hi] = [18, 400];
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      put(mid);
      const ok = board.every((b) => { const p = b.clone().project(cam); return Math.abs(p.x) <= FIT_X && Math.abs(p.y) <= FIT_Y; });
      if (ok) hi = mid; else lo = mid;
    }
    put(hi);
    return cam;
  });
  return { board, center, views, scale: THREE.MathUtils.clamp(Math.max(x1 - x0, z1 - z0, 6), 8, 30) / 10 };
}
const [FIT_X, FIT_Y] = [0.86, 0.72];

const rnd = seeded(31);
const islands = Array.from({ length: 8 }, (_, i) => {
  const radius = 9.5 - i * 0.45 + rnd() * 0.6;
  const depth = radius * (1.25 + rnd() * 0.4);
  const fallAngle = rnd() * Math.PI * 2;
  return { radius, depth, fallAngle, fallAt: makeIsle(radius, 70 + i).lip };
});

describe("Coral Cay's islands", () => {
  for (const [w, h] of [[1920, 970], [1400, 800], [1920, 1080], [1366, 650], [2560, 1080], [2560, 1300]])
    it(`every level shows one from every turn at ${w}x${h}`, () => {
      const out: string[] = [];
      for (const entry of CHAPTERS.filter((c) => c.id === 'cay' || c.id === 'tidelab').flatMap((c) => c.levels)) {
        const { level } = entry;
        const f = framed(level, w, h);
        const found = settle({ ...f, seaY: -60, islands, routes: [11, 11, 11, 9, 9, 8, 8, 4, 4], hud: hud(w, h) }).islands;
        const p = new THREE.Vector3();
        const seen = f.views.map((cam) => found.filter((s, i) => {
          if (!s) return false;
          // Most of its sand on screen.
          let on = 0;
          for (let n = 0; n < 12; n++) {
            const a = (n / 12) * Math.PI * 2, r = islands[i].radius * s.k;
            p.set(s.x + Math.cos(a) * r, s.top, s.z + Math.sin(a) * r).multiplyScalar(f.scale).add(new THREE.Vector3(f.center.x, 0, f.center.z)).project(cam);
            if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) on++;
          }
          return on >= 10;
        }).length);
        out.push(`${entry.id} ${found.filter(Boolean).length} isles, seen ${seen.join('')} k ${found.filter(Boolean).map((s) => s!.k).join(' ')}`);
      }
      const bare = out.filter((l) => /seen \d*0/.test(l));
      expect(bare).toEqual([]);
    });
});
