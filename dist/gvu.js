// GlobalVarUpdate（GVU）0.8.4：全局世界书变量更新。由 build.mjs 生成，请勿直接修改。
var __defProp = Object.defineProperty;
var __export = (target2, all) => {
  for (var name in all)
    __defProp(target2, name, { get: all[name], enumerable: true });
};

// src/host.js
var hostWindow = window.parent ?? window;
var hostDocument = hostWindow.document;
var tavern = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();
var isTauriTavern = () => Boolean(hostWindow.__TAURITAVERN__);
var usesManagedChat = () => hostWindow.__TAURITAVERN__?.api?.chatSurface?.isManagedOwnershipRequired?.() === true;
function importHostModule(path2) {
  const url = new URL(path2, hostDocument.baseURI).href;
  return new hostWindow.Function("url", "return import(url)")(url);
}
var worldbookRevision = 0;
function markWorldbookChanged() {
  worldbookRevision += 1;
}

// src/debug-log.js
var MAX_ENTRIES = 200;
var STORAGE_KEY = "gvu_debug_log";
var MAX_STORED_ENTRIES = 50;
var MAX_STORED_DETAIL = 4e3;
var HINTS = [
  [/^(ctx|context)\.\w+ is not a function/, "SillyTavern 版本过旧，请更新到 1.18.0 或以上版本"],
  [/dynamically imported module|^Importing a module script failed/i, "酒馆的模块未能载入，请刷新页面后重试"],
  [/^(TypeError: )?(Failed to fetch|NetworkError|Load failed)/i, "网络请求失败，请确认酒馆仍在运行、网络正常后重试"],
  [/^(\/api\/\S+|服务器) ?返回 40[13]$/, "酒馆拒绝了请求，请刷新页面，必要时重新登录"],
  [/^(\/api\/\S+|服务器) ?返回 413$/, "内容超过酒馆服务器允许的大小"],
  [/^(\/api\/\S+|服务器) ?返回 5\d\d$/, "酒馆服务器出错，请查看酒馆后台窗口中的报错"],
  [/^Unexpected token|^Unexpected end of JSON|^"[^]*" is not valid JSON|^JSON Parse error|^JSON\.parse:/, "收到的内容不是有效的 JSON，可能被其他扩展或网络代理改动，请停用其他扩展后重试"]
];
var hintFor = (reason) => HINTS.find(([pattern]) => pattern.test(reason ?? ""))?.[1] ?? null;
var readableReason = (error) => hintFor(error.message) ?? error.message;
var entries = [];
var previous = loadStored();
var storing = false;
var listeners = /* @__PURE__ */ new Set();
var notify = () => {
  for (const listener of listeners) listener();
};
function loadStored() {
  try {
    const stored = JSON.parse(hostWindow.sessionStorage?.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn("[GVU] 读取上次的调试记录失败", error);
    return [];
  }
}
function storeSoon() {
  if (storing) return;
  storing = true;
  queueMicrotask(() => {
    storing = false;
    const recent = entries.slice(-MAX_STORED_ENTRIES).map((entry) => ({ ...entry, detail: entry.detail?.slice(0, MAX_STORED_DETAIL) ?? null }));
    try {
      if (recent.length > 0) hostWindow.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch (error) {
      console.warn("[GVU] 保存调试记录失败", error);
    }
  });
}
var isError = (detail) => typeof detail?.message === "string";
function describe(detail) {
  if (detail === void 0 || detail === null) return null;
  if (typeof detail === "string") return detail;
  if (isError(detail)) {
    const stack2 = detail.stack ?? "";
    const text = stack2.includes(detail.message) ? stack2 : `${detail.name ?? "Error"}: ${detail.message}
${stack2}`.trim();
    return typeof detail.cause === "string" ? `${detail.cause}
${text}` : text;
  }
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}
function record(level, message, detail) {
  const reason = typeof detail === "string" ? detail : isError(detail) ? detail.message : null;
  entries.push({ time: Date.now(), level, message, reason, detail: describe(detail) });
  if (entries.length > MAX_ENTRIES) entries.shift();
  storeSoon();
  notify();
}
function logWarn(message, detail) {
  console.warn(`[GVU] ${message}`, ...detail === void 0 ? [] : [detail]);
  record("warn", message, detail);
}
function logError(message, detail) {
  console.error(`[GVU] ${message}`, ...detail === void 0 ? [] : [detail]);
  record("error", message, detail);
}
var debugEntries = () => [...entries];
var previousDebugEntries = () => [...previous];
function clearDebugLog() {
  entries.length = 0;
  previous = [];
  try {
    hostWindow.sessionStorage?.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn("[GVU] 清除调试记录失败", error);
  }
  notify();
}
function onDebugLog(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// src/ui/themes.js
var THEMES = {
  fir: {
    name: "冷杉与海盐",
    scheme: "light",
    bg: "#f5f7f6",
    sunken: "#ebefed",
    surface: "#ffffff",
    hover: "#e4eae7",
    line: "#d8dfdb",
    lineStrong: "#b9c4be",
    fg: "#17231e",
    muted: "#4c5a54",
    faint: "#76847e",
    accent: "#2d5f4f",
    onAccent: "#ffffff",
    tint: "#dbe8e2",
    ok: "#1d7348",
    warn: "#875400",
    err: "#b3261e"
  },
  fig: {
    name: "暮色无花果",
    scheme: "dark",
    bg: "#1c1820",
    sunken: "#16131a",
    surface: "#241f29",
    hover: "#2e2834",
    line: "#363039",
    lineStrong: "#4f4656",
    fg: "#efe8f1",
    muted: "#b6aabb",
    faint: "#867b8c",
    accent: "#dba3c6",
    onAccent: "#1c1820",
    tint: "#3b2b38",
    ok: "#86d6a8",
    warn: "#ebc477",
    err: "#ff9191"
  },
  olive: {
    name: "橄榄盐与日光柠檬",
    scheme: "light",
    bg: "#f8f6ee",
    sunken: "#efece0",
    surface: "#fffefa",
    hover: "#e9e5d5",
    line: "#e0dbca",
    lineStrong: "#c6bfa8",
    fg: "#22241a",
    muted: "#56594a",
    faint: "#83846f",
    accent: "#55631c",
    onAccent: "#ffffff",
    tint: "#e5e9cd",
    ok: "#2b7034",
    warn: "#845300",
    err: "#ab2d1d"
  },
  dawn: {
    name: "暖橙晨曦",
    scheme: "light",
    bg: "#fff9ef",
    sunken: "#fbf0dc",
    surface: "#ffffff",
    hover: "#f8e9cf",
    line: "#efdfc1",
    lineStrong: "#dcc39a",
    fg: "#2a1d13",
    muted: "#675242",
    faint: "#977f6b",
    accent: "#ad4a16",
    onAccent: "#ffffff",
    tint: "#fbe8ad",
    ok: "#2a7340",
    warn: "#875400",
    err: "#b02117"
  },
  neon: {
    name: "霓虹夜城",
    scheme: "dark",
    bg: "#0e1120",
    sunken: "#0a0c18",
    surface: "#151a2e",
    hover: "#1d223c",
    line: "#252b48",
    lineStrong: "#363e64",
    fg: "#e9ebf9",
    muted: "#a4aad0",
    faint: "#6f77a3",
    accent: "#3fe6d4",
    onAccent: "#0a0e1c",
    tint: "#12333b",
    ok: "#5fe39e",
    warn: "#ffd36b",
    err: "#ff6f8f"
  },
  // 内容区的配色；外框（侧栏、工具条、页签）的配色和装饰在 noel-style.js
  noel: {
    name: "圣诞冬青",
    scheme: "light",
    bg: "#faf5ea",
    sunken: "#f1ebdc",
    surface: "#fffdf8",
    hover: "#eee7d6",
    line: "#e3dac6",
    lineStrong: "#c9bda3",
    fg: "#1d2f27",
    muted: "#53625a",
    faint: "#80877b",
    accent: "#a32f38",
    onAccent: "#fffaf0",
    tint: "#f3dcd5",
    ok: "#23704a",
    warn: "#875400",
    err: "#b3261e"
  }
};
var AUTO_THEME = { light: "fir", dark: "fig" };
var CONTRAST_RULES = [
  ["fg", ["bg", "sunken", "surface", "hover", "tint"], 7],
  ["muted", ["bg", "sunken", "surface", "hover"], 4.5],
  ["faint", ["bg", "surface"], 3],
  ["accent", ["bg", "sunken", "surface", "tint"], 4.5],
  ["onAccent", ["accent"], 4.5],
  ["ok", ["bg", "surface"], 4.5],
  ["warn", ["bg", "surface"], 4.5],
  ["err", ["bg", "surface"], 4.5],
  ["bg", ["err"], 4.5]
];
var hexChannels = (hex) => hex.match(/[0-9a-f]{2}/gi).slice(0, 3).map((part) => parseInt(part, 16) / 255);
var toHex = (channels) => `#${channels.map((v3) => Math.round(Math.min(1, Math.max(0, v3)) * 255).toString(16).padStart(2, "0")).join("")}`;
var toLinear = (v3) => v3 <= 0.04045 ? v3 / 12.92 : ((v3 + 0.055) / 1.055) ** 2.4;
var toGamma = (v3) => v3 <= 31308e-7 ? 12.92 * v3 : 1.055 * v3 ** (1 / 2.4) - 0.055;
function luminance(hex) {
  const [r3, g3, b] = hexChannels(hex).map(toLinear);
  return 0.2126 * r3 + 0.7152 * g3 + 0.0722 * b;
}
function toOklab(hex) {
  const [r3, g3, b] = hexChannels(hex).map(toLinear);
  const l3 = Math.cbrt(0.4122214708 * r3 + 0.5363325363 * g3 + 0.0514459929 * b);
  const m3 = Math.cbrt(0.2119034982 * r3 + 0.6806995451 * g3 + 0.1073969566 * b);
  const s3 = Math.cbrt(0.0883024619 * r3 + 0.2817188376 * g3 + 0.6299787005 * b);
  return [
    0.2104542553 * l3 + 0.793617785 * m3 - 0.0040720468 * s3,
    1.9779984951 * l3 - 2.428592205 * m3 + 0.4505937099 * s3,
    0.0259040371 * l3 + 0.7827717662 * m3 - 0.808675766 * s3
  ];
}
function fromOklab([L2, a4, b]) {
  const l3 = (L2 + 0.3963377774 * a4 + 0.2158037573 * b) ** 3;
  const m3 = (L2 - 0.1055613458 * a4 - 0.0638541728 * b) ** 3;
  const s3 = (L2 - 0.0894841775 * a4 - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3
  ];
  return toHex(linear.map((v3) => toGamma(Math.min(1, Math.max(0, v3)))));
}
function mix(a4, b, t3) {
  const [pa, pb] = [toOklab(a4), toOklab(b)];
  return fromOklab(pa.map((value, i3) => value + (pb[i3] - value) * t3));
}
function contrast(a4, b) {
  const [hi, lo] = [luminance(a4), luminance(b)].sort((x2, y3) => y3 - x2);
  return (hi + 0.05) / (lo + 0.05);
}
function contrastFailures(theme) {
  const failures = [];
  for (const [fore, backs, min] of CONTRAST_RULES) {
    for (const back of backs) {
      const ratio = contrast(theme[fore], theme[back]);
      if (ratio < min) failures.push(`${fore}/${back} ${ratio.toFixed(2)} < ${min}`);
    }
  }
  return failures;
}
var MIX_STEP = 0.05;
function fit(theme, key, color, toward) {
  const [, backs, min] = CONTRAST_RULES.find(([fore]) => fore === key);
  const known = backs.map((back) => theme[back]).filter(Boolean);
  for (let t3 = 0; t3 <= 1 + 1e-9; t3 += MIX_STEP) {
    const candidate = t3 === 0 ? color : mix(color, toward, t3);
    if (known.every((back) => contrast(candidate, back) >= min)) return candidate;
  }
  return color;
}
function deriveTheme({ bg, fg, accent }) {
  const dark = luminance(bg) < luminance(fg);
  const theme = { name: "跟随酒馆", scheme: dark ? "dark" : "light", bg };
  theme.surface = dark ? mix(bg, fg, 0.05) : mix(bg, "#ffffff", 0.6);
  theme.sunken = dark ? mix(bg, "#000000", 0.2) : mix(bg, fg, 0.04);
  theme.hover = mix(theme.surface, fg, 0.07);
  theme.line = mix(bg, fg, 0.13);
  theme.lineStrong = mix(bg, fg, 0.27);
  theme.tint = mix(bg, accent, 0.16);
  theme.fg = fit(theme, "fg", fg, dark ? "#ffffff" : "#000000");
  const ink = theme.fg;
  theme.muted = fit(theme, "muted", mix(ink, bg, 0.3), ink);
  theme.faint = fit(theme, "faint", mix(ink, bg, 0.5), ink);
  theme.accent = fit(theme, "accent", accent, ink);
  theme.onAccent = contrast(bg, theme.accent) >= contrast(ink, theme.accent) ? bg : ink;
  const states = THEMES[dark ? AUTO_THEME.dark : AUTO_THEME.light];
  for (const key of ["ok", "warn", "err"]) theme[key] = fit(theme, key, states[key], ink);
  return contrastFailures(theme).length === 0 ? theme : null;
}
var toVar = (key) => `--${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
function themeVars(theme) {
  const vars = {};
  for (const [key, value] of Object.entries(theme)) if (key !== "name" && key !== "scheme") vars[toVar(key)] = value;
  vars["--shadow"] = theme.scheme === "dark" ? "0 24px 64px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.04)" : "0 24px 64px rgb(20 24 22 / 0.22)";
  vars["color-scheme"] = theme.scheme;
  return vars;
}

// src/ui/prefs.js
var PREF_THEME = "gvu_theme";
var PREF_PAGE = "gvu_page";
var PREF_DEBUG = "gvu_debug";
var PREF_SCHEMA = "gvu_schema_page";
var PREF_REDUCE_MOTION = "gvu_reduce_motion";
function readPref(key, fallback) {
  return getVariables({ type: "script" })?.[key] ?? fallback;
}
function writePref(key, value) {
  updateVariablesWith(
    (variables) => {
      variables[key] = value;
      return variables;
    },
    { type: "script" }
  );
}
var reducedMotion = () => hostWindow.matchMedia("(prefers-reduced-motion: reduce)").matches || readPref(PREF_REDUCE_MOTION, false) === true;
function hostColor(name) {
  const raw = hostWindow.getComputedStyle(hostDocument.documentElement).getPropertyValue(name).trim();
  if (!raw) return null;
  const probe = hostDocument.createElement("div");
  probe.style.color = raw;
  hostDocument.body.append(probe);
  const color = hostWindow.getComputedStyle(probe).color;
  probe.remove();
  const numbers = (color.match(/[\d.]+/g) ?? []).map(Number);
  const channels = color.startsWith("color(") ? numbers.slice(0, 3).map((value) => value * 255) : numbers.slice(0, 3);
  if (channels.length < 3) return null;
  return `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}
function hostTheme() {
  const bg = hostColor("--SmartThemeBlurTintColor");
  const fg = hostColor("--SmartThemeBodyColor");
  const accent = hostColor("--SmartThemeQuoteColor");
  const derived = bg && fg && accent ? deriveTheme({ bg, fg, accent }) : null;
  if (derived) return derived;
  const dark = bg && fg ? luminance(bg) < luminance(fg) : true;
  return THEMES[dark ? AUTO_THEME.dark : AUTO_THEME.light];
}
function resolveTheme(pref) {
  if (Object.hasOwn(THEMES, pref)) return { id: pref, style: null };
  return { id: "auto", style: themeVars(hostTheme()) };
}

// src/ui/noel-style.js
var NOEL_FRAME = {
  scheme: "dark",
  bg: "#1c4a3b",
  sunken: "#1c4a3b",
  surface: "#285243",
  hover: "#335a4a",
  line: "#406354",
  lineStrong: "#627e6e",
  fg: "#fcf6ea",
  muted: "#cdd1c4",
  faint: "#9aaa9c",
  accent: "#efc974",
  onAccent: "#1d2f27",
  tint: "#335a4a",
  ok: "#9be0b0",
  warn: "#f7bd7d",
  err: "#ffb3a8"
};
var RED = "#d2504c";
var GOLD = "#f2c75c";
var GREEN = "#63b981";
var BLUE = "#a5d3e2";
var SNOW = "#fffdf8";
var SNOW_SHADE = "#cddfd8";
var svgUrl = (width, height, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`)}")`;
var path = (d3, fill) => `<path d="${d3}" fill="${fill}"/>`;
var LIGHTS_W = 160;
var LIGHTS_H = 34;
var WIRE = '<path d="M0 0Q40 16 80 0Q120 16 160 0" fill="none" stroke="#0f3227" stroke-width="1.4"/>';
var bulb = ([x2, y3, color]) => `<circle cx="${x2}" cy="${y3 + 9}" r="11" fill="${color}" opacity="0.16"/><circle cx="${x2}" cy="${y3 + 9}" r="7.5" fill="${color}" opacity="0.22"/><rect x="${x2 - 2}" y="${y3}" width="4" height="4" rx="1" fill="#b98f45"/><ellipse cx="${x2}" cy="${y3 + 9}" rx="4" ry="5.6" fill="${color}"/><ellipse cx="${x2 - 1.3}" cy="${y3 + 7}" rx="1" ry="1.9" fill="#fff" opacity="0.65"/>`;
var BULBS = [[16, 5, RED], [40, 8, GOLD], [64, 5, GREEN], [96, 5, BLUE], [120, 8, RED], [144, 5, GOLD]];
var lights = (parity) => svgUrl(LIGHTS_W, LIGHTS_H, WIRE + BULBS.filter((_3, i3) => i3 % 2 === parity).map(bulb).join(""));
var CAP_W = 240;
var CAP_H = 24;
var CAP = "M0 7C24 1 44 3 66 6S112 10 138 4S196 2 240 7V13C232 13 230 19 222 19S212 12 200 12S186 21 176 21S166 12 152 13S138 17 130 17S118 11 104 12S92 20 82 20S72 12 58 12S42 18 34 18S22 13 14 13S6 13 0 13Z";
var cap = svgUrl(CAP_W, CAP_H, `<g transform="translate(0 2.5)">${path(CAP, SNOW_SHADE)}</g>${path(CAP, SNOW)}`);
var tier = (x2, top, half, height, color) => path(`M${x2} ${top}L${x2 + half} ${top + height}Q${x2} ${top + height * 1.18} ${x2 - half} ${top + height}Z`, color);
var tierSnow = (x2, top, half, height, part, color) => {
  const step = half * part / 1.5;
  const drip = `q${-step / 2} ${height * 0.26} ${-step} 0`;
  return path(`M${x2} ${top}L${x2 + half * part} ${top + height * part}${drip}${drip}${drip}Z`, color);
};
function pine(x2, base, height, color, snow) {
  const layers = [[0, 0.24, 0.36], [0.24, 0.31, 0.38], [0.5, 0.38, 0.42]];
  const trunk = `<rect x="${x2 - height * 0.035}" y="${base - height * 0.1}" width="${height * 0.07}" height="${height * 0.12}" fill="#5b4632"/>`;
  return trunk + layers.map(([top, half, tall]) => [base - height + top * height, half * height, tall * height]).reverse().map(([top, half, tall]) => tier(x2, top, half, tall, color) + (snow ? tierSnow(x2, top, half, tall, 0.5, snow) : "")).join("");
}
function star(x2, y3, r3) {
  const points = Array.from({ length: 10 }, (_3, i3) => {
    const angle = Math.PI * i3 / 5 - Math.PI / 2;
    const radius = i3 % 2 ? r3 * 0.46 : r3;
    return `${(x2 + radius * Math.cos(angle)).toFixed(1)},${(y3 + radius * Math.sin(angle)).toFixed(1)}`;
  });
  return `<circle cx="${x2}" cy="${y3}" r="${r3 * 1.9}" fill="${GOLD}" opacity="0.2"/><polygon points="${points.join(" ")}" fill="${GOLD}"/>`;
}
var bauble = (x2, y3, color) => `<circle cx="${x2}" cy="${y3}" r="3.4" fill="${color}"/><circle cx="${x2 - 1}" cy="${y3 - 1.1}" r="1" fill="#fff" opacity="0.7"/>`;
var gift = (x2, y3, w3, h3, box, ribbon) => `<rect x="${x2}" y="${y3}" width="${w3}" height="${h3}" rx="1.5" fill="${box}"/><rect x="${x2 + w3 / 2 - 1.6}" y="${y3}" width="3.2" height="${h3}" fill="${ribbon}"/><path d="M${x2 + w3 / 2} ${y3}q-7 -8 -8 -2t8 2q7 -8 8 -2t-8 2" fill="none" stroke="${ribbon}" stroke-width="1.8"/>`;
var SCENE_W = 212;
var SCENE_H = 210;
var GROUND_H = 62;
var GROUND = path("M0 160Q46 148 104 157T212 152V210H0Z", SNOW_SHADE) + path("M0 163Q46 151 104 160T212 155V210H0Z", SNOW);
var ground = svgUrl(SCENE_W, GROUND_H, `<g transform="translate(0 ${GROUND_H - SCENE_H})">${GROUND}</g>`);
var scene = svgUrl(SCENE_W, SCENE_H, [
  path("M0 138Q48 112 104 130T212 118V210H0Z", "#2d6351"),
  pine(24, 150, 62, "#2f6b54", "#e3eee8"),
  pine(188, 146, 74, "#2f6b54", "#e3eee8"),
  pine(56, 156, 46, "#38775f", "#e3eee8"),
  pine(122, 160, 118, "#2f8060", SNOW),
  star(122, 41, 8),
  bauble(110, 80, RED),
  bauble(133, 84, GOLD),
  bauble(98, 114, GOLD),
  bauble(120, 108, BLUE),
  bauble(144, 116, RED),
  bauble(90, 147, RED),
  bauble(112, 143, GOLD),
  bauble(134, 149, BLUE),
  bauble(154, 146, GOLD),
  GROUND,
  gift(150, 146, 20, 16, RED, GOLD),
  gift(172, 150, 14, 11, GOLD, RED)
].join(""));
var FOREST_W = 360;
var FOREST_H = 110;
var forest = svgUrl(FOREST_W, FOREST_H, [
  ...[[30, 58], [92, 74], [150, 52], [214, 80], [282, 62], [332, 66]].map(([x2, h3]) => pine(x2, 100, h3, "#ece6d5").replace(/#5b4632/g, "#ece6d5")),
  path("M0 96Q90 80 180 94T360 96V110H0Z", "#f1ecdf")
].join(""));
var crystal = (x2, y3, r3, color, opacity) => `<g transform="translate(${x2} ${y3})" stroke="${color}" stroke-width="${r3 * 0.16}" stroke-linecap="round" fill="none" opacity="${opacity}">${[0, 60, 120, 180, 240, 300].map((angle) => `<path transform="rotate(${angle})" d="M0 0V${-r3}M0 ${-r3 * 0.55}L${r3 * 0.3} ${-r3 * 0.85}M0 ${-r3 * 0.55}L${-r3 * 0.3} ${-r3 * 0.85}"/>`).join("")}</g>`;
var dot = (x2, y3, r3, color, opacity) => `<circle cx="${x2}" cy="${y3}" r="${r3}" fill="${color}" opacity="${opacity}"/>`;
var FAR = 360;
var NEAR = 520;
var snowFar = svgUrl(FAR, FAR, [[28, 40, 2], [96, 210, 1.7], [148, 92, 2.4], [200, 300, 1.8], [246, 150, 2.1], [300, 244, 2.5], [334, 30, 1.8], [58, 322, 2.2], [120, 150, 1.5], [270, 60, 1.6]].map(([x2, y3, r3]) => dot(x2, y3, r3, "#fff", 0.75)).join(""));
var snowNear = svgUrl(NEAR, NEAR, [
  ...[[40, 180, 4], [190, 420, 3.4], [270, 70, 4.4], [390, 260, 3.6], [480, 470, 4.2], [130, 300, 3.2]].map(([x2, y3, r3]) => dot(x2, y3, r3, "#fff", 0.92)),
  crystal(110, 60, 10, "#fff", 0.95),
  crystal(330, 360, 12, "#fff", 0.9),
  crystal(460, 130, 9, "#fff", 0.95)
].join(""));
var snowSide = svgUrl(212, FAR, [[22, 50, 2], [70, 190, 2.6], [120, 90, 1.8], [168, 260, 2.4], [196, 30, 2], [48, 310, 1.8], [146, 340, 2.2]].map(([x2, y3, r3]) => dot(x2, y3, r3, "#fff", 0.5)).join(""));
var snowMain = svgUrl(NEAR, NEAR, [[70, 90, 9], [210, 330, 12], [330, 150, 8], [450, 420, 11], [120, 470, 8], [480, 60, 10]].map(([x2, y3, r3]) => crystal(x2, y3, r3, "#cfdcd2", 0.9)).join(""));
var TOP_H = 28;
var BAR_H = 54;
var FRAME_LIGHT = "#34705a";
var PAPER_EDGE = "#e4ebdb";
var PAPER_R = 16;
var BANK_W = 170;
var bank = svgUrl(BANK_W, GROUND_H, path("M0 4C34 -2 70 26 170 62H0Z", SNOW_SHADE) + path("M0 7C34 1 66 30 158 62H0Z", SNOW));
var ROOT = '.gvu[data-theme="noel"]';
var DESK = `${ROOT}:not(.is-phone)`;
var PHONE = `${ROOT}.is-phone`;
var declare = (theme) => Object.entries(themeVars(theme)).filter(([key]) => key !== "--shadow").map(([key, value]) => `${key}: ${value};`).join(" ");
var NOEL_CSS = `
/* 外框：侧栏、工具条、页签用松绿，内容区用奶油白 */
${ROOT} .side, ${ROOT} .bar, ${ROOT} .toolbar, ${ROOT} .phone-tabs { ${declare(NOEL_FRAME)} background: var(--bg); color: var(--fg); }
${ROOT} .panel { background: ${NOEL_FRAME.bg}; border-color: ${NOEL_FRAME.bg}; }
${ROOT} .main { position: relative; overflow: hidden; }
${ROOT} .bar, ${ROOT} .toolbar { position: relative; z-index: 2; border-bottom: 0; }
${ROOT} .nav-item[aria-current] > .gvu-ico { color: var(--accent); }
/* 外框是渐变，选中条和分段控件用半透明的奶油色，在哪一段上都看得清 */
${ROOT} .nav-pill, ${ROOT} .bar .seg, ${ROOT} .bar .badge { background: rgb(252 246 234 / 0.14); }
${ROOT} .side .meta { color: var(--muted); }

/* 顶边：积雪压着一串彩灯，工具条整体下移让出位置；不接收点击 */
${ROOT} .noel { position: absolute; z-index: 3; top: env(safe-area-inset-top); left: 0; right: 0; pointer-events: none; }
.noel-cap, .noel-lights { position: absolute; left: 0; right: 0; background-repeat: repeat-x; }
.noel-cap { top: -10px; height: ${CAP_H}px; background-image: ${cap}; }
.noel-lights { top: 5px; height: ${LIGHTS_H}px; background-image: ${lights(0)}; animation: noel-glow 2.4s ease-in-out infinite alternate; }
.noel-lights.is-alt { background-image: ${lights(1)}; animation-delay: -2.4s; }
@keyframes noel-glow { from { opacity: 1; } to { opacity: 0.5; } }

/* 电脑端：积雪高出面板顶边，所以面板不裁切，由左右两栏各自收住圆角 */
${DESK} .panel { overflow: visible; padding-top: ${TOP_H}px; }
/* 平铺取整：两端都落在一片的边界上，不出现断口和半只灯 */
${DESK} .noel-cap, ${DESK} .noel-lights { background-repeat: round no-repeat; }
${DESK} .noel-cap { left: 4px; right: 4px; border-radius: 10px; }
${DESK} .side { position: relative; isolation: isolate; overflow: hidden; border-right: 0; border-radius: 0 0 0 13px; }
${DESK} .main { border-radius: 0 0 13px 0; }
${DESK} .side::before { content: ""; position: absolute; z-index: -1; top: -${FAR}px; left: 0; right: 0; bottom: 0; background-image: ${snowSide}; animation: noel-far 24s linear infinite; }
${DESK} .side::after { content: ""; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; height: ${SCENE_H}px; background: ${scene} bottom / ${SCENE_W}px auto no-repeat; }
/* “设置”落在雪地上，用回内容区的配色 */
${DESK} .nav-item.is-bottom { ${declare(THEMES.noel)} color: var(--fg); }
${DESK} .nav-item.is-bottom[aria-current] { background: var(--hover); }
@media (max-height: 640px) { ${DESK} .side::after { background-image: ${ground}; } }
@media (max-height: 767px) { ${DESK} .side:has(.nav-sub:nth-of-type(4))::after { background-image: ${ground}; } }

/* 内容区是一张纸，垫在侧栏和工具条底下；纸上有淡色松林和缓缓落下的雪花 */
${ROOT} .noel-paper { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
${ROOT} .noel-paper > i { position: absolute; inset: 0; overflow: hidden; background: linear-gradient(to bottom, ${PAPER_EDGE} 56px, ${THEMES.noel.bg} 172px); }
${ROOT} .noel-paper > i::before { content: ""; position: absolute; inset: -${NEAR}px 0 0; background-image: ${snowMain}; animation: noel-near 46s linear infinite; }
${ROOT} .noel-paper > i::after { content: ""; position: absolute; inset: 0; background: ${forest} bottom left repeat-x; }
${DESK} .noel-paper { border-radius: 13px; }
${DESK} .noel-paper > i { left: ${SCENE_W}px; top: ${TOP_H + BAR_H}px; border-radius: ${PAPER_R}px 0 0 0; background: linear-gradient(to right, ${PAPER_EDGE}, transparent 120px), linear-gradient(to bottom, ${PAPER_EDGE}, transparent 100px), ${THEMES.noel.bg}; box-shadow: 0 0 110px 0 ${FRAME_LIGHT}, 0 0 50px 0 ${FRAME_LIGHT}; }
${DESK} .noel-paper > i::after { background: ${bank} bottom left no-repeat, ${forest} bottom left repeat-x; }
${DESK} .side, ${DESK} .bar { background: none; }

/* 面板之外：夜色里的大雪 */
${DESK} .overlay { isolation: isolate; overflow: hidden; background: rgb(12 34 30 / 0.62); }
${DESK} .overlay::before, ${DESK} .overlay::after { content: ""; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; pointer-events: none; }
${DESK} .overlay::before { top: -${FAR}px; background-image: ${snowFar}; animation: noel-far 22s linear infinite; }
${DESK} .overlay::after { top: -${NEAR}px; background-image: ${snowNear}; animation: noel-near 18s linear infinite; }
@keyframes noel-far { to { transform: translateY(${FAR}px); } }
@keyframes noel-near { to { transform: translateY(${NEAR}px); } }

/* 手机端：顶边留出灯的高度，页签上沿也积一层雪 */
${PHONE} .panel { padding-top: calc(env(safe-area-inset-top) + ${TOP_H}px); }
${PHONE} .noel-cap { top: -9px; }
${PHONE} .toolbar { background: linear-gradient(to bottom, var(--bg) 20%, ${FRAME_LIGHT}); }
/* 内容区顶边的两个圆角，盖在内容之上 */
${PHONE} .toolbar::after { content: ""; position: absolute; top: 100%; left: 0; right: 0; height: ${PAPER_R}px; background: radial-gradient(circle at 100% 100%, transparent ${PAPER_R - 0.5}px, ${FRAME_LIGHT} ${PAPER_R}px) left / ${PAPER_R}px 100% no-repeat, radial-gradient(circle at 0 100%, transparent ${PAPER_R - 0.5}px, ${FRAME_LIGHT} ${PAPER_R}px) right / ${PAPER_R}px 100% no-repeat; pointer-events: none; }
${PHONE} .body { padding-top: 16px; }
/* 纸从工具条起，到页签的积雪之后为止 */
${PHONE} .noel-paper > i { top: calc(env(safe-area-inset-top) + ${TOP_H}px); bottom: calc(60px + max(4px, env(safe-area-inset-bottom))); }
${PHONE} .phone-tabs { position: relative; z-index: 2; border-top: 0; padding-top: 12px; }
${PHONE} .phone-tabs::before { content: ""; position: absolute; top: -9px; left: 0; right: 0; height: ${CAP_H}px; background: ${cap} repeat-x -90px 0; pointer-events: none; }
`;

// src/ui/pages/data-style.js
var DATA_PAGE_CSS = `
/* 数据页：视图切换（手机端的工具条样式在 style.js） */
.seg.data-modes.is-sm button { height: 26px; padding: 0 12px; font-size: 1em; }
.data-content { margin-top: 4px; }
.banner + .data-content, .banner + .empty { margin-top: 12px; }

/* 数据树：层级靠缩进和左侧细线 */
.dv { --dv-key: 34%; }
.dv-row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 36px; padding: 3px 8px 3px 14px; border-radius: var(--r); }
.dv-row, .dv-tag { --chip: var(--hover); }
/* 行的底色变深时，行内标签和分段控件的底色再深一级 */
.dv-row:hover { background: var(--hover); --chip: color-mix(in oklab, var(--line), var(--line-strong) 35%); }
.dv-row .seg { background: var(--chip); }
.dv-key { flex: 0 0 var(--dv-key); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.dv-val { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px 8px; text-align: right; overflow-wrap: anywhere; }
.dv-val .num { font-variant-numeric: tabular-nums; }
.dv.is-edit .dv-val { justify-content: flex-start; text-align: left; }
.dv-row.is-changed::before, .dv-group.is-changed > .dv-head::before { content: ""; position: absolute; left: 3px; top: 7px; bottom: 7px; width: 3px; border-radius: 2px; background: var(--accent); }
.dv-row.is-changed > .dv-key { color: var(--fg); }
.dv-row .dv-error { flex-basis: 100%; margin: 0 0 2px calc(var(--dv-key) + 12px); }
.dv-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dv-revert, .dv-row > .dd > .icon-btn { width: 26px; height: 26px; }

.dv-group { margin-top: 4px; }
.dv-head { position: relative; display: flex; align-items: center; gap: 6px; min-height: 36px; padding-left: 4px; }
.dv-toggle { flex: 1; display: inline-flex; align-items: center; gap: 6px; min-width: 0; height: 30px; padding: 0 8px 0 4px; border: 0; border-radius: var(--r); background: none; color: var(--fg); font-weight: 600; }
.dv-toggle:hover { background: var(--hover); }
.dv-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-chev { color: var(--faint); transition: transform var(--t-mid) var(--ease); }
.dv-toggle[aria-expanded="false"] .dv-chev { transform: rotate(-90deg); }
.dv-count { color: var(--faint); font-weight: 400; font-size: var(--fs-sub); }
.dv-head-acts { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.dv-kids { position: relative; margin-left: 14px; padding-left: 10px; }
.dv-kids::before { content: ""; position: absolute; left: 0; top: 0; bottom: 6px; border-left: 1px solid var(--line); }

/* 只读的标签与编辑中的标签 */
.dv-tags { display: flex; flex-wrap: wrap; align-items: center; justify-content: inherit; gap: 4px; }
.dv-tag { display: inline-flex; align-items: center; gap: 2px; max-width: 100%; min-height: 24px; padding: 1px 8px; border-radius: 6px; background: var(--chip); font-size: 0.92em; text-align: left; overflow-wrap: anywhere; }
.dv-tag button { flex: none; display: grid; place-items: center; width: 18px; height: 18px; margin-right: -4px; border: 0; border-radius: 4px; background: none; color: var(--faint); }
.dv-tag button:hover:not(:disabled) { background: var(--line-strong); color: var(--fg); }
.dv-tag-add { width: 76px; height: 24px; padding: 0 8px; border: 1px dashed var(--line-strong); border-radius: 6px; background: none; color: var(--fg); font-size: 0.92em; }
.dv-tag-add::placeholder { color: var(--faint); }
.dv-tag-add:focus, .dv-tag-add:focus-visible { border-style: solid; border-color: var(--muted); outline: none; }

/* 编辑控件 */
.dv-numfield { display: inline-flex; align-items: center; gap: 4px; }
.dv-numfield .input { width: 88px; text-align: right; }
.dv-step { display: grid; place-items: center; width: 26px; height: 26px; flex: none; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--muted); transition: background var(--t-fast), color var(--t-fast); }
.dv-step:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.dv-step:disabled { opacity: 0.4; }
.dv-limit { color: var(--faint); font-size: var(--fs-sub); white-space: nowrap; }
.dv-limit.is-over { color: var(--err); }
.dv-text { display: inline-flex; align-items: center; gap: 8px; flex: 1; max-width: 380px; }
.dv-text.is-long { flex-direction: column; align-items: flex-end; max-width: none; }
.dv-name { display: inline-flex; flex-direction: column; gap: 2px; width: 200px; max-width: 100%; }
.dv-head .dv-name { margin: 3px 0; }

/* 修改差异栏 */
.data-pending { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.data-pending-row { display: flex; align-items: center; gap: 8px; }
.data-pending-row .foot-info.is-err { color: var(--err); }
.data-diff { max-height: 150px; overflow: auto; font-family: var(--mono); font-size: var(--fs-sub); scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.data-diff-row { display: flex; gap: 10px; padding: 2px 0; overflow-wrap: anywhere; }
.data-diff-row .op { flex: none; width: 14px; text-align: center; }
.data-diff-row .op.is-add { color: var(--ok); }
.data-diff-row .op.is-del { color: var(--err); }
.data-diff-row .op.is-mod { color: var(--warn); }
.data-diff-row .path { flex: none; max-width: 50%; color: var(--muted); }
.data-diff-row .from { color: var(--faint); text-decoration: line-through; }
.data-diff-row .to { color: var(--fg); }

/* 源码视图 */
.data-source { display: flex; flex-direction: column; gap: 10px; }
.data-source .textarea { min-height: 360px; font-family: var(--mono); font-size: 0.9em; line-height: 1.55; white-space: pre; tab-size: 2; }

/* 手机端：相邻的叶行是一张卡片，枝名是卡片上方的小标题 */
.is-phone .dv-rows { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.is-phone .dv-rows .dv-row { min-height: 52px; gap: 4px 8px; padding: 6px var(--row-x); border-radius: 0; }
.is-phone .dv-rows .dv-row + .dv-row::after { content: ""; position: absolute; top: 0; left: var(--row-x); right: 0; border-top: 1px solid var(--line); }
.is-phone .dv-row:hover { background: none; }
.is-phone .dv-key { flex: 1 1 auto; max-width: 50%; }
.is-phone .dv.is-edit .dv-val { justify-content: flex-end; text-align: right; }
.is-phone .dv-row .dv-error { margin-left: 0; }

/* 编辑：标题（和下方的范围、字数提示）在左，数字和开关在右；文字、文字列表、选项，以及带 ⋯ 的数字成员标题在上，控件占满整行 */
.is-phone .dv.is-edit .dv-key { flex: 1 1 0; min-width: 64px; max-width: none; display: flex; flex-direction: column; }
.is-phone .dv.is-edit .dv-val { flex: none; }
.is-phone .dv-key .dv-limit { line-height: 1.3; }
.is-phone .dv.is-edit .dv-row.is-wide { row-gap: 8px; }
.is-phone .dv.is-edit .dv-row.is-wide .dv-val { order: 3; flex: 1 0 100%; justify-content: flex-start; text-align: left; }
.is-phone .dv.is-edit .dv-row.is-wide .dv-error { order: 4; }
.is-phone .dv-row.is-wide .dv-text, .is-phone .dv-row.is-wide .dv-tags { flex: 1; max-width: none; min-width: 0; }
.is-phone .dv-row.is-wide .dv-numfield, .is-phone .dv-row.is-wide .dv-numfield .input { flex: 1; }
.is-phone .dv-row.is-wide .dv-val .dd { display: flex; width: 100%; }
.is-phone .dv-row.is-wide .dv-val .dd-btn { flex: 1; }
.is-phone .dv-row.is-wide .dv-val .seg { display: flex; width: 100%; }
.is-phone .dv-row.is-wide .dv-val .seg button { flex: 1; }
.is-phone .dv-numfield .input { width: 76px; }
.is-phone .dv-step, .is-phone .dv-revert, .is-phone .dv-row > .dd > .icon-btn { width: var(--tap); height: var(--tap); }

/* 标签：看起来 36px 高，删除叉和“添加”的点击区域是 44px */
.is-phone .dv-tags { gap: 8px; }
.is-phone .dv-tag { min-height: 36px; padding: 6px 12px; border-radius: 10px; }
.is-phone .dv-tag button { width: 40px; height: var(--tap); margin: -12px -8px -12px 0; border-radius: 10px; }
.is-phone .dv-tag-add { flex: 1 1 120px; min-width: 120px; height: var(--tap); border-radius: 10px; }

/* 分组标题：一级最大最粗，二级次之，更深的变小变淡；二级以下缩进并有细线 */
.is-phone .dv-group { margin-top: 8px; }
.is-phone .dv > .dv-group { margin-top: 12px; }
.is-phone .dv > .dv-group:first-child { margin-top: 0; }
.is-phone .dv-head { padding-left: 0; }
.is-phone .dv-toggle { height: var(--tap); padding-left: 0; }
.is-phone .dv > .dv-group > .dv-head .dv-toggle { font-size: 1.07em; font-weight: 650; }
.is-phone .dv-kids .dv-group .dv-head .dv-toggle { font-size: 1em; font-weight: 600; }
.is-phone .dv-kids .dv-kids .dv-group .dv-head .dv-toggle { color: var(--muted); font-size: var(--fs-sub); font-weight: 560; }
.is-phone .dv-kids { margin-left: 0; padding-left: 0; }
.is-phone .dv-kids::before { display: none; }
.is-phone .dv-kids .dv-kids { margin-left: 6px; padding-left: 10px; }
.is-phone .dv-kids .dv-kids::before { display: block; }
.is-phone :is(.dv, .dv-kids) > .dv-rows + .dv-rows, .is-phone :is(.dv, .dv-kids) > .dv-group + .dv-rows { margin-top: 10px; }
/* 源码：随内容长高，由页面滚动，不在框里另有滚动条 */
.is-phone .data-source .textarea { min-height: 50dvh; resize: none; field-sizing: content; }
/* 楼号：浮在开头分组标题的右侧，与它垂直居中；开头是数据行或源码时，内容另起一行 */
.is-phone .data-floor { float: right; margin: 12px 0 0 12px; }
.is-phone .data-floor + .data-source, .is-phone .data-floor + .dv:has(> .dv-rows:first-child) { clear: both; padding-top: 8px; }

/* 粗指针：触控目标至少 40px */
@media (pointer: coarse) {
  .dv-step, .dv-revert, .dv-row > .dd > .icon-btn { width: 40px; height: 40px; }
  .dv-toggle { height: 40px; }
  .dv-tag { min-height: 34px; }
  .dv-tag button { width: 30px; height: 30px; }
  .dv-tag-add { height: 34px; }
}
`;

// src/ui/pages/debug-style.js
var DEBUG_PAGE_CSS = `
.dbg-lines { flex-basis: 100%; margin: 0; padding: 0; list-style: none; color: var(--muted); font-size: 0.9em; overflow-wrap: anywhere; }
.dbg-lines li + li { margin-top: 2px; }
.dbg-msg { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dbg-time { font-size: var(--fs-sub); }
.dbg-detail { flex-basis: 100%; max-height: 140px; overflow: auto; margin: 0; padding: 8px 10px; border-radius: var(--r); background: var(--sunken); color: var(--muted); font-size: var(--fs-sub); white-space: pre-wrap; overflow-wrap: anywhere; }
.dbg-more { flex-basis: 100%; }
.dbg-more summary { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: var(--fs-sub); cursor: pointer; list-style: none; }
.dbg-more summary::-webkit-details-marker { display: none; }
.dbg-more summary:hover { color: var(--fg); }
.dbg-more summary .gvu-ico { transform: rotate(-90deg); }
.dbg-more[open] summary .gvu-ico { transform: none; }
.dbg-more[open] .dbg-detail { margin-top: 6px; }
.is-phone .dbg-more summary { min-height: var(--tap); }
.dbg-acts { display: flex; justify-content: flex-end; margin-top: 8px; }
.dbg-acts + .section { margin-top: var(--gap-section); }
.section > .banner { margin-top: 8px; }
`;

// src/ui/pages/package-style.js
var PACKAGE_PAGE_CSS = `
/* 外层只接收拖放，不参与布局 */
.pk-root { display: contents; }
.pk-root.is-drop .body { outline: 2px dashed var(--accent); outline-offset: -8px; border-radius: var(--r-card); }
.pk-step.is-enter { animation: gvu-fade var(--t-mid) ease both; }
.pk-banners { margin-bottom: 18px; }
.pk-list { margin: 4px 0 0; padding-left: 1.2em; }
.pk-list li + li { margin-top: 2px; }

/* 已安装：每个包一张卡片 */
.pk-card { padding: 12px 10px 12px 16px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.pk-card + .pk-card { margin-top: 12px; }
.pk-card-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pk-card-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; flex: 1; min-width: 0; }
.pk-card-name { font-weight: 600; overflow-wrap: anywhere; }
.pk-card-meta, .pk-card-time, .pk-card-foot { color: var(--muted); font-size: var(--fs-sub); }
.pk-card-time { white-space: nowrap; }
.pk-lines { display: grid; gap: 10px; margin: 10px 0 0; padding: 0 6px 0 0; list-style: none; }
.pk-line { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 10px; overflow-wrap: anywhere; }
.pk-line > .gvu-ico { margin-top: 3px; color: var(--faint); }
.pk-line-label { color: var(--muted); font-size: 0.9em; }
.pk-gone-tag { margin-left: 8px; color: var(--faint); font-size: var(--fs-sub); }
.pk-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.pk-chip { display: inline-flex; align-items: center; min-height: 22px; padding: 1px 8px; border-radius: 6px; background: var(--hover); color: var(--muted); font-size: var(--fs-sub); }
.pk-card .is-gone { color: var(--faint); text-decoration: line-through; }
.pk-card-foot { margin-top: 10px; padding-left: 26px; }

/* 子流程顶部的包名 */
.pk-head { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.pk-head-text { flex: 1; min-width: 0; }
.pk-head-name { font-size: 1.12em; font-weight: 650; overflow-wrap: anywhere; }
.pk-head-meta { color: var(--muted); font-size: var(--fs-sub); }

/* 导入：正则位置 */
.pk-locs { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.pk-loc { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--fg); text-align: left; transition: border-color var(--t-fast), box-shadow var(--t-fast); }
.pk-loc:hover:not(:disabled) { border-color: var(--line-strong); }
.pk-loc[aria-checked="true"] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.pk-loc:disabled { opacity: 0.45; }
.pk-loc-name { font-weight: 560; }
.pk-loc-sub { max-width: 100%; overflow: hidden; color: var(--muted); font-size: var(--fs-sub); text-overflow: ellipsis; white-space: nowrap; }
.pk-loc-warn { margin-top: 10px; }

/* 导入：将要写入的项目 */
.pk-item { position: relative; }
.pk-item + .pk-item::before { content: ""; position: absolute; top: 0; left: var(--row-x); right: 0; border-top: 1px solid var(--line); }
.pk-item-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-height: 52px; padding: 8px 8px 8px 14px; }
.pk-item-icon { color: var(--faint); }
.pk-item-text { flex: 1; min-width: 160px; }
.pk-item-name { display: flex; align-items: center; gap: 7px; font-weight: 550; overflow-wrap: anywhere; }
.pk-item-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 2px; color: var(--muted); font-size: var(--fs-sub); overflow-wrap: anywhere; }
.pk-item-side { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.pk-new { padding: 0 4px; color: var(--faint); font-size: var(--fs-sub); }
.pk-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--warn); }
.pk-warn-text { color: var(--warn); }
.pk-raw { max-height: 320px; overflow: auto; margin: 0 8px 10px 40px; padding: 10px 12px; border-radius: var(--r); background: var(--sunken); font-family: var(--mono); font-size: var(--fs-sub); line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; }
.pk-notes { margin: 14px 0 0; padding: 0 4px 0 1.4em; color: var(--muted); font-size: var(--fs-sub); }
.pk-notes li + li { margin-top: 3px; }

/* 新建包：选择列表 */
.pk-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: start; }
.pk-cols > .section + .section { margin-top: 0; }
.pk-tabs { display: flex; margin-bottom: 12px; }
.pk-tabs button { flex: 1; }
.pk-group { margin-top: 8px; }
.pk-group-label { padding: 6px 10px 2px; color: var(--faint); font-size: var(--fs-sub); }
.pk-pick { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 34px; padding: 4px 10px; border: 0; border-radius: var(--r); background: none; color: var(--fg); text-align: left; transition: background var(--t-fast); }
.pk-pick:hover { background: var(--hover); }
.pk-pick-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pk-box { display: grid; place-items: center; flex: none; width: 16px; height: 16px; border: 1.5px solid var(--line-strong); border-radius: 4px; color: var(--on-accent); transition: background var(--t-fast), border-color var(--t-fast); }
.pk-box .gvu-ico { opacity: 0; stroke-width: 2.6; }
.pk-pick[aria-checked="true"] .pk-box { border-color: var(--accent); background: var(--accent); }
.pk-pick[aria-checked="true"] .pk-box .gvu-ico { opacity: 1; }
.pk-none { padding: 24px 10px; color: var(--muted); text-align: center; }

/* 新建包：信息 */
.pk-form { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
.pk-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pk-field-label { color: var(--muted); font-size: var(--fs-sub); }
.pk-step > .section + .pk-banners { margin-top: 18px; }

.is-phone .pk-form { grid-template-columns: minmax(0, 1fr); }
.is-phone .pk-pick { min-height: var(--tap); }

@media (pointer: coarse) {
  .pk-loc { min-height: 56px; }
  .pk-pick { min-height: 44px; }
}
`;

// src/ui/pages/schema-style.js
var SCHEMA_PAGE_CSS = `
/* 世界书名称可能很长：在标题栏和工具条里截断，完整名称见悬停提示 */
.schema-book { display: flex; flex-shrink: 100; min-width: 0; max-width: 220px; }
.schema-book .badge { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; line-height: 20px; }
/* 窗口较窄时先保住 ID 和按钮：世界书名称在 ID 列表里也有，“更多”只留图标 */
@media (min-width: 721px) and (max-width: 1040px) {
  .bar:has(.schema-modes) { gap: 6px; }
  .schema-book, .bar:has(.schema-modes) .menu-text { display: none; }
}
.sv-mode[aria-pressed="true"] { background: var(--hover); color: var(--fg); }

/* 表单在面板内登记，二次确认在面板之外居上；遮罩铺满窗口，点击面板以外也能取消表单。 */
.sv-transfer-bg { position: fixed; inset: 0 auto auto 0; width: 100vw; height: 100vh; height: 100dvh; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.sv-transfer { max-height: 100%; overflow: auto; overscroll-behavior: contain; }
.sv-transfer-fields { display: grid; gap: var(--row-x); min-width: 0; margin: var(--row-x) 0 0; padding: 0; border: 0; }
.sv-transfer-field { display: grid; gap: var(--r); min-width: 0; }
.sv-transfer-field .textarea { font-family: var(--mono); }
.sv-transfer-field .dd { flex-direction: column; }
/* 展开列表时由表单容纳它，小屏和软键盘下仍可滚到最后一个选项。 */
.sv-transfer-field .pop { position: static; width: 100%; max-width: 100%; }
.sv-transfer-field .pop-item { overflow-wrap: anywhere; }

/* 可视编辑：fieldset 只用来整体禁用，去掉它自带的边框和最小宽度 */
.sv { min-width: 0; margin: 0; padding: 0; border: 0; }
.sv-dyn { margin-left: 8px; padding: 1px 6px; border-radius: 5px; background: var(--hover); color: var(--muted); font-size: var(--fs-sub); font-weight: 400; }
.dv-head .sv-name { flex: 1; margin: 3px 0; }
/* 分组的 ⋯ 与各行的 ⋯ 同宽、同一竖线：让出行的右内边距 */
.sv .dv-head-acts { margin-right: 8px; }
.sv .dv-head-acts .icon-btn { width: 26px; height: 26px; }
@media (pointer: coarse) {
  .sv .dv-head-acts .icon-btn { width: 40px; height: 40px; }
}
.sv-add { padding: 2px 0 4px 4px; }
/* 最外层的“添加”与分组标题对齐，不与组内的“添加”混在一起 */
.sv-add.is-root { margin-top: 8px; padding-left: 0; }
.sv-add.is-root .btn { margin-left: -6px; }

/* 叶：名称和类型摘要一行，点开后在下方展开编辑区 */
.sv-line { flex: 1 1 0; display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 30px; padding: 0; border: 0; background: none; color: inherit; text-align: left; }
.sv-line .dv-key { color: var(--fg); }
.sv-leaf.is-open > .sv-line .dv-key { font-weight: 560; }
.sv-summary { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.dv-row.sv-leaf.is-open:hover { background: none; }
.sv-edit { flex: 1 0 100%; min-width: 0; display: flex; flex-direction: column; gap: 10px; margin: 4px 0 6px; padding: 12px; border: 1px solid var(--line); border-radius: var(--r); background: var(--sunken); }
.sv-field { display: flex; align-items: flex-start; gap: 12px; }
.sv-label { flex: 0 0 64px; display: flex; align-items: center; min-height: var(--ctl); color: var(--muted); }
.sv-ctl { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.sv-ctl .field-error, .sv-name .field-error { margin: 0; }
.sv-name { display: flex; flex-direction: column; gap: 4px; width: 100%; max-width: 240px; }
.sv-ctl .dd-btn { min-width: 140px; }
.sv-ctl .sv-limit { width: 120px; }
.sv-pair { display: inline-flex; align-items: center; gap: 8px; }
.sv-pair .input { width: 96px; }
.sv-dash { color: var(--faint); }

/* 选项：标签式，第一项标出“默认” */
.sv-opts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.sv-opt { display: inline-flex; align-items: center; max-width: 100%; height: 28px; border-radius: 6px; background: var(--hover); font-size: 0.92em; }
.sv-opt-name, .sv-opt-x { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 100%; padding: 0 8px; border: 0; border-radius: 6px; background: none; color: inherit; }
button.sv-opt-name:hover, .sv-opt-x:hover:not(:disabled) { background: var(--line); }
.sv-opt-x { flex: none; padding: 0 7px; color: var(--faint); }
/* 选项很长时截断，不换行撑高标签 */
.sv-opt-name { min-width: 0; }
.sv-opt-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sv-opt-x:hover:not(:disabled) { color: var(--fg); }
.sv-opt-x:disabled { opacity: 0.4; }
.sv-default { color: var(--muted); font-size: var(--fs-sub); }
.sv-opt-add { width: 84px; height: 28px; padding: 0 8px; border: 1px dashed var(--line-strong); border-radius: 6px; background: none; color: var(--fg); font-size: 0.92em; }
.sv-opt-add::placeholder { color: var(--faint); }
.sv-opt-add:focus, .sv-opt-add:focus-visible { border-style: solid; border-color: var(--muted); outline: none; }
.sv-opt-add.is-invalid { border-color: var(--err); }

/* 手机端：编辑区的标题在上、控件占满宽度；触控尺寸和输入框字号见 style.js */
.is-phone .schema-modes { min-width: 0; max-width: 100%; overflow-x: auto; }
.is-phone .toolbar-end:has(.schema-modes) { flex-wrap: wrap; max-width: 100%; }
/* 分组的 ⋯ 与卡片里各行的 ⋯ 对齐：让出卡片的边框和行的内边距 */
.is-phone .sv .dv-head-acts { margin-right: calc(var(--row-x) + 1px); }
.is-phone .sv .dv-head-acts .icon-btn { width: var(--tap); height: var(--tap); }
.is-phone .sv .sv-line { min-height: var(--tap); }
.is-phone .sv .sv-summary { text-align: right; }
.is-phone .sv .sv-field { flex-direction: column; gap: 4px; }
.is-phone .sv .sv-label { flex: none; min-height: 0; }
.is-phone .sv .sv-ctl { align-self: stretch; align-items: stretch; }
.is-phone .sv .sv-name, .is-phone .sv .sv-ctl .sv-limit { width: 100%; max-width: none; }
.is-phone .sv .sv-ctl .dd-btn { flex: 1; }
.is-phone .sv .sv-pair { display: flex; }
.is-phone .sv .sv-pair .input { flex: 1; width: 0; min-width: 0; }

/* 选项：看起来 36px 高，点击区域 44px */
.is-phone .sv-opts { gap: 8px; }
.is-phone .sv-opt { height: 36px; border-radius: 10px; }
.is-phone .sv-opt-name, .is-phone .sv-opt-x { height: var(--tap); margin: -4px 0; border-radius: 10px; }
.is-phone .sv-opt-name { padding: 0 12px; }
.is-phone .sv-opt-x { width: 40px; padding: 0; }
.is-phone .sv-opt-add { flex: 1 1 120px; min-width: 120px; height: var(--tap); border-radius: 10px; }
`;

// src/ui/pages/worldbook-style.js
var WORLDBOOK_PAGE_CSS = `
/* 电脑端：左列世界书，右列分类与条目 */
.wb.is-desk { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 20px; align-items: start; }
.wb-content { min-width: 0; }
.wb-content.is-loading { opacity: .5; }
.wb-books { position: sticky; top: 0; display: flex; flex-direction: column; gap: 2px; }
.wb-book { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 0; padding: 7px 10px; border: 0; border-radius: var(--r); background: none; color: var(--muted); text-align: left; transition: background var(--t-fast), color var(--t-fast); }
.wb-book:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.wb-book[aria-current="true"] { background: var(--tint); color: var(--fg); }
.wb-book-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 560; }
.wb-note { margin: 0 2px 12px; color: var(--faint); font-size: var(--fs-sub); }
.wb-content > .banner { margin-bottom: 12px; }

/* 分类：标题一行放折叠、名称、启用数、操作和总开关 */
.wb-group { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.wb-group + .wb-group { margin-top: 12px; }
.wb-head { display: flex; align-items: center; gap: 4px; min-height: 46px; padding: 4px var(--row-x) 4px 6px; }
.wb-head .switch { margin-left: 6px; }
.wb-toggle { flex: 1; }
.wb-rows { border-top: 1px solid var(--line); }
.wb-row { position: relative; display: flex; align-items: center; gap: 6px; min-height: 46px; padding: 6px var(--row-x) 6px 34px; }
.wb-row + .wb-row::before { content: ""; position: absolute; top: 0; left: 34px; right: 0; border-top: 1px solid var(--line); }
.wb-row .switch { margin-left: 6px; }
.wb-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.wb-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-row.is-off .wb-title { color: var(--muted); }
.wb-row.is-stale .wb-title { color: var(--faint); text-decoration: line-through; }
.wb-sub { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wb-sub:empty { display: none; }
.wb-keys { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--faint); font-size: var(--fs-sub); }
.wb-empty { padding: 12px var(--row-x) 14px 34px; color: var(--faint); font-size: var(--fs-sub); }

/* 手机端：世界书在工具条的下拉里选，条目行加高 */
.toolbar .wb-pick { flex: 0 1 auto; min-width: 0; max-width: 100%; }
.toolbar .wb-pick .dd-btn { width: 100%; gap: 4px; padding-right: 6px; }
.toolbar .wb-pick .label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.is-phone .wb-head { min-height: 52px; padding-right: 6px; }
.is-phone .wb-row { min-height: 52px; padding: 4px 6px 4px 20px; gap: 2px; }
.is-phone .wb-row + .wb-row::before { left: 20px; }
.is-phone .wb-empty { padding-left: 20px; }
`;

// src/ui/style.js
var THEME_RULES = Object.entries(THEMES).map(([id, theme]) => {
  const vars = Object.entries(themeVars(theme)).map(([key, value]) => `${key}: ${value};`).join(" ");
  return `.gvu[data-theme="${id}"] { ${vars} }`;
}).join("\n");
var hoverOnly = (css) => css.replace(/^[^@\n]*:hover[^\n]*\}$/gm, (rule) => `@media (hover: hover) { ${rule} }`);
var PANEL_CSS = hoverOnly(`
${THEME_RULES}

/* 根：断开从酒馆页面继承来的字体、颜色、文字阴影 */
.gvu {
  all: initial;
  display: block;
  position: absolute; inset: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  font-size: var(--fs); line-height: 1.5; color: var(--fg);
  -webkit-font-smoothing: antialiased;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, "Noto Sans Mono CJK SC", monospace;
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --t-fast: 120ms; --t-mid: 180ms; --t-slow: 240ms;
  --r: 8px; --r-card: 12px;
  --ctl: 30px;
  /* 字号层级：正文 --fs，次要说明 --fs-sub，徽章与计数 --fs-cap；手机端只改 --fs，其余按比例跟随 */
  --fs: 14px; --fs-sub: 0.86em; --fs-cap: 0.8em;
  /* 间距：页面左右留白，卡片内一行的左右留白（分隔线也从这里起），分组之间的间隔 */
  --pad: 24px; --row-x: 14px; --gap-section: 22px;
}
.gvu *, .gvu *::before, .gvu *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.gvu :focus { outline: none; }
.gvu :focus-visible { outline: 2px solid var(--faint); outline-offset: 1px; }
.gvu ::selection { background: var(--tint); color: var(--fg); }
/* 重置用 :where()，优先级为零，不压过组件自己的样式 */
:where(.gvu) :where(button, input, textarea) { font: inherit; color: inherit; margin: 0; }
.gvu button { cursor: pointer; }
.gvu button:disabled { cursor: default; }
:where(.gvu) :where(h1, h2, h3, p) { margin: 0; font: inherit; }
.gvu-ico { flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.gvu .num { font-variant-numeric: tabular-nums; }
.gvu .mono { font-family: var(--mono); font-size: 0.92em; }
.gvu .muted { color: var(--muted); }
.gvu .faint { color: var(--faint); }
.gvu .spacer { flex: 1; }
.gvu .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* 遮罩与面板 */
.overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(0 0 0 / 0.38); opacity: 0; transition: opacity var(--t-mid) ease; }
.overlay.is-open { opacity: 1; }
.panel { position: relative; display: flex; min-width: 0; min-height: 0; overflow: hidden; background: var(--bg); color: var(--fg); box-shadow: var(--shadow); }
.panel.is-desk {
  width: min(1000px, calc(100vw - 48px)); height: min(720px, calc(100dvh - 48px));
  border-radius: 14px; border: 1px solid var(--line);
  transform: scale(0.97); transition: transform var(--t-slow) var(--ease);
}
.overlay.is-open .panel { transform: none; }

/* 电脑端：侧栏 + 主区 */
.side { flex: none; width: 212px; display: flex; flex-direction: column; padding: 14px 8px 10px; background: var(--sunken); border-right: 1px solid var(--line); }
.side-title { padding: 4px 10px 16px; font-weight: 650; letter-spacing: 0.01em; }
.nav { position: relative; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.nav-item.is-bottom { margin-top: auto; }
.nav-pill { position: absolute; left: 0; top: 0; width: 0; height: 0; border-radius: var(--r); background: var(--hover); pointer-events: none; }
.is-ready .nav-pill { transition: transform var(--t-slow) var(--ease), width var(--t-slow) var(--ease), height var(--t-slow) var(--ease), opacity var(--t-mid) ease; }
.nav-pill.is-off { opacity: 0; }
.nav-pill.is-enter { animation: gvu-fade var(--t-mid) ease; }
.nav-item { position: relative; z-index: 1; display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 10px; border: 0; border-radius: var(--r); background: none; color: var(--muted); text-align: left; transition: color var(--t-fast); }
.nav-item:hover { color: var(--fg); }
.nav-item[aria-current="page"], .nav-item[aria-current="true"] { color: var(--fg); font-weight: 560; }
.nav-item .meta { margin-left: auto; color: var(--faint); font-size: var(--fs-sub); font-weight: 400; }
/* 二级项在一级项的文字列之下：连线对准一级图标的中线，选中背景从文字列左侧开始，文字与一级标签对齐 */
/* 变量下的 ID 列表：最多显示约 6 个，多了在列表内滚动 */
/* 不显示滚动条，改为露出半行，提示下面还有 */
.nav-subs { position: relative; flex: none; display: flex; flex-direction: column; gap: 1px; max-height: calc(6.5 * 31px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
.nav-subs::-webkit-scrollbar { display: none; }
.nav-item.nav-sub { flex: none; height: 30px; margin-left: 27px; padding-left: 9px; font-size: 0.94em; }
.nav-sub::before { content: ""; position: absolute; left: -9px; top: -1px; bottom: -1px; border-left: 1px solid var(--line-strong); }
.nav-sub span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.bar { flex: none; display: flex; align-items: center; gap: 10px; height: 54px; padding: 0 12px 0 24px; border-bottom: 1px solid var(--line); }
.bar.has-back { padding-left: 12px; gap: 6px; }
.bar > .toolbar-start, .bar > .toolbar-end { display: contents; }
/* 放不下时先缩书名和 ID，页名、按钮和分段控件不缩 */
.bar > .toolbar-end > * { flex: none; }
.bar > .toolbar-end > .data-id { flex: 0 1 auto; }
.crumb:has(> :only-child), .crumb > .is-parent, .crumb > .sep { flex: none; }
.crumb { display: flex; align-items: center; gap: 7px; min-width: 0; white-space: nowrap; }
.crumb > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.crumb .sep { color: var(--faint); }
.crumb strong { font-weight: 600; }
.crumb .is-parent { color: var(--muted); }
.body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 18px 24px 32px; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.page-enter { animation: gvu-fade var(--t-mid) ease both; }
.foot { flex: none; display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 10px 14px 10px 24px; border-top: 1px solid var(--line); background: var(--bg); }
.foot-info { flex: 1; min-width: 0; color: var(--muted); }

/* 按钮 */
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: var(--ctl); padding: 0 12px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); white-space: nowrap; transition: background var(--t-fast), border-color var(--t-fast), color var(--t-fast); }
.btn:hover:not(:disabled) { background: var(--hover); }
.btn:disabled { opacity: 0.45; }
.btn.is-primary { border-color: transparent; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn.is-primary:hover:not(:disabled) { background: var(--accent); filter: brightness(1.08); }
.btn.is-danger { border-color: transparent; background: var(--err); color: var(--bg); font-weight: 600; }
.btn.is-danger:hover:not(:disabled) { background: var(--err); filter: brightness(1.08); }
.btn.is-ghost { border-color: transparent; background: none; color: var(--muted); }
.btn.is-ghost:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.btn.is-sm { height: 26px; padding: 0 9px; font-size: 0.92em; }
.icon-btn { display: inline-grid; place-items: center; width: var(--ctl); height: var(--ctl); flex: none; border: 0; border-radius: var(--r); background: none; color: var(--muted); transition: background var(--t-fast), color var(--t-fast); }
.icon-btn:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.icon-btn:disabled { opacity: 0.4; }

/* 开关 */
.switch { position: relative; flex: none; width: 36px; height: 20px; padding: 0; border: 0; border-radius: 10px; background: var(--line-strong); transition: background var(--t-mid); }
.switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.25); transition: transform var(--t-mid) var(--ease); }
.switch[aria-checked="true"] { background: var(--accent); }
.switch[aria-checked="true"]::after { transform: translateX(16px); }
.switch:disabled { opacity: 0.45; }

/* 分段控件：选中背景滑动 */
.seg { position: relative; display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--hover); }
.seg-pill { position: absolute; top: 3px; left: 0; height: calc(100% - 6px); border-radius: 7px; background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.16), 0 0 0 0.5px var(--line-strong); pointer-events: none; }
.seg.is-ready .seg-pill { transition: transform var(--t-slow) var(--ease), width var(--t-slow) var(--ease); }
.seg button { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 14px; border: 0; border-radius: 7px; background: none; color: var(--muted); white-space: nowrap; transition: color var(--t-fast); }
.seg button[aria-selected="true"], .seg button[aria-checked="true"] { color: var(--fg); font-weight: 560; }
.seg button:disabled { opacity: 0.4; }
.seg.is-sm button { height: 24px; padding: 0 10px; font-size: 0.92em; }
.seg.is-icons button { padding: 0 10px; }

/* 输入框：聚焦只把边框加深 */
.input, .textarea { width: 100%; height: var(--ctl); padding: 0 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); transition: border-color var(--t-fast); }
.textarea { height: auto; min-height: 72px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.input::placeholder, .textarea::placeholder { color: var(--faint); }
.input:hover, .textarea:hover { border-color: var(--line-strong); }
.input:focus, .textarea:focus, .input:focus-visible, .textarea:focus-visible { outline: none; border-color: var(--muted); }
.input.is-invalid, .textarea.is-invalid { border-color: var(--err); }
.input[type="number"] { font-variant-numeric: tabular-nums; }
.field-error { margin-top: 4px; color: var(--err); font-size: var(--fs-sub); }
.search { position: relative; display: flex; align-items: center; }
.search .gvu-ico { position: absolute; left: 9px; color: var(--faint); pointer-events: none; }
.search .input { padding-left: 30px; }

/* 下拉：按钮 + 下方展开的列表 */
.dd { position: relative; display: inline-flex; min-width: 0; }
.dd-btn { display: inline-flex; align-items: center; gap: 8px; min-width: 0; height: var(--ctl); padding: 0 8px 0 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); }
.dd-btn:hover { border-color: var(--line-strong); }
.dd-btn .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.dd-btn .gvu-ico { color: var(--faint); transition: transform var(--t-mid) var(--ease); }
.dd.is-open .dd-btn .gvu-ico { transform: rotate(180deg); }
.pop { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; width: max-content; min-width: 100%; max-width: 360px; max-height: 300px; overflow: auto; padding: 4px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 10px 30px rgb(0 0 0 / 0.18); animation: gvu-pop var(--t-mid) var(--ease) both; scrollbar-width: thin; }
.pop.is-right { left: auto; right: 0; }
.pop.is-up { top: auto; bottom: calc(100% + 4px); animation-name: gvu-pop-up; }
.pop-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 6px 10px; border: 0; border-radius: 7px; background: none; color: var(--fg); text-align: left; }
.pop-item:hover, .pop-item.is-active { background: var(--hover); }
.pop-item[aria-selected="true"] { color: var(--accent); font-weight: 560; }
.pop-item[aria-selected="true"]::after { content: ""; flex: none; margin-left: auto; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
/* 有右侧说明时圆点跟在名称后，说明仍靠右对齐 */
.pop-item[aria-selected="true"]:has(.hint)::after { margin-left: 0; }
.pop-item .hint { order: 1; margin-left: auto; padding-left: 12px; color: var(--faint); font-size: var(--fs-sub); }
.pop-item.is-danger { color: var(--err); }
.pop-item:disabled { opacity: 0.45; }
.pop-sep { height: 1px; margin: 4px 6px; background: var(--line); }

/* 底部弹出（手机端的菜单） */
.sheet-bg { position: absolute; inset: 0; z-index: 30; display: flex; align-items: flex-end; background: rgb(0 0 0 / 0.3); animation: gvu-fade var(--t-mid) ease both; }
.sheet { width: 100%; max-height: 80%; overflow: auto; padding: 8px 8px max(10px, env(safe-area-inset-bottom)); border-radius: 16px 16px 0 0; background: var(--surface); animation: gvu-up var(--t-slow) var(--ease) both; }
.sheet .pop-item { min-height: 48px; font-size: 1.02em; }
.sheet-title { padding: 8px 12px 6px; color: var(--muted); font-size: 0.9em; }

/* 居中确认框：淡入加轻微放大 */
.dialog-bg { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 20px; background: rgb(0 0 0 / 0.36); animation: gvu-fade var(--t-mid) ease both; }
.dialog { width: min(400px, 100%); padding: 20px 20px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); animation: gvu-zoom var(--t-mid) var(--ease) both; }
.dialog-title { font-size: 1.08em; font-weight: 650; }
.dialog-body { margin-top: 8px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
.dialog-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.is-phone .dialog-acts .btn { flex: 1; }

/* 提示条、空状态、徽章 */
.banner { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: var(--r-card); border: 1px solid var(--line); background: var(--surface); }
.banner > .gvu-ico { margin-top: 2px; }
.banner .text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.banner .acts { display: flex; gap: 6px; margin-top: 8px; }
.banner.is-warn > .gvu-ico { color: var(--warn); }
.banner.is-err > .gvu-ico { color: var(--err); }
.banner.is-ok > .gvu-ico { color: var(--ok); }
.banner.is-info > .gvu-ico { color: var(--muted); }
.banner + .banner { margin-top: 8px; }
.empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 56px 16px; color: var(--muted); text-align: center; }
.empty > .gvu-ico { color: var(--faint); }
.empty .acts { display: flex; gap: 8px; margin-top: 6px; }
.badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 6px; background: var(--hover); color: var(--muted); font-size: var(--fs-cap); white-space: nowrap; }
.badge.is-accent { background: var(--tint); color: var(--fg); }
.badge.is-warn { color: var(--warn); }
.badge.is-err { color: var(--err); }
.badge.is-ok { color: var(--ok); }

/* 分组卡片（设置等列表） */
.section + .section { margin-top: var(--gap-section); }
.section-title { margin: 0 0 8px 2px; color: var(--muted); font-size: var(--fs-sub); font-weight: 560; }
.section-title .hint { margin-left: 8px; color: var(--faint); font-weight: 400; }
.group { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 46px; padding: 8px var(--row-x); }
.row + .row::before { content: ""; position: absolute; top: 0; left: var(--row-x); right: 0; border-top: 1px solid var(--line); }
.row-label { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.row-label > :first-child { flex: none; }
/* 标签是 ID 时可以很长：放不下时右侧内容换到下一行，再放不下 ID 自己换行 */
.row-label:has(.mono) { flex: 1 1 auto; }
.row-label:has(.mono) > :first-child { flex: 0 1 auto; min-width: 0; overflow-wrap: anywhere; }
.row-label .hint { color: var(--faint); font-size: var(--fs-sub); }
.row-ctl { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.row.is-wide .row-ctl { flex: 0 1 340px; min-width: 0; }
.row.is-wide .dd { flex: 1; min-width: 0; }
.row.is-wide .dd-btn { width: 100%; }
.row-label .update-new { color: var(--accent); font-weight: 560; }
.row-label .update-link { margin-left: 8px; color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
.row-label .update-link:hover { color: var(--fg); }

/* 主题选择：每张卡片是该主题的缩略样张 */
.theme-grid + .group { margin-top: 10px; }
.theme-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.theme-card { display: flex; flex-direction: column; gap: 8px; padding: 8px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); color: var(--fg); text-align: left; transition: border-color var(--t-fast); }
.theme-card:hover { border-color: var(--line-strong); }
.theme-card[aria-checked="true"] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.theme-swatch { position: relative; height: 54px; border-radius: 8px; overflow: hidden; border: 1px solid rgb(127 127 127 / 0.18); }
.theme-swatch .line { position: absolute; left: 10px; height: 5px; border-radius: 3px; }
.theme-swatch .dot { position: absolute; right: 10px; bottom: 10px; width: 22px; height: 12px; border-radius: 6px; }
.theme-name { display: flex; align-items: center; gap: 6px; padding: 0 2px; font-size: 0.92em; }

/* 加载 */
.skel { height: 12px; border-radius: 4px; background: linear-gradient(90deg, var(--hover) 0 40%, var(--line) 50%, var(--hover) 60% 100%); background-size: 300% 100%; animation: gvu-shimmer 1.4s linear infinite; }
.spinner { width: 16px; height: 16px; border: 2px solid var(--line-strong); border-top-color: var(--fg); border-radius: 50%; animation: gvu-spin 0.8s linear infinite; }

@keyframes gvu-fade { from { opacity: 0; } }
@keyframes gvu-zoom { from { opacity: 0; transform: scale(0.96); } }
@keyframes gvu-pop { from { opacity: 0; transform: translateY(-4px); } }
@keyframes gvu-pop-up { from { opacity: 0; transform: translateY(4px); } }
@keyframes gvu-up { from { transform: translateY(100%); } }
@keyframes gvu-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes gvu-spin { to { transform: rotate(360deg); } }

/* 粗指针：触控目标至少 40px */
@media (pointer: coarse) {
  .gvu { --ctl: 40px; }
  .icon-btn { width: 40px; height: 40px; }
  .btn.is-sm { height: 34px; }
  .seg button { height: 40px; }
  .switch { width: 44px; height: 26px; border-radius: 13px; }
  .switch::after { width: 22px; height: 22px; }
  .switch[aria-checked="true"]::after { transform: translateX(18px); }
  .pop-item { min-height: 42px; }
}

/* 手机端：全屏。尺寸变量集中在这里：可点元素至少 --tap（44px），输入框 16px（小于 16px 时 iOS Safari 聚焦会放大页面） */
.gvu.is-phone { --fs: 15px; --ctl: 44px; --tap: 44px; --fs-input: 16px; --r-card: 14px; --pad: 16px; --row-x: 16px; --gap-section: 24px; }
.gvu.is-phone input, .gvu.is-phone textarea { font-size: var(--fs-input); }
.is-phone .overlay { place-items: stretch; background: none; }
.is-phone .panel { flex-direction: column; width: 100%; height: 100%; padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left); border: 0; border-radius: 0; box-shadow: none; }

/* 顶部工具条：标题或 ID、页面的操作、关闭。放不下时整组操作换到下一行 */
/* 工具条和内容区都有淡入动画，各成一层；工具条须在上层，它弹出的下拉才不被内容盖住 */
.toolbar { position: relative; z-index: 2; flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 8px; min-height: 56px; padding: 4px 8px 4px var(--pad); border-bottom: 1px solid var(--line); background: var(--bg); }
.toolbar.has-back { padding-left: 8px; }
.toolbar-start { flex: 1 1 80px; display: flex; align-items: center; gap: 4px; min-width: 0; }
.toolbar-end { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 2px; margin-left: auto; }
.toolbar-end > .btn + .btn { margin-left: 6px; }
.toolbar .title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1.12em; font-weight: 650; }
.toolbar .data-id { flex: 0 1 auto; max-width: 100%; }
.toolbar .data-id .dd-btn { width: 100%; gap: 4px; padding-right: 6px; }

/* 页面内容排成一列且不被压缩，空状态才能靠自动外边距在页面里居中 */
.is-phone .body { display: flex; flex-direction: column; padding: 12px var(--pad) 28px; }
.is-phone .body > * { flex: none; }
.is-phone .foot { padding: 10px var(--pad); }
.is-phone .foot .btn.is-primary { flex: 1; }

/* 底部页签：图标加文字，选中为主题色，选中背景滑动 */
.phone-tabs { flex: none; padding: 4px 8px max(4px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--bg); }
/* 前缀 .is-phone：须压过下面手机端通用的 .is-phone .seg */
.is-phone .phone-tabs .seg { display: flex; gap: 0; padding: 0; border-radius: 0; background: none; }
.is-phone .phone-tabs .seg-pill { top: 0; height: 100%; border-radius: 12px; background: var(--tint); box-shadow: none; }
.is-phone .phone-tabs .seg button { flex: 1; flex-direction: column; gap: 2px; height: 48px; padding: 0 2px; border-radius: 12px; font-size: var(--fs-cap); }
.is-phone .phone-tabs .seg button[aria-selected="true"] { color: var(--accent); font-weight: 600; }
.is-phone .phone-tabs .seg svg { width: 20px; height: 20px; }

.is-phone .icon-btn { width: var(--tap); height: var(--tap); }
.is-phone .btn.is-sm { height: var(--tap); }
.is-phone .btn.is-sm.is-primary { padding: 0 16px; }
.is-phone .seg { padding: 2px; }
.is-phone .seg-pill { top: 2px; height: calc(100% - 4px); }
.is-phone .seg button, .is-phone .seg.is-sm button { height: var(--tap); }
.toolbar .seg button { padding: 0 12px; }
.toolbar .seg.is-icons button { min-width: var(--tap); padding: 0 9px; }
.is-phone .pop { max-width: calc(100vw - 32px); }
.is-phone .pop-item { min-height: var(--tap); }
/* 开关：按钮本身 44px 高，轨道和滑块画在里面 */
.is-phone .switch { width: 52px; height: var(--tap); border-radius: 0; background: none; }
.is-phone .switch::before { content: ""; position: absolute; left: 4px; top: 9px; width: 44px; height: 26px; border-radius: 13px; background: var(--line-strong); transition: background var(--t-mid); }
.is-phone .switch::after { top: 11px; left: 6px; width: 22px; height: 22px; }
.is-phone .switch[aria-checked="true"] { background: none; }
.is-phone .switch[aria-checked="true"]::before { background: var(--accent); }
.is-phone .switch[aria-checked="true"]::after { transform: translateX(18px); }

.is-phone .section-title { margin-left: 4px; font-weight: 600; }
.is-phone .row { min-height: 52px; padding-top: 4px; padding-bottom: 4px; }
.is-phone .row-label { flex-wrap: wrap; row-gap: 2px; padding: 4px 0; }
.is-phone .row-label:has(.mono) + * { margin-top: 4px; margin-bottom: 4px; }
.is-phone .row.is-wide { padding-top: 10px; padding-bottom: 12px; }
.is-phone .row.is-wide .row-label, .is-phone .row.is-wide .row-ctl { flex: 1 0 100%; }

/* 空状态：在页面里居中，主要操作在下方整行排开 */
.is-phone .empty { gap: 8px; padding: 28px 16px; }
.is-phone .body > .empty { margin-block: auto; padding: 32px 24px; }
.is-phone .body > .empty > .gvu-ico { width: 36px; height: 36px; margin-bottom: 4px; }
.is-phone .body > .empty > div:not(.acts) { color: var(--fg); font-size: 1.07em; font-weight: 560; }
.is-phone .empty .acts { flex-direction: column; width: 100%; max-width: 260px; margin-top: 16px; }

/* 各页自己的样式 */
${DATA_PAGE_CSS}
${PACKAGE_PAGE_CSS}
${DEBUG_PAGE_CSS}
${SCHEMA_PAGE_CSS}
${WORLDBOOK_PAGE_CSS}
${NOEL_CSS}
/* 系统或面板设置开了“减弱动态效果”就全关 */
@media (prefers-reduced-motion: reduce) {
  .gvu *, .gvu *::before, .gvu *::after { transition: none !important; animation: none !important; }
}
.gvu.is-still *, .gvu.is-still *::before, .gvu.is-still *::after { transition: none !important; animation: none !important; }
`);

// src/toast.js
var HOST_ID = "gvu-toast-host";
var HOST_Z_INDEX = 1e4;
var MAX_VISIBLE = 4;
var DURATION = { success: 4e3, info: 5e3, warning: 8e3, error: 12e3 };
var EXIT_MS = 180;
var CLOSE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
var TOAST_CSS = hoverOnly(`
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
var stack = null;
function ensureStack() {
  if (stack?.isConnected) return stack;
  hostDocument.getElementById(HOST_ID)?.remove();
  const host = hostDocument.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = `position: fixed; top: 100vh; top: 100dvh; left: 0; width: 100vw; height: 0; z-index: ${HOST_Z_INDEX};`;
  const root = host.attachShadow({ mode: "open" });
  const style = hostDocument.createElement("style");
  style.textContent = TOAST_CSS;
  stack = hostDocument.createElement("div");
  stack.className = "gvu toasts";
  root.append(style, stack);
  hostDocument.body.append(host);
  return stack;
}
function dismiss(item) {
  if (item.classList.contains("is-leaving")) return;
  hostWindow.clearTimeout(item.gvuTimer);
  item.classList.add("is-leaving");
  if (reducedMotion()) item.remove();
  else hostWindow.setTimeout(() => item.remove(), EXIT_MS);
}
function arm(item) {
  hostWindow.clearTimeout(item.gvuTimer);
  item.gvuTimer = hostWindow.setTimeout(() => dismiss(item), DURATION[item.dataset.level]);
}
function paragraph(className, text) {
  const element = hostDocument.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}
function show(level, message, title = "GVU") {
  const list = ensureStack();
  const theme = resolveTheme(readPref(PREF_THEME, "auto"));
  list.dataset.theme = theme.id;
  list.classList.toggle("is-still", reducedMotion());
  list.removeAttribute("style");
  for (const [key2, value] of Object.entries(theme.style ?? {})) list.style.setProperty(key2, value);
  const label = String(title ?? "").replace(/^GVU\s*/, "");
  const text = String(message ?? "");
  const key = `${level}
${label}
${text}`;
  const visible = [...list.children].filter((item2) => !item2.classList.contains("is-leaving"));
  const same = visible.find((item2) => item2.gvuKey === key);
  if (same) {
    arm(same);
    return;
  }
  const item = hostDocument.createElement("div");
  item.className = `toast is-${level}`;
  item.dataset.level = level;
  item.gvuKey = key;
  item.setAttribute("role", level === "error" || level === "warning" ? "alert" : "status");
  const mark2 = hostDocument.createElement("span");
  mark2.className = "mark";
  mark2.textContent = "GVU";
  const body = hostDocument.createElement("div");
  body.className = "text";
  if (label) body.append(paragraph("title", label));
  body.append(paragraph("msg", text));
  const close = hostDocument.createElement("button");
  close.type = "button";
  close.className = "close";
  close.setAttribute("aria-label", "关闭");
  close.innerHTML = CLOSE_ICON;
  item.append(mark2, body, close);
  item.addEventListener("click", (event) => {
    if (close.contains(event.target) || !hostWindow.getSelection()?.toString()) dismiss(item);
  });
  item.addEventListener("pointerenter", () => hostWindow.clearTimeout(item.gvuTimer));
  item.addEventListener("pointerleave", () => arm(item));
  list.append(item);
  if (reducedMotion()) item.classList.add("is-shown");
  else hostWindow.requestAnimationFrame(() => hostWindow.requestAnimationFrame(() => item.classList.add("is-shown")));
  arm(item);
  visible.slice(0, Math.max(0, visible.length + 1 - MAX_VISIBLE)).forEach(dismiss);
}
var notifier = {
  success: (message, title) => show("success", message, title),
  info: (message, title) => show("info", message, title),
  warning: (message, title) => show("warning", message, title),
  error: (message, title) => show("error", message, title)
};
function destroyToasts() {
  hostDocument.getElementById(HOST_ID)?.remove();
  stack = null;
}

// src/runtime/state.js
var PREPARE_GRACE_MS = 1e4;
var MAX_REJECTION_LINES = 3;
var state = {
  /** @type {Map<string, object>} 当前聊天生效的声明，键为 ID */
  decls: /* @__PURE__ */ new Map(),
  /** decls 属于哪个聊天；换了聊天、新的扫描完成之前不用旧聊天的声明 */
  declsChat: null,
  /** 上次扫描时可读的全局名单和世界书保存次数，供变量页核对。 */
  scannedBooks: [],
  scannedVersion: -1,
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: /* @__PURE__ */ new Set(),
  /** 已提示过的被撤销指令（聊天身份 + 内容），重算同一楼时不再弹出 */
  rejectionsShown: /* @__PURE__ */ new Set(),
  /** 等待合并成一条提示的被撤销指令 */
  pendingRejections: [],
  rejectionTimer: null,
  /** 生成期间待核对的楼层：消息本身 → 聊天身份，生成结束后回查 */
  touched: /* @__PURE__ */ new Map(),
  /** 删除候选后，助手的变量没有前移。从这个槽位起，已有登记不能证明数据属于当前正文。 */
  shiftedFrom: /* @__PURE__ */ new WeakMap(),
  /** 本轮生成开始时生效的 ID 与目标；结算时只认这一组 */
  round: null,
  /** 独立模型解析：等待显示后开始或正在进行的一次，见 createParse */
  parse: null,
  parseSeq: 0,
  /** 生成前准备的序号，较早的准备不能覆盖较新的一轮 */
  roundSeq: 0,
  /** 生成前正在准备本轮：SillyTavern 在这之后才设置自己的生成状态 */
  preparing: false,
  /** 准备本轮结束的时刻；到生成结束前的一小段时间仍算生成中（PREPARE_GRACE_MS） */
  preparedAt: 0,
  /** 世界书扫描的序号，较早发起的扫描不能覆盖较新的结果 */
  scanSeq: 0,
  /** 已在内存中清除、尚未确认保存的 ID：聊天身份 → (ID → 发起清除的序号) */
  pendingClear: /* @__PURE__ */ new Map(),
  clearSeq: 0,
  /** 一次重算中读过的楼层变量；酒馆助手每次读取都会复制整楼变量 */
  floorCache: null,
  /** 延后的改动等生成状态解除的计时器：宿主没有发结束事件（上锁前退出、结束后才解除标记）时也能处理 */
  touchedTimer: null,
  /** 清理时只记下受影响的楼层和 ID，不保留数据副本，也不写入聊天。 */
  clearedIds: /* @__PURE__ */ new WeakMap()
};
function currentChatKey() {
  const context = tavern();
  const chatId = context.getCurrentChatId?.();
  if (!chatId) return null;
  if (context.groupId) return `group:${context.groupId}:${chatId}`;
  return `char:${context.characters?.[context.characterId]?.avatar ?? context.characterId}:${chatId}`;
}
function lastMessageId() {
  return tavern().chat.length - 1;
}
var isParsing = () => Boolean(state.parse?.request) && state.parse.chatKey === currentChatKey();
var hostIsGenerating = () => hostWindow.document?.body?.dataset?.generating === "true";
function isGenerating() {
  return state.preparing || isParsing() || Date.now() - state.preparedAt < PREPARE_GRACE_MS || hostIsGenerating();
}
function assertIdle() {
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再试");
  if (state.declsChat !== currentChatKey()) throw new Error("世界书尚未读取完成，请稍后再试");
}
function reportRejections(id, messageId, rejected) {
  for (const { operation, reason } of rejected) {
    logWarn(`${id} 第 ${messageId} 楼的指令被撤销：${reason}`, operation);
    const path2 = typeof operation?.path === "string" ? ` ${operation.path}` : "";
    const line = `${id} 第 ${messageId} 楼${path2}：${reason}`;
    const key = `${currentChatKey()}
${line}`;
    if (state.rejectionsShown.has(key)) continue;
    state.rejectionsShown.add(key);
    state.pendingRejections.push(line);
  }
  if (state.pendingRejections.length > 0 && state.rejectionTimer === null) state.rejectionTimer = setTimeout(flushRejections, 0);
}
function flushRejections() {
  state.rejectionTimer = null;
  const lines = state.pendingRejections.splice(0);
  if (lines.length === 0) return;
  const rest = lines.length > MAX_REJECTION_LINES ? `；等共 ${lines.length} 条` : "";
  notifier.warning(lines.slice(0, MAX_REJECTION_LINES).join("；") + rest, "GVU 指令已撤销");
}
function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier.warning(problem, "GVU");
    logWarn(problem);
  }
}
function guarded(name, handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      logError(`${name}失败`, error);
      notifier.error(`${name}失败：${readableReason(error)}`, "GVU");
    }
  };
}

// node_modules/fast-json-patch/index.mjs
var fast_json_patch_exports = {};
__export(fast_json_patch_exports, {
  JsonPatchError: () => PatchError,
  _areEquals: () => _areEquals,
  applyOperation: () => applyOperation,
  applyPatch: () => applyPatch,
  applyReducer: () => applyReducer,
  compare: () => compare,
  deepClone: () => _deepClone,
  default: () => fast_json_patch_default,
  escapePathComponent: () => escapePathComponent,
  generate: () => generate,
  getValueByPointer: () => getValueByPointer,
  observe: () => observe,
  unescapePathComponent: () => unescapePathComponent,
  unobserve: () => unobserve,
  validate: () => validate,
  validator: () => validator
});

// node_modules/fast-json-patch/module/core.mjs
var core_exports = {};
__export(core_exports, {
  JsonPatchError: () => JsonPatchError,
  _areEquals: () => _areEquals,
  applyOperation: () => applyOperation,
  applyPatch: () => applyPatch,
  applyReducer: () => applyReducer,
  deepClone: () => deepClone,
  getValueByPointer: () => getValueByPointer,
  validate: () => validate,
  validator: () => validator
});

// node_modules/fast-json-patch/module/helpers.mjs
var __extends = /* @__PURE__ */ (function() {
  var extendStatics = function(d3, b) {
    extendStatics = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(d4, b2) {
      d4.__proto__ = b2;
    } || function(d4, b2) {
      for (var p3 in b2) if (b2.hasOwnProperty(p3)) d4[p3] = b2[p3];
    };
    return extendStatics(d3, b);
  };
  return function(d3, b) {
    extendStatics(d3, b);
    function __() {
      this.constructor = d3;
    }
    d3.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
  };
})();
var _hasOwnProperty = Object.prototype.hasOwnProperty;
function hasOwnProperty(obj, key) {
  return _hasOwnProperty.call(obj, key);
}
function _objectKeys(obj) {
  if (Array.isArray(obj)) {
    var keys_1 = new Array(obj.length);
    for (var k2 = 0; k2 < keys_1.length; k2++) {
      keys_1[k2] = "" + k2;
    }
    return keys_1;
  }
  if (Object.keys) {
    return Object.keys(obj);
  }
  var keys = [];
  for (var i3 in obj) {
    if (hasOwnProperty(obj, i3)) {
      keys.push(i3);
    }
  }
  return keys;
}
function _deepClone(obj) {
  switch (typeof obj) {
    case "object":
      return JSON.parse(JSON.stringify(obj));
    //Faster than ES5 clone - http://jsperf.com/deep-cloning-of-objects/5
    case "undefined":
      return null;
    //this is how JSON.stringify behaves for array items
    default:
      return obj;
  }
}
function isInteger(str) {
  var i3 = 0;
  var len = str.length;
  var charCode;
  while (i3 < len) {
    charCode = str.charCodeAt(i3);
    if (charCode >= 48 && charCode <= 57) {
      i3++;
      continue;
    }
    return false;
  }
  return true;
}
function escapePathComponent(path2) {
  if (path2.indexOf("/") === -1 && path2.indexOf("~") === -1)
    return path2;
  return path2.replace(/~/g, "~0").replace(/\//g, "~1");
}
function unescapePathComponent(path2) {
  return path2.replace(/~1/g, "/").replace(/~0/g, "~");
}
function hasUndefined(obj) {
  if (obj === void 0) {
    return true;
  }
  if (obj) {
    if (Array.isArray(obj)) {
      for (var i_1 = 0, len = obj.length; i_1 < len; i_1++) {
        if (hasUndefined(obj[i_1])) {
          return true;
        }
      }
    } else if (typeof obj === "object") {
      var objKeys = _objectKeys(obj);
      var objKeysLength = objKeys.length;
      for (var i3 = 0; i3 < objKeysLength; i3++) {
        if (hasUndefined(obj[objKeys[i3]])) {
          return true;
        }
      }
    }
  }
  return false;
}
function patchErrorMessageFormatter(message, args) {
  var messageParts = [message];
  for (var key in args) {
    var value = typeof args[key] === "object" ? JSON.stringify(args[key], null, 2) : args[key];
    if (typeof value !== "undefined") {
      messageParts.push(key + ": " + value);
    }
  }
  return messageParts.join("\n");
}
var PatchError = (
  /** @class */
  (function(_super) {
    __extends(PatchError2, _super);
    function PatchError2(message, name, index, operation, tree) {
      var _newTarget = this.constructor;
      var _this = _super.call(this, patchErrorMessageFormatter(message, { name, index, operation, tree })) || this;
      _this.name = name;
      _this.index = index;
      _this.operation = operation;
      _this.tree = tree;
      Object.setPrototypeOf(_this, _newTarget.prototype);
      _this.message = patchErrorMessageFormatter(message, { name, index, operation, tree });
      return _this;
    }
    return PatchError2;
  })(Error)
);

// node_modules/fast-json-patch/module/core.mjs
var JsonPatchError = PatchError;
var deepClone = _deepClone;
var objOps = {
  add: function(obj, key, document2) {
    obj[key] = this.value;
    return { newDocument: document2 };
  },
  remove: function(obj, key, document2) {
    var removed = obj[key];
    delete obj[key];
    return { newDocument: document2, removed };
  },
  replace: function(obj, key, document2) {
    var removed = obj[key];
    obj[key] = this.value;
    return { newDocument: document2, removed };
  },
  move: function(obj, key, document2) {
    var removed = getValueByPointer(document2, this.path);
    if (removed) {
      removed = _deepClone(removed);
    }
    var originalValue = applyOperation(document2, { op: "remove", path: this.from }).removed;
    applyOperation(document2, { op: "add", path: this.path, value: originalValue });
    return { newDocument: document2, removed };
  },
  copy: function(obj, key, document2) {
    var valueToCopy = getValueByPointer(document2, this.from);
    applyOperation(document2, { op: "add", path: this.path, value: _deepClone(valueToCopy) });
    return { newDocument: document2 };
  },
  test: function(obj, key, document2) {
    return { newDocument: document2, test: _areEquals(obj[key], this.value) };
  },
  _get: function(obj, key, document2) {
    this.value = obj[key];
    return { newDocument: document2 };
  }
};
var arrOps = {
  add: function(arr, i3, document2) {
    if (isInteger(i3)) {
      arr.splice(i3, 0, this.value);
    } else {
      arr[i3] = this.value;
    }
    return { newDocument: document2, index: i3 };
  },
  remove: function(arr, i3, document2) {
    var removedList = arr.splice(i3, 1);
    return { newDocument: document2, removed: removedList[0] };
  },
  replace: function(arr, i3, document2) {
    var removed = arr[i3];
    arr[i3] = this.value;
    return { newDocument: document2, removed };
  },
  move: objOps.move,
  copy: objOps.copy,
  test: objOps.test,
  _get: objOps._get
};
function getValueByPointer(document2, pointer2) {
  if (pointer2 == "") {
    return document2;
  }
  var getOriginalDestination = { op: "_get", path: pointer2 };
  applyOperation(document2, getOriginalDestination);
  return getOriginalDestination.value;
}
function applyOperation(document2, operation, validateOperation, mutateDocument, banPrototypeModifications, index) {
  if (validateOperation === void 0) {
    validateOperation = false;
  }
  if (mutateDocument === void 0) {
    mutateDocument = true;
  }
  if (banPrototypeModifications === void 0) {
    banPrototypeModifications = true;
  }
  if (index === void 0) {
    index = 0;
  }
  if (validateOperation) {
    if (typeof validateOperation == "function") {
      validateOperation(operation, 0, document2, operation.path);
    } else {
      validator(operation, 0);
    }
  }
  if (operation.path === "") {
    var returnValue = { newDocument: document2 };
    if (operation.op === "add") {
      returnValue.newDocument = operation.value;
      return returnValue;
    } else if (operation.op === "replace") {
      returnValue.newDocument = operation.value;
      returnValue.removed = document2;
      return returnValue;
    } else if (operation.op === "move" || operation.op === "copy") {
      returnValue.newDocument = getValueByPointer(document2, operation.from);
      if (operation.op === "move") {
        returnValue.removed = document2;
      }
      return returnValue;
    } else if (operation.op === "test") {
      returnValue.test = _areEquals(document2, operation.value);
      if (returnValue.test === false) {
        throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
      }
      returnValue.newDocument = document2;
      return returnValue;
    } else if (operation.op === "remove") {
      returnValue.removed = document2;
      returnValue.newDocument = null;
      return returnValue;
    } else if (operation.op === "_get") {
      operation.value = document2;
      return returnValue;
    } else {
      if (validateOperation) {
        throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document2);
      } else {
        return returnValue;
      }
    }
  } else {
    if (!mutateDocument) {
      document2 = _deepClone(document2);
    }
    var path2 = operation.path || "";
    var keys = path2.split("/");
    var obj = document2;
    var t3 = 1;
    var len = keys.length;
    var existingPathFragment = void 0;
    var key = void 0;
    var validateFunction = void 0;
    if (typeof validateOperation == "function") {
      validateFunction = validateOperation;
    } else {
      validateFunction = validator;
    }
    while (true) {
      key = keys[t3];
      if (key && key.indexOf("~") != -1) {
        key = unescapePathComponent(key);
      }
      if (banPrototypeModifications && (key == "__proto__" || key == "prototype" && t3 > 0 && keys[t3 - 1] == "constructor")) {
        throw new TypeError("JSON-Patch: modifying `__proto__` or `constructor/prototype` prop is banned for security reasons, if this was on purpose, please set `banPrototypeModifications` flag false and pass it to this function. More info in fast-json-patch README");
      }
      if (validateOperation) {
        if (existingPathFragment === void 0) {
          if (obj[key] === void 0) {
            existingPathFragment = keys.slice(0, t3).join("/");
          } else if (t3 == len - 1) {
            existingPathFragment = operation.path;
          }
          if (existingPathFragment !== void 0) {
            validateFunction(operation, 0, document2, existingPathFragment);
          }
        }
      }
      t3++;
      if (Array.isArray(obj)) {
        if (key === "-") {
          key = obj.length;
        } else {
          if (validateOperation && !isInteger(key)) {
            throw new JsonPatchError("Expected an unsigned base-10 integer value, making the new referenced value the array element with the zero-based index", "OPERATION_PATH_ILLEGAL_ARRAY_INDEX", index, operation, document2);
          } else if (isInteger(key)) {
            key = ~~key;
          }
        }
        if (t3 >= len) {
          if (validateOperation && operation.op === "add" && key > obj.length) {
            throw new JsonPatchError("The specified index MUST NOT be greater than the number of elements in the array", "OPERATION_VALUE_OUT_OF_BOUNDS", index, operation, document2);
          }
          var returnValue = arrOps[operation.op].call(operation, obj, key, document2);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
          }
          return returnValue;
        }
      } else {
        if (t3 >= len) {
          var returnValue = objOps[operation.op].call(operation, obj, key, document2);
          if (returnValue.test === false) {
            throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
          }
          return returnValue;
        }
      }
      obj = obj[key];
      if (validateOperation && t3 < len && (!obj || typeof obj !== "object")) {
        throw new JsonPatchError("Cannot perform operation at the desired path", "OPERATION_PATH_UNRESOLVABLE", index, operation, document2);
      }
    }
  }
}
function applyPatch(document2, patch, validateOperation, mutateDocument, banPrototypeModifications) {
  if (mutateDocument === void 0) {
    mutateDocument = true;
  }
  if (banPrototypeModifications === void 0) {
    banPrototypeModifications = true;
  }
  if (validateOperation) {
    if (!Array.isArray(patch)) {
      throw new JsonPatchError("Patch sequence must be an array", "SEQUENCE_NOT_AN_ARRAY");
    }
  }
  if (!mutateDocument) {
    document2 = _deepClone(document2);
  }
  var results = new Array(patch.length);
  for (var i3 = 0, length_1 = patch.length; i3 < length_1; i3++) {
    results[i3] = applyOperation(document2, patch[i3], validateOperation, true, banPrototypeModifications, i3);
    document2 = results[i3].newDocument;
  }
  results.newDocument = document2;
  return results;
}
function applyReducer(document2, operation, index) {
  var operationResult = applyOperation(document2, operation);
  if (operationResult.test === false) {
    throw new JsonPatchError("Test operation failed", "TEST_OPERATION_FAILED", index, operation, document2);
  }
  return operationResult.newDocument;
}
function validator(operation, index, document2, existingPathFragment) {
  if (typeof operation !== "object" || operation === null || Array.isArray(operation)) {
    throw new JsonPatchError("Operation is not an object", "OPERATION_NOT_AN_OBJECT", index, operation, document2);
  } else if (!objOps[operation.op]) {
    throw new JsonPatchError("Operation `op` property is not one of operations defined in RFC-6902", "OPERATION_OP_INVALID", index, operation, document2);
  } else if (typeof operation.path !== "string") {
    throw new JsonPatchError("Operation `path` property is not a string", "OPERATION_PATH_INVALID", index, operation, document2);
  } else if (operation.path.indexOf("/") !== 0 && operation.path.length > 0) {
    throw new JsonPatchError('Operation `path` property must start with "/"', "OPERATION_PATH_INVALID", index, operation, document2);
  } else if ((operation.op === "move" || operation.op === "copy") && typeof operation.from !== "string") {
    throw new JsonPatchError("Operation `from` property is not present (applicable in `move` and `copy` operations)", "OPERATION_FROM_REQUIRED", index, operation, document2);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && operation.value === void 0) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_REQUIRED", index, operation, document2);
  } else if ((operation.op === "add" || operation.op === "replace" || operation.op === "test") && hasUndefined(operation.value)) {
    throw new JsonPatchError("Operation `value` property is not present (applicable in `add`, `replace` and `test` operations)", "OPERATION_VALUE_CANNOT_CONTAIN_UNDEFINED", index, operation, document2);
  } else if (document2) {
    if (operation.op == "add") {
      var pathLen = operation.path.split("/").length;
      var existingPathLen = existingPathFragment.split("/").length;
      if (pathLen !== existingPathLen + 1 && pathLen !== existingPathLen) {
        throw new JsonPatchError("Cannot perform an `add` operation at the desired path", "OPERATION_PATH_CANNOT_ADD", index, operation, document2);
      }
    } else if (operation.op === "replace" || operation.op === "remove" || operation.op === "_get") {
      if (operation.path !== existingPathFragment) {
        throw new JsonPatchError("Cannot perform the operation at a path that does not exist", "OPERATION_PATH_UNRESOLVABLE", index, operation, document2);
      }
    } else if (operation.op === "move" || operation.op === "copy") {
      var existingValue = { op: "_get", path: operation.from, value: void 0 };
      var error = validate([existingValue], document2);
      if (error && error.name === "OPERATION_PATH_UNRESOLVABLE") {
        throw new JsonPatchError("Cannot perform the operation from a path that does not exist", "OPERATION_FROM_UNRESOLVABLE", index, operation, document2);
      }
    }
  }
}
function validate(sequence, document2, externalValidator) {
  try {
    if (!Array.isArray(sequence)) {
      throw new JsonPatchError("Patch sequence must be an array", "SEQUENCE_NOT_AN_ARRAY");
    }
    if (document2) {
      applyPatch(_deepClone(document2), _deepClone(sequence), externalValidator || true);
    } else {
      externalValidator = externalValidator || validator;
      for (var i3 = 0; i3 < sequence.length; i3++) {
        externalValidator(sequence[i3], i3, document2, void 0);
      }
    }
  } catch (e3) {
    if (e3 instanceof JsonPatchError) {
      return e3;
    } else {
      throw e3;
    }
  }
}
function _areEquals(a4, b) {
  if (a4 === b)
    return true;
  if (a4 && b && typeof a4 == "object" && typeof b == "object") {
    var arrA = Array.isArray(a4), arrB = Array.isArray(b), i3, length, key;
    if (arrA && arrB) {
      length = a4.length;
      if (length != b.length)
        return false;
      for (i3 = length; i3-- !== 0; )
        if (!_areEquals(a4[i3], b[i3]))
          return false;
      return true;
    }
    if (arrA != arrB)
      return false;
    var keys = Object.keys(a4);
    length = keys.length;
    if (length !== Object.keys(b).length)
      return false;
    for (i3 = length; i3-- !== 0; )
      if (!b.hasOwnProperty(keys[i3]))
        return false;
    for (i3 = length; i3-- !== 0; ) {
      key = keys[i3];
      if (!_areEquals(a4[key], b[key]))
        return false;
    }
    return true;
  }
  return a4 !== a4 && b !== b;
}

// node_modules/fast-json-patch/module/duplex.mjs
var duplex_exports = {};
__export(duplex_exports, {
  compare: () => compare,
  generate: () => generate,
  observe: () => observe,
  unobserve: () => unobserve
});
var beforeDict = /* @__PURE__ */ new WeakMap();
var Mirror = (
  /** @class */
  /* @__PURE__ */ (function() {
    function Mirror2(obj) {
      this.observers = /* @__PURE__ */ new Map();
      this.obj = obj;
    }
    return Mirror2;
  })()
);
var ObserverInfo = (
  /** @class */
  /* @__PURE__ */ (function() {
    function ObserverInfo2(callback, observer) {
      this.callback = callback;
      this.observer = observer;
    }
    return ObserverInfo2;
  })()
);
function getMirror(obj) {
  return beforeDict.get(obj);
}
function getObserverFromMirror(mirror, callback) {
  return mirror.observers.get(callback);
}
function removeObserverFromMirror(mirror, observer) {
  mirror.observers.delete(observer.callback);
}
function unobserve(root, observer) {
  observer.unobserve();
}
function observe(obj, callback) {
  var patches = [];
  var observer;
  var mirror = getMirror(obj);
  if (!mirror) {
    mirror = new Mirror(obj);
    beforeDict.set(obj, mirror);
  } else {
    var observerInfo = getObserverFromMirror(mirror, callback);
    observer = observerInfo && observerInfo.observer;
  }
  if (observer) {
    return observer;
  }
  observer = {};
  mirror.value = _deepClone(obj);
  if (callback) {
    observer.callback = callback;
    observer.next = null;
    var dirtyCheck = function() {
      generate(observer);
    };
    var fastCheck = function() {
      clearTimeout(observer.next);
      observer.next = setTimeout(dirtyCheck);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mouseup", fastCheck);
      window.addEventListener("keyup", fastCheck);
      window.addEventListener("mousedown", fastCheck);
      window.addEventListener("keydown", fastCheck);
      window.addEventListener("change", fastCheck);
    }
  }
  observer.patches = patches;
  observer.object = obj;
  observer.unobserve = function() {
    generate(observer);
    clearTimeout(observer.next);
    removeObserverFromMirror(mirror, observer);
    if (typeof window !== "undefined") {
      window.removeEventListener("mouseup", fastCheck);
      window.removeEventListener("keyup", fastCheck);
      window.removeEventListener("mousedown", fastCheck);
      window.removeEventListener("keydown", fastCheck);
      window.removeEventListener("change", fastCheck);
    }
  };
  mirror.observers.set(callback, new ObserverInfo(callback, observer));
  return observer;
}
function generate(observer, invertible) {
  if (invertible === void 0) {
    invertible = false;
  }
  var mirror = beforeDict.get(observer.object);
  _generate(mirror.value, observer.object, observer.patches, "", invertible);
  if (observer.patches.length) {
    applyPatch(mirror.value, observer.patches);
  }
  var temp = observer.patches;
  if (temp.length > 0) {
    observer.patches = [];
    if (observer.callback) {
      observer.callback(temp);
    }
  }
  return temp;
}
function _generate(mirror, obj, patches, path2, invertible) {
  if (obj === mirror) {
    return;
  }
  if (typeof obj.toJSON === "function") {
    obj = obj.toJSON();
  }
  var newKeys = _objectKeys(obj);
  var oldKeys = _objectKeys(mirror);
  var changed = false;
  var deleted = false;
  for (var t3 = oldKeys.length - 1; t3 >= 0; t3--) {
    var key = oldKeys[t3];
    var oldVal = mirror[key];
    if (hasOwnProperty(obj, key) && !(obj[key] === void 0 && oldVal !== void 0 && Array.isArray(obj) === false)) {
      var newVal = obj[key];
      if (typeof oldVal == "object" && oldVal != null && typeof newVal == "object" && newVal != null && Array.isArray(oldVal) === Array.isArray(newVal)) {
        _generate(oldVal, newVal, patches, path2 + "/" + escapePathComponent(key), invertible);
      } else {
        if (oldVal !== newVal) {
          changed = true;
          if (invertible) {
            patches.push({ op: "test", path: path2 + "/" + escapePathComponent(key), value: _deepClone(oldVal) });
          }
          patches.push({ op: "replace", path: path2 + "/" + escapePathComponent(key), value: _deepClone(newVal) });
        }
      }
    } else if (Array.isArray(mirror) === Array.isArray(obj)) {
      if (invertible) {
        patches.push({ op: "test", path: path2 + "/" + escapePathComponent(key), value: _deepClone(oldVal) });
      }
      patches.push({ op: "remove", path: path2 + "/" + escapePathComponent(key) });
      deleted = true;
    } else {
      if (invertible) {
        patches.push({ op: "test", path: path2, value: mirror });
      }
      patches.push({ op: "replace", path: path2, value: obj });
      changed = true;
    }
  }
  if (!deleted && newKeys.length == oldKeys.length) {
    return;
  }
  for (var t3 = 0; t3 < newKeys.length; t3++) {
    var key = newKeys[t3];
    if (!hasOwnProperty(mirror, key) && obj[key] !== void 0) {
      patches.push({ op: "add", path: path2 + "/" + escapePathComponent(key), value: _deepClone(obj[key]) });
    }
  }
}
function compare(tree1, tree2, invertible) {
  if (invertible === void 0) {
    invertible = false;
  }
  var patches = [];
  _generate(tree1, tree2, patches, "", invertible);
  return patches;
}

// node_modules/fast-json-patch/index.mjs
var fast_json_patch_default = Object.assign({}, core_exports, duplex_exports, {
  JsonPatchError: PatchError,
  deepClone: _deepClone,
  escapePathComponent,
  unescapePathComponent
});

// src/core.js
var jsonpatch = applyOperation ? fast_json_patch_exports : fast_json_patch_default;
var PROTOCOL_VERSION = 1;
var REGISTRY_KEY = "gvu";
var SCHEMA_EXPORT_VERSION = 1;
var RESERVED_IDS = /* @__PURE__ */ new Set([
  "gvu",
  "stat_data",
  "schema",
  "display_data",
  "delta_data",
  "initialized_lorebooks",
  "snapshot",
  // 普通对象继承的属性名，作 ID 会被误判为已有数据
  "constructor",
  "prototype"
]);
var ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
var FORBIDDEN_NAME_CHARS = /[.[\]]/;
var FORBIDDEN_NAMES = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var ENTRY_COMMENT = /\[(GSchema|GInitVar)_([^\]]+)\]/i;
var ENTRY_KINDS = { gschema: "structure", ginitvar: "init" };
var TOKEN_PATTERN = /<(\/?)(?:GlobalUpdateVariable_([a-z][a-z0-9_]{0,31})|analysis)>/gi;
var PATCH_PATTERN = /<GVUJSONPatch>([\s\S]*?)<\/GVUJSONPatch>/gi;
var ANALYSIS_TAG = /<\/?analysis>/i;
var SUPPORTED_OPS = /* @__PURE__ */ new Set(["add", "replace", "remove", "move", "insert", "delta"]);
function matchEntryComment(comment) {
  const matched = String(comment ?? "").match(ENTRY_COMMENT);
  return matched ? { kind: ENTRY_KINDS[matched[1].toLowerCase()], id: matched[2] } : null;
}
var UPDATE_TAG = /\[gvu_update\]/i;
var PLOT_TAG = /\[gvu_plot\]/i;
var hasUpdateTag = (comment) => UPDATE_TAG.test(comment ?? "");
var isUpdateOnly = (comment) => hasUpdateTag(comment) && !PLOT_TAG.test(comment);
var isPlotOnly = (comment) => PLOT_TAG.test(comment ?? "") && !hasUpdateTag(comment);
function checkId(id) {
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    return "ID 只能使用英文小写字母、数字和下划线，以字母开头，长度不超过 32 个字符";
  }
  if (RESERVED_IDS.has(id)) return `“${id}”是保留名，不能用作 ID`;
  return null;
}
function checkName(name) {
  if (name === "" || FORBIDDEN_NAME_CHARS.test(name) || FORBIDDEN_NAMES.has(name)) {
    return `名称“${name}”不合法：不能为空，不能包含 . [ ]，也不能是 ${[...FORBIDDEN_NAMES].join("、")}`;
  }
  return null;
}
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function toNumber(text) {
  return text === void 0 ? void 0 : Number(text);
}
var LEAF_PARSERS = [
  [/^int(?:\s+(-?\d+)\.\.(-?\d+))?$/, (m3) => ({ type: "int", min: toNumber(m3[1]), max: toNumber(m3[2]) })],
  [
    /^num(?:\s+(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?))?$/,
    (m3) => ({ type: "num", min: toNumber(m3[1]), max: toNumber(m3[2]) })
  ],
  [/^str(?:\s*(?:≤|<=)\s*(\d+))?$/, (m3) => ({ type: "str", maxLength: toNumber(m3[1]) })],
  [/^bool$/, () => ({ type: "bool" })],
  [/^str\[\](?:\s*(?:≤|<=)\s*(\d+))?$/, (m3) => ({ type: "str[]", maxItems: toNumber(m3[1]) })],
  [/^enum\s+(.+)$/, (m3) => ({ type: "enum", options: m3[1].split("|").map((option2) => option2.trim()) })]
];
function parseLeaf(source, path2 = "") {
  const text = source.trim();
  for (const [pattern, build] of LEAF_PARSERS) {
    const match = text.match(pattern);
    if (!match) continue;
    const leaf = { kind: "leaf", source: text, ...build(match) };
    if (leaf.min !== void 0 && leaf.min > leaf.max) throw new Error(`${path2 || "/"}：取值范围下限大于上限`);
    if (leaf.type === "enum" && (leaf.options.some((option2) => option2 === "") || new Set(leaf.options).size !== leaf.options.length)) {
      throw new Error(`${path2 || "/"}：枚举选项不能为空或重复`);
    }
    return leaf;
  }
  throw new Error(`${path2 || "/"}：无法识别的类型“${text}”`);
}
function formatLeaf(leaf) {
  const range = leaf.min === void 0 ? "" : ` ${leaf.min}..${leaf.max}`;
  switch (leaf.type) {
    case "int":
    case "num":
      return `${leaf.type}${range}`;
    case "str":
      return leaf.maxLength === void 0 ? "str" : `str ≤${leaf.maxLength}`;
    case "bool":
      return "bool";
    case "str[]":
      return leaf.maxItems === void 0 ? "str[]" : `str[] ≤${leaf.maxItems}`;
    case "enum":
      return `enum ${leaf.options.join("|")}`;
  }
  throw new Error(`未知的叶类型：${leaf.type}`);
}
function parseNode(raw, path2) {
  if (typeof raw === "string") return parseLeaf(raw, path2);
  if (!isPlainObject(raw)) throw new Error(`${path2 || "/"}：枝必须写成对象，叶必须写成类型字符串`);
  const keys = Object.keys(raw);
  if (keys.includes("*")) {
    if (keys.length !== 1) throw new Error(`${path2 || "/"}：动态枝只能包含一个键“*”`);
    return { kind: "dynamic", item: parseNode(raw["*"], `${path2}/*`) };
  }
  if (keys.length === 0) throw new Error(`${path2 || "/"}：枝不能为空`);
  const children = {};
  for (const key of keys) {
    const problem = checkName(key);
    if (problem) throw new Error(`${path2 || "/"}：${problem}`);
    children[key] = parseNode(raw[key], `${path2}/${key}`);
  }
  return { kind: "branch", children };
}
function emptyLeafValue(leaf) {
  switch (leaf.type) {
    case "int":
    case "num":
      if (leaf.min !== void 0 && (0 < leaf.min || 0 > leaf.max)) return leaf.min;
      return 0;
    case "str":
      return "";
    case "bool":
      return false;
    case "str[]":
      return [];
    case "enum":
      return leaf.options[0];
  }
  throw new Error(`未知的叶类型：${leaf.type}`);
}
function defaultValue(node) {
  if (node.kind === "leaf") return emptyLeafValue(node);
  if (node.kind === "dynamic") return {};
  return Object.fromEntries(Object.entries(node.children).map(([key, child]) => [key, defaultValue(child)]));
}
function coerceLeaf(leaf, value) {
  switch (leaf.type) {
    case "int":
    case "num": {
      const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      if (!Number.isFinite(number)) return value;
      return leaf.min === void 0 ? number : Math.min(Math.max(number, leaf.min), leaf.max);
    }
    case "bool":
      return value === "true" ? true : value === "false" ? false : value;
    case "enum":
      return typeof value === "number" || typeof value === "boolean" ? String(value) : value;
  }
  return value;
}
function leafProblem(leaf, value) {
  const inRange = (number) => leaf.min === void 0 || number >= leaf.min && number <= leaf.max;
  switch (leaf.type) {
    case "int":
      if (!Number.isInteger(value)) return "应为整数";
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case "num":
      if (typeof value !== "number" || !Number.isFinite(value)) return "应为数值";
      return inRange(value) ? null : `应在 ${leaf.min}..${leaf.max} 之间`;
    case "str":
      if (typeof value !== "string") return "应为字符串";
      return leaf.maxLength === void 0 || [...value].length <= leaf.maxLength ? null : `长度不能超过 ${leaf.maxLength}`;
    case "bool":
      return typeof value === "boolean" ? null : "应为布尔值";
    case "str[]":
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return "应为字符串数组";
      return leaf.maxItems === void 0 || value.length <= leaf.maxItems ? null : `项数不能超过 ${leaf.maxItems}`;
    case "enum":
      return leaf.options.includes(value) ? null : `只能取 ${leaf.options.join("、")} 之一`;
  }
  return "未知类型";
}
function normalizeValue(node, value, path2 = "") {
  if (node.kind === "leaf") {
    const coerced = coerceLeaf(node, value);
    const problem = leafProblem(node, coerced);
    return problem ? { ok: false, error: `${path2 || "/"}：${problem}` } : { ok: true, value: structuredClone(coerced) };
  }
  if (!isPlainObject(value)) return { ok: false, error: `${path2 || "/"}：应为对象` };
  const result = {};
  if (node.kind === "dynamic") {
    for (const [key, member] of Object.entries(value)) {
      const problem = checkName(key);
      if (problem) return { ok: false, error: `${path2 || "/"}：${problem}` };
      const child = normalizeValue(node.item, member, `${path2}/${key}`);
      if (!child.ok) return child;
      result[key] = child.value;
    }
    return { ok: true, value: result };
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node.children, key)) return { ok: false, error: `${path2}/${key}：不在结构中` };
  }
  for (const [key, child] of Object.entries(node.children)) {
    if (!Object.hasOwn(value, key)) {
      result[key] = defaultValue(child);
      continue;
    }
    const normalized = normalizeValue(child, value[key], `${path2}/${key}`);
    if (!normalized.ok) return normalized;
    result[key] = normalized.value;
  }
  return { ok: true, value: result };
}
function lenientValue(node, value, path2, ignored) {
  if (value === null) return { ok: true, value: defaultValue(node) };
  if (node.kind === "leaf") return normalizeValue(node, value, path2);
  if (!isPlainObject(value)) return { ok: false, error: `${path2 || "/"}：应为对象` };
  const inner = (child, member, memberPath) => {
    const normalized = lenientValue(child, member, memberPath, ignored);
    if (!normalized.ok) ignored.push(normalized.error);
    return normalized;
  };
  const result = {};
  if (node.kind === "dynamic") {
    for (const [key, member] of Object.entries(value)) {
      const problem = checkName(key);
      if (problem) {
        ignored.push(`${path2}/${key}：${problem}`);
        continue;
      }
      const child = inner(node.item, member, `${path2}/${key}`);
      if (child.ok) result[key] = child.value;
    }
    return { ok: true, value: result };
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node.children, key)) ignored.push(`${path2}/${key}：不在结构中`);
  }
  for (const [key, child] of Object.entries(node.children)) {
    const normalized = Object.hasOwn(value, key) ? inner(child, value[key], `${path2}/${key}`) : { ok: false };
    result[key] = normalized.ok ? normalized.value : defaultValue(child);
  }
  return { ok: true, value: result };
}
function conformData(node, value, defaults) {
  const fallback = () => defaults === void 0 ? defaultValue(node) : structuredClone(defaults);
  if (node.kind === "leaf") {
    const coerced = coerceLeaf(node, value);
    return leafProblem(node, coerced) ? fallback() : structuredClone(coerced);
  }
  if (!isPlainObject(value)) return fallback();
  if (node.kind === "dynamic") {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => !checkName(key)).map(([key, member]) => [key, conformData(node.item, member, isPlainObject(defaults) && Object.hasOwn(defaults, key) ? defaults[key] : void 0)])
    );
  }
  return Object.fromEntries(
    Object.entries(node.children).map(([key, child]) => {
      const childDefault = defaults?.[key];
      if (Object.hasOwn(value, key)) return [key, conformData(child, value[key], childDefault)];
      return [key, childDefault === void 0 ? defaultValue(child) : structuredClone(childDefault)];
    })
  );
}
function parseStructureEntry(text, id, initText2 = null, readInit = JSON.parse) {
  const idProblem = checkId(id);
  if (idProblem) return { ok: false, error: idProblem };
  const parsed = parseStructureText(text);
  if (!parsed.ok) return parsed;
  const { schema } = parsed;
  let initial;
  try {
    initial = parseInitVar(schema, initText2, readInit);
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
  if (!initial.ok) return { ok: false, error: `[GInitVar_${id}] 有误：${initial.error}` };
  return { ok: true, decl: { id, schema, defaultData: initial.value } };
}
var readFencedJson = (text) => JSON.parse(stripCodeFence(String(text)));
function parseStructureText(text) {
  let raw;
  try {
    raw = readFencedJson(text);
  } catch (error) {
    return { ok: false, error: `结构条目不是合法的 JSON：${error.message}` };
  }
  if (!isPlainObject(raw)) return { ok: false, error: "结构条目应为 JSON 对象" };
  if (Object.hasOwn(raw, "gvu") && Object.hasOwn(raw, "结构")) {
    return { ok: false, error: "结构条目只写结构本身：去掉外层的 gvu、id、分析，把“结构”中的内容直接作为条目内容" };
  }
  try {
    return { ok: true, schema: parseNode(raw, "") };
  } catch (error) {
    return { ok: false, error: `结构有误：${error.message}` };
  }
}
var checkJsonDeclaration = (id, structureText2, initTexts) => parseStructureEntry(structureText2, id, initTexts);
function makeSchemaExport(id, structureText2, initTexts, check = checkJsonDeclaration) {
  const checked = check(id, structureText2, initTexts);
  if (!checked.ok) return checked;
  const texts = initTexts.length === 1 ? initTexts : initTexts.filter((text) => text.trim() !== "");
  if (texts.length > 1) return { ok: false, error: "有多条非空初始变量条目，无法导出为一段原文" };
  return { ok: true, value: { gvu结构: SCHEMA_EXPORT_VERSION, id, 结构: readFencedJson(structureText2), 初始变量: texts[0] ?? "" } };
}
function parseSchemaPaste(text, currentId, currentInitTexts, check = checkJsonDeclaration) {
  let structureText2 = text;
  let initTexts = currentInitTexts;
  let sourceId = null;
  try {
    const raw = readFencedJson(text);
    if (typeof raw?.gvu结构 === "number") {
      if (raw.gvu结构 !== SCHEMA_EXPORT_VERSION) return { ok: false, error: `不支持的结构导出版本：${raw.gvu结构}` };
      const problem = checkId(raw.id);
      if (problem) return { ok: false, error: `来源 ID 有误：${problem}` };
      if (!isPlainObject(raw.结构)) return { ok: false, error: "导出格式的“结构”应为 JSON 对象" };
      if (typeof raw.初始变量 !== "string") return { ok: false, error: "导出格式的“初始变量”应为字符串" };
      structureText2 = JSON.stringify(raw.结构, null, 2);
      initTexts = [raw.初始变量];
      sourceId = raw.id;
    }
  } catch (error) {
    return { ok: false, error: `无法读取粘贴的 JSON：${error.message}` };
  }
  const checked = check(currentId, structureText2, initTexts);
  return checked.ok ? { ok: true, structureText: structureText2, initTexts, sourceId } : checked;
}
function saveAsAction(current2, target2, exists) {
  if (target2.worldbook === current2.worldbook && target2.id === current2.id) return "save";
  return exists ? "overwrite" : "create";
}
function leafSources(node, path2 = "", found = /* @__PURE__ */ new Map()) {
  if (node.kind === "leaf") found.set(path2 || "/", formatLeaf(node));
  else if (node.kind === "dynamic") leafSources(node.item, `${path2}/*`, found);
  else for (const [key, child] of Object.entries(node.children)) leafSources(child, `${path2}/${escapeSegment(key)}`, found);
  return found;
}
function structureChanges(before, after) {
  const next = leafSources(after);
  return [...leafSources(before)].filter(([path2, source]) => next.get(path2) !== source).map(([path2]) => path2);
}
function mergeData(base, extra) {
  if (!isPlainObject(base) || !isPlainObject(extra)) return extra;
  const keys = /* @__PURE__ */ new Set([...Object.keys(base), ...Object.keys(extra)]);
  return Object.fromEntries(
    [...keys].map((key) => {
      if (!Object.hasOwn(extra, key)) return [key, base[key]];
      return [key, Object.hasOwn(base, key) ? mergeData(base[key], extra[key]) : extra[key]];
    })
  );
}
function parseInitVar(schema, texts, readInit) {
  let merged = {};
  for (const text of [texts ?? []].flat()) {
    if (String(text).trim() === "") continue;
    let raw;
    try {
      raw = readInit(stripCodeFence(String(text)));
    } catch (error) {
      return { ok: false, error: `无法解析：${error.message}` };
    }
    if (!isPlainObject(raw)) return { ok: false, error: "应为对象" };
    merged = mergeData(merged, raw);
  }
  return normalizeValue(schema, merged);
}
function decodePointer(path2) {
  return path2.split("/").slice(1).map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
}
function resolvePath(schema, segments) {
  let node = schema;
  let parentKind = null;
  let arrayLeaf = null;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (node.kind === "branch") {
      if (!Object.hasOwn(node.children, segment)) return { error: "路径不在结构中" };
      node = node.children[segment];
      parentKind = "branch";
    } else if (node.kind === "dynamic") {
      const problem = checkName(segment);
      if (problem) return { error: problem };
      node = node.item;
      parentKind = "dynamic";
    } else if (node.type === "str[]" && index === segments.length - 1 && /^(?:-|\d+)$/.test(segment)) {
      arrayLeaf = node;
      node = { kind: "element" };
      parentKind = "array";
    } else {
      return { error: "路径不在结构中" };
    }
  }
  return { node, parentKind, arrayLeaf };
}
var isRemovable = (target2) => target2.parentKind === "dynamic" || target2.parentKind === "array";
function checkWrite(target2, op, path2, value) {
  if (target2.node.kind === "element") {
    if (typeof value !== "string") return { error: "数组元素应为字符串" };
    return { steps: [{ op, path: path2, value }], arrayLeaf: target2.arrayLeaf, ignored: [] };
  }
  const ignored = [];
  const normalized = lenientValue(target2.node, value, path2, ignored);
  if (!normalized.ok) return { error: normalized.error };
  return { steps: [{ op, path: path2, value: normalized.value }], ignored };
}
function checkOperation(schema, operation, data) {
  if (!isPlainObject(operation)) return { error: "指令应为对象" };
  if (!SUPPORTED_OPS.has(operation.op)) return { error: `不支持的操作“${operation.op}”` };
  if (typeof operation.path !== "string" || !operation.path.startsWith("/")) return { error: "路径应以 / 开头" };
  const segments = decodePointer(operation.path);
  const target2 = resolvePath(schema, segments);
  if (target2.error) return { error: target2.error };
  if (operation.op === "remove") {
    if (!isRemovable(target2)) return { error: "固定枝和固定叶不能删除" };
    if (valueAt(data, segments) === void 0) return { error: "要删除的数据不存在" };
    return { steps: [{ op: "remove", path: operation.path }], segments, operation: { op: "remove", path: operation.path } };
  }
  if (operation.op === "move") {
    if (typeof operation.from !== "string" || !operation.from.startsWith("/")) return { error: "from 应以 / 开头" };
    const fromSegments = decodePointer(operation.from);
    const source = resolvePath(schema, fromSegments);
    if (source.error) return { error: `from：${source.error}` };
    if (!isRemovable(source)) return { error: "只能移动动态枝的成员和数组元素" };
    const value2 = valueAt(data, fromSegments);
    if (value2 === void 0) return { error: "from 处没有数据" };
    const parentProblem = missingParent(segments, data);
    if (parentProblem) return { error: parentProblem };
    const indexProblem = arrayIndexProblem(target2, segments, data, sameParent(fromSegments, segments) ? 1 : 0);
    if (indexProblem) return { error: indexProblem };
    const write3 = checkWrite(target2, "add", operation.path, value2);
    if (write3.error) return write3;
    return { ...write3, steps: [{ op: "remove", path: operation.from }, ...write3.steps], segments, operation: { op: "move", from: operation.from, path: operation.path } };
  }
  if (!Object.hasOwn(operation, "value")) return { error: "缺少 value" };
  let { op, value } = operation;
  if (op === "insert") op = "add";
  if (op === "delta") {
    const current2 = valueAt(data, segments);
    const amount = coerceLeaf({ type: "num" }, value);
    if (target2.node.kind !== "leaf" || !["int", "num"].includes(target2.node.type)) return { error: "delta 只能用于数值" };
    if (typeof current2 !== "number") return { error: "要累加的数据不存在" };
    if (typeof amount !== "number") return { error: "delta 的 value 应为数值" };
    [op, value] = ["replace", Number((current2 + amount).toPrecision(12))];
  }
  if (op === "replace" && valueAt(data, segments) === void 0) return { error: "要替换的数据不存在" };
  if (op === "add") {
    const parentProblem = missingParent(segments, data);
    if (parentProblem) return { error: parentProblem };
    const indexProblem = arrayIndexProblem(target2, segments, data);
    if (indexProblem) return { error: indexProblem };
  }
  const write2 = checkWrite(target2, op, operation.path, value);
  if (write2.error) return write2;
  return { ...write2, segments, operation: write2.steps[0] };
}
function missingParent(segments, data) {
  const parent = segments.slice(0, -1);
  if (valueAt(data, parent) !== void 0) return null;
  return `上级 /${parent.map(escapeSegment).join("/")} 不存在`;
}
function arrayIndexProblem(target2, segments, data, removed = 0) {
  if (target2.parentKind !== "array" || segments.at(-1) === "-") return null;
  const array = valueAt(data, segments.slice(0, -1));
  return Number(segments.at(-1)) > (array?.length ?? 0) - removed ? "数组下标超出范围" : null;
}
var sameParent = (from, to) => from.length === to.length && from.slice(0, -1).every((segment, index) => segment === to[index]);
function valueAt(data, segments) {
  return segments.reduce(
    (current2, segment) => current2 !== null && typeof current2 === "object" && Object.hasOwn(current2, segment) ? current2[segment] : void 0,
    data
  );
}
function applyPatch2(schema, data, operations) {
  if (!Array.isArray(operations)) {
    return { data, applied: [], rejected: [{ operation: operations, reason: "指令列表应为数组" }], ignored: [] };
  }
  let current2 = data;
  const applied = [];
  const rejected = [];
  const ignored = [];
  for (const operation of operations) {
    const checked = checkOperation(schema, operation, current2);
    if (checked.error) {
      rejected.push({ operation, reason: checked.error });
      continue;
    }
    let next;
    try {
      next = checked.steps.reduce((document2, step) => jsonpatch.applyOperation(document2, step, true, false).newDocument, current2);
    } catch (error) {
      rejected.push({ operation, reason: String(error.message).split("\n")[0] });
      continue;
    }
    if (checked.arrayLeaf?.maxItems !== void 0) {
      const array = valueAt(next, checked.segments.slice(0, -1));
      if (array.length > checked.arrayLeaf.maxItems) {
        rejected.push({ operation, reason: `项数不能超过 ${checked.arrayLeaf.maxItems}` });
        continue;
      }
    }
    current2 = next;
    applied.push(checked.operation);
    ignored.push(...(checked.ignored ?? []).map((reason) => ({ operation, reason })));
  }
  return { data: current2, applied, rejected, ignored };
}
var STATUS_PLACEHOLDER = /\n*<GlobalStatusPlaceHolderImpl_[a-z][a-z0-9_]{0,31}\/>/g;
var statusPlaceholder = (id) => `<GlobalStatusPlaceHolderImpl_${id}/>`;
var stripStatusPlaceholders = (text) => text.replace(STATUS_PLACEHOLDER, "");
function withStatusPlaceholders(text, ids) {
  const body = stripStatusPlaceholders(text);
  return ids.length === 0 ? body : `${body}

${ids.map(statusPlaceholder).join("\n")}`;
}
function stripCodeFence(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1] : trimmed;
}
function readEscapedJson(text) {
  if (!text.includes('\\"')) return void 0;
  const body = text.trim().replace(/[\u0000-\u001f]/g, (char) => JSON.stringify(char).slice(1, -1));
  try {
    return JSON.parse(JSON.parse(`"${body}"`));
  } catch {
    return void 0;
  }
}
var NESTED_ERROR = "更新块嵌套或交叉，已忽略";
var OPEN_ANALYSIS_ERROR = "<analysis> 未闭合，已忽略";
var IN_OPEN_ANALYSIS_ERROR = "位于未闭合的 <analysis> 中，已忽略";
var BLOCK_TAG = /<\/?GlobalUpdateVariable_[a-z][a-z0-9_]{0,31}>/i;
var ANALYSIS_TAGS = /<(\/?)analysis>/gi;
function analysisCloseAfter(source, from) {
  let depth = 0;
  for (const match of source.slice(from).matchAll(ANALYSIS_TAGS)) {
    if (match[1] !== "/") depth += 1;
    else if (depth > 0) depth -= 1;
    else return from + match.index;
  }
  return -1;
}
function analysisRanges(text) {
  const ranges = [];
  let depth = 0;
  let open2 = 0;
  for (const match of text.matchAll(ANALYSIS_TAGS)) {
    if (match[1] !== "/") {
      if (depth === 0) open2 = match.index;
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0) ranges.push([open2, match.index + match[0].length]);
    }
  }
  return ranges;
}
function stripAnalysis(text) {
  let kept = "";
  let last = 0;
  for (const [from, to] of analysisRanges(text)) {
    kept += text.slice(last, from);
    last = to;
  }
  return kept + text.slice(last);
}
var withNested = (blocks) => blocks.flatMap((block) => [block, ...withNested(block.nested)]);
function readBlock(source, block, readPatch) {
  const result = {
    id: block.id,
    start: block.start,
    end: block.end,
    operations: null,
    error: block.error
  };
  if (result.error) return result;
  const body = stripAnalysis(source.slice(block.bodyStart, block.bodyEnd));
  if (ANALYSIS_TAG.test(body)) return { ...result, error: OPEN_ANALYSIS_ERROR };
  if (BLOCK_TAG.test(body)) return { ...result, error: NESTED_ERROR };
  const patches = [...body.matchAll(PATCH_PATTERN)];
  if (patches.length === 0) return { ...result, error: "缺少 <GVUJSONPatch>" };
  if (patches.length > 1) return { ...result, error: "有多个 <GVUJSONPatch>，无法判断以哪个为准" };
  try {
    return { ...result, operations: readPatch(stripCodeFence(patches[0][1])) };
  } catch (error) {
    return { ...result, error: `GVUJSONPatch 无法解析：${error.message}` };
  }
}
function extractBlocks(text, readPatch = JSON.parse) {
  const source = String(text ?? "");
  const stack2 = [];
  const topLevel = [];
  const adopt = (blocks) => (stack2.length > 0 ? stack2.at(-1).inner : topLevel).push(...blocks);
  let ambiguousUntil = -1;
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const token = { closing: match[1] === "/", id: match[2]?.toLowerCase() ?? null, start: match.index, end: match.index + match[0].length, inner: [] };
    if (!token.closing) {
      if (token.id !== null || stack2.some((element) => element.id !== null)) stack2.push(token);
      continue;
    }
    const floor = token.id === null ? 0 : stack2.findLastIndex((element) => element.id === null) + 1;
    let index = stack2.findLastIndex((element, position) => position >= floor && element.id === token.id);
    let cut = false;
    if (index < 0 && token.id !== null) {
      const owner = stack2.slice(0, floor).findLastIndex((element) => element.id !== null);
      if (owner >= 0 && stack2[owner].id === token.id && stack2.slice(owner + 1, floor).every((element) => element.id === null) && !new RegExp(`</GlobalUpdateVariable_${token.id}>`, "i").test(source.slice(token.end))) {
        index = owner;
        cut = true;
      }
    }
    if (index < 0) continue;
    if (token.id === null) {
      stack2.splice(index);
      continue;
    }
    const opened = stack2[index];
    const unclosed = stack2.slice(index + 1);
    stack2.splice(index, cut ? Infinity : 1);
    const inner = [opened, ...unclosed].flatMap((element) => element.inner);
    for (const element of unclosed) {
      element.inner = [];
      element.broken = true;
    }
    const block = {
      id: token.id,
      start: opened.start,
      end: token.end,
      bodyStart: opened.end,
      bodyEnd: token.start,
      error: opened.start < ambiguousUntil ? IN_OPEN_ANALYSIS_ERROR : null,
      nested: inner
    };
    if (cut) {
      block.error = OPEN_ANALYSIS_ERROR;
      for (const member of withNested(inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      ambiguousUntil = Math.max(ambiguousUntil, analysisCloseAfter(source, token.end));
    } else if (opened.broken || unclosed.length > 0 || inner.length > 0) {
      for (const member of withNested([block])) member.error = NESTED_ERROR;
    }
    (index > 0 ? stack2[index - 1].inner : topLevel).push(block);
  }
  while (stack2.length > 0) {
    const element = stack2.pop();
    const owner = stack2.at(-1);
    const mentioned = element.id === null && Boolean(owner?.id) && source.slice(owner.end, element.start).trim() !== "";
    if (element.id === null && !mentioned) {
      for (const member of withNested(element.inner)) member.error ??= IN_OPEN_ANALYSIS_ERROR;
      if (owner?.id) {
        const cut = { id: owner.id, start: owner.start, end: source.length, error: OPEN_ANALYSIS_ERROR, nested: [] };
        stack2.pop();
        adopt([cut, ...owner.inner]);
      }
    }
    adopt(element.inner);
  }
  return withNested(topLevel).sort((a4, b) => a4.start - b.start).map((block) => readBlock(source, block, readPatch));
}
function settleBlocks(decl, baseData, blocks) {
  let data = baseData;
  let applied = 0;
  const rejected = [];
  const ignored = [];
  for (const block of blocks) {
    if (block.id !== decl.id) continue;
    if (block.error) {
      rejected.push({ operation: null, reason: block.error });
      continue;
    }
    const result = applyPatch2(decl.schema, data, block.operations);
    data = result.data;
    applied += result.applied.length;
    rejected.push(...result.rejected);
    ignored.push(...result.ignored);
  }
  return { data, applied, rejected, ignored };
}
function escapeSegment(segment) {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
var EMPTY_DYNAMIC = /* @__PURE__ */ Symbol("空的动态枝");
function dataEntries(node, value, prefix = "") {
  if (node.kind === "leaf") return [[prefix, value]];
  if (node.kind === "dynamic") {
    const entries2 = Object.entries(value ?? {});
    if (entries2.length === 0) return [[prefix, EMPTY_DYNAMIC]];
    return entries2.flatMap(([key, member]) => dataEntries(node.item, member, `${prefix}/${escapeSegment(key)}`));
  }
  return Object.entries(node.children).flatMap(([key, child]) => dataEntries(child, value?.[key], `${prefix}/${escapeSegment(key)}`));
}
var valueText = (value) => value === EMPTY_DYNAMIC ? "{}" : JSON.stringify(value);
function renderData(node, value) {
  return dataEntries(node, value).map(([path2, leaf]) => `${path2}: ${valueText(leaf)}`);
}
function sameData(a4, b) {
  if (a4 === b) return true;
  if (Array.isArray(a4) || Array.isArray(b)) return Array.isArray(a4) && Array.isArray(b) && a4.length === b.length && a4.every((item, index) => sameData(item, b[index]));
  if (!isPlainObject(a4) || !isPlainObject(b)) return false;
  const keys = Object.keys(a4);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameData(a4[key], b[key]));
}
var leafError = (leaf, value) => leafProblem(leaf, coerceLeaf(leaf, value));
function diffData(schema, base, desired, origins = {}) {
  const out = { remove: [], move: [], add: [], replace: [] };
  diffNode(schema, base, desired, origins, "", "", out);
  return [...out.remove, ...out.move, ...out.add, ...out.replace];
}
function diffNode(node, base, desired, origins, from, to, out) {
  if (node.kind === "leaf") {
    if (!sameData(base, desired)) out.replace.push({ op: "replace", path: to, value: desired, old: base });
    return;
  }
  if (node.kind === "branch") {
    for (const [key, child] of Object.entries(node.children)) {
      diffNode(child, base[key], desired[key], origins, `${from}/${escapeSegment(key)}`, `${to}/${escapeSegment(key)}`, out);
    }
    return;
  }
  const renamed = origins[to] ?? {};
  const originOf2 = (name) => Object.hasOwn(renamed, name) ? renamed[name] : name;
  const names = Object.keys(desired);
  const claimed = new Set(names.map(originOf2).filter((origin) => origin !== null && Object.hasOwn(base, origin)));
  for (const old of Object.keys(base)) if (!claimed.has(old)) out.remove.push({ op: "remove", path: `${from}/${escapeSegment(old)}` });
  for (const name of names) {
    const origin = originOf2(name);
    const known = origin !== null && Object.hasOwn(base, origin);
    if (!known || origin !== name && claimed.has(name)) {
      if (known) out.remove.push({ op: "remove", path: `${from}/${escapeSegment(origin)}` });
      out.add.push({ op: "add", path: `${to}/${escapeSegment(name)}`, value: desired[name] });
      continue;
    }
    if (origin !== name) out.move.push({ op: "move", from: `${to}/${escapeSegment(origin)}`, path: `${to}/${escapeSegment(name)}` });
    diffNode(node.item, base[origin], desired[name], origins, `${from}/${escapeSegment(origin)}`, `${to}/${escapeSegment(name)}`, out);
  }
}
var STATUS_PLACEHOLDER_ID = /<GlobalStatusPlaceHolderImpl_([a-z][a-z0-9_]{0,31})\/>/g;
var lastSettlingBlock = (blocks, id) => blocks.findLast((block) => block.id === id && !block.error);
function patchText(ops) {
  if (ops.length === 0) return "<GVUJSONPatch>\n[]\n</GVUJSONPatch>";
  const lines = ops.map((op) => "  " + JSON.stringify(op).replaceAll("<", "\\u003c"));
  return `<GVUJSONPatch>
[
${lines.join(",\n")}
]
</GVUJSONPatch>`;
}
function replaceBlockPatch(blockText, replacement) {
  const analyses = analysisRanges(blockText);
  const patches = [...blockText.matchAll(PATCH_PATTERN)].filter((match) => !analyses.some(([from, to]) => match.index >= from && match.index < to));
  if (patches.length !== 1) throw new Error("无法定位更新块中的 GVUJSONPatch");
  const [patch] = patches;
  return blockText.slice(0, patch.index) + replacement + blockText.slice(patch.index + patch[0].length);
}
function withEditedPatch(text, id, ops, readPatch = JSON.parse) {
  const source = String(text ?? "");
  const target2 = lastSettlingBlock(extractBlocks(source, readPatch), id);
  if (target2) return source.slice(0, target2.start) + replaceBlockPatch(source.slice(target2.start, target2.end), patchText(ops)) + source.slice(target2.end);
  if (ops.length === 0) return source;
  const placeholders = [...source.matchAll(STATUS_PLACEHOLDER_ID)].map((match) => match[1]);
  const body = `${stripStatusPlaceholders(source).trimEnd()}

<GlobalUpdateVariable_${id}>
${patchText(ops)}
</GlobalUpdateVariable_${id}>`;
  return withStatusPlaceholders(body, placeholders);
}
function withParsedBlocks(text, parsed) {
  const source = String(text ?? "");
  const placeholders = [...source.matchAll(STATUS_PLACEHOLDER_ID)].map((match) => match[1]);
  const body = stripStatusPlaceholders(source);
  let kept = "";
  let position = 0;
  for (const block of extractBlocks(body)) {
    if (!parsed.has(block.id) || block.start < position) continue;
    kept += body.slice(position, block.start);
    position = block.end;
  }
  kept += body.slice(position);
  return withStatusPlaceholders([kept.trimEnd(), ...parsed.values()].join("\n\n"), placeholders);
}
function editPatch(decl, parentData, text, desired, { origins, readPatch = JSON.parse } = {}) {
  const blocks = extractBlocks(String(text ?? ""), readPatch);
  const target2 = lastSettlingBlock(blocks, decl.id);
  const base = settleBlocks(decl, parentData, blocks.filter((block) => block !== target2)).data;
  const result = applyPatch2(decl.schema, base, diffData(decl.schema, base, desired, origins));
  return { ops: result.applied, data: result.data, rejected: result.rejected, adjusted: !sameData(result.data, desired) };
}
function swipeVariables(message) {
  const all = message?.variables;
  if (typeof all !== "object" || all === null) return [];
  return Object.entries(all).filter(([key, value]) => /^\d+$/.test(key) && typeof value === "object" && value !== null).map(([, value]) => value);
}
function registeredIdsOf(variables) {
  const registry = variables[REGISTRY_KEY];
  return typeof registry === "object" && registry !== null ? Object.keys(registry).filter((id) => checkId(id) === null) : [];
}
function countRegisteredIds(chat) {
  const counts = /* @__PURE__ */ new Map();
  for (const message of chat) {
    const ids = new Set(swipeVariables(message).flatMap(registeredIdsOf));
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
function clearRegisteredIds(chat, requested, until = chat.length, onClear) {
  const ids = requested?.filter((id) => checkId(id) === null);
  let changed = 0;
  for (const message of chat.slice(0, until)) {
    for (const variables of swipeVariables(message)) {
      const registry = variables[REGISTRY_KEY];
      const targets = (ids ?? registeredIdsOf(variables)).filter((id) => typeof registry === "object" && registry !== null && Object.hasOwn(registry, id));
      if (targets.length === 0) continue;
      onClear?.(message, targets);
      for (const id of targets) {
        delete variables[id];
        delete registry[id];
      }
      if (Object.keys(registry).length === 0) delete variables[REGISTRY_KEY];
      changed += 1;
    }
  }
  return changed;
}

// src/runtime/floors.js
function readJsonOrYaml(text) {
  try {
    return JSON.parse(text);
  } catch (jsonError) {
    const escaped = readEscapedJson(text);
    if (escaped !== void 0) return escaped;
    try {
      return globalThis.YAML.parse(text);
    } catch {
      throw jsonError;
    }
  }
}
var blocksIn = (text) => extractBlocks(text, readJsonOrYaml);
function readFloorVariables(messageId) {
  const cache = state.floorCache;
  if (cache?.has(messageId)) return cache.get(messageId);
  const variables = getVariables({ type: "message", message_id: messageId });
  cache?.set(messageId, variables);
  return variables;
}
function withFloorCache(run) {
  if (state.floorCache) return run();
  state.floorCache = /* @__PURE__ */ new Map();
  try {
    return run();
  } finally {
    state.floorCache = null;
  }
}
function isToolFloor(id) {
  if (!isTauriTavern()) return false;
  const message = tavern().chat[id];
  if (message?.role === "tool") return true;
  if (!message?.tool_calls?.length) return false;
  const text = message.mes?.trim();
  return (!text || text === "...") && !message.extra?.reasoning?.trim() && !message.extra?.media?.length;
}
function isAssistantFloor(messageId) {
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId() || isToolFloor(messageId)) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === "assistant" ? message : null;
}
function latestAssistantFloor() {
  for (let floor = lastMessageId(); floor >= 0; floor -= 1) if (isAssistantFloor(floor)) return floor;
  return -1;
}
var isEditingFloor = (floor) => $(`#chat .mes[mesid="${floor}"] #curEditTextarea`).length > 0;
function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
}
function findParentRecord(id, beforeFloor) {
  let userFloorRecord = null;
  for (let floor = beforeFloor - 1; floor >= 0; floor -= 1) {
    if (isToolFloor(floor)) continue;
    const record2 = ownRecord(readFloorVariables(floor), id);
    if (!record2) continue;
    if (isAssistantFloor(floor)) return { ...record2, floor };
    userFloorRecord ??= { ...record2, floor };
  }
  return userFloorRecord;
}
function isForeignKey(variables, id) {
  return Object.hasOwn(variables, id) && !(variables[REGISTRY_KEY] && Object.hasOwn(variables[REGISTRY_KEY], id));
}
function isForeignAt(floor, id) {
  for (let index = floor; index >= 0; index -= 1) {
    const variables = readFloorVariables(index);
    if (Object.hasOwn(variables, id)) return isForeignKey(variables, id);
  }
  return false;
}
function parentBase(decl, floor) {
  const parent = findParentRecord(decl.id, floor);
  let data = parent ? conformData(decl.schema, parent.data, decl.defaultData) : structuredClone(decl.defaultData);
  for (let index = parent ? parent.floor + 1 : 0; index < floor; index += 1) {
    const message = isAssistantFloor(index);
    if (!message) continue;
    if (parent && !state.clearedIds.get(tavern().chat[index])?.has(decl.id) && !message.message.includes(statusPlaceholder(decl.id))) continue;
    data = settleBlocks(decl, data, blocksIn(message.message)).data;
  }
  return data;
}
function writeRecords(floor, updates) {
  if (updates.length === 0) return false;
  const before = readFloorVariables(floor);
  const changed = updates.some(({ id, data }) => !sameData(ownRecord(before, id)?.data, data));
  updateVariablesWith(
    (variables) => {
      const registry = { ...variables[REGISTRY_KEY] ?? {} };
      for (const { id, data } of updates) {
        variables[id] = data;
        registry[id] = { 协议: PROTOCOL_VERSION };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: "message", message_id: floor }
  );
  state.floorCache?.delete(floor);
  return changed;
}
function resetToParent(floor, active) {
  writeRecords(floor, [...active.values()].map((decl) => ({ id: decl.id, data: parentBase(decl, floor) })));
}
function macroFloor(floor) {
  const { chat } = tavern();
  const variablesAt = (index) => chat[index].variables?.[chat[index].swipe_id ?? 0];
  while (floor >= 0 && (typeof variablesAt(floor) !== "object" || variablesAt(floor) === null)) floor -= 1;
  return floor;
}
function carryToMacroFloor(from, active) {
  const floor = macroFloor(from);
  if (floor < 0 || isToolFloor(floor)) return;
  const settled = isAssistantFloor(floor) ? readFloorVariables(floor) : {};
  const due = [...active.values()].filter((decl) => !ownRecord(settled, decl.id) && !isForeignAt(floor, decl.id));
  writeRecords(floor, due.map((decl) => ({ id: decl.id, data: parentBase(decl, floor + 1) })));
}
function refreshCopies(floor) {
  if (isToolFloor(floor)) return;
  const variables = readFloorVariables(floor);
  const updates = [...state.decls.values()].filter((decl) => ownRecord(variables, decl.id)).map((decl) => [decl.id, parentBase(decl, floor)]);
  if (updates.length === 0) return;
  updateVariablesWith(
    (current2) => {
      for (const [id, data] of updates) current2[id] = data;
      return current2;
    },
    { type: "message", message_id: floor }
  );
  state.floorCache?.delete(floor);
}
function initializeMissing(decls, floor) {
  while (floor >= 0 && isToolFloor(floor)) floor -= 1;
  if (floor < 0 || floor > lastMessageId() || decls.size === 0) return [];
  const missing = withFloorCache(
    () => [...decls.values()].filter((decl) => !isForeignAt(floor, decl.id) && !findParentRecord(decl.id, floor + 1))
  );
  if (missing.length === 0) return [];
  const text = isAssistantFloor(floor)?.message;
  const blocks = text === void 0 ? [] : blocksIn(text);
  const updates = withFloorCache(
    () => missing.map((decl) => {
      return { id: decl.id, data: settleBlocks(decl, parentBase(decl, floor), blocks).data };
    })
  );
  const changed = writeRecords(floor, updates);
  if (text !== void 0 && !isGenerating()) placeStatusPlaceholders(floor, { dataChanged: changed });
  return updates.map((update) => update.id);
}
function placeStatusPlaceholders(messageId, { ids, batch, dataChanged = false } = {}) {
  if (messageId === 0) return;
  const message = isAssistantFloor(messageId);
  if (!message || stripStatusPlaceholders(message.message).trim() === "") return;
  const next = withStatusPlaceholders(message.message, ids ?? registeredIdsOf(readFloorVariables(messageId)));
  const stale = dataChanged && !isEditingFloor(messageId) && retrieveDisplayedMessage(messageId).length > 0;
  if (next === message.message && !stale) return;
  const update = { message_id: messageId, message: next };
  if (batch) {
    batch.push(update);
    return;
  }
  setChatMessages([update], { refresh: "affected" }).catch((error) => {
    logError(`第 ${messageId} 楼刷新状态栏失败`, error);
    notifier.error(`第 ${messageId} 楼的状态栏刷新失败`, "GVU");
  });
}
function activeDecls(decls, foreignFloor) {
  const active = /* @__PURE__ */ new Map();
  for (const decl of decls.values()) {
    if (isForeignAt(foreignFloor, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书“${decl.worldbook}”未加载`]);
      continue;
    }
    active.set(decl.id, decl);
  }
  return active;
}
function settleFloor(messageId, decls, batch) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return true;
  const blocks = blocksIn(message.message);
  const updates = [];
  let complete = true;
  for (const decl of decls.values()) {
    if (isForeignAt(messageId, decl.id)) {
      complete = false;
      continue;
    }
    const result = settleBlocks(decl, parentBase(decl, messageId), blocks);
    reportRejections(decl.id, messageId, result.rejected);
    for (const { operation, reason } of result.ignored) logWarn(`${decl.id} 第 ${messageId} 楼的写入值有部分被忽略：${reason}`, operation);
    updates.push({ id: decl.id, data: result.data });
  }
  if (updates.length === 0) return complete;
  const dataChanged = writeRecords(messageId, updates);
  placeStatusPlaceholders(messageId, { batch, dataChanged });
  return complete;
}

// src/runtime/display.js
var DISPLAY_CLASS = "gvu-data";
var STYLE_ID = "gvu-style";
var DISPLAY_SETTING_KEY = "gvu_show_data";
function ensureStyle() {
  if ($(`#${STYLE_ID}`).length > 0) return;
  $("head").append(
    $("<style>", { id: STYLE_ID }).text(`
.${DISPLAY_CLASS} { margin-top: 6px; font-size: 0.85em; opacity: 0.85; }
.${DISPLAY_CLASS} summary { cursor: pointer; user-select: none; }
.${DISPLAY_CLASS} pre { margin: 4px 0 0; white-space: pre-wrap; word-break: break-all; font-size: 0.95em; }
`)
  );
}
function renderDisplay(messageId) {
  const container = retrieveDisplayedMessage(messageId);
  if (container.length === 0) return;
  container.siblings(`.${DISPLAY_CLASS}`).remove();
  if (!isDataDisplayOn() || !isAssistantFloor(messageId) || state.declsChat !== currentChatKey()) return;
  const variables = readFloorVariables(messageId);
  const sections = [];
  for (const decl of state.decls.values()) {
    const record2 = ownRecord(variables, decl.id);
    if (record2) sections.push([`[${decl.id}]`, ...renderData(decl.schema, record2.data)].join("\n"));
  }
  if (sections.length === 0) return;
  ensureStyle();
  const details = $("<details>", { class: DISPLAY_CLASS }).append($("<summary>").text("GVU")).append($("<pre>").text(sections.join("\n\n")));
  container.after(details);
}
var isDataDisplayOn = () => getVariables({ type: "script" })?.[DISPLAY_SETTING_KEY] === true;
function setDataDisplay(on) {
  updateVariablesWith(
    (variables) => {
      variables[DISPLAY_SETTING_KEY] = on;
      return variables;
    },
    { type: "script" }
  );
  renderAllDisplays();
}
var displayObserver;
function stopWatchingDisplays() {
  displayObserver?.disconnect();
  displayObserver = null;
}
function watchMountedDisplays() {
  stopWatchingDisplays();
  if (!usesManagedChat() || !isDataDisplayOn()) return;
  const chat = hostWindow.document.getElementById("chat");
  if (!chat) return;
  displayObserver = new hostWindow.MutationObserver(guarded("显示历史楼层数据", (records) => {
    const added = /* @__PURE__ */ new Set();
    for (const record2 of records) {
      for (const node of record2.addedNodes) {
        if (node.parentNode !== chat || !node.matches?.(".mes[mesid]")) continue;
        const id = Number(node.getAttribute("mesid"));
        if (Number.isInteger(id) && id >= 0 && id <= lastMessageId()) added.add(id);
      }
    }
    for (const id of added) renderDisplay(id);
  }));
  displayObserver.observe(chat, { childList: true });
}
if (usesManagedChat()) window.addEventListener("pagehide", stopWatchingDisplays, { once: true });
function renderAllDisplays() {
  watchMountedDisplays();
  $("#chat > .mes").each((_index, element) => {
    const messageId = Number($(element).attr("mesid"));
    if (Number.isInteger(messageId)) renderDisplay(messageId);
  });
}

// src/runtime/declarations.js
var readInitVar = (text) => globalThis.YAML.parse(substitudeMacros(text));
var sameList = (a4, b) => JSON.stringify(a4) === JSON.stringify(b);
var activeWorldbookNames = () => [...new Set(getGlobalWorldbookNames())];
function availableBooks() {
  const known = new Set(getWorldbookNames());
  return activeWorldbookNames().filter((name) => known.has(name));
}
var mountedWorldbooks = () => activeWorldbookNames().map((name) => ({ name }));
var entryInfo = (entry) => ({ uid: entry.uid, comment: entry.name, content: entry.content });
async function scanWorldbooks({ quiet = false } = {}) {
  const seq = quiet ? state.scanSeq : ++state.scanSeq;
  const chatKey = currentChatKey();
  const decls = /* @__PURE__ */ new Map();
  const mentioned = /* @__PURE__ */ new Set();
  const problems = [];
  const failed = [];
  const declared = [];
  const names = availableBooks();
  const version = worldbookRevision;
  for (const name of names) {
    let entries2;
    try {
      entries2 = await getWorldbook(name);
    } catch (error) {
      failed.push(name);
      problems.push(`读取世界书“${name}”失败：${error.message}`);
      continue;
    }
    const split = entries2.some((entry) => entry.enabled !== false && hasUpdateTag(entry.name));
    const inits = /* @__PURE__ */ new Map();
    for (const entry of entries2) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind === "init") inits.set(matched.id, [...inits.get(matched.id) ?? [], entry]);
    }
    for (const entry of entries2) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== "structure") continue;
      mentioned.add(matched.id);
      const initEntries = inits.get(matched.id) ?? [];
      const item = { id: matched.id, worldbook: name, structure: entryInfo(entry), inits: initEntries.map(entryInfo), error: null, shadowedBy: null };
      declared.push(item);
      const result = parseStructureEntry(entry.content, matched.id, initEntries.length > 0 ? initEntries.map((init) => init.content) : null, readInitVar);
      if (!result.ok) {
        item.error = result.error;
        problems.push(`世界书“${name}”的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        item.shadowedBy = existing.worldbook;
        problems.push(`ID ${result.decl.id} 同时由“${existing.worldbook}”和“${name}”声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name, split });
    }
  }
  if (seq === state.scanSeq && currentChatKey() === chatKey) {
    report(problems);
    state.decls = decls;
    state.declsChat = chatKey;
    state.scannedBooks = names;
    state.scannedVersion = version;
  }
  return { decls, mentioned, problems, failed, seq, declared };
}
async function rescanIdle() {
  assertIdle();
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重试");
  assertIdle();
  return chatKey;
}
async function refreshDataDeclarations(chatKey) {
  const changed = () => state.scannedVersion !== worldbookRevision || !sameList(state.scannedBooks, availableBooks());
  if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新打开");
  if (state.declsChat !== chatKey || changed()) await scanWorldbooks({ quiet: true });
  if (currentChatKey() !== chatKey || state.declsChat !== chatKey || changed()) throw new Error("聊天或世界书已变化，请重新读取");
}
async function readSchemaPage() {
  const { declared, failed } = await scanWorldbooks({ quiet: true });
  return { items: declared, failed };
}
var checkDeclaration = (id, structureText2, initTexts) => parseStructureEntry(structureText2, id, initTexts.length > 0 ? initTexts : null, readInitVar);

// src/runtime/recheck.js
var TOUCHED_POLL_MS = 1e3;
function ensureFloorConsistent(messageId) {
  return withFloorCache(() => {
    if (!isAssistantFloor(messageId) || state.decls.size === 0 || state.declsChat !== currentChatKey()) return false;
    const variables = readFloorVariables(messageId);
    const message = tavern().chat[messageId];
    const shifted = (message.swipe_id ?? 0) >= (state.shiftedFrom.get(message) ?? Infinity);
    const due = new Map([...state.decls].filter(([id]) => {
      if (isForeignAt(messageId, id)) return false;
      return shifted && ownRecord(variables, id) || findParentRecord(id, messageId) || hasBlocksThrough(id, messageId);
    }));
    if (due.size === 0) return false;
    const before = Object.fromEntries([...due.keys()].map((id) => [id, JSON.stringify(variables[id])]));
    settleFloor(messageId, due);
    const after = readFloorVariables(messageId);
    return [...due.keys()].some((id) => JSON.stringify(after[id]) !== before[id]);
  });
}
function hasBlocksThrough(id, floor) {
  for (let index = floor; index >= 0; index -= 1) {
    const message = isAssistantFloor(index);
    if (message && blocksIn(message.message).some((block) => block.id === id)) return true;
  }
  return false;
}
function warnIfLaterFloorsDepend(messageId) {
  for (let floor = messageId + 1; floor <= lastMessageId(); floor += 1) {
    const variables = readFloorVariables(floor);
    if ([...state.decls.keys()].some((id) => ownRecord(variables, id))) {
      notifier.info(`第 ${messageId} 楼的 GVU 数据已按正文重新计算，之后楼层仍基于修改前的值；如需同步后续楼层，请使用“重演楼层”`, "GVU");
      return;
    }
  }
}
function watchTouched() {
  if (state.touchedTimer) return;
  state.touchedTimer = setInterval(() => {
    if (state.touched.size === 0) {
      clearInterval(state.touchedTimer);
      state.touchedTimer = null;
      return;
    }
    if (!isGenerating()) guarded("重算楼层", processTouched)();
  }, TOUCHED_POLL_MS);
  state.touchedTimer.unref?.();
}
var isPendingSwipe = (message) => Array.isArray(message?.swipes) && (message.swipe_id ?? 0) >= message.swipes.length;
function recheckFloor(messageId) {
  if (isPendingSwipe(tavern().chat[messageId])) return;
  if (isGenerating() || state.declsChat !== currentChatKey()) {
    const message = tavern().chat[messageId];
    if (!message) return;
    state.touched.set(message, currentChatKey());
    watchTouched();
    return;
  }
  if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
  renderDisplay(messageId);
}
function processTouched() {
  const chatKey = currentChatKey();
  if (state.declsChat !== chatKey) return;
  for (const [message, touchedChat] of state.touched) {
    state.touched.delete(message);
    if (touchedChat !== chatKey) continue;
    const index = tavern().chat.indexOf(message);
    if (index < 0) continue;
    if (ensureFloorConsistent(index)) warnIfLaterFloorsDepend(index);
    renderDisplay(index);
  }
}
function onMessageUpdated(id) {
  const floor = Number(id);
  const message = tavern().chat[floor];
  if (!message || isPendingSwipe(message)) return;
  const round = state.round;
  const chatKey = currentChatKey();
  if (round?.settleOnFinish && round.target === message && round.chatKey === chatKey && (state.preparedAt === 0 || !hostIsGenerating())) {
    round.settleOnFinish = false;
  }
  if (!isGenerating() && state.decls.size > 0 && state.declsChat === chatKey) {
    const ids = registeredIdsOf(readFloorVariables(floor));
    if (ids.some((id2) => state.decls.has(id2))) placeStatusPlaceholders(floor, { ids });
  }
  renderDisplay(floor);
}
var refreshChat = guarded("切换聊天", async () => {
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) return;
  if (!isGenerating()) processTouched();
  recheckFloor(lastMessageId());
  if (!isGenerating()) initializeMissing(scan.decls, lastMessageId());
  renderAllDisplays();
});

// src/extra-model.js
var SETTINGS_KEY = "gvu_extra_model";
var DEFAULTS = { enabled: false, url: "", key: "", model: "" };
var HISTORY_FLOORS = 2;
var PROVIDER_DEFAULTS = Object.fromEntries(
  ["max_tokens", "temperature", "frequency_penalty", "presence_penalty", "top_p", "top_k"].map((name) => [name, "unset"])
);
var MAX_ERROR_LENGTH = 200;
var TASK = `你的任务是更新变量，不是续写剧情，也不扮演任何角色。
上文列出的变量数据，是最后一条回复发生之前的状态。请按上文的更新条例分析最后一条回复带来的变化，并按条例规定的格式输出更新块。
条例要求更新的每个 ID 各输出一个完整的 <GlobalUpdateVariable_ID> 块，没有变化时补丁写 []。除更新块外不输出任何内容。`;
var readExtraModel = () => ({ ...DEFAULTS, ...tavern().extensionSettings?.[SETTINGS_KEY] });
function writeExtraModel(changes) {
  const context = tavern();
  context.extensionSettings[SETTINGS_KEY] = { ...readExtraModel(), ...changes };
  context.saveSettingsDebounced();
}
function customApi() {
  const { url, key, model } = readExtraModel();
  if (!url) return model ? { model } : void 0;
  if (!model) throw new Error("请先在模型解析页填写模型");
  return { ...PROVIDER_DEFAULTS, apiurl: url, key, model };
}
function errorText(error) {
  const text = String(error?.message ?? error);
  const { key } = readExtraModel();
  return (key ? text.replaceAll(key, "***") : text).slice(0, MAX_ERROR_LENGTH);
}
async function requestUpdate(generationId) {
  return await generateRaw({
    generation_id: generationId,
    user_input: "请输出更新块。",
    max_chat_history: HISTORY_FLOORS,
    custom_api: customApi(),
    ordered_prompts: [
      "persona_description",
      "char_description",
      "world_info_before",
      "world_info_after",
      "chat_history",
      { role: "system", content: TASK },
      "user_input"
    ]
  });
}
function listModels() {
  const { url, key } = readExtraModel();
  return getModelList({ apiurl: url, key });
}

// src/runtime/extra-parse.js
var PARSE_ATTEMPTS = 3;
var splitDecls = (decls) => new Map([...decls].filter(([, decl]) => decl.split));
function createParse(messageId, decls) {
  const message = tavern().chat[messageId];
  return {
    message,
    swipeId: message.swipe_id ?? 0,
    chatKey: currentChatKey(),
    decls,
    id: null,
    building: false,
    active: /* @__PURE__ */ new Set(),
    stopped: false,
    idle: false,
    updated: false,
    request: null
  };
}
function parseFloor(parse) {
  if (parse.chatKey !== currentChatKey() || (parse.message.swipe_id ?? 0) !== parse.swipeId) return -1;
  return tavern().chat.indexOf(parse.message);
}
function queueParse(messageId, decls) {
  const split = splitDecls(decls);
  const text = stripStatusPlaceholders(isAssistantFloor(messageId)?.message ?? "").trim();
  if (split.size > 0 && text !== "" && text !== "...") state.parse = createParse(messageId, split);
}
async function onReplyRendered(messageId, ...rest) {
  renderDisplay(messageId);
  if (rest.length > 0) await parseReply(messageId);
}
async function parseReply(messageId) {
  const parse = state.parse;
  if (!parse || parse.request || parse.message !== tavern().chat[messageId]) return;
  const { message } = parse;
  if (!message.swipes || message.swipes[parse.swipeId] === message.mes) await tavern().saveChat();
  await startParse(parse);
}
function startParse(parse) {
  parse.request = Promise.resolve().then(guarded("变量解析", async () => {
    let result;
    try {
      result = await runParse(parse);
    } finally {
      state.parse = null;
    }
    const { floor, missing, failure } = result;
    if (floor >= 0) renderDisplay(floor);
    if (floor < 0) notifier.warning("回复已变化，本次变量解析作废", "GVU");
    else if (parse.stopped && !parse.idle) notifier.info("已停止变量解析", "GVU");
    else if (missing.length > 0) notifier.error(`第 ${floor} 楼的 ${missing.join("、")} 未更新：${failure}`, "GVU 变量解析失败");
  }));
  return parse.request;
}
async function runParse(parse) {
  const parsed = /* @__PURE__ */ new Map();
  let failure = null;
  const start = parseFloor(parse);
  if (start >= 0) withFloorCache(() => resetToParent(start, parse.decls));
  for (let attempt2 = 0; attempt2 < PARSE_ATTEMPTS && parseFloor(parse) >= 0; attempt2 += 1) {
    parse.id = `gvu-parse-${Date.now()}-${++state.parseSeq}`;
    parse.building = true;
    parse.active = /* @__PURE__ */ new Set();
    try {
      const reply = await requestUpdate(parse.id);
      for (const block of blocksIn(reply)) {
        if (parse.decls.has(block.id) && !block.error) parsed.set(block.id, reply.slice(block.start, block.end));
      }
      failure = "模型没有返回可用的更新块";
    } catch (error) {
      if (parse.idle || parse.stopped) break;
      failure = errorText(error);
      logWarn(`变量解析请求失败（第 ${attempt2 + 1} 次）：${failure}`);
    } finally {
      parse.building = false;
    }
    if (parse.stopped || [...parse.active].every((id) => parsed.has(id))) break;
  }
  const floor = parseFloor(parse);
  if (floor < 0) return { floor, missing: [], failure };
  const updates = [];
  if (parsed.size > 0) {
    updates.push({ message_id: floor, message: withParsedBlocks(isAssistantFloor(floor).message, parsed) });
    await setChatMessages(updates, { refresh: "none" });
  }
  withFloorCache(() => settleFloor(floor, parse.decls, updates));
  if (updates.length > 0) await setChatMessages(updates, { refresh: "affected" });
  const expected = parse.active.size > 0 || parse.idle ? parse.active : new Set(parse.decls.keys());
  const missing = [...expected].filter((id) => !parsed.has(id));
  parse.updated = parsed.size > 0 && missing.length === 0;
  return { floor, missing, failure };
}
function routeEntries(lores) {
  const parsing = state.parse?.building === true;
  if (!parsing && !readExtraModel().enabled) return;
  const books = new Set([...splitDecls(parsing ? state.parse.decls : state.decls).values()].map((decl) => decl.worldbook));
  const keeps = parsing ? (entry) => books.has(entry.world) && !isPlotOnly(entry.comment) : (entry) => !books.has(entry.world) || !isUpdateOnly(entry.comment);
  for (const entries2 of Object.values(lores)) entries2.splice(0, entries2.length, ...entries2.filter(keeps));
}
function onEntriesActivated(entries2) {
  if (!state.parse?.building) return;
  const books = new Set(entries2.filter((entry) => hasUpdateTag(entry.comment)).map((entry) => entry.world));
  for (const decl of state.parse.decls.values()) if (books.has(decl.worldbook)) state.parse.active.add(decl.id);
}
function onPromptBuilt(_data, dryRun) {
  const parse = state.parse;
  if (dryRun || !parse?.building) return;
  parse.building = false;
  parse.idle = parse.active.size === 0;
  if (parse.idle) stopGenerationById(parse.id);
  else notifier.info("正在解析变量", "GVU");
}
async function parseLatest() {
  await rescanIdle();
  const floor = lastMessageId();
  if (floor < 1 || !isAssistantFloor(floor)) throw new Error("最新一楼不是 AI 回复");
  const split = splitDecls(withFloorCache(() => activeDecls(state.decls, floor)));
  if (split.size === 0) throw new Error("没有可单独解析的世界书，更新条例的标题须含 [gvu_update]");
  const parse = createParse(floor, split);
  state.parse = parse;
  await startParse(parse);
  if (parse.idle) notifier.info("本楼没有触发更新条例，变量不变", "GVU");
  else if (parse.updated) notifier.success(`已重新解析第 ${floor} 楼的变量`, "GVU");
  await tavern().saveChat();
}

// src/tidy.js
var COMMENT = /<!--[\s\S]*?-->/g;
var TAG_NAME = "[A-Za-z\\u4e00-\\u9fff][\\w\\u4e00-\\u9fff-]*";
var TAG_ATTRS = "(?:\\s[^<>\\n]*)?";
var TAG = new RegExp(`<(${TAG_NAME})${TAG_ATTRS}>[^<>\\n]+</\\1>|</?${TAG_NAME}${TAG_ATTRS}/?>`, "g");
var CODE_OR_PATCH = /(```[\s\S]*?```|(?<=<UpdateVariable>)[\s\S]*?(?=<\/UpdateVariable>)|(?<=<(?:GVU)?JSONPatch>)[\s\S]*?(?=<\/(?:GVU)?JSONPatch>))/i;
var CODE_PATCH_OR_COMMENT = new RegExp(`(${CODE_OR_PATCH.source.slice(1, -1)}|<!--[\\s\\S]*?-->)`, "i");
var HTML_TAGS = new Set(
  `a abbr audio b bdi bdo big blockquote body br button caption center cite code col colgroup dd del details dfn div dl dt
  em fieldset figcaption figure font footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label
  legend li link main mark meta nav ol optgroup option p pre progress q rp rt ruby s samp script section select small
  source span strike strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr tt u
  ul var video`.split(/\s+/)
);
function putOnOwnLine(text, pattern, protectedPattern, shouldMove = () => true) {
  const ranges = [...text.matchAll(new RegExp(protectedPattern.source, "gi"))].map((m3) => [m3.index, m3.index + m3[0].length]);
  const movable = (match, offset) => !ranges.some(([start, end]) => offset >= start && offset < end) && shouldMove(match);
  const sticky = new RegExp(pattern.source, "y");
  const startsWithTarget = (position) => {
    sticky.lastIndex = position;
    const next = sticky.exec(text);
    return next !== null && movable(next[0], position);
  };
  return text.replace(pattern, (match, ...args) => {
    const offset = args.at(-2);
    if (!movable(match, offset)) return match;
    const end = offset + match.length;
    const lineBefore = text.slice(text.lastIndexOf("\n", offset - 1) + 1, offset);
    const lineEnd = text.indexOf("\n", end);
    const lineAfter = text.slice(end, lineEnd === -1 ? void 0 : lineEnd);
    const before = lineBefore.trim() ? "\n" : "";
    const nextContent = end + lineAfter.length - lineAfter.trimStart().length;
    const after = lineAfter.trim() && !startsWithTarget(nextContent) ? "\n" : "";
    return before + match + after;
  });
}
var isCustomTag = (tag) => !HTML_TAGS.has(tag.match(/^<\/?([^\s/>]+)/)[1].toLowerCase());
var fixLiteralNewlines = (text) => text.split(CODE_OR_PATCH).map((part, index) => index % 2 ? part : part.replace(/\\n(\r?\n)?/g, "\n")).join("");
var isolateComments = (text) => putOnOwnLine(text, COMMENT, CODE_OR_PATCH);
var tagsOnOwnLine = (text) => putOnOwnLine(text, TAG, CODE_PATCH_OR_COMMENT, isCustomTag);
var TIDY_RULES = [
  { key: "gvu_tidy_newlines", label: "\\n 转为换行", run: fixLiteralNewlines },
  { key: "gvu_tidy_comments", label: "HTML 注释单独成行", run: isolateComments },
  { key: "gvu_tidy_tags", label: "标签各占一行", run: tagsOnOwnLine }
];
function tidyText(text, enabled = () => true) {
  return TIDY_RULES.filter((rule) => enabled(rule.key)).reduce((current2, rule) => rule.run(current2), text);
}

// src/runtime/round.js
var SKIPPED_GENERATION_TYPES = /* @__PURE__ */ new Set(["quiet", "impersonate"]);
var REPLACING_GENERATION_TYPES = /* @__PURE__ */ new Set(["swipe", "continue"]);
var NON_REPLY_TYPES = /* @__PURE__ */ new Set(["command", "first_message", "extension"]);
function stripPlaceholdersFromChat({ chat }) {
  for (const message of chat ?? []) {
    if (typeof message.content === "string") message.content = stripStatusPlaceholders(message.content);
    else if (Array.isArray(message.content)) {
      for (const part of message.content) if (typeof part?.text === "string") part.text = stripStatusPlaceholders(part.text);
    }
  }
}
function stripPlaceholdersFromText(data) {
  if (typeof data?.prompt === "string") data.prompt = stripStatusPlaceholders(data.prompt);
}
async function onGenerationAfterCommands(type, option2, dryRun) {
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  const byHelper = Object.keys(option2 ?? {}).length === 0;
  if (byHelper && (state.parse && parseFloor(state.parse) >= 0 || awaitsSettling(state.round))) return;
  if (state.parse?.request) await state.parse.request;
  state.parse = null;
  state.round = null;
  const seq = ++state.roundSeq;
  const chatKey = currentChatKey();
  state.preparing = true;
  try {
    await prepareRound(type, seq, chatKey, byHelper);
  } finally {
    if (seq === state.roundSeq && state.preparing) {
      state.preparing = false;
      if (!byHelper) state.preparedAt = Date.now();
    }
  }
}
async function prepareRound(type, seq, chatKey, byHelper) {
  const scan = await scanWorldbooks();
  if (seq !== state.roundSeq || currentChatKey() !== chatKey) return;
  const chat = tavern().chat;
  const last = chat.length - 1;
  const replacesLast = type === "regenerate" ? last >= 0 && !chat[last].is_user : REPLACING_GENERATION_TYPES.has(type) && Boolean(isAssistantFloor(last));
  const foreignFloor = type === "regenerate" && replacesLast ? last - 1 : last;
  initializeMissing(scan.decls, replacesLast ? last - 1 : last);
  const active = withFloorCache(() => activeDecls(scan.decls, foreignFloor));
  withFloorCache(() => {
    if (type === "swipe" && replacesLast && macroFloor(last) === last) resetToParent(last, active);
    else carryToMacroFloor(foreignFloor, active);
  });
  const round = {
    chatKey,
    target: replacesLast && type !== "regenerate" ? chat[last] : null,
    existing: new WeakSet(chat),
    settleOnFinish: type === "continue" && replacesLast,
    decls: active,
    byHelper,
    ready: true
  };
  if (round.target) round.swipeId = chat[last].swipe_id ?? 0;
  state.round = round;
}
function onUserMessageRendered(messageId) {
  const floor = Number(messageId);
  if (floor !== lastMessageId() || state.declsChat !== currentChatKey()) return;
  initializeMissing(state.decls, floor);
  withFloorCache(() => carryToMacroFloor(floor, state.decls));
}
var targetFloorOf = (round) => round.target ? tavern().chat.indexOf(round.target) : -1;
var isCardReply = (round, messageId, type) => type === "extension" && round.byHelper && Boolean(isAssistantFloor(messageId)) && !tavern().chat[messageId].extra?.media?.length;
function matchesRound(round, messageId, type) {
  if (!round?.ready || round.chatKey !== currentChatKey()) return false;
  if (NON_REPLY_TYPES.has(type) && !isCardReply(round, messageId, type)) return false;
  const message = tavern().chat[messageId];
  if (round.target) return message === round.target;
  return Boolean(message) && !round.existing.has(message);
}
function awaitsSettling(round) {
  if (!round?.ready || round.chatKey !== currentChatKey()) return false;
  if (round.target) return targetFloorOf(round) >= 0;
  const last = lastMessageId();
  return Boolean(isAssistantFloor(last)) && !round.existing.has(tavern().chat[last]);
}
function onGenerationFinished() {
  state.preparedAt = 0;
  const round = state.round;
  if (round?.settleOnFinish && round.chatKey === currentChatKey()) {
    const floor = targetFloorOf(round);
    if (floor >= 0) settleRound(round, floor);
  }
  processTouched();
}
function onGenerationStopped(generationId) {
  if (state.parse?.request && (generationId === void 0 || generationId === state.parse.id)) state.parse.stopped = true;
  if (state.preparing) {
    state.preparing = false;
    state.round = null;
    state.roundSeq += 1;
  }
  onGenerationFinished();
}
function settleRound(round, messageId) {
  if (round.target) {
    const target2 = tavern().chat[messageId];
    if (round.lost || target2 !== round.target || (target2.swipe_id ?? 0) !== round.swipeId) {
      if (round.decls.size > 0) report([`第 ${messageId} 楼生成期间候选回复有变化，GVU 没有结算这次回复，请核对数据`]);
      ensureFloorConsistent(messageId);
      return false;
    }
  }
  withFloorCache(() => settleFloor(messageId, round.decls));
  return true;
}
async function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type) || isToolFloor(messageId)) return;
  if (!NON_REPLY_TYPES.has(type)) await tidyReply(messageId);
  const round = state.round;
  if (matchesRound(round, messageId, type)) {
    state.round = null;
    state.preparedAt = 0;
    state.touched.delete(tavern().chat[messageId]);
    if (settleRound(round, messageId) && readExtraModel().enabled) queueParse(messageId, round.decls);
  } else if (!round || round.chatKey !== currentChatKey() || !isGenerating()) {
    ensureFloorConsistent(messageId);
  }
  renderDisplay(messageId);
  if (type === "extension") await parseReply(messageId);
}
async function tidyReply(messageId) {
  const message = isAssistantFloor(messageId);
  if (!message) return;
  const next = tidyText(message.message, isTidyOn);
  if (next !== message.message) await setChatMessages([{ message_id: messageId, message: next }], { refresh: "affected" });
}
var isTidyOn = (key) => getVariables({ type: "script" })?.[key] !== false;
function setTidy(key, on) {
  updateVariablesWith(
    (variables) => {
      variables[key] = on;
      return variables;
    },
    { type: "script" }
  );
}
function onSwipeDeleted({ messageId, swipeId }) {
  const round = state.round;
  if (round?.target && round.chatKey === currentChatKey() && targetFloorOf(round) === messageId) {
    if (swipeId < round.swipeId) round.swipeId -= 1;
    else if (swipeId === round.swipeId) round.lost = true;
  }
  const message = tavern().chat[messageId];
  if (message) state.shiftedFrom.set(message, Math.min(swipeId, state.shiftedFrom.get(message) ?? Infinity));
  if (message && Array.isArray(message.swipes) && message.mes !== message.swipes[message.swipe_id ?? 0]) return;
  recheckFloor(messageId);
}

// src/runtime/maintenance.js
var CLEAR_SAVE_ATTEMPTS = 3;
async function readMentionedIds() {
  const names = activeWorldbookNames();
  const context = tavern();
  const mentioned = /* @__PURE__ */ new Set();
  const failed = [];
  const note = (comment) => {
    const matched = matchEntryComment(String(comment ?? ""));
    if (matched?.kind === "structure") mentioned.add(matched.id);
  };
  const known = new Set(getWorldbookNames());
  for (const name of names) {
    try {
      const response = await hostWindow.fetch("/api/worldinfo/get", {
        method: "POST",
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ name }),
        cache: "no-cache"
      });
      if (!response.ok) throw new Error(`服务器返回 ${response.status}`);
      const book = await response.json();
      for (const entry of Object.values(book?.entries ?? {})) note(entry?.comment);
      if (known.has(name)) for (const entry of await getWorldbook(name)) note(entry.name);
    } catch (error) {
      failed.push(name);
      logWarn(`读取世界书“${name}”失败`, error);
    }
  }
  return { names, mentioned, failed };
}
async function listStoredIds() {
  const chatKey = currentChatKey();
  let check;
  let blocked = null;
  try {
    check = await readMentionedIds();
    if (check.failed.length > 0) blocked = `读取世界书“${check.failed.join("、")}”失败，无法确认哪些 ID 已取消挂载`;
  } catch (error) {
    check = { mentioned: /* @__PURE__ */ new Set() };
    blocked = `无法读取绑定的世界书：${error.message}`;
  }
  if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新打开");
  const ids = [...countRegisteredIds(tavern().chat)].map(([id, floors]) => ({ id, floors, active: check.mentioned.has(id) }));
  return { ids, blocked, unsaved: [...state.pendingClear.get(chatKey)?.keys() ?? []] };
}
function chatLocator() {
  const context = tavern();
  const chatId = context.getCurrentChatId();
  if (context.groupId) return ["/api/chats/group/get", { id: chatId }];
  const character = context.characters?.[context.characterId];
  return ["/api/chats/get", { ch_name: character?.name, file_name: chatId, avatar_url: character?.avatar }];
}
async function readSavedChat([url, body]) {
  const context = tavern();
  const response = await hostWindow.fetch(url, { method: "POST", headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`读取聊天返回 ${response.status}`);
  const lines = await response.json();
  if (!Array.isArray(lines) || lines.length < 2) throw new Error("服务器上的聊天为空");
  return lines.slice(1);
}
async function saveClearedChat(chatKey, locator, ids) {
  const context = tavern();
  let lastError = null;
  for (let attempt2 = 0; attempt2 < CLEAR_SAVE_ATTEMPTS; attempt2 += 1) {
    if (currentChatKey() !== chatKey) break;
    try {
      await context.saveChat();
      const remaining = countRegisteredIds(await readSavedChat(locator));
      if (ids.every((id) => !remaining.has(id))) return true;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) logWarn("清除后保存聊天失败", lastError);
  return false;
}
async function clearStoredIds(ids, chatKey) {
  const version = worldbookRevision;
  const check = await readMentionedIds();
  if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新选择");
  if (worldbookRevision !== version) throw new Error("核对期间有世界书被保存，请再试一次");
  if (check.failed.length > 0) throw new Error(`读取世界书“${check.failed.join("、")}”失败，无法确认 ID 是否已取消挂载`);
  if (!sameList(check.names, activeWorldbookNames())) throw new Error("世界书的挂载状态在核对期间有变化，请再试一次");
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再清除");
  const active = ids.filter((id) => check.mentioned.has(id));
  if (active.length > 0) throw new Error(`${active.join("、")} 仍出现在生效的世界书中，请先取消挂载`);
  const locator = chatLocator();
  const changed = clearRegisteredIds(tavern().chat, ids);
  if (state.round?.chatKey === chatKey) for (const id of ids) state.round.decls.delete(id);
  for (const id of ids) state.decls.delete(id);
  void refreshChat();
  const seq = ++state.clearSeq;
  const pending2 = state.pendingClear.get(chatKey) ?? /* @__PURE__ */ new Map();
  for (const id of ids) pending2.set(id, seq);
  state.pendingClear.set(chatKey, pending2);
  const unsaved = [...pending2.keys()];
  const saved = await saveClearedChat(chatKey, locator, unsaved);
  if (saved) {
    for (const [id, owner] of pending2) if (owner <= seq) pending2.delete(id);
    if (pending2.size === 0 && state.pendingClear.get(chatKey) === pending2) state.pendingClear.delete(chatKey);
  }
  return { changed, saved };
}
async function retryClearSave(chatKey) {
  const ids = [...state.pendingClear.get(chatKey)?.keys() ?? []];
  if (ids.length === 0 || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重新打开");
  return (await clearStoredIds(ids, chatKey)).saved;
}
async function replayFloors(start) {
  const chatKey = await rescanIdle();
  const last = lastMessageId();
  if (last < 0) throw new Error("当前聊天没有楼层");
  if (!Number.isInteger(start) || start < 0 || start > last) throw new Error(`楼层应在 0 到 ${last} 之间`);
  let floors = 0;
  const placeholders = usesManagedChat() ? [] : void 0;
  for (let floor = start; floor <= last; floor += 1) {
    if (!isAssistantFloor(floor)) {
      withFloorCache(() => refreshCopies(floor));
      continue;
    }
    withFloorCache(() => settleFloor(floor, state.decls, placeholders));
    renderDisplay(floor);
    floors += 1;
  }
  if (placeholders?.length) {
    await setChatMessages(placeholders, { refresh: "affected" });
    if (currentChatKey() !== chatKey) throw new Error("聊天已切换，请重试");
  }
  await tavern().saveChat();
  return { floors };
}
async function clearOldFloors() {
  assertIdle();
  const recent = [];
  for (let floor = lastMessageId(); floor >= 0 && recent.length < 2; floor -= 1) {
    if (isAssistantFloor(floor) && Object.keys(readFloorVariables(floor)[REGISTRY_KEY] ?? {}).length > 0) recent.push(floor);
  }
  if (recent.length < 2) return { changed: 0, keptFrom: null };
  const changed = clearRegisteredIds(tavern().chat, null, recent[1], (message, ids) => {
    if (!state.clearedIds.has(message)) state.clearedIds.set(message, /* @__PURE__ */ new Set());
    for (const id of ids) state.clearedIds.get(message).add(id);
  });
  if (changed > 0) await tavern().saveChat();
  return { changed, keptFrom: recent[1] };
}
async function reloadInitialData() {
  if (isGenerating()) throw new Error("正在生成回复，请在生成结束后再试");
  const chatKey = currentChatKey();
  state.reported.clear();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error("聊天已切换，请重试");
  const initialized = initializeMissing(scan.decls, lastMessageId());
  if (initialized.length > 0) await tavern().saveChat();
  renderAllDisplays();
  return { loaded: [...scan.decls.keys()], initialized, problems: scan.problems };
}

// src/runtime/data-page.js
var STALE_MESSAGE = "回复已变化，请重新修改";
var FOREIGN_MESSAGE = "与其他扩展的变量同名，不能修改";
var staleError = () => Object.assign(new Error(STALE_MESSAGE), { stale: true });
function latestData(decl, floor, blocks) {
  const record2 = floor >= 0 ? ownRecord(readFloorVariables(floor), decl.id) : findParentRecord(decl.id, lastMessageId() + 1);
  if (record2) return conformData(decl.schema, record2.data, decl.defaultData);
  return floor >= 0 ? settleBlocks(decl, parentBase(decl, floor), blocks).data : structuredClone(decl.defaultData);
}
async function readDataPage() {
  const chatKey = currentChatKey();
  if (!chatKey) return { chat: false };
  const { ids: stored, blocked, unsaved } = await listStoredIds();
  await refreshDataDeclarations(chatKey);
  return withFloorCache(() => {
    const ready = state.declsChat === chatKey;
    const floor = latestAssistantFloor();
    const message = tavern().chat[floor];
    const text = floor >= 0 ? isAssistantFloor(floor).message : "";
    const blocks = blocksIn(text);
    const storedById = new Map(stored.map((entry) => [entry.id, entry]));
    const decls = ready ? [...state.decls.values()] : [];
    const items = decls.map((decl) => {
      const foreign = isForeignAt(floor >= 0 ? floor : lastMessageId(), decl.id);
      return {
        id: decl.id,
        mounted: true,
        active: true,
        floors: storedById.get(decl.id)?.floors ?? 0,
        schema: decl.schema,
        defaults: decl.defaultData,
        data: foreign ? null : latestData(decl, floor, blocks),
        blocker: foreign ? FOREIGN_MESSAGE : floor < 0 ? "收到第一条回复后可修改" : null
      };
    });
    for (const entry of stored) {
      if (state.decls.has(entry.id) && ready) continue;
      items.push({
        ...entry,
        mounted: false,
        schema: null,
        defaults: null,
        data: findParentRecord(entry.id, lastMessageId() + 1)?.data ?? null,
        blocker: !ready ? "世界书尚未读取完成，请稍后再试" : entry.active ? "结构未能加载，只能查看" : "未挂载，只能查看"
      });
    }
    const json = Object.fromEntries(items.filter((item) => item.mounted && item.data !== null).map((item) => [item.id, JSON.stringify(item.data)]));
    const books = Object.fromEntries(decls.map((decl) => [decl.id, decl.worldbook]));
    return { chat: true, ready, floor, blocked, unsaved, items, snapshot: { chatKey, floor, message, swipeId: message?.swipe_id ?? 0, text, json, books } };
  });
}
function readDebugInfo() {
  const chatKey = currentChatKey();
  if (!chatKey) return { chat: false };
  return withFloorCache(() => {
    const ready = state.declsChat === chatKey;
    const floor = latestAssistantFloor();
    const dataById = /* @__PURE__ */ new Map();
    const blocks = (floor >= 0 ? blocksIn(isAssistantFloor(floor).message) : []).map((block) => {
      const decl = ready ? state.decls.get(block.id) : void 0;
      const error = block.error ?? (!decl ? "当前聊天没有挂载这个 ID" : isForeignAt(floor, block.id) ? "与其他扩展的变量同名，已跳过" : null);
      if (error) return { id: block.id, error, applied: 0, rejected: [], ignored: [] };
      const result = applyPatch2(decl.schema, dataById.get(block.id) ?? parentBase(decl, floor), block.operations);
      dataById.set(block.id, result.data);
      const rejected = result.rejected.map(({ operation, reason }) => ({ path: typeof operation?.path === "string" ? operation.path : null, reason }));
      return { id: block.id, error: null, applied: result.applied.length, rejected, ignored: result.ignored.map((item) => item.reason) };
    });
    const ids = ready ? [...state.decls.values()].map((decl) => ({ id: decl.id, worldbook: decl.worldbook })) : [];
    return { chat: true, ready, floor, ids, problems: [...state.reported], blocks };
  });
}
function prepareManualWrite(id, snapshot) {
  assertIdle();
  if (snapshot?.chatKey !== currentChatKey()) throw new Error("聊天已切换，请重新打开");
  const decl = state.decls.get(id);
  if (!decl) throw new Error(`${id} 未挂载，不能修改`);
  if (snapshot.books[id] !== decl.worldbook) throw staleError();
  const target2 = withFloorCache(() => {
    const floor = latestAssistantFloor();
    if (floor < 0) throw new Error("收到第一条回复后可修改");
    if (isForeignAt(floor, id)) throw new Error(FOREIGN_MESSAGE);
    const message = tavern().chat[floor];
    const text = isAssistantFloor(floor).message;
    const unchanged = floor === snapshot.floor && message === snapshot.message && (message.swipe_id ?? 0) === snapshot.swipeId && text === snapshot.text && JSON.stringify(latestData(decl, floor, blocksIn(text))) === snapshot.json[id];
    if (!unchanged) throw staleError();
    return { decl, floor, text, message };
  });
  if (isEditingFloor(target2.floor)) throw new Error(`第 ${target2.floor} 楼正在编辑，请先完成编辑`);
  return target2;
}
async function writeEdit({ decl, floor, text, message }, edit, parent, snapshot) {
  const id = decl.id;
  let next = withEditedPatch(text, id, edit.ops, readJsonOrYaml);
  if (floor > 0 && stripStatusPlaceholders(next).trim()) {
    const ids = registeredIdsOf(readFloorVariables(floor));
    if (!ids.includes(id)) ids.push(id);
    next = withStatusPlaceholders(next, ids);
  }
  if (!sameData(settleBlocks(decl, parent, blocksIn(next)).data, edit.data)) {
    throw new Error("修改后的正文无法还原所填数据，请检查回复中未闭合或嵌套的更新块");
  }
  const { chatKey, swipeId } = snapshot;
  const locator = chatLocator();
  const assertCurrent = () => {
    if (currentChatKey() !== chatKey || tavern().chat[floor] !== message || (message.swipe_id ?? 0) !== swipeId || latestAssistantFloor() !== floor || isAssistantFloor(floor)?.message !== next) throw staleError();
  };
  const updates = next === text ? [] : [{ message_id: floor, message: next }];
  if (updates.length > 0) await setChatMessages(updates, { refresh: "none" });
  assertCurrent();
  const settled = withFloorCache(() => {
    if (!settleFloor(floor, /* @__PURE__ */ new Map([[id, decl]]), updates) || !sameData(ownRecord(readFloorVariables(floor), id)?.data, edit.data)) return false;
    for (let later = floor + 1; later <= lastMessageId(); later += 1) refreshCopies(later);
    return true;
  });
  if (updates.length > 0) await setChatMessages(updates, { refresh: "affected" });
  if (!settled) throw staleError();
  assertCurrent();
  renderDisplay(floor);
  try {
    await tavern().saveChat();
    const saved = (await readSavedChat(locator))[floor];
    const record2 = ownRecord(saved?.variables?.[swipeId] ?? {}, id);
    if (saved?.mes !== next || (saved.swipe_id ?? 0) !== swipeId || !sameData(record2?.data, edit.data)) {
      throw new Error("读回的回复或变量与修改不一致");
    }
  } catch (error) {
    const retrySnapshot = { ...snapshot, text: next, json: { ...snapshot.json, [id]: JSON.stringify(edit.data) } };
    throw Object.assign(new Error(`本页已修改，未能确认聊天保存，请重试：${error.message}`), { retrySnapshot });
  }
}
async function saveManualEdit(id, desired, snapshot, origins) {
  await refreshDataDeclarations(snapshot?.chatKey);
  const target2 = prepareManualWrite(id, snapshot);
  const { decl, floor, text } = target2;
  const parent = withFloorCache(() => parentBase(decl, floor));
  const edit = editPatch(decl, parent, text, desired, { origins, readPatch: readJsonOrYaml });
  if (edit.rejected.length > 0) {
    const { operation, reason } = edit.rejected[0];
    throw new Error(`修改未通过校验：${reason.startsWith("/") ? reason : `${operation?.path}：${reason}`}`);
  }
  await writeEdit(target2, edit, parent, snapshot);
  return { floor, data: edit.data, adjusted: edit.adjusted };
}

// src/runtime.js
eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded("生成前准备", onGenerationAfterCommands));
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, stripPlaceholdersFromChat);
eventOn(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, stripPlaceholdersFromText);
eventOn(tavern_events.GENERATION_ENDED, guarded("生成结束", onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded("生成停止", onGenerationStopped));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded("结算更新块", onMessageReceived));
eventMakeFirst(tavern_events.USER_MESSAGE_RENDERED, guarded("补写玩家楼层", onUserMessageRendered));
eventOn(tavern_events.MESSAGE_SWIPED, guarded("重算楼层", (messageId) => recheckFloor(Number(messageId))));
eventOn(tavern_events.MESSAGE_UPDATED, guarded("刷新楼层显示", onMessageUpdated));
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded("删除候选", onSwipeDeleted));
eventOn(tavern_events.WORLDINFO_UPDATED, markWorldbookChanged);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded("显示数据", onReplyRendered));
eventOn(tavern_events.WORLDINFO_ENTRIES_LOADED, routeEntries);
eventOn(tavern_events.WORLD_INFO_ACTIVATED, onEntriesActivated);
eventOn(tavern_events.GENERATE_AFTER_DATA, onPromptBuilt);
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded("显示数据", renderAllDisplays));
eventOn(tavern_events.CHAT_CHANGED, () => {
  if (state.parse?.request && state.parse.chatKey !== currentChatKey()) stopGenerationById(state.parse.id);
});
eventOn(tavern_events.CHAT_CHANGED, refreshChat);
refreshChat();

// src/ui/maintenance.js
function notifyReplay({ floors }, single = false) {
  if (floors === 0) notifier.info(single ? "最新一楼不是 AI 回复" : "所选范围内没有 AI 回复", "GVU");
  else notifier.success(`已重算 ${floors} 个楼层`, "GVU");
}
async function reprocessLatest(confirm) {
  const last = lastMessageId();
  if (last >= 0 && !await confirm({ title: "重新处理变量？", body: `将按正文重算第 ${last} 楼的 GVU 数据。`, confirmLabel: "重算" })) return;
  notifyReplay(await replayFloors(last), true);
}
async function replayFrom(start, confirm) {
  const last = lastMessageId();
  const valid = Number.isInteger(start) && start >= 0 && start <= last;
  if (valid && !await confirm({ title: `从第 ${start} 楼重演？`, body: `将按正文重算 ${last - start + 1} 个楼层的 GVU 数据。`, confirmLabel: "重演" })) return;
  notifyReplay(await replayFloors(start));
}
async function parseAgain(confirm) {
  const ok2 = await confirm({
    title: "重新解析变量？",
    body: `将丢弃第 ${lastMessageId()} 楼现有的 GVU 更新，并重新请求模型解析。`,
    confirmLabel: "解析"
  });
  if (ok2) await parseLatest();
}
async function reloadInit() {
  const { loaded, initialized, problems } = await reloadInitialData();
  if (loaded.length === 0 && problems.length === 0) notifier.info("当前聊天没有挂载 GVU 世界书", "GVU");
  else if (initialized.length > 0) notifier.success(`已初始化 ${initialized.join("、")}`, "GVU");
  else if (problems.length === 0) notifier.info(`${loaded.join("、")} 均已有数据`, "GVU");
}
async function clearOld(confirm) {
  const ok2 = await confirm({
    title: "清理旧楼层？",
    body: "删除较早楼层的 GVU 数据，仅保留最近两层。需要时可按正文重建。",
    confirmLabel: "清理",
    danger: true
  });
  if (!ok2) return;
  const { changed, keptFrom } = await clearOldFloors();
  if (keptFrom === null) notifier.info("有数据的楼层不足两个，无需清理", "GVU");
  else notifier.success(`已清理第 ${keptFrom} 楼之前 ${changed} 条候选回复的 GVU 数据`, "GVU");
}
async function hostConfirm({ title, body = "" }) {
  const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = tavern();
  const content = hostDocument.createElement("div");
  content.textContent = body ? `${title}
${body}` : title;
  content.style.whiteSpace = "pre-wrap";
  return await callGenericPopup(content, POPUP_TYPE.CONFIRM) === POPUP_RESULT.AFFIRMATIVE;
}
async function hostAskFloor() {
  const { callGenericPopup, POPUP_TYPE } = tavern();
  const text = await callGenericPopup("从第几楼开始重演？", POPUP_TYPE.INPUT, "0");
  if (typeof text !== "string") return null;
  return text.trim() === "" ? 0 : Number(text);
}
function runMaintenance(task) {
  return async (...args) => {
    try {
      await task(...args);
    } catch (error) {
      logWarn("维护操作未完成", error);
      notifier.error(error.message, "GVU");
    }
  };
}

// src/ui/buttons.js
var BUTTON_NAME = "GVU 面板";
var MAINTENANCE_NAMES = ["GVU 重新处理变量", "GVU 重演楼层", "GVU 重新读取初始变量", "GVU 清除旧楼层变量", "GVU 重新解析变量"];

// node_modules/preact/dist/preact.mjs
var n;
var t;
var r;
var u;
var i;
var f;
var o;
var e;
var l;
var c;
var a;
var s;
var h = /* @__PURE__ */ Symbol.for("pv");
var p = {};
var y = [];
var v = /^m(i|n|o|s|text|space)$/;
var w = Array.isArray;
var d = y.slice;
var _ = Object.assign;
function g(n2) {
  n2 && n2.parentNode && n2.remove();
}
function m(r3, u3, i3, f4, o4) {
  var e3 = { type: r3, props: u3, key: i3, ref: f4, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: h, __v: o4 || ++t, __i: -1, __u: 0 };
  return !o4 && n.vnode && n.vnode(e3), e3;
}
function $2(n2) {
  return n2.children;
}
function x(n2, t3) {
  this.props = n2, this.context = t3, this.__g = 0;
}
function S(n2, t3) {
  if (null == t3) return n2.__ && S(n2.__, n2.__i + 1);
  for (var r3; t3 < n2.__k.length; t3++) if ((r3 = n2.__k[t3]) && r3.__e) return r3.__e;
  return "function" != typeof n2.type || n2.props.__P ? null : S(n2);
}
function C(t3) {
  var r3, u3 = t3.__v, i3 = u3.__e, f4 = [], o4 = [], e3 = t3.__P;
  e3 && ((r3 = _({ constructor: h }, u3)).__v = u3.__v + 1, n.vnode && n.vnode(r3), z(e3, r3, u3, t3.__n, e3.namespaceURI, 32 & u3.__u ? [i3] : null, f4, i3 || S(u3), 32 & u3.__u, o4), r3.__v = u3.__v, r3.__.__k[r3.__i] = r3, E(f4, r3, o4), u3.__ = u3.__e = null, r3.__e != i3 && j(r3));
}
function j(n2) {
  if ((n2 = n2.__) && n2.__c && !n2.props.__P) return n2.__e = null, n2.__k.some(function(t3) {
    return t3 && (n2.__e = t3.__e);
  }), j(n2);
}
function L(t3) {
  (8 & t3.__g || (t3.__g |= 8, u.push(t3), f++)) && i == n.debounceRendering || ((i = n.debounceRendering) || queueMicrotask)(H);
}
function H() {
  try {
    for (var n2, t3 = 1; u.length; ) u.length > t3 && u.sort(o), n2 = u.shift(), t3 = u.length, 8 & n2.__g && C(n2);
  } finally {
    (f = u.length) && (i || queueMicrotask)(H);
  }
}
function I(n2, t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, h3, v3, w3, d3, _3, g3 = u3.__k || y, k2 = t3.length;
  for (l3 = q(r3, t3, g3, l3, k2), s3 = 0; s3 < k2; s3++) null != (v3 = r3.__k[s3]) && (h3 = ~v3.__i && g3[v3.__i] || p, v3.__i = s3, _3 = z(n2, v3, h3, i3, f4, o4, e3, l3, c3, a4), w3 = v3.__e, (h3.ref != v3.ref || 8 & h3.__u) && (h3.ref && G(h3.ref, null, v3, h3), v3.ref && a4.push(v3.ref, v3.__c || w3, v3)), d3 = d3 || w3, 4 & v3.__u ? (l3 = A(v3, l3, n2, !h3.__v), h3.__e && (h3.__e = null)) : "function" == typeof v3.type && void 0 !== _3 ? l3 = _3 : w3 && (l3 = w3.nextSibling), v3.__u &= -21);
  return r3.__e = d3, l3;
}
function q(n2, t3, r3, u3, i3) {
  var f4, o4, e3, l3, c3, a4, s3, p3, y3, v3 = r3.length, d3 = v3, _3 = 0, g3 = 0, k2 = n2.__k = Array(i3);
  for (f4 = 0; f4 < i3; f4++) null != (o4 = t3[f4]) && "boolean" != typeof o4 && "function" != typeof o4 ? ("object" != typeof o4 || o4.constructor === String ? o4 = k2[f4] = m(null, o4) : w(o4) ? o4 = k2[f4] = m($2, { children: o4 }) : o4.constructor === h && o4.__b ? o4 = k2[f4] = m(o4.type, o4.props, o4.key, o4.ref, o4.__v) : k2[f4] = o4, l3 = f4 + _3, o4.__ = n2, o4.__b = n2.__b + 1, e3 = null, ~(c3 = o4.__i = P(o4, r3, l3, d3)) && (d3--, (e3 = r3[c3]) && (e3.__u |= 2)), e3 && e3.__v ? (o4.__u |= 16, c3 == l3 - 1 ? _3-- : c3 == l3 + 1 ? _3++ : c3 != l3 && (c3 > l3 ? _3-- : _3++, g3 = 1)) : (~c3 || (i3 > v3 ? _3-- : i3 < v3 && _3++), "function" != typeof o4.type && (o4.__u |= 4))) : k2[f4] = null;
  if (g3) {
    for (a4 = [], s3 = [], f4 = 0; f4 < i3; f4++) if ((o4 = k2[f4]) && 16 & o4.__u) {
      for (_3 = 0, p3 = a4.length; _3 < p3; ) a4[y3 = _3 + p3 >> 1] < o4.__i ? _3 = y3 + 1 : p3 = y3;
      a4[_3] = o4.__i, s3[f4] = _3 + 1;
    }
    for (_3 = a4.length; f4--; ) s3[f4] && (s3[f4] == _3 ? _3-- : k2[f4].__u |= 4);
  }
  if (d3) for (f4 = 0; f4 < v3; f4++) !(e3 = r3[f4]) || 2 & e3.__u || (e3.__e == u3 && (u3 = S(e3)), J(e3, e3));
  return u3;
}
function A(n2, t3, r3, u3) {
  var i3, f4, o4, e3;
  if ("function" == typeof n2.type) {
    if (n2.props.__P) return t3;
    if (i3 = n2.__k) for (f4 = 0; f4 < i3.length; f4++) i3[f4] && (i3[f4].__ = n2, t3 = A(i3[f4], t3, r3, false));
    return t3;
  }
  for (t3 && !t3.parentNode && (t3 = S(n2)) && !t3.parentNode && (t3 = null), o4 = n2.__e, e3 = t3; e3 && 8 == e3.nodeType; ) e3 = e3.nextSibling;
  for (o4 != e3 && (!u3 && r3.moveBefore && o4.parentNode ? r3.moveBefore(o4, t3) : r3.insertBefore(o4, t3 || null)), t3 = o4; (t3 = t3 && t3.nextSibling) && 8 == t3.nodeType && !t3.data.startsWith("$s"); ) ;
  return t3;
}
function P(n2, t3, r3, u3) {
  var i3, f4 = n2.key, o4 = n2.type, e3 = t3[r3], l3 = e3 && !(2 & e3.__u);
  if (null === e3 && null == f4 || l3 && f4 == e3.key && o4 == e3.type) return r3;
  if (u3 > (l3 ? 1 : 0)) {
    for (i3 = r3 - 1; i3 >= 0; i3--) if ((e3 = t3[i3]) && !(2 & e3.__u) && f4 == e3.key && o4 == e3.type) return i3;
    for (i3 = r3 + 1; i3 < t3.length; i3++) if ((e3 = t3[i3]) && !(2 & e3.__u) && f4 == e3.key && o4 == e3.type) return i3;
  }
  return -1;
}
function T(n2, t3, r3) {
  null == r3 && (r3 = ""), "-" == t3[0] ? n2.setProperty(t3, r3) : n2[t3] = r3;
}
function N(n2, t3, r3, u3, i3) {
  var f4, o4;
  if ("style" == t3) if ("string" == typeof r3) n2.style.cssText = r3;
  else {
    if ("string" == typeof u3 && (n2.style.cssText = u3 = ""), u3) for (t3 in u3) r3 && t3 in r3 || T(n2.style, t3);
    if (r3) for (t3 in r3) u3 && r3[t3] == u3[t3] || T(n2.style, t3, r3[t3]);
  }
  else if ("o" == t3[0] && "n" == t3[1]) "function" != typeof r3 && (r3 = null), "function" != typeof u3 && (u3 = null), (n2.__e || (n2.__e = {}))[t3] = r3, r3 && u3 || (o4 = a[t3] || (a[t3] = V(t3)), (n2.__a || (n2.__a = {}))[t3] = c, f4 = t3 != (t3 = t3.replace(l, "$1")), (t3 = t3.slice(2))[0] < "a" && (t3 = t3.toLowerCase()), r3 ? n2.addEventListener(t3, o4, f4) : n2.removeEventListener(t3, o4, f4));
  else {
    if ("http://www.w3.org/2000/svg" == i3) t3 = t3.replace(/xlink(H|:h)/, "h").replace(/sName$/, "s");
    else if ("width" != t3 && "height" != t3 && "href" != t3 && "list" != t3 && "form" != t3 && "tabIndex" != t3 && "download" != t3 && "rowSpan" != t3 && "colSpan" != t3 && "role" != t3 && "popover" != t3 && t3 in n2) try {
      return void (n2[t3] = null == r3 ? "" : r3);
    } catch (n3) {
    }
    if ("function" == typeof r3) return;
    null == r3 || false === r3 && "-" != t3[4] ? n2.removeAttribute(t3) : n2.setAttribute(t3, "popover" == t3 && 1 == r3 ? "" : r3);
  }
}
function V(t3) {
  return function(r3) {
    var u3 = this.__e;
    if (u3) {
      if (u3 = u3[t3], null == r3[e]) r3[e] = c++;
      else if (r3[e] < this.__a[t3]) return;
      return u3(n.event ? n.event(r3) : r3);
    }
  };
}
function z(t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, p3, v3, d3, k2, b, m3, M, C3, j3, L2, H2, q2, A3, O, P2, T3, N2, V2 = r3.type;
  if (r3.constructor !== h) return null;
  128 & u3.__u && (c3 = 32 & u3.__u, s3 = u3.__c.__z) && (r3.__u |= c3, p3 = o4 = [], 8 == s3.nodeType ? l3 = B(s3, o4) : o4.push(s3), l3 = o4[0] || l3), (s3 = n.__b) && s3(r3);
  n: if ("function" == typeof V2) {
    v3 = e3.length;
    try {
      if (M = r3.props, C3 = (s3 = V2.prototype) && s3.render, j3 = (s3 = V2.contextType) && i3[s3.__c], L2 = s3 ? j3 ? j3.props.value : s3.__ : i3, (d3 = u3.__c) ? (r3.__c = d3, 2 & d3.__g && (d3.__g |= 1)) : (C3 ? r3.__c = d3 = new V2(M, L2) : (r3.__c = d3 = new x(M, L2), d3.constructor = V2, d3.render = K), j3 && j3.sub(d3), d3.state || (d3.state = {}), d3.__n = i3, d3.__g |= 8, d3.__h = [], d3.__k = []), C3 && (d3.__s || (d3.__s = d3.state), V2.getDerivedStateFromProps && (d3.__s == d3.state && (d3.__s = _({}, d3.__s)), _(d3.__s, V2.getDerivedStateFromProps(M, d3.__s)))), k2 = d3.props, b = d3.state, d3.__v = r3, u3.__c) {
        if (M !== k2 && C3 && !V2.getDerivedStateFromProps && d3.componentWillReceiveProps && d3.componentWillReceiveProps(M, L2), r3.__v == u3.__v && !(8 & d3.__g) || !(4 & d3.__g) && d3.shouldComponentUpdate && false === d3.shouldComponentUpdate(M, d3.__s, L2)) {
          r3.__v != u3.__v && (d3.props = M, d3.state = d3.__s, d3.__g &= -9), r3.__e = u3.__e, r3.__k = u3.__k, r3.__k.some(function(n2) {
            n2 && (n2.__ = r3);
          }), y.push.apply(d3.__h, d3.__k), d3.__k = [], d3.__h.length && e3.push(d3), l3 = S(u3);
          break n;
        }
        d3.componentWillUpdate && d3.componentWillUpdate(M, d3.__s, L2), C3 && d3.componentDidUpdate && d3.__h.push(function() {
          d3.componentDidUpdate(k2, b, m3);
        });
      } else C3 && !V2.getDerivedStateFromProps && d3.componentWillMount && d3.componentWillMount(), C3 && d3.componentDidMount && d3.__h.push(d3.componentDidMount);
      d3.context = L2, d3.props = M, d3.__P = t3, d3.__g &= -5, H2 = n.__r, q2 = C3 ? 25 : 0;
      do {
        d3.__g &= -9, H2 && H2(r3), s3 = d3.render(d3.props, d3.state = d3.__s, d3.context);
      } while (8 & d3.__g && ++q2 < 25);
      C3 && (y.push.apply(d3.__h, d3.__k), d3.__k = []), d3.state = d3.__s, d3.getChildContext && (i3 = _({}, i3, d3.getChildContext())), C3 && u3.__c && d3.getSnapshotBeforeUpdate && (m3 = d3.getSnapshotBeforeUpdate(k2, b)), A3 = s3 && s3.type === $2 && null == s3.key ? s3.props.children : s3, M.__P && (s3 = l3, f4 = (t3 = M.__P).namespaceURI, c3 = o4 = null, u3.props && u3.props.__P != t3 && (u3.__k.some(function(n2) {
        n2 && J(n2, n2);
      }), u3.__k = null), l3 = u3.__k ? S(u3, 0) : null), l3 = I(t3, w(A3) ? A3 : [A3], r3, u3, i3, f4, o4, e3, l3, c3, a4), M.__P && (r3.__e = null, l3 = s3), r3.__u &= -161, p3 && p3.some(g), d3.__h.length && e3.push(d3), 1 & d3.__g && (d3.__g &= -4);
    } catch (t4) {
      if (e3.length = v3, r3.__v = null, c3 || o4) if (t4 && t4.then) {
        if (r3.__u |= 128 | c3, o4) {
          for (~(T3 = o4.indexOf(l3 || void 0)) || (T3 = o4.length); (N2 = o4[T3 - 1]) && 8 == N2.nodeType; ) T3--;
          for (; T3 < o4.length; T3++) if (N2 = o4[T3]) if (o4[T3] = null, O) {
            if (N2 == P2) break;
          } else {
            if (8 != N2.nodeType) break;
            N2.data.startsWith("$s") && (P2 = B(O = N2));
          }
        }
        if (!O) {
          for (; l3 && 8 == l3.nodeType && l3.nextSibling; ) l3 = l3.nextSibling;
          O = l3;
        }
        (s3 = B(O = r3.__c.__z || (r3.__c.__z = O))) ? (r3.__e = O, l3 = s3) : r3.__e = l3, l3 = l3 && l3.nextSibling;
      } else o4 && o4.some(g);
      else r3.__e = u3.__e;
      r3.__k || (r3.__k = u3.__k || []), t4 && t4.then || D(r3), n.__e(t4, r3, u3);
    }
  } else l3 = r3.__e = F(u3.__e, r3, u3, i3, f4, o4, e3, c3, a4, t3);
  return (s3 = n.diffed) && s3(r3), l3;
}
function B(n2, t3) {
  if (n2 && 8 == n2.nodeType && n2.data.startsWith("$s")) for (var r3 = 1; n2 = n2.nextSibling; ) {
    if (8 == n2.nodeType) {
      if (n2.data.startsWith("$s")) r3++;
      else if (n2.data.startsWith("/$s") && !--r3) return n2;
    }
    t3 && t3.push(n2);
  }
}
function D(n2) {
  n2 && (n2.__c && (n2.__c.__g |= 4), n2.__k && n2.__k.some(D));
}
function E(t3, r3, u3) {
  for (var i3 = 0; i3 < u3.length; ) G(u3[i3++], u3[i3++], u3[i3++]);
  n.__c && n.__c(r3, t3), t3.some(function(r4) {
    try {
      t3 = r4.__h, r4.__h = [], t3.some(function(n2) {
        n2.call(r4);
      });
    } catch (t4) {
      n.__e(t4, r4.__v);
    }
  });
}
function F(t3, r3, u3, i3, f4, o4, e3, l3, c3, a4) {
  var s3, h3, y3, _3, k2, b, m3, M, $3 = u3.props || p, x2 = r3.props, C3 = r3.type;
  if ("svg" == C3 ? f4 = "http://www.w3.org/2000/svg" : "math" == C3 ? f4 = "http://www.w3.org/1998/Math/MathML" : f4 || (f4 = "http://www.w3.org/1999/xhtml"), o4) {
    for (s3 = 0; s3 < o4.length; s3++) if ((k2 = o4[s3]) && (C3 ? k2.localName == C3 : 3 == k2.nodeType)) {
      t3 = k2, o4[s3] = null;
      break;
    }
  }
  if (!t3) {
    if (M = a4.ownerDocument || document, !C3) return M.createTextNode(x2);
    t3 = M.createElementNS(f4, C3, x2.is ? x2 : a4), l3 && (n.__m && n.__m(r3, o4), l3 = false), o4 = null;
  }
  if (C3) {
    if (a4 = "template" == C3 && t3.content || t3, o4 = "textarea" == C3 && null != x2.defaultValue ? null : o4 && d.call(a4.childNodes), !l3 && o4) for ($3 = {}, s3 = 0; s3 < t3.attributes.length; s3++) $3[(k2 = t3.attributes[s3]).name] = k2.value;
    for (s3 in $3) k2 = $3[s3], "dangerouslySetInnerHTML" == s3 ? y3 = k2 : "children" == s3 || s3 in x2 || "value" == s3 && "defaultValue" in x2 || "checked" == s3 && "defaultChecked" in x2 || N(t3, s3, null, k2, f4);
    for (s3 in x2) k2 = x2[s3], "children" == s3 ? _3 = k2 : "dangerouslySetInnerHTML" == s3 ? h3 = k2 : "value" == s3 ? b = k2 : "checked" == s3 ? m3 = k2 : l3 && "function" != typeof k2 || $3[s3] === k2 || N(t3, s3, k2, $3[s3], f4);
    h3 ? (l3 || y3 && (h3.__html == y3.__html || h3.__html == t3.innerHTML) || (t3.innerHTML = h3.__html), r3.__k = []) : (y3 && (t3.textContent = ""), ("foreignObject" == C3 || "http://www.w3.org/1998/Math/MathML" == f4 && v.test(C3)) && (f4 = "http://www.w3.org/1999/xhtml"), I(a4, w(_3) ? _3 : [_3], r3, u3, i3, f4, o4, e3, o4 ? o4[0] : u3.__k && S(u3, 0), l3, c3), o4 && o4.some(g)), l3 && "textarea" != C3 || (s3 = "value", "progress" == C3 && null == b ? t3.removeAttribute(s3) : null == b || b === t3[s3] && ("progress" != C3 || b) || N(t3, s3, b, $3[s3], f4), s3 = "checked", null != m3 && m3 != t3[s3] && N(t3, s3, m3, $3[s3], f4));
  } else $3 === x2 || l3 && t3.data == x2 || (t3.data = x2);
  return t3;
}
function G(t3, r3, u3, i3) {
  try {
    "function" == typeof t3 ? r3 ? r3.__x = t3(r3) || 1 : i3 && (i3 = i3.__c || i3.__e) && (r3 = i3.__x) && (i3.__x = null, "function" == typeof r3 ? r3() : t3(null)) : t3.current = r3;
  } catch (t4) {
    n.__e(t4, u3);
  }
}
function J(t3, r3, u3) {
  var i3, f4, o4, e3;
  if (n.unmount && n.unmount(t3), !(i3 = t3.ref) || i3.current && i3.current != t3.__e || G(i3, null, r3, t3), i3 = t3.__c) {
    if (i3.componentWillUnmount) try {
      i3.componentWillUnmount();
    } catch (t4) {
      n.__e(t4, r3);
    }
    i3.__P = i3.__n = null;
  }
  if (i3 = t3.__k) for (e3 = 0; e3 < i3.length; e3++) i3[e3] && J(i3[e3], r3, "function" != typeof t3.type || u3 && !t3.props.__P);
  !u3 && (i3 = t3.__c) && (i3 = i3.__z) && (f4 = B(i3, o4 = [])) && (i3 == t3.__e && o4.some(g), g(f4), g(i3)), u3 || g(t3.__e), t3.__e = t3.__c = t3.__ = null;
}
function K(n2, t3, r3) {
  return this.constructor(n2, r3);
}
function Q(t3, r3) {
  var u3, i3, f4, o4;
  n.__ && n.__(t3, r3), 9 == r3.nodeType && (r3 = r3.documentElement), i3 = (u3 = t3 && 32 & t3.__u) ? null : r3.__k, r3.__k = m($2, { children: [t3] }), f4 = [], o4 = [], z(r3, r3.__k, i3 || p, p, r3.namespaceURI, i3 ? null : r3.firstChild ? d.call(r3.childNodes) : null, f4, i3 ? i3.__e : r3.firstChild, u3, o4), E(f4, r3.__k, o4), r3.__k.props.children = null;
}
function U(n2) {
  function t3(n3) {
    var r3, u3;
    return this.getChildContext || (r3 = /* @__PURE__ */ new Set(), (u3 = {})[t3.__c] = this, this.getChildContext = function() {
      return u3;
    }, this.shouldComponentUpdate = function(n4) {
      this.props.value != n4.value && r3.forEach(function(n5) {
        n5.__g |= 4, L(n5);
      });
    }, this.sub = function(n4) {
      r3.add(n4);
      var t4 = n4.componentWillUnmount;
      n4.componentWillUnmount = function() {
        r3.delete(n4), t4 && t4.call(n4);
      };
    }), n3.children;
  }
  return t3.__c = "__cC" + s++, t3.__ = n2, t3.Provider = (t3.Consumer = function(n3, t4) {
    return n3.children(t4);
  }).contextType = t3, t3;
}
function W(n2) {
  return n2.children;
}
function X(n2, t3) {
  return m(W, { __P: t3, children: n2 });
}
n = { __e: function(n2, t3, r3, u3) {
  for (var i3, o4, e3; t3 = t3.__; ) if ((i3 = t3.__c) && !(1 & i3.__g)) {
    i3.__g |= 4;
    try {
      if ((e3 = (o4 = i3.constructor) && o4.getDerivedStateFromError) && i3.setState(o4.getDerivedStateFromError(n2)), i3.componentDidCatch && (i3.componentDidCatch(n2, u3 || {}), e3 = 1), e3 && 8 & i3.__g) return void (i3.__g |= 2);
    } catch (t4) {
      n2 = t4;
    }
  }
  throw f = 0, n2;
} }, t = 0, r = function(n2) {
  return null != n2 && n2.constructor === h;
}, x.prototype.setState = function(n2, t3) {
  var r3 = this.__s;
  r3 && r3 != this.state || (r3 = this.__s = _({}, this.state)), "function" == typeof n2 && (n2 = n2(_({}, r3), this.props)), n2 && (_(r3, n2), this.__v && (t3 && this.__k.push(t3), L(this)));
}, x.prototype.forceUpdate = function(n2) {
  this.__v && (this.__g |= 4, n2 && this.__h.push(n2), L(this));
}, x.prototype.render = $2, u = [], f = 0, o = function(n2, t3) {
  return n2.__v.__b - t3.__v.__b;
}, e = /* @__PURE__ */ Symbol(), l = /(PointerCapture)$|Capture$/i, c = 0, a = {}, s = 0;

// node_modules/preact/hooks/dist/hooks.mjs
var t2;
var r2;
var u2;
var i2;
var o2 = Object.is;
var f2 = 0;
var c2 = [];
var e2 = [];
var a2 = n;
var v2 = a2.__b;
var l2 = a2.__r;
var m2 = a2.diffed;
var h2 = a2.__c;
var s2 = a2.unmount;
var p2 = a2.__;
function y2(n2, t3) {
  a2.__h && a2.__h(r2, n2, f2 || t3), f2 = 0;
  var u3 = r2.__H || (r2.__H = { __: [], __h: [] });
  return n2 >= u3.__.length && u3.__.push({}), u3.__[n2];
}
function d2(n2) {
  return f2 = 1, _2(G2, n2);
}
function _2(n2, u3, i3) {
  var f4 = y2(t2++, 2);
  if (f4.t = n2, !f4.__c && (f4.__ = [i3 ? i3(u3) : G2(void 0, u3), function(n3) {
    var t3 = (f4.__N || f4.__)[0], r3 = f4.t(t3, n3);
    o2(t3, r3) || (f4.__N = [r3, f4.__[1]], f4.__c.setState({}));
  }], f4.__c = r2, !r2.__f)) {
    r2.__f = true;
    var c3 = r2.shouldComponentUpdate;
    r2.shouldComponentUpdate = function(n3, t3, r3) {
      var u4 = this.__H;
      if (!u4) return true;
      var i4 = false, f5 = this.props != n3;
      if (u4.__.some(function(n4) {
        n4.__N && (i4 = true, o2(n4.__[0], n4.__N[0]) || (f5 = true));
      }), c3) {
        var e3 = c3.call(this, n3, t3, r3);
        return i4 ? e3 || f5 : e3;
      }
      return !i4 || f5;
    };
  }
  return f4.__;
}
function A2(n2, u3) {
  var i3 = y2(t2++, 3);
  !a2.__s && E2(i3.__H, u3) && (i3.__P = true, i3.__ = n2, i3.u = u3, r2.__H.__h.push(i3));
}
function F2(n2, u3) {
  var i3 = y2(t2++, 4);
  !a2.__s && E2(i3.__H, u3) && (i3.__P = false, i3.__ = n2, i3.u = u3, r2.__h.push(i3));
}
function T2(n2) {
  return f2 = 5, w2(function() {
    return { current: n2 };
  }, []);
}
function w2(n2, r3) {
  var u3 = y2(t2++, 7);
  return E2(u3.__H, r3) && (u3.__ = n2(), u3.__H = r3), u3.__;
}
function j2(n2) {
  var u3 = r2.context[n2.__c], i3 = y2(t2++, 9);
  return i3.c = n2, u3 ? (null == i3.__ && (i3.__ = true, u3.sub(r2)), u3.props.value) : n2.__;
}
function g2() {
  var n2;
  do {
    for (; n2 = e2.shift(); ) try {
      C2(n2);
    } catch (t4) {
      a2.__e(t4, { __: (n2 = n2.__P) && n2.__v });
    }
    for (; n2 = c2.shift(); ) {
      var t3 = n2.__H;
      if (n2.__P && t3) try {
        t3.__h.some(C2), t3.__h.some(D2), t3.__h = [];
      } catch (r3) {
        t3.__h = [], a2.__e(r3, n2.__v);
      }
    }
  } while (e2.length);
}
a2.__b = function(n2) {
  r2 = null, v2 && v2(n2);
}, a2.__ = function(n2, t3) {
  n2 && t3.__k && t3.__k.__m && (n2.__m = t3.__k.__m), p2 && p2(n2, t3);
}, a2.__r = function(n2) {
  l2 && l2(n2), t2 = 0;
  var i3 = (r2 = n2.__c).__H;
  i3 && (u2 == r2 ? r2.__h = [] : (i3.__h.some(C2), i3.__h.some(D2), t2 = 0), i3.__h = [], i3.__.some(function(n3) {
    n3.__N && (n3.__ = n3.__N), n3.u = n3.__N = void 0;
  })), u2 = r2;
}, a2.diffed = function(n2) {
  m2 && m2(n2);
  var t3 = n2.__c;
  t3 && t3.__H && (t3.__H.__h.length && B2(c2.push(t3)), t3.__H.__.some(function(n3) {
    n3.u && (n3.__H = n3.u);
  })), u2 = r2 = null;
}, a2.__c = function(n2, t3) {
  t3.some(function(n3) {
    try {
      n3.__h.some(C2), n3.__h = n3.__h.filter(function(n4) {
        return !n4.__ || D2(n4);
      });
    } catch (t4) {
      n3.__h = [function() {
        throw t4;
      }];
    }
  }), h2 && h2(n2, t3);
}, a2.unmount = function(n2) {
  s2 && s2(n2);
  var t3, r3, u3 = n2.__c;
  u3 && u3.__H && (u3.__H.__.some(function(u4) {
    try {
      if (u4.__P && u4.__c) {
        if (void 0 === r3) {
          for (r3 = n2.__; r3 && (!r3.__c || !r3.__c.__P); ) r3 = r3.__;
          r3 = r3 && r3.__c;
        }
        u4.__P = r3, B2(e2.push(u4));
      } else C2(u4);
    } catch (n3) {
      t3 = n3;
    }
  }), u3.__H = void 0, t3 && a2.__e(t3, u3.__v));
};
var k = "function" == typeof requestAnimationFrame;
function z2(n2) {
  var t3, r3 = function() {
    clearTimeout(u3), k && cancelAnimationFrame(t3), setTimeout(n2);
  }, u3 = setTimeout(r3, 35);
  k && (t3 = requestAnimationFrame(r3));
}
function B2(n2) {
  1 != n2 && i2 == a2.requestAnimationFrame || ((i2 = a2.requestAnimationFrame) || z2)(g2);
}
function C2(n2) {
  var t3 = r2, u3 = n2.__c;
  "function" == typeof u3 && (n2.__c = void 0, u3()), r2 = t3;
}
function D2(n2) {
  var t3 = r2;
  n2.__c = n2.__(), r2 = t3;
}
function E2(n2, t3) {
  return !n2 || n2.length != t3.length || t3.some(function(t4, r3) {
    return !o2(t4, n2[r3]);
  });
}
function G2(n2, t3) {
  return "function" == typeof t3 ? t3(n2) : t3;
}

// src/ui/context.js
var PanelContext = U(
  /** @type {PanelApi | null} */
  null
);
var usePanel = () => j2(PanelContext);

// node_modules/preact/jsx-runtime/dist/jsxRuntime.mjs
var f3 = /* @__PURE__ */ Symbol.for("pv");
var o3 = 0;
function a3(t3, e3, n2, u3, a4, i3) {
  e3 || (e3 = {});
  var c3, l3, p3 = e3;
  if ("ref" in p3 && "function" != typeof t3) for (l3 in p3 = {}, e3) "ref" == l3 ? c3 = e3[l3] : p3[l3] = e3[l3];
  var s3 = { type: t3, props: p3, key: n2, ref: c3, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: f3, __v: --o3, __i: -1, __u: 0 };
  return (a4 || i3) && (s3.__source = a4, s3.__self = i3), n.vnode && n.vnode(s3), s3;
}

// src/ui/icons.jsx
var PATHS = {
  x: "M6 6l12 12M18 6L6 18",
  chev: "M6 9l6 6 6-6",
  chevUp: "M6 15l6-6 6 6",
  chevLeft: "M15 6l-6 6 6 6",
  chevRight: "M9 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12l5 5 9-10",
  more: "M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  in: "M12 3v12M7 10l5 5 5-5M4 19h16",
  out: "M12 15V3M7 8l5-5 5 5M4 19h16",
  box: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10",
  history: "M12 7v5l3 2M3.5 9a9 9 0 1 1-.5 3M3 4v5h5",
  refresh: "M20 11a8 8 0 0 0-14.8-4L3 9M3 4v5h5M4 13a8 8 0 0 0 14.8 4L21 15M21 20v-5h-5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  broom: "M14 4l-4 8M6 13h10l2 7H4zM9 20v-3M13 20v-3",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  warn: "M12 4l9 16H3zM12 10v4M12 17h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  error: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6",
  ok: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  undo: "M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  book: "M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12",
  regex: "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  bug: "M8 10a4 4 0 0 1 8 0v4a4 4 0 0 1-8 0zM12 10v8M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 19l3-2M19 19l-3-2M10 6L9 4M14 6l1-2",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  braces: "M8 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M16 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1",
  palette: "M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.6.6.4 2.6-1.6 2.6zM7.5 11h.01M10 7h.01M15 7h.01M17.5 11h.01",
  chip: "M7 7h10v10H7zM10.5 10.5h3v3h-3zM9.5 7V4M14.5 7V4M9.5 20v-3M14.5 20v-3M7 9.5H4M7 14.5H4M20 9.5h-3M20 14.5h-3",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"
};
function Icon({ name, size = 16, class: className = "" }) {
  return /* @__PURE__ */ a3("svg", { class: `gvu-ico ${className}`, width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", children: /* @__PURE__ */ a3("path", { d: PATHS[name] }) });
}

// src/ui/kit.jsx
var cx = (...names) => names.filter(Boolean).join(" ");
function Button({ kind = "", size = "", icon, children, class: className = "", ...rest }) {
  return /* @__PURE__ */ a3("button", { type: "button", class: cx("btn", kind && `is-${kind}`, size && `is-${size}`, className), ...rest, children: [
    icon && /* @__PURE__ */ a3(Icon, { name: icon, size: 15 }),
    children
  ] });
}
function IconButton({ icon, label, class: className = "", ...rest }) {
  return /* @__PURE__ */ a3("button", { type: "button", class: cx("icon-btn", className), "aria-label": label, title: label, ...rest, children: /* @__PURE__ */ a3(Icon, { name: icon }) });
}
function Switch({ checked, onChange, label, disabled = false }) {
  return /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      role: "switch",
      class: "switch",
      "aria-checked": checked ? "true" : "false",
      "aria-label": label,
      disabled,
      onClick: () => onChange(!checked)
    }
  );
}
function useReadyAfterFirstPaint(trigger) {
  const [ready, setReady] = d2(false);
  A2(() => {
    if (ready || !trigger) return void 0;
    const frame = hostWindow.requestAnimationFrame(() => setReady(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, [trigger, ready]);
  return ready;
}
function useSlidingPill(containerRef, selector, deps) {
  const [pill, setPill] = d2(null);
  const measured = T2(false);
  F2(() => {
    const container = containerRef.current;
    if (!container) return void 0;
    const measure = () => {
      const selected = container.querySelector(selector);
      const first = !measured.current;
      measured.current = true;
      setPill((prev) => {
        if (!selected) return prev && { ...prev, on: false };
        const place = { x: selected.offsetLeft, y: selected.offsetTop, w: selected.offsetWidth, h: selected.offsetHeight, on: true };
        return prev?.on ? { ...prev, ...place } : { ...place, key: (prev?.key ?? 0) + 1, enter: !first };
      });
    };
    measure();
    const observer = new hostWindow.ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, deps);
  return pill;
}
function Segmented({ options, value, onChange, label, size = "", tabs = false, iconOnly = false, class: className = "" }) {
  const ref = T2(null);
  const pill = useSlidingPill(ref, '[data-on="true"]', [value, options.map((option2) => option2.label).join("\n")]);
  const ready = useReadyAfterFirstPaint(pill);
  const move = (event, step) => {
    const enabled = options.filter((option2) => !option2.disabled);
    const index = enabled.findIndex((option2) => option2.value === value);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    onChange(next.value);
    hostWindow.requestAnimationFrame(() => ref.current?.querySelector('[data-on="true"]')?.focus());
  };
  return /* @__PURE__ */ a3("div", { ref, class: cx("seg", size && `is-${size}`, iconOnly && "is-icons", ready && "is-ready", className), role: tabs ? "tablist" : "radiogroup", "aria-label": label, children: [
    pill?.on && /* @__PURE__ */ a3("span", { class: "seg-pill", style: { width: `${pill.w}px`, transform: `translateX(${pill.x}px)` } }),
    options.map((option2) => {
      const on = option2.value === value;
      return /* @__PURE__ */ a3(
        "button",
        {
          type: "button",
          role: tabs ? "tab" : "radio",
          "aria-selected": tabs ? String(on) : void 0,
          "aria-checked": tabs ? void 0 : String(on),
          "data-on": String(on),
          tabIndex: on ? 0 : -1,
          "aria-label": iconOnly ? option2.label : void 0,
          title: iconOnly ? option2.label : void 0,
          disabled: option2.disabled,
          onClick: () => onChange(option2.value),
          onKeyDown: (event) => {
            if (event.key === "ArrowRight") move(event, 1);
            else if (event.key === "ArrowLeft") move(event, -1);
          },
          children: [
            option2.icon && /* @__PURE__ */ a3(Icon, { name: option2.icon, size: iconOnly ? 17 : 15 }),
            !iconOnly && option2.label
          ]
        },
        option2.value
      );
    })
  ] });
}
function usePopover(open2, insideRefs, close) {
  const { pushLayer, root } = usePanel();
  A2(() => {
    if (!open2) return void 0;
    const pop = pushLayer(close);
    const onPointerDown = (event) => {
      const path2 = event.composedPath();
      if (![insideRefs].flat().some((ref) => ref.current && path2.includes(ref.current))) close();
    };
    root.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      pop();
      root.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [open2]);
}
function useOpensUp(open2, anchor, pop) {
  const [up, setUp] = d2(false);
  F2(() => {
    if (!open2 || !pop.current) {
      setUp(false);
      return;
    }
    const frame = anchor.current.closest(".body")?.getBoundingClientRect();
    if (!frame) return;
    const button = anchor.current.getBoundingClientRect();
    setUp(pop.current.getBoundingClientRect().bottom > frame.bottom && button.top - frame.top > frame.bottom - button.bottom);
  }, [open2]);
  return up;
}
function useListKeys(count, onPick) {
  const [active, setActive] = d2(-1);
  const onKeyDown = (event) => {
    if (count === 0) return;
    const keys = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in keys) {
      event.preventDefault();
      setActive((index) => (index + keys[event.key] + count) % count);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : count - 1);
    } else if ((event.key === "Enter" || event.key === " ") && active >= 0) {
      event.preventDefault();
      onPick(active);
    }
  };
  return { active, setActive, onKeyDown };
}
function Dropdown({ value, options, onChange, label, placeholder = "请选择", align, disabled = false, class: className = "" }) {
  const [open2, setOpen] = d2(false);
  const root = T2(null);
  const button = T2(null);
  const pop = T2(null);
  const up = useOpensUp(open2, root, pop);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  usePopover(open2, root, close);
  const pick = (index) => {
    onChange(options[index].value);
    close();
  };
  const keys = useListKeys(options.length, pick);
  A2(() => {
    if (open2) keys.setActive(Math.max(0, options.findIndex((option2) => option2.value === value)));
  }, [open2]);
  const current2 = options.find((option2) => option2.value === value);
  return /* @__PURE__ */ a3("div", { ref: root, class: cx("dd", open2 && "is-open", className), children: [
    /* @__PURE__ */ a3(
      "button",
      {
        ref: button,
        type: "button",
        class: "dd-btn",
        "aria-haspopup": "listbox",
        "aria-expanded": String(open2),
        "aria-label": label,
        disabled,
        onClick: () => setOpen(!open2),
        onKeyDown: (event) => {
          if (!open2 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setOpen(true);
          } else if (open2) keys.onKeyDown(event);
        },
        children: [
          /* @__PURE__ */ a3("span", { class: cx("label", !current2 && "faint"), children: current2 ? current2.label : placeholder }),
          /* @__PURE__ */ a3(Icon, { name: "chev", size: 15 })
        ]
      }
    ),
    open2 && /* @__PURE__ */ a3("div", { ref: pop, class: cx("pop", align === "right" && "is-right", up && "is-up"), role: "listbox", "aria-label": label, children: options.map((option2, index) => /* @__PURE__ */ a3(
      "button",
      {
        type: "button",
        role: "option",
        class: cx("pop-item", index === keys.active && "is-active"),
        "aria-selected": String(option2.value === value),
        onMouseEnter: () => keys.setActive(index),
        onClick: () => pick(index),
        children: [
          /* @__PURE__ */ a3("span", { children: option2.label }),
          option2.hint && /* @__PURE__ */ a3("span", { class: "hint", children: option2.hint })
        ]
      },
      option2.value
    )) })
  ] });
}
function Menu({ label, icon = "more", text, title, items, align = "right" }) {
  const panel = usePanel();
  const { layout } = panel;
  const [open2, setOpen] = d2(false);
  const root = T2(null);
  const sheet = T2(null);
  const button = T2(null);
  const pop = T2(null);
  const sheetMode = layout === "phone" && !root.current?.closest(".toolbar");
  const up = useOpensUp(open2 && !sheetMode, root, pop);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  usePopover(open2, [root, sheet], close);
  const actions = items.filter((item) => item !== "-" && !item.disabled);
  const pick = (item) => {
    close();
    item.onSelect();
  };
  const keys = useListKeys(actions.length, (index) => pick(actions[index]));
  A2(() => {
    if (open2 && layout === "desk") keys.setActive(0);
  }, [open2]);
  const list = items.map((item, index) => {
    if (item === "-") return /* @__PURE__ */ a3("div", { class: "pop-sep", role: "separator" }, `sep${index}`);
    const actionIndex = actions.indexOf(item);
    return /* @__PURE__ */ a3(
      "button",
      {
        type: "button",
        role: "menuitem",
        class: cx("pop-item", item.danger && "is-danger", actionIndex >= 0 && actionIndex === keys.active && "is-active"),
        disabled: item.disabled,
        onMouseEnter: () => keys.setActive(actionIndex),
        onClick: () => pick(item),
        children: [
          item.icon && /* @__PURE__ */ a3(Icon, { name: item.icon, size: 15 }),
          /* @__PURE__ */ a3("span", { children: item.label }),
          item.hint && /* @__PURE__ */ a3("span", { class: "hint", children: item.hint })
        ]
      },
      item.label
    );
  });
  return /* @__PURE__ */ a3("div", { ref: root, class: "dd", children: [
    /* @__PURE__ */ a3(
      "button",
      {
        ref: button,
        type: "button",
        class: text ? "btn is-ghost is-sm" : "icon-btn",
        "aria-label": label,
        title: label,
        "aria-haspopup": "menu",
        "aria-expanded": String(open2),
        onClick: () => setOpen(!open2),
        onKeyDown: (event) => open2 && keys.onKeyDown(event),
        children: [
          /* @__PURE__ */ a3(Icon, { name: icon, size: text ? 15 : void 0 }),
          text && /* @__PURE__ */ a3("span", { class: "menu-text", children: text })
        ]
      }
    ),
    open2 && !sheetMode && /* @__PURE__ */ a3("div", { ref: pop, class: cx("pop", align === "right" && "is-right", up && "is-up"), role: "menu", "aria-label": label, style: { minWidth: "220px" }, children: list }),
    open2 && sheetMode && X(
      /* @__PURE__ */ a3("div", { class: "sheet-bg", onClick: (event) => event.target === event.currentTarget && close(), children: /* @__PURE__ */ a3("div", { ref: sheet, class: "sheet", role: "menu", "aria-label": label, children: [
        title && /* @__PURE__ */ a3("div", { class: "sheet-title", children: title }),
        list
      ] }) }),
      panel.root.querySelector(".gvu")
    )
  ] });
}
var BANNER_ICONS = { warn: "warn", err: "error", ok: "ok", info: "info" };
function Banner({ kind = "info", children, actions }) {
  return /* @__PURE__ */ a3("div", { class: `banner is-${kind}`, role: kind === "err" || kind === "warn" ? "alert" : "status", children: [
    /* @__PURE__ */ a3(Icon, { name: BANNER_ICONS[kind] }),
    /* @__PURE__ */ a3("div", { class: "text", children: [
      children,
      actions && /* @__PURE__ */ a3("div", { class: "acts", children: actions })
    ] })
  ] });
}
function Empty({ icon = "db", title, children }) {
  return /* @__PURE__ */ a3("div", { class: "empty", children: [
    /* @__PURE__ */ a3(Icon, { name: icon, size: 28 }),
    /* @__PURE__ */ a3("div", { children: title }),
    children && /* @__PURE__ */ a3("div", { class: "acts", children })
  ] });
}
var Badge = ({ kind = "", children }) => /* @__PURE__ */ a3("span", { class: cx("badge", kind && `is-${kind}`), children });
function Section({ title, hint, children }) {
  return /* @__PURE__ */ a3("section", { class: "section", children: [
    title && /* @__PURE__ */ a3("h3", { class: "section-title", children: [
      title,
      hint && /* @__PURE__ */ a3("span", { class: "hint", children: hint })
    ] }),
    children
  ] });
}
var Group = ({ children }) => /* @__PURE__ */ a3("div", { class: "group", children });
function Row({ label, hint, wide = false, children }) {
  return /* @__PURE__ */ a3("div", { class: cx("row", wide && "is-wide"), children: [
    /* @__PURE__ */ a3("span", { class: "row-label", children: [
      /* @__PURE__ */ a3("span", { children: label }),
      hint && /* @__PURE__ */ a3("span", { class: "hint", children: hint })
    ] }),
    children && /* @__PURE__ */ a3("span", { class: "row-ctl", children })
  ] });
}
function SearchField({ value, onInput, placeholder = "搜索", label }) {
  return /* @__PURE__ */ a3("label", { class: "search", children: [
    /* @__PURE__ */ a3(Icon, { name: "search", size: 15 }),
    /* @__PURE__ */ a3("input", { class: "input", type: "search", value, placeholder, "aria-label": label ?? placeholder, onInput: (event) => onInput(event.currentTarget.value) })
  ] });
}
var Spinner = ({ label = "正在加载" }) => /* @__PURE__ */ a3("span", { class: "spinner", role: "status", "aria-label": label });
var LOADING_DELAY_MS = 200;
function useDelayed(active) {
  const [late, setLate] = d2(false);
  A2(() => {
    setLate(false);
    if (!active) return void 0;
    const timer = setTimeout(() => setLate(true), LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [active]);
  return active && late;
}
function Skeleton({ rows = 4 }) {
  if (!useDelayed(true)) return null;
  return /* @__PURE__ */ a3("div", { "aria-hidden": "true", style: { display: "grid", gap: "14px", padding: "6px 2px" }, children: Array.from({ length: rows }, (_3, index) => /* @__PURE__ */ a3("div", { class: "skel", style: { width: `${88 - index * 17 % 40}%` } }, index)) });
}

// src/ui/pages/data/draft.js
var pointer = (segments) => segments.map((segment) => `/${escapeSegment(segment)}`).join("");
var valueAt2 = (data, segments) => segments.reduce((current2, key) => isPlainObject(current2) && Object.hasOwn(current2, key) ? current2[key] : void 0, data);
function setAt(data, segments, value) {
  if (segments.length === 0) return value;
  const [head, ...rest] = segments;
  return { ...data, [head]: setAt(data[head], rest, value) };
}
var createDraft = (data) => ({ data: structuredClone(data), origins: {} });
var setValue = (draft, segments, value) => ({ ...draft, data: setAt(draft.data, segments, value) });
var originOf = (origins, parent, name) => {
  const names = origins[parent] ?? {};
  return Object.hasOwn(names, name) ? names[name] : name;
};
function moveOrigins(origins, from, to) {
  return Object.fromEntries(
    Object.entries(origins).flatMap(([key, names]) => {
      if (key !== from && !key.startsWith(`${from}/`)) return [[key, names]];
      return to === null ? [] : [[to + key.slice(from.length), names]];
    })
  );
}
function withName(origins, parent, name, origin) {
  const names = { ...origins[parent] };
  if (origin === void 0) delete names[name];
  else names[name] = origin;
  return { ...origins, [parent]: names };
}
function renameMember(draft, parentSegments, from, to) {
  const parent = pointer(parentSegments);
  const origin = originOf(draft.origins, parent, from);
  const moved = moveOrigins(draft.origins, `${parent}/${escapeSegment(from)}`, `${parent}/${escapeSegment(to)}`);
  const members = Object.fromEntries(Object.entries(valueAt2(draft.data, parentSegments)).map(([key, value]) => [key === from ? to : key, value]));
  return { data: setAt(draft.data, parentSegments, members), origins: withName(withName(moved, parent, from), parent, to, origin) };
}
function addMember(draft, parentSegments, name, value) {
  const parent = pointer(parentSegments);
  return { data: setAt(draft.data, parentSegments, { ...valueAt2(draft.data, parentSegments), [name]: value }), origins: withName(draft.origins, parent, name, null) };
}
function removeMember(draft, parentSegments, name) {
  const parent = pointer(parentSegments);
  const members = { ...valueAt2(draft.data, parentSegments) };
  delete members[name];
  const origins = withName(moveOrigins(draft.origins, `${parent}/${escapeSegment(name)}`, null), parent, name);
  return { data: setAt(draft.data, parentSegments, members), origins };
}
function originSegments(schema, origins, segments) {
  let node = schema;
  const result = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (node.kind === "branch") {
      node = node.children[segment];
      result.push(segment);
    } else if (node.kind === "dynamic") {
      const origin = originOf(origins, pointer(segments.slice(0, index)), segment);
      if (origin === null) return null;
      node = node.item;
      result.push(origin);
    } else return null;
  }
  return result;
}
function changeAt(schema, loaded, draft, segments) {
  const origin = originSegments(schema, draft.origins, segments);
  if (origin === null) return "new";
  if (segments.length > 0 && origin.at(-1) !== segments.at(-1)) return "renamed";
  return sameData(valueAt2(loaded, origin), valueAt2(draft.data, segments)) ? null : "changed";
}
function revertLeaf(schema, loaded, draft, segments) {
  return setValue(draft, segments, structuredClone(valueAt2(loaded, originSegments(schema, draft.origins, segments))));
}
var changesOf = (schema, loaded, draft) => diffData(schema, loaded, draft.data, draft.origins);
function collectErrors(node, value, segments = [], out = {}) {
  if (node.kind === "leaf") {
    const problem = leafError(node, value);
    if (problem) out[pointer(segments)] = problem;
    return out;
  }
  const children = node.kind === "branch" ? Object.entries(node.children) : Object.keys(value ?? {}).map((key) => [key, node.item]);
  for (const [key, child] of children) collectErrors(child, value?.[key], [...segments, key], out);
  return out;
}
function memberNameError(name, siblings, noun = "成员") {
  if (name === "") return "名称不能为空";
  if (/[.[\]]/.test(name)) return "名称不能包含 . [ ]";
  if (FORBIDDEN_NAMES.has(name)) return "名称不能使用保留字";
  if (siblings.includes(name)) return `已有同名${noun}`;
  return null;
}
function newMember(itemNode, presets, name) {
  return isPlainObject(presets) && Object.hasOwn(presets, name) ? structuredClone(presets[name]) : defaultValue(itemNode);
}
function parseNumber(text) {
  const trimmed = String(text).trim();
  const number = trimmed === "" ? NaN : Number(trimmed);
  return Number.isFinite(number) ? number : null;
}
var clamp = (leaf, number) => leaf.min === void 0 ? number : Math.min(Math.max(number, leaf.min), leaf.max);
function limitText(leaf, value) {
  if ((leaf.type === "int" || leaf.type === "num") && leaf.min !== void 0) return { text: `${leaf.min}–${leaf.max}`, over: false };
  if (leaf.type === "str" && leaf.maxLength !== void 0) {
    const count = [...value].length;
    return { text: `${count}/${leaf.maxLength}`, over: count > leaf.maxLength };
  }
  if (leaf.type === "str[]" && leaf.maxItems !== void 0) return { text: `${value.length}/${leaf.maxItems}`, over: value.length > leaf.maxItems };
  return null;
}
function stepOf(leaf) {
  if (leaf.type === "int" || leaf.min === void 0 || leaf.max <= leaf.min) return 1;
  return 10 ** (Math.floor(Math.log10(leaf.max - leaf.min)) - 2);
}
function stepValue(leaf, value, direction) {
  const step = stepOf(leaf);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return clamp(leaf, Number((value + step * direction).toFixed(decimals)));
}
function parseSource(schema, text, read) {
  let raw;
  try {
    raw = read(text);
  } catch (error) {
    return { ok: false, error: `无法解析：${error.message}` };
  }
  return normalizeValue(schema, raw);
}

// src/ui/pages/data/tree.jsx
var collapsedById = /* @__PURE__ */ new Map();
function useCollapsed(id) {
  const [closed, setClosed] = d2(() => collapsedById.get(id) ?? /* @__PURE__ */ new Set());
  const toggle = (path2) => {
    const next = new Set(closed);
    if (next.has(path2)) next.delete(path2);
    else next.add(path2);
    collapsedById.set(id, next);
    setClosed(next);
  };
  return { closed, toggle };
}
function useRowKeys() {
  const keys = T2(/* @__PURE__ */ new Map());
  const count = T2(0);
  return {
    keyOf: (name) => {
      if (!keys.current.has(name)) keys.current.set(name, ++count.current);
      return keys.current.get(name);
    },
    rename: (from, to) => {
      keys.current.set(to, keys.current.get(from));
      keys.current.delete(from);
    }
  };
}
function Group2({ segments, label, count = null, change = null, actions, title, fold, children }) {
  const path2 = pointer(segments);
  const open2 = !fold.closed.has(path2);
  return /* @__PURE__ */ a3("div", { class: cx("dv-group", change && "is-changed"), children: [
    /* @__PURE__ */ a3("div", { class: "dv-head", children: [
      title ?? /* @__PURE__ */ a3("button", { type: "button", class: "dv-toggle", "aria-expanded": String(open2), onClick: () => fold.toggle(path2), children: [
        /* @__PURE__ */ a3(Icon, { name: "chev", size: 14, class: "dv-chev" }),
        /* @__PURE__ */ a3("span", { class: "dv-label", children: label }),
        count !== null && /* @__PURE__ */ a3("span", { class: "dv-count num", children: count })
      ] }),
      actions && /* @__PURE__ */ a3("span", { class: "dv-head-acts", children: actions })
    ] }),
    open2 && /* @__PURE__ */ a3("div", { class: "dv-kids", children })
  ] });
}
function Runs({ items }) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 0) out.push(/* @__PURE__ */ a3("div", { class: "dv-rows", children: run }, `rows-${out.length}`));
    run = [];
  };
  for (const [isLeaf, element] of items) {
    if (isLeaf) run.push(element);
    else {
      flush();
      out.push(element);
    }
  }
  flush();
  return out;
}
function LeafValue({ value }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return /* @__PURE__ */ a3("span", { class: "faint", children: "—" });
    return /* @__PURE__ */ a3("span", { class: "dv-tags", children: value.map((item, index) => /* @__PURE__ */ a3("span", { class: "dv-tag", children: typeof item === "string" ? item : JSON.stringify(item) }, index)) });
  }
  if (typeof value === "number") return /* @__PURE__ */ a3("span", { class: "num", children: value });
  if (typeof value === "boolean") return /* @__PURE__ */ a3("span", { children: value ? "是" : "否" });
  if (value === "") return /* @__PURE__ */ a3("span", { class: "faint", children: "—" });
  return /* @__PURE__ */ a3("span", { children: typeof value === "string" ? value : JSON.stringify(value) });
}
function Entries({ value, node, segments, fold }) {
  const items = Object.entries(value).map(([key, child]) => {
    const childNode = node?.kind === "branch" ? node.children[key] : node?.kind === "dynamic" ? node.item : void 0;
    const path2 = [...segments, key];
    if (isPlainObject(child)) {
      const count = childNode?.kind === "dynamic" ? Object.keys(child).length : null;
      return [
        false,
        /* @__PURE__ */ a3(Group2, { segments: path2, label: key, count, fold, children: /* @__PURE__ */ a3(Entries, { value: child, node: childNode, segments: path2, fold }) }, key)
      ];
    }
    return [
      true,
      /* @__PURE__ */ a3("div", { class: "dv-row", children: [
        /* @__PURE__ */ a3("span", { class: "dv-key", children: key }),
        /* @__PURE__ */ a3("span", { class: "dv-val", children: /* @__PURE__ */ a3(LeafValue, { value: child }) })
      ] }, key)
    ];
  });
  return /* @__PURE__ */ a3(Runs, { items });
}
function ViewTree({ id, value, schema }) {
  const fold = useCollapsed(id);
  return /* @__PURE__ */ a3("div", { class: "dv", children: isPlainObject(value) ? /* @__PURE__ */ a3(Entries, { value, node: schema, segments: [], fold }) : /* @__PURE__ */ a3("div", { class: "dv-rows", children: /* @__PURE__ */ a3("div", { class: "dv-row", children: /* @__PURE__ */ a3("span", { class: "dv-val", children: /* @__PURE__ */ a3(LeafValue, { value }) }) }) }) });
}

// src/ui/pages/data/editor.jsx
var SEGMENTED_MAX_OPTIONS = 4;
var SEGMENTED_MAX_CHARS = 12;
var LONG_TEXT = 40;
var Limit = ({ info }) => info && /* @__PURE__ */ a3("span", { class: cx("dv-limit num", info.over && "is-over"), children: info.text });
function NumberField({ leaf, value, onChange, label, disabled, invalid, limit }) {
  const [text, setText] = d2(String(value));
  const focused = T2(false);
  A2(() => {
    if (!focused.current) setText(String(value));
  }, [value]);
  const current2 = typeof value === "number" ? value : clamp(leaf, 0);
  const step = (direction) => {
    const next = stepValue(leaf, current2, direction);
    setText(String(next));
    onChange(next);
  };
  const nonNegative = leaf.min !== void 0 && leaf.min >= 0;
  return /* @__PURE__ */ a3("span", { class: "dv-numfield", children: [
    /* @__PURE__ */ a3("button", { type: "button", class: "dv-step", "aria-label": `${label}减少`, disabled: disabled || leaf.min !== void 0 && current2 <= leaf.min, onClick: () => step(-1), children: /* @__PURE__ */ a3(Icon, { name: "minus", size: 14 }) }),
    /* @__PURE__ */ a3(
      "input",
      {
        class: cx("input dv-num", invalid && "is-invalid"),
        type: "text",
        inputMode: nonNegative ? leaf.type === "int" ? "numeric" : "decimal" : void 0,
        value: text,
        "aria-label": label,
        "aria-invalid": invalid ? "true" : void 0,
        disabled,
        onFocus: () => {
          focused.current = true;
        },
        onInput: (event) => {
          const raw = event.currentTarget.value;
          setText(raw);
          const number = parseNumber(raw);
          onChange(number === null ? raw : number);
        },
        onBlur: (event) => {
          focused.current = false;
          const number = parseNumber(event.currentTarget.value);
          if (number === null) return;
          const bounded = clamp(leaf, number);
          setText(String(bounded));
          if (bounded !== number) onChange(bounded);
        }
      }
    ),
    /* @__PURE__ */ a3("button", { type: "button", class: "dv-step", "aria-label": `${label}增加`, disabled: disabled || leaf.max !== void 0 && current2 >= leaf.max, onClick: () => step(1), children: /* @__PURE__ */ a3(Icon, { name: "plus", size: 14 }) }),
    /* @__PURE__ */ a3(Limit, { info: limit })
  ] });
}
function TextField({ leaf, value, onChange, label, disabled, limit }) {
  const [long] = d2(() => (leaf.maxLength ?? 0) > LONG_TEXT || value.length > LONG_TEXT || value.includes("\n"));
  const props = { value, "aria-label": label, disabled, onInput: (event) => onChange(event.currentTarget.value) };
  return /* @__PURE__ */ a3("span", { class: cx("dv-text", long && "is-long"), children: [
    long ? /* @__PURE__ */ a3("textarea", { class: "textarea", rows: 3, ...props }) : /* @__PURE__ */ a3("input", { class: "input", type: "text", ...props }),
    /* @__PURE__ */ a3(Limit, { info: limit })
  ] });
}
function TagsField({ leaf, value, onChange, label, disabled, limit }) {
  const [text, setText] = d2("");
  const full = leaf.maxItems !== void 0 && value.length >= leaf.maxItems;
  const add = (event) => {
    const item = event.currentTarget.value.trim();
    if (item === "") return;
    onChange([...value, item]);
    setText("");
  };
  return /* @__PURE__ */ a3("span", { class: "dv-tags", children: [
    value.map((item, index) => /* @__PURE__ */ a3("span", { class: "dv-tag", children: [
      item,
      /* @__PURE__ */ a3("button", { type: "button", "aria-label": `移除 ${item}`, disabled, onClick: () => onChange(value.filter((_3, position) => position !== index)), children: /* @__PURE__ */ a3(Icon, { name: "x", size: 12 }) })
    ] }, `${index}:${item}`)),
    !full && /* @__PURE__ */ a3(
      "input",
      {
        class: "dv-tag-add",
        type: "text",
        placeholder: "添加",
        "aria-label": `添加${label}`,
        value: text,
        disabled,
        onInput: (event) => setText(event.currentTarget.value),
        onKeyDown: (event) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          add(event);
        },
        onBlur: add
      }
    ),
    /* @__PURE__ */ a3(Limit, { info: limit })
  ] });
}
function EnumField({ leaf, value, onChange, label, disabled }) {
  const options = leaf.options.map((option2) => ({ value: option2, label: option2, disabled }));
  if (leaf.options.length <= SEGMENTED_MAX_OPTIONS && leaf.options.join("").length <= SEGMENTED_MAX_CHARS) {
    return /* @__PURE__ */ a3(Segmented, { size: "sm", label, options, value, onChange });
  }
  return /* @__PURE__ */ a3(Dropdown, { label, options, value, onChange, disabled });
}
function LeafControl({ leaf, ...props }) {
  switch (leaf.type) {
    case "int":
    case "num":
      return /* @__PURE__ */ a3(NumberField, { leaf, ...props });
    case "bool":
      return /* @__PURE__ */ a3(Switch, { checked: props.value, onChange: props.onChange, label: props.label, disabled: props.disabled });
    case "enum":
      return /* @__PURE__ */ a3(EnumField, { leaf, ...props });
    case "str[]":
      return /* @__PURE__ */ a3(TagsField, { leaf, ...props });
    default:
      return /* @__PURE__ */ a3(TextField, { leaf, ...props });
  }
}
function NameInput({ initial = "", siblings, label, onDone }) {
  const { pushLayer } = usePanel();
  const [text, setText] = d2(initial);
  const [error, setError] = d2(null);
  const input = T2(null);
  const done = T2(false);
  const finish = (name) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  A2(() => {
    input.current?.focus();
    input.current?.select();
    return pushLayer(() => finish(null));
  }, []);
  const submit = () => {
    if (done.current) return;
    const name = input.current.value.trim();
    if (name === "" || name === initial) return finish(null);
    const problem = memberNameError(name, siblings);
    if (problem) setError(problem);
    else finish(name);
  };
  return /* @__PURE__ */ a3("span", { class: "dv-name", children: [
    /* @__PURE__ */ a3(
      "input",
      {
        ref: input,
        class: cx("input", error && "is-invalid"),
        type: "text",
        value: text,
        "aria-label": label,
        "aria-invalid": error ? "true" : void 0,
        onInput: (event) => {
          setText(event.currentTarget.value);
          setError(null);
        },
        onKeyDown: (event) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          submit();
        },
        onBlur: submit
      }
    ),
    error && /* @__PURE__ */ a3("span", { class: "field-error", children: error })
  ] });
}
function MemberMenu({ name, onRename, onRemove }) {
  return /* @__PURE__ */ a3(
    Menu,
    {
      label: `${name} 的操作`,
      title: name,
      items: [
        { label: "改名", icon: "edit", onSelect: onRename },
        { label: "删除", icon: "trash", danger: true, onSelect: onRemove }
      ]
    }
  );
}
function LeafRow({ label, leaf, segments, ctx, member }) {
  const { layout } = usePanel();
  const [renaming, setRenaming] = d2(false);
  const value = valueAt2(ctx.draft.data, segments);
  const change = changeAt(ctx.schema, ctx.loaded, ctx.draft, segments);
  const error = ctx.errors[pointer(segments)];
  const limit = limitText(leaf, value);
  const phone = layout === "phone";
  const wide = ["str", "str[]", "enum"].includes(leaf.type) || member && ["int", "num"].includes(leaf.type);
  const key = renaming ? /* @__PURE__ */ a3(
    NameInput,
    {
      initial: label,
      siblings: member.siblings,
      label: `${label} 的新名称`,
      onDone: (name) => {
        setRenaming(false);
        if (name !== null) member.onRename(name);
      }
    }
  ) : /* @__PURE__ */ a3("span", { class: "dv-title", children: label });
  return /* @__PURE__ */ a3("div", { class: cx("dv-row", change && "is-changed", wide && "is-wide"), children: [
    /* @__PURE__ */ a3("span", { class: "dv-key", children: [
      key,
      phone && /* @__PURE__ */ a3(Limit, { info: limit })
    ] }),
    /* @__PURE__ */ a3("span", { class: "dv-val", children: /* @__PURE__ */ a3(
      LeafControl,
      {
        leaf,
        value,
        label,
        disabled: ctx.disabled,
        invalid: Boolean(error),
        limit: phone ? null : limit,
        onChange: (next) => ctx.update((draft) => setValue(draft, segments, next))
      }
    ) }),
    change === "changed" && /* @__PURE__ */ a3(IconButton, { icon: "undo", label: `还原 ${label}`, class: "dv-revert", disabled: ctx.disabled, onClick: () => ctx.update((draft) => revertLeaf(ctx.schema, ctx.loaded, draft, segments)) }),
    member && !renaming && /* @__PURE__ */ a3(MemberMenu, { name: label, onRename: () => setRenaming(true), onRemove: member.onRemove }),
    error && /* @__PURE__ */ a3("span", { class: "field-error dv-error", children: error })
  ] });
}
function NodeGroup({ label, node, segments, ctx, member }) {
  const [renaming, setRenaming] = d2(false);
  const [adding, setAdding] = d2(false);
  const value = valueAt2(ctx.draft.data, segments);
  const names = node.kind === "dynamic" ? Object.keys(value) : [];
  const startAdding = () => {
    const path2 = pointer(segments);
    if (ctx.fold.closed.has(path2)) ctx.fold.toggle(path2);
    setAdding(true);
  };
  const title = renaming ? /* @__PURE__ */ a3(
    NameInput,
    {
      initial: label,
      siblings: member.siblings,
      label: `${label} 的新名称`,
      onDone: (name) => {
        setRenaming(false);
        if (name !== null) member.onRename(name);
      }
    }
  ) : void 0;
  const actions = /* @__PURE__ */ a3($2, { children: [
    node.kind === "dynamic" && /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", icon: "plus", disabled: ctx.disabled || adding, onClick: startAdding, children: "添加" }),
    member && !renaming && /* @__PURE__ */ a3(MemberMenu, { name: label, onRename: () => setRenaming(true), onRemove: member.onRemove })
  ] });
  const change = segments.length > 0 ? changeAt(ctx.schema, ctx.loaded, ctx.draft, segments) : null;
  return /* @__PURE__ */ a3(
    Group2,
    {
      segments,
      label,
      count: node.kind === "dynamic" ? names.length : null,
      change: change === "new" || change === "renamed" ? change : null,
      title,
      actions,
      fold: ctx.fold,
      children: [
        /* @__PURE__ */ a3(Children, { node, segments, ctx }),
        adding && /* @__PURE__ */ a3("div", { class: "dv-rows", children: /* @__PURE__ */ a3("div", { class: "dv-row", children: /* @__PURE__ */ a3(
          NameInput,
          {
            siblings: names,
            label: `${label} 的新成员名称`,
            onDone: (name) => {
              setAdding(false);
              if (name !== null) ctx.update((draft) => addMember(draft, segments, name, newMember(node.item, valueAt2(ctx.defaults, segments), name)));
            }
          }
        ) }) })
      ]
    }
  );
}
function Node({ label, node, segments, ctx, member }) {
  if (node.kind === "leaf") return /* @__PURE__ */ a3(LeafRow, { label, leaf: node, segments, ctx, member });
  return /* @__PURE__ */ a3(NodeGroup, { label, node, segments, ctx, member });
}
function Children({ node, segments, ctx }) {
  const rows = useRowKeys();
  if (node.kind === "branch") {
    const items2 = Object.entries(node.children).map(([key, child]) => [
      child.kind === "leaf",
      /* @__PURE__ */ a3(Node, { label: key, node: child, segments: [...segments, key], ctx }, key)
    ]);
    return /* @__PURE__ */ a3(Runs, { items: items2 });
  }
  const names = Object.keys(valueAt2(ctx.draft.data, segments));
  const items = names.map((name) => [
    node.item.kind === "leaf",
    /* @__PURE__ */ a3(
      Node,
      {
        label: name,
        node: node.item,
        segments: [...segments, name],
        ctx,
        member: {
          siblings: names.filter((other) => other !== name),
          onRename: (next) => {
            rows.rename(name, next);
            ctx.update((draft) => renameMember(draft, segments, name, next));
          },
          onRemove: () => ctx.update((draft) => removeMember(draft, segments, name))
        }
      },
      rows.keyOf(name)
    )
  ]);
  return /* @__PURE__ */ a3(Runs, { items });
}
function Editor({ id, foldKey = id, ...props }) {
  const fold = useCollapsed(foldKey);
  const ctx = { ...props, fold };
  const { schema } = props;
  return /* @__PURE__ */ a3("div", { class: "dv is-edit", children: schema.kind === "dynamic" ? /* @__PURE__ */ a3(NodeGroup, { label: id, node: schema, segments: [], ctx }) : /* @__PURE__ */ a3(Children, { node: schema, segments: [], ctx }) });
}

// src/ui/pages/data.jsx
var GENERATING_POLL_MS = 1e3;
var GENERATING_NOTICE = "正在生成，结束后可修改";
var MODES = [
  { value: "view", label: "查看", icon: "eye" },
  { value: "edit", label: "编辑", icon: "edit" },
  { value: "source", label: "源码", icon: "braces" }
];
var OP_SIGNS = { add: ["+", "is-add"], remove: ["−", "is-del"], replace: ["~", "is-mod"], move: ["→", "is-mod"] };
function useGenerating() {
  const [generating, setGenerating] = d2(isGenerating);
  A2(() => {
    const timer = hostWindow.setInterval(() => setGenerating(isGenerating()), GENERATING_POLL_MS);
    return () => hostWindow.clearInterval(timer);
  }, []);
  return generating;
}
function brief(value) {
  if (Array.isArray(value)) return `[${value.join("、")}]`;
  if (value !== null && typeof value === "object") return "{…}";
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}
function DiffList({ changes }) {
  return /* @__PURE__ */ a3("div", { class: "data-diff", role: "list", "aria-label": "修改差异", children: changes.map((change, index) => {
    const [sign, kind] = OP_SIGNS[change.op];
    return /* @__PURE__ */ a3("div", { class: "data-diff-row", role: "listitem", children: [
      /* @__PURE__ */ a3("span", { class: cx("op", kind), "aria-hidden": "true", children: sign }),
      change.op === "move" ? /* @__PURE__ */ a3("span", { class: "path", children: [
        change.from,
        " → ",
        change.path
      ] }) : /* @__PURE__ */ a3("span", { class: "path", children: change.path }),
      change.op === "replace" && /* @__PURE__ */ a3("span", { class: "from", children: brief(change.old) }),
      (change.op === "replace" || change.op === "add") && /* @__PURE__ */ a3("span", { class: "to", children: brief(change.value) })
    ] }, index);
  }) });
}
function SourceEditor({ text, onInput, error, disabled, label = "数据源码" }) {
  return /* @__PURE__ */ a3("div", { class: "data-source", children: [
    error && /* @__PURE__ */ a3(Banner, { kind: "err", children: error }),
    /* @__PURE__ */ a3(
      "textarea",
      {
        class: cx("textarea", error && "is-invalid"),
        spellcheck: false,
        "aria-label": label,
        value: text,
        disabled,
        onInput: (event) => onInput(event.currentTarget.value)
      }
    )
  ] });
}
var idNavItems = (items) => items.map((entry) => ({ key: entry.id, label: entry.id, meta: entry.mounted ? void 0 : "未挂载" }));
function DataPage() {
  const { layout, params, confirm, ask, navigate, setLeaveGuard, setSubNav } = usePanel();
  const [load, setLoad] = d2({ status: "loading" });
  const [selected, setSelected] = d2(params.id ?? null);
  const [mode, setMode] = d2("view");
  const [draft, setDraft] = d2(null);
  const [sourceText, setSourceText] = d2(null);
  const [busy, setBusy] = d2(false);
  const [saveError, setSaveError] = d2(null);
  const [showDiff, setShowDiff] = d2(false);
  const generating = useGenerating();
  const page = load.status === "ready" ? load.page : null;
  const items = page?.items ?? [];
  const item = items.find((entry) => entry.id === selected) ?? items[0] ?? null;
  const editable = Boolean(item?.schema && item.data !== null && !item.blocker);
  const currentMode = editable ? mode : "view";
  const initialSource = w2(() => item?.data == null ? "" : JSON.stringify(item.data, null, 2), [item]);
  const source = sourceText ?? initialSource;
  const parsed = w2(() => currentMode === "source" && sourceText !== null ? parseSource(item.schema, sourceText, readJsonOrYaml) : null, [currentMode, sourceText, item]);
  const editDraft = draft ?? (editable ? createDraft(item.data) : null);
  const changes = w2(() => {
    if (currentMode === "edit" && draft) return changesOf(item.schema, item.data, draft);
    if (parsed?.ok) return diffData(item.schema, item.data, parsed.value);
    return [];
  }, [currentMode, draft, parsed, item]);
  const errors = w2(() => currentMode === "edit" && draft ? collectErrors(item.schema, draft.data) : {}, [currentMode, draft, item]);
  const errorCount = currentMode === "source" ? parsed && !parsed.ok ? 1 : 0 : Object.keys(errors).length;
  const dirty = currentMode === "edit" ? changes.length > 0 || errorCount > 0 : currentMode === "source" ? sourceText !== null && sourceText !== initialSource : false;
  const dirtyRef = T2(dirty);
  dirtyRef.current = dirty;
  const itemRef = T2(item);
  itemRef.current = item;
  const reload = async () => {
    try {
      setLoad({ status: "ready", page: await readDataPage() });
    } catch (error) {
      logWarn("读取数据失败", error);
      setLoad({ status: "error", message: error.message });
    }
  };
  const refresh = async () => {
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
    await reload();
  };
  A2(() => {
    reload();
  }, []);
  const askDiscard = () => confirm({ title: "放弃未保存的修改？", confirmLabel: "放弃", cancelLabel: "继续编辑", danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  A2(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);
  const wasGenerating = T2(generating);
  A2(() => {
    if (wasGenerating.current && !generating && !dirtyRef.current) refresh();
    wasGenerating.current = generating;
  }, [generating]);
  const select = async (id) => {
    if (id === itemRef.current?.id || !await mayDiscard()) return;
    setSelected(id);
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
  };
  A2(() => {
    if (params.id) select(params.id);
  }, [params.id]);
  const changeMode = async (next) => {
    if (next === currentMode || !await mayDiscard()) return;
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
    setMode(next);
  };
  A2(() => {
    if (load.status === "loading") return;
    if (layout !== "desk" || items.length === 0) {
      setSubNav(null);
      return;
    }
    setSubNav({ items: idNavItems(items), current: item.id, onSelect: select });
  }, [layout, page, item?.id]);
  const run = (task) => async () => {
    if (!await mayDiscard()) return;
    setBusy(true);
    try {
      await runMaintenance(task)();
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  const save = async () => {
    if (busy || generating || errorCount > 0 || changes.length === 0) return;
    const [desired, origins] = currentMode === "edit" ? [draft.data, draft.origins] : [parsed.value, void 0];
    setBusy(true);
    setSaveError(null);
    try {
      const { floor, adjusted } = await saveManualEdit(item.id, desired, page.snapshot, origins);
      notifier.success(`已保存到第 ${floor} 楼`, "GVU");
      if (adjusted) notifier.info("部分数值超出范围，已取边界", "GVU");
      await refresh();
    } catch (error) {
      if (error.stale) {
        notifier.warning(error.message, "GVU");
        await refresh();
      } else {
        if (error.retrySnapshot) setLoad({ status: "ready", page: { ...page, snapshot: error.retrySnapshot } });
        logWarn("保存修改失败", error);
        setSaveError(error.message);
        notifier.error(error.message, "GVU");
      }
    } finally {
      setBusy(false);
    }
  };
  const clearId = async () => {
    const id = item.id;
    const ok2 = await confirm({ title: `清除 ${id} 的数据？`, body: `本聊天所有楼层中的 ${id} 数据将被删除，无法恢复。`, confirmLabel: "清除", danger: true });
    if (!ok2) return;
    const { changed, saved } = await clearStoredIds([id], page.snapshot.chatKey);
    if (saved) notifier.success(`已清除 ${id}，共 ${changed} 条候选回复的数据`, "GVU");
    else notifier.warning(`已清除 ${id}，但聊天未能保存`, "GVU");
  };
  const retryClear = async () => {
    if (await retryClearSave(page.snapshot.chatKey)) notifier.success("聊天已保存", "GVU");
    else notifier.error("聊天仍未保存成功，请稍后再试", "GVU");
  };
  const menuItems = [
    { label: "重新处理变量", icon: "refresh", disabled: busy, onSelect: run(() => reprocessLatest(confirm)) },
    ...readExtraModel().enabled ? [{ label: "重新解析变量", icon: "chip", disabled: busy, onSelect: run(() => parseAgain(confirm)) }] : [],
    {
      label: "重演楼层…",
      icon: "history",
      disabled: busy,
      onSelect: run(async () => {
        const text = await ask({ title: "从第几楼开始重演？", value: "0", type: "number", label: "起始楼层", confirmLabel: "下一步" });
        if (text !== null) await replayFrom(text.trim() === "" ? 0 : Number(text), confirm);
      })
    },
    { label: "重新读取初始变量", icon: "book", disabled: busy, onSelect: run(reloadInit) },
    { label: "清理旧楼层", icon: "broom", disabled: busy, onSelect: run(() => clearOld(confirm)) },
    ...item && !item.mounted && !item.active ? ["-", { label: "清除此 ID 的数据", icon: "trash", danger: true, disabled: busy || Boolean(page.blocked), onSelect: run(clearId) }] : []
  ];
  const menu = /* @__PURE__ */ a3(Menu, { label: "维护", title: "维护", items: menuItems });
  const phone = layout === "phone";
  const floorBadge = page && page.floor >= 0 && /* @__PURE__ */ a3(Badge, { children: phone ? `${page.floor} 楼` : `第 ${page.floor} 楼` });
  const modeSwitch = item && /* @__PURE__ */ a3(
    Segmented,
    {
      size: phone ? "" : "sm",
      iconOnly: phone,
      class: "data-modes",
      label: "视图",
      options: MODES.map((option2) => ({ ...option2, icon: phone ? option2.icon : void 0, disabled: option2.value !== "view" && !editable })),
      value: currentMode,
      onChange: changeMode
    }
  );
  const crumb = item && layout === "desk" ? ["变量", item.id] : ["变量"];
  if (load.status === "loading") {
    return /* @__PURE__ */ a3(Page, { crumb: ["变量"], children: /* @__PURE__ */ a3(Skeleton, { rows: 6 }) });
  }
  if (load.status === "error") {
    return /* @__PURE__ */ a3(Page, { crumb: ["变量"], children: /* @__PURE__ */ a3(Empty, { icon: "warn", title: load.message, children: /* @__PURE__ */ a3(Button, { onClick: reload, children: "重试" }) }) });
  }
  if (!page.chat) {
    return /* @__PURE__ */ a3(Page, { crumb: ["变量"], children: /* @__PURE__ */ a3(Empty, { title: "当前没有打开的聊天" }) });
  }
  const blockedSave = generating ? GENERATING_NOTICE : errorCount > 0 ? currentMode === "source" ? "源码有误" : `${errorCount} 项有误` : null;
  const footer = (dirty || saveError) && currentMode !== "view" && /* @__PURE__ */ a3("div", { class: "data-pending", children: [
    layout === "desk" && showDiff && changes.length > 0 && /* @__PURE__ */ a3(DiffList, { changes }),
    /* @__PURE__ */ a3("div", { class: "data-pending-row", children: [
      layout === "desk" && /* @__PURE__ */ a3("span", { class: cx("foot-info", (blockedSave || saveError) && "is-err"), role: "status", children: saveError ?? blockedSave ?? `${changes.length} 项修改` }),
      layout === "desk" && changes.length > 0 && /* @__PURE__ */ a3(Button, { kind: "ghost", "aria-expanded": String(showDiff), onClick: () => setShowDiff(!showDiff), children: showDiff ? "收起差异" : "查看差异" }),
      /* @__PURE__ */ a3(Button, { kind: "ghost", disabled: busy, onClick: refresh, children: "放弃" }),
      /* @__PURE__ */ a3(Button, { kind: "primary", disabled: busy || Boolean(blockedSave) || changes.length === 0, onClick: save, children: [
        busy && /* @__PURE__ */ a3(Spinner, { label: "正在保存" }),
        layout === "phone" ? blockedSave ?? `保存 ${changes.length} 项修改` : "保存"
      ] })
    ] }),
    layout === "phone" && saveError && /* @__PURE__ */ a3("div", { class: "field-error", role: "alert", children: saveError })
  ] });
  return /* @__PURE__ */ a3(
    Page,
    {
      crumb,
      lead: phone && item && /* @__PURE__ */ a3(
        Dropdown,
        {
          class: "data-id",
          label: "ID",
          value: item.id,
          options: items.map((entry) => ({ value: entry.id, label: entry.id, hint: entry.mounted ? void 0 : "未挂载" })),
          onChange: select
        }
      ),
      badge: !phone && floorBadge,
      actions: /* @__PURE__ */ a3($2, { children: [
        modeSwitch,
        menu
      ] }),
      footer,
      children: [
        page.unsaved.length > 0 && /* @__PURE__ */ a3(Banner, { kind: "warn", actions: /* @__PURE__ */ a3(Button, { size: "sm", icon: "refresh", disabled: busy, onClick: run(retryClear), children: "重新保存" }), children: [
          "已清除 ",
          page.unsaved.join("、"),
          "，但聊天未能保存。"
        ] }),
        page.blocked && /* @__PURE__ */ a3(Banner, { kind: "err", children: page.blocked }),
        !item && /* @__PURE__ */ a3(Empty, { title: "当前聊天没有 GVU 数据", children: /* @__PURE__ */ a3(Button, { onClick: () => navigate("package"), children: "导入 GVU 包" }) }),
        item?.blocker && /* @__PURE__ */ a3(Banner, { kind: "info", children: item.blocker }),
        item && generating && currentMode !== "view" && /* @__PURE__ */ a3(Banner, { kind: "info", children: GENERATING_NOTICE }),
        item && /* @__PURE__ */ a3("div", { class: "data-content", children: [
          phone && floorBadge && /* @__PURE__ */ a3("span", { class: "data-floor", children: floorBadge }),
          currentMode === "view" && (item.data === null ? /* @__PURE__ */ a3(Empty, { title: "没有数据" }) : /* @__PURE__ */ a3(ViewTree, { id: item.id, value: item.data, schema: item.schema }, item.id)),
          currentMode === "edit" && /* @__PURE__ */ a3(
            Editor,
            {
              id: item.id,
              schema: item.schema,
              loaded: item.data,
              defaults: item.defaults,
              draft: editDraft,
              update: (change) => setDraft((current2) => change(current2 ?? createDraft(item.data))),
              errors,
              disabled: busy
            },
            item.id
          ),
          currentMode === "source" && /* @__PURE__ */ a3(SourceEditor, { text: source, onInput: setSourceText, error: parsed && !parsed.ok ? parsed.error : null, disabled: busy })
        ] })
      ]
    }
  );
}

// src/package.js
var PACKAGE_VERSION = 1;
var MAX_PACKAGE_BYTES = 20 * 1024 * 1024;
var MAX_ENTRIES_PER_BOOK = 2e4;
var MAX_JSON_DEPTH = 64;
var ILLEGAL_FILE_CHARS = /[\/?<>\\:*|"\u0000-\u001f\u0080-\u009f]/;
var WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
var FILE_NAME_BYTES = 255;
var RENAME_SUFFIX_BYTES = 4;
var VALID_PLACEMENTS = /* @__PURE__ */ new Set([1, 2, 3, 5, 6]);
var REGEX_BOOLEAN_FIELDS = ["disabled", "markdownOnly", "promptOnly", "runOnEdit"];
var RESERVED_PACKAGE_NAMES = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var isNonEmptyString = (value) => typeof value === "string" && value.trim() !== "";
var isTemporaryRegex = (script) => typeof script?.scriptName === "string" && script.scriptName.startsWith("​");
var nameKey = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
var utf8Bytes = (text) => new TextEncoder().encode(text).length;
function fileNameProblem(name, { reserveSuffix = true } = {}) {
  if (ILLEGAL_FILE_CHARS.test(name)) return "含有不能用作文件名的字符";
  if (/^\.+$/.test(name) || /[. ]$/.test(name)) return "不能以点或空格结尾";
  if (WINDOWS_RESERVED.test(name)) return "是 Windows 保留的文件名";
  if (utf8Bytes(`${name}.json`) + (reserveSuffix ? RENAME_SUFFIX_BYTES : 0) > FILE_NAME_BYTES) return "过长";
  return null;
}
function tooDeep(value, depth = 0) {
  if (depth > MAX_JSON_DEPTH) return true;
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).some((child) => tooDeep(child, depth + 1));
}
function buildPackage(meta, worldbooks, regexes) {
  return {
    gvu包: PACKAGE_VERSION,
    名称: meta.名称,
    版本: meta.版本 ?? "",
    作者: meta.作者 ?? "",
    世界书: worldbooks.map(({ name, data, regexNames }) => ({ 名称: name, 正则: regexNames, 内容: data })),
    正则: regexes
  };
}
function validateRegex(regex, label) {
  if (!isPlainObject(regex)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(regex.scriptName)) errors.push(`${label}缺少名称 scriptName`);
  else if (isTemporaryRegex(regex)) errors.push(`${label}的名称以临时正则专用的零宽空格（U+200B）开头，请改名后再试`);
  if (typeof regex.findRegex !== "string" || regex.findRegex === "") errors.push(`${label}缺少查找正则 findRegex`);
  if (typeof regex.replaceString !== "string") errors.push(`${label}的替换内容 replaceString 不是字符串`);
  if (!Array.isArray(regex.placement) || !regex.placement.every((value) => VALID_PLACEMENTS.has(value))) {
    errors.push(`${label}的作用范围 placement 含有无效的取值`);
  }
  for (const field of REGEX_BOOLEAN_FIELDS) {
    if (regex[field] !== void 0 && typeof regex[field] !== "boolean") errors.push(`${label}的 ${field} 不是布尔值`);
  }
  if (regex.trimStrings !== void 0 && !(Array.isArray(regex.trimStrings) && regex.trimStrings.every((item) => typeof item === "string"))) {
    errors.push(`${label}的 trimStrings 不是字符串数组`);
  }
  if (regex.substituteRegex !== void 0 && ![0, 1, 2].includes(regex.substituteRegex)) errors.push(`${label}的 substituteRegex 取值无效`);
  for (const field of ["minDepth", "maxDepth"]) {
    const value = regex[field];
    if (value !== void 0 && value !== null && value !== "" && !Number.isInteger(value)) errors.push(`${label}的 ${field} 不是整数`);
  }
  return errors;
}
function entryProblem(entry) {
  if (!isPlainObject(entry)) return "不是对象";
  if (entry.content !== void 0 && typeof entry.content !== "string") return "的 content 不是字符串";
  if (entry.comment !== void 0 && typeof entry.comment !== "string") return "的 comment 不是字符串";
  for (const field of ["key", "keysecondary"]) {
    if (entry[field] !== void 0 && !(Array.isArray(entry[field]) && entry[field].every((item) => typeof item === "string"))) {
      return `的 ${field} 不是字符串数组`;
    }
  }
  return null;
}
function entryUid(entry, key) {
  const raw = entry?.uid === void 0 ? key : entry.uid;
  const uid = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
  return Number.isSafeInteger(uid) && uid >= 0 ? uid : null;
}
function validateWorldbook(book, label, regexNames, schemaIds) {
  if (!isPlainObject(book)) return [`${label}不是对象`];
  const errors = [];
  if (!isNonEmptyString(book.名称)) errors.push(`${label}缺少名称`);
  else if (fileNameProblem(book.名称)) errors.push(`${label}的名称“${book.名称}”${fileNameProblem(book.名称)}`);
  if (!isPlainObject(book.内容) || !isPlainObject(book.内容.entries)) {
    errors.push(`${label}的内容不是世界书（缺少 entries）`);
  } else {
    const entries2 = Object.entries(book.内容.entries);
    const uids = /* @__PURE__ */ new Set();
    if (entries2.length > MAX_ENTRIES_PER_BOOK) errors.push(`${label}的条目超过 ${MAX_ENTRIES_PER_BOOK} 条`);
    for (const [index, [key, entry]] of entries2.entries()) {
      const problem = entryProblem(entry);
      if (problem) {
        errors.push(`${label}的第 ${index + 1} 个条目${problem}`);
        continue;
      }
      const uid = entryUid(entry, key);
      if (uid === null) errors.push(`${label}的第 ${index + 1} 个条目缺少有效的 uid`);
      else if (uids.has(uid)) errors.push(`${label}的条目 uid ${uid} 重复`);
      else uids.add(uid);
      const matched = matchEntryComment(entry.comment ?? "");
      if (matched?.kind !== "structure") continue;
      const result = parseStructureEntry(entry.content ?? "", matched.id);
      if (!result.ok) errors.push(`${label}的 ${entry.comment} 不合格：${result.error}`);
      if (schemaIds.has(matched.id)) errors.push(`${label}的 ${entry.comment} 与包内其他结构条目的 ID 重复`);
      schemaIds.add(matched.id);
    }
  }
  if (!Array.isArray(book.正则) || !book.正则.every((name) => typeof name === "string")) {
    errors.push(`${label}的配对正则不是名称列表`);
  } else {
    for (const name of book.正则) {
      if (!regexNames.has(name)) errors.push(`${label}配对的正则“${name}”不在包内`);
    }
  }
  return errors;
}
function validatePackage(raw) {
  if (!isPlainObject(raw)) return { ok: false, errors: ["文件内容不是 GVU 包"] };
  if (tooDeep(raw)) return { ok: false, errors: [`包内数据嵌套超过 ${MAX_JSON_DEPTH} 层`] };
  if (!Object.hasOwn(raw, "gvu包")) return { ok: false, errors: ["这不是 GVU 包（缺少 gvu包 字段）"] };
  if (raw.gvu包 !== PACKAGE_VERSION) return { ok: false, errors: [`包格式版本应为 ${PACKAGE_VERSION}，实际为 ${JSON.stringify(raw.gvu包)}`] };
  const errors = [];
  if (!isNonEmptyString(raw.名称)) errors.push("包缺少名称");
  else if (RESERVED_PACKAGE_NAMES.has(raw.名称)) errors.push(`包名不能是“${raw.名称}”`);
  for (const field of ["版本", "作者"]) {
    if (raw[field] !== void 0 && typeof raw[field] !== "string") errors.push(`包的${field}不是字符串`);
  }
  if (!Array.isArray(raw.世界书) || !Array.isArray(raw.正则)) {
    return { ok: false, errors: [...errors, "包缺少世界书或正则列表"] };
  }
  if (raw.世界书.length + raw.正则.length === 0) errors.push("包内没有世界书，也没有正则");
  const regexNames = /* @__PURE__ */ new Set();
  raw.正则.forEach((regex, index) => {
    const label = `第 ${index + 1} 条正则`;
    errors.push(...validateRegex(regex, label));
    if (!isNonEmptyString(regex?.scriptName)) return;
    if (regexNames.has(regex.scriptName)) errors.push(`正则名称“${regex.scriptName}”重复，配对无法区分`);
    regexNames.add(regex.scriptName);
  });
  const bookNames = /* @__PURE__ */ new Set();
  const schemaIds = /* @__PURE__ */ new Set();
  raw.世界书.forEach((book, index) => {
    errors.push(...validateWorldbook(book, `第 ${index + 1} 本世界书`, regexNames, schemaIds));
    if (!isNonEmptyString(book?.名称)) return;
    if (bookNames.has(nameKey(book.名称))) errors.push(`世界书名称“${book.名称}”重复`);
    bookNames.add(nameKey(book.名称));
  });
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, pkg: { ...raw, 世界书: raw.世界书.map(withEntryDefaults), 正则: raw.正则.map(withRegexDefaults) } };
}
function withEntryDefaults(book) {
  const entries2 = Object.fromEntries(
    Object.entries(book.内容.entries).map(([key, entry]) => [
      key,
      { ...entry, uid: entry.uid ?? entryUid(entry, key), key: entry.key ?? [], keysecondary: entry.keysecondary ?? [] }
    ])
  );
  return { ...book, 内容: { ...book.内容, entries: entries2 } };
}
function withRegexDefaults(regex) {
  return { trimStrings: [], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: false, minDepth: null, maxDepth: null, ...regex };
}
var MAX_RENAME_NUMBER = 999;
function claimFreeName(name, taken, usable = () => true) {
  for (let number = 1; number <= MAX_RENAME_NUMBER; number += 1) {
    const candidate = number === 1 ? name : `${name}_${number}`;
    if (taken.has(nameKey(candidate)) || !usable(candidate)) continue;
    taken.add(nameKey(candidate));
    return candidate;
  }
  return null;
}
function regexStage(regex) {
  if (regex.markdownOnly && regex.promptOnly) return "显示和提示词，不改写正文";
  if (regex.markdownOnly) return "仅显示";
  if (regex.promptOnly) return "仅提示词";
  return "直接改写保存的正文";
}

// src/tavern-io.js
var PENDING_SAVE_WAIT_MS = 1500;
var st = () => hostWindow.SillyTavern.getContext();
async function postJson(url, body) {
  const response = await hostWindow.fetch(url, { method: "POST", headers: st().getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} 返回 ${response.status}`);
  return response.json();
}
var readSettings = () => postJson("/api/settings/get", {});
function settingsForRound() {
  let response;
  return () => response ??= readSettings();
}
var incompleteSettings = (saved) => new Error("酒馆返回的设置不完整，请停用其他扩展后重试", { cause: `返回的字段：${Object.keys(Object(saved)).join("、") || "无"}` });
function globalRegexesIn(saved) {
  if (typeof saved?.settings !== "string") throw incompleteSettings(saved);
  return persistentRegexes(JSON.parse(saved.settings)?.extension_settings?.regex ?? []);
}
function worldNamesIn(saved) {
  if (!Array.isArray(saved?.world_names)) throw incompleteSettings(saved);
  return saved.world_names;
}
async function checkSettings() {
  const saved = await readSettings();
  globalRegexesIn(saved);
  worldNamesIn(saved);
}
var sameJson = (a4, b) => JSON.stringify(a4) === JSON.stringify(b);
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var PRESET_SETTING_KEYS = {
  openai: ["openai_settings", "openai_setting_names"],
  textgenerationwebui: ["textgenerationwebui_presets", "textgenerationwebui_preset_names"],
  kobold: ["koboldai_settings", "koboldai_setting_names"],
  novel: ["novelai_settings", "novelai_setting_names"]
};
function currentLocations() {
  const ctx = st();
  const presetManager = ctx.getPresetManager();
  const presetName = presetManager?.getSelectedPresetName();
  const character = ctx.characterId === void 0 ? null : ctx.characters[ctx.characterId];
  return {
    全局: { 类型: "全局" },
    预设: presetName && isNamedPreset(presetManager, presetName) ? { 类型: "预设", api: presetManager.apiId, 目标: presetName } : null,
    角色: character ? { 类型: "角色", avatar: character.avatar, 目标: character.name } : null
  };
}
function isNamedPreset(presetManager, name) {
  const names = presetManager?.getPresetList()?.preset_names;
  if (!names) return false;
  return Array.isArray(names) ? names.includes(name) : Object.hasOwn(names, name);
}
function locationLabel(location) {
  if (location.类型 === "全局") return "全局";
  if (location.类型 === "预设") return `预设 · ${location.目标}`;
  return `角色 · ${location.目标}`;
}
var persistentRegexes = (scripts) => scripts.filter((script) => !isTemporaryRegex(script));
function readRegexes(location) {
  const ctx = st();
  let scripts;
  if (location.类型 === "全局") scripts = ctx.extensionSettings.regex;
  else if (location.类型 === "预设") {
    scripts = ctx.getPresetManager(location.api)?.readPresetExtensionField({ name: location.目标, path: "regex_scripts" });
  } else scripts = ctx.characters.find((character) => character.avatar === location.avatar)?.data?.extensions?.regex_scripts;
  if (!Array.isArray(scripts)) return [];
  return location.类型 === "全局" ? persistentRegexes(scripts) : scripts;
}
async function writeRegexes(location, scripts) {
  const ctx = st();
  if (location.类型 === "全局") {
    ctx.extensionSettings.regex = [...scripts, ...ctx.extensionSettings.regex.filter(isTemporaryRegex)];
    ctx.saveSettingsDebounced();
    return;
  }
  if (location.类型 === "预设") {
    await ctx.getPresetManager(location.api).writePresetExtensionField({ name: location.目标, path: "regex_scripts", value: scripts });
    return;
  }
  const index = ctx.characters.findIndex((character) => character.avatar === location.avatar);
  if (index < 0) throw new Error(`找不到角色“${location.目标}”`);
  await ctx.writeExtensionField(index, "regex_scripts", scripts);
}
async function fetchCharacterRegexes(avatar) {
  const character = await postJson("/api/characters/get", { avatar_url: avatar });
  if (!character?.data) throw new Error("读取完整角色卡失败");
  const scripts = character.data.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}
async function loadRegexes(location, getSettings = readSettings) {
  if (location.类型 === "角色") return fetchCharacterRegexes(location.avatar);
  const saved = await getSettings();
  if (location.类型 === "全局") return globalRegexesIn(saved);
  const keys = PRESET_SETTING_KEYS[location.api];
  if (!Array.isArray(saved?.[keys[1]])) throw incompleteSettings(saved);
  const index = saved[keys[1]].indexOf(location.目标);
  if (index < 0) throw new Error(`服务器上没有预设“${location.目标}”`);
  const preset = saved[keys[0]][index];
  const scripts = (typeof preset === "string" ? JSON.parse(preset) : preset)?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}
function pageMatchesServer(location, server) {
  return location.类型 === "角色" || sameData(readRegexes(location), server);
}
function describeMismatch(page, server) {
  if (page.length !== server.length) return `本页 ${page.length} 条，服务器上 ${server.length} 条`;
  const index = page.findIndex((script, at) => !sameData(script, server[at]));
  const fields = Object.keys({ ...page[index], ...server[index] }).filter((key) => !sameData(page[index]?.[key], server[index]?.[key]));
  return `第 ${index + 1} 条（${page[index]?.scriptName ?? "无名"}）的 ${fields.join("、")} 不同`;
}
function reportMismatch(location, server) {
  logWarn(`写入正则前核对不一致（${locationLabel(location)}）：${describeMismatch(readRegexes(location), server)}`);
  return "本页的正则与服务器上的不一致（可能有尚未保存的修改，或在其他窗口改过），请稍候或刷新页面后重试";
}
function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === "全局") return true;
  if (location.类型 === "预设") return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}
var SELF_SYNCED_REGEX_LIST = ".bai-bai-regex-vue-list";
async function refreshRegexView(notices, location, problem) {
  if (hostDocument.body.dataset.generating === "true") {
    notices.add(`${problem}，请在回复生成结束后刷新页面`);
    return;
  }
  try {
    await st().reloadCurrentChat();
  } catch (error) {
    logWarn("更新正则后重新载入聊天失败", error);
    notices.add(`${problem}，请刷新页面`);
    return;
  }
  if (location.类型 !== "角色" && hostDocument.querySelector(SELF_SYNCED_REGEX_LIST)) notices.add(`${problem}，请刷新页面`);
}
async function serverWorldNames(getSettings = readSettings) {
  return worldNamesIn(await getSettings());
}
var readBook = (name) => postJson("/api/worldinfo/get", { name });
var worldInfoModule = () => importHostModule("scripts/world-info.js");
async function flushWorldbook(name, { forEdit = false } = {}) {
  if (!isTauriTavern()) return null;
  const host = await worldInfoModule();
  if (typeof host.flushWorldInfoSaves !== "function" || typeof host.saveWorldInfo !== "function" || !host.worldInfoCache) {
    throw new Error("当前 TauriTavern 未提供世界书保存队列，请检查宿主版本");
  }
  const before = forEdit && host.worldInfoCache.get(name);
  try {
    await host.flushWorldInfoSaves("gvu", [name]);
  } catch (error) {
    throw new Error(`世界书“${name}”的待保存修改未能写入：${error.message}`);
  }
  if (!forEdit) return null;
  return async (book) => {
    if (!sameData(before, host.worldInfoCache.get(name))) {
      throw Object.assign(new Error(`世界书“${name}”在读取期间有新修改，请重新读取`), { stale: true });
    }
    try {
      await host.saveWorldInfo(name, structuredClone(book), true);
    } catch (error) {
      throw new Error(`世界书“${name}”保存未确认，TauriTavern 可能重试：${error.message}`);
    }
    if (!sameData(book, host.worldInfoCache.get(name))) {
      throw new Error(`世界书“${name}”在保存期间有新修改，已保留编辑器内容，请重新读取`);
    }
  };
}
async function refreshWorldbookCache(name, saved) {
  const worldInfo = await worldInfoModule();
  if (isTauriTavern()) {
    if (!saved || !worldInfo.worldInfoCache.has(name)) return;
    if (!sameData(worldInfo.worldInfoCache.get(name), saved)) return `世界书“${name}”的编辑器与磁盘内容不同，已保留编辑器内容，请核对`;
  } else if (saved) {
    if (worldInfo.worldInfoCache?.has(name)) worldInfo.worldInfoCache.set(name, structuredClone(saved));
  } else worldInfo.worldInfoCache?.delete(name);
  markWorldbookChanged();
  const selected = hostDocument.getElementById("world_editor_select")?.selectedOptions[0];
  if (!selected?.value || selected.text !== name) return;
  st().reloadWorldInfoEditor?.(name);
}
async function hasUnsavedEdits(name, server) {
  const { worldInfoCache } = await worldInfoModule();
  return Boolean(worldInfoCache?.has(name)) && !sameData(worldInfoCache.get(name), server);
}
async function refreshWorldbookList(names) {
  const { world_names, selected_world_info } = await worldInfoModule();
  if (sameJson(world_names, names)) return;
  if (!Array.isArray(world_names)) throw new Error("酒馆的世界书名单尚未初始化");
  const globalSelect = hostDocument.getElementById("world_info");
  const editor = hostDocument.getElementById("world_editor_select");
  const selected = editor.selectedOptions[0];
  const editing = selected?.value ? selected.text : null;
  for (const select of [globalSelect, editor]) {
    for (const option2 of Array.from(select.options)) if (option2.value !== "") option2.remove();
  }
  world_names.splice(0, world_names.length, ...names);
  names.forEach((name, index) => {
    globalSelect.add(new hostWindow.Option(name, String(index), false, selected_world_info.includes(name)));
    editor.add(new hostWindow.Option(name, String(index), false, name === editing));
  });
}

// src/update-check.js
var NOTICE_URL = "https://github.com/git-yafaya/GlobalVariableUpdate/blob/main/NOTICE.md";
var REPO = "git-yafaya/GlobalVariableUpdate";
var HOSTS = ["cdn.jsdelivr.net", "testingcf.jsdelivr.net"];
var TIMEOUT_MS = 8e3;
var DOWNLOAD_TIMEOUT_MS = 6e4;
var VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
var BANNER = /^\/\/ GlobalVarUpdate（GVU）(\d+\.\d+\.\d+)：/;
var INSTALL_REF = /(\/gh\/git-yafaya\/GlobalVariableUpdate@)([^/'"`]+)(?=\/dist\/gvu\.js)/g;
var NUMERIC_REF = /^\d+(\.\d+){0,2}$/;
var SCRIPT_TYPES = ["global", "preset", "character"];
var PENDING_KEY = "gvu_pending_update";
function compareVersions(a4, b) {
  const pa = String(a4).match(VERSION)?.slice(1).map(Number);
  const pb = String(b).match(VERSION)?.slice(1).map(Number);
  if (!pa || !pb) throw new Error(`无法比较版本号 ${a4} 与 ${b}`);
  for (let i3 = 0; i3 < 3; i3++) if (pa[i3] !== pb[i3]) return pa[i3] - pb[i3];
  return 0;
}
async function request(url, { cache, timeout, read }, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetchImpl(url, { cache, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}
async function readFrom(host, fetchImpl) {
  const { version } = await request(
    `https://${host}/gh/${REPO}@latest/package.json`,
    { cache: "no-store", timeout: TIMEOUT_MS, read: (response) => response.json() },
    fetchImpl
  );
  if (!VERSION.test(String(version))) throw new Error("版本号格式不对");
  return version;
}
async function checkForUpdate(current2, fetchImpl = globalThis.fetch) {
  let lastError;
  for (const host of HOSTS) {
    try {
      const latest = await readFrom(host, fetchImpl);
      return { latest, newer: compareVersions(latest, current2) > 0 };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
function retarget(text, latest) {
  const refs = [...text.matchAll(INSTALL_REF)].map((match) => match[2]);
  if (refs.length === 0 || !refs.every((ref) => ref === "latest" || NUMERIC_REF.test(ref))) return null;
  return text.replace(INSTALL_REF, (_3, head, ref) => head + (ref === "latest" ? ref : latest.split(".").slice(0, ref.split(".").length).join(".")));
}
function findOwnScript() {
  const id = getScriptId();
  for (const type of SCRIPT_TYPES) {
    const script = getScriptTrees({ type }).flatMap((tree) => tree.scripts ?? [tree]).find((entry) => entry.id === id);
    if (script) return { type, script };
  }
  return null;
}
function canUpdate(latest, loadedUrl = import.meta.url) {
  const own = retarget(loadedUrl, latest) && findOwnScript();
  return Boolean(own && retarget(own.script.content, latest));
}
async function installUpdate(latest, { loadedUrl = import.meta.url, fetchImpl = globalThis.fetch, session = hostWindow.sessionStorage, reload = () => reloadIframe() } = {}) {
  const url = retarget(loadedUrl, latest);
  const code = await request(url, { cache: "reload", timeout: DOWNLOAD_TIMEOUT_MS, read: (response) => response.text() }, fetchImpl);
  const version = code.match(BANNER)?.[1];
  if (!version) throw new Error("下载的文件不是 GVU 脚本");
  if (compareVersions(version, latest) < 0) return false;
  const { type, script } = findOwnScript();
  const content = retarget(script.content, latest);
  session.setItem(PENDING_KEY, latest);
  if (content === script.content) {
    reload();
    return true;
  }
  const rewrite = (entry) => entry.id === script.id ? { ...entry, content } : entry;
  updateScriptTreesWith((trees) => trees.map((tree) => tree.scripts ? { ...tree, scripts: tree.scripts.map(rewrite) } : rewrite(tree)), { type });
  return true;
}
function takeUpdateResult(current2, session = hostWindow.sessionStorage) {
  const target2 = session.getItem(PENDING_KEY);
  if (!target2) return null;
  session.removeItem(PENDING_KEY);
  return compareVersions(current2, target2) >= 0 ? "updated" : "stale";
}

// src/health-check.js
var MIN_TAVERN_VERSION = "1.18.0";
var THIRD_PARTY = "third-party/";
async function attempt(name, read) {
  try {
    return await read() || null;
  } catch (error) {
    logWarn(`读取${name}失败`, error);
    return null;
  }
}
async function enabledExtensions() {
  const { extensionNames } = await importHostModule("scripts/extensions.js");
  const disabled = tavern().extensionSettings.disabledExtensions ?? [];
  return extensionNames.filter((name) => name.startsWith(THIRD_PARTY) && !disabled.includes(name)).map((name) => name.slice(THIRD_PARTY.length));
}
async function readEnvironment() {
  const [tavernVersion, helper, extensions] = await Promise.all([
    attempt("酒馆版本", () => globalThis.getTavernVersion?.()),
    attempt("酒馆助手版本", () => globalThis.getTavernHelperVersion?.()),
    attempt("扩展名单", enabledExtensions)
  ]);
  return { tavern: tavernVersion, helper, extensions, browser: hostWindow.navigator.userAgent };
}
var ok = (text) => ({ state: "ok", text, lines: [] });
var warn = (...lines) => ({ state: "warn", text: "", lines });
var fail = (...lines) => ({ state: "err", text: "", lines });
var failWith = (error) => {
  const original = typeof error.cause === "string" ? error.cause : hintFor(error.message) && error.message;
  return fail(readableReason(error), ...original ? [original] : []);
};
function checkTavern(version) {
  const number = version?.match(/\d+\.\d+\.\d+/)?.[0];
  if (!number) return warn(`无法识别版本，请确认 SillyTavern 为 ${MIN_TAVERN_VERSION} 或以上版本`);
  if (compareVersions(number, MIN_TAVERN_VERSION) < 0) return fail(`${number} 版本过旧，请更新到 ${MIN_TAVERN_VERSION} 或以上版本`);
  return ok(version);
}
async function checkBooks() {
  const names = mountedWorldbooks().map((book) => book.name);
  if (names.length === 0) return warn("没有开启全局世界书，请在酒馆的世界书面板中开启");
  const results = await Promise.all(
    names.map(async (name) => {
      try {
        const book = await readBook(name);
        return book?.entries && typeof book.entries === "object" ? null : `“${name}”的内容不完整`;
      } catch (error) {
        return `“${name}”读取失败：${readableReason(error)}`;
      }
    })
  );
  const problems = results.filter(Boolean);
  return problems.length > 0 ? fail(...problems) : ok(`${names.length} 本`);
}
async function checkStructures() {
  const { items, failed } = await readSchemaPage();
  const problems = [
    ...failed.map((name) => `世界书“${name}”读取失败`),
    ...items.filter((item) => item.error).map((item) => `${item.id}（${item.worldbook}）：${item.error}`),
    ...items.filter((item) => item.shadowedBy).map((item) => `${item.id}（${item.worldbook}）：与“${item.shadowedBy}”中的 ID 重复，未加载`)
  ];
  if (problems.length > 0) return fail(...problems);
  return items.length > 0 ? ok(`${items.length} 个 ID`) : warn("开启的全局世界书中没有 GVU 结构条目");
}
async function runChecks(environment) {
  const checks = [
    ["SillyTavern", () => checkTavern(environment.tavern)],
    ["酒馆助手", () => environment.helper ? ok(environment.helper) : warn("无法读取版本，请将酒馆助手更新到最新版本")],
    ["酒馆设置", async () => {
      await checkSettings();
      return ok("");
    }],
    ["全局世界书", checkBooks],
    ["GVU 结构", checkStructures]
  ];
  return Promise.all(
    checks.map(async ([name, check]) => {
      try {
        return { name, ...await check() };
      } catch (error) {
        return { name, ...failWith(error) };
      }
    })
  );
}

// src/ui/clipboard.js
async function copyText(text, root) {
  try {
    await hostWindow.navigator.clipboard.writeText(text);
  } catch (cause) {
    const previous2 = root.activeElement;
    const area = hostDocument.createElement("textarea");
    area.className = "sr";
    area.value = text;
    area.readOnly = true;
    root.querySelector(".gvu").append(area);
    try {
      area.focus();
      area.select();
      if (!hostDocument.execCommand("copy")) throw new Error("浏览器不允许复制", { cause });
    } finally {
      area.remove();
      previous2?.focus();
    }
  }
}

// src/ui/pages/debug.jsx
var UNKNOWN = "未知";
var tauriHost = () => usesManagedChat() ? "TauriTavern（托管聊天）" : "TauriTavern";
function readInfo() {
  try {
    return readDebugInfo();
  } catch (error) {
    logWarn("读取调试信息失败", error);
    return { chat: false, error: error.message };
  }
}
var timeOf = (time) => new Date(time).toLocaleTimeString("zh-CN", { hour12: false });
var dateTimeOf = (time) => new Date(time).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
var levelLabel = (level) => level === "error" ? "错误" : "警告";
var CHECK_LABELS = { ok: "正常", warn: "注意", err: "异常" };
var explanationOf = (entry) => hintFor(entry.reason) ?? entry.reason;
var blockState = (block) => block.error ? "未结算" : `执行 ${block.applied} 条${block.rejected.length > 0 ? `，撤销 ${block.rejected.length} 条` : ""}${block.ignored.length > 0 ? `，忽略 ${block.ignored.length} 处` : ""}`;
var problemLines = (block) => [...block.rejected.map(rejectionLine), ...block.ignored.map((reason) => `忽略 ${reason}`)];
var rejectionLine = ({ path: path2, reason }) => path2 && !reason.startsWith(path2) ? `${path2}：${reason}` : reason;
var entryLines = (entries2, time) => entries2.length === 0 ? ["- 无"] : entries2.flatMap((entry) => {
  const hint = hintFor(entry.reason);
  return [
    `- [${time(entry.time)}] ${levelLabel(entry.level)}：${entry.message}`,
    ...hint ? [`    说明：${hint}`] : [],
    ...entry.detail ? entry.detail.split("\n").map((line) => `    ${line}`) : []
  ];
});
function reportText({ environment, checks, info, entries: entries2, previous: previous2 }) {
  const extensions = environment?.extensions;
  const lines = [
    `GVU ${"0.8.4"} · SillyTavern ${environment?.tavern ?? UNKNOWN} · 酒馆助手 ${environment?.helper ?? UNKNOWN}`,
    ...isTauriTavern() ? [`运行环境：${tauriHost()}`] : [],
    `浏览器：${environment?.browser ?? UNKNOWN}`,
    `已启用的第三方扩展：${extensions ? extensions.join("、") || "无" : UNKNOWN}`,
    "",
    "检查：",
    ...checks ? checks.flatMap((check) => [`- ${check.name}：${CHECK_LABELS[check.state]}${check.text && `（${check.text}）`}`, ...check.lines.map((line) => `  ${line}`)]) : ["- 未检查"],
    ""
  ];
  if (!info.chat) lines.push(info.error ? `读取失败：${info.error}` : "当前没有打开的聊天");
  else {
    lines.push("已挂载的 ID：", ...info.ids.length > 0 ? info.ids.map(({ id, worldbook }) => `- ${id}（${worldbook}）`) : ["- 无"]);
    if (info.problems.length > 0) lines.push("", "结构问题：", ...info.problems.map((problem) => `- ${problem}`));
    lines.push("", info.floor >= 0 ? `第 ${info.floor} 楼的更新块：` : "还没有 AI 回复");
    if (info.floor >= 0 && info.blocks.length === 0) lines.push("- 无");
    for (const block of info.blocks) {
      lines.push(`- ${block.id}：${blockState(block)}`);
      if (block.error) lines.push(`  ${block.error}`);
      lines.push(...problemLines(block).map((line) => `  ${line}`));
    }
  }
  lines.push("", "警告与错误：", ...entryLines(entries2, timeOf));
  if (previous2.length > 0) lines.push("", "上次载入时的警告与错误：", ...entryLines(previous2, dateTimeOf));
  return lines.join("\n");
}
var CheckRows = ({ checks }) => /* @__PURE__ */ a3(Group, { children: checks.map((check) => /* @__PURE__ */ a3("div", { class: "row", children: [
  /* @__PURE__ */ a3("span", { class: "row-label", children: /* @__PURE__ */ a3("span", { children: check.name }) }),
  check.text && /* @__PURE__ */ a3("span", { class: "muted num", children: check.text }),
  /* @__PURE__ */ a3(Badge, { kind: check.state, children: CHECK_LABELS[check.state] }),
  check.lines.length > 0 && /* @__PURE__ */ a3("ul", { class: "dbg-lines", children: check.lines.map((line) => /* @__PURE__ */ a3("li", { children: line }, line)) })
] }, check.name)) });
function BlockRows({ info }) {
  if (info.floor < 0) return /* @__PURE__ */ a3(Empty, { icon: "file", title: "还没有 AI 回复" });
  if (info.blocks.length === 0) return /* @__PURE__ */ a3(Empty, { icon: "file", title: "这一楼没有 GVU 更新块" });
  return /* @__PURE__ */ a3(Group, { children: info.blocks.map((block, index) => /* @__PURE__ */ a3("div", { class: "row", children: [
    /* @__PURE__ */ a3("span", { class: "row-label", children: /* @__PURE__ */ a3("span", { class: "mono", children: block.id }) }),
    /* @__PURE__ */ a3(Badge, { kind: block.error ? "err" : problemLines(block).length > 0 ? "warn" : "ok", children: blockState(block) }),
    (block.error || problemLines(block).length > 0) && /* @__PURE__ */ a3("ul", { class: "dbg-lines", children: block.error ? /* @__PURE__ */ a3("li", { children: block.error }) : problemLines(block).map((line, index2) => /* @__PURE__ */ a3("li", { children: line }, index2)) })
  ] }, index)) });
}
var LogRows = ({ entries: entries2, time }) => /* @__PURE__ */ a3(Group, { children: entries2.map((entry, index) => ({ entry, index, explanation: explanationOf(entry) })).reverse().map(({ entry, index, explanation }) => /* @__PURE__ */ a3("div", { class: "row", children: [
  /* @__PURE__ */ a3(Badge, { kind: entry.level === "error" ? "err" : "warn", children: levelLabel(entry.level) }),
  /* @__PURE__ */ a3("span", { class: "dbg-msg", children: entry.message }),
  /* @__PURE__ */ a3("span", { class: "muted num dbg-time", children: time(entry.time) }),
  explanation && /* @__PURE__ */ a3("div", { class: "dbg-lines", children: explanation }),
  entry.detail && entry.detail !== explanation && /* @__PURE__ */ a3("details", { class: "dbg-more", children: [
    /* @__PURE__ */ a3("summary", { children: [
      /* @__PURE__ */ a3(Icon, { name: "chev", size: 14 }),
      "详情"
    ] }),
    /* @__PURE__ */ a3("pre", { class: "dbg-detail mono", children: entry.detail })
  ] })
] }, index)) });
function DebugPage() {
  const { root } = usePanel();
  const [environment, setEnvironment] = d2(null);
  const [checks, setChecks] = d2(null);
  const [checking, setChecking] = d2(false);
  const [info, setInfo] = d2(readInfo);
  const [entries2, setEntries] = d2(debugEntries);
  const [previous2, setPrevious] = d2(previousDebugEntries);
  A2(() => {
    readEnvironment().then(setEnvironment);
    return onDebugLog(() => {
      setEntries(debugEntries());
      setPrevious(previousDebugEntries());
    });
  }, []);
  const check = async () => {
    setChecking(true);
    const latest = await readEnvironment();
    setEnvironment(latest);
    setChecks(await runChecks(latest));
    setInfo(readInfo());
    setChecking(false);
  };
  const copy = async () => {
    try {
      await copyText(reportText({ environment, checks, info, entries: entries2, previous: previous2 }), root);
      notifier.success("已复制调试报告", "GVU");
    } catch (error) {
      logWarn("复制调试报告失败", error);
      notifier.error(`复制失败：${error.message}`, "GVU");
    }
  };
  const actions = /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(Button, { icon: "check", disabled: checking, onClick: check, children: checking ? "检查中" : "检查" }),
    /* @__PURE__ */ a3(Button, { icon: "copy", disabled: checking, onClick: copy, children: "复制报告" })
  ] });
  return /* @__PURE__ */ a3(Page, { crumb: ["调试"], actions, children: [
    checks && /* @__PURE__ */ a3(Section, { title: "检查结果", children: /* @__PURE__ */ a3(CheckRows, { checks }) }),
    (entries2.length > 0 || previous2.length === 0) && /* @__PURE__ */ a3(Section, { title: "警告与错误", children: entries2.length > 0 ? /* @__PURE__ */ a3(LogRows, { entries: entries2, time: timeOf }) : /* @__PURE__ */ a3(Empty, { icon: "ok", title: "没有警告或错误" }) }),
    previous2.length > 0 && /* @__PURE__ */ a3(Section, { title: "上次载入时的警告与错误", children: /* @__PURE__ */ a3(LogRows, { entries: previous2, time: dateTimeOf }) }),
    entries2.length + previous2.length > 0 && /* @__PURE__ */ a3("div", { class: "dbg-acts", children: /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", onClick: clearDebugLog, children: "清空记录" }) }),
    info.chat ? /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3(Section, { title: info.floor >= 0 ? `第 ${info.floor} 楼的更新块` : "最新一楼的更新块", children: /* @__PURE__ */ a3(BlockRows, { info }) }),
      /* @__PURE__ */ a3(Section, { title: "已挂载的 ID", children: [
        info.ids.length > 0 ? /* @__PURE__ */ a3(Group, { children: info.ids.map(({ id, worldbook }) => /* @__PURE__ */ a3(Row, { label: /* @__PURE__ */ a3("span", { class: "mono", children: id }), children: /* @__PURE__ */ a3("span", { class: "muted", children: worldbook }) }, id)) }) : /* @__PURE__ */ a3(Empty, { icon: "book", title: info.ready ? "当前聊天没有挂载 GVU 世界书" : "世界书尚未读取完成" }),
        info.problems.map((problem) => /* @__PURE__ */ a3(Banner, { kind: "warn", children: problem }, problem))
      ] })
    ] }) : /* @__PURE__ */ a3(Section, { title: "聊天", children: /* @__PURE__ */ a3(Empty, { icon: info.error ? "warn" : "db", title: info.error ? `读取失败：${info.error}` : "当前没有打开的聊天" }) }),
    /* @__PURE__ */ a3(Section, { title: "环境", children: /* @__PURE__ */ a3(Group, { children: [
      /* @__PURE__ */ a3(Row, { label: "GVU", children: /* @__PURE__ */ a3("span", { class: "muted num", children: "0.8.4" }) }),
      isTauriTavern() && /* @__PURE__ */ a3(Row, { label: "运行环境", children: /* @__PURE__ */ a3("span", { children: tauriHost() }) }),
      /* @__PURE__ */ a3(Row, { label: isTauriTavern() ? "SillyTavern 前端" : "SillyTavern", children: /* @__PURE__ */ a3("span", { class: "muted num", children: environment ? environment.tavern ?? UNKNOWN : "…" }) }),
      /* @__PURE__ */ a3(Row, { label: "酒馆助手", children: /* @__PURE__ */ a3("span", { class: "muted num", children: environment ? environment.helper ?? UNKNOWN : "…" }) })
    ] }) })
  ] });
}

// src/package-io.js
var INDEX_KEY = "导入记录";
var DOWNLOAD_URL_LIFETIME_MS = 6e4;
var UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;
var SAVE_CHECK_INTERVAL_MS = 500;
var SAVE_CHECK_ATTEMPTS = 12;
function readIndex() {
  const records = getVariables({ type: "script" })?.[INDEX_KEY];
  return records && typeof records === "object" ? records : {};
}
function updateRecord(packageName, mutate) {
  updateVariablesWith(
    (variables) => {
      const records = { ...variables[INDEX_KEY] ?? {} };
      records[packageName] = mutate(structuredClone(Object.hasOwn(records, packageName) ? records[packageName] : {}));
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: "script" }
  );
}
function removeRecord(packageName) {
  updateVariablesWith(
    (variables) => {
      const records = { ...variables[INDEX_KEY] ?? {} };
      delete records[packageName];
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: "script" }
  );
}
function planBooks(pkg, names) {
  const existing = new Map(names.map((name) => [nameKey(name), name]));
  const taken = /* @__PURE__ */ new Set([...existing.keys(), ...pkg.世界书.map((book) => nameKey(book.名称))]);
  return pkg.世界书.map((book) => {
    const current2 = existing.get(nameKey(book.名称));
    const rename = current2 ? claimFreeName(book.名称, taken, (candidate) => !fileNameProblem(candidate, { reserveSuffix: false })) : null;
    return { 原名: book.名称, 内容: book.内容, 配对: book.正则, existing: current2, rename, choice: current2 && !rename ? "overwrite" : "rename" };
  });
}
function planRegexes(pkg, target2) {
  const taken = /* @__PURE__ */ new Set([...target2.map((script) => nameKey(script.scriptName ?? "")), ...pkg.正则.map((regex) => nameKey(regex.scriptName))]);
  return pkg.正则.map((regex) => {
    const matches = target2.flatMap(
      (script, index) => script.scriptName === regex.scriptName ? [{ script, position: index + 1, uniqueId: typeof script.id === "string" && script.id !== "" && target2.filter((other) => other.id === script.id).length === 1 }] : []
    );
    const rename = matches.length > 0 ? claimFreeName(regex.scriptName, taken) : null;
    return { 原名: regex.scriptName, regex, matches, rename, choice: matches.length > 0 && !rename ? "overwrite" : "rename", matchIndex: 0 };
  });
}
var isOverwrite = (item) => item.choice === "overwrite" && (item.existing || item.matches?.length > 0);
function finalBookName(item) {
  if (!item.existing) return item.原名;
  return item.choice === "overwrite" ? item.existing : item.rename;
}
function finalRegexName(item) {
  if (item.matches.length === 0) return item.原名;
  return item.choice === "overwrite" ? item.matches[item.matchIndex].script.scriptName : item.rename;
}
function toPlan(bookItems, regexItems, regexBaseline) {
  const ctx = st();
  return {
    notices: /* @__PURE__ */ new Set(),
    /** 预览时目标位置的整组正则；写入时目标须仍是这个样子，或是上次写入后的样子 */
    regexBaseline: structuredClone(regexBaseline),
    regexWritten: null,
    books: bookItems.map((item) => ({
      原名: item.原名,
      内容: item.内容,
      覆盖: isOverwrite(item),
      // 被覆盖的世界书在预览时的内容：写入和重试前据此判断它是否在别处被改过
      基线: isOverwrite(item) ? item.基线 : void 0,
      名称: finalBookName(item),
      状态: "未写入"
    })),
    regexes: regexItems.map((item) => {
      const match = isOverwrite(item) ? item.matches[item.matchIndex] : null;
      return {
        原名: item.原名,
        regex: item.regex,
        覆盖: Boolean(match),
        id: match?.uniqueId ? match.script.id : ctx.uuidv4(),
        original: match ? structuredClone(match.script) : null,
        position: match ? match.position - 1 : -1,
        名称: finalRegexName(item),
        状态: "未写入"
      };
    })
  };
}
var mark = (item, 状态, 错误 = null) => Object.assign(item, { 状态, 错误 });
async function refreshWorldbookPage(plan, name, saved) {
  try {
    const notice = await refreshWorldbookCache(name, saved);
    if (notice) plan.notices.add(notice);
  } catch (error) {
    plan.notices.add(`世界书“${name}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`);
  }
}
function recordSafely(plan, packageName, mutate) {
  try {
    updateRecord(packageName, mutate);
  } catch (error) {
    plan.notices.add(`导入记录未能更新：${error.message}`);
  }
}
async function targetState(name, names) {
  const listed = names.includes(name);
  if (!listed && names.some((other) => nameKey(other) === nameKey(name))) return { current: null, clash: true };
  const saved = await readBook(name);
  return { current: listed || !sameJson(saved, { entries: {} }) ? saved : null, clash: false };
}
async function writeBook(book, getNames) {
  let current2;
  let clash;
  let save;
  try {
    save = await flushWorldbook(book.名称, { forEdit: true });
    ({ current: current2, clash } = await targetState(book.名称, await getNames()));
  } catch (error) {
    mark(book, book.状态 === "未确认" ? "未确认" : "未写入", `读取目标失败：${error.message}`);
    return;
  }
  if (clash) {
    mark(book, "未写入", "已有名称只差大小写或重音的世界书，未写入");
    return;
  }
  if (!(current2 && sameJson(current2, book.内容))) {
    if (book.覆盖 ? !current2 || !sameJson(current2, book.基线) : current2) {
      mark(book, "未写入", book.覆盖 ? "目标世界书已在别处修改或删除，未覆盖" : "已有同名世界书，未写入");
      return;
    }
    try {
      if (save) await save(book.内容);
      else await postJson("/api/worldinfo/edit", { name: book.名称, data: book.内容 });
    } catch (error) {
      if (save) {
        mark(book, error.stale ? "未写入" : "未确认", error.message);
        return;
      }
      logWarn("写入世界书的请求失败", error);
    }
  }
  return true;
}
async function checkBook(pkg, plan, book, getSettings, firstCheck) {
  let saved;
  try {
    saved = (await serverWorldNames(getSettings)).includes(book.名称) ? await readBook(book.名称) : null;
  } catch (error) {
    mark(book, "未确认", `读回失败：${error.message}`);
    await refreshWorldbookPage(plan, book.名称, null);
    return;
  }
  if (saved && sameJson(saved, book.内容)) {
    if (book.覆盖 && firstCheck && !isTauriTavern()) return true;
    mark(book, "已写入");
    const paired = pkg.世界书.find((item) => item.名称 === book.原名).正则;
    recordSafely(plan, pkg.名称, (record2) => ({ ...record2, 世界书: { ...record2.世界书, [book.原名]: { 名称: book.名称, 正则: paired } } }));
  } else mark(book, "未确认", saved ? "服务器上的内容与包内不一致，可能被编辑器中尚未保存的修改覆盖" : "未出现在世界书列表中");
  await refreshWorldbookPage(plan, book.名称, saved);
}
function locateRegex(scripts, item, expected) {
  const byId = scripts.flatMap((script, index) => script.id === item.id ? [index] : []);
  if (byId.length > 1) return { error: "目标位置有多条 ID 相同的正则，无法确定写入哪一条" };
  if (byId.length === 1) {
    const current2 = scripts[byId[0]];
    if (sameData(current2, expected) || item.覆盖 && sameData(current2, item.original)) return { index: byId[0] };
    return { error: "该正则已在别处修改，未覆盖" };
  }
  if (!item.覆盖) return { index: -1 };
  if (sameData(scripts[item.position], item.original)) return { index: item.position };
  return { error: "要覆盖的正则已被修改或删除" };
}
var expectedRegex = (item) => ({ ...structuredClone(item.regex), id: item.id, scriptName: item.名称 });
async function writeRegexGroup(pkg, plan, pendingItems, location, getScripts) {
  let items = pendingItems;
  let scripts;
  try {
    scripts = structuredClone(await getScripts());
  } catch (error) {
    for (const item of items) mark(item, item.状态 === "未确认" ? "未确认" : "未写入", error.message);
    return;
  }
  const alreadySaved = plan.regexWritten && sameData(scripts, plan.regexWritten);
  if (alreadySaved) {
    for (const item of items) if (scripts.some((script) => sameData(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
    items = items.filter((item) => item.状态 !== "已写入");
    if (items.length === 0) return;
  }
  const pageHasOwnWrite = plan.regexWritten && sameData(readRegexes(location), plan.regexWritten);
  if (!pageHasOwnWrite && !pageMatchesServer(location, scripts)) {
    const reason = reportMismatch(location, scripts);
    for (const item of items) mark(item, item.状态 === "未确认" ? "未确认" : "未写入", reason);
    return;
  }
  if (!alreadySaved && !sameData(scripts, plan.regexBaseline)) {
    for (const item of items) {
      if (scripts.some((script) => sameData(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
      else mark(item, "未写入", "目标位置的正则在确认后有变化，无法直接重试，请返回重新选择包导入");
    }
    return;
  }
  const before = structuredClone(scripts);
  const writing = [];
  for (const item of items) {
    const expected = expectedRegex(item);
    const found = locateRegex(scripts, item, expected);
    if (found.error) {
      mark(item, "未写入", found.error);
      continue;
    }
    if (found.index >= 0) scripts[found.index] = expected;
    else scripts.push(expected);
    writing.push([item, expected]);
  }
  if (writing.length === 0) return;
  let writeError = null;
  try {
    await writeRegexes(location, structuredClone(scripts));
  } catch (error) {
    writeError = error;
  }
  plan.regexWritten = structuredClone(scripts);
  return { before, writing, scripts, writeError };
}
async function checkRegexGroup(pkg, plan, location, group, getSettings, lastCheck) {
  const { before, writing, scripts, writeError } = group;
  let saved;
  try {
    saved = await loadRegexes(location, getSettings);
  } catch (error) {
    for (const [item] of writing) mark(item, "未确认", error.message);
    return;
  }
  const othersIntact = sameData(saved, scripts);
  if (!othersIntact && !lastCheck) return true;
  const unchanged = !othersIntact && sameData(saved, before);
  for (const [item, expected] of writing) {
    if (othersIntact && saved.some((script) => sameData(script, expected))) confirmRegex(pkg, plan, item);
    else if (writeError && unchanged) mark(item, "未写入", writeError.message);
    else if (unchanged) mark(item, "未确认", "服务器上的正则还没有变化，保存可能失败或尚未完成，请稍后重试");
    else mark(item, "未确认", "目标位置的正则与预期不一致");
  }
}
function confirmRegex(pkg, plan, item) {
  mark(item, "已写入");
  recordSafely(plan, pkg.名称, (record2) => ({ ...record2, 正则: { ...record2.正则, [item.原名]: { 名称: item.名称, id: item.id } } }));
}
async function writePending(pkg, plan, location, onProgress = () => {
}, checked) {
  const books = plan.books.filter((item) => item.状态 !== "已写入");
  const regexes = plan.regexes.filter((item) => item.状态 !== "已写入");
  const total = books.length + regexes.length;
  let done = 0;
  onProgress(done, total);
  const before = settingsForRound();
  const getNames = () => checked?.names ?? serverWorldNames(before);
  const getScripts = () => checked?.scripts ?? loadRegexes(location, before);
  let group = regexes.length ? await writeRegexGroup(pkg, plan, regexes, location, getScripts) : null;
  let checkingBooks = [];
  for (const book of books) {
    if (await writeBook(book, getNames)) checkingBooks.push(book);
    else onProgress(++done, total);
  }
  for (let attempt2 = 0; attempt2 < SAVE_CHECK_ATTEMPTS; attempt2 += 1) {
    const after = settingsForRound();
    if (checkingBooks.length || attempt2 === 0 && books.length) {
      try {
        await refreshWorldbookList(await serverWorldNames(after));
      } catch (error) {
        plan.notices.add(`世界书列表未能刷新，请刷新页面：${error.message}`);
      }
    }
    const delayedBooks = [];
    for (const book of checkingBooks) {
      if (await checkBook(pkg, plan, book, after, attempt2 === 0)) delayedBooks.push(book);
      else onProgress(++done, total);
    }
    checkingBooks = delayedBooks;
    if (group && !await checkRegexGroup(pkg, plan, location, group, after, attempt2 + 1 === SAVE_CHECK_ATTEMPTS)) group = null;
    if (!checkingBooks.length && !group) break;
    await sleep(checkingBooks.length ? PENDING_SAVE_WAIT_MS : SAVE_CHECK_INTERVAL_MS);
  }
  if (regexes.length === 0) return;
  onProgress(total, total);
  if (hasWrittenRegex(regexes)) await refreshRegexView(plan.notices, location, "正则未出现");
}
var hasWrittenRegex = (regexes) => regexes.some((item) => item.状态 === "已写入");
async function readPackageFile(file) {
  if (file.size > MAX_PACKAGE_BYTES) return { ok: false, errors: [`文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，无法导入`] };
  let text;
  try {
    text = await file.text();
  } catch (error) {
    return { ok: false, errors: [`读取文件失败：${error.message}`] };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`文件不是合法的 JSON：${error.message}`] };
  }
  return validatePackage(raw);
}
var defaultLocation = (pkg) => pkg.正则.length > 0 ? currentLocations().全局 : null;
var locationKeyOf = (locations, location) => Object.keys(locations).find((key) => locations[key] && sameJson(locations[key], location)) ?? null;
async function buildPreview(pkg, location, names = st().getWorldInfoNames(), savedScripts) {
  const books = planBooks(pkg, names);
  for (const item of books.filter((book) => book.existing)) {
    await flushWorldbook(item.existing);
    item.基线 = await readBook(item.existing);
  }
  let scripts = savedScripts;
  if (!scripts && location) {
    if (location.类型 === "角色") scripts = await fetchCharacterRegexes(location.avatar);
    else scripts = readRegexes(location);
  }
  const baseline = structuredClone(scripts ?? []);
  return { pkg, location, books, regexes: planRegexes(pkg, baseline), baseline };
}
function carryBookChoices(fromBooks, toBooks) {
  const choices = new Map(fromBooks.map((item) => [item.原名, item.choice]));
  for (const item of toBooks) if (item.rename && choices.has(item.原名)) item.choice = choices.get(item.原名);
  return toBooks;
}
function importNotes(preview) {
  const { pkg, location, books, regexes } = preview;
  const notes = [];
  if (pkg.世界书.length > 0) notes.push("世界书只导入，不挂载。");
  if (pkg.正则.length > 0 && location?.类型 === "全局") notes.push("全局正则对所有聊天生效。");
  const hasEjs = pkg.世界书.some((book) => Object.values(book.内容.entries).some((entry) => entry.content?.includes("<%")));
  if (hasEjs) notes.push("世界书含 EJS 代码，启用提示词模板时会执行。");
  if ([...books, ...regexes].some(isOverwrite)) notes.push("覆盖后无法通过 GVU 恢复。");
  return notes;
}
function notAllowedNotice(location, imported = false) {
  if (!location || isLocationAllowed(location)) return null;
  return imported ? `正则已导入，但该${location.类型}的正则尚未允许。请在正则面板中允许。` : `该${location.类型}的正则尚未允许，导入后不会生效。请在正则面板中允许。`;
}
async function recheckTargets(preview, plan) {
  const { pkg, location } = preview;
  const available = () => !location || locationKeyOf(currentLocations(), location) !== null;
  delete plan.checkedTargets;
  if (!available()) return { reason: "unavailable" };
  const getSettings = settingsForRound();
  const names = preview.books.length ? await serverWorldNames(getSettings) : [];
  const scripts = location ? await loadRegexes(location, getSettings) : [];
  const booksChanged = planBooks(pkg, names).some((book, index) => book.existing !== preview.books[index].existing || book.rename !== preview.books[index].rename);
  const stillAvailable = available();
  if (!booksChanged && sameData(scripts, plan.regexBaseline)) {
    if (!stillAvailable) return { reason: "unavailable" };
    plan.checkedTargets = { names, scripts: location?.类型 === "角色" ? null : scripts };
    return null;
  }
  const nextLocation = stillAvailable ? location : currentLocations().全局;
  const nextScripts = stillAvailable ? scripts : await loadRegexes(nextLocation, getSettings);
  return { reason: "changed", preview: await buildPreview(pkg, nextLocation, names, nextScripts), movedToGlobal: !stillAvailable };
}
async function startImport(pkg, plan, location, onProgress) {
  const checked = plan.checkedTargets;
  delete plan.checkedTargets;
  updateRecord(pkg.名称, () => ({ 版本: pkg.版本, 作者: pkg.作者, 时间: (/* @__PURE__ */ new Date()).toISOString(), 位置: location, 世界书: {}, 正则: {} }));
  await writePending(pkg, plan, location, onProgress, checked);
}
var isPlanDone = (plan) => [...plan.books, ...plan.regexes].every((item) => item.状态 === "已写入");
async function existingRegexIds(location) {
  if (!location) return /* @__PURE__ */ new Set();
  if (location.类型 === "角色" && !st().characters.some((character) => character.avatar === location.avatar)) return /* @__PURE__ */ new Set();
  try {
    const scripts = location.类型 === "角色" ? await loadRegexes(location) : readRegexes(location);
    return new Set(scripts.map((script) => script.id));
  } catch (error) {
    logWarn("读取导入记录的正则位置失败", error);
    return null;
  }
}
function describeRecord(record2, bookNames, regexIds) {
  const regex = (original) => {
    const written = record2.正则?.[original];
    if (!written) return { name: original, exists: false, written: false };
    return { name: written.名称, exists: regexIds === null || regexIds.has(written.id), written: true };
  };
  const recordBooks = Object.values(record2.世界书 ?? {});
  const paired = new Set(recordBooks.flatMap((book) => book.正则 ?? []));
  return {
    books: recordBooks.map((book) => ({ name: book.名称, exists: bookNames.has(book.名称), regexes: (book.正则 ?? []).map(regex) })),
    others: Object.keys(record2.正则 ?? {}).filter((original) => !paired.has(original)).map(regex)
  };
}
async function loadInstalled() {
  const bookNames = new Set(st().getWorldInfoNames());
  const records = Object.entries(readIndex()).sort(([, a4], [, b]) => String(b.时间).localeCompare(String(a4.时间)));
  const regexIds = await Promise.all(records.map(([, record2]) => existingRegexIds(record2.位置)));
  return records.map(([name, record2], index) => ({ name, record: record2, ...describeRecord(record2, bookNames, regexIds[index]) }));
}
async function planRemoval(packageName) {
  const records = readIndex();
  const record2 = records[packageName];
  const later = Object.values(records).filter((other) => String(other.时间) > String(record2.时间));
  const laterBooks = new Set(later.flatMap((other) => Object.values(other.世界书 ?? {}).map((book) => book.名称)));
  const laterIds = new Set(later.flatMap((other) => Object.values(other.正则 ?? {}).map((regex) => regex.id)));
  const bookNames = new Set(st().getWorldInfoNames());
  const regexIds = await existingRegexIds(record2.位置);
  if (!regexIds) throw new Error("未能读取正则，请稍后重试");
  const books = Object.values(record2.世界书 ?? {}).map((book) => book.名称).filter((name) => bookNames.has(name));
  const regexes = Object.values(record2.正则 ?? {}).filter((regex) => regexIds.has(regex.id));
  return {
    location: record2.位置,
    books: books.filter((name) => !laterBooks.has(name)),
    regexes: regexes.filter((regex) => !laterIds.has(regex.id)),
    kept: [...books.filter((name) => laterBooks.has(name)), ...regexes.filter((regex) => laterIds.has(regex.id)).map((regex) => regex.名称)]
  };
}
async function deleteRegexes(location, ids) {
  const scripts = await loadRegexes(location);
  if (!pageMatchesServer(location, scripts)) throw new Error(reportMismatch(location, scripts));
  const kept = scripts.filter((script) => !ids.has(script.id));
  await writeRegexes(location, structuredClone(kept));
  for (let attempt2 = 0; attempt2 < SAVE_CHECK_ATTEMPTS; attempt2 += 1) {
    if (sameData(await loadRegexes(location), kept)) return;
    await sleep(SAVE_CHECK_INTERVAL_MS);
  }
  throw new Error("未能确认正则已删除，请刷新页面后核对");
}
async function deleteBook(name) {
  await flushWorldbook(name);
  const { deleteWorldInfo } = await worldInfoModule();
  if (!await deleteWorldInfo(name)) throw new Error(`未能删除世界书“${name}”`);
  markWorldbookChanged();
}
async function removePackage(packageName, { location, books, regexes }) {
  const notices = /* @__PURE__ */ new Set();
  if (regexes.length > 0) await deleteRegexes(location, new Set(regexes.map((regex) => regex.id)));
  try {
    for (const name of books) await deleteBook(name);
    removeRecord(packageName);
  } finally {
    if (regexes.length > 0) await refreshRegexView(notices, location, "正则列表未更新");
  }
  return [...notices];
}
async function packingSources() {
  const sources = [];
  const errors = [];
  for (const location of Object.values(currentLocations()).filter(Boolean)) {
    try {
      const scripts = await loadRegexes(location);
      if (scripts.length > 0) sources.push({ location, scripts });
    } catch (error) {
      errors.push(`读取${locationLabel(location)}的正则失败：${error.message}`);
    }
  }
  return { books: st().getWorldInfoNames(), sources, errors };
}
function pairRegexes(bookNames, regexNames, owners) {
  if (bookNames.length === 1) return /* @__PURE__ */ new Map([[bookNames[0], [...regexNames]]]);
  return new Map(bookNames.map((book) => [book, regexNames.filter((name) => owners.get(name) === book)]));
}
var defaultPackageName = (bookNames, regexes) => bookNames[0] ?? regexes[0]?.scriptName ?? "";
var packageFileName = (name) => `${name.replace(UNSAFE_FILE_CHARS, "_")}.json`;
var jsonBlob = (value) => new hostWindow.Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
async function makePackage(meta, bookNames, regexes, owners) {
  const selected = regexes.map((script) => structuredClone(script));
  const pairs = pairRegexes(bookNames, [...new Set(selected.map((script) => script.scriptName))], owners);
  const worldbooks = [];
  const getSettings = settingsForRound();
  for (const name of bookNames) {
    let data = await st().loadWorldInfo(name);
    if (data?.entries && Object.keys(data.entries).length === 0) {
      data = (await serverWorldNames(getSettings)).includes(name) ? await readBook(name) : null;
    }
    if (!data) throw new Error(`读取世界书“${name}”失败`);
    worldbooks.push({ name, data: structuredClone(data), regexNames: pairs.get(name) });
  }
  const pkg = buildPackage(meta, worldbooks, selected);
  const result = validatePackage(pkg);
  if (!result.ok) return result;
  const blob = jsonBlob(pkg);
  if (blob.size > MAX_PACKAGE_BYTES) return { ok: false, errors: [`导出文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，请减少内容后再试`] };
  return { ok: true, pkg, fileName: packageFileName(meta.名称), blob };
}
var downloadJson = (fileName, value) => downloadBlob(fileName, jsonBlob(value));
function downloadBlob(fileName, blob) {
  const url = hostWindow.URL.createObjectURL(blob);
  const link = hostDocument.createElement("a");
  link.href = url;
  link.download = fileName;
  hostDocument.body.append(link);
  link.click();
  link.remove();
  hostWindow.setTimeout(() => hostWindow.URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

// src/ui/pages/package/parts.jsx
function Step({ step, children }) {
  const ref = T2(null);
  const last = T2(step);
  const moved = T2(false);
  if (last.current !== step) {
    moved.current = true;
    last.current = step;
  }
  F2(() => {
    if (moved.current) ref.current?.closest(".body")?.scrollTo(0, 0);
  }, [step]);
  return /* @__PURE__ */ a3("div", { ref, class: cx("pk-step", moved.current && "is-enter"), children }, step);
}
function PackageHead({ pkg, children }) {
  const meta = [pkg.版本 && `版本 ${pkg.版本}`, pkg.作者].filter(Boolean).join(" · ");
  return /* @__PURE__ */ a3("div", { class: "pk-head", children: [
    /* @__PURE__ */ a3("div", { class: "pk-head-text", children: [
      /* @__PURE__ */ a3("div", { class: "pk-head-name", children: pkg.名称 }),
      meta && /* @__PURE__ */ a3("div", { class: "pk-head-meta", children: meta })
    ] }),
    children
  ] });
}

// src/ui/pages/package/import.jsx
var CRUMB = ["GVU 包", "导入"];
var REWRITES_TEXT = regexStage({});
var MATCH_HINT_CHARS = 32;
var STATUS_KINDS = { 已写入: "ok", 未确认: "warn", 未写入: "err" };
function notGlobalBooks(plan) {
  let mounted;
  try {
    mounted = new Set(mountedWorldbooks().map((book) => book.name));
  } catch (error) {
    logWarn("读取全局世界书名单失败", error);
    return [];
  }
  return plan.books.filter((item) => item.状态 === "已写入" && !mounted.has(item.名称)).map((item) => item.名称);
}
var shorten = (text) => text.length > MATCH_HINT_CHARS ? `${text.slice(0, MATCH_HINT_CHARS - 1)}…` : text;
var locationSub = (location) => !location ? "当前没有" : location.类型 === "全局" ? "所有聊天" : location.目标;
function LocationCards({ locations, value, onChange, disabled }) {
  return /* @__PURE__ */ a3("div", { class: "pk-locs", role: "radiogroup", "aria-label": "正则放在", children: Object.entries(locations).map(([key, location]) => /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      role: "radio",
      class: "pk-loc",
      "aria-checked": String(key === value),
      disabled: disabled || !location,
      onClick: () => key !== value && onChange(key),
      children: [
        /* @__PURE__ */ a3("span", { class: "pk-loc-name", children: key }),
        /* @__PURE__ */ a3("span", { class: "pk-loc-sub", children: locationSub(location) })
      ]
    },
    key
  )) });
}
function ReviewItem({ icon, name, warn: warn2, subs, side, raw }) {
  const [open2, setOpen] = d2(false);
  const text = w2(() => open2 ? JSON.stringify(raw, null, 2) : "", [open2, raw]);
  const shownSubs = subs.filter(Boolean);
  return /* @__PURE__ */ a3("div", { class: "pk-item", children: [
    /* @__PURE__ */ a3("div", { class: "pk-item-row", children: [
      /* @__PURE__ */ a3(Icon, { name: icon, class: "pk-item-icon" }),
      /* @__PURE__ */ a3("div", { class: "pk-item-text", children: [
        /* @__PURE__ */ a3("div", { class: "pk-item-name", children: [
          warn2 && /* @__PURE__ */ a3("span", { class: "pk-dot", "aria-hidden": "true" }),
          name
        ] }),
        shownSubs.length > 0 && /* @__PURE__ */ a3("div", { class: "pk-item-sub", children: shownSubs })
      ] }),
      /* @__PURE__ */ a3("div", { class: "pk-item-side", children: [
        side,
        /* @__PURE__ */ a3(Menu, { label: `${name}的更多操作`, title: name, items: [{ label: open2 ? "收起原文" : "查看原文", icon: "braces", onSelect: () => setOpen(!open2) }] })
      ] })
    ] }),
    open2 && /* @__PURE__ */ a3("pre", { class: "pk-raw", children: text })
  ] });
}
var NewMark = () => /* @__PURE__ */ a3("span", { class: "pk-new", children: "新建" });
function BookItem({ item, regexItems, busy, onChoose }) {
  const overwrite = isOverwrite(item);
  const paired = item.配对.map((original) => finalRegexName(regexItems.find((regex) => regex.原名 === original)));
  const side = item.existing ? /* @__PURE__ */ a3(
    Segmented,
    {
      size: "sm",
      label: `${item.原名}：改名或覆盖`,
      options: [
        { value: "rename", label: "改名", disabled: busy || !item.rename },
        { value: "overwrite", label: "覆盖", disabled: busy }
      ],
      value: item.choice,
      onChange: (choice) => onChoose(item, choice)
    }
  ) : /* @__PURE__ */ a3(NewMark, {});
  return /* @__PURE__ */ a3(
    ReviewItem,
    {
      icon: "book",
      name: finalBookName(item),
      warn: overwrite,
      subs: [paired.length > 0 && /* @__PURE__ */ a3("span", { children: [
        "配对：",
        paired.join("、")
      ] }, "pair"), overwrite && /* @__PURE__ */ a3("span", { class: "pk-warn-text", children: "将影响已挂载它的聊天" }, "warn")],
      side,
      raw: item.内容
    }
  );
}
function RegexItem({ item, busy, onChoose, onPickMatch }) {
  const overwrite = isOverwrite(item);
  const stage = regexStage(item.regex);
  const count = item.matches.length;
  const side = count > 0 ? /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(
      Segmented,
      {
        size: "sm",
        label: `${item.原名}：改名或覆盖`,
        options: [
          { value: "rename", label: "改名", disabled: busy || !item.rename },
          { value: "overwrite", label: count > 1 ? `覆盖（同名 ${count} 条）` : "覆盖", disabled: busy }
        ],
        value: item.choice,
        onChange: (choice) => onChoose(item, choice)
      }
    ),
    count > 1 && overwrite && /* @__PURE__ */ a3(
      Dropdown,
      {
        label: "要覆盖的正则",
        align: "right",
        disabled: busy,
        value: String(item.matchIndex),
        options: item.matches.map((match, index) => ({ value: String(index), label: `第 ${match.position} 条`, hint: shorten(match.script.findRegex ?? "") })),
        onChange: (value) => onPickMatch(item, Number(value))
      }
    )
  ] }) : /* @__PURE__ */ a3(NewMark, {});
  return /* @__PURE__ */ a3(
    ReviewItem,
    {
      icon: "regex",
      name: finalRegexName(item),
      warn: overwrite,
      subs: [
        /* @__PURE__ */ a3(Badge, { kind: stage === REWRITES_TEXT ? "warn" : "", children: stage }, "stage"),
        item.regex.disabled && /* @__PURE__ */ a3(Badge, { children: "已停用" }, "off"),
        overwrite && /* @__PURE__ */ a3("span", { class: "pk-warn-text", children: "将替换现有的同名正则" }, "warn")
      ],
      side,
      raw: item.regex
    }
  );
}
var ErrorList = ({ errors }) => /* @__PURE__ */ a3("ul", { class: "pk-list", children: errors.map((error, index) => /* @__PURE__ */ a3("li", { children: error }, index)) });
var progressLabel = (progress) => progress ? `正在导入 ${progress.done}/${progress.total}` : "正在核对";
var Busy = ({ progress }) => /* @__PURE__ */ a3($2, { children: [
  /* @__PURE__ */ a3(Spinner, { label: progressLabel(progress) }),
  progressLabel(progress)
] });
function ImportFlow({ file, onPick, onExit, onBusy }) {
  const [phase, setPhase] = d2("loading");
  const [errors, setErrors] = d2([]);
  const [preview, setPreview] = d2(null);
  const [locations, setLocations] = d2(null);
  const [notice, setNotice] = d2(null);
  const [switching, setSwitching] = d2(null);
  const [busy, setBusyState] = d2(false);
  const [progress, setProgress] = d2(null);
  const [outcome, setOutcome] = d2(null);
  const [, rerender] = _2((count) => count + 1, 0);
  const seq = T2(0);
  const alive = T2(true);
  const isLatest = (number) => alive.current && number === seq.current;
  const setBusy = (on) => {
    setBusyState(on);
    onBusy(on);
  };
  const adopt = (next, message) => {
    setPreview(next);
    setLocations(currentLocations());
    setNotice(message);
    setPhase("review");
  };
  const fail2 = (list) => {
    setErrors(list);
    setPhase("error");
  };
  A2(() => {
    const number = ++seq.current;
    (async () => {
      const result = await readPackageFile(file);
      if (!isLatest(number)) return;
      if (!result.ok) {
        fail2(result.errors);
        return;
      }
      try {
        const next = await buildPreview(result.pkg, defaultLocation(result.pkg));
        if (isLatest(number)) adopt(next, null);
      } catch (error) {
        if (isLatest(number)) fail2([`读取导入目标失败：${error.message}`]);
      }
    })();
    return () => {
      alive.current = false;
    };
  }, []);
  const chooseLocation = guarded("切换正则位置", async (key) => {
    const number = ++seq.current;
    const shown = preview;
    setSwitching(key);
    try {
      const next = await buildPreview(shown.pkg, locations[key]);
      if (!isLatest(number)) return;
      carryBookChoices(shown.books, next.books);
      adopt(next, null);
    } finally {
      if (isLatest(number)) setSwitching(null);
    }
  });
  const choose = (item, choice) => {
    item.choice = choice;
    rerender();
  };
  const pickMatch = (item, index) => {
    item.matchIndex = index;
    rerender();
  };
  const write2 = guarded("导入", async () => {
    if (busy || switching !== null) return;
    seq.current += 1;
    const current2 = preview;
    const plan = toPlan(current2.books, current2.regexes, current2.baseline);
    setBusy(true);
    setProgress(null);
    let started = false;
    try {
      const check = await recheckTargets(current2, plan);
      if (check?.reason === "unavailable") setLocations(currentLocations());
      else if (check) adopt(check.preview, check.movedToGlobal ? "目标已在别处被修改，正则位置已改为全局，请再次确认。" : "目标已在别处被修改，已按最新内容更新，请再次确认。");
      if (check) return;
      started = true;
      await startImport(current2.pkg, plan, current2.location, (done, total) => setProgress({ done, total }));
    } finally {
      setBusy(false);
      if (started) {
        setOutcome({ plan, pkg: current2.pkg, location: current2.location });
        setPhase("result");
      }
    }
  });
  const retry = guarded("重试", async () => {
    if (busy) return;
    setBusy(true);
    setProgress(null);
    try {
      await writePending(outcome.pkg, outcome.plan, outcome.location, (done, total) => setProgress({ done, total }));
    } finally {
      setBusy(false);
      setOutcome({ ...outcome });
    }
  });
  const repick = /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", icon: "refresh", onClick: onPick, disabled: busy, children: "重新选择" });
  if (phase === "loading" || phase === "error") {
    return /* @__PURE__ */ a3(Page, { crumb: CRUMB, onBack: onExit, backDisabled: busy, children: /* @__PURE__ */ a3(Step, { step: phase, children: phase === "loading" ? /* @__PURE__ */ a3(Skeleton, {}) : /* @__PURE__ */ a3(Banner, { kind: "err", actions: repick, children: [
      /* @__PURE__ */ a3("strong", { children: "无法导入" }),
      /* @__PURE__ */ a3(ErrorList, { errors })
    ] }) }) });
  }
  if (phase === "result") {
    const { plan, pkg: pkg2, location } = outcome;
    const done = isPlanDone(plan);
    const rows = [...plan.books.map((item) => ["book", item]), ...plan.regexes.map((item) => ["regex", item])];
    const offGlobal = notGlobalBooks(plan);
    const mountNotice = offGlobal.length > 0 && `请在全局世界书中开启${offGlobal.map((name) => `“${name}”`).join("、")}`;
    const warnings = [mountNotice, ...plan.notices, hasWrittenRegex(plan.regexes) && notAllowedNotice(location, true)].filter(Boolean);
    const footer2 = done ? /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3("span", { class: "foot-info" }),
      /* @__PURE__ */ a3(Button, { kind: "primary", onClick: onExit, children: "完成" })
    ] }) : /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3("span", { class: "foot-info" }),
      /* @__PURE__ */ a3(Button, { onClick: onExit, disabled: busy, children: "完成" }),
      /* @__PURE__ */ a3(Button, { kind: "primary", icon: busy ? void 0 : "refresh", onClick: retry, disabled: busy, children: busy ? /* @__PURE__ */ a3(Busy, { progress }) : "重试" })
    ] });
    return /* @__PURE__ */ a3(Page, { crumb: CRUMB, onBack: onExit, backDisabled: busy, footer: footer2, children: /* @__PURE__ */ a3(Step, { step: "result", children: [
      /* @__PURE__ */ a3(PackageHead, { pkg: pkg2 }),
      /* @__PURE__ */ a3(Section, { title: done ? "已全部导入" : "部分项目未完成", children: /* @__PURE__ */ a3("div", { class: "group pk-items", children: rows.map(([icon, item], index) => /* @__PURE__ */ a3("div", { class: "pk-item", children: /* @__PURE__ */ a3("div", { class: "pk-item-row", children: [
        /* @__PURE__ */ a3(Icon, { name: icon, class: "pk-item-icon" }),
        /* @__PURE__ */ a3("div", { class: "pk-item-text", children: [
          /* @__PURE__ */ a3("div", { class: "pk-item-name", children: item.名称 ?? item.原名 }),
          item.错误 && /* @__PURE__ */ a3("div", { class: "pk-item-sub", children: item.错误 })
        ] }),
        /* @__PURE__ */ a3(Badge, { kind: STATUS_KINDS[item.状态], children: item.状态 })
      ] }) }, index)) }) }),
      warnings.length > 0 && /* @__PURE__ */ a3("div", { class: "pk-banners", children: warnings.map((warning, index) => /* @__PURE__ */ a3(Banner, { kind: "warn", children: warning }, index)) })
    ] }) });
  }
  const { pkg } = preview;
  const locationKey = preview.location ? locationKeyOf(locations, preview.location) : null;
  const unavailable = Boolean(preview.location) && locationKey === null;
  const allowNotice = switching === null && !unavailable ? notAllowedNotice(preview.location) : null;
  const notes = importNotes(preview);
  const counts = [preview.books.length > 0 && `${preview.books.length} 本世界书`, preview.regexes.length > 0 && `${preview.regexes.length} 条正则`].filter(Boolean).join(" · ");
  const footer = /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3("span", { class: "foot-info", children: counts }),
    /* @__PURE__ */ a3(Button, { kind: "primary", icon: busy ? void 0 : "in", onClick: write2, disabled: busy || switching !== null || unavailable, children: busy ? /* @__PURE__ */ a3(Busy, { progress }) : "导入" })
  ] });
  return /* @__PURE__ */ a3(Page, { crumb: CRUMB, onBack: onExit, backDisabled: busy, footer, children: /* @__PURE__ */ a3(Step, { step: "review", children: [
    /* @__PURE__ */ a3(PackageHead, { pkg, children: repick }),
    (notice || unavailable) && /* @__PURE__ */ a3("div", { class: "pk-banners", children: [
      notice && /* @__PURE__ */ a3(Banner, { kind: "warn", children: notice }),
      unavailable && /* @__PURE__ */ a3(Banner, { kind: "warn", children: "所选位置已不可用，请重新选择。" })
    ] }),
    pkg.正则.length > 0 && /* @__PURE__ */ a3(Section, { title: "正则放在", children: [
      /* @__PURE__ */ a3(LocationCards, { locations, value: switching ?? locationKey, onChange: chooseLocation, disabled: busy }),
      allowNotice && /* @__PURE__ */ a3("div", { class: "pk-loc-warn", children: /* @__PURE__ */ a3(Banner, { kind: "warn", children: allowNotice }) })
    ] }),
    /* @__PURE__ */ a3(Section, { title: "将要写入", children: /* @__PURE__ */ a3("div", { class: "group pk-items", children: [
      preview.books.map((item) => /* @__PURE__ */ a3(BookItem, { item, regexItems: preview.regexes, busy, onChoose: choose }, `b:${item.原名}`)),
      preview.regexes.map((item) => /* @__PURE__ */ a3(RegexItem, { item, busy, onChoose: choose, onPickMatch: pickMatch }, `r:${item.原名}`))
    ] }) }),
    notes.length > 0 && /* @__PURE__ */ a3("ul", { class: "pk-notes", children: notes.map((note) => /* @__PURE__ */ a3("li", { children: note }, note)) })
  ] }) });
}

// src/ui/pages/package/installed.jsx
function formatTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" });
}
function Chips({ items }) {
  return /* @__PURE__ */ a3("div", { class: "pk-chips", children: items.map((item, index) => {
    const reason = item.written ? "已不存在" : "未写入";
    return /* @__PURE__ */ a3("span", { class: cx("pk-chip", !item.exists && "is-gone"), title: item.exists ? void 0 : reason, children: [
      item.name,
      !item.exists && /* @__PURE__ */ a3("span", { class: "sr", children: [
        "（",
        reason,
        "）"
      ] })
    ] }, index);
  }) });
}
function removalBody({ books, regexes, kept }) {
  const lines = [];
  if (books.length > 0) lines.push(`世界书：${books.join("、")}`);
  if (regexes.length > 0) lines.push(`正则：${regexes.map((regex) => regex.名称).join("、")}`);
  if (kept.length > 0) lines.push(`保留（之后导入的包也在使用）：${kept.join("、")}`);
  lines.push("", "导入后对它们的修改一并删除，无法恢复。聊天内容和 GVU 数据保留。");
  if (regexes.length > 0) lines.push("隐藏更新块的正则删除后，旧回复中的更新块会显示出来。");
  return lines.join("\n");
}
function PackageCard({ card, deleting, busy, onDelete, onForget }) {
  const { record: record2 } = card;
  const meta = [record2.版本, record2.作者].filter(Boolean).join(" · ");
  return /* @__PURE__ */ a3("article", { class: "pk-card", children: [
    /* @__PURE__ */ a3("header", { class: "pk-card-head", children: [
      /* @__PURE__ */ a3("div", { class: "pk-card-title", children: [
        /* @__PURE__ */ a3("span", { class: "pk-card-name", children: card.name }),
        meta && /* @__PURE__ */ a3("span", { class: "pk-card-meta", children: meta })
      ] }),
      /* @__PURE__ */ a3("span", { class: "pk-card-time num", role: deleting ? "status" : void 0, children: deleting ? "正在删除" : formatTime(record2.时间) }),
      /* @__PURE__ */ a3(
        Menu,
        {
          label: `${card.name}的更多操作`,
          title: card.name,
          items: [
            { label: "仅移除记录", icon: "x", disabled: busy, onSelect: onForget },
            { label: "删除世界书和正则", icon: "trash", danger: true, disabled: busy, onSelect: onDelete }
          ]
        }
      )
    ] }),
    /* @__PURE__ */ a3("ul", { class: "pk-lines", children: [
      card.books.map((book) => /* @__PURE__ */ a3("li", { class: "pk-line", children: [
        /* @__PURE__ */ a3(Icon, { name: "book" }),
        /* @__PURE__ */ a3("div", { children: [
          /* @__PURE__ */ a3("span", { class: cx(!book.exists && "is-gone"), children: book.name }),
          !book.exists && /* @__PURE__ */ a3("span", { class: "pk-gone-tag", children: "已不存在" }),
          book.regexes.length > 0 && /* @__PURE__ */ a3(Chips, { items: book.regexes })
        ] })
      ] }, book.name)),
      card.others.length > 0 && /* @__PURE__ */ a3("li", { class: "pk-line", children: [
        /* @__PURE__ */ a3(Icon, { name: "regex" }),
        /* @__PURE__ */ a3("div", { children: [
          /* @__PURE__ */ a3("span", { class: "pk-line-label", children: "其他正则" }),
          /* @__PURE__ */ a3(Chips, { items: card.others })
        ] })
      ] })
    ] }),
    record2.位置 && /* @__PURE__ */ a3("div", { class: "pk-card-foot", children: [
      "正则位置：",
      locationLabel(record2.位置)
    ] })
  ] });
}
function InstalledView({ onImport, onCreate, onBusy }) {
  const { confirm, layout } = usePanel();
  const [cards, setCards] = d2(null);
  const [failure, setFailure] = d2(null);
  const [deleting, setDeleting] = d2(null);
  A2(() => {
    let alive = true;
    loadInstalled().then(
      (list) => alive && setCards(list),
      (error) => alive && setFailure(error.message)
    );
    return () => {
      alive = false;
    };
  }, []);
  const forget = guarded("移除记录", async (name, body = "世界书和正则不会被删除。") => {
    const ok2 = await confirm({ title: `从记录中移除“${name}”？`, body, confirmLabel: "移除", danger: true });
    if (!ok2) return;
    removeRecord(name);
    setCards((list) => list.filter((card) => card.name !== name));
  });
  const remove = guarded("删除包", async (name) => {
    const plan = await planRemoval(name);
    if (plan.books.length + plan.regexes.length === 0) {
      await forget(name, plan.kept.length > 0 ? "世界书和正则由之后导入的包使用，不会被删除。" : "世界书和正则均已不存在。");
      return;
    }
    if (!await confirm({ title: `删除“${name}”？`, body: removalBody(plan), confirmLabel: "删除", danger: true })) return;
    setDeleting(name);
    onBusy(true);
    try {
      const notices = await removePackage(name, plan);
      notifier.success(`已删除“${name}”`, "GVU");
      for (const notice of notices) notifier.warning(notice, "GVU");
    } finally {
      onBusy(false);
      setDeleting(null);
      setCards(await loadInstalled());
    }
  });
  const createButton = /* @__PURE__ */ a3(Button, { icon: "plus", disabled: deleting !== null, onClick: onCreate, children: "新建包" });
  const importButton = /* @__PURE__ */ a3(Button, { kind: "primary", icon: "in", disabled: deleting !== null, onClick: onImport, children: "导入" });
  const emptyOnPhone = layout === "phone" && cards?.length === 0;
  const actions = emptyOnPhone ? null : /* @__PURE__ */ a3($2, { children: [
    createButton,
    importButton
  ] });
  let content;
  if (failure) content = /* @__PURE__ */ a3(Banner, { kind: "err", children: [
    "导入记录读取失败：",
    failure
  ] });
  else if (!cards) content = /* @__PURE__ */ a3(Skeleton, {});
  else if (cards.length === 0) {
    content = /* @__PURE__ */ a3(Empty, { icon: "box", title: "尚未导入 GVU 包", children: emptyOnPhone && /* @__PURE__ */ a3($2, { children: [
      importButton,
      createButton
    ] }) });
  } else content = cards.map((card) => /* @__PURE__ */ a3(
    PackageCard,
    {
      card,
      deleting: deleting === card.name,
      busy: deleting !== null,
      onDelete: () => remove(card.name),
      onForget: () => forget(card.name)
    },
    card.name
  ));
  return /* @__PURE__ */ a3(Page, { crumb: ["GVU 包"], actions, children: content });
}

// src/ui/pages/package/pack.jsx
var CRUMB2 = ["GVU 包", "新建包"];
var PREF_AUTHOR = "gvu_pack_author";
var DEFAULT_VERSION = "1.0.0";
var LIST_TABS = [
  { value: "books", label: "世界书" },
  { value: "regexes", label: "正则" }
];
var toggled = (set, key) => {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
};
function PickList({ title, groups, selected, onToggle, emptyText }) {
  const [query, setQuery] = d2("");
  const needle = query.trim().toLowerCase();
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const shown = groups.map((group) => ({ ...group, items: group.items.filter((item) => needle === "" || item.name.toLowerCase().includes(needle)) })).filter((group) => group.items.length > 0);
  if (total === 0) return /* @__PURE__ */ a3("div", { class: "pk-none", children: emptyText });
  return /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(SearchField, { value: query, onInput: setQuery, placeholder: `搜索${title}` }),
    shown.length === 0 && /* @__PURE__ */ a3("div", { class: "pk-none", children: "无匹配项" }),
    shown.map((group) => /* @__PURE__ */ a3("div", { class: "pk-group", children: [
      group.label && /* @__PURE__ */ a3("div", { class: "pk-group-label", children: group.label }),
      group.items.map((item) => /* @__PURE__ */ a3(
        "button",
        {
          type: "button",
          role: "checkbox",
          class: "pk-pick",
          "aria-checked": String(selected.has(item.key)),
          title: item.name,
          onClick: () => onToggle(item.key),
          children: [
            /* @__PURE__ */ a3("span", { class: "pk-box", children: /* @__PURE__ */ a3(Icon, { name: "check", size: 12 }) }),
            /* @__PURE__ */ a3("span", { class: "pk-pick-name", children: item.name })
          ]
        },
        item.key
      ))
    ] }, group.label))
  ] });
}
var Field = ({ label, children }) => /* @__PURE__ */ a3("label", { class: "pk-field", children: [
  /* @__PURE__ */ a3("span", { class: "pk-field-label", children: label }),
  children
] });
function PackFlow({ onExit }) {
  const { layout } = usePanel();
  const [source, setSource] = d2(null);
  const [failure, setFailure] = d2(null);
  const [step, setStep] = d2("select");
  const [tab, setTab] = d2("books");
  const [books, setBooks] = d2(() => /* @__PURE__ */ new Set());
  const [regexKeys, setRegexKeys] = d2(() => /* @__PURE__ */ new Set());
  const [meta, setMeta] = d2(() => ({ 名称: "", 版本: DEFAULT_VERSION, 作者: readPref(PREF_AUTHOR, "") }));
  const [owners, setOwners] = d2(() => /* @__PURE__ */ new Map());
  const [errors, setErrors] = d2([]);
  const [exporting, setExporting] = d2(false);
  A2(() => {
    let alive = true;
    packingSources().then(
      (result) => {
        if (!alive) return;
        for (const error of result.errors) notifier.warning(error, "GVU");
        setSource(result);
      },
      (error) => alive && setFailure(error.message)
    );
    return () => {
      alive = false;
    };
  }, []);
  if (!source) {
    return /* @__PURE__ */ a3(Page, { crumb: CRUMB2, onBack: onExit, children: failure ? /* @__PURE__ */ a3(Banner, { kind: "err", children: [
      "读取世界书和正则失败：",
      failure
    ] }) : /* @__PURE__ */ a3(Skeleton, {}) });
  }
  const bookGroups = [{ label: "", items: source.books.map((name) => ({ key: name, name })) }];
  const regexGroups = source.sources.map((group, groupIndex) => ({
    label: locationLabel(group.location),
    items: group.scripts.map((script, index) => ({ key: `${groupIndex}:${index}`, name: script.scriptName ?? "", script }))
  }));
  const bookList = source.books.filter((name) => books.has(name));
  const scripts = regexGroups.flatMap((group) => group.items.filter((item) => regexKeys.has(item.key)).map((item) => item.script));
  const regexNames = [...new Set(scripts.map((script) => script.scriptName))];
  const ownerOf = (name) => bookList.includes(owners.get(name)) ? owners.get(name) : "";
  const fallbackName = defaultPackageName(bookList, scripts);
  const picked = [bookList.length > 0 && `${bookList.length} 本世界书`, scripts.length > 0 && `${scripts.length} 条正则`].filter(Boolean).join(" · ");
  const setField = (field) => (event) => {
    const { value } = event.currentTarget;
    setMeta((current2) => ({ ...current2, [field]: value }));
  };
  const exportPackage = guarded("导出", async () => {
    setErrors([]);
    setExporting(true);
    try {
      const author = meta.作者.trim();
      const result = await makePackage({ 名称: meta.名称.trim() || fallbackName, 版本: meta.版本.trim(), 作者: author }, bookList, scripts, owners);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      downloadBlob(result.fileName, result.blob);
      writePref(PREF_AUTHOR, author);
      if (!isTauriTavern()) notifier.success(`已导出 ${result.fileName}`, "GVU");
    } finally {
      setExporting(false);
    }
  });
  if (step === "select") {
    const bookPicker = /* @__PURE__ */ a3(PickList, { title: "世界书", groups: bookGroups, selected: books, onToggle: (key) => setBooks((current2) => toggled(current2, key)), emptyText: "没有世界书" });
    const regexPicker = /* @__PURE__ */ a3(PickList, { title: "正则", groups: regexGroups, selected: regexKeys, onToggle: (key) => setRegexKeys((current2) => toggled(current2, key)), emptyText: "没有可用的正则" });
    const footer2 = /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3("span", { class: "foot-info", children: picked ? `已选 ${picked}` : "选择世界书和正则" }),
      /* @__PURE__ */ a3(Button, { kind: "primary", disabled: !picked, onClick: () => setStep("info"), children: "下一步" })
    ] });
    return /* @__PURE__ */ a3(Page, { crumb: CRUMB2, onBack: onExit, footer: footer2, children: /* @__PURE__ */ a3(Step, { step, children: layout === "desk" ? /* @__PURE__ */ a3("div", { class: "pk-cols", children: [
      /* @__PURE__ */ a3(Section, { title: "世界书", children: bookPicker }),
      /* @__PURE__ */ a3(Section, { title: "正则", children: regexPicker })
    ] }) : /* @__PURE__ */ a3($2, { children: [
      /* @__PURE__ */ a3(Segmented, { class: "pk-tabs", tabs: true, label: "列表", options: LIST_TABS, value: tab, onChange: setTab }),
      tab === "books" ? bookPicker : regexPicker
    ] }) }) });
  }
  const footer = /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(
      Button,
      {
        kind: "ghost",
        icon: "chevLeft",
        onClick: () => {
          setErrors([]);
          setStep("select");
        },
        disabled: exporting,
        children: "上一步"
      }
    ),
    /* @__PURE__ */ a3("span", { class: "foot-info" }),
    /* @__PURE__ */ a3(Button, { kind: "primary", icon: "out", onClick: exportPackage, disabled: exporting, children: "导出" })
  ] });
  return /* @__PURE__ */ a3(Page, { crumb: CRUMB2, onBack: onExit, footer, children: /* @__PURE__ */ a3(Step, { step, children: [
    /* @__PURE__ */ a3(Section, { title: "信息", children: /* @__PURE__ */ a3("div", { class: "pk-form", children: [
      /* @__PURE__ */ a3(Field, { label: "包名", children: /* @__PURE__ */ a3("input", { class: "input", value: meta.名称, placeholder: fallbackName, onInput: setField("名称") }) }),
      /* @__PURE__ */ a3(Field, { label: "版本", children: /* @__PURE__ */ a3("input", { class: "input", value: meta.版本, onInput: setField("版本") }) }),
      /* @__PURE__ */ a3(Field, { label: "作者", children: /* @__PURE__ */ a3("input", { class: "input", value: meta.作者, onInput: setField("作者") }) })
    ] }) }),
    bookList.length > 1 && regexNames.length > 0 && /* @__PURE__ */ a3(Section, { title: "所属世界书", children: /* @__PURE__ */ a3("div", { class: "group", children: regexNames.map((name) => /* @__PURE__ */ a3(Row, { label: name, children: /* @__PURE__ */ a3(
      Dropdown,
      {
        label: `${name}所属的世界书`,
        align: "right",
        value: ownerOf(name),
        options: [{ value: "", label: "不配对" }, ...bookList.map((book) => ({ value: book, label: book }))],
        onChange: (value) => setOwners((current2) => new Map(current2).set(name, value))
      }
    ) }, name)) }) }),
    errors.length > 0 && /* @__PURE__ */ a3("div", { class: "pk-banners", children: /* @__PURE__ */ a3(Banner, { kind: "err", children: [
      /* @__PURE__ */ a3("strong", { children: "无法导出" }),
      /* @__PURE__ */ a3("ul", { class: "pk-list", children: errors.map((error, index) => /* @__PURE__ */ a3("li", { children: error }, index)) })
    ] }) })
  ] }) });
}

// src/ui/pages/package.jsx
var hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
function PackagePage() {
  const { layout, setLeaveGuard } = usePanel();
  const [flow, setFlow] = d2({ kind: "installed" });
  const [dragging, setDragging] = d2(false);
  const fileInput = T2(null);
  const busy = T2(false);
  const dragDepth = T2(0);
  const fileCount = T2(0);
  const home = () => setFlow({ kind: "installed" });
  const openFile = (file) => {
    if (!busy.current) setFlow({ kind: "import", file, id: ++fileCount.current });
  };
  const pickFile = () => {
    if (!busy.current) fileInput.current?.click();
  };
  const onBusy = (on) => {
    busy.current = on;
    setLeaveGuard(
      on ? async () => {
        notifier.info("操作尚未完成，请稍候", "GVU");
        return false;
      } : null
    );
  };
  const acceptsDrop = () => !busy.current && flow.kind !== "pack";
  const dropHandlers = layout === "desk" ? {
    onDragEnter: (event) => {
      if (!hasFiles(event) || !acceptsDrop()) return;
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragLeave: () => {
      if (dragDepth.current === 0) return;
      dragDepth.current -= 1;
      if (dragDepth.current === 0) setDragging(false);
    },
    onDragOver: (event) => {
      if (event.dataTransfer) event.dataTransfer.dropEffect = hasFiles(event) && acceptsDrop() ? "copy" : "none";
    },
    onDrop: (event) => {
      dragDepth.current = 0;
      setDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file && acceptsDrop()) openFile(file);
    }
  } : {};
  let view;
  if (flow.kind === "import") view = /* @__PURE__ */ a3(ImportFlow, { file: flow.file, onPick: pickFile, onExit: home, onBusy }, flow.id);
  else if (flow.kind === "pack") view = /* @__PURE__ */ a3(PackFlow, { onExit: home });
  else view = /* @__PURE__ */ a3(InstalledView, { onImport: pickFile, onCreate: () => setFlow({ kind: "pack" }), onBusy });
  return /* @__PURE__ */ a3("div", { class: cx("pk-root", dragging && "is-drop"), ...dropHandlers, children: [
    view,
    /* @__PURE__ */ a3(
      "input",
      {
        ref: fileInput,
        type: "file",
        accept: ".json,application/json",
        hidden: true,
        onChange: (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) openFile(file);
        }
      }
    )
  ] });
}

// src/ui/pages/parse.jsx
function ModelField({ url, model, required, onChange }) {
  const [list, setList] = d2({ phase: "idle", models: null });
  const load = async () => {
    setList({ phase: "loading", models: null });
    try {
      const models = await listModels();
      setList({ phase: models.length > 0 ? "idle" : "error", models: models.length > 0 ? models : null });
    } catch (error) {
      logWarn("获取模型列表失败", errorText(error));
      setList({ phase: "error", models: null });
    }
  };
  const names = list.models && [.../* @__PURE__ */ new Set([...model ? [model] : [], ...list.models])];
  return /* @__PURE__ */ a3(Row, { wide: true, label: "模型", hint: list.phase === "error" && "获取失败，请检查地址和 KEY", children: names ? /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(Dropdown, { label: "模型", align: "right", value: model, options: names.map((name) => ({ value: name, label: name })), onChange }),
    /* @__PURE__ */ a3(IconButton, { icon: "edit", label: "手动填写", onClick: () => setList({ phase: "idle", models: null }) })
  ] }) : /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(
      "input",
      {
        class: cx("input", required && "is-invalid"),
        type: "text",
        value: model,
        "aria-label": "模型",
        placeholder: url ? "必填" : "默认使用主模型",
        spellcheck: false,
        autocapitalize: "none",
        onInput: (event) => onChange(event.currentTarget.value.trim())
      }
    ),
    /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", disabled: !url || list.phase === "loading", onClick: load, children: list.phase === "loading" ? "获取中" : "获取列表" })
  ] }) });
}
function ParsePage() {
  const [config, setConfig] = d2(readExtraModel);
  const change = (changes) => {
    writeExtraModel(changes);
    setConfig((current2) => ({ ...current2, ...changes }));
  };
  const { enabled, url, key, model } = config;
  return /* @__PURE__ */ a3(Page, { crumb: ["模型解析"], children: [
    /* @__PURE__ */ a3(Section, { children: /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(Row, { label: "独立模型解析", hint: "收到回复后另发一次请求更新变量，条例标题须含 [gvu_update]", children: /* @__PURE__ */ a3(Switch, { label: "启用独立模型解析", checked: enabled, onChange: (on) => change({ enabled: on }) }) }) }) }),
    /* @__PURE__ */ a3(Section, { title: "接口", hint: "不填写时，默认使用酒馆的主模型", children: /* @__PURE__ */ a3(Group, { children: [
      /* @__PURE__ */ a3(Row, { wide: true, label: "API 地址", children: /* @__PURE__ */ a3(
        "input",
        {
          class: "input",
          type: "url",
          value: url,
          "aria-label": "API 地址",
          placeholder: "https://example.com/v1",
          spellcheck: false,
          autocapitalize: "none",
          onInput: (event) => change({ url: event.currentTarget.value.trim() })
        }
      ) }),
      /* @__PURE__ */ a3(Row, { wide: true, label: "KEY", hint: key && !url && "填写 API 地址后生效", children: /* @__PURE__ */ a3(
        "input",
        {
          class: "input",
          type: "password",
          value: key,
          "aria-label": "KEY",
          autocomplete: "new-password",
          onInput: (event) => change({ key: event.currentTarget.value.trim() })
        }
      ) }),
      /* @__PURE__ */ a3(ModelField, { url, model, required: enabled && url !== "" && model === "", onChange: (name) => change({ model: name }) }, `${url}
${key}`)
    ] }) })
  ] });
}

// src/entry-io.js
var staleError2 = (message) => Object.assign(new Error(message), { stale: true });
var pending = /* @__PURE__ */ new Map();
function queueBookOperation(name, run) {
  const result = (pending.get(name) ?? Promise.resolve()).then(run);
  const release = () => {
    if (pending.get(name) === tail) pending.delete(name);
  };
  const tail = result.then(release, release);
  pending.set(name, tail);
  return result;
}
async function readExisting(worldbook) {
  return (await serverWorldNames()).includes(worldbook) ? readBook(worldbook) : null;
}
async function existingBook(worldbook) {
  const book = await readExisting(worldbook);
  if (!book) throw staleError2(`世界书“${worldbook}”已不存在，请重新读取`);
  return book;
}
function checkEntryUids(book) {
  const seen = /* @__PURE__ */ new Set();
  for (const entry of Object.values(book.entries)) {
    const uid = entryUid(entry);
    if (uid === null || seen.has(uid)) throw staleError2("条目 UID 缺失、无效或重复，请修正世界书后重新读取");
    seen.add(uid);
  }
}
async function readSettledBook(worldbook, read = existingBook) {
  const save = await flushWorldbook(worldbook, { forEdit: true });
  let book = await read(worldbook);
  if (save) return { book, unsettled: false, save };
  if (!await hasUnsavedEdits(worldbook, book)) return { book, unsettled: false };
  await sleep(PENDING_SAVE_WAIT_MS);
  book = await read(worldbook);
  return { book, unsettled: await hasUnsavedEdits(worldbook, book) };
}
async function readForEdit(worldbook, read) {
  const settled = await readSettledBook(worldbook, read);
  checkEntryUids(settled.book);
  return settled;
}
var entryByUid = (book, uid) => Object.values(book?.entries ?? {}).find((entry) => String(entry.uid) === String(uid));
function entryOf(book, uid, kind, id) {
  const entry = entryByUid(book, uid);
  const matched = entry && matchEntryComment(entry.comment);
  if (matched?.kind !== kind || matched.id !== id) throw staleError2("条目已在别处删除或改了标题，请重新读取");
  return entry;
}
function declarationsOf(book) {
  const order = (entry) => entry.displayIndex ?? Infinity;
  const declarations = /* @__PURE__ */ new Map();
  for (const entry of Object.values(book.entries ?? {}).sort((a4, b) => order(a4) - order(b) || 0)) {
    const tag = matchEntryComment(entry.comment);
    if (!tag) continue;
    if (!declarations.has(tag.id)) declarations.set(tag.id, { structure: [], init: [] });
    declarations.get(tag.id)[tag.kind].push(entry);
  }
  return declarations;
}
var declarationOf = (book, id) => declarationsOf(book).get(id) ?? { structure: [], init: [] };
async function readSchemaBook(worldbook) {
  const book = await queueBookOperation(worldbook, async () => {
    await flushWorldbook(worldbook);
    return existingBook(worldbook);
  });
  return Array.from(declarationsOf(book), ([id, { structure, init }]) => ({
    id,
    structureText: structure[0]?.content ?? "",
    initTexts: init.map((entry) => entry.content ?? ""),
    error: structure.length === 0 ? `ID ${id} 缺少结构条目` : structure.length > 1 ? `ID ${id} 有多条结构条目` : null
  }));
}
async function writeAndConfirm(worldbook, { book, save }, isSaved, { readBack = readExisting, waitPendingSave = true } = {}) {
  let postError = null;
  if (save) {
    await save(book);
  } else {
    try {
      await postJson("/api/worldinfo/edit", { name: worldbook, data: book });
    } catch (error) {
      logWarn("写入世界书的请求失败", error);
      postError = error;
    }
    if (waitPendingSave) await sleep(PENDING_SAVE_WAIT_MS);
  }
  let saved;
  try {
    saved = await readBack(worldbook);
    if (!saved) throw new Error("世界书未出现在世界书列表中");
    checkEntryUids(saved);
  } catch (error) {
    await refreshWorldbookCache(worldbook, null).catch((refreshError) => logWarn("清除世界书缓存失败", refreshError));
    throw new Error(`读回失败：${error.message}`);
  }
  let notice = null;
  try {
    notice = await refreshWorldbookCache(worldbook, saved) ?? null;
  } catch (error) {
    notice = `世界书“${worldbook}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`;
  }
  if (isSaved(saved)) return { notice };
  if (postError) throw new Error(`写入失败：${postError.message}`);
  throw new Error("未能确认写入：可能被世界书编辑器中尚未保存的修改覆盖，请重新读取后再试");
}
function appendEntries(book, template, comment, texts, previous2) {
  let nextUid = 0;
  let nextIndex = 0;
  for (const [key, entry] of Object.entries(book.entries)) {
    const uid = Math.max(Number(key) || 0, Number(entry.uid) || 0);
    nextUid = Math.max(nextUid, uid + 1);
    nextIndex = Math.max(nextIndex, Number(entry.displayIndex ?? uid) + 1);
  }
  return texts.map((content, index) => {
    const entry = { ...structuredClone(template), uid: nextUid + index, displayIndex: nextIndex + index, comment, content, disable: true };
    if (previous2 && previous2.displayIndex == null) delete entry.displayIndex;
    book.entries[entry.uid] = entry;
    return entry;
  });
}
function setInitTexts(book, id, structure, inits, texts) {
  inits.forEach((entry, index) => {
    entry.content = texts[index] ?? "";
  });
  if (inits.length >= texts.length) return inits;
  return inits.concat(appendEntries(book, structure, `[GInitVar_${id}] 初始变量`, texts.slice(inits.length), inits.at(-1)));
}
function checkEntries(check, structure, inits) {
  const result = check(structure.content, inits.map((entry) => entry.content));
  if (!result.ok) throw new Error(result.error);
}
function sameEntryTexts(entries2, baseline) {
  return entries2.length === baseline.length && entries2.every((entry, i3) => String(entry.uid) === String(baseline[i3].uid) && entry.content === baseline[i3].content);
}
function saveEntries(target2, edits, check, imported) {
  return queueBookOperation(target2.worldbook, () => writeEntries(target2, edits, check, imported));
}
async function writeEntries({ worldbook, id, structureUid }, edits, check, imported) {
  const prepared = await readForEdit(worldbook);
  const { book } = prepared;
  const structure = entryOf(book, structureUid, "structure", id);
  let { init } = declarationOf(book, id);
  if (imported && structure.content !== imported.baselineStructure) throw staleError2("结构条目已在别处修改，请重新读取");
  if (imported && !sameEntryTexts(init, imported.baselineInits)) throw staleError2("初始变量条目已在别处修改，请重新读取");
  const changed = imported ? edits.filter((edit) => edit.kind === "structure") : edits;
  for (const edit of changed) {
    const entry = entryOf(book, edit.uid, edit.kind, id);
    if (entry.content !== edit.baseline) throw staleError2("条目已在别处修改，请重新读取");
    entry.content = edit.content;
  }
  if (imported) init = setInitTexts(book, id, structure, init, imported.initTexts);
  checkEntries(check, structure, init);
  return writeAndConfirm(worldbook, prepared, (saved) => {
    if (!imported) return changed.every((edit) => entryByUid(saved, edit.uid)?.content === edit.content);
    const declaration = declarationOf(saved, id);
    const written = entryByUid(saved, structureUid);
    return declaration.structure.includes(written) && String(written.uid) === String(structureUid) && written.content === structure.content && sameEntryTexts(declaration.init, init);
  });
}
function createInitEntry(target2, content) {
  return queueBookOperation(target2.worldbook, () => writeInitEntry(target2, content));
}
async function writeInitEntry({ worldbook, id, structureUid, baselineStructure }, content) {
  const prepared = await readForEdit(worldbook);
  const { book } = prepared;
  const structure = entryOf(book, structureUid, "structure", id);
  if (structure.content !== baselineStructure) throw staleError2("结构条目已在别处修改，请重新读取");
  if (declarationOf(book, id).init.length > 0) throw staleError2("已有初始变量条目，请重新读取");
  const [entry] = setInitTexts(book, id, structure, [], [content]);
  return writeAndConfirm(worldbook, prepared, (saved) => {
    const found = entryByUid(saved, entry.uid);
    return entryByUid(saved, structureUid)?.content === baselineStructure && found?.comment === entry.comment && found?.content === content;
  });
}
async function saveEntriesAs(current2, target2, draft, check, confirmOverwrite) {
  const { worldbook, id } = target2;
  const idError = checkId(id);
  if (idError) throw new Error(idError);
  if (saveAsAction(current2, target2, false) === "save") {
    const { edits, imported } = draft;
    return edits.length || imported ? saveEntries(current2, edits, check, imported) : { notice: null };
  }
  return queueBookOperation(worldbook, () => writeEntriesAs(current2, target2, draft, check, confirmOverwrite));
}
async function writeEntriesAs(current2, target2, { structureText: structureText2, initTexts }, check, confirmOverwrite) {
  const { worldbook, id } = target2;
  let prepared = await readSettledBook(worldbook);
  let declaration = declarationOf(prepared.book, id);
  const action = saveAsAction(current2, target2, declaration.structure.length + declaration.init.length > 0);
  if (action === "overwrite" && !await confirmOverwrite({ duplicateStructures: Math.max(0, declaration.structure.length - 1) })) return null;
  let sourceStructure;
  if (!declaration.structure.length && current2.worldbook !== worldbook) {
    sourceStructure = entryOf((await readForEdit(current2.worldbook)).book, current2.structureUid, "structure", current2.id);
  }
  if (action === "overwrite" || sourceStructure) {
    prepared = await readSettledBook(worldbook);
    const latest = declarationOf(prepared.book, id);
    if (!sameData(latest, declaration)) throw new Error("另存目标的条目已在别处修改，请重新确认");
    declaration = latest;
  }
  const { book } = prepared;
  const [existing, ...duplicates] = declaration.structure;
  if (duplicates.length) {
    const removed = new Set(duplicates);
    book.entries = Object.fromEntries(Object.entries(book.entries).filter(([, entry]) => !removed.has(entry)));
  }
  checkEntryUids(book);
  let structure = existing;
  if (structure) {
    structure.content = structureText2;
  } else {
    const template = sourceStructure ?? entryOf(book, current2.structureUid, "structure", current2.id);
    [structure] = appendEntries(book, template, `[GSchema_${id}] 结构`, [structureText2]);
  }
  const inits = setInitTexts(book, id, structure, declaration.init, initTexts.length ? initTexts : [""]);
  checkEntries(check, structure, inits);
  return writeAndConfirm(worldbook, prepared, (saved) => sameData(declarationOf(saved, id), { structure: [structure], init: inits }));
}

// src/ui/pages/schema/init-data.js
function misfitPath(raw, data, path2 = []) {
  if (!isPlainObject(raw) || !isPlainObject(data)) return sameData(raw, data) ? null : path2;
  for (const key of Object.keys(raw)) {
    const found = Object.hasOwn(data, key) ? misfitPath(raw[key], data[key], [...path2, key]) : [...path2, key];
    if (found) return found;
  }
  return null;
}
function readInitData(schema, text) {
  if (text.includes("{{")) return { ok: false, error: "初始变量含宏，无法可视编辑" };
  const body = stripCodeFence(text);
  if (body === "") return { ok: true, data: conformData(schema, {}) };
  let raw;
  try {
    raw = JSON.parse(body);
  } catch {
    return { ok: false, error: "初始变量不是 JSON，无法可视编辑" };
  }
  if (!isPlainObject(raw)) return { ok: false, error: "初始变量应为对象，无法可视编辑" };
  const data = conformData(schema, raw);
  const misfit = misfitPath(raw, data);
  if (misfit) return { ok: false, error: `初始变量的“${misfit.join(" › ")}”与结构不符，无法可视编辑` };
  return { ok: true, data };
}
var initText = (data) => JSON.stringify(data, null, 2);

// src/ui/pages/schema/unavailable.jsx
function Unavailable({ reason, onSource }) {
  return /* @__PURE__ */ a3(Empty, { icon: "braces", title: reason, children: /* @__PURE__ */ a3(Button, { onClick: onSource, children: "改用源码" }) });
}

// src/ui/pages/schema/init-editor.jsx
function InitForm({ id, schema, initial, loaded, onInput, onProblem, disabled }) {
  const form = T2(null);
  const [draft, setDraft] = d2(() => createDraft(initial));
  const latest = T2(draft);
  const update = (change) => {
    const next = change(latest.current);
    latest.current = next;
    setDraft(next);
    onInput(initText(next.data));
  };
  const errors = w2(() => collectErrors(schema, draft.data), [schema, draft]);
  A2(() => {
    const element = form.current;
    const report2 = () => onProblem(element.querySelector(".dv-name .field-error")?.textContent || Object.values(errors)[0] || null);
    report2();
    const observer = new hostWindow.MutationObserver(report2);
    observer.observe(element, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      onProblem(null);
    };
  }, [errors, onProblem]);
  return /* @__PURE__ */ a3("div", { class: "sv", ref: form, children: /* @__PURE__ */ a3(Editor, { id, foldKey: `${id}
初始变量`, schema, loaded, defaults: {}, draft, update, errors, disabled }) });
}
function InitEditor({ id, schema, text, savedText, onInput, onProblem, onSource, disabled }) {
  const [start] = d2(() => {
    const current2 = readInitData(schema, text);
    if (!current2.ok) return current2;
    const saved = readInitData(schema, savedText);
    return { ...current2, loaded: saved.ok ? saved.data : current2.data };
  });
  if (!start.ok) return /* @__PURE__ */ a3(Unavailable, { reason: start.error, onSource });
  return /* @__PURE__ */ a3(InitForm, { id, schema, initial: start.data, loaded: start.loaded, onInput, onProblem, disabled });
}

// src/ui/pages/schema/ops.js
var MEMBER = "*";
var MEMBER_NAME = "成员";
var DEFAULT_OPTIONS = ["选项一", "选项二"];
var LEAF_TYPES = [
  { value: "int", label: "整数" },
  { value: "num", label: "数值" },
  { value: "str", label: "文字" },
  { value: "bool", label: "开关" },
  { value: "str[]", label: "文字列表" },
  { value: "enum", label: "选项" }
];
var typeLabel = (type) => LEAF_TYPES.find((entry) => entry.value === type).label;
var leafLimits = (leaf) => ({ min: leaf.min, max: leaf.max, limit: leaf.maxLength ?? leaf.maxItems, options: leaf.options });
function makeLeaf(type, { min, max, limit, options } = {}) {
  const leaf = { kind: "leaf", type };
  if ((type === "int" || type === "num") && min !== void 0) Object.assign(leaf, { min, max });
  if (type === "str" && limit !== void 0) leaf.maxLength = limit;
  if (type === "str[]" && limit !== void 0) leaf.maxItems = limit;
  if (type === "enum") leaf.options = options?.length ? options : DEFAULT_OPTIONS;
  return leaf;
}
function changeLeafType(leaf, type) {
  if (leaf.type === type) return leaf;
  const limits = leafLimits(leaf);
  if (type === "int" && !(Number.isSafeInteger(limits.min) && Number.isSafeInteger(limits.max))) Object.assign(limits, { min: void 0, max: void 0 });
  return makeLeaf(type, limits);
}
function leafSummary(leaf) {
  const label = typeLabel(leaf.type);
  switch (leaf.type) {
    case "int":
    case "num":
      return leaf.min === void 0 ? label : `${label} ${leaf.min}–${leaf.max}`;
    case "str":
      return leaf.maxLength === void 0 ? label : `${label} ≤${leaf.maxLength}`;
    case "str[]":
      return leaf.maxItems === void 0 ? label : `${label} ≤${leaf.maxItems}`;
    case "enum":
      return `${label} ${leaf.options.join("/")}`;
    default:
      return label;
  }
}
var DECIMAL = /^-?\d+(?:\.\d+)?$/;
var INTEGER = /^-?\d+$/;
function parseBound(text, integer) {
  if (!(integer ? INTEGER : DECIMAL).test(text)) return null;
  const number = Number(text);
  if (integer && !Number.isSafeInteger(number)) return null;
  return DECIMAL.test(String(number)) ? number + 0 : null;
}
function rangeFromText(type, minText, maxText) {
  const [min, max] = [minText, maxText].map((text) => text.trim());
  if (min === "" && max === "") return { ok: true };
  if (min === "" || max === "") return { ok: false, pending: true, error: "最小和最大需同时填写" };
  const [low, high] = [min, max].map((text) => parseBound(text, type === "int"));
  if (low === null || high === null) return { ok: false, error: type === "int" ? "应为整数" : "应为数值" };
  if (low > high) return { ok: false, error: "最小不能大于最大" };
  return { ok: true, min: low, max: high };
}
function limitFromText(text) {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true };
  const limit = /^\d+$/.test(trimmed) ? Number(trimmed) : 0;
  return Number.isSafeInteger(limit) && limit > 0 ? { ok: true, limit } : { ok: false, error: "应为正整数" };
}
function optionError(name, options) {
  if (name === "") return "选项不能为空";
  if (name.includes("|")) return "选项不能包含 |";
  if (options.includes(name)) return "已有同名选项";
  return null;
}
var fieldNameError = (name, siblings) => name === "*" ? "名称不能为 *" : memberNameError(name, siblings, "字段");
var childEntries = (node) => node.kind === "branch" ? Object.entries(node.children) : [[MEMBER, node.item]];
var withChildren = (node, entries2) => node.kind === "branch" ? { kind: "branch", children: Object.fromEntries(entries2) } : { kind: "dynamic", item: entries2[0][1] };
var nodeAt = (root, path2) => path2.reduce((node, key) => node.kind === "branch" ? node.children[key] : node.item, root);
function updateAt(node, path2, change) {
  if (path2.length === 0) return change(node);
  const [head, ...rest] = path2;
  return withChildren(node, childEntries(node).map(([key, child]) => [key, key === head ? updateAt(child, rest, change) : child]));
}
var setNode = (root, path2, node) => updateAt(root, path2, () => node);
var uniqueName = (base, taken) => {
  let name = base;
  for (let count = 2; taken.includes(name); count += 1) name = `${base} ${count}`;
  return name;
};
var newBranch = () => ({ kind: "branch", children: { 新字段: makeLeaf("str") } });
var NEW_NODES = {
  leaf: ["新字段", () => makeLeaf("str")],
  branch: ["新枝", newBranch],
  dynamic: ["新动态枝", () => ({ kind: "dynamic", item: newBranch() })]
};
function addChild(root, path2, kind) {
  const [base, create] = NEW_NODES[kind];
  const name = uniqueName(base, Object.keys(nodeAt(root, path2).children));
  return { root: updateAt(root, path2, (branch) => withChildren(branch, [...childEntries(branch), [name, create()]])), path: [...path2, name] };
}
function canRemove(root, path2) {
  if (path2.length === 0) return false;
  const parent = nodeAt(root, path2.slice(0, -1));
  return parent.kind === "branch" && Object.keys(parent.children).length > 1;
}
var removeAt = (root, path2) => updateAt(root, path2.slice(0, -1), (parent) => withChildren(parent, childEntries(parent).filter(([key]) => key !== path2.at(-1))));
function renameAt(root, path2, to) {
  return updateAt(root, path2.slice(0, -1), (parent) => withChildren(parent, childEntries(parent).map(([key, child]) => [key === path2.at(-1) ? to : key, child])));
}
function moveAt(root, path2, delta) {
  return updateAt(root, path2.slice(0, -1), (parent) => {
    if (parent.kind !== "branch") return parent;
    const entries2 = childEntries(parent);
    const from = entries2.findIndex(([key]) => key === path2.at(-1));
    const to = from + delta;
    if (from < 0 || to < 0 || to >= entries2.length) return parent;
    [entries2[from], entries2[to]] = [entries2[to], entries2[from]];
    return withChildren(parent, entries2);
  });
}
function canMove(root, path2, delta) {
  const name = path2.at(-1);
  const position = (node) => Object.keys(nodeAt(node, path2.slice(0, -1)).children ?? {}).indexOf(name);
  return position(root) >= 0 && position(moveAt(root, path2, delta)) === position(root) + delta;
}
var toDynamic = (root, path2) => updateAt(root, path2, (node) => ({ kind: "dynamic", item: node }));
var toBranch = (root, path2) => updateAt(root, path2, ({ item }) => ({ kind: "branch", children: item.kind === "branch" ? item.children : { [MEMBER_NAME]: item } }));
function structureJson(node) {
  if (node.kind === "leaf") return node.source ?? formatLeaf(node);
  if (node.kind === "dynamic") return { [MEMBER]: structureJson(node.item) };
  return Object.fromEntries(Object.entries(node.children).map(([key, child]) => [key, structureJson(child)]));
}
var structureText = (node) => JSON.stringify(structureJson(node), null, 2);

// src/ui/pages/schema/structure-editor.jsx
function useProblem(report2, error) {
  const token = T2({});
  A2(() => report2(token.current, error), [error]);
  A2(() => () => report2(token.current, null), []);
}
function Field2({ label, error, children }) {
  return /* @__PURE__ */ a3("div", { class: "sv-field", children: [
    /* @__PURE__ */ a3("span", { class: "sv-label", children: label }),
    /* @__PURE__ */ a3("div", { class: "sv-ctl", children: [
      children,
      error && /* @__PURE__ */ a3("span", { class: "field-error", children: error })
    ] })
  ] });
}
function NameField({ value, siblings, label, autoFocus = false, report: report2, onCommit, onCancel }) {
  const { pushLayer } = usePanel();
  const [text, setText] = d2(value);
  const input = T2(null);
  const layer = T2(null);
  const cancelled = T2(false);
  const name = text.trim();
  const error = name === value ? null : fieldNameError(name, siblings);
  useProblem(report2, error);
  const unlisten = () => {
    layer.current?.();
    layer.current = null;
  };
  A2(() => {
    if (autoFocus) {
      input.current.focus();
      input.current.select();
    }
    return unlisten;
  }, []);
  const finish = () => {
    unlisten();
    if (error && !cancelled.current) return;
    if (cancelled.current || name === value) {
      cancelled.current = false;
      setText(value);
      onCancel?.();
      return;
    }
    setText(name);
    onCommit(name);
  };
  return /* @__PURE__ */ a3("span", { class: "sv-name", children: [
    /* @__PURE__ */ a3(
      "input",
      {
        ref: input,
        class: cx("input", error && "is-invalid"),
        type: "text",
        value: text,
        "aria-label": label,
        "aria-invalid": error ? "true" : void 0,
        onInput: (event) => setText(event.currentTarget.value),
        onFocus: () => {
          layer.current ??= pushLayer(() => {
            cancelled.current = true;
            input.current.blur();
          });
        },
        onKeyDown: (event) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          if (!error) event.currentTarget.blur();
        },
        onBlur: finish
      }
    ),
    error && /* @__PURE__ */ a3("span", { class: "field-error", children: error })
  ] });
}
function RangeField({ leaf, set, report: report2 }) {
  const [texts, setTexts] = d2({ min: String(leaf.min ?? ""), max: String(leaf.max ?? "") });
  const [active, setActive] = d2(false);
  const result = rangeFromText(leaf.type, texts.min, texts.max);
  const error = result.ok || result.pending && active ? null : result.error;
  useProblem(report2, result.ok ? null : `范围：${result.error}`);
  const change = (key) => (event) => {
    const next = { ...texts, [key]: event.currentTarget.value };
    setTexts(next);
    const parsed = rangeFromText(leaf.type, next.min, next.max);
    if (parsed.ok && (parsed.min !== leaf.min || parsed.max !== leaf.max)) set(makeLeaf(leaf.type, parsed));
  };
  const box = (key, label) => /* @__PURE__ */ a3(
    "input",
    {
      class: cx("input", error && "is-invalid"),
      type: "text",
      value: texts[key],
      placeholder: label,
      "aria-label": label,
      onInput: change(key),
      onFocus: () => setActive(true),
      onBlur: () => setActive(false)
    }
  );
  return /* @__PURE__ */ a3(Field2, { label: "范围", error, children: /* @__PURE__ */ a3("span", { class: "sv-pair", children: [
    box("min", "最小"),
    /* @__PURE__ */ a3("span", { class: "sv-dash", "aria-hidden": "true", children: "–" }),
    box("max", "最大")
  ] }) });
}
function LimitField({ leaf, set, report: report2 }) {
  const current2 = leaf.maxLength ?? leaf.maxItems;
  const [text, setText] = d2(current2 === void 0 ? "" : String(current2));
  const label = leaf.type === "str" ? "最多字数" : "最多项数";
  const result = limitFromText(text);
  useProblem(report2, result.ok ? null : `${label}：${result.error}`);
  return /* @__PURE__ */ a3(Field2, { label, error: result.ok ? null : result.error, children: /* @__PURE__ */ a3(
    "input",
    {
      class: cx("input sv-limit", !result.ok && "is-invalid"),
      type: "text",
      inputMode: "numeric",
      value: text,
      placeholder: "不限",
      "aria-label": label,
      onInput: (event) => {
        const value = event.currentTarget.value;
        setText(value);
        const parsed = limitFromText(value);
        if (parsed.ok && parsed.limit !== current2) set(makeLeaf(leaf.type, { limit: parsed.limit }));
      }
    }
  ) });
}
function OptionsField({ leaf, set, report: report2 }) {
  const [text, setText] = d2("");
  const [error, setError] = d2(null);
  useProblem(report2, error);
  const { options } = leaf;
  const commit = (next) => set(makeLeaf("enum", { options: next }));
  const add = (value) => {
    const name = value.trim();
    const problem = name === "" ? null : optionError(name, options);
    setError(problem);
    if (name === "" || problem) return;
    commit([...options, name]);
    setText("");
  };
  return /* @__PURE__ */ a3(Field2, { label: "选项", error, children: /* @__PURE__ */ a3("div", { class: "sv-opts", children: [
    options.map((option2, index) => /* @__PURE__ */ a3("span", { class: "sv-opt", children: [
      index === 0 ? /* @__PURE__ */ a3("span", { class: "sv-opt-name is-first", title: option2, children: [
        /* @__PURE__ */ a3("span", { class: "sv-default", children: "默认" }),
        /* @__PURE__ */ a3("span", { class: "sv-opt-text", children: option2 })
      ] }) : /* @__PURE__ */ a3("button", { type: "button", class: "sv-opt-name", title: `设为第一项：${option2}`, "aria-label": `设 ${option2} 为第一项`, onClick: () => commit([option2, ...options.filter((other) => other !== option2)]), children: /* @__PURE__ */ a3("span", { class: "sv-opt-text", children: option2 }) }),
      /* @__PURE__ */ a3("button", { type: "button", class: "sv-opt-x", "aria-label": `移除 ${option2}`, disabled: options.length === 1, onClick: () => commit(options.filter((other) => other !== option2)), children: /* @__PURE__ */ a3(Icon, { name: "x", size: 12 }) })
    ] }, option2)),
    /* @__PURE__ */ a3(
      "input",
      {
        class: cx("sv-opt-add", error && "is-invalid"),
        type: "text",
        placeholder: "添加",
        "aria-label": "添加选项",
        value: text,
        onInput: (event) => {
          setText(event.currentTarget.value);
          setError(null);
        },
        onKeyDown: (event) => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          add(event.currentTarget.value);
        },
        onBlur: (event) => add(event.currentTarget.value)
      }
    )
  ] }) });
}
var CONSTRAINTS = { int: RangeField, num: RangeField, str: LimitField, "str[]": LimitField, enum: OptionsField };
function LeafEditor({ node, path: path2, place, fresh, ctx }) {
  const set = (next) => ctx.change(setNode(ctx.root, path2, next));
  const Constraint = CONSTRAINTS[node.type];
  A2(() => {
    if (fresh) ctx.setFresh(null);
  }, []);
  return /* @__PURE__ */ a3("div", { class: "sv-edit", children: [
    place && /* @__PURE__ */ a3(Field2, { label: "名称", children: /* @__PURE__ */ a3(
      NameField,
      {
        value: path2.at(-1),
        siblings: place.siblings,
        label: "名称",
        autoFocus: fresh,
        report: ctx.report,
        onCommit: (name) => {
          place.onRenamed(name);
          ctx.restructure(renameAt(ctx.root, path2, name), pointer([...path2.slice(0, -1), name]));
        }
      }
    ) }),
    /* @__PURE__ */ a3(Field2, { label: "类型", children: /* @__PURE__ */ a3(Dropdown, { label: "类型", options: LEAF_TYPES, value: node.type, onChange: (type) => set(changeLeafType(node, type)) }) }),
    Constraint && /* @__PURE__ */ a3(Constraint, { leaf: node, set, report: ctx.report }, node.type)
  ] });
}
function FieldMenu({ name, node, path: path2, place, onRename, ctx }) {
  const remove = async () => {
    const message = { title: `删除“${name}”？`, body: "其中的所有字段也会一起删除。", confirmLabel: "删除", danger: true };
    if (node.kind !== "leaf" && !await ctx.confirm(message)) return;
    ctx.restructure(removeAt(ctx.root, path2));
  };
  const convert = node.kind === "dynamic" ? { label: "改为普通枝", change: toBranch } : { label: "改为动态枝", change: toDynamic };
  const items = [
    ...onRename ? [{ label: "改名", icon: "edit", onSelect: onRename }] : [],
    ...place ? [
      { label: "上移", icon: "chevUp", disabled: !canMove(ctx.root, path2, -1), onSelect: () => ctx.change(moveAt(ctx.root, path2, -1)) },
      { label: "下移", icon: "chev", disabled: !canMove(ctx.root, path2, 1), onSelect: () => ctx.change(moveAt(ctx.root, path2, 1)) }
    ] : [],
    ...node.kind === "leaf" ? [] : [{ label: convert.label, icon: "layers", onSelect: () => ctx.restructure(convert.change(ctx.root, path2)) }],
    ...place ? [{ label: "删除", icon: "trash", danger: true, disabled: !canRemove(ctx.root, path2), onSelect: remove }] : []
  ];
  if (items.every((item) => item.disabled)) return null;
  return /* @__PURE__ */ a3(Menu, { label: `${name} 的操作`, title: name, items });
}
function LeafRow2({ name, node, path: path2, place, ctx }) {
  const key = pointer(path2);
  const open2 = ctx.open === key;
  return /* @__PURE__ */ a3("div", { class: cx("dv-row sv-leaf", open2 && "is-open"), children: [
    /* @__PURE__ */ a3("button", { type: "button", class: "sv-line", "aria-expanded": String(open2), onClick: () => ctx.setOpen(open2 ? null : key), children: [
      /* @__PURE__ */ a3("span", { class: "dv-key", children: name }),
      /* @__PURE__ */ a3("span", { class: "sv-summary", children: leafSummary(node) })
    ] }),
    place && /* @__PURE__ */ a3(FieldMenu, { name, node, path: path2, place, ctx }),
    open2 && /* @__PURE__ */ a3(LeafEditor, { node, path: path2, place, fresh: ctx.fresh === key, ctx })
  ] });
}
function Branch({ name, node, path: path2, place, ctx }) {
  const key = pointer(path2);
  const rename = place && (() => ctx.setRenaming(key));
  const title = ctx.renaming === key ? /* @__PURE__ */ a3(
    NameField,
    {
      value: name,
      siblings: place.siblings,
      label: `${name} 的新名称`,
      autoFocus: true,
      report: ctx.report,
      onCommit: (next) => {
        place.onRenamed(next);
        ctx.restructure(renameAt(ctx.root, path2, next));
      },
      onCancel: () => ctx.setRenaming(null)
    }
  ) : void 0;
  return /* @__PURE__ */ a3(
    Group2,
    {
      segments: path2,
      label: /* @__PURE__ */ a3($2, { children: [
        name,
        node.kind === "dynamic" && /* @__PURE__ */ a3("span", { class: "sv-dyn", children: "动态" })
      ] }),
      title,
      actions: /* @__PURE__ */ a3(FieldMenu, { name, node, path: path2, place, onRename: rename, ctx }),
      fold: ctx.fold,
      children: /* @__PURE__ */ a3(Body, { node, path: path2, ctx })
    }
  );
}
function AddMenu({ path: path2, ctx }) {
  const add = (kind) => {
    const added = addChild(ctx.root, path2, kind);
    const key = pointer(added.path);
    ctx.restructure(added.root, kind === "leaf" ? key : null);
    if (kind === "leaf") ctx.setFresh(key);
    else ctx.setRenaming(key);
  };
  const items = [
    { label: "叶", icon: "file", onSelect: () => add("leaf") },
    { label: "枝", icon: "box", onSelect: () => add("branch") },
    { label: "动态枝", icon: "layers", onSelect: () => add("dynamic") }
  ];
  return /* @__PURE__ */ a3("div", { class: cx("sv-add", path2.length === 0 && "is-root"), children: /* @__PURE__ */ a3(Menu, { label: "添加", text: "添加", icon: "plus", title: "添加", align: "left", items }) });
}
function Member({ node, path: path2, ctx }) {
  if (node.kind === "branch") return /* @__PURE__ */ a3(Body, { node, path: path2, ctx });
  if (node.kind === "leaf") return /* @__PURE__ */ a3(Runs, { items: [[true, /* @__PURE__ */ a3(LeafRow2, { name: MEMBER_NAME, node, path: path2, place: null, ctx }, MEMBER)]] });
  return /* @__PURE__ */ a3(Branch, { name: MEMBER_NAME, node, path: path2, place: null, ctx });
}
function Body({ node, path: path2, ctx }) {
  const rows = useRowKeys();
  if (node.kind === "dynamic") return /* @__PURE__ */ a3(Member, { node: node.item, path: [...path2, MEMBER], ctx });
  const names = Object.keys(node.children);
  const items = names.map((name) => {
    const child = node.children[name];
    const key = rows.keyOf(name);
    const props = { name, node: child, path: [...path2, name], place: { siblings: names.filter((other) => other !== name), onRenamed: (next) => rows.rename(name, next) }, ctx };
    return child.kind === "leaf" ? [true, /* @__PURE__ */ a3(LeafRow2, { ...props }, key)] : [false, /* @__PURE__ */ a3(Branch, { ...props }, key)];
  });
  return /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(Runs, { items }),
    /* @__PURE__ */ a3(AddMenu, { path: path2, ctx })
  ] });
}
function StructureEditor({ id, schema, onChange, onProblem, disabled }) {
  const { confirm } = usePanel();
  const problems = T2(/* @__PURE__ */ new Map());
  const fold = useCollapsed(`${id}
结构`);
  const [open2, setOpen] = d2(null);
  const [renaming, setRenaming] = d2(null);
  const [fresh, setFresh] = d2(null);
  const ctx = {
    root: schema,
    fold,
    open: open2,
    setOpen,
    renaming,
    setRenaming,
    fresh,
    setFresh,
    confirm,
    report: (token, error) => {
      if (error) problems.current.set(token, error);
      else problems.current.delete(token);
      onProblem([...problems.current.values()][0] ?? null);
    },
    // 只改了叶的内容或顺序：路径不变，展开和改名的状态保留
    change: onChange,
    // 路径变了（改名、增删、枝与动态枝互转）：展开的叶改为 openKey，改名的状态清掉
    restructure: (next, openKey = null) => {
      setRenaming(null);
      setOpen(openKey);
      onChange(next);
    }
  };
  return (
    // fieldset 的 disabled 会一并禁用里面的按钮和输入框，保存期间不再接受修改
    /* @__PURE__ */ a3("fieldset", { class: "dv sv", disabled, children: schema.kind === "dynamic" ? /* @__PURE__ */ a3(Branch, { name: id, node: schema, path: [], place: null, ctx }) : /* @__PURE__ */ a3(Body, { node: schema, path: [], ctx }) })
  );
}

// src/ui/pages/schema/transfer-menu.jsx
var option = (value) => ({ label: value, value });
function useChoices(read, key) {
  const [result, setResult] = d2(null);
  const request2 = w2(() => ({ read, key }), [read, key]);
  A2(() => {
    if (request2.key === null) return;
    let current2 = true;
    request2.read(request2.key).then(
      (values) => current2 && setResult({ request: request2, values }),
      (error) => {
        if (!current2) return;
        logWarn("读取结构页的世界书或 ID 列表失败", error);
        setResult({ request: request2, error: error.message });
      }
    );
    return () => {
      current2 = false;
    };
  }, [request2]);
  return result?.request === request2 ? result : null;
}
function TransferDialog({ title, acceptLabel, ready, onAccept, onClose, children }) {
  const { root, pushLayer } = usePanel();
  const form = T2(null);
  const submitting = T2(false);
  const [working, setWorking] = d2(false);
  const [error, setError] = d2(null);
  const cancel = () => {
    if (!submitting.current) onClose();
  };
  F2(() => {
    const opener = root.activeElement;
    const pop = pushLayer(cancel);
    (form.current.querySelector("textarea") ?? form.current).focus();
    return () => {
      pop();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (!ready || submitting.current) return;
    submitting.current = true;
    setWorking(true);
    setError(null);
    try {
      if (await onAccept()) {
        if (form.current) onClose();
        return;
      }
    } catch (failure) {
      logWarn(`${title}失败`, failure);
      setError(failure.message);
    } finally {
      submitting.current = false;
      setWorking(false);
    }
    hostWindow.requestAnimationFrame(() => form.current?.querySelector('button[type="submit"]')?.focus());
  };
  return X(
    /* @__PURE__ */ a3("div", { class: "dialog-bg sv-transfer-bg", onClick: (event) => event.target === event.currentTarget && cancel(), children: /* @__PURE__ */ a3("form", { ref: form, class: "dialog sv-transfer", role: "dialog", "aria-modal": "true", "aria-labelledby": "gvu-transfer-title", "aria-busy": working, tabIndex: -1, onSubmit: submit, children: [
      /* @__PURE__ */ a3("h2", { class: "dialog-title", id: "gvu-transfer-title", children: title }),
      /* @__PURE__ */ a3("fieldset", { class: "sv-transfer-fields", disabled: working, onInput: () => setError(null), onClick: () => setError(null), children: [
        children,
        error && /* @__PURE__ */ a3(Banner, { kind: "err", children: error })
      ] }),
      /* @__PURE__ */ a3("div", { class: "dialog-acts", children: [
        /* @__PURE__ */ a3(Button, { disabled: working, onClick: cancel, children: "取消" }),
        /* @__PURE__ */ a3(Button, { type: "submit", kind: "primary", disabled: !ready || working, children: [
          working && /* @__PURE__ */ a3(Spinner, {}),
          acceptLabel
        ] })
      ] })
    ] }) }),
    root.querySelector(".panel")
  );
}
function PasteDialog({ item, initTexts, onLoad, onClose }) {
  const [text, setText] = d2("");
  const parsed = w2(() => text.trim() ? parseSchemaPaste(text, item.id, initTexts, checkDeclaration) : null, [text, item.id, initTexts]);
  return /* @__PURE__ */ a3(TransferDialog, { title: "粘贴 JSON", acceptLabel: "读入", ready: parsed?.ok, onAccept: () => onLoad(parsed), onClose, children: [
    /* @__PURE__ */ a3("label", { class: "sv-transfer-field", children: [
      "JSON",
      /* @__PURE__ */ a3(
        "textarea",
        {
          class: "textarea",
          value: text,
          rows: 6,
          spellcheck: false,
          "aria-invalid": Boolean(parsed?.error),
          "aria-describedby": parsed?.error ? "gvu-paste-error" : void 0,
          onInput: (event) => setText(event.currentTarget.value)
        }
      )
    ] }),
    parsed?.error && /* @__PURE__ */ a3(Banner, { kind: "err", children: /* @__PURE__ */ a3("span", { id: "gvu-paste-error", children: parsed.error }) }),
    parsed?.sourceId && parsed.sourceId !== item.id && /* @__PURE__ */ a3("div", { class: "muted", role: "status", children: [
      "来源 ID 为 ",
      parsed.sourceId
    ] })
  ] });
}
function sourceProblem(entry, currentId) {
  if (!entry || entry.error) return entry?.error;
  const { id, structureText: structureText2, initTexts } = entry;
  return checkDeclaration(id, structureText2, initTexts).error ?? checkId(currentId);
}
function BookDialog({ saveAs, item, structureText: structureText2, initTexts, fieldProblem, onSaveAs, onLoad, onClose }) {
  const [worldbook, setWorldbook] = d2(saveAs ? item.worldbook : "");
  const [id, setId] = d2(saveAs ? item.id : "");
  const books = useChoices(serverWorldNames);
  const bookSelected = books?.values?.includes(worldbook);
  const entries2 = useChoices(readSchemaBook, !saveAs && bookSelected ? worldbook : null);
  const entry = entries2?.values?.find((candidate) => candidate.id === id);
  const idError = saveAs && checkId(id);
  const declarationError = w2(
    () => saveAs ? idError || fieldProblem || checkDeclaration(id, structureText2, initTexts).error : sourceProblem(entry, item.id),
    [saveAs, id, idError, fieldProblem, structureText2, initTexts, entry, item.id]
  );
  const error = books?.error ?? entries2?.error ?? declarationError;
  const chooseBook = (value) => {
    setWorldbook(value);
    if (!saveAs) setId("");
  };
  const accept = () => saveAs ? onSaveAs({ worldbook, id }) : onLoad({ ...entry, sourceId: entry.id });
  return /* @__PURE__ */ a3(
    TransferDialog,
    {
      title: saveAs ? "另存为" : "从其他世界书读入",
      acceptLabel: saveAs ? "保存" : "读入",
      ready: bookSelected && !error && (saveAs || entry),
      onAccept: accept,
      onClose,
      children: [
        /* @__PURE__ */ a3("div", { class: "sv-transfer-field", "aria-busy": !books, children: [
          /* @__PURE__ */ a3("span", { children: "世界书" }),
          /* @__PURE__ */ a3(
            Dropdown,
            {
              label: "世界书",
              placeholder: books ? "选择世界书" : "正在读取…",
              value: worldbook,
              options: (books?.values ?? []).map(option),
              disabled: !books?.values?.length,
              onChange: chooseBook
            }
          )
        ] }),
        saveAs ? /* @__PURE__ */ a3("label", { class: "sv-transfer-field", children: [
          "ID",
          /* @__PURE__ */ a3(
            "input",
            {
              class: "input",
              type: "text",
              value: id,
              spellcheck: false,
              autoCapitalize: "none",
              "aria-invalid": Boolean(idError),
              "aria-describedby": idError ? "gvu-book-error" : void 0,
              onInput: (event) => setId(event.currentTarget.value)
            }
          )
        ] }) : /* @__PURE__ */ a3("div", { class: "sv-transfer-field", "aria-busy": bookSelected && !entries2, children: [
          /* @__PURE__ */ a3("span", { children: "ID" }),
          /* @__PURE__ */ a3(
            Dropdown,
            {
              label: "ID",
              placeholder: bookSelected && !entries2 ? "正在读取…" : "选择 ID",
              value: id,
              options: (entries2?.values ?? []).map((candidate) => option(candidate.id)),
              disabled: !entries2?.values?.length,
              onChange: setId
            }
          )
        ] }),
        books?.values?.length === 0 && /* @__PURE__ */ a3("div", { class: "muted", role: "status", children: "暂无可选的世界书" }),
        entries2?.values?.length === 0 && /* @__PURE__ */ a3("div", { class: "muted", role: "status", children: "该世界书无结构或初始变量条目" }),
        error && /* @__PURE__ */ a3(Banner, { kind: "err", children: /* @__PURE__ */ a3("span", { id: "gvu-book-error", children: error }) })
      ]
    }
  );
}
function TransferMenu(props) {
  const { item, structureText: structureText2, initTexts, problem, busy } = props;
  const { root, layout } = usePanel();
  const [dialog, setDialog] = d2(null);
  const close = () => setDialog(null);
  const exportJson = async (copy) => {
    try {
      const result = problem ? { ok: false, error: problem } : makeSchemaExport(item.id, structureText2, initTexts, checkDeclaration);
      if (!result.ok) {
        notifier.error(result.error, "GVU");
        return;
      }
      if (copy) {
        await copyText(JSON.stringify(result.value, null, 2), root);
        notifier.success("已复制", "GVU");
      } else {
        downloadJson(packageFileName(item.id), result.value);
      }
    } catch (error) {
      const label = copy ? "复制失败" : "导出失败";
      logWarn(label, error);
      notifier.error(`${label}：${error.message}`, "GVU");
    }
  };
  const items = [
    { label: "另存为…", onSelect: () => setDialog("save") },
    { label: "从其他世界书读入", onSelect: () => setDialog("read") },
    { label: "粘贴 JSON 读入", onSelect: () => setDialog("paste") },
    { label: "复制 JSON", onSelect: () => exportJson(true) },
    { label: "导出 JSON", onSelect: () => exportJson(false) }
  ].map((action) => ({ ...action, disabled: busy }));
  return /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(Menu, { label: "更多", text: layout === "desk" ? "更多" : void 0, items }),
    dialog === "paste" && /* @__PURE__ */ a3(PasteDialog, { ...props, onClose: close }),
    (dialog === "save" || dialog === "read") && /* @__PURE__ */ a3(BookDialog, { ...props, saveAs: dialog === "save", onClose: close })
  ] });
}

// src/ui/pages/schema.jsx
var STRUCTURE_VIEW = "structure";
var initView = (index) => `init-${index}`;
var keyOf = (item) => `${item.worldbook}
${item.structure.uid}`;
var textIn = (drafts, entry) => drafts[entry.uid] ?? entry.content;
var initRow = (item, index) => item.inits[index] ?? { uid: `draft-init-${index}`, content: "" };
var readablePath = (path2) => path2 === "/" ? "根" : path2.slice(1).split("/").map((key) => key === "*" ? MEMBER_NAME : key.replace(/~1/g, "/").replace(/~0/g, "~")).join(" › ");
var hintOf = (item) => item.shadowedBy ? `${item.worldbook}（未加载）` : item.error ? `${item.worldbook}（有误）` : item.worldbook;
function viewOptions(inits) {
  const names = inits.length <= 1 ? ["初始变量"] : inits.map((_3, index) => `初始变量 ${index + 1}`);
  return [{ value: STRUCTURE_VIEW, label: "结构" }, ...names.map((label, index) => ({ value: initView(index), label }))];
}
function SchemaPage() {
  const { layout, confirm, setLeaveGuard } = usePanel();
  const [load, setLoad] = d2({ status: "loading" });
  const [selected, setSelected] = d2(null);
  const [view, setView] = d2(STRUCTURE_VIEW);
  const [mode, setMode] = d2("visual");
  const [drafts, setDrafts] = d2({});
  const [imported, setImported] = d2(null);
  const [epoch, setEpoch] = d2(0);
  const [busy, setBusy] = d2(false);
  const [saveError, setSaveError] = d2(null);
  const [stale, setStale] = d2(null);
  const [fieldProblem, setFieldProblem] = d2(null);
  const page = load.status === "ready" ? load.page : null;
  const items = page?.items ?? [];
  const item = items.find((entry2) => keyOf(entry2) === selected) ?? items[0] ?? null;
  const inits = w2(() => {
    if (!imported || !item) return item?.inits ?? [];
    return Array.from({ length: imported.count }, (_3, index) => initRow(item, index));
  }, [item, imported]);
  const options = viewOptions(inits);
  const currentView = options.some((option2) => option2.value === view) ? view : STRUCTURE_VIEW;
  const initIndex = currentView === STRUCTURE_VIEW ? -1 : Number(currentView.slice(initView("").length));
  const entry = item && (initIndex < 0 ? item.structure : inits[initIndex]);
  const edits = w2(() => {
    if (!item) return [];
    const all = [{ kind: "structure", entry: item.structure }, ...item.inits.map((init) => ({ kind: "init", entry: init }))];
    return all.filter(({ entry: { uid, content } }) => drafts[uid] !== void 0 && drafts[uid] !== content).map(({ kind, entry: { uid, content } }) => ({ uid, kind, baseline: content, content: drafts[uid] }));
  }, [item, drafts]);
  const schemaText = item ? textIn(drafts, item.structure) : "";
  const initTexts = w2(() => inits.map((init) => textIn(drafts, init)), [inits, drafts]);
  const check = w2(() => item && checkDeclaration(item.id, schemaText, initTexts), [item, schemaText, initTexts]);
  const structure = w2(() => parseStructureText(schemaText), [schemaText]);
  const dirty = edits.length > 0 || Boolean(imported || fieldProblem);
  const blockedSave = check && !check.ok ? check.error : fieldProblem;
  const dirtyRef = T2(dirty);
  dirtyRef.current = dirty;
  const reload = async (keepItem) => {
    try {
      const page2 = await readSchemaPage();
      if (keepItem) {
        const key = keyOf(keepItem);
        const index = page2.items.findIndex((entry2) => keyOf(entry2) === key);
        if (index < 0) page2.items.push(keepItem);
        else page2.items[index] = keepItem;
        setSelected(key);
      }
      setLoad({ status: "ready", page: page2 });
    } catch (error) {
      logWarn("读取结构条目失败", error);
      if (keepItem) notifier.warning(`结构列表刷新失败：${error.message}`, "GVU");
      else setLoad({ status: "error", message: error.message });
    }
  };
  const resetDrafts = () => {
    setDrafts({});
    setImported(null);
    setFieldProblem(null);
    setEpoch((count) => count + 1);
    setSaveError(null);
    setStale(null);
  };
  const setDraft = (uid, text) => setDrafts((current2) => ({ ...current2, [uid]: text }));
  const refresh = async () => {
    await reload();
    resetDrafts();
  };
  A2(() => {
    reload();
  }, []);
  const askDiscard = () => confirm({ title: "放弃未保存的修改？", confirmLabel: "放弃", cancelLabel: "继续编辑", danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  A2(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);
  const select = async (key) => {
    if (key === keyOf(item) || !await mayDiscard()) return;
    setSelected(key);
    setView(STRUCTURE_VIEW);
    resetDrafts();
  };
  const loadDraft = async ({ structureText: structureText2, initTexts: initTexts2, sourceId }) => {
    if (dirtyRef.current && !await confirm({ title: "替换未保存的草稿？", confirmLabel: "替换", cancelLabel: "继续编辑", danger: true })) return false;
    resetDrafts();
    setImported({ count: initTexts2.length, replaceInits: Boolean(sourceId || imported?.replaceInits) });
    setDrafts({
      [item.structure.uid]: structureText2,
      ...Object.fromEntries(initTexts2.map((text, index) => [initRow(item, index).uid, text]))
    });
    setView(STRUCTURE_VIEW);
    return true;
  };
  const fail2 = (error, label, record2) => {
    if (error.stale) {
      notifier.warning(error.message, "GVU");
      setStale(error.message);
      return;
    }
    logWarn(label, error);
    record2?.(error.message);
    notifier.error(error.message, "GVU");
  };
  const target2 = () => ({ worldbook: item.worldbook, id: item.id, structureUid: item.structure.uid });
  const confirmStructureChange = async () => {
    if (!edits.some((edit) => edit.kind === "structure")) return true;
    const saved = parseStructureText(item.structure.content);
    if (!saved.ok || !structure.ok) return true;
    const paths = structureChanges(saved.schema, structure.schema);
    if (paths.length === 0) return true;
    return confirm({
      title: "部分字段的已有数据会受影响",
      body: `${paths.map(readablePath).join("、")}。已有聊天在下次结算时，这些字段的旧值可能被丢弃或调整。`,
      confirmLabel: "保存"
    });
  };
  const save = async (destination, fromDialog = false) => {
    const current2 = target2();
    const same = saveAsAction(current2, destination, false) === "save";
    if (fromDialog && same && stale) throw new Error(stale);
    if (busy || fieldProblem || same && (blockedSave || stale || !await confirmStructureChange())) return false;
    setBusy(true);
    setSaveError(null);
    try {
      const initialGroup = imported?.replaceInits ? { baselineStructure: item.structure.content, baselineInits: item.inits, initTexts } : void 0;
      const result = await saveEntriesAs(
        current2,
        destination,
        { structureText: schemaText, initTexts, edits, imported: initialGroup },
        (text, initial) => checkDeclaration(destination.id, text, initial),
        ({ duplicateStructures }) => confirm({
          title: `覆盖“${destination.worldbook}”中的 ${destination.id}？`,
          body: duplicateStructures ? `将替换结构和初始变量，并移除 ${duplicateStructures} 条重复结构。` : "将替换此 ID 的结构和初始变量。",
          confirmLabel: "覆盖",
          danger: true
        })
      );
      if (!result) return false;
      notifier.success(`已保存到世界书“${destination.worldbook}”`, "GVU");
      if (result.notice) notifier.warning(result.notice, "GVU");
      if (same) await refresh();
      else await reload(dirty ? item : null);
      return true;
    } catch (error) {
      if (same) fail2(error, "保存结构页的条目失败", setSaveError);
      else logWarn("另存结构页的条目失败", error);
      if (fromDialog) throw error;
      return false;
    } finally {
      setBusy(false);
    }
  };
  const createInit = async () => {
    if (busy) return;
    if (imported) {
      setDraft(initRow(item, 0).uid, check.ok ? JSON.stringify(check.decl.defaultData, null, 2) : "{}");
      setImported({ count: 1, replaceInits: true });
      return;
    }
    if (!await mayDiscard()) return;
    const saved = checkDeclaration(item.id, item.structure.content, []);
    setBusy(true);
    try {
      const { notice: notice2 } = await createInitEntry(
        { ...target2(), baselineStructure: item.structure.content },
        saved.ok ? JSON.stringify(saved.decl.defaultData, null, 2) : "{}"
      );
      notifier.success(`已保存到世界书“${item.worldbook}”`, "GVU");
      if (notice2) notifier.warning(notice2, "GVU");
      await refresh();
      setView(initView(0));
    } catch (error) {
      fail2(error, "新建初始变量条目失败");
    } finally {
      setBusy(false);
    }
  };
  if (load.status === "loading") {
    return /* @__PURE__ */ a3(Page, { crumb: ["结构"], children: /* @__PURE__ */ a3(Skeleton, { rows: 6 }) });
  }
  if (load.status === "error") {
    return /* @__PURE__ */ a3(Page, { crumb: ["结构"], children: /* @__PURE__ */ a3(Empty, { icon: "warn", title: load.message, children: /* @__PURE__ */ a3(Button, { onClick: () => reload(), children: "重试" }) }) });
  }
  const failedBanner = page.failed.length > 0 && /* @__PURE__ */ a3(Banner, { kind: "warn", children: [
    "未能读取世界书：",
    page.failed.join("、")
  ] });
  if (!item) {
    return /* @__PURE__ */ a3(Page, { crumb: ["结构"], children: [
      failedBanner,
      /* @__PURE__ */ a3(Empty, { icon: "braces", title: "挂载的世界书中没有结构条目" })
    ] });
  }
  const notice = stale ?? saveError ?? blockedSave;
  const footer = (dirty || saveError || stale) && /* @__PURE__ */ a3("div", { class: "data-pending", children: [
    /* @__PURE__ */ a3("div", { class: "data-pending-row", children: [
      layout === "desk" && /* @__PURE__ */ a3("span", { class: cx("foot-info", notice && "is-err"), role: "status", title: notice ?? void 0, children: notice ?? "未保存的修改" }),
      stale ? /* @__PURE__ */ a3(Button, { kind: "ghost", disabled: busy, onClick: async () => await mayDiscard() && refresh(), children: "重新读取" }) : /* @__PURE__ */ a3(Button, { kind: "ghost", disabled: busy, onClick: resetDrafts, children: "放弃" })
    ] }),
    layout === "phone" && notice && /* @__PURE__ */ a3("div", { class: "field-error", role: "alert", children: notice })
  ] });
  const picker = /* @__PURE__ */ a3(
    Dropdown,
    {
      class: "data-id",
      label: "ID",
      align: layout === "desk" ? "right" : void 0,
      value: keyOf(item),
      disabled: busy,
      options: items.map((candidate) => ({ value: keyOf(candidate), label: candidate.id, hint: hintOf(candidate) })),
      onChange: select
    }
  );
  const viewSwitch = /* @__PURE__ */ a3(Segmented, { size: layout === "desk" ? "sm" : "", class: "data-modes schema-modes", label: "视图", options, value: currentView, onChange: setView });
  const book = /* @__PURE__ */ a3("span", { class: "schema-book", title: item.worldbook, children: /* @__PURE__ */ a3(Badge, { children: item.worldbook }) });
  const sourceMode = mode === "source";
  const sourceSwitch = /* @__PURE__ */ a3(IconButton, { icon: "braces", label: "源码", class: "sv-mode", "aria-pressed": String(sourceMode), onClick: () => setMode(sourceMode ? "visual" : "source") });
  const showSource = () => setMode("source");
  const visual = !entry ? null : !structure.ok ? /* @__PURE__ */ a3(Unavailable, { reason: "结构有误，无法可视编辑", onSource: showSource }) : initIndex < 0 ? /* @__PURE__ */ a3(
    StructureEditor,
    {
      id: item.id,
      schema: structure.schema,
      onChange: (next) => setDraft(entry.uid, structureText(next)),
      onProblem: setFieldProblem,
      disabled: busy
    },
    `${entry.uid}:${epoch}`
  ) : inits.length > 1 ? /* @__PURE__ */ a3(Unavailable, { reason: "有多条初始变量，无法可视编辑", onSource: showSource }) : /* @__PURE__ */ a3(
    InitEditor,
    {
      id: item.id,
      schema: structure.schema,
      text: textIn(drafts, entry),
      savedText: entry.content,
      onInput: (text) => setDraft(entry.uid, text),
      onProblem: setFieldProblem,
      onSource: showSource,
      disabled: busy
    },
    `${entry.uid}:${epoch}`
  );
  return /* @__PURE__ */ a3(
    Page,
    {
      crumb: ["结构"],
      lead: layout === "phone" && picker,
      badge: layout === "desk" && book,
      actions: /* @__PURE__ */ a3($2, { children: [
        layout === "desk" && picker,
        viewSwitch,
        sourceSwitch,
        /* @__PURE__ */ a3(Button, { kind: "primary", disabled: busy || Boolean(blockedSave) || Boolean(stale) || !dirty, onClick: () => save(target2()), children: [
          busy && /* @__PURE__ */ a3(Spinner, { label: "正在保存" }),
          "保存"
        ] }),
        /* @__PURE__ */ a3(
          TransferMenu,
          {
            item,
            structureText: schemaText,
            initTexts,
            problem: blockedSave,
            fieldProblem,
            busy,
            onLoad: loadDraft,
            onSaveAs: (destination) => save(destination, true)
          },
          keyOf(item)
        )
      ] }),
      footer,
      children: [
        failedBanner,
        item.shadowedBy && /* @__PURE__ */ a3(Banner, { kind: "info", children: [
          "与世界书“",
          item.shadowedBy,
          "”中的同名 ID 重复，此条未加载"
        ] }),
        entry && !sourceMode && !check.ok && /* @__PURE__ */ a3(Banner, { kind: "err", children: check.error }),
        /* @__PURE__ */ a3("div", { class: "data-content", children: [
          entry && sourceMode && /* @__PURE__ */ a3(
            SourceEditor,
            {
              label: initIndex < 0 ? "结构源码" : "初始变量源码",
              text: textIn(drafts, entry),
              onInput: (text) => setDraft(entry.uid, text),
              error: check.ok ? null : check.error,
              disabled: busy
            },
            entry.uid
          ),
          !sourceMode && visual,
          !entry && /* @__PURE__ */ a3(Empty, { title: "没有初始变量条目", children: /* @__PURE__ */ a3(Button, { disabled: busy, onClick: createInit, children: "新建" }) })
        ] })
      ]
    }
  );
}

// src/ui/pages/settings.jsx
function Swatch({ theme }) {
  return /* @__PURE__ */ a3("span", { class: "theme-swatch", style: { background: theme.bg }, "aria-hidden": "true", children: [
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "12px", width: "46%", background: theme.fg } }),
    /* @__PURE__ */ a3("span", { class: "line", style: { top: "24px", width: "30%", background: theme.muted } }),
    /* @__PURE__ */ a3("span", { class: "dot", style: { background: theme.accent } })
  ] });
}
function ThemePicker() {
  const { themePref, setThemePref } = usePanel();
  const options = [{ id: "auto", name: "跟随酒馆", theme: hostTheme() }, ...Object.entries(THEMES).map(([id, theme]) => ({ id, name: theme.name, theme }))];
  return /* @__PURE__ */ a3("div", { class: "theme-grid", role: "radiogroup", "aria-label": "主题", children: options.map((option2) => /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      class: "theme-card",
      role: "radio",
      "aria-checked": String(themePref === option2.id),
      onClick: (event) => setThemePref(option2.id, event.currentTarget),
      children: [
        /* @__PURE__ */ a3(Swatch, { theme: option2.theme }),
        /* @__PURE__ */ a3("span", { class: "theme-name", children: option2.name })
      ]
    },
    option2.id
  )) });
}
function ScriptButtons() {
  const [buttons, setButtons] = d2(() => getScriptButtons());
  const visible = (name) => buttons.find((entry) => entry.name === name)?.visible ?? false;
  const toggle = (name, on) => {
    const next = getScriptButtons().map((entry) => entry.name === name ? { ...entry, visible: on } : entry);
    replaceScriptButtons(next);
    setButtons(next);
  };
  return /* @__PURE__ */ a3(Group, { children: [BUTTON_NAME, ...MAINTENANCE_NAMES].map((name) => /* @__PURE__ */ a3(Row, { label: name, children: /* @__PURE__ */ a3(Switch, { label: name, checked: visible(name), onChange: (on) => toggle(name, on) }) }, name)) });
}
function TidyRules() {
  const [enabled, setEnabled] = d2(() => Object.fromEntries(TIDY_RULES.map(({ key }) => [key, isTidyOn(key)])));
  return /* @__PURE__ */ a3(Group, { children: TIDY_RULES.map(({ key, label }) => /* @__PURE__ */ a3(Row, { label, children: /* @__PURE__ */ a3(
    Switch,
    {
      label,
      checked: enabled[key],
      onChange: (on) => {
        setTidy(key, on);
        setEnabled((current2) => ({ ...current2, [key]: on }));
      }
    }
  ) }, key)) });
}
function AuthorTools() {
  const { schema, setSchema, debug, setDebug } = usePanel();
  return /* @__PURE__ */ a3(Group, { children: [
    /* @__PURE__ */ a3(Row, { label: "显示结构页", hint: "供世界书作者编辑结构和初始变量，玩家无须打开", children: /* @__PURE__ */ a3(Switch, { label: "显示结构页", checked: schema, onChange: setSchema }) }),
    /* @__PURE__ */ a3(Row, { label: "显示调试页", children: /* @__PURE__ */ a3(Switch, { label: "显示调试页", checked: debug, onChange: setDebug }) })
  ] });
}
function VersionRow() {
  const [state2, setState] = d2({ phase: "idle" });
  const check = async () => {
    setState({ phase: "checking" });
    try {
      const { latest, newer } = await checkForUpdate("0.8.4");
      setState({ phase: newer ? "newer" : "latest", latest, installable: newer && canUpdate(latest) });
    } catch (error) {
      logWarn("检查更新失败", error);
      setState({ phase: "error" });
    }
  };
  const update = async () => {
    if (isGenerating()) {
      setState({ ...state2, phase: "busy" });
      return;
    }
    setState({ ...state2, phase: "updating" });
    try {
      if (!await installUpdate(state2.latest)) setState({ ...state2, phase: "unsynced" });
    } catch (error) {
      logWarn("更新失败", error);
      setState({ ...state2, phase: "failed" });
    }
  };
  const found = /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3("span", { class: "update-new", children: [
      "新版本 ",
      state2.latest
    ] }),
    !state2.installable && /* @__PURE__ */ a3("span", { children: "，请手动更新脚本" }),
    /* @__PURE__ */ a3("a", { class: "update-link", href: NOTICE_URL, target: "_blank", rel: "noopener noreferrer", children: "查看说明" })
  ] });
  const hint = {
    latest: "已是最新版本",
    newer: found,
    updating: found,
    busy: "正在生成回复，请稍后再更新",
    unsynced: "新版本尚未同步，请稍后再试",
    failed: "更新失败，请稍后再试",
    error: "检查失败，请稍后再试"
  }[state2.phase];
  return /* @__PURE__ */ a3(Row, { label: "版本", hint, children: [
    /* @__PURE__ */ a3("span", { class: "muted num", children: "0.8.4" }),
    state2.installable ? /* @__PURE__ */ a3(Button, { kind: "primary", size: "sm", disabled: state2.phase === "updating", onClick: update, children: state2.phase === "updating" ? "更新中" : "更新" }) : /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", disabled: state2.phase === "checking", onClick: check, children: state2.phase === "checking" ? "检查中" : "检查更新" })
  ] });
}
function SettingsPage() {
  const [display, setDisplay] = d2(isDataDisplayOn);
  const { still, setStill } = usePanel();
  return /* @__PURE__ */ a3(Page, { crumb: ["设置"], children: [
    /* @__PURE__ */ a3(Section, { title: "外观", children: [
      /* @__PURE__ */ a3(ThemePicker, {}),
      /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(Row, { label: "减弱动态效果", children: /* @__PURE__ */ a3(Switch, { label: "减弱动态效果", checked: still, onChange: setStill }) }) })
    ] }),
    /* @__PURE__ */ a3(Section, { title: "回复下方", children: /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(Row, { label: "显示 GVU 数据", children: /* @__PURE__ */ a3(
      Switch,
      {
        label: "在回复下方显示 GVU 数据",
        checked: display,
        onChange: (on) => {
          setDataDisplay(on);
          setDisplay(on);
        }
      }
    ) }) }) }),
    /* @__PURE__ */ a3(Section, { title: "整理回复排版", children: /* @__PURE__ */ a3(TidyRules, {}) }),
    /* @__PURE__ */ a3(Section, { title: "输入框上方的按钮", children: /* @__PURE__ */ a3(ScriptButtons, {}) }),
    /* @__PURE__ */ a3(Section, { title: "作者工具", children: /* @__PURE__ */ a3(AuthorTools, {}) }),
    /* @__PURE__ */ a3(Section, { title: "关于", children: /* @__PURE__ */ a3(Group, { children: /* @__PURE__ */ a3(VersionRow, {}) }) })
  ] });
}

// src/categories.js
var CATEGORY_FORMAT = 1;
var CATEGORY_COMMENT = "[GVU分类] 条目分类";
var CATEGORY_TAG = /\[GVU分类\]/i;
var NAME_MAX = 40;
var isCategoryComment = (comment) => CATEGORY_TAG.test(String(comment ?? ""));
var isMetaEntry = (entry) => isCategoryComment(entry?.comment) || matchEntryComment(entry?.comment) !== null;
var sameUid = (a4, b) => String(a4) === String(b);
function orderedEntries(book) {
  const order = (entry) => entry.displayIndex ?? Infinity;
  return Object.values(book?.entries ?? {}).sort((a4, b) => order(a4) - order(b) || Number(a4.uid) - Number(b.uid));
}
var contentEntries = (book) => orderedEntries(book).filter((entry) => !isMetaEntry(entry));
function checkCategoryName(name, draft, exceptIndex = -1) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return "分类名称不能为空";
  if (trimmed.length > NAME_MAX) return `分类名称不能超过 ${NAME_MAX} 个字`;
  if (trimmed === "未分类") return "“未分类”是保留名，请换一个名称";
  if (draft.some((category, index) => index !== exceptIndex && category.名称 === trimmed)) return `已有名为“${trimmed}”的分类`;
  return null;
}
function parseCategoryText(text) {
  if (String(text ?? "").trim() === "") return { ok: true, categories: [] };
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `不是有效的 JSON：${error.message}` };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "正文须为 JSON 对象" };
  if (value.gvu分类 !== CATEGORY_FORMAT) return { ok: false, error: `缺少 "gvu分类": ${CATEGORY_FORMAT}，或版本不受支持` };
  const list = value.分类 ?? [];
  if (!Array.isArray(list)) return { ok: false, error: "“分类”须为数组" };
  const categories = [];
  for (const [index, category] of list.entries()) {
    if (!category || typeof category !== "object" || Array.isArray(category)) return { ok: false, error: `第 ${index + 1} 个分类须为对象` };
    const name = typeof category.名称 === "string" ? category.名称.trim() : "";
    const problem = checkCategoryName(name, categories);
    if (problem) return { ok: false, error: `第 ${index + 1} 个分类：${problem}` };
    const refs = category.条目 ?? [];
    if (!Array.isArray(refs)) return { ok: false, error: `分类“${name}”的“条目”须为数组` };
    const items = [];
    for (const ref of refs) {
      const uid = typeof ref?.uid === "string" && /^\d+$/.test(ref.uid) ? Number(ref.uid) : ref?.uid;
      const title = typeof ref?.标题 === "string" ? ref.标题 : "";
      if (!Number.isInteger(uid) && title === "") return { ok: false, error: `分类“${name}”中有条目既没有 uid 也没有标题` };
      items.push({ uid: Number.isInteger(uid) ? uid : null, 标题: title });
    }
    categories.push({ 名称: name, 条目: items });
  }
  return { ok: true, categories };
}
function readCategories(book) {
  const [entry = null, ...rest] = orderedEntries(book).filter((item) => isCategoryComment(item.comment));
  const parsed = entry ? parseCategoryText(entry.content) : { ok: true, categories: [] };
  return { entry, duplicates: rest.length, categories: parsed.ok ? parsed.categories : [], error: parsed.ok ? null : parsed.error };
}
function resolveCategories(entries2, categories) {
  const claimed = /* @__PURE__ */ new Set();
  const groups = categories.map((category) => ({ 名称: category.名称, items: category.条目.map((ref) => ({ ref, entry: null })) }));
  const uidMatches = (entry, ref) => ref.uid !== null && sameUid(entry.uid, ref.uid);
  const titleMatches = (entry, ref) => ref.标题 !== "" && entry.comment === ref.标题;
  for (const matches of [(entry, ref) => uidMatches(entry, ref) && titleMatches(entry, ref), titleMatches, uidMatches]) {
    for (const item of groups.flatMap((group) => group.items)) {
      if (item.entry) continue;
      const entry = entries2.find((candidate) => !claimed.has(candidate) && matches(candidate, item.ref));
      if (!entry) continue;
      item.entry = entry;
      claimed.add(entry);
    }
  }
  return { groups, uncategorized: entries2.filter((entry) => !claimed.has(entry)) };
}
function categoryText(entries2, categories) {
  const { groups } = resolveCategories(entries2, categories);
  const value = {
    gvu分类: CATEGORY_FORMAT,
    分类: groups.map((group) => ({
      名称: group.名称,
      条目: group.items.map(({ ref, entry }) => entry ? { uid: entry.uid, 标题: entry.comment ?? "" } : { ...ref.uid === null ? {} : { uid: ref.uid }, 标题: ref.标题 })
    }))
  };
  return JSON.stringify(value, null, 2);
}
function groupState(entries2) {
  const enabled = entries2.filter((entry) => !entry.disable).length;
  return { enabled, total: entries2.length, on: entries2.length > 0 && enabled === entries2.length };
}
function addCategory(draft, name) {
  return [...draft, { 名称: String(name).trim(), 条目: [] }];
}
function renameCategory(draft, index, name) {
  return draft.map((category, i3) => i3 === index ? { ...category, 名称: String(name).trim() } : category);
}
function removeCategory(draft, index) {
  return draft.filter((_3, i3) => i3 !== index);
}
function moveEntry(draft, entries2, entry, target2) {
  const { groups } = resolveCategories(entries2, draft);
  const next = groups.map((group) => ({ 名称: group.名称, 条目: group.items.filter((item) => item.entry !== entry).map((item) => item.ref) }));
  if (target2 !== null) next[target2].条目.push({ uid: entry.uid, 标题: entry.comment ?? "" });
  return next;
}
function removeRef(draft, index, ref) {
  return draft.map((category, i3) => i3 === index ? { ...category, 条目: category.条目.filter((item) => item !== ref) } : category);
}
var sameCategories = (a4, b) => JSON.stringify(a4) === JSON.stringify(b);

// src/worldbook-io.js
var staleError3 = (message) => Object.assign(new Error(message), { stale: true });
var sameUid2 = (a4, b) => String(a4) === String(b);
var entriesByUid = (book) => new Map(Object.values(book.entries).map((entry) => [String(entry.uid), entry]));
async function write(name, prepared, isSaved) {
  let saved = null;
  const readBack = async (worldbook) => saved = await fetchBook(worldbook);
  const { notice } = await writeAndConfirm(name, prepared, isSaved, { readBack, waitPendingSave: prepared.unsettled });
  return { book: saved, notice };
}
function readWorldbook(name) {
  return queueBookOperation(name, async () => {
    await flushWorldbook(name);
    return fetchBook(name);
  });
}
async function fetchBook(name) {
  const book = await readBook(name);
  if (!book || typeof book.entries !== "object" || book.entries === null) throw new Error(`读取世界书“${name}”失败`);
  return book;
}
function setEntriesEnabled(name, targets, enabled) {
  return queueBookOperation(name, async () => {
    const prepared = await readForEdit(name, fetchBook);
    const { book } = prepared;
    const entries2 = entriesByUid(book);
    const matches = (entry, target2) => entry && (entry.comment ?? "") === (target2.comment ?? "");
    let changed = false;
    for (const target2 of targets) {
      const entry = entries2.get(String(target2.uid));
      if (!matches(entry, target2)) throw staleError3("条目已在别处删除或改了标题，请重新读取");
      if (Boolean(entry.disable) === enabled) {
        entry.disable = !enabled;
        changed = true;
      }
    }
    if (!changed) return { book, notice: null };
    return write(name, prepared, (saved) => {
      const written = entriesByUid(saved);
      return targets.every((target2) => {
        const entry = written.get(String(target2.uid));
        return matches(entry, target2) && Boolean(entry.disable) === !enabled;
      });
    });
  });
}
function appendCategoryEntry(book, template, content) {
  let nextUid = 0;
  let nextIndex = 0;
  for (const [key, entry2] of Object.entries(book.entries)) {
    const uid = Math.max(Number(key) || 0, Number(entry2.uid) || 0);
    nextUid = Math.max(nextUid, uid + 1);
    nextIndex = Math.max(nextIndex, Number(entry2.displayIndex ?? uid) + 1);
  }
  const entry = {
    ...structuredClone(template),
    uid: nextUid,
    displayIndex: nextIndex,
    comment: CATEGORY_COMMENT,
    content,
    disable: true,
    constant: false,
    key: [],
    keysecondary: []
  };
  book.entries[entry.uid] = entry;
  return entry;
}
function saveCategoryEntry(name, baseline, text) {
  return queueBookOperation(name, () => writeCategoryEntry(name, baseline, text));
}
async function writeCategoryEntry(name, baseline, text) {
  const prepared = await readForEdit(name, fetchBook);
  const { book } = prepared;
  const { entry: current2 } = readCategories(book);
  let target2 = current2;
  if (!baseline) {
    if (current2) throw staleError3("分类已在别处新建，请重新读取");
    const template = Object.values(book.entries)[0];
    if (!template) throw staleError3(`世界书“${name}”中已没有条目，请重新读取`);
    target2 = appendCategoryEntry(book, template, text);
  } else {
    if (!current2 || !sameUid2(current2.uid, baseline.uid) || (current2.content ?? "") !== baseline.content) throw staleError3("分类已在别处修改，请重新读取");
    current2.content = text;
    current2.disable = true;
  }
  const uid = target2.uid;
  return write(name, prepared, (saved) => {
    const written = readCategories(saved).entry;
    return Boolean(written) && sameUid2(written.uid, uid) && written.content === text && written.disable === true;
  });
}

// src/ui/pages/worldbook.jsx
var UNCATEGORIZED = "未分类";
var NOTE = "开关直接改动世界书本身，使用这本书的所有聊天都会生效。";
var titleOf = (entry) => entry.comment?.trim() ? entry.comment : `未命名条目 #${entry.uid}`;
var keysOf = (entry) => Array.isArray(entry.key) ? entry.key.filter(Boolean).join("、") : "";
var target = (entry) => ({ uid: entry.uid, comment: entry.comment ?? "" });
var withDisable = (book, disableByUid) => ({
  ...book,
  entries: Object.fromEntries(
    Object.entries(book.entries).map(([key, entry]) => {
      const uid = String(entry.uid);
      return [key, disableByUid.has(uid) ? { ...entry, disable: disableByUid.get(uid) } : entry];
    })
  )
});
function listBooks() {
  try {
    return { list: mountedWorldbooks(), error: null };
  } catch (error) {
    logWarn("读取开启的全局世界书失败", error);
    return { list: [], error: error.message };
  }
}
function baseOf(book) {
  const read = readCategories(book);
  return { ...read, entry: read.entry && { uid: read.entry.uid, content: read.entry.content ?? "" } };
}
function WorldbookPage() {
  const { layout, confirm, ask, setLeaveGuard } = usePanel();
  const [books, setBooks] = d2(listBooks);
  const [selected, setSelected] = d2(books.list[0]?.name ?? null);
  const [load, setLoad] = d2({ status: "loading" });
  const [base, setBase] = d2(null);
  const [draft, setDraft] = d2(null);
  const [collapsed, setCollapsed] = d2(() => /* @__PURE__ */ new Set());
  const [busy, setBusy] = d2(false);
  const pendingWrites = T2(0);
  const [stale, setStale] = d2(null);
  const [saveError, setSaveError] = d2(null);
  const book = load.book ?? null;
  const loading = load.status === "loading";
  const slow = useDelayed(loading);
  const entries2 = w2(() => book ? contentEntries(book) : [], [book]);
  const categories = draft ?? base?.categories ?? [];
  const { groups, uncategorized } = w2(() => resolveCategories(entries2, categories), [entries2, categories]);
  const dirty = Boolean(draft && base && !sameCategories(draft, base.categories));
  const dirtyRef = T2(dirty);
  dirtyRef.current = dirty;
  const readSeq = T2(0);
  const read = async (name) => {
    if (!name) return;
    const seq = ++readSeq.current;
    setLoad((current2) => ({ status: "loading", book: current2.book }));
    try {
      const loaded = await readWorldbook(name);
      if (seq !== readSeq.current) return;
      setLoad({ status: "ready", book: loaded });
      setBase(baseOf(loaded));
      setDraft(null);
      setStale(null);
      setSaveError(null);
    } catch (error) {
      if (seq !== readSeq.current) return;
      logWarn("读取世界书失败", error);
      setLoad({ status: "error", message: error.message });
    }
  };
  A2(() => {
    read(selected);
  }, [selected]);
  const askDiscard = () => confirm({ title: "放弃未保存的分类修改？", confirmLabel: "放弃", cancelLabel: "继续编辑", danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  A2(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);
  const select = async (name) => {
    if (name === selected || !await mayDiscard()) return;
    setDraft(null);
    setSelected(name);
  };
  const refresh = async () => {
    if (!await mayDiscard()) return;
    const next = listBooks();
    setBooks(next);
    const keep = next.list.some((item) => item.name === selected) ? selected : next.list[0]?.name ?? null;
    setDraft(null);
    if (keep === selected) await read(selected);
    else setSelected(keep);
  };
  const fail2 = (error, label, record2) => {
    if (error.stale) {
      notifier.warning(error.message, "GVU");
      setStale(error.message);
      return;
    }
    logWarn(label, error);
    record2?.(error.message);
    notifier.error(error.message, "GVU");
  };
  const showDisable = (disableByUid) => setLoad((current2) => current2.status === "ready" ? { ...current2, book: withDisable(current2.book, disableByUid) } : current2);
  const toggle = async (list, enabled) => {
    if (busy || list.length === 0) return;
    const name = selected;
    const seq = readSeq.current;
    const targets = list.map(target);
    const before = new Map(list.map((entry) => [String(entry.uid), Boolean(entry.disable)]));
    showDisable(new Map(targets.map((item) => [String(item.uid), !enabled])));
    pendingWrites.current += 1;
    const shown = () => seq === readSeq.current;
    try {
      const result = await setEntriesEnabled(name, targets, enabled);
      if (pendingWrites.current === 1 && shown()) setLoad({ status: "ready", book: result.book });
      if (result.notice) notifier.warning(result.notice, "GVU");
    } catch (error) {
      if (shown()) {
        showDisable(before);
        fail2(error, "开关世界书条目失败");
      } else notifier.error(`世界书“${name}”开关失败：${error.message}`, "GVU");
    } finally {
      pendingWrites.current -= 1;
    }
  };
  const edit = (next) => {
    setDraft(next);
    setSaveError(null);
  };
  const askName = async (title, value, exceptIndex) => {
    let name = value;
    for (; ; ) {
      name = await ask({ title, value: name, label: "分类名称", confirmLabel: "确定" });
      if (name === null) return null;
      const problem = checkCategoryName(name, categories, exceptIndex);
      if (!problem) return name.trim();
      notifier.warning(problem, "GVU");
    }
  };
  const create = async () => {
    if (loading) return;
    const name = await askName("新建分类", "", -1);
    if (name) edit(addCategory(categories, name));
  };
  const rename = async (index) => {
    const name = await askName("重命名分类", categories[index].名称, index);
    if (name && name !== categories[index].名称) edit(renameCategory(categories, index, name));
  };
  const remove = async (index) => {
    const count = groups[index].items.filter((item) => item.entry).length;
    const ok2 = await confirm({
      title: `删除分类“${categories[index].名称}”？`,
      body: count ? `其中的 ${count} 个条目回到“未分类”，条目本身和开关状态不变。` : "条目本身不受影响。",
      confirmLabel: "删除",
      danger: true
    });
    if (ok2) edit(removeCategory(categories, index));
  };
  const move = (entry, to) => edit(moveEntry(categories, entries2, entry, to));
  const save = async () => {
    if (busy || !dirty || stale) return;
    if (base.error && !await confirm({ title: "覆盖有误的分类条目？", body: `现有内容无法读取（${base.error}），保存后由当前分类取代。`, confirmLabel: "覆盖", danger: true })) return;
    setBusy(true);
    setSaveError(null);
    try {
      const result = await saveCategoryEntry(selected, base.entry, categoryText(entries2, draft));
      setLoad({ status: "ready", book: result.book });
      setBase(baseOf(result.book));
      setDraft(null);
      notifier.success(`已保存到世界书“${selected}”`, "GVU");
      if (result.notice) notifier.warning(result.notice, "GVU");
    } catch (error) {
      fail2(error, "保存条目分类失败", setSaveError);
    } finally {
      setBusy(false);
    }
  };
  const flip = (name) => setCollapsed((current2) => {
    const next = new Set(current2);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    return next;
  });
  const crumb = layout === "desk" && selected ? ["世界书", selected] : ["世界书"];
  if (books.list.length === 0) {
    return /* @__PURE__ */ a3(Page, { crumb: ["世界书"], children: [
      books.error && /* @__PURE__ */ a3(Banner, { kind: "err", children: books.error }),
      /* @__PURE__ */ a3(Empty, { icon: "book", title: "没有开启的全局世界书", children: /* @__PURE__ */ a3(Button, { onClick: refresh, children: "重新读取" }) })
    ] });
  }
  const picker = layout === "phone" && /* @__PURE__ */ a3(
    Dropdown,
    {
      class: "wb-pick",
      label: "世界书",
      value: selected,
      disabled: busy,
      options: books.list.map((item) => ({ value: item.name, label: item.name })),
      onChange: select
    }
  );
  const actions = /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3(IconButton, { icon: "refresh", label: "重新读取", disabled: busy, onClick: refresh }),
    /* @__PURE__ */ a3(Button, { icon: "plus", disabled: busy || !book || entries2.length === 0, onClick: create, children: layout === "desk" ? "新建分类" : "分类" })
  ] });
  const notice = stale ?? saveError;
  const footer = (dirty || stale) && /* @__PURE__ */ a3("div", { class: "data-pending", children: [
    /* @__PURE__ */ a3("div", { class: "data-pending-row", children: [
      layout === "desk" && /* @__PURE__ */ a3("span", { class: cx("foot-info", notice && "is-err"), role: "status", title: notice ?? void 0, children: notice ?? "分类有未保存的修改" }),
      stale ? /* @__PURE__ */ a3(Button, { kind: "ghost", disabled: busy, onClick: async () => await mayDiscard() && read(selected), children: "重新读取" }) : /* @__PURE__ */ a3(Button, { kind: "ghost", disabled: busy, onClick: () => edit(null), children: "放弃" }),
      /* @__PURE__ */ a3(Button, { kind: "primary", disabled: busy || !dirty || Boolean(stale), onClick: save, children: [
        busy && /* @__PURE__ */ a3(Spinner, { label: "正在保存" }),
        "保存"
      ] })
    ] }),
    layout === "phone" && notice && /* @__PURE__ */ a3("div", { class: "field-error", role: "alert", children: notice })
  ] });
  let content;
  if (loading && !book) content = /* @__PURE__ */ a3(Skeleton, { rows: 6 });
  else if (load.status === "error") {
    content = /* @__PURE__ */ a3(Empty, { icon: "warn", title: load.message, children: /* @__PURE__ */ a3(Button, { onClick: () => read(selected), children: "重试" }) });
  } else if (entries2.length === 0) content = /* @__PURE__ */ a3(Empty, { icon: "book", title: "这本世界书中没有可开关的条目" });
  else {
    const moveItems = (entry, from) => [
      ...categories.map((category, index) => ({ label: `移到“${category.名称}”`, icon: "layers", disabled: index === from, onSelect: () => move(entry, index) })),
      ...categories.length ? ["-"] : [],
      { label: categories.length ? "移出分类" : "先新建分类，再移入", disabled: from === null, onSelect: () => move(entry, null) }
    ];
    const row = (entry, from) => /* @__PURE__ */ a3("div", { class: cx("wb-row", entry.disable && "is-off"), children: [
      /* @__PURE__ */ a3("div", { class: "wb-main", children: [
        /* @__PURE__ */ a3("span", { class: "wb-title", title: titleOf(entry), children: titleOf(entry) }),
        /* @__PURE__ */ a3("span", { class: "wb-sub", children: [
          entry.constant && /* @__PURE__ */ a3(Badge, { children: "常驻" }),
          keysOf(entry) && /* @__PURE__ */ a3("span", { class: "wb-keys", title: keysOf(entry), children: keysOf(entry) })
        ] })
      ] }),
      /* @__PURE__ */ a3(Menu, { label: `移动“${titleOf(entry)}”`, title: "移到分类", items: moveItems(entry, from) }),
      /* @__PURE__ */ a3(Switch, { label: `启用“${titleOf(entry)}”`, checked: !entry.disable, disabled: busy, onChange: (on) => toggle([entry], on) })
    ] }, `e${entry.uid}`);
    const staleRow = (ref, index) => /* @__PURE__ */ a3("div", { class: "wb-row is-stale", children: [
      /* @__PURE__ */ a3("div", { class: "wb-main", children: [
        /* @__PURE__ */ a3("span", { class: "wb-title", title: ref.标题 || `#${ref.uid}`, children: ref.标题 || `条目 #${ref.uid}` }),
        /* @__PURE__ */ a3("span", { class: "wb-sub", children: /* @__PURE__ */ a3(Badge, { kind: "warn", children: "已失效" }) })
      ] }),
      /* @__PURE__ */ a3(Button, { kind: "ghost", size: "sm", disabled: busy, onClick: () => edit(removeRef(categories, index, ref)), children: "移除" })
    ] }, `s${index}:${ref.uid}:${ref.标题}`);
    const group = ({ key, name, list, children, menu }) => {
      const state2 = groupState(list);
      const open2 = !collapsed.has(key);
      return /* @__PURE__ */ a3("section", { class: "wb-group", children: [
        /* @__PURE__ */ a3("div", { class: "wb-head", children: [
          /* @__PURE__ */ a3("button", { type: "button", class: "dv-toggle wb-toggle", "aria-expanded": String(open2), onClick: () => flip(key), children: [
            /* @__PURE__ */ a3(Icon, { name: "chev", size: 15, class: "dv-chev" }),
            /* @__PURE__ */ a3("span", { class: "dv-label", children: name }),
            /* @__PURE__ */ a3("span", { class: "dv-count", children: [
              state2.enabled,
              "/",
              state2.total
            ] })
          ] }),
          menu,
          /* @__PURE__ */ a3(Switch, { label: `启用“${name}”中的全部条目`, checked: state2.on, disabled: busy || list.length === 0, onChange: (on) => toggle(list, on) })
        ] }),
        open2 && /* @__PURE__ */ a3("div", { class: "wb-rows", children })
      ] }, key);
    };
    content = /* @__PURE__ */ a3($2, { children: [
      groups.map((item, index) => {
        const list = item.items.filter((ref) => ref.entry).map((ref) => ref.entry);
        return group({
          key: `c:${item.名称}`,
          name: item.名称,
          list,
          menu: /* @__PURE__ */ a3(
            Menu,
            {
              label: `分类“${item.名称}”的操作`,
              title: item.名称,
              items: [
                { label: "重命名", icon: "edit", disabled: busy, onSelect: () => rename(index) },
                { label: "删除分类", icon: "trash", danger: true, disabled: busy, onSelect: () => remove(index) }
              ]
            }
          ),
          children: item.items.length ? item.items.map((ref) => ref.entry ? row(ref.entry, index) : staleRow(ref.ref, index)) : /* @__PURE__ */ a3("div", { class: "wb-empty", children: "还没有条目，可在条目的 ⋯ 中移入" })
        });
      }),
      (uncategorized.length > 0 || groups.length === 0) && group({ key: "u", name: UNCATEGORIZED, list: uncategorized, children: uncategorized.map((entry) => row(entry, null)) })
    ] });
  }
  const bookList = layout === "desk" && /* @__PURE__ */ a3("nav", { class: "wb-books", "aria-label": "世界书", children: books.list.map((item) => /* @__PURE__ */ a3(
    "button",
    {
      type: "button",
      class: "wb-book",
      "aria-current": item.name === selected ? "true" : void 0,
      disabled: busy,
      onClick: () => select(item.name),
      title: item.name,
      children: /* @__PURE__ */ a3("span", { class: "wb-book-name", children: item.name })
    },
    item.name
  )) });
  return /* @__PURE__ */ a3(Page, { crumb, lead: picker, actions, footer, children: /* @__PURE__ */ a3("div", { class: cx("wb", layout === "desk" && "is-desk"), children: [
    bookList,
    /* @__PURE__ */ a3("div", { class: cx("wb-content", slow && "is-loading"), inert: loading || busy, children: [
      /* @__PURE__ */ a3("p", { class: "wb-note", children: NOTE }),
      books.error && /* @__PURE__ */ a3(Banner, { kind: "err", children: books.error }),
      base?.error && /* @__PURE__ */ a3(Banner, { kind: "warn", children: [
        "分类条目无法读取：",
        base.error,
        "。条目暂列在“未分类”，保存分类时会覆盖它。"
      ] }),
      base?.duplicates > 0 && /* @__PURE__ */ a3(Banner, { kind: "info", children: [
        "书中有 ",
        base.duplicates + 1,
        " 条分类条目，只用排在最前的一条。"
      ] }),
      content
    ] })
  ] }) });
}

// src/ui/panel.jsx
var PANEL_TITLE = "GlobalVarUpdate";
var PANEL_CLOSE_MS = 200;
var PHONE_QUERY = "(max-width: 720px)";
var THEME_REVEAL_MS = 450;
var THEME_REVEAL_CSS = "::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }";
function revealTheme(apply, origin) {
  const panel = origin?.closest(".panel");
  if (reducedMotion() || !hostDocument.startViewTransition || !panel) return apply();
  const card = origin.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  const x2 = card.left + card.width / 2;
  const y3 = card.top + card.height / 2;
  const radius = Math.hypot(Math.max(x2 - box.left, box.right - x2), Math.max(y3 - box.top, box.bottom - y3));
  const style = hostDocument.createElement("style");
  style.textContent = THEME_REVEAL_CSS;
  hostDocument.head.append(style);
  const transition = hostDocument.startViewTransition(() => {
    apply();
    return new Promise((resolve) => setTimeout(resolve));
  });
  const cleanup = () => style.remove();
  transition.finished.then(cleanup, cleanup);
  transition.ready.then(
    () => hostDocument.documentElement.animate(
      { clipPath: [`circle(0px at ${x2}px ${y3}px)`, `circle(${radius}px at ${x2}px ${y3}px)`] },
      { duration: THEME_REVEAL_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
    )
  ).catch((error) => {
    if (error?.name !== "AbortError") logWarn("换主题的过渡动画未能播放", error);
  });
}
var PAGES = [
  { id: "data", label: "变量", icon: "db", Component: DataPage },
  { id: "package", label: "GVU 包", icon: "box", Component: PackagePage },
  { id: "worldbook", label: "世界书", icon: "book", Component: WorldbookPage },
  { id: "parse", label: "模型解析", icon: "chip", Component: ParsePage },
  // 设置里打开后才显示
  // meta 标在侧栏项右侧：结构页供世界书作者使用，玩家不必打开
  { id: "schema", label: "结构", icon: "braces", meta: "作者用", Component: SchemaPage },
  { id: "debug", label: "调试", icon: "bug", Component: DebugPage },
  { id: "settings", label: "设置", icon: "gear", Component: SettingsPage }
];
var pagesFor = ({ debug, schema }) => PAGES.filter((page) => (page.id !== "debug" || debug) && (page.id !== "schema" || schema));
var pageOf = (pages, id) => pages.find((page) => page.id === id) ?? pages[0];
function useMedia(query) {
  const media = w2(() => hostWindow.matchMedia(query), [query]);
  const [matches, setMatches] = d2(media.matches);
  A2(() => {
    const onChange = () => setMatches(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [media]);
  return matches;
}
function Page({ crumb, lead, badge, onBack, backDisabled = false, actions, footer, children }) {
  const { layout, close } = usePanel();
  const title = crumb.at(-1);
  const body = T2(null);
  const hasFooter = Boolean(footer);
  F2(() => {
    if (hasFooter) body.current?.querySelector(":focus")?.scrollIntoView({ block: "nearest" });
  }, [hasFooter]);
  const back = onBack && /* @__PURE__ */ a3(IconButton, { icon: "chevLeft", label: "返回", disabled: backDisabled, onClick: onBack });
  const phone = layout === "phone";
  return /* @__PURE__ */ a3($2, { children: [
    /* @__PURE__ */ a3("div", { class: cx(phone ? "toolbar page-enter" : "bar", back && "has-back"), children: [
      /* @__PURE__ */ a3("div", { class: "toolbar-start", children: [
        back,
        phone ? lead || /* @__PURE__ */ a3("span", { class: "title", children: title }) : /* @__PURE__ */ a3("div", { class: "crumb", children: crumb.map(
          (part, index) => index === crumb.length - 1 ? /* @__PURE__ */ a3("strong", { children: part }, part) : /* @__PURE__ */ a3($2, { children: [
            /* @__PURE__ */ a3("span", { class: "is-parent", children: part }),
            /* @__PURE__ */ a3("span", { class: "sep", "aria-hidden": "true", children: "/" })
          ] }, part)
        ) }),
        badge,
        !phone && /* @__PURE__ */ a3("span", { class: "spacer" })
      ] }),
      /* @__PURE__ */ a3("div", { class: "toolbar-end", children: [
        actions,
        /* @__PURE__ */ a3(IconButton, { icon: "x", label: "关闭", onClick: close })
      ] })
    ] }),
    /* @__PURE__ */ a3("div", { ref: body, class: "body page-enter", children }),
    footer && /* @__PURE__ */ a3("div", { class: "foot", children: footer })
  ] });
}
function NavPill({ pill }) {
  if (!pill) return null;
  return /* @__PURE__ */ a3(
    "span",
    {
      class: cx("nav-pill", !pill.on && "is-off", pill.enter && "is-enter"),
      style: { width: `${pill.w}px`, height: `${pill.h}px`, transform: `translate(${pill.x}px, ${pill.y}px)` }
    },
    pill.key
  );
}
function IdNav({ items, current: current2, onPick }) {
  const ref = T2(null);
  const pill = useSlidingPill(ref, '[data-on="true"]', [current2, items.map((item) => item.key).join("\n")]);
  A2(() => {
    ref.current?.querySelector('[data-on="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current2]);
  return /* @__PURE__ */ a3("div", { class: "nav-subs", ref, children: [
    /* @__PURE__ */ a3(NavPill, { pill }),
    items.map((sub) => /* @__PURE__ */ a3(
      "button",
      {
        type: "button",
        class: "nav-item nav-sub",
        "aria-current": sub.key === current2 ? "true" : void 0,
        "data-on": String(sub.key === current2),
        onClick: () => onPick(sub.key),
        children: [
          /* @__PURE__ */ a3("span", { children: sub.label }),
          sub.meta && /* @__PURE__ */ a3("span", { class: "meta", children: sub.meta })
        ]
      },
      sub.key
    ))
  ] });
}
function SideNav({ pages, page, subNav, navigate }) {
  const ref = T2(null);
  const ids = subNav?.items ?? [];
  const lastId = ids.some((sub) => sub.key === subNav.current) ? subNav.current : ids[0]?.key;
  const onId = page === "data" && lastId !== void 0;
  const pill = useSlidingPill(ref, ':scope > [data-on="true"]', [page, onId, pages.length, ids.map((item) => item.key).join("\n")]);
  const ready = useReadyAfterFirstPaint(pill);
  const pickId = (key) => page === "data" ? subNav.onSelect(key) : navigate("data", { id: key });
  return /* @__PURE__ */ a3("aside", { class: cx("side", ready && "is-ready"), children: [
    /* @__PURE__ */ a3("div", { class: "side-title", children: PANEL_TITLE }),
    /* @__PURE__ */ a3("nav", { class: "nav", ref, "aria-label": "页面", children: [
      /* @__PURE__ */ a3(NavPill, { pill }),
      pages.map((item) => /* @__PURE__ */ a3($2, { children: [
        /* @__PURE__ */ a3(
          "button",
          {
            type: "button",
            class: cx("nav-item", item.id === "settings" && "is-bottom"),
            "aria-current": item.id === page ? "page" : void 0,
            "data-on": String(item.id === page && !(item.id === "data" && onId)),
            onClick: () => navigate(item.id, item.id === "data" && lastId !== void 0 ? { id: lastId } : {}),
            children: [
              /* @__PURE__ */ a3(Icon, { name: item.icon }),
              item.label,
              item.meta && /* @__PURE__ */ a3("span", { class: "meta", children: item.meta })
            ]
          }
        ),
        item.id === "data" && ids.length > 0 && /* @__PURE__ */ a3(IdNav, { items: ids, current: page === "data" ? lastId : null, onPick: pickId })
      ] }, item.id))
    ] })
  ] });
}
function Dialog({ dialog, finish }) {
  const { pushLayer, root } = usePanel();
  const confirmRef = T2(null);
  const cancelRef = T2(null);
  const inputRef = T2(null);
  const [text, setText] = d2(dialog.input?.value ?? "");
  const cancel = () => finish(dialog.input ? null : false);
  const accept = () => finish(dialog.input ? text : true);
  A2(() => {
    const previous2 = root.activeElement;
    const pop = pushLayer(cancel);
    if (dialog.input) inputRef.current?.select();
    else (dialog.danger ? cancelRef : confirmRef).current?.focus();
    return () => {
      pop();
      (previous2?.isConnected ? previous2 : root.querySelector(".panel")).focus();
    };
  }, []);
  return /* @__PURE__ */ a3("div", { class: "dialog-bg", onClick: (event) => event.target === event.currentTarget && cancel(), children: /* @__PURE__ */ a3("div", { class: "dialog", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "gvu-dialog-title", "aria-describedby": "gvu-dialog-body", children: [
    /* @__PURE__ */ a3("h2", { class: "dialog-title", id: "gvu-dialog-title", children: dialog.title }),
    dialog.body && /* @__PURE__ */ a3("p", { class: "dialog-body", id: "gvu-dialog-body", children: dialog.body }),
    dialog.input && /* @__PURE__ */ a3(
      "input",
      {
        ref: inputRef,
        class: "input",
        style: { marginTop: "12px" },
        type: dialog.input.type ?? "text",
        inputMode: dialog.input.type === "number" ? "numeric" : void 0,
        "aria-label": dialog.input.label ?? dialog.title,
        value: text,
        onInput: (event) => setText(event.currentTarget.value),
        onKeyDown: (event) => event.key === "Enter" && !event.isComposing && accept()
      }
    ),
    /* @__PURE__ */ a3("div", { class: "dialog-acts", children: [
      /* @__PURE__ */ a3("button", { type: "button", class: "btn", ref: cancelRef, onClick: cancel, children: dialog.cancelLabel ?? "取消" }),
      /* @__PURE__ */ a3("button", { type: "button", class: cx("btn", dialog.danger ? "is-danger" : "is-primary"), ref: confirmRef, onClick: accept, children: dialog.confirmLabel ?? "确定" })
    ] })
  ] }) });
}
function Panel({ initial, root, layers, onClosed, expose }) {
  const layout = useMedia(PHONE_QUERY) ? "phone" : "desk";
  const [open2, setOpen] = d2(false);
  const [debug, setDebugState] = d2(() => readPref(PREF_DEBUG, false) === true);
  const [schema, setSchemaState] = d2(() => readPref(PREF_SCHEMA, false) === true);
  const pages = pagesFor({ debug, schema });
  const [route, setRoute] = d2(() => ({ page: pageOf(pages, initial.page ?? readPref(PREF_PAGE, "data")).id, params: initial.params ?? {} }));
  const [subNav, setSubNav] = d2(null);
  const [dialog, setDialog] = d2(null);
  const dialogSeq = T2(0);
  const [themePref, setThemePrefState] = d2(() => readPref(PREF_THEME, "auto"));
  const theme = w2(() => resolveTheme(themePref), [themePref]);
  const [still, setStillState] = d2(() => readPref(PREF_REDUCE_MOTION, false) === true);
  const leaveGuard = T2(null);
  const closing = T2(false);
  const routeRef = T2(route);
  routeRef.current = route;
  A2(() => {
    const frame = hostWindow.requestAnimationFrame(() => setOpen(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, []);
  A2(() => {
    if (layout !== "desk" || routeRef.current.page === "data") return;
    readDataPage().then(
      (page) => page.chat && setSubNav((nav) => nav ?? { items: idNavItems(page.items), current: null, onSelect: () => {
      } }),
      (error) => logWarn("读取 ID 列表失败", error)
    );
  }, [layout]);
  const showDialog = (options) => new Promise((resolve) => setDialog({ ...options, key: ++dialogSeq.current, resolve }));
  const confirm = (options) => showDialog({ ...options, input: null });
  const ask = ({ value = "", type = "text", label, ...options }) => showDialog({ ...options, input: { value, type, label } });
  const finishDialog = (result) => {
    dialog?.resolve(result);
    setDialog(null);
  };
  const mayLeave = async () => leaveGuard.current ? leaveGuard.current() : true;
  const navigate = async (page, params = {}) => {
    const target2 = pageOf(pages, page).id;
    const changing = target2 !== routeRef.current.page;
    if (changing && !await mayLeave()) return;
    if (changing) {
      leaveGuard.current = null;
      writePref(PREF_PAGE, target2);
    }
    setRoute({ page: target2, params });
  };
  const close = async () => {
    if (closing.current || !await mayLeave()) return;
    closing.current = true;
    setOpen(false);
    setTimeout(onClosed, reducedMotion() ? 0 : PANEL_CLOSE_MS);
  };
  expose({ close, navigate });
  const api = {
    layout,
    page: route.page,
    params: route.params,
    navigate,
    close,
    confirm,
    ask,
    pushLayer: layers.push,
    setLeaveGuard: (guard) => {
      leaveGuard.current = guard;
    },
    setSubNav,
    root,
    theme: theme.id,
    themePref,
    setThemePref: (pref, origin) => {
      writePref(PREF_THEME, pref);
      revealTheme(() => setThemePrefState(pref), origin);
    },
    still,
    setStill: (on) => {
      setStillState(on);
      writePref(PREF_REDUCE_MOTION, on);
    },
    debug,
    setDebug: (on) => {
      setDebugState(on);
      writePref(PREF_DEBUG, on);
    },
    schema,
    setSchema: (on) => {
      setSchemaState(on);
      writePref(PREF_SCHEMA, on);
    }
  };
  const { Component } = pageOf(pages, route.page);
  return /* @__PURE__ */ a3(PanelContext.Provider, { value: api, children: /* @__PURE__ */ a3("div", { class: cx("gvu", layout === "phone" && "is-phone", still && "is-still"), "data-theme": theme.id, style: theme.style, children: /* @__PURE__ */ a3("div", { class: cx("overlay", open2 && "is-open"), onMouseDown: (event) => event.target === event.currentTarget && close(), children: [
    /* @__PURE__ */ a3("div", { class: cx("panel", layout === "desk" && "is-desk"), role: "dialog", "aria-modal": "true", "aria-label": PANEL_TITLE, tabIndex: -1, children: [
      theme.id === "noel" && /* @__PURE__ */ a3($2, { children: [
        /* @__PURE__ */ a3("div", { class: "noel-paper", "aria-hidden": "true", children: /* @__PURE__ */ a3("i", {}) }),
        /* @__PURE__ */ a3("div", { class: "noel", "aria-hidden": "true", children: [
          /* @__PURE__ */ a3("i", { class: "noel-lights" }),
          /* @__PURE__ */ a3("i", { class: "noel-lights is-alt" }),
          /* @__PURE__ */ a3("i", { class: "noel-cap" })
        ] })
      ] }),
      layout === "desk" && /* @__PURE__ */ a3(SideNav, { pages, page: route.page, subNav, navigate }),
      /* @__PURE__ */ a3("div", { class: "main", children: /* @__PURE__ */ a3(Component, {}, route.page) }),
      layout === "phone" && /* @__PURE__ */ a3("div", { class: "phone-tabs", children: /* @__PURE__ */ a3(
        Segmented,
        {
          tabs: true,
          label: "页面",
          options: pages.map((item) => ({ value: item.id, label: item.label, icon: item.icon })),
          value: route.page,
          onChange: navigate
        }
      ) })
    ] }),
    dialog && /* @__PURE__ */ a3(Dialog, { dialog, finish: finishDialog }, dialog.key)
  ] }) }) });
}

// src/ui/mount.jsx
var HOST_ID2 = "gvu-panel-host";
var HOST_Z_INDEX2 = 9999;
var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
var current = null;
var isInHostDialog = (event) => event.composedPath().some((node) => node.tagName === "DIALOG");
function openPanel(initial = {}) {
  if (current) {
    if (initial.page) current.navigate(initial.page, initial.params);
    return;
  }
  hostDocument.getElementById(HOST_ID2)?.remove();
  const host = hostDocument.createElement("div");
  host.id = HOST_ID2;
  host.style.cssText = `position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh; z-index: ${HOST_Z_INDEX2};`;
  const root = host.attachShadow({ mode: "open" });
  const style = hostDocument.createElement("style");
  style.textContent = PANEL_CSS;
  root.append(style);
  hostDocument.body.append(host);
  const previousFocus = hostDocument.activeElement;
  const layers = [];
  const pushLayer = (onEscape) => {
    const entry = { onEscape };
    layers.push(entry);
    return () => {
      const index = layers.indexOf(entry);
      if (index >= 0) layers.splice(index, 1);
    };
  };
  const panelElement = () => root.querySelector(".panel");
  const trapScope = () => [...root.querySelectorAll(".dialog, .sheet")].at(-1) ?? panelElement();
  const goBack = () => {
    const top = layers.at(-1);
    if (top) top.onEscape();
    else if (root.activeElement?.matches?.("input, textarea")) panelElement()?.focus();
    else api.close();
  };
  const onKeyDown = (event) => {
    if (isInHostDialog(event)) return;
    if (!event.composedPath().includes(host)) event.stopPropagation();
    if (event.key === "Tab") trapTab(event);
    if (event.key !== "Escape" || event.isComposing) return;
    event.stopPropagation();
    event.preventDefault();
    goBack();
  };
  const trapTab = (event) => {
    const scope = trapScope();
    if (!scope) return;
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    const active = root.activeElement;
    if (items.length === 0) {
      event.preventDefault();
      scope.focus();
      return;
    }
    const outside = !active || !scope.contains(active) || active === scope;
    if (event.shiftKey && (outside || active === items[0])) {
      event.preventDefault();
      items.at(-1).focus();
    } else if (!event.shiftKey && (outside || active === items.at(-1))) {
      event.preventDefault();
      items[0].focus();
    }
  };
  const onFocusIn = (event) => {
    if (!event.composedPath().includes(host) && !isInHostDialog(event)) (trapScope() ?? panelElement())?.focus();
  };
  const blockDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  hostDocument.addEventListener("keydown", onKeyDown, true);
  hostDocument.addEventListener("focusin", onFocusIn, true);
  host.addEventListener("keydown", (event) => event.stopPropagation());
  host.addEventListener("dragover", blockDrop);
  host.addEventListener("drop", blockDrop);
  let removeBackHandler;
  const api = {
    close: () => {
    },
    navigate: () => {
    },
    teardown: () => {
      removeBackHandler?.();
      hostDocument.removeEventListener("keydown", onKeyDown, true);
      hostDocument.removeEventListener("focusin", onFocusIn, true);
      Q(null, root);
      host.remove();
      current = null;
      if (previousFocus instanceof hostWindow.HTMLElement && previousFocus.isConnected) previousFocus.focus();
    }
  };
  current = api;
  if (isTauriTavern() && typeof hostWindow.__TAURITAVERN_HANDLE_BACK__ === "function") {
    importHostModule("tauri/main/services/back-navigation/back-handler-stack.js").then(({ pushBackNavigationHandler }) => {
      if (current !== api) return;
      removeBackHandler = pushBackNavigationHandler(() => {
        if (hostDocument.querySelector("dialog[open]:not([closing])")) return false;
        goBack();
        return true;
      });
    }).catch((error) => logWarn("无法接入 TauriTavern 返回键，可用面板内的关闭按钮", error));
  }
  Q(
    /* @__PURE__ */ a3(
      Panel,
      {
        initial,
        root,
        layers: { push: pushLayer },
        onClosed: () => api.teardown(),
        expose: ({ close, navigate }) => {
          api.close = close;
          api.navigate = navigate;
        }
      }
    ),
    root
  );
  hostWindow.requestAnimationFrame(() => panelElement()?.focus());
}
function destroyPanel() {
  current?.teardown();
}

// src/ui/entry.js
var WAND_ITEM_ID = "gvu-wand-item";
var [REPROCESS, REPLAY, RELOAD, CLEAR_OLD, PARSE] = MAINTENANCE_NAMES;
var MAINTENANCE_BUTTONS = {
  [REPROCESS]: () => reprocessLatest(hostConfirm),
  [REPLAY]: async () => {
    const start = await hostAskFloor();
    if (start !== null) await replayFrom(start, hostConfirm);
  },
  [RELOAD]: reloadInit,
  [CLEAR_OLD]: () => clearOld(hostConfirm),
  [PARSE]: () => parseAgain(hostConfirm)
};
var open = guarded("打开面板", () => openPanel());
appendInexistentScriptButtons([
  { name: BUTTON_NAME, visible: true },
  ...MAINTENANCE_NAMES.map((name) => ({ name, visible: false }))
]);
eventOn(getButtonEvent(BUTTON_NAME), open);
for (const [name, task] of Object.entries(MAINTENANCE_BUTTONS)) eventOn(getButtonEvent(name), runMaintenance(task));
hostDocument.getElementById(WAND_ITEM_ID)?.remove();
var wandItem = hostDocument.createElement("div");
wandItem.id = WAND_ITEM_ID;
wandItem.className = "list-group-item flex-container flexGap5 interactable";
wandItem.tabIndex = 0;
wandItem.setAttribute("role", "listitem");
var wandIcon = hostDocument.createElement("div");
wandIcon.className = "fa-fw fa-solid fa-globe extensionsMenuExtensionButton";
var wandLabel = hostDocument.createElement("span");
wandLabel.textContent = BUTTON_NAME;
wandItem.append(wandIcon, wandLabel);
wandItem.addEventListener("click", open);
hostDocument.getElementById("extensionsMenu")?.append(wandItem);
var updateResult = takeUpdateResult("0.8.4");
if (updateResult === "updated") notifier.success(`已更新至 ${"0.8.4"}`);
if (updateResult === "stale") notifier.warning("更新未生效，请刷新页面");
window.addEventListener("pagehide", () => {
  destroyPanel();
  destroyToasts();
  wandItem.remove();
});
/*! Bundled license information:

fast-json-patch/module/helpers.mjs:
  (*!
   * https://github.com/Starcounter-Jack/JSON-Patch
   * (c) 2017-2022 Joachim Wester
   * MIT licensed
   *)

fast-json-patch/module/duplex.mjs:
  (*!
   * https://github.com/Starcounter-Jack/JSON-Patch
   * (c) 2017-2021 Joachim Wester
   * MIT license
   *)
*/
/*! 打包的 fast-json-patch 的许可证：
(The MIT License)

Copyright (c) 2013, 2014, 2020 Joachim Wester

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
/*! 打包的 preact 的许可证：
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
