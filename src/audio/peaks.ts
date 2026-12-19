// Windy Peaks' sounds (*Sound* in DESIGN.md): the launch pads, which every later world starts from, the block
// on slate, and the world around the board: the wind under everything, the seabirds, and the arches.

import { DROP_PARTS, dropIn, knock } from './shared';
import { METAL, STONE, air, bar, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

// ---- Launch pads: every world's default ---------------------------------------------------------------------

const PAD_GROUP = 'Mechanics (Windy Peaks\', every world\'s default)';

export const PAD_SOUNDS: SoundDef[] = [
  {
    id: 'padLaunch',
    name: 'Flung by a launch pad',
    group: PAD_GROUP,
    seconds: 1.2,
    variants: 4,
    parts: [
      'The launcher firing (changed 2026-12-19 from a fwoomp of air, the user: "more of a machine then a gust of wind ... launching the block through technology"): a metal piston strike (iron\'s clashing ratios at about 330 Hz, dying in 60 ms) over a low punch (a sine falling 110 to 55 Hz), with a short bright snap of contact.',
      'Its coil discharging: a buzzing hum (a sawtooth through a lowpass at 1.2 kHz, so it never goes bright) sweeping up from 110 to 330 Hz in a fifth of a second as the block leaves, then easing down to 150 Hz as it flies, fading out over the flight.',
      'The plate resetting 130 ms in: a small metal clack, then a softer tick as it seats.',
      'Big, since a launch is a big action (2026-12-19: "a bit muted"): a deep boom under the strike (a sine falling 75 to 40 Hz over a quarter second) and a short blast of released air (smooth noise under 1.8 kHz, 90 ms), the strike and the coil louder.',
      'Under it the flight\'s swoosh, smoother and quieter than wind: smooth noise through a wide band rising 400 to 900 Hz and back, loudest near the top of the arc. The game holds it for the flight and fades it as the block lands; a flight into a raised wall cuts it at the hit.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.15) }, { seconds: 0.45, mix: 0.24, tone: 3000 });
      bar(k, { freq: vary(k.rand, 330, 0.04), gain: 0.45, decay: 0.07, ratios: METAL, gains: [1, 0.5, 0.3] }, r);
      tone(k, { freq: vary(k.rand, 110, 0.04), glideTo: 55, decay: 0.14, gain: 0.5 }, r);
      tone(k, { freq: vary(k.rand, 75, 0.04), glideTo: 40, decay: 0.25, gain: 0.45 }, r);
      noise(k, { attack: 0.003, decay: 0.09, gain: 0.3, filter: 'lowpass', freq: 1800 }, r);
      noise(k, { decay: 0.008, gain: 0.14, filter: 'bandpass', freq: 2600, q: 1.5 }, r);
      const top = vary(k.rand, 330, 0.04);
      hum(k, { t: 0.005, seconds: 1.05, tone: 1200, freq: (s) => (s < 0.2 ? 110 + (top - 110) * Math.sin((Math.PI / 2) * (s / 0.2)) : top - (top - 150) * Math.min((s - 0.2) / 0.85, 1)), gain: (s) => 0.13 * (s < 0.02 ? s / 0.02 : Math.exp(-(s - 0.02) / 0.35)) }, r);
      bar(k, { freq: vary(k.rand, 900, 0.04), t: 0.13, gain: 0.1, decay: 0.03, ratios: METAL, gains: [1, 0.4, 0.2] }, r);
      bar(k, { freq: vary(k.rand, 1200, 0.04), t: 0.17, gain: 0.05, decay: 0.02, ratios: METAL, gains: [1, 0.3, 0.1] }, r);
      air(k, {
        t: 0.02,
        seconds: 1.15,
        q: 0.9,
        freq: (s) => (s < 0.22 ? 400 + 500 * (s / 0.22) : Math.max(380, 900 - 520 * Math.min((s - 0.22) / 0.6, 1))),
        gain: (s) => 0.3 * (s < 0.18 ? s / 0.18 : Math.max(0, 1 - (s - 0.18) / 0.95) ** 1.4),
      }, filtered(k, 'lowpass', 1400, r));
    },
  },
  {
    id: 'padWall',
    name: 'A flight hitting a raised wall',
    group: PAD_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: [
      'The bump against stone, harder: it flew in. A dry stone tock (stone\'s ratios, 620 Hz, dying in 45 ms) with a bright crack of contact, over a heavy thud (a sine falling 95 to 55 Hz).',
      'The wall shaking: a short low rumble (noise under 180 Hz, wobbling 14 times a second as the wall rocks, dying in a quarter second).',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.2, tone: 2500 });
      bar(k, { freq: vary(k.rand, 620, 0.04), gain: 0.4, decay: 0.045, ratios: STONE, gains: [1, 0.5, 0.3] }, r);
      noise(k, { decay: 0.01, gain: 0.22, filter: 'bandpass', freq: 3000, q: 1.5 }, r);
      tone(k, { freq: vary(k.rand, 95, 0.04), glideTo: 55, decay: 0.16, gain: 0.45 }, r);
      const wobble = 14;
      air(k, { seconds: 0.32, filter: 'lowpass', q: 0.7, freq: [180, 160, 140], gain: (s) => 0.9 * Math.exp(-s / 0.09) * (0.6 + 0.4 * Math.cos(2 * Math.PI * wobble * s)) }, r);
    },
  },
];

// ---- The block on slate ---------------------------------------------------------------------------------------

/** Slate's ring: a roof tile knocked rings briefly and a little hollow, at stone's ratios, low and short so it stays a knock. */
function slate(k: Kit, o: { freq: number; t?: number; gain: number }, to: AudioNode): void {
  bar(k, { freq: vary(k.rand, o.freq, 0.04), t: o.t, gain: o.gain, decay: 0.05, ratios: STONE, gains: [1, 0.35, 0.15] }, to);
}

const BLOCK_GROUP = 'Windy Peaks: the block';

export const PEAKS_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: [
      'The shared knock, drier (its click shorter and duller), over a slate tile\'s brief hollow ring: stone\'s ratios at about 900 Hz, dying in 50 ms, low enough that it reads as a tile and not a dish.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2600 });
      knock(k, { body: 120, wood: 330, click: 1600, weight: 1, woodGain: 0.26, clickGain: 0.12 }, filtered(k, 'lowpass', 3500, r));
      slate(k, { freq: 880, gain: 0.08 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: ['Smaller and higher, as in the shared set, the slate ringing a little higher under the block\'s one end.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2600 });
      knock(k, { body: 165, wood: 460, click: 2000, weight: 0.7, woodGain: 0.26, clickGain: 0.12 }, filtered(k, 'lowpass', 3500, r));
      slate(k, { freq: 1020, gain: 0.07 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [...DROP_PARTS, 'On slate: the standing landing\'s knock and its tile\'s ring at each bounce.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 2600 });
      const dry = filtered(k, 'lowpass', 3500, r);
      dropIn(k, r, (t, w) => {
        knock(k, { body: 150, wood: 440 * (1 + (1 - w) * 0.08), click: 2000, weight: 0.9 * w, t, woodGain: 0.28 * w, clickGain: 0.12 * w }, dry);
        slate(k, { freq: 1000, t, gain: 0.08 * w }, r);
      });
    },
  },
  {
    id: 'bump',
    name: 'Bump (ironstone)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: [
      'A dry stone tock against the ironstone: stone\'s ratios around 640 Hz, a touch lower than First Glade\'s stone, dying in 40 ms, with a tiny bright click.',
      'Then, 120 ms later, the block settling back onto the slate: the landing, muffled.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2500 });
      bar(k, { freq: vary(k.rand, 640, 0.04), gain: 0.3, decay: 0.04, ratios: STONE, gains: [1, 0.5, 0.3] }, r);
      noise(k, { decay: 0.008, gain: 0.16, filter: 'bandpass', freq: 3200, q: 1.5 }, r);
      knock(k, { body: 110, wood: 290, click: 1000, weight: 0.8, t: 0.12, woodGain: 0.22, clickGain: 0.05 }, filtered(k, 'lowpass', 1200, r));
    },
  },
];

// ---- The world around the board ---------------------------------------------------------------------------

/**
 * Windy Peaks' bed: the wind, all the time. Never silent and never breathing: a steady rush that swells over
 * seconds, not a breath's length, and gusts that rise in pitch with a thin whistle through the rock, which is
 * what tells wind from a sigh (the ice slide's noise roar was "like somebody just sighing", 2026-12-18).
 */
export const PEAKS_BED: SoundDef = {
  id: 'wind',
  name: 'The wind',
  group: 'Windy Peaks: world sounds',
  seconds: 24,
  loop: 20,
  parts: [
    'The rush: two streams of smooth noise, a low one around 260 Hz and a thinner one around 650 Hz, each swelling and easing over 7 to 20 seconds and never dropping below half, so the wind is always there and never breathes.',
    'Gusts, two every 20 seconds, 8 to 12 seconds apart: the thin stream swells over 3 to 4 seconds and its pitch rises with it (500 Hz to 1.2 kHz and back), like the gusts sweeping across the screen.',
    'In each gust a thin whistle through the rock: noise through a very narrow filter (a few dozen hertz wide) around 1.1 to 1.5 kHz, gliding up a little with the gust. Breathy, never a held tone.',
    'A 20 second loop with its last four seconds folded onto its start: the steady streams cross-fade there at equal power, so the seam has no dip and no bump.',
  ],
  recipe: (k) => {
    const L = 20;
    const X = 4;
    // Quiet (about -37 dB on the sheet, 2026-12-19: at -33 it "can get quite annoying"), its highs softened.
    const out = filtered(k, 'lowpass', 3500, gainTo(k.ctx, k.out, 0.2));
    // Equal-power fades over the fold, so the steady streams cross into themselves without a dip.
    const edge = (s: number) => (s < X ? Math.sin((Math.PI / 2) * (s / X)) : s > L ? Math.cos((Math.PI / 2) * Math.min((s - L) / X, 1)) : 1);
    const wave = (n: number, s: number, phase: number) => Math.sin((2 * Math.PI * n * s) / L + phase);
    const [a, b, c, d, e] = Array.from({ length: 5 }, () => k.rand() * Math.PI * 2);
    air(k, { seconds: L + X, q: 0.6, freq: (s) => 260 * (1 + 0.15 * wave(2, s, a)), gain: (s) => 0.5 * (0.8 + 0.2 * wave(3, s, b)) * edge(s) }, out);
    air(k, { seconds: L + X, q: 0.9, freq: (s) => 650 * (1 + 0.2 * wave(1, s, c)), gain: (s) => 0.2 * (0.75 + 0.25 * wave(2, s, d) * wave(1, s, e)) * edge(s) }, out);
    const first = k.rand() * 4;
    for (const g of [first, first + 8 + k.rand() * 4]) {
      const len = 3 + k.rand() * 1.2;
      const swell = (s: number) => Math.sin(Math.PI * Math.min(s / len, 1)) ** 1.6;
      air(k, { t: g, seconds: len, q: 1.2, freq: (s) => 500 + 700 * swell(s), gain: (s) => 0.22 * swell(s) }, out);
      const whistle = vary(k.rand, 1300, 0.15);
      air(k, { t: g, seconds: len, q: 30, freq: (s) => whistle * (1 + 0.08 * swell(s)), gain: (s) => 0.4 * swell(s) ** 2 }, out);
    }
  },
};

export const PEAKS_AMBIENCE: SoundDef[] = [
  {
    id: 'seabird',
    name: 'A seabird crying between the arches',
    group: 'Windy Peaks: world sounds',
    seconds: 3,
    variants: 6,
    weight: 3,
    parts: [
      'A thin, far cry: a sine sliding down (about 1.9 kHz to 1.4 kHz over half a second) with a slow waver and a faint second partial, one or two notes. Long and falling, a mournful mountain call, not a gull\'s laughing yelp (gulls are Coral Cay\'s).',
      'Its echo off the rock: the cry again 0.45 s later, a third as loud and darker, then once more, fainter still. A clear echo across a valley is the peaks\' own sound.',
    ],
    recipe: (k) => {
      const notes = k.rand() < 0.5 ? 1 : 2;
      const cry = (out: AudioNode, at: number, level: number) => {
        for (let i = 0; i < notes; i++) {
          const f = vary(k.rand, 1900, 0.06) * (i ? 0.92 : 1);
          const len = 0.4 + k.rand() * 0.2;
          tone(k, { freq: f, glideTo: f * 0.74, glideTime: len, t: at + i * 0.62, attack: 0.06, decay: len, gain: 0.1 * level }, out);
          tone(k, { freq: f * 2, glideTo: f * 1.48, glideTime: len, t: at + i * 0.62, attack: 0.06, decay: len * 0.7, gain: 0.015 * level }, out);
        }
      };
      cry(far(k, { tone: 5000, mix: 0.35 }), 0.05, 0.8);
      cry(far(k, { tone: 2500, mix: 0.6 }), 0.5, 0.28);
      cry(far(k, { tone: 1800, mix: 0.7 }), 0.95, 0.1);
    },
  },
  {
    id: 'wings',
    name: 'Wingbeats passing overhead',
    group: 'Windy Peaks: world sounds',
    seconds: 3.2,
    variants: 4,
    weight: 2,
    parts: [
      'A big bird\'s slow wingbeats going over: four to six soft whumps of air (smooth noise under about 450 Hz, each swelling in 80 ms and dying over a quarter second), 0.45 to 0.55 s apart, the way the birds on screen glide with a few slow beats.',
      'They swell as it comes over and fade as it goes, the filter opening a little at the nearest. No tap or knock in them: air only.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.55) }, { tone: 2500, mix: 0.35, seconds: 0.8 });
      const beats = 4 + Math.floor(k.rand() * 3);
      let t = 0.1;
      for (let i = 0; i < beats; i++) {
        const near = Math.sin(((i + 0.5) / beats) * Math.PI);
        air(k, { t, seconds: 0.36, filter: 'lowpass', q: 0.8, freq: [250, 320 + 200 * near, 220], gain: (s) => 1.4 * near * (s < 0.08 ? s / 0.08 : Math.exp(-(s - 0.08) / 0.09)) }, out);
        t += 0.45 + k.rand() * 0.1;
      }
    },
  },
  {
    id: 'archMoan',
    name: 'Wind moaning through an arch',
    group: 'Windy Peaks: world sounds',
    seconds: 4.5,
    variants: 4,
    weight: 2,
    parts: [
      'Wind over the rock arches, like breath across a bottle\'s mouth: noise through a narrow filter around 180 to 260 Hz, so it hums at a pitch, with a faint sine at the same pitch inside it, both bending up a few percent as the wind rises.',
      'It swells over about 1.5 s and fades over 2.5, far off and low: a hollow moan from somewhere out across the peaks.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 1500, mix: 0.4, seconds: 1.5 });
      const f = vary(k.rand, 220, 0.15);
      const len = 4.2;
      const swell = (s: number) => (s < 1.5 ? Math.sin((Math.PI / 2) * (s / 1.5)) : Math.cos((Math.PI / 2) * Math.min((s - 1.5) / (len - 1.5), 1))) ** 1.5;
      air(k, { t: 0.05, seconds: len, q: 14, freq: (s) => f * (1 + 0.04 * swell(s)), gain: (s) => 1.8 * swell(s) }, out);
      const hum = k.ctx.createOscillator();
      const g = k.ctx.createGain();
      g.gain.value = 0;
      const n = 120;
      const fs = new Float32Array(n);
      const gs = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const s = (i / (n - 1)) * len;
        fs[i] = f * (1 + 0.04 * swell(s));
        gs[i] = 0.04 * swell(s);
      }
      hum.frequency.setValueCurveAtTime(fs, 0.05, len);
      g.gain.setValueCurveAtTime(gs, 0.05, len);
      hum.connect(g).connect(out);
      hum.start(0.05);
      hum.stop(len + 0.1);
    },
  },
];
