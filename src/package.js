// GVU 包：包格式校验、打包、重名改名与正则作用阶段。不依赖酒馆，可在 node 中测试。
import { matchEntryComment, parseStructureEntry } from './core.js';

export const PACKAGE_VERSION = 1;
// SillyTavern 以世界书名称作文件名并清理这些字符，含有它们的名称导入后会与包内名称不一致
const FORBIDDEN_FILE_NAME = /[\\/:*?"<>|\u0000-\u001f]|^\.+$|[. ]$/;

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNonEmptyString = value => typeof value === 'string' && value.trim() !== '';

/** 名称比较不区分大小写：macOS 等文件系统上只差大小写的世界书文件会互相覆盖。 */
export const nameKey = name => name.toLowerCase();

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
  if (typeof regex.findRegex !== 'string' || regex.findRegex === '') errors.push(`${label}缺少查找正则 findRegex`);
  if (typeof regex.replaceString !== 'string') errors.push(`${label}的替换内容 replaceString 不是字符串`);
  if (!Array.isArray(regex.placement) || !regex.placement.every(Number.isInteger)) {
    errors.push(`${label}的作用范围 placement 不是整数数组`);
  }
  return errors;
}

function validateWorldbook(book, label, regexNames) {
  if (!isObject(book)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(book.名称)) errors.push(`${label}缺少名称`);
  else if (FORBIDDEN_FILE_NAME.test(book.名称)) errors.push(`${label}的名称「${book.名称}」含有不能用作文件名的字符`);
  if (!isObject(book.内容) || !isObject(book.内容.entries)) {
    errors.push(`${label}的内容不是世界书（缺少 entries）`);
  } else {
    for (const entry of Object.values(book.内容.entries)) {
      const matched = matchEntryComment(entry?.comment ?? '');
      if (matched?.kind !== 'structure') continue;
      const result = parseStructureEntry(entry.content ?? '', matched.id);
      if (!result.ok) errors.push(`${label}的 ${entry.comment} 不合格：${result.error}`);
    }
  }
  if (!Array.isArray(book.正则) || !book.正则.every(name => typeof name === 'string')) {
    errors.push(`${label}的配对正则不是名称列表`);
  } else {
    for (const name of book.正则) {
      if (!regexNames.has(name)) errors.push(`${label}配对的正则「${name}」不在包内`);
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
  if (raw.gvu包 !== PACKAGE_VERSION) return { ok: false, errors: [`包格式版本应为 ${PACKAGE_VERSION}，实际为 ${JSON.stringify(raw.gvu包)}`] };
  const errors = [];
  if (!isNonEmptyString(raw.名称)) errors.push('包缺少名称');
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
    if (regexNames.has(regex.scriptName)) errors.push(`正则名称「${regex.scriptName}」重复，配对无法区分`);
    regexNames.add(regex.scriptName);
  });

  const bookNames = new Set();
  raw.世界书.forEach((book, index) => {
    errors.push(...validateWorldbook(book, `第 ${index + 1} 本世界书`, regexNames));
    if (!isNonEmptyString(book?.名称)) return;
    if (bookNames.has(nameKey(book.名称))) errors.push(`世界书名称「${book.名称}」重复`);
    bookNames.add(nameKey(book.名称));
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, pkg: raw };
}

/**
 * 重名时在名称后追加 _2、_3……取第一个未被占用的编号，并把结果记入 taken。
 * @param {Set<string>} taken 已占用的名称，经 nameKey 处理
 */
export function claimFreeName(name, taken) {
  let candidate = name;
  for (let number = 2; taken.has(nameKey(candidate)); number += 1) candidate = `${name}_${number}`;
  taken.add(nameKey(candidate));
  return candidate;
}

/** 正则作用于哪些阶段：两个“仅影响”选项均未勾选时会直接改写保存的正文。 */
export function regexStage(regex) {
  if (regex.markdownOnly && regex.promptOnly) return '显示和提示词，不改写正文';
  if (regex.markdownOnly) return '仅显示';
  if (regex.promptOnly) return '仅提示词';
  return '直接改写保存的正文';
}
