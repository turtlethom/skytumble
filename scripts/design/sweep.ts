// Sweep a template's named slots: every combination, solved and checked in parallel, ranked.
//   npm run -s sweep -- <template> [parLo-parHi] [out]
// Where `make`/`search` hill-climb floor, a sweep tries pieces in chosen spots and keeps only layouts
// that pass the checks you ask for (Counterweight and Maelstrom were each a throwaway script before).
// The template is one design block (see lib.ts) with slot lines:
//   !cell <name> <cells> <choice>...     each choice is one tile character put on every cell listed
//   !place <name> <char> <cell>... [else <c>]   the character on exactly one of these cells (`none`: on
//                                        none of them); the cells left over keep the template's tile, or
//                                        take <c>
//   !flowat <name> <x,y> <token>...      the flow token at that water tile (`>`, `>H` a sluice, `o`)
// Cells: `x,y`, ranges `4-7,2` or `3,1-5` or `4-7,1-5`, joined with `+`. `!flow` covers the template's
// water tiles that no `!flowat` names, in reading order; a slot that adds water needs a `!flowat` for it.
// The checks are the solver's: run `lint` and `levels:check` on a keeper (springs, validation).
// Each layout is solved; the summary shows par, states, dead ends, nudges, the held switches' holders
// (`O@4,3 b2 s7`: moves the block, a stone, the idle cube rests there), which colors move (`walls`),
// and whether the stones and held switches are needed. Layouts with the same solution and numbers
// collapse into one line (`+12 alike`).
// Env: WANT=walls,stones,held,block-holds,stone-holds,both-hold,round,nudges:3,lodges,water-nudge,brace,under-arch,arch-hold,arches,arches:5
//        (filters, all must pass; arches: each low arch made plain water changes par, arches:N makes it unsolvable or N longer)
//      JOBS (parallel workers; default all cores but two) · TOP=15 · LIMIT=60000 (states explored per layout) · MAX=50000 (refuse
//      more layouts than this) · RANK=states|par|dense (dense: states per par move)
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Result, check, layout, layoutCount, parseTemplate, rank, summary } from './slots';

const [file, range = '1-999', out] = process.argv.slice(2);
if (!file) {
  console.error('usage: npm run -s sweep -- <template> [parLo-parHi] [out]');
  process.exit(1);
}
const t = parseTemplate(readFileSync(file, 'utf8'));
const [lo, hi] = range.split('-').map(Number);
const limit = Number(process.env.LIMIT ?? 60_000);
const total = layoutCount(t);
const part = process.env.SWEEP_PART;
if (part !== undefined) {
  // A worker: every JOBS-th layout from its part, one JSON line each.
  const jobs = Number(process.env.SWEEP_JOBS);
  const want = (process.env.WANT ?? '').split(',').filter(Boolean);
  const tally = { solvable: 0 };
  for (let k = Number(part); k < total; k += jobs) {
    const r = check(t, k, limit, lo, hi, want, tally);
    if (r) console.log(JSON.stringify(r));
  }
  console.log(`#solvable ${tally.solvable}`);
  process.exit(0);
}
if (total > Number(process.env.MAX ?? 50_000)) {
  console.error(`${total} layouts: more than MAX (${process.env.MAX ?? 50_000}). Cut the slots, or raise MAX.`);
  process.exit(1);
}
const want = (process.env.WANT ?? '').split(',').filter(Boolean);
const jobs = Math.min(Number(process.env.JOBS ?? Math.max(1, cpus().length - 2)), total);
const started = Date.now();
console.error(`${total} layouts, ${jobs} workers…`);
const outs = await Promise.all(
  [...Array(jobs).keys()].map(
    (p) =>
      new Promise<{ results: Result[]; solvable: number }>((resolve) => {
        const child = spawn('node_modules/.bin/vite-node', [fileURLToPath(import.meta.url), file, range], {
          stdio: ['ignore', 'pipe', 'inherit'],
          env: { ...process.env, SWEEP_PART: String(p), SWEEP_JOBS: String(jobs) },
        });
        let text = '';
        child.stdout.on('data', (c) => (text += c));
        child.on('close', () =>
          resolve({
            results: text.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)),
            solvable: Number(/#solvable (\d+)/.exec(text)?.[1] ?? 0),
          }),
        );
      }),
  ),
);
const kept = outs.flatMap((o) => o.results);
const solvable = outs.reduce((n, o) => n + o.solvable, 0);
const ranked = rank(kept, process.env.RANK);
const top = ranked.slice(0, Number(process.env.TOP ?? 15));
console.log(`${total} layouts · ${solvable} solvable in par ${lo}-${hi} · ${kept.length} pass${want.length ? ` ${want.join(', ')}` : ''} · ${ranked.length} distinct · ${Math.round((Date.now() - started) / 1000)}s`);
top.forEach(({ r, alike }, i) => console.log(`#${i + 1} ${summary(r, alike)}`));
if (out) {
  writeFileSync(out, top.map(({ r }) => layout(t, r.k)!.lines.join('\n')).join('\n\n') + '\n');
  console.log(`wrote the top ${top.length} as design blocks to ${out}`);
}
