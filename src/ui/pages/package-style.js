// 包页的样式，由 ../style.js 并入面板样式。只用主题变量（--bg、--surface、--fg、--accent 等），不写死颜色。
export const PACKAGE_PAGE_CSS = `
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
