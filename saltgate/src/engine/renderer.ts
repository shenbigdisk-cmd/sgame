/**
 * WebGL renderer.
 *
 * A three.js orthographic scene in isometric pixel space:
 *   - the baked area painting is one big textured quad,
 *   - creatures are textured sprites sorted by iso depth,
 *   - spells, projectiles, hit sparks and floating numbers are pooled sprites,
 *   - a fog-of-war / visibility texture is painted to a canvas and overlaid,
 *   - torches add flickering additive glows on top of the baked light.
 *
 * The renderer is a pure view: it reads a World and never mutates game state.
 */
import * as THREE from "three";
import type { World } from "../game/world";
import type { Creature } from "../game/types";
import { TILE, hasLineOfSight } from "../game/grid";
import { paintArea, type SceneBuild, TILE_W, TILE_H } from "./iso/painter";
import { paintSprite, spriteKey } from "./iso/painter";
import { browserCanvas, glowTexture, makeAllTextures, type Canvas2DLike } from "./art/textures";
import { drawPortrait } from "./art/sprites";

export const ART_PX_PER_TILE_X = TILE_W / 2;
export const ART_PX_PER_TILE_Y = TILE_H / 2;

export function worldToScreen(x: number, y: number): { x: number; y: number } {
  return { x: (x - y) * ART_PX_PER_TILE_X, y: (x + y) * ART_PX_PER_TILE_Y };
}
export function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  return {
    x: sx / (2 * ART_PX_PER_TILE_X) + sy / (2 * ART_PX_PER_TILE_Y),
    y: sy / (2 * ART_PX_PER_TILE_Y) - sx / (2 * ART_PX_PER_TILE_X),
  };
}

export interface RendererOptions {
  world: World;
  onPick?: (x: number, y: number) => void;
}

const MONSTER_MODELS = new Set([
  "rat", "kobold", "gnoll", "skeleton", "skeleton_captain", "zombie", "ghoul", "wraith", "shadow",
  "ogre", "spider", "troll", "gargoyle", "cultist", "blackguard", "warden",
]);

export function isMonsterModel(model: string): boolean {
  const key = model.split("_").pop() ?? model;
  return MONSTER_MODELS.has(key);
}

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly worldRoot: THREE.Group;
  private world: World;
  /** Re-bind to a replacement world (new game / load) and rebuild the scene. */
  setWorld(world: World): void {
    this.world = world;
    this.loadArea();
    this.centreOn(world.aliveParty()[0]?.x ?? 0, world.aliveParty()[0]?.y ?? 0);
  }

  private sceneBuild: SceneBuild | null = null;
  private bgMesh: THREE.Mesh | null = null;
  private bgTexture: THREE.Texture | null = null;
  private creatureMeshes = new Map<string, THREE.Mesh>();
  private objectMeshes = new Map<string, THREE.Mesh>();
  private rings: THREE.Mesh[] = [];
  private pathDots: THREE.Mesh[] = [];
  private fxPool: THREE.Mesh[] = [];
  private fxAlive: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; vx: number; vy: number; vz: number; grow: number; kind: string }> = [];
  private fogCanvas: Canvas2DLike;
  private fogTexture: THREE.Texture;
  private fogMesh: THREE.Mesh;
  private lightGlows: THREE.Mesh[] = [];
  private textMeshes = new Map<string, THREE.Texture>();
  private textureCache = new Map<string, THREE.Texture>();
  private clock = new THREE.Clock();
  private elapsed = 0;
  /** Camera target in iso pixel space. */
  camX = 0;
  camY = 0;
  zoom = 1;
  targetZoom = 1;
  private hovered: { x: number; y: number } | null = null;
  private selectionBox: THREE.LineSegments | null = null;
  private animFrame = 0;
  private lastFogUpdate = -1;
  private revealed = new Set<number>();
  private textures = makeAllTextures(browserCanvas);
  private glowCache = new Map<string, THREE.Texture>();
  private disposeOnLoad: Array<THREE.Texture> = [];
  fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private width = 1;
  private height = 1;
  onCameraChange: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, opts: RendererOptions) {
    this.world = opts.world;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.setClearColor(0x05060a, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
    this.camera.position.set(0, 0, 100);
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    // fog of war canvas sized to the area later
    this.fogCanvas = browserCanvas(64, 64);
    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas as unknown as HTMLCanvasElement);
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.magFilter = THREE.LinearFilter;
    this.fogMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.fogTexture, transparent: true, depthTest: false, depthWrite: false }),
    );
    this.fogMesh.renderOrder = 1000;
    this.scene.add(this.fogMesh);

    this.buildSelectionBox();
  }

  /* --------------------------------------------------------------- lifecycle */

  loadArea(): void {
    // dispose old background
    if (this.bgMesh) {
      this.worldRoot.remove(this.bgMesh);
      this.bgMesh.geometry.dispose();
      (this.bgMesh.material as THREE.MeshBasicMaterial).dispose();
    }
    for (const t of this.disposeOnLoad) t.dispose();
    this.disposeOnLoad = [];
    if (this.bgTexture) this.bgTexture.dispose();
    for (const mesh of this.creatureMeshes.values()) this.worldRoot.remove(mesh);
    this.creatureMeshes.clear();
    for (const mesh of this.objectMeshes.values()) this.worldRoot.remove(mesh);
    this.objectMeshes.clear();
    for (const m of this.lightGlows) this.worldRoot.remove(m);
    this.lightGlows = [];

    const build = paintArea(browserCanvas, this.world.mapDef, this.world.grid, { textures: this.textures });
    this.sceneBuild = build;
    this.bgTexture = new THREE.CanvasTexture(build.canvas as unknown as HTMLCanvasElement);
    this.bgTexture.colorSpace = THREE.SRGBColorSpace;
    this.bgTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.bgTexture.magFilter = THREE.LinearFilter;
    this.bgTexture.generateMipmaps = true;
    this.bgTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const geo = new THREE.PlaneGeometry(build.width, build.height);
    const mat = new THREE.MeshBasicMaterial({ map: this.bgTexture });
    this.bgMesh = new THREE.Mesh(geo, mat);
    // place so that art-local pixel (0,0) maps onto iso world origin
    this.bgMesh.position.set(-build.originX + build.width / 2, build.originY - build.height / 2, -500);
    this.bgMesh.renderOrder = -100;
    this.worldRoot.add(this.bgMesh);

    // fog canvas at map resolution (1 px per tile) scaled up smoothly
    const fw = build.width;
    const fh = build.height;
    this.fogCanvas = browserCanvas(Math.ceil(fw / 4), Math.ceil(fh / 4));
    this.fogTexture.dispose();
    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas as unknown as HTMLCanvasElement);
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.magFilter = THREE.LinearFilter;
    (this.fogMesh.material as THREE.MeshBasicMaterial).map = this.fogTexture;
    (this.fogMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.fogMesh.scale.set(fw, fh, 1);
    this.fogMesh.position.set(-build.originX + fw / 2, build.originY - fh / 2, 500);
    this.revealed.clear();

    // baked light glows become flickering additive sprites
    for (const l of build.lights) {
      const p = worldToScreen(l.x, l.y);
      const glowTex = this.glowFor(l.color);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
      );
      const size = l.radius * TILE_W * 1.5;
      mesh.scale.set(size, size * 0.7, 1);
      mesh.position.set(p.x, -p.y + (l.lift ?? 10), 400);
      mesh.renderOrder = 900;
      mesh.userData.flicker = l.flicker ?? 0.25;
      mesh.userData.baseOpacity = 0.42 * l.intensity;
      mesh.userData.phase = Math.random() * 10;
      this.lightGlows.push(mesh);
      this.scene.add(mesh);
    }

    // centre camera on the party
    const lead = this.world.aliveParty()[0] ?? this.world.party[0];
    if (lead) {
      const p = worldToScreen(lead.x, lead.y);
      this.camX = p.x;
      this.camY = -p.y;
    }
    this.fogTexture.needsUpdate = true;
    this.paintFog(true);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height, false);
    this.applyProjection();
  }

  private applyProjection(): void {
    const aspect = this.width / Math.max(1, this.height);
    const viewH = this.height / this.zoom;
    const viewW = viewH * aspect;
    this.camera.left = -viewW / 2;
    this.camera.right = viewW / 2;
    this.camera.top = viewH / 2;
    this.camera.bottom = -viewH / 2;
    this.camera.updateProjectionMatrix();
  }

  setZoom(z: number): void {
    this.targetZoom = Math.max(0.55, Math.min(2.2, z));
  }

  /* -------------------------------------------------------------- interactions */

  /** Convert canvas client coords to world tile coords. */
  pickWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * this.width;
    const ny = ((clientY - rect.top) / rect.height) * this.height;
    // screen px relative to camera centre
    const sx = (nx - this.width / 2) / this.zoom + this.camX;
    const sy = (ny - this.height / 2) / this.zoom + this.camY;
    const w = screenToWorld(sx, -sy);
    return { x: w.x, y: w.y };
  }

  pickTile(clientX: number, clientY: number): { x: number; y: number } {
    const w = this.pickWorld(clientX, clientY);
    return { x: Math.round(w.x), y: Math.round(w.y) };
  }

  setHovered(tile: { x: number; y: number } | null): void {
    this.hovered = tile;
  }

  centreOn(worldX: number, worldY: number): void {
    const p = worldToScreen(worldX, worldY);
    this.camX = p.x;
    this.camY = -p.y;
  }

  panBy(dx: number, dy: number): void {
    this.camX += dx / this.zoom;
    this.camY += dy / this.zoom;
    this.clampCamera();
  }

  private clampCamera(): void {
    const b = this.sceneBuild;
    if (!b) return;
    const halfW = this.width / (2 * this.zoom);
    const halfH = this.height / (2 * this.zoom);
    const minX = -b.originX + halfW * 0.25;
    const maxX = -b.originX + b.width - halfW * 0.25;
    const minY = b.originY - b.height + halfH * 0.25;
    const maxY = b.originY - halfH * 0.25;
    this.camX = Math.max(Math.min(minX, maxX), Math.min(Math.max(minX, maxX), this.camX));
    this.camY = Math.max(Math.min(minY, maxY), Math.min(Math.max(minY, maxY), this.camY));
  }

  /* ------------------------------------------------------------------ sprites */

  private glowFor(color: string): THREE.Texture {
    const cached = this.glowCache.get(color);
    if (cached) return cached;
    const canvas = glowTexture(browserCanvas, color, 128);
    const tex = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.glowCache.set(color, tex);
    return tex;
  }

  private spriteTexture(model: string, bucket: number, frame: string): THREE.Texture {
    const monster = isMonsterModel(model);
    const key = `${spriteKey(model, bucket, frame)}`;
    const hit = this.textureCache.get(key);
    if (hit) return hit;
    const scale = monster ? 1.15 : 1;
    const canvas = paintSprite(browserCanvas, model, monster, (bucket * Math.PI) / 4, frame, scale);
    const tex = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.textureCache.set(key, tex);
    return tex;
  }

  /** Paint a portrait for the HUD; returns a data URL. */
  portraitDataUrl(model: string, size = 128): string {
    const canvas = browserCanvas(size, size);
    const ctx = canvas.getContext("2d");
    drawPortrait(ctx, model, size);
    return (canvas as unknown as HTMLCanvasElement).toDataURL("image/png");
  }

  /* ------------------------------------------------------------------- frame */

  render(dtOverride?: number): void {
    const dt = dtOverride ?? Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum > 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 10);
    this.applyProjection();
    this.camera.position.set(this.camX, this.camY, 100);
    this.camera.updateMatrixWorld();

    this.syncCreatures(dt);
    this.syncEffects(dt);
    this.syncGlows();
    this.updateFog();
    this.updateHoverAndPath();

    this.renderer.render(this.scene, this.camera);
  }

  private syncCreatures(dt: number): void {
    const seen = new Set<string>();
    for (const c of this.world.allCreatures()) {
      if (c.hidden) continue;
      seen.add(c.id);
      let mesh = this.creatureMeshes.get(c.id);
      const bucket = this.bucketOf(c);
      const frame = this.frameOf(c);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, alphaTest: 0.02 }),
        );
        mesh.renderOrder = 10;
        this.worldRoot.add(mesh);
        this.creatureMeshes.set(c.id, mesh);
      }
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const tex = this.spriteTexture(c.model, bucket, frame);
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      const monster = isMonsterModel(c.model);
      const h = monster ? 150 : 168;
      const w = (h / 200) * 160;
      mesh.scale.set(w * (c.radius / 0.34) ** 0.15, h, 1);
      const p = worldToScreen(c.x, c.y);
      mesh.position.set(p.x, -p.y + h * 0.42, 20 + (c.x + c.y) * 0.4);
      mesh.renderOrder = 10 + Math.round((c.x + c.y) * 4);
      // tint: damage flash, dead fade, party highlight
      const mat2 = mat as THREE.MeshBasicMaterial & { color: THREE.Color };
      if (c.flash && c.flash > 0) mat2.color.setRGB(1, 0.62, 0.55);
      else if (c.dead) mat2.color.setRGB(0.55, 0.52, 0.5);
      else if (this.world.selection.has(c.id)) mat2.color.setRGB(1.08, 1.04, 0.9);
      else mat2.color.setRGB(1, 1, 1);
      mat.opacity = c.dead ? 0.75 : 1;
      if (c.dead) mesh.rotation.z = Math.PI / 2.3, (mesh.position.y = -p.y + 18);
      else mesh.rotation.z = 0;
    }
    // remove stale
    for (const [id, mesh] of this.creatureMeshes) {
      if (!seen.has(id)) {
        this.worldRoot.remove(mesh);
        mesh.geometry.dispose();
        this.creatureMeshes.delete(id);
      }
    }
    void dt;
  }

  private bucketOf(c: Creature): number {
    const a = ((c.facing % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return Math.round(a / (Math.PI / 4)) % 8;
  }

  private frameOf(c: Creature): string {
    if (c.dead) return "idle";
    if (c.action?.type === "attack") return "attack";
    if (c.action?.type === "cast") return "cast";
    if (c.path && c.path.length) return "walk";
    return "idle";
  }

  /* ----------------------------------------------------------------- effects */

  spawnHit(x: number, y: number, color = "#ff8a5a", count = 8): void {
    for (let i = 0; i < count; i++) {
      const mesh = this.acquireFx();
      const tex = this.glowFor(color);
      (mesh.material as THREE.MeshBasicMaterial).map = tex;
      (mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
      const p = worldToScreen(x, y);
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      mesh.position.set(p.x, -p.y + 60 + Math.random() * 40, 300);
      const scale = 8 + Math.random() * 10;
      mesh.scale.set(scale, scale, 1);
      this.fxAlive.push({
        mesh,
        life: 0.5 + Math.random() * 0.25,
        maxLife: 0.75,
        vx: Math.cos(a) * sp,
        vy: -Math.sin(a) * sp * 0.6 - 40,
        vz: 0,
        grow: 18,
        kind: "hit",
      });
    }
  }

  spawnAura(x: number, y: number, color: string, radius: number, duration = 0.8): void {
    const mesh = this.acquireFx();
    const tex = this.glowFor(color);
    (mesh.material as THREE.MeshBasicMaterial).map = tex;
    (mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
    const p = worldToScreen(x, y);
    const size = radius * TILE_W;
    mesh.position.set(p.x, -p.y, 280);
    mesh.scale.set(size, size * 0.6, 1);
    this.fxAlive.push({ mesh, life: duration, maxLife: duration, vx: 0, vy: 0, vz: 0, grow: -size * 0.2, kind: "aura" });
  }

  spawnProjectile(fromX: number, fromY: number, toX: number, toY: number, color: string, duration = 0.35): void {
    const mesh = this.acquireFx();
    const tex = this.glowFor(color);
    (mesh.material as THREE.MeshBasicMaterial).map = tex;
    (mesh.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
    const a = worldToScreen(fromX, fromY);
    const b = worldToScreen(toX, toY);
    mesh.position.set(a.x, -a.y + 52, 300);
    mesh.scale.set(16, 16, 1);
    this.fxAlive.push({
      mesh,
      life: duration,
      maxLife: duration,
      vx: (b.x - a.x) / duration,
      vy: (-b.y - -a.y) / duration,
      vz: 0,
      grow: 0,
      kind: "projectile",
    });
  }

  spawnText(x: number, y: number, text: string, color: string): void {
    const key = `${text}|${color}`;
    let tex = this.textMeshes.get(key);
    if (!tex) {
      const c = browserCanvas(192, 64);
      const ctx = c.getContext("2d");
      ctx.font = "bold 34px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.strokeText(text, 96, 32);
      ctx.fillStyle = color;
      ctx.fillText(text, 96, 32);
      tex = new THREE.CanvasTexture(c as unknown as HTMLCanvasElement);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.textMeshes.set(key, tex);
    }
    const mesh = this.acquireFx();
    (mesh.material as THREE.MeshBasicMaterial).map = tex;
    (mesh.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending;
    const p = worldToScreen(x, y);
    mesh.position.set(p.x, -p.y + 96, 320);
    mesh.scale.set(96, 32, 1);
    this.fxAlive.push({ mesh, life: 1.1, maxLife: 1.1, vx: 0, vy: -34, vz: 0, grow: 0, kind: "text" });
  }

  flashScreen(color: string, strength = 0.5): void {
    const el = document.getElementById("screen-flash");
    if (!el) return;
    el.style.background = color;
    el.style.opacity = String(strength);
    el.animate([{ opacity: strength }, { opacity: 0 }], { duration: 420, easing: "ease-out" });
  }

  private acquireFx(): THREE.Mesh {
    const mesh = this.fxPool.pop();
    if (mesh) {
      mesh.visible = true;
      return mesh;
    }
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    m.renderOrder = 500;
    this.scene.add(m);
    return m;
  }

  private syncEffects(dt: number): void {
    for (let i = this.fxAlive.length - 1; i >= 0; i--) {
      const fx = this.fxAlive[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.mesh.visible = false;
        this.fxPool.push(fx.mesh);
        this.fxAlive.splice(i, 1);
        continue;
      }
      fx.mesh.position.x += fx.vx * dt;
      if (fx.kind === "projectile") fx.mesh.position.y += fx.vy * dt;
      else {
        fx.mesh.position.y += fx.vy * dt;
        fx.vy -= 60 * dt;
      }
      if (fx.grow !== 0) {
        const s = fx.grow * dt;
        fx.mesh.scale.x += s;
        fx.mesh.scale.y += s * (fx.kind === "aura" ? 0.6 : 1);
      }
      const t = fx.life / fx.maxLife;
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = fx.kind === "text" ? Math.min(1, t * 2) : Math.min(1, t * 1.6);
    }
  }

  private syncGlows(): void {
    for (const g of this.lightGlows) {
      const flick = 1 + Math.sin(this.elapsed * 9 + g.userData.phase) * 0.12 + Math.sin(this.elapsed * 23 + g.userData.phase * 2) * 0.06;
      (g.material as THREE.MeshBasicMaterial).opacity = g.userData.baseOpacity * flick;
      g.scale.x *= 1;
    }
  }

  /* ------------------------------------------------------------- selection UI */

  private buildSelectionBox(): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(1, 1, 0),
      new THREE.Vector3(1, 1, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    this.selectionBox = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x9fe0a0, transparent: true, opacity: 0.9, depthTest: false }),
    );
    this.selectionBox.visible = false;
    this.selectionBox.renderOrder = 2000;
    this.scene.add(this.selectionBox);
  }

  setSelectionBox(ax: number, ay: number, bx: number, by: number): void {
    if (!this.selectionBox) return;
    if (ax === bx && ay === by) {
      this.selectionBox.visible = false;
      return;
    }
    this.selectionBox.visible = true;
    this.selectionBox.position.set(Math.min(ax, bx), Math.min(ay, by), 400);
    this.selectionBox.scale.set(Math.abs(bx - ax), Math.abs(by - ay), 1);
  }

  updateHoverAndPath(): void {
    // reuse pooled rings: first for hover, then for each selected creature
    let idx = 0;
    const ring = (sx: number, sy: number, color: number, scale: number) => {
      let mesh = this.rings[idx];
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.5, 24),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false }),
        );
        mesh.renderOrder = 800;
        this.scene.add(mesh);
        this.rings[idx] = mesh;
      }
      mesh.visible = true;
      mesh.position.set(sx, sy, 300);
      mesh.scale.set(scale * 64, scale * 32, 1);
      (mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      idx++;
    };
    if (this.hovered) {
      const t = this.world.grid.tile(this.hovered.x, this.hovered.y);
      const walkable = t !== TILE.wall && t !== TILE.wallAlt && t !== TILE.rock && t !== TILE.water && t !== TILE.tree;
      const p = worldToScreen(this.hovered.x, this.hovered.y);
      ring(p.x, -p.y - 8, walkable ? 0x8fd7a0 : 0xd07070, 1);
    }
    for (const c of this.world.party) {
      if (!this.world.selection.has(c.id) || c.dead) continue;
      const p = worldToScreen(c.x, c.y);
      ring(p.x, -p.y - 4, 0x9fe07a, 0.85);
    }
    for (let i = idx; i < this.rings.length; i++) this.rings[i].visible = false;

    // path markers for the lead selected creature
    const lead = this.world.selected()[0];
    const path = lead?.path ?? [];
    const wanted = Math.min(14, path.length);
    for (let i = 0; i < wanted; i++) {
      let dot = this.pathDots[i];
      if (!dot) {
        dot = new THREE.Mesh(
          new THREE.CircleGeometry(3.2, 8),
          new THREE.MeshBasicMaterial({ color: 0xcfe8b0, transparent: true, opacity: 0.55, depthTest: false }),
        );
        dot.renderOrder = 700;
        this.scene.add(dot);
        this.pathDots[i] = dot;
      }
      const p = worldToScreen(path[i].x, path[i].y);
      dot.visible = true;
      dot.position.set(p.x, -p.y - 2, 290);
    }
    for (let i = wanted; i < this.pathDots.length; i++) this.pathDots[i].visible = false;
  }

  /* ------------------------------------------------------------- fog of war */

  private updateFog(force = false): void {
    if (this.fogDisabled) return;
    const tile = Math.round(this.world.time * 4);
    if (!force && tile === this.lastFogUpdate) return;
    this.lastFogUpdate = tile;
    this.paintFog(force);
  }

  /** Reveal the whole area (title screen, cutscene shots). */
  clearFog(): void {
    const b = this.sceneBuild;
    if (!b) return;
    const ctx = this.fogCanvas.getContext("2d");
    ctx.clearRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);
    this.fogTexture.needsUpdate = true;
    this.fogDisabled = true;
  }

  private fogDisabled = false;

  private paintFog(full = false): void {
    if (this.fogDisabled) return;
    const b = this.sceneBuild;
    if (!b) return;
    const ctx = this.fogCanvas.getContext("2d");
    const w = this.fogCanvas.width;
    const h = this.fogCanvas.height;
    const scale = w / b.width;
    if (full) {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(2,3,6,0.96)";
      ctx.fillRect(0, 0, w, h);
      this.revealed.clear();
    }
    // reveal around each party member
    const party = this.world.aliveParty();
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    for (const p of party) {
      const s = worldToScreen(p.x, p.y);
      const sx = (b.originX + s.x) * scale;
      const sy = (b.originY + s.y) * scale;
      const r = 9 * TILE_W * 0.5 * scale;
      const g = ctx.createRadialGradient(sx, sy, r * 0.25, sx, sy, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.6, "rgba(0,0,0,0.92)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      // remember revealed tiles for the minimap
      for (let dy = -8; dy <= 8; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          const tx = Math.round(p.x) + dx;
          const ty = Math.round(p.y) + dy;
          if (dx * dx + dy * dy > 64) continue;
          if (!this.world.grid.inside(tx, ty)) continue;
          if (!hasLineOfSight(this.world.grid, p.x, p.y, tx, ty)) continue;
          this.revealed.add(ty * this.world.grid.w + tx);
        }
      }
    }
    ctx.restore();
    // explored-but-not-visible areas are dimmed rather than black
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.0;
    ctx.restore();
    this.fogTexture.needsUpdate = true;
  }

  revealedTiles(): Set<number> {
    return this.revealed;
  }

  /** Highlight a tile with a coloured diamond (used by quest markers). */
  pulseAt(x: number, y: number, color = 0xffd060): void {
    this.spawnAura(x, y, `#${color.toString(16).padStart(6, "0")}`, 1.4, 0.7);
  }

  dispose(): void {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    this.renderer.dispose();
    for (const t of this.textureCache.values()) t.dispose();
    for (const t of this.glowCache.values()) t.dispose();
    for (const t of this.textMeshes.values()) t.dispose();
  }
}
