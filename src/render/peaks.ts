import * as THREE from 'three';
import { AerieRing } from './aerie';
import { HUB, makePetals, millSails, millTower, sailAngle } from './gale';
import { Box, hudBoxes } from './spires';
import { Scenery, SceneryTiles, cloudTexture, intoTheSky, seeded } from './scenery';

/** The bright pale haze everything far below sinks into: it's what keeps this world of stone from feeling heavy. */
const HAZE = 0xe2e7ea;
/** Grey, like the slate of the board (sandstone was tried on 2026-12-26 and didn't fit it). */
const ROCK_LIGHT = 0xa9adb3;
const ROCK_DARK = 0x6a6f77;
const CLOUD = 0xffffff;

/** Spires: how many, how far out, and where they stand. Their tops stop far under the board. */
const SPIRES = 150;
const SPIRE_SHAPES = 3;
const FIELD_RADIUS = 165;
const SPIRE_BASE = -95;
const SPIRE_TOP_NEAR = -40;
const SPIRE_TOP_FAR = -24;
const CLOUD_LEVELS = [-62, -50];

/** Windmills on the peaks below, and their size. */
const MILLS = 3;
const FAR_MILL = 2.3;
/** How far a far mill keeps from the board and from the next one, in half-widths of the screen. */
const MILL_CLEAR = 0.03;
const MILL_APART = 0.55;
/** Motion, kept apart so it can be turned down. If it runs slowly, cut cloud streamers, then depth clouds, with the mills, petals, gusts and birds last. */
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

/** Windy Peaks' surroundings: weathered grey spires in pale haze, windmills on them, wind-carved rock with nests, pennants, kites and birds, racing cloud, streamers off the peaks, gusts and heather petals. The wind blows along +x. */
export class PeaksScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 1 },
    uHaze: { value: new THREE.Color(HAZE) },
    uLight: { value: new THREE.Color(ROCK_LIGHT) },
    uDark: { value: new THREE.Color(ROCK_DARK) },
    uSpread: { value: 6 },
  };
  private clouds: THREE.CanvasTexture[] = [];
  private farSails!: THREE.InstancedMesh;
  private farTowers!: THREE.InstancedMesh;
  /** Every pillar top a mill could stand on. */
  private millTops: THREE.Vector3[] = [];
  private farMills: { at: THREE.Vector3; turn: THREE.Quaternion; from: THREE.Vector2; size: number }[] = [];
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

  frame(views: THREE.PerspectiveCamera[], board: THREE.Vector3[]): void {
    const rnd = seeded(53);
    const landmarks = views.map((cam) => this.aerie.millBehind(cam));
    this.farMills = settleMills(this.millTops, views, board, this.group.position, hudBoxes(), landmarks).flatMap((mills, v) => {
      const { x, z } = views[v].position;
      const from = new THREE.Vector2(x - this.group.position.x, z - this.group.position.z).normalize();
      // Mostly facing the camera of its own turn: the sails are on the model's -z side.
      return mills.map((at) => ({
        at,
        from,
        size: 0,
        turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-from.x, -from.y) + (rnd() - 0.5) * 1.1),
      }));
    });
    this.farTowers.count = this.farSails.count = this.farMills.length;
  }

  /** Each of the camera's turns has its own far mills, as it has its own landmark: they shrink away as the view swings round. */
  private turnMills(seconds: number, camera: THREE.Camera): void {
    const view = new THREE.Vector2(camera.position.x - this.group.position.x, camera.position.z - this.group.position.z).normalize();
    let resized = false;
    this.farMills.forEach((mill, i) => {
      const size = Math.max(THREE.MathUtils.smoothstep(view.dot(mill.from), 0.75, 0.97), 0.0001);
      if (size !== mill.size) {
        mill.size = size;
        this.farTowers.setMatrixAt(i, new THREE.Matrix4().compose(mill.at, mill.turn, sailSize.setScalar(FAR_MILL * size)));
        resized = true;
      }
      this.farSails.setMatrixAt(i, sailMatrix(mill, sailAngle(seconds, i)));
    });
    if (resized) this.farTowers.instanceMatrix.needsUpdate = true;
    this.farSails.instanceMatrix.needsUpdate = true;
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

    this.turnMills(seconds, camera);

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
          '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;\nuniform vec3 uLight;\nuniform vec3 uDark;\nvarying vec3 vLocal;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Layers of rock: soft bands of two widths, slightly tilted so they don't look ruled.
          float strata = vLocal.y * 34.0 + vLocal.x * 2.5;
          float bands = 0.5 + 0.3 * sin(strata) + 0.2 * sin(strata * 2.7 + 1.3);
          diffuseColor.rgb = mix(uDark, uLight, smoothstep(0.25, 0.75, bands));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          // Down a pillar is into the depths: only the tops stand clear of the haze.
          gl_FragColor.rgb = mix(uHaze, gl_FragColor.rgb, smoothstep(0.5, 0.92, vLocal.y) * 0.8 + 0.2);
          ${intoTheSky(0.06, 0.86)}`,
        );
    };

    const field = pillars();
    const perShape = field.length / SPIRE_SHAPES;
    const meshes = Array.from({ length: SPIRE_SHAPES }, (_, shape) => new THREE.InstancedMesh(spireGeometry(shape), mat, perShape));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const peakTops: THREE.Vector3[] = [];
    field.forEach(({ x, z, top, reach, width, depth, turn }, i) => {
      m.compose(
        new THREE.Vector3(x, SPIRE_BASE, z),
        q.setFromAxisAngle(up, turn),
        new THREE.Vector3(width, top - SPIRE_BASE, depth),
      );
      meshes[i % SPIRE_SHAPES].setMatrixAt(Math.floor(i / SPIRE_SHAPES), m);
      if (peakTops.length < STREAMERS && reach > 0.03 && reach < 0.4 && i % 2 === 0) peakTops.push(new THREE.Vector3(x, top, z));
    });
    this.millTops = millSpots(field);
    const parts: THREE.Object3D[] = [this.makeStreamers(peakTops), ...this.makeMills()];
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

  /** Windmills standing on the peaks below; `frame` puts each on its pillar. */
  private makeMills(): THREE.InstancedMesh[] {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.05, 0.8)}`);
    };
    const towers = (this.farTowers = new THREE.InstancedMesh(millTower(), mat, MILLS * 4));
    this.farSails = new THREE.InstancedMesh(millSails(), mat, MILLS * 4);
    towers.count = this.farSails.count = 0;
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
const sailSize = new THREE.Vector3();
const sailAt = new THREE.Matrix4();
const FORWARD = new THREE.Vector3(0, 0, 1);

interface Pillar {
  x: number;
  z: number;
  top: number;
  /** How far out it stands: 0 nearest the board, 1 at the field's edge. */
  reach: number;
  width: number;
  depth: number;
  turn: number;
}

/** Where every pillar below stands, the same on each visit. */
export function pillars(): Pillar[] {
  const rnd = seeded(29);
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const count = Math.floor(SPIRES / SPIRE_SHAPES) * SPIRE_SHAPES;
  return Array.from({ length: count }, (_, i) => {
    // None directly under the board's middle, where a pillar would sit behind the gaps at its largest.
    const r = 12 + (FIELD_RADIUS - 12) * ((i + 0.5) / count) ** 0.7;
    const a = i * GOLDEN;
    const reach = (r - 12) / (FIELD_RADIUS - 12);
    const top = THREE.MathUtils.lerp(SPIRE_TOP_NEAR, SPIRE_TOP_FAR, reach) - rnd() * 9;
    const width = 6 + rnd() * 5 + reach * 11;
    const turn = rnd() * 6.28;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, top, reach, width, turn, depth: width * (0.75 + rnd() * 0.4) };
  });
}

/** The pillar tops a mill could stand on: near enough to make it out, and wide enough to hold all of its foot. */
export const millSpots = (field: Pillar[]) => field.filter((p) => p.reach < 0.6 && Math.min(p.width, p.depth) > 8).map((p) => new THREE.Vector3(p.x, p.top - 0.8, p.z));

/** The outline of some points on the screen, counterclockwise. */
function outline(points: THREE.Vector2[]): THREE.Vector2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: THREE.Vector2[]) => {
    const out: THREE.Vector2[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
const cross = (a: THREE.Vector2, b: THREE.Vector2, p: THREE.Vector2) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** How far a point on the screen is outside an outline; negative inside. */
function outside(shape: THREE.Vector2[], p: THREE.Vector2): number {
  return Math.max(...shape.map((a, i) => {
    const b = shape[(i + 1) % shape.length];
    return -cross(a, b, p) / (a.distanceTo(b) || 1);
  }));
}

/**
 * Pillars for the far mills, up to three for each of the camera's four turns (the user, 2026-12-26: "a bit more spread
 * out rather than under the stage"): never behind the board or the landmark's own mill (`landmarks`, one for each
 * turn), and as far from each other as they can be.
 */
export function settleMills(tops: THREE.Vector3[], views: THREE.PerspectiveCamera[], board: THREE.Vector3[], center: THREE.Vector3, hud: Box[] = [], landmarks: THREE.Vector3[] = []): THREE.Vector3[][] {
  return views.map((cam, v) => {
    cam.updateMatrixWorld();
    const flat = (p: THREE.Vector3) => {
      const q = p.clone().project(cam);
      return new THREE.Vector2(q.x, q.y);
    };
    const shape = outline(board.map(flat));
    const spots = tops.flatMap((top) => {
      const world = top.clone().add(center);
      // Behind the camera, it isn't on the screen at all.
      if (world.clone().applyMatrix4(cam.matrixWorldInverse).z > -1) return [];
      // Its foot, its hub, its cap, and the reach of its sails.
      const [foot, hub, cap] = [0, 1.6, 3.4].map((h) => flat(world.clone().setY(world.y + h * FAR_MILL)));
      const reach = (cap.y - foot.y) * 0.35;
      const points = [foot, hub, cap, ...[-1, 1].map((s) => new THREE.Vector2(hub.x + s * reach, hub.y))];
      const shows = Math.abs(hub.x) < 0.95 && foot.y > -0.92 && cap.y < 0.6;
      const clear = points.every((p) => outside(shape, p) >= MILL_CLEAR && !hud.some((b) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1));
      return shows && clear ? [{ top, hub }] : [];
    });
    const taken = landmarks[v] ? [flat(landmarks[v])] : [];
    const picked: THREE.Vector3[] = [];
    while (picked.length < MILLS && spots.length) {
      const room = ({ hub }: { hub: THREE.Vector2 }) => Math.min(9, ...taken.map((t) => t.distanceTo(hub)));
      const best = spots.reduce((a, b) => (room(b) > room(a) ? b : a));
      if (room(best) < MILL_APART) break;
      picked.push(best.top);
      taken.push(best.hub);
    }
    return picked;
  });
}

/** A far mill's sails, turned round its hub. The matrix is reused. */
function sailMatrix({ at, turn, size }: { at: THREE.Vector3; turn: THREE.Quaternion; size: number }, angle: number): THREE.Matrix4 {
  hub.copy(HUB).multiplyScalar(FAR_MILL * size).applyQuaternion(turn).add(at);
  return sailAt.compose(hub, spin.setFromAxisAngle(FORWARD, angle).premultiply(turn), sailSize.setScalar(FAR_MILL * size));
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
