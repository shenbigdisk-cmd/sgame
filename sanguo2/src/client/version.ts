/** 构建标识：页脚显示，用来确认浏览器里跑的是不是最新一版（排查白屏 / 旧缓存） */
declare const __BUILD_ID__: string | undefined;

export function buildId(): string {
  try {
    return typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}
