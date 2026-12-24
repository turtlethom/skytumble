import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { traceLight } from '../src/game/beams';
import { initialState, step } from '../src/game/rules';
import { Tile } from '../src/game/types';
import { crystalSheet } from '../src/levels/sheet';
import { findLevel } from '../src/levels';
import { beamErrors } from '../src/levels/validate';
import { arrived, reachOf } from '../src/render/crystal';
import { crystalLint, flipLight, lightUses } from '../scripts/design/light';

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

  it('an emitter of a switch color starts dark, and each press turns it on and off (the user, 2026-12-23)', () => {
    const level = lightLevel(parseLevel(['`###`', 'So###', '.....'], [1]), 'e>1 r0');
    expect(formatLight(level)).toBe('e>1 r0');
    const s = initialState(level);
    expect(s.bridges & 1).toBe(0);
    const on = step(level, s, 'right');
    expect(on.state.bridges & 3).toBe(3);
    expect(lightUses(level, s, on)).toEqual(['light', 'beam on']);
    const off = step(level, step(level, on.state, 'right').state, 'left');
    expect(off.state.bridges & 3).toBe(0);
  });

  it('light travels: a new beam fills along its bends, and one let through again starts at the cut', () => {
    const { level, light } = lit(['####`', '####.', '`###`', 'S####'], 'r0 e> /');
    const fresh = reachOf(light.runs, [], 5);
    expect(fresh.map((r) => [r.start, r.end])).toEqual([[5, 9], [9, 11]]);
    const cut = traceLight(level, { x: 2, y: 2, o: 'S' }, level.bridgesOn, level.bridgesOn);
    expect(reachOf(light.runs, cut.runs, 5).map((r) => [r.start, r.end])).toEqual([[-1.5, 2.5], [2.5, 4.5]]);
    // Cut before it got there, only what had arrived goes out.
    expect(arrived(light.runs, fresh, 7).map((r) => [r.x1, r.y1])).toEqual([[2, 2], [4, 2]]);
    // The other way round, the dark starts at the block and drains the rest.
    expect(reachOf(cut.runs, light.runs, 0)[0].end).toBeLessThanOrEqual(0);
  });

  it('a standing block casts a shadow; lying, the beam runs over it', () => {
    const { level, s, light } = lit(['`#S#`', '#####', '#####'], 'e> r0');
    expect(light.lit).toBe(0);
    expect(light.runs[0]).toMatchObject({ x0: 0, x1: 1.5 });
    const lying = step(level, s, 'down').state;
    expect(lying.bridges & 1).toBe(1);
  });

  it('a raised wall stops a beam, low stone does not; a mirror turns it; a fixed one crosses a gap', () => {
    // The blue wall is worked by a blue receiver that stays dark, so it's up; one no switch moves is low stone.
    expect(lit(['`#J#`', '#S##`'], 'e> r0 r2').light.lit).toBe(0);
    expect(lit(['`#K#`', '#S###'], 'e> r0').light.lit).toBe(1);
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

  it('validation: one receiver a color, no switch in its color, light that settles', () => {
    const errors = (rows: string[], light: string, switches: number[] = []) => beamErrors(lightLevel(parseLevel(rows, switches), light)).join('; ');
    expect(errors(['`#H#`', '#S##G'], 'e> r1')).toBe('');
    expect(errors(['`##`', '`##`', 'S##G'], 'e> r0 e> r0')).toContain('more than one receiver');
    expect(errors(['`##`', 'So#G'], 'e> r0')).toContain('both a receiver and a switch');
    // Lit, the orange wall rises across its own beam.
    expect(errors(['`#h#`', '#S##G'], 'e> r0')).toContain('never settles');
    // Lit, the orange wall in its own beam sinks: lit stays lit and dark stays dark.
    expect(errors(['`#H#`', '#S##G'], 'e> r0')).toContain('what came before');
    expect(errors(['`##`', 'S##G'], 'r0 r1')).toContain('no emitter');
    for (const id of ['crystallab-01', 'crystallab-02', 'crystallab-03', 'crystallab-04', 'crystallab-05', 'crystallab-06', 'crystallab-07', 'crystallab-08']) expect(beamErrors(findLevel(id)!.level)).toEqual([]);
  });

  it('the design tools: a shadow is a use, an idle light is flagged, and a light line turns over with its board', () => {
    const { level, s } = lit(['`###`', '#S###'], 'e> r0');
    expect(lightUses(level, s, step(level, s, 'up'))).toEqual([]);
    const gate = lightLevel(parseLevel(['...`...', 'S###h#G', '...`...']), 'ev r0');
    const start = step(gate, initialState(gate), 'right').state;
    expect(lightUses(gate, start, step(gate, start, 'right'))).toEqual(['shadow']);
    expect(crystalLint(gate, ['orange'])).toEqual([]);
    expect(crystalLint(lightLevel(parseLevel(['`##`h', '.....', 'S##G.']), 'e> r0'), ['orange']).join()).toContain('always lit');
    expect(flipLight(['`.`', '`..'], 'e^ / r0')).toBe('r0 ev \\');
    expect(flipLight(['`'], 'p^0')).toBeNull();
  });
});
