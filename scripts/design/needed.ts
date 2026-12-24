// Is every plain floor tile and bridge needed? Takes each away in turn and re-solves. A tile earns its
// place only if the level then gets longer or can't be solved (the user, 2026-12-24: space is for
// necessary moves, not misleading areas).
//   npm run -s needed -- <file|id|prefix>...
import { parOf, spareTiles, toLevel } from './checks';
import { loadDrafts } from './drafts';

for (const arg of process.argv.slice(2)) {
  for (const d of await loadDrafts(arg)) {
    const spare = spareTiles(d);
    console.log(`@${d.name}  par ${parOf(toLevel(d)) ?? 'X'}  ${spare.length ? `NOT NEEDED: ${spare.map((s) => `${s.x},${s.y}`).join(' ')}` : 'every tile is needed'}`);
    if (spare.length) console.log(d.rows.map((r, y) => [...r].map((c, x) => (spare.some((s) => s.x === x && s.y === y) ? '*' : c)).join('')).join('\n'));
  }
}
