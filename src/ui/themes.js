// 面板的六套主题，以及“跟随酒馆”时按酒馆配色推导的一套。只列基础色，派生色在样式里按这些值计算；对比度规则在本文件，由 test/themes.test.js 校验。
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
  // 内容区的配色；外框（侧栏、工具条、页签）的配色和装饰在 noel-style.js
  noel: {
    name: '圣诞冬青',
    scheme: 'light',
    bg: '#faf5ea',
    sunken: '#f1ebdc',
    surface: '#fffdf8',
    hover: '#eee7d6',
    line: '#e3dac6',
    lineStrong: '#c9bda3',
    fg: '#1d2f27',
    muted: '#53625a',
    faint: '#80877b',
    accent: '#a32f38',
    onAccent: '#fffaf0',
    tint: '#f3dcd5',
    ok: '#23704a',
    warn: '#875400',
    err: '#b3261e',
  },
};

/** 跟随酒馆时的退路和状态色来源：浅色背景用 fir，深色背景用 fig。 */
export const AUTO_THEME = { light: 'fir', dark: 'fig' };

// 文字至少 4.5:1（正文 7:1），控件边界与强调色至少 3:1。每条为 [前景, 背景列表, 最低对比度]
export const CONTRAST_RULES = [
  ['fg', ['bg', 'sunken', 'surface', 'hover', 'tint'], 7],
  ['muted', ['bg', 'sunken', 'surface', 'hover'], 4.5],
  ['faint', ['bg', 'surface'], 3],
  ['accent', ['bg', 'sunken', 'surface', 'tint'], 4.5],
  ['onAccent', ['accent'], 4.5],
  ['ok', ['bg', 'surface'], 4.5],
  ['warn', ['bg', 'surface'], 4.5],
  ['err', ['bg', 'surface'], 4.5],
  ['bg', ['err'], 4.5],
];

const hexChannels = hex => hex.match(/[0-9a-f]{2}/gi).slice(0, 3).map(part => parseInt(part, 16) / 255);
const toHex = channels => `#${channels.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** WCAG 相对亮度。 */
export function luminance(hex) {
  const [r, g, b] = hexChannels(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function toOklab(hex) {
  const [r, g, b] = hexChannels(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return toHex(linear.map(v => toGamma(Math.min(1, Math.max(0, v)))));
}

/** 在 oklab 中把 a 向 b 混合 t（0–1），同 CSS 的 color-mix(in oklab, ...)。 */
export function mix(a, b, t) {
  const [pa, pb] = [toOklab(a), toOklab(b)];
  return fromOklab(pa.map((value, i) => value + (pb[i] - value) * t));
}

/** oklab 明度，用于检查各层的明暗次序。 */
export const lightness = hex => toOklab(hex)[0];

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** 不达标的对比度，格式为“前景/背景 实际值 < 要求”。 */
export function contrastFailures(theme) {
  const failures = [];
  for (const [fore, backs, min] of CONTRAST_RULES) {
    for (const back of backs) {
      const ratio = contrast(theme[fore], theme[back]);
      if (ratio < min) failures.push(`${fore}/${back} ${ratio.toFixed(2)} < ${min}`);
    }
  }
  return failures;
}

const MIX_STEP = 0.05;

/** 把 theme[key] 的候选色逐步混向 toward，直到对已算出的各层都达到规则要求；混到底仍不够就原样返回，交给最后的核对。 */
function fit(theme, key, color, toward) {
  const [, backs, min] = CONTRAST_RULES.find(([fore]) => fore === key);
  const known = backs.map(back => theme[back]).filter(Boolean);
  for (let t = 0; t <= 1 + 1e-9; t += MIX_STEP) {
    const candidate = t === 0 ? color : mix(color, toward, t);
    if (known.every(back => contrast(candidate, back) >= min)) return candidate;
  }
  return color;
}

/**
 * 跟随酒馆：由酒馆的底色、文字色、强调色推导整套面板颜色，各层都从种子色混出。
 * 看不清的文字和强调色先向墨色调整，仍不达标时返回 null，由调用方退回自带主题。
 */
export function deriveTheme({ bg, fg, accent }) {
  const dark = luminance(bg) < luminance(fg);
  const theme = { name: '跟随酒馆', scheme: dark ? 'dark' : 'light', bg };
  // 卡片：深色主题向文字色提亮一层，浅色主题向白色提亮；凹陷处两种都往暗处走
  theme.surface = dark ? mix(bg, fg, 0.05) : mix(bg, '#ffffff', 0.6);
  theme.sunken = dark ? mix(bg, '#000000', 0.2) : mix(bg, fg, 0.04);
  theme.hover = mix(theme.surface, fg, 0.07);
  theme.line = mix(bg, fg, 0.13);
  theme.lineStrong = mix(bg, fg, 0.27);
  theme.tint = mix(bg, accent, 0.16);
  // 各层定下后再调整墨色，正文才对悬停、选中这些更接近它的层也看得清
  theme.fg = fit(theme, 'fg', fg, dark ? '#ffffff' : '#000000');
  const ink = theme.fg;
  theme.muted = fit(theme, 'muted', mix(ink, bg, 0.3), ink);
  theme.faint = fit(theme, 'faint', mix(ink, bg, 0.5), ink);
  theme.accent = fit(theme, 'accent', accent, ink);
  theme.onAccent = contrast(bg, theme.accent) >= contrast(ink, theme.accent) ? bg : ink;
  const states = THEMES[dark ? AUTO_THEME.dark : AUTO_THEME.light];
  for (const key of ['ok', 'warn', 'err']) theme[key] = fit(theme, key, states[key], ink);
  return contrastFailures(theme).length === 0 ? theme : null;
}

const toVar = key => `--${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;

/** 主题的 CSS 变量，键为属性名，供样式表和内联样式共用。 */
export function themeVars(theme) {
  const vars = {};
  for (const [key, value] of Object.entries(theme)) if (key !== 'name' && key !== 'scheme') vars[toVar(key)] = value;
  vars['--shadow'] = theme.scheme === 'dark' ? '0 24px 64px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.04)' : '0 24px 64px rgb(20 24 22 / 0.22)';
  vars['color-scheme'] = theme.scheme;
  return vars;
}
