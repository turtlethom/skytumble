// Turntables (Turntable Lab, 2026-12-25) for the design tools: what a move does with one, and what a level's plates are worth.
import { StepResult, holed, onPlate, stoneAt, turnsOf } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { Level, State, Tile } from '../../src/game/types';

/** What a move did with a turntable: `plate ride` (carried round lying), `plate spin` (carried round standing), `plate aim` (turned from off it), `plate jam`, `stone ride`. */
export function plateUses(level: Level, _before: State, r: Pick<StepResult, 'state' | 'turned'>): string[] {
  const uses: string[] = [];
  for (const t of r.turned ?? []) {
    const p = level.plates![t.plate];
    const on = onPlate(p, r.state.block.x, r.state.block.y);
    if (t.jammed) uses.push('plate jam');
    else if (on) uses.push(r.state.block.o === 'S' ? 'plate spin' : 'plate ride');
    else uses.push('plate aim');
    for (let y = p.y - 1; !t.jammed && y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) if (stoneAt(level, r.state, x, y)) uses.push('stone ride');
  }
  return [...new Set(uses)];
}

/** `TURN(5,2 90°)` or `JAM(5,2)` for a move's trace. */
export const plateText = (level: Level, r: Pick<StepResult, 'state' | 'turned'>): string =>
  (r.turned ?? []).map((t) => { const p = level.plates![t.plate]; return t.jammed ? `JAM(${p.x},${p.y})` : `TURN(${p.x},${p.y} ${turnsOf(r.state.plates, t.plate) * 90}°)`; }).join(' ');

/** The par with one plate's buttons as plain floor, so it never turns; null if that can't be won. */
export function parStill(level: Level, plate: number): number | null {
  return solve({ ...level, tiles: level.tiles.map((t, i) => (t === Tile.Crank && level.groups[i] === plate ? Tile.Floor : t)) })?.moves.length ?? null;
}

export function plateLint(level: Level): string[] {
  const out: string[] = [];
  const par = level.plates?.length ? solve(level)?.moves.length ?? null : null;
  level.plates?.forEach((p, k) => {
    const buttons = level.tiles.flatMap((t, i) => (t === Tile.Crank && level.groups[i] === k ? [{ x: i % level.width, y: Math.floor(i / level.width) }] : []));
    const still = parStill(level, k);
    out.push(`turntable ${p.x},${p.y} turns ${p.way > 0 ? 'clockwise' : 'counterclockwise'}: ${buttons.map((b) => `button ${b.x},${b.y}${onPlate(p, b.x, b.y) ? ' on it' : ''}`).join(', ')}; par if it never turned ${still ?? 'unsolvable'}`);
    if (still !== null && par !== null && still <= par) out.push(`WARN: the turntable at ${p.x},${p.y} doesn't matter: as short without turning it`);
    // A plate's corners swing out past its square: anything standing right beside it would be swept through on screen.
    for (const b of buttons) if (!onPlate(p, b.x, b.y) && Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) === 2) out.push(`WARN: the button at ${b.x},${b.y} is right beside its turntable: the corners swing through the block pressing it`);
  });
  return out;
}

/** A board's text rows with its plates as far round as this state has them. */
export function turnedRows(rows: string[], level: Level, s: State): string[] {
  if (!level.plates || !s.plates) return rows;
  const at = holed({ ...level, tiles: level.tiles.map((_, i) => i as Tile), groups: level.groups }, s).tiles as number[];
  return rows.map((r, y) => [...r.padEnd(level.width, '.')].map((_, x) => {
    const from = at[y * level.width + x];
    const was = rows[Math.floor(from / level.width)][from % level.width] ?? '.';
    if (!'^v<>'.includes(was)) return was === 'S' ? '#' : was;
    return '^v<>'[holed(level, s).groups[y * level.width + x] & 3];
  }).join(''));
}
