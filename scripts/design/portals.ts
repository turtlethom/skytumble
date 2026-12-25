// Portal rings (Portal Lab, 2026-12-25) for the design tools: what a move does with them, and what each pair is worth.
import { StepResult } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { Level, Tile } from '../../src/game/types';

/** What a move did with a portal: `portal` (the block went through), `portal flight` (a flight landed on a ring), `stone portal`, `corked` (it came to stand on a ring something shuts). */
export function portalUses(r: Pick<StepResult, 'motions' | 'nudged' | 'corked'>): string[] {
  const uses: string[] = [];
  r.motions.forEach((m, i) => {
    if (m.kind !== 'warp') return;
    uses.push('portal');
    if (r.motions[i - 1]?.kind === 'fly') uses.push('portal flight');
  });
  if (r.nudged?.through) uses.push('stone portal');
  if (r.corked) uses.push('corked');
  return uses;
}

/** The par with one pair's rings as plain floor; null if that can't be won. */
export function parShut(level: Level, pair: number): number | null {
  return solve({ ...level, tiles: level.tiles.map((t, i) => (t === Tile.Portal && level.groups[i] === pair ? Tile.Floor : t)) })?.moves.length ?? null;
}

export function portalLint(level: Level): string[] {
  const rings = level.tiles.flatMap((t, i) => (t === Tile.Portal ? [{ x: i % level.width, y: Math.floor(i / level.width), pair: level.groups[i] }] : []));
  if (!rings.length) return [];
  const out: string[] = [];
  const par = solve(level)?.moves.length ?? null;
  for (const pair of [...new Set(rings.map((r) => r.pair))].sort()) {
    const shut = parShut(level, pair);
    out.push(`portal pair ${pair}: ${rings.filter((r) => r.pair === pair).map((r) => `${r.x},${r.y}`).join(' and ')}; par with it shut ${shut ?? 'unsolvable'}`);
    if (shut !== null && par !== null && shut <= par) out.push(`WARN: portal pair ${pair} doesn't matter: as short with it shut`);
  }
  return out;
}
