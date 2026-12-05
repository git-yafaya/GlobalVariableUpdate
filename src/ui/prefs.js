// 面板偏好（主题、上次所在页）：存在脚本变量里，跟随酒馆助手的脚本设置走。
import { hostDocument, hostWindow } from '../host.js';
import { AUTO_THEME, THEMES, luminance } from './themes.js';

export const PREF_THEME = 'gvu_theme';
export const PREF_PAGE = 'gvu_page';
export const PREF_DEBUG = 'gvu_debug';
export const PREF_SCHEMA = 'gvu_schema_page';
// 酒馆背景亮度低于此值时，“跟随酒馆”选深色主题
const DARK_LUMINANCE = 0.3;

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

/** 酒馆当前主题是否为深色：量一下它的面板底色。 */
function hostIsDark() {
  const probe = hostDocument.createElement('div');
  probe.style.color = 'var(--SmartThemeBlurTintColor, rgb(23, 23, 23))';
  hostDocument.body.append(probe);
  const color = hostWindow.getComputedStyle(probe).color;
  probe.remove();
  const numbers = (color.match(/[\d.]+/g) ?? []).map(Number);
  // color(srgb r g b) 的分量是 0–1，rgb() 是 0–255
  const channels = color.startsWith('color(') ? numbers.slice(0, 3).map(value => value * 255) : numbers.slice(0, 3);
  if (channels.length < 3) return true;
  const hex = `#${channels.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
  return luminance(hex) < DARK_LUMINANCE;
}

/** 把偏好（auto 或主题 ID）换成实际使用的主题 ID。 */
export function resolveTheme(pref) {
  if (Object.hasOwn(THEMES, pref)) return pref;
  return hostIsDark() ? AUTO_THEME.dark : AUTO_THEME.light;
}
