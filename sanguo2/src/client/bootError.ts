/**
 * 白屏兜底：任何启动期异常都渲染成一张 FC 黑底金字错误卡，
 * 而不是让浏览器留一张白纸。也提供「清缓存重载」按钮（PWA 的
 * Service Worker 在版本切换时最容易把旧资源顶上来）。
 */
export interface BootErrorInfo {
  message: string;
  stack?: string;
  hint?: string;
}

/** 判断一个「像脚本错误」的消息是否值得提示（Vite 的 HMR 噪声不提示） */
export function isFatalBootMessage(msg: string): boolean {
  if (!msg) return false;
  const ignored = ['ResizeObserver loop', 'Script error.', 'HMR', 'vite:'];
  return !ignored.some((k) => msg.includes(k));
}

/**
 * 版本切换 / 开发服务器异常时常见的症结文案（纯函数，便于测试）。
 * 注意：`does not provide an export named` 几乎都是**开发服务器的模块缓存坏了**
 * （dev server 长时间运行 + 文件改写后缓存里留了个空模块），重启 dev server 即好，
 * 与「旧缓存」无关，别把玩家引到清缓存上。
 */
export function bootHint(msg: string): string {
  if (/does not provide an export named|Invalid module specifier/i.test(msg))
    return '开发服务器的模块缓存坏了（文件被改写过，缓存里留了空模块）：重启开发服务器或等它重新编译，然后刷新页面。清缓存无效。';
  if (/Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg))
    return '多半是缓存里还是旧版本的分包：点「清缓存重载」。';
  if (/Cannot read propert|undefined is not an object/i.test(msg))
    return '存档结构与当前版本不匹配时会出现这种错：可「清缓存重载」后重新开局。';
  if (/WebGL|canvas|Renderer/i.test(msg))
    return '显卡/WebGL 初始化失败，地图会显示不出来，UI 仍可用。';
  return '若反复出现，请点「清缓存重载」；仍不行请把这段文字发给我。';
}

/** 清掉 Service Worker 与 Cache Storage，然后硬重载 */
export async function hardReload(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {
    /* 忽略 */
  }
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    /* 忽略 */
  }
  try {
    location.reload();
  } catch {
    /* 忽略 */
  }
}

/** 把 boot 错误渲染成一张卡片（不依赖预置样式，自带内联样式） */
export function renderBootError(root: HTMLElement, info: BootErrorInfo): void {
  const escape = (s: string): string =>
    s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const card = document.createElement('div');
  card.id = 'boot-error';
  card.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:24px',
    'background:#05070a',
    'color:#f6efdc',
    'font:13px/1.7 "Courier New",monospace',
  ].join(';');
  card.innerHTML = `
    <div style="max-width:640px;width:100%;background:#000;padding:18px 20px;
      box-shadow:inset 0 0 0 2px #e8c15c,inset 0 0 0 6px #000,inset 0 0 0 8px #8a6f2a;">
      <div style="color:#e8c15c;font-size:16px;font-weight:bold;margin-bottom:8px;">
        ⚠ 启动失败（不是白屏，是报错）
      </div>
      <div style="color:#ffd7d7;white-space:pre-wrap;word-break:break-word;margin-bottom:10px;">
        ${escape(info.message)}
      </div>
      ${info.hint ? `<div style="color:#8fa0b8;margin-bottom:10px;">提示：${escape(info.hint)}</div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button id="boot-reload" style="cursor:pointer;font:inherit;font-weight:bold;padding:6px 14px;
          background:#1b1405;color:#e8c15c;border:2px solid #e8c15c;">清缓存重载</button>
        <button id="boot-retry" style="cursor:pointer;font:inherit;padding:6px 14px;
          background:#000;color:#f6efdc;border:2px solid #3a4a63;">重试</button>
        <button id="boot-copy" style="cursor:pointer;font:inherit;padding:6px 14px;
          background:#000;color:#f6efdc;border:2px solid #3a4a63;">复制错误</button>
      </div>
      ${
        info.stack
          ? `<pre style="margin-top:10px;max-height:200px;overflow:auto;color:#7f93ad;font-size:11px;white-space:pre-wrap;">${escape(
              info.stack.slice(0, 2000),
            )}</pre>`
          : ''
      }
    </div>`;
  root.replaceChildren(card);
  card.querySelector('#boot-reload')?.addEventListener('click', () => void hardReload());
  card.querySelector('#boot-retry')?.addEventListener('click', () => location.reload());
  card.querySelector('#boot-copy')?.addEventListener('click', () => {
    const text = `[SANGUO BOOT ERROR]\n${info.message}\n${info.hint ?? ''}\n${info.stack ?? ''}`;
    try {
      void navigator.clipboard?.writeText(text);
      const btn = card.querySelector('#boot-copy') as HTMLElement | null;
      if (btn) btn.textContent = '已复制';
    } catch {
      /* 忽略 */
    }
  });
}

/** 安装全局兜底：error / unhandledrejection 都转成错误卡 */
export function installBootGuards(root: HTMLElement): void {
  if (typeof window === 'undefined') return;
  const fail = (raw: unknown): void => {
    const message = raw instanceof Error ? raw.message : String(raw);
    if (!isFatalBootMessage(message)) return;
    renderBootError(root, {
      message,
      hint: bootHint(message),
      ...(raw instanceof Error && raw.stack ? { stack: raw.stack } : {}),
    });
  };
  window.addEventListener('error', (e) => {
    const err = (e as ErrorEvent).error;
    fail(err ?? (e as ErrorEvent).message);
  });
  window.addEventListener('unhandledrejection', (e) => fail((e as PromiseRejectionEvent).reason));
}
