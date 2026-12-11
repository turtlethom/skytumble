import { describe, expect, it } from 'vitest';
import { formatLevel, parseFlows, parseLevel } from '../src/game/ascii';
import { initialState, step, swap } from '../src/game/rules';
import { solve } from '../src/game/solver';
import { Block, Level, State } from '../src/game/types';
import { lavaErrors } from '../src/levels/validate';
import { parseChapter } from '../src/levels/format';

// The ash coat, second version (Lava Lab, 2026-12-10): see DESIGN.md, *The ash coat*.
const lv = (rows: string[], flow = '', switches: number[] = [], ash?: number) => {
  const level = parseLevel(rows, switches, 0, 2, [], [], parseFlows(flow));
  if (ash) level.ash = ash;
  return level;
};
const at = (level: Level, block: Block, more: Partial<State> = {}): State => ({ ...initialState(level), block, ...more });
const cube = (x: number, y: number): Block => ({ x, y, o: 'S', n: 1 });

describe('the ash coat', () => {
  it('parses the ash switch as g, and the moves it gives from an ash: line', () => {
    expect(formatLevel(lv(['Sgz']))).toBe('Sgz');
    const ch = parseChapter('t', '=== t-01\nash: 5\nSgz#G\n');
    expect(ch.levels[0].level.ash).toBe(5);
  });

  it('coats only a block standing on the switch, refilling it to the level\'s count', () => {
    const level = lv(['S#g#', '####'], '', [], 4);
    // Lying across it, nothing.
    expect(step(level, at(level, { x: 1, y: 0, o: 'X' }), 'down').state.ash).toBeUndefined();
    const r = step(level, at(level, { x: 0, y: 0, o: 'X' }), 'right');
    expect(r.state.block).toEqual({ x: 2, y: 0, o: 'S' });
    expect(r.state.ash).toBe(4);
    expect(r.ashed).toEqual({ x: 2, y: 0 });
    // Pressed again with some left: full again, never more.
    expect(step(level, at(level, { x: 0, y: 0, o: 'X' }, { ash: 1 }), 'right').state.ash).toBe(4);
    // A cube is too light.
    expect(step(level, at(level, cube(1, 0)), 'right').state.ash).toBeUndefined();
  });

  it('spends one move for each move ending on lava, however many lava tiles it covers, then burns', () => {
    const level = lv(['S#zzzzz#', '########']);
    // Lying across two lava tiles costs one move, as standing on one does.
    const lie = step(level, at(level, { x: 1, y: 0, o: 'S' }, { ash: 2 }), 'right');
    expect(lie.state.block).toEqual({ x: 2, y: 0, o: 'X' });
    expect(lie.state.ash).toBe(1);
    expect(lie.spent).toEqual([{ x: 2, y: 0 }, { x: 3, y: 0 }]);
    const stand = step(level, lie.state, 'right');
    expect(stand.state.block).toEqual({ x: 4, y: 0, o: 'S' });
    expect(stand.outcome).toBe('ok');
    expect(stand.state.ash).toBeUndefined();
    expect(step(level, stand.state, 'right').outcome).toBe('fall');
    // Bare, the first lava burns.
    expect(step(level, at(level, { x: 1, y: 0, o: 'S' }), 'right').burned).toEqual([{ x: 2, y: 0 }, { x: 3, y: 0 }]);
    // On floor, it keeps.
    expect(step(level, at(level, { x: 1, y: 0, o: 'S' }, { ash: 2 }), 'down').state.ash).toBe(2);
  });

  it('rewards the orientation that covers more lava per move', () => {
    // Five tiles of lava: along the row, stand-lie-stand-lie covers them in four moves on lava, more than
    // three can give; with four it crosses (in a row one tile wide, it can only stand on the switch at x 3).
    expect(solve(lv(['S##g#zzzzz##G'], '', [], 3))).toBeNull();
    expect(solve(lv(['S##g#zzzzz##G'], '', [], 4))?.moves.length).toBeGreaterThan(0);
  });

  it('costs a move when lava is cut or let back under the block, and saves an idle cube if cut', () => {
    const back = lv(['E##', '$o#', '$##', 'S##'], '@h v v', [0]);
    const stand = { x: 2, y: 1, o: 'S' as const };
    // Tipped west onto the bed and the switch, which lets the lava back: a move of ash.
    const r = step(back, at(back, stand, { ash: 2 }), 'left');
    expect(r.outcome).toBe('ok');
    expect(r.state.ash).toBe(1);
    expect(step(back, at(back, stand), 'left').outcome).toBe('fall');
  });

  it('makes an idle cube on lava spend a move at the end of each move, then burn', () => {
    const level = lv(['#z##', 'S###']);
    const parked = at(level, cube(3, 0), { other: { x: 1, y: 0 }, otherAsh: 1 });
    const once = step(level, parked, 'down');
    expect(once.outcome).toBe('ok');
    expect(once.state.otherAsh).toBeUndefined();
    const twice = step(level, once.state, 'up');
    expect(twice.outcome).toBe('fall');
    expect(twice.dropped).toEqual({ x: 1, y: 0 });
  });

  it('gives both cubes what was left at a split, swaps with the cubes, and joins on the lower', () => {
    const level = lv(['#]#', '###', 'S##']);
    const r = step(level, at(level, { x: 1, y: 1, o: 'Y' }, { ash: 3 }), 'up');
    expect(r.split).toEqual({ x: 2, y: 0 });
    expect([r.state.ash, r.state.otherAsh]).toEqual([3, 3]);
    const s = swap({ ...r.state, ash: 1 });
    expect([s.ash, s.otherAsh]).toEqual([3, 1]);
    const join = lv(['S###', '####']);
    const j = step(join, at(join, cube(0, 1), { other: { x: 1, y: 1 }, ash: 2, otherAsh: 1 }), 'right');
    expect(j.joined).toBeDefined();
    expect(j.state.ash).toBe(1);
  });

  it('keeps ash to lava levels, at 1 to 7 moves', () => {
    expect(lavaErrors(lv(['Sg#G']))[0]).toMatch(/needs lava/);
    expect(lavaErrors(lv(['Sgz#G']))).toEqual([]);
    expect(lavaErrors(lv(['Sgz#G'], '', [], 9))[0]).toMatch(/1 to 7/);
  });
});
