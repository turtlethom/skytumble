import * as THREE from 'three';
import { Scenery, canvas, fbm, noise2, seeded, softDot } from './scenery';

/**
 * Cinderfall's surroundings (world 9; DESIGN.md *World 9*: "a volcano crater. Gaps show dark depths
 * (smoke, dark rock, a faint glow), so bright lava is only on the board and the far crater walls"). The
 * board hangs inside a crater: a round wall of basalt columns, oxidised maroon in patches, stands far back
 * all round, beyond the camera, with a broken rim against the smoky sky. Lava pours from notches under the
 * rim and falls down the wall into the dark. Below the board there's only darkness with a faint ember glow
 * breathing far down, smoke rising out of it past the board's edges, and sparks drifting up.
 *
 * Like the Hollow's chasm, the rock fades by screen height, so the wall shows only in the top band and the
 * depths open behind and below the board. Nothing hides or appears while the view turns: the ring and its
 * falls look much the same from every side. If it runs slowly, cut the smoke first, then the sparks.
 */

/** Basalt, lit from above; the maroon of the board's oxidised rock; what it all sinks into. */
const ROCK = new THREE.Color(0x2a2627);
const ROCK_LIT = new THREE.Color(0x6b6262);
const MAROON = new THREE.Color(0x5e2f29);
const DEEP = new THREE.Color(0x0e0807);
/** The glow far below, on the rock's lower reaches and over the bottom of the screen. */
const EMBER = new THREE.Color(0xc2401a);
const SMOKE = 0x8d7d74;
const SPARK = 0xffa040;

/**
 * The crater: its wall this far from the board's middle, from its rim (local 0) down into the dark. The
 * camera looks steeply down, so the rim shows only well below the board: `frame` sets it just under the
 * top of the screen from the camera's worst resting turn (RIM_AT), with the smoky sky above it.
 */
const RADIUS = 46;
const RIM = 0;
const BOTTOM = -180;
/** Where the rim sits up the screen, in the view's -1…1 height, and never higher than this under the board. */
const RIM_AT = 0.74;
const RIM_HIGHEST = -12;
/** Rock fades into the dark lower down the screen (see the Hollow's SCREEN_DARK). */
const SCREEN_DARK = 0.42;
const SCREEN_LIT = 0.9;

/** Lava falls down the wall: how many, how wide, how fast the lava runs down them. */
const FALLS = 9;
const FALL_SPEED = 0.16;

/** Motion. Smoke goes first if it runs slowly. */
const SMOKE_PUFFS = 22;
const SMOKE_RISE = 1.1;
const SMOKE_LIFE = 16;
const HAZE_PUFFS = 10;
const SPARKS = 70;
const SPARK_LIFE = 7;

interface Puff {
  sprite: THREE.Sprite;
  age: number;
  x: number;
  z: number;
}

interface Spark {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  x: number;
  z: number;
  y: number;
  rise: number;
  phase: number;
}

interface Haze {
  sprite: THREE.Sprite;
  angle: number;
  speed: number;
  /** Height over the rim, and the height that gives (frame). */
  rise: number;
  y: number;
}

/** Lava running down a fall: bright streaks and dark crust, repeating down its length. */
function fallTexture(): THREE.CanvasTexture {
  const [w, h] = [64, 256];
  const [c, ctx] = canvas(256);
  c.width = w;
  c.height = h;
  const rnd = seeded(41);
  ctx.fillStyle = '#ff6a1e';
  ctx.fillRect(0, 0, w, h);
  const streak = (color: string, count: number, width: number) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const [x, y, len, wd] = [rnd() * w, rnd() * h, 30 + rnd() * 90, width * (0.4 + rnd())];
      for (const dy of [-h, 0, h]) ctx.fillRect(x - wd / 2, y + dy, wd, len);
    }
  };
  streak('#ffb03a', 26, 5);
  streak('#d23a12', 18, 6);
  streak('#ffe27a', 14, 2);
  streak('rgba(60, 18, 8, 0.75)', 9, 4);
  // Darker toward the edges, where the lava is thin over the rock.
  const edge = ctx.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgba(70, 14, 4, 0.9)');
  edge.addColorStop(0.22, 'rgba(70, 14, 4, 0)');
  edge.addColorStop(0.78, 'rgba(70, 14, 4, 0)');
  edge.addColorStop(1, 'rgba(70, 14, 4, 0.9)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A soft puff of smoke: lumps inside a round, fading edge, so a turned sprite never shows its square. */
function smokeTexture(seed: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = canvas(size);
  const rnd = seeded(seed);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * size * 0.2;
    const [x, y, r] = [size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, size * (0.12 + rnd() * 0.14)];
    const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, `rgba(255, 255, 255, ${0.35 + rnd() * 0.3})`);
    puff.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = puff;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalCompositeOperation = 'destination-in';
  const edge = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  edge.addColorStop(0, 'rgba(0, 0, 0, 1)');
  edge.addColorStop(0.6, 'rgba(0, 0, 0, 0.8)');
  edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CraterScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = { uHeight: { value: 1 }, uGlow: { value: 1 } };
  private puffs: Puff[] = [];
  private sparks: Spark[] = [];
  private haze: Haze[] = [];
  private fallMap = fallTexture();
  private spread = 6;
  /** How far the wall is pushed out for this board, as a factor of RADIUS. */
  private reach = 1;
  private ring: THREE.Mesh;
  private falls: THREE.Group;
  /** The wall and its falls, raised or sunk by `frame` so the rim shows. */
  private bowl = new THREE.Group();
  private ray = new THREE.Vector3();

  constructor() {
    this.ring = this.makeWall();
    this.falls = this.makeFalls();
    this.bowl.add(this.ring, this.falls);
    this.bowl.position.y = RIM_HIGHEST - 8;
    this.group.add(this.bowl);
    this.makeSmoke();
    this.makeHaze();
    this.makeSparks();
  }

  /** Unlit: fades into the dark lower down the screen, with the ember glow rising over the bottom. */
  private fadeMaterial(mat: THREE.MeshBasicMaterial, dark: number, lit: number, glow: number, clear = false): THREE.MeshBasicMaterial {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHeight = this.uniforms.uHeight;
      shader.uniforms.uGlow = this.uniforms.uGlow;
      const v = (c: THREE.Color) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uHeight;\nuniform float uGlow;\nvoid main() {')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  float up = gl_FragCoord.y / uHeight;
  ${clear ? 'gl_FragColor.a' : 'gl_FragColor.rgb = mix(' + v(DEEP) + ', gl_FragColor.rgb,'} ${clear ? '*=' : ''} smoothstep(${dark.toFixed(2)}, ${lit.toFixed(2)}, up)${clear ? '' : ')'};
  gl_FragColor.rgb += ${v(EMBER)} * (1.0 - smoothstep(0.0, 0.5, up)) * ${glow.toFixed(2)} * uGlow;`);
    };
    return mat;
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.group.position.set(center.x, 0, center.z);
    this.spread = viewSize * 0.5;
    // A big board's camera stands farther out: push the wall out with it, so it never comes between.
    this.reach = Math.max(1, (viewSize * 0.9 + 28) / RADIUS);
    for (const m of [this.ring, this.falls]) {
      m.scale.set(this.reach, 1, this.reach);
      m.updateMatrix();
    }
    const rnd = seeded(9);
    this.puffs.forEach((p, i) => {
      this.respawn(p, rnd);
      p.age = (i / this.puffs.length) * SMOKE_LIFE;
    });
    this.sparks.forEach((s, i) => {
      this.respawnSpark(s, rnd);
      s.age = (i / this.sparks.length) * s.life;
    });
  }

  /** Sink the crater until its rim shows just under the top of the screen from every resting turn. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const c = this.group.position;
    // Where the rock mostly stands: a little in from RADIUS, since bulges come toward the middle.
    const r = (RADIUS - 7) * this.reach;
    let rim = RIM_HIGHEST;
    for (const cam of views) {
      cam.updateMatrixWorld();
      const p = cam.position;
      const d = this.ray.set(0, RIM_AT, 0.5).unproject(cam).sub(p).normalize();
      const [ox, oz] = [p.x - c.x, p.z - c.z];
      const a = d.x * d.x + d.z * d.z;
      const b = 2 * (ox * d.x + oz * d.z);
      const k = ox * ox + oz * oz - r * r;
      const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * k))) / (2 * a);
      rim = Math.min(rim, p.y + t * d.y);
    }
    this.bowl.position.y = rim;
    for (const h of this.haze) h.y = rim + h.rise;
  }

  update(seconds: number, dt: number, canvasHeight: number): void {
    this.uniforms.uHeight.value = canvasHeight;
    // The glow far below breathes slowly.
    this.uniforms.uGlow.value = 0.85 + Math.sin(seconds * 0.7) * 0.1 + Math.sin(seconds * 1.9) * 0.05;
    this.fallMap.offset.y = seconds * FALL_SPEED;
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age > SMOKE_LIFE) {
        this.respawn(p, Math.random);
        p.age = 0;
      }
      const t = p.age / SMOKE_LIFE;
      p.sprite.position.set(p.x + t * 3, -18 + p.age * SMOKE_RISE, p.z);
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.14;
      p.sprite.scale.setScalar(6 + t * 8);
    }
    for (const s of this.sparks) {
      s.age += dt;
      if (s.age > s.life) {
        this.respawnSpark(s, Math.random);
        s.age = 0;
      }
      const t = s.age / s.life;
      s.sprite.position.set(s.x + Math.sin(seconds * 1.3 + s.phase) * 0.8, s.y + s.age * s.rise, s.z + Math.cos(seconds * 1.1 + s.phase) * 0.6);
      const flicker = 0.75 + Math.sin(seconds * 9 + s.phase * 5) * 0.25;
      (s.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * flicker;
    }
    for (const h of this.haze) {
      h.angle += h.speed * dt;
      const r = (RADIUS - 8) * this.reach;
      h.sprite.position.set(Math.cos(h.angle) * r, h.y, Math.sin(h.angle) * r);
    }
  }

  private respawn(p: Puff, rnd: () => number): void {
    // Just past the board's edges, all round: smoke rises out of the dark beside it, never over it.
    const a = rnd() * Math.PI * 2;
    const r = this.spread + 3 + rnd() * (this.spread + 8);
    p.x = Math.cos(a) * r;
    p.z = Math.sin(a) * r;
  }

  private respawnSpark(s: Spark, rnd: () => number): void {
    const a = rnd() * Math.PI * 2;
    const r = this.spread + 2 + rnd() * (this.spread + 10);
    s.x = Math.cos(a) * r;
    s.z = Math.sin(a) * r;
    s.y = -16 - rnd() * 10;
    s.rise = 2.2 + rnd() * 2;
    s.life = SPARK_LIFE * (0.7 + rnd() * 0.6);
    s.phase = rnd() * 10;
  }

  /**
   * The crater wall: a ring of rock facing the middle, built from upright basalt columns (ridges round the
   * ring), rough with noise, with a few ledges and a broken rim; oxidised maroon in patches, reddened by
   * the glow lower down, shaded by hand into vertex colors.
   */
  /** The rim's height at angle `a`: broken, with a few deep notches. */
  private rimAt(a: number): number {
    const n = this.rimNoise;
    const u = (((a / (Math.PI * 2)) % 1) + 1) % 1;
    // Round the ring without a seam: sample the noise on a circle.
    const [x, z] = [Math.cos(u * Math.PI * 2) * 30 + 40, Math.sin(u * Math.PI * 2) * 30 + 40];
    return RIM + (fbm(n, x * 0.5, z * 0.5, 3) - 0.5) * 15 + (fbm(n, x * 3, z * 3, 2) - 0.5) * 2.5;
  }
  private rimNoise = noise2(59);

  private makeWall(): THREE.Mesh {
    const n = noise2(53);
    const [around, down] = [480, 80];
    const light = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
    const positions: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= down; j++) {
      const v = j / down;
      for (let i = 0; i <= around; i++) {
        const a = ((i % around) / around) * Math.PI * 2;
        const u = (i % around) * ((Math.PI * 2 * RADIUS) / around);
        // Each column runs from its own top on the broken rim, so a deep notch never folds the rock over.
        const top = this.rimAt(a);
        const y = top + (BOTTOM - top) * v ** 1.35;
        // Columns: narrow upright ridges, a little irregular; bulges, gullies and ledge bands over them.
        const col = Math.abs(Math.sin(u * 1.1 + fbm(n, u * 0.05, y * 0.02, 2) * 5)) ** 0.35 * 1.4;
        const rough = fbm(n, u * 0.04, y * 0.04, 4) * 12;
        const band = Math.max(0, Math.sin(y * 0.09 + fbm(n, u * 0.015, 7, 2) * 5)) ** 8 * 4;
        const r = RADIUS - rough - band - col;
        positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      }
    }
    const row = around + 1;
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < around; i++) {
        const [p, q] = [j * row + i, (j + 1) * row + i];
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const normal = new THREE.Vector3();
    const inward = new THREE.Vector3();
    const c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const [x, y, z] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
      normal.fromBufferAttribute(nor, k);
      inward.set(-x, 0, -z).normalize();
      if (normal.dot(inward) < 0) normal.negate();
      const lit = Math.max(0, normal.dot(light));
      const u = Math.atan2(z, x) * RADIUS;
      const grain = fbm(n, u * 0.3, y * 0.3, 2);
      // The dark seams between columns.
      const seam = Math.abs(Math.sin(u * 1.1 + fbm(n, u * 0.05, y * 0.02, 2) * 5));
      const rust = THREE.MathUtils.smoothstep(fbm(n, u * 0.02 + 50, y * 0.025, 3), 0.52, 0.68);
      c.copy(ROCK).lerp(MAROON, rust * 0.8).lerp(ROCK_LIT, lit * 0.75).multiplyScalar((0.7 + grain * 0.6) * (0.45 + 0.55 * seam ** 0.4));
      // The glow far below reddens the rock's lower reaches.
      c.lerp(EMBER, THREE.MathUtils.smoothstep(-y, 30, 150) * 0.35);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = this.fadeMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), SCREEN_DARK, SCREEN_LIT, 0.22);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  /**
   * Lava falls down the wall from notches under the rim: a ribbon hugging the rock, the lava running down
   * it, a soft glow round it and a hot lip where it spills over. Spaced round the ring, so every turn of the
   * view shows a couple on the far wall.
   */
  private makeFalls(): THREE.Group {
    const group = new THREE.Group();
    const rnd = seeded(23);
    const n = noise2(53);
    // Fades out (to clear, not to the dark: over the glow-reddened rock a dark fall showed as a black line) lower down.
    const lava = this.fadeMaterial(new THREE.MeshBasicMaterial({ map: this.fallMap, color: 0xe8d0c0, side: THREE.DoubleSide, transparent: true, depthWrite: false }), 0.5, 0.84, 0, true);
    const lip = new THREE.SpriteMaterial({ map: softDot(), color: 0xff8a30, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let f = 0; f < FALLS; f++) {
      const a = ((f + 0.3 + rnd() * 0.4) / FALLS) * Math.PI * 2;
      const width = 0.9 + rnd() * 0.7;
      const top = this.rimAt(a) - 2.5 - rnd() * 2;
      const length = 70 + rnd() * 30;
      const ribbon = (w: number, out: number) => {
        const geo = new THREE.PlaneGeometry(w, length, 1, 40);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [p.getX(i), p.getY(i)];
          const yy = top - length / 2 + y;
          // Follow the rock's bulges a little, and wander side to side as it falls.
          const wander = (fbm(n, f * 13 + yy * 0.03, 77, 2) - 0.5) * 1.5;
          const bulge = fbm(n, a * RADIUS * 0.04, yy * 0.04, 4) * 12 + Math.max(0, Math.sin(yy * 0.09 + fbm(n, a * RADIUS * 0.015, 7, 2) * 5)) ** 8 * 4;
          p.setXYZ(i, x + wander, yy, -(RADIUS - bulge - out));
        }
        geo.rotateY(-a - Math.PI / 2);
        return geo;
      };
      const fall = new THREE.Mesh(ribbon(width, 2.2), lava);
      const spill = new THREE.Sprite(lip);
      const r = RADIUS - fbm(n, a * RADIUS * 0.04, top * 0.04, 4) * 12 - 2.4;
      spill.position.set(Math.cos(a) * r, top - 1, Math.sin(a) * r);
      spill.scale.setScalar(width * 2.4);
      group.add(fall, spill);
    }
    group.matrixAutoUpdate = false;
    return group;
  }

  private makeSmoke(): void {
    const map = smokeTexture(67);
    for (let i = 0; i < SMOKE_PUFFS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: SMOKE, transparent: true, opacity: 0, depthWrite: false }));
      sprite.material.rotation = i * 1.9;
      this.group.add(sprite);
      this.puffs.push({ sprite, age: 0, x: 0, z: 0 });
    }
  }

  /** Smoke drifting slowly round the crater under its rim, in the top band. */
  private makeHaze(): void {
    const map = smokeTexture(71);
    const rnd = seeded(31);
    for (let i = 0; i < HAZE_PUFFS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: SMOKE, transparent: true, opacity: 0.12, depthWrite: false }));
      sprite.material.rotation = rnd() * 6;
      sprite.scale.set(34 + rnd() * 20, 14 + rnd() * 8, 1);
      this.group.add(sprite);
      const rise = -3 + rnd() * 6;
      this.haze.push({ sprite, angle: (i / HAZE_PUFFS) * Math.PI * 2 + rnd(), speed: 0.006 + rnd() * 0.006, rise, y: RIM_HIGHEST + rise });
    }
  }

  private makeSparks(): void {
    const dot = softDot();
    for (let i = 0; i < SPARKS; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: SPARK, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.scale.setScalar(0.22 + (i % 5) * 0.05);
      this.group.add(sprite);
      this.sparks.push({ sprite, age: 0, life: SPARK_LIFE, x: 0, z: 0, y: 0, rise: 3, phase: 0 });
    }
  }
}
