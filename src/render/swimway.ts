export interface Swim {
  /** How deep the shallowest thing at a point lies (coral, wreck, kelp, sand): `Reef.roof`. */
  roof: (x: number, z: number) => number;
  /** What else swims there, kept clear of. */
  others: { x: number; z: number; r: number }[];
  /** The way the camera looks, level, one long. */
  ahead: { x: number; z: number };
  /** How far out it would rather swim, its half span, and how deep the water has to be under all of it. */
  lane: number;
  half: number;
  need: number;
}

const [SIDE, STEP, NEAR, FAR, ROW] = [100, 4, 22, 110, 2];

/**
 * A way across the view through water deep enough for all of a swimmer, wings, tail and flippers, from one side to the
 * other: the cheapest run over a grid, bending as little as it can, then smoothed. Null: no such way, so it doesn't swim.
 */
export function swimway({ roof, others, ahead, lane, half, need }: Swim): { x: number; z: number }[] | null {
  const cols = (2 * SIDE) / STEP + 1;
  const rows = (FAR - NEAR) / ROW + 1;
  const spot = (c: number, f: number) => {
    const s = c * STEP - SIDE;
    return { x: ahead.x * f - ahead.z * s, z: ahead.z * f + ahead.x * s };
  };
  // The roof on a grid with a margin all round, then the shallowest of it under the whole swimmer.
  const [mc, mr] = [Math.ceil(half / STEP), Math.ceil(half / ROW)];
  const wide = cols + 2 * mc;
  const tall = rows + 2 * mr;
  const over = new Float32Array(wide * tall);
  for (let c = 0; c < wide; c++)
    for (let r = 0; r < tall; r++) {
      const p = spot(c - mc, NEAR + (r - mr) * ROW);
      over[c * tall + r] = others.some((o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < o.r * o.r) ? -1 : roof(p.x, p.z);
    }
  const under: number[] = [];
  for (let c = -mc; c <= mc; c++) for (let r = -mr; r <= mr; r++) if ((c * STEP) ** 2 + (r * ROW) ** 2 <= (half + 2.5) ** 2) under.push(c * tall + r);
  const room = new Float32Array(cols * rows);
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      let least = Infinity;
      for (const u of under) least = Math.min(least, over[(c + mc) * tall + r + mr + u]);
      room[c * rows + r] = least;
    }
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows);
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      if (room[i] < need) continue;
      const here = 0.004 * (NEAR + r * ROW - lane) ** 2 + 0.5 * Math.max(0, need + 3 - room[i]);
      if (c === 0) {
        cost[i] = here;
        continue;
      }
      for (let d = -2; d <= 2; d++) {
        if (r + d < 0 || r + d >= rows) continue;
        const before = cost[i - rows + d] + here + d * d * 0.7;
        if (before < cost[i]) [cost[i], from[i]] = [before, r + d];
      }
    }
  let r = 0;
  for (let k = 1; k < rows; k++) if (cost[(cols - 1) * rows + k] < cost[(cols - 1) * rows + r]) r = k;
  if (cost[(cols - 1) * rows + r] === Infinity) return null;
  const line = new Array<number>(cols);
  for (let c = cols - 1; c >= 0; c--) {
    line[c] = r;
    r = from[c * rows + r];
  }
  // Smooth it, never into a cell it mustn't be in.
  for (let pass = 0; pass < 24; pass++)
    for (let c = 1; c < cols - 1; c++) {
      const to = (line[c - 1] + 2 * line[c] + line[c + 1]) / 4;
      if (Math.min(room[c * rows + Math.floor(to)], room[c * rows + Math.ceil(to)]) >= need) line[c] = to;
    }
  return line.map((row, c) => spot(c, NEAR + row * ROW));
}
