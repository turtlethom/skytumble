/**
 * The sound designer (dev server only, `/designer.html`; not in the build): every layer a bridge or wall sound
 * could be made of, on sliders, rendered with the game's own synth parts, so the user can shape the sound they
 * hear in their head and send back the numbers (2026-12-18, after two rounds of candidates missed: "make
 * something where i can configure it dynamically in some sort of link i can open, then tell you the numerical
 * values of what i want").
 */
import { BELL, MARIMBA, METAL, STONE, WOOD, bar, gainTo, noise, render, room, tone, type Kit, type SoundDef } from './audio/synth';

const MATERIALS: Record<string, number[]> = {
  wood: WOOD,
  metal: METAL,
  stone: STONE,
  glass: [1, 2.32, 4.25, 6.63],
  bell: BELL,
  marimba: MARIMBA,
  pure: [1],
};
const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
const FILTERS = ['lowpass', 'bandpass', 'highpass'];

type Param = { key: string; label: string; min?: number; max?: number; step?: number; options?: string[]; unit?: string };
type Layer = { id: string; title: string; note: string; params: Param[] };

const LAYERS: Layer[] = [
  {
    id: 'hit',
    title: 'Hit',
    note: 'Something struck: a bar of the chosen material. Brightness is how loud its upper partials are (low = dull thunk, high = ringing).',
    params: [
      { key: 'hit.material', label: 'Material', options: Object.keys(MATERIALS) },
      { key: 'hit.pitch', label: 'Pitch', min: 40, max: 3000, step: 1, unit: 'Hz' },
      { key: 'hit.decay', label: 'Ring time', min: 0.005, max: 1.5, step: 0.005, unit: 's' },
      { key: 'hit.bright', label: 'Brightness', min: 0, max: 1, step: 0.01 },
      { key: 'hit.gain', label: 'Level', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'run',
    title: 'Run (repeat the hit)',
    note: 'Plays the hit several times in a row, like tiles clicking into place. Count 1 = a single hit. Step is how far each repeat moves in pitch (semitones; minus goes down).',
    params: [
      { key: 'run.count', label: 'Count', min: 1, max: 12, step: 1 },
      { key: 'run.gap', label: 'Gap', min: 0.01, max: 0.2, step: 0.001, unit: 's' },
      { key: 'run.step', label: 'Pitch step', min: -12, max: 12, step: 0.5, unit: 'st' },
      { key: 'run.falloff', label: 'Each softer by', min: 0, max: 0.5, step: 0.01 },
    ],
  },
  {
    id: 'body',
    title: 'Body (low tone)',
    note: 'A plain tone under the hit: the weight. A low sine that drops in pitch is a thud; higher with square or sawtooth it turns synthetic. Pitch shape: "fall" glides from Pitch to Ends at; "rise then fall" climbs from Pitch to Rises to (at Peak at), then falls to Ends at by the end of Decay. Rises to and Peak at only count for "rise then fall".',
    params: [
      { key: 'body.wave', label: 'Wave', options: WAVES },
      { key: 'body.pitch', label: 'Pitch', min: 30, max: 2000, step: 1, unit: 'Hz' },
      { key: 'body.shape', label: 'Pitch shape', options: ['fall', 'rise then fall'] },
      { key: 'body.peak', label: 'Rises to', min: 30, max: 3000, step: 1, unit: 'Hz' },
      { key: 'body.peakAt', label: 'Peak at', min: 0.005, max: 1, step: 0.005, unit: 's' },
      { key: 'body.glide', label: 'Ends at', min: 20, max: 2000, step: 1, unit: 'Hz' },
      { key: 'body.attack', label: 'Attack', min: 0.001, max: 0.3, step: 0.001, unit: 's' },
      { key: 'body.decay', label: 'Decay', min: 0.01, max: 1.5, step: 0.01, unit: 's' },
      { key: 'body.gain', label: 'Level', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'noise',
    title: 'Noise (air, scrape, whoosh)',
    note: 'Filtered noise. Short and lowpassed = the contact of an impact; long with a sweep = a whoosh or a slide. Keep it smooth (low frequencies, longer attack) to stay off the sand sound.',
    params: [
      { key: 'noise.filter', label: 'Filter', options: FILTERS },
      { key: 'noise.freq', label: 'Frequency', min: 50, max: 8000, step: 1, unit: 'Hz' },
      { key: 'noise.sweep', label: 'Sweeps to', min: 50, max: 8000, step: 1, unit: 'Hz' },
      { key: 'noise.q', label: 'Narrowness (Q)', min: 0.3, max: 12, step: 0.1 },
      { key: 'noise.attack', label: 'Attack', min: 0.001, max: 0.5, step: 0.001, unit: 's' },
      { key: 'noise.decay', label: 'Decay', min: 0.005, max: 1.5, step: 0.005, unit: 's' },
      { key: 'noise.gain', label: 'Level', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'hum',
    title: 'Hum (while it moves)',
    note: 'A held tone for the time the piece moves (set by Length), gliding by Glide semitones: a motor, a drone, a rising synth swoop.',
    params: [
      { key: 'hum.wave', label: 'Wave', options: WAVES },
      { key: 'hum.pitch', label: 'Pitch', min: 30, max: 2000, step: 1, unit: 'Hz' },
      { key: 'hum.glide', label: 'Glide', min: -24, max: 24, step: 0.5, unit: 'st' },
      { key: 'hum.length', label: 'Length', min: 0.05, max: 1.5, step: 0.01, unit: 's' },
      { key: 'hum.tone', label: 'Muffle (lowpass)', min: 100, max: 8000, step: 10, unit: 'Hz' },
      { key: 'hum.gain', label: 'Level', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'end',
    title: 'End hit (as it stops)',
    note: 'A second impact when the piece arrives: a lock, a seat, a slam. Time is when it lands after the start.',
    params: [
      { key: 'end.time', label: 'Time', min: 0.02, max: 1.5, step: 0.005, unit: 's' },
      { key: 'end.material', label: 'Material', options: Object.keys(MATERIALS) },
      { key: 'end.pitch', label: 'Pitch', min: 40, max: 3000, step: 1, unit: 'Hz' },
      { key: 'end.decay', label: 'Ring time', min: 0.005, max: 1.5, step: 0.005, unit: 's' },
      { key: 'end.thud', label: 'Thud under it', min: 0, max: 1, step: 0.01 },
      { key: 'end.gain', label: 'Level', min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: 'space',
    title: 'Space',
    note: 'Where it happens: a room (size, how much of it, how dark) and an echo (delay and how much comes back each time).',
    params: [
      { key: 'space.size', label: 'Room size', min: 0.05, max: 3, step: 0.05, unit: 's' },
      { key: 'space.mix', label: 'Room amount', min: 0, max: 0.9, step: 0.01 },
      { key: 'space.tone', label: 'Room tone', min: 300, max: 10000, step: 10, unit: 'Hz' },
      { key: 'space.echo', label: 'Echo delay', min: 0.02, max: 0.6, step: 0.005, unit: 's' },
      { key: 'space.feedback', label: 'Echo amount', min: 0, max: 0.85, step: 0.01 },
    ],
  },
  {
    id: 'master',
    title: 'Overall',
    note: 'The whole sound: its level and a final muffle (lowpass) over everything.',
    params: [
      { key: 'master.gain', label: 'Level', min: 0, max: 2, step: 0.01 },
      { key: 'master.tone', label: 'Muffle (lowpass)', min: 200, max: 16000, step: 10, unit: 'Hz' },
    ],
  },
];

type Values = Record<string, number | string | boolean>;

const BASE: Values = {
  'hit.on': true, 'hit.material': 'metal', 'hit.pitch': 220, 'hit.decay': 0.08, 'hit.bright': 0.3, 'hit.gain': 0.4,
  'run.on': false, 'run.count': 5, 'run.gap': 0.05, 'run.step': 2, 'run.falloff': 0.05,
  'body.on': true, 'body.wave': 'sine', 'body.pitch': 80, 'body.shape': 'fall', 'body.peak': 400, 'body.peakAt': 0.06, 'body.glide': 55, 'body.attack': 0.002, 'body.decay': 0.15, 'body.gain': 0.4,
  'noise.on': true, 'noise.filter': 'lowpass', 'noise.freq': 900, 'noise.sweep': 900, 'noise.q': 1, 'noise.attack': 0.002, 'noise.decay': 0.03, 'noise.gain': 0.2,
  'hum.on': false, 'hum.wave': 'sawtooth', 'hum.pitch': 60, 'hum.glide': 4, 'hum.length': 0.26, 'hum.tone': 420, 'hum.gain': 0.15,
  'end.on': false, 'end.time': 0.26, 'end.material': 'metal', 'end.pitch': 180, 'end.decay': 0.05, 'end.thud': 0.4, 'end.gain': 0.35,
  'space.on': true, 'space.size': 0.4, 'space.mix': 0.2, 'space.tone': 2500, 'space.echo': 0.12, 'space.feedback': 0,
  'master.on': true, 'master.gain': 1, 'master.tone': 16000,
};

/** Starting points, far apart on purpose: pick the nearest, then shape it. */
const PRESETS: Record<string, Values> = {
  'Blank: one metal hit': {},
  'Yours (2026-12-19): metal ring, body falling 721 → 55 Hz': { 'hit.decay': 0.395, 'body.pitch': 721, 'body.gain': 0.74, 'master.gain': 0.32 },
  'Set aside: your wall sinking (ring 180 Hz, body 600 → 45 Hz)': { 'hit.pitch': 180, 'hit.decay': 0.3, 'body.pitch': 600, 'body.glide': 45, 'body.attack': 0.01, 'body.decay': 0.16, 'body.gain': 0.74, 'master.gain': 0.32 },
  'Set aside: your wall rising (up then down: body 300 → 721 → 55 Hz)': { 'hit.decay': 0.395, 'body.shape': 'rise then fall', 'body.pitch': 300, 'body.peak': 721, 'body.peakAt': 0.06, 'body.glide': 55, 'body.attack': 0.01, 'body.decay': 0.16, 'body.gain': 0.74, 'master.gain': 0.32 },
  'The game now: bridge out (wooden knocks rising)': { 'hit.material': 'wood', 'hit.pitch': 480, 'hit.decay': 0.05, 'hit.bright': 0.4, 'hit.gain': 0.3, 'run.on': true, 'run.count': 4, 'run.gap': 0.065, 'run.step': 1.5, 'run.falloff': 0, 'body.on': false, 'noise.on': false },
  'Heavy iron clunk': { 'hit.pitch': 140, 'hit.decay': 0.09, 'hit.bright': 0.25, 'hit.gain': 0.4, 'master.gain': 0.85, 'body.pitch': 60, 'body.glide': 40, 'body.decay': 0.25, 'body.gain': 0.55, 'noise.freq': 1500, 'noise.gain': 0.3, 'space.mix': 0.3, 'space.size': 0.8, 'space.tone': 1500 },
  'Stone slab dropping': { 'hit.material': 'stone', 'hit.pitch': 200, 'hit.decay': 0.05, 'hit.bright': 0.4, 'body.pitch': 70, 'body.glide': 45, 'body.decay': 0.2, 'body.gain': 0.5, 'noise.freq': 600, 'noise.decay': 0.06, 'noise.gain': 0.35 },
  'Retro blip (rising)': { 'hit.on': false, 'noise.on': false, 'body.wave': 'square', 'body.pitch': 330, 'body.glide': 880, 'body.decay': 0.12, 'body.gain': 0.22, 'space.mix': 0.1 },
  'Soft marimba note': { 'hit.material': 'marimba', 'hit.pitch': 392, 'hit.decay': 0.35, 'hit.bright': 0.3, 'hit.gain': 0.15, 'body.on': false, 'noise.on': false, 'space.mix': 0.25, 'space.feedback': 0.3 },
  'Synth swoosh with a landing': { 'hit.on': false, 'body.on': false, 'noise.filter': 'bandpass', 'noise.freq': 400, 'noise.sweep': 2500, 'noise.q': 2, 'noise.attack': 0.2, 'noise.decay': 0.08, 'noise.gain': 0.5, 'end.on': true, 'end.material': 'wood', 'end.pitch': 160 },
  'Motor slide and lock': { 'hit.on': false, 'noise.on': false, 'body.on': false, 'hum.on': true, 'end.on': true },
};

let values: Values = { ...BASE };
let preset = Object.keys(PRESETS)[0];
let ctx: AudioContext | null = null;
let clip: AudioBuffer | null = null;
let rendering = Promise.resolve();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function num(key: string): number {
  return Number(values[key]);
}
function str(key: string): string {
  return String(values[key]);
}
function on(layer: string): boolean {
  return values[`${layer}.on`] === true;
}
const semis = (st: number) => Math.pow(2, st / 12);

/** A struck bar whose upper partials follow Brightness. */
function strike(k: Kit, o: { t: number; material: string; pitch: number; decay: number; bright: number; gain: number }, out: AudioNode): void {
  const ratios = MATERIALS[o.material] ?? METAL;
  const gains = ratios.map((_, i) => (i === 0 ? 1 : Math.pow(o.bright, i) * 0.8));
  bar(k, { freq: o.pitch, t: o.t, gain: o.gain, decay: o.decay, ratios, gains }, out);
}

function build(): SoundDef {
  let end = 0.3;
  if (on('hit')) end = Math.max(end, (on('run') ? (num('run.count') - 1) * num('run.gap') : 0) + num('hit.decay'));
  if (on('body')) end = Math.max(end, num('body.attack') + num('body.decay'));
  if (on('noise')) end = Math.max(end, num('noise.attack') + num('noise.decay'));
  if (on('hum')) end = Math.max(end, num('hum.length') + 0.1);
  if (on('end')) end = Math.max(end, num('end.time') + num('end.decay') + 0.2);
  const tail = (on('space') ? num('space.size') + (num('space.feedback') > 0 ? num('space.echo') * 6 : 0) : 0) + 0.15;
  return {
    id: 'designer',
    name: 'Designer',
    group: 'Designer',
    seconds: Math.min(4, end + tail),
    parts: [],
    recipe: (k) => {
      const c = k.ctx;
      // Overall: level and muffle, then the space, then the layers.
      const master = c.createBiquadFilter();
      master.type = 'lowpass';
      master.frequency.value = num('master.tone');
      master.connect(gainTo(c, k.out, num('master.gain')));
      let out: AudioNode = master;
      if (on('space')) {
        if (num('space.feedback') > 0) {
          const input = c.createGain();
          const delay = c.createDelay(1);
          delay.delayTime.value = num('space.echo');
          const back = c.createGain();
          back.gain.value = num('space.feedback');
          const dark = c.createBiquadFilter();
          dark.type = 'lowpass';
          dark.frequency.value = num('space.tone');
          input.connect(out);
          input.connect(delay).connect(dark).connect(back).connect(delay);
          back.connect(out);
          out = input;
        }
        const r = room({ ...k, out }, { seconds: num('space.size'), mix: num('space.mix'), tone: num('space.tone') });
        out = r;
      }
      if (on('hit')) {
        const count = on('run') ? num('run.count') : 1;
        for (let i = 0; i < count; i++) {
          strike(k, { t: i * num('run.gap'), material: str('hit.material'), pitch: num('hit.pitch') * semis(i * num('run.step')), decay: num('hit.decay'), bright: num('hit.bright'), gain: num('hit.gain') * Math.pow(1 - num('run.falloff'), i) }, out);
        }
      }
      if (on('body') && str('body.shape') === 'rise then fall') {
        // Up, then down: one oscillator whose pitch climbs to the peak and falls away after it.
        const end = num('body.attack') + num('body.decay');
        const peakAt = Math.min(num('body.peakAt'), end - 0.005);
        const osc = c.createOscillator();
        osc.type = str('body.wave') as OscillatorType;
        osc.frequency.setValueAtTime(num('body.pitch'), 0);
        osc.frequency.exponentialRampToValueAtTime(num('body.peak'), peakAt);
        osc.frequency.exponentialRampToValueAtTime(num('body.glide'), end);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, 0);
        g.gain.linearRampToValueAtTime(num('body.gain'), num('body.attack'));
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(g).connect(out);
        osc.start(0);
        osc.stop(end + 0.05);
      } else if (on('body')) tone(k, { type: str('body.wave') as OscillatorType, freq: num('body.pitch'), glideTo: num('body.glide'), attack: num('body.attack'), decay: num('body.decay'), gain: num('body.gain') }, out);
      if (on('noise')) {
        noise(k, { filter: str('noise.filter') as BiquadFilterType, freq: num('noise.freq'), sweepTo: num('noise.sweep') !== num('noise.freq') ? num('noise.sweep') : undefined, q: num('noise.q'), attack: num('noise.attack'), decay: num('noise.decay'), gain: num('noise.gain') }, out);
      }
      if (on('hum')) {
        const len = num('hum.length');
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = num('hum.tone');
        lp.connect(out);
        const env = c.createGain();
        env.gain.setValueAtTime(0, 0);
        env.gain.linearRampToValueAtTime(num('hum.gain'), 0.03);
        env.gain.setValueAtTime(num('hum.gain'), len);
        env.gain.linearRampToValueAtTime(0, len + 0.08);
        env.connect(lp);
        const osc = c.createOscillator();
        osc.type = str('hum.wave') as OscillatorType;
        osc.frequency.setValueAtTime(num('hum.pitch'), 0);
        osc.frequency.exponentialRampToValueAtTime(num('hum.pitch') * semis(num('hum.glide')), len);
        osc.connect(env);
        osc.start(0);
        osc.stop(len + 0.1);
      }
      if (on('end')) {
        const t = num('end.time');
        strike(k, { t, material: str('end.material'), pitch: num('end.pitch'), decay: num('end.decay'), bright: 0.3, gain: num('end.gain') }, out);
        if (num('end.thud') > 0) tone(k, { freq: num('end.pitch') * 0.4, glideTo: num('end.pitch') * 0.28, t, decay: 0.12, gain: num('end.gain') * num('end.thud') * 1.4 }, out);
      }
    },
  };
}

// ---- The page -----------------------------------------------------------------------------------------

function settingsLine(): string {
  // Only the layers that are on, so the line says what the sound is made of.
  const parts: string[] = [];
  for (const layer of LAYERS) {
    if (!on(layer.id)) continue;
    parts.push(`${layer.id}: ${layer.params.map((p) => `${p.key.split('.')[1]}=${values[p.key]}`).join(' ')}`);
  }
  return `${parts.join(' | ')} | for=${$<HTMLSelectElement>('for').value}ms`;
}

function saveToUrl(): void {
  const diff: Values = {};
  for (const [key, v] of Object.entries(values)) if (v !== BASE[key]) diff[key] = v;
  history.replaceState(null, '', `#${encodeURIComponent(JSON.stringify(diff))}`);
}

function loadFromUrl(): boolean {
  if (location.hash.length < 2) return false;
  try {
    values = { ...BASE, ...JSON.parse(decodeURIComponent(location.hash.slice(1))) };
    return true;
  } catch {
    return false;
  }
}

function show(v: number | string, p: Param): string {
  if (typeof v === 'string') return v;
  const digits = (p.step ?? 1) >= 1 ? 0 : (p.step ?? 1) >= 0.01 ? 2 : 3;
  return `${v.toFixed(digits)}${p.unit ? ` ${p.unit}` : ''}`;
}

function drawControls(): void {
  const main = $('layers');
  main.innerHTML = '';
  for (const layer of LAYERS) {
    const sec = document.createElement('section');
    const always = layer.id === 'master';
    sec.className = on(layer.id) ? '' : 'off';
    sec.innerHTML = `<h2>${always ? '' : `<input type="checkbox" ${on(layer.id) ? 'checked' : ''} />`}${layer.title}</h2><p class="note">${layer.note}</p>`;
    const box = sec.querySelector<HTMLInputElement>('h2 input');
    box?.addEventListener('change', () => {
      values[`${layer.id}.on`] = box.checked;
      sec.className = box.checked ? '' : 'off';
      changed();
    });
    for (const p of layer.params) {
      const row = document.createElement('div');
      row.className = 'row';
      const v = values[p.key];
      if (p.options) {
        row.innerHTML = `<span>${p.label}</span><select>${p.options.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select><span></span>`;
        const sel = row.querySelector('select')!;
        sel.addEventListener('change', () => {
          values[p.key] = sel.value;
          changed();
        });
      } else {
        // Pitches slide on a log scale, so the low notes that matter most aren't crammed at one end.
        const log = p.unit === 'Hz';
        const [lo, hi] = [p.min ?? 0, p.max ?? 1];
        const toPos = (x: number) => (log ? (1000 * Math.log(x / lo)) / Math.log(hi / lo) : x);
        const fromPos = (x: number) => (log ? Math.round(lo * Math.pow(hi / lo, x / 1000)) : x);
        row.innerHTML = log
          ? `<span>${p.label}</span><input type="range" min="0" max="1000" step="1" value="${toPos(Number(v))}" /><span class="v">${show(Number(v), p)}</span>`
          : `<span>${p.label}</span><input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}" /><span class="v">${show(Number(v), p)}</span>`;
        const range = row.querySelector('input')!;
        const out = row.querySelector('.v')!;
        range.addEventListener('input', () => {
          values[p.key] = fromPos(Number(range.value));
          out.textContent = show(Number(values[p.key]), p);
          $<HTMLTextAreaElement>('settings').value = settingsLine();
        });
        range.addEventListener('change', changed);
      }
      sec.appendChild(row);
    }
    main.appendChild(sec);
  }
}

function changed(): void {
  saveToUrl();
  $<HTMLTextAreaElement>('settings').value = settingsLine();
  rendering = rendering.then(renderClip);
  if ($<HTMLInputElement>('auto').checked) void rendering.then(play);
}

async function renderClip(): Promise<void> {
  clip = await render(build(), 1 + Math.floor(Math.random() * 1000));
  drawWave();
}

function loudness(c: AudioBuffer): { peak: number; laptop: number } {
  const data = c.getChannelData(0);
  const a = Math.exp((-2 * Math.PI * 250) / c.sampleRate);
  let prevIn = 0;
  let prevOut = 0;
  let peak = 0;
  const win = Math.floor(c.sampleRate * 0.05);
  const hp = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    peak = Math.max(peak, Math.abs(data[i]));
    prevOut = a * (prevOut + data[i] - prevIn);
    prevIn = data[i];
    hp[i] = prevOut;
  }
  let sum = 0;
  let best = 0;
  for (let i = 0; i < hp.length; i++) {
    sum += hp[i] * hp[i];
    if (i >= win) sum -= hp[i - win] * hp[i - win];
    best = Math.max(best, sum);
  }
  return { peak, laptop: Math.sqrt(best / win) };
}

function drawWave(): void {
  if (!clip) return;
  const canvas = $<HTMLCanvasElement>('wave');
  const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
  const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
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
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let t = 0.1; t < clip.duration; t += 0.1) g.fillRect((t / clip.duration) * w, h - 6 * devicePixelRatio, 1, 6 * devicePixelRatio);
  // How long the piece moves in the game.
  const move = Number($<HTMLSelectElement>('for').value) / 1000;
  g.fillStyle = '#ffd98a';
  g.fillRect((move / clip.duration) * w, 0, 2 * devicePixelRatio, h);
  const { peak, laptop } = loudness(clip);
  const db = (v: number) => (v > 0 ? `${(20 * Math.log10(v)).toFixed(1)} dB` : 'silent');
  const level = 20 * Math.log10(laptop);
  const hint = level > -21 ? ' (louder than a roll)' : level < -28 ? ' (quieter than the game\'s mechanics)' : ' (about right)';
  $('stats').innerHTML = `${Math.round(clip.duration * 1000)} ms · peak ${peak > 0.99 ? `<b style="color:#ff8f7a">${db(peak)} clips</b>` : db(peak)}<br>on laptop speakers ${db(laptop)}${hint}<br>the game's bridge sounds: about −24 dB`;
}

function play(): void {
  if (!clip) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  const src = ctx.createBufferSource();
  src.buffer = clip;
  src.connect(gainTo(ctx, ctx.destination, 0.8));
  src.start();
}

function applyPreset(name: string): void {
  preset = name;
  values = { ...BASE, ...PRESETS[name] };
  drawControls();
  changed();
}

function main(): void {
  const select = $<HTMLSelectElement>('preset');
  select.innerHTML = Object.keys(PRESETS).map((name) => `<option>${name}</option>`).join('');
  select.addEventListener('change', () => applyPreset(select.value));
  const loaded = loadFromUrl();
  drawControls();
  $<HTMLTextAreaElement>('settings').value = settingsLine();
  rendering = rendering.then(renderClip);
  if (!loaded) select.value = preset;
  $('play').addEventListener('click', () => void rendering.then(renderClip).then(play));
  $('for').addEventListener('change', () => {
    drawWave();
    $<HTMLTextAreaElement>('settings').value = settingsLine();
  });
  $('reset').addEventListener('click', () => applyPreset(select.value));
  $('copy').addEventListener('click', () => {
    const area = $<HTMLTextAreaElement>('settings');
    void navigator.clipboard?.writeText(area.value).catch(() => {});
    area.select();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLSelectElement)) {
      e.preventDefault();
      void rendering.then(renderClip).then(play);
    }
  });
  (window as unknown as { designerReady: () => string }).designerReady = () => $('stats').textContent ?? '';
}

main();
