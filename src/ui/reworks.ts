// Levels a redesign replaced (DESIGN.md *Frost Isle's reworks*, *First Glade's reworks go live*): an old save's scores on them don't fit the new
// puzzles, so they're cleared once, and everything the player had open stays open (the user, 2026-12-25).
import { CAMPAIGN } from '../levels';
import { Progress } from './progress';
import { clearFirst, worldLock } from './unlock';

interface Rework {
  id: string;
  /** Slots whose old score goes. */
  cleared: string[];
  /** Scores that belong to the same puzzle under another id: from, to. */
  carried: [string, string][];
}

const REWORKS: Rework[] = [
  {
    id: 'frost-2026-12',
    cleared: ['frost-06', 'frost-07', 'frost-13', 'frost-16', 'frost-17', 'frost-18', 'frost-19'],
    carried: [
      // Carousel changed places with the level at 13.
      ['frost-19', 'frost-13'],
      // The reworks as they were played in the labs.
      ['newfrost-06', 'frost-06'],
      ['newfrost-07', 'frost-07'],
      ['newfrost-13', 'frost-19'],
      ['newfrost-16', 'frost-16'],
      ['newfrost-17', 'frost-17'],
      ['newfrost-18', 'frost-18'],
    ],
  },
  {
    id: 'glade-2026-12',
    cleared: [
      // New puzzles.
      'glade-10', 'glade-12', 'glade-15', 'glade-16', 'glade-17', 'glade-20',
      // Hedges topple only from right beside them now: these boards or their pars changed.
      'glade-03', 'glade-04', 'glade-05', 'glade-08', 'glade-11', 'glade-19',
      // Rebuilt in the labs after they were first played, so a score there may be another board's.
      'newglade-10', 'newglade-12', 'newglade-15', 'newglade-16', 'newglade-17',
    ],
    carried: [['newglade-20', 'glade-20']],
  },
];

/** This save with every rework it hasn't had yet applied. */
export function applyReworks(p: Progress): Progress {
  let now = p;
  for (const r of REWORKS) {
    if (now.reworks.includes(r.id)) continue;
    const before = now;
    // Read before anything goes: the worlds open, and the levels open in them.
    const worlds = CAMPAIGN.filter((_, i) => !worldLock(before, i));
    const open = worlds.flatMap((c) => [c.id, ...c.levels.filter((h) => !clearFirst(before, h.id)).map((h) => h.id)]);
    const best = { ...before.best };
    for (const id of r.cleared) delete best[`level:${id}`];
    for (const [from] of r.carried) delete best[`level:${from}`];
    for (const [from, to] of r.carried) {
      const stars = before.best[`level:${from}`];
      if (stars !== undefined) best[`level:${to}`] = stars;
    }
    now = { ...before, best, open: [...new Set([...(before.open ?? []), ...open])], reworks: [...before.reworks, r.id] };
  }
  return now;
}
