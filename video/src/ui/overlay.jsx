// 视频自己的元素：纸面背景、两种字幕、光标、点击波纹、高亮框和按键提示。
// 配色只定种子色（纸、墨、宣传片的 Clawd 橙、教程的青绿），其余都用 color-mix 推导。
import { CLAWD_COLOR } from './clawd.jsx';

export const PAPER = '#F3EEE4';
export const INK = '#2B2621';
export const ACCENT = CLAWD_COLOR;
// 教程的强调色：避开酒馆默认的橙色，高亮框压在界面上才看得清
export const GUIDE = '#3C9483';
export const mix = (a, b, pct) => `color-mix(in oklab, ${a} ${pct}%, ${b})`;
const ACCENT_TEXT = mix(ACCENT, INK, 78);
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';

/** 世界最底层的纸面：点阵随镜头移动，平移时能看出在动。 */
export function Paper() {
  return (
    <div
      style={{
        position: 'absolute',
        left: -6000,
        top: -4000,
        width: 18000,
        height: 12000,
        background: `radial-gradient(circle, ${mix(INK, PAPER, 13)} 1.6px, transparent 2px) 0 0 / 44px 44px, ${PAPER}`,
      }}
    />
  );
}

/** 宣传片字幕：底部居中一条，功能名 + 一句结果。visible 为 0–1。 */
export function Caption({ name, text, visible }) {
  if (visible <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 52, display: 'flex', justifyContent: 'center', opacity: visible, transform: `translateY(${(1 - visible) * 14}px)` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          padding: '14px 34px',
          borderRadius: 999,
          background: mix(PAPER, '#ffffff', 70),
          border: `1.5px solid ${mix(INK, PAPER, 12)}`,
          boxShadow: `0 10px 30px ${mix(INK, 'transparent', 14)}`,
          fontFamily: FONT,
          fontSize: 34,
          color: INK,
          whiteSpace: 'nowrap',
        }}
      >
        <strong style={{ color: ACCENT_TEXT, fontWeight: 750 }}>{name}</strong>
        <span style={{ width: 6, height: 6, borderRadius: 3, background: mix(INK, PAPER, 35) }} />
        <span>{text}</span>
      </div>
    </div>
  );
}

/** 教程字幕：底部居中一条，步骤号 + 功能名 + 一句说明。visible 为 0–1。 */
export function StepCaption({ step, name, text, visible }) {
  if (visible <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 40, display: 'flex', justifyContent: 'center', opacity: visible, transform: `translateY(${(1 - visible) * 14}px)` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          height: 84,
          padding: '0 38px 0 16px',
          borderRadius: 42,
          background: mix(PAPER, '#ffffff', 60),
          border: `1.5px solid ${mix(INK, PAPER, 14)}`,
          boxShadow: `0 12px 34px ${mix(INK, 'transparent', 22)}`,
          fontFamily: FONT,
          fontSize: 32,
          color: INK,
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ width: 54, height: 54, borderRadius: 27, display: 'grid', placeItems: 'center', background: GUIDE, color: PAPER, fontSize: 30, fontWeight: 750 }}>{step}</span>
        <strong style={{ fontWeight: 750 }}>{name}</strong>
        <span style={{ color: mix(INK, PAPER, 78) }}>{text}</span>
      </div>
    </div>
  );
}

/** 鼠标箭头；press 为 0–1 的按下程度。 */
export function Cursor({ x, y, press = 0, opacity = 1 }) {
  return (
    <svg
      width="30"
      height="40"
      viewBox="-1 -1 22 30"
      style={{ position: 'absolute', left: x - 2, top: y - 2, opacity, transformOrigin: '2px 2px', transform: `scale(${1 - press * 0.14})`, filter: 'drop-shadow(0 3px 4px rgb(0 0 0 / 0.35))' }}
      aria-hidden="true"
    >
      <path d="M0 0 L0 21 L5 16.5 L8.6 25 L12 23.6 L8.5 15.2 L15 15.2 Z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** 点击波纹：p 为 0–1。 */
export function Ripple({ x, y, p }) {
  if (p <= 0 || p >= 1) return null;
  const r = 10 + 34 * p;
  return (
    <div
      style={{
        position: 'absolute',
        left: x - r,
        top: y - r,
        width: r * 2,
        height: r * 2,
        borderRadius: '50%',
        border: `3px solid ${GUIDE}`,
        background: mix(GUIDE, 'transparent', 18),
        opacity: 1 - p,
      }}
    />
  );
}

/** 高亮框：围住目标，轻轻呼吸。rect 为 {x, y, w, h}，visible 为 0–1，pulse 为 0–1 的相位。 */
export function Ring({ rect, visible, pulse = 0 }) {
  if (!rect || visible <= 0) return null;
  const pad = 7 + Math.sin(pulse * Math.PI * 2) * 2;
  return (
    <div
      style={{
        position: 'absolute',
        left: rect.x - pad,
        top: rect.y - pad,
        width: rect.w + pad * 2,
        height: rect.h + pad * 2,
        borderRadius: 12,
        border: `3px solid ${GUIDE}`,
        boxShadow: `0 0 0 6px ${mix(GUIDE, 'transparent', 22)}, 0 0 24px ${mix(GUIDE, 'transparent', 45)}`,
        opacity: visible,
        transform: `scale(${1.08 - 0.08 * visible})`,
        pointerEvents: 'none',
      }}
    />
  );
}

/** 按键提示，如 ⌘V。 */
export function Keycap({ x, y, label, visible }) {
  if (visible <= 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        padding: '6px 14px',
        borderRadius: 10,
        background: mix(PAPER, '#ffffff', 50),
        border: `1.5px solid ${mix(INK, PAPER, 25)}`,
        boxShadow: `0 4px 0 ${mix(INK, PAPER, 25)}`,
        fontFamily: FONT,
        fontSize: 22,
        fontWeight: 700,
        whiteSpace: 'nowrap',
        color: INK,
        opacity: visible,
        transform: `translateY(${(1 - visible) * -8}px)`,
      }}
    >
      {label}
    </div>
  );
}
