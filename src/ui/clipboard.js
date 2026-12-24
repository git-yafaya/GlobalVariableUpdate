// 写入剪贴板，供调试页和结构页共用。
import { hostDocument, hostWindow } from '../host.js';

/**
 * 非安全来源（如局域网 http 访问）没有剪贴板接口，页面没有焦点时接口也会拒绝：这些情况改用选中文本再复制。
 * 文本框放进面板里：焦点不离开面板，面板的焦点约束不会把它拉回去。
 */
export async function copyText(text, root) {
  try {
    await hostWindow.navigator.clipboard.writeText(text);
  } catch (cause) {
    const previous = root.activeElement;
    const area = hostDocument.createElement('textarea');
    area.className = 'sr';
    area.value = text;
    area.readOnly = true;
    root.querySelector('.gvu').append(area);
    try {
      area.focus();
      area.select();
      if (!hostDocument.execCommand('copy')) throw new Error('浏览器不允许复制', { cause });
    } finally {
      area.remove();
      previous?.focus();
    }
  }
}
