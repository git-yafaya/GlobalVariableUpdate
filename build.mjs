// 把 src 下的源文件合并为一个文件，再用 esbuild 打包进 fast-json-patch，生成不依赖外部地址、可直接粘贴进酒馆助手的 dist/gvu.js。
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const LOCAL_IMPORT = /^import \{[^}]*\} from '\.\/[a-z-]+\.js';\n/gm;
// 按依赖顺序合并；package-ui.js 使用 runtime.js 中的 guarded，各文件共用合并后的作用域
const SOURCES = ['core.js', 'package.js', 'runtime.js', 'package-style.js', 'package-ui.js'];
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTFILE = `${ROOT}dist/gvu.js`;

const sources = await Promise.all(SOURCES.map(name => readFile(`${ROOT}src/${name}`, 'utf8')));
const { version } = JSON.parse(await readFile(`${ROOT}package.json`, 'utf8'));
// MIT 要求随副本附带许可证全文
const jsonPatchLicense = await readFile(`${ROOT}node_modules/fast-json-patch/LICENSE.txt`, 'utf8');

const merged = sources.map(source => source.replace(LOCAL_IMPORT, '').replace(/^export /gm, '')).join('\n');
if (/from '\.\//.test(merged)) throw new Error('合并后仍有本地导入语句');

await build({
  stdin: { contents: merged, resolveDir: ROOT, sourcefile: 'gvu.js' },
  bundle: true,
  format: 'esm',
  charset: 'utf8',
  outfile: OUTFILE,
  banner: { js: `// GlobalVarUpdate（GVU）${version}：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。` },
  footer: { js: `/*! 打包的 fast-json-patch 的许可证：\n${jsonPatchLicense.trim()}\n*/` },
  logLevel: 'warning',
});
console.log(`已生成 dist/gvu.js（${(await stat(OUTFILE)).size} 字节）`);
