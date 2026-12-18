// First Glade's sounds (*Sound* in DESIGN.md, *First Glade's set*): the block on moss, the mechanics, and the
// glade around the board. The mechanics' sounds are every world's default until a world re-voices them.

import { knock } from './shared';
import { METAL, STONE, WOOD, bar, filtered, gainTo, noise, room, tone, vary, type Kit, type SoundDef } from './synth';


/** A slow (or fast) wave moving a setting up and down by `depth` around where it is: a wobble in loudness. */
function wobble(c: BaseAudioContext, wave: AudioNode, param: AudioParam, depth: number): void {
  const g = c.createGain();
  g.gain.value = depth;
  wave.connect(g).connect(param);
}

/**
 * Leaves: a bush rustles in *flaps*, not grains. Each leaf swishes for 10 to 25 ms as it brushes past another,
 * and they come in bursts (a branch moves, a handful of leaves go at once), unevenly, so the noise comes and goes
 * like a breath through the leaves. A few crisp ticks on top (a short ring at a leaf's own pitch) are the stiffer
 * leaves. The band sits lower and wider than grit's (1 to 3 kHz, softened above 4.5 kHz).
 * Tried and dropped (the user, 2026-12-18): noise wobbled at a steady rate read as shaking; noise cut into tiny
 * grains, however short or dense, read as sand.
 */
function rustle(k: Kit, o: { t?: number; freq: number; attack: number; decay: number; gain: number; sweepTo?: number; density?: number }, to: AudioNode): void {
  const c = k.ctx;
  const t = o.t ?? 0;
  const seconds = o.attack + o.decay;
  const n = Math.floor(c.sampleRate * seconds);
  const shape = (x: number) => (x < o.attack ? x / o.attack : Math.exp((-(x - o.attack) / o.decay) * 3));
  // How loud the leaves are at each moment: bursts of flaps, each a smooth swell.
  const level = new Float32Array(n);
  const flaps = Math.max(2, Math.round((o.density ?? 90) * seconds));
  for (let placed = 0, tries = 0; placed < flaps && tries < flaps * 30; tries++) {
    const centre = k.rand() * seconds;
    if (k.rand() > shape(centre)) continue;
    const burst = 2 + Math.floor(k.rand() * 4);
    for (let b = 0; b < burst && placed < flaps; b++, placed++) {
      const at = centre + (k.rand() - 0.5) * 0.04;
      const len = Math.floor(c.sampleRate * (0.01 + k.rand() * 0.015));
      const start = Math.floor(at * c.sampleRate);
      const amp = 0.4 + k.rand() * 0.6;
      for (let i = 0; i < len; i++) {
        const at2 = start + i;
        if (at2 >= 0 && at2 < n) level[at2] += amp * Math.sin((Math.PI * i) / len) ** 2;
      }
    }
  }
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (k.rand() * 2 - 1) * (Math.min(level[i], 1.6) + 0.12 * shape(i / c.sampleRate));
  // A few stiffer leaves: a short ring each, at its own pitch.
  const ticks = Math.round(flaps / 6);
  for (let q = 0; q < ticks; q++) {
    const start = Math.floor(k.rand() * seconds * c.sampleRate);
    const f = 1800 + k.rand() * 2200;
    const amp = 0.25 * shape(start / c.sampleRate);
    for (let i = 0; i < 0.006 * c.sampleRate && start + i < n; i++) d[start + i] += amp * Math.sin((2 * Math.PI * f * i) / c.sampleRate) * Math.exp(-i / (0.0015 * c.sampleRate));
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.5;
  band.frequency.setValueAtTime(o.freq, t);
  if (o.sweepTo) band.frequency.exponentialRampToValueAtTime(o.sweepTo, t + seconds);
  src.connect(band).connect(filtered(k, 'lowpass', 4500, gainTo(c, to, o.gain)));
  src.start(t);
}

/** A far-off sound: muffled (the air takes the highs), quiet, and mostly echo. */
function far(k: Kit, o: { tone: number; seconds?: number; mix?: number }): AudioNode {
  const r = room(k, { seconds: o.seconds ?? 1.2, mix: o.mix ?? 0.55, tone: o.tone });
  return filtered(k, 'lowpass', o.tone, gainTo(k.ctx, r, 0.6));
}

/** A grinding stone: low noise roughened by a fast irregular flutter, its band swept up or down. */
function grind(k: Kit, o: { t?: number; from: number; to: number; seconds: number; gain: number }, out: AudioNode): void {
  const t = o.t ?? 0;
  const rough = k.ctx.createGain();
  rough.gain.value = 0.6;
  for (const rate of [vary(k.rand, 23, 0.2), vary(k.rand, 37, 0.2)]) {
    const lfo = k.ctx.createOscillator();
    lfo.type = 'sawtooth';
    lfo.frequency.value = rate;
    wobble(k.ctx, lfo, rough.gain, 0.25);
    lfo.start(t);
    lfo.stop(t + o.seconds + 0.1);
  }
  rough.connect(out);
  noise(k, { t, attack: 0.03, decay: o.seconds, gain: o.gain, filter: 'bandpass', freq: o.from, sweepTo: o.to, q: 1.6 }, rough);
}

// ---- The block on moss ------------------------------------------------------------------------------

export const GLADE_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on moss)',
    group: 'First Glade: the block',
    seconds: 0.4,
    variants: 6,
    parts: [
      'The shared knock, softened: the same low body, but the wooden knock is quieter and the contact click is lower (1.1 kHz) and much quieter, then all of it through a lowpass at 2.8 kHz. Moss gives a little, so there is no hard edge to the contact.',
      'Under it, a short, quiet rustle of grass: a few flaps of grass in a high band (5 kHz) over 70 ms, blades brushing. That is the "something living" under the block.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.14, tone: 2000 });
      knock(k, { body: 115, wood: 300, click: 1100, weight: 1, woodGain: 0.22, clickGain: 0.08 }, filtered(k, 'lowpass', 2800, r));
      rustle(k, { t: 0.004, freq: vary(k.rand, 5000, 0.1), attack: 0.004, decay: 0.07, gain: 0.07 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on moss)',
    group: 'First Glade: the block',
    seconds: 0.4,
    variants: 6,
    parts: ['As the lying landing, smaller and higher, as in the shared set, with a smaller rustle: only one end touches the moss.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.14, tone: 2000 });
      knock(k, { body: 160, wood: 430, click: 1400, weight: 0.7, woodGain: 0.2, clickGain: 0.07 }, filtered(k, 'lowpass', 3000, r));
      rustle(k, { t: 0.004, freq: vary(k.rand, 5500, 0.1), attack: 0.003, decay: 0.05, gain: 0.045 }, r);
    },
  },
  {
    id: 'bump',
    name: 'Bump (stone)',
    group: 'First Glade: the block',
    seconds: 0.45,
    variants: 3,
    parts: [
      'A dry stone tock: a struck lump at stone\'s uneven ratios (1 : 2.21 : 3.73) around 700 Hz that dies in 40 ms (stone rings far shorter than wood), with a tiny bright click.',
      'Then, 120 ms later, the block settling back onto the moss: the softened landing, muffled.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2500 });
      bar(k, { freq: vary(k.rand, 700, 0.04), gain: 0.3, decay: 0.04, ratios: STONE, gains: [1, 0.5, 0.3] }, r);
      noise(k, { decay: 0.008, gain: 0.16, filter: 'bandpass', freq: 3200, q: 1.5 }, r);
      knock(k, { body: 110, wood: 280, click: 900, weight: 0.8, t: 0.12, woodGain: 0.2, clickGain: 0.05 }, filtered(k, 'lowpass', 1000, r));
    },
  },
];

// ---- Mechanics (the default for every world) -------------------------------------------------------

export const MECHANICS: SoundDef[] = [
  {
    id: 'switch',
    name: 'Round switch',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.35,
    variants: 3,
    parts: [
      'A mechanical latch: a crisp click as the catch trips (a 4 ms burst of bright noise and a tiny high stone ping), then 45 ms later the clunk as the plate seats (a short stone knock at 300 Hz and a low thump).',
      'Two sounds close together, the second heavier: that click-clunk is what makes it read as something catching into place, apart from any knock or bump.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.22, mix: 0.14, tone: 2600 });
      noise(k, { decay: 0.004, gain: 0.4, filter: 'bandpass', freq: vary(k.rand, 4500, 0.08), q: 2 }, r);
      bar(k, { freq: vary(k.rand, 2400, 0.05), gain: 0.12, decay: 0.015, ratios: STONE, gains: [1, 0.3, 0.1] }, r);
      const t = 0.045;
      bar(k, { freq: vary(k.rand, 300, 0.04), t, gain: 0.3, decay: 0.05, ratios: STONE, gains: [1, 0.4, 0.2] }, r);
      tone(k, { freq: 110, glideTo: 80, t, decay: 0.06, gain: 0.35 }, r);
      noise(k, { t, decay: 0.03, gain: 0.1, filter: 'lowpass', freq: 900 }, r);
    },
  },
  {
    id: 'heavySwitch',
    name: 'X switch',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.45,
    variants: 3,
    parts: [
      'A heavier latch: a short ratchet first, three ticks 30 ms apart, each a little louder, as the heavy plate is forced down, then a deep clunk (a stone knock at 200 Hz and a 70 Hz thump) as it locks.',
      'The ratchet is what tells it from the round switch by ear: tick-tick-tick-clunk against click-clunk.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.15, tone: 2400 });
      [0, 0.03, 0.06].forEach((t, i) => noise(k, { t: t + vary(k.rand, 0.003, 0.5), decay: 0.003, gain: 0.2 + i * 0.06, filter: 'bandpass', freq: vary(k.rand, 4000, 0.06), q: 2.2 }, r));
      const t = 0.11;
      bar(k, { freq: vary(k.rand, 200, 0.04), t, gain: 0.34, decay: 0.08, ratios: STONE, gains: [1, 0.4, 0.2] }, r);
      tone(k, { freq: 70, glideTo: 50, t, decay: 0.1, gain: 0.5 }, r);
      noise(k, { t, decay: 0.05, gain: 0.14, filter: 'lowpass', freq: 700 }, r);
    },
  },
  {
    id: 'wallUp',
    name: 'Wall rising',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.45,
    variants: 3,
    parts: [
      'A stone grind: low noise in a band, roughened by a fast uneven flutter (two sawtooth wobbles at about 23 and 37 a second on its volume), which is what makes noise sound like stone dragging on stone.',
      'Rising: the band sweeps up, 250 Hz to 700 Hz, as the wall comes up, so you hear which way it moved; then a soft thunk as it stops.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 1800 });
      grind(k, { from: 250, to: 700, seconds: 0.2, gain: 3.2 }, r);
      tone(k, { freq: 95, glideTo: 75, t: 0.17, decay: 0.07, gain: 0.35 }, r);
    },
  },
  {
    id: 'wallDown',
    name: 'Wall sinking',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.45,
    variants: 3,
    parts: ['The same grind, sweeping down (700 Hz to 220 Hz) as the wall sinks, and a lower thunk as it settles into the ground.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 1800 });
      grind(k, { from: 700, to: 220, seconds: 0.2, gain: 1.9 }, r);
      tone(k, { freq: 75, glideTo: 55, t: 0.17, decay: 0.08, gain: 0.35 }, r);
    },
  },
  {
    id: 'bridgeOut',
    name: 'Bridge laid out',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.5,
    variants: 3,
    parts: ['Planks laid one after another: four small wooden knocks 60 ms apart, each a little higher, over the quarter second the bridge takes to come out.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2500 });
      [480, 520, 560, 600].forEach((f, i) => bar(k, { freq: vary(k.rand, f, 0.03), t: i * 0.06 + vary(k.rand, 0.01, 0.5), gain: 0.3, decay: 0.06, ratios: WOOD }, r));
    },
  },
  {
    id: 'bridgeIn',
    name: 'Bridge pulled in',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.5,
    variants: 3,
    parts: ['The planks run back the other way: the four knocks falling and lower (460 Hz down to 380 Hz), and softer.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.16, tone: 2200 });
      [460, 430, 400, 380].forEach((f, i) => bar(k, { freq: vary(k.rand, f, 0.03), t: i * 0.06 + vary(k.rand, 0.01, 0.5), gain: 0.26, decay: 0.06, ratios: WOOD }, r));
    },
  },
  {
    id: 'bridgeStep',
    name: 'Onto a bridge',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.5,
    variants: 3,
    parts: [
      'A drawbridge takes the weight on its chains: a hollow wooden deck thump (a wood bar at 150 Hz, ringing longer than a roll\'s knock, over a low 75 Hz thud), and 20 ms later an iron clank as the hinge takes up the slack (a short metal bar at 620 Hz).',
      'Then the chains settle: six small iron clinks between 2.6 and 4 kHz, quickly at first and further apart, each softer than the last. The clinks are what make it a machine and not just a plank.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.17, tone: 3000 });
      bar(k, { freq: vary(k.rand, 150, 0.04), gain: 0.32, decay: 0.12, ratios: WOOD, gains: [1, 0.4, 0.15] }, r);
      tone(k, { freq: 75, glideTo: 60, decay: 0.1, gain: 0.3 }, r);
      bar(k, { freq: vary(k.rand, 620, 0.04), t: 0.02, gain: 0.14, decay: 0.05, ratios: METAL, gains: [1, 0.5, 0.25] }, r);
      for (let i = 0, t = 0.04; i < 6; i++) {
        bar(k, { freq: vary(k.rand, 3200, 0.12), t, gain: 0.07 * Math.pow(0.78, i), decay: 0.03, ratios: METAL, gains: [1, 0.4, 0.2] }, r);
        t += vary(k.rand, 0.025 + i * 0.012, 0.3);
      }
    },
  },
  {
    id: 'hedgeTip',
    name: 'Hedge tipping',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.4,
    variants: 3,
    parts: ['A leafy swish: leaves flapping in bursts (each 10 to 25 ms, a handful at a time), with a few crisp ticks of stiffer leaves, swelling in over 80 ms, their band sweeping down from 2.2 kHz as the hedge tips over.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.16, tone: 2500 });
      rustle(k, { freq: 2200, sweepTo: 1200, attack: 0.08, decay: 0.22, gain: 0.16, density: 110 }, r);
    },
  },
  {
    id: 'hedgeLand',
    name: 'Hedge landing',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.4,
    variants: 3,
    parts: ['A soft leafy thump as it lands and becomes floor: a low sine (80 Hz, falling) for the weight, muffled noise for the body of leaves, and a last rustle settling.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.16, tone: 2000 });
      tone(k, { freq: 80, glideTo: 58, decay: 0.12, gain: 0.45 }, r);
      noise(k, { decay: 0.1, gain: 0.24, filter: 'lowpass', freq: 1200 }, r);
      rustle(k, { t: 0.02, freq: 2400, attack: 0.01, decay: 0.15, gain: 0.07 }, r);
    },
  },
  {
    id: 'hedgeLost',
    name: 'Hedge lost over the edge',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 1.0,
    variants: 2,
    parts: ['The swish, falling away: the band sweeps lower and a lowpass closes over it, into more echo, and no thump, because it never lands.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.8, mix: 0.4, tone: 1500 });
      rustle(k, { freq: 2000, sweepTo: 800, attack: 0.08, decay: 0.6, gain: 0.1, density: 90 }, filtered(k, 'lowpass', 4000, r, { sweepTo: 500, sweepTime: 0.7 }));
    },
  },
  {
    id: 'hedgeBrush',
    name: 'Bump into a hedge',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.3,
    variants: 3,
    parts: ['A lying block nudging a hedge that won\'t fall: a short rustle and a soft thud into the leaves, instead of the stone tock.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.14, tone: 2200 });
      rustle(k, { freq: 2400, attack: 0.01, decay: 0.12, gain: 0.12, density: 120 }, r);
      noise(k, { decay: 0.05, gain: 0.18, filter: 'lowpass', freq: 700 }, r);
    },
  },
  {
    id: 'plankCreak',
    name: 'Old plank creaking',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.4,
    variants: 3,
    parts: [
      'A creak is wood sticking and slipping many times a second: a buzz (a sawtooth at about 40 a second, wandering in speed) played through two narrow resonant filters (650 Hz and 1.4 kHz) that act as the plank\'s body.',
      'Heard when the block lies down on an old plank, which holds it.',
    ],
    recipe: (k) => {
      const c = k.ctx;
      const r = room(k, { seconds: 0.25, mix: 0.15, tone: 2500 });
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const f0 = vary(k.rand, 38, 0.15);
      o.frequency.setValueAtTime(f0, 0);
      o.frequency.linearRampToValueAtTime(f0 * 1.5, 0.12);
      o.frequency.linearRampToValueAtTime(f0 * 1.1, 0.25);
      const g = c.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.5, 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, 0.28);
      o.connect(g);
      for (const [f, gain] of [[650, 2.6], [1400, 1.6]]) {
        const b = c.createBiquadFilter();
        b.type = 'bandpass';
        b.frequency.value = vary(k.rand, f, 0.05);
        b.Q.value = 8;
        g.connect(b).connect(gainTo(c, r, gain));
      }
      o.start(0);
      o.stop(0.3);
    },
  },
  {
    id: 'plankBreak',
    name: 'Old plank breaking',
    group: 'Mechanics (First Glade\'s, every world\'s default)',
    seconds: 0.5,
    variants: 3,
    parts: [
      'A short creak as the standing block\'s weight comes down, then the crack: a burst of bright noise (30 ms) and a sharp high wooden knock, then three splinters, smaller and quieter, as the plank gives way. The fall sound follows under it.',
    ],
    recipe: (k) => {
      const c = k.ctx;
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 3000 });
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(vary(k.rand, 45, 0.15), 0);
      o.frequency.linearRampToValueAtTime(70, 0.1);
      const g = c.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.4, 0.03);
      g.gain.linearRampToValueAtTime(0, 0.11);
      const b = c.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = 700;
      b.Q.value = 8;
      o.connect(g).connect(b).connect(r);
      o.start(0);
      o.stop(0.12);
      const t = 0.1;
      noise(k, { t, decay: 0.03, gain: 0.4, filter: 'bandpass', freq: 2600, q: 0.9 }, r);
      bar(k, { freq: vary(k.rand, 900, 0.05), t, gain: 0.3, decay: 0.05, ratios: WOOD }, r);
      [0.035, 0.07, 0.11].forEach((dt, i) =>
        noise(k, { t: t + dt + vary(k.rand, 0.01, 0.5), decay: 0.012, gain: 0.18 / (i + 1), filter: 'bandpass', freq: vary(k.rand, 3500, 0.2), q: 2 }, r),
      );
    },
  },
];

// ---- The glade around the board -------------------------------------------------------------------

export const GLADE_AMBIENCE: SoundDef[] = [
  {
    id: 'bird',
    name: 'A distant songbird',
    group: 'First Glade: world sounds',
    seconds: 1.6,
    variants: 6,
    weight: 3,
    parts: [
      'Birdsong is whistles that slide: each note here is a pure sine sweeping up or down a few hundred hertz in a tenth of a second, around 2.5 to 3.5 kHz. Two or three notes, gaps between them uneven.',
      'Every version picks its own notes, slides and gaps, so it is never the same phrase twice. No vibrato and no tweet-tweet repetition: that is the cartoon bird.',
      'Far: muffled, quiet and mostly echo, somewhere in the trees.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 5000, mix: 0.55 });
      const notes = 2 + Math.floor(k.rand() * 2);
      let t = 0.05;
      for (let i = 0; i < notes; i++) {
        const f = 2400 + k.rand() * 1100;
        const slide = (k.rand() < 0.5 ? -1 : 1) * (200 + k.rand() * 400);
        const len = 0.07 + k.rand() * 0.08;
        tone(k, { freq: f, glideTo: f + slide, glideTime: len, t, attack: 0.012, decay: len, gain: 0.13 }, out);
        t += len + 0.06 + k.rand() * 0.12;
      }
    },
  },
  {
    id: 'dove',
    name: 'A wood pigeon, far off',
    group: 'First Glade: world sounds',
    seconds: 3.0,
    variants: 2,
    weight: 2,
    parts: [
      'A wood pigeon\'s five soft hoots (coo-COO-coo, coo-coo): low sines around 330 Hz, each easing in over 50 ms and sliding down a touch, the second the longest and loudest.',
      'A quiet triangle an octave up gives the hoot a little breath. Very muffled: it is far across the treetops.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 1400, mix: 0.5 });
      const f = vary(k.rand, 330, 0.05);
      const notes: [number, number, number][] = [[0, 0.22, 0.7], [0.32, 0.42, 1], [0.84, 0.22, 0.75], [1.3, 0.2, 0.7], [1.58, 0.2, 0.65]];
      for (const [t, len, g] of notes) {
        tone(k, { freq: f, glideTo: f * 0.93, glideTime: len, t, attack: 0.05, decay: len, gain: 0.12 * g }, out);
        tone(k, { freq: f * 2, glideTo: f * 1.86, glideTime: len, t, type: 'triangle', attack: 0.05, decay: len, gain: 0.017 * g }, out);
      }
    },
  },
];
