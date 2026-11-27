import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Scenery, intoTheSky, seeded, softDot } from './scenery';

/**
 * Coral Cay's surroundings (world 8): the board floats high over a bright lagoon. The sea lies far below,
 * glinting, with coral shallows. Far off and low, sandstone islands float over it: palms and bushes on
 * their sand, a spring pool on each whose stream runs to the edge and pours off as a waterfall into the
 * sea. Gulls wheel round the islands; sailboats, dolphins, a school of rays and shoals of fish keep to the
 * open sea.
 *
 * Nothing ever hides while the view turns. `frame` gets the camera at its four resting turns, and every
 * island and every route at sea is settled, once per level, where it shows clear of the board from all
 * four (or not at all, on a board that leaves no room). Everything scales with the board, since a big
 * board's camera stands farther back. If it runs slowly, cut the boats first, then the fish, then palm sway.
 */

/** The sea's turquoise, its lit crests, and the pale haze it fades into up the screen. */
const SEA = '#2fb3c0';
const CREST = 'rgba(232, 255, 252, 0.3)';
const HAZE = 0xcfeef0;
const SAND = new THREE.Color(0xe6c27e);
const SAND_DARK = new THREE.Color(0xc9a160);
const ROCK_LIGHT = new THREE.Color(0xc99a68);
const ROCK_DARK = new THREE.Color(0x8e6644);
const TRUNK = new THREE.Color(0x8a6a4a);
const FROND = [0x3f8f3c, 0x4fa246, 0x35803a];
const GRASS = new THREE.Color(0x6aa84a);
const GRASS_DARK = new THREE.Color(0x4f8f3a);
const BUSH = [0x3c8a3e, 0x4a9a44, 0x2f7a3a];
const STONE = new THREE.Color(0xb8a993);
const STONE_DARK = new THREE.Color(0x8f826f);
const VINE = new THREE.Color(0x3f7f3a);
const FLOWERS = [0xf06a8a, 0xffd45a, 0xffffff, 0xf59a4a];

/** Sizes are for a board ten tiles across (BASE); `place` scales the whole scene with the board. */
const BASE = 10;
/** The sea far below the board, and how wide it spreads. */
const SEA_Y = -60;
const SEA_RADIUS = 340;
/**
 * The islands: how many are built (more than show), their size, and where `frame` may put them. The camera
 * looks steeply down (about 48°), so there's no horizon: far off and low, an island shows in the band
 * above the board.
 */
const ISLANDS = 8;
const ISLAND_DISTS = [26, 32, 38, 44, 50, 56, 62, 68, 75, 82, 90, 99, 110];
const ISLAND_TOPS = [-14, -20, -25, -30, -35, -40, -46, -52];
/** The sizes an island may take, biggest first: it shrinks where a turn has little room. */
/** Gulls round a small island keep to a circle this much smaller at least. */
const GULL_MIN = 0.5;
/** A gull's size round a full-size island; smaller round smaller ones. */
const GULL_SIZE = 1.1;
const SIZES = [1.1, 0.95, 0.8, 0.68, 0.56, 0.46, 0.38];
/** Where on screen (NDC) a framed island must keep: off the edges, under the thin band of sky. */
const FRAME_X = 0.92;
const FRAME_TOP = 0.86;
const FRAME_BOTTOM = -0.8;
/** Routes at sea: boats sail round loops, rays and fish swim round theirs, dolphins leap along theirs. */
const SEA_DISTS = [80, 92, 104, 118, 132, 148, 165];
const BOATS = 3;
const RAY_SCHOOLS = 2;
const RAYS_PER_SCHOOL = 7;
const SHOALS = 2;
const FISH_PER_SHOAL = 60;
const PODS = 2;
const PER_POD = 3;
const SPARKLES = 260;
const LEAP_SECONDS = 1.5;
/** How much of the drop to the sea a waterfall may pour, longest first, and the least it may (base units). */
const FALL_REACH = [1, 0.7, 0.5, 0.35, 0.25];
const MIN_FALL = 6;
/** How far a waterfall leans out from the island as it drops, in radians, so it clears the rock. */
const FALL_LEAN = 0.06;
/** Up to where on screen (NDC) the sea is solid, before it fades into the sky (makeSea fades from 0.9 of the height). */
const SEA_SOLID = 0.72;
/** How far from the board's outline on screen anything keeps, in screen halves (NDC). */
const MARGIN = 0.08;
/** An island's top (sand and palms) keeps this far off the board's outline on screen; its rock may go behind the board. */
const TOP_MARGIN = 0.03;

type Box = { x0: number; x1: number; y0: number; y1: number };
type Uniforms = { uHeight: { value: number }; uHaze: { value: THREE.Color } };

/**
 * A see-through material whose color sinks into the haze up the screen; it thins out into the page's sky
 * only past `fadeFrom` of the screen's height (the sea's far edge; the falls keep to 0.97, so they show).
 */
function hazed<T extends THREE.Material>(mat: T, uniforms: Uniforms, near: number, far: number, fadeFrom: number, fadeTo: number): T {
  mat.transparent = true;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${intoTheSky(near, far, 0.8, fadeFrom, fadeTo)}`);
  };
  return mat;
}

/** A solid material that only sinks into the haze up the screen, never thinning out (see-through rock read as glass). */
function hazedSolid<T extends THREE.Material>(mat: T, uniforms: Uniforms, near = 0.05, far = 0.25): T {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHeight;\nuniform vec3 uHaze;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, mix(${near.toFixed(3)}, ${far.toFixed(3)}, smoothstep(0.0, 0.9, gl_FragCoord.y / uHeight)));`,
      );
  };
  return mat;
}

/** One color on every vertex (or one per vertex), so many parts merge into one mesh. */
function colored(geom: THREE.BufferGeometry, color: THREE.Color | number | ((x: number, y: number, z: number) => THREE.Color)): THREE.BufferGeometry {
  const plain = geom.index ? geom.toNonIndexed() : geom;
  plain.deleteAttribute('uv');
  if (!plain.attributes.normal) plain.computeVertexNormals();
  const pos = plain.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const fixed = typeof color === 'number' ? new THREE.Color(color) : color;
  for (let i = 0; i < pos.count; i++) {
    const c = typeof fixed === 'function' ? fixed(pos.getX(i), pos.getY(i), pos.getZ(i)) : fixed;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  plain.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return plain;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Small waves on the sea: lit crests on one flat turquoise (any shading shows as squares where it repeats). */
function seaTexture(): THREE.CanvasTexture {
  const size = 256;
  const rnd = seeded(41);
  const tex = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = CREST;
    for (let i = 0; i < 34; i++) {
      const [x, y, w] = [rnd() * size, rnd() * size, 4 + rnd() * 8];
      ctx.lineWidth = 1 + rnd() * 1.5;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, w, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = 4;
  return tex;
}

/** Fresh water in a pool or stream: bright turquoise with lit ripple lines, tiling. */
function freshTexture(): THREE.CanvasTexture {
  const size = 64;
  const rnd = seeded(17);
  const tex = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = '#5fd6e0';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(240, 255, 255, 0.75)';
    for (let i = 0; i < 9; i++) {
      const [x, y, w] = [rnd() * size, rnd() * size, 3 + rnd() * 6];
      ctx.lineWidth = 1 + rnd();
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x - w, y + oy);
        ctx.quadraticCurveTo(x, y + oy - 2, x + w, y + oy);
        ctx.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** A soft round patch, bright in the middle: spray, a splash, a wake. */
function softDisc(): THREE.CanvasTexture {
  const size = 64;
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** Shallows over a reef: pale water fading out at the rim, with coral heads in the middle. */
function reefTexture(seed: number): THREE.CanvasTexture {
  const size = 128;
  const rnd = seeded(seed);
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(160, 236, 226, 0.95)');
    g.addColorStop(0.55, 'rgba(140, 228, 218, 0.7)');
    g.addColorStop(1, 'rgba(140, 228, 218, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // A few coral heads, muted under the water: many bright ones read as confetti from this far.
    const corals = ['214, 140, 128', '206, 160, 112', '120, 170, 150', '170, 150, 190'];
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * size * 0.26;
      const [x, y, w] = [size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, 3 + rnd() * 4];
      const c = corals[Math.floor(rnd() * corals.length)];
      const blob = ctx.createRadialGradient(x, y, 0, x, y, w);
      blob.addColorStop(0, `rgba(${c}, 0.45)`);
      blob.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = blob;
      ctx.fillRect(x - w, y - w, w * 2, w * 2);
    }
  });
}

/** A falling sheet's streaks, running down, on a clear canvas. */
function fallTexture(): THREE.CanvasTexture {
  const rnd = seeded(12);
  const tex = canvasTexture(64, 128, (ctx) => {
    ctx.fillStyle = 'rgba(210, 248, 250, 0.6)';
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 26; i++) {
      const [x, y, len] = [rnd() * 64, rnd() * 128, 20 + rnd() * 50];
      ctx.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.5})`;
      for (const oy of [-128, 0, 128]) ctx.fillRect(x, y + oy, 1 + rnd() * 2, len);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  return tex;
}

/** A palm's leaning trunk: a tapered tube along a curve, ending where the crown sits. */
function trunkGeometry(height: number, lean: number): { geometry: THREE.BufferGeometry; top: THREE.Vector3 } {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.2, height * 0.6, 0), new THREE.Vector3(lean, height, 0));
  const tube = new THREE.TubeGeometry(curve, 8, 0.26, 6, false);
  const p = tube.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / height;
    const c = curve.getPoint(THREE.MathUtils.clamp(t, 0, 1));
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * (1 - t * 0.4), p.getY(i), c.z + (p.getZ(i) - c.z) * (1 - t * 0.4));
  }
  const color = new THREE.Color();
  return {
    // Ringed bark.
    geometry: colored(tube, (_x, y) => color.copy(TRUNK).multiplyScalar(0.8 + 0.25 * Math.abs(Math.sin(y * 5)))),
    top: curve.getPoint(1),
  };
}

/** A palm's crown: drooping fronds round a point at its local origin, with coconuts. */
function crownGeometry(seed: number): THREE.BufferGeometry {
  const rnd = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const FRONDS = 9;
  for (let i = 0; i < FRONDS; i++) {
    const len = 2.4 + rnd() * 0.8;
    const frond = new THREE.PlaneGeometry(0.85, len, 1, 6).translate(0, len / 2, 0).rotateX(-Math.PI / 2);
    const p = frond.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const along = -p.getZ(v) / len;
      p.setX(v, p.getX(v) * (1 - along * 0.75));
      p.setY(v, along * 0.9 - along * along * 1.9);
    }
    frond.rotateY((i / FRONDS) * Math.PI * 2 + rnd() * 0.4);
    parts.push(colored(frond, FROND[i % FROND.length]));
  }
  for (let i = 0; i < 3; i++) parts.push(colored(new THREE.SphereGeometry(0.18, 6, 4).translate(Math.cos(i * 2.1) * 0.22, -0.22, Math.sin(i * 2.1) * 0.22), 0x6b4a2a));
  return mergeGeometries(parts);
}

/** A gull's parts, facing +x: body with head, yellow beak and tail; each wing an arm and a hand hinged at the wrist. */
function gullGeometries(): { body: THREE.BufferGeometry; arm: THREE.BufferGeometry; hand: THREE.BufferGeometry } {
  const white = 0xf7f6f2;
  const grey = new THREE.Color(0xb3bdc4);
  const body = mergeGeometries([
    colored(new THREE.SphereGeometry(0.3, 8, 6).scale(1.9, 0.75, 0.75), white),
    colored(new THREE.SphereGeometry(0.19, 8, 6).translate(0.58, 0.1, 0), white),
    colored(new THREE.CylinderGeometry(0.01, 0.06, 0.3, 5).rotateZ(-Math.PI / 2).translate(0.86, 0.08, 0), 0xf2c23a),
    colored(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.4, 0.1), new THREE.Vector2(-0.95, 0.24), new THREE.Vector2(-0.95, -0.24), new THREE.Vector2(-0.4, -0.1)])).rotateX(-Math.PI / 2), white),
  ]);
  // Wings lie in the xz plane, reaching out along +z (the right wing; the left mirrors it).
  const top = (color: THREE.Color) => (_x: number, y: number) => (y >= 0 ? color : new THREE.Color(white));
  const armShape = new THREE.Shape([new THREE.Vector2(0.3, 0), new THREE.Vector2(0.22, 1.05), new THREE.Vector2(-0.22, 1.05), new THREE.Vector2(-0.3, 0)]);
  const arm = new THREE.ShapeGeometry(armShape).rotateX(Math.PI / 2);
  const handShape = new THREE.Shape([new THREE.Vector2(0.22, 0), new THREE.Vector2(0.05, 1.1), new THREE.Vector2(-0.12, 1.25), new THREE.Vector2(-0.22, 0)]);
  const hand = new THREE.ShapeGeometry(handShape).rotateX(Math.PI / 2);
  // Grey on top, white below (a thin second layer just under), black at the tip.
  const below = (g: THREE.BufferGeometry) => g.clone().translate(0, -0.015, 0);
  const tipped = (_x: number, _y: number, z: number) => (z > 0.75 ? new THREE.Color(0x26282a) : grey);
  return {
    body,
    arm: mergeGeometries([colored(arm.clone().translate(0, 0.015, 0), top(grey)), colored(below(arm), white)]),
    hand: mergeGeometries([colored(hand.clone().translate(0, 0.015, 0), tipped), colored(below(hand), (_x, _y, z) => (z > 0.75 ? new THREE.Color(0x26282a) : new THREE.Color(white)))]),
  };
}

/** A small sailboat: a white hull with a red stripe, a mast and a tall sail, facing +x. */
function boatGeometry(): THREE.BufferGeometry {
  const hull = new THREE.CylinderGeometry(0.55, 0.32, 3, 8, 1).rotateZ(Math.PI / 2).scale(1, 0.7, 1);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.25);
  const stripe = new THREE.BoxGeometry(2.6, 0.12, 0.9).translate(0, 0.32, 0);
  const mast = new THREE.BoxGeometry(0.08, 3.4, 0.08).translate(0.2, 1.9, 0);
  const sail = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 3.1), new THREE.Vector2(-1.7, 0)])).translate(0.15, 0.45, 0);
  return mergeGeometries([colored(hull, 0xf5f2ea), colored(stripe, 0xd2563f), colored(mast, 0x7a5a3c), colored(sail, 0xfffbf0)]);
}

/** A dolphin: a sleek grey-blue body with a dorsal fin and tail flukes, facing +x. */
function dolphinGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.5, 10, 6).scale(2.1, 0.55, 0.6);
  const fin = new THREE.CylinderGeometry(0.01, 0.2, 0.5, 4).rotateZ(-0.5).translate(-0.1, 0.38, 0);
  const tail = new THREE.CylinderGeometry(0.01, 0.32, 0.45, 4).scale(1, 1, 0.25).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(-1.15, 0, 0);
  const color = new THREE.Color();
  const shade = (_x: number, y: number) => color.set(y < -0.1 ? 0xc9d6dc : 0x5e7688);
  return mergeGeometries([colored(body, shade), colored(fin, 0x56707f), colored(tail, 0x56707f)]);
}

/** A ray's shadow under the water: a broad diamond with a thin tail, facing +x. */
function rayGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape([
    new THREE.Vector2(1.1, 0),
    new THREE.Vector2(0.1, 1.7),
    new THREE.Vector2(-0.7, 0.15),
    new THREE.Vector2(-2.8, 0),
    new THREE.Vector2(-0.7, -0.15),
    new THREE.Vector2(0.1, -1.7),
  ]);
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/**
 * A floating island, local y = 0 at its sand: a sand top over an upside-down cone of layered sandstone,
 * vines hanging off it, grass, bushes, flowers and boulders on top, a spring pool ringed with stones and its
 * stream running out to the edge at `fallAngle`, where the waterfall pours off. Palms are added by the
 * caller where `palmSpots` says.
 */
function islandParts(radius: number, depth: number, seed: number) {
  const rnd = seeded(seed);
  const phase = rnd() * 6.28;
  const lump = (a: number) => 1 + 0.12 * Math.sin(a * 3 + phase) + 0.06 * Math.sin(a * 7 + phase * 2);
  const parts: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  // The sand: a lumpy slab.
  const sand = new THREE.CylinderGeometry(radius, radius * 1.01, 0.8, 36, 1).translate(0, -0.4, 0);
  {
    const p = sand.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const f = lump(Math.atan2(p.getZ(i), p.getX(i)));
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
  }
  sand.computeVertexNormals();
  parts.push(colored(sand, (x, _y, z) => color.copy(SAND_DARK).lerp(SAND, 0.6 + 0.4 * Math.sin(x * 0.7 + z * 0.9))));
  // The rock below: a cylinder narrowing almost to a point (three's ConeGeometry with several height
  // segments leaves out half its triangles), rougher toward the tip so its top stays under the sand's rim.
  const rock = new THREE.CylinderGeometry(radius * 0.97, radius * 0.05, depth, 36, 9);
  {
    const p = rock.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const down = (depth / 2 - y) / depth;
      const f = lump(Math.atan2(z, x)) * (1 + (rnd() - 0.5) * 0.22 * Math.min(1, down * 4));
      p.setXYZ(i, x * f, y, z * f);
    }
  }
  rock.translate(0, -0.8 - depth / 2, 0);
  rock.computeVertexNormals();
  parts.push(
    colored(rock, (x, y, z) => {
      const b = 0.5 + 0.35 * Math.sin(y * 1.4 + 0.4 * Math.sin(x * 0.5 + z * 0.4)) + 0.15 * Math.sin(y * 3.7);
      return color.copy(ROCK_DARK).lerp(ROCK_LIGHT, THREE.MathUtils.clamp(b, 0, 1));
    }),
  );
  const edge = (a: number) => radius * lump(a);
  const onTop = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  // The spring: a pool partway out, its stream running on out to the edge.
  const fallAngle = rnd() * Math.PI * 2;
  const poolR = radius * (0.17 + rnd() * 0.05);
  const poolAt = radius * 0.32;
  const [px, pz] = onTop(fallAngle, poolAt);
  // Vines hanging off the rim, but not across the waterfall.
  for (let i = 0; i < 9; i++) {
    const a = fallAngle + 0.5 + (i / 9) * (Math.PI * 2 - 1);
    const len = 1.5 + rnd() * 3.5;
    const r = edge(a) * 0.98;
    const vine = new THREE.PlaneGeometry(0.28, len, 1, 4).translate(0, -len / 2 - 0.6, 0);
    const p = vine.attributes.position;
    for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin(-p.getY(v) * 1.3) * 0.12);
    vine.rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    parts.push(colored(vine, VINE));
  }
  // Grass on the side away from the pool's stream, under the palms.
  const grassAngle = fallAngle + Math.PI;
  const [gx, gz] = onTop(grassAngle, radius * 0.18);
  const grass = new THREE.CircleGeometry(radius * 0.62, 20).rotateX(-Math.PI / 2);
  {
    const p = grass.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      const f = 1 + 0.18 * Math.sin(Math.atan2(z, x) * 5 + phase);
      p.setXYZ(i, x * f + gx, 0.06, z * f + gz);
    }
  }
  parts.push(colored(grass, (x, _y, z) => color.copy(GRASS_DARK).lerp(GRASS, 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.8))));
  // The pool's ring of stones.
  const rim = new THREE.TorusGeometry(poolR + 0.18, 0.28, 5, 18).rotateX(Math.PI / 2).scale(1, 0.55, 1).translate(px, 0.12, pz);
  parts.push(colored(rim, (x, _y, z) => color.copy(STONE_DARK).lerp(STONE, 0.5 + 0.5 * Math.sin(x * 4.1 + z * 3.3))));
  // Pebbles along the stream's banks.
  const streamFrom = poolAt + poolR;
  const streamTo = edge(fallAngle) - 0.05;
  for (let i = 0; i < 10; i++) {
    const t = rnd();
    const side = rnd() < 0.5 ? -1 : 1;
    const r = streamFrom + (streamTo - streamFrom) * t;
    const [x, z] = onTop(fallAngle, r);
    const [nx, nz] = [-Math.sin(fallAngle) * side * 0.55, Math.cos(fallAngle) * side * 0.55];
    parts.push(colored(new THREE.DodecahedronGeometry(0.16 + rnd() * 0.12, 0).scale(1, 0.6, 1).translate(x + nx, 0.1, z + nz), STONE));
  }
  // Bushes and flowers on the grass, boulders on the sand.
  for (let i = 0; i < 6; i++) {
    const [a, r] = [grassAngle + (rnd() - 0.5) * 2.6, radius * (0.35 + rnd() * 0.4)];
    const [x, z] = onTop(a, r);
    const size = 0.45 + rnd() * 0.45;
    parts.push(colored(new THREE.IcosahedronGeometry(size, 0).scale(1, 0.7, 1).translate(x, size * 0.45, z), BUSH[i % BUSH.length]));
  }
  for (let i = 0; i < 18; i++) {
    const [a, r] = [grassAngle + (rnd() - 0.5) * 2.8, radius * (0.1 + rnd() * 0.55)];
    const [x, z] = onTop(a, r);
    parts.push(colored(new THREE.IcosahedronGeometry(0.12, 0).translate(x, 0.14, z), FLOWERS[i % FLOWERS.length]));
  }
  for (let i = 0; i < 4; i++) {
    const a = fallAngle + 0.7 + rnd() * (Math.PI * 2 - 1.4);
    const [x, z] = onTop(a, edge(a) * (0.7 + rnd() * 0.2));
    const size = 0.4 + rnd() * 0.5;
    parts.push(colored(new THREE.DodecahedronGeometry(size, 0).scale(1, 0.7, 1).rotateY(rnd() * 3).translate(x, size * 0.3, z), (_x, y) => (y > size * 0.4 ? STONE : STONE_DARK)));
  }
  // Where palms stand: on the grass, spread out.
  const palmSpots: [number, number][] = [];
  const palms = radius > 7.5 ? 4 : 3;
  for (let k = 0; k < palms; k++) palmSpots.push(onTop(grassAngle + (k - (palms - 1) / 2) * 0.75 + (rnd() - 0.5) * 0.3, radius * (0.3 + rnd() * 0.3)));
  return { solid: mergeGeometries(parts), fallAngle, fallAt: edge(fallAngle), pool: { x: px, z: pz, r: poolR }, stream: { from: streamFrom, to: streamTo }, palmSpots, rnd };
}

interface Island {
  group: THREE.Group;
  radius: number;
  depth: number;
  fallAngle: number;
  fallAt: number;
  /** What hangs below the sand and depends on how high the island floats: the fall and the spray, shallows on the sea. */
  fall: THREE.Mesh;
  spray: THREE.Mesh;
  shallows: THREE.Mesh;
  /** Height of the sand once framed (local, base units), and the size it was framed at. */
  top: number;
  size: number;
}
interface Palm {
  crown: THREE.Mesh;
  phase: number;
}
interface Gull {
  group: THREE.Group;
  arms: THREE.Object3D[];
  hands: THREE.Object3D[];
  island: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}
/** A loop on the sea that something keeps to: its middle, radius, and how far round it is. */
interface Route {
  x: number;
  z: number;
  radius: number;
  angle: number;
  speed: number;
}
interface Boat {
  mesh: THREE.Group;
  route: Route;
}
interface Pod {
  route: Route;
  dolphins: { mesh: THREE.Mesh; splash: THREE.Mesh; delay: number }[];
  /** Seconds till the pod's next leap, or into it while leaping (`leaping`). */
  t: number;
  leaping: boolean;
}

export class LagoonScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms: Uniforms = { uHeight: { value: 1 }, uHaze: { value: new THREE.Color(HAZE) } };
  private seaMap = seaTexture();
  private fallMap = fallTexture();
  private freshMap = freshTexture();
  private poolMap = freshTexture();
  private disc = softDisc();
  private islands: Island[] = [];
  private palms: Palm[] = [];
  private gulls: Gull[] = [];
  private boats: Boat[] = [];
  private schools: { route: Route; mesh: THREE.InstancedMesh; offsets: THREE.Vector3[] }[] = [];
  private shoals: { route: Route; points: THREE.Points; seeds: Float32Array }[] = [];
  private pods: Pod[] = [];
  private reefs: THREE.Mesh[] = [];
  private sparkles: THREE.Points[] = [];
  private center = new THREE.Vector3();
  private scale = 1;
  private probe = new THREE.Vector3();
  private dummy = new THREE.Object3D();

  constructor() {
    this.group.add(this.makeSea());
    this.makeIslands();
    this.makeSparkles();
    this.makeBoats();
    this.makeGulls();
    this.makeSeaLife();
  }

  place(center: THREE.Vector3, viewSize: number): void {
    this.center.set(center.x, 0, center.z);
    this.scale = THREE.MathUtils.clamp(viewSize, 8, 30) / BASE;
    this.group.position.copy(this.center);
    this.group.scale.setScalar(this.scale);
    const rnd = seeded(23);
    for (const pts of this.sparkles) {
      const pos = pts.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const [a, r] = [rnd() * Math.PI * 2, 30 + rnd() * 170];
        pos.setXYZ(i, Math.cos(a) * r, SEA_Y + 0.15, Math.sin(a) * r);
      }
      pos.needsUpdate = true;
    }
  }

  /**
   * Settle every island and route where it shows clear of the board from all four resting turns. Islands
   * go round the turns in order, each taking the clear spot that shows it biggest and whole from its turn;
   * then the routes at sea, the same way. Whatever finds no room stays out for this level.
   */
  frame(views: THREE.Camera[], board: THREE.Vector3[]): void {
    const rects = views.map((cam) => {
      const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      for (const c of board) {
        const p = this.probe.copy(c).project(cam);
        r.x0 = Math.min(r.x0, p.x);
        r.x1 = Math.max(r.x1, p.x);
        r.y0 = Math.min(r.y0, p.y);
        r.y1 = Math.max(r.y1, p.y);
      }
      return r;
    });
    // How deep the board's far side lies from each turn (NDC depth), for islands that may stand behind it.
    const farSide = views.map((cam) => Math.max(...board.map((c) => this.probe.copy(c).project(cam).z)));
    const world = (x: number, y: number, z: number) => this.probe.set(this.center.x + x * this.scale, y * this.scale, this.center.z + z * this.scale);
    /** Whether these local points stay clear of the board on screen at every turn. */
    const clear = (pts: number[][], margin = MARGIN) =>
      views.every((cam, v) => {
        const r = rects[v];
        return pts.every(([x, y, z]) => {
          const p = world(x, y, z).project(cam);
          if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return true;
          return p.x < r.x0 - margin || p.x > r.x1 + margin || p.y < r.y0 - margin || p.y > r.y1 + margin;
        });
      });
    /**
     * Whether these local points, wherever they meet the board on screen from any turn, lie behind it: the
     * board may cover part of an island, never the other way round.
     */
    const behind = (pts: number[][]) =>
      views.every((cam, v) => {
        const r = rects[v];
        return pts.every(([x, y, z]) => {
          const p = world(x, y, z).project(cam);
          if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return true;
          const off = p.x < r.x0 - MARGIN || p.x > r.x1 + MARGIN || p.y < r.y0 - MARGIN || p.y > r.y1 + MARGIN;
          return off || p.z > farSide[v];
        });
      });
    /** Whether, from every turn, the fall's lower points show only where its top (and its island) shows too. */
    const sourced = (top: number[], lower: number[][]) =>
      views.every((cam) => {
        const on = ([x, y, z]: number[]) => {
          const p = world(x, y, z).project(cam);
          return p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
        };
        const topSeen = (() => {
          const p = world(top[0], top[1], top[2]).project(cam);
          return p.z < 1 && Math.abs(p.x) < 0.97 && p.y < 0.9;
        })();
        return topSeen || !lower.some(on);
      });
    /** Whether these points stay low enough on screen, from every turn, to be over the sea, not where it fades into the sky. */
    const underSky = (pts: number[][]) =>
      views.every((cam) =>
        pts.every(([x, y, z]) => {
          const p = world(x, y, z).project(cam);
          return p.z > 1 || Math.abs(p.x) > 1 || p.y < SEA_SOLID;
        }),
      );
    /** How well these points show from one turn: the share on screen, times how wide they spread. */
    const shows = (pts: number[][], cam: THREE.Camera) => {
      let [inside, x0, x1] = [0, Infinity, -Infinity];
      for (const [x, y, z] of pts) {
        const p = world(x, y, z).project(cam);
        if (p.z > 1) continue;
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        if (Math.abs(p.x) < 0.96 && p.y < 0.93 && p.y > -0.95) inside++;
      }
      const share = inside / pts.length;
      return share < 0.999 ? share * share * 0.25 * (x1 - x0) : x1 - x0;
    };
    const ring = (x: number, y: number, z: number, r: number, n: number) =>
      Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y, z + Math.sin((i / n) * Math.PI * 2) * r]);
    const taken: { x: number; z: number; r: number }[] = [];
    const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);

    // Islands. Each turn should frame its own: an island counts for a turn only when it shows whole there,
    // clear of the HUD and of the other islands shown there; it shrinks (SIZES) where room is tight.
    const hud = this.hudBoxes();
    const boxes: Box[][] = [[], [], [], []];
    const boxIn = (pts: number[][], cam: THREE.Camera): Box | null => {
      const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      let on = false;
      for (const [x, y, z] of pts) {
        const p = world(x, y, z).project(cam);
        if (p.z > 1) continue;
        b.x0 = Math.min(b.x0, p.x);
        b.x1 = Math.max(b.x1, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.y1 = Math.max(b.y1, p.y);
        // Just past the edge counts: an island's edge shows before its outline's points do.
        if (Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15) on = true;
      }
      return on ? b : null;
    };
    const meets = (a: Box, b: Box, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
    const framed = (b: Box) => b.x0 > -FRAME_X && b.x1 < FRAME_X && b.y0 > FRAME_BOTTOM && b.y1 < FRAME_TOP && !hud.some((h) => meets(b, h, 0.02));
    let next = 0;
    for (const isle of this.islands) isle.group.visible = false;
    for (let round = 0; round < 2; round++) {
      for (let v = 0; v < 4 && next < this.islands.length; v++) {
        const isle = this.islands[next];
        let best: { score: number; x: number; z: number; top: number; k: number; reach: number; seen: (Box | null)[] } | null = null;
        for (let deg = 0; deg < 360; deg += 5) {
          const a = (deg * Math.PI) / 180;
          for (const dist of ISLAND_DISTS) {
            const [x, z] = [Math.cos(a) * dist, Math.sin(a) * dist];
            if (!free(x, z, isle.radius + 14)) continue;
            for (const top of ISLAND_TOPS) {
              // The biggest size that frames whole from this turn.
              for (const k of SIZES) {
                const [r, d] = [isle.radius * k, isle.depth * k];
                // Its top (sand, pool, palms) has to show; its rock may tuck behind the board.
                const crown = [...ring(x, top, z, r, 12), ...ring(x, top + 7 * k, z, r * 0.5, 4)];
                const shape = [...crown, [x, top - d, z]];
                const here = boxIn(shape, views[v]);
                if (!here || !framed(here)) continue;
                const score = here.x1 - here.x0;
                if (best && score <= best.score) break;
                // Clear of the board from every turn (sand, palms, gulls, rock, the fall), its fall only
                // where its top shows, and off the islands already shown at any turn it shows at.
                const out = isle.fallAt * k + 1;
                const [fx, fz] = [x + Math.cos(isle.fallAngle) * out, z + Math.sin(isle.fallAngle) * out];
                // Gulls wheel up to 12 out and 10 up, by their island's size (fly).
                const g = Math.max(k, GULL_MIN);
                const body = [...shape, ...ring(x, top + 11 * g, z, 13 * g, 8), ...ring(x, top + 5 * g, z, 13 * g, 8), ...ring(x, top - d * 0.5, z, r * 0.5, 6)];
                if (!clear(crown, TOP_MARGIN) || !behind(body)) continue;
                // The fall pours as far down as it can without coming in front of the board, fading to mist
                // where it stops short of the sea (FALL_REACH).
                const reach = FALL_REACH.find((f) => {
                  const fall = [0.15, 0.4, 0.75, 1].map((g) => [fx, top + (SEA_Y - top) * f * g, fz]);
                  return (SEA_Y - top) * -f >= MIN_FALL && behind(fall) && sourced([fx, top, fz], fall);
                });
                if (reach === undefined) continue;
                // From every turn it shows whole or not at all (never cut off at an edge), off the others there.
                const seen = views.map((cam) => boxIn(shape, cam));
                if (seen.some((b) => b && !framed(b))) continue;
                if (seen.some((b, w) => b && boxes[w].some((o) => meets(b, o, 0.03)))) continue;
                best = { score, x, z, top, k, reach, seen };
                break;
              }
            }
          }
        }
        if (!best) continue;
        next++;
        taken.push({ x: best.x, z: best.z, r: isle.radius * best.k + 4 });
        best.seen.forEach((b, w) => b && boxes[w].push(b));
        this.settle(isle, best.x, best.top, best.z, best.k, best.reach);
      }
    }
    for (const g of this.gulls) g.group.visible = this.islands[g.island].group.visible;

    // Routes at sea, kept off the islands' water and each other.
    const route = (radius: number, v: number, speed: number): Route | null => {
      let best: { score: number; x: number; z: number } | null = null;
      for (let deg = 0; deg < 360; deg += 6) {
        const a = (deg * Math.PI) / 180;
        for (const dist of SEA_DISTS) {
          const [x, z] = [Math.cos(a) * dist, Math.sin(a) * dist];
          if (!free(x, z, radius + 3)) continue;
          const loop = ring(x, SEA_Y, z, radius + 2, 12);
          const score = shows(loop, views[v]);
          if (best && score <= best.score) continue;
          if (views.some((cam, w) => w !== v && shows(loop, cam) > score)) continue;
          if (clear(loop) && underSky(loop)) best = { score, x, z };
        }
      }
      if (!best) return null;
      taken.push({ x: best.x, z: best.z, r: radius + 3 });
      return { x: best.x, z: best.z, radius, angle: Math.random() * Math.PI * 2, speed };
    };
    let turn = 1;
    const nextTurn = () => turn++ % 4;
    for (const b of this.boats) {
      const r = route(11, nextTurn(), (Math.random() < 0.5 ? -1 : 1) * 0.05);
      b.mesh.visible = !!r;
      if (r) b.route = r;
    }
    for (const s of this.schools) {
      const r = route(9, nextTurn(), (Math.random() < 0.5 ? -1 : 1) * 0.1);
      s.mesh.visible = !!r;
      if (r) s.route = r;
    }
    for (const p of this.pods) {
      const r = route(8, nextTurn(), 0.12);
      for (const d of p.dolphins) d.mesh.visible = d.splash.visible = false;
      p.leaping = false;
      p.t = 1 + Math.random() * 3;
      if (r) p.route = r;
      else p.t = Infinity;
    }
    for (const s of this.shoals) {
      const r = route(4, nextTurn(), 0.35);
      s.points.visible = !!r;
      if (r) s.route = r;
    }
    // Reefs under the schools and shoals: static, so allowed anywhere they fall.
    const homes = [...this.schools.filter((s) => s.mesh.visible).map((s) => s.route), ...this.shoals.filter((s) => s.points.visible).map((s) => s.route)];
    this.reefs.forEach((reef, i) => {
      const h = homes[i];
      reef.visible = !!h;
      if (h) reef.position.set(h.x, SEA_Y + 0.05, h.z);
    });
  }

  /** Put an island at (x, top, z) at size k, and hang its fall, spray and shallows down to the sea. */
  private settle(isle: Island, x: number, top: number, z: number, k: number, reach: number): void {
    isle.top = top;
    isle.size = k;
    isle.group.position.set(x, top, z);
    isle.group.scale.setScalar(k);
    isle.group.visible = true;
    // In the island's own units, which its size scales.
    const drop = (top - SEA_Y) / k;
    isle.fall.scale.y = reach < 1 ? drop * reach : drop - 0.5;
    // Spray where it reaches the sea, under its foot: it leans out as it drops (makeIslands).
    isle.spray.visible = reach === 1;
    const out = isle.fallAt + 0.3 + Math.sin(FALL_LEAN) * (drop - 0.5);
    const [fx, fz] = [Math.cos(isle.fallAngle) * out, Math.sin(isle.fallAngle) * out];
    isle.spray.position.set(fx, -drop + 0.3, fz);
    isle.shallows.position.set(0, -drop + 0.06, 0);
  }

  /** The HUD's boxes on screen (the title, the score, the buttons), in NDC, so islands frame clear of them. */
  private hudBoxes(): Box[] {
    const stage = document.getElementById('stage')?.getBoundingClientRect();
    if (!stage?.width) return [];
    return ['.top .brand', '.top .score', '.bottom .actions', '.bottom .help'].flatMap((sel) => {
      const r = document.querySelector(sel)?.getBoundingClientRect();
      if (!r?.width) return [];
      const nx = (px: number) => ((px - stage.left) / stage.width) * 2 - 1;
      const ny = (py: number) => 1 - ((py - stage.top) / stage.height) * 2;
      return [{ x0: nx(r.left), x1: nx(r.right), y0: ny(r.bottom), y1: ny(r.top) }];
    });
  }

  update(seconds: number, dt: number, canvasHeight: number): void {
    this.uniforms.uHeight.value = canvasHeight;
    this.seaMap.offset.set(seconds * 0.004, seconds * 0.0025);
    this.fallMap.offset.y = seconds * 0.9;
    this.freshMap.offset.y = -seconds * 0.35;
    this.poolMap.offset.set(Math.sin(seconds * 0.4) * 0.1, seconds * 0.04);
    this.sparkles.forEach((pts, i) => ((pts.material as THREE.PointsMaterial).opacity = 0.25 + 0.55 * Math.max(0, Math.sin(seconds * 1.3 + i * 2.1))));
    for (const p of this.palms) p.crown.rotation.z = Math.sin(seconds * 0.8 + p.phase) * 0.05;
    for (const isle of this.islands) {
      if (!isle.group.visible) continue;
      const pulse = 1 + Math.sin(seconds * 2.3 + isle.radius) * 0.12;
      isle.spray.scale.set(3.4 * pulse, 1, 3.4 * pulse);
    }
    for (const g of this.gulls) if (g.group.visible) this.fly(g, seconds);
    for (const b of this.boats) {
      if (!b.mesh.visible) continue;
      const r = b.route;
      r.angle += r.speed * dt;
      b.mesh.position.set(r.x + Math.cos(r.angle) * r.radius, SEA_Y + 0.2, r.z + Math.sin(r.angle) * r.radius);
      b.mesh.rotation.set(0, -r.angle - Math.sign(r.speed) * (Math.PI / 2), Math.sin(seconds * 0.9 + r.radius) * 0.04);
    }
    for (const s of this.schools) {
      if (!s.mesh.visible) continue;
      const r = s.route;
      r.angle += r.speed * dt;
      const heading = -r.angle - Math.sign(r.speed) * (Math.PI / 2);
      const [cx, cz] = [r.x + Math.cos(r.angle) * r.radius, r.z + Math.sin(r.angle) * r.radius];
      const [hx, hz] = [Math.cos(-heading), Math.sin(-heading)];
      s.offsets.forEach((o, i) => {
        // Each ray keeps its place in the school (behind and beside the lead), drifting a little, flapping slowly.
        const drift = Math.sin(seconds * 0.5 + i * 1.7) * 0.6;
        const [back, side] = [o.x + drift, o.z + Math.cos(seconds * 0.4 + i) * 0.5];
        this.dummy.position.set(cx - hx * back - hz * side, SEA_Y + 0.06 + i * 0.004, cz - hz * back + hx * side);
        this.dummy.rotation.set(0, heading + Math.sin(seconds * 0.6 + i) * 0.12, 0);
        const flap = 1 + Math.sin(seconds * 1.7 + i * 0.9) * 0.2;
        this.dummy.scale.set(o.y, 1, o.y * flap);
        this.dummy.updateMatrix();
        s.mesh.setMatrixAt(i, this.dummy.matrix);
      });
      s.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.shoals) {
      if (!s.points.visible) continue;
      const r = s.route;
      r.angle += r.speed * dt;
      const pos = s.points.geometry.attributes.position;
      // A shoal swirls round its loop: each fish orbits the shoal's middle on its own small, wobbling path.
      const [cx, cz] = [r.x + Math.cos(r.angle) * r.radius, r.z + Math.sin(r.angle) * r.radius];
      for (let i = 0; i < pos.count; i++) {
        const [a0, rr, sp] = [s.seeds[i * 3], s.seeds[i * 3 + 1], s.seeds[i * 3 + 2]];
        const a = a0 + seconds * sp;
        const w = rr * (1 + 0.25 * Math.sin(seconds * 1.1 + a0 * 3));
        pos.setXYZ(i, cx + Math.cos(a) * w * 1.6, SEA_Y + 0.05, cz + Math.sin(a) * w);
      }
      pos.needsUpdate = true;
    }
    for (const p of this.pods) this.leap(p, dt);
  }

  /** A gull wheels round its island, mostly gliding with wings bent at the wrist, now and then flapping, banking into the turn. */
  private fly(g: Gull, seconds: number): void {
    const home = this.islands[g.island];
    const isle = home.group.position;
    const a = seconds * g.speed + g.phase;
    // Round a small island, a smaller circle (its size), so they stay by it.
    const [r, h] = [g.radius * Math.max(home.size, GULL_MIN), g.height * Math.max(home.size, GULL_MIN)];
    g.group.position.set(isle.x + Math.cos(a) * r, isle.y + h + Math.sin(seconds * 0.6 + g.phase) * 0.8, isle.z + Math.sin(a) * r);
    g.group.scale.setScalar(GULL_SIZE * Math.max(home.size, GULL_MIN));
    g.group.rotation.set(0, -a - Math.sign(g.speed) * (Math.PI / 2), 0);
    g.group.rotateX(Math.sign(g.speed) * 0.35);
    // Flapping for about a third of the time, in bursts.
    const burst = Math.max(0, Math.sin(seconds * 0.45 + g.phase * 3) - 0.45) / 0.55;
    const beat = Math.sin(seconds * 9 + g.phase * 5);
    const arm = 0.12 + burst * beat * 0.55;
    const hand = -0.3 + burst * Math.sin(seconds * 9 + g.phase * 5 - 0.8) * 0.5;
    g.arms[0].rotation.x = -arm;
    g.arms[1].rotation.x = arm;
    g.hands[0].rotation.x = -hand;
    // The hand is hinged inside the mirrored shoulder, so both turn the same way.
    g.hands[1].rotation.x = -hand;
  }

  /** A pod waits, then its dolphins leap one after another along their loop, a splash ring at each end. */
  private leap(p: Pod, dt: number): void {
    if (!Number.isFinite(p.t)) return;
    p.t -= p.leaping ? -dt : dt;
    if (!p.leaping) {
      if (p.t > 0) return;
      p.leaping = true;
      p.t = 0;
      p.route.angle += 0.8 + Math.random() * 1.5;
    }
    const r = p.route;
    let done = true;
    for (const d of p.dolphins) {
      const t = (p.t - d.delay) / LEAP_SECONDS;
      const mat = d.splash.material as THREE.MeshBasicMaterial;
      if (t < 0 || t > 1.3) {
        d.mesh.visible = false;
        d.splash.visible = false;
        if (t < 0) done = false;
        continue;
      }
      done = false;
      const along = r.angle + (t - 0.5) * 0.7 * Math.sign(r.speed);
      const heading = -along - Math.sign(r.speed) * (Math.PI / 2);
      const [x, z] = [r.x + Math.cos(along) * r.radius, r.z + Math.sin(along) * r.radius];
      d.mesh.visible = t <= 1;
      d.mesh.position.set(x, SEA_Y + Math.sin(Math.min(t, 1) * Math.PI) * 2.6 - 0.4, z);
      d.mesh.rotation.set(0, heading, Math.atan2(Math.cos(Math.min(t, 1) * Math.PI) * 2.6 * Math.PI, 6));
      // A ring where it leaves the water, then one where it comes back down.
      const back = t >= 0.5;
      const ring = back ? (t - 0.5) / 0.8 : t / 0.5;
      const at = r.angle + (back ? 0.35 : -0.35) * Math.sign(r.speed);
      d.splash.visible = true;
      d.splash.position.set(r.x + Math.cos(at) * r.radius, SEA_Y + 0.2, r.z + Math.sin(at) * r.radius);
      d.splash.scale.setScalar(0.8 + ring * 3);
      mat.opacity = Math.max(0, 1 - ring) * 0.8;
    }
    if (done) {
      p.leaping = false;
      p.t = 4 + Math.random() * 6;
    }
  }

  private makeSea(): THREE.Mesh {
    // The sea reaches nearly to the top of the view, so the islands and boats sit over it; only a thin band of sky shows above.
    const mat = hazed(new THREE.MeshBasicMaterial({ map: this.seaMap, depthWrite: false }), this.uniforms, 0.08, 0.6, 0.9, 1.0);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(SEA_RADIUS, 64), mat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = SEA_Y;
    sea.renderOrder = -6;
    sea.frustumCulled = false;
    return sea;
  }

  private makeIslands(): void {
    const rnd = seeded(31);
    const solid = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms);
    const leaves = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms);
    const fresh = hazedSolid(new THREE.MeshBasicMaterial({ map: this.freshMap }), this.uniforms);
    const pool = hazedSolid(new THREE.MeshBasicMaterial({ map: this.poolMap }), this.uniforms);
    const fallMat = hazed(new THREE.MeshBasicMaterial({ map: this.fallMap, vertexColors: true, depthWrite: false, side: THREE.DoubleSide }), this.uniforms, 0.05, 0.3, 0.97, 1.05);
    const sprayMat = hazed(new THREE.MeshBasicMaterial({ map: this.disc, color: 0xffffff, depthWrite: false, opacity: 0.85 }), this.uniforms, 0.05, 0.3, 0.97, 1.05);
    const reef = reefTexture(5);
    const shallowMat = hazed(new THREE.MeshBasicMaterial({ map: reef, depthWrite: false }), this.uniforms, 0.08, 0.5, 0.97, 1.05);
    // One fall of unit height, scaled to each island's drop, fading to spray before the sea: a curved sheet
    // bulging outward, so it reads as falling water from any side (a flat one seen edge-on was a thin line).
    const fallGeom = new THREE.CylinderGeometry(0.75, 0.95, 1, 10, 8, true, -Math.PI * 0.6, Math.PI * 1.2).translate(0, -0.5, 0);
    {
      const pos = fallGeom.attributes.position;
      const colors = new Float32Array(pos.count * 4);
      for (let v = 0; v < pos.count; v++) {
        const down = -pos.getY(v);
        colors.set([1, 1, 1, Math.min(1, Math.max(0, 1.15 - down * 1.15))], v * 4);
      }
      fallGeom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    }
    const crowns = [0, 1, 2].map((i) => crownGeometry(50 + i));
    for (let i = 0; i < ISLANDS; i++) {
      // Biggest first: they're framed in this order, so the best spots go to the big ones.
      const radius = 9.5 - i * 0.45 + rnd() * 0.6;
      const depth = radius * (1.25 + rnd() * 0.4);
      const parts = islandParts(radius, depth, 70 + i);
      const group = new THREE.Group();
      const trunks: THREE.BufferGeometry[] = [];
      // The pool and its stream, a hair over the sand.
      const water = new THREE.Mesh(new THREE.CircleGeometry(parts.pool.r, 18).rotateX(-Math.PI / 2), pool);
      water.position.set(parts.pool.x, 0.16, parts.pool.z);
      group.add(water);
      const len = parts.stream.to - parts.stream.from + 0.3;
      const streamGeom = new THREE.PlaneGeometry(0.7, len, 1, 6).rotateX(-Math.PI / 2);
      {
        // Meandering a little, and its texture repeating along it, not stretched.
        const p = streamGeom.attributes.position;
        const uv = streamGeom.attributes.uv;
        for (let v = 0; v < p.count; v++) {
          const along = p.getZ(v);
          p.setX(v, p.getX(v) + Math.sin(along * 1.4 + i) * 0.18);
          uv.setY(v, (along / 0.7) * 0.5);
        }
      }
      const stream = new THREE.Mesh(streamGeom, fresh);
      const mid = (parts.stream.from + parts.stream.to) / 2;
      stream.position.set(Math.cos(parts.fallAngle) * mid, 0.12, Math.sin(parts.fallAngle) * mid);
      stream.rotation.y = Math.PI / 2 - parts.fallAngle;
      group.add(stream);
      for (let k = 0; k < parts.palmSpots.length; k++) {
        const [px, pz] = parts.palmSpots[k];
        const lean = (rnd() - 0.3) * 1.8;
        const { geometry, top: crownAt } = trunkGeometry(3.8 + rnd() * 2, lean);
        const turn = rnd() * Math.PI * 2;
        trunks.push(geometry.rotateY(turn).translate(px, 0, pz));
        const crown = new THREE.Mesh(crowns[k % crowns.length], leaves);
        crownAt.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
        crown.position.set(px + crownAt.x, crownAt.y, pz + crownAt.z);
        crown.rotation.y = rnd() * Math.PI * 2;
        group.add(crown);
        this.palms.push({ crown, phase: rnd() * 6.28 });
      }
      group.add(new THREE.Mesh(mergeGeometries([parts.solid, ...trunks]), solid));
      // The fall, where the stream leaves the edge.
      const fall = new THREE.Mesh(fallGeom, fallMat);
      fall.position.set(Math.cos(parts.fallAngle) * (parts.fallAt - 0.45), 0.12, Math.sin(parts.fallAngle) * (parts.fallAt - 0.45));
      fall.rotation.y = Math.PI / 2 - parts.fallAngle;
      // Tipped outward a little, so it clears the rock as it falls.
      fall.rotateX(-FALL_LEAN);
      fall.renderOrder = 1;
      group.add(fall);
      const spray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sprayMat);
      spray.renderOrder = -3;
      group.add(spray);
      const shallows = new THREE.Mesh(new THREE.PlaneGeometry(radius * 3, radius * 3).rotateX(-Math.PI / 2), shallowMat);
      shallows.renderOrder = -5;
      group.add(shallows);
      group.visible = false;
      this.islands.push({ group, radius, depth, fallAngle: parts.fallAngle, fallAt: parts.fallAt, fall, spray, shallows, top: 0, size: 1 });
      this.group.add(group);
    }
  }

  private makeSparkles(): void {
    const map = softDot();
    for (let i = 0; i < 3; i++) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SPARKLES / 3) * 3), 3));
      const pts = new THREE.Points(geom, new THREE.PointsMaterial({ map, color: 0xffffff, size: 0.9, transparent: true, depthWrite: false, opacity: 0.5 }));
      pts.frustumCulled = false;
      this.sparkles.push(pts);
      this.group.add(pts);
    }
  }

  private makeBoats(): void {
    const geom = boatGeometry();
    const mat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms);
    const wakeMat = hazed(new THREE.MeshBasicMaterial({ map: this.disc, color: 0xffffff, depthWrite: false, opacity: 0.5 }), this.uniforms, 0.05, 0.25, 0.97, 1.05);
    for (let i = 0; i < BOATS; i++) {
      const boat = new THREE.Group();
      boat.add(new THREE.Mesh(geom, mat));
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wakeMat);
      wake.scale.set(6, 1, 1.6);
      wake.position.set(-3.5, 0.05, 0);
      boat.add(wake);
      boat.visible = false;
      this.group.add(boat);
      this.boats.push({ mesh: boat, route: { x: 0, z: 0, radius: 1, angle: 0, speed: 0 } });
    }
  }

  private makeGulls(): void {
    const rnd = seeded(71);
    const mat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.uniforms, 0.03, 0.15);
    const { body, arm, hand } = gullGeometries();
    // One or two to an island.
    const homes = [0, 0, 1, 2, 2, 3, 4, 5, 6, 7];
    for (const island of homes) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(body, mat));
      const arms: THREE.Object3D[] = [];
      const hands: THREE.Object3D[] = [];
      for (const side of [1, -1]) {
        const shoulder = new THREE.Group();
        shoulder.scale.z = side;
        shoulder.position.set(0.1, 0.05, 0);
        shoulder.add(new THREE.Mesh(arm, mat));
        const wrist = new THREE.Group();
        wrist.position.z = 1.05;
        wrist.add(new THREE.Mesh(hand, mat));
        shoulder.add(wrist);
        group.add(shoulder);
        arms.push(shoulder);
        hands.push(wrist);
      }
      group.visible = false;
      this.group.add(group);
      this.gulls.push({ group, arms, hands, island, radius: 7 + rnd() * 5, height: 6 + rnd() * 4, speed: (rnd() < 0.5 ? -1 : 1) * (0.22 + rnd() * 0.15), phase: rnd() * 6.28 });
    }
  }

  private makeSeaLife(): void {
    const rnd = seeded(81);
    const blank: Route = { x: 0, z: 0, radius: 1, angle: 0, speed: 0 };
    // Fading out with the sea at the top of the screen, if a ray ever swims that far.
    const rayMat = hazed(new THREE.MeshBasicMaterial({ color: 0x0c5866, depthWrite: false, opacity: 0.34 }), this.uniforms, 0, 0.3, 0.9, 1.0);
    const rayGeom = rayGeometry();
    for (let s = 0; s < RAY_SCHOOLS; s++) {
      const mesh = new THREE.InstancedMesh(rayGeom, rayMat, RAYS_PER_SCHOOL);
      mesh.renderOrder = -4;
      mesh.frustumCulled = false;
      mesh.visible = false;
      // Places in the school: x behind the lead, z beside it, y the ray's size.
      const offsets = Array.from({ length: RAYS_PER_SCHOOL }, (_, i) => new THREE.Vector3(i === 0 ? 0 : 2 + rnd() * 9, 1.1 + rnd() * 0.6 - i * 0.04, (rnd() - 0.5) * 9));
      this.group.add(mesh);
      this.schools.push({ route: { ...blank }, mesh, offsets });
    }
    const fishMap = softDot();
    for (let s = 0; s < SHOALS; s++) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FISH_PER_SHOAL * 3), 3));
      const points = new THREE.Points(geom, hazed(new THREE.PointsMaterial({ map: fishMap, color: 0x0b4f5a, size: 0.75, depthWrite: false, opacity: 0.55 }), this.uniforms, 0, 0.3, 0.9, 1.0));
      points.frustumCulled = false;
      points.renderOrder = -4;
      points.visible = false;
      const seeds = new Float32Array(FISH_PER_SHOAL * 3);
      for (let i = 0; i < FISH_PER_SHOAL; i++) seeds.set([rnd() * Math.PI * 2, 0.4 + Math.sqrt(rnd()) * 2.4, (rnd() < 0.85 ? 1 : -1) * (0.6 + rnd() * 0.5)], i * 3);
      this.group.add(points);
      this.shoals.push({ route: { ...blank }, points, seeds });
    }
    for (let i = 0; i < RAY_SCHOOLS + SHOALS; i++) {
      const reef = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), hazed(new THREE.MeshBasicMaterial({ map: reefTexture(90 + i), depthWrite: false }), this.uniforms, 0.08, 0.5, 0.97, 1.05));
      reef.renderOrder = -5;
      reef.visible = false;
      this.group.add(reef);
      this.reefs.push(reef);
    }
    const dolphinGeom = dolphinGeometry();
    const dolphinMat = hazedSolid(new THREE.MeshLambertMaterial({ vertexColors: true }), this.uniforms);
    for (let p = 0; p < PODS; p++) {
      const dolphins = Array.from({ length: PER_POD }, (_, k) => {
        const mesh = new THREE.Mesh(dolphinGeom, dolphinMat);
        mesh.scale.setScalar(1.3 - k * 0.12);
        mesh.visible = false;
        const splash = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.8, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
        splash.visible = false;
        this.group.add(mesh, splash);
        return { mesh, splash, delay: k * 0.45 };
      });
      this.pods.push({ route: { ...blank }, dolphins, t: Infinity, leaping: false });
    }
  }
}
