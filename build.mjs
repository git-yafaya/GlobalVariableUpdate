// 把 src 下的源文件合并为一个文件，再用 esbuild 打包进 fast-json-patch，生成不依赖外部地址、可直接粘贴进酒馆助手的 dist/gvu.js。
import { readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const LOCAL_IMPORT = /^import \{[^}]*\} from '\.\/[a-z-]+\.js';\n/gm;
// 按依赖顺序合并；package-ui.js 使用 runtime.js 中的 guarded，各文件共用合并后的作用域
const SOURCES = ['core.js', 'package.js', 'runtime.js', 'package-style.js', 'package-ui.js'];
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTFILE = `${ROOT}dist/gvu.js`;
const REPO = 'git-yafaya/GlobalVariableUpdate';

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

// 供玩家导入的酒馆助手脚本：经 jsDelivr 加载上面的 gvu.js，与 README 的安装代码一致。
// 地址用次版本范围（如 @0.1），jsDelivr 取范围内最新的标签：补丁版自动生效，格式变化升次版本号，不自动推给玩家。
// 酒馆助手导入时会改为未启用并重新分配 ID，所以不写 ID（JS-Slash-Runner 0b69cb9 src/panel/script/Toolbar.vue handleImport）
const range = version.split('.').slice(0, 2).join('.');
const cdn = host => `https://${host}/gh/${REPO}@${range}/dist/gvu.js`;
const script = {
  type: 'script',
  enabled: false,
  name: 'GlobalVarUpdate（GVU）',
  content: `try {\n  await import('${cdn('testingcf.jsdelivr.net')}');\n} catch {\n  await import('${cdn('cdn.jsdelivr.net')}');\n}\n`,
  info: `GlobalVarUpdate（GVU）：让全局世界书拥有自己的楼层变量，与角色卡中的 MVU 互不干扰。\n${range}.x 的更新会自动加载，可能延迟数天；格式有变化的新版本需要把两个地址中的 ${range} 改为新版本号。\n说明：https://github.com/${REPO}`,
  button: { enabled: true, buttons: [] },
  data: {},
};
const scriptFile = `GlobalVarUpdate-v${range}.json`;
await writeFile(`${ROOT}dist/${scriptFile}`, `${JSON.stringify(script, null, 2)}\n`);
console.log(`已生成 dist/${scriptFile}`);
