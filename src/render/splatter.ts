import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DRIP, FLOOR_Y, M, MESS, MOBILES, POTS, SOFA, WALL, WHEEL, EAST, fromWall, furnish } from './atelier';
import { PAINTED, WINDOW, WINDOWS, artSheet, floorSheet, sunlit, wallSheet, wallUv } from './atelierart';
import { StudioCat } from './cat';
import { Scenery, intoTheSky, seeded, softDot } from './scenery';

/**
 * Splatter Studio's surroundings: the board floats in a painter's grand atelier at golden hour (2026-12-26, over the dim
 * evening room of 2026-11-20). What stands in it is in atelier.ts, what is painted on its walls and floor in atelierart.ts;
 * this puts them together and moves what moves: the potter's wheel, the mobiles, paint dripping off the scaffold, dust in
 * the sunbeams, the cat. Warm in the room; the board keeps its near-neutral light (themes.ts), so paint reads true.
 */

/** The warm air the room sinks into a little, so the board stands clear of it. */
const HAZE = 0xa87f5a;
const WALL_TOP = 120;
/** The cat is built about 6.5 units long; this makes it about a meter: big, so it reads from up at the board. */
const CAT_SCALE = 3.2;

/** Motion, kept apart so it can be cut first. */
const DUST = 150;
/** Seconds between drips, and how long a drop swells before it lets go. */
const DRIP_EVERY = 3.4;
const DRIP_SWELL = 1.9;
/** The floor under the tin, how fast a drop falls to it (units a second a second), and how long it takes. */
const DROP_FROM = (DRIP.y - 0.4) * M;
const GRAVITY = 90;
const FALL_TIME = Math.sqrt((2 * DROP_FROM) / GRAVITY);

/** The drop's life at a moment: how big it has swollen (0 to 1), how far it has fallen, and how far the ring where it lands has spread (0 to 1, or -1). */
export function dripAt(seconds: number): { size: number; fallen: number; ring: number } {
  const t = seconds % DRIP_EVERY;
  const falling = t - DRIP_SWELL;
  if (falling < 0) return { size: (t / DRIP_SWELL) ** 2, fallen: 0, ring: -1 };
  if (falling < FALL_TIME) return { size: 1, fallen: 0.5 * GRAVITY * falling ** 2, ring: -1 };
  const ring = (falling - FALL_TIME) / 0.5;
  return { size: 0, fallen: DROP_FROM, ring: ring < 1 ? ring : -1 };
}

export class SplatterScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = { uHeight: { value: 1 }, uHaze: { value: new THREE.Color(HAZE) } };
  private cat = new StudioCat();
  private wheel: THREE.Mesh;
  private mobiles: THREE.Mesh[];
  private drop: THREE.Mesh;
  private ring: THREE.Mesh;
  private dust: THREE.Points;
  private motes: { phase: number; along: number; up: number; out: number; speed: number }[] = [];

  constructor() {
    const { geometry, footings } = furnish();
    const furniture = new THREE.Mesh(geometry, this.hazed(new THREE.MeshLambertMaterial({ map: artSheet(), vertexColors: true, side: THREE.DoubleSide })));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(WALL * 2, WALL * 2).rotateX(-Math.PI / 2).translate(0, FLOOR_Y, 0), this.hazed(new THREE.MeshBasicMaterial({ map: floorSheet(footings) })));
    const walls = this.makeWalls();
    [walls.renderOrder, floor.renderOrder, furniture.renderOrder] = [-10, -9, -8];

    const color = this.hazed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.wheel = new THREE.Mesh(wheelGeometry(), color);
    this.wheel.position.copy(fromWall(WHEEL.wall, WHEEL.x, WHEEL.top - 0.03, WHEEL.z));
    this.mobiles = MOBILES.map(({ wall, x, y, z }, i) => {
      const mobile = new THREE.Mesh(mobileGeometry(i), color);
      mobile.position.copy(fromWall(wall, x, y, z));
      return mobile;
    });
    const wet = this.hazed(new THREE.MeshLambertMaterial({ color: MESS[4] }));
    this.drop = new THREE.Mesh(new THREE.SphereGeometry(0.05 * M, 12, 10), wet);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 28).rotateX(Math.PI / 2), wet);
    this.ring.position.copy(fromWall(DRIP.wall, DRIP.x, 0.01, DRIP.z));
    this.dust = this.makeDust();

    // The cat, curled on the sofa's left-hand cushion, looking out toward the board. The right-hand one
    // is too near the board, which hid the cat from the default view.
    this.cat.group.scale.setScalar(CAT_SCALE);
    this.cat.group.position.copy(fromWall(SOFA.wall, SOFA.x - 0.44, 0.6, SOFA.z + 0.08));
    this.cat.group.rotation.y = -Math.PI / 2 - 0.3;
    this.group.add(walls, floor, furniture, this.wheel, ...this.mobiles, this.drop, this.ring, this.dust, this.cat.group);
    this.group.traverse((o) => (o.frustumCulled = false));
  }

  place(center: THREE.Vector3): void {
    this.group.position.set(center.x, 0, center.z);
  }

  update(seconds: number, _dt: number, canvasHeight: number): void {
    this.uniforms.uHeight.value = canvasHeight;
    this.cat.update(seconds);
    this.wheel.rotation.y = -seconds * 5;
    this.mobiles.forEach((mobile, i) => {
      mobile.rotation.y = i * 2 + seconds * 0.16 * (i % 2 ? -1 : 1) + 0.5 * Math.sin(seconds * 0.23 + i);
      mobile.rotation.z = 0.05 * Math.sin(seconds * 0.6 + i * 2);
    });
    const { size, fallen, ring } = dripAt(seconds);
    this.drop.visible = size > 0.02;
    this.drop.scale.set(size, size * (fallen ? 1.5 : 1.2), size);
    this.drop.position.copy(this.ring.position);
    this.drop.position.y = FLOOR_Y + DROP_FROM - fallen;
    this.ring.visible = ring >= 0;
    if (ring >= 0) this.ring.scale.set(1 + ring * 3, 1.2 * (1 - ring) + 0.01, 1 + ring * 3);
    // Motes hang in the sunbeams, sinking slowly and drifting along them.
    const pos = this.dust.geometry.attributes.position;
    this.motes.forEach(({ phase, along, up, out, speed }, i) => {
      const k = (out + seconds * speed) % 1;
      const [x, z] = sunlit(along, up);
      const wander = Math.sin(seconds * 0.35 + phase) * 1.6;
      pos.setXYZ(i, WALL + (x - WALL) * k, FLOOR_Y + up * M * (1 - k) + wander, along * M + (z - along * M) * k + Math.cos(seconds * 0.28 + phase) * 1.6);
    });
    pos.needsUpdate = true;
  }

  /** Sink a material into the room's warm air as it goes up the screen. Never see-through: the laptop's GPU needs it (the room ran at 40 fps blended). */
  private hazed<T extends THREE.Material>(mat: T): T {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${intoTheSky(0.1, 0.2)}\ngl_FragColor.a = 1.0;`);
    };
    mat.customProgramCacheKey = () => 'atelier';
    return mat;
  }

  /** Each wall in two: the painted part you see, and plain plaster carrying on up from its top edge. */
  private makeWalls(): THREE.Mesh {
    const parts: THREE.BufferGeometry[] = [];
    for (let wall = 0; wall < 4; wall++) {
      for (const [from, to] of [[0, PAINTED], [PAINTED, WALL_TOP - FLOOR_Y]]) {
        const part = new THREE.PlaneGeometry(WALL * 2, to - from).translate(0, FLOOR_Y + (from + to) / 2, -WALL);
        const { uv, position } = part.attributes;
        for (let i = 0; i < uv.count; i++) uv.setY(i, wallUv(wall, position.getY(i) - FLOOR_Y));
        parts.push(part.rotateY((wall * Math.PI) / 2));
      }
    }
    return new THREE.Mesh(mergeGeometries(parts)!, this.hazed(new THREE.MeshBasicMaterial({ map: wallSheet() })));
  }

  private makeDust(): THREE.Points {
    const rnd = seeded(83);
    const { half, sill, top } = WINDOW;
    for (let i = 0; i < DUST; i++) {
      const windows = WINDOWS[EAST];
      this.motes.push({
        phase: rnd() * 6.28,
        along: windows[i % windows.length] + (rnd() * 2 - 1) * half,
        up: sill + rnd() * (top - sill),
        out: rnd(),
        speed: 0.004 + rnd() * 0.006,
      });
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    return new THREE.Points(geom, new THREE.PointsMaterial({ size: 0.9, map: softDot(), color: 0xffe6ae, transparent: true, opacity: 0.7, depthWrite: false }));
  }
}

function tinted(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const plain = g.index ? g.toNonIndexed() : g;
  plain.deleteAttribute('uv');
  const c = new THREE.Color(color);
  plain.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: plain.attributes.position.count * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return plain;
}

/** The wheel's head and the pot being thrown on it, with a groove wound round it and the clay a touch off center, so its turning shows. */
function wheelGeometry(): THREE.BufferGeometry {
  const clay = new THREE.LatheGeometry(new THREE.SplineCurve(POTS[0].map(([r, h]) => new THREE.Vector2(r * 0.38, h * 0.38))).getPoints(16), 24).translate(0.012, 0.03, 0);
  const winding = new THREE.CatmullRomCurve3(
    Array.from({ length: 60 }, (_, i) => {
      const t = i / 59;
      const a = t * Math.PI * 6;
      const r = 0.15 + 0.045 * Math.sin(t * Math.PI);
      return new THREE.Vector3(0.012 + Math.cos(a) * r, 0.07 + t * 0.2, Math.sin(a) * r);
    }),
  );
  const parts = [
    tinted(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 28), 0xb7aea2),
    tinted(new THREE.BoxGeometry(0.06, 0.02, 0.5).translate(0, 0.022, 0), 0x8b6f58),
    tinted(clay, 0xb98a6c),
    tinted(new THREE.TubeGeometry(winding, 90, 0.008, 5), 0x8f6348),
  ];
  return mergeGeometries(parts)!.scale(M, M, M);
}

/** A mobile: a wooden hoop on a thread going up out of sight, drops of paint hanging round it and one in the middle. */
function mobileGeometry(which: number): THREE.BufferGeometry {
  const thread = (x: number, z: number, from: number, to: number) => tinted(new THREE.CylinderGeometry(0.004, 0.004, to - from, 4).translate(x, (from + to) / 2, z), 0xcbb28e);
  const drop = (size: number, color: number, x: number, y: number, z: number) => {
    const outline = [[0, 0], [0.7, 0.25], [1, 0.9], [0.62, 1.7], [0.16, 2.5], [0, 2.9]].map(([r, h]) => new THREE.Vector2(r * size, h * size));
    return tinted(new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(16), 16).translate(x, y - 2.9 * size, z), color);
  };
  const parts = [
    tinted(new THREE.TorusGeometry(0.36, 0.014, 6, 32).rotateX(Math.PI / 2), 0x8d6440),
    tinted(new THREE.BoxGeometry(0.72, 0.012, 0.02), 0x8d6440),
    thread(0, 0, 0, 6),
    thread(0, 0, -0.5, 0),
    drop(0.1, MESS[(which * 2 + 2) % 6], 0, -0.5, 0),
  ];
  for (let i = 0; i < 6; i++) {
    const [x, z, hang] = [Math.cos((i * Math.PI) / 3) * 0.36, Math.sin((i * Math.PI) / 3) * 0.36, [0.2, 0.42, 0.3, 0.5, 0.24, 0.36][i]];
    parts.push(thread(x, z, -hang, 0), drop(0.065 + (i % 3) * 0.01, MESS[(i + which) % 6], x, -hang, z));
  }
  return mergeGeometries(parts)!.scale(M, M, M);
}
