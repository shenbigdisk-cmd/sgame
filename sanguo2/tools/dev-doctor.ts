/**
 * 开发服务器健康检查（`npm run doctor`）。
 *
 * 背景：dev server 长时间运行时，Vite 的模块缓存偶尔会把某个源文件缓存成一个**空模块**
 * （文件被多次改写后，缓存里的转换结果变成 0 字节）。浏览器的表现就是
 * `The requested module '/src/xxx.ts' does not provide an export named 'yyy'` —— 看起来像白屏，
 * 清浏览器缓存完全无效，只能重启 dev server。
 *
 * 这个脚本把所有 `src/**` 模块都请求一遍，找出「源码有内容、但服务器返回空/过短」的模块，
 * 并在发现问题时给出重启命令。用法：先起 dev server，再 `npm run doctor [-- 端口]`。
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { isTypeOnly } from './typeOnly';

const DEFAULT_PORT = 4173;
const portArg = process.argv.slice(2).find((a) => /^\d+$/.test(a));
const port = Number(portArg ?? process.env.PORT ?? DEFAULT_PORT);
const base = `http://127.0.0.1:${port}`;

interface Finding {
  url: string;
  local: string;
  sourceBytes: number;
  servedBytes: number;
  status: number;
}

const files: string[] = [];
function walk(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p);
    else if (!entry.endsWith('.d.ts')) files.push(p);
  }
}
walk(join(process.cwd(), 'src'));

const findings: Finding[] = [];
for (const file of files) {
  const ext = extname(file);
  if (!['.ts', '.tsx', '.css'].includes(ext)) continue;
  const url = '/src/' + relative(join(process.cwd(), 'src'), file).split('\\').join('/');
  const source = readFileSync(file, 'utf8');
  const res = await fetch(base + url).catch(() => null);
  if (!res) {
    console.error(`无法连接 dev server：${base}（先运行 npm run dev）`);
    process.exit(2);
  }
  const body = await res.text();
  if (!res.ok) {
    findings.push({
      url,
      local: file,
      sourceBytes: source.length,
      servedBytes: body.length,
      status: res.status,
    });
    continue;
  }
  if (ext === '.css') {
    // CSS 只要求非空（空样式表意味着预处理丢了内容）
    if (source.trim().length > 0 && body.trim().length === 0)
      findings.push({
        url,
        local: file,
        sourceBytes: source.length,
        servedBytes: 0,
        status: res.status,
      });
    continue;
  }
  const tooShort = body.trim().length === 0 && !isTypeOnly(source);
  if (tooShort) {
    findings.push({
      url,
      local: file,
      sourceBytes: source.length,
      servedBytes: body.length,
      status: res.status,
    });
  }
}

if (findings.length === 0) {
  console.log(`✔ dev server 健康：${base}，${files.length} 个源文件全部正常返回`);
  process.exit(0);
}

console.error(`✖ 发现 ${findings.length} 个可疑模块（多半是 dev server 模块缓存坏了）：\n`);
for (const f of findings) {
  console.error(
    `  ${f.url}\n    源文件 ${f.sourceBytes}B → 服务器 ${f.servedBytes}B（HTTP ${f.status}）\n    ${f.local}`,
  );
}
console.error('\n处理办法：重启 dev server（npm run dev），然后在浏览器里刷新。清浏览器缓存无效。');
process.exit(1);
