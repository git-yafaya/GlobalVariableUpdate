// 新手教程（约 1 分 48 秒）：在一个酒馆窗口里走完五步——安装脚本、导入 GVU 包、开启世界书、开始聊天、查看与修改。
// 窗口里的画面全部是真实酒馆的截图（capture/ 逐步操作时截下），光标和高亮框的位置也取自截图时记下的坐标。
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from 'remotion';
import capture from './capture.json';
import { BEAT, STEPS, TUTORIAL, frameOf } from './timeline.js';
import { cameraAt, clamp01, easeInOut, easeOutBack, lerp, presence, progress, sinceBeat, span, worldTransform } from './lib/motion.js';
import { cursorStops, screenAt, targetRect } from './lib/screen.js';
import { BOOK_NAME } from './lib/sim.js';
import { Cursor, GUIDE, INK, Keycap, PAPER, Paper, Ring, Ripple, StepCaption, mix } from './ui/overlay.jsx';
import { APP_H, APP_W, BrowserWindow } from './ui/tavern.jsx';

const { at: A, window: WIN } = TUTORIAL;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
/** 包文件放在窗口右侧的桌面上（以窗口内容左上角为原点）。 */
const DESK_FILE = { x: 1632, y: 360, w: 96, h: 118 };
const STOPS = cursorStops(TUTORIAL, capture, DESK_FILE);

/** 窗口里的截图：上一张垫底，当前一张淡入。 */
function Screen({ f }) {
  const { current, previous, fade } = screenAt(f);
  return [previous, current].map(
    (id, i) => id && <Img key={id} src={staticFile(`capture/${id}.webp`)} style={{ position: 'absolute', inset: 0, width: APP_W, height: APP_H, opacity: i ? fade : 1 }} />,
  );
}

// ───────── 光标 ─────────

const CURSOR_HOME = { x: 1450, y: 620 };
const MOVE_FRAMES = 22;
const ARRIVE_EARLY = 9; // 比点下早到，留出悬停的画面

/** 光标位置和透明度：在相邻两次点击之间缓动移动，略带弧度；拖动时一直按住。 */
function cursorAt(f) {
  const first = STOPS[0];
  const last = STOPS.at(-1);
  const opacity = Math.min(progress(f, first.frame - MOVE_FRAMES - 12, 10), 1 - progress(f, last.frame + BEAT * 2, 10));
  let from = { ...CURSOR_HOME, frame: -Infinity };
  for (const to of STOPS) {
    if (f < to.frame) {
      const dragging = from.kind === 'drag';
      const end = to.frame - (dragging ? 2 : ARRIVE_EARLY);
      const start = dragging ? from.frame + 3 : Math.max(from.frame + 4, end - MOVE_FRAMES);
      const e = easeInOut(clamp01((f - start) / Math.max(1, end - start)));
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const bend = Math.sin(Math.PI * e) * 0.08;
      return { x: lerp(from.x, to.x, e) - dy * bend, y: lerp(from.y, to.y, e) + dx * bend, press: dragging ? 1 : 0, opacity };
    }
    from = to;
  }
  return { x: last.x, y: last.y, press: 0, opacity };
}

/** 点下的瞬间：按下再弹起。 */
const pressAt = f => STOPS.reduce((max, stop) => Math.max(max, stop.kind === 'drop' ? 0 : 1 - Math.abs(f - stop.frame - 2) / 3), 0);

/** 桌面上的包文件：出现、被拖进面板、松手后缩进去。 */
function DeskFile({ f, cursor }) {
  const appear = sinceBeat(f, A.fileShow, 10);
  if (appear <= 0 || f >= frameOf(A.drag[1]) + 8) return null;
  const drop = progress(f, frameOf(A.drag[1]), 8);
  const following = f >= frameOf(A.drag[0]);
  const x = following ? cursor.x - DESK_FILE.w / 2 + 6 : DESK_FILE.x;
  const y = following ? cursor.y - DESK_FILE.h / 2 + 10 : DESK_FILE.y;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: DESK_FILE.w, opacity: appear * (1 - drop), transform: `scale(${easeOutBack(appear) * (1 - 0.5 * drop)}) rotate(${following ? -4 : 0}deg)`, fontFamily: FONT, textAlign: 'center' }}>
      <svg width={DESK_FILE.w} height={DESK_FILE.h - 22} viewBox="0 0 96 96" aria-hidden="true">
        <path d="M18 4h44l20 20v68H18z" fill="#fffdf8" stroke={mix(INK, PAPER, 30)} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M62 4v20h20" fill="none" stroke={mix(INK, PAPER, 30)} strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="26" y="46" width="48" height="22" rx="5" fill={GUIDE} />
        <text x="50" y="62" textAnchor="middle" fontSize="14" fontWeight="800" fill={PAPER} fontFamily={FONT}>GVU</text>
      </svg>
      {/* 拖进深色面板后文字压在深底上，给它垫一层纸色 */}
      <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: 5, background: PAPER, fontSize: 14, color: INK, whiteSpace: 'nowrap', margin: '0 -20px' }}>{BOOK_NAME}.json</span>
    </div>
  );
}

/** 叠在窗口上的一层（以窗口内容左上角为原点）：包文件、高亮框、点击波纹、光标、按键提示。 */
function Pointer({ f }) {
  const cursor = cursorAt(f);
  return (
    <div style={{ position: 'absolute', left: WIN.x, top: WIN.y + WIN.bar }}>
      {TUTORIAL.rings.map(([from, to, name]) => (
        <Ring key={`${from}${name}`} rect={targetRect(capture, name)} visible={presence(f, from, to, 6)} pulse={(f - frameOf(from)) / 30} />
      ))}
      <DeskFile f={f} cursor={cursor} />
      {STOPS.map(stop => stop.kind === 'tap' && <Ripple key={stop.frame} x={stop.x} y={stop.y} p={progress(f, stop.frame, 14)} />)}
      <Cursor x={cursor.x} y={cursor.y} press={Math.max(cursor.press, pressAt(f))} opacity={cursor.opacity} />
      <Keycap x={cursor.x + 26} y={cursor.y + 30} label="⌘ V / Ctrl V" visible={presence(f, A.paste, A.paste + 2, 5)} />
    </div>
  );
}

// ───────── 标题和结尾 ─────────

function IntroTitle({ f }) {
  const p = presence(f, A.titleIn, A.titleOut, 10);
  if (p <= 0) return null;
  return (
    <AbsoluteFill style={{ display: 'grid', placeItems: 'center', opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>
      <div style={{ padding: '40px 76px 44px', borderRadius: 30, background: mix(PAPER, '#ffffff', 60), border: `1.5px solid ${mix(INK, PAPER, 14)}`, boxShadow: `0 24px 60px ${mix(INK, 'transparent', 30)}`, fontFamily: FONT, color: INK, textAlign: 'center' }}>
        <div style={{ fontSize: 84, fontWeight: 800, letterSpacing: '-0.01em' }}>
          GVU <span style={{ color: GUIDE }}>新手教程</span>
        </div>
        <div style={{ marginTop: 10, fontSize: 34, color: mix(INK, PAPER, 65) }}>从安装脚本到修改变量，一共五步</div>
      </div>
    </AbsoluteFill>
  );
}

/** 结尾：纸面盖上来，五步清单逐条打勾，最后是项目名。 */
function Finale({ f }) {
  const wash = sinceBeat(f, TUTORIAL.shots.at(-1).from, 18);
  if (wash <= 0) return null;
  const card = sinceBeat(f, A.checklistIn, 12);
  const name = sinceBeat(f, A.finale, 12);
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', Math.round(100 * wash)), display: 'grid', placeItems: 'center' }}>
      <div style={{ width: 640, fontFamily: FONT, color: INK, opacity: card, transform: `translateY(${(1 - card) * 24}px)` }}>
        {STEPS.map((step, i) => {
          const tick = sinceBeat(f, A.checklist[i], 10);
          return (
            <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 26, height: 92, borderBottom: `1.5px solid ${mix(INK, PAPER, 10)}` }}>
              <span style={{ width: 52, height: 52, borderRadius: 26, display: 'grid', placeItems: 'center', background: tick > 0 ? GUIDE : 'transparent', border: `2.5px solid ${tick > 0 ? GUIDE : mix(INK, PAPER, 30)}`, color: tick > 0 ? PAPER : INK, fontSize: 28, fontWeight: 800, transform: `scale(${tick > 0 ? easeOutBack(tick) : 1})` }}>
                {tick > 0 ? '✓' : i + 1}
              </span>
              <span style={{ fontSize: 46, fontWeight: 650, opacity: 0.45 + 0.55 * tick }}>{step}</span>
            </div>
          );
        })}
        <div style={{ marginTop: 52, fontSize: 76, fontWeight: 800, letterSpacing: '-0.02em', opacity: name, transform: `translateY(${(1 - name) * 16}px)` }}>
          Global<span style={{ color: GUIDE }}>Var</span>Update
        </div>
      </div>
    </AbsoluteFill>
  );
}

export function Tutorial() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden' }}>
      <Audio src={staticFile('tutorial.wav')} />
      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: worldTransform(cameraAt(f, TUTORIAL.camera)) }}>
        <Paper />
        <div style={{ position: 'absolute', left: WIN.x, top: WIN.y }}>
          <BrowserWindow>
            <Screen f={f} />
          </BrowserWindow>
        </div>
        <Pointer f={f} />
      </div>
      <IntroTitle f={f} />
      <Finale f={f} />
      {TUTORIAL.shots.map(shot => shot.caption && <StepCaption key={shot.id} step={shot.step} name={shot.caption[0]} text={shot.caption[1]} visible={span(f, shot.from, shot.to)} />)}
    </AbsoluteFill>
  );
}
