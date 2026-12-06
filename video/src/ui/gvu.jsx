// GVU 面板的重画：直接用项目里的面板样式（src/ui/style.js）和主题，标记照各页组件的结构写成静态 JSX。
// 视频里不跑 CSS 动画和过渡，所有变化由帧决定；可点的元素带 data-target，供光标和高亮框定位。
import { Fragment } from 'react';
import { PANEL_CSS } from '../../../src/ui/style.js';
import { BOOK_NAME, TRIP_ID } from '../lib/sim.js';
import { Icon } from './icons.jsx';

export const PANEL_W = 1000;
export const PANEL_H = 720;

const VIDEO_CSS = `
${PANEL_CSS}
/* 视频逐帧渲染：关掉面板自带的过渡和动画 */
.gvu *, .gvu *::before, .gvu *::after { transition: none !important; animation: none !important; }
.gvu .input.is-focus { border-color: var(--muted); }
/* 提示框（照 src/toast.js） */
.gvu .toast { display: flex; align-items: flex-start; gap: 10px; padding: 10px 8px 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); --level: var(--ok); }
.gvu .toast .mark { flex: none; margin-top: 1px; padding: 0 6px; border-radius: 5px; background: color-mix(in srgb, var(--level) 14%, transparent); color: var(--level); font-size: 11px; font-weight: 700; line-height: 20px; letter-spacing: 0.02em; }
.gvu .toast .text { flex: 1; min-width: 0; }
.gvu .toast .close { flex: none; display: grid; place-items: center; width: 24px; height: 24px; color: var(--faint); }
`;

export const GvuStyle = () => <style>{VIDEO_CSS}</style>;

const cx = (...names) => names.filter(Boolean).join(' ');

const NAV = [
  { id: 'data', label: '变量', icon: 'db' },
  { id: 'package', label: 'GVU 包', icon: 'box' },
  { id: 'settings', label: '设置', icon: 'gear' },
];
const MODES = [
  ['view', '查看'],
  ['edit', '编辑'],
  ['source', '源码'],
];
// 视图切换的每个按钮宽 52（左右各 12 加两个 14px 的字），按钮间隔 2，外框内边距 3
const SEG_BUTTON = 52;
const segX = index => 3 + index * (SEG_BUTTON + 2);

const selected = { background: 'var(--hover)' };

/** 侧栏：一级页面，变量下常驻各个 ID。 */
function Side({ page, ids }) {
  const onId = page === 'data' && ids.length > 0;
  return (
    <aside className="side is-ready">
      <div className="side-title">GlobalVarUpdate</div>
      <nav className="nav">
        {NAV.map(item => (
          <Fragment key={item.id}>
            <button type="button" className={cx('nav-item', item.id === 'settings' && 'is-bottom')} aria-current={item.id === page ? 'page' : undefined} data-target={`gvu.nav.${item.id}`} style={item.id === page && !onId ? selected : undefined}>
              <Icon name={item.icon} />
              {item.label}
            </button>
            {item.id === 'data' && ids.length > 0 && (
              <div className="nav-subs">
                {ids.map(id => (
                  <button type="button" key={id} className="nav-item nav-sub" aria-current={onId ? 'true' : undefined} data-target={`gvu.nav.${id}`} style={onId ? selected : undefined}>
                    <span>{id}</span>
                  </button>
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </nav>
    </aside>
  );
}

/**
 * 面板外壳：侧栏 + 标题栏 + 内容 + 底栏。
 * open 为打开进度（淡入加轻微放大）；drop 为拖入文件时内容区的虚线框。
 */
export function GvuPanel({ theme = 'fig', open = 1, page, ids = [], crumb, back = false, badge, actions, footer, drop = false, children }) {
  return (
    <div style={{ position: 'absolute', width: PANEL_W, height: PANEL_H }}>
      <div className="gvu" data-theme={theme}>
        <div className="panel is-desk" style={{ transform: `scale(${0.97 + 0.03 * open})`, opacity: open }}>
          <Side page={page} ids={ids} />
          <div className="main">
            <div className={cx('bar', back && 'has-back')}>
              {back && (
                <button type="button" className="icon-btn">
                  <Icon name="chevLeft" />
                </button>
              )}
              <div className="crumb">
                {crumb.map((part, index) =>
                  index === crumb.length - 1 ? (
                    <strong key={part}>{part}</strong>
                  ) : (
                    <Fragment key={part}>
                      <span className="is-parent">{part}</span>
                      <span className="sep">/</span>
                    </Fragment>
                  ),
                )}
              </div>
              {badge}
              <span className="spacer" />
              {actions}
              <button type="button" className="icon-btn" data-target="gvu.close">
                <Icon name="x" />
              </button>
            </div>
            <div className="body" data-target="gvu.body" style={drop ? { outline: '2px dashed var(--accent)', outlineOffset: -8, borderRadius: 'var(--r-card)' } : undefined}>
              {children}
            </div>
            {footer && <div className="foot">{footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 视图切换：选中背景按 slide（0–1，从 from 到 to）滑动。 */
export function Modes({ from = 'view', to = 'view', slide = 1 }) {
  const index = value => MODES.findIndex(([key]) => key === value);
  const x = segX(index(from)) + (segX(index(to)) - segX(index(from))) * slide;
  const current = slide < 0.5 ? from : to;
  return (
    <div className="seg is-sm is-ready data-modes">
      <span className="seg-pill" style={{ width: SEG_BUTTON, transform: `translateX(${x}px)` }} />
      {MODES.map(([value, label]) => (
        <button type="button" key={value} aria-checked={String(value === current)} data-target={`gvu.mode.${value}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export const MaintenanceMenu = () => (
  <div className="dd">
    <button type="button" className="icon-btn">
      <Icon name="more" />
    </button>
  </div>
);

export const FloorBadge = ({ floor }) => (
  <span className="badge" data-target="gvu.floor">
    第 {floor} 楼
  </span>
);

const Row = ({ label, changed, children }) => (
  <div className={cx('dv-row', changed && 'is-changed')}>
    <span className="dv-key">{label}</span>
    <span className="dv-val">{children}</span>
  </div>
);

function GroupHead({ label }) {
  return (
    <div className="dv-head">
      <button type="button" className="dv-toggle" aria-expanded="true">
        <Icon name="chev" size={14} className="gvu-ico dv-chev" />
        <span className="dv-label">{label}</span>
      </button>
    </div>
  );
}

/** 查看视图：行程一组，金币与背包两行。 */
export function TripView({ data, flash = {} }) {
  const flashStyle = key => (flash[key] ? { background: `color-mix(in oklab, var(--accent) ${Math.round(flash[key] * 22)}%, transparent)` } : undefined);
  return (
    <div className="data-content">
      <div className="dv" data-target="gvu.tree">
        <div className="dv-group">
          <GroupHead label="行程" />
          <div className="dv-kids">
            <div className="dv-rows">
              <Row label="天数"><span className="num">{data.行程.天数}</span></Row>
              <Row label="天气"><span>{data.行程.天气}</span></Row>
              <Row label="地点"><span>{data.行程.地点}</span></Row>
            </div>
          </div>
        </div>
        <div className="dv-rows">
          <div className="dv-row" style={flashStyle('gold')}>
            <span className="dv-key">金币</span>
            <span className="dv-val"><span className="num">{data.金币}</span></span>
          </div>
          <Row label="背包">
            <span className="dv-tags">
              {data.背包.map(item => (
                <span className="dv-tag" key={item}>{item}</span>
              ))}
            </span>
          </Row>
        </div>
      </div>
    </div>
  );
}

function NumberField({ value, limit, target, focus }) {
  return (
    <span className="dv-numfield">
      <button type="button" className="dv-step">
        <Icon name="minus" size={14} />
      </button>
      <input className={cx('input dv-num', focus && 'is-focus')} readOnly value={value} data-target={target} />
      <button type="button" className="dv-step">
        <Icon name="plus" size={14} />
      </button>
      <span className="dv-limit num">{limit}</span>
    </span>
  );
}

/** 编辑视图。gold 为金币框里当前的文字，goldFocus 为是否在输入，changed 为金币是否改过。 */
export function TripEdit({ data, gold, goldFocus, changed }) {
  return (
    <div className="data-content">
      <div className="dv is-edit" data-target="gvu.tree">
        <div className="dv-group">
          <GroupHead label="行程" />
          <div className="dv-kids">
            <div className="dv-rows">
              <Row label="天数"><NumberField value={String(data.行程.天数)} limit="1–365" /></Row>
              <Row label="天气">
                <div className="dd">
                  <button type="button" className="dd-btn">
                    <span className="label">{data.行程.天气}</span>
                    <Icon name="chev" />
                  </button>
                </div>
              </Row>
              <Row label="地点">
                <span className="dv-text">
                  <input className="input" readOnly value={data.行程.地点} />
                  <span className="dv-limit num">{[...data.行程.地点].length}/20</span>
                </span>
              </Row>
            </div>
          </div>
        </div>
        <div className="dv-rows">
          <Row label="金币" changed={changed}>
            <NumberField value={gold} limit="0–9999" target="gvu.gold" focus={goldFocus} />
          </Row>
          <Row label="背包">
            <span className="dv-tags">
              {data.背包.map(item => (
                <span className="dv-tag" key={item}>
                  {item}
                  <button type="button">
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
              <input className="dv-tag-add" readOnly placeholder="添加" />
            </span>
          </Row>
        </div>
      </div>
    </div>
  );
}

/** 编辑后的底栏：修改条数、差异、放弃、保存。 */
export function EditFooter({ count, diff, showDiff, busy }) {
  return (
    <div className="data-pending">
      {showDiff && (
        <div className="data-diff">
          {diff.map(change => (
            <div className="data-diff-row" key={change.path}>
              <span className="op is-mod">~</span>
              <span className="path">{change.path}</span>
              <span className="from">{change.from}</span>
              <span className="to">{change.to}</span>
            </div>
          ))}
        </div>
      )}
      <div className="data-pending-row">
        <span className="foot-info">{count} 项修改</span>
        <button type="button" className="btn is-ghost" data-target="gvu.diff">
          {showDiff ? '收起差异' : '查看差异'}
        </button>
        <button type="button" className="btn is-ghost">放弃</button>
        <button type="button" className="btn is-primary" data-target="gvu.save">
          {busy && <span className="spinner" />}
          保存
        </button>
      </div>
    </div>
  );
}

export function EmptyData() {
  return (
    <div className="empty">
      <Icon name="db" size={28} />
      <div>当前聊天没有 GVU 数据</div>
      <div className="acts">
        <button type="button" className="btn" data-target="gvu.empty.import">导入 GVU 包</button>
      </div>
    </div>
  );
}

export const PackageActions = () => (
  <>
    <button type="button" className="btn">
      <Icon name="plus" />
      新建包
    </button>
    <button type="button" className="btn is-primary">
      <Icon name="in" />
      导入
    </button>
  </>
);

export const EmptyPackages = () => (
  <div className="empty">
    <Icon name="box" size={28} />
    <div>尚未导入 GVU 包</div>
  </div>
);

const PKG = { version: '1.0', author: '示例作者' };
export const PACKAGE_ITEMS = [
  { icon: 'book', name: BOOK_NAME, sub: '世界书 · 3 个条目' },
  { icon: 'regex', name: 'GVU 隐藏更新块', sub: '正则' },
  { icon: 'regex', name: `${TRIP_ID} 状态栏`, sub: '正则' },
];
const books = PACKAGE_ITEMS.filter(item => item.icon === 'book').length;
const regexes = PACKAGE_ITEMS.length - books;
export const PACKAGE_COUNTS = `${books} 本世界书 · ${regexes} 条正则`;

function PackageHead({ repick = true }) {
  return (
    <div className="pk-head">
      <div className="pk-head-text">
        <div className="pk-head-name">{BOOK_NAME}</div>
        <div className="pk-head-meta">版本 {PKG.version} · {PKG.author}</div>
      </div>
      {repick && (
        <button type="button" className="btn is-ghost is-sm">
          <Icon name="refresh" />
          重新选择
        </button>
      )}
    </div>
  );
}

/** 导入核对页。 */
export function Review() {
  return (
    <>
      <PackageHead />
      <section className="section">
        <h3 className="section-title">正则放在</h3>
        <div className="pk-locs" data-target="gvu.locs">
          {[
            ['全局', '所有聊天'],
            ['预设', '默认'],
            ['角色', '艾琳'],
          ].map(([name, sub]) => (
            <button type="button" key={name} className="pk-loc" aria-checked={String(name === '全局')}>
              <span className="pk-loc-name">{name}</span>
              <span className="pk-loc-sub">{sub}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="section">
        <h3 className="section-title">将要写入</h3>
        <div className="group pk-items" data-target="gvu.items">
          {PACKAGE_ITEMS.map(item => (
            <div className="pk-item" key={item.name}>
              <div className="pk-item-row">
                <Icon name={item.icon} className="gvu-ico pk-item-icon" />
                <div className="pk-item-text">
                  <div className="pk-item-name">{item.name}</div>
                  <div className="pk-item-sub">{item.sub}</div>
                </div>
                <div className="pk-item-side">
                  <span className="pk-new">新建</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/** 导入核对页的底栏；progress 为 {done, total} 时显示写入进度。 */
export function ReviewFooter({ progress }) {
  return (
    <>
      <span className="foot-info">{PACKAGE_COUNTS}</span>
      <button type="button" className="btn is-primary" data-target="gvu.import">
        {progress ? <span className="spinner" /> : <Icon name="in" />}
        {progress ? `正在导入 ${progress.done}/${progress.total}` : '导入'}
      </button>
    </>
  );
}

/** 导入结果页。 */
export function Result() {
  return (
    <>
      <PackageHead repick={false} />
      <section className="section">
        <h3 className="section-title">已全部导入</h3>
        <div className="group pk-items">
          {PACKAGE_ITEMS.map(item => (
            <div className="pk-item" key={item.name}>
              <div className="pk-item-row">
                <Icon name={item.icon} className="gvu-ico pk-item-icon" />
                <div className="pk-item-text">
                  <div className="pk-item-name">{item.name}</div>
                </div>
                <span className="badge is-ok">已写入</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export const ResultFooter = () => (
  <>
    <span className="foot-info">世界书尚未挂载</span>
    <button type="button" className="btn is-primary" data-target="gvu.done">完成</button>
  </>
);

/** 已安装：一个包一张卡片。 */
export function Installed() {
  return (
    <div className="pk-card">
      <div className="pk-card-head">
        <div className="pk-card-title">
          <span className="pk-card-name">{BOOK_NAME}</span>
          <span className="pk-card-meta">{PKG.version} · {PKG.author}</span>
        </div>
        <span className="pk-card-time num">12-06 14:08</span>
        <button type="button" className="icon-btn">
          <Icon name="more" />
        </button>
      </div>
      <ul className="pk-lines">
        <li className="pk-line">
          <Icon name="book" />
          <div>{BOOK_NAME}</div>
        </li>
        <li className="pk-line">
          <Icon name="regex" />
          <div>
            <span className="pk-line-label">正则</span>
            <div className="pk-chips">
              {PACKAGE_ITEMS.filter(item => item.icon === 'regex').map(item => (
                <span className="pk-chip" key={item.name}>{item.name}</span>
              ))}
            </div>
          </div>
        </li>
      </ul>
      <div className="pk-card-foot">正则位置：全局</div>
    </div>
  );
}

/** GVU 的提示框（成功），放在酒馆页面底部正中。 */
export function Toast({ theme = 'fig', text, p }) {
  if (p <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: '50%', bottom: 104, width: 420, transform: `translate(-50%, ${(1 - p) * 6}px) scale(${0.98 + 0.02 * p})`, opacity: p }}>
      <div className="gvu" data-theme={theme} style={{ position: 'relative', inset: 'auto' }}>
        <div className="toast" data-target="gvu.toast">
          <span className="mark">GVU</span>
          <div className="text">{text}</div>
          <span className="close">
            <Icon name="x" size={14} />
          </span>
        </div>
      </div>
    </div>
  );
}
