import * as THREE from 'three';
import { canvas, seeded } from './scenery';
import { BLUE, GREEN, IVORY, ORANGE, PURPLE, RED, YELLOW, bake, brick, part, plastic } from './toys';

/**
 * Toybox's toy fairground (2026-12-26, the theme pass): lit up at sunset out in the sea of toys, one side of it behind
 * the board from each of the camera's four turns. Two Ferris wheels, two carousels, a castle over a little town, marble
 * runs, rocking horses, and jacks-in-the-box that pop up now and then. Every animal here is a toy one.
 *
 * Everything still is one mesh, and everything that repeats (cabins, horses, marbles) is one instanced mesh for all four sides.
 */

/** How far out the fair stands, from the middle of the board: in front of the walls, up the screen from any board. */
const OUT = 90;
const LAMP = 0xffd98a;

const WHEEL_SIZE = 2.7;
const WHEEL_R = 5;
const HUB_Y = 7.4;
const CABINS = 8;
const WHEEL_SPEED = 0.16;
const CAROUSEL_SIZE = 2.5;
const HORSES = 6;
const CAROUSEL_SPEED = 0.38;
const RUN_SIZE = 2.5;
const RUN_TURNS = 4;
const RUN_HEIGHT = 9;
const RUN_R = 2.4;
const MARBLES = 5;
const MARBLE_TIME = 11;
/** A jack-in-the-box: seconds between its pops, and how long it stays up. */
const JACK_EVERY = 21;
const JACK_UP = 5;

type Kind = 'wheel' | 'carousel' | 'castle' | 'run' | 'jack' | 'rocker';

/** What stands behind the board from each turn, by how far left or right of its middle. The first is the opening view. */
const SIDES: [Kind, number][][] = [
  [['wheel', -41], ['jack', -20], ['castle', 0], ['rocker', 20], ['carousel', 42]],
  [['run', -40], ['rocker', -21], ['castle', 0], ['jack', 21], ['wheel', 42]],
  [['carousel', -42], ['jack', -20], ['castle', 0], ['rocker', 20], ['run', 40]],
  [['wheel', -41], ['rocker', -20], ['castle', 0], ['jack', 21], ['carousel', 42]],
];

type Haze = <M extends THREE.Material>(mat: M) => M;

const UP = new THREE.Vector3(0, 1, 0);

/** A round bar from one point to another. */
function rod(from: number[], to: number[], r: number, color: number, sides = 7): THREE.Mesh {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const along = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, along.length(), sides), plastic(color));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, along.normalize());
  return mesh;
}

const block = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => part(new THREE.BoxGeometry(w, h, d), plastic(color), y + h / 2, x, z);

/** The wheel's frame, which stays still: two pairs of legs, long enough to sink into the toys, and the axle. */
function wheelStand(): THREE.Group {
  const g = new THREE.Group();
  for (const z of [-1.35, 1.35]) {
    for (const x of [-1, 1]) g.add(rod([0, HUB_Y, z], [x * 4, -3, z * 1.25], 0.24, RED));
    g.add(rod([-2.4, 1.2, z * 1.12], [2.4, 1.2, z * 1.12], 0.14, IVORY));
  }
  g.add(rod([0, HUB_Y, -1.6], [0, HUB_Y, 1.6], 0.42, YELLOW, 14));
  const step = brick(6, 0.7, 4, BLUE, true);
  g.add(step);
  return g;
}

/** What turns, round its own middle: two rims, their spokes, and a bar across for each cabin. */
function wheelRotor(): THREE.Group {
  const g = new THREE.Group();
  for (const z of [-0.85, 0.85]) {
    for (const [r, tube, color] of [[WHEEL_R, 0.17, RED], [WHEEL_R * 0.62, 0.1, YELLOW]] as const) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 48), plastic(color));
      rim.position.z = z;
      g.add(rim);
    }
    for (let i = 0; i < CABINS; i++) {
      const a = (i / CABINS) * Math.PI * 2;
      g.add(rod([0, 0, z], [Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, z], 0.1, IVORY, 6));
    }
  }
  for (let i = 0; i < CABINS; i++) {
    const a = (i / CABINS) * Math.PI * 2;
    g.add(rod([Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, -1], [Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 1], 0.1, IVORY, 6));
  }
  return g;
}

/** A cabin hanging from its bar: a round tub under a pointed roof. White, for each one's own color to tint. */
function cabin(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.72, 0.55, 0.7, 12), plastic(0xffffff), -1.25));
  g.add(part(new THREE.ConeGeometry(0.85, 0.55, 12), plastic(0xffffff), -0.1));
  for (const x of [-0.55, 0.55]) g.add(rod([x, -1, 0], [x, -0.3, 0], 0.06, IVORY, 5));
  return g;
}

function carouselStand(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(4.6, 4.9, 4, 28), plastic(BLUE), -1.7));
  g.add(part(new THREE.CylinderGeometry(4.4, 4.6, 0.3, 28), plastic(IVORY), 0.45));
  return g;
}

/** What turns: the striped canopy and its hanging edge, the drum in the middle, and the horses' poles. */
function carouselRotor(): THREE.Group {
  const g = new THREE.Group();
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    const [from, wide] = [(i / stripes) * Math.PI * 2, (Math.PI * 2) / stripes];
    const color = plastic(i % 2 ? IVORY : RED);
    g.add(part(new THREE.CylinderGeometry(0.5, 4.8, 1.9, 3, 1, true, from, wide), color, 7));
    g.add(part(new THREE.CylinderGeometry(4.8, 4.75, 0.7, 3, 1, true, from, wide), plastic(i % 2 ? YELLOW : BLUE), 5.72));
  }
  g.add(part(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 14), plastic(YELLOW), 8.1));
  g.add(part(new THREE.SphereGeometry(0.45, 12, 8), plastic(YELLOW), 8.6));
  g.add(part(new THREE.CylinderGeometry(1.25, 1.25, 5, 12), plastic(YELLOW), 3.1));
  g.add(part(new THREE.CylinderGeometry(1.32, 1.32, 1.2, 12), plastic(PURPLE), 3));
  for (let i = 0; i < HORSES; i++) {
    const a = (i / HORSES) * Math.PI * 2;
    g.add(rod([Math.cos(a) * 3.3, 0.5, Math.sin(a) * 3.3], [Math.cos(a) * 3.3, 5.8, Math.sin(a) * 3.3], 0.07, YELLOW, 6));
  }
  return g;
}

/** A painted wooden horse, facing +x, its belly at 0. Pale, for each one's own color to tint. */
function horse(): THREE.Group {
  const g = new THREE.Group();
  const [coat, mane, tack] = [0xffffff, 0x9a5a3a, RED];
  const body = part(new THREE.SphereGeometry(0.5, 12, 8), plastic(coat), 0.35);
  body.scale.set(1.5, 0.8, 0.72);
  const neck = rod([0.5, 0.45, 0], [0.92, 1.2, 0], 0.24, coat, 9);
  const head = part(new THREE.SphereGeometry(0.27, 10, 7), plastic(coat), 1.2, 1.12);
  head.scale.set(1.5, 0.85, 0.8);
  head.rotation.z = -0.45;
  const saddle = part(new THREE.CylinderGeometry(0.42, 0.42, 0.62, 12, 1, false, 0, Math.PI), plastic(tack), 0.4, -0.05);
  saddle.rotation.set(0, 0, Math.PI / 2);
  g.add(body, neck, head, saddle);
  g.add(rod([0.36, 0.72, 0], [0.8, 1.45, 0], 0.13, mane, 6), rod([-0.68, 0.5, 0], [-1.12, 0.02, 0], 0.13, mane, 6));
  for (const z of [-0.13, 0.13]) g.add(part(new THREE.ConeGeometry(0.08, 0.22, 6), plastic(coat), 1.5, 0.98, z));
  // Galloping: forelegs reaching, hind legs back.
  for (const z of [-0.2, 0.2]) {
    g.add(rod([0.48, 0.2, z], [0.86 + z, -0.45, z], 0.1, coat, 6), rod([-0.48, 0.2, z], [-0.84 + z, -0.48, z], 0.1, coat, 6));
    g.add(part(new THREE.SphereGeometry(0.12, 6, 5), plastic(mane), -0.47, 0.86 + z, z), part(new THREE.SphereGeometry(0.12, 6, 5), plastic(mane), -0.5, -0.84 + z, z));
  }
  return g;
}

/** The same horse on two rockers, turning about the floor under it. */
function rocker(): THREE.Group {
  const g = new THREE.Group();
  const ride = horse();
  ride.position.y = 1;
  g.add(ride);
  for (const z of [-0.34, 0.34]) {
    const curve = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.1, 6, 18, 1.24), plastic(BLUE));
    curve.rotation.z = -Math.PI / 2 - 0.62;
    curve.position.set(0, 2.62, z);
    g.add(curve);
  }
  for (const x of [-0.8, 0.8]) g.add(rod([x, 0.18, -0.4], [x, 0.18, 0.4], 0.08, YELLOW, 6));
  return g;
}

/** A pane of lamplight: faces +z, kept apart from the plastic so it can glow. */
interface Panes {
  add(x: number, y: number, z: number, w: number, h: number): void;
}

/** A round tower of the castle, with a pointed roof, a flag and lit slits. */
function castleTower(g: THREE.Group, panes: Panes, x: number, z: number, r: number, h: number, roof: number): void {
  g.add(part(new THREE.CylinderGeometry(r, r * 1.05, h + 4, 14), plastic(IVORY), h / 2 - 2, x, z));
  g.add(part(new THREE.CylinderGeometry(r * 1.16, r * 1.16, 0.45, 14), plastic(YELLOW), h, x, z));
  g.add(part(new THREE.ConeGeometry(r * 1.3, r * 2.2, 14), plastic(roof), h + 0.2 + r * 1.1, x, z));
  const tip = h + 0.2 + r * 2.2;
  g.add(rod([x, tip - 0.1, z], [x, tip + 1.1, z], 0.05, IVORY, 5), block(0.8, 0.42, 0.05, YELLOW, x + 0.42, tip + 0.66, z));
  for (let y = 1.6; y < h - 0.8; y += 1.7) panes.add(x, y, z + r * 1.04, 0.34, 0.7);
}

/** The castle, and the little town at its foot with a light in every window. */
function castle(panes: Panes): THREE.Group {
  const g = new THREE.Group();
  g.add(block(7, 8, 1, 0xf6e2d6, 0, -4, -1.6), block(4, 11, 2.6, 0xfbeee0, 0, -4, -2.4));
  for (let i = 0; i < 7; i++) if (Math.abs(i - 3) > 0) g.add(block(0.55, 0.55, 1, 0xf6e2d6, i - 3, 4, -1.6));
  for (let i = 0; i < 4; i++) g.add(block(0.55, 0.55, 2.6, 0xfbeee0, i * 1.1 - 1.65, 7, -2.4));
  castleTower(g, panes, -3.7, -1.5, 1, 5.6, BLUE);
  castleTower(g, panes, 3.7, -1.5, 1, 5.6, BLUE);
  castleTower(g, panes, 0, -3.4, 1.15, 8.6, RED);
  for (const x of [-1.1, 0, 1.1]) panes.add(x, 5.2, -1.08, 0.42, 0.8);
  // The gate, lit from inside: a door with a round head.
  g.add(part(new THREE.CylinderGeometry(1.05, 1.05, 0.2, 18).rotateX(Math.PI / 2), plastic(ORANGE), 2, 0, -1.08), block(2.1, 6, 0.2, ORANGE, 0, -4, -1.08));
  panes.add(0, 1.2, -0.94, 1.3, 1.9);
  // Houses in two rows, the front one lower.
  const rnd = seeded(41);
  const walls = [BLUE, YELLOW, GREEN, ORANGE, RED, PURPLE, IVORY];
  const roofs = [RED, BLUE, PURPLE, IVORY];
  [[-4.7, 0.6], [-2.7, 1], [2.5, 0.9], [4.6, 0.5], [-3.7, 2.6], [-1.5, 3], [0.6, 2.8], [2.9, 2.7]].forEach(([x, z], i) => {
    const [w, h] = [1.35 + rnd() * 0.35, 1.2 + rnd() * 0.9 - (z > 2 ? 0.5 : 0)];
    g.add(block(w, h + 4, 1.3, walls[i % walls.length], x, -4, z));
    const roof = part(new THREE.CylinderGeometry(0.01, w * 0.82, 0.85, 4), plastic(roofs[i % roofs.length]), h + 0.42, x, z);
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    for (const side of [-0.24, 0.24]) panes.add(x + side * w, h - 0.5, z + 0.67, 0.3, 0.42);
  });
  return g;
}

/** Where a marble is on its way down the run, `t` from 0 at the top to 1. */
export function runAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = t * RUN_TURNS * Math.PI * 2;
  return out.set(Math.cos(a) * RUN_R, RUN_HEIGHT * (1 - t) + 0.6, Math.sin(a) * RUN_R);
}

/** The marble run: an open chute winding down round a brick post, into a tray. */
function marbleRun(): THREE.Group {
  const g = new THREE.Group();
  const steps = 96;
  const lip = 6;
  const positions: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    runAt(i / steps, p);
    const [ux, uz] = [p.x / RUN_R, p.z / RUN_R];
    for (let k = 0; k <= lip; k++) {
      const a = Math.PI * (1 + k / lip);
      const [side, y] = [Math.cos(a) * 0.55, Math.sin(a) * 0.45 + 0.15];
      positions.push(p.x + ux * side, p.y + y, p.z + uz * side);
      if (i < steps && k < lip) {
        const at = i * (lip + 1) + k;
        index.push(at, at + 1, at + lip + 1, at + 1, at + lip + 2, at + lip + 1);
      }
    }
  }
  const chute = new THREE.BufferGeometry();
  chute.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  chute.setIndex(index);
  chute.computeVertexNormals();
  g.add(new THREE.Mesh(chute, plastic(BLUE)));
  const colors = [RED, YELLOW, GREEN, ORANGE];
  for (let i = 0; i < 12; i++) g.add(block(1.1, 0.9, 1.1, colors[i % 4], 0, i * 0.9 - 0.6, 0));
  g.add(part(new THREE.SphereGeometry(0.75, 14, 10), plastic(PURPLE), RUN_HEIGHT + 1.7));
  // Arms holding the chute off the post, one each half turn.
  for (let i = 0; i <= RUN_TURNS * 2; i++) {
    runAt(i / (RUN_TURNS * 2), p);
    g.add(rod([0, p.y - 0.4, 0], [p.x, p.y - 0.4, p.z], 0.13, IVORY, 6));
  }
  g.add(part(new THREE.CylinderGeometry(3.6, 3.4, 4, 24), plastic(YELLOW), -1.7));
  return g;
}

/** The jack's box, open at the top: its lid and its jack move on their own. */
function jackBox(): THREE.Group {
  const g = new THREE.Group();
  for (const [x, z, w, d, color] of [[0, 1, 2.2, 0.2, RED], [0, -1, 2.2, 0.2, RED], [1, 0, 0.2, 2.2, BLUE], [-1, 0, 0.2, 2.2, BLUE]]) g.add(block(w, 4, d, color, x, -2, z));
  g.add(part(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 18).rotateX(Math.PI / 2), plastic(YELLOW), 1, 0, 1.11));
  g.add(rod([1.1, 1, 0], [1.6, 1, 0], 0.09, IVORY), rod([1.6, 1, 0], [1.6, 1.6, 0], 0.09, IVORY), part(new THREE.SphereGeometry(0.18, 8, 6), plastic(YELLOW), 1.65, 1.6));
  return g;
}

function jackLid(): THREE.Group {
  const g = new THREE.Group();
  g.add(block(2.3, 0.16, 2.3, YELLOW, 0, 0, 1.1));
  return g;
}

/** The jack: a coiled spring, a ruff, a round head and a floppy three-pointed hat with bells. Its foot is at 0. */
function jack(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const coil = part(new THREE.TorusGeometry(0.5, 0.11, 6, 16), plastic(i % 2 ? YELLOW : GREEN), 0.2 + i * 0.36);
    coil.rotation.x = Math.PI / 2;
    g.add(coil);
  }
  g.add(part(new THREE.CylinderGeometry(0.35, 1, 0.35, 14), plastic(PURPLE), 2.4));
  g.add(part(new THREE.SphereGeometry(0.68, 16, 12), plastic(0xf6d3b4), 3.05));
  g.add(part(new THREE.SphereGeometry(0.16, 8, 6), plastic(RED), 3.05, 0, 0.7));
  for (const x of [-0.24, 0.24]) g.add(part(new THREE.SphereGeometry(0.08, 8, 6), plastic(0x2c2a33), 3.24, x, 0.6));
  g.add(part(new THREE.SphereGeometry(0.7, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), plastic(RED), 3.2));
  for (const [x, y, z, color] of [[-1.15, 3.9, 0, BLUE], [1.15, 3.9, 0, GREEN], [0, 4.5, 0, YELLOW]]) {
    const point = part(new THREE.ConeGeometry(0.34, 1.2, 10), plastic(color), 0);
    point.position.set(x * 0.55, 3.55 + (y - 3.4) * 0.45, z);
    point.quaternion.setFromUnitVectors(UP, new THREE.Vector3(x, y - 3.4, z).normalize());
    g.add(point, part(new THREE.SphereGeometry(0.15, 8, 6), plastic(IVORY), y, x, z));
  }
  return g;
}

/** How far up the jack is, 0 shut in to about 1, springing past it as it pops; and how much its box shakes just before. */
export function jackAt(seconds: number, phase: number): { up: number; shake: number } {
  const t = (((seconds + phase) % JACK_EVERY) + JACK_EVERY) % JACK_EVERY;
  if (t > JACK_EVERY - 1.2) return { up: 0, shake: Math.sin(t * 46) * 0.05 };
  if (t > JACK_UP + 0.8) return { up: 0, shake: 0 };
  if (t > JACK_UP) return { up: 1 - THREE.MathUtils.smoothstep(t, JACK_UP, JACK_UP + 0.8), shake: 0 };
  return { up: 1 - Math.exp(-t * 2.6) * Math.cos(t * 11), shake: 0 };
}

/** A lamp: a small bright heart in a soft warm glow. */
export function lampTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64);
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.2, 'rgba(255, 246, 220, 1)');
  glow.addColorStop(0.32, 'rgba(255, 220, 150, 0.5)');
  glow.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const tint = [0xffffff, 0xf7cf7a, 0xc98f6a, 0xf3b3bd, 0xa9c8ee, 0xe9e2d2];
const cabinTint = [RED, YELLOW, GREEN, BLUE, ORANGE, PURPLE, IVORY, 0xe978a5];

export class Fairground {
  readonly group = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private carousels: THREE.Object3D[] = [];
  private runs: THREE.Matrix4[] = [];
  private jacks: { box: THREE.Object3D; lid: THREE.Object3D; jack: THREE.Object3D; phase: number }[] = [];
  private rockers: THREE.Object3D[] = [];
  private cabins: THREE.InstancedMesh;
  private horses: THREE.InstancedMesh;
  private marbles: THREE.InstancedMesh;
  /** Two sets of bulbs, taking turns to shine, the way a fair's do. */
  private bulbs: [THREE.PointsMaterial, THREE.PointsMaterial];
  private lamp = lampTexture();

  /** `surface` is how high the sea of toys stands at a spot. */
  constructor(surface: (x: number, z: number) => number, haze: Haze) {
    const mat = haze(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555, side: THREE.DoubleSide }));
    this.bulbs = [this.bulbMaterial(5.4), this.bulbMaterial(5.4)];
    const still = new THREE.Group();
    const windows = new THREE.Group();
    const halls: number[] = [];
    const strings: number[][] = [[], []];
    const paneMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });

    const shapes = { wheel: bake(wheelRotor()), carousel: bake(carouselRotor()), rocker: bake(rocker()), box: bake(jackBox()), lid: bake(jackLid()), jack: bake(jack()) };
    const moving = (geom: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(geom, mat);
      parent.add(mesh);
      return mesh;
    };
    const wheelBulbs = this.ringOfBulbs(48, (a) => [Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 1.05]);
    const carouselBulbs = this.ringOfBulbs(32, (a) => [Math.cos(a) * 4.92, 5.95, Math.sin(a) * 4.92]);

    SIDES.forEach((things, side) => {
      const turned = new THREE.Group();
      turned.rotation.y = (side * Math.PI) / 2;
      const spot = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyAxisAngle(UP, turned.rotation.y);
      for (const [kind, x] of things) {
        const at = spot(x, -OUT);
        const place = new THREE.Group();
        place.position.set(at.x, surface(at.x, at.z), at.z);
        place.rotation.y = turned.rotation.y;
        const fixed = place.clone();
        if (kind === 'wheel') {
          // Turned a little, to show it has two sides.
          for (const g of [place, fixed]) {
            g.scale.setScalar(WHEEL_SIZE);
            g.rotation.y += x < 0 ? 0.38 : -0.38;
          }
          fixed.add(wheelStand());
          const rotor = moving(shapes.wheel, place);
          rotor.position.y = HUB_Y;
          rotor.add(...wheelBulbs.map((geom, i) => this.points(geom, this.bulbs[i])));
          this.wheels.push(rotor);
        } else if (kind === 'carousel') {
          for (const g of [place, fixed]) g.scale.setScalar(CAROUSEL_SIZE);
          fixed.add(carouselStand());
          const rotor = moving(shapes.carousel, place);
          rotor.add(...carouselBulbs.map((geom, i) => this.points(geom, this.bulbs[i])));
          this.carousels.push(rotor);
        } else if (kind === 'castle') {
          fixed.scale.setScalar(2.7);
          fixed.add(castle({
            add: (px, py, pz, w, h) => {
              const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paneMat);
              pane.position.set(px, py, pz).multiplyScalar(2.7).applyAxisAngle(UP, turned.rotation.y).add(place.position);
              pane.scale.setScalar(2.7);
              pane.rotation.y = turned.rotation.y;
              windows.add(pane);
              halls.push(...pane.position.toArray());
            },
          }));
        } else if (kind === 'run') {
          for (const g of [place, fixed]) g.scale.setScalar(RUN_SIZE);
          fixed.add(marbleRun());
          place.updateMatrixWorld();
          this.runs.push(place.matrixWorld.clone());
        } else if (kind === 'jack') {
          place.scale.setScalar(2.6);
          place.rotation.y += x < 0 ? 0.35 : -0.35;
          const box = moving(shapes.box, place);
          const lid = moving(shapes.lid, box);
          lid.position.set(0, 2, -1.1);
          this.jacks.push({ box, lid, jack: moving(shapes.jack, box), phase: side * 5 + 9 });
        } else {
          place.scale.setScalar(3.4);
          place.rotation.y += x < 0 ? -0.35 : Math.PI + 0.35;
          this.rockers.push(moving(shapes.rocker, place));
        }
        still.add(fixed);
        this.group.add(place);
      }
      // Strings of bulbs swagged from post to post, in front of it all.
      const posts = [-62, -31, -11, 11, 31, 62].map((x) => {
        const at = spot(x, -OUT + 11);
        return at.setY(surface(at.x, at.z) + 17);
      });
      posts.forEach((top, i) => {
        still.add(rod([top.x, top.y - 24, top.z], top.toArray(), 0.35, IVORY), part(new THREE.SphereGeometry(0.8, 10, 7), plastic(YELLOW), top.y, top.x, top.z));
        if (!i) return;
        const last = posts[i - 1];
        const n = Math.round(top.distanceTo(last) / 2.4);
        let from = last;
        for (let k = 1; k <= n; k++) {
          const p = last.clone().lerp(top, k / n);
          p.y -= 4.4 * (1 - (2 * k / n - 1) ** 2);
          still.add(rod(from.toArray(), p.toArray(), 0.07, 0x5a4468, 3));
          if (k < n) strings[k % 2].push(p.x, p.y - 0.3, p.z);
          from = p;
        }
      });
    });

    const body = new THREE.Mesh(bake(still), mat);
    this.group.add(body);
    // All the windows as one: unlit, so their normals and colors only come along for the ride.
    this.group.add(new THREE.Mesh(bake(windows), new THREE.MeshBasicMaterial({ vertexColors: true })));
    strings.forEach((at, i) => this.group.add(this.points(positions(at), this.bulbs[i])));
    const glow = this.bulbMaterial(13);
    glow.opacity = 0.28;
    this.group.add(this.points(positions(halls), glow));

    this.cabins = this.instanced(cabin(), mat, this.wheels.length * CABINS, (i) => cabinTint[i % cabinTint.length]);
    this.horses = this.instanced(horse(), mat, this.carousels.length * HORSES, (i) => tint[i % tint.length]);
    const marble = new THREE.Group();
    marble.add(part(new THREE.SphereGeometry(0.42, 12, 9), plastic(0xffffff), 0));
    this.marbles = this.instanced(marble, mat, this.runs.length * MARBLES, (i) => [RED, YELLOW, GREEN, 0xffffff, PURPLE][i % 5]);
    // The canvas is far larger than any one side: nothing here is worth testing against the view but the still parts.
    this.group.traverse((o) => (o.frustumCulled = false));
  }

  private bulbMaterial(size: number): THREE.PointsMaterial {
    return new THREE.PointsMaterial({ color: LAMP, map: this.lamp, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  private points(geom: THREE.BufferGeometry, mat: THREE.PointsMaterial): THREE.Points {
    const points = new THREE.Points(geom, mat);
    points.renderOrder = -2;
    return points;
  }

  /** Bulbs round a ring, every other one in each set. */
  private ringOfBulbs(count: number, at: (angle: number) => number[]): THREE.BufferGeometry[] {
    const sets: number[][] = [[], []];
    for (let i = 0; i < count; i++) sets[i % 2].push(...at((i / count) * Math.PI * 2));
    return sets.map(positions);
  }

  private instanced(toy: THREE.Group, mat: THREE.Material, count: number, color: (i: number) => number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(bake(toy), mat, count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) mesh.setColorAt(i, c.set(color(i)));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    return mesh;
  }

  update(seconds: number): void {
    this.bulbs.forEach((mat, i) => (mat.opacity = 0.72 + 0.28 * Math.sin(seconds * 2.6 + i * Math.PI)));

    this.wheels.forEach((rotor, w) => {
      const angle = seconds * WHEEL_SPEED * (w % 2 ? -1 : 1);
      rotor.rotation.z = angle;
      const stand = rotor.parent!;
      stand.updateMatrix();
      for (let i = 0; i < CABINS; i++) {
        const a = angle + (i / CABINS) * Math.PI * 2;
        // They hang straight down whichever way the wheel is, swinging a little.
        put.makeRotationZ(Math.sin(seconds * 0.9 + i * 2) * 0.07).setPosition(Math.cos(a) * WHEEL_R, HUB_Y + Math.sin(a) * WHEEL_R, 0);
        this.cabins.setMatrixAt(w * CABINS + i, put.premultiply(stand.matrix));
      }
    });
    this.cabins.instanceMatrix.needsUpdate = true;

    this.carousels.forEach((rotor, c) => {
      const angle = seconds * CAROUSEL_SPEED;
      rotor.rotation.y = -angle;
      const stand = rotor.parent!;
      stand.updateMatrix();
      for (let i = 0; i < HORSES; i++) {
        const a = angle + (i / HORSES) * Math.PI * 2;
        // Facing the way they go, up and down in turn.
        put.makeRotationY(-a - Math.PI / 2).scale(size.setScalar(1.25)).setPosition(Math.cos(a) * 3.3, 1.75 + 0.45 * Math.sin(seconds * 1.7 + i * 2.1), Math.sin(a) * 3.3);
        this.horses.setMatrixAt(c * HORSES + i, put.premultiply(stand.matrix));
      }
    });
    this.horses.instanceMatrix.needsUpdate = true;

    this.runs.forEach((run, r) => {
      for (let i = 0; i < MARBLES; i++) {
        const t = (seconds / MARBLE_TIME + i / MARBLES + r * 0.13) % 1;
        // They start slow at the top.
        put.makeTranslation(runAt(t ** 1.25, spot));
        this.marbles.setMatrixAt(r * MARBLES + i, put.premultiply(run));
      }
    });
    this.marbles.instanceMatrix.needsUpdate = true;

    for (const { box, lid, jack: puppet, phase } of this.jacks) {
      const { up, shake } = jackAt(seconds, phase);
      box.rotation.z = shake;
      lid.rotation.x = -Math.min(1, up * 3) * 1.9;
      puppet.visible = up > 0.02;
      puppet.position.y = up * 1.4 - 0.2;
      puppet.scale.set(1, Math.max(up, 0.05), 1);
      puppet.rotation.z = Math.sin(seconds * 5) * 0.1 * up;
    }
    this.rockers.forEach((r, i) => (r.rotation.z = Math.sin(seconds * 1.9 + i * 1.3) * 0.13));
  }
}

const put = new THREE.Matrix4();
const spot = new THREE.Vector3();
const size = new THREE.Vector3();

function positions(at: number[]): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return geom;
}
