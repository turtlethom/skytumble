// World locks (DESIGN.md *World locks*): worlds open on stars earned across every earlier world, and
// How To Play files each entry under the world that introduces it.
import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN, TUTORIAL } from '../src/levels';
import { MECHANICS, introducedIn } from '../src/levels/mechanics';
import { loadProgress } from '../src/ui/progress';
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

describe("How To Play's groups", () => {
  const where = (id: string) => introducedIn(MECHANICS.find((m) => m.id === id)!, CAMPAIGN)?.id;
  it('file each entry under the first world that uses it', () => {
    expect(where('hedges')).toBe('glade');
    expect(where('ice')).toBe('frost');
    expect(where('pads')).toBe('wind');
    expect(where('flips')).toBe('star');
    expect(where('stones')).toBe('cay');
  });
});
