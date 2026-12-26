import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { hedgeFell, hedgeUp, initialState, step } from '../src/game/rules';
import { Dir, Level, State, Tile } from '../src/game/types';
import { findLevel } from '../src/levels';
import { seedErrors } from '../src/levels/validate';
import { parUnplanted, seedUses } from '../scripts/design/seeds';
import { hidden } from '../scripts/design/checks';
import { LUCKY, forks, luck } from '../scripts/design/luck';

const make = (rows: string[], light: string, switches: number[] = []) => lightLevel(parseLevel(rows, switches), light);
const D: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const run = (level: Level, keys: string, from: State = initialState(level)) => {
  let s = from;
  return [...keys].map((k) => {
    const r = step(level, s, D[k]);
    s = r.state;
    return r;
  });
};
const up = (s: State, i: number) => hedgeUp(Tile.Seedling, i, s.hedges ?? 0);

describe('seedlings', () => {
  it('are floor until the block has been on one and left it, standing or lying', () => {
    const level = make(['.......', 'S##`###', '.......'], 's');
    const r = run(level, 'RRR');
    expect(r[1].state.block).toEqual({ x: 3, y: 1, o: 'S' });
    expect(r[1].grown).toBeUndefined();
    expect(r[2].grown).toEqual([{ x: 3, y: 1 }]);
    expect(up(r[2].state, 0)).toBe(true);
    // Lying across two, one roll leaves both.
    const two = make(['.......', '#S``##G', '.......'], 's s');
    const t = run(two, 'RR');
    expect(t[1].grown).toEqual([{ x: 2, y: 1 }, { x: 3, y: 1 }]);
    expect(seedUses(two, t[1])).toEqual(['grow', 'grow two']);
  });

  it('shut the way back to a lying block, and a standing one topples them for good', () => {
    const level = make(['........', 'S##`####', '........'], 's');
    const r = run(level, 'RRRL');
    // Lying at 4-5, a roll west would stand on the hedge.
    expect(r[3].outcome).toBe('bump');
    expect(seedUses(level, r[3])).toEqual(['home bump']);
    const grown = r[2].state;
    const push = step(level, { ...grown, block: { x: 4, y: 1, o: 'S' } }, 'left');
    expect(push.knocked).toBe(true);
    expect(push.state.block).toEqual({ x: 4, y: 1, o: 'S' });
    expect(hedgeFell(0, push.state.hedges!)).toBe('left');
    // Spent: crossing it again grows nothing.
    const again = run(level, 'LL', { ...push.state, block: { x: 4, y: 1, o: 'S' } });
    expect(again.map((a) => a.outcome)).toEqual(['ok', 'ok']);
    expect(again.some((a) => a.grown)).toBe(false);
  });

  it('bridge a gap like any hedge, and never fall onto one still standing', () => {
    const level = make(['........', 'S##``.#G', '........'], 's s');
    const s0: State = { ...initialState(level), block: { x: 3, y: 1, o: 'X' } };
    const grown = step(level, s0, 'left').state;
    expect(up(grown, 0) && up(grown, 1)).toBe(true);
    expect(step(level, grown, 'right').outcome).toBe('bump');
    const one: State = { ...grown, hedges: grown.hedges! & ~7 };
    const push = step(level, { ...one, block: { x: 3, y: 1, o: 'S' } }, 'right');
    expect(push.bridged).toEqual({ x: 5, y: 1 });
    expect(seedUses(level, push)).toEqual(['home bridge']);
  });

  it('are not crushed by a hedge falling on them', () => {
    const level = make(['.......', 'S#&`##G', '.......'], 's');
    const at: State = { ...initialState(level), block: { x: 1, y: 1, o: 'S' } };
    const r = step(level, at, 'right');
    expect(r.knocked).toBe(true);
    expect(r.bridged).toBeUndefined();
    const over = run(level, 'RR', r.state);
    expect(over[1].grown).toEqual([{ x: 3, y: 1 }]);
  });

  it("mix with First Glade's pieces only, and round-trip through the light line", () => {
    expect(seedErrors(make(['S`#G'], 's'))).toEqual([]);
    expect(seedErrors(make(['S`~G'], 's'))).toHaveLength(1);
    expect(formatLight(make(['S`#`G'], 's s'))).toBe('s s');
  });

  it('matter in every lab level: as plain floor, each changes par', () => {
    for (const id of ['seedlab-01', 'seedlab-02', 'seedlab-03', 'newglade-10', 'newglade-12', 'newglade-15', 'newglade-16', 'newglade-17', 'newglade-20']) {
      const h = findLevel(id)!;
      for (const c of h.level.hedgeCells!) expect(parUnplanted(h.level, c.x, c.y)).not.toBe(h.par);
    }
  });

  it("don't leave a rework that solves itself: Last One Out did, and played as a straight line", () => {
    const lanes = make(['...............', '....G00#######.', '.......#.....#.', '.......#.....#.', '.##I####.....o.', '.#.....#.....#.', '.#.....#.....#.', '.##o#``S##`###.', '...............'], 's s s', [1, 0]);
    expect(luck(lanes, 30)).toBeGreaterThan(LUCKY);
    for (const id of ['newglade-10', 'newglade-12', 'newglade-15', 'newglade-16', 'newglade-17', 'newglade-20']) {
      const h = findLevel(id)!;
      expect(luck(h.level, h.par!)).toBeLessThan(LUCKY / 2);
      expect(forks(h.level)).toBeGreaterThanOrEqual(h.par! * 0.35);
    }
  });

  it('are never hidden at the opening: a hedge right in front of one counts, as a wall does', () => {
    expect(hidden(make(['.......', 'S#`##G.', '..&....', '.......'], 's'))).toEqual(['seedling at 2,1 is behind the hedge at 2,2']);
    // A gap behind one can't be read as a gap.
    expect(hidden(parseLevel(['S#.##G', '..&...']))).toEqual(['gap at 2,0 is behind the hedge at 2,1']);
    for (const id of ['newglade-10', 'newglade-12', 'newglade-15', 'newglade-16', 'newglade-17', 'newglade-20']) expect(hidden(findLevel(id)!.level)).toEqual([]);
  });
});
