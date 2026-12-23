// 酒馆（SillyTavern 默认深色主题）和酒馆助手界面的简化重画：浏览器窗口、顶栏、聊天、输入框、魔法棒菜单、扩展与世界书抽屉、脚本编辑弹窗。
// 配色取自酒馆 style.css 的默认值；全部为无状态组件，状态由调用方按帧给出。
import { segments, cutSegments } from '../lib/sim.js';
import { Icon } from './icons.jsx';

export const APP_W = 1600;
export const APP_H = 900;
const CHROME_H = 36;

const ST = {
  body: 'rgb(220 220 210)',
  em: 'rgb(145 145 145)',
  quote: 'rgb(225 138 36)',
  tint: 'rgb(23 23 23 / 0.86)',
  line: 'rgb(255 255 255 / 0.09)',
  lineStrong: 'rgb(255 255 255 / 0.16)',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  font: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif',
};
const SHELD = { x: 400, w: 800 };
const TOP_H = 42;
const TOP_ICONS = ['sliders', 'plug', 'font', 'book', 'user', 'image', 'cubes', 'smile', 'card'];
const topIconX = index => 330 + index * 117.5;

/** 浏览器窗口：标题栏（红黄绿三个点、地址栏）加内容区。 */
export function BrowserWindow({ children, width = APP_W, height = APP_H, url = 'localhost:8000' }) {
  return (
    <div style={{ position: 'absolute', width, height: height + CHROME_H, borderRadius: 14, overflow: 'hidden', background: '#1f1f22', boxShadow: '0 30px 80px rgb(43 38 33 / 0.28), 0 0 0 1px rgb(43 38 33 / 0.18)' }}>
      <div style={{ height: CHROME_H, display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', background: '#2a2a2e', borderBottom: '1px solid #111' }}>
        {['#ff5f57', '#febc2e', '#28c840'].map(color => (
          <span key={color} style={{ width: 12, height: 12, borderRadius: 6, background: color }} />
        ))}
        <div style={{ margin: '0 auto', width: 420, height: 22, borderRadius: 7, background: '#1b1b1e', color: '#9a9aa0', fontFamily: ST.font, fontSize: 12.5, display: 'grid', placeItems: 'center' }}>{url}</div>
        <span style={{ width: 52 }} />
      </div>
      <div style={{ position: 'relative', width, height, overflow: 'hidden' }}>{children}</div>
    </div>
  );
}

/** 酒馆的背景图：暮色山景，偏暗。 */
function Backdrop() {
  return (
    <svg width={APP_W} height={APP_H} viewBox={`0 0 ${APP_W} ${APP_H}`} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b3244" />
          <stop offset="0.55" stopColor="#5b4f63" />
          <stop offset="1" stopColor="#a8785f" />
        </linearGradient>
        <radialGradient id="sun" cx="0.78" cy="0.62" r="0.3">
          <stop offset="0" stopColor="#f4c58e" stopOpacity="0.75" />
          <stop offset="1" stopColor="#f4c58e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={APP_W} height={APP_H} fill="url(#sky)" />
      <rect width={APP_W} height={APP_H} fill="url(#sun)" />
      <path d="M0 640 L180 560 L330 610 L520 500 L700 590 L880 520 L1080 600 L1280 510 L1460 580 L1600 540 L1600 900 L0 900 Z" fill="#3b3346" opacity="0.9" />
      <path d="M0 720 L220 660 L420 700 L640 640 L860 710 L1080 650 L1320 720 L1600 670 L1600 900 L0 900 Z" fill="#262231" />
      <rect width={APP_W} height={APP_H} fill="rgb(0 0 0 / 0.22)" />
    </svg>
  );
}

function TopBar() {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: APP_W, height: TOP_H, background: ST.tint, borderBottom: `1px solid ${ST.line}`, boxShadow: '0 2px 10px rgb(0 0 0 / 0.35)' }}>
      {TOP_ICONS.map((name, index) => (
        <div key={name} style={{ position: 'absolute', left: topIconX(index) - 18, top: 4, width: 36, height: 34, display: 'grid', placeItems: 'center', color: ST.body, opacity: 0.72 }}>
          <Icon name={name} size={21} stroke={1.9} className="" />
        </div>
      ))}
    </div>
  );
}

const AVATARS = {
  艾琳: ['#c98b6b', '#7a4a3a'],
  旅人: ['#6f86a6', '#3d4c66'],
  小满: ['#d9a35f', '#8a5a2b'],
  陆川: ['#7c8a7a', '#3e4a40'],
};

/** 角色头像：圆形渐变加名字首字。 */
export function Avatar({ name, size = 50 }) {
  const [a, b] = AVATARS[name] ?? ['#888', '#444'];
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', flex: 'none', background: `linear-gradient(145deg, ${a}, ${b})`, display: 'grid', placeItems: 'center', color: 'rgb(255 255 255 / 0.92)', fontFamily: ST.font, fontSize: size * 0.42, fontWeight: 700, boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.15)' }}>
      {name[0]}
    </div>
  );
}

/** 正文：*旁白* 灰色斜体，“引号”橙色；shown 为已出现的字数（逐字出现）。 */
function MesText({ text, shown = Infinity }) {
  const segs = cutSegments(segments(text), shown);
  return (
    <div style={{ fontSize: 16.5, lineHeight: 1.62, color: ST.body }}>
      {segs.map((seg, i) => {
        if (seg.kind === 'br') return <br key={i} />;
        if (seg.kind === 'em') return <em key={i} style={{ color: ST.em }}>{seg.text}</em>;
        if (seg.kind === 'q') return <q key={i} style={{ color: ST.quote, quotes: 'none' }}>{seg.text}</q>;
        return <span key={i}>{seg.text}</span>;
      })}
    </div>
  );
}

/**
 * 作者用正则做的状态栏（片中的示例样式）。values 为 trip 数据；flash 为各字段的高亮 0–1。
 */
function StatusBar({ values, flash = {}, opacity = 1 }) {
  const cells = [
    ['day', '天数', `第 ${values.行程.天数} 天`],
    ['weather', '天气', values.行程.天气],
    ['place', '地点', values.行程.地点],
    ['gold', '金币', String(values.金币)],
    ['bag', '背包', values.背包.join(' · ')],
  ];
  return (
    <div
      style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '0.8fr 0.7fr 1fr 0.7fr 2fr', borderRadius: 9, border: '1px solid rgb(225 138 36 / 0.35)', background: 'rgb(225 138 36 / 0.06)', overflow: 'hidden', opacity }}
    >
      {cells.map(([key, label, value], i) => (
        <div key={key} style={{ position: 'relative', padding: '7px 12px 8px', borderLeft: i ? '1px solid rgb(225 138 36 / 0.18)' : 'none' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgb(225 138 36 / 0.22)', opacity: flash[key] ?? 0 }} />
          <div style={{ position: 'relative', fontSize: 12, color: 'rgb(225 138 36 / 0.85)', letterSpacing: '0.04em' }}>{label}</div>
          <div style={{ position: 'relative', fontSize: 15.5, color: ST.body, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        </div>
      ))}
    </div>
  );
}

/** 更新块原文（宣传片里展示后收起）：lines 为各行，shown 为已出现的行数，collapse 为收起进度。 */
function RawBlock({ lines, shown, collapse }) {
  const height = lines.length * 21 + 16;
  return (
    <div style={{ height: height * (1 - collapse), opacity: 1 - collapse, overflow: 'hidden', marginTop: 8 * (1 - collapse) }}>
      <pre style={{ margin: 0, padding: '8px 12px', borderRadius: 8, background: 'rgb(0 0 0 / 0.35)', border: `1px dashed ${ST.lineStrong}`, fontFamily: ST.mono, fontSize: 13.5, lineHeight: '21px', color: '#a9c7b5' }}>
        {lines.slice(0, shown).join('\n')}
      </pre>
    </div>
  );
}

/**
 * 一条消息。message：{id, who, name, text, shown?, status?, swipe?, block?, typing?, time}
 * swipe 为 {n, of}，只在最后一条回复上显示左右切换。
 */
function Message({ message }) {
  const { id, name, who, text, shown, status, swipe, block, time } = message;
  return (
    <div style={{ position: 'relative', display: 'flex', gap: 14, padding: '12px 22px 14px 14px', background: who === 'char' ? 'rgb(60 60 60 / 0.3)' : 'rgb(0 0 0 / 0.22)', borderBottom: `1px solid ${ST.line}` }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <Avatar name={name} />
        <span style={{ fontSize: 12, color: ST.em, fontFamily: ST.font }}>#{id}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
          <strong style={{ fontSize: 16.5, color: ST.body }}>{name}</strong>
          <span style={{ fontSize: 12, color: ST.em }}>{time}</span>
        </div>
        <MesText text={text} shown={shown} />
        {block && <RawBlock {...block} />}
        {status && <StatusBar {...status} />}
        {swipe && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, marginTop: 6, color: ST.em, fontSize: 13 }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 28, height: 26, opacity: swipe.n > 1 ? 1 : 0.35 }}>
              <Icon name="chevLeft" size={20} stroke={2.2} className="" />
            </span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {swipe.n}/{swipe.of}
            </span>
            <span style={{ display: 'grid', placeItems: 'center', width: 28, height: 26 }}>
              <Icon name="chevRight" size={20} stroke={2.2} className="" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** 输入框：左侧菜单和魔法棒，右侧发送。 */
function SendForm() {
  return (
    <div style={{ position: 'absolute', left: SHELD.x + 4, top: 848, width: SHELD.w - 8, height: 46, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', borderRadius: 12, background: 'rgb(20 20 22 / 0.92)', border: `1px solid ${ST.line}`, color: ST.body }}>
      <span style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, opacity: 0.75 }}>
        <Icon name="bars" size={20} stroke={2} className="" />
      </span>
      <span style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, opacity: 0.75 }}>
        <Icon name="wand" size={20} stroke={1.9} className="" />
      </span>
      <div style={{ flex: 1, height: 32, display: 'flex', alignItems: 'center', fontSize: 16, color: ST.em, whiteSpace: 'nowrap' }}>
        输入想发送的消息，或输入 /? 获取帮助
      </div>
      <span style={{ display: 'grid', placeItems: 'center', width: 36, height: 32, opacity: 0.85 }}>
        <Icon name="send" size={20} stroke={1.9} className="" />
      </span>
    </div>
  );
}

/** 酒馆助手的脚本按钮栏（输入框上方）。buttons：[{label, p}]。 */
function ScriptButtons({ buttons }) {
  return (
    <div style={{ position: 'absolute', left: SHELD.x + 4, top: 810, display: 'flex', gap: 6 }}>
      {buttons.map(button => (
        <div
          key={button.label}
          style={{ height: 30, padding: '0 12px', display: 'flex', alignItems: 'center', borderRadius: 7, background: 'rgb(40 40 44 / 0.92)', border: `1px solid ${ST.lineStrong}`, color: ST.body, fontSize: 14.5, opacity: button.p, transform: `scale(${0.85 + 0.15 * button.p})` }}
        >
          {button.label}
        </div>
      ))}
    </div>
  );
}

/** 酒馆主界面：背景、顶栏、聊天（消息靠下排）、脚本按钮和输入框。 */
export function TavernApp({ messages, scriptButtons }) {
  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: ST.font, color: ST.body }}>
      <Backdrop />
      <div style={{ position: 'absolute', left: SHELD.x, top: TOP_H, width: SHELD.w, height: APP_H - TOP_H, background: 'rgb(23 23 23 / 0.8)', borderLeft: `1px solid ${ST.line}`, borderRight: `1px solid ${ST.line}` }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 6, bottom: 98, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', overflow: 'hidden' }}>
          {messages.map(message => (
            <Message key={message.id} message={message} />
          ))}
        </div>
      </div>
      <ScriptButtons buttons={scriptButtons} />
      <SendForm />
      <TopBar />
    </div>
  );
}
