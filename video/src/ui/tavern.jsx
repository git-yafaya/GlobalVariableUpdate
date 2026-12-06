// 酒馆（SillyTavern 默认深色主题）和酒馆助手界面的简化重画：浏览器窗口、顶栏、聊天、输入框、魔法棒菜单、扩展与世界书抽屉、脚本编辑弹窗。
// 配色取自酒馆 style.css 的默认值；全部为无状态组件，状态由调用方按帧给出。可点的元素带 data-target，供光标和高亮框定位。
import { segments, cutSegments } from '../lib/sim.js';
import { Icon } from './icons.jsx';

export const APP_W = 1600;
export const APP_H = 900;
export const CHROME_H = 36;

const ST = {
  body: 'rgb(220 220 210)',
  em: 'rgb(145 145 145)',
  quote: 'rgb(225 138 36)',
  tint: 'rgb(23 23 23 / 0.86)',
  panel: 'rgb(26 26 28 / 0.97)',
  line: 'rgb(255 255 255 / 0.09)',
  lineStrong: 'rgb(255 255 255 / 0.16)',
  fill: 'rgb(255 255 255 / 0.06)',
  fillHover: 'rgb(255 255 255 / 0.11)',
  pole: 'rgb(0 0 0 / 0.32)',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  font: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif',
};
const SHELD = { x: 400, w: 800 };
const TOP_H = 42;
const TOP_ICONS = ['sliders', 'plug', 'font', 'book', 'user', 'image', 'cubes', 'smile', 'card'];
const TOP_TARGETS = { 3: 'top.wi', 6: 'top.ext' };
export const topIconX = index => 330 + index * 117.5;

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

function TopBar({ active }) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: APP_W, height: TOP_H, background: ST.tint, borderBottom: `1px solid ${ST.line}`, boxShadow: '0 2px 10px rgb(0 0 0 / 0.35)' }}>
      {TOP_ICONS.map((name, index) => {
        const on = (active === 'ext' && index === 6) || (active === 'wi' && index === 3);
        return (
          <div
            key={name}
            data-target={TOP_TARGETS[index]}
            style={{ position: 'absolute', left: topIconX(index) - 18, top: 4, width: 36, height: 34, borderRadius: 8, display: 'grid', placeItems: 'center', color: ST.body, opacity: on ? 1 : 0.72, background: on ? ST.fillHover : 'none' }}
          >
            <Icon name={name} size={21} stroke={1.9} className="" />
          </div>
        );
      })}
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
export function StatusBar({ values, flash = {}, opacity = 1 }) {
  const cells = [
    ['day', '天数', `第 ${values.行程.天数} 天`],
    ['weather', '天气', values.行程.天气],
    ['place', '地点', values.行程.地点],
    ['gold', '金币', String(values.金币)],
    ['bag', '背包', values.背包.join(' · ')],
  ];
  return (
    <div
      data-target="mes.status"
      style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '0.8fr 0.7fr 1fr 0.7fr 2fr', borderRadius: 9, border: '1px solid rgb(225 138 36 / 0.35)', background: 'rgb(225 138 36 / 0.06)', overflow: 'hidden', opacity }}
    >
      {cells.map(([key, label, value], i) => (
        <div key={key} data-target={`status.${key}`} style={{ position: 'relative', padding: '7px 12px 8px', borderLeft: i ? '1px solid rgb(225 138 36 / 0.18)' : 'none' }}>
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
            <span data-target="mes.swipeLeft" style={{ display: 'grid', placeItems: 'center', width: 28, height: 26, opacity: swipe.n > 1 ? 1 : 0.35 }}>
              <Icon name="chevLeft" size={20} stroke={2.2} className="" />
            </span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {swipe.n}/{swipe.of}
            </span>
            <span data-target="mes.swipeRight" style={{ display: 'grid', placeItems: 'center', width: 28, height: 26 }}>
              <Icon name="chevRight" size={20} stroke={2.2} className="" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** 输入框：左侧菜单和魔法棒，右侧发送；text 为已输入的文字，caret 显示光标。 */
function SendForm({ text, caret }) {
  return (
    <div style={{ position: 'absolute', left: SHELD.x + 4, top: 848, width: SHELD.w - 8, height: 46, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', borderRadius: 12, background: 'rgb(20 20 22 / 0.92)', border: `1px solid ${ST.line}`, color: ST.body }}>
      <span style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, opacity: 0.75 }}>
        <Icon name="bars" size={20} stroke={2} className="" />
      </span>
      <span data-target="send.wand" style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, opacity: 0.75 }}>
        <Icon name="wand" size={20} stroke={1.9} className="" />
      </span>
      <div data-target="send.input" style={{ flex: 1, height: 32, display: 'flex', alignItems: 'center', fontSize: 16, color: text ? ST.body : ST.em, whiteSpace: 'nowrap', overflow: 'hidden' }}>
        {text || '输入想发送的消息，或输入 /? 获取帮助'}
        {caret && <span style={{ display: 'inline-block', width: 2, height: 20, marginLeft: text ? 1 : -1, background: ST.body, order: text ? 0 : -1 }} />}
      </div>
      <span data-target="send.send" style={{ display: 'grid', placeItems: 'center', width: 36, height: 32, opacity: 0.85 }}>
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
          data-target="th.button.gvu"
          style={{ height: 30, padding: '0 12px', display: 'flex', alignItems: 'center', borderRadius: 7, background: 'rgb(40 40 44 / 0.92)', border: `1px solid ${ST.lineStrong}`, color: ST.body, fontSize: 14.5, opacity: button.p, transform: `scale(${0.85 + 0.15 * button.p})` }}
        >
          {button.label}
        </div>
      ))}
    </div>
  );
}

const WAND_ITEMS = [
  ['paperclip', '附加文件'],
  ['archive', '打开数据库'],
  ['brush', '生成图片'],
  ['note', '词符计数器'],
];

/** 魔法棒菜单：最后一项是 GVU 加的「GVU 面板」。 */
function WandMenu({ p }) {
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: SHELD.x + 4, top: 660, width: 236, padding: 6, borderRadius: 10, background: ST.panel, border: `1px solid ${ST.lineStrong}`, boxShadow: '0 10px 30px rgb(0 0 0 / 0.5)', opacity: p, transform: `translateY(${(1 - p) * 8}px)` }}>
      {[...WAND_ITEMS, ['globe', 'GVU 面板']].map(([icon, label]) => (
        <div key={label} data-target={label === 'GVU 面板' ? 'wand.gvu' : undefined} style={{ height: 34, display: 'flex', alignItems: 'center', gap: 10, padding: '0 10px', borderRadius: 6, color: ST.body, fontSize: 15 }}>
          <Icon name={icon} size={17} stroke={1.9} className="" style={{ opacity: 0.8 }} />
          {label}
        </div>
      ))}
    </div>
  );
}

/** 顶栏下方的抽屉面板。p 为展开进度。 */
function Drawer({ p, children }) {
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: 290, top: TOP_H + 4, width: 1020, height: 816, padding: 12, borderRadius: '0 0 12px 12px', background: ST.panel, border: `1px solid ${ST.line}`, boxShadow: '0 16px 40px rgb(0 0 0 / 0.55)', color: ST.body, fontFamily: ST.font, opacity: p, transform: `translateY(${(1 - p) * -14}px)`, overflow: 'hidden' }}>
      {children}
    </div>
  );
}

const smallBtn = { height: 30, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 10px', borderRadius: 6, background: ST.fill, border: `1px solid ${ST.line}`, fontSize: 14, color: ST.body, whiteSpace: 'nowrap' };

function InlineDrawerHead({ title, open, target }) {
  return (
    <div data-target={target} style={{ height: 38, display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 8, background: 'rgb(255 255 255 / 0.04)', border: `1px solid ${ST.line}`, fontWeight: 650, fontSize: 15.5 }}>
      {title}
      <span style={{ marginLeft: 'auto', opacity: 0.7 }}>
        <Icon name={open ? 'circleChevUp' : 'circleChev'} size={18} stroke={1.8} className="" />
      </span>
    </div>
  );
}

/** 酒馆助手开关图标（fa-toggle-on / off 的样子）。 */
function Toggle({ on, target }) {
  return (
    <span data-target={target} style={{ position: 'relative', display: 'inline-block', width: 30, height: 18, borderRadius: 9, border: `2px solid ${on ? ST.body : 'rgb(220 220 210 / 0.5)'}`, background: on ? ST.body : 'transparent', flex: 'none' }}>
      <span style={{ position: 'absolute', top: 2, left: on ? 14 : 2, width: 10, height: 10, borderRadius: 5, background: on ? '#1b1b1d' : 'rgb(220 220 210 / 0.5)' }} />
    </span>
  );
}

const TH_TABS = [
  ['render', '渲染', 'sparkles'],
  ['script', '脚本', 'dice'],
  ['toolbox', '工具', 'toolbox'],
  ['optimize', '优化', 'nodes'],
  ['developer', '开发', 'wrench'],
];

function SettingRow({ label, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', minHeight: 40, padding: '0 4px', borderBottom: `1px solid ${ST.line}`, fontSize: 14.5 }}>
      {label}
      <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>{children}</span>
    </div>
  );
}

/** 一条脚本：开关、名称、右侧的备注 / 编辑 / 更多。 */
function ScriptItem({ script }) {
  return (
    <div data-target={script.target} style={{ height: 38, display: 'flex', alignItems: 'center', gap: 10, padding: '0 10px', borderRadius: 7, background: 'rgb(255 255 255 / 0.035)', border: `1px solid ${ST.line}`, opacity: script.p ?? 1, transform: `translateY(${(1 - (script.p ?? 1)) * 6}px)` }}>
      <Toggle on={script.enabled} target={script.toggleTarget} />
      <span style={{ fontSize: 15, opacity: script.enabled ? 1 : 0.75 }}>{script.name}</span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 12, opacity: 0.6 }}>
        <Icon name="info" size={16} stroke={1.8} className="" />
        <Icon name="edit" size={16} stroke={1.8} className="" />
        <Icon name="more" size={16} stroke={1.8} className="" />
      </span>
    </div>
  );
}

/** 酒馆助手面板：页签加当前页内容。 */
function TavernHelper({ tab, scripts }) {
  return (
    <div style={{ padding: '10px 4px 4px' }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
        {TH_TABS.map(([id, label, icon]) => (
          <div key={id} data-target={`th.tab.${id}`} style={{ flex: 1, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 7, fontSize: 14.5, background: tab === id ? ST.fillHover : 'transparent', border: `1px solid ${tab === id ? ST.lineStrong : 'transparent'}`, opacity: tab === id ? 1 : 0.7 }}>
            <Icon name={icon} size={15} stroke={1.9} className="" />
            {label}
          </div>
        ))}
      </div>
      {tab === 'render' ? (
        <div>
          <SettingRow label="启用渲染器"><Toggle on /></SettingRow>
          <SettingRow label="渲染深度"><span style={{ ...smallBtn, width: 64, background: ST.pole }}>0</span></SettingRow>
          <SettingRow label="折叠代码块"><span style={{ ...smallBtn, background: ST.pole }}>仅前端</span></SettingRow>
          <SettingRow label="启用 Blob URL 渲染"><Toggle on={false} /></SettingRow>
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', gap: 6 }}>
            <span data-target="th.add" style={smallBtn}><Icon name="plus" size={14} stroke={2.2} className="" />脚本</span>
            <span style={smallBtn}><Icon name="folderPlus" size={15} stroke={1.8} className="" />文件夹</span>
            <span style={smallBtn}><Icon name="fileImport" size={15} stroke={1.8} className="" />导入</span>
            <span style={smallBtn}><Icon name="archive" size={15} stroke={1.8} className="" />内置库</span>
          </div>
          <div style={{ marginTop: 8, height: 32, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', borderRadius: 6, background: ST.pole, border: `1px solid ${ST.line}`, color: ST.em, fontSize: 14 }}>
            <Icon name="search" size={15} stroke={1.8} className="" />
            搜索（支持普通和/正则/）
          </div>
          <div style={{ height: 1, background: ST.line, margin: '12px 0' }} />
          <div style={{ fontWeight: 700, fontSize: 15.5 }}>全局脚本</div>
          <div style={{ fontSize: 13, color: ST.em, marginBottom: 8 }}>酒馆全局可用</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {scripts.map(script => (
              <ScriptItem key={script.name} script={script} />
            ))}
          </div>
          <div style={{ height: 1, background: ST.line, margin: '12px 0' }} />
          <div style={{ fontWeight: 700, fontSize: 15.5 }}>角色脚本</div>
          <div style={{ fontSize: 13, color: ST.em }}>绑定到角色卡 '艾琳'</div>
        </div>
      )}
    </div>
  );
}

const EXT_LEFT = ['图像生成', '向量存储', '角色表情'];
const EXT_RIGHT = ['正则', '总结', '语音合成', '翻译', '快速回复'];

/** 扩展抽屉：两列扩展设置，酒馆助手在左列最上方。 */
function ExtensionsPanel({ thOpen, tab, scripts }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 36, marginBottom: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 700 }}>扩展</span>
        <span style={{ marginLeft: 'auto', ...smallBtn }}><Icon name="cubes" size={15} stroke={1.8} className="" />管理扩展</span>
        <span style={smallBtn}><Icon name="in" size={15} stroke={1.8} className="" />安装扩展</span>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <InlineDrawerHead title="酒馆助手" open={thOpen} target="th.header" />
          {thOpen && <TavernHelper tab={tab} scripts={scripts} />}
          {EXT_LEFT.map(name => (
            <InlineDrawerHead key={name} title={name} />
          ))}
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {EXT_RIGHT.map(name => (
            <InlineDrawerHead key={name} title={name} />
          ))}
        </div>
      </div>
    </>
  );
}

const WI_BOOKS = ['常用设定', '旅途手账', '文风指南'];

/** 世界书抽屉：上方是全局世界书的多选框，下方是编辑区（示意）。 */
function WorldInfoPanel({ chips, dropdown, hover }) {
  return (
    <>
      <div style={{ fontSize: 18, fontWeight: 700, height: 36 }}>世界书</div>
      <div style={{ display: 'flex', gap: 24 }}>
        <div style={{ width: 480 }}>
          <div style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 6 }}>已启用的世界书（全局有效）</div>
          <div data-target="wi.box" style={{ position: 'relative' }}>
            <div data-target="wi.select" style={{ minHeight: 38, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 6, background: ST.pole, border: `1px solid ${dropdown > 0 ? ST.body : ST.lineStrong}` }}>
              {chips.map(chip => (
                <span key={chip.name} style={{ height: 26, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 8px', borderRadius: 5, background: 'rgb(255 255 255 / 0.13)', fontSize: 14.5, opacity: chip.p, transform: `scale(${0.8 + 0.2 * chip.p})` }}>
                  <span style={{ opacity: 0.6 }}>×</span>
                  {chip.name}
                </span>
              ))}
            </div>
          </div>
          {dropdown > 0 && (
            <div style={{ position: 'absolute', width: 480, marginTop: 2, padding: 4, borderRadius: 6, background: '#202024', border: `1px solid ${ST.lineStrong}`, boxShadow: '0 10px 30px rgb(0 0 0 / 0.5)', opacity: dropdown, zIndex: 2 }}>
              {WI_BOOKS.map(name => (
                <div key={name} data-target={name === '旅途手账' ? 'wi.option.trip' : undefined} style={{ height: 34, display: 'flex', alignItems: 'center', padding: '0 10px', borderRadius: 5, fontSize: 15, background: hover === name ? 'rgb(225 138 36 / 0.85)' : 'transparent', color: hover === name ? '#1b1b1d' : ST.body }}>
                  {name}
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 18px', fontSize: 13.5, color: ST.em }}>
          {[['扫描深度', '2'], ['上下文占比', '25%'], ['预算上限', '0'], ['最少激活数', '0'], ['最大递归步数', '0'], ['插入策略', '平均']].map(([label, value]) => (
            <div key={label}>
              <div>{label}</div>
              <div style={{ marginTop: 4, height: 28, display: 'flex', alignItems: 'center', padding: '0 10px', borderRadius: 6, background: ST.pole, border: `1px solid ${ST.line}`, color: ST.body }}>{value}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ height: 1, background: ST.line, margin: '18px 0 12px' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 650, fontSize: 14.5 }}>编辑世界书</span>
        <span style={{ ...smallBtn, width: 220, background: ST.pole }}>常用设定</span>
        <span style={smallBtn}><Icon name="plus" size={14} stroke={2.2} className="" />新条目</span>
      </div>
      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {['世界观总览', '王都与七镇', '旅店与驿站', '常见魔物'].map(name => (
          <div key={name} style={{ height: 40, display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px', borderRadius: 7, background: 'rgb(255 255 255 / 0.035)', border: `1px solid ${ST.line}`, fontSize: 14.5 }}>
            <Toggle on />
            {name}
            <span style={{ marginLeft: 'auto', color: ST.em, fontSize: 13 }}>常驻</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** 酒馆助手的“创建新脚本”弹窗。name 为已输入的名称，code 为已粘贴的代码（null 时为空）。 */
function ScriptEditor({ p, name, code, caretIn }) {
  if (p <= 0) return null;
  const field = { borderRadius: 6, background: ST.pole, border: `1px solid ${ST.lineStrong}` };
  const label = { fontWeight: 700, fontSize: 14.5, margin: '14px 0 6px' };
  return (
    <div style={{ position: 'absolute', inset: 0, background: `rgb(0 0 0 / ${0.45 * p})` }}>
      <div style={{ position: 'absolute', left: 500, top: 110, width: 600, height: 690, padding: '18px 22px', borderRadius: 12, background: '#1d1d20', border: `1px solid ${ST.lineStrong}`, boxShadow: '0 20px 60px rgb(0 0 0 / 0.6)', color: ST.body, fontFamily: ST.font, opacity: p, transform: `scale(${0.96 + 0.04 * p})` }}>
        <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 18 }}>创建新脚本</div>
        <div style={label}>脚本名称</div>
        <div data-target="editor.name" style={{ ...field, height: 34, display: 'flex', alignItems: 'center', padding: '0 10px', fontSize: 15.5, borderColor: caretIn === 'name' ? ST.body : ST.lineStrong }}>
          {name}
          {caretIn === 'name' && <span style={{ width: 2, height: 18, marginLeft: 1, background: ST.body }} />}
        </div>
        <div style={label}>脚本内容</div>
        <div data-target="editor.code" style={{ ...field, height: 188, padding: '8px 10px', fontFamily: ST.mono, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-all', overflow: 'hidden', color: code ? '#d7e2d0' : ST.em, borderColor: caretIn === 'code' ? ST.body : ST.lineStrong }}>
          {code ?? '脚本的 JavaScript 代码'}
        </div>
        <div style={label}>作者备注</div>
        <div style={{ ...field, height: 70, padding: '8px 10px', fontSize: 13.5, color: ST.em }}>脚本备注, 例如作者名、版本和注意事项等, 支持简单的 markdown 和 html</div>
        <div style={{ ...label, display: 'flex', alignItems: 'center' }}>
          按钮
          <span style={{ marginLeft: 'auto' }}><Toggle on={false} /></span>
        </div>
        <div style={{ fontSize: 13, color: ST.em }}>需配合代码里的 getButtonEvent 使用</div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 22, display: 'flex', justifyContent: 'center', gap: 10 }}>
          <span data-target="editor.confirm" style={{ ...smallBtn, height: 36, padding: '0 22px', fontSize: 15, background: 'rgb(255 255 255 / 0.14)', border: `1px solid ${ST.body}` }}>确认</span>
          <span style={{ ...smallBtn, height: 36, padding: '0 22px', fontSize: 15 }}>取消</span>
        </div>
      </div>
    </div>
  );
}

/**
 * 整个酒馆界面。各部分状态都由 props 给出，children 叠在最上层（GVU 面板、提示框）。
 * @param {{topActive?: string, messages: object[], chatAlign?: 'top' | 'bottom', typing?: string | null, scriptButtons?: object[], input?: {text: string, caret: boolean}, wand?: number, ext?: object | null, editor?: object | null, wi?: object | null, children?: any}} props
 */
export function TavernApp({ topActive = null, messages, chatAlign = 'top', typing = null, scriptButtons = [], input = { text: '', caret: false }, wand = 0, ext = null, editor = null, wi = null, children }) {
  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: ST.font, color: ST.body }}>
      <Backdrop />
      <div style={{ position: 'absolute', left: SHELD.x, top: TOP_H, width: SHELD.w, height: APP_H - TOP_H, background: 'rgb(23 23 23 / 0.8)', borderLeft: `1px solid ${ST.line}`, borderRight: `1px solid ${ST.line}` }}>
        <div data-target="chat.blank" style={{ position: 'absolute', left: 0, right: 0, top: 6, bottom: 98, display: 'flex', flexDirection: 'column', justifyContent: chatAlign === 'top' ? 'flex-start' : 'flex-end', overflow: 'hidden' }}>
          {messages.map(message => (
            <Message key={message.id} message={message} />
          ))}
          {typing && <div style={{ padding: '10px 16px', fontSize: 14, color: ST.em }}>{typing}</div>}
        </div>
      </div>
      <ScriptButtons buttons={scriptButtons} />
      <SendForm {...input} />
      <WandMenu p={wand} />
      <TopBar active={topActive} />
      {ext && (
        <Drawer p={ext.p}>
          <ExtensionsPanel {...ext} />
        </Drawer>
      )}
      {wi && (
        <Drawer p={wi.p}>
          <WorldInfoPanel {...wi} />
        </Drawer>
      )}
      {editor && <ScriptEditor {...editor} />}
      {children}
    </div>
  );
}
