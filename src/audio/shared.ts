// The shared set (*Sound* in DESIGN.md): what every world, the Tutorial and the Labs hear. A world can give the
// block its own rolls, bumps and landings (glade.ts); a world without them uses these. Soft and toylike: a
// wooden block on a wooden table, chimes for good news.

import { BELL, MARIMBA, STONE, WOOD, bar, filtered, gainTo, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** The block coming down on the table: a low body, a wooden knock, and the click of contact (a world can soften the last two). */
export function knock(k: Kit, o: { body: number; wood: number; click: number; weight: number; t?: number; woodGain?: number; clickGain?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.7, t, decay: 0.07 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.wood, 0.04), t, gain: o.woodGain ?? 0.32, decay: 0.09, ratios: WOOD }, to);
  noise(k, { t, decay: 0.018, gain: o.clickGain ?? 0.22, filter: 'bandpass', freq: vary(k.rand, o.click, 0.1), q: 1.4 }, to);
}

/**
 * The block's landings as it drops into a level and bounces to rest, in time with the bounce on screen (world.ts's
 * intro: it falls for 190 ms after the first hit, bounces a quarter as high, then a sixteenth, then settles): the
 * clip starts at the first hit. Each bounce comes down slower, so it lands softer.
 */
export const DROP_BOUNCES: { t: number; weight: number }[] = [
  { t: 0, weight: 1 },
  { t: 0.19, weight: 0.42 },
  { t: 0.285, weight: 0.2 },
  { t: 0.333, weight: 0.08 },
];

/** A drop-in from `land`, one landing at a weight: the bounces, and a low thud under the first (it fell from high up). */
export function dropIn(k: Kit, to: AudioNode, land: (t: number, weight: number) => void): void {
  for (const b of DROP_BOUNCES) land(b.t, b.weight);
  tone(k, { freq: vary(k.rand, 80, 0.04), glideTo: 52, decay: 0.16, gain: 0.28 }, to);
  noise(k, { attack: 0.002, decay: 0.05, gain: 0.22, filter: 'lowpass', freq: 500 }, to);
}

export const DROP_PARTS = [
  'The block dropping into the level from above and bouncing to rest, as it does on screen: its standing landing, heavier, then three bounces 190, 95 and 48 ms apart, each softer (a ball\'s bounces come closer as they shrink), in time with the bounce the clip starts on.',
  'Under the first landing a low thud (a sine falling 80 to 52 Hz, with a puff of low noise): it fell from high up. Added 2026-12-19 ("a drop in sound for the block for as soon as the stage starts").',
];

/** How long the block takes to stand up in a hole before it drops (world.ts's hole fall times itself by this). */
export const HOLE_TIP_S = 0.3;

export const SHARED: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying',
    group: 'The block',
    seconds: 0.4,
    variants: 6,
    parts: [
      'Body: a low sine (about 120 Hz) that drops a little as it dies, in under a tenth of a second. You feel it more than hear it; laptop speakers barely play it.',
      'Knock: a struck wooden bar, three sines at uneven ratios (1 : 2.57 : 4.9) around 330 Hz. The uneven ratios make it read as wood, not a note. This is what carries on small speakers.',
      'Click: a burst of noise 18 ms long through a band filter near 1.8 kHz: the moment of contact.',
      'Room: a faint short echo, so it sounds like it happened on a table and not inside the speaker.',
      'Six versions, each a few percent different in pitch, so a hundred rolls never sound like one sound repeated.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      knock(k, { body: 120, wood: 330, click: 1800, weight: 1 }, r);
    },
  },
  {
    id: 'stand',
    name: 'Roll, landing standing',
    group: 'The block',
    seconds: 0.4,
    variants: 6,
    parts: [
      'The same three layers as the lying roll, smaller and higher (knock near 470 Hz, body near 165 Hz, click near 2.6 kHz): the block lands on its small end, so it sounds tighter.',
      'The two rolls alternate as you walk, which gives walking a gentle two-step rhythm, the way footsteps do.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      knock(k, { body: 165, wood: 470, click: 2600, weight: 0.7 }, r);
    },
  },
  {
    id: 'arrive',
    name: 'Dropping into a level',
    group: 'The block',
    seconds: 0.8,
    variants: 3,
    parts: DROP_PARTS,
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.2, tone: 2500 });
      dropIn(k, r, (t, w) => knock(k, { body: 150, wood: 440 * (1 + (1 - w) * 0.08), click: 2400, weight: 0.9 * w, t, woodGain: 0.34 * w, clickGain: 0.22 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump',
    group: 'The block',
    seconds: 0.5,
    variants: 3,
    parts: [
      'Two knocks: a light tap as the block tips against what stops it, then a duller thud 120 ms later as it falls back.',
      'The second knock is lower and goes through a lowpass filter (the high part cut away), which is how "muffled" and "no" sound to the ear.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      bar(k, { freq: vary(k.rand, 520, 0.03), gain: 0.26, decay: 0.06, ratios: WOOD }, r);
      noise(k, { decay: 0.012, gain: 0.16, filter: 'bandpass', freq: 2600, q: 1.5 }, r);
      const t = 0.12;
      tone(k, { freq: vary(k.rand, 105, 0.03), glideTo: 70, t, decay: 0.12, gain: 0.55 }, r);
      bar(k, { freq: vary(k.rand, 240, 0.03), t, gain: 0.3, decay: 0.08, ratios: WOOD }, r);
      noise(k, { t, decay: 0.04, gain: 0.18, filter: 'lowpass', freq: 600 }, r);
    },
  },
  {
    id: 'tipIn',
    name: 'Tipping into a hole',
    group: 'The block',
    seconds: 0.9,
    variants: 3,
    parts: [
      'Half over a hole, the block stands up in it before it drops (`HOLE_TIP_S`, 0.3 s, which world.ts times its hole fall by); this plays over that, and the fall waits until it slips in. In time with the picture: its loose end dips in, and halfway its far side catches on the hole\'s far rim, a light wooden knock.',
      'Then it levers itself upright against the rim: a low strain, a soft sine rising 95 to 140 Hz under smooth low noise (lowpassed near 300 Hz, opening a little), swelling and easing off. Smooth, not gritty: no scrape of grains.',
      'As the stand-up ends it comes to rest standing on the rim, a smaller, higher knock, like the standing landing, softer. Added 2026-12-19 ("add a sound effect that plays when its transitioning, then the fall animation").',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      // The rim catches it halfway through the stand-up (its sine ease passes 45° at the middle).
      const [catchAt, upAt, lever] = [HOLE_TIP_S * 0.48, HOLE_TIP_S * 0.98, HOLE_TIP_S * 0.46];
      knock(k, { body: 130, wood: 380, click: 2000, weight: 0.55, t: catchAt, woodGain: 0.26, clickGain: 0.12 }, r);
      tone(k, { freq: vary(k.rand, 95, 0.04), glideTo: 140, glideTime: lever, t: catchAt + 0.02, attack: lever * 0.3, decay: lever * 0.75, gain: 0.16 }, r);
      noise(k, { t: catchAt + 0.02, attack: lever * 0.38, decay: lever * 0.7, gain: 0.1, filter: 'lowpass', freq: 300, sweepTo: 460 }, r);
      knock(k, { body: 175, wood: 480, click: 2600, weight: 0.4, t: upAt, woodGain: 0.22, clickGain: 0.1 }, r);
    },
  },
  {
    id: 'fall',
    name: 'Fall',
    group: 'The block',
    seconds: 1.6,
    parts: [
      'A Doppler fall: a sound moving away from you drops in pitch, because each wave leaves from a little farther off than the last, so they arrive stretched out. The faster it goes, the lower it sounds, and a falling block keeps speeding up, so the pitch starts high (900 Hz) and sinks ever faster, to about 300 Hz.',
      'The source is a soft tone (a sine and a quiet triangle) and a band of air noise whose band follows the same pitch, so it sounds like something rushing past rather than a whistle. No wobble: vibrato is what made the first version a cartoon.',
      'Distance does three things at once: the direct sound gets quieter (it falls off with distance squared), duller (a lowpass closing from 6 kHz to 700 Hz, as air soaks up the highs first), and the echo stays while the direct sound fades, so by the end you hear mostly the room. That last one is what makes it sound far away rather than just quiet.',
    ],
    recipe: (k) => {
      const c = k.ctx;
      const T = 1.25;
      const N = 64;
      // Pitch: f0 / (1 + speed-ish), the speed growing as the block accelerates.
      const pitch = Float32Array.from({ length: N }, (_, i) => 900 / (1 + 2 * Math.pow(i / (N - 1), 1.3)));
      // The direct sound fades with distance (and to nothing at the end); the echo is fed at a steady level.
      const near = Float32Array.from({ length: N }, (_, i) => {
        const s = i / (N - 1);
        return (Math.min(1, s / 0.04) / (1 + 8 * s * s)) * (1 - s);
      });
      const r = room(k, { seconds: 1.1, mix: 0.5, tone: 1800 });
      const dull = filtered(k, 'lowpass', 6000, r, { sweepTo: 700, sweepTime: T });
      const dry = c.createGain();
      dry.gain.setValueCurveAtTime(near, 0, T);
      dry.connect(dull);
      // The room gets the source at a level that only fades late, so it outlasts the direct sound.
      const wet = c.createGain();
      wet.gain.setValueCurveAtTime(Float32Array.from({ length: N }, (_, i) => 0.35 * (1 - i / (N - 1))), 0, T);
      const sink = c.createGain();
      sink.connect(dry);
      sink.connect(wet).connect(r);
      for (const [type, gain] of [['sine', 0.095], ['triangle', 0.03]] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.setValueCurveAtTime(pitch, 0, T);
        o.connect(gainTo(c, sink, gain));
        o.start(0);
        o.stop(T + 0.02);
      }
      // Air: a band of noise riding two octaves above the tone.
      const src = c.createBufferSource();
      const len = Math.floor(c.sampleRate * T);
      src.buffer = c.createBuffer(1, len, c.sampleRate);
      const d = src.buffer.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = k.rand() * 2 - 1;
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 1.2;
      band.frequency.setValueCurveAtTime(pitch.map((f) => f * 4), 0, T);
      src.connect(band).connect(gainTo(c, sink, 0.18));
      src.start(0);
    },
  },
  {
    id: 'sink',
    name: 'Sliding into the goal',
    group: 'Wins',
    seconds: 0.75,
    parts: [
      'Stone sliding down against stone, with no noise in it at all (the first try, air through a rising filter, sounded sandy, "like sliding into fabric"): stone catches and lets go as it slides, so the slide is a run of tiny stone knocks (a bar at stone\'s ratios, 35 ms each), slow at first and quicker as the block sinks faster, climbing from 420 Hz to 720 Hz.',
      'Under them, the deep hum of a heavy stone moving (a sine gliding from 55 Hz to 80 Hz). It stops as the block seats at 0.65 s, where the goal\'s chord comes in.',
    ],
    recipe: (k) => {
      const T = 0.65;
      const r = room(k, { seconds: 0.3, mix: 0.18, tone: 2600 });
      // Stick-slip: the gaps shrink as the block speeds up (its sink eases in).
      for (let t = 0.02, i = 0; t < T - 0.02; i++) {
        const s = t / T;
        bar(k, { freq: vary(k.rand, 420 + 300 * s * s, 0.04), t, gain: (0.2 + 0.25 * s) * (0.7 + 0.3 * k.rand()), decay: 0.035, ratios: STONE, gains: [1, 0.35, 0.12] }, r);
        t += vary(k.rand, 0.07 - 0.05 * s, 0.25);
      }
      tone(k, { freq: 55, glideTo: 80, attack: 0.15, decay: T, gain: 0.3 }, r);
    },
  },
  {
    id: 'win',
    name: 'Goal reached',
    group: 'Wins',
    seconds: 2.6,
    parts: [
      'Three struck bells rising an open fifth and an octave (C, G, high C), slower than a jingle: 140 ms apart.',
      'They are bells with their bright overtones turned down (each bar\'s higher modes quiet), then a lowpass at 3.2 kHz: warm and round instead of glittering. Bright, high, fast chimes are what make a sound cartoony.',
      'No third (the E of a major chord): a fifth on its own sounds open and calm rather than cheerful.',
      'Under it, a low wooden marimba C for body, and a long room so it rings out.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 1.4, mix: 0.32, tone: 3000 });
      const warm = filtered(k, 'lowpass', 3200, r);
      [261.63, 392, 523.25].forEach((f, i) => bar(k, { freq: f, t: i * 0.14, gain: 0.22 - i * 0.03, decay: 1.6, ratios: BELL, gains: [1, 0.18, 0.05, 0.015] }, warm));
      bar(k, { freq: 130.81, gain: 0.32, decay: 1.2, ratios: MARIMBA, gains: [1, 0.12, 0.02] }, warm);
    },
  },
  ...[1, 2, 3].map(
    (n): SoundDef => ({
      id: `star${n}`,
      name: `Star ${n}`,
      group: 'Wins',
      seconds: 1.6,
      parts:
        n === 1
          ? [
              'A warm bell, its bright overtones turned down, with a slow shimmer: a second copy 1.5 Hz off, so the two drift in and out of step and the note swells gently, like a real bell.',
              'They play while the block sinks into the goal, before the goal chord. Each star a clear leap higher (G, D, high G: a fifth, then a fourth), wide enough apart that you can count them by ear.',
            ]
          : n === 2
            ? ['The same bell a fifth higher (D), a little brighter.']
            : ['The top G, an octave over the first star, with that first G sounding softly under it, and a longer ring: three stars should feel like arriving, not just the next step.'],
      recipe: (k: Kit) => {
        const r = room(k, { seconds: 1.0, mix: 0.3, tone: 3000 });
        const warm = filtered(k, 'lowpass', [3200, 3800, 4200][n - 1], r);
        const f = [392, 587.33, 783.99][n - 1];
        const decay = [1.0, 1.1, 1.5][n - 1];
        const gain = [0.12, 0.11, 0.11][n - 1];
        bar(k, { freq: f, gain, decay, ratios: BELL, gains: [1, 0.2, 0.06, 0.02] }, warm);
        bar(k, { freq: f + 1.5, gain: gain * 0.6, decay, ratios: BELL, gains: [1, 0.2, 0.06, 0.02] }, warm);
        if (n === 3) bar(k, { freq: 392, gain: 0.07, decay: 1.5, ratios: BELL, gains: [1, 0.15, 0.04, 0.01] }, warm);
      },
    }),
  ),
  {
    id: 'perfect',
    name: 'Perfect (all three stars)',
    group: 'Wins',
    seconds: 2.4,
    parts: [
      'The one place the set allows a full major chord: the star bells struck together as G, B, D and high G, strummed 40 ms apart. The third (B), left out everywhere else so nothing sounds too cheerful, is what makes this one say "wow, perfect".',
      'A soft high G bell blooms a quarter second later, and a breath of rising air (noise sweeping up from 2 to 6 kHz) lifts it, in time with the stars swelling on the panel.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 1.4, mix: 0.35, tone: 3500 });
      const warm = filtered(k, 'lowpass', 4500, r);
      [392, 493.88, 587.33, 783.99].forEach((f, i) => bar(k, { freq: f, t: i * 0.04, gain: 0.13, decay: 1.6, ratios: BELL, gains: [1, 0.2, 0.06, 0.02] }, warm));
      bar(k, { freq: 1567.98, t: 0.25, gain: 0.05, decay: 1.4, ratios: BELL, gains: [1, 0.15, 0.04, 0.01] }, warm);
      noise(k, { t: 0.05, attack: 0.35, decay: 0.4, gain: 0.05, filter: 'bandpass', freq: 2000, sweepTo: 6000, q: 1.2 }, r);
    },
  },
  {
    id: 'unlock',
    name: 'World opened',
    group: 'Wins',
    seconds: 3.0,
    parts: [
      'A low open chord (C, G, C) of plain sines that swells in over 300 ms instead of being struck, and fades over two seconds.',
      'It goes through a lowpass that opens from 400 Hz to 2.5 kHz as it swells: the sound itself opens up, which is the moment it marks.',
      'One soft bell on top as it peaks. No sparkles: a scatter of high pings is the cartoon version.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 1.5, mix: 0.35, tone: 3000 });
      const open = filtered(k, 'lowpass', 400, r, { sweepTo: 2500, sweepTime: 0.9 });
      [130.81, 196, 261.63].forEach((f) => tone(k, { freq: f, type: 'triangle', attack: 0.3, decay: 2.3, gain: 0.2 }, open));
      bar(k, { freq: 523.25, t: 0.3, gain: 0.12, decay: 1.6, ratios: BELL, gains: [1, 0.18, 0.05, 0.015] }, open);
    },
  },
  {
    id: 'undo',
    name: 'Undo',
    group: 'Actions',
    seconds: 0.4,
    parts: [
      'A quick swish that rises: noise through a band filter that sweeps up from 600 Hz to 2.4 kHz, getting louder as it goes, like a roll played backwards.',
      'It ends on a small wooden knock: the block set back down.',
    ],
    recipe: (k) => {
      noise(k, { attack: 0.11, decay: 0.03, gain: 0.24, filter: 'bandpass', freq: 600, sweepTo: 2400, q: 2 });
      bar(k, { freq: 420, t: 0.12, gain: 0.22, decay: 0.06, ratios: WOOD });
    },
  },
  {
    id: 'restart',
    name: 'Restart',
    group: 'Actions',
    seconds: 0.7,
    parts: [
      'A longer, deeper version of the undo: a rising rush of air (band filter sweeping 300 Hz to 1.5 kHz over a quarter second), like the whole board drawn back.',
      'It lands on the lying-roll knock: the block back at the start. No falling melody, which read as a cartoon "wah-wah".',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.3, mix: 0.2, tone: 2500 });
      noise(k, { attack: 0.24, decay: 0.04, gain: 0.14, filter: 'bandpass', freq: 300, sweepTo: 1500, q: 1.2 }, r);
      knock(k, { body: 120, wood: 330, click: 1800, weight: 1, t: 0.26 }, gainTo(k.ctx, r, 0.5));
    },
  },
  ...(['turnLeft', 'turnRight'] as const).map((id): SoundDef => ({
    id,
    name: id === 'turnLeft' ? 'Turning the view left (Q)' : 'Turning the view right (E)',
    group: 'The view',
    seconds: 0.5,
    variants: 3,
    parts: [
      'The view swinging round: a soft swish of air (noise through a wide band filter, smooth and below 1.2 kHz, so it is neither grit nor a sigh) that swells in 40 ms and dies as the camera eases to its stop, about a third of a second. Turning right it sweeps up, 380 to 1100 Hz; turning left down, 1100 to 380, so the two directions sound like each other mirrored.',
      'A small wooden tick 170 ms in, as the view clicks into its quarter turn like a dial\'s notch, a little higher turning right. Quiet: you can turn many times in a row. Added 2026-12-19 ("when we use q and e to rotate the screen, i definitely want some sort of sound for those").',
    ],
    recipe: (k) => {
      const right = id === 'turnRight';
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2200 });
      const [from, to] = right ? [380, 1100] : [1100, 380];
      noise(k, { attack: 0.04, decay: 0.26, gain: right ? 0.6 : 0.42, filter: 'bandpass', freq: vary(k.rand, from, 0.05), sweepTo: to, q: 0.8 }, filtered(k, 'lowpass', 1400, r));
      const soft = filtered(k, 'lowpass', 2500, r);
      bar(k, { freq: vary(k.rand, right ? 820 : 700, 0.03), t: 0.17, gain: 0.13, decay: 0.03, ratios: WOOD, gains: [1, 0.3, 0.1] }, soft);
      noise(k, { t: 0.17, decay: 0.004, gain: 0.04, filter: 'bandpass', freq: 3000 }, soft);
    },
  })),
  {
    id: 'menuMove',
    name: 'Menu: move',
    group: 'Menus',
    seconds: 0.15,
    parts: ['A tiny tick: a very short wooden tap (about 30 ms) through a lowpass, quiet. It has to be nearly nothing, since arrowing through a list plays it many times a second.'],
    recipe: (k) => {
      const soft = filtered(k, 'lowpass', 2500, k.out);
      bar(k, { freq: 900, gain: 0.12, decay: 0.03, ratios: WOOD, gains: [1, 0.3, 0.1] }, soft);
      noise(k, { decay: 0.005, gain: 0.04, filter: 'bandpass', freq: 3000 }, soft);
    },
  },
  {
    id: 'menuSelect',
    name: 'Menu: choose',
    group: 'Menus',
    seconds: 0.4,
    parts: ['One firm wooden tap with a little body, a touch higher than the rolls: a press, not a tune. The earlier two-note "yes" was too much like a jingle.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      knock(k, { body: 190, wood: 560, click: 2400, weight: 0.6 }, filtered(k, 'lowpass', 3500, gainTo(k.ctx, r, 0.55)));
    },
  },
  {
    id: 'menuBack',
    name: 'Menu: back',
    group: 'Menus',
    seconds: 0.4,
    parts: ['The same tap, lower and softer: a step back.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.25, mix: 0.18, tone: 2500 });
      knock(k, { body: 150, wood: 400, click: 1800, weight: 0.5 }, filtered(k, 'lowpass', 2800, gainTo(k.ctx, r, 0.5)));
    },
  },
  // The `/` prompt (the user, 2026-12-21: "sounds effects when i open/close the prompt, when i am typing in the
  // prompt and backspacing, and when a passphrase is successful/unsuccessful"). Small and dry, like the menus: a
  // little wooden drawer slid open and shut, keys like soft wooden typewriter keys, and bells only for a phrase taken.
  ...(['promptOpen', 'promptClose'] as const).map((id): SoundDef => ({
    id,
    name: id === 'promptOpen' ? 'Prompt: open (/)' : 'Prompt: close (Esc, or a command run)',
    group: 'The prompt',
    seconds: 0.45,
    parts: [
      'A small wooden drawer: a soft slide of air (noise through a band filter kept under 1.5 kHz, smooth, never gritty), up from 450 to 1300 Hz as it opens, down from 1300 to 450 as it shuts, over about a fifth of a second.',
      'A light wooden tick where the drawer stops: at the end of the slide opening (a touch higher, 980 Hz), at its start closing (lower, 720 Hz), as if pushed shut from the front.',
    ],
    recipe: (k) => {
      const open = id === 'promptOpen';
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 2400 });
      const [from, to] = open ? [450, 1300] : [1300, 450];
      noise(k, { t: open ? 0 : 0.03, attack: 0.05, decay: 0.16, gain: 0.32, filter: 'bandpass', freq: from, sweepTo: to, q: 0.9 }, filtered(k, 'lowpass', 1500, r));
      const soft = filtered(k, 'lowpass', 2600, r);
      bar(k, { freq: open ? 980 : 720, t: open ? 0.17 : 0, gain: 0.14, decay: 0.035, ratios: WOOD, gains: [1, 0.3, 0.1] }, soft);
      noise(k, { t: open ? 0.17 : 0, decay: 0.004, gain: 0.035, filter: 'bandpass', freq: 3000 }, soft);
    },
  })),
  {
    id: 'promptKey',
    name: 'Prompt: a key typed',
    group: 'The prompt',
    seconds: 0.12,
    variants: 5,
    parts: ['A soft wooden typewriter key: a very short high tap (about 20 ms, near 1.5 kHz, a little different each key) and a faint click of contact, under a lowpass. Quieter than the menu tick, since a phrase is a dozen of them in a row.'],
    recipe: (k) => {
      const soft = filtered(k, 'lowpass', 3200, k.out);
      bar(k, { freq: vary(k.rand, 1500, 0.07), gain: 0.085, decay: 0.02, ratios: WOOD, gains: [1, 0.25, 0.08] }, soft);
      noise(k, { decay: 0.003, gain: 0.03, filter: 'bandpass', freq: vary(k.rand, 3600, 0.1) }, soft);
    },
  },
  {
    id: 'promptBackspace',
    name: 'Prompt: backspace',
    group: 'The prompt',
    seconds: 0.15,
    variants: 3,
    parts: ['The key\'s tap lower and duller (near 950 Hz), with a tiny sine under it dropping from 900 to 600 Hz in 40 ms: a letter taken back. Only when there is a letter to take.'],
    recipe: (k) => {
      const soft = filtered(k, 'lowpass', 2400, k.out);
      bar(k, { freq: vary(k.rand, 950, 0.05), gain: 0.09, decay: 0.025, ratios: WOOD, gains: [1, 0.25, 0.08] }, soft);
      tone(k, { freq: 900, glideTo: 600, glideTime: 0.04, decay: 0.05, gain: 0.04 }, soft);
    },
  },
  {
    id: 'phraseAccepted',
    name: 'Prompt: a phrase accepted',
    group: 'The prompt',
    seconds: 1.3,
    parts: [
      'Two small soft bells a fifth apart, rising (G5 then D6, 90 ms apart), each dying over about a second: a secret taken, the one place the prompt is allowed a little tune.',
      'Through a lowpass at 5 kHz and a short warm room, so they sit with the chimes of the wins rather than ringing out over them.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.8, mix: 0.3, tone: 3500 });
      const soft = filtered(k, 'lowpass', 5000, r);
      bar(k, { freq: 783.99, gain: 0.095, decay: 0.9, ratios: BELL, gains: [1, 0.16, 0.05, 0.015] }, soft);
      bar(k, { freq: 1174.66, t: 0.09, gain: 0.09, decay: 1.0, ratios: BELL, gains: [1, 0.16, 0.05, 0.015] }, soft);
    },
  },
  {
    id: 'phraseRefused',
    name: 'Prompt: a word not known',
    group: 'The prompt',
    seconds: 0.5,
    parts: ['Two soft, low wooden knocks, the second lower (a "nuh-uh"), 110 ms apart, muffled under 1.8 kHz: no buzzer. The prompt stays open, emptied, with its list of what it knows.'],
    recipe: (k) => {
      const r = room(k, { seconds: 0.22, mix: 0.16, tone: 2200 });
      const soft = filtered(k, 'lowpass', 1800, gainTo(k.ctx, r, 0.5));
      knock(k, { body: 170, wood: 430, click: 1600, weight: 0.45, clickGain: 0.12 }, soft);
      knock(k, { body: 130, wood: 340, click: 1400, weight: 0.4, clickGain: 0.1, t: 0.11 }, soft);
    },
  },
];
