import * as THREE from 'three';

/**
 * Where Coral Cay's surroundings go on a level (render/lagoon.ts): every island and every route at sea is
 * settled where it shows clear of the board from all four resting turns of the camera, or stays out. Amethyst
 * Spires' geodes float by the same rules (render/spires.ts, 2026-12-27), with their own distances and shapes.
 *
 * This runs each time a level loads, over some 400,000 spots, so it has to be quick: it once took over half a
 * second, a freeze on every level (2026-12-03). Hence points in one reused array, and each test stopping at the
 * first point that fails it.
 */

/** The islands' distances from the board, heights and sizes, all in the scene's own units (a board ten across). */
const ISLAND_DISTS = [26, 32, 38, 44, 50, 56, 62, 68, 75, 82, 90, 99, 110];
const ISLAND_TOPS = [-14, -20, -25, -30, -35, -40, -46, -52];
/** The sizes an island may take, biggest first: it shrinks where a turn has little room. */
const SIZES = [1.1, 0.95, 0.8, 0.68, 0.56, 0.46, 0.38];
/** Gulls round a small island keep to a circle this much smaller at least. */
export const GULL_MIN = 0.5;
/** Where on screen (NDC) a framed island must keep: off the edges, under the thin band of sky. */
const FRAME_X = 0.92;
const FRAME_TOP = 0.86;
const FRAME_BOTTOM = -0.8;
const SEA_DISTS = [80, 92, 104, 118, 132, 148, 165];
/** How much of the drop to the sea a waterfall may pour, longest first, and the least it may. */
const FALL_REACH = [1, 0.7, 0.5, 0.35, 0.25];
const MIN_FALL = 6;
/** Islands that are plenty for one turn: past this none is added for it. */
const ENOUGH = 2;
/** How many of the 12 points round its sand may hide behind the board, where a turn has no room for a whole one. */
const TUCK = 5;
const TUCK_SIZES = [...SIZES, 0.32];
/** Up to where on screen (NDC) the sea is solid, before it fades into the sky (makeSea fades from 0.9 of the height). */
const SEA_SOLID = 0.72;
/** How far from the board's outline on screen anything keeps, in screen halves (NDC). */
const MARGIN = 0.08;
/** An island's top (sand and palms) keeps this far off the board's outline on screen; its rock may go behind the board. */
const TOP_MARGIN = 0.03;

export type Box = { x0: number; x1: number; y0: number; y1: number };

export interface IslandShape {
  radius: number;
  depth: number;
  /** Where its waterfall pours off: the direction (from straight at the turn it's framed at, if `faces`) and how far out; 0 for no fall. */
  fallAngle: number;
  fallAt: number;
  faces?: boolean;
  /** How high what stands on it reaches (9: palms). */
  tall?: number;
}

export interface IslandSpot {
  x: number;
  z: number;
  top: number;
  /** Its size, and how much of the drop to the sea its fall pours. */
  k: number;
  reach: number;
  /** The turn it was chosen for. */
  turn: number;
}

export interface SettleInput {
  /** The camera at its four resting turns, and the corners of the box it frames (the board), in the world. */
  views: THREE.PerspectiveCamera[];
  board: THREE.Vector3[];
  /** The scene's middle and scale in the world. */
  center: THREE.Vector3;
  scale: number;
  seaY: number;
  islands: IslandShape[];
  /** The radius of each route at sea, in the order they choose. */
  routes: number[];
  /** The HUD's boxes on screen, in NDC. */
  hud: Box[];
  /** Other distances and heights than Coral Cay's, and how far apart islands keep. */
  dists?: number[];
  tops?: number[];
  apart?: number;
  /** No gulls to leave room for. */
  still?: boolean;
  /** The first island belongs in the opening view, even with its near side behind the board. */
  opening?: boolean;
  /** Every fall runs all the way down wherever a spot allows it, even from turns where only its lower end shows. */
  wholeFalls?: boolean;
  /** Whether something else is in the way of an island there. */
  blocked?: (x: number, top: number, z: number, radius: number, depth: number) => boolean;
}

/** An island's outline is its sand, its palms' tips and its rock's foot; its body adds its gulls and its rock's waist. */
const CROWN = 16;
const SHAPE = CROWN + 1;
const BODY = SHAPE + 22;

/** The points of a ring round the origin, so each candidate only scales and moves them. */
const unit = (n: number) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]);
const RINGS = { 4: unit(4), 6: unit(6), 8: unit(8), 12: unit(12) };

/** The edges of the smallest convex shape round some points, facing out. */
function outline(points: number[][]): number[][] {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (ps: number[][]) => {
    const out: number[][] = [];
    for (const p of ps) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const round = [...half(sorted), ...half([...sorted].reverse())];
  return round.map((a, i) => {
    const b = round[(i + 1) % round.length];
    const [nx, ny] = [b[1] - a[1], a[0] - b[0]];
    const long = Math.sqrt(nx * nx + ny * ny) || 1;
    return [nx / long, ny / long, (nx * a[0] + ny * a[1]) / long];
  });
}

const meets = (a: Box, b: Box, pad: number) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

/**
 * Settle the islands, then the routes at sea. Islands go round the turns in order, each taking the clear
 * spot that shows it biggest and whole from its turn; the routes follow, the same way. Null: no room.
 */
export function settle(input: SettleInput): { islands: (IslandSpot | null)[]; routes: ({ x: number; z: number } | null)[] } {
  const { views, board, center, scale, seaY, hud } = input;
  const probe = new THREE.Vector3();
  // The board's outline on screen at each turn, as its edges: [nx, ny, d], a point's distance outside one being nx x + ny y - d.
  // The outline itself, not the box round it: a wide board narrows into the distance, and its box left no room for an
  // island in the opening view of eight levels (2026-12-27).
  const edges = views.map((cam) => outline(board.map((c) => probe.copy(c).project(cam).toArray())));
  // How deep the board's far side lies from each turn (NDC depth), for islands that may stand behind it.
  const farSide = views.map((cam) => Math.max(...board.map((c) => probe.copy(c).project(cam).z)));
  // Each turn's matrices, unpacked: into the camera's space, then onto the screen (a perspective matrix is mostly
  // zeros). Kept as the two steps `Vector3.project` takes, rounding and all: mirrored spots tie exactly, and
  // rounding is what chooses between them, so one combined matrix moved islands on two thirds of the levels.
  const toCamera = views.map((cam) => cam.matrixWorldInverse.elements);
  const toScreen = views.map((cam) => cam.projectionMatrix.elements);

  // The candidate's points (x, y, z each), and where the last one projected landed (NDC), then its distance in
  // front of the camera. An array, since plain variables written from inner functions allocate on every write.
  const pts = new Float64Array(BODY * 3);
  const at = new Float64Array(4);
  const project = (v: number, x: number, y: number, z: number) => {
    const [c, m] = [toCamera[v], toScreen[v]];
    const [wx, wy, wz] = [center.x + x * scale, y * scale, center.z + z * scale];
    const cx = c[0] * wx + c[4] * wy + c[8] * wz + c[12];
    const cy = c[1] * wx + c[5] * wy + c[9] * wz + c[13];
    const cz = c[2] * wx + c[6] * wy + c[10] * wz + c[14];
    const w = 1 / -cz;
    at[0] = (m[0] * cx + m[8] * cz) * w;
    at[1] = (m[5] * cy + m[9] * cz) * w;
    at[2] = (m[10] * cz + m[14]) * w;
    at[3] = -cz;
  };
  const point = (v: number, i: number) => project(v, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
  const put = (i: number, x: number, y: number, z: number) => {
    pts[i * 3] = x;
    pts[i * 3 + 1] = y;
    pts[i * 3 + 2] = z;
  };
  const ring = (from: number, x: number, y: number, z: number, r: number, n: keyof typeof RINGS) => {
    const u = RINGS[n];
    for (let i = 0; i < n; i++) put(from + i, x + u[i][0] * r, y, z + u[i][1] * r);
  };
  const inFrame = () => at[0] > -FRAME_X && at[0] < FRAME_X && at[1] > FRAME_BOTTOM && at[1] < FRAME_TOP;
  const offScreen = () => at[2] > 1 || Math.abs(at[0]) > 1 || Math.abs(at[1]) > 1;
  /** Whether the last point projected keeps this far off the board's outline at this turn. */
  const offBoard = (v: number, margin: number) => {
    for (const e of edges[v]) if (e[0] * at[0] + e[1] * at[1] - e[2] > margin) return true;
    return false;
  };
  /** Whether the first `n` points stay clear of the board on screen at every turn, all of them past one same edge, so no corner of it pokes in. */
  const clear = (n: number, margin: number) => {
    for (let v = 0; v < views.length; v++) {
      let past = (1 << edges[v].length) - 1;
      for (let i = 0; i < n && past; i++) {
        point(v, i);
        if (offScreen()) continue;
        for (let e = 0; e < edges[v].length; e++) {
          const [nx, ny, d] = edges[v][e];
          if (nx * at[0] + ny * at[1] - d <= margin) past &= ~(1 << e);
        }
      }
      if (!past) return false;
    }
    return true;
  };
  /** Whether at every turn the palms and most of the sand clear the board (`behind` sees to it the rest lies behind it). */
  const tucked = () => {
    for (let v = 0; v < views.length; v++) {
      let hid = 0;
      for (let i = 0; i < CROWN; i++) {
        point(v, i);
        if (offScreen() || offBoard(v, TOP_MARGIN)) continue;
        if (i >= 12 || ++hid > TUCK) return false;
      }
    }
    return true;
  };
  /**
   * Whether the last point projected, if it meets the board on screen, lies behind it: the board may cover
   * part of an island, never the other way round.
   */
  const behindAt = (v: number) => offScreen() || offBoard(v, MARGIN) || at[2] > farSide[v];
  const behind = (n: number) => {
    for (let v = 0; v < views.length; v++) {
      for (let i = 0; i < n; i++) {
        point(v, i);
        if (!behindAt(v)) return false;
      }
    }
    return true;
  };
  /** Whether a fall pouring this far stays behind the board, and shows only where its top (and its island) shows too. */
  const pours = (x: number, top: number, z: number, reach: number) => {
    const drop = (seaY - top) * reach;
    if (-drop < MIN_FALL) return false;
    for (let v = 0; v < views.length; v++) {
      project(v, x, top, z);
      const topSeen = at[2] < 1 && Math.abs(at[0]) < 0.97 && at[1] < 0.9;
      for (const part of [0.15, 0.4, 0.75, 1]) {
        project(v, x, top + drop * part, z);
        if (!behindAt(v)) return false;
        if (!topSeen && !input.wholeFalls && at[2] < 1 && Math.abs(at[0]) < 1.1 && Math.abs(at[1]) < 1.1) return false;
      }
    }
    return true;
  };
  /**
   * The island's outline on screen at a turn: a box if it shows whole, clear of the edges and the HUD, null if
   * it doesn't show there at all, and false if it shows but not so. Just past the edge counts as showing: an
   * island's edge shows before its outline's points do.
   */
  const boxAt = (v: number): Box | null | false => {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    let [on, cut] = [false, false];
    for (let i = 0; i < SHAPE; i++) {
      point(v, i);
      if (at[2] > 1) continue;
      if (Math.abs(at[0]) < 1.15 && Math.abs(at[1]) < 1.15) on = true;
      if (!inFrame()) cut = true;
      if (on && cut) return false;
      x0 = Math.min(x0, at[0]);
      x1 = Math.max(x1, at[0]);
      y0 = Math.min(y0, at[1]);
      y1 = Math.max(y1, at[1]);
    }
    if (!on) return null;
    const b = { x0, x1, y0, y1 };
    return hud.some((h) => meets(b, h, 0.02)) ? false : b;
  };

  /**
   * Measure the outline at the turn it's to be framed at, into `box`: false as soon as a point leaves the frame,
   * which most spots do on their first or second. Nearly all the search's time goes here, some 50,000 spots a
   * level, so it's `project` written out.
   */
  const box = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const measure = (v: number): boolean => {
    const [c, m] = [toCamera[v], toScreen[v]];
    const [c0, c1, c2, c4, c5, c6] = [c[0], c[1], c[2], c[4], c[5], c[6]];
    const [c8, c9, c10, c12, c13, c14] = [c[8], c[9], c[10], c[12], c[13], c[14]];
    const [m0, m5, m8, m9, m10, m14] = [m[0], m[5], m[8], m[9], m[10], m[14]];
    const [ox, oz] = [center.x, center.z];
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < SHAPE * 3; i += 3) {
      const wx = ox + pts[i] * scale;
      const wy = pts[i + 1] * scale;
      const wz = oz + pts[i + 2] * scale;
      const cz = c2 * wx + c6 * wy + c10 * wz + c14;
      const w = 1 / -cz;
      if ((m10 * cz + m14) * w > 1) continue;
      const x = (m0 * (c0 * wx + c4 * wy + c8 * wz + c12) + m8 * cz) * w;
      if (!(x > -FRAME_X && x < FRAME_X)) return false;
      const y = (m5 * (c1 * wx + c5 * wy + c9 * wz + c13) + m9 * cz) * w;
      if (!(y > FRAME_BOTTOM && y < FRAME_TOP)) return false;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    box.x0 = x0;
    box.x1 = x1;
    box.y0 = y0;
    box.y1 = y1;
    return x1 >= x0;
  };
  /**
   * Whether no size can be framed at this turn: the middle of the island's sand is out of the frame, with all of
   * its rim in front of the camera, so some of the rim is out of the frame too.
   */
  const hopeless = (v: number, x: number, top: number, z: number, radius: number) => {
    project(v, x, top, z);
    const { near, far } = views[v];
    const rim = radius * SIZES[0] * scale;
    return !inFrame() && at[3] - rim > near && at[3] + rim < far;
  };

  const taken: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);

  // Islands. Each turn should frame its own: an island counts for a turn only when it shows whole there,
  // clear of the HUD and of the other islands shown there; it shrinks (SIZES) where room is tight.
  const boxes: Box[][] = views.map(() => []);
  const islands: (IslandSpot | null)[] = input.islands.map(() => null);
  let next = 0;
  const { dists = ISLAND_DISTS, tops = ISLAND_TOPS, apart = 14 } = input;
  /** The next island's best spot for a turn. */
  const seek = (v: number, tucks: boolean, whole = !!input.wholeFalls): (IslandSpot & { seen: (Box | null)[] }) | null => {
    const isle = input.islands[next];
    const tall = isle.tall ?? 9;
    const fallAngle = isle.fallAngle + (isle.faces ? ((1 - v) * Math.PI) / 2 : 0);
    let best: (IslandSpot & { score: number; seen: (Box | null)[] }) | null = null;
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      for (const dist of dists) {
        const [x, z] = [Math.cos(a) * dist, Math.sin(a) * dist];
        if (!free(x, z, isle.radius + apart)) continue;
        for (const top of tops) {
          if (hopeless(v, x, top, z, isle.radius)) continue;
          // The biggest size that frames whole from this turn.
          for (const k of tucks ? TUCK_SIZES : SIZES) {
            const [r, d] = [isle.radius * k, isle.depth * k];
            // Its top (sand, pool, palms) has to show; its rock may tuck behind the board.
            ring(0, x, top, z, r, 12);
            ring(12, x, top + tall * k, z, r * 0.6, 4);
            put(CROWN, x, top - d, z);
            if (!measure(v) || hud.some((h) => meets(box, h, 0.02))) continue;
            const score = box.x1 - box.x0;
            if (best && score <= best.score) break;
            if (input.blocked?.(x, top, z, r, d)) continue;
            // Clear of the board from every turn (sand, palms, gulls, rock, the fall), its fall only
            // where its top shows, and off the islands already shown at any turn it shows at.
            if (!(tucks ? tucked() : clear(CROWN, TOP_MARGIN))) continue;
            // Gulls wheel up to 12 out and 10 up, by their island's size (fly).
            const g = input.still ? 0 : Math.max(k, GULL_MIN);
            ring(SHAPE, x, top + 11 * g, z, 13 * g, 8);
            ring(SHAPE + 8, x, top + 5 * g, z, 13 * g, 8);
            ring(SHAPE + 16, x, top - d * 0.5, z, r * 0.5, 6);
            if (!behind(BODY)) continue;
            // The fall pours as far down as it can without coming in front of the board, fading to mist
            // where it stops short of the sea (FALL_REACH).
            const out = isle.fallAt * k + 1;
            const [fx, fz] = [x + Math.cos(fallAngle) * out, z + Math.sin(fallAngle) * out];
            const reach = isle.fallAt ? FALL_REACH.find((f) => pours(fx, top, fz, f)) : 0;
            if (reach === undefined || (whole && isle.fallAt && reach < 1)) continue;
            // From every turn it shows whole or not at all (never cut off at an edge), off the others there.
            const seen: (Box | null)[] = [];
            for (let w = 0; w < views.length; w++) {
              const b = boxAt(w);
              if (b === false || (b && boxes[w].some((o) => meets(b, o, 0.03)))) break;
              seen.push(b);
            }
            if (seen.length < views.length) continue;
            best = { score, x, z, top, k, reach, turn: v, seen };
            break;
          }
        }
      }
    }
    if (!best && whole) return seek(v, tucks, false);
    return best as (IslandSpot & { seen: (Box | null)[] }) | null;
  };
  // Two rounds with every top in full view, then one for any turn still without an island, its near sand behind the board.
  for (let round = 0; round < 3; round++) {
    const tucks = round === 2;
    for (let v = 0; v < views.length && next < islands.length; v++) {
      if (boxes[v].length >= (tucks ? 1 : ENOUGH)) continue;
      const best = seek(v, tucks) ?? (input.opening && next === 0 && !tucks ? seek(v, true) : null);
      if (!best) continue;
      const { x, z, top, k, reach, turn } = best;
      taken.push({ x, z, r: input.islands[next].radius * k + 4 });
      best.seen.forEach((b, w) => b && boxes[w].push(b));
      islands[next++] = { x, z, top, k, reach, turn };
    }
  }

  // Routes at sea, kept off the islands' water and each other.
  const LOOP = 12;
  /** How well the loop shows from one turn: the share on screen, times how wide it spreads. */
  const shows = (v: number) => {
    let [inside, x0, x1] = [0, Infinity, -Infinity];
    for (let i = 0; i < LOOP; i++) {
      point(v, i);
      if (at[2] > 1) continue;
      x0 = Math.min(x0, at[0]);
      x1 = Math.max(x1, at[0]);
      if (Math.abs(at[0]) < 0.96 && at[1] < 0.93 && at[1] > -0.95) inside++;
    }
    const share = inside / LOOP;
    return share < 0.999 ? share * share * 0.25 * (x1 - x0) : x1 - x0;
  };
  /** Whether the loop stays low enough on screen, from every turn, to be over the sea, not where it fades into the sky. */
  const underSky = () => {
    for (let v = 0; v < views.length; v++) {
      for (let i = 0; i < LOOP; i++) {
        point(v, i);
        if (!(at[2] > 1 || Math.abs(at[0]) > 1 || at[1] < SEA_SOLID)) return false;
      }
    }
    return true;
  };
  const routes = input.routes.map((radius, i) => {
    const v = (i + 1) % views.length;
    let best: { score: number; x: number; z: number } | null = null;
    for (let deg = 0; deg < 360; deg += 6) {
      const a = (deg * Math.PI) / 180;
      for (const dist of SEA_DISTS) {
        const [x, z] = [Math.cos(a) * dist, Math.sin(a) * dist];
        if (!free(x, z, radius + 3)) continue;
        ring(0, x, seaY, z, radius + 2, LOOP);
        const score = shows(v);
        if (best && score <= best.score) continue;
        if (views.some((_, w) => w !== v && shows(w) > score)) continue;
        if (clear(LOOP, MARGIN) && underSky()) best = { score, x, z };
      }
    }
    if (!best) return null;
    taken.push({ x: best.x, z: best.z, r: radius + 3 });
    return { x: best.x, z: best.z };
  });
  return { islands, routes };
}
