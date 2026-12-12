// 面板偏好（主题、上次所在页）：存在脚本变量里，跟随酒馆助手的脚本设置走。
import { hostDocument, hostWindow } from '../host.js';
import { AUTO_THEME, THEMES, deriveTheme, luminance, themeVars } from './themes.js';

export const PREF_THEME = 'gvu_theme';
export const PREF_PAGE = 'gvu_page';
export const PREF_DEBUG = 'gvu_debug';
export const PREF_SCHEMA = 'gvu_schema_page';
export const PREF_REDUCE_MOTION = 'gvu_reduce_motion';

export function readPref(key, fallback) {
  return getVariables({ type: 'script' })?.[key] ?? fallback;
}

export function writePref(key, value) {
  updateVariablesWith(
    variables => {
      variables[key] = value;
      return variables;
    },
    { type: 'script' },
  );
}

/** 是否减弱动态效果：系统设置或面板设置里打开任一个即是。 */
export const reducedMotion = () => hostWindow.matchMedia('(prefers-reduced-motion: reduce)').matches || readPref(PREF_REDUCE_MOTION, false) === true;

/** 读酒馆主题的一个颜色变量，换成不透明的 #rrggbb（丢掉透明度）；没有设置时为 null。 */
function hostColor(name) {
  const raw = hostWindow.getComputedStyle(hostDocument.documentElement).getPropertyValue(name).trim();
  if (!raw) return null;
  // 交给浏览器解析，hex、颜色名、rgba 都统一成 rgb() 或 color(srgb ...)
  const probe = hostDocument.createElement('div');
  probe.style.color = raw;
  hostDocument.body.append(probe);
  const color = hostWindow.getComputedStyle(probe).color;
  probe.remove();
  const numbers = (color.match(/[\d.]+/g) ?? []).map(Number);
  // color(srgb r g b) 的分量是 0–1，rgb() 是 0–255
  const channels = color.startsWith('color(') ? numbers.slice(0, 3).map(value => value * 255) : numbers.slice(0, 3);
  if (channels.length < 3) return null;
  return `#${channels.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
}

/** “跟随酒馆”用的主题：由酒馆的面板底色、正文色和引用色推导；读不到或推导出的颜色看不清时，按明暗退回自带主题。 */
export function hostTheme() {
  const bg = hostColor('--SmartThemeBlurTintColor');
  const fg = hostColor('--SmartThemeBodyColor');
  const accent = hostColor('--SmartThemeQuoteColor');
  const derived = bg && fg && accent ? deriveTheme({ bg, fg, accent }) : null;
  if (derived) return derived;
  const dark = bg && fg ? luminance(bg) < luminance(fg) : true;
  return THEMES[dark ? AUTO_THEME.dark : AUTO_THEME.light];
}

/** 把偏好（auto 或主题 ID）换成实际使用的主题：id 写在 data-theme 上；跟随酒馆时 style 是要内联的 CSS 变量。 */
export function resolveTheme(pref) {
  if (Object.hasOwn(THEMES, pref)) return { id: pref, style: null };
  return { id: 'auto', style: themeVars(hostTheme()) };
}
