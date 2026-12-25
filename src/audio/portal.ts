// The portals' own sounds (Portal Lab, 2026-12-25; the user: "portals should definitely get their own sound"): the
// block, and a stone, going in at one and out at the other. Two round sweeps that cross, one sinking as it's
// swallowed and one rising as it comes out. No machine buzz, so it's never taken for Starfall's flip.

import { STONE, air, bar, filtered, gainTo, hum, room, tone, vary, type SoundDef } from './synth';

const GROUP = 'Mechanics (the Portal Lab\'s, every world\'s default)';

export const PORTAL_SOUNDS: SoundDef[] = (['portal', 'portalStone'] as const).map((id): SoundDef => {
  const stone = id === 'portalStone';
  /** The trip on screen (world.ts's WARP_MS and WARP_STONE_MS). */
  const trip = stone ? 0.17 : 0.24;
  return {
    id,
    name: stone ? 'A stone going through a portal, and shutting it' : 'The block going through a portal',
    group: GROUP,
    seconds: stone ? 0.8 : 1,
    variants: 4,
    parts: [
      `Swallowed: a round tone sinking fast (${stone ? '330 to 85' : '520 to 120'} Hz) as it goes down into the first portal.`,
      `Out of the other: a second one crossing it on the way up (${stone ? '110 to 330' : '150 to 660'} Hz), a moment behind and swelling as the first fades, so you hear one thing in two places.`,
      'A soft rush of smooth low air under both, bending up with the second tone.',
      stone
        ? 'It lands on the far portal with a short stone knock, and the pair shuts: a low hum running down to nothing as both go grey.'
        : 'As it stands clear, a soft open fifth (330 and 495 Hz) hangs in the frame for a third of a second: the portal still open behind it.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.57) }, { seconds: 0.55, mix: 0.3, tone: 3000 });
      const v = vary(k.rand, 1, 0.03);
      const [a, b, c, d] = stone ? [330, 85, 110, 330] : [520, 120, 150, 660];
      tone(k, { freq: a * v, glideTo: b * v, glideTime: trip, attack: 0.006, decay: trip * 1.15, gain: 0.42 }, r);
      const up = trip * 1.15;
      const rise = (s: number) => c * v * (d / c) ** Math.min(s / up, 1);
      const swell = (s: number) => Math.sin(Math.PI * Math.min(Math.max(s / up, 0), 1) ** 1.4);
      for (const [m, g] of [[1, 0.26], [1.007, 0.18]] as const) hum(k, { t: trip * 0.2, seconds: up, type: 'triangle', tone: 2200, freq: (s) => rise(s) * m, gain: (s) => g * Math.max(swell(s), 0) }, r);
      air(k, { seconds: trip * 1.4, q: 0.7, freq: [500, 260, 900], gain: (s) => 0.3 * Math.max(Math.sin(Math.PI * Math.min(s / (trip * 1.4), 1)), 0) }, filtered(k, 'lowpass', 1200, r));
      if (stone) {
        tone(k, { freq: 120 * v, glideTo: 80, t: trip, decay: 0.09, gain: 0.35 }, r);
        bar(k, { freq: 420 * v, t: trip, gain: 0.16, decay: 0.045, ratios: STONE }, r);
        hum(k, { t: trip + 0.03, seconds: 0.32, type: 'triangle', tone: 900, freq: [220, 70], gain: (s) => 0.14 * Math.min(s / 0.03, 1) * Math.max(1 - s / 0.32, 0) }, r);
      } else {
        for (const [f, g] of [[330, 0.1], [331.8, 0.07], [495, 0.06]]) tone(k, { freq: f * v, t: trip * 0.85, attack: 0.03, decay: 0.38, gain: g }, r);
      }
    },
  };
});
