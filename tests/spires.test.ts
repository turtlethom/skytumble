import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The project has no Node types; Vitest hands stylesheets over empty, so read it from disk.
import { readFileSync } from 'node:fs';
import { CHAPTERS } from '../src/levels';
import { whaleRing } from '../src/render/spirelife';
import { SKY, outlineOf, settleGeodes } from '../src/render/spires';
import { Level, Tile } from '../src/game/types';

const [CAM_MIN, FIT_X, FIT_Y] = [18, 0.86, 0.72];
/** The buttons and score, roughly, at 1600 by 900. */
const HUD = [{ x0: -0.98, x1: -0.74, y0: 0.73, y1: 0.98 }, { x0: 0.7, x1: 0.98, y0: 0.8, y1: 0.98 }, { x0: -0.98, x1: 0.02, y0: -0.98, y1: -0.86 }, { x0: 0.58, x1: 0.98, y0: -0.98, y1: -0.86 }];

/** The camera's four resting turns on a level, as world.ts fits them. */
function framed(level: Level, aspect: number) {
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
    let [lo, hi] = [CAM_MIN, 400];
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      place(mid);
      if (board.every((b) => { const p = b.clone().project(cam); return Math.abs(p.x) <= FIT_X && Math.abs(p.y) <= FIT_Y; })) hi = mid;
      else lo = mid;
    }
    place(hi);
    return cam;
  });
  return { views, board, center, scale: Math.min(30, Math.max(8, x1 - x0, z1 - z0)) / 10 };
}

describe('Amethyst Spires\' surroundings', () => {
  it('sink into the same sky the page draws', () => {
    const css: string = readFileSync('src/style.css', 'utf8');
    const stops = SKY.map(([at, color]) => `${color} ${Math.round(at * 100)}%`).join(', ');
    expect(css).toContain(`linear-gradient(180deg, ${stops})`);
  });

  const levels = CHAPTERS.find((c) => c.id === 'crystal')!.levels;
  it('float a geode in the opening view of every level', () => {
    for (const l of levels) {
      const { views, board, center, scale } = framed(l.level, 1600 / 900);
      const spots = settleGeodes(views, board, center, scale, 8, HUD);
      // Turn 0's are the first and fifth.
      expect(spots[0] ?? spots[4], l.id).toBeTruthy();
    }
  });

  it('give the whales a way round every board, clear of it from every turn', () => {
    for (const l of levels) {
      const { views, board, center, scale } = framed(l.level, 1600 / 900);
      const ring = whaleRing(views, views.map((v) => outlineOf(v, board.filter((c) => c.y <= 0))), center, scale);
      expect(ring, l.id).not.toBeNull();
    }
  });
});
