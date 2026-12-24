import { explore } from '../scripts/design/explore';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { formatLight, lightLevel, parseLevel } from '../src/game/ascii';
import { beltWay, struckWalls, traceLight } from '../src/game/beams';
import { flightLandings, holed, initialState, paned, step } from '../src/game/rules';
import { solve, stateKey } from '../src/game/solver';
import { type State, Tile } from '../src/game/types';
import { crystalSheet } from '../src/levels/sheet';
import { findLevel, HANDMADE } from '../src/levels';
import { beamErrors } from '../src/levels/validate';
import { arrived, CrystalView, reachOf } from '../src/render/crystal';
import { behindCrystal, behindStart, crystalLint, flipLight, hiddenStands, lightUses } from '../scripts/design/light';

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
    for (const id of ['crystallab-01', 'crystallab-02', 'crystallab-03', 'crystallab-04', 'crystallab-05', 'crystallab-06', 'crystallab-07', 'crystallab-08', 'crystallab-09', 'crystallab-10']) expect(beamErrors(findLevel(id)!.level)).toEqual([]);
  });

  it('a strong beam melts every crystal wall in its line in one move, for good; a shadow in half the merge protects them', () => {
    // Pressing fires both emitters; the merge shines down the middle, through two walls, to the receiver.
    const level = lightLevel(parseLevel(['`..`..`', '.......', '#o#`##G', 'S..`...', '...`...'], [1]), 'e>1 pv e<1 w w r0');
    const s = initialState(level);
    const up = step(level, s, 'up');
    expect(up.state.block.o).toBe('Y');
    const r = step(level, { ...s, block: { x: 0, y: 2, o: 'S' } }, 'right');
    expect(r.melted).toEqual([{ x: 3, y: 2 }, { x: 3, y: 3 }]);
    expect(r.state.melted).toBe(3);
    expect(r.state.bridges & 1).toBe(1);
    expect(holed(level, r.state).tiles[2 * 7 + 3]).toBe(Tile.Floor);
    // The wall stood in the way before, and doesn't now.
    const over = step(level, r.state, 'right');
    expect(over).toMatchObject({ outcome: 'ok', state: { block: { x: 3, y: 2, o: 'S' }, melted: 3 } });
    // The merge off again, the walls stay gone.
    const back = step(level, step(level, r.state, 'left').state, 'right');
    expect(back.state.bridges & 1).toBe(0);
    expect(back.state.melted).toBe(3);
    expect(stateKey(level, r.state)).not.toBe(stateKey(level, { ...r.state, melted: 0 }));
    // An ordinary beam melts nothing, nor does a merge the block stands in half of.
    const half = lightLevel(parseLevel(['`S#`##`', '##.`##G', '##.....']), 'e> pv e< w');
    const shade = initialState(half);
    expect(beamErrors(half)).toEqual([]);
    expect(step(half, shade, 'left').melted).toBeUndefined();
    expect(step(half, shade, 'down').melted).toEqual([{ x: 3, y: 1 }]);
    // With nothing in the light at the start, the wall would be gone before the first move.
    expect(beamErrors(lightLevel(parseLevel(['`##`##`', '##.`##G', 'S#.....']), 'e> pv e< w')).join()).toContain('before the first move');
  });

  it('a struck wall takes every wall touching it along, corners not counted', () => {
    const level = lightLevel(parseLevel(['`..`..`...', '..........', 'So#```#..G', '...#.`....', '....`.....'], [1]), 'e>1 pv e<1 w*5');
    expect(beamErrors(level)).toEqual([]);
    const r = step(level, initialState(level), 'right');
    expect(r.melted).toEqual([{ x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 3 }]);
    expect(holed(level, r.state).tiles[4 * 10 + 4]).toBe(Tile.CrystalWall);
  });

  it('light panes hold under a beam: toward the crystal you can stand and walk on, away from it you fall', () => {
    const walk = lightLevel(parseLevel(['`#`````##', '.S.....#G'], []), 'e> g*5');
    expect(formatLight(walk)).toBe('e> g*5');
    expect(beamErrors(walk)).toEqual([]);
    const at = (block: { x: number; y: number; o: 'S' | 'X' | 'Y' }) => ({ ...initialState(walk), block });
    // Lying along the light, rolling away from the crystal, it stands up on a lit pane...
    const up = step(walk, at({ x: 2, y: 0, o: 'X' }), 'right');
    expect(up).toMatchObject({ outcome: 'ok', state: { block: { x: 4, y: 0, o: 'S' } } });
    // ...and there its shadow has put out the panes beyond, so on is a fall and back is not.
    expect(paned(walk, up.state).tiles.slice(2, 7)).toEqual([Tile.Floor, Tile.Floor, Tile.Floor, Tile.Empty, Tile.Empty]);
    expect(step(walk, up.state, 'right').outcome).toBe('fall');
    expect(step(walk, up.state, 'left').outcome).toBe('ok');
    // A pane no beam is over is a gap.
    expect(step(lightLevel(parseLevel(['`..', 'S``', '..G']), 'e> g*2'), { ...initialState(walk), block: { x: 0, y: 1, o: 'S' } }, 'right').outcome).toBe('fall');
    // A press that puts the light out drops a block still resting on a pane.
    const off = lightLevel(parseLevel(['..o..', '`.`#G', '..S..'], [1]), 'e>1 g');
    const on = { ...initialState(off), bridges: initialState(off).bridges ^ 2, block: { x: 3, y: 1, o: 'X' as const } };
    expect(step(off, on, 'left').state.block).toMatchObject({ o: 'S', x: 2, y: 1 });
    expect(step(off, { ...on, block: { x: 2, y: 1, o: 'S' } }, 'up').outcome).toBe('fall');
  });

  it('the design tools: a shadow is a use, an idle light is flagged, and a light line turns over with its board', () => {
    const { level, s } = lit(['`###`', '#S###'], 'e> r0');
    expect(lightUses(level, s, step(level, s, 'up'))).toEqual([]);
    const gate = lightLevel(parseLevel(['...`...', 'S###h#G', '.......', '.......', '...`...']), 'ev r0');
    const start = step(gate, initialState(gate), 'right').state;
    expect(lightUses(gate, start, step(gate, start, 'right'))).toEqual(['shadow']);
    expect(crystalLint(gate, ['orange'])).toEqual([]);
    expect(crystalLint(lightLevel(parseLevel(['`##`h', '.....', 'S##G.']), 'e> r0'), ['orange']).join()).toContain('always lit');
    // Right behind a tall crystal nothing can be seen: not a tile, nor a gap with floor beside it. A lane running on past reads as whole.
    const behind = (rows: string[]) => crystalLint(lightLevel(parseLevel(rows), 'e> r0'), ['orange']).filter((w) => w.startsWith('HIDDEN'));
    expect(behind(['S#####G', '...`..`'])).toEqual(['HIDDEN: the tile at 3,0 is right behind the emitter at 3,1', 'HIDDEN: the tile at 6,0 is right behind the receiver at 6,1']);
    expect(behind(['S##.##G', '.......', '.......', '...`..`'])).toEqual([]);
    expect(behind(['S##.##G', '...`...', '.......', '......`'])).toEqual(['HIDDEN: the gap at 3,0 is right behind the emitter at 3,1, with floor next to it']);
    expect(behindCrystal(lightLevel(parseLevel(['S.`.G', '..`..', '..`..']), 'g g e^'))).toEqual([]);
    expect(behind(['...`..`', 'S#####G'])).toEqual([]);
    expect(behindCrystal(lightLevel(parseLevel(['..`..', '..`..', 'S...G']), 'pv w'))).toContain('HIDDEN: the prism at 2,0 is right behind the crystal wall at 2,1');
    expect(flipLight(['`.`', '`..'], 'e^ / r0')).toBe('r0 ev \\');
    expect(flipLight(['`'], 'p^0')).toBeNull();
  });

  it('panes sound as they fill and go out, and a beam sounds as it hits the block standing up', () => {
    const level = lightLevel(parseLevel(['`.``````', '..S.....', '..#.....', '..o.....']), 'e> g*6');
    const heard: string[] = [];
    const view = new CrystalView(level, () => Promise.resolve(), (id) => (heard.push(id), () => {}));
    const slab = () => ({ slab: new THREE.Mesh(), mat: new THREE.MeshStandardMaterial() });
    for (let x = 2; x < 8; x++) view.addPane(x, 0, slab());
    let s = initialState(level);
    const go = (state: typeof s, animate = true) => (heard.splice(0), view.sync(state, animate), (s = state), [...heard]);
    view.sync(s);
    view.ignite();
    expect(heard).toEqual(['paneOn']);
    // The light is still on its way: no pane holds yet, and one further along holds later.
    const wait = (x: number) => view.panesAwaited().find((p) => p.cell === x)?.ms ?? 0;
    expect(wait(2)).toBeGreaterThan(50);
    expect(wait(7)).toBeGreaterThan(wait(2));
    // Standing in the beam: it lands on the block, and the panes past it go out.
    const up: typeof s = { ...s, block: { x: 3, y: 0, o: 'S' } };
    expect(go(up)).toEqual(['beamBlocked', 'paneOff']);
    expect(go(up)).toEqual([]);
    expect(go({ ...s, block: { x: 3, y: 0, o: 'X' } })).toEqual(['paneOn']);
    expect(go(up, false)).toEqual([]);
    expect(view.panesAwaited()).toEqual([]);
  });

  // The user, 2026-12-24: "we seriously need to avoid readability issues". Levels built before the rule are left out.
  it('no light level hides a tile or a gap behind a tall crystal', () => {
    const before = Array.from({ length: 10 }, (_, i) => `crystallab-${String(i + 1).padStart(2, '0')}`);
    const levels = HANDMADE.filter((l) => l.level.tiles.includes(Tile.Emitter) && !before.includes(l.id));
    expect(levels.length).toBeGreaterThan(2);
    for (const l of levels) expect([l.id, behindCrystal(l.level)]).toEqual([l.id, []]);
  });

  it('the block never starts in front of a switch, a crystal tile or the goal', () => {
    // Too Soon's first build: the button the level turns on was two tiles behind the block, all but covered.
    expect(behindStart(parseLevel(['x..', '#..', 'S#G'], [1])).join()).toContain('two tiles in front');
    expect(behindStart(parseLevel(['x..', '#..', '#..', 'S#G'], [1]))).toEqual([]);
    for (const l of HANDMADE.filter((q) => /^crystal-/.test(q.id))) expect([l.id, behindStart(l.level)]).toEqual([l.id, []]);
  });

  it('no light pane the solution stands on is behind a crystal', () => {
    // In Your Own Light's first build: its last pane was right behind the crystal the lane ran into.
    const first = lightLevel(parseLevel(['.....`.....', '.###0`.....', '.###0`.....', '.#.##`h#...', '.#...`0#...', '.x...###...', '.#...`###0.', '.S...`h#G#.', '.....`.....'], [1]), 'ev1 g*6 r0');
    expect(hiddenStands(first).join()).toContain('5,7');
    for (const l of HANDMADE.filter((q) => /^crystal-/.test(q.id))) expect([l.id, hiddenStands(l.level)]).toEqual([l.id, []]);
  });
});

describe('landing marks and crystal walls', () => {
  it('Backboard: the pad marks the stop at the wall, then the far side once the walls are gone', () => {
    const level = findLevel('crystallab-15')!.level;
    const start = initialState(level);
    const at = (s: State) => flightLandings(holed(level, s), s).map(({ x, y }) => `${x},${y}`).sort();
    expect(at(start)).toContain('7,6');
    expect(at(start)).not.toContain('8,6');
    const gone = { ...start, melted: 0b111111 };
    expect(at(gone)).toEqual(expect.arrayContaining(['8,6', '9,6']));
    expect(at(gone)).not.toContain('7,6');
  });
});

describe('the crystal block (the user\'s rules, 2026-12-24)', () => {
  const at = (rows: string[], light: string, x: number, y: number, gem = true) => {
    const level = lightLevel(parseLevel(rows), light);
    return traceLight(level, { x, y, o: 'S' }, level.bridgesOn, level.bridgesOn, gem);
  };
  const ends = (l: ReturnType<typeof traceLight>) => l.runs.map((r) => `${r.x1},${r.y1}${r.strong ? ' strong' : ''}`).sort();

  it('a crystal tile works like a soft switch: any touch turns the block, the next turns it back', () => {
    const level = lightLevel(parseLevel(['`S#`###G']), 'e> c');
    const lying = step(level, initialState(level), 'right');
    expect([lying.state.gem, lying.gemmed]).toEqual([true, [{ x: 3, y: 0 }]]);
    const on = step(level, lying.state, 'right');
    expect(on.state.gem).toBe(true);
    const back = step(level, on.state, 'left');
    expect('gem' in back.state).toBe(false);
    expect(stateKey(level, lying.state)).not.toBe(stateKey(level, { ...lying.state, gem: undefined }));
  });

  it('standing, it splits a beam from any way out of both its sides; lying or solid it doesn\'t', () => {
    const side = ['S....', '`.#..', '.....'];
    expect(ends(at(side, 'e>', 2, 1))).toEqual(['2,-0.5', '2,1', '2,2.5']);
    expect(ends(at(side, 'e>', 2, 1, false))).toEqual(['1.5,1']);
    expect(ends(at(['S.`..', '..#..', '.....'], 'ev', 2, 1))).toEqual(['-0.5,1', '2,1', '4.5,1']);
    const level = lightLevel(parseLevel(side), 'e>');
    expect(ends(traceLight(level, { x: 1, y: 1, o: 'X' }, 0, 0, true))).toEqual(['4.5,1']);
  });

  it('beams from the west and the east merge and leave to the south; from north and south each splits', () => {
    const both = at(['S....', '`.#.`', '.....'], 'e> e<', 2, 1);
    expect([both.merges, both.splits]).toEqual([[7], []]);
    expect(both.runs.filter((r) => r.strong)).toMatchObject([{ x0: 2, y0: 1, x1: 2, y1: 2.5, edge: true }]);
    const upright = at(['S.`..', '.....', '..#..', '.....', '..`..'], 'ev e^', 2, 2);
    expect(upright.merges).toEqual([]);
    expect(upright.runs.some((r) => r.strong)).toBe(false);
  });

  it('a merge fed by its own split can\'t hold, so it stays a split', () => {
    // The half going north comes round into the east side: merged, there would be no north half.
    const loop = at(['..`.`', 'S....', '`.#.`', '.....'], '/ \\ e> /', 2, 2);
    expect(loop.merges).toEqual([]);
    expect(loop.splits).toEqual([12]);
  });

  it('Glass Heart needs the crystal tile, and Understudy the right column', () => {
    const heart = findLevel('crystallab-17')!.level;
    const plain = { ...heart, tiles: heart.tiles.map((t) => (t === Tile.Gem ? Tile.Floor : t)) };
    expect(solve(plain)).toBeNull();
    const level = findLevel('crystallab-18')!.level;
    const on = level.bridgesOn ^ 2;
    const down = (x: number) => struckWalls(level, traceLight(level, { x, y: 0, o: 'S' }, on, level.bridgesOn, true)).length;
    expect([down(3), down(6)]).toEqual([0, 1]);
  });

  it('Fork in the Light opens a bridge per wall, by the column the block stands in', () => {
    const level = findLevel('crystallab-19')!.level;
    const on = level.bridgesOn ^ 2;
    const hit = (x: number) => struckWalls(level, traceLight(level, { x, y: 0, o: 'S' }, on, level.bridgesOn, true)).map((c) => c % level.width);
    expect([hit(4), hit(6), hit(8)]).toEqual([[4], [], [8]]);
  });

  it('Open Sesame needs both halves: its gates are down only while the crystal block stands in the light', () => {
    const level = findLevel('crystallab-20')!.level;
    const lit = (gem: boolean) => traceLight(level, { x: 3, y: 4, o: 'S' }, level.bridgesOn ^ 2, level.bridgesOn, gem).lit;
    expect([lit(true) & 5, lit(false) & 5]).toEqual([5, 0]);
    const plain = { ...level, tiles: level.tiles.map((t) => (t === Tile.Gem ? Tile.Floor : t)) };
    expect(solve(plain)).toBeNull();
  });

  it('the design tools count a crystal block and a solid one in the same place as two states', () => {
    const ex = explore(findLevel('crystallab-17')!.level);
    const poses = (gem: boolean) => new Set([...ex.nodes.values()].filter((n) => !!n.state.gem === gem).map((n) => `${JSON.stringify(n.state.block)}${n.state.bridges}${n.state.melted ?? 0}`));
    expect([...poses(true)].some((k) => poses(false).has(k))).toBe(true);
  });
});

describe('belts that light turns (World 11, 2026-12-24)', () => {
  const row = () => lightLevel(parseLevel(['`S````#G`']), 'e> b>0 b>0 b>0 b>0 r0');

  it('run the other way while their color is switched, and say so in the light line', () => {
    const level = row();
    const g = level.groups[2];
    expect([beltWay(g, 0, 0), beltWay(g, 1, 0), beltWay(g, 2, 0)]).toEqual([3, 2, 3]);
    expect(beltWay(3, 1, 0)).toBe(3);
    expect(formatLight(level)).toBe('e> b>0 b>0 b>0 b>0 r0');
    expect(beamErrors(level)).toEqual([]);
  });

  it('push the way they ran as the move began', () => {
    const level = row();
    // Standing in the beam keeps the crystal dark, so the belts still run as laid under the roll that lets the light by.
    const out = step(level, initialState(level), 'right');
    expect(out.state.block).toEqual({ x: 3, y: 0, o: 'X' });
    const back = step(level, out.state, 'right');
    expect(back.motions[back.motions.length - 1]).toMatchObject({ kind: 'push', dir: 'left' });
  });

  it('need a crystal of their color', () => {
    expect(beamErrors(lightLevel(parseLevel(['`S``#G`']), 'e> b>1 b>1 r0')).join()).toContain('belts of color 1');
    expect(() => lightLevel(parseLevel(['`S`G`']), 'e> b> r0')).toThrow();
  });

  it('Undertow and Return Ticket can\'t be won with the belts as laid', () => {
    for (const id of ['crystallab-21', 'crystallab-22']) {
      const level = findLevel(id)!.level;
      const laid = { ...level, groups: level.groups.map((g, i) => (level.tiles[i] === Tile.Conveyor ? g & 3 : g)) };
      expect(solve(laid)).toBeNull();
      expect(solve(level)).not.toBeNull();
    }
  });
});

describe('Clear Conscience (crystallab-23)', () => {
  const level = findLevel('crystallab-23')!.level;

  it('keeps the gate up with a crystal block in front of it, and drops it for a solid one', () => {
    const block = { x: 8, y: 4, o: 'S' as const };
    // The walls down and the lasers on, as when the block gets there.
    const state = { ...initialState(level), block, melted: 3, bridges: 2 };
    const view = holed(level, state);
    const receiver = 4 * level.width + 11;
    expect(traceLight(view, block, 3, level.bridgesOn, true).lit & 1).toBe(1);
    expect(traceLight(view, block, 3, level.bridgesOn, false).lit & 1).toBe(0);
    expect(level.tiles[receiver]).toBe(Tile.Receiver);
  });

  it('is only ever crossed solid', () => {
    let s = initialState(level);
    for (const m of solve(level)!.moves) {
      const r = step(level, s, m);
      if (r.state.block.x === 8 && r.state.block.y === 2) expect(s.gem ?? false).toBe(false);
      s = r.state;
    }
    // Without the mirrors, a crystal block would do, and the way is shorter.
    const bare = { ...level, tiles: level.tiles.map((t) => (t === Tile.Mirror ? Tile.Empty : t)) };
    expect(solve(bare)!.moves.length).toBeLessThan(solve(level)!.moves.length);
  });
});
