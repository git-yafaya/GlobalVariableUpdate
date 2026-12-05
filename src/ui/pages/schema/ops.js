// 结构页可视编辑用的纯函数：叶的类型与约束（输入文字的解析、摘要）、结构树的增删改移、枝与动态枝互转，以及写回条目文字。
// 结构用 core.js 解析出的节点表示（leaf、branch、dynamic）；路径是键的数组，动态枝的成员结构记作 '*'。
import { formatLeaf } from '../../../core.js';
import { memberNameError } from '../data/draft.js';

export const MEMBER = '*';
/** 动态枝的成员结构在界面里的名字；动态枝改为普通枝时，不是枝的成员结构也以它为字段名。 */
export const MEMBER_NAME = '成员';
const DEFAULT_OPTIONS = ['选项一', '选项二'];

export const LEAF_TYPES = [
  { value: 'int', label: '整数' },
  { value: 'num', label: '数值' },
  { value: 'str', label: '文字' },
  { value: 'bool', label: '开关' },
  { value: 'str[]', label: '文字列表' },
  { value: 'enum', label: '选项' },
];
const typeLabel = type => LEAF_TYPES.find(entry => entry.value === type).label;

/** 叶的约束：范围、上限（文字为字数，文字列表为项数）、选项。 */
const leafLimits = leaf => ({ min: leaf.min, max: leaf.max, limit: leaf.maxLength ?? leaf.maxItems, options: leaf.options });

/** 新叶。不带 source，写回时按规范写法生成；只有未改动的叶沿用原写法，免得无关的叶被改写。 */
export function makeLeaf(type, { min, max, limit, options } = {}) {
  const leaf = { kind: 'leaf', type };
  if ((type === 'int' || type === 'num') && min !== undefined) Object.assign(leaf, { min, max });
  if (type === 'str' && limit !== undefined) leaf.maxLength = limit;
  if (type === 'str[]' && limit !== undefined) leaf.maxItems = limit;
  if (type === 'enum') leaf.options = options?.length ? options : DEFAULT_OPTIONS;
  return leaf;
}

/** 改类型：能保留的约束带过去（整数与数值互转保留范围，整数只收整数；文字与文字列表保留上限；选项只在选项之间保留）。 */
export function changeLeafType(leaf, type) {
  if (leaf.type === type) return leaf;
  const limits = leafLimits(leaf);
  if (type === 'int' && !(Number.isSafeInteger(limits.min) && Number.isSafeInteger(limits.max))) Object.assign(limits, { min: undefined, max: undefined });
  return makeLeaf(type, limits);
}

/** 叶的一行摘要，如“整数 0–100”“文字 ≤8”“选项 甲/乙/丙”。 */
export function leafSummary(leaf) {
  const label = typeLabel(leaf.type);
  switch (leaf.type) {
    case 'int':
    case 'num':
      return leaf.min === undefined ? label : `${label} ${leaf.min}–${leaf.max}`;
    case 'str':
      return leaf.maxLength === undefined ? label : `${label} ≤${leaf.maxLength}`;
    case 'str[]':
      return leaf.maxItems === undefined ? label : `${label} ≤${leaf.maxItems}`;
    case 'enum':
      return `${label} ${leaf.options.join('/')}`;
    default:
      return label;
  }
}

const DECIMAL = /^-?\d+(?:\.\d+)?$/;
const INTEGER = /^-?\d+$/;

/** 范围输入框里的一个数；类型字符串只认这种写法，过大或过小的数会变成科学计数法，写不回去，一并拒绝；整数还须在安全范围内。 */
function parseBound(text, integer) {
  if (!(integer ? INTEGER : DECIMAL).test(text)) return null;
  const number = Number(text);
  if (integer && !Number.isSafeInteger(number)) return null;
  return DECIMAL.test(String(number)) ? number + 0 : null;
}

/**
 * 范围的两个输入框 → 范围：两个都空为不限；否则须成对填写，且最小不大于最大。
 * pending 表示只是没填完（输入过程中不必急着报错）。
 * @returns {{ok: true, min?: number, max?: number} | {ok: false, error: string, pending?: boolean}}
 */
export function rangeFromText(type, minText, maxText) {
  const [min, max] = [minText, maxText].map(text => text.trim());
  if (min === '' && max === '') return { ok: true };
  if (min === '' || max === '') return { ok: false, pending: true, error: '最小和最大需同时填写' };
  const [low, high] = [min, max].map(text => parseBound(text, type === 'int'));
  if (low === null || high === null) return { ok: false, error: type === 'int' ? '应为整数' : '应为数值' };
  if (low > high) return { ok: false, error: '最小不能大于最大' };
  return { ok: true, min: low, max: high };
}

/** 字数或项数上限的输入框 → 上限：空为不限，否则须是正整数。 */
export function limitFromText(text) {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true };
  const limit = /^\d+$/.test(trimmed) ? Number(trimmed) : 0;
  return Number.isSafeInteger(limit) && limit > 0 ? { ok: true, limit } : { ok: false, error: '应为正整数' };
}

/** 新增的选项不合法时返回原因：不能为空或重复；选项之间用 | 分隔，所以不能含 |。 */
export function optionError(name, options) {
  if (name === '') return '选项不能为空';
  if (name.includes('|')) return '选项不能包含 |';
  if (options.includes(name)) return '已有同名选项';
  return null;
}

/** 字段名不合法时返回原因：与动态枝成员名的规则相同，另外 * 是动态枝的记号，不能作字段名。 */
export const fieldNameError = (name, siblings) => (name === '*' ? '名称不能为 *' : memberNameError(name, siblings, '字段'));

const childEntries = node => (node.kind === 'branch' ? Object.entries(node.children) : [[MEMBER, node.item]]);
const withChildren = (node, entries) => (node.kind === 'branch' ? { kind: 'branch', children: Object.fromEntries(entries) } : { kind: 'dynamic', item: entries[0][1] });

/** 路径处的节点。 */
const nodeAt = (root, path) => path.reduce((node, key) => (node.kind === 'branch' ? node.children[key] : node.item), root);

/** 改路径处的节点，沿途复制，位置和顺序不变。 */
function updateAt(node, path, change) {
  if (path.length === 0) return change(node);
  const [head, ...rest] = path;
  return withChildren(node, childEntries(node).map(([key, child]) => [key, key === head ? updateAt(child, rest, change) : child]));
}

/** 把路径处的节点换成另一个节点。 */
export const setNode = (root, path, node) => updateAt(root, path, () => node);

const uniqueName = (base, taken) => {
  let name = base;
  for (let count = 2; taken.includes(name); count += 1) name = `${base} ${count}`;
  return name;
};

/** 新枝和新动态枝带一个文字叶：枝不能为空，否则一添加结构就无法解析。 */
const newBranch = () => ({ kind: 'branch', children: { 新字段: makeLeaf('str') } });
const NEW_NODES = {
  leaf: ['新字段', () => makeLeaf('str')],
  branch: ['新枝', newBranch],
  dynamic: ['新动态枝', () => ({ kind: 'dynamic', item: newBranch() })],
};

/**
 * 在枝末尾添加一个新字段，名称取默认名（重名时加序号）。
 * @param {'leaf' | 'branch' | 'dynamic'} kind
 * @returns {{root: object, path: string[]}} 新结构，和新字段的路径
 */
export function addChild(root, path, kind) {
  const [base, create] = NEW_NODES[kind];
  const name = uniqueName(base, Object.keys(nodeAt(root, path).children));
  return { root: updateAt(root, path, branch => withChildren(branch, [...childEntries(branch), [name, create()]])), path: [...path, name] };
}

/** 能否删除：枝不能删到空，动态枝的成员结构不能单独删。 */
export function canRemove(root, path) {
  if (path.length === 0) return false;
  const parent = nodeAt(root, path.slice(0, -1));
  return parent.kind === 'branch' && Object.keys(parent.children).length > 1;
}

export function removeAt(root, path) {
  if (!canRemove(root, path)) return root;
  return updateAt(root, path.slice(0, -1), parent => withChildren(parent, childEntries(parent).filter(([key]) => key !== path.at(-1))));
}

/** 改名，位置不变。 */
export function renameAt(root, path, to) {
  return updateAt(root, path.slice(0, -1), parent => withChildren(parent, childEntries(parent).map(([key, child]) => [key === path.at(-1) ? to : key, child])));
}

/** 在同级中上移（delta 为 -1）或下移（1）；已在头尾时不动。 */
export function moveAt(root, path, delta) {
  return updateAt(root, path.slice(0, -1), parent => {
    if (parent.kind !== 'branch') return parent;
    const entries = childEntries(parent);
    const from = entries.findIndex(([key]) => key === path.at(-1));
    const to = from + delta;
    if (from < 0 || to < 0 || to >= entries.length) return parent;
    [entries[from], entries[to]] = [entries[to], entries[from]];
    return withChildren(parent, entries);
  });
}

/** 能否上移（delta 为 -1）或下移（1）：已在头尾，或字段名是数字（JSON 对象里数字键总排在最前）时不能。 */
export function canMove(root, path, delta) {
  const name = path.at(-1);
  const position = node => Object.keys(nodeAt(node, path.slice(0, -1)).children ?? {}).indexOf(name);
  return position(root) >= 0 && position(moveAt(root, path, delta)) === position(root) + delta;
}

/** 普通枝改为动态枝：原来的子项变成成员结构。 */
export const toDynamic = (root, path) => updateAt(root, path, node => (node.kind === 'branch' ? { kind: 'dynamic', item: node } : node));

/** 动态枝改为普通枝：成员结构的子项变成枝的子项；成员结构不是枝时，把它收进一个名为“成员”的字段。 */
export const toBranch = (root, path) =>
  updateAt(root, path, node => {
    if (node.kind !== 'dynamic') return node;
    return { kind: 'branch', children: node.item.kind === 'branch' ? node.item.children : { [MEMBER_NAME]: node.item } };
  });

/** 结构 → 条目里的 JSON：叶沿用解析时的写法，新改的叶按规范写法。 */
function structureJson(node) {
  if (node.kind === 'leaf') return node.source ?? formatLeaf(node);
  if (node.kind === 'dynamic') return { [MEMBER]: structureJson(node.item) };
  return Object.fromEntries(Object.entries(node.children).map(([key, child]) => [key, structureJson(child)]));
}

/** 结构 → 条目文字。 */
export const structureText = node => JSON.stringify(structureJson(node), null, 2);
