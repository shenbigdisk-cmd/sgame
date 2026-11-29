import * as THREE from 'three';
import { getNoiseTexture } from './saltlineVisuals';

/**
 * Instanced billboard particle system with Saltline-inspired sun-lit eroding
 * smoke puffs and HDR fire/spark cores.
 *
 * Every particle lives in a fixed slot of a pre-allocated instance buffer, so
 * spawning smoke, sparks and fire never allocates during a firefight.
 */

const PARTICLE_VERT = `
attribute vec4 pColor;
attribute vec2 pMeta; // x = normalized age (0..1), y = rotation angle
varying vec4 vColor;
varying vec2 vUv;
varying vec2 vMeta;
varying vec3 vCamRight;
varying vec3 vCamUp;
varying vec3 vCamFwd;
void main() {
  vColor = pColor;
  vUv = uv;
  vMeta = pMeta;
  vec3 center = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float s = instanceMatrix[0][0];
  float c = cos(pMeta.y);
  float sn = sin(pMeta.y);
  vec2 rotPos = vec2(position.x * c - position.y * sn, position.x * sn + position.y * c);
  vCamRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vCamUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vCamFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec4 mv = modelViewMatrix * vec4(center, 1.0);
  mv.xy += rotPos * s;
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FRAG_ADDITIVE = `
uniform sampler2D tNoise;
varying vec4 vColor;
varying vec2 vUv;
varying vec2 vMeta;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float d = length(p);
  if (d > 1.0) discard;
  float n = texture2D(tNoise, vUv * 0.85 + vec2(vMeta.y * 0.13, vMeta.x * 0.35)).r;
  float core = smoothstep(1.0, 0.08, d + (n - 0.5) * 0.22);
  float hot = smoothstep(0.55, 0.0, d);
  float a = core * vColor.a;
  if (a < 0.004) discard;
  vec3 rgb = vColor.rgb * (1.0 + hot * 0.85);
  gl_FragColor = vec4(rgb, a);
}`;

const PARTICLE_FRAG_LIT_SMOKE = `
uniform sampler2D tNoise;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbCol;
varying vec4 vColor;
varying vec2 vUv;
varying vec2 vMeta;
varying vec3 vCamRight;
varying vec3 vCamUp;
varying vec3 vCamFwd;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float d = sqrt(r2);

  // Two-octave wispy cloud density & Saltline age-based silhouette erosion
  vec2 uv1 = vUv * 0.55 + vec2(vMeta.y * 0.17, vMeta.x * 0.12);
  vec2 uv2 = vUv * 1.35 - vec2(vMeta.x * 0.19, vMeta.y * 0.11);
  float wisp = texture2D(tNoise, uv1).r * 0.65 + texture2D(tNoise, uv2).g * 0.35;
  float radial = smoothstep(1.0, 0.18, d);
  float density = radial * (0.58 + 0.68 * wisp);
  float erode = vMeta.x * 0.44;
  float a = smoothstep(erode, erode + 0.48, density) * vColor.a;
  if (a < 0.006) discard;

  // Approximate spherical puff normal in world space for directional sun + sky wrap lighting
  float nz = sqrt(max(0.0, 1.0 - r2));
  vec3 worldN = normalize(vCamRight * p.x + vCamUp * p.y - vCamFwd * nz);
  float sunWrap = clamp(dot(worldN, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  float upWrap = clamp(worldN.y * 0.5 + 0.5, 0.0, 1.0);
  // Brighter rim where smoke is thin + sunlit
  float rim = (1.0 - nz) * pow(sunWrap, 2.0) * 0.35;
  vec3 light = uAmbCol * (0.48 + 0.52 * upWrap) + uSunCol * (0.28 + 0.72 * sunWrap * sunWrap + rim);
  vec3 rgb = vColor.rgb * clamp(light, vec3(0.35), vec3(1.55));
  gl_FragColor = vec4(rgb, a);
}`;

export interface ParticleSpec {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  size0: number; size1: number;
  c0: [number, number, number];
  c1: [number, number, number];
  grav: number;
  drag: number;
  alpha: number;
}

export class ParticleSystem {
  mesh: THREE.InstancedMesh;
  private cap: number;
  private count = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array; // size0,size1 pairs
  private col: Float32Array; // c0 rgb, c1 rgb
  private grav: Float32Array;
  private drag: Float32Array;
  private alpha: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private colorAttr: THREE.InstancedBufferAttribute;
  private metaAttr: THREE.InstancedBufferAttribute;
  private mat: THREE.ShaderMaterial;

  constructor(capacity: number, additive: boolean) {
    this.cap = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity * 2);
    this.col = new Float32Array(capacity * 6);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);

    const geo = new THREE.PlaneGeometry(1, 1);
    this.colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pColor', this.colorAttr);
    geo.setAttribute('pMeta', this.metaAttr);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tNoise: { value: getNoiseTexture() },
        uSunDir: { value: new THREE.Vector3(0.45, 0.7, 0.55).normalize() },
        uSunCol: { value: new THREE.Color(0xffdfa8) },
        uAmbCol: { value: new THREE.Color(0x8899aa) },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: additive ? PARTICLE_FRAG_ADDITIVE : PARTICLE_FRAG_LIT_SMOKE,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** Sync smoke billboard lighting to the current biome's sun & hemisphere palette. */
  setLighting(sunDir: THREE.Vector3, sunCol: THREE.ColorRepresentation, ambCol: THREE.ColorRepresentation) {
    this.mat.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.mat.uniforms.uSunCol.value.set(sunCol);
    this.mat.uniforms.uAmbCol.value.set(ambCol);
  }

  emit(p: ParticleSpec) {
    let i = this.count;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap);
    else this.count++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = p.vx; this.vel[i * 3 + 1] = p.vy; this.vel[i * 3 + 2] = p.vz;
    this.life[i] = p.life;
    this.maxLife[i] = p.life;
    this.size[i * 2] = p.size0; this.size[i * 2 + 1] = p.size1;
    this.col[i * 6] = p.c0[0]; this.col[i * 6 + 1] = p.c0[1]; this.col[i * 6 + 2] = p.c0[2];
    this.col[i * 6 + 3] = p.c1[0]; this.col[i * 6 + 4] = p.c1[1]; this.col[i * 6 + 5] = p.c1[2];
    this.grav[i] = p.grav;
    this.drag[i] = p.drag;
    this.alpha[i] = p.alpha;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.spin[i] = (Math.random() - 0.5) * 1.4;
  }

  private copy(from: number, to: number) {
    for (let k = 0; k < 3; k++) {
      this.pos[to * 3 + k] = this.pos[from * 3 + k];
      this.vel[to * 3 + k] = this.vel[from * 3 + k];
    }
    this.life[to] = this.life[from];
    this.maxLife[to] = this.maxLife[from];
    this.size[to * 2] = this.size[from * 2];
    this.size[to * 2 + 1] = this.size[from * 2 + 1];
    for (let k = 0; k < 6; k++) this.col[to * 6 + k] = this.col[from * 6 + k];
    this.grav[to] = this.grav[from];
    this.drag[to] = this.drag[from];
    this.alpha[to] = this.alpha[from];
    this.rot[to] = this.rot[from];
    this.spin[to] = this.spin[from];
  }

  update(dt: number) {
    const m = this.mesh.instanceMatrix.array as Float32Array;
    const c = this.colorAttr.array as Float32Array;
    const meta = this.metaAttr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.count--;
        if (i < this.count) this.copy(this.count, i);
        i--;
        continue;
      }
      const d = 1 - this.drag[i] * dt;
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.rot[i] += this.spin[i] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      const s = this.size[i * 2] + (this.size[i * 2 + 1] - this.size[i * 2]) * t;
      const o = i * 16;
      m[o] = s; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = s; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = s; m[o + 11] = 0;
      m[o + 12] = this.pos[i * 3]; m[o + 13] = this.pos[i * 3 + 1]; m[o + 14] = this.pos[i * 3 + 2]; m[o + 15] = 1;
      const ci = i * 6;
      c[i * 4] = this.col[ci] + (this.col[ci + 3] - this.col[ci]) * t;
      c[i * 4 + 1] = this.col[ci + 1] + (this.col[ci + 4] - this.col[ci + 1]) * t;
      c[i * 4 + 2] = this.col[ci + 2] + (this.col[ci + 5] - this.col[ci + 2]) * t;
      c[i * 4 + 3] = this.alpha[i] * (1 - t * t);
      meta[i * 2] = t;
      meta[i * 2 + 1] = this.rot[i];
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
