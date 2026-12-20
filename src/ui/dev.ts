// Dev mode's corner (the user's design, 2026-11-29; DESIGN.md *Dev mode*): the next five moves from
// where the block is. On the stored solution it shows that; off it, the best route from here and how it
// compares to par; stranded, how many undos lead back to a winnable state.
import { stepMarks } from '../game/marks';
import { play } from '../game/rules';
import { Solution, StateKey, solve, stateKey } from '../game/solver';
import { Dir, Level, Move, State } from '../game/types';

/** One roll ahead: a swap first (Tab) if the other cube moves, the roll, and its marks. */
export interface AheadMove {
  swap: boolean;
  dir: Dir;
  marks: string;
  /** The floor the roll starts on: on the ceiling ↑ and ↓ swap on screen. */
  layer: number;
}

export type Ahead =
  /** On the stored solution (`stored`) or off it on another route (`yours`); `over` is moves beyond par it ends at. */
  | { kind: 'stored' | 'yours'; moves: AheadMove[]; over: number }
  /** No way to win from here: `undo` steps back reach a winnable state (undefined if none does). */
  | { kind: 'stranded'; undo: number | undefined };

/** The stored solution cut into its steps (a roll, or a swap and a roll), with the state before each. */
export interface Route {
  chunks: Move[][];
  keys: StateKey[];
  path: State[];
}

export function routeOf(level: Level, sol: Solution): Route {
  const chunks: Move[][] = [];
  let pending: Move[] = [];
  for (const m of sol.steps) {
    pending.push(m);
    if (m !== 'swap') chunks.push(pending), (pending = []);
  }
  return { chunks, keys: sol.path.map((s) => stateKey(level, s)), path: sol.path };
}

/** Rolls from `state` along these steps, marked, up to `count` of them. */
function rollsAhead(level: Level, state: State, steps: Move[], count: number): AheadMove[] {
  const out: AheadMove[] = [];
  let swap = false;
  for (const m of steps) {
    if (out.length >= count) break;
    if (m === 'swap') {
      state = play(level, state, m).state;
      swap = !swap;
      continue;
    }
    const r = play(level, state, m);
    out.push({ swap, dir: m, marks: stepMarks(r), layer: state.layer ?? 0 });
    swap = false;
    state = r.state;
  }
  return out;
}

const sameCell = (a: State['block'], b: State['block']) => a.x === b.x && a.y === b.y;

/**
 * What lies ahead from `state`. `history` holds the state before each step taken (swaps included), as
 * undo does; `fallen` means `state` is a fall, so only undo helps. `solved` caches solves by state key.
 */
export function aheadOf(
  level: Level,
  route: Route,
  state: State,
  history: State[],
  moves: number,
  par: number,
  fallen: boolean,
  solved: Map<StateKey, Solution | null>,
  count = 5,
): Ahead {
  const solveFrom = (s: State): Solution | null => {
    const k = stateKey(level, s);
    if (route.keys.includes(k)) return null; // On the route: never needs a solve (see below).
    if (!solved.has(k)) solved.set(k, solve(level, s));
    return solved.get(k)!;
  };
  const winnable = (s: State) => route.keys.includes(stateKey(level, s)) || !!solveFrom(s);
  if (!fallen) {
    const i = route.keys.indexOf(stateKey(level, state));
    if (i >= 0) {
      // A state's key ignores which cube is active: after a Tab of your own, the swap ahead flips.
      const steps = route.chunks.slice(i).flat();
      if (state.other && !sameCell(state.block, route.path[i].block)) {
        if (steps[0] === 'swap') steps.shift();
        else steps.unshift('swap');
      }
      return { kind: 'stored', moves: rollsAhead(level, state, steps, count), over: moves + route.chunks.length - i - par };
    }
    const sol = solveFrom(state);
    if (sol) return { kind: 'yours', moves: rollsAhead(level, state, sol.steps, count), over: moves + sol.moves.length - par };
  }
  for (let k = history.length - 1; k >= 0; k--) if (winnable(history[k])) return { kind: 'stranded', undo: history.length - k };
  return { kind: 'stranded', undo: undefined };
}
