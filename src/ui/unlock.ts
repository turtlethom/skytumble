// Worlds open on stars (the user's design, 2026-11-29; DESIGN.md *World locks*): First Glade once every
// Tutorial lesson is done; each world after it once the stars earned across all earlier worlds reach
// 60% of their levels at three stars, rounded up (Frost Isle 36, Windy Peaks 72, ...). Within an open world,
// each level opens once the one before it is cleared (2026-11-29). Dev mode skips it all. What a rework's cleared
// scores would shut again stays open (`Progress.open`, reworks.ts).
import { CAMPAIGN, TUTORIAL } from '../levels';
import { HandmadeLevel } from '../levels/format';
import { Progress } from './progress';

/** The share of earlier levels a player must clear perfectly, in stars. */
export const UNLOCK_SHARE = 0.6;

export type WorldLock = { kind: 'tutorial' } | { kind: 'stars'; need: number; have: number };

/** Stars needed to open the campaign world at this index (0 for First Glade). */
export function starsNeeded(index: number): number {
  const levels = CAMPAIGN.slice(0, index).reduce((n, c) => n + c.levels.length, 0);
  return levels ? 3 * Math.ceil(UNLOCK_SHARE * levels - 1e-9) : 0;
}

/** Stars earned in the campaign worlds before this index. */
export function starsBefore(p: Progress, index: number): number {
  return CAMPAIGN.slice(0, index).reduce((n, c) => n + c.levels.reduce((m, h) => m + (p.best[`level:${h.id}`] ?? 0), 0), 0);
}

export const tutorialDone = (p: Progress) => TUTORIAL.levels.every((h) => p.best[`level:${h.id}`] !== undefined);

/** What keeps the campaign world at this index shut, or null if it's open. */
export function worldLock(p: Progress, index: number): WorldLock | null {
  if (!tutorialDone(p)) return { kind: 'tutorial' };
  if (p.open?.includes(CAMPAIGN[index].id)) return null;
  const need = starsNeeded(index);
  const have = starsBefore(p, index);
  return have >= need ? null : { kind: 'stars', need, have };
}

/** A lock as the map says it. */
export function lockText(lock: WorldLock): string {
  return lock.kind === 'tutorial' ? 'Unlock by finishing the Tutorial' : `Unlock after obtaining ${lock.need} stars · you have ${lock.have}`;
}

/**
 * Null if this level is open: the first in its world, or the one before it is cleared. Otherwise the level
 * to play to work toward it: the nearest uncleared one before it that is itself open.
 */
export function clearFirst(p: Progress, id: string): HandmadeLevel | null {
  const world = CAMPAIGN.find((c) => c.levels.some((h) => h.id === id));
  if (!world || p.open?.includes(id)) return null;
  const cleared = (k: number) => p.best[`level:${world.levels[k].id}`] !== undefined;
  let k = world.levels.findIndex((h) => h.id === id) - 1;
  if (k < 0 || cleared(k)) return null;
  while (k > 0 && !cleared(k - 1)) k--;
  return world.levels[k];
}
