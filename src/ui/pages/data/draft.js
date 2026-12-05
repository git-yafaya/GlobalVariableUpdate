// 数据页的草稿：表单中的修改先记在这里（数据 + 动态枝成员改名前的名字），保存时交给 runtime 写成手动修改块。纯函数，不依赖界面。
import { defaultValue, diffData, leafError, normalizeValue, sameData } from '../../../core.js';

const escapeSegment = segment => segment.replace(/~/g, '~0').replace(/\//g, '~1');
const FORBIDDEN_NAMES = new Set(['__proto__', 'constructor', 'prototype']);

/** 路径段 → JSON Pointer，如 ['成员', '阿青'] → /成员/阿青。 */
export const pointer = segments => segments.map(segment => `/${escapeSegment(segment)}`).join('');

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** 按路径段取值，只认自有属性。 */
export const valueAt = (data, segments) => segments.reduce((current, key) => (isObject(current) && Object.hasOwn(current, key) ? current[key] : undefined), data);

/** 改了 segments 处的新数据：沿途复制，不改原数据。 */
function setAt(data, segments, value) {
  if (segments.length === 0) return value;
  const [head, ...rest] = segments;
  return { ...data, [head]: setAt(data[head], rest, value) };
}

/**
 * @typedef {{data: object, origins: Record<string, Record<string, string | null>>}} Draft
 * origins 与 core.js 的 diffData 相同：{ [动态枝在草稿中的路径]: { [现名]: 原名 | null } }，null 表示新增
 */

/** @returns {Draft} */
export const createDraft = data => ({ data: structuredClone(data), origins: {} });

/** @returns {Draft} */
export const setValue = (draft, segments, value) => ({ ...draft, data: setAt(draft.data, segments, value) });

const originOf = (origins, parent, name) => {
  const names = origins[parent] ?? {};
  return Object.hasOwn(names, name) ? names[name] : name;
};

/** 某成员之下记的改名跟着成员挪到新路径；to 为 null 时一并删除。 */
function moveOrigins(origins, from, to) {
  return Object.fromEntries(
    Object.entries(origins).flatMap(([key, names]) => {
      if (key !== from && !key.startsWith(`${from}/`)) return [[key, names]];
      return to === null ? [] : [[to + key.slice(from.length), names]];
    }),
  );
}

function withName(origins, parent, name, origin) {
  const names = { ...origins[parent] };
  if (origin === undefined) delete names[name];
  else names[name] = origin;
  return { ...origins, [parent]: names };
}

/** 动态枝成员改名，位置不变；记下原名，保存时生成 move。 */
export function renameMember(draft, parentSegments, from, to) {
  const parent = pointer(parentSegments);
  const origin = originOf(draft.origins, parent, from);
  const moved = moveOrigins(draft.origins, `${parent}/${escapeSegment(from)}`, `${parent}/${escapeSegment(to)}`);
  const members = Object.fromEntries(Object.entries(valueAt(draft.data, parentSegments)).map(([key, value]) => [key === from ? to : key, value]));
  return { data: setAt(draft.data, parentSegments, members), origins: withName(withName(moved, parent, from), parent, to, origin) };
}

/** 新增动态枝成员。 */
export function addMember(draft, parentSegments, name, value) {
  const parent = pointer(parentSegments);
  return { data: setAt(draft.data, parentSegments, { ...valueAt(draft.data, parentSegments), [name]: value }), origins: withName(draft.origins, parent, name, null) };
}

/** 删除动态枝成员。 */
export function removeMember(draft, parentSegments, name) {
  const parent = pointer(parentSegments);
  const members = { ...valueAt(draft.data, parentSegments) };
  delete members[name];
  const origins = withName(moveOrigins(draft.origins, `${parent}/${escapeSegment(name)}`, null), parent, name);
  return { data: setAt(draft.data, parentSegments, members), origins };
}

/** 草稿中某处在原数据中的路径段；位于新增成员中时为 null。 */
export function originSegments(schema, origins, segments) {
  let node = schema;
  const result = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (node.kind === 'branch') {
      node = node.children[segment];
      result.push(segment);
    } else if (node.kind === 'dynamic') {
      const origin = originOf(origins, pointer(segments.slice(0, index)), segment);
      if (origin === null) return null;
      node = node.item;
      result.push(origin);
    } else return null;
  }
  return result;
}

/** 草稿中某处相对原数据的状态：'new'（新增成员及其内部）、'renamed'（改了名的成员）、'changed'（值变了）或 null。 */
export function changeAt(schema, loaded, draft, segments) {
  const origin = originSegments(schema, draft.origins, segments);
  if (origin === null) return 'new';
  if (segments.length > 0 && origin.at(-1) !== segments.at(-1)) return 'renamed';
  return sameData(valueAt(loaded, origin), valueAt(draft.data, segments)) ? null : 'changed';
}

/** 把一个叶还原为原数据中的值。 */
export function revertLeaf(schema, loaded, draft, segments) {
  return setValue(draft, segments, structuredClone(valueAt(loaded, originSegments(schema, draft.origins, segments))));
}

/** 草稿相对原数据的修改，按补丁的顺序列出；条数即“N 项修改”。 */
export const changesOf = (schema, loaded, draft) => diffData(schema, loaded, draft.data, draft.origins);

/** 草稿中不合法的叶：路径 → 原因。数字框里输入的非数字会原样记进草稿，在这里报出。 */
export function collectErrors(node, value, segments = [], out = {}) {
  if (node.kind === 'leaf') {
    const problem = leafError(node, value);
    if (problem) out[pointer(segments)] = problem;
    return out;
  }
  const children = node.kind === 'branch' ? Object.entries(node.children) : Object.keys(value ?? {}).map(key => [key, node.item]);
  for (const [key, child] of children) collectErrors(child, value?.[key], [...segments, key], out);
  return out;
}

/** 成员名不合法时返回原因（与 core.js 的命名规则一致）；noun 是重名提示里对这个名称的叫法。 */
export function memberNameError(name, siblings, noun = '成员') {
  if (name === '') return '名称不能为空';
  if (/[.[\]]/.test(name)) return '名称不能包含 . [ ]';
  if (FORBIDDEN_NAMES.has(name)) return '名称不能使用保留字';
  if (siblings.includes(name)) return `已有同名${noun}`;
  return null;
}

/** 新成员的初值：作者在初始变量里预置过同名成员时取预置值，否则取类型默认值（与 conformData 一致）。 */
export function newMember(itemNode, presets, name) {
  return isObject(presets) && Object.hasOwn(presets, name) ? structuredClone(presets[name]) : defaultValue(itemNode);
}

/** 数字框的文字 → 数值；不是数值时为 null。 */
export function parseNumber(text) {
  const trimmed = String(text).trim();
  const number = trimmed === '' ? NaN : Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

/** 越界取边界，与结算的宽容规则一致。 */
export const clamp = (leaf, number) => (leaf.min === undefined ? number : Math.min(Math.max(number, leaf.min), leaf.max));

/** 约束提示：数值范围、文字字数、列表项数，over 为已超出；没有约束时为 null。 */
export function limitText(leaf, value) {
  if ((leaf.type === 'int' || leaf.type === 'num') && leaf.min !== undefined) return { text: `${leaf.min}–${leaf.max}`, over: false };
  if (leaf.type === 'str' && leaf.maxLength !== undefined) {
    const count = [...value].length;
    return { text: `${count}/${leaf.maxLength}`, over: count > leaf.maxLength };
  }
  if (leaf.type === 'str[]' && leaf.maxItems !== undefined) return { text: `${value.length}/${leaf.maxItems}`, over: value.length > leaf.maxItems };
  return null;
}

/** 步进按钮每次的增减：整数为 1；有范围的数值取范围的百分之一左右（0..1 为 0.01），无范围为 1。 */
function stepOf(leaf) {
  if (leaf.type === 'int' || leaf.min === undefined || leaf.max <= leaf.min) return 1;
  return 10 ** (Math.floor(Math.log10(leaf.max - leaf.min)) - 2);
}

/** 步进一次后的值，去掉浮点误差并取边界。 */
export function stepValue(leaf, value, direction) {
  const step = stepOf(leaf);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return clamp(leaf, Number((value + step * direction).toFixed(decimals)));
}

/**
 * 读取源码视图的文字：JSON 或 YAML，按结构校验并补齐缺少的叶。
 * @param {(text: string) => any} read 解析文字，失败时抛出
 * @returns {{ok: true, value: object} | {ok: false, error: string}}
 */
export function parseSource(schema, text, read) {
  let raw;
  try {
    raw = read(text);
  } catch (error) {
    return { ok: false, error: `无法解析：${error.message}` };
  }
  return normalizeValue(schema, raw);
}
