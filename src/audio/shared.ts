// The shared set (*Sound* in DESIGN.md): what every world, the Tutorial and the Labs hear. A world will give the
// block its own rolls, bumps and landings later; until then these are the block's. Soft and toylike: a
// wooden block on a wooden table, chimes for good news.

import { BELL, MARIMBA, WOOD, bar, filtered, gainTo, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

/** The block coming down on the table: a low body, a wooden knock, and the click of contact. */
function knock(k: Kit, o: { body: number; wood: number; click: number; weight: number; t?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.7, t, decay: 0.07 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.wood, 0.04), t, gain: 0.32, decay: 0.09, ratios: WOOD }, to);
  noise(k, { t, decay: 0.018, gain: 0.22, filter: 'bandpass', freq: vary(k.rand, o.click, 0.1), q: 1.4 }, to);
}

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
    id: 'fall',
    name: 'Fall',
    group: 'The block',
    seconds: 1.3,
    parts: [
      'Air: noise through a band filter that sweeps down from 1.8 kHz to 250 Hz over a second: the rush of something dropping away, getting deeper as it goes.',
      'Depth: a quiet low tone sliding down from 220 Hz to 90 Hz under the air, so the fall has weight. No wobble and no whistle: a steady, plain slide reads as real, a wobbling one as a cartoon.',
      'Distance: the whole sound goes through a lowpass filter closing from 4 kHz to 500 Hz, so it gets duller as well as quieter, the way a sound does as it moves away.',
      'A longer, darker room than the rolls, for open air.',
    ],
    recipe: (k) => {
      const r = room(k, { seconds: 0.6, mix: 0.28, tone: 1500 });
      const away = filtered(k, 'lowpass', 4000, r, { sweepTo: 500, sweepTime: 1.1 });
      noise(k, { attack: 0.06, decay: 1.0, gain: 0.4, filter: 'bandpass', freq: 1800, sweepTo: 250, q: 0.7 }, away);
      tone(k, { freq: 220, glideTo: 90, glideTime: 1.0, attack: 0.08, decay: 1.0, gain: 0.2 }, away);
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
              'A single warm bell, its bright overtones turned down, with a slow shimmer: a second copy 1.5 Hz off, so the two drift in and out of step and the note swells gently, like a real bell.',
              'Each star a step up an open chord (G, C, D), lower than a chime, so three stars climb without sounding like a jingle.',
            ]
          : [`The same bell, a step higher for star ${n}.`],
      recipe: (k: Kit) => {
        const r = room(k, { seconds: 1.0, mix: 0.3, tone: 3000 });
        const warm = filtered(k, 'lowpass', 3500, r);
        const f = [392, 523.25, 587.33][n - 1];
        bar(k, { freq: f, gain: 0.12, decay: 1.2, ratios: BELL, gains: [1, 0.2, 0.06, 0.02] }, warm);
        bar(k, { freq: f + 1.5, gain: 0.07, decay: 1.2, ratios: BELL, gains: [1, 0.2, 0.06, 0.02] }, warm);
      },
    }),
  ),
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
];
