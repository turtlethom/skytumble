// Playing sounds in the game (*Sound* in DESIGN.md). Every clip is rendered once, in the background, so a key
// only starts a clip that's ready: sound never holds up a move. Browsers allow sound only after a key or a
// click, so the audio context starts on the first one.
//
// The default set (the shared sounds and the mechanics) renders after the page loads; a world's own set when
// the game first enters that world, and a world's sounds come first there, the defaults otherwise.

import { GLADE_AMBIENCE, GLADE_BLOCK, MECHANICS } from './glade';
import { SHARED } from './shared';
import { renderAll, type SoundDef } from './synth';

export type SoundId =
  | 'roll' | 'stand' | 'bump' | 'fall' | 'sink' | 'win' | 'perfect' | 'star1' | 'star2' | 'star3' | 'unlock' | 'undo' | 'restart'
  | 'menuMove' | 'menuSelect' | 'menuBack'
  | 'switch' | 'heavySwitch' | 'wallUp' | 'wallDown' | 'bridgeOut' | 'bridgeIn' | 'bridgeStep'
  | 'hedgeTip' | 'hedgeLand' | 'hedgeLost' | 'hedgeBrush' | 'plankCreak' | 'plankBreak';

/** Every world's sounds: the defaults, then each world's own, by chapter id. */
export const SOUND_SETS: Record<string, { sounds: SoundDef[]; ambience: SoundDef[] }> = {
  default: { sounds: [...SHARED, ...MECHANICS], ambience: [] },
  glade: { sounds: GLADE_BLOCK, ambience: GLADE_AMBIENCE },
};

/** World sounds come one at a time, this many seconds apart (at random in between). */
const AMBIENT_GAP_S: [number, number] = [10, 20];

let ctx: AudioContext | null = null;
let effects: GainNode | null = null;
let ambience: GainNode | null = null;
const volume = { effects: 0.8, ambience: 0.6 };
/** Rendered clips by `set:id`. */
const clips = new Map<string, AudioBuffer[]>();
const last = new Map<string, number>();
const queued = new Set<string>();
const queue: { set: string; def: SoundDef }[] = [];
let rendering = false;
let world: string | null = null;
let quiet = false;
let ambientTimer = 0;
let lastAmbient = '';

/** Volumes from Settings, 0 to 1. The ear hears loudness roughly in ratios, so the slider is squared: half way sounds about half as loud. */
export function setVolumes(v: { effects: number; ambience: number }): void {
  volume.effects = v.effects;
  volume.ambience = v.ambience;
  if (effects) effects.gain.value = v.effects ** 2;
  if (ambience) ambience.gain.value = v.ambience ** 2;
}

function wake(): void {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    effects = ctx.createGain();
    ambience = ctx.createGain();
    effects.connect(ctx.destination);
    ambience.connect(ctx.destination);
    setVolumes(volume);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

/** Start the audio context on the first key or click, and render the default set between frames. */
export function prepareSounds(): void {
  for (const type of ['keydown', 'pointerdown'] as const) window.addEventListener(type, wake, { capture: true });
  document.addEventListener('visibilitychange', scheduleAmbience);
  render('default');
}

/** Queue a set's clips to render, one at a time in idle moments; `first` puts them ahead of anything waiting. */
function render(set: string, first = false): void {
  if (queued.has(set) || !SOUND_SETS[set]) return;
  queued.add(set);
  const defs = [...SOUND_SETS[set].sounds, ...SOUND_SETS[set].ambience].map((def) => ({ set, def }));
  if (first) queue.unshift(...defs);
  else queue.push(...defs);
  if (!rendering) {
    rendering = true;
    idle(next);
  }
}

function next(): void {
  const job = queue.shift();
  if (!job) {
    rendering = false;
    return;
  }
  void renderAll(job.def).then((set) => {
    clips.set(`${job.set}:${job.def.id}`, set);
    idle(next);
  });
}

function idle(fn: () => void): void {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 500 });
  else setTimeout(fn, 30);
}

/**
 * The world whose sounds play (a chapter id), or null for the defaults with no world sounds (the Tutorial,
 * the Labs, the menus). Its set renders now if it hasn't yet, ahead of the rest.
 */
export function setSoundWorld(id: string | null): void {
  const known = id && SOUND_SETS[id] ? id : null;
  if (known === world) return;
  world = known;
  if (known) render(known, true);
  scheduleAmbience();
}

/** World sounds stop while the game has stopped drawing (a minute idle) and come back with the next key or mouse move. */
export function quietAmbience(on: boolean): void {
  if (on === quiet) return;
  quiet = on;
  scheduleAmbience();
}

function scheduleAmbience(): void {
  window.clearTimeout(ambientTimer);
  if (!world || quiet || document.hidden || !SOUND_SETS[world].ambience.length) return;
  const [lo, hi] = AMBIENT_GAP_S;
  ambientTimer = window.setTimeout(playAmbient, (lo + Math.random() * (hi - lo)) * 1000);
}

/** One world sound, picked by weight and never the same twice running. */
function playAmbient(): void {
  const all = world ? SOUND_SETS[world].ambience : [];
  const defs = all.length > 1 ? all.filter((d) => d.id !== lastAmbient) : all;
  let pick = Math.random() * defs.reduce((sum, d) => sum + (d.weight ?? 1), 0);
  const def = defs.find((d) => (pick -= d.weight ?? 1) < 0);
  if (def && ambience && volume.ambience > 0) {
    lastAmbient = def.id;
    start(`${world}:${def.id}`, ambience, 0);
  }
  scheduleAmbience();
}

/**
 * Play a sound now, or `delay` seconds from now: the world's own if it has one, else the default. A version is
 * picked at random, never the same twice running. Returns a way to call it off (a sound waiting for an
 * animation that was skipped).
 */
export function sfx(id: SoundId, delay = 0): () => void {
  if (!effects || volume.effects === 0) return () => {};
  const own = world && clips.has(`${world}:${id}`) ? `${world}:${id}` : `default:${id}`;
  return start(own, effects, delay);
}

function start(key: string, bus: GainNode, delay: number): () => void {
  const set = clips.get(key);
  if (!ctx || ctx.state !== 'running' || !set) return () => {};
  let pick = Math.floor(Math.random() * set.length);
  if (set.length > 1 && pick === last.get(key)) pick = (pick + 1) % set.length;
  last.set(key, pick);
  const src = ctx.createBufferSource();
  src.buffer = set[pick];
  src.connect(bus);
  src.start(ctx.currentTime + delay);
  return () => src.stop();
}

/** Which clips are rendered (the headless check reads it as `window.skytumbleSounds()`). */
export function soundsReady(): string[] {
  return [...clips.keys()];
}
