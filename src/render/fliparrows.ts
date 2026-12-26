import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * What a flip tile shows (the user, 2026-12-26: "more of like having arrows shooting from the flip tiles, with color
 * being different depending on whether we are on the base floor or the roof level"): glowing arrows shooting off it
 * toward the other floor, one after another. Orchid on the ground, mint on the ceiling.
 */
export const FLIP_COLORS = [0xe08bff, 0x62f5d8] as const;
/** The same two, for the marks where a flip lands, on a floor with no colors of its own for them. */
export const FLIP_MARKS = [0xc060f0, 0x2fcfb4] as const;

const ARROWS = 3;
/** How high they fly, in tiles, and how long each takes. Low enough not to hide the tile behind. */
const RISE = 1.35;
const SECONDS = 2.2;

/** One arrow pointing up, its tail's end at 0: a broad head on a tail that thins out. */
function arrow(phase: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([[-0.045, 0], [0.045, 0], [0.075, 0.3], [0.2, 0.26], [0, 0.52], [-0.2, 0.26], [-0.075, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geom = new THREE.ShapeGeometry(shape);
  geom.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(geom.attributes.position.count).fill(phase), 1));
  return geom;
}
let geometry: THREE.BufferGeometry | null = null;

/** Shared by every flip tile, so one update moves them all. */
const time = { value: 0 };
export function moveFlipArrows(seconds: number): void {
  time.value = seconds;
}

/** The arrows over one flip tile, always turned to face the camera, pointing away from their own floor. */
export function makeFlipArrows(color: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  // Kept for the whole visit, like the time.
  geometry ??= mergeGeometries(Array.from({ length: ARROWS }, (_, i) => arrow(i / ARROWS)));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vFade;
      varying float vUp;
      void main() {
        float t = fract(uTime / ${SECONDS.toFixed(2)} + aPhase);
        // Shot off fast, slowing as it goes.
        float high = (1.0 - (1.0 - t) * (1.0 - t)) * ${RISE.toFixed(2)};
        vFade = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.45, 1.0, t));
        vUp = position.y / 0.52;
        // Stretched while it's fast.
        float tall = position.y * (1.25 - 0.45 * t);
        vec4 foot = modelViewMatrix * vec4(0.0, 0.05 + high, 0.0, 1.0);
        // Pressed flat with its floor, while that floor lies as a ghost on the other (the peek).
        vec3 up = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        vec3 across = normalize(cross(up, foot.xyz)) * length(up);
        gl_Position = projectionMatrix * vec4(foot.xyz + up * tall + across * position.x, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      varying float vUp;
      void main() {
        // White-hot at the tip, thinning out down the tail.
        gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.45 * smoothstep(0.55, 1.0, vUp)), smoothstep(-0.1, 0.55, vUp) * vFade * uOpacity * 0.95);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  // The floor's own fade writes the material's opacity; a shader has to be told.
  mesh.onBeforeRender = () => {
    material.uniforms.uOpacity.value = material.opacity;
    material.depthWrite = false;
    material.uniformsNeedUpdate = true;
  };
  return mesh;
}
