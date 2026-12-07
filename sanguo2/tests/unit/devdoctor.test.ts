import { describe, expect, it } from 'vitest';
import { isTypeOnly } from '../../tools/typeOnly';
import { bootHint } from '@client/bootError';

describe('纯类型模块判定（dev-doctor）', () => {
  it('只有 type / interface / import type 的模块算纯类型', () => {
    expect(
      isTypeOnly(`
import type { CityId } from './types';

export type GameEvent =
  | { type: 'a'; cityId: CityId }
  | { type: 'b' };

export interface Foo {
  x: number;
}

declare const __BUILD_ID__: string;
`),
    ).toBe(true);
  });

  it('含运行时代码（函数、常量、export type 后又 export function）不算纯类型', () => {
    expect(
      isTypeOnly(`
export type T = { a: number };
export function f(): number {
  return 1;
}
`),
    ).toBe(false);
    expect(isTypeOnly(`export const X = 1;`)).toBe(false);
    // 只有类型声明的模块，即便用「普通 import」引类型，编译后也是空文件 → 仍算纯类型
    expect(isTypeOnly(`import { a } from './b';\nexport type C = typeof a;`)).toBe(true);
    expect(isTypeOnly(`/* 注释 */\nexport interface A { b: string }`)).toBe(true);
  });
});

describe('启动错误提示不再一律甩给缓存', () => {
  it('模块缺导出指向「开发服务器缓存/重启」，而不是清浏览器缓存', () => {
    const hint = bootHint(
      "The requested module '/src/core/battle/field.ts?t=1' does not provide an export named 'applyBattleOutcome'",
    );
    expect(hint).toContain('开发服务器');
    expect(hint).toContain('重启');
    expect(hint).not.toContain('清缓存重载');
  });

  it('动态导入失败仍然提示清缓存', () => {
    expect(bootHint('Failed to fetch dynamically imported module: /assets/x.js')).toContain(
      '清缓存重载',
    );
  });
});
