import * as THREE from 'three';

/**
 * Big scenery built from many small shapes, as plain arrays. A `BufferGeometry` for each shape, merged at the end,
 * froze First Glade's opening (2026-12-03). The sums here are Three.js's own, in its order, so the result is the same
 * to the last bit (tests/parts.test.ts).
 */
export interface Part {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  index: ArrayLike<number>;
}

/** `BufferGeometry.applyMatrix4`, for the positions. */
export function movePositions(position: Float32Array, m: THREE.Matrix4): void {
  const e = m.elements;
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i];
    const y = position[i + 1];
    const z = position[i + 2];
    position[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    position[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    position[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
}

function setUnit(out: Float32Array, i: number, x: number, y: number, z: number): void {
  const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
  out[i] = x * k;
  out[i + 1] = y * k;
  out[i + 2] = z * k;
}

const normalMatrix = new THREE.Matrix3();

/** `BufferGeometry.applyMatrix4`, for a whole part. */
export function movePart(part: Part, m: THREE.Matrix4): void {
  movePositions(part.position, m);
  const { normal } = part;
  const e = normalMatrix.getNormalMatrix(m).elements;
  for (let i = 0; i < normal.length; i += 3) {
    const x = normal[i];
    const y = normal[i + 1];
    const z = normal[i + 2];
    setUnit(normal, i, e[0] * x + e[3] * y + e[6] * z, e[1] * x + e[4] * y + e[7] * z, e[2] * x + e[5] * y + e[8] * z);
  }
}

/** `BufferGeometry.computeVertexNormals`. */
export function vertexNormals(position: Float32Array, index: ArrayLike<number>): Float32Array {
  const normal = new Float32Array(position.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const bx = position[b];
    const by = position[b + 1];
    const bz = position[b + 2];
    const cbx = position[c] - bx;
    const cby = position[c + 1] - by;
    const cbz = position[c + 2] - bz;
    const abx = position[a] - bx;
    const aby = position[a + 1] - by;
    const abz = position[a + 2] - bz;
    const nx = cby * abz - cbz * aby;
    const ny = cbz * abx - cbx * abz;
    const nz = cbx * aby - cby * abx;
    normal[a] += nx;
    normal[a + 1] += ny;
    normal[a + 2] += nz;
    normal[b] += nx;
    normal[b + 1] += ny;
    normal[b + 2] += nz;
    normal[c] += nx;
    normal[c + 1] += ny;
    normal[c + 2] += nz;
  }
  for (let i = 0; i < normal.length; i += 3) setUnit(normal, i, normal[i], normal[i + 1], normal[i + 2]);
  return normal;
}

/** `a` shaded toward `b` by `s`, then toward `c` by `t`, written at `out[i]`. */
export function setShade(out: Float32Array, i: number, a: THREE.Color, b: THREE.Color, c: THREE.Color, s: number, t: number): void {
  const r = a.r + (b.r - a.r) * s;
  const g = a.g + (b.g - a.g) * s;
  const bl = a.b + (b.b - a.b) * s;
  out[i] = r + (c.r - r) * t;
  out[i + 1] = g + (c.g - g) * t;
  out[i + 2] = bl + (c.b - bl) * t;
}

/** All of them as one, in order. */
export function mergeParts(parts: Part[]): Part {
  let floats = 0;
  let corners = 0;
  for (const p of parts) {
    floats += p.position.length;
    corners += p.index.length;
  }
  const merged = { position: new Float32Array(floats), normal: new Float32Array(floats), color: new Float32Array(floats), index: new Uint32Array(corners) };
  let at = 0;
  let corner = 0;
  for (const p of parts) {
    merged.position.set(p.position, at);
    merged.normal.set(p.normal, at);
    merged.color.set(p.color, at);
    const first = at / 3;
    const { index } = p;
    for (let i = 0; i < index.length; i++) merged.index[corner++] = index[i] + first;
    at += p.position.length;
  }
  return merged;
}

export function partGeometry({ position, normal, color, index }: Part): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(color, 3));
  // Small enough indices take half the memory, as Three.js picks itself (65535 is kept for restarts).
  geom.setIndex(new THREE.BufferAttribute(position.length / 3 <= 65535 ? Uint16Array.from(index) : Uint32Array.from(index), 1));
  return geom;
}
