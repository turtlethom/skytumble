import * as THREE from 'three';
import { LANDMARKS, Spot, WALL, buildCity, onWall } from './city';
import { Raptor, raptorFlare } from './raptor';
import { Scenery, seeded } from './scenery';

/**
 * The Hollow Deep's surroundings (look session 2026-11-24, the drowned city 2026-12-26): the board spans a bottomless
 * chasm, and a ruined city steps down its four walls into the black (city.ts). No daylight gets down here, and nothing else
 * glows: the wisps drifting from door to door are the only light there is (the user, 2026-12-26). The city is a silhouette a shade off black; its stone, the river
 * falling out of its arch show only where one is near, and go black again behind it. A black eagle with wisp-light of its
 * own hunts through it, unseen until it flares (raptor.ts).
 *
 * It stays dark behind the board, where the dark tiles hang, and the wisps are pale teal and far off: never to be
 * mistaken for the board's light switches. If it runs slowly, cut wisps first: every one is a light in the shader.
 */

const GLOW = new THREE.Color(0xc4f7ea);

/** The camera's distance the city is laid out for: a bigger board's camera stands farther out, and the city grows with it. */
const DESIGNED_FOR = 22;
/**
 * The camera looks steeply down, so the far wall fills the screen behind the board. The city fades to black by screen
 * height instead: clear along the top, gone behind the board, reaching a little lower at the screen's sides.
 */
const FADE = `
float reveal(float dark, float lit) {
  vec2 at = gl_FragCoord.xy / uScreen;
  float side = smoothstep(0.2, 0.5, abs(at.x - 0.5));
  return smoothstep(dark - 0.1 * side, lit - 0.06 * side, at.y);
}`;

const WISPS = 16;
/** Each wisp's tail: this many motes behind it, each this much farther back along its way (seconds). */
const TAIL = 9;
const TAIL_GAP = 0.16;
/** Doors lower than this are lost in the black. */
export const LOWEST_DOOR = -36;
/** The hunter's crossing: the first this soon, then one every so often, this long from edge to edge (all in seconds), and the motes it sheds. */
const HUNT_FIRST = 8;
const HUNT_EVERY = 24;
const HUNT_LASTS = 4.5;
const MOTES = 40;
/** The ceiling's height over the ground on two-floor levels (world.ts's CEIL_H). */
const CEILING = 4;

/** A wisp on its way between two doorways. */
interface Wisp {
  from: THREE.Vector3;
  to: THREE.Vector3;
  doors: THREE.Vector3[];
  /** How far out it swings on the way (0 hugs the wall, 1 passes in front of the landmark), and how high. */
  out: number;
  lift: number;
  t: number;
  speed: number;
}

/** How far out from each wall a wisp has to fly to pass in front of its landmark. */
const PATROL = [24, 24, 25, 31];
/** The four wisps of a wall, each with its own way of crossing it: two light the landmark's face and roof, two the city and its insides. */
const WAYS = [
  { out: 1, lift: 18 },
  { out: 0.15, lift: 1.5 },
  { out: 0.9, lift: 12 },
  { out: 0.5, lift: 8 },
];

/** How far a wisp lights the stone round it. */
const WISP_REACH = 27;

/** The wisps' light, and the hunter's (the last), falling at `at` (city coordinates) on a face looking along `face`; `soft` is how much of it comes round corners. */
const WISPLIGHT = `
uniform vec4 uWisps[${WISPS + 1}];
float wisplight(vec3 at, vec3 face, float soft) {
  float light = 0.0;
  for (int i = 0; i < ${WISPS + 1}; i++) {
    vec3 to = uWisps[i].xyz - at;
    float d = length(to);
    float near = max(0.0, 1.0 - d / ${WISP_REACH.toFixed(1)});
    light += uWisps[i].w * near * near * (soft + (1.0 - soft) * pow(0.5 + 0.5 * dot(face, to) / d, 2.0)) / (0.5 + 0.026 * d * d);
  }
  // Two together never outshine the board.
  return light / (1.0 + 0.6 * light);
}`;

/** A wisp's own light: never steady, sinking almost to nothing now and then, and flaring as it comes back. */
export function gutter(seconds: number, wisp: number): number {
  const t = seconds + wisp * 37.3;
  const quiver = 0.76 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 1.9) + 0.09 * Math.sin(t * 15.7 + 1);
  const wave = Math.sin(t * 0.83) + Math.sin(t * 0.49 + 2);
  const sunk = THREE.MathUtils.smoothstep(wave, 1.1, 1.45);
  const flare = THREE.MathUtils.smoothstep(wave, 0.75, 1.1) * (1 - sunk);
  return quiver * (1 - 0.95 * sunk) * (1 + 0.55 * flare);
}

/** How bright a wisp is along its way (0 to 1): out of one door, over, and into the next. */
export const wispGlow = (t: number): number => THREE.MathUtils.smoothstep(t, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(t, 0.88, 1));

export class HollowScenery implements Scenery {
  readonly group = new THREE.Group();
  /** The city and all that lives in it, sized to the board. */
  private city = new THREE.Group();
  private uniforms = { uScreen: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uWisps: { value: Array.from({ length: WISPS + 1 }, () => new THREE.Vector4()) } };
  private at = new THREE.Vector3();
  private wisps: Wisp[] = [];
  private wispPoints!: THREE.Points;
  private plumage = this.stoneMaterial(false);
  private raptor: Raptor;
  private hunt = -1;
  private huntSide = 0;

  constructor() {
    const { geometry, doors } = buildCity();
    this.raptor = new Raptor(this.plumage, this.uniforms.uScreen);
    this.raptor.group.scale.setScalar(1.5);
    this.raptor.group.visible = false;
    this.city.add(new THREE.Mesh(geometry, this.stoneMaterial(true)), this.makeFalls(), this.raptor.group);
    // The bottom of the chasm, black: without it the page's sky glows up through the hole.
    const depths = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 3, WALL * 3), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
    depths.rotation.x = -Math.PI / 2;
    depths.position.y = -140;
    this.city.add(depths);
    this.group.add(this.city);
    this.makeWisps(doors);
  }

  /** Lit by the wisps alone and faded by screen height. `built` is the city: courses of masonry and the rock's grain; the hunter has its own colors, and `flyRaptor` works out its light. */
  private stoneMaterial(built: boolean): THREE.MeshBasicMaterial {
    // Double-sided: the mirror for a turned-over camera flips every face.
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      if (built) {
        shader.vertexShader = shader.vertexShader
          .replace('void main() {', 'attribute float course;\nattribute vec3 wall;\nvarying float vCourse;\nvarying vec3 vWall;\nvarying vec3 vAt;\nvoid main() {\n  vCourse = course;\n  vWall = wall;\n  vAt = position;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  // Which way this face looks, to lay the courses along it.
  vec3 facing = abs(normalize(cross(dFdx(vWall), dFdy(vWall))));
  vec2 lay = facing.y > 0.6 ? vWall.xz : facing.x > 0.6 ? vWall.zy : vWall.xy;
  vec2 fine = fwidth(lay);
  vec3 normal0 = normalize(cross(dFdx(vAt), dFdy(vAt)));
  normal0 *= sign(dot(normal0, uEye - vAt));
  float light = wisplight(vAt, normal0, 0.1) * (vCourse < -0.5 ? 0.04 : 1.0);
  // Without them it's all but black, and what stands nearest is blackest: dark stone, not a flat shade.
  diffuseColor.rgb *= vec3(0.75, 1.0, 1.0) * (vCourse < -0.5 ? 0.0 : mix(0.34, 0.14, smoothstep(5.0, 17.0, vWall.z)));
  // Nothing is worked out down where the screen has faded to black.
  if (reveal(0.42, 0.86) > 0.0) {
  float row = floor(lay.y / 0.95);
  vec2 cell = vec2(lay.x / 2.1 + 0.5 * mod(row, 2.0), lay.y / 0.95);
  vec2 joint = abs(fract(cell) - 0.5);
  vec2 soft = fine / vec2(2.1, 0.95);
  // Far off, joints finer than a pixel fade out instead of shimmering.
  float seen = 1.0 - smoothstep(0.25, 0.7, max(soft.x, soft.y));
  float line = max(smoothstep(0.47 - soft.x, 0.49, joint.x), smoothstep(0.44 - soft.y, 0.48, joint.y));
  float own = hash(floor(cell));
  float built = step(0.5, vCourse) * seen;
  float worn = grain(lay * 0.16 + 3.0);
  // Stones fallen out, mostly where the wall is worst.
  float missing = step(own, 0.02 + 0.2 * smoothstep(0.58, 0.8, worn));
  float stone = mix(1.0, (0.7 + 0.5 * own) * (1.0 - 0.6 * line) * (1.0 - 0.8 * missing), built);
  stone *= 0.7 + 0.6 * grain(vWall.xy * 0.9 + vWall.z * 0.7);
  // The finer wear only where there's light to see it by.
  if (light > 0.01) {
  // Damp running down it, and cracks splitting it across the joints
  stone *= 1.0 - 0.45 * smoothstep(0.5, 0.8, grain(vec2(lay.x * 0.8, lay.y * 0.1))) * step(facing.y, 0.6);
  // (the seams between scattered points, so they run straight, fork, and never curl).
  vec2 at = lay * vec2(0.17, 0.13) + 0.07 * vec2(grain(lay * 1.3), grain(lay * 1.3 + 40.0));
  float first = 9.0;
  float second = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = floor(at) + vec2(float(x), float(y));
    float d = length(c + vec2(hash(c + 3.7), hash(c + 81.3)) - at);
    if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
  float seam = (second - first) / max(length(fine * vec2(0.17, 0.13)) * 1.5, 0.012);
  float cracked = (1.0 - smoothstep(0.5, 1.5, seam)) * smoothstep(0.46, 0.6, grain(lay * 0.13 + 9.0));
  stone *= 1.0 - 0.85 * cracked;
  }
  diffuseColor.rgb *= stone;
  float moss = smoothstep(0.5, 0.75, grain(vWall.xz * 0.5 + vWall.y * 0.4));
  diffuseColor.rgb *= stone;
  diffuseColor.rgb += mix(vec3(0.11, 0.44, 0.38), vec3(0.08, 0.42, 0.25), moss) * light * stone;
  }`);
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `uniform vec2 uScreen;
${built ? `varying float vCourse;
varying vec3 vWall;
varying vec3 vAt;
uniform vec3 uEye;
${WISPLIGHT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}` : ''}${FADE}
void main() {`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragColor.rgb *= reveal(${built ? '0.42, 0.86' : '0.3, 0.7'});`);
    };
    mat.customProgramCacheKey = () => `hollow-${built}`;
    return mat;
  }

  /** Light laid over the city: added to it, so where it's dark it isn't there. */
  private lightMaterial(vertex: string, fragment: string): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: vertex,
      fragmentShader: `uniform vec2 uScreen;\nuniform float uTime;\n${FADE}\n${fragment}`,
    });
  }

  /** The river out of the arch: over its lip, onto the ledge below, and off that into the dark. */
  private makeFalls(): THREE.Mesh {
    const { u } = LANDMARKS[2];
    const [position, uv]: number[][] = [[], []];
    const sheet = (width: number, path: number[][], spread: number) => {
      const at = (i: number, k: number) => onWall({ side: 2, u: u + k * width * (0.5 + (spread * i) / path.length), v: path[i][0], w: path[i][1] }, new THREE.Vector3());
      let run = 0;
      for (let i = 1; i < path.length; i++) {
        const next = run + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
        for (const [j, k, r] of [[i - 1, -1, run], [i, -1, next], [i, 1, next], [i - 1, -1, run], [i, 1, next], [i - 1, 1, run]]) {
          const p = at(j, k);
          position.push(p.x, p.y, p.z);
          uv.push(k, r);
        }
        run = next;
      }
    };
    sheet(10.6, [[-24.7, 6.4], [-24.7, 11.8], [-25.2, 12.9], [-26.8, 13.8], [-30, 14.6], [-41, 15.8]], 0.1);
    sheet(17, [[-40.7, 13], [-40.7, 18.8], [-41.6, 20], [-44, 21], [-54, 22.6], [-75, 24.5], [-120, 28]], 0.08);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return new THREE.Mesh(geo, this.lightMaterial(
      'varying vec2 vAt; varying vec3 vPlace; void main() { vAt = uv; vPlace = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      `varying vec2 vAt;
varying vec3 vPlace;
${WISPLIGHT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // Long threads falling, a few torn loose at the sides, foam where it goes over and where it lands.
  float t = mod(uTime, 600.0);
  float threads = 0.55 * noise(vec2(vAt.x * 13.0, vAt.y * 0.22 - t * 2.6)) + 0.45 * noise(vec2(vAt.x * 27.0 + 9.0, vAt.y * 0.4 - t * 4.1));
  float body = smoothstep(0.32, 0.8, threads);
  float ragged = 1.0 - smoothstep(0.7, 1.0, abs(vAt.x) + 0.3 * noise(vec2(vAt.x * 3.0, vAt.y * 0.3 - t * 1.6)) - 0.1);
  gl_FragColor = vec4(vec3(0.42, 0.86, 0.78) * (0.1 + 0.9 * body) * ragged * wisplight(vPlace, vec3(0.0), 1.0) * 0.6 * reveal(0.36, 0.86), 1.0);
}`));
  }

  place(center: THREE.Vector3): void {
    this.group.position.set(center.x, 0, center.z);
  }

  /** The city grows with the camera's distance, so it frames every board alike and never comes between. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const far = Math.max(...views.map((c) => c.position.distanceTo(this.at.set(this.group.position.x, -0.5, this.group.position.z))));
    this.city.scale.setScalar(far / DESIGNED_FOR);
  }

  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.uniforms.uTime.value = seconds;
    this.uniforms.uScreen.value.set(canvasHeight * ((camera as THREE.PerspectiveCamera).aspect || 1), canvasHeight);
    // On a two-floor level the camera turns over to look up at the ceiling: mirror the chasm through the
    // middle between the floors, so from below it looks just as it does from above.
    const cam = camera.getWorldPosition(this.at);
    const below = cam.y < CEILING / 2;
    this.group.scale.y = below ? -1 : 1;
    this.group.position.y = below ? CEILING : 0;
    this.group.updateMatrixWorld();
    this.city.worldToLocal(this.uniforms.uEye.value.copy(cam));
    const look = cam.sub(this.group.position);
    const far = Math.abs(look.x) > Math.abs(look.z) ? (look.x > 0 ? 3 : 1) : look.z > 0 ? 0 : 2;
    this.driftWisps(seconds, dt);
    this.flyRaptor(seconds, far);
  }

  /** The hunter crosses the wall you're facing in one stoop: down out of the dark, past the ruins, and up again. Which wall and which way is set as it starts, so turning the view doesn't throw it about. */
  private flyRaptor(seconds: number, far: number): void {
    const clock = seconds + HUNT_EVERY - HUNT_FIRST;
    const k = (clock % HUNT_EVERY) / HUNT_LASTS;
    const { group } = this.raptor;
    const light = this.uniforms.uWisps.value[WISPS];
    const { position, glow } = this.wispPoints.geometry.attributes;
    const first = WISPS * (TAIL + 1);
    // A little past its way's end, for the last of the motes to go out.
    group.visible = k < 1;
    if (k > 1.4) {
      this.hunt = -1;
      light.w = 0;
      for (let i = 0; i < MOTES; i++) glow.setX(first + i, 0);
      return;
    }
    const trip = Math.floor(clock / HUNT_EVERY);
    if (this.hunt !== trip) [this.hunt, this.huntSide] = [trip, far];
    const way = trip % 2 ? 1 : -1;
    // It flares at a different place each time.
    const flareAt = [0.36, 0.5, 0.28, 0.44][trip % 4];
    const spot = (at: number): Spot => ({ side: this.huntSide, u: way * (at - 0.5) * 118, v: -1 - Math.sin(THREE.MathUtils.clamp(at, 0, 1) * Math.PI) ** 2 * 10, w: 27 + Math.sin(at * Math.PI) * 3 });
    for (let i = 0; i < MOTES; i++) {
      // Shed from the wings where they were, as bright as it burned then; they hang there and sink.
      const age = 0.03 + (i / MOTES) * 0.28;
      const from = onWall(spot(k - age), this.at);
      const spread = Math.sin(i * 12.9) * 2;
      const along = this.huntSide % 2 ? 'x' : 'z';
      from.y += Math.sin(i * 7.7) * 0.8 - age * 5;
      from[along] += spread;
      position.setXYZ(first + i, from.x, from.y, from.z);
      glow.setX(first + i, k - age < 0 || k - age > 1 ? 0 : raptorFlare(k - age, flareAt) * (1 - age / 0.32) * (0.6 + 0.4 * Math.sin(seconds * 21 + i * 2.4)));
    }
    if (!group.visible) {
      light.w = 0;
      return;
    }
    onWall(spot(k), group.position);
    const ahead = onWall(spot(k + 0.01), this.at).sub(group.position);
    group.rotation.set(Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)) * 0.8, Math.atan2(-ahead.x, -ahead.z), Math.sin(k * Math.PI * 2) * -0.22 * way, 'YXZ');
    const flare = raptorFlare(k, flareAt);
    light.set(group.position.x, group.position.y, group.position.z, 0);
    // Black against the lit stone; passing a wisp gives it away a little, and its own light more.
    const caught = this.uniforms.uWisps.value.reduce((sum, w) => sum + w.w * Math.max(0, 1 - Math.hypot(w.x - light.x, w.y - light.y, w.z - light.z) / 24) ** 2, 0);
    const shine = Math.min(0.5, 0.03 + caught * 0.3 + flare * 0.36);
    (this.plumage.color as THREE.Color).setRGB(shine * 0.7, shine * 1.2, shine * 1.1);
    light.w = flare * 1.5;
    this.raptor.update(k, flare);
  }

  /** Where a wisp is at `t` along its way: out over the chasm between the doors, bobbing. */
  private along(w: Wisp, t: number, seconds: number, i: number, into: THREE.Vector3): THREE.Vector3 {
    const over = Math.sin(t * Math.PI);
    into.lerpVectors(w.from, w.to, THREE.MathUtils.smootherstep(t, 0, 1));
    // Which wall it's on, and how far from the middle its landmark's front lets it come.
    const side = i % 4;
    const across = side % 2 ? 'x' : 'z';
    const patrol = (side === 1 || side === 2 ? 1 : -1) * (WALL - PATROL[side]);
    into[across] = THREE.MathUtils.lerp(into[across], patrol, w.out * Math.sqrt(over));
    into.y += over * (w.lift + Math.sin(seconds * 1.7 + i * 2) * 0.9 + Math.sin(seconds * 0.9 + i * 5) * 0.5);
    return into;
  }

  private driftWisps(seconds: number, dt: number): void {
    const { position, glow } = this.wispPoints.geometry.attributes;
    this.wisps.forEach((w, i) => {
      w.t += dt * w.speed;
      if (w.t >= 1) this.send(w, Math.random);
      const light = gutter(seconds, i);
      for (let k = 0; k <= TAIL; k++) {
        const t = Math.max(0, w.t - k * TAIL_GAP * w.speed);
        const p = this.along(w, t, seconds - k * TAIL_GAP, i, this.at);
        const n = i * (TAIL + 1) + k;
        position.setXYZ(n, p.x, p.y, p.z);
        const bright = wispGlow(t) * light;
        glow.setX(n, k ? bright * 0.5 * (1 - k / (TAIL + 1)) : bright);
        if (!k) this.uniforms.uWisps.value[i].set(p.x, p.y, p.z, bright);
      }
    });
    position.needsUpdate = glow.needsUpdate = true;
  }

  /** In at that door; out of it again, bound for another a good way along the wall. */
  private send(w: Wisp, rnd: () => number): void {
    w.from = w.to;
    const others = w.doors.filter((d) => d !== w.from).sort((a, b) => a.distanceTo(w.from) - b.distanceTo(w.from));
    const near = others.slice(Math.min(3, others.length - 1), 14);
    w.to = near[Math.floor(rnd() * near.length)];
    w.speed = 1 / (5 + w.from.distanceTo(w.to) * 0.34);
    w.t = 0;
  }

  private makeWisps(doors: Spot[]): void {
    const rnd = seeded(13);
    // Only the doors high enough to be seen.
    const bySide = [0, 1, 2, 3].map((side) => doors.filter((d) => d.side === side && d.v > LOWEST_DOOR).map((d) => onWall(d)));
    for (let i = 0; i < WISPS; i++) {
      const own = bySide[i % 4];
      const start = own[Math.floor(rnd() * own.length)];
      const wisp: Wisp = { from: start, to: start, doors: own, ...WAYS[Math.floor(i / 4) % WAYS.length], t: 0, speed: 0 };
      this.send(wisp, rnd);
      wisp.t = rnd();
      this.wisps.push(wisp);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((WISPS * (TAIL + 1) + MOTES) * 3), 3));
    geo.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(WISPS * (TAIL + 1) + MOTES), 1));
    // The head full size, the motes behind it smaller and smaller.
    geo.setAttribute('size', new THREE.Float32BufferAttribute(Array.from({ length: WISPS * (TAIL + 1) + MOTES }, (_, n) => (n >= WISPS * (TAIL + 1) ? 1 + (n % 3) * 0.55 : n % (TAIL + 1) ? 2.6 * (1 - (n % (TAIL + 1)) / (TAIL + 3)) : 6)), 1));
    const mat = this.lightMaterial(
      `attribute float glow; attribute float size; varying float vGlow; uniform vec2 uScreen;
void main() {
  vGlow = glow;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * at;
  gl_PointSize = size * length(modelMatrix[0].xyz) * uScreen.y * projectionMatrix[1][1] * 0.5 / -at.z;
}`,
      `varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float light = 1.0 - smoothstep(0.1, 0.18, d) + 0.42 * pow(max(0.0, 1.0 - d), 2.2);
  gl_FragColor = vec4(vec3(${GLOW.r.toFixed(3)}, ${GLOW.g.toFixed(3)}, ${GLOW.b.toFixed(3)}) * light * vGlow * reveal(0.42, 0.66), 1.0);
}`);
    this.wispPoints = new THREE.Points(geo, mat);
    this.wispPoints.frustumCulled = false;
    this.city.add(this.wispPoints);
  }
}
