import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { traceLight } from '../src/game/beams';
import { initialState, step } from '../src/game/rules';
import { Tile } from '../src/game/types';
import { crystalSheet } from '../src/levels/sheet';

const lit = (rows: string[], light: string) => {
  const level = lightLevel(parseLevel(rows), light);
  const s = initialState(level);
  return { level, s, light: traceLight(level, s.block, s.bridges, level.bridgesOn) };
};

describe('the crystal world: beams (World 11, settled 2026-12-21)', () => {
  it('reads the light line, and writes it back', () => {
    const level = lightLevel(parseLevel(['`#`#`', '#S#`#', '`####']), 'e> r1 /0 p^2 w');
    expect(level.tiles.filter((t) => t >= Tile.Emitter)).toEqual([Tile.Emitter, Tile.Receiver, Tile.Mirror, Tile.Prism, Tile.CrystalWall]);
    expect(formatLight(level)).toBe('e> r1 /0 p^2');
    expect(() => lightLevel(parseLevel(['`S#']), 'e> r0')).toThrow('2 entries for 1');
    expect(() => lightLevel(parseLevel(['`S#']), 'q')).toThrow("'q'");
  });

  it('a beam lights a receiver, and a receiver holds its color while lit', () => {
    const { s, light } = lit(['`###`', '#S###', '..H..'], 'e> r0');
    expect(light.lit).toBe(1);
    expect(s.bridges & 1).toBe(1);
  });

  it('a standing block casts a shadow; lying, the beam runs over it', () => {
    const { level, s, light } = lit(['`#S#`', '#####', '#####'], 'e> r0');
    expect(light.lit).toBe(0);
    expect(light.runs[0]).toMatchObject({ x0: 0, x1: 1.5 });
    const lying = step(level, s, 'down').state;
    expect(lying.bridges & 1).toBe(1);
  });

  it('a raised wall stops a beam; a mirror turns it; a fixed one crosses a gap', () => {
    expect(lit(['`#K#`', '#S###'], 'e> r0').light.lit).toBe(0);
    // Into `/` going east, out north, over a gap, to the receiver.
    expect(lit(['####`', '####.', '`###`', 'S####'], 'r0 e> /').light.lit).toBe(1);
    expect(lit(['####`', '####.', '`###`', 'S####'], 'r0 e> \\').light.lit).toBe(0);
  });

  it('a prism splits a beam into its back, and merges two into its sides as one strong beam', () => {
    const split = lit(['###`##', '######', '`##`##', '######', '###`#S'], 'r0 e> p> r1').light;
    expect(split.lit).toBe(3);
    expect(split.splits).toHaveLength(1);
    const merge = lit(['###`###', '#######', '`##`##`', 'S######'], 'r0 e> p^ e<').light;
    expect(merge.lit).toBe(1);
    expect(merge.runs.filter((r) => r.strong)).toHaveLength(1);
    // One side alone: it stops in the prism.
    expect(lit(['###`###', '#######', '`##`###', 'S######'], 'r0 e> p^').light.lit).toBe(0);
  });

  it("a switch color turns its mirror: one receiver's light aims the next beam", () => {
    // Orange lit turns the mirror to `\`, sending the lower beam south to the purple receiver.
    const { s } = lit(['`###`', '#####', '`#`##', '##`##', 'S####'], 'e> r0 e> /0 r1');
    expect(s.bridges & 3).toBe(3);
  });

  it('the tile sheet: lying down in the top beam sets off the chain', () => {
    const level = crystalSheet();
    const s = initialState(level);
    // Standing in the beam: orange and purple dark, blue lit by the split, red by the merge.
    expect(s.bridges).toBe(0b1100);
    // Lying down: orange, then purple; blue goes dark, its wall cuts the merge, and red goes dark too.
    expect(step(level, s, 'down').state.bridges).toBe(0b0011);
  });
});
