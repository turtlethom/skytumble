import { StepResult } from './rules';

/**
 * What a move does, as the marks written after its arrow in SOLUTIONS.md and dev mode's corner:
 * ≈ a ride, ✈ a flight, ◼ a stone nudged, ● a switch press, ⇄ a flip, ✂ a split, ✔ the win.
 */
export function stepMarks(r: StepResult): string {
  const kinds = new Set(r.motions.map((m) => m.kind));
  return (
    (kinds.has('ride') ? '≈' : '') +
    (kinds.has('fly') ? '✈' : '') +
    (r.nudged ? '◼' : '') +
    (r.toggled || r.pressed.length ? '●' : '') +
    (kinds.has('flip') ? '⇄' : '') +
    (r.split ? '✂' : '') +
    (r.splitRide || r.idleRide ? '≈' : '') +
    (r.outcome === 'win' ? '✔' : '')
  );
}
