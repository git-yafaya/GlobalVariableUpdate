// 从 src/index.js 起按 import 打包（含 Preact 与 fast-json-patch），生成不依赖外部地址、可直接粘贴进酒馆助手的 dist/gvu.js。
import { readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTFILE = `${ROOT}dist/gvu.js`;
const REPO = 'git-yafaya/GlobalVariableUpdate';

const { version } = JSON.parse(await readFile(`${ROOT}package.json`, 'utf8'));
// MIT 要求随副本附带许可证全文
const jsonPatchLicense = await readFile(`${ROOT}node_modules/fast-json-patch/LICENSE.txt`, 'utf8');
const preactLicense = await readFile(`${ROOT}node_modules/preact/LICENSE`, 'utf8');

await build({
  entryPoints: [`${ROOT}src/index.js`],
  // 界面用 Preact 的 JSX；版本号写进设置页和调试页
  jsx: 'automatic',
  jsxImportSource: 'preact',
  define: { __GVU_VERSION__: JSON.stringify(version) },
  bundle: true,
  format: 'esm',
  charset: 'utf8',
  outfile: OUTFILE,
  banner: { js: `// GlobalVarUpdate（GVU）${version}：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。` },
  footer: {
    js: `/*! 打包的 fast-json-patch 的许可证：\n${jsonPatchLicense.trim()}\n*/\n/*! 打包的 preact 的许可证：\n${preactLicense.trim()}\n*/`,
  },
  logLevel: 'warning',
});
console.log(`已生成 dist/gvu.js（${(await stat(OUTFILE)).size} 字节）`);

// 供玩家导入的酒馆助手脚本：经 jsDelivr 加载上面的 gvu.js，与 README 的安装代码一致。
// latest 版本取最新的标签（2026-12-04 实测 @latest 的 x-jsd-version 为最新标签，缓存与版本范围相同）；
// 次版本范围的版本取范围内最新的标签（如 @0.1），格式变化不会自动推给玩家，供想固定格式的玩家使用。
// 酒馆助手导入时会改为未启用并重新分配 ID，所以不写 ID（JS-Slash-Runner 0b69cb9 src/panel/script/Toolbar.vue handleImport）
const range = version.split('.').slice(0, 2).join('.');
const intro = 'GlobalVarUpdate（GVU）：让全局世界书拥有自己的楼层变量，与角色卡中的 MVU 互不干扰。';
const scripts = [
  ['latest', 'latest', '始终加载最新发布的版本，更新可能延迟数天。'],
  [range, `v${range}`, `${range}.x 的更新会自动加载，可能延迟数天；格式有变化的新版本需要把两个地址中的 ${range} 改为新版本号。`],
];
for (const [ref, suffix, note] of scripts) {
  const cdn = host => `https://${host}/gh/${REPO}@${ref}/dist/gvu.js`;
  const script = {
    type: 'script',
    enabled: false,
    name: 'GlobalVarUpdate（GVU）',
    content: `try {\n  await import('${cdn('cdn.jsdelivr.net')}');\n} catch {\n  await import('${cdn('testingcf.jsdelivr.net')}');\n}\n`,
    info: `${intro}\n${note}\n说明：https://github.com/${REPO}`,
    button: { enabled: true, buttons: [] },
    data: {},
  };
  const scriptFile = `GlobalVarUpdate-${suffix}.json`;
  await writeFile(`${ROOT}dist/${scriptFile}`, `${JSON.stringify(script, null, 2)}\n`);
  console.log(`已生成 dist/${scriptFile}`);
}
