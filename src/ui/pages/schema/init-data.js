// 初始变量的可视编辑：把条目文字读成数据，再写回文字。纯函数。
import { conformData, sameData, stripCodeFence } from '../../../core.js';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * 条目数据中与结构不符的第一处：结构外的键、类型不符或越界的值，以及须经转换才合法的值（如字符串写的数字）。
 * 缺少的键不算：运行时同样补空值。
 * @param {any} raw 条目中的数据
 * @param {any} data 按结构整理后的数据
 * @returns {string[] | null} 该处的路径
 */
function misfitPath(raw, data, path = []) {
  if (!isObject(raw) || !isObject(data)) return sameData(raw, data) ? null : path;
  for (const key of Object.keys(raw)) {
    const found = Object.hasOwn(data, key) ? misfitPath(raw[key], data[key], [...path, key]) : [...path, key];
    if (found) return found;
  }
  return null;
}

/**
 * 读取初始变量条目，供可视编辑用。只认 JSON 对象：运行时先展开宏再按 YAML 读，可视编辑写回的是读到的值，
 * 含宏的条目写回后宏会丢失或被当成普通文字，所以含宏的不读。
 * 写回时数据按结构整理；条目里有整理后会变的值时不读，免得一次无关的修改悄悄改掉或丢掉它们。缺少的叶取类型空值。
 * @returns {{ok: true, data: object} | {ok: false, error: string}}
 */
export function readInitData(schema, text) {
  if (text.includes('{{')) return { ok: false, error: '初始变量含宏，无法可视编辑' };
  const body = stripCodeFence(text);
  if (body === '') return { ok: true, data: conformData(schema, {}) };
  let raw;
  try {
    raw = JSON.parse(body);
  } catch {
    return { ok: false, error: '初始变量不是 JSON，无法可视编辑' };
  }
  if (!isObject(raw)) return { ok: false, error: '初始变量应为对象，无法可视编辑' };
  const data = conformData(schema, raw);
  const misfit = misfitPath(raw, data);
  if (misfit) return { ok: false, error: `初始变量的“${misfit.join(' › ')}”与结构不符，无法可视编辑` };
  return { ok: true, data };
}

/** 数据 → 条目文字。 */
export const initText = data => JSON.stringify(data, null, 2);
