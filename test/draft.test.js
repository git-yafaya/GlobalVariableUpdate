// 数据页草稿的测试：成员改名、新增、删除时记下的原名，以及按原名求出的补丁与字段状态。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPatch, parseStructureEntry } from '../src/core.js';
import {
  addMember,
  changeAt,
  changesOf,
  collectErrors,
  createDraft,
  limitText,
  memberNameError,
  parseSource,
  removeMember,
  renameMember,
  revertLeaf,
  setValue,
  stepValue,
} from '../src/ui/pages/data/draft.js';

const STRUCTURE = JSON.stringify({ hp: 'int 0..100', 默契: 'num 0..1', 组: { '*': { 人: { '*': 'int' } } } });

function load() {
  const parsed = parseStructureEntry(STRUCTURE, 'demo');
  assert.equal(parsed.ok, true, parsed.error);
  return { schema: parsed.decl.schema, loaded: { hp: 5, 默契: 0.5, 组: { 甲: { 人: { 张: 1 } }, 乙: { 人: {} } } } };
}

test('草稿：外层改名后改内层，补丁先挪外层再挪内层，结果与草稿相同；位置不变', () => {
  const { schema, loaded } = load();
  let draft = renameMember(createDraft(loaded), ['组'], '甲', '丙');
  draft = renameMember(draft, ['组', '丙', '人'], '张', '王');
  draft = setValue(draft, ['组', '丙', '人', '王'], 9);
  assert.deepEqual(Object.keys(draft.data.组), ['丙', '乙']);
  const changes = changesOf(schema, loaded, draft);
  assert.deepEqual(
    changes.map(change => [change.op, change.from ?? null, change.path]),
    [
      ['move', '/组/甲', '/组/丙'],
      ['move', '/组/丙/人/张', '/组/丙/人/王'],
      ['replace', null, '/组/丙/人/王'],
    ],
  );
  assert.deepEqual(applyPatch(schema, loaded, changes).data, draft.data);
  assert.equal(changeAt(schema, loaded, draft, ['组', '丙']), 'renamed');
  assert.equal(changeAt(schema, loaded, draft, ['组', '丙', '人', '王']), 'renamed');
  assert.equal(changeAt(schema, loaded, draft, ['组', '乙']), null);
});

test('草稿：改名后再删除即删除原成员；删除后同名新增按新增处理；改回原名没有修改', () => {
  const { schema, loaded } = load();
  let draft = removeMember(renameMember(createDraft(loaded), ['组'], '甲', '丙'), ['组'], '丙');
  assert.deepEqual(changesOf(schema, loaded, draft), [{ op: 'remove', path: '/组/甲' }]);
  draft = addMember(draft, ['组'], '甲', { 人: {} });
  assert.equal(changeAt(schema, loaded, draft, ['组', '甲']), 'new');
  assert.deepEqual(applyPatch(schema, loaded, changesOf(schema, loaded, draft)).data.组.甲, { 人: {} });
  const back = renameMember(renameMember(createDraft(loaded), ['组'], '甲', '丙'), ['组'], '丙', '甲');
  assert.deepEqual(changesOf(schema, loaded, back), []);
});

test('草稿：单个字段还原；数字框输入的非数字记为错误；成员名规则', () => {
  const { schema, loaded } = load();
  let draft = setValue(createDraft(loaded), ['hp'], 'abc');
  assert.deepEqual(collectErrors(schema, draft.data), { '/hp': '应为整数' });
  assert.equal(changeAt(schema, loaded, draft, ['hp']), 'changed');
  draft = revertLeaf(schema, loaded, draft, ['hp']);
  assert.equal(draft.data.hp, 5);
  assert.deepEqual(changesOf(schema, loaded, draft), []);
  assert.equal(memberNameError('', []), '名称不能为空');
  assert.equal(memberNameError('a.b', []), '名称不能包含 . [ ]');
  assert.equal(memberNameError('__proto__', []), '名称不能使用保留字');
  assert.equal(memberNameError('甲', ['甲']), '已有同名成员');
  assert.equal(memberNameError('a/b', ['甲']), null);
});

test('草稿：步进去掉浮点误差并取边界；源码按结构校验并报出路径', () => {
  const { schema } = load();
  assert.equal(stepValue(schema.children.默契, 0.07, 1), 0.08);
  assert.equal(stepValue(schema.children.默契, 1, 1), 1);
  assert.equal(stepValue(schema.children.hp, 0, -1), 0);
  assert.equal(stepValue(schema.children.hp, 5, 1), 6);
  assert.deepEqual(parseSource(schema, '{"hp": 500}', JSON.parse), { ok: true, value: { hp: 100, 默契: 0, 组: {} } });
  assert.deepEqual(parseSource(schema, '{"组": {"甲": {"人": {"张": "x"}}}}', JSON.parse), { ok: false, error: '/组/甲/人/张：应为整数' });
  assert.match(parseSource(schema, '{', JSON.parse).error, /^无法解析：/);
});

test('草稿：约束提示按类型给出范围、字数或项数，超出时标记', () => {
  assert.deepEqual(limitText({ type: 'int', min: 0, max: 100 }, 5), { text: '0–100', over: false });
  assert.deepEqual(limitText({ type: 'str', maxLength: 3 }, '一二三四'), { text: '4/3', over: true });
  assert.deepEqual(limitText({ type: 'str[]', maxItems: 2 }, ['a', 'b']), { text: '2/2', over: false });
  assert.equal(limitText({ type: 'str' }, '甲'), null);
  assert.equal(limitText({ type: 'enum', options: ['a'] }, 'a'), null);
});
