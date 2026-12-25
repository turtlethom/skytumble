// Dev mode and the `/` prompt (DESIGN.md *Dev mode*): what the prompt understands, the phrase hash,
// the corner's route, and its dead-end count matching analyze's.
import { describe, expect, it } from 'vitest';
import { initialState, play } from '../src/game/rules';
import { reachStats, solve } from '../src/game/solver';
import { Move, State } from '../src/game/types';
import { findLevel } from '../src/levels';
import { PHRASES, parseCommand, promptHelp } from '../src/ui/commands';
import { aheadOf, routeOf } from '../src/ui/dev';
import { normalizePhrase, phraseHash } from '../src/ui/phrase';
import { loadProgress, withAllStars } from '../src/ui/progress';
import { explore } from '../scripts/design/explore';

describe('the / prompt', () => {
  it('opens levels by id, ignoring case, spaces and a leading slash', () => {
    expect(parseCommand('cay-10', false)).toEqual({ kind: 'level', id: 'cay-10' });
    expect(parseCommand('  /CAY-10 ', false)).toEqual({ kind: 'level', id: 'cay-10' });
  });

  it('knows worlds by id and by title', () => {
    expect(parseCommand('frost', false)).toEqual({ kind: 'world', chapter: 'frost', on: 'map' });
    expect(parseCommand('coral cay', false)).toEqual({ kind: 'world', chapter: 'cay', on: 'map' });
    expect(parseCommand('hollow deep', false)).toEqual({ kind: 'world', chapter: 'hollow', on: 'map' });
  });

  it('knows screens and level actions', () => {
    expect(parseCommand('map', false)).toEqual({ kind: 'screen', screen: 'map' });
    expect(parseCommand('How To Play', false)).toEqual({ kind: 'screen', screen: 'howto' });
    expect(parseCommand('prev', false)).toEqual({ kind: 'action', action: 'previous' });
    expect(parseCommand('restart', false)).toEqual({ kind: 'action', action: 'restart' });
  });

  it('answers to the Labs only in dev mode', () => {
    expect(parseCommand('labs', false).kind).toBe('phrase');
    expect(parseCommand('tidelab-03', false).kind).toBe('phrase');
    expect(parseCommand('tidelab', false).kind).toBe('phrase');
    expect(parseCommand('labs', true)).toEqual({ kind: 'screen', screen: 'labs' });
    expect(parseCommand('tidelab-03', true)).toEqual({ kind: 'level', id: 'tidelab-03' });
    expect(parseCommand('tidelab', true)).toEqual({ kind: 'world', chapter: 'tidelab', on: 'labs' });
    expect(parseCommand('archive', false).kind).toBe('phrase');
    expect(parseCommand('oldfrost-13', false).kind).toBe('phrase');
    expect(parseCommand('archive', true)).toEqual({ kind: 'screen', screen: 'archive' });
    expect(parseCommand('oldfrost-13', true)).toEqual({ kind: 'level', id: 'oldfrost-13' });
    expect(parseCommand('oldfrost', true)).toEqual({ kind: 'world', chapter: 'oldfrost', on: 'archive' });
    expect(promptHelp(false)).not.toContain('archive');
    expect(promptHelp(false)).not.toContain('labs');
    expect(promptHelp(true)).toContain('labs');
  });

  it('passes anything else on to be checked as a phrase', () => {
    expect(parseCommand('cay-99', false)).toEqual({ kind: 'phrase', text: 'cay-99' });
  });
});

describe('phrases', () => {
  it('hash with SHA-256 after normalizing', async () => {
    expect(normalizePhrase('  /Open   Sesame ')).toBe('open sesame');
    expect(await phraseHash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await phraseHash(' ABC ')).toBe(await phraseHash('abc'));
  });

  it('are stored only as hashes', () => {
    for (const key of Object.keys(PHRASES)) expect(key).toMatch(/^[0-9a-f]{64}$/);
    for (const action of Object.values(PHRASES)) expect(['dev', 'stars']).toContain(action);
  });

  it('the three-star phrase fills every level, never lowering a star, and meets their mechanics', () => {
    const before = { ...loadProgress(), best: { 'level:mine-01': 2, 'level:lesson-01': 1, 'tier:easy:5': 2 }, seen: ['ice'] };
    const after = withAllStars(before, ['mine-01', 'glade-01'], ['lesson-01', 'lesson-02'], ['ice', 'pads', 'pads']);
    expect(after.best).toEqual({ 'level:mine-01': 3, 'level:glade-01': 3, 'level:lesson-01': 1, 'level:lesson-02': 1, 'tier:easy:5': 2 });
    expect(after.seen).toEqual(['ice', 'pads']);
    expect(before.best['level:mine-01']).toBe(2);
  });
});

describe("dev mode's corner", () => {
  const h = findLevel('cay-10')!;
  const level = h.level;
  const sol = solve(level)!;
  const route = routeOf(level, sol);
  const par = sol.moves.length;
  /** Play moves from the start, keeping undo's history. */
  const walk = (moves: Move[]) => {
    let state: State = initialState(level);
    const history: State[] = [];
    for (const m of moves) {
      history.push(state);
      state = play(level, state, m).state;
    }
    return { state, history };
  };

  it('shows the stored solution from the start', () => {
    const ahead = aheadOf(level, route, initialState(level), [], 0, par, false, new Map());
    expect(ahead.kind).toBe('stored');
    if (ahead.kind === 'stranded') return;
    expect(ahead.over).toBe(0);
    expect(ahead.moves.map((m) => m.dir)).toEqual(sol.moves.slice(0, 5));
    expect(ahead.moves[3].marks).toBe('◼');
  });

  it('follows the solution along', () => {
    const { state, history } = walk(sol.steps.slice(0, 28));
    const ahead = aheadOf(level, route, state, history, 28, par, false, new Map());
    expect(ahead.kind).toBe('stored');
    if (ahead.kind !== 'stranded') expect(ahead.moves.map((m) => m.dir)).toEqual(sol.moves.slice(28, 33));
  });

  it("re-solves off the route: walking the south islet (→ → for ↓ ↑) is still par, and rejoins it", () => {
    const one = walk([...sol.moves.slice(0, 28), 'right']);
    const off = aheadOf(level, route, one.state, one.history, 29, par, false, new Map());
    expect(off).toMatchObject({ kind: 'yours', over: 0 });
    const two = walk([...sol.moves.slice(0, 28), 'right', 'right']);
    expect(aheadOf(level, route, two.state, two.history, 30, par, false, new Map())).toMatchObject({ kind: 'stored', over: 0 });
  });

  it('says how far over par a detour ends', () => {
    // Up and back down at the start: two moves spent, back on the route.
    const { state, history } = walk(['up', 'down']);
    const ahead = aheadOf(level, route, state, history, 2, par, false, new Map());
    expect(ahead).toMatchObject({ kind: 'stored', over: 2 });
  });

  it('counts the undos back from a fall', () => {
    // The start: off the top edge falls.
    const fell = play(level, initialState(level), 'up');
    expect(fell.outcome).toBe('fall');
    const ahead = aheadOf(level, route, fell.state, [initialState(level)], 1, par, true, new Map());
    expect(ahead).toEqual({ kind: 'stranded', undo: 1 });
  });

  it('counts dead ends as analyze does', () => {
    for (const id of ['cay-10', 'wind-08', 'frost-08', 'paint-05', 'star-04']) {
      const lv = findLevel(id)!.level;
      const ex = explore(lv);
      expect(reachStats(lv), id).toEqual({ states: ex.nodes.size, dead: ex.nodes.size - ex.canWin.size, truncated: false });
    }
  });
});
