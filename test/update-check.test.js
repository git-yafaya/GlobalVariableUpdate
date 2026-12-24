import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

globalThis.window = { parent: { document: {} } };
const { canUpdate, checkForUpdate, compareVersions, installUpdate, retarget, takeUpdateResult } = await import('../src/update-check.js');

const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });

test('compareVersions 按数字比较，不按字符串', () => {
  assert.ok(compareVersions('0.10.0', '0.9.9') > 0);
  assert.ok(compareVersions('0.7.0', '0.7.1') < 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.throws(() => compareVersions('v0.7.0', '0.7.0'));
});

test('checkForUpdate 有新版本时报告 newer', async () => {
  const urls = [];
  const result = await checkForUpdate('0.7.0', async url => (urls.push(url), reply(200, { version: '0.8.0' })));
  assert.deepEqual(result, { latest: '0.8.0', newer: true });
  assert.equal(urls[0], 'https://cdn.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/package.json');
});

test('checkForUpdate 已是最新或运行的是更新的开发版时不报告', async () => {
  assert.equal((await checkForUpdate('0.7.0', async () => reply(200, { version: '0.7.0' }))).newer, false);
  assert.equal((await checkForUpdate('0.8.0', async () => reply(200, { version: '0.7.0' }))).newer, false);
});

test('checkForUpdate 主地址失败时换备用地址', async () => {
  const hosts = [];
  const result = await checkForUpdate('0.7.0', async url => {
    hosts.push(new URL(url).host);
    if (hosts.length === 1) throw new TypeError('Failed to fetch');
    return reply(200, { version: '0.7.1' });
  });
  assert.deepEqual(hosts, ['cdn.jsdelivr.net', 'testingcf.jsdelivr.net']);
  assert.equal(result.latest, '0.7.1');
});

test('checkForUpdate 两个地址都失败或内容不对时抛出错误', async () => {
  await assert.rejects(checkForUpdate('0.7.0', async () => reply(404, {})), /HTTP 404/);
  await assert.rejects(checkForUpdate('0.7.0', async () => reply(200, { version: 'latest' })), /格式/);
});

const address = (ref, host = 'cdn') => `https://${host}.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@${ref}/dist/gvu.js`;
const loader = (first, second = first) => `try {\n  await import('${address(first)}');\n} catch {\n  await import('${address(second, 'testingcf')}');\n}\n`;

test('retarget 保留 latest，版本号按原来的位数换新，认不出的写法返回 null', () => {
  assert.equal(retarget(loader('latest'), '0.9.1'), loader('latest'));
  assert.equal(retarget(loader('0.7', 'latest'), '0.10.1'), loader('0.10', 'latest'));
  assert.equal(retarget(loader('0.7.4'), '0.9.1'), loader('0.9.1'));
  assert.equal(retarget(loader('0'), '1.2.3'), loader('1'));
  for (const text of [loader('main'), loader('latest', '2bd6900'), 'await import(`http://127.0.0.1:8765/gvu.js`);', 'about:srcdoc']) assert.equal(retarget(text, '0.9.1'), null);
});

/** 假脚本库：本脚本放在全局脚本的文件夹里，旁边另有一个不能动的脚本。 */
function library(content, { type = 'global' } = {}) {
  const trees = { global: [], preset: [], character: [] };
  trees[type] = [{ type: 'script', id: 'other', content: loader('0.7') }, { type: 'folder', id: 'f', scripts: [{ type: 'script', id: 'gvu', enabled: true, content, data: { gvu_theme: 'fir' } }] }];
  const writes = [];
  globalThis.getScriptId = () => 'gvu';
  globalThis.getScriptTrees = option => structuredClone(trees[option.type]);
  globalThis.updateScriptTreesWith = (updater, option) => {
    writes.push(option.type);
    trees[option.type] = updater(structuredClone(trees[option.type]));
  };
  return { trees, writes };
}

function session() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

const file = version => ({ ok: true, status: 200, text: async () => `// GlobalVarUpdate（GVU）${version}：全局世界书变量更新。\nvar a;` });

async function install(loadedRef, content, response) {
  const lib = library(content);
  const calls = [];
  const store = session();
  let reloads = 0;
  const result = await installUpdate('0.9.0', {
    loadedUrl: address(loadedRef),
    fetchImpl: async (url, options) => (calls.push([url, options.cache]), response),
    session: store,
    reload: () => (reloads += 1),
  }).catch(error => error);
  return { ...lib, calls, store, result, reloads };
}

test('installUpdate 用 latest 时刷新缓存后重新载入，不改脚本', async () => {
  const run = await install('latest', loader('latest'), file('0.9.0'));
  assert.equal(run.result, true);
  assert.deepEqual(run.calls, [[address('latest'), 'reload']]);
  assert.deepEqual([run.reloads, run.writes], [1, []]);
  assert.equal(takeUpdateResult('0.9.0', run.store), 'updated');
  assert.equal(takeUpdateResult('0.9.0', run.store), null);
});

test('installUpdate 固定次版本时只改本脚本的地址，由酒馆助手重新载入', async () => {
  const run = await install('0.7', loader('0.7', 'latest'), file('0.9.0'));
  assert.deepEqual(run.calls, [[address('0.9'), 'reload']]);
  assert.deepEqual([run.reloads, run.writes], [0, ['global']]);
  const [other, folder] = run.trees.global;
  assert.equal(other.content, loader('0.7'));
  assert.deepEqual(folder.scripts[0], { type: 'script', id: 'gvu', enabled: true, content: loader('0.9', 'latest'), data: { gvu_theme: 'fir' } });
});

test('installUpdate 下载失败、内容不对或尚未同步时不改动脚本', async () => {
  const cases = [[{ ok: false, status: 404 }, /HTTP 404/], [{ ok: true, text: async () => '<html>' }, /不是 GVU 脚本/], [file('0.8.0'), false]];
  for (const [response, expected] of cases) {
    const run = await install('0.7', loader('0.7'), response);
    if (expected === false) assert.equal(run.result, false);
    else assert.match(run.result.message, expected);
    assert.deepEqual([run.reloads, run.writes, takeUpdateResult('0.7.4', run.store)], [0, [], null]);
  }
});

test('canUpdate 只认经安装地址载入且在脚本库中的脚本', () => {
  library(loader('latest'), { type: 'character' });
  assert.equal(canUpdate('0.9.0', address('latest')), true);
  assert.equal(canUpdate('0.9.0', 'http://127.0.0.1:8765/gvu.js'), false);
  globalThis.getScriptId = () => 'missing';
  assert.equal(canUpdate('0.9.0', address('latest')), false);
});

test('takeUpdateResult 重新载入后仍是旧版本时报告 stale', () => {
  const store = session();
  store.setItem('gvu_pending_update', '0.9.0');
  assert.equal(takeUpdateResult('0.8.0', store), 'stale');
});

test('gvu.js 第一行的版本号能被更新前的核对读出', async () => {
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const text = await readFile(new URL('../dist/gvu.js', import.meta.url), 'utf8');
  library(loader('latest'));
  assert.equal(await installUpdate(version, { loadedUrl: address('latest'), fetchImpl: async () => ({ ok: true, text: async () => text }), session: session(), reload: () => {} }), true);
});
