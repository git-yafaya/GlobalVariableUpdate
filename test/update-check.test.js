import assert from 'node:assert/strict';
import test from 'node:test';
import { checkForUpdate, compareVersions } from '../src/update-check.js';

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
