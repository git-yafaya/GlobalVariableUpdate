// 把 src/core.js 与 src/runtime.js 合并为可直接粘贴进酒馆助手的单文件脚本 dist/gvu.js。
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const JSON_PATCH_CDN = 'https://cdn.jsdelivr.net/npm/fast-json-patch@3.1.1/+esm';
const CORE_IMPORT = "import * as jsonpatchModule from 'fast-json-patch';";
const RUNTIME_IMPORT = /^import \{[^}]*\} from '\.\/core\.js';\n/m;

const core = await readFile(new URL('./src/core.js', import.meta.url), 'utf8');
const runtime = await readFile(new URL('./src/runtime.js', import.meta.url), 'utf8');
const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));

if (!core.includes(CORE_IMPORT)) throw new Error('src/core.js 中找不到 fast-json-patch 的导入语句');
if (!RUNTIME_IMPORT.test(runtime)) throw new Error('src/runtime.js 中找不到对 core.js 的导入语句');

const output = [
  `// GVU ${version}：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。`,
  core.replace(CORE_IMPORT, `import * as jsonpatchModule from '${JSON_PATCH_CDN}';`).replace(/^export /gm, ''),
  runtime.replace(RUNTIME_IMPORT, ''),
].join('\n');

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/gvu.js', import.meta.url), output);
console.log(`已生成 dist/gvu.js（${output.length} 字符）`);
