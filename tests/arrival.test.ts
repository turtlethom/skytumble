import { describe, expect, it } from 'vitest';
import css from '../src/style.css?raw';
import { CHAPTER_THEMES } from '../src/render/themes';
import { arrivalScene } from '../src/ui/arrivalscene';
import { BACKDROPS } from '../src/ui/backdrops';

describe('world arrivals', () => {
  it('every world arrives on a scene, never only its name on a color', () => {
    for (const id of Object.keys(BACKDROPS)) {
      const theme = CHAPTER_THEMES[id].id;
      const scene = arrivalScene(theme);
      if (!scene) {
        // Amethyst Spires' own, drawn in style.css.
        expect(css, id).toContain(`.arrival.drift[data-theme='${theme}']::before`);
        continue;
      }
      expect(scene, id).toContain('class="ar-scene"');
      expect(scene, `${id}: something in it drifts`).toContain('data-drift=');
      for (const animal of ['bd-hop', 'bd-herd', 'bd-flutter', 'bd-glide', 'bd-bat', 'bd-patrol', 'bd-spin', 'bd-sway', 'bd-ride', 'bd-orbit', 'bd-hang', 'bd-drip', 'bd-lift'])
        for (const [tag] of scene.matchAll(new RegExp(`<[^>]*class="[^"]*\\b${animal}\\b[^>]*`, 'g')))
          expect(tag, `${id}: its ${animal} moves on the arrival`).toContain('data-live=');
      // A wisp's guttering belongs to the map: the arrival wakes its wisps in turn instead.
      expect(scene, id).not.toMatch(/bd-(stray|gutter|shut)/);
      // Ids of its own: the map may hold the same painting.
      expect(scene, id).not.toMatch(/id="bd-|url\(#bd-|href="#bd-/);
      expect(css, id).toContain(`.arrival[data-theme='${theme}'] {\n  --veil:`);
    }
  });
});
