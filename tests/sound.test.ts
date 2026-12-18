import { describe, expect, it } from 'vitest';
import { SHARED } from '../src/audio/shared';
import { seeded, vary } from '../src/audio/synth';

// Rendering needs a browser (OfflineAudioContext); the sound sheet's headless check covers that (play.mjs
// PAGES='/sounds.html' with PAGE_JS reading window.soundCheck). These check the parts that don't.
describe('sounds', () => {
  it('names every shared sound once, with its layers explained', () => {
    const ids = SHARED.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of SHARED) {
      expect(d.parts.length, d.id).toBeGreaterThan(0);
      expect(d.seconds, d.id).toBeGreaterThan(0);
      expect(d.seconds, d.id).toBeLessThanOrEqual(3);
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
