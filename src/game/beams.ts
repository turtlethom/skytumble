// The crystal world's light (World 11, settled 2026-12-21; DESIGN.md *World 11: the crystal world*).
// Light is worked out from where things stand, like held switches, so it adds nothing to the state.
import { blockCells, blockLength, groupAt, isSluice, isWall, sluiceUp, tileAt, wallUp } from './rules';
import { Block, DIR_DELTA, DIRS, Level, Tile } from './types';

/** A straight run of a beam, in cell coordinates (a cell's center is its x, y), for drawing. */
export interface BeamRun {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** A merged beam, out of a prism's point. */
  strong: boolean;
  /** It leaves the map: drawn fading out past the edge. */
  edge: boolean;
  /** The run it comes out of (an index into `Light.runs`, always an earlier one), or -1 straight from an emitter. */
  by: number;
}

export interface Light {
  runs: BeamRun[];
  /** Switch colors whose receiver a beam reaches, a bit per color. */
  lit: number;
  /** Cells (y × width + x) of the receivers a beam reaches. */
  litCells: number[];
  /** Cells of the prisms merging two beams into a strong one. */
  merges: number[];
  /** Light panes a beam passes over, or reaches with a standing block on them: floor now. */
  panes: number[];
  /** Cells of the prisms splitting a beam. */
  splits: number[];
}

/** Quarter turns clockwise seen from above (north is up): up → right → down → left. */
const CW = [3, 2, 0, 1];
const CCW = [2, 3, 1, 0];
const OPPOSITE = [1, 0, 3, 2];
/** A beam going each way (an index into DIRS), turned by `/` and by `\`. */
const SLASH = [3, 2, 1, 0];
const BACKSLASH = [2, 3, 0, 1];

/** Whether this color has been switched since the start (as walls read it). */
const flipped = (color: number, bridges: number, startBridges: number) => color >= 0 && (((bridges ^ startBridges) >> color) & 1) === 1;

/** A mirror's slant now: 0 `/`, 1 `\`. */
export function mirrorSlant(group: number, bridges: number, startBridges: number): number {
  const color = (group >> 1) - 1;
  return (group & 1) ^ (flipped(color, bridges, startBridges) ? 1 : 0);
}

/** Whether an emitter shines now: one of a switch color starts dark, and shines while its color is switched (the user, 2026-12-23). */
export function emitterOn(group: number, bridges: number, startBridges: number): boolean {
  const color = (group >> 2) - 1;
  return color < 0 || flipped(color, bridges, startBridges);
}

/** The way a belt runs now (an index into DIRS): one of a switch color runs backward while its color is switched (World 11, 2026-12-24). */
export function beltWay(group: number, bridges: number, startBridges: number): number {
  return flipped((group >> 2) - 1, bridges, startBridges) ? OPPOSITE[group & 3] : group & 3;
}

/** An emitter's, mirror's, prism's or belt's switch color, or -1 for a fixed one. */
export function crystalColor(tile: Tile, group: number): number {
  if (tile === Tile.Emitter) return (group >> 2) - 1;
  if (tile === Tile.Mirror) return (group >> 1) - 1;
  if (tile === Tile.Prism) return (group >> 2) - 1;
  if (tile === Tile.Conveyor) return (group >> 2) - 1;
  return -1;
}

/** The way a prism points now (an index into DIRS). */
export function prismPoints(group: number, bridges: number, startBridges: number): number {
  const color = (group >> 2) - 1;
  return flipped(color, bridges, startBridges) ? CW[group & 3] : group & 3;
}

export function isCrystal(t: Tile): boolean {
  return t >= Tile.Emitter && t <= Tile.CrystalWall;
}

const CRYSTAL_WALLS = new WeakMap<Tile[], number[]>();
/** The cells of a level's crystal walls in reading order: each one's place here is its bit in `State.melted`. */
export function crystalWalls(level: Level): number[] {
  let cells = CRYSTAL_WALLS.get(level.tiles);
  if (!cells) CRYSTAL_WALLS.set(level.tiles, (cells = level.tiles.flatMap((t, i) => (t === Tile.CrystalWall ? [i] : []))));
  return cells;
}

/** The cells of the crystal walls a strong beam strikes. */
export function struckWalls(view: Level, light: Light): number[] {
  return light.runs.flatMap((r) => {
    if (!r.strong || r.edge) return [];
    const [x, y] = [r.x1 + Math.sign(r.x1 - r.x0) / 2, r.y1 + Math.sign(r.y1 - r.y0) / 2];
    return Number.isInteger(x) && Number.isInteger(y) && tileAt(view, x, y) === Tile.CrystalWall ? [y * view.width + x] : [];
  });
}

/** `cells` and every crystal wall joined to them edge to edge, nearest first: struck, they all go (the user, 2026-12-24: "a domino effect"). */
export function wallChain(view: Level, cells: number[]): number[] {
  const out = [...new Set(cells)];
  for (let i = 0; i < out.length; i++) {
    const [x, y] = [out[i] % view.width, Math.floor(out[i] / view.width)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = (y + dy) * view.width + x + dx;
      if (tileAt(view, x + dx, y + dy) === Tile.CrystalWall && !out.includes(c)) out.push(c);
    }
  }
  return out;
}

/** Whether a level has light panes. */
const HAS_PANES = new WeakMap<Tile[], boolean>();
export function hasPanes(level: Level): boolean {
  let has = HAS_PANES.get(level.tiles);
  if (has === undefined) HAS_PANES.set(level.tiles, (has = level.tiles.includes(Tile.Pane)));
  return has;
}

/** Whether a level has any beams to work out (cached per level). */
const HAS_LIGHT = new WeakMap<Tile[], boolean>();
export function hasLight(level: Level): boolean {
  let has = HAS_LIGHT.get(level.tiles);
  if (has === undefined) HAS_LIGHT.set(level.tiles, (has = level.tiles.includes(Tile.Emitter)));
  return has;
}

/** Switch colors a switch or a receiver works, a bit per color: a wall of any other color never moves. */
const WORKED = new WeakMap<Tile[], number>();
function workedMask(level: Level): number {
  let mask = WORKED.get(level.tiles);
  if (mask !== undefined) return mask;
  mask = 0;
  level.tiles.forEach((t, i) => (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.ExtraHeavy || t === Tile.HoldSwitch || t === Tile.Receiver) && (mask! |= 1 << level.groups[i]));
  WORKED.set(level.tiles, mask);
  return mask;
}

/**
 * Every beam on this floor: from each shining emitter in a straight line, at chest height. It passes over gaps, the floor
 * and anything low (a lying block, a cube, a stone, low stone: a wall no switch moves); a standing block, a raised wall or a crystal wall stops it at
 * its face; a receiver takes it; a mirror turns it; a prism splits it, or merges two into one strong beam. A standing
 * block turned to crystal (`gem`, the user's rules, 2026-12-24) splits a beam from any way out of both its sides; beams
 * from the west and the east at once merge, and leave to the south, the bottom of the opening view, as a strong one.
 */
export function traceLight(view: Level, block: Block, bridges: number, startBridges: number, gem = false): Light {
  const apart = trace(view, block, bridges, startBridges, gem ? 'split' : 'stop');
  if (!gem || !fedBothSides(apart, block)) return apart;
  // Merged, its two sides give nothing back: if one of the beams was its own, come round by mirrors, the merge can't hold.
  const together = trace(view, block, bridges, startBridges, 'merge');
  return fedBothSides(together, block) ? together : apart;
}

/** Whether beams reach a crystal block from the west and from the east. */
function fedBothSides(light: Light, block: Block): boolean {
  const into = (from: number) => light.runs.some((r) => !r.edge && r.y0 === block.y && r.y1 === block.y && r.x1 === block.x && Math.sign(r.x0 - r.x1) === from);
  return into(-1) && into(1);
}

/** The beams with a standing block that stops them, splits each out of its two sides, or merges the pair from west and east out to the south. */
function trace(view: Level, block: Block, bridges: number, startBridges: number, as: 'stop' | 'split' | 'merge'): Light {
  const { width, height } = view;
  const runs: BeamRun[] = [];
  const litCells: number[] = [];
  const merges: number[] = [];
  const panes: number[] = [];
  const splits: number[] = [];
  let lit = 0;
  const worked = workedMask(view);
  const standing = block.o === 'S' && blockLength(block) >= 2 ? blockCells(block)[0] : null;
  const seen = new Set<number>();
  /** Which ways beams came into each prism from its sides (bit per way), and the prisms already merging. */
  const sides = new Map<number, number>();
  const merged = new Set<number>();
  const work: { x: number; y: number; d: number; strong: boolean; by: number }[] = [];
  view.tiles.forEach((t, i) => {
    if (t === Tile.Emitter && emitterOn(view.groups[i], bridges, startBridges)) work.push({ x: i % width, y: Math.floor(i / width), d: view.groups[i] & 3, strong: false, by: -1 });
  });
  const stops = (x: number, y: number): boolean => {
    if (standing && standing[0] === x && standing[1] === y) return true;
    const t = tileAt(view, x, y);
    if (isWall(t)) return ((worked >> groupAt(view, x, y)) & 1) === 1 && wallUp(t, groupAt(view, x, y), bridges, startBridges);
    if (isSluice(t)) return sluiceUp(t, groupAt(view, x, y), bridges, startBridges);
    return t === Tile.CrystalWall || t === Tile.Emitter;
  };
  while (work.length) {
    const beam = work.pop()!;
    const key = ((beam.y * width + beam.x) * 4 + beam.d) * 2 + (beam.strong ? 1 : 0);
    if (seen.has(key)) continue;
    seen.add(key);
    const { dx, dy } = DIR_DELTA[DIRS[beam.d]];
    let [x, y] = [beam.x + dx, beam.y + dy];
    const run = (x1: number, y1: number, edge = false) => runs.push({ x0: beam.x, y0: beam.y, x1, y1, strong: beam.strong, edge, by: beam.by });
    for (;;) {
      if (x < 0 || y < 0 || x >= width || y >= height) {
        run(x - dx / 2, y - dy / 2, true);
        break;
      }
      if (tileAt(view, x, y) === Tile.Pane && !panes.includes(y * width + x)) panes.push(y * width + x);
      if (as !== 'stop' && standing && standing[0] === x && standing[1] === y) {
        run(x, y);
        const cell = y * width + x;
        const by = runs.length - 1;
        if (as === 'split' || beam.d < 2) {
          if (!splits.includes(cell)) splits.push(cell);
          work.push({ x, y, d: CW[beam.d], strong: beam.strong, by }, { x, y, d: CCW[beam.d], strong: beam.strong, by });
        } else if (!merged.has(cell)) {
          // The first of the two to come in carries the merged beam (the pair is certain: `traceLight`).
          merged.add(cell);
          merges.push(cell);
          work.push({ x, y, d: 1, strong: true, by });
        }
        break;
      }
      if (stops(x, y)) {
        run(x - dx / 2, y - dy / 2);
        break;
      }
      const t = tileAt(view, x, y);
      const g = groupAt(view, x, y);
      const cell = y * width + x;
      if (t === Tile.Receiver) {
        run(x, y);
        lit |= 1 << g;
        if (!litCells.includes(cell)) litCells.push(cell);
        break;
      }
      if (t === Tile.Mirror) {
        run(x, y);
        const d = (mirrorSlant(g, bridges, startBridges) ? BACKSLASH : SLASH)[beam.d];
        work.push({ x, y, d, strong: beam.strong, by: runs.length - 1 });
        break;
      }
      if (t === Tile.Prism) {
        run(x, y);
        const p = prismPoints(g, bridges, startBridges);
        if (beam.d === p) {
          // Into its back: out both sides.
          if (!splits.includes(cell)) splits.push(cell);
          work.push({ x, y, d: CW[p], strong: beam.strong, by: runs.length - 1 }, { x, y, d: CCW[p], strong: beam.strong, by: runs.length - 1 });
        } else if (beam.d !== OPPOSITE[p]) {
          const from = (sides.get(cell) ?? 0) | (1 << beam.d);
          sides.set(cell, from);
          if (from === ((1 << CW[p]) | (1 << CCW[p])) && !merged.has(cell)) {
            merged.add(cell);
            merges.push(cell);
            work.push({ x, y, d: p, strong: true, by: runs.length - 1 });
          }
        }
        break;
      }
      x += dx;
      y += dy;
    }
  }
  return { runs, lit, litCells, merges, splits, panes };
}

/** Switch colors that have a receiver, a bit per color. */
const RECEIVERS = new WeakMap<Tile[], number>();
export function receiverMask(level: Level): number {
  let mask = RECEIVERS.get(level.tiles);
  if (mask !== undefined) return mask;
  mask = 0;
  level.tiles.forEach((t, i) => t === Tile.Receiver && (mask! |= 1 << level.groups[i]));
  RECEIVERS.set(level.tiles, mask);
  return mask;
}
