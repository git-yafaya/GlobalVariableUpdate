// GVU 核心逻辑：结构声明解析、默认值、更新块提取、指令校验与应用、提示词文本。不依赖酒馆环境，可在 node 中测试。
import * as jsonpatchModule from 'fast-json-patch';

const jsonpatch = jsonpatchModule.applyOperation ? jsonpatchModule : jsonpatchModule.default;

export const PROTOCOL_VERSION = 1;
export const REGISTRY_KEY = 'gvu';
export const RESERVED_IDS = new Set([
  'gvu',
  'stat_data',
  'schema',
  'display_data',
  'delta_data',
  'initialized_lorebooks',
  'snapshot',
  // 普通对象继承的属性名，作 ID 会被误判为已有数据
  'constructor',
  'prototype',
]);

const ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
const FORBIDDEN_NAME_CHARS = /[.[\]]/;
const FORBIDDEN_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
// 条目注释以标记开头，其后可写标题，如“[GInitVar_ID] 初始变量”
const ENTRY_COMMENT = /^\[(GSchema|GInitVar|GFillVar)_([^\]]+)\]/;
const ENTRY_KINDS = { GSchema: 'structure', GInitVar: 'init', GFillVar: 'completion' };
const BLOCK_NAME = 'GlobalUpdateVariable_';
const TOKEN_PATTERN = /<(\/?)(?:GlobalUpdateVariable_([a-z][a-z0-9_]{0,31})|analysis)>/g;
const PATCH_PATTERN = /<GVUJSONPatch>([\s\S]*?)<\/GVUJSONPatch>/g;
const ANALYSIS_PATTERN = /<analysis>[\s\S]*?<\/analysis>/g;
const ANALYSIS_TAG = /<\/?analysis>/;
const SUPPORTED_OPS = new Set(['add', 'replace', 'remove', 'move']);

/** 从条目注释中取出结构、初始变量或补全条目的种类和 ID；不是 GVU 条目时返回 null。 */
export function matchEntryComment(comment) {
  const matched = String(comment ?? '').trim().match(ENTRY_COMMENT);
  return matched ? { kind: ENTRY_KINDS[matched[1]], id: matched[2] } : null;
}

/** 检查 ID 是否合法；合法时返回 null，否则返回原因。 */
export function checkId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    return 'ID 只能使用英文小写字母、数字和下划线，以字母开头，长度不超过 32 个字符';
  }
  if (RESERVED_IDS.has(id)) return `“${id}”是保留名，不能用作 ID`;
  return null;
}

function checkName(name) {
  if (name === '' || FORBIDDEN_NAME_CHARS.test(name) || FORBIDDEN_NAMES.has(name)) {
    return `名称“${name}”不合法：不能为空，不能包含 . [ ]，也不能是 ${[...FORBIDDEN_NAMES].join('、')}`;
  }
  return null;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(text) {
  return text === undefined ? undefined : Number(text);
}

const LEAF_PARSERS = [
  [/^int(?:\s+(-?\d+)\.\.(-?\d+))?$/, m => ({ type: 'int', min: toNumber(m[1]), max: toNumber(m[2]) })],
  [
    /^num(?:\s+(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?))?$/,
    m => ({ type: 'num', min: toNumber(m[1]), max: toNumber(m[2]) }),
  ],
  [/^str(?:\s*(?:≤|<=)\s*(\d+))?$/, m => ({ type: 'str', maxLength: toNumber(m[1]) })],
  [/^bool$/, () => ({ type: 'bool' })],
  [/^str\[\](?:\s*(?:≤|<=)\s*(\d+))?$/, m => ({ type: 'str[]', maxItems: toNumber(m[1]) })],
  [/^enum\s+(.+)$/, m => ({ type: 'enum', options: m[1].split('|').map(option => option.trim()) })],
];

function parseLeaf(source, path) {
  const text = source.trim();
  for (const [pattern, build] of LEAF_PARSERS) {
    const match = text.match(pattern);
    if (!match) continue;
    const leaf = { kind: 'leaf', source: text, ...build(match) };
    if (leaf.min !== undefined && leaf.min > leaf.max) throw new Error(`${path || '/'}：取值范围下限大于上限`);
    if (leaf.type === 'enum' && (leaf.options.some(option => option === '') || new Set(leaf.options).size !== leaf.options.length)) {
      throw new Error(`${path || '/'}：枚举选项不能为空或重复`);
    }
    return leaf;
  }
  throw new Error(`${path || '/'}：无法识别的类型“${text}”`);
}

function parseNode(raw, path) {
  if (typeof raw === 'string') return parseLeaf(raw, path);
  if (!isPlainObject(raw)) throw new Error(`${path || '/'}：枝必须写成对象，叶必须写成类型字符串`);
  const keys = Object.keys(raw);
  if (keys.includes('*')) {
    if (keys.length !== 1) throw new Error(`${path || '/'}：动态枝只能包含一个键“*”`);
    return { kind: 'dynamic', item: parseNode(raw['*'], `${path}/*`) };
  }
  if (keys.length === 0) throw new Error(`${path || '/'}：枝不能为空`);
  const children = {};
  for (const key of keys) {
    const problem = checkName(key);
    if (problem) throw new Error(`${path || '/'}：${problem}`);
    children[key] = parseNode(raw[key], `${path}/${key}`);
  }
  return { kind: 'branch', children };
}

function emptyLeafValue(leaf) {
  switch (leaf.type) {
    case 'int':
    case 'num':
      if (leaf.min !== undefined && (0 < leaf.min || 0 > leaf.max)) return leaf.min;
      return 0;
    case 'str':
      return '';
    case 'bool':
      return false;
    case 'str[]':
      return [];
    case 'enum':
      return leaf.options[0];
  }
  throw new Error(`未知的叶类型：${leaf.type}`);
}

/** 生成某个节点的默认数据：叶取空值，枝逐个子节点生成，动态枝为空对象。 */
export function defaultValue(node) {
  if (node.kind === 'leaf') return emptyLeafValue(node);
  if (node.kind === 'dynamic') return {};
  return Object.fromEntries(Object.entries(node.children).map(([key, child]) => [key, defaultValue(child)]));
}

function leafProblem(leaf, value) {
  const inRange = number => leaf.min === undefined || (number >= leaf.min && number <= leaf.max);
  switch (leaf.type) {
    case 'int':
      if (!Number.isInteger(value)) return '应为整数';
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case 'num':
      if (typeof value !== 'number' || !Number.isFinite(value)) return '应为数值';
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case 'str':
      if (typeof value !== 'string') return '应为字符串';
      return leaf.maxLength === undefined || [...value].length <= leaf.maxLength ? null : `长度不能超过 ${leaf.maxLength}`;
    case 'bool':
      return typeof value === 'boolean' ? null : '应为布尔值';
    case 'str[]':
      if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) return '应为字符串数组';
      return leaf.maxItems === undefined || value.length <= leaf.maxItems ? null : `项数不能超过 ${leaf.maxItems}`;
    case 'enum':
      return leaf.options.includes(value) ? null : `只能取 ${leaf.options.join('、')} 之一`;
  }
  return '未知类型';
}

/**
 * 按结构校验一个值，缺少的叶按默认值补齐。
 * @returns {{ok: true, value: any} | {ok: false, error: string}}
 */
export function normalizeValue(node, value, path = '') {
  if (node.kind === 'leaf') {
    const problem = leafProblem(node, value);
    return problem ? { ok: false, error: `${path || '/'}：${problem}` } : { ok: true, value: structuredClone(value) };
  }
  if (!isPlainObject(value)) return { ok: false, error: `${path || '/'}：应为对象` };
  const result = {};
  if (node.kind === 'dynamic') {
    for (const [key, member] of Object.entries(value)) {
      const problem = checkName(key);
      if (problem) return { ok: false, error: `${path || '/'}：${problem}` };
      const child = normalizeValue(node.item, member, `${path}/${key}`);
      if (!child.ok) return child;
      result[key] = child.value;
    }
    return { ok: true, value: result };
  }
  for (const key of Object.keys(value)) {
    if (!(key in node.children)) return { ok: false, error: `${path}/${key}：不在结构中` };
  }
  for (const [key, child] of Object.entries(node.children)) {
    if (!(key in value)) {
      result[key] = defaultValue(child);
      continue;
    }
    const normalized = normalizeValue(child, value[key], `${path}/${key}`);
    if (!normalized.ok) return normalized;
    result[key] = normalized.value;
  }
  return { ok: true, value: result };
}

/**
 * 把任意数据整理为符合结构的数据：不合法或缺少的部分取作者默认值（defaults），结构外的键丢弃。用于接续历史数据。
 * @param {object} node 结构节点
 * @param {any} value 历史数据
 * @param {any} [defaults] 该节点的作者默认数据（声明的 defaultData 中对应的部分）
 */
export function conformData(node, value, defaults) {
  const fallback = () => (defaults === undefined ? defaultValue(node) : structuredClone(defaults));
  if (node.kind === 'leaf') return leafProblem(node, value) ? fallback() : structuredClone(value);
  if (!isPlainObject(value)) return fallback();
  if (node.kind === 'dynamic') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !checkName(key))
        // 作者在默认数据中预置的成员沿用其默认值，其余成员取类型默认值
        .map(([key, member]) => [key, conformData(node.item, member, isPlainObject(defaults) && Object.hasOwn(defaults, key) ? defaults[key] : undefined)]),
    );
  }
  return Object.fromEntries(
    Object.entries(node.children).map(([key, child]) => {
      const childDefault = defaults?.[key];
      if (Object.hasOwn(value, key)) return [key, conformData(child, value[key], childDefault)];
      return [key, childDefault === undefined ? defaultValue(child) : structuredClone(childDefault)];
    }),
  );
}

/**
 * 解析结构条目：内容就是数据树的结构，ID 取自条目标题。
 * @param {string} text 条目内容
 * @param {string} id 条目标题中的 ID
 * @param {string | null} [initText] 同 ID 的 [GInitVar_ID] 条目内容，没有时数据从类型空值开始
 * @param {(text: string) => any} [readInit] 把初始变量文本读成数据；运行时与 MVU 一样先展开宏再按 YAML 解析
 * @returns {{ok: true, decl: {id: string, schema: object, defaultData: object}} | {ok: false, error: string}}
 */
export function parseStructureEntry(text, id, initText = null, readInit = JSON.parse) {
  const idProblem = checkId(id);
  if (idProblem) return { ok: false, error: idProblem };
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `结构条目不是合法的 JSON：${error.message}` };
  }
  if (!isPlainObject(raw)) return { ok: false, error: '结构条目应为 JSON 对象' };
  // 早期开发版的写法：外层包着 gvu、id、分析，结构放在“结构”中
  if (Object.hasOwn(raw, 'gvu') && Object.hasOwn(raw, '结构')) {
    return { ok: false, error: '结构条目只写结构本身：去掉外层的 gvu、id、分析，把“结构”中的内容直接作为条目内容' };
  }
  let schema;
  try {
    schema = parseNode(raw, '');
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
  const initial = parseInitVar(schema, initText, readInit);
  if (!initial.ok) return { ok: false, error: `[GInitVar_${id}] 有误：${initial.error}` };
  return { ok: true, decl: { id, schema, defaultData: initial.value } };
}

/** 初始变量条目：与 MVU 的 [InitVar] 相同，是一段纯数据（可包在代码块中），按结构校验，缺少的叶取类型空值。 */
function parseInitVar(schema, text, readInit) {
  if (text === null || text === undefined || String(text).trim() === '') return normalizeValue(schema, {});
  let raw;
  try {
    raw = readInit(stripCodeFence(String(text)));
  } catch (error) {
    return { ok: false, error: `无法解析：${error.message}` };
  }
  if (!isPlainObject(raw)) return { ok: false, error: '应为对象' };
  return normalizeValue(schema, raw);
}

function decodePointer(path) {
  return path
    .split('/')
    .slice(1)
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function resolvePath(schema, segments) {
  let node = schema;
  let parentKind = null;
  let arrayLeaf = null;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (node.kind === 'branch') {
      if (!Object.hasOwn(node.children, segment)) return { error: '路径不在结构中' };
      node = node.children[segment];
      parentKind = 'branch';
    } else if (node.kind === 'dynamic') {
      const problem = checkName(segment);
      if (problem) return { error: problem };
      node = node.item;
      parentKind = 'dynamic';
    } else if (node.type === 'str[]' && index === segments.length - 1 && /^(?:-|\d+)$/.test(segment)) {
      arrayLeaf = node;
      node = { kind: 'element' };
      parentKind = 'array';
    } else {
      return { error: '路径不在结构中' };
    }
  }
  return { node, parentKind, arrayLeaf };
}

const isRemovable = target => target.parentKind === 'dynamic' || target.parentKind === 'array';

/** 校验一条写入值的指令（add、replace，或 move 的落点）。 */
function checkWrite(target, op, path, value) {
  if (target.node.kind === 'element') {
    if (typeof value !== 'string') return { error: '数组元素应为字符串' };
    return { steps: [{ op, path, value }], arrayLeaf: target.arrayLeaf };
  }
  const normalized = normalizeValue(target.node, value, path);
  if (!normalized.ok) return { error: normalized.error };
  return { steps: [{ op, path, value: normalized.value }] };
}

/**
 * 校验一条指令，返回要依次执行的步骤。move 拆成“删除原处 + 按目标结构添加”，
 * 挪过去的值按落点的结构重新校验，与 add 的规则一致。
 */
function checkOperation(schema, operation, data) {
  if (!isPlainObject(operation)) return { error: '指令应为对象' };
  if (!SUPPORTED_OPS.has(operation.op)) return { error: `不支持的操作“${operation.op}”` };
  if (typeof operation.path !== 'string' || !operation.path.startsWith('/')) return { error: '路径应以 / 开头' };
  const segments = decodePointer(operation.path);
  const target = resolvePath(schema, segments);
  if (target.error) return { error: target.error };
  if (operation.op === 'remove') {
    if (!isRemovable(target)) return { error: '固定枝和固定叶不能删除' };
    return { steps: [{ op: 'remove', path: operation.path }], segments, operation: { op: 'remove', path: operation.path } };
  }
  if (operation.op === 'move') {
    if (typeof operation.from !== 'string' || !operation.from.startsWith('/')) return { error: 'from 应以 / 开头' };
    const fromSegments = decodePointer(operation.from);
    const source = resolvePath(schema, fromSegments);
    if (source.error) return { error: `from：${source.error}` };
    if (!isRemovable(source)) return { error: '只能移动动态枝的成员和数组元素' };
    const value = valueAt(data, fromSegments);
    if (value === undefined) return { error: 'from 处没有数据' };
    const write = checkWrite(target, 'add', operation.path, value);
    if (write.error) return write;
    return { ...write, steps: [{ op: 'remove', path: operation.from }, ...write.steps], segments, operation: { op: 'move', from: operation.from, path: operation.path } };
  }
  if (!('value' in operation)) return { error: '缺少 value' };
  const write = checkWrite(target, operation.op, operation.path, operation.value);
  if (write.error) return write;
  return { ...write, segments, operation: write.steps[0] };
}

function valueAt(data, segments) {
  return segments.reduce((current, segment) => current?.[segment], data);
}

/**
 * 在数据副本上逐条执行指令，每条都按结构校验；不合法的指令被撤销，其余照常执行。
 * @returns {{data: object, applied: object[], rejected: {operation: any, reason: string}[]}}
 */
export function applyPatch(schema, data, operations) {
  if (!Array.isArray(operations)) {
    return { data, applied: [], rejected: [{ operation: operations, reason: '指令列表应为数组' }] };
  }
  let current = data;
  const applied = [];
  const rejected = [];
  for (const operation of operations) {
    const checked = checkOperation(schema, operation, current);
    if (checked.error) {
      rejected.push({ operation, reason: checked.error });
      continue;
    }
    let next;
    try {
      next = checked.steps.reduce((document, step) => jsonpatch.applyOperation(document, step, true, false).newDocument, current);
    } catch (error) {
      rejected.push({ operation, reason: error.message });
      continue;
    }
    if (checked.arrayLeaf?.maxItems !== undefined) {
      const array = valueAt(next, checked.segments.slice(0, -1));
      if (array.length > checked.arrayLeaf.maxItems) {
        rejected.push({ operation, reason: `项数不能超过 ${checked.arrayLeaf.maxItems}` });
        continue;
      }
    }
    current = next;
    applied.push(checked.operation);
  }
  return { data: current, applied, rejected };
}

// 状态栏占位符：对标 MVU 的 <StatusPlaceHolderImpl/>，每个 ID 一个，作者用正则把自己的那个换成状态栏
const STATUS_PLACEHOLDER = /\n*<GlobalStatusPlaceHolderImpl_[a-z][a-z0-9_]{0,31}\/>/g;

export const statusPlaceholder = id => `<GlobalStatusPlaceHolderImpl_${id}/>`;

/** 去掉基座补在回复中的状态栏占位符（连同补它时加的换行），它们不属于正文。 */
export const stripStatusPlaceholders = text => text.replace(STATUS_PLACEHOLDER, '');

/** 回复末尾按顺序放好各 ID 的占位符；已有的先去掉，续写后会落在中间，借此挪回末尾。 */
export function withStatusPlaceholders(text, ids) {
  const body = stripStatusPlaceholders(text);
  return ids.length === 0 ? body : `${body}\n\n${ids.map(statusPlaceholder).join('\n')}`;
}

/** 53 位字符串散列，用作更新块和正文的指纹。占位符不计入，补上或挪动它不算改了正文。 */
export function fingerprint(raw) {
  const text = stripStatusPlaceholders(raw);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}

const NESTED_ERROR = '更新块嵌套或交叉，已忽略';
const OPEN_ANALYSIS_ERROR = '<analysis> 未闭合，已忽略';
const IN_OPEN_ANALYSIS_ERROR = '位于未闭合的 <analysis> 中，已忽略';
const BLOCK_TAG = /<\/?GlobalUpdateVariable_[a-z][a-z0-9_]{0,31}>/;

const ANALYSIS_TAGS = /<(\/?)analysis>/g;

/** from 之后第一个没有与之后新开的分析段配对的 </analysis> 的位置；没有时为 -1。 */
function analysisCloseAfter(source, from) {
  let depth = 0;
  for (const match of source.slice(from).matchAll(ANALYSIS_TAGS)) {
    if (match[1] !== '/') depth += 1;
    else if (depth > 0) depth -= 1;
    else return from + match.index;
  }
  return -1;
}

/** 块及其内部的全部块，按出现顺序。 */
const withNested = blocks => blocks.flatMap(block => [block, ...withNested(block.nested)]);

/** 读取一个已配对的块：解析分析段之外唯一的 <GVUJSONPatch>。 */
function readBlock(source, block) {
  const result = {
    id: block.id,
    fingerprint: fingerprint(source.slice(block.start, block.end)),
    start: block.start,
    end: block.end,
    operations: null,
    error: block.error,
  };
  if (result.error) return result;
  // 分析段中可能举例提到补丁，只认分析段之外的补丁，且必须唯一
  const body = source.slice(block.bodyStart, block.bodyEnd).replace(ANALYSIS_PATTERN, '');
  if (ANALYSIS_TAG.test(body)) return { ...result, error: OPEN_ANALYSIS_ERROR };
  // 分析段之外还有别的块标签（如交叉留下的落单结束标签），无法判断补丁属于哪个根
  if (BLOCK_TAG.test(body)) return { ...result, error: NESTED_ERROR };
  const patches = [...body.matchAll(PATCH_PATTERN)];
  if (patches.length === 0) return { ...result, error: '缺少 <GVUJSONPatch>' };
  if (patches.length > 1) return { ...result, error: '有多个 <GVUJSONPatch>，无法判断以哪个为准' };
  try {
    return { ...result, operations: JSON.parse(stripCodeFence(patches[0][1])) };
  } catch (error) {
    return { ...result, error: `GVUJSONPatch 不是合法的 JSON：${error.message}` };
  }
}

/**
 * 提取正文中的全部 GVU 更新块。按顺序扫描一遍，结束标签与最近的同 ID 开始标签配对：
 * - 块内还有别的块标签（嵌套或交叉）时，无法判断补丁属于哪个根，涉及的块全部忽略；
 *   交叉进来的开始标签仍留着配对，之后闭合时它和其中的块同样忽略；
 * - 结束标签不跨出未闭合的分析段，分析段中完整的块只是举例，不结算；
 *   之后还有同 ID 的结束标签时，分析段中提到的结束标签只是文字（无法判断归属的示例块一律不执行）；
 * - 到正文末尾仍未闭合的开始标签视为正文中的提及，不影响其他块。
 * @returns {{id: string, fingerprint: string, start: number, end: number, operations: any, error: string | null}[]}
 */
export function extractBlocks(text) {
  const source = String(text ?? '');
  /** 未闭合的标签；id 为 null 的是分析段。inner 是其中已配对的块 */
  const stack = [];
  const topLevel = [];
  const adopt = blocks => (stack.length > 0 ? stack.at(-1).inner : topLevel).push(...blocks);
  // 截断未闭合分析段后，这个位置之前开始的块归属不明
  let ambiguousUntil = -1;
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const token = { closing: match[1] === '/', id: match[2] ?? null, start: match.index, end: match.index + match[0].length, inner: [] };
    if (!token.closing) {
      // 块外顺带提到的分析标签不影响解析
      if (token.id !== null || stack.some(element => element.id !== null)) stack.push(token);
      continue;
    }
    const floor = token.id === null ? 0 : stack.findLastIndex(element => element.id === null) + 1;
    let index = stack.findLastIndex((element, position) => position >= floor && element.id === token.id);
    let cut = false;
    if (index < 0 && token.id !== null) {
      // 分析段中没有对应的开始标签：分析段直接属于同 ID 的块、且之后再没有这个结束标签时，这是该块的结束标签，分析段没写完
      const owner = stack.slice(0, floor).findLastIndex(element => element.id !== null);
      if (owner >= 0 && stack[owner].id === token.id && stack.slice(owner + 1, floor).every(element => element.id === null) && !source.includes(`</${BLOCK_NAME}${token.id}>`, token.end)) {
        index = owner;
        cut = true;
      }
    }
    if (index < 0) continue;
    if (token.id === null) {
      stack.splice(index);
      continue;
    }
    const opened = stack[index];
    // 交叉：开始标签在本块内、结束标签在本块外的块。分析段截断时整段作废；否则它们留在栈中继续配对
    const unclosed = stack.slice(index + 1);
    stack.splice(index, cut ? Infinity : 1);
    const inner = [opened, ...unclosed].flatMap(element => element.inner);
    for (const element of unclosed) {
      element.inner = [];
      element.broken = true;
    }
    const block = {
      id: token.id,
      start: opened.start,
      end: token.end,
      bodyStart: opened.end,
      bodyEnd: token.start,
      error: opened.start < ambiguousUntil ? IN_OPEN_ANALYSIS_ERROR : null,
      nested: inner,
    };
    if (cut) {
      block.error = OPEN_ANALYSIS_ERROR;
      for (const member of withNested(inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      // 之后还有这段分析的 </analysis>：截断处到它之间的内容可能仍是这段分析里的举例，其中的块一律不执行
      ambiguousUntil = Math.max(ambiguousUntil, analysisCloseAfter(source, token.end));
    } else if (opened.broken || unclosed.length > 0 || inner.length > 0) {
      for (const member of withNested([block])) member.error = NESTED_ERROR;
    }
    (index > 0 ? stack[index - 1].inner : topLevel).push(block);
  }
  while (stack.length > 0) {
    const element = stack.pop();
    if (element.id === null) {
      for (const member of withNested(element.inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      const owner = stack.at(-1);
      // 块写到分析段就断了：报出这个块，方便作者发现
      if (owner?.id) {
        const cut = { id: owner.id, start: owner.start, end: source.length, error: OPEN_ANALYSIS_ERROR, nested: [] };
        stack.pop();
        adopt([cut, ...owner.inner]);
      }
    }
    adopt(element.inner);
  }
  return withNested(topLevel)
    .sort((a, b) => a.start - b.start)
    .map(block => readBlock(source, block));
}

/** 块在登记中的记法：出错的块从未生效，加 ! 与同内容的有效块区分，修好后会重新结算。 */
export const blockKey = block => (block.error ? `!${block.fingerprint}` : block.fingerprint);

/**
 * 在基础数据上结算某个 ID 尚未结算过的更新块。
 * @param {{id: string, schema: object}} decl
 * @param {object} baseData 上一版数据
 * @param {ReturnType<typeof extractBlocks>} blocks 正文中的全部更新块
 * @param {string[]} settledPrints 已结算的块（blockKey），同一内容结算几次就记几次
 */
export function settleBlocks(decl, baseData, blocks, settledPrints = []) {
  const prints = [...settledPrints];
  // 按出现次数计：同一内容的块第二次出现是又一次更新，不是重复收到
  const alreadySettled = new Map();
  for (const print of settledPrints) alreadySettled.set(print, (alreadySettled.get(print) ?? 0) + 1);
  let data = baseData;
  let applied = 0;
  const rejected = [];
  for (const block of blocks) {
    if (block.id !== decl.id) continue;
    const key = blockKey(block);
    const remaining = alreadySettled.get(key) ?? 0;
    if (remaining > 0) {
      alreadySettled.set(key, remaining - 1);
      continue;
    }
    prints.push(key);
    if (block.error) {
      rejected.push({ operation: null, reason: block.error });
      continue;
    }
    const result = applyPatch(decl.schema, data, block.operations);
    data = result.data;
    applied += result.applied.length;
    rejected.push(...result.rejected);
  }
  return { data, applied, rejected, prints };
}

function escapeSegment(segment) {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * 注入给模型的文本须原样到达：SillyTavern 会对注入内容展开宏（{{…}}、<user> 等旧式标记，新版宏引擎还会把 \{ 还原为 {），
 * 提示词模板扩展还可能执行 <% %>。花括号、紧跟字母、%、/、!、? 的 < 和紧跟 > 的 % 改用 JSON 的 Unicode 转义；
 * 只用于 JSON 字符串内部或作者写的类型文本，模型照抄进补丁时，JSON 解析后仍是原字符。
 */
export function literal(text) {
  return text
    .replace(/[{}]/g, brace => (brace === '{' ? '\\u007b' : '\\u007d'))
    .replace(/<(?=[A-Za-z%/!?])/g, '\\u003c')
    .replace(/%(?=>)/g, '\\u0025');
}

/** 空的动态枝在数据中写作 {}，不是叶的值。 */
const EMPTY_DYNAMIC = Symbol('空的动态枝');

/** 逐项列出结构：[路径, 叶]，动态枝以 * 表示。 */
function structureEntries(node, prefix = '') {
  if (node.kind === 'leaf') return [[prefix, node]];
  if (node.kind === 'dynamic') return structureEntries(node.item, `${prefix}/*`);
  return Object.entries(node.children).flatMap(([key, child]) => structureEntries(child, `${prefix}/${escapeSegment(key)}`));
}

/** 逐项列出数据：[路径, 叶的值]。 */
function dataEntries(node, value, prefix = '') {
  if (node.kind === 'leaf') return [[prefix, value]];
  if (node.kind === 'dynamic') {
    const entries = Object.entries(value ?? {});
    if (entries.length === 0) return [[prefix, EMPTY_DYNAMIC]];
    return entries.flatMap(([key, member]) => dataEntries(node.item, member, `${prefix}/${escapeSegment(key)}`));
  }
  return Object.entries(node.children).flatMap(([key, child]) => dataEntries(child, value?.[key], `${prefix}/${escapeSegment(key)}`));
}

const valueText = value => (value === EMPTY_DYNAMIC ? '{}' : JSON.stringify(value));

/** 逐行列出结构，用于显示：“路径: 类型”。 */
export function renderStructure(node) {
  return structureEntries(node).map(([path, leaf]) => `${path}: ${leaf.source}`);
}

/** 逐行列出数据，用于显示：“路径: 值”。 */
export function renderData(node, value) {
  return dataEntries(node, value).map(([path, leaf]) => `${path}: ${valueText(leaf)}`);
}

/** 注入用的类型文本：枚举选项逐个写成 JSON 字符串，转义后不同的选项不会显示成同一个。 */
const promptType = leaf => literal(leaf.type === 'enum' ? `enum ${leaf.options.map(option => JSON.stringify(option)).join('|')}` : leaf.source);

/** 注入用的一行：路径写成 JSON 字符串，不同的键不会渲染成同一行。 */
const promptLine = (path, text) => `${literal(JSON.stringify(path))}: ${text}`;

const PROTOCOL_PROMPT = `[GVU 变量更新规则]
以下各 ID 的数据由 GVU 维护。正文写完后，对本轮数据有变化的每个 ID，在回复末尾各输出一个更新块；数据没有变化的 ID 不输出。格式：
<GlobalUpdateVariable_ID>
<GVUJSONPatch>
[{"op":"replace","path":"/枝/叶","value":31}]
</GVUJSONPatch>
</GlobalUpdateVariable_ID>
- 标签中的 ID 替换为实际 ID，开始和结束标签都要写。
- 条例要求分析时，在块内 <GVUJSONPatch> 之前写 <analysis>…</analysis>，其中不要写出任何标签。
- path 从该 ID 的根开始，不包含 ID 本身；只能使用下列结构中的路径，结构中的 * 可替换为实际名称（不能包含 . [ ]，也不能为空或 __proto__、constructor、prototype）。路径须沿用下方 JSON 字符串的转义写法。
- 支持 add、replace、remove、move；向数组末尾追加使用 /路径/-；remove 和 move 的 from 只能是 * 位置的成员或数组元素。move 写作 {"op":"move","from":"/原路径","path":"/新路径"}，可用于给成员改名。
- JSON 字符串中的 < 一律写作 \\u003c。
- GVU 的更新不得写入 <UpdateVariable> 或 <JSONPatch>。`;

/**
 * 生成本轮注入给模型的完整提示词。
 * @param {{decl: object, data: object, completion: string | null}[]} items
 */
export function renderPrompt(items) {
  const sections = items.map(({ decl, data, completion }) => {
    const lines = [
      `[GVU · ${decl.id}]`,
      '结构：',
      ...structureEntries(decl.schema).map(([path, leaf]) => promptLine(path, promptType(leaf))),
      '当前数据：',
      ...dataEntries(decl.schema, data).map(([path, leaf]) => promptLine(path, leaf === EMPTY_DYNAMIC ? '{}' : literal(valueText(leaf)))),
    ];
    if (completion) lines.push(`[GVU · ${decl.id} · 补全]`, completion.trim());
    return lines.join('\n');
  });
  return [PROTOCOL_PROMPT, ...sections].join('\n\n');
}

/** 一条消息全部 swipe 的变量对象。酒馆助手按 swipe 序号存放，旧数据可能是以序号为键的普通对象。 */
function swipeVariables(message) {
  const all = message?.variables;
  if (typeof all !== 'object' || all === null) return [];
  return Object.entries(all)
    .filter(([key, value]) => /^\d+$/.test(key) && typeof value === 'object' && value !== null)
    .map(([, value]) => value);
}

/** 该 swipe 的变量中已登记的 ID；只认登记键的自有属性。 */
export function registeredIdsOf(variables) {
  const registry = variables[REGISTRY_KEY];
  // 只认合法 ID：损坏或外来的登记键（如 stat_data）不能借清除删掉其他数据
  return typeof registry === 'object' && registry !== null ? Object.keys(registry).filter(id => checkId(id) === null) : [];
}

/**
 * 统计聊天中已登记的 ID，覆盖每个楼层的全部 swipe。
 * @returns {Map<string, number>} ID → 含该 ID 的楼层数
 */
export function countRegisteredIds(chat) {
  const counts = new Map();
  for (const message of chat) {
    const ids = new Set(swipeVariables(message).flatMap(registeredIdsOf));
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/**
 * 从楼层 [0, until) 的全部 swipe 中删除指定 ID 的数据键及其登记；未登记的同名键属于其他扩展，不动。
 * @param {string[] | null} requested 要删除的 ID；null 表示各 swipe 中已登记的全部 ID
 * @returns {number} 改动的 swipe 数
 */
export function clearRegisteredIds(chat, requested, until = chat.length) {
  const ids = requested?.filter(id => checkId(id) === null);
  let changed = 0;
  for (const message of chat.slice(0, until)) {
    for (const variables of swipeVariables(message)) {
      const registry = variables[REGISTRY_KEY];
      const targets = (ids ?? registeredIdsOf(variables)).filter(id => typeof registry === 'object' && registry !== null && Object.hasOwn(registry, id));
      if (targets.length === 0) continue;
      for (const id of targets) {
        delete variables[id];
        delete registry[id];
      }
      if (Object.keys(registry).length === 0) delete variables[REGISTRY_KEY];
      changed += 1;
    }
  }
  return changed;
}
