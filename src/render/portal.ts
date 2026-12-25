// Portals (Portal Lab, 2026-12-25): a square frame the goal's size round a tunnel of light, each pair in its own color and
// with its own symbol, so a pair reads without color. What goes through one sinks into its surface while the part
// that has gone under already stands out of the other (the user: "half of it is in the portal and half of it is on
// the other side"): two copies, each cut off at its portal's surface.
import * as THREE from 'three';

/** Each pair's color: pair 0 blue with a diamond, pair 1 pink with two bars (not orange or purple, the switches' colors). */
export const PORTAL_COLORS = [0x2f9bff, 0xff3d8f];
/** A shut pair's frames: cold iron. */
const SHUT = new THREE.Color(0x6b7078);
/** The frame's outside width and its bars', the same as the goal's, and how wide that leaves the opening. */
const OUTSIDE = 0.96;
const BAR = 0.08;
export const PORTAL_OPENING = OUTSIDE - BAR * 2;
/** The surface things pass through, a little below the frame's top. */
const SURFACE = -0.04;
const CURTAIN = 0.95;
const MOTES = 160;
/** Motes at each portal over a trip. */
const TRIP_MOTES = 55;
const SHOCK_S = 0.45;
/** How long the frames stay lit up: longer than the trip, which is over in a blink, and never in the next move's way. */
const LIT_S = 0.5;

interface PortalView {
  x: number;
  y: number;
  color: THREE.Color;
  pair: number;
  glow: THREE.MeshStandardMaterial;
  tunnel: THREE.ShaderMaterial;
  curtain: THREE.ShaderMaterial;
  shock: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  shockAge: number;
  /** Shut by something resting on one of the pair: both go dull. */
  shut: boolean;
  /** Seconds since something started through it. */
  litAge: number;
  /** Time until its next idle mote. */
  wait: number;
}

const FLAT_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** Square rings of light falling away into the dark, quicker and brighter while something goes through. */
function tunnelMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.clone() }, uFlow: { value: 0 }, uBoost: { value: 0 }, uOpen: { value: 1 } },
    vertexShader: FLAT_VERTEX,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFlow;
      uniform float uBoost;
      uniform float uOpen;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float s = max(max(abs(p.x), abs(p.y)), 0.02);
        // Evenly spaced in depth, so they crowd together toward the middle.
        float ring = fract(log(s) * 1.7 + uFlow);
        float line = smoothstep(0.0, 0.1, ring) * (1.0 - smoothstep(0.1, 0.55, ring));
        float near = smoothstep(0.25, 1.0, s);
        float light = line * near * (0.55 + uBoost) + pow(s, 5.0) * 0.5 + uBoost * 0.25;
        vec3 c = vec3(0.008, 0.006, 0.02) + uColor * light * mix(0.12, 1.0, uOpen) + vec3(uBoost * line * near * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Light standing up out of the frame, fading upward. */
function curtainMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.clone() }, uStrength: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: FLAT_VERTEX,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 2.2) * uStrength);
        #include <colorspace_fragment>
      }`,
  });
}

/** The pair's symbol, flat on the surface: a diamond, or two bars. */
function symbol(pair: number): THREE.BufferGeometry {
  const shape = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const bar = (x: number) => shape([[x - 0.04, -0.15], [x + 0.04, -0.15], [x + 0.04, 0.15], [x - 0.04, 0.15]]);
  return new THREE.ShapeGeometry(pair ? [bar(-0.085), bar(0.085)] : [shape([[0, -0.17], [0.135, 0], [0, 0.17], [-0.135, 0]])]).rotateX(-Math.PI / 2);
}

/** A flat square frame, for the ripple a trip sends out. */
function squareRing(): THREE.BufferGeometry {
  const square = (r: number): THREE.Vector2[] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(square(0.5));
  shape.holes.push(new THREE.Path(square(0.44).reverse()));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** A copy of something that can go through, cut off at the surface; its materials are its own. */
function copyOf(source: THREE.Mesh, plane: THREE.Plane): THREE.Mesh {
  const cut = (m: THREE.Material | THREE.Material[]) => {
    const c = (m as THREE.Material).clone();
    c.clippingPlanes = [plane];
    return c;
  };
  const copy = new THREE.Mesh(source.geometry, cut(source.material));
  copy.castShadow = copy.receiveShadow = true;
  for (const child of source.children) if ((child as THREE.LineSegments).isLineSegments) copy.add(new THREE.LineSegments((child as THREE.LineSegments).geometry, cut((child as THREE.LineSegments).material)));
  // Drawn even while parked: `renderer.compile` skips clipping planes, so only drawing it builds the right shader.
  copy.traverse((o) => (o.frustumCulled = false));
  return copy;
}

const PARKED = 0.0001;

/** Every portal in a level, and what goes through them. */
export class Portals {
  readonly group = new THREE.Group();
  private views: PortalView[] = [];
  private copies = new Map<THREE.BufferGeometry, [THREE.Mesh, THREE.Mesh]>();
  private motes: PortalMote[] = [];
  private next = 0;
  /** How many motes each portal has let go this trip. */
  private streamed = 0;
  private points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOTES * 4), 4));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.1, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    for (let i = 0; i < MOTES; i++) this.motes.push({ at: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 1, color: new THREE.Color() });
  }

  get any(): boolean {
    return this.views.length > 0;
  }

  /** One portal's tile, without the ground under it. */
  add(x: number, y: number, pair: number): THREE.Object3D {
    const color = new THREE.Color(PORTAL_COLORS[pair]);
    const obj = new THREE.Group();
    const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 });
    const mid = (OUTSIDE - BAR) / 2;
    for (const [dx, dz, w, d] of [[0, -mid, OUTSIDE, BAR], [0, mid, OUTSIDE, BAR], [-mid, 0, BAR, PORTAL_OPENING], [mid, 0, BAR, PORTAL_OPENING]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), glow);
      bar.position.set(dx, -0.1, dz);
      bar.receiveShadow = true;
      obj.add(bar);
    }
    const tunnel = tunnelMaterial(color);
    const well = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL_OPENING, PORTAL_OPENING).rotateX(-Math.PI / 2), tunnel);
    well.position.y = SURFACE;
    const mark = new THREE.Mesh(symbol(pair), glow);
    mark.position.y = SURFACE + 0.005;
    const curtain = curtainMaterial(color);
    for (let side = 0; side < 4; side++) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(OUTSIDE - BAR, CURTAIN), curtain);
      wall.position.set(Math.sin((side * Math.PI) / 2) * mid, CURTAIN / 2, Math.cos((side * Math.PI) / 2) * mid);
      wall.rotation.y = (side * Math.PI) / 2;
      wall.renderOrder = 4;
      obj.add(wall);
    }
    const shock = new THREE.Mesh(squareRing(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    shock.position.y = 0.02;
    shock.visible = false;
    obj.add(well, mark, shock);
    this.views.push({ x, y, color, pair, glow, tunnel, curtain, shock, shockAge: SHOCK_S, shut: false, litAge: LIT_S, wait: Math.random() });
    return obj;
  }

  /** Make the copies of what can go through ahead of time, so no trip waits for a shader. `top` is where the frame's tops are in the world. */
  prepare(sources: THREE.Mesh[], top: number): void {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(top + SURFACE));
    for (const s of sources) {
      const pair: [THREE.Mesh, THREE.Mesh] = [copyOf(s, plane), copyOf(s, plane)];
      this.copies.set(s.geometry, pair);
      this.group.add(...pair);
    }
    this.park();
  }

  /** No trip is showing: the copies are away. */
  park(): void {
    this.streamed = 0;
    for (const pair of this.copies.values()) for (const c of pair) c.scale.setScalar(PARKED), c.position.set(0, 0, 0), (c.castShadow = false);
  }

  /** Something `height` tall is this far (0-1) from one portal to the other. */
  carry(source: THREE.Mesh, height: number, from: { x: number; y: number }, to: { x: number; y: number }, t: number): void {
    const pair = this.copies.get(source.geometry);
    if (!pair) return;
    // Slows a little at each end, steady between, so the half-and-half middle can be seen.
    const e = t * 0.55 + (0.5 - 0.5 * Math.cos(Math.PI * t)) * 0.45;
    // It slims to fit inside the frame as it starts down, and fills out once it's all through.
    const squeeze = Math.min(t / 0.16, (1 - t) / 0.16, 1);
    const wide = 1 - (1 - (PORTAL_OPENING - 0.01) / 0.98) * squeeze * squeeze * (3 - 2 * squeeze);
    const deep = height - SURFACE;
    pair.forEach((c, i) => {
      const at = i ? to : from;
      c.castShadow = true;
      c.scale.set(wide, 1, wide);
      c.position.set(at.x, height / 2 - deep * (i ? 1 - e : e), at.y);
    });
    const views = [this.at(from), this.at(to)];
    const due = Math.floor(t * TRIP_MOTES);
    const fresh = Math.max(0, due - this.streamed);
    this.streamed = due;
    views.forEach((v, i) => {
      if (!v) return;
      // Motes drawn in round the one, thrown out of the other.
      for (let n = 0; n < fresh; n++) this.stream(v, i === 0);
    });
  }

  /** Something starts from one to the other: both light up. */
  light(...at: { x: number; y: number }[]): void {
    for (const c of at) {
      const v = this.at(c);
      if (v) v.litAge = 0;
    }
  }

  /** Every light and ripple out at once, when a trip is undone. */
  dim(): void {
    for (const v of this.views) (v.litAge = LIT_S), (v.shockAge = SHOCK_S);
  }

  /** The ripple a portal sends out as something enters or leaves it. */
  ripple(at: { x: number; y: number }): void {
    const v = this.at(at);
    if (v) v.shockAge = 0;
  }

  /** Something rests on one of these cells: its whole pair is shut. */
  shut(on: (x: number, y: number) => boolean): void {
    const pairs = new Set(this.views.filter((v) => on(v.x, v.y)).map((v) => v.pair));
    for (const v of this.views) v.shut = pairs.has(v.pair);
  }

  update(dt: number): void {
    if (!this.any) return;
    for (const v of this.views) {
      v.litAge = Math.min(v.litAge + dt, LIT_S);
      const boost = Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, (v.litAge / LIT_S) * 0.9 + 0.1))));
      // A stone's trip shuts the pair as it lands: they go grey once the light has died down.
      const shut = v.shut && v.litAge >= LIT_S;
      const open = shut ? 0 : 1;
      v.tunnel.uniforms.uFlow.value += dt * open * (0.35 + boost * 2.2);
      v.tunnel.uniforms.uBoost.value = boost;
      v.tunnel.uniforms.uOpen.value = open;
      v.tunnel.uniforms.uColor.value.copy(shut ? SHUT : v.color);
      v.glow.color.copy(shut ? SHUT : v.color);
      v.glow.emissiveIntensity = open * 0.55 + boost * 0.9;
      v.curtain.uniforms.uStrength.value = open * 0.16 + boost * 0.6;
      v.shockAge += dt;
      const s = v.shockAge / SHOCK_S;
      v.shock.visible = s < 1;
      v.shock.scale.setScalar(1 + s * 0.9);
      v.shock.material.opacity = Math.max(0, 0.75 * (1 - s) ** 2);
      v.wait -= dt;
      if (v.wait < 0 && open) {
        v.wait = 0.25 + Math.random() * 0.3;
        this.mote(v, 0.36, new THREE.Vector3(0, 0.3 + Math.random() * 0.25, 0), 1.5, 0);
      }
    }
    const { position, color } = this.points.geometry.attributes;
    this.motes.forEach((m, i) => {
      m.age += dt;
      if (m.age < m.life) m.at.addScaledVector(m.v, dt);
      position.setXYZ(i, m.at.x, m.at.y, m.at.z);
      // Fading by its alpha: the sky is the page behind the canvas, which a darkened mote would show against as black.
      color.setXYZW(i, m.color.r, m.color.g, m.color.b, Math.max(0, 1 - m.age / m.life));
    });
    position.needsUpdate = color.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const pair of this.copies.values()) for (const c of pair) c.traverse((o) => ((o as THREE.Mesh).material as THREE.Material).dispose());
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  private at(c: { x: number; y: number }): PortalView | undefined {
    return this.views.find((v) => v.x === c.x && v.y === c.y);
  }

  private stream(v: PortalView, inward: boolean): void {
    const life = 0.35 + Math.random() * 0.2;
    const m = this.mote(v, inward ? 0.75 : 0.45, new THREE.Vector3(), life, inward ? 0.25 + Math.random() * 0.5 : 0);
    const [dx, dz] = [m.at.x - v.x, m.at.z - v.y];
    if (inward) m.v.set((-dx * 0.55) / life, -m.at.y / life, (-dz * 0.55) / life);
    else m.v.set(dx * 1.6, 0.8 + Math.random() * 1.4, dz * 1.6);
  }

  /** A mote on a square of this half width round a portal. */
  private mote(v: PortalView, half: number, velocity: THREE.Vector3, life: number, up: number): PortalMote {
    const m = this.motes[this.next];
    this.next = (this.next + 1) % MOTES;
    const along = (Math.random() * 2 - 1) * half;
    const side = Math.random() < 0.5 ? half : -half;
    const [dx, dz] = Math.random() < 0.5 ? [along, side] : [side, along];
    m.at.set(v.x + dx, up, v.y + dz);
    m.v.copy(velocity);
    m.age = 0;
    m.life = life;
    m.color.copy(v.color).lerp(new THREE.Color(0xffffff), Math.random() * 0.4);
    return m;
  }
}

type PortalMote = { at: THREE.Vector3; v: THREE.Vector3; age: number; life: number; color: THREE.Color };
