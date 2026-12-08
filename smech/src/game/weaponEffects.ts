import * as THREE from 'three';

export interface LaserLanceOptions {
  color?: number;
  coreColor?: number;
  width?: number;
  duration?: number;
  style?: 'laser' | 'helix' | 'pulse';
  machRings?: number;
}

interface ActiveLance {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  age: number;
  duration: number;
  baseRadius: number;
  length: number;
}

interface ActiveLightning {
  group: THREE.Group;
  age: number;
  duration: number;
}

interface ActiveRing {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  age: number;
  duration: number;
  minRadius: number;
  maxRadius: number;
  initialOpacity: number;
  travelVel?: THREE.Vector3;
}

interface ActiveDome {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  age: number;
  duration: number;
  maxRadius: number;
}

const MAX_SCORCHES = 64;

const SCORCH_VERTEX = /* glsl */ `
  attribute vec4 aScorchMeta; // x: spawnTime, y: duration, z: seed, w: glowIntensity
  attribute vec3 aScorchGlow;
  varying vec2 vUv;
  varying vec4 vMeta;
  varying vec3 vGlow;
  void main() {
    vUv = uv;
    vMeta = aScorchMeta;
    vGlow = aScorchGlow;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const SCORCH_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec4 vMeta;
  varying vec3 vGlow;
  uniform float uNow;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    float age = uNow - vMeta.x;
    float dur = max(0.01, vMeta.y);
    if (age < 0.0 || age >= dur) discard;

    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x) + vMeta.z * 6.28318;
    // Jagged radial blast rays & irregular crater lip
    float rays = sin(ang * 9.0 + sin(ang * 4.0 + vMeta.z * 11.0) * 1.4) * 0.5 + 0.5;
    float micro = hash21(floor((p + vMeta.z) * 24.0));
    float warpedR = r + (rays - 0.5) * 0.14 * r + (micro - 0.5) * 0.05;

    // Charred carbon soot core + raised crater rim ring
    float soot = smoothstep(0.98, 0.18, warpedR);
    float rim = exp(-pow((warpedR - 0.58) / 0.14, 2.0));

    // Radial molten magma / vitrified plasma cracks cooling rapidly over first 40% of life
    float crackWave = abs(sin(ang * 7.0 + warpedR * 6.5 - vMeta.z * 9.0));
    float crack = smoothstep(0.22, 0.02, crackWave) * smoothstep(0.76, 0.06, warpedR);
    float coreHot = smoothstep(0.36, 0.0, warpedR);
    float heatFade = pow(clamp(1.0 - age / (dur * 0.45), 0.0, 1.0), 1.7) * vMeta.w;

    float lifeFade = 1.0 - smoothstep(dur * 0.65, dur, age);
    float alpha = clamp((soot * 0.72 + rim * 0.24) * lifeFade, 0.0, 0.86);

    vec3 charCol = mix(vec3(0.035, 0.032, 0.03), vec3(0.09, 0.08, 0.07), rim);
    vec3 emberCol = vGlow * (1.8 * crack + 2.4 * coreHot) * heatFade;
    gl_FragColor = vec4(charCol + emberCol, max(alpha, clamp((crack + coreHot) * heatFade, 0.0, 0.95)));
  }
`;

const LANCE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  uniform float uPhase;
  uniform float uStyle;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float axial = uv.y;
    float endTaper = smoothstep(0.0, 0.045, axial) * smoothstep(1.0, 0.955, axial);
    float ripple = 1.0;
    if (uStyle > 1.5) {
      // Pulse packet wave along coil lance
      ripple = 0.82 + 0.34 * (0.5 + 0.5 * sin(axial * 28.0 - uPhase * 22.0));
    } else if (uStyle > 0.5) {
      // Double-helix twist modulation for rail / cryo lance
      float angle = atan(pos.z, pos.x);
      ripple = 0.78 + 0.42 * abs(sin(angle * 2.0 + axial * 24.0 - uPhase * 16.0));
    } else {
      // Collimated mega-particle laser harmonic shimmer
      ripple = 0.9 + 0.16 * sin(axial * 18.0 - uPhase * 26.0);
    }
    pos.xz *= (0.32 + 0.68 * endTaper) * ripple;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const LANCE_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uOpacity;
  uniform float uPhase;
  uniform float uStyle;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndv = clamp(abs(dot(normalize(vNormalView), viewDir)), 0.0, 1.0);

    float core = pow(ndv, 3.2);
    float mid = pow(ndv, 1.35);
    float corona = pow(ndv, 0.55);

    float wave = 1.0;
    if (uStyle > 1.5) {
      wave = 0.68 + 0.52 * pow(0.5 + 0.5 * sin(vUv.y * 34.0 - uPhase * 28.0), 2.0);
    } else if (uStyle > 0.5) {
      float helixBand = 0.5 + 0.5 * sin(vUv.x * 12.56637 + vUv.y * 30.0 - uPhase * 18.0);
      wave = 0.62 + 0.65 * pow(helixBand, 2.2);
    } else {
      wave = 0.82 + 0.28 * sin(vUv.y * 22.0 - uPhase * 32.0);
    }

    float endFade = smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
    vec3 col = mix(uColor * 1.35, uCoreColor * 1.9, clamp(core * 1.25, 0.0, 1.0));
    col *= wave;
    float alpha = (corona * 0.42 + mid * 0.58 + core * 0.85) * endFade * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

const RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    // RingGeometry UVs map radius across vUv or position; smooth bright rim
    vec2 centered = vUv - vec2(0.5);
    float r = length(centered) * 2.0;
    float band = smoothstep(0.56, 0.84, r) * smoothstep(1.02, 0.88, r);
    vec3 hot = mix(uColor * 1.3, vec3(1.0), band * 0.55);
    gl_FragColor = vec4(hot, clamp(band * uOpacity * 1.35, 0.0, 1.0));
  }
`;

const DOME_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DOME_FRAGMENT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uPhase;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndv = clamp(abs(dot(normalize(vNormalView), viewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.1);
    float lat = 0.5 + 0.5 * sin(vLocalPos.y * 22.0 - uPhase * 14.0);
    float lon = 0.5 + 0.5 * sin(atan(vLocalPos.z, vLocalPos.x) * 12.0 + uPhase * 8.0);
    float grid = smoothstep(0.72, 0.98, max(lat, lon));
    vec3 col = mix(uColor * 1.25, vec3(0.95, 0.99, 1.0), grid * 0.5 + fresnel * 0.35);
    float alpha = (fresnel * 0.78 + grid * 0.28 + 0.08) * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

const MAX_CASINGS = 48;

const CASING_VERTEX = /* glsl */ `
  attribute vec4 aCasingOriginScale;
  attribute vec4 aCasingVelSeed;
  attribute vec3 aCasingMeta;
  uniform float uNow;
  varying float vLife;
  varying float vHeat;
  varying vec3 vWorldNorm;
  varying float vAxial;

  void main() {
    float age = uNow - aCasingMeta.x;
    float dur = max(aCasingMeta.y, 0.001);
    if (age < 0.0 || age > dur) {
      vLife = 0.0;
      vHeat = 0.0;
      vWorldNorm = vec3(0.0, 1.0, 0.0);
      vAxial = 0.5;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float p = age / dur;
    vLife = (1.0 - smoothstep(0.72, 1.0, p));
    vHeat = max(0.0, 1.0 - p * 1.65);
    vAxial = position.y + 0.5;

    float spin = age * (15.0 + aCasingVelSeed.w * 11.0) + aCasingVelSeed.w * 6.283;
    float cx = cos(spin), sx = sin(spin);
    float cz = cos(spin * 0.73), sz = sin(spin * 0.73);

    vec3 local = position * aCasingOriginScale.w;
    // Rotate around X then Z for 3D tumble
    vec3 rx = vec3(local.x, local.y * cx - local.z * sx, local.y * sx + local.z * cx);
    vec3 rpos = vec3(rx.x * cz - rx.y * sz, rx.x * sz + rx.y * cz, rx.z);

    vec3 nx = vec3(normal.x, normal.y * cx - normal.z * sx, normal.y * sx + normal.z * cx);
    vWorldNorm = normalize(vec3(nx.x * cz - nx.y * sz, nx.x * sz + nx.y * cz, nx.z));

    vec3 world = aCasingOriginScale.xyz + aCasingVelSeed.xyz * age + vec3(0.0, -14.5 * age * age, 0.0);
    if (world.y < aCasingMeta.z + 0.08) {
      world.y = aCasingMeta.z + 0.08 + abs(sin(age * 11.5 + aCasingVelSeed.w * 4.0)) * 0.26 * max(0.0, 1.0 - p);
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(world + rpos, 1.0);
  }
`;

const CASING_FRAGMENT = /* glsl */ `
  varying float vLife;
  varying float vHeat;
  varying vec3 vWorldNorm;
  varying float vAxial;

  void main() {
    if (vLife <= 0.001) discard;
    vec3 n = normalize(vWorldNorm);
    float sunGlint = pow(max(0.0, dot(n, normalize(vec3(0.45, 0.82, 0.35)))), 5.0);
    float skyFill = 0.42 + 0.58 * max(0.0, n.y);
    vec3 brass = vec3(0.88, 0.64, 0.22) * skyFill + vec3(1.0, 0.93, 0.72) * sunGlint * 1.15;
    // Hot orange neck glow on freshly ejected shells
    float neck = smoothstep(0.55, 0.98, vAxial);
    vec3 col = brass + vec3(1.0, 0.42, 0.08) * vHeat * (0.35 + neck * 0.85);
    gl_FragColor = vec4(col, vLife);
  }
`;

/**
 * High-performance pooled GPU-shader weapon VFX system.
 * Uses shared geometries and object pools so sustained combat allocates zero
 * WebGL programs or BufferGeometries per frame.
 */
export class WeaponEffects {
  private activeLances: ActiveLance[] = [];
  private freeLances: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  private activeRings: ActiveRing[] = [];
  private freeRings: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  private activeArcs: ActiveRing[] = [];
  private freeArcs: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  private activeDomes: ActiveDome[] = [];
  private freeDomes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  private lightnings: ActiveLightning[] = [];

  private lanceGeo: THREE.CylinderGeometry;
  private ringGeo: THREE.PlaneGeometry;
  private arcGeo: THREE.RingGeometry;
  private domeGeo: THREE.SphereGeometry;

  private scorchGeo: THREE.PlaneGeometry;
  private scorchMat: THREE.ShaderMaterial;
  private scorchMesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private scorchMetaAttr: THREE.InstancedBufferAttribute;
  private scorchGlowAttr: THREE.InstancedBufferAttribute;
  private scorchCursor = 0;
  private scorchClock = 0;
  private scorchExpireAt = new Float32Array(MAX_SCORCHES);

  private casingGeo: THREE.CylinderGeometry;
  private casingMat: THREE.ShaderMaterial;
  private casingMesh: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private casingOriginAttr: THREE.InstancedBufferAttribute;
  private casingVelAttr: THREE.InstancedBufferAttribute;
  private casingMetaAttr: THREE.InstancedBufferAttribute;
  private casingCursor = 0;
  private casingClock = 0;
  private casingExpireAt = new Float32Array(MAX_CASINGS);
  private casingInScene = false;

  private tmpMid = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpForward = new THREE.Vector3(0, 0, 1);
  private tmpQuat = new THREE.Quaternion();
  private tmpPoint = new THREE.Vector3();
  private tmpScale = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpColor = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    this.lanceGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 12, true);
    this.lanceGeo.userData.shared = true;

    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.ringGeo.userData.shared = true;

    this.arcGeo = new THREE.RingGeometry(0.62, 1.0, 28, 1, -Math.PI * 0.32, Math.PI * 0.64);
    this.arcGeo.userData.shared = true;

    this.domeGeo = new THREE.SphereGeometry(1, 24, 16);
    this.domeGeo.userData.shared = true;

    this.scorchGeo = new THREE.PlaneGeometry(2, 2);
    this.scorchGeo.rotateX(-Math.PI / 2);
    this.scorchGeo.userData.shared = true;
    this.scorchMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SCORCHES * 4), 4);
    this.scorchMetaAttr.setUsage(THREE.DynamicDrawUsage);
    this.scorchGlowAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SCORCHES * 3), 3);
    this.scorchGlowAttr.setUsage(THREE.DynamicDrawUsage);
    // Initialize all slots expired so nothing draws until scorch() is called
    for (let i = 0; i < MAX_SCORCHES; i++) {
      this.scorchMetaAttr.setXYZW(i, -100, 0.01, 0, 0);
    }
    this.scorchGeo.setAttribute('aScorchMeta', this.scorchMetaAttr);
    this.scorchGeo.setAttribute('aScorchGlow', this.scorchGlowAttr);

    this.scorchMat = new THREE.ShaderMaterial({
      vertexShader: SCORCH_VERTEX,
      fragmentShader: SCORCH_FRAGMENT,
      uniforms: { uNow: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
    });
    this.scorchMesh = new THREE.InstancedMesh(this.scorchGeo, this.scorchMat, MAX_SCORCHES);
    this.scorchMesh.frustumCulled = false;
    this.scorchMesh.renderOrder = 1;
    this.scorchMesh.visible = false;
    this.scene.add(this.scorchMesh);

    this.casingGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.56, 8);
    this.casingGeo.userData.shared = true;
    this.casingOriginAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CASINGS * 4), 4);
    this.casingOriginAttr.setUsage(THREE.DynamicDrawUsage);
    this.casingVelAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CASINGS * 4), 4);
    this.casingVelAttr.setUsage(THREE.DynamicDrawUsage);
    this.casingMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CASINGS * 3), 3);
    this.casingMetaAttr.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_CASINGS; i++) {
      this.casingMetaAttr.setXYZ(i, -100, 0.01, 0);
    }
    this.casingGeo.setAttribute('aCasingOriginScale', this.casingOriginAttr);
    this.casingGeo.setAttribute('aCasingVelSeed', this.casingVelAttr);
    this.casingGeo.setAttribute('aCasingMeta', this.casingMetaAttr);
    this.casingMat = new THREE.ShaderMaterial({
      vertexShader: CASING_VERTEX,
      fragmentShader: CASING_FRAGMENT,
      uniforms: { uNow: { value: 0 } },
      transparent: true,
      depthWrite: true,
      toneMapped: false,
    });
    this.casingMesh = new THREE.InstancedMesh(this.casingGeo, this.casingMat, MAX_CASINGS);
    this.casingMesh.frustumCulled = false;
    this.casingMesh.visible = false;
  }

  private acquireLance(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const recycled = this.freeLances.pop();
    if (recycled) {
      recycled.visible = true;
      return recycled;
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: LANCE_VERTEX,
      fragmentShader: LANCE_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color(0x63dfff) },
        uCoreColor: { value: new THREE.Color(0xffffff) },
        uOpacity: { value: 1 },
        uPhase: { value: 0 },
        uStyle: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.lanceGeo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  private acquireRing(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const recycled = this.freeRings.pop();
    if (recycled) {
      recycled.visible = true;
      return recycled;
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color(0xffaa44) },
        uOpacity: { value: 0.85 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  private acquireArc(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const recycled = this.freeArcs.pop();
    if (recycled) {
      recycled.visible = true;
      return recycled;
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          float edge = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
          float radial = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
          float glow = pow(edge, 0.65) * pow(radial, 0.75);
          vec3 col = mix(uColor * 1.4, vec3(1.0, 0.96, 0.86), glow * 0.6);
          gl_FragColor = vec4(col, clamp(glow * uOpacity * 1.4, 0.0, 1.0));
        }
      `,
      uniforms: {
        uColor: { value: new THREE.Color(0xff7a2a) },
        uOpacity: { value: 0.9 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.arcGeo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  private acquireDome(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const recycled = this.freeDomes.pop();
    if (recycled) {
      recycled.visible = true;
      return recycled;
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color(0x5ef2ff) },
        uOpacity: { value: 0.85 },
        uPhase: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.domeGeo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  shockwave(pos: THREE.Vector3, maxRadius = 10, color = 0xffaa44, duration = 0.45) {
    if (this.activeRings.length >= 44) this.recycleRing(0);
    const mesh = this.acquireRing();
    mesh.position.set(pos.x, pos.y + 0.1, pos.z);
    mesh.rotation.set(-Math.PI * 0.5, 0, 0);
    mesh.scale.set(0.35, 0.35, 1);
    mesh.material.uniforms.uColor.value.setHex(color);
    mesh.material.uniforms.uOpacity.value = 0.9;
    this.activeRings.push({
      mesh,
      age: 0,
      duration,
      minRadius: 0.35,
      maxRadius,
      initialOpacity: 0.9,
    });
  }

  /**
   * The RX-78's Minovsky beam cannon: a sustained white-hot lance wrapped in a
   * helix, with Mach rings marching down the barrel line so the shot reads as
   * a physical event rather than a drawn line. Everything here is pooled, so a
   * rapid follow-up shot recycles the oldest lance instead of allocating.
   */
  minovskyBeam(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = this.tmpDir.copy(to).sub(from);
    const distance = dir.length();
    if (distance < 0.5) return;
    dir.divideScalar(distance);
    // three lances: a fat core, a wider halo, and a helix of energy
    this.laserLance(from, to, { color: 0xfff0b8, coreColor: 0xffffff, width: 0.62, duration: 0.62, style: 'laser' });
    this.laserLance(from, to, { color: 0x64e4ff, coreColor: 0xd8fbff, width: 1.35, duration: 0.44, style: 'pulse' });
    this.laserLance(from, to, { color: 0x36b8ff, coreColor: 0x9df4ff, width: 1.9, duration: 0.5, style: 'helix' });
    // Mach diamonds racing down the line
    for (let i = 0; i < 5; i++) {
      this.tmpPoint.copy(from).lerp(to, 0.06 + i * 0.17);
      this.muzzleRing(this.tmpPoint, dir, 2.4 + i * 0.35, 0x8ef0ff, 0.36 + i * 0.12);
    }
    // blast halos at both ends
    this.muzzleRing(from, dir, 5.2, 0xfff6d0, 0.5);
    this.empDome(to, 9.5, 0x7bf0ff, 0.55);
    this.shockwave(to, 16, 0xbdf6ff, 0.5);
  }

  /** Oriented 3D Mach / muzzle shock-halo perpendicular to `dir`. */
  muzzleRing(
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    maxRadius = 2.4,
    color = 0xffbb55,
    duration = 0.22,
  ) {
    if (this.activeRings.length >= 44) this.recycleRing(0);
    const mesh = this.acquireRing();
    this.tmpDir.copy(dir);
    if (this.tmpDir.lengthSq() < 1e-6) this.tmpDir.set(0, 0, 1);
    else this.tmpDir.normalize();
    this.tmpQuat.setFromUnitVectors(this.tmpForward, this.tmpDir);
    mesh.position.copy(pos);
    mesh.quaternion.copy(this.tmpQuat);
    mesh.scale.set(0.22, 0.22, 1);
    mesh.material.uniforms.uColor.value.setHex(color);
    mesh.material.uniforms.uOpacity.value = 0.92;
    this.activeRings.push({
      mesh,
      age: 0,
      duration,
      minRadius: 0.22,
      maxRadius,
      initialOpacity: 0.92,
    });
  }

  /** Sweeping fiery plasma crescent arc-wave for Scatter / Magma weapons. */
  scatterWave(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    color = 0xff7a2a,
    maxRadius = 7.5,
    speed = 82,
    duration = 0.24,
  ) {
    if (this.activeArcs.length >= 18) this.recycleArc(0);
    const mesh = this.acquireArc();
    this.tmpDir.copy(dir);
    if (this.tmpDir.lengthSq() < 1e-6) this.tmpDir.set(0, 0, 1);
    else this.tmpDir.normalize();
    // Lay ring flat in horizontal firing plane pointing along tmpDir
    const yaw = Math.atan2(this.tmpDir.x, this.tmpDir.z);
    const pitch = Math.asin(Math.max(-0.95, Math.min(0.95, this.tmpDir.y)));
    mesh.position.copy(origin);
    mesh.rotation.set(-Math.PI * 0.5 - pitch, 0, -yaw + Math.PI * 0.5, 'YXZ');
    mesh.scale.set(0.9, 0.9, 1);
    mesh.material.uniforms.uColor.value.setHex(color);
    mesh.material.uniforms.uOpacity.value = 0.95;
    this.activeArcs.push({
      mesh,
      age: 0,
      duration,
      minRadius: 0.9,
      maxRadius,
      initialOpacity: 0.95,
      travelVel: this.tmpDir.clone().multiplyScalar(speed),
    });
  }

  /** Expanding 3D spherical Fresnel energy grid dome (EMP, Cryo Burst, Orbital Ion). */
  empDome(pos: THREE.Vector3, maxRadius = 11, color = 0x5ef2ff, duration = 0.46) {
    if (this.activeDomes.length >= 16) this.recycleDome(0);
    const mesh = this.acquireDome();
    mesh.position.copy(pos);
    mesh.scale.setScalar(0.4);
    mesh.material.uniforms.uColor.value.setHex(color);
    mesh.material.uniforms.uOpacity.value = 0.88;
    mesh.material.uniforms.uPhase.value = 0;
    this.activeDomes.push({
      mesh,
      age: 0,
      duration,
      maxRadius,
    });
  }

  /**
   * Long continuous custom-shader laser / mega-particle / coil / rail / cryo lance.
   * Single pooled draw call per lance + optional concentric Mach rings along trajectory.
   */
  laserLance(from: THREE.Vector3, to: THREE.Vector3, opts: LaserLanceOptions = {}) {
    const distSq = from.distanceToSquared(to);
    if (distSq < 0.01) return;
    const distance = Math.sqrt(distSq);
    const color = opts.color ?? 0xff38b8;
    const coreColor = opts.coreColor ?? 0xffffff;
    const width = opts.width ?? 0.24;
    const duration = opts.duration ?? 0.22;
    const styleCode = opts.style === 'helix' ? 1 : opts.style === 'pulse' ? 2 : 0;

    if (this.activeLances.length >= 42) this.recycleLance(0);
    const mesh = this.acquireLance();
    this.tmpMid.copy(from).add(to).multiplyScalar(0.5);
    this.tmpDir.copy(to).sub(from).divideScalar(distance);
    this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpDir);

    mesh.position.copy(this.tmpMid);
    mesh.quaternion.copy(this.tmpQuat);
    mesh.scale.set(width, distance, width);

    const u = mesh.material.uniforms;
    u.uColor.value.setHex(color);
    u.uCoreColor.value.setHex(coreColor);
    u.uOpacity.value = 1;
    u.uPhase.value = Math.random() * 6.28;
    u.uStyle.value = styleCode;

    this.activeLances.push({
      mesh,
      age: 0,
      duration,
      baseRadius: width,
      length: distance,
    });

    const ringCount = opts.machRings ?? 0;
    if (ringCount > 0) {
      for (let i = 0; i < ringCount; i++) {
        const frac = ringCount === 1 ? 0.02 : 0.04 + (i / ringCount) * 0.82;
        this.tmpPoint.copy(from).lerp(to, frac);
        this.muzzleRing(
          this.tmpPoint,
          this.tmpDir,
          width * (6.5 + i * 1.4),
          color,
          duration * (0.85 + i * 0.1),
        );
      }
    }
  }

  beam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color = 0x90e5ff,
    width = 0.06,
    duration = 0.18,
    lightning = false,
  ) {
    if (from.distanceToSquared(to) < 0.01) return;
    if (!lightning) {
      this.laserLance(from, to, {
        color,
        coreColor: 0xf5fdff,
        width: Math.max(0.14, width * 3.4),
        duration,
        style: width > 0.3 ? 'laser' : 'helix',
        machRings: width > 0.35 ? 2 : 0,
      });
      return;
    }

    // Jagged electric lightning arc + forks + central helical core
    this.laserLance(from, to, {
      color,
      coreColor: 0xffffff,
      width: Math.max(0.18, width * 3.2),
      duration,
      style: 'helix',
      machRings: width >= 0.09 ? 3 : 1,
    });

    const distance = from.distanceTo(to);
    const group = new THREE.Group();
    group.name = 'lightning-beam';
    const forward = to.clone().sub(from).normalize();
    const fallbackAxis = Math.abs(forward.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(forward, fallbackAxis).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    const steps = Math.min(28, Math.max(5, Math.ceil(distance / 7)));
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const point = from.clone().lerp(to, t);
      const scatter = i > 0 && i < steps ? Math.min(1.35, distance * 0.018) * Math.sin(t * Math.PI) : 0;
      point
        .addScaledVector(right, (Math.random() - 0.5) * scatter)
        .addScaledVector(up, (Math.random() - 0.5) * scatter);
      points.push(point);
    }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(points);
    const arcMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    arcMat.userData.initialOpacity = 0.95;
    group.add(new THREE.Line(arcGeo, arcMat));

    for (let i = 1; i < points.length - 2; i += 4) {
      const start = points[i];
      const end = points[Math.min(i + 2, points.length - 1)]
        .clone()
        .addScaledVector(right, (Math.random() - 0.5) * 3.4)
        .addScaledVector(up, (Math.random() - 0.5) * 2.2);
      const branch = new THREE.BufferGeometry().setFromPoints([
        start,
        start.clone().lerp(end, 0.5).addScaledVector(up, 0.8),
        end,
      ]);
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      mat.userData.initialOpacity = 0.85;
      group.add(new THREE.Line(branch, mat));
    }
    this.scene.add(group);
    this.lightnings.push({ group, age: 0, duration });
    if (this.lightnings.length > 18) this.removeLightning(0);
  }

  update(dt: number) {
    for (let i = this.activeLances.length - 1; i >= 0; i--) {
      const l = this.activeLances[i];
      l.age += dt;
      if (l.age >= l.duration) {
        this.recycleLance(i);
        continue;
      }
      const p = l.age / l.duration;
      const swell = p < 0.16 ? 0.65 + (p / 0.16) * 0.55 : 1.2 * (1 - (p - 0.16) / 0.84 * 0.68);
      const radius = Math.max(0.02, l.baseRadius * swell);
      l.mesh.scale.set(radius, l.length, radius);
      const u = l.mesh.material.uniforms;
      u.uPhase.value += dt;
      u.uOpacity.value = Math.pow(1 - p, 0.58);
    }

    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const flash = this.lightnings[i];
      flash.age += dt;
      if (flash.age >= flash.duration) {
        this.removeLightning(i);
        continue;
      }
      const fade = Math.pow(1 - flash.age / flash.duration, 0.6) * (0.84 + Math.random() * 0.16);
      flash.group.traverse((node) => {
        const material = (node as THREE.Line).material as THREE.LineBasicMaterial | undefined;
        if (material && material.userData.initialOpacity !== undefined) {
          material.opacity = material.userData.initialOpacity * fade;
        }
      });
    }

    for (let i = this.activeRings.length - 1; i >= 0; i--) {
      const r = this.activeRings[i];
      r.age += dt;
      if (r.age >= r.duration) {
        this.recycleRing(i);
        continue;
      }
      const p = r.age / r.duration;
      const ease = 1 - Math.pow(1 - p, 3);
      const rad = r.minRadius + (r.maxRadius - r.minRadius) * ease;
      r.mesh.scale.set(rad, rad, 1);
      r.mesh.material.uniforms.uOpacity.value = r.initialOpacity * (1 - p * p);
    }

    for (let i = this.activeArcs.length - 1; i >= 0; i--) {
      const a = this.activeArcs[i];
      a.age += dt;
      if (a.age >= a.duration) {
        this.recycleArc(i);
        continue;
      }
      if (a.travelVel) a.mesh.position.addScaledVector(a.travelVel, dt);
      const p = a.age / a.duration;
      const rad = a.minRadius + (a.maxRadius - a.minRadius) * (1 - Math.pow(1 - p, 2.2));
      a.mesh.scale.set(rad, rad, 1);
      a.mesh.material.uniforms.uOpacity.value = a.initialOpacity * Math.pow(1 - p, 0.85);
    }

    for (let i = this.activeDomes.length - 1; i >= 0; i--) {
      const d = this.activeDomes[i];
      d.age += dt;
      if (d.age >= d.duration) {
        this.recycleDome(i);
        continue;
      }
      const p = d.age / d.duration;
      const ease = 1 - Math.pow(1 - p, 3);
      const rad = 0.4 + d.maxRadius * ease;
      d.mesh.scale.setScalar(rad);
      d.mesh.material.uniforms.uPhase.value += dt;
      d.mesh.material.uniforms.uOpacity.value = 0.88 * Math.pow(1 - p, 1.3);
    }

    if (this.scorchMesh.visible) {
      this.scorchClock += dt;
      this.scorchMat.uniforms.uNow.value = this.scorchClock;
      let anyAlive = false;
      for (let i = 0; i < MAX_SCORCHES; i++) {
        if (this.scorchExpireAt[i] > this.scorchClock) {
          anyAlive = true;
          break;
        }
      }
      if (!anyAlive) this.scorchMesh.visible = false;
    }

    if (this.casingMesh.visible) {
      this.casingClock += dt;
      this.casingMat.uniforms.uNow.value = this.casingClock;
      let anyAlive = false;
      for (let i = 0; i < MAX_CASINGS; i++) {
        if (this.casingExpireAt[i] > this.casingClock) {
          anyAlive = true;
          break;
        }
      }
      if (!anyAlive) this.casingMesh.visible = false;
    }
  }

  /**
   * Eject a tumbling, glinting hot brass shell casing using a 1-draw-call GPU pool.
   */
  ejectCasing(origin: THREE.Vector3, ejectVel: THREE.Vector3, scale = 1.0, duration = 1.65, groundY = 0) {
    if (!this.casingInScene) {
      this.scene.add(this.casingMesh);
      this.casingInScene = true;
    }
    const idx = this.casingCursor;
    this.casingCursor = (this.casingCursor + 1) % MAX_CASINGS;

    this.casingOriginAttr.setXYZW(idx, origin.x, origin.y, origin.z, scale);
    this.casingOriginAttr.needsUpdate = true;

    this.casingVelAttr.setXYZW(idx, ejectVel.x, ejectVel.y, ejectVel.z, Math.random());
    this.casingVelAttr.needsUpdate = true;

    this.casingMetaAttr.setXYZ(idx, this.casingClock, duration, groundY);
    this.casingMetaAttr.needsUpdate = true;

    this.casingExpireAt[idx] = this.casingClock + duration;
    this.casingMesh.visible = true;
  }

  /**
   * Stamp a 1-draw-call persistent molten blast crater or plasma scorch scar onto terrain.
   */
  scorch(
    center: THREE.Vector3,
    radius = 3.2,
    glowColor = 0xff6e24,
    duration = 10.0,
    glowIntensity = 1.0,
  ) {
    const idx = this.scorchCursor;
    this.scorchCursor = (this.scorchCursor + 1) % MAX_SCORCHES;

    const yaw = Math.random() * Math.PI * 2;
    this.tmpQuat.setFromAxisAngle(this.tmpUp, yaw);
    this.tmpPoint.set(center.x, center.y + 0.055, center.z);
    this.tmpScale.set(radius, 1, radius);
    this.tmpMat4.compose(this.tmpPoint, this.tmpQuat, this.tmpScale);
    this.scorchMesh.setMatrixAt(idx, this.tmpMat4);
    this.scorchMesh.instanceMatrix.needsUpdate = true;

    const seed = Math.random();
    this.scorchMetaAttr.setXYZW(idx, this.scorchClock, duration, seed, glowIntensity);
    this.scorchMetaAttr.needsUpdate = true;

    this.tmpColor.setHex(glowColor);
    this.scorchGlowAttr.setXYZ(idx, this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
    this.scorchGlowAttr.needsUpdate = true;

    this.scorchExpireAt[idx] = this.scorchClock + duration;
    this.scorchMesh.visible = true;
  }

  private recycleLance(index: number) {
    const item = this.activeLances[index];
    item.mesh.visible = false;
    this.freeLances.push(item.mesh);
    this.activeLances.splice(index, 1);
  }

  private recycleRing(index: number) {
    const item = this.activeRings[index];
    item.mesh.visible = false;
    this.freeRings.push(item.mesh);
    this.activeRings.splice(index, 1);
  }

  private recycleArc(index: number) {
    const item = this.activeArcs[index];
    item.mesh.visible = false;
    this.freeArcs.push(item.mesh);
    this.activeArcs.splice(index, 1);
  }

  private recycleDome(index: number) {
    const item = this.activeDomes[index];
    item.mesh.visible = false;
    this.freeDomes.push(item.mesh);
    this.activeDomes.splice(index, 1);
  }

  private removeLightning(index: number) {
    const flash = this.lightnings[index];
    this.scene.remove(flash.group);
    flash.group.traverse((node) => {
      const line = node as THREE.Line;
      if (line.geometry && !line.geometry.userData?.shared) line.geometry.dispose();
      if (line.material) (line.material as THREE.Material).dispose();
    });
    this.lightnings.splice(index, 1);
  }

  /**
   * Build one mesh of every effect shader so the renderer can compile their
   * programs up front.
   *
   * Without this the first cryo beam, EMP dome or shockwave of a run pays for
   * a shader compile in the middle of a firefight — a one-frame stall at the
   * exact moment the player is shooting. The warmed meshes go straight back
   * into their pools, so nothing is wasted.
   */
  prewarm(renderer: { compile: (scene: THREE.Scene, camera: THREE.Camera) => void }, camera: THREE.Camera) {
    const meshes = [this.acquireLance(), this.acquireRing(), this.acquireArc(), this.acquireDome()];
    for (const mesh of meshes) {
      mesh.position.set(0, -4000, 0);
      mesh.visible = true;
    }
    this.scorchMesh.visible = true;
    this.casingMesh.visible = true;
    try {
      renderer.compile(this.scene, camera);
    } catch {
      /* warm-up is best effort */
    }
    this.freeLances.push(meshes[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>);
    this.freeRings.push(meshes[1] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>);
    this.freeArcs.push(meshes[2] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>);
    this.freeDomes.push(meshes[3] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>);
    for (const mesh of meshes) mesh.visible = false;
    this.scorchMesh.visible = false;
    this.casingMesh.visible = false;
  }

  /** Whether any effect is still animating (used to detect a still frame). */
  busy() {
    return (
      this.activeLances.length > 0 ||
      this.activeRings.length > 0 ||
      this.activeArcs.length > 0 ||
      this.activeDomes.length > 0 ||
      this.lightnings.length > 0 ||
      this.scorchClock > 0 ||
      this.casingClock > 0
    );
  }

  dispose() {
    while (this.lightnings.length) this.removeLightning(0);
    for (const l of [...this.activeLances.map((a) => a.mesh), ...this.freeLances]) {
      this.scene.remove(l);
      l.material.dispose();
    }
    for (const r of [...this.activeRings.map((a) => a.mesh), ...this.freeRings]) {
      this.scene.remove(r);
      r.material.dispose();
    }
    for (const a of [...this.activeArcs.map((x) => x.mesh), ...this.freeArcs]) {
      this.scene.remove(a);
      a.material.dispose();
    }
    for (const d of [...this.activeDomes.map((x) => x.mesh), ...this.freeDomes]) {
      this.scene.remove(d);
      d.material.dispose();
    }
    this.activeLances.length = 0;
    this.freeLances.length = 0;
    this.activeRings.length = 0;
    this.freeRings.length = 0;
    this.activeArcs.length = 0;
    this.freeArcs.length = 0;
    this.activeDomes.length = 0;
    this.freeDomes.length = 0;
    this.lanceGeo.dispose();
    this.ringGeo.dispose();
    this.arcGeo.dispose();
    this.domeGeo.dispose();
    this.scene.remove(this.scorchMesh);
    this.scorchGeo.dispose();
    this.scorchMat.dispose();
    if (this.casingInScene) {
      this.scene.remove(this.casingMesh);
      this.casingInScene = false;
    }
    this.casingGeo.dispose();
    this.casingMat.dispose();
  }
}
