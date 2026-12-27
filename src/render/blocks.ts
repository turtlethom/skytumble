import * as THREE from 'three';
import { seeded } from './scenery';

/**
 * The block's dress in each world (2026-12-26, the user: every world's block should have the detail of Copperhill Mines' and
 * Amethyst Spires'), as raw as nature left it. No symbols, borders or brackets: both tries at
 * those read as man made ("a bit overdesigned"; corners "shouldn't look so mechanical").
 *
 * When a roll ends the block snaps back to its standard pose (`placeBlock`), the same shape turned. So an end has to look
 * the same after any quarter turn, a long side after a half turn, and all four sides alike, or the pattern jumps on every
 * move. Everything is drawn through `turned`, which sees to that; no light side or dark side either: the lights do that.
 */
export type BlockLook = 'planks' | 'icy' | 'windworn' | 'moonrock' | 'plain' | 'bricks' | 'plaster' | 'limestone' | 'driftwood' | 'molten';

/** Looks for worlds whose block changes length: they draw a side for each, one to three cubes long (the others only the normal block's). */
const GROWS: BlockLook[] = ['bricks', 'plaster', 'limestone', 'driftwood', 'molten'];

/** Pixels to a tile. An end is one tile square, a side one by two. */
const U = 384;
const TAU = Math.PI * 2;

/** One face, drawn in tiles from its middle: `h` its half-length (0.5 an end, 1 a long side). `side` tells a cube's side from an end. */
interface Face {
  ctx: CanvasRenderingContext2D;
  h: number;
  side: boolean;
  rnd: () => number;
}

/** Draws once for each way round the face can come to rest: four on an end, two on a side. */
function turned({ ctx, h }: Face, draw: () => void): void {
  const ways = h === 0.5 ? 4 : 2;
  for (let i = 0; i < ways; i++) {
    ctx.save();
    ctx.rotate((i / ways) * TAU);
    draw();
    ctx.restore();
  }
}

/** The same at all four corners, each drawn as the top left one, reaching in to the right and down. */
function corners({ ctx, h }: Face, draw: (i: number) => void): void {
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
    ctx.save();
    ctx.translate(sx * 0.5, sy * h);
    ctx.scale(-sx, -sy);
    draw(i);
    ctx.restore();
  });
}

function fill(ctx: CanvasRenderingContext2D, color: string | CanvasGradient, path: () => void): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  path();
  ctx.fill();
}

function shape(ctx: CanvasRenderingContext2D, points: number[][]): void {
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Stone: soft lighter and darker patches, and fine flecks. */
function stone(f: Face, base: string, dark: string, light: string): void {
  const { ctx, h, rnd } = f;
  ctx.fillStyle = base;
  ctx.fillRect(-0.5, -h, 1, h * 2);
  for (let i = 0; i < 14 * h; i++) {
    const [x, y, r] = [rnd() - 0.5, (rnd() * 2 - 1) * h, 0.12 + rnd() * 0.16];
    // Its turned copies would pile up into one stain in the middle.
    if (Math.hypot(x, y) < r * 1.3) continue;
    const color = i % 2 ? dark : light;
    turned(f, () => {
      const soft = ctx.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, `${color}66`);
      soft.addColorStop(1, `${color}00`);
      fill(ctx, soft, () => ctx.arc(x, y, r, 0, TAU));
    });
  }
  for (let i = 0; i < 90 * h; i++) {
    const [x, y, r] = [rnd() - 0.5, (rnd() * 2 - 1) * h, 0.003 + rnd() * 0.005];
    turned(f, () => fill(ctx, `${i % 3 ? dark : light}99`, () => ctx.arc(x, y, r, 0, TAU)));
  }
}

/**
 * What has gathered on a corner (ice, a darker crust), as an uneven patch creeping furthest along the edges: `shades` from its
 * dark rim to its lit spots. `jagged` breaks it into flat pieces. Its own seed, so it meets itself where faces meet;
 * the same across the corner's diagonal, or a quarter turn would show.
 */
function gathered(f: Face, shades: [string, string, string], reach: number, jagged = false): void {
  const { ctx } = f;
  corners(f, () => {
    const rnd = seeded(43);
    const STEPS = jagged ? 8 : 9;
    const half = Array.from({ length: STEPS + 1 }, (_, i) => {
      const a = (i / STEPS) * (Math.PI / 4);
      // Ice grows in shards, long and short by turns; anything else creeps out in a soft, uneven edge.
      const r = jagged
        ? reach * (0.6 + 0.4 * Math.cos(2 * a) ** 2) * (i % 2 ? 0.5 + rnd() * 0.16 : i ? 0.8 + rnd() * 0.35 : 1)
        : reach * (0.5 + 0.5 * Math.cos(2 * a) ** 2) * (i ? 0.84 + rnd() * 0.34 : 1);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const rim = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [y, x])];
    const patch = (k: number) => {
      const at = rim.map(([x, y]) => [x * k, y * k]);
      ctx.moveTo(0, 0);
      ctx.lineTo(at[0][0], at[0][1]);
      for (let i = 1; i < at.length; i++) {
        if (jagged) ctx.lineTo(at[i][0], at[i][1]);
        else ctx.quadraticCurveTo(at[i - 1][0], at[i - 1][1], (at[i - 1][0] + at[i][0]) / 2, (at[i - 1][1] + at[i][1]) / 2);
      }
      ctx.lineTo(at[at.length - 1][0], at[at.length - 1][1]);
      ctx.closePath();
    };
    const pair = (x: number, y: number, draw: (x: number, y: number) => void) => (draw(x, y), draw(y, x));
    fill(ctx, `${shades[0]}55`, () => patch(1.12));
    fill(ctx, shades[0], () => patch(1));
    fill(ctx, shades[1], () => patch(jagged ? 0.9 : 0.86));
    if (jagged) {
      // Flat pieces catching the light, from the corner out to the rim.
      for (let i = 0; i < rim.length - 1; i++) {
        if (Math.min(i, rim.length - 2 - i) % 2) continue;
        fill(ctx, shades[2], () => shape(ctx, [[0, 0], rim[i].map((v) => v * 0.86), rim[i + 1].map((v) => v * 0.86)]));
      }
      return;
    }
    // Crumbs: lit and dark ones on it, and a few strays beyond its rim.
    for (let i = 0; i < 26; i++) {
      const a = rnd() * (Math.PI / 4);
      const out = 0.1 + rnd() * 1.25;
      const r = reach * (0.5 + 0.5 * Math.cos(2 * a) ** 2) * out;
      const size = (0.006 + rnd() * 0.012) * (out > 0.95 ? 0.8 : 1);
      pair(Math.cos(a) * r, Math.sin(a) * r, (x, y) => fill(ctx, out > 0.95 ? shades[1] : shades[i % 2 ? 2 : 0], () => ctx.arc(x, y, size, 0, TAU)));
    }
  });
}

/** Hairline cracks in from the edges, each wandering a little way and thinning out. */
function cracks(f: Face, count: number, dark: string, light: string): void {
  const { ctx, h, rnd } = f;
  for (let i = 0; i < count; i++) {
    // From a long edge, clear of the corners.
    let [x, y] = [-0.5, (rnd() * 2 - 1) * (h - 0.32)];
    const lean = (rnd() - 0.5) * 1.6;
    const line = [[x, y]];
    for (let k = 0; k < 5; k++) line.push([(x += 0.03 + rnd() * 0.04), (y += lean * 0.05 + (rnd() - 0.5) * 0.06)]);
    turned(f, () => {
      for (const [off, color] of [[0.007, light], [0, dark]] as const) {
        for (let k = 1; k < line.length; k++) {
          ctx.strokeStyle = color;
          ctx.lineCap = 'round';
          ctx.lineWidth = 0.011 * (1 - (k - 1) / line.length);
          ctx.beginPath();
          ctx.moveTo(line[k - 1][0], line[k - 1][1] + off);
          ctx.lineTo(line[k][0], line[k][1] + off);
          ctx.stroke();
        }
      }
    });
  }
}

/** One board lying along y, from its middle: its own tone, grain that parts round a knot if it has one, and a dark seam round it. */
function board(f: Face, [x, y, w, l]: number[], tone: string, knot?: [number, number]): void {
  const { ctx, rnd } = f;
  const [dark, light, seam] = ['#94704c', '#e2c199', '#5e422b'];
  const count = Math.round(w * 40);
  const kr = 0.05;
  const grain = Array.from({ length: count }, (_, i) => {
    const x0 = -w / 2 + ((i + 0.2 + rnd() * 0.6) / count) * w;
    const lean = rnd() * TAU;
    const points = Array.from({ length: 41 }, (_, k) => {
      const at = -l / 2 + (k / 40) * l;
      let gx = x0 + 0.006 * Math.sin(at * 5 + x0 * 6) + 0.002 * Math.sin(at * 13 + lean);
      if (knot) {
        const [dx, dy] = [x0 - knot[0], (at - knot[1]) / 2.1];
        gx += Math.sign(dx || 1) * kr * 1.1 * Math.exp(-(dy * dy) / (kr * kr)) * Math.exp(-Math.abs(dx) / (kr * 1.5));
      }
      return [gx, at];
    });
    return { points, color: i % 3 === 1 ? light : dark, width: 0.003 + rnd() * 0.006 };
  });
  turned(f, () => {
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(-w / 2, -l / 2, w, l);
    ctx.clip();
    ctx.fillStyle = tone;
    ctx.fillRect(-w / 2, -l / 2, w, l);
    for (const { points, color, width } of grain) {
      ctx.strokeStyle = `${color}b0`;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([gx, gy], k) => (k ? ctx.lineTo(gx, gy) : ctx.moveTo(gx, gy)));
      ctx.stroke();
    }
    if (knot) {
      for (const [k, color] of [[1, '#7c593b'], [0.75, '#a67f58'], [0.4, '#7c593b']] as const) {
        fill(ctx, color, () => ctx.ellipse(knot[0], knot[1], kr * 0.7 * k, kr * 1.1 * k, 0, 0, TAU));
      }
    }
    // The worn edge catching the light, then the gap to the next board.
    ctx.strokeStyle = '#efd3ae90';
    ctx.lineWidth = 0.034;
    ctx.strokeRect(-w / 2, -l / 2, w, l);
    ctx.strokeStyle = seam;
    ctx.lineWidth = 0.02;
    ctx.strokeRect(-w / 2, -l / 2, w, l);
  });
}

/** First Glade: wooden planks in the big trees' trunk colors (`BARK` in grove.ts), a shade brighter, no two boards quite the
 *  same tone. Boards run the length of the sides, their joints staggered; on an end four of them go round a middle one's cut end. */
function planks(f: Face): void {
  const { ctx } = f;
  if (f.h === 0.5) {
    const third = 1 / 3;
    board(f, [-third, -third / 2, third, 2 * third], '#c99f74');
    fill(ctx, '#b88d62', () => ctx.rect(-third / 2, -third / 2, third, third));
    ctx.strokeStyle = '#8c6744';
    ctx.lineWidth = 0.008;
    for (const r of [0.03, 0.062, 0.092, 0.125]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    ctx.strokeStyle = '#5e422b';
    ctx.lineWidth = 0.01;
    ctx.strokeRect(-third / 2, -third / 2, third, third);
    return;
  }
  // The left two boards, each in two lengths; half a turn makes the right two.
  board(f, [-0.375, -0.675, 0.25, 0.65], '#b98e63');
  board(f, [-0.375, 0.325, 0.25, 1.35], '#cda478');
  board(f, [-0.125, -0.3, 0.25, 1.4], '#c2976c', [-0.02, -0.35]);
  board(f, [-0.125, 0.7, 0.25, 0.6], '#d2aa7f');
}

/** Frost Isle: dark mountain stone, darker than the granite walls, with frost in its cracks and ice grown over its corners. */
function icy(f: Face): void {
  stone(f, '#3d4d6b', '#293650', '#5a6f94');
  cracks(f, f.h === 0.5 ? 1 : 3, '#a9cdec', '#26324a');
  gathered(f, ['#7fb0dc', '#b4d8f3', '#e6f5ff'], 0.31, true);
}

/** Windy Peaks: cracked stone in a cool, pale grey, its corners worn down to blue slate (greys turn brown in its warm light). */
function windworn(f: Face): void {
  stone(f, '#c9ced6', '#98a0ad', '#e8ecf1');
  cracks(f, f.h === 0.5 ? 1 : 3, '#7c8492', '#eef1f5');
  gathered(f, ['#2f4263', '#48618a', '#7390b8'], 0.25);
}

/** Starfall: a piece of the moon overhead, pale and dusty, with a few worn craters. Their rims are bright all round: no lit side. */
function moonrock(f: Face): void {
  const { ctx, h, rnd } = f;
  stone(f, '#d3d5e0', '#9095ad', '#f2f3f8');
  const pits = h === 0.5
    ? [[-0.25, -0.16, 0.115], [-0.06, -0.4, 0.035]]
    : [[-0.17, -0.56, 0.18], [0.3, -0.8, 0.06], [0.27, -0.2, 0.1], [-0.38, -0.12, 0.045], [0.1, -0.33, 0.025], [-0.36, -0.88, 0.03]];
  for (const [x, y, r] of pits) {
    // Worn out of round: three slow waves round the edge.
    const [a1, a2, a3] = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
    const edge = (k: number) => {
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * TAU;
        const out = r * k * (1 + 0.07 * Math.sin(2 * a + a1) + 0.05 * Math.sin(3 * a + a2) + 0.03 * Math.sin(7 * a + a3));
        if (i) ctx.lineTo(x + Math.cos(a) * out, y + Math.sin(a) * out);
        else ctx.moveTo(x + Math.cos(a) * out, y + Math.sin(a) * out);
      }
    };
    turned(f, () => {
      // Dust thrown out round it, the rim, then the bowl deepening in steps.
      const dust = ctx.createRadialGradient(x, y, r, x, y, r * 1.7);
      dust.addColorStop(0, '#f4f5fab0');
      dust.addColorStop(1, '#f4f5fa00');
      fill(ctx, dust, () => ctx.arc(x, y, r * 1.7, 0, TAU));
      for (const [k, color] of [[1.08, '#eceef5'], [1, '#b4b8cb'], [0.86, '#a4a8be'], [0.6, '#999db5']] as const) fill(ctx, color, () => edge(k));
    });
  }
}

/** The Tutorial: the studio's plain slate, a little worn at the corners. */
function plain(f: Face): void {
  stone(f, '#3b4560', '#2f3850', '#4d5978');
  gathered(f, ['#4a5675', '#5b688a', '#74819f'], 0.2);
}

/**
 * Toybox: yellow building bricks, one to a cube, clicked together, so a shape switch adds or takes one. The plastic goes a
 * little deeper where it curves over at each brick's edges, with fine scuffs from play; on the ends, the round of the peg.
 */
function bricks(f: Face): void {
  const { ctx, h, side, rnd } = f;
  ctx.fillStyle = '#f7c81c';
  ctx.fillRect(-0.5, -h, 1, h * 2);
  // Every brick alike, and each the same after half a turn.
  const scuffs = Array.from({ length: side ? 9 : 6 }, () => [rnd() * 0.8 - 0.4, rnd() * 0.8 - 0.4, rnd() * TAU, 0.05 + rnd() * 0.13]);
  for (let y = -h + 0.5; y < h; y++) {
    const brick: Face = { ...f, h: 0.5, ctx };
    ctx.save();
    ctx.translate(0, y);
    // Rounded over at all four edges.
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i / 4) * TAU);
      const edge = ctx.createLinearGradient(0, -0.5, 0, -0.3);
      edge.addColorStop(0, '#d9980a90');
      edge.addColorStop(0.25, '#e8ae1040');
      edge.addColorStop(1, '#e8ae1000');
      fill(ctx, edge, () => ctx.rect(-0.5, -0.5, 1, 0.2));
      ctx.restore();
    }
    if (!side) {
      for (const [r, color] of [[0.275, '#d99c0a'], [0.262, '#ffe27a'], [0.245, '#f9cd2a']] as const) fill(ctx, color, () => ctx.arc(0, 0, r, 0, TAU));
    }
    ctx.lineCap = 'round';
    for (const [x, sy, a, l] of scuffs) {
      const draw = () => {
        ctx.beginPath();
        ctx.moveTo(x, sy);
        ctx.lineTo(x + Math.cos(a) * l, sy + Math.sin(a) * l);
        ctx.strokeStyle = '#ffeea866';
        ctx.lineWidth = 0.006;
        ctx.stroke();
      };
      if (side) for (const turn of [0, Math.PI]) {
        ctx.save();
        ctx.rotate(turn);
        draw();
        ctx.restore();
      }
      else turned(brick, draw);
    }
    ctx.restore();
  }
  // The joins, where one brick meets the next.
  for (let y = -h + 1; y < h - 0.5; y++) fill(ctx, '#8a5c04', () => ctx.rect(-0.5, y - 0.011, 1, 0.022));
}

/**
 * Splatter Studio: sculptor's plaster, still rough from the chisel, its corners knocked off, with a few old dribbles dried on.
 * All greys and creams: wet paint goes over it in the block's coats, and has to look like the only color there.
 */
function plaster(f: Face): void {
  const { ctx, h, rnd } = f;
  stone(f, '#c0bcb4', '#a09b92', '#dcd8d0');
  // A toothed chisel leaves short combs of grooves, each stroke its own way.
  ctx.lineCap = 'round';
  for (let i = 0; i < 16 * h; i++) {
    const [x, y, a, l] = [rnd() * 0.84 - 0.42, (rnd() * 2 - 1) * (h - 0.1), 0.5 + rnd() * 0.9, 0.09 + rnd() * 0.08];
    const teeth = 4 + Math.floor(rnd() * 2);
    const bend = (rnd() - 0.5) * 0.05;
    turned(f, () => {
      ctx.translate(x, y);
      ctx.rotate(a);
      for (const [off, color] of [[0.006, '#e6e2dab0'], [0, '#8f8a81b0']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.007;
        for (let k = 0; k < teeth; k++) {
          const at = (k - (teeth - 1) / 2) * 0.021 + off;
          ctx.beginPath();
          ctx.moveTo(-l, at);
          ctx.quadraticCurveTo(0, at + bend, l * (0.8 + 0.2 * Math.cos(k * 2)), at);
          ctx.stroke();
        }
      }
    });
  }
  // Old spatters: a ragged spot with a few flecks flung out one way.
  for (const [x, y, r, away, color] of [[0.22, -h + 0.27, 0.032, 0.7, '#ece4cf'], [-0.29, h === 0.5 ? 0.12 : 0.2, 0.024, 2.6, '#bd9c62']] as [number, number, number, number, string][]) {
    const flecks = Array.from({ length: 7 }, () => [away + (rnd() - 0.5) * 1.5, r * (1.6 + rnd() * 3), r * (0.12 + rnd() * 0.22)]);
    const lumps = Array.from({ length: 5 }, (_, i) => [(i / 5) * TAU + rnd(), r * (0.45 + rnd() * 0.3), r * (0.45 + rnd() * 0.25)]);
    turned(f, () => {
      for (const [a, out, size] of [[0, 0, r * 0.85], ...lumps, ...flecks]) fill(ctx, color, () => ctx.arc(x + Math.cos(a) * out, y + Math.sin(a) * out, size, 0, TAU));
    });
  }
  gathered(f, ['#8b857a', '#a49e93', '#dcd7cd'], 0.22, true);
}

/**
 * The Hollow Deep: a stone fallen from the drowned city's temple. Pale old limestone, full of the little holes water leaves in
 * it, cracked, chipped at its corners, with dark lichen here and there. The brightest thing on the board, so it's never lost.
 */
function limestone(f: Face): void {
  const { ctx, h, side, rnd } = f;
  stone(f, '#d9cfb8', '#b1a58c', '#f1ead9');
  // Holes gather in beds, lying along them on the sides; every one with a lit lower lip.
  for (let i = 0; i < 46 * h; i++) {
    const bed = (Math.floor(rnd() * 5 * h * 2) + 0.5) / 5 - h + (rnd() - 0.5) * 0.07;
    const [x, y] = [rnd() * 0.9 - 0.45, side ? bed : rnd() * 0.9 - 0.45];
    if (Math.hypot(x, y) < 0.05) continue;
    const [r, long, lean] = [0.0035 + rnd() ** 3 * 0.01, side ? 1.6 + rnd() * 2.6 : 1 + rnd(), (rnd() - 0.5) * 0.5];
    turned(f, () => {
      fill(ctx, '#efe7d4', () => ctx.ellipse(x, y + r * 0.35, r * long, r, lean, 0, TAU));
      fill(ctx, '#a0937a', () => ctx.ellipse(x, y, r * long, r, lean, 0, TAU));
    });
  }
  cracks(f, h === 0.5 ? 1 : 3, '#85785f', '#f3ecdc');
  // Lichen: flat dark rounds, lobed at the rim and paler inside.
  // Only on the sides: turned four ways, on an end it looks like a die.
  for (const [x, y, r] of side ? [[0.27, -h * 0.52, 0.075], [0.36, -h * 0.52 + 0.12, 0.035]] : []) {
    const lobes = Array.from({ length: 11 }, (_, i) => [((i + rnd() * 0.5) / 11) * TAU, r * (0.7 + rnd() * 0.25), r * (0.2 + rnd() * 0.14)]);
    turned(f, () => {
      for (const [k, color] of [[1, '#6d7566'], [0.72, '#8b9281'], [0.36, '#a9ab95']] as const) {
        fill(ctx, color, () => ctx.arc(x, y, r * 0.78 * k, 0, TAU));
        for (const [a, out, size] of lobes) fill(ctx, color, () => ctx.arc(x + Math.cos(a) * out * k, y + Math.sin(a) * out * k, size * k, 0, TAU));
      }
    });
  }
  gathered(f, ['#94886f', '#b8ac94', '#e6ddc9'], 0.2, true);
}

/**
 * Coral Cay: a baulk of driftwood, bleached pale by salt and sun. Its grain stands up in long weathered ridges, split along
 * them, with a knot or two; its corners are worn round, and a few barnacles hold on. Warm, so grey stays the stones' color.
 */
function driftwood(f: Face): void {
  const { ctx, h, side, rnd } = f;
  ctx.fillStyle = '#efe4cf';
  ctx.fillRect(-0.5, -h, 1, h * 2);
  ctx.lineCap = 'round';
  if (!side) {
    // The cut end: rings, a little square as the baulk is, and splits running out from the heart.
    for (let i = 0; i < 17; i++) {
      const r = 0.03 + i * 0.034 + rnd() * 0.012;
      ctx.strokeStyle = i % 3 ? '#cdb892c0' : '#a3865ad0';
      ctx.lineWidth = 0.005 + rnd() * 0.009;
      ctx.beginPath();
      for (let k = 0; k <= 96; k++) {
        const a = (k / 96) * TAU;
        const out = r * (1 + 0.035 * Math.cos(a * 4) + 0.02 * Math.cos(a * 8 + i));
        ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * out, Math.sin(a) * out);
      }
      ctx.stroke();
    }
    for (const [a, from, to, w] of [[0.5, 0.05, 0.43, 0.02], [1.2, 0.16, 0.36, 0.011]]) {
      turned(f, () => {
        ctx.rotate(a);
        fill(ctx, '#6d5a43', () => shape(ctx, [[from, 0], [(from + to) / 2, -w / 2], [to, -0.004], [(from + to) / 2 + 0.03, w / 2]]));
      });
    }
  } else {
    // The grain bends round its knots; half the lines drawn, half a turn makes the rest.
    const knots: [number, number, number][] = h > 0.6 ? [[-0.2, -h * 0.42, 0.055]] : [];
    const bend = (x: number, y: number) => {
      let out = x + 0.012 * Math.sin(y * 3.1 + x * 9);
      for (const [kx, ky, r] of knots) {
        const [dx, dy] = [x - kx, (y - ky) / 2.4];
        out += (dx < 0 ? -1 : 1) * r * 1.25 * Math.exp(-(dx * dx + dy * dy) / (r * r * 2.6));
      }
      return out;
    };
    const ridge = (x: number, y0: number, y1: number, w: number, color: string) =>
      turned(f, () => {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let k = 0; k <= 40; k++) {
          const y = y0 + ((y1 - y0) * k) / 40;
          ctx[k ? 'lineTo' : 'moveTo'](bend(x, y), y);
        }
        ctx.stroke();
      });
    // Broad bands of tone first, then the ridges, each dark with a lit lip.
    for (let i = 0; i < 9; i++) ridge(-0.5 + rnd() * 0.5, -h, h, 0.03 + rnd() * 0.05, i % 2 ? '#d8c6a448' : '#fbf5e870');
    for (let i = 0; i < 15; i++) {
      const x = -0.49 + (i / 15) * 0.5 + rnd() * 0.02;
      const whole = i % 3 === 0;
      const y0 = whole ? -h : -h + rnd() * h * 1.4;
      const y1 = whole ? h : Math.min(h, y0 + (0.35 + rnd() * 0.7) * h);
      const w = 0.004 + rnd() * 0.007;
      ridge(x + w, y0, y1, w, '#fffaf0a0');
      ridge(x, y0, y1, w, i % 4 ? '#c0aa86b0' : '#94794f98');
    }
    // Splits where it dried: dark, thin at both ends.
    for (const [x, y, l, w] of [[-0.36, h * 0.3, h * 0.5, 0.02], [-0.08, -h * 0.25, h * 0.42, 0.014]] as const) {
      const at = (k: number, s: number) => [bend(x, y + (k - 0.5) * l) + (s * w * Math.sin(k * Math.PI)) / 2, y + (k - 0.5) * l];
      turned(f, () => {
        fill(ctx, '#f5eddc', () => shape(ctx, [...[0, 0.25, 0.5, 0.75, 1].map((k) => at(k, 1)), ...[1, 0.75, 0.5, 0.25, 0].map((k) => at(k, -1))].map(([px, py]) => [px + 0.007, py])));
        fill(ctx, '#6b5236', () => shape(ctx, [...[0, 0.25, 0.5, 0.75, 1].map((k) => at(k, 1)), ...[1, 0.75, 0.5, 0.25, 0].map((k) => at(k, -1))]));
      });
    }
    for (const [x, y, r] of knots)
      turned(f, () => {
        for (const [k, color] of [[1, '#8d7657'], [0.74, '#b59d7b'], [0.5, '#846c4e'], [0.24, '#594631']] as const) fill(ctx, color, () => ctx.ellipse(x, y, r * 0.72 * k, r * 1.25 * k, 0, 0, TAU));
      });
    // Barnacles: a small colony by one edge, each a pale cone with a dark mouth.
    const colony = Array.from({ length: 11 }, (_, i) => [0.36 + Math.cos(i * 2.4) * 0.028 * Math.sqrt(i) , -h * 0.62 + Math.sin(i * 2.4) * 0.045 * Math.sqrt(i), 0.013 + rnd() * 0.014]);
    turned(f, () => {
      for (const [x, y, r] of colony) {
        fill(ctx, '#8f8068', () => ctx.arc(x, y, r * 1.18, 0, TAU));
        fill(ctx, '#f6f1e6', () => ctx.arc(x, y, r, 0, TAU));
        fill(ctx, '#cfc4b0', () => ctx.arc(x, y, r * 0.62, 0, TAU));
        fill(ctx, '#54483a', () => ctx.ellipse(x, y, r * 0.24, r * 0.4, x * 40, 0, TAU));
      }
    });
  }
  gathered(f, ['#b79f78', '#d2bd98', '#f7efdd'], 0.17);
}

/**
 * Cinderfall: Frost Isle's block with fire for ice (the user, 2026-12-27). Dark stone, molten at its corners, where it glows
 * from red to yellow, and a few simple cracks with lava showing in them.
 */
function molten(f: Face): void {
  const { ctx, h, rnd } = f;
  stone(f, '#5c5962', '#403d46', '#7d7984');
  // Each crack runs in from an edge, thinning out: scorched stone, then red, orange and a thread of yellow.
  for (const [from, lean] of h === 0.5 ? [[0.02, 0.5]] : [[-h * 0.42, 0.7], [h * 0.12, -0.5]]) {
    let [x, y] = [-0.5, from];
    const line = [[x, y]];
    for (let k = 0; k < 5; k++) line.push([(x += 0.055 + rnd() * 0.03), (y += lean * 0.05 + (k % 2 ? 1 : -1) * (0.025 + rnd() * 0.03))]);
    const [bx, by] = line[2];
    const branch = [line[2], [bx + 0.05, by + Math.sign(lean) * 0.075], [bx + 0.075, by + Math.sign(lean) * 0.15]];
    turned(f, () => {
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const [wide, color] of [[0.062, '#231c1b'], [0.042, '#d8380e'], [0.026, '#ff8420'], [0.011, '#ffd257']] as const)
        for (const [path, size] of [[line, 1], [branch, 0.7]] as const)
          for (let k = 1; k < path.length; k++) {
            ctx.strokeStyle = color;
            ctx.lineWidth = wide * size * (1 - ((k - 1) / path.length) * 0.75);
            ctx.beginPath();
            ctx.moveTo(path[k - 1][0], path[k - 1][1]);
            ctx.lineTo(path[k][0], path[k][1]);
            ctx.stroke();
          }
    });
  }
  // Melted back from each corner, hotter toward its tip: rounds reaching along both edges, the same across the diagonal.
  corners(f, () => {
    const reach = (a: number) => 0.185 * (0.74 + 0.26 * Math.cos(2 * a) ** 2) * (1 + 0.1 * Math.cos(8 * a) + 0.05 * Math.cos(16 * a + 1.2 * Math.cos(4 * a)));
    const melt = (k: number) => () => {
      ctx.moveTo(0, 0);
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * (Math.PI / 2);
        ctx.lineTo(Math.cos(a) * reach(a) * k, Math.sin(a) * reach(a) * k);
      }
    };
    fill(ctx, '#231c1b', melt(1.14));
    const heat = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.2);
    for (const [at, color] of [[0, '#ffdf78'], [0.3, '#ffb63c'], [0.62, '#ff7a1a'], [0.88, '#d8380e'], [1, '#b0260a']] as const) heat.addColorStop(at, color);
    fill(ctx, heat, melt(1));
  });
}

/** Lava in a block's dress gives its own light, or its shaded sides would look cold: how strongly, 0 in every other world. */
export const blockGlow = { value: 0 };
/** Light up whatever is hot-colored in a block material's picture. */
export function selfLit(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = blockGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uGlow;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.25, 0.7, diffuseColor.r - diffuseColor.b) * uGlow;');
  };
}

const LOOKS: Record<BlockLook, (f: Face) => void> = { planks, icy, windworn, moonrock, plain, bricks, plaster, limestone, driftwood, molten };
const maps = new Map<BlockLook, THREE.CanvasTexture>();

/** Where a look's faces lie in its picture, in tiles from the top: an end, then its sides by the cubes in them. */
function sheet(look: BlockLook): { sides: { cubes: number; top: number }[]; height: number } {
  let height = 1;
  const sides = (GROWS.includes(look) ? [1, 2, 3] : [2]).map((cubes) => {
    const top = height;
    height += cubes;
    return { cubes, top };
  });
  return { sides, height };
}

/** A look's faces in one picture, in full color: an end on top, its sides below (see `blockGeometry`). */
export function blockMap(look: BlockLook): THREE.CanvasTexture {
  const cached = maps.get(look);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = U;
  const { sides, height } = sheet(look);
  canvas.height = U * height;
  const ctx = canvas.getContext('2d')!;
  for (const { top, h, side } of [{ top: 0, h: 0.5, side: false }, ...sides.map(({ cubes, top }) => ({ top, h: cubes / 2, side: true }))]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top * U, U, h * 2 * U);
    ctx.clip();
    ctx.translate(U / 2, (top + h) * U);
    ctx.scale(U, U);
    LOOKS[look]({ ctx, h, side, rnd: seeded(29) });
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  maps.set(look, map);
  return map;
}

const geometries = new Map<string, THREE.BoxGeometry>();

/**
 * The block standing, its ends and sides each taking their own part of `blockMap`'s picture, so nothing is stretched. The
 * box is always the normal block's, which world.ts scales to its length: `cubes` only picks the side drawn for that length.
 */
export function blockGeometry(look: BlockLook, cubes: number): THREE.BoxGeometry {
  const { sides, height } = sheet(look);
  const side = sides.find((s) => s.cubes === cubes) ?? sides.find((s) => s.cubes === 2)!;
  const key = `${height} ${side.cubes}`;
  const cached = geometries.get(key);
  if (cached) return cached;
  const geom = new THREE.BoxGeometry(0.98, 1.96, 0.98);
  const { uv, normal } = geom.attributes;
  for (let i = 0; i < uv.count; i++) {
    const end = Math.abs(normal.getY(i)) > 0.5;
    const [top, tall] = end ? [0, 1] : [side.top, side.cubes];
    // Half a pixel in, so an end never picks up a line of the side.
    uv.setY(i, (height - top - tall + (0.5 + uv.getY(i) * (tall * U - 1)) / U) / height);
  }
  geometries.set(key, geom);
  return geom;
}
