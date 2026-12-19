import { describe, expect, it } from 'vitest';
import { formatFlows, formatLevel, parseFlows, parseLevel } from '../src/game/ascii';
import { initialState, step } from '../src/game/rules';
import { solve, stateKey } from '../src/game/solver';
import { Dir, Level, State } from '../src/game/types';
import { stoneErrors, waterErrors } from '../src/levels/validate';

const DIRS: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const lv = (rows: string[], flow: string, switches: number[] = [], on = 0) => parseLevel(rows, switches, on, 2, [], [], parseFlows(flow));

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

describe('water currents', () => {
  it('parse from a flow line and print back', () => {
    const level = lv(['S____#'], '> v o >H');
    expect(formatLevel(level)).toBe('S____#');
    expect(formatFlows(level)).toBe('> v o >H');
    expect(() => lv(['S__#'], '>')).toThrow(/no flow/);
    expect(formatFlows(lv(['S___#'], '>*3'))).toBe('> > >');
    expect(formatFlows(lv(['S____#'], 'v >*'))).toBe('v > > >');
  });

  it('carry a standing block to the first tile past the water', () => {
    const level = lv(['S#___#.', '...#...'], '> > >');
    // Standing on (1,0), roll east: lying on (2,0)-(3,0), wholly on water, carried until it's half off.
    const r = step(level, { ...initialState(level), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(r.motions.map((m) => m.kind)).toEqual(['ride']);
    // Half on the bank (5,0) ends the ride: half on stays.
    expect(r.state.block).toEqual({ x: 4, y: 0, o: 'X' });
    expect(r.outcome).toBe('ok');
  });

  it('carry a block off the edge, which is a fall', () => {
    const level = lv(['S#__'], '> >');
    const r = step(level, { ...initialState(level), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(r.outcome).toBe('fall');
  });

  it('leave a block resting half on the bank where it is', () => {
    const level = lv(['S##', '#__', '###'], '> >');
    // Lying across (0,1)-(1,1): half on sand, half on water: it stays.
    const r = step(level, { ...initialState(level), block: { x: 0, y: 0, o: 'X' } }, 'down');
    expect(r.state.block).toEqual({ x: 0, y: 1, o: 'X' });
    expect(r.motions).toEqual([]);
  });

  it('follow the downstream half round a bend', () => {
    // East along row 0; the corner at (3,0) turns south, and (2,1)-(3,1) flow south to the bank.
    const level = lv(['S___.', '..__.', '..##.'], '> > v v v');
    const r = step(level, initialState(level), 'right');
    // Lying (1,0)-(2,0) rides east to (2,0)-(3,0); the front half's corner points south, so it shifts
    // south still lying east-west, and rides on to the bank.
    expect(r.motions.map((m) => m.dir)).toEqual(['right', 'down']);
    expect(r.state.block).toEqual({ x: 2, y: 2, o: 'X' });
  });

  it('hold the block against whatever stops the ride: a raised wall, a stone (2026-11-29)', () => {
    // It used to be swept under; the user, on Counterweight: "that should not happen".
    const level = lv(['S#___H'], '> > >');
    const r = step(level, { ...initialState(level), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(r.outcome).toBe('ok');
    expect(r.state.block).toEqual({ x: 3, y: 0, o: 'X' });
    expect(r.held?.[0]).toMatchObject({ x: 5, y: 0 });
    const stone = lv(['S#___B'], '> > >');
    const s = step(stone, { ...initialState(stone), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(s.outcome).toBe('ok');
    expect(s.state.block).toEqual({ x: 3, y: 0, o: 'X' });
    // A ride ending on a lodged stone is held: it's floor.
    const lodged = { ...initialState(level), block: { x: 1, y: 0, o: 'S' as const }, lodged: [4] };
    expect(step(level, lodged, 'right').state.block).toEqual({ x: 3, y: 0, o: 'X' });
  });

  it('carry the block on after it nudges a stone from the water (2026-11-29)', () => {
    // Standing on the water at (2,1), held by the stone on the bank at (3,1): the nudge moves it to (4,1),
    // and the current carries the block onto the tile it left.
    const level = lv(['S.....', 'Y__B##'], '> >');
    const r = step(level, { ...initialState(level), block: { x: 2, y: 1, o: 'S' } }, 'right');
    expect(r.outcome).toBe('ok');
    expect(r.nudged).toMatchObject({ from: { x: 3, y: 1 }, to: { x: 4, y: 1 } });
    expect(r.state.stones).toEqual([10]);
    expect(r.state.block).toEqual({ x: 3, y: 1, o: 'S' });
    expect(r.motions[0]).toMatchObject({ kind: 'ride', dir: 'right' });
  });

  it('stop at an eddy', () => {
    const level = lv(['#S#', '#_#', '#_#', '#_#', '###'], 'v v o');
    // Lying (1,1)-(1,2), carried south until the front half reaches the eddy at (1,3).
    expect(step(level, initialState(level), 'down').state.block).toEqual({ x: 1, y: 2, o: 'Y' });
  });

  it('end a ride on a switch, which presses, and on a pad, which fires', () => {
    const sw = lv(['S#__o#', '.....0'], '> >');
    const r = step(sw, { ...initialState(sw), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(r.state.block).toEqual({ x: 3, y: 0, o: 'X' });
    expect(r.pressed).toEqual([{ x: 4, y: 0 }]);
    // Stood up on the water at (3,0), carried standing onto the pad at (5,0), which flings it on.
    const pad = lv(['S##__R...##'], '> >');
    const p = run(pad, 'RR').last;
    expect(p.motions.map((m) => m.kind)).toEqual(['ride', 'fly']);
    expect(p.state.block).toEqual({ x: 9, y: 0, o: 'X' });
  });

  it('carry a flight that lands in it', () => {
    // A fling from the pad lands lying on (5,0)-(6,0), water flowing east: carried to the bank.
    // Lying along the two pads, a hop lands standing three on, in the water, which carries it to the bank.
    const level = lv(['SRR.__##'], '> >');
    const r = step(level, initialState(level), 'right');
    expect(r.motions.map((m) => m.kind)).toEqual(['fly', 'ride']);
    expect(r.state.block).toEqual({ x: 6, y: 0, o: 'S' });
  });

  it('let a raised sluice hold a ride against it and a lowered one carry it on', () => {
    const up = lv(['S#____#'], '> > >H >');
    // A raised sluice stops the ride and holds the block against it, on the water (the user's call, 2026-11-27).
    const held = step(up, { ...initialState(up), block: { x: 1, y: 0, o: 'S' } }, 'right');
    expect(held.outcome).toBe('ok');
    expect(held.state.block).toEqual({ x: 2, y: 0, o: 'X' });
    expect(held.held?.[0]).toMatchObject({ x: 4, y: 0 });
    // A roll onto a raised sluice bumps, like a wall.
    expect(step(lv(['S#____#'], '> >H > >'), { ...initialState(up), block: { x: 1, y: 0, o: 'S' } }, 'right').outcome).toBe('bump');
    const down = lv(['S#____#'], '> > >h >');
    expect(step(down, { ...initialState(down), block: { x: 1, y: 0, o: 'S' } }, 'right').state.block).toEqual({ x: 5, y: 0, o: 'X' });
  });
});

describe('split cubes in water', () => {
  it('wait behind the other cube, then ride on once it moves', () => {
    // An eddy at (3,0) with the idle cube on it; the moving cube steps into the current at (1,0).
    const level = lv(['S___#', '#####'], '> > o');
    const start: State = { ...initialState(level), block: { x: 1, y: 1, o: 'S', n: 1 }, other: { x: 3, y: 0 } };
    const r = step(level, start, 'up');
    expect(r.outcome).toBe('ok');
    expect(r.state.block).toMatchObject({ x: 2, y: 0 });
    // Swap and move the cube off the eddy: the waiting one rides on onto it, after the move.
    const swapped: State = { ...r.state, block: { x: 3, y: 0, o: 'S', n: 1 }, other: { x: 2, y: 0 } };
    const on = step(level, swapped, 'down');
    expect(on.idleRide?.length).toBe(1);
    expect(on.state.other).toEqual({ x: 3, y: 0 });
  });

  it('ride on in the move that takes or lets go of a held switch lowering their gate (2026-12-02)', () => {
    // A lock: holding the switch at (1,1) lowers the first gate and raises the second.
    const level = parseLevel(['Y______#', '.O#.....', '.S......'], [0], 0, 2, [], [], parseFlows('> > >H > >h >'));
    const start: State = { ...initialState(level), block: { x: 2, y: 1, o: 'S', n: 1 }, other: { x: 2, y: 0 } };
    const on = step(level, start, 'left');
    expect(on.state.other).toEqual({ x: 4, y: 0 });
    expect(on.idleGates).toEqual([{ after: 0, bridges: on.state.bridges }]);
    const off = step(level, on.state, 'right');
    expect(off.state.other).toEqual({ x: 7, y: 0 });
    expect(off.state.bridges).toBe(level.bridgesOn);
  });

  it('hold the idle cube against a wall that stops its ride (2026-11-29)', () => {
    // Waiting at (1,0) behind the other cube; once that steps off, it rides to (2,0) and stops at the wall.
    const level = lv(['S__H', '####'], '> >');
    const start: State = { ...initialState(level), block: { x: 2, y: 0, o: 'S', n: 1 }, other: { x: 1, y: 0 } };
    const r = step(level, start, 'down');
    expect(r.outcome).toBe('ok');
    expect(r.state.other).toEqual({ x: 2, y: 0 });
  });
});

describe('sluice posts', () => {
  it('let nothing pass through the sides of a gate', () => {
    // A lowered gate flowing south at (2,1): rolling onto it from the west goes through a post, so it bumps.
    const side = lv(['S.Y.', '.#_#', '..##'], 'vh');
    expect(step(side, { ...initialState(side), block: { x: 1, y: 1, o: 'S' } }, 'right').outcome).toBe('bump');
    // Along the flow it's fine: lying north-south above it, the block rolls south onto it.
    const along = lv(['SY..', '.#..', '.#..', '._..', '.#..', '.#G.'], 'vh');
    expect(step(along, { ...initialState(along), block: { x: 1, y: 1, o: 'Y' } }, 'down').outcome).not.toBe('bump');
  });

  it('stop a flight landing across a gate, raised or lowered (frozen 2026-11-27)', () => {
    // Standing on the pad at (3,0), the fling would land lying on (7,0)-(8,0), across the lowered gate
    // at (7,0): the gate counts as a raised wall, so the block stands up short on (6,0).
    const level = lv(['S##R..#_#', '......._.'], 'vh v');
    const r = run(level, 'RR');
    expect(r.state.block).toEqual({ x: 6, y: 0, o: 'S' });
    expect(r.last.outcome).toBe('ok');
  });

  it('stop a stone nudged into a gate from the side, not along its flow (frozen 2026-11-27)', () => {
    const side = lv(['..Y', 'SB_', '.._'], 'vh v');
    expect(step(side, initialState(side), 'right').outcome).toBe('bump');
    const along = lv(['SB_#'], '>h');
    expect(step(along, initialState(along), 'right').nudged).toMatchObject({ to: { x: 3, y: 0 } });
  });
});

describe('stones in water', () => {
  it('ride a current and lodge against what stops them, as floor', () => {
    const level = lv(['SB__H'], '> >');
    const r = step(level, initialState(level), 'right');
    expect(r.nudged).toMatchObject({ lodged: true, to: { x: 3, y: 0 } });
    expect(r.state.stones).toEqual([]);
    expect(r.state.lodged).toEqual([3]);
    // The lodged stone is floor the block can stand on, and a ride ends on it.
    expect(stateKey(level, r.state)).not.toBe(stateKey(level, { ...r.state, lodged: [2] }));
  });

  it('stay lodged through the moves after', () => {
    const level = lv(['SB__H', '#####'], '> >');
    const r = step(level, initialState(level), 'right');
    expect(step(level, r.state, 'down').state.lodged).toEqual([3]);
  });

  it('are lost off the edge, and lodge on an eddy', () => {
    const off = lv(['SB__'], '> >');
    expect(step(off, initialState(off), 'right').nudged?.lost).toBe(true);
    const eddy = lv(['SB__#'], '> o');
    const r = step(eddy, initialState(eddy), 'right');
    expect(r.state.lodged).toEqual([3]);
  });

  it('rest on a lodged stone, live, and can be pushed on from the water (High Tide)', () => {
    const level = lv(['SB_____#'], '> o >h > >');
    const filled = { ...initialState(level), lodged: [3] };
    const second = step(level, filled, 'right');
    expect(second.nudged?.lodged).toBeFalsy();
    expect(second.state.stones).toEqual([3]);
    expect(second.state.lodged).toEqual([3]);
    // The block, held standing in the water behind it, pushes it through the lowered sluice and rides up after it.
    const behind = { ...second.state, block: { x: 2, y: 0, o: 'S' as const } };
    const pushed = step(level, behind, 'right');
    expect(pushed.nudged).toMatchObject({ from: { x: 3, y: 0 }, to: { x: 7, y: 0 } });
    expect(pushed.state.stones).toEqual([7]);
    expect(pushed.state.block).toEqual({ x: 3, y: 0, o: 'S' });
  });

  it('give the block a foothold the solver uses', () => {
    // A stone pushed south into the east-flowing water lodges against the wall at the end; then the
    // block crosses the water on it.
    const level = lv(['S#B#.', '.#...', '.___H', '.#...', '.#.#G'], '> > >');
    expect(solve(level)).toBeDefined();
  });
});

describe('splitting onto water', () => {
  it('sends the popped cube riding off at once, to the eddy', () => {
    // Standing on the splitter at (3,0), the cube pops east onto (4,0) and rides round to the eddy at (6,1).
    const level = lv(['S##]___', '......_'], '> > v o');
    const r = run(level, 'RR').last;
    expect(r.split).toEqual({ x: 4, y: 0 });
    expect(r.splitRide?.map((m) => m.dir)).toEqual(['right', 'down']);
    expect(r.state.block).toMatchObject({ x: 6, y: 1, n: 1 });
    expect(r.state.other).toEqual({ x: 3, y: 0 });
  });

  it('presses a soft switch where the ride ends, and holds the cube where it is stopped', () => {
    const sw = lv(['S##]__o', '......0'], '> >');
    const r = run(sw, 'RR').last;
    expect(r.state.block).toMatchObject({ x: 6, y: 0, n: 1 });
    expect(r.pressed).toEqual([{ x: 6, y: 0 }]);
    const held = run(lv(['S##]__H'], '> >'), 'RR').last;
    expect(held.outcome).toBe('ok');
    expect(held.state.block).toMatchObject({ x: 5, y: 0, n: 1 });
  });
});

describe('water validation', () => {
  it('lets held switches share a level with water', () => {
    expect(waterErrors(lv(['SY__O', '....0'], '> >', [0])).filter((e) => e.includes('only mixes'))).toEqual([]);
  });

  it('rejects a loop of flowing water with no eddy', () => {
    expect(waterErrors(lv(['S__', '.__'], '> v ^ <')).some((e) => e.includes('loops'))).toBe(true);
    expect(waterErrors(lv(['S__', '._o'], '> v ^')).filter((e) => e.includes('loops'))).toEqual([]);
  });

  it('lets a whirlpool run on its eddy, with no spring', () => {
    expect(waterErrors(lv(['S___', '._._', '.___'], '> > v ^ o ^ < <')).filter((e) => e.includes('pours out of nothing'))).toEqual([]);
  });

  it('asks every current to pour out of a spring', () => {
    expect(waterErrors(lv(['S__#'], '> >')).some((e) => e.includes('pours out of nothing'))).toBe(true);
    const fed = lv(['SY__#'], '> >');
    expect(fed.groups[1]).toBe(3);
    expect(waterErrors(fed)).toEqual([]);
    expect(waterErrors(lv(['SY#', '..#'], '')).some((e) => e.includes('pours into no current'))).toBe(true);
  });
});

describe('low arches (2026-11-29)', () => {
  it('parse as `>-` in a flow line and print back', () => {
    const level = lv(['S....', 'Y___#'], '> >- >');
    expect(formatFlows(level)).toBe('> >- >');
    expect(waterErrors(level)).toEqual([]);
  });

  it('hold a standing ride against an arch; rolling back lays the block down on the water, and it rides under', () => {
    const level = lv(['...S.....', '...#.....', '...#.....', 'Y______#G'], '> > > > >- >');
    const held = run(level, 'DD');
    expect(held.last.outcome).toBe('ok');
    expect(held.state.block).toEqual({ x: 4, y: 3, o: 'S' });
    expect(held.last.held?.[0]).toMatchObject({ x: 5, y: 3 });
    const under = run(level, 'L', held.state);
    expect(under.state.block).toEqual({ x: 6, y: 3, o: 'X' });
    expect(run(level, 'R', under.state).last.outcome).toBe('win');
  });

  it('bump a block tipping over into an arch, or standing up from under one: its roof is in the way (the user, 2026-12-19)', () => {
    const level = lv(['...S.....', '...#.....', '...#.....', 'Y______#G'], '> > > > >- >');
    const held = run(level, 'DD');
    const into = step(level, held.state, 'right');
    expect(into.outcome).toBe('bump');
    expect(into.bumped).toEqual({ x: 5, y: 3 });
    expect(into.state.block).toEqual({ x: 4, y: 3, o: 'S' });
    // Lying with a half under the arch, standing up either way hits its roof too.
    const under = { ...held.state, block: { x: 4, y: 3, o: 'X' as const } };
    expect(step(level, under, 'left').outcome).toBe('bump');
    expect(step(level, under, 'right').outcome).toBe('bump');
  });

  it('let a lying block, a cube and a stone ride straight under', () => {
    const level = lv(['S##.....', 'Y______#'], '> > >- > > >');
    expect(step(level, { ...initialState(level), block: { x: 1, y: 0, o: 'X' } }, 'down').state.block).toEqual({ x: 6, y: 1, o: 'X' });
    const cube = parseLevel(['.S......', 'Y______#'], [], 0, 1, [], [], parseFlows('> > >- > > >'));
    expect(step(cube, initialState(cube), 'down').state.block).toMatchObject({ x: 7, y: 1, o: 'S' });
    // A stone nudged in from the bank rides under the arch and onto the bank at the river's end.
    const stones = lv(['.S......', '.B......', 'Y______#'], '> > >- > > >');
    const r = step(stones, initialState(stones), 'down');
    expect(r.nudged?.lost).toBe(false);
    expect(r.state.stones).toEqual([2 * 8 + 7]);
  });

  it('bump a roll that would stand the block on an arch', () => {
    // A river flowing north; lying on the bank north of it, in line, a roll south would stand on the arch.
    const level = lv(['.S.', '.#.', '._.', '._.', '.Y.'], '^- ^');
    expect(step(level, { ...initialState(level), block: { x: 1, y: 0, o: 'Y' } }, 'down').outcome).toBe('bump');
  });

  it('stop at its piers: no lying across one with a half on the bank, but across two side by side is fine', () => {
    // An east-flowing arch at (2,1) with bank north of it: rolling south from standing on (2,0) would lie
    // across the arch and the tile below, through the north pier.
    const single = lv(['..S...', 'Y_____', '..#...'], '> >- > > >');
    expect(step(single, initialState(single), 'down').outcome).toBe('bump');
    // Two arches, one over each lane: lying north-south across both lanes, carried east under them.
    const twin = lv(['........', '..S.....', 'Y______#', 'Y______#'], '> > >- > > > > > >- > > >');
    expect(run(twin, 'D').state.block).toEqual({ x: 7, y: 2, o: 'Y' });
    // An arch over one lane only: its south pier holds the block in front of it.
    const one = lv(['........', '..S.....', 'Y______#', 'Y______#'], '> > >- > > > > > > > > >');
    const held = run(one, 'D');
    expect(held.last.outcome).toBe('ok');
    expect(held.state.block).toEqual({ x: 2, y: 2, o: 'Y' });
  });
});

describe('shapes in water (batch 3, 2026-11-29)', () => {
  const shaped = (rows: string[], flow: string, shape: number) => parseLevel(rows, [], 0, shape, [], [], parseFlows(flow));
  const go = (level: Level, block: State['block'], dir: Dir) => step(level, { ...initialState(level), block }, dir);

  it('carries a cube like the standing block, under a low arch', () => {
    const level = shaped(['.S........', 'Y________#'], '> > > >- > > > >', 1);
    const r = go(level, { x: 1, y: 0, o: 'S', n: 1 }, 'down');
    expect(r.state.block).toMatchObject({ x: 9, y: 1, o: 'S' });
  });

  it('holds a standing tall block against a low arch, and carries a lying one under it', () => {
    const standing = shaped(['.S........', '.#........', '.#........', 'Y________#'], '> > > >- > > > >', 3);
    expect(go(standing, { x: 1, y: 0, o: 'Y', n: 3 }, 'down').state.block).toEqual({ x: 3, y: 3, o: 'S', n: 3 });
    const lying = shaped(['.###.....S', 'Y________#'], '> > > >- > > > >', 3);
    expect(go(lying, { x: 1, y: 0, o: 'X', n: 3 }, 'down').state.block).toEqual({ x: 7, y: 1, o: 'X', n: 3 });
  });

  it('carries a lying tall block only wholly on the water: an end on the bank holds it', () => {
    const level = shaped(['.........S', '.......###', 'Y_______##'], '>*7', 3);
    const r = go(level, { x: 7, y: 1, o: 'X', n: 3 }, 'down');
    expect(r.motions).toEqual([]);
    expect(r.state.block).toEqual({ x: 7, y: 2, o: 'X', n: 3 });
  });

  it('turns a lying tall block at a bend after its front end', () => {
    const level = shaped(['.........S', '.###......', 'Y_____....', '...##_....', '....._....', '.....#....'], '> > > > v v v', 3);
    const r = go(level, { x: 1, y: 1, o: 'X', n: 3 }, 'down');
    expect(r.motions.map((m) => m.kind)).toEqual(['ride', 'ride']);
    expect(r.state.block).toEqual({ x: 3, y: 3, o: 'X', n: 3 });
  });

  it('lets shapes into water levels, but keeps stones with the normal block', () => {
    expect(waterErrors(shaped(['S#...', 'Y__#G'], '> >', 3))).toEqual([]);
    expect(waterErrors(parseLevel(['S#c..', 'Y__#G'], [], 0, 2, [], [], parseFlows('> >')))).toEqual([]);
    expect(stoneErrors(shaped(['S#B..', 'Y__#G'], '> >', 3)).join(' ')).toContain('normal block');
  });
});

// Belts with water (2026-11-29, batch 4): a belt is to water as a launch pad is, in the motion loop.
describe('belts and water', () => {
  it('a push that leaves the block wholly on water rides at once', () => {
    const level = lv(['Y____#', '..^^..', '..##.S'], '>*4');
    // Lying along row 2, roll north onto the two belts: pushed north, lengthwise onto the river, carried east.
    const r = step(level, { ...initialState(level), block: { x: 2, y: 2, o: 'X' } }, 'up');
    expect(r.motions.map((m) => m.kind)).toEqual(['push', 'ride']);
    expect(r.state.block).toEqual({ x: 4, y: 0, o: 'X' });
  });

  it('a ride that ends on a belt is pushed', () => {
    const level = lv(['Y___v.', '.#..#.', '.#...S'], '>*3');
    // Lying north-south, roll north: standing on the water, carried east onto the belt, pushed south.
    const r = step(level, { ...initialState(level), block: { x: 1, y: 1, o: 'Y' } }, 'up');
    expect(r.motions.map((m) => m.kind).slice(-2)).toEqual(['ride', 'push']);
    expect(r.state.block).toEqual({ x: 4, y: 1, o: 'S' });
  });

  it('a belt pushes once per move, even after a ride', () => {
    const level = lv(['Y__v..', '.^.v..', '.#.#.S'], '>*2');
    // Standing south of the belt, roll north: lying on (1,0)-(1,1), half on water and half on a belt, so neither acts.
    const r = step(level, { ...initialState(level), block: { x: 1, y: 2, o: 'S' } }, 'up');
    expect(r.motions).toEqual([]);
    const cube = parseLevel(['Y__v..', '.^.#..', '.#...S'], [], 0, 1, [], [], parseFlows('>*2'));
    // The cube is pushed north onto the river, rides east onto the south belt, and stays: one push a move.
    const r3 = step(cube, { ...initialState(cube), block: { x: 1, y: 2, o: 'S', n: 1 } }, 'up');
    expect(r3.motions.map((m) => m.kind)).toEqual(['push', 'ride']);
    expect(r3.state.block).toMatchObject({ x: 3, y: 0, o: 'S' });
  });

  it('validation lets belts into water levels and keeps them from stones', () => {
    expect(waterErrors(lv(['Y____#', '..^^..', '..##.S'], '>*4'))).toEqual([]);
    const stoned = parseLevel(['Y___#', '.^B.S'], [], 0, 2, [], [], parseFlows('>*3'));
    expect(stoneErrors(stoned).join(' ')).toMatch(/stones only mix/);
  });
});

// Tubes with water (2026-11-29, batch 4).
describe('tubes and water', () => {
  const cubes = (rows: string[], flow: string) => parseLevel(rows, [], 0, 1, [], [], parseFlows(flow));
  const crossing = () => cubes(['...Y...', 'S==_...', '..._...', '..._...', '...#...'], 'v*3');
  it('a cube slid out of a tube onto water rides on in the same move', () => {
    const level = crossing();
    const r = step(level, initialState(level), 'right');
    expect(r.motions.map((m) => m.kind)).toEqual(['slide', 'ride']);
    expect(r.state.block).toMatchObject({ x: 3, y: 4, o: 'S' });
  });

  it('a ride takes whatever fits into a tube: a cube rides through, onto the next stream', () => {
    // The first stream runs east into the tube; the second, past its far end, runs south.
    const level = cubes(['Y___==_.', '.S....v.', '......#.'].map((r) => r.replace('v', '_')), '>*3 v v');
    const r = step(level, initialState(level), 'up');
    expect(r.motions.map((m) => m.kind)).toEqual(['ride', 'slide', 'ride']);
    expect(r.state.block).toMatchObject({ x: 6, y: 2, o: 'S' });
  });

  it('a block lying along a tube rides in and shoots out wholly past the far end; standing, it is held', () => {
    const level = lv(['Y____==___#', '.###.......', '..S........'], '>*4 >*3');
    // Lying east-west on (1,1)-(2,1), roll north onto the stream: carried into the tube, through, and out
    // onto the far stream, which carries it until half on the bank.
    const lying = step(level, { ...initialState(level), block: { x: 1, y: 1, o: 'X' } }, 'up');
    expect(lying.motions.map((m) => m.kind)).toEqual(['ride', 'slide', 'ride']);
    expect(lying.state.block).toEqual({ x: 9, y: 0, o: 'X' });
    // Lying north-south on (2,1)-(2,2), roll north: standing on the stream, carried to the tube and held.
    const standing = step(level, { ...initialState(level), block: { x: 2, y: 1, o: 'Y' } }, 'up');
    expect(standing.state.block).toEqual({ x: 4, y: 0, o: 'S' });
    expect(standing.held?.map((h) => [h.x, h.y])).toEqual([[5, 0]]);
  });

  it('validation lets tubes into water levels', () => {
    expect(waterErrors(crossing())).toEqual([]);
  });
});
