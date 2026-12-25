import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { initialState, step } from '../src/game/rules';
import { solve } from '../src/game/solver';
import { Dir, Level, State } from '../src/game/types';
import { findLevel } from '../src/levels';
import { beamErrors } from '../src/levels/validate';
import { beltLint, beltUses, parFixed } from '../scripts/design/belts';

const make = (rows: string[], light: string, switches: number[] = []) => lightLevel(parseLevel(rows, switches), light);
const D: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const run = (level: Level, keys: string) => {
  let s: State = initialState(level);
  return [...keys].map((k) => {
    const before = s;
    const r = step(level, s, D[k]);
    s = r.state;
    return { ...r, before };
  });
};

describe('belts a switch turns', () => {
  it('turns every belt of its color round with each press, and back with the next', () => {
    // Up and down on the switch, standing off to its side: one press lying on it, then off, then on again.
    const level = make(['S#o###', '..###.', '..``#G'], 'bv0 b>0', [0]);
    const r = run(level, 'R');
    expect(r[0].pressed).toEqual([{ x: 2, y: 0 }]);
    expect(beltUses(level, r[0].before, r[0])).toEqual(['belt turn']);
    const again = run(level, 'RLR');
    expect(again.map((q) => q.state.bridges & 1)).toEqual([1, 1, 0]);
  });

  it('pushes the way it ran as the move began, and leaves a block it turns under until the next move', () => {
    // A lying block with one half on the switch and one on the belt: the press turns the belt, and nothing pushes.
    const level = make(['.....', 'S#o`#', '....#', '....G'], 'b>0', [0]);
    const r = run(level, 'RR');
    expect(r[0].motions).toEqual([]);
    expect(r[0].pressed).toHaveLength(1);
    // Rolled on to stand on the belt: it runs backward now, so it carries the block back onto the switch, which turns it again.
    expect(r[1].motions.map((m) => [m.kind, m.dir])).toEqual([['push', 'left']]);
    expect(r[1].state.block).toEqual({ x: 2, y: 1, o: 'S' });
    expect(r[1].state.bridges & 1).toBe(0);
    expect(beltUses(level, r[1].before, r[1])).toEqual(['belt back', 'belt turn']);
  });

  it('needs a switch of each belt color, and keeps to the pieces settled so far', () => {
    expect(beamErrors(make(['S#o`#G'], 'b>0', [0]))).toEqual([]);
    expect(beamErrors(make(['S#o`#G'], 'b>1', [0])).join()).toContain('no switch');
    expect(beamErrors(make(['S#o`UG'], 'b>0', [0])).join()).toContain('only mix');
    expect(beamErrors(make(['S#O`#G'], 'b>0', [0])).length).toBeGreaterThan(0);
  });

  it('writes its belts back to the light line', () => {
    expect(formatLight(make(['S#o``G'], 'b>0 b<1', [0]))).toBe('b>0 b<1');
  });

  it('has lab levels that need their belts to turn', () => {
    for (const id of ['beltlab-01', 'beltlab-02', 'beltlab-03']) {
      const { level } = findLevel(id)!;
      expect(solve(level), id).not.toBeNull();
      expect([parFixed(level, 0, false), parFixed(level, 0, true)], id).toEqual([null, null]);
      expect(beltLint(level).join(), id).not.toContain('WARN');
    }
  });
});
