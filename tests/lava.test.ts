import { describe, expect, it } from 'vitest';
import { formatFlows, formatLevel, parseFlows, parseLevel } from '../src/game/ascii';
import { initialState, lavaAt, step } from '../src/game/rules';
import { solve } from '../src/game/solver';
import { Block, Dir, Level, State } from '../src/game/types';
import { lavaErrors, stoneErrors } from '../src/levels/validate';

const DIRS: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const lv = (rows: string[], flow = '', switches: number[] = [], on = 0) => parseLevel(rows, switches, on, 2, [], [], parseFlows(flow));
const at = (level: Level, block: Block, more: Partial<State> = {}): State => ({ ...initialState(level), block, ...more });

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

describe('lava', () => {
  it('parses sources, streams and still lava, and prints them back', () => {
    const level = lv(['E$$z', 'S##E', '###$'], '@H > > @ v', []);
    expect(formatLevel(level)).toBe('E$$z\nS##E\n###$');
    expect(formatFlows(level)).toBe('@H > > @ v');
    expect(formatFlows(lv(['E$$', 'S##'], '@h >*2'))).toBe('@h > >');
    expect(() => lv(['S$'], '')).toThrow(/no entry/);
    expect(() => lv(['S$'], 'o')).toThrow(/still lava/);
    expect(() => lv(['ES'], '>')).toThrow(/needs an entry/);
  });

  it('burns any part of the block, standing or half of it lying', () => {
    const level = lv(['S#z#', '####'], '');
    // Lying wholly on floor is fine; its far half on the lava isn't.
    expect(step(level, at(level, { x: 0, y: 1, o: 'S' }), 'right').outcome).toBe('ok');
    const half = step(level, at(level, { x: 0, y: 0, o: 'S' }), 'right');
    expect(half.outcome).toBe('fall');
    expect(half.burned).toEqual([{ x: 2, y: 0 }]);
    const stood = step(level, at(level, { x: 0, y: 0, o: 'X' }), 'right');
    expect(stood.outcome).toBe('fall');
    expect(stood.burned).toEqual([{ x: 2, y: 0 }]);
  });

  it('burns a flight that lands on it, and lets one pass over', () => {
    const over = lv(['SRzz.##']);
    expect(step(over, at(over, { x: 1, y: 0, o: 'S' }), 'left').outcome).toBe('fall');
    const level = lv(['##Rzzz##', 'S.......']);
    // Lying on 0,1 → stood up on the pad: flung over the lava.
    const r = step(level, at(level, { x: 0, y: 0, o: 'X' }), 'right');
    expect(r.state.block).toEqual({ x: 6, y: 0, o: 'X' });
    expect(r.outcome).toBe('ok');
    const burnt = lv(['##Rzz#zz', 'S.......']);
    expect(step(burnt, at(burnt, { x: 0, y: 0, o: 'X' }), 'right').burned).toEqual([{ x: 6, y: 0 }, { x: 7, y: 0 }]);
  });

  it('cools a stone into floor where it lands in still lava', () => {
    const level = lv(['SBz##G']);
    const r = step(level, initialState(level), 'right');
    expect(r.nudged).toEqual({ from: { x: 1, y: 0 }, to: { x: 2, y: 0 }, lost: false, lodged: true });
    expect(r.state.stones).toEqual([]);
    expect(r.state.lodged).toEqual([2]);
    expect(lavaAt(level, r.state, 2, 0)).toBe(false);
    expect(run(level, 'RR').state.block).toEqual({ x: 1, y: 0, o: 'X' });
  });

  it('carries a stone down a stream, and it cools where something stops it', () => {
    const level = lv(['.S....', '.B....', 'E$$$H#'], '@ >*3');
    const r = step(level, initialState(level), 'down');
    expect(r.nudged).toMatchObject({ to: { x: 3, y: 2 }, lost: false, lodged: true, ride: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }] });
    // The stream runs on past it: only the stone's own tile is floor.
    expect(lavaAt(level, r.state, 2, 2)).toBe(true);
    expect(lavaAt(level, r.state, 3, 2)).toBe(false);
  });

  it('loses a stone over the edge, cools one in a pool at the end, and leaves one that gets off loose', () => {
    const edge = lv(['.S..', '.B..', 'E$$$'], '@ >*3');
    expect(step(edge, initialState(edge), 'down').nudged?.lost).toBe(true);
    const pool = lv(['.S..', '.B..', 'E$$z'], '@ >*2');
    expect(step(pool, initialState(pool), 'down').state.lodged).toEqual([11]);
    const bank = lv(['.S..', '.B..', 'E$$#'], '@ >*2');
    expect(step(bank, initialState(bank), 'down').state).toMatchObject({ stones: [11] });
  });

  it('cuts the whole stream at its source, leaving a dry bed that is floor', () => {
    const cut = lv(['.So##', 'E$$$$', '.###G'], '@H >*4', [0]);
    expect(lavaErrors(cut)).toEqual([]);
    expect(step(cut, initialState(cut), 'down').outcome).toBe('fall');
    const pressed = run(cut, 'R').state;
    expect([1, 2, 3, 4].some((x) => lavaAt(cut, pressed, x, 1))).toBe(false);
    expect(step(cut, pressed, 'down').outcome).toBe('ok');
    // A source that starts cut runs on the first press.
    const off = lv(['.So##', 'E$$$$', '.###G'], '@h >*4', [0]);
    expect(step(off, initialState(off), 'down').outcome).toBe('ok');
    expect(lavaAt(off, run(off, 'R').state, 1, 1)).toBe(true);
  });

  it('burns the block when it comes back onto it', () => {
    // Off the held switch onto the bed: the lava is back at once, under the block too (the user, 2026-12-04).
    const level = lv(['.O##.', 'E$$$$', '.###G', 'S....'], '@H >*4', [0]);
    const held = at(level, { x: 1, y: 0, o: 'S' }, { bridges: 1 });
    expect(lavaAt(level, held, 2, 1)).toBe(false);
    const off = step(level, held, 'down');
    expect(off.outcome).toBe('fall');
    expect(off.burned).toEqual([{ x: 1, y: 1 }]);
    // Off it along the bank instead, nothing burns.
    expect(step(level, held, 'right').outcome).toBe('ok');
  });

  it('carries a stone off its bed when it comes back', () => {
    const level = lv(['S#o.....', '.B......', 'E$$$$I##'], '@h >*4', [0]);
    // The bed is dry: the stone lies loose on it, until the press lets the lava run.
    const loaded = at(level, { x: 0, y: 0, o: 'X' }, { stones: [2 * 8 + 1] });
    const r = step(level, loaded, 'right');
    expect(r.pours).toHaveLength(1);
    expect(r.pours![0].stones).toEqual([{ path: [1, 2, 3, 4].map((x) => ({ x, y: 2 })), lost: false, lodged: true }]);
    expect(r.state.stones).toEqual([]);
    expect(r.state.lodged).toEqual([2 * 8 + 4]);
  });

  it('carries every stone on the bed, the furthest downstream first', () => {
    const level = lv(['##o......', 'S........', 'E$$$$#H..'], '@h >*4', [0]);
    const two = at({ ...level }, { x: 0, y: 0, o: 'X' }, { stones: [2 * 9 + 1, 2 * 9 + 2] });
    const r = step({ ...level, stones: [{ x: 1, y: 2 }, { x: 2, y: 2 }] }, two, 'right');
    // The first gets off onto the bank by the wall; the second meets it there and cools on the last tile.
    expect(r.state.stones).toEqual([2 * 9 + 5]);
    expect(r.state.lodged).toEqual([2 * 9 + 4]);
  });

  it('lets a carried stone press a switch where it gets off', () => {
    const level = lv(['##o.....', 'S.......', 'E$$$x00G'], '@h >*3', [0, 1]);
    const loaded = at(level, { x: 0, y: 0, o: 'X' }, { stones: [2 * 8 + 1] });
    const r = step({ ...level, stones: [{ x: 1, y: 2 }] }, loaded, 'right');
    expect(r.pours![0].pressed).toEqual([{ x: 4, y: 2 }]);
    expect(r.pressed).toContainEqual({ x: 4, y: 2 });
    expect(r.state.bridges).toBe(0b11);
  });

  it('burns the block that lets it back while partly on the bed', () => {
    const level = lv(['...S..', '...o..', 'E$$$$$'], '@h >*5', [0]);
    // Lying on the switch and the dry bed: the press lets the lava back in, onto the block.
    const r = step(level, initialState(level), 'down');
    expect(r.outcome).toBe('fall');
    expect(r.burned).toEqual([{ x: 3, y: 2 }]);
  });

  it('burns the block that nudges a stone onto the switch from the bed', () => {
    // Standing on the dry bed, the block sends a stone onto the switch: the lava comes back under it (2026-12-09).
    const level = lv(['..o..', '#####', 'E$$$$', 'S####'], '@h >*4', [0]);
    const stood = at(level, { x: 2, y: 2, o: 'S' }, { stones: [1 * 5 + 2] });
    const r = step({ ...level, stones: [{ x: 2, y: 1 }] }, stood, 'up');
    expect(r.nudged?.to).toEqual({ x: 2, y: 0 });
    expect(r.outcome).toBe('fall');
    expect(r.burned).toEqual([{ x: 2, y: 2 }]);
    // A nudge from the bed that doesn't press leaves the bed dry and the block safe.
    const short = at(level, { x: 2, y: 3, o: 'S' }, { stones: [2 * 5 + 2] });
    expect(step({ ...level, stones: [{ x: 2, y: 2 }] }, short, 'up').outcome).toBe('ok');
  });

  it('is refused where streams meet, loop, or come from nowhere, or with pieces not settled yet', () => {
    expect(lavaErrors(lv(['S#E', 'E$$', 'G#$'], '@ @ > v v')).join()).toMatch(/meet/);
    expect(lavaErrors(lv(['S#G', '$$.'], '>*2')).join()).toMatch(/no source/);
    expect(lavaErrors(lv(['S#G', '$$.', '$$.'], '> v ^ <')).join()).toMatch(/no source/);
    expect(lavaErrors(lv(['S#G', 'E#.'], '@')).join()).toMatch(/pours into no stream/);
    expect(lavaErrors(lv(['S#G', 'z~.'])).join()).toMatch(/only mixes/);
    expect(lavaErrors(lv(['S#GO', 'zH.R']))).toEqual([]);
    expect(stoneErrors(lv(['SBzG']))).toEqual([]);
  });

  it('counts a burn as a fall for the solver', () => {
    expect(solve(lv(['S#zG']))).toBeNull();
    expect(solve(lv(['SBzG']))?.moves.length).toBe(3);
  });

  describe('with split cubes and the cube switch (frozen 2026-12-09)', () => {
    it('splits toward lava, popping the cube into it: it spends a move of ash, or burns (2026-12-18)', () => {
      // Standing up onto the splitter from lying north-south below it.
      const onto = (rows: string[], ash?: number) => step(lv(rows), at(lv(rows), { x: 1, y: 1, o: 'Y' }, ash ? { ash } : {}), 'up');
      expect(onto(['z]#', 'S##', '###']).split).toEqual({ x: 2, y: 0 });
      const burnt = onto(['#]z', 'S##', '###']);
      expect(burnt.split).toEqual({ x: 2, y: 0 });
      expect(burnt.outcome).toBe('fall');
      expect(burnt.burned).toBeTruthy();
      const coated = onto(['#]z', 'S##', '###'], 2);
      expect(coated.outcome).toBe('ok');
      expect(coated.state.ash).toBe(1);
      expect(coated.state.otherAsh).toBe(2);
    });

    it('lets an idle cube hold a held switch, keeping the stream cut, and burns it when lava comes back', () => {
      const level = lv(['E###', '$#O#', '$###', '$#S#'], '@H v v v', [0]);
      const cube = (x: number, y: number) => ({ x, y, o: 'S' as const, n: 1 as const });
      // The moving cube steps off; the idle one stays on the held switch, and the bed stays dry.
      const r = step(level, at(level, cube(3, 1), { other: { x: 2, y: 1 } }), 'down');
      expect(r.outcome).toBe('ok');
      expect(lavaAt(level, r.state, 0, 2)).toBe(false);
      // The moving cube steps off the held switch while the idle one waits on the bed: it burns.
      const cut = { ...r.state, block: cube(2, 1), other: { x: 0, y: 2 } };
      expect(lavaAt(level, cut, 0, 2)).toBe(false);
      const back = step(level, cut, 'right');
      expect(back.outcome).toBe('fall');
    });

    it('lets the cube switch meet lava, but not the tall block', () => {
      const ok = lv(['Sc#z', '####']);
      expect(lavaErrors(ok)).toEqual([]);
      expect(lavaErrors(lv(['St#z', '####']))[0]).toMatch(/tall/);
      expect(lavaErrors(lv(['S]##', 'z###']))).toEqual([]);
    });
  });
});
