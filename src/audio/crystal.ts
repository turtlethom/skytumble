// The crystal world's sounds (*Sound* in DESIGN.md). Its mechanics, which every world starts from: a beam firing and
// going out, a receiver crystal waking and going dark, a crystal wall evaporating, light panes filling and going out,
// a beam stopped by the block, and the block turning clear and landing clear. Then Amethyst Spires' own: the block on
// its stone, its gates, and the spires around the board. Glass and pure tones, never hiss.
//
// The idea of the set (2026-12-25, the user took Claude's picks): stone that rings. A solid knock first, a soft glow
// of crystal under it. Rings sit on the notes of the beams' own chord (E and A), so landings and lasers agree.

import { DROP_PARTS, dropIn } from './shared';
import { BELL, STONE, air, bar, far, filtered, gainTo, hum, noise, room, tone, vary, type Kit, type SoundDef } from './synth';

const MECH_GROUP = 'Mechanics (the crystal world\'s, every world\'s default)';

/** A glassy hall: a longer, brighter room than a table's. */
const hall = (k: Kit) => room(k, { seconds: 0.9, mix: 0.3, tone: 5200 });

/**
 * The block landing on ringing stone: a body falling in pitch, a short stone knock, and a crystal ring under them that
 * swells in just behind the knock, so it glows instead of chiming. `ring` is its note, `glow` how loud, `hold` how long.
 */
function land(k: Kit, o: { body: number; knock: number; ring: number; weight: number; glow: number; hold: number; t?: number }, to: AudioNode): void {
  const t = o.t ?? 0;
  tone(k, { freq: vary(k.rand, o.body, 0.04), glideTo: o.body * 0.7, t, decay: 0.07 + o.weight * 0.05, gain: 0.55 * o.weight }, to);
  bar(k, { freq: vary(k.rand, o.knock, 0.05), t, gain: 0.2 * o.weight, decay: 0.045, ratios: STONE }, to);
  noise(k, { t, decay: 0.006, gain: 0.05 * o.weight, filter: 'lowpass', freq: 2000, q: 0.7 }, to);
  const f = vary(k.rand, o.ring, 0.008);
  for (const [m, g, d] of [[1, 1, 1], [1.005, 0.6, 0.9], [2.76, 0.16, 0.45]] as const) tone(k, { freq: f * m, t: t + 0.004, attack: 0.012, decay: o.hold * d, gain: o.glow * g }, to);
}

/** The hollow of an open geode: a small, warm room. */
const geode = (k: Kit, level = 1) => room({ ...k, out: gainTo(k.ctx, k.out, level) }, { seconds: 0.5, mix: 0.28, tone: 3400 });

export const CRYSTAL_MECHANICS: SoundDef[] = [
  ...(['gemRoll', 'gemStand'] as const).map((id): SoundDef => ({
    id,
    name: id === 'gemRoll' ? 'The clear block landing lying' : 'The clear block landing standing',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 6,
    parts: [
      id === 'gemRoll'
        ? 'Lighter and glassier than the solid block (the user\'s pick, 2026-12-25), so your ears know which you are: a smaller body (165 Hz), a crisp knock, and a glass ring an octave up (880 Hz) that hangs on a third of a second.'
        : 'As the lying landing, its ring a fourth lower (660 Hz) and a little longer.',
    ],
    recipe: (k) => land(k, id === 'gemRoll' ? { body: 165, knock: 760, ring: 880, weight: 0.6, glow: 0.075, hold: 0.32 } : { body: 185, knock: 820, ring: 660, weight: 0.52, glow: 0.085, hold: 0.4 }, geode(k)),
  })),
  {
    id: 'beamOn',
    name: 'A light beam firing',
    group: MECH_GROUP,
    seconds: 1.3,
    variants: 3,
    parts: [
      'The charge: two soft tones a hair apart climb two octaves in 0.14 s, as the emitter glows up on screen.',
      'The shot: a round tone drops from about 1500 to 520 Hz as the beam leaves, with a small struck-glass ping on its front.',
      'The beam: a warm chord (330 Hz and its fifth, slightly beating) swells and fades in under a second. No hiss anywhere.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      for (const d of [1, 1.006]) hum(k, { seconds: 0.15, type: 'triangle', freq: [f * 0.67 * d, f * 2.67 * d], gain: (x) => 0.12 * (x / 0.15) ** 1.5 * Math.min(1, (0.15 - x) / 0.015), tone: 2400 }, r);
      tone(k, { type: 'triangle', freq: f * 4.5, glideTo: f * 1.6, glideTime: 0.2, t: 0.14, attack: 0.004, decay: 0.26, gain: 0.2 }, r);
      bar(k, { freq: f * 6, t: 0.14, gain: 0.08, decay: 0.4, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.13], [1.008, 0.1], [1.5, 0.07]] as const) tone(k, { freq: f * m, t: 0.15, attack: 0.09, decay: 0.75, gain: g }, r);
    },
  },
  {
    id: 'beamOff',
    name: 'A light beam going out',
    group: MECH_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: ['The beam\'s chord running down: the same two tones slide from 330 to about 90 Hz in under half a second, softening as they fall, with one dull glass tick as the emitter lets go.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      bar(k, { freq: f * 3, gain: 0.06, decay: 0.08, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.2], [1.5, 0.1]] as const) tone(k, { type: 'triangle', freq: f * m, glideTo: f * m * 0.27, glideTime: 0.42, attack: 0.008, decay: 0.45, gain: g }, r);
    },
  },
  {
    id: 'crystalLit',
    name: 'A receiver crystal waking in the light',
    group: MECH_GROUP,
    seconds: 1.6,
    variants: 3,
    parts: ['Three struck glass bars climbing a chord (880, 1320 and 1760 Hz), 50 ms apart, ringing out in the hall over a soft low swell: the crystal takes the light and blazes up.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 880, 0.01);
      [1, 1.5, 2].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.05, gain: 0.13 - i * 0.02, decay: 0.8, ratios: BELL }, r));
      tone(k, { freq: f / 2, attack: 0.05, decay: 0.5, gain: 0.12 }, r);
    },
  },
  {
    id: 'crystalDark',
    name: 'A receiver crystal going dark',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: ['The waking\'s first two notes the other way round (1320, then 880 Hz), short and muffled, over a small low sigh. Quieter than the waking: it happens every time the block\'s shadow falls.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 880, 0.01);
      [1.5, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.06, gain: 0.08, decay: 0.16, ratios: [1, 2.76] }, r));
      tone(k, { freq: f / 2, glideTo: f / 3, attack: 0.01, decay: 0.25, gain: 0.1 }, r);
    },
  },
  {
    id: 'crystalMelt',
    name: 'A crystal wall evaporating in a strong beam',
    group: MECH_GROUP,
    seconds: 2,
    variants: 3,
    parts: [
      'The whitening: a glass chord (330 Hz, its fifth and octave) swells for 0.4 s as the wall turns white.',
      'Coming apart: nine tiny glass bars climbing from about 1300 to 5200 Hz, each quieter and further apart than the last, as the dust lifts.',
      'The chord slides up a little and thins to nothing. No crackle or hiss.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.012);
      for (const [m, g] of [[1, 0.15], [1.5, 0.09], [2, 0.06]] as const) tone(k, { type: 'triangle', freq: f * m, glideTo: f * m * 1.12, glideTime: 1.1, attack: 0.38, decay: 0.75, gain: g }, r);
      [4, 5, 6, 8, 9, 10, 12, 13.5, 16].forEach((m, i) => bar(k, { freq: f * m, t: 0.36 + 0.06 * i + 0.006 * i * i, gain: 0.07 * 0.85 ** i, decay: 0.4, ratios: BELL }, r));
    },
  },
  {
    id: 'paneOn',
    name: 'Light panes filling as the beam gets to them',
    group: MECH_GROUP,
    seconds: 1.1,
    variants: 3,
    parts: ['Four small glass notes running up (587, 784, 988 and 1175 Hz), 28 ms apart, as the light runs along the lane, over a soft rounded swell at 294 Hz: something you can stand on. One for each lane, not each pane.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 587, 0.01);
      [1, 1.335, 1.683, 2].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.028, gain: 0.085 - i * 0.01, decay: 0.42, ratios: BELL }, r));
      tone(k, { type: 'triangle', freq: f / 2, attack: 0.04, decay: 0.38, gain: 0.13 }, r);
    },
  },
  {
    id: 'paneOff',
    name: 'Light panes going out',
    group: MECH_GROUP,
    seconds: 0.7,
    variants: 3,
    parts: ['Three muffled glass notes running down (988, 784, 587 Hz), 30 ms apart, over a low tone that drops from 294 to about 150 Hz: the floor going from under you. One for all the panes that go at once.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 587, 0.01);
      [1.683, 1.335, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.03, gain: 0.075, decay: 0.13, ratios: [1, 2.76] }, r));
      tone(k, { type: 'triangle', freq: f / 2, glideTo: f / 3.9, glideTime: 0.22, attack: 0.008, decay: 0.26, gain: 0.15 }, r);
    },
  },
  {
    id: 'beamBlocked',
    name: 'A light beam stopped by the block standing in it',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 4,
    parts: [
      'The hit: a round low knock (220 falling to 130 Hz) with one struck-glass ping on top, as the light lands on the block\'s crystal side.',
      'The held beam: its own chord (330 Hz and the fifth), choked and trembling a little, dies away in a third of a second.',
    ],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 330, 0.015);
      tone(k, { freq: f * 0.67, glideTo: f * 0.4, glideTime: 0.09, attack: 0.003, decay: 0.14, gain: 0.26 }, r);
      bar(k, { freq: f * 4, gain: 0.08, decay: 0.24, ratios: BELL }, r);
      for (const [m, g] of [[1, 0.11], [1.03, 0.09], [1.5, 0.05]] as const) tone(k, { type: 'triangle', freq: f * m, t: 0.01, attack: 0.012, decay: 0.3, gain: g }, r);
    },
  },
  {
    id: 'gemOn',
    name: 'The block turning to clear crystal',
    group: MECH_GROUP,
    seconds: 1.4,
    variants: 3,
    parts: ['Five struck glass notes climbing a chord (440 to 1320 Hz), 45 ms apart, while a round tone slides up an octave under them: the stone going clear from the foot to the top.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 440, 0.01);
      [1, 1.25, 1.5, 2, 3].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.045, gain: 0.11 - i * 0.012, decay: 0.6, ratios: BELL }, r));
      tone(k, { type: 'triangle', freq: f / 2, glideTo: f, glideTime: 0.24, attack: 0.02, decay: 0.4, gain: 0.12 }, r);
    },
  },
  {
    id: 'gemOff',
    name: 'The block turning solid again',
    group: MECH_GROUP,
    seconds: 0.9,
    variants: 3,
    parts: ['The same glass notes running down and muffled (880, 660, 440 Hz), 45 ms apart, ending on a low round knock (165 falling to 95 Hz): the weight coming back.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 440, 0.01);
      [2, 1.5, 1].forEach((m, i) => bar(k, { freq: f * m, t: i * 0.045, gain: 0.09, decay: 0.15, ratios: [1, 2.76] }, r));
      tone(k, { freq: f * 0.375, glideTo: f * 0.216, glideTime: 0.12, t: 0.12, attack: 0.004, decay: 0.2, gain: 0.26 }, r);
    },
  },
  {
    id: 'beamSplit',
    name: 'A light beam going through the crystal block',
    group: MECH_GROUP,
    seconds: 1.3,
    variants: 3,
    parts: ['One struck glass note (660 Hz) that opens into two, a fifth above and a fourth below (990 and 495 Hz), 60 ms later, over the beam\'s own warm chord: one light going in, more coming out.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 660, 0.01);
      bar(k, { freq: f, gain: 0.13, decay: 0.4, ratios: BELL }, r);
      for (const m of [1.5, 0.75]) bar(k, { freq: f * m, t: 0.06, gain: 0.1, decay: 0.65, ratios: BELL }, r);
      for (const [m, g] of [[0.5, 0.1], [0.504, 0.08]] as const) tone(k, { freq: f * m, t: 0.04, attack: 0.05, decay: 0.5, gain: g }, r);
    },
  },
  {
    id: 'plateTurn',
    name: 'A turntable swinging a quarter turn',
    group: MECH_GROUP,
    seconds: 0.8,
    variants: 3,
    parts: ['The drive letting go and catching the other way: a damped metal knock (210 Hz), the motor dipping and coming back up (130 falling to 70, then up to 140 Hz), and a second, higher knock (290 Hz) 230 ms later. Smooth tones and struck metal, no grit.'],
    recipe: (k) => {
      const r = hall(k);
      const f = vary(k.rand, 1, 0.02);
      bar(k, { freq: 210 * f, gain: 0.25, decay: 0.1, ratios: [1, 2.76] }, r);
      tone(k, { type: 'triangle', freq: 130 * f, glideTo: 70 * f, glideTime: 0.12, attack: 0.01, decay: 0.16, gain: 0.22 }, r);
      tone(k, { type: 'triangle', freq: 70 * f, glideTo: 140 * f, glideTime: 0.16, t: 0.13, attack: 0.03, decay: 0.22, gain: 0.22 }, r);
      bar(k, { freq: 290 * f, t: 0.23, gain: 0.22, decay: 0.12, ratios: [1, 2.76] }, r);
    },
  },
];

// ---- The block on ringing stone, the gates ------------------------------------------------------------------------

const BLOCK_GROUP = 'Amethyst Spires: the block';

export const SPIRES_BLOCK: SoundDef[] = [
  {
    id: 'roll',
    name: 'Roll, landing lying (on ringing stone)',
    group: BLOCK_GROUP,
    seconds: 0.6,
    variants: 6,
    parts: [
      'A firm stone knock (the user\'s pick, 2026-12-25): a body near 125 Hz falling in pitch, and stone\'s short uneven ring near 600 Hz.',
      'Under it a warm crystal ring at 440 Hz, two tones a hair apart, swelling in just behind the knock and gone in a fifth of a second: a glow, not a chime.',
    ],
    recipe: (k) => land(k, { body: 125, knock: 600, ring: 440, weight: 0.9, glow: 0.07, hold: 0.22 }, geode(k)),
  },
  {
    id: 'stand',
    name: 'Roll, landing standing (on ringing stone)',
    group: BLOCK_GROUP,
    seconds: 0.6,
    variants: 6,
    parts: ['As the lying landing, a smaller, higher knock (155 Hz), its crystal ring a little deeper (330 Hz) and longer.'],
    recipe: (k) => land(k, { body: 155, knock: 700, ring: 330, weight: 0.72, glow: 0.085, hold: 0.28 }, geode(k)),
  },
  {
    id: 'arrive',
    name: 'Dropping into a level (on ringing stone)',
    group: BLOCK_GROUP,
    seconds: 1.1,
    variants: 3,
    parts: [...DROP_PARTS, 'On ringing stone: the standing landing at each bounce, its glow longest on the first.'],
    recipe: (k) => {
      const r = geode(k, 0.84);
      dropIn(k, r, (t, w) => land(k, { body: 145, knock: 680, ring: 330, t, weight: 0.85 * w, glow: 0.09 * w, hold: 0.4 * w }, r));
    },
  },
  {
    id: 'bump',
    name: 'Bump (a glassy clunk)',
    group: BLOCK_GROUP,
    seconds: 0.5,
    variants: 3,
    parts: ['A short, low knock on crystal, its ring damped at once, like a hand laid on a glass (330 Hz, 70 ms, muffled above 1.8 kHz), over a low body; then the block settling back on the stone.'],
    recipe: (k) => {
      const r = geode(k, 1.1);
      const dull = filtered(k, 'lowpass', 1800, r);
      tone(k, { freq: 150, glideTo: 95, decay: 0.09, gain: 0.42 }, r);
      bar(k, { freq: vary(k.rand, 330, 0.03), gain: 0.26, decay: 0.07, ratios: BELL }, dull);
      land(k, { body: 115, knock: 480, ring: 330, t: 0.12, weight: 0.45, glow: 0, hold: 0.05 }, filtered(k, 'lowpass', 1300, r));
    },
  },
  ...(['wallUp', 'wallDown'] as const).map((id): SoundDef => ({
    id,
    name: id === 'wallUp' ? 'A gate rising' : 'A gate sinking',
    group: BLOCK_GROUP,
    seconds: 1,
    variants: 3,
    parts: [
      id === 'wallUp'
        ? 'Heavy stone moving, smooth (the user\'s pick, 2026-12-25): two low tones beating (78 and 83 Hz) climbing a little, no grinding; a deep stone thunk as it seats, and one soft crystal note over it (660 Hz).'
        : 'Sinking: the rumble falling, a duller thunk, and the crystal note a fifth lower (440 Hz), softer.',
    ],
    recipe: (k) => {
      const up = id === 'wallUp';
      const r = geode(k, 0.76);
      for (const f of [78, 83]) hum(k, { seconds: 0.24, type: 'triangle', freq: up ? [f, f * 1.35] : [f * 1.35, f], gain: (s) => 0.2 * Math.sin((Math.PI * s) / 0.24), tone: 700 }, r);
      tone(k, { freq: up ? 120 : 100, glideTo: 62, t: 0.17, decay: 0.14, gain: up ? 0.5 : 0.42 }, r);
      bar(k, { freq: vary(k.rand, up ? 420 : 340, 0.04), t: 0.17, gain: up ? 0.2 : 0.15, decay: 0.06, ratios: STONE }, up ? r : filtered(k, 'lowpass', 1200, r));
      const f = vary(k.rand, up ? 660 : 440, 0.008);
      for (const [m, g] of [[1, 1], [1.005, 0.6], [2.76, 0.14]] as const) tone(k, { freq: f * m, t: 0.18, attack: 0.015, decay: 0.5 / m ** 0.5, gain: (up ? 0.075 : 0.06) * g }, r);
    },
  })),
];

// ---- The spires around the board ----------------------------------------------------------------------------------

const WORLD_GROUP = 'Amethyst Spires: world sounds';

/** A low glass singing: a wet finger round its rim. It swells, wavers a little and fades; soft overtones, none high. */
function sing(k: Kit, o: { t: number; seconds: number; freq: number; gain: number }, to: AudioNode): void {
  const swell = (s: number) => Math.max(0, Math.sin((Math.PI * s) / o.seconds)) ** 1.6;
  const waver = 4 + k.rand() * 1.2;
  for (const [m, g] of [[1, 1], [1.003, 0.5], [2, 0.3], [3, 0.08]] as const)
    hum(k, { t: o.t, seconds: o.seconds, type: 'sine', freq: [o.freq * m, o.freq * m], gain: (s) => o.gain * g * swell(s) * (0.88 + 0.12 * Math.sin(2 * Math.PI * waver * s)), tone: 1800 }, to);
}

/** Amethyst Spires' bed: crystals singing far off, one low note at a time, with quiet between (the user's pick, 2026-12-25). */
export const SPIRES_BED: SoundDef = {
  id: 'singing',
  name: 'Crystals singing far off (the bed)',
  group: WORLD_GROUP,
  seconds: 23.5,
  loop: 20,
  parts: [
    'Six low glassy notes, one at a time (220, 330, 277, 247, 370 and 165 Hz: a calm scale with no wrong neighbors), like a wet finger round the rim of a far glass: each swells and fades over two to three seconds, wavering four or five times a second.',
    'Soft overtones only (the octave and a trace of the twelfth), nothing above 1.8 kHz: no held high tone.',
    'About a second of near quiet between them, while the last one dies away in a long, open echo.',
  ],
  recipe: (k) => {
    const out = room({ ...k, out: gainTo(k.ctx, k.out, 0.26) }, { seconds: 2.4, mix: 0.5, tone: 2200 });
    [220, 330, 277.2, 246.9, 370, 165].forEach((freq, i) => {
      const seconds = 2.2 + k.rand() * 0.7;
      sing(k, { t: 0.2 + i * 3.3 + k.rand() * 0.3, seconds, freq, gain: freq < 200 ? 0.1 : 0.075 }, out);
    });
  },
};

/** A whale's voice: a tone sliding along `notes`, with a slow waver and two soft overtones (a laptop plays those). */
function call(k: Kit, o: { t: number; seconds: number; notes: number[]; gain: number }, to: AudioNode): void {
  const u = (s: number) => Math.min(1, s / o.seconds);
  const pitch = (s: number) => {
    const x = u(s) * (o.notes.length - 1);
    const j = Math.min(Math.floor(x), o.notes.length - 2);
    const ease = (1 - Math.cos(Math.PI * (x - j))) / 2;
    return (o.notes[j] + (o.notes[j + 1] - o.notes[j]) * ease) * (1 + 0.012 * u(s) * Math.sin(2 * Math.PI * 4.5 * s));
  };
  const swell = (s: number) => Math.min(1, u(s) / 0.15) * Math.min(1, (1 - u(s)) / 0.35);
  for (const [m, g] of [[1, 1], [2, 0.38], [3, 0.12]] as const)
    hum(k, { t: o.t, seconds: o.seconds, type: 'sine', freq: (s) => pitch(s) * m, gain: (s) => o.gain * g * swell(s), tone: 1600 }, to);
}

const calf = (k: Kit, t: number, gain: number, to: AudioNode) => {
  const f = vary(k.rand, 1, 0.05);
  call(k, { t, seconds: 0.85, notes: [390 * f, 590 * f, 480 * f], gain }, to);
};

export const SPIRES_AMBIENCE: SoundDef[] = [
  {
    id: 'whaleSong',
    name: 'The whale singing',
    group: WORLD_GROUP,
    seconds: 5,
    variants: 4,
    weight: 3,
    parts: [
      'The great whale far below (the user\'s pick, 2026-12-25): one long call sliding up and slowly down again (about 190 to 290 to 150 Hz) over two and a half seconds, wavering a little more toward its end, with soft overtones, mostly echo.',
      'About half the time her calf answers just after, shorter and higher.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 1500, mix: 0.6, seconds: 1.8 });
      const f = vary(k.rand, 1, 0.07);
      call(k, { t: 0.05, seconds: 2.5, notes: [190 * f, 290 * f, 255 * f, 150 * f], gain: 0.095 }, out);
      if (k.rand() < 0.5) calf(k, 2.75, 0.045, out);
    },
  },
  {
    id: 'calfCall',
    name: 'The calf calling',
    group: WORLD_GROUP,
    seconds: 3,
    variants: 3,
    weight: 1.5,
    parts: ['The calf on its own: a short rising call (390 to 590 and back to 480 Hz), now and then a second one after it.'],
    recipe: (k) => {
      const out = far(k, { tone: 1700, mix: 0.6, seconds: 1.5 });
      calf(k, 0.05, 0.06, out);
      if (k.rand() < 0.4) calf(k, 1.15, 0.042, out);
    },
  },
  {
    id: 'whaleBreath',
    name: 'The whale breathing out',
    group: WORLD_GROUP,
    seconds: 3.6,
    variants: 3,
    cue: true,
    parts: [
      'Played as she breathes out her glittering dust on screen, never at random: one deep, soft puff of smooth air (under 900 Hz, no grain), swelling fast and falling away over a second.',
      'Then five or six faint glints as the dust drifts, tiny glass notes (1.3 to 2.2 kHz) thinning out.',
    ],
    recipe: (k) => {
      const out = far(k, { tone: 3000, mix: 0.5, seconds: 1.4 });
      air(k, { seconds: 1.3, filter: 'lowpass', q: 0.7, freq: [340, 900, 520, 260], gain: (s) => 1.05 * Math.min(1, s / 0.12) * Math.exp(-s / 0.32) * Math.min(1, (1.3 - s) / 0.2) }, out);
      const notes = [1318.5, 1480, 1760, 1975.5, 2217.5];
      for (let i = 0, t = 0.45; i < 6; i++, t += 0.2 + k.rand() * 0.25) bar(k, { freq: notes[Math.floor(k.rand() * notes.length)], t, gain: 0.034 * (1 - i * 0.12), decay: 0.4, ratios: [1, 2.76] }, out);
    },
  },
  {
    id: 'armadilloSnuffle',
    name: 'The armadillo snuffling by its pool',
    group: WORLD_GROUP,
    seconds: 1.8,
    variants: 3,
    weight: 0.7,
    parts: ['The rarest: two to four tiny soft grunts, each a small voice dipping (about 330 to 240 Hz) in under a tenth of a second, then a faint glass tick as its shell settles (1.5 kHz). Soft, in the hollow of the geode.'],
    recipe: (k) => {
      const out = far(k, { tone: 2200, mix: 0.4, seconds: 0.7 });
      const f = vary(k.rand, 1, 0.06);
      const count = 2 + Math.floor(k.rand() * 3);
      for (let i = 0, t = 0.05; i < count; i++, t += 0.15 + k.rand() * 0.09) call(k, { t, seconds: 0.09, notes: [330 * f, 290 * f, 240 * f], gain: 0.055 }, out);
      bar(k, { freq: 1480, t: 0.95 + k.rand() * 0.2, gain: 0.022, decay: 0.3, ratios: [1, 2.76] }, out);
    },
  },
  {
    id: 'spireChime',
    name: 'A spire chiming, and another answering',
    group: WORLD_GROUP,
    seconds: 4.5,
    variants: 4,
    weight: 2,
    parts: ['One great crystal ringing (a glass bar at 554, 660 or 740 Hz, ringing over a second), and a beat later another further off answering a fourth below, softer and duller.'],
    recipe: (k) => {
      const f = [554.4, 659.3, 740][Math.floor(k.rand() * 3)];
      bar(k, { freq: f, t: 0.02, gain: 0.1, decay: 1.5, ratios: [1, 2.76, 5.4], gains: [1, 0.25, 0.06] }, far(k, { tone: 3000, mix: 0.5, seconds: 1.6 }));
      bar(k, { freq: f * 0.75, t: 1.1 + k.rand() * 0.4, gain: 0.062, decay: 1.5, ratios: [1, 2.76], gains: [1, 0.2] }, far(k, { tone: 1400, mix: 0.8, seconds: 1.8 }));
    },
  },
];
