import * as THREE from 'three';

/**
 * Pooled single-draw-call combat surface decals (`fx_decals`) and
 * 3D rigid-body brass shell casings (`fx_shells`), adapted from Saltline.
 */

const isJsdom = () =>
  typeof document === 'undefined' ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent));

export type DecalKind = 'blast' | 'concrete' | 'metal';

interface DecalAtlas {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let cachedDecalAtlas: DecalAtlas | null = null;

function buildDecalAtlas(): DecalAtlas | null {
  if (cachedDecalAtlas) return cachedDecalAtlas;
  if (isJsdom()) return null;

  const cell = 128;
  const w = cell * 3;
  const h = cell;

  // Deterministic PRNG for procedural crater/gouge textures
  let seed = 918273;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const g = cCol.getContext('2d');

  const cNrm = document.createElement('canvas');
  cNrm.width = w;
  cNrm.height = h;
  const gn = cNrm.getContext('2d');
  if (!g || !gn) return null;

  // Neutral tangent-space normal background (0.5, 0.5, 1.0)
  gn.fillStyle = 'rgb(128,128,255)';
  gn.fillRect(0, 0, w, h);

  const drawNormalRing = (cx: number, cy: number, rIn: number, rOut: number, strength: number) => {
    const img = gn.getImageData(cx - rOut, cy - rOut, rOut * 2, rOut * 2);
    const d = img.data;
    const span = rOut * 2;
    for (let y = 0; y < span; y++) {
      for (let x = 0; x < span; x++) {
        const dx = x - rOut;
        const dy = y - rOut;
        const dist = Math.hypot(dx, dy);
        if (dist > rOut || dist < 1) continue;
        // Depressed center, raised crater rim
        let slope: number;
        if (dist < rIn) {
          slope = (dist / rIn) * strength;
        } else {
          const t = (dist - rIn) / Math.max(1, rOut - rIn);
          slope = -Math.sin(t * Math.PI) * strength * 0.65;
        }
        const nx = (dx / dist) * slope;
        const ny = (dy / dist) * slope;
        const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
        const idx = (y * span + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round((-ny * 0.5 + 0.5) * 255)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      }
    }
    gn.putImageData(img, cx - rOut, cy - rOut);
  };

  // --- Cell 0: Blast scorch crater ---
  {
    const cx = cell * 0.5;
    const cy = cell * 0.5;
    const grad = g.createRadialGradient(cx, cy, 4, cx, cy, 60);
    grad.addColorStop(0, 'rgba(10,8,7,0.96)');
    grad.addColorStop(0.32, 'rgba(22,17,14,0.88)');
    grad.addColorStop(0.62, 'rgba(38,30,24,0.48)');
    grad.addColorStop(1, 'rgba(30,24,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, cell, cell);
    // Radial blast streaks
    for (let i = 0; i < 28; i++) {
      const a = rnd() * Math.PI * 2;
      const len = 26 + rnd() * 34;
      g.strokeStyle = `rgba(14,11,9,${0.25 + rnd() * 0.45})`;
      g.lineWidth = 1.2 + rnd() * 2.8;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
      g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.stroke();
    }
    drawNormalRing(cx, cy, 22, 48, 0.78);
  }

  // --- Cell 1: Cracked concrete impact gouge ---
  {
    const cx = cell * 1.5;
    const cy = cell * 0.5;
    const grad = g.createRadialGradient(cx, cy, 2, cx, cy, 48);
    grad.addColorStop(0, 'rgba(18,17,16,0.94)');
    grad.addColorStop(0.35, 'rgba(58,54,48,0.72)');
    grad.addColorStop(0.75, 'rgba(110,104,95,0.28)');
    grad.addColorStop(1, 'rgba(110,104,95,0)');
    g.fillStyle = grad;
    g.fillRect(cell, 0, cell, cell);
    for (let i = 0; i < 12; i++) {
      let a = (i / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
      let px = cx + Math.cos(a) * 8;
      let py = cy + Math.sin(a) * 8;
      g.strokeStyle = `rgba(18,16,14,${0.55 + rnd() * 0.35})`;
      g.lineWidth = 1 + rnd() * 1.4;
      g.beginPath();
      g.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        a += (rnd() - 0.5) * 0.55;
        px += Math.cos(a) * (7 + rnd() * 8);
        py += Math.sin(a) * (7 + rnd() * 8);
        g.lineTo(px, py);
      }
      g.stroke();
    }
    drawNormalRing(cx, cy, 16, 38, 0.72);
  }

  // --- Cell 2: Sheared metal bullet/shell gouge ---
  {
    const cx = cell * 2.5;
    const cy = cell * 0.5;
    // Oxidized scorch halo
    const halo = g.createRadialGradient(cx, cy, 6, cx, cy, 46);
    halo.addColorStop(0, 'rgba(12,12,14,0.98)');
    halo.addColorStop(0.32, 'rgba(175,182,190,0.86)');
    halo.addColorStop(0.55, 'rgba(98,52,32,0.58)');
    halo.addColorStop(1, 'rgba(40,25,18,0)');
    g.fillStyle = halo;
    g.fillRect(cell * 2, 0, cell, cell);
    // Bright sheared metallic rim glints
    g.strokeStyle = 'rgba(218,224,232,0.88)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9);
      g.lineTo(cx + Math.cos(a) * (15 + rnd() * 11), cy + Math.sin(a) * (15 + rnd() * 11));
      g.stroke();
    }
    drawNormalRing(cx, cy, 14, 34, 0.84);
  }

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(cNrm);
  normalMap.needsUpdate = true;

  cachedDecalAtlas = { map, normalMap };
  return cachedDecalAtlas;
}

const DECAL_CELL: Record<DecalKind, number> = {
  blast: 0,
  concrete: 1,
  metal: 2,
};

export class CombatDecalPool {
  readonly mesh: THREE.Mesh;
  private cap: number;
  private next = 0;
  private posAttr: THREE.BufferAttribute;
  private nrmAttr: THREE.BufferAttribute;
  private uvAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene, capacity = 160) {
    this.cap = capacity;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(capacity * 4 * 3);
    const nrm = new Float32Array(capacity * 4 * 3);
    const uvs = new Float32Array(capacity * 4 * 2);
    const idx = new Uint16Array(capacity * 6);
    for (let i = 0; i < capacity; i++) {
      const v = i * 4;
      const o = i * 6;
      idx[o] = v;
      idx[o + 1] = v + 1;
      idx[o + 2] = v + 2;
      idx[o + 3] = v;
      idx[o + 4] = v + 2;
      idx[o + 5] = v + 3;
    }
    this.posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.nrmAttr = new THREE.BufferAttribute(nrm, 3).setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(uvs, 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.nrmAttr);
    geo.setAttribute('uv', this.uvAttr);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));

    const atlas = buildDecalAtlas();
    const mat = new THREE.MeshStandardMaterial({
      map: atlas?.map ?? null,
      normalMap: atlas?.normalMap ?? null,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.85,
      metalness: 0.15,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.renderOrder = -2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Stamp an oriented normal-mapped decal onto any terrain or vertical wall surface. */
  stamp(pos: THREE.Vector3, normal: THREE.Vector3, kind: DecalKind, radius = 1.6) {
    const slot = this.next;
    this.next = (slot + 1) % this.cap;

    const len = normal.length() || 1;
    const nx = normal.x / len;
    const ny = normal.y / len;
    const nz = normal.z / len;

    // Build orthonormal tangent basis (t, b) perpendicular to surface normal
    let tx: number, ty: number, tz: number;
    if (Math.abs(ny) > 0.9) {
      tx = 1; ty = 0; tz = 0;
    } else {
      const rl = Math.hypot(nz, nx) || 1;
      tx = -nz / rl; ty = 0; tz = nx / rl;
    }
    // b = n x t
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;

    // Random roll angle around normal
    const a = Math.random() * Math.PI * 2;
    const cs = Math.cos(a) * radius;
    const sn = Math.sin(a) * radius;
    const ux = tx * cs + bx * sn;
    const uy = ty * cs + by * sn;
    const uz = tz * cs + bz * sn;
    const vx = -tx * sn + bx * cs;
    const vy = -ty * sn + by * cs;
    const vz = -tz * sn + bz * cs;

    // Slight lift along normal to guarantee zero z-fighting
    const cx = pos.x + nx * 0.04;
    const cy = pos.y + ny * 0.04;
    const cz = pos.z + nz * 0.04;

    const p = this.posAttr.array as Float32Array;
    const n = this.nrmAttr.array as Float32Array;
    const u = this.uvAttr.array as Float32Array;
    const v0 = slot * 4;

    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let k = 0; k < 4; k++) {
      const [sx, sy] = corners[k];
      const pi = (v0 + k) * 3;
      p[pi] = cx + ux * sx + vx * sy;
      p[pi + 1] = cy + uy * sx + vy * sy;
      p[pi + 2] = cz + uz * sx + vz * sy;
      n[pi] = nx;
      n[pi + 1] = ny;
      n[pi + 2] = nz;
    }

    const cell = DECAL_CELL[kind];
    const uMin = cell / 3 + 0.004;
    const uMax = (cell + 1) / 3 - 0.004;
    const ui = v0 * 2;
    u[ui] = uMin; u[ui + 1] = 0.01;
    u[ui + 2] = uMax; u[ui + 3] = 0.01;
    u[ui + 4] = uMax; u[ui + 5] = 0.99;
    u[ui + 6] = uMin; u[ui + 7] = 0.99;

    this.posAttr.needsUpdate = true;
    this.nrmAttr.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
    this.mesh.visible = true;
  }

  clear() {
    (this.posAttr.array as Float32Array).fill(0);
    this.posAttr.needsUpdate = true;
    this.next = 0;
    this.mesh.visible = false;
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

// ---------------------------------------------------------------------------
// 3D Physics Tumbling Brass Shell Casings (Saltline fx_shells)
// ---------------------------------------------------------------------------
export class ShellCasingPool {
  readonly mesh: THREE.InstancedMesh;
  private cap: number;
  private next = 0;
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private rx: Float32Array;
  private ry: Float32Array;
  private rz: Float32Array;
  private wx: Float32Array;
  private wy: Float32Array;
  private wz: Float32Array;
  private age: Float32Array;
  private scale: Float32Array;
  private bounces: Uint8Array;
  private active: Uint8Array;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, capacity = 72) {
    this.cap = capacity;
    // Sleek brass shell casing cylinder oriented along Z
    const geo = new THREE.CylinderGeometry(0.032, 0.036, 0.16, 7);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdcb45c,
      metalness: 0.92,
      roughness: 0.24,
      emissive: 0x3b2208,
      emissiveIntensity: 0.45,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
    scene.add(this.mesh);

    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.rx = new Float32Array(capacity);
    this.ry = new Float32Array(capacity);
    this.rz = new Float32Array(capacity);
    this.wx = new Float32Array(capacity);
    this.wy = new Float32Array(capacity);
    this.wz = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.scale = new Float32Array(capacity);
    this.bounces = new Uint8Array(capacity);
    this.active = new Uint8Array(capacity);
  }

  eject(pos: THREE.Vector3, vel: THREE.Vector3, size = 1.0) {
    const i = this.next;
    this.next = (i + 1) % this.cap;
    this.px[i] = pos.x;
    this.py[i] = pos.y;
    this.pz[i] = pos.z;
    this.vx[i] = vel.x;
    this.vy[i] = vel.y;
    this.vz[i] = vel.z;
    this.rx[i] = Math.random() * Math.PI * 2;
    this.ry[i] = Math.random() * Math.PI * 2;
    this.rz[i] = Math.random() * Math.PI * 2;
    this.wx[i] = (Math.random() - 0.5) * 28;
    this.wy[i] = (Math.random() - 0.5) * 28;
    this.wz[i] = (Math.random() - 0.5) * 28;
    this.age[i] = 0;
    this.scale[i] = size;
    this.bounces[i] = 0;
    this.active[i] = 1;
    this.mesh.visible = true;
  }

  update(dt: number, heightAt: (x: number, z: number) => number, onBounce?: () => void) {
    if (!this.mesh.visible) return;
    let anyLive = false;
    const d = this.dummy;
    for (let i = 0; i < this.cap; i++) {
      if (!this.active[i]) continue;
      this.age[i] += dt;
      if (this.age[i] > 5.5) {
        this.active[i] = 0;
        d.position.set(0, -999, 0);
        d.scale.setScalar(0);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
        continue;
      }
      anyLive = true;
      // Integrate falling & tumbling while in motion
      if (this.bounces[i] < 4) {
        this.vy[i] -= 18.0 * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.rx[i] += this.wx[i] * dt;
        this.ry[i] += this.wy[i] * dt;
        this.rz[i] += this.wz[i] * dt;

        const floorY = heightAt(this.px[i], this.pz[i]) + 0.04 * this.scale[i];
        if (this.py[i] <= floorY) {
          this.py[i] = floorY;
          this.bounces[i]++;
          if (this.bounces[i] === 1) onBounce?.();
          this.vy[i] = Math.abs(this.vy[i]) * 0.42;
          this.vx[i] *= 0.62;
          this.vz[i] *= 0.62;
          this.wx[i] *= 0.5;
          this.wy[i] *= 0.5;
          this.wz[i] *= 0.5;
          if (this.vy[i] < 0.4) {
            this.bounces[i] = 4;
            this.rx[i] = 0;
            this.rz[i] = 0;
          }
        }
      }
      const fade = this.age[i] > 4.5 ? Math.max(0, 1 - (this.age[i] - 4.5)) : 1;
      d.position.set(this.px[i], this.py[i], this.pz[i]);
      d.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
      d.scale.setScalar(this.scale[i] * fade);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!anyLive) this.mesh.visible = false;
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
