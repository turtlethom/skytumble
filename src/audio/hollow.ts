// The Hollow Deep's sounds (*Sound* in DESIGN.md), going for the eeriness of the void (the user, 2026-12-19: "remember
// when making the sounds, we are going for the eeriness of the void"): the lights, timed lights running down, held
// switches and the rewind in the dark, which every later world starts from; the block on weathered stone, every
// knock ringing out into the void; its iron tube; and the void around the board: a deep slow-beating stillness with
// far drips, wisps drifting, stones crumbling into nothing, the black eagle calling, the rock groaning.

import { DROP_PARTS, dropIn } from './shared';
import { METAL, STONE, air, bar, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** The void's echo: a long dark room, most of the sound coming back late and dull, as off the far cliffs. */
function void_(k: Kit, o: { seconds?: number; mix?: number; tone?: number; gain?: number } = {}): AudioNode {
  return room({ ...k, out: gainTo(k.ctx, k.out, o.gain ?? 1) }, { seconds: o.seconds ?? 1.8, mix: o.mix ?? 0.42, tone: o.tone ?? 1800 });
}

/** Weathered stone struck: a low body, the stone's ratios (gone fast), and a soft tap of contact. */
function stone(k: Kit, o: { body: number; ring: number; t?: number; weight: number; ringGain?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.72, t, decay: 0.08 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.ring, 0.05), t, gain: o.ringGain ?? 0.22, decay: 0.06, ratios: STONE }, to);
  noise(k, { t, decay: 0.012, gain: 0.08, filter: 'lowpass', freq: 1800, q: 0.7 }, to);
}

/** A wavering tone: a sine whose pitch follows a curve and quivers slowly, the voice of the wisps and lights. */
function waver(k: Kit, o: { t?: number; seconds: number; freq: (s: number) => number; gain: (s: number) => number; rate?: number; depth?: number }, to: AudioNode): void {
  const rate = o.rate ?? 5;
  const depth = o.depth ?? 0.012;
  hum(k, { t: o.t, seconds: o.seconds, type: 'sine', tone: 3000, freq: (s) => o.freq(s) * (1 + depth * Math.sin(2 * Math.PI * rate * s)), gain: o.gain }, to);
}

const swell = (s: number, len: number, up: number, down: number) => Math.max(0, Math.min(1, s / up, (len - s) / down));

// ---- The lights, held switches and the rewind: every world's default -------------------------------------------

const MECH_GROUP = 'Mechanics (The Hollow Deep\'s, every world\'s default)';

export const HOLLOW_MECHANICS: SoundDef[] = [
  {
    id: 'lightOn',
    name: 'A light switch thrown, the lights coming on',
    group: MECH_GROUP,
    seconds: 2.4,
    variants: 3,
    parts: [
      'A heavy echoey flick (2026-12-19, the user: "the light switches should have a heavy echoey flick"): a big old iron switch thrown, a hard click (a short burst of noise through a band near 2.4 kHz and iron\'s ring near 900 Hz, gone in 40 ms) and a low clunk under it (a body falling 110 → 60 Hz, stone near 260 Hz), ringing out long into the void.',
      'Then the dark tiles appear like basement lights coming on (2026-12-19, the user: "almost like someone turned on the basement lights and can see the floor"; the kindling\'s whoosh and rising tone are gone): the old tubes flicker twice, each a soft tink of iron near 1.2 kHz and a 35 ms burst of mains buzz (a triangle at 120 Hz under 700 Hz, rounded and quiet: a sawtooth "hurts the ears a bit"), then a faint warm hum settling in and gone within half a second (it was 1.2 s: "a bit too long"). No noise in it at all.',
    ],
    recipe: (k) => {
      const v = void_(k, { gain: 1.3, seconds: 2, mix: 0.45, tone: 2200 });
      noise(k, { decay: 0.012, gain: 0.32, filter: 'bandpass', freq: vary(k.rand, 2400, 0.06), q: 2 }, v);
      bar(k, { freq: vary(k.rand, 900, 0.04), gain: 0.14, decay: 0.04, ratios: METAL }, v);
      tone(k, { freq: 110, glideTo: 60, glideTime: 0.1, t: 0.005, attack: 0.002, decay: 0.14, gain: 0.5 }, v);
      bar(k, { freq: vary(k.rand, 260, 0.04), t: 0.005, gain: 0.2, decay: 0.08, ratios: STONE }, v);
      // The basement lights coming on: the old tubes flicker (a tink and a burst of buzz, two or three times, closer
      // together each time), then hum, faintly, as the floor shows.
      let t = 0.08 + k.rand() * 0.02;
      for (let i = 0; i < 2; i++) {
        bar(k, { freq: vary(k.rand, 1200, 0.05), t, gain: 0.025, decay: 0.02, ratios: METAL }, v);
        hum(k, { t, seconds: 0.035, type: 'triangle', freq: [120, 120], tone: 700, gain: (x) => 0.07 * swell(x, 0.035, 0.004, 0.015) }, v);
        t += 0.06 + k.rand() * 0.015;
      }
      hum(k, { t, seconds: 0.42, type: 'triangle', freq: [120, 120], tone: 450, gain: (x) => 0.06 * swell(x, 0.42, 0.04, 0.3) }, v);
    },
  },
  {
    id: 'lightOut',
    name: 'A light going out',
    group: MECH_GROUP,
    seconds: 2.4,
    variants: 3,
    parts: [
      'The wisp dimming to an ember, a timed light running out or a held one let go: the kindling\'s tone falling the other way, 311 → 196 Hz, fading into the void\'s echo, with no breath of noise under it (2026-12-19: "whooshing is a bit too strong").',
    ],
    recipe: (k) => {
      const v = void_(k, { gain: 1.3, seconds: 2, mix: 0.45, tone: 2000 });
      waver(k, { seconds: 0.9, freq: (s) => 311 * (196 / 311) ** Math.min(1, s / 0.7), gain: (s) => 0.07 * swell(s, 0.9, 0.05, 0.8), rate: 4 }, v);
      waver(k, { seconds: 0.9, freq: (s) => 155.5 * (98 / 155.5) ** Math.min(1, s / 0.7), gain: (s) => 0.08 * swell(s, 0.9, 0.05, 0.8), rate: 4 }, v);
    },
  },
  {
    id: 'lightTick',
    name: 'A timed light running down',
    group: MECH_GROUP,
    seconds: 1.2,
    variants: 2,
    parts: ['On each of a timed light\'s last two moves: a faint low heartbeat, lub-dub, two soft thuds 0.16 s apart (a triangle near 85 Hz falling), the second softer, under a lowpass at 500 Hz, echoing.'],
    recipe: (k) => {
      const v = void_(k, { gain: 1.63, seconds: 1, mix: 0.35, tone: 1200 });
      const dull = filtered(k, 'lowpass', 500, v);
      for (const [t, g] of [[0, 1], [0.16, 0.65]] as const) {
        tone(k, { freq: vary(k.rand, 85, 0.03), glideTo: 55, glideTime: 0.1, type: 'triangle', t, attack: 0.006, decay: 0.12, gain: 0.3 * g }, dull);
      }
    },
  },
  {
    id: 'holdDown',
    name: 'A held switch sinking',
    group: MECH_GROUP,
    seconds: 1.2,
    variants: 3,
    parts: ['A heavy stone plate taking the weight: a short smooth slide of low noise, then a low thunk (a body falling 95 → 60 Hz and the stone\'s ring near 300 Hz), echoing off into the void.'],
    recipe: (k) => {
      const v = void_(k, { gain: 0.94, seconds: 1.2, mix: 0.32 });
      air(k, { seconds: 0.12, filter: 'lowpass', q: 0.8, freq: [500, 350], gain: (s) => 0.12 * swell(s, 0.12, 0.03, 0.09) }, v);
      stone(k, { body: 95, ring: 300, t: 0.1, weight: 0.9, ringGain: 0.26 }, v);
    },
  },
  {
    id: 'holdUp',
    name: 'A held switch rising',
    group: MECH_GROUP,
    seconds: 1.2,
    variants: 3,
    parts: ['Let go, the plate rising back: the slide upward and a softer, higher thunk as it seats (the stone near 420 Hz).'],
    recipe: (k) => {
      const v = void_(k, { gain: 1.4, seconds: 1.2, mix: 0.32 });
      air(k, { seconds: 0.14, filter: 'lowpass', q: 0.8, freq: [300, 500], gain: (s) => 0.1 * swell(s, 0.14, 0.05, 0.09) }, v);
      stone(k, { body: 130, ring: 420, t: 0.13, weight: 0.5, ringGain: 0.18 }, v);
    },
  },
  {
    id: 'rewind',
    name: 'Drawn back out of the dark',
    group: MECH_GROUP,
    seconds: 1.6,
    variants: 2,
    parts: [
      'Falling beside an unlit dark tile takes you back to when its light went out (until now the ordinary undo): a ghostly drawing back. A swell pulling in, as a sound played backwards: smooth noise and a wavering tone (110 → 330 Hz) growing over 0.45 s and cut off sharp, then the block set down with a soft knock in the echo.',
    ],
    recipe: (k) => {
      const v = void_(k, { gain: 1.3, seconds: 1.4, mix: 0.4 });
      const len = 0.45;
      air(k, { seconds: len, filter: 'lowpass', q: 1.5, freq: [300, 900, 2000], gain: (s) => 0.28 * (s / len) ** 2.5 * Math.min(1, (len - s) / 0.01) }, v);
      waver(k, { seconds: len, freq: (s) => 110 * 3 ** (s / len), gain: (s) => 0.09 * (s / len) ** 2 * Math.min(1, (len - s) / 0.01), rate: 6, depth: 0.02 }, v);
      stone(k, { body: 140, ring: 520, t: len + 0.02, weight: 0.5, ringGain: 0.14 }, v);
    },
  },
];

// ---- The block on weathered stone, and the iron tube ------------------------------------------------------------

const BLOCK_GROUP = 'The Hollow Deep: the block';

export const HOLLOW_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on weathered stone)',
    group: BLOCK_GROUP,
    seconds: 1.2,
    variants: 6,
    parts: ['A dry stone knock (a low body near 120 Hz, the stone\'s ring near 520 Hz) that rings out a little into the void: a long, dark echo coming back late off the far cliffs (the user\'s pick, 2026-12-19).'],
    recipe: (k) => {
      const v = void_(k, { gain: 0.98 });
      stone(k, { body: 120, ring: 520, weight: 0.9 }, v);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on weathered stone)',
    group: BLOCK_GROUP,
    seconds: 1.2,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (160 Hz, the ring near 640 Hz).'],
    recipe: (k) => {
      const v = void_(k, { gain: 0.97 });
      stone(k, { body: 160, ring: 640, weight: 0.65, ringGain: 0.2 }, v);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on weathered stone)',
    group: BLOCK_GROUP,
    seconds: 1.6,
    variants: 3,
    parts: [...DROP_PARTS, 'On weathered stone: the standing knock at each bounce, all of it echoing.'],
    recipe: (k) => {
      const v = void_(k, { gain: 0.94 });
      dropIn(k, v, (t, w) => stone(k, { body: 150, ring: 600 * (1 + (1 - w) * 0.08), t, weight: 0.85 * w, ringGain: 0.22 * w }, v));
    },
  },
  {
    id: 'bump',
    name: 'Bump (weathered stone)',
    group: BLOCK_GROUP,
    seconds: 1.2,
    variants: 3,
    parts: ['Against a stone wall: a harder knock, the ring higher (750 Hz), then the block settling back, muffled, 120 ms later; the void echoes both.'],
    recipe: (k) => {
      const v = void_(k, { gain: 0.87 });
      stone(k, { body: 130, ring: 750, weight: 0.7, ringGain: 0.28 }, v);
      stone(k, { body: 110, ring: 400, t: 0.12, weight: 0.6, ringGain: 0.1 }, filtered(k, 'lowpass', 1400, v));
    },
  },
  {
    id: 'tubeRide',
    name: 'Through a tube (iron)',
    group: BLOCK_GROUP,
    seconds: 2,
    variants: 3,
    parts: [
      'Every world\'s tubes sound different. The Hollow Deep\'s are an old iron pipe, and the ride is made distinct (2026-12-19, the user: "something more distinct for traveling through the tube should be done that fits in line with the biome"; it was a rumble and two ringing bands of noise). A dull clank in (iron near 260 Hz).',
      'Then the block rattling along the pipe: seven knocks against the iron (iron\'s ratios, 480 to 720 Hz), about 75 ms apart, each followed by a quick flutter of two echoes inside the pipe (35 and 70 ms later, softer and duller), the way a tunnel answers.',
      'Under it the pipe moaning low, two soft tones a tritone apart (70 and 99 Hz, sinking a little) swelling and fading over the ride, and all of it echoing into the void. No noise.',
    ],
    recipe: (k) => {
      const v = void_(k, { gain: 1.39, seconds: 1.5 });
      bar(k, { freq: vary(k.rand, 260, 0.04), gain: 0.16, decay: 0.2, ratios: METAL }, v);
      tone(k, { freq: 90, glideTo: 65, decay: 0.1, gain: 0.3 }, v);
      const pipe = filtered(k, 'lowpass', 2200, v);
      let t = 0.07;
      for (let i = 0; i < 7; i++) {
        const f = 480 + 240 * k.rand();
        const g = 0.1 * (0.7 + 0.3 * Math.sin((Math.PI * (i + 1)) / 8));
        bar(k, { freq: f, t, gain: g, decay: 0.05, ratios: METAL }, v);
        bar(k, { freq: f, t: t + 0.035, gain: g * 0.45, decay: 0.04, ratios: METAL }, pipe);
        bar(k, { freq: f, t: t + 0.07, gain: g * 0.2, decay: 0.04, ratios: METAL }, pipe);
        t += 0.065 + k.rand() * 0.02;
      }
      const len = 0.75;
      for (const [f, g] of [[70, 0.16], [99, 0.09]] as const) {
        hum(k, { t: 0.04, seconds: len, type: 'triangle', tone: 400, freq: [f, f * 0.94], gain: (x) => g * swell(x, len, 0.12, 0.4) }, v);
      }
    },
  },
  {
    id: 'tubePop',
    name: 'Out of a tube (iron)',
    group: BLOCK_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['Out of the far mouth: a dull iron clank, lower and heavier than going in (iron near 200 Hz, a body near 100 Hz), ringing out into the void.'],
    recipe: (k) => {
      const v = void_(k, { gain: 1.06, seconds: 1.5 });
      bar(k, { freq: vary(k.rand, 200, 0.04), gain: 0.2, decay: 0.3, ratios: METAL }, filtered(k, 'lowpass', 2200, v));
      tone(k, { freq: 100, glideTo: 70, decay: 0.12, gain: 0.35 }, v);
    },
  },
];

// ---- The void around the board -----------------------------------------------------------------------------------

const WORLD_GROUP = 'The Hollow Deep: world sounds';

/**
 * The Hollow Deep's bed: the void's stillness. A very low drone with a slow beat in it (pairs of sines a tenth of a
 * hertz apart), a fifth above it, and once a loop a faint cluster a semitone apart swelling in and out; far below,
 * now and then, a drip echoing. Every frequency is a multiple of 0.05 Hz, so each comes round whole in the 20 s loop.
 */
export const HOLLOW_BED: SoundDef = {
  id: 'void',
  name: 'The void\'s stillness (the bed)',
  group: WORLD_GROUP,
  seconds: 23,
  loop: 20,
  parts: [
    'The void humming: a very low drone (55 Hz against 55.1 Hz, and their octave, 110 against 110.25), so it beats slowly, a fifth above it (82.5 against 82.6), and the drone\'s upper tones (165, 220) faint, under a lowpass at 600 Hz. The levels breathe once a loop.',
    'Once a loop, over eight seconds, a faint cluster a semitone apart (220 and 233.1 Hz) swells in and out: the eeriness.',
    'Three drips far below, at random in the loop: each a small drop springing up in pitch, coming back off the cliffs in a long dull echo.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.0435);
    const lp = filtered(k, 'lowpass', 600, out);
    const breathe = (s: number, phase: number) => 0.75 + 0.25 * Math.sin((2 * Math.PI * s) / L + phase);
    const drone: [number, number, number][] = [
      [55, 0.5, 0], [55.1, 0.5, 0], [110, 0.3, 1], [110.25, 0.3, 1], [82.5, 0.22, 2], [82.6, 0.22, 2], [165, 0.06, 3], [220, 0.04, 4],
    ];
    for (const [f, g, ph] of drone) hum(k, { seconds: L, type: 'sine', tone: 2000, freq: [f, f], gain: (s) => g * breathe(s, ph) }, lp);
    // The cluster: swells over 8 s, centered somewhere in the loop, wrapping round it.
    const mid = 4 + k.rand() * 12;
    const cluster = (s: number) => {
      const d = Math.min(Math.abs(s - mid), L - Math.abs(s - mid));
      return d < 4 ? 0.5 + 0.5 * Math.cos((Math.PI * d) / 4) : 0;
    };
    for (const f of [220, 233.1]) hum(k, { seconds: L, type: 'sine', tone: 2000, freq: [f, f], gain: (s) => 0.035 * cluster(s) }, lp);
    const cave = room({ ...k, out: gainTo(k.ctx, k.out, 0.078) }, { seconds: 2.5, mix: 0.75, tone: 1600 });
    for (let i = 0; i < 3; i++) {
      const t = ((i + 0.2 + k.rand() * 0.6) * L) / 3;
      const f = vary(k.rand, 1000, 0.15);
      tone(k, { freq: f, glideTo: f * 1.7, glideTime: 0.02, t, attack: 0.002, decay: 0.03, gain: 0.08 }, cave);
    }
  },
};

export const HOLLOW_AMBIENCE: SoundDef[] = [
  {
    id: 'wisp',
    name: 'A wisp drifting past',
    group: WORLD_GROUP,
    seconds: 4.5,
    variants: 3,
    weight: 3,
    parts: [
      'A far wisp drifting along the cliffs: a faint ghostly hum, two soft tones a little apart (about 330 and 349 Hz) that beat against each other, rising slowly a minor third over two seconds and wavering, with a breath of smooth noise following the pitch. It swells in and fades. Not sharp: soft, low, and mostly echo.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.71) }, { tone: 1800, mix: 0.6, seconds: 2 });
      const len = 2.4;
      const base = vary(k.rand, 330, 0.06);
      const pitch = (s: number) => base * 2 ** ((3 / 12) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, s / len))));
      const g = (s: number) => swell(s, len, 0.9, 1.1);
      waver(k, { t: 0.05, seconds: len, freq: pitch, gain: (s) => 0.08 * g(s), rate: 3.5, depth: 0.015 }, out);
      waver(k, { t: 0.05, seconds: len, freq: (s) => pitch(s) * 1.059, gain: (s) => 0.05 * g(s), rate: 3, depth: 0.015 }, out);
      air(k, { t: 0.05, seconds: len, filter: 'bandpass', q: 6, freq: (s) => pitch(s) * 2, gain: (s) => 0.06 * g(s) }, out);
    },
  },
  {
    id: 'crumble',
    name: 'Stones crumbling into the void',
    group: WORLD_GROUP,
    seconds: 4,
    variants: 3,
    weight: 2,
    parts: ['A few stones breaking off a far cliff: five knocks as they tumble, each later, quieter and duller than the last as they fall away into the void, and no landing.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.77) }, { tone: 2000, mix: 0.6, seconds: 2 });
      let t = 0.05;
      let gap = 0.12;
      for (let i = 0; i < 5; i++) {
        const dull = filtered(k, 'lowpass', 2400 * 0.7 ** i, out);
        stone(k, { body: 150, ring: vary(k.rand, 700, 0.15), t, weight: 0.5 * 0.75 ** i, ringGain: 0.2 * 0.75 ** i }, dull);
        t += gap;
        gap *= 1.35;
      }
    },
  },
  {
    id: 'raptor',
    name: 'The hunter calling',
    group: WORLD_GROUP,
    seconds: 4.5,
    variants: 3,
    weight: 2,
    parts: ['The black eagle somewhere down in the dark: one long hollow cry that leaps up to about 880 Hz and falls away to 520 over a second, wavering as it goes, with a ghost of the wisps\' two beating tones under it, then a shorter, lower one. Far off, and mostly echo. Smooth: no rasp in it.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.5) }, { tone: 2000, mix: 0.6, seconds: 2 });
      const f = vary(k.rand, 880, 0.06);
      for (const [t, len, high, loud] of [[0.05, 1.15, 1, 1], [1.5, 0.7, 0.84, 0.6]] as const) {
        const cry = (s: number) => f * high * (s < 0.12 ? 0.72 + 0.28 * Math.sin((s / 0.12) * Math.PI * 0.5) : 1 - 0.41 * ((s - 0.12) / (len - 0.12)) ** 1.4);
        const g = (s: number) => loud * swell(s, len, 0.08, len * 0.6);
        waver(k, { t, seconds: len, freq: cry, gain: (s) => 0.1 * g(s), rate: 8, depth: 0.018 }, out);
        waver(k, { t, seconds: len, freq: (s) => cry(s) / 2, gain: (s) => 0.05 * g(s), rate: 5, depth: 0.012 }, out);
        waver(k, { t, seconds: len, freq: (s) => (cry(s) / 2) * 1.03, gain: (s) => 0.035 * g(s), rate: 4, depth: 0.012 }, out);
      }
    },
  },
  {
    id: 'groan',
    name: 'The rock groaning',
    group: WORLD_GROUP,
    seconds: 4.5,
    variants: 3,
    weight: 2,
    parts: ['Deep in the cliffs, the rock settling: a far, deep groan, a low buzz (about 48 Hz, wandering down to 40) under a lowpass at 380 Hz, swelling over a second and fading over two, mostly echo.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.42) }, { tone: 900, mix: 0.55, seconds: 2 });
      const len = 3;
      const f = vary(k.rand, 48, 0.08);
      hum(k, { t: 0.05, seconds: len, tone: 380, freq: (s) => f * (1 - 0.17 * (s / len)) * (1 + 0.03 * Math.sin(2 * Math.PI * 0.9 * s)), gain: (s) => 0.5 * swell(s, len, 1, 2) }, out);
    },
  },
];
