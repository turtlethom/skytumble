// Does a level solve itself? Last One Out (2026-12-25) had 30 moves, every tile needed and few dead ends, and still
// "didn't even feel like a puzzle": lanes one tile wide with nothing to work out. Two numbers catch that.
import { initialState, successors } from '../../src/game/rules';
import { hasPaint, solve, stateKey } from '../../src/game/solver';
import { Level, State, Tile } from '../../src/game/types';

/** Wandering at random wins more often than this: fine in a world's opening levels (2-16%), a warning from about the tenth on. */
export const LUCKY = 0.01;

/** The share of random walks that win: each never repeats a position, and gives up when stuck or past three times par. */
export function luck(level: Level, par: number, walks = 2000): number {
  let seed = 12345;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const splits = level.tiles.includes(Tile.Splitter);
  const paints = hasPaint(level);
  const key = (s: State) => stateKey(level, s, splits, paints);
  let wins = 0;
  for (let i = 0; i < walks; i++) {
    let s = initialState(level);
    const seen = new Set([key(s)]);
    for (let n = 0; n < par * 3; n++) {
      const next = successors(level, s).map((q) => q.result);
      if (next.some((r) => r.outcome === 'win')) {
        wins++;
        break;
      }
      const fresh = next.filter((r) => r.outcome === 'ok' && !seen.has(key(r.state)));
      if (!fresh.length) break;
      s = fresh[Math.floor(rnd() * fresh.length)].state;
      seen.add(key(s));
    }
  }
  return wins / walks;
}

/** How many of the solution's moves had another move worth trying: one that wins or reaches a position not seen yet. */
export function forks(level: Level): number {
  const sol = solve(level);
  if (!sol) return 0;
  const splits = level.tiles.includes(Tile.Splitter);
  const paints = hasPaint(level);
  const key = (s: State) => stateKey(level, s, splits, paints);
  const seen = new Set<ReturnType<typeof key>>();
  let count = 0;
  for (const s of sol.path.slice(0, -1)) {
    seen.add(key(s));
    if (successors(level, s).filter(({ result: r }) => r.outcome === 'win' || (r.outcome === 'ok' && !seen.has(key(r.state)))).length > 1) count++;
  }
  return count;
}

export function luckText(level: Level, par: number): string {
  const l = luck(level, par);
  return `luck ${(l * 100).toFixed(1)}%  forks ${forks(level)}/${par}${l > LUCKY ? '  WARN: wandering at random wins this often, so it may play as a straight line' : ''}`;
}
