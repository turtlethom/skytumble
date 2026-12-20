import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Scenery, canvas, seeded, softDot } from './scenery';

/**
 * Copperhill Mines' surroundings (world 10, 2026-12-20). The board hangs in a timbered mine shaft: four walls of
 * timber cribbing framed by heavy beams and posts, rising past the top of the screen from every turn, so no sky
 * shows (the user, on the first build's open working: "this looks way too much like mountains. there should be
 * more of a mineshaft feel"). A side tunnel goes back into the rock from every wall, square timber sets receding
 * into the dark, rails running out of it onto a shelf, a cart in some, lanterns at the mouth and inside whose light
 * pools on the timbers. Ladders run down two walls, a lit cage rides slowly up and down the shaft, crossbeams span
 * it far below the board, and far lanterns glow down there. Bats loop round the shaft; dust drifts past the board.
 *
 * The square fits the camera's four turns: each turn faces a wall square on. `frame` sets the shaft's height so the
 * tunnels' floors sit a little above the board on screen from every turn, as the crater settles its rim. Everything
 * fades by screen height into the dark (crater.ts's `fadeMaterial`), and lanterns light what is near them by world
 * position (`LAMPS` uniforms, so no lights are added to the scene). Lanterns are scenery only (*Lanterns cut*).
 */

const DEEP = new THREE.Color(0x0c0907);
const TIMBER = new THREE.Color(0x6a5440);
const TIMBER_DARK = new THREE.Color(0x4a3a2c);
const IRON = new THREE.Color(0x3a3734);
const RUST = new THREE.Color(0x6e3f26);
const LAMP = new THREE.Color(0xffb460);

/** The shaft's half width at reach 1 (a big board pushes it out, as the crater's ring), and how far it runs up and down. */
const HALF = 42;
const TOP = 120;
const BOTTOM = -200;
/** Where on the screen the tunnels' floors sit, from -1 at the bottom to 1 at the top (the lowest of the four turns): a little over the board. */
const EYE_AT = 0.52;
const SCREEN_DARK = 0.36;
const SCREEN_LIT = 0.86;
/** The framing: beams every SET up the walls, posts at the corners and a third of the way along each wall. */
const SET = 8;
const BEAM = 1.1;
/** Texture scale: units the cribbing sheet covers. */
const CRIB_UNITS = 12;
/** A side tunnel's opening and how far back it runs. */
const MOUTH_W = 6.2;
const MOUTH_H = 5.6;
const DEPTH = 20;
/** Lanterns that light things: a mouth and an inner lantern for each wall's tunnel, then the cage's. */
const LAMPS = 9;
const LAMP_REACH = 5.5;
const BATS = 5;
const BAT_SIZE = 1.8;
const DUST = 50;
const DEEP_LAMPS = 24;
/** The cage: which wall, how far along it, and how far it rides. */
const CAGE_WALL = 0;
const CAGE_LOW = -70;
const CAGE_HIGH = 14;

interface Station {
  wall: number;
  x: number;
  y: number;
  cart: boolean;
}

interface Bat {
  angle: number;
  speed: number;
  radius: number;
  lift: number;
  phase: number;
}

interface Mote {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  drift: number;
}

/**
 * Timber cribbing, tiling both ways: square timbers laid in courses, butt joints staggered, each lit from above
 * and shadowed below, with grain, checks and spikes; here and there one is missing and the rock shows behind.
 */
function cribTexture(): THREE.CanvasTexture {
  const S = 1024;
  const COURSES = 16;
  const ROW = S / COURSES;
  const [c, ctx] = canvas(S);
  const rnd = seeded(37);
  ctx.fillStyle = '#100b08';
  ctx.fillRect(0, 0, S, S);
  for (let r = 0; r < COURSES; r++) {
    const y = r * ROW;
    let x = rnd() * 300;
    const start = x;
    while (x < start + S) {
      const len = Math.min(180 + rnd() * 260, start + S - x);
      const missing = rnd() < 0.05;
      const tint = 0.8 + rnd() * 0.35;
      const draw = (ox: number) => {
        const [x0, x1] = [x + ox + 2, x + ox + len - 2];
        if (missing) {
          // The rock behind, with a copper glint.
          ctx.fillStyle = '#231d19';
          ctx.fillRect(x0, y + 2, x1 - x0, ROW - 4);
          ctx.strokeStyle = 'rgba(196,122,66,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x0 + 10, y + ROW * 0.6);
          ctx.lineTo((x0 + x1) / 2, y + ROW * 0.45);
          ctx.lineTo(x1 - 14, y + ROW * 0.55);
          ctx.stroke();
          return;
        }
        const g = ctx.createLinearGradient(0, y + 3, 0, y + ROW - 3);
        const shadeOf = (r0: number, g0: number, b0: number) => `rgb(${(r0 * tint) | 0},${(g0 * tint) | 0},${(b0 * tint) | 0})`;
        g.addColorStop(0, shadeOf(150, 126, 100));
        g.addColorStop(0.25, shadeOf(118, 96, 74));
        g.addColorStop(0.75, shadeOf(86, 68, 52));
        g.addColorStop(1, shadeOf(42, 32, 24));
        ctx.fillStyle = g;
        ctx.fillRect(x0, y + 3, x1 - x0, ROW - 6);
        // Grain along it, and a few checks.
        for (let k = 0; k < 5; k++) {
          ctx.strokeStyle = `rgba(30,20,14,${0.15 + rnd() * 0.2})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          const gy = y + 8 + rnd() * (ROW - 16);
          ctx.moveTo(x0 + rnd() * 20, gy);
          ctx.bezierCurveTo(x0 + len * 0.3, gy + (rnd() - 0.5) * 6, x0 + len * 0.6, gy + (rnd() - 0.5) * 6, x1 - rnd() * 20, gy);
          ctx.stroke();
        }
        for (let k = 0; k < 2; k++) {
          ctx.strokeStyle = 'rgba(18,12,8,0.55)';
          ctx.lineWidth = 1.5;
          const [cx, cy] = [x0 + rnd() * len, y + 14 + rnd() * (ROW - 28)];
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 20 + rnd() * 40, cy + (rnd() - 0.5) * 3);
          ctx.stroke();
        }
        // Darker, rough butt ends, with a spike in each.
        ctx.fillStyle = 'rgba(20,14,10,0.45)';
        ctx.fillRect(x0, y + 3, 5, ROW - 6);
        ctx.fillRect(x1 - 5, y + 3, 5, ROW - 6);
        ctx.fillStyle = '#2a2624';
        ctx.fillRect(x0 + 10, y + ROW / 2 - 2, 4, 4);
        ctx.fillRect(x1 - 14, y + ROW / 2 - 2, 4, 4);
      };
      draw(0);
      if (x + len > S) draw(-S);
      x += len;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / CRIB_UNITS, 1 / CRIB_UNITS);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * The rock's face, tiling both ways: layered grey-brown strata, fractures, grit, and thin copper veins (one gold)
 * with a little green staining beside them: the tunnels' rock. (The first build's open working drew its veins in
 * vertex colors, and they came out as big orange blotches.)
 */
function rockTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = canvas(S);
  const rnd = seeded(71);
  // Everything is drawn nine times, shifted by the tile, so the sheet wraps both ways without a seam.
  const wrapped = (draw: () => void) => {
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        ctx.save();
        ctx.translate(dx, dy);
        draw();
        ctx.restore();
      }
    }
  };
  ctx.fillStyle = 'rgb(60,54,49)';
  ctx.fillRect(0, 0, S, S);
  // Strata: bands of different shades, their edges wavering (whole waves across the tile, so they wrap).
  const shades = ['rgb(74,66,58)', 'rgb(50,45,41)', 'rgb(66,61,57)', 'rgb(44,40,37)', 'rgb(80,71,61)', 'rgb(55,50,46)', 'rgb(70,64,59)', 'rgb(47,42,38)'];
  shades.forEach((shade, b) => {
    const [y0, k, ph, amp] = [b * 64 + rnd() * 20, 1 + Math.floor(rnd() * 3), rnd() * 6, 4 + rnd() * 8];
    const edge = (x: number, off: number) => y0 + off + Math.sin((x / S) * Math.PI * 2 * k + ph) * amp + Math.sin((x / S) * Math.PI * 2 * (k + 2) + ph * 2) * amp * 0.3;
    const h = 26 + rnd() * 40;
    wrapped(() => {
      ctx.fillStyle = shade;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) ctx.lineTo(x, edge(x, 0));
      for (let x = S; x >= 0; x -= 8) ctx.lineTo(x, edge(x, h));
      ctx.fill();
      // A dark parting line along the top of each layer.
      ctx.strokeStyle = 'rgba(18,14,12,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) ctx.lineTo(x, edge(x, 0));
      ctx.stroke();
    });
  });
  // Fractures across the layers, short and steep.
  for (let i = 0; i < 40; i++) {
    const [x, y, len, lean] = [rnd() * S, rnd() * S, 10 + rnd() * 30, (rnd() - 0.5) * 0.6];
    wrapped(() => {
      ctx.strokeStyle = `rgba(16,12,10,${0.35 + rnd() * 0.3})`;
      ctx.lineWidth = 1 + rnd();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + lean * len + (rnd() - 0.5) * 4, y + len * 0.5);
      ctx.lineTo(x + lean * len * 2, y + len);
      ctx.stroke();
    });
  }
  // Grit.
  for (let i = 0; i < 2600; i++) {
    const v = rnd();
    ctx.fillStyle = v < 0.5 ? `rgba(20,16,14,${0.2 + rnd() * 0.3})` : `rgba(150,140,128,${0.1 + rnd() * 0.2})`;
    ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  // Veins: running mostly along the layers, a dark seam with the metal in it, green staining beside some.
  for (let i = 0; i < 6; i++) {
    const gold = i === 0;
    const pts: [number, number][] = [];
    let [x, y] = [rnd() * S, rnd() * S];
    const steps = 8 + Math.floor(rnd() * 8);
    let dir = (rnd() - 0.5) * 0.5;
    for (let k = 0; k < steps; k++) {
      pts.push([x, y]);
      dir = THREE.MathUtils.clamp(dir + (rnd() - 0.5) * 0.7, -0.7, 0.7);
      x += 18 + rnd() * 16;
      y += dir * 22;
    }
    const line = (style: string, width: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach(([px, py]) => ctx.lineTo(px, py));
      ctx.stroke();
    };
    const stain = !gold && rnd() < 0.6;
    wrapped(() => {
      if (stain) line('rgba(70,120,100,0.16)', 12);
      line('rgba(16,11,8,0.6)', 5);
      line(gold ? '#e3bd55' : '#c47a42', gold ? 1.6 : 2);
    });
    // Glints along it.
    for (let g = 0; g < 4; g++) {
      const [px, py] = pts[Math.floor(rnd() * pts.length)];
      wrapped(() => {
        ctx.fillStyle = gold ? '#fff0a8' : '#f2b07a';
        ctx.fillRect(px - 1, py - 1, 2.5, 2.5);
      });
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Light from up the shaft, a little to one side, for shading by hand (everything here is unlit). */
const LIGHT = new THREE.Vector3(-0.3, 0.88, 0.36).normalize();

/** Color a geometry's faces by how they face the light, in one base color. */
function shade(geo: THREE.BufferGeometry, base: THREE.Color, grain = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i);
    const lit = Math.max(0, n.dot(LIGHT));
    const speck = grain ? (Math.sin(pos.getX(i) * 7.1 + pos.getY(i) * 3.3 + pos.getZ(i) * 5.7) * 0.5 + 0.5) * grain : 0;
    c.copy(base).multiplyScalar(0.5 + lit * 0.75 - speck);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

/** A bat's wing: a scalloped membrane from the body out to the right (+x), its leading edge forward (+z). */
function wingGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.18);
  s.lineTo(0.55, 0.3);
  s.lineTo(1.1, 0.12);
  s.quadraticCurveTo(0.95, -0.05, 0.8, -0.22);
  s.quadraticCurveTo(0.62, -0.08, 0.48, -0.24);
  s.quadraticCurveTo(0.3, -0.1, 0, -0.16);
  s.closePath();
  // Drawn in x-y; laid flat so y becomes forward (+z).
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2);
}


export class WorkingsScenery implements Scenery {
  readonly group = new THREE.Group();
  private uniforms = {
    uHeight: { value: 1 },
    uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, -999, 0)) },
    uLampK: { value: new Array<number>(LAMPS).fill(0) },
  };
  /** The shaft and everything in it, raised or sunk by `frame`. */
  private bowl = new THREE.Group();
  private half = HALF;
  private spread = 6;
  private stations: Station[] = [];
  private walls: THREE.Mesh | null = null;
  private tunnels: THREE.Mesh | null = null;
  private props: THREE.Mesh | null = null;
  private wallMat: THREE.MeshBasicMaterial;
  private tunnelMat: THREE.MeshBasicMaterial;
  private propMat: THREE.MeshBasicMaterial;
  private cage: THREE.Mesh;
  private cageX = 0;
  /** Each lantern's place in the shaft, and its flicker. */
  private lamps: THREE.Vector3[] = Array.from({ length: LAMPS }, () => new THREE.Vector3());
  private lampPhase: number[] = [];
  private glow: THREE.Points;
  private deep: THREE.Points;
  private deepPhase: number[] = [];
  private bats: Bat[] = [];
  private batBodies: THREE.InstancedMesh;
  private batWings: THREE.InstancedMesh;
  private dust: THREE.Points;
  private motes: Mote[] = [];
  private dummy = new THREE.Object3D();
  private ray = new THREE.Vector3();
  private at = new THREE.Vector3();

  constructor() {
    const rnd = seeded(41);
    // A tunnel in every wall, each in its own place along it and a little up or down.
    const along = [-0.14, 0.16, -0.04, 0.1];
    const up = [0, -1.2, 0.8, -0.5];
    for (let w = 0; w < 4; w++) this.stations.push({ wall: w, x: along[w], y: up[w], cart: w % 2 === 0 });
    for (let i = 0; i < BATS; i++) {
      this.bats.push({ angle: rnd() * Math.PI * 2, speed: (0.08 + rnd() * 0.06) * (rnd() < 0.5 ? 1 : -1), radius: 0.72 + rnd() * 0.15, lift: 6 + rnd() * 8, phase: rnd() * 10 });
    }
    this.lampPhase = Array.from({ length: LAMPS }, () => rnd() * 20);
    this.deepPhase = Array.from({ length: DEEP_LAMPS }, () => rnd() * 20);
    this.wallMat = this.litMaterial(new THREE.MeshBasicMaterial({ map: cribTexture() }), 0.3);
    const rock = rockTexture();
    rock.repeat.set(1 / 10, 1 / 10);
    this.tunnelMat = this.litMaterial(new THREE.MeshBasicMaterial({ map: rock, vertexColors: true, side: THREE.DoubleSide }), 0.35);
    this.propMat = this.litMaterial(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.6);
    this.cage = new THREE.Mesh(this.cageGeometry(), this.propMat);
    this.bowl.add(this.cage);
    this.glow = this.makePoints(LAMPS, 2.2);
    this.deep = this.makePoints(DEEP_LAMPS, 0.9);
    this.bowl.add(this.glow, this.deep);
    [this.batBodies, this.batWings] = this.makeBats();
    this.bowl.add(this.batBodies, this.batWings);
    this.dust = this.makePoints(DUST, 0.13);
    for (let i = 0; i < DUST; i++) this.motes.push({ x: 0, y: 0, z: 0, age: 0, life: 10, drift: 0 });
    this.group.add(this.bowl, this.dust);
    this.bowl.position.y = -20;
  }

  /**
   * Unlit, as the crater's: `ambient` times its color, plus warm light from every lantern near it (by world
   * position), then faded into the dark lower down the screen.
   */
  private litMaterial(mat: THREE.MeshBasicMaterial, ambient: number): THREE.MeshBasicMaterial {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHeight = this.uniforms.uHeight;
      shader.uniforms.uLamps = this.uniforms.uLamps;
      shader.uniforms.uLampK = this.uniforms.uLampK;
      const v = (c: THREE.Color) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying vec3 vMineWorld;\nvoid main() {')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vMineWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `uniform float uHeight;\nuniform vec3 uLamps[${LAMPS}];\nuniform float uLampK[${LAMPS}];\nvarying vec3 vMineWorld;\nvoid main() {`)
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
  float lit = 0.0;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 d = vMineWorld - uLamps[i];
    lit += uLampK[i] / (1.0 + dot(d, d) / ${(LAMP_REACH * LAMP_REACH).toFixed(1)});
  }
  gl_FragColor.rgb *= ${ambient.toFixed(2)} + ${v(LAMP)} * lit * 2.2;
  float up = gl_FragCoord.y / uHeight;
  gl_FragColor.rgb = mix(${v(DEEP)}, gl_FragColor.rgb, smoothstep(${SCREEN_DARK.toFixed(2)}, ${SCREEN_LIT.toFixed(2)}, up));`,
        );
    };
    return mat;
  }

  /** Wall w's frame: x along the wall, y up, z out from it toward the middle. Walls face the four turns. */
  private wallMatrix(w: number): THREE.Matrix4 {
    const a = (w * Math.PI) / 2;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const along = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    return new THREE.Matrix4().makeBasis(along, new THREE.Vector3(0, 1, 0), out.clone().negate()).setPosition(out.multiplyScalar(this.half));
  }

  /** Rebuild the shaft for this board's size: the walls with their tunnel openings, the tunnels, and every timber. */
  private build(): void {
    const H = this.half;
    const faces: THREE.BufferGeometry[] = [];
    const bores: THREE.BufferGeometry[] = [];
    const parts: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, color: THREE.Color, grain = 0.08) => shade(new THREE.BoxGeometry(w, h, d), color, grain);
    let lamp = 0;
    for (const st of this.stations) {
      const m = this.wallMatrix(st.wall);
      const put = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => parts.push(geo.translate(x, y, z).applyMatrix4(m));
      const x0 = st.x * H;
      const y0 = st.y;
      // The wall: cribbing over the whole face, with the tunnel's opening cut out of it. Past the corners a little,
      // so the walls meet.
      const face = new THREE.Shape();
      face.moveTo(-H - 2, BOTTOM);
      face.lineTo(H + 2, BOTTOM);
      face.lineTo(H + 2, TOP);
      face.lineTo(-H - 2, TOP);
      face.closePath();
      const hole = new THREE.Path();
      hole.moveTo(x0 - MOUTH_W / 2, y0);
      hole.lineTo(x0 - MOUTH_W / 2, y0 + MOUTH_H);
      hole.lineTo(x0 + MOUTH_W / 2, y0 + MOUTH_H);
      hole.lineTo(x0 + MOUTH_W / 2, y0);
      hole.closePath();
      face.holes.push(hole);
      faces.push(new THREE.ShapeGeometry(face).applyMatrix4(m));
      // Beams across the wall every SET, the lowest above the tunnel's cap; posts at the corners and the thirds.
      for (let y = y0 + MOUTH_H + 1.8 - SET * 26; y < TOP; y += SET) put(box(2 * H, BEAM, 1.2, TIMBER), 0, y, 0.6);
      for (const px of [-H + 0.6, -H / 3, H / 3, H - 0.6]) put(box(BEAM, TOP - BOTTOM, 1.3, TIMBER_DARK), px, (TOP + BOTTOM) / 2, 0.65);
      // The tunnel: rock on its floor, sides and roof, darkening into the rock; a black end.
      const run = (geo: THREE.BufferGeometry) => {
        const p = geo.attributes.position;
        const col: number[] = [];
        for (let i = 0; i < p.count; i++) {
          const k = Math.max(0.05, 1 + p.getZ(i) / DEPTH) ** 1.5;
          col.push(k, k, k);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        return geo;
      };
      const inner = (geo: THREE.BufferGeometry) => bores.push(run(geo).applyMatrix4(m));
      inner(new THREE.PlaneGeometry(MOUTH_W, DEPTH, 1, 6).rotateX(-Math.PI / 2).translate(x0, y0, -DEPTH / 2));
      inner(new THREE.PlaneGeometry(MOUTH_W, DEPTH, 1, 6).rotateX(Math.PI / 2).translate(x0, y0 + MOUTH_H, -DEPTH / 2));
      for (const s of [-1, 1]) inner(new THREE.PlaneGeometry(DEPTH, MOUTH_H, 6, 1).rotateY(s * Math.PI / 2).translate(x0 + (s * MOUTH_W) / 2, y0 + MOUTH_H / 2, -DEPTH / 2));
      inner(new THREE.PlaneGeometry(MOUTH_W, MOUTH_H).translate(x0, y0 + MOUTH_H / 2, -DEPTH));
      // Square sets down the tunnel, the mouth's the heaviest, standing out from the wall.
      for (let k = 0; k < 5; k++) {
        const z = k === 0 ? 0.4 : -k * 4;
        const t = k === 0 ? 0.55 : 0.36;
        const half = MOUTH_W / 2 - (k === 0 ? -t / 2 : t / 2);
        for (const s of [-1, 1]) put(box(t, MOUTH_H, t, TIMBER), x0 + s * half, y0 + MOUTH_H / 2, z);
        put(box(MOUTH_W + (k === 0 ? 1.4 : 0), t, t, TIMBER), x0, y0 + MOUTH_H - (k === 0 ? -t / 2 : t / 2), z);
      }
      // Lagging over the roof inside.
      for (let k = 0; k < 11; k++) put(box(MOUTH_W - 0.4, 0.12, 1.5, TIMBER_DARK), x0, y0 + MOUTH_H - 0.08, -0.8 - k * 1.7);
      // A shelf in front of the mouth, the track running out of the tunnel onto it.
      put(box(MOUTH_W + 4, 1.2, 3.4, TIMBER_DARK), x0, y0 - 0.6, 1.7);
      for (let k = 0; k < 6; k++) put(box(MOUTH_W + 4, 0.08, 0.5, TIMBER, 0.12), x0, y0 + 0.02, 0.3 + k * 0.56);
      for (const rx of [-0.6, 0.6]) put(box(0.12, 0.14, DEPTH + 3, IRON, 0), x0 + rx, y0 + 0.14, -DEPTH / 2 + 1.5);
      for (let k = 0; k < 12; k++) put(box(1.7, 0.08, 0.28, TIMBER_DARK, 0.05), x0, y0 + 0.05, 2.4 - k * 1.7);
      // A cart just inside some, in the lantern's light.
      if (st.cart) {
        put(box(1.6, 0.85, 1.2, RUST, 0.1), x0, y0 + 0.72, -2.4);
        for (const wx of [-0.6, 0.6]) for (const wz of [-2.8, -2]) put(shade(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10).rotateZ(Math.PI / 2), IRON, 0), x0 + wx, y0 + 0.25, wz);
      }
      // Lanterns: one hanging from the mouth's cap, one from a set deep inside.
      for (const [lx, ly, lz] of [[x0 + MOUTH_W / 2 - 0.5, y0 + MOUTH_H - 0.7, 1.0], [x0 - 1, y0 + MOUTH_H - 1.2, -8.4]]) {
        put(box(0.05, 0.5, 0.05, IRON, 0), lx, ly + 0.45, lz);
        put(box(0.34, 0.46, 0.34, IRON, 0), lx, ly, lz);
        this.lamps[lamp++].set(lx, ly, lz).applyMatrix4(m);
      }
      // A ladder down the walls without the cage, beside the tunnel.
      if (st.wall % 2 === 1) {
        const lx = x0 + (x0 > 0 ? -1 : 1) * (MOUTH_W / 2 + 6);
        for (const s of [-0.45, 0.45]) put(box(0.16, TOP - BOTTOM, 0.16, TIMBER), lx + s, (TOP + BOTTOM) / 2, 1.45);
        for (let y = BOTTOM + 60; y < 40; y += 0.9) put(box(0.9, 0.09, 0.12, TIMBER_DARK, 0), lx, y, 1.45);
      }
    }
    // Crossbeams spanning the shaft far below the board, each way in turn.
    for (const [k, y] of [-34, -52, -76].entries()) {
      const beam = box(2 * H + 2, BEAM * 1.3, BEAM * 1.3, TIMBER_DARK);
      parts.push(k % 2 ? beam.rotateY(Math.PI / 2).translate(H * 0.3, y, 0) : beam.translate(0, y, -H * 0.25));
    }
    // The cage's guides, down the cage's wall.
    const m = this.wallMatrix(CAGE_WALL);
    this.cageX = -H * 0.58;
    for (const s of [-1.9, 1.9]) parts.push(box(0.4, TOP - BOTTOM, 0.4, TIMBER).translate(this.cageX + s, (TOP + BOTTOM) / 2, 2.2).applyMatrix4(m));
    const swap = (old: THREE.Mesh | null, geos: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (old) {
        old.geometry.dispose();
        this.bowl.remove(old);
      }
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.bowl.add(mesh);
      for (const g of geos) g.dispose();
      return mesh;
    };
    this.walls = swap(this.walls, faces, this.wallMat);
    this.tunnels = swap(this.tunnels, bores, this.tunnelMat);
    this.props = swap(this.props, parts, this.propMat);
    // Far lanterns on the walls lower down, in the dark of the shaft.
    const rnd = seeded(53);
    const deep = this.deep.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < DEEP_LAMPS; i++) {
      this.at.set((rnd() * 2 - 1) * (H - 3), -16 - rnd() * 80, 0.8).applyMatrix4(this.wallMatrix(i % 4));
      deep.setXYZ(i, this.at.x, this.at.y, this.at.z);
    }
    deep.needsUpdate = true;
  }

  /** The cage: an open timber frame with iron straps, a lantern inside, and its rope running up out of sight. */
  private cageGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, color: THREE.Color, x: number, y: number, z: number) => parts.push(shade(new THREE.BoxGeometry(w, h, d), color, 0.06).translate(x, y, z));
    for (const sx of [-1.35, 1.35]) for (const sz of [-1, 1]) box(0.22, 3.4, 0.22, TIMBER, sx, 1.7, sz);
    for (const y of [0.1, 3.4]) {
      box(2.9, 0.22, 2.2, y < 1 ? TIMBER_DARK : TIMBER, 0, y, 0);
    }
    for (const y of [1.2, 2.3]) for (const sz of [-1, 1]) box(2.8, 0.08, 0.08, IRON, 0, y, sz);
    box(0.08, 100, 0.08, IRON, 0, 53.5, 0);
    box(0.3, 0.4, 0.3, IRON, 0, 2.6, 0);
    return mergeGeometries(parts);
  }

  private makePoints(count: number, size: number): THREE.Points {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    const mat = new THREE.PointsMaterial({ map: softDot(), vertexColors: true, size: size / Math.tan((38 / 2) * (Math.PI / 180)), sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }

  private makeBats(): [THREE.InstancedMesh, THREE.InstancedMesh] {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1c1613, side: THREE.DoubleSide });
    const bodies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6).scale(0.42, 0.34, 0.8), mat, BATS);
    const wings = new THREE.InstancedMesh(wingGeometry(), mat, BATS * 2);
    bodies.frustumCulled = wings.frustumCulled = false;
    return [bodies, wings];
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
    this.half = HALF * Math.max(1, (viewSize * 0.9 + 28) / 46);
    this.build();
    const rnd = seeded(17);
    this.motes.forEach((m, i) => {
      this.respawnMote(m, rnd);
      m.age = (i / this.motes.length) * m.life;
    });
  }

  /** Set the shaft's height so the tunnels' floors show at EYE_AT on the screen, or lower, from every resting turn. */
  frame(views: THREE.PerspectiveCamera[]): void {
    const c = this.group.position;
    const r = this.half;
    let eye = Infinity;
    for (const cam of views) {
      cam.updateMatrixWorld();
      const p = cam.position;
      const d = this.ray.set(0, EYE_AT, 0.5).unproject(cam).sub(p).normalize();
      // Where the ray meets the wall it faces (the walls are square to the turns).
      const [ox, oz] = [p.x - c.x, p.z - c.z];
      const t = Math.min(Math.abs(d.x) > 1e-4 ? (Math.sign(d.x) * r - ox) / d.x : Infinity, Math.abs(d.z) > 1e-4 ? (Math.sign(d.z) * r - oz) / d.z : Infinity);
      eye = Math.min(eye, p.y + t * d.y);
    }
    this.bowl.position.y = eye;
  }

  update(seconds: number, dt: number, canvasHeight: number): void {
    this.uniforms.uHeight.value = canvasHeight;
    // The cage rides slowly down into the dark and back, resting a while at each end.
    const ride = (Math.sin(seconds * 0.05) + 1) / 2;
    const k = THREE.MathUtils.smoothstep(ride, 0.15, 0.85);
    const cy = THREE.MathUtils.lerp(CAGE_LOW, CAGE_HIGH, k);
    this.at.set(this.cageX, cy, 2.2).applyMatrix4(this.wallMatrix(CAGE_WALL));
    this.cage.position.copy(this.at);
    this.cage.rotation.y = -(CAGE_WALL * Math.PI) / 2 - Math.PI / 2;
    this.lamps[LAMPS - 1].set(this.at.x, this.at.y + 2.6, this.at.z);
    // Lanterns flicker, each on its own; they light the shaft through the uniforms, in world space.
    this.bowl.updateMatrixWorld();
    const pos = this.glow.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.glow.geometry.attributes.color as THREE.BufferAttribute;
    const flick = (ph: number) => 0.82 + Math.sin(seconds * 7.3 + ph) * 0.07 + Math.sin(seconds * 13.1 + ph * 2.1) * 0.05 + Math.sin(seconds * 1.7 + ph) * 0.06;
    this.lamps.forEach((l, i) => {
      const f = flick(this.lampPhase[i]);
      pos.setXYZ(i, l.x, l.y, l.z);
      col.setXYZ(i, LAMP.r * f * 0.9, LAMP.g * f * 0.9, LAMP.b * f * 0.9);
      this.uniforms.uLamps.value[i].copy(l).applyMatrix4(this.bowl.matrixWorld);
      this.uniforms.uLampK.value[i] = f;
    });
    pos.needsUpdate = true;
    col.needsUpdate = true;
    const dcol = this.deep.geometry.attributes.color as THREE.BufferAttribute;
    this.deepPhase.forEach((ph, i) => {
      const f = flick(ph) * 0.55;
      dcol.setXYZ(i, LAMP.r * f, LAMP.g * f, LAMP.b * f);
    });
    dcol.needsUpdate = true;
    // Bats: loops round the shaft near the walls, over the tunnels, where the lanterns show them (lower down, in the dark, they were lost).
    const d = this.dummy;
    for (const [i, b] of this.bats.entries()) {
      b.angle += b.speed * dt;
      const r = this.half * (b.radius + Math.sin(seconds * 0.5 + b.phase) * 0.06);
      const y = b.lift + Math.sin(seconds * 0.9 + b.phase) * 2 + Math.sin(seconds * 2.3 + b.phase * 2) * 0.6;
      const yaw = b.speed > 0 ? -b.angle : Math.PI - b.angle;
      const flap = Math.sin(seconds * 15 + b.phase * 3) * 0.85;
      const bank = Math.sin(seconds * 0.7 + b.phase) * 0.25;
      d.position.set(Math.cos(b.angle) * r, y, Math.sin(b.angle) * r);
      d.rotation.set(0, yaw, bank, 'YXZ');
      d.scale.setScalar(BAT_SIZE);
      d.updateMatrix();
      this.batBodies.setMatrixAt(i, d.matrix);
      for (const side of [1, -1]) {
        d.rotation.set(0, yaw, bank + side * flap, 'YXZ');
        d.scale.set(side * BAT_SIZE, BAT_SIZE, BAT_SIZE);
        d.updateMatrix();
        this.batWings.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), d.matrix);
      }
    }
    this.batBodies.instanceMatrix.needsUpdate = true;
    this.batWings.instanceMatrix.needsUpdate = true;
    // Dust drifting up through the lantern light, fading in and out.
    const mpos = this.dust.geometry.attributes.position as THREE.BufferAttribute;
    const mcol = this.dust.geometry.attributes.color as THREE.BufferAttribute;
    for (const [i, m] of this.motes.entries()) {
      m.age += dt;
      if (m.age > m.life) {
        this.respawnMote(m, Math.random);
        m.age = 0;
      }
      const t = m.age / m.life;
      mpos.setXYZ(i, m.x + Math.sin(seconds * 0.3 + m.drift) * 0.6, m.y + m.age * 0.18, m.z + Math.cos(seconds * 0.25 + m.drift) * 0.6);
      const f = Math.sin(t * Math.PI) * 0.55;
      mcol.setXYZ(i, f, 0.86 * f, 0.62 * f);
    }
    mpos.needsUpdate = true;
    mcol.needsUpdate = true;
  }
}
