import * as THREE from 'three';
import { Footing, M, MESS, WALL, WEST, NORTH, SOUTH, EAST, EASELS, DRIP, fromWall } from './atelier';
import { seeded } from './scenery';

/**
 * What is painted flat in Splatter Studio's atelier (atelier.ts): the four walls with their arched windows, the mural and
 * the paint run down the plaster; the floorboards with the evening sun lying across them; and the pictures on the easels.
 * Painted into textures rather than built, so the whole room is a few cheap surfaces (it once ran at 40 fps in layers).
 */

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function paper(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Windows: their middles along a wall, half width, sill and the top of the arch, in meters. Three on the sunny wall. */
export const WINDOW = { half: 0.72, sill: 0.28, top: 2.72 };
export const WINDOWS: number[][] = [];
WINDOWS[NORTH] = [-2.5, 2.4];
WINDOWS[WEST] = [-3.2, 3.1];
WINDOWS[SOUTH] = [];
WINDOWS[EAST] = [-3.05, 0, 3.05];

/** Where the sun through an east window lands: `along` the wall and `up` from the floor, in meters, to the floor in world units. */
export const SUN = { fall: 0.4, drift: 0.22 };
export function sunlit(along: number, up: number): [x: number, z: number] {
  const out = (up * M) / SUN.fall;
  return [WALL - out, along * M - out * SUN.drift];
}

/**
 * Paint thrown at a surface: a ragged blob with fingers flung out of it, beads beyond them and a fine spray. `run` lets it
 * trickle down, on a wall.
 */
export function splat(ctx: Ctx, x: number, y: number, r: number, color: string, rnd: () => number, run = 0): void {
  ctx.fillStyle = color;
  const fingers = 9 + Math.floor(rnd() * 6);
  const rim: [number, number][] = [];
  for (let i = 0; i < fingers; i++) {
    const a = ((i + rnd() * 0.5) / fingers) * TAU;
    const reach = r * (rnd() < 0.35 ? 1.25 + rnd() * 0.65 : 0.85 + rnd() * 0.3);
    rim.push([a, reach]);
  }
  ctx.beginPath();
  for (let i = 0; i <= fingers; i++) {
    const [a, reach] = rim[i % fingers];
    const [b, next] = rim[(i + 1) % fingers];
    const mid = (a + b + (b < a ? TAU : 0)) / 2;
    const dip = r * 0.72;
    const wide = 0.09;
    if (!i) ctx.moveTo(x + Math.cos(a - wide) * reach, y + Math.sin(a - wide) * reach);
    ctx.quadraticCurveTo(x + Math.cos(a) * reach * 1.12, y + Math.sin(a) * reach * 1.12, x + Math.cos(a + wide) * reach, y + Math.sin(a + wide) * reach);
    ctx.quadraticCurveTo(x + Math.cos(mid) * dip, y + Math.sin(mid) * dip, x + Math.cos(b - wide) * next, y + Math.sin(b - wide) * next);
  }
  ctx.fill();
  const drop = (a: number, out: number, size: number) => {
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * out, y + Math.sin(a) * out, size * 1.5, size, a, 0, TAU);
    ctx.fill();
  };
  for (const [a, reach] of rim) if (reach > r * 1.2) drop(a, reach * (1.2 + rnd() * 0.3), r * (0.06 + rnd() * 0.07));
  for (let i = 0; i < 16; i++) drop(rnd() * TAU, r * (1.15 + rnd() * rnd() * 2), r * (0.015 + rnd() * 0.04));
  if (!run) return;
  const runs = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < runs; i++) {
    const [dx, w] = [x + (rnd() - 0.5) * r * 1.4, r * (0.09 + rnd() * 0.09)];
    const end = y + r * 0.5 + run * (0.35 + rnd() * 0.65);
    ctx.beginPath();
    ctx.moveTo(dx - w, y);
    ctx.quadraticCurveTo(dx - w * 0.4, (y + end) / 2, dx - w * 0.5, end);
    ctx.arc(dx, end, w * 0.8, Math.PI, 0, true);
    ctx.quadraticCurveTo(dx + w * 0.4, (y + end) / 2, dx + w, y);
    ctx.fill();
  }
}

/** Paint flicked off a brush: a looping trail that swells and thins, with beads fallen beside it. */
function flick(ctx: Ctx, x: number, y: number, size: number, color: string, rnd: () => number): void {
  ctx.fillStyle = color;
  let [a, turn] = [rnd() * TAU, (rnd() - 0.5) * 0.12];
  for (let i = 0; i < 70; i++) {
    const w = size * (0.045 + 0.035 * Math.sin(i * 0.23) + (i % 17 ? 0 : 0.05));
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, w), 0, TAU);
    ctx.fill();
    if (rnd() < 0.08) {
      ctx.beginPath();
      ctx.arc(x + (rnd() - 0.5) * size * 0.5, y + (rnd() - 0.5) * size * 0.5, size * 0.03, 0, TAU);
      ctx.fill();
    }
    a += turn;
    if (rnd() < 0.05) turn = (rnd() - 0.5) * 0.16;
    x += Math.cos(a) * size * 0.05;
    y += Math.sin(a) * size * 0.05;
  }
}

/** The walls' picture covers this much of them, up from the floor; plain plaster carries on above it. */
export const PAINTED = 78;
const WALL_PX = 2048;
const PER = WALL_PX / (WALL * 2);
const ROW = Math.round(PAINTED * PER);

/** A window: evening sky behind it, deep plaster round it, thin bars, a stone sill. */
function window_(ctx: Ctx, wall: number, at: number, seed: number): void {
  const m = M * PER;
  const { half, sill, top } = WINDOW;
  const [cx, w, y0, y1] = [WALL_PX / 2 + at * m, half * m, ROW - sill * m, ROW - top * m];
  const sunny = wall === EAST;
  const arch = (grow: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - w - grow, y0 + grow * 0.3);
    ctx.lineTo(cx - w - grow, y1 + w);
    ctx.arc(cx, y1 + w, w + grow, Math.PI, 0);
    ctx.lineTo(cx + w + grow, y0 + grow * 0.3);
    ctx.closePath();
  };
  // Light spilling over the plaster round it.
  const glow = ctx.createRadialGradient(cx, (y0 + y1) / 2, w * 0.7, cx, (y0 + y1) / 2, w * (sunny ? 3.4 : 2.7));
  glow.addColorStop(0, sunny ? 'rgba(255, 214, 140, 0.75)' : 'rgba(255, 226, 184, 0.42)');
  glow.addColorStop(1, 'rgba(255, 220, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - w * 4, y1 - w * 2, w * 8, ROW);
  arch(15);
  ctx.fillStyle = '#e2caa6';
  ctx.fill();
  arch(9);
  ctx.fillStyle = '#a8845f';
  ctx.fill();
  ctx.save();
  arch(0);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y1, 0, y0);
  for (const [k, color] of sunny ? [[0, '#f0b25e'], [0.45, '#ffd584'], [0.8, '#fff0bf'], [1, '#ffd98f']] as const : [[0, '#8fa3c2'], [0.4, '#d3b3ac'], [0.75, '#f5c78f'], [1, '#f7d9a4']] as const) sky.addColorStop(k, color);
  ctx.fillStyle = sky;
  ctx.fillRect(cx - w, y1, w * 2, y0 - y1);
  const rnd = seeded(seed);
  // Long flat clouds, then hills and poplars below.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = sunny ? 'rgba(255, 246, 214, 0.5)' : 'rgba(255, 226, 200, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + (rnd() * 2 - 1) * w, y1 + (0.15 + rnd() * 0.5) * (y0 - y1), w * (0.3 + rnd() * 0.5), 3 + rnd() * 7, 0, 0, TAU);
    ctx.fill();
  }
  if (sunny) {
    const [sx, sy] = [cx + w * (at < 0 ? 0.5 : at > 0 ? -0.5 : 0), y1 + (y0 - y1) * 0.6];
    const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 1.1);
    sun.addColorStop(0, '#fffdf0');
    sun.addColorStop(0.2, '#fff6d2');
    sun.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(cx - w, y1, w * 2, y0 - y1);
  }
  for (const [k, color] of sunny ? [[0.2, '#dba45c'], [0.12, '#b77c42']] as const : [[0.24, '#b58f8a'], [0.13, '#7f7560']] as const) {
    const lean = rnd() * 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w, y0);
    for (let i = 0; i <= 20; i++) ctx.lineTo(cx - w + (i / 20) * w * 2, y0 - (y0 - y1) * (k + 0.035 * Math.sin(i * 0.4 + lean)));
    ctx.lineTo(cx + w, y0);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + (rnd() * 2 - 1) * w, y0 - (y0 - y1) * k, 5, 16 + rnd() * 16, 0, 0, TAU);
      ctx.fill();
    }
  }
  // Bars: a stout one up the middle and where the arch springs, thin ones between, and rays in the arch.
  ctx.strokeStyle = sunny ? '#7a5636' : '#5f4632';
  const line = (x0: number, ya: number, x1: number, yb: number, thick: number) => {
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x0, ya);
    ctx.lineTo(x1, yb);
    ctx.stroke();
  };
  const spring = y1 + w;
  line(cx - w, spring, cx + w, spring, 8);
  line(cx, spring, cx, y0, 8);
  for (const side of [-0.5, 0.5]) line(cx + side * w, spring, cx + side * w, y0, 4);
  for (let i = 1; i < 4; i++) line(cx - w, spring + ((y0 - spring) * i) / 4, cx + w, spring + ((y0 - spring) * i) / 4, 4);
  for (const a of [0.25, 0.5, 0.75]) line(cx + Math.cos(a * Math.PI) * w * 0.38, spring - Math.sin(a * Math.PI) * w * 0.38, cx + Math.cos(a * Math.PI) * w, spring - Math.sin(a * Math.PI) * w, 4);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, spring, w * 0.38, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = 12;
  arch(0);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ead6b4';
  ctx.fillRect(cx - w - 24, y0 - 2, w * 2 + 48, 13);
  ctx.fillStyle = '#92704f';
  ctx.fillRect(cx - w - 20, y0 + 11, w * 2 + 40, 7);
}

/** The mural's place on the south wall, in meters along it and up from the floor. */
const MURAL = { x0: -3.3, x1: 3.3, y0: 0.35, y1: 2.95 };

/** The mural: islands afloat over a sea of cloud at sunrise. Painted on the left, blocked in in the middle, only charcoal on the right. */
function mural(ctx: Ctx): void {
  const m = M * PER;
  const [x0, x1, y0, y1] = [WALL_PX / 2 + MURAL.x0 * m, WALL_PX / 2 + MURAL.x1 * m, ROW - MURAL.y1 * m, ROW - MURAL.y0 * m];
  const [w, h] = [x1 - x0, y1 - y0];
  const rnd = seeded(61);
  ctx.save();
  ctx.fillStyle = '#e6d8bd';
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 6);
  ctx.fill();
  ctx.clip();
  // The painter's grid.
  ctx.strokeStyle = 'rgba(110, 92, 74, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 14; i++) ctx.strokeRect(x0 + (i * w) / 14, y0 - 5, 0, h + 10);
  for (let i = 1; i < 6; i++) ctx.strokeRect(x0 - 5, y0 + (i * h) / 6, w + 10, 0);

  const islands = [[0.13, 0.52, 0.1], [0.33, 0.34, 0.075], [0.55, 0.5, 0.11], [0.77, 0.36, 0.08], [0.91, 0.62, 0.075]].map(([x, y, r]) => [x0 + x * w, y0 + y * h, r * w]);
  const rock = ([x, y, r]: number[]) => {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x - r * 0.62, y + r * 0.36);
    ctx.lineTo(x - r * 0.42, y + r * 0.42);
    ctx.lineTo(x - r * 0.08, y + r * 0.92);
    ctx.lineTo(x + r * 0.2, y + r * 0.6);
    ctx.lineTo(x + r * 0.56, y + r * 0.4);
    ctx.lineTo(x + r, y);
    ctx.closePath();
  };
  const top = ([x, y, r]: number[]) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.03, r * 0.2, 0, 0, TAU);
  };
  const trees = ([x, y, r]: number[], draw: (tx: number, ty: number, s: number) => void) => [[-0.5, 0.42], [-0.12, 0.62], [0.42, 0.36]].forEach(([dx, s]) => draw(x + dx * r, y - r * 0.04, r * s));

  // Everything in charcoal first; the paint goes over it.
  ctx.strokeStyle = 'rgba(70, 58, 50, 0.75)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  for (const at of islands) {
    rock(at);
    ctx.stroke();
    top(at);
    ctx.stroke();
    trees(at, (tx, ty, s) => {
      ctx.beginPath();
      ctx.arc(tx, ty - s * 0.95, s * 0.42, 0, TAU);
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx, ty - s * 0.55);
      ctx.stroke();
    });
  }

  // The painted part, ending in long brush strokes to the right.
  const edge = x0 + w * 0.62;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 0; i <= 26; i++) {
    const y = y0 + (i / 26) * h;
    ctx.lineTo(edge + (i % 2 ? 0 : 45) + rnd() * 60 - (i / 26) * 110, y);
    ctx.lineTo(edge - 25 + rnd() * 30 - (i / 26) * 110, y + h / 52);
  }
  ctx.lineTo(x0, y1);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [k, color] of [[0, '#4a6a8f'], [0.35, '#7f9cae'], [0.62, '#dba883'], [0.8, '#e6c391'], [1, '#d9b59a']] as const) sky.addColorStop(k, color);
  ctx.fillStyle = sky;
  ctx.fillRect(x0, y0, w, h);
  // Broad visible strokes across the sky.
  for (let i = 0; i < 150; i++) {
    ctx.strokeStyle = ['rgba(255,240,214,0.13)', 'rgba(60,84,120,0.13)', 'rgba(224,150,108,0.13)'][i % 3];
    ctx.lineWidth = 6 + rnd() * 10;
    ctx.lineCap = 'round';
    const [x, y, l] = [x0 + rnd() * w, y0 + rnd() * h, 40 + rnd() * 120];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + l / 2, y - 8, x + l, y + rnd() * 8);
    ctx.stroke();
  }
  const [sx, sy] = [x0 + w * 0.42, y0 + h * 0.66];
  for (const [r, color] of [[0.095, 'rgba(255, 226, 160, 0.35)'], [0.07, 'rgba(255, 232, 176, 0.6)'], [0.05, '#f6dc9c']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, w * r, 0, TAU);
    ctx.fill();
  }
  for (let row = 0; row < 3; row++) {
    ctx.fillStyle = ['#e9cdb2', '#dcb7a4', '#c49c98'][row];
    for (let i = 0; i < 17; i++) {
      ctx.beginPath();
      ctx.arc(x0 + (i / 16) * w + rnd() * 20, y1 - h * (0.16 - row * 0.065) + rnd() * 12, 32 + rnd() * 26, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(x0, y1 - h * (0.13 - row * 0.065), w, h);
  }
  for (const at of islands) {
    const [x, y, r] = at;
    rock(at);
    ctx.fillStyle = '#7d5a4b';
    ctx.fill();
    ctx.save();
    rock(at);
    ctx.clip();
    ctx.fillStyle = '#a5785c';
    ctx.beginPath();
    ctx.moveTo(x + r * 0.05, y);
    ctx.lineTo(x - r * 0.05, y + r);
    ctx.lineTo(x + r, y + r * 0.5);
    ctx.lineTo(x + r, y);
    ctx.fill();
    ctx.restore();
    top(at);
    ctx.fillStyle = '#7f9a5c';
    ctx.fill();
    trees(at, (tx, ty, s) => {
      ctx.fillStyle = '#6a4a38';
      ctx.fillRect(tx - s * 0.05, ty - s * 0.6, s * 0.1, s * 0.6);
      for (const [dx, dy, k, color] of [[0, 0, 0.44, '#4f7350'], [0.12, -0.1, 0.28, '#86a263']] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(tx + dx * s, ty - s * 0.95 + dy * s, s * k, 0, TAU);
        ctx.fill();
      }
    });
  }
  ctx.restore();
  // Flat first coats beyond it, where the painter has been trying colors.
  ctx.globalAlpha = 0.6;
  for (const [i, color] of [[3, '#7f9a5c'], [4, '#a5785c']] as const) {
    const at = islands[i];
    if (i === 3) top(at);
    else rock(at);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Paint running down the wall under the finished part.
  for (let i = 0; i < 26; i++) {
    const [x, l, r] = [x0 + rnd() * w * 0.62, 10 + rnd() * 48, 2 + rnd() * 2.5];
    ctx.fillStyle = ['#c49c98', '#dcb7a4', '#a5785c', '#7f9cae'][i % 4];
    ctx.fillRect(x - r, y1 - 6, r * 2, l);
    ctx.beginPath();
    ctx.arc(x, y1 - 6 + l, r * 1.35, 0, TAU);
    ctx.fill();
  }
}

/** The four walls, one above another in a sheet, north first; `wallUv` finds a wall's row. */
export function wallSheet(): THREE.CanvasTexture {
  const [c, ctx] = paper(WALL_PX, ROW * 4);
  const m = M * PER;
  for (let wall = 0; wall < 4; wall++) {
    const rnd = seeded(5 + wall);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, wall * ROW, WALL_PX, ROW);
    ctx.clip();
    ctx.translate(0, wall * ROW);
    ctx.fillStyle = '#b89873';
    ctx.fillRect(0, 0, WALL_PX, ROW);
    // Troweled on in wide soft sweeps, patched here and there. Left plain along the top, where the bare wall carries on.
    for (let i = 0; i < 260; i++) {
      const [x, y, r] = [rnd() * WALL_PX, 90 + rnd() * ROW, 25 + rnd() * 75];
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(236, 211, 172, 0.07)' : 'rgba(128, 94, 64, 0.06)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.55, (rnd() - 0.5) * 1.2, 0, TAU);
      ctx.fill();
    }
    // Darker into the corners and down at the floor.
    for (const [from, to] of [[0, 330], [WALL_PX, WALL_PX - 330]]) {
      const shade = ctx.createLinearGradient(from, 0, to, 0);
      shade.addColorStop(0, 'rgba(84, 54, 36, 0.42)');
      shade.addColorStop(1, 'rgba(84, 54, 36, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, WALL_PX, ROW);
    }
    WINDOWS[wall].forEach((at, i) => window_(ctx, wall, at, wall * 7 + i + 2));
    if (wall === SOUTH) mural(ctx);
    // Thrown paint: thick by the mural and the worktable, a stray or two elsewhere.
    const spots: number[][] = [];
    spots[NORTH] = [3.95, 2.1, 0.15, 5, 4.35, 1.6, 0.09, 2];
    spots[WEST] = [-1.85, 1.6, 0.24, 1, -2.0, 2.3, 0.13, 2, 1.8, 1.9, 0.26, 0, 2.05, 1.15, 0.12, 4, -1.75, 0.9, 0.12, 3, 4.4, 1.6, 0.17, 5, -4.5, 1.8, 0.2, 4];
    spots[SOUTH] = [-3.95, 2.0, 0.27, 4, -4.5, 1.5, 0.17, 1, -3.7, 1.25, 0.14, 2, 3.85, 2.1, 0.24, 3, 4.45, 1.5, 0.2, 5, 3.75, 1.3, 0.12, 0, 4.6, 2.4, 0.13, 2];
    spots[EAST] = [-4.55, 1.5, 0.16, 6, 4.5, 1.7, 0.2, 1, 4.75, 1.0, 0.11, 7];
    for (let i = 0; i < spots[wall].length; i += 4) {
      const [x, y, r, k] = spots[wall].slice(i, i + 4);
      splat(ctx, WALL_PX / 2 + x * m, ROW - y * m, r * m, hex(MESS[k]), rnd, r * m * 4);
    }
    // A painted skirting board, scuffed.
    const skirt = 0.17 * m;
    ctx.fillStyle = '#7a563a';
    ctx.fillRect(0, ROW - skirt, WALL_PX, skirt);
    ctx.fillStyle = '#a67d57';
    ctx.fillRect(0, ROW - skirt, WALL_PX, 5);
    ctx.restore();
  }
  return texture(c);
}

/** Up the sheet for a height above the floor, in world units, on a wall. */
export const wallUv = (wall: number, up: number): number => 1 - (wall * ROW + ROW - 0.5 - Math.min(1, up / PAINTED) * (ROW - 3)) / (ROW * 4);

/** The floor: worn boards of all lengths, paint where people paint, everything's shadow, and the sun through the east windows. */
export function floorSheet(footings: Footing[]): THREE.CanvasTexture {
  const px = 2048;
  const [c, ctx] = paper(px, px);
  const per = px / (WALL * 2);
  const at = (v: number) => (v + WALL) * per;
  const rnd = seeded(11);
  ctx.fillStyle = '#5e4029';
  ctx.fillRect(0, 0, px, px);
  const rows = 46;
  const deep = px / rows;
  for (let i = 0; i < rows; i++) {
    let x = -rnd() * 500;
    while (x < px) {
      const [l, tone] = [260 + rnd() * 380, rnd()];
      ctx.fillStyle = `rgb(${128 + tone * 24}, ${88 + tone * 19}, ${56 + tone * 14})`;
      ctx.fillRect(x + 1.5, i * deep + 1.5, l - 3, deep - 3);
      ctx.strokeStyle = 'rgba(84, 54, 32, 0.28)';
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) {
        const y = i * deep + 6 + rnd() * (deep - 12);
        ctx.beginPath();
        ctx.moveTo(x + 6 + rnd() * l * 0.3, y);
        ctx.quadraticCurveTo(x + l / 2, y + (rnd() - 0.5) * 12, x + l - 6 - rnd() * l * 0.3, y);
        ctx.stroke();
      }
      x += l;
    }
  }
  // Old paint, worn thin, then fresher: round the easels, along the mural and the worktable. The middle, under the board, stays calm.
  const paint = (x: number, z: number, r: number, k: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    splat(ctx, at(x), at(z), r * per, hex(MESS[k]), rnd);
  };
  const messy = [...EASELS.map(([x, z]) => [x * 0.9, z * 0.9, 13]), ...[-2.6, -1, 0.6, 2.4].map((x) => { const p = fromWall(SOUTH, x, 0, 1.4); return [p.x, p.z, 17]; }), ...[-1.3, 1.1].map((x) => { const p = fromWall(WEST, x, 0, 2.5); return [p.x, p.z, 16]; })];
  messy.forEach(([x, z, spread], i) => {
    for (let k = 0; k < 6; k++) {
      const [a, out] = [rnd() * TAU, spread * Math.sqrt(rnd())];
      paint(x + Math.cos(a) * out, z + Math.sin(a) * out, 0.9 + rnd() * rnd() * 3.6, (i * 3 + k) % MESS.length, k < 2 ? 0.4 : 0.85);
    }
    ctx.globalAlpha = 0.8;
    flick(ctx, at(x + (rnd() - 0.5) * spread), at(z + (rnd() - 0.5) * spread), 70, hex(MESS[(i * 5 + 2) % MESS.length]), rnd);
  });
  for (let i = 0; i < 16; i++) paint((rnd() * 2 - 1) * 90, (rnd() * 2 - 1) * 90, 0.5 + rnd() * 1.4, Math.floor(rnd() * MESS.length), 0.6);
  const drip = fromWall(DRIP.wall, DRIP.x, 0, DRIP.z);
  paint(drip.x, drip.z, 3.6, 4, 1);
  ctx.globalAlpha = 1;
  // The sun: the windows' panes laid out long across the boards, fading as they go.
  const shine = ctx.createLinearGradient(px, 0, at(-40), 0);
  shine.addColorStop(0, 'rgba(255, 200, 112, 0.62)');
  shine.addColorStop(0.55, 'rgba(255, 184, 96, 0.44)');
  shine.addColorStop(1, 'rgba(255, 168, 86, 0.12)');
  const { half, sill, top } = WINDOW;
  const spring = top - half;
  for (const along of WINDOWS[EAST]) {
    const [wide, high, gap] = [half / 2, (spring - sill) / 4, 0.02];
    const lay = (points: number[][], grow: number) => {
      const mid = points.reduce(([a, b], [x, y]) => [a + x / points.length, b + y / points.length], [0, 0]);
      ctx.beginPath();
      points.forEach(([x, y], i) => {
        const [fx, fz] = sunlit(along + x + Math.sign(x - mid[0]) * grow, y + Math.sign(y - mid[1]) * grow);
        if (i) ctx.lineTo(at(fx), at(fz));
        else ctx.moveTo(at(fx), at(fz));
      });
      ctx.closePath();
      ctx.fill();
    };
    const arch = (from: number, to: number, lift: number) => Array.from({ length: 9 }, (_, i) => {
      const a = from + ((to - from) * i) / 8;
      return [Math.cos(a) * half, spring + lift + Math.sin(a) * half];
    });
    // A soft wash over the whole window's shape, then each pane.
    ctx.fillStyle = 'rgba(255, 176, 92, 0.13)';
    lay([[-half, sill], [half, sill], ...arch(0, Math.PI, 0)], 0.06);
    ctx.fillStyle = shine;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
      const [x, y] = [-half + i * wide, sill + k * high];
      lay([[x + gap, y + gap], [x + wide - gap, y + gap], [x + wide - gap, y + high - gap], [x + gap, y + high - gap]], 0);
    }
    for (let k = 0; k < 4; k++) lay([[0, spring + 0.03], ...arch((k * Math.PI) / 4 + 0.05, ((k + 1) * Math.PI) / 4 - 0.05, 0.03)], 0);
  }
  // Shadows: close under each thing, and long away from the sun.
  for (const { x, z, w, d, turn } of footings) {
    for (const [slide, long, grow, alpha] of [[0, 1, 1.3, 0.5], [1, 2, 1.1, 0.24]]) {
      ctx.save();
      const reach = Math.max(w, d) * 0.9 * slide;
      ctx.translate(at(x - reach), at(z - reach * SUN.drift));
      if (slide) ctx.transform(1, SUN.drift, 0, 1, 0, 0);
      else ctx.rotate(-turn);
      const [rx, rz] = slide && Math.abs(Math.sin(turn)) > 0.7 ? [d, w] : [w, d];
      ctx.scale(rx * per * grow * long, rz * per * grow);
      const soft = ctx.createRadialGradient(0, 0, 0.35, 0, 0, 1.1);
      soft.addColorStop(0, `rgba(44, 25, 16, ${alpha})`);
      soft.addColorStop(1, 'rgba(44, 25, 16, 0)');
      ctx.fillStyle = soft;
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.restore();
    }
  }
  // And darker along the foot of each wall.
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(px / 2, px / 2);
    ctx.rotate((i * Math.PI) / 2);
    const foot = ctx.createLinearGradient(0, -px / 2, 0, -px / 2 + 130);
    foot.addColorStop(0, 'rgba(44, 25, 16, 0.42)');
    foot.addColorStop(1, 'rgba(44, 25, 16, 0)');
    ctx.fillStyle = foot;
    ctx.fillRect(-px / 2, -px / 2, px, 130);
    ctx.restore();
  }
  return texture(c);
}

/** Nine pictures, three by three: hills, the sea, flowers, the cat, splatters, fruit, mountains, strokes and a sunset. White down the right edge. */
export function artSheet(): THREE.CanvasTexture {
  const cell = 320;
  const [c, ctx] = paper(1000, cell * 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1000, cell * 3);
  const rnd = seeded(97);
  const blob = (color: string, x: number, y: number, rx: number, ry = rx, turn = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
  };
  const land = (color: string, points: number[][]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };
  const wash = (from: string, to: string) => {
    const g = ctx.createLinearGradient(0, 0, 0, cell);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cell, cell);
  };
  const pictures = [
    () => {
      wash('#a9c0c4', '#f0dfb4');
      blob('#e9c777', 230, 80, 30);
      blob('#9caf74', 60, 260, 170, 90);
      blob('#7f9a5c', 260, 290, 180, 100);
      blob('#64824e', 100, 340, 190, 90);
      for (const [x, y] of [[70, 175], [110, 185], [240, 195]]) land('#4b6a46', [[x - 16, y + 30], [x, y - 40], [x + 16, y + 30]]);
    },
    () => {
      wash('#e8cfa6', '#d9a883');
      ctx.fillStyle = '#4f7f92';
      ctx.fillRect(0, 170, cell, 150);
      for (let i = 0; i < 26; i++) blob(i % 2 ? '#8fb3b8' : '#3f6a80', rnd() * cell, 180 + rnd() * 135, 14 + rnd() * 26, 3);
      land('#f1e8d6', [[160, 60], [160, 190], [90, 190]]);
      land('#c96f4e', [[170, 80], [170, 190], [225, 190]]);
      land('#5d4030', [[85, 198], [235, 198], [205, 226], [110, 226]]);
    },
    () => {
      wash('#e3d6bd', '#cdb793');
      ctx.fillStyle = '#a8794f';
      ctx.fillRect(0, 250, cell, 70);
      for (const [x, y] of [[90, 100], [150, 65], [215, 95], [120, 145], [190, 150]]) {
        ctx.strokeStyle = '#5f7f4c';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(158, 210);
        ctx.quadraticCurveTo(158, 150, x, y);
        ctx.stroke();
        const color = ['#c75c4c', '#d9a84a', '#8a68a8'][(x + y) % 3];
        for (let k = 0; k < 6; k++) blob(color, x + Math.cos(k * 1.05) * 18, y + Math.sin(k * 1.05) * 18, 14);
        blob('#f0e0b0', x, y, 10);
      }
      blob('#5f7f92', 158, 240, 42, 48);
      ctx.fillStyle = '#5f7f92';
      ctx.fillRect(136, 188, 44, 30);
    },
    () => {
      // The studio's own calico, sat for its portrait: ginger on its right, black on its left, as in cat.ts.
      const [white, ginger, black] = ['#f0e9dc', '#b97a48', '#2a2625'];
      const within = (x: number, y: number, rx: number, ry: number, paint: () => void) => {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        paint();
        ctx.restore();
      };
      wash('#8fa39a', '#6d837d');
      blob(white, 160, 300, 98, 110);
      within(160, 300, 98, 110, () => {
        blob(ginger, 76, 262, 46, 58);
        blob(black, 250, 288, 52, 50);
      });
      land(ginger, [[88, 140], [96, 52], [150, 98]]);
      land(black, [[232, 140], [224, 52], [170, 98]]);
      land('#d99a94', [[102, 112], [106, 74], [132, 98]]);
      land('#d99a94', [[218, 112], [214, 74], [188, 98]]);
      blob(white, 160, 150, 78, 68);
      within(160, 150, 78, 68, () => {
        land(ginger, [[60, 60], [157, 60], [153, 140], [128, 172], [84, 186], [60, 186]]);
        land(black, [[260, 60], [163, 60], [167, 140], [192, 172], [236, 186], [260, 186]]);
      });
      for (const x of [124, 196]) {
        blob('#161414', x, 144, 20, 18);
        blob('#c4d65a', x, 144, 17, 15);
        blob('#161414', x, 144, 6, 13);
      }
      land('#d99a94', [[151, 166], [169, 166], [160, 177]]);
    },
    () => {
      wash('#f0e7d4', '#e9dcc2');
      for (let i = 0; i < 9; i++) splat(ctx, 40 + rnd() * 240, 40 + rnd() * 240, 14 + rnd() * 26, hex(MESS[i % 6]), rnd);
      for (let i = 0; i < 4; i++) flick(ctx, 60 + rnd() * 200, 60 + rnd() * 200, 80, hex(MESS[(i * 2 + 1) % 7]), rnd);
    },
    () => {
      wash('#8b9a92', '#6f7f7c');
      ctx.fillStyle = '#c9a271';
      ctx.fillRect(0, 215, cell, 105);
      blob('#c9583f', 118, 185, 36);
      blob('#d98c3f', 168, 170, 38);
      blob('#d9b84a', 216, 190, 34);
      blob('#8a9f50', 150, 200, 30);
      land('#e6dcc8', [[66, 200], [256, 200], [216, 262], [106, 262]]);
      blob('#b8473e', 270, 262, 26);
    },
    () => {
      wash('#d8b6a4', '#efd9b2');
      land('#8f8aa6', [[-20, 260], [80, 80], [180, 260]]);
      land('#756f94', [[90, 270], [215, 50], [350, 270]]);
      land('#f4ece0', [[180, 111], [215, 50], [253, 112], [228, 100], [212, 122], [198, 102]]);
      blob('#8a6f7c', 80, 320, 180, 80);
      blob('#5f5570', 270, 340, 170, 90);
    },
    () => {
      wash('#eadfc8', '#e0d0b0');
      ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        ctx.strokeStyle = hex(MESS[(i * 5) % 7]);
        ctx.lineWidth = 16 + rnd() * 26;
        ctx.beginPath();
        ctx.moveTo(rnd() * cell, rnd() * cell);
        ctx.bezierCurveTo(rnd() * cell, rnd() * cell, rnd() * cell, rnd() * cell, rnd() * cell, rnd() * cell);
        ctx.stroke();
      }
    },
    () => {
      wash('#7b5a86', '#e8a05c');
      blob('#f6d98c', 160, 195, 56);
      land('#4c3a58', [[0, 230], [70, 200], [150, 235], [230, 205], [320, 230], [320, 320], [0, 320]]);
      for (let i = 0; i < 7; i++) blob('rgba(255, 220, 170, 0.4)', rnd() * cell, 40 + rnd() * 110, 50, 6);
    },
  ];
  pictures.forEach((draw, i) => {
    ctx.save();
    ctx.translate((i % 3) * cell, Math.floor(i / 3) * cell);
    ctx.beginPath();
    ctx.rect(0, 0, cell, cell);
    ctx.clip();
    draw();
    // Brush marks over it all.
    for (let k = 0; k < 90; k++) {
      ctx.strokeStyle = k % 2 ? 'rgba(255, 248, 230, 0.1)' : 'rgba(50, 30, 20, 0.07)';
      ctx.lineWidth = 3 + rnd() * 5;
      const [x, y] = [rnd() * cell, rnd() * cell];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 20 + rnd() * 40, y + (rnd() - 0.5) * 16);
      ctx.stroke();
    }
    ctx.restore();
  });
  return texture(c);
}
