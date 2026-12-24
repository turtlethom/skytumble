// Slotted templates for `sweep` (see sweep.ts for the format): parse, lay out one combination, check it.
import { blockCells, initialState, play } from '../../src/game/rules';
import { reachStats, solve } from '../../src/game/solver';
import { Level, Tile } from '../../src/game/types';
import { archPars, heldFloor, parOf, wallColors, waterUses } from './checks';
import { build, parseBlock } from './block';

export interface Slot {
  name: string;
  kind: 'cell' | 'place' | 'flowat';
  cells: [number, number][];
  choices: string[];
  /** `!place`: what the cells left over take (undefined keeps the template's tile). */
  rest?: string;
}

export interface Template {
  name: string;
  /** Option lines other than slots and `!flow`, kept as they are. */
  opts: string[];
  rows: string[];
  /** The template's own water tiles' flow tokens, by `x,y`. */
  flow: Map<string, string>;
  slots: Slot[];
}

function parseCells(text: string): [number, number][] {
  return text.split('+').flatMap((part) => {
    const m = /^(\d+)(?:-(\d+))?,(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) throw new Error(`expected cells like 4,2 or 4-7,1-3, got '${part}'`);
    const [x0, x1, y0, y1] = [+m[1], +(m[2] ?? m[1]), +m[3], +(m[4] ?? m[3])];
    const out: [number, number][] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
  });
}

/** Water and lava tiles, and slingers, with an entry in the flow line, in reading order (sweep once dropped a slinger's). */
const waterCells = (rows: string[]) => rows.flatMap((r, y) => [...r].flatMap((c, x) => ('_$El'.includes(c) ? [`${x},${y}`] : [])));

/** A flow line's words, one per water tile: `<*7` repeats, a last `v*` fills the rest. */
function expandFlow(text: string, count: number): string[] {
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => {
    const m = /^(.+)\*(\d+)$/.exec(w);
    return m ? Array<string>(Number(m[2])).fill(m[1]) : [w];
  });
  const last = words[words.length - 1];
  if (last && last.length > 1 && last.endsWith('*')) {
    words.pop();
    while (words.length < count) words.push(last.slice(0, -1));
  }
  return words;
}

export function parseTemplate(text: string): Template {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#!'));
  const name = lines.find((l) => l.startsWith('@'))?.slice(1).trim() ?? 'sweep';
  const slots: Slot[] = [];
  const opts: string[] = [];
  let flowText = '';
  for (const l of lines.filter((l) => l.startsWith('!'))) {
    const w = l.split(/\s+/);
    if (w[0] === '!cell') slots.push({ name: w[1], kind: 'cell', cells: parseCells(w[2]), choices: w.slice(3) });
    else if (w[0] === '!flowat') slots.push({ name: w[1], kind: 'flowat', cells: parseCells(w[2]), choices: w.slice(3) });
    else if (w[0] === '!place') {
      const e = w.indexOf('else');
      const spots = w.slice(3, e < 0 ? undefined : e);
      const cells = spots.filter((s) => s !== 'none').map((s) => parseCells(s)[0]);
      // A choice per spot: its index into `cells`, or `none`.
      const choices = spots.map((s) => (s === 'none' ? 'none' : String(cells.findIndex(([x, y]) => `${x},${y}` === s))));
      slots.push({ name: w[1], kind: 'place', cells, choices: choices.map((c) => `${w[2]}${c}`), ...(e >= 0 ? { rest: w[e + 1] } : {}) });
    } else if (w[0] === '!flow') flowText = l.slice(6);
    else opts.push(l);
  }
  for (const s of slots) if (!s.choices.length) throw new Error(`slot '${s.name}' has no choices`);
  const rows = lines.filter((l) => !l.startsWith('!') && !l.startsWith('@')).map((r) => r.replace(/\?/g, '#'));
  // The flow line covers the water tiles no `!flowat` names, in reading order.
  const named = new Set(slots.filter((s) => s.kind === 'flowat').map((s) => s.cells.join(',')));
  const water = waterCells(rows).filter((c) => !named.has(c));
  const words = expandFlow(flowText, water.length);
  if (water.length && words.length !== water.length) throw new Error(`the flow line has ${words.length} entries for ${water.length} water tiles`);
  return { name, opts, rows, flow: new Map(water.map((c, i) => [c, words[i]])), slots };
}

/** How many layouts a template makes. */
export const layoutCount = (t: Template) => t.slots.reduce((n, s) => n * s.choices.length, 1);

/** Layout number `k`: each slot's choice index, the first slot changing slowest. */
function choicesOf(t: Template, k: number): number[] {
  const out: number[] = [];
  for (let i = t.slots.length - 1; i >= 0; i--) {
    out[i] = k % t.slots[i].choices.length;
    k = Math.floor(k / t.slots[i].choices.length);
  }
  return out;
}

/** Layout number `k` as a design block (name, options, flow, rows), or null if two slots clash. */
export function layout(t: Template, k: number): { name: string; lines: string[] } | null {
  const pick = choicesOf(t, k);
  const width = Math.max(...t.rows.map((r) => r.length));
  const grid = t.rows.map((r) => [...r.padEnd(width, '.')]);
  const set = new Map<string, string>();
  const flowAt = new Map<string, string>();
  const put = (x: number, y: number, c: string) => {
    const key = `${x},${y}`;
    if (set.has(key) && set.get(key) !== c) return false;
    set.set(key, c);
    if (y >= grid.length || x >= width) return false;
    grid[y][x] = c;
    return true;
  };
  const label: string[] = [];
  for (let i = 0; i < t.slots.length; i++) {
    const s = t.slots[i];
    const c = s.choices[pick[i]];
    if (s.kind === 'cell') {
      for (const [x, y] of s.cells) if (!put(x, y, c)) return null;
      label.push(`${s.name}=${c}`);
    } else if (s.kind === 'flowat') {
      flowAt.set(`${s.cells[0][0]},${s.cells[0][1]}`, c);
      label.push(`${s.name}=${c}`);
    } else {
      const at = c.slice(1) === 'none' ? -1 : Number(c.slice(1));
      for (let j = 0; j < s.cells.length; j++) {
        const [x, y] = s.cells[j];
        if (j === at) {
          if (!put(x, y, c[0])) return null;
        } else if (s.rest !== undefined && !put(x, y, s.rest)) return null;
      }
      label.push(`${s.name}=${at < 0 ? 'none' : s.cells[at].join(',')}`);
    }
  }
  const rows = grid.map((r) => r.join(''));
  const flow = waterCells(rows).map((c) => flowAt.get(c) ?? t.flow.get(c));
  if (flow.some((f) => f === undefined)) return null;
  const name = label.join(' ');
  return { name, lines: [`@ ${name}`, ...t.opts, ...(flow.length ? [`!flow ${flow.join(' ')}`] : []), ...rows] };
}

export interface Holds {
  /** The held switch's cell. */
  at: string;
  block: number;
  stone: number;
  idle: number;
}

/** Who rests on each held switch, move by move, along a solution: the block, a stone, the idle cube. */
export function holders(level: Level, steps: Parameters<typeof play>[2][]): { holds: Holds[]; nudges: number; lodged: number; lost: number; wet: string[] } {
  const w = level.width;
  const cells = level.tiles.flatMap((t, i) => (t === Tile.HoldSwitch ? [i] : []));
  const holds = cells.map((i) => ({ at: `${i % w},${Math.floor(i / w)}`, block: 0, stone: 0, idle: 0 }));
  let s = initialState(level);
  let [nudges, lodged, lost] = [0, 0, 0];
  const wet = new Set<string>();
  for (const m of steps) {
    const r = play(level, s, m);
    waterUses(level, s, r).forEach((u) => wet.add(u));
    s = r.state;
    if (r.nudged) nudges++;
    if (r.nudged?.lodged) lodged++;
    if (r.nudged?.lost) lost++;
    const on = new Set(blockCells(s.block).map(([x, y]) => y * w + x));
    cells.forEach((c, j) => {
      if (on.has(c)) holds[j].block++;
      if (s.stones?.includes(c)) holds[j].stone++;
      if (s.other && s.other.y * w + s.other.x === c) holds[j].idle++;
    });
  }
  return { holds, nudges, lodged, lost, wet: [...wet] };
}

/** Distinct held switches a stone rested on along the solution (2 or more: the stone made a trip). */
function stoneSwitches(level: Level, steps: Parameters<typeof play>[2][]): number {
  const cells = new Set(level.tiles.flatMap((t, i) => (t === Tile.HoldSwitch ? [i] : [])));
  const seen = new Set<number>();
  let s = initialState(level);
  for (const m of steps) {
    s = play(level, s, m).state;
    for (const c of s.stones ?? []) if (cells.has(c)) seen.add(c);
  }
  return seen.size;
}

export interface Result {
  k: number;
  name: string;
  par: number;
  states: number;
  dead: number;
  nudges: number;
  /** Stones the solution lodges in the water (floor from then on), and loses over an edge. */
  lodged: number;
  lost: number;
  /** Water moves only holding allows: `water nudge`, `brace` (see waterUses). */
  wet: string[];
  holds: Holds[];
  /** Distinct held switches a stone rested on. */
  stoneSwitches: number;
  /** Switch colors whose pieces have to move, of all that have a switch. */
  wallsMoving: number;
  wallsTotal: number;
  /** Par without stones / with held switches as floor (null unsolvable); undefined when there are none. */
  noStones?: number | null;
  heldFloor?: number | null;
  /** Each arch made plain water on its own: its cell and the par then (undefined: not checked). */
  archPars?: { at: string; par: number | null }[];
  moves: string;
}

/**
 * Layout `k` solved and checked, or null if it doesn't parse, can't be solved in par lo-hi, or fails a
 * WANT filter. The cheap numbers come first and filter as they go; states are explored last, only for
 * layouts that pass.
 */
export function check(t: Template, k: number, limit: number, lo: number, hi: number, want: string[] = [], tally?: { solvable: number }): Result | null {
  const lay = layout(t, k);
  if (!lay) return null;
  let level: Level;
  try {
    const p = parseBlock(lay.lines);
    level = build(p.rows, p.switches, p.on, p.shape, p.paint, p.gates, p.lamps, p.flows, p.ash, p.buried, p.light);
  } catch {
    return null;
  }
  const sol = solve(level);
  if (!sol || sol.moves.length < lo || sol.moves.length > hi) return null;
  const par = sol.moves.length;
  if (tally) tally.solvable++;
  const { holds, nudges, lodged, lost, wet } = holders(level, sol.steps);
  const r: Result = {
    k,
    name: lay.name,
    par,
    states: 0,
    dead: 0,
    nudges,
    lodged,
    lost,
    wet,
    holds,
    stoneSwitches: stoneSwitches(level, sol.steps),
    wallsMoving: 0,
    wallsTotal: 0,
    moves: sol.steps.map((m) => (m === 'swap' ? 'T' : m[0].toUpperCase())).join(''),
  };
  if (!wanted(r, want.filter((w) => CHEAP.some((c) => w.startsWith(c))))) return null;
  const wc = wallColors(level, par);
  r.wallsMoving = wc.filter((c) => c.moves).length;
  r.wallsTotal = wc.length;
  if (level.stones?.length) r.noStones = parOf({ ...level, stones: [] });
  const hf = heldFloor(level);
  if (hf) r.heldFloor = parOf(hf);
  if (want.some((w) => w.startsWith('arches'))) r.archPars = archPars(level).map((a) => ({ at: `${a.x},${a.y}`, par: a.par }));
  if (!wanted(r, want)) return null;
  const rs = reachStats(level, limit);
  r.states = rs.states;
  r.dead = rs.dead;
  return r;
}

/** Filters that need only the solution's replay, checked before the costlier ones. */
const CHEAP = ['block-holds', 'stone-holds', 'both-hold', 'round', 'nudges:', 'lodges', 'water-nudge', 'brace', 'under-arch', 'arch-hold'];

/** Whether a result passes every WANT filter. */
export function wanted(r: Result, want: string[]): boolean {
  const block = r.holds.reduce((n, h) => n + h.block, 0);
  const stone = r.holds.reduce((n, h) => n + h.stone, 0);
  return want.every((w) => {
    if (w === 'walls') return r.wallsMoving === r.wallsTotal && r.wallsTotal > 0;
    if (w === 'stones') return r.noStones !== undefined && r.noStones !== r.par;
    if (w === 'held') return r.heldFloor !== undefined && r.heldFloor !== r.par;
    if (w === 'block-holds') return block > 0;
    if (w === 'stone-holds') return stone > 0;
    if (w === 'both-hold') return block > 0 && stone > 0;
    if (w === 'round') return r.stoneSwitches >= 2;
    if (w.startsWith('nudges:')) return r.nudges >= Number(w.slice(7));
    if (w === 'lodges') return r.lodged > 0;
    if (w === 'water-nudge') return r.wet.includes('water nudge');
    if (w === 'brace') return r.wet.includes('brace');
    if (w === 'under-arch') return r.wet.includes('under arch');
    if (w === 'arch-hold') return r.wet.includes('arch hold');
    // arches: each arch, made plain water, changes par; arches:N: makes it unsolvable or N moves longer.
    if (w === 'arches') return !!r.archPars?.length && r.archPars.every((a) => a.par !== r.par);
    if (w.startsWith('arches:')) return !!r.archPars?.length && r.archPars.every((a) => a.par === null || a.par >= r.par + Number(w.slice(7)));
    throw new Error(`unknown WANT '${w}' (walls, stones, held, block-holds, stone-holds, both-hold, round, nudges:N, lodges, water-nudge, brace, under-arch, arch-hold, arches, arches:N)`);
  });
}

export function summary(r: Result, alike = 0): string {
  const holds = r.holds.map((h) => `O@${h.at} b${h.block} s${h.stone}${h.idle ? ` i${h.idle}` : ''}`).join(', ');
  const need = [
    r.noStones !== undefined ? `stones ${r.noStones === r.par ? 'NOT needed' : 'needed'}` : '',
    r.heldFloor !== undefined ? `held ${r.heldFloor === r.par ? 'NOT needed' : 'needed'}` : '',
    r.archPars ? `arches→water ${r.archPars.map((a) => `${a.at} ${a.par ?? 'unsolvable'}`).join(' · ')}` : '',
  ].filter(Boolean);
  return [
    `${r.name}${alike ? `  (+${alike} alike)` : ''}`,
    `   par ${r.par}  states ${r.states}  dead ends ${r.dead}  nudges ${r.nudges}${r.lodged ? `  lodged ${r.lodged}` : ''}${r.lost ? `  lost ${r.lost}` : ''}${r.wet?.length ? `  ${r.wet.join(', ')}` : ''}  walls ${r.wallsMoving}/${r.wallsTotal} move${need.length ? `  ${need.join(', ')}` : ''}`,
    ...(holds ? [`   holds: ${holds}`] : []),
    `   moves: ${r.moves}`,
  ].join('\n');
}

/** Best first, with layouts that play the same (same moves and numbers) collapsed into the first. */
export function rank(results: Result[], by = 'states'): { r: Result; alike: number }[] {
  const score = (r: Result) => (by === 'par' ? -r.par * 1e6 + r.states : by === 'dense' ? r.states / r.par : r.states * 1e3 - r.par);
  const groups = new Map<string, { r: Result; alike: number }>();
  for (const r of [...results].sort((a, b) => score(b) - score(a) || a.k - b.k)) {
    const key = `${r.moves} ${r.states} ${r.dead}`;
    const g = groups.get(key);
    if (g) g.alike++;
    else groups.set(key, { r, alike: 0 });
  }
  return [...groups.values()];
}

