// Starfall's sounds (*Sound* in DESIGN.md): the flip, rings locking and opening, and the Space-bar peek, which
// every later world with two floors starts from; the block on the meadow; and the world around the board: a faint
// hum under near silence, radar pings, the satellite and a town bell from the world below.

import { DROP_PARTS, dropIn, knock } from './shared';
import { METAL, STONE, air, bar, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** The flip's length on screen (world.ts's FLIP_MS). */
const FLIP_S = 0.8;

// ---- Flips, rings and peeking: every world's default ---------------------------------------------------------

const MECH_GROUP = 'Mechanics (Starfall\'s, every world\'s default)';

export const FLIP_SOUNDS: SoundDef[] = [
  ...(['flipUp', 'flipDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'flipUp' ? 'Flipping up to the ceiling' : 'Flipping down to the ground',
    group: MECH_GROUP,
    seconds: 1.3,
    variants: 4,
    parts: [
      'A machine, not chimes (changed 2026-12-19, the user: "the teleporter in starfall should also sound more mechanical, as it sounds to chimey"). The ring engaging: a relay clunk (iron\'s ratios at 520 Hz over a short low knock) as the flip starts.',
      'Its power: two buzzing hums a few hertz apart (sawtooths through a lowpass at 800 Hz), so they throb like a transformer, swelling through the 0.8 s flip and climbing an octave going up to the ceiling (75 to 150 Hz), sinking one going down to the ground; a fast flutter (14 a second) in their level as the field holds the block.',
      'Over the hum, a higher energy whine (added 2026-12-19: "maybe it could be combined with a higher frequency sound too"): a soft triangle wave gliding an octave with the hum, 600 Hz to 1.2 kHz going up and back down going down, wavering 7 times a second, under a lowpass at 2.5 kHz and quieter than the hum.',
      'Under it a smooth swoosh (wide band noise under 1.2 kHz) as the block turns over, quieter than the hum.',
      'Arriving: a clamp as it lands on the other floor, a lower, firmer metal clunk over a soft thud, and the hum cut off.',
    ],
    recipe: (k) => {
      const up = id === 'flipUp';
      const r = room(k, { seconds: 0.4, mix: 0.22, tone: 2800 });
      bar(k, { freq: vary(k.rand, 520, 0.04), gain: 0.22, decay: 0.045, ratios: METAL, gains: [1, 0.45, 0.25] }, r);
      tone(k, { freq: vary(k.rand, 140, 0.04), glideTo: 100, decay: 0.06, gain: 0.25 }, r);
      const [lo, hi] = up ? [75, 150] : [150, 75];
      const pitch = (s: number) => lo * (hi / lo) ** Math.min(s / FLIP_S, 1);
      const level = (s: number) => Math.sin(Math.PI * Math.min(s / FLIP_S, 1)) ** 0.7 * (0.8 + 0.2 * Math.sin(2 * Math.PI * 14 * s));
      hum(k, { t: 0.04, seconds: FLIP_S - 0.02, type: 'triangle', tone: 2500, freq: (s) => pitch(s) * 8 * (1 + 0.015 * Math.sin(2 * Math.PI * 7 * s)), gain: (s) => 0.035 * Math.sin(Math.PI * Math.min(s / (FLIP_S - 0.02), 1)) ** 1.2 }, r);
      for (const detune of [1, 1.025]) hum(k, { t: 0.02, seconds: FLIP_S, tone: 800, freq: (s) => pitch(s) * detune, gain: (s) => 0.1 * level(s) }, r);
      air(k, { t: 0.05, seconds: FLIP_S, q: 0.7, freq: (s) => 500 + 500 * Math.sin(Math.PI * Math.min(s / FLIP_S, 1)), gain: (s) => 0.22 * Math.sin(Math.PI * Math.min(s / FLIP_S, 1)) ** 1.5 }, filtered(k, 'lowpass', 1200, r));
      const at = FLIP_S - 0.01;
      bar(k, { freq: vary(k.rand, 380, 0.04), t: at, gain: 0.24, decay: 0.05, ratios: METAL, gains: [1, 0.45, 0.25] }, r);
      tone(k, { freq: vary(k.rand, 110, 0.04), glideTo: 75, t: at, attack: 0.004, decay: 0.12, gain: 0.35 }, r);
    },
  })),
  {
    id: 'ringLock',
    name: 'Rings locking',
    group: MECH_GROUP,
    seconds: 0.5,
    variants: 3,
    parts: [
      'The padlocks snapping shut on the rings a switch locked: the shackle dropping into the body (a small metal tick at iron\'s clashing ratios, 1.5 kHz, dying in 25 ms), then 45 ms later the catch snapping home, lower and firmer (1.1 kHz, with a short low knock of the body under it).',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 3000 });
      const soft = filtered(k, 'lowpass', 5000, r);
      bar(k, { freq: vary(k.rand, 1500, 0.04), gain: 0.12, decay: 0.025, ratios: METAL, gains: [1, 0.4, 0.2] }, soft);
      bar(k, { freq: vary(k.rand, 1100, 0.04), t: 0.045, gain: 0.2, decay: 0.035, ratios: METAL, gains: [1, 0.45, 0.25] }, soft);
      noise(k, { t: 0.045, decay: 0.006, gain: 0.08, filter: 'bandpass', freq: 3500, q: 1.5 }, soft);
      tone(k, { freq: vary(k.rand, 260, 0.04), glideTo: 200, t: 0.045, decay: 0.05, gain: 0.2 }, r);
    },
  },
  {
    id: 'ringOpen',
    name: 'Rings opening',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      'The padlocks springing open: the catch letting go (a light metal tick, 1.3 kHz), then 60 ms later the shackle popping up and clinking against its stop, higher and lighter than the lock (1.8 kHz, ringing a little longer): lighter news than the lock.',
      'And the rings waking: a low hum (a sawtooth through a lowpass, 90 to 120 Hz) swelling in and out over a third of a second as their glow comes back. A machine powering up, no chimes (2026-12-19: the flip\'s chimes were "too chimey").',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.6) }, { seconds: 0.3, mix: 0.2, tone: 3200 });
      const soft = filtered(k, 'lowpass', 5000, r);
      bar(k, { freq: vary(k.rand, 1300, 0.04), gain: 0.1, decay: 0.02, ratios: METAL, gains: [1, 0.4, 0.2] }, soft);
      bar(k, { freq: vary(k.rand, 1800, 0.04), t: 0.06, gain: 0.13, decay: 0.06, ratios: METAL, gains: [1, 0.3, 0.15] }, soft);
      hum(k, { t: 0.08, seconds: 0.35, tone: 700, freq: [90, 120], gain: (s) => 0.07 * Math.sin(Math.PI * Math.min(s / 0.35, 1)) }, r);
    },
  },
  {
    id: 'ringRattle',
    name: 'Stopping on a locked ring',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      'The ring doesn\'t fire: its padlock rattles, four small metal ticks about 95 ms apart (iron\'s ratios around 1.2 kHz, each quieter and a little lower), in time with the padlock shaking over the block on screen.',
      'Under the first, a dull low clunk: the ring\'s catch holding.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.25) }, { seconds: 0.25, mix: 0.18, tone: 3000 });
      const soft = filtered(k, 'lowpass', 4500, r);
      for (let i = 0; i < 4; i++) {
        const t = 0.006 + i * 0.094 + (k.rand() - 0.5) * 0.01;
        bar(k, { freq: vary(k.rand, 1250 - i * 60, 0.05), t, gain: 0.13 * 0.72 ** i, decay: 0.03, ratios: METAL, gains: [1, 0.4, 0.2] }, soft);
      }
      tone(k, { freq: vary(k.rand, 150, 0.04), glideTo: 110, decay: 0.08, gain: 0.25 }, r);
      bar(k, { freq: vary(k.rand, 480, 0.04), gain: 0.1, decay: 0.04, ratios: STONE }, r);
    },
  },
  ...(['peekIn', 'peekOut'] as const).map((id): SoundDef => ({
    id,
    name: id === 'peekIn' ? 'Looking at the other floor (holding Space)' : 'Looking back (letting go of Space)',
    group: 'The view',
    seconds: 0.7,
    variants: 3,
    parts: [
      'The view swinging over: the soft swish of the Q and E turns, longer (the view turns over more slowly than a quarter turn), sweeping up as you look over (350 Hz to 1 kHz) and back down as you let go, a little quieter. No tick: it isn\'t a notch.',
      'While Space is held the world\'s sounds are muffled (a lowpass on the bed and the world sounds, eased down to 700 Hz in a quarter second and back as you let go), as if heard through the floor.',
    ],
    recipe: (k) => {
      const over = id === 'peekIn';
      const r = room(k, { seconds: 0.3, mix: 0.2, tone: 2200 });
      const [from, to] = over ? [350, 1000] : [1000, 350];
      noise(k, { attack: 0.06, decay: 0.42, gain: over ? 0.5 : 0.38, filter: 'bandpass', freq: vary(k.rand, from, 0.05), sweepTo: to, q: 0.8 }, filtered(k, 'lowpass', 1300, r));
    },
  })),
];

// ---- The block on the meadow ----------------------------------------------------------------------------

/** The moon's pull lets the block settle gently: a soft low bloom after the knock, of air and a slow sine, no grit. */
function bloom(k: Kit, o: { t?: number; weight: number }, to: AudioNode): void {
  const t = (o.t ?? 0) + 0.015;
  tone(k, { freq: vary(k.rand, 95, 0.05), glideTo: 75, t, attack: 0.03, decay: 0.16, gain: 0.22 * o.weight }, to);
  air(k, { t, seconds: 0.24, filter: 'lowpass', q: 0.7, freq: [320, 420, 260], gain: (s) => 0.35 * o.weight * (s < 0.04 ? s / 0.04 : Math.exp(-(s - 0.04) / 0.06)) }, to);
}

const BLOCK_GROUP = 'Starfall: the block';

export const STAR_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on the meadow)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 6,
    parts: [
      'First Glade\'s soft knock on moss, a touch lighter: the body a little smaller, the wood a little higher (340 Hz) and quieter, the contact click low and faint, all under a lowpass at 2.8 kHz.',
      'Then a soft bloom as it settles, as if the moon\'s pull lets it down gently: a slow low sine (95 to 75 Hz, a 30 ms start) and a puff of smooth low air (under 420 Hz) swelling in 40 ms and fading in a tenth of a second. Air only, nothing gritty.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 2200 });
      knock(k, { body: 118, wood: 340, click: 1100, weight: 0.8, woodGain: 0.19, clickGain: 0.06 }, filtered(k, 'lowpass', 2800, r));
      bloom(k, { weight: 1 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on the meadow)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 6,
    parts: ['As the lying landing, smaller and higher, its bloom smaller too.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 2200 });
      knock(k, { body: 165, wood: 450, click: 1400, weight: 0.6, woodGain: 0.18, clickGain: 0.06 }, filtered(k, 'lowpass', 3000, r));
      bloom(k, { weight: 0.7 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on the meadow)',
    group: BLOCK_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: [...DROP_PARTS, 'On the meadow: the standing landing\'s light knock at each bounce, and its bloom after the first.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 2200 });
      const meadow = filtered(k, 'lowpass', 3000, r);
      dropIn(k, r, (t, w) => knock(k, { body: 155, wood: 430 * (1 + (1 - w) * 0.08), click: 1400, weight: 0.85 * w, t, woodGain: 0.22 * w, clickGain: 0.07 * w }, meadow));
      bloom(k, { weight: 0.8 }, r);
    },
  },
  {
    id: 'bump',
    name: 'Bump (dusk moss)',
    group: BLOCK_GROUP,
    seconds: 0.5,
    variants: 3,
    parts: [
      'A dry stone tock against the dusk-moss stone (stone\'s ratios around 680 Hz, dying in 40 ms, with a tiny bright click), as First Glade\'s stone.',
      'Then, 120 ms later, the block settling back onto the meadow: the light landing, muffled, with its bloom.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2500 });
      bar(k, { freq: vary(k.rand, 680, 0.04), gain: 0.3, decay: 0.04, ratios: STONE, gains: [1, 0.5, 0.3] }, r);
      noise(k, { decay: 0.008, gain: 0.16, filter: 'bandpass', freq: 3200, q: 1.5 }, r);
      const muffled = filtered(k, 'lowpass', 1000, r);
      knock(k, { body: 110, wood: 300, click: 900, weight: 0.7, t: 0.12, woodGain: 0.18, clickGain: 0.04 }, muffled);
      bloom(k, { t: 0.12, weight: 0.6 }, muffled);
    },
  },
];

// ---- The world around the board ---------------------------------------------------------------------------

/** A sine held at a level that follows `gain` over `seconds` (the hum's tones). */
function held(k: Kit, freq: number, seconds: number, gain: (s: number) => number, to: AudioNode): void {
  const osc = k.ctx.createOscillator();
  osc.frequency.value = freq;
  const g = k.ctx.createGain();
  g.gain.value = 0;
  const n = Math.ceil(seconds * 20);
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = gain((i / (n - 1)) * seconds);
  g.gain.setValueCurveAtTime(curve, 0, seconds);
  osc.connect(g).connect(to);
  osc.start(0);
  osc.stop(seconds);
}

/**
 * Starfall's bed: space is nearly silent (the user, 2026-12-19, of a first bed with a seashell's hush over the hum:
 * "space is more silent ... this just sounds like windy peaks, but in space"). Only a deep, warm hum, faint, with no
 * air in it; the world is told by its radar and satellite sounds instead.
 */
/** The beacon's level in the bed. */
const BEACON_GAIN = 0.8;

export const STAR_BED: SoundDef = {
  id: 'space',
  name: 'The hum of space (the bed)',
  group: 'Starfall: world sounds',
  seconds: 21,
  loop: 20,
  parts: [
    'Nearly silence: two soft low tones a fifth apart (110 and 165 Hz) with their octaves faint above, each paired with a twin a fraction of a hertz off (110.4, 165.25), so they drift in and out of step every few seconds, a slow warm beating, swelling a little over 20 seconds. No noise and no air: the first bed\'s seashell hush sounded like wind.',
    'A beacon over it (added 2026-12-19: "a somewhat high frequency beep that occurs every second or two"): a soft blip every 1.67 seconds, twelve to a loop, like a far transmitter: a sine at 1.75 kHz with a 4 ms start, gone in 60 ms, its octave faint, and a short echo. Every third one a touch higher (2.1 kHz), so the pattern has a shape.',
    'Its tones are tuned to repeat exactly in 20 seconds, and the beeps fall evenly in them, so the loop has no seam.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = filtered(k, 'lowpass', 1200, gainTo(k.ctx, k.out, 0.08));
    const e = k.rand() * Math.PI * 2;
    const swell = (s: number) => 0.8 + 0.2 * Math.sin((2 * Math.PI * s) / L + e);
    // Every frequency here repeats a whole number of times in L (a multiple of 1 / L), so the hum loops seamlessly.
    for (const [f, g] of [[110, 0.16], [110.4, 0.16], [165, 0.09], [165.25, 0.09], [220, 0.035], [330, 0.02]] as const) held(k, f, L, (s) => g * swell(s), out);
    const beacon = far({ ...k, out: gainTo(k.ctx, k.out, BEACON_GAIN) }, { tone: 5000, mix: 0.35, seconds: 0.6 });
    for (let i = 0; i < 12; i++) {
      const f = i % 3 === 2 ? 2100 : 1750;
      const t = (i * L) / 12 + 0.01;
      tone(k, { freq: f, t, attack: 0.004, decay: 0.06, gain: 0.1 }, beacon);
      tone(k, { freq: f * 2, t, attack: 0.004, decay: 0.03, gain: 0.008 }, beacon);
    }
  },
};

export const STAR_AMBIENCE: SoundDef[] = [
  {
    id: 'radar',
    name: 'A radar ping',
    group: 'Starfall: world sounds',
    seconds: 4,
    variants: 4,
    weight: 3,
    parts: [
      'A ground station on the world below sweeping the sky: a soft, round ping (a sine around 1 kHz with a 5 ms start, dying over 0.4 s, its octave faint) and its echo coming back off something far out, twice, fainter and darker each time.',
      'Sometimes a second ping 1.5 s later, a touch lower.',
    ],
    recipe: (k) => {
      const f = vary(k.rand, 1000, 0.06);
      const pings = k.rand() < 0.5 ? 1 : 2;
      for (let p = 0; p < pings; p++) {
        const t0 = 0.05 + p * 1.5;
        const g = p ? 0.75 : 1;
        for (const [d, level, toneHz] of [[0, 1, 5000], [0.42, 0.3, 2500], [0.84, 0.1, 1600]] as const) {
          const out = far(k, { tone: toneHz, mix: 0.45, seconds: 1 });
          tone(k, { freq: f * (p ? 0.94 : 1), t: t0 + d, attack: 0.005, decay: 0.4, gain: 0.095 * g * level }, out);
          tone(k, { freq: f * 2 * (p ? 0.94 : 1), t: t0 + d, attack: 0.005, decay: 0.15, gain: 0.012 * g * level }, out);
        }
      }
    },
  },
  {
    id: 'satellite',
    name: 'The satellite\'s bleeps',
    group: 'Starfall: world sounds',
    seconds: 2,
    variants: 4,
    weight: 3,
    parts: [
      'Two or three soft, rounded bleeps far off, like a storybook radio: sines around 700 to 950 Hz with a slow 15 ms start and a short fade (no hard edge), 150 ms apart, the last one sometimes higher.',
      'Through a lowpass and a long echo, so they come from somewhere out past the moon.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 3000, mix: 0.5, seconds: 1.4 });
      const count = 2 + Math.floor(k.rand() * 2);
      const base = vary(k.rand, 760, 0.06);
      for (let i = 0; i < count; i++) {
        const f = i === count - 1 && k.rand() < 0.6 ? base * 1.25 : base;
        tone(k, { freq: f, t: 0.05 + i * 0.15, attack: 0.015, decay: 0.09, gain: 0.14 }, out);
        tone(k, { freq: f * 2, t: 0.05 + i * 0.15, attack: 0.015, decay: 0.05, gain: 0.012 }, out);
      }
    },
  },
  {
    id: 'telemetry',
    name: 'The satellite sending home',
    group: 'Starfall: world sounds',
    seconds: 2.2,
    variants: 4,
    weight: 3,
    parts: [
      'A burst of telemetry from the satellite: eight to twelve tiny rounded blips 55 ms apart, hopping between two or three pitches (600 to 1100 Hz) like a modem talking under its breath, each with a soft start so none clicks.',
      'Far off, lowpassed and quiet, with a short echo.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 3000, mix: 0.4, seconds: 0.8 });
      const pitches = [vary(k.rand, 640, 0.05), vary(k.rand, 860, 0.05), vary(k.rand, 1080, 0.05)];
      const n = 8 + Math.floor(k.rand() * 5);
      for (let i = 0; i < n; i++) {
        const f = pitches[Math.floor(k.rand() * pitches.length)];
        tone(k, { freq: f, t: 0.05 + i * 0.055, attack: 0.006, decay: 0.035, gain: 0.22 * (0.8 + 0.2 * k.rand()) }, out);
      }
    },
  },
  {
    id: 'townBell',
    name: 'A town bell from the world below',
    group: 'Starfall: world sounds',
    seconds: 5,
    variants: 3,
    weight: 1,
    parts: [
      'A church bell in one of the lit towns on the world below, heard from very far: a bell\'s partials (a hum an octave down, the strike, a minor third, a fifth and an octave above, each ringing one and a half to three seconds), one or two strokes 1.6 s apart.',
      'Heavily muffled (a lowpass at 900 Hz) and mostly echo, and quiet: you only just catch it.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.36) }, { tone: 900, mix: 0.6, seconds: 2.5 });
      const f = vary(k.rand, 330, 0.05);
      const strokes = 1 + Math.floor(k.rand() * 2);
      for (let i = 0; i < strokes; i++) {
        const t = 0.05 + i * 1.6;
        for (const [r, g, d] of [[0.5, 0.25, 3], [1, 0.3, 2.2], [1.19, 0.16, 1.8], [1.5, 0.1, 1.5], [2, 0.12, 1.2]] as const) tone(k, { freq: f * r, t, attack: 0.004, decay: d, gain: g * 0.5 * (i ? 0.85 : 1) }, out);
      }
    },
  },
];
