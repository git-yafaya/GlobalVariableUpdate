// GVU 运行时：在酒馆助手脚本中扫描世界书、初始化数据、结算更新块并显示数据。不向提示词附加任何内容，发给模型的内容都由世界书决定。
import { logError, logWarn, readableReason } from './debug-log.js';
import { errorText, readExtraModel, requestUpdate } from './extra-model.js';
import { hostWindow, isTauriTavern, markWorldbookChanged, tavern as tavernContext, usesManagedChat, worldbookRevision } from './host.js';
import { notifier } from './toast.js';
import { tidyText } from './tidy.js';
import {
  PROTOCOL_VERSION,
  REGISTRY_KEY,
  clearRegisteredIds,
  conformData,
  countRegisteredIds,
  extractBlocks,
  editPatch,
  hasUpdateTag,
  isPlotOnly,
  isUpdateOnly,
  matchEntryComment,
  parseStructureEntry,
  readEscapedJson,
  registeredIdsOf,
  sameData,
  statusPlaceholder,
  stripStatusPlaceholders,
  withStatusPlaceholders,
  renderData,
  applyPatch,
  settleBlocks,
  withEditedPatch,
  withParsedBlocks,
} from './core.js';

const DISPLAY_CLASS = 'gvu-data';
const STYLE_ID = 'gvu-style';
const DISPLAY_SETTING_KEY = 'gvu_show_data';
const SKIPPED_GENERATION_TYPES = new Set(['quiet', 'impersonate']);
// 在末楼上原地生成的类型；重新生成另行判断
const REPLACING_GENERATION_TYPES = new Set(['swipe', 'continue']);
// 收到消息事件中不是模型回复的类型（script.js 开场白、slash-commands.js /sendas 等命令）
// 扩展插入的消息（extension）一般也不是；同层卡写入的回复例外，见 isCardReply
const NON_REPLY_TYPES = new Set(['command', 'first_message', 'extension']);
// GVU 生成前准备结束后，SillyTavern 还要等服务器响应（pingServer）才设置自己的生成状态；这段时间仍算生成中
const PREPARE_GRACE_MS = 10_000;
// 延后的改动在生成状态解除后多久内处理
const TOUCHED_POLL_MS = 1_000;
const CLEAR_SAVE_ATTEMPTS = 3;
// 与 MVU 的默认值相同：没有得到可用的更新块时依次重试，最多请求这么多次
const PARSE_ATTEMPTS = 3;

const state = {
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
 * 与 MVU 读取 [InitVar] 相同：先用酒馆助手的 substitudeMacros 展开宏，再用酒馆助手自带的 YAML 解析（JSON 也是合法的 YAML）。
 * shortcut: 每次扫描世界书（每轮生成前、换聊天时）都会展开一次，{{random}} 每次不同、{{setvar}} 会重复执行；作者要用这类宏时改为只在建树时读取。
 */
const readInitVar = text => globalThis.YAML.parse(substitudeMacros(text));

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

const blocksIn = text => extractBlocks(text, readJsonOrYaml);

/** 撤销提示最多列出的条数，其余合并为“等共 N 条” */
const MAX_REJECTION_LINES = 3;

/** 被撤销的指令合并成一条提示：同一楼的同一条只提示一次，重演多个楼层时也只弹一次。 */
function reportRejections(id, messageId, rejected) {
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

function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier.warning(problem, 'GVU');
    logWarn(problem);
  }
}

const hostIsGenerating = () => hostWindow.document?.body?.dataset?.generating === 'true';

/**
 * 是否正在生成：GVU 准备本轮期间，或 SillyTavern 自己的生成状态
 * （deactivateSendButtons 设置，解除界面锁定时清除；它在生成前事件之后才设置）。
 */
export function isGenerating() {
  return state.preparing || isParsing() || Date.now() - state.preparedAt < PREPARE_GRACE_MS || hostIsGenerating();
}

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

/**
 * GVU 只读全局世界书：GVU 世界书按作者协议在全局世界书中开启，角色卡和聊天绑定的世界书与 GVU 无关，不读取。
 * @returns {string[]}
 */
const activeWorldbookNames = () => [...new Set(getGlobalWorldbookNames())];

function availableBooks() {
  const known = new Set(getWorldbookNames());
  return activeWorldbookNames().filter(name => known.has(name));
}

/**
 * 世界书页列出的书：与扫描时相同，只有开启的全局世界书。
 * @returns {{name: string}[]}
 */
export const mountedWorldbooks = () => activeWorldbookNames().map(name => ({ name }));

/** 编辑页需要的条目信息：酒馆助手的条目把标题叫 name。 */
const entryInfo = entry => ({ uid: entry.uid, comment: entry.name, content: entry.content });

/**
 * 扫描开启的全局世界书，收集 GVU 声明；同一 ID 只加载先出现的一本。
 * @returns {Promise<{decls: Map<string, object>, mentioned: Set<string>, problems: string[], failed: string[], seq: number, declared: object[]}>}
 * mentioned 是生效世界书中出现过结构条目的全部 ID（含未通过校验的），failed 是读取失败的世界书；
 * declared 按读到的顺序列出每个结构条目、同书同 ID 的初始变量条目，以及未加载的原因（error 或 shadowedBy）
 */
async function scanWorldbooks({ quiet = false } = {}) {
  // shortcut: 每次生成都重新读取世界书，聊天很长或世界书很多时再按 WORLDINFO_UPDATED 做缓存
  // quiet 不递增序号：结构页的读取不能让正在进行的重演、重新读取初始变量等操作作废；期间有别的扫描时不写回结果
  const seq = quiet ? state.scanSeq : ++state.scanSeq;
  const chatKey = currentChatKey();
  const decls = new Map();
  const mentioned = new Set();
  const problems = [];
  const failed = [];
  const declared = [];
  // 全局名单中可能还留着已删除的书，里面没有 GVU 条目，不读也不提示
  const names = availableBooks();
  const version = worldbookRevision;
  for (const name of names) {
    let entries;
    try {
      entries = await getWorldbook(name);
    } catch (error) {
      failed.push(name);
      problems.push(`读取世界书“${name}”失败：${error.message}`);
      continue;
    }
    // 启用的条目中有 [gvu_update] 时，这本书可以交给独立模型解析
    const split = entries.some(entry => entry.enabled !== false && hasUpdateTag(entry.name));
    const inits = new Map();
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      // 与 MVU 相同：同一 ID 的多条初始变量按条目顺序合并
      if (matched?.kind === 'init') inits.set(matched.id, [...(inits.get(matched.id) ?? []), entry]);
    }
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== 'structure') continue;
      mentioned.add(matched.id);
      const initEntries = inits.get(matched.id) ?? [];
      const item = { id: matched.id, worldbook: name, structure: entryInfo(entry), inits: initEntries.map(entryInfo), error: null, shadowedBy: null };
      declared.push(item);
      const result = parseStructureEntry(entry.content, matched.id, initEntries.length > 0 ? initEntries.map(init => init.content) : null, readInitVar);
      if (!result.ok) {
        item.error = result.error;
        problems.push(`世界书“${name}”的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        item.shadowedBy = existing.worldbook;
        problems.push(`ID ${result.decl.id} 同时由“${existing.worldbook}”和“${name}”声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name, split });
    }
  }
  if (seq === state.scanSeq && currentChatKey() === chatKey) {
    report(problems);
    state.decls = decls;
    state.declsChat = chatKey;
    state.scannedBooks = names;
    state.scannedVersion = version;
  }
  return { decls, mentioned, problems, failed, seq, declared };
}

/** 聊天中最后一个楼层号；空聊天为 -1。不用酒馆助手的末楼函数：它会跳过正在生成的候选。 */
export function lastMessageId() {
  return tavernContext().chat.length - 1;
}

function readFloorVariables(messageId) {
  const cache = state.floorCache;
  if (cache?.has(messageId)) return cache.get(messageId);
  const variables = getVariables({ type: 'message', message_id: messageId });
  cache?.set(messageId, variables);
  return variables;
}

/** 在一次同步的重算或结算中复用读过的楼层变量；其中不能有等待。 */
function withFloorCache(run) {
  if (state.floorCache) return run();
  state.floorCache = new Map();
  try {
    return run();
  } finally {
    state.floorCache = null;
  }
}

/** 该楼层当前 swipe 中属于 GVU 的数据；没有登记时返回 null。只认自有属性。 */
function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
}

/**
 * 取 beforeFloor 之前最近一个含该 ID 数据与登记的楼层，优先 AI 楼层。
 * 用户楼层中的数据是发送时补写或由其他扩展复制的副本，编辑更早的楼层后就过时了；
 * 只在之前没有 AI 楼层的记录时（例如初始变量写在末尾的用户楼层）才用用户楼层的记录。
 */
function findParentRecord(id, beforeFloor) {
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
function isForeignAt(floor, id) {
  for (let index = floor; index >= 0; index -= 1) {
    const variables = readFloorVariables(index);
    if (Object.hasOwn(variables, id)) return isForeignKey(variables, id);
  }
  return false;
}

/**
 * 清理后切换早期候选，可能只恢复了其中一楼。接续最近的记录后，仍须补算它与目标之间缺失的 AI 楼层。
 */
function parentBase(decl, floor) {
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
 * 与 MVU 相同：已挂载的 ID 在聊天中还没有数据时，立即把初始变量写入 floor，不等模型回复，出错也在发送前提示。
 * 之前的正文中已有它的更新块时（旧楼层的数据被清除），按正文重建。聊天中途挂载与新开局相同处理。
 * @returns {string[]} 写入了数据的 ID
 */
function initializeMissing(decls, floor) {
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
function placeStatusPlaceholders(messageId, { ids, batch, dataChanged = false } = {}) {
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

/** 发送前从提示词中去掉状态栏占位符，与 MVU 清理自己的占位符相同；对话补全改消息数组，文本补全改整段提示词。 */
function stripPlaceholdersFromChat({ chat }) {
  for (const message of chat ?? []) {
    if (typeof message.content === 'string') message.content = stripStatusPlaceholders(message.content);
    else if (Array.isArray(message.content)) {
      for (const part of message.content) if (typeof part?.text === 'string') part.text = stripStatusPlaceholders(part.text);
    }
  }
}

function stripPlaceholdersFromText(data) {
  if (typeof data?.prompt === 'string') data.prompt = stripStatusPlaceholders(data.prompt);
}

// 酒馆助手按 is_user 和旁白标志判断角色，会把 TauriTavern 的独立工具结果当成 AI 回复。
// 纯调用楼不产生普通收件事件，不能为它补正文。带可见内容的调用楼仍照常处理。
function isToolFloor(id) {
  if (!isTauriTavern()) return false;
  const message = tavernContext().chat[id];
  if (message?.role === 'tool') return true;
  if (!message?.tool_calls?.length) return false;
  const text = message.mes?.trim();
  return (!text || text === '...') && !message.extra?.reasoning?.trim() && !message.extra?.media?.length;
}

function isAssistantFloor(messageId) {
  // 负数在 getChatMessages 中表示倒数楼层，这里只接受实际楼层号
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId() || isToolFloor(messageId)) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === 'assistant' ? message : null;
}

/**
 * 生成前：初始化还没有数据的 ID，确定目标楼层，记下本轮生效的声明。不向提示词附加内容：
 * 世界书在这之后才被扫描，作者用宏或 EJS 读到的已是初始化后的数据。
 */
async function onGenerationAfterCommands(type, option, dryRun) {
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

/**
 * 把某楼当前候选中各 ID 的数据换成上一版：作者用宏读取数据时读的正是这个候选，请求模型前它须是回复发生之前的状态。
 * 新建 swipe 时，新候选里可能已有一份从原来显示的候选整份复制来的变量；独立模型解析时，本楼可能已按原有的更新块结算过。
 */
function resetToParent(floor, active) {
  writeRecords(floor, [...active.values()].map(decl => ({ id: decl.id, data: parentBase(decl, floor) })));
}

/** 酒馆助手的宏读取的楼层：从 floor 往前，最近一个当前候选有变量的楼层；没有时为 -1（JS-Slash-Runner 的 src/function/macro_like.ts）。 */
function macroFloor(floor) {
  const { chat } = tavernContext();
  const variablesAt = index => chat[index].variables?.[chat[index].swipe_id ?? 0];
  while (floor >= 0 && (typeof variablesAt(floor) !== 'object' || variablesAt(floor) === null)) floor -= 1;
  return floor;
}

/**
 * 让宏读到各 ID 此刻的数据：新版 MVU 会往玩家楼层写变量，但只写自己的键，宏停在那一楼就读不到 GVU 的数据，在此补上。
 * 不写没有变量的楼层：宏会改读那一楼，反而读不到其他脚本写在更早楼层的变量。AI 楼层已有的数据不动。
 */
function carryToMacroFloor(from, active) {
  const floor = macroFloor(from);
  if (floor < 0 || isToolFloor(floor)) return;
  const settled = isAssistantFloor(floor) ? readFloorVariables(floor) : {};
  const due = [...active.values()].filter(decl => !ownRecord(settled, decl.id) && !isForeignAt(floor, decl.id));
  writeRecords(floor, due.map(decl => ({ id: decl.id, data: parentBase(decl, floor + 1) })));
}

/** 玩家的消息在生成前准备之后才放进聊天。显示时 MVU 已在这一楼写完自己的变量，此时补上，显示和提示词中的宏都能读到。 */
function onUserMessageRendered(messageId) {
  const floor = Number(messageId);
  if (floor !== lastMessageId() || state.declsChat !== currentChatKey()) return;
  // 没有开场白的聊天，准备时还没有楼层可写初始变量
  initializeMissing(state.decls, floor);
  withFloorCache(() => carryToMacroFloor(floor, state.decls));
}

/** 本轮生效的各 ID：与其他扩展的同名键冲突的跳过。 */
function activeDecls(decls, foreignFloor) {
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

const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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
 * 与 MVU 相同：某个 AI 楼层当前 swipe 的数据 = 上一版数据 + 本楼正文中的全部更新块，按正文从头算，写入该楼层的变量。
 * 结果只取决于正文和之前的楼层，重复结算不会重复生效。续写也从头算：SillyTavern 写回的续写前缀若被提示词正则去掉了旧块，旧块的效果随之消失（MVU 同样如此）。
 * @param {Map<string, object>} decls 要结算的声明；未列出的 ID 保持原样
 * @param {object[]} [batch] 收集正文更新和待刷新的楼层，由调用方一次写回并刷新
 * @returns {boolean} 是否所有 ID 都已处理（有 ID 因同名外部键跳过时为假）
 */
function settleFloor(messageId, decls, batch) {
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

/**
 * 切换、删除候选或打开聊天后，按当前正文重算该楼层。只算之前楼层已有数据的 ID：
 * 挂载之前生成的楼层不补算；最早有数据的楼层是初始化写入的，没有上一版可接续，保持原样。
 * @returns {boolean} 是否有 ID 的数据变了
 */
function ensureFloorConsistent(messageId) {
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
function recheckFloor(messageId) {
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

/**
 * 生成结束、停止或失败：重算生成期间被改动的楼层。
 * 流式续写出错时不会再收到回复（script.js onErrorStreaming），正文已写好，在此先结算；之后收到回复再算一遍，结果相同。
 */
function onGenerationFinished() {
  state.preparedAt = 0;
  const round = state.round;
  if (round?.settleOnFinish && round.chatKey === currentChatKey()) {
    const floor = targetFloorOf(round);
    if (floor >= 0) settleRound(round, floor);
  }
  processTouched();
}

/** 停止：准备本轮尚未完成时本轮作废（普通的结束事件可能来自并行的 quiet 生成，不据此作废）。酒馆助手停止自己的请求时带请求编号。 */
function onGenerationStopped(generationId) {
  if (state.parse?.request && (generationId === undefined || generationId === state.parse.id)) state.parse.stopped = true;
  if (state.preparing) {
    state.preparing = false;
    state.round = null;
    state.roundSeq += 1;
  }
  onGenerationFinished();
}

/** 重算生成期间或扫描期间记下的楼层，只处理当前聊天的；当前聊天的声明还没扫描好时留着。 */
function processTouched() {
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
async function onMessageReceived(messageId, type) {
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

// ── 独立模型解析（设计草稿第十五节） ──

/** 当前聊天有解析请求还没有写回。 */
const isParsing = () => Boolean(state.parse?.request) && state.parse.chatKey === currentChatKey();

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
function parseFloor(parse) {
  if (parse.chatKey !== currentChatKey() || (parse.message.swipe_id ?? 0) !== parse.swipeId) return -1;
  return tavernContext().chat.indexOf(parse.message);
}

/** 收到回复并结算后登记，等酒馆显示完回复再请求（onReplyRendered）：非流式回复此时还没有显示。 */
function queueParse(messageId, decls) {
  const split = splitDecls(decls);
  // 请求出错时正文可能是空的，或只有占位的省略号
  const text = stripStatusPlaceholders(isAssistantFloor(messageId)?.message ?? '').trim();
  if (split.size > 0 && text !== '' && text !== '...') state.parse = createParse(messageId, split);
}

/**
 * 酒馆显示回复后开始解析。酒馆会等监听函数执行完才结束本次生成，其间显示停止按钮。
 * 酒馆助手刷新楼层时也发这个事件，但只带楼层号：那时其他脚本可能还在处理这条回复（如 MVU 正在请求它的额外模型），不能开始。
 */
async function onReplyRendered(messageId, ...rest) {
  renderDisplay(messageId);
  if (rest.length > 0) await parseReply(messageId);
}

/** 开始解析已登记的这条回复；没有登记或已经开始时不动。 */
async function parseReply(messageId) {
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
function routeEntries(lores) {
  const parsing = state.parse?.building === true;
  if (!parsing && !readExtraModel().enabled) return;
  const books = new Set([...splitDecls(parsing ? state.parse.decls : state.decls).values()].map(decl => decl.worldbook));
  const keeps = parsing
    ? entry => books.has(entry.world) && !isPlotOnly(entry.comment)
    : entry => !books.has(entry.world) || !isUpdateOnly(entry.comment);
  for (const entries of Object.values(lores)) entries.splice(0, entries.length, ...entries.filter(keeps));
}

function onEntriesActivated(entries) {
  if (!state.parse?.building) return;
  const books = new Set(entries.filter(entry => hasUpdateTag(entry.comment)).map(entry => entry.world));
  for (const decl of state.parse.decls.values()) if (books.has(decl.worldbook)) state.parse.active.add(decl.id);
}

/** 解析请求的提示词已组装好、即将发出：没有触发任何更新条例（如条例由关键词触发）时不发。 */
function onPromptBuilt(_data, dryRun) {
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

// ── 清除指定 ID（设计草稿第十一节） ──

/**
 * 读取名单中各世界书提到的 ID：服务器上的文件和页面中的副本都看，任何一处读取失败都记为失败。
 * 不只靠酒馆助手：SillyTavern 读书失败时返回空，助手会把它当成空书。
 */
async function readMentionedIds() {
  const names = activeWorldbookNames();
  const context = tavernContext();
  const mentioned = new Set();
  const failed = [];
  const note = comment => {
    const matched = matchEntryComment(String(comment ?? ''));
    if (matched?.kind === 'structure') mentioned.add(matched.id);
  };
  // 全局名单中可能还留着已删除的书：服务器读它得到空书，页面中没有它的副本，酒馆助手读它会抛错，不算读取失败
  const known = new Set(getWorldbookNames());
  for (const name of names) {
    try {
      const response = await hostWindow.fetch('/api/worldinfo/get', {
        method: 'POST',
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ name }),
        cache: 'no-cache',
      });
      if (!response.ok) throw new Error(`服务器返回 ${response.status}`);
      const book = await response.json();
      for (const entry of Object.values(book?.entries ?? {})) note(entry?.comment);
      if (known.has(name)) for (const entry of await getWorldbook(name)) note(entry.name);
    } catch (error) {
      failed.push(name);
      logWarn(`读取世界书“${name}”失败`, error);
    }
  }
  return { names, mentioned, failed };
}

/**
 * 当前聊天中已登记的 ID，以及它是否仍出现在生效的世界书中。世界书读取失败时无法判断，不允许清除。
 * @returns {Promise<{ids: {id: string, floors: number, active: boolean}[], blocked: string | null, unsaved: string[]}>}
 */
export async function listStoredIds() {
  const chatKey = currentChatKey();
  let check;
  let blocked = null;
  try {
    check = await readMentionedIds();
    if (check.failed.length > 0) blocked = `读取世界书“${check.failed.join('、')}”失败，无法确认哪些 ID 已取消挂载`;
  } catch (error) {
    check = { mentioned: new Set() };
    blocked = `无法读取绑定的世界书：${error.message}`;
  }
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新打开');
  const ids = [...countRegisteredIds(tavernContext().chat)].map(([id, floors]) => ({ id, floors, active: check.mentioned.has(id) }));
  return { ids, blocked, unsaved: [...(state.pendingClear.get(chatKey)?.keys() ?? [])] };
}

/** 当前聊天在服务器上的读取方式；清除开始时固定，之后切换聊天也只核对这一份。 */
function chatLocator() {
  const context = tavernContext();
  const chatId = context.getCurrentChatId();
  if (context.groupId) return ['/api/chats/group/get', { id: chatId }];
  const character = context.characters?.[context.characterId];
  return ['/api/chats/get', { ch_name: character?.name, file_name: chatId, avatar_url: character?.avatar }];
}

/** 读回操作开始时的聊天。单聊和群聊的首行都是聊天头，第 0 楼从第二行开始。 */
async function readSavedChat([url, body]) {
  const context = tavernContext();
  const response = await hostWindow.fetch(url, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`读取聊天返回 ${response.status}`);
  const lines = await response.json();
  if (!Array.isArray(lines) || lines.length < 2) throw new Error('服务器上的聊天为空');
  return lines.slice(1);
}

/** 保存聊天并读回核对；SillyTavern 的保存在超时或请求失败时不会报错，且总是保存当时打开的聊天。 */
async function saveClearedChat(chatKey, locator, ids) {
  const context = tavernContext();
  let lastError = null;
  for (let attempt = 0; attempt < CLEAR_SAVE_ATTEMPTS; attempt += 1) {
    if (currentChatKey() !== chatKey) break;
    try {
      await context.saveChat();
      const remaining = countRegisteredIds(await readSavedChat(locator));
      if (ids.every(id => !remaining.has(id))) return true;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) logWarn('清除后保存聊天失败', lastError);
  return false;
}

/**
 * 清除指定 ID 在全部楼层、全部 swipe 中的数据和登记。
 * 只清除已不在生效世界书中出现的 ID：仍生效时，重算楼层会按正文中的旧更新块把数据算回来。
 * @returns {Promise<{changed: number, saved: boolean}>}
 */
export async function clearStoredIds(ids, chatKey) {
  const version = worldbookRevision;
  const check = await readMentionedIds();
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新选择');
  if (worldbookRevision !== version) throw new Error('核对期间有世界书被保存，请再试一次');
  if (check.failed.length > 0) throw new Error(`读取世界书“${check.failed.join('、')}”失败，无法确认 ID 是否已取消挂载`);
  if (!sameList(check.names, activeWorldbookNames())) throw new Error('世界书的挂载状态在核对期间有变化，请再试一次');
  if (isGenerating()) throw new Error('正在生成回复，请在生成结束后再清除');
  const active = ids.filter(id => check.mentioned.has(id));
  if (active.length > 0) throw new Error(`${active.join('、')} 仍出现在生效的世界书中，请先取消挂载`);
  const locator = chatLocator();
  const changed = clearRegisteredIds(tavernContext().chat, ids);
  // 已开始、尚未收到回复的一轮和缓存的声明都不能再把它们写回来；较早发起的扫描也不能恢复缓存，重新扫描当前聊天
  if (state.round?.chatKey === chatKey) for (const id of ids) state.round.decls.delete(id);
  for (const id of ids) state.decls.delete(id);
  void refreshChat();
  const seq = ++state.clearSeq;
  const pending = state.pendingClear.get(chatKey) ?? new Map();
  for (const id of ids) pending.set(id, seq);
  state.pendingClear.set(chatKey, pending);
  const unsaved = [...pending.keys()];
  const saved = await saveClearedChat(chatKey, locator, unsaved);
  if (saved) {
    // 只移除这次确认过的；之后同一聊天又清除的（含同一 ID）留给那次操作
    for (const [id, owner] of pending) if (owner <= seq) pending.delete(id);
    if (pending.size === 0 && state.pendingClear.get(chatKey) === pending) state.pendingClear.delete(chatKey);
  }
  return { changed, saved };
}

/** 重新清除并保存上次未确认的 ID：重新打开聊天后内存中的旧登记会从磁盘回来，须再清一次。 */
export async function retryClearSave(chatKey) {
  const ids = [...(state.pendingClear.get(chatKey)?.keys() ?? [])];
  if (ids.length === 0 || currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新打开');
  return (await clearStoredIds(ids, chatKey)).saved;
}

// ── 维护 ──

/** 维护操作的前提：没有在生成，且当前聊天的世界书已读取。 */
function assertIdle() {
  if (isGenerating()) throw new Error('正在生成回复，请在生成结束后再试');
  if (state.declsChat !== currentChatKey()) throw new Error('世界书尚未读取完成，请稍后再试');
}

/** 作者改了世界书后常直接重算：先按最新的结构和初始变量重新读取。 */
async function rescanIdle() {
  assertIdle();
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error('聊天已切换，请重试');
  assertIdle();
  return chatKey;
}

/**
 * 从 start 楼起到最新一楼，依次按上一楼的数据重新结算各 AI 楼层当前回复中的更新块（对标 MVU 的“重演楼层”；
 * start 为最新一楼时即“重新处理变量”）。只改已挂载的 ID，其他回复候选不动。
 * @returns {Promise<{floors: number}>}
 */
export async function replayFloors(start) {
  const chatKey = await rescanIdle();
  const last = lastMessageId();
  if (last < 0) throw new Error('当前聊天没有楼层');
  if (!Number.isInteger(start) || start < 0 || start > last) throw new Error(`楼层应在 0 到 ${last} 之间`);
  let floors = 0;
  // 酒馆助手在托管模式下每次 affected 都重新投影整个聊天，逐楼刷新会让同一批操作互相干扰。
  const placeholders = usesManagedChat() ? [] : undefined;
  for (let floor = start; floor <= last; floor += 1) {
    if (!isAssistantFloor(floor)) {
      withFloorCache(() => refreshCopies(floor));
      continue;
    }
    withFloorCache(() => settleFloor(floor, state.decls, placeholders));
    renderDisplay(floor);
    floors += 1;
  }
  if (placeholders?.length) {
    await setChatMessages(placeholders, { refresh: 'affected' });
    if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重试');
  }
  await tavernContext().saveChat();
  return { floors };
}

/**
 * 用户楼层中的 GVU 数据（发送时由基座补写，或由提示词模板、旧版 MVU 复制）按上一版数据刷新：
 * 作者用宏或 EJS 读数据时，读的是最近一个有变量的楼层，过时的副本会被发给模型。只改已有副本的已登记 ID。
 */
function refreshCopies(floor) {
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
 * 删除旧楼层（全部回复候选）中 GVU 的数据和登记，只保留最近两个有 GVU 数据的 AI 楼层及其之后的楼层，减小聊天文件。
 * 保留两个：重新生成最新回复时要从上一个记录接续。之后需要更早的数据时，按正文中的更新块重建。
 * @returns {Promise<{changed: number, keptFrom: number | null}>}
 */
export async function clearOldFloors() {
  assertIdle();
  const recent = [];
  for (let floor = lastMessageId(); floor >= 0 && recent.length < 2; floor -= 1) {
    if (isAssistantFloor(floor) && Object.keys(readFloorVariables(floor)[REGISTRY_KEY] ?? {}).length > 0) recent.push(floor);
  }
  if (recent.length < 2) return { changed: 0, keptFrom: null };
  const changed = clearRegisteredIds(tavernContext().chat, null, recent[1], (message, ids) => {
    if (!state.clearedIds.has(message)) state.clearedIds.set(message, new Set());
    for (const id of ids) state.clearedIds.get(message).add(id);
  });
  if (changed > 0) await tavernContext().saveChat();
  return { changed, keptFrom: recent[1] };
}

/**
 * 重新读取世界书中的结构和初始变量，把还没有数据的 ID 初始化到最新楼层（对标 MVU 的“重新读取初始变量”）。
 * 已有数据的 ID 不动：结构新增的叶在读取时自动按初始变量补齐。
 * @returns {Promise<{loaded: string[], initialized: string[], problems: string[]}>}
 */
export async function reloadInitialData() {
  if (isGenerating()) throw new Error('正在生成回复，请在生成结束后再试');
  const chatKey = currentChatKey();
  // 自动扫描对同一问题只提示一次，免得每轮刷屏；用户主动重读时要把仍存在的问题再提示一遍
  state.reported.clear();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error('聊天已切换，请重试');
  const initialized = initializeMissing(scan.decls, lastMessageId());
  if (initialized.length > 0) await tavernContext().saveChat();
  renderAllDisplays();
  return { loaded: [...scan.decls.keys()], initialized, problems: scan.problems };
}

// ── 数据页：查看各 ID 的数据，修改最新一楼 ──

const STALE_MESSAGE = '回复已变化，请重新修改';
const FOREIGN_MESSAGE = '与其他扩展的变量同名，不能修改';
const staleError = () => Object.assign(new Error(STALE_MESSAGE), { stale: true });

/** 切换全局书不一定触发聊天切换。只在名单或书的内容变动后重扫，避免重复展开初始变量宏。 */
async function refreshDataDeclarations(chatKey) {
  const changed = () => state.scannedVersion !== worldbookRevision || !sameList(state.scannedBooks, availableBooks());
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新打开');
  if (state.declsChat !== chatKey || changed()) await scanWorldbooks({ quiet: true });
  if (currentChatKey() !== chatKey || state.declsChat !== chatKey || changed()) throw new Error('聊天或世界书已变化，请重新读取');
}

/** 最后一个 AI 楼层；没有时为 -1。下一轮生成从这里接续，面板只改这一楼。 */
function latestAssistantFloor() {
  for (let floor = lastMessageId(); floor >= 0; floor -= 1) if (isAssistantFloor(floor)) return floor;
  return -1;
}

/**
 * 某 ID 在最新 AI 楼当前候选的数据：有记录时取记录（按结构整理）；没有时（该楼生成后才挂载）按正文算出结算后的值。
 * 还没有 AI 楼层时取最近一个有记录的楼层，都没有时为初始变量。
 */
function latestData(decl, floor, blocks) {
  const record = floor >= 0 ? ownRecord(readFloorVariables(floor), decl.id) : findParentRecord(decl.id, lastMessageId() + 1);
  if (record) return conformData(decl.schema, record.data, decl.defaultData);
  return floor >= 0 ? settleBlocks(decl, parentBase(decl, floor), blocks).data : structuredClone(decl.defaultData);
}

/**
 * 数据页的内容：当前聊天各 ID 是否挂载、结构、最新 AI 楼的数据，以及保存时核对用的快照。
 * 已登记但未挂载的 ID 只能查看，数据取最近一个有记录的楼层。blocked、unsaved 与 listStoredIds 相同。
 * @returns {Promise<{chat: false} | {chat: true, ready: boolean, floor: number, blocked: string | null, unsaved: string[], snapshot: object,
 *   items: {id: string, mounted: boolean, active: boolean, floors: number, schema: object | null, defaults: object | null, data: any, blocker: string | null}[]}>}
 */
export async function readDataPage() {
  const chatKey = currentChatKey();
  if (!chatKey) return { chat: false };
  const { ids: stored, blocked, unsaved } = await listStoredIds();
  await refreshDataDeclarations(chatKey);
  return withFloorCache(() => {
    const ready = state.declsChat === chatKey;
    const floor = latestAssistantFloor();
    const message = tavernContext().chat[floor];
    const text = floor >= 0 ? isAssistantFloor(floor).message : '';
    const blocks = blocksIn(text);
    const storedById = new Map(stored.map(entry => [entry.id, entry]));
    const decls = ready ? [...state.decls.values()] : [];
    const items = decls.map(decl => {
      const foreign = isForeignAt(floor >= 0 ? floor : lastMessageId(), decl.id);
      return {
        id: decl.id,
        mounted: true,
        active: true,
        floors: storedById.get(decl.id)?.floors ?? 0,
        schema: decl.schema,
        defaults: decl.defaultData,
        data: foreign ? null : latestData(decl, floor, blocks),
        blocker: foreign ? FOREIGN_MESSAGE : floor < 0 ? '收到第一条回复后可修改' : null,
      };
    });
    for (const entry of stored) {
      if (state.decls.has(entry.id) && ready) continue;
      items.push({
        ...entry,
        mounted: false,
        schema: null,
        defaults: null,
        data: findParentRecord(entry.id, lastMessageId() + 1)?.data ?? null,
        blocker: !ready ? '世界书尚未读取完成，请稍后再试' : entry.active ? '结构未能加载，只能查看' : '未挂载，只能查看',
      });
    }
    const json = Object.fromEntries(items.filter(item => item.mounted && item.data !== null).map(item => [item.id, JSON.stringify(item.data)]));
    const books = Object.fromEntries(decls.map(decl => [decl.id, decl.worldbook]));
    return { chat: true, ready, floor, blocked, unsaved, items, snapshot: { chatKey, floor, message, swipeId: message?.swipe_id ?? 0, text, json, books } };
  });
}

/**
 * 调试页的内容：已挂载的 ID 及其世界书、本次载入以来报告过的结构问题，以及最新 AI 楼各更新块的结算情况（逐块列出执行的条数和被撤销的指令）。
 * @returns {{chat: false} | {chat: true, ready: boolean, floor: number, ids: {id: string, worldbook: string}[], problems: string[],
 *   blocks: {id: string, error: string | null, applied: number, rejected: {path: string | null, reason: string}[], ignored: string[]}[]}}
 */
export function readDebugInfo() {
  const chatKey = currentChatKey();
  if (!chatKey) return { chat: false };
  return withFloorCache(() => {
    const ready = state.declsChat === chatKey;
    const floor = latestAssistantFloor();
    const dataById = new Map();
    const blocks = (floor >= 0 ? blocksIn(isAssistantFloor(floor).message) : []).map(block => {
      const decl = ready ? state.decls.get(block.id) : undefined;
      const error = block.error ?? (!decl ? '当前聊天没有挂载这个 ID' : isForeignAt(floor, block.id) ? '与其他扩展的变量同名，已跳过' : null);
      if (error) return { id: block.id, error, applied: 0, rejected: [], ignored: [] };
      const result = applyPatch(decl.schema, dataById.get(block.id) ?? parentBase(decl, floor), block.operations);
      dataById.set(block.id, result.data);
      const rejected = result.rejected.map(({ operation, reason }) => ({ path: typeof operation?.path === 'string' ? operation.path : null, reason }));
      return { id: block.id, error: null, applied: result.applied.length, rejected, ignored: result.ignored.map(item => item.reason) };
    });
    const ids = ready ? [...state.decls.values()].map(decl => ({ id: decl.id, worldbook: decl.worldbook })) : [];
    return { chat: true, ready, floor, ids, problems: [...state.reported], blocks };
  });
}

/**
 * 结构页的内容：重新扫描生效的世界书（顺带更新本聊天生效的声明），列出每个结构条目及同书同 ID 的初始变量条目。
 * @returns {Promise<{items: object[], failed: string[]}>} items 见 scanWorldbooks 的 declared
 */
export async function readSchemaPage() {
  const { declared, failed } = await scanWorldbooks({ quiet: true });
  return { items: declared, failed };
}

/** 按扫描世界书时的方式校验结构与初始变量：初始变量先展开宏，多条按顺序合并。 */
export const checkDeclaration = (id, structureText, initTexts) =>
  parseStructureEntry(structureText, id, initTexts.length > 0 ? initTexts : null, readInitVar);

/** 该楼是否正在酒馆的编辑框里编辑：编辑框“完成”时会用框内旧文本整条覆盖正文（SillyTavern 8172dcd public/script.js:8212 建立 #curEditTextarea）。 */
const isEditingFloor = floor => $(`#chat .mes[mesid="${floor}"] #curEditTextarea`).length > 0;

/** 写入前核对：没有在生成，聊天、最新 AI 楼、候选、正文和该 ID 的数据都与快照相同，且该楼没在编辑。 */
function prepareManualWrite(id, snapshot) {
  assertIdle();
  if (snapshot?.chatKey !== currentChatKey()) throw new Error('聊天已切换，请重新打开');
  const decl = state.decls.get(id);
  if (!decl) throw new Error(`${id} 未挂载，不能修改`);
  if (snapshot.books[id] !== decl.worldbook) throw staleError();
  const target = withFloorCache(() => {
    const floor = latestAssistantFloor();
    if (floor < 0) throw new Error('收到第一条回复后可修改');
    if (isForeignAt(floor, id)) throw new Error(FOREIGN_MESSAGE);
    const message = tavernContext().chat[floor];
    const text = isAssistantFloor(floor).message;
    const unchanged =
      floor === snapshot.floor &&
      message === snapshot.message &&
      (message.swipe_id ?? 0) === snapshot.swipeId &&
      text === snapshot.text &&
      JSON.stringify(latestData(decl, floor, blocksIn(text))) === snapshot.json[id];
    if (!unchanged) throw staleError();
    return { decl, floor, text, message };
  });
  if (isEditingFloor(target.floor)) throw new Error(`第 ${target.floor} 楼正在编辑，请先完成编辑`);
  return target;
}

/**
 * 写入新正文，再显式重算该楼（setChatMessages 不发 MESSAGE_UPDATED），刷新其后用户楼中复制来的数据，最后保存聊天。
 * 只重算这个 ID：正文中只有它的补丁变了。
 */
async function writeEdit({ decl, floor, text, message }, edit, parent, snapshot) {
  const id = decl.id;
  let next = withEditedPatch(text, id, edit.ops, readJsonOrYaml);
  if (floor > 0 && stripStatusPlaceholders(next).trim()) {
    const ids = registeredIdsOf(readFloorVariables(floor));
    if (!ids.includes(id)) ids.push(id);
    next = withStatusPlaceholders(next, ids);
  }
  // 未闭合的分析段可能吞掉新追加的块。须让整个新正文走一遍实际解析流程，不能只预演指令。
  if (!sameData(settleBlocks(decl, parent, blocksIn(next)).data, edit.data)) {
    throw new Error('修改后的正文无法还原所填数据，请检查回复中未闭合或嵌套的更新块');
  }
  const { chatKey, swipeId } = snapshot;
  const locator = chatLocator();
  const assertCurrent = () => {
    if (currentChatKey() !== chatKey || tavernContext().chat[floor] !== message || (message.swipe_id ?? 0) !== swipeId ||
        latestAssistantFloor() !== floor || isAssistantFloor(floor)?.message !== next) throw staleError();
  };
  const updates = next === text ? [] : [{ message_id: floor, message: next }];
  if (updates.length > 0) await setChatMessages(updates, { refresh: 'none' });
  assertCurrent();
  const settled = withFloorCache(() => {
    if (!settleFloor(floor, new Map([[id, decl]]), updates) || !sameData(ownRecord(readFloorVariables(floor), id)?.data, edit.data)) return false;
    for (let later = floor + 1; later <= lastMessageId(); later += 1) refreshCopies(later);
    return true;
  });
  // 写好变量后再刷新，状态栏读到的才是新数据；没有结算成时正文也已写入，同样要刷新
  if (updates.length > 0) await setChatMessages(updates, { refresh: 'affected' });
  if (!settled) throw staleError();
  assertCurrent();
  renderDisplay(floor);
  // 酒馆的 saveChat 在超时和部分失败时也正常返回。按开始时的聊天、候选及正文核对，失败时允许重试本次修改。
  try {
    await tavernContext().saveChat();
    const saved = (await readSavedChat(locator))[floor];
    const record = ownRecord(saved?.variables?.[swipeId] ?? {}, id);
    if (saved?.mes !== next || (saved.swipe_id ?? 0) !== swipeId || !sameData(record?.data, edit.data)) {
      throw new Error('读回的回复或变量与修改不一致');
    }
  } catch (error) {
    const retrySnapshot = { ...snapshot, text: next, json: { ...snapshot.json, [id]: JSON.stringify(edit.data) } };
    throw Object.assign(new Error(`本页已修改，未能确认聊天保存，请重试：${error.message}`), { retrySnapshot });
  }
}

/**
 * 把面板中的修改写进最新 AI 楼当前候选的正文：改写本楼该 ID 最后一个更新块的补丁，没有时在末尾追加一块（core.js 的 withEditedPatch）。
 * 快照不符时抛出的错误带 stale: true，界面应重新读取。
 * @param {string} id
 * @param {object} desired 想要的数据，须符合结构
 * @param {object} snapshot readDataPage 返回的快照
 * @param {object} [origins] 动态枝成员改名前的名字，见 core.js 的 diffData
 * @returns {Promise<{floor: number, data: object, adjusted: boolean}>} adjusted 表示有值被调整（如越界取了边界）
 */
export async function saveManualEdit(id, desired, snapshot, origins) {
  await refreshDataDeclarations(snapshot?.chatKey);
  const target = prepareManualWrite(id, snapshot);
  const { decl, floor, text } = target;
  const parent = withFloorCache(() => parentBase(decl, floor));
  const edit = editPatch(decl, parent, text, desired, { origins, readPatch: readJsonOrYaml });
  if (edit.rejected.length > 0) {
    const { operation, reason } = edit.rejected[0];
    // 按结构校验的原因已带路径
    throw new Error(`修改未通过校验：${reason.startsWith('/') ? reason : `${operation?.path}：${reason}`}`);
  }
  await writeEdit(target, edit, parent, snapshot);
  return { floor, data: edit.data, adjusted: edit.adjusted };
}

// ── 显示 ──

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
function renderDisplay(messageId) {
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

function renderAllDisplays() {
  watchMountedDisplays();
  $('#chat > .mes').each((_index, element) => {
    const messageId = Number($(element).attr('mesid'));
    if (Number.isInteger(messageId)) renderDisplay(messageId);
  });
}

/** 酒馆编辑正文只刷新显示，沿用该候选已登记的数据。 */
function onMessageUpdated(id) {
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

/** 删除候选：删除当前候选时，SillyTavern 先发删除事件、之后才把新候选的正文同步过来，留给随后的切换事件重算。 */
function onSwipeDeleted({ messageId, swipeId }) {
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

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded('生成前准备', onGenerationAfterCommands));
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, stripPlaceholdersFromChat);
eventOn(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, stripPlaceholdersFromText);
eventOn(tavern_events.GENERATION_ENDED, guarded('生成结束', onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded('生成停止', onGenerationStopped));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded('结算更新块', onMessageReceived));
// 须先于酒馆助手把显示中的宏换成数据
eventMakeFirst(tavern_events.USER_MESSAGE_RENDERED, guarded('补写玩家楼层', onUserMessageRendered));
eventOn(tavern_events.MESSAGE_SWIPED, guarded('重算楼层', messageId => recheckFloor(Number(messageId))));
eventOn(tavern_events.MESSAGE_UPDATED, guarded('刷新楼层显示', onMessageUpdated));
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded('删除候选', onSwipeDeleted));
eventOn(tavern_events.WORLDINFO_UPDATED, markWorldbookChanged);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', onReplyRendered));
eventOn(tavern_events.WORLDINFO_ENTRIES_LOADED, routeEntries);
eventOn(tavern_events.WORLD_INFO_ACTIVATED, onEntriesActivated);
eventOn(tavern_events.GENERATE_AFTER_DATA, onPromptBuilt);
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
/** 重新扫描当前聊天的世界书，重算最后一楼并刷新显示。 */
const refreshChat = guarded('切换聊天', async () => {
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

// 换了聊天，还在进行的解析请求已无处可写
eventOn(tavern_events.CHAT_CHANGED, () => {
  if (state.parse?.request && state.parse.chatKey !== currentChatKey()) stopGenerationById(state.parse.id);
});
eventOn(tavern_events.CHAT_CHANGED, refreshChat);

// 脚本载入（含重新启用）与打开聊天相同处理：脚本停用期间被编辑的楼层也按正文重算
refreshChat();
