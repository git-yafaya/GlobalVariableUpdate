// 截屏视频的整屏卡片：片头标题和片尾清单，由新手教程和全功能讲解共用。
import { AbsoluteFill } from 'remotion';
import { easeOutBack, sinceBeat } from '../lib/motion.js';
import { GUIDE, INK, PAPER, mix } from './overlay.jsx';

const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

/** 片头标题；visible 为 0–1。 */
export function TitleCard({ visible, name, text }) {
  if (visible <= 0) return null;
  return (
    <AbsoluteFill style={{ display: 'grid', placeItems: 'center', opacity: visible, transform: `translateY(${(1 - visible) * 20}px)` }}>
      <div style={{ padding: '40px 76px 44px', borderRadius: 30, background: mix(PAPER, '#ffffff', 60), border: `1.5px solid ${mix(INK, PAPER, 14)}`, boxShadow: `0 24px 60px ${mix(INK, 'transparent', 30)}`, fontFamily: FONT, color: INK, textAlign: 'center' }}>
        <div style={{ fontSize: 84, fontWeight: 800, letterSpacing: '-0.01em' }}>
          GVU <span style={{ color: GUIDE }}>{name}</span>
        </div>
        <div style={{ marginTop: 10, fontSize: 34, color: mix(INK, PAPER, 65) }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
}

/** 结尾：纸面盖上来，清单逐条打勾，最后是项目名。超过五项时分两列，先左后右。 */
export function Finale({ f, video, items }) {
  const { at } = video;
  const wash = sinceBeat(f, video.shots.at(-1).from, 18);
  if (wash <= 0) return null;
  const card = sinceBeat(f, at.checklistIn, 12);
  const name = sinceBeat(f, at.finale, 12);
  const columns = items.length > 5 ? 2 : 1;
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', Math.round(100 * wash)), display: 'grid', placeItems: 'center' }}>
      <div style={{ width: columns * 640 - (columns - 1) * 140, fontFamily: FONT, color: INK, opacity: card, transform: `translateY(${(1 - card) * 24}px)` }}>
        <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: `repeat(${Math.ceil(items.length / columns)}, 92px)`, gridAutoColumns: '1fr', columnGap: 60 }}>
          {items.map((item, i) => {
            const tick = sinceBeat(f, at.checklist[i], 10);
            return (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 26, borderBottom: `1.5px solid ${mix(INK, PAPER, 10)}` }}>
                <span style={{ width: 52, height: 52, borderRadius: 26, display: 'grid', placeItems: 'center', background: tick > 0 ? GUIDE : 'transparent', border: `2.5px solid ${tick > 0 ? GUIDE : mix(INK, PAPER, 30)}`, color: tick > 0 ? PAPER : INK, fontSize: 28, fontWeight: 800, transform: `scale(${tick > 0 ? easeOutBack(tick) : 1})` }}>
                  {tick > 0 ? '✓' : i + 1}
                </span>
                <span style={{ fontSize: 46, fontWeight: 650, opacity: 0.45 + 0.55 * tick }}>{item}</span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 52, fontSize: 76, fontWeight: 800, letterSpacing: '-0.02em', opacity: name, transform: `translateY(${(1 - name) * 16}px)` }}>
          Global<span style={{ color: GUIDE }}>Var</span>Update
        </div>
      </div>
    </AbsoluteFill>
  );
}
