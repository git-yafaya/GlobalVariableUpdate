// 世界书页的读写测试：用假的 SillyTavern 上下文和服务器，核对条目开关、分类条目的新建与修改、读回核对和别处改动时的拒绝。
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const tavernRoot = mkdtempSync(join(tmpdir(), 'gvu-tavern-'));
mkdirSync(join(tavernRoot, 'scripts'));
writeFileSync(join(tavernRoot, 'scripts', 'world-info.js'), 'export const worldInfoCache = new Map(), world_names = [], selected_world_info = [];\n');
const worldInfo = await import(pathToFileURL(join(tavernRoot, 'scripts', 'world-info.js')));
after(() => rmSync(tavernRoot, { recursive: true }));

const env = {};
function reset() {
  worldInfo.worldInfoCache.clear();
  Object.assign(env, { books: {}, requests: [], ignoreWrites: false, editorReloads: [], editing: '书' });
}
reset();

const reply = value => ({ ok: true, json: async () => structuredClone(value) });
Object.assign(globalThis, {
  window: globalThis,
  document: { baseURI: pathToFileURL(`${tavernRoot}/`).href, body: { dataset: {} }, querySelector: () => null, getElementById: () => ({ selectedOptions: [{ value: '0', text: env.editing }] }) },
  fetch: async (url, { body }) => {
    const data = JSON.parse(body);
    env.requests.push(url);
    if (url === '/api/settings/get') return reply({ world_names: Object.keys(env.books) });
    if (url === '/api/worldinfo/get') return reply(env.books[data.name] ?? { entries: {} });
    if (url === '/api/worldinfo/edit') {
      if (!env.ignoreWrites) env.books[data.name] = structuredClone(data.data);
      return reply({});
    }
    throw new Error(`未模拟的请求 ${url}`);
  },
  SillyTavern: {
    getContext: () => ({
      getRequestHeaders: () => ({}),
      reloadWorldInfoEditor: name => env.editorReloads.push(name),
    }),
  },
});

const io = await import('../src/worldbook-io.js');
const { createInitEntry, saveEntries } = await import('../src/entry-io.js');
const { PENDING_SAVE_WAIT_MS } = await import('../src/package-io.js');

beforeEach(reset);

const entry = (uid, comment, extra = {}) => ({ uid, comment, content: `正文${uid}`, disable: false, displayIndex: uid, key: ['词'], constant: true, order: 100, ...extra });
const quick = t => t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));

test('批量开关条目：只改各条目的 disable，写后读回并刷新缓存，不下载整份设置', async t => {
  quick(t);
  env.books.书 = { entries: { 0: entry(0, '世界观'), 1: entry(1, '人物', { disable: true }), 2: entry(2, '地点') } };
  worldInfo.worldInfoCache.set('书', structuredClone(env.books.书));
  const { book, notice } = await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }, { uid: 1, comment: '人物' }], false);
  assert.equal(notice, null);
  assert.deepEqual(Object.values(env.books.书.entries).map(item => item.disable), [true, true, false]);
  assert.equal(env.books.书.entries[0].content, '正文0');
  assert.deepEqual(book, env.books.书);
  assert.deepEqual(worldInfo.worldInfoCache.get('书'), env.books.书);
  assert.deepEqual(env.editorReloads, ['书']);
  env.editing = '别的书';
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], true);
  assert.deepEqual(env.editorReloads, ['书'], '编辑器开着别的书时不切过来');
  assert.equal(env.requests.includes('/api/settings/get'), false);
});

test('只有同书修改未落盘时才等延时保存，随后按最新版本写入，保留其他条目', async t => {
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
    waits.push(ms);
    assert.equal(env.requests.includes('/api/worldinfo/edit'), false);
    env.books.书 = structuredClone(worldInfo.worldInfoCache.get('书'));
    queueMicrotask(resolve);
  });
  env.books.书 = { entries: { 0: entry(0, '世界观'), 1: entry(1, '人物') } };
  worldInfo.worldInfoCache.set('书', structuredClone(env.books.书));
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], false);
  assert.deepEqual(waits, []);
  env.requests.length = 0;
  worldInfo.worldInfoCache.get('书').entries[1].content = '编辑器中的修改';
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], true);
  assert.deepEqual(waits, [PENDING_SAVE_WAIT_MS]);
  assert.equal(env.books.书.entries[0].disable, false);
  assert.equal(env.books.书.entries[1].content, '编辑器中的修改');
});

test('等过一轮页面缓存仍与服务器不同（如在别的设备上改过这本书）时，按服务器内容照常写入，写后再等一轮读回', async t => {
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
    waits.push(ms);
    queueMicrotask(resolve);
  });
  const structure = entry(1, '[GSchema_demo]', { content: '{"x":"int"}' });
  env.books.书 = { entries: { 0: entry(0, '世界观'), 1: structure } };
  const stale = structuredClone(env.books.书);
  stale.entries[0].content = '旧缓存';
  worldInfo.worldInfoCache.set('书', structuredClone(stale));
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], false);
  assert.deepEqual(waits, [PENDING_SAVE_WAIT_MS, PENDING_SAVE_WAIT_MS]);
  assert.equal(env.books.书.entries[0].disable, true);
  assert.equal(env.books.书.entries[0].content, '正文0');
  // 写后缓存换成服务器内容，之后的开关不再等待
  waits.length = 0;
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], true);
  assert.deepEqual(waits, []);

  worldInfo.worldInfoCache.set('书', structuredClone(stale));
  waits.length = 0;
  const target = { worldbook: '书', id: 'demo', structureUid: 1 };
  const edits = [{ uid: 1, kind: 'structure', baseline: structure.content, content: '{"x":"num"}' }];
  await saveEntries(target, edits, () => ({ ok: true }));
  assert.deepEqual(waits, [PENDING_SAVE_WAIT_MS, PENDING_SAVE_WAIT_MS]);
  assert.equal(env.books.书.entries[1].content, '{"x":"num"}');
  assert.equal(env.books.书.entries[0].content, '正文0');
});

test('切页后同书开关、分类、结构写回和重新读取依次执行，前一项失败不阻塞后面的操作', async t => {
  quick(t);
  const structure = entry(2, '[GSchema_demo]', { content: '{"x":"int"}' });
  env.books.书 = { entries: { 0: entry(0, '甲'), 1: entry(1, '乙'), 2: structure } };
  const target = { worldbook: '书', id: 'demo', structureUid: 2, baselineStructure: structure.content };
  const category = '{"gvu分类":1,"分类":[]}';
  const results = await Promise.all([
    io.setEntriesEnabled('书', [{ uid: 0, comment: '甲' }], false),
    assert.rejects(io.setEntriesEnabled('书', [{ uid: 1, comment: '旧标题' }], false), /改了标题/),
    io.setEntriesEnabled('书', [{ uid: 1, comment: '乙' }], false),
    io.saveCategoryEntry('书', null, category),
    createInitEntry(target, '{"x":0}'),
    io.readWorldbook('书'),
  ]);
  const book = results.at(-1);
  assert.deepEqual(book, env.books.书);
  assert.equal(book.entries[0].disable, true);
  assert.equal(book.entries[1].disable, true);
  assert.equal(book.entries[3].content, category);
  assert.equal(book.entries[4].comment, '[GInitVar_demo] 初始变量');
});

test('新建初始变量时结构已在别处改变，保留最新结构，拒绝写入旧字段', async () => {
  env.books.书 = { entries: { 0: entry(0, '[GSchema_demo]', { content: '{"y":"str"}' }) } };
  const target = { worldbook: '书', id: 'demo', structureUid: 0, baselineStructure: '{"x":"int"}' };
  await assert.rejects(createInitEntry(target, '{"x":0}'), error => error.stale && /结构条目/.test(error.message));
  assert.equal(env.requests.includes('/api/worldinfo/edit'), false);
});

test('启用时读回的条目已消失或改名，即使 disable 为假也不能确认', async t => {
  const fetch = globalThis.fetch;
  let readBack;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const response = await fetch(url, options);
    if (url === '/api/worldinfo/edit') env.books.书 = readBack;
    return response;
  });
  for (readBack of [{ entries: {} }, { entries: { 0: entry(0, '新标题') } }]) {
    env.books.书 = { entries: { 0: entry(0, '原条目', { disable: true }) } };
    await assert.rejects(io.setEntriesEnabled('书', [{ uid: 0, comment: '原条目' }], true), /未能确认写入/);
  }
});

test('同名条目 UID 缺失或重复时拒绝写入，不把开关落到第一条', async () => {
  for (const uid of [undefined, '1']) {
    env.books.书 = { entries: { 0: entry(1, ''), 1: entry(uid, '') } };
    await assert.rejects(io.setEntriesEnabled('书', [{ uid, comment: '' }], false), error => error.stale && /UID/.test(error.message));
  }
  assert.equal(env.requests.includes('/api/worldinfo/edit'), false);
});

test('条目已是目标状态时不写入', async () => {
  env.books.书 = { entries: { 0: entry(0, '世界观') } };
  await io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], true);
  assert.deepEqual(env.requests, ['/api/worldinfo/get']);
});

test('条目已被删除或改了标题、书已不存在时拒绝，并标为需要重新读取', async () => {
  env.books.书 = { entries: { 0: entry(0, '世界观（改）') } };
  for (const [name, target] of [['书', { uid: 0, comment: '世界观' }], ['书', { uid: 9, comment: '人物' }], ['已删除', { uid: 0, comment: '世界观' }]]) {
    await assert.rejects(io.setEntriesEnabled(name, [target], false), error => error.stale === true);
  }
  assert.equal(env.requests.includes('/api/worldinfo/edit'), false);
});

test('导入的书中键与 uid 不同时按 uid 找条目', async t => {
  quick(t);
  env.books.书 = { entries: { a: entry(5, '世界观') } };
  await io.setEntriesEnabled('书', [{ uid: 5, comment: '世界观' }], false);
  assert.equal(env.books.书.entries.a.disable, true);
});

test('写入被编辑器中尚未保存的修改覆盖时报告未能确认', async t => {
  quick(t);
  env.books.书 = { entries: { 0: entry(0, '世界观') } };
  env.ignoreWrites = true;
  await assert.rejects(io.setEntriesEnabled('书', [{ uid: 0, comment: '世界观' }], false), /未能确认写入/);
});

test('书中没有分类条目时新建一条：复制已有条目的字段，始终停用，不触发，排在最后', async t => {
  quick(t);
  env.books.书 = { entries: { 0: entry(0, '世界观'), 3: entry(3, '人物', { displayIndex: 7 }) } };
  await io.saveCategoryEntry('书', null, '{"gvu分类":1,"分类":[]}');
  const created = env.books.书.entries[4];
  assert.equal(created.uid, 4);
  assert.equal(created.displayIndex, 8);
  assert.equal(created.comment, '[GVU分类] 条目分类');
  assert.equal(created.content, '{"gvu分类":1,"分类":[]}');
  assert.equal(created.disable, true);
  assert.equal(created.constant, false);
  assert.deepEqual(created.key, []);
  assert.equal(created.order, 100);
  assert.equal(env.books.书.entries[0].content, '正文0');
});

test('修改已有分类条目时只换正文并保持停用；别处改动、新建或删除时拒绝', async t => {
  quick(t);
  const category = entry(2, '[GVU分类]', { content: '旧', disable: false });
  env.books.书 = { entries: { 0: entry(0, '世界观'), 2: category } };
  await io.saveCategoryEntry('书', { uid: 2, content: '旧' }, '新');
  assert.equal(env.books.书.entries[2].content, '新');
  assert.equal(env.books.书.entries[2].disable, true);
  assert.equal(env.books.书.entries[2].comment, '[GVU分类]');

  const stale = error => error.stale === true;
  await assert.rejects(io.saveCategoryEntry('书', { uid: 2, content: '旧' }, '再改'), stale);
  await assert.rejects(io.saveCategoryEntry('书', null, '再改'), stale);
  delete env.books.书.entries[2];
  await assert.rejects(io.saveCategoryEntry('书', { uid: 2, content: '新' }, '再改'), stale);
  env.books.空书 = { entries: {} };
  await assert.rejects(io.saveCategoryEntry('空书', null, '{}'), stale);
});

test('分类条目没有 content 字段时视同空正文，可以保存', async t => {
  quick(t);
  const category = entry(1, '[GVU分类]', { disable: true });
  delete category.content;
  env.books.书 = { entries: { 0: entry(0, '世界观'), 1: category } };
  await io.saveCategoryEntry('书', { uid: 1, content: '' }, '新');
  assert.equal(env.books.书.entries[1].content, '新');
});
