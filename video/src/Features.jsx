// 全功能讲解：按面板的各页分章，逐个演示 GVU 的功能。画面取自真实酒馆的截图，手机端一章单独展示手机尺寸的截图。
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from 'remotion';
import capture from './capture/features.json';
import { CHAPTERS, FEATURES, PHONES } from './timeline-features.js';
import { easeOutBack, presence, sinceBeat, span } from './lib/motion.js';
import { Finale, TitleCard } from './ui/cards.jsx';
import { GUIDE, INK, PAPER, StepCaption, mix } from './ui/overlay.jsx';
import { createPlayer } from './ui/player.jsx';

const { at: A } = FEATURES;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
const PHONE = { w: 362, h: 783 }; // 与手机截图同比例

const Player = createPlayer(FEATURES, capture, 'features');

/** 章节卡：纸面半盖住窗口，序号、章名和一句说明；镜头在它下面移到下一处。 */
function ChapterCard({ f, index }) {
  const visible = presence(f, A.cards[index], A.cards[index] + 4, 10);
  if (visible <= 0) return null;
  const { name, text } = CHAPTERS[index];
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', 94), opacity: visible, display: 'grid', placeItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 44, fontFamily: FONT, color: INK, transform: `translateY(${(1 - visible) * 20}px)` }}>
        <span style={{ width: 128, height: 128, borderRadius: 64, display: 'grid', placeItems: 'center', background: GUIDE, color: PAPER, fontSize: 68, fontWeight: 800 }}>{index + 1}</span>
        <div>
          <div style={{ fontSize: 88, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.15 }}>{name}</div>
          <div style={{ marginTop: 6, fontSize: 36, color: mix(INK, PAPER, 65) }}>{text}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** 手机端：纸面盖住窗口，三台手机依次升起。 */
function Phones({ f }) {
  const visible = presence(f, A.phones[0] - 1, A.phonesOut, 10);
  if (visible <= 0) return null;
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', Math.round(100 * visible)), flexDirection: 'row', justifyContent: 'center', gap: 90, paddingTop: 66 }}>
      {PHONES.map((id, i) => {
        const p = sinceBeat(f, A.phones[i], 14);
        return (
          <div key={id} style={{ height: PHONE.h + 28, padding: 14, borderRadius: 58, background: INK, boxShadow: `0 30px 60px ${mix(INK, 'transparent', 30)}`, opacity: Math.min(p * 2, visible), transform: `translateY(${(1 - easeOutBack(p)) * 90}px)` }}>
            <Img src={staticFile(`capture/features/${id}.webp`)} style={{ width: PHONE.w, height: PHONE.h, borderRadius: 44, display: 'block' }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

export function Features() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden' }}>
      <Audio src={staticFile('features.wav')} />
      <Player f={f} />
      <Phones f={f} />
      {CHAPTERS.map((chapter, index) => (
        <ChapterCard key={chapter.name} f={f} index={index} />
      ))}
      <TitleCard visible={presence(f, A.titleIn, A.titleOut, 10)} name="全功能讲解" text="面板每一页的用途和用法" />
      <Finale f={f} video={FEATURES} items={CHAPTERS.map(chapter => chapter.name)} />
      {FEATURES.shots.map(shot => shot.caption && <StepCaption key={shot.id} step={shot.chapter} name={shot.caption[0]} text={shot.caption[1]} visible={span(f, shot.from, shot.to)} />)}
    </AbsoluteFill>
  );
}
