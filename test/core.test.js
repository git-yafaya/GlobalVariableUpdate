// 核心逻辑测试：结构解析、默认值、指令校验、更新块提取与结算。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPatch,
  clearRegisteredIds,
  countRegisteredIds,
  conformData,
  diffData,
  extractBlocks,
  hasUpdateTag,
  isPlotOnly,
  isUpdateOnly,
  withParsedBlocks,
  leafError,
  editPatch,
  matchEntryComment,
  parseStructureEntry,
  readEscapedJson,
  renderData,
  sameData,
  settleBlocks,
  stripStatusPlaceholders,
  structureChanges,
  withEditedPatch,
  withStatusPlaceholders,
} from '../src/core.js';

// 作者协议“结构条目”一节的标准示例
const DEMO = JSON.stringify({
  枝A: { 叶1: 'int 0..100', 叶2: 'str ≤8' },
  动态枝B: { '*': { 叶3: 'str[] ≤10', 叶4: 'enum 甲|乙|丙' } },
});
const DEMO_INIT = JSON.stringify({ 枝A: { 叶1: 50 } });

function demoDecl() {
  const result = parseStructureEntry(DEMO, 'demo_book', DEMO_INIT);
  assert.equal(result.ok, true, result.error);
  return result.decl;
}

test('识别结构和初始变量条目的注释', () => {
  assert.deepEqual(matchEntryComment(' [GSchema_demo_book] 结构 '), { kind: 'structure', id: 'demo_book' });
  assert.deepEqual(matchEntryComment('[GInitVar_demo_book] 初始变量'), { kind: 'init', id: 'demo_book' });
  assert.equal(matchEntryComment('[GFillVar_demo_book]'), null, '补全条目已取消');
  assert.equal(matchEntryComment('普通条目'), null);
  assert.equal(matchEntryComment('[InitVar] 初始变量'), null, 'MVU 的初始变量条目不是 GVU 条目');
  assert.deepEqual(matchEntryComment('说明 [gschema_a1]'), { kind: 'structure', id: 'a1' }, '与 MVU 相同：标记可在标题任意位置，不区分大小写');
});

test('解析标准示例并生成默认数据', () => {
  const decl = demoDecl();
  assert.deepEqual(decl.defaultData, { 枝A: { 叶1: 50, 叶2: '' }, 动态枝B: {} });
});

test('拒绝不合格的结构条目', () => {
  const cases = [
    [{ a: 'int' }, 'Bad', '英文小写'],
    [{ a: 'int' }, 'stat_data', '保留名'],
    [{ a: 'int' }, 'constructor', '保留名'],
    [{ 'x.y': 'int' }, 'a1', '不能包含'],
    [{ a: 'float' }, 'a1', '无法识别'],
    [{ a: 'int 5..1' }, 'a1', '下限大于上限'],
    [{}, 'a1', '不能为空'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'int' } }, 'a1', '只写结构本身'],
  ];
  for (const [raw, commentId, expected] of cases) {
    const result = parseStructureEntry(JSON.stringify(raw), commentId);
    assert.equal(result.ok, false);
    assert.match(result.error, new RegExp(expected));
  }
  assert.match(parseStructureEntry('{', 'a1').error, /不是合法的 JSON/);
  const emptyRoot = parseStructureEntry('{}', 'a1').error;
  assert.doesNotMatch(emptyRoot, /：：/);
  assert.match(emptyRoot, /\/：枝不能为空/);
});

test('初始变量按结构校验，可包在代码块中，缺失时取类型空值', () => {
  const schema = JSON.stringify({ a: 'int 0..10', s: 'str' });
  const bad = [
    ['{"a": "x"}', '应为整数'],
    ['{"b": 1}', '不在结构中'],
    ['{', '无法解析'],
    ['[1]', '应为对象'],
  ];
  for (const [init, expected] of bad) {
    const result = parseStructureEntry(schema, 'a1', init);
    assert.equal(result.ok, false);
    assert.match(result.error, /GInitVar_a1/);
    assert.match(result.error, new RegExp(expected));
  }
  assert.deepEqual(parseStructureEntry(schema, 'a1', '```json\n{"a": 3}\n```').decl.defaultData, { a: 3, s: '' });
  assert.deepEqual(parseStructureEntry(schema, 'a1').decl.defaultData, { a: 0, s: '' });
  assert.deepEqual(parseStructureEntry(schema, 'a1', '  ').decl.defaultData, { a: 0, s: '' });
  assert.deepEqual(parseStructureEntry(schema, 'a1', '{"a": 11}').decl.defaultData, { a: 10, s: '' }, '越界的初始值取最近的边界');
  assert.deepEqual(parseStructureEntry(schema, 'a1', ['{"a": 3, "s": "x"}', '{"a": 4}']).decl.defaultData, { a: 4, s: 'x' }, '多条初始变量按顺序合并');
  assert.equal(parseStructureEntry(`\`\`\`json\n${schema}\n\`\`\``, 'a1').ok, true, '结构条目也可包在代码块中');
  const seen = [];
  const reader = text => (seen.push(text), { a: 4 });
  assert.deepEqual(parseStructureEntry(schema, 'a1', '```yaml\na: 4\n```', reader).decl.defaultData, { a: 4, s: '' }, '可换用 YAML 等读取方式');
  assert.deepEqual(seen, ['a: 4'], '读取前去掉代码块');
});

test('范围不含 0 的数值默认取下限，动态枝预置成员补齐缺少的叶', () => {
  const result = parseStructureEntry(
    JSON.stringify({ 心情: 'int 1..5', 角色: { '*': { 好感: 'int', 标签: 'str[]' } } }),
    'a1',
    JSON.stringify({ 角色: { 小明: { 好感: 3 } } }),
  );
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.decl.defaultData, { 心情: 1, 角色: { 小明: { 好感: 3, 标签: [] } } });
});

test('执行作者协议的示例指令', () => {
  const decl = demoDecl();
  const result = applyPatch(decl.schema, decl.defaultData, [
    { op: 'replace', path: '/枝A/叶1', value: 53 },
    { op: 'add', path: '/动态枝B/新名称', value: { 叶3: [], 叶4: '甲' } },
    { op: 'add', path: '/动态枝B/新名称/叶3/-', value: '某项' },
  ]);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.data.枝A.叶1, 53);
  assert.deepEqual(result.data.动态枝B.新名称, { 叶3: ['某项'], 叶4: '甲' });
  assert.equal(decl.defaultData.枝A.叶1, 50, '原数据不应被修改');
});

test('撤销不合法的指令，其余照常执行', () => {
  const decl = demoDecl();
  const result = applyPatch(decl.schema, decl.defaultData, [
    { op: 'replace', path: '/枝A/叶1', value: '五十' },
    { op: 'replace', path: '/枝A/叶2', value: '超过八个字的字符串呢' },
    { op: 'remove', path: '/枝A/叶1' },
    { op: 'replace', path: '/不存在', value: 1 },
    { op: 'move', path: '/枝A/叶1', from: '/枝A/叶1' },
    { op: 'replace', path: '', value: {} },
    { op: 'add', path: '/动态枝B/a.b', value: {} },
    { op: 'add', path: '/动态枝B/x', value: { 叶5: 1 } },
    { op: 'replace', path: '/动态枝B/不存在的成员', value: { 叶4: '乙' } },
    { op: 'replace', path: '/枝A/叶2', value: '合法' },
  ]);
  assert.equal(result.applied.length, 2, '结构外的键被忽略，新建成员照常执行');
  assert.equal(result.rejected.length, 8);
  assert.deepEqual(result.ignored.map(item => item.reason), ['/动态枝B/x/叶5：不在结构中']);
  assert.equal(result.data.枝A.叶2, '合法');
  assert.equal(result.data.枝A.叶1, 50);
});

test('写入整个成员时宽容处理：null 取空值，结构外的键和形状不对的成员被忽略，其余照常写入', () => {
  const { schema, defaultData } = parseStructureEntry(
    JSON.stringify({
      场所: { '*': { 上级: 'str', 物品: { '*': { 固有标签: 'str[]' } } } },
      角色: { '*': { 规模: 'int 1..99', 标签: { '*': { 认可人数: 'int' } }, 隐藏: { '*': { 来源: 'enum 原生|系统写入' } }, 物品: { '*': { 固有标签: 'str[]' } } } },
    }),
    'a1',
  ).decl;
  const result = applyPatch(schema, defaultData, [
    { op: 'add', path: '/场所/神域', value: { 上级: null, 物品: {} } },
    { op: 'add', path: '/场所/神域/物品/轮盘', value: { 固有标签: ['发光'] } },
    {
      op: 'add',
      path: '/角色/女神',
      value: {
        规模: 3,
        标签: { 懒散: { 值: '懒', 认可人数: 1 } },
        隐藏: { 怕寂寞: '原生', 摸鱼: { 来源: '原生' } },
        物品: { 头饰: '桂冠', 白布: { 固有标签: ['白'] } },
      },
    },
    { op: 'add', path: '/角色/路人', value: { 规模: 2, 物品: ['发卡'] } },
    { op: 'replace', path: '/角色/女神/规模', value: '很多' },
  ]);
  assert.deepEqual(result.data.场所, { 神域: { 上级: '', 物品: { 轮盘: { 固有标签: ['发光'] } } } });
  assert.deepEqual(result.data.角色.女神, { 规模: 3, 标签: { 懒散: { 认可人数: 1 } }, 隐藏: { 摸鱼: { 来源: '原生' } }, 物品: { 白布: { 固有标签: ['白'] } } });
  assert.deepEqual(result.data.角色.路人.物品, {}, '固定枝形状不对时取空值');
  assert.deepEqual(result.ignored.map(item => item.reason), [
    '/角色/女神/标签/懒散/值：不在结构中',
    '/角色/女神/隐藏/怕寂寞：应为对象',
    '/角色/女神/物品/头饰：应为对象',
    '/角色/路人/物品：应为对象',
  ]);
  assert.deepEqual(result.rejected.map(item => item.reason), ['/角色/女神/规模：应为整数'], '指令本身的值不对时仍整条撤销');
});

test('上级不存在时给出简短原因', () => {
  const { schema, defaultData } = parseStructureEntry(JSON.stringify({ 场所: { '*': { 物品: { '*': 'str' } } } }), 'a1').decl;
  const result = applyPatch(schema, defaultData, [{ op: 'add', path: '/场所/神域/物品/轮盘', value: '木' }]);
  assert.deepEqual(result.rejected.map(item => item.reason), ['上级 /场所/神域/物品 不存在']);
});

test('与 MVU 相同的宽容：数字字符串转为数值，越界取边界，支持 insert 与 delta', () => {
  const { schema, defaultData } = parseStructureEntry(
    JSON.stringify({ n: 'int 0..100', f: 'bool', e: 'enum 1|2|3', m: { '*': { x: 'int' } } }),
    'a1',
    '{"e": 2}',
  ).decl;
  assert.equal(defaultData.e, '2', '数值转为枚举选项的文字');
  const result = applyPatch(schema, defaultData, [
    { op: 'replace', path: '/n', value: '60' },
    { op: 'delta', path: '/n', value: 50 },
    { op: 'replace', path: '/f', value: 'true' },
    { op: 'insert', path: '/m/甲', value: { x: '3' } },
    { op: 'delta', path: '/m/甲/x', value: '-1' },
    { op: 'delta', path: '/f', value: 1 },
    { op: 'delta', path: '/m/乙/x', value: 1 },
  ]);
  assert.deepEqual(result.data, { n: 100, f: true, e: '2', m: { 甲: { x: 2 } } });
  assert.deepEqual(result.rejected.map(item => item.reason), ['delta 只能用于数值', '要累加的数据不存在']);
  const decimal = parseStructureEntry('{"n":"num"}', 'a1', '{"n":0.1}').decl;
  assert.equal(applyPatch(decimal.schema, decimal.defaultData, [{ op: 'delta', path: '/n', value: 0.2 }]).data.n, 0.3);
});

test('继承的属性名不算已有数据，数组下标不能越过末尾', () => {
  const { schema, defaultData } = parseStructureEntry(JSON.stringify({ m: { '*': { x: 'int' } }, l: 'str[]', valueOf: 'int' }), 'a1').decl;
  assert.equal(defaultData.valueOf, 0, '字段可以叫 valueOf');
  const result = applyPatch(schema, { ...defaultData, l: ['a', 'b'] }, [
    { op: 'replace', path: '/m/toString', value: { x: 1 } },
    { op: 'remove', path: '/m/valueOf' },
    { op: 'add', path: '/l/4294967295', value: 'X' },
    { op: 'add', path: '/l/2', value: 'c' },
  ]);
  assert.deepEqual(result.data.m, {});
  assert.deepEqual(result.data.l, ['a', 'b', 'c']);
  assert.deepEqual(result.rejected.map(item => item.reason), ['要替换的数据不存在', '要删除的数据不存在', '数组下标超出范围']);
});

test('新建动态成员时补齐缺少的叶，删除成员与数组元素', () => {
  const decl = demoDecl();
  let { data } = applyPatch(decl.schema, decl.defaultData, [{ op: 'add', path: '/动态枝B/甲', value: {} }]);
  assert.deepEqual(data.动态枝B.甲, { 叶3: [], 叶4: '甲' });
  ({ data } = applyPatch(decl.schema, data, [
    { op: 'add', path: '/动态枝B/甲/叶3/-', value: 'a' },
    { op: 'add', path: '/动态枝B/甲/叶3/-', value: 'b' },
    { op: 'remove', path: '/动态枝B/甲/叶3/0' },
  ]));
  assert.deepEqual(data.动态枝B.甲.叶3, ['b']);
  ({ data } = applyPatch(decl.schema, data, [{ op: 'remove', path: '/动态枝B/甲' }]));
  assert.deepEqual(data.动态枝B, {});
});

test('move：改名动态枝成员、调整数组顺序，不合法时撤销且不留半截', () => {
  const decl = demoDecl();
  let result = applyPatch(decl.schema, decl.defaultData, [
    { op: 'add', path: '/动态枝B/甲', value: { 叶3: ['a', 'b'], 叶4: '乙' } },
    { op: 'move', from: '/动态枝B/甲', path: '/动态枝B/乙' },
    { op: 'move', from: '/动态枝B/乙/叶3/0', path: '/动态枝B/乙/叶3/-' },
  ]);
  assert.equal(result.rejected.length, 0, JSON.stringify(result.rejected));
  assert.deepEqual(result.data.动态枝B, { 乙: { 叶3: ['b', 'a'], 叶4: '乙' } });
  result = applyPatch(decl.schema, result.data, [
    { op: 'move', from: '/动态枝B/不存在', path: '/动态枝B/丙' },
    { op: 'move', from: '/动态枝B/乙', path: '/枝A/叶2' },
    { op: 'move', from: '/动态枝B/乙', path: '/动态枝B/乙/叶3/-' },
    { op: 'move', from: '/枝A/叶1', path: '/动态枝B/丁' },
    { op: 'move', path: '/动态枝B/丙' },
  ]);
  assert.equal(result.rejected.length, 5);
  assert.deepEqual(result.data.动态枝B, { 乙: { 叶3: ['b', 'a'], 叶4: '乙' } }, '撤销的 move 不能只删掉原处');
});

test('数组超过最大项数时撤销追加', () => {
  const result = parseStructureEntry(JSON.stringify({ 列表: 'str[] ≤2' }), 'a1');
  const { schema, defaultData } = result.decl;
  const patched = applyPatch(schema, defaultData, [
    { op: 'add', path: '/列表/-', value: '1' },
    { op: 'add', path: '/列表/-', value: '2' },
    { op: 'add', path: '/列表/-', value: '3' },
  ]);
  assert.deepEqual(patched.data.列表, ['1', '2']);
  assert.match(patched.rejected[0].reason, /项数/);
});

test('提取更新块：多个 ID、缺少补丁、非法 JSON、代码围栏和转义的 <', () => {
  const text = [
    '正文',
    '<GlobalUpdateVariable_aaa><analysis>分析</analysis><GVUJSONPatch>[{"op":"replace","path":"/x","value":"\\u003c标签>"}]</GVUJSONPatch></GlobalUpdateVariable_aaa>',
    '<GlobalUpdateVariable_bbb>没有补丁</GlobalUpdateVariable_bbb>',
    '<GlobalUpdateVariable_ccc><GVUJSONPatch>[不是 JSON]</GVUJSONPatch></GlobalUpdateVariable_ccc>',
    '<GlobalUpdateVariable_ddd><GVUJSONPatch>\n```json\n[]\n```\n</GVUJSONPatch></GlobalUpdateVariable_ddd>',
    '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>',
  ].join('\n');
  const blocks = extractBlocks(text);
  assert.deepEqual(
    blocks.map(block => block.id),
    ['aaa', 'bbb', 'ccc', 'ddd'],
  );
  assert.equal(blocks[0].operations[0].value, '<标签>');
  assert.match(blocks[1].error, /缺少/);
  assert.match(blocks[2].error, /无法解析/);
  assert.deepEqual(blocks[3].operations, []);
});

test('标签不区分大小写，补丁可换用其他解析方式，规划段提到标签不影响真正的块', () => {
  const real = '<GlobalUpdateVariable_aaa><analysis>x</analysis><GVUJSONPatch>[{"op":"replace","path":"/x","value":1}]</GVUJSONPatch></GlobalUpdateVariable_aaa>';
  const mentioned = extractBlocks(`最后输出 <GlobalUpdateVariable_aaa>，里面先写 <analysis> 再写补丁。\n${real}`);
  assert.deepEqual(mentioned.map(block => [block.id, block.error]), [['aaa', null]]);
  const upper = extractBlocks('<globalupdatevariable_AAA><Analysis>x</Analysis><gvujsonpatch>[]</gvujsonpatch></GLOBALUPDATEVARIABLE_aaa>');
  assert.deepEqual(upper.map(block => [block.id, block.error, block.operations]), [['aaa', null, []]]);
  const loose = extractBlocks("<GlobalUpdateVariable_aaa><GVUJSONPatch>[{op: 'replace'},]</GVUJSONPatch></GlobalUpdateVariable_aaa>", () => [{ op: 'replace' }]);
  assert.deepEqual(loose[0].operations, [{ op: 'replace' }]);
});

test('整段被转义的补丁还原后读取，正常写法不受影响', () => {
  // 模型把补丁按 JSON 字符串转义后输出，字面的 \n 和 \" 在标签之间，外面不带引号（2026-12-05 玩家报告）
  const escaped = String.raw`
[\n  {\"op\": \"replace\", \"path\": \"/阶段\", \"value\": \"熟络\"},\n  {\"op\": \"add\", \"path\": \"/角色/小明\", \"value\": {\n    \"好感\": 9,\n    \"备注\": \"第一行\\n第二行\"\n  }}\n]
`;
  assert.deepEqual(readEscapedJson(escaped), [
    { op: 'replace', path: '/阶段', value: '熟络' },
    { op: 'add', path: '/角色/小明', value: { 好感: 9, 备注: '第一行\n第二行' } },
  ]);
  const blocks = extractBlocks(`<GlobalUpdateVariable_aaa><GVUJSONPatch>${escaped}</GVUJSONPatch></GlobalUpdateVariable_aaa>`, text => readEscapedJson(text));
  assert.equal(blocks[0].operations.length, 2);
  assert.equal(readEscapedJson('[{"op":"replace","path":"/x","value":1}]'), undefined, '没有 \\" 时不处理');
  assert.equal(readEscapedJson('- op: replace\n  path: /x\n  value: "他说\\"好\\""'), undefined, 'YAML 中正常转义的引号不处理');
  assert.equal(readEscapedJson(String.raw`[{\"op\": \"replace\",]`), undefined, '还原后仍不合法时不处理');
});

test('正文前面顺带提到开始标签时，只取真正的块', () => {
  const block = '<GlobalUpdateVariable_aaa><GVUJSONPatch>[{"op":"replace","path":"/x","value":1}]</GVUJSONPatch></GlobalUpdateVariable_aaa>';
  const blocks = extractBlocks(`规划：最后附上 \`<GlobalUpdateVariable_aaa>\`。\n正文很长。\n${block}`);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].operations, extractBlocks(block)[0].operations);
});

test('接续历史数据时按新结构整理', () => {
  const decl = demoDecl();
  const preset = parseStructureEntry(JSON.stringify({ 人: { '*': { x: 'int' } } }), 'pp', JSON.stringify({ 人: { Ada: { x: 50 } } })).decl;
  assert.deepEqual(conformData(preset.schema, { 人: { Ada: { x: 'bad' }, Bob: { x: 'bad' } } }, preset.defaultData), { 人: { Ada: { x: 50 }, Bob: { x: 0 } } }, '动态枝预置成员取作者默认值');
  const conformed = conformData(decl.schema, { 枝A: { 叶1: 'x', 叶2: 'ok', 旧叶: 1 }, 动态枝B: { 甲: { 叶4: '丁' } } }, decl.defaultData);
  assert.deepEqual(conformed, { 枝A: { 叶1: 50, 叶2: 'ok' }, 动态枝B: { 甲: { 叶3: [], 叶4: '甲' } } }, '不合法的叶取作者默认值');
  assert.deepEqual(conformData(decl.schema, { 动态枝B: {} }, decl.defaultData).枝A, { 叶1: 50, 叶2: '' }, '缺少的枝取作者默认值');
});

test('回复下方的数据显示逐行列出路径和值，不转义', () => {
  const decl = demoDecl();
  assert.deepEqual(renderData(decl.schema, decl.defaultData), ['/枝A/叶1: 50', '/枝A/叶2: ""', '/动态枝B: {}']);
  const data = { ...decl.defaultData, 枝A: { 叶1: 50, 叶2: '<user>{{char}}' } };
  assert.deepEqual(renderData(decl.schema, data)[1], '/枝A/叶2: "<user>{{char}}"');
});

test('嵌套、交叉和多个补丁的块被拒绝，分析段中的补丁示例不算', () => {
  const patch = value => `<GVUJSONPatch>[{"op":"replace","path":"/x","value":${value}}]</GVUJSONPatch>`;
  const nested = extractBlocks(`<GlobalUpdateVariable_aaa>${patch(1)}<GlobalUpdateVariable_bbb>${patch(2)}</GlobalUpdateVariable_bbb></GlobalUpdateVariable_aaa>`);
  assert.deepEqual(nested.map(block => [block.id, Boolean(block.error)]), [['aaa', true], ['bbb', true]]);
  const bad = `<GlobalUpdateVariable_ccc><GlobalUpdateVariable_ddd>${patch(1)}</GlobalUpdateVariable_ddd></GlobalUpdateVariable_ccc>`;
  const apart = extractBlocks(`${bad}<GlobalUpdateVariable_aaa>${patch(5)}</GlobalUpdateVariable_aaa>${bad}`);
  assert.equal(apart.find(block => block.id === 'aaa').operations[0].value, 5, '前后独立的坏块不连累中间的合法块');
  const cut = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>例如 <GlobalUpdateVariable_aaa>${patch(6)}</GlobalUpdateVariable_aaa>`);
  assert.equal(cut.every(block => block.error), true, '外层块和分析段都未闭合时，其中的示例块不执行');
  assert.equal(extractBlocks(`提到 <GlobalUpdateVariable_aaa> 标签。<GlobalUpdateVariable_aaa>${patch(7)}</GlobalUpdateVariable_aaa>`)[0].operations[0].value, 7);
  const chained = extractBlocks(`<GlobalUpdateVariable_aaa><GlobalUpdateVariable_bbb></GlobalUpdateVariable_aaa><GlobalUpdateVariable_ccc>${patch(8)}</GlobalUpdateVariable_bbb></GlobalUpdateVariable_ccc>`);
  assert.equal(chained.every(block => block.error), true, '链式交叉中留下的落单结束标签也算交叉');
  const afterCut = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>文字</GlobalUpdateVariable_aaa><GlobalUpdateVariable_ccc>${patch(9)}</GlobalUpdateVariable_ccc>`);
  assert.match(afterCut[0].error, /未闭合/);
  assert.equal(afterCut[1].operations[0].value, 9, '分析段未闭合的块结束后，其后的独立块照常执行');
  const sameId = extractBlocks(`<GlobalUpdateVariable_aaa>${patch(1)}<GlobalUpdateVariable_aaa>${patch(2)}</GlobalUpdateVariable_aaa>${patch(3)}</GlobalUpdateVariable_aaa>`);
  assert.equal(sameId.every(block => block.error), true, '同 ID 嵌套时内层也不执行');
  assert.match(extractBlocks(`<GlobalUpdateVariable_aaa><analysis>示例 ${patch(4)}</GlobalUpdateVariable_aaa>`)[0].error, /未闭合/);
  const crossed = extractBlocks(`<GlobalUpdateVariable_aaa>${patch(1)}<GlobalUpdateVariable_bbb></GlobalUpdateVariable_aaa>${patch(2)}</GlobalUpdateVariable_bbb>`);
  assert.equal(crossed.every(block => block.error), true);
  assert.match(extractBlocks(`<GlobalUpdateVariable_aaa>${patch(1)}${patch(2)}</GlobalUpdateVariable_aaa>`)[0].error, /多个/);
  const withExample = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>无变化时写 <GVUJSONPatch>[]</GVUJSONPatch></analysis>${patch(3)}</GlobalUpdateVariable_aaa>`);
  assert.equal(withExample[0].operations[0].value, 3);
  const crossedThenNested = extractBlocks(`<GlobalUpdateVariable_aaa><GlobalUpdateVariable_bbb></GlobalUpdateVariable_aaa><GlobalUpdateVariable_ccc>${patch(5)}</GlobalUpdateVariable_ccc></GlobalUpdateVariable_bbb>`);
  assert.equal(crossedThenNested.every(block => block.error), true, '交叉进来的开始标签仍参与配对，其中的块不执行');
  const mentionsClose = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>结束标签写作 </GlobalUpdateVariable_aaa>，示例 <GlobalUpdateVariable_bbb>${patch(1)}</GlobalUpdateVariable_bbb></analysis>${patch(6)}</GlobalUpdateVariable_aaa>`);
  const afterBadAnalysis = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>坏段</GlobalUpdateVariable_aaa><GlobalUpdateVariable_bbb><analysis>正常</analysis>${patch(7)}</GlobalUpdateVariable_bbb>`);
  assert.deepEqual(afterBadAnalysis.map(block => [block.id, Boolean(block.error)]), [['aaa', true], ['bbb', false]], '后面块自己的分析段不算前面坏段的结束');
  const lonelyClose = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>坏段</GlobalUpdateVariable_aaa><GlobalUpdateVariable_bbb><analysis>正常</analysis>${patch(7)}</GlobalUpdateVariable_bbb> 文字 </analysis>`);
  assert.equal(lonelyClose.every(block => block.error), true, '截断的分析段之后还有它的 </analysis> 时，中间的块无法与举例区分，不执行');
  const exampleBeforeClose = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>结束标签写作 </GlobalUpdateVariable_aaa>，示例 <GlobalUpdateVariable_bbb>${patch(9)}</GlobalUpdateVariable_bbb>。</analysis>`);
  assert.equal(exampleBeforeClose.every(block => block.error), true, '外层缺结束标签时，分析段里的示例也不执行');
  const mentionsBoth = extractBlocks(`<GlobalUpdateVariable_aaa><analysis>闭标签写作 </GlobalUpdateVariable_aaa>，示例 <GlobalUpdateVariable_bbb>${patch(9)}</GlobalUpdateVariable_bbb>，开标签写作 <analysis>。</analysis><GVUJSONPatch>[]</GVUJSONPatch></GlobalUpdateVariable_aaa>`);
  assert.equal(mentionsBoth.every(block => block.error), true, '归属有歧义的示例块不执行');
  assert.deepEqual(mentionsClose.map(block => [block.id, block.error, block.operations?.[0].value]), [['aaa', null, 6]], '完整分析段中提到的结束标签只是文字');
});

test('内容相同的块再次出现时照常结算', () => {
  const decl = demoDecl();
  const block = '<GlobalUpdateVariable_demo_book><GVUJSONPatch>[{"op":"add","path":"/动态枝B/甲/叶3/-","value":"签到"}]</GVUJSONPatch></GlobalUpdateVariable_demo_book>';
  const base = applyPatch(decl.schema, decl.defaultData, [{ op: 'add', path: '/动态枝B/甲', value: {} }]).data;
  const twice = settleBlocks(decl, base, extractBlocks(`${block}\n${block}`));
  assert.deepEqual(twice.data.动态枝B.甲.叶3, ['签到', '签到']);
});

test('清除指定 ID：覆盖全部楼层和全部 swipe，只删已登记的键', () => {
  const registered = (extra = {}) => ({ aaa: { x: 1 }, bbb: { y: 2 }, gvu: { aaa: {}, bbb: {} }, stat_data: { z: 3 }, ...extra });
  const chat = [
    { variables: [registered(), { aaa: { x: 9 }, gvu: { aaa: {} } }] },
    { variables: { 0: { aaa: '其他扩展的同名键' } } },
    { variables: { 0: registered(), 1: registered() } },
    {},
  ];
  assert.deepEqual([...countRegisteredIds(chat)], [['aaa', 2], ['bbb', 2]]);
  assert.equal(clearRegisteredIds(chat, ['aaa']), 4);
  assert.deepEqual(chat[0].variables, [{ bbb: { y: 2 }, gvu: { bbb: {} }, stat_data: { z: 3 } }, {}]);
  assert.deepEqual(chat[1].variables[0], { aaa: '其他扩展的同名键' });
  assert.deepEqual(chat[2].variables[1].gvu, { bbb: {} });
  assert.deepEqual([...countRegisteredIds(chat)], [['bbb', 2]]);
});

test('状态栏占位符补在回复末尾，续写后挪回末尾', () => {
  const placed = withStatusPlaceholders('正文', ['aaa', 'bbb']);
  assert.equal(placed, '正文\n\n<GlobalStatusPlaceHolderImpl_aaa/>\n<GlobalStatusPlaceHolderImpl_bbb/>');
  assert.equal(withStatusPlaceholders(placed, ['aaa', 'bbb']), placed, '已放好时不变');
  assert.equal(withStatusPlaceholders(`${placed}接着写`, ['aaa']), '正文接着写\n\n<GlobalStatusPlaceHolderImpl_aaa/>', '续写落在中间的占位符挪回末尾');
  assert.equal(withStatusPlaceholders(placed, []), '正文', '没有数据的楼层不留占位符');
  assert.equal(stripStatusPlaceholders('正文\n\n<StatusPlaceHolderImpl/>'), '正文\n\n<StatusPlaceHolderImpl/>', 'MVU 的占位符不动');
});

// ── 面板修改：改写本楼更新块的补丁 ──

const EDIT_SCHEMA = JSON.stringify({ hp: 'int 0..100', 状态: 'enum 正常|受伤', 包: 'str[] ≤3', 成员: { '*': { 好感: 'int', 标签: 'str[]' } } });

function editDecl() {
  const parsed = parseStructureEntry(EDIT_SCHEMA, 'demo', JSON.stringify({ hp: 50, 成员: { 阿青: { 好感: 5 } } }));
  assert.equal(parsed.ok, true, parsed.error);
  return parsed.decl;
}

const modelBlock = (id, operations) => `<GlobalUpdateVariable_${id}><analysis>模型</analysis><GVUJSONPatch>${JSON.stringify(operations)}</GVUJSONPatch></GlobalUpdateVariable_${id}>`;
const blocksOf = (text, id = 'demo') => extractBlocks(text).filter(block => block.id === id);
const settleText = (decl, text) => settleBlocks(decl, decl.defaultData, extractBlocks(text)).data;

/** 在 text 上做一次面板修改：求补丁并写进正文。 */
function editText(decl, text, desired, origins) {
  const edit = editPatch(decl, decl.defaultData, text, desired, { origins });
  return { ...edit, text: withEditedPatch(text, decl.id, edit.ops) };
}

test('面板修改写进正文：只改写该 ID 最后一个能结算的块的补丁，分析段、其他块和正文中的提及不动；没有块时在占位符之前追加', () => {
  const first = modelBlock('demo', [{ op: 'replace', path: '/hp', value: 40 }]);
  const last = `<GlobalUpdateVariable_demo><analysis>例如 <GVUJSONPatch>[]</GVUJSONPatch></analysis><GVUJSONPatch>[{"op":"replace","path":"/hp","value":45}]</GVUJSONPatch></GlobalUpdateVariable_demo>`;
  const broken = '<GlobalUpdateVariable_demo><GVUJSONPatch>[坏</GVUJSONPatch></GlobalUpdateVariable_demo>';
  const other = modelBlock('other', [{ op: 'replace', path: '/x', value: 1 }]);
  const original = withStatusPlaceholders(`提到 <GlobalUpdateVariable_demo> 标签。${first}${last}${broken}\n${other}`, ['demo', 'other']);
  const ops = [{ op: 'replace', path: '/hp', value: 1 }];
  const rewritten = last.replace('[{"op":"replace","path":"/hp","value":45}]</GVUJSONPatch>', '\n[\n  {"op":"replace","path":"/hp","value":1}\n]\n</GVUJSONPatch>');
  assert.equal(withEditedPatch(original, 'demo', ops), original.replace(last, rewritten), '分析段里举例的补丁和写坏的块都不动');
  assert.equal(withEditedPatch(original, 'demo', []), original.replace(last, last.replace('[{"op":"replace","path":"/hp","value":45}]</GVUJSONPatch>', '\n[]\n</GVUJSONPatch>')));

  const plain = withStatusPlaceholders('正文', ['demo']);
  assert.equal(withEditedPatch(plain, 'demo', ops), '正文\n\n<GlobalUpdateVariable_demo>\n<GVUJSONPatch>\n[\n  {"op":"replace","path":"/hp","value":1}\n]\n</GVUJSONPatch>\n</GlobalUpdateVariable_demo>\n\n<GlobalStatusPlaceHolderImpl_demo/>');
  assert.equal(withEditedPatch(plain, 'demo', []), plain, '没有块且没有修改时不改正文');
});

test('面板修改：以本楼在这一块之前的结算结果为基准，模型的改动和用户的修改合成一份补丁', () => {
  const decl = editDecl();
  let text = `正文${modelBlock('demo', [{ op: 'replace', path: '/hp', value: 40 }])}`;
  const desired = { ...settleText(decl, text), 包: ['刀', '盾'], 成员: { 阿青: { 好感: 5, 标签: [] }, 石头: { 好感: 3, 标签: ['新'] } } };
  let edit = editText(decl, text, desired);
  assert.deepEqual(edit.ops, [
    { op: 'add', path: '/成员/石头', value: { 好感: 3, 标签: ['新'] } },
    { op: 'replace', path: '/hp', value: 40 },
    { op: 'replace', path: '/包', value: ['刀', '盾'] },
  ]);
  assert.equal(edit.adjusted, false);
  assert.equal(blocksOf(edit.text).length, 1, '不另加块');
  assert.match(edit.text, /<analysis>模型<\/analysis>/);
  assert.ok(sameData(settleText(decl, edit.text), desired));

  // 再改一次：仍改写这一块；与上一版相同的值不写
  text = edit.text;
  edit = editText(decl, text, { ...settleText(decl, text), hp: 50 });
  assert.equal(blocksOf(edit.text).length, 1);
  assert.equal(edit.ops.some(op => op.path === '/hp'), false);

  // 续写后模型又输出一块：之后的修改改写最新的这一块
  text = `${edit.text}续写${modelBlock('demo', [{ op: 'replace', path: '/hp', value: 12 }])}`;
  assert.equal(settleText(decl, text).hp, 12);
  edit = editText(decl, text, { ...settleText(decl, text), hp: 13 });
  assert.deepEqual(blocksOf(edit.text)[1].operations, [{ op: 'replace', path: '/hp', value: 13 }]);
  assert.equal(settleText(decl, edit.text).hp, 13);
});

test('面板修改：改名用 move，互换名字时改为删除再添加；越界取边界并标出 adjusted，非法值被拒', () => {
  const decl = editDecl();
  const start = { ...decl.defaultData, 成员: { 甲: { 好感: 1, 标签: [] }, 乙: { 好感: 2, 标签: [] } } };
  const text = withEditedPatch('正文', 'demo', editPatch(decl, decl.defaultData, '正文', start).ops);
  assert.ok(sameData(settleText(decl, text), start));

  let edit = editText(decl, text, { ...start, 成员: { 甲: { 好感: 1, 标签: [] }, 丙: { 好感: 9, 标签: [] } } }, { '/成员': { 丙: '乙' } });
  // 基准是这一块之前的结果（没有甲、乙），所以都按新增处理
  assert.deepEqual(
    edit.ops.map(op => [op.op, op.path]),
    [
      ['remove', '/成员/阿青'],
      ['add', '/成员/甲'],
      ['add', '/成员/丙'],
    ],
  );
  assert.ok(sameData(settleText(decl, edit.text), edit.data));

  // 基准里已有成员时（前一块写入，改写的是最后一块）：改名生成 move，成员内的修改用新名字
  const model = `正文${modelBlock('demo', [{ op: 'add', path: '/成员/甲', value: { 好感: 1 } }, { op: 'add', path: '/成员/乙', value: { 好感: 2 } }])}${modelBlock('demo', [])}`;
  edit = editText(decl, model, { ...settleText(decl, model), 成员: { 阿青: { 好感: 5, 标签: [] }, 甲: { 好感: 1, 标签: [] }, 丙: { 好感: 8, 标签: [] } } }, { '/成员': { 丙: '乙' } });
  assert.deepEqual(edit.ops, [
    { op: 'move', from: '/成员/乙', path: '/成员/丙' },
    { op: 'replace', path: '/成员/丙/好感', value: 8 },
  ]);
  const swapped = { ...settleText(decl, model), 成员: { 阿青: { 好感: 5, 标签: [] }, 乙: { 好感: 1, 标签: [] }, 甲: { 好感: 2, 标签: [] } } };
  edit = editText(decl, model, swapped, { '/成员': { 乙: '甲', 甲: '乙' } });
  assert.deepEqual(edit.ops.map(op => op.op), ['remove', 'remove', 'add', 'add']);
  assert.ok(sameData(settleText(decl, edit.text), swapped));
  assert.deepEqual(edit.rejected, []);

  edit = editText(decl, model, { ...settleText(decl, model), hp: 999 });
  assert.equal(edit.data.hp, 100);
  assert.equal(edit.adjusted, true);
  edit = editText(decl, model, { ...settleText(decl, model), 状态: '离队', 包: ['1', '2', '3', '4'] });
  assert.equal(edit.rejected.length, 2);
  assert.deepEqual(edit.ops, []);
});

test('diffData 的顺序：删除用原路径，嵌套改名先外后内，replace 带原值', () => {
  const parsed = parseStructureEntry(JSON.stringify({ 组: { '*': { 人: { '*': 'int' } } } }), 'nest');
  const schema = parsed.decl.schema;
  const base = { 组: { 甲组: { 人: { 张: 1, 李: 2 } }, 乙组: { 人: {} } } };
  const desired = { 组: { 丙组: { 人: { 王: 1, 赵: 3 } } } };
  const ops = diffData(schema, base, desired, { '/组': { 丙组: '甲组' }, '/组/丙组/人': { 王: '张' } });
  assert.deepEqual(ops, [
    { op: 'remove', path: '/组/乙组' },
    { op: 'remove', path: '/组/甲组/人/李' },
    { op: 'move', from: '/组/甲组', path: '/组/丙组' },
    { op: 'move', from: '/组/丙组/人/张', path: '/组/丙组/人/王' },
    { op: 'add', path: '/组/丙组/人/赵', value: 3 },
  ]);
  assert.deepEqual(applyPatch(schema, base, ops).data, desired);
  assert.deepEqual(diffData(schema, { 组: { a: { 人: { x: 1 } } } }, { 组: { a: { 人: { x: 2 } } } }), [{ op: 'replace', path: '/组/a/人/x', value: 2, old: 1 }]);
});

test('sameData 不计键的顺序；leafError 与结算的宽容规则一致', () => {
  assert.equal(sameData({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }), true);
  assert.equal(sameData({ a: [1, 2] }, { a: [2, 1] }), false);
  assert.equal(sameData({ a: 1 }, { a: 1, b: undefined }), false);
  const leaf = editDecl().schema.children.hp;
  assert.equal(leafError(leaf, 999), null, '越界取边界，不算错误');
  assert.equal(leafError(leaf, '12'), null);
  assert.equal(leafError(leaf, 1.5), '应为整数');
});

test('structureChanges 列出修改结构后已有数据会受影响的叶：删除、改写法、叶与枝互改，动态枝成员写作 *', () => {
  const schemaOf = raw => {
    const result = parseStructureEntry(JSON.stringify(raw), 'demo');
    assert.equal(result.ok, true, result.error);
    return result.decl.schema;
  };
  const before = schemaOf({ 体力: 'int 0..100', 名字: 'str', 角色: { '*': { 好感: 'int', 备注: 'str' } }, 地点: 'str', 队伍: { 甲: 'int', 乙: 'int' } });
  const after = schemaOf({
    体力: 'int 0..200',
    名字: 'str',
    角色: { '*': { 好感: 'num' } },
    地点: { 名称: 'str' },
    队伍: 'int',
    新增: 'bool',
  });
  assert.deepEqual(structureChanges(before, after), ['/体力', '/角色/*/好感', '/角色/*/备注', '/地点', '/队伍/甲', '/队伍/乙']);
  assert.deepEqual(structureChanges(before, before), []);
  assert.deepEqual(structureChanges(schemaOf({ a: 'int' }), schemaOf({ a: 'int', b: 'str' })), [], '只新增叶不影响已有数据');
  assert.deepEqual(structureChanges(schemaOf({ a: 'int' }), schemaOf({ '*': { a: 'int' } })), ['/a']);
  assert.deepEqual(structureChanges(schemaOf({ a: 'str<=8', b: 'enum 甲 | 乙' }), schemaOf({ a: 'str ≤8', b: 'enum 甲|乙' })), [], '只是写法不同不算改动');
  const parallel = schemaOf({ '甲/乙': 'int', 甲: { 乙: 'int' }, '甲~1乙': 'int' });
  assert.deepEqual(structureChanges(parallel, schemaOf({ 甲: { 乙: 'int' } })), ['/甲~1乙', '/甲~01乙'], '含斜杠、波浪号的字段与嵌套路径各自独立');
  assert.deepEqual(structureChanges(parallel, schemaOf({ '甲/乙': 'int', '甲~1乙': 'int' })), ['/甲/乙']);
});

test('分析段中嵌套分析段时按层数配对：块照常结算，外层分析段中的示例补丁不被改写', () => {
  const example = '<GVUJSONPatch>[{"op":"replace","path":"/x","value":9}]</GVUJSONPatch>';
  const real = '<GVUJSONPatch>[{"op":"replace","path":"/x","value":1}]</GVUJSONPatch>';
  const text = `<GlobalUpdateVariable_aaa><analysis>甲 <analysis>乙</analysis> 丙 ${example}</analysis>${real}</GlobalUpdateVariable_aaa>`;
  const [block] = extractBlocks(text);
  assert.equal(block.error, null);
  assert.equal(block.operations[0].value, 1);
  const edited = withEditedPatch(text, 'aaa', [{ op: 'replace', path: '/x', value: 5 }]);
  assert.ok(edited.includes(example), '分析段中的示例原样保留');
  assert.equal(extractBlocks(edited)[0].operations[0].value, 5);
  const open = extractBlocks('<GlobalUpdateVariable_aaa><analysis>甲 <analysis>乙</analysis>' + real + '</GlobalUpdateVariable_aaa>');
  assert.match(open[0].error, /未闭合/, '外层分析段未闭合时仍拒绝');
});

test('move：同一数组内移到末尾之后的下标时给出中文原因，移到最后一位照常执行', () => {
  const decl = demoDecl();
  let result = applyPatch(decl.schema, decl.defaultData, [{ op: 'add', path: '/动态枝B/甲', value: { 叶3: ['a', 'b'], 叶4: '乙' } }]);
  result = applyPatch(decl.schema, result.data, [{ op: 'move', from: '/动态枝B/甲/叶3/0', path: '/动态枝B/甲/叶3/2' }]);
  assert.equal(result.rejected[0]?.reason, '数组下标超出范围');
  result = applyPatch(decl.schema, result.data, [{ op: 'move', from: '/动态枝B/甲/叶3/0', path: '/动态枝B/甲/叶3/1' }]);
  assert.equal(result.rejected.length, 0);
  assert.deepEqual(result.data.动态枝B.甲.叶3, ['b', 'a']);
});

test('独立模型解析的条目标记：可写在标题任意位置，不区分大小写，两个都标时两边都发', () => {
  const kinds = ['[gvu_update] 条例', '好感 [GVU_Update]', '[gvu_plot] 剧情', '[gvu_update][gvu_plot] 通用', '普通条目', undefined]
    .map(comment => [hasUpdateTag(comment), isUpdateOnly(comment), isPlotOnly(comment)]);
  assert.deepEqual(kinds, [[true, true, false], [true, true, false], [false, false, true], [true, false, false], [false, false, false], [false, false, false]]);
});

test('写入解析结果：替换同一 ID 的旧块，保留其他 ID 的块，状态栏占位符仍在末尾', () => {
  const block = (id, value) => `<GlobalUpdateVariable_${id}><GVUJSONPatch>[{"op":"replace","path":"/x","value":${value}}]</GVUJSONPatch></GlobalUpdateVariable_${id}>`;
  const holder = '<GlobalStatusPlaceHolderImpl_aaa/>';
  const text = `开头${block('aaa', 1)}中间${block('bbb', 2)}结尾\n\n${holder}`;
  assert.equal(
    withParsedBlocks(text, new Map([['aaa', block('aaa', 9)]])),
    `开头中间${block('bbb', 2)}结尾\n\n${block('aaa', 9)}\n\n${holder}`,
  );
  assert.equal(withParsedBlocks('剧情', new Map([['aaa', block('aaa', 9)]])), `剧情\n\n${block('aaa', 9)}`);
});
