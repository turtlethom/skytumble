// Whole-level exploration for the design tools: every reachable state, which of them can still
// win, where each pad sends the block, and a map of where the block can get to. diagnose() turns
// it into a report that says *why* a draft is unsolvable instead of just "UNSOLVABLE".
import { blockCells, bridgeOut, findGoal, flight, initialState, isRing, isSolid, isWall, landing, layerView, successors, tileAt } from '../../src/game/rules';
import { Block, DIR_DELTA, DIRS, Dir, Level, Move, State, Tile } from '../../src/game/types';

const keyOf = (s: State) => {
  // After a split the cubes are interchangeable (a swap is free): name the pair in a fixed order.
  // Ash (moves on lava left) is part of the state, as paint is.
  const cubes = s.other ? [`${s.block.x},${s.block.y}:${s.paint?.[0] ?? 0}a${s.ash ?? 0}`, `${s.other.x},${s.other.y}:${s.otherPaint ?? 0}a${s.otherAsh ?? 0}`].sort().join('+') : '';
  const where = s.other ? cubes : `${s.block.x},${s.block.y},${s.block.o},${s.block.n ?? 2},${s.paint?.join('') ?? '00'}a${s.ash ?? 0}`;
  // The bomb's cell, and which cracked walls are open.
  const bomb = s.bomb ? `!${s.bomb.x},${s.bomb.y}` : '';
  return `${where},${s.bridges},${s.layer ?? 0},${s.hedges ?? 0}${s.stones ? `,${s.stones.join(".")}` : ""}${s.lodged ? `/${s.lodged.join(".")}` : ""}${bomb}${s.opened ? `^${s.opened}` : ''}${s.melted ? `*${s.melted}` : ''}${s.gem ? 'c' : ''}${s.blown ? `~${s.blown}` : ''}${s.dropped ? `/${s.dropped.join('.')}` : ''}`;
};
const blockKey = (b: Block, layer = 0) => `${b.x},${b.y},${b.o},${b.n ?? 2},${layer}`;

interface Node {
  state: State;
  depth: number;
  parent: string | null;
  /** The moves from the parent: a roll, or a swap and a roll. */
  move: Move[] | null;
}

export interface Exploration {
  nodes: Map<string, Node>;
  /** States from which the goal can still be reached. */
  canWin: Set<string>;
  /** Launch poses (block on pads) that fired at least once, by blockKey. */
  launched: Set<string>;
  /** True if the search stopped at the state limit. */
  truncated: boolean;
}

export function explore(level: Level, limit = 300_000): Exploration {
  const start = initialState(level);
  const nodes = new Map<string, Node>([[keyOf(start), { state: start, depth: 0, parent: null, move: null }]]);
  const preds = new Map<string, string[]>();
  const winners: string[] = [];
  const launched = new Set<string>();
  const queue = [keyOf(start)];
  let truncated = false;
  for (let head = 0; head < queue.length; head++) {
    const k = queue[head];
    const node = nodes.get(k)!;
    for (const { steps, result: r } of successors(level, node.state)) {
      let layer = node.state.layer ?? 0;
      for (const m of r.motions) {
        if (m.kind === 'fly') launched.add(blockKey(m.from, layer));
        if (m.kind === 'flip') layer = 1 - layer;
      }
      if (r.outcome === 'fall') continue;
      if (r.outcome === 'win') {
        winners.push(k);
        continue;
      }
      const nk = keyOf(r.state);
      if (!preds.has(nk)) preds.set(nk, []);
      preds.get(nk)!.push(k);
      if (nodes.has(nk)) continue;
      if (nodes.size >= limit) {
        truncated = true;
        continue;
      }
      nodes.set(nk, { state: r.state, depth: node.depth + 1, parent: k, move: steps });
      queue.push(nk);
    }
  }
  const canWin = new Set(winners);
  const back = [...winners];
  while (back.length) for (const p of preds.get(back.pop()!) ?? []) if (!canWin.has(p)) canWin.add(p), back.push(p);
  return { nodes, canWin, launched, truncated };
}

/** Moves from the start to an explored state. */
export function pathTo(ex: Exploration, key: string): Move[] {
  const chunks: Move[][] = [];
  for (let n = ex.nodes.get(key); n?.move; n = ex.nodes.get(n.parent!)) chunks.push(n.move);
  return chunks.reverse().flat();
}

const DIR_LETTER: Record<Move, string> = { up: 'U', down: 'D', left: 'L', right: 'R', swap: 'T' };
export const movesText = (moves: Move[]) => moves.map((d) => DIR_LETTER[d]).join('');

const POSE: Record<Block['o'], string> = { S: 'standing', X: 'lying along x', Y: 'lying along y' };
const SHAPE: Record<number, string> = { 1: 'cube ', 2: '', 3: 'tall block ' };
const cellsText = (b: Block) => blockCells(b).map(([x, y]) => `${x},${y}`).join(' + ');

/** The arrow pads fire with under `b`, mirroring rules.ts: standing on one, or lying fully on two that agree. */
export function padArrow(level: Level, b: Block): Dir | null {
  const cells = blockCells(b);
  if (!cells.every(([x, y]) => tileAt(level, x, y) === Tile.Pad)) return null;
  const arrows = new Set(cells.map(([x, y]) => level.groups[y * level.width + x]));
  return arrows.size === 1 ? DIRS[[...arrows][0]] : null;
}

function tileName(level: Level, x: number, y: number, bridges: number): string {
  const t = tileAt(level, x, y);
  const g = x >= 0 && y >= 0 && x < level.width && y < level.height ? level.groups[y * level.width + x] : -1;
  switch (t) {
    case Tile.Empty:
      return 'EMPTY';
    case Tile.Bridge:
    case Tile.BridgeReversed:
      return `bridge ${g} (${bridgeOut(t, g, bridges) ? 'on' : 'off'} at start)`;
    case Tile.Pad:
      return `pad ${DIRS[g]}`;
    case Tile.Conveyor:
      return `belt ${DIRS[g & 3]}${g >= 4 ? ' (light turns it)' : ''}`;
    default:
      return Tile[t].replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  }
}

/** One line per launch pose in the level: where it lands, on what, and whether play ever fires it. */
export function padReport(full: Level, ex: Exploration): string[] {
  const lines: string[] = [];
  for (const layer of full.ceiling ? [0, 1] : [0]) {
  const level = layerView(full, layer);
  const where = full.ceiling ? (layer ? 'ceiling ' : 'ground  ') : '';
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if (tileAt(level, x, y) !== Tile.Pad) continue;
      for (const o of ['S', 'X', 'Y'] as const) {
        const b: Block = { x, y, o };
        const dir = padArrow(level, b);
        if (!dir) continue;
        const land = flight(b, dir);
        const under = blockCells(land).map(([cx, cy]) => tileName(level, cx, cy, level.bridgesOn));
        const notes: string[] = [];
        if (!blockCells(land).every(([cx, cy]) => isSolid(level, cx, cy, ~0))) notes.push('✗ FALLS');
        else if (!blockCells(land).every(([cx, cy]) => isSolid(level, cx, cy, level.bridgesOn)))
          notes.push('needs a bridge on');
        if (land.o === 'S' && tileAt(level, land.x, land.y) === Tile.Fragile) notes.push('✗ BREAKS the fragile tile');
        if (land.o === 'S' && tileAt(level, land.x, land.y) === Tile.Goal) notes.push('wins');
        if (padArrow(level, land)) notes.push('chains');
        // A wall on the landing: what it does while up (it's floor while down).
        if (blockCells(land).some(([cx, cy]) => isWall(tileAt(level, cx, cy)))) {
          const raised = landing(level, { block: b, bridges: level.bridgesOn, layer }, b, dir);
          const up = landing(level, { block: b, bridges: ~level.bridgesOn, layer }, b, dir);
          const say = (r: typeof up) =>
            r.crashed ? '✗ FALLS (sideways hop onto it)' : r.hit ? `stops short, standing on ${r.to.x},${r.to.y} [${tileName(level, r.to.x, r.to.y, level.bridgesOn)}]` : 'lands on it';
          notes.push(`wall in the landing: ${say(raised)} at start${say(up) !== say(raised) ? `, ${say(up)} once its switch is pressed` : ''}`);
        }
        notes.push(ex.launched.has(blockKey(b, layer)) ? 'fired in play' : 'never fired in play');
        lines.push(
          `${where}${dir.padEnd(5)} ${POSE[o].padEnd(13)} from ${cellsText(b).padEnd(11)} → ${POSE[land.o]} on ` +
            `${cellsText(land)} [${under.join(', ')}]  ${notes.join(' · ')}`,
        );
      }
    }
  }
  }
  return lines;
}

/** One line per flip tile: whether the tile on the other side can hold the block. */
export function flipReport(full: Level): string[] {
  if (!full.ceiling) return [];
  const lines: string[] = [];
  for (const layer of [0, 1]) {
    const here = layerView(full, layer);
    const there = layerView(full, 1 - layer);
    for (let y = 0; y < full.height; y++) {
      for (let x = 0; x < full.width; x++) {
        if (!isRing(tileAt(here, x, y))) continue;
        const other = tileName(there, x, y, full.bridgesOn);
        const verdict = tileAt(there, x, y) === Tile.Empty ? '✗ FALLS into the sky' : 'lands';
        const g = here.groups[y * full.width + x];
        const lock = g < 0 ? '' : `  (group ${g} ring, starts ${tileAt(here, x, y) === Tile.FlipLocked ? 'locked' : 'open'})`;
        lines.push(`${layer ? 'ceiling' : 'ground '} flip at ${x},${y} → ${layer ? 'ground' : 'ceiling'}: ${other}  ${verdict}${lock}`);
      }
    }
  }
  return lines;
}

/**
 * The level beside a reach map: S = the block rests standing here, l = only ever lies across it,
 * - = a tile the block never rests on, . = empty. Both grids keep the level's coordinates.
 */
export function reachMap(rows: string[], full: Level, ex: Exploration): string[] {
  const standing = new Set<string>();
  const covered = new Set<string>();
  for (const { state } of ex.nodes.values()) {
    const l = state.layer ?? 0;
    for (const [x, y] of blockCells(state.block)) covered.add(`${l},${x},${y}`);
    if (state.block.o === 'S') standing.add(`${l},${state.block.x},${state.block.y}`);
  }
  const ruler = (pad: string) => pad + [...Array(full.width).keys()].map((x) => x % 10).join('');
  const out = [`${ruler('    ')}   ${ruler('')}`];
  for (const layer of full.ceiling ? [0, 1] : [0]) {
    const level = layerView(full, layer);
    if (layer) out.push('    --- ceiling');
    for (let y = 0; y < level.height; y++) {
      let reach = '';
      for (let x = 0; x < level.width; x++) {
        const k = `${layer},${x},${y}`;
        // Checked first, since a fallen hedge lets the block rest on a tile that's empty in the level.
        reach += standing.has(k) ? 'S' : covered.has(k) ? 'l' : tileAt(level, x, y) === Tile.Empty ? '.' : '-';
      }
      const text = rows[layer ? full.height + 1 + y : y] ?? '';
      out.push(`${String(y).padStart(3)} ${text.padEnd(full.width)}   ${reach}`);
    }
  }
  return out;
}

/** One line per hedge: where it would land each way, and whether that bridges anything. */
export function hedgeReport(level: Level): string[] {
  return (level.hedgeCells ?? []).map((c, i) => {
    const ways = DIRS.map((d) => {
      const [x, y] = [c.x + DIR_DELTA[d].dx, c.y + DIR_DELTA[d].dy];
      return `${d} ${tileAt(level, x, y) === Tile.Empty ? 'BRIDGES' : tileName(level, x, y, level.bridgesOn)}`;
    });
    return `${tileAt(level, c.x, c.y) === Tile.Seedling ? 'seedling' : 'hedge'} ${i} at ${c.x},${c.y}: ${ways.join(' · ')}`;
  });
}

/** The reached state nearest the goal (standing preferred, then fewest moves). */
export function closest(level: Level, ex: Exploration): { key: string; dist: number; block: Block; layer: number } | null {
  const goal = findGoal(level);
  if (!goal) return null;
  let best: { key: string; dist: number; block: Block; layer: number; score: number } | null = null;
  for (const [key, n] of ex.nodes) {
    // Being on the wrong layer counts as two tiles' extra distance.
    const off = (n.state.layer ?? 0) === goal.layer ? 0 : 2;
    const dist = off + Math.min(...blockCells(n.state.block).map(([x, y]) => Math.abs(x - goal.x) + Math.abs(y - goal.y)));
    const score = dist * 2 + (n.state.block.o === 'S' ? 0 : 1) + n.depth / 1000;
    if (!best || score < best.score) best = { key, dist, block: n.state.block, layer: n.state.layer ?? 0, score };
  }
  return best;
}

/** The full "why is this unsolvable" report. */
export function diagnose(rows: string[], level: Level, ex = explore(level)): string[] {
  const out: string[] = [];
  const masks = new Set([...ex.nodes.values()].map((n) => n.state.bridges));
  out.push(
    `reachable states ${ex.nodes.size}${ex.truncated ? ' (search cut off)' : ''} · bridge settings seen: ` +
      [...masks].map((m) => (m ? `on {${[...Array(10).keys()].filter((g) => (m >> g) & 1).join(',')}}` : 'all off')).join(' | '),
  );
  const goal = findGoal(level);
  if (!goal) out.push('no goal tile (G)');
  const near = closest(level, ex);
  if (near && goal) {
    const where = near.dist === 0 ? 'on the goal but not standing' : `${near.dist} tile${near.dist > 1 ? 's' : ''} from the goal`;
    out.push(
      `closest approach: ${SHAPE[near.block.n ?? 2]}${POSE[near.block.o]} on ${cellsText(near.block)}${level.ceiling ? (near.layer ? ' (ceiling)' : ' (ground)') : ''}, ${where}, ` +
        `after ${movesText(pathTo(ex, near.key)) || '(start)'}`,
    );
  }
  const pads = padReport(level, ex);
  if (pads.length) out.push('pads:', ...pads.map((l) => `  ${l}`));
  const flips = flipReport(level);
  if (flips.length) out.push('flips:', ...flips.map((l) => `  ${l}`));
  const hedges = hedgeReport(level);
  if (hedges.length) out.push('hedges:', ...hedges.map((l) => `  ${l}`));
  out.push('reach (S stand · l lie · - never · . empty):', ...reachMap(rows, level, ex));
  return out;
}
