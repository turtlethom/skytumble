import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PlanetName, discShare, planetMaterial } from './planets';
import { Scenery, SceneryTiles, canvas, fbm, noise2, seeded } from './scenery';

/**
 * Starfall drifts through a far star system (the user, 2026-12-26: "we don't necessarily need to be looming over Earth";
 * space's "vastness and discovery", "bright and storybook-like"): clouds of glowing gas, planets near and far, and
 * something new to find at every turn of the view. The sky under the ground floor is rose and gold, the one over the
 * ceiling teal and violet, so its color says which floor you're on. Behind the board it stays dark, so gaps read.
 */
const SKY_RADIUS = 440;
/** The painted sky reaches this far round from straight down (or up), then thins into the page's night. */
const SKY_REACH = THREE.MathUtils.degToRad(82);
const SKY_PIXELS = 1024;
/** The clouds' shapes are worked out this coarsely and drawn finely. */
const FIELD = 420;
/** Dark ground, then each layer of cloud from its edge to its heart. */
const SKIES: [string, string[]][] = [
  ['#1a1147', ['#3b1f72', '#7a2f8c', '#d4547f', '#ffa86e']],
  ['#0a1a48', ['#163a7c', '#1c6a9e', '#35b3b4', '#a6f0d0']],
];

/** Motion, kept apart so it can be turned down. If it runs slowly, cut falling stars first, then the asteroid, then the comet. */
const COMET_GAP = [20, 30];
const COMET_SECONDS = 5.5;
const COMET_LENGTH = 62;
const COMET_WIDTH = 5.5;
const SHOOTING_GAP = [1.6, 4.5];
const SHOOTING_SECONDS = 0.8;
const SHOOTING_LENGTH = 30;
const SHOOTING_WIDTH = 1.5;
/** Now and then a shower: this many falling stars, one right after another. */
const SHOWER_GAP = [35, 55];
const SHOWER_STARS = 9;
const SHOWER_STEP = 0.22;
/** The asteroid tumbles across in this long, then stays away a while. */
const ASTEROID_SECONDS = 26;
const ASTEROID_GAP = 16;
/** Its rumble starts this far across, as it comes into view, and is loudest as it passes the middle. */
const ASTEROID_HEARD = 0.17;
const ASTEROID_DISTANCE = 270;
const ASTEROID_SIZE = 9;
/** How far off the planets and streaks are: short of the painted sky. */
const STREAK_DISTANCE = 330;
/** Halfway between the two floors. */
const MIDDLE_Y = 2;

/**
 * What each of the four turns has in its sky: where on screen (-1 to 1) and how tall, as a share of the screen's height.
 * Big ones keep to the top, clear of the panels in the upper corners. One with a height below 0 stands off the lower
 * right corner instead, midway to the next turn's lower left (`frame` settles it at the edge of both). The ceiling's turns take them two on, so both floors look out on somewhere else.
 */
type Hanging = PlanetName | 'galaxy' | 'hole';
const TURNS: [Hanging, number, number, number][][] = [
  [['giant', -0.33, 0.8, 0.22], ['hole', 0.36, 0.76, 0.36], ['teal', 0.06, 0.9, 0.05], ['ocean', 0.95, -1, 0.36]],
  [['ocean', -0.36, 0.77, 0.23], ['galaxy', 0.32, 0.79, 0.3], ['rose', 0.02, 0.9, 0.05], ['glow', 0.95, -1, 0.32]],
  [['lava', 0.36, 0.78, 0.25], ['dusk', -0.32, 0.8, 0.13], ['ice', 0, 0.88, 0.06], ['rose', 0.95, -1, 0.3]],
  [['glow', -0.35, 0.78, 0.25], ['ice', 0.38, 0.8, 0.14], ['giant', 0.05, 0.88, 0.05], ['lava', 0.95, -1, 0.34]],
];
/** The ocean world's two moons: how far out (in its own radius), how fast, how big. */
const MOONS: [PlanetName, number, number, number][] = [
  ['rose', 1.75, 0.16, 0.2],
  ['teal', 1.4, -0.24, 0.13],
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Both skies: storybook clouds in cut-out layers, each a little lit along its edge. */
function paintSkies(): THREE.CanvasTexture[] {
  const [a, b] = [noise2(41), noise2(59)];
  const field = new Float32Array(FIELD * FIELD);
  for (let y = 0; y < FIELD; y++) {
    for (let x = 0; x < FIELD; x++) {
      const [u, v] = [(x / FIELD) * 8.5, (y / FIELD) * 8.5];
      const bend = fbm(b, u * 0.7 + 5, v * 0.7 + 3, 2) * 2.6;
      field[y * FIELD + x] = fbm(a, u + bend, v - bend * 0.7, 5);
    }
  }
  const step = (from: number, to: number, t: number) => {
    const k = Math.min(Math.max((t - from) / (to - from), 0), 1);
    return k * k * (3 - 2 * k);
  };
  return SKIES.map(([ground, layers], side) => {
    const [c, ctx] = canvas(SKY_PIXELS);
    const image = ctx.createImageData(SKY_PIXELS, SKY_PIXELS);
    const [dark, colors] = [rgb(ground), layers.map(rgb)];
    for (let y = 0; y < SKY_PIXELS; y++) {
      for (let x = 0; x < SKY_PIXELS; x++) {
        // The ceiling's clouds are the ground's seen the other way about.
        const [fx, fy] = [((side ? SKY_PIXELS - 1 - x : x) / SKY_PIXELS) * (FIELD - 2), ((side ? SKY_PIXELS - 1 - y : y) / SKY_PIXELS) * (FIELD - 2)];
        const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
        const [tx, ty, at] = [fx - ix, fy - iy, iy * FIELD + ix];
        const n = (field[at] * (1 - tx) + field[at + 1] * tx) * (1 - ty) + (field[at + FIELD] * (1 - tx) + field[at + FIELD + 1] * tx) * ty;
        let [r, g, bl] = dark;
        for (let i = 0; i < colors.length; i++) {
          const edge = 0.485 + i * 0.066;
          // Thin at its edge, thickening inward; each layer a little fainter than the one it lies on.
          const cover = step(edge, edge + 0.016, n) * (0.5 + 0.5 * step(edge, edge + 0.09, n)) * (0.95 - i * 0.13);
          // The light along a cloud's edge.
          const lit = 20 * step(edge, edge + 0.016, n) * (1 - step(edge + 0.016, edge + 0.045, n));
          r += (colors[i][0] - r) * cover + lit;
          g += (colors[i][1] - g) * cover + lit;
          bl += (colors[i][2] - bl) * cover + lit;
        }
        const p = (y * SKY_PIXELS + x) * 4;
        image.data[p] = r;
        image.data[p + 1] = g;
        image.data[p + 2] = bl;
        image.data[p + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    // Shown as painted, so no color space.
    return new THREE.CanvasTexture(c);
  });
}

/** How far round a black hole its pull bends the clouds, in the sky's painting (1 is all of it). */
const PULL = 0.135;

/**
 * One sky's bowl, its painting laid out from straight down (side 0) or straight up (1) by angle. The clouds drift round and
 * billow, and near the black hole they wind inward and are drawn in: the painting is read further and further out as time
 * passes, twice over, half a round apart, each fading out before it starts again. Dark in the ring where the board stands
 * on screen, from any turn, whatever drifts behind it.
 */
function skyBowl(side: number, map: THREE.Texture, time: { value: number }): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const geom = new THREE.SphereGeometry(SKY_RADIUS, 48, 20, 0, Math.PI * 2, 0, SKY_REACH);
  if (!side) geom.scale(1, -1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uTime: time,
      uDark: { value: new THREE.Vector3(...rgb(SKIES[side][0]).map((v) => v / 255)) },
      uHole: { value: new THREE.Vector2(9, 9) },
      uWay: { value: side ? -1 : 1 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform vec3 uDark;
      uniform vec2 uHole;
      uniform float uWay;
      varying vec3 vDir;
      vec2 turn(vec2 p, float a) {
        float c = cos(a);
        float s = sin(a);
        return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      }
      void main() {
        vec3 dir = normalize(vDir);
        float angle = acos(min(abs(dir.y), 1.0));
        float round = angle / ${SKY_REACH.toFixed(4)};
        vec2 at = dir.xz / max(length(dir.xz), 0.0001) * round * 0.5;
        // Drifting round, and billowing as it goes.
        vec2 sway = 0.011 * vec2(
          sin(at.y * 21.0 + uTime * 0.21) + 0.6 * sin(at.x * 34.0 - uTime * 0.31 + 2.0),
          cos(at.x * 19.0 - uTime * 0.25) + 0.6 * sin(at.y * 31.0 + uTime * 0.35));
        vec3 gas = texture2D(uMap, turn(at + sway, uTime * 0.0022 * uWay) + 0.5).rgb;
        vec2 h = at - uHole;
        float r = length(h) / ${PULL.toFixed(3)};
        if (r < 1.0) {
          vec3 drawn = vec3(0.0);
          for (int i = 0; i < 2; i++) {
            float p = fract(uTime / 14.0 + float(i) * 0.5);
            // Wound tighter toward the middle, turning, and read from further out as it's drawn in.
            vec2 q = turn(h, uWay * (2.4 * log(r + 0.04) + 1.5 * p)) * exp(1.1 * p);
            drawn += texture2D(uMap, turn(uHole, 0.35 + float(i) * 0.8) * 0.9 + q + 0.5).rgb * (1.0 - abs(2.0 * p - 1.0));
          }
          float bright = max(drawn.r, max(drawn.g, drawn.b));
          float near = 1.0 - smoothstep(0.0, 0.62, r);
          drawn = drawn * (1.0 + 0.5 * near) + vec3(1.0, 0.5, 0.3) * near * near * bright * 0.75;
          gas = mix(gas, drawn, 1.0 - smoothstep(0.45, 1.0, r));
        }
        float deg = degrees(angle);
        float open = 0.32 + 0.68 * smoothstep(44.0, 55.0, deg) + 0.25 * (1.0 - smoothstep(20.0, 32.0, deg));
        gl_FragColor = vec4(mix(uDark, gas, open), 1.0 - smoothstep(0.84, 1.0, round));
      }`,
  });
  const mesh = new THREE.Mesh(geom, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** The black hole: a dark heart, a thin bright ring of bent light, and a tilted disc of glowing gas winding in. */
function holeMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      const float HEART = 0.21;
      vec3 heat(float t) {
        // White gold inside, then orange, then rose.
        return mix(mix(vec3(1.0, 0.95, 0.78), vec3(1.0, 0.62, 0.3), smoothstep(0.0, 0.4, t)), vec3(0.85, 0.25, 0.5), smoothstep(0.4, 1.0, t));
      }
      vec4 over(vec4 top, vec4 under) {
        float a = top.a + under.a * (1.0 - top.a);
        return vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 0.001), a);
      }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        p = vec2(0.94 * p.x + 0.34 * p.y, 0.94 * p.y - 0.34 * p.x);
        float r = length(p);
        float soft = fwidth(r);
        // The disc, seen at a slant: streaks winding inward.
        vec2 e = vec2(p.x, p.y / 0.25);
        float d = length(e);
        float t = clamp((d - 0.32) / 0.62, 0.0, 1.0);
        float a = atan(e.y, e.x);
        float streak = 0.5 + 0.5 * sin(a * 2.0 + log(d + 0.01) * 9.0 + uTime * 1.1);
        streak = 0.62 + 0.38 * smoothstep(0.3, 0.6, streak * 0.7 + 0.3 * sin(a * 5.0 + log(d + 0.01) * 17.0 + uTime * 1.7));
        vec4 disc = vec4(heat(t) * streak, smoothstep(0.3, 0.36, d) * (1.0 - smoothstep(0.5, 0.96, d)));
        // Light from the disc's far side, bent up over the heart and under it.
        float arc = (1.0 - smoothstep(HEART * 1.15, HEART * 1.85, r)) * smoothstep(HEART * 0.98, HEART * 1.06, r);
        vec4 bent = vec4(heat((r / HEART - 1.0) * 0.9), arc * (p.y > 0.0 ? 0.95 : 0.6));
        vec4 heart = vec4(0.015, 0.008, 0.04, 1.0 - smoothstep(HEART - soft, HEART + soft, r));
        vec4 glow = vec4(1.0, 0.55, 0.4, 0.4 * pow(max(1.0 - r, 0.0), 2.0));
        // Its far half passes behind the heart, its near half before it.
        vec4 all = p.y > 0.0 ? over(heart, over(bent, over(disc, glow))) : over(disc, over(heart, over(bent, glow)));
        gl_FragColor = all;
      }`,
  });
}

/** Stars of every size and color, thickest along one band, and a few big four-pointed ones that twinkle. */
function starField(): THREE.Points {
  const rnd = seeded(131);
  const [at, colors, looks]: number[][] = [[], [], []];
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.95, 0.4, 0.3));
  const [v, c] = [new THREE.Vector3(), new THREE.Color()];
  for (let i = 0; i < 4200; i++) {
    v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    if (i % 2) v.setY(v.y * 0.16 * rnd()).normalize().applyQuaternion(tilt);
    v.multiplyScalar(SKY_RADIUS - 20);
    at.push(v.x, v.y, v.z);
    c.set(['#ffffff', '#fff0c8', '#cfe0ff', '#ffc9dc', '#c4fff0'][Math.floor(rnd() * 5)]);
    colors.push(c.r, c.g, c.b);
    const big = i < 240;
    looks.push(big ? 16 + rnd() * 20 : 2 + rnd() ** 4 * 5, rnd() * 6.28, big ? 1 : 0);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('look', new THREE.Float32BufferAttribute(looks, 3));
  const stars = new THREE.Points(
    geom,
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec3 look;
        uniform float uTime;
        uniform float uScale;
        varying vec3 vColor;
        varying vec2 vLook;
        void main() {
          vColor = color;
          float beat = 0.72 + 0.28 * sin(uTime * (0.7 + fract(look.y) * 0.9) + look.y);
          vLook = vec2(look.z, beat);
          gl_PointSize = look.x * uScale * mix(1.0, beat, look.z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying vec2 vLook;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
          float dot = 1.0 - smoothstep(0.55, 1.0, length(p));
          // Four points: bright along both lines through the middle.
          float spark = 1.0 - smoothstep(0.7, 1.0, sqrt(p.x) + sqrt(p.y));
          gl_FragColor = vec4(vColor, mix(dot * 0.85, spark, vLook.x) * vLook.y);
        }`,
    }),
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  return stars;
}

/** A soft dot with a long fading tail, as one strip that faces the camera. Used for the comet and for falling stars. */
class Streak {
  readonly mesh: THREE.Mesh;
  private start = new THREE.Vector3();
  private end = new THREE.Vector3();
  private born = -1000;
  private duration = 1;
  private head = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private side = new THREE.Vector3();
  private toCamera = new THREE.Vector3();

  constructor(
    private length: number,
    private width: number,
    color: number,
  ) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
    geom.setIndex([0, 1, 2, 2, 1, 3]);
    this.mesh = new THREE.Mesh(
      geom,
      new THREE.MeshBasicMaterial({ color, map: streakTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Over the far planet, under the board.
    this.mesh.renderOrder = -1;
  }

  /** Fly from one screen spot to another as seen right now, at a fixed distance. The path stays put if the view turns. */
  launch(seconds: number, duration: number, camera: THREE.Camera, from: [number, number], to: [number, number]): void {
    const at = ([x, y]: [number, number], out: THREE.Vector3) => {
      const ray = out.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      return ray.multiplyScalar(STREAK_DISTANCE).add(camera.position);
    };
    at(from, this.start);
    at(to, this.end);
    this.born = seconds;
    this.duration = duration;
    this.mesh.visible = true;
  }

  update(seconds: number, camera: THREE.Camera): void {
    if (!this.mesh.visible) return;
    const t = (seconds - this.born) / this.duration;
    if (t >= 1 || t < 0) {
      this.mesh.visible = false;
      return;
    }
    this.head.lerpVectors(this.start, this.end, t);
    this.dir.subVectors(this.end, this.start).normalize();
    this.toCamera.subVectors(camera.position, this.head);
    this.side.crossVectors(this.dir, this.toCamera).normalize().multiplyScalar(this.width / 2);
    // The tail grows in behind the head as it sets off.
    const length = this.length * Math.min(t * 5, 1);
    const position = this.mesh.geometry.attributes.position;
    const tail = this.head.clone().addScaledVector(this.dir, -length);
    const lead = this.head.clone().addScaledVector(this.dir, this.width / 2);
    position.setXYZ(0, tail.x - this.side.x, tail.y - this.side.y, tail.z - this.side.z);
    position.setXYZ(1, tail.x + this.side.x, tail.y + this.side.y, tail.z + this.side.z);
    position.setXYZ(2, lead.x - this.side.x, lead.y - this.side.y, lead.z - this.side.z);
    position.setXYZ(3, lead.x + this.side.x, lead.y + this.side.y, lead.z + this.side.z);
    position.needsUpdate = true;
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(t * 8, 1) * Math.min((1 - t) * 5, 1);
  }
}

let sharedStreak: THREE.CanvasTexture | null = null;

/** A tail fading in from nothing to a bright round head at the far end (u = 1). */
function streakTexture(): THREE.CanvasTexture {
  if (sharedStreak) return sharedStreak;
  const [w, h] = [256, 64];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  // The tail narrows toward its end, so a soft wedge rather than a bar.
  const fade = ctx.createLinearGradient(0, 0, w, 0);
  fade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  fade.addColorStop(0.75, 'rgba(255, 255, 255, 0.55)');
  fade.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
  ctx.fillStyle = fade;
  ctx.filter = 'blur(3px)';
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w - h / 2, h * 0.18);
  ctx.lineTo(w - h / 2, h * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.filter = 'none';
  const glow = ctx.createRadialGradient(w - h / 2, h / 2, 0, w - h / 2, h / 2, h / 2);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.4, 'rgba(255, 255, 255, 0.9)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(w - h, 0, h, h);
  sharedStreak = new THREE.CanvasTexture(c);
  sharedStreak.colorSpace = THREE.SRGBColorSpace;
  return sharedStreak;
}

/** A small far galaxy: two arms of stars wound round a warm heart, seen at a slant. */
function farGalaxy(): HTMLCanvasElement {
  const [c, ctx] = canvas(512);
  const rnd = seeded(61);
  ctx.translate(256, 256);
  ctx.rotate(-0.4);
  ctx.scale(1, 0.45);
  for (const [r, color] of [[230, '#8f7bd8'], [90, '#ffe3c2']] as const) {
    const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    soft.addColorStop(0, `${color}${r > 100 ? '66' : 'ff'}`);
    soft.addColorStop(1, `${color}00`);
    ctx.fillStyle = soft;
    ctx.fillRect(-256, -256, 512, 512);
  }
  for (let i = 0; i < 1500; i++) {
    const t = rnd();
    const a = t * 7 + (i % 2) * Math.PI + (rnd() - 0.5) * 0.9;
    const r = 24 + t * 195 + (rnd() - 0.5) * 26;
    ctx.globalAlpha = (1 - t * 0.75) * (0.35 + rnd() * 0.5);
    ctx.fillStyle = ['#ffffff', '#c9d4ff', '#e6c6ff', '#ffd9c0'][i % 4];
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 1.2 + rnd() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/** A tumbling rock, and the chunks that travel with it: rough low-poly stone with a few craters, lit by the scene. */
function makeAsteroid(): { group: THREE.Group; rocks: THREE.Mesh[] } {
  const material = new THREE.MeshLambertMaterial({ color: 0xc4a595, emissive: 0x2c1a34, flatShading: true, vertexColors: true });
  const rnd = seeded(29);
  // Craters all the way round, so some show however it tumbles: which way each faces, and how wide it is.
  const craters = ([[1, 0.3, 0.5, 0.42], [-0.3, 0.5, 1, 0.5], [-1, -0.2, 0.3, 0.4], [0.3, -0.8, 0.8, 0.34], [0.1, 1, -0.2, 0.42], [0.5, 0.2, -1, 0.5], [-0.7, 0.3, -0.8, 0.34], [-0.2, -1, -0.3, 0.44], [0.45, 0.75, 0.75, 0.22], [0.9, -0.5, -0.3, 0.26], [-0.75, 0.75, 0.2, 0.22], [-0.4, -0.45, 0.95, 0.2]] as const)
    .map(([x, y, z, wide]) => ({ at: new THREE.Vector3(x, y, z).normalize(), wide }));
  const rock = (detail: number, long: number, pits = craters) => {
    // Shared corners move together, so its faces never part.
    const geom = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'));
    const { position } = geom.attributes;
    const colors = new Float32Array(position.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      let out = 1 + 0.09 * Math.sin(v.x * 4.1 + 1) + 0.08 * Math.sin(v.y * 5.3 + v.z * 3) + (rnd() - 0.5) * (pits.length ? 0.025 : 0.3);
      let shade = 1;
      for (const { at, wide } of pits) {
        const d = at.distanceTo(v) / wide;
        if (d > 1.5) continue;
        // A bowl with a dark floor, a raised pale rim, then down to the rock around it.
        const bowl = 1 - THREE.MathUtils.smoothstep(d, 0.5, 0.95);
        const rim = Math.max(0, 1 - Math.abs(d - 1) / 0.35);
        out += wide * (0.16 * rim - 0.36 * bowl);
        shade *= 1 + 0.18 * rim - 0.5 * bowl;
      }
      v.multiplyScalar(out);
      position.setXYZ(i, v.x * long, v.y * 0.86, v.z * 0.92);
      colors.fill(shade, i * 3, i * 3 + 3);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Mesh(geom, material);
  };
  const group = new THREE.Group();
  const rocks = [rock(11, 1.25)];
  for (const [x, y, z, size] of [[-1.9, 0.7, 0.3, 0.24], [-2.5, -0.2, -0.4, 0.15], [-1.7, -0.9, 0.2, 0.12], [-3.3, 0.4, 0, 0.09], [1.5, 1, 0, 0.1]]) {
    const chunk = rock(1, 1.1, []);
    chunk.position.set(x, y, z);
    chunk.scale.setScalar(size);
    rocks.push(chunk);
  }
  group.add(...rocks);
  group.visible = false;
  return { group, rocks };
}

/** One planet hung in one turn's sky, for one floor's view. */
interface Hung {
  mesh: THREE.Mesh;
  turn: number;
  side: number;
  spot: [number, number, number];
  hole: boolean;
  /** Its moons, and how far from it across and up the screen they circle (set by `frame`). */
  moons: THREE.Mesh[];
  across: THREE.Vector3;
  up: THREE.Vector3;
}

/** Starfall's surroundings: a far star system all round, warm below the ground floor, cool above the ceiling. */
export class StarfallScenery implements Scenery {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  private stars = starField();
  private skies = paintSkies().map((map, side) => skyBowl(side, map, this.time));
  private hung: Hung[] = [];
  private comet = new Streak(COMET_LENGTH, COMET_WIDTH, 0xdcecff);
  private nextComet = 0;
  private asteroid = makeAsteroid();
  private asteroidBorn = 0;
  private asteroidHeard = false;
  cue?: (sound: string, into?: number) => boolean;
  private asteroidFrom = new THREE.Vector3();
  private asteroidTo = new THREE.Vector3();
  private nextShower = 0;
  private showerLeft = 0;
  private showerSide = 1;
  private shooting = [0, 1, 2, 3, 4, 5].map(() => new Streak(SHOOTING_LENGTH, SHOOTING_WIDTH, 0xffffff));
  private nextShooting = 0;
  private ready = false;

  constructor() {
    this.group.add(this.stars, ...this.skies, this.comet.mesh, ...this.shooting.map((s) => s.mesh), this.asteroid.group);
    // One painting for each planet, and a dimmer one for a big one beside the board, so it never outshines the tiles.
    const materials = new Map<string, THREE.Material>();
    const hang = (name: Hanging, near = false) => {
      const key = name + near;
      if (!materials.has(key)) {
        if (name === 'galaxy') {
          const map = new THREE.CanvasTexture(farGalaxy());
          map.colorSpace = THREE.SRGBColorSpace;
          materials.set(key, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
        } else materials.set(key, name === 'hole' ? holeMaterial(this.time) : planetMaterial(name, this.time, near ? 0.76 : 1));
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materials.get(key)!);
      mesh.renderOrder = -3;
      this.group.add(mesh);
      return mesh;
    };
    for (let turn = 0; turn < 4; turn++) {
      for (let side = 0; side < 2; side++) {
        for (const [name, x, y, size] of TURNS[(turn + side * 2) % 4]) {
          this.hung.push({
            mesh: hang(name, y < 0),
            turn,
            side,
            spot: [x, y, name === 'galaxy' || name === 'hole' ? size : size / discShare(name)],
            hole: name === 'hole',
            moons: name === 'ocean' && x < 0 ? MOONS.map(([moon]) => hang(moon)) : [],
            across: new THREE.Vector3(),
            up: new THREE.Vector3(),
          });
        }
      }
    }
  }

  place(center: THREE.Vector3, _viewSize: number, _tiles: SceneryTiles): void {
    this.group.position.set(center.x, 0, center.z);
    // A first comet soon after arriving, then one every so often. Falling stars stay where they were.
    this.ready = false;
  }

  /** Hang each planet where its own turn of the camera sees it. The ceiling's view is the ground's turned half over between the floors. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const middle = this.group.position.clone().setY(MIDDLE_Y);
    for (const view of views) view.updateProjectionMatrix();
    for (const { mesh, turn, side, spot, hole, moons, across, up } of this.hung) {
      const view = views[turn];
      const eye = view.position.clone();
      const [x, y, size] = spot;
      const tall = 2 * STREAK_DISTANCE * Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * size;
      mesh.position.set(x, y, 0.5).unproject(view).sub(view.position).normalize().multiplyScalar(STREAK_DISTANCE).add(view.position);
      if (y < 0) {
        // Midway round to the next turn, as low as brings its middle to the edge of the screen: the same from both.
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(view.quaternion);
        const round = new THREE.Vector3(right.z, 0, -right.x).add(right).normalize();
        const seen = new THREE.Vector3();
        for (let angle = 30; angle < 70; angle++) {
          const a = THREE.MathUtils.degToRad(angle);
          mesh.position.copy(round).multiplyScalar(Math.sin(a)).setY(-Math.cos(a)).multiplyScalar(STREAK_DISTANCE).add(middle);
          if (seen.copy(mesh.position).project(view).x > x) break;
        }
      }
      mesh.quaternion.copy(view.quaternion);
      if (side) {
        const over = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(view.quaternion), Math.PI);
        mesh.position.sub(middle).applyQuaternion(over).add(middle);
        eye.sub(middle).applyQuaternion(over).add(middle);
        mesh.quaternion.premultiply(over);
      }
      if (hole) {
        // Where on the painted sky it stands from here, for the clouds to wind into.
        const ray = new THREE.Ray(eye, mesh.position.clone().sub(eye).normalize());
        const dir = ray.intersectSphere(new THREE.Sphere(this.group.position, SKY_RADIUS), new THREE.Vector3())!.sub(this.group.position).normalize();
        const out = Math.acos(Math.abs(dir.y)) / SKY_REACH / 2 / Math.hypot(dir.x, dir.z);
        this.skies[side].material.uniforms.uHole.value.set(dir.x * out, dir.z * out);
      }
      mesh.position.sub(this.group.position);
      mesh.scale.setScalar(tall);
      if (y < 0) {
        // Seen from two turns: facing the board between them, it looks round enough from both.
        mesh.up.set(0, side ? -1 : 1, 0);
        mesh.lookAt(middle);
      }
      const radius = (tall * discShare('ocean')) / 2;
      across.set(radius, radius * 0.3, 0).applyQuaternion(mesh.quaternion);
      up.set(-radius * 0.08, radius * 0.26, 0).applyQuaternion(mesh.quaternion);
      moons.forEach((moon, i) => {
        moon.quaternion.copy(mesh.quaternion);
        moon.scale.setScalar((radius * 2 * MOONS[i][3]) / discShare(MOONS[i][0]));
      });
    }
  }

  /** The asteroid sets off across the sky as seen right now, and keeps to that way if the view turns. */
  private launchAsteroid(seconds: number, camera: THREE.Camera): void {
    const side = Math.random() < 0.5 ? 1 : -1;
    const at = (x: number, y: number, out: THREE.Vector3) =>
      out.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(ASTEROID_DISTANCE).add(camera.position).sub(this.group.position);
    at(side * 1.35, 0.62, this.asteroidFrom);
    at(side * -1.35, 0.44, this.asteroidTo);
    this.asteroidBorn = seconds;
    this.asteroidHeard = false;
    const { group } = this.asteroid;
    group.visible = true;
    // Its chunks trail behind it.
    group.scale.set(ASTEROID_SIZE, ASTEROID_SIZE, ASTEROID_SIZE);
    group.quaternion.copy(camera.quaternion);
    if (side > 0) group.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI));
  }

  private fallingStar(seconds: number, camera: THREE.Camera, side: number): void {
    const free = this.shooting.find((s) => !s.mesh.visible);
    if (!free) return;
    const [x, y] = [Math.random() * 1.6 - 0.8, 0.72 + Math.random() * 0.24];
    free.launch(seconds, SHOOTING_SECONDS, camera, [x, y], [x + side * 0.3, y - 0.2]);
  }

  update(seconds: number, _dt: number, canvasHeight: number, camera: THREE.Camera): void {
    const { uTime, uScale } = (this.stars.material as THREE.ShaderMaterial).uniforms;
    uTime.value = seconds;
    this.time.value = seconds;
    uScale.value = canvasHeight / 850;
    for (const { mesh, moons, across, up } of this.hung) {
      moons.forEach((moon, i) => {
        const [, out, speed] = MOONS[i];
        const a = seconds * speed + i * 2;
        moon.position.copy(mesh.position).addScaledVector(across, Math.cos(a) * out).addScaledVector(up, Math.sin(a) * out);
        // Round the back on the upper half of its way.
        moon.renderOrder = Math.sin(a) > 0 ? -4 : -2;
      });
    }

    if (!this.ready) {
      this.ready = true;
      this.nextComet = seconds + 6;
      this.nextShooting = seconds + 2;
      this.nextShower = seconds + 14;
      this.showerLeft = 0;
      this.asteroidBorn = seconds + 3 - ASTEROID_SECONDS - ASTEROID_GAP;
      this.asteroid.group.visible = false;
    }
    if (seconds >= this.nextComet) {
      this.nextComet = seconds + COMET_GAP[0] + Math.random() * (COMET_GAP[1] - COMET_GAP[0]);
      // Across the open sky above the planet's edge, from either side, sinking behind it.
      const side = Math.random() < 0.5 ? 1 : -1;
      this.comet.launch(seconds, COMET_SECONDS, camera, [side * 1.2, 0.92], [side * -0.75, 0.42]);
    }
    if (seconds >= this.nextShooting) {
      // A shower's stars all fall the same way; the lone ones either way.
      if (!this.showerLeft && seconds >= this.nextShower) {
        this.showerLeft = SHOWER_STARS;
        this.showerSide = Math.random() < 0.5 ? 1 : -1;
        this.nextShower = seconds + SHOWER_GAP[0] + Math.random() * (SHOWER_GAP[1] - SHOWER_GAP[0]);
      }
      this.fallingStar(seconds, camera, this.showerLeft ? this.showerSide : Math.random() < 0.5 ? 1 : -1);
      if (this.showerLeft) this.showerLeft--;
      this.nextShooting = seconds + (this.showerLeft ? SHOWER_STEP : SHOOTING_GAP[0] + Math.random() * (SHOOTING_GAP[1] - SHOOTING_GAP[0]));
    }
    const crossed = (seconds - this.asteroidBorn) / ASTEROID_SECONDS;
    if (crossed >= 1) this.asteroid.group.visible = false;
    if (!this.asteroidHeard && this.asteroid.group.visible && crossed > ASTEROID_HEARD && crossed < 0.6) {
      // Tried until it's heard, joining it part way: a browser is silent until the first key or click.
      this.asteroidHeard = this.cue?.('asteroid', (crossed - ASTEROID_HEARD) * ASTEROID_SECONDS) ?? true;
    }
    if (seconds >= this.asteroidBorn + ASTEROID_SECONDS + ASTEROID_GAP) this.launchAsteroid(seconds, camera);
    else if (this.asteroid.group.visible) this.asteroid.group.position.lerpVectors(this.asteroidFrom, this.asteroidTo, crossed);
    this.asteroid.rocks.forEach((rock, i) => rock.rotation.set(seconds * (0.35 + i * 0.13), seconds * (0.22 + i * 0.09), i));
    this.comet.update(seconds, camera);
    for (const s of this.shooting) s.update(seconds, camera);
  }
}
