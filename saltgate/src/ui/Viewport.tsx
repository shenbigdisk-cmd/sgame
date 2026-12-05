import { useEffect, useRef, useState } from "react";
import type { GameSession } from "../game/session";
import { Renderer } from "../engine/renderer";

interface Props {
  session: GameSession;
  targeting: boolean;
  onHover: (tip: { title: string; lines: string[]; x: number; y: number } | null) => void;
}

/**
 * The WebGL surface plus all camera and selection input:
 * click to move, click to attack/talk, drag to box-select, wheel to zoom,
 * middle-drag or edge-scroll to pan, space to pause, keys for screens.
 */
export function Viewport({ session, targeting, onHover }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x0: number; y0: number; x1: number; y1: number; moved: boolean; panning: boolean; shift: boolean } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const renderer = new Renderer(canvas, { world: session.world });
    session.attachRenderer(renderer);
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      renderer.resize(r.width, r.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const z = renderer.targetZoom * (e.deltaY > 0 ? 0.92 : 1.08);
      renderer.setZoom(z);
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("wheel", onWheel);
      ro.disconnect();
      session.detachRenderer();
      renderer.dispose();
    };
  }, [session]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (session.screen !== "game" && session.screen !== "inventory" && session.screen !== "spellbook") return;
      // camera keys
      const pan = 90;
      const r = session.renderer;
      if (r) {
        if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") r.panBy(pan, 0);
        else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") r.panBy(-pan, 0);
        else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") r.panBy(0, -pan);
        else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") r.panBy(0, pan);
        else if (e.key === "q" || e.key === "Q") r.setZoom(r.targetZoom * 0.88);
        else if (e.key === "e" || e.key === "E") r.setZoom(r.targetZoom * 1.12);
      }
      switch (e.key) {
        case " ":
          e.preventDefault();
          session.togglePause();
          break;
        case "Escape":
          if (session.targeting) session.cancelTargeting();
          else session.openScreen("options");
          break;
        case "i":
        case "I":
          session.openScreen("inventory");
          break;
        case "j":
        case "J":
          session.openScreen("journal");
          break;
        case "c":
        case "C":
          session.openScreen("sheet");
          break;
        case "b":
        case "B":
          session.openScreen("spellbook");
          break;
        case "m":
        case "M":
          session.openScreen("map");
          break;
        case "r":
        case "R":
          session.rest();
          break;
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
          session.selectPortrait(session.world.party[Number(e.key) - 1]?.id ?? "", false);
          break;
        case "Tab":
          e.preventDefault();
          session.setTimeScale(session.timeScale === 1 ? 2 : session.timeScale === 2 ? 4 : 1);
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      drag.current = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, moved: false, panning: true, shift: false };
      setDragging(true);
      return;
    }
    if (e.button === 2) {
      session.handleRightClick(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0) return;
    drag.current = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, moved: false, panning: false, shift: e.shiftKey };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) {
      if (d.panning && session.renderer) {
        session.renderer.panBy(d.x1 - e.clientX, d.y1 - e.clientY);
      }
      d.x1 = e.clientX;
      d.y1 = e.clientY;
      if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 6) d.moved = true;
    }
    // hover tooltip for creatures / objects
    if (!d && session.renderer && session.screen === "game") {
      const pw = session.renderer.pickWorld(e.clientX, e.clientY);
      const c = session.creatureAt(pw.x, pw.y);
      if (c && c.team !== "party") {
        onHover({
          title: c.name,
          lines: [
            `Level ${c.level} · ${c.team === "enemy" ? "Hostile" : "Neutral"}`,
            `HP ${c.hp}/${c.hpMax} · AC ${c.ac}`,
            c.ai?.kind ? `Behaviour: ${c.ai.kind}` : "",
          ].filter(Boolean),
          x: e.clientX,
          y: e.clientY,
        });
      } else {
        onHover(null);
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d || !session.renderer) return;
    if (d.panning) return;
    if (d.moved) {
      // box select -> select party members inside the rect
      const ax = Math.min(d.x0, d.x1);
      const ay = Math.min(d.y0, d.y1);
      const bx = Math.max(d.x0, d.x1);
      const by = Math.max(d.y0, d.y1);
      const r = session.renderer.renderer.domElement.getBoundingClientRect();
      const ins = session.world.aliveParty().filter((c) => {
        const screen = projectToScreen(session, c.x, c.y);
        const cx = screen.x + r.left;
        const cy = screen.y + r.top;
        return cx >= ax && cx <= bx && cy >= ay && cy <= by;
      });
      if (ins.length) session.world.select(ins.map((c) => c.id));
      session.invalidate();
      return;
    }
    session.handleLeftClick(e.clientX, e.clientY, d.shift);
  };

  return (
    <div
      ref={wrapRef}
      className={`viewport${targeting ? " targeting" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => onHover(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="webgl" />
      {dragging && drag.current && !drag.current.panning && drag.current.moved && (
        <div
          style={{
            position: "absolute",
            left: Math.min(drag.current.x0, drag.current.x1),
            top: Math.min(drag.current.y0, drag.current.y1),
            width: Math.abs(drag.current.x1 - drag.current.x0),
            height: Math.abs(drag.current.y1 - drag.current.y0),
            border: "1px solid rgba(159,224,160,0.9)",
            background: "rgba(159,224,160,0.08)",
            pointerEvents: "none",
            zIndex: 5,
          }}
        />
      )}
      <div className="vignette" />
      <div className="grain" />
      <div id="screen-flash" className="screen-flash" />
    </div>
  );
}

function projectToScreen(session: GameSession, x: number, y: number): { x: number; y: number } {
  const r = session.renderer!;
  const cam = r as unknown as { camX: number; camY: number; zoom: number; width: number; height: number };
  const px = (x - y) * 32;
  const py = (x + y) * 16;
  const sx = (px - cam.camX) * cam.zoom + cam.width / 2;
  const sy = (py + cam.camY) * cam.zoom + cam.height / 2;
  return { x: sx, y: sy };
}
