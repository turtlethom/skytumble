// The building blocks every sound is made from (*Sound* in DESIGN.md, 2026-12-18). A sound is a recipe: a
// function that wires oscillators, noise, envelopes and filters into an OfflineAudioContext, which the
// browser renders, faster than real time, into a clip (an AudioBuffer). Playing a clip later costs almost
// nothing, so a key press never waits on synthesis.

export const SAMPLE_RATE = 44100;

/** What a recipe gets: the context to build in, where to send its sound, and a seeded random source. */
export interface Kit {
  ctx: BaseAudioContext;
  out: AudioNode;
  rand: () => number;
}

export interface SoundDef {
  id: string;
  name: string;
  /** Where it's heard, for the sound sheet's headings. */
  group: string;
  /** How long the clip runs, tail included. */
  seconds: number;
  /** Rendered this many times with different seeds, and one picked at random each play, so it never repeats exactly. */
  variants?: number;
  /** Each layer of the recipe in plain words, for the sound sheet (and for learning how it's made). */
  parts: string[];
  recipe: (k: Kit) => void;
  /** A world sound's share of the picks (default 1): a dove at 2 against a bird at 3 is heard less often. */
  weight?: number;
  /** A world sound played when something happens on screen (`cueAmbience`: the whale's breath), never picked at random. */
  cue?: boolean;
  /**
   * A world's bed, the sound under everything that loops: its length in seconds. The recipe runs `seconds`
   * (the loop and a tail); the tail is folded back onto the start, so the echo carries over the loop point
   * and there is no seam.
   */
  loop?: number;
}

/** A small seeded random generator (mulberry32), so a recipe renders the same each time for the same seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value spread a little either way: `vary(rand, 440, 0.03)` is 440 give or take 3%. */
export function vary(rand: () => number, value: number, spread: number): number {
  return value * (1 + (rand() * 2 - 1) * spread);
}

/**
 * An envelope on a gain (or any) parameter: silent, up to `peak` over `attack` seconds, then a curved fall
 * to silence over `decay`. The fall is exponential, the way a struck thing rings out: fast at first, then a
 * long soft tail. Envelopes are most of what makes a sound read as a knock, a pluck or a swell.
 */
export function envelope(param: AudioParam, t: number, attack: number, peak: number, decay: number): void {
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + Math.max(attack, 0.001));
  param.exponentialRampToValueAtTime(0.0001, t + Math.max(attack, 0.001) + decay);
}

/** A gain node sent to `to`, for building chains. */
export function gainTo(ctx: BaseAudioContext, to: AudioNode, value = 1): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
}

export interface ToneOptions {
  freq: number;
  t?: number;
  type?: OscillatorType;
  attack?: number;
  decay: number;
  gain: number;
  /** Slide the pitch to this frequency over the decay (a thump that drops, a whistle that falls). */
  glideTo?: number;
  glideTime?: number;
}

/** One oscillator with an envelope: a sine is a pure tone; triangle, square and sawtooth add overtones. */
export function tone(k: Kit, o: ToneOptions, to: AudioNode = k.out): void {
  const t = o.t ?? 0;
  const osc = k.ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.glideTo) osc.frequency.exponentialRampToValueAtTime(o.glideTo, t + (o.glideTime ?? o.decay));
  const g = k.ctx.createGain();
  envelope(g.gain, t, o.attack ?? 0.002, o.gain, o.decay);
  osc.connect(g).connect(to);
  osc.start(t);
  osc.stop(t + (o.attack ?? 0.002) + o.decay + 0.05);
}

/**
 * A struck bar (modal synthesis): a few sine waves at fixed ratios to the main pitch, each dying away on
 * its own, the higher ones faster. Real wood and metal bars ring at uneven ratios like these, which is why
 * they sound like a thing and not like a note from a keyboard. `ratios` pick the material.
 */
export function bar(k: Kit, o: { freq: number; t?: number; gain: number; decay: number; ratios: number[]; gains?: number[] }, to: AudioNode = k.out): void {
  o.ratios.forEach((r, i) => {
    const g = o.gains?.[i] ?? 1 / (1 + i * 1.6);
    tone(k, { freq: o.freq * r, t: o.t, attack: 0.001, decay: o.decay / (1 + i * 1.3), gain: o.gain * g }, to);
  });
}

/** Wood: a block of hard wood rings at roughly these ratios (strongly uneven, so it reads as a knock, not a note). */
export const WOOD = [1, 2.57, 4.9];
/** Metal: an iron part (a link, a hinge) rings at clashing ratios, which is what makes it clank rather than chime. */
export const METAL = [1, 2.92, 4.17];
/** Stone: a struck lump rings briefly at uneven ratios, and dies far faster than wood. */
export const STONE = [1, 2.21, 3.73];
/** A glockenspiel's steel bar: brighter and longer-ringing. */
export const BELL = [1, 2.76, 5.4, 8.93];
/** A marimba's tuned bar: its overtones sit near whole multiples, so it sounds like a soft note. */
export const MARIMBA = [1, 3.93, 9.24];

let noiseCache: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;

/** A second of white noise (every frequency at once, like the hiss of a radio between stations), from the seed. */
function noiseBuffer(k: Kit): AudioBuffer {
  if (noiseCache?.ctx === k.ctx) return noiseCache.buffer;
  const buffer = k.ctx.createBuffer(1, SAMPLE_RATE, SAMPLE_RATE);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = k.rand() * 2 - 1;
  noiseCache = { ctx: k.ctx, buffer };
  return buffer;
}

export interface NoiseOptions {
  t?: number;
  attack?: number;
  decay: number;
  gain: number;
  /** A filter keeps only part of the noise: lowpass the low part (a thud, a rumble), highpass the hiss, bandpass a band (a tap, a whoosh). */
  filter: BiquadFilterType;
  freq: number;
  q?: number;
  /** Sweep the filter to this frequency over the sound: a rising or falling whoosh. */
  sweepTo?: number;
}

/** Filtered noise with an envelope: contact (a short bright burst), air (a long soft band), grit. */
export function noise(k: Kit, o: NoiseOptions, to: AudioNode = k.out): void {
  const t = o.t ?? 0;
  const src = k.ctx.createBufferSource();
  src.buffer = noiseBuffer(k);
  src.loop = true;
  const f = k.ctx.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + (o.attack ?? 0.002) + o.decay);
  f.Q.value = o.q ?? 1;
  const g = k.ctx.createGain();
  envelope(g.gain, t, o.attack ?? 0.002, o.gain, o.decay);
  src.connect(f).connect(g).connect(to);
  src.start(t, k.rand() * 0.5);
  src.stop(t + (o.attack ?? 0.002) + o.decay + 0.05);
}

/**
 * A small room: the sound's echoes off nearby walls, made by convolving it with a short burst of decaying
 * noise (an impulse response). A little of it, mixed under the dry sound, takes the edge off a synthetic
 * sound and places it somewhere, like a toy on a wooden table. Returns the node to send sound into.
 */
export function room(k: Kit, o: { seconds: number; mix: number; tone?: number }): AudioNode {
  const len = Math.floor(o.seconds * SAMPLE_RATE);
  const ir = k.ctx.createBuffer(1, len, SAMPLE_RATE);
  const d = ir.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (k.rand() * 2 - 1) * Math.pow(1 - i / len, 3) * 0.25;
  const input = k.ctx.createGain();
  input.connect(k.out);
  const conv = k.ctx.createConvolver();
  conv.buffer = ir;
  const damp = k.ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = o.tone ?? 3000;
  input.connect(conv).connect(damp).connect(gainTo(k.ctx, k.out, o.mix));
  return input;
}

/** A filter on the way to `to`: send sound into the node returned. `sweepTo` moves its frequency over `sweepTime`. */
export function filtered(k: Kit, type: BiquadFilterType, freq: number, to: AudioNode, o: { q?: number; sweepTo?: number; sweepTime?: number } = {}): BiquadFilterNode {
  const f = k.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, 0);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, o.sweepTime ?? 1);
  f.Q.value = o.q ?? 0.7;
  f.connect(to);
  return f;
}

/** Render a sound with one seed into a clip. */
export function render(def: SoundDef, seed = 1): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(def.seconds * SAMPLE_RATE), SAMPLE_RATE);
  def.recipe({ ctx, out: ctx.destination, rand: seeded(seed * 7919 + def.id.length) });
  return ctx.startRendering().then((buf) => (def.loop ? fold(buf, def.loop) : buf));
}

/** A clip `loop` seconds long whose end runs into its start: what rang past the loop point is added back at the start. */
function fold(buf: AudioBuffer, loop: number): AudioBuffer {
  const n = Math.round(loop * buf.sampleRate);
  const out = new AudioBuffer({ length: n, sampleRate: buf.sampleRate, numberOfChannels: 1 });
  const from = buf.getChannelData(0);
  const to = out.getChannelData(0);
  for (let i = 0; i < from.length; i++) to[i % n] += from[i];
  return out;
}

/** Every variant of a sound, rendered. */
export function renderAll(def: SoundDef): Promise<AudioBuffer[]> {
  return Promise.all(Array.from({ length: def.variants ?? 1 }, (_, i) => render(def, i + 1)));
}

let airCache: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;

/** Five seconds of smooth noise, so a long wind never repeats on a beat you'd hear (`noise` loops every second). */
function airBuffer(k: Kit): AudioBuffer {
  if (airCache?.ctx === k.ctx) return airCache.buffer;
  const buffer = k.ctx.createBuffer(1, 5 * SAMPLE_RATE, SAMPLE_RATE);
  const data = buffer.getChannelData(0);
  const r = seeded(4271);
  for (let i = 0; i < data.length; i++) data[i] = r() * 2 - 1;
  airCache = { ctx: k.ctx, buffer };
  return buffer;
}

/** A curve over a sound's length: points spread evenly from start to end, or a function of seconds in. */
export type Curve = number[] | ((s: number) => number);

function sample(c: Curve, seconds: number, n: number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    if (typeof c === 'function') out[i] = c(u * seconds);
    else {
      const x = u * (c.length - 1);
      const j = Math.min(Math.floor(x), c.length - 2);
      out[i] = c[j] + (c[j + 1] - c[j]) * (x - j);
    }
  }
  return out;
}

/**
 * Moving air: smooth noise through a filter whose frequency and level follow curves over the sound's length
 * (wind, a gust, a whoosh, a wingbeat, a moan over an arch). No grains in it: one filtered stream.
 */
export function air(k: Kit, o: { t?: number; seconds: number; filter?: BiquadFilterType; freq: Curve; gain: Curve; q?: number }, to: AudioNode = k.out): void {
  const t = o.t ?? 0;
  const n = Math.max(32, Math.ceil(o.seconds * 60));
  const src = k.ctx.createBufferSource();
  src.buffer = airBuffer(k);
  src.loop = true;
  const f = k.ctx.createBiquadFilter();
  f.type = o.filter ?? 'bandpass';
  f.Q.value = o.q ?? 0.8;
  f.frequency.setValueCurveAtTime(sample(o.freq, o.seconds, n), t, o.seconds);
  const g = k.ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(sample(o.gain, o.seconds, n), t, o.seconds);
  src.connect(f).connect(g).connect(to);
  src.start(t, k.rand() * 4.5);
  src.stop(t + o.seconds + 0.02);
}

/**
 * Soft saturation, an overdriven amplifier (a tanh curve): loud parts are rounded off, so a sound gets louder without
 * clipping, and a low thump grows overtones a laptop's small speakers can play, so its weight is heard and not lost
 * under 100 Hz (the blasts, 2026-12-21: "i don't really feel the power in the boom"). `amount` 1 is gentle, 3 driven
 * hard. Quiet parts come out `amount / tanh(amount)` times louder. Returns the node to send sound into.
 */
export function drive(k: Kit, amount: number, to: AudioNode): WaveShaperNode {
  const shaper = k.ctx.createWaveShaper();
  const n = 2048;
  const curve = new Float32Array(n);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(amount * ((i / (n - 1)) * 2 - 1)) / norm;
  shaper.curve = curve;
  shaper.oversample = '4x';
  shaper.connect(to);
  return shaper;
}

/** A far-off sound: muffled (the air takes the highs), quiet, and mostly echo. */
export function far(k: Kit, o: { tone: number; seconds?: number; mix?: number }): AudioNode {
  const r = room(k, { seconds: o.seconds ?? 1.2, mix: o.mix ?? 0.55, tone: o.tone });
  return filtered(k, 'lowpass', o.tone, gainTo(k.ctx, r, 0.6));
}

/**
 * A machine's hum: an oscillator (a sawtooth by default, rich in overtones, so it buzzes like a motor or a coil)
 * whose pitch and level follow curves, through a lowpass at `tone` that keeps it from going bright. Machines
 * (launch pads, the flip, 2026-12-19: "launching the block through technology").
 */
export function hum(k: Kit, o: { t?: number; seconds: number; type?: OscillatorType; freq: Curve; gain: Curve; tone?: number }, to: AudioNode = k.out): void {
  const t = o.t ?? 0;
  const n = Math.max(32, Math.ceil(o.seconds * 60));
  const osc = k.ctx.createOscillator();
  osc.type = o.type ?? 'sawtooth';
  osc.frequency.setValueCurveAtTime(sample(o.freq, o.seconds, n), t, o.seconds);
  const g = k.ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(sample(o.gain, o.seconds, n), t, o.seconds);
  osc.connect(g).connect(filtered(k, 'lowpass', o.tone ?? 900, to));
  osc.start(t);
  osc.stop(t + o.seconds + 0.02);
}
