// GVU 面板的重画：直接用项目里的面板样式（src/ui/style.js）和主题，标记照各页组件的结构写成静态 JSX。
// 视频里不跑 CSS 动画和过渡，所有变化由帧决定。
import { Fragment } from 'react';
import { PANEL_CSS } from '../../../src/ui/style.js';
import { Icon } from './icons.jsx';

const PANEL_W = 1000;
const PANEL_H = 720;

const VIDEO_CSS = `
${PANEL_CSS}
/* 视频逐帧渲染：关掉面板自带的过渡；动画只留圣诞主题的飘雪和彩灯，停住后按 --clock（秒）取画面 */
.gvu *, .gvu *::before, .gvu *::after { transition: none !important; animation-play-state: paused !important; animation-delay: calc(var(--clock) * -1s) !important; }
.gvu .noel-lights.is-alt { animation-delay: calc(var(--clock) * -1s - 2.4s) !important; }
/* 开关翻转到一半的样子由 --on（0–1）给出 */
.gvu .switch { background: color-mix(in oklab, var(--accent) calc(var(--on) * 100%), var(--line-strong)); }
.gvu .switch::after { transform: translateX(calc(var(--on) * 16px)); }
`;

export const GvuStyle = () => <style>{VIDEO_CSS}</style>;

const cx = (...names) => names.filter(Boolean).join(' ');

const NAV = [
  { id: 'data', label: '变量', icon: 'db' },
  { id: 'package', label: 'GVU 包', icon: 'box' },
  { id: 'worldbook', label: '世界书', icon: 'book' },
  { id: 'parse', label: '模型解析', icon: 'chip' },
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

/** 侧栏的选中背景：垫在所在项的文字下面。 */
const NavPill = () => <span className="nav-pill" style={{ width: '100%', height: '100%', zIndex: -1 }} />;

/** 侧栏：一级页面，变量下常驻各个 ID。 */
function Side({ page, ids }) {
  const onId = page === 'data' && ids.length > 0;
  return (
    <aside className="side is-ready">
      <div className="side-title">GlobalVarUpdate</div>
      <nav className="nav">
        {NAV.map(item => (
          <Fragment key={item.id}>
            <button type="button" className={cx('nav-item', item.id === 'settings' && 'is-bottom')} aria-current={item.id === page ? 'page' : undefined}>
              {item.id === page && !onId && <NavPill />}
              <Icon name={item.icon} />
              {item.label}
            </button>
            {item.id === 'data' && ids.length > 0 && (
              <div className="nav-subs">
                {ids.map(id => (
                  <button type="button" key={id} className="nav-item nav-sub" aria-current={onId ? 'true' : undefined}>
                    <span>{id}</span>
                    {onId && <NavPill />}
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

/** 面板外壳：侧栏 + 标题栏 + 内容。clock 为秒数，圣诞主题的飘雪和彩灯按它取画面。 */
export function GvuPanel({ theme, clock, page, ids, crumb, badge, actions, children }) {
  return (
    <div style={{ position: 'absolute', width: PANEL_W, height: PANEL_H }}>
      <div className="gvu" data-theme={theme} style={{ '--clock': clock }}>
        <div className="panel is-desk">
          {theme === 'noel' && (
            <>
              <div className="noel-paper">
                <i />
              </div>
              <div className="noel">
                <i className="noel-lights" />
                <i className="noel-lights is-alt" />
                <i className="noel-cap" />
              </div>
            </>
          )}
          <Side page={page} ids={ids} />
          <div className="main">
            <div className="bar">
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
              <button type="button" className="icon-btn">
                <Icon name="x" />
              </button>
            </div>
            <div className="body">
              {children}
            </div>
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
        <button type="button" key={value} aria-checked={String(value === current)}>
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
  <span className="badge">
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
      <div className="dv">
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

/** 开关：on 为 0–1，翻转到一半时取中间值。 */
const Switch = ({ on }) => <button type="button" className="switch" style={{ '--on': on }} />;

export const WorldbookActions = () => (
  <>
    <button type="button" className="icon-btn">
      <Icon name="refresh" />
    </button>
    <button type="button" className="btn">
      <Icon name="plus" size={15} />
      新建分类
    </button>
  </>
);

/** 世界书页：左列开启的世界书，右列分类与条目。on 为原先关着的那一组打开的进度（0–1）。 */
export function WorldbookView({ books, groups, on }) {
  return (
    <div className="wb is-desk">
      <nav className="wb-books">
        {books.map((name, i) => (
          <button type="button" key={name} className="wb-book" aria-current={i === 0 ? 'true' : undefined}>
            <span className="wb-book-name">{name}</span>
          </button>
        ))}
      </nav>
      <div className="wb-content">
        <p className="wb-note">开关直接改动世界书本身，使用这本书的所有聊天都会生效。</p>
        {groups.map(group => {
          const p = group.off ? on : 1;
          return (
            <section className="wb-group" key={group.name}>
              <div className="wb-head">
                <button type="button" className="dv-toggle wb-toggle" aria-expanded="true">
                  <Icon name="chev" size={15} className="gvu-ico dv-chev" />
                  <span className="dv-label">{group.name}</span>
                  <span className="dv-count">
                    {p > 0 ? group.entries.length : 0}/{group.entries.length}
                  </span>
                </button>
                {group.name !== '未分类' && <MaintenanceMenu />}
                <Switch on={p} />
              </div>
              <div className="wb-rows">
                {group.entries.map(entry => (
                  <div className={cx('wb-row', p === 0 && 'is-off')} key={entry.title}>
                    <div className="wb-main">
                      <span className="wb-title">{entry.title}</span>
                      <span className="wb-sub">
                        {entry.constant && <span className="badge">常驻</span>}
                        {entry.keys && <span className="wb-keys">{entry.keys}</span>}
                      </span>
                    </div>
                    <MaintenanceMenu />
                    <Switch on={p} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

const Field = ({ label, type = 'text', value, placeholder, children }) => (
  <div className="row is-wide">
    <span className="row-label">
      <span>{label}</span>
    </span>
    <span className="row-ctl">
      <input className="input" type={type} value={value} placeholder={placeholder} readOnly />
      {children}
    </span>
  </div>
);

/** 模型解析页：model 为已填入的模型名，on 为总开关打开的进度（0–1）。 */
export function ParseView({ api, model, on }) {
  return (
    <>
      <section className="section">
        <div className="group">
          <div className="row">
            <span className="row-label">
              <span>独立模型解析</span>
              <span className="hint">收到回复后另发一次请求更新变量，条例标题须含 [gvu_update]</span>
            </span>
            <span className="row-ctl">
              <Switch on={on} />
            </span>
          </div>
        </div>
      </section>
      <section className="section">
        <h3 className="section-title">
          接口<span className="hint">不填写时，默认使用酒馆的主模型</span>
        </h3>
        <div className="group">
          <Field label="API 地址" value={api.url} />
          <Field label="KEY" type="password" value={api.key} />
          <Field label="模型" value={model} placeholder="必填">
            <button type="button" className="btn is-ghost is-sm">获取列表</button>
          </Field>
        </div>
      </section>
    </>
  );
}
