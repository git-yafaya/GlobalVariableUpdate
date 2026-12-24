// 把面板挂到酒馆页面上：在主页面 body 里放一个宿主元素，面板渲染进它的 Shadow DOM，酒馆和其他扩展的样式进不来。
// 这里还负责键盘（Esc 分层关闭、Tab 不离开面板）、焦点归还和拖放拦截。
import { render } from 'preact';
import { hostDocument, hostWindow, importHostModule, isTauriTavern } from '../host.js';
import { logWarn } from '../debug-log.js';
import { Panel } from './panel.jsx';
import { PANEL_CSS } from './style.js';

const HOST_ID = 'gvu-panel-host';
// 与旧面板相同，盖在酒馆界面之上；酒馆的确认框是 <dialog>，在顶层显示，仍在面板之上
const HOST_Z_INDEX = 9999;
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** @type {{close: () => void, navigate: (page: string, params?: object) => void, teardown: () => void} | null} */
let current = null;

const isInHostDialog = event => event.composedPath().some(node => node.tagName === 'DIALOG');

/**
 * 打开面板；已打开时跳到指定页。
 * @param {{page?: string, params?: object}} [initial]
 */
export function openPanel(initial = {}) {
  if (current) {
    if (initial.page) current.navigate(initial.page, initial.params);
    return;
  }
  hostDocument.getElementById(HOST_ID)?.remove();
  const host = hostDocument.createElement('div');
  host.id = HOST_ID;
  // 不用 inset: 0：酒馆或扩展给 <html> 加了 transform 时，fixed 元素以高度为 0 的 <html> 为参照，面板会被压扁到页面顶端
  host.style.cssText = `position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh; z-index: ${HOST_Z_INDEX};`;
  const root = host.attachShadow({ mode: 'open' });
  const style = hostDocument.createElement('style');
  style.textContent = PANEL_CSS;
  root.append(style);
  hostDocument.body.append(host);

  const previousFocus = hostDocument.activeElement;
  /** 打开的浮层（下拉、菜单、确认框），Esc 先关最上层 */
  const layers = [];
  const pushLayer = onEscape => {
    const entry = { onEscape };
    layers.push(entry);
    return () => {
      const index = layers.indexOf(entry);
      if (index >= 0) layers.splice(index, 1);
    };
  };
  const panelElement = () => root.querySelector('.panel');
  /** Tab 循环的范围：有确认框或底部菜单时只在它里面 */
  const trapScope = () => [...root.querySelectorAll('.dialog, .sheet')].at(-1) ?? panelElement();

  const goBack = () => {
    const top = layers.at(-1);
    if (top) top.onEscape();
    // 先离开输入框，再按一次才关闭：误按 Esc 不会丢掉已填内容
    else if (root.activeElement?.matches?.('input, textarea')) panelElement()?.focus();
    else api.close();
  };
  const onKeyDown = event => {
    // 酒馆自己的弹窗在面板之上，按键交给它
    if (isInHostDialog(event)) return;
    // 焦点所在的元素刚被移除时，按键会落在酒馆页面上
    if (!event.composedPath().includes(host)) event.stopPropagation();
    if (event.key === 'Tab') trapTab(event);
    if (event.key !== 'Escape' || event.isComposing) return;
    event.stopPropagation();
    event.preventDefault();
    goBack();
  };
  const trapTab = event => {
    const scope = trapScope();
    if (!scope) return;
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter(element => element.getClientRects().length > 0);
    const active = root.activeElement;
    if (items.length === 0) {
      event.preventDefault();
      scope.focus();
      return;
    }
    const outside = !active || !scope.contains(active) || active === scope;
    if (event.shiftKey && (outside || active === items[0])) {
      event.preventDefault();
      items.at(-1).focus();
    } else if (!event.shiftKey && (outside || active === items.at(-1))) {
      event.preventDefault();
      items[0].focus();
    }
  };
  // 面板是模态的：焦点跑到面板外（点了背后的页面、其他脚本抢焦点）时拉回来
  const onFocusIn = event => {
    if (!event.composedPath().includes(host) && !isInHostDialog(event)) (trapScope() ?? panelElement())?.focus();
  };
  // 酒馆在 body 上监听拖放，把拖入的文件当作角色卡导入：拖到面板任何位置都不能传上去
  const blockDrop = event => {
    event.preventDefault();
    event.stopPropagation();
  };
  hostDocument.addEventListener('keydown', onKeyDown, true);
  hostDocument.addEventListener('focusin', onFocusIn, true);
  // 酒馆在 document 上监听快捷键（如左右方向键切换候选、重新生成），面板里的按键不能传上去
  host.addEventListener('keydown', event => event.stopPropagation());
  host.addEventListener('dragover', blockDrop);
  host.addEventListener('drop', blockDrop);

  let removeBackHandler;
  const api = {
    close: () => {},
    navigate: () => {},
    teardown: () => {
      removeBackHandler?.();
      hostDocument.removeEventListener('keydown', onKeyDown, true);
      hostDocument.removeEventListener('focusin', onFocusIn, true);
      render(null, root);
      host.remove();
      current = null;
      if (previousFocus instanceof hostWindow.HTMLElement && previousFocus.isConnected) previousFocus.focus();
    },
  };
  current = api;
  // 原生返回键要同步告知宿主已处理。与 Esc 共用离页确认，不接管酒馆自己的对话框。
  if (isTauriTavern() && typeof hostWindow.__TAURITAVERN_HANDLE_BACK__ === 'function') {
    importHostModule('tauri/main/services/back-navigation/back-handler-stack.js').then(({ pushBackNavigationHandler }) => {
      if (current !== api) return;
      removeBackHandler = pushBackNavigationHandler(() => {
        if (hostDocument.querySelector('dialog[open]:not([closing])')) return false;
        goBack();
        return true;
      });
    }).catch(error => logWarn('无法接入 TauriTavern 返回键，可用面板内的关闭按钮', error));
  }
  render(
    <Panel
      initial={initial}
      root={root}
      layers={{ push: pushLayer }}
      onClosed={() => api.teardown()}
      expose={({ close, navigate }) => {
        api.close = close;
        api.navigate = navigate;
      }}
    />,
    root,
  );
  hostWindow.requestAnimationFrame(() => panelElement()?.focus());
}

/** 立即移除面板（脚本重载时）：不播动画，不询问未保存的修改。 */
export function destroyPanel() {
  current?.teardown();
}
