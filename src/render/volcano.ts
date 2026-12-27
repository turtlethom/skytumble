import * as THREE from 'three';
import { fbm, noise2, seeded } from './scenery';

/**
 * Cinderfall's volcano (2026-12-27; DESIGN.md *Cinderfall, the waking volcano*): the crater wall round the board, a landmark
 * to each of the camera's turns, the ledges the salamanders live on, and all the lava that runs down to the lake. Laid out
 * once for a camera `DESIGNED_FOR` away from the board's middle; crater.ts scales the whole of it with the camera.
 *
 * Each side has its own frame: `u` runs right on the screen, `out` away from the board. All the rock is one mesh, its light
 * baked in, and all the lava another.
 */
export const DESIGNED_FOR = 22;
/** The lake's surface, and how far out the crater wall stands at its rim. */
export const LAKE = -54;
export const WALL = 50;

const TAU = Math.PI * 2;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
type V = THREE.Vector3;
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A point on a side: 0 the opening view's far side, then clockwise from above. */
export function onSide(side: number, u: number, out: number, y: number): V {
  const [s, c] = [Math.sin((side * Math.PI) / 2), Math.cos((side * Math.PI) / 2)];
  return vec(u * c + out * s, y, u * s - out * c);
}
/** The same by its bearing in degrees from the middle of the side. */
const bearing = (side: number, degrees: number) => (side * Math.PI) / 2 + (degrees * Math.PI) / 180;
const round = (a: number, r: number, y: number) => vec(Math.sin(a) * r, y, -Math.cos(a) * r);

const BASALT = new THREE.Color(0x2c2829);
const ASH = new THREE.Color(0x4a4344);
const MAROON = new THREE.Color(0x3a2422);
const DUST = new THREE.Color(0x827772);
const PITCH = new THREE.Color(0x171314);
const SULFUR = new THREE.Color(0x94763a);
const HOT = new THREE.Color(0xff5a1c);
const GLOW = new THREE.Color(0xc23c14);

type Paint = (p: V) => THREE.Color;

/** Light from lava: where, how strong, how far. */
interface Light {
  at: V;
  power: number;
  reach: number;
}

/** Rock, a flat facet at a time. `bake` lights it at the end, when every lava light is known. */
class Rock {
  position: number[] = [];
  color: number[] = [];
  lights: Light[] = [];

  tri(a: V, b: V, c: V, paint: Paint, lift = 1): void {
    for (const p of [a, b, c]) {
      this.position.push(p.x, p.y, p.z);
      const k = paint(p);
      this.color.push(k.r * lift, k.g * lift, k.b * lift);
    }
  }
  quad(a: V, b: V, c: V, d: V, paint: Paint, lift = 1): void {
    this.tri(a, b, c, paint, lift);
    this.tri(a, c, d, paint, lift);
  }
  /** A sheet of facets: `at(i, j)` its corners; `skip` leaves cells out. */
  sheet(n: number, m: number, at: (i: number, j: number) => V, paint: Paint, rnd: () => number, skip?: (i: number, j: number) => boolean): void {
    const rows = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i, j)));
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) if (!skip?.(i, j)) this.quad(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1], paint, 0.86 + rnd() * 0.28);
  }
  /** A rough boulder. */
  boulder(at: V, r: number, paint: Paint, rnd: () => number, squash = 0.75): void {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.getAttribute('position');
    const seed = rnd() * 9;
    const corner = (i: number) => {
      const q = new THREE.Vector3().fromBufferAttribute(p, i);
      const k = r * (0.78 + 0.34 * Math.abs(Math.sin(q.x * 9.7 + q.y * 6.1 + q.z * 17.3 + seed)));
      return vec(q.x * k, q.y * k * squash, q.z * k).add(at);
    };
    for (let i = 0; i < p.count; i += 3) this.tri(corner(i), corner(i + 1), corner(i + 2), paint, 0.86 + rnd() * 0.28);
    g.dispose();
  }

  bake(): THREE.BufferGeometry {
    const { position, color, lights } = this;
    // Flat, as every facet goes through them all: x, y, z, reach, power.
    const lamps = new Float32Array(lights.flatMap((l) => [l.at.x, l.at.y, l.at.z, l.reach, l.power]));
    const inReach = new Int32Array(lights.length);
    const [a, b, c, n, mid, key] = Array.from({ length: 6 }, () => new THREE.Vector3());
    for (let i = 0; i < position.length; i += 9) {
      a.fromArray(position, i);
      b.fromArray(position, i + 3);
      c.fromArray(position, i + 6);
      n.crossVectors(b.clone().sub(a), mid.copy(c).sub(a)).normalize();
      mid.copy(a).add(b).add(c).divideScalar(3);
      // Only the faces turned to the board are ever seen.
      if (n.x * -mid.x + n.y * (12 - mid.y) + n.z * -mid.z < 0) n.negate();
      // The sky's dim light, from above and a little to the left of whoever looks at this side.
      const flat = Math.hypot(mid.x, mid.z) || 1;
      const [ix, iz] = [-mid.x / flat, -mid.z / flat];
      key.set(ix * 0.45 - iz * 0.5, 0.8, iz * 0.45 + ix * 0.5).normalize();
      const sky = 0.09 + 0.56 * Math.max(0, n.dot(key)) ** 1.4;
      // The lights that reach any of it.
      const size = Math.sqrt(Math.max(a.distanceToSquared(mid), b.distanceToSquared(mid), c.distanceToSquared(mid)));
      let count = 0;
      for (let l = 0; l < lamps.length; l += 5) {
        const [dx, dy, dz, far] = [lamps[l] - mid.x, lamps[l + 1] - mid.y, lamps[l + 2] - mid.z, lamps[l + 3] + size];
        if (dx * dx + dy * dy + dz * dz < far * far) inReach[count++] = l;
      }
      for (let k = 0; k < 9; k += 3) {
        const [x, y, z] = [position[i + k], position[i + k + 1], position[i + k + 2]];
        let hot = 0;
        for (let j = 0; j < count; j++) {
          const l = inReach[j];
          const [dx, dy, dz, reach] = [lamps[l] - x, lamps[l + 1] - y, lamps[l + 2] - z, lamps[l + 3]];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          if (d > reach) continue;
          const near = 1 - d / reach;
          hot += lamps[l + 4] * 1.75 * near * near * (0.12 + 0.88 * Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / d));
        }
        // The lake's glow, from below, on whatever stands near it.
        const low = Math.exp(-Math.max(0, y - LAKE) / 4.5) * (0.62 - 0.38 * n.y);
        const [r, g, bl] = [color[i + k], color[i + k + 1], color[i + k + 2]];
        const warm = hot / (1 + 0.3 * hot);
        const shade = sky * (0.55 + 0.45 * smoothstep(y, LAKE, LAKE + 26));
        color[i + k] = r * shade + HOT.r * warm * (0.1 + r * 4) + GLOW.r * low * 0.3;
        color[i + k + 1] = g * shade + HOT.g * warm * (0.1 + g * 4) + GLOW.g * low * 0.3;
        color[i + k + 2] = bl * shade + HOT.b * warm * (0.1 + bl * 4) + GLOW.b * low * 0.3;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    return geo;
  }
}

/** Lava in one mesh: `flow` is where on it a point is, in units (across, and along its run), `pace` how fast it runs, `heat` how bright (0 crusted, 1 white hot), `edge` 0 at its sides. */
class Lava {
  position: number[] = [];
  flow: number[] = [];
  pace: number[] = [];
  heat: number[] = [];
  edge: number[] = [];

  private corner(p: V, across: number, along: number, pace: number, heat: number, edge: number): void {
    this.position.push(p.x, p.y, p.z);
    this.flow.push(across, along);
    this.pace.push(pace);
    this.heat.push(heat);
    this.edge.push(edge);
  }
  /** A run of lava down `path`, `across` pointing over it at each step, `wide` its width there. */
  run(path: V[], across: (i: number) => V, wide: (t: number) => number, pace: (t: number) => number, heat: (t: number) => number): void {
    const LANES = [-0.5, -0.22, 0.22, 0.5];
    const long = [0];
    path.forEach((p, i) => i && long.push(long[i - 1] + p.distanceTo(path[i - 1])));
    const n = path.length - 1;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const at = (j: number, lane: number) => {
          const t = j / n;
          const x = LANES[lane] * wide(t);
          this.corner(path[j].clone().addScaledVector(across(j), x), x, long[j], pace(t), heat(t), lane === 0 || lane === 3 ? 0 : 1);
        };
        at(i, k), at(i + 1, k), at(i + 1, k + 1);
        at(i, k), at(i + 1, k + 1), at(i, k + 1);
      }
  }
  /** A still pool, its rim given all round. */
  pool(middle: V, rim: V[], heat: number): void {
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % rim.length];
      const [a, b] = [p.clone().lerp(middle, 0.3), q.clone().lerp(middle, 0.3)];
      const put = (v: V, edge: number) => this.corner(v, v.x + v.y, v.z, 0.12, heat, edge);
      put(middle, 1), put(a, 1), put(b, 1);
      put(a, 1), put(p, 0), put(q, 0);
      put(a, 1), put(q, 0), put(b, 1);
    });
  }
  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const set = (name: string, list: number[], size: number) => geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    set('position', this.position, 3);
    set('flow', this.flow, 2);
    set('pace', this.pace, 1);
    set('heat', this.heat, 1);
    set('edge', this.edge, 1);
    return geo;
  }
}

/** A salamander's ledge: the middle of its back edge on top, the way along it and out from the wall, and where on it there's room to walk; its pool. */
export interface Ledge {
  at: V;
  along: V;
  toward: V;
  /** Along it, then out from the wall: from, to. */
  walk: { x0: number; x1: number; z0: number; z1: number };
  pool: { x: number; z: number; r: number };
}

export interface Volcano {
  rock: THREE.BufferGeometry;
  lava: THREE.BufferGeometry;
  ledges: Ledge[];
  /** Soft glows over the lava: where, how big, how strong. */
  halos: { at: V; size: number; power: number }[];
  /** The cone's mouth. */
  summit: V;
}

/** The landmarks, a side each. */
export const LANDMARKS = ['cone', 'terraces', 'tube', 'pipes'] as const;
export const SUMMIT_Y = -21;
const CONE = { u: -13, out: 36, mouth: 3.3, foot: 21 };

/** The rim's height round the crater: higher at the corners, where the wall stands nearer the camera, so it crosses the screen level. */
function rimAt(a: number, n: (x: number, y: number) => number): number {
  const [x, z] = [Math.cos(a) * 9 + 40, Math.sin(a) * 9 + 40];
  return -28.5 + 11 * Math.sin(2 * a) ** 2 + (fbm(n, x, z, 3) - 0.5) * 15 + (fbm(n, x * 5, z * 5, 2) - 0.5) * 3;
}

export function buildVolcano(): Volcano {
  const rock = new Rock();
  const lava = new Lava();
  const rnd = seeded(53);
  const n = noise2(53);
  const halos: Volcano['halos'] = [];
  const glow = (at: V, power: number, reach: number, halo = 0) => {
    rock.lights.push({ at, power, reach });
    if (halo) halos.push({ at, size: halo, power: Math.min(1, power * 0.5) });
  };

  // Old flows lie one on another: beds of grey, black and rust, a little uneven, with fallen ash on the flats.
  const beds: Paint = (p) => {
    const a = Math.atan2(p.x, -p.z);
    const [x, z] = [Math.cos(a) * 12 + 40, Math.sin(a) * 12 + 40];
    const bed = p.y * 0.42 + fbm(n, x, z, 2) * 5;
    const k = n(Math.floor(bed) * 7.3 + 3, 11);
    const c = new THREE.Color().copy(k < 0.35 ? PITCH : k < 0.68 ? BASALT : MAROON);
    return c.lerp(ASH, 0.12 + 0.35 * fbm(n, x * 3 + p.y * 0.3, z * 3, 2)).multiplyScalar(0.92 + 0.3 * (bed % 1));
  };
  const dark: Paint = (p) => new THREE.Color().copy(PITCH).lerp(BASALT, fbm(n, p.x * 0.4 + p.y * 0.3 + 60, p.z * 0.4 + 60, 2));

  // ---- The crater wall: benches where one flow ended on another, broken faces between, scree at the foot.
  const rim = (a: number) => rimAt(a, n);
  const face = (a: number, y: number) => {
    const [x, z] = [Math.cos(a) * 14 + 60, Math.sin(a) * 14 + 60];
    const down = clamp((-20 - y) / (-20 - LAKE), 0, 1);
    const step = y / 6.2 + fbm(n, x * 0.7, z * 0.7, 2) * 3;
    const bench = (Math.floor(step) + smoothstep(step - Math.floor(step), 0.62, 0.95)) - step;
    return WALL + bench * 2.4 - down * down * 7 - (fbm(n, x + y * 0.09, z + y * 0.05, 3) - 0.4) * 9 - (n(x * 4 + y * 0.3, z * 4) - 0.5) * 1.2;
  };
  const AROUND = 288;
  const DOWN = 24;
  rock.sheet(
    AROUND,
    DOWN,
    (i, j) => {
      const a = ((i % AROUND) / AROUND) * TAU;
      const top = rim(a);
      const y = top + (LAKE - 1.5 - top) * (j / DOWN);
      return round(a, face(a, y), y);
    },
    beds,
    rnd,
  );
  // The rim's far side, so no edge shows paper thin.
  rock.sheet(AROUND, 1, (i, j) => { const a = ((i % AROUND) / AROUND) * TAU; return round(a, face(a, rim(a)) + j * 5, rim(a) - j * 4); }, beds, rnd);

  /** Round rock with its sides and top given by `at(angle, 0 top to 1 foot)`: how far out and how high. */
  const mound = (middle: V, around: number, rows: number, at: (a: number, t: number) => [number, number], paint: Paint) =>
    rock.sheet(around, rows, (i, j) => {
      const a = ((i % around) / around) * TAU;
      const [r, y] = at(a, j / rows);
      return vec(middle.x + Math.cos(a) * r, y, middle.z + Math.sin(a) * r);
    }, paint, rnd);

  // ---- The cone (the opening view): ash and cinders heaped round a vent, gullied, a stream running from a gap in its lip.
  const cone = onSide(0, CONE.u, CONE.out, SUMMIT_Y);
  {
    /** Streams down its flank: the bearing each leaves the lip at, how it bends, its width at the top and the foot, how far down it gets. */
    const STREAMS = [[1.05, 0.5, 1.7, 3.4, 1], [2.1, -0.35, 0.7, 1.2, 0.72]];
    const gully = (a: number) => Math.abs(Math.sin(a * 5.5 + 1.4 * Math.sin(a * 2 + 1))) - 0.55;
    const lip = (a: number) => 1.1 * Math.sin(a * 3 + 0.6) + 0.7 * Math.sin(a * 7) - 2.1 * Math.exp(-(((a - 1.05) / 0.34) ** 2)) - 1.2 * Math.exp(-(((a - 2.1) / 0.2) ** 2));
    const side = (a: number, t: number): [number, number] => {
      // Smooth where a stream has filled the gullies.
      const bare = STREAMS.reduce((k, [from, bend, , w1, to]) => k * (t > to + 0.05 ? 1 : 1 - Math.exp(-((((a - from - bend * t) * (3 + 14 * t)) / (w1 * 0.75)) ** 2))), 1);
      const r = CONE.mouth + (CONE.foot - CONE.mouth) * (0.62 * t + 0.38 * t * t) + (gully(a) * 2 * smoothstep(t, 0.05, 0.5) + (n(a * 6 + 9, t * 9) - 0.5) * 1.1 * t) * bare - 0.4 * (1 - bare) * smoothstep(t, 0, 0.1);
      return [r, SUMMIT_Y + lip(a) * (1 - smoothstep(t, 0, 0.2)) + (LAKE - 2 - SUMMIT_Y) * t];
    };
    const cinders: Paint = (p) => {
      const h = (p.y - LAKE) / (SUMMIT_Y - LAKE);
      const a = Math.atan2(p.z - cone.z, p.x - cone.x);
      return new THREE.Color().copy(BASALT).lerp(PITCH, 0.5 * fbm(n, a * 4 + 20, p.y * 0.2 + 30, 2)).lerp(MAROON, smoothstep(h, 0.55, 0.95) * 0.85).lerp(ASH, smoothstep(fbm(n, a * 7 + 50, p.y * 0.35 + 40, 2), 0.5, 0.75) * 0.5);
    };
    mound(cone, 64, 22, side, cinders);
    // Inside its mouth.
    mound(cone, 32, 3, (a, t) => [CONE.mouth * (1 - 0.28 * t), side(a, 0)[1] - t * 2.6 - (1 - 0) * t * lip(a)], dark);
    const mouth = Array.from({ length: 20 }, (_, i) => vec(cone.x + Math.cos((i / 20) * TAU) * 2.5, SUMMIT_Y - 1.9, cone.z + Math.sin((i / 20) * TAU) * 2.5));
    lava.pool(vec(cone.x, SUMMIT_Y - 1.7, cone.z), mouth, 1);
    glow(vec(cone.x, SUMMIT_Y + 1.5, cone.z), 1.5, 13, 13);
    // Streams down its flank, each settled into the slope.
    for (const [from, bend, w0, w1, to] of STREAMS) {
      const path = Array.from({ length: 34 }, (_, i) => {
        const t = (i / 33) * to;
        const a = from + bend * t + 0.05 * Math.sin(t * 11 + from) * t;
        const [r, y] = side(a, t);
        const off = i ? 0.55 : -0.8;
        return vec(cone.x + Math.cos(a) * (r + off), Math.max(y + 0.45, LAKE + 0.15), cone.z + Math.sin(a) * (r + off));
      });
      lava.run(path, (i) => { const [p, q] = [path[Math.max(0, i - 1)], path[Math.min(33, i + 1)]]; return vec(-(q.z - p.z), 0, q.x - p.x).normalize(); }, (t) => w0 + (w1 - w0) * t, () => 1.5, (t) => 0.95 - 0.35 * t);
      for (let i = 3; i < 34; i += 5) glow(path[i].clone().add(vec(0, 0.8, 0)), 0.55 * (w0 > 1 ? 1 : 0.5), 7);
    }
  }

  // ---- The terraces (one turn): a great fall coming down in steps, from pool to pool, into the lake.
  {
    const S = 1;
    const STEPS = [
      { y: -26.5, out: 45, rx: 4.2, rz: 3.6, u: 11 },
      { y: -32, out: 41, rx: 5.6, rz: 4.4, u: 12.2 },
      { y: -39, out: 36.5, rx: 7.4, rz: 5.4, u: 10.4 },
      { y: -47, out: 31, rx: 9.6, rz: 6.6, u: 11.4 },
    ];
    STEPS.forEach((s, i) => {
      const rough = (a: number) => 1 + 0.1 * Math.sin(a * 3 + i * 2) + 0.07 * Math.sin(a * 7 + i);
      const at = (a: number, r: number, y: number) => onSide(S, s.u + Math.cos(a) * s.rx * r * rough(a), s.out + Math.sin(a) * s.rz * r * rough(a), y);
      const ring = (r: number, y: (a: number) => number, r2: number, y2: (a: number) => number, rows: number, paint: Paint) =>
        rock.sheet(30, rows, (k, j) => {
          const a = ((k % 30) / 30) * TAU;
          const t = j / rows;
          const rr = r + (r2 - r) * t + (j && j < rows ? (n(a * 5 + i * 9, t * 6 + i) - 0.5) * 0.16 : 0);
          return at(a, rr, y(a) + (y2(a) - y(a)) * t);
        }, paint, rnd);
      // A crust built up round the pool, low where the lava spills over in front.
      const lip = (a: number) => s.y + 0.5 - 0.62 * Math.exp(-(((a - 1.5 * Math.PI) / 0.42) ** 2)) + 0.12 * Math.sin(a * 9);
      ring(0.84, () => s.y - 0.3, 0.95, lip, 1, dark);
      ring(0.95, lip, 1.12, (a) => lip(a) - 0.7, 1, beds);
      ring(1.12, (a) => lip(a) - 0.7, 1.24 + i * 0.05, () => LAKE - 1, 7, beds);
      const rimPts = Array.from({ length: 30 }, (_, k) => at((k / 30) * TAU, 0.9, s.y));
      lava.pool(at(0, 0, s.y), rimPts, 0.85 - i * 0.06);
      glow(at(0, 0, s.y + 2), 1.0, 9 + i * 2, 9 + i * 3);
      // Over the lip, out in a curve, and down into the next pool, or the lake.
      const next = STEPS[i + 1];
      const y1 = next ? next.y : LAKE + 0.2;
      const from = s.out - s.rz * 0.86;
      // Clear of the rock below the lip, which swells toward its foot.
      const swell = Math.max(...[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((d) => rough(1.5 * Math.PI + d)));
      const clear = (y: number) => s.out - s.rz * swell * lerp(1.14, 1.28 + i * 0.05, (s.y - y) / (s.y - LAKE)) - 0.75;
      const path = Array.from({ length: 16 }, (_, k) => {
        const t = k / 15;
        const y = s.y + 0.12 + (y1 - s.y) * t ** 1.7;
        return onSide(S, s.u + ((next?.u ?? s.u) - s.u) * t * 0.6, lerp(from, clear(y), smoothstep(t, 0, 0.3)), y);
      });
      const right = onSide(S, 1, 0, 0);
      const wide = s.rx * 0.95;
      lava.run(path, () => right, (t) => wide * (1 + 0.12 * t), (t) => 2 + 4 * t, (t) => 0.95 - 0.15 * t);
      glow(path[8].clone().addScaledVector(onSide(S, 0, -1, 0), 1.5), 1.0, 10, 0);
      glow(path[15].clone().add(vec(0, 0.8, 0)), 0.8, 8, 7 + i * 2);
    });
    // What feeds the top pool comes out of a crack in the wall.
    const path = Array.from({ length: 8 }, (_, k) => onSide(S, 11 + 0.3 * Math.sin(k), 46.4 - k * 0.12, -21.6 - k * 0.7));
    lava.run(path, () => onSide(S, 1, 0, 0), (t) => 1.1 + t * 0.7, () => 3, () => 1);
  }

  // ---- The lava tube (two turns): a tunnel a river once roofed over for itself, its roof fallen in, the river still running.
  {
    const S = 2;
    const [U, FLOOR] = [-10, -34];
    const [front, back] = [36, 52];
    const [NA, NS] = [22, 20];
    const mouth = (i: number) => front + 1.4 * Math.sin(i * 1.9) + 1.1 * Math.sin(i * 0.8 + 1);
    const at = (i: number, j: number, r: number) => {
      const a = (i / NA) * Math.PI;
      const out = j === 0 ? mouth(i) : lerp(front, back, j / NS);
      const k = r * (1 + 0.09 * (n(i * 0.8 + 3, j * 0.6 + r) - 0.5) + 0.05 * Math.sin(i * 2.1 + j));
      return onSide(S, U + Math.cos(a) * k * 1.12, out, FLOOR - 0.6 + Math.sin(a) * k);
    };
    // Where the roof has come down: one long hole, ragged.
    const hole = (i: number, j: number) => j >= 6 && j <= 14 && Math.abs(i + 0.5 - NA * 0.47) < 4.6 - Math.abs(j - 10) * 0.55 + Math.sin(j * 2.3);
    const [OUTER, INNER] = [9.6, 7.4];
    rock.sheet(NA, NS, (i, j) => at(i, j, OUTER), beds, rnd, hole);
    rock.sheet(NA, NS, (i, j) => at(i, j, INNER), dark, rnd, hole);
    // The roof's thickness, at the mouth and round the hole.
    for (let i = 0; i < NA; i++) rock.quad(at(i, 0, OUTER), at(i, 0, INNER), at(i + 1, 0, INNER), at(i + 1, 0, OUTER), beds, 1.1);
    for (let j = 1; j < NS; j++)
      for (let i = 0; i < NA; i++) {
        if (!hole(i, j)) continue;
        for (const [di, dj, a, b] of [[-1, 0, [i, j], [i, j + 1]], [1, 0, [i + 1, j], [i + 1, j + 1]], [0, -1, [i, j], [i + 1, j]], [0, 1, [i, j + 1], [i + 1, j + 1]]] as const)
          if (!hole(i + di, j + dj)) rock.quad(at(a[0], a[1], OUTER), at(a[0], a[1], INNER), at(b[0], b[1], INNER), at(b[0], b[1], OUTER), beds, 1.1);
      }
    // Its shoulders run down to the lake, with the apron of old flows it stands on.
    const apron = (i: number, j: number) => {
      const [k, t] = [i / 26, j / 14];
      const wide = lerp(11.5, 17, t);
      const u = U + (k - 0.5) * 2 * wide;
      // The river's bed runs down its middle, straight and smooth.
      const bed = Math.exp(-(((k - 0.5) * 4.4) ** 4));
      const edge = (1.5 * Math.sin(k * 9) + 1.2 * Math.sin(k * 21 + 2)) * (1 - bed);
      return onSide(S, u, lerp(front + 6, 25 + edge, t), lerp(FLOOR - 0.4, LAKE - 1, smoothstep(t, 0.3, 1)) + ((n(i * 0.7, j * 0.9 + 30) - 0.5) * 1.6 * (1 - Math.exp(-(((k - 0.5) * 5) ** 4))) - 2.2 * bed));
    };
    rock.sheet(26, 14, apron, beds, rnd);
    for (const s of [-1, 1]) rock.sheet(10, 7, (i, j) => onSide(S, U + s * (9.4 + j * 1.2 + n(i, j) * 1.2), lerp(front + 1, back, i / 10), FLOOR + 1.5 - j * 2.3 + n(i * 2, j * 2)), beds, rnd);
    // Blocks of its fallen roof.
    for (const [u, out, y, r] of [[-16.6, 35.6, FLOOR - 0.4, 1.7], [-3.2, 35, FLOOR - 0.8, 1.5], [-18.6, 33, FLOOR - 4, 1.4], [-1.4, 32.4, FLOOR - 5, 1.8], [-14, 44.5, FLOOR + 1, 1.3]]) rock.boulder(onSide(S, u, out, y), r, beds, rnd);
    // Along the tunnel's floor, then down the apron, on the same slope.
    const path = Array.from({ length: 30 }, (_, i) => {
      const t = i / 29;
      const out = lerp(back - 1, 24.6, t);
      const down = clamp((front + 6 - out) / (front + 6 - 25), 0, 1);
      return onSide(S, U, out, Math.max(LAKE + 0.2, lerp(FLOOR - 0.4, LAKE - 1, smoothstep(down, 0.3, 1)) + (out > front + 6 ? 0.25 : 0.2)));
    });
    lava.run(path, () => onSide(S, 1, 0, 0), (t) => 7.4 + 1.6 * Math.sin(t * 9) + smoothstep(t, 0.6, 1) * 4, (t) => 1.1 + 1.2 * smoothstep(t, 0.5, 0.8), (t) => 0.95 - 0.3 * t);
    // Where it meets the lake it spreads out and starts to crust over.
    const mouthOf = (a: number) => onSide(S, U + Math.cos(a) * (8.4 + 0.8 * Math.sin(a * 5) + 0.5 * Math.sin(a * 9 + 1)), 25.4 + Math.sin(a) * (3.2 + 0.7 * Math.sin(a * 4 + 2)), LAKE + 0.3);
    lava.pool(onSide(S, U, 25.4, LAKE + 0.3), Array.from({ length: 28 }, (_, i) => mouthOf((i / 28) * TAU)), 0.62);
    for (const [i, power, reach, halo] of [[3, 1.5, 12, 0], [9, 1.7, 13, 15], [15, 1.5, 12, 0], [20, 1.1, 10, 14], [26, 0.9, 9, 0]]) glow(path[i].clone().add(vec(0, 2.4, 0)), power, reach, halo);
  }

  // ---- The organ pipes (three turns): columns the rock split into as it cooled, tall in the middle, broken off in steps in front.
  {
    const S = 3;
    const R = 1.22;
    const MID = -9;
    const columns: { u: number; out: number; top: number }[] = [];
    for (let row = 0; row < 5; row++)
      for (let c = -8; c <= 8; c++) {
        const u = MID + (c + (row % 2) * 0.5) * R * 1.76;
        const off = Math.abs(u - MID) / 16;
        const top = -20.5 - off * off * 10 - row * 5.2 - rnd() * (row ? 5.5 : 2.6);
        // Two gaps, where lava runs down between the pipes.
        if (row && row < 4 && (c === -3 || c === 4)) continue;
        if (row > 2 && rnd() < 0.3) continue;
        if (top > LAKE + 2) columns.push({ u, out: 45 - row * R * 1.55, top });
      }
    for (const { u, out, top } of columns) {
      const spin = (rnd() - 0.5) * 0.24;
      const lean = (rnd() - 0.5) * 0.02;
      const grey = new THREE.Color().copy(BASALT).lerp(ASH, 0.25 + rnd() * 0.5).lerp(MAROON, rnd() < 0.25 ? 0.5 : 0.06);
      const corner = (k: number, y: number, r = R * 0.96) => onSide(S, u + Math.cos(spin + (k / 6) * TAU) * r + lean * (y - top), out + Math.sin(spin + (k / 6) * TAU) * r, y);
      const paint: Paint = () => grey;
      const pale: Paint = () => new THREE.Color().copy(grey).lerp(ASH, 0.5);
      const cap = onSide(S, u, out, top + 0.12);
      const tilt = (k: number) => top + 0.16 * Math.sin(k * 1.05 + spin * 40);
      for (let k = 0; k < 6; k++) {
        rock.tri(cap, corner(k, tilt(k), R * 0.88), corner(k + 1, tilt(k + 1), R * 0.88), pale, 1.25);
        rock.quad(corner(k, tilt(k), R * 0.88), corner(k, tilt(k) - 0.22), corner(k + 1, tilt(k + 1) - 0.22), corner(k + 1, tilt(k + 1), R * 0.88), pale, 1.1);
        // Its sides in drums, a dark joint between each and the next. The far side is never seen.
        if (Math.sin(spin + ((k + 0.5) / 6) * TAU) > 0.35) continue;
        let y = Math.min(tilt(k), tilt(k + 1)) - 0.22;
        const side = seeded(Math.round((u + 40) * 13 + out * 7));
        rock.quad(corner(k, tilt(k) - 0.22), corner(k, y), corner(k + 1, y), corner(k + 1, tilt(k + 1) - 0.22), paint);
        while (y > LAKE - 1) {
          const drum = 2 + side() * 2.6;
          rock.quad(corner(k, y), corner(k, y - drum), corner(k + 1, y - drum), corner(k + 1, y), paint, 0.9 + side() * 0.2);
          rock.quad(corner(k, y - drum), corner(k, y - drum - 0.16), corner(k + 1, y - drum - 0.16), corner(k + 1, y - drum), dark, 0.5);
          y -= drum + 0.16;
        }
      }
    }
    for (const [c, y0] of [[-3, -25], [4, -28]]) {
      const u = MID + (c + 0.25) * R * 1.76;
      const path = Array.from({ length: 22 }, (_, i) => onSide(S, u + 0.2 * Math.sin(i * 0.9), 43.2 - (i / 21) * 3.8, y0 + ((LAKE - y0) * i) / 21));
      lava.run(path, () => onSide(S, 1, 0, 0), (t) => 1.5 + 0.7 * t, () => 3.4, (t) => 1 - 0.25 * t);
      for (let i = 0; i < 22; i += 4) glow(path[i].clone().addScaledVector(onSide(S, 0, -1, 0), 0.9), 0.95, 6.5, i ? 0 : 7);
    }
    // The heat behind them all, showing wherever the pipes don't quite meet.
    const behind = Array.from({ length: 12 }, (_, i) => onSide(S, MID, 46.2, -27 - i * 2));
    lava.run(behind, () => onSide(S, 1, 0, 0), () => 26, () => 0.3, () => 0.5);
  }

  // ---- The ledges: one beside each landmark, and one in each corner, which two of the turns see.
  const ledges: Ledge[] = [];
  for (const [side, degrees, y, flip] of [[0, 19, -30, 1], [1, -19, -30, -1], [2, 21, -30.5, 1], [3, 24, -29.5, 1], [0, 45, -25, -1], [1, 45, -25.5, 1], [2, 45, -25, -1], [3, 45, -25.5, 1]]) {
    const a = bearing(side, degrees);
    const HALF = 11;
    // Out where the wall comes nearest along it, so the rock never stands in the way on top.
    let wall = Infinity;
    for (let k = -1; k <= 1; k += 0.2) for (const h of [0.3, 1.5, 3]) wall = Math.min(wall, face(a + (k * HALF) / WALL, y + h) * Math.cos((k * HALF) / WALL));
    const toward = round(a, -1, 0);
    const along = vec(Math.cos(a), 0, Math.sin(a)).multiplyScalar(flip);
    const at = round(a, wall - 0.3, y);
    const place = (x: number, h: number, z: number) => at.clone().addScaledVector(along, x).addScaledVector(toward, z).add(vec(0, h, 0));
    const seed = side * 7 + degrees;
    const pool = { x: -6.2, z: 2.9, r: 2.1 };
    const end = (x: number) => Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(x) - HALF * 0.62) / (HALF * 0.38)) ** 2.2));
    const edge = (x: number) => (5.7 + (fbm(n, x * 0.35 + seed, 5, 2) - 0.5) * 2.2 + (n(x * 1.3 + seed, 21) - 0.5) * 0.7) * end(x) - 1.6 * (1 - end(x));
    // Crusted rock on top, yellow with sulfur round the pool; the front broken off in beds, each set back under the last; hanging points below.
    const inPool = (x: number, z: number) => Math.hypot((x - pool.x) / 1.25, z - pool.z) / pool.r;
    const topPaint: Paint = (p) => {
      const d = p.clone().sub(at);
      const [x, z] = [d.dot(along), d.dot(toward)];
      const k = inPool(x, z);
      const patch = fbm(n, x * 0.7 + seed + 30, z * 0.9 + 12, 2);
      // Dusted with pale ash, so a black salamander shows on it.
      return new THREE.Color().copy(DUST).multiplyScalar(0.75 + patch * 0.5).lerp(MAROON, smoothstep(patch, 0.52, 0.7) * 0.6).lerp(SULFUR, smoothstep(fbm(n, x * 1.4 + seed, z * 1.4 + 50, 2) + 0.35 * Math.exp(-((k - 1.3) ** 2) * 3), 0.62, 0.86) * 0.75);
    };
    const COLS = 34;
    const xAt = (i: number) => (i / COLS - 0.5) * 2 * HALF;
    const height = (x: number, z: number) => {
      const k = inPool(x, z);
      return k < 1 ? -0.25 : 0.42 * Math.exp(-(((k - 1.16) / 0.13) ** 2)) + (z > edge(x) - 0.5 ? -0.12 : 0) + (n(x * 1.9 + seed, z * 1.9) - 0.5) * 0.08;
    };
    rock.sheet(COLS, 12, (i, j) => { const x = xAt(i); const z = lerp(-4, edge(x), j / 12); return place(x, height(x, z), z); }, topPaint, rnd);
    const BEDS: [number, number][] = [[0, -0.12], [0.1, -0.75], [-0.55, -0.95], [-0.35, -1.7], [-1.3, -1.95], [-1.15, -2.9], [-2.4, -3.3], [-3.6, -5], [-6.6, -8.5]];
    rock.sheet(COLS, BEDS.length - 1, (i, j) => {
      const x = xAt(i);
      const [back, down] = BEDS[j];
      const k = end(x);
      const jut = j ? (n(x * 1.1 + j * 5 + seed, j * 3 + 2) - 0.5) * 0.8 : 0;
      return place(x * (1 - 0.035 * j), down * (0.55 + 0.45 * k) - (j > 5 ? n(x * 1.6 + seed, j) * 1.6 * k : 0), edge(x) + back * k + jut * k);
    }, beds, rnd);
    for (let i = 0; i < 9; i++) {
      const x = -8 + i * 2 + rnd();
      const [z, long, r] = [edge(x) - 1.9 - rnd() * 1.6, 1.3 + rnd() * 2.4, 0.35 + rnd() * 0.35];
      const tip = place(x + 0.1, -2.7 - long, z - 0.3);
      for (let k = 0; k < 5; k++) {
        const p = (q: number) => place(x + Math.cos((q / 5) * TAU) * r, -2.4, z + Math.sin((q / 5) * TAU) * r);
        rock.tri(p(k), tip, p(k + 1), beds);
      }
    }
    // Boulders against the wall and at the far end, off the path a salamander walks.
    for (const [x, z, r] of [[-9.6, 1.2, 1.1], [-2.6, 0.1, 0.9], [-1.3, -0.3, 0.6], [3.6, -0.4, 0.8], [8.9, 0.6, 1.2], [9.8, 1.9, 0.7], [-9.2, 4.2, 0.6]]) rock.boulder(place(x, r * 0.28, z), r, beds, rnd);
    const rimPts = Array.from({ length: 22 }, (_, i) => place(pool.x + Math.cos((i / 22) * TAU) * pool.r * 1.27, 0.03, pool.z + Math.sin((i / 22) * TAU) * pool.r * 1.02));
    lava.pool(place(pool.x, 0.05, pool.z), rimPts, 0.9);
    glow(place(pool.x, 1.5, pool.z), 1.35, 8.5, 8);
    // It's fed from a crack in the wall behind, and spills over the front in a thread.
    const feed = Array.from({ length: 7 }, (_, i) => place(pool.x + 0.2 * Math.sin(i * 1.4), 3.2 - i * 0.52, -0.5 + i * 0.32));
    lava.run(feed, () => along, (t) => 0.5 + t * 0.5, () => 2.4, () => 0.95);
    const lip = edge(pool.x);
    const spill = [place(pool.x, 0.1, pool.z + pool.r * 0.8), ...Array.from({ length: 18 }, (_, i) => { const t = i / 17; return place(pool.x + 0.25 * Math.sin(i * 0.7), 0.42 - 0.4 * t - (y - LAKE) * t ** 1.5, lip + 0.35 + 0.8 * Math.sqrt(t)); })];
    lava.run(spill, () => along, (t) => 1.5 - 0.7 * smoothstep(t, 0, 0.3), (t) => 1.6 + 4 * t, (t) => 0.95 - 0.2 * t);
    glow(spill[5].clone().addScaledVector(toward, 0.8), 0.6, 6);
    glow(spill[18].clone().add(vec(0, 0.6, 0)), 0.7, 7, 6);
    ledges.push({ at, along, toward, walk: { x0: -0.2, x1: 7.4, z0: 1.7, z1: 3.9 }, pool });
  }

  return { rock: rock.bake(), lava: lava.geometry(), ledges, halos, summit: vec(cone.x, SUMMIT_Y - 1, cone.z) };
}
