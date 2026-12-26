import { describe, expect, it } from 'vitest';
import { SOUND_SETS } from '../src/audio/sfx';
import { seeded, vary } from '../src/audio/synth';

// Rendering needs a browser (OfflineAudioContext); the sound sheet's headless check covers that (play.mjs
// PAGES='/sounds.html' with PAGE_JS reading window.soundCheck). These check the parts that don't.
describe('sounds', () => {
  it('names every sound once in its set, with its layers explained', () => {
    for (const [set, { sounds, ambience, bed }] of Object.entries(SOUND_SETS)) {
      const ids = [...sounds, ...ambience, ...(bed ? [bed] : [])].map((d) => d.id);
      expect(new Set(ids).size, set).toBe(ids.length);
      for (const d of sounds) {
        expect(d.parts.length, d.id).toBeGreaterThan(0);
        expect(d.seconds, d.id).toBeGreaterThan(0);
        expect(d.seconds, d.id).toBeLessThanOrEqual(3);
      }
      // World sounds can run longer, but stay well short of the gap between them.
      for (const d of ambience) {
        expect(d.parts.length, d.id).toBeGreaterThan(0);
        // One cued by the screen lasts as long as what it follows (the asteroid crossing), and never comes at random.
        expect(d.seconds, d.id).toBeLessThanOrEqual(d.cue ? 15 : 5);
        expect(d.loop, d.id).toBeUndefined();
      }
    }
  });

  it('gives each world bed a loop with a tail to fold back, and keeps it short enough to render quickly', () => {
    for (const [set, { bed, gap }] of Object.entries(SOUND_SETS)) {
      if (gap) expect(gap[0], set).toBeLessThan(gap[1]);
      if (!bed) continue;
      expect(bed.parts.length, set).toBeGreaterThan(0);
      expect(bed.loop, set).toBeGreaterThan(4);
      expect(bed.loop!, set).toBeLessThan(bed.seconds);
      expect(bed.seconds, set).toBeLessThanOrEqual(24);
      expect(bed.variants ?? 1, set).toBe(1);
    }
  });

  it('lets a world replace only sounds the default set has (a typo would never play)', () => {
    const defaults = new Set(SOUND_SETS.default.sounds.map((d) => d.id));
    for (const [set, { sounds }] of Object.entries(SOUND_SETS)) {
      if (set === 'default') continue;
      for (const d of sounds) expect(defaults.has(d.id), `${set}:${d.id}`).toBe(true);
    }
  });

  it('renders the same from the same seed, and varies within its spread', () => {
    const a = seeded(7);
    const b = seeded(7);
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    const r = seeded(3);
    for (let i = 0; i < 50; i++) {
      const v = vary(r, 440, 0.03);
      expect(v).toBeGreaterThanOrEqual(440 * 0.97);
      expect(v).toBeLessThanOrEqual(440 * 1.03);
    }
  });

  it('schedules nothing at a negative or broken time, in any version of any sound', () => {
    // A stand-in audio context: every node is a proxy, and each scheduling call checks its times the way the
    // browser does. One rattle started 1 ms before zero in one version; the browser threw, and every sound
    // queued after it stayed silent (2026-12-19).
    const bad: string[] = [];
    const timeArgs: Record<string, number[]> = {
      setValueAtTime: [1], linearRampToValueAtTime: [1], exponentialRampToValueAtTime: [1], setTargetAtTime: [1, 2],
      setValueCurveAtTime: [1, 2], start: [0, 1], stop: [0], cancelScheduledValues: [0],
    };
    let current = '';
    const node = (): unknown =>
      new Proxy(function () {}, {
        get: (_t, key: string | symbol) => {
          if (key === Symbol.toPrimitive) return () => 0;
          if (typeof key === 'symbol') return undefined;
          if (['currentTime', 'value'].includes(key)) return 0;
          if (['sampleRate', 'length', 'duration'].includes(key)) return 44100;
          if (key in timeArgs) return (...a: number[]) => {
            for (const i of timeArgs[key]) if (a[i] !== undefined && !(Number.isFinite(a[i]) && a[i] >= 0)) bad.push(`${current} ${key}(${a.join(', ')})`);
            // A curve with a hole in it throws too (a root of a hair below zero silenced Amethyst Spires' bed, 2026-12-25).
            if (key === 'setValueCurveAtTime' && !(a as unknown as [Float32Array])[0].every(Number.isFinite)) bad.push(`${current} ${key} with a broken curve`);
          };
          if (key === 'connect') return (to: unknown) => to;
          if (key === 'getChannelData') return () => new Float32Array(16);
          return node();
        },
        set: () => true,
        apply: () => node(),
      });
    const ctx = node() as BaseAudioContext;
    for (const [set, { sounds, ambience, bed }] of Object.entries(SOUND_SETS))
      for (const def of [...sounds, ...(bed ? [bed] : []), ...ambience])
        for (let v = 1; v <= (def.variants ?? 1); v++) {
          current = `${set}:${def.id} v${v}`;
          def.recipe({ ctx, out: node() as AudioNode, rand: seeded(v * 7919 + def.id.length) });
        }
    expect(bad).toEqual([]);
  });
});
