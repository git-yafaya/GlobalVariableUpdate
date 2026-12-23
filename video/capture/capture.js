// 截取教程要用的真实画面：在独立的空白酒馆里从安装脚本一路点到修改变量，每一步截一张两倍清晰度的图。
// 用法：npm run capture -- <SillyTavern 目录>。图片写到 public/capture/，各目标的位置写到 src/capture.json。
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { ensureBrowser } from '@remotion/renderer';
import puppeteer from 'puppeteer-core';
import { BOOK_NAME, CHAR, EDITED_GOLD, FLOOR2, FLOOR2_SWIPE2, REPLY1, REPLY1_PATCH, REPLY2, REPLY2_PATCH, TRIP_ID, USER, USER1, updateBlock } from '../src/lib/sim.js';
import { AVATAR, demoCharacter, demoPackage, startModel } from './demo.js';
import { startTavern } from './tavern.js';

const VIEW = { width: 1600, height: 900 };
const TAVERN_PORT = 8100;
const MODEL_PORT = 8199;
const CHUNK = 3; // 回复逐段出现时每段的字数
const OUT = fileURLToPath(new URL('../public/capture/', import.meta.url));
const MANIFEST = new URL('../src/capture.json', import.meta.url);
const DIST = new URL('../../dist/gvu.js', import.meta.url);
const INSTALL_CODE = (await readFile(new URL('../../README.md', import.meta.url), 'utf8')).match(/```js\n(try \{[\s\S]*?)\n```/)[1];

const tavernDir = process.argv[2];
if (!tavernDir) throw new Error('请给出 SillyTavern 所在的目录：npm run capture -- <目录>');

const manifest = { frames: [], taps: {}, marks: {} };
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const model = await startModel(MODEL_PORT);
let tavern;
let browser;
try {
  tavern = await startTavern(tavernDir, TAVERN_PORT);
  const status = await ensureBrowser();
  browser = await puppeteer.launch({ executablePath: status.path, args: ['--lang=zh-CN', '--hide-scrollbars=false'], defaultViewport: { ...VIEW, deviceScaleFactor: 2 } });
  const page = await browser.newPage();
  await prepare(page);
  await record(page).catch(async error => {
    await page.screenshot({ path: `${OUT}失败现场.webp`, type: 'webp', quality: 60 });
    throw error;
  });
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  console.log(`共 ${manifest.frames.length} 张画面，${Object.keys(manifest.taps).length} 次点击`);
} finally {
  await browser?.close();
  await tavern?.stop();
  model.close();
}

/** 准备：中文界面、玩家名、角色和头像、接到本地假模型，并打开与艾琳的聊天。 */
async function prepare(page) {
  await page.setContent(`<body style="margin:0;width:400px;height:400px">${AVATAR}`);
  const avatar = await (await page.$('svg')).screenshot({ encoding: 'base64' });
  // 安装代码里的地址照原样写，内容换成本仓库刚构建的同一个文件，截屏不依赖网络
  const script = await readFile(DIST, 'utf8');
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.url().endsWith('/dist/gvu.js')) request.respond({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: script });
    else request.continue();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem('language', 'zh-cn'));
  await page.goto(tavern.url, { waitUntil: 'domcontentloaded' });
  // 欢迎弹窗先于页面就绪出现，过早点确定不起作用
  await page.waitForFunction(() => window.SillyTavern && !document.querySelector('#preloader') && document.querySelector('dialog[open] .popup-button-ok'), { timeout: 60_000 });
  await sleep(1500);
  await page.evaluate(name => {
    const popup = document.querySelector('dialog[open]');
    const input = popup.querySelector('textarea.popup-input');
    input.value = name;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    popup.querySelector('.popup-button-ok').click();
  }, USER);
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 10_000 });
  await page.evaluate(
    async ({ card, avatar, url }) => {
      const context = SillyTavern.getContext();
      const form = new FormData();
      for (const [key, value] of Object.entries(card)) form.append(key, value);
      form.append('avatar', new Blob([Uint8Array.from(atob(avatar), char => char.charCodeAt(0))], { type: 'image/png' }), 'a.png');
      const response = await fetch('/api/characters/create', { method: 'POST', headers: context.getRequestHeaders({ omitContentType: true }), body: form });
      if (!response.ok) throw new Error(`新建角色返回 ${response.status}`);
      const set = (selector, value) => $(selector).val(value).trigger('input').trigger('change');
      set('#main_api', 'openai');
      set('#chat_completion_source', 'custom');
      set('#custom_api_url_text', url);
      set('#custom_model_id', 'demo');
      $('#stream_toggle').prop('checked', true).trigger('input').trigger('change');
      // 自定义接口没有模型图标，酒馆会在名字旁显示问号
      $('#messageModelIconEnabled').prop('checked', false).trigger('input').trigger('change');
      $('#api_button_openai').trigger('click');
      await context.getCharacters();
      await context.selectCharacterById(SillyTavern.getContext().characters.findIndex(item => item.name === card.ch_name));
    },
    { card: demoCharacter, avatar, url: `http://127.0.0.1:${MODEL_PORT}/v1` },
  );
  await page.waitForFunction(() => document.querySelector('#chat .mes[mesid="0"]') && !document.querySelector('.toast'), { timeout: 30_000 });
  await sleep(500);
}

/** 照教程的五步真实操作一遍，边做边截。 */
async function record(page) {
  /** 截一张，编号按出现顺序。 */
  const snap = async (id, wait = 450) => {
    await sleep(wait);
    await page.screenshot({ path: `${OUT}${id}.webp`, type: 'webp', quality: 95 });
    manifest.frames.push(id);
    console.log(id);
  };
  /** 等元素可见；写法为 CSS 选择器（>>> 穿过影子根），或 {text, in} 按文字找。 */
  const find = async target => {
    if (typeof target === 'string') return page.waitForSelector(target, { visible: true, timeout: 8000 });
    const handle = await page.waitForFunction(
      (text, scope) => {
        const roots = [document, ...[...document.querySelectorAll('*')].map(node => node.shadowRoot).filter(Boolean)];
        const areas = roots.flatMap(root => [...root.querySelectorAll(scope)]);
        const hits = areas.flatMap(area => [area, ...area.querySelectorAll('*')]).filter(node => node.innerText?.trim() === text && node.getClientRects().length);
        return hits.at(-1);
      },
      { timeout: 8000 },
      target.text,
      target.in ?? 'body',
    );
    return handle.asElement();
  };
  const rectOf = async target => {
    const box = await (await find(target)).boundingBox();
    return Object.fromEntries([['x', box.x], ['y', box.y], ['w', box.width], ['h', box.height]].map(([key, value]) => [key, Math.round(value * 10) / 10]));
  };
  const mark = async (name, target) => (manifest.marks[name] = await rectOf(target));
  /** 移到目标上（截一张悬停态），点下，再截点完的样子。 */
  const tap = async (id, target, { ready, wait } = {}) => {
    const rect = await rectOf(target);
    manifest.taps[id] = rect;
    await page.mouse.move(rect.x + rect.w / 2, rect.y + rect.h / 2, { steps: 4 });
    await snap(`${id}-hover`, 260);
    await page.mouse.down();
    await page.mouse.up();
    if (ready) await find(ready);
    await snap(id, wait);
  };
  /** 逐字输入，每个字一张。 */
  const type = async (id, text) => {
    for (const [index, char] of [...text].entries()) {
      await page.keyboard.sendCharacter(char);
      await snap(`${id}-${index}`, 60);
    }
  };
  /** 模型逐段回复，每段一张；更新块整段放出，结束后等状态栏出来。 */
  const reply = async (id, text, patch) => {
    await model.requested();
    const chars = [...text];
    for (let from = 0, index = 0; from < chars.length; from += CHUNK, index += 1) {
      model.push(chars.slice(from, from + CHUNK).join(''));
      await snap(`${id}-${index}`, 120);
    }
    model.push(`\n\n${updateBlock(TRIP_ID, patch).join('\n')}`);
    model.finish();
  };
  const statusCell = async key => {
    const frame = await (await page.waitForSelector('#chat .last_mes iframe', { visible: true, timeout: 10_000 })).contentFrame();
    return frame.waitForSelector(`#${key}`, { timeout: 8000 });
  };
  /** 等状态栏显示出指定的金币数，记下各格的位置。 */
  const statusReady = async (name, gold) => {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const text = await statusCell('gold').then(cell => cell.evaluate(node => node.innerText), () => '');
      if (text.includes(String(gold))) break;
      if (Date.now() > deadline) throw new Error(`状态栏没有显示 ${gold}：${text}`);
      await sleep(150);
    }
    await sleep(500);
    const box = async target => {
      const { x, y, width, height } = await target.boundingBox();
      return { x, y, w: width, h: height };
    };
    for (const key of ['place', 'gold', 'bag']) manifest.marks[`${name}.${key}`] = await box(await statusCell(key));
    manifest.marks[name] = await box(await (await statusCell('bag')).evaluateHandle(node => node.parentElement));
  };
  const PANEL = '#gvu-panel-host >>> .panel';
  const gvu = selector => `${PANEL} ${selector}`;

  await page.mouse.move(1450, 620);
  await snap('home');

  // 一、安装脚本
  await tap('extOpen', '#extensions-settings-button .drawer-toggle');
  await tap('thOpen', '::-p-xpath(//*[contains(@class, "inline-drawer-header")][contains(., "酒馆助手")])');
  await tap('scriptTab', { text: '脚本', in: '#extensions_settings, #extensions_settings2' });
  await tap('addScript', { text: '+ 脚本' });
  await mark('target.global', { text: '全局脚本库' });
  await tap('targetOk', { text: '确认' }, { ready: { text: '创建新脚本' }, wait: 700 });
  await tap('nameFocus', '::-p-xpath(//strong[.="脚本名称"]/following::input[1])');
  await type('nameType', 'GVU');
  await tap('codeFocus', 'textarea[placeholder*="JavaScript"]');
  await page.evaluate(code => document.execCommand('insertText', false, code), INSTALL_CODE);
  await snap('paste');
  await tap('editorOk', { text: '确认' }, { ready: { text: 'GVU' }, wait: 700 });
  const row = await page.evaluateHandle(() => {
    const name = [...document.querySelectorAll('#extensions_settings *, #extensions_settings2 *')].filter(node => node.innerText?.trim() === 'GVU' && node.getClientRects().length).at(-1);
    let node = name;
    while (!node.querySelector('input[type="checkbox"], .fa-toggle-on, .fa-toggle-off')) node = node.parentElement;
    node.id = 'capture-script';
    return node;
  });
  await row.dispose();
  await mark('script', '#capture-script');
  await tap('enable', '#capture-script :is(label, .fa-toggle-off, .fa-toggle-on)', { ready: { text: 'GVU 面板' }, wait: 1500 });
  await tap('extClose', '#extensions-settings-button .drawer-toggle');
  await mark('button', { text: 'GVU 面板', in: '#send_form' });
  await tap('wandOpen', '#extensionsMenuButton');
  await mark('wand', { text: 'GVU 面板', in: '#extensionsMenu' });
  await tap('wandClose', '#extensionsMenuButton');

  // 二、导入 GVU 包
  await tap('panelOpen', { text: 'GVU 面板', in: '#send_form' }, { ready: PANEL, wait: 700 });
  await tap('toPackage', { text: '导入 GVU 包', in: '.panel' });
  const drag = types =>
    page.evaluate(
      ({ types, pack, name }) => {
        const target = document.querySelector('#gvu-panel-host').shadowRoot.querySelector('.pk-root > *');
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([pack], `${name}.json`, { type: 'application/json' }));
        for (const type of types) target.dispatchEvent(new DragEvent(type, { bubbles: true, composed: true, cancelable: true, dataTransfer }));
      },
      { types, pack: JSON.stringify(demoPackage()), name: BOOK_NAME },
    );
  await mark('drop', gvu('.body'));
  await drag(['dragenter', 'dragover']);
  await snap('dragOver');
  await drag(['drop']);
  await find({ text: '将要写入', in: '.panel' });
  await snap('review');
  await mark('locs', gvu('.pk-locs'));
  await mark('items', gvu('.pk-items'));
  await tap('importClick', gvu('.foot .btn.is-primary'), { ready: { text: '已全部导入', in: '.panel' }, wait: 600 });
  await mark('hint', gvu('.banner')).catch(() => console.log('没有找到开启世界书的提示'));
  await tap('installed', { text: '完成', in: '.panel' });
  await tap('panelClose', gvu('.icon-btn[aria-label="关闭"]'));

  // 三、挂上世界书
  await tap('wiOpen', '#WIDrawerIcon');
  await tap('wiDropdown', '#world_info + .select2');
  await tap('wiPick', { text: BOOK_NAME, in: '.select2-results' }, { wait: 900 });
  await mark('mounted', '#world_info + .select2');
  await tap('wiClose', '#WIDrawerIcon');

  // 四、开始聊天
  await tap('inputFocus', '#send_textarea');
  await type('inputType', USER1);
  await tap('send', '#send_but', { wait: 700 });
  await reply('reply', REPLY1, REPLY1_PATCH);
  await statusReady('status', FLOOR2.金币);
  await snap('status');
  await tap('rawOpen', '#chat .last_mes .mes_edit');
  manifest.marks.raw = await page.evaluate(() => {
    // 更新块在编辑框里的位置：用同样排版的副本量出它的首行到末行
    const area = document.querySelector('#chat .last_mes .edit_textarea');
    const from = area.value.indexOf('<GlobalUpdateVariable_');
    const to = area.value.indexOf('</GlobalUpdateVariable_');
    const copy = document.createElement('div');
    const style = getComputedStyle(area);
    for (const key of ['font', 'letterSpacing', 'padding', 'border', 'boxSizing']) copy.style[key] = style[key];
    const box = area.getBoundingClientRect();
    Object.assign(copy.style, { position: 'fixed', left: `${box.x}px`, top: `${box.y - area.scrollTop}px`, width: `${area.clientWidth}px`, whiteSpace: 'pre-wrap', overflowWrap: 'break-word', visibility: 'hidden' });
    copy.textContent = area.value;
    document.body.append(copy);
    const range = document.createRange();
    range.setStart(copy.firstChild, from);
    range.setEnd(copy.firstChild, area.value.indexOf('>', to) + 1);
    const rect = range.getBoundingClientRect();
    copy.remove();
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  });
  await tap('rawClose', '#chat .last_mes .mes_edit_cancel', { wait: 900 });
  await statusReady('status', FLOOR2.金币);
  await tap('swipeTo2', '#chat .last_mes .swipe_right', { wait: 700 });
  await reply('reply2', REPLY2, REPLY2_PATCH);
  await statusReady('status2', FLOOR2_SWIPE2.金币);
  await snap('status2');
  await tap('swipeTo1', '#chat .last_mes .swipe_left', { wait: 1500 });
  await statusReady('status', FLOOR2.金币);

  // 五、查看与修改
  await tap('panelOpen2', { text: 'GVU 面板', in: '#send_form' }, { ready: PANEL, wait: 700 });
  await tap('toTrip', { text: TRIP_ID, in: '.panel .nav' });
  await mark('floor', gvu('.bar .badge'));
  await mark('tree', gvu('.dv'));
  await tap('editMode', { text: '编辑', in: '.panel .data-modes' });
  await tap('goldFocus', gvu('input[aria-label="金币"]'));
  await page.keyboard.down('Meta');
  await page.keyboard.press('a', { commands: ['selectAll'] });
  await page.keyboard.up('Meta');
  await snap('goldSelect', 100);
  await type('goldType', String(EDITED_GOLD));
  await tap('diff', { text: '查看差异', in: '.panel' });
  await tap('save', { text: '保存', in: '.panel' }, { wait: 900 });
  await mark('toast', '#gvu-toast-host >>> .toast');
  await tap('panelClose2', gvu('.icon-btn[aria-label="关闭"]'), { wait: 900 });
  await statusReady('status', EDITED_GOLD);
  await snap('statusEdited');
}
