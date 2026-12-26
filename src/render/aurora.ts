import * as THREE from 'three';

/**
 * Frost Isle's northern lights: curtains hung round the whole sky, so they turn with the camera, and the glow they
 * throw on the snow far below, which is what shows of them in most of the picture (the camera looks down, so only a
 * band along the top is sky). One flat sheet over the top of the screen, and no texture. If it runs slowly, cut RAYS first.
 */

export const AURORA_GREEN = 0x54ffb0;
export const AURORA_VIOLET = 0xb06cff;
/** How far down the screen (from the bottom, 0 to 1) the sheet reaches. */
const SHEET_FROM = 0.58;

const glsl = (hex: number) => {
  // As drawn, not linear light: the sheet writes straight to the screen, like the page's own sky behind it.
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => (v / 255).toFixed(4));
  return `vec3(${r}, ${g}, ${b})`;
};

/** Shader lines for `auroraGlow(place)`: slow patches of the lights' color on snow, by where it is in the world. Needs `uTime`. */
export const AURORA_GLOW = `
  uniform float uTime;
  vec3 auroraGlow(vec2 at) {
    float drift = uTime * 0.06;
    float a = sin(at.x * 0.045 + drift + 1.7 * sin(at.y * 0.03 - drift * 0.6));
    float b = sin(at.y * 0.05 - drift * 0.8 + 1.5 * sin(at.x * 0.026 + drift * 0.5) + 2.0);
    return vec3(-0.12, 0.85, 0.35) * smoothstep(-0.1, 1.0, a) + vec3(0.42, 0.05, 0.6) * smoothstep(0.2, 1.0, b) * 0.6;
  }`;

export class Aurora {
  readonly mesh: THREE.Mesh;
  private uniforms = { uTime: { value: 0 }, uYaw: { value: 0 }, uSpan: { value: 1 } };

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vAt = vec2(position.x, mix(${SHEET_FROM.toFixed(2)}, 1.0, position.y * 0.5 + 0.5));
          gl_Position = vec4(position.x, vAt.y * 2.0 - 1.0, 0.99999, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uYaw; uniform float uSpan;
        varying vec2 vAt;
        // Whole numbers of waves round the sky, so the curtains meet themselves behind you.
        float fold(float a, float k) {
          return sin(a * 3.0 + uTime * 0.05 + k * 2.1) * 0.5 + sin(a * 7.0 - uTime * 0.08 + k * 4.0) * 0.28 + sin(a * 17.0 + uTime * 0.11 + k) * 0.1;
        }
        float rays(float a, float k) {
          float r = sin(a * 61.0 + uTime * 0.35 + k * 3.0 + 2.0 * sin(a * 13.0 - uTime * 0.12));
          float s = sin(a * 113.0 - uTime * 0.27 + k * 5.0 + 1.6 * sin(a * 19.0 + uTime * 0.09));
          // Bunched into folds, with calm stretches between, so the rays never come evenly.
          float bunch = 0.5 + 0.5 * sin(a * 9.0 + uTime * 0.06 + k * 2.7 + 1.8 * sin(a * 4.0 - uTime * 0.04));
          return mix(0.75, 0.55 + 0.3 * r + 0.3 * s, bunch);
        }
        void main() {
          float a = uYaw + atan(vAt.x * uSpan);
          vec3 light = vec3(0.0);
          float cover = 0.0;
          for (int i = 0; i < 3; i++) {
            float k = float(i);
            float hem = 0.8 + k * 0.05 + 0.06 * fold(a, k);
            float up = vAt.y - hem;
            // A sharp bright hem, thinning away upward.
            float curtain = smoothstep(-0.012, 0.006, up) * exp(-max(up, 0.0) * (7.5 - k));
            float strength = curtain * rays(a, k) * (0.8 + 0.4 * sin(a * 2.0 + uTime * 0.07 + k * 2.4));
            vec3 color = mix(${glsl(AURORA_GREEN)}, ${glsl(AURORA_VIOLET)}, clamp(up * 6.5 - 0.1 + k * 0.15, 0.0, 1.0));
            light += color * strength;
            cover += strength;
          }
          cover = max(cover, 0.0);
          gl_FragColor = vec4(light / max(cover, 0.001), min(cover, 0.92) * smoothstep(${SHEET_FROM.toFixed(2)}, ${(SHEET_FROM + 0.12).toFixed(2)}, vAt.y));
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    // Behind everything, at the back of the depth: the far summits thin away over it.
    this.mesh.renderOrder = -5.5;
  }

  update(seconds: number, camera: THREE.Camera, center: THREE.Vector3): void {
    this.uniforms.uTime.value = seconds;
    this.uniforms.uYaw.value = -Math.atan2(camera.position.x - center.x, camera.position.z - center.z);
    if (camera instanceof THREE.PerspectiveCamera) this.uniforms.uSpan.value = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  }
}
