// GVU 核心逻辑：结构声明解析、默认值、更新块提取、指令校验与应用、数据显示文本。不依赖酒馆环境，可在 node 中测试。
import * as jsonpatchModule from 'fast-json-patch';

const jsonpatch = jsonpatchModule.applyOperation ? jsonpatchModule : jsonpatchModule.default;

export const PROTOCOL_VERSION = 1;
export const REGISTRY_KEY = 'gvu';
const SCHEMA_EXPORT_VERSION = 1;
const RESERVED_IDS = new Set([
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
export const FORBIDDEN_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
// 与 MVU 识别 [InitVar] 相同：标记可写在条目标题的任意位置，不区分大小写，如“[GInitVar_ID] 初始变量”
const ENTRY_COMMENT = /\[(GSchema|GInitVar)_([^\]]+)\]/i;
const ENTRY_KINDS = { gschema: 'structure', ginitvar: 'init' };
// 标签与 MVU 一样不区分大小写；ID 一律按小写处理
const TOKEN_PATTERN = /<(\/?)(?:GlobalUpdateVariable_([a-z][a-z0-9_]{0,31})|analysis)>/gi;
const PATCH_PATTERN = /<GVUJSONPatch>([\s\S]*?)<\/GVUJSONPatch>/gi;
const ANALYSIS_TAG = /<\/?analysis>/i;
// insert 和 delta 是 MVU 在 JSON Patch 之外支持的操作
const SUPPORTED_OPS = new Set(['add', 'replace', 'remove', 'move', 'insert', 'delta']);

/** 从条目注释中取出结构或初始变量条目的种类和 ID；不是 GVU 条目时返回 null。 */
export function matchEntryComment(comment) {
  const matched = String(comment ?? '').match(ENTRY_COMMENT);
  return matched ? { kind: ENTRY_KINDS[matched[1].toLowerCase()], id: matched[2] } : null;
}

const UPDATE_TAG = /\[gvu_update\]/i;
const PLOT_TAG = /\[gvu_plot\]/i;

/** 独立模型解析的条目标记，与 MVU 的 [mvu_update]、[mvu_plot] 对应：只标前者的只发给解析模型，只标后者的只发给正文模型，其余两边都发。 */
export const hasUpdateTag = comment => UPDATE_TAG.test(comment ?? '');
export const isUpdateOnly = comment => hasUpdateTag(comment) && !PLOT_TAG.test(comment);
export const isPlotOnly = comment => PLOT_TAG.test(comment ?? '') && !hasUpdateTag(comment);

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

export function isPlainObject(value) {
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

/** 叶的类型字符串 → 叶节点；写法不认识或约束不合法时抛出。 */
export function parseLeaf(source, path = '') {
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

/**
 * 叶写回类型字符串（parseLeaf 的逆）：约束写成规范形式，如 int 0..100、str ≤8、enum 甲|乙。
 * @param {{type: string, min?: number, max?: number, maxLength?: number, maxItems?: number, options?: string[]}} leaf
 */
export function formatLeaf(leaf) {
  const range = leaf.min === undefined ? '' : ` ${leaf.min}..${leaf.max}`;
  switch (leaf.type) {
    case 'int':
    case 'num':
      return `${leaf.type}${range}`;
    case 'str':
      return leaf.maxLength === undefined ? 'str' : `str ≤${leaf.maxLength}`;
    case 'bool':
      return 'bool';
    case 'str[]':
      return leaf.maxItems === undefined ? 'str[]' : `str[] ≤${leaf.maxItems}`;
    case 'enum':
      return `enum ${leaf.options.join('|')}`;
  }
  throw new Error(`未知的叶类型：${leaf.type}`);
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

/**
 * 与 MVU 实战写法相同的宽容处理：数字字符串转为数值，越界的数值取最近的边界，"true"/"false" 转为布尔值，
 * 数值和布尔值转为枚举选项的文字。无法转换时原样返回，交给 leafProblem 报错。
 */
function coerceLeaf(leaf, value) {
  switch (leaf.type) {
    case 'int':
    case 'num': {
      const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      if (!Number.isFinite(number)) return value;
      return leaf.min === undefined ? number : Math.min(Math.max(number, leaf.min), leaf.max);
    }
    case 'bool':
      return value === 'true' ? true : value === 'false' ? false : value;
    case 'enum':
      return typeof value === 'number' || typeof value === 'boolean' ? String(value) : value;
  }
  return value;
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
    const coerced = coerceLeaf(node, value);
    const problem = leafProblem(node, coerced);
    return problem ? { ok: false, error: `${path || '/'}：${problem}` } : { ok: true, value: structuredClone(coerced) };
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
    if (!Object.hasOwn(node.children, key)) return { ok: false, error: `${path}/${key}：不在结构中` };
  }
  for (const [key, child] of Object.entries(node.children)) {
    if (!Object.hasOwn(value, key)) {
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
 * 结算模型指令时的宽容校验，对标 MVU zod 默认丢弃结构外的键：null 按空值处理，结构外的键丢弃；
 * 写入值内部形状不对的动态成员丢弃，固定的叶或枝取空值，其余部分照常写入。被忽略的部分记入 ignored。
 * 写入值本身形状不对时仍报错，整条撤销。
 */
function lenientValue(node, value, path, ignored) {
  if (value === null) return { ok: true, value: defaultValue(node) };
  if (node.kind === 'leaf') return normalizeValue(node, value, path);
  if (!isPlainObject(value)) return { ok: false, error: `${path || '/'}：应为对象` };
  const inner = (child, member, memberPath) => {
    const normalized = lenientValue(child, member, memberPath, ignored);
    if (!normalized.ok) ignored.push(normalized.error);
    return normalized;
  };
  const result = {};
  if (node.kind === 'dynamic') {
    for (const [key, member] of Object.entries(value)) {
      const problem = checkName(key);
      if (problem) {
        ignored.push(`${path}/${key}：${problem}`);
        continue;
      }
      const child = inner(node.item, member, `${path}/${key}`);
      if (child.ok) result[key] = child.value;
    }
    return { ok: true, value: result };
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node.children, key)) ignored.push(`${path}/${key}：不在结构中`);
  }
  for (const [key, child] of Object.entries(node.children)) {
    const normalized = Object.hasOwn(value, key) ? inner(child, value[key], `${path}/${key}`) : { ok: false };
    result[key] = normalized.ok ? normalized.value : defaultValue(child);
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
  if (node.kind === 'leaf') {
    const coerced = coerceLeaf(node, value);
    return leafProblem(node, coerced) ? fallback() : structuredClone(coerced);
  }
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
 * @param {string | string[] | null} [initText] 同 ID 的 [GInitVar_ID] 条目内容，有多条时按顺序合并（与 MVU 合并多条 [InitVar] 相同）；没有时数据从类型空值开始
 * @param {(text: string) => any} [readInit] 把初始变量文本读成数据；运行时与 MVU 一样先展开宏再按 YAML 解析
 * @returns {{ok: true, decl: {id: string, schema: object, defaultData: object}} | {ok: false, error: string}}
 */
export function parseStructureEntry(text, id, initText = null, readInit = JSON.parse) {
  const idProblem = checkId(id);
  if (idProblem) return { ok: false, error: idProblem };
  const parsed = parseStructureText(text);
  if (!parsed.ok) return parsed;
  const { schema } = parsed;
  let initial;
  try {
    initial = parseInitVar(schema, initText, readInit);
  } catch (error) {
    // 嵌套极深的结构在补齐默认值时可能超出调用栈，按条目错误报告，不连累其他世界书
    return { ok: false, error: `结构有误：${error.message}` };
  }
  if (!initial.ok) return { ok: false, error: `[GInitVar_${id}] 有误：${initial.error}` };
  return { ok: true, decl: { id, schema, defaultData: initial.value } };
}

const readFencedJson = text => JSON.parse(stripCodeFence(String(text)));

/**
 * 只解析结构条目的文字（可包在代码块中），不涉及 ID 和初始变量。结构页的可视编辑用它读取结构。
 * @returns {{ok: true, schema: object} | {ok: false, error: string}}
 */
export function parseStructureText(text) {
  let raw;
  try {
    raw = readFencedJson(text);
  } catch (error) {
    return { ok: false, error: `结构条目不是合法的 JSON：${error.message}` };
  }
  if (!isPlainObject(raw)) return { ok: false, error: '结构条目应为 JSON 对象' };
  // 早期开发版的写法：外层包着 gvu、id、分析，结构放在“结构”中
  if (Object.hasOwn(raw, 'gvu') && Object.hasOwn(raw, '结构')) {
    return { ok: false, error: '结构条目只写结构本身：去掉外层的 gvu、id、分析，把“结构”中的内容直接作为条目内容' };
  }
  try {
    return { ok: true, schema: parseNode(raw, '') };
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
}

// 运行时传入 checkDeclaration，在校验时展开宏并读取 YAML，传送的仍是作者原文。
const checkJsonDeclaration = (id, structureText, initTexts) => parseStructureEntry(structureText, id, initTexts);

/** 把编辑器中的结构与初始变量整理为复制和下载共用的 JSON 对象。 */
export function makeSchemaExport(id, structureText, initTexts, check = checkJsonDeclaration) {
  const checked = check(id, structureText, initTexts);
  if (!checked.ok) return checked;
  const texts = initTexts.length === 1 ? initTexts : initTexts.filter(text => text.trim() !== '');
  if (texts.length > 1) return { ok: false, error: '有多条非空初始变量条目，无法导出为一段原文' };
  return { ok: true, value: { gvu结构: SCHEMA_EXPORT_VERSION, id, 结构: readFencedJson(structureText), 初始变量: texts[0] ?? '' } };
}

/** 读入导出的 JSON 或单独的结构条目正文，校验通过后返回可直接放进当前 ID 编辑器的草稿。 */
export function parseSchemaPaste(text, currentId, currentInitTexts, check = checkJsonDeclaration) {
  let structureText = text;
  let initTexts = currentInitTexts;
  let sourceId = null;
  try {
    const raw = readFencedJson(text);
    // 裸结构可以有名为“gvu结构”的叶或枝，数字才是导出格式的版本标记。
    if (typeof raw?.gvu结构 === 'number') {
      if (raw.gvu结构 !== SCHEMA_EXPORT_VERSION) return { ok: false, error: `不支持的结构导出版本：${raw.gvu结构}` };
      const problem = checkId(raw.id);
      if (problem) return { ok: false, error: `来源 ID 有误：${problem}` };
      if (!isPlainObject(raw.结构)) return { ok: false, error: '导出格式的“结构”应为 JSON 对象' };
      if (typeof raw.初始变量 !== 'string') return { ok: false, error: '导出格式的“初始变量”应为字符串' };
      structureText = JSON.stringify(raw.结构, null, 2);
      initTexts = [raw.初始变量];
      sourceId = raw.id;
    }
  } catch (error) {
    return { ok: false, error: `无法读取粘贴的 JSON：${error.message}` };
  }
  const checked = check(currentId, structureText, initTexts);
  return checked.ok ? { ok: true, structureText, initTexts, sourceId } : checked;
}

/** 原书原 ID 沿用保存，其他目标由该 ID 是否已有条目决定覆盖或新建。 */
export function saveAsAction(current, target, exists) {
  if (target.worldbook === current.worldbook && target.id === current.id) return 'save';
  return exists ? 'overwrite' : 'create';
}

/** 收集结构中每个叶的路径与规范写法（str<=8 与 str ≤8 视为相同）；动态枝的成员写作 *，根叶写作 /。 */
function leafSources(node, path = '', found = new Map()) {
  if (node.kind === 'leaf') found.set(path || '/', formatLeaf(node));
  else if (node.kind === 'dynamic') leafSources(node.item, `${path}/*`, found);
  else for (const [key, child] of Object.entries(node.children)) leafSources(child, `${path}/${escapeSegment(key)}`, found);
  return found;
}

/**
 * 修改结构后，已有数据会受影响的叶路径：被删除的叶，以及类型或约束变了的叶（叶与枝互相改写时，原来的叶也算删除）。
 * @param {object} before 修改前的结构（parseStructureEntry 结果中的 decl.schema）
 * @param {object} after 修改后的结构
 * @returns {string[]}
 */
export function structureChanges(before, after) {
  const next = leafSources(after);
  return [...leafSources(before)].filter(([path, source]) => next.get(path) !== source).map(([path]) => path);
}

/** 深合并两份初始变量：对象逐键合并，其余（含数组）由后者取代。 */
function mergeData(base, extra) {
  if (!isPlainObject(base) || !isPlainObject(extra)) return extra;
  const keys = new Set([...Object.keys(base), ...Object.keys(extra)]);
  return Object.fromEntries(
    [...keys].map(key => {
      if (!Object.hasOwn(extra, key)) return [key, base[key]];
      return [key, Object.hasOwn(base, key) ? mergeData(base[key], extra[key]) : extra[key]];
    }),
  );
}

/** 初始变量条目：与 MVU 的 [InitVar] 相同，是一段纯数据（可包在代码块中），多条按顺序合并，按结构校验，缺少的叶取类型空值。 */
function parseInitVar(schema, texts, readInit) {
  let merged = {};
  for (const text of [texts ?? []].flat()) {
    if (String(text).trim() === '') continue;
    let raw;
    try {
      raw = readInit(stripCodeFence(String(text)));
    } catch (error) {
      return { ok: false, error: `无法解析：${error.message}` };
    }
    if (!isPlainObject(raw)) return { ok: false, error: '应为对象' };
    merged = mergeData(merged, raw);
  }
  return normalizeValue(schema, merged);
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
    return { steps: [{ op, path, value }], arrayLeaf: target.arrayLeaf, ignored: [] };
  }
  const ignored = [];
  const normalized = lenientValue(target.node, value, path, ignored);
  if (!normalized.ok) return { error: normalized.error };
  return { steps: [{ op, path, value: normalized.value }], ignored };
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
    if (valueAt(data, segments) === undefined) return { error: '要删除的数据不存在' };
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
    const parentProblem = missingParent(segments, data);
    if (parentProblem) return { error: parentProblem };
    const indexProblem = arrayIndexProblem(target, segments, data, sameParent(fromSegments, segments) ? 1 : 0);
    if (indexProblem) return { error: indexProblem };
    const write = checkWrite(target, 'add', operation.path, value);
    if (write.error) return write;
    return { ...write, steps: [{ op: 'remove', path: operation.from }, ...write.steps], segments, operation: { op: 'move', from: operation.from, path: operation.path } };
  }
  if (!Object.hasOwn(operation, 'value')) return { error: '缺少 value' };
  // MVU 中 insert 是 add 的别名，delta 是给数值加上 value；换算成标准操作后照常校验
  let { op, value } = operation;
  if (op === 'insert') op = 'add';
  if (op === 'delta') {
    const current = valueAt(data, segments);
    const amount = coerceLeaf({ type: 'num' }, value);
    if (target.node.kind !== 'leaf' || !['int', 'num'].includes(target.node.type)) return { error: 'delta 只能用于数值' };
    if (typeof current !== 'number') return { error: '要累加的数据不存在' };
    if (typeof amount !== 'number') return { error: 'delta 的 value 应为数值' };
    // 与 MVU 相同取 12 位有效数字，免得 0.1 + 0.2 留下尾数
    [op, value] = ['replace', Number((current + amount).toPrecision(12))];
  }
  if (op === 'replace' && valueAt(data, segments) === undefined) return { error: '要替换的数据不存在' };
  if (op === 'add') {
    const parentProblem = missingParent(segments, data);
    if (parentProblem) return { error: parentProblem };
    const indexProblem = arrayIndexProblem(target, segments, data);
    if (indexProblem) return { error: indexProblem };
  }
  const write = checkWrite(target, op, operation.path, value);
  if (write.error) return write;
  return { ...write, segments, operation: write.steps[0] };
}

/** add 的上级须已存在，否则 fast-json-patch 报一大段英文；常见于上级的 add 刚被撤销。 */
function missingParent(segments, data) {
  const parent = segments.slice(0, -1);
  if (valueAt(data, parent) !== undefined) return null;
  return `上级 /${parent.map(escapeSegment).join('/')} 不存在`;
}

/** 数组下标不能越过末尾：fast-json-patch 会把超大的下标截断成负数，插到错误的位置。 */
function arrayIndexProblem(target, segments, data, removed = 0) {
  if (target.parentKind !== 'array' || segments.at(-1) === '-') return null;
  const array = valueAt(data, segments.slice(0, -1));
  return Number(segments.at(-1)) > (array?.length ?? 0) - removed ? '数组下标超出范围' : null;
}

/** move 的 from 与 path 在同一个数组中：先移除再插入，可用的下标少一个。 */
const sameParent = (from, to) => from.length === to.length && from.slice(0, -1).every((segment, index) => segment === to[index]);

/** 按路径取数据，只认自有属性：toString 等继承的名字不算已有数据。 */
function valueAt(data, segments) {
  return segments.reduce(
    (current, segment) => (current !== null && typeof current === 'object' && Object.hasOwn(current, segment) ? current[segment] : undefined),
    data,
  );
}

/**
 * 在数据副本上逐条执行指令，每条都按结构校验；不合法的指令被撤销，其余照常执行。
 * 写入值中被忽略的部分（见 lenientValue）记入 ignored，所在指令照常执行。
 * @returns {{data: object, applied: object[], rejected: {operation: any, reason: string}[], ignored: {operation: any, reason: string}[]}}
 */
export function applyPatch(schema, data, operations) {
  if (!Array.isArray(operations)) {
    return { data, applied: [], rejected: [{ operation: operations, reason: '指令列表应为数组' }], ignored: [] };
  }
  let current = data;
  const applied = [];
  const rejected = [];
  const ignored = [];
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
      // fast-json-patch 的报错会附上整棵数据树，只留第一行
      rejected.push({ operation, reason: String(error.message).split('\n')[0] });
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
    ignored.push(...(checked.ignored ?? []).map(reason => ({ operation, reason })));
  }
  return { data: current, applied, rejected, ignored };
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

/** 去掉包在外层的代码块标记，并去掉首尾空白。 */
export function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}

/**
 * 读取被整段转义的 JSON：有的模型把补丁按 JSON 字符串转义后输出（换行写成 \n、引号写成 \"，外面不带引号），
 * 此时 JSON 和 YAML 都读不对（YAML 会读成一堆带反斜杠的键）。先按字符串内容还原一次，再按 JSON 读取。
 * 不是这种写法时返回 undefined：文本中没有 \"，或还原后不是合法 JSON（如 YAML 里正常转义的引号）。
 */
export function readEscapedJson(text) {
  if (!text.includes('\\"')) return undefined;
  // 真实的换行、制表符在 JSON 字符串中不合法，转成转义写法，还原后仍是空白
  const body = text.trim().replace(/[\u0000-\u001f]/g, char => JSON.stringify(char).slice(1, -1));
  try {
    return JSON.parse(JSON.parse(`"${body}"`));
  } catch {
    return undefined;
  }
}

const NESTED_ERROR = '更新块嵌套或交叉，已忽略';
const OPEN_ANALYSIS_ERROR = '<analysis> 未闭合，已忽略';
const IN_OPEN_ANALYSIS_ERROR = '位于未闭合的 <analysis> 中，已忽略';
const BLOCK_TAG = /<\/?GlobalUpdateVariable_[a-z][a-z0-9_]{0,31}>/i;

const ANALYSIS_TAGS = /<(\/?)analysis>/gi;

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

/** 配对完整的最外层分析段（按层数配对，可嵌套）的位置；未闭合的分析段和落单的结束标签不算在内。 */
function analysisRanges(text) {
  const ranges = [];
  let depth = 0;
  let open = 0;
  for (const match of text.matchAll(ANALYSIS_TAGS)) {
    if (match[1] !== '/') {
      if (depth === 0) open = match.index;
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0) ranges.push([open, match.index + match[0].length]);
    }
  }
  return ranges;
}

/** 去掉配对完整的分析段；留下的分析标签交给调用方报错。 */
function stripAnalysis(text) {
  let kept = '';
  let last = 0;
  for (const [from, to] of analysisRanges(text)) {
    kept += text.slice(last, from);
    last = to;
  }
  return kept + text.slice(last);
}

/** 块及其内部的全部块，按出现顺序。 */
const withNested = blocks => blocks.flatMap(block => [block, ...withNested(block.nested)]);

/** 读取一个已配对的块：解析分析段之外唯一的 <GVUJSONPatch>。 */
function readBlock(source, block, readPatch) {
  const result = {
    id: block.id,
    start: block.start,
    end: block.end,
    operations: null,
    error: block.error,
  };
  if (result.error) return result;
  // 分析段中可能举例提到补丁，只认分析段之外的补丁，且必须唯一
  const body = stripAnalysis(source.slice(block.bodyStart, block.bodyEnd));
  if (ANALYSIS_TAG.test(body)) return { ...result, error: OPEN_ANALYSIS_ERROR };
  // 分析段之外还有别的块标签（如交叉留下的落单结束标签），无法判断补丁属于哪个根
  if (BLOCK_TAG.test(body)) return { ...result, error: NESTED_ERROR };
  const patches = [...body.matchAll(PATCH_PATTERN)];
  if (patches.length === 0) return { ...result, error: '缺少 <GVUJSONPatch>' };
  if (patches.length > 1) return { ...result, error: '有多个 <GVUJSONPatch>，无法判断以哪个为准' };
  try {
    return { ...result, operations: readPatch(stripCodeFence(patches[0][1])) };
  } catch (error) {
    return { ...result, error: `GVUJSONPatch 无法解析：${error.message}` };
  }
}

/**
 * 提取正文中的全部 GVU 更新块。按顺序扫描一遍，结束标签与最近的同 ID 开始标签配对：
 * - 块内还有别的块标签（嵌套或交叉）时，无法判断补丁属于哪个根，涉及的块全部忽略；
 *   交叉进来的开始标签仍留着配对，之后闭合时它和其中的块同样忽略；
 * - 结束标签不跨出未闭合的分析段，分析段中完整的块只是举例，不结算；
 *   之后还有同 ID 的结束标签时，分析段中提到的结束标签只是文字（无法判断归属的示例块一律不执行）；
 * - 到正文末尾仍未闭合的开始标签视为正文中的提及，不影响其他块；其后未闭合的分析标签与它隔着文字时同样只是提及
 *   （如规划段写“输出 <…_ID>，先写 <analysis>”），紧跟在它后面时才视为块写到分析段就断了。
 * @param {(text: string) => any} [readPatch] 解析补丁文本；运行时与 MVU 一样在 JSON 失败后改用 YAML
 * @returns {{id: string, start: number, end: number, operations: any, error: string | null}[]}
 */
export function extractBlocks(text, readPatch = JSON.parse) {
  const source = String(text ?? '');
  /** 未闭合的标签；id 为 null 的是分析段。inner 是其中已配对的块 */
  const stack = [];
  const topLevel = [];
  const adopt = blocks => (stack.length > 0 ? stack.at(-1).inner : topLevel).push(...blocks);
  // 截断未闭合分析段后，这个位置之前开始的块归属不明
  let ambiguousUntil = -1;
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const token = { closing: match[1] === '/', id: match[2]?.toLowerCase() ?? null, start: match.index, end: match.index + match[0].length, inner: [] };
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
      if (owner >= 0 && stack[owner].id === token.id && stack.slice(owner + 1, floor).every(element => element.id === null) && !new RegExp(`</GlobalUpdateVariable_${token.id}>`, 'i').test(source.slice(token.end))) {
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
    const owner = stack.at(-1);
    const mentioned = element.id === null && Boolean(owner?.id) && source.slice(owner.end, element.start).trim() !== '';
    if (element.id === null && !mentioned) {
      for (const member of withNested(element.inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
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
    .map(block => readBlock(source, block, readPatch));
}

/**
 * 在基础数据上按顺序结算某个 ID 的全部更新块。
 * @param {{id: string, schema: object}} decl
 * @param {object} baseData 上一版数据
 * @param {ReturnType<typeof extractBlocks>} blocks 正文中的全部更新块
 */
export function settleBlocks(decl, baseData, blocks) {
  let data = baseData;
  let applied = 0;
  const rejected = [];
  const ignored = [];
  for (const block of blocks) {
    if (block.id !== decl.id) continue;
    if (block.error) {
      rejected.push({ operation: null, reason: block.error });
      continue;
    }
    const result = applyPatch(decl.schema, data, block.operations);
    data = result.data;
    applied += result.applied.length;
    rejected.push(...result.rejected);
    ignored.push(...result.ignored);
  }
  return { data, applied, rejected, ignored };
}

export function escapeSegment(segment) {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/** 空的动态枝在数据中写作 {}，不是叶的值。 */
const EMPTY_DYNAMIC = Symbol('空的动态枝');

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

/** 逐行列出数据，用于显示：“路径: 值”。 */
export function renderData(node, value) {
  return dataEntries(node, value).map(([path, leaf]) => `${path}: ${valueText(leaf)}`);
}

// ── 面板修改：改写本楼更新块的补丁，数据仍按正文结算 ──

/** 两份数据是否相同；对象不计键的顺序，数组按顺序比较。 */
export function sameData(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => sameData(item, b[index]));
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

/** 一个叶的值不合法时返回原因，合法（含可按 MVU 规则转换、取边界）时返回 null。 */
export const leafError = (leaf, value) => leafProblem(leaf, coerceLeaf(leaf, value));

/**
 * 求 base 到 desired 的补丁，按 remove → move → add → replace 排列；str[] 整体替换。
 * 动态枝成员改名时，origins 记着改名前的名字：{ [动态枝在 desired 中的路径]: { [现名]: 原名 | null } }，null 表示新增；
 * 没记的成员原名即现名。原名不在 base 中时按新增处理；落点被另一个保留的成员占着（互换名字等）时改为删除再整体添加。
 * remove 用改名前的路径，move 按先外后内执行，add 和 replace 用改名后的路径。replace 另带 old（base 中的值），供界面列出差异。
 */
export function diffData(schema, base, desired, origins = {}) {
  const out = { remove: [], move: [], add: [], replace: [] };
  diffNode(schema, base, desired, origins, '', '', out);
  return [...out.remove, ...out.move, ...out.add, ...out.replace];
}

function diffNode(node, base, desired, origins, from, to, out) {
  if (node.kind === 'leaf') {
    if (!sameData(base, desired)) out.replace.push({ op: 'replace', path: to, value: desired, old: base });
    return;
  }
  if (node.kind === 'branch') {
    for (const [key, child] of Object.entries(node.children)) {
      diffNode(child, base[key], desired[key], origins, `${from}/${escapeSegment(key)}`, `${to}/${escapeSegment(key)}`, out);
    }
    return;
  }
  const renamed = origins[to] ?? {};
  const originOf = name => (Object.hasOwn(renamed, name) ? renamed[name] : name);
  const names = Object.keys(desired);
  const claimed = new Set(names.map(originOf).filter(origin => origin !== null && Object.hasOwn(base, origin)));
  for (const old of Object.keys(base)) if (!claimed.has(old)) out.remove.push({ op: 'remove', path: `${from}/${escapeSegment(old)}` });
  for (const name of names) {
    const origin = originOf(name);
    const known = origin !== null && Object.hasOwn(base, origin);
    if (!known || (origin !== name && claimed.has(name))) {
      if (known) out.remove.push({ op: 'remove', path: `${from}/${escapeSegment(origin)}` });
      out.add.push({ op: 'add', path: `${to}/${escapeSegment(name)}`, value: desired[name] });
      continue;
    }
    if (origin !== name) out.move.push({ op: 'move', from: `${to}/${escapeSegment(origin)}`, path: `${to}/${escapeSegment(name)}` });
    diffNode(node.item, base[origin], desired[name], origins, `${from}/${escapeSegment(origin)}`, `${to}/${escapeSegment(name)}`, out);
  }
}

const STATUS_PLACEHOLDER_ID = /<GlobalStatusPlaceHolderImpl_([a-z][a-z0-9_]{0,31})\/>/g;

/** 本楼中该 ID 最后一个能结算的块：面板修改数据时改写它的补丁。 */
const lastSettlingBlock = (blocks, id) => blocks.findLast(block => block.id === id && !block.error);

/** 补丁标签及其内容，一行一条指令。 */
function patchText(ops) {
  if (ops.length === 0) return '<GVUJSONPatch>\n[]\n</GVUJSONPatch>';
  // 字符串里的分析标签、补丁结束标签和占位符都是数据，不能参与正文的标签配对。
  const lines = ops.map(op => '  ' + JSON.stringify(op).replaceAll('<', '\\u003c'));
  return `<GVUJSONPatch>\n[\n${lines.join(',\n')}\n]\n</GVUJSONPatch>`;
}

/** 把块中分析段之外的 <GVUJSONPatch> 换成 replacement；能结算的块恰有一个这样的补丁。 */
function replaceBlockPatch(blockText, replacement) {
  const analyses = analysisRanges(blockText);
  const patches = [...blockText.matchAll(PATCH_PATTERN)].filter(match => !analyses.some(([from, to]) => match.index >= from && match.index < to));
  if (patches.length !== 1) throw new Error('无法定位更新块中的 GVUJSONPatch');
  const [patch] = patches;
  return blockText.slice(0, patch.index) + replacement + blockText.slice(patch.index + patch[0].length);
}

/**
 * 把面板中的修改写进正文：改写本楼该 ID 最后一个能结算的块的补丁，分析段和其他文字不动；
 * 本楼没有这样的块时，在正文末尾、状态栏占位符之前追加一块（不带分析段），ops 为空时原样返回。
 * @param {(text: string) => any} [readPatch] 须与 editPatch 所用的相同，两边才会选中同一块
 */
export function withEditedPatch(text, id, ops, readPatch = JSON.parse) {
  const source = String(text ?? '');
  const target = lastSettlingBlock(extractBlocks(source, readPatch), id);
  if (target) return source.slice(0, target.start) + replaceBlockPatch(source.slice(target.start, target.end), patchText(ops)) + source.slice(target.end);
  if (ops.length === 0) return source;
  const placeholders = [...source.matchAll(STATUS_PLACEHOLDER_ID)].map(match => match[1]);
  const body = `${stripStatusPlaceholders(source).trimEnd()}\n\n<GlobalUpdateVariable_${id}>\n${patchText(ops)}\n</GlobalUpdateVariable_${id}>`;
  return withStatusPlaceholders(body, placeholders);
}

/**
 * 把独立模型解析得到的更新块接在正文末尾、状态栏占位符之前。同一 ID 原有的块先去掉：解析的是整楼正文，留着会重复生效。
 * @param {Map<string, string>} parsed ID → 更新块原文
 */
export function withParsedBlocks(text, parsed) {
  const source = String(text ?? '');
  const placeholders = [...source.matchAll(STATUS_PLACEHOLDER_ID)].map(match => match[1]);
  const body = stripStatusPlaceholders(source);
  let kept = '';
  let position = 0;
  for (const block of extractBlocks(body)) {
    // 嵌在已去掉的块里的块不再单独处理
    if (!parsed.has(block.id) || block.start < position) continue;
    kept += body.slice(position, block.start);
    position = block.end;
  }
  kept += body.slice(position);
  return withStatusPlaceholders([kept.trimEnd(), ...parsed.values()].join('\n\n'), placeholders);
}

/**
 * 求面板修改后本楼该 ID 最后一个能结算的块应有的补丁：以“上一版数据 + 本楼在它之前的块”的结算结果为基准，求到 desired 的差异并按结构预演。
 * 这样模型在这一块里的改动和用户的修改合成一份补丁，再次修改时同样改写这一块，不会越写越多。
 * @param {{id: string, schema: object}} decl
 * @param {object} parentData 上一版数据
 * @param {string} text 本楼当前正文
 * @param {object} desired 想要的本楼数据
 * @param {{origins?: object, readPatch?: (text: string) => any}} [options] origins 见 diffData
 * @returns {{ops: object[], data: object, rejected: {operation: any, reason: string}[], adjusted: boolean}}
 * ops 只含预演通过的指令（值已按结构整理），写入后结算不会再被撤销；adjusted 表示结果与 desired 不同（如越界取了边界）
 */
export function editPatch(decl, parentData, text, desired, { origins, readPatch = JSON.parse } = {}) {
  const blocks = extractBlocks(String(text ?? ''), readPatch);
  const target = lastSettlingBlock(blocks, decl.id);
  const base = settleBlocks(decl, parentData, blocks.filter(block => block !== target)).data;
  const result = applyPatch(decl.schema, base, diffData(decl.schema, base, desired, origins));
  return { ops: result.applied, data: result.data, rejected: result.rejected, adjusted: !sameData(result.data, desired) };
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
 * @param {number} until 结束楼层号，不含该楼
 * @param {(message: object, ids: string[]) => void} [onClear] 仅通知实际清理的楼层及 ID
 * @returns {number} 改动的 swipe 数
 */
export function clearRegisteredIds(chat, requested, until = chat.length, onClear) {
  const ids = requested?.filter(id => checkId(id) === null);
  let changed = 0;
  for (const message of chat.slice(0, until)) {
    for (const variables of swipeVariables(message)) {
      const registry = variables[REGISTRY_KEY];
      const targets = (ids ?? registeredIdsOf(variables)).filter(id => typeof registry === 'object' && registry !== null && Object.hasOwn(registry, id));
      if (targets.length === 0) continue;
      onClear?.(message, targets);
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
