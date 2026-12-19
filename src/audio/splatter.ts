// Splatter Studio's sounds (*Sound* in DESIGN.md): splitting, joining and Tab, the paint (a coat, a mix, mud and the
// wash) and the stencil gates, which every later world starts from; the block on the stretched-canvas floor; and the
// lamp-lit studio around the board: the cat purring in its loaf, and now and then its meow, a creak, a brush on a jar,
// a dropped pencil.

import { DROP_PARTS, dropIn, knock } from './shared';
import { WOOD, air, bar, far, filtered, gainTo, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** A round bubble: a sine whose pitch springs up as it sounds, the voice of splitting, joining and Tab. */
function bubble(k: Kit, o: { freq: number; rise: number; t?: number; len: number; gain: number }, to: AudioNode): void {
  const f = vary(k.rand, o.freq, 0.03);
  tone(k, { freq: f, glideTo: f * o.rise, glideTime: o.len, t: o.t, attack: 0.004, decay: o.len * 1.4, gain: o.gain }, to);
}

/**
 * Stretched canvas taking the block: a soft, low, slightly drum-like thup. A membrane's fundamental dropping in
 * pitch as it gives, its first overtone (1.59, a drumhead's), and a short puff of smooth low noise, nothing bright.
 */
function thump(k: Kit, o: { freq: number; t?: number; gain: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  const f = vary(k.rand, o.freq, 0.04);
  tone(k, { freq: f, glideTo: f * 0.78, glideTime: 0.07, t, attack: 0.002, decay: 0.1, gain: o.gain }, to);
  tone(k, { freq: f * 1.59, glideTo: f * 1.4, glideTime: 0.05, t, attack: 0.002, decay: 0.045, gain: o.gain * 0.4 }, to);
  noise(k, { t, decay: 0.022, gain: o.gain * 0.5, filter: 'lowpass', freq: 1100, q: 0.7 }, to);
}

/**
 * Wet paint going on, freshly applied (2026-12-19, the user: "the paint tiles should sound more wet, like paint being
 * freshly applied"). A splat: smooth noise through a resonant lowpass sweeping down fast from about 2.5 kHz, the
 * slap of a thick wet coat; a soft wet thup under it; a brush smearing it on (a band of noise gliding up); and the
 * tack of the fresh coat, a few tiny bubbles popping in it.
 */
function splotch(k: Kit, o: { t?: number; gain: number; low?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  const low = o.low ?? 1;
  air(k, { t, seconds: 0.14, filter: 'lowpass', q: 4.5, freq: (x) => low * (280 + 2200 * Math.exp(-x / 0.025)), gain: (x) => o.gain * (x < 0.004 ? x / 0.004 : Math.exp(-(x - 0.004) / 0.035)) }, to);
  tone(k, { freq: vary(k.rand, 230 * low, 0.05), glideTo: 120 * low, glideTime: 0.07, t, attack: 0.003, decay: 0.07, gain: o.gain * 0.4 }, to);
  air(k, { t: t + 0.02, seconds: 0.2, filter: 'bandpass', q: 2.5, freq: [500 * low, 900 * low, 1300 * low], gain: (x) => o.gain * 0.35 * Math.sin((Math.PI * x) / 0.2) }, to);
  for (let i = 0; i < 4; i++) {
    bubble(k, { freq: vary(k.rand, 1100 * low, 0.3), rise: 1.7, t: t + 0.035 + i * 0.03 + k.rand() * 0.015, len: 0.012, gain: o.gain * 0.16 * (1 - i * 0.15) }, to);
  }
}

// ---- Splitting, paint and the stencil gates: every world's default ---------------------------------------------

const MECH_GROUP = 'Mechanics (Splatter Studio\'s, every world\'s default)';

export const SPLATTER_MECHANICS: SoundDef[] = [
  {
    id: 'split',
    name: 'Splitting in two',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: [
      'A big action, something gooey torn apart (2026-12-19, the user: "the splitting noise should be more distinct", then "still needs to be more pronounced in some way, it seems too muted and not very powerful"). The stretch builds over the 0.16 s squash: a wet band rising 300 Hz → 1.4 kHz and a tone straining up under it (a triangle 160 → 480 Hz), both swelling.',
      'Then the snap, with weight: a low thump dropping 120 → 50 Hz (the launch pad\'s kind of punch), a sharp pop under 5 kHz, a bright bloop springing 500 Hz → 1.4 kHz, and a big wet splat falling away, in a little more room.',
      'And 0.3 s in, the new cube landing to the side with a firm thup.',
      'About −17.5 dB, as loud as a launch pad and well above a roll.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.3) }, { seconds: 0.45, mix: 0.24, tone: 4000 });
      air(k, { seconds: 0.17, filter: 'bandpass', q: 5, freq: [300, 600, 1400], gain: (x) => 0.26 * (x / 0.17) ** 1.5 }, r);
      tone(k, { freq: vary(k.rand, 160, 0.04), glideTo: 480, glideTime: 0.16, type: 'triangle', attack: 0.1, decay: 0.1, gain: 0.1 }, filtered(k, 'lowpass', 1800, r));
      const snap = 0.16;
      tone(k, { freq: 120, glideTo: 50, glideTime: 0.12, t: snap, attack: 0.002, decay: 0.16, gain: 0.55 }, r);
      noise(k, { t: snap, decay: 0.01, gain: 0.3, filter: 'lowpass', freq: 5000, q: 0.7 }, r);
      bubble(k, { freq: 500, rise: 2.8, t: snap, len: 0.04, gain: 0.3 }, r);
      air(k, { t: snap + 0.008, seconds: 0.18, filter: 'lowpass', q: 4.5, freq: (x) => 300 + 2400 * Math.exp(-x / 0.03), gain: (x) => 0.3 * Math.exp(-x / 0.045) }, r);
      tone(k, { freq: vary(k.rand, 170, 0.04), glideTo: 110, t: 0.3, attack: 0.003, decay: 0.09, gain: 0.3 }, r);
      noise(k, { t: 0.3, decay: 0.02, gain: 0.08, filter: 'lowpass', freq: 1100, q: 0.7 }, r);
    },
  },
  {
    id: 'join',
    name: 'Two cubes joining',
    group: MECH_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: ['The split backwards: two bubbles meeting in one soft plop, a bloop falling from 700 Hz to 280 Hz as the cubes press together, over a small low body (the block whole again).'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.98) }, { seconds: 0.3, mix: 0.2, tone: 3500 });
      noise(k, { decay: 0.016, gain: 0.1, filter: 'lowpass', freq: 1000, q: 0.7 }, r);
      bubble(k, { freq: 700, rise: 0.4, len: 0.08, gain: 0.24 }, r);
      tone(k, { freq: vary(k.rand, 150, 0.04), glideTo: 110, t: 0.03, attack: 0.004, decay: 0.12, gain: 0.3 }, r);
    },
  },
  {
    id: 'swap',
    name: 'Tab: the other cube',
    group: MECH_GROUP,
    seconds: 0.25,
    variants: 3,
    parts: ['A small soft bubble blip, 620 Hz springing up to 900 Hz in 30 ms, as the marker hops to the other cube: the split\'s voice, quieter than a roll.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.08) }, { seconds: 0.2, mix: 0.18, tone: 3500 });
      bubble(k, { freq: 620, rise: 1.45, len: 0.03, gain: 0.2 }, r);
    },
  },
  {
    id: 'paint',
    name: 'Paint: a coat',
    group: MECH_GROUP,
    seconds: 0.4,
    variants: 4,
    parts: ['Freshly applied (the user\'s pick of wet and squishy, made wetter 2026-12-19): a wet splat, smooth noise through a resonant lowpass sweeping down from 2.5 kHz, with a soft thup under it; a brush smearing it on, a band of noise gliding 500 Hz → 1.3 kHz over 0.2 s; and the tack of the fresh coat, four tiny bubbles popping in it. No grit.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.8) }, { seconds: 0.25, mix: 0.18, tone: 3000 });
      splotch(k, { gain: 0.3 }, r);
    },
  },
  {
    id: 'paintMix',
    name: 'Paint: two colors mixing',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: [
      'The satisfying one, two colors making purple, orange or green: the splotch, then a swirl of four bubbles rising one after another (380 Hz, then a third higher each time, 65 ms apart), each springing up as it pops.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 2.08) }, { seconds: 0.3, mix: 0.2, tone: 3200 });
      splotch(k, { gain: 0.26 }, r);
      for (let i = 0; i < 4; i++) bubble(k, { freq: 380 * 1.26 ** i, rise: 1.6, t: 0.08 + i * 0.065, len: 0.035, gain: 0.11 }, r);
    },
  },
  {
    id: 'paintMud',
    name: 'Paint: mud',
    group: MECH_GROUP,
    seconds: 0.75,
    variants: 3,
    parts: [
      'A coat on a mix: a low, comic, sinking glop. The splotch an octave lower, a heavy tone sagging from 210 Hz to 85 Hz over a quarter second, then one lazy bubble burping up slowly (130 → 210 Hz) and a smaller one after it.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.97) }, { seconds: 0.3, mix: 0.18, tone: 2200 });
      splotch(k, { gain: 0.24, low: 0.55 }, r);
      tone(k, { freq: vary(k.rand, 210, 0.04), glideTo: 85, glideTime: 0.26, attack: 0.01, decay: 0.26, gain: 0.3 }, r);
      bubble(k, { freq: 130, rise: 1.6, t: 0.32, len: 0.07, gain: 0.2 }, r);
      bubble(k, { freq: 170, rise: 1.5, t: 0.46, len: 0.05, gain: 0.11 }, r);
    },
  },
  {
    id: 'wash',
    name: 'The wash: rinsed bare',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [
      'Water, made of water\'s own sounds (2026-12-19, the user: "the wash tile also doesn\'t sound wet, it sounds like sand and wind"; the bands of noise it was made of are gone). A splash: a short wet splat (smooth noise through a resonant lowpass sweeping down from 2 kHz, gone in 50 ms) and a cluster of twelve bubbles in the first 0.15 s, each a sine springing up in pitch, 400 Hz to 1.4 kHz.',
      'Then the rinse running off: seven smaller, higher drops, further apart and fading, and a last drip or two.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.6) }, { seconds: 0.35, mix: 0.24, tone: 3600 });
      air(k, { seconds: 0.12, filter: 'lowpass', q: 4.5, freq: (x) => 350 + 1700 * Math.exp(-x / 0.02), gain: (x) => 0.22 * (x < 0.004 ? x / 0.004 : Math.exp(-(x - 0.004) / 0.025)) }, r);
      for (let i = 0; i < 12; i++) {
        bubble(k, { freq: 400 + 1000 * k.rand(), rise: 1.6 + k.rand() * 0.6, t: 0.005 + k.rand() * 0.15, len: 0.015 + k.rand() * 0.02, gain: 0.09 + k.rand() * 0.06 }, r);
      }
      let t = 0.17;
      for (let i = 0; i < 7; i++) {
        bubble(k, { freq: vary(k.rand, 1000, 0.25), rise: 1.8, t, len: 0.014, gain: 0.08 * (1 - i * 0.1) }, r);
        t += 0.03 + i * 0.012 + k.rand() * 0.02;
      }
      bubble(k, { freq: vary(k.rand, 850, 0.1), rise: 2, t: t + 0.06, len: 0.022, gain: 0.07 }, r);
    },
  },
  {
    id: 'gateDown',
    name: 'A stencil gate dropping',
    group: MECH_GROUP,
    seconds: 0.4,
    variants: 3,
    parts: ['The gate\'s sheets sliding down into their slots in the floor (140 ms on screen): a soft wooden slide, smooth noise in a band falling 700 → 450 Hz, and a low wooden thunk as they bottom out.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.34) }, { seconds: 0.25, mix: 0.16, tone: 3000 });
      air(k, { seconds: 0.14, filter: 'bandpass', q: 1.3, freq: [700, 600, 450], gain: (x) => 0.12 * Math.sin((Math.PI * Math.min(x, 0.14)) / 0.14) }, r);
      bar(k, { freq: vary(k.rand, 420, 0.04), t: 0.13, gain: 0.2, decay: 0.08, ratios: WOOD }, r);
      tone(k, { freq: 130, glideTo: 95, t: 0.13, decay: 0.08, gain: 0.25 }, r);
    },
  },
  {
    id: 'gateUp',
    name: 'A stencil gate rising',
    group: MECH_GROUP,
    seconds: 0.35,
    variants: 3,
    parts: ['The sheets sliding back up: the slide rising 450 → 750 Hz, and a small wooden click as they seat, higher and lighter than the thunk going down.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.92) }, { seconds: 0.25, mix: 0.16, tone: 3000 });
      air(k, { seconds: 0.14, filter: 'bandpass', q: 1.3, freq: [450, 600, 750], gain: (x) => 0.1 * Math.sin((Math.PI * Math.min(x, 0.14)) / 0.14) }, r);
      bar(k, { freq: vary(k.rand, 820, 0.04), t: 0.13, gain: 0.16, decay: 0.05, ratios: WOOD }, r);
    },
  },
];

// ---- The block on the canvas --------------------------------------------------------------------------------------

const BLOCK_GROUP = 'Splatter Studio: the block';

export const SPLATTER_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on canvas)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: ['Stretched canvas giving under the block (the user\'s pick, 2026-12-19): a soft, low, slightly drum-like thup, a membrane near 150 Hz dropping a little as it gives, its drumhead overtone, and a puff of smooth low noise. Softer and duller than wood.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.12) }, { seconds: 0.22, mix: 0.15, tone: 2800 });
      thump(k, { freq: 150, gain: 0.5 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on canvas)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (190 Hz).'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.0) }, { seconds: 0.22, mix: 0.15, tone: 2800 });
      thump(k, { freq: 190, gain: 0.42 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on canvas)',
    group: BLOCK_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [...DROP_PARTS, 'On canvas: the standing landing\'s thup at each bounce.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.08) }, { seconds: 0.3, mix: 0.18, tone: 2800 });
      dropIn(k, r, (t, w) => thump(k, { freq: 170 * (1 + (1 - w) * 0.1), t, gain: 0.5 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump (on canvas)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 3,
    parts: ['Knocking against a wall: the shared wooden knock, then, 120 ms later, the block settling back onto the canvas with a muffled thup.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.73) }, { seconds: 0.22, mix: 0.15, tone: 2800 });
      knock(k, { body: 140, wood: 700, click: 2400, weight: 0.7, clickGain: 0.12 }, r);
      thump(k, { freq: 140, t: 0.12, gain: 0.3 }, filtered(k, 'lowpass', 1200, r));
    },
  },
];

// ---- Splatter Studio's tubes ----------------------------------------------------------------------------------------

/**
 * Every world's tubes sound different (the user, 2026-12-19: "tubes across different levels will always sound
 * different"). Splatter Studio's are wet (the user: "it should have a more wet sound when traveling"): paint and
 * water glugging through the glass.
 */
export const SPLATTER_TUBES: SoundDef[] = [
  {
    id: 'tubeRide',
    name: 'Through a tube (wet)',
    group: BLOCK_GROUP,
    seconds: 0.85,
    variants: 3,
    parts: [
      'A wet slurp in: smooth noise through a resonant lowpass sweeping down from 1.8 kHz, as the mouth takes the block.',
      'Then the ride, liquid glugging through the glass: ten low bubbles (about 220 to 480 Hz, each springing up in pitch) at an uneven 40 to 60 ms, softer as they go, over a smooth low wash of liquid under 600 Hz. It plays out whole, however short the tube.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.8) }, { seconds: 0.35, mix: 0.25, tone: 2600 });
      air(k, { seconds: 0.14, filter: 'lowpass', q: 4, freq: (x) => 300 + 1500 * Math.exp(-x / 0.03), gain: (x) => 0.2 * (x < 0.006 ? x / 0.006 : Math.exp(-(x - 0.006) / 0.04)) }, r);
      air(k, { t: 0.05, seconds: 0.6, filter: 'lowpass', q: 0.8, freq: [600, 450, 350], gain: (x) => 0.09 * Math.min(1, x / 0.05) * (1 - x / 0.6) }, r);
      let t = 0.07;
      for (let i = 0; i < 10; i++) {
        bubble(k, { freq: vary(k.rand, 220 + 260 * k.rand(), 0.05), rise: 1.8, t, len: 0.03, gain: 0.2 * (1 - i * 0.07) }, r);
        t += 0.04 + k.rand() * 0.02;
      }
    },
  },
  {
    id: 'tubePop',
    name: 'Out of a tube (wet)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: ['A wet shloop out of the far mouth: a round bloop springing 280 → 800 Hz and a splat falling after it, and a drip or two.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.36) }, { seconds: 0.3, mix: 0.22, tone: 3000 });
      bubble(k, { freq: 280, rise: 2.85, len: 0.06, gain: 0.24 }, r);
      air(k, { t: 0.03, seconds: 0.12, filter: 'lowpass', q: 4, freq: (x) => 300 + 1600 * Math.exp(-x / 0.025), gain: (x) => 0.18 * Math.exp(-x / 0.03) }, r);
      for (let i = 0; i < 1 + Math.floor(k.rand() * 2); i++) bubble(k, { freq: vary(k.rand, 950, 0.1), rise: 1.8, t: 0.16 + i * 0.08, len: 0.02, gain: 0.07 }, r);
    },
  },
];

// ---- The studio around the board -----------------------------------------------------------------------------------

const WORLD_GROUP = 'Splatter Studio: world sounds';

/** A curve's points `per` a second over `seconds`, finer than `air` and `hum` sample theirs: a purr or a trill. */
function points(f: (s: number) => number, seconds: number, per = 500): Float32Array {
  const n = Math.max(2, Math.ceil(seconds * per));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = f((i / (n - 1)) * seconds);
  return out;
}

/** One breath in the purr's 20 s loop: eight a loop, 2.5 s each, out for 1.3 s and in for 0.9 s, a pause between. */
const BREATH_S = 2.5;
function breath(s: number): { level: number; rate: number } {
  const x = s % BREATH_S;
  if (x < 1.3) return { level: Math.sin((Math.PI * x) / 1.3) ** 0.7, rate: 24 };
  if (x < 1.45) return { level: 0, rate: 26 };
  if (x < 2.35) return { level: 0.6 * Math.sin((Math.PI * (x - 1.45)) / 0.9) ** 0.7, rate: 28 };
  return { level: 0, rate: 25 };
}

/**
 * Splatter Studio's bed: the cat purring in its loaf by the easels (the user's pick, 2026-12-19). A purr is the
 * throat buzzing 24 to 28 times a second, out on the breath and in, softer: smooth low noise and a low buzz pulsed
 * at that rate, the level riding the breath.
 */
export const SPLATTER_BED: SoundDef = {
  id: 'purr',
  name: 'The cat purring (the bed)',
  group: WORLD_GROUP,
  seconds: 21,
  loop: 20,
  parts: [
    'The cat in its loaf, purring: the throat\'s buzz pulsing 24 times a second breathing out (1.3 s) and 28 breathing in (0.9 s, softer), eight breaths a loop with a short pause between, so it swells and settles like breathing.',
    'Made of smooth low noise (under about 450 Hz) and a low sawtooth buzz at the pulse rate under 320 Hz, both pulsed by the purr: warm, close, and quiet.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.14);
    // The throat's sound goes through `pulsed`, whose gain is the breath's level times (1 + a sine at the purr's
    // rate) / 2: a steady half from a constant source, and the swing from an oscillator, both scaled by the breath.
    const pulsed = k.ctx.createGain();
    pulsed.gain.value = 0;
    pulsed.connect(filtered(k, 'lowpass', 450, out));
    const half = points((s) => 0.5 * breath(s).level, L, 120);
    const steady = k.ctx.createConstantSource();
    steady.offset.setValueCurveAtTime(half, 0, L);
    steady.connect(pulsed.gain);
    const lfo = k.ctx.createOscillator();
    lfo.frequency.setValueCurveAtTime(points((s) => breath(s).rate, L, 60), 0, L);
    const swing = k.ctx.createGain();
    swing.gain.value = 0;
    swing.gain.setValueCurveAtTime(half, 0, L);
    lfo.connect(swing).connect(pulsed.gain);
    air(k, { seconds: L, filter: 'lowpass', q: 0.6, freq: [380, 380], gain: [1, 1] }, pulsed);
    const buzz = k.ctx.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueCurveAtTime(points((s) => breath(s).rate * 4, L, 60), 0, L);
    buzz.connect(gainTo(k.ctx, filtered(k, 'lowpass', 320, pulsed), 0.35));
    for (const n of [lfo, steady, buzz]) (n.start(0), n.stop(L));
  },
};

/** A cat's voice: a sawtooth on a pitch contour through two moving vocal formants, so it reads as a mouth opening. */
function voice(k: Kit, o: { t: number; seconds: number; pitch: (s: number) => number; gain: (s: number) => number; f1: (s: number) => number; f2: (s: number) => number }, to: AudioNode): void {
  const osc = k.ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueCurveAtTime(points(o.pitch, o.seconds), o.t, o.seconds);
  const g = k.ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(points(o.gain, o.seconds), o.t, o.seconds);
  osc.connect(g);
  for (const [f, q, level] of [[o.f1, 5, 1], [o.f2, 8, 0.55]] as const) {
    const bp = k.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueCurveAtTime(points(f, o.seconds, 200), o.t, o.seconds);
    g.connect(bp).connect(gainTo(k.ctx, to, level));
  }
  osc.start(o.t);
  osc.stop(o.t + o.seconds + 0.02);
}

const ease = (a: number, b: number, u: number) => a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u))));

export const SPLATTER_AMBIENCE: SoundDef[] = [
  {
    id: 'meow',
    name: 'The cat: a meow or a mrrp',
    group: WORLD_GROUP,
    seconds: 1.4,
    variants: 4,
    weight: 4,
    parts: [
      'The cat waking a moment (the user, 2026-12-19: "definitely want to hear the occasional cat meow"). A meow, 0.6 to 0.8 s: the voice rising from about 520 Hz to 760 Hz and falling to 450, the mouth opening from a closed "m" (formants near 450 Hz and 2.1 kHz) to a wide "ow" (900 Hz and 1.2 kHz) and closing; a little waver.',
      'Or a sleepy mrrp, 0.35 s: a rolled trill (the voice pulsing 28 times a second for its first 0.15 s) rising 420 → 640 Hz, mouth half open.',
      'Close and soft, in the studio\'s small room.',
    ],
    recipe: (k) => {
      const out = room({ ...k, out: gainTo(k.ctx, k.out, 0.34) }, { seconds: 0.5, mix: 0.22, tone: 4200 });
      const lp = filtered(k, 'lowpass', 4500, out);
      const t = 0.05;
      if (k.rand() < 0.6) {
        const len = 0.6 + k.rand() * 0.2;
        const top = vary(k.rand, 760, 0.08);
        const u = (s: number) => s / len;
        voice(k, {
          t, seconds: len,
          pitch: (s) => (u(s) < 0.35 ? ease(520, top, u(s) / 0.35) : ease(top, 450, (u(s) - 0.35) / 0.65)) * (1 + 0.012 * Math.sin(2 * Math.PI * 6 * s)),
          gain: (s) => 0.5 * Math.min(1, s / 0.06, (len - s) / 0.15),
          f1: (s) => (u(s) < 0.4 ? ease(450, 900, u(s) / 0.4) : ease(900, 600, (u(s) - 0.4) / 0.6)),
          f2: (s) => (u(s) < 0.4 ? ease(2100, 1250, u(s) / 0.4) : ease(1250, 1100, (u(s) - 0.4) / 0.6)),
        }, lp);
      } else {
        const len = 0.35;
        const top = vary(k.rand, 640, 0.06);
        voice(k, {
          t, seconds: len,
          pitch: (s) => ease(420, top, s / len),
          gain: (s) => 0.55 * Math.min(1, s / 0.03, (len - s) / 0.1) * (s < 0.15 ? 0.55 + 0.45 * Math.sin(2 * Math.PI * 28 * s) : 1),
          f1: (s) => ease(500, 750, s / len),
          f2: (s) => ease(1900, 1500, s / len),
        }, lp);
      }
    },
  },
  {
    id: 'creak',
    name: 'A floorboard or the easel creaking',
    group: WORLD_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['Old wood settling, a little way off: a slow creak, the wood\'s stick and slip (a low buzz, 45 to 90 a second, wandering) through a resonant band near 700 Hz, swelling and fading over half a second, soft.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.3) }, { tone: 2500, mix: 0.4, seconds: 0.8 });
      const len = 0.45 + k.rand() * 0.25;
      const osc = k.ctx.createOscillator();
      osc.type = 'sawtooth';
      const a = 45 + k.rand() * 20;
      osc.frequency.setValueCurveAtTime(points((s) => a + 40 * Math.sin((Math.PI * s) / len) + 6 * Math.sin(2 * Math.PI * 7 * s), len), 0.05, len);
      const g = k.ctx.createGain();
      g.gain.value = 0;
      g.gain.setValueCurveAtTime(points((s) => 0.5 * Math.sin((Math.PI * s) / len) ** 1.5, len), 0.05, len);
      const bp = k.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 6;
      bp.frequency.value = vary(k.rand, 700, 0.15);
      osc.connect(g).connect(bp).connect(out);
      osc.start(0.05);
      osc.stop(0.05 + len + 0.02);
    },
  },
  {
    id: 'jar',
    name: 'A brush tapped on the water jar',
    group: WORLD_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['Someone off at an easel rinsing a brush: two or three quick taps of a brush handle on a glass jar (a short glass ring near 1.6 kHz, gone in a tenth of a second, not a chime), then a soft swish of the water.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.24) }, { tone: 3200, mix: 0.4, seconds: 0.8 });
      const f = vary(k.rand, 1600, 0.06);
      const taps = 2 + Math.floor(k.rand() * 2);
      for (let i = 0; i < taps; i++) bar(k, { freq: f * (1 + (k.rand() - 0.5) * 0.02), t: 0.05 + i * 0.11, gain: 0.12 * (1 - i * 0.15), decay: 0.1, ratios: [1, 2.32, 4.25] }, out);
      const t = 0.1 + taps * 0.11;
      air(k, { t, seconds: 0.4, filter: 'lowpass', q: 0.8, freq: [600, 1000, 500], gain: (x) => 0.12 * Math.sin((Math.PI * x) / 0.4) }, out);
    },
  },
  {
    id: 'pencil',
    name: 'A pencil dropped, rolling away',
    group: WORLD_GROUP,
    seconds: 1.8,
    variants: 3,
    parts: ['A pencil falling off a table across the room: a light wooden tick as it lands, a bounce, then a few soft hollow ticks slowing as its six sides roll it to a stop.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.1) }, { tone: 3000, mix: 0.4, seconds: 0.8 });
      const f = vary(k.rand, 1400, 0.06);
      bar(k, { freq: f, t: 0.05, gain: 0.2, decay: 0.05, ratios: WOOD }, out);
      bar(k, { freq: f * 1.05, t: 0.17, gain: 0.12, decay: 0.04, ratios: WOOD }, out);
      let t = 0.26;
      let gap = 0.06;
      for (let i = 0; i < 7; i++) {
        bar(k, { freq: f * 0.8 * (1 + (k.rand() - 0.5) * 0.04), t, gain: 0.07 * (1 - i * 0.1), decay: 0.03, ratios: WOOD }, out);
        t += gap;
        gap *= 1.22;
      }
    },
  },
];
