import * as THREE from 'three';
import { Bats } from './bats';
import { CAGE, CAGE_LAMP, DESIGNED_FOR, GALLERIES, LAMPLIGHT, LIFT, PIN, ROCKER, ROD_LONG, SHEAVE, TRACK, TRAIN, TRESTLE, WALL, WATER, WHEEL, buildCage, buildCounterweight, buildPlunger, buildRocker, buildRod, buildShaft, buildSheave, buildTrain, buildWater, buildWheel, type Mineshaft } from './mineshaft';
import { Scenery, seeded } from './scenery';

/**
 * Copperhill Mines' surroundings (world 10; redone 2026-12-27, DESIGN.md *Copperhill Mines, the working mine*): the board hangs
 * in the shaft of a working copper mine. mineshaft.ts builds what stands; here is what moves: ore carts crossing the trestle,
 * the waterwheel and the pump it works, the lift going down into the dark and coming back, the bats (bats.ts), dust, and the
 * glint of raw copper.
 *
 * The lanterns' light is baked into the shaft, so none of it costs a frame anything; only the lift's and the carts' own
 * lanterns light what they pass, in the shader. Everything stays dimmer than the board and below it.
 */

/** The carts: the first this soon, then one train every so often, this long from tunnel to tunnel (seconds). */
export const CART_FIRST = 6;
export const CART_EVERY = 26;
export const CART_TAKES = 9;
/** How far past the walls a train starts and ends, out of sight in its tunnels. */
export const CART_FROM = WALL + 14 + TRAIN.half;
/** A turn of the waterwheel, and a whole trip of the lift: waiting, down, waiting below, up. */
const WHEEL_TURN = 11;
const LIFT_TRIP = 64;
const LIFT_WAITS = 11;
const LIFT_RIDES = 24;
const FLYING = 5;
export const BAT_SIZE = 1.3;
const DUST = 50;
const SPRAY = 14;
const { smoothstep, lerp } = THREE.MathUtils;

/** Where the train's middle is along its wall, `seconds` in; null while there's none. */
export function trainAt(seconds: number): number | null {
  const t = (seconds + CART_EVERY - CART_FIRST) % CART_EVERY;
  return t < CART_TAKES ? lerp(-CART_FROM, CART_FROM, t / CART_TAKES) : null;
}
/** How high the lift's floor is. */
export function cageAt(seconds: number): number {
  const t = seconds % LIFT_TRIP;
  const down = smoothstep(t, LIFT_WAITS, LIFT_WAITS + LIFT_RIDES) - smoothstep(t, LIFT_TRIP - LIFT_RIDES, LIFT_TRIP);
  return lerp(CAGE.landing, CAGE.low, down);
}
/** The pin on the wheel's axle and the rocker it pushes, for the wheel turned by `a` clockwise: the rocker's lean keeps the rod its length. */
export function pumpAt(a: number): { pin: [number, number]; lean: number; top: [number, number] } {
  const pin: [number, number] = [WHEEL.u + Math.sin(a) * PIN.r, WHEEL.y + Math.cos(a) * PIN.r];
  const top = (lean: number): [number, number] => [ROCKER.u + Math.sin(lean) * ROCKER.arm, ROCKER.y + Math.cos(lean) * ROCKER.arm];
  let [lo, hi] = [-1.1, 1.1];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const [u, y] = top(mid);
    if (Math.hypot(u - pin[0], y - pin[1]) < ROD_LONG) lo = mid;
    else hi = mid;
  }
  return { pin, lean: lo, top: top(lo) };
}
/** A flying bat's place at `seconds`: a loop round the shaft over the galleries, clear of everything that stands out from the walls. */
export function batAt(i: number, seconds: number, to = new THREE.Vector3()): THREE.Vector3 {
  const way = i % 2 ? -1 : 1;
  const a = (i / FLYING) * Math.PI * 2 + way * seconds * (0.17 + 0.02 * ((i * 7) % 5));
  const r = 25.7 + Math.sin(seconds * 0.43 + i * 2.1);
  return to.set(Math.cos(a) * r, -17.5 - (i % 3) * 2.2 + 1.5 * Math.sin(seconds * 0.71 + i * 1.7) + 0.6 * Math.sin(seconds * 1.9 + i), Math.sin(a) * r);
}

interface Mote {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  drift: number;
}

export class WorkingsScenery implements Scenery {
  readonly group = new THREE.Group();
  cue?: Scenery['cue'];
  /** The mine: grown with the camera's distance by `frame`. */
  private shaft = new THREE.Group();
  /** A group turned to each wall, for what moves on it. */
  private walls: THREE.Group[] = [];
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 1 },
    /** The lift's lantern and the train's, in the world, and how far they reach in `w`. */
    uLamps: { value: [new THREE.Vector4(0, -999, 0, 1), new THREE.Vector4(0, -999, 0, 1)] },
    uMiddle: { value: new THREE.Vector3() },
  };
  private built: Mineshaft;
  private timber: THREE.ShaderMaterial;
  private train: THREE.Mesh;
  private wheel: THREE.Mesh;
  private rod: THREE.Mesh;
  private rocker: THREE.Mesh;
  private plunger: THREE.Mesh;
  private cage: THREE.Mesh;
  private weight: THREE.Mesh;
  private sheave: THREE.Mesh;
  private ropes: THREE.Mesh[] = [];
  private bats: Bats;
  private glow: THREE.Points;
  private dust: THREE.Points;
  private motes: Mote[] = [];
  private spread = 6;
  private phases: number[];
  private heardTrain = -1;
  private heardLift = -1;
  private at = new THREE.Vector3();
  private next = new THREE.Vector3();

  constructor() {
    this.built = buildShaft();
    this.timber = this.timberMaterial();
    for (let side = 0; side < 4; side++) {
      const g = new THREE.Group();
      g.rotation.y = (-side * Math.PI) / 2;
      this.walls.push(g);
      this.shaft.add(g);
    }
    const still = new THREE.Mesh(this.built.geometry, this.timber);
    this.shaft.add(still);
    const put = (geometry: THREE.BufferGeometry, side: number, u = 0, y = 0, w = 0) => {
      const mesh = new THREE.Mesh(geometry, this.timber);
      mesh.position.set(u, y, w);
      this.walls[side].add(mesh);
      return mesh;
    };
    this.train = put(buildTrain(), TRESTLE);
    this.wheel = put(buildWheel(), WATER, WHEEL.u, WHEEL.y, WHEEL.w - WALL);
    this.rod = put(buildRod(), WATER, 0, 0, PIN.w - WALL);
    this.rocker = put(buildRocker(), WATER, ROCKER.u, ROCKER.y, ROCKER.w - WALL);
    this.plunger = put(buildPlunger(), WATER, 0, 0, ROCKER.w - WALL);
    this.cage = put(buildCage(), LIFT, CAGE.u);
    this.weight = put(buildCounterweight(), LIFT, CAGE.u + SHEAVE.r * 2);
    this.sheave = put(buildSheave(), LIFT, CAGE.u + SHEAVE.r, SHEAVE.y, CAGE.w - WALL);
    const rope = new THREE.BoxGeometry(0.16, 1, 0.16).translate(0, -0.5, 0);
    const hemp = new THREE.MeshBasicMaterial({ color: 0x4d4238 });
    for (const u of [CAGE.u, CAGE.u + SHEAVE.r * 2]) {
      const mesh = new THREE.Mesh(rope, hemp);
      mesh.position.set(u, SHEAVE.y, CAGE.w - WALL);
      this.walls[LIFT].add(mesh);
      this.ropes.push(mesh);
    }
    this.shaft.add(new THREE.Mesh(buildWater(), this.waterMaterial()));

    const { halos, glints, roosts } = this.built;
    this.bats = new Bats(FLYING, roosts.length, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0x7d746c }));
    this.shaft.add(this.bats.group);
    const rnd = seeded(41);
    this.phases = Array.from({ length: halos.length + glints.length + SPRAY }, () => rnd() * 20);
    // Halos, the two moving lanterns, glints, and the spray off the wheel: one set of points.
    this.glow = this.makePoints(halos.length + 2 + glints.length + SPRAY);
    this.shaft.add(this.glow);
    const [pos, size] = [this.glow.geometry.attributes.position, this.glow.geometry.attributes.size];
    halos.forEach((h, i) => (pos.setXYZ(i, h.at.x, h.at.y, h.at.z), size.setX(i, h.size)));
    size.setX(halos.length, 4.2), size.setX(halos.length + 1, 3.8);
    glints.forEach((g, i) => (pos.setXYZ(halos.length + 2 + i, g.x, g.y, g.z), size.setX(halos.length + 2 + i, 0.95)));
    for (let i = 0; i < SPRAY; i++) size.setX(halos.length + 2 + glints.length + i, 0.55);

    this.dust = this.makePoints(DUST);
    for (let i = 0; i < DUST; i++) {
      this.motes.push({ x: 0, y: 0, z: 0, age: 0, life: 10, drift: 0 });
      this.dust.geometry.attributes.size.setX(i, 0.1);
    }
    this.group.add(this.shaft, this.dust);
  }

  /** Lit already by hand (mineshaft.ts): here the grain of the wood, and the light of the lanterns that move. */
  private timberMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      vertexShader: `
attribute vec3 color; attribute vec3 base; attribute vec3 grain;
uniform vec3 uMiddle;
varying vec3 vColor; varying vec3 vBase; varying vec3 vGrain; varying vec3 vPlace;
void main() {
  vColor = color; vBase = base; vGrain = grain;
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
}`,
      fragmentShader: `
uniform vec4 uLamps[2]; uniform vec3 uMiddle; uniform float uHeight;
varying vec3 vColor; varying vec3 vBase; varying vec3 vGrain; varying vec3 vPlace;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float wood = step(0.5, vGrain.z) * step(vGrain.z, 1.5);
  // Long streaks wavering along the timber, and a dark crack here and there.
  float bend = noise(vec2(vGrain.x * 0.16, vGrain.y * 0.7)) * 1.2;
  float streak = 0.6 * noise(vec2(vGrain.x * 0.22, (vGrain.y + bend) * 3.4)) + 0.4 * noise(vec2(vGrain.x * 0.5 + 7.0, (vGrain.y + bend) * 8.0));
  float crack = smoothstep(0.8, 0.9, noise(vec2(vGrain.x * 0.13 + 31.0, (vGrain.y + bend * 0.6) * 4.5)));
  float tone = mix(1.0, (0.68 + 0.62 * streak) * (1.0 - 0.45 * crack), wood);
  float lit = 0.0;
  for (int i = 0; i < 2; i++) {
    float d = distance(vPlace, uLamps[i].xyz) / uLamps[i].w;
    lit += pow(max(0.0, 1.0 - d), 2.0);
  }
  // What rides into a tunnel goes dark with it.
  vec2 out2 = abs(vPlace.xz - uMiddle.xy) / uMiddle.z;
  float inside = 1.0 - smoothstep(${(WALL + 1).toFixed(1)}, ${(WALL + 13).toFixed(1)}, max(out2.x, out2.y));
  float own = step(1.5, vGrain.z);
  vec3 c = mix(vColor + vBase * vec3(${LAMPLIGHT.toArray().map((n) => n.toFixed(3)).join(', ')}) * lit * 0.8, vColor, own) * tone * inside;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    });
  }

  private waterMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute vec4 flow; varying vec4 vFlow;\nvoid main() { vFlow = flow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float uTime; varying vec4 vFlow;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float t = mod(uTime, 600.0) * 6.0;
  float threads = 0.6 * noise(vec2(vFlow.x * 2.6, vFlow.y * 0.32 - t * 0.32)) + 0.4 * noise(vec2(vFlow.x * 6.0 + 9.0, vFlow.y * 0.6 - t * 0.6));
  vec3 c = mix(vec3(0.05, 0.11, 0.12), vec3(0.5, 0.62, 0.6), smoothstep(0.42, 0.8, threads));
  gl_FragColor = vec4(c, vFlow.w * (0.45 + 0.5 * threads) * smoothstep(0.0, 0.25, vFlow.z));
  #include <colorspace_fragment>
}`,
    });
  }

  /** Soft glowing dots, each its own size in the scene's units. */
  private makePoints(count: number): THREE.Points {
    const geo = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['tint', 3], ['size', 1]] as const) geo.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(count * n), n));
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uHeight: this.uniforms.uHeight },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 tint; attribute float size; uniform float uHeight; varying vec3 vTint;
void main() {
  vTint = tint;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * uHeight / -p.z;
  gl_Position = projectionMatrix * p;
}`,
        fragmentShader: `varying vec3 vTint;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float soft = 1.0 - r;
  gl_FragColor = vec4(vTint * (soft * soft * 0.4 + smoothstep(0.34, 0.0, r) * 0.6), 1.0);
  #include <colorspace_fragment>
}`,
      }),
    );
    points.frustumCulled = false;
    return points;
  }

  private respawnMote(m: Mote, rnd: () => number): void {
    // Close beside the board: farther out, they come near the camera and show as blots.
    const a = rnd() * Math.PI * 2;
    const r = this.spread + 1.5 + rnd() * (this.spread * 0.5 + 5);
    [m.x, m.z, m.y] = [Math.cos(a) * r, Math.sin(a) * r, -9 + rnd() * 12];
    m.life = 9 + rnd() * 8;
    m.drift = rnd() * 10;
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.group.position.set(center.x, 0, center.z);
    this.spread = viewSize * 0.5;
    const rnd = seeded(17);
    this.motes.forEach((m, i) => {
      this.respawnMote(m, rnd);
      m.age = (i / this.motes.length) * m.life;
    });
  }

  /** The mine grows with the camera's distance, so it frames every board alike and never comes between. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const look = this.at.set(this.group.position.x, -0.5, this.group.position.z);
    this.shaft.scale.setScalar(Math.max(...views.map((c) => c.position.distanceTo(look))) / DESIGNED_FOR);
  }

  update(seconds: number, dt: number, canvasHeight: number): void {
    const u = this.uniforms;
    u.uTime.value = seconds;
    u.uHeight.value = canvasHeight;
    const size = this.shaft.scale.x;
    u.uMiddle.value.set(this.group.position.x, this.group.position.z, size);
    this.group.updateMatrixWorld();
    this.runTrain(seconds, size);
    this.rideLift(seconds, size);
    this.turnWheel(seconds);
    this.moveBats(seconds);
    this.shine(seconds);
    this.driftDust(seconds, dt);
  }

  /** Light shining from a moving thing's lantern, at `at` in its wall's group. `slot` is which lantern. */
  private carry(slot: number, wall: number, at: THREE.Vector3, reach: number, size: number): void {
    const { halos } = this.built;
    const pos = this.glow.geometry.attributes.position;
    const p = at.applyMatrix4(this.walls[wall].matrix);
    pos.setXYZ(halos.length + slot, p.x, p.y, p.z);
    p.applyMatrix4(this.shaft.matrixWorld);
    this.uniforms.uLamps.value[slot].set(p.x, p.y, p.z, reach * size);
  }

  private runTrain(seconds: number, size: number): void {
    const u = trainAt(seconds);
    this.train.visible = u !== null;
    const tint = this.glow.geometry.attributes.tint;
    const slot = this.built.halos.length + 1;
    if (u === null) {
      this.uniforms.uLamps.value[1].set(0, -9999, 0, 1);
      tint.setXYZ(slot, 0, 0, 0);
      return;
    }
    // A little rattle over the joints.
    this.train.position.set(u, 0.05 * Math.abs(Math.sin(u * 1.9)), 0);
    const [lu, ly, lw] = TRAIN.lamp;
    this.carry(1, TRESTLE, this.at.set(u + lu, TRACK.y + ly, TRACK.w + lw - WALL), 17, size);
    const k = 1 - smoothstep(Math.abs(u + lu), WALL - 1, WALL + 8);
    tint.setXYZ(slot, k, k * 0.62, k * 0.3);
    // Its rumble swells as it comes out of the tunnel, and is heard once for each train.
    const run = Math.floor((seconds - CART_FIRST) / CART_EVERY);
    const into = (seconds - CART_FIRST) % CART_EVERY;
    if (run !== this.heardTrain && into > 2.2 && into < 3.5 && this.cue?.('cart')) this.heardTrain = run;
  }

  private rideLift(seconds: number, size: number): void {
    const y = cageAt(seconds);
    this.cage.position.y = y;
    const swing = SHEAVE.y - 1.5;
    this.weight.position.y = swing - 6 - (y - CAGE.low);
    this.ropes[0].scale.y = SHEAVE.y - y - CAGE.tall - 1.4;
    this.ropes[1].scale.y = SHEAVE.y - this.weight.position.y;
    this.sheave.rotation.z = -(y - CAGE.landing) / -SHEAVE.r;
    this.carry(0, LIFT, this.at.set(CAGE.u + CAGE_LAMP[0], y + CAGE_LAMP[1], CAGE.w - WALL), 15, size);
    const k = lerp(0.25, 1, smoothstep(y, -115, -40));
    this.glow.geometry.attributes.tint.setXYZ(this.built.halos.length, k, k * 0.62, k * 0.3);
    // Its bell is rung before it goes down.
    const trip = Math.floor(seconds / LIFT_TRIP);
    const t = seconds % LIFT_TRIP;
    if (trip !== this.heardLift && t > LIFT_WAITS - 1.6 && t < LIFT_WAITS && this.cue?.('lift')) this.heardLift = trip;
  }

  private turnWheel(seconds: number): void {
    const a = ((seconds % WHEEL_TURN) / WHEEL_TURN) * Math.PI * 2;
    this.wheel.rotation.z = -a;
    const { pin, lean, top } = pumpAt(a);
    this.rod.position.set(pin[0], pin[1], PIN.w - WALL);
    this.rod.rotation.z = Math.atan2(top[1] - pin[1], top[0] - pin[0]);
    this.rocker.rotation.z = -lean;
    this.plunger.position.set(ROCKER.u + Math.cos(lean) * ROCKER.arm, ROCKER.y - Math.sin(lean) * ROCKER.arm, ROCKER.w - WALL);
  }

  private moveBats(seconds: number): void {
    for (let i = 0; i < FLYING; i++) {
      const p = batAt(i, seconds, this.at);
      const q = batAt(i, seconds + 0.05, this.next).sub(p);
      // Banked into its loop.
      this.bats.fly(i, p.x, p.y, p.z, Math.atan2(-q.x, -q.z), Math.atan2(q.y, Math.hypot(q.x, q.z)) * 0.7, i % 2 ? 0.28 : -0.28, BAT_SIZE, seconds + i * 1.7);
    }
    this.built.roosts.forEach(({ at, side }, i) => this.bats.hang(i, at, (-side * Math.PI) / 2, BAT_SIZE * 1.4, 0.05 * Math.sin(seconds * 0.8 + i * 1.9)));
  }

  /** The lanterns flicker, each on its own, the copper glints now and then, and drops fly off the wheel. */
  private shine(seconds: number): void {
    const { halos, glints } = this.built;
    const { tint, position } = this.glow.geometry.attributes;
    halos.forEach((h, i) => {
      const ph = this.phases[i];
      const f = h.power * (0.85 + 0.05 * Math.sin(seconds * 7.3 + ph) + 0.04 * Math.sin(seconds * 13.1 + ph * 2.1) + 0.05 * Math.sin(seconds * 1.7 + ph));
      tint.setXYZ(i, f, f * 0.55, f * 0.22);
    });
    glints.forEach((_, i) => {
      const f = Math.max(0, Math.sin(seconds * 0.9 + this.phases[halos.length + i] * 3)) ** 24;
      tint.setXYZ(halos.length + 2 + i, f, f * 0.72, f * 0.48);
    });
    const first = halos.length + 2 + glints.length;
    const foot = GALLERIES[0].y + 1.4;
    for (let i = 0; i < SPRAY; i++) {
      const ph = this.phases[halos.length + glints.length + i];
      const t = (seconds * 0.8 + ph) % 1;
      const from = WHEEL.y - WHEEL.r * 0.55;
      const u2 = WHEEL.u + WHEEL.r * 0.75 - t * 2 + Math.sin(ph * 9) * 1.4;
      this.at.set(u2, lerp(from, foot, t * t), WHEEL.w + Math.sin(ph * 5) * 1.5 - WALL).applyMatrix4(this.walls[WATER].matrix);
      position.setXYZ(first + i, this.at.x, this.at.y, this.at.z);
      const f = 0.5 * Math.sin(t * Math.PI);
      tint.setXYZ(first + i, f * 0.6, f * 0.8, f * 0.85);
    }
    position.needsUpdate = tint.needsUpdate = true;
  }

  /** Dust drifting up past the board, fading in and out. */
  private driftDust(seconds: number, dt: number): void {
    const { position, tint } = this.dust.geometry.attributes;
    for (const [i, m] of this.motes.entries()) {
      m.age += dt;
      if (m.age > m.life) {
        this.respawnMote(m, Math.random);
        m.age = 0;
      }
      position.setXYZ(i, m.x + Math.sin(seconds * 0.3 + m.drift) * 0.6, m.y + m.age * 0.18, m.z + Math.cos(seconds * 0.25 + m.drift) * 0.6);
      const f = Math.sin((m.age / m.life) * Math.PI) * 0.4;
      tint.setXYZ(i, f, 0.86 * f, 0.62 * f);
    }
    position.needsUpdate = tint.needsUpdate = true;
  }
}
