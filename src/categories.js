// 世界书页的条目分类：读写 [GVU分类] 条目的正文，把分类对上书中的条目，以及分类草稿的增删改与移动。纯逻辑，不依赖酒馆，可在 node 中测试。
import { matchEntryComment } from './core.js';

export const CATEGORY_FORMAT = 1;
export const CATEGORY_COMMENT = '[GVU分类] 条目分类';
// 与 [GSchema_ID] 相同：标记可写在标题任意位置，不区分大小写
const CATEGORY_TAG = /\[GVU分类\]/i;
const NAME_MAX = 40;

export const isCategoryComment = comment => CATEGORY_TAG.test(String(comment ?? ''));

/** GVU 自己的条目（结构、初始变量、分类）：只存声明，不进提示词，世界书页不列出。 */
export const isMetaEntry = entry => isCategoryComment(entry?.comment) || matchEntryComment(entry?.comment) !== null;

const sameUid = (a, b) => String(a) === String(b);

/** 按世界书编辑器的默认顺序排列条目：displayIndex 升序，缺省的排最后，相同时按 uid。 */
export function orderedEntries(book) {
  const order = entry => entry.displayIndex ?? Infinity;
  return Object.values(book?.entries ?? {}).sort((a, b) => order(a) - order(b) || Number(a.uid) - Number(b.uid));
}

/** 书中可分类、可开关的条目。 */
export const contentEntries = book => orderedEntries(book).filter(entry => !isMetaEntry(entry));

/** 检查分类名称；合法时返回 null，否则返回原因。exceptIndex 是正在改名的分类本身。 */
export function checkCategoryName(name, draft, exceptIndex = -1) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return '分类名称不能为空';
  if (trimmed.length > NAME_MAX) return `分类名称不能超过 ${NAME_MAX} 个字`;
  if (trimmed === '未分类') return '“未分类”是保留名，请换一个名称';
  if (draft.some((category, index) => index !== exceptIndex && category.名称 === trimmed)) return `已有名为“${trimmed}”的分类`;
  return null;
}

/**
 * 读取 [GVU分类] 条目的正文。空正文视为还没有分类。
 * @returns {{ok: true, categories: {名称: string, 条目: {uid: number | string, 标题: string}[]}[]} | {ok: false, error: string}}
 */
export function parseCategoryText(text) {
  if (String(text ?? '').trim() === '') return { ok: true, categories: [] };
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `不是有效的 JSON：${error.message}` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: '正文须为 JSON 对象' };
  if (value.gvu分类 !== CATEGORY_FORMAT) return { ok: false, error: `缺少 "gvu分类": ${CATEGORY_FORMAT}，或版本不受支持` };
  const list = value.分类 ?? [];
  if (!Array.isArray(list)) return { ok: false, error: '“分类”须为数组' };
  const categories = [];
  for (const [index, category] of list.entries()) {
    if (!category || typeof category !== 'object' || Array.isArray(category)) return { ok: false, error: `第 ${index + 1} 个分类须为对象` };
    const name = typeof category.名称 === 'string' ? category.名称.trim() : '';
    const problem = checkCategoryName(name, categories);
    if (problem) return { ok: false, error: `第 ${index + 1} 个分类：${problem}` };
    const refs = category.条目 ?? [];
    if (!Array.isArray(refs)) return { ok: false, error: `分类“${name}”的“条目”须为数组` };
    const items = [];
    for (const ref of refs) {
      const uid = typeof ref?.uid === 'string' && /^\d+$/.test(ref.uid) ? Number(ref.uid) : ref?.uid;
      const title = typeof ref?.标题 === 'string' ? ref.标题 : '';
      if (!Number.isInteger(uid) && title === '') return { ok: false, error: `分类“${name}”中有条目既没有 uid 也没有标题` };
      items.push({ uid: Number.isInteger(uid) ? uid : null, 标题: title });
    }
    categories.push({ 名称: name, 条目: items });
  }
  return { ok: true, categories };
}

/**
 * 取出书中的分类条目：有多条时用排在最前的一条。
 * @returns {{entry: object | null, duplicates: number, categories: object[], error: string | null}}
 */
export function readCategories(book) {
  const [entry = null, ...rest] = orderedEntries(book).filter(item => isCategoryComment(item.comment));
  const parsed = entry ? parseCategoryText(entry.content) : { ok: true, categories: [] };
  return { entry, duplicates: rest.length, categories: parsed.ok ? parsed.categories : [], error: parsed.ok ? null : parsed.error };
}

/**
 * 把分类对上书中的条目：先按 uid，找不到时按标题；仍找不到的标为已失效，不自动删除。
 * 一个条目只属于一个分类，先出现的分类优先；没进任何分类的条目归入“未分类”。
 * @param {object[]} entries contentEntries 的结果
 * @returns {{groups: {名称: string, items: {ref: object, entry: object | null}[]}[], uncategorized: object[]}}
 */
export function resolveCategories(entries, categories) {
  const claimed = new Set();
  const groups = categories.map(category => ({ 名称: category.名称, items: category.条目.map(ref => ({ ref, entry: null })) }));
  // 先全部按 uid 对，再按标题对：按标题找到的条目不会抢走后面按 uid 指向它的分类
  for (const group of groups) {
    for (const item of group.items) {
      if (item.ref.uid === null) continue;
      const entry = entries.find(candidate => sameUid(candidate.uid, item.ref.uid));
      if (entry && !claimed.has(entry)) {
        item.entry = entry;
        claimed.add(entry);
      }
    }
  }
  for (const group of groups) {
    for (const item of group.items) {
      if (item.entry || item.ref.标题 === '') continue;
      const entry = entries.find(candidate => !claimed.has(candidate) && candidate.comment === item.ref.标题);
      if (entry) {
        item.entry = entry;
        claimed.add(entry);
      }
    }
  }
  return { groups, uncategorized: entries.filter(entry => !claimed.has(entry)) };
}

/** 保存用的正文：对上的条目按当前 uid 和标题记下，已失效的保持原样。 */
export function categoryText(entries, categories) {
  const { groups } = resolveCategories(entries, categories);
  const value = {
    gvu分类: CATEGORY_FORMAT,
    分类: groups.map(group => ({
      名称: group.名称,
      条目: group.items.map(({ ref, entry }) => (entry ? { uid: entry.uid, 标题: entry.comment ?? '' } : { ...(ref.uid === null ? {} : { uid: ref.uid }), 标题: ref.标题 })),
    })),
  };
  return JSON.stringify(value, null, 2);
}

/** 分类与启用状态：总开关在分类里所有条目都启用时为开。 */
export function groupState(entries) {
  const enabled = entries.filter(entry => !entry.disable).length;
  return { enabled, total: entries.length, on: entries.length > 0 && enabled === entries.length };
}

// ── 分类草稿的修改：都返回新的数组，不改动传入的草稿 ──

export function addCategory(draft, name) {
  return [...draft, { 名称: String(name).trim(), 条目: [] }];
}

export function renameCategory(draft, index, name) {
  return draft.map((category, i) => (i === index ? { ...category, 名称: String(name).trim() } : category));
}

/** 删除分类：其中的条目回到“未分类”，条目本身不受影响。 */
export function removeCategory(draft, index) {
  return draft.filter((_, i) => i !== index);
}

/** 把条目移入第 target 个分类，target 为 null 时移出分类。先去掉其他分类中对上它的引用。 */
export function moveEntry(draft, entries, entry, target) {
  const { groups } = resolveCategories(entries, draft);
  const next = groups.map(group => ({ 名称: group.名称, 条目: group.items.filter(item => item.entry !== entry).map(item => item.ref) }));
  if (target !== null) next[target].条目.push({ uid: entry.uid, 标题: entry.comment ?? '' });
  return next;
}

/** 移除分类中一条已失效的引用。 */
export function removeRef(draft, index, ref) {
  return draft.map((category, i) => (i === index ? { ...category, 条目: category.条目.filter(item => item !== ref) } : category));
}

/** 两份分类内容相同（比较正文）。 */
export const sameCategories = (a, b) => JSON.stringify(a) === JSON.stringify(b);
