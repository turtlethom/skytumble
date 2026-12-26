import { Buried, DIRS, Dir, Level, MAX_CHARGES, MAX_CRACKS, MAX_MINES, MAX_PLATES, MAX_PORTALS, Tile } from './types';


const CONVEYOR_CHARS: Record<Dir, string> = { up: '^', down: 'v', left: '<', right: '>' };
const PAD_CHARS: Record<Dir, string> = { up: 'U', down: 'D', left: 'L', right: 'R' };
/** Splitters by the side the second cube appears on. */
const SPLITTER_CHARS: Record<Dir, string> = { up: 'A', down: 'V', left: '[', right: ']' };
/** Paint trays by color: red, blue, yellow (index + 1). Every gate is `{`, colored by `gateColors`. */
const TRAY_CHARS = 'ruy';
/** One character per switch color, groups 0-3: a wall starting up, a wall starting down, a reversed bridge. */
const WALLS_UP = 'HIJK';
const WALLS_DOWN = 'hijk';
const BRIDGES_REVERSED = 'abde';
/** Flip rings in a switch color, groups 0-3: starting locked, starting open. */
const RINGS_LOCKED = 'MPQW';
const RINGS_OPEN = 'mpqw';
/** Dark floor by light color 0-3. */
const DARK_CHARS = ",;'\"";
/** Each hedge takes three bits in `State.hedges`, and the solver's key has to stay a safe whole number. */
const MAX_HEDGES = 9;

/**
 * Text level format, one character per cell:
 *   .  empty        #  floor        f  fragile      G  goal
 *   S  start        o  soft switch  x  heavy switch 0-9  bridge (group = digit)
 *   ~  ice          ^ v < >  conveyor pointing that way
 *   U D L R  launch pad flinging up / down / left / right
 *   +  flip tile (gravity)
 *   = |  glass tube running east-west / north-south: only the cube rides it, in and out of its ends
 *   M P Q W  flip tile in the color of group 0 / 1 / 2 / 3, starting locked (a press opens it)
 *   m p q w  the same, starting open (a press locks it)
 *   c t n  shape switch: turns a block standing on it into a cube / tall block / normal block
 *   X  extra-heavy switch (only a standing tall block presses it)
 *   C T  goal marked for a cube / a tall block (G takes the normal block)
 *   H I J K  wall starting raised, in the color of group 0 / 1 / 2 / 3
 *   h i j k  the same, starting lowered
 *   a b d e  bridge in group 0 / 1 / 2 / 3 that is out when a digit bridge of its group is in
 *   &  toppling hedge
 *   r u y  paint tray, red / blue / yellow: coats the part of the block resting on it (coats mix)
 *   {  gate: only a part in its color passes onto it (colors from `gateColors`, in reading order)
 *   s  wash: strips the paint from the part of the block resting on it
 *   [ ] A V  splitter: a normal block standing on it splits into two cubes, the second to the
 *            west / east / north / south
 *   O  held switch: its group's walls, bridges and rings stay switched while anything rests on it
 *   \  a held switch with a stone already resting on it (in the `switches` order like `O`)
 *   B  a pushable stone on floor: a standing block beside it nudges it one tile
 *   Y  spring: the stone block a current pours out of, beside the current's first tile; solid like a wall
 *   _  water: its flow from `flows` in reading order (`>` `v` `<` `^`, `o` an eddy, or an arrow and a
 *      wall letter like `>H` for a sluice gate of that wall's color and starting state)
 *   z  still lava: burns the block; a stone that reaches it cools into floor there
 *   $  a lava stream: its flow from `flows` in reading order, as for water (never an eddy)
 *   E  lava source, solid, beside its stream's first tile. It has an entry in `flows` too: `@` always
 *      pours, `@H` starts pouring and `@h` starts cut, both worked by that wall letter's color
 *   , ; ' "  dark floor in light color 0 / 1 / 2 / 3: unseen until lit, floor to the rules
 *   *  light switch: color and timer from `lamps` in reading order (`6` lights color 0 for six
 *      moves after a press, `held/1` lights color 1 while anything rests on it)
 *   N  the bomb's start, on floor (the mine): a hatch with a crate in it, kicked like a stone, set off by a
 *      fuse switch pressed; `}` the hatch starting empty
 *   )  dispense button: a press; with no crate on the board, a fresh one rises out of the hatch
 *   (  a mine (the minefield): anything coming onto it sets it off; the plain floor in its cross blows out
 *      for good, it opens cracked walls and shatters stones beside it, and its blast sets off mines it reaches
 *   /  a charge: a fuse pressed on its island, or a blast reaching it, sets it off; it blasts as the crate
 *      does, then its whole island (every tile joined to it, up to the gaps) drops for good
 *   F  fuse switch: a press; the block or a stone coming to rest on it sets off the bomb
 *   Z  cracked wall: stands until a blast beside it opens it; a `buried:` line (`buryLevel`) puts a piece under it
 *   l  slinger: flings a bomb kicked into it the way its entry in `flows` points (`>` `v` `<` `^`, in
 *      reading order with any water and lava)
 * A line of dashes (`---`) ends the ground and starts the ceiling layer: the same grid seen from
 * above, cell for cell directly over the ground (not mirrored). The start is on the ground.
 * Switches target group 0 unless `switchGroups` lists groups in reading order (ground, then ceiling).
 */
export function parseLevel(rows: string[], switchGroups: number[] = [], bridgesOn = 0, startShape = 2, gateColors: number[] = [], lamps: Lamp[] = [], flows: Flow[] = []): Level {
  const split = rows.findIndex((r) => /^-{3,}\s*$/.test(r));
  const groundRows = split < 0 ? rows : rows.slice(0, split);
  const ceilingRows = split < 0 ? null : rows.slice(split + 1);
  // The level is as tall as its taller layer; missing rows are empty.
  const height = Math.max(groundRows.length, ceilingRows?.length ?? 0);
  const width = Math.max(...[...groundRows, ...(ceilingRows ?? [])].map((r) => r.length));
  let start = { x: -1, y: -1 };
  let switchIndex = 0;
  let gateIndex = 0;
  let lampIndex = 0;
  let flowIndex = 0;
  const hedgeCells: { x: number; y: number }[] = [];
  const stones: { x: number; y: number }[] = [];
  const cracks: { x: number; y: number }[] = [];
  const mines: { x: number; y: number }[] = [];
  const charges: { x: number; y: number }[] = [];
  let bomb: { x: number; y: number } | undefined;
  let bombEmpty = false;

  const grid = (lines: string[], ground: boolean) => {
    const tiles: Tile[] = [];
    const groups: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const c = lines[y]?.[x] ?? '.';
        let tile = Tile.Empty;
        let group = -1;
        if (c === '#') tile = Tile.Floor;
        else if (c === 'f') tile = Tile.Fragile;
        else if (c === 'G') tile = Tile.Goal;
        else if (c === 'C' || c === 'T') {
          tile = Tile.Goal;
          group = SHAPE_GOALS[c];
        } else if (c in SHAPE_SWITCHES) {
          tile = Tile.ShapeSwitch;
          group = SHAPE_SWITCHES[c];
        }
        else if (c === 'B') {
          if (!ground) throw new Error(`Stones go on the ground, not the ceiling (${x},${y})`);
          tile = Tile.Floor;
          stones.push({ x, y });
        }
        else if (c === 'N' || c === '}') {
          if (!ground) throw new Error(`The bomb goes on the ground, not the ceiling (${x},${y})`);
          if (bomb) throw new Error(`a second bomb at ${x},${y}: a level has one`);
          tile = Tile.Floor;
          bomb = { x, y };
          if (c === '}') bombEmpty = true;
        } else if (c === ')') {
          tile = Tile.Dispenser;
        } else if (c === 'F') {
          tile = Tile.Fuse;
        } else if (c === 'l') {
          const f = flows[flowIndex++];
          if (!f || f.vent || f.sluice || f.arch || f.rest || f.dir > 3) throw new Error(`the slinger at ${x},${y} needs an arrow in the flow line (reading order)`);
          tile = Tile.Slinger;
          group = f.dir;
        } else if (c === '(') {
          if (!ground) throw new Error(`Mines go in the ground, not the ceiling (${x},${y})`);
          if (mines.length === MAX_MINES) throw new Error(`More than ${MAX_MINES} mines`);
          tile = Tile.Mine;
          group = mines.length;
          mines.push({ x, y });
        } else if (c === '/') {
          if (!ground) throw new Error(`Charges go in the ground, not the ceiling (${x},${y})`);
          if (charges.length === MAX_CHARGES) throw new Error(`More than ${MAX_CHARGES} charges`);
          tile = Tile.Charge;
          group = charges.length;
          charges.push({ x, y });
        } else if (c === '`') {
          // A crystal piece (World 11): what it is comes from the `light:` line (`lightLevel`); a crystal wall without one.
          if (!ground) throw new Error(`Crystal pieces go on the ground, not the ceiling (${x},${y})`);
          tile = Tile.CrystalWall;
        } else if (c === 'Z') {
          if (cracks.length === MAX_CRACKS) throw new Error(`More than ${MAX_CRACKS} cracked walls`);
          tile = Tile.Cracked;
          group = cracks.length;
          cracks.push({ x, y });
        }
        else if (c === 'Y') {
          // Which way it pours is worked out once every flow is known, below.
          tile = Tile.Spring;
        }
        else if (c === '_') {
          const f = flows[flowIndex] ?? (flows[flows.length - 1]?.rest ? flows[flows.length - 1] : undefined);
          if (!f?.rest) flowIndex++;
          if (!f) throw new Error(`the water at ${x},${y} has no flow: add one to the flow line (reading order)`);
          if (f.vent) throw new Error(`the flow line gives the water at ${x},${y} a lava source's entry`);
          if (f.sluice) {
            tile = f.sluice.up ? Tile.SluiceUp : Tile.SluiceDown;
            group = f.sluice.color + 4 * f.dir;
          } else if (f.arch) {
            tile = Tile.Arch;
            group = f.dir;
          } else {
            tile = Tile.Water;
            group = f.dir;
          }
        }
        else if (c === 'z') {
          tile = Tile.Lava;
          group = 4;
        } else if (c === '$' || c === 'E') {
          const last = flows[flows.length - 1];
          const f = flows[flowIndex] ?? (last?.rest ? last : undefined);
          if (!f) throw new Error(`the lava ${c === 'E' ? 'source' : 'stream'} at ${x},${y} has no entry in the flow line (reading order)`);
          if (c === 'E') {
            // `>*` fills the rest with that flow; a source past it always pours.
            if (!f.vent && !f.rest) throw new Error(`the lava source at ${x},${y} needs an entry like @, @H or @h in the flow line`);
            tile = Tile.Vent;
            group = 5 * (f.vent?.setting ?? 0);
          } else {
            if (f.vent || f.sluice || f.arch || f.dir > 3) throw new Error(`the lava stream at ${x},${y} needs an arrow in the flow line (still lava is z)`);
            tile = Tile.Lava;
            group = f.dir;
          }
          if (!f.rest) flowIndex++;
        }
        else if (c === '+') tile = Tile.Flip;
        else if (c === '=' || c === '|') {
          tile = Tile.Door;
          group = c === '=' ? 0 : 1;
        }
        else if (c === 'S') {
          if (!ground) throw new Error(`The start must be on the ground, not the ceiling (${x},${y})`);
          tile = Tile.Floor;
          start = { x, y };
        } else if (c === '\\') {
          if (!ground) throw new Error(`Stones go on the ground, not the ceiling (${x},${y})`);
          tile = Tile.HoldSwitch;
          group = switchGroups[switchIndex++] ?? 0;
          stones.push({ x, y });
        } else if (c === 'o' || c === 'x' || c === 'X' || c === 'O') {
          tile = c === 'o' ? Tile.SoftSwitch : c === 'x' ? Tile.HeavySwitch : c === 'O' ? Tile.HoldSwitch : Tile.ExtraHeavy;
          group = switchGroups[switchIndex++] ?? 0;
        } else if (c === '~') {
          tile = Tile.Ice;
        } else if ('^v<>'.includes(c)) {
          tile = Tile.Conveyor;
          group = DIRS.findIndex((d) => CONVEYOR_CHARS[d] === c);
        } else if (TRAY_CHARS.includes(c)) {
          tile = Tile.Tray;
          group = TRAY_CHARS.indexOf(c) + 1;
        } else if (c === 'g') {
          tile = Tile.Ash;
        } else if (c === '{') {
          tile = Tile.Gate;
          group = gateColors[gateIndex++] ?? 1;
        } else if (c === 's') {
          tile = Tile.Wash;
        } else if (DARK_CHARS.includes(c)) {
          tile = Tile.Dark;
          group = DARK_CHARS.indexOf(c);
        } else if (c === '*') {
          tile = Tile.Lamp;
          const lamp = lamps[lampIndex++] ?? { color: 0, timer: 6 };
          group = lamp.color + 4 * lamp.timer;
        } else if ('[]AV'.includes(c)) {
          tile = Tile.Splitter;
          group = DIRS.findIndex((d) => SPLITTER_CHARS[d] === c);
        } else if ('UDLR'.includes(c)) {
          tile = Tile.Pad;
          group = DIRS.findIndex((d) => PAD_CHARS[d] === c);
        } else if (c >= '0' && c <= '9') {
          tile = Tile.Bridge;
          group = Number(c);
        } else if (WALLS_UP.includes(c) || WALLS_DOWN.includes(c)) {
          tile = WALLS_UP.includes(c) ? Tile.WallUp : Tile.WallDown;
          group = (WALLS_UP.includes(c) ? WALLS_UP : WALLS_DOWN).indexOf(c);
        } else if (RINGS_LOCKED.includes(c) || RINGS_OPEN.includes(c)) {
          tile = RINGS_LOCKED.includes(c) ? Tile.FlipLocked : Tile.Flip;
          group = (RINGS_LOCKED.includes(c) ? RINGS_LOCKED : RINGS_OPEN).indexOf(c);
        } else if (BRIDGES_REVERSED.includes(c)) {
          tile = Tile.BridgeReversed;
          group = BRIDGES_REVERSED.indexOf(c);
        } else if (c === '&') {
          if (hedgeCells.length === MAX_HEDGES) throw new Error(`More than ${MAX_HEDGES} hedges`);
          tile = Tile.Hedge;
          group = hedgeCells.length;
          hedgeCells.push({ x, y });
        } else if (c !== '.') {
          throw new Error(`Unknown level character '${c}' at ${x},${y}${ground ? '' : ' on the ceiling'}`);
        }
        tiles.push(tile);
        groups.push(group);
      }
    }
    return { tiles, groups };
  };

  const { tiles, groups } = grid(groundRows, true);
  const ceiling = ceilingRows ? grid(ceilingRows, false) : undefined;
  if (flowIndex < flows.filter((f) => !f.rest).length) throw new Error(`the flow line has ${flows.length} entries for ${flowIndex} water or lava tiles`);
  settleVents(width, height, tiles, groups);
  // A spring pours into the neighbor whose flow leads away from it (the first in DIRS order), once flows are known.
  for (const [layerTiles, layerGroups] of [[tiles, groups], ...(ceiling ? [[ceiling.tiles, ceiling.groups]] : [])] as [Tile[], number[]][]) {
    layerTiles.forEach((t, i) => {
      if (t !== Tile.Spring) return;
      const [x, y] = [i % width, Math.floor(i / width)];
      const k = DIRS.findIndex((_, d) => {
        const [nx, ny] = [x + [0, 0, -1, 1][d], y + [-1, 1, 0, 0][d]];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) return false;
        const j = ny * width + nx;
        const nt = layerTiles[j];
        const flow = nt === Tile.Water || nt === Tile.Arch ? layerGroups[j] : nt === Tile.SluiceUp || nt === Tile.SluiceDown ? layerGroups[j] >> 2 : -1;
        return flow === d;
      });
      layerGroups[i] = k < 0 ? -1 : k;
    });
  }
  if (start.x < 0) throw new Error('Level has no start (S)');
  if (startShape !== 1 && startShape !== 2 && startShape !== 3) throw new Error(`Unknown start shape ${startShape}`);
  return {
    width,
    height,
    tiles,
    groups,
    start,
    bridgesOn,
    ...(ceiling ? { ceiling } : {}),
    ...(hedgeCells.length ? { hedgeCells } : {}),
    ...(stones.length ? { stones } : {}),
    ...(bomb ? { bomb } : {}),
    ...(cracks.length ? { cracks } : {}),
    ...(mines.length ? { mines } : {}),
    ...(charges.length ? { charges } : {}),
    ...(bombEmpty ? { bombEmpty: true as const } : {}),
    ...(startShape !== 2 ? { startShape: startShape as 1 | 3 } : {}),
  };
}

/**
 * Each lava source pours into the neighbor whose flow leads away from it, and every tile downstream takes
 * the source's setting, so a tile alone says whether it runs. A source that pours nowhere gets flow 4
 * (validation reports it, and streams that meet).
 */
function settleVents(width: number, height: number, tiles: Tile[], groups: number[]): void {
  const next = (i: number, d: number): number => {
    const [x, y] = [(i % width) + [0, 0, -1, 1][d], Math.floor(i / width) + [-1, 1, 0, 0][d]];
    return x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1;
  };
  const stream = (i: number) => i >= 0 && tiles[i] === Tile.Lava && groups[i] % 5 !== 4;
  tiles.forEach((t, v) => {
    if (t !== Tile.Vent) return;
    const setting = Math.floor(groups[v] / 5);
    const d = DIRS.findIndex((_, k) => stream(next(v, k)) && groups[next(v, k)] % 5 === k);
    groups[v] = (d < 0 ? 4 : d) + 5 * setting;
    const seen = new Set<number>();
    for (let i = d < 0 ? -1 : next(v, d); stream(i) && !seen.has(i); i = next(i, groups[i] % 5)) {
      seen.add(i);
      groups[i] = (groups[i] % 5) + 5 * setting;
    }
  });
}

/** Shape switch characters by the block length they set, and marked goals by the length they take. */
const SHAPE_SWITCHES: Record<string, number> = { c: 1, n: 2, t: 3 };
const SHAPE_GOALS: Record<string, number> = { C: 1, T: 3 };

/** A light switch: its color (0-3) and timer (moves lit after a press; 0 = held). */
export interface Lamp {
  color: number;
  timer: number;
}

/** A light switch's color and timer from its group. */
export function lampOf(group: number): Lamp {
  return { color: group & 3, timer: group >> 2 };
}

/** `6`, `held`, `4/1`, `held/2`: a lamp's timer (or held) and color (default 0), as in a `lamps:` line. */
export function parseLamps(text: string): Lamp[] {
  return text.split(/\s+/).filter(Boolean).map((w) => {
    const m = /^(held|\d+)(?:\/([0-3]))?$/.exec(w);
    if (!m || m[1] === '0') throw new Error(`expected a lamp like 6, held, 4/1 or held/2, got '${w}'`);
    return { color: Number(m[2] ?? 0), timer: m[1] === 'held' ? 0 : Number(m[1]) };
  });
}

/** The `lamps:` line for a level's lamps, in reading order (ground, then ceiling). */
export function formatLamps(level: Level): string {
  const groups = [level, ...(level.ceiling ? [level.ceiling] : [])].flatMap((l) => l.groups.filter((_, i) => l.tiles[i] === Tile.Lamp));
  return groups.map((g) => {
    const { color, timer } = lampOf(g);
    return `${timer ? timer : 'held'}${color ? `/${color}` : ''}`;
  }).join(' ');
}

/** A water tile's flow: a direction (index into DIRS) or 4 for an eddy; a sluice gate's color and starting state. */
export interface Flow {
  dir: number;
  sluice?: { color: number; up: boolean };
  /** `>-`: a low arch over the current. */
  arch?: boolean;
  /** `@`, `@H`, `@h`: a lava source. Setting 0 always pours, 1-4 start pouring in color 0-3, 5-8 start cut. */
  vent?: { setting: number };
  /** `v*`: this flow for every water tile left. */
  rest?: boolean;
}

const FLOW_ARROWS = '^v<>';

/** `> > v o >H vh`: each water tile's flow in reading order, as in a `flow:` line; `<*7` repeats one seven times. */
export function parseFlows(text: string): Flow[] {
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => {
    const m = /^(.+)\*(\d+)$/.exec(w);
    return m ? Array<string>(Number(m[2])).fill(m[1]) : [w];
  });
  return words.map((word, i) => {
    const rest = word.endsWith('*') && word.length > 1;
    if (rest && i !== words.length - 1) throw new Error(`'${word}' fills the rest, so it has to come last`);
    const flow = parseFlow(rest ? word.slice(0, -1) : word);
    return rest ? { ...flow, rest } : flow;
  });
}

function parseFlow(w: string): Flow {
  if (w === 'o') return { dir: 4 };
  if (w[0] === '@') {
    const [up, down] = [WALLS_UP.indexOf(w.slice(1)), WALLS_DOWN.indexOf(w.slice(1))];
    if (w.length > 2 || (w.length === 2 && up < 0 && down < 0)) throw new Error(`expected a lava source like @, @H (starts pouring) or @h (starts cut), got '${w}'`);
    return { dir: 4, vent: { setting: w.length === 1 ? 0 : up >= 0 ? 1 + up : 5 + down } };
  }
  const dir = FLOW_ARROWS.indexOf(w[0]);
  const wall = w.slice(1);
  if (dir >= 0 && wall === '-') return { dir, arch: true };
  if (dir < 0 || wall.length > 1 || (wall && !WALLS_UP.includes(wall) && !WALLS_DOWN.includes(wall))) {
    throw new Error(`expected a flow like >, v, o, >H (a sluice) or >- (a low arch), got '${w}'`);
  }
  if (!wall) return { dir };
  const up = WALLS_UP.includes(wall);
  return { dir, sluice: { color: (up ? WALLS_UP : WALLS_DOWN).indexOf(wall), up } };
}

/** The `flow:` line for a level's water or lava, in reading order (ground, then ceiling). */
export function formatFlows(level: Level): string {
  const out: string[] = [];
  for (const l of [level, ...(level.ceiling ? [level.ceiling] : [])]) {
    l.tiles.forEach((t, i) => {
      const g = l.groups[i];
      if (t === Tile.Water) out.push(g === 4 ? 'o' : FLOW_ARROWS[g]);
      else if (t === Tile.Lava && g % 5 !== 4) out.push(FLOW_ARROWS[g % 5]);
      else if (t === Tile.Vent) out.push('@' + ['', ...WALLS_UP, ...WALLS_DOWN][Math.floor(g / 5)]);
      else if (t === Tile.Arch) out.push(FLOW_ARROWS[g] + '-');
      else if (t === Tile.Slinger) out.push(FLOW_ARROWS[g]);
      else if (t === Tile.SluiceUp || t === Tile.SluiceDown) out.push(FLOW_ARROWS[g >> 2] + (t === Tile.SluiceUp ? WALLS_UP : WALLS_DOWN)[g & 3]);
    });
  }
  return out.join(' ');
}

const CHARS: Record<Tile, string> = {
  [Tile.Empty]: '.',
  [Tile.Floor]: '#',
  [Tile.Fragile]: 'f',
  [Tile.Goal]: 'G',
  [Tile.SoftSwitch]: 'o',
  [Tile.HeavySwitch]: 'x',
  [Tile.Bridge]: '?',
  [Tile.Ice]: '~',
  [Tile.Conveyor]: '?',
  [Tile.Pad]: '?',
  [Tile.Flip]: '+',
  [Tile.ShapeSwitch]: '?',
  [Tile.ExtraHeavy]: 'X',
  [Tile.BridgeReversed]: '?',
  [Tile.WallUp]: '?',
  [Tile.WallDown]: '?',
  [Tile.Hedge]: '&',
  [Tile.FlipLocked]: '?',
  [Tile.Door]: '?',
  [Tile.Splitter]: '?',
  [Tile.Tray]: '?',
  [Tile.Gate]: '{',
  [Tile.Wash]: 's',
  [Tile.HoldSwitch]: 'O',
  [Tile.Dark]: '?',
  [Tile.Lamp]: '*',
  [Tile.Water]: '_',
  [Tile.Arch]: '_',
  [Tile.SluiceUp]: '_',
  [Tile.SluiceDown]: '_',
  [Tile.Spring]: 'Y',
  [Tile.Lava]: '$',
  [Tile.Vent]: 'E',
  [Tile.Ash]: 'g',
  [Tile.Fuse]: 'F',
  [Tile.Cracked]: 'Z',
  [Tile.Mine]: '(',
  [Tile.Charge]: '/',
  [Tile.Dispenser]: ')',
  [Tile.Slinger]: 'l',
  [Tile.Emitter]: '`',
  [Tile.Receiver]: '`',
  [Tile.Mirror]: '`',
  [Tile.Prism]: '`',
  [Tile.CrystalWall]: '`',
  [Tile.Pane]: '`',
  [Tile.Gem]: '`',
  [Tile.Crank]: '`',
  [Tile.Portal]: '`',
  [Tile.Seedling]: '`',
};


const ARROWS = '^v<>';

/** A `light:` line's entries, `g*7` written out as seven. */
export function lightWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean).flatMap((w) => {
    const m = /^(.+)\*(\d+)$/.exec(w);
    return m ? Array.from({ length: Number(m[2]) }, () => m[1]) : [w];
  });
}

/**
 * Say what each crystal piece (`` ` `` in the grid, World 11) is, from a `light:` line: one entry per piece in reading
 * order. `e>` an emitter shining that way (`^ v < >`), `e>1` one that starts dark and color 1 turns on and off; `r1` a receiver of switch color 1; `/` or `\` a fixed mirror,
 * `/0` one that color 0 turns to the other slant; `p^` a prism pointing that way, `p^2` one color 2 turns a quarter
 * turn clockwise; `w` a crystal wall; `g` a light pane (`g*7` seven of them); `c` a crystal tile, which turns the block to crystal and back; `b>1` a belt that runs backward while color 1 is switched; `t5,2` a turn button for the
 * turntable whose middle tile is 5,2, turning clockwise (`t5,2-` counterclockwise: Turntable Lab); `o0` a portal ring of pair 0 (`o1` pair 1: Portal Lab); `s` a seedling (Seedling Lab). Pieces past the last entry are crystal walls.
 */
export function lightLevel(level: Level, text: string): Level {
  const words = lightWords(text);
  const cells = level.tiles.flatMap((t, i) => (t === Tile.CrystalWall && level.groups[i] === -1 ? [i] : []));
  if (words.length > cells.length) throw new Error(`light: ${words.length} entries for ${cells.length} crystal pieces`);
  words.forEach((w, k) => {
    const i = cells[k];
    const color = (rest: string) => {
      if (rest === '') return -1;
      const c = Number(rest);
      if (!/^[0-3]$/.test(rest)) throw new Error(`light: '${w}' has a color that isn't 0-3`);
      return c;
    };
    const bad = () => new Error(`light: '${w}' is not e> e>0 r0 / \\ /0 p^ p^0 g c b>0 or w`);
    if (w === 'w') return;
    if (w[0] === 't') {
      const m = /^t(\d+),(\d+)(-?)$/.exec(w);
      if (!m) throw new Error(`light: '${w}' is not a turn button like t5,2 or t5,2- (its turntable's middle tile, - for counterclockwise)`);
      const [x, y, way] = [Number(m[1]), Number(m[2]), m[3] ? (-1 as const) : (1 as const)];
      const plates = (level.plates ??= []);
      let at = plates.findIndex((p) => p.x === x && p.y === y);
      if (at >= 0 && plates[at].way !== way) throw new Error(`light: '${w}' turns the plate at ${x},${y} the other way from an earlier button: a plate turns one way`);
      if (at < 0) {
        if (plates.length === MAX_PLATES) throw new Error(`More than ${MAX_PLATES} turntables`);
        at = plates.push({ x, y, way }) - 1;
      }
      [level.tiles[i], level.groups[i]] = [Tile.Crank, at];
      return;
    }
    if (w[0] === 'o') {
      const pair = Number(w.slice(1));
      if (!/^o\d$/.test(w) || pair >= MAX_PORTALS) throw new Error(`light: '${w}' is not a portal ring like o0 or o1`);
      [level.tiles[i], level.groups[i]] = [Tile.Portal, pair];
      return;
    }
    if (w === 's') {
      const hedges = (level.hedgeCells ??= []);
      if (hedges.length === MAX_HEDGES) throw new Error(`More than ${MAX_HEDGES} hedges and seedlings`);
      [level.tiles[i], level.groups[i]] = [Tile.Seedling, hedges.length];
      hedges.push({ x: i % level.width, y: Math.floor(i / level.width) });
      return;
    }
    if (w === 'c') {
      level.tiles[i] = Tile.Gem;
      return;
    }
    if (w === 'g') {
      level.tiles[i] = Tile.Pane;
      return;
    }
    if (w[0] === 'e') {
      const d = ARROWS.indexOf(w[1] ?? '');
      if (d < 0) throw bad();
      [level.tiles[i], level.groups[i]] = [Tile.Emitter, d + 4 * (color(w.slice(2)) + 1)];
    } else if (w[0] === 'r') {
      [level.tiles[i], level.groups[i]] = [Tile.Receiver, color(w.slice(1))];
      if (level.groups[i] < 0) throw bad();
    } else if (w[0] === '/' || w[0] === '\\') {
      [level.tiles[i], level.groups[i]] = [Tile.Mirror, (w[0] === '/' ? 0 : 1) + 2 * (color(w.slice(1)) + 1)];
    } else if (w[0] === 'p') {
      const d = ARROWS.indexOf(w[1] ?? '');
      if (d < 0) throw bad();
      [level.tiles[i], level.groups[i]] = [Tile.Prism, d + 4 * (color(w.slice(2)) + 1)];
    } else if (w[0] === 'b') {
      const d = ARROWS.indexOf(w[1] ?? '');
      if (d < 0 || w.length < 3) throw bad();
      [level.tiles[i], level.groups[i]] = [Tile.Conveyor, d + 4 * (color(w.slice(2)) + 1)];
    } else throw bad();
  });
  return level;
}

/** A level's `light:` line, or '' if it has no crystal pieces but crystal walls. */
export function formatLight(level: Level): string {
  const words: string[] = [];
  level.tiles.forEach((t, i) => {
    const g = level.groups[i];
    const color = (c: number) => (c < 0 ? '' : String(c));
    if (t === Tile.Emitter) words.push('e' + ARROWS[g & 3] + color((g >> 2) - 1));
    else if (t === Tile.Receiver) words.push('r' + g);
    else if (t === Tile.Mirror) words.push((g & 1 ? '\\' : '/') + color((g >> 1) - 1));
    else if (t === Tile.Prism) words.push('p' + ARROWS[g & 3] + color((g >> 2) - 1));
    else if (t === Tile.CrystalWall) words.push('w');
    else if (t === Tile.Pane) words.push('g');
    else if (t === Tile.Gem) words.push('c');
    else if (t === Tile.Crank) words.push(`t${level.plates![g].x},${level.plates![g].y}${level.plates![g].way < 0 ? '-' : ''}`);
    else if (t === Tile.Portal) words.push(`o${g}`);
    else if (t === Tile.Seedling) words.push('s');
    else if (t === Tile.Conveyor && g >= 4) words.push('b' + ARROWS[g & 3] + ((g >> 2) - 1));
  });
  while (words[words.length - 1] === 'w') words.pop();
  const out: string[] = [];
  for (let i = 0, j = 0; i < words.length; i = j) {
    while (words[j] === words[i]) j++;
    if (words[i] === 'g' && j - i > 1) out.push(`g*${j - i}`);
    else out.push(...words.slice(i, j));
  }
  return out.join(' ');
}

const BURIED: Record<string, Buried['tile']> = { o: Tile.SoftSwitch, x: Tile.HeavySwitch, O: Tile.HoldSwitch, F: Tile.Fuse };

/**
 * Bury pieces under a level's cracked walls (World 10, phase 3), from a `buried:` line: one entry per `Z` in
 * reading order, `-` for plain rubble, `F` a fuse, or a switch letter and its group (`o1` a soft switch of group 1,
 * `x0` heavy, `O2` held; the group defaults to 0). Entries past the last given are plain. Buried switches stay out
 * of the `switches:` line, since their group is written here.
 */
export function buryLevel(level: Level, text: string): Level {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return level;
  const cracks = level.cracks ?? [];
  if (words.length > cracks.length) throw new Error(`buried: ${words.length} entries for ${cracks.length} cracked walls`);
  level.cracks = cracks.map((c, i) => {
    const w = words[i];
    if (!w || w === '-') return c;
    const tile = BURIED[w[0]];
    const group = w.length > 1 ? Number(w.slice(1)) : 0;
    if (tile === undefined || !Number.isInteger(group) || group < 0 || group > 3 || (tile === Tile.Fuse && w.length > 1)) throw new Error(`buried: '${w}' is not -, F, or o x O with a group 0-3`);
    return { ...c, under: { tile, group: tile === Tile.Fuse ? -1 : group } };
  });
  return level;
}

/** A level's `buried:` line, or '' if nothing is buried. */
export function formatBuried(level: Level): string {
  const cracks = level.cracks ?? [];
  if (!cracks.some((c) => c.under)) return '';
  const words = cracks.map((c) => {
    if (!c.under) return '-';
    const ch = Object.keys(BURIED).find((k) => BURIED[k] === c.under!.tile)!;
    return c.under.tile === Tile.Fuse ? ch : `${ch}${c.under.group}`;
  });
  while (words[words.length - 1] === '-') words.pop();
  return words.join(' ');
}

export function formatLevel(level: Level): string {
  const rows: string[] = [];
  const layers = level.ceiling ? [level, { ...level, ...level.ceiling }] : [level];
  layers.forEach((l, layer) => {
    if (layer === 1) rows.push('---');
    for (let y = 0; y < level.height; y++) {
      let row = '';
      for (let x = 0; x < level.width; x++) {
        const i = y * level.width + x;
        const t = l.tiles[i];
        if (layer === 0 && x === level.start.x && y === level.start.y) row += 'S';
        else if (layer === 0 && t === Tile.Floor && level.stones?.some((c) => c.x === x && c.y === y)) row += 'B';
        else if (layer === 0 && t === Tile.HoldSwitch && level.stones?.some((c) => c.x === x && c.y === y)) row += '\\';
        else if (layer === 0 && t === Tile.Floor && level.bomb?.x === x && level.bomb.y === y) row += level.bombEmpty ? '}' : 'N';
        else if (t === Tile.Bridge) row += String(l.groups[i]);
        else if (t === Tile.BridgeReversed) row += BRIDGES_REVERSED[l.groups[i]];
        else if (t === Tile.WallUp) row += WALLS_UP[l.groups[i]];
        else if (t === Tile.WallDown) row += WALLS_DOWN[l.groups[i]];
        else if (t === Tile.FlipLocked) row += RINGS_LOCKED[l.groups[i]];
        else if (t === Tile.Door) row += l.groups[i] === 1 ? '|' : '=';
        else if (t === Tile.Flip && l.groups[i] >= 0) row += RINGS_OPEN[l.groups[i]];
        else if (t === Tile.Conveyor && l.groups[i] >= 4) row += '`';
        else if (t === Tile.Conveyor) row += CONVEYOR_CHARS[DIRS[l.groups[i]]];
        else if (t === Tile.Pad) row += PAD_CHARS[DIRS[l.groups[i]]];
        else if (t === Tile.Lava && l.groups[i] === 4) row += 'z';
        else if (t === Tile.Splitter) row += SPLITTER_CHARS[DIRS[l.groups[i]]];
        else if (t === Tile.Tray) row += TRAY_CHARS[l.groups[i] - 1];
        else if (t === Tile.Dark) row += DARK_CHARS[l.groups[i]];
        else if (t === Tile.ShapeSwitch) row += Object.keys(SHAPE_SWITCHES).find((k) => SHAPE_SWITCHES[k] === l.groups[i]);
        else if (t === Tile.Goal && l.groups[i] > 0) row += Object.keys(SHAPE_GOALS).find((k) => SHAPE_GOALS[k] === l.groups[i]);
        else row += CHARS[t];
      }
      rows.push(row);
    }
  });
  return rows.join('\n');
}
