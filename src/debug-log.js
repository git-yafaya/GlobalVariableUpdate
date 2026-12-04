// 调试记录：本次载入以来 GVU 的警告和错误，供面板“调试”页查看和复制。只存在内存里，脚本重载后清空。

const MAX_ENTRIES = 200;

/** @type {{time: number, level: 'warn' | 'error', message: string, detail: string | null}[]} */
const entries = [];
const listeners = new Set();

const describe = detail => {
  if (detail === undefined || detail === null) return null;
  if (detail instanceof Error) return detail.stack ?? detail.message;
  if (typeof detail === 'string') return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
};

function record(level, message, detail) {
  entries.push({ time: Date.now(), level, message, detail: describe(detail) });
  if (entries.length > MAX_ENTRIES) entries.shift();
  for (const listener of listeners) listener();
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

export function clearDebugLog() {
  entries.length = 0;
  for (const listener of listeners) listener();
}

/** 记录变化时通知；返回注销函数。 */
export function onDebugLog(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
