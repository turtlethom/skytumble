import { Tier } from '../game/types';

interface TierStats {
  solved: number;
  stars: number;
}

export interface Progress {
  version: 1;
  tiers: Record<Tier, TierStats>;
  streak: number;
  bestStreak: number;
  /** Best stars per level, keyed "tier:seed" or "level:<id>". */
  best: Record<string, number>;
  /** Mechanics met in levels reached, which opens their How To Play entries. */
  seen: string[];
  /** The last handmade level loaded: the world picker opens on its world. */
  last?: string;
  /** Level reworks this save has been carried over (`reworks.ts`). */
  reworks: string[];
  /** Worlds and levels that were open before a rework cleared scores, and stay open. */
  open?: string[];
}

/** Every rework so far. A new save starts on the new levels, so none apply to it. */
export const ALL_REWORKS = ['frost-2026-12', 'glade-2026-12'] as const;

const KEY = 'skytumble.progress';

function empty(): Progress {
  return {
    version: 1,
    tiers: { easy: { solved: 0, stars: 0 }, medium: { solved: 0, stars: 0 } },
    streak: 0,
    bestStreak: 0,
    best: {},
    seen: [],
    reworks: [...ALL_REWORKS],
  };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Progress;
    return parsed.version === 1 ? { ...empty(), ...parsed, reworks: parsed.reworks ?? [] } : empty();
  } catch {
    return empty();
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage blocked (private mode etc.): progress just won't persist.
  }
}

/** Forget everything: stars, solved levels, streaks and tier counts. */
export function resetProgress(): Progress {
  const fresh = empty();
  saveProgress(fresh);
  return fresh;
}

/** 3 stars at par, 2 within a small margin, 1 for any solve. */
export function starsFor(moves: number, par: number): number {
  if (moves <= par) return 3;
  if (moves <= par + Math.max(3, Math.ceil(par * 0.3))) return 2;
  return 1;
}

/**
 * The three-star phrase (the user, 2026-12-21: "automatically set all levels to 3 star completion"): every level
 * at three stars, every lesson done (a lesson's win is one star), and every mechanic in them met, so the worlds and
 * How To Play open as they would for someone who had played it all. Stars already there are never lowered.
 */
export function withAllStars(p: Progress, levels: string[], lessons: string[], mechanics: string[]): Progress {
  const best = { ...p.best };
  for (const id of levels) best[`level:${id}`] = Math.max(best[`level:${id}`] ?? 0, 3);
  for (const id of lessons) best[`level:${id}`] = Math.max(best[`level:${id}`] ?? 0, 1);
  return { ...p, best, seen: [...new Set([...p.seen, ...mechanics])] };
}
