// 截屏用的假数据：角色卡“艾琳”、头像、GVU 包的拼装（教程用“旅途手账”），以及一个由脚本控制进度的本地模型接口。
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { buildPackage, validatePackage } from '../../src/package.js';
import { BOOK_NAME, CHAR, GREETING, TRIP_ID, TRIP_INIT, updateBlock } from '../src/lib/sim.js';

export const entry = (uid, comment, content, extra = {}) => ({ uid, key: [], keysecondary: [], comment, content, constant: false, selective: true, order: 100, position: 4, depth: 1, role: 0, disable: false, preventRecursion: true, ...extra });
const pretty = value => JSON.stringify(value, null, 2);

const regex = (id, scriptName, findRegex, replaceString, extra) => ({ id, scriptName, findRegex, replaceString, trimStrings: [], placement: [2], disabled: false, markdownOnly: true, promptOnly: false, runOnEdit: false, substituteRegex: 0, minDepth: null, maxDepth: null, ...extra });

/** 状态栏的替换内容：columns 为各格宽度，cells 为 {格的 id: [名称, 取值的 JS 表达式]}，表达式里的 data 是这个 ID 的数据。 */
const statusHtml = (id, columns, cells) => `\`\`\`html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
*{box-sizing:border-box;margin:0}
body{padding:6px 0 2px;background:transparent;color:#dcdcd2;font:15px/1.5 -apple-system,"PingFang SC",sans-serif}
.bar{display:grid;grid-template-columns:${columns};border:1px solid rgb(225 138 36/.35);border-radius:9px;background:rgb(225 138 36/.07);overflow:hidden}
.cell{padding:7px 12px 8px}
.cell+.cell{border-left:1px solid rgb(225 138 36/.2)}
.k{font-size:12px;color:#d9923f;letter-spacing:.04em}
.v{white-space:nowrap;font-variant-numeric:tabular-nums}
</style>
</head>
<body>
<div class="bar" id="bar"></div>
<script>
const data = getVariables({ type: 'message', message_id: getCurrentMessageId() }).${id};
const cells = { ${Object.entries(cells).map(([key, [name, value]]) => `${key}: ['${name}', ${value}]`).join(', ')} };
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

/**
 * 拼一个 GVU 包：结构、初始变量、条例三个条目，加上隐藏更新块的正则；给出 status 时再加状态栏正则。
 * 用项目自己的打包函数生成，并过一遍导入校验。
 */
export function gvuPackage({ name, id, version, schema, init, example, status }) {
  const rules = `当前数据：
{{format_message_variable::${id}}}

正文写完后，在回复最末尾输出一次更新块，只写本轮发生变动的路径，格式如下：
${updateBlock(id, [example]).join('\n')}`;
  const book = {
    entries: {
      0: entry(0, `[GSchema_${id}] 结构`, pretty(schema), { disable: true }),
      1: entry(1, `[GInitVar_${id}] 初始变量`, pretty(init), { disable: true }),
      2: entry(2, '[gvu_update] 更新条例', rules, { constant: true }),
    },
  };
  const tag = `GlobalUpdateVariable_${id}`;
  const regexes = [regex(randomUUID(), `${name}·隐藏更新块`, `/<${tag}>(?:(?!<${tag}>)[\\s\\S])*?<\\/${tag}>/g`, '', { promptOnly: true, minDepth: 0 })];
  if (status) regexes.push(regex(randomUUID(), `${name}·状态栏`, `/<GlobalStatusPlaceHolderImpl_${id}\\/>/g`, statusHtml(id, status.columns, status.cells)));
  const pack = buildPackage({ 名称: name, 版本: version, 作者: '示例作者' }, [{ name, data: book, regexNames: regexes.map(item => item.scriptName) }], regexes);
  validatePackage(pack);
  return pack;
}

export const TRIP_STATUS = {
  columns: '.8fr .7fr 1fr .8fr 2.2fr',
  cells: { day: ['天数', "'第 ' + data.行程.天数 + ' 天'"], weather: ['天气', 'data.行程.天气'], place: ['地点', 'data.行程.地点'], gold: ['金币', 'data.金币'], bag: ['背包', "data.背包.join(' · ')"] },
};

/** 教程导入的包。 */
export const demoPackage = () =>
  gvuPackage({
    name: BOOK_NAME,
    id: TRIP_ID,
    version: '1.0',
    schema: { 行程: { 天数: 'int 1..365', 天气: 'enum 晴|多云|雨|雪', 地点: 'str ≤20' }, 金币: 'int 0..9999', 背包: 'str[] ≤12' },
    init: TRIP_INIT,
    example: { op: 'replace', path: '/金币', value: 100 },
    status: TRIP_STATUS,
  });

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

/** 流式回复：每段内容立即发出。 */
function streamReply(response) {
  response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  response.flushHeaders();
  return {
    push: content => response.write(`data: ${JSON.stringify({ id: 'demo', object: 'chat.completion.chunk', model: 'demo', choices: [{ index: 0, delta: { content } }] })}\n\n`),
    finish: () => response.end('data: [DONE]\n\n'),
  };
}

/** 非流式回复：攒到结束时一次返回。 */
function wholeReply(response) {
  let content = '';
  return {
    push: part => (content += part),
    finish() {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ id: 'demo', object: 'chat.completion', model: 'demo', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }));
    },
  };
}

/** 接口列出的模型：前一个写正文，后一个在“模型解析”页中选用。 */
export const MODELS = ['demo', 'demo-mini'];

/** 本地模型接口（OpenAI 格式）。每次生成时等脚本调用 push 逐段放出，finish 结束。 */
export async function startModel(port) {
  let open = null;
  let waiting = null;
  const server = createServer(async (request, response) => {
    if (request.url.endsWith('/models')) {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ object: 'list', data: MODELS.map(id => ({ id, object: 'model' })) }));
      return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    open = JSON.parse(body).stream ? streamReply(response) : wholeReply(response);
    waiting?.();
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return {
    /** 等酒馆发来生成请求。 */
    requested: () => (open ? Promise.resolve() : new Promise(resolve => (waiting = resolve))),
    push: content => open.push(content),
    finish() {
      open.finish();
      open = null;
      waiting = null;
    },
    close: () => server.close(),
  };
}
