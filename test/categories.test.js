// 世界书页的条目分类：解析、对上条目、草稿修改与保存正文。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCategory,
  categoryText,
  checkCategoryName,
  contentEntries,
  groupState,
  isCategoryComment,
  isMetaEntry,
  moveEntry,
  orderedEntries,
  parseCategoryText,
  readCategories,
  removeCategory,
  removeRef,
  renameCategory,
  resolveCategories,
} from '../src/categories.js';

const entry = (uid, comment, extra = {}) => ({ uid, comment, content: '', disable: false, displayIndex: uid, ...extra });

function bookOf(...entries) {
  return { entries: Object.fromEntries(entries.map(item => [item.uid, item])) };
}

const doc = categories => JSON.stringify({ gvu分类: 1, 分类: categories });

test('分类标记写在标题任意位置、不区分大小写；GVU 自己的条目不列出', () => {
  assert.equal(isCategoryComment('[GVU分类] 条目分类'), true);
  assert.equal(isCategoryComment('作者用 [gvu分类]'), true);
  assert.equal(isCategoryComment('GVU分类'), false);
  assert.equal(isMetaEntry(entry(1, '[GSchema_demo] 结构')), true);
  assert.equal(isMetaEntry(entry(2, '[GInitVar_demo] 初始变量')), true);
  assert.equal(isMetaEntry(entry(3, '世界观')), false);
  const book = bookOf(entry(1, '世界观'), entry(2, '[GVU分类]'), entry(3, '[GSchema_demo] 结构'), entry(4, '人物'));
  assert.deepEqual(contentEntries(book).map(item => item.uid), [1, 4]);
});

test('条目按 displayIndex 排列，缺省的排最后，相同时按 uid', () => {
  const book = bookOf(entry(1, 'a', { displayIndex: 5 }), entry(2, 'b', { displayIndex: undefined }), entry(3, 'c', { displayIndex: 0 }), entry(4, 'd', { displayIndex: 5 }));
  assert.deepEqual(orderedEntries(book).map(item => item.uid), [3, 1, 4, 2]);
});

test('解析分类正文：空正文没有分类，uid 可写成数字字符串，缺少的字段取空', () => {
  assert.deepEqual(parseCategoryText(''), { ok: true, categories: [] });
  assert.deepEqual(parseCategoryText(' \n'), { ok: true, categories: [] });
  assert.deepEqual(parseCategoryText(JSON.stringify({ gvu分类: 1 })), { ok: true, categories: [] });
  assert.deepEqual(parseCategoryText(doc([{ 名称: ' 地点 ', 条目: [{ uid: '3', 标题: '酒馆' }, { 标题: '城门' }] }, { 名称: '空' }])), {
    ok: true,
    categories: [
      { 名称: '地点', 条目: [{ uid: 3, 标题: '酒馆' }, { uid: null, 标题: '城门' }] },
      { 名称: '空', 条目: [] },
    ],
  });
});

test('分类正文有误时给出原因', () => {
  const cases = [
    ['{', /不是有效的 JSON/],
    ['[]', /JSON 对象/],
    [JSON.stringify({ 分类: [] }), /gvu分类/],
    [JSON.stringify({ gvu分类: 2, 分类: [] }), /gvu分类/],
    [JSON.stringify({ gvu分类: 1, 分类: {} }), /须为数组/],
    [doc([{ 名称: '' }]), /不能为空/],
    [doc([{ 名称: '未分类' }]), /保留名/],
    [doc([{ 名称: '甲' }, { 名称: '甲' }]), /已有名为“甲”/],
    [doc([{ 名称: '甲', 条目: [{}] }]), /既没有 uid 也没有标题/],
    [doc([{ 名称: '甲', 条目: 1 }]), /须为数组/],
  ];
  for (const [text, reason] of cases) {
    const result = parseCategoryText(text);
    assert.equal(result.ok, false, text);
    assert.match(result.error, reason, text);
  }
});

test('有多条分类条目时用排在最前的一条，并报告重复数', () => {
  const first = entry(5, '[GVU分类] 甲', { displayIndex: 1, content: doc([{ 名称: '甲' }]) });
  const second = entry(2, '[GVU分类] 乙', { displayIndex: 9, content: doc([{ 名称: '乙' }]) });
  const read = readCategories(bookOf(second, first));
  assert.equal(read.entry, first);
  assert.equal(read.duplicates, 1);
  assert.deepEqual(read.categories.map(item => item.名称), ['甲']);
  assert.equal(read.error, null);
  const broken = readCategories(bookOf(entry(1, '[GVU分类]', { content: '{' })));
  assert.deepEqual(broken.categories, []);
  assert.match(broken.error, /JSON/);
  assert.deepEqual(readCategories(bookOf(entry(1, '世界观'))), { entry: null, duplicates: 0, categories: [], error: null });
});

test('uid 和标题都一致的先对上，再按标题，最后按 uid，仍找不到的标为已失效；一个条目只属于一个分类', () => {
  const entries = [entry(1, '酒馆'), entry(2, '城门'), entry(3, '林晚'), entry(4, '旧条目')];
  const categories = [
    { 名称: '地点', 条目: [{ uid: 1, 标题: '酒馆' }, { uid: 99, 标题: '城门' }, { uid: 98, 标题: '已删除' }] },
    // uid 1 已被“地点”占用；按标题找“林晚”不会抢走后面按 uid 指向它的引用
    { 名称: '人物', 条目: [{ uid: 1, 标题: '酒馆' }, { uid: null, 标题: '旧条目' }, { uid: 3, 标题: '改过名' }] },
  ];
  const { groups, uncategorized } = resolveCategories(entries, categories);
  assert.deepEqual(groups[0].items.map(item => item.entry?.uid ?? null), [1, 2, null]);
  assert.deepEqual(groups[1].items.map(item => item.entry?.uid ?? null), [null, 4, 3]);
  assert.deepEqual(uncategorized, []);
});

test('uid 被别的条目占用时仍按标题对上：删掉后新建、复制后删原件都不会认错', () => {
  const entries = [entry(0, '新条目'), entry(1, '酒馆')];
  const { groups, uncategorized } = resolveCategories(entries, [{ 名称: '地点', 条目: [{ uid: 0, 标题: '酒馆' }] }]);
  assert.equal(groups[0].items[0].entry, entries[1]);
  assert.deepEqual(uncategorized, [entries[0]]);
});

test('标题匹配不会抢走后面按 uid 指向它的分类', () => {
  const entries = [entry(7, '城门')];
  const { groups } = resolveCategories(entries, [
    { 名称: '甲', 条目: [{ uid: 50, 标题: '城门' }] },
    { 名称: '乙', 条目: [{ uid: 7, 标题: '城门' }] },
  ]);
  assert.equal(groups[0].items[0].entry, null);
  assert.equal(groups[1].items[0].entry, entries[0]);
});

test('保存正文按当前 uid 和标题记下对上的条目，已失效的保持原样', () => {
  const entries = [entry(1, '酒馆（新）'), entry(2, '城门')];
  const text = categoryText(entries, [{ 名称: '地点', 条目: [{ uid: 1, 标题: '酒馆' }, { uid: null, 标题: '城门' }, { uid: 9, 标题: '已删除' }, { uid: null, 标题: '无' }] }]);
  assert.deepEqual(JSON.parse(text), {
    gvu分类: 1,
    分类: [{ 名称: '地点', 条目: [{ uid: 1, 标题: '酒馆（新）' }, { uid: 2, 标题: '城门' }, { uid: 9, 标题: '已删除' }, { 标题: '无' }] }],
  });
  assert.deepEqual(parseCategoryText(text).ok, true);
});

test('草稿：新建、改名、删除分类与移动条目，不改动原草稿', () => {
  const entries = [entry(1, '酒馆'), entry(2, '城门'), entry(3, '林晚')];
  const empty = [];
  let draft = addCategory(empty, ' 地点 ');
  assert.deepEqual(empty, []);
  draft = addCategory(draft, '人物');
  draft = moveEntry(draft, entries, entries[0], 0);
  draft = moveEntry(draft, entries, entries[1], 0);
  const before = draft;
  draft = moveEntry(draft, entries, entries[0], 1);
  assert.deepEqual(before[0].条目.map(ref => ref.uid), [1, 2]);
  assert.deepEqual(draft.map(category => category.条目.map(ref => ref.uid)), [[2], [1]]);
  draft = moveEntry(draft, entries, entries[1], null);
  assert.deepEqual(draft.map(category => category.条目.length), [0, 1]);
  draft = renameCategory(draft, 1, '角色');
  assert.deepEqual(draft.map(category => category.名称), ['地点', '角色']);
  draft = removeCategory(draft, 1);
  assert.deepEqual(resolveCategories(entries, draft).uncategorized.map(item => item.uid), [1, 2, 3]);
});

test('移动条目时去掉按标题对上它的旧引用，保留其他已失效的引用；可单独移除失效引用', () => {
  const entries = [entry(1, '酒馆')];
  const stale = { uid: 9, 标题: '已删除' };
  const draft = [
    { 名称: '甲', 条目: [{ uid: null, 标题: '酒馆' }, stale] },
    { 名称: '乙', 条目: [] },
  ];
  const moved = moveEntry(draft, entries, entries[0], 1);
  assert.deepEqual(moved[0].条目, [stale]);
  assert.deepEqual(moved[1].条目, [{ uid: 1, 标题: '酒馆' }]);
  assert.deepEqual(removeRef(moved, 0, stale)[0].条目, []);
});

test('分类名称不能为空、过长、重名或用“未分类”；改名时不与自己比较', () => {
  const draft = [{ 名称: '地点', 条目: [] }];
  assert.match(checkCategoryName('  ', draft), /不能为空/);
  assert.match(checkCategoryName('x'.repeat(41), draft), /不能超过/);
  assert.match(checkCategoryName('地点', draft), /已有/);
  assert.match(checkCategoryName('未分类', draft), /保留名/);
  assert.equal(checkCategoryName('地点', draft, 0), null);
  assert.equal(checkCategoryName('人物', draft), null);
});

test('总开关：全部启用时为开，没有条目时为关', () => {
  assert.deepEqual(groupState([entry(1, 'a'), entry(2, 'b', { disable: true })]), { enabled: 1, total: 2, on: false });
  assert.deepEqual(groupState([entry(1, 'a')]), { enabled: 1, total: 1, on: true });
  assert.deepEqual(groupState([]), { enabled: 0, total: 0, on: false });
});
