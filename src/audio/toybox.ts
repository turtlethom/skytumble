// Toybox's sounds (*Sound* in DESIGN.md): shape switches and tubes, which every later world starts from; the
// block on the pegboard, its toy-button switches and building-brick walls; and the playroom around the board: the
// toy train chugging round under everything, and its whistle now and then.

import { DROP_PARTS, dropIn } from './shared';
import { air, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** Hollow molded plastic: a thin shell rings at these ratios, nearer each other than wood's, and dies fast. */
const PLASTIC = [1, 1.72, 2.91];

/**
 * A plastic clack: the shell's ring (a few sines at plastic's ratios, gone in about 30 ms) and the tap of contact
 * (a short burst of noise through a resonant band above it), so it reads as hollow plastic and not as wood.
 */
function clack(k: Kit, o: { freq: number; t?: number; gain: number; decay?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  const f = vary(k.rand, o.freq, 0.04);
  PLASTIC.forEach((r, i) => tone(k, { freq: f * r, t, attack: 0.001, decay: (o.decay ?? 0.03) / (1 + i * 0.8), gain: (o.gain * [1, 0.6, 0.35][i]) }, to));
  noise(k, { t, decay: 0.01, gain: o.gain * 0.7, filter: 'bandpass', freq: f * 1.6, q: 3 }, to);
}

/** A small low body under a landing: the block's weight, as in the shared knock. */
function body(k: Kit, o: { freq: number; t?: number; weight: number }, to: AudioNode): void {
  tone(k, { freq: vary(k.rand, o.freq, 0.04), glideTo: o.freq * 0.7, t: o.t, decay: 0.07 + o.weight * 0.05, gain: 0.5 * o.weight }, to);
}

// ---- Shapes and tubes: every world's default ------------------------------------------------------------------

const MECH_GROUP = 'Mechanics (Toybox\'s, every world\'s default)';

export const TOY_MECHANICS: SoundDef[] = [
  ...(['shapeGrow', 'shapeShrink'] as const).map((id): SoundDef => ({
    id,
    name: id === 'shapeGrow' ? 'A shape switch: growing' : 'A shape switch: shrinking',
    group: MECH_GROUP,
    seconds: 0.75,
    variants: 2,
    parts: [
      id === 'shapeGrow'
        ? 'Growing, as a game\'s power-up (changed 2026-12-19, the user: "more like enlarging and shrinking ... more pronounced. almost like how mario games make getting bigger"; an original pattern, not anyone\'s tune): ten quick toy notes, 34 ms each, wobbling upward, each step up a little higher than the one before it fell back, from about 390 Hz to 1.2 kHz over the 0.36 s the block stretches, the last held a little longer.'
        : 'Shrinking, as a game\'s power-down: ten quick notes tumbling downward with a wobble, from about 1 kHz to 260 Hz, each a step down past where the last fell, the last two slower and sagging in pitch as the block squashes down.',
      'The notes are a soft toy tone, more toy xylophone than game console (changed 2026-12-19 from a square wave: "it sounds too much like we are playing an 8 bit game"): a triangle wave under a lowpass at 2.6 kHz, with a round sine an octave down for body.',
      'Under the first note the plastic snap (growing) or pop (shrinking) of a brick, quieter than before.',
    ],
    recipe: (k) => {
      const grow = id === 'shapeGrow';
      const r = room({ ...k, out: gainTo(k.ctx, k.out, grow ? 2.5 : 3.4) }, { seconds: 0.3, mix: 0.2, tone: 3200 });
      const toy = filtered(k, 'lowpass', 2600, r);
      // Semitones from the base note: a climb that keeps falling back a little (grow), or a tumble (shrink).
      const steps = grow ? [0, 7, 3, 10, 7, 14, 10, 17, 14, 21] : [17, 10, 14, 7, 10, 3, 7, 0, 3, -4];
      const base = vary(k.rand, grow ? 390 : 370, 0.02);
      const dt = 0.034;
      steps.forEach((st, i) => {
        const f = base * 2 ** (st / 12);
        const last = i === steps.length - 1;
        const len = last ? 0.16 : dt * 0.95;
        const sag = !grow && i >= steps.length - 2 ? f * 0.9 : undefined;
        tone(k, { freq: f, glideTo: sag, glideTime: len, type: 'triangle', t: i * dt, attack: 0.003, decay: len, gain: 0.06 }, toy);
        tone(k, { freq: f / 2, glideTo: sag && sag / 2, glideTime: len, type: 'sine', t: i * dt, attack: 0.003, decay: len, gain: 0.08 }, toy);
      });
      if (grow) clack(k, { freq: 1000, gain: 0.05 }, r);
      else noise(k, { decay: 0.018, gain: 0.04, filter: 'bandpass', freq: 900, q: 2 }, r);
    },
  })),
  {
    id: 'tubeRide',
    name: 'Through a tube',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [
      'Playful, in the shape switches\' toy voice (changed 2026-12-19 from air rushing down a pipe, the user: "the tube noises should have a similar theme to mario ... it should sound playful ... those gusts of it going through don\'t sound enjoyable or satisfying"; an original pattern): dropping into the pipe, a quick warbling run of twelve toy notes, 30 ms each, wobbling downward from about 700 Hz to 230 Hz (each falls, bounces back up a little, and falls further), a soft triangle under 2.4 kHz over a sine an octave down.',
      'A soft plastic tap as the block meets the mouth. It plays out whole, however short the tube (the ice\'s slide fades as the block stops; this doesn\'t), and the block pops out of the far mouth (the next sound). Until 2026-12-19 a tube ride played the ice\'s glass shimmer, as it moves like a slide.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 4) }, { seconds: 0.3, mix: 0.22, tone: 3000 });
      const toy = filtered(k, 'lowpass', 2400, r);
      clack(k, { freq: 700, gain: 0.04, decay: 0.03 }, r);
      const steps = [12, 9, 11, 7, 9, 5, 7, 3, 5, 1, 3, -8];
      const base = vary(k.rand, 350, 0.03);
      const dt = 0.03;
      steps.forEach((st, i) => {
        const f = base * 2 ** (st / 12);
        const last = i === steps.length - 1;
        const len = last ? 0.18 : dt * 0.95;
        tone(k, { freq: f, glideTo: last ? f * 0.8 : undefined, glideTime: len, type: 'triangle', t: 0.01 + i * dt, attack: 0.003, decay: len, gain: 0.05 }, toy);
        tone(k, { freq: f / 2, glideTo: last ? f * 0.4 : undefined, glideTime: len, type: 'sine', t: 0.01 + i * dt, attack: 0.003, decay: len, gain: 0.07 }, toy);
      });
    },
  },
  {
    id: 'tubePop',
    name: 'Out of a tube',
    group: MECH_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: [
      'Popping out of the far mouth: a bouncy rising bwoop (the toy voice gliding from 260 Hz up to 900 Hz in 90 ms, then a short higher blip a fifth above), over a hollow cork pop (noise around 700 Hz, 20 ms).',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 4.7) }, { seconds: 0.25, mix: 0.2, tone: 3000 });
      const toy = filtered(k, 'lowpass', 2600, r);
      noise(k, { decay: 0.02, gain: 0.08, filter: 'bandpass', freq: vary(k.rand, 700, 0.05), q: 2 }, r);
      const f = vary(k.rand, 900, 0.03);
      tone(k, { freq: 260, glideTo: f, glideTime: 0.09, type: 'triangle', attack: 0.004, decay: 0.1, gain: 0.05 }, toy);
      tone(k, { freq: 130, glideTo: f / 2, glideTime: 0.09, type: 'sine', attack: 0.004, decay: 0.1, gain: 0.07 }, toy);
      tone(k, { freq: f * 1.5, t: 0.1, type: 'triangle', attack: 0.003, decay: 0.07, gain: 0.035 }, toy);
      tone(k, { freq: f * 0.75, t: 0.1, type: 'sine', attack: 0.003, decay: 0.07, gain: 0.05 }, toy);
    },
  },
];

// ---- The block on the pegboard, its buttons and brick walls ----------------------------------------------

const BLOCK_GROUP = 'Toybox: the block';

export const TOY_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on the pegboard)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: [
      'Plastic on plastic: a hollow toy-brick clack (plastic\'s close ratios around 950 Hz, gone in 30 ms, with a tap of contact through a resonant band above it), brighter and hollower than wood, over the block\'s small low body (a sine near 120 Hz).',
    ],
    recipe: (k) => {
      k = { ...k, out: gainTo(k.ctx, k.out, 1.1) };
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 3000 });
      body(k, { freq: 120, weight: 0.9 }, r);
      clack(k, { freq: 950, gain: 0.26 }, filtered(k, 'lowpass', 5000, r));
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on the pegboard)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (1.15 kHz), as in the shared set.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 3000 });
      body(k, { freq: 165, weight: 0.65 }, r);
      clack(k, { freq: 1150, gain: 0.24 }, filtered(k, 'lowpass', 5000, r));
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on the pegboard)',
    group: BLOCK_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [...DROP_PARTS, 'On the pegboard: the standing landing\'s plastic clack at each bounce.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 3000 });
      const dry = filtered(k, 'lowpass', 5000, r);
      dropIn(k, r, (t, w) => {
        body(k, { freq: 150, t, weight: 0.85 * w }, r);
        clack(k, { freq: 1100 * (1 + (1 - w) * 0.08), t, gain: 0.26 * w }, dry);
      });
    },
  },
  {
    id: 'bump',
    name: 'Bump (building bricks)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 3,
    parts: [
      'Knocking against a brick wall: a sharper, higher clack (1.3 kHz), two plastic shells meeting.',
      'Then, 120 ms later, the block settling back onto the pegboard: the landing, muffled.',
    ],
    recipe: (k) => {
      k = { ...k, out: gainTo(k.ctx, k.out, 1.3) };
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 3000 });
      clack(k, { freq: 1300, gain: 0.3 }, r);
      const muffled = filtered(k, 'lowpass', 1500, r);
      body(k, { freq: 110, t: 0.12, weight: 0.7 }, muffled);
      clack(k, { freq: 800, t: 0.12, gain: 0.14 }, muffled);
    },
  },
  {
    id: 'switch',
    name: 'Round switch (a toy button)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 3,
    parts: ['A clicky toy button: a bright plastic click as it goes down (1.8 kHz, very short), and 80 ms later a softer one as its spring takes it back up.'],
    recipe: (k) => {
      k = { ...k, out: gainTo(k.ctx, k.out, 2.3) };
      const r = room(k, { seconds: 0.2, mix: 0.14, tone: 3500 });
      clack(k, { freq: 1800, gain: 0.22, decay: 0.018 }, r);
      clack(k, { freq: 1550, t: 0.08, gain: 0.1, decay: 0.015 }, r);
    },
  },
  {
    id: 'heavySwitch',
    name: 'X switch (a big toy button)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: ['A chunkier button pressed hard: two clicks as it passes its two stages (1.2 kHz, then 900 Hz, 50 ms apart), the second firmer with a low body under it, and a soft click back up.'],
    recipe: (k) => {
      k = { ...k, out: gainTo(k.ctx, k.out, 1.15) };
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 3200 });
      clack(k, { freq: 1200, gain: 0.16, decay: 0.02 }, r);
      clack(k, { freq: 900, t: 0.05, gain: 0.28, decay: 0.035 }, r);
      body(k, { freq: 130, t: 0.05, weight: 0.6 }, r);
      clack(k, { freq: 1350, t: 0.16, gain: 0.08, decay: 0.015 }, r);
    },
  },
  ...(['wallUp', 'wallDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'wallUp' ? 'Wall rising (bricks stacking)' : 'Wall sinking (bricks coming apart)',
    group: BLOCK_GROUP,
    seconds: 0.5,
    variants: 3,
    parts: [
      id === 'wallUp'
        ? 'Building bricks stacking up: a quick run of six plastic clicks over the 170 ms the wall rises, climbing from 900 Hz to 1.5 kHz as each row of studs snaps on, then a firmer clack and a small body as it tops out.'
        : 'Building bricks coming apart: the run falling, 1.4 kHz to 800 Hz, as each row pops off, then a dull low clack as it settles flat.',
    ],
    recipe: (k) => {
      const up = id === 'wallUp';
      k = { ...k, out: gainTo(k.ctx, k.out, up ? 1.45 : 1.7) };
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 3000 });
      const n = 6;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const f = up ? 900 * (1500 / 900) ** u : 1400 * (800 / 1400) ** u;
        clack(k, { freq: f, t: u * 0.15 + (k.rand() - 0.5) * 0.008 + 0.005, gain: 0.12, decay: 0.02 }, r);
      }
      clack(k, { freq: up ? 1300 : 650, t: 0.17, gain: up ? 0.22 : 0.18 }, r);
      body(k, { freq: up ? 140 : 100, t: 0.17, weight: 0.5 }, r);
    },
  })),
];

// ---- The playroom around the board ----------------------------------------------------------------------

/**
 * Toybox's bed: the toy steam train going round its track below the board, chugging (the user, 2026-12-19: "we
 * should have a train chugging sound in the background, as that is the main moving thing in the world").
 */
export const TOY_BED: SoundDef = {
  id: 'train',
  name: 'The toy train chugging round (the bed)',
  group: 'Toybox: world sounds',
  seconds: 21,
  loop: 20,
  parts: [
    'The chugging: soft puffs of steam, three a second, in fours with the first a little stronger (chuff-chuff-chuff-chuff): smooth low noise (under about 650 Hz, no hiss) swelling in 15 ms and dying in a tenth of a second, with a faint low thump in each, like a toy engine\'s piston.',
    'The wheels: a pair of small plastic clicks over a rail join with every fourth puff, quiet.',
    'Once a loop the train comes round in front: the chugging swells a little and brightens, then it goes round the back, softer and duller.',
    'Sixty puffs in the 20 second loop, so there is no seam.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.21);
    const near = (s: number) => 0.6 + 0.4 * Math.sin((2 * Math.PI * s) / L);
    const puffs = 60;
    for (let i = 0; i < puffs; i++) {
      const s = (i * L) / puffs + 0.01;
      const level = near(s) * (i % 4 === 0 ? 1 : 0.7) * (0.92 + 0.08 * k.rand());
      const top = 420 + 230 * near(s);
      air(k, { t: s, seconds: 0.16, filter: 'lowpass', q: 0.9, freq: [top * 0.8, top, top * 0.7], gain: (x) => 1.3 * level * (x < 0.015 ? x / 0.015 : Math.exp(-(x - 0.015) / 0.045)) }, out);
      tone(k, { freq: vary(k.rand, 85, 0.03), glideTo: 65, t: s, attack: 0.008, decay: 0.07, gain: 0.12 * level }, out);
      if (i % 4 === 2) {
        const wheel = filtered(k, 'lowpass', 1800 + 2200 * near(s), out);
        clack(k, { freq: vary(k.rand, 1300, 0.03), t: s + 0.05, gain: 0.05 * near(s), decay: 0.02 }, wheel);
        clack(k, { freq: vary(k.rand, 1150, 0.03), t: s + 0.14, gain: 0.04 * near(s), decay: 0.02 }, wheel);
      }
    }
  },
};

/**
 * Toybox's world sounds: only the train's whistle now (2026-12-19, the user: "i kind of don't like the ambient world
 * sounds, especially that weird white noise sound"; the spinning top's whirr, a wind-up toy and tumbling bricks
 * were dropped), a pure tone with no breath in it, now and then.
 */
export const TOY_AMBIENCE: SoundDef[] = [
  {
    id: 'whistle',
    name: 'The train\'s whistle',
    group: 'Toybox: world sounds',
    seconds: 2.2,
    variants: 3,
    parts: [
      'A toy train\'s whistle, a little way off: two toots of two soft tones together (about 880 Hz and a third below, as a toy whistle\'s two pipes), each easing in over 30 ms and out, the second a little longer. Pure tones only, no breath noise.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.38) }, { tone: 2500, mix: 0.4, seconds: 1.2 });
      const f = vary(k.rand, 880, 0.04);
      for (const [t, len] of [[0.05, 0.22], [0.38, 0.45]] as const) {
        for (const p of [f, f * 0.84]) {
          hum(k, { t, seconds: len, type: 'sine', tone: 3000, freq: [p, p * 0.995], gain: (x) => 0.12 * Math.min(x / 0.03, 1, (len - x) / 0.06) }, out);
          hum(k, { t, seconds: len, type: 'sine', tone: 3000, freq: [2 * p, 2 * p * 0.995], gain: (x) => 0.012 * Math.min(x / 0.03, 1, (len - x) / 0.06) }, out);
        }
      }
    },
  },
];
