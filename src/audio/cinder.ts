// Cinderfall's sounds (*Sound* in DESIGN.md): burning, lava sources cut and pouring back, stones cooling in lava or
// carried by it, and the ash coat, which every later world starts from; the block on volcanic rock, its basalt walls
// and a stone lost into the crater; and the crater around the board: lava bubbling below, a big bubble bursting, a
// fall pouring, rock cracking in the heat, lava spitting, the volcano's rumble.
//
// Lava is made of tones, never of noise (the user, 2026-12-19: the first set "needs to sound more burny and less
// sandy", the stone's ride "doesn't really sound like lava bubbling", and the bed had "gusts of wind"): thick bubbles,
// hot pops and fire crackle. Its burn is mostly fire (a smooth whoosh as it catches, a soft high sizzle, dry crackle, wood snapping) with a little lava bubbling under it.

import { DROP_PARTS, dropIn } from './shared';
import { STONE, WOOD, air, bar, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/**
 * A thick lava bubble ("blub"): a round low tone and its octave swelling up in pitch as the skin bulges, slowly, as
 * lava is thick, then breaking with a small pitched pop falling fast. All tone.
 */
function blub(k: Kit, o: { t?: number; freq: number; gain: number; len?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  const len = o.len ?? 0.1;
  tone(k, { freq: o.freq, glideTo: o.freq * 2.3, glideTime: len, t, attack: len * 0.55, decay: len * 0.6, gain: o.gain }, to);
  tone(k, { freq: o.freq * 2, glideTo: o.freq * 4.6, glideTime: len, t, attack: len * 0.55, decay: len * 0.45, gain: o.gain * 0.3 }, to);
  tone(k, { freq: o.freq * 5.5, glideTo: o.freq * 2.6, glideTime: 0.025, t: t + len * 0.95, decay: 0.03, gain: o.gain * 0.5 }, to);
}

/**
 * Fire crackling: sparse, sharp snaps, each a click rung through a narrow band so it has a pitch (1.2 to 4.5 kHz),
 * clumped unevenly the way embers spit, some doubled. Sparse, so it never thickens into sand.
 */
function crackle(k: Kit, o: { t?: number; seconds: number; count: number; gain: number; q?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  for (let i = 0; i < o.count; i++) {
    const at = t + o.seconds * k.rand() ** 1.3;
    const g = o.gain * (0.35 + 0.65 * k.rand());
    const f = 1200 + 3300 * k.rand();
    noise(k, { t: at, decay: 0.002 + k.rand() * 0.002, gain: g, filter: 'bandpass', freq: f, q: o.q ?? 6 }, to);
    if (k.rand() < 0.3) noise(k, { t: at + 0.006 + k.rand() * 0.01, decay: 0.002, gain: g * 0.6, filter: 'bandpass', freq: f * 0.8, q: o.q ?? 6 }, to);
  }
}

/** A hot pop: a bubble bursting at the surface, a pitched pop falling over a low thump, and sparks crackling off it. */
function pop(k: Kit, o: { t?: number; freq: number; gain: number; sparks?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: o.freq * 1.7, glideTo: o.freq * 0.6, glideTime: 0.05, t, decay: 0.06, gain: o.gain }, to);
  tone(k, { freq: o.freq * 0.45, glideTo: o.freq * 0.28, t, decay: 0.09, gain: o.gain * 0.7 }, to);
  crackle(k, { t: t + 0.015, seconds: 0.3, count: o.sparks ?? 5, gain: o.gain * 0.55 }, to);
}

/** A sizzle: tiny bubbles bursting fast where lava meets something cooler, bright and wet, thinning out. */
function sizzle(k: Kit, o: { t?: number; seconds: number; count: number; gain: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  for (let i = 0; i < o.count; i++) {
    const at = t + o.seconds * k.rand() ** 1.5;
    const f = 1800 + 2200 * k.rand();
    tone(k, { freq: f, glideTo: f * 1.5, glideTime: 0.01, t: at, decay: 0.006 + k.rand() * 0.008, gain: o.gain * (0.4 + 0.6 * k.rand()) * (1 - (at - t) / o.seconds) }, to);
  }
}

// ---- Burning, sources, stones in lava and the ash coat: every world's default ----------------------------------

const MECH_GROUP = 'Mechanics (Cinderfall\'s, every world\'s default)';

export const CINDER_MECHANICS: SoundDef[] = [
  {
    id: 'burn',
    name: 'Burning up',
    group: MECH_GROUP,
    seconds: 1.6,
    variants: 3,
    parts: [
      'The block touching lava (until now silent, the fall being skipped when the block burns), rebuilt four times on 2026-12-19: "more burny and less sandy"; "sounds like a wet fart" (a low fluttering flame, low bubbles); "still a bit too wet" (a sizzle of rising bubbles, pops); then "a little less bubbly and more burny, but keep the bubbling sound still somewhat there". Now mostly fire, a little lava under it.',
      'Fire catching: a soft whoosh, one smooth stream of noise through a wide band sweeping 400 → 1800 → 900 Hz over a third of a second (no grain in it), and a dull thup.',
      'Burning: a soft, high sizzle (a band near 4.5 kHz) flaring with the whoosh and thinning over a second, dense dry fire crackle through it, and wood snapping now and then.',
      'Under it, quietly, the lava: three thick bubbles welling up as the block goes.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 2.0) }, { seconds: 0.4, mix: 0.18, tone: 6000 });
      air(k, { seconds: 0.5, filter: 'bandpass', q: 0.8, freq: (x) => (x < 0.12 ? 400 + (1400 * x) / 0.12 : 1800 - Math.min((x - 0.12) / 0.3, 1) * 900), gain: (x) => 0.32 * Math.min(x / 0.06, 1) * Math.exp(-Math.max(x - 0.06, 0) / 0.16) }, r);
      tone(k, { type: 'triangle', freq: 200, glideTo: 140, attack: 0.004, decay: 0.1, gain: 0.25 }, filtered(k, 'lowpass', 1200, r));
      air(k, { t: 0.03, seconds: 1.1, filter: 'bandpass', q: 1.2, freq: [4800, 4400, 4000], gain: (x) => 0.07 * Math.min(x / 0.05, 1) * Math.exp(-x / 0.35) }, r);
      crackle(k, { t: 0.01, seconds: 0.35, count: 40, gain: 0.15, q: 3 }, r);
      crackle(k, { t: 0.3, seconds: 1.0, count: 22, gain: 0.11, q: 3 }, r);
      for (let i = 0; i < 4; i++) bar(k, { freq: 600 + 700 * k.rand(), t: 0.1 + k.rand() * 1, gain: 0.06 + 0.04 * k.rand(), decay: 0.025, ratios: WOOD }, r);
      for (let i = 0; i < 3; i++) blub(k, { t: 0.35 + i * 0.28 + k.rand() * 0.08, freq: vary(k.rand, 150 - i * 15, 0.1), gain: 0.06, len: 0.1 }, r);
    },
  },
  {
    id: 'lavaCut',
    name: 'A lava source cut',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['A switch cutting a source: a deep glug as its stream drains away (three slow thick bubbles sinking 120 → 70 Hz over a low tone falling 110 → 55 Hz), and a last hot pop with a few embers crackling as the basin empties.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.72) }, { seconds: 0.5, mix: 0.25, tone: 2600 });
      for (let i = 0; i < 3; i++) blub(k, { t: 0.02 + i * 0.17, freq: 120 - i * 25, gain: 0.26 * (1 - i * 0.2), len: 0.14 }, r);
      tone(k, { freq: 110, glideTo: 55, glideTime: 0.4, t: 0.02, attack: 0.04, decay: 0.4, gain: 0.3 }, r);
      pop(k, { t: 0.62, freq: 200, gain: 0.1, sparks: 4 }, r);
    },
  },
  {
    id: 'lavaPour',
    name: 'A lava source pouring back',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['A switch letting a source pour again: a heavy, rising gush, thick bubbles coming faster and higher (80 → 200 Hz over 0.4 s) over a deep tone climbing 45 → 110 Hz, then a hot pop as the lava lands in its bed, embers crackling, and two bubbles.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.9) }, { seconds: 0.5, mix: 0.25, tone: 2600 });
      tone(k, { freq: 45, glideTo: 110, glideTime: 0.4, attack: 0.15, decay: 0.32, gain: 0.45 }, r);
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        blub(k, { t: 0.4 * Math.sqrt(u), freq: vary(k.rand, 80 + 120 * u, 0.1), gain: 0.08 + 0.1 * u, len: 0.08 }, r);
      }
      pop(k, { t: 0.45, freq: 160, gain: 0.2, sparks: 6 }, r);
      blub(k, { t: 0.62, freq: 110, gain: 0.15 }, r);
      blub(k, { t: 0.82, freq: 90, gain: 0.1 }, r);
    },
  },
  {
    id: 'lavaChurn',
    name: 'A stone carried by lava',
    group: MECH_GROUP,
    seconds: 3,
    variants: 3,
    parts: ['Heard the whole time a stone rides a lava stream, and faded as it stops (rebuilt 2026-12-19, "it doesn\'t really sound like lava bubbling"): lava bubbling hard around it, thick bubbles about fourteen a second (70 to 240 Hz), a hot pop with embers crackling every third of a second or so, over a low tone churning at 52 Hz. No noise.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.14) }, { seconds: 0.4, mix: 0.22, tone: 2600 });
      const L = 2.85;
      const churn = Array.from({ length: Math.ceil(L * 8) + 2 }, () => 0.5 + 0.5 * k.rand());
      hum(k, { seconds: L, type: 'triangle', freq: [52, 52], gain: (s) => 0.12 * Math.min(1, s / 0.15) * churn[Math.floor(s * 8)], tone: 300 }, r);
      for (let i = 0; i < Math.round(L * 14); i++) blub(k, { t: k.rand() * L, freq: 70 + 170 * k.rand(), gain: 0.07 + k.rand() * 0.07, len: 0.06 + k.rand() * 0.07 }, r);
      for (let t = 0.1 + k.rand() * 0.2; t < L - 0.1; t += 0.22 + k.rand() * 0.25) pop(k, { t, freq: 160 + 120 * k.rand(), gain: 0.07, sparks: 2 }, r);
    },
  },
  {
    id: 'stoneCool',
    name: 'A stone cooling in lava',
    group: MECH_GROUP,
    seconds: 1,
    variants: 3,
    parts: ['A stone stopping in lava and crusting over as floor: a heavy plop into thick lava (a low body 80 → 50 Hz and a slow bubble), then a short sizzle of tiny bubbles as it crusts and a few embers crackling. No noise.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.17) }, { seconds: 0.45, mix: 0.22, tone: 2600 });
      tone(k, { freq: 80, glideTo: 50, decay: 0.15, gain: 0.45 }, r);
      bar(k, { freq: 240, gain: 0.12, decay: 0.05, ratios: STONE }, filtered(k, 'lowpass', 900, r));
      blub(k, { t: 0.03, freq: 100, gain: 0.22, len: 0.12 }, r);
      sizzle(k, { t: 0.14, seconds: 0.4, count: 34, gain: 0.035 }, r);
      crackle(k, { t: 0.14, seconds: 0.5, count: 6, gain: 0.08 }, r);
    },
  },
  {
    id: 'ashOn',
    name: 'The ash coat going on',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: ['The ash switch coating the block (the user\'s pick, 2026-12-19): a smooth, low puff of settling ash, smooth noise under a lowpass falling 700 → 250 Hz over a third of a second, with a soft low body. Powdery, never gritty.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.74) }, { seconds: 0.35, mix: 0.2, tone: 2200 });
      air(k, { seconds: 0.4, filter: 'lowpass', q: 0.8, freq: [700, 450, 250], gain: (x) => 0.32 * (x < 0.03 ? x / 0.03 : Math.exp(-(x - 0.03) / 0.12)) }, r);
      tone(k, { freq: 130, glideTo: 90, attack: 0.01, decay: 0.12, gain: 0.25 }, r);
    },
  },
  {
    id: 'ashSpend',
    name: 'A move of ash spent on lava',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: ['A move that ends on lava with a coat: a short sizzle as a coat burns off, tiny bubbles bursting fast for a quarter second, two embers crackling, and a small soft puff of ash.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 7) }, { seconds: 0.35, mix: 0.2, tone: 2600 });
      sizzle(k, { seconds: 0.25, count: 22, gain: 0.03 }, r);
      crackle(k, { t: 0.02, seconds: 0.2, count: 2, gain: 0.05 }, r);
      air(k, { t: 0.02, seconds: 0.2, filter: 'lowpass', q: 0.8, freq: [500, 280], gain: (x) => 0.06 * Math.exp(-x / 0.05) }, r);
    },
  },
];

// ---- The block on volcanic rock, basalt walls, a stone lost into the crater ------------------------------------

const BLOCK_GROUP = 'Cinderfall: the block';

/** Obsidian-hard basalt: stone's ratios a little brighter and longer, so the knock is a touch glassy. */
const BASALT = [1, 2.36, 4.02];

function knock(k: Kit, o: { body: number; ring: number; t?: number; weight: number; ringGain?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.72, t, decay: 0.07 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.ring, 0.05), t, gain: o.ringGain ?? 0.2, decay: 0.07, ratios: BASALT }, to);
  noise(k, { t, decay: 0.008, gain: 0.07, filter: 'lowpass', freq: 2500, q: 0.7 }, to);
}

export const CINDER_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on volcanic rock)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: ['A hard, dry basalt knock, a touch glassy like obsidian (the user\'s pick, 2026-12-19): a low body near 120 Hz and basalt\'s ring near 620 Hz (a little brighter and longer than stone\'s), in the crater\'s air.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.0) }, { seconds: 0.3, mix: 0.18, tone: 3000 });
      knock(k, { body: 120, ring: 620, weight: 0.9 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on volcanic rock)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (160 Hz, the ring near 760 Hz).'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.0) }, { seconds: 0.3, mix: 0.18, tone: 3000 });
      knock(k, { body: 160, ring: 760, weight: 0.65, ringGain: 0.18 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on volcanic rock)',
    group: BLOCK_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: [...DROP_PARTS, 'On volcanic rock: the standing knock at each bounce.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.95) }, { seconds: 0.3, mix: 0.18, tone: 3000 });
      dropIn(k, r, (t, w) => knock(k, { body: 150, ring: 720 * (1 + (1 - w) * 0.08), t, weight: 0.85 * w, ringGain: 0.2 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump (a basalt column)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: ['Against a basalt column: a harder knock, the ring higher (880 Hz), then the block settling back, muffled.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 0.9) }, { seconds: 0.3, mix: 0.18, tone: 3000 });
      knock(k, { body: 130, ring: 880, weight: 0.7, ringGain: 0.26 }, r);
      knock(k, { body: 110, ring: 450, t: 0.12, weight: 0.55, ringGain: 0.08 }, filtered(k, 'lowpass', 1300, r));
    },
  },
  ...(['wallUp', 'wallDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'wallUp' ? 'A basalt column rising' : 'A basalt column sinking',
    group: BLOCK_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      id === 'wallUp'
        ? 'Heavy stone columns (the user\'s pick, 2026-12-19): a deep thunk as the column stands, a body falling 100 → 60 Hz and basalt\'s ring near 300 Hz, with a soft rumble under 200 Hz leading into it. No grinding.'
        : 'Sinking: the rumble falling and a duller, lower thunk (the ring near 230 Hz, under a lowpass).',
    ],
    recipe: (k) => {
      const up = id === 'wallUp';
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.2) }, { seconds: 0.3, mix: 0.18, tone: 2600 });
      air(k, { seconds: 0.18, filter: 'lowpass', q: 0.8, freq: up ? [120, 200] : [200, 120], gain: (x) => 0.18 * Math.sin((Math.PI * x) / 0.18) }, r);
      tone(k, { freq: up ? 100 : 85, glideTo: 60, t: 0.15, decay: 0.12, gain: 0.5 }, r);
      bar(k, { freq: vary(k.rand, up ? 300 : 230, 0.04), t: 0.15, gain: up ? 0.24 : 0.18, decay: 0.08, ratios: BASALT }, up ? r : filtered(k, 'lowpass', 1200, r));
    },
  })),
  {
    id: 'stoneLost',
    name: 'A stone lost into the crater',
    group: BLOCK_GROUP,
    seconds: 1.8,
    variants: 3,
    parts: ['The stone falling off the board into the crater: after half a second, a far, dull thump below and a thick bubble as it sinks into the glow, mostly echo.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.09) }, { tone: 1400, mix: 0.5, seconds: 1 });
      tone(k, { freq: 90, glideTo: 55, t: 0.55, decay: 0.14, gain: 0.45 }, out);
      bar(k, { freq: 260, t: 0.55, gain: 0.14, decay: 0.06, ratios: STONE }, out);
      blub(k, { t: 0.65, freq: 90, gain: 0.2, len: 0.14 }, out);
    },
  },
];

// ---- The crater around the board ---------------------------------------------------------------------------------

const WORLD_GROUP = 'Cinderfall: world sounds';

/** The eruption's burst and its two weaker heaves: when, in seconds, and how strong. `eruption` in crater.ts flares at the same moments (a test holds them together). */
export const ERUPTION_HEAVES = [[0.9, 1], [3, 0.55], [4.6, 0.4]] as const;

/**
 * Cinderfall's bed: lava bubbling below (rebuilt 2026-12-19: "the ambient noise should have a bubbling lava sound
 * rather than gusts of wind"). No noise at all: a low warm tone welling up and settling, thick bubbles blubbing all
 * the time, bigger ones now and then, and a hot pop with embers crackling every few seconds.
 */
export const CINDER_BED: SoundDef = {
  id: 'crater',
  name: 'Lava bubbling below (the bed)',
  group: WORLD_GROUP,
  seconds: 21,
  loop: 20,
  parts: [
    'A low warm tone from the glow below (41.5 Hz and its octave, triangles through a lowpass), welling up and settling four times a loop, a whole number of cycles in the loop.',
    'Thick lava bubbles blubbing all the time, about five a second and soft (60 to 170 Hz, each swelling slowly and breaking with a small pop); a bigger, deeper one every 1.2 to 3 s.',
    'A hot pop with a few embers crackling every 2 to 5 s.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.21);
    const r = room({ ...k, out }, { seconds: 0.9, mix: 0.3, tone: 2400 });
    const well = (s: number) => 0.45 + 0.55 * Math.sin((Math.PI * 4 * s) / L) ** 2;
    for (const [f, g] of [[41.5, 0.16], [83, 0.08]] as const) hum(k, { seconds: L + 0.5, type: 'triangle', freq: [f, f], gain: (s) => g * well(s), tone: 260 }, out);
    for (let i = 0; i < L * 5; i++) blub(k, { t: k.rand() * (L - 0.3), freq: 60 + 110 * k.rand(), gain: 0.05 + k.rand() * 0.05, len: 0.1 + k.rand() * 0.1 }, r);
    for (let t = 0.4; t < L - 0.6; t += 1.2 + k.rand() * 1.8) blub(k, { t, freq: 55 + 50 * k.rand(), gain: 0.16 + k.rand() * 0.06, len: 0.16 + k.rand() * 0.08 }, r);
    for (let t = 1 + k.rand() * 2; t < L - 0.5; t += 2 + k.rand() * 3) pop(k, { t, freq: 150 + 100 * k.rand(), gain: 0.1, sparks: 3 + Math.floor(k.rand() * 3) }, r);
  },
};

export const CINDER_AMBIENCE: SoundDef[] = [
  {
    id: 'blorp',
    name: 'A big lava bubble',
    group: WORLD_GROUP,
    seconds: 1.6,
    variants: 3,
    weight: 3,
    parts: ['In a pool on a ledge, a big bubble of lava welling up and bursting: a slow, deep bubble (55 Hz swelling to 125 over a quarter second) breaking in a hot pop with embers crackling, then a smaller one after, far and echoing.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.6) }, { tone: 2400, mix: 0.45, seconds: 1 });
      blub(k, { t: 0.05, freq: vary(k.rand, 55, 0.1), gain: 0.4, len: 0.25 }, out);
      pop(k, { t: 0.3, freq: 150, gain: 0.2, sparks: 5 }, out);
      blub(k, { t: 0.6, freq: vary(k.rand, 95, 0.1), gain: 0.2, len: 0.12 }, out);
    },
  },
  {
    id: 'lavafall',
    name: 'A lava fall pouring',
    group: WORLD_GROUP,
    seconds: 3.5,
    variants: 3,
    weight: 2,
    parts: ['A lava fall off a ledge pouring for a moment: where it lands, thick bubbles churning (about twenty a second, 50 to 160 Hz) and hot pops, over a low tone at 46 Hz, swelling over a second and fading over two, far off. No noise.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.18) }, { tone: 2000, mix: 0.45, seconds: 1.2 });
      const len = 3;
      const env = (s: number) => Math.max(0, Math.min(1, s / 1, (len - s) / 2));
      hum(k, { t: 0.05, seconds: len, type: 'triangle', freq: [46, 44], gain: (s) => 0.2 * env(s), tone: 260 }, out);
      for (let i = 0; i < len * 20; i++) {
        const t = k.rand() * len;
        blub(k, { t: 0.05 + t, freq: 50 + 110 * k.rand(), gain: (0.05 + k.rand() * 0.06) * env(t), len: 0.08 + k.rand() * 0.08 }, out);
      }
      for (let t = 0.6; t < len - 0.5; t += 0.4 + k.rand() * 0.5) pop(k, { t, freq: 140, gain: 0.08 * env(t), sparks: 2 }, out);
    },
  },
  {
    id: 'crack',
    name: 'Rock cracking in the heat',
    group: WORLD_GROUP,
    seconds: 1.8,
    variants: 3,
    weight: 2,
    parts: ['Rock on the crater\'s wall splitting in the heat: one sharp crack (a single short snap under 3 kHz and a hard stone ring near 900 Hz), then a pebble breaking off and knocking twice down the rock, quieter each time.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.93) }, { tone: 3000, mix: 0.4, seconds: 0.9 });
      noise(k, { t: 0.05, decay: 0.006, gain: 0.3, filter: 'lowpass', freq: 3000, q: 0.7 }, out);
      bar(k, { freq: vary(k.rand, 900, 0.08), t: 0.05, gain: 0.2, decay: 0.05, ratios: BASALT }, out);
      tone(k, { freq: 140, glideTo: 90, t: 0.05, decay: 0.08, gain: 0.25 }, out);
      bar(k, { freq: vary(k.rand, 1300, 0.08), t: 0.32, gain: 0.09, decay: 0.03, ratios: STONE }, out);
      bar(k, { freq: vary(k.rand, 1200, 0.08), t: 0.5, gain: 0.05, decay: 0.03, ratios: STONE }, out);
    },
  },
  {
    id: 'spit',
    name: 'Lava spitting',
    group: WORLD_GROUP,
    seconds: 1.6,
    variants: 3,
    weight: 2,
    parts: ['A pool spitting: three to five hot pops in a quick, uneven run, each with embers crackling off it, the last ones smaller, then a short sizzle as the spatter lands.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.27) }, { tone: 3200, mix: 0.4, seconds: 0.8 });
      const n = 3 + Math.floor(k.rand() * 3);
      let t = 0.05;
      for (let i = 0; i < n; i++) {
        pop(k, { t, freq: vary(k.rand, 200 - i * 15, 0.15), gain: 0.22 * (1 - i * 0.12), sparks: 4 }, out);
        t += 0.07 + k.rand() * 0.12;
      }
      sizzle(k, { t: t + 0.05, seconds: 0.3, count: 20, gain: 0.04 }, out);
    },
  },
  {
    id: 'rumble',
    name: 'The volcano rumbling',
    group: WORLD_GROUP,
    seconds: 4.5,
    variants: 3,
    weight: 2,
    parts: ['Deep in the volcano, a far rumble: two low tones (46 and 48.5 Hz, beating slowly) and their octave building over a second and a half and dying over two, shuddering a few times as they go, with thick bubbles stirring under them. No noise.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.81) }, { tone: 900, mix: 0.5, seconds: 1.5 });
      const len = 3.8;
      const shudder = (s: number) => 0.7 + 0.3 * Math.sin(2 * Math.PI * 3.3 * s) * Math.sin(2 * Math.PI * 0.7 * s);
      const env = (s: number) => Math.max(0, Math.min(1, s / 1.5, (len - s) / 2));
      const base = vary(k.rand, 46, 0.05);
      for (const [f, g] of [[base, 0.3], [base * 1.054, 0.25], [base * 2, 0.12]] as const) {
        hum(k, { t: 0.05, seconds: len, type: 'triangle', freq: [f, f * 0.92], gain: (s) => g * env(s) * shudder(s), tone: 240 }, out);
      }
      for (let i = 0; i < 6; i++) blub(k, { t: 0.8 + k.rand() * 2.2, freq: 50 + 40 * k.rand(), gain: 0.12, len: 0.18 }, out);
    },
  },
  {
    id: 'eruption',
    name: 'The volcano erupting',
    group: WORLD_GROUP,
    seconds: 9.5,
    variants: 2,
    cue: true,
    parts: [
      'Played as the cone erupts on screen, never at random (2026-12-27). A deep rumble swells for a second with the light in the cone: low tones (52 to 208 Hz, so small speakers carry it) beating slowly and shuddering.',
      'The burst, then two weaker heaves, each as the light flares (0.9, 3 and 4.6 s): a deep boom falling 105 → 42 Hz with its octave, and a soft, smooth roar of fire under 520 Hz, no grain in it.',
      'As the thrown rocks come down: soft far thuds, and hot pops with an ember or two. The rumble sinks away under them.',
      'If sound only starts once it\'s already erupting (a browser is silent until the first key), it joins part way.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.48) }, { tone: 1300, mix: 0.45, seconds: 1.8 });
      const len = 8;
      const swell = (s: number) => {
        let v = Math.min(1, s / 0.9) * Math.exp(-Math.max(0, s - 1.2) / 2.6);
        for (const [at, strong] of ERUPTION_HEAVES.slice(1)) v += strong * 0.7 * (s < at ? Math.max(0, 1 - (at - s) / 0.4) : Math.exp(-(s - at) / 1.1));
        return Math.max(0, v) * Math.max(0, Math.min(1, (len - s) / 2));
      };
      const beat = k.rand() * 6;
      const shudder = (s: number) => 0.75 + 0.25 * Math.sin(2 * Math.PI * 3.1 * s + beat) * Math.sin(2 * Math.PI * 0.6 * s);
      for (const [f, g] of [[52, 0.16], [55, 0.13], [104, 0.11], [156, 0.07], [208, 0.045]] as const)
        hum(k, { seconds: len, type: 'triangle', freq: (s) => f * (1.06 - 0.02 * s), gain: (s) => g * swell(s) * shudder(s), tone: 420 }, out);
      for (const [at, strong] of ERUPTION_HEAVES) {
        const t = at - 0.05;
        tone(k, { freq: vary(k.rand, 105, 0.05), glideTo: 42, glideTime: 0.7, t, attack: 0.03, decay: 1.3, gain: 0.5 * strong }, out);
        tone(k, { type: 'triangle', freq: vary(k.rand, 210, 0.05), glideTo: 90, glideTime: 0.6, t, attack: 0.03, decay: 0.8, gain: 0.2 * strong }, out);
        air(k, { t: at - 0.25, seconds: 2.2, filter: 'lowpass', q: 0.5, freq: (s) => 180 + 340 * Math.exp(-(((s - 0.4) / 0.6) ** 2)), gain: (s) => 0.32 * strong * Math.min(1, s / 0.3) * Math.exp(-Math.max(0, s - 0.35) / 0.5) * Math.min(1, (2.2 - s) / 0.3) }, out);
      }
      for (let i = 0; i < 7; i++) {
        const t = 2.4 + i * 0.7 + k.rand() * 0.5;
        const soft = 1 - i * 0.1;
        tone(k, { freq: vary(k.rand, 120, 0.2), glideTo: 60, t, attack: 0.006, decay: 0.16, gain: 0.13 * soft }, out);
        if (i % 2) pop(k, { t: t + 0.12, freq: vary(k.rand, 190, 0.2), gain: 0.07 * soft, sparks: 2 }, out);
      }
    },
  },
  {
    id: 'thunder',
    name: 'Thunder after a flash',
    group: WORLD_GROUP,
    seconds: 6,
    variants: 4,
    cue: true,
    parts: [
      'Played a second or two after lightning flickers in the ash cloud, never at random (2026-12-27). Far off and soft: no crack, only the roll.',
      'Four to six low swells tumbling over one another, each softer and lower than the last: smooth noise under 260 Hz, no grain in it, over a tone sinking from about 120 to 70 Hz with its octave, so small speakers carry it.',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.8) }, { tone: 750, mix: 0.6, seconds: 2 });
      const rolls = 4 + Math.floor(k.rand() * 3);
      let t = 0.05;
      for (let i = 0; i < rolls; i++) {
        const strong = (i === 1 ? 1 : 0.8) * 0.8 ** i;
        const len = 1.1 + k.rand() * 0.5;
        const rise = 0.12 + 0.12 * k.rand();
        const curve = (s: number) => Math.min(1, s / rise) * Math.exp(-Math.max(0, s - rise) / 0.35) * Math.min(1, (len - s) / 0.2);
        const f = vary(k.rand, 118 - i * 9, 0.08);
        air(k, { t, seconds: len, filter: 'lowpass', q: 0.5, freq: [260 - i * 20, 130], gain: (s) => 0.5 * strong * curve(s) }, out);
        hum(k, { t, seconds: len, type: 'sine', freq: [f, f * 0.6], gain: (s) => 0.2 * strong * curve(s), tone: 500 }, out);
        hum(k, { t, seconds: len, type: 'sine', freq: [f * 2.03, f * 1.25], gain: (s) => 0.07 * strong * curve(s), tone: 500 }, out);
        t += 0.28 + k.rand() * 0.45;
      }
    },
  },
];
