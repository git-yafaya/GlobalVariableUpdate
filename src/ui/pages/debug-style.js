// 调试页的样式，由 ../style.js 并入面板样式。只用主题变量。
export const DEBUG_PAGE_CSS = `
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
