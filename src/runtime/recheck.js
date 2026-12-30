// 切换候选、编辑或打开聊天后，按正文核对并重算楼层；生成期间的改动先记下，结束后再算。
import { registeredIdsOf } from '../core.js';
import { tavern as tavernContext } from '../host.js';
import { notifier } from '../toast.js';
import { currentChatKey, guarded, hostIsGenerating, isGenerating, lastMessageId, state } from './state.js';
import { scanWorldbooks } from './declarations.js';
import {
  blocksIn,
  findParentRecord,
  initializeMissing,
  isAssistantFloor,
  isForeignAt,
  ownRecord,
  placeStatusPlaceholders,
  readFloorVariables,
  settleFloor,
  withFloorCache,
} from './floors.js';
import { renderAllDisplays, renderDisplay } from './display.js';

// 延后的改动在生成状态解除后多久内处理
const TOUCHED_POLL_MS = 1_000;

/**
 * 切换、删除候选或打开聊天后，按当前正文重算该楼层。只算之前楼层已有数据的 ID：
 * 挂载之前生成的楼层不补算；最早有数据的楼层是初始化写入的，没有上一版可接续，保持原样。
 * @returns {boolean} 是否有 ID 的数据变了
 */
export function ensureFloorConsistent(messageId) {
  return withFloorCache(() => {
    if (!isAssistantFloor(messageId) || state.decls.size === 0 || state.declsChat !== currentChatKey()) return false;
    const variables = readFloorVariables(messageId);
    const message = tavernContext().chat[messageId];
    const shifted = (message.swipe_id ?? 0) >= (state.shiftedFrom.get(message) ?? Infinity);
    const due = new Map([...state.decls].filter(([id]) => {
      if (isForeignAt(messageId, id)) return false;
      return (shifted && ownRecord(variables, id)) || findParentRecord(id, messageId) || hasBlocksThrough(id, messageId);
    }));
    if (due.size === 0) return false;
    const before = Object.fromEntries([...due.keys()].map(id => [id, JSON.stringify(variables[id])]));
    settleFloor(messageId, due);
    const after = readFloorVariables(messageId);
    return [...due.keys()].some(id => JSON.stringify(after[id]) !== before[id]);
  });
}

/** 本楼及之前的 AI 楼层正文中有该 ID 的更新块：之前楼层的数据被清除后，重算这些楼层时按正文重建（设计草稿第十一节）；挂载之前的楼层没有它的块，不补算。 */
function hasBlocksThrough(id, floor) {
  for (let index = floor; index >= 0; index -= 1) {
    const message = isAssistantFloor(index);
    if (message && blocksIn(message.message).some(block => block.id === id)) return true;
  }
  return false;
}

/** 历史楼层被改后，后续楼层的数据仍基于旧值；第一版只提示，不自动重算后续楼层。 */
function warnIfLaterFloorsDepend(messageId) {
  for (let floor = messageId + 1; floor <= lastMessageId(); floor += 1) {
    const variables = readFloorVariables(floor);
    if ([...state.decls.keys()].some(id => ownRecord(variables, id))) {
      notifier.info(`第 ${messageId} 楼的 GVU 数据已按正文重新计算，之后楼层仍基于修改前的值；如需同步后续楼层，请使用“重演楼层”`, 'GVU');
      return;
    }
  }
}

/** 有延后的改动时每秒看一次：生成状态解除且声明就绪后处理。宿主不一定发结束事件（上锁前退出，或结束事件早于解除标记）。 */
function watchTouched() {
  if (state.touchedTimer) return;
  state.touchedTimer = setInterval(() => {
    if (state.touched.size === 0) {
      clearInterval(state.touchedTimer);
      state.touchedTimer = null;
      return;
    }
    if (!isGenerating()) guarded('重算楼层', processTouched)();
  }, TOUCHED_POLL_MS);
  // node 测试中不让计时器拖住进程；浏览器中没有这个方法
  state.touchedTimer.unref?.();
}

/**
 * 右滑新建 swipe 时，SillyTavern 先把序号设到新候选、发出切换事件，之后才开始生成，期间正文仍是原候选的
 * （script.js swipe 的 overswipe 分支不清空正文）。此时按正文重算会把原候选的正文和数据写进新候选。
 */
const isPendingSwipe = message => Array.isArray(message?.swipes) && (message.swipe_id ?? 0) >= message.swipes.length;

/** 切换、删除候选或打开聊天后重算该楼层；生成期间或换聊天后的扫描完成前先记下，之后再算。 */
export function recheckFloor(messageId) {
  if (isPendingSwipe(tavernContext().chat[messageId])) return;
  if (isGenerating() || state.declsChat !== currentChatKey()) {
    // 按消息本身记：之后在它之前插入或删除了楼层时重新定位
    const message = tavernContext().chat[messageId];
    if (!message) return;
    state.touched.set(message, currentChatKey());
    watchTouched();
    return;
  }
  if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
  renderDisplay(messageId);
}

/** 重算生成期间或扫描期间记下的楼层，只处理当前聊天的；当前聊天的声明还没扫描好时留着。 */
export function processTouched() {
  const chatKey = currentChatKey();
  if (state.declsChat !== chatKey) return;
  for (const [message, touchedChat] of state.touched) {
    state.touched.delete(message);
    if (touchedChat !== chatKey) continue;
    const index = tavernContext().chat.indexOf(message);
    if (index < 0) continue;
    if (ensureFloorConsistent(index)) warnIfLaterFloorsDepend(index);
    renderDisplay(index);
  }
}

/** 酒馆编辑正文只刷新显示，沿用该候选已登记的数据。 */
export function onMessageUpdated(id) {
  const floor = Number(id);
  const message = tavernContext().chat[floor];
  if (!message || isPendingSwipe(message)) return;
  const round = state.round;
  const chatKey = currentChatKey();
  // 准备宽限期不能证明宿主已开始续写；保留迟到的收件，无关的结束事件不再结算此次编辑。
  if (round?.settleOnFinish && round.target === message && round.chatKey === chatKey && (state.preparedAt === 0 || !hostIsGenerating())) {
    round.settleOnFinish = false;
  }
  if (!isGenerating() && state.decls.size > 0 && state.declsChat === chatKey) {
    const ids = registeredIdsOf(readFloorVariables(floor));
    if (ids.some(id => state.decls.has(id))) placeStatusPlaceholders(floor, { ids });
  }
  renderDisplay(floor);
}

/** 重新扫描当前聊天的世界书，重算最后一楼并刷新显示。 */
export const refreshChat = guarded('切换聊天', async () => {
  // 不清除 state.round：该事件不一定意味着换了聊天，本轮记录自带聊天身份校验
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  // 期间又换了聊天或有更新的扫描：这次回调作废，留给后来的
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) return;
  // 先处理扫描期间记下的改动（可能改了更早的楼层），再重算最后一楼：下一轮会沿用它的数据
  if (!isGenerating()) processTouched();
  // 生成期间先记下，结束后再算：右滑新建候选时按正文重算会把原候选的数据写进新候选
  recheckFloor(lastMessageId());
  if (!isGenerating()) initializeMissing(scan.decls, lastMessageId());
  renderAllDisplays();
});
