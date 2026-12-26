import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Butterflies, FOREST_DEPTHS, GROVES, NEAR, canopyRoll, makeGroves, onHill, rabbitSpots } from './grove';
import { Nook, Patch, ShyAnimals, Sunbeams } from './secret';
import { Scenery, intoTheSky, seeded } from './scenery';

/** The haze the treetops fade into, close to the page's sky gradient just above them. */
const HAZE = 0xe2e8b8;
/** Cool blue-greens: the board's warm moss has to stand out against these. Here and there a tree is in flower. */
const CANOPY_COLORS = [0x559f86, 0x6ab488, 0x458d7c, 0x86c68c];
const BLOSSOM_COLORS = [0xee9dbb, 0xf6bfd0, 0xf3adc4];
/** One tree in five is pink, the rest green (the user, 2026-12-26), here, on the hills and in the paintings. */
const BLOSSOMS = 0.2;
const LEAF_COLORS = [0xa8c95a, 0xf3b3c8, 0xc9c65a, 0xf8cfda];

/** Treetops: how many, how far out, and how far down. Far below, they read as a forest rather than as boulders. */
const TREES = 1100;
const NEAR_TREES = 220;
const CANOPY_RADIUS = 135;
const CANOPY_TOP = -24;

/** Motion, kept apart so it can be turned down. If it runs slowly, cut sway, then leaves, then cloud shadows, then pollen, then the sunbeams, with butterflies and animals last. */
const SWAY = 0.06;
const CLOUD_SHADE = 0.16;
const LEAVES = 4;
const POLLEN = 80;

const INTO_THE_SKY = intoTheSky(0.02, 0.86);

interface Leaf {
  mesh: THREE.Mesh;
  phase: number;
  fall: number;
}

/**
 * First Glade's surroundings: a sea of treetops below the board with grassy hills of old trees rising from it, sunbeams across it, a lantern-lit door in the great tree, rabbits hopping on the hills, squirrels running over the treetops, and leaves, pollen and butterflies around it.
 * The big clouds are behind the canvas, in the page (`#sky`), so they hold still when the view turns.
 */
export class ForestScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: 1 },
    uSway: { value: SWAY },
    uShade: { value: CLOUD_SHADE },
    uHaze: { value: new THREE.Color(HAZE) },
  };
  private leaves: Leaf[] = [];
  private pollen: THREE.Points;
  private drift: { phase: number; speed: number }[] = [];
  /** Half the width of the board, which the leaves and pollen keep around. */
  private spread = 6;
  private butterflies = new Butterflies();
  private beams = new Sunbeams();
  private animals: ShyAnimals;
  /** The nearer treetops, for the squirrels to run over: each one's highest point, and its shape's place. */
  private crowns: { top: THREE.Vector3; matrix: THREE.Matrix4; back: THREE.Matrix4; size: number }[] = [];

  constructor() {
    this.group.add(...this.makeCanopy(), makeGroves(this.uniforms), this.butterflies.group);
    this.animals = new ShyAnimals(this.patches(), this.nooks());
    this.group.add(this.beams.mesh, this.animals.group);
    this.makeLeaves();
    this.pollen = this.makePollen();
    this.group.add(this.pollen);
  }

  /** Center the scenery on a level. */
  place(center: THREE.Vector3, viewSize: number): void {
    this.group.position.set(center.x, 0, center.z);
    this.spread = viewSize * 0.65;
    this.butterflies.place(viewSize);
    this.beams.place(viewSize);
    this.leaves.forEach((leaf, i) => this.dropLeaf(leaf, 9 - (i / this.leaves.length) * 13));
    const pos = this.pollen.geometry.attributes.position;
    const rnd = seeded(5);
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, (rnd() * 2 - 1) * this.spread * 1.3, rnd() * 6 - 1, (rnd() * 2 - 1) * this.spread * 1.3);
    }
    pos.needsUpdate = true;
  }

  update(seconds: number, dt: number, canvasHeight: number, camera: THREE.Camera): void {
    this.uniforms.uTime.value = seconds;
    this.uniforms.uHeight.value = canvasHeight;
    this.butterflies.update(seconds);
    this.beams.update(seconds, camera, this.group.position);
    this.animals.update(seconds);

    for (const leaf of this.leaves) {
      const m = leaf.mesh;
      m.position.y -= leaf.fall * dt;
      m.position.x += (0.18 + Math.sin(seconds * 0.7 + leaf.phase) * 0.5) * dt;
      m.position.z += Math.cos(seconds * 0.5 + leaf.phase) * 0.3 * dt;
      m.rotation.x = Math.sin(seconds * 0.9 + leaf.phase) * 0.9;
      m.rotation.z += dt * 0.5;
      if (m.position.y < -5) this.dropLeaf(leaf, 9);
    }

    const pos = this.pollen.geometry.attributes.position;
    const edge = this.spread * 1.3;
    for (let i = 0; i < pos.count; i++) {
      const { phase, speed } = this.drift[i];
      let x = pos.getX(i) + Math.sin(seconds * 0.2 + phase) * speed * dt;
      let y = pos.getY(i) + Math.cos(seconds * 0.17 + phase) * speed * 0.5 * dt + 0.02 * dt;
      if (Math.abs(x) > edge) x = -Math.sign(x) * edge;
      if (y > 5) y = -1;
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;
  }

  /** The rabbits' patches: one on each side of every near hill. */
  private patches(): Patch[] {
    return NEAR.flatMap((g) =>
      [-1, 1].map((side) => ({
        spots: rabbitSpots(g, side).map(([x, z]): [number, number] => [g.x + x, g.z + z]),
        ground: (x: number, z: number) => onHill(g, x - g.x, z - g.z).y,
        size: 1.7,
      })),
    ).filter((p) => p.spots.length > 1);
  }

  /** The squirrels' homes, in treetops round the board, each with a few spots to run between on the leaves about it. */
  private nooks(): Nook[] {
    const size = 1.8;
    return [[0.35, 20], [2.75, 19], [1.25, 17], [4.0, 21], [5.4, 20]].map(([a, r]) => {
      const want = new THREE.Vector3(Math.cos(a) * r, CANOPY_TOP, Math.sin(a) * r);
      const { top: home } = this.crowns.reduce((best, c) => (c.top.distanceTo(want) < best.top.distanceTo(want) ? c : best));
      const near = this.crowns.filter((c) => Math.hypot(c.top.x - home.x, c.top.z - home.z) < c.size * 1.1 + SCAMPER);
      const foot = (x: number, z: number, seconds: number) => leavesAt(near, x, z, seconds).add(SUNK);
      // Spots round the home about as high as it, so no run is a climb: the steadiest near each third of the way round.
      const spot = (turn: number): [number, number] => {
        let best: [number, number] = [home.x, home.z];
        let least = Infinity;
        for (let k = -3; k <= 3; k++) {
          const b = a + turn + k * 0.25;
          const at: [number, number] = [home.x + Math.cos(b) * SCAMPER, home.z + Math.sin(b) * SCAMPER];
          const drop = Math.abs(foot(...at, 0).y - home.y) + Math.abs(foot((at[0] + home.x) / 2, (at[1] + home.z) / 2, 0).y - home.y);
          if (drop < least) [best, least] = [at, drop];
        }
        return best;
      };
      return { stops: [[home.x, home.z], spot(0.4), spot(2.5), spot(4.6)], foot, hide: 1.35 * size, size };
    });
  }

  private dropLeaf(leaf: Leaf, y: number): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * this.spread;
    leaf.mesh.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }

  /**
   * One instanced crown per treetop. Sway, cloud shadows and haze all run in the shader, so motion costs
   * little. A depth-only pass goes first, so each pixel of the fade into the sky shows exactly one crown.
   */
  private makeCanopy(): THREE.Object3D[] {
    const sway = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uSway;\nvarying vec2 vGround;\nvarying float vLift;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec2 root = instanceMatrix[3].xz;
          float phase = root.x * 0.31 + root.y * 0.23;
          // Only the crown moves: the sway grows with height.
          transformed.xz += vec2(sin(uTime * 0.55 + phase), cos(uTime * 0.43 + phase * 1.3)) * uSway * position.y;
          vGround = root;
          vLift = position.y;`,
        );
    };

    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    depthOnly.polygonOffset = true;
    depthOnly.polygonOffsetFactor = 1;
    depthOnly.polygonOffsetUnits = 1;
    depthOnly.onBeforeCompile = sway;

    const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
    mat.onBeforeCompile = (shader) => {
      sway(shader);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uHeight;\nuniform float uShade;\nuniform vec3 uHaze;\nvarying vec2 vGround;\nvarying float vLift;',
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          // Shaded where crowns meet, sunlit on top: this is what makes them read as soft and round.
          gl_FragColor.rgb *= mix(0.62, 1.08, smoothstep(0.0, 0.85, vLift));
          // Slow patches of shade, as if big clouds were passing overhead.
          float passing = 0.5 + 0.5 * sin(vGround.x * 0.09 + uTime * 0.05) * sin(vGround.y * 0.11 - uTime * 0.04 + 1.7);
          gl_FragColor.rgb *= 1.0 - uShade * smoothstep(0.35, 0.8, passing);
          ${INTO_THE_SKY}`,
        );
    };

    // The forest floor's shade, seen in any gap between crowns, so the sky never shows through from below.
    const floorMat = new THREE.MeshBasicMaterial({ color: FOREST_DEPTHS, transparent: true, depthWrite: false });
    floorMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${INTO_THE_SKY}`);
    };
    const floor = new THREE.Mesh(new THREE.CircleGeometry(CANOPY_RADIUS * 1.2, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = CANOPY_TOP - 12;
    floor.renderOrder = -3;
    floor.frustumCulled = false;

    // Crowns close under the board fill much of the screen, so they get finer shapes than distant ones.
    const near = new THREE.InstancedMesh(crownGeometry(16, 5), mat, NEAR_TREES);
    const far = new THREE.InstancedMesh(crownGeometry(9, 3), mat, TREES - NEAR_TREES);
    const rnd = seeded(11);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    const GOLDEN = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < TREES; i++) {
      // Packed under the board and sparser, but larger, toward the distance where each is only a few pixels.
      const r = CANOPY_RADIUS * ((i + 0.5) / TREES) ** 0.62;
      const a = i * GOLDEN;
      const [x, z] = [Math.cos(a) * r + (rnd() - 0.5) * 2, Math.sin(a) * r + (rnd() - 0.5) * 2];
      const size = (2.6 + rnd() * 1.6) * (1 + r * 0.012);
      const rise = size * (0.8 + rnd() * 0.3);
      // A slow roll in the height, so it looks like a forest over hills and not a flat carpet.
      const roll = canopyRoll(x, z);
      // None in a grove's clearing, where its hill rises instead. It keeps its slot, so the rest of the forest doesn't change.
      const kept = GROVES.every((g) => Math.hypot(x - g.x, z - g.z) >= g.clearing) ? 1 : 0;
      m.compose(new THREE.Vector3(x, CANOPY_TOP - rise - 4 + roll - rnd() * 2.5, z), q.setFromAxisAngle(UP, rnd() * 6.28), new THREE.Vector3(size * kept, rise * kept, size * kept));
      const [crowns, slot] = i < NEAR_TREES ? [near, i] : [far, i - NEAR_TREES];
      crowns.setMatrixAt(slot, m);
      const pick = rnd();
      const flower = (i * 0.754877) % 1 < BLOSSOMS;
      const colors = flower ? BLOSSOM_COLORS : CANOPY_COLORS;
      crowns.setColorAt(slot, color.set(colors[Math.floor(pick * colors.length)]));
      if (kept && i < NEAR_TREES) this.crowns.push({ top: new THREE.Vector3(x, m.elements[13] + rise, z), matrix: m.clone(), back: m.clone().invert(), size });
    }
    const parts: THREE.Object3D[] = [floor];
    for (const crowns of [near, far]) {
      const depth = new THREE.InstancedMesh(crowns.geometry, depthOnly, crowns.count);
      depth.instanceMatrix = crowns.instanceMatrix;
      // Seen from every side and faded by screen position, so it's never fully off screen.
      crowns.frustumCulled = depth.frustumCulled = false;
      // First among the see-through things, so a retracted bridge's ghost shows the treetops behind it.
      depth.renderOrder = -2;
      crowns.renderOrder = -1;
      parts.push(depth, crowns);
    }
    return parts;
  }

  private makeLeaves(): void {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.5);
    shape.bezierCurveTo(0.42, -0.2, 0.34, 0.25, 0, 0.5);
    shape.bezierCurveTo(-0.34, 0.25, -0.42, -0.2, 0, -0.5);
    const geom = new THREE.ShapeGeometry(shape, 6);
    for (let i = 0; i < LEAVES; i++) {
      const mat = new THREE.MeshLambertMaterial({ color: LEAF_COLORS[i % LEAF_COLORS.length], side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.scale.setScalar(0.3);
      mesh.rotation.y = i * 2;
      this.group.add(mesh);
      this.leaves.push({ mesh, phase: i * 2.1, fall: 0.5 + i * 0.09 });
    }
  }

  private makePollen(): THREE.Points {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(POLLEN * 3), 3));
    const rnd = seeded(3);
    for (let i = 0; i < POLLEN; i++) this.drift.push({ phase: rnd() * 6.28, speed: 0.1 + rnd() * 0.2 });
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
    const points = new THREE.Points(
      geom,
      new THREE.PointsMaterial({
        color: 0xfff3b8,
        map: new THREE.CanvasTexture(canvas),
        size: 0.16,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    points.frustumCulled = false;
    return points;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** How far from its home a squirrel runs, and how deep its feet are in the leaves. */
const SCAMPER = 2.3;
const SUNK = new THREE.Vector3(0, -0.12, 0);

/** The lobes of a treetop: radius, across, back and height. */
const LOBES = [[0.62, 0, 0, 1], [0.5, 0.55, 0.1, 0.72], [0.46, -0.32, 0.5, 0.66], [0.48, -0.25, -0.5, 0.7]];

/** The top of the leaves at a spot, carried by its treetop's sway (the same sum as the shader's). */
function leavesAt(crowns: { matrix: THREE.Matrix4; back: THREE.Matrix4 }[], x: number, z: number, seconds: number): THREE.Vector3 {
  let best = new THREE.Vector3(x, -Infinity, z);
  for (const { matrix, back } of crowns) {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(back);
    p.y = 0;
    for (const [r, lx, lz, h] of LOBES) p.y = Math.max(p.y, h * Math.sqrt(Math.max(0, 1 - ((p.x - lx) ** 2 + (p.z - lz) ** 2) / r ** 2)));
    const [rootX, rootZ, lift] = [matrix.elements[12], matrix.elements[14], p.y];
    const phase = rootX * 0.31 + rootZ * 0.23;
    p.x += Math.sin(seconds * 0.55 + phase) * SWAY * lift;
    p.z += Math.cos(seconds * 0.43 + phase * 1.3) * SWAY * lift;
    p.applyMatrix4(matrix);
    if (p.y > best.y) best = p;
  }
  return best;
}

/** A rounded treetop: a tall central dome with lower lobes around it, about one unit high. */
function crownGeometry(segments: number, rings: number): THREE.BufferGeometry {
  const lobe = (radius: number, x: number, z: number, height: number) => {
    const dome = new THREE.SphereGeometry(radius, segments, rings, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, height / radius, 1);
    dome.translate(x, 0, z);
    return dome;
  };
  return mergeGeometries(LOBES.map(([radius, x, z, height]) => lobe(radius, x, z, height)))!;
}
