import * as THREE from 'three';
import { AerieRing } from './aerie';
import { HUB, makePetals, millSails, millTower, sailAngle } from './gale';
import { Scenery, SceneryTiles, cloudTexture, intoTheSky, seeded } from './scenery';

/** The bright pale haze everything far below sinks into: it's what keeps this world of stone from feeling heavy. */
const HAZE = 0xe9e8e2;
/** Sandstone, with alpine grass on top. */
const ROCK_LIGHT = 0xd9b896;
const ROCK_DARK = 0x96705c;
const GRASS = 0x9db765;
const CLOUD = 0xffffff;

/** Spires: how many, how far out, and where they stand. Their tops stop far under the board. */
const SPIRES = 150;
const SPIRE_SHAPES = 3;
const FIELD_RADIUS = 165;
const SPIRE_BASE = -95;
const SPIRE_TOP_NEAR = -40;
const SPIRE_TOP_FAR = -24;
const CLOUD_LEVELS = [-62, -50];

/** Motion, kept apart so it can be turned down. If it runs slowly, cut cloud streamers, then depth clouds, with the mills, petals, gusts and birds last. */
/** Windmills on the peaks below, and their size. */
const MILLS = 9;
const FAR_MILL = 1.9;
const STREAMERS = 14;
const STREAMER_SPEED = 0.1;
const CLOUD_SPEED = 0.04;
const GUSTS = 12;
const GUST_SECONDS = 1.7;
/** A gust fades out this close to a pad, so it can't be mistaken for that pad's own wind streaks. */
const PAD_CLEARANCE = 1.3;

interface Gust {
  mesh: THREE.Mesh;
  /** When its next pass begins, in seconds. */
  at: number;
  z: number;
  y: number;
  from: number;
  length: number;
}

/** Windy Peaks' surroundings: sandstone peaks topped with grass in pale haze, windmills on them, wind-carved rock with nests, pennants, kites and birds, racing cloud, streamers off the peaks, gusts and heather petals. The wind blows along +x. */
export class PeaksScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 1 },
    uHaze: { value: new THREE.Color(HAZE) },
    uLight: { value: new THREE.Color(ROCK_LIGHT) },
    uDark: { value: new THREE.Color(ROCK_DARK) },
    uGrass: { value: new THREE.Color(GRASS) },
    uSpread: { value: 6 },
  };
  private clouds: THREE.CanvasTexture[] = [];
  private farSails!: THREE.InstancedMesh;
  private farMills: { at: THREE.Vector3; turn: THREE.Quaternion }[] = [];
  private gusts: Gust[] = [];
  private pads: { x: number; z: number }[] = [];
  private spread = 6;
  private streamerMap: THREE.CanvasTexture;
  readonly aerie = new AerieRing(this.uniforms);

  constructor() {
    this.streamerMap = cloudTexture(83);
    this.group.add(this.makeHazeFloor(), ...this.makeSpires(), ...this.makeClouds(), this.aerie.group);
    this.group.add(makePetals(this.uniforms));
    this.makeGusts();
  }

  place(center: THREE.Vector3, viewSize: number, { pads }: SceneryTiles): void {
    this.group.position.set(center.x, 0, center.z);
    this.spread = viewSize * 0.7;
    this.pads = pads.map((c) => ({ x: c.x - center.x, z: c.z - center.z }));
    this.aerie.place(center, viewSize);
    this.uniforms.uSpread.value = this.spread;
    this.gusts.forEach((g, i) => {
      g.mesh.visible = false;
      g.at = this.uniforms.uTime.value + 1.4 + i * 0.3;
    });
  }

  update(seconds: number, _dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.uniforms.uTime.value = seconds;
    this.uniforms.uHeight.value = canvasHeight;
    this.aerie.update(seconds, camera);
    this.streamerMap.offset.x = -seconds * STREAMER_SPEED;

    // Racing along the wind, the nearer sheet faster.
    this.clouds.forEach((tex, i) => {
      tex.offset.x = -seconds * CLOUD_SPEED * (i ? 1.4 : 1);
    });

    this.farMills.forEach((mill, i) => this.farSails.setMatrixAt(i, sailMatrix(mill, sailAngle(seconds, i))));
    this.farSails.instanceMatrix.needsUpdate = true;

    for (const g of this.gusts) {
      const t = (seconds - g.at) / GUST_SECONDS;
      if (t < 0) continue;
      if (t >= 1) {
        g.mesh.visible = false;
        g.at = seconds + 0.2 + Math.random() * 1.5;
        g.z = (Math.random() * 2 - 1) * this.spread * 1.3;
        g.y = 0.4 + Math.random() * 2.4;
        g.from = -this.spread * 1.4 - Math.random() * 3;
        g.length = 3 + Math.random() * 4.5;
        continue;
      }
      const x = g.from + t * (this.spread * 2.8 + 6);
      g.mesh.visible = true;
      g.mesh.position.set(x, g.y, g.z);
      g.mesh.scale.x = g.length;
      const clear = this.padDistance(x, g.z, g.length / 2);
      const fade = THREE.MathUtils.smoothstep(clear, PAD_CLEARANCE * 0.6, PAD_CLEARANCE);
      (g.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.9 * fade;
    }
  }

  /** How far the streak's nearest point is from any pad, measured on the ground. */
  private padDistance(x: number, z: number, half: number): number {
    let best = Infinity;
    for (const p of this.pads) {
      const dx = Math.max(Math.abs(p.x - x) - half, 0);
      best = Math.min(best, Math.hypot(dx, p.z - z));
    }
    return best;
  }

  private makeHazeFloor(): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({ color: 0xbfc5cb, transparent: true, depthWrite: false });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.3, 0.92)}`);
    };
    const floor = new THREE.Mesh(new THREE.CircleGeometry(FIELD_RADIUS * 1.25, 48), mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -70;
    floor.renderOrder = -6;
    floor.frustumCulled = false;
    return floor;
  }

  /** Instanced pillars, with a depth-only pass first so the fade into the sky never shows one through another. */
  private makeSpires(): THREE.Object3D[] {
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    depthOnly.polygonOffset = true;
    depthOnly.polygonOffsetFactor = 1;
    depthOnly.polygonOffsetUnits = 1;

    const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;\nuniform vec3 uLight;\nuniform vec3 uDark;\nuniform vec3 uGrass;\nvarying vec3 vLocal;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Layers of rock: soft bands of two widths, slightly tilted so they don't look ruled.
          float strata = vLocal.y * 34.0 + vLocal.x * 2.5;
          float bands = 0.5 + 0.3 * sin(strata) + 0.2 * sin(strata * 2.7 + 1.3);
          diffuseColor.rgb = mix(uDark, uLight, smoothstep(0.25, 0.75, bands));
          // Grass over the top, hanging a little way down in ragged tongues.
          float around = atan(vLocal.z, vLocal.x);
          float hem = 0.952 + 0.005 * sin(around * 3.0 + vLocal.y * 9.0) + 0.0035 * sin(around * 8.0 + 2.0) + 0.002 * sin(around * 19.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.92 + 0.1 * sin(vLocal.x * 23.0) * sin(vLocal.z * 19.0)), smoothstep(hem, hem + 0.005, vLocal.y));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          // Down a pillar is into the depths: only the tops stand clear of the haze.
          gl_FragColor.rgb = mix(uHaze, gl_FragColor.rgb, smoothstep(0.5, 0.92, vLocal.y) * 0.8 + 0.2);
          ${intoTheSky(0.06, 0.86)}`,
        );
    };

    const rnd = seeded(29);
    const perShape = Math.floor(SPIRES / SPIRE_SHAPES);
    const meshes = Array.from({ length: SPIRE_SHAPES }, (_, shape) => new THREE.InstancedMesh(spireGeometry(shape), mat, perShape));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const GOLDEN = Math.PI * (3 - Math.sqrt(5));
    const count = perShape * SPIRE_SHAPES;
    const peakTops: THREE.Vector3[] = [];
    const millTops: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      // None directly under the board's middle, where a pillar would sit behind the gaps at its largest.
      const r = 12 + (FIELD_RADIUS - 12) * ((i + 0.5) / count) ** 0.7;
      const a = i * GOLDEN;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const reach = (r - 12) / (FIELD_RADIUS - 12);
      const top = THREE.MathUtils.lerp(SPIRE_TOP_NEAR, SPIRE_TOP_FAR, reach) - rnd() * 9;
      const width = 6 + rnd() * 5 + reach * 11;
      m.compose(
        new THREE.Vector3(x, SPIRE_BASE, z),
        q.setFromAxisAngle(up, rnd() * 6.28),
        new THREE.Vector3(width, top - SPIRE_BASE, width * (0.75 + rnd() * 0.4)),
      );
      meshes[i % SPIRE_SHAPES].setMatrixAt(Math.floor(i / SPIRE_SHAPES), m);
      if (peakTops.length < STREAMERS && reach > 0.03 && reach < 0.4 && i % 2 === 0) peakTops.push(new THREE.Vector3(x, top, z));
      if (millTops.length < MILLS && reach > 0.02 && reach < 0.5 && i % 4 === 3) millTops.push(new THREE.Vector3(x, top - 0.5, z));
    }
    const parts: THREE.Object3D[] = [this.makeStreamers(peakTops), ...this.makeMills(millTops)];
    for (const mesh of meshes) {
      const depth = new THREE.InstancedMesh(mesh.geometry, depthOnly, mesh.count);
      depth.instanceMatrix = mesh.instanceMatrix;
      mesh.frustumCulled = depth.frustumCulled = false;
      depth.renderOrder = -5;
      mesh.renderOrder = -4;
      parts.push(depth, mesh);
    }
    return parts;
  }

  /** Windmills standing on the peaks below, each turned a little its own way. */
  private makeMills(tops: THREE.Vector3[]): THREE.InstancedMesh[] {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.05, 0.8)}`);
    };
    const towers = new THREE.InstancedMesh(millTower(), mat, tops.length);
    this.farSails = new THREE.InstancedMesh(millSails(), mat, tops.length);
    const rnd = seeded(53);
    const size = new THREE.Vector3(FAR_MILL, FAR_MILL, FAR_MILL);
    tops.forEach((at, i) => {
      // Mostly facing back toward the board, so their sails show.
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(at.x, at.z) + (rnd() - 0.5) * 0.9);
      this.farMills.push({ at, turn });
      towers.setMatrixAt(i, new THREE.Matrix4().compose(at, turn, size));
      this.farSails.setMatrixAt(i, sailMatrix({ at, turn }, 0));
    });
    for (const mesh of [towers, this.farSails]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = -3.5;
    }
    return [towers, this.farSails];
  }

  /** Long tails of white cloud pouring off the peak tops, downwind: the wind you can see from far away. */
  private makeStreamers(tops: THREE.Vector3[]): THREE.InstancedMesh {
    const sheet = new THREE.PlaneGeometry(1, 1);
    sheet.rotateX(-Math.PI / 2);
    sheet.translate(0.5, 0, 0);
    this.streamerMap.repeat.set(1.4, 0.5);
    const mat = new THREE.MeshBasicMaterial({ color: CLOUD, map: this.streamerMap, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;\nvarying vec2 vSheet;')
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          // Thick at the peak, thinning downwind and toward its edges. The puffs alone are too faint to read this far off.
          float across = 1.0 - abs(vSheet.y - 0.5) * 2.0;
          float tail = smoothstep(0.0, 0.05, vSheet.x) * pow(1.0 - vSheet.x, 1.3);
          gl_FragColor.a = min(gl_FragColor.a * 3.4, 0.95) * tail * smoothstep(0.0, 0.5, across);
          ${intoTheSky(0.1, 0.8)}`,
        );
    };
    const streamers = new THREE.InstancedMesh(sheet, mat, tops.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const rnd = seeded(47);
    tops.forEach((top, i) => {
      m.compose(
        new THREE.Vector3(top.x, top.y + 1.5, top.z),
        q.setFromAxisAngle(up, (rnd() - 0.5) * 0.24),
        new THREE.Vector3(30 + rnd() * 22, 1, 6 + rnd() * 4),
      );
      streamers.setMatrixAt(i, m);
    });
    streamers.frustumCulled = false;
    streamers.renderOrder = -3;
    return streamers;
  }

  /** Two sheets of streaked cloud racing between the spires. */
  private makeClouds(): THREE.Mesh[] {
    return CLOUD_LEVELS.map((y, i) => {
      const tex = cloudTexture(41 + i * 17);
      // Squeezed across the wind, so the puffs stretch out into streaks along it.
      tex.repeat.set(1.3, i ? 6 : 4.5);
      this.clouds.push(tex);
      const mat = new THREE.MeshBasicMaterial({ color: CLOUD, map: tex, transparent: true, depthWrite: false, opacity: i ? 0.55 : 0.8 });
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.2, 0.85)}`);
      };
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_RADIUS * 2.6, FIELD_RADIUS * 2.6), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.y = y;
      plane.renderOrder = -2 + i * 0.5;
      plane.frustumCulled = false;
      return plane;
    });
  }

  /** Thin flat white streaks tapered at both ends. They fade near pads, so they can't pass for a pad's own wind lines. */
  private makeGusts(): void {
    const shape = new THREE.Shape();
    shape.moveTo(-0.5, 0);
    shape.quadraticCurveTo(0, 0.05, 0.5, 0);
    shape.quadraticCurveTo(0, -0.05, -0.5, 0);
    const geom = new THREE.ShapeGeometry(shape, 8);
    geom.rotateX(-Math.PI / 2);
    for (let i = 0; i < GUSTS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.gusts.push({ mesh, at: 0, z: 0, y: 1, from: -10, length: 3 });
    }
  }
}

const spin = new THREE.Quaternion();
const hub = new THREE.Vector3();
const sailSize = new THREE.Vector3(FAR_MILL, FAR_MILL, FAR_MILL);
const sailAt = new THREE.Matrix4();
const FORWARD = new THREE.Vector3(0, 0, 1);

/** A far mill's sails, turned round its hub. The matrix is reused. */
function sailMatrix({ at, turn }: { at: THREE.Vector3; turn: THREE.Quaternion }, angle: number): THREE.Matrix4 {
  hub.copy(HUB).multiplyScalar(FAR_MILL).applyQuaternion(turn).add(at);
  return sailAt.compose(hub, spin.setFromAxisAngle(FORWARD, angle).premultiply(turn), sailSize);
}

/** A weathered pillar, one unit wide and high: ledges and hollows down its length, and a rounded top. */
function spireGeometry(shape: number): THREE.BufferGeometry {
  const SEGMENTS = 14;
  const RINGS = 24;
  const positions: number[] = [];
  const index: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    const t = ring / RINGS;
    // Only the top rounds off: it closes over the last few rings.
    const cap = t > 0.93 ? Math.sqrt(Math.max(1 - ((t - 0.93) / 0.07) ** 2, 0)) : 1;
    const flare = 1 + (1 - t) ** 2 * 0.5;
    for (let seg = 0; seg <= SEGMENTS; seg++) {
      const a = (seg / SEGMENTS) * Math.PI * 2;
      const lobes = 0.13 * Math.sin(a * (2 + shape) + shape * 2 + t * 3) + 0.06 * Math.sin(a * 5 + t * 8);
      const ledges = 0.1 * Math.sin(t * (17 + shape * 3) + shape) + 0.06 * Math.sin(t * 41 + a);
      const radius = 0.5 * flare * cap * (1 + lobes + ledges);
      positions.push(Math.cos(a) * radius, t, Math.sin(a) * radius);
    }
  }
  const row = SEGMENTS + 1;
  for (let ring = 0; ring < RINGS; ring++) {
    for (let seg = 0; seg < SEGMENTS; seg++) {
      const [a, b, c, d] = [ring * row + seg, ring * row + seg + 1, (ring + 1) * row + seg, (ring + 1) * row + seg + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(index);
  geom.computeVertexNormals();
  return geom;
}
