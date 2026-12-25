// Belts a switch turns (Belt Lab, 2026-12-25) for the design tools: what a move does with them, and what turning each color is worth.
import { beltWay, crystalColor, hasLight } from '../../src/game/beams';
import { StepResult } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { DIRS, Level, State, Tile } from '../../src/game/types';

const turns = (level: Level, i: number) => level.tiles[i] === Tile.Conveyor && level.groups[i] >= 4;

/** What a move did with them: `belt turn` (a press turned some), `belt out` and `belt back` (carried the way a belt was laid, or the other). Light's belts are `lightUses`'s. */
export function beltUses(level: Level, before: State, r: Pick<StepResult, 'state' | 'motions'>): string[] {
  if (hasLight(level)) return [];
  const uses = new Set<string>();
  for (const m of r.motions) {
    const g = m.kind === 'push' ? level.groups[m.from.y * level.width + m.from.x] : -1;
    if (g >= 4) uses.add(DIRS[g & 3] === m.dir ? 'belt out' : 'belt back');
  }
  if (level.tiles.some((_, i) => turns(level, i) && beltWay(level.groups[i], before.bridges, level.bridgesOn) !== beltWay(level.groups[i], r.state.bridges, level.bridgesOn))) uses.add('belt turn');
  return [...uses];
}

/** The par with one color's belts never turning: as laid, or backward; null if that can't be won. */
export function parFixed(level: Level, color: number, back: boolean): number | null {
  const groups = level.groups.map((g, i) => (turns(level, i) && crystalColor(Tile.Conveyor, g) === color ? (back ? [1, 0, 3, 2][g & 3] : g & 3) : g));
  return solve({ ...level, groups })?.moves.length ?? null;
}

export function beltLint(level: Level): string[] {
  if (hasLight(level)) return [];
  const colors = [...new Set(level.tiles.flatMap((t, i) => (turns(level, i) ? [crystalColor(t, level.groups[i])] : [])))].sort();
  if (!colors.length) return [];
  const par = solve(level)?.moves.length ?? null;
  return colors.map((c) => {
    const [out, back] = [parFixed(level, c, false), parFixed(level, c, true)];
    const same = par !== null && ((out !== null && out <= par) || (back !== null && back <= par));
    return `${same ? 'WARN' : 'note'}: with color ${c}'s belts never turning par is ${out ?? 'unsolvable'} as laid, ${back ?? 'unsolvable'} backward (it's ${par})`;
  });
}
