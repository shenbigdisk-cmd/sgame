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
    uImpact: { value: 0 },
    uLowHealth: { value: 0 },
    uVignette: { value: 0.38 },
    uSaturation: { value: 1.05 },
    uSharpen: { value: 0.28 },
    uFxaa: { value: 1.0 },
    uFlash: { value: 0 },
    uExposure: { value: 0.94 },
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
    uniform float uTime, uDamage, uImpact, uLowHealth, uVignette, uSaturation, uSharpen, uFxaa, uFlash, uExposure;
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
      vec2 uvCentered = vUv - 0.5;
      float chroma = clamp(uDamage * 0.008 + uImpact * 0.006, 0.0, 0.012);
      vec3 centerRgb;
      if (chroma > 0.0004) {
        vec2 offset = uvCentered * chroma * (0.4 + dot(uvCentered, uvCentered) * 2.4);
        centerRgb = vec3(
          texture2D(tDiffuse, vUv + offset).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, vUv - offset).b
        );
      } else {
        centerRgb = texture2D(tDiffuse, vUv).rgb;
      }
      vec3 col = centerRgb * uExposure;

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
export function enhanceGroundMaterial(material: THREE.Material): void {
  const noise = getNoiseTexture();

  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWetness = { value: 0.65 };
    shader.uniforms.uRain = { value: 0.65 };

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
      uniform float uRain;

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
      vec3 gHash3(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.xxy + q.yzz) * q.zyx);
      }
      // Saltline expanding concentric raindrop ring normal derivative
      vec2 gRainRing(vec2 xz, float cell, float speed, float seed) {
        vec2 uv = xz / cell;
        vec2 id = floor(uv);
        vec2 f = fract(uv);
        float tt = uTime * speed + gHash3(id + seed).x * 9.0;
        float cyc = floor(tt), life = fract(tt);
        vec3 h = gHash3(id + seed + cyc * 7.31);
        vec3 hc = gHash3(id.yx + cyc * 3.71 + seed * 5.0);
        float on = step(h.z, 0.14 + 0.58 * uRain);
        float rmax = mix(0.10, 0.38, h.x * h.x);
        vec2 c = mix(vec2(rmax + 0.05), vec2(0.95 - rmax), hc.xy);
        vec2 dv = (f - c) * cell;
        float d = length(dv);
        float r = life * rmax * cell;
        float w = 0.014 + 0.045 * life;
        float x = (d - r) / w;
        float ring = x * exp(-x * x) * 2.3;
        float amp = 1.0 - life;
        amp = amp * amp * on * mix(0.35, 1.0, h.y) * smoothstep(0.0, 0.06, life);
        return (dv / max(d, 1e-4)) * ring * amp;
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
      // Saltline expanding concentric raindrop ripples on puddles
      if (puddle > 0.04 && uRain > 0.01) {
        float camDist = length(cameraPosition - vWorldPos);
        float nearFade = 1.0 - smoothstep(32.0, 72.0, camDist);
        if (nearFade > 0.01) {
          vec2 rip = gRainRing(gxz, 0.95, 1.25, 1.7) + gRainRing(gxz + vec2(0.47, 0.31), 0.62, 1.65, 9.3) * 0.72;
          float k = 0.14 * puddle * nearFade * uRain;
          normal = normalize(normal + vec3(rip.x * k, 0.0, rip.y * k));
        }
      }
      `
    );
  };
}

// ---------------------------------------------------------------------------
// 5b. Procedural Flowing Water, Rain Ripples & Real-Time Planar Reflections
// ---------------------------------------------------------------------------
export function enhanceWaterMaterial(material: THREE.Material): void {
  const noise = getNoiseTexture();
  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uRain = { value: 0.65 };
    shader.uniforms.uRefl = { value: null };
    shader.uniforms.uReflMatrix = { value: new THREE.Matrix4() };
    shader.uniforms.uReflOn = { value: 0.0 };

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
      uniform sampler2D uRefl;
      uniform mat4 uReflMatrix;
      uniform float uTime;
      uniform float uRain;
      uniform float uReflOn;

      vec3 wHash3(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.xxy + q.yzz) * q.zyx);
      }
      float wRainRing(vec2 xz, float cell, float speed, float seed) {
        vec2 uv = xz / cell;
        vec2 id = floor(uv);
        vec2 f = fract(uv);
        float tt = uTime * speed + wHash3(id + seed).x * 9.0;
        float cyc = floor(tt), life = fract(tt);
        vec3 h = wHash3(id + seed + cyc * 7.31);
        vec3 hc = wHash3(id.yx + cyc * 3.71 + seed * 5.0);
        float on = step(h.z, 0.16 + 0.55 * uRain);
        float rmax = mix(0.10, 0.38, h.x * h.x);
        vec2 c = mix(vec2(rmax + 0.05), vec2(0.95 - rmax), hc.xy);
        float d = length((f - c) * cell);
        float r = life * rmax * cell;
        float w = 0.018 + 0.05 * life;
        float x = (d - r) / w;
        float amp = (1.0 - life) * (1.0 - life) * on * mix(0.35, 1.0, h.y) * smoothstep(0.0, 0.06, life);
        return exp(-x * x) * amp;
      }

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
      vec2 waveSlope = vec2(n1 - 0.5, n2 - 0.5);

      // River flow ripple highlights, Fresnel depth tint, and foam glints
      vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
      float fresnel = pow(1.0 - max(viewDirW.y, 0.0), 3.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.70 + vec3(0.26, 0.40, 0.46), fresnel * 0.52);
      diffuseColor.rgb += vec3(0.08, 0.18, 0.22) * (ripple - 0.5) * 1.45;

      // Raindrop rings on water surface
      if (uRain > 0.01) {
        float wDist = length(cameraPosition - vWaterWorldPos);
        float rFade = 1.0 - smoothstep(28.0, 76.0, wDist);
        if (rFade > 0.01) {
          float rr = wRainRing(vWaterWorldPos.xz, 1.2, 1.3, 2.3) + wRainRing(vWaterWorldPos.xz + 0.55, 0.78, 1.7, 7.1) * 0.65;
          diffuseColor.rgb += vec3(0.45, 0.58, 0.64) * rr * rFade * uRain * 0.55;
          waveSlope += vec2(rr * 0.18);
        }
      }

      // Real-time planar mirror reflection (distorted by water ripples)
      if (uReflOn > 0.5) {
        vec4 reflClip = uReflMatrix * vec4(vWaterWorldPos, 1.0);
        vec2 reflUv = (reflClip.xy / max(reflClip.w, 0.001)) * 0.5 + 0.5;
        reflUv += waveSlope * 0.024;
        if (reflUv.x > 0.002 && reflUv.x < 0.998 && reflUv.y > 0.002 && reflUv.y < 0.998) {
          vec3 reflCol = texture2D(uRefl, reflUv).rgb;
          float reflMix = clamp(0.24 + fresnel * 0.68, 0.0, 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, reflCol, reflMix);
        }
      }

      float foam = smoothstep(0.74, 0.90, ripple);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.96, 0.94), foam * 0.44);
      `
    );
  };
}

// ---------------------------------------------------------------------------
// 5c. Lightweight Half-Res Real-Time Planar Water Reflection Manager
// ---------------------------------------------------------------------------
export class PlanarWaterReflection {
  readonly target: THREE.WebGLRenderTarget;
  readonly matrix = new THREE.Matrix4();
  private reflCamera = new THREE.PerspectiveCamera();
  private waterY: number;

  constructor(waterY: number, resolution = 512) {
    this.waterY = waterY;
    this.target = new THREE.WebGLRenderTarget(resolution, resolution, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });
  }

  /** Render mirrored world above waterY into half-res reflection buffer. */
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hiddenObjects: THREE.Object3D[]
  ) {
    // Only reflect when camera is above the water plane
    if (camera.position.y <= this.waterY + 0.25) return;

    const rCam = this.reflCamera;
    rCam.fov = camera.fov;
    rCam.aspect = camera.aspect;
    rCam.near = camera.near;
    rCam.far = Math.min(camera.far, 720);
    rCam.updateProjectionMatrix();

    // Mirror camera position & look-at across y = waterY
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    rCam.position.set(camera.position.x, 2 * this.waterY - camera.position.y, camera.position.z);
    const target = rCam.position.clone().add(new THREE.Vector3(fwd.x, -fwd.y, fwd.z));
    rCam.up.set(up.x, -up.y, up.z).normalize();
    rCam.lookAt(target);
    rCam.updateMatrixWorld();

    this.matrix.multiplyMatrices(rCam.projectionMatrix, rCam.matrixWorldInverse);

    const prevStates = hiddenObjects.map((o) => o.visible);
    for (const o of hiddenObjects) o.visible = false;
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, rCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
    for (let i = 0; i < hiddenObjects.length; i++) hiddenObjects[i].visible = prevStates[i];
  }

  dispose() {
    this.target.dispose();
  }
}

// ---------------------------------------------------------------------------
// 6. World-Space Triplanar Paint Damage, Rust Streaks & Wet Top Sheen (Saltline SL_TRIPLANAR + paintDmg)
// ---------------------------------------------------------------------------
export function enhanceObstacleMaterial(
  material: THREE.Material,
  options: { wearAmount?: number; rustAmount?: number; wetness?: number } = {}
): void {
  const noise = getNoiseTexture();
  const wearAmount = options.wearAmount ?? 0.55;
  const rustAmount = options.rustAmount ?? 0.65;
  const wetness = options.wetness ?? 0.45;

  material.onBeforeCompile = (shader) => {
    material.userData.shader = shader;
    shader.uniforms.tNoise = { value: noise };
    shader.uniforms.uWear = { value: wearAmount };
    shader.uniforms.uRust = { value: rustAmount };
    shader.uniforms.uWet = { value: wetness };

    shader.vertexShader = `
      varying vec3 vObstacleWorldPos;
      varying vec3 vObstacleWorldNormal;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 oWp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        oWp = instanceMatrix * oWp;
      #endif
      vObstacleWorldPos = (modelMatrix * oWp).xyz;
      vec3 oWn = normal;
      #ifdef USE_INSTANCING
        oWn = mat3(instanceMatrix) * oWn;
      #endif
      vObstacleWorldNormal = normalize((modelMatrix * vec4(oWn, 0.0)).xyz);
      `
    );

    shader.fragmentShader = `
      varying vec3 vObstacleWorldPos;
      varying vec3 vObstacleWorldNormal;
      uniform sampler2D tNoise;
      uniform float uWear;
      uniform float uRust;
      uniform float uWet;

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
      float oTriFbm(vec3 wp, vec3 w, float scale) {
        return oFbm(wp.zy * scale) * w.x + oFbm(wp.xz * scale) * w.y + oFbm(wp.xy * scale) * w.z;
      }
      float oTriNoise(vec3 wp, vec3 w, float scale) {
        return oNoise(wp.zy * scale) * w.x + oNoise(wp.xz * scale) * w.y + oNoise(wp.xy * scale) * w.z;
      }

      ${shader.fragmentShader}
    `.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec3 wp = vObstacleWorldPos;
      vec3 wn = normalize(vObstacleWorldNormal);
      // Smooth world-space triplanar blend weights (no UV stretching on any prop size)
      vec3 triW = pow(abs(wn), vec3(4.0));
      triW /= max(triW.x + triW.y + triW.z, 1e-4);

      // Macro grime & clustered paint chipping (Saltline paintDmg)
      float dmgCluster = smoothstep(0.46, 0.78, oTriFbm(wp + vec3(9.2, 3.4, 7.1), triW, 0.11));
      float wearPattern = oTriFbm(wp + vec3(14.3, 8.7, 2.1), triW, 0.28);
      float fineFlakes = oTriNoise(wp, triW, 4.5) * 0.6 + oTriNoise(wp, triW, 15.0) * 0.4;
      float dmgSignal = (wearPattern * 0.62 + fineFlakes * 0.38) * (0.55 + 0.55 * dmgCluster);
      float chip = smoothstep(0.70 - uWear * 0.16, 0.76, dmgSignal);

      // Dark substrate metal exposed under chipped paint
      vec3 bareMetal = vec3(0.085, 0.09, 0.10);
      diffuseColor.rgb = mix(diffuseColor.rgb, bareMetal, chip * 0.92);

      // Oxide halo staining around chipped areas
      float rustZone = smoothstep(0.54 - uRust * 0.15, 0.68, dmgSignal) * (1.0 - chip);
      vec3 rustColor = vec3(0.42, 0.17, 0.065);
      diffuseColor.rgb = mix(diffuseColor.rgb, rustColor, rustZone * 0.75);

      // Vertical rust & rain-streaked grime running down vertical faces (-Y gravity)
      float horizAxis = wp.x * (1.0 - triW.x) + wp.z * triW.x;
      if (abs(wn.y) < 0.55) {
        float streakNoise = oNoise(vec2(horizAxis * 1.4, wp.y * 0.09)) * oNoise(vec2(horizAxis * 4.2, wp.y * 0.035));
        float washout = smoothstep(0.46, 0.74, streakNoise) * (rustZone * 0.85 + 0.25 * dmgCluster);
        diffuseColor.rgb = mix(diffuseColor.rgb, rustColor * 0.68, washout * 0.62);
      }

      // Wet rain-darkened top faces & damp concrete soak near ground
      float topWet = smoothstep(0.55, 0.92, wn.y) * uWet;
      float baseDamp = (1.0 - smoothstep(0.0, 2.4, wp.y)) * uWet * 0.65;
      float wetMask = clamp(max(topWet, baseDamp), 0.0, 1.0);
      diffuseColor.rgb *= mix(1.0, 0.72, wetMask * 0.65);
      `
    ).replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      // Bare substrate & rust are matte; rain-soaked top surfaces turn glossy
      float baseObsRough = mix(roughnessFactor, 0.92, max(chip * 0.85, rustZone * 0.75));
      roughnessFactor = clamp(mix(baseObsRough, 0.16, wetMask * 0.72), 0.12, 1.0);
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
): THREE.Texture {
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

  return envRenderTarget.texture;
}

// ---------------------------------------------------------------------------
// 8. Beveled Geometry Helper (eliminates sharp 90-degree CGI edges)
// ---------------------------------------------------------------------------
export function createBeveledBox(
  w: number,
  h: number,
  d: number,
  radius = 0.012
): THREE.BufferGeometry {
  const bevel = Math.min(radius, Math.min(w, Math.min(h, d)) * 0.25);
  const shape = new THREE.Shape();
  const hw = Math.max(0.001, w / 2 - bevel);
  const hh = Math.max(0.001, h / 2 - bevel);

  shape.moveTo(-hw, -hh - bevel);
  shape.lineTo(hw, -hh - bevel);
  shape.quadraticCurveTo(hw + bevel, -hh - bevel, hw + bevel, -hh);
  shape.lineTo(hw + bevel, hh);
  shape.quadraticCurveTo(hw + bevel, hh + bevel, hw, hh + bevel);
  shape.lineTo(-hw, hh + bevel);
  shape.quadraticCurveTo(-hw - bevel, hh + bevel, -hw - bevel, hh);
  shape.lineTo(-hw - bevel, -hh);
  shape.quadraticCurveTo(-hw - bevel, -hh - bevel, -hw, -hh - bevel);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, d - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

let cachedSoftSprite: THREE.Texture | null = null;

function getSoftParticleSprite(): THREE.Texture | null {
  if (cachedSoftSprite) return cachedSoftSprite;
  if (typeof document === 'undefined' || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) return null;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,250,238,0.65)');
  grad.addColorStop(0.75, 'rgba(255,244,225,0.16)');
  grad.addColorStop(1, 'rgba(255,244,225,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  cachedSoftSprite = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// 9. Ambient Dust Volume (Saltline atmospheric windblown micro-particles)
// ---------------------------------------------------------------------------
export class AmbientDustVolume {
  private points: THREE.Points;
  private positions: Float32Array;
  private velocities: Float32Array;
  private count: number;
  private bounds = 54; // cube half-span around player (m)

  constructor(scene: THREE.Scene, count = 260, tint: THREE.ColorRepresentation = 0xdfceb8) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * this.bounds * 2;
      this.positions[i * 3 + 1] = 0.5 + Math.random() * 16;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * this.bounds * 2;

      this.velocities[i * 3] = 1.4 + Math.random() * 2.4; // wind drift X
      this.velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.45;
      this.velocities[i * 3 + 2] = 0.8 + Math.random() * 1.8; // wind drift Z
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));

    const sprite = getSoftParticleSprite();
    const mat = new THREE.PointsMaterial({
      color: tint,
      map: sprite,
      size: sprite ? 0.55 : 0.18,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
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
// 10. GPU-Instanced Biome Weather Volume (Saltline kR/Ub Rain/Snow/Ash Shader)
// ---------------------------------------------------------------------------
export type WeatherMode = 'rain' | 'snow' | 'ash';

const WEATHER_VERT = `
uniform float uTime;
uniform float uMode; // 0 = rain, 1 = snow, 2 = ash
uniform vec3 uOrigin;
uniform vec3 uBox;
uniform vec3 uVel;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmb;
attribute vec4 aSeed; // x, y, z initial normalized coords, w speed/size variance
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;

// Henyey-Greenstein forward scattering phase function (Saltline wPhase)
float wPhase(float cosTheta) {
  float g = 0.72;
  return (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * cosTheta, 1.5));
}

void main() {
  vUv = uv;
  float sp = 0.78 + 0.44 * aSeed.w;
  vec3 vel = uVel * sp;
  // Subtle turbulent drift for snow & ash
  if (uMode > 0.5) {
    vel.x += sin(uTime * 1.4 + aSeed.x * 19.0) * (uMode > 1.5 ? 1.8 : 1.1);
    vel.z += cos(uTime * 1.1 + aSeed.z * 23.0) * (uMode > 1.5 ? 1.5 : 0.9);
  }
  vec3 raw = aSeed.xyz * uBox + vel * uTime;
  // Wrap smoothly inside camera-centered volume
  vec3 rel = mod(raw - uOrigin + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 worldPos = uOrigin + rel;

  vec3 toCam = cameraPosition - worldPos;
  float dist = length(toCam);
  vec3 viewDir = toCam / max(dist, 1e-4);

  vec3 streakDir = normalize(vel);
  vec3 side = normalize(cross(streakDir, viewDir));
  if (length(side) < 0.001) side = vec3(1.0, 0.0, 0.0);

  float width = uMode < 0.5 ? (0.018 + 0.01 * aSeed.w) : (uMode < 1.5 ? 0.11 + 0.08 * aSeed.w : 0.08 + 0.07 * aSeed.w);
  float len = uMode < 0.5 ? (0.85 + 0.65 * aSeed.w) : width;

  vec3 corner = worldPos + side * (position.x * width) + streakDir * (position.y * len);
  gl_Position = projectionMatrix * viewMatrix * vec4(corner, 1.0);

  // Forward sun scattering through rain/snow
  float scatter = wPhase(dot(-viewDir, normalize(uSunDir)));
  if (uMode < 0.5) {
    vCol = uAmb * 0.75 + uSunCol * (0.28 + scatter * 1.65);
    vAlpha = 0.24 + 0.16 * aSeed.w;
  } else if (uMode < 1.5) {
    vCol = mix(uAmb, vec3(0.95, 0.98, 1.0), 0.65) + uSunCol * scatter * 0.85;
    vAlpha = 0.52 + 0.24 * aSeed.w;
  } else {
    float hot = step(0.72, aSeed.w);
    vCol = mix(vec3(0.42, 0.36, 0.32), vec3(2.4, 0.95, 0.28), hot);
    vAlpha = hot > 0.5 ? 0.85 : 0.36;
  }
  // Smooth fade near edges of box & very close to lens
  float edgeFade = smoothstep(0.0, 2.8, dist) * (1.0 - smoothstep(uBox.x * 0.36, uBox.x * 0.49, length(rel.xz)));
  vAlpha *= edgeFade;
}
`;

const WEATHER_FRAG = `
uniform float uMode;
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;

void main() {
  float a;
  if (uMode < 0.5) {
    // Tapered raindrop streak
    float cx = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float cy = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
    a = cx * cx * cy * vAlpha;
  } else {
    // Soft circular snowflake / glowing ember
    float d = length(vUv - 0.5) * 2.0;
    a = smoothstep(1.0, 0.15, d) * vAlpha;
  }
  if (a < 0.008) discard;
  gl_FragColor = vec4(vCol, a);
}
`;

export class BiomeWeatherVolume {
  readonly mesh: THREE.Mesh;
  readonly mode: WeatherMode;
  private material: THREE.ShaderMaterial;

  constructor(
    scene: THREE.Scene,
    mode: WeatherMode,
    count: number,
    sunDir: THREE.Vector3,
    sunCol: THREE.Color,
    ambCol: THREE.Color
  ) {
    this.mode = mode;
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    base.dispose();

    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = Math.random();
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = Math.random();
    }
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = count;

    const vel =
      mode === 'rain'
        ? new THREE.Vector3(-4.2, -26.0, 2.2)
        : mode === 'snow'
          ? new THREE.Vector3(-2.4, -3.6, 1.6)
          : new THREE.Vector3(2.8, 1.4, 1.5);

    this.material = new THREE.ShaderMaterial({
      vertexShader: WEATHER_VERT,
      fragmentShader: WEATHER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: mode === 'rain' ? 0 : mode === 'snow' ? 1 : 2 },
        uOrigin: { value: new THREE.Vector3() },
        uBox: { value: new THREE.Vector3(56, 28, 56) },
        uVel: { value: vel },
        uSunDir: { value: sunDir.clone().normalize() },
        uSunCol: { value: sunCol.clone() },
        uAmb: { value: ambCol.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: mode === 'ash' ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }

  update(t: number, focusPos: THREE.Vector3) {
    this.material.uniforms.uTime.value = t;
    this.material.uniforms.uOrigin.value.set(focusPos.x, focusPos.y + 8, focusPos.z);
  }

  destroy(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
