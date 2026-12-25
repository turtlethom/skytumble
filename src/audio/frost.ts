// Frost Isle's sounds (*Sound* in DESIGN.md, *Frost Isle's set*): the ice and the belts, which every later world
// with ice or belts uses too, the block on snow, and the world around the board: reindeer on the ridge, the old
// mine's cable line, snow sliding off the ridge, the ice settling.

import { DROP_PARTS, dropIn, knock } from './shared';
import { METAL, bar, far, filtered, gainTo, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/**
 * Glass: a struck glass (a thick tumbler, a pane) rings at these ratios, wider apart than a bell's and with
 * no near-octave, which is what tells glass from the chimes and from stone.
 */
const GLASS = [1, 2.32, 4.25, 6.63];

/**
 * The ice's own pitch: the step's clink and the slide's shimmer share it, so a landing runs into its slide.
 * 1.5 kHz until 2026-12-19, when it sounded "a bit too much like glass and dishes": lowered, its top partial
 * dropped, and every ring now dips a little as it dies, the "pew" of a frozen lake, which glass never does.
 */
const ICE = 1150;

/** How far an ice ring's pitch sinks as it dies (lake ice's chirp: high frequencies travel faster through it). */
const ICE_DIP = 0.95;

/** One ice ring: glass's first three ratios, the upper ones faint, each sinking by ICE_DIP as it fades. */
function iceRing(k: Kit, o: { freq: number; t?: number; attack: number; decay: number; gain: number; gains: number[] }, to: AudioNode): void {
  o.gains.forEach((g, p) =>
    tone(k, { freq: o.freq * GLASS[p], glideTo: o.freq * GLASS[p] * ICE_DIP, glideTime: o.decay / (1 + p * 1.5), t: o.t, attack: o.attack, decay: o.decay / (1 + p * 1.5), gain: o.gain * g }, to),
  );
}

/**
 * Sliding on ice, glass: a soft shimmer of many small glass rings at the ice's pitch, each a few percent off
 * the others and fading in over 6 ms so none of them clicks, coming about 28 times a second and ringing 0.1 to
 * 0.2 s, now and then one at the next glass partial up. Glassy without a held tone. What it replaced, and why:
 * a held pure tone near 1.1 kHz (like a finger round a wine glass) was "sharp" and "annoying"; a smooth noise
 * roar (a curling stone) sounded like "somebody just sighing", since breath is filtered noise (the user,
 * 2026-12-18); and grains of noise are sand.
 */
function shimmer(k: Kit, o: { freq: number; seconds: number; gain: number; density?: number; t?: number }, to: AudioNode): void {
  const rate = o.density ?? 28;
  const t0 = o.t ?? 0;
  for (let t = 0.005; t < o.seconds - 0.2; t += (0.5 + k.rand()) / rate) {
    const high = k.rand() < 0.2;
    const f = o.freq * (high ? GLASS[1] : 1) * (1 + (k.rand() - 0.5) * 0.06);
    const decay = 0.1 + k.rand() * 0.1;
    const level = o.gain * (0.5 + k.rand() * 0.5) * (high ? 0.4 : 1);
    iceRing(k, { freq: f, t: t0 + t, attack: 0.006, decay, gain: level, gains: [1, 0.18] }, to);
  }
}

// ---- Ice and belts: every world's default ----------------------------------------------------------------

const ICE_GROUP = 'Mechanics (Frost Isle\'s, every world\'s default)';

/** The belt drive catching, its ka-chunk: a damped metal clunk with a short burst of low noise, then the pawl's small click. */
function ratchet(k: Kit, t: number, gain: number, to: AudioNode): void {
  bar(k, { freq: vary(k.rand, 180, 0.05), t, gain: 0.3 * gain, decay: 0.05, ratios: METAL, gains: [1, 0.3, 0.1] }, to);
  noise(k, { t, attack: 0.001, decay: 0.015, gain: 0.22 * gain, filter: 'lowpass', freq: 1500 }, to);
  bar(k, { freq: vary(k.rand, 1400, 0.05), t: t + 0.018, gain: 0.05 * gain, decay: 0.012, ratios: METAL, gains: [1, 0.2, 0.05] }, to);
  noise(k, { t: t + 0.018, attack: 0.0005, decay: 0.003, gain: 0.14 * gain, filter: 'bandpass', freq: 3000, q: 2 }, to);
}

/** The chain over the rollers: ticks that follow the belt's speed, `rate` a second at rest and at full speed. */
function chain(k: Kit, o: { from: number; seconds: number; rate: [number, number]; gain: number }, to: AudioNode): void {
  const out = filtered(k, 'lowpass', 4500, to);
  for (let t = o.from, n = 0; t < o.seconds - 0.02; n++) {
    const speed = Math.sin((Math.PI * t) / o.seconds);
    const g = (0.5 + 0.5 * speed) * o.gain;
    bar(k, { freq: vary(k.rand, n % 2 ? 1900 : 1700, 0.02), t, gain: 0.075 * g, decay: 0.01, ratios: METAL, gains: [1, 0.2, 0.05] }, out);
    noise(k, { t, attack: 0.0005, decay: 0.002, gain: 0.11 * g, filter: 'bandpass', freq: 2500, q: 3 }, out);
    t += 1 / (o.rate[0] + (o.rate[1] - o.rate[0]) * speed);
  }
}

export const ICE_SOUNDS: SoundDef[] = [
  {
    id: 'iceStep',
    name: 'Landing on ice',
    group: ICE_GROUP,
    seconds: 0.9,
    variants: 6,
    parts: [
      'Ice, struck: three sines at glass\'s first ratios (1 : 2.32 : 4.25) at the ice\'s pitch, about 1.15 kHz, the higher ones faint and dying first, and each sinking 5% as it dies: the "pew" of a frozen lake, which is what tells ice from glass.',
      'Under it a soft low thoom of thick ice taking the weight (a sine falling 230 to 190 Hz), where a second, smaller clink used to be: that double clink was a dish being set down. Changed 2026-12-19 ("a bit too much like glass and dishes"): the pitch down from 1.5 kHz, the top partial (6.63) dropped, the dip and the thoom added, the room darker.',
      'Under it the block\'s weight: the shared knock\'s low body and a little of its wood, with no contact noise (ice is smooth). The slide\'s shimmer rings at the same pitch, so a landing runs on into its slide.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.6, mix: 0.22, tone: 4000 });
      const f = vary(k.rand, ICE, 0.03);
      iceRing(k, { freq: f, attack: 0.001, decay: 0.45, gain: 0.115, gains: [1, 0.35, 0.1] }, r);
      tone(k, { freq: vary(k.rand, 230, 0.05), glideTo: 190, t: 0.01, attack: 0.008, decay: 0.3, gain: 0.12 }, r);
      knock(k, { body: 120, wood: 320, click: 1500, weight: 0.9, woodGain: 0.12, clickGain: 0 }, r);
    },
  },
  {
    id: 'iceSlide',
    name: 'Sliding on ice',
    group: ICE_GROUP,
    seconds: 2.2,
    variants: 4,
    parts: [
      'An ice shimmer: small rings (glass\'s first two ratios, the upper faint) at the ice\'s pitch, about 1.15 kHz, about 28 a second at uneven times, each a few percent off the others, ringing 0.1 to 0.2 s and sinking 5% as it dies, so they overlap into a glittering wash. One in five rings at the next note up. Lowered and given the dip 2026-12-19, as the step was.',
      'Each ring fades in over 6 ms instead of being struck, so none of them clicks: glassy without a held tone and without any noise.',
      'The game holds it for the slide and fades it out as the block stops. Tried and dropped (2026-12-18): a held glass tone ("sharp", "annoying"), and a smooth low noise roar ("like somebody just sighing").',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.7, mix: 0.28, tone: 4500 });
      shimmer(k, { freq: vary(k.rand, ICE, 0.03), seconds: 2.1, gain: 0.09 }, r);
    },
  },
  {
    id: 'beltTurn',
    name: 'Belts turning round, at a switch press or as their crystal lights or goes dark',
    group: ICE_GROUP,
    seconds: 0.55,
    variants: 4,
    parts: [
      'The belt\'s own machine, reversing (the user, 2026-12-25: "more mechanical, in line with how the belts sound when the block goes on it"): the drive lets go with the push\'s ka-chunk.',
      'The chain runs hard over the rollers for a sixth of a second, up to 75 ticks a second, over the push\'s motor (two sawtooths an octave apart), which dips as it stops and climbs as it catches the other way.',
      'A second, heavier ka-chunk as the drive catches, with a low thump (120 falling to 75 Hz) for its weight.',
    ],
    recipe: (k) => {
      const r = room({ ...k, out: gainTo(k.ctx, k.out, 1.55) }, { seconds: 0.25, mix: 0.14, tone: 3000 });
      // As long as the turn on screen (BELT_TURN_MS in world.ts).
      const T = 0.17;
      ratchet(k, 0, 0.8, r);
      chain(k, { from: 0.03, seconds: T, rate: [40, 75], gain: 1.3 }, r);
      const motor = filtered(k, 'lowpass', 900, r);
      const f = vary(k.rand, 95, 0.03);
      for (const m of [1, 2.01]) {
        tone(k, { type: 'sawtooth', freq: f * m * 1.3, glideTo: f * m * 0.75, glideTime: T / 2, attack: 0.01, decay: T / 2 + 0.02, gain: 0.13 / m }, motor);
        tone(k, { type: 'sawtooth', freq: f * m * 0.75, glideTo: f * m * 1.5, glideTime: T / 2, t: T / 2, attack: 0.02, decay: T / 2 + 0.05, gain: 0.13 / m }, motor);
      }
      ratchet(k, T, 1.3, r);
      tone(k, { freq: 120, glideTo: 75, t: T, decay: 0.09, gain: 0.32 }, r);
    },
  },
  {
    id: 'beltPush',
    name: 'Pushed by a belt',
    group: ICE_GROUP,
    seconds: 0.6,
    variants: 4,
    parts: [
      'The drive catching: a ratchet\'s ka-chunk, a damped metal clunk at 180 Hz with a short burst of low noise, and 18 ms later the pawl\'s small click (a tiny metal ring at 1.4 kHz and a crisp tick of noise).',
      'The chain running over the rollers: small, damped metal ticks (a metal bar around 1.7 and 1.9 kHz, alternating link and roller, dying in 10 ms, each with a 2 ms tick of noise), coming faster as the belt speeds up, up to 50 a second at mid-push, and slower as it stops. Regular, so they read as a machine\'s parts; random ticks would be sand. Added 2026-12-19: the smooth motor alone "definitely" didn\'t sound "mechanical enough".',
      'The motor underneath, as before but quieter: two sawtooths an octave apart (about 95 and 190 Hz) gliding up a fifth and back over the push, a faint whine above them, under a 900 Hz lowpass. Then a small clack as the drive lets go.',
    ],
    recipe: (k) => {
      const c = k.ctx;
      // Levelled with the old smooth motor (about -24 dB on the sheet).
      const r = room({ ...k, out: gainTo(c, k.out, 1.45) }, { seconds: 0.25, mix: 0.14, tone: 3000 });
      const T = 0.3;
      ratchet(k, 0, 1, r);
      chain(k, { from: 0.035, seconds: T, rate: [16, 50], gain: 1 }, r);
      // The motor underneath.
      const run = c.createGain();
      run.gain.setValueAtTime(0, 0.01);
      run.gain.linearRampToValueAtTime(0.7, 0.06);
      run.gain.setValueAtTime(0.7, T - 0.09);
      run.gain.linearRampToValueAtTime(0, T);
      run.connect(filtered(k, 'lowpass', 900, r));
      const base = vary(k.rand, 95, 0.04);
      for (const [mult, type, level] of [[1, 'sawtooth', 0.11], [2, 'sawtooth', 0.055], [4, 'triangle', 0.035]] as const) {
        const osc = c.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(base * mult, 0.01);
        osc.frequency.linearRampToValueAtTime(base * mult * 1.47, T * 0.45);
        osc.frequency.linearRampToValueAtTime(base * mult * 1.1, T);
        osc.connect(gainTo(c, run, level));
        osc.start(0.01);
        osc.stop(T + 0.02);
      }
      // The drive letting go.
      bar(k, { freq: vary(k.rand, 230, 0.05), t: T, gain: 0.09, decay: 0.03, ratios: METAL, gains: [1, 0.3, 0.1] }, r);
    },
  },
];

// ---- The block on snow ------------------------------------------------------------------------------------

export const FROST_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on snow)',
    group: 'Frost Isle: the block',
    seconds: 0.4,
    variants: 6,
    parts: [
      'Snow muffles: the shared knock with its click taken out and its wood quieter, through a lowpass at 1.8 kHz, so it lands soft and round.',
      'With it a soft *whump* of packed snow: a short burst of noise kept under 400 Hz, felt more than heard. No crunch: high, gritty grains are sand (the user, 2026-12-18), and they grate when heard on every move.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.12, tone: 2200 });
      knock(k, { body: 115, wood: 290, click: 1100, weight: 1.05, woodGain: 0.2, clickGain: 0 }, filtered(k, 'lowpass', 1800, r));
      noise(k, { attack: 0.004, decay: 0.06, gain: 0.35, filter: 'lowpass', freq: 400 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on snow)',
    group: 'Frost Isle: the block',
    seconds: 0.8,
    variants: 3,
    parts: [...DROP_PARTS, 'On snow: the standing landing\'s knock, muffled, with its whump of snow pressed down, the first one deepest.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.12, tone: 2400 });
      const snow = filtered(k, 'lowpass', 2000, r);
      dropIn(k, r, (t, w) => {
        knock(k, { body: 150, wood: 400 * (1 + (1 - w) * 0.08), click: 1400, weight: 0.9 * w, t, woodGain: 0.22 * w, clickGain: 0 }, snow);
        noise(k, { t, attack: 0.003, decay: 0.05 + 0.03 * w, gain: 0.32 * w, filter: 'lowpass', freq: 450 }, r);
      });
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on snow)',
    group: 'Frost Isle: the block',
    seconds: 0.4,
    variants: 6,
    parts: ['Smaller and higher, as in the shared set, with a smaller whump: only one end presses into the snow.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.12, tone: 2400 });
      knock(k, { body: 160, wood: 420, click: 1400, weight: 0.75, woodGain: 0.18, clickGain: 0 }, filtered(k, 'lowpass', 2000, r));
      noise(k, { attack: 0.003, decay: 0.045, gain: 0.25, filter: 'lowpass', freq: 450 }, r);
    },
  },
];

// ---- The world around the board ---------------------------------------------------------------------------

/**
 * Frost Isle's bed: frost sparkling, all the time. Soft glass twinkles at uneven times, like the glints on
 * screen, made as the ice slide is (rings that fade in, so none clicks), but sparse and far.
 */
/** A reindeer walking along the ridge from `at`: soft hoof thumps in uneven pairs, fading in and out as it passes. Times wrap at `loop`. */
function hooves(k: Kit, out: AudioNode, at: number, loop: number, level: number): void {
  const steps = 7 + Math.floor(k.rand() * 4);
  let t = at;
  for (let i = 0; i < steps; i++) {
    const g = level * (0.6 + 0.4 * k.rand()) * Math.sin(((i + 0.5) / steps) * Math.PI);
    const w = t % loop;
    tone(k, { freq: vary(k.rand, 75, 0.1), glideTo: 55, t: w, attack: 0.008, decay: 0.08, gain: 0.7 * g }, out);
    noise(k, { t: w, attack: 0.005, decay: 0.05, gain: 0.5 * g, filter: 'lowpass', freq: 250 }, out);
    bar(k, { freq: vary(k.rand, 300, 0.08), t: w, gain: 0.11 * g, decay: 0.04, ratios: [1, 2.57, 4.9], gains: [1, 0.3, 0.1] }, filtered(k, 'lowpass', 700, out));
    t += i % 2 ? 0.22 + k.rand() * 0.08 : 0.1 + k.rand() * 0.04;
  }
}

/**
 * Frost Isle's bed: frost sparkling and the herd far off. A few soft glass glints drifting past, made as the
 * ice slide is (rings that fade in, so none clicks), and reindeer walking somewhere on the ridge, very faint.
 */
export const FROST_BED: SoundDef = {
  id: 'sparkle',
  name: 'Frost sparkling, the herd far off (the bed)',
  group: 'Frost Isle: world sounds',
  seconds: 22,
  loop: 20,
  parts: [
    'Glints: small glass rings (glass\'s ratios, the upper ones faint) between about 2 and 3.5 kHz, each fading in over 10 ms and ringing half a second or so. Their pitches are glass partials of three base notes, not a scale, so they twinkle without becoming a tune or a wind chime.',
    'Once or twice a loop a few glints drift past: one every 0.5 to 1 s for 3 to 4 s, swelling as they come and fading as they go, pitched up to 2.5% higher coming and lower going (a Doppler shift, the user\'s ask, 2026-12-18), brightest at their nearest. Between, a lone glint every 5 to 8 s. Twice thinned out at the user\'s word ("still way too frequent", 2026-12-18): the first version was two glints a second all the time.',
    'The herd: reindeer walking on the ridge three times a loop, soft hoof thumps in snow (a 75 Hz thump, noise under 250 Hz, a dull knock) in uneven pairs, fading in and out as each passes; very faint and dark, a fifth as loud as the walk was as a world sound of its own (the user: "very feint, but more frequent, because the reindeer are in the background").',
    'Far and mostly echo; it loops every 20 s with no seam: the one you\'d know Frost Isle by with your eyes shut (the user\'s pick, 2026-12-18).',
  ],
  recipe: (k) => {
    const loop = 20;
    const out = far(k, { tone: 9000, mix: 0.65, seconds: 1.8 });
    const bases = [880, 1040, 1230].map((f) => vary(k.rand, f, 0.02));
    // A time past the loop's end wraps to its start, so a drift crosses the seam whole.
    const ring = (t: number, f: number, g: number, bright = 1) =>
      [1, 0.2 * bright, 0.05 * bright].forEach((p, i) =>
        tone(k, { freq: Math.min(f, 3600) * GLASS[i], t: t % loop, attack: 0.01, decay: (0.45 + k.rand() * 0.3) / (1 + i * 1.5), gain: g * p }, out),
      );
    const note = () => bases[Math.floor(k.rand() * bases.length)] * GLASS[1 + Math.floor(k.rand() * 2)];
    const drifts = 1 + Math.floor(k.rand() * 2);
    let at = k.rand() * 2;
    for (let d = 0; d < drifts; d++) {
      const span = 3 + k.rand();
      for (let u = k.rand() * 0.3; u < span; u += 0.5 + k.rand() * 0.5) {
        const x = u / span;
        const near = Math.sin(x * Math.PI);
        ring(at + u, note() * (1 + 0.025 * Math.cos(x * Math.PI)), 0.012 + k.rand() * 0.01 + 0.033 * near, 0.5 + near);
      }
      const gap = loop / drifts - span;
      for (let u = span + 2 + k.rand() * 2; u < span + gap - 2; u += 5 + k.rand() * 3) ring(at + u, note(), 0.018 + k.rand() * 0.01, 0.6);
      at += span + gap * (0.85 + k.rand() * 0.3);
    }
    const herd = far(k, { tone: 900, mix: 0.6, seconds: 1.4 });
    for (let w = 0, t = 1 + k.rand() * 3; w < 3; w++, t += 5 + k.rand() * 2.5) hooves(k, herd, t, loop, 0.2 * (0.7 + 0.3 * k.rand()));
  },
};

export const FROST_AMBIENCE: SoundDef[] = [
  {
    id: 'reindeer',
    name: 'A reindeer on the ridge',
    group: 'Frost Isle: world sounds',
    seconds: 2.0,
    variants: 4,
    weight: 3,
    parts: [
      'Reindeer grunt: short, low, throaty calls. Each grunt here is a sawtooth around 85 Hz (a voice\'s buzz) falling a little, through two band filters at 450 and 1100 Hz (the shape of the throat, which is what turns a buzz into a voice). Two or three grunts, unevenly spaced.',
      'Sometimes a snort after: a short puff of breath through the nose, a burst of noise near 1.4 kHz.',
      'Far: muffled and mostly echo, from up on the ridge.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 2200, mix: 0.5 });
      const grunts = 2 + Math.floor(k.rand() * 2);
      let t = 0.05;
      for (let i = 0; i < grunts; i++) {
        const len = 0.14 + k.rand() * 0.1;
        const f = vary(k.rand, 85, 0.12);
        const throat = gainTo(k.ctx, out, 1);
        const voice = k.ctx.createGain();
        voice.connect(filtered(k, 'bandpass', vary(k.rand, 450, 0.1), throat, { q: 3 }));
        voice.connect(filtered(k, 'bandpass', vary(k.rand, 1100, 0.1), gainTo(k.ctx, throat, 0.5), { q: 4 }));
        tone(k, { freq: f, glideTo: f * 0.85, t, type: 'sawtooth', attack: 0.03, decay: len, gain: 0.8 }, voice);
        t += len + 0.12 + k.rand() * 0.2;
      }
      if (k.rand() < 0.6) noise(k, { t: t + 0.05, attack: 0.02, decay: 0.15, gain: 0.12, filter: 'bandpass', freq: 1400, q: 1.5 }, out);
    },
  },
  {
    id: 'cable',
    name: 'The old cable line creaking',
    group: 'Frost Isle: world sounds',
    seconds: 3.0,
    variants: 3,
    weight: 2,
    parts: [
      'The slack cable shifting on a tower\'s wheel: metal sticking and slipping, a low buzz of pulses (a sawtooth starting at 30 Hz and slowing to 18 Hz) through two narrow metal resonances at 820 and 1900 Hz. The slowing pulses are the groan.',
      'Then the cable rings once as it settles: a long, soft metal note at 310 Hz at metal\'s clashing ratios, dying over a second.',
      'Far: muffled and mostly echo, out behind the ridge.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 3000, mix: 0.5, seconds: 1.6 });
      const len = 0.6 + k.rand() * 0.4;
      const metal = gainTo(k.ctx, out, 1);
      const src = k.ctx.createGain();
      src.connect(filtered(k, 'bandpass', vary(k.rand, 820, 0.08), gainTo(k.ctx, metal, 2.2), { q: 14 }));
      src.connect(filtered(k, 'bandpass', vary(k.rand, 1900, 0.08), gainTo(k.ctx, metal, 1.3), { q: 14 }));
      tone(k, { freq: 30, glideTo: 18, glideTime: len, t: 0.05, type: 'sawtooth', attack: 0.15, decay: len, gain: 0.7 }, src);
      bar(k, { freq: vary(k.rand, 310, 0.05), t: 0.1 + len, gain: 0.1, decay: 1.1, ratios: METAL, gains: [1, 0.4, 0.2] }, out);
    },
  },
  {
    id: 'snowfall',
    name: 'Snow sliding off the ridge',
    group: 'Frost Isle: world sounds',
    seconds: 2.4,
    variants: 3,
    weight: 2,
    parts: [
      'A soft whumpf: low noise (a lowpass sweeping from 300 Hz up to 700 Hz and back) swelling over half a second and sliding away over a second, the hiss of snow pouring.',
      'A dull thump as it lands below (a 55 Hz sine). Noise is right here: snow is soft and loose.',
      'Very far: heavily muffled, mostly echo, well under the board\'s sounds.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 1200, mix: 0.6, seconds: 1.6 });
      noise(k, { t: 0.05, attack: 0.5, decay: 1.0, gain: 0.5, filter: 'lowpass', freq: 300, sweepTo: 700 }, out);
      tone(k, { freq: 55, glideTo: 45, t: 0.9 + k.rand() * 0.3, attack: 0.03, decay: 0.3, gain: 0.5 }, out);
    },
  },
  {
    id: 'iceSettle',
    name: 'The ice settling',
    group: 'Frost Isle: world sounds',
    seconds: 2.4,
    variants: 4,
    weight: 1,
    parts: [
      'Cold ice tightening: three or four tiny clicks (short bars at glass\'s ratios, high, 4 to 6 kHz), close together, as a hairline crack runs.',
      'Then one soft glassy ring, low for glass (around 1.3 kHz), dying slowly in a long echo: the ice sheet itself sounding.',
      'Far and faint: it should be noticed only when the board is quiet.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 7000, mix: 0.6, seconds: 1.8 });
      let t = 0.05;
      const clicks = 3 + Math.floor(k.rand() * 2);
      for (let i = 0; i < clicks; i++) {
        bar(k, { freq: 4000 + k.rand() * 2000, t, gain: 0.03 + k.rand() * 0.03, decay: 0.03, ratios: GLASS, gains: [1, 0.4, 0.2, 0.1] }, out);
        t += 0.03 + k.rand() * 0.06;
      }
      bar(k, { freq: vary(k.rand, 1300, 0.1), t: t + 0.05, gain: 0.06, decay: 1.2, ratios: GLASS, gains: [1, 0.35, 0.15, 0.05] }, out);
    },
  },
];
