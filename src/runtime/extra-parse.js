// 独立模型解析的流程（设计草稿第十五节）：条目分流、发起时机、写回更新块。请求本身在 ../extra-model.js。
import { hasUpdateTag, isPlotOnly, isUpdateOnly, stripStatusPlaceholders, withParsedBlocks } from '../core.js';
import { logWarn } from '../debug-log.js';
import { errorText, readExtraModel, requestUpdate } from '../extra-model.js';
import { tavern as tavernContext } from '../host.js';
import { notifier } from '../toast.js';
import { currentChatKey, guarded, lastMessageId, state } from './state.js';
import { rescanIdle } from './declarations.js';
import { activeDecls, blocksIn, isAssistantFloor, resetToParent, settleFloor, withFloorCache } from './floors.js';
import { renderDisplay } from './display.js';

// 与 MVU 的默认值相同：没有得到可用的更新块时依次重试，最多请求这么多次
const PARSE_ATTEMPTS = 3;

const splitDecls = decls => new Map([...decls].filter(([, decl]) => decl.split));

/**
 * 一次解析：目标是某条消息的当前候选。building 表示正在组装请求的提示词，此时扫描世界书按解析请求分流条目；
 * active 是本次请求中触发了更新条例的 ID，一个都没有时不必请求。
 */
function createParse(messageId, decls) {
  const message = tavernContext().chat[messageId];
  return {
    message, swipeId: message.swipe_id ?? 0, chatKey: currentChatKey(), decls,
    id: null, building: false, active: new Set(), stopped: false, idle: false, updated: false, request: null,
  };
}

/** 目标消息的楼层号；换了聊天、切换了候选或消息已删除时为 -1。 */
export function parseFloor(parse) {
  if (parse.chatKey !== currentChatKey() || (parse.message.swipe_id ?? 0) !== parse.swipeId) return -1;
  return tavernContext().chat.indexOf(parse.message);
}

/** 收到回复并结算后登记，等酒馆显示完回复再请求（onReplyRendered）：非流式回复此时还没有显示。 */
export function queueParse(messageId, decls) {
  const split = splitDecls(decls);
  // 请求出错时正文可能是空的，或只有占位的省略号
  const text = stripStatusPlaceholders(isAssistantFloor(messageId)?.message ?? '').trim();
  if (split.size > 0 && text !== '' && text !== '...') state.parse = createParse(messageId, split);
}

/**
 * 酒馆显示回复后开始解析。酒馆会等监听函数执行完才结束本次生成，其间显示停止按钮。
 * 酒馆助手刷新楼层时也发这个事件，但只带楼层号：那时其他脚本可能还在处理这条回复（如 MVU 正在请求它的额外模型），不能开始。
 */
export async function onReplyRendered(messageId, ...rest) {
  renderDisplay(messageId);
  if (rest.length > 0) await parseReply(messageId);
}

/** 开始解析已登记的这条回复；没有登记或已经开始时不动。 */
export async function parseReply(messageId) {
  const parse = state.parse;
  if (!parse || parse.request || parse.message !== tavernContext().chat[messageId]) return;
  // 解析要等一段时间，先保存回复，其间关闭页面不会丢失。候选的正文还没有同步时保存会留下空候选，跳过
  const { message } = parse;
  if (!message.swipes || message.swipes[parse.swipeId] === message.mes) await tavernContext().saveChat();
  await startParse(parse);
}

/** 解析并提示结果。 */
function startParse(parse) {
  // 先登记再开始：请求发出的事件会立即回到这里，靠它认出是自己的请求
  parse.request = Promise.resolve().then(guarded('变量解析', async () => {
    let result;
    try {
      result = await runParse(parse);
    } finally {
      state.parse = null;
    }
    const { floor, missing, failure } = result;
    if (floor >= 0) renderDisplay(floor);
    if (floor < 0) notifier.warning('回复已变化，本次变量解析作废', 'GVU');
    // 没有触发条例时由 GVU 停止请求，不是玩家停止的
    else if (parse.stopped && !parse.idle) notifier.info('已停止变量解析', 'GVU');
    else if (missing.length > 0) notifier.error(`第 ${floor} 楼的 ${missing.join('、')} 未更新：${failure}`, 'GVU 变量解析失败');
  }));
  return parse.request;
}

/**
 * 请求解析模型，把得到的更新块写进正文末尾，再按正文结算。请求期间本楼的数据是上一版的，没有得到更新块时按原有正文结算回来。
 * @returns {Promise<{floor: number, missing: string[], failure: string | null}>} missing 是触发了条例却没有得到更新块的 ID
 */
async function runParse(parse) {
  const parsed = new Map();
  let failure = null;
  const start = parseFloor(parse);
  if (start >= 0) withFloorCache(() => resetToParent(start, parse.decls));
  for (let attempt = 0; attempt < PARSE_ATTEMPTS && parseFloor(parse) >= 0; attempt += 1) {
    parse.id = `gvu-parse-${Date.now()}-${++state.parseSeq}`;
    parse.building = true;
    parse.active = new Set();
    try {
      const reply = await requestUpdate(parse.id);
      // 思考过程中可能先打了草稿，同一 ID 以最后一个能结算的块为准
      for (const block of blocksIn(reply)) {
        if (parse.decls.has(block.id) && !block.error) parsed.set(block.id, reply.slice(block.start, block.end));
      }
      failure = '模型没有返回可用的更新块';
    } catch (error) {
      if (parse.idle || parse.stopped) break;
      failure = errorText(error);
      logWarn(`变量解析请求失败（第 ${attempt + 1} 次）：${failure}`);
    } finally {
      parse.building = false;
    }
    if (parse.stopped || [...parse.active].every(id => parsed.has(id))) break;
  }
  const floor = parseFloor(parse);
  if (floor < 0) return { floor, missing: [], failure };
  const updates = [];
  if (parsed.size > 0) {
    updates.push({ message_id: floor, message: withParsedBlocks(isAssistantFloor(floor).message, parsed) });
    await setChatMessages(updates, { refresh: 'none' });
  }
  withFloorCache(() => settleFloor(floor, parse.decls, updates));
  // 写好变量后再刷新，状态栏读到的才是新数据
  if (updates.length > 0) await setChatMessages(updates, { refresh: 'affected' });
  const expected = parse.active.size > 0 || parse.idle ? parse.active : new Set(parse.decls.keys());
  const missing = [...expected].filter(id => !parsed.has(id));
  parse.updated = parsed.size > 0 && missing.length === 0;
  return { floor, missing, failure };
}

/**
 * 按请求分流世界书条目，原地删除四组条目中不该发送的（MVU 见 filter_entries.ts）。只动有 [gvu_update] 条目的 GVU 世界书：
 * - 平常的请求：开启独立模型解析时，去掉只给解析模型的条目；
 * - 解析请求：只留这些世界书，并去掉只给正文模型的条目。角色卡等其他世界书里可能有 MVU 的更新条例，不能带上。
 */
export function routeEntries(lores) {
  const parsing = state.parse?.building === true;
  if (!parsing && !readExtraModel().enabled) return;
  const books = new Set([...splitDecls(parsing ? state.parse.decls : state.decls).values()].map(decl => decl.worldbook));
  const keeps = parsing
    ? entry => books.has(entry.world) && !isPlotOnly(entry.comment)
    : entry => !books.has(entry.world) || !isUpdateOnly(entry.comment);
  for (const entries of Object.values(lores)) entries.splice(0, entries.length, ...entries.filter(keeps));
}

export function onEntriesActivated(entries) {
  if (!state.parse?.building) return;
  const books = new Set(entries.filter(entry => hasUpdateTag(entry.comment)).map(entry => entry.world));
  for (const decl of state.parse.decls.values()) if (books.has(decl.worldbook)) state.parse.active.add(decl.id);
}

/** 解析请求的提示词已组装好、即将发出：没有触发任何更新条例（如条例由关键词触发）时不发。 */
export function onPromptBuilt(_data, dryRun) {
  const parse = state.parse;
  if (dryRun || !parse?.building) return;
  parse.building = false;
  parse.idle = parse.active.size === 0;
  if (parse.idle) stopGenerationById(parse.id);
  else notifier.info('正在解析变量', 'GVU');
}

/** 重新解析最新一楼：丢弃本楼原有的更新块，按上一楼的数据重新请求。 */
export async function parseLatest() {
  await rescanIdle();
  const floor = lastMessageId();
  if (floor < 1 || !isAssistantFloor(floor)) throw new Error('最新一楼不是 AI 回复');
  const split = splitDecls(withFloorCache(() => activeDecls(state.decls, floor)));
  if (split.size === 0) throw new Error('没有可单独解析的世界书，更新条例的标题须含 [gvu_update]');
  const parse = createParse(floor, split);
  state.parse = parse;
  await startParse(parse);
  if (parse.idle) notifier.info('本楼没有触发更新条例，变量不变', 'GVU');
  else if (parse.updated) notifier.success(`已重新解析第 ${floor} 楼的变量`, 'GVU');
  await tavernContext().saveChat();
}
