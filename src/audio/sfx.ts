// Playing sounds in the game (*Sound* in DESIGN.md). Every clip is rendered once, in the background after
// the page loads, so a key only starts a clip that's ready: sound never holds up a move. Browsers allow
// sound only after a key or a click, so the audio context starts on the first one.

import { SHARED } from './shared';
import { renderAll, type SoundDef } from './synth';

export type SoundId = 'roll' | 'stand' | 'bump' | 'fall' | 'win' | 'star1' | 'star2' | 'star3' | 'unlock' | 'undo' | 'restart' | 'menuMove' | 'menuSelect' | 'menuBack';

let ctx: AudioContext | null = null;
let effects: GainNode | null = null;
let ambience: GainNode | null = null;
const volume = { effects: 0.8, ambience: 0.6 };
const clips = new Map<string, AudioBuffer[]>();
const last = new Map<string, number>();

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

/**
 * Render every clip a little at a time, between frames, so loading sound never costs a frame; and start the
 * audio context on the first key or click.
 */
export function prepareSounds(): void {
  for (const type of ['keydown', 'pointerdown'] as const) window.addEventListener(type, wake, { capture: true });
  const queue: SoundDef[] = [...SHARED];
  const next = () => {
    const def = queue.shift();
    if (!def) return;
    void renderAll(def).then((set) => {
      clips.set(def.id, set);
      idle(next);
    });
  };
  idle(next);
}

function idle(fn: () => void): void {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 500 });
  else setTimeout(fn, 30);
}

/**
 * Play a sound now, or `delay` seconds from now. A version is picked at random, never the same twice running.
 * Returns a way to call it off (a sound waiting for an animation that was skipped).
 */
export function sfx(id: SoundId, delay = 0): () => void {
  const none = () => {};
  if (!ctx || ctx.state !== 'running' || !effects || volume.effects === 0) return none;
  const set = clips.get(id);
  if (!set) return none;
  let pick = Math.floor(Math.random() * set.length);
  if (set.length > 1 && pick === last.get(id)) pick = (pick + 1) % set.length;
  last.set(id, pick);
  const src = ctx.createBufferSource();
  src.buffer = set[pick];
  src.connect(effects);
  src.start(ctx.currentTime + delay);
  return () => src.stop();
}

/** Which clips are rendered (the headless check reads it as `window.skytumbleSounds()`). */
export function soundsReady(): string[] {
  return [...clips.keys()];
}
