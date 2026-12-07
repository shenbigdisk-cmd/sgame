/** 纯类型模块判定：dev-doctor 用来区分「编译后本就为空」与「缓存坏了返回空」 */
/**
 * 纯类型模块编译后就是空文件，不能算坏。
 * 做法：去掉注释后逐条扫顶层语句，`import type` / `type` / `interface` / `declare` 全部跳过，
 * 剩下的若还有内容，说明这个模块有运行时代码，返回空就是坏了。
 */
export function isTypeOnly(source: string): boolean {
  // 去掉块注释与行注释（源码里没有字符串包含 "//" 的陷阱场景）
  const src = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  let i = 0;
  const skipTo = (stop: string): void => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i]!;
      if (c === '(' || c === '[' || c === '{') depth += 1;
      else if (c === ')' || c === ']' || c === '}') depth -= 1;
      else if (depth <= 0 && c === stop) {
        i += 1;
        return;
      }
      i += 1;
    }
  };
  const skipBraces = (): void => {
    while (i < src.length && src[i] !== '{') i += 1;
    let depth = 0;
    while (i < src.length) {
      if (src[i] === '{') depth += 1;
      else if (src[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          return;
        }
      }
      i += 1;
    }
  };
  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i]!)) i += 1;
    if (i >= src.length) break;
    if (/^(import|export)\s+type\b/.test(src.slice(i))) {
      skipTo(';');
      continue;
    }
    if (/^(export\s+)?(type|interface|declare)\b/.test(src.slice(i))) {
      // type 别名可能跨多行，interface 是花括号块
      if (/^(export\s+)?interface\b/.test(src.slice(i))) skipBraces();
      else skipTo(';');
      continue;
    }
    if (/^import\b/.test(src.slice(i))) {
      skipTo(';');
      continue;
    }
    return false;
  }
  return true;
}
