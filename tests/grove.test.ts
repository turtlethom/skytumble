import { expect, it } from 'vitest';
import { GROVES, hillHeight, plantTree } from '../src/render/grove';

it("First Glade's trees stand in the grass all the way round their trunks", () => {
  for (const g of GROVES) {
    for (const spot of g.trees) {
      const [x, z, , , quality] = spot;
      const { position } = plantTree(g, spot).tree;
      // The trunk comes first in a tree, and its foot is the first ring of it.
      for (let v = 0; v < (quality.sides + 1) * 3; v += 3)
        expect(position[v + 1], `the tree at ${x},${z} on the hill at ${g.x},${g.z}`).toBeLessThan(hillHeight(g, position[v], position[v + 2]) - 0.05);
    }
  }
});

it('its trunks close up all the way round', () => {
  for (const g of GROVES) {
    for (const spot of g.trees) {
      const { sides, segments } = spot[4];
      const { position } = plantTree(g, spot).tree;
      for (let ring = 0; ring <= segments; ring++) {
        const first = ring * (sides + 1) * 3;
        expect([...position.slice(first, first + 3)]).toEqual([...position.slice(first + sides * 3, first + sides * 3 + 3)]);
      }
    }
  }
});
