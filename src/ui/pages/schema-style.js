// 结构页的样式，由 ../style.js 并入面板样式。只用主题变量。
// 可视编辑沿用数据页的分组、行和缩进线（data-style.js 的 .dv-*），这里只补结构页自己的部分。
export const SCHEMA_PAGE_CSS = `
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
