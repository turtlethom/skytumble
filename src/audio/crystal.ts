// The crystal world's sounds (*Sound* in DESIGN.md), so far only its mechanics, which every world starts from: a beam
// firing and going out, a receiver crystal waking and going dark, a crystal wall
// evaporating, light panes filling and going out, and a beam stopped by the block. Glass and pure tones, never hiss.

import { BELL, hum, room, tone, bar, vary, type Kit, type SoundDef } from './synth';

const MECH_GROUP = 'Mechanics (the crystal world\'s, every world\'s default)';

/** A glassy hall: a longer, brighter room than a table's. */
const hall = (k: Kit) => room(k, { seconds: 0.9, mix: 0.3, tone: 5200 });

export const CRYSTAL_MECHANICS: SoundDef[] = [
  {
    id: 'beamOn',
    name: 'A light beam firing',
    group: MECH_GROUP,
    seconds: 1.3,
    variants: 3,
    parts: [
      'The charge: two soft tones a hair apart climb two octaves in 0.14 s, as the emitter glows up on screen.',
      'The shot: a round tone drops from about 1500 to 520 Hz as the beam leaves, with a small struck-glass ping on its front.',
      'The beam: a warm chord (330 Hz and its fifth, slightly beating) swells and fades in under a second. No hiss anywhere.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      for (const d of [1, 1.006]) hum(k, { seconds: 0.15, type: 'triangle', freq: [f * 0.67 * d, f * 2.67 * d], gain: (x) => 0.12 * (x / 0.15) ** 1.5 * Math.min(1, (0.15 - x) / 0.015), tone: 2400 }, r);
      tone(k, { type: 'triangle', freq: f * 4.5, glideTo: f * 1.6, glideTime: 0.2, t: 0.14, attack: 0.004, decay: 0.26, gain: 0.2 }, r);
      bar(k, { freq: f * 6, t: 0.14, gain: 0.08, decay: 0.4, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.13], [1.008, 0.1], [1.5, 0.07]] as const) tone(k, { freq: f * m, t: 0.15, attack: 0.09, decay: 0.75, gain: g }, r);
    },
  },
  {
    id: 'beamOff',
    name: 'A light beam going out',
    group: MECH_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: ['The beam\'s chord running down: the same two tones slide from 330 to about 90 Hz in under half a second, softening as they fall, with one dull glass tick as the emitter lets go.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      bar(k, { freq: f * 3, gain: 0.06, decay: 0.08, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.2], [1.5, 0.1]] as const) tone(k, { type: 'triangle', freq: f * m, glideTo: f * m * 0.27, glideTime: 0.42, attack: 0.008, decay: 0.45, gain: g }, r);
    },
  },
  {
    id: 'crystalLit',
    name: 'A receiver crystal waking in the light',
    group: MECH_GROUP,
    seconds: 1.6,
    variants: 3,
    parts: ['Three struck glass bars climbing a chord (880, 1320 and 1760 Hz), 50 ms apart, ringing out in the hall over a soft low swell: the crystal takes the light and blazes up.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 880, 0.01);
      [1, 1.5, 2].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.05, gain: 0.13 - i * 0.02, decay: 0.8, ratios: BELL }, r));
      tone(k, { freq: f / 2, attack: 0.05, decay: 0.5, gain: 0.12 }, r);
    },
  },
  {
    id: 'crystalDark',
    name: 'A receiver crystal going dark',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: ['The waking\'s first two notes the other way round (1320, then 880 Hz), short and muffled, over a small low sigh. Quieter than the waking: it happens every time the block\'s shadow falls.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 880, 0.01);
      [1.5, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.06, gain: 0.08, decay: 0.16, ratios: [1, 2.76] }, r));
      tone(k, { freq: f / 2, glideTo: f / 3, attack: 0.01, decay: 0.25, gain: 0.1 }, r);
    },
  },
  {
    id: 'crystalMelt',
    name: 'A crystal wall evaporating in a strong beam',
    group: MECH_GROUP,
    seconds: 2,
    variants: 3,
    parts: [
      'The whitening: a glass chord (330 Hz, its fifth and octave) swells for 0.4 s as the wall turns white.',
      'Coming apart: nine tiny glass bars climbing from about 1300 to 5200 Hz, each quieter and further apart than the last, as the dust lifts.',
      'The chord slides up a little and thins to nothing. No crackle or hiss.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.012);
      for (const [m, g] of [[1, 0.15], [1.5, 0.09], [2, 0.06]] as const) tone(k, { type: 'triangle', freq: f * m, glideTo: f * m * 1.12, glideTime: 1.1, attack: 0.38, decay: 0.75, gain: g }, r);
      [4, 5, 6, 8, 9, 10, 12, 13.5, 16].forEach((m, i) => bar(k, { freq: f * m, t: 0.36 + 0.06 * i + 0.006 * i * i, gain: 0.07 * 0.85 ** i, decay: 0.4, ratios: BELL }, r));
    },
  },
  {
    id: 'paneOn',
    name: 'Light panes filling as the beam gets to them',
    group: MECH_GROUP,
    seconds: 1.1,
    variants: 3,
    parts: ['Four small glass notes running up (587, 784, 988 and 1175 Hz), 28 ms apart, as the light runs along the lane, over a soft rounded swell at 294 Hz: something you can stand on. One for each lane, not each pane.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 587, 0.01);
      [1, 1.335, 1.683, 2].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.028, gain: 0.085 - i * 0.01, decay: 0.42, ratios: BELL }, r));
      tone(k, { type: 'triangle', freq: f / 2, attack: 0.04, decay: 0.38, gain: 0.13 }, r);
    },
  },
  {
    id: 'paneOff',
    name: 'Light panes going out',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: ['Three muffled glass notes running down (988, 784, 587 Hz), 30 ms apart, over a low tone that drops from 294 to about 150 Hz: the floor going from under you. One for all the panes that go at once.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 587, 0.01);
      [1.683, 1.335, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.03, gain: 0.075, decay: 0.13, ratios: [1, 2.76] }, r));
      tone(k, { type: 'triangle', freq: f / 2, glideTo: f / 3.9, glideTime: 0.22, attack: 0.008, decay: 0.26, gain: 0.15 }, r);
    },
  },
  {
    id: 'beamBlocked',
    name: 'A light beam stopped by the block standing in it',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 4,
    parts: [
      'The hit: a round low knock (220 falling to 130 Hz) with one struck-glass ping on top, as the light lands on the block\'s crystal side.',
      'The held beam: its own chord (330 Hz and the fifth), choked and trembling a little, dies away in a third of a second.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      tone(k, { freq: f * 0.67, glideTo: f * 0.4, glideTime: 0.09, attack: 0.003, decay: 0.14, gain: 0.26 }, r);
      bar(k, { freq: f * 4, gain: 0.08, decay: 0.24, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.11], [1.03, 0.09], [1.5, 0.05]] as const) tone(k, { type: 'triangle', freq: f * m, t: 0.01, attack: 0.012, decay: 0.3, gain: g }, r);
    },
  },
  {
    id: 'gemOn',
    name: 'The block turning to clear crystal',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['Five struck glass notes climbing a chord (440 to 1320 Hz), 45 ms apart, while a round tone slides up an octave under them: the stone going clear from the foot to the top.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 440, 0.01);
      [1, 1.25, 1.5, 2, 3].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.045, gain: 0.11 - i * 0.012, decay: 0.6, ratios: BELL }, r));
      tone(k, { type: 'triangle', freq: f / 2, glideTo: f, glideTime: 0.24, attack: 0.02, decay: 0.4, gain: 0.12 }, r);
    },
  },
  {
    id: 'gemOff',
    name: 'The block turning solid again',
    group: MECH_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: ['The same glass notes running down and muffled (880, 660, 440 Hz), 45 ms apart, ending on a low round knock (165 falling to 95 Hz): the weight coming back.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 440, 0.01);
      [2, 1.5, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.045, gain: 0.09, decay: 0.15, ratios: [1, 2.76] }, r));
      tone(k, { freq: f * 0.375, glideTo: f * 0.216, glideTime: 0.12, t: 0.12, attack: 0.004, decay: 0.2, gain: 0.26 }, r);
    },
  },
  {
    id: 'beamSplit',
    name: 'A light beam going through the crystal block',
    group: MECH_GROUP,
    seconds: 1.3,
    variants: 3,
    parts: ['One struck glass note (660 Hz) that opens into two, a fifth above and a fourth below (990 and 495 Hz), 60 ms later, over the beam\'s own warm chord: one light going in, more coming out.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 660, 0.01);
      bar(k, { freq: f, gain: 0.13, decay: 0.4, ratios: BELL }, r);
      for (const m of [1.5, 0.75]) bar(k, { freq: f * m, t: 0.06, gain: 0.1, decay: 0.65, ratios: BELL }, r);
      for (const [m, g] of [[0.5, 0.1], [0.504, 0.08]] as const) tone(k, { freq: f * m, t: 0.04, attack: 0.05, decay: 0.5, gain: g }, r);
    },
  },
  {
    id: 'beltTurn',
    name: 'Belts turning round as their crystal lights or goes dark',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: ['The drive letting go and catching the other way: a damped metal knock (210 Hz), the motor dipping and coming back up (130 falling to 70, then up to 140 Hz), and a second, higher knock (290 Hz) 230 ms later. Smooth tones and struck metal, no grit.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 1, 0.02);
      bar(k, { freq: 210 * f, gain: 0.25, decay: 0.1, ratios: [1, 2.76] }, r);
      tone(k, { type: 'triangle', freq: 130 * f, glideTo: 70 * f, glideTime: 0.12, attack: 0.01, decay: 0.16, gain: 0.22 }, r);
      tone(k, { type: 'triangle', freq: 70 * f, glideTo: 140 * f, glideTime: 0.16, t: 0.13, attack: 0.03, decay: 0.22, gain: 0.22 }, r);
      bar(k, { freq: 290 * f, t: 0.23, gain: 0.22, decay: 0.12, ratios: [1, 2.76] }, r);
    },
  },
];
