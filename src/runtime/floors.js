// 楼层变量的读写与结算：找上一版数据、按正文结算更新块、初始化、补写宏读取的楼层、放置状态栏占位符。
import {
  conformData,
  extractBlocks,
  PROTOCOL_VERSION,
  readEscapedJson,
  registeredIdsOf,
  REGISTRY_KEY,
  sameData,
  settleBlocks,
  statusPlaceholder,
  stripStatusPlaceholders,
  withStatusPlaceholders,
} from '../core.js';
import { logError, logWarn } from '../debug-log.js';
import { isTauriTavern, tavern as tavernContext } from '../host.js';
import { notifier } from '../toast.js';
import { isGenerating, lastMessageId, report, reportRejections, state } from './state.js';

/**
 * 与 MVU 相同：补丁先按 JSON 解析，失败后改用 YAML（可容忍末尾多余的逗号和单引号）；都失败时报 JSON 的错误，作者更容易看懂。
 * 整段被按字符串转义的补丁在 YAML 之前还原读取，否则 YAML 会读成乱键（MVU 不处理，此时同样读不出）。
 * 数据页的源码视图也用它读取用户输入的数据。
 */
export function readJsonOrYaml(text) {
  try {
    return JSON.parse(text);
  } catch (jsonError) {
    const escaped = readEscapedJson(text);
    if (escaped !== undefined) return escaped;
    try {
      return globalThis.YAML.parse(text);
    } catch {
      throw jsonError;
    }
  }
}

export const blocksIn = text => extractBlocks(text, readJsonOrYaml);

export function readFloorVariables(messageId) {
  const cache = state.floorCache;
  if (cache?.has(messageId)) return cache.get(messageId);
  const variables = getVariables({ type: 'message', message_id: messageId });
  cache?.set(messageId, variables);
  return variables;
}

/** 在一次同步的重算或结算中复用读过的楼层变量；其中不能有等待。 */
export function withFloorCache(run) {
  if (state.floorCache) return run();
  state.floorCache = new Map();
  try {
    return run();
  } finally {
    state.floorCache = null;
  }
}

// 酒馆助手按 is_user 和旁白标志判断角色，会把 TauriTavern 的独立工具结果当成 AI 回复。
// 纯调用楼不产生普通收件事件，不能为它补正文。带可见内容的调用楼仍照常处理。
export function isToolFloor(id) {
  if (!isTauriTavern()) return false;
  const message = tavernContext().chat[id];
  if (message?.role === 'tool') return true;
  if (!message?.tool_calls?.length) return false;
  const text = message.mes?.trim();
  return (!text || text === '...') && !message.extra?.reasoning?.trim() && !message.extra?.media?.length;
}

export function isAssistantFloor(messageId) {
  // 负数在 getChatMessages 中表示倒数楼层，这里只接受实际楼层号
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId() || isToolFloor(messageId)) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === 'assistant' ? message : null;
}

/** 最后一个 AI 楼层；没有时为 -1。下一轮生成从这里接续，面板只改这一楼。 */
export function latestAssistantFloor() {
  for (let floor = lastMessageId(); floor >= 0; floor -= 1) if (isAssistantFloor(floor)) return floor;
  return -1;
}

/** 该楼是否正在酒馆的编辑框里编辑：编辑框“完成”时会用框内旧文本整条覆盖正文（SillyTavern 8172dcd public/script.js:8212 建立 #curEditTextarea）。 */
export const isEditingFloor = floor => $(`#chat .mes[mesid="${floor}"] #curEditTextarea`).length > 0;

/** 该楼层当前 swipe 中属于 GVU 的数据；没有登记时返回 null。只认自有属性。 */
export function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
}

/**
 * 取 beforeFloor 之前最近一个含该 ID 数据与登记的楼层，优先 AI 楼层。
 * 用户楼层中的数据是发送时补写或由其他扩展复制的副本，编辑更早的楼层后就过时了；
 * 只在之前没有 AI 楼层的记录时（例如初始变量写在末尾的用户楼层）才用用户楼层的记录。
 */
export function findParentRecord(id, beforeFloor) {
  let userFloorRecord = null;
  for (let floor = beforeFloor - 1; floor >= 0; floor -= 1) {
    if (isToolFloor(floor)) continue;
    const record = ownRecord(readFloorVariables(floor), id);
    if (!record) continue;
    if (isAssistantFloor(floor)) return { ...record, floor };
    userFloorRecord ??= { ...record, floor };
  }
  return userFloorRecord;
}

/** 楼层中存在同名但未登记的顶层键时，说明该键属于其他扩展。 */
function isForeignKey(variables, id) {
  return Object.hasOwn(variables, id) && !(variables[REGISTRY_KEY] && Object.hasOwn(variables[REGISTRY_KEY], id));
}

/** 从 floor 往前，最近一个含该键的楼层里它属于其他扩展：生成时据此跳过该 ID，之后重算这些楼层时同样跳过。 */
export function isForeignAt(floor, id) {
  for (let index = floor; index >= 0; index -= 1) {
    const variables = readFloorVariables(index);
    if (Object.hasOwn(variables, id)) return isForeignKey(variables, id);
  }
  return false;
}

/**
 * 清理后切换早期候选，可能只恢复了其中一楼。接续最近的记录后，仍须补算它与目标之间缺失的 AI 楼层。
 */
export function parentBase(decl, floor) {
  const parent = findParentRecord(decl.id, floor);
  let data = parent ? conformData(decl.schema, parent.data, decl.defaultData) : structuredClone(decl.defaultData);
  for (let index = parent ? parent.floor + 1 : 0; index < floor; index += 1) {
    const message = isAssistantFloor(index);
    if (!message) continue;
    // 有父层时，停用期间未登记的更新块不能混进下一轮。重载后可通过旧回复上保留的状态栏占位符识别已处理过的 ID。
    if (parent && !state.clearedIds.get(tavernContext().chat[index])?.has(decl.id) && !message.message.includes(statusPlaceholder(decl.id))) continue;
    data = settleBlocks(decl, data, blocksIn(message.message)).data;
  }
  return data;
}

/** 把各 ID 的数据连同登记写进某楼当前候选，其他键不动。返回是否有数据变了。 */
function writeRecords(floor, updates) {
  if (updates.length === 0) return false;
  const before = readFloorVariables(floor);
  const changed = updates.some(({ id, data }) => !sameData(ownRecord(before, id)?.data, data));
  updateVariablesWith(
    variables => {
      const registry = { ...(variables[REGISTRY_KEY] ?? {}) };
      for (const { id, data } of updates) {
        variables[id] = data;
        // 未登记的同名键会被当成其他扩展的
        registry[id] = { 协议: PROTOCOL_VERSION };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: 'message', message_id: floor },
  );
  state.floorCache?.delete(floor);
  return changed;
}

/**
 * 把某楼当前候选中各 ID 的数据换成上一版：作者用宏读取数据时读的正是这个候选，请求模型前它须是回复发生之前的状态。
 * 新建 swipe 时，新候选里可能已有一份从原来显示的候选整份复制来的变量；独立模型解析时，本楼可能已按原有的更新块结算过。
 */
export function resetToParent(floor, active) {
  writeRecords(floor, [...active.values()].map(decl => ({ id: decl.id, data: parentBase(decl, floor) })));
}

/** 酒馆助手的宏读取的楼层：从 floor 往前，最近一个当前候选有变量的楼层；没有时为 -1（JS-Slash-Runner 的 src/function/macro_like.ts）。 */
export function macroFloor(floor) {
  const { chat } = tavernContext();
  const variablesAt = index => chat[index].variables?.[chat[index].swipe_id ?? 0];
  while (floor >= 0 && (typeof variablesAt(floor) !== 'object' || variablesAt(floor) === null)) floor -= 1;
  return floor;
}

/**
 * 让宏读到各 ID 此刻的数据：新版 MVU 会往玩家楼层写变量，但只写自己的键，宏停在那一楼就读不到 GVU 的数据，在此补上。
 * 不写没有变量的楼层：宏会改读那一楼，反而读不到其他脚本写在更早楼层的变量。AI 楼层已有的数据不动。
 */
export function carryToMacroFloor(from, active) {
  const floor = macroFloor(from);
  if (floor < 0 || isToolFloor(floor)) return;
  const settled = isAssistantFloor(floor) ? readFloorVariables(floor) : {};
  const due = [...active.values()].filter(decl => !ownRecord(settled, decl.id) && !isForeignAt(floor, decl.id));
  writeRecords(floor, due.map(decl => ({ id: decl.id, data: parentBase(decl, floor + 1) })));
}

/**
 * 用户楼层中的 GVU 数据（发送时由基座补写，或由提示词模板、旧版 MVU 复制）按上一版数据刷新：
 * 作者用宏或 EJS 读数据时，读的是最近一个有变量的楼层，过时的副本会被发给模型。只改已有副本的已登记 ID。
 */
export function refreshCopies(floor) {
  if (isToolFloor(floor)) return;
  const variables = readFloorVariables(floor);
  const updates = [...state.decls.values()].filter(decl => ownRecord(variables, decl.id)).map(decl => [decl.id, parentBase(decl, floor)]);
  if (updates.length === 0) return;
  updateVariablesWith(
    current => {
      for (const [id, data] of updates) current[id] = data;
      return current;
    },
    { type: 'message', message_id: floor },
  );
  state.floorCache?.delete(floor);
}

/**
 * 与 MVU 相同：已挂载的 ID 在聊天中还没有数据时，立即把初始变量写入 floor，不等模型回复，出错也在发送前提示。
 * 之前的正文中已有它的更新块时（旧楼层的数据被清除），按正文重建。聊天中途挂载与新开局相同处理。
 * @returns {string[]} 写入了数据的 ID
 */
export function initializeMissing(decls, floor) {
  // TauriTavern 允许工具结果位于末楼。酒馆助手的最新消息宏会跳过这类系统楼层。
  while (floor >= 0 && isToolFloor(floor)) floor -= 1;
  if (floor < 0 || floor > lastMessageId() || decls.size === 0) return [];
  const missing = withFloorCache(() =>
    [...decls.values()].filter(decl => !isForeignAt(floor, decl.id) && !findParentRecord(decl.id, floor + 1)),
  );
  if (missing.length === 0) return [];
  const text = isAssistantFloor(floor)?.message;
  const blocks = text === undefined ? [] : blocksIn(text);
  const updates = withFloorCache(() =>
    missing.map(decl => {
      // 写在 AI 楼层时连同本楼的块一起结算
      return { id: decl.id, data: settleBlocks(decl, parentBase(decl, floor), blocks).data };
    }),
  );
  const changed = writeRecords(floor, updates);
  // 生成前的初始化不改正文：续写会读取该楼正文，等收到回复结算时再补
  if (text !== undefined && !isGenerating()) placeStatusPlaceholders(floor, { dataChanged: changed });
  return updates.map(update => update.id);
}

/**
 * 在 AI 楼层当前回复末尾放好本楼已登记 ID 的状态栏占位符（对标 MVU 在回复末尾补 <StatusPlaceHolderImpl/>），开场白除外。
 * 状态栏只在楼层显示时读一次数据：dataChanged 为真时，正文没变也刷新已显示的楼层。
 * @param {object[]} [options.batch] 传入时只收集更新，由调用方写回并刷新
 */
export function placeStatusPlaceholders(messageId, { ids, batch, dataChanged = false } = {}) {
  // 开场白是角色卡写好的正文，有的卡按开场白原文挂载自己的开场页，补了占位符就认不出；与 MVU 相同，开场白不补（第六节）
  if (messageId === 0) return;
  const message = isAssistantFloor(messageId);
  // 新建 swipe 时切换事件早于生成，此时正文为空：不往空候选里补占位符
  if (!message || stripStatusPlaceholders(message.message).trim() === '') return;
  const next = withStatusPlaceholders(message.message, ids ?? registeredIdsOf(readFloorVariables(messageId)));
  // 正在编辑的楼层不刷新，以免冲掉编辑框；编辑结束时酒馆会重新显示
  const stale = dataChanged && !isEditingFloor(messageId) && retrieveDisplayedMessage(messageId).length > 0;
  if (next === message.message && !stale) return;
  const update = { message_id: messageId, message: next };
  if (batch) {
    batch.push(update);
    return;
  }
  setChatMessages([update], { refresh: 'affected' }).catch(error => {
    logError(`第 ${messageId} 楼刷新状态栏失败`, error);
    notifier.error(`第 ${messageId} 楼的状态栏刷新失败`, 'GVU');
  });
}

/** 本轮生效的各 ID：与其他扩展的同名键冲突的跳过。 */
export function activeDecls(decls, foreignFloor) {
  const active = new Map();
  for (const decl of decls.values()) {
    if (isForeignAt(foreignFloor, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书“${decl.worldbook}”未加载`]);
      continue;
    }
    active.set(decl.id, decl);
  }
  return active;
}

/**
 * 与 MVU 相同：某个 AI 楼层当前 swipe 的数据 = 上一版数据 + 本楼正文中的全部更新块，按正文从头算，写入该楼层的变量。
 * 结果只取决于正文和之前的楼层，重复结算不会重复生效。续写也从头算：SillyTavern 写回的续写前缀若被提示词正则去掉了旧块，旧块的效果随之消失（MVU 同样如此）。
 * @param {Map<string, object>} decls 要结算的声明；未列出的 ID 保持原样
 * @param {object[]} [batch] 收集正文更新和待刷新的楼层，由调用方一次写回并刷新
 * @returns {boolean} 是否所有 ID 都已处理（有 ID 因同名外部键跳过时为假）
 */
export function settleFloor(messageId, decls, batch) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return true;
  const blocks = blocksIn(message.message);
  const updates = [];
  let complete = true;
  for (const decl of decls.values()) {
    if (isForeignAt(messageId, decl.id)) {
      complete = false;
      continue;
    }
    const result = settleBlocks(decl, parentBase(decl, messageId), blocks);
    reportRejections(decl.id, messageId, result.rejected);
    // 被忽略的只是写入值的一部分，指令已执行，记下供调试页查看，不弹提示
    for (const { operation, reason } of result.ignored) logWarn(`${decl.id} 第 ${messageId} 楼的写入值有部分被忽略：${reason}`, operation);
    updates.push({ id: decl.id, data: result.data });
  }
  if (updates.length === 0) return complete;
  const dataChanged = writeRecords(messageId, updates);
  placeStatusPlaceholders(messageId, { batch, dataChanged });
  return complete;
}
