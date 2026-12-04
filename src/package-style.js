// GVU 包面板的样式。颜色取自 SillyTavern 主题变量，随用户主题变化。
export const PACKAGE_CSS = `
.gvu-overlay {
  /* 显式给出视口尺寸：SillyTavern 移动端布局下 inset: 0 得到的高度为 0 */
  position: fixed; top: 0; left: 0; width: 100vw; height: 100dvh; z-index: 9999;
  display: grid; place-items: center; padding: 16px;
  background: rgb(0 0 0 / 0.5);
  opacity: 0; transition: opacity 0.18s ease;
}
.gvu-overlay.is-open { opacity: 1; }

.gvu-panel {
  --gvu-fg: var(--SmartThemeBodyColor, #dcdcd2);
  /* 强调色和状态色上的文字用面板底色：主题保证它们在底色上可读，反过来同样可读 */
  --gvu-bg: rgb(from var(--SmartThemeBlurTintColor, #1c1c1e) r g b / 1);
  --gvu-accent: var(--SmartThemeQuoteColor, #e18a24);
  --gvu-line: color-mix(in srgb, var(--gvu-fg) 11%, transparent);
  --gvu-soft: color-mix(in srgb, var(--gvu-fg) 5%, transparent);
  --gvu-softer: color-mix(in srgb, var(--gvu-fg) 8%, transparent);
  --gvu-muted: color-mix(in srgb, var(--gvu-fg) 58%, transparent);
  --gvu-tint: color-mix(in srgb, var(--gvu-accent) 14%, transparent);
  --gvu-ok: #3fb950; --gvu-warn: #d29922; --gvu-err: #f85149;
  --gvu-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  position: relative;
  width: min(800px, 100%); height: min(86vh, 680px);
  display: flex; flex-direction: column; overflow: hidden;
  color: var(--gvu-fg);
  /* 不透明：背后的聊天透出来会干扰阅读 */
  background: var(--gvu-bg);
  border: 1px solid var(--gvu-line); border-radius: 18px;
  box-shadow: 0 30px 80px -20px rgb(0 0 0 / 0.55), 0 2px 6px rgb(0 0 0 / 0.18);
  font-size: calc(var(--mainFontSize, 15px) * 0.94); line-height: 1.5;
  transform: scale(0.97) translateY(6px); transition: transform 0.22s var(--gvu-ease);
  outline: none;
}
.gvu-overlay.is-open .gvu-panel { transform: none; }
.gvu-panel *, .gvu-panel *::before, .gvu-panel *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
.gvu-panel ::selection { background: var(--gvu-tint); }
.gvu-panel button { font: inherit; color: inherit; }
.gvu-panel :focus { outline: none; }
.gvu-panel :focus-visible { outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, var(--gvu-fg) 35%, transparent); }

.gvu-head { display: flex; align-items: center; gap: 14px; padding: 14px 14px 14px 22px; border-bottom: 1px solid var(--gvu-line); }
.gvu-title { font-weight: 650; letter-spacing: 0.01em; margin-right: auto; white-space: nowrap; }
.gvu-icon-btn {
  display: grid; place-items: center; width: 30px; height: 30px; flex: none;
  border: 0; border-radius: 8px; background: none; color: var(--gvu-muted); cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.gvu-icon-btn:hover { background: var(--gvu-soft); color: var(--gvu-fg); }

.gvu-seg { position: relative; display: inline-flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--gvu-soft); }
.gvu-seg-pill {
  position: absolute; top: 0; left: 0; border-radius: 7px;
  background: color-mix(in srgb, var(--gvu-fg) 11%, transparent);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.18);
  transition: transform 0.24s var(--gvu-ease), width 0.24s var(--gvu-ease), height 0.24s var(--gvu-ease);
  pointer-events: none;
}
.gvu-seg-pill.no-anim { transition: none; }
.gvu-seg-btn {
  position: relative; z-index: 1; border: 0; background: none; cursor: pointer;
  padding: 4px 14px; border-radius: 7px; color: var(--gvu-muted); white-space: nowrap;
  transition: color 0.15s;
}
.gvu-seg-btn[aria-pressed="true"] { color: var(--gvu-fg); }
.gvu-seg-btn:disabled { opacity: 0.38; cursor: default; }
.gvu-seg-btn small { display: block; font-size: 0.8em; color: var(--gvu-muted); overflow: hidden; text-overflow: ellipsis; }
.gvu-seg.is-small .gvu-seg-btn { padding: 2px 10px; font-size: 0.88em; }
.gvu-seg.is-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; gap: 4px; padding: 4px; border-radius: 12px; }
.gvu-seg.is-cards .gvu-seg-btn { text-align: left; padding: 9px 12px; border-radius: 9px; }
.gvu-seg.is-cards .gvu-seg-pill { border-radius: 9px; background: var(--gvu-tint); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gvu-accent) 45%, transparent); }

.gvu-body { flex: 1; overflow: auto; padding: 20px 22px 24px; overscroll-behavior: contain; }
.gvu-foot { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 12px 14px 12px 22px; border-top: 1px solid var(--gvu-line); }
.gvu-foot:empty { display: none; }
.gvu-foot-info { margin-right: auto; color: var(--gvu-muted); font-size: 0.9em; }
.gvu-foot-info.is-warn { color: var(--gvu-warn); }
.gvu-stage { min-height: 100%; display: flex; flex-direction: column; }
.gvu-stage > .gvu-drop { flex: 1; }
.gvu-stage.is-enter { animation: gvu-fade 0.2s ease both; }
@keyframes gvu-fade { from { opacity: 0; } to { opacity: 1; } }

.gvu-btn {
  display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 16px;
  border: 1px solid var(--gvu-line); border-radius: 9px; background: var(--gvu-soft); cursor: pointer;
  white-space: nowrap; transition: background 0.15s, filter 0.15s, opacity 0.15s;
}
.gvu-btn:hover { background: var(--gvu-softer); }
.gvu-btn.is-primary { border-color: transparent; background: var(--gvu-accent); color: var(--gvu-bg); font-weight: 600; }
.gvu-btn.is-primary:hover { filter: brightness(1.08); }
.gvu-btn.is-ghost { border-color: transparent; background: none; color: var(--gvu-muted); }
.gvu-btn.is-ghost:hover { color: var(--gvu-fg); background: var(--gvu-soft); }
.gvu-btn.is-danger { border-color: transparent; background: var(--gvu-err); color: var(--gvu-bg); font-weight: 600; }
.gvu-btn.is-danger:hover { filter: brightness(1.08); }
.gvu-btn.is-small { height: 28px; padding: 0 10px; font-size: 0.88em; }
.gvu-btn:disabled { opacity: 0.4; cursor: default; filter: none; }

.gvu-label { display: block; margin: 0 0 6px; font-size: 0.78em; letter-spacing: 0.06em; color: var(--gvu-muted); }
.gvu-section + .gvu-section { margin-top: 24px; }
.gvu-input {
  width: 100%; height: 36px; padding: 0 11px; border-radius: 9px;
  border: 1px solid transparent; background: var(--gvu-soft); color: inherit; font: inherit;
  transition: border-color 0.15s, background 0.15s;
}
.gvu-input::placeholder { color: var(--gvu-muted); }
.gvu-input:focus { border-color: color-mix(in srgb, var(--gvu-fg) 26%, transparent); background: var(--gvu-softer); box-shadow: none; }
.gvu-meta { display: grid; grid-template-columns: minmax(0, 1fr) 120px 170px; gap: 12px; margin-bottom: 22px; }
.gvu-meta .gvu-input.is-title { font-size: 1.12em; font-weight: 600; }

.gvu-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
.gvu-col { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--gvu-line); border-radius: 14px; overflow: hidden; }
.gvu-col-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }
.gvu-col-title { font-weight: 600; }
.gvu-count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: inline-grid; place-items: center; font-size: 0.75em; background: var(--gvu-soft); color: var(--gvu-muted); transition: background 0.15s, color 0.15s; }
.gvu-count.is-on { background: var(--gvu-accent); color: var(--gvu-bg); }
.gvu-search { position: relative; padding: 0 10px 8px; }
.gvu-search i { position: absolute; left: 21px; top: 50%; transform: translateY(calc(-50% - 4px)); font-size: 0.8em; color: var(--gvu-muted); pointer-events: none; }
.gvu-search .gvu-input { height: 32px; padding-left: 30px; font-size: 0.92em; }
.gvu-rows { height: 268px; overflow: auto; padding: 0 6px 8px; border-top: 1px solid var(--gvu-line); padding-top: 6px; }
.gvu-group { padding: 10px 10px 4px; font-size: 0.74em; letter-spacing: 0.06em; color: var(--gvu-muted); }
.gvu-row {
  display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 9px;
  cursor: pointer; user-select: none; transition: background 0.12s;
}
.gvu-row:hover { background: var(--gvu-soft); }
.gvu-row.is-on { background: var(--gvu-tint); }
.gvu-row[hidden] { display: none; }
.gvu-check {
  width: 17px; height: 17px; flex: none; border-radius: 50%;
  display: grid; place-items: center; font-size: 9px; color: transparent;
  border: 1.5px solid color-mix(in srgb, var(--gvu-fg) 32%, transparent);
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.gvu-row.is-on .gvu-check { background: var(--gvu-accent); border-color: var(--gvu-accent); color: var(--gvu-bg); }
.gvu-row.is-disabled { cursor: default; opacity: 0.55; }
.gvu-row.is-disabled:hover { background: none; }
.gvu-row-meta { flex: none; font-size: 0.85em; color: var(--gvu-muted); }
.gvu-row-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-tools { border: 1px solid var(--gvu-line); border-radius: 14px; overflow: hidden; }
.gvu-tool { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 8px 10px 8px 14px; }
.gvu-tool + .gvu-tool { border-top: 1px solid var(--gvu-line); }
.gvu-tools.is-list { padding: 6px; }
.gvu-tool-name { flex: 1; min-width: 0; }
.gvu-tool .gvu-input { width: 96px; height: 28px; font-size: 0.88em; }
/* 去掉数字框的原生步进箭头，直接输入 */
.gvu-input[type='number'] { -moz-appearance: textfield; appearance: textfield; }
.gvu-input[type='number']::-webkit-inner-spin-button,
.gvu-input[type='number']::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.gvu-empty { display: grid; place-items: center; gap: 10px; padding: 36px 12px; color: var(--gvu-muted); text-align: center; }
.gvu-empty i { font-size: 1.6em; opacity: 0.6; }

.gvu-pairs { display: grid; gap: 10px; }
.gvu-pair { padding: 12px 14px; border: 1px solid var(--gvu-line); border-radius: 12px; }
.gvu-pair-name { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-weight: 600; }
.gvu-pair-name i, .gvu-item-icon { color: var(--gvu-muted); }
.gvu-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.gvu-chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 11px; border-radius: 999px;
  border: 1px solid var(--gvu-line); background: none; font-size: 0.88em; cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.gvu-chip:hover { background: var(--gvu-soft); }
.gvu-chip.is-on { background: var(--gvu-tint); border-color: color-mix(in srgb, var(--gvu-accent) 50%, transparent); }
.gvu-chip.is-static { cursor: default; }
.gvu-chip.is-static:hover { background: none; }
.gvu-chip.is-gone { color: var(--gvu-muted); text-decoration: line-through; }

.gvu-drop {
  display: grid; place-content: center; justify-items: center; gap: 10px; min-height: 100%; padding: 48px 20px; text-align: center; cursor: pointer;
  border: 1.5px dashed color-mix(in srgb, var(--gvu-fg) 22%, transparent); border-radius: 16px;
  transition: border-color 0.15s, background 0.15s;
}
.gvu-drop:hover, .gvu-drop.is-over { border-color: var(--gvu-accent); background: color-mix(in srgb, var(--gvu-accent) 6%, transparent); }
.gvu-drop i { margin-bottom: 6px; font-size: 2.2em; color: var(--gvu-accent); }
.gvu-drop strong { font-weight: 600; }
.gvu-drop span { color: var(--gvu-muted); font-size: 0.88em; }

.gvu-pkg-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 22px; }
.gvu-pkg-name { font-size: 1.25em; font-weight: 650; line-height: 1.3; }
.gvu-pkg-meta { color: var(--gvu-muted); font-size: 0.9em; }
.gvu-pkg-head > div { flex: 1; min-width: 0; }

.gvu-items { border: 1px solid var(--gvu-line); border-radius: 14px; }
.gvu-item { padding: 12px 14px; }
.gvu-item + .gvu-item { border-top: 1px solid var(--gvu-line); }
.gvu-item-main { display: flex; align-items: center; gap: 12px; }
.gvu-item-icon { width: 18px; text-align: center; flex: none; }
.gvu-item-text { flex: 1; min-width: 0; }
.gvu-item-name { font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-item-sub { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 3px; color: var(--gvu-muted); font-size: 0.86em; }
.gvu-item-side { display: flex; align-items: center; gap: 8px; flex: none; }
.gvu-raw { margin: 10px 0 0 30px; max-height: 240px; overflow: auto; padding: 10px 12px; border-radius: 10px; background: var(--gvu-soft); font-family: var(--monoFontFamily, monospace); font-size: 0.8em; white-space: pre-wrap; word-break: break-all; }
.gvu-raw[hidden] { display: none; }
.gvu-chevron { transition: transform 0.2s var(--gvu-ease); font-size: 0.8em; }
.gvu-btn[aria-expanded="true"] .gvu-chevron { transform: rotate(180deg); }

.gvu-badge { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 0.82em; background: var(--gvu-soft); color: var(--gvu-muted); white-space: nowrap; }
.gvu-badge.is-warn { background: color-mix(in srgb, var(--gvu-warn) 16%, transparent); color: var(--gvu-warn); }
.gvu-badge.is-ok { background: color-mix(in srgb, var(--gvu-ok) 15%, transparent); color: var(--gvu-ok); }
.gvu-badge.is-err { background: color-mix(in srgb, var(--gvu-err) 15%, transparent); color: var(--gvu-err); }

.gvu-callout { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--gvu-soft); font-size: 0.9em; }
.gvu-callout > i { margin-top: 3px; color: var(--gvu-muted); }
.gvu-callout ul { margin: 0; padding-left: 1.1em; }
.gvu-callout li + li { margin-top: 2px; }
.gvu-callout.is-warn { background: color-mix(in srgb, var(--gvu-warn) 10%, transparent); }
.gvu-callout.is-warn > i { color: var(--gvu-warn); }
.gvu-callout.is-err { background: color-mix(in srgb, var(--gvu-err) 10%, transparent); }
.gvu-callout.is-err > i { color: var(--gvu-err); }
.gvu-callout + .gvu-callout { margin-top: 10px; }

.gvu-dd { position: relative; }
.gvu-dd-list {
  position: absolute; right: 0; top: calc(100% + 4px); z-index: 2; min-width: 240px; max-width: 360px; padding: 4px;
  border: 1px solid var(--gvu-line); border-radius: 10px; background: rgb(from var(--SmartThemeBlurTintColor, #1c1c1e) r g b / 0.98);
  backdrop-filter: blur(24px); box-shadow: 0 12px 32px -8px rgb(0 0 0 / 0.45);
  opacity: 0; transform: translateY(-4px); pointer-events: none; visibility: hidden;
  transition: opacity 0.15s, transform 0.15s var(--gvu-ease), visibility 0s 0.15s;
}
.gvu-dd.is-open .gvu-dd-list { opacity: 1; transform: none; pointer-events: auto; visibility: visible; transition-delay: 0s; }
.gvu-dd-option { display: block; width: 100%; padding: 7px 10px; border: 0; border-radius: 7px; background: none; text-align: left; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gvu-dd-option:hover { background: var(--gvu-soft); }
.gvu-dd-option[aria-selected="true"] { background: var(--gvu-tint); }

.gvu-record { padding: 16px 18px; border: 1px solid var(--gvu-line); border-radius: 14px; }
.gvu-record + .gvu-record { margin-top: 12px; }
.gvu-record-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
.gvu-record-name { font-weight: 650; font-size: 1.05em; }
.gvu-record-time { margin-left: auto; color: var(--gvu-muted); font-size: 0.85em; white-space: nowrap; }
.gvu-record-line { display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; }
.gvu-record-line > i { width: 18px; margin-top: 4px; text-align: center; color: var(--gvu-muted); }
.gvu-record-line .gvu-chips { margin-top: 6px; }
.gvu-gone { color: var(--gvu-muted); text-decoration: line-through; }

@media (max-width: 640px) {
  .gvu-overlay { padding: 0; align-items: end; }
  .gvu-panel { height: 92vh; border-radius: 18px 18px 0 0; }
  /* 窄屏放不下标题和分页时，分页换到第二行 */
  .gvu-head { padding-left: 16px; flex-wrap: wrap; row-gap: 10px; }
  .gvu-head > .gvu-seg { order: 1; }
  .gvu-body { padding: 16px; }
  .gvu-cols { grid-template-columns: minmax(0, 1fr); }
  .gvu-meta { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .gvu-meta .is-title { grid-column: 1 / -1; }
  .gvu-seg.is-cards { grid-template-columns: minmax(0, 1fr); }
  .gvu-rows { height: 200px; }
}
@media (prefers-reduced-motion: reduce) {
  .gvu-overlay, .gvu-panel, .gvu-seg-pill, .gvu-dd-list, .gvu-chevron { transition: none !important; }
  .gvu-stage.is-enter { animation: none; }
}
/* 不支持相对颜色语法的旧内核里上面的底色整条失效、面板变透明：退回主题原色 */
@supports not (color: rgb(from red r g b)) {
  .gvu-panel { --gvu-bg: var(--SmartThemeBlurTintColor, #1c1c1e); }
  .gvu-dd-list { background: var(--SmartThemeBlurTintColor, #1c1c1e); }
}
`;
