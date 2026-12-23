// 新手教程的截屏流程：安装脚本、导入 GVU 包、开启世界书、开始聊天、查看与修改。
import { BOOK_NAME, EDITED_GOLD, FLOOR2, FLOOR2_SWIPE2, REPLY1, REPLY1_PATCH, REPLY2, REPLY2_PATCH, TRIP_ID, USER1, updateBlock } from '../src/lib/sim.js';
import { demoPackage } from './demo.js';
import { gvu } from './session.js';

/** 照教程的五步真实操作一遍，边做边截。 */
export async function recordTutorial(s) {
  const { page } = s;
  await page.mouse.move(1450, 620);
  await s.snap('home');

  await s.install();

  // 二、导入 GVU 包
  await s.openPanel('panelOpen');
  await s.tap('toPackage', { text: '导入 GVU 包', in: '.panel' });
  await s.mark('drop', gvu('.body'));
  await s.dropPackage(demoPackage());
  await s.snap('review');
  await s.mark('locs', gvu('.pk-locs'));
  await s.mark('items', gvu('.pk-items'));
  await s.tap('importClick', gvu('.foot .btn.is-primary'), { ready: { text: '已全部导入', in: '.panel' }, wait: 600 });
  await s.mark('hint', gvu('.banner')).catch(() => console.log('没有找到开启世界书的提示'));
  await s.tap('installed', { text: '完成', in: '.panel' });
  await s.closePanel('panelClose');

  // 三、挂上世界书
  await s.tap('wiOpen', '#WIDrawerIcon');
  await s.tap('wiDropdown', '#world_info + .select2');
  await s.tap('wiPick', { text: BOOK_NAME, in: '.select2-results' }, { wait: 900 });
  await s.mark('mounted', '#world_info + .select2');
  await s.tap('wiClose', '#WIDrawerIcon');

  // 四、开始聊天
  await s.tap('inputFocus', '#send_textarea');
  await s.type('inputType', USER1);
  await s.tap('send', '#send_but', { wait: 700 });
  await s.reply('reply', REPLY1, [updateBlock(TRIP_ID, REPLY1_PATCH)]);
  await s.statusReady('status', FLOOR2.金币);
  await s.snap('status');
  await s.tap('rawOpen', '#chat .last_mes .mes_edit');
  s.setMark('raw', await page.evaluate(() => {
    // 更新块在编辑框里的位置：用同样排版的副本量出它的首行到末行
    const area = document.querySelector('#chat .last_mes .edit_textarea');
    const from = area.value.indexOf('<GlobalUpdateVariable_');
    const to = area.value.indexOf('</GlobalUpdateVariable_');
    const copy = document.createElement('div');
    const style = getComputedStyle(area);
    for (const key of ['font', 'letterSpacing', 'padding', 'border', 'boxSizing']) copy.style[key] = style[key];
    const box = area.getBoundingClientRect();
    Object.assign(copy.style, { position: 'fixed', left: `${box.x}px`, top: `${box.y - area.scrollTop}px`, width: `${area.clientWidth}px`, whiteSpace: 'pre-wrap', overflowWrap: 'break-word', visibility: 'hidden' });
    copy.textContent = area.value;
    document.body.append(copy);
    const range = document.createRange();
    range.setStart(copy.firstChild, from);
    range.setEnd(copy.firstChild, area.value.indexOf('>', to) + 1);
    const rect = range.getBoundingClientRect();
    copy.remove();
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  }));
  await s.tap('rawClose', '#chat .last_mes .mes_edit_cancel', { wait: 900 });
  await s.statusReady('status', FLOOR2.金币);
  await s.tap('swipeTo2', '#chat .last_mes .swipe_right', { wait: 700 });
  await s.reply('reply2', REPLY2, [updateBlock(TRIP_ID, REPLY2_PATCH)]);
  await s.statusReady('status2', FLOOR2_SWIPE2.金币);
  await s.snap('status2');
  await s.tap('swipeTo1', '#chat .last_mes .swipe_left', { wait: 1500 });
  await s.statusReady('status', FLOOR2.金币);

  // 五、查看与修改
  await s.openPanel('panelOpen2');
  await s.tap('toTrip', { text: TRIP_ID, in: '.panel .nav' });
  await s.mark('floor', gvu('.bar .badge'));
  await s.mark('tree', gvu('.dv'));
  await s.tap('editMode', { text: '编辑', in: '.panel .data-modes' });
  await s.tap('goldFocus', gvu('input[aria-label="金币"]'));
  await s.selectAll();
  await s.snap('goldSelect', 100);
  await s.type('goldType', String(EDITED_GOLD));
  await s.tap('diff', { text: '查看差异', in: '.panel' });
  await s.tap('save', { text: '保存', in: '.panel' }, { wait: 900 });
  await s.mark('toast', '#gvu-toast-host >>> .toast');
  await s.closePanel('panelClose2', { wait: 900 });
  await s.statusReady('status', EDITED_GOLD);
  await s.snap('statusEdited');
}
