// World locks (DESIGN.md *World locks*): worlds open on stars earned across every earlier world, and
// How To Play files each entry under the world that introduces it.
import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, TUTORIAL } from '../src/levels';
import { MECHANICS, introducedIn } from '../src/levels/mechanics';
import { loadProgress } from '../src/ui/progress';
import { applyReworks } from '../src/ui/reworks';
import { clearFirst, lockText, starsNeeded, worldLock } from '../src/ui/unlock';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

/** A save with the Tutorial done and these campaign levels at these stars. */
function save(stars: Record<string, number> = {}, tutorial = true) {
  const p = loadProgress();
  if (tutorial) for (const h of TUTORIAL.levels) p.best[`level:${h.id}`] = 1;
  for (const [id, n] of Object.entries(stars)) p.best[`level:${id}`] = n;
  return p;
}
const world = (id: string) => CAMPAIGN.findIndex((c) => c.id === id);
const levels = (id: string, n: number, stars: number) => Object.fromEntries(CAMPAIGN[world(id)].levels.slice(0, n).map((h) => [h.id, stars]));

describe('world locks', () => {
  it('need 60% of every earlier level at three stars, rounded up', () => {
    expect(starsNeeded(world('glade'))).toBe(0);
    expect(starsNeeded(world('frost'))).toBe(36);
    expect(starsNeeded(world('wind'))).toBe(72);
    expect(starsNeeded(world('cay'))).toBe(252);
  });

  it('keep First Glade shut until the Tutorial is done', () => {
    expect(worldLock(save({}, false), world('glade'))).toEqual({ kind: 'tutorial' });
    expect(worldLock(save(), world('glade'))).toBeNull();
    expect(lockText({ kind: 'tutorial' })).toBe('Unlock by finishing the Tutorial');
  });

  it('open Frost Isle at 36 stars from First Glade, in any mix', () => {
    expect(worldLock(save(levels('glade', 11, 3)), world('frost'))).toEqual({ kind: 'stars', need: 36, have: 33 });
    expect(worldLock(save(levels('glade', 12, 3)), world('frost'))).toBeNull();
    expect(worldLock(save(levels('glade', 18, 2)), world('frost'))).toBeNull();
    expect(lockText({ kind: 'stars', need: 36, have: 33 })).toBe('Unlock after obtaining 36 stars · you have 33');
  });

  it('count stars across every earlier world', () => {
    const p = save({ ...levels('glade', 20, 3), ...levels('frost', 4, 3) });
    expect(worldLock(p, world('wind'))).toBeNull();
    expect(worldLock(p, world('star'))).toEqual({ kind: 'stars', need: 108, have: 72 });
  });

  it('hold old saves to the rule too', () => {
    // Stars far into later worlds don't open them without the stars before.
    expect(worldLock(save(levels('cay', 10, 3)), world('cay'))).toMatchObject({ kind: 'stars', have: 0 });
  });
});

describe('levels within a world', () => {
  it('open once the one before is cleared', () => {
    expect(clearFirst(save(), 'glade-01')).toBeNull();
    expect(clearFirst(save(), 'glade-02')?.id).toBe('glade-01');
    expect(clearFirst(save({ 'glade-01': 1 }), 'glade-02')).toBeNull();
    // Each world starts open at its first level; the world's own lock is separate.
    expect(clearFirst(save(), 'frost-01')).toBeNull();
    // Only the level just before counts; a locked one names the open level to play toward it.
    expect(clearFirst(save({ 'glade-01': 3 }), 'glade-03')?.id).toBe('glade-02');
    expect(clearFirst(save({ 'glade-01': 3 }), 'glade-07')?.id).toBe('glade-02');
    expect(clearFirst(save({ 'glade-01': 3, 'glade-05': 2 }), 'glade-06')).toBeNull();
    // Only campaign levels wait.
    expect(clearFirst(save(), 'tidelab-02')).toBeNull();
  });
});

describe('a save from before Frost Isle\'s reworks', () => {
  const old = (stars: Record<string, number>) => ({ ...save(stars), reworks: ['glade-2026-12'] });

  it('loses only the reworked levels\' scores, and Carousel keeps its own', () => {
    const p = applyReworks(old({ ...levels('glade', 20, 3), ...levels('frost', 20, 2), 'frost-19': 3, 'wind-01': 3 }));
    for (const n of ['06', '07', '16', '17', '18', '19']) expect(p.best[`level:frost-${n}`]).toBeUndefined();
    expect(p.best['level:frost-13']).toBe(3);
    for (const n of ['01', '05', '08', '12', '14', '15', '20']) expect(p.best[`level:frost-${n}`]).toBe(2);
    expect(p.best['level:glade-20']).toBe(3);
    expect(p.best['level:wind-01']).toBe(3);
  });

  it('keeps every world and level open that was, and opens nothing else', () => {
    // Just enough stars for Windy Peaks, some of them from reworked levels.
    const p = old({ ...levels('glade', 12, 3), ...levels('frost', 12, 3) });
    expect(worldLock(p, world('wind'))).toBeNull();
    const q = applyReworks(p);
    expect(worldLock({ ...q, open: [] }, world('wind'))).not.toBeNull();
    expect(worldLock(q, world('wind'))).toBeNull();
    expect(worldLock(q, world('star'))).toMatchObject({ kind: 'stars' });
    expect(clearFirst(q, 'frost-08')).toBeNull();
    expect(clearFirst(q, 'frost-13')).toBeNull();
    expect(clearFirst(q, 'frost-14')).not.toBeNull();
  });

  it('keeps scores won on the same puzzles in the labs', () => {
    const p = applyReworks(old({ 'newfrost-13': 3, 'newfrost-17': 2 }));
    expect(p.best['level:frost-19']).toBe(3);
    expect(p.best['level:frost-17']).toBe(2);
    expect(p.best['level:newfrost-13']).toBeUndefined();
  });

  it('happens once, and never to a new save', () => {
    const p = applyReworks(old(levels('frost', 7, 3)));
    p.best['level:frost-06'] = 3;
    expect(applyReworks(p)).toBe(p);
    const fresh = loadProgress();
    expect(applyReworks(fresh)).toBe(fresh);
  });
});

describe("a save from before First Glade's reworks", () => {
  const old = (stars: Record<string, number>) => ({ ...save(stars), reworks: ['frost-2026-12'] });

  it('loses the scores of new and changed levels, and keeps the rest', () => {
    const p = applyReworks(old({ ...levels('glade', 20, 3), ...levels('frost', 20, 2) }));
    for (const n of ['03', '04', '05', '08', '10', '11', '12', '15', '16', '17', '19', '20']) expect(p.best[`level:glade-${n}`]).toBeUndefined();
    for (const n of ['01', '02', '06', '07', '09', '13', '14', '18']) expect(p.best[`level:glade-${n}`]).toBe(3);
    expect(p.best['level:frost-06']).toBe(2);
  });

  it('keeps every world and level open that was', () => {
    const q = applyReworks(old(levels('glade', 12, 3)));
    expect(worldLock({ ...q, open: [] }, world('frost'))).not.toBeNull();
    expect(worldLock(q, world('frost'))).toBeNull();
    expect(clearFirst(q, 'glade-13')).toBeNull();
    expect(clearFirst(q, 'glade-14')).not.toBeNull();
  });

  it("carries the maze's score from the labs, and no other: the rest were rebuilt there after being played", () => {
    const p = applyReworks(old({ 'newglade-20': 3, 'newglade-16': 3 }));
    expect(p.best['level:glade-20']).toBe(3);
    expect(p.best['level:glade-12']).toBeUndefined();
    expect(p.best['level:newglade-16']).toBeUndefined();
  });

  it('comes after an even older save has had Frost Isle\'s', () => {
    const p = applyReworks({ ...save(levels('glade', 20, 3)), reworks: [] });
    expect(p.reworks).toEqual(['frost-2026-12', 'glade-2026-12']);
    expect(clearFirst(p, 'glade-20')).toBeNull();
  });
});

describe("How To Play's groups", () => {
  const where = (id: string) => introducedIn(MECHANICS.find((m) => m.id === id)!, CAMPAIGN)?.id;
  it('file each entry under the first world that uses it', () => {
    expect(where('hedges')).toBe('glade');
    expect(where('seedlings')).toBe('glade');
    expect(where('ice')).toBe('frost');
    expect(where('pads')).toBe('wind');
    expect(where('flips')).toBe('star');
    expect(where('stones')).toBe('cay');
  });
});
