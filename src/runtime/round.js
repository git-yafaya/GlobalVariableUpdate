// 一轮生成：生成前初始化并确定目标楼层，收到回复后整理排版并结算，停止、失败和删除候选时收尾；发送前去掉提示词中的占位符。
import { stripStatusPlaceholders } from '../core.js';
import { readExtraModel } from '../extra-model.js';
import { tavern as tavernContext } from '../host.js';
import { tidyText } from '../tidy.js';
import { currentChatKey, isGenerating, lastMessageId, report, state } from './state.js';
import { scanWorldbooks } from './declarations.js';
import {
  activeDecls,
  carryToMacroFloor,
  initializeMissing,
  isAssistantFloor,
  isToolFloor,
  macroFloor,
  resetToParent,
  settleFloor,
  withFloorCache,
} from './floors.js';
import { renderDisplay } from './display.js';
import { ensureFloorConsistent, processTouched, recheckFloor } from './recheck.js';
import { parseFloor, parseReply, queueParse } from './extra-parse.js';

const SKIPPED_GENERATION_TYPES = new Set(['quiet', 'impersonate']);
// 在末楼上原地生成的类型；重新生成另行判断
const REPLACING_GENERATION_TYPES = new Set(['swipe', 'continue']);
// 收到消息事件中不是模型回复的类型（script.js 开场白、slash-commands.js /sendas 等命令）
// 扩展插入的消息（extension）一般也不是；同层卡写入的回复例外，见 isCardReply
const NON_REPLY_TYPES = new Set(['command', 'first_message', 'extension']);

/** 发送前从提示词中去掉状态栏占位符，与 MVU 清理自己的占位符相同；对话补全改消息数组，文本补全改整段提示词。 */
export function stripPlaceholdersFromChat({ chat }) {
  for (const message of chat ?? []) {
    if (typeof message.content === 'string') message.content = stripStatusPlaceholders(message.content);
    else if (Array.isArray(message.content)) {
      for (const part of message.content) if (typeof part?.text === 'string') part.text = stripStatusPlaceholders(part.text);
    }
  }
}

export function stripPlaceholdersFromText(data) {
  if (typeof data?.prompt === 'string') data.prompt = stripStatusPlaceholders(data.prompt);
}

/**
 * 生成前：初始化还没有数据的 ID，确定目标楼层，记下本轮生效的声明。不向提示词附加内容：
 * 世界书在这之后才被扫描，作者用宏或 EJS 读到的已是初始化后的数据。
 */
export async function onGenerationAfterCommands(type, option, dryRun) {
  // 并行的 quiet 生成也会走到这里，不能清掉正在进行的一轮
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  // 酒馆助手的 generate、generateRaw 也发这个事件，选项是空对象（酒馆自己发的总带选项）。
  // GVU 自己的解析请求，以及回复到达后、结算和解析完成前其他脚本的请求（如 MVU 的额外模型解析），都不是新的一轮
  const byHelper = Object.keys(option ?? {}).length === 0;
  if (byHelper && ((state.parse && parseFloor(state.parse) >= 0) || awaitsSettling(state.round))) return;
  // 上一条回复还在解析时先等它写完，本轮才能读到最新的数据
  if (state.parse?.request) await state.parse.request;
  state.parse = null;
  state.round = null;
  const seq = ++state.roundSeq;
  // 聊天身份在第一次等待之前固定：等待期间换了聊天，本轮作废
  const chatKey = currentChatKey();
  state.preparing = true;
  try {
    await prepareRound(type, seq, chatKey, byHelper);
  } finally {
    if (seq === state.roundSeq && state.preparing) {
      state.preparing = false;
      // 酒馆助手的请求不经过 pingServer，没有这段等待
      if (!byHelper) state.preparedAt = Date.now();
    }
  }
}

async function prepareRound(type, seq, chatKey, byHelper) {
  const scan = await scanWorldbooks();
  if (seq !== state.roundSeq || currentChatKey() !== chatKey) return;
  const chat = tavernContext().chat;
  const last = chat.length - 1;
  // 重新生成会删掉末尾的非用户楼（含 /sys 旁白），在原楼号写入新回复（script.js Generate 中删除末楼的分支）
  const replacesLast =
    type === 'regenerate' ? last >= 0 && !chat[last].is_user : REPLACING_GENERATION_TYPES.has(type) && Boolean(isAssistantFloor(last));
  // 重新生成时末楼会被删掉，从它之前看
  const foreignFloor = type === 'regenerate' && replacesLast ? last - 1 : last;
  // 初始变量写在本轮回复之前的楼层：原地生成时写到目标的上一楼，结算时从那里接续
  initializeMissing(scan.decls, replacesLast ? last - 1 : last);
  const active = withFloorCache(() => activeDecls(scan.decls, foreignFloor));
  withFloorCache(() => {
    if (type === 'swipe' && replacesLast && macroFloor(last) === last) resetToParent(last, active);
    else carryToMacroFloor(foreignFloor, active);
  });
  // 目标按消息本身记：生成期间删除或插入了更早的楼层时重新定位。新回复是本轮开始时还不存在的消息（重新生成时被删的旧末楼也算已有）
  const round = {
    chatKey,
    target: replacesLast && type !== 'regenerate' ? chat[last] : null,
    existing: new WeakSet(chat),
    settleOnFinish: type === 'continue' && replacesLast,
    decls: active,
    byHelper,
    ready: true,
  };
  // 原地生成的候选序号（新建 swipe 时 SillyTavern 已先把序号设为新候选的位置）：收到回复时当前候选须仍是它
  if (round.target) round.swipeId = chat[last].swipe_id ?? 0;
  // 空集合也要记下：本轮没有生效的 ID 时，新回复中的块一律不结算
  state.round = round;
}

/** 玩家的消息在生成前准备之后才放进聊天。显示时 MVU 已在这一楼写完自己的变量，此时补上，显示和提示词中的宏都能读到。 */
export function onUserMessageRendered(messageId) {
  const floor = Number(messageId);
  if (floor !== lastMessageId() || state.declsChat !== currentChatKey()) return;
  // 没有开场白的聊天，准备时还没有楼层可写初始变量
  initializeMissing(state.decls, floor);
  withFloorCache(() => carryToMacroFloor(floor, state.decls));
}

/** 本轮原地生成的目标楼层号；不是原地生成或目标已被删除时为 -1。 */
const targetFloorOf = round => (round.target ? tavernContext().chat.indexOf(round.target) : -1);

/**
 * 同层卡用酒馆助手的 generate 取得正文，再用 createChatMessages 写进聊天，事件类型是 extension。
 * 绘图扩展插入的图片也是这个类型，靠附带的媒体区分。
 */
const isCardReply = (round, messageId, type) =>
  type === 'extension' && round.byHelper && Boolean(isAssistantFloor(messageId)) && !tavernContext().chat[messageId].extra?.media?.length;

/**
 * 收到的回复是否是本轮的目标。命令插入的消息和开场白不是本轮的回复。
 * 不是原地生成时，新回复是本轮开始时还不存在的消息：迟到的历史楼收件不会被当成本轮回复。
 */
function matchesRound(round, messageId, type) {
  if (!round?.ready || round.chatKey !== currentChatKey()) return false;
  if (NON_REPLY_TYPES.has(type) && !isCardReply(round, messageId, type)) return false;
  const message = tavernContext().chat[messageId];
  if (round.target) return message === round.target;
  return Boolean(message) && !round.existing.has(message);
}

/** 本轮是否还有回复等着结算：原地生成的目标还在，或新回复已写进聊天。 */
function awaitsSettling(round) {
  if (!round?.ready || round.chatKey !== currentChatKey()) return false;
  if (round.target) return targetFloorOf(round) >= 0;
  const last = lastMessageId();
  return Boolean(isAssistantFloor(last)) && !round.existing.has(tavernContext().chat[last]);
}

/**
 * 生成结束、停止或失败：重算生成期间被改动的楼层。
 * 流式续写出错时不会再收到回复（script.js onErrorStreaming），正文已写好，在此先结算；之后收到回复再算一遍，结果相同。
 */
export function onGenerationFinished() {
  state.preparedAt = 0;
  const round = state.round;
  if (round?.settleOnFinish && round.chatKey === currentChatKey()) {
    const floor = targetFloorOf(round);
    if (floor >= 0) settleRound(round, floor);
  }
  processTouched();
}

/** 停止：准备本轮尚未完成时本轮作废（普通的结束事件可能来自并行的 quiet 生成，不据此作废）。酒馆助手停止自己的请求时带请求编号。 */
export function onGenerationStopped(generationId) {
  if (state.parse?.request && (generationId === undefined || generationId === state.parse.id)) state.parse.stopped = true;
  if (state.preparing) {
    state.preparing = false;
    state.round = null;
    state.roundSeq += 1;
  }
  onGenerationFinished();
}

/**
 * 按本轮生效的 ID 结算目标楼层。原地生成（新建 swipe、续写）的候选已被删除、换了位置或已切走时不结算，改为重算当前候选并提示。
 * @returns {boolean} 是否按本轮结算了
 */
function settleRound(round, messageId) {
  if (round.target) {
    const target = tavernContext().chat[messageId];
    if (round.lost || target !== round.target || (target.swipe_id ?? 0) !== round.swipeId) {
      if (round.decls.size > 0) report([`第 ${messageId} 楼生成期间候选回复有变化，GVU 没有结算这次回复，请核对数据`]);
      ensureFloorConsistent(messageId);
      return false;
    }
  }
  withFloorCache(() => settleFloor(messageId, round.decls));
  return true;
}

/** 收到回复：先按设置整理排版。属于本轮的目标楼层时按本轮生效的 ID 结算，其余情况（开场白、命令插入的消息等）只重算已生效的 ID。 */
export async function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type) || isToolFloor(messageId)) return;
  // 开场白和命令插入的消息不是模型写的，不整理
  if (!NON_REPLY_TYPES.has(type)) await tidyReply(messageId);
  const round = state.round;
  if (matchesRound(round, messageId, type)) {
    state.round = null;
    state.preparedAt = 0;
    state.touched.delete(tavernContext().chat[messageId]);
    if (settleRound(round, messageId) && readExtraModel().enabled) queueParse(messageId, round.decls);
  } else if (!round || round.chatKey !== currentChatKey() || !isGenerating()) {
    // 生成失败时收不到回复，本轮会一直留着；生成结束后插入的消息与没有本轮时相同处理
    ensureFloorConsistent(messageId);
  }
  // 生成期间同一聊天中插入的消息（如其他扩展插入的）：它不是本轮的目标，不结算
  renderDisplay(messageId);
  // 同层卡写入的回复此时已经显示，随后的显示事件又不带类型，在此直接开始解析
  if (type === 'extension') await parseReply(messageId);
}

/** 按设置整理回复的排版。在结算前完成，结算读到的就是整理后的正文。 */
async function tidyReply(messageId) {
  const message = isAssistantFloor(messageId);
  if (!message) return;
  const next = tidyText(message.message, isTidyOn);
  if (next !== message.message) await setChatMessages([{ message_id: messageId, message: next }], { refresh: 'affected' });
}

/** 某项排版整理是否开启：存在脚本变量中，默认开启。 */
export const isTidyOn = key => getVariables({ type: 'script' })?.[key] !== false;

export function setTidy(key, on) {
  updateVariablesWith(
    variables => {
      variables[key] = on;
      return variables;
    },
    { type: 'script' },
  );
}

/** 删除候选：删除当前候选时，SillyTavern 先发删除事件、之后才把新候选的正文同步过来，留给随后的切换事件重算。 */
export function onSwipeDeleted({ messageId, swipeId }) {
  // 正在续写的候选前面被删了一个，它的序号前移；它自己被删时本轮不再结算
  const round = state.round;
  if (round?.target && round.chatKey === currentChatKey() && targetFloorOf(round) === messageId) {
    if (swipeId < round.swipeId) round.swipeId -= 1;
    else if (swipeId === round.swipeId) round.lost = true;
  }
  const message = tavernContext().chat[messageId];
  if (message) state.shiftedFrom.set(message, Math.min(swipeId, state.shiftedFrom.get(message) ?? Infinity));
  if (message && Array.isArray(message.swipes) && message.mes !== message.swipes[message.swipe_id ?? 0]) return;
  recheckFloor(messageId);
}
