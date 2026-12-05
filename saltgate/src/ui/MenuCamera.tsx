import { useEffect, useRef } from "react";
import { Renderer } from "../engine/renderer";
import { World } from "../game/world";

/**
 * The title screen backdrop: a real WebGL view of the Saltgate square, painted
 * by the same iso renderer the game uses (fog of war cleared, slow drift).
 */
export function MenuCamera({ className = "menu-bg" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const world = new World({ seed: 0x5a17, party: [], mapId: "saltgate_square" });
    let renderer: Renderer | null = null;
    try {
      renderer = new Renderer(canvas, { world });
    } catch {
      return; // no WebGL: the menu still works, just without the backdrop
    }
    renderer.setZoom(1.05);
    renderer.clearFog();
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.resize(width, height);
    renderer.centreOn(world.mapDef.entry.x, world.mapDef.entry.y);

    let raf = 0;
    let t = 0;
    const start = performance.now();
    let last = start;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      // slow drift across the square
      renderer!.panBy(Math.sin(t * 0.06) * 0.35, Math.cos(t * 0.045) * 0.2);
      renderer!.render(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => renderer?.resize(window.innerWidth, window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer?.dispose();
    };
  }, []);
  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
