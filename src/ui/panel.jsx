// 面板外壳：电脑端是“侧栏 + 主区”的控制台，手机端是全屏的“顶部工具条 + 卡片 + 底部页签”。负责页面切换、主题、确认框和关闭流程；各页内容在 pages/ 下。
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { logWarn } from '../debug-log.js';
import { hostDocument, hostWindow } from '../host.js';
import { PanelContext, usePanel } from './context.js';
import { Icon } from './icons.jsx';
import { readDataPage } from '../runtime.js';
import { IconButton, Segmented, cx, useReadyAfterFirstPaint, useSlidingPill } from './kit.jsx';
import { DataPage, idNavItems } from './pages/data.jsx';
import { DebugPage } from './pages/debug.jsx';
import { PackagePage } from './pages/package.jsx';
import { ParsePage } from './pages/parse.jsx';
import { SchemaPage } from './pages/schema.jsx';
import { SettingsPage } from './pages/settings.jsx';
import { WorldbookPage } from './pages/worldbook.jsx';
import { PREF_DEBUG, PREF_PAGE, PREF_REDUCE_MOTION, PREF_SCHEMA, PREF_THEME, readPref, reducedMotion, resolveTheme, writePref } from './prefs.js';

const PANEL_TITLE = 'GlobalVarUpdate';
const PANEL_CLOSE_MS = 200;
const PHONE_QUERY = '(max-width: 720px)';
const THEME_REVEAL_MS = 450;
// 视图过渡默认整页淡入淡出；换主题时关掉它，改由新画面从卡片处圆形展开。样式只在过渡期间放进主页面
const THEME_REVEAL_CSS = '::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }';

/** 换主题：浏览器截下旧画面，渲染新配色后让新画面从 origin（被点的卡片）中心圆形展开，直到盖满面板。 */
function revealTheme(apply, origin) {
  const panel = origin?.closest('.panel');
  if (reducedMotion() || !hostDocument.startViewTransition || !panel) return apply();
  const card = origin.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  const x = card.left + card.width / 2;
  const y = card.top + card.height / 2;
  const radius = Math.hypot(Math.max(x - box.left, box.right - x), Math.max(y - box.top, box.bottom - y));
  const style = hostDocument.createElement('style');
  style.textContent = THEME_REVEAL_CSS;
  hostDocument.head.append(style);
  // 回调里等 Preact 渲染完（微任务之后）再截新画面
  const transition = hostDocument.startViewTransition(() => {
    apply();
    return new Promise(resolve => setTimeout(resolve));
  });
  const cleanup = () => style.remove();
  transition.finished.then(cleanup, cleanup);
  transition.ready
    .then(() =>
      hostDocument.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: THEME_REVEAL_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(error => {
      // 连点时上一次过渡被跳过，新配色已直接生效，不算错误
      if (error?.name !== 'AbortError') logWarn('换主题的过渡动画未能播放', error);
    });
}

const PAGES = [
  { id: 'data', label: '变量', icon: 'db', Component: DataPage },
  { id: 'package', label: 'GVU 包', icon: 'box', Component: PackagePage },
  { id: 'worldbook', label: '世界书', icon: 'book', Component: WorldbookPage },
  { id: 'parse', label: '模型解析', icon: 'chip', Component: ParsePage },
  // 设置里打开后才显示
  // meta 标在侧栏项右侧：结构页供世界书作者使用，玩家不必打开
  { id: 'schema', label: '结构', icon: 'braces', meta: '作者用', Component: SchemaPage },
  { id: 'debug', label: '调试', icon: 'bug', Component: DebugPage },
  { id: 'settings', label: '设置', icon: 'gear', Component: SettingsPage },
];
const pagesFor = ({ debug, schema }) => PAGES.filter(page => (page.id !== 'debug' || debug) && (page.id !== 'schema' || schema));
const pageOf = (pages, id) => pages.find(page => page.id === id) ?? pages[0];

function useMedia(query) {
  const media = useMemo(() => hostWindow.matchMedia(query), [query]);
  const [matches, setMatches] = useState(media.matches);
  useEffect(() => {
    const onChange = () => setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [media]);
  return matches;
}

/**
 * 页面框架：页面用它摆放标题、操作和底栏，外壳按布局决定摆法。
 * @param {{crumb: string[], lead?: any, badge?: any, onBack?: () => void, backDisabled?: boolean, actions?: any, footer?: any, children: any}} props
 *   crumb 为层级标题，最后一项是当前位置；badge 紧跟在标题后（如“第 N 楼”）；onBack 在标题前放返回按钮；
 *   lead 只在手机端用，代替标题放在工具条最前（如 ID 下拉），电脑端的标题栏不用它
 */
export function Page({ crumb, lead, badge, onBack, backDisabled = false, actions, footer, children }) {
  const { layout, close } = usePanel();
  const title = crumb.at(-1);
  const body = useRef(null);
  const hasFooter = Boolean(footer);
  // 底栏在第一次修改时出现，内容区随之变矮：正在输入的框被它挡住时滚到能看见
  useLayoutEffect(() => {
    if (hasFooter) body.current?.querySelector(':focus')?.scrollIntoView({ block: 'nearest' });
  }, [hasFooter]);
  const back = onBack && <IconButton icon="chevLeft" label="返回" disabled={backDisabled} onClick={onBack} />;
  const phone = layout === 'phone';
  // 切换布局时保留操作区和正文的父节点，结构页弹窗与编辑器的输入才不会随组件卸载。
  return (
    <>
      <div class={cx(phone ? 'toolbar page-enter' : 'bar', back && 'has-back')}>
        <div class="toolbar-start">
          {back}
          {phone ? (
            lead || <span class="title">{title}</span>
          ) : (
            <div class="crumb">
              {crumb.map((part, index) =>
                index === crumb.length - 1 ? (
                  <strong key={part}>{part}</strong>
                ) : (
                  <Fragment key={part}>
                    <span class="is-parent">{part}</span>
                    <span class="sep" aria-hidden="true">/</span>
                  </Fragment>
                ),
              )}
            </div>
          )}
          {badge}
          {!phone && <span class="spacer" />}
        </div>
        <div class="toolbar-end">
          {actions}
          <IconButton icon="x" label="关闭" onClick={close} />
        </div>
      </div>
      <div ref={body} class="body page-enter">
        {children}
      </div>
      {footer && <div class="foot">{footer}</div>}
    </>
  );
}

/** 侧栏的选中背景：同一组内滑动，跨组时旧的淡出、新的淡入。 */
function NavPill({ pill }) {
  if (!pill) return null;
  return (
    <span
      key={pill.key}
      class={cx('nav-pill', !pill.on && 'is-off', pill.enter && 'is-enter')}
      style={{ width: `${pill.w}px`, height: `${pill.h}px`, transform: `translate(${pill.x}px, ${pill.y}px)` }}
    />
  );
}

/**
 * 变量下的各个 ID：常驻在侧栏里，切到别的页也不收起，下面一级项的位置就不会跳；超过约 6 个时在列表内滚动。
 * 列表自带一条选中背景：ID 之间切换时在列表内滑动，随列表一起滚动。
 */
function IdNav({ items, current, onPick }) {
  const ref = useRef(null);
  const pill = useSlidingPill(ref, '[data-on="true"]', [current, items.map(item => item.key).join('\n')]);
  useEffect(() => {
    ref.current?.querySelector('[data-on="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <div class="nav-subs" ref={ref}>
      <NavPill pill={pill} />
      {items.map(sub => (
        <button
          type="button"
          key={sub.key}
          class="nav-item nav-sub"
          aria-current={sub.key === current ? 'true' : undefined}
          data-on={String(sub.key === current)}
          onClick={() => onPick(sub.key)}
        >
          <span>{sub.label}</span>
          {sub.meta && <span class="meta">{sub.meta}</span>}
        </button>
      ))}
    </div>
  );
}

/** 电脑端侧栏：一级页面，变量下常驻各个 ID。一级项之间切换时选中背景滑动。 */
function SideNav({ pages, page, subNav, navigate }) {
  const ref = useRef(null);
  const ids = subNav?.items ?? [];
  // 上次在变量页选的 ID；没有时与变量页一样默认第一个
  const lastId = ids.some(sub => sub.key === subNav.current) ? subNav.current : ids[0]?.key;
  const onId = page === 'data' && lastId !== undefined;
  const pill = useSlidingPill(ref, ':scope > [data-on="true"]', [page, onId, pages.length, ids.map(item => item.key).join('\n')]);
  const ready = useReadyAfterFirstPaint(pill);
  // 在变量页时交给页面切换（它会先问未保存的修改），在别的页时跳过去并选中
  const pickId = key => (page === 'data' ? subNav.onSelect(key) : navigate('data', { id: key }));
  return (
    <aside class={cx('side', ready && 'is-ready')}>
      <div class="side-title">{PANEL_TITLE}</div>
      <nav class="nav" ref={ref} aria-label="页面">
        <NavPill pill={pill} />
        {pages.map(item => (
          <Fragment key={item.id}>
            <button
              type="button"
              class={cx('nav-item', item.id === 'settings' && 'is-bottom')}
              aria-current={item.id === page ? 'page' : undefined}
              data-on={String(item.id === page && !(item.id === 'data' && onId))}
              onClick={() => navigate(item.id, item.id === 'data' && lastId !== undefined ? { id: lastId } : {})}
            >
              <Icon name={item.icon} />
              {item.label}
              {item.meta && <span class="meta">{item.meta}</span>}
            </button>
            {item.id === 'data' && ids.length > 0 && <IdNav items={ids} current={page === 'data' ? lastId : null} onPick={pickId} />}
          </Fragment>
        ))}
      </nav>
    </aside>
  );
}

/**
 * 居中确认框：标题说结果，正文一句代价；危险操作的确认按钮用警示色，默认聚焦取消。
 * 带 input 时是询问框：确定返回输入的文字，取消返回 null。
 */
function Dialog({ dialog, finish }) {
  const { pushLayer, root } = usePanel();
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  const inputRef = useRef(null);
  const [text, setText] = useState(dialog.input?.value ?? '');
  const cancel = () => finish(dialog.input ? null : false);
  const accept = () => finish(dialog.input ? text : true);
  useEffect(() => {
    const previous = root.activeElement;
    const pop = pushLayer(cancel);
    if (dialog.input) inputRef.current?.select();
    else (dialog.danger ? cancelRef : confirmRef).current?.focus();
    return () => {
      pop();
      (previous?.isConnected ? previous : root.querySelector('.panel')).focus();
    };
  }, []);
  return (
    <div class="dialog-bg" onClick={event => event.target === event.currentTarget && cancel()}>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="gvu-dialog-title" aria-describedby="gvu-dialog-body">
        <h2 class="dialog-title" id="gvu-dialog-title">
          {dialog.title}
        </h2>
        {dialog.body && (
          <p class="dialog-body" id="gvu-dialog-body">
            {dialog.body}
          </p>
        )}
        {dialog.input && (
          <input
            ref={inputRef}
            class="input"
            style={{ marginTop: '12px' }}
            type={dialog.input.type ?? 'text'}
            inputMode={dialog.input.type === 'number' ? 'numeric' : undefined}
            aria-label={dialog.input.label ?? dialog.title}
            value={text}
            onInput={event => setText(event.currentTarget.value)}
            onKeyDown={event => event.key === 'Enter' && !event.isComposing && accept()}
          />
        )}
        <div class="dialog-acts">
          <button type="button" class="btn" ref={cancelRef} onClick={cancel}>
            {dialog.cancelLabel ?? '取消'}
          </button>
          <button type="button" class={cx('btn', dialog.danger ? 'is-danger' : 'is-primary')} ref={confirmRef} onClick={accept}>
            {dialog.confirmLabel ?? '确定'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 面板根组件。mount.jsx 负责挂载、键盘和焦点；这里管页面、主题与关闭动画。
 * @param {{initial: {page?: string, params?: object}, root: ShadowRoot, layers: {push: (fn: () => void) => () => void}, onClosed: () => void, expose: (api: {close: () => void, navigate: Function}) => void}} props
 */
export function Panel({ initial, root, layers, onClosed, expose }) {
  const layout = useMedia(PHONE_QUERY) ? 'phone' : 'desk';
  const [open, setOpen] = useState(false);
  const [debug, setDebugState] = useState(() => readPref(PREF_DEBUG, false) === true);
  const [schema, setSchemaState] = useState(() => readPref(PREF_SCHEMA, false) === true);
  const pages = pagesFor({ debug, schema });
  const [route, setRoute] = useState(() => ({ page: pageOf(pages, initial.page ?? readPref(PREF_PAGE, 'data')).id, params: initial.params ?? {} }));
  const [subNav, setSubNav] = useState(null);
  const [dialog, setDialog] = useState(null);
  const dialogSeq = useRef(0);
  const [themePref, setThemePrefState] = useState(() => readPref(PREF_THEME, 'auto'));
  const theme = useMemo(() => resolveTheme(themePref), [themePref]);
  const [still, setStillState] = useState(() => readPref(PREF_REDUCE_MOTION, false) === true);
  const leaveGuard = useRef(null);
  const closing = useRef(false);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    const frame = hostWindow.requestAnimationFrame(() => setOpen(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, []);

  // 侧栏的 ID 列表常驻：从别的页打开面板时也先读一次，变量页载入后再由它更新
  useEffect(() => {
    if (layout !== 'desk' || routeRef.current.page === 'data') return;
    readDataPage().then(
      page => page.chat && setSubNav(nav => nav ?? { items: idNavItems(page.items), current: null, onSelect: () => {} }),
      error => logWarn('读取 ID 列表失败', error),
    );
  }, [layout]);

  // 每次弹框各有 key：连着弹两次时第二个重新挂载，Esc 和焦点重新登记
  const showDialog = options => new Promise(resolve => setDialog({ ...options, key: ++dialogSeq.current, resolve }));
  const confirm = options => showDialog({ ...options, input: null });
  const ask = ({ value = '', type = 'text', label, ...options }) => showDialog({ ...options, input: { value, type, label } });
  const finishDialog = result => {
    dialog?.resolve(result);
    setDialog(null);
  };
  const mayLeave = async () => (leaveGuard.current ? leaveGuard.current() : true);

  const navigate = async (page, params = {}) => {
    const target = pageOf(pages, page).id;
    const changing = target !== routeRef.current.page;
    if (changing && !(await mayLeave())) return;
    if (changing) {
      leaveGuard.current = null;
      writePref(PREF_PAGE, target);
    }
    setRoute({ page: target, params });
  };

  const close = async () => {
    if (closing.current || !(await mayLeave())) return;
    closing.current = true;
    setOpen(false);
    setTimeout(onClosed, reducedMotion() ? 0 : PANEL_CLOSE_MS);
  };
  expose({ close, navigate });

  const api = {
    layout,
    page: route.page,
    params: route.params,
    navigate,
    close,
    confirm,
    ask,
    pushLayer: layers.push,
    setLeaveGuard: guard => {
      leaveGuard.current = guard;
    },
    setSubNav,
    root,
    theme: theme.id,
    themePref,
    setThemePref: (pref, origin) => {
      writePref(PREF_THEME, pref);
      revealTheme(() => setThemePrefState(pref), origin);
    },
    still,
    setStill: on => {
      setStillState(on);
      writePref(PREF_REDUCE_MOTION, on);
    },
    debug,
    setDebug: on => {
      setDebugState(on);
      writePref(PREF_DEBUG, on);
    },
    schema,
    setSchema: on => {
      setSchemaState(on);
      writePref(PREF_SCHEMA, on);
    },
  };

  const { Component } = pageOf(pages, route.page);
  return (
    <PanelContext.Provider value={api}>
      <div class={cx('gvu', layout === 'phone' && 'is-phone', still && 'is-still')} data-theme={theme.id} style={theme.style}>
        <div class={cx('overlay', open && 'is-open')} onMouseDown={event => event.target === event.currentTarget && close()}>
          <div class={cx('panel', layout === 'desk' && 'is-desk')} role="dialog" aria-modal="true" aria-label={PANEL_TITLE} tabIndex={-1}>
            {theme.id === 'noel' && (
              <>
                <div class="noel-paper" aria-hidden="true">
                  <i />
                </div>
                <div class="noel" aria-hidden="true">
                  <i class="noel-lights" />
                  <i class="noel-lights is-alt" />
                  <i class="noel-cap" />
                </div>
              </>
            )}
            {layout === 'desk' && <SideNav pages={pages} page={route.page} subNav={subNav} navigate={navigate} />}
            <div class="main">
              <Component key={route.page} />
            </div>
            {layout === 'phone' && (
              <div class="phone-tabs">
                <Segmented
                  tabs
                  label="页面"
                  options={pages.map(item => ({ value: item.id, label: item.label, icon: item.icon }))}
                  value={route.page}
                  onChange={navigate}
                />
              </div>
            )}
          </div>
          {dialog && <Dialog key={dialog.key} dialog={dialog} finish={finishDialog} />}
        </div>
      </div>
    </PanelContext.Provider>
  );
}
