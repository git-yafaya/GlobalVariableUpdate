// GVU 自己的提示框：配色跟随面板主题，左侧带“GVU”标记，显示在页面底部正中（酒馆原生的提示框在顶部），两者不会混在一起。
// 渲染在主页面 body 下的 Shadow DOM 里，面板没打开时也能显示；调用方式与 toastr 相同：notifier.error(消息, 标题)。
import { hostDocument, hostWindow } from './host.js';
import { PREF_THEME, readPref, reducedMotion, resolveTheme } from './ui/prefs.js';
import { THEME_RULES, hoverOnly } from './ui/style.js';

const HOST_ID = 'gvu-toast-host';
// 在面板（9999）之上
const HOST_Z_INDEX = 10000;
const MAX_VISIBLE = 4;
/** 停留时间（毫秒）：警告和错误要留够读完的时间，鼠标停在上面时不消失 */
const DURATION = { success: 4000, info: 5000, warning: 8000, error: 12000 };
const EXIT_MS = 180;
const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

const TOAST_CSS = hoverOnly(`
${THEME_RULES}
.gvu {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  font-size: 14px; line-height: 1.5; color: var(--fg);
  -webkit-font-smoothing: antialiased;
}
.toasts { position: absolute; bottom: calc(104px + env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; width: min(420px, calc(100vw - 24px)); pointer-events: none; }
.toast { --level: var(--accent); pointer-events: auto; display: flex; align-items: flex-start; gap: 10px; padding: 10px 8px 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); cursor: default; -webkit-tap-highlight-color: transparent; opacity: 0; transform: translateY(6px) scale(0.98); transition: opacity 180ms ease, transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1); }
.toast.is-shown { opacity: 1; transform: none; }
.toast.is-leaving { opacity: 0; transform: translateY(4px); }
.toast.is-success { --level: var(--ok); }
.toast.is-warning { --level: var(--warn); }
.toast.is-error { --level: var(--err); }
.mark { flex: none; margin-top: 1px; padding: 0 6px; border-radius: 5px; background: color-mix(in srgb, var(--level) 14%, transparent); color: var(--level); font-size: 11px; font-weight: 700; line-height: 20px; letter-spacing: 0.02em; }
.text { flex: 1; min-width: 0; max-height: 40vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
.title { margin: 0; font-weight: 600; }
.title + .msg { color: var(--muted); }
.msg { margin: 0; }
.close { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--faint); cursor: pointer; }
.close:hover { background: var(--hover); color: var(--fg); }
.close:focus { outline: none; }
.close:focus-visible { outline: 2px solid var(--faint); outline-offset: 1px; }
::selection { background: var(--tint); color: var(--fg); }
@media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
.toasts.is-still .toast { transition: none; }
`);

/** @type {HTMLElement | null} */
let stack = null;

function ensureStack() {
  if (stack?.isConnected) return stack;
  hostDocument.getElementById(HOST_ID)?.remove();
  const host = hostDocument.createElement('div');
  host.id = HOST_ID;
  // 高度为 0，不挡住页面的点击；提示框自己接收点击。贴底用 top + 100dvh：酒馆或扩展给 <html> 加了 transform 时 bottom 会失准
  host.style.cssText = `position: fixed; top: 100vh; top: 100dvh; left: 0; width: 100vw; height: 0; z-index: ${HOST_Z_INDEX};`;
  const root = host.attachShadow({ mode: 'open' });
  const style = hostDocument.createElement('style');
  style.textContent = TOAST_CSS;
  stack = hostDocument.createElement('div');
  stack.className = 'gvu toasts';
  root.append(style, stack);
  hostDocument.body.append(host);
  return stack;
}

function dismiss(item) {
  if (item.classList.contains('is-leaving')) return;
  hostWindow.clearTimeout(item.gvuTimer);
  item.classList.add('is-leaving');
  if (reducedMotion()) item.remove();
  else hostWindow.setTimeout(() => item.remove(), EXIT_MS);
}

function arm(item) {
  hostWindow.clearTimeout(item.gvuTimer);
  item.gvuTimer = hostWindow.setTimeout(() => dismiss(item), DURATION[item.dataset.level]);
}

function paragraph(className, text) {
  const element = hostDocument.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

/** 显示一条提示；同样的提示还在屏幕上时只重新计时，不叠第二条。 */
function show(level, message, title = 'GVU') {
  const list = ensureStack();
  const theme = resolveTheme(readPref(PREF_THEME, 'auto'));
  list.dataset.theme = theme.id;
  list.classList.toggle('is-still', reducedMotion());
  list.removeAttribute('style');
  for (const [key, value] of Object.entries(theme.style ?? {})) list.style.setProperty(key, value);
  // 标记已写着 GVU，标题里的“GVU”不再重复
  const label = String(title ?? '').replace(/^GVU\s*/, '');
  const text = String(message ?? '');
  const key = `${level}\n${label}\n${text}`;
  const visible = [...list.children].filter(item => !item.classList.contains('is-leaving'));
  const same = visible.find(item => item.gvuKey === key);
  if (same) {
    arm(same);
    return;
  }

  const item = hostDocument.createElement('div');
  item.className = `toast is-${level}`;
  item.dataset.level = level;
  item.gvuKey = key;
  item.setAttribute('role', level === 'error' || level === 'warning' ? 'alert' : 'status');
  const mark = hostDocument.createElement('span');
  mark.className = 'mark';
  mark.textContent = 'GVU';
  const body = hostDocument.createElement('div');
  body.className = 'text';
  if (label) body.append(paragraph('title', label));
  body.append(paragraph('msg', text));
  const close = hostDocument.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.setAttribute('aria-label', '关闭');
  close.innerHTML = CLOSE_ICON;
  item.append(mark, body, close);
  // 点提示框任意位置关闭（与酒馆的提示框一致）；选中文字时只有点 × 才关
  item.addEventListener('click', event => {
    if (close.contains(event.target) || !hostWindow.getSelection()?.toString()) dismiss(item);
  });
  item.addEventListener('pointerenter', () => hostWindow.clearTimeout(item.gvuTimer));
  item.addEventListener('pointerleave', () => arm(item));
  list.append(item);
  if (reducedMotion()) item.classList.add('is-shown');
  else hostWindow.requestAnimationFrame(() => hostWindow.requestAnimationFrame(() => item.classList.add('is-shown')));
  arm(item);
  visible.slice(0, Math.max(0, visible.length + 1 - MAX_VISIBLE)).forEach(dismiss);
}

export const notifier = {
  success: (message, title) => show('success', message, title),
  info: (message, title) => show('info', message, title),
  warning: (message, title) => show('warning', message, title),
  error: (message, title) => show('error', message, title),
};

/** 脚本重载时移除：计时器和监听属于即将销毁的脚本页面。 */
export function destroyToasts() {
  hostDocument.getElementById(HOST_ID)?.remove();
  stack = null;
}
