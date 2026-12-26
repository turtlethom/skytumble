// Seedlings (Seedling Lab, 2026-12-25) for the design tools: what a move does with them, and what each one is worth.
import { StepResult } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { Level, Tile } from '../../src/game/types';

const isSeed = (level: Level, c: { x: number; y: number }) => level.tiles[c.y * level.width + c.x] === Tile.Seedling;

/** What a move did with a seedling: `grow`, `grow two` (both halves left one), `home bridge` (a grown hedge laid over a gap), `home topple` (one toppled for nothing), `home bump` (one stopped the block). */
export function seedUses(level: Level, r: Pick<StepResult, 'grown' | 'bumped' | 'knocked' | 'bridged'>): string[] {
  const uses: string[] = [];
  if (r.bumped && isSeed(level, r.bumped)) uses.push(r.bridged ? 'home bridge' : r.knocked ? 'home topple' : 'home bump');
  if (r.grown) uses.push('grow');
  if (r.grown && r.grown.length > 1) uses.push('grow two');
  return uses;
}

/** The par with one seedling as plain floor; null if that can't be won. */
export function parUnplanted(level: Level, x: number, y: number): number | null {
  // Its slot in `hedgeCells` stays, so the other hedges keep their numbers.
  return solve({ ...level, tiles: level.tiles.map((t, i) => (i === y * level.width + x ? Tile.Floor : t)) })?.moves.length ?? null;
}

export function seedLint(level: Level): string[] {
  const seeds = (level.hedgeCells ?? []).filter((c) => isSeed(level, c));
  if (!seeds.length) return [];
  const par = solve(level)?.moves.length ?? null;
  return seeds.flatMap((c) => {
    const bare = parUnplanted(level, c.x, c.y);
    const line = `seedling at ${c.x},${c.y}: par as plain floor ${bare ?? 'unsolvable'}`;
    return bare === par ? [line, `WARN: the seedling at ${c.x},${c.y} doesn't matter: same par as plain floor`] : [line];
  });
}
