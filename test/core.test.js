// 核心逻辑测试：结构解析、默认值、指令校验、更新块提取与结算。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPatch,
  clearRegisteredIds,
  countRegisteredIds,
  literal,
  conformData,
  extractBlocks,
  matchEntryComment,
  parseStructureEntry,
  renderData,
  renderPrompt,
  settleBlocks,
} from '../src/core.js';

// 作者协议第四节的标准示例
const DEMO = JSON.stringify({
  gvu: 1,
  id: 'yafaya_demo',
  分析: true,
  结构: {
    枝A: { 叶1: 'int 0..100', 叶2: 'str ≤8' },
    动态枝B: { '*': { 叶3: 'str[] ≤10', 叶4: 'enum 甲|乙|丙' } },
  },
  默认: { 枝A: { 叶1: 50 } },
});

function demoDecl() {
  const result = parseStructureEntry(DEMO, 'yafaya_demo');
  assert.equal(result.ok, true, result.error);
  return result.decl;
}

test('识别结构条目和补全条目的注释', () => {
  assert.deepEqual(matchEntryComment(' [GVU:yafaya_demo:结构] '), { kind: 'structure', id: 'yafaya_demo' });
  assert.deepEqual(matchEntryComment('[GVU:yafaya_demo:补全]'), { kind: 'completion', id: 'yafaya_demo' });
  assert.equal(matchEntryComment('普通条目'), null);
});

test('解析标准示例并生成默认数据', () => {
  const decl = demoDecl();
  assert.equal(decl.analysis, true);
  assert.deepEqual(decl.defaultData, { 枝A: { 叶1: 50, 叶2: '' }, 动态枝B: {} });
});

test('拒绝不合格的结构条目', () => {
  const cases = [
    [{ gvu: 1, id: 'Bad', 结构: { a: 'int' } }, 'Bad', '英文小写'],
    [{ gvu: 1, id: 'stat_data', 结构: { a: 'int' } }, 'stat_data', '保留名'],
    [{ gvu: 1, id: 'constructor', 结构: { a: 'int' } }, 'constructor', '保留名'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'int' } }, 'a2', '不一致'],
    [{ gvu: 2, id: 'a1', 结构: { a: 'int' } }, 'a1', '协议版本'],
    [{ gvu: 1, id: 'a1', 结构: { 'x.y': 'int' } }, 'a1', '不能包含'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'float' } }, 'a1', '无法识别'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'int 5..1' } }, 'a1', '下限大于上限'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'int 0..10' }, 默认: { a: 11 } }, 'a1', '默认值有误'],
    [{ gvu: 1, id: 'a1', 结构: { a: 'int' }, 默认: { b: 1 } }, 'a1', '不在结构中'],
  ];
  for (const [raw, commentId, expected] of cases) {
    const result = parseStructureEntry(JSON.stringify(raw), commentId);
    assert.equal(result.ok, false);
    assert.match(result.error, new RegExp(expected));
  }
  assert.match(parseStructureEntry('{', 'a1').error, /不是合法的 JSON/);
});

test('范围不含 0 的数值默认取下限，动态枝预置成员补齐缺少的叶', () => {
  const result = parseStructureEntry(
    JSON.stringify({
      gvu: 1,
      id: 'a1',
      结构: { 心情: 'int 1..5', 角色: { '*': { 好感: 'int', 标签: 'str[]' } } },
      默认: { 角色: { 小明: { 好感: 3 } } },
    }),
    'a1',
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
    { op: 'replace', path: '/枝A/叶1', value: 101 },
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
  assert.equal(result.applied.length, 1);
  assert.equal(result.rejected.length, 9);
  assert.equal(result.data.枝A.叶2, '合法');
  assert.equal(result.data.枝A.叶1, 50);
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

test('数组超过最大项数时撤销追加', () => {
  const result = parseStructureEntry(JSON.stringify({ gvu: 1, id: 'a1', 结构: { 列表: 'str[] ≤2' } }), 'a1');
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
    '<gvu:aaa><analysis>分析</analysis><GVUPatch>[{"op":"replace","path":"/x","value":"\\u003c标签>"}]</GVUPatch></gvu:aaa>',
    '<gvu:bbb>没有补丁</gvu:bbb>',
    '<gvu:ccc><GVUPatch>[不是 JSON]</GVUPatch></gvu:ccc>',
    '<gvu:ddd><GVUPatch>\n```json\n[]\n```\n</GVUPatch></gvu:ddd>',
    '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>',
  ].join('\n');
  const blocks = extractBlocks(text);
  assert.deepEqual(
    blocks.map(block => block.id),
    ['aaa', 'bbb', 'ccc', 'ddd'],
  );
  assert.equal(blocks[0].operations[0].value, '<标签>');
  assert.match(blocks[1].error, /缺少/);
  assert.match(blocks[2].error, /不是合法的 JSON/);
  assert.deepEqual(blocks[3].operations, []);
});

test('正文前面顺带提到开始标签时，只取真正的块', () => {
  const block = '<gvu:aaa><GVUPatch>[{"op":"replace","path":"/x","value":1}]</GVUPatch></gvu:aaa>';
  const blocks = extractBlocks(`规划：最后附上 \`<gvu:aaa>\`。\n正文很长。\n${block}`);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].fingerprint, extractBlocks(block)[0].fingerprint);
});

test('同一更新块只结算一次', () => {
  const decl = demoDecl();
  const text = '<gvu:yafaya_demo><GVUPatch>[{"op":"add","path":"/动态枝B/甲","value":{}},{"op":"add","path":"/动态枝B/甲/叶3/-","value":"a"}]</GVUPatch></gvu:yafaya_demo>';
  const blocks = extractBlocks(text);
  const first = settleBlocks(decl, decl.defaultData, blocks, []);
  assert.equal(first.applied, 2);
  const again = settleBlocks(decl, first.data, blocks, first.prints);
  assert.equal(again.applied, 0);
  assert.deepEqual(again.data.动态枝B.甲.叶3, ['a']);
  const continued = extractBlocks(`${text}\n<gvu:yafaya_demo><GVUPatch>[{"op":"add","path":"/动态枝B/甲/叶3/-","value":"b"}]</GVUPatch></gvu:yafaya_demo>`);
  const next = settleBlocks(decl, first.data, continued, first.prints);
  assert.deepEqual(next.data.动态枝B.甲.叶3, ['a', 'b']);
});

test('接续历史数据时按新结构整理', () => {
  const decl = demoDecl();
  const preset = parseStructureEntry(JSON.stringify({ gvu: 1, id: 'pp', 结构: { 人: { '*': { x: 'int' } } }, 默认: { 人: { Ada: { x: 50 } } } }), 'pp').decl;
  assert.deepEqual(conformData(preset.schema, { 人: { Ada: { x: 'bad' }, Bob: { x: 'bad' } } }, preset.defaultData), { 人: { Ada: { x: 50 }, Bob: { x: 0 } } }, '动态枝预置成员取作者默认值');
  const conformed = conformData(decl.schema, { 枝A: { 叶1: 'x', 叶2: 'ok', 旧叶: 1 }, 动态枝B: { 甲: { 叶4: '丁' } } }, decl.defaultData);
  assert.deepEqual(conformed, { 枝A: { 叶1: 50, 叶2: 'ok' }, 动态枝B: { 甲: { 叶3: [], 叶4: '甲' } } }, '不合法的叶取作者默认值');
  assert.deepEqual(conformData(decl.schema, { 动态枝B: {} }, decl.defaultData).枝A, { 叶1: 50, 叶2: '' }, '缺少的枝取作者默认值');
});

test('提示词列出结构、当前数据和补全提示', () => {
  const decl = demoDecl();
  const prompt = renderPrompt([{ decl, data: decl.defaultData, completion: '根据剧情补全。' }]);
  assert.match(prompt, /\[GVU · yafaya_demo\]（需要分析）/);
  assert.match(prompt, /"\/动态枝B\/\*\/叶4": enum "甲"\|"乙"\|"丙"/);
  assert.match(prompt, /"\/枝A\/叶1": 50/);
  assert.match(prompt, /"\/动态枝B": \{\}/);
  assert.match(prompt, /根据剧情补全。/);
  assert.deepEqual(renderData(decl.schema, decl.defaultData), ['/枝A/叶1: 50', '/枝A/叶2: ""', '/动态枝B: {}']);
});

test('嵌套、交叉和多个补丁的块被拒绝，分析段中的补丁示例不算', () => {
  const patch = value => `<GVUPatch>[{"op":"replace","path":"/x","value":${value}}]</GVUPatch>`;
  const nested = extractBlocks(`<gvu:aaa>${patch(1)}<gvu:bbb>${patch(2)}</gvu:bbb></gvu:aaa>`);
  assert.deepEqual(nested.map(block => [block.id, Boolean(block.error)]), [['aaa', true], ['bbb', true]]);
  const bad = `<gvu:ccc><gvu:ddd>${patch(1)}</gvu:ddd></gvu:ccc>`;
  const apart = extractBlocks(`${bad}<gvu:aaa>${patch(5)}</gvu:aaa>${bad}`);
  assert.equal(apart.find(block => block.id === 'aaa').operations[0].value, 5, '前后独立的坏块不连累中间的合法块');
  const cut = extractBlocks(`<gvu:aaa><analysis>例如 <gvu:aaa>${patch(6)}</gvu:aaa>`);
  assert.equal(cut.every(block => block.error), true, '外层块和分析段都未闭合时，其中的示例块不执行');
  assert.equal(extractBlocks(`提到 <gvu:aaa> 标签。<gvu:aaa>${patch(7)}</gvu:aaa>`)[0].operations[0].value, 7);
  const chained = extractBlocks(`<gvu:aaa><gvu:bbb></gvu:aaa><gvu:ccc>${patch(8)}</gvu:bbb></gvu:ccc>`);
  assert.equal(chained.every(block => block.error), true, '链式交叉中留下的落单结束标签也算交叉');
  const afterCut = extractBlocks(`<gvu:aaa><analysis>文字</gvu:aaa><gvu:ccc>${patch(9)}</gvu:ccc>`);
  assert.match(afterCut[0].error, /未闭合/);
  assert.equal(afterCut[1].operations[0].value, 9, '分析段未闭合的块结束后，其后的独立块照常执行');
  const sameId = extractBlocks(`<gvu:aaa>${patch(1)}<gvu:aaa>${patch(2)}</gvu:aaa>${patch(3)}</gvu:aaa>`);
  assert.equal(sameId.every(block => block.error), true, '同 ID 嵌套时内层也不执行');
  assert.match(extractBlocks(`<gvu:aaa><analysis>示例 ${patch(4)}</gvu:aaa>`)[0].error, /未闭合/);
  const crossed = extractBlocks(`<gvu:aaa>${patch(1)}<gvu:bbb></gvu:aaa>${patch(2)}</gvu:bbb>`);
  assert.equal(crossed.every(block => block.error), true);
  assert.match(extractBlocks(`<gvu:aaa>${patch(1)}${patch(2)}</gvu:aaa>`)[0].error, /多个/);
  const withExample = extractBlocks(`<gvu:aaa><analysis>无变化时写 <GVUPatch>[]</GVUPatch></analysis>${patch(3)}</gvu:aaa>`);
  assert.equal(withExample[0].operations[0].value, 3);
  const crossedThenNested = extractBlocks(`<gvu:aaa><gvu:bbb></gvu:aaa><gvu:ccc>${patch(5)}</gvu:ccc></gvu:bbb>`);
  assert.equal(crossedThenNested.every(block => block.error), true, '交叉进来的开始标签仍参与配对，其中的块不执行');
  const mentionsClose = extractBlocks(`<gvu:aaa><analysis>结束标签写作 </gvu:aaa>，示例 <gvu:bbb>${patch(1)}</gvu:bbb></analysis>${patch(6)}</gvu:aaa>`);
  const afterBadAnalysis = extractBlocks(`<gvu:aaa><analysis>坏段</gvu:aaa><gvu:bbb><analysis>正常</analysis>${patch(7)}</gvu:bbb>`);
  assert.deepEqual(afterBadAnalysis.map(block => [block.id, Boolean(block.error)]), [['aaa', true], ['bbb', false]], '后面块自己的分析段不算前面坏段的结束');
  const lonelyClose = extractBlocks(`<gvu:aaa><analysis>坏段</gvu:aaa><gvu:bbb><analysis>正常</analysis>${patch(7)}</gvu:bbb> 文字 </analysis>`);
  assert.equal(lonelyClose.every(block => block.error), true, '截断的分析段之后还有它的 </analysis> 时，中间的块无法与举例区分，不执行');
  const exampleBeforeClose = extractBlocks(`<gvu:aaa><analysis>结束标签写作 </gvu:aaa>，示例 <gvu:bbb>${patch(9)}</gvu:bbb>。</analysis>`);
  assert.equal(exampleBeforeClose.every(block => block.error), true, '外层缺结束标签时，分析段里的示例也不执行');
  const mentionsBoth = extractBlocks(`<gvu:aaa><analysis>闭标签写作 </gvu:aaa>，示例 <gvu:bbb>${patch(9)}</gvu:bbb>，开标签写作 <analysis>。</analysis><GVUPatch>[]</GVUPatch></gvu:aaa>`);
  assert.equal(mentionsBoth.every(block => block.error), true, '归属有歧义的示例块不执行');
  assert.deepEqual(mentionsClose.map(block => [block.id, block.error, block.operations?.[0].value]), [['aaa', null, 6]], '完整分析段中提到的结束标签只是文字');
});

test('内容相同的块再次出现时照常结算', () => {
  const decl = demoDecl();
  const block = '<gvu:yafaya_demo><GVUPatch>[{"op":"add","path":"/动态枝B/甲/叶3/-","value":"签到"}]</GVUPatch></gvu:yafaya_demo>';
  const base = applyPatch(decl.schema, decl.defaultData, [{ op: 'add', path: '/动态枝B/甲', value: {} }]).data;
  const first = settleBlocks(decl, base, extractBlocks(block), []);
  const second = settleBlocks(decl, first.data, extractBlocks(`${block}\n${block}`), first.prints);
  assert.deepEqual(second.data.动态枝B.甲.叶3, ['签到', '签到']);
  const again = settleBlocks(decl, second.data, extractBlocks(`${block}\n${block}`), second.prints);
  assert.equal(again.applied, 0, '同一正文重复处理不再追加');
});

test('注入的名称与数据不含宏和模板标记，JSON 解析后还原', () => {
  const decl = demoDecl();
  const data = { ...decl.defaultData, 枝A: { 叶1: 50, 叶2: '<user>{{char}}' } };
  const prompt = renderPrompt([{ decl, data, completion: null }]);
  const dataPart = prompt.slice(prompt.indexOf('当前数据：'));
  assert.doesNotMatch(dataPart, /<|\{\{/);
  assert.equal(JSON.parse(literal(JSON.stringify('<% x %>{{setvar::a::1}}'))), '<% x %>{{setvar::a::1}}');
  assert.deepEqual(renderData(decl.schema, data)[1], '/枝A/叶2: "<user>{{char}}"', '回复下方的显示不转义');
  // 新版宏引擎会把 \{ 还原为 {，花括号一律转义后不再出现
  assert.equal(JSON.parse(literal(JSON.stringify('\\{x}'))), '\\{x}');
  assert.doesNotMatch(literal(JSON.stringify('\\{x}')), /\\[{}]/);
  assert.equal(literal('str <= 8'), 'str <= 8', '不构成标记的 < 保持可读');
  const keyed = parseStructureEntry(JSON.stringify({ gvu: 1, id: 'kk', 结构: { '*': 'int' } }), 'kk').decl;
  const lines = renderPrompt([{ decl: keyed, data: { '<user>': 1, '\\u003cuser>': 2 }, completion: null }]).split('\n');
  const paths = lines.filter(line => /: [12]$/.test(line)).map(line => JSON.parse(line.slice(0, line.lastIndexOf(':'))));
  assert.deepEqual(paths, ['/<user>', '/\\u003cuser>'], '两个不同的键渲染为不同的路径');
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
