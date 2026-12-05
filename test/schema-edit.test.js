// 结构页可视编辑的测试：叶的类型字符串往返、输入校验、结构树的增删改移，以及初始变量的读写。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLeaf, parseLeaf, parseStructureEntry, parseStructureText } from '../src/core.js';
import { initText, readInitData } from '../src/ui/pages/schema/init-data.js';
import {
  addChild,
  canRemove,
  changeLeafType,
  fieldNameError,
  leafSummary,
  limitFromText,
  makeLeaf,
  canMove,
  moveAt,
  optionError,
  rangeFromText,
  removeAt,
  renameAt,
  setNode,
  structureText,
  toBranch,
  toDynamic,
} from '../src/ui/pages/schema/ops.js';

const parse = text => {
  const parsed = parseStructureText(text);
  assert.equal(parsed.ok, true, parsed.error);
  return parsed.schema;
};
const read = schema => JSON.parse(structureText(schema));

test('类型字符串：规范写法解析后原样写回', () => {
  for (const source of ['int', 'int 0..100', 'int -10..10', 'num', 'num 0..1', 'num -0.5..0.5', 'str', 'str ≤8', 'bool', 'str[]', 'str[] ≤10', 'enum 甲|乙|丙', 'enum 单项']) {
    assert.equal(formatLeaf(parseLeaf(source)), source);
  }
});

test('类型字符串：<= 与多余空格解析后写成规范形式，约束不变', () => {
  assert.equal(formatLeaf(parseLeaf('str <= 8')), 'str ≤8');
  assert.equal(formatLeaf(parseLeaf('str[]<=10')), 'str[] ≤10');
  assert.equal(formatLeaf(parseLeaf('int   0..5')), 'int 0..5');
  assert.equal(formatLeaf(parseLeaf('enum 甲 | 乙')), 'enum 甲|乙');
  const leaf = parseLeaf('str[] <= 10');
  assert.deepEqual([leaf.type, leaf.maxItems], ['str[]', 10]);
});

test('类型字符串：makeLeaf 生成的叶写出后能被 parseLeaf 读回同样的约束', () => {
  const leaves = [
    makeLeaf('int'),
    makeLeaf('int', { min: -5, max: 5 }),
    makeLeaf('num', { min: 0, max: 0.5 }),
    makeLeaf('str', { limit: 12 }),
    makeLeaf('bool'),
    makeLeaf('str[]', { limit: 3 }),
    makeLeaf('enum', { options: ['甲', '乙'] }),
  ];
  for (const leaf of leaves) {
    const back = parseLeaf(formatLeaf(leaf));
    assert.equal(formatLeaf(back), formatLeaf(leaf));
    for (const key of ['type', 'min', 'max', 'maxLength', 'maxItems']) assert.equal(back[key], leaf[key], key);
    assert.deepEqual(back.options, leaf.options);
  }
});

test('类型字符串：没有范围、没有选项时取空约束；新选项叶有两个缺省选项', () => {
  assert.equal(formatLeaf(makeLeaf('int', { limit: 5, options: ['x'] })), 'int');
  assert.equal(formatLeaf(makeLeaf('str', { min: 1, max: 2 })), 'str');
  assert.equal(formatLeaf(makeLeaf('enum')), 'enum 选项一|选项二');
});

test('切换类型：保留能保留的约束', () => {
  assert.equal(formatLeaf(changeLeafType(parseLeaf('int 0..100'), 'num')), 'num 0..100');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('num 0..1'), 'int')), 'int 0..1');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('num 0.5..1'), 'int')), 'int');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('str ≤8'), 'str[]')), 'str[] ≤8');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('str[] ≤3'), 'str')), 'str ≤3');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('int 0..9'), 'str')), 'str');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('enum 甲|乙'), 'bool')), 'bool');
  assert.equal(formatLeaf(changeLeafType(parseLeaf('int'), 'enum')), 'enum 选项一|选项二');
  const same = parseLeaf('str <= 8');
  assert.equal(changeLeafType(same, 'str'), same);
});

test('摘要：每种类型的一行说明', () => {
  assert.equal(leafSummary(parseLeaf('int 0..100')), '整数 0–100');
  assert.equal(leafSummary(parseLeaf('num')), '数值');
  assert.equal(leafSummary(parseLeaf('str ≤8')), '文字 ≤8');
  assert.equal(leafSummary(parseLeaf('str')), '文字');
  assert.equal(leafSummary(parseLeaf('bool')), '开关');
  assert.equal(leafSummary(parseLeaf('str[] ≤10')), '文字列表 ≤10');
  assert.equal(leafSummary(parseLeaf('enum 甲|乙|丙')), '选项 甲/乙/丙');
});

test('范围输入：成对填写，最小不大于最大，整数只收整数，可为负数', () => {
  assert.deepEqual(rangeFromText('int', '', ' '), { ok: true });
  assert.deepEqual(rangeFromText('int', '-10', '10'), { ok: true, min: -10, max: 10 });
  assert.deepEqual(rangeFromText('num', '0', '0.5'), { ok: true, min: 0, max: 0.5 });
  assert.deepEqual(rangeFromText('int', '5', '5'), { ok: true, min: 5, max: 5 });
  assert.deepEqual(rangeFromText('int', '0', ''), { ok: false, pending: true, error: '最小和最大需同时填写' });
  assert.equal(rangeFromText('int', '0.5', '1').error, '应为整数');
  assert.equal(rangeFromText('num', 'a', '1').error, '应为数值');
  assert.equal(rangeFromText('num', '1e3', '2e3').error, '应为数值');
  assert.equal(rangeFromText('int', '9', '1').error, '最小不能大于最大');
  assert.equal(rangeFromText('int', '0', '1'.padEnd(30, '0')).error, '应为整数');
  assert.deepEqual(rangeFromText('int', '-0', '1'), { ok: true, min: 0, max: 1 });
});

test('上限输入：空为不限，否则是正整数', () => {
  assert.deepEqual(limitFromText(''), { ok: true });
  assert.deepEqual(limitFromText(' 8 '), { ok: true, limit: 8 });
  for (const bad of ['0', '-1', '1.5', 'a', '9'.repeat(20)]) assert.equal(limitFromText(bad).error, '应为正整数', bad);
});

test('选项和名称校验', () => {
  assert.equal(optionError('', ['甲']), '选项不能为空');
  assert.equal(optionError('甲|乙', []), '选项不能包含 |');
  assert.equal(optionError('甲', ['甲']), '已有同名选项');
  assert.equal(optionError('乙', ['甲']), null);
  assert.equal(fieldNameError('', []), '名称不能为空');
  assert.equal(fieldNameError('a.b', []), '名称不能包含 . [ ]');
  assert.equal(fieldNameError('constructor', []), '名称不能使用保留字');
  assert.equal(fieldNameError('*', []), '名称不能为 *');
  assert.equal(fieldNameError('甲', ['甲']), '已有同名字段');
  assert.equal(fieldNameError('乙', ['甲']), null);
});

const DEMO = JSON.stringify({
  枝A: { 叶1: 'int 0..100', 叶2: 'str <= 8' },
  动态枝B: { '*': { 叶3: 'str[] ≤10', 叶4: 'enum 甲|乙|丙' } },
  叶5: 'bool',
});

test('结构写回：没改动时叶沿用原写法，顺序不变', () => {
  assert.deepEqual(read(parse(DEMO)), JSON.parse(DEMO));
  assert.equal(JSON.parse(structureText(parse(DEMO))).枝A.叶2, 'str <= 8');
});

test('结构写回：代码块和空白不影响解析', () => {
  assert.equal(parseStructureText('```json\n{"a":"int"}\n```').ok, true);
  assert.equal(parseStructureText('{"a":').ok, false);
  assert.equal(parseStructureText('{"a":{}}').ok, false);
});

test('改叶：只有被改的叶换成规范写法', () => {
  const next = setNode(parse(DEMO), ['枝A', '叶1'], makeLeaf('int', { min: 1, max: 9 }));
  const json = read(next);
  assert.equal(json.枝A.叶1, 'int 1..9');
  assert.equal(json.枝A.叶2, 'str <= 8');
  assert.deepEqual(Object.keys(json.枝A), ['叶1', '叶2']);
});

test('改名：原位替换，不挪到末尾，深层和动态枝成员结构里也行', () => {
  const root = parse(DEMO);
  assert.deepEqual(Object.keys(read(renameAt(root, ['枝A', '叶1'], '血量')).枝A), ['血量', '叶2']);
  assert.deepEqual(Object.keys(read(renameAt(root, ['枝A'], '组'))), ['组', '动态枝B', '叶5']);
  assert.deepEqual(Object.keys(read(renameAt(root, ['动态枝B', '*', '叶3'], '标签'))['动态枝B']['*']), ['标签', '叶4']);
});

test('上下移：在同级中交换，头尾不动，动态枝成员结构里也行', () => {
  const root = parse(DEMO);
  assert.deepEqual(Object.keys(read(moveAt(root, ['叶5'], -1))), ['枝A', '叶5', '动态枝B']);
  assert.deepEqual(Object.keys(read(moveAt(root, ['枝A'], 1))), ['动态枝B', '枝A', '叶5']);
  assert.equal(moveAt(root, ['枝A'], -1), root);
  assert.deepEqual(read(moveAt(root, ['叶5'], 1)), read(root));
  assert.deepEqual(Object.keys(read(moveAt(root, ['动态枝B', '*', '叶3'], 1))['动态枝B']['*']), ['叶4', '叶3']);
  assert.equal(canMove(root, ['叶5'], -1), true);
  assert.equal(canMove(root, ['叶5'], 1), false);
  assert.equal(canMove(root, ['枝A'], -1), false);
  // JSON 对象里数字键总排在最前，移不动
  const numeric = parse(JSON.stringify({ a: 'int', 1: 'int', b: 'int' }));
  assert.equal(canMove(numeric, ['1'], 1), false);
  assert.equal(canMove(numeric, ['a'], -1), false);
  assert.equal(canMove(numeric, ['a'], 1), true);
});

test('添加：默认名，重名时加序号，新枝不为空，结果仍能解析', () => {
  let root = parse(DEMO);
  let added = addChild(root, ['枝A'], 'leaf');
  assert.deepEqual(added.path, ['枝A', '新字段']);
  added = addChild(added.root, ['枝A'], 'leaf');
  assert.deepEqual(added.path, ['枝A', '新字段 2']);
  assert.equal(read(added.root).枝A['新字段 2'], 'str');
  root = addChild(added.root, [], 'branch').root;
  root = addChild(root, [], 'dynamic').root;
  const json = read(root);
  assert.deepEqual(json.新枝, { 新字段: 'str' });
  assert.deepEqual(json.新动态枝, { '*': { 新字段: 'str' } });
  assert.equal(parseStructureEntry(structureText(root), 'demo').ok, true);
  const inMember = addChild(root, ['动态枝B', '*'], 'leaf');
  assert.deepEqual(inMember.path, ['动态枝B', '*', '新字段']);
  assert.deepEqual(Object.keys(read(inMember.root)['动态枝B']['*']), ['叶3', '叶4', '新字段']);
});

test('删除：不能删空一个枝，也不能单独删动态枝的成员结构', () => {
  const root = parse(DEMO);
  assert.deepEqual(Object.keys(read(removeAt(root, ['枝A', '叶1'])).枝A), ['叶2']);
  assert.deepEqual(Object.keys(read(removeAt(root, ['枝A']))), ['动态枝B', '叶5']);
  const single = removeAt(root, ['枝A', '叶1']);
  assert.equal(canRemove(single, ['枝A', '叶2']), false);
  assert.equal(removeAt(single, ['枝A', '叶2']), single);
  assert.equal(canRemove(root, ['动态枝B', '*']), false);
  assert.equal(canRemove(root, []), false);
});

test('枝与动态枝互转：子项变成成员结构，反之亦然，往返不变', () => {
  const root = parse(DEMO);
  const dynamic = toDynamic(root, ['枝A']);
  assert.deepEqual(read(dynamic).枝A, { '*': { 叶1: 'int 0..100', 叶2: 'str <= 8' } });
  assert.deepEqual(read(toBranch(dynamic, ['枝A'])), read(root));
  assert.deepEqual(read(toBranch(root, ['动态枝B'])).动态枝B, { 叶3: 'str[] ≤10', 叶4: 'enum 甲|乙|丙' });
  assert.deepEqual(read(toBranch(root, ['枝A'])), read(root));
  assert.deepEqual(read(toDynamic(root, ['动态枝B'])), read(root));
});

test('动态枝的成员结构是叶或动态枝时，改为普通枝会收进“成员”字段', () => {
  const root = parse(JSON.stringify({ 数量: { '*': 'int' }, 嵌套: { '*': { '*': 'str' } } }));
  assert.deepEqual(read(toBranch(root, ['数量'])).数量, { 成员: 'int' });
  assert.deepEqual(read(toBranch(root, ['嵌套'])).嵌套, { 成员: { '*': 'str' } });
  assert.equal(parseStructureEntry(structureText(toBranch(root, ['数量'])), 'demo').ok, true);
});

test('根是动态枝时也能互转', () => {
  const root = parse(JSON.stringify({ '*': { a: 'int' } }));
  assert.deepEqual(read(toBranch(root, [])), { a: 'int' });
  assert.deepEqual(read(toDynamic(toBranch(root, []), [])), { '*': { a: 'int' } });
});

const INIT_SCHEMA = () => parse(JSON.stringify({ hp: 'int 0..100', 名: 'str', 组: { '*': { 数: 'int' } } }));

test('初始变量：读成与结构一致的数据，缺少的叶补空值，写回是缩进的 JSON', () => {
  const schema = INIT_SCHEMA();
  const result = readInitData(schema, '```json\n{"hp": 50, "组": {"甲": {}}}\n```');
  assert.deepEqual(result, { ok: true, data: { hp: 50, 名: '', 组: { 甲: { 数: 0 } } } });
  assert.equal(initText(result.data), JSON.stringify(result.data, null, 2));
  assert.deepEqual(readInitData(schema, ''), { ok: true, data: { hp: 0, 名: '', 组: {} } });
});

test('初始变量：整理后会变的值（结构外的键、越界、要转换、成员不符）不读，并指出位置', () => {
  const schema = INIT_SCHEMA();
  assert.match(readInitData(schema, '{"hp": 50, "多余": 1}').error, /“多余”与结构不符/);
  assert.match(readInitData(schema, '{"hp": 150}').error, /“hp”与结构不符/);
  assert.match(readInitData(schema, '{"hp": "7"}').error, /“hp”与结构不符/);
  assert.match(readInitData(schema, '{"组": {"甲": 1}}').error, /“组 › 甲”与结构不符/);
  assert.match(readInitData(schema, '{"组": {"甲": {"数": 1, "x": 2}}}').error, /“组 › 甲 › x”与结构不符/);
});

test('初始变量：含宏、不是 JSON、不是对象时不读', () => {
  const schema = INIT_SCHEMA();
  assert.match(readInitData(schema, '{"名": "{{user}}"}').error, /含宏/);
  assert.match(readInitData(schema, 'hp: 5').error, /不是 JSON/);
  assert.match(readInitData(schema, '[1]').error, /应为对象/);
  assert.match(readInitData(schema, 'null').error, /应为对象/);
});
