export enum Tile {
  Empty = 0,
  Floor = 1,
  Fragile = 2,
  Goal = 3,
  SoftSwitch = 4,
  HeavySwitch = 5,
  Bridge = 6,
  /** A lying block fully on ice slides; a standing block grips. */
  Ice = 7,
  /** Shifts a block that is fully on conveyors one tile along its arrow after each move. */
  Conveyor = 8,
  /** Flings a block standing on it (or lying fully on two that agree) along its arrow. */
  Pad = 9,
  /** Flips gravity for a block standing on it (or lying fully on two): it moves to the other layer. */
  Flip = 10,
  /** Sets the block's shape (group = its length: 1 cube, 2 normal, 3 tall) when it stands on it. */
  ShapeSwitch = 11,
  /** Toggles its bridge group only under a standing tall block. */
  ExtraHeavy = 12,
  /** A bridge that is out while its group's bit is off, the opposite of a Bridge. */
  BridgeReversed = 13,
  /** A wall that starts raised; each press of its group's switch lowers or raises it. Lowered, it is floor. */
  WallUp = 14,
  /** The same wall, starting lowered. */
  WallDown = 15,
  /** Holds until a standing block rolls into it, then topples that way for good. Group = its index in `Level.hedgeCells`. */
  Hedge = 16,
  /**
   * A flip tile that starts locked: it won't fire until a press of its group's switch opens it. A
   * `Flip` with a group (0-3) starts open and locks on a press; one with no group (-1) never changes.
   */
  FlipLocked = 17,
  /** A glass tube (group 0 east-west, 1 north-south): only the cube rides it, entering and leaving through its open ends. */
  Door = 18,
  /**
   * A normal block standing on it splits into two cubes: one stays here, the other appears on the
   * side the splitter marks (group = index into DIRS), unless that side is a gap or a raised wall.
   */
  Splitter = 19,
  /** A tray of wet paint (group = its primary color, 1-3): it coats the part of the block resting on it. */
  Tray = 20,
  /** A gate in a paint color (group = the color, 1-6): only a part of the block in that color passes onto it. */
  Gate = 21,
  /** Water: it strips the paint from the part of the block resting on it. */
  Wash = 22,
  /**
   * A held switch (the Chasm): its group's walls, bridges and rings stay switched only while
   * anything rests on it (a cube, either half of a lying block, a standing block, the idle cube).
   */
  HoldSwitch = 23,
  /** Floor that can't be seen until its light color is lit (group = the light color, 0-3). The rules treat it as floor. */
  Dark = 24,
  /**
   * A light switch (group = color + 4 × timer): a timed one lights its color's dark tiles for that
   * many moves after a press, a held one (timer 0) while anything rests on it. Floor to the rules.
   */
  Lamp = 25,
  /**
   * A water current (Tide Lab): group = the way it flows (index into DIRS), or 4 for an eddy, the one
   * water tile anything can rest on. Whatever comes to rest wholly on flowing water rides it within the move.
   */
  Water = 26,
  /**
   * A sluice gate standing in a current (group = wall color + 4 × flow direction), starting raised: raised
   * it stops a ride like a wall, lowered the water flows over it. A press of its color raises or lowers it.
   */
  SluiceUp = 27,
  /** The same sluice, starting lowered. */
  SluiceDown = 28,
  /**
   * A spring: the stone block a current pours out of (group = the way it pours, index into DIRS). Solid,
   * and it stands up like a raised wall that never moves.
   */
  Spring = 29,
  /**
   * A low arch over a current (group = the way it flows, index into DIRS), the user's idea, 2026-11-29:
   * water to the rules, under a roof only a lying block, a cube or a stone fits beneath. A standing block
   * is held against it like a raised wall, and never stands on it.
   */
  Arch = 30,
  /**
   * Lava (Lava Lab, 2026-12-04): any part of the block touching it burns, which counts as a fall. Group =
   * the way it flows + 5 × its source's setting (`lavaOf`), or 4 for a still pool. A stream carries stones,
   * and a stone cools into floor where the lava stops it. While its source is cut the bed is dry, safe floor.
   */
  Lava = 31,
  /**
   * A lava source (group as for lava: the way it pours + 5 × its setting): the solid vent a stream pours
   * out of. A press of its color cuts the whole stream or lets it run again.
   */
  Vent = 32,
  /**
   * An ash switch (Lava Lab, the user's second version, 2026-12-10): a heavy switch. The block standing on
   * it (normal or tall, never a cube) is coated in ash, its counter refilled to the level's `ash`; see
   * `State.ash`.
   */
  Ash = 33,
  /**
   * A fuse switch (World 10, the mine, reworked 2026-12-19): a press. The move that brings any part of the
   * block, the idle cube or a stone onto it sets off the bomb. The bomb is never kicked onto one.
   */
  Fuse = 34,
  /** A cracked wall (group = its index in `Level.cracks`): stands like a raised wall until a blast beside it opens it for good. */
  Cracked = 35,
  /**
   * A slinger (World 10 phase 2, 2026-12-19; group = the direction it flings, an index into DIRS): a catapult
   * arm on a frame. Solid to the block and stones; a bomb kicked into it is flung its way at once, over gaps,
   * lowered walls and stones, until rubble (a 3×1 blast), the block (a blast that throws it on), anything
   * standing (it stops on the tile before) or the map's edge (lost).
   */
  Slinger = 36,
  /**
   * A mine (World 10, the minefield, settled 2026-12-20; group = its index in `Level.mines`): a crate buried in
   * the floor, its lid showing. Anything coming onto it sets it off: its cross (it and the four tiles beside it)
   * blows out for good where it's plain floor, and it blasts as the crate does. Blasts chain through mines.
   */
  Mine = 37,
  /**
   * A dispense button (the user, 2026-12-20: "what happened to the idea of hitting a button to dispense the
   * bomb"): a press. Anything coming onto it with no crate on the board raises a fresh one out of the hatch at
   * the crate's start, if nothing rests there. Crates come back only this way.
   */
  Dispenser = 38,
  /**
   * A charge (World 10, settled 2026-12-20; group = its index in `Level.charges`): a bomb buried in an island,
   * its lid showing. A fuse pressed on its island sets it off, and so does any blast that reaches it. It blasts
   * as the crate does, then its whole island drops: every tile joined to it edge to edge, up to the gaps.
   */
  Charge = 39,
  /**
   * The crystal world (World 11, settled 2026-12-21; DESIGN.md *World 11: the crystal world*): an emitter, a
   * crystal pillar that shines a beam its way (group = an index into DIRS + 4 × (color + 1)). Color -1 always shines;
   * one of a switch color starts dark and shines while its color is switched (2026-12-23). Solid, like a spring.
   */
  Emitter = 40,
  /** A receiver (group = its switch color): its color stays switched while a beam reaches it, like a held switch. Solid. */
  Receiver = 41,
  /**
   * A mirror (group = slant + 2 × (color + 1): slant 0 is `/`, 1 is `\`; color -1 is a fixed one): it bends a beam
   * a quarter turn. One of a switch color takes the other slant while its color is switched. Solid.
   */
  Mirror = 42,
  /**
   * A prism (group = the way it points + 4 × (color + 1), color -1 for a fixed one): a beam into its back splits out
   * both sides; beams into both sides merge out its point as one strong beam. Its color turns it a quarter turn
   * clockwise while switched. Solid.
   */
  Prism = 43,
  /** A crystal wall: stands like a raised wall to the block and to beams, until a strong beam melts it to floor for good (`State.melted`). */
  CrystalWall = 44,
  /**
   * A light pane (World 11, 2026-12-24): clear crystal over a gap, floor only while a beam passes over it. A standing
   * block stops the beam, so it stands on its own pane while the ones beyond it go out (`paned`).
   */
  Pane = 45,
  /**
   * A crystal tile (World 11, 2026-12-24): works like a soft switch, on the block itself. Resting any part on it turns
   * the block to clear crystal, and back the next time (`State.gem`). Standing in a beam, a crystal block is a prism.
   */
  Gem = 46,
  /**
   * A turn button (Turntable Lab, 2026-12-25; group = its plate's index in `Level.plates`): a press. Anything coming
   * onto it turns its plate a quarter turn, with everything on it. It may stand on the plate or off it.
   */
  Crank = 47,
  /**
   * A portal ring (Portal Lab, 2026-12-25; group = its pair, 0 or 1): a block coming to rest standing on one comes out
   * standing on the other of its pair, and a stone nudged onto one comes out there too. With anything standing on the
   * other ring the way is shut, and this one is floor.
   */
  Portal = 48,
  /**
   * A seedling (Seedling Lab, 2026-12-25; group = its index in `Level.hedgeCells`, shared with the hedges): floor
   * until the block has rested any part on it and then left it, when a hedge grows there for good (`hedgeUp`). The
   * hedge topples like any other, once, and leaves plain floor.
   */
  Seedling = 49,
}

/** The most pairs of portal rings a level may have: each has its own color and symbol. */
export const MAX_PORTALS = 2;

/** A turntable: a 3×3 plate round this middle tile, always turning one way as seen from above. */
export interface Plate {
  x: number;
  y: number;
  /** 1 clockwise, -1 counterclockwise. */
  way: 1 | -1;
}
/** The most turntables a level may have: each takes two bits in `State.plates`. */
export const MAX_PLATES = 4;

/**
 * Paint colors: 0 none, the primaries 1 red, 2 blue, 3 yellow, their mixes 4 purple (red + blue),
 * 5 orange (red + yellow), 6 green (blue + yellow), and 7 mud (a coat on a mix), which passes no gate.
 */
export type Paint = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const PAINT_NAMES = ['none', 'red', 'blue', 'yellow', 'purple', 'orange', 'green', 'mud'] as const;
/** A piece buried under a cracked wall (World 10, phase 3): its tile and group once a blast uncovers it. */
export interface Buried {
  tile: Tile.SoftSwitch | Tile.HeavySwitch | Tile.HoldSwitch | Tile.Fuse;
  group: number;
}

/** The most crystal walls a level may have: validation tries the light with every set of them gone, touching ones together. */
export const MAX_CRYSTAL_WALLS = 8;

/** The most cracked walls a level may have: each is a bit in `State.opened`. */
export const MAX_CRACKS = 12;
/** The most mines a level may have: each is a bit in `State.blown`. */
export const MAX_MINES = 24;
/** The most charges a level may have. */
export const MAX_CHARGES = 4;
/** How many moves on lava an ash switch's press gives, when the level doesn't say (`ash:`). At most 7. */
export const ASH_MOVES = 3;

/** Standing upright, lying along the x axis, or lying along the y axis. */
export type Orientation = 'S' | 'X' | 'Y';

export interface Block {
  /** For lying blocks, (x, y) is the cell with the smaller coordinate. */
  x: number;
  y: number;
  o: Orientation;
  /**
   * Length in tiles: 1 is the cube (always standing), 3 the tall block. Absent means the normal
   * block (2), so every level and test written before shapes still compares equal.
   */
  n?: 1 | 3;
}

export interface Level {
  width: number;
  height: number;
  /** Row-major, index = y * width + x. */
  tiles: Tile[];
  /**
   * Group for Bridge and wall tiles, switch target group for switch tiles, index for Hedge tiles,
   * arrow direction (index into DIRS) for Conveyor and Pad tiles, -1 otherwise. A belt that light turns adds
   * 4 × (its switch color + 1): it runs the other way while its color is switched (`beltWay`).
   */
  groups: number[];
  start: { x: number; y: number };
  /** Bitmask of bridge groups that start switched on. */
  bridgesOn: number;
  /** Where each hedge stands, or may grow from a seedling, by its index; absent if there are none. */
  hedgeCells?: { x: number; y: number }[];
  /** The block's shape at the start (its length: 1 cube, 3 tall); absent means normal. */
  startShape?: 1 | 3;
  /** The block's paint at the start, [bottom, top]; absent means unpainted. */
  startPaint?: [Paint, Paint];
  /** Where pushable stones start (each on a floor-like tile); absent if there are none. */
  stones?: { x: number; y: number }[];
  /** Moves on lava an ash switch's press gives (`ash:` in a chapter file); absent means `ASH_MOVES`. */
  ash?: number;
  /** Where the bomb starts (the mine), and where a fresh one drops in after a blast or a loss; absent if none. */
  bomb?: { x: number; y: number };
  /**
   * Where each cracked wall stands, by its index; absent if there are none. `under` is a piece buried under it
   * (World 10, phase 3): a soft, heavy or held switch, or a fuse, that shows once a blast opens the wall.
   */
  cracks?: { x: number; y: number; under?: Buried }[];
  /** Where each mine is buried, by its index; absent if there are none. */
  mines?: { x: number; y: number }[];
  /** Where each charge is buried, by its index; absent if there are none. */
  charges?: { x: number; y: number }[];
  /** The turntables (Turntable Lab), by index; absent if there are none. */
  plates?: Plate[];
  /** The hatch at `bomb` starts empty (`}` in the grid): the first crate needs a dispense button. */
  bombEmpty?: true;
  /** For the design tools only: dispense buttons raise nothing (`analyze`'s one-bomb par). */
  oneBomb?: true;
  /** For the design tools only: light panes ignore the block's shadow, so they're bridges the light works (`lint`). */
  steadyPanes?: true;
  /**
   * Optional second layer directly above the ground, same size and coordinates, walked upside
   * down. Bridge groups are shared between layers; the start is always on the ground.
   */
  ceiling?: { tiles: Tile[]; groups: number[] };
}

export interface State {
  block: Block;
  bridges: number;
  /** 0 on the ground, 1 on the ceiling (gravity flipped). Absent means 0. */
  layer?: number;
  /** Which way each hedge fell: three bits per hedge, 0 still up, otherwise its index in DIRS + 1. A seedling's: 0 not grown, 5 (`GROWN`) up, then the same. Absent means none has changed. */
  hedges?: number;
  /**
   * After a split: the idle cube, standing where it was left. The cube the arrows move is always
   * `block`, so a swap exchanges the two. Absent while the block is whole.
   */
  other?: { x: number; y: number };
  /**
   * The block's paint, per half: a lying block's halves in `blockCells` order, a standing block's as
   * [bottom, top], a cube's as [c, c]. Absent while unpainted.
   */
  paint?: [Paint, Paint];
  /** The idle cube's paint after a split; absent while unpainted. */
  otherPaint?: Paint;
  /**
   * The ash coat (Lava Lab, 2026-12-10): how many more moves the block may end with a part on lava. Each
   * such move costs one; one ending on lava with none left burns. An ash switch refills it. Absent at 0.
   */
  ash?: number;
  /** The idle cube's ash after a split, spent likewise for each move it is left on lava; absent at 0. */
  otherAsh?: number;
  /**
   * Pushable stones still on the board, as cell indices (y × width + x) in ascending order: stones are
   * alike, so the order is fixed. A lost stone is gone from the list. Absent in levels without stones.
   */
  stones?: number[];
  /** Water cells where a carried stone lodged, and lava cells where one cooled: floor now, ascending. Absent until one does. */
  lodged?: number[];
  /**
   * The bomb (the mine, 2026-12-19): where it stands. Absent while a fresh bomb waits for something to leave
   * its start. What rests on the fuse switches isn't stored: it's read from positions (a press is a fuse taken up).
   */
  bomb?: { x: number; y: number };
  /** Cracked walls a blast has opened, a bit per index in `Level.cracks`. Absent until one opens. */
  opened?: number;
  /** Crystal walls a strong beam has melted, a bit per wall in reading order: floor for good (`holed`). Absent until one melts. */
  melted?: number;
  /** The block is clear crystal (`Tile.Gem`): standing, it splits a beam instead of stopping it. Absent while it's solid. */
  gem?: true;
  /**
   * Mines gone off, a bit per index in `Level.mines`: the plain floor in each one's cross is a hole for good
   * (`holed`). Absent until one goes off.
   */
  blown?: number;
  /**
   * The cells of the islands charges dropped (World 10, the charge), ascending: holes for good. A charge is
   * gone once its own cell is here. Absent until one goes off.
   */
  dropped?: number[];
  /** Quarter turns each turntable has made, two bits per index in `Level.plates`. Absent until one turns. */
  plates?: number;
}

export type Dir = 'up' | 'down' | 'left' | 'right';

/** A roll, or a swap of which cube the arrows move (free: it never counts as a move). */
export type Move = Dir | 'swap';

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

/** Grid deltas: "up" is -y (north). */
export const DIR_DELTA: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export type Tier = 'easy' | 'medium';

export const TIERS: readonly Tier[] = ['easy', 'medium'];
