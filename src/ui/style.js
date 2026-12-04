// 面板样式：放进 Shadow DOM，酒馆的全局样式进不来。主题色由 themes.js 生成为 CSS 变量，其余尺寸、圆角、动效在这里统一。
import { DATA_PAGE_CSS } from './pages/data-style.js';
import { DEBUG_PAGE_CSS } from './pages/debug-style.js';
import { PACKAGE_PAGE_CSS } from './pages/package-style.js';
import { THEMES } from './themes.js';

const toVar = key => `--${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;
const themeRules = Object.entries(THEMES)
  .map(([id, theme]) => {
    const vars = Object.entries(theme)
      .filter(([key]) => key !== 'name' && key !== 'scheme')
      .map(([key, value]) => `${toVar(key)}: ${value};`)
      .join(' ');
    const shadow = theme.scheme === 'dark' ? '0 24px 64px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.04)' : '0 24px 64px rgb(20 24 22 / 0.22)';
    return `.gvu[data-theme="${id}"] { ${vars} --shadow: ${shadow}; color-scheme: ${theme.scheme}; }`;
  })
  .join('\n');

export const PANEL_CSS = `
${themeRules}

/* 根：断开从酒馆页面继承来的字体、颜色、文字阴影 */
.gvu {
  all: initial;
  display: block;
  position: absolute; inset: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  font-size: 14px; line-height: 1.5; color: var(--fg);
  -webkit-font-smoothing: antialiased;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, "Noto Sans Mono CJK SC", monospace;
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --t-fast: 120ms; --t-mid: 180ms; --t-slow: 240ms;
  --r: 8px; --r-card: 12px;
  --ctl: 30px;
}
.gvu *, .gvu *::before, .gvu *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.gvu :focus { outline: none; }
.gvu :focus-visible { outline: 2px solid var(--faint); outline-offset: 1px; }
.gvu ::selection { background: var(--tint); color: var(--fg); }
.gvu button, .gvu input, .gvu textarea { font: inherit; color: inherit; margin: 0; }
.gvu button { cursor: pointer; }
.gvu button:disabled { cursor: default; }
.gvu h1, .gvu h2, .gvu h3, .gvu p { margin: 0; font: inherit; }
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
.overlay.is-phone { place-items: end stretch; }
.panel.is-phone {
  flex-direction: column; width: 100%; height: 94dvh; border-radius: 16px 16px 0 0;
  transform: translateY(32px); transition: transform var(--t-slow) var(--ease);
}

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
.nav-item .meta { margin-left: auto; color: var(--faint); font-size: 0.82em; font-weight: 400; }
/* 二级项在一级项的文字列之下：连线对准一级图标的中线，选中背景从文字列左侧开始，文字与一级标签对齐 */
/* 两个类名：要压过 .gvu button 的 margin: 0 */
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
.crumb { display: flex; align-items: center; gap: 7px; min-width: 0; white-space: nowrap; }
.crumb > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.crumb .sep { color: var(--faint); }
.crumb strong { font-weight: 600; }
.crumb .is-parent { color: var(--muted); }
.body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 18px 24px 32px; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.page-enter { animation: gvu-fade var(--t-mid) ease both; }
.foot { flex: none; display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 10px 14px 10px 24px; border-top: 1px solid var(--line); background: var(--bg); }
.foot-info { flex: 1; min-width: 0; color: var(--muted); }

/* 手机端：抓手 + 关闭，页面，底部页签 */
.phone-head { flex: none; position: relative; display: flex; justify-content: flex-end; padding: 4px 8px 0; }
.phone-head::before { content: ""; position: absolute; top: 7px; left: calc(50% - 18px); width: 36px; height: 5px; border-radius: 3px; background: var(--line-strong); }
.phone-tabs { flex: none; padding: 6px 8px max(6px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--bg); }
.phone-tabs .seg { display: flex; padding: 0; background: none; }
.phone-tabs .seg-pill { top: 0; height: 100%; }
.phone-tabs .seg button { flex: 1; flex-direction: column; gap: 3px; height: 50px; padding: 0 4px; font-size: 0.8em; }
.phone-tabs .seg svg { width: 19px; height: 19px; }
.is-phone .body { padding: 6px 14px 28px; }
.is-phone .foot { padding: 10px 14px; }
.is-phone .foot .btn.is-primary { flex: 1; }
.toolbar { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; min-height: 40px; }
.toolbar .title { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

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

/* 输入框：聚焦只把边框加深 */
.input, .textarea { width: 100%; height: var(--ctl); padding: 0 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--fg); transition: border-color var(--t-fast); }
.textarea { height: auto; min-height: 72px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.input::placeholder, .textarea::placeholder { color: var(--faint); }
.input:hover, .textarea:hover { border-color: var(--line-strong); }
.input:focus, .textarea:focus, .input:focus-visible, .textarea:focus-visible { outline: none; border-color: var(--muted); }
.input.is-invalid, .textarea.is-invalid { border-color: var(--err); }
.input[type="number"] { font-variant-numeric: tabular-nums; }
.field-error { margin-top: 4px; color: var(--err); font-size: 0.88em; }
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
.pop { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; min-width: 100%; max-width: 360px; max-height: 300px; overflow: auto; padding: 4px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 10px 30px rgb(0 0 0 / 0.18); animation: gvu-pop var(--t-mid) var(--ease) both; scrollbar-width: thin; }
.pop.is-right { left: auto; right: 0; }
.pop-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 6px 10px; border: 0; border-radius: 7px; background: none; color: var(--fg); text-align: left; }
.pop-item:hover, .pop-item.is-active { background: var(--hover); }
.pop-item[aria-selected="true"] { color: var(--accent); font-weight: 560; }
.pop-item[aria-selected="true"]::after { content: ""; margin-left: auto; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
.pop-item .hint { margin-left: auto; color: var(--faint); font-size: 0.86em; }
.pop-item.is-danger { color: var(--err); }
.pop-item:disabled { opacity: 0.45; }
.pop-sep { height: 1px; margin: 4px 6px; background: var(--line); }
.pop-label { padding: 6px 10px 2px; color: var(--faint); font-size: 0.86em; }

/* 底部弹出（手机端的菜单） */
.sheet-bg { position: absolute; inset: 0; z-index: 30; display: flex; align-items: flex-end; background: rgb(0 0 0 / 0.3); animation: gvu-fade var(--t-mid) ease both; }
.sheet { width: 100%; max-height: 80%; overflow: auto; padding: 8px 8px max(10px, env(safe-area-inset-bottom)); border-radius: 16px 16px 0 0; background: var(--surface); animation: gvu-up var(--t-slow) var(--ease) both; }
.sheet .pop-item { min-height: 46px; font-size: 1.02em; }
.sheet-title { padding: 8px 12px 6px; color: var(--muted); font-size: 0.9em; }

/* 居中确认框：淡入加轻微放大 */
.dialog-bg { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 20px; background: rgb(0 0 0 / 0.36); animation: gvu-fade var(--t-mid) ease both; }
.dialog { width: min(400px, 100%); padding: 20px 20px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); animation: gvu-zoom var(--t-mid) var(--ease) both; }
.dialog-title { font-size: 1.08em; font-weight: 650; }
.dialog-body { margin-top: 8px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
.dialog-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
.is-phone .dialog-acts .btn { flex: 1; height: 40px; }

/* 提示条、空状态、徽章 */
.banner { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); }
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
.badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 6px; background: var(--hover); color: var(--muted); font-size: 0.8em; white-space: nowrap; }
.badge.is-accent { background: var(--tint); color: var(--fg); }
.badge.is-warn { color: var(--warn); }
.badge.is-err { color: var(--err); }
.badge.is-ok { color: var(--ok); }

/* 分组卡片（设置等列表） */
.section + .section { margin-top: 22px; }
.section-title { margin: 0 0 8px 2px; color: var(--muted); font-size: 0.86em; font-weight: 560; }
.group { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 46px; padding: 8px 14px; }
.row + .row::before { content: ""; position: absolute; top: 0; left: 14px; right: 0; border-top: 1px solid var(--line); }
.row-label { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.row-label .hint { color: var(--faint); font-size: 0.86em; }
.row-ctl { display: flex; align-items: center; gap: 8px; margin-left: auto; }

/* 主题选择：每张卡片是该主题的缩略样张 */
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

/* 各页自己的样式 */
${DATA_PAGE_CSS}
${PACKAGE_PAGE_CSS}
${DEBUG_PAGE_CSS}

/* 系统开了“减弱动态效果”就全关 */
@media (prefers-reduced-motion: reduce) {
  .gvu *, .gvu *::before, .gvu *::after { transition: none !important; animation: none !important; }
}
`;
