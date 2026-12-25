import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { holed, initialState, step, tileAt } from '../src/game/rules';
import { solve, stateKey } from '../src/game/solver';
import { Dir, Level, State, Tile } from '../src/game/types';
import { findLevel } from '../src/levels';
import { plateErrors } from '../src/levels/validate';
import { flipLight } from '../scripts/design/light';
import { parStill, plateUses } from '../scripts/design/plates';

const make = (rows: string[], light: string, switches: number[] = []) => lightLevel(parseLevel(rows, switches), light);
const D: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const run = (level: Level, keys: string) => {
  let s: State = initialState(level);
  return [...keys].map((k) => {
    const r = step(level, s, D[k]);
    s = r.state;
    return r;
  });
};

describe('turntables', () => {
  it('carries a lying block a quarter turn round, and it lies the other way', () => {
    const level = make(['...###.', 'S####`.', '...###G'], 't4,1');
    const r = run(level, 'RRR');
    // Standing 0, lying 1-2, standing 3, lying 4-5: the button is under its far half.
    expect(r[2].rolled).toEqual({ x: 4, y: 1, o: 'X' });
    expect(r[2].turned).toEqual([{ plate: 0, jammed: false }]);
    expect(r[2].state.block).toEqual({ x: 4, y: 1, o: 'Y' });
    // The button went from the east side to the south.
    expect(tileAt(holed(level, r[2].state), 4, 2)).toBe(Tile.Crank);
    expect(plateUses(level, r[1].state, r[2])).toEqual(['plate ride']);
    expect(level.plates).toEqual([{ x: 4, y: 1, way: 1 }]);
  });

  it('turns the other way with a minus, and four turns come back round', () => {
    const level = make(['.......###', 'S##`#..#..', '.......###'], 't8,1-');
    const r = run(level, 'RRLRLRLR');
    const turns = r.map((x) => x.state.plates ?? 0);
    expect(Math.max(...turns)).toBe(3);
    expect(turns).toContain(0);
    // Counterclockwise: the open side, east, goes to the north first.
    const once = r.find((x) => x.state.plates === 1)!;
    expect(tileAt(holed(level, once.state), 8, 0)).toBe(Tile.Empty);
    expect(tileAt(holed(level, once.state), 9, 1)).toBe(Tile.Floor);
  });

  it('stays turned through the moves after it', () => {
    const level = make(['.......###', 'S##`#..#..', '.......###'], 't8,1');
    const r = run(level, 'RRLL');
    expect(r[1].state.plates).toBe(1);
    expect(r[3].state.plates).toBe(1);
    expect(stateKey(level, r[3].state)).not.toBe(stateKey(level, { ...r[3].state, plates: 0 }));
  });

  it('jams on a block lying half on and half off, and the press is spent', () => {
    const level = make(['..###', 'S`###', '..###'], 't3,1');
    const r = run(level, 'R');
    expect(r[0].turned).toEqual([{ plate: 0, jammed: true }]);
    expect(r[0].state.plates).toBeUndefined();
    expect(r[0].state.block).toEqual({ x: 1, y: 1, o: 'X' });
  });

  it('turns the way a belt on it runs, and carries stones and walls', () => {
    const belt = make(['.....###.', 'S#`..#>#.', '.....###.'], 't6,1');
    const s = run(belt, 'R')[0].state;
    expect(holed(belt, s).groups[1 * 9 + 6]).toBe(1);
    const stone = make(['.....#B#.', 'S#`..##H.', 'o....###.'], 't6,1');
    const t = run(stone, 'R')[0].state;
    expect(t.stones).toEqual([1 * 9 + 7]);
    expect(tileAt(holed(stone, t), 6, 2)).toBe(Tile.WallUp);
  });

  it('keeps its line, flips with the board, and reports what validation bars', () => {
    const level = make(['..###', 'S`###', '..###'], 't3,1-');
    expect(formatLight(level)).toBe('t3,1-');
    expect(flipLight(['..###', 'S`###', '..###', '.....'], 't3,1-')).toBe('t3,2');
    expect(plateErrors(make(['S`###'], 't3,0'))[0]).toContain('reaches off the grid');
    expect(plateErrors(make(['..###', 'S`#G#', '..###'], 't3,1'))[0]).toContain("can't stand on a turntable");
    expect(() => make(['S``..'], 't3,1 t3,1-')).toThrow('one way');
    expect(() => make(['S`...'], 't3')).toThrow();
  });

  it('matters: without the turn, the far side is out of reach', () => {
    const level = make(['..#....', '..#....', 'S`#....', '..#####', '......G'], 't3,2');
    expect(level.plates).toHaveLength(1);
    expect(solve(level) === null || parStill(level, 0) === null).toBe(true);
  });

  it('the lab: riding, aiming from afar, and carrying a stone round', () => {
    const uses = (id: string) => {
      const level = findLevel(id)!.level;
      let s = initialState(level);
      return solve(level)!.moves.flatMap((d) => {
        const r = step(level, s, d as Dir);
        const u = plateUses(level, s, r);
        s = r.state;
        return u;
      });
    };
    expect(uses('turnlab-01').filter((u) => u === 'plate ride').length).toBeGreaterThanOrEqual(2);
    expect(new Set(uses('turnlab-02'))).toEqual(new Set(['plate aim']));
    expect(uses('turnlab-03')).toContain('stone ride');
    for (const id of ['turnlab-01', 'turnlab-02', 'turnlab-03']) expect(parStill(findLevel(id)!.level, 0)).toBeNull();
  });
});
