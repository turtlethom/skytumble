import { StepResult } from './rules';

/**
 * What a move does, as the marks written after its arrow in SOLUTIONS.md and dev mode's corner:
 * ≈ a ride, ✈ a flight, ◼ a stone or the bomb nudged, ● a switch press, ⇄ a flip, ✂ a split,
 * ◎ a trip through a portal (the block's, or a stone's), ✸ a fuse pressed and the bomb's blast, or a mine going off, ✔ the win.
 */
export function stepMarks(r: StepResult): string {
  const kinds = new Set(r.motions.map((m) => m.kind));
  return (
    (kinds.has('ride') ? '≈' : '') +
    (kinds.has('fly') ? '✈' : '') +
    (r.nudged || r.bombNudged ? '◼' : '') +
    (r.toggled || r.pressed.length ? '●' : '') +
    (kinds.has('flip') ? '⇄' : '') +
    (kinds.has('warp') || r.nudged?.through ? '◎' : '') +
    (r.split ? '✂' : '') +
    (r.blast || r.mines ? '✸' : '') +
    (r.splitRide || r.idleRide ? '≈' : '') +
    (r.outcome === 'win' ? '✔' : '')
  );
}
