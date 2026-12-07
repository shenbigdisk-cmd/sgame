import { Game } from './core/Game';

/** Show a readable message instead of a silent black canvas. */
function showFatal(message: string): void {
  const host = document.getElementById('game-container') ?? document.body;
  const box = document.createElement('div');
  box.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:12px',
    'background:#0b0b10',
    'color:#ffe066',
    'font:14px/1.6 monospace',
    'padding:24px',
    'text-align:center',
    'z-index:999',
  ].join(';');
  const title = document.createElement('div');
  title.textContent = 'WARRIORS OF FATE — failed to start';
  title.style.cssText = 'font-size:18px;font-weight:bold;color:#ff8a6a';
  const body = document.createElement('pre');
  body.textContent = message;
  body.style.cssText = 'white-space:pre-wrap;max-width:720px;color:#cfd8e3;font-size:13px';
  const hint = document.createElement('div');
  hint.textContent = 'Check that your browser supports WebGL2, then reload.';
  hint.style.cssText = 'color:#8f9fb3;font-size:12px';
  box.append(title, body, hint);
  host.appendChild(box);
}

window.addEventListener('error', (e) => {
  console.error(e.error ?? e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
});

const container = document.getElementById('game-container');
if (!container) {
  showFatal('missing #game-container element');
} else {
  Game.create(container).catch((err: unknown) => {
    const message = err instanceof Error ? `${err.message}\n\n${err.stack ?? ''}` : String(err);
    console.error('Failed to start Warriors of Fate:', err);
    showFatal(message);
  });
}
