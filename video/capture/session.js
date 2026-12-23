// 截屏的公共部分：起酒馆和浏览器、准备角色与模型接口，并提供查找、点击、打字、截图等操作给各视频的流程使用。
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { ensureBrowser } from '@remotion/renderer';
import puppeteer from 'puppeteer-core';
import { USER } from '../src/lib/sim.js';
import { AVATAR, demoCharacter, startModel } from './demo.js';
import { startTavern } from './tavern.js';

const VIEW = { width: 1600, height: 900 };
const TAVERN_PORT = 8100;
const MODEL_PORT = 8199;
const MODEL_API = `http://127.0.0.1:${MODEL_PORT}/v1`;
/** 片中填写的 API 地址；请求发出前换成本地模型接口。 */
export const DEMO_API = 'https://api.example.com/v1';
const CHUNK = 3; // 回复逐段出现时每段的字数
const QUIET_WAIT_MS = 300; // 不截图时留给界面动画的时间
const INSTALL_CODE = (await readFile(new URL('../../README.md', import.meta.url), 'utf8')).match(/```js\n(try \{[\s\S]*?)\n```/)[1];
// 取已提交的构建和版本号：工作区里可能有做到一半、还没发布的改动
const committed = async path => (await promisify(execFile)('git', ['show', `HEAD:./${path}`], { cwd: new URL('../../', import.meta.url), maxBuffer: 2 ** 24 })).stdout;
const PANEL = '#gvu-panel-host >>> .panel';

/** 面板里的选择器。 */
export const gvu = selector => `${PANEL} ${selector}`;

/** 截一支视频：record 收到会话对象，照流程操作；操作失败时留一张“失败现场”。 */
export async function capture(tavernDir, name, record) {
  const out = fileURLToPath(new URL(`../public/capture/${name}/`, import.meta.url));
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const manifest = { frames: [], taps: {}, marks: {}, stills: [] };
  const model = await startModel(MODEL_PORT);
  let tavern;
  let browser;
  try {
    tavern = await startTavern(tavernDir, TAVERN_PORT);
    const status = await ensureBrowser();
    browser = await puppeteer.launch({ executablePath: status.path, args: ['--lang=zh-CN', '--hide-scrollbars=false'], defaultViewport: { ...VIEW, deviceScaleFactor: 2 } });
    const page = await browser.newPage();
    await prepare(page, tavern.url);
    await record(createSession(page, model, manifest, out)).catch(async error => {
      await page.screenshot({ path: `${out}失败现场.webp`, type: 'webp', quality: 60 });
      throw error;
    });
    await writeFile(new URL(`../src/capture/${name}.json`, import.meta.url), `${JSON.stringify(manifest, null, 1)}\n`);
    console.log(`${name}：共 ${manifest.frames.length + manifest.stills.length} 张画面，${Object.keys(manifest.taps).length} 次点击`);
  } finally {
    await browser?.close();
    await tavern?.stop();
    model.close();
  }
}

/** 准备：中文界面、玩家名、角色和头像、接到本地假模型，并打开与艾琳的聊天。 */
async function prepare(page, url) {
  await page.setContent(`<body style="margin:0;width:400px;height:400px">${AVATAR}`);
  const avatar = await (await page.$('svg')).screenshot({ encoding: 'base64' });
  // 安装代码里的地址照原样写，内容换成本仓库刚构建的同一个文件，截屏不依赖网络
  const script = await committed('dist/gvu.js');
  const packageJson = await committed('package.json');
  const answer = (request, contentType, body) => request.respond({ status: 200, contentType: `${contentType}; charset=utf-8`, headers: { 'access-control-allow-origin': '*' }, body });
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.url().endsWith('/dist/gvu.js')) answer(request, 'text/javascript', script);
    // 检查更新读的也是本仓库的版本号
    else if (request.url().endsWith('@latest/package.json')) answer(request, 'application/json', packageJson);
    else if (request.url().includes('/api/backends/chat-completions/')) request.continue({ postData: request.postData()?.replaceAll(DEMO_API, MODEL_API) });
    else request.continue();
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem('language', 'zh-cn'));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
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
    async ({ card, avatar, api }) => {
      const context = SillyTavern.getContext();
      const form = new FormData();
      for (const [key, value] of Object.entries(card)) form.append(key, value);
      form.append('avatar', new Blob([Uint8Array.from(atob(avatar), char => char.charCodeAt(0))], { type: 'image/png' }), 'a.png');
      const response = await fetch('/api/characters/create', { method: 'POST', headers: context.getRequestHeaders({ omitContentType: true }), body: form });
      if (!response.ok) throw new Error(`新建角色返回 ${response.status}`);
      const set = (selector, value) => $(selector).val(value).trigger('input').trigger('change');
      set('#main_api', 'openai');
      set('#chat_completion_source', 'custom');
      set('#custom_api_url_text', api);
      set('#custom_model_id', 'demo');
      $('#stream_toggle').prop('checked', true).trigger('input').trigger('change');
      // 自定义接口没有模型图标，酒馆会在名字旁显示问号
      $('#messageModelIconEnabled').prop('checked', false).trigger('input').trigger('change');
      $('#api_button_openai').trigger('click');
      await context.getCharacters();
      await context.selectCharacterById(SillyTavern.getContext().characters.findIndex(item => item.name === card.ch_name));
    },
    { card: demoCharacter, avatar, api: MODEL_API },
  );
  await page.waitForFunction(() => document.querySelector('#chat .mes[mesid="0"]') && !document.querySelector('.toast'), { timeout: 30_000 });
  await sleep(500);
}

/** 各视频共用的操作。quiet 为真时只操作、不截图也不登记，用来布置片子开始之前的状态。 */
function createSession(page, model, manifest, out) {
  const s = { page, quiet: false };
  /** 截一张，编号按出现顺序。 */
  s.snap = async (id, wait = 450) => {
    if (s.quiet) return sleep(QUIET_WAIT_MS);
    await sleep(wait);
    await page.screenshot({ path: `${out}${id}.webp`, type: 'webp', quality: 95 });
    manifest.frames.push(id);
    console.log(id);
  };
  /** 截一张单独展示的图（如手机端），不进逐帧播放的顺序。 */
  s.still = async (id, wait = 600) => {
    await sleep(wait);
    await page.screenshot({ path: `${out}${id}.webp`, type: 'webp', quality: 95 });
    manifest.stills.push(id);
  };
  /** 等元素可见；写法为 CSS 选择器（>>> 穿过影子根），或 {text, in} 按文字找。 */
  s.find = async target => {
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
  s.rectOf = async target => {
    const box = await (await s.find(target).catch(error => Promise.reject(new Error(`找不到 ${JSON.stringify(target)}`, { cause: error })))).boundingBox();
    return Object.fromEntries([['x', box.x], ['y', box.y], ['w', box.width], ['h', box.height]].map(([key, value]) => [key, Math.round(value * 10) / 10]));
  };
  s.mark = async (name, target) => (manifest.marks[name] = await s.rectOf(target));
  /** 按里面的文字找到外层容器（closest 为选择器），记下整个容器的位置。 */
  s.markAround = async (name, target, closest) => {
    const box = await (await (await s.find(target)).evaluateHandle((node, selector) => node.closest(selector), closest)).boundingBox();
    s.setMark(name, { x: box.x, y: box.y, w: box.width, h: box.height });
  };
  s.setMark = (name, rect) => (manifest.marks[name] = rect);
  /** 移到目标上（截一张悬停态），点下，再截点完的样子。 */
  s.tap = async (id, target, { ready, wait } = {}) => {
    const rect = await s.rectOf(target);
    if (!s.quiet) manifest.taps[id] = rect;
    await page.mouse.move(rect.x + rect.w / 2, rect.y + rect.h / 2, { steps: 4 });
    await s.snap(`${id}-hover`, 260);
    await page.mouse.down();
    await page.mouse.up();
    if (ready) await s.find(ready);
    await s.snap(id, wait);
  };
  /** 把面板内容滚到某一节，分几张截下，播放时连成滚动。 */
  s.scrollTo = async (id, target, steps = 8) => {
    const node = await s.find(target);
    const [from, to] = await node.evaluate(element => {
      const body = element.closest('.body');
      const top = body.scrollTop + element.getBoundingClientRect().top - body.getBoundingClientRect().top - 24;
      return [body.scrollTop, Math.min(top, body.scrollHeight - body.clientHeight)];
    });
    for (let i = 0; i < steps; i += 1) {
      const p = (i + 1) / steps;
      await node.evaluate((element, top) => (element.closest('.body').scrollTop = top), from + (to - from) * p * p * (3 - 2 * p));
      await s.snap(`${id}-${i}`, 60);
    }
  };
  /** 逐字输入，每个字一张。 */
  s.type = async (id, text) => {
    for (const [index, char] of [...text].entries()) {
      await page.keyboard.sendCharacter(char);
      await s.snap(`${id}-${index}`, 60);
    }
  };
  /** 全选输入框里的内容。 */
  s.selectAll = async () => {
    await page.keyboard.down('Meta');
    await page.keyboard.press('a', { commands: ['selectAll'] });
    await page.keyboard.up('Meta');
  };
  /** 输入框里一次粘贴整段。 */
  s.paste = async (id, text) => {
    await page.keyboard.sendCharacter(text);
    await s.snap(id);
  };
  /** 等模型收到请求。 */
  s.requested = () => model.requested();
  /** 放出各更新块，结束这次回复。 */
  s.answer = blocks => {
    for (const block of blocks) model.push(`\n\n${block.join('\n')}`);
    model.finish();
  };
  /** 模型逐段回复，每段一张；各更新块整段放出。 */
  s.reply = async (id, text, blocks) => {
    await model.requested();
    const chars = [...text];
    if (s.quiet) model.push(text);
    else for (let from = 0, index = 0; from < chars.length; from += CHUNK, index += 1) {
      model.push(chars.slice(from, from + CHUNK).join(''));
      await s.snap(`${id}-${index}`, 120);
    }
    s.answer(blocks);
  };
  /** 最后一条消息里的状态栏（作者正则生成的 iframe）中的一格。 */
  const statusCell = async key => {
    for (const frame of await page.$$('#chat .last_mes iframe')) {
      const cell = await (await frame.contentFrame())?.$(`#${key}`);
      if (cell) return cell;
    }
    throw new Error(`状态栏里没有 ${key}`);
  };
  /** 等状态栏显示出指定的金币数，记下整条和各格的位置。 */
  s.statusReady = async (name, gold) => {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const text = await statusCell('gold').then(cell => cell.evaluate(node => node.innerText)).catch(() => '');
      if (text.includes(String(gold))) break;
      if (Date.now() > deadline) throw new Error(`状态栏没有显示 ${gold}：${text}`);
      await sleep(150);
    }
    await sleep(500);
    const box = async target => {
      const { x, y, width, height } = await target.boundingBox();
      return { x, y, w: width, h: height };
    };
    for (const key of ['place', 'gold', 'bag']) s.setMark(`${name}.${key}`, await box(await statusCell(key)));
    s.setMark(name, await box(await (await statusCell('bag')).evaluateHandle(node => node.parentElement)));
  };
  /** 记下另一本世界书的状态栏，cell 为其中任意一格的 id。 */
  s.markStatus = async (name, cell) => {
    const { x, y, width, height } = await (await (await statusCell(cell)).evaluateHandle(node => node.parentElement)).boundingBox();
    s.setMark(name, { x, y, w: width, h: height });
  };

  // ───────── 两支视频都要走的步骤 ─────────

  /** 在酒馆助手里新建全局脚本，贴入 README 的安装代码并启用。 */
  s.install = async () => {
    await s.tap('extOpen', '#extensions-settings-button .drawer-toggle');
    await s.tap('thOpen', '::-p-xpath(//*[contains(@class, "inline-drawer-header")][contains(., "酒馆助手")])');
    await s.tap('scriptTab', { text: '脚本', in: '#extensions_settings, #extensions_settings2' });
    await s.tap('addScript', { text: '+ 脚本' });
    await s.mark('target.global', { text: '全局脚本库' });
    await s.tap('targetOk', { text: '确认' }, { ready: { text: '创建新脚本' }, wait: 700 });
    await s.tap('nameFocus', '::-p-xpath(//strong[.="脚本名称"]/following::input[1])');
    await s.type('nameType', 'GVU');
    await s.tap('codeFocus', 'textarea[placeholder*="JavaScript"]');
    await page.evaluate(code => document.execCommand('insertText', false, code), INSTALL_CODE);
    await s.snap('paste');
    await s.tap('editorOk', { text: '确认' }, { ready: { text: 'GVU' }, wait: 700 });
    const row = await page.evaluateHandle(() => {
      const name = [...document.querySelectorAll('#extensions_settings *, #extensions_settings2 *')].filter(node => node.innerText?.trim() === 'GVU' && node.getClientRects().length).at(-1);
      let node = name;
      while (!node.querySelector('input[type="checkbox"], .fa-toggle-on, .fa-toggle-off')) node = node.parentElement;
      node.id = 'capture-script';
      return node;
    });
    await row.dispose();
    await s.mark('script', '#capture-script');
    await s.tap('enable', '#capture-script :is(label, .fa-toggle-off, .fa-toggle-on)', { ready: { text: 'GVU 面板' }, wait: 1500 });
    await s.tap('extClose', '#extensions-settings-button .drawer-toggle');
    await s.mark('button', { text: 'GVU 面板', in: '#send_form' });
    await s.tap('wandOpen', '#extensionsMenuButton');
    await s.mark('wand', { text: 'GVU 面板', in: '#extensionsMenu' });
    await s.tap('wandClose', '#extensionsMenuButton');
  };
  /** 把 GVU 包文件拖进 GVU 包页。 */
  s.dropPackage = async pack => {
    const drag = types =>
      page.evaluate(
        ({ types, text, name }) => {
          const target = document.querySelector('#gvu-panel-host').shadowRoot.querySelector('.pk-root > *');
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(new File([text], `${name}.json`, { type: 'application/json' }));
          for (const type of types) target.dispatchEvent(new DragEvent(type, { bubbles: true, composed: true, cancelable: true, dataTransfer }));
        },
        { types, text: JSON.stringify(pack), name: pack.名称 },
      );
    await drag(['dragenter', 'dragover']);
    await s.snap('dragOver');
    await drag(['drop']);
    await s.find({ text: '将要写入', in: '.panel' });
  };
  s.openPanel = id => s.tap(id, { text: 'GVU 面板', in: '#send_form' }, { ready: PANEL, wait: 700 });
  s.closePanel = (id, options) => s.tap(id, gvu('.icon-btn[aria-label="关闭"]'), options);
  return s;
}
