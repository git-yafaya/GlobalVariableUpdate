// 宿主页面的访问入口：脚本运行在酒馆助手的隐藏 iframe 中，界面元素、计时和弹窗都要用主页面的。
export const hostWindow = window.parent ?? window;
export const hostDocument = hostWindow.document;
export const tavern = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();

// GVU 直接写入世界书不会触发酒馆的 WORLDINFO_UPDATED。两种写入都要让变量页重新核对声明。
export let worldbookRevision = 0;
export function markWorldbookChanged() {
  worldbookRevision += 1;
}
