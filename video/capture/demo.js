// 截屏用的假数据：角色卡“艾琳”、GVU 包“旅途手账”、头像，以及一个由脚本控制进度的本地模型接口。
import { createServer } from 'node:http';
import { buildPackage, validatePackage } from '../../src/package.js';
import { BOOK_NAME, CHAR, GREETING, TRIP_ID, TRIP_INIT, updateBlock } from '../src/lib/sim.js';

const entry = (uid, comment, content, extra = {}) => ({ uid, key: [], keysecondary: [], comment, content, constant: false, selective: true, order: 100, position: 4, depth: 1, role: 0, disable: false, preventRecursion: true, ...extra });
const pretty = value => JSON.stringify(value, null, 2);

const SCHEMA = { 行程: { 天数: 'int 1..365', 天气: 'enum 晴|多云|雨|雪', 地点: 'str ≤20' }, 金币: 'int 0..9999', 背包: 'str[] ≤12' };
const EXAMPLE = [{ op: 'replace', path: '/金币', value: 100 }];
const RULES = `当前数据：
{{format_message_variable::${TRIP_ID}}}

正文写完后，在回复最末尾输出一次更新块，只写本轮发生变动的路径，格式如下：
${updateBlock(TRIP_ID, EXAMPLE).join('\n')}`;

const regex = (id, scriptName, findRegex, replaceString, extra) => ({ id, scriptName, findRegex, replaceString, trimStrings: [], placement: [2], disabled: false, markdownOnly: true, promptOnly: false, runOnEdit: false, substituteRegex: 0, minDepth: null, maxDepth: null, ...extra });

const STATUS_HTML = `\`\`\`html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
*{box-sizing:border-box;margin:0}
body{padding:6px 0 2px;background:transparent;color:#dcdcd2;font:15px/1.5 -apple-system,"PingFang SC",sans-serif}
.bar{display:grid;grid-template-columns:.8fr .7fr 1fr .8fr 2.2fr;border:1px solid rgb(225 138 36/.35);border-radius:9px;background:rgb(225 138 36/.07);overflow:hidden}
.cell{padding:7px 12px 8px}
.cell+.cell{border-left:1px solid rgb(225 138 36/.2)}
.k{font-size:12px;color:#d9923f;letter-spacing:.04em}
.v{white-space:nowrap;font-variant-numeric:tabular-nums}
</style>
</head>
<body>
<div class="bar" id="bar"></div>
<script>
const data = getVariables({ type: 'message', message_id: getCurrentMessageId() }).${TRIP_ID};
const cells = { day: ['天数', '第 ' + data.行程.天数 + ' 天'], weather: ['天气', data.行程.天气], place: ['地点', data.行程.地点], gold: ['金币', data.金币], bag: ['背包', data.背包.join(' · ')] };
for (const [key, [name, value]] of Object.entries(cells)) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.id = key;
  const [k, v] = [document.createElement('div'), document.createElement('div')];
  k.className = 'k';
  k.textContent = name;
  v.className = 'v';
  v.textContent = value;
  cell.append(k, v);
  document.getElementById('bar').append(cell);
}
</script>
</body>
</html>
\`\`\``;

/** 供导入演示的 GVU 包：一本世界书加两条正则。用项目自己的打包函数生成，并过一遍导入校验。 */
export function demoPackage() {
  const book = {
    entries: {
      0: entry(0, `[GSchema_${TRIP_ID}] 结构`, pretty(SCHEMA), { disable: true }),
      1: entry(1, `[GInitVar_${TRIP_ID}] 初始变量`, pretty(TRIP_INIT), { disable: true }),
      2: entry(2, '[gvu_update] 更新条例', RULES, { constant: true }),
    },
  };
  const names = [`${BOOK_NAME}·隐藏更新块`, `${BOOK_NAME}·状态栏`];
  const tag = `GlobalUpdateVariable_${TRIP_ID}`;
  const regexes = [
    regex('6f1f2a3e-1111-4a5b-9c0d-000000000001', names[0], `/<${tag}>(?:(?!<${tag}>)[\\s\\S])*?<\\/${tag}>/g`, '', { promptOnly: true, minDepth: 0 }),
    regex('6f1f2a3e-1111-4a5b-9c0d-000000000002', names[1], `/<GlobalStatusPlaceHolderImpl_${TRIP_ID}\\/>/g`, STATUS_HTML),
  ];
  const pack = buildPackage({ 名称: BOOK_NAME, 版本: '1.0', 作者: '示例作者' }, [{ name: BOOK_NAME, data: book, regexNames: names }], regexes);
  validatePackage(pack);
  return pack;
}

/** 新建角色接口要的字段。 */
export const demoCharacter = { ch_name: CHAR, description: '一位熟悉山路的向导。', first_mes: GREETING };

/** 角色头像用简单的几何图形画，不用任何现成图片。 */
export const AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
<rect width="400" height="400" fill="#8fa79a"/><circle cx="312" cy="92" r="42" fill="#f3e2bd" opacity=".75"/>
<path d="M0 300 L90 210 L170 290 L260 190 L400 320 V400 H0Z" fill="#000" opacity=".16"/>
<path d="M112 190 Q108 78 200 74 Q292 78 288 190 L300 330 H100Z" fill="#7d4630"/>
<path d="M70 400 Q82 300 200 292 Q318 300 330 400Z" fill="#3f5f4e"/><path d="M150 304 L200 362 L250 304 L234 284 H166Z" fill="#d8b878"/>
<rect x="176" y="238" width="48" height="62" rx="22" fill="#efc9a8"/><ellipse cx="200" cy="184" rx="66" ry="76" fill="#efc9a8"/>
<path d="M128 184 Q120 88 200 86 Q280 88 272 184 Q262 132 214 126 Q160 142 128 184Z" fill="#7d4630"/>
<circle cx="174" cy="192" r="7" fill="#2b2621"/><circle cx="226" cy="192" r="7" fill="#2b2621"/><path d="M182 226 Q200 240 218 226" fill="none" stroke="#2b2621" stroke-width="5" stroke-linecap="round"/></svg>`;

/** 本地模型接口（OpenAI 格式）。每次生成时等脚本调用 push 逐段放出，finish 结束。 */
export async function startModel(port) {
  let open = null;
  let waiting = null;
  const server = createServer((request, response) => {
    if (request.url.endsWith('/models')) {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ object: 'list', data: [{ id: 'demo', object: 'model' }] }));
      return;
    }
    request.resume();
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    response.flushHeaders();
    open = response;
    waiting?.();
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  const send = delta => open.write(`data: ${JSON.stringify({ id: 'demo', object: 'chat.completion.chunk', model: 'demo', choices: [{ index: 0, delta }] })}\n\n`);
  return {
    /** 等酒馆发来生成请求。 */
    requested: () => (open ? Promise.resolve() : new Promise(resolve => (waiting = resolve))),
    push: content => send({ content }),
    finish() {
      open.end('data: [DONE]\n\n');
      open = null;
      waiting = null;
    },
    close: () => server.close(),
  };
}
