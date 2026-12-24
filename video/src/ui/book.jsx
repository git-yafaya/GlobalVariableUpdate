// 世界书：宣传片里串起各个镜头的一本书，封面写书名。以书的中心为锚点，光晕强度由参数决定，不自带动画。
import { INK, PAPER, mix } from './overlay.jsx';

const COVER = '#3F6B5A';
const GLOW = '#ffd28c';
const W = 150;
const H = 200;

/** size 为封面宽度（像素）；glow 为光晕强度（0–1），发光时书页随之露出一点。 */
export function Book({ name, size = W, glow = 0 }) {
  const page = 7 + 5 * glow;
  return (
    <div style={{ position: 'absolute', width: W, height: H, left: -W / 2, top: -H / 2, transform: `scale(${size / W})`, fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif' }}>
      <div style={{ position: 'absolute', inset: -70, borderRadius: '50%', background: `radial-gradient(closest-side, ${mix(GLOW, 'transparent', 85)}, transparent)`, opacity: glow }} />
      {/* 封底、书页、封面依次错开，看得出厚度 */}
      <div style={{ position: 'absolute', inset: 0, transform: `translate(${page + 3}px, ${page + 2}px)`, borderRadius: '5px 11px 11px 5px', background: mix(COVER, INK, 72), boxShadow: `0 16px 30px ${mix(INK, 'transparent', 26)}` }} />
      <div style={{ position: 'absolute', inset: '3px 0', transform: `translate(${page}px, ${page}px)`, borderRadius: '3px 7px 7px 3px', background: `repeating-linear-gradient(90deg, ${PAPER} 0 2px, ${mix(INK, PAPER, 16)} 2px 3px)` }} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: '5px 11px 11px 5px', background: `linear-gradient(150deg, ${mix(PAPER, COVER, 14)}, ${COVER} 55%)`, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 15, background: mix(INK, 'transparent', 22) }} />
        <div style={{ position: 'absolute', left: 30, right: 15, top: 34, padding: '13px 0 12px', borderRadius: 5, background: PAPER, color: INK, textAlign: 'center' }}>
          <div style={{ fontSize: 22, lineHeight: 1.25, fontWeight: 760 }}>{name}</div>
          <div style={{ marginTop: 3, fontSize: 12, lineHeight: 1.25, color: mix(INK, PAPER, 62) }}>全局世界书</div>
        </div>
        <div style={{ position: 'absolute', left: 30, right: 15, bottom: 24, borderTop: `2px solid ${mix(PAPER, 'transparent', 45)}` }} />
        <div style={{ position: 'absolute', left: 30, right: 15, bottom: 17, borderTop: `1px solid ${mix(PAPER, 'transparent', 45)}` }} />
      </div>
    </div>
  );
}
