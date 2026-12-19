// Coral Cay's sounds (*Sound* in DESIGN.md): riding the water and the stones (nudged, lodged in a current, lost over
// an edge) and the sluices, which every later world starts from; the teak block on golden sand, its timber piers and
// bamboo tubes; and the lagoon around the board: water lapping at the islands, gulls, a fish jumping, a boat's hull, a
// dolphin. Water is made of water's own sounds, bubbles, laps and wet splats, never hissing noise (the user, 2026-12-19:
// "it should sound wet and sound like rushing rapids, but should not sound like wind").

import { DROP_PARTS, dropIn } from './shared';
import { STONE, WOOD, air, bar, far, filtered, gainTo, room, tone, vary, type Kit, type SoundDef } from './synth';

/** A bubble: a sine whose pitch springs up as it sounds (a cavity in the water ringing as it closes). */
function bubble(k: Kit, o: { freq: number; rise: number; t?: number; len: number; gain: number }, to: AudioNode): void {
  tone(k, { freq: o.freq, glideTo: o.freq * o.rise, glideTime: o.len, t: o.t, attack: 0.003, decay: o.len * 1.4, gain: o.gain }, to);
}

/** A wet slap of water: smooth noise through a resonant lowpass sweeping down fast, gone in a few tens of ms. */
function splat(k: Kit, o: { t?: number; top: number; floor?: number; gain: number; fall?: number }, to: AudioNode): void {
  const floor = o.floor ?? 250;
  const fall = o.fall ?? 0.025;
  air(k, { t: o.t, seconds: 0.14, filter: 'lowpass', q: 4, freq: (x) => floor + (o.top - floor) * Math.exp(-x / fall), gain: (x) => o.gain * (x < 0.004 ? x / 0.004 : Math.exp(-(x - 0.004) / (fall * 1.3))) }, to);
}

/** A splash: a splat and a burst of bubbles in the first `spread` seconds. */
function splash(k: Kit, o: { t?: number; gain: number; count: number; lo: number; hi: number; spread?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  splat(k, { t, top: 1800, gain: o.gain }, to);
  for (let i = 0; i < o.count; i++) {
    bubble(k, { freq: o.lo + (o.hi - o.lo) * k.rand(), rise: 1.5 + k.rand() * 0.7, t: t + 0.004 + k.rand() * (o.spread ?? 0.14), len: 0.012 + k.rand() * 0.02, gain: o.gain * (0.3 + k.rand() * 0.25) }, to);
  }
}

// ---- Riding the water, the stones and the sluices: every world's default -------------------------------------

const MECH_GROUP = 'Mechanics (Coral Cay\'s, every world\'s default)';

export const CAY_MECHANICS: SoundDef[] = [
  {
    id: 'waterRide',
    name: 'Carried by the current',
    group: MECH_GROUP,
    seconds: 3,
    variants: 3,
    parts: [
      'Heard the whole time (up to 2.85 s, longer than any ride) the block, the idle cube or a stone rides the water, through every bend, and faded as it stops (the user, 2026-12-19: "there should be sound as the block or the stone is being carried by water. it should sound wet and sound like rushing rapids, but should not sound like wind").',
      'A splash as it takes the water: a wet splat and a burst of fourteen bubbles.',
      'Then the rapids, made of water itself: a dense cloud of small bubbles, about seventy a second (300 Hz to 1.5 kHz, each springing up in pitch), a wet slap of water every 0.1 to 0.25 s, and a low rush under 450 Hz whose level churns many times a second, as water does (wind swells slowly). No hiss.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.6) }, { seconds: 0.35, mix: 0.18, tone: 3600 });
      splash(k, { gain: 0.22, count: 14, lo: 350, hi: 1300 }, r);
      const L = 2.85;
      const start = 0.08;
      const churn = Array.from({ length: Math.ceil(L * 25) }, () => 0.5 + 0.5 * k.rand());
      air(k, { t: start, seconds: L, filter: 'lowpass', q: 0.9, freq: (s) => 380 + 70 * Math.sin(s * 11), gain: (s) => 0.13 * Math.min(1, s / 0.1) * churn[Math.min(churn.length - 1, Math.floor(s * 25))] }, r);
      const dense = Math.round(L * 70);
      for (let i = 0; i < dense; i++) {
        const t = start + k.rand() * L;
        bubble(k, { freq: 300 * 5 ** k.rand(), rise: 1.3 + k.rand() * 0.9, t, len: 0.008 + k.rand() * 0.018, gain: 0.025 + k.rand() * 0.035 }, r);
      }
      for (let t = start + 0.05; t < start + L; t += 0.1 + k.rand() * 0.15) splat(k, { t, top: 900 + 700 * k.rand(), floor: 220, gain: 0.07 + k.rand() * 0.05, fall: 0.02 }, r);
    },
  },
  {
    id: 'waterSettle',
    name: 'Coming to rest off the current',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: ['As a ride ends (ashore, or held on the water): a small lap against it, a soft splat and three low bubbles.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 2.4) }, { seconds: 0.3, mix: 0.2, tone: 3000 });
      splat(k, { top: 1100, gain: 0.14, fall: 0.03 }, r);
      for (let i = 0; i < 3; i++) bubble(k, { freq: vary(k.rand, 420, 0.25), rise: 1.6, t: 0.03 + i * 0.05 + k.rand() * 0.02, len: 0.025, gain: 0.08 }, r);
    },
  },
  {
    id: 'stoneNudge',
    name: 'A stone nudged',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 4,
    parts: ['The block shoving a stone one tile: a heavy stone thunk as it takes it (a body near 85 Hz, the stone\'s ring near 340 Hz, gone fast), a soft puff of low air, and a smaller knock as it stops. No scrape: scraping is gritty.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.4) }, { seconds: 0.25, mix: 0.16, tone: 2600 });
      tone(k, { freq: vary(k.rand, 85, 0.05), glideTo: 60, t: 0.09, decay: 0.12, gain: 0.5 }, r);
      bar(k, { freq: vary(k.rand, 340, 0.05), t: 0.09, gain: 0.22, decay: 0.05, ratios: STONE }, r);
      air(k, { t: 0.09, seconds: 0.1, filter: 'lowpass', q: 0.7, freq: [700, 300], gain: (s) => 0.1 * Math.exp(-s / 0.03) }, r);
      bar(k, { freq: vary(k.rand, 300, 0.05), t: 0.27, gain: 0.1, decay: 0.04, ratios: STONE }, filtered(k, 'lowpass', 1500, r));
      tone(k, { freq: 75, glideTo: 55, t: 0.27, decay: 0.08, gain: 0.2 }, r);
    },
  },
  {
    id: 'stoneLodge',
    name: 'A stone lodging in the water',
    group: MECH_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: ['A stone stopping in the current and settling flush with the water: a deep gloop (a low bubble rising slowly, 120 → 210 Hz, over a low splat), a dull underwater thunk under a lowpass at 400 Hz, and four bubbles rising after it.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.47) }, { seconds: 0.35, mix: 0.2, tone: 2600 });
      splat(k, { top: 900, floor: 150, gain: 0.2, fall: 0.035 }, r);
      bubble(k, { freq: 120, rise: 1.75, len: 0.09, gain: 0.3 }, r);
      const under = filtered(k, 'lowpass', 400, r);
      tone(k, { freq: 80, glideTo: 55, t: 0.05, decay: 0.14, gain: 0.45 }, under);
      bar(k, { freq: 260, t: 0.05, gain: 0.15, decay: 0.05, ratios: STONE }, under);
      for (let i = 0; i < 4; i++) bubble(k, { freq: vary(k.rand, 500, 0.3), rise: 1.7, t: 0.18 + i * 0.07 + k.rand() * 0.03, len: 0.02, gain: 0.07 }, r);
    },
  },
  {
    id: 'stoneLost',
    name: 'A stone lost over an edge',
    group: MECH_GROUP,
    seconds: 1.6,
    variants: 3,
    parts: ['The stone falling off the board to the sea far below: after half a second, a far splash, small and dull, mostly echo.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.18) }, { tone: 1800, mix: 0.5, seconds: 0.8 });
      splash(k, { t: 0.55, gain: 0.3, count: 8, lo: 300, hi: 900, spread: 0.1 }, out);
    },
  },
  {
    id: 'sluice',
    name: 'A sluice gate moving',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: ['With the wall\'s own sound as a sluice gate shuts or opens across the current: a slosh of water against it, two wet splats 70 ms apart and a few low bubbles.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 2.5) }, { seconds: 0.3, mix: 0.2, tone: 3000 });
      splat(k, { t: 0.06, top: 1300, gain: 0.18, fall: 0.03 }, r);
      splat(k, { t: 0.13, top: 1000, gain: 0.12, fall: 0.03 }, r);
      for (let i = 0; i < 5; i++) bubble(k, { freq: vary(k.rand, 450, 0.3), rise: 1.6, t: 0.08 + k.rand() * 0.2, len: 0.02, gain: 0.07 }, r);
    },
  },
];

// ---- The teak block on golden sand, its timber piers and bamboo tubes ------------------------------------------

const BLOCK_GROUP = 'Coral Cay: the block';

/** The teak block on packed sand: a soft warm body, a hint of hollow wood, a puff of low air. Never gritty. */
function thud(k: Kit, o: { body: number; wood: number; t?: number; weight: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.7, t, decay: 0.08 + o.weight * 0.05, gain: 0.6 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.wood, 0.05), t, gain: 0.12 * o.weight, decay: 0.05, ratios: WOOD }, filtered(k, 'lowpass', 1500, to));
  air(k, { t, seconds: 0.08, filter: 'lowpass', q: 0.7, freq: [600, 250], gain: (s) => 0.12 * o.weight * Math.exp(-s / 0.02) }, to);
}

/** Bamboo: a hollow tube of wood struck, ringing at its own pitch for a moment. */
const BAMBOO = [1, 2.03, 3.9];

export const CAY_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on sand)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: ['A soft, warm, muffled thud of the dense teak block on packed sand (the user\'s pick, 2026-12-19), a body near 115 Hz with a hint of hollow wood near 450 Hz under a lowpass and a puff of low air. Nothing gritty: no grains (the user\'s rule, *No sand sounds*).'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.13) }, { seconds: 0.22, mix: 0.14, tone: 2600 });
      thud(k, { body: 115, wood: 450, weight: 0.9 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on sand)',
    group: BLOCK_GROUP,
    seconds: 0.35,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (155 Hz, the wood near 560 Hz).'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.13) }, { seconds: 0.22, mix: 0.14, tone: 2600 });
      thud(k, { body: 155, wood: 560, weight: 0.65 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on sand)',
    group: BLOCK_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: [...DROP_PARTS, 'On sand: the standing thud at each bounce.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.0) }, { seconds: 0.3, mix: 0.16, tone: 2600 });
      dropIn(k, r, (t, w) => thud(k, { body: 140, wood: 520 * (1 + (1 - w) * 0.08), t, weight: 0.85 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump (a timber pier)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 3,
    parts: ['Knocking against a weathered timber pier: a solid wooden knock (wood near 380 Hz over a low body), then the block settling back on the sand, muffled.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.02) }, { seconds: 0.22, mix: 0.14, tone: 2600 });
      tone(k, { freq: vary(k.rand, 120, 0.04), glideTo: 85, decay: 0.1, gain: 0.4 }, r);
      bar(k, { freq: vary(k.rand, 380, 0.04), gain: 0.28, decay: 0.07, ratios: WOOD }, r);
      thud(k, { body: 110, wood: 420, t: 0.12, weight: 0.5 }, filtered(k, 'lowpass', 1200, r));
    },
  },
  ...(['wallUp', 'wallDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'wallUp' ? 'A pier rising' : 'A pier sinking',
    group: BLOCK_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      id === 'wallUp'
        ? 'Wet wooden gates (the user\'s pick, 2026-12-19): a timber pier rising, its planks creaking (the wood\'s stick and slip, a low buzz 50 → 90 a second through a band near 650 Hz, a quarter second), then a solid timber thunk as it stands (wood near 300 Hz over a body near 110 Hz).'
        : 'A timber pier sinking: the creak falling (90 → 50 a second), then a duller thunk as it settles (wood near 240 Hz).',
      'A sluice gate adds a slosh of water (the next sound).',
    ],
    recipe: (k) => {
      const up = id === 'wallUp';
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.43) }, { seconds: 0.25, mix: 0.15, tone: 2600 });
      const len = 0.24;
      const osc = k.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(up ? 50 : 90, 0);
      osc.frequency.linearRampToValueAtTime(up ? 90 : 50, len);
      const g = k.ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.18, 0.06);
      g.gain.linearRampToValueAtTime(0, len);
      const bp = k.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 5;
      bp.frequency.value = vary(k.rand, 650, 0.1);
      osc.connect(g).connect(bp).connect(r);
      osc.start(0);
      osc.stop(len + 0.02);
      tone(k, { freq: up ? 110 : 95, glideTo: 75, t: len - 0.02, decay: 0.1, gain: 0.45 }, r);
      bar(k, { freq: vary(k.rand, up ? 300 : 240, 0.04), t: len - 0.02, gain: 0.24, decay: 0.07, ratios: WOOD }, r);
    },
  })),
  {
    id: 'tubeRide',
    name: 'Through a tube (bamboo)',
    group: BLOCK_GROUP,
    seconds: 1.2,
    variants: 3,
    parts: [
      'Every world\'s tubes sound different. Coral Cay\'s are bamboo (the user\'s pick, 2026-12-19): a woody tok as the block enters (bamboo\'s hollow ring near 330 Hz), then a run of six soft hollow toks as it knocks along inside, about 80 ms apart, wandering a little up and down a pentatonic step, like a bamboo slit drum. Tropical and gentle.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.12) }, { seconds: 0.4, mix: 0.22, tone: 3000 });
      const base = vary(k.rand, 330, 0.04);
      bar(k, { freq: base, gain: 0.26, decay: 0.12, ratios: BAMBOO }, r);
      tone(k, { freq: 120, glideTo: 90, decay: 0.08, gain: 0.25 }, r);
      const steps = [0, 2, 4, 7, 9];
      let t = 0.09;
      let s = 2;
      for (let i = 0; i < 6; i++) {
        s = Math.max(0, Math.min(4, s + (k.rand() < 0.5 ? -1 : 1)));
        bar(k, { freq: base * 2 ** (steps[s] / 12), t, gain: 0.16 * (1 - i * 0.08), decay: 0.1, ratios: BAMBOO }, r);
        t += 0.075 + k.rand() * 0.015;
      }
    },
  },
  {
    id: 'tubePop',
    name: 'Out of a tube (bamboo)',
    group: BLOCK_GROUP,
    seconds: 0.5,
    variants: 3,
    parts: ['Out of the far mouth: a last, lower tok (a fourth down) and a watery pop, a round bubble springing 260 → 700 Hz.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.16) }, { seconds: 0.3, mix: 0.2, tone: 3000 });
      bar(k, { freq: vary(k.rand, 250, 0.04), gain: 0.24, decay: 0.12, ratios: BAMBOO }, r);
      bubble(k, { freq: 260, rise: 2.7, t: 0.03, len: 0.05, gain: 0.2 }, r);
    },
  },
];

// ---- The lagoon around the board -----------------------------------------------------------------------------------

const WORLD_GROUP = 'Coral Cay: world sounds';

/**
 * Coral Cay's bed: water lapping at the islands (the user's pick, 2026-12-19). Laps against the stone banks, each a
 * soft wet slap and a few low bubbles, at an uneven 1.2 to 2.4 s, over slow low swells of the sea far below (smooth
 * low noise under 320 Hz, each rising over two seconds and settling), so it reads as water, not wind.
 */
export const CAY_BED: SoundDef = {
  id: 'lagoon',
  name: 'Water lapping at the islands (the bed)',
  group: WORLD_GROUP,
  seconds: 21,
  loop: 20,
  parts: [
    'Laps against the stone banks, at an uneven 1.2 to 2.4 s: each a soft wet slap (a resonant lowpass sweeping down from 1.1 kHz) and three to five low bubbles (250 to 650 Hz), the second of a pair often following 0.2 s after.',
    'Under them the sea far below: five slow swells a loop, smooth low noise under 320 Hz rising over two seconds and settling over two, very soft. No hiss and nothing above 1.2 kHz held, so it never reads as wind.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.56);
    const r = room({ ...k, out }, { seconds: 0.6, mix: 0.3, tone: 2400 });
    const swells = 5;
    const swell = (s: number) => {
      const x = ((s / L) * swells) % 1;
      return 0.25 + 0.75 * Math.sin(Math.PI * x) ** 2;
    };
    air(k, { seconds: L, filter: 'lowpass', q: 0.7, freq: (s) => 200 + 120 * swell(s), gain: (s) => 0.22 * swell(s) }, out);
    let t = 0.3;
    while (t < L - 0.5) {
      const lap = (at: number, g: number) => {
        splat(k, { t: at, top: 1100, floor: 200, gain: 0.12 * g, fall: 0.03 }, r);
        const n = 3 + Math.floor(k.rand() * 3);
        for (let i = 0; i < n; i++) bubble(k, { freq: 250 + 400 * k.rand(), rise: 1.5, t: at + 0.01 + k.rand() * 0.12, len: 0.02 + k.rand() * 0.02, gain: 0.05 * g }, r);
      };
      lap(t, 1);
      if (k.rand() < 0.5) lap(t + 0.2, 0.6);
      t += 1.2 + k.rand() * 1.2;
    }
  },
};

export const CAY_AMBIENCE: SoundDef[] = [
  {
    id: 'gulls',
    name: 'Gulls far off',
    group: WORLD_GROUP,
    seconds: 3,
    variants: 3,
    weight: 3,
    parts: ['Gulls wheeling round the islands, soft and distant, never piercing: two or three calls, each a nasal kee-ow (a triangle gliding up from 900 Hz to 1.25 kHz and down to 750 through a band near 1.2 kHz), under a lowpass at 2.4 kHz, mostly echo.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.6) }, { tone: 2400, mix: 0.5, seconds: 1.2 });
      const nasal = filtered(k, 'bandpass', 1200, out, { q: 2 });
      const calls = 2 + Math.floor(k.rand() * 2);
      let t = 0.05;
      for (let i = 0; i < calls; i++) {
        const f = vary(k.rand, 900, 0.08);
        const len = 0.28 + k.rand() * 0.1;
        tone(k, { freq: f, glideTo: f * 1.38, glideTime: len * 0.3, type: 'triangle', t, attack: 0.02, decay: len * 0.4, gain: 0.25 }, nasal);
        tone(k, { freq: f * 1.38, glideTo: f * 0.83, glideTime: len * 0.7, type: 'triangle', t: t + len * 0.3, attack: 0.01, decay: len * 0.6, gain: 0.22 }, nasal);
        t += len + 0.15 + k.rand() * 0.25;
      }
    },
  },
  {
    id: 'fish',
    name: 'A fish jumping',
    group: WORLD_GROUP,
    seconds: 1.5,
    variants: 3,
    weight: 2,
    parts: ['Out at sea, a fish leaping: a small splash as it breaks the water, then a second, smaller, as it falls back in a third of a second later, and a drop or two.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.27) }, { tone: 2600, mix: 0.45, seconds: 0.8 });
      splash(k, { t: 0.05, gain: 0.22, count: 6, lo: 500, hi: 1400, spread: 0.08 }, out);
      splash(k, { t: 0.4, gain: 0.16, count: 5, lo: 400, hi: 1100, spread: 0.08 }, out);
      bubble(k, { freq: vary(k.rand, 1000, 0.1), rise: 1.8, t: 0.6, len: 0.02, gain: 0.05 }, out);
    },
  },
  {
    id: 'boat',
    name: 'A boat\'s hull and rope',
    group: WORLD_GROUP,
    seconds: 2.5,
    variants: 3,
    weight: 2,
    parts: ['A sailboat rocking at anchor: its wooden hull knocking twice on the swell (hollow wood near 180 Hz, the second softer) and its rope creaking as it takes up (a slow stick-slip through a band near 800 Hz), with a lap of water.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.84) }, { tone: 2400, mix: 0.45, seconds: 0.9 });
      bar(k, { freq: vary(k.rand, 180, 0.05), t: 0.05, gain: 0.3, decay: 0.1, ratios: WOOD }, out);
      tone(k, { freq: 90, glideTo: 70, t: 0.05, decay: 0.1, gain: 0.3 }, out);
      bar(k, { freq: vary(k.rand, 185, 0.05), t: 0.45, gain: 0.18, decay: 0.1, ratios: WOOD }, out);
      splat(k, { t: 0.5, top: 1000, gain: 0.08, fall: 0.03 }, out);
      const len = 0.5;
      const osc = k.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(40, 0.75);
      osc.frequency.linearRampToValueAtTime(75, 0.75 + len);
      const g = k.ctx.createGain();
      g.gain.setValueAtTime(0, 0.75);
      g.gain.linearRampToValueAtTime(0.12, 0.75 + len * 0.6);
      g.gain.linearRampToValueAtTime(0, 0.75 + len);
      const bp = k.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 6;
      bp.frequency.value = vary(k.rand, 800, 0.1);
      osc.connect(g).connect(bp).connect(out);
      osc.start(0.75);
      osc.stop(0.75 + len + 0.02);
    },
  },
  {
    id: 'dolphin',
    name: 'A dolphin far below',
    group: WORLD_GROUP,
    seconds: 2,
    variants: 3,
    weight: 1,
    parts: ['A dolphin out at sea, faint and far below: a short run of soft clicks (sine blips near 1.6 kHz, 12 ms each) and a quick chirping whistle rising and falling between 1.3 and 2.2 kHz, under a lowpass at 2.6 kHz, so it is never sharp.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.86) }, { tone: 2600, mix: 0.5, seconds: 0.9 });
      let t = 0.05;
      for (let i = 0; i < 6; i++) {
        tone(k, { freq: vary(k.rand, 1600, 0.05), t, attack: 0.002, decay: 0.012, gain: 0.08 }, out);
        t += 0.045 - i * 0.004;
      }
      const w = t + 0.12;
      const len = 0.35;
      tone(k, { freq: 1300, glideTo: 2200, glideTime: len * 0.5, t: w, attack: 0.02, decay: len * 0.5, gain: 0.1 }, out);
      tone(k, { freq: 2200, glideTo: 1500, glideTime: len * 0.5, t: w + len * 0.5, attack: 0.01, decay: len * 0.5, gain: 0.08 }, out);
    },
  },
];
