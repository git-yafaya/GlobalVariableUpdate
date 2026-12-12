// GVU 包：包格式校验、打包、重名改名与正则作用阶段。不依赖酒馆，可在 node 中测试。
import { isPlainObject as isObject, matchEntryComment, parseStructureEntry } from './core.js';

const PACKAGE_VERSION = 1;
/** 包文件大小上限，超过时不读取 */
export const MAX_PACKAGE_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES_PER_BOOK = 20_000;
const MAX_JSON_DEPTH = 64;
// SillyTavern 用 sanitize-filename 处理“名称.json”：清理这些字符、Windows 保留名，并截断到 255 字节
const ILLEGAL_FILE_CHARS = /[\/?<>\\:*|"\u0000-\u001f\u0080-\u009f]/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const FILE_NAME_BYTES = 255;
// 为重名时追加的 _2、_3…… 预留字节
const RENAME_SUFFIX_BYTES = 4;
// SillyTavern regex_placement 的有效取值（0 已废弃，4 为旧版）
const VALID_PLACEMENTS = new Set([1, 2, 3, 5, 6]);
const REGEX_BOOLEAN_FIELDS = ['disabled', 'markdownOnly', 'promptOnly', 'runOnEdit'];
const RESERVED_PACKAGE_NAMES = new Set(['__proto__', 'constructor', 'prototype']);

const isNonEmptyString = value => typeof value === 'string' && value.trim() !== '';
// 提示词模板的临时正则在保存核对时会被过滤，打包或导入同前缀的规则会让重试反复追加。
export const isTemporaryRegex = script => typeof script?.scriptName === 'string' && script.scriptName.startsWith('\u200b');

/**
 * 名称比较与 SillyTavern 一致（utils.js compareIgnoreCaseAndAccents），只去掉组合重音符号并忽略大小写；
 * macOS 等文件系统上只差大小写的文件也会互相覆盖。日文浊点等不属于这一范围，不归为同名。
 */
export const nameKey = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const utf8Bytes = text => new TextEncoder().encode(text).length;

/**
 * 世界书名称作为文件名是否会被 SillyTavern 改动；不会时返回 null。
 * 包中的名称要为重名时追加的编号预留长度；改名后的最终名称按实际长度检查。
 */
export function fileNameProblem(name, { reserveSuffix = true } = {}) {
  if (ILLEGAL_FILE_CHARS.test(name)) return '含有不能用作文件名的字符';
  if (/^\.+$/.test(name) || /[. ]$/.test(name)) return '不能以点或空格结尾';
  if (WINDOWS_RESERVED.test(name)) return '是 Windows 保留的文件名';
  if (utf8Bytes(`${name}.json`) + (reserveSuffix ? RENAME_SUFFIX_BYTES : 0) > FILE_NAME_BYTES) return '过长';
  return null;
}

/** JSON 嵌套深度是否超过上限。 */
function tooDeep(value, depth = 0) {
  if (depth > MAX_JSON_DEPTH) return true;
  if (typeof value !== 'object' || value === null) return false;
  return Object.values(value).some(child => tooDeep(child, depth + 1));
}

/**
 * 组装 GVU 包。世界书和正则均为完整的原生对象，不做格式转换。
 * @param {{名称: string, 版本?: string, 作者?: string}} meta
 * @param {{name: string, data: object, regexNames: string[]}[]} worldbooks
 * @param {object[]} regexes
 */
export function buildPackage(meta, worldbooks, regexes) {
  return {
    gvu包: PACKAGE_VERSION,
    名称: meta.名称,
    版本: meta.版本 ?? '',
    作者: meta.作者 ?? '',
    世界书: worldbooks.map(({ name, data, regexNames }) => ({ 名称: name, 正则: regexNames, 内容: data })),
    正则: regexes,
  };
}

function validateRegex(regex, label) {
  if (!isObject(regex)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(regex.scriptName)) errors.push(`${label}缺少名称 scriptName`);
  else if (isTemporaryRegex(regex)) errors.push(`${label}的名称以临时正则专用的零宽空格（U+200B）开头，请改名后再试`);
  if (typeof regex.findRegex !== 'string' || regex.findRegex === '') errors.push(`${label}缺少查找正则 findRegex`);
  if (typeof regex.replaceString !== 'string') errors.push(`${label}的替换内容 replaceString 不是字符串`);
  if (!Array.isArray(regex.placement) || !regex.placement.every(value => VALID_PLACEMENTS.has(value))) {
    errors.push(`${label}的作用范围 placement 含有无效的取值`);
  }
  for (const field of REGEX_BOOLEAN_FIELDS) {
    if (regex[field] !== undefined && typeof regex[field] !== 'boolean') errors.push(`${label}的 ${field} 不是布尔值`);
  }
  if (regex.trimStrings !== undefined && !(Array.isArray(regex.trimStrings) && regex.trimStrings.every(item => typeof item === 'string'))) {
    errors.push(`${label}的 trimStrings 不是字符串数组`);
  }
  if (regex.substituteRegex !== undefined && ![0, 1, 2].includes(regex.substituteRegex)) errors.push(`${label}的 substituteRegex 取值无效`);
  for (const field of ['minDepth', 'maxDepth']) {
    const value = regex[field];
    if (value !== undefined && value !== null && value !== '' && !Number.isInteger(value)) errors.push(`${label}的 ${field} 不是整数`);
  }
  return errors;
}

/** 世界书条目的基本形状；SillyTavern 依赖这些字段的类型。 */
function entryProblem(entry) {
  if (!isObject(entry)) return '不是对象';
  if (entry.content !== undefined && typeof entry.content !== 'string') return '的 content 不是字符串';
  if (entry.comment !== undefined && typeof entry.comment !== 'string') return '的 comment 不是字符串';
  for (const field of ['key', 'keysecondary']) {
    if (entry[field] !== undefined && !(Array.isArray(entry[field]) && entry[field].every(item => typeof item === 'string'))) {
      return `的 ${field} 不是字符串数组`;
    }
  }
  return null;
}

/** 只有旧包缺少 uid 时才用 entries 的数字键补齐。数字与数字字符串按同一个 uid 核对。 */
export function entryUid(entry, key) {
  const raw = entry?.uid === undefined ? key : entry.uid;
  const uid = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  return Number.isSafeInteger(uid) && uid >= 0 ? uid : null;
}

function validateWorldbook(book, label, regexNames, schemaIds) {
  if (!isObject(book)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(book.名称)) errors.push(`${label}缺少名称`);
  else if (fileNameProblem(book.名称)) errors.push(`${label}的名称“${book.名称}”${fileNameProblem(book.名称)}`);
  if (!isObject(book.内容) || !isObject(book.内容.entries)) {
    errors.push(`${label}的内容不是世界书（缺少 entries）`);
  } else {
    const entries = Object.entries(book.内容.entries);
    const uids = new Set();
    if (entries.length > MAX_ENTRIES_PER_BOOK) errors.push(`${label}的条目超过 ${MAX_ENTRIES_PER_BOOK} 条`);
    for (const [index, [key, entry]] of entries.entries()) {
      const problem = entryProblem(entry);
      if (problem) {
        errors.push(`${label}的第 ${index + 1} 个条目${problem}`);
        continue;
      }
      const uid = entryUid(entry, key);
      if (uid === null) errors.push(`${label}的第 ${index + 1} 个条目缺少有效的 uid`);
      else if (uids.has(uid)) errors.push(`${label}的条目 uid ${uid} 重复`);
      else uids.add(uid);
      const matched = matchEntryComment(entry.comment ?? '');
      if (matched?.kind !== 'structure') continue;
      // 初始变量可能含宏，展开后才能解析，挂载后由运行时校验
      const result = parseStructureEntry(entry.content ?? '', matched.id);
      if (!result.ok) errors.push(`${label}的 ${entry.comment} 不合格：${result.error}`);
      // 同一 ID 挂载后只会加载一份，在导入时就拒绝
      if (schemaIds.has(matched.id)) errors.push(`${label}的 ${entry.comment} 与包内其他结构条目的 ID 重复`);
      schemaIds.add(matched.id);
    }
  }
  if (!Array.isArray(book.正则) || !book.正则.every(name => typeof name === 'string')) {
    errors.push(`${label}的配对正则不是名称列表`);
  } else {
    for (const name of book.正则) {
      if (!regexNames.has(name)) errors.push(`${label}配对的正则“${name}”不在包内`);
    }
  }
  return errors;
}

/**
 * 校验 GVU 包，任何一项不合格即整包拒绝。
 * @returns {{ok: true, pkg: object} | {ok: false, errors: string[]}}
 */
export function validatePackage(raw) {
  if (!isObject(raw)) return { ok: false, errors: ['文件内容不是 GVU 包'] };
  if (tooDeep(raw)) return { ok: false, errors: [`包内数据嵌套超过 ${MAX_JSON_DEPTH} 层`] };
  if (!Object.hasOwn(raw, 'gvu包')) return { ok: false, errors: ['这不是 GVU 包（缺少 gvu包 字段）'] };
  if (raw.gvu包 !== PACKAGE_VERSION) return { ok: false, errors: [`包格式版本应为 ${PACKAGE_VERSION}，实际为 ${JSON.stringify(raw.gvu包)}`] };
  const errors = [];
  if (!isNonEmptyString(raw.名称)) errors.push('包缺少名称');
  else if (RESERVED_PACKAGE_NAMES.has(raw.名称)) errors.push(`包名不能是“${raw.名称}”`);
  for (const field of ['版本', '作者']) {
    if (raw[field] !== undefined && typeof raw[field] !== 'string') errors.push(`包的${field}不是字符串`);
  }
  if (!Array.isArray(raw.世界书) || !Array.isArray(raw.正则)) {
    return { ok: false, errors: [...errors, '包缺少世界书或正则列表'] };
  }
  if (raw.世界书.length + raw.正则.length === 0) errors.push('包内没有世界书，也没有正则');

  const regexNames = new Set();
  raw.正则.forEach((regex, index) => {
    const label = `第 ${index + 1} 条正则`;
    errors.push(...validateRegex(regex, label));
    if (!isNonEmptyString(regex?.scriptName)) return;
    if (regexNames.has(regex.scriptName)) errors.push(`正则名称“${regex.scriptName}”重复，配对无法区分`);
    regexNames.add(regex.scriptName);
  });

  const bookNames = new Set();
  const schemaIds = new Set();
  raw.世界书.forEach((book, index) => {
    errors.push(...validateWorldbook(book, `第 ${index + 1} 本世界书`, regexNames, schemaIds));
    if (!isNonEmptyString(book?.名称)) return;
    if (bookNames.has(nameKey(book.名称))) errors.push(`世界书名称“${book.名称}”重复`);
    bookNames.add(nameKey(book.名称));
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, pkg: { ...raw, 世界书: raw.世界书.map(withEntryDefaults), 正则: raw.正则.map(withRegexDefaults) } };
}

/** 酒馆助手读取世界书时直接对每个条目的 key、keysecondary 调用 map，缺少时整本书读取失败，补成空数组。 */
function withEntryDefaults(book) {
  const entries = Object.fromEntries(
    Object.entries(book.内容.entries).map(([key, entry]) => [
      key,
      { ...entry, uid: entry.uid ?? entryUid(entry, key), key: entry.key ?? [], keysecondary: entry.keysecondary ?? [] },
    ]),
  );
  return { ...book, 内容: { ...book.内容, entries } };
}

/** 补齐旧版导出可能缺少的字段，其余字段（含未知的扩展字段）原样保留。 */
function withRegexDefaults(regex) {
  return { trimStrings: [], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: false, minDepth: null, maxDepth: null, ...regex };
}

const MAX_RENAME_NUMBER = 999;

/**
 * 重名时在名称后追加 _2、_3……取第一个未被占用且可用的编号，并把结果记入 taken；到 _999 仍没有时返回 null。
 * @param {Set<string>} taken 已占用的名称，经 nameKey 处理
 * @param {(candidate: string) => boolean} [usable] 额外条件，如世界书名称作文件名不会被改动
 */
export function claimFreeName(name, taken, usable = () => true) {
  for (let number = 1; number <= MAX_RENAME_NUMBER; number += 1) {
    const candidate = number === 1 ? name : `${name}_${number}`;
    if (taken.has(nameKey(candidate)) || !usable(candidate)) continue;
    taken.add(nameKey(candidate));
    return candidate;
  }
  return null;
}

/** 正则作用于哪些阶段：两个“仅影响”选项均未勾选时会直接改写保存的正文。 */
export function regexStage(regex) {
  if (regex.markdownOnly && regex.promptOnly) return '显示和提示词，不改写正文';
  if (regex.markdownOnly) return '仅显示';
  if (regex.promptOnly) return '仅提示词';
  return '直接改写保存的正文';
}
