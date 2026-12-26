import { describe, expect, it } from 'vitest';
import { CAMPAIGN, HANDMADE } from '../src/levels';
import { miniMap } from '../src/render/minimap';
import { CHAPTER_THEMES, previewColors } from '../src/render/themes';
import css from '../src/style.css?raw';
import { BACKDROPS, BACKDROP_PENDING } from '../src/ui/backdrops';
import { flingTarget, gridStep, ISLAND, stripStep } from '../src/ui/map';

describe('a world\'s level grid (five cards a row)', () => {
  it('left and right step through the levels and wrap round', () => {
    expect(gridStep(0, 20, 1, 0)).toBe(1);
    expect(gridStep(19, 20, 1, 0)).toBe(0);
    expect(gridStep(0, 20, -1, 0)).toBe(19);
  });

  it('up and down move a row and stop at the edges', () => {
    expect(gridStep(2, 20, 0, 1)).toBe(7);
    expect(gridStep(17, 20, 0, 1)).toBe(17);
    expect(gridStep(3, 20, 0, -1)).toBe(3);
    // The user's words: "1 goes to 6, then 11, or 2 goes to 7, then 12" (indices from 0).
    const down = (i: number) => gridStep(i, 20, 0, 1);
    expect([down(0), down(down(0)), down(down(down(0)))]).toEqual([5, 10, 15]);
    expect([down(1), down(down(1))]).toEqual([6, 11]);
    expect(gridStep(gridStep(11, 20, 0, -1), 20, 0, -1)).toBe(1);
  });

  it('a short last row is reached from any column above it', () => {
    // 12 levels: the last row holds 10 and 11; down from 8 lands on 11.
    expect(gridStep(8, 12, 0, 1)).toBe(11);
    expect(gridStep(6, 12, 0, 1)).toBe(11);
    expect(gridStep(11, 12, 0, 1)).toBe(11);
  });
});

describe('the world picker strip (the revamp, 2026-11-28)', () => {
  it('steps one world at a time and stops at both ends', () => {
    expect(stripStep(0, -1, 9)).toBe(0);
    expect(stripStep(0, 1, 9)).toBe(1);
    expect(stripStep(8, 1, 9)).toBe(8);
  });

  it('a gentle drag lands on the nearest world; a flick carries a few, never past the ends', () => {
    expect(flingTarget(2.3, 0, 9)).toBe(2);
    expect(flingTarget(2.6, 0, 9)).toBe(3);
    expect(flingTarget(2, 0.008, 9)).toBe(4);
    expect(flingTarget(2, -0.1, 9)).toBe(0);
    expect(flingTarget(7.8, 0.1, 9)).toBe(8);
  });
});

describe('every playable world has its painted backdrop', () => {
  it('a campaign world with levels has a backdrop, unless it is still waiting for its step of the revamp', () => {
    const missing = CAMPAIGN.filter((c) => c.levels.length && !BACKDROPS[c.id] && !BACKDROP_PENDING.has(c.id)).map((c) => c.id);
    expect(missing).toEqual([]);
  });

  it('the waiting list only names worlds without one, so it shrinks as they are painted', () => {
    for (const id of BACKDROP_PENDING) {
      expect(CAMPAIGN.some((c) => c.id === id)).toBe(true);
      expect(BACKDROPS[id]).toBeUndefined();
    }
  });

  it('backdrops draw layers the strip can slide', () => {
    for (const paint of Object.values(BACKDROPS)) {
      const svg = paint();
      expect(svg).toContain('<svg');
      expect(svg.match(/class="bd-layer" data-depth="[\d.]+"/g)?.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('level previews', () => {
  // World 11's crystals were black squares on the map until it joined the campaign (2026-12-25).
  it('draw every tile a handmade level uses in a color', () => {
    expect(HANDMADE.filter((h) => /undefined|NaN/.test(miniMap(h.level, previewColors(h.id)))).map((h) => h.id)).toEqual([]);
  });

  it("draw switches in their world's colors", () => {
    expect(previewColors('crystal-01')?.[1]).toBe('#3fbf5f');
    expect(previewColors('glade-01')).toBeUndefined();
  });
});

describe('every world has its rock and emblem on the map', () => {
  const drawings = Object.keys(import.meta.glob('../src/{islands,crests}/*.svg'));
  const rule = (selector: string, name: string) =>
    css.split('}').find((r) => r.includes(selector) && r.includes(`${name}: url(`))?.match(new RegExp(`${name}: url\\('\\./([^']+)'\\)`))?.[1];

  it.each(CAMPAIGN.filter((c) => ISLAND[c.id]).map((c) => c.id))('%s: one emblem under the island and on its selector button', (id) => {
    const island = `.sm-island.${ISLAND[id]}`;
    const emblem = rule(island, '--emblem');
    expect(emblem).toBeDefined();
    expect(rule(`.sm-pip[data-theme='${CHAPTER_THEMES[id].id}']`, '--emblem')).toBe(emblem);
    for (const file of [emblem, rule(island, '--rock')]) expect(drawings).toContain(`../src/${file}`);
  });
});
