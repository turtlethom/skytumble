// World 10's sounds (*Sound* in DESIGN.md). The mine still borrows other worlds' sounds as stand-ins (the kick is a
// stone's nudge, the fling a launch pad); these are its own so far.

import { METAL, WOOD, bar, filtered, gainTo, hum, room, tone, vary, type SoundDef } from './synth';

const MECH_GROUP = 'Mechanics (the mine\'s, every world\'s default)';

/**
 * Timed to the crate's rise in `MineView.drop` (1.3 s): the shutters open over its first fifth, the crate comes up
 * from 0.2 to 1.04 s, and the shutters shut under it from 1.1 s.
 */
export const MINE_MECHANICS: SoundDef[] = [
  {
    id: 'crateRise',
    name: 'A crate rising out of the hatch',
    group: MECH_GROUP,
    seconds: 1.7,
    variants: 3,
    parts: [
      'The two iron shutters unlatching and swinging open: two low struck iron bars (480 and 430 Hz, 45 ms apart) over a dull thunk falling 110 → 75 Hz.',
      'The lift winding the crate up (0.2 to 1.05 s): a low motor hum through a dark lowpass, rising 50 → 85 Hz and swelling then fading, with a ratchet of small iron ticks, sparse and slowing as it nears the top.',
      'The crate settling and the shutters shutting under it (1.05 and 1.12 s): a hollow wooden knock at 190 Hz with a soft body below, then a lighter iron clank.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.45) }, { seconds: 0.35, mix: 0.18, tone: 2400 });
      const iron = filtered(k, 'lowpass', 2200, r);
      // Unlatching and opening.
      bar(k, { freq: vary(k.rand, 480, 0.03), t: 0.0, gain: 0.12, decay: 0.12, ratios: METAL }, iron);
      bar(k, { freq: vary(k.rand, 430, 0.03), t: 0.045, gain: 0.1, decay: 0.12, ratios: METAL }, iron);
      tone(k, { freq: 110, glideTo: 75, t: 0.0, decay: 0.12, gain: 0.32 }, r);
      // Winding up.
      hum(k, { t: 0.2, seconds: 0.85, freq: [50, 62, 75, 85], gain: [0, 0.09, 0.09, 0.06, 0], tone: 320 }, r);
      for (let i = 0, t = 0.24; t < 1.0; i++, t += 0.07 + i * 0.012) bar(k, { freq: vary(k.rand, 1400 + i * 40, 0.04), t, gain: 0.025, decay: 0.03, ratios: METAL }, iron);
      // Settling, and the shutters shut.
      bar(k, { freq: vary(k.rand, 190, 0.04), t: 1.05, gain: 0.22, decay: 0.09, ratios: WOOD }, filtered(k, 'lowpass', 1600, r));
      tone(k, { freq: 95, glideTo: 70, t: 1.05, decay: 0.1, gain: 0.35 }, r);
      bar(k, { freq: vary(k.rand, 520, 0.03), t: 1.12, gain: 0.07, decay: 0.1, ratios: METAL }, iron);
    },
  },
];
