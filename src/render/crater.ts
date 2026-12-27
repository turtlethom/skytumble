import * as THREE from 'three';
import { Salamanders } from './salamander';
import { Scenery, fbm, noise2, seeded } from './scenery';
import { DESIGNED_FOR, LAKE, SUMMIT_Y, WALL, Volcano, buildVolcano } from './volcano';

/**
 * Cinderfall's surroundings (world 9; redone 2026-12-27, DESIGN.md *Cinderfall, the waking volcano*): the board hangs inside
 * a live crater. volcano.ts builds its rock, its lava and the ledges; here is what moves: the cone erupting now and then, the
 * lake far below with its shifting glowing cracks, the ash cloud over the rim with a flicker of lightning, smoke and sparks,
 * and the salamanders (salamander.ts).
 *
 * The lake and everything near the board stays dim, so the board's own lava is the brightest. If it runs slowly, cut the
 * smoke first (big see-through quads), then the sparks.
 */

/** An eruption: the first this soon, then one every so often, this long (seconds). */
const ERUPT_FIRST = 9;
const ERUPT_EVERY = 32;
export const ERUPT_LASTS = 7;
/** Rocks thrown in one, each with a tail of this many embers. */
const BOMBS = 60;
const TAIL = 4;
const TAIL_GAP = 0.055;
const GRAVITY = 9;
/** Lightning in the ash cloud: how often, and how long a flicker lasts. */
const BOLT_EVERY = 13;
export const BOLT_LASTS = 0.9;
/** Its thunder follows this long after, give or take: never so late that the next flash comes first. */
const THUNDER_AFTER = [1.1, 2.3];
const SPARKS = 60;
const SMOKE = 16;
const PLUME = 20;
const { smoothstep, lerp } = THREE.MathUtils;

/** How strongly the cone erupts `t` seconds into one (0 to 1): a rumble of light, the burst, two weaker heaves, and out. */
export function eruption(t: number): number {
  if (t <= 0 || t >= ERUPT_LASTS) return 0;
  const heave = (at: number, rise: number, fall: number) => (t < at ? smoothstep(t, at - rise, at) : Math.exp(-(t - at) / fall));
  return Math.min(1, heave(0.9, 0.9, 1.5) + 0.55 * heave(3, 0.4, 0.8) * smoothstep(t, 2.4, 2.7) + 0.4 * heave(4.6, 0.4, 0.8) * smoothstep(t, 4, 4.3)) * (1 - smoothstep(t, ERUPT_LASTS - 1.5, ERUPT_LASTS));
}

/** How bright a stroke of lightning is `t` seconds in: up, a dip, a softer second glow, and gone. Slow enough never to strobe. */
export function flicker(t: number): number {
  if (t <= 0 || t >= BOLT_LASTS) return 0;
  return smoothstep(t, 0, 0.07) * (1 - smoothstep(t, 0.1, 0.42)) + 0.5 * smoothstep(t, 0.36, 0.52) * (1 - smoothstep(t, 0.55, BOLT_LASTS));
}

const NOISE_SIZE = 256;
/** What lava, crust and cloud are painted from, repeating: red the cracks between plates of crust, green each plate's own shade, blue soft clouds, alpha fine grain. */
function patterns(): THREE.DataTexture {
  const N = NOISE_SIZE;
  const data = new Uint8Array(N * N * 4);
  const rnd = seeded(61);
  const CELLS = 9;
  const seeds = Array.from({ length: CELLS * CELLS }, () => [rnd(), rnd(), rnd()]);
  // Soft noise that wraps: two copies faded into each other.
  const soft = noise2(17);
  const wrap = (x: number, y: number, scale: number, octaves: number) => {
    const at = (a: number, b: number) => fbm(soft, a * scale + 5, b * scale + 5, octaves);
    const [u, v] = [x / N, y / N];
    return lerp(lerp(at(u, v), at(u - 1, v), u), lerp(at(u, v - 1), at(u - 1, v - 1), u), v);
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const [px, py] = [(x / N) * CELLS, (y / N) * CELLS];
      const [cx, cy] = [Math.floor(px), Math.floor(py)];
      let [near, next, shade] = [9, 9, 0];
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const s = seeds[((cy + j + CELLS) % CELLS) * CELLS + ((cx + i + CELLS) % CELLS)];
          const d = Math.hypot(cx + i + s[0] - px, cy + j + s[1] - py);
          if (d < near) [next, near, shade] = [near, d, s[2]];
          else if (d < next) next = d;
        }
      const k = (y * N + x) * 4;
      data[k] = 255 * Math.max(0, 1 - (next - near) * 2.2);
      data[k + 1] = 255 * shade;
      data[k + 2] = 255 * Math.min(1, Math.max(0, (wrap(x, y, 6, 4) - 0.5) * 1.9 + 0.5));
      data[k + 3] = 255 * wrap(x, y, 24, 2);
    }
  const tex = new THREE.DataTexture(data, N, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** From a dull crust through red and orange to pale yellow. */
const RAMP = `
vec3 lavaColor(float h) {
  vec3 c = mix(vec3(0.035, 0.012, 0.01), vec3(0.42, 0.035, 0.008), smoothstep(0.05, 0.36, h));
  c = mix(c, vec3(1.0, 0.2, 0.02), smoothstep(0.32, 0.62, h));
  c = mix(c, vec3(1.0, 0.52, 0.09), smoothstep(0.6, 0.84, h));
  return mix(c, vec3(1.0, 0.83, 0.38), smoothstep(0.84, 1.08, h));
}`;

/** Soft round things facing the camera, one draw for them all: glowing (added to what's behind) or smoke. */
class Billows {
  readonly mesh: THREE.Mesh;
  private place: Float32Array;
  private tint: Float32Array;
  private geo = new THREE.InstancedBufferGeometry();

  constructor(count: number, smoky: boolean, map: THREE.Texture) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo.instanceCount = count;
    this.place = new Float32Array(count * 4);
    this.tint = new Float32Array(count * 4);
    this.geo.setAttribute('place', new THREE.InstancedBufferAttribute(this.place, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('tint', new THREE.InstancedBufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: smoky ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: { uMap: { value: map } },
        vertexShader: `
attribute vec4 place; attribute vec4 tint;
varying vec2 vAt; varying vec4 vTint; varying float vTurn;
void main() {
  vAt = position.xy; vTint = tint; vTurn = place.x * 0.13 + place.z * 0.17;
  vec4 middle = modelViewMatrix * vec4(place.xyz, 1.0);
  float size = place.w * length(modelMatrix[0].xyz);
  gl_Position = tint.a <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * (middle + vec4(position.xy * size, 0.0, 0.0));
}`,
        fragmentShader: `
uniform sampler2D uMap;
varying vec2 vAt; varying vec4 vTint; varying float vTurn;
void main() {
  float r = length(vAt);
  if (r > 1.0) discard;
  ${smoky
    ? `float lump = texture2D(uMap, vAt * 0.16 + vTurn).b;
  float a = vTint.a * smoothstep(1.0, 0.25, r + (lump - 0.5) * 0.9);
  gl_FragColor = vec4(vTint.rgb * (0.7 + 0.6 * lump), a);`
    : `float soft = 1.0 - r;
  gl_FragColor = vec4(vTint.rgb, vTint.a * (soft * soft * 0.55 + smoothstep(0.45, 0.0, r) * 0.45));`}
  #include <colorspace_fragment>
}`,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  set(i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number): void {
    const k = i * 4;
    this.place[k] = x;
    this.place[k + 1] = y;
    this.place[k + 2] = z;
    this.place[k + 3] = size;
    this.tint[k] = r;
    this.tint[k + 1] = g;
    this.tint[k + 2] = b;
    this.tint[k + 3] = a;
  }
  sent(): void {
    this.geo.attributes.place.needsUpdate = true;
    this.geo.attributes.tint.needsUpdate = true;
  }
}

/** A thrown rock: which way, how fast, when in the eruption. */
interface Bomb {
  vx: number;
  vy: number;
  vz: number;
  at: number;
  size: number;
}

export class CraterScenery implements Scenery {
  readonly group = new THREE.Group();
  cue?: (sound: string, into?: number) => boolean;
  /** The last eruption and the last flash heard. */
  private boomed = -1;
  private thundered = -1;
  /** The whole crater, sized to the camera's distance. */
  private crater = new THREE.Group();
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 1 },
    uPattern: { value: patterns() },
    uErupt: { value: 0 },
    uSummit: { value: new THREE.Vector3() },
    /** The lightning: its bearing round the crater, and how bright. */
    uBolt: { value: new THREE.Vector2() },
  };
  private volcano: Volcano;
  private salamanders: Salamanders;
  private glows: Billows;
  private smoke: Billows;
  private bombs: Bomb[] = [];
  private sparks: { a: number; r: number; y: number; rise: number; life: number; phase: number }[] = [];
  private puffs: { a: number; r: number; life: number; phase: number }[] = [];
  private bolt: THREE.Mesh;
  private boltShape = new THREE.BufferGeometry();
  private struck = -1;
  private at = new THREE.Vector3();

  constructor() {
    this.volcano = buildVolcano();
    const { rock, lava, ledges, halos, summit } = this.volcano;
    this.uniforms.uSummit.value.copy(summit);
    this.salamanders = new Salamanders(ledges, 6.6);
    this.glows = new Billows(halos.length + SPARKS + BOMBS * (TAIL + 1), false, this.uniforms.uPattern.value);
    this.smoke = new Billows(SMOKE + PLUME, true, this.uniforms.uPattern.value);
    this.bolt = new THREE.Mesh(this.boltShape, new THREE.MeshBasicMaterial({ color: 0xffd9c4, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    const sky = this.makeSky();
    const lake = this.makeLake();
    this.crater.add(sky, this.bolt, new THREE.Mesh(rock, this.rockMaterial()), lake, new THREE.Mesh(lava, this.lavaMaterial()), this.salamanders.group, this.smoke.mesh, this.glows.mesh);
    [sky, this.bolt].forEach((m, i) => (m.renderOrder = i - 5));
    this.smoke.mesh.renderOrder = 2;
    this.glows.mesh.renderOrder = 3;
    this.group.add(this.crater);
    const rnd = seeded(9);
    for (let i = 0; i < SPARKS; i++) this.sparks.push({ a: rnd() * 6.28, r: 9 + rnd() * 30, y: LAKE + rnd() * 6, rise: 3 + rnd() * 3, life: 7 + rnd() * 5, phase: rnd() * 60 });
    for (let i = 0; i < SMOKE; i++) this.puffs.push({ a: rnd() * 6.28, r: 24 + rnd() * 20, life: 18 + rnd() * 10, phase: rnd() * 60 });
    for (let i = 0; i < BOMBS; i++) {
      const a = rnd() * 6.28;
      const out = 1 + rnd() * 7;
      this.bombs.push({ vx: Math.cos(a) * out, vy: 9 + rnd() * 8.5, vz: Math.sin(a) * out, at: 0.5 + [0, 0, 0, 2.2, 3.8][i % 5] + rnd() * 0.9, size: 0.34 + rnd() * 0.5 });
    }
  }

  place(center: THREE.Vector3): void {
    this.group.position.set(center.x, 0, center.z);
  }

  /** The crater grows with the camera's distance, so it frames every board alike and never comes between. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const look = this.at.set(this.group.position.x, -0.5, this.group.position.z);
    this.crater.scale.setScalar(Math.max(...views.map((c) => c.position.distanceTo(look))) / DESIGNED_FOR);
  }

  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void {
    const u = this.uniforms;
    u.uTime.value = seconds;
    u.uHeight.value = canvasHeight;
    const into = (seconds + ERUPT_EVERY - ERUPT_FIRST) % ERUPT_EVERY;
    u.uErupt.value = eruption(into);
    this.boom(seconds, into);
    this.salamanders.update(seconds, dt);
    this.moveGlows(seconds, into);
    this.moveSmoke(seconds, into);
    this.strike(seconds, camera);
  }

  /** The halos breathe, sparks drift up off the lake, and rocks fly out of the cone, each trailing embers. */
  private moveGlows(seconds: number, into: number): void {
    const { halos, summit } = this.volcano;
    const erupt = this.uniforms.uErupt.value;
    let i = 0;
    halos.forEach(({ at, size, power }, h) => {
      const breath = 0.85 + 0.1 * Math.sin(seconds * 0.9 + h * 1.7) + 0.05 * Math.sin(seconds * 2.3 + h);
      const burst = h === 0 ? 1 + erupt * 1.5 : 1;
      this.glows.set(i++, at.x, at.y, at.z, size * (0.72 + (burst - 1) * 0.35), 1, 0.24, 0.05, 0.34 * power * breath * burst);
    });
    for (const s of this.sparks) {
      const t = ((seconds + s.phase) % s.life) / s.life;
      const [x, z] = [Math.cos(s.a) * s.r + Math.sin(seconds * 0.9 + s.phase) * 1.2, Math.sin(s.a) * s.r + Math.cos(seconds * 0.7 + s.phase) * 1.2];
      const k = Math.sin(t * Math.PI) * (0.7 + 0.3 * Math.sin(seconds * 8 + s.phase * 5));
      this.glows.set(i++, x, s.y + t * s.life * s.rise, z, 0.42, 1, 0.42, 0.1, k * 0.9);
    }
    for (const b of this.bombs)
      for (let k = 0; k <= TAIL; k++) {
        const t = into - b.at - k * TAIL_GAP;
        const flight = 2.9;
        if (t <= 0 || t >= flight || into >= ERUPT_LASTS + 1) {
          this.glows.set(i++, 0, 0, 0, 0, 0, 0, 0, 0);
          continue;
        }
        const cool = t / flight;
        this.glows.set(i++, summit.x + b.vx * t, summit.y + b.vy * t - (GRAVITY * t * t) / 2, summit.z + b.vz * t, b.size * (1.5 - k * 0.22), 1, lerp(0.62, 0.12, cool), lerp(0.2, 0.02, cool), (1 - cool ** 2) * (1 - k / (TAIL + 1.5)));
      }
    this.glows.sent();
  }

  /** Thin smoke rising by the walls, and the cone's plume: red at its foot, then ash grey, leaning away on the wind. */
  private moveSmoke(seconds: number, into: number): void {
    const { summit } = this.volcano;
    const swell = 0.5 * this.uniforms.uErupt.value + 0.5 * eruption(Math.max(0, into - 1.2));
    let i = 0;
    for (let k = 0; k < PLUME; k++) {
      const life = 15;
      const t = ((seconds + (k / PLUME) * life) % life) / life;
      const wide = 1.6 + t * 8;
      const x = summit.x + t * t * 13 + Math.sin(k * 2.4 + seconds * 0.12) * (0.4 + t * 2.4);
      const z = summit.z - t * 7 + Math.cos(k * 1.7) * t * 2;
      const hot = Math.exp(-t * 5) * (0.55 + swell);
      this.smoke.set(i++, x, summit.y + 0.6 + t * 15, z, wide * (1 + swell * 0.25), 0.06 + hot * 0.75, 0.045 + hot * 0.13, 0.045 + hot * 0.03, (0.55 + swell * 0.3) * smoothstep(t, 0, 0.08) * (1 - smoothstep(t, 0.55, 1)));
    }
    for (const p of this.puffs) {
      const t = ((seconds + p.phase) % p.life) / p.life;
      this.smoke.set(i++, Math.cos(p.a) * p.r, LAKE + 4 + t * 26, Math.sin(p.a) * p.r, 5 + t * 6, 0.12, 0.05, 0.035, 0.16 * Math.sin(t * Math.PI));
    }
    this.smoke.sent();
  }

  /** An eruption is heard as it's seen. Tried until it's heard, joining it part way: a browser is silent until the first key or click. */
  private boom(seconds: number, into: number): void {
    const n = Math.floor((seconds + ERUPT_EVERY - ERUPT_FIRST) / ERUPT_EVERY);
    if (n !== this.boomed && n > 0 && into < ERUPT_LASTS - 2.5 && (this.cue?.('eruption', into > 0.2 ? into : 0) ?? true)) this.boomed = n;
  }

  /** Now and then lightning flickers in the ash cloud over whichever wall you're facing. */
  private strike(seconds: number, camera: THREE.Camera): void {
    const n = Math.floor((seconds + 6) / BOLT_EVERY);
    const rnd = seeded(n * 17 + 3);
    rnd();
    const t = seconds + 6 - n * BOLT_EVERY - 2 - rnd() * 8;
    const light = flicker(t);
    this.bolt.visible = light > 0.02;
    this.uniforms.uBolt.value.y = light;
    // Its thunder, only for a flash that was drawn.
    if (this.struck === n && this.thundered !== n && t > lerp(THUNDER_AFTER[0], THUNDER_AFTER[1], seeded(n * 31 + 5)())) {
      this.thundered = n;
      this.cue?.('thunder');
    }
    if (light <= 0) return;
    if (this.struck !== n) {
      this.struck = n;
      const look = camera.getWorldPosition(this.at).sub(this.group.position);
      // Bearings run from the opening view's far side, as volcano.ts's do.
      const facing = Math.atan2(-look.x, look.z);
      const a = facing + (rnd() < 0.5 ? -1 : 1) * (0.1 + rnd() * 0.3);
      this.uniforms.uBolt.value.x = a;
      this.drawBolt(a, rnd);
    }
    (this.bolt.material as THREE.MeshBasicMaterial).opacity = light * 0.85;
  }

  private drawBolt(a: number, rnd: () => number): void {
    const R = WALL + 13;
    const pos: number[] = [];
    const branch = (from: number, y: number, long: number, lean: number, wide: number) => {
      let [x, h] = [from, y];
      const steps = Math.ceil(long / 1.1);
      for (let i = 0; i < steps; i++) {
        const [nx, nh] = [x + lean + (rnd() - 0.5) * 1.7, h - 0.7 - rnd() * 0.7];
        const [w0, w1] = [wide * (1 - i / steps), wide * (1 - (i + 1) / steps)];
        const p = (u: number, v: number) => [Math.sin(a + u / R) * R, v, -Math.cos(a + u / R) * R];
        pos.push(...p(x - w0, h), ...p(x + w0, h), ...p(nx + w1, nh), ...p(x - w0, h), ...p(nx + w1, nh), ...p(nx - w1, nh));
        if (wide > 0.07 && i > 1 && rnd() < 0.28) branch(nx, nh, long * 0.4, lean + (rnd() - 0.5) * 1.6, wide * 0.5);
        [x, h] = [nx, nh];
      }
    };
    branch(0, -21, 13, (rnd() - 0.5) * 0.8, 0.13);
    this.boltShape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }

  /** The rock, its light baked in; on top of it the grain, an eruption's light, and the lightning's. */
  private rockMaterial(): THREE.MeshBasicMaterial {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {\n  vAt = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform sampler2D uPattern;\nuniform float uErupt;\nuniform vec3 uSummit;\nuniform vec2 uBolt;\nvarying vec3 vAt;\nvoid main() {')
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt)));
  if (dot(face, vec3(0.0, 12.0, 0.0) - vAt) < 0.0) face = -face;
  // Pitted and cracked, finer than the facets.
  vec2 lay = abs(face.y) > 0.6 ? vAt.xz : vec2(vAt.x + vAt.z, vAt.y);
  vec4 grain = texture2D(uPattern, lay * 0.11);
  float fine = texture2D(uPattern, lay * 0.043 + 0.4).b;
  diffuseColor.rgb *= 0.62 + 0.5 * grain.a + 0.36 * fine - 0.26 * smoothstep(0.72, 0.98, grain.r);
  vec3 to = uSummit + vec3(0.0, 5.0, 0.0) - vAt;
  float far = length(to);
  diffuseColor.rgb += (min(diffuseColor.rgb, vec3(0.07)) * 5.0 + 0.03) * vec3(1.0, 0.3, 0.08) * uErupt * max(0.0, dot(face, to) / far * 0.85 + 0.15) * 2.6 / (1.0 + far * far * 0.0028);
  float turn = atan(vAt.x, -vAt.z) - uBolt.x;
  diffuseColor.rgb += (diffuseColor.rgb + 0.01) * vec3(0.9, 0.72, 0.7) * uBolt.y * max(0.0, face.y) * exp(-4.0 * (1.0 - cos(turn)) * 4.0) * 1.3;`);
    };
    return mat;
  }

  /** Lava running: brighter threads carried along with it, crust gathering at its edges and wherever it cools. */
  private lavaMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: `
attribute vec2 flow; attribute float pace; attribute float heat; attribute float edge;
varying vec2 vFlow; varying float vPace; varying float vHeat; varying float vEdge;
void main() {
  vFlow = flow; vPace = pace; vHeat = heat; vEdge = edge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `
uniform sampler2D uPattern; uniform float uTime; uniform float uHeight;
varying vec2 vFlow; varying float vPace; varying float vHeat; varying float vEdge;
${RAMP}
void main() {
  // Falls stretch what they carry; pools hardly move. Each rate is a step, so neighbours never shear apart.
  float fast = smoothstep(0.2, 3.0, vPace);
  vec2 lay = vec2(vFlow.x * mix(0.09, 0.2, fast), vFlow.y * mix(0.09, 0.035, fast));
  float run = uTime * mix(0.012, 0.16, fast);
  float slow = texture2D(uPattern, lay * 0.6 - vec2(0.0, run * 0.55)).b;
  vec4 near = texture2D(uPattern, lay + (slow - 0.5) * 0.08 - vec2(0.0, run));
  float threads = texture2D(uPattern, vec2(lay.x * 2.1, lay.y * 0.7 - run * 1.2)).b;
  float crust = smoothstep(0.5, 0.1, near.r) * (1.0 - fast * 0.6);
  float h = vHeat * (0.72 + 0.42 * slow + 0.34 * (threads - 0.4) * fast) - crust * 0.34 * near.g;
  h -= (1.0 - smoothstep(0.0, 0.42, vEdge + (near.b - 0.5) * 0.3)) * 0.42;
  // Dimmer down the screen, so nothing under the board looks like the board's own lava.
  h -= 0.2 * (1.0 - smoothstep(0.25, 0.62, gl_FragCoord.y / uHeight));
  gl_FragColor = vec4(lavaColor(h) * mix(0.5, 0.95, smoothstep(0.25, 0.66, gl_FragCoord.y / uHeight)), 1.0);
  #include <colorspace_fragment>
}`,
    });
  }

  /** The lake far below: plates of dark crust drifting, cracks glowing between them, hottest where it meets the rock. */
  private makeLake(): THREE.Mesh {
    const geo = new THREE.CircleGeometry(WALL + 2, 64).rotateX(-Math.PI / 2).translate(0, LAKE, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform sampler2D uPattern; uniform float uTime; uniform float uHeight; uniform float uErupt;
varying vec2 vAt;
${RAMP}
void main() {
  vec2 drift = vec2(uTime * 0.0016, uTime * 0.0009);
  vec2 warp = texture2D(uPattern, vAt * 0.011 + drift * 2.0).ba - 0.5;
  vec4 plates = texture2D(uPattern, vAt * 0.0135 + warp * 0.05 + drift);
  vec4 small = texture2D(uPattern, vAt * 0.047 + warp * 0.12 + drift * 2.2);
  // Heat wells up slowly here and there.
  float well = smoothstep(0.42, 0.8, texture2D(uPattern, vAt * 0.006 - drift * 3.0).b + 0.06 * sin(uTime * 0.4 + vAt.x * 0.1));
  float crack = smoothstep(0.80, 1.0, plates.r + (small.b - 0.5) * 0.12);
  float hair = smoothstep(0.86, 1.0, small.r) * (0.25 + 0.75 * well);
  float shore = smoothstep(33.0, 50.0, length(vAt) + (small.b - 0.5) * 9.0);
  float glow = crack * (0.5 + 0.35 * well) + hair * 0.34 + smoothstep(0.45, 1.0, plates.r) * 0.16 * (0.4 + well) + shore * 0.24;
  vec3 crust = vec3(0.011, 0.008, 0.008) * (0.5 + plates.g * 0.7 + (small.a - 0.5) * 0.9 + 0.5 * small.g);
  // Dimmer toward the bottom of the screen, under the board and the buttons.
  float up = gl_FragCoord.y / uHeight;
  vec3 color = crust + lavaColor(glow) * smoothstep(0.03, 0.4, glow) * mix(0.3, 0.85, smoothstep(0.1, 0.6, up)) * (1.0 + uErupt * 0.25);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`,
    });
    return new THREE.Mesh(geo, mat);
  }

  /** The ash cloud hanging over the rim: rolling dark smoke, lit red from below, and from within when lightning flickers. */
  private makeSky(): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(WALL + 14, WALL + 14, 70, 64, 1, true).translate(0, SUMMIT_Y + 14, 0);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform sampler2D uPattern; uniform float uTime; uniform float uErupt; uniform vec2 uBolt; uniform vec3 uSummit;
varying vec3 vAt;
void main() {
  float a = atan(vAt.x, -vAt.z);
  // Five times round the crater, so it meets itself.
  vec2 at = vec2(a / 6.2831853 * 5.0, vAt.y * 0.021);
  vec2 roll = texture2D(uPattern, at * vec2(1.0, 1.4) + vec2(uTime * 0.0022, 0.0)).ba - 0.5;
  float big = texture2D(uPattern, at + roll * 0.11 + vec2(-uTime * 0.0016, uTime * 0.0008)).b;
  float lumps = texture2D(uPattern, at * vec2(3.0, 3.4) + roll * 0.2 + vec2(-uTime * 0.003, 0.0)).b;
  float cloud = big * 0.66 + lumps * 0.34;
  // The undersides catch the crater's light; higher up it's ash-dark.
  float low = 1.0 - smoothstep(-40.0, -17.0, vAt.y + (big - 0.5) * 12.0);
  float billow = smoothstep(0.4, 0.64, cloud);
  vec3 color = mix(vec3(0.004, 0.003, 0.004), vec3(0.02, 0.014, 0.015), billow);
  color += mix(vec3(0.006, 0.001, 0.001), vec3(0.05, 0.007, 0.002), billow) * low * (0.75 + uErupt * 1.2);
  vec3 to = vAt - uSummit;
  color += vec3(0.8, 0.17, 0.03) * billow * uErupt * exp(-dot(to, to) * 0.0011) * 1.6;
  float turn = cos(a - uBolt.x);
  color += vec3(0.55, 0.4, 0.42) * uBolt.y * exp(-(1.0 - turn) * 60.0) * (0.12 + smoothstep(0.35, 0.7, cloud)) * 0.6;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`,
    });
    return new THREE.Mesh(geo, mat);
  }
}
