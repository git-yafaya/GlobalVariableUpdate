// 面板外壳：电脑端是“侧栏 + 主区”的控制台，手机端是顶部页签 + 卡片的纸页。负责页面切换、主题、确认框和关闭流程；各页内容在 pages/ 下。
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hostWindow, reducedMotion } from '../host.js';
import { PanelContext, usePanel } from './context.js';
import { Icon } from './icons.jsx';
import { IconButton, Segmented, cx, useSlidingPill } from './kit.jsx';
import { DataPage } from './pages/data.jsx';
import { PackagePage } from './pages/package.jsx';
import { SettingsPage } from './pages/settings.jsx';
import { PREF_PAGE, PREF_THEME, readPref, resolveTheme, writePref } from './prefs.js';

export const PANEL_TITLE = 'GlobalVarUpdate';
export const PANEL_CLOSE_MS = 200;
const PHONE_QUERY = '(max-width: 720px)';

const PAGES = [
  { id: 'data', label: '变量', icon: 'db', Component: DataPage },
  { id: 'package', label: 'GVU 包', icon: 'box', Component: PackagePage },
  { id: 'settings', label: '设置', icon: 'gear', Component: SettingsPage },
];
const pageOf = id => PAGES.find(page => page.id === id) ?? PAGES[0];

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
 * @param {{crumb: string[], badge?: any, onBack?: () => void, backDisabled?: boolean, actions?: any, footer?: any, children: any}} props
 *   crumb 为层级标题，最后一项是当前位置；badge 紧跟在标题后（如“第 N 楼”）；onBack 在标题前放返回按钮
 */
export function Page({ crumb, badge, onBack, backDisabled = false, actions, footer, children }) {
  const { layout, close } = usePanel();
  const title = crumb.at(-1);
  const back = onBack && <IconButton icon="chevLeft" label="返回" disabled={backDisabled} onClick={onBack} />;
  if (layout === 'desk') {
    return (
      <>
        <div class={cx('bar', back && 'has-back')}>
          {back}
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
          {badge}
          <span class="spacer" />
          {actions}
          <IconButton icon="x" label="关闭" onClick={close} />
        </div>
        <div class="body page-enter">{children}</div>
        {footer && <div class="foot">{footer}</div>}
      </>
    );
  }
  return (
    <>
      <div class="body page-enter">
        {(actions || back || badge || crumb.length > 1) && (
          <div class="toolbar">
            {back}
            <span class="title">{crumb.length > 1 ? title : ''}</span>
            {badge}
            <span class="spacer" />
            {actions}
          </div>
        )}
        {children}
      </div>
      {footer && <div class="foot">{footer}</div>}
    </>
  );
}

/** 电脑端侧栏：页面与当前页的子项（如各个 ID），选中背景滑动。 */
function SideNav({ page, subNav, navigate }) {
  const ref = useRef(null);
  const subKey = subNav?.current;
  const pill = useSlidingPill(ref, '[data-on="true"]', [page, subKey, subNav?.items.map(item => item.key).join('\n')]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || !pill) return undefined;
    const frame = hostWindow.requestAnimationFrame(() => setReady(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, [pill, ready]);
  return (
    <aside class={cx('side', ready && 'is-ready')}>
      <div class="side-title">{PANEL_TITLE}</div>
      <nav class="nav" ref={ref} aria-label="页面">
        {pill && <span class="nav-pill" style={{ width: `${pill.w}px`, height: `${pill.h}px`, transform: `translate(${pill.x}px, ${pill.y}px)` }} />}
        {PAGES.map(item => {
          const current = item.id === page;
          const subs = current && subNav ? subNav.items : [];
          return (
            <Fragment key={item.id}>
              <button
                type="button"
                class={cx('nav-item', item.id === 'settings' && 'is-bottom')}
                aria-current={current ? 'page' : undefined}
                data-on={String(current && !subs.some(sub => sub.key === subKey))}
                onClick={() => navigate(item.id)}
              >
                <Icon name={item.icon} />
                {item.label}
              </button>
              {subs.map(sub => (
                <button
                  type="button"
                  key={`${item.id}:${sub.key}`}
                  class="nav-item nav-sub"
                  aria-current={sub.key === subKey ? 'true' : undefined}
                  data-on={String(sub.key === subKey)}
                  onClick={() => subNav.onSelect(sub.key)}
                >
                  <span>{sub.label}</span>
                  {sub.meta && <span class="meta mono">{sub.meta}</span>}
                </button>
              ))}
            </Fragment>
          );
        })}
      </nav>
    </aside>
  );
}

/**
 * 居中确认框：标题说结果，正文一句代价；危险操作的确认按钮用警示色，默认聚焦取消。
 * 带 input 时是询问框：确定返回输入的文字，取消返回 null。
 */
function Dialog({ dialog, finish }) {
  const { pushLayer } = usePanel();
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  const inputRef = useRef(null);
  const [text, setText] = useState(dialog.input?.value ?? '');
  const cancel = () => finish(dialog.input ? null : false);
  const accept = () => finish(dialog.input ? text : true);
  useEffect(() => {
    const pop = pushLayer(cancel);
    if (dialog.input) inputRef.current?.select();
    else (dialog.danger ? cancelRef : confirmRef).current?.focus();
    return pop;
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
  const [route, setRoute] = useState(() => ({ page: pageOf(initial.page ?? readPref(PREF_PAGE, 'data')).id, params: initial.params ?? {} }));
  const [subNav, setSubNav] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [themePref, setThemePrefState] = useState(() => readPref(PREF_THEME, 'auto'));
  const theme = useMemo(() => resolveTheme(themePref), [themePref]);
  const leaveGuard = useRef(null);
  const closing = useRef(false);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    const frame = hostWindow.requestAnimationFrame(() => setOpen(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, []);

  const confirm = options => new Promise(resolve => setDialog({ ...options, input: null, resolve }));
  const ask = ({ value = '', type = 'text', label, ...options }) => new Promise(resolve => setDialog({ ...options, input: { value, type, label }, resolve }));
  const finishDialog = result => {
    dialog?.resolve(result);
    setDialog(null);
  };
  const mayLeave = async () => (leaveGuard.current ? leaveGuard.current() : true);

  const navigate = async (page, params = {}) => {
    const target = pageOf(page).id;
    const changing = target !== routeRef.current.page;
    if (changing && !(await mayLeave())) return;
    if (changing) {
      leaveGuard.current = null;
      setSubNav(null);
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
    theme,
    themePref,
    setThemePref: pref => {
      setThemePrefState(pref);
      writePref(PREF_THEME, pref);
    },
  };

  const { Component } = pageOf(route.page);
  const content = <Component key={route.page} />;
  return (
    <PanelContext.Provider value={api}>
      <div class="gvu" data-theme={theme}>
        <div
          class={cx('overlay', open && 'is-open', layout === 'phone' && 'is-phone')}
          onMouseDown={event => event.target === event.currentTarget && close()}
        >
          <div class={cx('panel', layout === 'desk' ? 'is-desk' : 'is-phone')} role="dialog" aria-modal="true" aria-label={PANEL_TITLE} tabIndex={-1}>
            {layout === 'desk' ? (
              <>
                <SideNav page={route.page} subNav={subNav} navigate={navigate} />
                <div class="main">{content}</div>
              </>
            ) : (
              <>
                <div class="phone-head">
                  <Segmented
                    tabs
                    label="页面"
                    options={PAGES.map(item => ({ value: item.id, label: item.label }))}
                    value={route.page}
                    onChange={navigate}
                  />
                  <IconButton icon="x" label="关闭" onClick={close} />
                </div>
                {content}
              </>
            )}
          </div>
          {dialog && <Dialog dialog={dialog} finish={finishDialog} />}
        </div>
      </div>
    </PanelContext.Provider>
  );
}
