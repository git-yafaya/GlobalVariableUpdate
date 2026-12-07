import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSchemaExport, parseSchemaPaste, parseStructureEntry, saveAsAction } from '../src/core.js';

const schema = { 姓名: ' str <= 8 ' };
const structureText = JSON.stringify(schema);
const envelope = { gvu结构: 1, id: 'source', 结构: schema, 初始变量: '' };

function rejected(result, reason) {
  assert.equal(result.ok, false);
  assert.match(result.error, reason);
}

test('结构导出往返：结构保留类型原写法，YAML、宏、注释与首尾空白保留原文', () => {
  const yaml = '姓名: "{{user}}" # 名称';
  const init = `  \n\`\`\`yaml\n${yaml}\n\`\`\`\r\n`;
  const checkedIds = [];
  const check = (id, structure, inits) => {
    checkedIds.push(id);
    return parseStructureEntry(structure, id, inits, text => {
      assert.equal(text, yaml);
      return { 姓名: '小白' };
    });
  };
  const exported = makeSchemaExport('source', `\`\`\`json\n${structureText}\n\`\`\``, [init], check);
  assert.deepEqual(exported, { ok: true, value: { ...envelope, 初始变量: init } });
  const pasted = parseSchemaPaste(JSON.stringify(exported.value), 'target', ['旧草稿'], check);
  assert.deepEqual(pasted, { ok: true, structureText: JSON.stringify(schema, null, 2), initTexts: [init], sourceId: 'source' });
  assert.deepEqual(checkedIds, ['source', 'target']);
});

test('初始变量导出：无条目留空，单条逐字保留，多条仅可选出一条非空原文', () => {
  const one = ' \r\n{"姓名":"小白"} \n';
  for (const [texts, expected] of [[[], ''], [[' \t\n'], ' \t\n'], [[one], one], [['\t', one, ''], one], [['  ', '\n'], '']]) {
    assert.deepEqual(makeSchemaExport('source', structureText, texts), { ok: true, value: { ...envelope, 初始变量: expected } });
  }
  rejected(makeSchemaExport('source', structureText, [one, '{}']), /多条非空初始变量/);
});

test('导出前校验当前 ID、结构和初始变量，返回原解析器的错误', () => {
  rejected(makeSchemaExport('stat_data', structureText, []), /保留名/);
  rejected(makeSchemaExport('source', '{', []), /合法的 JSON/);
  rejected(makeSchemaExport('source', '{"组":{"名":"错误类型"}}', []), /\/组\/名/);
  rejected(makeSchemaExport('source', structureText, ['{']), /\[GInitVar_source\].*无法解析/);
  rejected(makeSchemaExport('source', structureText, ['{"姓名":1}']), /\/姓名/);
});

test('粘贴裸结构保留代码围栏和现有全部初始条目，导出格式中的名称也可用作字段名', () => {
  const inits = ['{"id":"甲"}', '\n{"初始变量":"乙"}\n'];
  for (const marker of ['int', { 版本: 'str' }]) {
    const structure = { gvu结构: marker, id: 'str', 结构: { 名称: 'str' }, 初始变量: 'str' };
    const text = ` \n\`\`\`json\n${JSON.stringify(structure)}\n\`\`\`\n`;
    assert.deepEqual(parseSchemaPaste(text, 'target', inits), { ok: true, structureText: text, initTexts: inits, sourceId: null });
  }
});

test('粘贴本 ID 的导出 JSON：记录来源，用导出的空初始变量替换原有值', () => {
  const pasted = parseSchemaPaste(JSON.stringify(envelope), 'source', ['{"姓名":"甲"}']);
  assert.deepEqual(pasted, { ok: true, structureText: JSON.stringify(schema, null, 2), initTexts: [''], sourceId: 'source' });
});

test('粘贴非法 JSON、无效裸结构、与当前初始变量不符的裸结构都带原因拒绝', () => {
  rejected(parseSchemaPaste('{"姓名":', 'target', []), /JSON：.+/);
  rejected(parseSchemaPaste('[]', 'target', []), /JSON 对象/);
  rejected(parseSchemaPaste('{"姓名":"错"}', 'target', []), /\/姓名/);
  rejected(parseSchemaPaste(structureText, 'target', ['{"旧字段":0}']), /\[GInitVar_target\].*\/旧字段/);
});

test('粘贴导出格式：检查版本、来源 ID、结构对象、初始变量原文及其与结构的相容性', () => {
  for (const [change, reason] of [
    [{ gvu结构: 2 }, /版本/],
    [{ id: undefined }, /来源 ID/],
    [{ id: 'stat_data' }, /保留名/],
    [{ 结构: [] }, /结构.*对象/],
    [{ 初始变量: {} }, /初始变量.*字符串/],
    [{ 初始变量: undefined }, /初始变量.*字符串/],
    [{ 结构: { 姓名: '未知类型' } }, /\/姓名/],
    [{ 初始变量: '{"姓名":1}' }, /\[GInitVar_target\].*\/姓名/],
  ]) {
    rejected(parseSchemaPaste(JSON.stringify({ ...envelope, ...change }), 'target', []), reason);
  }
});

test('另存目标：原书原 ID 等同保存，同书不同 ID 或不同世界书按目标是否存在决定', () => {
  const current = { worldbook: '原书', id: 'source' };
  assert.equal(saveAsAction(current, { ...current }, true), 'save');
  assert.equal(saveAsAction(current, { ...current }, false), 'save');
  for (const target of [{ ...current, id: 'target' }, { ...current, worldbook: '其他书' }, { worldbook: '其他书', id: 'target' }]) {
    assert.equal(saveAsAction(current, target, false), 'create');
    assert.equal(saveAsAction(current, target, true), 'overwrite');
  }
});
