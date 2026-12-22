// The mine's design checks (World 10, phase 1, reworked 2026-12-19 for the fuse, a press since; phase 2 the slinger): what
// the bomb, the fuses and the slingers do along a solution, whether the endless supply of bombs matters, and
// lint for a draft.
import { initialState, play, StepResult } from '../../src/game/rules';
import { solve } from '../../src/game/solver';
import { DIR_DELTA, DIRS, Level, Move, State, Tile } from '../../src/game/types';
import { crossOf, holed, islandOf, tileAt, unburied, widestIsland } from '../../src/game/rules';
import { COLOR, isSwitch } from './checks';

type Played = ReturnType<typeof play>;

/** What a move did with the bomb and the fuses, for analyze's uses. */
export function mineUses(level: Level, before: State, r: Played): string[] {
  if (!level.bomb && !level.mines && !level.charges) return [];
  const uses: string[] = [];
  // The minefield: what set each mine off, and what its blast did.
  (r.mines ?? []).forEach((b, i) => {
    // The charge: set off by a fuse on its island or by a blast; its island dropped, with what rested there.
    if (b.charge) {
      const fused = (r.fused ?? []).some((f) => islandOf(holed(level, before), before.bridges, f).includes(b.y * level.width + b.x));
      uses.push(fused && !r.mines!.slice(0, i).some((m) => !m.charge) ? 'charge fuse' : 'charge chain');
      if (b.opened.length) uses.push('charge wall');
      if (b.shattered.length) uses.push('charge shatter');
      if (b.launch) uses.push('charge throw');
      const lostStones = (before.stones ?? []).filter((c) => b.holes!.some((h) => h.y * level.width + h.x === c));
      if (lostStones.length) uses.push('charge took stone');
      const bridged = b.holes!.some((h) => [Tile.Bridge, Tile.BridgeReversed].includes(tileAt(level, h.x, h.y)));
      uses.push(bridged ? 'charge drop bridged' : 'charge drop');
      return;
    }
    if (!b.holes) {
      uses.push('crate chain');
      return;
    }
    const at = (c?: { x: number; y: number }) => !!c && c.x === b.x && c.y === b.y;
    if (i > 0 || r.blast) uses.push('mine chain');
    else if (at(r.nudged?.to)) uses.push('mine stone');
    else if (at(r.bombNudged?.to)) uses.push('mine kick');
    else uses.push('mine step');
    if (b.opened.length) uses.push('mine wall');
    if (b.shattered.length) uses.push('mine shatter');
    if (b.launch) uses.push('mine throw');
  });
  // A fuse pressed: by the block (or the idle cube), or by a stone nudged onto it.
  // (A stone nudged onto a fuse beside the bomb is shattered by its own blast: go by the nudge.)
  const stoneOn = (c: { x: number; y: number }) => (r.nudged?.to.x === c.x && r.nudged.to.y === c.y) || !!r.state.stones?.includes(c.y * level.width + c.x);
  for (const c of r.fused ?? []) uses.push(stoneOn(c) ? 'stone fuse' : 'fuse press');
  if (r.bombNudged) uses.push(r.bombNudged.lost ? 'bomb lost' : 'kick');
  // Flung: into rubble (a tunnel), into the block (a throw), blown up on something standing, or off the map.
  if (r.fling) uses.push({ rubble: 'fling tunnel', block: 'fling hit', wall: 'fling impact', lost: 'fling lost' }[r.fling.end]);
  const rest = r.fling ? undefined : r.bombNudged && !r.bombNudged.lost ? r.bombNudged.to : undefined;
  if (rest && r.pressed.some((c) => c.x === rest.x && c.y === rest.y)) uses.push('bomb press');
  const b = r.state.bomb;
  if (b && tileAt(level, b.x, b.y) === Tile.HoldSwitch && !(before.bomb && before.bomb.x === b.x && before.bomb.y === b.y)) uses.push('bomb hold');
  if (r.blast) {
    if (r.blast.opened.length) uses.push(r.blast.tunnel ? 'tunnel' : 'blast wall');
    if (r.blast.shattered.length) uses.push('shatter');
    if (r.blast.launch) uses.push('blast throw');
    if (!r.blast.opened.length && !r.blast.shattered.length && !r.blast.launch && !r.mines?.length) uses.push('wasted blast');
  }
  // Buried pieces (World 10, phase 3): what each blast uncovered, and a blast that did nothing else.
  for (const b of [...(r.blast ? [r.blast] : []), ...(r.mines ?? [])]) {
    const dug = b.opened.map((c) => buriedAt(level, c.x, c.y)).filter((u) => u);
    for (const u of dug) uses.push(`uncover ${u}`);
    if (dug.length && dug.length === b.opened.length && !b.shattered.length && !b.launch && !b.charge) uses.push('uncover only');
  }
  if (r.bombDrop) uses.push('dispense');
  else if (r.dispensed) uses.push('wasted dispense');
  if (r.bombSank) uses.push('bomb sank');
  return uses;
}

/** What's buried under the cracked wall at a cell (World 10, phase 3): `switch`, `heavy`, `held` or `fuse`, or ''. */
export function buriedAt(level: Level, x: number, y: number): string {
  const u = level.cracks?.find((c) => c.x === x && c.y === y)?.under;
  if (!u) return '';
  return u.tile === Tile.Fuse ? 'fuse' : u.tile === Tile.HoldSwitch ? 'held' : u.tile === Tile.HeavySwitch ? 'heavy' : 'switch';
}

/** The text letter of a buried piece, as a `buried:` line writes it, or the grid's own letter. */
export function pieceChar(level: Level, x: number, y: number, c: string): string {
  return { switch: 'o', heavy: 'x', held: 'O', fuse: 'F', '': c }[buriedAt(level, x, y)]!;
}

/** Every mine use along a solution, once each, for `make`'s report (`wasted blast`: a fuse pressed for nothing). */
export function mineWork(level: Level, steps: Move[]): string[] {
  if (!level.bomb && !level.mines && !level.charges) return [];
  const seen = new Set<string>();
  let st = initialState(level);
  for (const m of steps) {
    const r = play(level, st, m);
    mineUses(level, st, r).forEach((u) => seen.add(u));
    st = r.state;
  }
  return [...seen];
}

/**
 * The shots along a solution (the user, 2026-12-20, after Siege's three builds lost to 20-move walks between
 * shots): the moves that spend or fire a crate (a fling, a crate's or a mine's blast), numbered by move (swaps
 * don't count), the moves between one shot and the next, and the walk after the last. `gaps` is the reload
 * cost a pitch should name up front: Siege's quick reload is 3,3, a walk back to the hatch 20 or more.
 */
export function crateShots(level: Level, steps: Move[]): { shots: number[]; gaps: number[]; tail: number } | null {
  if (!level.bomb && !level.mines && !level.charges) return null;
  let st = initialState(level);
  let n = 0;
  const shots: number[] = [];
  for (const m of steps) {
    const r = play(level, st, m);
    if (m !== 'swap') n++;
    if ((r.fling || r.blast || r.mines?.length) && shots[shots.length - 1] !== n) shots.push(n);
    st = r.state;
  }
  return { shots, gaps: shots.slice(1).map((s, i) => s - shots[i]), tail: n - (shots[shots.length - 1] ?? 0) };
}

/** `crateShots` in one line, for analyze and make. */
export function shotsText(c: ReturnType<typeof crateShots>): string {
  if (!c) return '';
  if (!c.shots.length) return 'no shots';
  return `shots at ${c.shots.join(',')}${c.gaps.length ? `  reloads ${c.gaps.join(',')} (longest ${Math.max(...c.gaps)})` : ''}  then ${c.tail} to the goal`;
}

/** The kicks among a solution's moves (each one a move of par). */
export function kicks(level: Level, steps: Move[]): number {
  let st = initialState(level);
  let n = 0;
  for (const m of steps) {
    const r = play(level, st, m);
    if (r.bombNudged) n++;
    st = r.state;
  }
  return n;
}

/** Par if a lost or blasted bomb never came back: whether the endless supply matters. */
export function oneBombPar(level: Level): number | null | undefined {
  if (!level.bomb) return undefined;
  return solve({ ...level, oneBomb: true })?.moves.length ?? null;
}

/** Cells the bomb can be kicked onto, as lint reads the board: switched walls and bridges count as open. */
function kickable(level: Level, open = false, stonesAway = false): (x: number, y: number) => boolean {
  const switched = new Set<number>();
  level.tiles.forEach((t, i) => {
    if (t === Tile.SoftSwitch || t === Tile.HeavySwitch || t === Tile.HoldSwitch || t === Tile.ExtraHeavy) switched.add(level.groups[i]);
  });
  const stones = new Set(stonesAway ? [] : (level.stones ?? []).map((c) => c.y * level.width + c.x));
  return (x, y) => {
    if (x < 0 || y < 0 || x >= level.width || y >= level.height) return false;
    const i = y * level.width + x;
    if (stones.has(i)) return false;
    const t = level.tiles[i];
    if (t === Tile.WallUp) return switched.has(level.groups[i]);
    if (t === Tile.Cracked) return open;
    if (t === Tile.Bridge || t === Tile.BridgeReversed) {
      if (switched.has(level.groups[i])) return true;
      const on = !!((level.bridgesOn >> level.groups[i]) & 1);
      return t === Tile.Bridge ? on : !on;
    }
    return [Tile.Floor, Tile.SoftSwitch, Tile.HeavySwitch, Tile.HoldSwitch, Tile.WallDown].includes(t);
  };
}

/**
 * Lint for the bomb (the fuse): where kicks can take it from its start (a kick needs a tile behind the
 * bomb for the block to stand on), each cracked wall and stone it can be kicked beside and in how many kicks,
 * walls reached only through another, a bomb no kick moves, fuses no one can stand on, and more kicked
 * things than the user's limit (two: a bomb and a stone, or two bombs).
 */
export function mineLint(level: Level): string[] {
  // Buried pieces (World 10, phase 3): every mention of a cracked wall over one names what's under it.
  const COLORS = ['orange', 'purple', 'blue', 'red'];
  const under = (x: number, y: number) => {
    const u = level.cracks?.find((c) => c.x === x && c.y === y)?.under;
    if (!u) return '';
    return u.tile === Tile.Fuse ? ' over F' : ` over ${pieceChar(level, x, y, 'Z')} ${COLORS[u.group] ?? u.group}`;
  };
  const buried = (level.cracks ?? []).filter((c) => c.under);
  const head = buried.length ? [`buried in reading order: ${buried.map((c) => `Z@${c.x},${c.y}${under(c.x, c.y)}`).join(', ')}`] : [];
  return [...head, ...mineLintBody(level)].map((l, i) => (i < head.length ? l : l.replace(/Z@(\d+),(\d+)/g, (m, x, y) => m + under(Number(x), Number(y)))));
}

function mineLintBody(level: Level): string[] {
  const out: string[] = [...minefieldLint(level), ...chargeLint(level)];
  if (!level.bomb) return out;
  const w = level.width;
  const start = level.bomb;
  // Dispense buttons (2026-12-20): where each is from the hatch, and a hatch that starts empty with none.
  const buttons = level.tiles.flatMap((t, i) => (t === Tile.Dispenser ? [{ x: i % w, y: Math.floor(i / w) }] : []));
  if (level.bombEmpty) out.push(`}@${start.x},${start.y}: the hatch starts empty, so the first crate needs a button`);
  for (const b of buttons) out.push(`)@${b.x},${b.y}: dispense button, ${Math.abs(b.x - start.x) + Math.abs(b.y - start.y)} tiles from the hatch`);
  if (!buttons.length) out.push('one crate only: no dispense button, so a crate lost or spent is gone for good');
  const stand = (open: boolean, stonesAway = false) => {
    const can = kickable(level, open, stonesAway);
    return (x: number, y: number) => can(x, y) || tileAt(level, x, y) === Tile.Fuse || tileAt(level, x, y) === Tile.Goal || (level.start.x === x && level.start.y === y);
  };
  const distances = (open: boolean, stonesAway = false) => {
    const onto = kickable(level, open, stonesAway);
    const from = stand(open, stonesAway);
    const dist = new Map<number, number>([[start.y * w + start.x, 0]]);
    const queue = [start.y * w + start.x];
    while (queue.length) {
      const i = queue.shift()!;
      const [cx, cy] = [i % w, Math.floor(i / w)];
      for (const d of DIRS) {
        const { dx, dy } = DIR_DELTA[d];
        // The block stands on the far side and kicks: two cells behind are its tip-over room.
        if (!from(cx - dx, cy - dy) || !onto(cx + dx, cy + dy)) continue;
        const j = (cy + dy) * w + cx + dx;
        if (!dist.has(j)) {
          dist.set(j, dist.get(i)! + 1);
          queue.push(j);
        }
      }
    }
    return dist;
  };
  const dist = distances(false);
  const openDist = distances(true);
  const slingBeside = DIRS.some((k) => tileAt(level, start.x + DIR_DELTA[k].dx, start.y + DIR_DELTA[k].dy) === Tile.Slinger && stand(false)(start.x - DIR_DELTA[k].dx, start.y - DIR_DELTA[k].dy));
  // A stone in the way can be nudged off (Broken Chain, 2026-12-21): name it instead of warning.
  const blockers = (level.stones ?? []).filter((c) => Math.abs(c.x - start.x) + Math.abs(c.y - start.y) <= 2);
  if (dist.size === 1 && !slingBeside && blockers.length && distances(false, true).size > 1)
    out.push(`N@${start.x},${start.y}: no kick moves it until the stone at ${blockers.map((c) => `${c.x},${c.y}`).join(' ')} is nudged away`);
  else if (dist.size === 1 && !slingBeside) out.push(`WARN: no kick moves the bomb at ${start.x},${start.y} from its start: only a fuse or a mine beside it can use it`);
  const targets = [...(level.cracks ?? []).map((c) => ({ ...c, what: 'Z' })), ...(level.stones ?? []).map((c) => ({ ...c, what: 'B' }))];
  const beside = (t: { x: number; y: number }, d: Map<number, number>) => Math.min(...DIRS.map((k) => d.get((t.y + DIR_DELTA[k].dy) * w + t.x + DIR_DELTA[k].dx) ?? Infinity));
  const slung = new Map<string, string>();
  level.tiles.forEach((t, i) => {
    if (t !== Tile.Slinger) return;
    const s = { x: i % w, y: Math.floor(i / w), dir: DIRS[level.groups[i]] };
    const end = flightEnd(level, s);
    for (const c of end.opens) slung.set(c, `l@${s.x},${s.y}'s tunnel`);
    // Siege (2026-12-20): each crate after the first flies through the tunnels already open to the next wall.
    const open = new Set(end.opens);
    for (let shot = 2, next = flightEnd(level, s, open); next.opens.length && shot <= 6; shot++, next = flightEnd(level, s, open)) {
      for (const c of next.opens) {
        slung.set(c, `l@${s.x},${s.y}'s tunnel, shot ${shot} (through the ones before)`);
        open.add(c);
      }
    }
    // Switch colors pressed, alone or together: the tunnel or blast that gives (Shoot First and Creeping
    // Barrage, 2026-12-20: one color moves two walls on the line, the third rubble needs both colors).
    for (const flipped of colorFlips(level)) {
      const other = flightEnd(flipped.level, s);
      for (const c of other.opens) if (!slung.has(c)) slung.set(c, `l@${s.x},${s.y}'s tunnel with ${flipped.how} pressed`);
      if (other.stop) for (const k of DIRS) { const c = `${other.stop.x + DIR_DELTA[k].dx},${other.stop.y + DIR_DELTA[k].dy}`; if (!slung.has(c)) slung.set(c, `the blast where l@${s.x},${s.y}'s crate hits with ${flipped.how} pressed`); }
    }
    // Blown up against a wall: its blast reaches the four sides.
    if (end.stop) for (const k of DIRS) slung.set(`${end.stop.x + DIR_DELTA[k].dx},${end.stop.y + DIR_DELTA[k].dy}`, `the blast where l@${s.x},${s.y}'s crate hits`);
  });
  for (const t of targets) {
    if (t.what === 'Z' && slung.has(`${t.x},${t.y}`)) {
      out.push(`Z@${t.x},${t.y}: in ${slung.get(`${t.x},${t.y}`)}`);
      continue;
    }
    // A mine beside the wall opens it (No Way Back, Broken Chain, 2026-12-21): minefieldLint says which.
    if (t.what === 'Z' && (level.mines ?? []).some((m) => Math.abs(m.x - t.x) + Math.abs(m.y - t.y) === 1)) {
      out.push(`Z@${t.x},${t.y}: opened by the mine beside it`);
      continue;
    }
    const near = beside(t, dist);
    if (near < Infinity) {
      out.push(`${t.what}@${t.x},${t.y}: ${near === 0 ? 'beside the bomb\'s start' : `${near} kick${near === 1 ? '' : 's'} from the bomb's start to beside it`}`);
      continue;
    }
    const opened = beside(t, openDist);
    if (opened < Infinity) out.push(`${t.what}@${t.x},${t.y}: reached only once a cracked wall in the way is open, ${opened} kicks from the bomb's start then`);
    else out.push(`${t.what === 'Z' ? 'WARN' : 'note'}: ${t.what}@${t.x},${t.y}: no kick puts the bomb beside it`);
  }
  const fuses = level.tiles.flatMap((t, i) => (t === Tile.Fuse ? [{ x: i % w, y: Math.floor(i / w) }] : []));
  for (const f of fuses) {
    const gap = Math.abs(f.x - start.x) + Math.abs(f.y - start.y);
    out.push(`F@${f.x},${f.y}: ${gap} tile${gap === 1 ? '' : 's'} from the bomb's start${gap <= 2 ? ' (the block pressing it can rest in the reach: a throw)' : ''}`);
  }
  // Slingers: whether a kick can load one, and where its flight ends as the board starts.
  const slingers = level.tiles.flatMap((t, i) => (t === Tile.Slinger ? [{ x: i % w, y: Math.floor(i / w), dir: DIRS[level.groups[i]] }] : []));
  const from = stand(false);
  for (const s of slingers) {
    const loads = DIRS.filter((k) => {
      const { dx, dy } = DIR_DELTA[k];
      // The bomb on the far side of the slinger's neighbor from it, the block one further: kicked toward it.
      return dist.has((s.y - dy) * w + s.x - dx) && from(s.x - 2 * dx, s.y - 2 * dy);
    });
    const line = flightEnd(level, s).text;
    const side = (k: (typeof DIRS)[number]) => ({ up: 'south', down: 'north', left: 'east', right: 'west' })[k];
    const load = loads.length ? `loaded from the ${loads.map(side).join(', ')}` : 'WARN: no kick loads it';
    // Kicked in against its way, it flies straight back at the block that kicked it: a throw.
    const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[s.dir];
    const recoil = loads.includes(back as (typeof DIRS)[number]) ? `; kicked in from the ${side(back as (typeof DIRS)[number])}, it flies back at the block: a recoil throw ${s.dir}` : '';
    out.push(`l@${s.x},${s.y} flings ${s.dir}: ${load}; ${line}${recoil}`);
    const behind = (lv: Level, stop?: { x: number; y: number }) => {
      const tall = stop && hidesFromCamera(lv, stop);
      if (tall) out.push(`  HIDDEN: where it blows up, ${stop.x},${stop.y}, is behind ${tall} from the opening camera`);
    };
    behind(level, flightEnd(level, s).stop);
    // Artillery (2026-12-20): a switch's wall on the line gives it a second target, flown over or blown up against.
    for (const flipped of switchedLines(level, s)) {
      const other = flightEnd(flipped.level, s);
      out.push(`  with the wall at ${flipped.x},${flipped.y} ${flipped.how} by its switch, it ${other.text}`);
      behind(flipped.level, other.stop);
    }
  }
  const kicked = 1 + (level.stones?.length ?? 0);
  if (kicked > 2) out.push(`WARN: ${kicked} kicked things (the bomb and ${kicked - 1} stones): the user's limit is two`);
  return out;
}

/**
 * Where a slinger's flight ends on the starting board (walls as they start, no block in the way): rubble it
 * tunnels (and the 3×1 it opens), the tile before something standing that it blows up over, or off the map.
 */
/**
 * What stands in front of a cell from the opening camera, which looks north: a cracked wall, or a switched wall
 * that can stand raised, one or two tiles south (Artillery, 2026-12-20: the crate sat behind the very
 * cracked wall it was there to blow open). Null if nothing does.
 */
function hidesFromCamera(level: Level, c: { x: number; y: number }): string | null {
  const pressed = new Set(level.tiles.flatMap((t, i) => (isSwitch(t) ? [level.groups[i]] : [])));
  for (const dy of [1, 2]) {
    const t = tileAt(level, c.x, c.y + dy);
    if (t === Tile.Cracked) return `the cracked wall at ${c.x},${c.y + dy}`;
    if ((t === Tile.WallUp || t === Tile.WallDown) && pressed.has(level.groups[(c.y + dy) * level.width + c.x])) return `the wall at ${c.x},${c.y + dy}`;
  }
  return null;
}

/** The board with the walls of each nonempty set of switch colors flipped, named by their colors. */
function colorFlips(level: Level): { level: Level; how: string }[] {
  const colors = [...new Set(level.tiles.flatMap((t, i) => (isSwitch(t) ? [level.groups[i]] : [])))].sort();
  const out: { level: Level; how: string }[] = [];
  for (let m = 1; m < 1 << colors.length; m++) {
    const set = colors.filter((_, k) => m & (1 << k));
    const tiles = level.tiles.map((t, i) => (!set.includes(level.groups[i]) ? t : t === Tile.WallUp ? Tile.WallDown : t === Tile.WallDown ? Tile.WallUp : t));
    out.push({ level: { ...level, tiles }, how: set.map((g) => COLOR[g]).join(' and ') });
  }
  return out;
}

/** The board with each switch's wall on a slinger's line flipped, in turn, up to the first that starts raised. */
function switchedLines(level: Level, s: { x: number; y: number; dir: (typeof DIRS)[number] }): { level: Level; x: number; y: number; how: string }[] {
  const pressed = new Set(level.tiles.flatMap((t, i) => (isSwitch(t) ? [level.groups[i]] : [])));
  const { dx, dy } = DIR_DELTA[s.dir];
  const out: { level: Level; x: number; y: number; how: string }[] = [];
  for (let x = s.x + dx, y = s.y + dy; x >= 0 && y >= 0 && x < level.width && y < level.height; x += dx, y += dy) {
    const i = y * level.width + x;
    const t = level.tiles[i];
    if (t === Tile.Cracked) break;
    if ((t !== Tile.WallUp && t !== Tile.WallDown) || !pressed.has(level.groups[i])) continue;
    const tiles = level.tiles.slice();
    tiles[i] = t === Tile.WallUp ? Tile.WallDown : Tile.WallUp;
    out.push({ level: { ...level, tiles }, x, y, how: t === Tile.WallUp ? 'lowered' : 'raised' });
    if (t === Tile.WallUp) break;
  }
  return out;
}

function flightEnd(level: Level, s: { x: number; y: number; dir: (typeof DIRS)[number] }, open: Set<string> = new Set()): { text: string; opens: string[]; stop?: { x: number; y: number } } {
  const said = (text: string, opens: string[] = [], stop?: { x: number; y: number }) => ({ text, opens, ...(stop ? { stop } : {}) });
  const { dx, dy } = DIR_DELTA[s.dir];
  const w = level.width;
  const stones = new Set((level.stones ?? []).map((c) => c.y * w + c.x));
  const up = (t: Tile) => t === Tile.WallUp || t === Tile.Slinger || t === Tile.Spring || t === Tile.Vent;
  let [x, y] = [s.x, s.y];
  for (;;) {
    const [nx, ny] = [x + dx, y + dy];
    if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) return said(`flies off the map past ${x},${y} (lost)`);
    const t = level.tiles[ny * w + nx];
    if (t === Tile.Cracked && !open.has(`${nx},${ny}`)) {
      const hit: string[] = [];
      for (const side of [-1, 0, 1]) {
        const [cx, cy] = [nx + dy * side, ny + dx * side];
        if (tileAt(level, cx, cy) === Tile.Cracked && !open.has(`${cx},${cy}`)) hit.push(`${cx},${cy}`);
      }
      return said(`tunnels the rubble at ${nx},${ny} (opens ${hit.join(' ')})`, hit);
    }
    if (up(t)) break;
    [x, y] = [nx, ny];
  }
  if (x === s.x && y === s.y) return said('WARN: something stands right in front of it (every kick into it bumps)');
  // It blows up on what it hit (2026-12-20), over the tile before: its four sides are the reach.
  const t = tileAt(level, x, y);
  const over = stones.has(y * w + x) ? ', shattering the stone there' : t === Tile.Empty ? ', in mid-air' : '';
  const past = tileAt(level, x + dx, y + dy);
  const what = past === Tile.WallUp ? (level.tiles.some((u, i) => isSwitch(u) && level.groups[i] === level.groups[(y + dy) * w + x + dx]) ? 'the raised wall' : 'the low wall') : 'what stands';
  return said(`blows up at ${x},${y}${over}, against ${what} at ${x + dx},${y + dy}`, [], { x, y });
}

/**
 * Lint for the minefield (2026-12-20): per mine, what its cross holds (cracked walls it opens, stones it
 * shatters, the floor it blows out, the start, the goal or the crate's dispenser), and the mines and the
 * crate a blast of it would set off in a chain.
 */
function minefieldLint(level: Level): string[] {
  const out: string[] = [];
  const w = level.width;
  for (const m of level.mines ?? []) {
    const cross = crossOf(m).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < level.height);
    const beside = cross.slice(1);
    const named = (t: Tile) => beside.filter(([x, y]) => tileAt(level, x, y) === t).map(([x, y]) => `${x},${y}`);
    const holes = cross.filter(([x, y]) => (tileAt(level, x, y) === Tile.Floor && !(level.bomb?.x === x && level.bomb.y === y)) || tileAt(level, x, y) === Tile.Mine).length;
    const stones = beside.filter(([x, y]) => level.stones?.some((c) => c.x === x && c.y === y)).map(([x, y]) => `${x},${y}`);
    const parts = [
      `blows out ${holes} tile${holes === 1 ? '' : 's'}`,
      named(Tile.Cracked).length ? `opens Z ${named(Tile.Cracked).join(' ')}` : '',
      stones.length ? `shatters B ${stones.join(' ')}` : '',
      named(Tile.Mine).length ? `chains to the mine${named(Tile.Mine).length === 1 ? '' : 's'} at ${named(Tile.Mine).join(' ')}` : '',
      level.bomb && beside.some(([x, y]) => x === level.bomb!.x && y === level.bomb!.y) ? 'sets off a crate in the hatch' : '',
      beside.some(([x, y]) => x === level.start.x && y === level.start.y) ? 'WARN: the start is beside it' : '',
      named(Tile.Goal).length ? 'note: the goal is beside it (it stays)' : '',
    ].filter(Boolean);
    out.push(`(@${m.x},${m.y}: ${parts.join(', ')}`);
  }
  return out;
}

/**
 * Lint for the charge (2026-12-20): per charge, how much of its island drops as the level starts and at most (a
 * bridge out joining more), the fuses on it (each also fires a crate out on the board), where the block stands
 * beside it to be thrown and which way, what else rests on the island (the start, stones, the crate), and a
 * WARN for a charge no fuse sits on the island of (only a blast can set it off).
 */
function chargeLint(level: Level): string[] {
  const out: string[] = [];
  const w = level.width;
  const xy = (i: number) => `${i % w},${Math.floor(i / w)}`;
  for (const c of level.charges ?? []) {
    const now = islandOf(level, level.bridgesOn, c);
    const most = widestIsland(level, c);
    // A fuse buried under a cracked wall counts once a blast opens it (Mother Lode): read the board with them showing.
    const open = unburied(level);
    const fuses = most.filter((i) => open.tiles[i] === Tile.Fuse);
    const buried = (i: number) => level.tiles[i] !== Tile.Fuse;
    const beside = DIRS.flatMap((d) => {
      const [x, y] = [c.x + DIR_DELTA[d].dx, c.y + DIR_DELTA[d].dy];
      // A block on a fuse beside it is thrown away from it: the way the fuse lies from it.
      return tileAt(open, x, y) === Tile.Fuse ? [`${buried(y * w + x) ? 'buried ' : ''}fuse ${x},${y} throws ${d}`] : [];
    });
    const stones = (level.stones ?? []).filter((s) => most.includes(s.y * w + s.x)).map((s) => `${s.x},${s.y}`);
    const switches = most.filter((i) => isSwitch(level.tiles[i])).map(xy);
    // A slinger whose line runs through the charge's cross can set it off from afar: a crate blowing up there
    // (against a raised wall, Sinkhole) reaches it. Then no fuse on the island is the design, not a slip.
    const cross = new Set(crossOf(c).map(([x, y]) => `${x},${y}`));
    const lines = level.tiles.flatMap((t, i) => {
      if (t !== Tile.Slinger) return [];
      const d = DIR_DELTA[DIRS[level.groups[i]]];
      for (let [x, y] = [(i % w) + d.dx, Math.floor(i / w) + d.dy]; x >= 0 && y >= 0 && x < w && y < level.height; x += d.dx, y += d.dy) {
        if (cross.has(`${x},${y}`)) return [`l@${xy(i)}`];
      }
      return [];
    });
    const parts = [
      `drops ${now.length} tile${now.length === 1 ? '' : 's'}${most.length > now.length ? ` (${most.length} with every bridge out)` : ''}`,
      fuses.length ? `fuses on it ${fuses.map((i) => `${xy(i)}${buried(i) ? ' (buried)' : ''}`).join(' ')}` : lines.length ? `no fuse on its island: set off from afar, ${lines.join(' ')}'s line runs beside it` : 'WARN: no fuse on its island, only a blast sets it off',
      beside.length ? beside.join(', ') : fuses.length ? 'note: no fuse beside it, so pressing one there drops the block with the island unless it stands beside the charge' : '',
      level.bomb && fuses.length ? 'note: its fuses also fire a crate out on the board' : '',
      most.includes(level.start.y * w + level.start.x) ? 'note: the start is on it' : '',
      stones.length ? `drops B ${stones.join(' ')}` : '',
      switches.length ? `drops the switch${switches.length === 1 ? '' : 'es'} at ${switches.join(' ')}` : '',
    ].filter(Boolean);
    out.push(`/@${c.x},${c.y}: ${parts.join(', ')}`);
  }
  return out;
}

/** A move's bomb events (the mine): `KICK(1,0→2,0)`, `FUSE(3,0)`, `BLAST(2,2 opened 3,2 shattered 2,1 threw right)`, `MINE(3,0 holes 3 opened 4,0)`, `DISPENSE(1,1→0,2)` (or `DISPENSE(1,1 nothing)`). */
export function bombText(r: Partial<Pick<StepResult, 'fused' | 'bombNudged' | 'bombSank' | 'blast' | 'bombDrop' | 'fling' | 'mines' | 'dispensed'>>): string {
  const at = (c: { x: number; y: number }) => `${c.x},${c.y}`;
  const way = (m: { from: { x: number; y: number }; to: { x: number; y: number }; lost: boolean }) => `${at(m.from)}→${m.lost ? 'LOST' : at(m.to)}`;
  const b = r.blast;
  return [
    r.bombNudged ? `KICK(${way(r.bombNudged)})` : '',
    r.fling ? `FLING(${at(r.fling.from)}→${at(r.fling.to)} ${r.fling.end})` : '',
    r.bombSank ? `BOMB SANK(${at(r.bombSank)})` : '',
    r.fused ? `FUSE(${r.fused.map(at).join(' ')})` : '',
    b ? `BLAST(${at(b)}${b.tunnel ? ' 3×1' : ''}${b.opened.length ? ` opened ${b.opened.map(at).join(' ')}` : ''}${b.shattered.length ? ` shattered ${b.shattered.map(at).join(' ')}` : ''}${b.launch ? ` threw ${b.launch}` : ''}${b.opened.length || b.shattered.length || b.launch || r.mines?.length ? '' : ' wasted'})` : '',
    ...(r.mines ?? []).map(
      (m) => `${m.charge ? 'CHARGE' : m.holes ? 'MINE' : 'CRATE'}(${at(m)}${m.holes ? ` ${m.charge ? 'dropped' : 'holes'} ${m.holes.length}` : ''}${m.opened.length ? ` opened ${m.opened.map(at).join(' ')}` : ''}${m.shattered.length ? ` shattered ${m.shattered.map(at).join(' ')}` : ''}${m.launch ? ` threw ${m.launch}` : ''})`,
    ),
    r.dispensed ? `DISPENSE(${r.dispensed.map(at).join(' ')}${r.bombDrop ? `→${at(r.bombDrop)}` : ' nothing'})` : '',
  ].filter(Boolean).join(' ');
}
