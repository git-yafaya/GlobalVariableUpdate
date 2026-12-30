// 回复下方的数据显示：按设置插入折叠的数据，托管聊天重新挂载楼层时补上。
import { renderData } from '../core.js';
import { hostWindow, usesManagedChat } from '../host.js';
import { currentChatKey, guarded, lastMessageId, state } from './state.js';
import { isAssistantFloor, ownRecord, readFloorVariables } from './floors.js';

const DISPLAY_CLASS = 'gvu-data';
const STYLE_ID = 'gvu-style';
const DISPLAY_SETTING_KEY = 'gvu_show_data';

function ensureStyle() {
  if ($(`#${STYLE_ID}`).length > 0) return;
  $('head').append(
    $('<style>', { id: STYLE_ID }).text(`
.${DISPLAY_CLASS} { margin-top: 6px; font-size: 0.85em; opacity: 0.85; }
.${DISPLAY_CLASS} summary { cursor: pointer; user-select: none; }
.${DISPLAY_CLASS} pre { margin: 4px 0 0; white-space: pre-wrap; word-break: break-all; font-size: 0.95em; }
`),
  );
}

/** 在楼层正文下方以折叠形式显示各 ID 的数据；内容一律作为文本插入。 */
export function renderDisplay(messageId) {
  const container = retrieveDisplayedMessage(messageId);
  if (container.length === 0) return;
  container.siblings(`.${DISPLAY_CLASS}`).remove();
  if (!isDataDisplayOn() || !isAssistantFloor(messageId) || state.declsChat !== currentChatKey()) return;
  const variables = readFloorVariables(messageId);
  const sections = [];
  for (const decl of state.decls.values()) {
    const record = ownRecord(variables, decl.id);
    if (record) sections.push([`[${decl.id}]`, ...renderData(decl.schema, record.data)].join('\n'));
  }
  if (sections.length === 0) return;
  ensureStyle();
  const details = $('<details>', { class: DISPLAY_CLASS })
    .append($('<summary>').text('GVU'))
    .append($('<pre>').text(sections.join('\n\n')));
  container.after(details);
}

/** 回复下方的数据显示是否开启：存在脚本变量中，默认关闭。 */
export const isDataDisplayOn = () => getVariables({ type: 'script' })?.[DISPLAY_SETTING_KEY] === true;

export function setDataDisplay(on) {
  updateVariablesWith(
    variables => {
      variables[DISPLAY_SETTING_KEY] = on;
      return variables;
    },
    { type: 'script' },
  );
  renderAllDisplays();
}

// 托管聊天滚动时会重新挂载历史楼层，不会再发 CHARACTER_MESSAGE_RENDERED。
// 只为已开启的静态数据显示观察 #chat 的直接子节点，不重算、不触发消息事件，也不挂载消息运行时。
let displayObserver;

function stopWatchingDisplays() {
  displayObserver?.disconnect();
  displayObserver = null;
}

function watchMountedDisplays() {
  stopWatchingDisplays();
  if (!usesManagedChat() || !isDataDisplayOn()) return;
  const chat = hostWindow.document.getElementById('chat');
  if (!chat) return;
  displayObserver = new hostWindow.MutationObserver(guarded('显示历史楼层数据', records => {
    const added = new Set();
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.parentNode !== chat || !node.matches?.('.mes[mesid]')) continue;
        const id = Number(node.getAttribute('mesid'));
        if (Number.isInteger(id) && id >= 0 && id <= lastMessageId()) added.add(id);
      }
    }
    for (const id of added) renderDisplay(id);
  }));
  displayObserver.observe(chat, { childList: true });
}

if (usesManagedChat()) window.addEventListener('pagehide', stopWatchingDisplays, { once: true });

export function renderAllDisplays() {
  watchMountedDisplays();
  $('#chat > .mes').each((_index, element) => {
    const messageId = Number($(element).attr('mesid'));
    if (Number.isInteger(messageId)) renderDisplay(messageId);
  });
}
