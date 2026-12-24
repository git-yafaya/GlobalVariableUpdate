// 宣传片（约 40 秒）：一本全局世界书滑过一张大纸，镜头跟着它依次经过标题、角色卡、聊天、楼层变量、GVU 面板，最后拉远收尾。
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import { BEAT, FPS, PROMO, frameOf } from './timeline.js';
import { cameraAt, countTo, easeOutBack, glide, progress, sinceBeat, span, typedCount, worldTransform } from './lib/motion.js';
import * as sim from './lib/sim.js';
import { Book } from './ui/book.jsx';
import { FloorBadge, GvuPanel, GvuStyle, MaintenanceMenu, Modes, ParseView, TripView, WorldbookActions, WorldbookView } from './ui/gvu.jsx';
import { Caption, GUIDE, INK, PAPER, Paper, mix } from './ui/overlay.jsx';
import { Avatar, BrowserWindow, TavernApp } from './ui/tavern.jsx';

const { at, world } = PROMO;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

/** 某拍附近的闪光：在拍上亮起，dur 帧内褪去。 */
const flashAt = (f, beat, dur = 12) => {
  const p = progress(f, frameOf(beat), dur);
  return p > 0 && p < 1 ? 1 - p : 0;
};

// ───────── 标题 ─────────

/** 标题从第一帧就在：播放前显示的就是第一帧。 */
function Title() {
  return (
    <div style={{ position: 'absolute', left: world.title.x - 700, top: world.title.y - 120, width: 1400, textAlign: 'center', fontFamily: FONT, color: INK }}>
      <div style={{ fontSize: 120, fontWeight: 800, letterSpacing: '-0.02em' }}>
        Global<span style={{ color: GUIDE }}>Var</span>Update
      </div>
      <div style={{ marginTop: 6, fontSize: 46, color: mix(INK, PAPER, 70), letterSpacing: '0.08em' }}>全局世界书变量更新</div>
    </div>
  );
}

// ───────── 角色卡 ─────────

const CARDS = [
  { name: '艾琳', role: '骑士 · 旅伴', place: '灰石镇', gold: sim.FLOOR4.金币, tone: ['#e9cdb9', '#c98b6b'] },
  { name: '小满', role: '咖啡店主', place: '云杉咖啡馆', gold: 12, tone: ['#f1dcb6', '#d9a35f'] },
  { name: '陆川', role: '侦探', place: '雾港码头', gold: 340, tone: ['#d6ddd3', '#7c8a7a'] },
];

/** 一张角色卡：头像、名字、MVU 标签；被世界书照到后多出 trip 标签和迷你状态栏。 */
function CharacterCard({ card, x, mvu, lit }) {
  return (
    <div style={{ position: 'absolute', left: x - 160, top: world.cards.y - 220, width: 320, height: 440, borderRadius: 22, background: mix(PAPER, '#ffffff', 40), border: `1.5px solid ${mix(INK, PAPER, 14)}`, boxShadow: `0 18px 40px ${mix(INK, 'transparent', 12)}`, overflow: 'hidden', fontFamily: FONT }}>
      <div style={{ height: 210, background: `linear-gradient(160deg, ${card.tone[0]}, ${card.tone[1]})`, display: 'grid', placeItems: 'center' }}>
        <Avatar name={card.name} size={124} />
      </div>
      <div style={{ padding: '16px 22px' }}>
        <div style={{ fontSize: 32, fontWeight: 750, color: INK }}>{card.name}</div>
        <div style={{ fontSize: 19, color: mix(INK, PAPER, 60) }}>{card.role}</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <span style={{ padding: '3px 10px', borderRadius: 7, fontSize: 16, fontFamily: 'ui-monospace, Menlo, monospace', background: mix(INK, PAPER, 8 + 14 * mvu), color: INK, transform: `scale(${1 + 0.08 * mvu})` }}>stat_data</span>
          {lit > 0 && (
            <span style={{ padding: '3px 10px', borderRadius: 7, fontSize: 16, fontFamily: 'ui-monospace, Menlo, monospace', background: mix(GUIDE, PAPER, 30), color: mix(GUIDE, INK, 55), opacity: lit, transform: `scale(${easeOutBack(lit)})` }}>{sim.TRIP_ID}</span>
          )}
        </div>
      </div>
      {lit > 0 && (
        <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14, display: 'flex', justifyContent: 'space-between', padding: '8px 14px', borderRadius: 12, background: '#2a2522', color: '#efe6da', fontSize: 17, opacity: lit, transform: `translateY(${(1 - lit) * 12}px)` }}>
          <span>{card.place}</span>
          <span style={{ color: '#f0b48a', fontVariantNumeric: 'tabular-nums' }}>金币 {card.gold}</span>
        </div>
      )}
    </div>
  );
}

/** 世界书照向角色卡的光束：从书的位置连到卡片底部。 */
function Beam({ from, to, p }) {
  if (p <= 0) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <div style={{ position: 'absolute', left: from.x, top: from.y, width: length * Math.min(1, p * 2), height: 10, borderRadius: 5, transformOrigin: '0 50%', transform: `rotate(${angle}deg) translateY(-5px)`, background: `linear-gradient(90deg, ${mix(GUIDE, 'transparent', 70)}, ${mix('#ffd28c', 'transparent', 80)})`, opacity: p < 0.5 ? 1 : 2 - p * 2, filter: 'blur(1px)' }} />
  );
}

// ───────── 聊天 ─────────

/** 宣传片里的聊天：第 4 楼的回复逐字出现，随后露出更新块，块收起后状态栏更新。 */
function Chat({ f }) {
  const replyLength = sim.visibleLength(sim.REPLY4);
  const shown = typedCount(f, [at.streamFrom, at.streamTo], replyLength);
  const blockLines = sim.updateBlock(sim.TRIP_ID, sim.REPLY4_PATCH);
  const blockShown = typedCount(f, [at.blockFrom, at.blockTo], blockLines.length);
  const collapse = sinceBeat(f, at.blockHide, 12);
  const settled = f >= frameOf(at.blockHide);
  const goldP = sinceBeat(f, at.blockHide, 20);
  const values = settled
    ? { ...sim.FLOOR4, 金币: countTo(sim.FLOOR2.金币, sim.FLOOR4.金币, goldP), 背包: f >= frameOf(at.bagPop) ? sim.FLOOR4.背包 : sim.FLOOR2.背包 }
    : sim.FLOOR2;
  const flash = settled ? { weather: flashAt(f, at.blockHide, 24), gold: flashAt(f, at.blockHide, 28), bag: flashAt(f, at.bagPop, 24) } : {};
  const messages = [
    { id: 1, who: 'user', name: sim.USER, text: sim.USER1, time: '2026年12月6日 14:02' },
    { id: 2, who: 'char', name: sim.CHAR, text: sim.REPLY1, time: '2026年12月6日 14:02' },
    { id: 3, who: 'user', name: sim.USER, text: sim.USER3, time: '2026年12月6日 14:05' },
    {
      id: 4,
      who: 'char',
      name: sim.CHAR,
      text: sim.REPLY4,
      shown: f < frameOf(at.streamFrom) ? 0 : shown,
      time: '2026年12月6日 14:05',
      block: f >= frameOf(at.blockFrom) && collapse < 1 ? { lines: blockLines, shown: blockShown, collapse } : null,
      status: settled ? { values, flash, opacity: sinceBeat(f, at.blockHide, 8) } : null,
    },
  ];
  const { x, y, scale } = world.chat;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transformOrigin: '0 0', transform: `scale(${scale})` }}>
      <BrowserWindow>
        <TavernApp messages={messages} scriptButtons={[{ label: 'GVU 面板', p: 1 }]} />
      </BrowserWindow>
    </div>
  );
}

// ───────── 楼层变量 ─────────

/** 楼层变量的三个根：stat_data 由 MVU 写，trip 由 GVU 写，gvu 是登记。两边同时写入、互不覆盖。 */
function Roots({ f }) {
  const write = f >= frameOf(at.bothWrite);
  const pulse = flashAt(f, at.bothWrite, 30);
  const rows = [
    { key: 'stat_data', who: 'MVU', desc: '艾琳的角色卡变量', value: `好感度 ${write ? sim.MVU_AFTER.好感度 : sim.MVU_BEFORE.好感度}`, tone: mix(INK, PAPER, 70) },
    { key: sim.TRIP_ID, who: 'GVU', desc: `${sim.BOOK_NAME}的变量`, value: `金币 ${write ? sim.FLOOR4.金币 : sim.FLOOR2.金币}`, tone: GUIDE },
    { key: 'gvu', who: '登记', desc: '哪些根属于 GVU', value: sim.TRIP_ID, tone: mix(INK, PAPER, 45) },
  ];
  return (
    <div style={{ position: 'absolute', left: world.roots.x, top: world.roots.y, width: 680, padding: '30px 34px', borderRadius: 26, background: mix(PAPER, '#ffffff', 45), border: `1.5px solid ${mix(INK, PAPER, 14)}`, boxShadow: `0 20px 50px ${mix(INK, 'transparent', 12)}`, fontFamily: FONT, color: INK }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, fontSize: 34, fontWeight: 760 }}>
        楼层变量
        <span style={{ fontSize: 22, fontWeight: 500, color: mix(INK, PAPER, 55) }}>第 4 楼</span>
      </div>
      <div style={{ position: 'relative', marginTop: 20, paddingLeft: 30 }}>
        <div style={{ position: 'absolute', left: 8, top: 0, bottom: 44, borderLeft: `2px solid ${mix(INK, PAPER, 22)}` }} />
        {rows.map((row, i) => {
          const p = sinceBeat(f, at.rootRows[i], 10);
          const lit = row.who !== '登记' ? pulse : 0;
          return (
            <div key={row.key} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, height: 88, opacity: p, transform: `translateX(${(1 - p) * -24}px)` }}>
              <div style={{ position: 'absolute', left: -22, top: 43, width: 18, borderTop: `2px solid ${mix(INK, PAPER, 22)}` }} />
              <span style={{ width: 58, textAlign: 'center', padding: '4px 0', borderRadius: 8, fontSize: 17, fontWeight: 700, color: row.who === 'GVU' ? '#fff' : INK, background: row.who === 'GVU' ? GUIDE : mix(INK, PAPER, 12) }}>{row.who}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 28, fontWeight: 700 }}>{row.key}</div>
                <div style={{ fontSize: 18, color: mix(INK, PAPER, 58) }}>{row.desc}</div>
              </div>
              <span style={{ padding: '8px 16px', borderRadius: 12, fontSize: 22, fontVariantNumeric: 'tabular-nums', background: lit ? mix(row.tone, PAPER, 20 + 50 * lit) : mix(INK, PAPER, 6), transform: `scale(${1 + 0.1 * lit})` }}>{row.value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ───────── 面板 ─────────

/** 当前画面与正在退出的画面：切换页面或主题时，新画面在 6 帧内盖过旧画面。 */
function panelViews(f) {
  const index = Math.max(0, at.views.findLastIndex(([beat]) => f >= frameOf(beat)));
  const p = progress(f, frameOf(at.views[index][0]), 6);
  return { current: at.views[index], previous: p < 1 && index > 0 ? at.views[index - 1] : null, p };
}

/** 各页的标题、操作和内容。 */
const PAGES = {
  data: () => ({
    crumb: ['变量', sim.TRIP_ID],
    badge: <FloorBadge floor={4} />,
    actions: (
      <>
        <Modes />
        <MaintenanceMenu />
      </>
    ),
    children: <TripView data={sim.FLOOR4} />,
  }),
  worldbook: f => ({
    crumb: ['世界书', sim.BOOK_NAME],
    actions: <WorldbookActions />,
    children: <WorldbookView books={[sim.BOOK_NAME, sim.OTHER_BOOK]} groups={sim.BOOK_GROUPS} on={sinceBeat(f, at.groupOn, 6)} />,
  }),
  parse: f => ({
    crumb: ['模型解析'],
    children: <ParseView api={sim.PARSE_API} model={sim.PARSE_API.model.slice(0, typedCount(f, [at.modelFrom, at.modelTo], sim.PARSE_API.model.length))} on={sinceBeat(f, at.parseOn, 6)} />,
  }),
};

function Panel({ f }) {
  const { current, previous, p } = panelViews(f);
  const view = ([, page, theme]) => <GvuPanel theme={theme} clock={f / FPS} page={page} ids={[sim.TRIP_ID]} {...PAGES[page](f)} />;
  return (
    <div style={{ position: 'absolute', left: world.panel.x, top: world.panel.y }}>
      {previous && view(previous)}
      <div style={{ position: 'absolute', opacity: previous ? p : 1 }}>{view(current)}</div>
    </div>
  );
}

// ───────── 世界书 ─────────

/** 串场的世界书：按时间表滑动，轻轻浮动，读写变量时发光；到面板后淡出。 */
function WorldBook({ f }) {
  const { x, y } = glide(f, PROMO.book);
  const gone = sinceBeat(f, at.views[0][0], BEAT);
  if (gone >= 1) return null;
  const glow = Math.max(sinceBeat(f, at.bookGlow, 10) * (1 - sinceBeat(f, at.drop, 10)), flashAt(f, at.blockHide, 24), flashAt(f, at.bothWrite, 24), ...at.beams.map(b => flashAt(f, b, 14)));
  return (
    <div style={{ position: 'absolute', left: x, top: y + Math.sin((f / (BEAT * 4)) * Math.PI) * 5, opacity: 1 - gone }}>
      <Book name={sim.BOOK_NAME} glow={glow} />
    </div>
  );
}

// ───────── 收尾 ─────────

function Outro({ f }) {
  const p = sinceBeat(f, at.outro, 24);
  if (p <= 0) return null;
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', Math.round(100 * p)) }}>
      <div style={{ position: 'absolute', left: 530, top: 540, opacity: p }}>
        <Book name={sim.BOOK_NAME} size={250} glow={Math.max(...at.outroGlow.map(b => flashAt(f, b, 24)))} />
      </div>
      <div style={{ position: 'absolute', left: 780, top: 400, fontFamily: FONT, color: INK, opacity: sinceBeat(f, at.outro + 1, 14), transform: `translateX(${(1 - sinceBeat(f, at.outro + 1, 14)) * 30}px)` }}>
        <div style={{ fontSize: 104, fontWeight: 800, letterSpacing: '-0.02em' }}>
          Global<span style={{ color: GUIDE }}>Var</span>Update
        </div>
        <div style={{ marginTop: 4, fontSize: 42, color: mix(INK, PAPER, 70), letterSpacing: '0.06em' }}>全局世界书变量更新</div>
        <div style={{ marginTop: 34, display: 'inline-block', padding: '10px 22px', borderRadius: 14, background: INK, color: PAPER, fontSize: 28 }}>酒馆助手脚本 · 一段代码安装</div>
      </div>
    </AbsoluteFill>
  );
}

export function Promo() {
  const f = useCurrentFrame();
  const cam = cameraAt(f, PROMO.camera);
  const shareFrom = PROMO.shots.find(s => s.id === 'share').from;
  const book = glide(f, PROMO.book);
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden' }}>
      <GvuStyle />
      <Audio src={staticFile('promo.wav')} />
      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: worldTransform(cam) }}>
        <Paper />
        <Title />
        {CARDS.map((card, i) => (
          <CharacterCard key={card.name} card={card} x={world.cards.xs[i]} mvu={flashAt(f, at.mvuFlash[i], 14)} lit={f >= frameOf(shareFrom) ? sinceBeat(f, at.beams[i], 10) : 0} />
        ))}
        {at.beams.map((beat, i) => (
          <Beam key={beat} from={{ x: book.x, y: book.y - 90 }} to={{ x: world.cards.xs[i], y: world.cards.y + 200 }} p={sinceBeat(f, beat, 14)} />
        ))}
        <Chat f={f} />
        <Roots f={f} />
        <Panel f={f} />
        <WorldBook f={f} />
      </div>
      {PROMO.shots.map(s =>
        s.caption ? <Caption key={s.id} name={s.caption[0]} text={s.caption[1]} visible={span(f, s.from, s.to)} /> : null,
      )}
      <Outro f={f} />
    </AbsoluteFill>
  );
}


