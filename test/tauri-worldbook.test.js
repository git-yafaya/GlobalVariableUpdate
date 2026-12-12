// 模拟 TauriTavern 2.5.1 的世界书工作副本。API 读磁盘，缓存与等待保存的修改分别保留。
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const book = content => ({ entries: {
  0: { uid: 0, comment: '人物', content, disable: false },
  1: { uid: 1, comment: '[GSchema_demo]', content: '{"x":"int"}', disable: true },
} });
const target = [{ uid: 0, comment: '人物' }];
const env = {};
const cache = new Map();
function edit(name, data) {
  cache.set(name, data);
  env.pending.set(name, data);
}
const worldInfo = {
  worldInfoCache: { get: name => structuredClone(cache.get(name)), has: name => cache.has(name) },
  world_names: ['书'],
  selected_world_info: ['书'],
  async flushWorldInfoSaves(reason, names) {
    assert.deepEqual(names, ['书']);
    env.calls.push('flush');
    if (env.flushError) throw new Error('落盘失败');
    for (const name of names) {
      if (env.pending.has(name)) env.disk[name] = structuredClone(env.pending.get(name));
      env.pending.delete(name);
    }
    env.onFlush?.();
  },
  async saveWorldInfo(name, data, immediately) {
    assert.equal(immediately, true);
    env.calls.push('save');
    edit(name, data);
    if (env.saveError) throw new Error('写入失败');
    await this.flushWorldInfoSaves('worldinfo_immediate_save', [name]);
    env.afterSave?.();
  },
};
const parent = {
  __TAURITAVERN__: {},
  document: {
    baseURI: 'tauri://localhost/',
    getElementById: id => id === 'world_editor_select' ? { selectedOptions: [{ value: '0', text: '书' }] } : null,
  },
  Function: function () {
    return async url => {
      assert.equal(url, 'tauri://localhost/scripts/world-info.js');
      return worldInfo;
    };
  },
  SillyTavern: { getContext: () => ({
    getRequestHeaders: () => ({}),
    getWorldInfoNames: () => Object.keys(env.disk),
    reloadWorldInfoEditor: name => env.reloads.push(name),
  }) },
  fetch: async (url, { body }) => {
    if (url === '/api/settings/get') return { ok: true, json: () => ({ world_names: Object.keys(env.disk) }) };
    assert.equal(url, '/api/worldinfo/get', '不得绕开宿主队列写入');
    env.calls.push('get');
    if (env.readError) return { ok: false, status: 500 };
    const data = structuredClone(env.disk[JSON.parse(body).name] ?? { entries: {} });
    env.onRead?.();
    return { ok: true, json: () => data };
  },
};
globalThis.window = { parent };
globalThis.updateVariablesWith = updater => { env.variables = updater(env.variables); };

const { setEntriesEnabled, saveCategoryEntry } = await import('../src/worldbook-io.js');
const { saveEntries } = await import('../src/entry-io.js');
const { buildPreview, recheckTargets, toPlan, startImport, writePending } = await import('../src/package-io.js');

beforeEach(() => {
  cache.clear();
  worldInfo.world_names.splice(0, Infinity, '书');
  worldInfo.selected_world_info.splice(0, Infinity, '书');
  Object.assign(env, {
    disk: { 书: book('原文') }, calls: [], reloads: [], variables: {}, pending: new Map(),
    flushError: false, saveError: false, readError: false, onRead: null, afterSave: null, onFlush: null,
  });
});

test('TauriTavern 开关、分类、结构写回均只保存当前书，完成后从磁盘核对', async () => {
  edit('书', book('待保存'));
  edit('另一本', book('不动'));
  await setEntriesEnabled('书', target, false);
  await saveCategoryEntry('书', null, '{"gvu分类":1,"分类":[]}');
  const edits = [{ uid: 1, kind: 'structure', baseline: '{"x":"int"}', content: '{"x":"num"}' }];
  await saveEntries({ worldbook: '书', id: 'demo', structureUid: 1 }, edits, () => ({ ok: true }));
  assert.deepEqual(env.calls, Array(3).fill(['flush', 'get', 'save', 'flush', 'get']).flat());
  assert.deepEqual(env.reloads, ['书', '书', '书']);
  assert.deepEqual([...env.pending.keys()], ['另一本']);
  assert.equal(env.disk.书.entries[0].content, '待保存');
  assert.equal(env.disk.书.entries[0].disable, true);
  assert.equal(env.disk.书.entries[1].content, edits[0].content);
  assert.equal(env.disk.书.entries[2].disable, true);
});

test('TauriTavern 旧修改保存失败或读取期间出现新编辑时不写入', async () => {
  env.flushError = true;
  await assert.rejects(setEntriesEnabled('书', target, false), /待保存修改.*落盘失败/);
  env.flushError = false;
  env.onRead = () => edit('书', book('新编辑'));
  await assert.rejects(setEntriesEnabled('书', target, false), error => error.stale && /新修改/.test(error.message));
  assert.deepEqual(env.calls, ['flush', 'flush', 'get']);
  assert.equal(env.pending.get('书').entries[0].content, '新编辑');
});

test('TauriTavern 刷新旧修改时更新事件触发了新编辑，绝不以磁盘旧稿将其覆盖', async () => {
  edit('书', book('旧稿'));
  env.onFlush = () => edit('书', book('事件中的修改'));
  await assert.rejects(setEntriesEnabled('书', target, false), error => error.stale);
  assert.deepEqual(env.disk.书, book('旧稿'));
  assert.deepEqual(env.pending.get('书'), book('事件中的修改'));
  assert.equal(env.calls.includes('save'), false);
});

test('TauriTavern 读回期间出现新编辑时保留工作副本并提示', async () => {
  env.afterSave = () => { env.onRead = () => edit('书', book('新编辑')); };
  const { notice } = await setEntriesEnabled('书', target, false);
  assert.match(notice, /已保留编辑器内容/);
  assert.deepEqual(env.pending.get('书'), book('新编辑'));
  assert.deepEqual(env.reloads, []);
});

test('TauriTavern 保存期间编辑、读回失败时均不清工作副本或重载编辑器', async () => {
  env.afterSave = () => edit('书', book('新草稿'));
  await assert.rejects(setEntriesEnabled('书', target, false), /保存期间有新修改/);
  assert.equal(env.pending.get('书').entries[0].content, '新草稿');
  env.afterSave = () => { env.readError = true; };
  await assert.rejects(setEntriesEnabled('书', target, false), /读回失败/);
  assert.equal(cache.get('书').entries[0].content, '新草稿');
  assert.deepEqual(env.reloads, []);
});

async function previewOverwrite() {
  const pkg = { 名称: '示例', 世界书: [{ 名称: '书', 内容: book('包内'), 正则: [] }], 正则: [] };
  const preview = await buildPreview(pkg, null);
  preview.books[0].choice = 'overwrite';
  const plan = toPlan(preview.books, [], []);
  assert.equal(await recheckTargets(preview, plan), null);
  return { pkg, plan };
}

test('TauriTavern 导入前后均核对目标，预览后的编辑不被整本覆盖', async () => {
  edit('书', book('预览前'));
  const { pkg, plan } = await previewOverwrite();
  assert.deepEqual(plan.books[0].基线, book('预览前'));
  edit('书', book('预览后'));
  await startImport(pkg, plan, null);
  assert.equal(plan.books[0].状态, '未写入');
  assert.deepEqual(env.disk.书, book('预览后'));
  assert.equal(env.calls.includes('save'), false);
});

test('TauriTavern 导入保存失败保留未确认状态，手动重试先保存工作副本再核对，不重复写入', async () => {
  const { pkg, plan } = await previewOverwrite();
  env.saveError = true;
  await startImport(pkg, plan, null);
  assert.equal(plan.books[0].状态, '未确认');
  assert.match(plan.books[0].错误, /写入失败/);
  assert.deepEqual(env.pending.get('书'), book('包内'));
  assert.deepEqual(env.reloads, []);
  env.saveError = false;
  await writePending(pkg, plan, null);
  assert.equal(plan.books[0].状态, '已写入');
  assert.equal(env.variables.导入记录.示例.世界书.书.名称, '书');
  assert.equal(env.calls.filter(call => call === 'save').length, 1);
  assert.deepEqual(env.reloads, ['书']);
});

test('TauriTavern 新建书经宿主写入、读回并同步名单，不会自动开启或选中第 0 本书', async t => {
  env.disk = {};
  worldInfo.world_names.length = 0;
  worldInfo.selected_world_info.length = 0;
  const select = () => ({ options: [], selectedOptions: [], add(option) { this.options.push(option); } });
  const selects = { world_info: select(), world_editor_select: select() };
  t.mock.method(parent.document, 'getElementById', id => selects[id]);
  parent.Option = class {
    constructor(text, value, defaultSelected, selected) { Object.assign(this, { text, value, selected }); }
  };
  const pkg = { 名称: '示例', 世界书: [{ 名称: '书', 内容: book('新书'), 正则: [] }], 正则: [] };
  const preview = await buildPreview(pkg, null);
  const plan = toPlan(preview.books, [], []);
  assert.equal(await recheckTargets(preview, plan), null);
  await startImport(pkg, plan, null);
  assert.equal(plan.books[0].状态, '已写入');
  assert.deepEqual(env.calls, ['flush', 'get', 'save', 'flush', 'get']);
  assert.deepEqual(worldInfo.world_names, ['书']);
  for (const list of Object.values(selects)) {
    assert.equal(list.options[0].text, '书');
    assert.equal(list.options[0].selected, false);
  }
  assert.deepEqual(env.reloads, []);
});
