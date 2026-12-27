import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MINE_AMBIENCE } from '../src/audio/mine';
import { WRIST, wingBeat } from '../src/render/bats';
import { CAGE, LANDMARKS, LIFT, ROD_LONG, TRACK, TRAIN, TRESTLE, WALL, WATER, WHEEL, buildCage, buildShaft, buildTrain, onWall } from '../src/render/mineshaft';
import { BAT_SIZE, CART_EVERY, CART_FROM, CART_TAKES, WorkingsScenery, batAt, cageAt, pumpAt, trainAt } from '../src/render/workings';

describe("Copperhill Mines' working mine", () => {
  const { geometry, halos, glints, roosts } = buildShaft();
  const at = geometry.attributes.position;
  /** Every standing corner, measured on a wall: along it, up, and out from it. */
  const onSide = (side: number, visit: (u: number, y: number, w: number) => void) => {
    const [o, u] = [onWall(side, [0, 0, 0]), onWall(side, [1, 0, 0])];
    const along = u.sub(o);
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      visit(x * along.x + z * along.z, y, WALL - (x * o.x + z * o.z) / WALL);
    }
  };

  it('stays below the board and clear of the middle, light enough for a laptop', () => {
    let [nearest, highest] = [Infinity, -Infinity];
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      if (!Number.isFinite(x + y + z)) throw new Error(`corner ${i} is nowhere`);
      nearest = Math.min(nearest, Math.max(Math.abs(x), Math.abs(z)));
      highest = Math.max(highest, y);
    }
    expect(nearest).toBeGreaterThan(28);
    expect(highest).toBeLessThan(-5);
    expect(at.count / 3).toBeLessThan(100_000);
  });

  it('has a landmark to every turn, lanterns all round and copper to glint', () => {
    expect(LANDMARKS).toHaveLength(4);
    for (let side = 0; side < 4; side++) {
      const near = halos.filter((h) => onWall(side, [0, 0, 0]).normalize().dot(h.at) > 30 && h.at.y > -48);
      expect(near.length, LANDMARKS[side]).toBeGreaterThanOrEqual(3);
      expect(roosts.some((r) => r.side === side)).toBe(true);
    }
    expect(glints.length).toBeGreaterThan(20);
  });

  it('runs its carts clear of everything, from out of sight to out of sight', () => {
    const box = new THREE.Box3().setFromBufferAttribute(buildTrain().attributes.position as THREE.BufferAttribute);
    const [low, high] = [box.min.y + 0.4, box.max.y];
    const [near, far] = [WALL + box.min.z, WALL + box.max.z];
    onSide(TRESTLE, (u, y, w) => {
      if (Math.abs(u) < WALL - 2 && y > low && y < high && w > near && w < far) throw new Error(`in the carts' way: ${[u, y, w].map((n) => n.toFixed(1))}`);
    });
    expect(low).toBeGreaterThan(TRACK.y);
    expect(CART_FROM - TRAIN.half).toBeGreaterThan(WALL + 12);
    const seen = Array.from({ length: CART_EVERY * 10 }, (_, i) => trainAt(i / 10));
    expect(seen.filter((u) => u !== null).length / 10).toBeCloseTo(CART_TAKES, 0);
  });

  it('rides the lift and turns the wheel without touching anything', () => {
    const box = new THREE.Box3().setFromBufferAttribute(buildCage().attributes.position as THREE.BufferAttribute);
    const half = CAGE.wide / 2;
    onSide(LIFT, (u, y, w) => {
      if (Math.abs(u - CAGE.u) < half && y > CAGE.low - 0.6 && y < CAGE.landing + box.max.y && w > WALL + box.min.z + 0.1 && w < WALL + box.max.z) throw new Error(`in the lift's way: ${[u, y, w].map((n) => n.toFixed(1))}`);
    });
    onSide(WATER, (u, y, w) => {
      if (Math.hypot(u - WHEEL.u, y - WHEEL.y) < WHEEL.r + 0.2 && Math.abs(w - WHEEL.w) < WHEEL.wide / 2 + 0.2) throw new Error(`in the wheel: ${[u, y, w].map((n) => n.toFixed(1))}`);
    });
    for (let t = 0; t < 200; t += 0.1) {
      expect(cageAt(t)).toBeLessThanOrEqual(CAGE.landing);
      expect(cageAt(t)).toBeGreaterThanOrEqual(CAGE.low);
      expect(Math.abs(cageAt(t + 0.1) - cageAt(t))).toBeLessThan(0.7);
    }
  });

  it("keeps the pump's rod one length all the way round", () => {
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const { pin, top, lean } = pumpAt(a);
      expect(Math.hypot(top[0] - pin[0], top[1] - pin[1])).toBeCloseTo(ROD_LONG, 3);
      expect(Math.abs(lean)).toBeLessThan(0.8);
    }
  });

  it('flies its bats inside the lift and the trestle, wings and all, and beats them smoothly', () => {
    const wing = (0.2 + WRIST + 1.35) * BAT_SIZE;
    const inside = CAGE.w + CAGE.deep / 2 + 0.7;
    for (let i = 0; i < 5; i++)
      for (let t = 0; t < 120; t += 0.25) {
        const p = batAt(i, t);
        expect(Math.hypot(p.x, p.z) + wing).toBeLessThan(WALL - inside + 0.4);
        expect(p.y).toBeLessThan(-12);
      }
    for (let t = 0; t < 12; t += 1 / 60) expect(Math.abs(wingBeat(t + 1 / 60).lift - wingBeat(t).lift)).toBeLessThan(0.25);
  });

  it('is heard once for each train and each trip of the lift, and never by chance', () => {
    for (const id of ['cart', 'lift']) expect(MINE_AMBIENCE.find((d) => d.id === id)?.cue).toBe(true);
    const mine = new WorkingsScenery();
    const heard: { sound: string; at: number }[] = [];
    let now = 0;
    mine.cue = (sound) => !!heard.push({ sound, at: now });
    for (; now < 130; now += 0.1) mine.update(now, 0.1, 800);
    expect(heard.filter((h) => h.sound === 'cart').map((h) => Math.round(h.at))).toEqual([8, 34, 60, 86, 112]);
    expect(heard.filter((h) => h.sound === 'lift')).toHaveLength(2);
  });
});
