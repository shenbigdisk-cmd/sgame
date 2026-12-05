/**
 * Procedural props: furniture, doors, altars, market stalls, corpses.
 *
 * Props are painted in the same 3/4 projection as characters: the footprint
 * sits on the ground and the object rises up-screen. Each prop returns its
 * approximate footprint radius so the renderer can sort depth correctly.
 */
import type { CanvasContext2DLike } from "./textures";

export interface PropRequest {
  variant: string;
  /** 1 = human height. */
  scale?: number;
  /** 0..1, for open doors and lit braziers. */
  state?: number;
  /** Facing for doors and signs. */
  facing?: number;
  /** Tint for banners etc. */
  color?: string;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function box(
  ctx: CanvasContext2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  d: number,
  top: string,
  left: string,
  right: string,
) {
  // top
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + d, y - h - d * 0.5);
  ctx.lineTo(x + d + w, y - h - d * 0.5);
  ctx.lineTo(x + w, y - h);
  ctx.closePath();
  ctx.fillStyle = top;
  ctx.fill();
  // left face
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = left;
  ctx.fill();
  // right face
  ctx.beginPath();
  ctx.moveTo(x + w, y - h);
  ctx.lineTo(x + w + d, y - h - d * 0.5);
  ctx.lineTo(x + w + d, y - d * 0.5);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fillStyle = right;
  ctx.fill();
}

function groundShadow(ctx: CanvasContext2DLike, rx: number, ry: number) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, "rgba(0,0,0,0.5)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.scale(1, ry / rx);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function woodPalette(dark = false) {
  return dark
    ? { top: "#6a4a2c", left: "#4a3220", right: "#33220f" }
    : { top: "#a07444", left: "#7a5230", right: "#5a3a1e" };
}

function metalPalette() {
  return { top: "#b8c0cc", left: "#8a929e", right: "#5a626e" };
}

export function drawProp(ctx: CanvasContext2DLike, req: PropRequest): void {
  const s = req.scale ?? 1;
  ctx.save();
  ctx.scale(s, s);
  const v = req.variant;
  switch (v) {
    case "barrel": {
      groundShadow(ctx, 26, 10);
      const g = ctx.createLinearGradient(-22, 0, 22, 0);
      g.addColorStop(0, "#5a3a20");
      g.addColorStop(0.35, "#9a6a3c");
      g.addColorStop(1, "#3e2814");
      ctx.beginPath();
      ctx.moveTo(-20, -6);
      ctx.quadraticCurveTo(-26, -40, -20, -74);
      ctx.quadraticCurveTo(0, -84, 20, -74);
      ctx.quadraticCurveTo(26, -40, 20, -6);
      ctx.quadraticCurveTo(0, 4, -20, -6);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(20,12,6,0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
      // hoops
      ctx.strokeStyle = "#3a3a42";
      ctx.lineWidth = 4;
      for (const hy of [-64, -40, -16]) {
        ctx.beginPath();
        ctx.ellipse(0, hy, 21, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // top
      ctx.beginPath();
      ctx.ellipse(0, -76, 20, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#6a4a2c";
      ctx.fill();
      ctx.strokeStyle = "rgba(20,12,6,0.6)";
      ctx.stroke();
      break;
    }
    case "crate": {
      groundShadow(ctx, 26, 10);
      box(ctx, -22, -2, 40, 44, 14, "#a07444", "#7a5230", "#52401f");
      ctx.strokeStyle = "rgba(30,20,10,0.5)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-20, -40 + i * 12);
        ctx.lineTo(16, -40 + i * 12);
        ctx.stroke();
      }
      break;
    }
    case "chest":
    case "reliquary":
    case "tomb": {
      groundShadow(ctx, 34, 12);
      const stone = v === "tomb";
      const rel = v === "reliquary";
      const body = stone
        ? { top: "#8a8c90", left: "#6a6c72", right: "#484a50" }
        : rel
          ? { top: "#d8b74a", left: "#b08a2a", right: "#7a5c14" }
          : { top: "#8a5a2c", left: "#5a3a1c", right: "#3a220e" };
      box(ctx, -28, -2, 50, 30, 16, body.top, body.left, body.right);
      // lid
      ctx.beginPath();
      ctx.moveTo(-30, -34);
      ctx.lineTo(-16, -44);
      ctx.lineTo(38, -44);
      ctx.lineTo(24, -34);
      ctx.closePath();
      ctx.fillStyle = rel ? "#e8c860" : stone ? "#a0a2a6" : "#a06c34";
      ctx.fill();
      // banding
      ctx.strokeStyle = rel ? "#7a5c14" : "#3a3a42";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.lineTo(-18, -26);
      ctx.moveTo(18, -2);
      ctx.lineTo(18, -26);
      ctx.stroke();
      // lock
      ctx.fillStyle = "#c8a44e";
      ctx.fillRect(-5, -24, 10, 12);
      ctx.fillStyle = "#2a1a0a";
      ctx.fillRect(-2, -20, 4, 5);
      break;
    }
    case "table": {
      groundShadow(ctx, 48, 14);
      const w = woodPalette();
      // legs
      for (const [lx, ly] of [
        [-34, -4],
        [30, -4],
        [-26, -34],
        [22, -34],
      ]) {
        ctx.fillStyle = "#4a3220";
        ctx.fillRect(lx, ly - 4, 6, 20);
      }
      box(ctx, -40, -30, 76, 10, 14, w.top, w.left, w.right);
      // bowl and candle on top
      ctx.beginPath();
      ctx.ellipse(-14, -46, 10, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#8a8478";
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.ellipse(-14, -46, 8, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // candle
      ctx.fillStyle = "#e8dcc0";
      ctx.fillRect(16, -58, 5, 12);
      const fg = ctx.createRadialGradient(18, -63, 0, 18, -63, 12);
      fg.addColorStop(0, "rgba(255,220,140,0.95)");
      fg.addColorStop(0.4, "rgba(255,160,60,0.5)");
      fg.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(18, -63, 12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "chair":
    case "stool": {
      groundShadow(ctx, 22, 8);
      const w = woodPalette(true);
      const h = v === "chair" ? 40 : 30;
      for (const lx of [-12, 8]) {
        ctx.fillStyle = "#3a2412";
        ctx.fillRect(lx, -h + 4, 5, h - 4);
      }
      box(ctx, -16, -h + 10, 30, 6, 8, w.top, w.left, w.right);
      if (v === "chair") {
        ctx.fillStyle = "#5a3a1e";
        ctx.fillRect(-16, -h - 26, 5, 30);
        ctx.fillRect(-16, -h - 26, 28, 5);
      }
      break;
    }
    case "well":
    case "fountain": {
      groundShadow(ctx, 64, 22);
      // stone basin
      ctx.beginPath();
      ctx.ellipse(0, -10, 54, 20, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#6a6c72";
      ctx.fill();
      ctx.strokeStyle = "#3a3c42";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -16, 46, 16, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#2a4a56";
      ctx.fill();
      // crenellations
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = "#7a7c82";
        ctx.fillRect(Math.cos(a) * 50 - 4, -14 + Math.sin(a) * 18 - 7, 9, 9);
      }
      if (v === "well") {
        // post and roof
        ctx.fillStyle = "#5a3a1e";
        ctx.fillRect(-38, -96, 6, 80);
        ctx.fillRect(32, -96, 6, 80);
        ctx.fillStyle = "#7a3a28";
        ctx.beginPath();
        ctx.moveTo(-48, -96);
        ctx.lineTo(0, -128);
        ctx.lineTo(48, -96);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#3a1c12";
        ctx.lineWidth = 2;
        ctx.stroke();
        // bucket
        ctx.strokeStyle = "#a08050";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -96);
        ctx.lineTo(0, -66);
        ctx.stroke();
        ctx.fillStyle = "#5a3a20";
        ctx.beginPath();
        ctx.moveTo(-8, -66);
        ctx.lineTo(8, -66);
        ctx.lineTo(6, -50);
        ctx.lineTo(-6, -50);
        ctx.closePath();
        ctx.fill();
      } else {
        // statue
        ctx.fillStyle = "#8a8c94";
        ctx.beginPath();
        ctx.moveTo(-10, -16);
        ctx.lineTo(10, -16);
        ctx.lineTo(8, -70);
        ctx.lineTo(-8, -70);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -80, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#a8aab0";
        ctx.beginPath();
        ctx.moveTo(-12, -86);
        ctx.quadraticCurveTo(-30, -100, -24, -78);
        ctx.quadraticCurveTo(-16, -86, -12, -86);
        ctx.fill();
        // water jet
        ctx.strokeStyle = "rgba(160,220,240,0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(8, -74);
        ctx.quadraticCurveTo(24, -60, 22, -30);
        ctx.stroke();
      }
      break;
    }
    case "stall": {
      groundShadow(ctx, 60, 18);
      const w = woodPalette();
      for (const lx of [-46, 38]) {
        ctx.fillStyle = "#4a3220";
        ctx.fillRect(lx, -84, 7, 82);
      }
      box(ctx, -50, -30, 90, 8, 12, w.top, w.left, w.right);
      // striped awning
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-58, -88);
      ctx.lineTo(52, -88);
      ctx.lineTo(62, -66);
      ctx.lineTo(-66, -66);
      ctx.closePath();
      ctx.fillStyle = "#8a2a2a";
      ctx.fill();
      ctx.clip();
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? "#c8a44e" : "#e8dcc0";
        ctx.fillRect(-70 + i * 18, -90, 9, 30);
      }
      ctx.restore();
      ctx.strokeStyle = "rgba(20,10,8,0.6)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-58, -88, 110, 0.1);
      // wares
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = ["#c8642a", "#8ab04a", "#d8b74a", "#8a5a2c", "#a04a3a"][i];
        ctx.beginPath();
        ctx.ellipse(-36 + i * 18, -34, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "shrine":
    case "niche": {
      groundShadow(ctx, 30, 12);
      box(ctx, -24, -2, 40, 26, 12, "#7a7c82", "#5a5c62", "#3a3c42");
      // arched top
      ctx.beginPath();
      ctx.moveTo(-18, -26);
      ctx.lineTo(-18, -62);
      ctx.quadraticCurveTo(0, -84, 18, -62);
      ctx.lineTo(18, -26);
      ctx.fillStyle = "#5a5c62";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, -30);
      ctx.lineTo(-12, -60);
      ctx.quadraticCurveTo(0, -74, 12, -60);
      ctx.lineTo(12, -30);
      ctx.fillStyle = "#1a1614";
      ctx.fill();
      // candle inside
      const fg = ctx.createRadialGradient(0, -50, 0, 0, -50, 16);
      fg.addColorStop(0, "rgba(255,210,130,0.9)");
      fg.addColorStop(1, "rgba(255,160,60,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -50, 16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "altar":
    case "stone_altar": {
      groundShadow(ctx, 52, 18);
      const stone = v === "stone_altar";
      box(ctx, -40, -2, 72, 22, 16, stone ? "#5a4a5a" : "#b0a894", stone ? "#3a2e3a" : "#8a8270", stone ? "#241c24" : "#6a6250");
      box(ctx, -32, -24, 56, 22, 14, stone ? "#6a5a6a" : "#c8c0a8", stone ? "#4a3e4a" : "#a09880", stone ? "#2e2430" : "#7a7260");
      // cloth / offerings
      ctx.fillStyle = stone ? "#2a1a2a" : "#8a2028";
      ctx.beginPath();
      ctx.moveTo(-30, -50);
      ctx.lineTo(22, -50);
      ctx.lineTo(20, -32);
      ctx.lineTo(-28, -32);
      ctx.closePath();
      ctx.fill();
      // candle glow
      const fg = ctx.createRadialGradient(0, -60, 0, 0, -60, 34);
      fg.addColorStop(0, stone ? "rgba(150,220,255,0.5)" : "rgba(255,210,130,0.7)");
      fg.addColorStop(1, "rgba(255,160,60,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -60, 34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "bell": {
      groundShadow(ctx, 34, 12);
      // frame
      ctx.fillStyle = "#4a3220";
      ctx.fillRect(-28, -100, 7, 98);
      ctx.fillRect(22, -100, 7, 98);
      ctx.fillRect(-30, -104, 62, 8);
      // bell
      const bg2 = ctx.createLinearGradient(-18, 0, 18, 0);
      bg2.addColorStop(0, "#5a4a2a");
      bg2.addColorStop(0.4, "#b08a3a");
      bg2.addColorStop(1, "#4a3818");
      ctx.beginPath();
      ctx.moveTo(-6, -96);
      ctx.quadraticCurveTo(-22, -60, -18, -34);
      ctx.lineTo(18, -34);
      ctx.quadraticCurveTo(22, -60, 6, -96);
      ctx.closePath();
      ctx.fillStyle = bg2;
      ctx.fill();
      ctx.strokeStyle = "rgba(20,14,6,0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
      // clapper
      ctx.fillStyle = "#3a2a1a";
      ctx.beginPath();
      ctx.arc(0, -28, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "body": {
      groundShadow(ctx, 34, 12);
      ctx.save();
      ctx.rotate(-0.2);
      // sprawled figure
      ctx.fillStyle = "#4a4238";
      ctx.beginPath();
      ctx.ellipse(0, -6, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7a6a58";
      ctx.beginPath();
      ctx.arc(24, -8, 7, 0, Math.PI * 2);
      ctx.fill();
      // blood pool
      ctx.fillStyle = "rgba(90,16,20,0.55)";
      ctx.beginPath();
      ctx.ellipse(-8, 0, 26, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case "door_wood":
    case "door_iron":
    case "door_stone": {
      const open = req.state ?? 0;
      const iron = v === "door_iron";
      const stone = v === "door_stone";
      // jamb
      ctx.fillStyle = stone ? "#5a5c62" : "#3a2a1a";
      ctx.fillRect(-26, -110, 6, 110);
      ctx.fillRect(20, -110, 6, 110);
      ctx.fillRect(-28, -114, 56, 8);
      // leaf
      ctx.save();
      ctx.translate(-20, -8);
      ctx.rotate(-open * 1.15);
      const g = ctx.createLinearGradient(0, -100, 44, 0);
      if (iron) {
        g.addColorStop(0, "#4a4a54");
        g.addColorStop(0.5, "#6a6a76");
        g.addColorStop(1, "#2a2a32");
      } else if (stone) {
        g.addColorStop(0, "#7a7c82");
        g.addColorStop(0.5, "#9a9ca2");
        g.addColorStop(1, "#5a5c62");
      } else {
        g.addColorStop(0, "#6a4a2a");
        g.addColorStop(0.5, "#9a6a3c");
        g.addColorStop(1, "#4a3220");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, -96, 44, 96);
      // planks / rivets
      if (iron) {
        ctx.fillStyle = "rgba(180,190,200,0.25)";
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(6 + (i % 2) * 32, -80 + Math.floor(i / 2) * 32, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        // ring handle
        ctx.strokeStyle = "#2a2a30";
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(34, -48, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else if (stone) {
        ctx.strokeStyle = "rgba(20,20,24,0.4)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -64);
        ctx.lineTo(44, -64);
        ctx.moveTo(22, -96);
        ctx.lineTo(22, 0);
        ctx.stroke();
        // runes
        ctx.strokeStyle = "rgba(120,200,255,0.55)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(22, -48, 10, 0, Math.PI * 2);
        ctx.moveTo(22, -58);
        ctx.lineTo(22, -38);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(30,18,8,0.5)";
        ctx.lineWidth = 1.6;
        for (let i = 1; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 9, -94);
          ctx.lineTo(i * 9, 0);
          ctx.stroke();
        }
        ctx.fillStyle = "#2a1a0a";
        ctx.fillRect(6, -10, 32, 4);
        ctx.fillRect(6, -86, 32, 4);
      }
      ctx.restore();
      break;
    }
    case "stairs": {
      // inset descending stair, drawn into the floor
      for (let i = 0; i < 5; i++) {
        const y = -i * 6;
        ctx.fillStyle = i % 2 ? "#3a3c42" : "#4a4c52";
        ctx.beginPath();
        ctx.moveTo(-30 + i * 2, y);
        ctx.lineTo(30 - i * 2, y);
        ctx.lineTo(26 - i * 2, y - 6);
        ctx.lineTo(-26 + i * 2, y - 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.beginPath();
      ctx.ellipse(0, -34, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "hearth": {
      groundShadow(ctx, 50, 16);
      box(ctx, -46, -2, 92, 70, 14, "#6a6c72", "#4a4c52", "#2e3036");
      // fire opening
      ctx.beginPath();
      ctx.moveTo(-30, -2);
      ctx.lineTo(-30, -46);
      ctx.quadraticCurveTo(0, -66, 30, -46);
      ctx.lineTo(30, -2);
      ctx.closePath();
      ctx.fillStyle = "#120a06";
      ctx.fill();
      const fg = ctx.createRadialGradient(0, -16, 2, 0, -16, 44);
      fg.addColorStop(0, "rgba(255,230,160,0.95)");
      fg.addColorStop(0.4, "rgba(255,130,40,0.7)");
      fg.addColorStop(1, "rgba(180,40,10,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(0, -18, 30, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      // logs
      ctx.strokeStyle = "#3a2412";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-16, -6);
      ctx.lineTo(14, -16);
      ctx.moveTo(-14, -16);
      ctx.lineTo(16, -6);
      ctx.stroke();
      break;
    }
    case "bed": {
      groundShadow(ctx, 52, 16);
      const w = woodPalette();
      box(ctx, -42, -2, 84, 22, 12, w.top, w.left, w.right);
      // mattress
      box(ctx, -38, -22, 76, 12, 10, "#c8c0b0", "#a8a090", "#8a8272");
      // pillow
      box(ctx, -34, -32, 24, 8, 8, "#e8e0d0", "#c8c0b0", "#a8a090");
      // blanket
      ctx.fillStyle = "#6a2a30";
      ctx.beginPath();
      ctx.moveTo(-6, -34);
      ctx.lineTo(38, -34);
      ctx.lineTo(40, -20);
      ctx.lineTo(-8, -20);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "lectern": {
      groundShadow(ctx, 22, 8);
      ctx.fillStyle = "#4a3220";
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.lineTo(6, -70);
      ctx.lineTo(-6, -70);
      ctx.closePath();
      ctx.fill();
      // book
      ctx.save();
      ctx.translate(0, -76);
      ctx.rotate(-0.25);
      ctx.fillStyle = "#d8c9a4";
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.lineTo(14, -12);
      ctx.lineTo(-14, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#6a5030";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -12);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "banner": {
      groundShadow(ctx, 16, 6);
      ctx.fillStyle = "#4a3220";
      ctx.fillRect(-2, -140, 4, 140);
      const col = req.color ?? "#8a2028";
      const g = ctx.createLinearGradient(0, -134, 0, -60);
      g.addColorStop(0, col);
      g.addColorStop(1, "#1a0e10");
      ctx.beginPath();
      ctx.moveTo(0, -132);
      ctx.lineTo(34, -128);
      ctx.lineTo(30, -84);
      ctx.lineTo(18, -94);
      ctx.lineTo(6, -84);
      ctx.lineTo(0, -90);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      // sigil
      ctx.strokeStyle = "#c8a44e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(16, -110, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, -110);
      ctx.quadraticCurveTo(16, -104, 24, -110);
      ctx.stroke();
      break;
    }
    case "pot": {
      groundShadow(ctx, 18, 7);
      const g = ctx.createLinearGradient(-14, 0, 14, 0);
      g.addColorStop(0, "#5a2a1e");
      g.addColorStop(0.4, "#a0503a");
      g.addColorStop(1, "#3a1a12");
      ctx.beginPath();
      ctx.ellipse(0, -18, 16, 20, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -38, 10, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#2a1410";
      ctx.fill();
      break;
    }
    case "torch": {
      groundShadow(ctx, 12, 5);
      ctx.fillStyle = "#4a3220";
      ctx.fillRect(-2.5, -70, 5, 70);
      const fg = ctx.createRadialGradient(0, -80, 0, 0, -80, 30);
      fg.addColorStop(0, "rgba(255,240,190,0.95)");
      fg.addColorStop(0.35, "rgba(255,150,50,0.7)");
      fg.addColorStop(1, "rgba(200,60,10,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -80, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, -70);
      ctx.quadraticCurveTo(-10, -86, 0, -96);
      ctx.quadraticCurveTo(10, -86, 6, -70);
      ctx.fillStyle = "#ff9a3c";
      ctx.fill();
      break;
    }
    case "sack": {
      groundShadow(ctx, 20, 8);
      ctx.fillStyle = "#a89468";
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.quadraticCurveTo(-22, -26, -8, -34);
      ctx.quadraticCurveTo(0, -42, 8, -34);
      ctx.quadraticCurveTo(22, -26, 16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(60,44,20,0.6)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = "#6a5a3a";
      ctx.fillRect(-8, -40, 16, 6);
      break;
    }
    case "rope_coil": {
      groundShadow(ctx, 16, 6);
      ctx.strokeStyle = "#a08050";
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(0, -6 - i * 4, 15 - i, 6 - i * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    /* ------------------------------------------------- new battlefield props */
    case "menhir": {
      groundShadow(ctx, 26, 10);
      const g = ctx.createLinearGradient(-20, -170, 20, 0);
      g.addColorStop(0, "#7b7a72");
      g.addColorStop(0.5, "#57564f");
      g.addColorStop(1, "#2f2e2a");
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-14, -96);
      ctx.lineTo(-6, -150);
      ctx.lineTo(6, -152);
      ctx.lineTo(15, -92);
      ctx.lineTo(18, 0);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(10,12,10,0.6)";
      ctx.lineWidth = 2;
      ctx.stroke();
      // carved rings and lichen
      ctx.strokeStyle = "rgba(180,196,160,0.28)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(0, -120 + i * 18, 9 - i, 6, 0.1 * i, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(120,150,96,0.22)";
      ctx.beginPath();
      ctx.ellipse(-6, -30, 12, 20, 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "reeds": {
      groundShadow(ctx, 28, 9);
      ctx.strokeStyle = "rgba(84,96,48,0.55)";
      ctx.fillStyle = "rgba(60,74,36,0.35)";
      ctx.beginPath();
      ctx.ellipse(0, -4, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 26; i++) {
        const bx = ((i * 37) % 46) - 23;
        const tall = 34 + ((i * 29) % 42);
        const lean = ((i % 5) - 2) * 5;
        ctx.strokeStyle = `rgba(${78 + (i % 7) * 6},${92 + (i % 5) * 7},${44 + (i % 4) * 6},0.9)`;
        ctx.lineWidth = 1.5 + (i % 3) * 0.4;
        ctx.beginPath();
        ctx.moveTo(bx, -2);
        ctx.quadraticCurveTo(bx + lean * 0.5, -tall * 0.6, bx + lean, -tall);
        ctx.stroke();
        if (i % 6 === 0) {
          // seed head
          ctx.fillStyle = "rgba(96,74,42,0.9)";
          ctx.beginPath();
          ctx.ellipse(bx + lean, -tall - 3, 2.2, 6, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "log": {
      groundShadow(ctx, 30, 10);
      const g = ctx.createLinearGradient(0, -26, 0, 0);
      g.addColorStop(0, "#6b4f34");
      g.addColorStop(1, "#33251a");
      ctx.beginPath();
      ctx.moveTo(-30, -24);
      ctx.quadraticCurveTo(-32, -12, -26, -3);
      ctx.lineTo(26, -3);
      ctx.quadraticCurveTo(32, -12, 30, -24);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(12,10,8,0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(30, -13, 6, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#8a6a44";
      ctx.fill();
      ctx.strokeStyle = "#5b4128";
      ctx.stroke();
      ctx.strokeStyle = "rgba(120,150,80,0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, -22);
      ctx.quadraticCurveTo(-4, -30, 12, -24);
      ctx.stroke();
      break;
    }
    case "brazier": {
      groundShadow(ctx, 22, 9);
      // stem
      ctx.fillStyle = "#3a3a40";
      ctx.fillRect(-3, -40, 6, 40);
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.lineTo(8, -8);
      ctx.lineTo(-8, -8);
      ctx.closePath();
      ctx.fillStyle = "#2c2c32";
      ctx.fill();
      // bowl
      const g = ctx.createLinearGradient(-18, -52, 18, -32);
      g.addColorStop(0, "#8f8a7a");
      g.addColorStop(1, "#43423c");
      ctx.beginPath();
      ctx.moveTo(-17, -50);
      ctx.quadraticCurveTo(0, -32, 17, -50);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#20201c";
      ctx.stroke();
      // flames
      for (let i = 0; i < 5; i++) {
        const fx = (i - 2) * 6;
        const fh = 16 + (i % 3) * 9;
        const fg = ctx.createLinearGradient(fx, -50 - fh, fx, -46);
        fg.addColorStop(0, "rgba(255,222,150,0.95)");
        fg.addColorStop(0.5, "rgba(255,150,50,0.85)");
        fg.addColorStop(1, "rgba(180,60,20,0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(fx - 5, -46);
        ctx.quadraticCurveTo(fx - 2, -50 - fh * 0.6, fx, -50 - fh);
        ctx.quadraticCurveTo(fx + 3, -50 - fh * 0.6, fx + 5, -46);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "chains": {
      groundShadow(ctx, 16, 6);
      ctx.strokeStyle = "#5e5e68";
      ctx.lineWidth = 3;
      for (let c = 0; c < 3; c++) {
        const x = (c - 1) * 7;
        const len = 42 + c * 14;
        for (let y = 0; y < len; y += 6) {
          ctx.beginPath();
          ctx.ellipse(x, -y - 3, 2, 3.2, (y / 6) % 2 ? 0 : 1.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      break;
    }
    case "netting": {
      groundShadow(ctx, 26, 10);
      ctx.strokeStyle = "rgba(140,124,92,0.7)";
      ctx.lineWidth = 1.4;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-24 + i * 7, 0);
        ctx.quadraticCurveTo(i * 3, -14, 18 + i * 6, -20);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-24 + i * 7, -20);
        ctx.quadraticCurveTo(i * 3, -8, 18 + i * 6, 0);
        ctx.stroke();
      }
      // floats
      ctx.fillStyle = "#b0894a";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-20 + i * 13, -6 - (i % 2) * 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "boat": {
      groundShadow(ctx, 44, 14);
      ctx.beginPath();
      ctx.moveTo(-42, -14);
      ctx.quadraticCurveTo(-10, -6, 34, -18);
      ctx.quadraticCurveTo(40, -24, 34, -30);
      ctx.quadraticCurveTo(-6, -22, -40, -26);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -30, 0, -8);
      g.addColorStop(0, "#5d5245");
      g.addColorStop(1, "#2b2620");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(10,10,12,0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
      // ribs
      ctx.strokeStyle = "rgba(150,132,100,0.45)";
      ctx.lineWidth = 1.6;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 11 - 4, -25 + Math.abs(i) * 1.6);
        ctx.lineTo(i * 11 - 4, -13 + Math.abs(i) * 1.4);
        ctx.stroke();
      }
      // mast, snapped
      ctx.strokeStyle = "#4a3a26";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(4, -24);
      ctx.lineTo(10, -86);
      ctx.stroke();
      break;
    }
    case "pillar": {
      groundShadow(ctx, 24, 10);
      box(ctx, -16, -2, 32, 8, 12, "#8c8a80", "#6a685f", "#46443c");
      const g = ctx.createLinearGradient(-14, 0, 14, 0);
      g.addColorStop(0, "#9a978c");
      g.addColorStop(0.45, "#7c7a70");
      g.addColorStop(1, "#4a4842");
      ctx.fillStyle = g;
      ctx.fillRect(-12, -122, 24, 120);
      ctx.strokeStyle = "rgba(10,10,12,0.35)";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-12 + i * 6, -120);
        ctx.lineTo(-12 + i * 6, -4);
        ctx.stroke();
      }
      box(ctx, -18, -122, 36, 12, 12, "#a8a496", "#82806f", "#5a584c");
      break;
    }
    case "candle": {
      groundShadow(ctx, 12, 5);
      ctx.fillStyle = "#3a3a40";
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.lineTo(4, -6);
      ctx.lineTo(-4, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-1.5, -34, 3, 28);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 7;
        ctx.fillStyle = "#e8dcc0";
        ctx.fillRect(x - 1.5, -40 - i * 3, 3, 8 + i * 2);
        const fg = ctx.createRadialGradient(x, -44 - i * 3, 0, x, -44 - i * 3, 7);
        fg.addColorStop(0, "rgba(255,240,190,0.95)");
        fg.addColorStop(0.5, "rgba(255,180,80,0.5)");
        fg.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(x, -44 - i * 3, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "pews": {
      groundShadow(ctx, 30, 11);
      for (let r = 0; r < 3; r++) {
        const yy = -6 - r * 15;
        box(ctx, -26, yy, 52, 6, 8, "#7a5a34", "#5a3f22", "#3a2a16");
        ctx.fillStyle = "#6a4a2a";
        ctx.fillRect(-26, yy - 20, 4, 20);
        ctx.fillRect(22, yy - 20, 4, 20);
      }
      break;
    }
    case "spike_trap": {
      groundShadow(ctx, 22, 9);
      ctx.fillStyle = "#2a2a30";
      ctx.beginPath();
      ctx.ellipse(0, -4, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8a8c94";
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 12 - 2, -2 + Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 12 + 2, -2 + Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 12, -16 + Math.sin(a) * 5);
        ctx.fill();
      }
      break;
    }
    default: {
      groundShadow(ctx, 22, 8);
      box(ctx, -18, -2, 32, 34, 12, "#7a7c82", "#5a5c62", "#3a3c42");
    }
  }
  ctx.restore();
  void clamp;
  void metalPalette;
}
