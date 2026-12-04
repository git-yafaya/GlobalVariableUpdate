// 数据页的样式，由 ../style.js 并入面板样式。只用主题变量（--bg、--surface、--fg、--accent 等），不写死颜色。
export const DATA_PAGE_CSS = `
/* 数据页：工具条、视图切换、手动修改提示 */
.data-toolbar { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; min-height: 40px; }
.data-toolbar .dd { flex: 0 1 auto; min-width: 128px; max-width: 60%; }
.data-toolbar .dd-btn { width: 100%; }
.is-phone .data-modes { display: flex; margin: 0 0 14px; }
.is-phone .data-modes button { flex: 1; }
.data-content { margin-top: 4px; }
.banner + .data-content, .banner + .data-manual, .banner + .empty { margin-top: 12px; }
.data-manual { display: flex; align-items: center; gap: 6px; margin: 0 0 10px; padding-left: 10px; border-left: 3px solid var(--accent); color: var(--muted); font-size: 0.92em; }
.data-link { height: 24px; padding: 0 6px; border: 0; border-radius: 6px; background: none; color: var(--fg); font-weight: 560; text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 3px; }
.data-link:hover:not(:disabled) { background: var(--hover); text-decoration-color: var(--fg); }
.data-link:disabled { opacity: 0.45; }

/* 数据树：层级靠缩进和左侧细线 */
.dv { --dv-key: 34%; }
.dv-row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 36px; padding: 3px 8px 3px 14px; border-radius: var(--r); }
.dv-row:hover { background: var(--hover); }
.dv-key { flex: 0 0 var(--dv-key); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.dv-val { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px 8px; text-align: right; overflow-wrap: anywhere; }
.dv-val .num { font-variant-numeric: tabular-nums; }
.dv.is-edit .dv-val { justify-content: flex-start; text-align: left; }
.dv-row.is-changed::before, .dv-group.is-changed > .dv-head::before { content: ""; position: absolute; left: 3px; top: 7px; bottom: 7px; width: 3px; border-radius: 2px; background: var(--accent); }
.dv-row.is-changed > .dv-key { color: var(--fg); }
.dv-row .dv-error { flex-basis: 100%; margin: 0 0 2px calc(var(--dv-key) + 12px); }
.dv-revert, .dv-row > .dd > .icon-btn { width: 26px; height: 26px; }

.dv-group { margin-top: 4px; }
.dv-head { position: relative; display: flex; align-items: center; gap: 6px; min-height: 36px; padding-left: 4px; }
.dv-toggle { display: inline-flex; align-items: center; gap: 6px; min-width: 0; height: 30px; padding: 0 8px 0 4px; border: 0; border-radius: var(--r); background: none; color: var(--fg); font-weight: 600; }
.dv-toggle:hover { background: var(--hover); }
.dv-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dv-chev { color: var(--faint); transition: transform var(--t-mid) var(--ease); }
.dv-toggle[aria-expanded="false"] .dv-chev { transform: rotate(-90deg); }
.dv-count { color: var(--faint); font-weight: 400; font-size: 0.86em; }
.dv-head-acts { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.dv-kids { position: relative; margin-left: 14px; padding-left: 10px; }
.dv-kids::before { content: ""; position: absolute; left: 0; top: 0; bottom: 6px; border-left: 1px solid var(--line); }

/* 只读的标签与编辑中的标签 */
.dv-tags { display: flex; flex-wrap: wrap; align-items: center; justify-content: inherit; gap: 4px; }
.dv-tag { display: inline-flex; align-items: center; gap: 2px; height: 24px; padding: 0 8px; border-radius: 6px; background: var(--hover); font-size: 0.92em; white-space: nowrap; }
.dv-tag button { display: grid; place-items: center; width: 18px; height: 18px; margin-right: -4px; border: 0; border-radius: 4px; background: none; color: var(--faint); }
.dv-tag button:hover:not(:disabled) { background: var(--line); color: var(--fg); }
.dv-tag-add { width: 76px; height: 24px; padding: 0 8px; border: 1px dashed var(--line-strong); border-radius: 6px; background: none; color: var(--fg); font-size: 0.92em; }
.dv-tag-add::placeholder { color: var(--faint); }
.dv-tag-add:focus, .dv-tag-add:focus-visible { border-style: solid; border-color: var(--muted); outline: none; }

/* 编辑控件 */
.dv-numfield { display: inline-flex; align-items: center; gap: 4px; }
.dv-numfield .input { width: 88px; text-align: right; }
.dv-step { display: grid; place-items: center; width: 26px; height: 26px; flex: none; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--muted); transition: background var(--t-fast), color var(--t-fast); }
.dv-step:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.dv-step:disabled { opacity: 0.4; }
.dv-limit { color: var(--faint); font-size: 0.82em; white-space: nowrap; }
.dv-limit.is-over { color: var(--err); }
.dv-text { display: inline-flex; align-items: center; gap: 8px; flex: 1; max-width: 380px; }
.dv-text.is-long { flex-direction: column; align-items: flex-end; max-width: none; }
.dv-name { display: inline-flex; flex-direction: column; gap: 2px; width: 200px; max-width: 100%; }
.dv-head .dv-name { margin: 3px 0; }

/* 修改差异栏 */
.data-pending { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.data-pending-row { display: flex; align-items: center; gap: 8px; }
.data-pending-row .foot-info.is-err { color: var(--err); }
.data-diff { max-height: 150px; overflow: auto; font-family: var(--mono); font-size: 0.84em; scrollbar-width: thin; scrollbar-color: var(--line-strong) transparent; }
.data-diff-row { display: flex; gap: 10px; padding: 2px 0; white-space: nowrap; }
.data-diff-row .op { flex: none; width: 14px; text-align: center; }
.data-diff-row .op.is-add { color: var(--ok); }
.data-diff-row .op.is-del { color: var(--err); }
.data-diff-row .op.is-mod { color: var(--warn); }
.data-diff-row .path { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--muted); }
.data-diff-row .from { color: var(--faint); text-decoration: line-through; }
.data-diff-row .to { color: var(--fg); }

/* 源码视图 */
.data-source { display: flex; flex-direction: column; gap: 10px; }
.data-source .textarea { min-height: 360px; font-family: var(--mono); font-size: 0.9em; line-height: 1.55; white-space: pre; tab-size: 2; }

/* 手机端：相邻的叶行是一张卡片，枝名是卡片上方的小标题 */
.is-phone .dv-rows { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); }
.is-phone .dv-rows .dv-row { min-height: 46px; padding: 8px 14px; border-radius: 0; }
.is-phone .dv-rows .dv-row + .dv-row::after { content: ""; position: absolute; top: 0; left: 14px; right: 0; border-top: 1px solid var(--line); }
.is-phone .dv-row:hover { background: none; }
.is-phone .dv-key { flex: 1 1 auto; max-width: 50%; }
.is-phone .dv.is-edit .dv-val { justify-content: flex-end; text-align: right; }
.is-phone .dv-row.is-wide .dv-key { max-width: none; }
.is-phone .dv.is-edit .dv-row.is-wide .dv-val { flex-basis: 100%; justify-content: flex-start; text-align: left; }
.is-phone .dv-row .dv-error { margin-left: 0; }
.is-phone .dv-text { max-width: none; }
.is-phone .dv-group { margin-top: 10px; }
.is-phone .dv > .dv-group { margin-top: 18px; }
.is-phone .dv-head { padding-left: 0; }
.is-phone .dv-toggle { padding-left: 0; }
.is-phone .dv > .dv-group > .dv-head .dv-toggle { color: var(--muted); font-size: 0.9em; }
.is-phone .dv-kids { margin-left: 0; padding-left: 0; }
.is-phone .dv-kids::before { display: none; }
.is-phone .dv-kids .dv-kids .dv-kids { margin-left: 4px; padding-left: 10px; }
.is-phone .dv-kids .dv-kids .dv-kids::before { display: block; }
.is-phone .dv-kids > .dv-rows + .dv-rows, .is-phone .dv-kids > .dv-group + .dv-rows { margin-top: 10px; }
.is-phone .data-source .textarea { min-height: 50dvh; }

/* 粗指针：触控目标至少 40px */
@media (pointer: coarse) {
  .dv-step, .dv-revert, .dv-row > .dd > .icon-btn { width: 40px; height: 40px; }
  .dv-toggle { height: 40px; }
  .dv-tag { height: 34px; }
  .dv-tag button { width: 30px; height: 30px; }
  .dv-tag-add { height: 34px; }
  .data-link { height: 40px; padding: 0 10px; }
}
`;
