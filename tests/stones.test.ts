import { describe, expect, it } from 'vitest';
import { formatLevel, parseLevel } from '../src/game/ascii';
import { initialState, step } from '../src/game/rules';
import { solve, stateKey } from '../src/game/solver';
import { Dir, Level, State } from '../src/game/types';

const DIRS: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };

/** Play rolls, skipping bumps, and return the last result and state. */
function run(level: Level, letters: string, from: State = initialState(level)) {
  let state = from;
  let last = null as ReturnType<typeof step> | null;
  for (const c of letters) {
    last = step(level, state, DIRS[c]);
    if (last.outcome === 'bump') continue;
    state = last.state;
  }
  return { state, last: last! };
}

const cell = (level: Level, x: number, y: number) => y * level.width + x;

describe('pushable stones', () => {
  it('parse as floor with a stone, and print back', () => {
    const level = parseLevel(['SB#G']);
    expect(level.stones).toEqual([{ x: 1, y: 0 }]);
    expect(initialState(level).stones).toEqual([1]);
    expect(formatLevel(level)).toBe('SB#G');
  });

  it('a standing block beside a stone nudges it one tile and stays put', () => {
    const level = parseLevel(['SB###']);
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('ok');
    expect(r.nudged).toEqual({ from: { x: 1, y: 0 }, to: { x: 2, y: 0 }, lost: false });
    expect(r.state.block).toEqual({ x: 0, y: 0, o: 'S' });
    expect(r.state.stones).toEqual([2]);
  });

  it('a lying block, or a standing block whose far half would land on it, bumps', () => {
    // Standing two tiles off: the far half would land on the stone.
    const far = parseLevel(['S#B##']);
    expect(step(far, initialState(far), 'right').outcome).toBe('bump');
    // Lying along the roll beside it: standing up onto the stone bumps; rolling sideways onto it too.
    const level = parseLevel(['###B#', '###S#']);
    const lying = run(level, 'LU').state;
    expect(lying.block).toEqual({ x: 1, y: 0, o: 'X' });
    expect(step(level, lying, 'right').outcome).toBe('bump');
    const side = run(level, 'L').state;
    expect(step(level, { ...side, block: { x: 2, y: 1, o: 'X' } }, 'up').outcome).toBe('bump');
  });

  it("won't go into a wall, another stone or onto the goal", () => {
    expect(step(parseLevel(['SBH#']), initialState(parseLevel(['SBH#'])), 'right').outcome).toBe('bump');
    expect(step(parseLevel(['SBB#']), initialState(parseLevel(['SBB#'])), 'right').outcome).toBe('bump');
    expect(step(parseLevel(['SBG#']), initialState(parseLevel(['SBG#'])), 'right').outcome).toBe('bump');
  });

  it('pushed into a gap or off the board it is lost', () => {
    const gap = parseLevel(['SB.#']);
    const r = step(gap, initialState(gap), 'right');
    expect(r.nudged?.lost).toBe(true);
    expect(r.state.stones).toEqual([]);
    const edge = parseLevel(['SB']);
    expect(step(edge, initialState(edge), 'right').state.stones).toEqual([]);
  });

  it('presses a soft or heavy switch it is pushed onto, and sinks with its bridge', () => {
    const level = parseLevel(['SBo#', '..0.']);
    const r = step(level, initialState(level), 'right');
    expect(r.pressed).toEqual([{ x: 2, y: 0 }]);
    expect(r.state.bridges).toBe(1);
    const heavy = parseLevel(['SBx#']);
    expect(step(heavy, initialState(heavy), 'right').state.bridges).toBe(1);
    // A stone on a bridge falls when the block's press pulls the bridge in.
    const sink = parseLevel(['SB0#', '####', '#o##'], [], 1);
    const onBridge = run(sink, 'R').state;
    expect(onBridge.stones).toEqual([cell(sink, 2, 0)]);
    const pressed = run(sink, 'DR', onBridge);
    expect(pressed.last.sank).toEqual([{ x: 2, y: 0 }]);
    expect(pressed.state.stones).toEqual([]);
    // Pushed onto a bridge that's in, it falls at once.
    const gone = parseLevel(['SB0#']);
    expect(step(gone, initialState(gone), 'right').state.stones).toEqual([]);
  });

  it('holds a held switch while it rests there, and lets go when nudged off (cay-11)', () => {
    const level = parseLevel(['SBO##H#']);
    const on = step(level, initialState(level), 'right');
    expect(on.state.stones).toEqual([cell(level, 2, 0)]);
    expect(on.state.bridges & 1).toBe(1);
    const off = step(level, { ...on.state, block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(off.state.stones).toEqual([cell(level, 3, 0)]);
    expect(off.state.bridges & 1).toBe(0);
  });

  it('a wall that comes up under a stone waits until it is nudged off, then stands', () => {
    // The stone is nudged onto a lowered wall, which a press then raises under it (Coral Cay, 2026-11-27).
    const level = parseLevel(['SBh###', 'o#####']);
    const onWall = run(level, 'R').state;
    expect(onWall.stones).toEqual([cell(level, 2, 0)]);
    const raised: State = { ...onWall, bridges: onWall.bridges ^ 1, block: { x: 1, y: 0, o: 'S' } };
    const off = step(level, raised, 'right');
    expect(off.outcome).toBe('ok');
    expect(off.state.stones).toEqual([cell(level, 3, 0)]);
    // Now the wall stands: the block bumps it, and the stone can't go back onto it.
    expect(step(level, off.state, 'right').outcome).toBe('bump');
    expect(step(level, { ...off.state, block: { x: 4, y: 0, o: 'S' } }, 'left').outcome).toBe('bump');
  });

  it('a stone stops a slide like a wall', () => {
    const level = parseLevel(['S~~~B']);
    const r = step(level, initialState(level), 'right');
    expect(r.state.block).toEqual({ x: 2, y: 0, o: 'X' });
  });

  it('counts in the solver key, and the solver pushes a stone onto a switch', () => {
    const level = parseLevel(['S###', 'B###', 'o###', '.0..', '.G..']);
    const a = initialState(level);
    expect(stateKey(level, a)).not.toBe(stateKey(level, { ...a, stones: [cell(level, 0, 2)] }));
    expect(stateKey(level, a)).not.toBe(stateKey(level, { ...a, stones: [] }));
    const sol = solve(level);
    expect(sol?.moves.length).toBe(12);
    expect(sol?.path[sol.path.length - 1]?.stones).toEqual([cell(level, 0, 2)]);
  });
});
