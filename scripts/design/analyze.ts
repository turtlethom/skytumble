// Analyze levels: npx vite-node scripts/design/analyze.ts <file | level id | id prefix>...
//   A file holds design blocks (see lib.ts) separated by blank lines; `wind-06` or `wind-` reads the chapters.
// For each level: par, explored states, dead ends, ice and pad uses, switches pressed, and the grid with
// '*' on every tile the optimal solution never touches. An unsolvable level gets a diagnosis instead:
// where every pad sends the block, the closest it gets to the goal, and a map of where it can reach.
// Env: TRACE=1 move-by-move trace · DIAG=1 diagnosis for solvable levels too · BLOCK=1 print each as a
// design block (to copy a chapter level into a draft file).
import { formatFlows, formatLight, parseFlows } from '../../src/game/ascii';
import { blockCells, flowAt, heldSwitches, holed, initialState, layerView, play, tileAt } from '../../src/game/rules';
import { Played, lightingAt } from '../../src/game/lights';
import { Tile } from '../../src/game/types';
import { solve } from '../../src/game/solver';
import { flipUses, iceUses, padUses, shapeUses } from '../../src/levels/validate';
import { diagnose, explore } from './explore';
import { COLOR, archPars, ashFloor, backstops, heldFloor, noBackstopPar, lavaUses, levelColors, lightReport, lightText, waterUses } from './checks';
import { buriedAt, crateShots, kicks, mineUses, oneBombPar, pieceChar, shotsText } from './mine';
import { lightState, lightUses } from './light';
import { plateLint, plateText, plateUses } from './plates';
import { beltLint, beltUses } from './belts';
import { portalLint, portalUses } from './portals';
import { seedLint, seedUses } from './seeds';
import { luckText } from './luck';
import { build, describeMotions, designBlock, loadDesigns, paintText, stoneText, textRow, touched } from './lib';

const env = (k: string) => process.env[k] === '1';
// Paint levels rotate their colors: two in a row with the same set get flagged.
let lastColors: { name: string; set: string } | null = null;
for (const arg of process.argv.slice(2)) {
  for (const d of await loadDesigns(arg)) {
    const { rows, switches, on, level } = d;
    console.log(`\n@${d.name}`);
    const colors = levelColors(level);
    if (colors.length) {
      const set = colors.join(', ');
      console.log(`colors [${set}]${lastColors?.set === set ? `  SAME COLORS as ${lastColors.name}: rotate them` : ''}`);
      lastColors = { name: d.name, set };
    }
    if (env('BLOCK')) console.log(designBlock(d));
    const sol = solve(level);
    const ex = explore(level);
    if (!sol) {
      console.log('UNSOLVABLE');
      console.log(diagnose(rows, level, ex).join('\n'));
      continue;
    }
    const u = iceUses(level, sol.steps);
    let st = initialState(level);
    const trace: string[] = [];
    const pressed: string[] = [];
    // Buried pieces (World 10, phase 3): the move each was uncovered, and the move it was first used.
    const dugAt = new Map<string, number>();
    const usedAt = new Map<string, number>();
    let rolls = 0;
    const splitUses = new Set<string>();
    const played: Played[] = [];
    const start = st;
    for (const dir of sol.steps) {
      const r = play(level, st, dir);
      played.push({ state: r.state, roll: dir !== 'swap' });
      if (dir === 'swap') {
        trace.push(`T: swap → cube (${r.state.block.x},${r.state.block.y}) moves`);
        st = r.state;
        continue;
      }
      if (r.split) splitUses.add('split');
      if (r.splitRide) splitUses.add('split→ride');
      if (r.idleRide) splitUses.add('idle ride');
      if (r.joined) splitUses.add('join');
      if (r.painted) {
        const p = r.state.paint ?? [0, 0];
        splitUses.add(p.some((c) => c === 7) ? 'mud' : p.some((c) => c >= 4) ? 'mix' : p[0] !== p[1] && r.state.block.n !== 1 ? 'two-tone' : 'paint');
      }
      if (r.washed) splitUses.add('wash');
      if (r.nudged) splitUses.add(r.nudged.lost ? 'stone lost' : r.nudged.lodged ? 'stone lodged' : r.pressed.length ? 'stone presses' : 'nudge');
      waterUses(level, st, r).forEach((u) => splitUses.add(u));
      lavaUses(level, st, r).forEach((u) => splitUses.add(u));
      mineUses(level, st, r).forEach((u) => splitUses.add(u));
      lightUses(level, st, r).forEach((u) => splitUses.add(u));
      plateUses(level, st, r).forEach((u) => splitUses.add(u));
      portalUses(r).forEach((u) => splitUses.add(u));
      seedUses(level, r).forEach((u) => splitUses.add(u));
      beltUses(level, st, r).forEach((u) => splitUses.add(u));
      // Water: rides, a ride ending on a switch or a pad, a flight into a current, a rest half on water.
      if (r.motions.some((m) => m.kind === 'ride')) splitUses.add('ride');
      const lastRide = r.motions.map((m) => m.kind).lastIndexOf('ride');
      if (lastRide >= 0 && r.motions[lastRide + 1]?.kind === 'fly') splitUses.add('ride→pad');
      if (lastRide >= 0 && lastRide === r.motions.length - 1 && r.pressed.length) splitUses.add('ride→switch');
      if (lastRide > 0 && r.motions[lastRide - 1].kind === 'fly') splitUses.add('flight→ride');
      {
        const wet = blockCells(r.state.block).map(([x, y]) => flowAt(level, r.state, x, y) !== null);
        if (r.outcome !== 'fall' && wet.some(Boolean) && !wet.every(Boolean)) splitUses.add('straddle');
      }
      if (r.sank) splitUses.add('stone sank');
      // A standing block on a gate with two different halves passed on their blend.
      const bs = r.state.block;
      if (bs.o === 'S' && bs.n !== 1 && rows[bs.y]?.[bs.x] === '{' && r.state.paint && r.state.paint[0] !== r.state.paint[1]) splitUses.add('blend');
      if (r.state.block && [r.state.block].some((b) => (b.o === 'S' ? [[b.x, b.y]] : b.o === 'X' ? [[b.x, b.y], [b.x + 1, b.y]] : [[b.x, b.y], [b.x, b.y + 1]]).some(([x, y]) => rows[y]?.[x] === '{'))) splitUses.add('gate');
      const m = describeMotions(r.motions);
      rolls++;
      for (const c of [...(r.blast?.opened ?? []), ...(r.mines ?? []).flatMap((b) => b.opened)]) if (buriedAt(level, c.x, c.y)) dugAt.set(`${c.x},${c.y}`, rolls);
      // A stone resting on an uncovered held switch uses it too.
      const stonesOn = (r.state.stones ?? []).map((i) => ({ x: i % level.width, y: Math.floor(i / level.width) })).filter((c) => tileAt(holed(level, r.state), c.x, c.y) === Tile.HoldSwitch);
      for (const c of [...r.pressed, ...(r.fused ?? []), ...heldSwitches(level, r.state), ...stonesOn]) if (dugAt.has(`${c.x},${c.y}`) && !usedAt.has(`${c.x},${c.y}`)) usedAt.set(`${c.x},${c.y}`, rolls);
      r.pressed.forEach((c) => pressed.push(`${pieceChar(level, c.x, c.y, rows[textRow(level, r.state.layer ?? 0, c.y)][c.x])}@${c.x},${c.y}${r.state.layer ? '↑' : ''}`));
      const b = r.state.block;
      const up = level.ceiling && r.state.layer ? '↑' : '';
      const shape = b.n === 1 ? 'cube ' : b.n === 3 ? 'tall ' : '';
      trace.push(`${dir[0].toUpperCase()}:${shape}${b.o}(${b.x},${b.y})${up}${paintText(r.state)}${m ? ` [${m}]` : ''}${(r.held ?? []).map((h) => ` ${h.belt ? 'HELD' : r.motions[h.after - 1]?.kind === 'fly' ? (r.outcome === 'fall' ? 'CRASH' : 'SHORT') : 'BRAKE'}(${h.x},${h.y})`).join('')}${r.locked ? ` LOCKED(${r.locked.map((c) => `${c.x},${c.y}`).join(' ')})` : ''}${r.pressed.length ? ' PRESS' : ''}${stoneText(r) ? ` ${stoneText(r)}` : ''}${r.turned ? ` ${plateText(level, r)}` : ''}${r.corked ? ` CORKED(${r.corked.x},${r.corked.y})` : ''}${r.painted ? ' PAINT' : ''}${r.washed ? ' WASH' : ''}${r.split ? ` SPLIT→(${r.split.x},${r.split.y})` : ''}${r.joined ? ` JOIN(${r.joined.x},${r.joined.y})` : ''}${r.grown ? ` GROW(${r.grown.map((c) => `${c.x},${c.y}`).join(' ')})` : ''}${r.knocked ? ` TOPPLE(${r.bumped!.x},${r.bumped!.y})${r.bridged ? ` bridges(${r.bridged.x},${r.bridged.y})` : ' wasted'}` : ''}`);
      // The Chasm: a held switch held after the roll, and the block on a dark tile, lit or not.
      const lit = lightingAt(level, start, played).lit;
      const view = layerView(level, r.state.layer ?? 0);
      const dark = blockCells(r.state.block).flatMap(([x, y]) => (tileAt(view, x, y) === Tile.Dark ? [view.groups[y * level.width + x]] : []));
      const extra = `${heldSwitches(level, r.state).length ? ' HOLD' : ''}${dark.length ? (dark.some((c) => !((lit >> c) & 1)) ? ' DARK' : ' lit') : ''}`;
      trace[trace.length - 1] += extra + (r.outcome === 'fall' ? '' : lightState(level, r.state, COLOR));
      st = r.state;
    }
    const plain = solve(build(rows.map((l) => (/^-{3,}/.test(l) ? l : l.replace(/[~^v<>UDLR+\[\]AVruys{_z$ENFZl()}\/]/g, '#'))), switches, on, level.startShape ?? 2, undefined, [], [], [], undefined, '', formatLight(level)));
    // Held switches and their bridges as floor: how many moves keeping a hand on a held switch costs.
    const hf = heldFloor(level);
    const heldPlain = hf && solve(hf);
    const heldText = hf ? `  held→floor par: ${heldPlain ? heldPlain.moves.length : 'unsolvable'}` : '';
    if (backstops(level, sol.steps)) splitUses.add('backstop');
    // Stones as floor: whether the stones matter at all (a stone that only gets in the way lowers par when gone).
    const unstoned = level.stones?.length ? solve(build(rows.map((l) => l.replace(/B/g, '#')), switches, on, level.startShape ?? 2, undefined, [], [], parseFlows(formatFlows(level)))) : undefined;
    // Arches as plain water: whether they matter (an arch that only gets in the way lowers par when gone).
    const unarched = level.tiles.includes(Tile.Arch) ? solve(build(rows, switches, on, level.startShape ?? 2, undefined, [], [], parseFlows(formatFlows(level).replace(/-/g, '')))) : undefined;
    const each = unarched === undefined ? [] : archPars(level);
    const eachText = each.length > 1 ? ` (each: ${each.map((a) => `${a.x},${a.y} ${a.par ?? 'unsolvable'}`).join(' · ')})` : '';
    const archText = unarched === undefined ? '' : `  arches→water par: ${unarched ? unarched.moves.length : 'unsolvable'}${eachText}`;
    // Belts in a water level as floor: whether the belts matter (a launch a roll could make lowers par by one at most).
    const unbelted = level.tiles.includes(Tile.Conveyor) && level.tiles.some((t) => t === Tile.Water || t === Tile.Arch) ? solve(build(rows.map((l) => (/^-{3,}/.test(l) ? l : l.replace(/[<>^v]/g, '#'))), switches, on, level.startShape ?? 2, undefined, [], [], parseFlows(formatFlows(level)))) : undefined;
    const beltText = unbelted === undefined ? '' : `  belts→floor par: ${unbelted ? unbelted.moves.length : 'unsolvable'}`;
    const stoneText_ = unstoned === undefined ? '' : `  stones→floor par: ${unstoned ? unstoned.moves.length : 'unsolvable'}`;
    // Split cubes on belts: the par without a cube ever holding the other's push.
    const nb = level.tiles.includes(Tile.Splitter) && level.tiles.includes(Tile.Conveyor) ? noBackstopPar(level) : undefined;
    // Ash switches as floor: the coat earns its place only if par rises or the level can't be solved.
    const af = ashFloor(level);
    const unashed = af && solve(af);
    const ashText = af ? `  ash→floor par: ${unashed ? unashed.moves.length : 'unsolvable'}` : '';
    // The mine: par with no fresh bombs, and the kicks among the moves (the user's worry: kicking tedium).
    const ob = oneBombPar(level);
    const kicked = level.bomb ? kicks(level, sol.steps) : 0;
    const shots = shotsText(crateShots(level, sol.steps));
    const mineText = ob === undefined ? '' : `  one bomb par: ${ob ?? 'unsolvable'}  kicks ${kicked}/${sol.moves.length}${shots ? `  ${shots}` : ''}`;
    const backstopText = nb === undefined ? '' : `  backstop→off par: ${nb ?? 'unsolvable'}`;
    const pads = [...padUses(level, sol.steps), ...flipUses(level, sol.steps), ...shapeUses(level, sol.steps), ...splitUses];
    // Swaps are free; their share of all actions is the swap-tedium measure.
    const swaps = sol.steps.length - sol.moves.length;
    const swapText = swaps ? `  swaps ${swaps} (${Math.round((100 * swaps) / sol.steps.length)}% of actions)` : '';
    // A dead end: a state you can reach but never win from (without undo).
    const dead = ex.nodes.size - ex.canWin.size;
    console.log(
      `par ${sol.moves.length}  states ${sol.explored}  dead ends ${dead}/${ex.nodes.size}  ` +
        `uses [${[...u.uses, ...pads].join(', ')}]  pushes ${u.pushes}  presses [${pressed.join(' ')}]  ` +
        `| specials→floor par: ${plain ? plain.moves.length : 'unsolvable'}${heldText}${ashText}${mineText}${backstopText}${stoneText_}${archText}${beltText}${swapText}`,
    );
    console.log(luckText(level, sol.moves.length));
    const seen = touched(level, sol.steps);
    console.log(rows.map((r, y) => [...r].map((c, x) => ('.-`'.includes(c) || seen.has(`${x},${y}`) ? c : '*')).join('')).join('\n'));
    // Special pieces the solution never touches read as clutter (toy-17's stray cube switch). Raised walls
    // are left out: one the solution never bumps can still be doing its job.
    const unused = rows.flatMap((r, y) => [...r].flatMap((c, x) => (/[oxXOcnt=|<>^vUDLR+MPQWmpqw\[\]AVruys{*BgF\\]/.test(c) && !seen.has(`${x},${y}`) ? [`${c}@${x},${y}`] : [])));
    const lights = lightReport(level, sol.steps);
    if (lights) console.log(`lights: ${lightText(lights)}`);
    for (const l of [...plateLint(level), ...portalLint(level), ...seedLint(level), ...beltLint(level)]) console.log(l);
    // A cracked wall no blast opens is only a wall: say so (it may be meant, as a decoy).
    const unblasted = (level.cracks ?? []).filter((_, i) => !(((st.opened ?? 0) >> i) & 1));
    if (unblasted.length) console.log(`never blasted (a plain wall on this route): ${unblasted.map((c) => `Z@${c.x},${c.y}${c.under ? ` over ${pieceChar(level, c.x, c.y, 'Z')}` : ''}`).join(' ')}`);
    // Each buried piece: when it was uncovered and first used; one uncovered and never used is unused.
    const buried = (level.cracks ?? []).filter((c) => c.under);
    if (buried.length) {
      console.log(`buried: ${buried.map((c) => {
        const k = `${c.x},${c.y}`;
        const name = `${pieceChar(level, c.x, c.y, 'Z')}@${k}`;
        return !dugAt.has(k) ? `${name} never uncovered` : `${name} uncovered at ${dugAt.get(k)}, ${usedAt.has(k) ? `used at ${usedAt.get(k)}` : 'NEVER USED'}`;
      }).join('  ')}`);
      for (const c of buried) if (dugAt.has(`${c.x},${c.y}`) && !usedAt.has(`${c.x},${c.y}`)) unused.push(`${pieceChar(level, c.x, c.y, 'Z')}@${c.x},${c.y}(buried)`);
    }
    if (unused.length) console.log(`UNUSED specials (the solution never touches them; keep only deliberate decoys): ${unused.join(' ')}`);
    if (env('TRACE')) console.log(`  ${trace.join('\n  ')}`);
    if (env('DIAG')) console.log(diagnose(rows, level, ex).join('\n'));
  }
}
