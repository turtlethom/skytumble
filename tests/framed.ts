import * as THREE from 'three';
import { Level, Tile } from '../src/game/types';

/** The page's own text, on the screen, about where world.ts finds it. */
export const HUD = [{ x0: -0.98, x1: -0.74, y0: 0.73, y1: 0.98 }, { x0: 0.7, x1: 0.98, y0: 0.8, y1: 0.98 }, { x0: -0.98, x1: 0.02, y0: -0.98, y1: -0.86 }, { x0: 0.58, x1: 0.98, y0: -0.98, y1: -0.86 }];

/** The camera's four resting turns on a level, as world.ts fits them. */
export function framed(level: Level, aspect: number) {
  const at = level.tiles.flatMap((t, i) => (t === Tile.Empty ? [] : [[i % level.width, Math.floor(i / level.width)]]));
  const [xs, zs] = [at.map(([x]) => x), at.map(([, z]) => z)];
  const [x0, x1, z0, z1] = [Math.min(...xs) - 0.5, Math.max(...xs) + 0.5, Math.min(...zs) - 0.5, Math.max(...zs) + 0.5];
  const center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const board = [x0, x1].flatMap((x) => [z0, z1].flatMap((z) => [-0.6, 2].map((y) => new THREE.Vector3(x, y, z))));
  const views = [0, 1, 2, 3].map((i) => {
    const cam = new THREE.PerspectiveCamera(38, aspect, 0.1, 500);
    const dir = new THREE.Vector3(Math.sin((i * Math.PI) / 2), 1.12, Math.cos((i * Math.PI) / 2)).normalize();
    const look = center.clone().setY(-0.5);
    const place = (dist: number) => {
      cam.position.copy(look).addScaledVector(dir, dist);
      cam.lookAt(look);
      cam.updateMatrixWorld();
    };
    let [lo, hi] = [18, 400];
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      place(mid);
      if (board.every((b) => { const p = b.clone().project(cam); return Math.abs(p.x) <= 0.86 && Math.abs(p.y) <= 0.72; })) hi = mid;
      else lo = mid;
    }
    place(hi);
    return cam;
  });
  const size = Math.max(x1 - x0, z1 - z0);
  return { views, board, center, size, scale: Math.min(30, Math.max(8, size)) / 10 };
}
