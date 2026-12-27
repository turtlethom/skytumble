import { describe, expect, it } from 'vitest';
import { EASELS, FLOOR_Y, M, WALL, WHEEL, fromWall, furnish } from '../src/render/atelier';
import { blockGeometry } from '../src/render/blocks';
import * as THREE from 'three';
import { COAT, StudioCat, stretchAt, tailGap, washAt } from '../src/render/cat';
import { skin, skinAt, type Lump } from '../src/render/skin';
import { dripAt } from '../src/render/splatter';

const every = (seconds: number) => Array.from({ length: seconds * 60 }, (_, i) => i / 60);

describe("Splatter Studio's atelier", () => {
  const { geometry, footings } = furnish();

  it('keeps everything inside its walls and on its floor', () => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeGreaterThan(FLOOR_Y - 0.5);
    for (const v of [-min.x, max.x, -min.z, max.z]) expect(v).toBeLessThanOrEqual(WALL + 0.01);
    // Far under the board, and light enough for a laptop.
    expect(max.y).toBeLessThan(FLOOR_Y + 3 * M);
    expect(geometry.attributes.position.count / 3).toBeLessThan(80_000);
  });

  it('stands the easels clear of each other and of the furniture', () => {
    const others = footings.slice(0, -EASELS.length);
    EASELS.forEach(([x, z], i) => {
      EASELS.slice(i + 1).forEach(([a, b]) => expect(Math.hypot(a - x, b - z)).toBeGreaterThan(1.8 * M));
      for (const o of others) expect(Math.hypot(o.x - x, o.z - z), `easel ${i}`).toBeGreaterThan(0.5 * M + Math.min(o.w, o.d));
    });
  });

  it('measures places out from each wall into the room', () => {
    const at = fromWall(WHEEL.wall, WHEEL.x, WHEEL.top, WHEEL.z);
    expect([at.x, at.y, at.z].map(Math.round)).toEqual([WALL - WHEEL.z * M, FLOOR_Y + WHEEL.top * M, WHEEL.x * M].map(Math.round));
  });

  it('drips off the scaffold: a drop swells, falls and spreads, over and over', () => {
    let last = dripAt(0);
    let landed = 0;
    for (const t of every(12)) {
      const now = dripAt(t);
      if (last.size && !now.size && last.fallen) landed++;
      // It never climbs back up, and never spreads before it lands.
      if (now.size && last.size && last.fallen) expect(now.fallen).toBeGreaterThan(last.fallen);
      if (now.ring >= 0) expect(now.size).toBe(0);
      last = now;
    }
    expect(landed).toBeGreaterThanOrEqual(3);
  });

  it('gives the cat a long stretch now and then, never with a jump', () => {
    const s = every(90).map(stretchAt);
    expect(Math.max(...s)).toBe(1);
    expect(s.filter((v) => v > 0).length / s.length).toBeLessThan(0.15);
    for (let i = 1; i < s.length; i++) expect(Math.abs(s[i] - s[i - 1])).toBeLessThan(0.03);
  });

  it('has the cat wash its face now and then, never with a jump or during a stretch', () => {
    const times = Array.from({ length: 180 * 30 }, (_, i) => i / 30);
    const w = times.map(washAt);
    expect(Math.max(...w.map((v) => v.up))).toBe(1);
    expect(w.filter((v) => v.up > 0).length / w.length).toBeLessThan(0.15);
    for (let i = 1; i < w.length; i++) {
      for (const key of ['up', 'cheek', 'lick', 'wipe'] as const) expect(Math.abs(w[i][key] - w[i - 1][key])).toBeLessThan(0.17);
      if (w[i].up) expect(stretchAt(times[i])).toBe(0);
      // It licks with the paw at its mouth, and wipes with it at its cheek.
      if (w[i].lick > 0.01) expect(w[i].cheek).toBe(0);
      if (w[i].wipe > 0.01) expect(w[i].cheek).toBeGreaterThan(0.95);
    }
  });

  it("keeps the calico's ginger a brown, clear of the orange paint", () => {
    const [fur, paint] = [COAT.ginger, 0xf28a1e].map((c) => new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace));
    expect(paint.s - fur.s).toBeGreaterThan(0.35);
  });

  it('joins the tail to the body, with no gap down to the hind foot', () => {
    expect(tailGap(0)).toBeLessThan(-0.5);
    for (let t = 0; t <= 0.68; t += 0.02) expect(tailGap(t)).toBeLessThan(0);
  });

  it('moves every part of the cat without a broken point', () => {
    const cat = new StudioCat();
    for (const t of [0, 14, 27.6, 30.8]) {
      cat.update(t);
      cat.group.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if (g) for (const name of ['position', 'normal']) expect(Array.from(g.attributes[name].array).every(Number.isFinite)).toBe(true);
      });
    }
  });

  it('grows one closed skin over its lumps, facing out', () => {
    const lumps: Lump[] = [{ at: [0, 0, 0], size: [1, 0.8, 0.9], k: 0.1 }, { from: [0.5, 0, 0], to: [1.8, 0.4, 0], thick: [0.5, 0.3], k: 0.3 }];
    const g = skin(lumps, 0.12);
    const [pos, idx] = [g.attributes.position, g.index!.array];
    for (let k = 0; k < pos.count; k++) expect(Math.abs(skinAt(lumps, pos.getX(k), pos.getY(k), pos.getZ(k)))).toBeLessThan(0.02);
    // Every edge is walked once each way, so there are no holes; and the volume comes out positive.
    const edges = new Set<string>();
    let volume = 0;
    const p = (k: number) => new THREE.Vector3().fromBufferAttribute(pos, k);
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
      for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.add(`${u},${v}`);
      volume += p(a).dot(p(b).cross(p(c))) / 6;
    }
    expect(edges.size).toBe(idx.length);
    for (const e of edges) expect(edges.has(e.split(',').reverse().join())).toBe(true);
    expect(volume).toBeGreaterThan(2);
  });

  it('gives a split cube a plaster side of its own', () => {
    expect(blockGeometry('plaster', 1)).not.toBe(blockGeometry('plaster', 2));
  });
});
