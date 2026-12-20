import { describe, expect, it } from 'vitest';
import { formatFlows, formatLevel, parseFlows, parseLevel } from '../src/game/ascii';
import { fusesHeld, initialState, step } from '../src/game/rules';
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

  it('kicked into a gap it is lost, and a fresh one drops in at its start once that is clear', () => {
    const level = parseLevel(['#SN.']);
    const r = step(level, initialState(level), 'right');
    expect(r.outcome).toBe('ok');
    expect(r.bombNudged?.lost).toBe(true);
    expect(r.bombDrop).toEqual({ x: 2, y: 0 });
    expect(r.state.bomb).toEqual({ x: 2, y: 0 });
  });

  it('a press: the move that brings the block onto a fuse sets the bomb off, in that move', () => {
    const level = scene();
    const on = step(level, initialState(level), 'right');
    expect(on.fused).toEqual([{ x: 1, y: 0 }]);
    expect(on.blast).toMatchObject({ x: 4, y: 1, opened: [{ x: 4, y: 0 }], shattered: [] });
    expect(on.blast?.launch).toBeUndefined();
    expect(on.state.opened).toBe(1);
    expect(on.state.block).toEqual({ x: 1, y: 0, o: 'X' });
    // A fresh bomb at the start, at once (its start is clear); stepping off sets nothing off.
    expect(on.state.bomb).toEqual({ x: 4, y: 1 });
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
    expect(bombErrors(parseLevel(['SN##G']))).toContain('a bomb with no fuse switch to set it off and no slinger to fling it');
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
    expect(r.bombDrop).toEqual({ x: 2, y: 1 });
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

  it('a raised wall stops it dead on the tile before; a soft switch there is pressed; off the map it is lost', () => {
    const level = sling(['SNl.#oH', '#######'], '>');
    const r = step(level, initialState(level), 'right');
    expect(r.fling).toEqual({ from: { x: 2, y: 0 }, to: { x: 5, y: 0 }, dir: 'right', end: 'stop' });
    expect(r.state.bomb).toEqual({ x: 5, y: 0 });
    expect(r.pressed).toEqual([{ x: 5, y: 0 }]);
    const off = sling(['SNl..'], '>');
    const o = step(off, initialState(off), 'right');
    expect(o.fling?.end).toBe('lost');
    expect(o.state.bomb).toEqual({ x: 1, y: 0 });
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
