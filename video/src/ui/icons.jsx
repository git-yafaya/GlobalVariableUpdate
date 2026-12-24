// 线条图标：24×24 画布、描边绘制。面板部分取自 src/ui/icons.jsx 的同名路径，酒馆部分按 Font Awesome 的样子简化重画。
const PATHS = {
  // 面板（与 src/ui/icons.jsx 相同）
  x: 'M6 6l12 12M18 6L6 18',
  chev: 'M6 9l6 6 6-6',
  chevLeft: 'M15 6l-6 6 6 6',
  chevRight: 'M9 6l6 6-6 6',
  more: 'M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  box: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12',
  chip: 'M7 7h10v10H7zM10.5 10.5h3v3h-3zM9.5 7V4M14.5 7V4M9.5 20v-3M14.5 20v-3M7 9.5H4M7 14.5H4M20 9.5h-3M20 14.5h-3',
  refresh: 'M20 11a8 8 0 0 0-14.8-4L3 9M3 4v5h5M4 13a8 8 0 0 0 14.8 4L21 15M21 20v-5h-5',
  plus: 'M12 5v14M5 12h14',
  // 酒馆与酒馆助手
  sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
  font: 'M5 20l7-16 7 16M8 14h8',
  user: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6',
  cubes: 'M12 3l4 2v4l-4 2-4-2V5zM6 11l4 2v4l-4 2-4-2v-4zM18 11l4 2v4l-4 2-4-2v-4z',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  card: 'M3 5h18v14H3zM7 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0M5.5 16a3.5 3.5 0 0 1 7 0M14 9h5M14 13h4',
  bars: 'M4 6h16M4 12h16M4 18h16',
  wand: 'M4 20L15 9M14 3.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19.5 11l.6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6z',
  send: 'M3 11l18-8-8 18-2-8z',
};

/** 线条图标，颜色跟随文字。className 用于面板里的 .gvu-ico 等样式。 */
export function Icon({ name, size = 16, stroke = 1.7, className = 'gvu-ico', style }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{ fill: 'none', stroke: 'currentColor', strokeWidth: stroke, strokeLinecap: 'round', strokeLinejoin: 'round', flex: 'none', ...style }}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
