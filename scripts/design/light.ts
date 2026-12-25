// The crystal world's light (World 11) for the design tools: what it does along a solution, what a draft's beams
// do and never do, and the `light:` line turned over with the board.
import { beltWay, crystalColor, crystalWalls, emitterOn, hasLight, isCrystal, mirrorSlant, prismPoints, traceLight } from '../../src/game/beams';
import { lightWords } from '../../src/game/ascii';
import type { StepResult } from '../../src/game/rules';
import { blockCells, holed, initialState, isWall, play } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { Block, DIRS, Level, State, Tile } from '../../src/game/types';
import { explore } from './explore';

/** A block lying off the board: it casts no shadow. */
const NOWHERE: Block = { x: -9, y: -9, o: 'X' };

const lightIn = (level: Level, s: State, block = s.block) => traceLight(holed(level, s), block, s.bridges, level.bridgesOn, s.gem);
const litIn = (level: Level, s: State, block = s.block) => lightIn(level, s, block).lit;

/** The colors dark only because the block stands in their beam. */
export function shadowed(level: Level, s: State): number {
  return litIn(level, s, NOWHERE) & ~litIn(level, s);
}

/** What a move did with light: `shadow` (the block's shadow now darkens a receiver), `light` (a receiver came on), `beam on` and `beam off` (a switch worked an emitter), `mirror turn`, `prism turn`, `split` and `merge` (a prism starts to), `melt`, `pane` and `pane stand` (resting on light), `gem` and `solid` (a crystal tile turned the block), `block split` and `block merge` (the crystal block in the light). */
export function lightUses(level: Level, before: State, r: Pick<StepResult, 'state' | 'outcome' | 'melted' | 'gemmed'> & Partial<Pick<StepResult, 'motions'>>): string[] {
  if (!hasLight(level) || r.outcome === 'fall') return [];
  const uses: string[] = [];
  if (shadowed(level, r.state) & ~shadowed(level, before)) uses.push('shadow');
  if (litIn(level, r.state) & ~litIn(level, before)) uses.push('light');
  const [was, now] = [lightIn(level, before), lightIn(level, r.state)];
  const prism = (cells: number[], then: number[], use: string) => cells.forEach((c) => !then.includes(c) && uses.push(level.tiles[c] === Tile.Prism ? use : `block ${use}`));
  prism(now.splits, was.splits, 'split');
  prism(now.merges, was.merges, 'merge');
  if (r.gemmed) uses.push(r.state.gem ? 'gem' : 'solid');
  if (r.melted?.length) uses.push('melt');
  // Carried by a belt light turns: the way it was laid, or back.
  for (const m of r.motions ?? []) {
    const g = m.kind === 'push' ? level.groups[m.from.y * level.width + m.from.x] : -1;
    if (g >= 4) uses.push(DIRS[g & 3] === m.dir ? 'belt out' : 'belt back');
  }
  // On light panes: standing on one puts out the ones beyond it.
  const onPane = blockCells(r.state.block).some(([x, y]) => level.tiles[y * level.width + x] === Tile.Pane);
  if (onPane) uses.push(r.state.block.o === 'S' ? 'pane stand' : 'pane');
  const on = level.bridgesOn;
  level.tiles.forEach((t, i) => {
    const g = level.groups[i];
    if (crystalColor(t, g) < 0) return;
    if (t === Tile.Emitter && emitterOn(g, before.bridges, on) !== emitterOn(g, r.state.bridges, on)) uses.push(emitterOn(g, r.state.bridges, on) ? 'beam on' : 'beam off');
    if (t === Tile.Conveyor && beltWay(g, before.bridges, on) !== beltWay(g, r.state.bridges, on)) uses.push('belt turn');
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
  return `${s.gem ? ' GEM' : ''} lit(${list(lit) || 'none'})${shade ? ` SHADOW(${list(shade)})` : ''}`;
}

/**
 * What tall crystal pieces hide at the opening view: the cell right behind one (north of it) can't be seen. A tile there
 * reads as nothing (Split Decision), and a gap there, with floor beside it, reads as floor (Against the Light, 2026-12-24:
 * "i did not even see there was a air behind the bottom left mirror"). So behind each piece leave open sky, or a lane of light that runs on.
 */
export function behindCrystal(level: Level): string[] {
  const name: Partial<Record<Tile, string>> = { [Tile.Emitter]: 'emitter', [Tile.Receiver]: 'receiver', [Tile.Mirror]: 'mirror', [Tile.Prism]: 'prism', [Tile.CrystalWall]: 'crystal wall' };
  const tile = (x: number, y: number) => (x < 0 || y < 0 || x >= level.width || y >= level.height ? Tile.Empty : level.tiles[y * level.width + x]);
  const walked = (x: number, y: number) => tile(x, y) !== Tile.Empty && !isCrystal(tile(x, y));
  return level.tiles.flatMap((t, i) => {
    const [x, y] = [i % level.width, Math.floor(i / level.width) - 1];
    if (!name[t]) return [];
    const back = tile(x, y);
    // A crystal wall is the one piece as tall as what's behind it: a prism or a mirror there can't be seen (Backboard's first build).
    if (isCrystal(back)) return t === Tile.CrystalWall && back !== Tile.CrystalWall ? [`HIDDEN: the ${name[back]} at ${x},${y} is right behind the crystal wall at ${x},${y + 1}`] : [];
    const by = `right behind the ${name[t]} at ${x},${y + 1}`;
    // A lane that carries on past the piece reads as whole, so its frame there needs no warning.
    if (tile(x, y) === Tile.Pane && tile(x, y - 1) === Tile.Pane) return [];
    if (walked(x, y)) return [`HIDDEN: the tile at ${x},${y} is ${by}`];
    return [[x - 1, y], [x + 1, y], [x, y - 1]].some(([a, b]) => walked(a, b)) ? [`HIDDEN: the gap at ${x},${y} is ${by}, with floor next to it`] : [];
  });
}

/** What matters that the standing block hides as the level opens: it covers the two tiles behind it (Glass Heart's first build, then Too Soon's, whose button was two back). */
export function behindStart(level: Level): string[] {
  const matters = [Tile.Gem, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.Goal];
  const { x, y } = level.start;
  return [1, 2]
    .filter((d) => y - d >= 0 && matters.includes(level.tiles[(y - d) * level.width + x]))
    .map((d) => `HIDDEN: the block starts ${d === 1 ? 'right' : 'two tiles'} in front of the crystal tile, a switch or the goal at ${x},${y - d}`);
}

/** Light panes the best route stands on that a crystal piece right in front covers: a lane running on reads as whole, but not where you must stop (In Your Own Light). */
export function hiddenStands(level: Level): string[] {
  const out = new Set<string>();
  let s = initialState(level);
  for (const m of solve(level)?.steps ?? []) {
    s = play(level, s, m).state;
    const [[x, y]] = blockCells(s.block);
    const front = y + 1 < level.height ? level.tiles[(y + 1) * level.width + x] : Tile.Empty;
    if (s.block.o === 'S' && level.tiles[y * level.width + x] === Tile.Pane && isCrystal(front)) out.add(`HIDDEN: the light pane at ${x},${y}, where the best route stands, is right behind a crystal piece`);
  }
  return [...out];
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
  const panes = level.tiles.flatMap((t, i) => (t === Tile.Pane ? [i] : []));
  if (panes.length && !ex.truncated) {
    const used = new Set([...ex.nodes.values()].flatMap((n) => blockCells(n.state.block).map(([x, y]) => y * level.width + x)));
    const never = panes.filter((i) => !used.has(i));
    if (never.length) out.push(`note: the block never reaches the light pane${never.length > 1 ? 's' : ''} at ${never.map((i) => `${i % level.width},${Math.floor(i / level.width)}`).join(' ')}`);
    const plain = solve({ ...level, tiles: level.tiles.map((t) => (t === Tile.Pane ? Tile.Floor : t)) })?.moves.length;
    if (plain !== undefined && plain === solve(level)?.moves.length) out.push('WARN: the light panes may as well be plain floor: par is the same');
    const best = solve(level)?.moves.length;
    const steady = solve({ ...level, steadyPanes: true })?.moves.length;
    if (best !== undefined && steady !== undefined) out.push(`${best - steady < 4 ? 'WARN' : 'note'}: as bridges the light works, with no shadow, par would be ${steady} (it's ${best})`);
  }
  out.push(...behindStart(level));
  if (level.tiles.includes(Tile.Gem) && !ex.truncated) {
    if (![...ex.nodes.values()].some((n) => n.state.gem)) out.push('WARN: the block never gets to the crystal tile');
    const without = solve({ ...level, tiles: level.tiles.map((t) => (t === Tile.Gem ? Tile.Floor : t)) })?.moves.length;
    const par = solve(level)?.moves.length;
    if (without !== undefined && par !== undefined && without <= par) out.push(`WARN: with the crystal tile plain floor par is ${without}: nothing needs the block to be crystal`);
  }
  // Belts light turns: laid for good either way, each has to change par, or the light may as well leave them alone.
  if (level.tiles.some((t, i) => t === Tile.Conveyor && level.groups[i] >= 4)) {
    const best = solve(level)?.moves.length;
    const fixed = (back: boolean) => solve({ ...level, groups: level.groups.map((g, i) => (level.tiles[i] === Tile.Conveyor && g >= 4 ? (back ? [1, 0, 3, 2][g & 3] : g & 3) : g)) })?.moves.length;
    const [out1, back1] = [fixed(false), fixed(true)];
    out.push(`${out1 === best || back1 === best ? 'WARN' : 'note'}: with its light-turned belts running one way for good par is ${out1 ?? 'unsolvable'} as laid, ${back1 ?? 'unsolvable'} the other way (it's ${best})`);
  }
  const at = (i: number) => `${i % level.width},${Math.floor(i / level.width)}`;
  const [everLit, everDark, reached] = [new Set<number>(), new Set<number>(), new Set<number>()];
  for (const { state } of ex.nodes.values()) {
    const light = lightIn(level, state);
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
  if (!ex.truncated) crystalWalls(level).forEach((c, i) => [...ex.nodes.values()].every((n) => !(((n.state.melted ?? 0) >> i) & 1)) && out.push(`note: nothing ever melts the crystal wall at ${at(c)}`));
  out.push(...behindCrystal(level), ...hiddenStands(level));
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
    if (!uses.has('shadow') && !uses.has('mirror turn') && !uses.has('prism turn') && !uses.has('melt') && !panes.length && !lightMatters(level)) out.push('WARN: the best route never casts a shadow on a receiver or turns a mirror, and the level plays the same with the light fixed on: it may as well be a fixture');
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
  const words = lightWords(light);
  const byRow = rows.map((r) => [...r].flatMap((c) => (c === '`' ? [words.shift() ?? 'w'] : [])));
  const turn: Record<string, string> = { '^': 'v', v: '^', '/': '\\', '\\': '/' };
  return byRow.reverse().flat().map((w) => {
    // A turn button names its turntable's middle tile, and seen from the other side it turns the other way.
    const t = /^t(\d+),(\d+)(-?)$/.exec(w);
    return t ? `t${t[1]},${rows.length - 1 - Number(t[2])}${t[3] ? '' : '-'}` : w.replace(/[\^v/\\]/, (c) => turn[c]);
  }).join(' ');
}
