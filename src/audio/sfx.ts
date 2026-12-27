// Playing sounds in the game (*Sound* in DESIGN.md). Every clip is rendered once, in the background, so a key
// only starts a clip that's ready: sound never holds up a move. Browsers allow sound only after a key or a
// click, so the audio context starts on the first one.
//
// The default set (the shared sounds and the mechanics) renders after the page loads; a world's own set when
// the game first enters that world, and a world's sounds come first there, the defaults otherwise.

import { CINDER_AMBIENCE, CINDER_BED, CINDER_BLOCK, CINDER_MECHANICS } from './cinder';
import { CRYSTAL_MECHANICS, SPIRES_AMBIENCE, SPIRES_BED, SPIRES_BLOCK } from './crystal';
import { MINE_AMBIENCE, MINE_BED, MINE_BLOCK, MINE_MECHANICS } from './mine';
import { CAY_AMBIENCE, CAY_BED, CAY_BLOCK, CAY_MECHANICS } from './cay';
import { FROST_AMBIENCE, FROST_BED, FROST_BLOCK, ICE_SOUNDS } from './frost';
import { GLADE_AMBIENCE, GLADE_BED, GLADE_BLOCK, MECHANICS } from './glade';
import { HOLLOW_AMBIENCE, HOLLOW_BED, HOLLOW_BLOCK, HOLLOW_MECHANICS } from './hollow';
import { PAD_SOUNDS, PEAKS_AMBIENCE, PEAKS_BED, PEAKS_BLOCK } from './peaks';
import { FLIP_SOUNDS, STAR_AMBIENCE, STAR_BED, STAR_BLOCK } from './starfall';
import { PORTAL_SOUNDS } from './portal';
import { SPLATTER_AMBIENCE, SPLATTER_BED, SPLATTER_BLOCK, SPLATTER_MECHANICS, SPLATTER_TUBES } from './splatter';
import { TOY_AMBIENCE, TOY_BED, TOY_BLOCK, TOY_MECHANICS } from './toybox';
import { SHARED } from './shared';
import { renderAll, type SoundDef } from './synth';

export type SoundId =
  | 'roll' | 'stand' | 'arrive' | 'bump' | 'tipIn' | 'fall' | 'sink' | 'win' | 'perfect' | 'star1' | 'star2' | 'star3' | 'unlock' | 'undo' | 'restart'
  | 'menuMove' | 'menuSelect' | 'menuBack' | 'turnLeft' | 'turnRight'
  | 'promptOpen' | 'promptClose' | 'promptKey' | 'promptBackspace' | 'phraseAccepted' | 'phraseRefused'
  | 'switch' | 'heavySwitch' | 'wallUp' | 'wallDown' | 'bridgeOut' | 'bridgeIn' | 'bridgeStep'
  | 'hedgeTip' | 'hedgeLand' | 'hedgeLost' | 'hedgeBrush' | 'hedgeGrow' | 'plankCreak' | 'plankBreak'
  | 'iceStep' | 'iceSlide' | 'beltPush'
  | 'padLaunch' | 'padWall'
  | 'flipUp' | 'flipDown' | 'ringLock' | 'ringOpen' | 'ringRattle' | 'peekIn' | 'peekOut'
  | 'shapeGrow' | 'shapeShrink' | 'tubeRide' | 'tubePop'
  | 'split' | 'join' | 'swap' | 'paint' | 'paintMix' | 'paintMud' | 'wash' | 'gateDown' | 'gateUp'
  | 'lightOn' | 'lightOut' | 'lightTick' | 'holdDown' | 'holdUp' | 'rewind'
  | 'waterRide' | 'waterSettle' | 'stoneNudge' | 'stoneLodge' | 'stoneLost' | 'sluice'
  | 'burn' | 'lavaCut' | 'lavaPour' | 'lavaChurn' | 'stoneCool' | 'ashOn' | 'ashSpend'
  | 'crateRise' | 'crateKick' | 'fling' | 'crateLost' | 'fuse' | 'crateBlast' | 'mineBlast' | 'chargeDrop' | 'dispense' | 'unearth'
  | 'beamOn' | 'beamOff' | 'crystalLit' | 'crystalDark' | 'crystalMelt' | 'paneOn' | 'paneOff' | 'beamBlocked' | 'gemOn' | 'gemOff' | 'gemRoll' | 'gemStand' | 'beamSplit' | 'beltTurn' | 'plateTurn'
  | 'portal' | 'portalStone';

/**
 * Every world's sounds: the defaults, then each world's own, by chapter id. `ambience` are the world sounds
 * that come one at a time, `gap` seconds apart (at random in between); `bed` is the sound under everything,
 * looping the whole time in that world, the one you'd know the world by with your eyes shut (the user, 2026-12-18).
 */
export const SOUND_SETS: Record<string, { sounds: SoundDef[]; ambience: SoundDef[]; bed?: SoundDef; gap?: [number, number] }> = {
  default: { sounds: [...SHARED, ...MECHANICS, ...ICE_SOUNDS, ...PAD_SOUNDS, ...FLIP_SOUNDS, ...TOY_MECHANICS, ...SPLATTER_MECHANICS, ...HOLLOW_MECHANICS, ...CAY_MECHANICS, ...CINDER_MECHANICS, ...MINE_MECHANICS, ...CRYSTAL_MECHANICS, ...PORTAL_SOUNDS], ambience: [] },
  glade: { sounds: GLADE_BLOCK, ambience: GLADE_AMBIENCE, bed: GLADE_BED, gap: [3, 6] },
  frost: { sounds: FROST_BLOCK, ambience: FROST_AMBIENCE, bed: FROST_BED, gap: [6, 12] },
  wind: { sounds: PEAKS_BLOCK, ambience: PEAKS_AMBIENCE, bed: PEAKS_BED, gap: [8, 16] },
  star: { sounds: STAR_BLOCK, ambience: STAR_AMBIENCE, bed: STAR_BED, gap: [5, 10] },
  toy: { sounds: TOY_BLOCK, ambience: TOY_AMBIENCE, bed: TOY_BED, gap: [20, 40] },
  paint: { sounds: [...SPLATTER_BLOCK, ...SPLATTER_TUBES], ambience: SPLATTER_AMBIENCE, bed: SPLATTER_BED, gap: [8, 16] },
  hollow: { sounds: HOLLOW_BLOCK, ambience: HOLLOW_AMBIENCE, bed: HOLLOW_BED, gap: [10, 20] },
  cay: { sounds: CAY_BLOCK, ambience: CAY_AMBIENCE, bed: CAY_BED, gap: [8, 16] },
  cinder: { sounds: CINDER_BLOCK, ambience: CINDER_AMBIENCE, bed: CINDER_BED, gap: [9, 18] },
  mine: { sounds: MINE_BLOCK, ambience: MINE_AMBIENCE, bed: MINE_BED, gap: [6, 12] },
  crystal: { sounds: SPIRES_BLOCK, ambience: SPIRES_AMBIENCE, bed: SPIRES_BED, gap: [8, 16] },
};

/** World sounds come one at a time, this many seconds apart (at random in between), unless a world sets its own. */
const AMBIENT_GAP_S: [number, number] = [10, 20];
/** A bed fades in over this long on entering a world, and out over the second when leaving or going quiet. */
const BED_FADE_S: [number, number] = [3, 1.5];

let ctx: AudioContext | null = null;
let effects: GainNode | null = null;
let ambience: GainNode | null = null;
let muffler: BiquadFilterNode | null = null;
/** The muffler's frequency open, and while peeking (Starfall's set, 2026-12-19: "as if heard through the floor"). */
const [OPEN_HZ, MUFFLED_HZ] = [20000, 700];

/** Holding Space to look at the other floor muffles the bed and the world sounds, eased over a quarter second. */
export function muffleWorld(on: boolean): void {
  if (!ctx || !muffler) return;
  const now = ctx.currentTime;
  muffler.frequency.cancelScheduledValues(now);
  muffler.frequency.setValueAtTime(muffler.frequency.value, now);
  muffler.frequency.exponentialRampToValueAtTime(on ? MUFFLED_HZ : OPEN_HZ, now + 0.25);
}
const volume = { effects: 0.8, ambience: 0.6 };
/** Rendered clips by `set:id`. */
const clips = new Map<string, AudioBuffer[]>();
const last = new Map<string, number>();
/** Clips queued or rendered, as `set:id`. */
const queued = new Set<string>();
const queue: { set: string; def: SoundDef }[] = [];
let rendering = false;
let world: string | null = null;
let quiet = false;
let ambientTimer = 0;
let lastAmbient = '';
/**
 * While the sky map is open, the world heard is the island under the pointer (its bed alone), or none:
 * undefined when the map is closed and the level's world plays.
 */
let preview: string | null | undefined;
/** A menu is open over the level (the pause menu, Settings, the main menu): the world is silent. */
let paused = false;
/** The world sound playing now, to cut when the game pauses. */
let ambientPlaying: StopSound | null = null;
/** The same for those the scenery cued: two can overlap (thunder over an eruption). */
let cuesPlaying: StopSound[] = [];
/** Leaving the level (a menu, the main menu) cuts its sounds this quickly: at once, short of a click. */
const CUT_S = 0.03;

/**
 * A menu opened or closed over the level. Open, the world's sounds stop at once, the one playing too (the user,
 * 2026-12-18: "ambient sounds of that biome are killed once in the pause menu or exiting to the main menu").
 */
export function pauseAmbience(on: boolean): void {
  if (on === paused) return;
  paused = on;
  scheduleAmbience();
}
/** A bed's fades on the map are quick, to follow the pointer. */
const PREVIEW_FADE_S: [number, number] = [0.6, 0.5];
/** The bed playing now, and whose. */
let bed: { world: string; src: AudioBufferSourceNode; level: GainNode } | null = null;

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
    // The world's sounds pass a lowpass, open but for a peek (`muffleWorld`).
    muffler = ctx.createBiquadFilter();
    muffler.type = 'lowpass';
    muffler.frequency.value = OPEN_HZ;
    muffler.Q.value = 0.5;
    effects.connect(ctx.destination);
    ambience.connect(muffler).connect(ctx.destination);
    setVolumes(volume);
  }
  if (ctx.state === 'suspended') void ctx.resume().then(updateBed);
  updateBed();
}

/** Start the audio context on the first key or click, and render the default set between frames. */
export function prepareSounds(): void {
  for (const type of ['keydown', 'pointerdown'] as const) window.addEventListener(type, wake, { capture: true });
  document.addEventListener('visibilitychange', scheduleAmbience);
  render('default');
}

/**
 * Queue a set's clips to render (or only `some` of them), one at a time in idle moments; `first` puts them
 * ahead of anything waiting. A clip already queued isn't queued again.
 */
function render(set: string, first = false, some?: SoundDef[]): void {
  if (!SOUND_SETS[set]) return;
  const { sounds, ambience: around, bed: under } = SOUND_SETS[set];
  // The bed first: it's what's heard all the time.
  // Then the block's, and what the scenery cues before what comes by chance: a cue can't wait (the first eruption is 9 seconds in).
  const wanted = some ?? [...(under ? [under] : []), ...sounds, ...around.filter((d) => d.cue), ...around.filter((d) => !d.cue)];
  // Asked for first, a clip still waiting moves to the front (a hovered island's bed).
  if (first) {
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].set === set && wanted.includes(queue[i].def)) queue.splice(i, 1);
    for (const def of wanted) if (!clips.has(`${set}:${def.id}`)) queued.delete(`${set}:${def.id}`);
  }
  const defs = wanted.filter((def) => !queued.has(`${set}:${def.id}`)).map((def) => ({ set, def }));
  for (const { def } of defs) queued.add(`${set}:${def.id}`);
  if (!defs.length) return;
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
  // A sound that fails to render is skipped, never left to stall the queue: one did, 2026-12-19, and every sound
  // after it (the Space-bar peek's) stayed silent.
  void renderAll(job.def)
    .then((set) => {
      clips.set(`${job.set}:${job.def.id}`, set);
      if (job.def === SOUND_SETS[job.set].bed) updateBed();
    })
    .catch((e) => console.error(`[sound] ${job.set}:${job.def.id} failed to render`, e))
    .finally(() => idle(next));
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

/**
 * The sky map opened or closed. Open, the level's sounds stop (the user: "when i press esc and go to the map
 * from within a level, i should not be hearing the sounds anymore") and every world's bed renders, for hovering.
 */
export function mapSounds(open: boolean): void {
  preview = open ? null : undefined;
  if (open) for (const [set, { bed: under }] of Object.entries(SOUND_SETS)) if (under) render(set, true, [under]);
  scheduleAmbience();
}

/** The island under the pointer on the sky map: its world's bed plays (a world with none, or null: silence). */
export function previewWorld(id: string | null): void {
  if (preview === undefined) return;
  const next = id && SOUND_SETS[id]?.bed ? id : null;
  if (next === preview) return;
  preview = next;
  if (next) render(next, true, [SOUND_SETS[next].bed!]);
  updateBed();
}

function scheduleAmbience(): void {
  updateBed();
  window.clearTimeout(ambientTimer);
  if (preview !== undefined || paused || !world || quiet || document.hidden) {
    ambientPlaying?.(CUT_S);
    ambientPlaying = null;
    for (const stop of cuesPlaying) stop(CUT_S);
    cuesPlaying = [];
  }
  if (preview !== undefined || paused || !world || quiet || document.hidden || !SOUND_SETS[world].ambience.length) return;
  const [lo, hi] = SOUND_SETS[world].gap ?? AMBIENT_GAP_S;
  ambientTimer = window.setTimeout(playAmbient, (lo + Math.random() * (hi - lo)) * 1000);
}

/** Start the world's bed if it should be playing and isn't, or fade out one that shouldn't be. */
function updateBed(): void {
  const heard = preview !== undefined ? preview : paused ? null : world;
  const def = heard ? SOUND_SETS[heard].bed : undefined;
  const want = def && !quiet && !document.hidden && ctx?.state === 'running' && ambience ? heard : null;
  if (bed && bed.world === want) return;
  const [fadeIn, slowOut] = preview !== undefined ? PREVIEW_FADE_S : BED_FADE_S;
  // Leaving for a menu, or the main menu, cuts the bed at once; only a change of world fades it.
  const fadeOut = want === null && preview === undefined ? CUT_S : slowOut;
  if (bed && ctx) {
    const { src, level } = bed;
    const now = ctx.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setValueAtTime(level.gain.value, now);
    level.gain.linearRampToValueAtTime(0, now + fadeOut);
    src.stop(now + fadeOut + 0.05);
    bed = null;
  }
  const clip = want && def ? clips.get(`${want}:${def.id}`)?.[0] : undefined;
  if (!want || !clip || !ctx || !ambience) return;
  const src = ctx.createBufferSource();
  src.buffer = clip;
  src.loop = true;
  const level = ctx.createGain();
  const now = ctx.currentTime;
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(1, now + fadeIn);
  src.connect(level).connect(ambience);
  // Somewhere in the loop at random, so it never starts the same way.
  src.start(now, Math.random() * clip.duration);
  bed = { world: want, src, level };
}

/** One world sound, picked by weight and never the same twice running. */
function playAmbient(): void {
  const all = world ? SOUND_SETS[world].ambience.filter((d) => !d.cue) : [];
  const defs = all.length > 1 ? all.filter((d) => d.id !== lastAmbient) : all;
  let pick = Math.random() * defs.reduce((sum, d) => sum + (d.weight ?? 1), 0);
  const def = defs.find((d) => (pick -= d.weight ?? 1) < 0);
  if (def && ambience && volume.ambience > 0) {
    lastAmbient = def.id;
    ambientPlaying = start(`${world}:${def.id}`, ambience, 0);
  }
  scheduleAmbience();
}

/** Something in the world's scenery made its sound (the whale's breath, as her dust goes up): heard like its other world sounds. `into` joins it that many seconds in. False if it couldn't be heard now. */
export function cueAmbience(id: string, into = 0): boolean {
  if (!world || paused || quiet || preview !== undefined || document.hidden || !ambience || volume.ambience === 0) return false;
  const key = `${world}:${id}`;
  if (ctx?.state !== 'running' || !clips.has(key) || !SOUND_SETS[world].ambience.some((d) => d.cue && d.id === id)) return false;
  cuesPlaying = [...cuesPlaying.slice(-3), start(key, ambience, 0, 1, 1, into)];
  return true;
}

/**
 * Play a sound now, or `delay` seconds from now: the world's own if it has one, else the default. A version is
 * picked at random, never the same twice running. Returns a way to call it off (a sound waiting for an
 * animation that was skipped).
 */
/** Stops a playing sound: at once, or fading out over `fade` seconds (a slide's glass tone as the block stops). */
export type StopSound = (fade?: number) => void;

/** `gain` plays it softer: the scenes that play themselves behind the main menu and How To Play. */
export function sfx(id: SoundId, delay = 0, rate = 1, gain = 1): StopSound {
  if (!effects || volume.effects === 0) return () => {};
  const own = world && clips.has(`${world}:${id}`) ? `${world}:${id}` : `default:${id}`;
  return start(own, effects, delay, rate, gain);
}

/** `rate` plays a clip faster and higher (a chain of mines going off a step higher each). */
function start(key: string, bus: GainNode, delay: number, rate = 1, gain = 1, into = 0): StopSound {
  const set = clips.get(key);
  if (!ctx || ctx.state !== 'running' || !set) return () => {};
  let pick = Math.floor(Math.random() * set.length);
  if (set.length > 1 && pick === last.get(key)) pick = (pick + 1) % set.length;
  last.set(key, pick);
  const src = ctx.createBufferSource();
  src.buffer = set[pick];
  src.playbackRate.value = rate;
  const level = ctx.createGain();
  level.gain.value = gain;
  if (into > 0) {
    // Joined part way through, it eases in rather than clicking.
    level.gain.setValueAtTime(0, ctx.currentTime);
    level.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.6);
  }
  src.connect(level).connect(bus);
  src.start(ctx.currentTime + delay, into);
  return (fade = 0) => {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (fade <= 0) return src.stop();
    level.gain.setValueAtTime(gain, now);
    level.gain.linearRampToValueAtTime(0, now + fade);
    src.stop(now + fade + 0.02);
  };
}

/** Which clips are rendered (the headless check reads it as `window.skytumbleSounds()`). */
export function soundsReady(): string[] {
  return [...clips.keys()];
}

/** The world whose bed is playing, if any (for the headless check). */
export function bedPlaying(): string | null {
  return bed?.world ?? null;
}
