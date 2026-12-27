import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The project has no Node types; Vitest hands stylesheets over empty, so read it from disk.
import { readFileSync } from 'node:fs';
import { CHAPTERS } from '../src/levels';
import { whaleRing } from '../src/render/spirelife';
import { ARCH_TURN, RING_TURN, placeMarks } from '../src/render/spiremarks';
import { POOL_Y, givingWay, settlePools } from '../src/render/mistpools';
import { GEODE_SHAPES, SKY, SPIRES, coveredBy, fallBehind, fallsOf, footOf, marksFeet, outlineOf, settleGeodes } from '../src/render/spires';
import { Level } from '../src/game/types';
import { HUD, framed } from './framed';

describe('Amethyst Spires\' surroundings', () => {
  it('sink into the same sky the page draws', () => {
    const css: string = readFileSync('src/style.css', 'utf8');
    const stops = SKY.map(([at, color]) => `${color} ${Math.round(at * 100)}%`).join(', ');
    expect(css).toContain(`linear-gradient(180deg, ${stops})`);
  });

  /** The whales' ring and the landmarks on a level. */
  function marksOf(level: Level, aspect = 1600 / 900) {
    const f = framed(level, aspect);
    const ring = whaleRing(f.views, f.views.map((v) => outlineOf(v, f.board.filter((c) => c.y <= 0))), f.center, f.scale)!;
    const { ring: ringOf, ...marks } = placeMarks(f.views, f.center, f.scale, ring);
    return { ...f, ring, ringOf, ...marks };
  }

  const levels = CHAPTERS.find((c) => c.id === 'crystal')!.levels;
  it('float the armadillo\'s island in the opening view of every level, and a whole geode in every other', () => {
    for (const aspect of [1.6, 1600 / 900, 2.1, 2.37]) for (const l of levels) {
      const { views, board, center, scale, balls, ring } = marksOf(l.level, aspect);
      const spots = settleGeodes(views, board, center, scale, GEODE_SHAPES, HUD, balls, ring);
      const seen = views.map((cam) => spots.filter((s, i) => s && Array.from({ length: 12 }, (_, n) => (n / 12) * Math.PI * 2).every((a) => {
        const r = GEODE_SHAPES[i].radius * s.k;
        const p = new THREE.Vector3(s.x + Math.cos(a) * r, s.top, s.z + Math.sin(a) * r).multiplyScalar(scale).add(center).project(cam);
        return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
      })).length);
      expect(spots[0]?.turn, l.id).toBe(0);
      expect(Math.min(...seen), `${l.id} ${seen}`).toBeGreaterThan(0);
    }
  });

  it('lay still water in view of every turn, never under the board or through a crystal', () => {
    for (const aspect of [1.6, 1600 / 900, 2.1, 2.37]) for (const l of levels) {
      const { views, board, center, scale, balls, ring, ringOf, arch } = marksOf(l.level, aspect);
      const low = views.map((v) => outlineOf(v, board.filter((c) => c.y <= 0)));
      const feet = [...SPIRES.flatMap((s) => s.feet), ...marksFeet({ ring: ringOf, arch }, balls)];
      const spots = settleGeodes(views, board, center, scale, GEODE_SHAPES, HUD, balls, ring);
      const pools = settlePools(views, low, center, scale, fallsOf(spots), coveredBy(views, spots, center, scale, HUD), feet);
      // Never through a crystal: a few spires give way, and nothing else stands in one.
      const gone = givingWay(pools, feet);
      expect(gone.size, l.id).toBeLessThan(16);
      const left = feet.filter((f) => f.spire === undefined || !gone.has(f.spire));
      for (const q of pools) expect(Math.min(...left.map((f) => Math.hypot(f.x - q.x, f.z - q.z) - f.r - q.r)), l.id).toBeGreaterThan(0);
      views.forEach((cam, v) => {
        const seen = pools.map((q) => new THREE.Vector3(q.x, POOL_Y, q.z).multiplyScalar(scale).add(center).project(cam)).filter((p) => p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
        expect(seen.length, `${l.id} turn ${v}`).toBeGreaterThan(0);
        // A fall's own may pass behind it, where nowhere better fits; the rest never do.
        for (const q of pools.filter((k) => !k.fall)) {          const p = new THREE.Vector3(q.x, POOL_Y, q.z).multiplyScalar(scale).add(center).project(cam);
          if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) expect(low[v].some(([nx, ny, off]) => nx * p.x + ny * p.y > off), `${l.id} turn ${v}`).toBe(true);
        }
      });
    }
  });

  it('run every fall all the way down into a pool, dim only where it passes behind the board', () => {
    let [dry, falls] = [0, 0];
    for (const aspect of [1.6, 1600 / 900, 2.1, 2.37]) for (const l of levels) {
      const { views, board, center, scale, balls, ring, ringOf, arch } = marksOf(l.level, aspect);
      const low = views.map((v) => outlineOf(v, board.filter((c) => c.y <= 0)));
      const feet = [...SPIRES.flatMap((s) => s.feet), ...marksFeet({ ring: ringOf, arch }, balls)];
      const spots = settleGeodes(views, board, center, scale, GEODE_SHAPES, HUD, balls, ring);
      const pools = settlePools(views, low, center, scale, fallsOf(spots), coveredBy(views, spots, center, scale, HUD), feet);
      spots.slice(0, 2).forEach((s, i) => {
        if (!s) return;
        falls++;
        expect(s.reach, `${l.id} ${aspect}`).toBe(1);
        const foot = footOf(s, i);
        if (!pools.some((p) => p.fall && p.x === foot.x && p.z === foot.z)) dry++;
        // Bright only clear of the board.
        views.forEach((cam, v) => {
          const behind = fallBehind(cam, low[v], foot, s, center, scale);
          for (let part = 0; part <= 1; part += 0.05) {
            if (behind && part >= behind[0] - 0.02 && part <= behind[1] + 0.02) continue;
            const p = new THREE.Vector3(foot.x, s.top + (POOL_Y - s.top) * part, foot.z).multiplyScalar(scale).add(center).project(cam);
            if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) expect(low[v].some(([nx, ny, off]) => nx * p.x + ny * p.y > off), `${l.id} turn ${v}`).toBe(true);
          }
        });
      });
    }
    expect(falls).toBeGreaterThan(150);
    expect(dry).toBe(0);
  });

  it('give the whales a way round every board, clear of it from every turn', () => {
    for (const l of levels) {
      const { views, board, center, scale } = framed(l.level, 1600 / 900);
      const ring = whaleRing(views, views.map((v) => outlineOf(v, board.filter((c) => c.y <= 0))), center, scale);
      expect(ring, l.id).not.toBeNull();
    }
  });

  it('stand a landmark across from the last two turns, on screen, clear of the whales', () => {
    for (const l of levels) {
      const { views, center, scale, ring, arch, ringOf, balls } = marksOf(l.level);
      const seen = (at: THREE.Vector3, turn: number) => at.clone().multiplyScalar(scale).add(center).project(views[turn]);
      for (const [spot, turn] of [[ringOf, RING_TURN], [arch, ARCH_TURN]] as const) {
        const p = seen(spot.at, turn);
        expect(p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95, `${l.id} turn ${turn}`).toBe(true);
      }
      // The whales swim 36 down, about 5 either side of their ring, the calf another 4 out.
      for (const b of balls) {
        if (Math.abs(b.y + 36) > b.r + 5) continue;
        expect(Math.abs(Math.hypot(b.x, b.z) - ring), `${l.id} whales`).toBeGreaterThan(b.r + 3);
      }
    }
  });
});
