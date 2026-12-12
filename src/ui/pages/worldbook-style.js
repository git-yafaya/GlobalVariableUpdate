// 世界书页的样式，由 ../style.js 并入面板样式。只用主题变量，不写死颜色。分类标题沿用数据页的 .dv-toggle、.dv-chev。
export const WORLDBOOK_PAGE_CSS = `
/* 电脑端：左列世界书，右列分类与条目 */
.wb.is-desk { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 20px; align-items: start; }
.wb-content { min-width: 0; }
.wb-content.is-loading { opacity: .5; }
.wb-books { position: sticky; top: 0; display: flex; flex-direction: column; gap: 2px; }
.wb-book { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 0; padding: 7px 10px; border: 0; border-radius: var(--r); background: none; color: var(--muted); text-align: left; transition: background var(--t-fast), color var(--t-fast); }
.wb-book:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.wb-book[aria-current="true"] { background: var(--tint); color: var(--fg); }
.wb-book-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 560; }
.wb-book-src { color: var(--faint); font-size: var(--fs-cap); }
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
