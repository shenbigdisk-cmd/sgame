import { Application, TextureSource } from 'pixi.js';

export async function createPixiApp(host: HTMLElement): Promise<Application> {
  TextureSource.defaultOptions.scaleMode = 'nearest';
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: '#1b1410',
    antialias: false,
    roundPixels: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    preference: 'webgl',
  });
  host.appendChild(app.canvas);
  return app;
}
