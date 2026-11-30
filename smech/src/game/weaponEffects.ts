import * as THREE from 'three';

interface EnergyFlash {
  group: THREE.Group;
  age: number;
  duration: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxRadius: number;
  initialOpacity: number;
}

/** Layered geometry keeps beams visible on both bloom and low-quality renderers. */
export class WeaponEffects {
  private flashes: EnergyFlash[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private ringGeo = new THREE.RingGeometry(0.82, 1.0, 36);
  private beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  private tmpMid = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpQuat = new THREE.Quaternion();

  constructor(private scene: THREE.Scene) {}

  shockwave(pos: THREE.Vector3, maxRadius = 10, color = 0xffaa44, duration = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.08, pos.z);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.scale.set(0.2, 0.2, 1);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, duration, maxRadius, initialOpacity: 0.85 });
    if (this.shockwaves.length > 25) this.removeShockwave(0);
  }

  beam(from: THREE.Vector3, to: THREE.Vector3, color = 0x90e5ff, width = 0.06, duration = 0.18, lightning = false) {
    if (from.distanceToSquared(to) < 0.01) return;
    const group = new THREE.Group();
    group.name = lightning ? 'lightning-beam' : 'energy-beam';
    const distance = from.distanceTo(to);
    if (!lightning) {
      this.tmpMid.copy(from).add(to).multiplyScalar(0.5);
      this.tmpDir.copy(to).sub(from).normalize();
      this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpDir);
      const addCylinderLayer = (radius: number, tint: number, opacity: number) => {
        const material = new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        material.userData.initialOpacity = opacity;
        const mesh = new THREE.Mesh(this.beamGeo, material);
        mesh.position.copy(this.tmpMid);
        mesh.quaternion.copy(this.tmpQuat);
        mesh.scale.set(radius, distance, radius);
        mesh.frustumCulled = false;
        group.add(mesh);
      };
      addCylinderLayer(width * 4, color, 0.13);
      addCylinderLayer(width * 1.8, color, 0.48);
      addCylinderLayer(width * 0.65, 0xf3fcff, 0.95);
      this.scene.add(group);
      this.flashes.push({ group, age: 0, duration });
      if (this.flashes.length > 30) this.remove(0);
      return;
    }
    const forward = to.clone().sub(from).normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    const steps = Math.min(48, Math.max(5, Math.ceil(distance / 5)));
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const point = from.clone().lerp(to, t);
      const scatter = lightning && i > 0 && i < steps ? Math.min(1.2, distance * 0.015) * Math.sin(t * Math.PI) : 0;
      point.addScaledVector(right, (Math.random() - 0.5) * scatter).addScaledVector(up, (Math.random() - 0.5) * scatter);
      points.push(point);
    }
    const path = new THREE.CatmullRomCurve3(points);
    const layer = (radius: number, tint: number, opacity: number) => {
      const material = new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      material.userData.initialOpacity = opacity;
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, steps * 3, radius, 5, false), material);
      mesh.frustumCulled = false;
      group.add(mesh);
    };
    layer(width * 4, color, 0.13);
    layer(width * 1.8, color, 0.48);
    layer(width * 0.65, 0xf3fcff, 0.95);
    if (lightning) {
      for (let i = 1; i < points.length - 2; i += 4) {
        const start = points[i];
        const end = points[Math.min(i + 3, points.length - 1)].clone().addScaledVector(right, (Math.random() - 0.5) * 4);
        const branch = new THREE.BufferGeometry().setFromPoints([start, start.clone().lerp(end, 0.5).addScaledVector(up, 1), end]);
        const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
        mat.userData.initialOpacity = 0.85;
        group.add(new THREE.Line(branch, mat));
      }
    }
    this.scene.add(group);
    this.flashes.push({ group, age: 0, duration });
    if (this.flashes.length > 30) this.remove(0);
  }

  update(dt: number) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      flash.age += dt;
      if (flash.age >= flash.duration) { this.remove(i); continue; }
      const fade = Math.pow(1 - flash.age / flash.duration, 0.6) * (0.86 + Math.random() * 0.14);
      flash.group.traverse((node) => {
        const material = (node as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (material) material.opacity = material.userData.initialOpacity * fade;
      });
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.duration) { this.removeShockwave(i); continue; }
      const p = sw.age / sw.duration;
      const ease = 1 - Math.pow(1 - p, 3);
      const rad = 0.5 + sw.maxRadius * ease;
      sw.mesh.scale.set(rad, rad, 1);
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = sw.initialOpacity * (1 - p * p);
    }
  }

  private removeShockwave(index: number) {
    const sw = this.shockwaves[index];
    this.scene.remove(sw.mesh);
    (sw.mesh.material as THREE.Material).dispose();
    this.shockwaves.splice(index, 1);
  }

  private remove(index: number) {
    const flash = this.flashes[index];
    this.scene.remove(flash.group);
    flash.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.geometry) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    });
    this.flashes.splice(index, 1);
  }

  dispose() {
    while (this.flashes.length) this.remove(0);
    while (this.shockwaves.length) this.removeShockwave(0);
    this.ringGeo.dispose();
  }
}