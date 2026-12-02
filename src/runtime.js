// GVU 运行时：在酒馆助手脚本中扫描世界书、注入提示词、结算更新块并显示数据。
import {
  PROTOCOL_VERSION,
  REGISTRY_KEY,
  clearRegisteredIds,
  conformData,
  countRegisteredIds,
  extractBlocks,
  fingerprint,
  matchEntryComment,
  parseStructureEntry,
  renderData,
  renderPrompt,
  settleBlocks,
} from './core.js';

const INJECTION_ID = 'gvu-protocol';
const DISPLAY_CLASS = 'gvu-data';
const STYLE_ID = 'gvu-style';
const SKIPPED_GENERATION_TYPES = new Set(['quiet', 'impersonate']);
const REPLACING_GENERATION_TYPES = new Set(['regenerate', 'swipe', 'continue']);
// SillyTavern regex_placement.AI_OUTPUT
const AI_OUTPUT_PLACEMENT = 2;
// 续写时 SillyTavern 计算最后一楼正则的深度（script.js 中 coreChat 的 depth 公式）
const CONTINUE_DEPTH = -1;
const CLEAR_SAVE_ATTEMPTS = 3;

const state = {
  /** @type {Map<string, object>} 当前生效的声明，键为 ID */
  decls: new Map(),
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: new Set(),
  /** 生成期间被切换或编辑的楼层，键为“聊天#楼层”，生成结束后回查 */
  touched: new Map(),
  /** 本轮生成实际注入的内容；结算时只认这一组 */
  round: null,
  /** 世界书扫描的序号，较早发起的扫描不能覆盖较新的结果 */
  scanSeq: 0,
  /** 已在内存中清除、尚未确认保存的 ID：{chatKey, ids} */
  pendingClear: null,
};

const hostWindow = window.parent ?? window;
const notifier = globalThis.toastr ?? hostWindow.toastr;
const tavernContext = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();

function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier?.warning(problem, 'GVU');
    console.warn('[GVU]', problem);
  }
}

/** SillyTavern 自己的生成状态：开始生成时设置，解除界面锁定时清除（script.js deactivateSendButtons）。 */
function isGenerating() {
  return hostWindow.document?.body?.dataset?.generating === 'true';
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

function activeWorldbookNames() {
  const names = [...getGlobalWorldbookNames()];
  try {
    const character = getCharWorldbookNames('current');
    if (character.primary) names.push(character.primary);
    names.push(...character.additional);
  } catch (error) {
    // 群聊或未选择角色时没有角色世界书
    console.debug('[GVU] 无法读取角色世界书', error);
  }
  const chat = getChatWorldbookName('current');
  if (chat) names.push(chat);
  return [...new Set(names)];
}

/**
 * 扫描当前生效的世界书，收集 GVU 声明；同一 ID 只加载先出现的一本。
 * @returns {Promise<{decls: Map<string, object>, mentioned: Set<string>, problems: string[], failed: string[], seq: number}>}
 * mentioned 是生效世界书中出现过结构条目的全部 ID（含未通过校验的），failed 是读取失败的世界书
 */
async function scanWorldbooks() {
  // shortcut: 每次生成都重新读取世界书，聊天很长或世界书很多时再按 WORLDINFO_UPDATED 做缓存
  const seq = ++state.scanSeq;
  const decls = new Map();
  const mentioned = new Set();
  const problems = [];
  const failed = [];
  for (const name of activeWorldbookNames()) {
    let entries;
    try {
      entries = await getWorldbook(name);
    } catch (error) {
      failed.push(name);
      problems.push(`读取世界书「${name}」失败：${error.message}`);
      continue;
    }
    const completions = new Map();
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind === 'completion') completions.set(matched.id, entry.content);
    }
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== 'structure') continue;
      mentioned.add(matched.id);
      const result = parseStructureEntry(entry.content, matched.id);
      if (!result.ok) {
        problems.push(`世界书「${name}」的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        problems.push(`ID ${result.decl.id} 同时由「${existing.worldbook}」和「${name}」声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name, completion: completions.get(result.decl.id) ?? null });
    }
  }
  if (seq === state.scanSeq) {
    report(problems);
    state.decls = decls;
  }
  return { decls, mentioned, problems, failed, seq };
}

/** 读取当前生效的声明；被较新的扫描抢先时沿用较新的结果。 */
async function loadDeclarations() {
  const scan = await scanWorldbooks();
  return scan.seq === state.scanSeq ? scan.decls : state.decls;
}

/** 聊天中最后一个楼层号；空聊天为 -1。不用酒馆助手的末楼函数：它会跳过正在生成的候选。 */
function lastMessageId() {
  return tavernContext().chat.length - 1;
}

function readFloorVariables(messageId) {
  return getVariables({ type: 'message', message_id: messageId }) ?? {};
}

/** 当前候选的生成时间；SillyTavern 按候选分别保存，用来识别变量是否属于这个候选。 */
function swipeStamp(messageId) {
  return tavernContext().chat[messageId]?.send_date ?? null;
}

/** 该楼层当前 swipe 中属于 GVU 的数据；没有登记时返回 null。只认自有属性。 */
function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
}

/**
 * 登记是否属于当前候选。酒馆助手删除候选时没有同步移动变量，变量可能错位到别的候选上；
 * 两边都有生成时间且不同即为错位。旧登记没有记录时间，只能靠正文指纹判断。
 */
function belongsToSwipe(registration, messageId) {
  const stamp = swipeStamp(messageId);
  return !registration.候选 || !stamp || registration.候选 === stamp;
}

/** 取 beforeFloor 之前最近一个含该 ID 数据与登记的楼层。 */
function findParentRecord(id, beforeFloor) {
  for (let floor = beforeFloor - 1; floor >= 0; floor -= 1) {
    const record = ownRecord(readFloorVariables(floor), id);
    if (record) return record;
  }
  return null;
}

/** 楼层中存在同名但未登记的顶层键时，说明该键属于其他扩展。 */
function isForeignKey(variables, id) {
  return Object.hasOwn(variables, id) && !(variables[REGISTRY_KEY] && Object.hasOwn(variables[REGISTRY_KEY], id));
}

/** 目标楼层的父层数据：最近一个有记录的楼层，没有时取作者默认值。 */
function parentBase(decl, floor) {
  const parent = findParentRecord(decl.id, floor);
  if (parent) return { data: conformData(decl.schema, parent.data, decl.defaultData), pending: Boolean(parent.registration.待补全) };
  return { data: structuredClone(decl.defaultData), pending: Boolean(decl.completion) };
}

/** 本楼当前候选自己的记录（续写时沿用）；不属于当前候选时返回 null。 */
function ownBase(decl, floor) {
  if (floor > lastMessageId()) return null;
  const own = ownRecord(readFloorVariables(floor), decl.id);
  if (!own || !belongsToSwipe(own.registration, floor)) return null;
  return { ...own, data: conformData(decl.schema, own.data, decl.defaultData) };
}

function isAssistantFloor(messageId) {
  // 负数在 getChatMessages 中表示倒数楼层，这里只接受实际楼层号
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId()) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === 'assistant' ? message : null;
}

/**
 * 续写时 SillyTavern 发给模型、并在续写后写回的前缀，是经过“仅提示词”正则处理的原文（script.js 中 continue_mag）。
 * 模板正则会去掉旧更新块，因此写回后的正文可能不再包含它们。SillyTavern 没有公开正则引擎，在主页面中加载同一个模块。
 */
async function promptPrefixOf(text) {
  try {
    const context = tavernContext();
    const regexed =
      context.getRegexedString ??
      (await new hostWindow.Function('url', 'return import(url)')(new URL('scripts/extensions/regex/engine.js', hostWindow.document.baseURI).href))
        .getRegexedString;
    return regexed(text, AI_OUTPUT_PLACEMENT, { isPrompt: true, depth: CONTINUE_DEPTH });
  } catch (error) {
    console.warn('[GVU] 无法预测续写前缀，续写按块指纹结算', error);
    return null;
  }
}

/**
 * 续写后的正文中，新写的部分从哪里开始；无法确定时返回 null。
 * 优先认 SillyTavern 实际使用的前缀：旧块被隐藏后又被原样重写一遍时，只有这样才能认出它是新动作。
 */
function continueBoundary(round, text) {
  const candidates = [round.prefix, round.before].filter(candidate => typeof candidate === 'string' && candidate !== '');
  for (const candidate of candidates) {
    for (const variant of [candidate, candidate.trimEnd()]) {
      if (variant !== '' && text.startsWith(variant)) return variant.length;
    }
  }
  return null;
}

/** 生成前：确定目标楼层，注入协议说明、结构与当前数据，并记下本轮实际注入的声明。 */
async function onGenerationAfterCommands(type, _option, dryRun) {
  // 并行的 quiet 生成也会走到这里，不能清掉正在进行的一轮
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  uninjectPrompts([INJECTION_ID]);
  state.round = null;
  const decls = await loadDeclarations();
  const last = lastMessageId();
  const replacesLast = REPLACING_GENERATION_TYPES.has(type) && isAssistantFloor(last);
  const mode = type === 'continue' && replacesLast ? 'continue' : 'fresh';
  // 用户楼在此之后才插入，新回复的楼层号此时还不确定，只知道在最后一楼之后
  const targetFloor = replacesLast ? last : last + 1;
  // 续写沿用目标楼层自身的数据，先确认它与正文一致
  if (mode === 'continue') ensureFloorConsistent(targetFloor);
  const latestVariables = last >= 0 ? readFloorVariables(last) : {};

  const injected = new Map();
  const items = [];
  for (const decl of decls.values()) {
    if (isForeignKey(latestVariables, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书「${decl.worldbook}」未加载`]);
      continue;
    }
    const base = (mode === 'continue' && ownBase(decl, targetFloor)) || parentBase(decl, targetFloor);
    const pending = base.registration ? Boolean(base.registration.待补全) : base.pending;
    items.push({ decl, data: base.data, completion: pending ? decl.completion : null });
    injected.set(decl.id, decl);
  }
  const round = { chatKey: currentChatKey(), floor: replacesLast ? last : null, after: last, mode, decls: injected };
  if (mode === 'continue' && injected.size > 0) {
    round.before = isAssistantFloor(last).message;
    round.prefix = await promptPrefixOf(round.before);
  }
  // 空集合也要记下：本轮没有注入任何 ID 时，新回复中的块一律不结算
  state.round = round;
  if (items.length === 0) return;
  injectPrompts([{ id: INJECTION_ID, position: 'in_chat', depth: 0, role: 'system', content: renderPrompt(items), should_scan: false }], {
    once: true,
  });
}

/** 收到的回复是否是本轮注入的目标。 */
function matchesRound(round, messageId) {
  if (!round || round.chatKey !== currentChatKey()) return false;
  return round.floor === null ? messageId > round.after : messageId === round.floor;
}

const sortedPrints = prints => JSON.stringify([...prints].sort());
const blockPrints = (blocks, id) => blocks.filter(block => block.id === id).map(block => block.fingerprint);

/** 从父层按正文结算一个 ID。 */
function settleFresh(decl, messageId, blocks) {
  const base = parentBase(decl, messageId);
  const result = settleBlocks(decl, base.data, blocks, []);
  return { result, registration: { 待补全: base.pending && result.applied === 0, 已结算: result.prints } };
}

/**
 * 续写：在本楼已结算的数据上只应用新写部分的块。旧块全部被隐藏正则去掉时，
 * 把续写前的数据存为基线，之后修改本楼更新块时从基线重算，不丢失旧块的效果。
 */
function settleContinue(decl, messageId, blocks, boundary) {
  const own = ownBase(decl, messageId);
  if (!own) return settleFresh(decl, messageId, blocks);
  const registration = own.registration;
  const settled = registration.已结算 ?? [];
  const pending = Boolean(registration.待补全);
  if (boundary === null) {
    const result = settleBlocks(decl, own.data, blocks, settled);
    return { result, registration: { 待补全: pending && result.applied === 0, 已结算: result.prints, 基线: registration.基线 } };
  }
  const ownBlocks = blocks.filter(block => block.id === decl.id);
  const kept = ownBlocks.filter(block => block.end <= boundary).map(block => block.fingerprint);
  const added = ownBlocks.filter(block => block.end > boundary);
  const result = settleBlocks(decl, own.data, added, []);
  const next = { 待补全: pending && result.applied === 0 };
  if (kept.length === 0 && settled.length > 0) {
    Object.assign(next, { 已结算: result.prints, 基线: own.data });
  } else if (sortedPrints(kept) === sortedPrints(settled)) {
    Object.assign(next, { 已结算: [...settled, ...result.prints], 基线: registration.基线 });
  } else {
    // 只有部分旧块被去掉：之后若修改本楼更新块，被去掉的块的效果会丢失
    console.warn(`[GVU] ${decl.id} 第 ${messageId} 楼续写时只有部分旧更新块保留在正文中`);
    Object.assign(next, { 已结算: [...kept, ...result.prints] });
  }
  return { result, registration: next };
}

/**
 * 核对时重算一个 ID：本楼更新块没变（只改了其他正文）时保留数据；变了时从基线或父层按正文重算。
 * @returns {{result?: object, registration: object, keep?: boolean}}
 */
function settleRecheck(decl, messageId, blocks, own) {
  if (!own || !belongsToSwipe(own.registration, messageId)) return settleFresh(decl, messageId, blocks);
  const registration = own.registration;
  if (sortedPrints(blockPrints(blocks, decl.id)) === sortedPrints(registration.已结算 ?? [])) {
    return { keep: true, registration: { 待补全: Boolean(registration.待补全), 已结算: registration.已结算 ?? [], 基线: registration.基线 } };
  }
  if (registration.基线 === undefined) return settleFresh(decl, messageId, blocks);
  const result = settleBlocks(decl, conformData(decl.schema, registration.基线, decl.defaultData), blocks, []);
  return { result, registration: { 待补全: Boolean(registration.待补全) && result.applied === 0, 已结算: result.prints, 基线: registration.基线 } };
}

/**
 * 结算某个 AI 楼层当前 swipe 的更新块，并写入该楼层的变量。
 * @param {'fresh' | 'continue' | 'recheck'} mode
 * @param {Map<string, object>} decls 要结算的声明；未列出的 ID 保持原样
 * @param {number | null} [boundary] 续写时新写部分的起点
 */
function settleFloor(messageId, mode, decls, boundary = null) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return;
  const blocks = extractBlocks(message.message);
  const variables = readFloorVariables(messageId);
  const common = { 协议: PROTOCOL_VERSION, 正文指纹: fingerprint(message.message), 候选: swipeStamp(messageId) ?? undefined };
  const updates = [];
  for (const decl of decls.values()) {
    if (isForeignKey(variables, decl.id)) continue;
    let outcome;
    if (mode === 'continue') outcome = settleContinue(decl, messageId, blocks, boundary);
    else if (mode === 'recheck') outcome = settleRecheck(decl, messageId, blocks, ownRecord(variables, decl.id));
    else outcome = settleFresh(decl, messageId, blocks);
    for (const { operation, reason } of outcome.result?.rejected ?? []) {
      console.warn(`[GVU] ${decl.id} 第 ${messageId} 楼的指令被撤销：${reason}`, operation);
    }
    const registration = { ...common, ...outcome.registration };
    for (const key of Object.keys(registration)) if (registration[key] === undefined) delete registration[key];
    updates.push({ id: decl.id, data: outcome.keep ? undefined : outcome.result.data, registration });
  }
  if (updates.length === 0) return;
  updateVariablesWith(
    variables => {
      const registry = { ...(variables[REGISTRY_KEY] ?? {}) };
      for (const update of updates) {
        if (update.data !== undefined) variables[update.id] = update.data;
        registry[update.id] = update.registration;
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: 'message', message_id: messageId },
  );
}

/**
 * 逐个 ID 核对当前 swipe 的登记与正文：正文指纹或候选不符（继承自父层、候选错位或正文被改）的 ID 重新核对，一致的保留原值。
 * @param {{onlyRegistered?: boolean}} [option] onlyRegistered 为真时只核对已登记的 ID，不为从未结算的楼层写入数据
 * @returns {boolean} 是否有 ID 的数据被重算
 */
function ensureFloorConsistent(messageId, { onlyRegistered = false } = {}) {
  const message = isAssistantFloor(messageId);
  if (!message || state.decls.size === 0) return false;
  const variables = readFloorVariables(messageId);
  const textPrint = fingerprint(message.message);
  const stale = new Map(
    [...state.decls].filter(([id]) => {
      if (isForeignKey(variables, id)) return false;
      const record = ownRecord(variables, id);
      if (!record) return !onlyRegistered;
      return record.registration.正文指纹 !== textPrint || !belongsToSwipe(record.registration, messageId);
    }),
  );
  if (stale.size === 0) return false;
  const before = Object.fromEntries([...stale.keys()].map(id => [id, JSON.stringify(variables[id])]));
  settleFloor(messageId, 'recheck', stale);
  const after = readFloorVariables(messageId);
  return [...stale.keys()].some(id => JSON.stringify(after[id]) !== before[id]);
}

/** 历史楼层被改后，后续楼层的数据仍基于旧值；第一版只提示，不自动重算后续楼层。 */
function warnIfLaterFloorsDepend(messageId) {
  for (let floor = messageId + 1; floor <= lastMessageId(); floor += 1) {
    const variables = readFloorVariables(floor);
    if ([...state.decls.keys()].some(id => ownRecord(variables, id))) {
      notifier?.info(`第 ${messageId} 楼的 GVU 数据已按正文重新计算，之后楼层的数据仍基于修改前的值`, 'GVU');
      return;
    }
  }
}

/** 切换、编辑、删除候选后核对该楼层；生成期间先记下，结束后再核对。 */
function recheckFloor(messageId) {
  if (isGenerating()) {
    const chatKey = currentChatKey();
    state.touched.set(`${chatKey}#${messageId}`, { chatKey, messageId });
    return;
  }
  if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
  renderDisplay(messageId);
}

/**
 * 生成结束：核对生成期间被改动的楼层。只处理当前聊天的；本轮的目标楼层留给收到回复时结算
 * （流式生成时，SillyTavern 先发结束事件，后发收到回复事件）。
 */
function onGenerationFinished() {
  const chatKey = currentChatKey();
  for (const [key, { chatKey: touchedChat, messageId }] of state.touched) {
    if (touchedChat !== chatKey) {
      state.touched.delete(key);
      continue;
    }
    if (matchesRound(state.round, messageId)) continue;
    state.touched.delete(key);
    if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
    renderDisplay(messageId);
  }
}

/** 收到回复：属于本轮注入的目标楼层时按本轮方式结算，其余情况（如重新打开聊天时的开场白）只核对。 */
function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type)) return;
  const round = state.round;
  if (matchesRound(round, messageId)) {
    state.round = null;
    state.touched.delete(`${round.chatKey}#${messageId}`);
    const message = isAssistantFloor(messageId);
    const boundary = round.mode === 'continue' && message ? continueBoundary(round, message.message) : null;
    settleFloor(messageId, round.mode, round.decls, boundary);
  } else if (!round || round.chatKey !== currentChatKey()) {
    ensureFloorConsistent(messageId);
  }
  // 本轮之外但仍在同一聊天中生成的回复（如其他扩展插入的）：本轮没有为它注入数据，不结算
  renderDisplay(messageId);
}

// ── 清除指定 ID（设计草稿第十一节） ──

/**
 * 当前聊天中已登记的 ID，以及它是否仍出现在生效的世界书中。世界书读取失败时无法判断，不允许清除。
 * @returns {Promise<{ids: {id: string, floors: number, active: boolean}[], blocked: string | null, unsaved: string[]}>}
 */
export async function listStoredIds() {
  const scan = await scanWorldbooks();
  const chatKey = currentChatKey();
  const ids = [...countRegisteredIds(tavernContext().chat)].map(([id, floors]) => ({ id, floors, active: scan.mentioned.has(id) }));
  return {
    ids,
    blocked: scan.failed.length > 0 ? `读取世界书「${scan.failed.join('、')}」失败，无法确认哪些 ID 已解绑` : null,
    unsaved: state.pendingClear?.chatKey === chatKey ? state.pendingClear.ids : [],
  };
}

/** 从服务器读回当前聊天，确认其中已没有这些 ID 的登记。 */
async function savedChatHasNone(ids) {
  const context = tavernContext();
  const chatId = context.getCurrentChatId();
  const character = context.characters?.[context.characterId];
  const [url, body] = context.groupId
    ? ['/api/chats/group/get', { id: chatId }]
    : ['/api/chats/get', { ch_name: character?.name, file_name: chatId, avatar_url: character?.avatar }];
  const response = await hostWindow.fetch(url, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`读取聊天返回 ${response.status}`);
  const lines = await response.json();
  if (!Array.isArray(lines) || lines.length < 2) throw new Error('服务器上的聊天为空');
  const remaining = countRegisteredIds(lines);
  return ids.every(id => !remaining.has(id));
}

/** 保存聊天并读回核对；SillyTavern 的保存在超时或请求失败时不会报错。 */
async function saveClearedChat(ids) {
  const context = tavernContext();
  let lastError = null;
  for (let attempt = 0; attempt < CLEAR_SAVE_ATTEMPTS; attempt += 1) {
    try {
      await context.saveChat();
      if (await savedChatHasNone(ids)) return true;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) console.warn('[GVU] 清除后保存聊天失败', lastError);
  return false;
}

/**
 * 清除指定 ID 在全部楼层、全部 swipe 中的数据和登记。
 * 只清除已不在生效世界书中出现的 ID：仍生效时，核对楼层会按正文中的旧更新块把数据算回来。
 * @returns {Promise<{changed: number, saved: boolean}>}
 */
export async function clearStoredIds(ids, chatKey) {
  const scan = await scanWorldbooks();
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新选择');
  if (scan.seq !== state.scanSeq) throw new Error('世界书正在重新读取，请再试一次');
  if (scan.failed.length > 0) throw new Error(`读取世界书「${scan.failed.join('、')}」失败，无法确认 ID 是否已解绑`);
  if (isGenerating()) throw new Error('正在生成回复，请在生成结束后再清除');
  const active = ids.filter(id => scan.mentioned.has(id));
  if (active.length > 0) throw new Error(`${active.join('、')} 仍出现在生效的世界书中，请先解绑`);
  const changed = clearRegisteredIds(tavernContext().chat, ids);
  const unsaved = [...new Set([...(state.pendingClear?.chatKey === chatKey ? state.pendingClear.ids : []), ...ids])];
  state.pendingClear = { chatKey, ids: unsaved };
  const saved = await saveClearedChat(unsaved);
  if (saved) state.pendingClear = null;
  return { changed, saved };
}

/** 重新保存上次未确认的清除。 */
export async function retryClearSave(chatKey) {
  const pending = state.pendingClear;
  if (!pending || pending.chatKey !== chatKey || currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新打开');
  const saved = await saveClearedChat(pending.ids);
  if (saved) state.pendingClear = null;
  return saved;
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
  if (!isAssistantFloor(messageId)) return;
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

function renderAllDisplays() {
  $('#chat > .mes').each((_index, element) => {
    const messageId = Number($(element).attr('mesid'));
    if (Number.isInteger(messageId)) renderDisplay(messageId);
  });
}

export function guarded(name, handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      console.error(`[GVU] ${name} 处理失败`, error);
      notifier?.error(`${name} 处理失败：${error.message}`, 'GVU');
    }
  };
}

/** 删除候选：删除当前候选时，SillyTavern 先发删除事件、之后才把新候选的正文同步过来，留给随后的切换事件核对。 */
function onSwipeDeleted({ messageId }) {
  const message = tavernContext().chat[messageId];
  if (message && Array.isArray(message.swipes) && message.mes !== message.swipes[message.swipe_id ?? 0]) return;
  recheckFloor(messageId);
}

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded('生成前注入', onGenerationAfterCommands));
eventOn(tavern_events.GENERATION_ENDED, guarded('生成结束', onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded('生成停止', onGenerationFinished));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded('结算更新块', onMessageReceived));
for (const event of [tavern_events.MESSAGE_SWIPED, tavern_events.MESSAGE_UPDATED]) {
  eventOn(event, guarded('核对楼层', messageId => recheckFloor(Number(messageId))));
}
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded('删除候选', onSwipeDeleted));
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', messageId => renderDisplay(messageId)));
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
eventOn(
  tavern_events.CHAT_CHANGED,
  guarded('切换聊天', async () => {
    // 不清除 state.round：该事件不一定意味着换了聊天，本轮记录自带聊天身份校验
    await loadDeclarations();
    // 下一轮会沿用最后一楼的数据，打开聊天时先核对它
    ensureFloorConsistent(lastMessageId(), { onlyRegistered: true });
    renderAllDisplays();
  }),
);

guarded('初始化', async () => {
  await loadDeclarations();
  renderAllDisplays();
})();
