// 调试记录：已知错误的说明，以及刷新页面后保留上次的记录。
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const KEY = 'gvu_debug_log';
const stored = new Map();
const sessionStorage = {
  getItem: key => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, value),
  removeItem: key => stored.delete(key),
};
globalThis.window = { parent: { document: {}, sessionStorage } };

let loads = 0;
const load = () => import(`../src/debug-log.js?load=${++loads}`);
const settled = () => new Promise(resolve => setTimeout(resolve));

beforeEach(t => {
  stored.clear();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
});

test('已知的原始错误给出说明，GVU 自己写的原因和不认识的错误照原样', async () => {
  const { hintFor, readableReason } = await load();
  const messageOf = text => { try { JSON.parse(text); } catch (error) { return error.message; } };
  for (const text of ['<html>', '{"a":', '世界书']) assert.match(hintFor(messageOf(text)), /不是有效的 JSON/);
  assert.match(hintFor('"undefined" is not valid JSON'), /不是有效的 JSON/);
  assert.match(hintFor('ctx.uuidv4 is not a function'), /1\.18\.0/);
  assert.match(hintFor('Failed to fetch dynamically imported module: http://x/a.js'), /模块未能载入/);
  assert.match(hintFor('Failed to fetch'), /网络请求失败/);
  assert.match(hintFor('/api/settings/get 返回 403'), /拒绝了请求/);
  assert.match(hintFor('/api/settings/get 返回 500'), /服务器出错/);
  assert.equal(hintFor('文件不是有效的 JSON：Unexpected token'), null);
  assert.equal(hintFor(null), null);
  assert.equal(readableReason(new Error('x is null')), 'x is null');
});

test('刷新后保留上次的记录，没有新记录时一直保留，清空后不再出现', async () => {
  const first = await load();
  first.logError('导入失败', new Error('原因', { cause: '返回的字段：无' }));
  await settled();

  const second = await load();
  assert.deepEqual(second.debugEntries(), []);
  const [entry] = second.previousDebugEntries();
  assert.equal(entry.message, '导入失败');
  assert.equal(entry.reason, '原因');
  assert.match(entry.detail, /^返回的字段：无\nError: 原因/);

  const third = await load();
  assert.equal(third.previousDebugEntries().length, 1);
  third.logWarn('新的警告');
  third.clearDebugLog();
  await settled();
  assert.deepEqual([...third.debugEntries(), ...third.previousDebugEntries()], []);
  assert.deepEqual((await load()).previousDebugEntries(), []);
});

test('主页面抛出的错误也能记下原因', async () => {
  const { logWarn, debugEntries } = await load();
  logWarn('请求失败', { name: 'TypeError', message: 'Failed to fetch', stack: 'at page' });
  assert.deepEqual([debugEntries()[0].reason, debugEntries()[0].detail], ['Failed to fetch', 'TypeError: Failed to fetch\nat page']);
});

test('保存的内容损坏或存储不可用时照常记录', async t => {
  stored.set(KEY, '{');
  t.mock.method(sessionStorage, 'setItem', () => { throw new Error('存储已满'); });
  const { logWarn, debugEntries, previousDebugEntries } = await load();
  assert.deepEqual(previousDebugEntries(), []);
  logWarn('警告');
  await settled();
  assert.equal(debugEntries().length, 1);
});
