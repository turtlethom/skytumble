// The crystal world's light (World 11) for the design tools: what it does along a solution, what a draft's beams
// do and never do, and the `light:` line turned over with the board.
import { crystalColor, emitterOn, hasLight, isCrystal, mirrorSlant, prismPoints, traceLight } from '../../src/game/beams';
import type { StepResult } from '../../src/game/rules';
import { isWall, play } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { Block, Level, State, Tile } from '../../src/game/types';
import { explore } from './explore';

/** A block lying off the board: it casts no shadow. */
const NOWHERE: Block = { x: -9, y: -9, o: 'X' };

const litIn = (level: Level, s: State, block = s.block) => traceLight(level, block, s.bridges, level.bridgesOn).lit;

/** The colors dark only because the block stands in their beam. */
export function shadowed(level: Level, s: State): number {
  return litIn(level, s, NOWHERE) & ~litIn(level, s);
}

/** What a move did with light: `shadow` (the block's shadow now darkens a receiver), `light` (a receiver came on), `beam on` and `beam off` (a switch worked an emitter), `mirror turn`, `prism turn`. */
export function lightUses(level: Level, before: State, r: Pick<StepResult, 'state' | 'outcome'>): string[] {
  if (!hasLight(level) || r.outcome === 'fall') return [];
  const uses: string[] = [];
  if (shadowed(level, r.state) & ~shadowed(level, before)) uses.push('shadow');
  if (litIn(level, r.state) & ~litIn(level, before)) uses.push('light');
  const on = level.bridgesOn;
  level.tiles.forEach((t, i) => {
    const g = level.groups[i];
    if (crystalColor(t, g) < 0) return;
    if (t === Tile.Emitter && emitterOn(g, before.bridges, on) !== emitterOn(g, r.state.bridges, on)) uses.push(emitterOn(g, r.state.bridges, on) ? 'beam on' : 'beam off');
    if (t === Tile.Mirror && mirrorSlant(g, before.bridges, on) !== mirrorSlant(g, r.state.bridges, on)) uses.push('mirror turn');
    if (t === Tile.Prism && prismPoints(g, before.bridges, on) !== prismPoints(g, r.state.bridges, on)) uses.push('prism turn');
  });
  return [...new Set(uses)];
}

/** For a trace: the colors lit now, and those the block's shadow keeps dark. */
export function lightState(level: Level, s: State, names: string[]): string {
  if (!hasLight(level)) return '';
  const list = (mask: number) => names.filter((_, g) => (mask >> g) & 1).join(', ');
  const [lit, shade] = [litIn(level, s), shadowed(level, s)];
  return ` lit(${list(lit) || 'none'})${shade ? ` SHADOW(${list(shade)})` : ''}`;
}

/**
 * Warnings on a draft's light: a solution that never needs a shadow or a turning piece (the light is only a
 * switch that's always on), receivers whose light never changes, and pieces no beam ever reaches.
 */
export function crystalLint(level: Level, names: string[]): string[] {
  if (!level.tiles.some(isCrystal)) return [];
  if (!hasLight(level)) return level.tiles.some((t) => isCrystal(t) && t !== Tile.CrystalWall) ? ['WARN: crystal pieces with no emitter: nothing is ever lit'] : [];
  const out: string[] = [];
  const ex = explore(level, 100_000);
  const at = (i: number) => `${i % level.width},${Math.floor(i / level.width)}`;
  const [everLit, everDark, reached] = [new Set<number>(), new Set<number>(), new Set<number>()];
  for (const { state } of ex.nodes.values()) {
    const light = traceLight(level, state.block, state.bridges, level.bridgesOn);
    light.runs.forEach((r) => reached.add(Math.round(r.y1) * level.width + Math.round(r.x1)));
    level.tiles.forEach((t, i) => t === Tile.Receiver && (light.litCells.includes(i) ? everLit : everDark).add(i));
  }
  level.tiles.forEach((t, i) => {
    const color = names[level.groups[i]] ?? level.groups[i];
    if (t === Tile.Receiver && !ex.truncated) {
      if (!everLit.has(i)) out.push(`WARN: the ${color} receiver at ${at(i)} is never lit from any position the block can reach`);
      else if (!everDark.has(i)) out.push(`WARN: the ${color} receiver at ${at(i)} is always lit: the block never changes it`);
      if (!level.tiles.some((u, j) => ((isWall(u) || u === Tile.Bridge || u === Tile.BridgeReversed) && level.groups[j] === level.groups[i]) || crystalColor(u, level.groups[j]) === level.groups[i])) out.push(`WARN: the ${color} receiver at ${at(i)} moves nothing`);
    }
    if ((t === Tile.Mirror || t === Tile.Prism) && !ex.truncated && !reached.has(i)) out.push(`WARN: no beam ever reaches the ${t === Tile.Mirror ? 'mirror' : 'prism'} at ${at(i)}`);
  });
  const sol = solve(level);
  if (sol) {
    const uses = new Set<string>();
    let s = ex.nodes.values().next().value!.state;
    if (shadowed(level, s)) uses.add('shadow');
    for (const m of sol.steps) {
      const r = play(level, s, m);
      lightUses(level, s, r).forEach((u) => uses.add(u));
      s = r.state;
    }
    if (!uses.has('shadow') && !uses.has('mirror turn') && !uses.has('prism turn') && !lightMatters(level)) out.push('WARN: the best route never casts a shadow on a receiver or turns a mirror, and the level plays the same with the light fixed on: it may as well be a fixture');
  }
  return out;
}

/** Whether par changes if every beam ran on through a standing block: a shadow in the way is a puzzle too (Sunbridge). */
export function lightMatters(level: Level): boolean {
  const par = solve(level)?.moves.length ?? null;
  // With every emitter shining, the ones a switch turns on too.
  const on = level.tiles.reduce((m, t, i) => (t === Tile.Emitter && crystalColor(t, level.groups[i]) >= 0 ? m | (1 << crystalColor(t, level.groups[i])) : m), 0);
  const lit = traceLight(level, NOWHERE, level.bridgesOn ^ on, level.bridgesOn).lit;
  const tiles = level.tiles.slice();
  const groups = level.groups.slice();
  level.tiles.forEach((t, i) => {
    if (t === Tile.Emitter) tiles[i] = Tile.CrystalWall;
    const g = level.groups[i];
    if (!((lit >> g) & 1) || !level.tiles.some((u, j) => u === Tile.Receiver && level.groups[j] === g)) return;
    if (t === Tile.Bridge) [tiles[i], groups[i]] = [Tile.Floor, -1];
    if (t === Tile.BridgeReversed) [tiles[i], groups[i]] = [Tile.Empty, -1];
    if (t === Tile.WallDown) tiles[i] = Tile.WallUp;
    if (t === Tile.WallUp) [tiles[i], groups[i]] = [Tile.Floor, -1];
  });
  return (solve({ ...level, tiles, groups })?.moves.length ?? null) !== par;
}

/** A `light:` line for the board turned over north to south; null if a turning prism is on it (its turn would run the other way). */
export function flipLight(rows: string[], light: string): string | null {
  if (/p.\d/.test(light)) return null;
  const words = light.split(/\s+/).filter(Boolean);
  const byRow = rows.map((r) => [...r].flatMap((c) => (c === '`' ? [words.shift() ?? 'w'] : [])));
  const turn: Record<string, string> = { '^': 'v', v: '^', '/': '\\', '\\': '/' };
  return byRow.reverse().flat().map((w) => w.replace(/[\^v/\\]/, (c) => turn[c])).join(' ');
}
