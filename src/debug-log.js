// 调试记录：GVU 的警告和错误，供面板“调试”页查看和复制；已知的错误附一句原因和处理办法。
// 同时存一份在主页面的会话里，刷新页面或重新载入脚本后仍能看到上次的记录，关闭标签页后清除。
import { hostWindow } from './host.js';

const MAX_ENTRIES = 200;
const STORAGE_KEY = 'gvu_debug_log';
const MAX_STORED_ENTRIES = 50;
const MAX_STORED_DETAIL = 4000;

// 只匹配引擎和接口给出的原始错误；GVU 自己写的中文原因照原样显示
const HINTS = [
  [/^(ctx|context)\.\w+ is not a function/, 'SillyTavern 版本过旧，请更新到 1.18.0 或以上版本'],
  [/dynamically imported module|^Importing a module script failed/i, '酒馆的模块未能载入，请刷新页面后重试'],
  [/^(TypeError: )?(Failed to fetch|NetworkError|Load failed)/i, '网络请求失败，请确认酒馆仍在运行、网络正常后重试'],
  [/^(\/api\/\S+|服务器) ?返回 40[13]$/, '酒馆拒绝了请求，请刷新页面，必要时重新登录'],
  [/^(\/api\/\S+|服务器) ?返回 413$/, '内容超过酒馆服务器允许的大小'],
  [/^(\/api\/\S+|服务器) ?返回 5\d\d$/, '酒馆服务器出错，请查看酒馆后台窗口中的报错'],
  [/^Unexpected token|^Unexpected end of JSON|^"[^]*" is not valid JSON|^JSON Parse error|^JSON\.parse:/, '收到的内容不是有效的 JSON，可能被其他扩展或网络代理改动，请停用其他扩展后重试'],
];

/** 已知错误的原因和处理办法；不认识时为 null。 */
export const hintFor = reason => HINTS.find(([pattern]) => pattern.test(reason ?? ''))?.[1] ?? null;

/** 给玩家看的错误原因：认得的换成说明，不认得的照实显示。 */
export const readableReason = error => hintFor(error.message) ?? error.message;

/** @typedef {{time: number, level: 'warn' | 'error', message: string, reason: string | null, detail: string | null}} Entry */

/** @type {Entry[]} */
const entries = [];
let previous = loadStored();
let storing = false;
const listeners = new Set();

const notify = () => {
  for (const listener of listeners) listener();
};

function loadStored() {
  try {
    const stored = JSON.parse(hostWindow.sessionStorage?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn('[GVU] 读取上次的调试记录失败', error);
    return [];
  }
}

/** 重演楼层会连续记下许多条，合并成一次写入。 */
function storeSoon() {
  if (storing) return;
  storing = true;
  queueMicrotask(() => {
    storing = false;
    const recent = entries.slice(-MAX_STORED_ENTRIES).map(entry => ({ ...entry, detail: entry.detail?.slice(0, MAX_STORED_DETAIL) ?? null }));
    try {
      if (recent.length > 0) hostWindow.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch (error) {
      // 不能经 logWarn 记录，否则会反复触发保存
      console.warn('[GVU] 保存调试记录失败', error);
    }
  });
}

// 主页面抛出的错误不是本 iframe 的 Error 实例，按字段判断
const isError = detail => typeof detail?.message === 'string';

function describe(detail) {
  if (detail === undefined || detail === null) return null;
  if (typeof detail === 'string') return detail;
  if (isError(detail)) {
    // Safari 和 Firefox 的 stack 不含错误信息
    const stack = detail.stack ?? '';
    const text = stack.includes(detail.message) ? stack : `${detail.name ?? 'Error'}: ${detail.message}\n${stack}`.trim();
    return typeof detail.cause === 'string' ? `${detail.cause}\n${text}` : text;
  }
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

function record(level, message, detail) {
  const reason = typeof detail === 'string' ? detail : isError(detail) ? detail.message : null;
  entries.push({ time: Date.now(), level, message, reason, detail: describe(detail) });
  if (entries.length > MAX_ENTRIES) entries.shift();
  storeSoon();
  notify();
}

/** 输出到控制台并记下；detail 为附带的对象或错误，复制报告时一并写出。 */
export function logWarn(message, detail) {
  console.warn(`[GVU] ${message}`, ...(detail === undefined ? [] : [detail]));
  record('warn', message, detail);
}

export function logError(message, detail) {
  console.error(`[GVU] ${message}`, ...(detail === undefined ? [] : [detail]));
  record('error', message, detail);
}

export const debugEntries = () => [...entries];

/** 上次载入时的记录；期间没有新记录时一直保留。 */
export const previousDebugEntries = () => [...previous];

/** 清空本次和上次的记录。 */
export function clearDebugLog() {
  entries.length = 0;
  previous = [];
  try {
    hostWindow.sessionStorage?.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('[GVU] 清除调试记录失败', error);
  }
  notify();
}

/** 记录变化时通知；返回注销函数。 */
export function onDebugLog(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
