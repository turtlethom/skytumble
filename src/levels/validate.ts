import { blockCells, blockLength, buriedMask, findGoal, holed, initialState, isRing, isSolid, isWall, lavaOf, layerView, play, ringLocked, tileAt, unburied, widestIsland } from '../game/rules';
import { solve } from '../game/solver';
import { lampOf } from '../game/ascii';
import { crystalColor, crystalWalls, hasLight, isCrystal, struckWalls, traceLight, wallChain } from '../game/beams';
import { Block, Level, MAX_CRYSTAL_WALLS, Move, State, Tile } from '../game/types';
import { Chapter, HandmadeLevel } from './format';

/**
 * Distinct ways a solution can use ice. The one-trick guard asks for at least two, so a level
 * can't be "roll onto the ice once and watch".
 */
export type IceUse =
  | 'slide' // a lying block glided across ice
  | 'grip' // came to rest standing on ice
  | 'anchor' // rolled to rest lying half on ice, so the whole-block rule kept it from sliding
  | 'brake' // a raised wall stopped a slide on the tile before it
  | 'held' // a raised wall kept a belt from pushing
  | 'slide→belt' // a slide ended fully on conveyors, which then pushed
  | 'belt→slide' // a conveyor pushed the block onto ice, and it slid on
  | 'slide→switch'; // a slide's resting place pressed a switch

/** Distinct ways a solution can use launch pads; the `pads` signature asks for two. */
export type PadUse =
  | 'fling' // a standing block was flung (long)
  | 'hop' // a lying block hopped (short)
  | 'chain' // a landing fired more pads in the same move
  | 'flight→switch' // a flight's landing pressed a switch
  | 'flight→goal' // a flight landed upright on the goal
  | 'anchor' // came to rest lying half on a pad, so it didn't fire
  | 'belt→pad' // a belt pushed the block onto pads that fired
  | 'flight→belt' // a flight landed on belts that pushed it
  | 'short'; // a raised wall on the landing stopped a flight short, standing before it

/** Distinct ways a solution can use gravity flips; the `gravity` signature asks for two. */
export type FlipUse =
  | 'flip up' // flipped from the ground to the ceiling
  | 'flip down' // flipped from the ceiling back to the ground
  | 'lying flip' // flipped while lying across two flip tiles
  | 'belt→flip' // a belt pushed the block onto flip tiles that fired
  | 'flight→flip' // a pad flight landed on flip tiles that fired
  | 'flip→pad' // a flip landed the block on pads that fired
  | 'cross-layer press' // pressed a switch that drives bridges, walls or rings on the other floor
  | 'locked' // came to rest fully on flip rings that were locked, so they didn't fire
  | 'unlocked'; // flipped through a ring that was locked at the start, after a press opened it

export function flipUses(level: Level, moves: Move[], from?: State): FlipUse[] {
  const uses = new Set<FlipUse>();
  if (!level.ceiling) return [];
  // Which floors each bridge group has tiles on.
  const groupLayers = new Map<number, Set<number>>();
  for (const layer of [0, 1]) {
    const view = layerView(level, layer);
    view.tiles.forEach((t, i) => {
      if (t !== Tile.Bridge && t !== Tile.BridgeReversed && !isWall(t) && !(isRing(t) && view.groups[i] >= 0)) return;
      if (!groupLayers.has(view.groups[i])) groupLayers.set(view.groups[i], new Set());
      groupLayers.get(view.groups[i])!.add(layer);
    });
  }
  let state = from ?? initialState(level);
  const start = state;
  for (const dir of moves) {
    const r = play(level, state, dir);
    let layer = state.layer ?? 0;
    if (r.locked) uses.add('locked');
    r.motions.forEach((m, i) => {
      if (m.kind !== 'flip') return;
      uses.add(layer === 0 ? 'flip up' : 'flip down');
      if (blockCells(m.from).some(([x, y]) => ringLocked(level, start, x, y, layer))) uses.add('unlocked');
      if (m.from.o !== 'S') uses.add('lying flip');
      const before = r.motions[i - 1]?.kind;
      if (r.motions[i + 1]?.kind === 'fly') uses.add('flip→pad');
      if (before === 'push') uses.add('belt→flip');
      if (before === 'fly') uses.add('flight→flip');
      layer = 1 - layer;
    });
    const view = layerView(level, r.state.layer ?? 0);
    for (const c of r.pressed) {
      const g = view.groups[c.y * level.width + c.x];
      if (groupLayers.get(g)?.has(1 - (r.state.layer ?? 0))) uses.add('cross-layer press');
    }
    state = r.state;
  }
  return [...uses];
}

/** Distinct ways a solution can use shapes; the `shapes` signature asks for two. */
export type ShapeUse =
  | 'become cube'
  | 'become tall'
  | 'back to normal'
  | 'cube crosses fragile' // a cube rested standing on a fragile tile
  | 'tall spans a gap' // a lying tall block rested with its middle over nothing
  | 'tall presses extra-heavy'
  | 'shaped goal' // won as a cube or a tall block
  | 'tube slide' // a block slid through a glass tube (the cube rolling in, or a lying block fed in by belts)
  | 'long tube slide'; // a lying normal or tall block, fed in by belts, slid through a glass tube

export function shapeUses(level: Level, moves: Move[]): ShapeUse[] {
  const uses = new Set<ShapeUse>();
  let state = initialState(level);
  for (const dir of moves) {
    const r = play(level, state, dir);
    const b = r.state.block;
    const view = layerView(level, r.state.layer ?? 0);
    if (r.reshaped) uses.add(r.reshaped.to === 1 ? 'become cube' : r.reshaped.to === 3 ? 'become tall' : 'back to normal');
    if (blockLength(b) === 1 && tileAt(view, b.x, b.y) === Tile.Fragile) uses.add('cube crosses fragile');
    if (blockLength(b) === 3 && b.o !== 'S') {
      const [mx, my] = blockCells(b)[1];
      if (!isSolid(view, mx, my, r.state.bridges)) uses.add('tall spans a gap');
    }
    if (r.pressed.some((c) => tileAt(view, c.x, c.y) === Tile.ExtraHeavy)) uses.add('tall presses extra-heavy');
    if (r.outcome === 'win' && blockLength(b) !== 2) uses.add('shaped goal');
    for (const m of r.motions.filter((m) => tubeSlide(view, m))) uses.add(blockLength(m.from) === 1 ? 'tube slide' : 'long tube slide');
    state = r.state;
  }
  return [...uses];
}

export interface LevelReport {
  id: string;
  /** The solver's optimal move count, or null if unsolvable. */
  par: number | null;
  /** States the solver explored: a rough measure of how much there is to figure out. */
  explored: number;
  iceUses: IceUse[];
  pushes: number;
  padUses: PadUse[];
  flipUses: FlipUse[];
  shapeUses: ShapeUse[];
  errors: string[];
}

/** Whether a motion is a slide through a glass tube: it starts with a part of the block in one. */
function tubeSlide(level: Level, m: { kind: string; from: Parameters<typeof blockCells>[0] }): boolean {
  return m.kind === 'slide' && blockCells(m.from).some(([x, y]) => tileAt(level, x, y) === Tile.Door);
}

export function iceUses(level: Level, moves: Move[]): { uses: IceUse[]; pushes: number } {
  const uses = new Set<IceUse>();
  let pushes = 0;
  let state = initialState(level);
  for (const dir of moves) {
    const r = play(level, state, dir);
    // Slides through glass tubes are tube uses, not ice uses.
    const kinds = r.motions.map((m) => (tubeSlide(level, m) ? 'tube' : m.kind));
    pushes += kinds.filter((k) => k === 'push').length;
    if (kinds.includes('slide')) uses.add('slide');
    for (let i = 1; i < kinds.length; i++) {
      if (kinds[i - 1] === 'slide' && kinds[i] === 'push') uses.add('slide→belt');
      if (kinds[i - 1] === 'push' && kinds[i] === 'slide') uses.add('belt→slide');
    }
    if (kinds[kinds.length - 1] === 'slide' && r.pressed.length > 0) uses.add('slide→switch');
    for (const h of r.held ?? []) if (r.motions[h.after - 1]?.kind !== 'fly') uses.add(h.belt ? 'held' : 'brake');
    const b = r.state.block;
    const onIce = blockCells(b).filter(([x, y]) => tileAt(level, x, y) === Tile.Ice).length;
    if (b.o === 'S' && onIce === 1) uses.add('grip');
    // Every lengthwise slide ends half on ice, so only a roll that stopped there counts as anchoring.
    if (b.o !== 'S' && onIce === 1 && r.motions.length === 0) uses.add('anchor');
    state = r.state;
  }
  return { uses: [...uses], pushes };
}

export function padUses(level: Level, moves: Move[]): PadUse[] {
  const uses = new Set<PadUse>();
  let state = initialState(level);
  for (const dir of moves) {
    const r = play(level, state, dir);
    const flights = r.motions.filter((m) => m.kind === 'fly');
    for (const f of flights) uses.add(f.from.o === 'S' ? 'fling' : 'hop');
    if (flights.length > 1) uses.add('chain');
    for (const h of r.held ?? []) if (!h.belt && r.outcome !== 'fall' && r.motions[h.after - 1]?.kind === 'fly') uses.add('short');
    for (let i = 1; i < r.motions.length; i++) {
      const [a, b] = [r.motions[i - 1].kind, r.motions[i].kind];
      if (a === 'push' && b === 'fly') uses.add('belt→pad');
      if (a === 'fly' && b === 'push') uses.add('flight→belt');
    }
    const landed = r.motions.length > 0 && r.motions[r.motions.length - 1].kind === 'fly';
    if (landed && r.pressed.length > 0) uses.add('flight→switch');
    if (landed && r.outcome === 'win') uses.add('flight→goal');
    const b = r.state.block;
    const onPads = blockCells(b).filter(([x, y]) => tileAt(level, x, y) === Tile.Pad).length;
    if (b.o !== 'S' && onPads === 1) uses.add('anchor');
    state = r.state;
  }
  return [...uses];
}

/**
 * Walls mix with everything: ice and belts (Frost Isle), pads (Windy Peaks), flips (Starfall) and
 * shapes (Toybox, in its lab). Hedges stay in First Glade, with the basics only, on one floor.
 */
const NOT_WITH_HEDGES = [Tile.ShapeSwitch, Tile.ExtraHeavy, Tile.Flip, Tile.Pad, Tile.Ice, Tile.Conveyor];

/** Rings with a wall directly over (or under) them on the other floor, where a flip would land inside the wall. */
export function wallsOverRings(level: Level): { x: number; y: number; layer: number }[] {
  if (!level.ceiling) return [];
  const out: { x: number; y: number; layer: number }[] = [];
  for (const layer of [0, 1]) {
    const here = layerView(level, layer).tiles;
    const there = layerView(level, 1 - layer).tiles;
    here.forEach((t, i) => {
      if (isRing(t) && isWall(there[i])) out.push({ x: i % level.width, y: Math.floor(i / level.width), layer });
    });
  }
  return out;
}

/** Glass tubes are Toybox's: they mix with the basics, shapes, walls and belts until their other interactions are settled. */
const NOT_WITH_GATES = [Tile.Ice, Tile.Pad, Tile.Flip, Tile.FlipLocked, Tile.Hedge];

function mixesGates(level: Level): boolean {
  const tiles = [...level.tiles, ...(level.ceiling?.tiles ?? [])];
  return tiles.includes(Tile.Door) && (!!level.ceiling || tiles.some((t) => NOT_WITH_GATES.includes(t)));
}

/** Splitting is new (Splatter Studio's split lab): one floor, no hedges, shape switches or marked goals while its rules settle. */
function mixesSplits(level: Level): boolean {
  const tiles = [...level.tiles, ...(level.ceiling?.tiles ?? [])];
  return tiles.includes(Tile.Splitter) && (!!level.ceiling || !!level.startShape || tiles.some((t) => t === Tile.Hedge || t === Tile.ShapeSwitch || t === Tile.ExtraHeavy) || level.tiles.some((t, i) => t === Tile.Goal && level.groups[i] > 0));
}

/** Paint (Splatter Studio): one floor, no hedges, shapes beyond a cube start, flip rings or tall goals. Pads joined 2026-11-22 (Pad Lab). */
function mixesPaint(level: Level): boolean {
  const tiles = [...level.tiles, ...(level.ceiling?.tiles ?? [])];
  const paints = tiles.includes(Tile.Tray) || tiles.includes(Tile.Gate) || tiles.includes(Tile.Wash) || !!level.startPaint;
  const others = tiles.some((t) => t === Tile.Hedge || t === Tile.ShapeSwitch || t === Tile.ExtraHeavy || t === Tile.Flip || t === Tile.FlipLocked);
  // A cube goal is fine: a cube start needs one (paintlab-01). Tall goals wait with tall blocks.
  return paints && (!!level.ceiling || level.startShape === 3 || others || level.tiles.some((t, i) => t === Tile.Goal && level.groups[i] === 3));
}

function mixesWalls(level: Level): boolean {
  const tiles = [...level.tiles, ...(level.ceiling?.tiles ?? [])];
  return (tiles.includes(Tile.Hedge) || tiles.includes(Tile.Seedling)) && (!!level.ceiling || !!level.startShape || tiles.some((t) => NOT_WITH_HEDGES.includes(t)));
}

/**
 * The Chasm's pieces (settled 2026-11-24): one kind per color, so a held switch's color has no press
 * switches; a light color is never also a switch color; every dark color has a light switch and every
 * light switch has dark tiles to light.
 */
/** The tiles stones may share a level with, until their meetings with other pieces are settled (the water lab). */
// Held switches since cay-11 (2026-11-29): a stone resting on one holds it, as the block does.
const STONE_TILES = new Set([Tile.Empty, Tile.Floor, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.Bridge, Tile.BridgeReversed, Tile.Water, Tile.SluiceUp, Tile.SluiceDown, Tile.Arch, Tile.Pad, Tile.Splitter, Tile.Spring, Tile.Lava, Tile.Vent, Tile.Ash, Tile.Crank, Tile.Portal]);
/** The tiles water shares a level with in the water lab: the basics, stones, walls and sluices, pads, splitters and held switches. */
// Shapes joined 2026-11-29 (batch 3): a cube and a standing tall block ride like the standing block; a
// lying tall block rides only wholly on flowing water. Stones still meet only the normal block.
// Belts joined 2026-11-29 (batch 4, the user: "go with your recommendations"): a belt is to water as a
// pad is, in the motion loop: a push that leaves the block wholly on water rides at once, and a ride ending
// on belts is pushed if nothing pushed that move. Stones and belts stay apart (STONE_TILES has no belt).
// Tubes joined the same day: a tube is its own tile, needing no ground, so it can cross a stream; a slide out
// of its far end onto water rides, and a ride reaching a tube stops against it like a raised wall.
const WATER_TILES = new Set([...STONE_TILES, Tile.WallUp, Tile.WallDown, Tile.Spring, Tile.HoldSwitch, Tile.ShapeSwitch, Tile.ExtraHeavy, Tile.Conveyor, Tile.Door]);

/**
 * Water's checks (Tide Lab): one floor, the lab's pieces only (shapes since 2026-11-29), and no loop of flowing
 * water, since a ride round one would never end: a loop needs an eddy (sluices count as lowered).
 */
export function waterErrors(level: Level): string[] {
  const water = (t: Tile) => t === Tile.Water || t === Tile.Arch || t === Tile.SluiceUp || t === Tile.SluiceDown || t === Tile.Spring;
  if (!level.tiles.some(water) && !level.ceiling?.tiles.some(water)) return [];
  const errors: string[] = [];
  if (level.ceiling) errors.push('water stays on one floor');
  if (level.tiles.some((t) => !WATER_TILES.has(t))) errors.push('water only mixes with the basics, shapes, stones, walls and sluices, pads, splitters, held switches, belts and tubes, until its other meetings are settled');
  const w = level.width;
  const flow = (i: number): number | null => {
    const t = level.tiles[i];
    if (t === Tile.Water) return level.groups[i] === 4 ? null : level.groups[i];
    if (t === Tile.Arch) return level.groups[i];
    return t === Tile.SluiceUp || t === Tile.SluiceDown ? level.groups[i] >> 2 : null;
  };
  const deltas = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  // Every current pours out of a spring (the user's call, 2026-11-27: water comes out of a block on the
  // board): a flowing tile no other flowing tile leads into needs a spring just upstream of it.
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < level.height ? y * w + x : -1);
  level.tiles.forEach((t, i) => {
    if (t === Tile.Spring && level.groups[i] < 0) errors.push(`the spring at ${i % w},${Math.floor(i / w)} pours into no current: put water flowing away from it beside it`);
    const f = flow(i);
    if (f === null) return;
    const [x, y] = [i % w, Math.floor(i / w)];
    const fed = deltas.some(([dx, dy], d) => {
      const j = at(x - dx, y - dy);
      return j >= 0 && flow(j) === d;
    });
    if (fed) return;
    const up = at(x - deltas[f][0], y - deltas[f][1]);
    // A whirlpool keeps its water going round: a tile beside an eddy is fed by it (at a ring's corner,
    // from the side).
    if (deltas.some(([dx, dy]) => { const j = at(x + dx, y + dy); return j >= 0 && level.tiles[j] === Tile.Water && level.groups[j] === 4; })) return;
    if (up < 0 || level.tiles[up] !== Tile.Spring || level.groups[up] !== f) errors.push(`the current starting at ${x},${y} pours out of nothing: put a spring (Y) just upstream of it`);
  });
  const reported = new Set<number>();
  level.tiles.forEach((_, start) => {
    if (flow(start) === null || reported.has(start)) return;
    const seen: number[] = [];
    for (let i: number | null = start; i !== null; ) {
      if (seen.includes(i)) {
        if (!seen.slice(seen.indexOf(i)).some((c) => reported.has(c))) {
          errors.push(`the current through ${i % w},${Math.floor(i / w)} loops with no eddy: a ride round it would never end`);
          seen.slice(seen.indexOf(i)).forEach((c) => reported.add(c));
        }
        break;
      }
      seen.push(i);
      const f = flow(i);
      if (f === null) break;
      const x: number = (i % w) + deltas[f][0];
      const y: number = Math.floor(i / w) + deltas[f][1];
      i = x >= 0 && y >= 0 && x < w && y < level.height && flow(y * w + x) !== null ? y * w + x : null;
    }
  });
  return errors;
}
/** The tiles lava shares a level with so far: the basics, stones, walls, held switches and pads (splitters, shapes, belts and tubes come with the world's batches). */
// Splitters and the cube switch joined 2026-12-09 (Cinderfall's batch 3; frozen as the code had them:
// no split toward lava until 2026-12-18, when the user allowed it for Hot Seat; an idle cube holds a held switch, lava coming back burns it). Shapes stay to
// the cube and the normal block.
const LAVA_TILES = new Set([Tile.Empty, Tile.Floor, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Pad, Tile.Lava, Tile.Vent, Tile.Splitter, Tile.ShapeSwitch, Tile.Ash]);

/** Lava's checks (2026-12-04): one floor, its settled partners only, and every stream from one source, never meeting another or itself. */
export function lavaErrors(level: Level): string[] {
  const lava = (t: Tile) => t === Tile.Lava || t === Tile.Vent;
  const ash = level.tiles.includes(Tile.Ash) || !!level.ceiling?.tiles.includes(Tile.Ash);
  if (!level.tiles.some(lava) && !level.ceiling?.tiles.some(lava)) return ash ? ['the ash coat only matters with lava: an ash switch needs lava in the level'] : [];
  if (level.ash !== undefined && !(Number.isInteger(level.ash) && level.ash >= 1 && level.ash <= 7)) return [`ash: expected 1 to 7 moves on lava, got ${level.ash}`];
  const errors: string[] = [];
  if (level.ceiling) errors.push('lava stays on one floor');
  if (level.startShape === 3 || level.tiles.some((t, i) => t === Tile.ShapeSwitch && level.groups[i] === 3)) errors.push('lava only meets the cube and the normal block so far, not the tall block');
  if (level.tiles.some((t) => !LAVA_TILES.has(t))) errors.push('lava only mixes with the basics, stones, walls, held switches, pads, splitters and the cube switch, until its other meetings are settled');
  const w = level.width;
  const deltas = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const flow = (i: number) => (lava(level.tiles[i]) ? lavaOf(level.groups[i]).dir : 4);
  const feeders = (i: number) => {
    const [x, y] = [i % w, Math.floor(i / w)];
    return deltas.flatMap(([dx, dy], d) => {
      const [fx, fy] = [x - dx, y - dy];
      const j = fy * w + fx;
      return fx >= 0 && fy >= 0 && fx < w && fy < level.height && flow(j) === d ? [j] : [];
    });
  };
  level.tiles.forEach((t, i) => {
    const at = `${i % w},${Math.floor(i / w)}`;
    if (t === Tile.Vent && flow(i) === 4) errors.push(`the lava source at ${at} pours into no stream: put a stream ($) flowing away from it beside it`);
    if (t !== Tile.Lava || flow(i) === 4) return;
    const fed = feeders(i);
    if (fed.length > 1) errors.push(`two lava streams meet at ${at}: every stream has one source, so a switch works the whole of it`);
    // Up the stream to its source; a loop never gets there.
    let up = i;
    for (let k = 0; k <= level.tiles.length && level.tiles[up] === Tile.Lava; k++) up = feeders(up)[0] ?? -1;
    if (up < 0 || level.tiles[up] !== Tile.Vent) errors.push(`the lava stream at ${at} comes from no source: put a source (E) just upstream of its first tile`);
  });
  return errors;
}

/** At most this many stones: each is a decision, and every stone's cell is in the solver's key. */
export const MAX_STONES = 3;

export function stoneErrors(level: Level): string[] {
  const stones = level.stones ?? [];
  if (!stones.length) return [];
  const errors: string[] = [];
  if (stones.length > MAX_STONES) errors.push(`${stones.length} stones: at most ${MAX_STONES} per level`);
  if (level.ceiling) errors.push('stones stay on one floor');
  if (level.startShape) errors.push('stones only meet the normal block, until shapes with stones are settled');
  // Walls, moving or not (Coral Cay, 2026-11-27): a raised wall stops a stone like anything standing, and
  // a wall that comes up under a resting stone waits until the stone is nudged off, as under the block.
  // Fuse switches and cracked walls (the mine, 2026-12-19): a blast shatters a stone beside it.
  // A dispense button (2026-12-20): a stone nudged onto it presses it.
  if (level.tiles.some((t) => !STONE_TILES.has(t) && t !== Tile.WallUp && t !== Tile.WallDown && t !== Tile.Fuse && t !== Tile.Cracked && t !== Tile.Slinger && t !== Tile.Mine && t !== Tile.Dispenser && t !== Tile.Charge)) errors.push('stones only mix with the basics (floor, switches, bridges), held switches, walls, water, lava, sluices, pads and splitters, until their other meetings are settled');
  return errors;
}

/**
 * The bomb's pieces (the mine, phases 1 and 2, 2026-12-19): the basics, walls, stones and held switches, on
 * one floor; one bomb, with a fuse switch to set it off or a slinger to fling it; fuse switches, slingers and
 * cracked walls only with a bomb.
 */
const BOMB_TILES = new Set([Tile.Empty, Tile.Floor, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Fuse, Tile.Cracked, Tile.Slinger, Tile.Mine, Tile.Dispenser, Tile.Charge]);

export function bombErrors(level: Level): string[] {
  const fuses = level.tiles.includes(Tile.Fuse) || !!level.ceiling?.tiles.includes(Tile.Fuse);
  const cracks = level.tiles.includes(Tile.Cracked) || !!level.ceiling?.tiles.includes(Tile.Cracked);
  const slingers = level.tiles.includes(Tile.Slinger) || !!level.ceiling?.tiles.includes(Tile.Slinger);
  const mines = !!level.mines?.length || !!level.ceiling?.tiles.includes(Tile.Mine);
  const buttons = level.tiles.includes(Tile.Dispenser) || !!level.ceiling?.tiles.includes(Tile.Dispenser);
  const errors: string[] = [];
  // The minefield (2026-12-20): mines go off without a crate, so they can stand alone, with cracked walls to open.
  if (mines) {
    if (level.ceiling) errors.push('mines stay on one floor');
    if (level.startShape) errors.push('mines only meet the normal block, until shapes with them are settled');
    if (level.tiles.some((t) => !BOMB_TILES.has(t))) errors.push('mines only mix with the basics (floor, switches, bridges), walls, stones, held switches and the crate, until their other meetings are settled');
  }
  if (level.charges) errors.push(...chargeErrors(level));
  // Buried pieces (World 10, phase 3): a blast has to be able to uncover them, on the ground.
  if (buriedMask(level)) {
    if (!level.bomb && !mines && !level.charges) errors.push('pieces buried under cracked walls with no crate, mine or charge to blast them open');
    if (level.ceiling) errors.push('buried pieces stay on one floor');
  }
  if (!level.bomb) return [...errors, ...(buttons ? ['dispense buttons with no hatch for a crate (N or })'] : []), ...(fuses && !level.charges ? ['fuse switches with no bomb to set off'] : []), ...(slingers ? ['slingers with no bomb to fling'] : []), ...(cracks && !mines ? ['cracked walls with no bomb or mine to open them'] : [])];
  if (level.ceiling) errors.push('the bomb stays on one floor');
  if (level.startShape) errors.push('the bomb only meets the normal block, until shapes with it are settled');
  if (!fuses && !slingers && !mines) errors.push('a bomb with no fuse switch, slinger or mine to set it off');
  if (level.bombEmpty && !buttons) errors.push('an empty hatch with no dispense button: no crate ever comes');
  if (!mines && level.tiles.some((t) => !BOMB_TILES.has(t))) errors.push('the bomb only mixes with the basics (floor, switches, bridges), walls, stones and held switches, until its other meetings are settled');
  return errors;
}

/**
 * The charge (World 10, 2026-12-20): one floor, the normal block, the bomb's pieces. Its island drops whole, so
 * under any switch setting (every bridge counted as out) it never holds the goal (the guard settled in the
 * grilling: a lowered bridge mustn't drop the goal unseen), the crate's hatch, a slinger or a wall no switch
 * moves (those are drawn merged into one mass, which can't drop a tile at a time).
 */
function chargeErrors(level: Level): string[] {
  const errors: string[] = [];
  if (level.ceiling) errors.push('charges stay on one floor');
  if (level.startShape) errors.push('charges only meet the normal block, until shapes with them are settled');
  if (level.tiles.some((t) => !BOMB_TILES.has(t))) errors.push('charges only mix with the basics (floor, switches, bridges), walls, stones, held switches, mines and the crate, until their other meetings are settled');
  const w = level.width;
  const switched = new Set<number>();
  level.tiles.forEach((t, i) => {
    if (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.HoldSwitch) switched.add(level.groups[i]);
  });
  for (const c of level.charges ?? []) {
    for (const i of widestIsland(level, c)) {
      const [x, y] = [i % w, Math.floor(i / w)];
      const t = level.tiles[i];
      if (t === Tile.Goal) errors.push(`the charge at ${c.x},${c.y} can drop the goal at ${x},${y}: keep the goal off its island under every switch setting`);
      if (level.bomb?.x === x && level.bomb.y === y) errors.push(`the charge at ${c.x},${c.y} can drop the crate's hatch at ${x},${y}`);
      if (t === Tile.Slinger) errors.push(`the charge at ${c.x},${c.y} can drop the slinger at ${x},${y}`);
      if ((t === Tile.WallUp || t === Tile.WallDown) && !switched.has(level.groups[i])) errors.push(`the charge at ${c.x},${c.y} can drop the wall no switch moves at ${x},${y}`);
    }
  }
  return errors;
}

/** Tiles that may share a level with belts a switch turns while their lab settles. */
const SWITCH_BELT_LEVEL = new Set([Tile.Empty, Tile.Floor, Tile.Fragile, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Ice, Tile.Conveyor]);

/** Belts a switch turns (Belt Lab, 2026-12-25): each color has its switch, soft or heavy, with Frost Isle's pieces and the normal block on one floor. */
function switchBeltErrors(level: Level): string[] {
  const errors: string[] = [];
  if (level.ceiling || level.startShape || level.startPaint || level.stones?.length || level.tiles.some((t) => !SWITCH_BELT_LEVEL.has(t))) errors.push('belts a switch turns only mix with the basics, walls, ice and plain belts, on one floor with the normal block, until their other interactions are settled');
  for (const c of new Set(level.tiles.flatMap((t, i) => (t === Tile.Conveyor && level.groups[i] >= 4 ? [crystalColor(t, level.groups[i])] : [])))) {
    if (!level.tiles.some((t, i) => (t === Tile.SoftSwitch || t === Tile.HeavySwitch) && level.groups[i] === c)) errors.push(`belts of color ${c} have no switch to turn them`);
  }
  return errors;
}

/**
 * The crystal world's checks (World 11, lab phase 1): one floor, the normal block, its settled partners (walls,
 * bridges, planks, ice and pads); one receiver per color, and no switch in a receiver's color; and light that
 * settles one way from where things stand. A receiver whose own color cuts its beam would flicker, and one whose
 * color lights it would depend on what came before; both are refused, wherever the block could stand.
 */
const BEAM_TILES = new Set([Tile.Empty, Tile.Floor, Tile.Fragile, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Ice, Tile.Conveyor, Tile.Pad, Tile.Emitter, Tile.Receiver, Tile.Mirror, Tile.Prism, Tile.CrystalWall, Tile.Pane, Tile.Gem]);

export function beamErrors(level: Level): string[] {
  const turning = level.tiles.some((t, i) => t === Tile.Conveyor && level.groups[i] >= 4);
  if (!level.tiles.some(isCrystal) && !level.ceiling?.tiles.some(isCrystal)) return turning ? switchBeltErrors(level) : [];
  const errors: string[] = [];
  if (level.ceiling) errors.push('light stays on one floor');
  if (level.startShape) errors.push('light only meets the normal block');
  if (level.stones?.length || level.bomb || level.mines?.length || level.charges?.length || level.tiles.some((t) => !BEAM_TILES.has(t))) errors.push('light only mixes with the basics (floor, planks, switches, bridges), walls, ice, belts and pads');
  if (level.tiles.includes(Tile.Gem) && !hasLight(level)) errors.push('a crystal tile with no beam for the block to stand in');
  const receivers = level.tiles.flatMap((t, i) => (t === Tile.Receiver ? [level.groups[i]] : []));
  for (const g of new Set(level.tiles.flatMap((t, i) => (t === Tile.Conveyor && level.groups[i] >= 4 ? [crystalColor(t, level.groups[i])] : [])))) {
    if (!receivers.includes(g)) errors.push(`belts of color ${g} have no receiver to turn them`);
  }
  if (!hasLight(level)) return receivers.length ? [...errors, 'receivers with no emitter to light them'] : errors;
  if (!receivers.length && !crystalWalls(level).length && !level.tiles.includes(Tile.Pane)) errors.push('an emitter with no receiver to light');
  for (const g of new Set(receivers)) {
    if (receivers.filter((r) => r === g).length > 1) errors.push(`color ${g} has more than one receiver`);
    if (level.tiles.some((t, i) => (t === Tile.SoftSwitch || t === Tile.HeavySwitch) && level.groups[i] === g)) errors.push(`color ${g} has both a receiver and a switch: a color is worked one way`);
  }
  const mask = receivers.reduce((m, g) => m | (1 << g), 0);
  const walls = crystalWalls(level).length;
  if (walls > MAX_CRYSTAL_WALLS) return [...errors, `more than ${MAX_CRYSTAL_WALLS} crystal walls`];
  const start = initialState(level);
  if (struckWalls(level, traceLight(level, start.block, start.bridges, level.bridgesOn)).length) errors.push('a strong beam melts a crystal wall before the first move');
  // The light has to settle with any of the crystal walls gone; touching ones go together.
  const cells = crystalWalls(level);
  const chains = [...new Set(cells.map((c) => wallChain(level, [c]).reduce((m, w) => m | (1 << cells.indexOf(w)), 0)))];
  for (let set = 0; set < 1 << chains.length; set++) {
    const melted = chains.reduce((m, c, i) => ((set >> i) & 1 ? m | c : m), 0);
    const wrong = unsettled(holed(level, { melted }), mask);
    if (wrong) return [...errors, wrong];
  }
  return errors;
}

/** What is wrong with a board's light, wherever the block stands: it never settles, or depends on what came before. */
function unsettled(level: Level, mask: number): string | null {
  const gems = level.tiles.includes(Tile.Gem) ? [false, true] : [false];
  const blocks: Block[] = [{ x: -9, y: -9, o: 'X' }, ...level.tiles.flatMap((t, i): Block[] => (t === Tile.Empty || isCrystal(t) ? [] : [{ x: i % level.width, y: Math.floor(i / level.width), o: 'S' }]))];
  for (const gem of gems) for (const block of blocks) {
    const settled = new Map<number, number>();
    for (let start = 0; start < 16; start++) {
      let now = start;
      let next = now;
      for (let round = 0; round < 6; round++) {
        next = (now & ~mask) | ((level.bridgesOn ^ traceLight(level, block, now, level.bridgesOn, gem).lit) & mask);
        if (next === now) break;
        now = next;
      }
      const where = block.o === 'S' ? ` with the block standing at ${block.x},${block.y}` : '';
      const pressed = start & ~mask;
      if (next !== now || traceLight(level, block, now, level.bridgesOn, gem).lit !== (((now ^ level.bridgesOn) & mask))) return `the light never settles${where}: a receiver's color cuts the beam lighting it`;
      if (settled.has(pressed) && settled.get(pressed) !== now) return `the light depends on what came before${where}: a receiver's color lights it`;
      settled.set(pressed, now);
    }
  }
  return null;
}

export function lightErrors(level: Level): string[] {
  const errors: string[] = [];
  const press = new Set<number>();
  const hold = new Set<number>();
  const switched = new Set<number>();
  const dark = new Set<number>();
  const lamps = new Set<number>();
  for (const l of [level, ...(level.ceiling ? [level.ceiling] : [])]) {
    l.tiles.forEach((t, i) => {
      const g = l.groups[i];
      if (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy) press.add(g);
      if (t === Tile.HoldSwitch) hold.add(g);
      if (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy || t === Tile.HoldSwitch || t === Tile.Bridge || t === Tile.BridgeReversed || isWall(t) || (isRing(t) && g >= 0)) switched.add(g);
      if (t === Tile.Dark) dark.add(g);
      if (t === Tile.Lamp) lamps.add(lampOf(g).color);
    });
  }
  for (const g of hold) if (press.has(g)) errors.push(`color ${g} has both held and press switches: a color's switches are all one kind`);
  for (const c of new Set([...dark, ...lamps])) if (switched.has(c)) errors.push(`light color ${c} is also a switch color: lights and walls keep their colors apart`);
  for (const c of dark) if (!lamps.has(c)) errors.push(`dark tiles in light color ${c} have no light switch`);
  for (const c of lamps) if (!dark.has(c)) errors.push(`a light switch in color ${c} has no dark tiles to light`);
  return errors;
}

/** Tiles that may share a level with a turntable while its lab settles, and the ones that may stand on the plate itself. */
const PLATE_LEVEL = new Set([Tile.HoldSwitch, Tile.Empty, Tile.Floor, Tile.Fragile, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Conveyor, Tile.Crank]);
const ON_PLATE = new Set([Tile.Empty, Tile.Floor, Tile.SoftSwitch, Tile.HeavySwitch, Tile.WallUp, Tile.WallDown, Tile.Conveyor, Tile.Crank]);

/** Turntables (Turntable Lab): 3×3 plates inside the grid, clear of each other, with the basics, walls, belts and stones. */
export function plateErrors(level: Level): string[] {
  const plates = level.plates ?? [];
  if (!plates.length) return [];
  const errors: string[] = [];
  if (level.ceiling || level.startShape || level.startPaint) errors.push('turntables stay on one floor with the normal block until their other interactions are settled');
  if (level.tiles.some((t) => !PLATE_LEVEL.has(t))) errors.push('turntables only mix with the basics, walls, belts and stones until their other interactions are settled');
  plates.forEach((p, k) => {
    if (p.x < 1 || p.y < 1 || p.x > level.width - 2 || p.y > level.height - 2) {
      errors.push(`the turntable at ${p.x},${p.y} reaches off the grid: its 3×3 has to fit`);
      return;
    }
    for (const q of plates.slice(k + 1)) if (Math.abs(q.x - p.x) < 3 && Math.abs(q.y - p.y) < 3) errors.push(`the turntables at ${p.x},${p.y} and ${q.x},${q.y} overlap`);
    for (let y = p.y - 1; y <= p.y + 1; y++) {
      for (let x = p.x - 1; x <= p.x + 1; x++) {
        const t = tileAt(level, x, y);
        if (!ON_PLATE.has(t)) errors.push(`the tile at ${x},${y} can't stand on a turntable yet`);
        const g = level.groups[y * level.width + x];
        if (isWall(t) && !level.tiles.some((s, i) => (s === Tile.SoftSwitch || s === Tile.HeavySwitch) && level.groups[i] === g)) errors.push(`the wall at ${x},${y} is on a turntable and needs a switch of its color`);
      }
    }
  });
  return errors;
}

/** Tiles that may share a level with portal rings while their lab settles. */
const PORTAL_LEVEL = new Set([Tile.Empty, Tile.Floor, Tile.Ice, Tile.Fragile, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Pad, Tile.Portal]);

/** Portal rings (Portal Lab): in pairs, on one floor, with the normal block, the basics, ice, walls, pads and stones. */
export function portalErrors(level: Level): string[] {
  const rings = level.tiles.flatMap((t, i) => (t === Tile.Portal ? [level.groups[i]] : []));
  if (!rings.length) return [];
  const errors: string[] = [];
  for (const pair of new Set(rings)) {
    const n = rings.filter((g) => g === pair).length;
    if (n !== 2) errors.push(`portal pair ${pair} has ${n} ring${n === 1 ? '' : 's'}: a pair is exactly two`);
  }
  if (level.ceiling || level.startShape || level.startPaint) errors.push('portals stay on one floor with the normal block until their other interactions are settled');
  if (level.tiles.some((t) => !PORTAL_LEVEL.has(t))) errors.push('portals only mix with the basics, ice, walls, pads, held switches and stones until their other interactions are settled');
  return errors;
}

/** Tiles that may share a level with seedlings: what First Glade has. */
const SEED_LEVEL = new Set([Tile.Empty, Tile.Floor, Tile.Fragile, Tile.Goal, Tile.SoftSwitch, Tile.HeavySwitch, Tile.Bridge, Tile.BridgeReversed, Tile.WallUp, Tile.WallDown, Tile.Hedge, Tile.Seedling]);

/** Seedlings (Seedling Lab): on one floor with the normal block and First Glade's own pieces. */
export function seedErrors(level: Level): string[] {
  if (!level.tiles.includes(Tile.Seedling)) return [];
  const mixed = level.ceiling || level.startShape || level.startPaint || level.stones || level.bomb || level.tiles.some((t) => !SEED_LEVEL.has(t));
  return mixed ? ["seedlings only mix with First Glade's pieces: switches, walls, bridges, planks and hedges"] : [];
}

export function validateLevel(h: HandmadeLevel, chapter: Chapter): LevelReport {
  // Buried pieces (World 10, phase 3) count as the switches and fuses they are: what colors move, what fires.
  const open = unburied(h.level);
  const errors: string[] = [...lightErrors(open), ...stoneErrors(h.level), ...waterErrors(h.level), ...lavaErrors(h.level), ...bombErrors(open), ...beamErrors(h.level), ...plateErrors(h.level), ...portalErrors(h.level), ...seedErrors(h.level)];
  for (const c of wallsOverRings(h.level)) errors.push(`a wall on the other floor over the ring at ${c.x},${c.y}: walls and rings stay out of each other's way, so a ring always has somewhere to land`);
  if (mixesGates(h.level)) errors.push('glass tubes only mix with the basics, shapes, walls and belts, on one floor, until their other interactions are settled');
  if (mixesWalls(h.level)) errors.push('hedges only mix with the basics, on one floor, until their other interactions are settled');
  if (mixesPaint(h.level)) errors.push('paint stays on one floor, with no hedges, shape switches, tall blocks or goals or flip rings, until its other interactions are settled');
  if (mixesSplits(h.level)) errors.push('splitters stay on one floor, with no hedges, shape switches, extra-heavy switches or marked goals, until their other interactions are settled');
  h.level.tiles.forEach((t, i) => {
    if (t !== Tile.Splitter) return;
    const [x, y] = [i % h.level.width, Math.floor(i / h.level.width)];
    const side = [[0, -1], [0, 1], [-1, 0], [1, 0]][h.level.groups[i]];
    const [sx, sy] = [x + side[0], y + side[1]];
    if (sx < 0 || sy < 0 || sx >= h.level.width || sy >= h.level.height) errors.push(`the splitter at ${x},${y} splits off the grid`);
  });
  // A hedge falling off the grid would just vanish, while one falling onto an empty tile bridges it,
  // and both look like open sky.
  for (const c of h.level.hedgeCells ?? []) {
    if (c.x === 0 || c.y === 0 || c.x === h.level.width - 1 || c.y === h.level.height - 1) {
      errors.push(`the ${h.level.tiles[c.y * h.level.width + c.x] === Tile.Seedling ? 'seedling' : 'hedge'} at ${c.x},${c.y} is on the edge of the grid: pad the grid so it can fall every way`);
    }
  }
  if (!h.id.startsWith(`${chapter.id}-`)) errors.push(`id should start with '${chapter.id}-'`);
  if (!findGoal(h.level)) errors.push('no goal (G)');

  const solution = solve(h.level);
  const par = solution ? solution.moves.length : null;
  const { uses, pushes } = solution ? iceUses(h.level, solution.steps) : { uses: [], pushes: 0 };

  if (!solution) errors.push('unsolvable');
  else if (h.par === null) errors.push(`par missing (solver says ${par})`);
  else if (h.par !== par) errors.push(`par is ${h.par} in the file but the solver finds ${par}: did a rule change?`);

  const pads = solution ? padUses(h.level, solution.steps) : [];
  if (solution && h.guard && chapter.signature === 'ice' && uses.length < 2) {
    errors.push(`one-trick: the solution uses ice only as [${uses.join(', ') || 'nothing'}]; needs 2 distinct ways`);
  }
  if (solution && h.guard && chapter.signature === 'pads' && pads.length < 2) {
    errors.push(`one-trick: the solution uses pads only as [${pads.join(', ') || 'nothing'}]; needs 2 distinct ways`);
  }
  const flips = solution ? flipUses(h.level, solution.steps) : [];
  if (solution && h.guard && chapter.signature === 'gravity' && flips.length < 2) {
    errors.push(`one-trick: the solution uses flips only as [${flips.join(', ') || 'nothing'}]; needs 2 distinct ways`);
  }
  const shapes = solution ? shapeUses(h.level, solution.steps) : [];
  if (solution && h.guard && chapter.signature === 'shapes' && shapes.length < 2) {
    errors.push(`one-trick: the solution uses shapes only as [${shapes.join(', ') || 'nothing'}]; needs 2 distinct ways`);
  }
  return { id: h.id, par, explored: solution?.explored ?? 0, iceUses: uses, pushes, padUses: pads, flipUses: flips, shapeUses: shapes, errors };
}

export function validateChapters(chapters: Chapter[]): Map<string, LevelReport> {
  const reports = new Map<string, LevelReport>();
  for (const chapter of chapters) {
    for (const h of chapter.levels) {
      const report = validateLevel(h, chapter);
      if (reports.has(h.id)) report.errors.push('duplicate id');
      reports.set(h.id, report);
    }
  }
  return reports;
}
