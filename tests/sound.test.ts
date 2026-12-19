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
        expect(d.seconds, d.id).toBeLessThanOrEqual(5);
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
});
