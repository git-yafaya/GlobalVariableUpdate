// 宿主页面的访问入口：脚本运行在酒馆助手的隐藏 iframe 中，界面元素、计时和弹窗都要用主页面的。
export const hostWindow = window.parent ?? window;
export const hostDocument = hostWindow.document;
export const tavern = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();
export const isTauriTavern = () => Boolean(hostWindow.__TAURITAVERN__);
export const usesManagedChat = () => hostWindow.__TAURITAVERN__?.api?.chatSurface?.isManagedOwnershipRequired?.() === true;

/** 从主页面加载宿主已使用的模块。脚本 iframe 自己 import 会得到另一份缓存或返回键处理栈。 */
export function importHostModule(path) {
  const url = new URL(path, hostDocument.baseURI).href;
  return new hostWindow.Function('url', 'return import(url)')(url);
}

// GVU 直接写入世界书不会触发酒馆的 WORLDINFO_UPDATED。两种写入都要让变量页重新核对声明。
export let worldbookRevision = 0;
export function markWorldbookChanged() {
  worldbookRevision += 1;
}
