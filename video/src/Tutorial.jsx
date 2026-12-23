// 新手教程（约 1 分 48 秒）：在一个酒馆窗口里走完五步——安装脚本、导入 GVU 包、开启世界书、开始聊天、查看与修改。
// 窗口里的画面全部是真实酒馆的截图（capture/ 逐步操作时截下），光标和高亮框的位置也取自截图时记下的坐标。
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import capture from './capture/tutorial.json';
import { STEPS, TUTORIAL, frameOf } from './timeline.js';
import { easeOutBack, presence, progress, sinceBeat, span } from './lib/motion.js';
import { BOOK_NAME } from './lib/sim.js';
import { Finale, TitleCard } from './ui/cards.jsx';
import { GUIDE, INK, Keycap, PAPER, StepCaption, mix } from './ui/overlay.jsx';
import { createPlayer } from './ui/player.jsx';

const { at: A } = TUTORIAL;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
/** 包文件放在窗口右侧的桌面上（以窗口内容左上角为原点）。 */
const DESK_FILE = { x: 1632, y: 360, w: 96, h: 118 };
const Player = createPlayer(TUTORIAL, capture, 'tutorial', DESK_FILE);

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

export function Tutorial() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden' }}>
      <Audio src={staticFile('tutorial.wav')} />
      <Player
        f={f}
        under={cursor => <DeskFile f={f} cursor={cursor} />}
        over={cursor => <Keycap x={cursor.x + 26} y={cursor.y + 30} label="⌘ V / Ctrl V" visible={presence(f, A.paste, A.paste + 2, 5)} />}
      />
      <TitleCard visible={presence(f, A.titleIn, A.titleOut, 10)} name="新手教程" text="从安装脚本到修改变量，一共五步" />
      <Finale f={f} video={TUTORIAL} items={STEPS} />
      {TUTORIAL.shots.map(shot => shot.caption && <StepCaption key={shot.id} step={shot.step} name={shot.caption[0]} text={shot.caption[1]} visible={span(f, shot.from, shot.to)} />)}
    </AbsoluteFill>
  );
}
