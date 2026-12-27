import * as THREE from 'three';

type P3 = [number, number, number];
/** One lump of a smooth animal: an egg (`at`, `size`) or a limb (`from`, `to`, its thickness at each end). `k` is how softly it melts into the lumps before it: small leaves a crease. */
export type Lump = { at: P3; size: P3; k: number } | { from: P3; to: P3; thick: [number, number]; k: number };

function away(l: Lump, x: number, y: number, z: number): number {
  if ('at' in l) {
    const [p, r] = [l.at, l.size];
    const a = (x - p[0]) / r[0];
    const b = (y - p[1]) / r[1];
    const c = (z - p[2]) / r[2];
    const k0 = Math.sqrt(a * a + b * b + c * c);
    const [a1, b1, c1] = [a / r[0], b / r[1], c / r[2]];
    const k1 = Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1);
    return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  }
  const [p, q] = [l.from, l.to];
  const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const [px, py, pz] = [x - p[0], y - p[1], z - p[2]];
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  const [ex, ey, ez] = [px - dx * t, py - dy * t, pz - dz * t];
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (l.thick[0] + (l.thick[1] - l.thick[0]) * t);
}

/** How far a point is outside the lumps melted together (negative inside). */
export function skinAt(lumps: Lump[], x: number, y: number, z: number): number {
  let d = Infinity;
  for (const l of lumps) {
    const e = away(l, x, y, z);
    const h = Math.max(0, l.k - Math.abs(d - e)) / l.k;
    d = Math.min(d, e) - (d === Infinity ? 0 : h * h * l.k * 0.25);
  }
  return d;
}

/** One smooth skin over all the lumps (surface nets: a point in every grid cell the surface crosses, pulled onto it). */
export function skin(lumps: Lump[], cell: number): THREE.BufferGeometry {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const l of lumps)
    for (let a = 0; a < 3; a++) {
      const ends = 'at' in l ? [l.at[a] - l.size[a], l.at[a] + l.size[a]] : [Math.min(l.from[a], l.to[a]) - Math.max(...l.thick), Math.max(l.from[a], l.to[a]) + Math.max(...l.thick)];
      lo[a] = Math.min(lo[a], ends[0] - cell * 2);
      hi[a] = Math.max(hi[a], ends[1] + cell * 2);
    }
  const [nx, ny, nz] = lo.map((v, a) => Math.ceil((hi[a] - v) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = skinAt(lumps, lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);

  const point = new Int32Array(field.length).fill(-1);
  const pos: number[] = [];
  const normal: number[] = [];
  const e = cell * 0.2;
  const slope = ([x, y, z]: number[]) => {
    const g = [
      skinAt(lumps, x + e, y, z) - skinAt(lumps, x - e, y, z),
      skinAt(lumps, x, y + e, z) - skinAt(lumps, x, y - e, z),
      skinAt(lumps, x, y, z + e) - skinAt(lumps, x, y, z - e),
    ];
    const len = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) || 1;
    return [g[0] / len, g[1] / len, g[2] / len];
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++;
    if (!inside || inside === 8) continue;
    const p = [lo[0] + (i + 0.5) * cell, lo[1] + (j + 0.5) * cell, lo[2] + (k + 0.5) * cell];
    for (let n = 0; n < 3; n++) {
      const g = slope(p);
      const d = Math.max(-cell / 2, Math.min(cell / 2, skinAt(lumps, p[0], p[1], p[2])));
      for (let a = 0; a < 3; a++) p[a] -= g[a] * d;
    }
    point[at(i, j, k)] = pos.length / 3;
    pos.push(...p);
    normal.push(...slope(p));
  }
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => (flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d));
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = field[at(i, j, k)] < 0;
    if (s !== field[at(i + 1, j, k)] < 0) quad(point[at(i, j - 1, k - 1)], point[at(i, j, k - 1)], point[at(i, j, k)], point[at(i, j - 1, k)], !s);
    if (s !== field[at(i, j + 1, k)] < 0) quad(point[at(i - 1, j, k - 1)], point[at(i - 1, j, k)], point[at(i, j, k)], point[at(i, j, k - 1)], !s);
    if (s !== field[at(i, j, k + 1)] < 0) quad(point[at(i - 1, j - 1, k)], point[at(i, j - 1, k)], point[at(i, j, k)], point[at(i - 1, j, k)], !s);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geom.setIndex(index);
  return geom;
}
