// 把 src 下的源文件合并为可直接粘贴进酒馆助手的单文件脚本 dist/gvu.js。
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const JSON_PATCH_CDN = 'https://cdn.jsdelivr.net/npm/fast-json-patch@3.1.1/+esm';
const CORE_IMPORT = "import * as jsonpatchModule from 'fast-json-patch';";
const LOCAL_IMPORT = /^import \{[^}]*\} from '\.\/[a-z-]+\.js';\n/gm;
// 按依赖顺序合并；package-ui.js 使用 runtime.js 中的 guarded
const SOURCES = ['core.js', 'package.js', 'runtime.js', 'package-style.js', 'package-ui.js'];

const sources = await Promise.all(SOURCES.map(name => readFile(new URL(`./src/${name}`, import.meta.url), 'utf8')));
const { version } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));

if (!sources[0].includes(CORE_IMPORT)) throw new Error('src/core.js 中找不到 fast-json-patch 的导入语句');

const output = [
  `// GlobalVarUpdate（GVU）${version}：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。`,
  ...sources.map(source =>
    source
      .replace(CORE_IMPORT, `import * as jsonpatchModule from '${JSON_PATCH_CDN}';`)
      .replace(LOCAL_IMPORT, '')
      .replace(/^export /gm, ''),
  ),
].join('\n');

if (/from '\.\//.test(output)) throw new Error('合并后仍有本地导入语句');

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/gvu.js', import.meta.url), output);
console.log(`已生成 dist/gvu.js（${output.length} 字符）`);
