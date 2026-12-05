/**
 * Headless visual prototyping harness (development only).
 *
 * Renders a three.js scene with a software WebGL context (headless-gl) and
 * composites UI layers with node-canvas so art direction can be checked without
 * a browser. This file is never bundled into the game.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import gl_pkg from "gl";
import { createCanvas } from "canvas";
import * as THREE from "three";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../../tools/dev/out");
fs.mkdirSync(OUT, { recursive: true });

const W = 1280;
const H = 720;

function makeRenderer() {
  const canvas = { width: W, height: H, addEventListener() {}, removeEventListener() {}, getContext: () => null, style: {} };
  const ctx = gl_pkg(W, H, { preserveDrawingBuffer: true });
  if (!ctx) throw new Error("no gl context");
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    context: ctx,
    antialias: true,
    alpha: false,
  });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  return renderer;
}

function readPixels(renderer) {
  const gl = renderer.getContext();
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const c = createCanvas(W, H);
  const cx = c.getContext("2d");
  const img = cx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const src = (H - 1 - y) * W * 4;
    img.data.set(px.subarray(src, src + W * 4), y * W * 4);
  }
  cx.putImageData(img, 0, 0);
  return c;
}

/* ---------------------------------------------------------------- textures */
function noiseCanvas(size, draw) {
  const c = createCanvas(size, size);
  const cx = c.getContext("2d");
  draw(cx, size);
  return c;
}
function makeFloorTexture() {
  const c = noiseCanvas(512, (cx, s) => {
    cx.fillStyle = "#3d3830";
    cx.fillRect(0, 0, s, s);
    // stone slabs
    const n = 4;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = 40 + Math.random() * 22;
        cx.fillStyle = `rgb(${v + 14},${v + 10},${v})`;
        cx.fillRect(i * (s / n) + 3, j * (s / n) + 3, s / n - 6, s / n - 6);
      }
    }
    // speckle
    for (let i = 0; i < 9000; i++) {
      const a = Math.random() * 0.09;
      cx.fillStyle = Math.random() > 0.5 ? `rgba(255,240,210,${a})` : `rgba(0,0,0,${a})`;
      cx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeWallTexture() {
  const c = noiseCanvas(512, (cx, s) => {
    cx.fillStyle = "#4a4038";
    cx.fillRect(0, 0, s, s);
    const rows = 8;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 32;
      for (let x = -64; x < s; x += 64) {
        const v = 46 + Math.random() * 18;
        cx.fillStyle = `rgb(${v + 18},${v + 10},${v})`;
        cx.fillRect(x + off + 2, r * rh + 2, 60, rh - 4);
      }
    }
    for (let i = 0; i < 6000; i++) {
      cx.fillStyle = `rgba(0,0,0,${Math.random() * 0.10})`;
      cx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeCharacterTexture() {
  const c = createCanvas(256, 512);
  const cx = c.getContext("2d");
  cx.clearRect(0, 0, 256, 512);
  // shadow blob
  cx.fillStyle = "rgba(0,0,0,0.35)";
  cx.beginPath();
  cx.ellipse(128, 486, 62, 20, 0, 0, Math.PI * 2);
  cx.fill();
  // cloak
  const g = cx.createLinearGradient(0, 150, 0, 460);
  g.addColorStop(0, "#6b4a8c");
  g.addColorStop(1, "#2c1d3d");
  cx.fillStyle = g;
  cx.beginPath();
  cx.moveTo(128, 150);
  cx.bezierCurveTo(60, 210, 62, 380, 52, 470);
  cx.bezierCurveTo(110, 490, 146, 490, 204, 470);
  cx.bezierCurveTo(194, 380, 196, 210, 128, 150);
  cx.fill();
  // body / tunic
  cx.fillStyle = "#7b6b52";
  cx.beginPath();
  cx.moveTo(100, 190);
  cx.lineTo(156, 190);
  cx.lineTo(160, 330);
  cx.lineTo(96, 330);
  cx.closePath();
  cx.fill();
  // head
  cx.fillStyle = "#c89b74";
  cx.beginPath();
  cx.ellipse(128, 130, 30, 36, 0, 0, Math.PI * 2);
  cx.fill();
  // hood/hair
  cx.fillStyle = "#3a2c22";
  cx.beginPath();
  cx.ellipse(128, 116, 34, 30, 0, Math.PI, Math.PI * 2);
  cx.fill();
  cx.fillRect(94, 112, 68, 18);
  // sword
  cx.strokeStyle = "#b8c4d0";
  cx.lineWidth = 5;
  cx.beginPath();
  cx.moveTo(196, 300);
  cx.lineTo(214, 120);
  cx.stroke();
  cx.strokeStyle = "#6d4c2f";
  cx.lineWidth = 9;
  cx.beginPath();
  cx.moveTo(188, 306);
  cx.lineTo(200, 288);
  cx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ scene */
function buildRoom(scene) {
  const floorTex = makeFloorTexture();
  const wallTex = makeWallTexture();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95, metalness: 0.02 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0 });
  const side = new THREE.Mesh(new THREE.BoxGeometry(1, 13, 40), wallMat);
  side.position.set(-14, 6.5, 0);
  scene.add(side);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1, 13, 40), wallMat);
  back.position.set(0, 6.5, -14);
  back.rotation.y = Math.PI / 2;
  scene.add(back);

  // arches (torii inspired)
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a2a20, roughness: 0.7 });
  for (const [x, z] of [
    [-6, -6],
    [0, -12],
  ]) {
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8, 0.9), wood);
    left.position.set(x - 3.2, 4, z);
    scene.add(left);
    const right = left.clone();
    right.position.x = x + 3.2;
    scene.add(right);
    const top = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1, 1.2), wood);
    top.position.set(x, 8.4, z);
    scene.add(top);
  }

  // hanging lantern lights (point lights + emissive spheres)
  for (const [x, z] of [
    [-8, 2],
    [5, -8],
  ]) {
    const lamp = new THREE.PointLight(0xffb066, 60, 40, 2);
    lamp.position.set(x, 5.2, z);
    scene.add(lamp);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3c, emissiveIntensity: 4 }),
    );
    orb.position.copy(lamp.position);
    scene.add(orb);
  }

  // moonlight from a doorway
  scene.add(new THREE.HemisphereLight(0x9fb8dd, 0x2a2420, 0.55));
  const moon = new THREE.DirectionalLight(0xa8c0ff, 1.6);
  moon.position.set(-10, 14, 10);
  scene.add(moon);
}

function makeRoundRectGeometry(w, h, d, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function isoCamera(target = new THREE.Vector3(0, 3, 0)) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const viewH = 26;
  const aspect = W / H;
  cam.left = (-viewH * aspect) / 2;
  cam.right = (viewH * aspect) / 2;
  cam.top = viewH / 2;
  cam.bottom = -viewH / 2;
  cam.position.set(15, 15, 15);
  cam.lookAt(target);
  cam.updateProjectionMatrix();
  return cam;
}

function main() {
  const renderer = makeRenderer();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e13);
  scene.fog = new THREE.Fog(0x0b0e13, 40, 90);

  const cam = isoCamera();
  buildRoom(scene);

  // characters
  const charTex = makeCharacterTexture();
  const chars = [
    [-2, 2, "hero"],
    [2, 1, "companion"],
  ];
  for (const [x, z] of chars) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 4.8),
      new THREE.MeshBasicMaterial({ map: charTex, transparent: true, depthWrite: false }),
    );
    m.position.set(x, 2.4, z);
    m.userData.billboard = true;
    scene.add(m);
  }

  // physical dice resting on the floor
  const diceMat = new THREE.MeshStandardMaterial({
    color: 0xf3ead3,
    roughness: 0.45,
    metalness: 0,
    emissive: 0x2a1d0c,
    emissiveIntensity: 0.25,
  });
  const dice = [];
  const spots = [
    [-1.1, 0.6, 0.5],
    [-0.4, 0.75, -0.2],
  ];
  for (const [x, z, rot] of spots) {
    const d = new THREE.Mesh(makeRoundRectGeometry(0.44, 0.44, 0.44, 0.07), diceMat);
    d.position.set(x, 0.22, z);
    d.rotation.set(Math.PI / 2, 0, rot);
    scene.add(d);
    dice.push(d);
  }
  // dice roll area ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.12, 48),
    new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(-0.8, 0.02, 0.2);
  scene.add(ring);

  renderer.render(scene, cam);
  const base = readPixels(renderer);

  // --------- UI layer over the 3D frame ----------
  const ctx = base.getContext("2d");
  // letterbox vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.75)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // project dice to screen and paint dice faces
  const m = new THREE.Matrix4();
  function project(v) {
    const p = v.clone().project(cam);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  }
  const up = new THREE.Vector3(0, 0.23, 0);
  dice.forEach((d, i) => {
    const center = project(d.position.clone().add(up));
    const edge = project(d.position.clone().add(up).add(new THREE.Vector3(0.24, 0, 0)));
    const r = Math.abs(edge.x - center.x);
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(6, 8, r * 1.25, r * 1.0, 0, 0, Math.PI * 2);
    ctx.fill();
    // die body
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, "#fffaf0");
    grad.addColorStop(1, "#d9c9a8");
    ctx.fillStyle = grad;
    roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.28);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(90,60,30,0.65)";
    ctx.stroke();
    // pips
    const faces = [5, 3];
    drawPips(ctx, faces[i], r);
    ctx.restore();
  });

  // nameplate above hero
  const hero = project(new THREE.Vector3(-2, 5.6, 2));
  ctx.font = "600 15px system-ui, sans-serif";
  const label = "ILDRIN  ·  18/24";
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = "rgba(8,10,14,0.72)";
  roundRect(ctx, hero.x - tw / 2 - 10, hero.y - 16, tw + 20, 24, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,170,90,0.35)";
  ctx.stroke();
  ctx.fillStyle = "#f2e4c8";
  ctx.fillText(label, hero.x - tw / 2, hero.y + 1);

  // dialogue bar placeholder
  gradBar(ctx, 80, H - 150, W - 160, 108);

  fs.writeFileSync(path.join(OUT, "proto-iso.png"), base.toBuffer("image/png"));
  console.log("wrote proto-iso.png");
}

function gradBar(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "rgba(20,16,14,0.86)");
  g.addColorStop(1, "rgba(10,8,8,0.94)");
  ctx.fillStyle = g;
  ctx.strokeStyle = "rgba(210,170,110,0.5)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e8d7b4";
  ctx.font = "italic 20px Georgia, serif";
  ctx.fillText("The salt wind carries whispers of the Hollow Gate. We should move before dusk.", x + 22, y + 40);
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillStyle = "rgba(220,200,170,0.6)";
  ctx.fillText("1. \"Then we move.\"    2. \"Not yet — I want to hear the whispers.\"", x + 22, y + 76);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPips(ctx, n, r) {
  const o = r * 0.48;
  const layout = {
    1: [[0, 0]],
    2: [[-o, -o], [o, o]],
    3: [[-o, -o], [0, 0], [o, o]],
    4: [[-o, -o], [o, -o], [-o, o], [o, o]],
    5: [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
    6: [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]],
  }[n];
  ctx.fillStyle = "#2a1a10";
  for (const [x, y] of layout) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
}

main();
