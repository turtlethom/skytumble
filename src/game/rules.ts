import { beltWay, crystalWalls, hasLight, hasPanes, isCrystal, receiverMask, struckWalls, traceLight, wallChain } from './beams';
import { ASH_MOVES, Block, DIR_DELTA, DIRS, Dir, Level, Move, Paint, Plate, State, Tile } from './types';

/** `bump`: something in the way stopped the roll, and nothing changed: it isn't a move. */
export type Outcome = 'ok' | 'fall' | 'win' | 'bump';

/**
 * A move after the roll: an ice slide or a conveyor push (both keep the block's orientation), or
 * a launch-pad flight (ends with one ordinary roll, so the orientation changes like a roll's).
 */
export interface Motion {
  /** A flip keeps the block's cells and pose and moves it to the other layer (`to` = `from`); a warp is a trip through a portal, to the other ring. */
  kind: 'slide' | 'push' | 'fly' | 'flip' | 'ride' | 'warp';
  dir: Dir;
  from: Block;
  to: Block;
  /** The raised wall a flight hit: it stopped short at `to`, or bounced back there and fell. */
  wall?: { x: number; y: number };
}

export interface StepResult {
  state: State;
  outcome: Outcome;
  /** Where the roll itself landed, before any slides or pushes. */
  rolled: Block;
  /** Slides, pushes and flights after the roll, in order; the last one ends at state.block. */
  motions: Motion[];
  /** Bitmask of bridge groups flipped by this move. */
  toggled: number;
  /** Switch cells the block landed on with enough weight to trigger. */
  pressed: { x: number; y: number }[];
  /** Fragile cell that broke under a standing block. */
  broke?: { x: number; y: number };
  /** The block's length before and after a shape switch changed it this move. */
  reshaped?: { from: number; to: number };
  /** What stopped the roll: a raised wall or a hedge. The block stayed where it was. */
  bumped?: { x: number; y: number };
  /** The hedge at `bumped` toppled along the roll. This is a move, unlike any other bump. */
  knocked?: boolean;
  /** The empty tile a toppled hedge landed on, which is floor from now on. */
  bridged?: { x: number; y: number };
  /** Seedlings the block left this move, each a hedge now. */
  grown?: { x: number; y: number }[];
  /**
   * Raised walls that stopped a slide on the tile before them, kept a belt from pushing, or stopped a
   * flight short (or crashed a sideways hop), in order.
   * `after` counts the motions that came before it.
   */
  held?: Held[];
  /** Locked flip rings the block came to rest fully on: a press of their color would open them. */
  locked?: { x: number; y: number }[];
  /** The moving cube rolled into the idle one at this cell: the two joined into a lying block. */
  joined?: { x: number; y: number };
  /** The block split on the splitter it stands on; the second cube appeared at this cell, and moves first. */
  split?: { x: number; y: number };
  /** A cube that popped out onto flowing water rode off at once: its ride, after the split. */
  splitRide?: Motion[];
  /** The idle cube, left on flowing water, rode on once the way was clear, after the move. */
  idleRide?: Motion[];
  /**
   * Switches that moved before a stretch of the idle cube's ride (a press, or a held switch taken or let
   * go): from `idleRide[after]` on, it rides with the colors set like `bridges`.
   */
  idleGates?: { after: number; bridges: number }[];
  /** A press took the floor from under the idle cube, which fell from this cell. */
  dropped?: { x: number; y: number };
  /** Trays the block came to rest on, which painted it. */
  painted?: { x: number; y: number }[];
  /** Wash tiles the block came to rest on, which stripped its paint there. */
  washed?: { x: number; y: number }[];
  /**
   * The standing block nudged a stone from `from` to `to` (it stayed where it was); `lost` if the stone
   * went over the edge or into a gap and is gone.
   */
  nudged?: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    lost: boolean;
    /** A stone nudged into a current rides it: the tiles it passes, from the one it was nudged onto. */
    ride?: { x: number; y: number }[];
    /** It stopped on the water (against something, or on an eddy) and lodged there as floor. */
    lodged?: boolean;
    /** The portal ring it was nudged onto, coming out at `to`, the other of its pair. */
    through?: { x: number; y: number };
  };
  /** The block came to stand on a portal ring whose other ring has something standing on it (here), so it didn't go through. */
  corked?: { x: number; y: number };
  /** Stones that fell when a bridge under them went in, and are gone. */
  sank?: { x: number; y: number }[];
  /** The block touched lava at these cells and burned, which is a fall. */
  burned?: { x: number; y: number }[];
  /** Lava cells under the block or the idle cube that cost a move of ash (the ash coat, 2026-12-10). */
  spent?: { x: number; y: number }[];
  /** The ash switch the block stood on, which coated it in ash and refilled its counter. */
  ashed?: { x: number; y: number };
  /** The crystal tiles under the block, which turned it to clear crystal or back (`State.gem`). */
  gemmed?: { x: number; y: number }[];
  /**
   * Lava that came back carried off stones lying on its bed, in rounds: the stones of a round ride together,
   * with the colors set like `bridges`, and what they press (also in `pressed`) can start the next round.
   */
  pours?: Pour[];
  /** The standing block nudged the bomb a tile, as it nudges a stone; `lost` over an edge or into a gap. */
  bombNudged?: { from: { x: number; y: number }; to: { x: number; y: number }; lost: boolean };
  /** A press took the floor from under the bomb, which fell from this cell and is gone. */
  bombSank?: { x: number; y: number };
  /**
   * Fuse switches pressed this move (the mine, a press since 2026-12-19): bare at its start, something resting
   * on them at its end.
   */
  fused?: { x: number; y: number }[];
  /** A fuse pressed set the bomb off at this cell: what its blast opened and shattered, and which way it threw the block. */
  blast?: Blast;
  /** Crystal walls a strong beam melted this move, in the order it got through them. */
  melted?: { x: number; y: number }[];
  /** A fresh crate rose out of the hatch at the bomb's start: a dispense button pressed with none on the board. */
  bombDrop?: { x: number; y: number };
  /** Dispense buttons pressed this move (whether or not a crate could rise). */
  dispensed?: { x: number; y: number }[];
  /** The bomb was kicked into a slinger and flung (`bombNudged` takes it into the slinger). */
  fling?: Fling;
  /**
   * Mines that went off this move, at its end, in the order the chain reached them (the minefield): each a
   * blast with its `holes`, and the crate's own blast where a mine's reached the crate (no `holes`).
   */
  mines?: Blast[];
  /** Turn buttons pressed this move, where they lay before any plate turned (Turntable Lab). */
  cranked?: { x: number; y: number }[];
  /** Plates those buttons turned a quarter turn, or that jammed on a block lying half on and half off. */
  turned?: { plate: number; jammed: boolean }[];
}

/** A blast (the mine, 2026-12-19): it reaches the four tiles beside the bomb. */
export interface Blast {
  x: number;
  y: number;
  /** Cracked walls it opened. */
  opened: { x: number; y: number }[];
  /** Stones it shattered, gone for good. */
  shattered: { x: number; y: number }[];
  /** The way it threw the block, away from the bomb: the block had a part beside it. */
  launch?: Dir;
  /** How many of the move's motions came before it: the throw, if any, is the next one. */
  after: number;
  /** A flung bomb hit rubble (phase 2): the blast was 3×1, three wide across this way and one deep, rubble only. */
  tunnel?: Dir;
  /**
   * A mine went off here (the minefield): the floor in its cross that blew out, for good; for a charge, its whole
   * island, dropped. Absent for the crate's blast.
   */
  holes?: { x: number; y: number }[];
  /** A charge went off here (World 10, the charge): `holes` is its island. */
  charge?: true;
}

/** A bomb kicked into a slinger and flung (phase 2): where it flew from and to, and how its flight ended. */
export interface Fling {
  from: { x: number; y: number };
  /** Where it ends: the tile before what it hit (and blew up on), the rubble it hit, the tile before the block, or the first tile off the map. */
  to: { x: number; y: number };
  dir: Dir;
  end: 'wall' | 'rubble' | 'block' | 'lost';
}

export interface Pour {
  bridges: number;
  stones: CarriedStone[];
  pressed: { x: number; y: number }[];
}

/** A stone's ride: the tiles it passes from where it lay; `lost` over an edge, `lodged` if it ended as floor. */
export interface CarriedStone {
  path: { x: number; y: number }[];
  lost: boolean;
  lodged: boolean;
}

export interface Held {
  x: number;
  y: number;
  dir: Dir;
  /** A belt that couldn't push, rather than a slide that stopped. */
  belt: boolean;
  after: number;
}

export function initialState(level: Level): State {
  const block = withLength({ x: level.start.x, y: level.start.y, o: 'S' }, level.startShape ?? 2);
  // A cube is one color all over: its bottom color.
  const start = level.startPaint && block.n === 1 ? ([level.startPaint[0], level.startPaint[0]] as [Paint, Paint]) : level.startPaint;
  const stones = level.stones?.length ? { stones: level.stones.map((c) => c.y * level.width + c.x).sort((a, b) => a - b) } : {};
  // A stone can start on a held switch (`\\`, World 10): it holds from the first frame.
  const bridges = applyHolds(level, 0, block, undefined, level.bridgesOn, stones.stones);
  return { block, bridges, layer: 0, ...painted(start), ...stones, ...(level.bomb && !level.bombEmpty ? { bomb: { ...level.bomb } } : {}) };
}

/** Whether the bomb stands on this cell. */
export function bombAt(state: State, x: number, y: number): boolean {
  return !!state.bomb && state.bomb.x === x && state.bomb.y === y;
}

/** Whether the cracked wall at a cell still stands: a blast opens one for good. */
export function crackStands(level: Level, state: State, x: number, y: number): boolean {
  return tileAt(level, x, y) === Tile.Cracked && !(((state.opened ?? 0) >> groupAt(level, x, y)) & 1);
}

/** What rests on held switches besides the block and the idle cube: the stones, and the bomb. */
function restingCells(level: Level, stones: number[] | undefined, bomb: State['bomb']): number[] {
  return bomb ? [...(stones ?? []), bomb.y * level.width + bomb.x] : stones ?? [];
}

/**
 * A fresh crate out of the dispenser (2026-12-20, the user picked each of these): a dispense button is a press; the
 * move that brings anything onto a bare one (any part of the block, the idle cube, a stone) raises a crate out of
 * the hatch at the crate's start, if none is on the board and nothing rests on the hatch. One at a time; it rises
 * after the move's blasts, so none of them reaches it. Before 2026-12-20 a fresh crate came by itself.
 */
function dispense(level: Level, before: State, r: StepResult): StepResult {
  if (r.outcome !== 'ok' || !level.bomb || level.oneBomb) return r;
  const now = dispensersHeld(level, r.state);
  if (!now.length) return r;
  const was = new Set(dispensersHeld(level, before));
  const w = level.width;
  const pressed = now.filter((i) => !was.has(i)).map((i) => ({ x: i % w, y: Math.floor(i / w) }));
  if (!pressed.length) return r;
  const s = r.state;
  const { x, y } = level.bomb;
  const taken = blockCells(s.block).some(([bx, by]) => bx === x && by === y) || (s.other?.x === x && s.other.y === y) || !!s.stones?.includes(y * w + x);
  if (s.bomb || taken) return { ...r, dispensed: pressed };
  return { ...r, state: { ...s, bomb: { x, y } }, dispensed: pressed, bombDrop: { x, y } };
}

/** The dispense buttons something rests on: any part of the block, the idle cube, or a stone. */
export function dispensersHeld(level: Level, state: State): number[] {
  const w = level.width;
  const cells = [...blockCells(state.block).map(([x, y]) => y * w + x), ...(state.other ? [state.other.y * w + state.other.x] : []), ...(state.stones ?? [])];
  return [...new Set(cells)].filter((i) => level.tiles[i] === Tile.Dispenser).sort((p, q) => p - q);
}

/** Whether a stone stands on this cell. */
export function stoneAt(level: Level, state: State, x: number, y: number): boolean {
  return !!state.stones && inGrid(level, x, y) && state.stones.includes(y * level.width + x);
}

/** The stones still standing where the floor holds them, and those a retracted bridge dropped. */
function settleStones(level: Level, stones: number[] | undefined, bridges: number, hedges: number): { stones?: number[]; sank: { x: number; y: number }[] } {
  if (!stones) return { sank: [] };
  const sank: { x: number; y: number }[] = [];
  const kept = stones.filter((i) => {
    const [x, y] = [i % level.width, Math.floor(i / level.width)];
    if (isSolid(level, x, y, bridges, hedges)) return true;
    sank.push({ x, y });
    return false;
  });
  return { stones: kept, sank };
}

/** The paint field for a state: absent while unpainted, so unpainted states compare as before. */
export function painted(p: [Paint, Paint] | undefined): { paint?: [Paint, Paint] } {
  return p && (p[0] || p[1]) ? { paint: p } : {};
}

/**
 * Where each half's color goes when the block tips over (a cube is one color). Standing, the bottom
 * half ends nearer where it stood; lying along the roll, the half nearer the edge it tips over ends at
 * the bottom; lying across the roll, nothing changes.
 */
export function rollPaint(b: Block, p: [Paint, Paint] | undefined, dir: Dir): [Paint, Paint] | undefined {
  if (!p || blockLength(b) === 1) return p;
  const [p0, p1] = p;
  const forward = dir === 'right' || dir === 'down';
  const along = b.o === 'S' || (b.o === 'X') === (dir === 'left' || dir === 'right');
  if (!along) return p;
  if (b.o === 'S') return forward ? [p0, p1] : [p1, p0];
  return forward ? [p1, p0] : [p0, p1];
}

/** The color of the part of the block over a cell: a cube's, a lying block's half there, a standing block's top (seen from above). */
export function partColor(b: Block, p: [Paint, Paint] | undefined, x: number, y: number): Paint {
  if (!p) return 0;
  if (blockLength(b) === 1) return p[0];
  if (b.o === 'S') return p[1];
  const i = blockCells(b).findIndex(([cx, cy]) => cx === x && cy === y);
  return p[Math.max(i, 0)];
}

/** Two primaries mixed: red + blue purple, red + yellow orange, blue + yellow green. */
const MIXES: Record<string, Paint> = { '1,2': 4, '1,3': 5, '2,3': 6 };
const isPrimary = (c: Paint) => c >= 1 && c <= 3;
const mixOf = (a: Paint, b: Paint): Paint => MIXES[[a, b].sort().join(',')] ?? 7;

/** A tray's primary over a half: none takes it, the same primary stays, another mixes, a mix turns to mud. */
export function coat(old: Paint, tray: Paint): Paint {
  if (!old) return tray;
  if (old === tray) return old;
  return isPrimary(old) ? mixOf(old, tray) : 7;
}

/**
 * A gate here that this part of the block can't pass: its color doesn't match the gate's exactly. A
 * standing block stands wholly in the gate, so both halves must be that color (the user's call: halves
 * of two colors never combine into a third; only a coat over a coat mixes). A lying block needs only its
 * half over the gate, a cube its one color. Mud and no paint pass nothing.
 */
function gateHolds(level: Level, b: Block, p: [Paint, Paint] | undefined, x: number, y: number): boolean {
  if (tileAt(level, x, y) !== Tile.Gate) return false;
  const c = groupAt(level, x, y);
  if (b.o === 'S' && blockLength(b) === 2) return p?.[0] !== c || p?.[1] !== c;
  return partColor(b, p, x, y) !== c;
}

/** The block's length in tiles: 1 cube, 2 normal, 3 tall. */
export function blockLength(b: Block): number {
  return b.n ?? 2;
}

/** The same block with another length; the normal length is stored as no `n` at all. */
export function withLength(b: Block, n: number): Block {
  const { n: _old, ...rest } = b;
  return n === 2 ? rest : { ...rest, n: n as 1 | 3 };
}

/**
 * One layer of a level as a plain single-layer Level: the ground (0) or the ceiling (1). The rules
 * run on a layer view, so every tile rule works the same upside down.
 */
export function layerView(level: Level, layer: number): Level {
  if (layer === 0 || !level.ceiling) return level;
  return { ...level, tiles: level.ceiling.tiles, groups: level.ceiling.groups };
}

/** Cells covered by the block: one when standing, its length when lying. */
export function blockCells(b: Block): [number, number][] {
  if (b.o === 'S') return [[b.x, b.y]];
  const n = blockLength(b);
  const cells: [number, number][] = [];
  for (let i = 0; i < n; i++) cells.push(b.o === 'X' ? [b.x + i, b.y] : [b.x, b.y + i]);
  return cells;
}

/**
 * Tip the block over one edge in the given direction. A block of length n standing tips onto the
 * n tiles beyond its edge; lying along the roll, it stands up just past its far end. A cube just
 * rolls one tile and stays a cube.
 */
export function roll(b: Block, dir: Dir): Block {
  const { dx, dy } = DIR_DELTA[dir];
  const n = blockLength(b);
  const at = (x: number, y: number, o: Block['o']) => withLength({ x, y, o }, n);
  if (n === 1) return at(b.x + dx, b.y + dy, 'S');
  switch (b.o) {
    case 'S':
      if (dx === 1) return at(b.x + 1, b.y, 'X');
      if (dx === -1) return at(b.x - n, b.y, 'X');
      if (dy === 1) return at(b.x, b.y + 1, 'Y');
      return at(b.x, b.y - n, 'Y');
    case 'X':
      if (dx === 1) return at(b.x + n, b.y, 'S');
      if (dx === -1) return at(b.x - 1, b.y, 'S');
      return at(b.x, b.y + dy, 'X');
    case 'Y':
      if (dy === 1) return at(b.x, b.y + n, 'S');
      if (dy === -1) return at(b.x, b.y - 1, 'S');
      return at(b.x + dx, b.y, 'Y');
  }
}

export function tileAt(level: Level, x: number, y: number): Tile {
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) return Tile.Empty;
  return level.tiles[y * level.width + x];
}

export function groupAt(level: Level, x: number, y: number): number {
  return level.groups[y * level.width + x];
}

export function isBridge(tile: Tile): boolean {
  return tile === Tile.Bridge || tile === Tile.BridgeReversed;
}

export function isWall(tile: Tile): boolean {
  return tile === Tile.WallUp || tile === Tile.WallDown;
}

/** A sluice gate in a current, raised or lowered. */
export function isSluice(tile: Tile): boolean {
  return tile === Tile.SluiceUp || tile === Tile.SluiceDown;
}

/** Water, a sluice or a low arch: a tile a current runs through. */
export function isCurrent(tile: Tile): boolean {
  return tile === Tile.Water || tile === Tile.Arch || isSluice(tile);
}

/**
 * A low arch (2026-11-29) holds a standing block like a raised wall: only something lying, a cube or a
 * stone fits under it. A roll can't tip the block over into one or stand it up from under one (`obstacle`).
 */
function archStops(level: Level, b: Block, x: number, y: number): boolean {
  return b.o === 'S' && blockLength(b) >= 2 && tileAt(level, x, y) === Tile.Arch;
}

/** Whether a sluice is raised: as it started, unless its color has been pressed an odd number of times. */
export function sluiceUp(tile: Tile, group: number, bridges: number, startBridges: number): boolean {
  const flipped = ((bridges ^ startBridges) >> (group & 3)) & 1;
  return (tile === Tile.SluiceUp) !== (flipped === 1);
}

/**
 * The way the water at a cell flows (index into DIRS), or null where nothing carries: dry land, an eddy,
 * a stone lodged in the water, a raised sluice. A lowered sluice flows like the current it stands in.
 */
export function flowAt(level: Level, state: State, x: number, y: number): number | null {
  const t = tileAt(level, x, y);
  if (!isCurrent(t)) return null;
  if (state.lodged?.includes(y * level.width + x)) return null;
  const g = groupAt(level, x, y);
  if (t === Tile.Water) return g === 4 ? null : g;
  if (t === Tile.Arch) return g;
  return sluiceUp(t, g, state.bridges, level.bridgesOn) ? null : g >> 2;
}

/** Whether a cell is an eddy nothing has lodged on: a ride stops there, and a carried stone lodges. */
export function isEddy(level: Level, state: State, x: number, y: number): boolean {
  return tileAt(level, x, y) === Tile.Water && groupAt(level, x, y) === 4 && !state.lodged?.includes(y * level.width + x);
}

/** A lava tile's or source's group: the way it flows (4 still), and the color that works its source, if any. */
export function lavaOf(group: number): { dir: number; color: number | null; startsOn: boolean } {
  const setting = Math.floor(group / 5);
  return { dir: group % 5, color: setting === 0 ? null : (setting - 1) % 4, startsOn: setting <= 4 };
}

/** Whether lava with this group runs while the colors are set like `bridges`: still lava and plain sources always do. */
export function lavaRuns(group: number, bridges: number, startBridges: number): boolean {
  const { color, startsOn } = lavaOf(group);
  return color === null || startsOn !== ((((bridges ^ startBridges) >> color) & 1) === 1);
}

/**
 * Whether there's lava at a cell (2026-12-04): its source runs and no stone has cooled there. Lava let back
 * onto the tiles the block or the idle cube rests on burns it (the user, 2026-12-04: lying on the bed as it
 * came back used to be safe, "that doesn't even make sense"), so nothing ever rests on running lava.
 */
export function lavaAt(level: Level, state: State, x: number, y: number): boolean {
  if (tileAt(level, x, y) !== Tile.Lava) return false;
  return lavaRuns(groupAt(level, x, y), state.bridges, level.bridgesOn) && !state.lodged?.includes(y * level.width + x);
}

/** The cells where a block at `to` touches lava, burning unless it has ash left. */
function burns(level: Level, state: State, to: Block, ash?: number): { x: number; y: number }[] {
  if (ash) return [];
  return blockCells(to)
    .filter(([x, y]) => lavaAt(level, state, x, y))
    .map(([x, y]) => ({ x, y }));
}

/** The ash field for a state: absent at 0, so states without ash compare as before. */
const ashed = (n: number | undefined): { ash?: number } => (n ? { ash: n } : {});
const idleAshed = (n: number | undefined): { otherAsh?: number } => (n ? { otherAsh: n } : {});

/** Moves on lava an ash switch gives in this level. */
export const ashMoves = (level: Level) => level.ash ?? ASH_MOVES;

/**
 * The end of every move with ash (Lava Lab, 2026-12-10): a block resting with any part on lava spends a move
 * of its ash (one with none left has burned already). Lava counts if it was there as the block came to rest
 * (`before`, the move's start) or is there now, after the move's presses (`after`): a press that cuts the
 * stream under it doesn't save the move, and lava let back under it costs one. The idle cube rested in an
 * earlier move, so only lava there now counts for it: it spends a move, or burns. Returns null when the idle
 * cube burns.
 */
function spendAsh(
  level: Level,
  before: State,
  after: State,
  b: Block,
  ash: number | undefined,
  idle: { x: number; y: number } | undefined,
  idleAsh: number | undefined,
): { ash: number | undefined; idleAsh: number | undefined; spent: { x: number; y: number }[] } | null {
  const spent = blockCells(b).filter(([x, y]) => lavaAt(level, before, x, y) || lavaAt(level, after, x, y)).map(([x, y]) => ({ x, y }));
  let left = ash;
  if (spent.length && left) left--;
  let idleLeft = idleAsh;
  if (idle && lavaAt(level, after, idle.x, idle.y)) {
    if (!idleLeft) return null;
    idleLeft--;
    spent.push({ ...idle });
  }
  return { ash: left || undefined, idleAsh: idleLeft || undefined, spent };
}

/** Which way a stone at a cell is carried, by water or lava, or null if it lies still. */
function carryAt(level: Level, state: State, x: number, y: number): number | null {
  const water = flowAt(level, state, x, y);
  if (water !== null) return water;
  if (!lavaAt(level, state, x, y)) return null;
  const { dir } = lavaOf(groupAt(level, x, y));
  return dir === 4 ? null : dir;
}

/**
 * A stone on a current or a lava stream rides until it's off it, over an edge (lost), or against something
 * standing (the block too), the goal or nothing that flows: there it lodges in the water, or cools in the
 * lava, as floor. An eddy and still lava take it as well. `state.stones` leaves this stone out.
 */
function rideStone(level: Level, state: State, b: Block, from: { x: number; y: number }): CarriedStone {
  const path = [from];
  const hedges = state.hedges ?? 0;
  let { x, y } = from;
  const blocks = (nx: number, ny: number) =>
    standsUp(level, nx, ny, state) || tileAt(level, nx, ny) === Tile.Goal || blockCells(b).some(([bx, by]) => bx === nx && by === ny);
  if (!isSolid(level, x, y, state.bridges, hedges)) return { path, lost: true, lodged: false };
  for (let i = 0; i < level.width * level.height * 2; i++) {
    const f = carryAt(level, state, x, y);
    if (f === null) break;
    const d = DIR_DELTA[DIRS[f]];
    if (blocks(x + d.dx, y + d.dy)) return { path, lost: false, lodged: true };
    x += d.dx;
    y += d.dy;
    path.push({ x, y });
    if (!isSolid(level, x, y, state.bridges, hedges)) return { path, lost: true, lodged: false };
  }
  return { path, lost: false, lodged: isEddy(level, state, x, y) || lavaAt(level, state, x, y) };
}

/** What lava can move: the colors, the loose stones and those cooled in it, in the middle of a move. */
interface Loose {
  bridges: number;
  stones?: number[];
  lodged?: number[];
}

/**
 * Lava that has come back carries off every stone on its bed at once (the user took Claude's pick,
 * 2026-12-03): the furthest downstream goes first, so none runs into one that's leaving too. Their presses
 * count once they've all arrived. Null if no stone lies on running lava.
 */
function pourRound(level: Level, state: State, b: Block, other: { x: number; y: number } | undefined, loose: Loose): { next: Loose; pour: Pour } | null {
  const w = level.width;
  const { other: _idle, stones: _s, lodged: _l, ...rest } = state;
  let stones = [...(loose.stones ?? [])];
  let lodged = [...(loose.lodged ?? [])];
  const now = (without: number): State => ({ ...rest, ...(other ? { other } : {}), bridges: loose.bridges, stones: stones.filter((i) => i !== without), lodged });
  let afloat = stones.filter((i) => lavaAt(level, now(i), i % w, Math.floor(i / w)));
  if (!afloat.length) return null;
  const pour: Pour = { bridges: loose.bridges, stones: [], pressed: [] };
  const arrived: number[] = [];
  while (afloat.length) {
    /** Whether another stone still to ride lies downstream of this one. */
    const behind = (i: number) => {
      let [x, y] = [i % w, Math.floor(i / w)];
      for (let k = 0; k < w * level.height; k++) {
        const f = carryAt(level, now(i), x, y);
        if (f === null) return false;
        x += DIR_DELTA[DIRS[f]].dx;
        y += DIR_DELTA[DIRS[f]].dy;
        if (inGrid(level, x, y) && afloat.includes(y * w + x)) return true;
      }
      return false;
    };
    const i = afloat.find((s) => !behind(s)) ?? afloat[0];
    afloat = afloat.filter((s) => s !== i);
    const ride = rideStone(level, now(i), b, { x: i % w, y: Math.floor(i / w) });
    const end = ride.path[ride.path.length - 1];
    const at = end.y * w + end.x;
    stones = stones.filter((s) => s !== i);
    if (ride.lodged) lodged = [...lodged, at].sort((p, q) => p - q);
    else if (!ride.lost) {
      stones = [...stones, at].sort((p, q) => p - q);
      arrived.push(at);
    }
    pour.stones.push(ride);
  }
  let bridges = loose.bridges;
  for (const at of arrived) {
    if (level.tiles[at] !== Tile.SoftSwitch && level.tiles[at] !== Tile.HeavySwitch) continue;
    bridges ^= 1 << level.groups[at];
    pour.pressed.push({ x: at % w, y: Math.floor(at / w) });
  }
  return { next: { bridges, stones, ...(lodged.length ? { lodged } : {}) }, pour };
}

/** How many rounds of stones pressing switches that move more lava one move plays out: a guard, never met in play. */
const MAX_POURS = 8;

/**
 * Which way the water carries the block, or null if it isn't wholly on flowing water. A lying block whose
 * halves point different ways (a bend) follows its downstream half, the one the other points at; halves
 * that neither agree nor point at each other carry it nowhere (the user's call, 2026-11-27). A lying tall
 * block follows its downstream end the same way: the end every other tile's flow leads to, tile by tile
 * (batch 3's rules for shapes in water, 2026-11-29).
 */
export function rideDir(level: Level, state: State, b: Block): Dir | null {
  const cells = blockCells(b);
  const flows = cells.map(([x, y]) => flowAt(level, state, x, y));
  if (flows.some((f) => f === null)) return null;
  if (flows.every((f) => f === flows[0])) return DIRS[flows[0]!];
  const points = (from: number, to: number) => {
    const { dx, dy } = DIR_DELTA[DIRS[flows[from]!]];
    return cells[from][0] + dx === cells[to][0] && cells[from][1] + dy === cells[to][1];
  };
  const last = cells.length - 1;
  if (cells.slice(0, last).every((_, i) => points(i, i + 1))) return DIRS[flows[last]!];
  if (cells.slice(1).every((_, i) => points(i + 1, i))) return DIRS[flows[0]!];
  return null;
}

/** Whether every part of the block is on flowing water. */
export function onWater(level: Level, state: State, b: Block): boolean {
  return blockCells(b).every(([x, y]) => flowAt(level, state, x, y) !== null);
}

/** Whether this bridge piece is out when the groups are set like `bridges`. */
export function bridgeOut(tile: Tile, group: number, bridges: number): boolean {
  return (((bridges >> group) & 1) === 1) !== (tile === Tile.BridgeReversed);
}

/**
 * Whether this wall piece is up when the groups are set like `bridges`: as it started, unless its
 * group has been flipped since. A block on the tile doesn't change this: the roll into a tile is
 * what checks it, so a wall that comes up under the block only stops it coming back.
 */
export function wallUp(tile: Tile, group: number, bridges: number, startBridges: number): boolean {
  const flipped = ((bridges ^ startBridges) >> group) & 1;
  return (tile === Tile.WallUp) !== (flipped === 1);
}

/** Which way this hedge fell, or null if it's still up. */
export function hedgeFell(group: number, hedges: number): Dir | null {
  const fell = (hedges >> (group * HEDGE_BITS)) & 7;
  return fell && fell !== GROWN ? DIRS[fell - 1] : null;
}

/** A seedling's hedge is up: its three bits in `State.hedges`, past the four ways one can fall. */
const GROWN = 5;

/** Whether a hedge stands on this tile: one that hasn't fallen, or a seedling's that has grown and hasn't. */
export function hedgeUp(tile: Tile, group: number, hedges: number): boolean {
  if (tile === Tile.Hedge) return !hedgeFell(group, hedges);
  return tile === Tile.Seedling && ((hedges >> (group * HEDGE_BITS)) & 7) === GROWN;
}

const HEDGE_BITS = 3;

const inGrid = (level: Level, x: number, y: number) => x >= 0 && y >= 0 && x < level.width && y < level.height;

/** Whether a hedge has fallen onto this empty tile, making it floor. */
export function isBridged(level: Level, x: number, y: number, hedges: number): boolean {
  if (!hedges || !inGrid(level, x, y) || tileAt(level, x, y) !== Tile.Empty) return false;
  return (level.hedgeCells ?? []).some((c, i) => {
    const fell = hedgeFell(i, hedges);
    return !!fell && c.x + DIR_DELTA[fell].dx === x && c.y + DIR_DELTA[fell].dy === y;
  });
}

export function isSolid(level: Level, x: number, y: number, bridges: number, hedges = 0): boolean {
  const t = tileAt(level, x, y);
  if (t === Tile.Empty) return isBridged(level, x, y, hedges);
  if (isBridge(t)) return bridgeOut(t, groupAt(level, x, y), bridges);
  return true;
}

/** A tube's axis by its group: 0 runs east-west, 1 north-south. */
const AXIS: Record<Dir, number> = { left: 0, right: 0, up: 1, down: 1 };

/**
 * Whether the glass tube at a cell stops this move (the user's calls, 2026-11-19). Anything goes in and
 * out only through the open ends, along the tube. The cube may roll in; a longer block only slides in,
 * lying along the tube, carried by belts (`roll` false), since tipping over the tube's edge would pass
 * through it. A standing block never fits.
 */
export function tubeStops(level: Level, x: number, y: number, b: Block, dir: Dir, roll: boolean): boolean {
  if (tileAt(level, x, y) !== Tile.Door) return false;
  if (groupAt(level, x, y) !== AXIS[dir]) return true;
  if (blockLength(b) === 1) return false;
  return roll || b.o === 'S' || (b.o === 'X' ? 0 : 1) !== AXIS[dir];
}

/** Whether any part of the block is in a glass tube. */
function inTube(level: Level, b: Block): boolean {
  return blockCells(b).some(([x, y]) => tileAt(level, x, y) === Tile.Door);
}

/**
 * Something standing there: a raised wall, a hedge still up, or the idle cube after a split. It stops
 * a slide, a push or a flight, and a hedge falling onto it; a roll into the idle cube joins the two.
 */
function standsUp(level: Level, x: number, y: number, state: State): boolean {
  if (state.other && state.other.x === x && state.other.y === y) return true;
  if (stoneAt(level, state, x, y)) return true;
  if (bombAt(state, x, y)) return true;
  if (crackStands(level, state, x, y)) return true;
  const t = tileAt(level, x, y);
  if (isWall(t)) return wallUp(t, groupAt(level, x, y), state.bridges, level.bridgesOn);
  if (isSluice(t)) return sluiceUp(t, groupAt(level, x, y), state.bridges, level.bridgesOn);
  if (t === Tile.Spring || t === Tile.Vent || t === Tile.Slinger || isCrystal(t)) return true;
  return hedgeUp(t, groupAt(level, x, y), state.hedges ?? 0);
}

/**
 * The first thing in the way of a roll that would land on `to`, nearest the block first: a raised
 * wall or an upright hedge. Slides and belt pushes check `inTheWay` instead; flights fly over.
 */
/**
 * A sluice gate's two posts stand on its tile's sides, across the flow (the user, 2026-11-27: "i don't
 * want to allow the block to fade through the sides of the gate"). Nothing passes them: the block comes
 * onto and off a sluice only along its flow, and never lies across one with a half beside it.
 */
function postsStop(level: Level, from: Block, to: Block, dir: Dir): { x: number; y: number } | null {
  for (const [x, y] of [...blockCells(from), ...blockCells(to)]) if (acrossPosts(level, x, y, dir)) return { x, y };
  for (const [x, y] of blockCells(to)) if (straddlesPosts(level, to, x, y)) return { x, y };
  // A low arch's piers stand on its sides the same way, except between two arches side by side, which
  // join into one span: crossing a side with a pier, out of an arch or into one, stops the move.
  const { dx, dy } = DIR_DELTA[dir];
  for (const [x, y] of blockCells(from)) if (archPier(level, x, y, dir) && tileAt(level, x + dx, y + dy) !== Tile.Arch) return { x, y };
  for (const [x, y] of blockCells(to)) if (archPier(level, x, y, dir) && tileAt(level, x - dx, y - dy) !== Tile.Arch) return { x, y };
  return null;
}

/** Whether `dir` runs across the flow of the low arch at a cell, through one of its sides. */
function archPier(level: Level, x: number, y: number, dir: Dir): boolean {
  if (tileAt(level, x, y) !== Tile.Arch) return false;
  const flow = DIRS[groupAt(level, x, y)];
  return (flow === 'left' || flow === 'right') !== (dir === 'left' || dir === 'right');
}

/** Whether `dir` runs across the flow of the sluice at a cell, into or out of it through a post. */
function acrossPosts(level: Level, x: number, y: number, dir: Dir): boolean {
  if (!isSluice(tileAt(level, x, y))) return false;
  const flow = DIRS[groupAt(level, x, y) >> 2];
  return (flow === 'left' || flow === 'right') !== (dir === 'left' || dir === 'right');
}

/** Whether a block resting with a part on the sluice at a cell would lie across it, a half beside a post. */
function straddlesPosts(level: Level, b: Block, x: number, y: number): boolean {
  const t = tileAt(level, x, y);
  if (!isSluice(t) && t !== Tile.Arch) return false;
  const flow = DIRS[t === Tile.Arch ? groupAt(level, x, y) : groupAt(level, x, y) >> 2];
  const sideways = flow === 'left' || flow === 'right' ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
  // Two arches side by side are one span, so a block may lie across both.
  return blockCells(b).some(([cx, cy]) => sideways.some(([sx, sy]) => sx === cx && sy === cy && !(t === Tile.Arch && tileAt(level, sx, sy) === Tile.Arch)));
}

function obstacle(level: Level, state: State, from: Block, to: Block, dir: Dir, toPaint?: [Paint, Paint]): { x: number; y: number; hedge: boolean } | null {
  // A block in a tube leaves only through an open end: the cube by rolling, a longer one never by a roll.
  for (const [x, y] of blockCells(from)) if (tubeStops(level, x, y, from, dir, true)) return { x, y, hedge: false };
  const cells = blockCells(to);
  if (dir === 'left' || dir === 'up') cells.reverse();
  for (const [x, y] of cells) {
    if (standsUp(level, x, y, state)) return { x, y, hedge: tileAt(level, x, y) === Tile.Hedge || tileAt(level, x, y) === Tile.Seedling };
    // A gate holds like a raised wall for any part landing on it in the wrong color.
    if (gateHolds(level, to, toPaint, x, y)) return { x, y, hedge: false };
    if (archStops(level, to, x, y)) return { x, y, hedge: false };
    // A tube the block can't enter this way holds like a wall.
    if (tubeStops(level, x, y, to, dir, true)) return { x, y, hedge: false };
  }
  // A low arch's roof (the user, 2026-12-19: "the block can phase through the low arch ... there should be
  // collision"): a block two or three tall tipping over into one, or standing up from under one, would pass
  // through its roof, so that roll bumps. Lie down before it, and the water carries you under.
  if (blockLength(from) >= 2 && (from.o === 'S') !== (to.o === 'S')) {
    const roof = blockCells(from.o === 'S' ? to : from).find(([x, y]) => tileAt(level, x, y) === Tile.Arch);
    if (roof) return { x: roof[0], y: roof[1], hedge: false };
  }
  const post = postsStop(level, from, to, dir);
  return post ? { ...post, hedge: false } : null;
}

/**
 * Every cell must be on something, except that a lying tall block rests on its two ends like a
 * plank, so its middle can hang over a gap.
 */
function supported(level: Level, b: Block, bridges: number, hedges = 0): boolean {
  const cells = blockCells(b);
  const needed = blockLength(b) === 3 && b.o !== 'S' ? [cells[0], cells[2]] : cells;
  return needed.every(([x, y]) => isSolid(level, x, y, bridges, hedges));
}

/** Whole-block rule: special tiles act only when every cell of the block is on them. */
function fullyOn(level: Level, b: Block, tile: Tile): boolean {
  return blockCells(b).every(([x, y]) => tileAt(level, x, y) === tile);
}

function shift(b: Block, dir: Dir): Block {
  const { dx, dy } = DIR_DELTA[dir];
  return { ...b, x: b.x + dx, y: b.y + dy };
}

/**
 * What stands on a cell `to` would move onto that `from` isn't already on: a raised wall or an upright
 * hedge stops a slide or a push on the tile before it. A wall that came up under the block doesn't
 * hold it, since the block is already there.
 */
function inTheWay(level: Level, state: State, from: Block, to: Block, dir: Dir, paint?: [Paint, Paint]): { x: number; y: number } | null {
  for (const [x, y] of blockCells(from)) if (tubeStops(level, x, y, from, dir, false)) return { x, y };
  const on = new Set(blockCells(from).map(([x, y]) => y * level.width + x));
  // A gate of the wrong color for the part moving onto it brakes like a raised wall.
  const hit = blockCells(to).find(
    ([x, y]) => (!on.has(y * level.width + x) && (standsUp(level, x, y, state) || gateHolds(level, to, paint, x, y) || archStops(level, to, x, y))) || tubeStops(level, x, y, to, dir, false),
  );
  return hit ? { x: hit[0], y: hit[1] } : postsStop(level, from, to, dir);
}

/**
 * Whether the block slides on: a lying block fully on ice, or any block with a part in a glass tube.
 * A tube slides the block until it's wholly out, past the far end, where ice stops it half off.
 */
function slides(level: Level, b: Block): boolean {
  if (inTube(level, b)) return true;
  return b.o !== 'S' && fullyOn(level, b, Tile.Ice);
}

/**
 * Slide along `dir` while the block slides (see `slides`); stops on leaving the ice or tube, which
 * leaves it on the first tile past it, or losing support, or on the tile before a raised wall (`hit`).
 */
function slide(level: Level, state: State, b: Block, dir: Dir, paint?: [Paint, Paint]): { block: Block; hit: { x: number; y: number } | null } {
  let cur = b;
  while (slides(level, cur)) {
    const next = shift(cur, dir);
    const hit = inTheWay(level, state, cur, next, dir, paint);
    if (hit) return { block: cur, hit };
    cur = next;
    if (!supported(level, cur, state.bridges)) break;
  }
  return { block: cur, hit: null };
}

/**
 * A ride (Tide Lab, 2026-11-26/27): while the block is wholly on flowing water it's carried a tile at a
 * time the way the water points, until it's off the water (onto a bank, an eddy, a lodged stone, or half
 * onto the bank), off the edge (a fall), or against something standing in the way, where it stops on the
 * water. Each straight stretch is one motion.
 */
function rideOn(level: Level, state: State, b: Block): { motions: Motion[]; block: Block; hit: { x: number; y: number } | null } {
  const motions: Motion[] = [];
  let cur = b;
  let hit: { x: number; y: number } | null = null;
  // A loop of flowing water fails validation; this only guards against one slipping through.
  for (let i = 0; i < level.width * level.height * 2; i++) {
    const d = rideDir(level, state, cur);
    if (!d) break;
    const next = shift(cur, d);
    // A glass tube takes whatever fits it, as a roll or a belt would feed it in: a cube, or a block lying
    // along it, is carried in and slides through, out past the far end (the user, 2026-11-29: "the lying
    // down block riding into the tube from the water should fly through the tube as well"; "whatever fits").
    // A standing block, or anything meeting the tube side on, is held against it (inTheWay's tube check).
    hit = inTheWay(level, state, cur, next, d);
    if (hit) break;
    const last = motions[motions.length - 1];
    if (last && last.kind === 'ride' && last.dir === d) last.to = next;
    else motions.push({ kind: 'ride', dir: d, from: cur, to: next });
    cur = next;
    if (inTube(level, cur)) {
      const through = slide(level, state, cur, d);
      motions.push({ kind: 'slide', dir: d, from: cur, to: through.block });
      cur = through.block;
      hit = through.hit;
      // Out onto another current, the ride goes on (a split cube's or an idle cube's ride too).
      if (hit || !supported(level, cur, state.bridges, state.hedges ?? 0)) break;
      continue;
    }
    if (!supported(level, cur, state.bridges, state.hedges ?? 0)) break;
  }
  return { motions, block: cur, hit };
}

/**
 * The direction conveyors push the block, if it is fully on conveyors that all agree. Belts light turns run the way
 * they did as the move began, like walls and light panes: rolling out of a beam, the push is the one your shadow set.
 */
function conveyorPush(level: Level, b: Block, bridges: number): Dir | null {
  if (!fullyOn(level, b, Tile.Conveyor)) return null;
  const dirs = new Set(blockCells(b).map(([x, y]) => beltWay(groupAt(level, x, y), bridges, level.bridgesOn)));
  return dirs.size === 1 ? DIRS[[...dirs][0]] : null;
}

/** How far past its leading edge a flight lands: a standing fling, a lying hop. */
export const FLING = 4;
export const HOP = 2;

/** The arrow of the pads that fire under this block: standing on one, or lying fully on two that agree. */
function padLaunch(level: Level, b: Block): Dir | null {
  if (!fullyOn(level, b, Tile.Pad)) return null;
  const dirs = new Set(blockCells(b).map(([x, y]) => groupAt(level, x, y)));
  return dirs.size === 1 ? DIRS[[...dirs][0]] : null;
}

/** Whether flip tiles fire under this block: standing on one, or lying fully on two. */
function flipFires(level: Level, b: Block): boolean {
  return blockCells(b).every(([x, y]) => isRing(tileAt(level, x, y)));
}

/** The other ring of the pair the portal ring here belongs to (Portal Lab); null on any other tile. */
export function otherRing(level: Level, x: number, y: number): { x: number; y: number } | null {
  if (tileAt(level, x, y) !== Tile.Portal) return null;
  const at = level.tiles.findIndex((t, i) => t === Tile.Portal && level.groups[i] === groupAt(level, x, y) && i !== y * level.width + x);
  return at < 0 ? null : { x: at % level.width, y: Math.floor(at / level.width) };
}

/** A flip ring, open or locked. */
export function isRing(tile: Tile): boolean {
  return tile === Tile.Flip || tile === Tile.FlipLocked;
}

/**
 * Whether a ring is open: a press of its group's switch toggles it, like a wall, from how it started.
 * A ring with no group never changes.
 */
export function ringOpen(tile: Tile, group: number, bridges: number, startBridges: number): boolean {
  if (group < 0) return tile === Tile.Flip;
  const flipped = ((bridges ^ startBridges) >> group) & 1;
  return (tile === Tile.Flip) !== (flipped === 1);
}

/** The locked rings under this block, on a level's layer view. */
function lockedUnder(level: Level, state: State, b: Block): { x: number; y: number }[] {
  return blockCells(b)
    .filter(([x, y]) => !ringOpen(tileAt(level, x, y), groupAt(level, x, y), state.bridges, level.bridgesOn))
    .map(([x, y]) => ({ x, y }));
}

/** Whether the ring at a cell of `layer` is locked in this state. */
export function ringLocked(level: Level, state: State, x: number, y: number, layer: number): boolean {
  const view = layerView(level, layer);
  return isRing(tileAt(view, x, y)) && lockedUnder(view, state, { x, y, o: 'S' }).length > 0;
}

/**
 * Where a launch from `b` along `dir` lands: fly N−1 tiles, then tip once with an ordinary
 * roll, so the nearest landing cell is N tiles past the block's leading edge.
 */
export function flight(b: Block, dir: Dir): Block {
  const n = (b.o === 'S' ? FLING : HOP) - 1;
  const { dx, dy } = DIR_DELTA[dir];
  return roll({ ...b, x: b.x + dx * n, y: b.y + dy * n }, dir);
}

/**
 * A flight with walls (frozen for Windy Peaks 2026-11-09, after Peaks Lab): it flies over them, and only the landing
 * matters. A raised wall where a fling or a hop along the pads would land stops it short, standing on
 * the tile before the wall (`hit`); with nothing there, it falls like any landing. A raised wall where
 * a sideways hop would land, or a second raised wall just before it, makes the block fall (`crashed`):
 * it bounces back off the wall and falls there.
 *
 * With paint (Pad Lab, 2026-11-22): the idle cube and a gate that holds the landing part's color count
 * as raised walls, and the colors turn with the flight's tip like one roll (a standing fling stopped
 * short never tips, so it keeps its colors). `paint` is the block's paint as it takes off.
 *
 * With water (frozen with the water rules, 2026-11-27, the user's pick): a landing that would lie across a
 * sluice, a half beside one of its posts, counts the sluice as a raised wall, raised or lowered.
 */
export function landing(
  level: Level,
  state: State,
  b: Block,
  dir: Dir,
  paint: [Paint, Paint] | undefined = state.paint,
): { to: Block; hit: { x: number; y: number } | null; crashed: boolean; paint: [Paint, Paint] | undefined } {
  const to = flight(b, dir);
  const flown = rollPaint(b, paint, dir);
  const { dx, dy } = DIR_DELTA[dir];
  const holds = (blk: Block, p: [Paint, Paint] | undefined, x: number, y: number) =>
    standsUp(level, x, y, state) || gateHolds(level, blk, p, x, y) || straddlesPosts(level, blk, x, y) || archStops(level, blk, x, y);
  // Nearest first, along the flight.
  const cells = blockCells(to).sort(([ax, ay], [bx, by]) => (ax - bx) * dx + (ay - by) * dy);
  const wall = cells.find(([x, y]) => holds(to, flown, x, y));
  if (!wall) return { to, hit: null, crashed: false, paint: flown };
  const hit = { x: wall[0], y: wall[1] };
  const along = b.o === 'S' || (b.o === 'X') === (dy === 0);
  const short: Block = { ...to, x: wall[0] - dx, y: wall[1] - dy, o: 'S' };
  const shortPaint = b.o === 'S' ? paint : flown;
  // Standing short needs the tile before the wall clear: a block can't stand inside another wall.
  if (!along || holds(short, shortPaint, short.x, short.y)) {
    // It hits the wall and bounces back, in its landing pose, until it's clear of walls, and falls there.
    let back = to;
    for (let i = 0; i < FLING && blockCells(back).some(([x, y]) => holds(back, flown, x, y)); i++) back = { ...back, x: back.x - dx, y: back.y - dy };
    return { to: back, hit, crashed: true, paint: flown };
  }
  return { to: short, hit, crashed: false, paint: shortPaint };
}

/**
 * Every grid cell some flight in this level can land on, for the landing marks. With a state, walls
 * count: a flight a raised wall stops short marks where it stops, and one that would crash marks nothing.
 */
export function flightLandings(level: Level, state?: State): { x: number; y: number }[] {
  const cells = new Map<number, { x: number; y: number }>();
  const launches: Block[] = [];
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if (tileAt(level, x, y) !== Tile.Pad) continue;
      launches.push({ x, y, o: 'S' }, { x, y, o: 'X' }, { x, y, o: 'Y' });
    }
  }
  for (const b of launches) {
    const dir = padLaunch(level, b);
    if (!dir) continue;
    const to = state ? landing(level, state, b, dir) : { to: flight(b, dir), crashed: false };
    if (to.crashed) continue;
    for (const [x, y] of blockCells(to.to)) cells.set(y * level.width + x, { x, y });
  }
  return [...cells.values()];
}

/** Bridge groups driven by held switches, on either floor, cached per level. */
const holdMasks = new WeakMap<Tile[], number>();
export function holdMask(level: Level): number {
  const cached = holdMasks.get(level.tiles);
  if (cached !== undefined) return cached;
  let mask = 0;
  for (const l of [level, ...(level.ceiling ? [level.ceiling] : [])]) l.tiles.forEach((t, i) => (t === Tile.HoldSwitch || t === Tile.Receiver) && (mask |= 1 << l.groups[i]));
  holdMasks.set(level.tiles, mask);
  return mask;
}

/**
 * Held switches (the Chasm, 2026-11-24): a group with a held switch is switched exactly while anything
 * rests on one of its held switches: the block (any cell) or the idle cube. Returns `bridges` with
 * those groups set from what rests where; other groups are left as they are.
 */
export function applyHolds(level: Level, layer: number, block: Block, other: { x: number; y: number } | undefined, bridges: number, stones: number[] = [], gem = false): number {
  const mask = holdMask(level);
  if (!mask) return bridges;
  const view = layerView(level, layer);
  let held = 0;
  const rest = (x: number, y: number) => {
    if (tileAt(view, x, y) === Tile.HoldSwitch) held |= 1 << groupAt(view, x, y);
  };
  for (const [x, y] of blockCells(block)) rest(x, y);
  if (other) rest(other.x, other.y);
  for (const i of stones) rest(i % level.width, Math.floor(i / level.width));
  const holding = (bridges & ~mask) | ((level.bridgesOn ^ held) & mask);
  return hasLight(view) ? applyLight(view, block, holding, level.bridgesOn, gem) : holding;
}

/**
 * The crystal world: a receiver's color is switched while a beam reaches it. A beam can run through mirrors and walls
 * that colors move, so the light is worked out again until it settles; validation keeps a receiver's own color from
 * cutting its beam, so it settles in a few rounds.
 */
function applyLight(view: Level, block: Block, bridges: number, startBridges: number, gem: boolean): number {
  const mask = receiverMask(view);
  let now = bridges;
  for (let round = 0; round < 6; round++) {
    const next = (now & ~mask) | ((startBridges ^ traceLight(view, block, now, startBridges, gem).lit) & mask);
    if (next === now) break;
    now = next;
  }
  return now;
}

/** The held switches with something resting on them in this state, on its floor. */
export function heldSwitches(level: Level, state: State): { x: number; y: number }[] {
  // A held switch uncovered (World 10, phase 3) is on the board the state stands on.
  const view = layerView(holed(level, state), state.layer ?? 0);
  const cells = [...blockCells(state.block), ...(state.other ? [[state.other.x, state.other.y] as [number, number]] : [])];
  return cells.filter(([x, y]) => tileAt(view, x, y) === Tile.HoldSwitch).map(([x, y]) => ({ x, y }));
}

/**
 * One player move: roll → slide while fully on ice → then, wherever the block rests, belts and
 * pads act until neither does: one conveyor push per move (then slide again if that lands a
 * lying block fully on ice), and launch-pad flights (chaining, each pad at most once per move).
 * A flight's landing doesn't slide on ice. Support is checked after every motion; switches and
 * fragile tiles act only where the block comes to rest.
 */
export function step(level: Level, state: State, dir: Dir): StepResult {
  // The minefield: the move happens on the board with the floor the mines blew out, and the islands the
  // charges dropped, gone.
  const board = paned(level, state);
  if (level.tiles.includes(Tile.Seedling)) return grow(level, state, move(board, state, dir));
  if (level.plates) return crank(board, level, state, move(board, state, dir));
  const r = level.bomb || level.charges ? fuse(board, state, move(board, state, dir)) : move(board, state, dir);
  const blown = level.mines || level.charges ? detonate(level, r) : r;
  if (crystalWalls(level).length || hasPanes(level)) return onLight(level, melt(level, state, blown));
  return level.bomb ? dispense(holed(level, blown.state), state, blown) : blown;
}

/** Quarter turns a plate has made, 0-3. */
export const turnsOf = (plates: number | undefined, i: number) => ((plates ?? 0) >> (2 * i)) & 3;

/** Whether a cell is on this plate, in its 3×3. */
export const onPlate = (p: Plate, x: number, y: number) => Math.abs(x - p.x) <= 1 && Math.abs(y - p.y) <= 1;

/** Where a cell on a plate goes after so many of its quarter turns. */
export function turnCell(p: Plate, x: number, y: number, quarters: number): { x: number; y: number } {
  let [dx, dy] = [x - p.x, y - p.y];
  for (let k = ((quarters % 4) + 4) % 4; k > 0; k--) [dx, dy] = p.way > 0 ? [-dy, dx] : [dy, -dx];
  return { x: p.x + dx, y: p.y + dy };
}

/** The way an arrow points after so many of a plate's quarter turns (an index into DIRS). */
export function turnDir(p: Plate, dir: number, quarters: number): number {
  const next = p.way > 0 ? [3, 2, 0, 1] : [2, 3, 1, 0];
  let d = dir;
  for (let k = ((quarters % 4) + 4) % 4; k > 0; k--) d = next[d];
  return d;
}

/** The block carried a quarter turn round by the plate it rests wholly on. */
export function turnBlock(p: Plate, b: Block): Block {
  const cells = blockCells(b).map(([x, y]) => turnCell(p, x, y, 1));
  return { ...b, x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)), o: b.o === 'S' ? 'S' : b.o === 'X' ? 'Y' : 'X' };
}

/** The turn buttons something rests on: any part of the block, or a stone. `board` is the board as it stands. */
function cranksHeld(board: Level, state: State): number[] {
  const w = board.width;
  const cells = [...blockCells(state.block).map(([x, y]) => y * w + x), ...(state.stones ?? [])];
  return [...new Set(cells)].filter((i) => board.tiles[i] === Tile.Crank).sort((p, q) => p - q);
}

/**
 * Turntables (Turntable Lab, the user's picks, 2026-12-25), at the end of a move: a turn button bare at its start with
 * anything resting on it at its end turns its plate a quarter turn, always the plate's own way, and everything on
 * the plate goes with it: the block, stones, walls, belts, gaps and the button itself. Nothing new is landed on, so
 * nothing presses or pushes after. A block lying half on and half off jams the plate: it stays, and the press is spent.
 */
function crank(board: Level, level: Level, before: State, moved: StepResult): StepResult {
  // A move builds its state afresh: the plates stay as far round as they were.
  const r = before.plates ? { ...moved, state: { ...moved.state, plates: before.plates } } : moved;
  if (r.outcome !== 'ok') return r;
  const was = new Set(cranksHeld(board, before));
  const pressed = cranksHeld(board, r.state).filter((i) => !was.has(i));
  if (!pressed.length) return r;
  const w = level.width;
  let state = r.state;
  const turned: NonNullable<StepResult['turned']> = [];
  for (const plate of [...new Set(pressed.map((i) => board.groups[i]))].sort()) {
    const p = level.plates![plate];
    const cells = blockCells(state.block);
    const on = cells.filter(([x, y]) => onPlate(p, x, y)).length;
    const jammed = on > 0 && on < cells.length;
    turned.push({ plate, jammed });
    if (jammed) continue;
    const plates = ((state.plates ?? 0) & ~(3 << (2 * plate))) | (((turnsOf(state.plates, plate) + 1) & 3) << (2 * plate));
    const { plates: _was, ...rest } = state;
    state = {
      ...rest,
      ...(plates ? { plates } : {}),
      block: on ? turnBlock(p, state.block) : state.block,
      ...(state.stones
        ? {
            stones: state.stones
              .map((i) => {
                const [x, y] = [i % w, Math.floor(i / w)];
                if (!onPlate(p, x, y)) return i;
                const to = turnCell(p, x, y, 1);
                return to.y * w + to.x;
              })
              .sort((a, b) => a - b),
          }
        : {}),
    };
  }
  return { ...r, state, cranked: pressed.map((i) => ({ x: i % w, y: Math.floor(i / w) })), turned };
}

const PANED = new WeakMap<Level, Map<string, Level>>();

/**
 * The board with its light panes as they are now (World 11, 2026-12-24): floor under a beam, a gap out of it. A move
 * happens on the panes as they were when it began, so a standing block can't tip onto the ones its shadow put out.
 */
export function paned(level: Level, state: State): Level {
  const board = holed(level, state);
  if (!hasPanes(level)) return board;
  const lit = traceLight(board, level.steadyPanes ? { x: -9, y: -9, o: 'X' } : state.block, state.bridges, level.bridgesOn, state.gem).panes.sort((a, b) => a - b);
  let known = PANED.get(board);
  if (!known) PANED.set(board, (known = new Map()));
  const key = lit.join('.');
  let out = known.get(key);
  if (!out) known.set(key, (out = { ...board, tiles: board.tiles.map((t, i) => (t !== Tile.Pane ? t : lit.includes(i) ? Tile.Floor : Tile.Empty)) }));
  return out;
}

/** A block resting on a pane whose light went out in this move falls. */
function onLight(level: Level, r: StepResult): StepResult {
  if (r.outcome !== 'ok' || !hasPanes(level) || supported(paned(level, r.state), r.state.block, r.state.bridges)) return r;
  return { ...r, outcome: 'fall' };
}

/**
 * Strong beams melt the crystal walls they strike to floor, for good (World 11, 2026-12-24). Read once the move is over
 * and the light has settled, so a shadow in either half of a merge protects a wall. With a wall gone the beam runs on,
 * and melts the next one in its line in the same move (the user: "melt everything in line"), and walls touching a
 * struck one go with it, one after the next (`wallChain`); the light behind it can
 * work colors too, which can take a bridge from under the block.
 */
function melt(level: Level, before: State, r: StepResult): StepResult {
  let melted = before.melted ?? 0;
  let state: State = melted ? { ...r.state, melted } : r.state;
  if (r.outcome === 'fall') return melted ? { ...r, state } : r;
  const cells: { x: number; y: number }[] = [];
  const walls = crystalWalls(level);
  for (;;) {
    const board = holed(level, state);
    const struck = wallChain(board, struckWalls(board, traceLight(board, state.block, state.bridges, level.bridgesOn, state.gem)));
    if (!struck.length) break;
    for (const c of struck) {
      melted |= 1 << walls.indexOf(c);
      cells.push({ x: c % level.width, y: Math.floor(c / level.width) });
    }
    state = { ...state, melted };
    state = { ...state, bridges: applyHolds(holed(level, state), 0, state.block, undefined, state.bridges, undefined, state.gem) };
  }
  if (!cells.length) return melted ? { ...r, state } : r;
  const out: StepResult = { ...r, state, melted: cells, toggled: before.bridges ^ state.bridges };
  return r.outcome !== 'win' && !supported(holed(level, state), state.block, state.bridges, 0) ? { ...out, outcome: 'fall' } : out;
}

const HOLED = new WeakMap<Level, Map<string, Level>>();

/** The cracked walls with a piece buried under them (World 10, phase 3), a bit per index in `Level.cracks`. */
export function buriedMask(level: Level): number {
  let mask = 0;
  level.cracks?.forEach((c, i) => c.under && (mask |= 1 << i));
  return mask;
}

/** The level with every buried piece showing, as if each wall over one were open: what switches and fuses it has. */
export function unburied(level: Level): Level {
  return holed(level, { opened: buriedMask(level) });
}

/**
 * The board with the floor the mines blew out gone (the minefield, 2026-12-20): in the cross of each mine gone
 * off (a bit in `blown`), plain floor and the mine itself are holes for good. Everything else stays: the goal,
 * switches, fuses, slingers, walls, opened cracked walls, and the crate's dispenser at its start. One floor only.
 * A cracked wall opened over a buried piece (World 10, phase 3) shows that piece, its tile and group, for good.
 */
export function holed(level: Level, gone: { blown?: number; dropped?: number[]; opened?: number; melted?: number; plates?: number }): Level {
  if (level.plates) return platesTurned(level, gone.plates ?? 0);
  const blown = level.mines ? gone.blown ?? 0 : 0;
  const dropped = gone.dropped ?? [];
  const dug = (gone.opened ?? 0) && level.cracks ? (gone.opened ?? 0) & buriedMask(level) : 0;
  const melted = gone.melted ?? 0;
  if (!blown && !dropped.length && !dug && !melted) return level;
  let byMask = HOLED.get(level);
  if (!byMask) HOLED.set(level, (byMask = new Map()));
  const key = `${blown}|${dropped.join('.')}|${dug}|${melted}`;
  const known = byMask.get(key);
  if (known) return known;
  const tiles = [...level.tiles];
  const groups = dug ? [...level.groups] : level.groups;
  level.cracks?.forEach((c, i) => {
    if (!c.under || !((dug >> i) & 1)) return;
    tiles[c.y * level.width + c.x] = c.under.tile;
    groups[c.y * level.width + c.x] = c.under.group;
  });
  // A crystal wall a strong beam melted is floor (World 11).
  if (melted) crystalWalls(level).forEach((c, i) => ((melted >> i) & 1) && (tiles[c] = Tile.Floor));
  // The charges' islands drop whole, every tile (World 10, the charge).
  for (const i of dropped) tiles[i] = Tile.Empty;
  level.mines?.forEach((m, i) => {
    if (!((blown >> i) & 1)) return;
    for (const [x, y] of crossOf(m)) {
      if (!inGrid(level, x, y)) continue;
      const t = tiles[y * level.width + x];
      const dispenser = level.bomb?.x === x && level.bomb.y === y;
      if ((t === Tile.Floor && !dispenser) || t === Tile.Mine) tiles[y * level.width + x] = Tile.Empty;
    }
  });
  const out = { ...level, tiles, groups };
  // A held switch a charge dropped still works its color: with nothing on it, it lets go (Sinkhole, 2026-12-21;
  // the color froze as it was). So the holed board keeps the level's hold colors, plus any a blast dug up.
  let mask = holdMask(level);
  tiles.forEach((t, i) => t === Tile.HoldSwitch && (mask |= 1 << groups[i]));
  holdMasks.set(tiles, mask);
  byMask.set(key, out);
  return out;
}

/** The board with its turntables as far round as they've gone (Turntable Lab): each tile and arrow where it is now. */
function platesTurned(level: Level, plates: number): Level {
  if (!plates) return level;
  let byMask = HOLED.get(level);
  if (!byMask) HOLED.set(level, (byMask = new Map()));
  const known = byMask.get(`t${plates}`);
  if (known) return known;
  const [tiles, groups] = [[...level.tiles], [...level.groups]];
  level.plates!.forEach((p, i) => {
    const k = turnsOf(plates, i);
    if (!k) return;
    for (let y = p.y - 1; y <= p.y + 1; y++) {
      for (let x = p.x - 1; x <= p.x + 1; x++) {
        const from = y * level.width + x;
        const c = turnCell(p, x, y, k);
        const to = c.y * level.width + c.x;
        tiles[to] = level.tiles[from];
        groups[to] = level.tiles[from] === Tile.Conveyor ? turnDir(p, level.groups[from] & 3, k) : level.groups[from];
      }
    }
  });
  const out = { ...level, tiles, groups };
  // Already turned: asking again for this board's own state mustn't turn it twice.
  delete out.plates;
  byMask.set(`t${plates}`, out);
  return out;
}

/**
 * The island a cell is on (World 10, the charge): every tile joined to it edge to edge, up to the gaps. A bridge
 * joins while it's out, so a switch can set how far a charge's blast reaches. Ascending cell indices.
 */
export function islandOf(board: Level, bridges: number, from: { x: number; y: number }): number[] {
  const w = board.width;
  if (!isSolid(board, from.x, from.y, bridges)) return [];
  const seen = new Set([from.y * w + from.x]);
  const todo = [from];
  while (todo.length) {
    const c = todo.pop()!;
    for (const d of DIRS) {
      const [x, y] = [c.x + DIR_DELTA[d].dx, c.y + DIR_DELTA[d].dy];
      if (!inGrid(board, x, y) || seen.has(y * w + x) || !isSolid(board, x, y, bridges)) continue;
      seen.add(y * w + x);
      todo.push({ x, y });
    }
  }
  return [...seen].sort((p, q) => p - q);
}

/** A charge's island with every bridge out: the most it can ever drop. */
export function widestIsland(level: Level, from: { x: number; y: number }): number[] {
  const w = level.width;
  const seen = new Set([from.y * w + from.x]);
  const todo = [from];
  while (todo.length) {
    const c = todo.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [c.x + dx, c.y + dy];
      if (x < 0 || y < 0 || x >= w || y >= level.height || seen.has(y * w + x) || level.tiles[y * w + x] === Tile.Empty) continue;
      seen.add(y * w + x);
      todo.push({ x, y });
    }
  }
  return [...seen].sort((p, q) => p - q);
}

/** The charge buried at a cell that hasn't gone off yet: its index in `Level.charges`, or -1. */
export function liveCharge(level: Level, state: State, x: number, y: number): number {
  if (!inGrid(level, x, y) || level.tiles[y * level.width + x] !== Tile.Charge) return -1;
  return state.dropped?.includes(y * level.width + x) ? -1 : level.groups[y * level.width + x];
}

/** A cell and the four beside it: a mine's cross. */
export function crossOf(c: { x: number; y: number }): [number, number][] {
  return [[c.x, c.y], ...DIRS.map((d): [number, number] => [c.x + DIR_DELTA[d].dx, c.y + DIR_DELTA[d].dy])];
}

/** The mine buried at a cell that hasn't gone off yet: its index in `Level.mines`, or -1. */
export function liveMine(level: Level, state: State, x: number, y: number): number {
  if (tileAt(level, x, y) !== Tile.Mine || state.dropped?.includes(y * level.width + x)) return -1;
  const i = groupAt(level, x, y);
  return (state.blown ?? 0) >> i & 1 ? -1 : i;
}

/**
 * The minefield (settled 2026-12-20, the user's idea: "the crates can be a trap too, where it can blow up the
 * floor"), at the end of a move: a mine with anything resting on it (any part of the block, the idle cube, a
 * stone, the crate) goes off, and so does one the crate's blast reached this move. A mine going off blasts as
 * the crate does (cracked walls beside it open, stones there shatter, the block is thrown if a part of it is
 * there), blows out the plain floor of its cross for good, and sets off every mine and the crate it reaches,
 * in the same move. The block on a mine falls with it; a stone on one is lost; the crate on one goes off with it.
 * The block is thrown at most once a move.
 *
 * The charge (World 10, settled 2026-12-20, the user's idea: "launch to different islands, then that island
 * blows up, but the block launches back over"): a fuse pressed on a charge's island sets it off, and so does
 * any blast that reaches it. It blasts as a mine does, without a cross, and then its whole island drops, every
 * tile on it: what rests there falls with it, unless the blast threw the block clear.
 */
function detonate(level: Level, r: StepResult): StepResult {
  if (r.outcome !== 'ok') return r;
  const state = r.state;
  const w = level.width;
  const cells = blockCells(state.block);
  const at = (x: number, y: number) => cells.some(([cx, cy]) => cx === x && cy === y);
  const resting = new Set([...cells.map(([x, y]) => y * w + x), ...(state.other ? [state.other.y * w + state.other.x] : []), ...(state.stones ?? []), ...(state.bomb ? [state.bomb.y * w + state.bomb.x] : [])]);
  const queue: { x: number; y: number; mine: boolean; charge?: true }[] = [];
  const queued = new Set<number>();
  const reach = (x: number, y: number) => {
    if (queued.has(y * w + x)) return;
    const mine = liveMine(level, state, x, y) >= 0;
    if (!mine && liveCharge(level, state, x, y) < 0) return;
    queued.add(y * w + x);
    queue.push({ x, y, mine, ...(mine ? {} : { charge: true as const }) });
  };
  for (const m of level.mines ?? []) if (resting.has(m.y * w + m.x)) reach(m.x, m.y);
  // A crate blown up over a mine (flung against the wall past it) sets it off too.
  if (r.blast && !r.blast.tunnel) for (const [x, y] of crossOf(r.blast)) reach(x, y);
  // A fuse pressed sets off the charges on its own island.
  if (level.charges && r.fused) {
    const board0 = holed(level, state);
    for (const f of r.fused) {
      const island = new Set(islandOf(board0, state.bridges, f));
      for (const c of level.charges) if (island.has(c.y * w + c.x)) reach(c.x, c.y);
    }
  }
  if (!queue.length) return r;

  let blown = state.blown ?? 0;
  let opened = state.opened ?? 0;
  let stones = state.stones;
  let bomb = state.bomb;
  let launch: Dir | undefined;
  let fell = false;
  let bombLost: { x: number; y: number } | undefined;
  const lost: { x: number; y: number }[] = [];
  const out: Blast[] = [];
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k];
    const b: Blast = { x: c.x, y: c.y, opened: [], shattered: [], after: r.motions.length, ...(c.charge ? { charge: true as const } : {}) };
    if (c.mine) {
      blown |= 1 << groupAt(level, c.x, c.y);
      if (at(c.x, c.y)) fell = true;
      if (stones?.includes(c.y * w + c.x)) {
        stones = stones.filter((i) => i !== c.y * w + c.x);
        lost.push({ x: c.x, y: c.y });
      }
      // The crate kicked onto it goes off with it: one blast.
      if (bomb && bomb.x === c.x && bomb.y === c.y) bomb = undefined;
    }
    DIRS.forEach((d) => {
      const [x, y] = [c.x + DIR_DELTA[d].dx, c.y + DIR_DELTA[d].dy];
      if (crackStands(level, { ...state, opened }, x, y)) {
        opened |= 1 << groupAt(level, x, y);
        b.opened.push({ x, y });
      }
      if (stones?.includes(y * w + x)) {
        stones = stones.filter((i) => i !== y * w + x);
        b.shattered.push({ x, y });
      }
      if (at(x, y) && !launch && !r.blast?.launch) b.launch = launch = d;
      reach(x, y);
      // The crate in its reach goes off too, where it stands.
      if (bomb && bomb.x === x && bomb.y === y) {
        queue.push({ x, y, mine: false });
        bomb = undefined;
      }
    });
    out.push(b);
  }
  // The charges' islands, on the board with this move's mine holes in it, drop whole.
  const was = holed(level, state);
  const mid = holed(level, { blown, dropped: state.dropped, opened });
  const drops = new Map<Blast, number[]>();
  const newly = new Set<number>();
  for (const b of out) {
    if (!b.charge) continue;
    const island = islandOf(mid, state.bridges, b).filter((i) => !newly.has(i));
    for (const i of island) newly.add(i);
    drops.set(b, island);
  }
  const dropped = newly.size ? [...new Set([...(state.dropped ?? []), ...newly])].sort((p, q) => p - q) : state.dropped;
  const board = holed(level, { blown, dropped, opened });
  if (newly.size) {
    // What rests on a dropped island falls with it: stones are lost, and so is the crate.
    if (stones?.some((i) => newly.has(i))) {
      for (const i of stones.filter((j) => newly.has(j))) lost.push({ x: i % w, y: Math.floor(i / w) });
      stones = stones.filter((i) => !newly.has(i));
    }
    if (bomb && newly.has(bomb.y * w + bomb.x)) {
      bombLost = { ...bomb };
      bomb = undefined;
    }
    if (!launch && cells.some(([x, y]) => newly.has(y * w + x))) fell = true;
  }
  const gone = new Set<number>();
  for (const b of out) {
    const island = drops.get(b);
    if (island) {
      b.holes = island.filter((i) => !gone.has(i)).map((i) => (gone.add(i), { x: i % w, y: Math.floor(i / w) }));
      continue;
    }
    if (!queued.has(b.y * w + b.x)) continue;
    b.holes = crossOf(b)
      .filter(([x, y]) => inGrid(level, x, y) && tileAt(mid, x, y) === Tile.Empty && tileAt(was, x, y) !== Tile.Empty && !gone.has(y * w + x))
      .map(([x, y]) => (gone.add(y * w + x), { x, y }));
  }
  const { bomb: _b, stones: _s, opened: _o, blown: _w, dropped: _d, ...rest } = state;
  const cleared: State = { ...rest, ...(stones ? { stones } : {}), ...(opened ? { opened } : {}), ...(blown ? { blown } : {}), ...(dropped ? { dropped } : {}), ...(bomb ? { bomb } : {}) };
  const before = r.toggled ^ state.bridges;
  const sankToo = (more?: { x: number; y: number }[]) => {
    const all = [...(r.sank ?? []), ...lost, ...(more ?? [])];
    return { ...(all.length ? { sank: all } : {}), ...(bombLost ? { bombSank: bombLost } : {}) };
  };
  if (fell) return { ...r, state: cleared, outcome: 'fall', mines: out, ...sankToo() };
  if (launch) {
    const { to, hit, crashed, paint } = landing(board, cleared, state.block, launch, state.paint);
    const fly: Motion = { kind: 'fly', dir: launch, from: state.block, to, ...(hit ? { wall: hit } : {}) };
    if (crashed) return { ...r, state: { ...cleared, block: to }, outcome: 'fall', motions: [...r.motions, fly], mines: out, ...sankToo() };
    const flown = land(board, cleared, launch, to, paint);
    // Thrown onto another mine: it falls with that one.
    const onMine = blockCells(flown.state.block).some(([x, y]) => liveMine(board, flown.state, x, y) >= 0);
    return {
      ...r,
      ...flown,
      outcome: onMine ? 'fall' : flown.outcome,
      rolled: r.rolled,
      motions: [...r.motions, fly, ...flown.motions],
      pressed: [...r.pressed, ...flown.pressed],
      toggled: before ^ flown.state.bridges,
      mines: out,
      ...sankToo(flown.sank),
    };
  }
  const settled = settleBomb(board, board, cleared, { rolled: r.rolled, motions: r.motions, pressed: r.pressed }, cleared.bridges, bomb);
  return {
    ...r,
    ...settled,
    toggled: before ^ settled.state.bridges,
    mines: out,
    ...sankToo(settled.sank),
  };
}

/** The fuse switches something rests on: any part of the block, the idle cube, or a stone (the mine; a fuse fires as one is taken up). */
export function fusesHeld(level: Level, state: State): number[] {
  const view = layerView(level, state.layer ?? 0);
  const w = level.width;
  const cells = [...blockCells(state.block).map(([x, y]) => y * w + x), ...(state.other ? [state.other.y * w + state.other.x] : []), ...(state.stones ?? [])];
  return [...new Set(cells)].filter((i) => tileAt(view, i % w, Math.floor(i / w)) === Tile.Fuse).sort((p, q) => p - q);
}

/**
 * The fuse (the mine): a press. A fuse switch bare at a move's start with anything resting on it at its end
 * (any part of the block, the idle cube, a stone) sets off the bomb on the board, in that move. Staying on a
 * fuse doesn't set it off again: come back onto it. A move that falls or wins sets nothing off, nor does a
 * fuse pressed in a move whose fling already blew up. The user, 2026-12-19, over the grilling's held fuse:
 * "i am just using the fuse switch more like a button than a held button".
 */
function fuse(level: Level, state: State, r: StepResult): StepResult {
  if (r.outcome !== 'ok') return r;
  const after = fusesHeld(level, r.state);
  if (!after.length) return r;
  const before = new Set(fusesHeld(level, state));
  const w = level.width;
  const pressed = after.filter((i) => !before.has(i)).map((i) => ({ x: i % w, y: Math.floor(i / w) }));
  if (!pressed.length) return r;
  const out = { ...r, fused: pressed };
  return r.state.bomb && !r.blast ? blast(level, layerView(level, r.state.layer ?? 0), out) : out;
}

/**
 * Seedlings (Seedling Lab, 2026-12-25): each one any part of the block rested on at the move's start, and none does
 * at its end, grows into a hedge in that move, once. A roll that still covers it leaves it waiting.
 */
function grow(level: Level, state: State, r: StepResult): StepResult {
  if (r.outcome !== 'ok' && r.outcome !== 'win') return r;
  const now = blockCells(r.state.block);
  const grown = blockCells(state.block)
    .filter(([x, y]) => tileAt(level, x, y) === Tile.Seedling && !now.some(([nx, ny]) => nx === x && ny === y))
    .filter(([x, y]) => !(((state.hedges ?? 0) >> (groupAt(level, x, y) * HEDGE_BITS)) & 7))
    .map(([x, y]) => ({ x, y }));
  if (!grown.length) return r;
  const hedges = grown.reduce((h, c) => h | (GROWN << (groupAt(level, c.x, c.y) * HEDGE_BITS)), r.state.hedges ?? 0);
  return { ...r, state: { ...r.state, hedges }, grown };
}

/** A move before any fuse it presses acts: `step` without the mine's blast. */
function move(level: Level, state: State, dir: Dir): StepResult {
  const rolled = roll(state.block, dir);
  const view = layerView(level, state.layer ?? 0);
  // Each half's color goes where the roll puts it; slides and pushes keep it.
  const paint = rollPaint(state.block, state.paint, dir);

  // Rolling into something: the block stays put, even over a gap. A standing block has the weight
  // to topple a hedge right beside it along the roll (2026-12-25; from two tiles off it bumps, as with a
  // stone), which costs a move, unless something standing beyond the hedge
  // stops it falling. Anything else holds, and no move happened.
  const hit = obstacle(view, state, state.block, rolled, dir, paint);
  const other = state.other;
  // Splitting: the moving cube rolling onto the idle one joins them into a lying block over their two
  // tiles. Nothing new is landed on, so nothing presses, slides or pushes.
  if (hit && other && hit.x === other.x && hit.y === other.y) {
    const { x: ax, y: ay } = state.block;
    const joined: Block = { x: Math.min(ax, other.x), y: Math.min(ay, other.y), o: ax === other.x ? 'Y' : 'X' };
    // Each cube's color stays on its half: the halves go in cell order, lower first.
    const [mine, theirs] = [state.paint?.[0] ?? 0, state.otherPaint ?? 0];
    const moverFirst = ax + ay < other.x + other.y;
    const { other: _gone, otherPaint: _was, paint: _old, ash: _a, otherAsh: _oa, ...whole } = state;
    const colors: [Paint, Paint] = moverFirst ? [mine, theirs] : [theirs, mine];
    // Joined, the block keeps the less ash of the two (2026-12-10). Both cubes still rest where they were:
    // on lava, that costs a move of it, or burns.
    const ash = Math.min(state.ash ?? 0, state.otherAsh ?? 0);
    const after: State = { ...whole, block: joined, ...painted(colors) };
    const burnt = burns(view, after, joined, ash);
    if (burnt.length) return { state: after, outcome: 'fall', rolled: joined, motions: [], toggled: 0, pressed: [], joined: { ...other }, burned: burnt };
    const left = spendAsh(view, after, after, joined, ash, undefined, undefined)!;
    return { state: { ...after, ...ashed(left.ash) }, outcome: 'ok', rolled: joined, motions: [], toggled: 0, pressed: [], joined: { ...other }, ...(left.spent.length ? { spent: left.spent } : {}) };
  }
  if (hit && stoneAt(view, state, hit.x, hit.y)) return nudge(level, view, state, dir, hit);
  // The bomb: the standing block nudges it like a stone.
  if (hit && bombAt(state, hit.x, hit.y)) return nudgeBomb(level, view, state, dir, hit);
  if (hit) {
    const { x, y } = hit;
    const { dx, dy } = DIR_DELTA[dir];
    const [lx, ly] = [x + dx, y + dy];
    const beside = Math.abs(x - state.block.x) + Math.abs(y - state.block.y) === 1;
    const knocked = hit.hedge && beside && state.block.o === 'S' && blockLength(state.block) >= 2 && !standsUp(view, lx, ly, state);
    const fills = knocked && inGrid(view, lx, ly) && !isSolid(view, lx, ly, state.bridges, state.hedges ?? 0) && tileAt(view, lx, ly) === Tile.Empty;
    const at = groupAt(view, x, y) * HEDGE_BITS;
    return {
      state: knocked ? { ...state, hedges: ((state.hedges ?? 0) & ~(7 << at)) | ((DIRS.indexOf(dir) + 1) << at) } : state,
      outcome: knocked ? 'ok' : 'bump',
      rolled: state.block,
      motions: [],
      toggled: 0,
      pressed: [],
      bumped: { x, y },
      ...(knocked ? { knocked } : {}),
      ...(fills ? { bridged: { x: lx, y: ly } } : {}),
    };
  }

  return land(level, state, dir, rolled, paint);
}

/**
 * Everything after the block reaches where its roll put it (or where it stood for a nudge from the water):
 * slides, rides, belts, pads and flips, then what acts where it comes to rest.
 */
function land(level: Level, state: State, dir: Dir, rolled: Block, start: [Paint, Paint] | undefined): StepResult {
  let block = rolled;
  let layer = state.layer ?? 0;
  let view = layerView(level, layer);
  let paint = start;
  let ash = state.ash;
  const other = state.other;
  const motions: Motion[] = [];
  // Any part on lava burns, wherever a roll, a push or a flight puts it down, unless the block has ash left.
  let burned = burns(view, state, rolled, ash);
  const moveTo = (kind: Motion['kind'], d: Dir, to: Block) => {
    if (to.x === block.x && to.y === block.y) return;
    motions.push({ kind, dir: d, from: block, to });
    burned = burns(view, state, to, ash);
    block = to;
  };
  // Hedges stay absent until one falls, so a level without any compares as it always has; lodged stones too.
  const hedges = state.hedges ? { hedges: state.hedges } : {};
  let lodged: { lodged?: number[] } = state.lodged ? { lodged: state.lodged } : {};
  const idle = other ? { other, ...(state.otherPaint ? { otherPaint: state.otherPaint } : {}), ...idleAshed(state.otherAsh) } : {};
  // The bomb (the mine): a press can drop it, and a fresh one can drop in at its start.
  let bomb = state.bomb;
  // Clear crystal or solid: a crystal tile it comes to rest on changes it.
  let gem = !!state.gem;
  const mine = (): Partial<State> => ({ ...(gem ? { gem: true as const } : {}), ...(bomb ? { bomb } : {}), ...(state.opened ? { opened: state.opened } : {}), ...(state.blown ? { blown: state.blown } : {}), ...(state.dropped ? { dropped: state.dropped } : {}) });
  const fell = (bridges: number, extra: Partial<StepResult> = {}): StepResult => ({
    state: { block, bridges, layer, ...hedges, ...idle, ...painted(paint), ...ashed(ash), ...(state.stones ? { stones: state.stones } : {}), ...lodged, ...mine() },
    outcome: 'fall',
    rolled,
    motions,
    toggled: state.bridges ^ bridges,
    pressed: [],
    ...(held.length ? { held } : {}),
    ...(burned.length ? { burned } : {}),
    ...extra,
  });

  const held: Held[] = [];
  const slideOn = (d: Dir) => {
    const { block: to, hit } = slide(view, state, block, d, paint);
    moveTo('slide', d, to);
    if (hit) held.push({ ...hit, dir: d, belt: false, after: motions.length });
  };
  const still = () => !burned.length && supported(view, block, state.bridges, state.hedges ?? 0);
  if (still()) slideOn(dir);
  // Then belts, pads and flip tiles act wherever the block rests, until none does. At most one
  // belt push per move, and each pad or flip tile fires at most once, so every move ends.
  let pushed = false;
  let locked: { x: number; y: number }[] = [];
  let corked: { x: number; y: number } | undefined;
  const fired = new Set<number>();
  // Where a flip landed this move: rings there may not flip the block straight back, but pads there
  // fire like on any landing (allowed 2026-11-19).
  const landed = new Set<number>();
  const cellKeys = () => blockCells(block).map(([x, y]) => (layer * level.height + y) * level.width + x);
  let rides = 0;
  while (still()) {
    // Water carries the block first wherever it comes to rest wholly on a current: after the roll, a
    // slide, a belt push or a flight. A ride ends wherever it ends, and what's there acts.
    if (rides < 8 && rideDir(view, state, block)) {
      rides++;
      const r = rideOn(view, state, block);
      for (const m of r.motions) {
        motions.push(m);
        block = m.to;
      }
      // Anything standing in the way holds the block against it, on the water, and the move ends there:
      // a raised sluice (the user's call, 2026-11-27: "it should remain stuck on that closed gate"), the
      // idle cube (on Castaway: "the cube should be stopped until that block moves"), and since 2026-11-29
      // a raised wall or a stone too (on Counterweight: "why does the block fall through the water even
      // though it hits a wall? that should not happen"). Rides used to sweep the block under at those.
      if (r.hit) {
        held.push({ ...r.hit, dir: r.motions[r.motions.length - 1]?.dir ?? rideDir(view, state, block) ?? dir, belt: false, after: motions.length });
        break;
      }
      continue;
    }
    // Wholly on flowing water that carries it nowhere (a bend whose halves point apart): swept under too.
    if (onWater(view, state, block)) return fell(state.bridges);
    const push = pushed ? null : conveyorPush(view, block, state.bridges);
    if (push) {
      pushed = true;
      // A wall where the belt would push holds the block where it is. The belt tries again only the
      // next time the block lands on it.
      const hit = inTheWay(view, state, block, shift(block, push), push, paint);
      if (hit) {
        held.push({ ...hit, dir: push, belt: true, after: motions.length });
        continue;
      }
      moveTo('push', push, shift(block, push));
      if (still()) slideOn(push);
      continue;
    }
    // A portal (Portal Lab): standing on a ring, it goes through to the other, which won't send it back this move. (Only a
    // lying block slides on ice, so nothing ever slides into one; a flight landing upright on a ring goes through.)
    // With something standing there the way is shut, and the ring is floor.
    const exit = block.o === 'S' ? otherRing(view, block.x, block.y) : null;
    if (exit) {
      const [here] = cellKeys();
      if (fired.has(here) || landed.has(here)) break;
      if (standsUp(view, exit.x, exit.y, state)) {
        corked = exit;
        break;
      }
      fired.add(here);
      moveTo('warp', motions[motions.length - 1]?.dir ?? dir, { ...block, ...exit });
      cellKeys().forEach((c) => landed.add(c));
      continue;
    }
    const launch = padLaunch(view, block);
    const ring = !launch && flipFires(view, block);
    locked = ring ? lockedUnder(view, state, block) : [];
    const flips = ring && locked.length === 0;
    if (!launch && !flips) break;
    const cells = cellKeys();
    if (cells.some((c) => fired.has(c) || (flips && landed.has(c)))) break;
    cells.forEach((c) => fired.add(c));
    if (launch) {
      const { to, hit, crashed, paint: turned } = landing(view, state, block, launch, paint);
      // The coats turn with the block in flight, before it lands where they count.
      paint = turned;
      moveTo('fly', launch, to);
      const flown = motions[motions.length - 1];
      if (hit && flown?.to === to) flown.wall = hit;
      if (hit) held.push({ ...hit, dir: launch, belt: false, after: motions.length });
      if (crashed) return fell(state.bridges);
      continue;
    }
    // Gravity flips: the block drops "up" to the tiles directly over it, in the same pose. Rings
    // there may not flip it back this move; pads there fire.
    motions.push({ kind: 'flip', dir, from: block, to: block });
    layer = 1 - layer;
    view = layerView(level, layer);
    cellKeys().forEach((c) => landed.add(c));
  }

  if (!still()) return fell(state.bridges);
  // Weight: a standing block breaks fragile tiles and presses heavy switches, except the light
  // cube; only a standing tall block presses extra-heavy switches.
  const length = blockLength(block);
  const standing = block.o === 'S';
  if (standing && length >= 2 && tileAt(view, block.x, block.y) === Tile.Fragile) {
    return fell(state.bridges, { broke: { x: block.x, y: block.y } });
  }

  let bridges = state.bridges;
  const pressed: { x: number; y: number }[] = [];
  for (const [x, y] of blockCells(block)) {
    const t = tileAt(view, x, y);
    const fires =
      t === Tile.SoftSwitch ||
      (t === Tile.HeavySwitch && standing && length >= 2) ||
      (t === Tile.ExtraHeavy && standing && length === 3);
    if (fires) {
      bridges ^= 1 << groupAt(view, x, y);
      pressed.push({ x, y });
    }
  }

  // A tray coats the part of the block resting on it (a cube all over, a lying block's half there, a
  // standing block's bottom half), mixing with what's there; water strips that part bare.
  const coated: { x: number; y: number }[] = [];
  const washed: { x: number; y: number }[] = [];
  blockCells(block).forEach(([x, y], i) => {
    const t = tileAt(view, x, y);
    if (t !== Tile.Tray && t !== Tile.Wash) return;
    const p: [Paint, Paint] = paint ? [paint[0], paint[1]] : [0, 0];
    const half = length === 1 || standing ? 0 : i;
    const c = t === Tile.Wash ? 0 : coat(p[half], groupAt(view, x, y) as Paint);
    if (length === 1) p[0] = p[1] = c;
    else p[half] = c;
    paint = p[0] || p[1] ? p : undefined;
    (t === Tile.Wash ? washed : coated).push({ x, y });
  });

  // An ash switch, a heavy switch, coats a standing block in ash and refills its counter (2026-12-10).
  let ashSwitch: { x: number; y: number } | undefined;
  if (standing && length >= 2 && tileAt(view, block.x, block.y) === Tile.Ash) {
    ash = ashMoves(level);
    ashSwitch = { x: block.x, y: block.y };
  }

  // A crystal tile turns the block to clear crystal, or back (World 11, 2026-12-24), under any part of it, as a soft switch works.
  const gemmed = blockCells(block).filter(([x, y]) => tileAt(view, x, y) === Tile.Gem).map(([x, y]) => ({ x, y }));
  if (gemmed.length) gem = !gem;

  // A shape switch under a standing block sets its shape, right where it stands.
  let reshaped: StepResult['reshaped'];
  if (standing && tileAt(view, block.x, block.y) === Tile.ShapeSwitch) {
    const to = groupAt(view, block.x, block.y);
    if (to !== length) {
      reshaped = { from: length, to };
      block = withLength(block, to);
      // Paint stays at the bottom, where the block touches; ash, the whole block's, carries over.
      if (paint) paint = to === 1 ? [paint[0], paint[0]] : length === 1 ? [paint[0], 0] : paint;
      if (paint && !paint[0] && !paint[1]) paint = undefined;
    }
  }

  // A switch can retract the bridge the block is resting on, or the one under the idle cube or a stone.
  let { stones, sank } = settleStones(view, state.stones, bridges, state.hedges ?? 0);
  if (!supported(view, block, bridges, state.hedges ?? 0)) return { ...fell(bridges), pressed };
  if (other && !isSolid(view, other.x, other.y, bridges, state.hedges ?? 0)) return { ...fell(bridges), pressed, dropped: { ...other } };

  // A normal block standing on a splitter splits: one cube stays, the other appears on the marked
  // side, unless that side is a gap or something stands there. The new cube presses nothing, and it
  // moves first (the user's call): the one left on the splitter waits.
  let split: { x: number; y: number } | undefined;
  let splitRide: Motion[] | undefined;
  let waiting = other;
  let waitingPaint = state.otherPaint;
  let waitingAsh = state.otherAsh;
  if (!other && block.o === 'S' && blockLength(block) === 2 && tileAt(view, block.x, block.y) === Tile.Splitter) {
    const { dx, dy } = DIR_DELTA[DIRS[groupAt(view, block.x, block.y)]];
    const [sx, sy] = [block.x + dx, block.y + dy];
    const after = { ...state, bridges };
    // Toward lava it splits too (the user's call, 2026-12-18, for Hot Seat): the cube that pops out
    // lands in the lava and spends ash there like any move, or burns without it.
    if (isSolid(view, sx, sy, bridges, state.hedges ?? 0) && !standsUp(view, sx, sy, after)) {
      split = { x: sx, y: sy };
      waiting = { x: block.x, y: block.y };
      block = withLength({ ...block, x: sx, y: sy }, 1);
      // The top half pops out, in its color; the bottom half's color stays on the splitter.
      if (paint) {
        waitingPaint = paint[0];
        paint = [paint[1], paint[1]];
      }
      // Each cube keeps what ash the block had (2026-12-10).
      waitingAsh = ash;
      // A cube that pops out onto flowing water rides off at once, in the split move (the user's call,
      // 2026-11-27, like a flight landing in a current). The cube left on the splitter stands in the way
      // like a wall, and a ride something stops holds the cube there, as it holds the block (2026-11-29).
      // A soft switch where it ends presses.
      const afloat: State = { ...state, bridges, other: waiting };
      if (rideDir(view, afloat, block)) {
        const r = rideOn(view, afloat, block);
        splitRide = r.motions;
        const at = r.motions.length ? r.motions[r.motions.length - 1].to : block;
        block = at;
        const swept = !supported(view, block, bridges, state.hedges ?? 0) || (!r.hit && onWater(view, afloat, block));
        if (swept) return { ...fell(bridges), state: { ...fell(bridges).state, block, other: waiting }, pressed, split, splitRide };
        if (tileAt(view, block.x, block.y) === Tile.SoftSwitch) {
          bridges ^= 1 << groupAt(view, block.x, block.y);
          pressed.push({ x: block.x, y: block.y });
        }
      }
    }
  }
  // An idle cube left on flowing water (held behind the other, or against a wall) rides on as soon
  // as the way is clear, at the end of the other's move. The moving cube stands in its way like a wall.
  let idleRide: Motion[] | undefined;
  const idleGates: NonNullable<StepResult['idleGates']> = [];
  /** Carries the idle cube as far as the water takes it now; true if it went off the edge and is lost. */
  const rideIdle = (): boolean => {
    if (!waiting || split) return false;
    const cube: Block = { x: waiting.x, y: waiting.y, o: 'S', n: 1 };
    const around: State = { ...state, bridges, other: { x: block.x, y: block.y } };
    if (!rideDir(view, around, cube)) return false;
    const r = rideOn(view, around, cube);
    if (!r.motions.length) return false;
    const before = idleGates[idleGates.length - 1]?.bridges ?? state.bridges;
    if (bridges !== before) idleGates.push({ after: idleRide?.length ?? 0, bridges });
    idleRide = [...(idleRide ?? []), ...r.motions];
    const end = r.motions[r.motions.length - 1].to;
    waiting = { x: end.x, y: end.y };
    // Whatever stops it holds it there, on the water (2026-11-29; it used to sink at anything but a
    // sluice or the other cube). Off the edge it's lost.
    if (!isSolid(view, end.x, end.y, bridges, state.hedges ?? 0)) return true;
    if (tileAt(view, end.x, end.y) === Tile.SoftSwitch) {
      bridges ^= 1 << groupAt(view, end.x, end.y);
      pressed.push({ x: end.x, y: end.y });
    }
    return false;
  };
  const idleLost = (): StepResult => ({
    ...fell(bridges),
    state: { ...fell(bridges).state, other: waiting },
    pressed,
    ...(idleRide ? { idleRide } : {}),
    ...(idleGates.length ? { idleGates } : {}),
    dropped: { ...waiting! },
  });
  if (rideIdle()) return idleLost();

  // Held switches follow whatever rests on them now, after any split; leaving one can retract the
  // bridge under the block or the idle cube. A gate this lowers lets an idle cube held behind it ride on,
  // in the same move, as a pressed one does (2026-12-02, for Lock Keeper: it used to wait a move); where
  // that ride ends can hold or let go another, so this goes round until nothing changes.
  // Lava the move lets back in carries off the stones on its bed, which can press and hold switches too.
  const pours: Pour[] = [];
  for (let i = 0; i < MAX_POURS; i++) {
    const holding = applyHolds(level, layer, block, waiting, bridges, restingCells(level, stones, bomb), gem);
    const poured = pourRound(view, state, block, waiting, { bridges: holding, stones, ...lodged });
    if (holding === bridges && !poured) break;
    bridges = holding;
    if (poured) {
      pours.push(poured.pour);
      pressed.push(...poured.pour.pressed);
      ({ bridges, stones } = poured.next);
      lodged = poured.next.lodged ? { lodged: poured.next.lodged } : {};
    }
    const after = settleStones(view, stones, bridges, state.hedges ?? 0);
    stones = after.stones;
    sank = [...sank, ...after.sank];
    const late = pours.length ? { pours } : {};
    if (!supported(view, block, bridges, state.hedges ?? 0)) return { ...fell(bridges), pressed, ...late };
    if (waiting && !isSolid(view, waiting.x, waiting.y, bridges, state.hedges ?? 0)) return { ...fell(bridges), pressed, ...late, dropped: { ...waiting } };
    if (rideIdle()) return idleLost();
  }
  let spentAsh: { x: number; y: number }[] = [];
  // Lava the move lets back burns whatever rests where it comes: the block, or the idle cube, unless
  // that part wears ash, which it spends (as every part resting on lava does at the end of a move).
  {
    const now: State = { ...state, bridges, ...lodged };
    const late = pours.length ? { pours } : {};
    burned = burns(view, now, block, ash);
    // A cube popped out into lava with no ash burns there, in the split move (2026-12-18): the split
    // still shows, with the other cube left on the splitter.
    if (burned.length && split) return { ...fell(bridges), state: { ...fell(bridges).state, other: waiting }, pressed, ...late, split };
    if (burned.length) return { ...fell(bridges), pressed, ...late };
    const spent = spendAsh(view, state, now, block, ash, waiting, waitingAsh);
    if (!spent) {
      burned = [{ ...waiting! }];
      return { ...fell(bridges), pressed, ...late, dropped: { ...waiting! } };
    }
    ash = spent.ash;
    waitingAsh = spent.idleAsh;
    spentAsh = spent.spent;
  }
  const pair: { other?: { x: number; y: number }; otherPaint?: Paint; otherAsh?: number } = waiting ? { other: waiting, ...(waitingPaint ? { otherPaint: waitingPaint } : {}), ...idleAshed(waitingAsh) } : {};

  // The bomb: a bridge a press took from under it drops it (a fuse pressed sets it off afterwards, in `fuse`).
  let bombSank: { x: number; y: number } | undefined;
  if (bomb && !isSolid(view, bomb.x, bomb.y, bridges, state.hedges ?? 0)) {
    bombSank = { x: bomb.x, y: bomb.y };
    bomb = undefined;
  }

  // The goal takes a standing block of its shape: normal unless the goal is marked (group = length).
  const goalShape = (x: number, y: number) => (groupAt(view, x, y) > 0 ? groupAt(view, x, y) : 2);
  const won =
    !pair.other &&
    block.o === 'S' &&
    tileAt(view, block.x, block.y) === Tile.Goal &&
    blockLength(block) === goalShape(block.x, block.y);
  return {
    state: { block, bridges, layer, ...hedges, ...pair, ...painted(paint), ...ashed(ash), ...(stones ? { stones } : {}), ...lodged, ...mine() },
    outcome: won ? 'win' : 'ok',
    rolled,
    motions,
    toggled: state.bridges ^ bridges,
    pressed,
    ...(reshaped ? { reshaped } : {}),
    ...(spentAsh.length ? { spent: spentAsh } : {}),
    ...(ashSwitch ? { ashed: ashSwitch } : {}),
    ...(gemmed.length ? { gemmed } : {}),
    ...(held.length ? { held } : {}),
    ...(locked.length ? { locked } : {}),
    ...(corked ? { corked } : {}),
    ...(split ? { split } : {}),
    ...(splitRide?.length ? { splitRide } : {}),
    ...(idleRide ? { idleRide } : {}),
    ...(idleGates.length ? { idleGates } : {}),
    ...(coated.length ? { painted: coated } : {}),
    ...(washed.length ? { washed } : {}),
    ...(sank.length ? { sank } : {}),
    ...(pours.length ? { pours } : {}),
    ...(bombSank ? { bombSank } : {}),
  };
}

/**
 * A nudge (the stone lab, 2026-11-27): a standing block beside a stone, rolling toward it, tips against
 * it and back. The stone slides one tile and the block stays where it stood; it costs a move. Anything
 * else rolling onto a stone bumps: a lying block, or a standing one whose far half would land on it. The
 * stone won't go onto the goal or into anything standing (a raised wall, another stone, the idle cube);
 * into a gap or off the board it falls and is lost. Where it stops it presses a soft or heavy switch.
 */
function nudge(level: Level, view: Level, state: State, dir: Dir, at: { x: number; y: number }): StepResult {
  const { dx, dy } = DIR_DELTA[dir];
  const b = state.block;
  const [tx, ty] = [at.x + dx, at.y + dy];
  const bump: StepResult = { state, outcome: 'bump', rolled: b, motions: [], toggled: 0, pressed: [], bumped: { x: at.x, y: at.y } };
  if (b.o !== 'S' || b.x + dx !== at.x || b.y + dy !== at.y) return bump;
  if (standsUp(view, tx, ty, state) || tileAt(view, tx, ty) === Tile.Goal) return bump;
  // A sluice's posts stop a stone as they stop the block (frozen with the water rules, 2026-11-27, the
  // user's pick): a nudge into one across its flow bumps.
  if (acrossPosts(view, tx, ty, dir)) return bump;
  if (archPier(view, tx, ty, dir) && tileAt(view, at.x, at.y) !== Tile.Arch) return bump;
  const hedges = state.hedges ?? 0;
  const w = view.width;
  const others = (state.stones ?? []).filter((i) => i !== at.y * w + at.x);
  // A stone nudged into a current or a lava stream rides it (Tide Lab, Lava Lab): see `rideStone`.
  const without: State = { ...state, stones: others };
  // Onto a portal ring it goes through and rests on the other, unless something stands there (the block too).
  const exit = otherRing(view, tx, ty);
  const out = exit && !standsUp(view, exit.x, exit.y, without) && !(b.x === exit.x && b.y === exit.y) ? exit : null;
  const went: CarriedStone = out ? { path: [out], lost: false, lodged: false } : rideStone(view, without, b, { x: tx, y: ty });
  const { lost } = went;
  const end = went.path[went.path.length - 1];
  const endCell = end.y * w + end.x;
  const ride = carryAt(view, without, tx, ty) !== null ? went.path : [];
  const moved = [...others];
  if (!lost && !went.lodged) moved.push(endCell);
  moved.sort((p, q) => p - q);
  let bridges = state.bridges;
  const pressed: { x: number; y: number }[] = [];
  const t = tileAt(view, end.x, end.y);
  if (!lost && !went.lodged && (t === Tile.SoftSwitch || t === Tile.HeavySwitch)) {
    bridges ^= 1 << groupAt(view, end.x, end.y);
    pressed.push(end);
  }
  let { stones, sank } = settleStones(view, moved, bridges, hedges);
  let lodged = went.lodged ? [...(state.lodged ?? []), endCell].sort((p, q) => p - q) : state.lodged;
  const layer = state.layer ?? 0;
  const pours: Pour[] = [];
  for (let i = 0; i < MAX_POURS; i++) {
    const holding = applyHolds(level, layer, b, state.other, bridges, restingCells(level, stones, state.bomb));
    const poured = pourRound(view, state, b, state.other, { bridges: holding, stones, ...(lodged ? { lodged } : {}) });
    if (holding === bridges && !poured) break;
    bridges = holding;
    if (poured) {
      pours.push(poured.pour);
      pressed.push(...poured.pour.pressed);
      ({ bridges, stones, lodged } = poured.next);
    }
    const after = settleStones(view, stones, bridges, hedges);
    stones = after.stones;
    sank = [...sank, ...after.sank];
  }
  const next: State = { ...state, bridges, stones: stones ?? [], ...(lodged ? { lodged } : {}) };
  const result: StepResult = {
    state: next,
    outcome: 'ok',
    rolled: b,
    motions: [],
    toggled: state.bridges ^ bridges,
    pressed,
    nudged: { from: { x: at.x, y: at.y }, to: end, lost, ...(ride.length ? { ride } : {}), ...(went.lodged ? { lodged: true } : {}), ...(out ? { through: { x: tx, y: ty } } : {}) },
    ...(sank.length ? { sank } : {}),
    ...(pours.length ? { pours } : {}),
  };
  // The stone's press can pull the bridge from under the block or the idle cube.
  if (!supported(view, b, bridges, hedges)) return { ...result, outcome: 'fall' };
  if (state.other && !isSolid(view, state.other.x, state.other.y, bridges, hedges)) return { ...result, outcome: 'fall', dropped: { ...state.other } };
  // Lava the stone's press lets back burns the block or the idle cube resting on its bed, as after a roll
  // (frozen 2026-12-06; found 2026-12-09, when a block standing on the bed sent a stone onto the switch and lived).
  const burned = burns(view, next, b, state.ash);
  if (burned.length) return { ...result, outcome: 'fall', burned };
  // The block stood its ground on whatever it rests on: lava there costs a move of ash, as at any move's end.
  const spent = spendAsh(view, state, next, b, state.ash, state.other, state.otherAsh);
  if (!spent) return { ...result, outcome: 'fall', burned: [{ ...state.other! }], dropped: { ...state.other! } };
  if (spent.spent.length) {
    const { ash: _a, otherAsh: _o, ...rest } = result.state;
    result.state = { ...rest, ...ashed(spent.ash), ...idleAshed(spent.idleAsh) };
    result.spent = spent.spent;
  }
  // Nudged from the water (the user took Claude's pick, 2026-11-29, with `cay-13`'s pitch): once the
  // stone is out of the way the current carries the block on, in the same move, like anything else
  // resting wholly on flowing water.
  if (rideDir(view, next, b)) {
    const on = land(level, next, dir, b, state.paint);
    const lost = [...(result.sank ?? []), ...(on.sank ?? [])];
    return { ...on, rolled: b, toggled: state.bridges ^ on.state.bridges, pressed: [...pressed, ...on.pressed], nudged: result.nudged, ...(lost.length ? { sank: lost } : {}) };
  }
  return result;
}

/**
 * The bomb kicked (the mine, 2026-12-19; kept in the second grilling): the standing block nudges it like a
 * stone, one tile, staying where it stood. It won't go onto the goal, onto a fuse switch or into anything
 * standing; over an edge or into a gap it's lost, and a fresh one drops in at the start. Where it stops it
 * presses a soft switch, as a cube does, and it holds a held switch while it rests there.
 */
function nudgeBomb(level: Level, view: Level, state: State, dir: Dir, at: { x: number; y: number }): StepResult {
  const { dx, dy } = DIR_DELTA[dir];
  const b = state.block;
  const [tx, ty] = [at.x + dx, at.y + dy];
  const bump: StepResult = { state, outcome: 'bump', rolled: b, motions: [], toggled: 0, pressed: [], bumped: { x: at.x, y: at.y } };
  if (b.o !== 'S' || b.x + dx !== at.x || b.y + dy !== at.y) return bump;
  if (tileAt(view, tx, ty) === Tile.Slinger) return fling(level, view, state, at, { x: tx, y: ty }) ?? bump;
  if (standsUp(view, tx, ty, state) || tileAt(view, tx, ty) === Tile.Goal || tileAt(view, tx, ty) === Tile.Fuse || tileAt(view, tx, ty) === Tile.Dispenser) return bump;
  const from = { x: at.x, y: at.y };
  const to = { x: tx, y: ty };
  const lost = !isSolid(view, tx, ty, state.bridges, state.hedges ?? 0);
  const moved = lost ? undefined : { ...state.bomb!, ...to };
  const pressed: { x: number; y: number }[] = [];
  let bridges = state.bridges;
  if (moved && tileAt(view, tx, ty) === Tile.SoftSwitch) {
    bridges ^= 1 << groupAt(view, tx, ty);
    pressed.push(to);
  }
  return settleBomb(level, view, state, { rolled: b, motions: [], pressed, bombNudged: { from, to, lost } }, bridges, moved);
}

/**
 * The slinger (World 10 phase 2, settled in the second grilling 2026-12-19): a bomb kicked into it is flung
 * its way at once, from whichever side it came in. It flies over gaps, lowered walls and stones. Rubble in
 * its line stops it with a 3×1 blast there (three wide across the flight, one deep: the user, 2026-12-19,
 * over the grilling's 3×2), which opens rubble only. The block in its line stops it on the tile before, where it blasts as a fuse's bomb does: the
 * four sides, so the block is thrown on along the flight. Anything else standing (a raised wall, low stone)
 * it hits and blows up on, over the tile before, floor or not (the user, 2026-12-20: "it makes more sense
 * instead of the crate somehow hitting a retractable wall and not exploding"): a blast as a fuse's, which
 * leaves what it hit standing, and shatters a stone under it too. Off the map it's lost. Nothing parks.
 * Undefined (a bump) when something stands right in front of the slinger.
 */
function fling(level: Level, view: Level, state: State, from: { x: number; y: number }, sling: { x: number; y: number }): StepResult | undefined {
  const nudged = { from: { x: from.x, y: from.y }, to: { ...sling }, lost: false };
  // The bomb has left its old cell: nothing of it stands in its own way.
  const { bomb: _b, ...flying } = state;
  const f = flingPath(view, flying, sling);
  if (!f) return undefined;
  const { dx, dy } = DIR_DELTA[f.dir];
  const part = { rolled: state.block, motions: [] as Motion[], pressed: [] as { x: number; y: number }[], bombNudged: nudged, fling: f };
  if (f.end === 'lost') return settleBomb(level, view, flying, part, state.bridges, undefined);
  if (f.end === 'block') {
    // It blasts where it stops, beside the block: `blast` opens, shatters and throws.
    return blast(level, view, { ...part, state: { ...flying, bomb: { ...f.to } }, outcome: 'ok', toggled: 0 });
  }
  if (f.end === 'wall') {
    // It blows up on what it hit, over the tile before: a stone it flew onto shatters with it.
    const i = f.to.y * level.width + f.to.x;
    const under = flying.stones?.includes(i);
    const stones = under ? flying.stones!.filter((s) => s !== i) : flying.stones;
    const r = blast(level, view, { ...part, state: { ...flying, ...(stones ? { stones } : {}), bomb: { ...f.to } }, outcome: 'ok', toggled: 0 });
    return under && r.blast ? { ...r, blast: { ...r.blast, shattered: [{ ...f.to }, ...r.blast.shattered] } } : r;
  }
  if (f.end === 'rubble') {
    const out: Blast = { ...f.to, opened: [], shattered: [], after: 0, tunnel: f.dir };
    let opened = state.opened ?? 0;
    // Across the flight: the rubble it hit and the tiles either side.
    for (const side of [-1, 0, 1]) {
      const [cx, cy] = [f.to.x + dy * side, f.to.y + dx * side];
      if (!crackStands(view, { ...state, opened }, cx, cy)) continue;
      opened |= 1 << groupAt(view, cx, cy);
      out.opened.push({ x: cx, y: cy });
    }
    return { ...settleBomb(level, view, { ...flying, opened }, part, state.bridges, undefined), blast: out };
  }
  return undefined;
}

/**
 * Where a bomb flung by the slinger at `sling` goes on this board (the state without the bomb): over gaps,
 * lowered walls and stones; it ends at rubble (`to` the rubble), beside the block (`to` the tile before it),
 * or off the map (`to`
 * the first tile past the edge); against anything else standing it ends `wall`, `to` the tile before, where
 * it blows up. Undefined when something stands right in front of the slinger. For the
 * rules and for the line the board draws from each slinger.
 */
export function flingPath(view: Level, state: State, sling: { x: number; y: number }): Fling | undefined {
  const dir = DIRS[groupAt(view, sling.x, sling.y)];
  const { dx, dy } = DIR_DELTA[dir];
  const cells = blockCells(state.block);
  const from = { ...sling };
  let [x, y] = [sling.x, sling.y];
  for (;;) {
    const [nx, ny] = [x + dx, y + dy];
    if (nx < 0 || ny < 0 || nx >= view.width || ny >= view.height) return { from, to: { x: nx, y: ny }, dir, end: 'lost' };
    if (cells.some(([cx, cy]) => cx === nx && cy === ny)) return { from, to: { x, y }, dir, end: 'block' };
    if (crackStands(view, state, nx, ny)) return { from, to: { x: nx, y: ny }, dir, end: 'rubble' };
    if (standsUp(view, nx, ny, state) && !stoneAt(view, state, nx, ny)) break;
    [x, y] = [nx, ny];
  }
  if (x === sling.x && y === sling.y) return undefined;
  return { from, to: { x, y }, dir, end: 'wall' };
}

/**
 * After the bomb moves (or blasts): held switches follow what rests on them, a bridge they take away drops the
 * stones and the bomb on it, and the block falls if its floor went.
 */
function settleBomb(level: Level, view: Level, state: State, part: Partial<StepResult> & { rolled: Block; motions: Motion[]; pressed: { x: number; y: number }[] }, pressedBridges: number, bomb: State['bomb']): StepResult {
  const hedges = state.hedges ?? 0;
  const layer = state.layer ?? 0;
  const bridges = applyHolds(level, layer, state.block, state.other, pressedBridges, restingCells(level, state.stones, bomb));
  const { stones, sank } = settleStones(view, state.stones, bridges, hedges);
  let bombSank: { x: number; y: number } | undefined;
  let left = bomb;
  if (left && !isSolid(view, left.x, left.y, bridges, hedges)) {
    bombSank = { x: left.x, y: left.y };
    left = undefined;
  }
  const { bomb: _b, ...rest } = state;
  const after: State = { ...rest, bridges, ...(stones ? { stones } : {}) };
  const next: State = { ...after, ...(left ? { bomb: left } : {}) };
  const result: StepResult = {
    ...part,
    state: next,
    outcome: 'ok',
    toggled: state.bridges ^ bridges,
    ...(sank.length ? { sank } : {}),
    ...(bombSank ? { bombSank } : {}),
  };
  if (!supported(view, state.block, bridges, hedges)) return { ...result, outcome: 'fall' };
  if (state.other && !isSolid(view, state.other.x, state.other.y, bridges, hedges)) return { ...result, outcome: 'fall', dropped: { ...state.other } };
  return result;
}

/**
 * The blast (the mine, settled 2026-12-19): it reaches the four tiles beside the bomb, opens the cracked walls
 * there for good, shatters the stones, and throws the block if any part of it is there: away from the bomb,
 * by a launch pad's flight (the user's idea; a landing over nothing is a fall, as with a pad). The bomb is
 * gone, its tile still floor (the crater is only for show), and a fresh one drops in at the start.
 */
function blast(level: Level, view: Level, r: StepResult): StepResult {
  const state = r.state;
  const at = { x: state.bomb!.x, y: state.bomb!.y };
  const w = level.width;
  let opened = state.opened ?? 0;
  let stones = state.stones;
  const out: Blast = { ...at, opened: [], shattered: [], after: r.motions.length };
  const cells = blockCells(state.block);
  DIRS.forEach((d) => {
    const { dx, dy } = DIR_DELTA[d];
    const [x, y] = [at.x + dx, at.y + dy];
    if (crackStands(view, state, x, y)) {
      opened |= 1 << groupAt(view, x, y);
      out.opened.push({ x, y });
    }
    if (stones?.includes(y * w + x)) {
      stones = stones.filter((i) => i !== y * w + x);
      out.shattered.push({ x, y });
    }
    if (cells.some(([cx, cy]) => cx === x && cy === y)) out.launch = d;
  });
  const { bomb: _b, opened: _o, ...rest } = state;
  const cleared: State = { ...rest, ...(stones ? { stones } : {}), ...(opened ? { opened } : {}) };
  const before = r.toggled ^ state.bridges;
  if (out.launch) {
    // The throw starts where the move left the block, after its own roll and anything that carried it.
    // Leaving a held switch behind as it flies is the landing's business: `land` settles every hold.
    const { to, hit, crashed, paint } = landing(view, cleared, state.block, out.launch, state.paint);
    const fly: Motion = { kind: 'fly', dir: out.launch, from: state.block, to, ...(hit ? { wall: hit } : {}) };
    if (crashed) return { ...r, state: { ...cleared, block: to }, outcome: 'fall', motions: [...r.motions, fly], blast: out };
    const flown = land(level, cleared, out.launch, to, paint);
    const sank = [...(r.sank ?? []), ...(flown.sank ?? [])];
    return {
      ...r,
      ...flown,
      rolled: r.rolled,
      motions: [...r.motions, fly, ...flown.motions],
      pressed: [...r.pressed, ...flown.pressed],
      toggled: before ^ flown.state.bridges,
      blast: out,
      ...(sank.length ? { sank } : {}),
    };
  }
  const settled = settleBomb(level, view, cleared, { rolled: r.rolled, motions: r.motions, pressed: r.pressed }, cleared.bridges, undefined);
  const sank = [...(r.sank ?? []), ...(settled.sank ?? [])];
  return { ...r, ...settled, toggled: before ^ settled.state.bridges, blast: out, ...(sank.length ? { sank } : {}) };
}

/** Swap which cube the arrows move. A free action: it never counts as a move. Unchanged if whole. */
export function swap(state: State): State {
  if (!state.other) return state;
  const { paint: _p, otherPaint: _o, ash: _a, otherAsh: _oa, ...rest } = state;
  const [mine, theirs] = [state.paint?.[0] ?? 0, state.otherPaint ?? 0];
  return {
    ...rest,
    block: { x: state.other.x, y: state.other.y, o: 'S', n: 1 },
    other: { x: state.block.x, y: state.block.y },
    ...painted([theirs, theirs]),
    ...(mine ? { otherPaint: mine } : {}),
    ...ashed(state.otherAsh),
    ...idleAshed(state.ash),
  };
}

/**
 * Every move from a state, for the solver and the design tools: each roll, and after a split each
 * roll of the idle cube too, behind a swap (a free swap only matters before a roll).
 */
export function successors(level: Level, state: State): { steps: Move[]; result: StepResult }[] {
  const out = DIRS.map((d) => ({ steps: [d] as Move[], result: step(level, state, d) }));
  if (state.other) {
    const swapped = swap(state);
    for (const d of DIRS) out.push({ steps: ['swap', d], result: step(level, swapped, d) });
  }
  return out;
}

/** Apply one move: a roll, or a free swap (outcome 'ok', nothing moves). */
export function play(level: Level, state: State, move: Move): StepResult {
  if (move !== 'swap') return step(level, state, move);
  const s = swap(state);
  return { state: s, outcome: 'ok', rolled: s.block, motions: [], toggled: 0, pressed: [] };
}

export function findGoal(level: Level): { x: number; y: number; layer: number } | null {
  for (const layer of level.ceiling ? [0, 1] : [0]) {
    const i = layerView(level, layer).tiles.indexOf(Tile.Goal);
    if (i >= 0) return { x: i % level.width, y: Math.floor(i / level.width), layer };
  }
  return null;
}
