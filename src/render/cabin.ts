import * as THREE from 'three';
import { Facets, Paint } from './facets';

/** Frost Isle's log cabin, on the ridge behind the board: snow on its roof, its windows lit, smoke from its chimney. */

const SNOW = new THREE.Color(0xdfeafc);
const SNOW_SHADE = new THREE.Color(0xa3b9e4);
const ROCK = new THREE.Color(0x55659c);
const LOG = new THREE.Color(0x7a4a34);
const LOG_DARK = new THREE.Color(0x54301f);

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const flat = (c: THREE.Color): Paint => () => c;

const turned = (p: THREE.Vector3, turn: number, at: THREE.Vector3) => p.applyAxisAngle(v3(0, 1, 0), turn).add(at);

/** A box standing on `y0`, turned about its own middle. */
function box(f: Facets, at: THREE.Vector3, turn: number, [x0, x1]: number[], [y0, y1]: number[], [z0, z1]: number[], paint: Paint): void {
  const p = (x: number, y: number, z: number) => turned(v3(x, y, z), turn, at);
  f.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), paint);
  f.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), paint, 0.8);
  f.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), paint, 0.9);
  f.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), paint, 0.9);
  f.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), paint, 1.05);
}

/** Its middle, on the ground; its front faces +z, turned a little so one side shows too. */
const CABIN = v3(0, 0, 0);
const CABIN_TURN = -0.45;
const CHIMNEY = v3(0.24, 0.78, -0.12);

/** The logs, under a thick roof of snow, its windows and door lit (kept apart, so nothing shades them). */
function build(f: Facets, lit: Facets): THREE.Vector3[] {
  const [w, h, d] = [0.42, 0.34, 0.31];
  const COURSES = 5;
  for (let i = 0; i < COURSES; i++) {
    const out = i % 2 ? 0.012 : 0;
    box(f, CABIN, CABIN_TURN, [-w - out, w + out], [(i / COURSES) * h, ((i + 1) / COURSES) * h], [-d - out, d + out], flat(i % 2 ? LOG_DARK : LOG));
  }
  const p = (x: number, y: number, z: number) => turned(v3(x, y, z), CABIN_TURN, CABIN);
  const ridge = h + 0.36;
  const [ex, ez] = [w + 0.09, d + 0.12];
  // Gables, then the roof: two thick slabs of snow, their ridge running side to side.
  for (const s of [-1, 1]) {
    const g = [p(s * w, h, -d), p(s * w, h, d), p(s * w, ridge - 0.06, 0)];
    if (s > 0) f.tri(g[1], g[0], g[2], flat(LOG));
    else f.tri(g[0], g[1], g[2], flat(LOG));
  }
  const thick = 0.1;
  for (const s of [-1, 1]) {
    const eave = h - 0.05;
    const c = [p(-ex, eave, s * ez), p(ex, eave, s * ez), p(ex, ridge, 0), p(-ex, ridge, 0)];
    const u = c.map((q) => q.clone().setY(q.y + thick));
    const put = (a: THREE.Vector3, b: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, paint: Paint) => (s > 0 ? f.quad(a, b, q, r, paint) : f.quad(b, a, r, q, paint));
    put(u[0], u[1], u[2], u[3], flat(SNOW));
    put(c[0], c[1], u[1], u[0], flat(SNOW_SHADE));
    put(c[1], c[2], u[2], u[1], flat(SNOW_SHADE));
    put(c[3], c[0], u[0], u[3], flat(SNOW_SHADE));
    put(c[1], c[0], c[3], c[2], flat(LOG_DARK));
  }
  const { x, y, z } = CHIMNEY;
  box(f, CABIN, CABIN_TURN, [x - 0.06, x + 0.06], [h, y], [z - 0.06, z + 0.06], flat(ROCK));
  box(f, CABIN, CABIN_TURN, [x - 0.075, x + 0.075], [y, y + 0.04], [z - 0.075, z + 0.075], flat(SNOW));

  const light = flat(new THREE.Color(0xffd27a));
  const pane = (x0: number, x1: number, y0: number, y1: number, side: boolean) => {
    const out = 0.02;
    const c = side
      ? [p(w + out, y0, x1), p(w + out, y0, x0), p(w + out, y1, x0), p(w + out, y1, x1)]
      : [p(x0, y0, d + out), p(x1, y0, d + out), p(x1, y1, d + out), p(x0, y1, d + out)];
    lit.quad(c[0], c[1], c[2], c[3], light);
    return c[0].clone().add(c[2]).multiplyScalar(0.5);
  };
  box(f, CABIN, CABIN_TURN, [-0.07, 0.07], [0, 0.25], [d, d + 0.025], flat(new THREE.Color(0x9c3f2c)));
  return [pane(-0.32, -0.15, 0.11, 0.25, false), pane(0.15, 0.32, 0.11, 0.25, false), pane(-0.1, 0.1, 0.11, 0.25, true)];
}

/** About 0.84 wide and 0.8 tall. `lit` is the windows, `panes` their middles, `chimney` where the smoke comes out. */
export function cabinGeometry(): { solid: THREE.BufferGeometry; lit: THREE.BufferGeometry; panes: THREE.Vector3[]; chimney: THREE.Vector3 } {
  const [f, lit] = [new Facets(), new Facets()];
  const panes = build(f, lit);
  return { solid: f.geometry(), lit: lit.geometry(), panes, chimney: turned(v3(CHIMNEY.x, CHIMNEY.y + 0.06, CHIMNEY.z), CABIN_TURN, CABIN) };
}
