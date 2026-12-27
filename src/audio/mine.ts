// Copperhill Mines' sounds (*Sound* in DESIGN.md): the powder crate rising, kicked, flung and lost, its fuses, its
// blast, mines and charges, the dispense button and a buried piece uncovered, which every later world starts from;
// the block on slate, the timber shoring and a stone lost down the shaft; and the shaft around the board: water
// dripping over a far pump, a pick chipping, a cart on its rails, the lift's chain and bell, pebbles, a far blast.
//
// Blasts are built from low tones and knocking stone, never hiss (the user, 2026-12-20, took Claude's picks for the
// whole set; no sand-like grain in any sound, as for Cinderfall's lava).

import { DROP_PARTS, dropIn } from './shared';
import { BELL, METAL, STONE, WOOD, air, bar, drive, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** Slate: layered rock, a flatter, duller ring than stone's, dying fast. */
const SLATE = [1, 2.05, 3.4];

/**
 * A boom: a deep thump falling in pitch (a sine and its octave as a triangle), a smooth low swell of moving air
 * under 400 Hz (one stream, no grain), and a sharp crack at its start (a stone ring and a click).
 */
function boom(k: Kit, o: { t?: number; freq: number; gain: number; len: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: o.freq, glideTo: o.freq * 0.32, glideTime: o.len, t, decay: o.len, gain: o.gain }, to);
  tone(k, { type: 'triangle', freq: o.freq * 0.5, glideTo: o.freq * 0.22, glideTime: o.len * 1.2, t, decay: o.len * 1.2, gain: o.gain * 0.7 }, to);
  air(k, { t, seconds: o.len * 1.4, filter: 'lowpass', q: 0.7, freq: [420, 200, 90], gain: (x) => o.gain * 0.45 * (x < 0.02 ? x / 0.02 : Math.exp(-(x - 0.02) / (o.len * 0.35))) }, to);
  bar(k, { freq: vary(k.rand, o.freq * 5.5, 0.06), t, gain: o.gain * 0.22, decay: 0.035, ratios: STONE }, to);
  noise(k, { t, decay: 0.008, gain: o.gain * 0.25, filter: 'lowpass', freq: 2600, q: 0.7 }, to);
}

/**
 * A near blast, with weight (2026-12-21, the user: "i don't really feel the power in the boom sound when either the
 * bomb or the mines detonate"). The boom's thump, its octave below and a punch at its start (a sine diving from two
 * and a half times its pitch in 40 ms: the shock you feel) all go through hard saturation, so the low end grows
 * overtones a laptop's speakers can play instead of vanishing under 100 Hz. Under them a rumble rolls on for `rumble`
 * seconds (two low tones beating, driven too), a heavier swell of low air, rock splitting (struck stone near twice
 * the boom's pitch), and the sharp crack at the start. No hiss.
 */
function blast(k: Kit, o: { t?: number; freq: number; gain: number; len: number; rumble: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  const heavy = drive(k, 2.6, gainTo(k.ctx, to, 0.5));
  tone(k, { freq: o.freq * 2.5, glideTo: o.freq, glideTime: 0.04, t, decay: 0.1, gain: o.gain * 0.8 }, heavy);
  tone(k, { freq: o.freq, glideTo: o.freq * 0.32, glideTime: o.len, t, decay: o.len, gain: o.gain }, heavy);
  tone(k, { type: 'triangle', freq: o.freq * 0.5, glideTo: o.freq * 0.22, glideTime: o.len * 1.2, t, decay: o.len * 1.2, gain: o.gain * 0.7 }, heavy);
  const env = (s: number) => Math.min(1, s / 0.06) * Math.exp(-s / (o.rumble * 0.35));
  for (const [f, g] of [[o.freq * 0.42, 0.45], [o.freq * 0.445, 0.35]] as const) hum(k, { t, seconds: o.rumble, type: 'triangle', freq: [f, f * 0.8], gain: (s) => o.gain * g * env(s), tone: 420 }, heavy);
  air(k, { t, seconds: o.rumble, filter: 'lowpass', q: 0.8, freq: [520, 260, 110], gain: (x) => o.gain * 0.6 * (x < 0.015 ? x / 0.015 : Math.exp(-(x - 0.015) / (o.len * 0.5))) }, to);
  bar(k, { freq: vary(k.rand, o.freq * 2, 0.06), t: t + 0.004, gain: o.gain * 0.35, decay: 0.12, ratios: STONE }, to);
  bar(k, { freq: vary(k.rand, o.freq * 5.5, 0.06), t, gain: o.gain * 0.3, decay: 0.035, ratios: STONE }, to);
  noise(k, { t, decay: 0.01, gain: o.gain * 0.35, filter: 'lowpass', freq: 2600, q: 0.7 }, to);
}

/** Big chunks landing after a blast: low thuds, each a body falling in pitch under a stone knock. */
function thuds(k: Kit, o: { t: number; seconds: number; count: number; gain: number }, to: AudioNode): void {
  for (let i = 0; i < o.count; i++) {
    const at = o.t + o.seconds * (i / o.count + k.rand() * 0.15);
    const g = o.gain * (1 - (0.5 * i) / o.count);
    tone(k, { freq: vary(k.rand, 85, 0.15), glideTo: 55, t: at, decay: 0.1, gain: g }, to);
    bar(k, { freq: vary(k.rand, 260, 0.2), t: at, gain: g * 0.35, decay: 0.05, ratios: STONE }, to);
  }
}

/**
 * Rubble coming down: chunks of rock knocking on the floor, struck stone at random pitches between `lo` and `hi`,
 * thinning out and quieter as they settle, each with a little body under it.
 */
function rubble(k: Kit, o: { t?: number; seconds: number; count: number; gain: number; lo: number; hi: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  for (let i = 0; i < o.count; i++) {
    const u = k.rand() ** 1.6;
    const at = t + o.seconds * u;
    const f = o.lo + (o.hi - o.lo) * k.rand();
    const g = o.gain * (1 - 0.7 * u) * (0.5 + 0.5 * k.rand());
    bar(k, { freq: f, t: at, gain: g, decay: 0.04, ratios: STONE }, to);
    tone(k, { freq: f * 0.3, glideTo: f * 0.22, t: at, decay: 0.05, gain: g * 0.8 }, to);
  }
}

/** A deep wooden knock: timber, a crate's planks, a plunger's handle. */
function timber(k: Kit, o: { t?: number; freq: number; gain: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  bar(k, { freq: vary(k.rand, o.freq, 0.04), t, gain: o.gain, decay: 0.1, ratios: WOOD }, to);
  tone(k, { freq: o.freq * 0.55, glideTo: o.freq * 0.4, t, decay: 0.09, gain: o.gain * 1.3 }, to);
}

/** A spark snapping off a fuse: a click rung through a narrow, high band, so it has a pitch. */
function spark(k: Kit, o: { t: number; gain: number }, to: AudioNode): void {
  noise(k, { t: o.t, decay: 0.003, gain: o.gain, filter: 'bandpass', freq: 2200 + 2400 * k.rand(), q: 6 }, to);
}

/** The shaft's echo: a long, dark room of timber and rock. */
const shaft = (k: Kit, gain: number) => room({ ...k, out: gainTo(k.ctx, k.out, gain) }, { seconds: 0.6, mix: 0.28, tone: 2200 });

// ---- The crate, fuses, blasts, mines, charges and buttons: every world's default -------------------------------

const MECH_GROUP = 'Mechanics (Copperhill Mines\', every world\'s default)';

/**
 * Timed to the crate's rise in `MineView.drop` (1.04 s since 2026-12-20, every time below scaled by 0.8 from the
 * 1.3 s rise): the shutters open over its first fifth, the crate comes up from 0.16 to 0.83 s, and the shutters shut
 * under it from 0.88 s.
 */
export const MINE_MECHANICS: SoundDef[] = [
  {
    id: 'crateRise',
    name: 'A crate rising out of the hatch',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: [
      'The two iron shutters unlatching and swinging open: two low struck iron bars (480 and 430 Hz, 36 ms apart) over a dull thunk falling 110 → 75 Hz.',
      'The lift winding the crate up (0.16 to 0.84 s): a low motor hum through a dark lowpass, rising 50 → 85 Hz and swelling then fading, with a ratchet of small iron ticks, sparse and slowing as it nears the top.',
      'The crate settling and the shutters shutting under it (0.84 and 0.9 s): a hollow wooden knock at 190 Hz with a soft body below, then a lighter iron clank.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.45) }, { seconds: 0.35, mix: 0.18, tone: 2400 });
      const iron = filtered(k, 'lowpass', 2200, r);
      // Unlatching and opening.
      bar(k, { freq: vary(k.rand, 480, 0.03), t: 0.0, gain: 0.12, decay: 0.12, ratios: METAL }, iron);
      bar(k, { freq: vary(k.rand, 430, 0.03), t: 0.036, gain: 0.1, decay: 0.12, ratios: METAL }, iron);
      tone(k, { freq: 110, glideTo: 75, t: 0.0, decay: 0.12, gain: 0.32 }, r);
      // Winding up.
      hum(k, { t: 0.16, seconds: 0.68, freq: [50, 62, 75, 85], gain: [0, 0.09, 0.09, 0.06, 0], tone: 320 }, r);
      for (let i = 0, t = 0.19; t < 0.8; i++, t += 0.056 + i * 0.0096) bar(k, { freq: vary(k.rand, 1400 + i * 40, 0.04), t, gain: 0.025, decay: 0.03, ratios: METAL }, iron);
      // Settling, and the shutters shut.
      bar(k, { freq: vary(k.rand, 190, 0.04), t: 0.84, gain: 0.22, decay: 0.09, ratios: WOOD }, filtered(k, 'lowpass', 1600, r));
      tone(k, { freq: 95, glideTo: 70, t: 0.84, decay: 0.1, gain: 0.35 }, r);
      bar(k, { freq: vary(k.rand, 520, 0.03), t: 0.9, gain: 0.07, decay: 0.1, ratios: METAL }, iron);
    },
  },
  {
    id: 'crateKick',
    name: 'The crate kicked',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 4,
    parts: [
      'A hollow wooden crate (the user\'s pick, 2026-12-20, in place of a stone\'s nudge): a thunk as the block meets it (wood at 210 Hz over a low body, and the box\'s hollow note near 330 Hz).',
      'Its slide over the tile (0.3 s): three small wooden knocks quieter each time as it skids, the powder inside settling.',
    ],
    recipe: (k) => {
      const r = shaft(k, 1.26);
      timber(k, { freq: 210, gain: 0.28 }, r);
      tone(k, { type: 'triangle', freq: vary(k.rand, 330, 0.04), glideTo: 300, decay: 0.08, gain: 0.08 }, filtered(k, 'lowpass', 1400, r));
      for (let i = 0; i < 3; i++) bar(k, { freq: vary(k.rand, 420 - i * 30, 0.06), t: 0.07 + i * 0.07 + k.rand() * 0.02, gain: 0.07 * (1 - i * 0.25), decay: 0.04, ratios: WOOD }, r);
    },
  },
  {
    id: 'fling',
    name: 'The slinger flinging the crate',
    group: MECH_GROUP,
    seconds: 1.1,
    variants: 3,
    parts: [
      'A spring catapult (the user\'s pick, 2026-12-20, in place of a launch pad): the catch let go, a small iron click.',
      'The arm thrown: a low twang, a plucked heavy string at 98 Hz, bright at first and darkening fast, and a wooden knock as the arm hits its stop.',
      'The crate flying: a smooth, rising whoosh (one stream of air sweeping 300 → 1300 Hz and fading over half a second).',
    ],
    recipe: (k) => {
      const r = shaft(k, 1.95);
      bar(k, { freq: vary(k.rand, 1500, 0.04), gain: 0.08, decay: 0.03, ratios: METAL }, r);
      const pluck = filtered(k, 'lowpass', 2400, r, { sweepTo: 300, sweepTime: 0.35 });
      tone(k, { type: 'sawtooth', freq: vary(k.rand, 98, 0.03), glideTo: 92, t: 0.01, decay: 0.45, gain: 0.22 }, pluck);
      tone(k, { type: 'triangle', freq: 196, glideTo: 186, t: 0.01, decay: 0.3, gain: 0.08 }, pluck);
      timber(k, { t: 0.08, freq: 160, gain: 0.16 }, r);
      air(k, { t: 0.05, seconds: 0.6, filter: 'bandpass', q: 1, freq: [300, 900, 1300], gain: (x) => 0.16 * Math.min(1, x / 0.12) * Math.max(0, 1 - Math.max(0, x - 0.12) / 0.48) }, r);
    },
  },
  {
    id: 'crateLost',
    name: 'The crate lost down the shaft',
    group: MECH_GROUP,
    seconds: 1.9,
    variants: 3,
    parts: ['The crate tumbling off the board: two wooden knocks as it goes over the edge, then, after most of a second, a far wooden crash below (a deep knock and a few planks), mostly echo. No blast: it never went off.'],
    recipe: (k) => {
      const r = shaft(k, 1.4);
      timber(k, { freq: 230, gain: 0.16 }, r);
      timber(k, { t: 0.13, freq: 260, gain: 0.09 }, r);
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.3) }, { tone: 1400, mix: 0.55, seconds: 1 });
      timber(k, { t: 0.8, freq: 150, gain: 0.3 }, out);
      for (let i = 0; i < 3; i++) bar(k, { freq: vary(k.rand, 500, 0.3), t: 0.84 + i * 0.05 + k.rand() * 0.03, gain: 0.08, decay: 0.04, ratios: WOOD }, out);
    },
  },
  {
    id: 'fuse',
    name: 'A fuse pressed',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      'A blasting plunger (the user\'s pick, 2026-12-20): the wooden handle shoved down (wood at 260 Hz over a body falling 140 → 100 Hz).',
      'The iron contact closing, a small bright click.',
      'Two or three sparks snapping, each a click rung through a narrow high band so it has a pitch, leading into the blast if there\'s a crate to set off.',
    ],
    recipe: (k) => {
      const r = shaft(k, 1.5);
      timber(k, { freq: 260, gain: 0.2 }, r);
      bar(k, { freq: vary(k.rand, 1800, 0.03), t: 0.035, gain: 0.08, decay: 0.025, ratios: METAL }, r);
      const n = 2 + Math.floor(k.rand() * 2);
      for (let i = 0; i < n; i++) spark(k, { t: 0.06 + i * 0.03 + k.rand() * 0.02, gain: 0.2 }, r);
    },
  },
  {
    id: 'crateBlast',
    name: 'The crate\'s blast',
    group: MECH_GROUP,
    seconds: 2.4,
    variants: 3,
    parts: [
      'A deep boom (the user\'s pick, 2026-12-20, from tones and knocking stone, no hiss), made heavier 2026-12-21 ("i don\'t really feel the power in the boom"): a punch diving 275 → 110 Hz in 40 ms, a thump falling 110 → 35 Hz over 0.7 s and its octave below, all driven through hard saturation so their overtones reach a laptop\'s speakers; rock splitting (struck stone near 220 Hz), a swell of low air under 520 Hz and a sharp crack at its start.',
      'The rumble rolling on through the shaft for a second and a half: two low tones near 47 Hz beating slowly, driven too.',
      'The crate in splinters: a few quick wooden snaps in the first tenth of a second.',
      'Rock coming down: three or four big chunks thudding (a body near 85 Hz under a stone knock), about twelve smaller ones knocking on the floor over a second, struck stone from 250 to 1100 Hz, thinning out, then two or three pebbles settling, all in the shaft\'s echo.',
      'All of it through a gentle saturation at the end, so it is louder without clipping: the loudest sound in the game.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: drive(k, 1.5, gainTo(k.ctx, k.out, 0.9)) }, { seconds: 1.2, mix: 0.32, tone: 2000 });
      blast(k, { freq: vary(k.rand, 110, 0.05), gain: 0.85, len: 0.7, rumble: 1.6 }, r);
      for (let i = 0; i < 4; i++) bar(k, { freq: vary(k.rand, 1100, 0.3), t: 0.01 + k.rand() * 0.09, gain: 0.08, decay: 0.03, ratios: WOOD }, r);
      thuds(k, { t: 0.25, seconds: 0.6, count: 3 + Math.floor(k.rand() * 2), gain: 0.4 }, r);
      rubble(k, { t: 0.15, seconds: 0.95, count: 12, gain: 0.13, lo: 250, hi: 1100 }, r);
      rubble(k, { t: 1.05, seconds: 0.5, count: 3, gain: 0.05, lo: 1200, hi: 1900 }, r);
    },
  },
  {
    id: 'mineBlast',
    name: 'A mine going off',
    group: MECH_GROUP,
    seconds: 1.8,
    variants: 3,
    parts: [
      'Smaller and higher than the crate\'s blast (the user\'s pick, 2026-12-20), made heavier 2026-12-21 as the crate\'s was: the driven boom falling 155 → 50 Hz over 0.45 s with its punch, rock splitting and a rumble of a second, and an iron clank as its lid is thrown (iron at 380 Hz). Each mine a chain reaches plays a step higher than the one before it.',
      'Its cross of floor blown out: a few chunks knocking, then the tiles falling away, a far dull knock below after most of a second.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: drive(k, 1.5, gainTo(k.ctx, k.out, 0.74)) }, { seconds: 0.9, mix: 0.28, tone: 2200 });
      blast(k, { freq: vary(k.rand, 155, 0.05), gain: 0.7, len: 0.45, rumble: 1.0 }, r);
      bar(k, { freq: vary(k.rand, 380, 0.04), t: 0.02, gain: 0.16, decay: 0.14, ratios: METAL }, filtered(k, 'lowpass', 2600, r));
      rubble(k, { t: 0.1, seconds: 0.4, count: 5, gain: 0.1, lo: 500, hi: 1300 }, r);
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.2) }, { tone: 1300, mix: 0.5, seconds: 0.8 });
      tone(k, { freq: 95, glideTo: 60, t: 0.85, decay: 0.12, gain: 0.35 }, out);
      bar(k, { freq: 280, t: 0.85, gain: 0.1, decay: 0.05, ratios: STONE }, out);
    },
  },
  {
    id: 'chargeDrop',
    name: 'A charge dropping its island',
    group: MECH_GROUP,
    seconds: 3,
    variants: 3,
    parts: [
      'The charge\'s blast: the crate\'s driven boom (2026-12-21), a little lower (100 Hz).',
      'The island giving way under it (the user\'s pick, 2026-12-20): a long rumble of rock, two low tones (42 and 44.5 Hz, beating slowly) and their octave swelling over half a second and dying over two, with stones knocking as they break off and fall, darker as they go down.',
      'Far below, two or three dull thuds as the island lands, mostly echo.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: drive(k, 1.5, gainTo(k.ctx, k.out, 1.0)) }, { seconds: 1.0, mix: 0.3, tone: 2000 });
      blast(k, { freq: vary(k.rand, 100, 0.05), gain: 0.8, len: 0.65, rumble: 1.2 }, r);
      const len = 2.6;
      const env = (s: number) => Math.max(0, Math.min(1, (s - 0.15) / 0.5, (len - s) / 2));
      for (const [f, g] of [[42, 0.28], [44.5, 0.22], [84, 0.1]] as const) hum(k, { t: 0.1, seconds: len, type: 'triangle', freq: [f, f * 0.9], gain: (s) => g * env(s), tone: 260 }, r);
      const falling = filtered(k, 'lowpass', 2400, r, { sweepTo: 500, sweepTime: 2.2 });
      rubble(k, { t: 0.2, seconds: 1.7, count: 16, gain: 0.1, lo: 250, hi: 900 }, falling);
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.4) }, { tone: 900, mix: 0.55, seconds: 1 });
      for (let i = 0; i < 3; i++) tone(k, { freq: vary(k.rand, 80, 0.1), glideTo: 50, t: 1.3 + i * 0.3 + k.rand() * 0.12, decay: 0.15, gain: 0.4 * (1 - i * 0.25) }, out);
    },
  },
  {
    id: 'dispense',
    name: 'The dispense button pressed',
    group: MECH_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: ['A heavy iron button (the user\'s pick, 2026-12-20): a deep clunk as it goes down (iron at 260 Hz under a lowpass, a body falling 110 → 70 Hz), then the latch catching with a small click; the crate\'s rise follows.'],
    recipe: (k) => {
      const r = shaft(k, 1.2);
      bar(k, { freq: vary(k.rand, 260, 0.03), gain: 0.2, decay: 0.14, ratios: METAL }, filtered(k, 'lowpass', 1800, r));
      tone(k, { freq: 110, glideTo: 70, decay: 0.11, gain: 0.4 }, r);
      bar(k, { freq: vary(k.rand, 950, 0.03), t: 0.06, gain: 0.06, decay: 0.04, ratios: METAL }, r);
    },
  },
  {
    id: 'unearth',
    name: 'A buried piece uncovered',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['A bright copper glint as a blast clears the rubble off a buried switch or fuse (the user\'s pick, 2026-12-20): two small struck bars a fifth apart (1568 and 2349 Hz), the second a beat later and softer, ringing out in the shaft. Played as the dust clears.'],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.97) }, { seconds: 0.8, mix: 0.3, tone: 5000 });
      bar(k, { freq: 1568, gain: 0.06, decay: 0.7, ratios: BELL }, r);
      bar(k, { freq: 2349, t: 0.09, gain: 0.04, decay: 0.6, ratios: BELL }, r);
    },
  },
];

// ---- The block on slate, the timber shoring, a stone lost down the shaft ---------------------------------------

const BLOCK_GROUP = 'Copperhill Mines: the block';

/** The block on slate: a body falling in pitch and slate's flat, short ring, with a small click of contact. */
function knock(k: Kit, o: { body: number; ring: number; t?: number; weight: number; ringGain?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.72, t, decay: 0.07 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.ring, 0.05), t, gain: o.ringGain ?? 0.2, decay: 0.045, ratios: SLATE }, to);
  noise(k, { t, decay: 0.006, gain: 0.06, filter: 'lowpass', freq: 2000, q: 0.7 }, to);
}

/**
 * Timber creaking as the shoring moves: a bowed tone (a sawtooth under a dark lowpass) sliding in pitch, stuttering
 * 22 to 34 times a second as the wood sticks and slips, swelling and dying over a fifth of a second.
 */
function creak(k: Kit, o: { t?: number; from: number; to: number; gain: number }, to: AudioNode): void {
  const slip = 22 + 12 * k.rand();
  const judder = (s: number) => Math.sin(2 * Math.PI * slip * s);
  hum(k, { t: o.t, seconds: 0.2, freq: (s) => (o.from + (o.to - o.from) * (s / 0.2)) * (1 + 0.05 * judder(s)), gain: (s) => o.gain * Math.sin((Math.PI * s) / 0.2) * (0.6 + 0.4 * judder(s)), tone: 1100 }, to);
}

export const MINE_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: ['A flat, dull slate knock (the user\'s pick, 2026-12-20), thinner than Cinderfall\'s basalt: a low body near 115 Hz and slate\'s short ring near 560 Hz, in the shaft\'s air.'],
    recipe: (k) => knock(k, { body: 115, ring: 560, weight: 0.9 }, shaft(k, 1.08)),
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.4,
    variants: 6,
    parts: ['As the lying landing, smaller and higher (155 Hz, the ring near 700 Hz).'],
    recipe: (k) => knock(k, { body: 155, ring: 700, weight: 0.65, ringGain: 0.18 }, shaft(k, 1.1)),
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on slate)',
    group: BLOCK_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: [...DROP_PARTS, 'On slate: the standing knock at each bounce.'],
    recipe: (k) => {
      const r = shaft(k, 0.95);
      dropIn(k, r, (t, w) => knock(k, { body: 145, ring: 680 * (1 + (1 - w) * 0.08), t, weight: 0.85 * w, ringGain: 0.2 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump (timber shoring)',
    group: BLOCK_GROUP,
    seconds: 0.45,
    variants: 3,
    parts: ['Against the timber shoring (the user\'s pick, 2026-12-20): a deep wooden knock (wood at 170 Hz over a low body), then the block settling back on the slate, muffled.'],
    recipe: (k) => {
      const r = shaft(k, 1.2);
      timber(k, { freq: 170, gain: 0.3 }, r);
      knock(k, { body: 110, ring: 450, t: 0.12, weight: 0.5, ringGain: 0.08 }, filtered(k, 'lowpass', 1300, r));
    },
  },
  ...(['wallUp', 'wallDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'wallUp' ? 'Timber shoring rising' : 'Timber shoring sinking',
    group: BLOCK_GROUP,
    seconds: 0.6,
    variants: 3,
    parts: [
      id === 'wallUp'
        ? 'The shoring moving (the user\'s pick, 2026-12-20): a short creak as the timber slides, rising 180 → 230 Hz, then a deep wooden knock as it seats (wood at 150 Hz, a body falling 85 → 60 Hz).'
        : 'Sinking: the creak falling 220 → 160 Hz and a duller knock (wood at 120 Hz under a lowpass).',
    ],
    recipe: (k) => {
      const up = id === 'wallUp';
      const r = shaft(k, 1.3);
      creak(k, up ? { from: 180, to: 230, gain: 0.08 } : { from: 220, to: 160, gain: 0.07 }, r);
      timber(k, { t: 0.16, freq: up ? 150 : 120, gain: up ? 0.3 : 0.32 }, up ? r : filtered(k, 'lowpass', 1200, r));
    },
  })),
  {
    id: 'stoneLost',
    name: 'A stone lost down the shaft',
    group: BLOCK_GROUP,
    seconds: 1.8,
    variants: 3,
    parts: ['The stone falling off the board down the shaft: after most of a second, a far stone knock below and a smaller bounce, mostly echo.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.69) }, { tone: 1500, mix: 0.55, seconds: 1 });
      tone(k, { freq: 90, glideTo: 55, t: 0.65, decay: 0.12, gain: 0.4 }, out);
      bar(k, { freq: vary(k.rand, 320, 0.08), t: 0.65, gain: 0.14, decay: 0.05, ratios: STONE }, out);
      bar(k, { freq: vary(k.rand, 420, 0.08), t: 0.85, gain: 0.06, decay: 0.04, ratios: STONE }, out);
    },
  },
];

// ---- The shaft around the board ----------------------------------------------------------------------------------

const WORLD_GROUP = 'Copperhill Mines: world sounds';

/** A drop of water falling into a puddle: a quick sine plink springing up in pitch. */
function drip(k: Kit, o: { t: number; freq: number; gain: number }, to: AudioNode): void {
  tone(k, { freq: o.freq, glideTo: o.freq * 1.9, glideTime: 0.025, t: o.t, decay: 0.05, gain: o.gain }, to);
}

/**
 * Copperhill Mines' bed: water dripping down the shaft over a far pump's thrum (the user's pick, 2026-12-20). The
 * pump strokes eight times a loop, a whole number of strokes, so the loop has no seam.
 */
export const MINE_BED: SoundDef = {
  id: 'shaft',
  name: 'Water dripping over a far pump (the bed)',
  group: WORLD_GROUP,
  seconds: 21.5,
  loop: 20,
  parts: [
    'A far pump\'s low thrum: 38 Hz and its octave (triangles through a dark lowpass), swelling on each stroke, eight strokes a loop.',
    'The pump heard on small speakers (2026-12-21): a buzz at 76 Hz on each stroke, and the stroke\'s chug, a low thump and the valve\'s muffled iron clank (320 Hz).',
    'Water dripping down the shaft: a plink every second or two, its pitch from 700 to 1500 Hz, now and then a second drop just after, each echoing long in the shaft.',
  ],
  recipe: (k) => {
    const L = 20;
    const out = gainTo(k.ctx, k.out, 0.5);
    const stroke = (s: number) => 0.45 + 0.55 * Math.sin((Math.PI * 8 * s) / L) ** 4;
    for (const [f, g] of [[38, 0.2], [76, 0.08]] as const) hum(k, { seconds: L + 0.5, type: 'triangle', freq: [f, f], gain: (s) => g * stroke(s), tone: 220 }, out);
    // The pump heard on a laptop (2026-12-21: "something is missing from the ambient sounds"; the 38 Hz thrum alone
    // is under what small speakers play): a buzz at 76 Hz whose overtones they do play, and each stroke's chug.
    const pump = far({ ...k, out }, { tone: 1200, mix: 0.4, seconds: 1 });
    hum(k, { seconds: L + 0.5, freq: [76, 76], gain: (s) => 0.05 * stroke(s), tone: 320 }, pump);
    for (let j = 0; j < 8; j++) {
      const t = (L / 16) * (2 * j + 1) - 0.08;
      tone(k, { freq: 120, glideTo: 80, t, decay: 0.12, gain: 0.3 }, pump);
      bar(k, { freq: vary(k.rand, 320, 0.03), t: t + 0.03, gain: 0.08, decay: 0.15, ratios: METAL }, pump);
    }
    const echo = room({ ...k, out }, { seconds: 1.5, mix: 0.5, tone: 3200 });
    for (let t = 0.3 + k.rand(); t < L - 0.2; t += 0.9 + k.rand() * 1.6) {
      const f = 700 + 800 * k.rand();
      drip(k, { t, freq: f, gain: 0.05 + k.rand() * 0.04 }, echo);
      if (k.rand() < 0.3) drip(k, { t: t + 0.12 + k.rand() * 0.1, freq: f * 0.85, gain: 0.03 }, echo);
    }
  },
};

export const MINE_AMBIENCE: SoundDef[] = [
  {
    id: 'pick',
    name: 'A pick swinging down a side tunnel',
    group: WORLD_GROUP,
    seconds: 4,
    variants: 3,
    weight: 4,
    parts: [
      'A miner down a side tunnel, nearer than it was (2026-12-21, the user: "i don\'t really hear any minecarts or pickaxe sounds occassionally"): three to five swings about two thirds of a second apart, each the pick\'s iron head striking rock and ringing (iron near 2.1 kHz, ringing a tenth of a second) over the rock\'s dull crack (stone near 650 Hz) and the thud of the blow (a body falling 160 → 90 Hz).',
      'One or two chips of rock knocking down after each strike (small stone knocks, 1.4 to 2.4 kHz), and a breath of a pause before the last swing, the hardest.',
      'In the side tunnel\'s echo, muffled above 5 kHz (it was 2.6 kHz, which took the pick\'s ring away).',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.22) }, { tone: 5000, mix: 0.4, seconds: 1 });
      const n = 3 + Math.floor(k.rand() * 3);
      let t = 0.05;
      for (let i = 0; i < n; i++) {
        const g = i === n - 1 ? 1.25 : 0.85 + 0.3 * k.rand();
        bar(k, { freq: vary(k.rand, 2100, 0.05), t, gain: 0.09 * g, decay: 0.11, ratios: METAL }, out);
        bar(k, { freq: vary(k.rand, 650, 0.08), t, gain: 0.12 * g, decay: 0.04, ratios: STONE }, out);
        tone(k, { freq: 160, glideTo: 90, t, decay: 0.06, gain: 0.25 * g }, out);
        const chips = 1 + Math.floor(k.rand() * 2);
        for (let c = 0; c < chips; c++) bar(k, { freq: 1400 + 1000 * k.rand(), t: t + 0.08 + c * 0.07 + k.rand() * 0.04, gain: 0.03 * g, decay: 0.025, ratios: STONE }, out);
        t += (i === n - 2 ? 0.9 : 0.6) + k.rand() * 0.12;
      }
    },
  },
  {
    id: 'cart',
    name: 'A mine cart rattling by',
    group: WORLD_GROUP,
    cue: true,
    seconds: 5,
    variants: 3,
    parts: [
      'Played as the ore carts cross the trestle (workings.ts). A loaded cart pushed along a near tunnel, coming and going (rebuilt 2026-12-21: the far rumble at 55 Hz was lost on a laptop): its iron wheels rumbling, a buzz near 110 Hz through a dark lowpass, driven so small speakers play it, over its octave below; swelling as it nears, fading as it goes, its pitch dropping a little as it passes.',
      'The rail joints under it, clack-clack, front wheels then back (iron near 900 Hz over a small thump), every 0.4 s.',
      'A dry wheel squealing once or twice (a thin wavering tone near 2.3 kHz, a fifth of a second), and the iron tub rattling (small loose clanks, 500 to 900 Hz).',
    ],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 1.5) }, { tone: 3600, mix: 0.4, seconds: 1 });
      const len = 4.4;
      const env = (s: number) => Math.max(0, Math.min(1, s / 1.6, (len - s) / 1.8));
      const pass = (s: number) => 1 + 0.04 * Math.tanh((2.2 - s) * 2);
      hum(k, { t: 0.05, seconds: len, freq: (s) => 110 * pass(s) * (1 + 0.03 * Math.sin(2 * Math.PI * 7 * s)), gain: (s) => 0.09 * env(s), tone: 380 }, drive(k, 2, gainTo(k.ctx, out, 0.5)));
      hum(k, { t: 0.05, seconds: len, type: 'triangle', freq: (s) => 55 * pass(s), gain: (s) => 0.14 * env(s), tone: 260 }, out);
      for (let t = 0.15; t < len - 0.1; t += 0.4 + k.rand() * 0.03) {
        for (const [dt, f] of [[0, 900], [0.085, 860]] as const) {
          bar(k, { freq: vary(k.rand, f * pass(t), 0.03), t: t + dt, gain: 0.1 * env(t), decay: 0.04, ratios: METAL }, out);
          tone(k, { freq: 120, glideTo: 80, t: t + dt, decay: 0.04, gain: 0.12 * env(t) }, out);
        }
      }
      const squeals = 1 + Math.floor(k.rand() * 2);
      for (let i = 0; i < squeals; i++) {
        const at = 1.2 + k.rand() * 1.8;
        const f = 2300 * (0.9 + 0.2 * k.rand());
        hum(k, { t: at, seconds: 0.22, type: 'sine', freq: (s) => f * (1 + 0.015 * Math.sin(2 * Math.PI * 9 * s)), gain: (s) => 0.035 * Math.sin((Math.PI * s) / 0.22) * env(at + s), tone: 6000 }, out);
      }
      for (let i = 0; i < 10; i++) {
        const at = 0.6 + k.rand() * 3.2;
        bar(k, { freq: 500 + 400 * k.rand(), t: at, gain: 0.04 * env(at), decay: 0.05, ratios: METAL }, out);
      }
    },
  },
  {
    id: 'lift',
    name: 'The lift\'s chain and bell',
    group: WORLD_GROUP,
    cue: true,
    seconds: 3.2,
    variants: 3,
    parts: ['Played as the lift sets off down the shaft (workings.ts): its chain rattling for most of a second (small iron clinks, 1.5 to 2.4 kHz, coming fast), then its signal bell rung twice (a bell at 880 Hz), far off.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.6) }, { tone: 3200, mix: 0.45, seconds: 1.2 });
      for (let i = 0; i < 18; i++) bar(k, { freq: 1500 + 900 * k.rand(), t: 0.05 + 0.8 * k.rand(), gain: 0.035, decay: 0.03, ratios: METAL }, out);
      bar(k, { freq: 880, t: 1.1, gain: 0.12, decay: 1.0, ratios: BELL }, out);
      bar(k, { freq: 880, t: 1.45, gain: 0.1, decay: 1.0, ratios: BELL }, out);
    },
  },
  {
    id: 'pebbles',
    name: 'Pebbles trickling',
    group: WORLD_GROUP,
    seconds: 2,
    variants: 3,
    weight: 1,
    parts: ['A few pebbles coming loose from the shaft\'s wall: five to eight small stone knocks (900 to 1800 Hz), quickening then thinning out, the last one far below.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 3.8) }, { tone: 3000, mix: 0.45, seconds: 0.9 });
      const n = 5 + Math.floor(k.rand() * 4);
      let t = 0.05;
      for (let i = 0; i < n; i++) {
        bar(k, { freq: 900 + 900 * k.rand(), t, gain: 0.07 * (1 - (i / n) * 0.5), decay: 0.03, ratios: STONE }, out);
        t += i < n / 2 ? 0.12 - i * 0.015 : 0.08 + (i - n / 2) * 0.04;
      }
      bar(k, { freq: vary(k.rand, 700, 0.1), t: t + 0.4, gain: 0.03, decay: 0.03, ratios: STONE }, out);
    },
  },
  {
    id: 'farBlast',
    name: 'A distant blast',
    group: WORLD_GROUP,
    seconds: 3.6,
    variants: 3,
    weight: 1,
    parts: ['Another crew\'s blast deep in the hill: a dull boom muffled under 500 Hz, its rumble rolling on for two seconds (two low tones beating), and a few far chunks of rock knocking down.'],
    recipe: (k) => {
      const out = far({ ...k, out: gainTo(k.ctx, k.out, 0.43) }, { tone: 500, mix: 0.55, seconds: 1.4 });
      boom(k, { t: 0.05, freq: vary(k.rand, 90, 0.08), gain: 0.6, len: 0.6 }, out);
      const len = 2.6;
      const env = (s: number) => Math.max(0, Math.min(1, s / 0.4, (len - s) / 2));
      for (const [f, g] of [[40, 0.2], [42.5, 0.16]] as const) hum(k, { t: 0.1, seconds: len, type: 'triangle', freq: [f, f * 0.9], gain: (s) => g * env(s), tone: 220 }, out);
      rubble(k, { t: 0.3, seconds: 1.2, count: 5, gain: 0.08, lo: 300, hi: 800 }, out);
    },
  },
];
