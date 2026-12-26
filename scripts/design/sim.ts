// Replay moves on a level: npx vite-node scripts/design/sim.ts <file | level id> <moves> [design name]
//   Moves are letters (`RRDL`, spaces allowed). With a design file holding several blocks, name the one
//   to use (default: the first). Prints each move's result and the board at the end, with the block
//   drawn as @ (standing) or = (lying), switched-off bridges as ',', walls in capitals when
//   raised, stones as B where they stand now, and fallen hedges (their own tile and any gap they bridged) and a cut
//   lava stream's dry bed as '_'. SHOW=1 draws the board after
//   every move. Stops at the first fall or win. Use it to check a route you have in mind, or to replay
//   a playtester's moves.
import { blockCells, crackStands, hedgeFell, hedgeUp, holed, initialState, isBridge, isBridged, isSolid, isWall, lavaAt, layerView, play, stoneAt, tileAt, wallUp } from '../../src/game/rules';
import { Level, State, Tile } from '../../src/game/types';
import { plateText, turnedRows } from './plates';
import { describeMotions, loadDesigns, paintText, parseMoves, stoneText } from './lib';

const [arg, movesArg, name] = process.argv.slice(2);
if (!arg || movesArg === undefined) {
  console.error('usage: sim.ts <file | level id> <moves> [design name]');
  process.exit(2);
}
const designs = await loadDesigns(arg);
const d = name ? designs.find((x) => x.name === name) : designs[0];
if (!d) throw new Error(`No design named '${name}' in ${arg}`);

function board(rows: string[], full: Level, s: State): string {
  const at = (layer: number, x: number, y: number) => `${layer},${x},${y}`;
  const body = new Set(blockCells(s.block).map(([x, y]) => at(s.layer ?? 0, x, y)));
  const idle = s.other ? at(s.layer ?? 0, s.other.x, s.other.y) : null;
  const now = holed(full, s);
  return turnedRows(rows, full, s)
    .map((r, row) => {
      if (/^-{3,}/.test(r)) return r;
      const layer = row > full.height ? 1 : 0;
      const y = layer ? row - full.height - 1 : row;
      const level = layerView(full.plates ? now : full, layer);
      return [...r.padEnd(full.width, '.')]
        .map((c, x) => {
          if (body.has(at(layer, x, y))) return s.block.o === 'S' ? '@' : '=';
          if (idle === at(layer, x, y)) return '*';
          if (layer === 0 && stoneAt(level, s, x, y)) return 'B';
          if (c === 'B') return '#';
          if (layer === 0 && s.lodged?.includes(y * full.width + x)) return 'L';
          // The minefield: floor a mine blew out, and a mine gone off.
          if (layer === 0 && (s.blown || s.dropped) && tileAt(holed(full, s), x, y) === Tile.Empty && tileAt(level, x, y) !== Tile.Empty) return ' ';
          if (c === 'Z' && layer === 0 && !crackStands(level, s, x, y)) return '_';
          const t = tileAt(level, x, y);
          // A cut stream's dry bed.
          if (t === Tile.Lava && !lavaAt(level, s, x, y)) return '_';
          const g = level.groups[y * level.width + x];
          if (isBridge(t) && !isSolid(level, x, y, s.bridges)) return ',';
          if (isWall(t)) return wallUp(t, g, s.bridges, level.bridgesOn) ? c.toUpperCase() : c.toLowerCase();
          if ((t === Tile.Hedge || t === Tile.Seedling) && hedgeFell(g, s.hedges ?? 0)) return '_';
          if (t === Tile.Seedling && hedgeUp(t, g, s.hedges ?? 0)) return '&';
          if (isBridged(level, x, y, s.hedges ?? 0)) return '_';
          if (c === '\\') return 'O'; // a held switch its stone has left
          return c;
        })
        .join('');
    })
    .join('\n');
}

let s = initialState(d.level);
const moves = parseMoves(movesArg);
console.log(`@${d.name}  start ${s.block.o}(${s.block.x},${s.block.y})`);
let rolls = 0;
for (const dir of moves) {
  const r = play(d.level, s, dir);
  if (dir === 'swap') {
    s = r.state;
    console.log(`    T → swap: the cube at (${s.block.x},${s.block.y}) moves now`);
    continue;
  }
  rolls++;
  const joined = r.joined ? `JOIN(${r.joined.x},${r.joined.y})` : '';
  const split = r.split ? `SPLIT→(${r.split.x},${r.split.y})` : '';
  const dropped = r.dropped ? `IDLE CUBE FELL(${r.dropped.x},${r.dropped.y})` : '';
  const b = r.state.block;
  const hit = r.bumped ? `${r.knocked ? 'TOPPLED' : 'BUMPED'}(${r.bumped.x},${r.bumped.y})${r.bridged ? ` →bridged(${r.bridged.x},${r.bridged.y})` : ''}` : '';
  const held = (r.held ?? []).map((h) => `${h.belt ? 'HELD' : r.motions[h.after - 1]?.kind === 'fly' ? (r.outcome === 'fall' ? 'CRASH' : 'SHORT') : 'BRAKE'}(${h.x},${h.y})`).join(' ');
  const locked = r.locked ? `LOCKED(${r.locked.map((c) => `${c.x},${c.y}`).join(' ')})` : '';
  const extra = [describeMotions(r.motions), held, locked, r.pressed.length ? 'PRESS' : '', r.painted ? 'PAINT' : '', r.washed ? 'WASH' : '', r.broke ? 'BROKE' : '', stoneText(r), r.turned ? plateText(d.level, r) : '', hit, joined, split, dropped].filter(Boolean);
  const up = d.level.ceiling ? (r.state.layer ? ' ceiling' : ' ground') : '';
  const shape = b.n === 1 ? 'cube ' : b.n === 3 ? 'tall ' : '';
  console.log(`${String(rolls).padStart(3)} ${dir[0].toUpperCase()} → ${shape}${b.o}(${b.x},${b.y})${up}${paintText(r.state)} ${r.outcome}${extra.length ? `  ${extra.join(' ')}` : ''}`);
  s = r.state;
  if (process.env.SHOW === '1') console.log(board(d.rows, d.level, s));
  if (r.outcome === 'fall' || r.outcome === 'win') break;
}
if (process.env.SHOW !== '1') console.log(board(d.rows, d.level, s));
