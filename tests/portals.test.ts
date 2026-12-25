import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { initialState, step } from '../src/game/rules';
import { solve } from '../src/game/solver';
import { Dir, Level, State, Tile } from '../src/game/types';
import { findLevel } from '../src/levels';
import { portalErrors } from '../src/levels/validate';
import { parShut, portalUses } from '../scripts/design/portals';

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

describe('portals', () => {
  it('sends a standing block through to the other ring, and back only once it has rolled off', () => {
    const level = make(['S##`....', '........', '....`##G'], 'o0 o0');
    const r = run(level, 'RRRL');
    expect(r[1].motions.map((m) => m.kind)).toEqual(['warp']);
    expect(r[1].state.block).toEqual({ x: 4, y: 2, o: 'S' });
    expect(portalUses(r[1])).toEqual(['portal']);
    // Rolled off and back onto it: it goes home.
    expect(r[3].state.block).toEqual({ x: 3, y: 0, o: 'S' });
    expect(run(level, 'RRRR')[3].outcome).toBe('win');
    expect(parShut(level, 0)).toBeNull();
  });

  it('is floor to a block lying across a ring', () => {
    const level = make(['S#`#....', '.....`#G'], 'o0 o0');
    const r = run(level, 'R');
    expect(r[0].motions).toEqual([]);
    expect(r[0].state.block).toEqual({ x: 1, y: 0, o: 'X' });
  });

  it('takes a flight that lands upright, straight on', () => {
    const level = make(['S..>>.`...', '..........', '.....`##G.'].map((r) => r.replace('>>', 'RR').replace('S..', 'S##')), 'o0 o0');
    // Lying along the pads at 3-4, it lands standing two past the far one.
    const s = step(level, { ...initialState(level), block: { x: 2, y: 0, o: 'S' } }, 'right');
    expect(s.motions.map((m) => m.kind)).toEqual(['fly', 'warp']);
    expect(s.state.block).toEqual({ x: 5, y: 2, o: 'S' });
    expect(portalUses(s)).toEqual(['portal', 'portal flight']);
  });

  it('takes a stone through, and the stone there corks the pair', () => {
    const level = make(['SB`##....', '.....`##G'], 'o0 o0');
    const r = run(level, 'R');
    expect(r[0].nudged).toMatchObject({ to: { x: 5, y: 1 }, through: { x: 2, y: 0 }, lost: false });
    expect(r[0].state.stones).toEqual([14]);
    expect(portalUses(r[0])).toEqual(['stone portal']);
    // Two stones: the second finds the way shut, and rests on the ring.
    const two = make(['##.....', 'S#B`...', '..B....', '....`#G'], 'o0 o0');
    const corked: State = { ...initialState(two), stones: [25], block: { x: 0, y: 1, o: 'S' } };
    const s = step(two, { ...corked, block: { x: 1, y: 1, o: 'X' } }, 'right');
    expect(s.state.block).toEqual({ x: 3, y: 1, o: 'S' });
    expect(s.corked).toEqual({ x: 4, y: 3 });
    expect(s.motions).toEqual([]);
    const second = step(two, { ...corked, block: { x: 1, y: 1, o: 'S' }, stones: [9, 25] }, 'right');
    expect(second.nudged).toEqual({ from: { x: 2, y: 1 }, to: { x: 3, y: 1 }, lost: false });
  });

  it('comes in pairs, two at most, and writes back as it was read', () => {
    const level = make(['S#``#', '.#``G'], 'o0 o1 o1 o0');
    expect(portalErrors(level)).toEqual([]);
    expect(formatLight(level)).toBe('o0 o1 o1 o0');
    expect(portalErrors(make(['S#`#G'], 'o0'))[0]).toContain('exactly two');
    expect(() => make(['S#`#G'], 'o2')).toThrow(/portal ring/);
  });
});

describe('the portal lab', () => {
  const uses = (id: string) => {
    const level = findLevel(id)!.level;
    let s: State = initialState(level);
    return solve(level)!.moves.flatMap((d) => {
      const r = step(level, s, d);
      s = r.state;
      return portalUses(r);
    });
  };
  it('needs every pair, and each level uses them its own way', () => {
    for (const id of ['portallab-01', 'portallab-02', 'portallab-03']) {
      const { level } = findLevel(id)!;
      for (const pair of new Set(level.tiles.flatMap((t, i) => (t === Tile.Portal ? [level.groups[i]] : [])))) expect(parShut(level, pair)).toBeNull();
    }
    expect(uses('portallab-01')).toEqual(['portal', 'portal']);
    expect(uses('portallab-02')).toHaveLength(5);
    expect(uses('portallab-03')).toContain('stone portal');
  });
});
