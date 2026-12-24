import { describe, expect, it } from 'vitest';
import { solve } from '../src/game/solver';
import { Tile } from '../src/game/types';
import { findLevel } from '../src/levels';
import solutions from '../SOLUTIONS.md?raw';
import { directions, solutionsMarkdown } from '../scripts/design/arrows';
import { explore, movesText, pathTo } from '../scripts/design/explore';
import { COLOR, useWorldColors, archPars, ashFloor, levelColors, lightReport, usesInOrder, wantMet, waterUses } from '../scripts/design/checks';
import { build } from '../scripts/design/block';
import { THEMES, themeForLevel } from '../src/render/themes';
import { HANDMADE } from '../src/levels';
import { bombText, crateShots, kicks, mineLint, mineUses, mineWork, oneBombPar, pieceChar, shotsText } from '../scripts/design/mine';
import { formatLevel, formatLight, parseFlows } from '../src/game/ascii';
import { initialState, play } from '../src/game/rules';
import { check, layout, layoutCount, parseTemplate, wanted } from '../scripts/design/slots';
import { backstops, block, Draft, dropUnreachable, floorOverlaps, heldFloor, idleSpecials, lavaUses, lavaWork, noBackstopPar, report, quickRepresses, flipNS, hidden, lint, plainWalls, plankify, parOf, regrow, spareTiles, strip, switchOrder, toLevel, wallColors } from '../scripts/design/checks';

const draft = (rows: string[], switches: number[] = []): Draft => ({ rows, switches, on: [], shape: 2 });

describe('design tools', () => {
  it('follow water: rides marked in directions, lodged stones kept apart in the explorer', () => {
    expect(directions(findLevel('tidelab-06')!.level).join(' ')).toContain('↑≈');
    // A cube popped onto a current rides off in the split move: the split and the ride are both marked.
    expect(directions(findLevel('tidelab-13')!.level).join(' ')).toContain('✂≈');
    // Anchor Stone is solvable only once the stone has lodged: the explorer must tell those states apart.
    const ex = explore(findLevel('tidelab-07')!.level);
    expect([...ex.nodes.values()].some((n) => n.state.lodged?.length)).toBe(true);
    expect(ex.canWin.size).toBeGreaterThan(0);
  });

  it('sweep slotted templates: every combination laid out, solved, and who holds what reported', () => {
    const t = parseTemplate(['@ tiny', '!cell wall 4,0 H #', '!place st B 7,0 none else #', '!flow <', '!flowat f 1,1 < >', 'S##OH####G', '.__.......'].join('\n'));
    expect(layoutCount(t)).toBe(8);
    // The first slot changes slowest: layout 0 takes every slot's first choice.
    const first = layout(t, 0)!;
    expect(first.name).toBe('wall=H st=7,0 f=<');
    expect(first.lines).toEqual(['@ wall=H st=7,0 f=<', '!flow < <', 'S##OH##B#G', '.__.......']);
    expect(layout(t, 3)!.lines).toContain('S##OH####G');
    // The held switch on the way: the block holds it on its way past the pier, which waits under it.
    const r = check(t, 3, 10_000, 1, 99)!;
    expect(r.holds).toEqual([{ at: '3,0', block: 1, stone: 0, idle: 0 }]);
    expect(r.wallsTotal).toBe(1);
    expect(r.states).toBeGreaterThan(0);
    // Filters run before the states are explored: no stone in this layout, so `stone-holds` drops it.
    expect(check(t, 3, 10_000, 1, 99, ['stone-holds'])).toBeNull();
    // Out of the par range: dropped.
    expect(check(t, 3, 10_000, 1, 2)).toBeNull();
    // A flow line that doesn't cover the water is refused.
    expect(() => parseTemplate(['!flow < < <', 'S_G'].join('\n'))).toThrow(/3 entries for 1/);
  });

  it('lint the held-switch leak: the block holding a switch itself rolls onto its pier (Counterweight)', () => {
    const leak = idleSpecials(toLevel(draft(['S##OH####G'])));
    expect(leak.some((w) => w.includes('held switch at 3,0 itself and roll onto its orange wall at 4,0'))).toBe(true);
    // Anchor's pier is two tiles from its switch: the stone has to hold it.
    expect(idleSpecials(findLevel('cay-11')!.level).filter((w) => w.includes('held switch'))).toEqual([]);
  });

  it('follow stones: idle ones warned, nudges marked, their states told apart', () => {
    // The stone at the far end can't be reached standing beside it: lint says so.
    const stuck = toLevel(draft(['S#G.B']));
    expect(idleSpecials(stuck).some((w) => w.includes('stone at 4,0 is never nudged'))).toBe(true);
    expect(idleSpecials(findLevel('tidelab-02')!.level).filter((w) => w.includes('stone'))).toEqual([]);
    const level = findLevel('tidelab-03')!.level;
    expect(directions(level).join(' ')).toContain('↑◼●');
    // The explorer keys states by the stones too: a lost stone is a dead end in Wrong Foot.
    const ex = explore(findLevel('tidelab-02')!.level);
    expect(ex.nodes.size - ex.canWin.size).toBeGreaterThan(0);
  });

  it('keep SOLUTIONS.md up to date (npm run -s directions -- --write)', () => {
    expect(solutions).toBe(solutionsMarkdown());
  });

  it('write solutions as marked arrows, swapping up and down on the ceiling', () => {
    // wind-09: the fling stops short on the heavy switch, and the goal is the last move.
    const wind = directions(findLevel('wind-09')!.level).join(' ');
    expect(wind).toContain('→✈●');
    expect(wind.trim().endsWith('✔')).toBe(true);
    // star-07 rolls north and south on the ceiling, where the keys swap: ↑ no longer counts the north rolls.
    const star = findLevel('star-07')!.level;
    const north = solve(star)!.moves.filter((d) => d === 'up').length;
    const arrows = directions(star).join(' ');
    expect(arrows).toContain('⇄');
    expect(arrows.split('↑').length - 1).not.toBe(north);
  });

  it('lint rings in switch colors, and warn on a wall over a ring or a locked ring nothing opens', () => {
    const lines = lint(draft(['S##M#o', '---', '...##G'], [0])).join('\n');
    expect(lines).toContain('the ring at 3,0 on the ground is orange, starting locked');
    expect(lint(draft(['S##P#G', '---', '...##.'])).join('\n')).toMatch(/WARN: the ring at 3,0 .* no purple switch opens it/);
    expect(lint(draft(['S##+#G', '---', '...K..'])).join('\n')).toMatch(/WARN: the ring at 3,0 .* wall over it/);
  });

  it('read a chapter level with switches on the ceiling as its file does', () => {
    expect(switchOrder(findLevel('star-13')!.level)).toEqual([0, 0, 1, 0]);
  });

  it('check ring colors with the walls: a locked ring the solution flips through has to open', () => {
    expect(wallColors(findLevel('starlab-01')!.level)).toEqual([expect.objectContaining({ group: 0, rings: 1, moves: true })]);
  });

  it('write a design block with its flow line, so make and search can work on water levels', () => {
    const river: Draft = { ...draft(['S##', 'Y__', '..G']), flows: [{ dir: 3 }, { dir: 3, sluice: { color: 0, up: false } }] };
    expect(block('river', river)).toContain('!flow > >h');
  });

  it('check sluice gates with the walls, by their color', () => {
    // Sluice Gate: both gates orange; fixed down the first never holds, fixed up the second never opens.
    expect(wallColors(findLevel('tidelab-11')!.level)).toEqual([expect.objectContaining({ group: 0, sluices: 2, moves: true })]);
  });

  it('find a wall color the level needs to move, and one it does not', () => {
    // Two Stops: lowered, the wall stops the first slide half on it; raised, a tile short.
    const twoStops = draft(['....G##..', 'S~~~~~~h.', '##....##.', '###o####.']);
    expect(wallColors(toLevel(twoStops))).toEqual([expect.objectContaining({ group: 0, moves: true })]);
    // A wall beside the path that nothing ever touches.
    const idle = draft(['S###G', 'o.H..']);
    expect(wallColors(toLevel(idle))).toEqual([expect.objectContaining({ group: 0, moves: false })]);
  });

  it('flip a board north to south, re-ordering switches and turning belts round', () => {
    const d = draft(['S#o#v', '##x#G'], [1, 0]);
    const f = flipNS(d);
    expect(f.rows).toEqual(['##x#G', 'S#o#^']);
    expect(f.switches).toEqual([0, 1]);
  });

  it('flip and strip paint levels, keeping gate colors and splitter sides', () => {
    // Gates list their colors in reading order (1 red, 2 blue), so a flip re-orders them; a south splitter faces north.
    const d: Draft = { ...draft(['S#V#{', '##r#{', '....G']), gates: [1, 2] };
    const f = flipNS(d);
    expect(f.rows).toEqual(['....G', '##r#{', 'S#A#{']);
    expect(f.gates).toEqual([2, 1]);
    expect(block('t', f)).toContain('!gates blue red');
    // strip never removes a gate: the colors line would no longer match the grid.
    const gated: Draft = { ...draft(['Sr#{##G', '.......']), gates: [1] };
    expect(strip(gated).rows[0]).toContain('{');
  });

  it('flip a water level\'s flow line with it: reading order, and north and south swapped', () => {
    const d: Draft = { ...draft(['Y__..', '..v..', 'S#_#G']), flows: parseFlows('> v v') };
    const f = flipNS(d);
    expect(f.rows).toEqual(['S#_#G', '..^..', 'Y__..']);
    expect(block('t', f)).toContain('!flow ^ > ^');
  });

  it('strip never removes a spring, which the solver can do without but validation can\'t', () => {
    const d: Draft = { ...draft(['Y___#', 'S#...', '....G']), flows: parseFlows('>*3') };
    expect(strip(d).rows[0][0]).toBe('Y');
  });

  it('see what a raised wall hides from the opening camera', () => {
    const level = toLevel(draft(['....G', 'S##v#', '...H.', '..o..']));
    expect(hidden(level)).toEqual(['belt at 3,1 is behind the orange wall at 3,2']);
  });

  it('see a shutter hidden behind another wall, in a level with light', () => {
    const shutter = (row: string) => toLevel({ ...draft([row, 'S#xoJ#G'], [1, 2]), light: 'e> r0' });
    expect(hidden(shutter('`...I.`'))).toEqual(['purple wall at 4,0 is behind the blue wall at 4,1']);
    expect(hidden(shutter('`..I..`'))).toEqual([]);
  });

  it('see the crate, a mine and a stone a cracked wall hides, since they are places, not tiles', () => {
    // How To Play's Mines and Buried pieces put the mine and the crate behind their rubble (the user, 2026-12-20).
    expect(hidden(toLevel(draft(['.N(B..', 'SZZZ#G'])))).toEqual([
      'crate at 1,0 is behind the cracked wall at 1,1',
      'mine at 2,0 is behind the cracked wall at 2,1',
      'stone at 3,0 is behind the cracked wall at 3,1',
    ]);
    expect(hidden(toLevel(draft(['SZZZ#G', '.N(B..'])))).toEqual([]);
  });

  it('see what a glass tube hides, straight south or one tile toward the middle', () => {
    // West of the middle, a tube one south and one east covers the tile (toy-15's cube switch).
    expect(hidden(toLevel(draft(['.c.......', '#S===####', '.......G.'])))).toEqual(['shape switch at 1,0 is behind the tube at 2,1']);
    // A tube behind a tube, and a tile with only floor in front, say nothing.
    expect(hidden(toLevel(draft(['..|......', 'S#|####G.', '..|......'])))).toEqual([]);    // A dark tile behind a tube can't be seen even while it's lit.
    expect(hidden(toLevel({ ...draft(['.,.......', '*S===####', '.......G.']), lamps: [{ color: 0, timer: 0 }] }))).toEqual(['dark tile at 1,0 is behind the tube at 2,1']);
  });

  it('lint the mistakes that cost the most rounds', () => {
    // A heavy switch first in reading order quietly takes the first group.
    expect(lint(draft(['....x', 'S#o#H', '....G'], [1, 0])).join('\n')).toContain('x@4,0→purple o@2,1→orange');
    // Floor behind a belt that pushes at a wall: the block can skip the ride.
    expect(lint(draft(['..G..', '..#..', '..H..', 'S#^#o', '..#..'])).join('\n')).toMatch(/skips the ride/);
    // A goal the block only ever reaches lying.
    expect(lint(draft(['S###G#'])).join('\n')).toMatch(/only ever reached lying/);
    expect(lint(draft(['S' + '#'.repeat(23) + 'G'])).join('\n')).toMatch(/bigger than any board/);
    expect(lint(draft(['S', ...Array(10).fill('#'), 'G'])).join('\n')).toMatch(/12 rows deep/);
    expect(lint(draft(['S', ...Array(7).fill('#'), 'G'])).join('\n')).not.toMatch(/rows deep/);
    // Pads aimed at walls (Windy Peaks): a short landing, one over nothing, and a sideways hop's crash.
    expect(lint(draft(['S##R..#H#', '..o.....G'], [0])).join('\n')).toContain('the orange wall at 7,0 stops it on 6,0 while up');
    expect(lint(draft(['S##R...K#G'])).join('\n')).toMatch(/stopped short by the fixed wall at 7,0 has nothing to stand on/);
    expect(lint(draft(['SR.K#G', '#R.##.'])).join('\n')).toMatch(/sideways hop from 1,0\+1,1 lands on the fixed wall at 3,0: the block falls/);
  });

  it('strip what the solution does not need, then regrow decoys that keep the puzzle', () => {
    const full = draft(['S####', '#####', '###G#']);
    const stripped = strip(full);
    expect(stripped.rows.join('').split('').filter((c) => c === '#').length).toBeLessThan(13);
    const grown = regrow(stripped, full);
    expect(grown.rows.join('').length).toBe(full.rows.join('').length);
  });

  it('check bridges the same way: fixed out and fixed in must both change par', () => {
    // Switchback's bridges home have to move.
    expect(wallColors(findLevel('frost-05')!.level)).toEqual([expect.objectContaining({ bridges: 8, moves: true })]);
    // A bridge beside the path that no route needs.
    expect(wallColors(toLevel(draft(['S##G', '.0..', '.o..'])))).toEqual([expect.objectContaining({ bridges: 1, moves: false })]);
  });

  it('turn a wall the puzzle does not need into floor, and keep the ones it does', () => {
    const d = draft(['....G##..', 'S~~~~~~h.', '##....##.', '###o####.', 'H........']);
    const plain = plainWalls(d);
    expect(plain.rows[1]).toBe('S~~~~~~h.');
    expect(plain.rows[4]).toBe('#........');
  });

  it('turn floor into planks where the block never has to stand', () => {
    // Along the corridor the block stands on the start, 3 and the goal; 1, 2, 4 and 5 can be planks.
    const out = plankify(draft(['S#####G']));
    expect(out.rows[0]).toBe('Sff#ffG');
  });

  it('flag a belt that never pushes and a pad that never fires', () => {
    // The block only ever rolls across the belt lying, half on it; the pad is out of reach.
    const level = toLevel(draft(['S#>##G', '......', '....R.']));
    const idle = idleSpecials(level);
    expect(idle).toHaveLength(2);
    expect(idle[0]).toContain('belt at 2,0');
    expect(idle[1]).toContain('pad at 4,2');
    // Stood on, the belt pushes, so it isn't flagged.
    expect(idleSpecials(toLevel(draft(['S##>G'])))).toEqual([]);
  });

  it('drop plain tiles the block can never reach', () => {
    const out = dropUnreachable(draft(['S##G', '....', '...#']));
    expect(out.rows[2]).toBe('....');
  });

  it('spot a press undone straight away', () => {
    const level = toLevel(draft(['S#o#G']));
    // Onto the switch, off it, onto it again: two presses two moves apart.
    expect(quickRepresses(level, ['right', 'left', 'right'])).toBe(1);
    expect(quickRepresses(level, ['right'])).toBe(0);
  });
  it('follow a split: swaps in the directions and in explored paths, splitters that cannot split', () => {
    const level = findLevel('splitlab-01')!.level;
    // ↹ marks a Tab before a roll, ✂ the move that splits; the count is rolls only.
    const arrows = directions(level).join(' ');
    expect(arrows).toContain('✂');
    expect(arrows).toContain('↹');
    // Explored paths carry the swaps, and the two cubes count as one state whichever moves.
    const ex = explore(level);
    const won = [...ex.nodes.keys()].find((k) => k.includes('+'))!;
    expect(movesText(pathTo(ex, won))).toMatch(/^[UDLRT]+$/);
    // Par counts rolls; the steps add the swaps.
    const sol = solve(level)!;
    expect(sol.steps.length).toBeGreaterThan(sol.moves.length);
    expect(lint(draft(['.....', 'S#A##', '.....'])).join(' ')).toContain('onto nothing');
    expect(idleSpecials(toLevel(draft(['.....', 'S#A##', '.....']))).join(' ')).toContain('never splits');
  });
  it('lint paint: a gate whose colors no tray provides, and a gate nothing ever passes', () => {
    const d = { ...draft(['.........', 'S#r#{#C..', '...#..#..', '...{###..', '.........']), shape: 1, gates: [2, 1] };
    const warnings = lint(d).join(' ');
    expect(warnings).toContain('blue gate, but no blue tray');
    expect(warnings).toContain('gate at 4,1 is never passed');
    // A purple gate needs red and blue: here blue is missing.
    expect(lint({ ...d, gates: [4, 1] }).join(' ')).toContain('purple gate, but no blue tray');
  });
  it('list a paint level\'s colors, for rotating them through a chapter', () => {
    expect(levelColors(findLevel('paintlab-04')!.level)).toEqual(['red', 'yellow', 'orange']);
    expect(levelColors(findLevel('glade-01')!.level)).toEqual([]);
  });
  it('report the Chasm: dark steps and turns, a route that guesses, lamps and held switches', () => {
    const r = lightReport(findLevel('chasmlab-01')!.level, solve(findLevel('chasmlab-01')!.level)!.steps)!;
    expect(r).toMatchObject({ dark: 10, unseen: 0, holds: 0 });
    expect(r.turns).toBeGreaterThan(2);
    const held = lightReport(findLevel('chasmlab-02')!.level, solve(findLevel('chasmlab-02')!.level)!.steps)!;
    expect(held.holds).toBeGreaterThan(0);
    expect(held.releases).toBe(1);
    // The light is off the route: the best route walks the dark path blind.
    const blind = lint({ ...draft(['S##,,,,,,G', '...*......']), lamps: [{ color: 0, timer: 2 }] }).join(' ');
    expect(blind).toContain('par asks for a guess');
    expect(blind).toContain('light switch at 3,1 is never rested on');
    // Lamps and held switches show in the lint listing, with their kind; their order survives a flip.
    expect(lint(draft(['...O.....', '...#.....', 'S##]##H#G'])).join(' ')).toContain('O@3,0→orange');
    const two = { ...draft(['S*,,G', '.*;;.']), lamps: [{ color: 0, timer: 3 }, { color: 1, timer: 0 }] };
    expect(flipNS(two).lamps).toEqual([{ color: 1, timer: 0 }, { color: 0, timer: 3 }]);
    expect(block('x', two)).toContain('!lamps 3 held/1');
  });

  it('price a held rail: its switches and bridges as floor', () => {
    // Riding lying across a switch and the bridge it holds; as floor, the block simply walks.
    const rail = toLevel(draft(['..S......', '..OOOOO..', '..#0000..', '......G..']));
    const flat = heldFloor(rail)!;
    expect(flat.tiles.filter((t) => t === Tile.HoldSwitch || t === Tile.Bridge)).toHaveLength(0);
    expect(solve(rail)!.moves.length).toBe(6);
    expect(solve(flat)!.moves.length).toBeLessThanOrEqual(6);
    expect(heldFloor(toLevel(draft(['S#G'])))).toBeNull();
  });

  it('count backstops: an idle cube holding the push of a belt, and the par without them', () => {
    // Two currents: the first cube parks in the second's last lane, and the second is held beside it.
    const rivers = toLevel(draft([
      '....vvvv...^^^...',
      '...#vvvv...^^^...',
      'S##Avvvv...^^^...',
      '...#vvvv...^^^##.',
      '....vvvv...^^^###',
      '....vvvv#..^^^..#',
      '....vvvv###^^^..G',
      '....vvvv...^^^...',
    ]));
    const sol = solve(rivers)!;
    expect(backstops(rivers, sol.steps)).toBeGreaterThan(0);
    expect(noBackstopPar(rivers)).toBe(sol.moves.length + 1);
  });

  it('warn when two floors put pieces on the same cells, but not for rings lined up to flip', () => {
    const stacked = toLevel(draft(['S#+#O#G', '-------', '..#.O.#']));
    expect(floorOverlaps(stacked).join(' ')).toContain('1 cells have pieces on both floors (4,0)');
    expect(floorOverlaps(toLevel(draft(['S#+#O#G', '-------', '..#..O#'])))).toEqual([]);
  });
});

describe('every tile needed', () => {
  // The user, 2026-12-24: "we should be using this space for NECESSARY traversals and moves, not big misleading areas."
  const levels = HANDMADE.filter((l) => /^crystal-\d+$/.test(l.id) && Number(l.id.slice(8)) >= 3);
  it.each(levels.map((l) => l.id))('%s has no floor it could do without', (id) => {
    const { level, par } = findLevel(id)!;
    const d: Draft = { rows: formatLevel(level).split('\n'), switches: switchOrder(level), on: [], shape: 2, light: formatLight(level) };
    expect(parOf(toLevel(d))).toBe(par);
    expect(spareTiles(d)).toEqual([]);
  });
  it('finds a tile nothing needs', () => {
    expect(spareTiles({ rows: ['S##G', '#...'], switches: [], on: [], shape: 2 })).toEqual([{ x: 0, y: 1 }]);
  });
});

describe('water uses', () => {
  it('names a stone nudged from the water and a block that stood up held on it', () => {
    // Into the river lying, held at the gate; roll back to stand, held again; nudge the stone onto the switch.
    const level = build(['.....O......', 'S####B......', 'Y_______###G'], [], [], 2, undefined, [], [], parseFlows('> > > > > >H >'));
    const sol = solve(level)!;
    let s = initialState(level);
    const uses = new Set<string>();
    for (const m of sol.steps) {
      const r = play(level, s, m);
      waterUses(level, s, r).forEach((u) => uses.add(u));
      s = r.state;
    }
    expect([...uses].sort()).toEqual(['brace', 'water nudge']);
  });
});

describe('shapes in water uses', () => {
  const usesOf = (id: string) => {
    const level = findLevel(id)!.level;
    let s = initialState(level);
    const uses = new Set<string>();
    for (const m of solve(level)!.steps) {
      const r = play(level, s, m);
      waterUses(level, s, r).forEach((u) => uses.add(u));
      s = r.state;
    }
    return uses;
  };
  it('name a tall ride turned at a bend, and a cube ride under an arch', () => {
    expect([...usesOf('tidelab-18')].sort()).toEqual(['bend turn', 'tall ride']);
    expect([...usesOf('tidelab-19')].sort()).toEqual(['cube ride', 'under arch']);
    // A split cube's rides aren't a cube ride.
    expect(usesOf('tidelab-13')).not.toContain('cube ride');
  });

  it('name a push onto a current and a ride onto a belt, which is no bend', () => {
    const uses = usesOf('tidelab-20');
    expect(uses).toContain('belt→ride');
    expect(uses).toContain('ride→belt');
    expect(uses).not.toContain('bend turn');
  });

  it('name a stone pushed on from on top of a lodged one', () => {
    expect(usesOf('cay-20')).toContain('off lodged');
  });

  it('name a standing block held against a tube and a lying one carried through it', () => {
    const uses = usesOf('tidelab-21');
    expect(uses).toContain('tube hold');
    expect(uses).toContain('ride→tube');
  });
});

describe('arch uses', () => {
  it('name a ride under an arch and a hold against one, and warn about an arch nothing reaches', () => {
    const level = findLevel('tidelab-14')!.level;
    let s = initialState(level);
    const uses = new Set<string>();
    for (const m of solve(level)!.steps) {
      const r = play(level, s, m);
      waterUses(level, s, r).forEach((u) => uses.add(u));
      s = r.state;
    }
    expect(uses).toContain('under arch');
    expect(uses).toContain('arch hold');
    expect(idleSpecials(level).join(' ')).not.toContain('arch');
    // An arch on a current the block can never reach.
    const idle = build(['S#G...', '......', 'Y___#.'], [], [], 2, undefined, [], [], parseFlows('> >- >'));
    expect(idleSpecials(idle).join(' ')).toContain('low arch at 2,2');
  });
});

describe('each arch needed', () => {
  it('gives the par with each arch alone made plain water, and sweep filters on it', () => {
    // Anchor: the first arch is the north lane's stop, the second's side the only way below the stone.
    const level = findLevel('cay-11')!.level;
    expect(archPars(level)).toEqual([
      { x: 5, y: 3, par: null },
      { x: 8, y: 4, par: null },
    ]);
    // An arch that is only a two-move shortcut (Anchor's first two-lane build) passes arches, fails arches:6.
    const base = { k: 0, name: '', par: 35, states: 0, dead: 0, nudges: 0, lodged: 0, lost: 0, wet: [], holds: [], stoneSwitches: 0, wallsMoving: 0, wallsTotal: 0, moves: '' };
    const shortcut = { ...base, archPars: [{ at: '5,3', par: null }, { at: '8,4', par: 37 }] };
    expect(wanted(shortcut, ['arches'])).toBe(true);
    expect(wanted(shortcut, ['arches:6'])).toBe(false);
    expect(wanted({ ...base, archPars: [{ at: '5,3', par: 35 }] }, ['arches'])).toBe(false);
  });
});

describe('lava in the tools', () => {
  // A stone loaded on the dry bed, launched by the press, then crossed where it cooled.
  const rows = ['.S##o##', '.B#####', 'E$$$$K.', '....G..'];
  const launch: Draft = { rows, switches: [0], on: [], shape: 2, flows: parseFlows('@h >*4') };
  const level = toLevel(launch);

  it('name what a move did with lava', () => {
    let s = initialState(level);
    const uses: string[][] = [];
    for (const m of solve(level)!.steps) {
      const r = play(level, s, m);
      uses.push(lavaUses(level, s, r));
      s = r.state;
    }
    expect(uses[0]).toEqual(['stone loaded']);
    expect(uses.flat()).toEqual(expect.arrayContaining(['launch', 'let back']));
  });

  it('name a split that pops the cube out into lava', () => {
    const pop = toLevel({ rows: ['.S##g##]zz##G', '...........#.'], switches: [], on: [], shape: 2, ash: 3 } as Draft);
    let s = initialState(pop);
    const seen: string[] = [];
    for (const m of ['right', 'right', 'right', 'right'] as const) {
      const r = play(pop, s, m);
      seen.push(...lavaUses(pop, s, r));
      s = r.state;
    }
    expect(seen).toEqual(expect.arrayContaining(['ash press', 'lava pop', 'ash walk']));
  });

  it('count a source among what its color moves, and keep lava when stripping', () => {
    // Cut for good, the bed is a shorter way: this level never needs its lava to move, and the check says so.
    expect(wallColors(level)).toEqual([expect.objectContaining({ group: 0, vents: 1, allDown: 4, allUp: 5, moves: false })]);
    expect(lint(launch).join('\n')).toContain('the lava source at 0,2 is orange, starting cut');
    expect(strip(launch).rows.join('')).toContain('E$$$$');
    expect(solve(toLevel(flipNS(launch)))!.moves).toHaveLength(solve(level)!.moves.length);
  });

  it('warn when the best route never cuts or restarts a stream a switch works, and list lava work in the report', () => {
    expect(lint(launch).join('\n')).not.toContain('never cuts or restarts');
    // The goal is two rolls from the start: the switch and its stream are scenery.
    const scenery: Draft = { rows: ['S##G#', '#o###', 'E$$$.'], switches: [0], on: [], shape: 2, flows: parseFlows('@H >*3') };
    expect(lint(scenery).join('\n')).toContain('WARN: a switch works a lava source, but the best route never cuts or restarts a stream');
    expect(lavaWork(level, solve(level)!.steps)).toEqual(expect.arrayContaining(['stone loaded', 'launch', 'let back']));
    expect(report(launch)!.uses).toEqual(expect.arrayContaining(['let back']));
  });

  it('name the ash coat: a press, moves spent on lava, and the par with the switches as floor', () => {
    const ash: Draft = { rows: ['S##g#zzzzz##G'], switches: [], on: [], shape: 2, ash: 4 };
    const lv = toLevel(ash);
    expect(lv.ash).toBe(4);
    expect(lavaWork(lv, solve(lv)!.steps)).toEqual(['ash press', 'ash walk']);
    expect(solve(ashFloor(lv)!)).toBeNull();
    expect(block('a', ash)).toContain('!ash 4');
    // search, make and sweep build their levels with it, not the default.
    expect(build(['S##g#zzzzz##G'], [], [], 2, undefined, [], [], [], 4).ash).toBe(4);
    expect(solve(build(['S##g#zzzzz##G'], [], [], 2, undefined, [], [], [], 3))).toBeNull();
    expect(ashFloor(toLevel({ rows: ['S##z##G'], switches: [], on: [], shape: 2 }))).toBeNull();
  });

  it('warn about a source no switch works', () => {
    const none: Draft = { rows: ['S####', 'E$$#G'], switches: [], on: [], shape: 2, flows: parseFlows('@h >*2') };
    expect(lint(none).join('\n')).toMatch(/WARN: the lava source at 0,1 is orange but no orange switch/);
  });

  it('read the slinger: what loads it, where its line ends, a recoil, a crate blown up on a wall, and the fling in uses and traces', () => {
    expect(mineLint(findLevel('minelab-06')!.level).join('\n')).toMatch(/Z@3,1: in l@4,3's tunnel[\s\S]*l@4,3 flings up: loaded from the west; tunnels the rubble at 4,1 \(opens 5,1 4,1 3,1\)/);
    expect(mineLint(findLevel('minelab-07')!.level).join('\n')).toContain('a recoil throw left');
    // Hard Stop (2026-12-20): the crate goes off against the low wall, and the blast opens the rubble beside it.
    const stop = findLevel('minelab-08')!.level;
    expect(mineLint(stop).join('\n')).toMatch(/Z@8,1: in the blast where l@3,2's crate hits[\s\S]*blows up at 8,2, against the low wall at 9,2/);
    expect(mineWork(stop, solve(stop)!.steps)).toEqual(expect.arrayContaining(['kick', 'fling impact', 'blast wall']));
    // Shoot First: the rubble is in the tunnel the line makes once its switch lowers the wall.
    expect(mineLint(findLevel('mine-07')!.level).join('\n')).toContain("Z@12,1: in l@5,1's tunnel with orange pressed");
    // A stone in the crate's lane, and a cracked wall a mine opens (Broken Chain, 2026-12-21): named, not warned.
    const chain = mineLint(findLevel('mine-13')!.level).join('\n');
    expect(chain).toContain('N@5,3: no kick moves it until the stone at 5,2 is nudged away');
    expect(chain).toContain('Z@6,0: opened by the mine beside it');
    expect(chain).not.toMatch(/WARN/);
    expect(mineLint(build(['SNlH#G'], [], [], 2, undefined, [], [], parseFlows('>'))).join('\n')).toMatch(/WARN: something stands right in front of it/);
    const tunnel = findLevel('minelab-06')!.level;
    const r = play(tunnel, initialState(tunnel), 'right');
    expect(mineUses(tunnel, initialState(tunnel), r)).toEqual(expect.arrayContaining(['kick', 'fling tunnel', 'tunnel']));
    expect(bombText(r)).toMatch(/^KICK\(3,3→4,3\) FLING\(4,3→4,1 rubble\) BLAST\(4,1 3×1 opened /);
  });

  it('read the minefield: what each mine blows out, opens, shatters and sets off, and its blasts in uses and traces', () => {
    const sapper = findLevel('minelab-10')!.level;
    const text = mineLint(sapper).join('\n');
    expect(text).toContain('(@2,1: blows out 3 tiles, opens Z 3,1');
    expect(text).toContain('(@4,1: blows out 3 tiles, opens Z 3,1, shatters B 4,2');
    const line = mineLint(findLevel('minelab-11')!.level).join('\n');
    expect(line).toMatch(/\(@2,1: .*chains to the mine at 3,1, sets off a crate in the hatch/);
    // A stone nudged onto a mine beside a cracked wall: named in uses, and the trace prints the mine.
    const stone = toLevel({ rows: ['.SB(', '.##Z', '.###', '...G'], switches: [], on: [], shape: 2 });
    const r = play(stone, initialState(stone), 'right');
    expect(mineUses(stone, initialState(stone), r)).toEqual(expect.arrayContaining(['mine stone', 'mine wall']));
    expect(bombText(r)).toContain('MINE(3,0 holes 2 opened 3,1)');
    // Fuse Line's chain ends in a throw.
    const fuse = findLevel('minelab-11')!.level;
    expect(mineWork(fuse, solve(fuse)!.steps)).toEqual(expect.arrayContaining(['mine chain', 'mine throw', 'fuse press']));
  });

  it('read buried pieces: named wherever lint mentions their rubble, and uncovered in uses', () => {
    const level = toLevel({ rows: ['S#F#ZN', '######', '0.....', '0.....', 'G.....'], switches: [], on: [], shape: 2, buried: 'o0' });
    const text = mineLint(level).join('\n');
    expect(text).toContain('buried in reading order: Z@4,0 over o orange');
    expect(text).toContain("Z@4,0 over o orange: beside the bomb's start");
    expect(mineWork(level, solve(level)!.steps)).toEqual(expect.arrayContaining(['fuse press', 'blast wall', 'uncover switch', 'uncover only']));
    expect(pieceChar(level, 4, 0, 'Z')).toBe('o');
    // The walls of a buried switch's color move: lint doesn't call them switchless.
    expect(lint({ rows: ['S#F#ZN', '######', '0.....', '0.....', 'G.....'], switches: [], on: [], shape: 2, buried: 'o0' }).join('\n')).not.toMatch(/bridges have no switch/);
    // ...also when it isn't the first cracked wall (a crack's own group is its index).
    expect(lint({ rows: ['S#F#ZN', '###Z##', '0..Z..', '0.....', 'G.....'], switches: [], on: [], shape: 2, buried: '- - o0' }).join('\n')).not.toMatch(/no switch/);
  });

  it('read the charge: what its island drops, its fuses and their throws, and its blast in uses and traces', () => {
    // Homeward: the charge's island, its two fuses (one throwing home, one into nothing), and the crate's note.
    const home = findLevel('minelab-16')!.level;
    expect(mineLint(home).join('\n')).toContain('/@9,0: drops 15 tiles, fuses on it 8,0 9,1, fuse 9,1 throws down, fuse 8,0 throws left, note: its fuses also fire a crate out on the board');
    expect(mineWork(home, solve(home)!.steps)).toEqual(expect.arrayContaining(['blast throw', 'charge fuse', 'charge throw', 'charge drop']));
    // Scorched Earth: the bridge starts out, joining the two islands, so either charge drops both.
    expect(mineLint(findLevel('minelab-18')!.level).join('\n')).toContain('/@9,7: drops 47 tiles');
    // With it in, only its own island; the lint gives the most it can drop.
    expect(mineLint(toLevel({ rows: ['S#F/0#', '......', 'G.....'], switches: [], on: [], shape: 2 })).join('\n')).toContain('/@3,0: drops 4 tiles (6 with every bridge out)');
    // A charge no fuse sits beside, with none on its island: only a blast sets it off; the trace names it.
    expect(mineLint(toLevel({ rows: ['SB(/#G', '......', '#####.'], switches: [], on: [], shape: 2 })).join('\n')).toMatch(/WARN: no fuse on its island/);
    // Mother Lode: a fuse buried beside the charge is its fuse, once a blast opens the rubble over it.
    const deep = mineLint(toLevel({ rows: ['SB(/Z#', '......', 'G.....'], switches: [], on: [], shape: 2, buried: 'F' })).join('\n');
    expect(deep).toContain('fuses on it 4,0 (buried), buried fuse 4,0 throws right');
    expect(deep).not.toMatch(/no fuse on its island/);
    const chain = toLevel({ rows: ['SB(/#B', '......', 'G#####'], switches: [], on: [], shape: 2 });
    const r = play(chain, initialState(chain), 'right');
    expect(mineUses(chain, initialState(chain), r)).toEqual(expect.arrayContaining(['mine stone', 'charge chain', 'charge took stone', 'charge drop']));
    expect(bombText(r)).toContain('CHARGE(3,0 dropped 3)');
  });

  it("name each world's switch colors as it draws them, and no level's text names one its world doesn't draw", () => {
    // Cinderfall and Copperhill Mines draw green and white for orange and red; the tools called their green
    // "orange", and Sinkhole's text said so (the user, 2026-12-21).
    for (const t of Object.values(THEMES)) expect(!!t.groups, t.id).toBe(!!t.groupNames);
    useWorldColors('mine');
    expect(COLOR).toEqual(['green', 'purple', 'blue', 'white']);
    useWorldColors('glade');
    expect(COLOR).toEqual(['orange', 'purple', 'blue', 'red']);
    const ALL = ['orange', 'purple', 'blue', 'red', 'green', 'white'];
    for (const h of HANDMADE) {
      const theme = themeForLevel(h.id);
      if (!theme.groupNames) continue;
      const wrong = ALL.filter((c) => !theme.groupNames!.includes(c));
      // Switch colors only: a switch, wall, bridge or stream of that color.
      const said = wrong.filter((c) => new RegExp(`\\b${c} (switch|wall|bridge|stream|held|press)`, 'i').test(`${h.name ?? ''} ${h.idea ?? ''}`));
      expect(said, h.id).toEqual([]);
    }
  });

  it('read a weight out of reach (Sinkhole): a stone starting on a held switch on a charge island, set off by a slinger', () => {
    const d = { rows: ['......', '#Nl.#H#\\', 'S##....', '#######'], switches: [0], on: [], shape: 2, flows: parseFlows('>') };
    const sink = { ...d, rows: ['.........', '#Nl.#H/\\.', 'S##......', '######G..'] };
    const text = lint(sink).join('\n');
    expect(text).toContain('switches in reading order: \\@7,1→orange');
    expect(text).toContain('note: the stone on the held switch at 7,1 is out of reach: it holds orange until the charge at 6,1 drops its island');
    expect(text).not.toMatch(/the stone at 7,1 is never nudged|held switch at 7,1 is never rested on/);
    expect(mineLint(toLevel(sink)).join('\n')).toContain("no fuse on its island: set off from afar, l@2,1's line runs beside it");
    // The same weight with no charge to drop it is still a warning.
    expect(lint(d).join('\n')).toMatch(/WARN: the stone at 7,1 is never nudged/);
    // sweep gives a slinger its way from the flow line (it once dropped it, and every layout failed to parse).
    const t = parseTemplate(['@ sling', '!flow >', '!place b ) 0,2 1,2', '.........', '#Nl.#H/\\.', 'S##......', '######G..'].join('\n'));
    expect(layout(t, 0)!.lines).toContain('!flow >');
  });

  it('read the powder crate: kicks to each wall, fuses near it, the uses along a route, and its trace', () => {
    // Kick Start: the wall is a kick away, the fuse two tiles off (a throw could happen there).
    const kick = findLevel('minelab-02')!.level;
    const lintText = mineLint(kick).join('\n');
    expect(lintText).toContain("Z@6,0: 1 kick from the bomb's start to beside it");
    expect(lintText).toMatch(/F@5,3: 2 tiles .* a throw/);
    const sol = solve(kick)!;
    expect(kicks(kick, sol.steps)).toBe(1);
    expect(mineWork(kick, sol.steps)).toEqual(expect.arrayContaining(['kick', 'fuse press', 'blast wall']));
    expect(oneBombPar(kick)).toBe(sol.moves.length);
    // Walls behind walls, a stone to shatter, and a crate no kick moves.
    const behind = mineLint(toLevel({ rows: ['S#F#ZZ#G', '....N...', '....#...'], switches: [], on: [], shape: 2 })).join('\n');
    expect(behind).toMatch(/Z@5,0: reached only once a cracked wall in the way is open/);
    expect(mineLint(toLevel({ rows: ['S#F#K##G', '...KNK..', '....K...'], switches: [], on: [], shape: 2 })).join('\n')).toMatch(/WARN: no kick moves the bomb/);
    expect(mineLint(toLevel({ rows: ['SBF#B#G', '....N.B'], switches: [], on: [], shape: 2 })).join('\n')).toMatch(/WARN: 4 kicked things/);
    // Pressing a fuse for nothing is named, and a stone pressing one.
    const wasted = toLevel({ rows: ['SF####', '.....N'], switches: [], on: [], shape: 2 });
    const pressed = play(wasted, initialState(wasted), 'right');
    expect(mineUses(wasted, initialState(wasted), pressed)).toEqual(expect.arrayContaining(['fuse press', 'wasted blast']));
    expect(mineUses(wasted, pressed.state, play(wasted, pressed.state, 'right'))).toEqual([]);
    const stone = toLevel({ rows: ['SBF##', '##N##'], switches: [], on: [], shape: 2 });
    expect(mineUses(stone, initialState(stone), play(stone, initialState(stone), 'right'))).toContain('stone fuse');
    // The trace names the fuse pressed and the blast.
    const spark = findLevel('minelab-01')!.level;
    let st = initialState(spark);
    const said: string[] = [];
    for (const m of solve(spark)!.steps) {
      const r = play(spark, st, m);
      said.push(bombText(r));
      st = r.state;
    }
    expect(said.join(' ')).toMatch(/FUSE\(2,0\) BLAST\(5,1 opened 5,0\)/);
    // A dispense button: the trace names it and what rose, and analyze names the use.
    const hatch = toLevel({ rows: ['S#}', ')##', '###'], switches: [], on: [], shape: 2 });
    const rose = play(hatch, initialState(hatch), 'down');
    expect(bombText(rose)).toBe('DISPENSE(0,1→2,0)');
    expect(mineUses(hatch, initialState(hatch), rose)).toContain('dispense');
    expect(mineUses(hatch, rose.state, play(hatch, play(hatch, rose.state, 'up').state, 'down'))).toContain('wasted dispense');
    const lintHatch = mineLint(toLevel({ rows: ['S#}', ')##', '#F#'], switches: [], on: [], shape: 2 })).join('\n');
    expect(lintHatch).toContain('}@2,0: the hatch starts empty');
    expect(lintHatch).toContain(')@0,1: dispense button, 3 tiles from the hatch');
    expect(mineLint(kick).join('\n')).toContain('one crate only');
    // Siege: rubble walls one behind another on a slinger's line fall shot by shot.
    const siege = mineLint(findLevel('minelab-13')!.level).join('\n');
    expect(siege).toContain("Z@11,2: in l@3,2's tunnel, shot 2");
    expect(siege).toContain("Z@15,3: in l@3,2's tunnel, shot 3");
    expect(siege).not.toMatch(/no kick puts the bomb beside it/);
    // Artillery: a switch's wall on the line is a second target, the crate blown up short of it once it's raised.
    const artillery = mineLint(findLevel('minelab-14')!.level).join('\n');
    expect(artillery).toContain('with the wall at 8,4 raised by its switch, it blows up at 7,4, against the raised wall at 8,4');
    // ...and says when the camera can't see where it blows up: Artillery as first built, its crate behind the wall it
    // blows open (rebuilt 2026-12-20 so the wall stands behind the crate).
    const first = toLevel({ rows: ['.#########........', '.#########....Z...', '.S}l####h#.###Z#o.', '.)###..Z.###..Z...', '.####..#.###......', '.##F#..G..........'], switches: [0], on: [], shape: 2, flows: parseFlows('>') });
    expect(mineLint(first).join('\n')).toContain('HIDDEN: where it blows up, 7,2, is behind the cracked wall at 7,3');
    expect(artillery).not.toContain('HIDDEN');
  });

  it('counts the moves between crate shots, and checks wanted uses in order', () => {
    // Siege's quick reload: a shot every three moves, then the walk.
    const siege = findLevel('minelab-13')!.level;
    const sol = solve(siege)!;
    expect(crateShots(siege, sol.steps)).toEqual({ shots: [3, 6, 9], gaps: [3, 3], tail: 17 });
    expect(shotsText(crateShots(siege, sol.steps))).toBe('shots at 3,6,9  reloads 3,3 (longest 3)  then 17 to the goal');
    // Not a mine level: nothing to count.
    expect(crateShots(findLevel('frost-01')!.level, [])).toBeNull();
    // Artillery tunnels first and blows up on the raised wall second, never the other way.
    const art = findLevel('minelab-14')!.level;
    const seq = usesInOrder(art, solve(art)!.steps);
    expect(wantMet('fling tunnel>fling impact', [], seq)).toBe(true);
    expect(wantMet('fling impact>fling tunnel', [], seq)).toBe(false);
    expect(wantMet('dispense', ['dispense'], seq)).toBe(true);
    expect(wantMet('fling hit', ['dispense'], seq)).toBe(false);
  });
});

