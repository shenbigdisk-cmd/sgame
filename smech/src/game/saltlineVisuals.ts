import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. Procedural Noise Texture (256x256 tileable noise for FBM & grain)
// ---------------------------------------------------------------------------
let cachedNoiseTex: THREE.DataTexture | null = null;

export function getNoiseTexture(): THREE.DataTexture {
  if (cachedNoiseTex) return cachedNoiseTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 2654435769;
  const rand = () => {
    seed ^= seed << 13;
    seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    seed >>>= 0;
    return (seed >>> 0) / 4294967296;
  };

  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.floor(rand() * 256);
    data[i * 4 + 1] = Math.floor(rand() * 256);
    data[i * 4 + 2] = Math.floor(rand() * 256);
    data[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedNoiseTex = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// 2. Volumetric Storm Cloud Skybox (Adapted from Saltline SALTLINE_SKY)
// ---------------------------------------------------------------------------
const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_NOISE_GLSL = `
uniform sampler2D tNoise;
float n2(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture2D(tNoise, (i + f + 0.5) / 256.0).r;
}
float fbm5(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++){
    s += a * n2(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3;
    a *= 0.5;
  }
  return s / 0.96875;
}
float fbm3(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++){
    s += a * n2(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3;
    a *= 0.5;
  }
  return s / 0.875;
}
`;

const SKY_FRAG = `
precision highp float;
varying vec3 vDir;
uniform float uTime, uEnv, uFlash;
uniform vec3 uFlashDir;
uniform vec3 uSunDir, uZen, uHor, uHorAway, uSunCol;

${SKY_NOISE_GLSL}

float skyToSun(vec3 d){
  return clamp(dot(normalize(d.xz + vec2(1e-5)), normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0, 1.0);
}

vec3 horizonColor(vec3 d){
  float ts = skyToSun(d);
  vec3 c = mix(uHorAway, uHorAway * 1.25 + vec3(0.05, 0.03, 0.02), smoothstep(0.2, 0.75, ts));
  c = mix(c, uHor * vec3(1.9, 1.55, 1.2), pow(ts, 6.0));
  c = mix(c, vec3(1.0, 0.60, 0.24) * 3.4, pow(ts, 34.0));
  return c;
}

void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  float mu = dot(d, uSunDir);
  float s = max(mu, 0.0);
  float ts = skyToSun(d);

  // ---- clear sky behind / below the deck ----
  vec3 hc = horizonColor(d);
  vec3 midC = mix(uZen * 0.85, vec3(0.72, 0.50, 0.34), pow(ts, 3.0));
  vec3 clearC = mix(hc, midC, smoothstep(0.0, 0.17, h));
  clearC = mix(clearC, uZen, smoothstep(0.10, 0.55, h));
  
  // Mie aureole around the sun
  clearC += uSunCol * vec3(1.0, 0.86, 0.68) * (pow(s, 6.0) * 0.08 + pow(s, 32.0) * 0.25 + pow(s, 256.0) * 0.9);

  // ---- cloud deck ----
  vec2 cuv = d.xz / (h + 0.10) * vec2(0.62, 0.95);
  vec2 wind = vec2(-0.012, 0.004) * uTime;
  vec2 q = cuv + wind;
  float warp = fbm3(q * 0.45 + 7.1);
  vec2 qq = q + (warp - 0.5) * 1.3;
  float dens = fbm5(qq);
  
  // rippled underside (ridged detail)
  float ridg = 1.0 - abs(2.0 * fbm3(qq * 3.1 + 5.0) - 1.0);
  dens = dens * 0.86 + (ridg - 0.6) * 0.16 * smoothstep(0.03, 0.25, h);
  float big = n2(q * 0.19 + 3.7);
  float body = dens * 0.74 + big * 0.36;
  float cov = smoothstep(0.31, 0.50, body);
  
  // burning gap toward the sun
  float edge = mix(0.030, 0.285, pow(ts, 1.7));
  float rag = (n2(q * 0.9 + 11.0) - 0.5) * 0.16 + (dens - 0.5) * 0.10;
  float deck = smoothstep(edge - 0.035, edge + 0.11, h + rag * (0.35 + ts));
  cov *= deck;
  
  // sun gap smoothly blended into cloud density
  float hole = smoothstep(0.88, 0.995, mu + (dens - 0.5) * 0.15);
  cov *= 1.0 - 0.75 * hole;
  
  // thin drifting scud
  float scud = smoothstep(0.55, 0.85, fbm3(q * vec2(0.55, 1.9) + 31.0)) * (1.0 - deck) * smoothstep(0.02, 0.10, h) * 0.55 * (1.0 - 0.8 * hole);

  // self shadowing of the cloud relief
  vec2 sd = normalize(uSunDir.xz);
  float densS = fbm5(qq + sd * 0.22);
  float relief = clamp((dens - densS) * 4.5 + 0.5, 0.0, 1.0);
  float thick = smoothstep(0.40, 0.72, body);
  vec3 cool = mix(vec3(0.155, 0.195, 0.255), vec3(0.030, 0.042, 0.064), thick);
  cool *= 0.55 + 0.9 * relief * relief;
  cool += vec3(0.07, 0.10, 0.15) * pow(1.0 - thick, 3.0);
  
  // warm light raking the cloud underside
  float nearSun = pow(ts, 5.0) * exp(-max(h - edge, 0.0) * 4.5) * 0.9 + pow(s, 7.0) * 0.9;
  vec3 warm = (uHor * vec3(1.30, 0.66, 0.40)) * nearSun * (0.05 + 2.2 * relief * relief * relief) * 1.15;
  
  // burning rim
  float rim = cov * (1.0 - cov) * 4.0;
  warm += uSunCol * rim * pow(ts, 4.0) * (0.5 + 1.6 * pow(s, 6.0)) * (1.0 - 0.85 * hole);
  vec3 cloudC = cool + warm;
  
  // sheet lightning diffused smoothly through clouds without circular artifacts
  float fl = uFlash * (0.35 + 0.65 * max(dot(d, uFlashDir), 0.0));
  cloudC += vec3(0.55, 0.72, 0.95) * fl * (0.3 + 1.2 * dens);
  
  // aerial perspective
  cloudC = mix(cloudC, hc * 0.55 + cloudC * 0.45, exp(-h * 11.0));

  vec3 col = mix(clearC, cloudC, cov * 0.985);
  vec3 scudC = mix(vec3(0.10, 0.11, 0.14), uHor * 1.5, pow(ts, 3.0)) + uSunCol * pow(s, 24.0) * 2.0;
  col = mix(col, scudC, scud);

  // sun disk
  float veil = (1.0 - cov * 0.92) * (1.0 - scud * 0.7);
  float disk = smoothstep(0.99992, 0.99997, mu);
  col += vec3(1.0, 0.85, 0.65) * disk * 18.0 * veil * (1.0 - uEnv);

  // below the horizon
  if (d.y < 0.0) {
    float t = clamp(-d.y * 5.0, 0.0, 1.0);
    vec3 low = mix(uHorAway * 0.42, vec3(0.060, 0.064, 0.070), uEnv);
    low += uHor * 0.55 * pow(ts, 6.0) * exp(d.y * 7.0);
    col = mix(hc + uSunCol * pow(s, 48.0) * 1.5, low, smoothstep(0.0, 1.0, t));
  }
  
  col = mix(col, min(col, vec3(6.0)), uEnv);
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

export interface SaltlineSkyController {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (dt: number) => void;
  setTheme: (sunDir: THREE.Vector3, sunColor: THREE.Color, skyTop: THREE.Color, skyHorizon: THREE.Color) => void;
  getFlashIntensity: () => number;
  getFlashDirection: () => THREE.Vector3;
}

export function createSaltlineSky(
  sunDir: THREE.Vector3,
  sunColor: THREE.Color,
  skyTop: THREE.Color,
  skyHorizon: THREE.Color
): SaltlineSkyController {
  const noise = getNoiseTexture();
  const uniforms = {
    tNoise: { value: noise },
    uTime: { value: 0 },
    uEnv: { value: 0 },
    uFlash: { value: 0 },
    uFlashDir: { value: new THREE.Vector3(-0.5, 0.5, -0.7).normalize() },
    uSunDir: { value: sunDir.clone().normalize() },
    uZen: { value: skyTop.clone() },
    uHor: { value: skyHorizon.clone() },
    uHorAway: { value: new THREE.Color(skyHorizon.r * 0.6, skyHorizon.g * 0.65, skyHorizon.b * 0.8) },
    uSunCol: { value: sunColor.clone() },
  };

  const mat = new THREE.ShaderMaterial({
    name: 'saltline-sky',
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  });

  const geo = new THREE.BoxGeometry(2, 2, 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'saltline-sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  let time = 0;
  let flashTimer = 0;
  let nextFlash = 4 + Math.random() * 8;

  const update = (dt: number) => {
    time += dt;
    uniforms.uTime.value = time;

    flashTimer += dt;
    if (flashTimer > nextFlash) {
      flashTimer = 0;
      nextFlash = 3 + Math.random() * 10;
      uniforms.uFlash.value = 1.0;
      uniforms.uFlashDir.value.set(
        (Math.random() - 0.5) * 2,
        0.3 + Math.random() * 0.7,
        (Math.random() - 0.5) * 2
      ).normalize();
    } else if (uniforms.uFlash.value > 0.01) {
      uniforms.uFlash.value *= Math.max(0, 1 - dt * 9.0);
    } else {
      uniforms.uFlash.value = 0;
    }
  };

  const setTheme = (sDir: THREE.Vector3, sColor: THREE.Color, top: THREE.Color, hor: THREE.Color) => {
    uniforms.uSunDir.value.copy(sDir).normalize();
    uniforms.uSunCol.value.copy(sColor);
    uniforms.uZen.value.copy(top);
    uniforms.uHor.value.copy(hor);
    uniforms.uHorAway.value.set(hor.r * 0.6, hor.g * 0.65, hor.b * 0.8);
  };

  const getFlashIntensity = () => uniforms.uFlash.value;
  const getFlashDirection = () => uniforms.uFlashDir.value;

  return { mesh, material: mat, update, setTheme, getFlashIntensity, getFlashDirection };
}

// ---------------------------------------------------------------------------
// 3. PCSS Soft Shadows & Dynamic Shadow Frustum (Adapted from Saltline Gy & qy)
// ---------------------------------------------------------------------------
let pcssInstalled = false;

export function fitDirectionalLightShadow(
  light: THREE.DirectionalLight,
  sunDir: THREE.Vector3,
  center: THREE.Vector3,
  radius = 90,
  lightDistance = 160
): { width: number; height: number; depth: number } {
  const normSun = sunDir.clone().normalize();
  const targetPos = new THREE.Vector3(center.x, 0, center.z);
  light.target.position.copy(targetPos);
  light.position.copy(targetPos).addScaledVector(normSun, lightDistance);
  light.updateMatrixWorld(true);
  light.target.updateMatrixWorld(true);

  // Compute world-to-light view matrix
  const lightView = new THREE.Matrix4().lookAt(
    light.position,
    targetPos,
    new THREE.Vector3(0, 1, 0)
  );
  lightView.setPosition(light.position);
  lightView.invert();

  // Active receiver volume around player
  const rMin = new THREE.Vector3(center.x - radius, -2, center.z - radius);
  const rMax = new THREE.Vector3(center.x + radius, 28, center.z + radius);
  // Caster margin extending back along sun
  const cMin = new THREE.Vector3(center.x - radius - 16, -2, center.z - radius - 16);
  const cMax = new THREE.Vector3(center.x + radius + 16, 50, center.z + radius + 16);

  const pt = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  const projectBox = (bMin: THREE.Vector3, bMax: THREE.Vector3, zOnly: boolean) => {
    for (let i = 0; i < 8; i++) {
      pt.set(
        i & 1 ? bMax.x : bMin.x,
        i & 2 ? bMax.y : bMin.y,
        i & 4 ? bMax.z : bMin.z
      ).applyMatrix4(lightView);

      if (!zOnly) {
        minX = Math.min(minX, pt.x);
        maxX = Math.max(maxX, pt.x);
        minY = Math.min(minY, pt.y);
        maxY = Math.max(maxY, pt.y);
      }
      minZ = Math.min(minZ, -pt.z);
      maxZ = Math.max(maxZ, -pt.z);
    }
  };

  projectBox(rMin, rMax, false);
  projectBox(cMin, cMax, true);

  const cam = light.shadow.camera;
  const pad = 2.0;
  cam.left = minX - pad;
  cam.right = maxX + pad;
  cam.bottom = minY - pad;
  cam.top = maxY + pad;
  cam.near = Math.max(1, minZ - 4);
  cam.far = maxZ + 12;
  cam.updateProjectionMatrix();

  return {
    width: cam.right - cam.left,
    height: cam.top - cam.bottom,
    depth: cam.far - cam.near,
  };
}

export function enablePCSSShadows(
  _frustumWidth = 280,
  _frustumHeight = 280,
  _frustumDepth = 490,
  _taps = 16,
  _searchTaps = 8
) {
  if (pcssInstalled) return;

  const originalChunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const pcfBlockStart = originalChunk.indexOf('#if defined( SHADOWMAP_TYPE_PCF )');
  const getShadowStart = pcfBlockStart >= 0 ? originalChunk.indexOf('float getShadow( sampler2DShadow', pcfBlockStart) : -1;
  const getShadowEnd = getShadowStart >= 0 ? originalChunk.indexOf('\n\t#elif', getShadowStart) : -1;

  if (getShadowStart >= 0 && getShadowEnd > getShadowStart) {
    const pcssCode = `float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		#ifdef USE_REVERSED_DEPTH_BUFFER
			shadowCoord.z -= shadowBias;
		#else
			shadowCoord.z += shadowBias;
		#endif
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 radius = shadowRadius * texelSize * 1.6;
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			float accum = 0.0;
			for ( int i = 0; i < 16; i ++ ) {
				accum += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, phi ) * radius, shadowCoord.z ) );
			}
			shadow = accum / 16.0;
			// Smooth edge falloff prevents any visible shadow camera boundary ripples
			float edgeFade = clamp(min(min(shadowCoord.x, 1.0 - shadowCoord.x), min(shadowCoord.y, 1.0 - shadowCoord.y)) * 16.0, 0.0, 1.0);
			shadow = mix(1.0, shadow, edgeFade);
		}
		return mix( 1.0, shadow, shadowIntensity );
	}`;

    THREE.ShaderChunk.shadowmap_pars_fragment =
      originalChunk.slice(0, getShadowStart) + pcssCode + originalChunk.slice(getShadowEnd);
    pcssInstalled = true;
  }
}

// ---------------------------------------------------------------------------
// 4. AgX Filmic Tone Mapping + FXAA + Color Grade Pass
// ---------------------------------------------------------------------------
export const AGX_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uDamage: { value: 0 },
    uLowHealth: { value: 0 },
    uVignette: { value: 0.38 },
    uSaturation: { value: 1.05 },
    uSharpen: { value: 0.28 },
    uFxaa: { value: 1.0 },
    uFlash: { value: 0 },
    uExposure: { value: 0.94 },
    uBoost: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime, uDamage, uLowHealth, uVignette, uSaturation, uSharpen, uFxaa, uFlash, uExposure, uBoost;
    varying vec2 vUv;

    const mat3 SL_REC2020_TO_SRGB = mat3(
      vec3(1.6605, -0.1246, -0.0182),
      vec3(-0.5876, 1.1329, -0.1006),
      vec3(-0.0728, -0.0083, 1.1187)
    );
    const mat3 SL_SRGB_TO_REC2020 = mat3(
      vec3(0.6274, 0.0691, 0.0164),
      vec3(0.3293, 0.9195, 0.0880),
      vec3(0.0433, 0.0113, 0.8956)
    );

    vec3 slAgxContrast(vec3 x) {
      vec3 x2 = x * x;
      vec3 x4 = x2 * x2;
      return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
    }

    vec3 slAgx(vec3 color) {
      const mat3 inset = mat3(
        vec3(0.8566, 0.1373, 0.1119),
        vec3(0.0951, 0.7612, 0.0768),
        vec3(0.0483, 0.1014, 0.8113)
      );
      const mat3 outset = mat3(
        vec3(1.1271, -0.1413, -0.1413),
        vec3(-0.1106, 1.1578, -0.1106),
        vec3(-0.0165, -0.0165, 1.2519)
      );
      const float minEv = -12.47393, maxEv = 4.026069;
      color = inset * (SL_SRGB_TO_REC2020 * color);
      color = clamp((log2(max(color, 1e-10)) - minEv) / (maxEv - minEv), 0.0, 1.0);
      color = slAgxContrast(color);

      // Punchy look
      float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = pow(max(color, vec3(0.0)), vec3(1.08));
      color = l + (color - l) * 1.15;
      color = outset * color;
      color = pow(max(color, vec3(0.0)), vec3(2.2));
      return clamp(SL_REC2020_TO_SRGB * color, 0.0, 1.0);
    }

    vec3 toSRGB(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
    }

    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 col = center.rgb * uExposure;

      // FXAA anti-aliasing
      if (uFxaa > 0.5) {
        vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * texel).rgb;
        vec3 rgbNE = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * texel).rgb;
        vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * texel).rgb;
        vec3 rgbSE = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * texel).rgb;
        float lM = luma(col);
        float lNW = luma(rgbNW), lNE = luma(rgbNE), lSW = luma(rgbSW), lSE = luma(rgbSE);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        float range = lMax - lMin;
        if (range > max(0.0312, lMax * 0.125)) {
          vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
          float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
          float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
          dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * texel;
          vec3 rgbA = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0/3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0/3.0 - 0.5)).rgb);
          vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir * 0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
          float lB = luma(rgbB);
          col = (lB < lMin || lB > lMax) ? rgbA : rgbB;
        }
      }

      // Unsharp mask
      if (uSharpen > 0.01) {
        vec3 blur = (
          texture2D(tDiffuse, vUv + vec2(-1.0, 0.0) * texel).rgb +
          texture2D(tDiffuse, vUv + vec2(1.0, 0.0) * texel).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0, -1.0) * texel).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0, 1.0) * texel).rgb
        ) * 0.25;
        col += (col - blur) * uSharpen;
      }

      // Peripheral high-G chromatic micro-refraction during vernier flight / Siege Ram / Overdrive
      if (uBoost > 0.015) {
        vec2 cOff = vUv - 0.5;
        float edgeR = dot(cOff, cOff);
        if (edgeR > 0.14) {
          vec2 caShift = cOff * (edgeR - 0.14) * uBoost * 0.014;
          col.r = mix(col.r, texture2D(tDiffuse, vUv + caShift).r * uExposure, 0.72);
          col.b = mix(col.b, texture2D(tDiffuse, vUv - caShift).b * uExposure, 0.72);
        }
      }

      // Subtle horizontal anamorphic cinema flare across ultra-bright HDR emitters
      {
        vec3 a1 = texture2D(tDiffuse, vUv + vec2(-7.0, 0.0) * texel).rgb;
        vec3 a2 = texture2D(tDiffuse, vUv + vec2( 7.0, 0.0) * texel).rgb;
        vec3 a3 = texture2D(tDiffuse, vUv + vec2(-16.0, 0.0) * texel).rgb;
        vec3 a4 = texture2D(tDiffuse, vUv + vec2( 16.0, 0.0) * texel).rgb;
        float b1 = max(0.0, luma(a1) * uExposure - 1.15) + max(0.0, luma(a2) * uExposure - 1.15);
        float b2 = max(0.0, luma(a3) * uExposure - 1.25) + max(0.0, luma(a4) * uExposure - 1.25);
        col += vec3(0.46, 0.76, 1.0) * (b1 * 0.055 + b2 * 0.032);
      }

      // AgX Filmic Tone Mapping
      col = slAgx(max(col, vec3(0.0)));

      // Cinematic split tone
      float l = luma(col);
      vec3 shadowTint = vec3(0.85, 1.00, 1.10);
      vec3 highTint = vec3(1.06, 1.00, 0.92);
      col *= mix(shadowTint, highTint, smoothstep(0.05, 0.65, l));

      // S-curve contrast & lifted blacks
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.20);
      col = col * 0.985 + vec3(0.006, 0.008, 0.012);

      // Saturation
      float sat = uSaturation * (1.0 - 0.5 * uLowHealth) * (1.0 - 0.35 * uDamage);
      l = luma(col);
      col = mix(vec3(l), col, sat);

      // Atmospheric lightning storm flash (from Saltline SALTLINE_POST)
      if (uFlash > 0.005) {
        vec3 flashTint = vec3(0.55, 0.72, 1.0) * (0.35 + l * 0.65);
        col = mix(col, col + flashTint * 0.55, clamp(uFlash, 0.0, 1.0));
      }

      // Vignette
      vec2 uvNorm = (vUv - 0.5) * 2.0;
      float r2 = dot(uvNorm, uvNorm);
      float vig = uVignette + uLowHealth * 0.45;
      float vr = smoothstep(0.2, 1.3, r2);
      col *= 1.0 - vig * vr * vr;

      // Damage pulse on screen borders
      if (uDamage > 0.01 || uLowHealth > 0.01) {
        float edge = smoothstep(0.3, 1.1, r2);
        vec3 redFlash = vec3(0.65, 0.04, 0.02) * (0.4 + l);
        float pulse = clamp(uDamage * edge * 0.8 + uLowHealth * edge * 0.3 * (0.8 + 0.2 * sin(uTime * 6.0)), 0.0, 1.0);
        col = mix(col, redFlash, pulse);
      }

      // Subtle organic film dithering to prevent color banding
      float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      col += dither * 1.5;

      // Output sRGB display transform (matching Saltline toSRGB)
      col = toSRGB(clamp(col, 0.0, 1.0));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// ---------------------------------------------------------------------------
// 5. Procedural Wet Asphalt & PBR Ground Enhancer
// ---------------------------------------------------------------------------
export function enhanceGroundMaterial(material: THREE.Material, wetness = 0.65): void {
  const noise = getNoiseTexture();

  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWetness = { value: wetness };

    shader.vertexShader = `
      varying vec3 vWorldPos;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
    );

    shader.fragmentShader = `
      varying vec3 vWorldPos;
      uniform sampler2D tNoise;
      uniform float uTime;
      uniform float uWetness;

      float gNoise(vec2 p) {
        return texture2D(tNoise, p / 256.0).r;
      }
      float gFbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 3; i++) {
          s += a * gNoise(p);
          p = mat2(1.6, 1.2, -1.2, 1.6) * p;
          a *= 0.5;
        }
        return s / 0.875;
      }

      ${shader.fragmentShader}
    `.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 gxz = vWorldPos.xz;
      
      // 6m expansion slabs & tar seams
      vec2 sj = gxz / 6.0;
      vec2 sf = (0.5 - abs(fract(sj) - 0.5)) * 6.0;
      float jd = min(sf.x, sf.y);
      float tar = 1.0 - smoothstep(0.02, 0.07, jd);

      // Puddle mask from low-frequency noise
      float puddleNoise = gFbm(gxz * 0.12 + 5.0);
      float puddle = smoothstep(0.48, 0.68, puddleNoise) * uWetness;

      // Aggregate grain
      float grain = gNoise(gxz * 3.5);

      // Asphalt darkening and tar seams
      diffuseColor.rgb *= mix(1.0, 0.65, uWetness * 0.5); // wet ground is darker
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.025, 0.03), tar * 0.85); // dark tar sealant

      // Painted industrial demarcation markings with sub-centimetre procedural chipping (Saltline chipN)
      vec2 mGrid = fract(gxz / 12.0) * 12.0;
      float lineX = smoothstep(0.07, 0.0, abs(mGrid.x - 6.0));
      float lineZ = smoothstep(0.07, 0.0, abs(mGrid.y - 6.0));
      float mark = max(lineX, lineZ);
      if (mark > 0.01) {
        float chipN = gNoise(gxz * 19.0) * 0.55 + gNoise(gxz * 64.0) * 0.35 + gNoise(gxz * 170.0) * 0.10;
        float paintKeep = smoothstep(0.42, 0.64, chipN) * (1.0 - tar * 0.9);
        vec3 markColor = vec3(0.88, 0.74, 0.32); // weathered signal amber
        diffuseColor.rgb = mix(diffuseColor.rgb, markColor, mark * paintKeep * 0.75);
      }

      // Oil slicks with diesel rainbow iridescence (Saltline fuel/oil layer)
      float oilN = gFbm(gxz * 0.18 + vec2(17.3, 31.7));
      float oil = smoothstep(0.66, 0.82, oilN) * (1.0 - puddle * 0.6);
      if (oil > 0.02) {
        vec3 irid = vec3(
          0.5 + 0.5 * sin(oilN * 32.0),
          0.5 + 0.5 * sin(oilN * 32.0 + 2.1),
          0.5 + 0.5 * sin(oilN * 32.0 + 4.2)
        );
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.42, diffuseColor.rgb * 0.28 + irid * 0.16, oil * 0.75);
      }
      `
    ).replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      // Roughness modulation: dry aggregate ~0.85 -> soaked ~0.35 -> puddle ~0.045
      float baseR = mix(roughnessFactor, 0.35, uWetness * 0.7);
      roughnessFactor = mix(baseR + (grain - 0.5) * 0.12, 0.045, max(puddle, oil * 0.9));
      roughnessFactor = clamp(roughnessFactor, 0.035, 1.0);
      `
    ).replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      // Rain ripples on puddles
      if (puddle > 0.05) {
        vec2 ripUV = gxz * 2.2 + vec2(sin(uTime * 2.5 + gxz.y * 3.0), cos(uTime * 2.8 + gxz.x * 3.0)) * 0.15;
        float rip = sin(ripUV.x * 12.0) * cos(ripUV.y * 12.0) * 0.06 * puddle;
        normal = normalize(normal + vec3(rip, 0.0, rip));
      }
      `
    );
  };
}

// ---------------------------------------------------------------------------
// 5b. Procedural Flowing Water & Ripple Wave Shading (Saltline Water Shader)
// ---------------------------------------------------------------------------
export function enhanceWaterMaterial(material: THREE.Material): void {
  const noise = getNoiseTexture();
  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uTime = { value: 0 };

    shader.vertexShader = `
      varying vec3 vWaterWorldPos;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
    );

    shader.fragmentShader = `
      varying vec3 vWaterWorldPos;
      uniform sampler2D tNoise;
      uniform float uTime;
      ${shader.fragmentShader}
    `.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 wuv = vWaterWorldPos.xz * 0.045;
      vec2 flow1 = wuv + vec2(uTime * 0.024, uTime * 0.012);
      vec2 flow2 = wuv * 1.65 - vec2(uTime * 0.017, -uTime * 0.021);
      float n1 = texture2D(tNoise, flow1).r;
      float n2 = texture2D(tNoise, flow2).g;
      float ripple = (n1 + n2) * 0.5;

      // River flow ripple highlights and glints
      diffuseColor.rgb += vec3(0.08, 0.18, 0.22) * (ripple - 0.5) * 1.35;
      float foam = smoothstep(0.74, 0.90, ripple);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.95, 0.92), foam * 0.42);
      `
    ).replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(0.045, 0.42, foam);
      `
    ).replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      {
        float wx = sin(vWaterWorldPos.x * 1.8 + uTime * 2.4) * 0.08 + (n1 - 0.5) * 0.14;
        float wz = cos(vWaterWorldPos.z * 1.6 - uTime * 2.1) * 0.08 + (n2 - 0.5) * 0.14;
        normal = normalize(normal + vec3(wx, 0.0, wz));
      }
      `
    ).replace(
      '#include <dithering_fragment>',
      `
      {
        vec3 wView = normalize(vViewPosition);
        float wFresnel = pow(1.0 - clamp(abs(dot(normal, wView)), 0.0, 1.0), 4.2);
        float sunGlint = pow(clamp(ripple * 1.18, 0.0, 1.0), 12.0) * 0.45;
        gl_FragColor.rgb += vec3(0.32, 0.52, 0.66) * wFresnel * 0.52 + vec3(1.0, 0.92, 0.76) * sunGlint;
      }
      #include <dithering_fragment>
      `
    );
  };
}

// ---------------------------------------------------------------------------
// 6. Procedural Paint Damage & Weathering for Obstacles (Saltline paintDmg model)
// ---------------------------------------------------------------------------
export function enhanceObstacleMaterial(
  material: THREE.Material,
  options: { wearAmount?: number; rustAmount?: number } = {}
): void {
  const noise = getNoiseTexture();
  const wearAmount = options.wearAmount ?? 0.55;
  const rustAmount = options.rustAmount ?? 0.65;

  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uWear = { value: wearAmount };
    shader.uniforms.uRust = { value: rustAmount };

    shader.vertexShader = `
      varying vec3 vObstacleWorldPos;
      varying vec3 vObstacleWorldNormal;
      varying vec2 vObsFaceUv;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vObstacleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vObstacleWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
      vObsFaceUv = uv;
      `
    );

    shader.fragmentShader = `
      varying vec3 vObstacleWorldPos;
      varying vec3 vObstacleWorldNormal;
      varying vec2 vObsFaceUv;
      uniform sampler2D tNoise;
      uniform float uWear;
      uniform float uRust;

      float oNoise(vec2 p) {
        return texture2D(tNoise, p / 256.0).r;
      }
      float oFbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 3; i++) {
          s += a * oNoise(p);
          p = mat2(1.6, 1.2, -1.2, 1.6) * p;
          a *= 0.5;
        }
        return s / 0.875;
      }

      ${shader.fragmentShader}
    `.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      // Zero-triangle GPU edge-fillet normal bend along UV borders of architectural/box meshes!
      {
        vec2 fuv = clamp(vObsFaceUv, 0.0, 1.0);
        float bw = 0.14;
        float bx = smoothstep(bw, 0.0, fuv.x) - smoothstep(1.0 - bw, 1.0, fuv.x);
        float by = smoothstep(bw, 0.0, fuv.y) - smoothstep(1.0 - bw, 1.0, fuv.y);
        if (abs(bx) + abs(by) > 0.001) {
          vec3 dPdx = dFdx(vViewPosition);
          vec3 dPdy = dFdy(vViewPosition);
          vec2 dUdx = dFdx(vObsFaceUv);
          vec2 dUdy = dFdy(vObsFaceUv);
          vec3 tU = dPdx * dUdy.y - dPdy * dUdx.y;
          vec3 tV = dPdy * dUdx.x - dPdx * dUdy.x;
          float lU = length(tU);
          float lV = length(tV);
          if (lU > 1e-6 && lV > 1e-6) {
            normal = normalize(normal + (tU / lU) * (bx * 0.68) + (tV / lV) * (by * 0.68));
          }
        }
      }
      `
    ).replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 wp = vObstacleWorldPos;
      vec3 wn = normalize(vObstacleWorldNormal);
      vec2 puv = abs(wn.y) > 0.5 ? wp.xz : (abs(wn.x) > 0.5 ? wp.zy : wp.xy);

      // Procedural paint chipping (Saltline chipsF & paintDmg)
      float wearPattern = oFbm(puv * 0.22 + vec2(14.3, 8.7));
      float fineFlakes = oNoise(puv * 4.2) * 0.6 + oNoise(puv * 14.0) * 0.4;
      float chip = smoothstep(0.72 - uWear * 0.16, 0.77, wearPattern * 0.6 + fineFlakes * 0.4);

      // Dark substrate metal exposed under chipped paint
      vec3 bareMetal = vec3(0.08, 0.085, 0.095);
      diffuseColor.rgb = mix(diffuseColor.rgb, bareMetal, chip * 0.94);

      // Rust halo around chipped areas
      float rustZone = smoothstep(0.56 - uRust * 0.14, 0.68, wearPattern * 0.6 + fineFlakes * 0.4) * (1.0 - chip);
      vec3 rustColor = vec3(0.42, 0.18, 0.07);
      diffuseColor.rgb = mix(diffuseColor.rgb, rustColor, rustZone * 0.72);

      // Vertical rust water streaks running down vertical faces (-Y is gravity)
      if (abs(wn.y) < 0.45) {
        float streakNoise = oNoise(vec2(wp.x + wp.z, wp.y * 0.08)) * oNoise(vec2((wp.x + wp.z) * 3.5, wp.y * 0.03));
        float washout = smoothstep(0.52, 0.76, streakNoise) * rustZone;
        diffuseColor.rgb = mix(diffuseColor.rgb, rustColor * 0.75, washout * 0.6);
      }
      `
    ).replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      // Roughness modulation: bare substrate and rust are coarse and matte
      roughnessFactor = mix(roughnessFactor, 0.92, max(chip * 0.85, rustZone * 0.75));
      `
    );
  };
}

// ---------------------------------------------------------------------------
// 7. Brushed Metal & Scratched Armor Normal Map
// ---------------------------------------------------------------------------
let cachedMetalNormal: THREE.DataTexture | null = null;

export function getBrushedMetalNormalTexture(): THREE.DataTexture {
  if (cachedMetalNormal) return cachedMetalNormal;
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // brushed streaks in X + high-frequency micro scratches
      const streak = Math.sin(y * 1.2) * 0.18 + (Math.random() - 0.5) * 0.28;
      const nx = streak;
      const ny = (Math.random() - 0.5) * 0.12;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      data[idx] = Math.floor(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.floor(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedMetalNormal = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// 7. Image-Based Lighting: HDR Environment Map from Saltline Sky
// ---------------------------------------------------------------------------
export function generateEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  skyController: SaltlineSkyController
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const skyMatClone = skyController.material.clone();
  skyMatClone.uniforms.tNoise.value = skyController.material.uniforms.tNoise.value;
  skyMatClone.uniforms.uEnv.value = 1.0; // omit sun disk so directional light handles direct sun

  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(skyController.mesh.geometry, skyMatClone);
  envSky.frustumCulled = false;
  envScene.add(envSky);

  const envRenderTarget = pmrem.fromScene(envScene, 0.04, 0.1, 100);
  skyMatClone.dispose();
  pmrem.dispose();

  return envRenderTarget;
}

// ---------------------------------------------------------------------------
// 8. Zero-Cost GPU Curvature & Fillet Shaders + Smooth Organic Geometry
// ---------------------------------------------------------------------------
export function enhanceBoxFilletMaterial(
  material: THREE.MeshStandardMaterial,
  bevelWidth = 0.13,
): THREE.MeshStandardMaterial {
  material.customProgramCacheKey = () => `sgame_box_fillet_${bevelWidth.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFilletWidth = { value: bevelWidth };
    shader.vertexShader = `
      varying vec2 vFilletUv;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vFilletUv = uv;
      `,
    );
    shader.fragmentShader = `
      varying vec2 vFilletUv;
      uniform float uFilletWidth;
      ${shader.fragmentShader}
    `.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      {
        vec2 fuv = clamp(vFilletUv, 0.0, 1.0);
        float bx = smoothstep(uFilletWidth, 0.0, fuv.x) - smoothstep(1.0 - uFilletWidth, 1.0, fuv.x);
        float by = smoothstep(uFilletWidth, 0.0, fuv.y) - smoothstep(1.0 - uFilletWidth, 1.0, fuv.y);
        if (abs(bx) + abs(by) > 0.001) {
          vec3 dPdx = dFdx(vViewPosition);
          vec3 dPdy = dFdy(vViewPosition);
          vec2 dUdx = dFdx(vFilletUv);
          vec2 dUdy = dFdy(vFilletUv);
          vec3 tU = dPdx * dUdy.y - dPdy * dUdx.y;
          vec3 tV = dPdy * dUdx.x - dPdx * dUdy.x;
          float lU = length(tU);
          float lV = length(tV);
          if (lU > 1e-6 && lV > 1e-6) {
            normal = normalize(normal + (tU / lU) * (bx * 0.72) + (tV / lV) * (by * 0.72));
          }
        }
      }
      `,
    );
  };
  return material;
}

export function enhanceCurvedSurfaceMaterial(
  material: THREE.MeshStandardMaterial,
  curvature = 0.24,
): THREE.MeshStandardMaterial {
  const noise = getNoiseTexture();
  material.customProgramCacheKey = () => `sgame_curved_armor_${curvature.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uArmorCurvature = { value: curvature };
    shader.uniforms.tArmorNoise = { value: noise };
    shader.vertexShader = `
      varying vec3 vSmoothDomeNormal;
      varying vec3 vArmorObjPos;
      varying vec3 vArmorObjNorm;
      ${shader.vertexShader}
    `.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      vArmorObjPos = position;
      vArmorObjNorm = objectNormal;
      vec3 domeDir = normalize(position + objectNormal * 0.35 + vec3(0.0, 1e-5, 0.0));
      objectNormal = normalize(mix(objectNormal, domeDir, ${curvature.toFixed(3)}));
      vSmoothDomeNormal = normalize(normalMatrix * domeDir);
      `,
    );
    shader.fragmentShader = `
      varying vec3 vSmoothDomeNormal;
      varying vec3 vArmorObjPos;
      varying vec3 vArmorObjNorm;
      uniform float uArmorCurvature;
      uniform sampler2D tArmorNoise;

      float armorPanelSeam(vec2 p, float scale) {
        vec2 g = p / scale;
        vec2 f = abs(fract(g - 0.5) - 0.5);
        vec2 fw = max(fwidth(g), vec2(0.002));
        vec2 line = 1.0 - smoothstep(fw * 0.55, fw * 1.85, f);
        return max(line.x, line.y);
      }

      ${shader.fragmentShader}
    `
      .replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec3 aW = abs(normalize(vArmorObjNorm + vec3(1e-5)));
        aW = pow(aW, vec3(4.0));
        aW /= max(aW.x + aW.y + aW.z, 1e-4);
        vec2 armorTriUv = vArmorObjPos.zy * aW.x + vArmorObjPos.xz * aW.y + vArmorObjPos.xy * aW.z;

        float plateGate = texture2D(tArmorNoise, floor(armorTriUv / 0.44) * 0.137).r;
        float subGate = texture2D(tArmorNoise, floor(armorTriUv / 0.16) * 0.213).g;
        float majorSeam = armorPanelSeam(armorTriUv, 0.44) * step(0.28, plateGate);
        float minorSeam = armorPanelSeam(armorTriUv + vec2(0.07, 0.04), 0.16) * step(0.68, subGate) * 0.55;
        float panelGroove = clamp(max(majorSeam, minorSeam), 0.0, 1.0);

        float microGrain = texture2D(tArmorNoise, armorTriUv * 2.8).b;
        float chipNoise = texture2D(tArmorNoise, armorTriUv * 5.6 + vec2(0.31, 0.77)).r;
        float normDelta = length(fwidth(vArmorObjNorm));
        float edgeWear = smoothstep(0.06, 0.28, normDelta) * smoothstep(0.46, 0.78, chipNoise);

        // Katoki panel-line cavity shading + subtle micro-anodized grain + brushed titanium chamfer glints
        diffuseColor.rgb *= (1.0 - panelGroove * 0.38) * (0.96 + microGrain * 0.08);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.93), 0.58), edgeWear * 0.42);
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        #ifdef USE_ENVMAP
          roughnessFactor = clamp(roughnessFactor * 0.92, 0.06, 1.0);
        #endif
        `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, normalize(vSmoothDomeNormal), uArmorCurvature * 0.45));
        {
          vec2 flakeUv = (vArmorObjPos.xy + vArmorObjPos.zy) * 9.5;
          vec2 flake = texture2D(tArmorNoise, flakeUv).rg - 0.5;
          normal = normalize(normal + vec3(flake.x, flake.y, -flake.x) * 0.028);
        }
        `,
      )
      .replace(
        '#include <dithering_fragment>',
        `
        {
          vec3 aView = normalize(vViewPosition);
          float aFres = pow(1.0 - clamp(abs(dot(normal, aView)), 0.0, 1.0), 3.6);
          gl_FragColor.rgb += gl_FragColor.rgb * aFres * 0.28 + vec3(0.16, 0.24, 0.32) * aFres * 0.18;
        }
        #include <dithering_fragment>
        `,
      );
  };
  return material;
}

const roundedBoxCache = new Map<string, THREE.BufferGeometry>();

export function createBeveledBox(
  w: number,
  h: number,
  d: number,
  radius?: number,
): THREE.BufferGeometry {
  const minDim = Math.min(w, Math.min(h, d));
  const defaultR = minDim * 0.28;
  const effR = radius === undefined ? defaultR : Math.max(radius, minDim * 0.24);
  const bevel = Math.min(effR, minDim * 0.44);
  const key = `${Math.round(w * 200)}_${Math.round(h * 200)}_${Math.round(d * 200)}_${Math.round(bevel * 200)}`;
  const hit = roundedBoxCache.get(key);
  if (hit) return hit;

  const hw = Math.max(0.0005, w * 0.5);
  const hh = Math.max(0.0005, h * 0.5);
  const hd = Math.max(0.0005, d * 0.5);
  const r = Math.min(bevel, Math.min(hw, Math.min(hh, hd)) * 0.92);
  const cx = Math.max(0, hw - r);
  const cy = Math.max(0, hh - r);
  const cz = Math.max(0, hd - r);

  const steps = [-1, -0.82, -0.45, 0.45, 0.82, 1];
  const S = steps.length;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const faces: Array<{
    uAxis: [number, number, number];
    vAxis: [number, number, number];
    nAxis: [number, number, number];
  }> = [
    { uAxis: [0, 0, -1], vAxis: [0, 1, 0], nAxis: [1, 0, 0] },
    { uAxis: [0, 0, 1], vAxis: [0, 1, 0], nAxis: [-1, 0, 0] },
    { uAxis: [1, 0, 0], vAxis: [0, 0, -1], nAxis: [0, 1, 0] },
    { uAxis: [1, 0, 0], vAxis: [0, 0, 1], nAxis: [0, -1, 0] },
    { uAxis: [1, 0, 0], vAxis: [0, 1, 0], nAxis: [0, 0, 1] },
    { uAxis: [-1, 0, 0], vAxis: [0, 1, 0], nAxis: [0, 0, -1] },
  ];

  let baseVert = 0;
  for (const f of faces) {
    for (let iv = 0; iv < S; iv++) {
      const sv = steps[iv];
      for (let iu = 0; iu < S; iu++) {
        const su = steps[iu];
        const bx = (f.uAxis[0] * su + f.vAxis[0] * sv + f.nAxis[0]) * hw;
        const by = (f.uAxis[1] * su + f.vAxis[1] * sv + f.nAxis[1]) * hh;
        const bz = (f.uAxis[2] * su + f.vAxis[2] * sv + f.nAxis[2]) * hd;

        const qx = Math.max(-cx, Math.min(cx, bx));
        const qy = Math.max(-cy, Math.min(cy, by));
        const qz = Math.max(-cz, Math.min(cz, bz));

        let dx = bx - qx;
        let dy = by - qy;
        let dz = bz - qz;
        const len = Math.hypot(dx, dy, dz);
        if (len > 1e-6) {
          dx /= len;
          dy /= len;
          dz /= len;
        } else {
          dx = f.nAxis[0];
          dy = f.nAxis[1];
          dz = f.nAxis[2];
        }

        positions.push(qx + dx * r, qy + dy * r, qz + dz * r);
        normals.push(dx, dy, dz);
        uvs.push(iu / (S - 1), iv / (S - 1));
      }
    }

    for (let iv = 0; iv < S - 1; iv++) {
      for (let iu = 0; iu < S - 1; iu++) {
        const a = baseVert + iv * S + iu;
        const b = a + 1;
        const c = a + S;
        const dIdx = c + 1;
        indices.push(a, b, dIdx, a, dIdx, c);
      }
    }
    baseVert += S * S;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.userData.shared = true;
  roundedBoxCache.set(key, geo);
  return geo;
}

export interface SmoothLoftRing {
  y: number;
  w: number;
  noseW: number;
  noseZ: number;
  cheekZ: number;
  flankZ?: number;
  backCornerZ?: number;
  tailW?: number;
  tailZ: number;
  yFront?: number;
}

function catmullRomPt(
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  t: number,
): [number, number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  const eval1 = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3);
  return [
    eval1(p0[0], p1[0], p2[0], p3[0]),
    eval1(p0[1], p1[1], p2[1], p3[1]),
    eval1(p0[2], p1[2], p2[2], p3[2]),
  ];
}

export function buildSmoothOrganicLoft(rings: SmoothLoftRing[]): THREE.BufferGeometry {
  const BASE_N = 10;
  const SUB = 2;
  const N = BASE_N * SUB;

  const controlRings: [number, number, number][][] = rings.map((r) => {
    const y = r.y;
    const yF = y + (r.yFront ?? 0);
    const yM = y + (r.yFront ?? 0) * 0.55;
    const flankZ = r.flankZ ?? (r.cheekZ + r.tailZ) * 0.35;
    const backCornerZ = r.backCornerZ ?? r.tailZ * 0.78;
    const tailW = r.tailW ?? r.w * 0.56;
    const rearOuterX = Math.min(r.w * 0.48, tailW * 0.5 + r.w * 0.16);
    return [
      [r.noseW * 0.5, yF, r.noseZ],
      [r.w * 0.44, yM, r.cheekZ],
      [r.w * 0.5, y, flankZ],
      [rearOuterX, y, backCornerZ],
      [tailW * 0.5, y, r.tailZ],
      [-tailW * 0.5, y, r.tailZ],
      [-rearOuterX, y, backCornerZ],
      [-r.w * 0.5, y, flankZ],
      [-r.w * 0.44, yM, r.cheekZ],
      [-r.noseW * 0.5, yF, r.noseZ],
    ];
  });

  const smoothRings: [number, number, number][][] = controlRings.map((ctrl) => {
    const out: [number, number, number][] = [];
    for (let k = 0; k < BASE_N; k++) {
      const p0 = ctrl[(k - 1 + BASE_N) % BASE_N];
      const p1 = ctrl[k];
      const p2 = ctrl[(k + 1) % BASE_N];
      const p3 = ctrl[(k + 2) % BASE_N];
      for (let s = 0; s < SUB; s++) {
        out.push(catmullRomPt(p0, p1, p2, p3, s / SUB));
      }
    }
    return out;
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const R = smoothRings.length;

  for (let r = 0; r < R; r++) {
    const v = R > 1 ? r / (R - 1) : 0.5;
    for (let k = 0; k < N; k++) {
      const pt = smoothRings[r][k];
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(k / N, v);
    }
  }

  for (let r = 0; r < R - 1; r++) {
    const rowA = r * N;
    const rowB = (r + 1) * N;
    for (let k = 0; k < N; k++) {
      const kn = (k + 1) % N;
      indices.push(rowA + k, rowA + kn, rowB + kn);
      indices.push(rowA + k, rowB + kn, rowB + k);
    }
  }

  const spanH = Math.abs(rings[rings.length - 1].y - rings[0].y);
  const crown = Math.min(0.055, spanH * 0.06);

  const botCenterIdx = positions.length / 3;
  positions.push(
    0,
    rings[0].y + (rings[0].yFront ?? 0) * 0.25 - crown,
    (rings[0].noseZ + rings[0].tailZ) * 0.5,
  );
  uvs.push(0.5, 0);
  for (let k = 0; k < N; k++) {
    const kn = (k + 1) % N;
    indices.push(botCenterIdx, kn, k);
  }

  const topRow = (R - 1) * N;
  const topCenterIdx = positions.length / 3;
  const lastRing = rings[rings.length - 1];
  positions.push(
    0,
    lastRing.y + (lastRing.yFront ?? 0) * 0.25 + crown,
    (lastRing.noseZ + lastRing.tailZ) * 0.5,
  );
  uvs.push(0.5, 1);
  for (let k = 0; k < N; k++) {
    const kn = (k + 1) % N;
    indices.push(topCenterIdx, topRow + k, topRow + kn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// 9. Ambient Dust Volume (Saltline atmospheric windblown micro-particles)
// ---------------------------------------------------------------------------
export class AmbientDustVolume {
  private points: THREE.Points;
  private positions: Float32Array;
  private velocities: Float32Array;
  private count: number;
  private bounds = 52; // cube half-span around player (m)

  constructor(scene: THREE.Scene, count = 220) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * this.bounds * 2;
      this.positions[i * 3 + 1] = 0.5 + Math.random() * 14;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * this.bounds * 2;

      this.velocities[i * 3] = 1.4 + Math.random() * 2.2; // wind drift X
      this.velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.4;
      this.velocities[i * 3 + 2] = 0.8 + Math.random() * 1.6; // wind drift Z
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));

    const mat = new THREE.PointsMaterial({
      color: 0xdfceb8,
      size: 0.18,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt: number, playerPos: THREE.Vector3) {
    const halfB = this.bounds;
    const span = halfB * 2;
    for (let i = 0; i < this.count; i++) {
      let x = this.positions[i * 3] + this.velocities[i * 3] * dt;
      let y = this.positions[i * 3 + 1] + this.velocities[i * 3 + 1] * dt;
      let z = this.positions[i * 3 + 2] + this.velocities[i * 3 + 2] * dt;

      const relX = x - playerPos.x;
      const relZ = z - playerPos.z;

      if (relX > halfB) x -= span;
      else if (relX < -halfB) x += span;

      if (relZ > halfB) z -= span;
      else if (relZ < -halfB) z += span;

      if (y < 0.2) y += 14;
      else if (y > 15) y -= 14;

      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  destroy(scene: THREE.Scene) {
    scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

// ---------------------------------------------------------------------------
// 10. GPU Sector Weather System (Rain / Storm Drizzle / Ash & Embers / Sand)
// ---------------------------------------------------------------------------
export type WeatherPreset = 'rain' | 'dusk_rain' | 'ash' | 'sand' | 'sun_motes';

export function weatherPresetForTheme(themeName: string): {
  preset: WeatherPreset;
  groundWetness: number;
} {
  const upper = (themeName || '').toUpperCase();
  if (upper.includes('NIGHT')) return { preset: 'rain', groundWetness: 0.92 };
  if (upper.includes('DUSK')) return { preset: 'dusk_rain', groundWetness: 0.74 };
  if (upper.includes('ASH')) return { preset: 'ash', groundWetness: 0.34 };
  if (upper.includes('DUST')) return { preset: 'sand', groundWetness: 0.08 };
  return { preset: 'sun_motes', groundWetness: 0.25 };
}

const WEATHER_VERT = /* glsl */ `
  attribute vec3 aSeed;
  attribute float aEnd;
  uniform float uTime;
  uniform vec3 uAnchor;
  uniform vec3 uVelocity;
  uniform vec3 uStreak;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec3 boxSpan = vec3(72.0, 28.0, 72.0);
    vec3 local = mod(aSeed + uVelocity * uTime - uAnchor + boxSpan * 0.5, boxSpan) - boxSpan * 0.5;
    local.y += 12.0; // span [-2m .. +26m] around pilot

    // Gentle turbulent flutter for ash / motes
    float sway = sin(uTime * 2.4 + aSeed.x * 0.37 + aSeed.z * 0.29);
    local.x += sway * (1.0 - clamp(length(uStreak) * 0.6, 0.0, 0.85)) * 0.55;

    vec3 worldPos = uAnchor + local + uStreak * aEnd;
    float dist = length(local);
    float edgeFade = 1.0 - smoothstep(24.0, 36.0, max(abs(local.x), abs(local.z)));
    float nearFade = smoothstep(1.8, 5.5, dist);
    vAlpha = edgeFade * nearFade * (aEnd > 0.5 ? 0.15 : 1.0);
    vMix = fract(aSeed.x * 0.173 + aSeed.y * 0.311);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const WEATHER_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec3 col = mix(uColorA, uColorB, step(0.76, vMix));
    gl_FragColor = vec4(col, clamp(vAlpha * uOpacity, 0.0, 1.0));
  }
`;

export class SectorWeatherSystem {
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly preset: WeatherPreset;

  constructor(scene: THREE.Scene, preset: WeatherPreset, count = 540) {
    this.preset = preset;
    const seeds = new Float32Array(count * 2 * 3);
    const ends = new Float32Array(count * 2);

    let rng = 2166136261;
    const next = () => {
      rng ^= rng << 13;
      rng >>>= 0;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      rng >>>= 0;
      return (rng >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const sx = (next() - 0.5) * 72;
      const sy = (next() - 0.5) * 28;
      const sz = (next() - 0.5) * 72;
      const i0 = i * 6;
      seeds[i0] = sx;
      seeds[i0 + 1] = sy;
      seeds[i0 + 2] = sz;
      seeds[i0 + 3] = sx;
      seeds[i0 + 4] = sy;
      seeds[i0 + 5] = sz;
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
    }

    let vel = new THREE.Vector3(3.2, -32.0, 1.8);
    let streak = new THREE.Vector3(-0.14, 1.35, -0.08);
    let colA = new THREE.Color(0x9ec8f0);
    let colB = new THREE.Color(0xdcf0ff);
    let opacity = 0.44;

    if (preset === 'dusk_rain') {
      vel = new THREE.Vector3(4.5, -26.0, 2.2);
      streak = new THREE.Vector3(-0.18, 1.05, -0.09);
      colA = new THREE.Color(0xd6b89e);
      colB = new THREE.Color(0xffcfa0);
      opacity = 0.34;
    } else if (preset === 'ash') {
      vel = new THREE.Vector3(3.4, -3.2, 1.9);
      streak = new THREE.Vector3(-0.12, 0.14, -0.06);
      colA = new THREE.Color(0xbab6ae);
      colB = new THREE.Color(0xff7828); // glowing volcanic cinder embers!
      opacity = 0.68;
    } else if (preset === 'sand') {
      vel = new THREE.Vector3(24.0, -2.4, 9.5);
      streak = new THREE.Vector3(-1.35, 0.12, -0.52);
      colA = new THREE.Color(0xdcb07a);
      colB = new THREE.Color(0xffcf92);
      opacity = 0.42;
    } else if (preset === 'sun_motes') {
      vel = new THREE.Vector3(2.2, -0.8, 1.4);
      streak = new THREE.Vector3(-0.08, 0.08, -0.05);
      colA = new THREE.Color(0xf6e6c4);
      colB = new THREE.Color(0xfff6dc);
      opacity = 0.36;
    }

    const geo = new THREE.BufferGeometry();
    // Dummy position attribute required by WebGL pipeline
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: WEATHER_VERT,
      fragmentShader: WEATHER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAnchor: { value: new THREE.Vector3() },
        uVelocity: { value: vel },
        uStreak: { value: streak },
        uColorA: { value: colA },
        uColorB: { value: colB },
        uOpacity: { value: opacity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  update(dt: number, playerPos: THREE.Vector3) {
    this.lines.material.uniforms.uTime.value += dt;
    (this.lines.material.uniforms.uAnchor.value as THREE.Vector3).copy(playerPos);
  }

  destroy(scene: THREE.Scene) {
    scene.remove(this.lines);
    this.lines.geometry.dispose();
    this.lines.material.dispose();
  }
}

// ---------------------------------------------------------------------------
// 11. Directional Impact-Ripple Hexagonal Forcefield Shader
// ---------------------------------------------------------------------------
const HEX_SHIELD_VERT = /* glsl */ `
  varying vec3 vObjDir;
  varying vec3 vWorldNorm;
  varying vec3 vViewNorm;
  varying vec3 vViewPos;
  void main() {
    vViewNorm = normalize(normalMatrix * normal);
    vObjDir = normalize(position);
    vWorldNorm = normalize(mat3(modelMatrix) * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const HEX_SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uHitProgress;
  uniform vec3 uHitDir;
  uniform vec3 uColor;
  varying vec3 vObjDir;
  varying vec3 vWorldNorm;
  varying vec3 vViewNorm;
  varying vec3 vViewPos;

  float hexDist(vec2 p) {
    p = abs(p);
    return max(dot(p, normalize(vec2(1.0, 1.73205))), p.x);
  }

  float hexGridLine(vec2 uv) {
    vec2 r = vec2(1.0, 1.73205);
    vec2 h = r * 0.5;
    vec2 a = mod(uv, r) - h;
    vec2 b = mod(uv - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = 0.5 - hexDist(gv);
    return 1.0 - smoothstep(0.015, 0.08, d);
  }

  void main() {
    vec3 n = normalize(vWorldNorm);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - clamp(abs(dot(normalize(vViewNorm), v)), 0.0, 1.0), 2.6);

    // Spherical hex tiling
    vec2 sphUv = vec2(atan(vObjDir.z, vObjDir.x) * 2.8, vObjDir.y * 5.2);
    float hex = hexGridLine(sphUv);

    // Directional shock-ripple expanding from incoming fire vector
    float cosAng = clamp(dot(normalize(n), normalize(uHitDir)), -1.0, 1.0);
    float ang = acos(cosAng);
    float ringPos = uHitProgress * 2.6;
    float ripple = exp(-pow((ang - ringPos) / 0.24, 2.0)) * (1.0 - uHitProgress);
    float hitCap = (1.0 - smoothstep(0.0, 0.95, ang)) * pow(1.0 - uHitProgress, 1.8);

    float scan = 0.5 + 0.5 * sin(vObjDir.y * 18.0 - uTime * 9.0);
    float intensity = fresnel * 0.65 + hex * (0.28 + ripple * 1.45 + scan * 0.12) + ripple * 0.85 + hitCap * 0.7;
    vec3 col = mix(uColor, vec3(0.92, 0.99, 1.0), clamp(ripple * 0.8 + hitCap * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.45, clamp(intensity * uOpacity, 0.0, 0.95));
  }
`;

export function createHexShieldMaterial(color = 0x54dcff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: HEX_SHIELD_VERT,
    fragmentShader: HEX_SHIELD_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uHitProgress: { value: 1 },
      uHitDir: { value: new THREE.Vector3(0, 0, 1) },
      uColor: { value: new THREE.Color(color) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

// ---------------------------------------------------------------------------
// 12. Smoldering Molten Magma Wreck Material
// ---------------------------------------------------------------------------
export function createMoltenWreckMaterial(): THREE.MeshStandardMaterial {
  const noise = getNoiseTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x191716,
    roughness: 0.88,
    metalness: 0.32,
  });
  const heatUniform = { value: 1.0 };
  mat.userData.uWreckHeat = heatUniform;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tWreckNoise = { value: noise };
    shader.uniforms.uWreckHeat = heatUniform;
    shader.vertexShader = `
      varying vec3 vWreckPos;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vWreckPos = position;
      `,
    );
    shader.fragmentShader = `
      varying vec3 vWreckPos;
      uniform sampler2D tWreckNoise;
      uniform float uWreckHeat;
      ${shader.fragmentShader}
    `.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      {
        vec2 wUv = (vWreckPos.xz + vWreckPos.xy * 0.7) * 0.65;
        float nA = texture2D(tWreckNoise, wUv).r;
        float nB = texture2D(tWreckNoise, wUv * 2.7 + 0.37).g;
        float fissure = smoothstep(0.62, 0.86, nA * 0.65 + nB * 0.45);
        vec3 magma = mix(vec3(0.95, 0.18, 0.02), vec3(1.0, 0.72, 0.18), fissure);
        totalEmissiveRadiance += magma * fissure * uWreckHeat * 2.6;
      }
      `,
    );
  };
  return mat;
}
