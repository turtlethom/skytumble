import { describe, expect, it } from 'vitest';
import { StepResult, initialState, lavaAt, paned, step, swap, tileAt, wallUp } from '../src/game/rules';
import { Tile } from '../src/game/types';
import { CAMPAIGN, findLevel } from '../src/levels';
import { MECHANICS, Mechanic, MechanicId, mechanicsIn } from '../src/levels/mechanics';
import { hidden } from '../scripts/design/checks';

/** A scene's rolls, in order (swaps between split cubes change the state but aren't steps). */
function run(m: Mechanic): StepResult[] {
  let state = initialState(m.level);
  const results: StepResult[] = [];
  for (const move of m.moves) {
    if (move === 'swap') {
      state = swap(state);
      continue;
    }
    const result = step(m.level, state, move);
    // A burn is shown, then taken back.
    if (!result.burned) state = result.state;
    results.push(result);
  }
  return results;
}

const entry = (id: MechanicId) => MECHANICS.find((m) => m.id === id)!;

describe('How To Play scenes', () => {
  for (const m of MECHANICS) {
    it(`${m.id}: plays through without a fall and ends in a win`, () => {
      const results = run(m);
      expect(results.slice(0, -1).filter((r) => !r.burned).map((r) => r.outcome)).not.toContain('fall');
      expect(results.slice(0, -1).map((r) => r.outcome)).not.toContain('win');
      expect(results[results.length - 1].outcome).toBe('win');
    });
  }

  // The user, 2026-12-20: "especially in how to play, the feature shouldn't be hidden" (the mine and the
  // buried switch's crate stood behind their cracked walls).
  it('hide nothing behind a wall from the camera', () => {
    expect(MECHANICS.flatMap((m) => hidden(m.level).map((h) => `${m.id}: ${h}`))).toEqual([]);
  });

  it('show the mechanic they describe', () => {
    expect(run(entry('extraHeavy')).some((r) => r.toggled)).toBe(true);
    expect(run(entry('cube')).some((r) => r.reshaped?.to === 1)).toBe(true);
    expect(run(entry('tall')).some((r) => r.reshaped?.to === 3)).toBe(true);
  });

  it('show a soft switch going up, down and up again', () => {
    expect(run(entry('soft')).filter((r) => r.toggled)).toHaveLength(3);
  });

  it('show ice gripping a standing block, then sliding a lying one', () => {
    const results = run(entry('ice'));
    expect(results[1].state.block.o).toBe('S');
    expect(results[1].motions).toEqual([]);
    expect(results[2].motions.map((m) => m.kind)).toEqual(['slide']);
  });

  it('show belts pushing a standing block, pushing a lying one, and leaving one half on', () => {
    const results = run(entry('belts'));
    const pushes = results.flatMap((r) => r.motions).filter((m) => m.kind === 'push');
    expect(pushes.map((m) => m.from.o)).toEqual(['S', 'Y']);
    // The roll that ends lying half on a belt: nothing moves it.
    expect(results[3].state.block.o).toBe('Y');
    expect(results[3].motions).toEqual([]);
    expect(tileAt(entry('belts').level, results[3].state.block.x, results[3].state.block.y)).toBe(Tile.Conveyor);
  });

  it('show a belt held by a wall, then carrying the block onto it once lowered, and a slide braking', () => {
    const results = run(entry('iceWalls'));
    expect(results[1].held).toEqual([expect.objectContaining({ x: 4, y: 0, belt: true })]);
    expect(results[2].toggled).toBe(1);
    expect(results[3].motions.map((m) => m.kind)).toEqual(['push']);
    expect(results[4].held).toEqual([expect.objectContaining({ x: 10, y: 0, belt: false })]);
  });

  it('show both launches: standing on one pad, lying on two', () => {
    const flights = run(entry('pads')).flatMap((r) => r.motions).filter((m) => m.kind === 'fly');
    expect(flights.map((m) => m.from.o)).toEqual(['S', 'Y']);
    expect(flights.map((m) => m.to.o)).toEqual(['X', 'S']);
  });

  it('show a fling stopped short by a raised wall, then flying the full way once a press lowers it', () => {
    const results = run(entry('padWalls'));
    const flights = results.flatMap((r) => r.motions).filter((m) => m.kind === 'fly');
    expect(flights.map((m) => m.to)).toEqual([
      expect.objectContaining({ x: 6, y: 0, o: 'S' }),
      expect.objectContaining({ x: 7, y: 0, o: 'X' }),
    ]);
    expect(results[1].held).toEqual([expect.objectContaining({ x: 7, y: 0 })]);
    expect(results.filter((r) => r.toggled)).toHaveLength(1);
    expect(results[6].held).toBeFalsy();
  });

  it('show both flips: standing on one ring, lying on two', () => {
    const flips = run(entry('flips')).flatMap((r) => r.motions).filter((m) => m.kind === 'flip');
    expect(flips.map((m) => m.from.o)).toEqual(['S', 'X']);
  });

  it('show a lying block doing nothing to a heavy switch before a standing one presses it', () => {
    const results = run(entry('heavy'));
    expect(results[0].toggled).toBeFalsy();
    expect(results.some((r) => r.toggled)).toBe(true);
  });

  it('show a wall stopping a roll, then one press flipping walls and bridges together, one waiting under the block', () => {
    const results = run(entry('walls'));
    expect(results[0].outcome).toBe('bump');
    expect(results[0].bumped).toEqual({ x: 2, y: 2 });
    // Lying across the switch and a lowered wall: the press raises that wall under the block, which waits.
    expect(results[2].toggled).toBe(1);
    expect(results[2].state.block).toEqual({ x: 1, y: 0, o: 'Y' });
    const { level } = entry('walls');
    const up = (x: number, y: number) => wallUp(tileAt(level, x, y), 0, results[2].state.bridges, level.bridgesOn);
    expect(up(2, 2)).toBe(false);
    expect(up(1, 0)).toBe(true);
    // The block stands up off it and rolls on: nothing stops it, and the wall is up behind it.
    expect(results[3].outcome).toBe('ok');
    expect(results[3].state.block).toEqual({ x: 1, y: 2, o: 'S' });
  });

  it('show a hedge holding from two tiles away, then toppling into a gap for a block right beside it', () => {
    const results = run(entry('hedges'));
    expect(results[0].outcome).toBe('bump');
    const knocks = results.filter((r) => r.knocked);
    expect(knocks).toHaveLength(1);
    expect(knocks[0].bumped).toEqual({ x: 2, y: 2 });
    expect(knocks[0].bridged).toEqual({ x: 3, y: 2 });
  });

  it('cross the planks without breaking them', () => {
    expect(run(entry('planks')).some((r) => r.broke)).toBe(false);
    expect(run(entry('cube')).some((r) => r.broke)).toBe(false);
  });
});

describe('How To Play unlocks', () => {
  it('find each mechanic in a level that uses it', () => {
    expect(mechanicsIn(findLevel('frost-01')!.level)).toContain('ice');
    expect(mechanicsIn(findLevel('wind-01')!.level)).toContain('pads');
    expect(mechanicsIn(findLevel('star-01')!.level)).toContain('flips');
    expect(mechanicsIn(findLevel('toy-01')!.level)).toContain('tall');
    expect(mechanicsIn(findLevel('toy-02')!.level)).toContain('cube');
    expect(mechanicsIn(findLevel('glade-03')!.level)).toContain('hedges');
    expect(mechanicsIn(findLevel('frostlab-01')!.level)).toContain('iceWalls');
    expect(mechanicsIn(findLevel('peakslab-01')!.level)).toContain('padWalls');
  });

  it('open walls on ice and belts only where walls meet ice or belts', () => {
    expect(mechanicsIn(findLevel('frost-01')!.level)).not.toContain('iceWalls');
    expect(mechanicsIn(findLevel('glade-20')!.level)).not.toContain('iceWalls');
  });

  it('show a locked ring that does nothing, then flipping once a press opens it', () => {
    const results = run(entry('lockedRings'));
    expect(results[1].locked).toEqual([{ x: 3, y: 0 }]);
    expect(results.filter((r) => r.toggled)).toHaveLength(1);
    expect(results[3].state.layer).toBe(1);
    expect(results[results.length - 1].outcome).toBe('win');
  });

  it('open locked rings only where a ring has a switch color', () => {
    expect(mechanicsIn(findLevel('starlab-01')!.level)).toContain('lockedRings');
    expect(mechanicsIn(findLevel('star-08')!.level)).not.toContain('lockedRings');
  });

  it('show the cube rolling onto a switch right beside a wall, which then sinks', () => {
    const results = run(entry('shapeWalls'));
    expect(results[1].state.block).toMatchObject({ x: 3, n: 1 });
    expect(results[2].pressed).toEqual([{ x: 4, y: 0 }]);
    expect(results[results.length - 1].outcome).toBe('win');
  });

  it('open walls and shapes where walls meet a shape switch or a shaped start', () => {
    expect(mechanicsIn(findLevel('toy-09')!.level)).toContain('shapeWalls');
    expect(mechanicsIn(findLevel('toy-08')!.level)).not.toContain('shapeWalls');
  });

  it('open walls and launch pads only where walls meet pads', () => {
    expect(mechanicsIn(findLevel('wind-01')!.level)).not.toContain('padWalls');
    expect(mechanicsIn(findLevel('glade-20')!.level)).not.toContain('padWalls');
  });

  it('count a level that starts in a shape', () => {
    expect(mechanicsIn(entry('extraHeavy').level)).toEqual(expect.arrayContaining(['tall', 'extraHeavy']));
  });

  it("open Splatter Studio's entries, and Toybox's tubes, where they first appear", () => {
    expect(mechanicsIn(findLevel('toy-10')!.level)).toContain('tubes');
    expect(mechanicsIn(findLevel('toy-09')!.level)).not.toContain('tubes');
    expect(mechanicsIn(findLevel('paint-01')!.level)).toContain('split');
    expect(mechanicsIn(findLevel('paint-01')!.level)).not.toContain('paint');
    expect(mechanicsIn(findLevel('paint-06')!.level)).toContain('paint');
    expect(mechanicsIn(findLevel('paint-06')!.level)).not.toContain('mixing');
    expect(mechanicsIn(findLevel('paint-09')!.level)).toContain('mixing');
    expect(mechanicsIn(findLevel('paint-10')!.level)).toContain('mixing');
    expect(mechanicsIn(findLevel('paintlab-08')!.level)).toContain('padPaint');
    expect(mechanicsIn(findLevel('wind-01')!.level)).not.toContain('padPaint');
  });

  it('show splitting, swapping and joining, and the paint rules', () => {
    const split = run(entry('split'));
    expect(split.some((r) => r.split)).toBe(true);
    expect(split.some((r) => r.joined)).toBe(true);
    const paint = run(entry('paint'));
    // Lying through the pair of gates: red west, blue east.
    expect(paint[1].state.paint).toEqual([1, 2]);
    const mix = run(entry('mixing'));
    expect(mix.some((r) => r.washed)).toBe(true);
    expect(mix.some((r) => r.state.paint?.[0] === 5)).toBe(true); // orange
    const fly = run(entry('padPaint')).flatMap((r) => r.motions).filter((m) => m.kind === 'fly');
    expect(fly).toHaveLength(2);
  });

  it('find nothing to unlock in the Tutorial', () => {
    expect(mechanicsIn(findLevel('tutorial-05')!.level)).toEqual([]);
    expect(mechanicsIn(findLevel('tutorial-06')!.level)).toEqual([]);
  });

  it('can open every entry from the campaign', () => {
    const reachable = new Set(CAMPAIGN.flatMap((c) => c.levels.flatMap((l) => mechanicsIn(l.level))));
    // Stones are in Tide Lab only, until world 8 brings them to the campaign.
    const labOnly: MechanicId[] = ['stones', 'water', 'sluices', 'arches', 'lava', 'lavaStones', 'lavaCut', 'lavaBack', 'lavaLaunch', 'ash', 'bomb', 'slinger', 'recoil', 'mines', 'dispenser', 'charge', 'buried', 'beams', 'mirrors', 'prisms', 'panes', 'gem', 'lightBelts', 'turntable', 'portal', 'seedlings', 'switchBelts'];
    for (const m of MECHANICS.filter((e) => !e.basic && !labOnly.includes(e.id))) expect(reachable).toContain(m.id);
    expect(mechanicsIn(findLevel('tidelab-01')!.level)).toContain('stones');
    expect(mechanicsIn(findLevel('tidelab-06')!.level)).toContain('water');
    expect(mechanicsIn(findLevel('tidelab-11')!.level)).toContain('sluices');
    expect(mechanicsIn(findLevel('tidelab-06')!.level)).not.toContain('sluices');
  });

  it('show half a lying block burning, then a stone cooling down a stream and one in a pool', () => {
    const burn = run(entry('lava'));
    expect(burn[1].burned).toEqual([{ x: 1, y: 1 }]);
    expect(burn[1].state.block).toEqual({ x: 1, y: 1, o: 'X' });
    const stones = run(entry('lavaStones')).flatMap((r) => (r.nudged ? [r.nudged] : []));
    expect(stones.map((n) => [!!n.lodged, !!n.ride])).toEqual([[true, true], [true, false]]);
    expect(mechanicsIn(findLevel('lavalab-01')!.level)).toEqual(['lava']);
    expect(mechanicsIn(findLevel('minelab-01')!.level)).toEqual(['bomb']);
    expect(mechanicsIn(findLevel('lavalab-02')!.level)).toEqual(expect.arrayContaining(['lava', 'lavaStones', 'stones']));
  });

  it('show one switch color swapping two streams, then a stone holding a river cut', () => {
    const cut = entry('lavaCut');
    // Where each stream crosses the path: 4,1 and 7,1.
    const lava = (r: ReturnType<typeof run>[number]) => [4, 7].map((x) => lavaAt(cut.level, r.state, x, 1));
    const swaps = run(cut);
    expect(lava(swaps[0])).toEqual([true, false]);
    expect(lava(swaps[1])).toEqual([false, true]);
    expect(lava(swaps[3])).toEqual([true, false]);
    expect(swaps[5].outcome).toBe('win');
    const back = entry('lavaBack');
    const rolls = run(back);
    // The stone on the held switch keeps the river cut while the block is out on its bed.
    expect(rolls[0].nudged?.to).toEqual({ x: 2, y: 0 });
    expect(rolls[2].state.block).toEqual({ x: 5, y: 2, o: 'S' });
    expect(lavaAt(back.level, rolls[2].state, 6, 2)).toBe(false);
    expect(rolls[4].outcome).toBe('win');
    expect(mechanicsIn(findLevel('lavalab-02')!.level)).not.toContain('lavaCut');
    expect(mechanicsIn(findLevel('lavalab-03')!.level)).toContain('lavaCut');
    expect(mechanicsIn(findLevel('lavalab-03')!.level)).not.toContain('lavaBack');
    expect(mechanicsIn(findLevel('lavalab-04')!.level)).toEqual(expect.arrayContaining(['lavaCut', 'lavaBack', 'hold']));
  });

  it('show a stone loaded onto a dry bed and launched by the lava let back', () => {
    const launch = entry('lavaLaunch');
    const rolls = run(launch);
    // Nudged onto the bed, where it lies loose; the press lets the lava back and it cools against the low wall.
    expect(rolls[0].nudged?.to).toEqual({ x: 1, y: 2 });
    expect(rolls[2].state.lodged).toEqual([2 * launch.level.width + 4]);
    expect(rolls[4].outcome).toBe('win');
    expect(mechanicsIn(findLevel('lavalab-04')!.level)).not.toContain('lavaLaunch');
    expect(mechanicsIn(findLevel('lavalab-05')!.level)).toEqual(expect.arrayContaining(['lavaCut', 'lavaLaunch', 'lavaStones']));
  });

  it('show the block pressing the fuse: the blast opens the cracked wall', () => {
    const bomb = run(entry('bomb'));
    expect(bomb[0].fused).toEqual([{ x: 1, y: 0 }]);
    expect(bomb[0].blast?.opened).toEqual([{ x: 4, y: 0 }]);
    expect(bomb[0].state.bomb).toBeUndefined();
    expect(bomb[1].blast).toBeUndefined();
    expect(bomb[3].outcome).toBe('win');
    expect(mechanicsIn(entry('bomb').level)).toContain('bomb');
  });

  it('show the bomb kicked into the slinger, flung north into the rubble: the 3×1 opens all three', () => {
    const sling = run(entry('slinger'));
    expect(sling[2].fling).toEqual({ from: { x: 5, y: 3 }, to: { x: 5, y: 0 }, dir: 'up', end: 'rubble' });
    expect(sling[2].blast?.opened.map((c) => c.x).sort()).toEqual([4, 5, 6]);
    expect(sling[8].outcome).toBe('win');
    expect(mechanicsIn(entry('slinger').level)).toEqual(['bomb', 'slinger']);
  });

  it('show the bomb flung straight back at the block that kicked it in, throwing it over the gap', () => {
    const recoil = run(entry('recoil'));
    expect(recoil[2].fling).toEqual({ from: { x: 9, y: 0 }, to: { x: 8, y: 0 }, dir: 'left', end: 'block' });
    expect(recoil[2].state.block).toEqual({ x: 2, y: 0, o: 'X' });
    expect(recoil[3].outcome).toBe('win');
    expect(mechanicsIn(entry('recoil').level)).toEqual(['bomb', 'slinger', 'recoil']);
    // Mine-10 and mine-11 are the first to load a slinger from in front, along its line.
    expect(mechanicsIn(findLevel('mine-10')!.level)).toContain('recoil');
    expect(mechanicsIn(findLevel('mine-08')!.level)).not.toContain('recoil');
    // Coral Cay's tubes are bamboo; the scene that teaches them there is too.
    expect(MECHANICS.filter((m) => m.bamboo).map((m) => m.id)).toEqual(['tubesWater']);
  });

  it('show a stone nudged onto a mine: the cracked wall falls, the floor behind it is gone for good', () => {
    const mines = run(entry('mines'));
    expect(mines[0].mines?.[0]).toMatchObject({ x: 3, y: 3, opened: [{ x: 3, y: 2 }], holes: [{ x: 3, y: 3 }, { x: 2, y: 3 }] });
    expect(mines[0].sank).toEqual([{ x: 3, y: 3 }]);
    expect(mines[1].state.blown).toBe(1);
    expect(mines[5].outcome).toBe('win');
    expect(mechanicsIn(entry('mines').level)).toEqual(['stones', 'mines']);
    expect(mechanicsIn(findLevel('minelab-09')!.level)).toEqual(['mines']);
  });

  it('show the fuse beside a charge throwing the block back over the gap, and its whole island dropping', () => {
    const c = run(entry('charge'));
    expect(c[1].mines).toMatchObject([{ x: 7, y: 0, charge: true, launch: 'left' }]);
    expect(c[1].mines?.[0].holes?.length).toBe(8);
    expect(c[1].state.block).toEqual({ x: 1, y: 0, o: 'X' });
    expect(c[2].outcome).toBe('win');
    expect(mechanicsIn(entry('charge').level)).toEqual(['charge']);
  });

  it('show the crate uncovering a buried switch, and the switch putting out the bridge to the goal', () => {
    const b = run(entry('buried'));
    expect(b[0].blast?.opened).toEqual([{ x: 4, y: 0 }]);
    expect(b[0].state.bridges).toBe(0);
    expect(b[2].pressed).toEqual([{ x: 4, y: 0 }]);
    expect(b[2].state.bridges).toBe(1);
    expect(b[5].outcome).toBe('win');
    expect(mechanicsIn(entry('buried').level)).toEqual(['bomb', 'buried']);
  });

  it('show the button raising a bomb out of the empty hatch, then the fuse blasting the wall above it', () => {
    const d = entry('dispenser');
    expect(d.level.bombEmpty).toBe(true);
    const rolls = run(d);
    expect(rolls[0].bombDrop).toEqual({ x: 5, y: 1 });
    expect(rolls[1].blast?.opened).toEqual([{ x: 5, y: 0 }]);
    expect(rolls[5].outcome).toBe('win');
    expect(mechanicsIn(d.level)).toEqual(['bomb', 'dispenser']);
  });

  it('show a shadow dropping the wall beside a beam, and the block tipping into the gap', () => {
    const b = run(entry('beams'));
    // The press fires the crystal. Lying short of the beam the wall is up; standing in it the wall drops.
    expect(b.map((r) => r.state.bridges & 1)).toEqual([1, 0, 1, 1]);
    expect(b[3].outcome).toBe('win');
    expect(mechanicsIn(findLevel('crystallab-01')!.level)).toEqual(['beams', 'mirrors']);
  });

  it('show a press turning a mirror, and the bridge its light puts out', () => {
    const b = run(entry('mirrors'));
    expect(initialState(entry('mirrors').level).bridges & 1).toBe(0);
    expect(b[0].state.bridges & 1).toBe(1);
    expect(b[3].outcome).toBe('win');
  });

  it('show two beams merging in a prism, and the strong one melting the wall in the lane', () => {
    const b = run(entry('prisms'));
    expect(b[0].melted).toEqual([{ x: 3, y: 3 }, { x: 4, y: 3 }]);
    expect(b.map((r) => r.outcome)).toEqual(['ok', 'ok', 'ok', 'win']);
  });

  it('show a block walking toward a crystal on its light', () => {
    const e = entry('panes');
    const b = run(e);
    expect(b.map((r) => r.outcome)).toEqual(['ok', 'ok', 'ok', 'win']);
    // Standing on the middle pane, the two beyond it are gaps.
    expect(paned(e.level, b[1].state).tiles.slice(3, 8)).toEqual([Tile.Floor, Tile.Floor, Tile.Floor, Tile.Empty, Tile.Empty]);
  });

  it('show the crystal block joining two beams, then crossing solid where the walls stood', () => {
    const b = run(entry('gem'));
    expect(b.map((r) => !!r.state.gem).slice(0, 3)).toEqual([true, true, false]);
    expect(b[1].melted).toEqual([{ x: 4, y: 3 }, { x: 5, y: 3 }]);
    expect(b[9].outcome).toBe('win');
  });

  it('show a belt pushing as laid out of a shadow, then back once its crystal is lit', () => {
    const b = run(entry('lightBelts'));
    expect(b.map((r) => r.motions.filter((m) => m.kind === 'push').map((m) => m.dir))).toEqual([['down'], [], ['up'], [], []]);
    expect(b[4].outcome).toBe('win');
  });

  it('show a press turning a belt round, and the turned belt carrying the block on', () => {
    const e = entry('switchBelts');
    const b = run(e);
    expect(b.flatMap((r) => r.motions.filter((m) => m.kind === 'push').map((m) => m.dir))).toContain('right');
    expect(b.some((r) => r.pressed.length)).toBe(true);
    expect(b[b.length - 1].outcome).toBe('win');
    expect(mechanicsIn(e.level)).toEqual(['belts', 'switchBelts']);
  });

  it('show the ash switch coating a standing block, then three moves on lava counting it down', () => {
    const ash = run(entry('ash'));
    expect(ash[1].ashed).toEqual({ x: 3, y: 0 });
    expect(ash.slice(1, 5).map((r) => r.state.ash)).toEqual([3, 2, 1, undefined]);
    expect(ash[2].spent).toEqual([{ x: 5, y: 0 }]);
    expect(ash[5].outcome).toBe('win');
    expect(mechanicsIn(entry('ash').level)).toEqual(expect.arrayContaining(['lava', 'ash']));
  });

  it('show a ride held at a raised sluice, then carried over it once a press lowers it', () => {
    const results = run(entry('sluices'));
    // Into the stream: carried a tile, then held against the raised gate, out on the water.
    expect(results[1].motions.map((m) => m.kind)).toEqual(['ride']);
    expect(results[1].state.block).toEqual({ x: 2, y: 1, o: 'X' });
    expect(results[1].outcome).toBe('ok');
    expect(results[3].pressed).toEqual([{ x: 4, y: 0 }]);
    // Lowered, the water carries the block over the gate until it's half on the bank, and it wins.
    expect(results[5].state.block).toEqual({ x: 5, y: 1, o: 'X' });
    expect(results[6].outcome).toBe('win');
  });

  it('show a standing ride held at a low arch, then rolled back and carried under it lying', () => {
    const results = run(entry('arches'));
    expect(results[1].state.block).toEqual({ x: 4, y: 3, o: 'S' });
    expect(results[1].outcome).toBe('ok');
    expect(results[2].motions.map((m) => m.kind)).toEqual(['ride']);
    expect(results[2].state.block).toEqual({ x: 6, y: 3, o: 'X' });
    expect(results[3].outcome).toBe('win');
  });

  it('show a lying tall block carried until its front end is ashore, then stood up on the goal', () => {
    const results = run(entry('shapesWater'));
    expect(results[1].motions.map((m) => m.kind)).toEqual(['ride']);
    expect(results[1].state.block).toEqual({ x: 4, y: 1, o: 'X', n: 3 });
    expect(results[2].outcome).toBe('win');
  });

  it('show a standing block held at a tube, then carried through it lying along it', () => {
    const results = run(entry('tubesWater'));
    expect(results[1].held?.map((h) => [h.x, h.y])).toEqual([[6, 0]]);
    expect(results[2].motions.map((m) => m.kind)).toEqual(['ride', 'slide']);
    expect(results[2].state.block).toEqual({ x: 8, y: 0, o: 'X' });
    expect(results[3].outcome).toBe('win');
  });

  it('show a ride ending on a belt that pushes the block into the next stream, all in one move', () => {
    const results = run(entry('beltsWater'));
    expect(results[1].motions.map((m) => m.kind)).toEqual(['ride', 'push', 'ride']);
    expect(results[1].state.block).toEqual({ x: 3, y: 4, o: 'S' });
    expect(results[3].outcome).toBe('win');
  });

  it('show the block carried until it holds half on the bank, then carried to the bank', () => {
    const results = run(entry('water'));
    expect(results[2].motions.map((m) => m.kind)).toEqual(['ride']);
    expect(results[2].state.block).toEqual({ x: 3, y: 0, o: 'X' });
    expect(results[3].motions.map((m) => m.kind)).toEqual(['ride']);
  });

  it('show a stone nudged onto a switch, and a bump from two tiles off', () => {
    const results = run(entry('stones'));
    expect(results[0].nudged).toEqual({ from: { x: 1, y: 0 }, to: { x: 2, y: 0 }, lost: false });
    expect(results[0].pressed).toEqual([{ x: 2, y: 0 }]);
    expect(results[1].outcome).toBe('bump');
  });

  it("show a held switch keeping its wall down, and the lights going out mid-crossing", () => {
    const hold = run(entry('hold'));
    const level = entry('hold').level;
    // Held from the split on: the wall is down while the cubes cross; letting go raises it.
    expect(wallUp(Tile.WallUp, 0, hold[1].state.bridges, level.bridgesOn)).toBe(false);
    expect(wallUp(Tile.WallUp, 0, hold[hold.length - 1].state.bridges, level.bridgesOn)).toBe(true);
    expect(mechanicsIn(level)).toContain('hold');
    expect(mechanicsIn(entry('lights').level)).toContain('lights');
    expect(mechanicsIn(findLevel('chasmlab-02')!.level)).toEqual(expect.arrayContaining(['hold', 'split']));
  });
});
