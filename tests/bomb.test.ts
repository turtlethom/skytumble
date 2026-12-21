import { describe, expect, it } from 'vitest';
import { buryLevel, formatBuried, formatFlows, formatLevel, parseFlows, parseLevel } from '../src/game/ascii';
import { fusesHeld, holed, initialState, step, unburied } from '../src/game/rules';
import { findLevel } from '../src/levels';
import { solve, stateKey } from '../src/game/solver';
import { Level, State, Tile } from '../src/game/types';
import { bombErrors } from '../src/levels/validate';

/** The How To Play scene: lying across the fuse presses it. */
const scene = (): Level => parseLevel(['SF##Z#G', '....N..']);

describe('the bomb (the mine, the fuse a press)', () => {
  it('parses a bomb, fuse switches and cracked walls, and prints them back', () => {
    const level = parseLevel(['SNF#F', 'Z#Z#G']);
    expect(level.bomb).toEqual({ x: 1, y: 0 });
    expect(level.cracks).toEqual([{ x: 0, y: 1 }, { x: 2, y: 1 }]);
    expect(level.tiles[2]).toBe(Tile.Fuse);
    expect(formatLevel(level)).toBe('SNF#F\nZ#Z#G');
    expect(initialState(level).bomb).toEqual({ x: 1, y: 0 });
  });

  it('the standing block kicks it like a stone; a lying block bumps; it never goes onto a fuse', () => {
    const level = parseLevel(['SN###', '#####']);
    const r = step(level, initialState(level), 'right');
    expect(r.bombNudged).toEqual({ from: { x: 1, y: 0 }, to: { x: 2, y: 0 }, lost: false });
    expect(r.state.bomb).toEqual({ x: 2, y: 0 });
    expect(r.state.block).toEqual({ x: 0, y: 0, o: 'S' });
    const wide = parseLevel(['S#N##']);
    const lying: State = { ...initialState(wide), block: { x: 0, y: 0, o: 'X' } };
    expect(step(wide, lying, 'right').outcome).toBe('bump');
    const fuse = parseLevel(['SNF#']);
    expect(step(fuse, initialState(fuse), 'right').outcome).toBe('bump');
  });

  it('kicked into a gap it is lost for good; a dispense button raises a fresh one out of the hatch', () => {
    const level = parseLevel(['#SN.', '.)..', '.#..']);
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('ok');
    expect(r.bombNudged?.lost).toBe(true);
    expect(r.bombDrop).toBeUndefined();
    expect(r.state.bomb).toBeUndefined();
    // Lying down onto the button: a crate rises in the hatch.
    const press = step(level, r.state, 'down');
    expect(press.dispensed).toEqual([{ x: 1, y: 1 }]);
    expect(press.bombDrop).toEqual({ x: 2, y: 0 });
    expect(press.state.bomb).toEqual({ x: 2, y: 0 });
    // Pressed again with a crate out, nothing rises.
    const back = step(level, press.state, 'up');
    const again = step(level, back.state, 'down');
    expect(again.dispensed).toEqual([{ x: 1, y: 1 }]);
    expect(again.bombDrop).toBeUndefined();
  });

  it('an empty hatch starts with no crate; a stone resting on the hatch keeps the button from raising one', () => {
    const level = parseLevel(['S#}', ')##', '###']);
    expect(level.bombEmpty).toBe(true);
    expect(formatLevel(level)).toBe('S#}\n)##\n###');
    expect(initialState(level).bomb).toBeUndefined();
    // Lying down onto the button: up out of the hatch, unless a stone stands on it.
    expect(step(level, initialState(level), 'down').bombDrop).toEqual({ x: 2, y: 0 });
    const blocked = step(level, { ...initialState(level), stones: [2] }, 'down');
    expect(blocked.dispensed).toEqual([{ x: 0, y: 1 }]);
    expect(blocked.bombDrop).toBeUndefined();
    expect(bombErrors(parseLevel(['S#}', '#F#']))).toContain('an empty hatch with no dispense button: no crate ever comes');
    expect(bombErrors(parseLevel(['S#)#G']))).toContain('dispense buttons with no hatch for a crate (N or })');
  });

  it('a press: the move that brings the block onto a fuse sets the bomb off, in that move', () => {
    const level = scene();
    const on = step(level, initialState(level), 'right');
    expect(on.fused).toEqual([{ x: 1, y: 0 }]);
    expect(on.blast).toMatchObject({ x: 4, y: 1, opened: [{ x: 4, y: 0 }], shattered: [] });
    expect(on.blast?.launch).toBeUndefined();
    expect(on.state.opened).toBe(1);
    expect(on.state.block).toEqual({ x: 1, y: 0, o: 'X' });
    // Spent, it doesn't come back by itself; stepping off sets nothing off.
    expect(on.state.bomb).toBeUndefined();
    const off = step(level, on.state, 'right');
    expect(off.fused).toBeUndefined();
    expect(off.blast).toBeUndefined();
    expect(solve(level)!.moves.length).toBe(4);
  });

  it('a stone nudged onto a fuse presses it; resting there, it sets nothing off again', () => {
    const level = parseLevel(['SBF###', '#####N']);
    const onto = step(level, initialState(level), 'right');
    expect(onto.nudged?.to).toEqual({ x: 2, y: 0 });
    expect(onto.fused).toEqual([{ x: 2, y: 0 }]);
    expect(onto.blast).toMatchObject({ x: 5, y: 1 });
    expect(fusesHeld(level, onto.state)).toEqual([2]);
    // The block walks about: the stone stays on the fuse, and the fresh bomb waits.
    const walk = step(level, onto.state, 'down');
    expect(walk.fused).toBeUndefined();
    expect(walk.blast).toBeUndefined();
  });

  it('pressing a fuse beside the bomb throws the block away from it, by a pad flight', () => {
    const level = parseLevel(['######NF######', '##############', '#######S######']);
    const r = step(level, initialState(level), 'up');
    expect(r.outcome).toBe('ok');
    expect(r.fused).toEqual([{ x: 7, y: 0 }]);
    expect(r.blast?.launch).toBe('right');
    expect(r.rolled).toEqual({ x: 7, y: 0, o: 'Y' });
    expect(r.motions[r.motions.length - 1]?.kind).toBe('fly');
    expect(r.state.block.x).toBeGreaterThan(7);
  });

  it('thrown over nothing, the block falls', () => {
    const level = parseLevel(['NF', '##', '#S']);
    const r = step(level, initialState(level), 'up');
    expect(r.blast?.launch).toBe('right');
    expect(r.outcome).toBe('fall');
  });

  it('the solver keeps the bomb and the open walls in its states, never a fuse', () => {
    const level = scene();
    const s = initialState(level);
    expect(stateKey(level, s)).not.toBe(stateKey(level, { ...s, bomb: { x: 5, y: 1 } }));
    expect(stateKey(level, s)).not.toBe(stateKey(level, { ...s, opened: 1 }));
  });

  it('validation: one floor, the phase-1 pieces only, and a fuse to set it off', () => {
    expect(bombErrors(parseLevel(['SNF#G']))).toEqual([]);
    expect(bombErrors(parseLevel(['SN##G']))).toContain('a bomb with no fuse switch, slinger or mine to set it off');
    // Mines can set a crate off: a level with mines needs no fuse (Powder Train).
    expect(bombErrors(parseLevel(['S}(##G', '#)###.']))).toEqual([]);
    expect(bombErrors(parseLevel(['S#F#G']))).toContain('fuse switches with no bomb to set off');
    expect(bombErrors(parseLevel(['SNF~G']))[0]).toMatch(/only mixes/);
  });
});

/** A slinger level: `flows` in reading order give each `l` its way. */
const sling = (rows: string[], flow: string): Level => parseLevel(rows, [], 0, 2, [], [], parseFlows(flow));

describe('the slinger (the mine, phase 2)', () => {
  it('parses a slinger with its way from the flow line, and prints it back', () => {
    const level = sling(['SNl#G'], '>');
    expect(level.tiles[2]).toBe(Tile.Slinger);
    expect(level.groups[2]).toBe(3);
    expect(formatLevel(level)).toBe('SNl#G');
    expect(formatFlows(level)).toBe('>');
    expect(() => sling(['SNl#G'], '')).toThrow(/slinger at 2,0 needs an arrow/);
    expect(bombErrors(level)).toEqual([]);
    expect(bombErrors(sling(['S#l#G'], '>'))).toContain('slingers with no bomb to fling');
  });

  it('a bomb kicked in flies its way over gaps, lowered walls and stones, and tunnels rubble 3×1', () => {
    const level = sling(['........ZZ', '#SNl.hB.ZZ#G', '........ZZ'], '>');
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('ok');
    expect(r.bombNudged).toEqual({ from: { x: 2, y: 1 }, to: { x: 3, y: 1 }, lost: false });
    expect(r.fling).toEqual({ from: { x: 3, y: 1 }, to: { x: 8, y: 1 }, dir: 'right', end: 'rubble' });
    expect(r.blast?.tunnel).toBe('right');
    expect(r.blast?.opened.map((c) => `${c.x},${c.y}`).sort()).toEqual(['8,0', '8,1', '8,2']);
    // Rubble only: the stone in its way is flown over and stays.
    expect(r.state.stones).toEqual([1 * 12 + 6]);
    expect(r.bombDrop).toBeUndefined();
    expect(r.state.block).toEqual({ x: 1, y: 1, o: 'S' });
  });

  it('from whichever side it comes in: kicked against its way, it flies back at the block, blasts and throws it on', () => {
    // Flung on west, over the gap and off the map: lost.
    const level = sling(['......#lNS'], '<');
    const r = step(level, initialState(level), 'left');
    expect(r.fling).toEqual({ from: { x: 7, y: 0 }, to: { x: -1, y: 0 }, dir: 'left', end: 'lost' });
    // Flung east, back over the cell the bomb left: it stops beside the block and blasts.
    const hit = sling(['#######lNS#'], '>');
    const h = step(hit, initialState(hit), 'left');
    expect(h.fling).toEqual({ from: { x: 7, y: 0 }, to: { x: 8, y: 0 }, dir: 'right', end: 'block' });
    expect(h.blast?.launch).toBe('right');
    // Thrown east off the board's edge: a fall.
    expect(h.outcome).toBe('fall');
  });

  it('it blows up against a wall it hits, over the tile before, floor or not; off the map it is lost', () => {
    // The user, 2026-12-20: a crate flung into a wall goes off. The wall stays; rubble and stones beside go.
    const level = sling(['SNl.#oH', '#####Z#', '#######'], '>');
    const r = step(level, initialState(level), 'right');
    expect(r.fling).toEqual({ from: { x: 2, y: 0 }, to: { x: 5, y: 0 }, dir: 'right', end: 'wall' });
    expect(r.state.bomb).toBeUndefined();
    expect(r.pressed).toEqual([]);
    expect(r.blast?.opened).toEqual([{ x: 5, y: 1 }]);
    expect(r.state.opened).toBe(1);
    // Over a gap it blows up in mid-air, and a stone under it shatters with it.
    const air = sling(['SNl..K', '####B#'], '>');
    const a = step(air, initialState(air), 'right');
    expect(a.fling).toMatchObject({ to: { x: 4, y: 0 }, end: 'wall' });
    expect(a.blast?.shattered).toEqual([{ x: 4, y: 1 }]);
    const over = sling(['SNl#BK', '######'], '>');
    expect(step(over, initialState(over), 'right').blast?.shattered).toEqual([{ x: 4, y: 0 }]);
    const off = sling(['SNl..'], '>');
    const o = step(off, initialState(off), 'right');
    expect(o.fling?.end).toBe('lost');
    expect(o.state.bomb).toBeUndefined();
    // Something right in front of it: the kick bumps.
    const blocked = sling(['SNlH#'], '>');
    expect(step(blocked, initialState(blocked), 'right').outcome).toBe('bump');
  });

  it('the block and stones bump it, and the solver tells a flung bomb\'s tunnel apart', () => {
    const level = sling(['S#l#G'], '>');
    const lying: State = { ...initialState(level), block: { x: 0, y: 0, o: 'S' } };
    expect(step(level, lying, 'right').outcome).toBe('bump');
    const stone = sling(['SBl#', '##N#'], '>');
    expect(step(stone, initialState(stone), 'right').outcome).toBe('bump');
    // The way to the goal is behind rubble only the fling opens.
    const tunnel = sling(['#S##ZZZ##G', '#####.....', '#####.....', '.###Nl....'], '^');
    const sol = solve(tunnel)!;
    expect(sol.moves.length).toBe(11);
  });
});

describe('the minefield (mines that blow out the floor)', () => {
  it('parses a mine, and prints it back', () => {
    const level = parseLevel(['S#(#G']);
    expect(level.mines).toEqual([{ x: 2, y: 0 }]);
    expect(level.tiles[2]).toBe(Tile.Mine);
    expect(formatLevel(level)).toBe('S#(#G');
  });

  it('the block on a mine falls with it, and its cross is a hole', () => {
    const level = parseLevel(['S#(#G']);
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('fall');
    expect(r.mines?.map((b) => [b.x, b.y])).toEqual([[2, 0]]);
    expect(r.mines?.[0].holes).toEqual([{ x: 2, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 0 }]);
    expect(holed(level, r.state).tiles.slice(0, 5)).toEqual([Tile.Floor, Tile.Empty, Tile.Empty, Tile.Empty, Tile.Goal]);
  });

  it('a stone nudged onto one sets off a chain; the goal stays, and the holes are for good', () => {
    const level = parseLevel(['SB(((#G', '#######']);
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('ok');
    expect(r.mines?.map((b) => b.x)).toEqual([2, 3, 4]);
    expect(r.state.blown).toBe(0b111);
    expect(r.sank).toEqual([{ x: 2, y: 0 }]);
    const board = holed(level, r.state);
    expect([1, 2, 3, 4, 5].map((x) => board.tiles[x])).toEqual(Array(5).fill(Tile.Empty));
    expect(board.tiles[6]).toBe(Tile.Goal);
    // A move later the holes are still there, and the solver tells the boards apart.
    const next = step(level, r.state, 'down');
    expect(next.state.blown).toBe(0b111);
    expect(stateKey(level, next.state)).not.toBe(stateKey(level, { ...next.state, blown: 0 }));
  });

  it('the crate kicked onto a mine goes off with it; the hatch is never blown out', () => {
    const level = parseLevel(['SN(##', '#####']);
    const r = step(level, initialState(level), 'right');
    expect(r.mines?.map((b) => [b.x, b.y])).toEqual([[2, 0]]);
    expect(r.state.bomb).toBeUndefined();
    // The dispenser is never blown out.
    expect(holed(level, r.state).tiles[1]).toBe(Tile.Floor);
  });

  it('a mine blast sets off the crate in its reach; a blast throws the block, as the crate does', () => {
    const level = parseLevel(['SB(N#', '#####']);
    const r = step(level, initialState(level), 'right');
    expect(r.mines?.map((b) => [b.x, b.y, !!b.holes])).toEqual([[2, 0, true], [3, 0, false]]);
    expect(r.state.bomb).toBeUndefined();
    // Fuse Line: the chain down the line ends in a throw east, over the gap.
    const line = findLevel('minelab-11')!.level;
    let at = initialState(line);
    const results = solve(line)!.moves.map((d) => {
      const x = step(line, at, d);
      at = x.state;
      return x;
    });
    const thrown = results.find((x) => x.mines?.some((b) => b.launch));
    expect(thrown?.mines?.length).toBe(7);
    expect(thrown?.blast).toMatchObject({ x: 1, y: 1 });
    expect(thrown?.mines?.find((b) => b.launch)?.launch).toBe('right');
  });

  it('validates the minefield: cracked walls a mine opens need no crate', () => {
    expect(bombErrors(parseLevel(['SB(Z#G']))).toEqual([]);
    expect(bombErrors(parseLevel(['S##Z#G']))).toContain('cracked walls with no bomb or mine to open them');
  });
});

describe('the charge (an island that drops whole)', () => {
  /** Stand up onto the fuse beside the charge: thrown west to the first island, and the far island drops. */
  const outAndBack = (row0 = '###...F/') => parseLevel([row0, 'G.....#.', '......#.', '......S.']);
  const run = (level: Level, moves: ('up' | 'down' | 'left' | 'right')[]) => {
    let s = initialState(level);
    let r!: ReturnType<typeof step>;
    for (const d of moves) {
      r = step(level, s, d);
      s = r.state;
    }
    return r;
  };

  it('parses a charge, and prints it back', () => {
    const level = outAndBack();
    expect(level.charges).toEqual([{ x: 7, y: 0 }]);
    expect(level.tiles[7]).toBe(Tile.Charge);
    expect(formatLevel(level).split('\n')[0]).toBe('###...F/');
  });

  it('a fuse pressed on its island sets it off: the block beside it is thrown clear, and the whole island drops', () => {
    const level = outAndBack();
    const r = run(level, ['up', 'up']);
    expect(r.outcome).toBe('ok');
    expect(r.fused).toEqual([{ x: 6, y: 0 }]);
    expect(r.mines).toMatchObject([{ x: 7, y: 0, charge: true, launch: 'left' }]);
    expect(r.mines?.[0].holes?.length).toBe(5);
    expect(r.state.block).toEqual({ x: 1, y: 0, o: 'X' });
    expect(r.state.dropped).toEqual([6, 7, 14, 22, 30]);
    const board = holed(level, r.state);
    expect([6, 7, 14, 22, 30].map((i) => board.tiles[i])).toEqual(Array(5).fill(Tile.Empty));
    // The solver tells the dropped island apart.
    expect(stateKey(level, r.state)).not.toBe(stateKey(level, { ...r.state, dropped: undefined }));
  });

  it('a block on the island but not beside the charge falls with it', () => {
    const r = run(parseLevel(['###...F#/', 'G.....#..', '......#..', '......S..']), ['up', 'up']);
    expect(r.outcome).toBe('fall');
    expect(r.state.dropped).toEqual([6, 7, 8, 15, 24, 33]);
  });

  it('a fuse on another island leaves it; a blast reaching it sets it off, and stones and the crate on the island are lost', () => {
    const apart = parseLevel(['S#F../##', '###......']);
    const r = step(apart, { ...initialState(apart), block: { x: 0, y: 0, o: 'X' } }, 'right');
    expect(r.fused).toEqual([{ x: 2, y: 0 }]);
    expect(r.mines).toBeUndefined();
    // A mine set off beside it: the chain reaches the charge, whose island takes the stone with it.
    const chain = parseLevel(['SB(/#B', '......', 'G#####']);
    const c = step(chain, initialState(chain), 'right');
    expect(c.mines?.map((b) => [b.x, b.charge ?? false])).toEqual([[2, false], [3, true]]);
    expect(c.state.dropped).toEqual([3, 4, 5]);
    expect(c.state.stones).toEqual([]);
    expect(c.sank).toEqual([{ x: 2, y: 0 }, { x: 5, y: 0 }]);
  });

  it('a stone can start on a held switch (`\\`), holding from the start; dropped with its island, the switch lets go', () => {
    const level = parseLevel(['SB(/#\\', '......', 'G##h##']);
    expect(level.stones).toEqual([{ x: 1, y: 0 }, { x: 5, y: 0 }]);
    expect(level.tiles[5]).toBe(Tile.HoldSwitch);
    expect(formatLevel(level).split('\n')[0]).toBe('SB(/#\\');
    expect(initialState(level).bridges & 1).toBe(1);
    // The stone nudged onto the mine: the chain drops the charge's island, the held switch and its stone with it.
    const r = step(level, initialState(level), 'right');
    expect(r.state.dropped).toEqual([3, 4, 5]);
    expect(r.state.bridges & 1).toBe(0);
  });

  it('an extended bridge carries the island across; retracted, it is a gap', () => {
    const rows = ['###...F/0#', 'G.....#...', '......#...', '......S...'];
    expect(run(parseLevel(rows, [], 1), ['up', 'up']).state.dropped).toEqual([6, 7, 8, 9, 16, 26, 36]);
    expect(run(parseLevel(rows, [], 0), ['up', 'up']).state.dropped).toEqual([6, 7, 16, 26, 36]);
  });

  it('validation: the goal, the hatch and a wall no switch moves stay off its widest island', () => {
    expect(bombErrors(outAndBack())).toEqual([]);
    const goal = parseLevel(['###...F/0G', 'S.........']);
    expect(bombErrors(goal).join()).toMatch(/can drop the goal at 9,0/);
    expect(bombErrors(parseLevel(['S#..F/K#G'])).join()).toMatch(/wall no switch moves/);
    expect(bombErrors(parseLevel(['S#..F/N.G'])).join()).toMatch(/hatch/);
  });
});

describe('buried pieces (World 10, phase 3: a switch or fuse under rubble)', () => {
  const walk = (level: Level, moves: ('up' | 'down' | 'left' | 'right')[]) => {
    let s: State = initialState(level);
    return moves.map((d) => {
      const r = step(level, s, d);
      s = r.state;
      return r;
    });
  };

  it('reads and writes a buried: line, one entry per cracked wall in reading order', () => {
    const level = buryLevel(parseLevel(['SZ#Z#ZN', '#F#####']), '- O2 F');
    expect(level.cracks!.map((c) => c.under)).toEqual([undefined, { tile: Tile.HoldSwitch, group: 2 }, { tile: Tile.Fuse, group: -1 }]);
    expect(formatBuried(level)).toBe('- O2 F');
    expect(formatBuried(buryLevel(parseLevel(['SZ#Z#ZN']), 'o1'))).toBe('o1');
    expect(() => buryLevel(parseLevel(['SZ#']), '- o0')).toThrow(/2 entries for 1/);
    expect(() => buryLevel(parseLevel(['SZ#']), 'q1')).toThrow(/not -, F/);
    expect(() => buryLevel(parseLevel(['SZ#']), 'F2')).toThrow(/not -, F/);
  });

  it('stands as rubble until a blast opens it, then is its piece for good: a switch pressed after', () => {
    const level = buryLevel(parseLevel(['S#F#ZN', '######', '0.....', '0.....', 'G.....']), 'o0');
    expect(holed(level, initialState(level)).tiles[4]).toBe(Tile.Cracked);
    // Lie onto the fuse: the crate's blast opens the rubble; the switch under it isn't pressed by the blast.
    const [fuse, stand, press] = walk(level, ['right', 'right', 'right']);
    expect(fuse.blast?.opened).toEqual([{ x: 4, y: 0 }]);
    expect(fuse.state.bridges).toBe(0);
    expect(holed(level, fuse.state).tiles[4]).toBe(Tile.SoftSwitch);
    expect(stand.state.block).toEqual({ x: 3, y: 0, o: 'S' });
    expect(press.pressed).toEqual([{ x: 4, y: 0 }]);
    expect(press.state.bridges).toBe(1);
    expect(solve(level)!.moves.length).toBe(9);
    // The plain level's tiles are untouched: the uncovering lives in the state.
    expect(level.tiles[4]).toBe(Tile.Cracked);
    expect(unburied(level).tiles[4]).toBe(Tile.SoftSwitch);
  });

  it('a held switch holds only once uncovered, while something rests on it', () => {
    const level = buryLevel(parseLevel(['S#F#ZN', '######', 'H.....']), 'O0');
    const [, , on, off] = walk(level, ['right', 'right', 'right', 'left']);
    expect(on.state.bridges).toBe(1);
    expect(off.state.bridges).toBe(0);
  });

  it('an uncovered fuse waits for something to come onto it, and survives the blast', () => {
    // A stone nudged onto a mine: the blast opens the rubble over a fuse beside it, which doesn't fire.
    const level = buryLevel(parseLevel(['.SB(..', '.##Z..', '.###.N']), 'F');
    const r = step(level, initialState(level), 'right');
    expect(r.mines?.[0].opened).toEqual([{ x: 3, y: 1 }]);
    expect(r.fused).toBeUndefined();
    expect(holed(level, r.state).tiles[1 * 6 + 3]).toBe(Tile.Fuse);
  });

  it('counts as its switch in validation, and needs a blast to open it', () => {
    expect(bombErrors(unburied(buryLevel(parseLevel(['S#ZK#G']), 'o0'))).join()).toMatch(/no crate, mine or charge/);
    expect(bombErrors(unburied(buryLevel(parseLevel(['S#F#ZN', '######', 'H....G']), 'o0')))).toEqual([]);
  });
});
