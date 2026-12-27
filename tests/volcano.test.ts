import * as THREE from 'three';
import { ERUPTION_HEAVES } from '../src/audio/cinder';
import { describe, expect, it, vi } from 'vitest';
import { blockGeometry } from '../src/render/blocks';
import { BOLT_LASTS, CraterScenery, ERUPT_LASTS, eruption, flicker } from '../src/render/crater';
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

  it('hears each eruption once as it bursts, and thunder once after each flash', () => {
    // The sound's booms fall where the light flares.
    for (const [at] of ERUPTION_HEAVES) {
      const near = [-0.3, 0, 0.3].map((d) => eruption(at + d));
      expect(near[1]).toBeGreaterThan(near[0]);
      expect(near[1]).toBeGreaterThan(near[2]);
    }
    // The salamanders' skin is painted on a canvas, which only a browser has.
    const paint: unknown = new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : paint), set: () => true, apply: () => paint });
    vi.stubGlobal('document', { createElement: () => paint });
    const crater = new CraterScenery();
    vi.unstubAllGlobals();
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 20, 20);
    camera.updateMatrixWorld();
    const heard: { sound: string; at: number; into: number }[] = [];
    let now = 0;
    // Nothing can be heard for the first 11 seconds (no key pressed yet).
    crater.cue = (sound, into = 0) => now > 11 && !!heard.push({ sound, at: now, into });
    const flashes: number[] = [];
    let dark = true;
    const bolt = (crater as unknown as { bolt: THREE.Mesh }).bolt;
    for (now = 0; now < 110; now += 1 / 10) {
      crater.update(now, 1 / 10, 800, camera);
      if (bolt.visible && dark && now > 11) flashes.push(now);
      dark = !bolt.visible;
    }
    const booms = heard.filter((h) => h.sound === 'eruption');
    expect(booms.map((h) => Math.round(h.at - h.into))).toEqual([9, 41, 73, 105]);
    expect(booms[0].into).toBeGreaterThan(1.5);
    expect(booms.slice(1).every((h) => h.into < 0.3)).toBe(true);
    const claps = heard.filter((h) => h.sound === 'thunder').map((h) => h.at);
    expect(flashes.length).toBeGreaterThan(6);
    for (const f of flashes) if (f < 107) expect(claps.filter((c) => c > f + 0.9 && c < f + 2.6).length).toBe(1);
    expect(claps.length).toBeLessThanOrEqual(flashes.length + 1);
  });

  it('gives a split cube and a tall block sides of their own', () => {
    expect(new Set([1, 2, 3].map((n) => blockGeometry('molten', n))).size).toBe(3);
  });
});
