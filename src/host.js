// 宿主页面的访问入口：脚本运行在酒馆助手的隐藏 iframe 中，界面元素、计时和弹窗都要用主页面的。
export const hostWindow = window.parent ?? window;
export const hostDocument = hostWindow.document;
export const notifier = globalThis.toastr ?? hostWindow.toastr;
export const tavern = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();
export const reducedMotion = () => hostWindow.matchMedia('(prefers-reduced-motion: reduce)').matches;
