// The sound sheet (`/sounds.html`, dev server only; *Sound* in DESIGN.md): every sound rendered from its recipe,
// with a button to play it, its waveform, its loudness, and what each layer does. Sounds are tuned here
// before they go in the game, as the tile sheets do for looks.

import { SOUND_SETS } from './audio/sfx';
import { renderAll, type SoundDef } from './audio/synth';

interface Rendered {
  /** The set it's in: `default`, or a world's chapter id. */
  set: string;
  def: SoundDef;
  clips: AudioBuffer[];
  peak: number;
  card: HTMLElement;
}

// `w` plays the shared walk, Shift and a world's first letter its own (G First Glade, F Frost Isle).
const KEYS = '1234567890qertyuiopasdfhjklzxcvbnm';
const ROLL_MS = 170; // the game's roll (src/render/world.ts)

let audio: AudioContext | null = null;
let master: GainNode | null = null;
const volume = document.querySelector<HTMLInputElement>('#volume')!;

/** Browsers start sound only after a click or key, so the playing context is made on the first one. */
function out(): { ctx: AudioContext; to: GainNode } {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.connect(audio.destination);
  }
  master!.gain.value = Number(volume.value);
  return { ctx: audio, to: master! };
}

volume.addEventListener('input', () => master && (master.gain.value = Number(volume.value)));

/** Play one clip of a sound, a random variant, `delay` seconds from now. */
function play(r: Rendered, delay = 0, variant?: number): void {
  const { ctx, to } = out();
  const src = ctx.createBufferSource();
  src.buffer = r.clips[variant ?? Math.floor(Math.random() * r.clips.length)];
  src.connect(to);
  src.start(ctx.currentTime + delay);
  r.card.classList.add('playing');
  setTimeout(() => r.card.classList.remove('playing'), (delay + src.buffer.duration) * 1000);
}

function peakOf(clips: AudioBuffer[]): number {
  let peak = 0;
  for (const c of clips) for (const v of c.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
  return peak;
}

/** The waveform: for each pixel column, the lowest and highest sample in it, drawn as a bar. */
function drawWave(canvas: HTMLCanvasElement, clip: AudioBuffer): void {
  const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
  const h = (canvas.height = 56 * devicePixelRatio);
  const g = canvas.getContext('2d')!;
  const data = clip.getChannelData(0);
  const per = data.length / w;
  g.fillStyle = '#7fb6ff';
  for (let x = 0; x < w; x++) {
    let lo = 0;
    let hi = 0;
    for (let i = Math.floor(x * per); i < Math.floor((x + 1) * per); i++) {
      lo = Math.min(lo, data[i]);
      hi = Math.max(hi, data[i]);
    }
    g.fillRect(x, h / 2 - hi * (h / 2), 1, Math.max(1, (hi - lo) * (h / 2)));
  }
  // A tick every 100 ms, to read lengths against.
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let t = 0.1; t < clip.duration; t += 0.1) g.fillRect((t / clip.duration) * w, h - 6 * devicePixelRatio, 1, 6 * devicePixelRatio);
}

/**
 * Roughly how loud a sound is on laptop speakers: the low part they can't play is cut away (a simple highpass
 * near 250 Hz), then the loudest 50 ms is measured (its RMS, the average power). Peak alone overrates a sound
 * with a deep body, which small speakers drop.
 */
function speakerLoudness(clip: AudioBuffer): number {
  const data = clip.getChannelData(0);
  const a = Math.exp((-2 * Math.PI * 250) / clip.sampleRate);
  const hp = new Float32Array(data.length);
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < data.length; i++) {
    prevOut = a * (prevOut + data[i] - prevIn);
    prevIn = data[i];
    hp[i] = prevOut;
  }
  const win = Math.floor(clip.sampleRate * 0.05);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < hp.length; i++) {
    sum += hp[i] * hp[i];
    if (i >= win) sum -= hp[i - win] * hp[i - win];
    best = Math.max(best, sum);
  }
  return Math.sqrt(best / win);
}

const db = (v: number) => (v > 0 ? `${(20 * Math.log10(v)).toFixed(1)} dB` : 'silent');

async function main(): Promise<void> {
  const root = document.querySelector('#groups')!;
  const rendered: Rendered[] = [];
  // `/sounds.html?world=crystal` renders one world's sounds alone, `?world=default` the shared set and mechanics.
  const only = new URLSearchParams(location.search).get('world');
  for (const [set, { sounds, ambience, bed }] of Object.entries(SOUND_SETS)) {
    if (only && set !== only) continue;
    for (const def of [...sounds, ...(bed ? [bed] : []), ...ambience]) rendered.push({ set, def, clips: await renderAll(def), peak: 0, card: document.createElement('section') });
  }
  root.innerHTML = '';
  const byId = new Map(rendered.map((r) => [`${r.set}:${r.def.id}`, r]));
  const groups = [...new Set(rendered.map((r) => r.def.group))];
  let keyIndex = 0;
  const keyed = new Map<string, () => void>();
  for (const group of groups) {
    const h = document.createElement('h2');
    h.textContent = group;
    const grid = document.createElement('div');
    grid.className = 'grid';
    root.append(h, grid);
    for (const r of rendered.filter((x) => x.def.group === group)) {
      r.peak = peakOf(r.clips);
      const key = KEYS[keyIndex++] ?? '';
      const card = r.card;
      card.className = 'card';
      const n = r.clips.length;
      // A world's sound that replaces a shared one can play the shared one, to compare.
      const shared = r.set !== 'default' ? byId.get(`default:${r.def.id}`) : undefined;
      const ms = Math.round(r.clips[0].duration * 1000);
      card.innerHTML = `
        <div class="top"><h3>${r.def.name}</h3>
          ${shared ? '<button class="shared">Shared one</button>' : ''}
          ${n > 1 ? `<button class="each">All ${n}</button>` : ''}
          <button class="play">Play${key ? ` <kbd>${key}</kbd>` : ''}</button></div>
        <canvas></canvas>
        <div class="stats">${ms} ms · peak ${r.peak > 0.99 ? `<span class="warn">${db(r.peak)} (clips)</span>` : db(r.peak)} · on laptop speakers ${db(speakerLoudness(r.clips[0]))}${n > 1 ? ` · ${n} versions, one picked at random each play` : ''}</div>
        <ul>${r.def.parts.map((p) => `<li>${p}</li>`).join('')}</ul>`;
      grid.append(card);
      drawWave(card.querySelector('canvas')!, r.clips[0]);
      const go = () => play(r);
      if (key) keyed.set(key, go);
      card.querySelector('.play')!.addEventListener('click', go);
      card.querySelector('.each')?.addEventListener('click', () => r.clips.forEach((_, i) => play(r, i * Math.max(0.45, r.clips[0].duration + 0.2), i)));
      if (shared) card.querySelector('.shared')!.addEventListener('click', () => play(shared));
    }
    const walkOf = group === 'The block' || group.endsWith(': the block') ? rendered.find((x) => x.def.group === group)!.set : null;
    if (walkOf) {
      // A walk: lying and standing rolls alternating at the game's pace, the way a player hears them.
      const card = document.createElement('section');
      card.className = 'card';
      const walkKey = walkOf === 'default' ? 'w' : group[0].toUpperCase();
      card.innerHTML = `<div class="top"><h3>A walk of eight rolls</h3><button class="play">Play <kbd>${walkKey === 'w' ? 'w' : `Shift ${walkKey}`}</kbd></button></div>
        <ul><li>Lying and standing rolls taking turns, one every ${ROLL_MS + 80} ms (the game's ${ROLL_MS} ms roll and a short pause), each a random version. This is how they'll be heard most: listen for whether it grates.</li></ul>`;
      grid.append(card);
      const walk = () => {
        for (let i = 0; i < 8; i++) play(byId.get(`${walkOf}:${i % 2 ? 'stand' : 'roll'}`)!, (i * (ROLL_MS + 80)) / 1000);
      };
      keyed.set(walkKey, walk);
      card.querySelector('.play')!.addEventListener('click', walk);
    }
  }
  document.addEventListener('keydown', (e) => (e.shiftKey ? keyed.get(e.key.toUpperCase()) : keyed.get(e.key.toLowerCase()))?.());
  // For the headless check (play.mjs PAGE_JS): every sound's length, peak and versions.
  (window as unknown as { soundCheck: unknown }).soundCheck = rendered.map((r) => ({ id: r.set === 'default' ? r.def.id : `${r.set}:${r.def.id}`, ms: Math.round(r.clips[0].duration * 1000), peak: Number(r.peak.toFixed(3)), laptopDb: Number((20 * Math.log10(speakerLoudness(r.clips[0]))).toFixed(1)), versions: r.clips.length }));
}

void main();
