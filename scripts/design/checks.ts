// Checks and transforms shared by the design tools: does each switch-wall color have to move, strip what
// a solution doesn't need, regrow decoys that keep the puzzle, flip a board north to south, find what a
// raised wall hides from the opening camera, and lint a draft for the mistakes that cost the most rounds.
import { plateLint, plateUses } from './plates';
import { beltLint, beltUses } from './belts';
import { portalLint, portalUses } from './portals';
import { seedLint, seedUses } from './seeds';
import { crystalLint, flipLight, lightUses } from './light';
import { crateShots, mineLint, mineUses, mineWork, shotsText } from './mine';
import { Flow, Lamp, buryLevel, formatFlows, formatLevel, lightLevel, parseFlows, parseLevel } from '../../src/game/ascii';
import { Played, darkSteps, hasLights, lampsOf } from '../../src/game/lights';
import { lightErrors } from '../../src/levels/validate';
import { DIR_DELTA, DIRS, Dir, Level, Move, PAINT_NAMES, Paint, State, Tile } from '../../src/game/types';
import { blockCells, findGoal, flight, heldSwitches, initialState, isCurrent, isSolid, landing, lavaOf, lavaRuns, layerView, play, step, successors, tileAt, unburied, wallUp, widestIsland } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { flipUses, iceUses, padUses, shapeUses } from '../../src/levels/validate';
import { closest, explore, padArrow } from './explore';
import { CHAPTER_THEMES } from '../../src/render/themes';

/**
 * What a move did on the water that only *held where it's stopped* allows (2026-11-29): `water nudge`, a stone
 * nudged by a block standing out on the water; `brace`, a block that rolled onto its feet on the water and was
 * held there against what stopped its ride (the only way to stand up in a river with no eddy).
 */
export function waterUses(level: Level, before: State, r: ReturnType<typeof play>): string[] {
  const view = layerView(level, before.layer ?? 0);
  const wet = (b: State['block']) => blockCells(b).every(([x, y]) => isCurrent(tileAt(view, x, y)));
  const uses: string[] = [];
  if (r.nudged && wet(before.block)) uses.push('water nudge');
  // A stone that came to rest on top of a lodged one (a filled calm spot), pushed on from there (High Tide).
  if (r.nudged && before.lodged?.includes(r.nudged.from.y * level.width + r.nudged.from.x)) uses.push('off lodged');
  if (!r.nudged && r.outcome === 'ok' && before.block.o !== 'S' && r.state.block.o === 'S' && r.held?.length && wet(r.state.block)) uses.push('brace');
  // Low arches: carried under one, or held against one standing.
  if (r.motions.some((m) => m.kind === 'ride' && rideCells(m.from, m.to).some(([x, y]) => tileAt(view, x, y) === Tile.Arch))) uses.push('under arch');
  if (r.held?.some((h) => tileAt(view, h.x, h.y) === Tile.Arch)) uses.push('arch hold');
  // Shapes in water (2026-11-29): which shape rode (a split cube's rides aren't counted), and a lying block
  // turned at a bend after its downstream end.
  const rides = r.motions.filter((m) => m.kind === 'ride');
  if (rides.length && !before.other && before.block.n === 1) uses.push('cube ride');
  if (rides.length && before.block.n === 3) uses.push('tall ride');
  // A bend turns a ride straight into the next ride; a belt between two rides isn't a bend.
  if (r.motions.some((m, i) => i > 0 && m.kind === 'ride' && r.motions[i - 1].kind === 'ride' && m.from.o !== 'S' && m.dir !== r.motions[i - 1].dir)) uses.push('bend turn');
  // Belts and water (2026-11-29): a push straight onto a current, and a ride ending on belts that push.
  if (r.motions.some((m, i) => m.kind === 'ride' && r.motions[i - 1]?.kind === 'push')) uses.push('belt→ride');
  if (r.motions.some((m, i) => m.kind === 'push' && r.motions[i - 1]?.kind === 'ride')) uses.push('ride→belt');
  // Tubes and water (2026-11-29): slid out of a tube onto a current, a ride held against a tube (a standing
  // block, or one side on), and a ride carried through one.
  if (r.motions.some((m, i) => m.kind === 'ride' && r.motions[i - 1]?.kind === 'slide' && blockCells(r.motions[i - 1].from).some(([x, y]) => tileAt(view, x, y) === Tile.Door))) uses.push('tube→ride');
  if (r.held?.some((h) => tileAt(view, h.x, h.y) === Tile.Door)) uses.push('tube hold');
  // Carried into a tube by the water and through it (2026-11-29: whatever fits, a cube or a block lying along it).
  if (r.motions.some((m, i) => m.kind === 'slide' && r.motions[i - 1]?.kind === 'ride' && blockCells(m.from).some(([x, y]) => tileAt(view, x, y) === Tile.Door))) uses.push('ride→tube');
  return uses;
}

/**
 * What a move did with lava (2026-12-04): `pool cool` and `stream cool`, a nudged stone that became floor in
 * still lava or down a stream; `stone loaded`, one left lying on a cut stream's dry bed, and `launch`, lava
 * coming back under one; `cut` and `let back`, a source stopped or started; `on the bed`, the block resting on
 * a dry bed (lava let back onto it burns it, so it never rests on lava). The ash coat (2026-12-10): `ash press`,
 * the block coated at an ash switch; `ash walk`, a move of ash spent with the block on lava (or lava cut or
 * let back under it); `ash wait`, one spent by the idle cube.
 */
export function lavaUses(level: Level, before: State, r: ReturnType<typeof play>): string[] {
  if (!level.tiles.includes(Tile.Lava)) return [];
  const uses: string[] = [];
  const w = level.width;
  const lava = (x: number, y: number) => tileAt(level, x, y) === Tile.Lava;
  if (r.nudged?.lodged) uses.push(r.nudged.ride ? 'stream cool' : 'pool cool');
  else if (r.nudged && !r.nudged.lost && lava(r.nudged.to.x, r.nudged.to.y) && !before.lodged?.includes(r.nudged.to.y * w + r.nudged.to.x)) uses.push('stone loaded');
  if (r.pours?.length) uses.push('launch');
  level.tiles.forEach((t, i) => {
    if (t !== Tile.Vent) return;
    const [was, is] = [before.bridges, r.state.bridges].map((b) => lavaRuns(level.groups[i], b, level.bridgesOn));
    if (was !== is) uses.push(is ? 'let back' : 'cut');
  });
  if (r.ashed) uses.push('ash press');
  const spent = (x: number, y: number) => !!r.spent?.some((c) => c.x === x && c.y === y);
  // A split that pops the cube out into lava (allowed 2026-12-18, for Hot Seat).
  if (r.split && lava(r.split.x, r.split.y)) uses.push('lava pop');
  if (r.spent?.some((c) => blockCells(r.state.block).some(([x, y]) => x === c.x && y === c.y))) uses.push('ash walk');
  if (r.spent && r.state.other && spent(r.state.other.x, r.state.other.y)) uses.push('ash wait');
  const bed = r.outcome === 'fall' ? [] : blockCells(r.state.block).filter(([x, y]) => lava(x, y) && !spent(x, y) && !r.state.lodged?.includes(y * w + x));
  if (bed.length) uses.push('on the bed');
  return uses;
}

/** Every lava use (see lavaUses) along a solution's steps, in the order they first happen. */
export function lavaWork(level: Level, steps: Parameters<typeof play>[2][]): string[] {
  if (!level.tiles.includes(Tile.Lava)) return [];
  const seen = new Set<string>();
  let st = initialState(level);
  for (const m of steps) {
    const r = play(level, st, m);
    if (m !== 'swap') lavaUses(level, st, r).forEach((u) => seen.add(u));
    st = r.state;
  }
  return [...seen];
}

/**
 * A switch works a lava source but the best route never cuts or restarts it (Cinderfall's ramp, 2026-12-06:
 * from `cinder-04` on, a stream's switch is part of the puzzle, so its press has to be on the best route).
 */
export function idleStreams(level: Level): string[] {
  const switchable = level.tiles.some((t, i) => t === Tile.Vent && lavaOf(level.groups[i]).color !== null);
  if (!switchable) return [];
  const sol = solve(level);
  if (!sol) return [];
  const work = lavaWork(level, sol.steps);
  return work.includes('cut') || work.includes('let back') ? [] : ['WARN: a switch works a lava source, but the best route never cuts or restarts a stream: the stream is scenery'];
}

/** Every cell a block covers on a straight ride from one pose to the other. */
export function rideCells(from: State['block'], to: State['block']): [number, number][] {
  const out: [number, number][] = [];
  const [sx, sy] = [Math.sign(to.x - from.x), Math.sign(to.y - from.y)];
  for (let b = { ...from }; ; b = { ...b, x: b.x + sx, y: b.y + sy }) {
    out.push(...blockCells(b));
    if ((b.x === to.x && b.y === to.y) || (!sx && !sy)) break;
  }
  return out;
}

/** A level's switch groups in reading order, through the ground and then the ceiling, as a `switches:` line lists them. */
export function switchOrder(level: Level): number[] {
  const out: number[] = [];
  for (const floor of [level, ...(level.ceiling ? [level.ceiling] : [])]) {
    floor.tiles.forEach((t, i) => {
      if (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy || t === Tile.HoldSwitch) out.push(floor.groups[i]);
    });
  }
  return out;
}

/**
 * The paint colors a level uses (trays, gates, the start paint), by name, in color order. Paint levels
 * should rotate their colors through a chapter (the user's call: red and blue were only examples).
 */
export function levelColors(level: Level): string[] {
  const used = new Set<number>([...level.tiles.flatMap((t, i) => (t === Tile.Tray || t === Tile.Gate ? [level.groups[i]] : [])), ...(level.startPaint ?? [])]);
  used.delete(0);
  return [...used].sort().map((c) => PAINT_NAMES[c]);
}

/** A level's gate colors in reading order, as a `gates:` line lists them. */
export function gateOrder(level: Level): number[] {
  return level.tiles.flatMap((t, i) => (t === Tile.Gate ? [level.groups[i]] : []));
}

const cellsOf = (b: { x: number; y: number; o: 'S' | 'X' | 'Y' }) => blockCells(b).map(([x, y]) => `${x},${y}`).join('+');

/** A level as the tools hold it: text rows plus the options a design block carries. */
export interface Draft {
  rows: string[];
  switches: number[];
  /** Bridge groups that start extended. */
  on: number[];
  shape: number;
  /** The block's paint at the start, [bottom, top]. */
  paint?: [Paint, Paint];
  /** Moves on lava an ash switch's press gives, if not the default. */
  ash?: number;
  /** Gate colors in reading order. */
  gates?: number[];
  /** Light switches in reading order (the Chasm). */
  lamps?: Lamp[];
  /** Each water tile's flow in reading order (Tide Lab). */
  flows?: Flow[];
  /** What's under each cracked wall, a `buried:` line (World 10, phase 3). */
  buried?: string;
  /** What each crystal piece is, a `light:` line (World 11). */
  light?: string;
}

/**
 * The switch colors' names, groups 0-3, as the level's world draws them: Cinderfall and Copperhill Mines draw
 * green and white for orange and red, and the tools once called their green "orange", which went into
 * Sinkhole's text (the user, 2026-12-21). A level id picks its world's names (`loadDesigns`); a draft file
 * names none, so `WORLD=mine` does; else the usual ones.
 */
export const COLOR = ['orange', 'purple', 'blue', 'red'];
const STANDARD_COLORS = [...COLOR];
export function useWorldColors(chapter: string): void {
  COLOR.splice(0, 4, ...(CHAPTER_THEMES[chapter]?.groupNames ?? STANDARD_COLORS));
}
// Through globalThis: tests type-check this file without Node's types.
const WORLD = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.WORLD;
if (WORLD) useWorldColors(WORLD);
const SWITCH_CHARS = 'oxXO\\'; // `\` is a held switch a stone starts on
const isWall = (t: Tile) => t === Tile.WallUp || t === Tile.WallDown;
export const isSwitch = (t: Tile) => t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy || t === Tile.HoldSwitch;

export function toLevel(d: Draft): Level {
  const level = parseLevel(d.rows, d.switches, d.on.reduce((m, g) => m | (1 << g), 0), d.shape, d.gates ?? [], d.lamps ?? [], d.flows ?? []);
  if (d.paint) level.startPaint = d.paint;
  if (d.ash) level.ash = d.ash;
  if (d.buried) buryLevel(level, d.buried);
  if (d.light) lightLevel(level, d.light);
  return level;
}

/** The level, or null if the rows don't parse. */
export function tryLevel(d: Draft): Level | null {
  try {
    return toLevel(d);
  } catch {
    return null;
  }
}

export const parOf = (level: Level | null): number | null => (level ? solve(level)?.moves.length ?? null : null);

/**
 * The level with its held switches as floor, and the bridges they hold as floor too (reversed ones
 * included): the par a held rail would have if keeping a hand on it cost nothing. Null when the level
 * has no held switch. Bridges of a held color that a press switch also moves turn to floor as well;
 * walls of a held color stay as they start, so a level whose held switches open gates reads unsolvable.
 */
/**
 * Each low arch on its own made plain water (same flow): its cell and the par then (null unsolvable).
 * An arch whose par stays the same is a shortcut at most; the level doesn't need it (Anchor's first
 * two-lane build: the second arch saved two moves).
 */
export function archPars(level: Level): { x: number; y: number; par: number | null }[] {
  return level.tiles.flatMap((t, i) =>
    t === Tile.Arch ? [{ x: i % level.width, y: Math.floor(i / level.width), par: parOf({ ...level, tiles: level.tiles.map((u, j) => (j === i ? Tile.Water : u)) }) }] : [],
  );
}

/** The level with every ash switch laid as floor (2026-12-10): par there says whether the coat is needed. */
export function ashFloor(level: Level): Level | null {
  if (!level.tiles.includes(Tile.Ash)) return null;
  return { ...level, tiles: level.tiles.map((t) => (t === Tile.Ash ? Tile.Floor : t)) };
}

export function heldFloor(level: Level): Level | null {
  const layers = [level, ...(level.ceiling ? [level.ceiling] : [])];
  const held = new Set(layers.flatMap((l) => l.tiles.flatMap((t, i) => (t === Tile.HoldSwitch ? [l.groups[i]] : []))));
  if (!held.size) return null;
  const flat = (l: { tiles: Tile[]; groups: number[] }) => l.tiles.map((t, i) => (t === Tile.HoldSwitch || ((t === Tile.Bridge || t === Tile.BridgeReversed) && held.has(l.groups[i])) ? Tile.Floor : t));
  return { ...level, tiles: flat(level), ...(level.ceiling ? { ceiling: { ...level.ceiling, tiles: flat(level.ceiling) } } : {}) };
}

/**
 * Backstops: moves where a belt's push was held by the idle cube (Undertow). A cube left on a belt
 * stays put while the other moves, so it stops the next one riding the current: the count of moves
 * in `steps` whose push it held. `noBackstopPar` is the par with every such move forbidden: how much
 * the trick is needed.
 */
export function noBackstopPar(level: Level): number | null {
  const sol = solve(level, initialState(level), (cur, steps, r) => {
    // After a swap in the same step, the cube that was moving is the idle one.
    const idle = steps.length > 1 ? cur.block : cur.other;
    return !(idle && (r.held ?? []).some((h) => h.belt && h.x === idle.x && h.y === idle.y));
  });
  return sol ? sol.moves.length : null;
}

export function backstops(level: Level, steps: Move[]): number {
  let st = initialState(level);
  let n = 0;
  for (const m of steps) {
    const r = play(level, st, m);
    const idle = st.other;
    if (m !== 'swap' && idle && (r.held ?? []).some((h) => h.belt && h.x === idle.x && h.y === idle.y)) n++;
    st = r.state;
  }
  return n;
}

/** Groups that some switch in the level presses, or a receiver holds while lit (World 11). */
function switchGroups(level: Level): Set<number> {
  // Buried switches (World 10, phase 3) count: their walls are in plain sight from the start.
  const open = unburied(level);
  const tiles = [...open.tiles, ...(level.ceiling?.tiles ?? [])];
  const groups = [...open.groups, ...(level.ceiling?.groups ?? [])];
  return new Set(tiles.flatMap((t, i) => (isSwitch(t) || t === Tile.Receiver ? [groups[i]] : [])));
}

export interface WallColor {
  group: number;
  walls: number;
  bridges: number;
  rings: number;
  /** Lava sources: down is cut for good, up runs for good. */
  vents: number;
  /** Sluice gates in a current (Coral Cay): their color is the low two bits of the group. */
  sluices: number;
  /** Par with every wall of this color lowered for good, and raised for good; null if unsolvable. */
  allDown: number | null;
  allUp: number | null;
  /** The level needs these walls to move: fixing them either way changes the par. */
  moves: boolean;
}

const isBridgeTile = (t: Tile) => t === Tile.Bridge || t === Tile.BridgeReversed;

/**
 * For each switch color: fix everything it moves one way for good, then the other way, and re-solve.
 * Walls go all down (floor) and all up (walls no switch moves); bridges all out (floor) and all in (gaps); rings all open and all locked (floor).
 * A color only earns its place if both change the par. Walls of a color with no switch never move (low
 * stone), so they aren't checked. On two floors, a color's walls and bridges on both are fixed together.
 * Sluice gates count too (their group is color + 4 × flow): down they're plain current, up a gate of a
 * color no switch presses, so it never moves.
 */
export function wallColors(level: Level, base = parOf(level)): WallColor[] {
  const pressed = switchGroups(level);
  const isRingTile = (t: Tile) => t === Tile.Flip || t === Tile.FlipLocked;
  const isGate = (t: Tile) => t === Tile.SluiceUp || t === Tile.SluiceDown;
  const isLava = (t: Tile) => t === Tile.Vent || t === Tile.Lava;
  const movers = (t: Tile) => isWall(t) || isBridgeTile(t) || isRingTile(t) || isGate(t) || t === Tile.Vent;
  const colorOf = (t: Tile, group: number) => (isGate(t) ? group & 3 : isLava(t) ? lavaOf(group).color ?? -1 : group);
  // A color no switch presses, for gates raised for good.
  const still = [0, 1, 2, 3].find((c) => !pressed.has(c));
  const floors = [level, ...(level.ceiling ? [level.ceiling] : [])];
  const groups = [...new Set(floors.flatMap((f) => f.tiles.flatMap((t, i) => (movers(t) && pressed.has(colorOf(t, f.groups[i])) ? [colorOf(t, f.groups[i])] : []))))];
  const count = (g: number, is: (t: Tile) => boolean) => floors.reduce((n, f) => n + f.tiles.filter((t, i) => is(t) && colorOf(t, f.groups[i]) === g).length, 0);
  return groups.map((g) => {
    const fixed = (up: boolean) => {
      const fix = <F extends { tiles: Tile[]; groups: number[] }>(f: F): F => {
        const out = { ...f, tiles: f.tiles.slice(), groups: f.groups.slice() };
        f.tiles.forEach((t, i) => {
          if (colorOf(t, f.groups[i]) !== g) return;
          if (isGate(t)) {
            const flow = f.groups[i] >> 2;
            if (!up || still === undefined) {
              out.tiles[i] = up ? Tile.SluiceUp : Tile.Water;
              out.groups[i] = up ? f.groups[i] : flow;
            } else {
              out.tiles[i] = Tile.SluiceUp;
              out.groups[i] = still + 4 * flow;
            }
          } else if (isLava(t)) {
            // A plain source always pours; a cut stream's bed is floor.
            if (up) out.groups[i] = f.groups[i] % 5;
            else if (t === Tile.Lava) [out.tiles[i], out.groups[i]] = [Tile.Floor, -1];
          } else if (isWall(t)) {
            out.tiles[i] = up ? Tile.WallUp : Tile.Floor;
            out.groups[i] = up ? 9 : -1;
          } else if (isBridgeTile(t)) {
            out.tiles[i] = up ? Tile.Empty : Tile.Floor;
            out.groups[i] = -1;
          } else if (isRingTile(t)) {
            // "Down" opens a ring for good, "up" locks it for good, which leaves plain floor.
            out.tiles[i] = up ? Tile.Floor : Tile.Flip;
            out.groups[i] = -1;
          }
        });
        return out;
      };
      const l = fix(level);
      if (level.ceiling) l.ceiling = fix(level.ceiling);
      return parOf(l);
    };
    const allDown = fixed(false);
    const allUp = fixed(true);
    return { group: g, walls: count(g, isWall), bridges: count(g, isBridgeTile), rings: count(g, isRingTile), sluices: count(g, isGate), vents: count(g, (t) => t === Tile.Vent), allDown, allUp, moves: allDown !== base && allUp !== base };
  });
}

export const wallsText = (colors: WallColor[]) =>
  colors
    .map((c) => {
      const what = [c.walls ? `${c.walls} wall${c.walls > 1 ? 's' : ''}` : '', c.bridges ? `${c.bridges} bridge${c.bridges > 1 ? 's' : ''}` : '', c.rings ? `${c.rings} ring${c.rings > 1 ? 's' : ''}` : '', c.sluices ? `${c.sluices} sluice${c.sluices > 1 ? 's' : ''}` : '', c.vents ? `${c.vents} lava source${c.vents > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ');
      return `${COLOR[c.group] ?? `group ${c.group}`} (${what}): ${c.moves ? 'moves' : 'NEED NOT MOVE'} (down/out/open${c.vents ? '/cut' : ''} ${c.allDown ?? 'X'}, up/in/locked${c.vents ? '/pouring' : ''} ${c.allUp ?? 'X'})`;
    })
    .join(' · ');

/** Which switch this cell is, in reading order; -1 if it isn't one. */
function switchIndex(rows: string[][], x0: number, y0: number): number {
  let k = 0;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      if (!SWITCH_CHARS.includes(rows[y][x])) continue;
      if (x === x0 && y === y0) return k;
      k++;
    }
  }
  return -1;
}

/** Remove every tile the solution doesn't need, keeping par (and dropping a removed switch's group). */
export function strip(d: Draft, keep = ''): Draft {
  const rows = d.rows.map((r) => [...r]);
  let switches = [...d.switches];
  const current = () => ({ ...d, rows: rows.map((r) => r.join('')), switches });
  const par = parOf(tryLevel(current()));
  for (let changed = true; changed; ) {
    changed = false;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const c = rows[y][x];
        // A spring stays: the solver doesn't need the basin, but validation fails a current without one.
        // Lava stays too: to the block alone it's a gap, but it's what the level is made of. So do
        // crystal pieces: the `light:` line names them in reading order.
        if (c === '.' || c === 'S' || c === 'G' || c === '{' || 'YEz$`'.includes(c) || keep.includes(c) || /^-+$/.test(rows[y].join(''))) continue;
        const k = switchIndex(rows, x, y);
        const saved = [...switches];
        if (k >= 0) switches.splice(k, 1);
        rows[y][x] = '.';
        if (parOf(tryLevel(current())) === par) changed = true;
        else {
          rows[y][x] = c;
          switches = saved;
        }
      }
    }
  }
  return current();
}

/**
 * Add back tiles from the full layout to a stripped one, one at a time, keeping each only if par holds
 * and every wall color that had to move still does. Switch walls and switches stay as stripped (low
 * stone can come back: on ice, stone stops a slide where a gap drops the block). The tiles that
 * come back are wrong turns and decoys: more states, the same puzzle.
 */
export function regrow(stripped: Draft, full: Draft): Draft {
  const rows = stripped.rows.map((r) => [...r]);
  const current = () => ({ ...stripped, rows: rows.map((r) => r.join('')) });
  const base = parOf(tryLevel(current()));
  const moving = (l: Level) => wallColors(l, base).filter((c) => c.moves).map((c) => c.group).sort().join();
  const before = moving(toLevel(current()));
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const want = full.rows[y]?.[x] ?? '.';
      if (rows[y][x] !== '.' || want === '.' || want === '{' || 'HIJhij'.includes(want) || SWITCH_CHARS.includes(want)) continue;
      rows[y][x] = want;
      const l = tryLevel(current());
      if (!l || parOf(l) !== base || moving(l) !== before) rows[y][x] = '.';
    }
  }
  return current();
}

/**
 * Turn walls the puzzle doesn't need into plain floor: each wall in turn becomes floor, and stays floor
 * if par holds and every color that has to move still does. Colors are checked as a whole, so a color
 * can need its walls to move while some of its walls are clutter; this removes those.
 */
export function plainWalls(d: Draft): Draft {
  const rows = d.rows.map((r) => [...r]);
  const current = () => ({ ...d, rows: rows.map((r) => r.join('')) });
  const base = parOf(tryLevel(current()));
  const moving = (l: Level) => wallColors(l, base).filter((c) => c.moves).map((c) => c.group).sort().join();
  const before = moving(toLevel(current()));
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const c = rows[y][x];
      if (!'HIJhij'.includes(c)) continue;
      rows[y][x] = '#';
      const l = tryLevel(current());
      if (!l || parOf(l) !== base || moving(l) !== before) rows[y][x] = c;
    }
  }
  return current();
}

/**
 * Turn floor into planks wherever the level still solves at the same par or longer, in reading order,
 * on the cells `where` allows. A search fills a plank field with floor, since floor adds states; this
 * keeps only the stones the puzzle needs to stand on (wind-18).
 */
export function plankify(d: Draft, where: (x: number, y: number) => boolean = () => true): Draft {
  const rows = d.rows.map((r) => [...r]);
  const current = () => ({ ...d, rows: rows.map((r) => r.join('')) });
  const base = parOf(tryLevel(d));
  if (base === null) return d;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      if (rows[y][x] !== '#' || !where(x, y)) continue;
      rows[y][x] = 'f';
      const par = parOf(tryLevel(current()));
      if (par === null || par < base) rows[y][x] = '#';
    }
  }
  return current();
}

/**
 * Drop plain tiles (floor, ice, planks) the block can never touch in any reachable state: decoys only
 * count if a player can wander onto them. Keeps par; one-layer levels only.
 */
export function dropUnreachable(d: Draft): Draft {
  const level = tryLevel(d);
  if (!level || level.ceiling) return d;
  const ex = explore(level);
  const touched = new Set<string>();
  for (const { state } of ex.nodes.values()) for (const [x, y] of blockCells(state.block)) touched.add(`${x},${y}`);
  const rows = d.rows.map((r) => [...r]);
  rows.forEach((r, y) => r.forEach((c, x) => {
    if ('#~f'.includes(c) && !touched.has(`${x},${y}`)) r[x] = '.';
  }));
  const out = { ...d, rows: rows.map((r) => r.join('')) };
  return parOf(tryLevel(out)) === parOf(level) ? out : d;
}

/** The same board seen from the other side: rows reversed, up and down belts and pads swapped, switches re-ordered. */
export function flipNS(d: Draft): Draft {
  if (d.rows.some((r) => /^-{3,}/.test(r))) return d; // Two-layer levels keep their layout.
  const light = d.light ? flipLight(d.rows, d.light) : undefined;
  if (light === null) return d;
  const groupAt = new Map<string, number>();
  let k = 0;
  d.rows.forEach((r, y) => [...r].forEach((c, x) => SWITCH_CHARS.includes(c) && groupAt.set(`${x},${y}`, d.switches[k++] ?? 0)));
  const h = d.rows.length;
  const gateAt = new Map<string, number>();
  let g = 0;
  d.rows.forEach((r, y) => [...r].forEach((c, x) => c === '{' && gateAt.set(`${x},${y}`, d.gates?.[g++] ?? 0)));
  const lampAt = new Map<string, Lamp>();
  let m = 0;
  d.rows.forEach((r, y) => [...r].forEach((c, x) => c === '*' && lampAt.set(`${x},${y}`, d.lamps?.[m++] ?? { color: 0, timer: 6 })));
  const rows = [...d.rows].reverse().map((r) => r.replace(/[v^UDAV]/g, (c) => ({ v: '^', '^': 'v', U: 'D', D: 'U', A: 'V', V: 'A' })[c]!));
  const switches: number[] = [];
  const gates: number[] = [];
  const lamps: Lamp[] = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (SWITCH_CHARS.includes(c)) switches.push(groupAt.get(`${x},${h - 1 - y}`)!);
    if (c === '{') gates.push(gateAt.get(`${x},${h - 1 - y}`)!);
    if (c === '*') lamps.push(lampAt.get(`${x},${h - 1 - y}`)!);
  }));
  // Water's flow line goes in reading order too, and its north and south swap (it was left as it was until
  // cay-18's search, 2026-11-29, so make dropped every flipped water candidate as invalid).
  let flows = d.flows;
  if (d.flows?.length) {
    const level = tryLevel(d);
    if (!level) return d;
    const words = formatFlows(level).split(' ');
    const flowAt = new Map<string, string>();
    let w = 0;
    level.tiles.forEach((t, i) => {
      if (t === Tile.Water || t === Tile.Arch || t === Tile.SluiceUp || t === Tile.SluiceDown || t === Tile.Vent || (t === Tile.Lava && lavaOf(level.groups[i]).dir !== 4)) flowAt.set(`${i % level.width},${Math.floor(i / level.width)}`, words[w++]);
    });
    const flipped: string[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < level.width; x++) {
      const word = flowAt.get(`${x},${h - 1 - y}`);
      if (word) flipped.push(word.replace(/^[v^]/, (c) => (c === 'v' ? '^' : 'v')));
    }
    flows = parseFlows(flipped.join(' '));
  }
  return { ...d, rows, switches, ...(d.gates ? { gates } : {}), ...(d.lamps ? { lamps } : {}), ...(flows ? { flows } : {}), ...(light ? { light } : {}) };
}

/**
 * What a wall hides from the opening camera, which looks north: a wall that can stand raised hides the
 * one or two tiles directly north of it. Lists the switches, belts, pads, rings, shape switches, the
 * goal, and the mine's crate, hatch, mines and stones it hides.
 */
export function hidden(level: Level): string[] {
  const pressed = switchGroups(level);
  const tall = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= level.width || y >= level.height) return false;
    const i = y * level.width + x;
    // The mine's cracked walls stand nearly as tall as a raised wall (1.6).
    return (isWall(level.tiles[i]) && pressed.has(level.groups[i])) || level.tiles[i] === Tile.Cracked;
  };
  const name: Partial<Record<Tile, string>> = {
    [Tile.SoftSwitch]: 'switch', [Tile.HeavySwitch]: 'heavy switch', [Tile.ExtraHeavy]: 'star switch', [Tile.Conveyor]: 'belt',
    [Tile.Pad]: 'pad', [Tile.Flip]: 'ring', [Tile.FlipLocked]: 'locked ring', [Tile.Door]: 'tube', [Tile.ShapeSwitch]: 'shape switch', [Tile.Goal]: 'goal',
    // Splatter Studio: a hidden tray, water, gate or splitter hides a color or a split from the player.
    [Tile.Tray]: 'tray', [Tile.Wash]: 'water', [Tile.Gate]: 'gate', [Tile.Splitter]: 'splitter',
    // The Chasm: a dark tile hidden while lit is a tile the player never gets to memorize
    // (hollow-13's first platforms sat behind its tube line).
    [Tile.Dark]: 'dark tile', [Tile.Lamp]: 'light', [Tile.HoldSwitch]: 'held switch',
    // The mine: a fuse hidden is a blast the player can't plan.
    [Tile.Fuse]: 'fuse switch', [Tile.Slinger]: 'slinger', [Tile.Dispenser]: 'dispense button', [Tile.Crank]: 'turn button', [Tile.Portal]: 'portal ring', [Tile.Seedling]: 'seedling', [Tile.Charge]: 'charge',
    // The crystal world: a beam reads from its pieces.
    [Tile.Emitter]: 'emitter', [Tile.Receiver]: 'receiver', [Tile.Mirror]: 'mirror', [Tile.Prism]: 'prism',
  };
  const out: string[] = [];
  /** Whether a wall one or two tiles south hides the piece at x,y (and says so). */
  const behindWall = (x: number, y: number, what: string): boolean => {
    for (const dy of [1, 2]) {
      if (!tall(x, y + dy)) continue;
      const j = (y + dy) * level.width + x;
      const wall = level.tiles[j] === Tile.Cracked ? 'cracked wall' : `${COLOR[level.groups[j]] ?? ''} wall`;
      out.push(`${what} at ${x},${y} is behind the ${wall} at ${x},${y + dy}`);
      return true;
    }
    return false;
  };
  // The mine's crate, its hatch, its mines, and stones aren't tiles but places, and hide just the same
  // (the user, 2026-12-20, on How To Play's Mines and Buried pieces: "the feature shouldn't be hidden").
  if (level.bomb) behindWall(level.bomb.x, level.bomb.y, level.bombEmpty ? 'hatch' : 'crate');
  for (const m of level.mines ?? []) behindWall(m.x, m.y, 'mine');
  for (const s of level.stones ?? []) behindWall(s.x, s.y, 'stone');
  // A hedge or a grown seedling's hides the tile right behind it: a gap to cross there (ground on both
  // sides, or straight beyond) can't be read as one (Let It Sleep's second build, the user, 2026-12-25: "the bush is hiding it").
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= level.width || y >= level.height ? Tile.Empty : level.tiles[y * level.width + x]);
  level.tiles.forEach((t, i) => {
    const [x, y] = [i % level.width, Math.floor(i / level.width)];
    if (t !== Tile.Hedge || y < 1 || at(x, y - 1) !== Tile.Empty) return;
    const ground = (a: number, b: number) => at(a, b) !== Tile.Empty;
    if ((ground(x - 1, y - 1) && ground(x + 1, y - 1)) || ground(x, y - 2)) out.push(`gap at ${x},${y - 1} is behind the hedge at ${x},${y}`);
  });
  const lit = level.tiles.includes(Tile.Emitter);
  level.tiles.forEach((t, i) => {
    // In a light level a moving wall is a shutter for the beam: one right behind another color's can't be
    // seen to rise or sink (Shutter's own shutter hid behind the blue door, crystallab-03's first build).
    const south = i + level.width;
    if (lit && isWall(t) && tall(i % level.width, Math.floor(i / level.width)) && isWall(level.tiles[south]) && level.groups[south] !== level.groups[i]) {
      behindWall(i % level.width, Math.floor(i / level.width), `${COLOR[level.groups[i]] ?? ''} wall`);
    }
    const what = name[t];
    if (!what) return;
    const [x, y] = [i % level.width, Math.floor(i / level.width)];
    const color = isSwitch(t) ? `${COLOR[level.groups[i]] ?? ''} ` : '';
    if (behindWall(x, y, `${color}${what}`)) return;
    // A hedge standing from the start hides the tile right behind it (Hedge Your Bets' seedling, 2026-12-25).
    if (level.tiles[south] === Tile.Hedge) {
      out.push(`${color}${what} at ${x},${y} is behind the hedge at ${x},${y + 1}`);
      return;
    }
    // A glass tube is about as tall as a wall. The camera looks north from the board's middle, so off
    // centre it looks a little sideways: a tube just south, or one south and one tile toward the middle,
    // covers the tile (toy-15's cube switch hid behind the south line's end). Tubes behind tubes are fine,
    // and so are belts: a belt line reads by its continuation (toy-14's lines run behind its rungs).
    if (t === Tile.Door || t === Tile.Conveyor) return;
    const mid = (level.width - 1) / 2;
    const xs = x === mid ? [x] : [x, x + (x < mid ? 1 : -1)];
    const tube = xs.find((tx) => tx >= 0 && tx < level.width && y + 1 < level.height && level.tiles[(y + 1) * level.width + tx] === Tile.Door);
    if (tube !== undefined) out.push(`${color}${what} at ${x},${y} is behind the tube at ${tube},${y + 1}`);
  });
  return out;
}

/** Warnings about a draft: the mistakes that cost the most rounds of solving and diagnosing. */
/**
 * Two floors draw at the same cells, so the other floor's pieces show through: on the ceiling, the
 * ground's bridges under the ceiling's switch field made it unreadable (hollow-20's first build). A
 * cell where both floors have a visible piece (anything but floor, dark floor, a flip ring or the
 * goal) is an overlap; rings and landings that line up for a flip are the point, so rings don't count.
 */
export function floorOverlaps(l: Level): string[] {
  if (!l.ceiling) return [];
  const plain = new Set([Tile.Empty, Tile.Floor, Tile.Dark, Tile.Flip, Tile.FlipLocked, Tile.Goal]);
  const cells: string[] = [];
  l.tiles.forEach((t, i) => {
    const u = l.ceiling!.tiles[i];
    if (!plain.has(t) && !plain.has(u)) cells.push(`${i % l.width},${Math.floor(i / l.width)}`);
  });
  return cells.length ? [`WARN: ${cells.length} cells have pieces on both floors (${cells.slice(0, 6).join(' ')}${cells.length > 6 ? ' ...' : ''}): the other floor shows through, so keep each floor's pieces off the other's cells`] : [];
}

/** How many separate things of a color walls and bridges make: touching tiles of one kind count once. */
function pieces(l: Level, group: number): number {
  const kind = (i: number) => (l.groups[i] !== group ? null : isWall(l.tiles[i]) ? 'wall' : isBridgeTile(l.tiles[i]) ? 'bridge' : null);
  const seen = new Set<number>();
  let n = 0;
  l.tiles.forEach((_, start) => {
    const k = kind(start);
    if (!k || seen.has(start)) return;
    n++;
    const queue = [start];
    while (queue.length) {
      const i = queue.pop()!;
      if (seen.has(i)) continue;
      seen.add(i);
      const x = i % l.width;
      if (x > 0 && kind(i - 1) === k) queue.push(i - 1);
      if (x < l.width - 1 && kind(i + 1) === k) queue.push(i + 1);
      if (kind(i - l.width) === k) queue.push(i - l.width);
      if (kind(i + l.width) === k) queue.push(i + l.width);
    }
  });
  return n;
}

export function lint(d: Draft): string[] {
  const out: string[] = [];
  const level = tryLevel(d);
  if (!level) {
    try {
      toLevel(d);
    } catch (e) {
      return [`does not parse: ${(e as Error).message}`];
    }
  }
  const l = level!;
  // Board size: past the largest boards played so far (23x5 star-08, 20x13 wind-08), the camera pulls
  // back too far. First Glade's later levels also keep to 15x11 (11-15) and 17x11 (16-20), but long thin
  // boards past that played fine elsewhere, so only the outer bound is a warning.
  if (l.width > 23 || l.height > 13) out.push(`WARN: ${l.width}x${l.height} is bigger than any board played so far (23 wide, 13 tall): the camera pulls back too far`);
  // Depth costs more than width: the camera looks north at an angle, so a deep board pulls it back
  // further. star-20's first fresh build (13 deep) looked too small to the user; star-17 (9 deep) framed well.
  else if (l.height > 10) out.push(`WARN: ${l.height} rows deep: the camera pulls back until the board looks small (aim for 10 or fewer; star-17 is 9)`);
  out.push(...floorOverlaps(l));
  // Switches, in the reading order that `switches:` follows.
  const list: string[] = [];
  let count = 0;
  d.rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (!SWITCH_CHARS.includes(c)) return;
    const g = d.switches[count++] ?? 0;
    list.push(`${c}@${x},${y}→${COLOR[g] ?? g}`);
  }));
  if (list.length) out.push(`switches in reading order: ${list.join(' ')}`);
  if (d.switches.length && d.switches.length !== count) {
    out.push(`WARN: ${count} switches but the switches line lists ${d.switches.length} groups${count > d.switches.length ? ': the rest default to orange' : ''}`);
  }
  // Colors with nothing to press them, and switches with nothing to move.
  const pressed = switchGroups(l);
  // Both floors: a color's walls and bridges move together wherever they are.
  const floors = [l, ...(l.ceiling ? [l.ceiling] : [])];
  const allTiles = floors.flatMap((f) => f.tiles);
  const allGroups = floors.flatMap((f) => f.groups);
  // Lava: a source whose color nothing presses, and the world's limits on what one press can do.
  const vents = l.tiles.flatMap((t, i) => (t === Tile.Vent ? [{ x: i % l.width, y: Math.floor(i / l.width), ...lavaOf(l.groups[i]) }] : []));
  for (const v of vents) {
    if (v.color === null) continue;
    const name = COLOR[v.color] ?? v.color;
    if (!pressed.has(v.color)) out.push(`WARN: the lava source at ${v.x},${v.y} is ${name} but no ${name} switch works it${v.startsOn ? ': use @ in the flow line' : ', so it never pours'}`);
    else out.push(`the lava source at ${v.x},${v.y} is ${name}, starting ${v.startsOn ? 'pouring' : 'cut'}`);
  }
  if (vents.filter((v) => v.color !== null).length > 2) out.push(`WARN: ${vents.filter((v) => v.color !== null).length} lava streams that switches work: at most 2 per level`);
  for (const g of new Set(vents.map((v) => v.color))) {
    // Walls and bridges side by side move as one piece; each source is one thing too.
    const things = g === null ? 0 : vents.filter((v) => v.color === g).length + pieces(l, g);
    if (things > 2) out.push(`WARN: ${COLOR[g!] ?? g} changes ${things} things at once: at most 2, so a press can be followed`);
  }
  const colored = (t: Tile, g: number) => isWall(t) || t === Tile.Bridge || t === Tile.BridgeReversed || ((t === Tile.Flip || t === Tile.FlipLocked) && g >= 0);
  const moved = new Set(allTiles.flatMap((t, i) => (colored(t, allGroups[i]) ? [allGroups[i]] : [])));
  for (const g of moved) if (!pressed.has(g) && allTiles.some((t, i) => (t === Tile.Bridge || t === Tile.BridgeReversed) && allGroups[i] === g)) out.push(`WARN: ${COLOR[g] ?? g} bridges have no switch: they never move`);
  for (const g of moved) if (!pressed.has(g) && allTiles.some((t, i) => isWall(t) && allGroups[i] === g)) out.push(`note: ${COLOR[g] ?? g} walls have no switch: they're low stone that never moves`);
  // Gates need the primaries their color is made of, from trays or the start paint, or nothing can pass.
  const have = new Set<number>([...l.tiles.flatMap((t, i) => (t === Tile.Tray ? [l.groups[i]] : [])), ...((l.startPaint ?? []) as number[])]);
  const needs: Record<number, number[]> = { 1: [1], 2: [2], 3: [3], 4: [1, 2], 5: [1, 3], 6: [2, 3] };
  for (const c of new Set(l.tiles.flatMap((t, i) => (t === Tile.Gate ? [l.groups[i]] : [])))) {
    const missing = (needs[c] ?? []).filter((p) => !have.has(p) && !have.has(c));
    if (missing.length) out.push(`WARN: a ${PAINT_NAMES[c]} gate, but no ${missing.map((p) => PAINT_NAMES[p]).join(' or ')} tray (or start in it): nothing can pass it`);
  }
  // Splitters: the second cube needs a floor on the marked side, and appears there without pressing anything.
  l.tiles.forEach((t, i) => {
    if (t !== Tile.Splitter) return;
    const [x, y] = [i % l.width, Math.floor(i / l.width)];
    const { dx, dy } = DIR_DELTA[DIRS[l.groups[i]]];
    const [sx, sy] = [x + dx, y + dy];
    const side = sx >= 0 && sy >= 0 && sx < l.width && sy < l.height ? l.tiles[sy * l.width + sx] : Tile.Empty;
    if (side === Tile.Empty) out.push(`WARN: the splitter at ${x},${y} splits ${DIRS[l.groups[i]]} onto nothing: it can never split`);
    else if (side === Tile.SoftSwitch || side === Tile.HeavySwitch) out.push(`WARN: the splitter at ${x},${y} puts its second cube on a switch at ${sx},${sy}, which a split never presses: it reads as if it should`);
    else if (isWall(side)) out.push(`NOTE: the splitter at ${x},${y} splits onto a wall at ${sx},${sy}: it splits only while that wall is down`);
  });
  // Rings in a switch color, which a press opens or locks, and walls over rings, which validation refuses.
  if (l.ceiling) {
    for (const layer of [0, 1]) {
      const here = layerView(l, layer);
      const there = layerView(l, 1 - layer);
      here.tiles.forEach((t, i) => {
        if (t !== Tile.Flip && t !== Tile.FlipLocked) return;
        const [x, y, g] = [i % l.width, Math.floor(i / l.width), here.groups[i]];
        const where = `the ring at ${x},${y} on the ${layer ? 'ceiling' : 'ground'}`;
        if (isWall(there.tiles[i])) out.push(`WARN: ${where} has a wall over it on the other floor: move one, walls and rings can't share a cell`);
        if (g < 0) return;
        const starts = t === Tile.FlipLocked ? 'locked' : 'open';
        if (!pressed.has(g)) out.push(t === Tile.FlipLocked ? `WARN: ${where} is locked and no ${COLOR[g] ?? g} switch opens it: it's decoration that visibly does nothing` : `note: ${where} is ${COLOR[g] ?? g} but no switch locks it: use + instead`);
        else out.push(`${where} is ${COLOR[g] ?? g}, starting ${starts}`);
      });
    }
  }
  // A belt pushing at a wall, with solid ground behind it: the block can lie across the two and roll
  // straight onto the wall's tile, skipping the ride.
  l.tiles.forEach((t, i) => {
    if (t !== Tile.Conveyor || l.groups[i] >= 4) return;
    const [x, y] = [i % l.width, Math.floor(i / l.width)];
    const { dx, dy } = DIR_DELTA[DIRS[l.groups[i]]];
    const at = (cx: number, cy: number) => (cx < 0 || cy < 0 || cx >= l.width || cy >= l.height ? Tile.Empty : l.tiles[cy * l.width + cx]);
    if (at(x + dx, y + dy) === Tile.Empty) out.push(`note: the belt at ${x},${y} pushes off into nothing (${x + dx},${y + dy}): fine as a trap, wrong if it should carry you somewhere`);
    const behind = at(x - dx, y - dy);
    const sameBelt = behind === Tile.Conveyor && l.groups[(y - dy) * l.width + (x - dx)] === l.groups[i];
    if (isWall(at(x + dx, y + dy)) && behind !== Tile.Empty && !sameBelt) {
      out.push(`WARN: the belt at ${x},${y} pushes at a wall with floor behind it (${x - dx},${y - dy}): lying across the two skips the ride`);
    }
  });
  // Pads aimed at walls. A wall on a landing stops a fling or a hop along the pads short, standing on
  // the tile before it; on a sideways hop's landing it makes the block fall.
  const moving = switchGroups(l);
  l.tiles.forEach((t, i) => {
    if (t !== Tile.Pad) return;
    const [x, y] = [i % l.width, Math.floor(i / l.width)];
    for (const o of ['S', 'X', 'Y'] as const) {
      const b = { x, y, o };
      const dir = padArrow(l, b);
      if (!dir) continue;
      const land = flight(b, dir);
      const wall = blockCells(land).find(([cx, cy]) => cx >= 0 && cy >= 0 && cx < l.width && cy < l.height && isWall(l.tiles[cy * l.width + cx]));
      if (!wall) continue;
      const g = l.groups[wall[1] * l.width + wall[0]];
      const name = `${moving.has(g) ? COLOR[g] ?? `group ${g}` : 'fixed'} wall at ${wall[0]},${wall[1]}`;
      const what = o === 'S' ? 'fling' : 'hop';
      const r = landing(l, { block: b, bridges: l.bridgesOn ^ (wallUp(l.tiles[wall[1] * l.width + wall[0]], g, l.bridgesOn, l.bridgesOn) ? 0 : 1 << g), layer: 0 }, b, dir);
      if (r.crashed) out.push(`WARN: a sideways hop from ${cellsOf(b)} lands on the ${name}: the block falls while it's up`);
      else if (!isSolid(l, r.to.x, r.to.y, ~0)) out.push(`WARN: a ${what} from ${cellsOf(b)} stopped short by the ${name} has nothing to stand on at ${r.to.x},${r.to.y}`);
      else out.push(`${what} from ${cellsOf(b)}: the ${name} stops it on ${r.to.x},${r.to.y} while up`);
    }
  });
  // The goal has to take a standing block: one only ever reached lying is a parity problem.
  const goal = findGoal(l);
  if (!goal) out.push('WARN: no goal (G)');
  if (!d.rows.some((r) => r.includes('S'))) out.push('WARN: no start (S)');
  if (goal && !solve(l)) {
    const ex = explore(l, 100_000);
    // Unsolvable, so any state covering the goal has the block lying across it.
    const lying = [...ex.nodes.values()].some(
      ({ state }) => (state.layer ?? 0) === goal.layer && blockCells(state.block).some(([x, y]) => x === goal.x && y === goal.y),
    );
    const near = closest(l, ex);
    if (lying) out.push(`WARN: the goal at ${goal.x},${goal.y} is only ever reached lying: move it a tile along the way the block arrives`);
    else if (near?.block.o === 'S' && near.dist === 1) out.push(`WARN: unsolvable, but the block stands right next to the goal at ${near.block.x},${near.block.y}: try the goal there`);
    else out.push(`WARN: unsolvable (closest: ${near ? `${near.dist} tiles from the goal` : 'nowhere'}): run analyze for the diagnosis`);
  }
  out.push(...idleSpecials(l));
  out.push(...lightLint(l));
  out.push(...idleStreams(l));
  out.push(...mineLint(l));
  out.push(...crystalLint(l, COLOR));
  out.push(...plateLint(l));
  out.push(...portalLint(l));
  out.push(...seedLint(l));
  out.push(...beltLint(l));
  return out;
}

/**
 * Belts that never push and pads that never fire, from any position the block can reach: decoration
 * a player can see does nothing (wind-20's first build had a belt on the start island it only ever
 * rolled across lying, half on it). A push or flight into a fall still counts: that's a trap. One-layer
 * levels only; a big level is explored up to a limit, and then nothing is reported.
 */
export function idleSpecials(l: Level): string[] {
  if (l.ceiling) return [];
  const ex = explore(l, 100_000);
  if (ex.truncated) return [];
  const acted = new Set<string>();
  // Cells the block (or the idle cube) rests on in some reachable state: a tray there painted it, a gate there let it through.
  const covered = new Set<string>();
  // Held-switch leaks (Counterweight, 2026-11-29): the block resting on a held switch rolls straight onto
  // a wall of that switch's color, which waits under it, so nothing else ever has to hold the switch.
  const leaks = new Map<string, string>();
  const w = l.width;
  const heldAt = (i: number) => (l.tiles[i] === Tile.HoldSwitch ? l.groups[i] : -1);
  for (const { state } of ex.nodes.values()) {
    blockCells(state.block).forEach(([x, y]) => covered.add(`${x},${y}`));
    if (state.other) covered.add(`${state.other.x},${state.other.y}`);
    const holding = blockCells(state.block).flatMap(([x, y]) => (heldAt(y * w + x) >= 0 ? [[x, y, heldAt(y * w + x)]] : []));
    for (const { result } of successors(l, state)) {
      if (holding.length && result.outcome === 'ok') {
        for (const [hx, hy, g] of holding) {
          if (leaks.has(`${hx},${hy}`)) continue;
          const onto = blockCells(result.state.block).find(([x, y]) => isWall(l.tiles[y * w + x]) && l.groups[y * w + x] === g);
          if (onto) leaks.set(`${hx},${hy}`, `NOTE: the block can hold the held switch at ${hx},${hy} itself and roll onto its ${COLOR[g] ?? g} wall at ${onto[0]},${onto[1]}, which waits under it: no stone or idle cube has to hold it there (fine if meant)`);
        }
      }
      for (const m of result.motions) {
        if (m.kind === 'push' || m.kind === 'fly') blockCells(m.from).forEach(([x, y]) => acted.add(`${x},${y}`));
      }
      // The cube left on the splitter is the idle one.
      if (result.split && result.state.other) acted.add(`${result.state.other.x},${result.state.other.y}`);
      // A stone counts by where it started: stones are alike, so any nudge from its first cell is that stone's.
      if (result.nudged) acted.add(`stone ${result.nudged.from.x},${result.nudged.from.y}`);
      // A low arch acts where something rides under it or a standing block is held against it.
      for (const m of result.motions) if (m.kind === 'ride') rideCells(m.from, m.to).forEach(([x, y]) => acted.add(`arch ${x},${y}`));
      result.held?.forEach((h) => acted.add(`arch ${h.x},${h.y}`));
    }
  }
  const out: string[] = [...leaks.values()];
  // A stone the block can never stand beside and nudge is a rock in the way, or scenery.
  for (const c of l.stones ?? []) {
    if (acted.has(`stone ${c.x},${c.y}`)) continue;
    const release = weightReleased(l, c);
    out.push(release ?? `WARN: the stone at ${c.x},${c.y} is never nudged from any position the block can reach: a standing block has to get beside it`);
  }
  l.tiles.forEach((t, i) => {
    const [x, y] = [i % l.width, Math.floor(i / l.width)];
    if (t === Tile.Arch && !acted.has(`arch ${x},${y}`)) out.push(`WARN: nothing ever rides under the low arch at ${x},${y} or is held against it, from any position the block can reach`);
    if (t === Tile.Splitter && !acted.has(`${x},${y}`)) out.push(`WARN: the splitter at ${x},${y} never splits from any position the block can reach`);
    if ((t === Tile.Tray || t === Tile.Gate || t === Tile.Wash) && !covered.has(`${x},${y}`)) out.push(`WARN: the ${t === Tile.Tray ? 'tray' : t === Tile.Wash ? 'wash' : 'gate'} at ${x},${y} is never ${t === Tile.Gate ? 'passed' : 'rested on'} from any position the block can reach`);
    if (t !== Tile.Conveyor && t !== Tile.Pad) return;
    if (!acted.has(`${x},${y}`)) out.push(`WARN: the ${t === Tile.Conveyor ? 'belt' : 'pad'} at ${x},${y} never ${t === Tile.Conveyor ? 'pushes' : 'fires'} from any position the block can reach: it's decoration that visibly does nothing`);
  });
  return out;
}

export interface LightReport {
  /** Rolls that came to rest on a dark tile with its light out, and the turns among them. */
  dark: number;
  turns: number;
  /** Rolls onto dark tiles while lit: a crossing that needs no memory. */
  lit: number;
  /** Dark steps onto tiles never lit before: the route asks for a guess. */
  unseen: number;
  /** Rolls that ended with a held switch held, and how many times one was let go. */
  holds: number;
  releases: number;
}

/**
 * The Chasm's numbers for a solution (par can't measure memory): steps and turns in the dark, dark
 * tiles crossed lit, steps onto tiles never shown, and how the held switches were used. Null for a
 * level with no dark tiles or held switches.
 */
export function lightReport(level: Level, steps: Move[]): LightReport | null {
  const holdsHere = level.tiles.includes(Tile.HoldSwitch) || !!level.ceiling?.tiles.includes(Tile.HoldSwitch);
  if (!hasLights(level) && !holdsHere) return null;
  const start = initialState(level);
  let state = start;
  const played: Played[] = [];
  let holds = 0;
  let releases = 0;
  let wasHeld = 0;
  for (const m of steps) {
    state = play(level, state, m).state;
    played.push({ state, roll: m !== 'swap' });
    const held = heldSwitches(level, state).length;
    if (m !== 'swap' && held) holds++;
    if (held < wasHeld) releases++;
    wasHeld = held;
  }
  const d = darkSteps(level, start, played, steps);
  return { dark: d.steps, turns: d.turns, lit: d.litCrossings, unseen: d.unseen, holds, releases };
}

/** One line for analyze and make. */
export function lightText(r: LightReport): string {
  return `dark ${r.dark} steps, ${r.turns} turns  crossed lit ${r.lit}${r.unseen ? `  UNSEEN ${r.unseen}` : ''}  held ${r.holds} rolls, let go ${r.releases}×`;
}

/**
 * A stone that starts on a held switch (`\\`, Sinkhole) out of the block's reach on a charge's island: a weight
 * only the drop lets go of. A note saying which charge, or null when the cell isn't that.
 */
function weightReleased(l: Level, c: { x: number; y: number }): string | null {
  const i = c.y * l.width + c.x;
  if (l.tiles[i] !== Tile.HoldSwitch || !l.stones?.some((s) => s.x === c.x && s.y === c.y)) return null;
  const charge = (l.charges ?? []).find((ch) => widestIsland(l, ch).includes(i));
  if (!charge) return null;
  return `note: the stone on the held switch at ${c.x},${c.y} is out of reach: it holds ${COLOR[l.groups[i]] ?? l.groups[i]} until the charge at ${charge.x},${charge.y} drops its island`;
}

/**
 * Lint for the Chasm: the validator's color rules, light switches and held switches nothing can rest
 * on, and on a solvable draft, a route that steps on dark tiles never shown (a guess) or crosses every
 * dark tile lit (no memory at all).
 */
export function lightLint(l: Level): string[] {
  const out = lightErrors(l).map((e) => `WARN: ${e}`);
  const lamps = lampsOf(l);
  const holds = l.tiles.flatMap((t, i) => (t === Tile.HoldSwitch ? [{ x: i % l.width, y: Math.floor(i / l.width) }] : []));
  if (!lamps.length && !holds.length) return out;
  lamps.forEach((m) => out.push(`light switch at ${m.x},${m.y}${m.layer ? '↑' : ''}: ${COLOR[m.color]}, ${m.timer ? `${m.timer} moves` : 'held'}`));
  if (!l.ceiling) {
    const ex = explore(l, 100_000);
    if (!ex.truncated) {
      const covered = new Set<string>();
      for (const { state } of ex.nodes.values()) {
        blockCells(state.block).forEach(([x, y]) => covered.add(`${x},${y}`));
        if (state.other) covered.add(`${state.other.x},${state.other.y}`);
      }
      for (const m of lamps) if (!covered.has(`${m.x},${m.y}`)) out.push(`WARN: the light switch at ${m.x},${m.y} is never rested on from any position the block can reach`);
      for (const h of holds) if (!covered.has(`${h.x},${h.y}`) && !weightReleased(l, h)) out.push(`WARN: the held switch at ${h.x},${h.y} is never rested on from any position the block can reach`);
    }
  }
  const sol = solve(l);
  const r = sol && lightReport(l, sol.steps);
  if (r && hasLights(l)) {
    if (r.unseen) out.push(`WARN: the best route steps on dark tiles ${r.unseen}× before they were ever lit: par asks for a guess, so put the light on the way`);
    if (!r.dark && r.lit) out.push('WARN: the best route crosses every dark tile lit: nothing to remember');
  }
  return out;
}

/** A design-file template's `?` cells as floor and `%` cells as ice: the most open version of it. */
export function openTemplate(rows: string[]): string[] {
  return rows.map((r) => r.replace(/\?/g, '#').replace(/%/g, '~'));
}

/**
 * How often the solution presses a switch and presses it again within two moves: a press undone straight
 * away, which only repositions the block and reads as arbitrary (Ice Cave's first version had one).
 */
export function quickRepresses(level: Level, moves: Dir[]): number {
  let state = initialState(level);
  const last = new Map<string, number>();
  let count = 0;
  moves.forEach((d, i) => {
    const r = step(level, state, d);
    for (const c of r.pressed) {
      const k = `${c.x},${c.y}`;
      if (last.has(k) && i - last.get(k)! <= 2) count++;
      last.set(k, i);
    }
    state = r.state;
  });
  return count;
}

export interface Report {
  par: number;
  states: number;
  deadEnds: number;
  reachable: number;
  uses: string[];
  pushes: number;
  /** Par with ice, belts, pads and rings as plain floor: how much the mechanics add. */
  floorPar: number | null;
  moves: string;
  walls: WallColor[];
  hidden: string[];
  /** Presses undone within two moves (see quickRepresses). */
  represses: number;
  /** The Chasm's numbers, for levels with dark tiles or held switches. */
  lights: LightReport | null;
  /** Uses in the order played (`usesInOrder`), for ordered wants. */
  order: string[];
  /** The mine's shots and reloads (`shotsText`), empty for other levels. */
  shots: string;
}

const LETTER = { up: 'U', down: 'D', left: 'L', right: 'R' } as const;

/**
 * Every use along a solution in the order played, one entry per use per move: the moves' water and mine uses
 * (ice, pads, flips and shapes are counted whole-solution elsewhere, so they have no order here).
 */
export function usesInOrder(level: Level, steps: Move[]): string[] {
  const seq: string[] = [];
  let st = initialState(level);
  for (const m of steps) {
    const r = play(level, st, m);
    seq.push(...waterUses(level, st, r), ...mineUses(level, st, r), ...lightUses(level, st, r), ...plateUses(level, st, r), ...portalUses(r), ...beltUses(level, st, r), ...seedUses(level, r));
    st = r.state;
  }
  return seq;
}

/**
 * Whether a solution has a wanted use. `a>b` asks for an order (2026-12-20, for Artillery's "tunnel first, then
 * park"): some `b` comes after the first `a`, in `usesInOrder`; anything else just has to be among `uses`.
 */
export function wantMet(want: string, uses: string[], seq: string[]): boolean {
  if (!want.includes('>')) return uses.includes(want);
  const [a, b] = want.split('>').map((w) => w.trim());
  const first = seq.indexOf(a);
  return first >= 0 && seq.lastIndexOf(b) > first;
}

/** Everything the tools say about a solvable draft, in one place. */
export function report(d: Draft): Report | null {
  const level = tryLevel(d);
  const sol = level && solve(level);
  if (!level || !sol) return null;
  const ex = explore(level);
  const ice = iceUses(level, sol.steps);
  const floorRows = d.rows.map((r) => (/^-{3,}/.test(r) ? r : r.replace(/[~^v<>UDLR+]/g, '#')));
  return {
    par: sol.moves.length,
    states: sol.explored,
    deadEnds: ex.nodes.size - ex.canWin.size,
    reachable: ex.nodes.size,
    uses: [...ice.uses, ...padUses(level, sol.steps), ...flipUses(level, sol.steps), ...shapeUses(level, sol.steps), ...lavaWork(level, sol.steps), ...mineWork(level, sol.steps), ...lightWork(level, sol.steps)],
    pushes: ice.pushes,
    floorPar: parOf(tryLevel({ ...d, rows: floorRows })),
    moves: sol.moves.map((m) => LETTER[m]).join(''),
    walls: wallColors(level, sol.moves.length),
    hidden: hidden(level),
    represses: quickRepresses(level, sol.moves),
    lights: lightReport(level, sol.steps),
    order: usesInOrder(level, sol.steps),
    shots: shotsText(crateShots(level, sol.steps)),
  };
}

/** The light's uses along a solution. */
function lightWork(level: Level, steps: Move[]): string[] {
  const uses = new Set<string>();
  let st = initialState(level);
  for (const m of steps) {
    const r = play(level, st, m);
    lightUses(level, st, r).forEach((u) => uses.add(u));
    plateUses(level, st, r).forEach((u) => uses.add(u));
    portalUses(r).forEach((u) => uses.add(u));
    seedUses(level, r).forEach((u) => uses.add(u));
    beltUses(level, st, r).forEach((u) => uses.add(u));
    st = r.state;
  }
  return [...uses];
}

/** The `!paint` and `!gates` option lines for a design block (empty strings when unused). */
export function paintOpts(paint?: [Paint, Paint], gates: number[] = []): string[] {
  return [
    paint ? `!paint ${PAINT_NAMES[paint[0]]} ${PAINT_NAMES[paint[1]]}` : '',
    gates.length ? `!gates ${gates.map((g) => PAINT_NAMES[g]).join(' ')}` : '',
  ];
}

/** A design block for analyze, sim and search. */
export function block(name: string, d: Draft): string {
  const opts = [
    d.switches.length ? `!switches ${d.switches.join(' ')}` : '',
    d.on.length ? `!on ${d.on.join(' ')}` : '',
    d.shape !== 2 ? `!shape ${d.shape === 1 ? 'cube' : 'tall'}` : '',
    ...paintOpts(d.paint, d.gates),
    d.lamps?.length ? `!lamps ${d.lamps.map((l) => `${l.timer || 'held'}${l.color ? `/${l.color}` : ''}`).join(' ')}` : '',
    d.flows?.length ? `!flow ${formatFlows(toLevel(d))}` : '',
    d.ash ? `!ash ${d.ash}` : '',
    d.buried ? `!buried ${d.buried}` : '',
    d.light ? `!light ${d.light}` : '',
  ];
  return [`@${name}`, ...opts.filter(Boolean), ...d.rows].join('\n');
}

/** Print rows back from a parsed level, so every row has the full width. */
export const normalize = (d: Draft): Draft => ({ ...d, rows: formatLevel(toLevel(d)).split('\n') });

/** Floor tiles and bridges the level doesn't need: with one taken away, it's still solved in par. */
export function spareTiles(d: Draft): { x: number; y: number }[] {
  const par = parOf(toLevel(d));
  if (par === null) return [];
  return d.rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => {
      if (!'#0123'.includes(c)) return [];
      const without = parOf(toLevel({ ...d, rows: d.rows.map((r, j) => (j === y ? `${r.slice(0, x)}.${r.slice(x + 1)}` : r)) }));
      return without !== null && without <= par ? [{ x, y }] : [];
    }),
  );
}
