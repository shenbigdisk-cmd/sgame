// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { bootHint, isFatalBootMessage, renderBootError } from '@client/bootError';

describe('启动失败兜底', () => {
  it('过滤掉无意义的噪声，其余都要提示', () => {
    expect(isFatalBootMessage('')).toBe(false);
    expect(isFatalBootMessage('ResizeObserver loop limit exceeded')).toBe(false);
    expect(isFatalBootMessage('Script error.')).toBe(false);
    expect(isFatalBootMessage('Failed to fetch dynamically imported module')).toBe(true);
    expect(isFatalBootMessage('Cannot read properties of undefined')).toBe(true);
  });

  it('按错误类型给出针对性提示', () => {
    expect(bootHint('Failed to fetch dynamically imported module: /assets/x.js')).toContain(
      '清缓存',
    );
    expect(bootHint('Cannot read properties of undefined (reading cityId)')).toContain('存档');
    expect(bootHint('WebGL context lost')).toContain('WebGL');
    expect(bootHint('something weird')).toContain('清缓存');
  });

  it('渲染成黑底金字错误卡，带三个按钮且可重试', () => {
    const root = document.createElement('div');
    renderBootError(root, { message: 'BOOM <script>', hint: '试试重载' });
    const card = root.querySelector('#boot-error')!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('启动失败');
    expect(card.textContent).toContain('BOOM <script>'); // 被转义后仍是文本
    expect(card.querySelector('#boot-reload')).not.toBeNull();
    expect(card.querySelector('#boot-retry')).not.toBeNull();
    expect(card.querySelector('#boot-copy')).not.toBeNull();
    // 注入的尖括号不会被当成标签
    expect(card.querySelector('script')).toBeNull();
  });
});
