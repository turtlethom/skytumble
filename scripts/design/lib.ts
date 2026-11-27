// Shared helpers for the level-design tools in this folder.
import { existsSync, readFileSync } from 'node:fs';
import { Flow, Lamp, formatFlows, formatLamps, formatLevel, parseFlows, parseLamps, parseLevel } from '../../src/game/ascii';
import { blockCells, initialState, play } from '../../src/game/rules';
import { Block, DIR_DELTA, Dir, Level, Move, PAINT_NAMES, Paint, Tile } from '../../src/game/types';
import { parseColors, parsePaint } from '../../src/levels/format';
import { switchOrder } from './checks';
export { paintOpts } from './checks';

/**
 * A design block: grid rows plus optional option lines.
 *   @name          label for output
 *   !switches 0 1  switch target groups in reading order
 *   !on 1          bridge groups that start extended
 *   !shape cube    the shape the block starts in (cube, normal, tall)
 *   !paint red     the block's paint at the start (a color, or two words: bottom then top)
 *   !gates red purple  gate colors in reading order
 *   !lamps 6 held/1    light switches in reading order (a timer or `held`, then `/color`)
 *   !flow > > v o >H   each water tile's flow in reading order (`o` an eddy, `>H` a sluice gate)
 */
export function parseBlock(lines: string[]): { rows: string[]; switches: number[]; on: number[]; shape: number; paint?: [Paint, Paint]; gates?: number[]; lamps?: Lamp[]; flows?: Flow[] } {
  const opt = (k: string) =>
    (lines.find((l) => l.startsWith(`!${k} `)) ?? '').split(/\s+/).slice(1).filter(Boolean).map(Number);
  const shapeWord = (lines.find((l) => l.startsWith('!shape ')) ?? '!shape normal').split(/\s+/)[1];
  const shape = { cube: 1, normal: 2, tall: 3 }[shapeWord] ?? 2;
  const paint = parsePaint((lines.find((l) => l.startsWith('!paint ')) ?? '').slice(7)) ?? undefined;
  const gates = parseColors((lines.find((l) => l.startsWith('!gates ')) ?? '').slice(7));
  const lamps = parseLamps((lines.find((l) => l.startsWith('!lamps ')) ?? '').slice(7));
  const flows = parseFlows((lines.find((l) => l.startsWith('!flow ')) ?? '').slice(6));
  return { rows: lines.filter((l) => !l.startsWith('!') && !l.startsWith('@')), switches: opt('switches'), on: opt('on'), shape, ...(paint ? { paint } : {}), ...(gates.length ? { gates } : {}), ...(lamps.length ? { lamps } : {}), ...(flows.length ? { flows } : {}) };
}

export function build(rows: string[], switches: number[], on: number[], shape = 2, paint?: [Paint, Paint], gates: number[] = [], lamps: Lamp[] = [], flows: Flow[] = []): Level {
  const level = parseLevel(rows, switches, on.reduce((mask, g) => mask | (1 << g), 0), shape, gates, lamps, flows);
  if (paint) level.startPaint = paint;
  return level;
}

/** Where a layer's row sits in the level text: the ceiling follows the ground and a `---` line. */
export const textRow = (level: Level, layer: number, y: number) => (layer ? level.height + 1 + y : y);

/**
 * Cells the block covers anywhere along a solution, including tiles passed mid-slide (not mid-flight),
 * as `x,row` keys in the level text's coordinates (see textRow).
 */
export function touched(level: Level, moves: Move[]): Set<string> {
  const seen = new Set<string>();
  let layer = 0;
  const mark = (b: { x: number; y: number; o: 'S' | 'X' | 'Y' }) =>
    blockCells(b).forEach(([x, y]) => seen.add(`${x},${textRow(level, layer, y)}`));
  let s = initialState(level);
  mark(s.block);
  for (const d of moves) {
    const r = play(level, s, d);
    mark(r.rolled);
    // A split's second cube appears on the splitter's side: that tile is used too.
    if (r.split) mark({ ...r.split, o: 'S' });
    // Bumping a wall or a hedge is using it, though the block never rests there.
    if (r.bumped) seen.add(`${r.bumped.x},${textRow(level, layer, r.bumped.y)}`);
    // A nudged stone uses the tile it left and the one it slid onto (a switch it presses there).
    if (r.nudged) for (const c of [r.nudged.from, r.nudged.to]) seen.add(`${c.x},${textRow(level, layer, c.y)}`);
    for (const m of [...r.motions, ...(r.splitRide ?? []), ...(r.idleRide ?? [])]) {
      // Flights pass over everything: only take-off and landing touch tiles. A flip changes layer.
      if (m.kind === 'fly' || m.kind === 'flip') {
        mark(m.from);
        if (m.kind === 'flip') layer = 1 - layer;
        mark(m.to);
        continue;
      }
      const { dx, dy } = DIR_DELTA[m.dir];
      for (let b = m.from; ; b = { ...b, x: b.x + dx, y: b.y + dy }) {
        mark(b);
        if (b.x === m.to.x && b.y === m.to.y) break;
      }
    }
    s = r.state;
  }
  return seen;
}

/** A level to work on, from a design file or from the chapters. */
export interface Design {
  name: string;
  rows: string[];
  switches: number[];
  on: number[];
  level: Level;
}

/**
 * Load designs from `arg`: a design file (blocks separated by blank lines, see parseBlock), or a
 * handmade level id (`wind-06`), or an id prefix (`wind-`) for a whole chapter.
 */
export async function loadDesigns(arg: string): Promise<Design[]> {
  if (existsSync(arg)) {
    return readFileSync(arg, 'utf8')
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((block, i) => {
        const lines = block.split('\n');
        const parsed = parseBlock(lines);
        const { switches, on, shape, paint, gates, lamps, flows } = parsed;
        // A template reads as its most open version (`?` floor, `%` ice), as lint reads it, so the
        // diagnosis lint points to works on the same file.
        const rows = parsed.rows.map((r) => r.replace(/\?/g, '#').replace(/%/g, '~'));
        const name = lines.find((l) => l.startsWith('@'))?.slice(1) ?? `#${i + 1}`;
        const level = build(rows, switches, on, shape, paint, gates, lamps, flows);
        // Re-print the rows from the parsed level so every layer is full height and width, and the
        // ceiling starts where textRow expects it.
        return { name, rows: formatLevel(level).split('\n'), switches, on, level };
      });
  }
  // Imported lazily: the chapters pull in Vite's ?raw imports, which only vite-node understands.
  const { HANDMADE } = await import('../../src/levels');
  const exact = HANDMADE.filter((h) => h.id === arg);
  const found = exact.length ? exact : HANDMADE.filter((h) => h.id.startsWith(arg));
  if (!found.length) throw new Error(`'${arg}' is neither a file nor a level id`);
  return found.map((h) => fromLevel(h.id, h.level));
}

/** The design-block view of a parsed level (rows, switch groups in reading order, bridges on). */
export function fromLevel(name: string, level: Level): Design {
  const switches = switchOrder(level);
  const on = [...Array(10).keys()].filter((g) => (level.bridgesOn >> g) & 1);
  return { name, rows: formatLevel(level).split('\n'), switches, on, level };
}

/** Print a design as a block that analyze.ts, sim.ts and search.ts read back. */
export function designBlock(d: Design): string {
  const shape = { 1: '!shape cube', 3: '!shape tall' }[d.level.startShape ?? 2] ?? '';
  const paint = d.level.startPaint ? `!paint ${PAINT_NAMES[d.level.startPaint[0]]} ${PAINT_NAMES[d.level.startPaint[1]]}` : '';
  const gateColors = d.level.tiles.flatMap((t, i) => (t === Tile.Gate ? [PAINT_NAMES[d.level.groups[i]]] : []));
  const gates = gateColors.length ? `!gates ${gateColors.join(' ')}` : '';
  const lamps = formatLamps(d.level);
  const flow = formatFlows(d.level);
  const opts = [d.switches.length ? `!switches ${d.switches.join(' ')}` : '', d.on.length ? `!on ${d.on.join(' ')}` : '', shape, paint, gates, lamps ? `!lamps ${lamps}` : '', flow ? `!flow ${flow}` : ''];
  return [`@${d.name}`, ...opts.filter(Boolean), ...d.rows].join('\n');
}

/** Parse moves written as letters (`RRDL`, spaces allowed, `T` a swap after a split) or full words (`right,down,swap`). */
export function parseMoves(text: string): Move[] {
  const words: Record<string, Move> = { U: 'up', D: 'down', L: 'left', R: 'right', T: 'swap', S: 'swap' };
  const parts = text.includes(',') ? text.split(',') : [...text.replace(/\s+/g, '')];
  return parts.map((p) => {
    const d = words[p.trim()[0]?.toUpperCase()];
    if (!d) throw new Error(`Bad move '${p}': use U D L R, or T for a swap`);
    return d;
  });
}

/**
 * The block's paint in a trace: `g/p` for a two-color block (lying: halves in cell order; standing:
 * bottom/top), `g` for a cube, '' while unpainted. · is an unpainted half.
 */
export function paintText(s: { block: Block; paint?: [Paint, Paint]; other?: unknown; otherPaint?: Paint }): string {
  const c = (p: Paint) => '·rbypogm'[p];
  const mine = s.paint ? (s.block.n === 1 ? c(s.paint[0]) : `${c(s.paint[0])}/${c(s.paint[1])}`) : '';
  const idle = s.other && s.otherPaint ? ` idle ${c(s.otherPaint)}` : '';
  return mine || idle ? ` ${mine || '·'}${idle}` : '';
}

/** Short text for a step's motions: `push-left→(9,4) fly-left→(3,4)`. */
/** A move's stone events for traces: `NUDGE(3,1→3,2)`, `NUDGE(3,1→LOST)`, `SANK(5,2)`. */
export function stoneText(r: { nudged?: { from: { x: number; y: number }; to: { x: number; y: number }; lost: boolean; ride?: unknown[]; lodged?: boolean }; sank?: { x: number; y: number }[] }): string {
  const n = r.nudged
    ? `NUDGE(${r.nudged.from.x},${r.nudged.from.y}→${r.nudged.lost ? 'LOST' : `${r.nudged.to.x},${r.nudged.to.y}`}${r.nudged.ride ? ' rode' : ''}${r.nudged.lodged ? ' LODGED' : ''})`
    : '';
  const sank = (r.sank ?? []).map((c) => `SANK(${c.x},${c.y})`).join(' ');
  return [n, sank].filter(Boolean).join(' ');
}

export function describeMotions(motions: { kind: string; dir: Dir; to: Block }[]): string {
  return motions.map((m) => `${m.kind}-${m.dir}→(${m.to.x},${m.to.y})`).join(' ');
}
