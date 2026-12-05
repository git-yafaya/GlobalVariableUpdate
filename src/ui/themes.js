// 面板的五套主题。只列基础色，派生色在样式里按这些值计算；对比度由 test/themes.test.js 校验。
export const THEMES = {
  fir: {
    name: '冷杉与海盐',
    scheme: 'light',
    bg: '#f5f7f6',
    sunken: '#ebefed',
    surface: '#ffffff',
    hover: '#e4eae7',
    line: '#d8dfdb',
    lineStrong: '#b9c4be',
    fg: '#17231e',
    muted: '#4c5a54',
    faint: '#76847e',
    accent: '#2d5f4f',
    onAccent: '#ffffff',
    tint: '#dbe8e2',
    ok: '#1d7348',
    warn: '#875400',
    err: '#b3261e',
  },
  fig: {
    name: '暮色无花果',
    scheme: 'dark',
    bg: '#1c1820',
    sunken: '#16131a',
    surface: '#241f29',
    hover: '#2e2834',
    line: '#363039',
    lineStrong: '#4f4656',
    fg: '#efe8f1',
    muted: '#b6aabb',
    faint: '#867b8c',
    accent: '#dba3c6',
    onAccent: '#1c1820',
    tint: '#3b2b38',
    ok: '#86d6a8',
    warn: '#ebc477',
    err: '#ff9191',
  },
  olive: {
    name: '橄榄盐与日光柠檬',
    scheme: 'light',
    bg: '#f8f6ee',
    sunken: '#efece0',
    surface: '#fffefa',
    hover: '#e9e5d5',
    line: '#e0dbca',
    lineStrong: '#c6bfa8',
    fg: '#22241a',
    muted: '#56594a',
    faint: '#83846f',
    accent: '#55631c',
    onAccent: '#ffffff',
    tint: '#e5e9cd',
    ok: '#2b7034',
    warn: '#845300',
    err: '#ab2d1d',
  },
  dawn: {
    name: '暖橙晨曦',
    scheme: 'light',
    bg: '#fff9ef',
    sunken: '#fbf0dc',
    surface: '#ffffff',
    hover: '#f8e9cf',
    line: '#efdfc1',
    lineStrong: '#dcc39a',
    fg: '#2a1d13',
    muted: '#675242',
    faint: '#977f6b',
    accent: '#ad4a16',
    onAccent: '#ffffff',
    tint: '#fbe8ad',
    ok: '#2a7340',
    warn: '#875400',
    err: '#b02117',
  },
  neon: {
    name: '霓虹夜城',
    scheme: 'dark',
    bg: '#0e1120',
    sunken: '#0a0c18',
    surface: '#151a2e',
    hover: '#1d223c',
    line: '#252b48',
    lineStrong: '#363e64',
    fg: '#e9ebf9',
    muted: '#a4aad0',
    faint: '#6f77a3',
    accent: '#3fe6d4',
    onAccent: '#0a0e1c',
    tint: '#12333b',
    ok: '#5fe39e',
    warn: '#ffd36b',
    err: '#ff6f8f',
  },
};

export const THEME_IDS = Object.keys(THEMES);
/** 跟随酒馆时，浅色背景用 fir，深色背景用 fig。 */
export const AUTO_THEME = { light: 'fir', dark: 'fig' };

/** WCAG 相对亮度。 */
export function luminance(hex) {
  const channels = hex.match(/[0-9a-f]{2}/gi).slice(0, 3).map(part => parseInt(part, 16) / 255);
  const [r, g, b] = channels.map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
