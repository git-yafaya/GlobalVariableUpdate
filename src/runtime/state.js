// 运行时共用的状态，以及只依赖状态的判断和提示：聊天身份、是否正在生成、合并提示、统一的出错处理。
import { logError, logWarn, readableReason } from '../debug-log.js';
import { hostWindow, tavern as tavernContext } from '../host.js';
import { notifier } from '../toast.js';

// GVU 生成前准备结束后，SillyTavern 还要等服务器响应（pingServer）才设置自己的生成状态；这段时间仍算生成中
const PREPARE_GRACE_MS = 10_000;

/** 撤销提示最多列出的条数，其余合并为“等共 N 条” */
const MAX_REJECTION_LINES = 3;

export const state = {
  /** @type {Map<string, object>} 当前聊天生效的声明，键为 ID */
  decls: new Map(),
  /** decls 属于哪个聊天；换了聊天、新的扫描完成之前不用旧聊天的声明 */
  declsChat: null,
  /** 上次扫描时可读的全局名单和世界书保存次数，供变量页核对。 */
  scannedBooks: [],
  scannedVersion: -1,
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: new Set(),
  /** 已提示过的被撤销指令（聊天身份 + 内容），重算同一楼时不再弹出 */
  rejectionsShown: new Set(),
  /** 等待合并成一条提示的被撤销指令 */
  pendingRejections: [],
  rejectionTimer: null,
  /** 生成期间待核对的楼层：消息本身 → 聊天身份，生成结束后回查 */
  touched: new Map(),
  /** 删除候选后，助手的变量没有前移。从这个槽位起，已有登记不能证明数据属于当前正文。 */
  shiftedFrom: new WeakMap(),
  /** 本轮生成开始时生效的 ID 与目标；结算时只认这一组 */
  round: null,
  /** 独立模型解析：等待显示后开始或正在进行的一次，见 createParse */
  parse: null,
  parseSeq: 0,
  /** 生成前准备的序号，较早的准备不能覆盖较新的一轮 */
  roundSeq: 0,
  /** 生成前正在准备本轮：SillyTavern 在这之后才设置自己的生成状态 */
  preparing: false,
  /** 准备本轮结束的时刻；到生成结束前的一小段时间仍算生成中（PREPARE_GRACE_MS） */
  preparedAt: 0,
  /** 世界书扫描的序号，较早发起的扫描不能覆盖较新的结果 */
  scanSeq: 0,
  /** 已在内存中清除、尚未确认保存的 ID：聊天身份 → (ID → 发起清除的序号) */
  pendingClear: new Map(),
  clearSeq: 0,
  /** 一次重算中读过的楼层变量；酒馆助手每次读取都会复制整楼变量 */
  floorCache: null,
  /** 延后的改动等生成状态解除的计时器：宿主没有发结束事件（上锁前退出、结束后才解除标记）时也能处理 */
  touchedTimer: null,
  /** 清理时只记下受影响的楼层和 ID，不保留数据副本，也不写入聊天。 */
  clearedIds: new WeakMap(),
};

/**
 * 当前聊天的身份。getCurrentChatId 只给聊天文件名，不同角色可以有同名聊天，须带上角色或群组。
 * @returns {string | null}
 */
export function currentChatKey() {
  const context = tavernContext();
  const chatId = context.getCurrentChatId?.();
  if (!chatId) return null;
  if (context.groupId) return `group:${context.groupId}:${chatId}`;
  return `char:${context.characters?.[context.characterId]?.avatar ?? context.characterId}:${chatId}`;
}

/** 聊天中最后一个楼层号；空聊天为 -1。不用酒馆助手的末楼函数：它会跳过正在生成的候选。 */
export function lastMessageId() {
  return tavernContext().chat.length - 1;
}

/** 当前聊天有解析请求还没有写回。 */
const isParsing = () => Boolean(state.parse?.request) && state.parse.chatKey === currentChatKey();

export const hostIsGenerating = () => hostWindow.document?.body?.dataset?.generating === 'true';

/**
 * 是否正在生成：GVU 准备本轮期间，或 SillyTavern 自己的生成状态
 * （deactivateSendButtons 设置，解除界面锁定时清除；它在生成前事件之后才设置）。
 */
export function isGenerating() {
  return state.preparing || isParsing() || Date.now() - state.preparedAt < PREPARE_GRACE_MS || hostIsGenerating();
}

/** 维护操作的前提：没有在生成，且当前聊天的世界书已读取。 */
export function assertIdle() {
  if (isGenerating()) throw new Error('正在生成回复，请在生成结束后再试');
  if (state.declsChat !== currentChatKey()) throw new Error('世界书尚未读取完成，请稍后再试');
}

/** 被撤销的指令合并成一条提示：同一楼的同一条只提示一次，重演多个楼层时也只弹一次。 */
export function reportRejections(id, messageId, rejected) {
  for (const { operation, reason } of rejected) {
    logWarn(`${id} 第 ${messageId} 楼的指令被撤销：${reason}`, operation);
    const path = typeof operation?.path === 'string' ? ` ${operation.path}` : '';
    const line = `${id} 第 ${messageId} 楼${path}：${reason}`;
    const key = `${currentChatKey()}\n${line}`;
    if (state.rejectionsShown.has(key)) continue;
    state.rejectionsShown.add(key);
    state.pendingRejections.push(line);
  }
  if (state.pendingRejections.length > 0 && state.rejectionTimer === null) state.rejectionTimer = setTimeout(flushRejections, 0);
}

function flushRejections() {
  state.rejectionTimer = null;
  const lines = state.pendingRejections.splice(0);
  if (lines.length === 0) return;
  const rest = lines.length > MAX_REJECTION_LINES ? `；等共 ${lines.length} 条` : '';
  notifier.warning(lines.slice(0, MAX_REJECTION_LINES).join('；') + rest, 'GVU 指令已撤销');
}

export function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier.warning(problem, 'GVU');
    logWarn(problem);
  }
}

export function guarded(name, handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      logError(`${name}失败`, error);
      notifier.error(`${name}失败：${readableReason(error)}`, 'GVU');
    }
  };
}
