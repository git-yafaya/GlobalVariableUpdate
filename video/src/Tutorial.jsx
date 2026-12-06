// 使用教程（约 2 分钟）：在一个酒馆窗口里走完五步——安装脚本、导入 GVU 包、挂上世界书、开始聊天、查看与修改。
// Clawd 站在左下角举着步骤牌，用气泡说明每个镜头；光标的点击位置取自界面元素的实际位置（探针在首帧量出）。
import { useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion';
import { BEAT, STEPS, TUTORIAL, frameOf } from './timeline.js';
import { cameraAt, clamp01, easeInOut, easeOutBack, hopLift, landSquash, lerp, presence, progress, sinceBeat, span, typedCount, within, worldTransform } from './lib/motion.js';
import * as sim from './lib/sim.js';
import { Clawd } from './ui/clawd.jsx';
import { EditFooter, EmptyData, EmptyPackages, FloorBadge, GvuPanel, GvuStyle, Installed, MaintenanceMenu, Modes, PackageActions, Result, ResultFooter, Review, ReviewFooter, Toast, TripEdit, TripView } from './ui/gvu.jsx';
import { ACCENT, Bubble, Cursor, INK, Keycap, PAPER, Paper, Ring, Ripple, mix } from './ui/overlay.jsx';
import { APP_H, APP_W, BrowserWindow, TavernApp } from './ui/tavern.jsx';

const { at: A, window: WIN } = TUTORIAL;
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
const THEME = 'fig'; // 面板默认跟随酒馆：深色界面下为“暮色无花果”
const PANEL_POS = { x: (APP_W - 1000) / 2, y: (APP_H - 720) / 2 };
const IMPORT_TOTAL = 3; // 1 本世界书 + 2 条正则，与 PACKAGE_ITEMS 一致
const INSTALL_CODE = `try {
  await import('https://cdn.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
} catch {
  await import('https://testingcf.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
}`;
const TIME = '2026年12月6日 14:03';
/** 不在酒馆界面里的目标（应用坐标）：窗口右侧桌面上的包文件。 */
const DESK_FILE = { x: 1650, y: 360, w: 96, h: 118 };
const STATIC_TARGETS = { 'desk.file': DESK_FILE };

const reached = (f, beat) => f >= frameOf(beat);

/** 帧 f 时界面的全部状态（纯函数）：可见画面和定位用的探针都由它生成。 */
function appState(f) {
  const extP = presence(f, A.extOpen, A.extClose, 6);
  const editorP = presence(f, A.editorOpen, A.editorClose, 6);
  const wiP = presence(f, A.wiOpen, A.wiClose, 6);

  const scripts = [{ name: '表情包浮窗', enabled: true }];
  if (reached(f, A.editorClose)) scripts.push({ name: 'GVU', enabled: reached(f, A.enable), p: sinceBeat(f, A.editorClose, 8), target: 'script.gvu', toggleTarget: 'script.gvu.toggle' });

  const caretIn = reached(f, A.paste - 1) ? 'code' : reached(f, A.nameType[0] - 1) ? 'name' : null;
  const typedInput = sim.USER1.slice(0, typedCount(f, A.inputType, [...sim.USER1].length));

  const tavern = {
    topActive: extP > 0 && f < frameOf(A.extClose) ? 'ext' : wiP > 0 && f < frameOf(A.wiClose) ? 'wi' : null,
    messages: chatMessages(f),
    typing: within(f, A.send, A.reply[0]) ? `${sim.CHAR} 正在输入…` : null,
    scriptButtons: reached(f, A.enable) ? [{ label: 'GVU 面板', p: sinceBeat(f, A.enable, 8) }] : [],
    input: { text: reached(f, A.send) ? '' : typedInput, caret: within(f, A.inputType[0] - 1, A.send) },
    wand: presence(f, A.wandOpen, A.wandClose, 5),
    ext: extP > 0 ? { p: extP, thOpen: reached(f, A.thOpen), tab: reached(f, A.scriptTab) ? 'script' : 'render', scripts } : null,
    editor: editorP > 0 ? { p: editorP, name: 'GVU'.slice(0, typedCount(f, A.nameType, 3)), code: reached(f, A.paste) ? INSTALL_CODE : null, caretIn } : null,
    wi:
      wiP > 0
        ? {
            p: wiP,
            chips: reached(f, A.wiPick) ? [{ name: sim.BOOK_NAME, p: sinceBeat(f, A.wiPick, 8) }] : [],
            dropdown: presence(f, A.wiDropdown, A.wiPick, 4),
            hover: f >= frameOf(A.wiPick) - 10 ? sim.BOOK_NAME : null,
          }
        : null,
  };
  return { tavern, panel: panelState(f), toast: presence(f, A.saved, A.toastOff, 6) };
}

/** 状态栏各字段的高亮：在高亮框出现的同时亮起。 */
function statusFlash(f) {
  const flash = {};
  for (const [from, to, target] of TUTORIAL.rings) {
    if (!target.startsWith('status.')) continue;
    const key = target.slice('status.'.length);
    flash[key] = Math.max(flash[key] ?? 0, presence(f, from, to, 6));
  }
  return flash;
}

const PEEK_LINES = sim.updateBlock(sim.TRIP_ID, sim.REPLY1_PATCH);

/** 「自动更新」里把被隐藏的更新块展开给人看，再收起。 */
function peekBlock(f) {
  const collapse = Math.max(1 - sinceBeat(f, A.peek[0], 10), sinceBeat(f, A.peek[1], 12));
  return collapse < 1 ? { lines: PEEK_LINES, shown: PEEK_LINES.length, collapse } : null;
}

/** 聊天：开场白、玩家的消息、艾琳的回复（两个候选，可切换）。 */
function chatMessages(f) {
  const messages = [{ id: 0, who: 'char', name: sim.CHAR, text: sim.GREETING, time: '2026年12月6日 14:00' }];
  if (reached(f, A.send)) messages.push({ id: 1, who: 'user', name: sim.USER, text: sim.USER1, time: TIME });
  if (!reached(f, A.reply[0])) return messages;
  const second = within(f, A.swipeTo2, A.swipeTo1);
  const text = second ? sim.REPLY2 : sim.REPLY1;
  const shown = typedCount(f, second ? A.reply2 : A.reply, sim.visibleLength(text));
  const statusFrom = second ? A.status2 : reached(f, A.swipeTo1) ? A.swipeTo1 : A.status;
  const values = second ? sim.FLOOR2_SWIPE2 : reached(f, A.saved) ? sim.FLOOR2_EDITED : sim.FLOOR2;
  const status = reached(f, statusFrom) ? { values, flash: statusFlash(f), opacity: sinceBeat(f, statusFrom, 8) } : null;
  messages.push({ id: 2, who: 'char', name: sim.CHAR, text, shown, status, block: second ? null : peekBlock(f), time: TIME, swipe: { n: second ? 2 : 1, of: reached(f, A.swipeTo2) ? 2 : 1 } });
  return messages;
}

/** GVU 面板：第一次打开走导入流程，第二次查看并修改 trip。 */
function panelState(f) {
  const first = presence(f, A.panelOpen, A.panelClose, 6);
  if (first > 0) {
    const base = { open: first, page: 'package', ids: [], crumb: ['GVU 包'] };
    if (!reached(f, A.toPackage)) return { ...base, page: 'data', crumb: ['变量'], body: 'emptyData' };
    if (!reached(f, A.drag[1])) return { ...base, actions: 'package', body: 'emptyPackages', drop: within(f, A.drag[1] - 1, A.drag[1]) };
    if (!reached(f, A.importDone)) {
      const done = Math.min(IMPORT_TOTAL, 1 + Math.floor((f - frameOf(A.importClick)) / BEAT));
      return { ...base, crumb: ['GVU 包', '导入'], back: true, body: 'review', footer: 'review', progress: reached(f, A.importClick) ? { done, total: IMPORT_TOTAL } : null };
    }
    if (!reached(f, A.installed)) return { ...base, crumb: ['GVU 包', '导入'], back: true, body: 'result', footer: 'result' };
    return { ...base, actions: 'package', body: 'installed' };
  }
  const second = presence(f, A.panelOpen2, A.panelClose2, 6);
  if (second <= 0) return null;
  const editing = reached(f, A.editMode);
  const dirty = within(f, A.goldType[0], A.saved);
  const data = reached(f, A.saved) ? sim.FLOOR2_EDITED : sim.FLOOR2;
  const typed = String(sim.EDITED_GOLD).slice(0, typedCount(f, A.goldType, String(sim.EDITED_GOLD).length));
  return {
    open: second,
    page: 'data',
    ids: [sim.TRIP_ID],
    crumb: ['变量', sim.TRIP_ID],
    floor: 2,
    modes: { from: 'view', to: editing ? 'edit' : 'view', slide: editing ? sinceBeat(f, A.editMode, 8) : 1 },
    body: editing ? 'edit' : 'view',
    data,
    gold: dirty ? typed : String(data.金币),
    goldFocus: within(f, A.goldType[0] - 1, A.save),
    footer: dirty ? 'edit' : null,
    showDiff: reached(f, A.diff),
    busy: within(f, A.save, A.saved),
  };
}

const BODIES = {
  emptyData: () => <EmptyData />,
  emptyPackages: () => <EmptyPackages />,
  review: () => <Review />,
  result: () => <Result />,
  installed: () => <Installed />,
  view: panel => <TripView data={panel.data} />,
  edit: panel => <TripEdit data={panel.data} gold={panel.gold} goldFocus={panel.goldFocus} changed={panel.footer === 'edit'} />,
};
const FOOTERS = {
  review: panel => <ReviewFooter progress={panel.progress} />,
  result: () => <ResultFooter />,
  edit: panel => <EditFooter count={1} diff={[{ path: '/金币', from: sim.FLOOR2.金币, to: panel.gold }]} showDiff={panel.showDiff} busy={panel.busy} />,
};

function PanelView({ panel }) {
  const actions =
    panel.actions === 'package' ? (
      <PackageActions />
    ) : panel.modes ? (
      <>
        <Modes {...panel.modes} />
        <MaintenanceMenu />
      </>
    ) : null;
  return (
    <GvuPanel
      theme={THEME}
      open={panel.open}
      page={panel.page}
      ids={panel.ids}
      crumb={panel.crumb}
      back={panel.back}
      drop={panel.drop}
      badge={panel.floor ? <FloorBadge floor={panel.floor} /> : null}
      actions={actions}
      footer={panel.footer ? FOOTERS[panel.footer](panel) : null}
    >
      {BODIES[panel.body](panel)}
    </GvuPanel>
  );
}

/** 酒馆界面加上面的 GVU 面板和提示框。 */
function AppView({ state }) {
  return (
    <TavernApp {...state.tavern}>
      {state.panel && (
        <div style={{ position: 'absolute', inset: 0, background: `rgb(0 0 0 / ${0.38 * state.panel.open})` }}>
          <div style={{ position: 'absolute', left: PANEL_POS.x, top: PANEL_POS.y }}>
            <PanelView panel={state.panel} />
          </div>
        </div>
      )}
      <Toast theme={THEME} text={`已保存到第 2 楼`} p={state.toast} />
    </TavernApp>
  );
}

// ───────── 定位：在要用到的帧上量出各目标的位置 ─────────

/** 每次点击在点下前一帧量目标；拖动的终点同理；高亮框在出现后 8 帧量（等它淡入、放大完）。 */
const clickStops = TUTORIAL.cursor.flatMap(event =>
  event.drag
    ? [
        { frame: frameOf(event.at), name: event.drag, measure: frameOf(event.at) - 1, drag: true },
        { frame: frameOf(event.until), name: event.to, measure: frameOf(event.until) - 1, drop: true },
      ]
    : [{ frame: frameOf(event.at), name: event.click, measure: frameOf(event.at) - 1 }],
);
const ringSpecs = TUTORIAL.rings.map(([from, to, name]) => ({ from, to, name, measure: frameOf(from) + 8 }));
const PROBE_FRAMES = [...new Set([...clickStops, ...ringSpecs].map(spec => spec.measure))];

/** 量好的位置：键为“帧|目标名”，值为应用坐标下的矩形。每个渲染页只量一次。 */
const measured = new Map();

function targetRect(name, frame) {
  return STATIC_TARGETS[name] ?? measured.get(`${frame}|${name}`) ?? null;
}
const center = rect => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

/** 探针：把要用到的各帧界面隐藏着摆出来，量完所有 data-target 的位置后移除。 */
function Probe() {
  const ref = useRef(null);
  const [done, setDone] = useState(measured.size > 0);
  useLayoutEffect(() => {
    if (done) return;
    const root = ref.current;
    const base = root.getBoundingClientRect();
    const scale = base.width / root.offsetWidth;
    for (const layer of root.children) {
      for (const element of layer.querySelectorAll('[data-target]')) {
        const r = element.getBoundingClientRect();
        measured.set(`${layer.dataset.frame}|${element.dataset.target}`, { x: (r.left - base.left) / scale, y: (r.top - base.top) / scale, w: r.width / scale, h: r.height / scale });
      }
    }
    setDone(true);
  }, [done]);
  if (done) return null;
  return (
    <div ref={ref} style={{ position: 'absolute', left: 0, top: 0, width: APP_W, height: APP_H, visibility: 'hidden' }}>
      {PROBE_FRAMES.map(frame => (
        <div key={frame} data-frame={frame} style={{ position: 'absolute', inset: 0 }}>
          <AppView state={appState(frame)} />
        </div>
      ))}
    </div>
  );
}

// ───────── 光标 ─────────

const CURSOR_HOME = { x: 1250, y: 640 };
const MOVE_FRAMES = 22;
const ARRIVE_EARLY = 3;

/** 光标位置、按下程度和透明度：在相邻两次点击之间缓动移动，略带弧度。 */
function cursorAt(f) {
  const points = clickStops.map(stop => {
    const rect = targetRect(stop.name, stop.measure);
    return rect && { ...stop, ...center(rect) };
  });
  if (points.some(point => !point)) return null;
  const first = points[0];
  const last = points.at(-1);
  const opacity = Math.min(progress(f, first.frame - MOVE_FRAMES - 12, 10), 1 - progress(f, last.frame + BEAT * 2, 10));
  let from = { ...CURSOR_HOME, frame: -Infinity };
  for (const to of points) {
    if (f < to.frame) {
      const dragging = from.drag && to.drop;
      const start = dragging ? from.frame + 3 : Math.max(from.frame + 4, to.frame - Math.min(MOVE_FRAMES, to.frame - from.frame - 7));
      const end = dragging ? to.frame - 2 : to.frame - ARRIVE_EARLY;
      const e = easeInOut(clamp01((f - start) / (end - start)));
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const bend = Math.sin(Math.PI * e) * 0.08;
      return { x: lerp(from.x, to.x, e) - dy * bend, y: lerp(from.y, to.y, e) + dx * bend, press: dragging ? 1 : 0, opacity, dragging };
    }
    from = to;
  }
  return { x: last.x, y: last.y, press: 0, opacity, dragging: false };
}

/** 点下的瞬间：按下再弹起。 */
const pressAt = f => clickStops.reduce((max, stop) => Math.max(max, stop.drop ? 0 : 1 - Math.abs(f - stop.frame - 2) / 3), 0);

/** 窗口右侧桌面上的包文件：出现、被拖进面板、松手后缩进去。 */
function DeskFile({ f, cursor }) {
  const appear = sinceBeat(f, A.fileShow, 10);
  if (appear <= 0 || f >= frameOf(A.drag[1]) + 8) return null;
  const drop = progress(f, frameOf(A.drag[1]), 8);
  const following = cursor && f >= frameOf(A.drag[0]);
  const x = following ? cursor.x - DESK_FILE.w / 2 + 6 : DESK_FILE.x;
  const y = following ? cursor.y - DESK_FILE.h / 2 + 10 : DESK_FILE.y;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: DESK_FILE.w, opacity: appear * (1 - drop), transform: `scale(${easeOutBack(appear) * (1 - 0.5 * drop)}) rotate(${following ? -4 : 0}deg)`, fontFamily: FONT, textAlign: 'center' }}>
      <svg width={DESK_FILE.w} height={DESK_FILE.h - 22} viewBox="0 0 96 96" aria-hidden="true">
        <path d="M18 4h44l20 20v68H18z" fill="#fffdf8" stroke={mix(INK, PAPER, 30)} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M62 4v20h20" fill="none" stroke={mix(INK, PAPER, 30)} strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="28" y="46" width="44" height="22" rx="5" fill={ACCENT} />
        <text x="50" y="62" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff" fontFamily={FONT}>GVU</text>
      </svg>
      <div style={{ fontSize: 15, color: INK, whiteSpace: 'nowrap', marginLeft: -20, marginRight: -20 }}>{sim.BOOK_NAME}.json</div>
    </div>
  );
}

/** 世界里叠在酒馆窗口上的一层（应用坐标）：桌面文件、高亮框、点击波纹、光标、按键提示。 */
function Pointer({ f }) {
  const cursor = cursorAt(f);
  return (
    <div style={{ position: 'absolute', left: WIN.x, top: WIN.y + WIN.bar }}>
      <DeskFile f={f} cursor={cursor} />
      {ringSpecs.map(spec => (
        <Ring key={`${spec.from}${spec.name}`} rect={targetRect(spec.name, spec.measure)} visible={presence(f, spec.from, spec.to, 6)} pulse={(f - frameOf(spec.from)) / 30} />
      ))}
      {clickStops.map(stop => {
        if (stop.drag || stop.drop) return null;
        const rect = targetRect(stop.name, stop.measure);
        return rect && <Ripple key={`${stop.frame}${stop.name}`} {...center(rect)} p={progress(f, stop.frame, 14)} />;
      })}
      {cursor && <Cursor x={cursor.x} y={cursor.y} press={Math.max(cursor.press, pressAt(f))} opacity={cursor.opacity} />}
      {cursor && <Keycap x={cursor.x + 26} y={cursor.y + 30} label="⌘ V" visible={presence(f, A.paste, A.paste + 2, 5)} />}
    </div>
  );
}

// ───────── Clawd 向导、标题和结尾 ─────────

const stepShots = TUTORIAL.shots.filter((shot, i, all) => shot.step && shot.step !== all[i - 1]?.step);
const shotAt = f => TUTORIAL.shots.find(shot => f < frameOf(shot.to)) ?? TUTORIAL.shots.at(-1);

/** 左下角的 Clawd：开场走进来，每到新的一步跳一下并换牌子，结尾欢呼。 */
function Guide({ f }) {
  const shot = shotAt(f);
  const enter = clamp01(f / frameOf(4));
  const walking = enter < 1;
  const hops = [...stepShots.map(s => s.from), ...A.finaleHops];
  const lift = hopLift(f, hops, 50);
  const step = Math.floor(f / (BEAT / 4)) % 2 === 0 ? 'stepA' : 'stepB';
  const ending = shot.id === 'outro';
  const arms = shot.step ? 'hold' : ending ? (Math.floor(f / (BEAT / 2)) % 2 ? 'cheer' : 'rest') : Math.floor(f / (BEAT / 2)) % 2 ? 'wave' : 'rest';
  return (
    <div style={{ position: 'absolute', left: lerp(-140, 130, enter), top: 1046 - lift - (walking ? Math.abs(Math.sin((f / (BEAT / 2)) * Math.PI)) * 4 : 0) }}>
      <Clawd size={160} arms={arms} legs={walking ? step : lift > 0 ? 'stepB' : 'stand'} blink={f % 84 > 80} squash={landSquash(f, hops)} sign={shot.step ? { text: String(shot.step) } : null} />
    </div>
  );
}

function IntroTitle({ f }) {
  const p = presence(f, A.titleIn, A.titleOut, 10);
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 360, display: 'flex', justifyContent: 'center', opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>
      <div style={{ padding: '34px 64px', borderRadius: 30, background: mix(PAPER, '#ffffff', 40), border: `1.5px solid ${mix(INK, PAPER, 14)}`, boxShadow: `0 24px 60px ${mix(INK, 'transparent', 20)}`, fontFamily: FONT, color: INK, textAlign: 'center' }}>
        <div style={{ fontSize: 84, fontWeight: 800 }}>
          GVU <span style={{ color: ACCENT }}>使用教程</span>
        </div>
        <div style={{ marginTop: 8, fontSize: 36, color: mix(INK, PAPER, 65) }}>从安装到修改变量，五步上手</div>
      </div>
    </div>
  );
}

/** 结尾：纸面盖上来，五步清单逐条打勾，最后是项目名。 */
function Finale({ f }) {
  const outro = TUTORIAL.shots.at(-1);
  const wash = sinceBeat(f, outro.from + 1, 20);
  if (wash <= 0) return null;
  const card = sinceBeat(f, A.checklistIn, 12);
  return (
    <AbsoluteFill style={{ background: mix(PAPER, 'transparent', Math.round(100 * wash)), display: 'flex', alignItems: 'center', justifyContent: 'center', paddingBottom: 120 }}>
      <div style={{ width: 620, fontFamily: FONT, color: INK, opacity: card, transform: `translateY(${(1 - card) * 24}px)` }}>
        <div style={{ fontSize: 30, color: mix(INK, PAPER, 60), marginBottom: 18 }}>五步完成</div>
        {STEPS.map((name, i) => {
          const tick = sinceBeat(f, A.checklist[i], 10);
          return (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 24, height: 84, borderBottom: `1.5px solid ${mix(INK, PAPER, 10)}` }}>
              <span style={{ width: 50, height: 50, borderRadius: 25, display: 'grid', placeItems: 'center', background: tick > 0 ? ACCENT : 'transparent', border: `2.5px solid ${tick > 0 ? ACCENT : mix(INK, PAPER, 30)}`, color: '#fff', fontSize: 28, fontWeight: 800, transform: `scale(${tick > 0 ? easeOutBack(tick) : 1})` }}>
                {tick > 0 ? '✓' : i + 1}
              </span>
              <span style={{ fontSize: 46, fontWeight: 650, opacity: tick > 0 ? 1 : 0.45 }}>{name}</span>
            </div>
          );
        })}
        <div style={{ marginTop: 44, fontSize: 76, fontWeight: 800, letterSpacing: '-0.02em', opacity: sinceBeat(f, A.finale, 12) }}>
          Global<span style={{ color: ACCENT }}>Var</span>Update
        </div>
      </div>
    </AbsoluteFill>
  );
}

export function Tutorial() {
  const f = useCurrentFrame();
  const cam = cameraAt(f, TUTORIAL.camera);
  const state = appState(f);
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: 'hidden' }}>
      <GvuStyle />
      <Audio src={staticFile('tutorial.wav')} />
      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: worldTransform(cam) }}>
        <Paper />
        <div style={{ position: 'absolute', left: WIN.x, top: WIN.y }}>
          <BrowserWindow>
            <AppView state={state} />
            <Probe />
          </BrowserWindow>
        </div>
        <Pointer f={f} />
      </div>
      <IntroTitle f={f} />
      <Finale f={f} />
      {TUTORIAL.shots.map(shot => (shot.caption ? <Bubble key={shot.id} name={shot.caption[0]} text={shot.caption[1]} visible={span(f, shot.from, shot.to)} /> : null))}
      <Guide f={f} />
    </AbsoluteFill>
  );
}
