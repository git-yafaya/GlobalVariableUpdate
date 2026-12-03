// GVU 运行时：在酒馆助手脚本中扫描世界书、初始化数据、结算更新块并显示数据。不向提示词附加任何内容，发给模型的内容都由世界书决定。
import {
  PROTOCOL_VERSION,
  blockKey,
  REGISTRY_KEY,
  clearRegisteredIds,
  conformData,
  countRegisteredIds,
  extractBlocks,
  fingerprint,
  matchEntryComment,
  parseStructureEntry,
  registeredIdsOf,
  stripStatusPlaceholders,
  withStatusPlaceholders,
  renderData,
  settleBlocks,
} from './core.js';

const DISPLAY_CLASS = 'gvu-data';
const STYLE_ID = 'gvu-style';
const DISPLAY_SETTING_KEY = 'gvu_show_data';
const SKIPPED_GENERATION_TYPES = new Set(['quiet', 'impersonate']);
// 在末楼上原地生成的类型；重新生成另行判断
const REPLACING_GENERATION_TYPES = new Set(['swipe', 'continue']);
// 收到消息事件中不是模型回复的类型（script.js 开场白、slash-commands.js /sendas 等命令）
// 扩展插入的消息（如原生绘图扩展 stable-diffusion 发出的 extension）也不是
const NON_REPLY_TYPES = new Set(['command', 'first_message', 'extension']);
// GVU 生成前准备结束后，SillyTavern 还要等服务器响应（pingServer）才设置自己的生成状态；这段时间仍算生成中
const PREPARE_GRACE_MS = 10_000;
// 延后的改动在生成状态解除后多久内处理
const TOUCHED_POLL_MS = 1_000;
// SillyTavern regex_placement.AI_OUTPUT
const AI_OUTPUT_PLACEMENT = 2;
// 续写时 SillyTavern 计算最后一楼正则的深度（script.js 中 coreChat 的 depth 公式）
const CONTINUE_DEPTH = -1;
const CLEAR_SAVE_ATTEMPTS = 3;

const state = {
  /** @type {Map<string, object>} 当前聊天生效的声明，键为 ID */
  decls: new Map(),
  /** decls 属于哪个聊天；换了聊天、新的扫描完成之前不用旧聊天的声明 */
  declsChat: null,
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: new Set(),
  /** 生成期间被切换或编辑的楼层，键为消息本身，生成结束后回查 */
  touched: new Map(),
  /** 本轮生成开始时生效的 ID 与目标；结算时只认这一组 */
  round: null,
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
  /** 一次核对中读过的楼层变量；酒馆助手每次读取都会复制整楼变量 */
  floorCache: null,
  /**
   * @type {WeakMap<object, Map<string, Set<string>>>} 各消息中用户编辑的结果：编辑后的正文指纹 → 编辑前当前槽位记录的正文指纹。
   * 之后切回这段正文、槽位上仍是编辑前的记录时，它属于这个候选。只在内存中，重新加载聊天后不再有
   */
  editedPrints: new WeakMap(),
  /** 延后的改动等生成状态解除的计时器：宿主没有发结束事件（上锁前退出、结束后才解除标记）时也能处理 */
  touchedTimer: null,
  /** 世界书保存的次数（WORLDINFO_UPDATED），清除前的核对期间有保存时作废 */
  worldinfoVersion: 0,
};

const hostWindow = window.parent ?? window;
const notifier = globalThis.toastr ?? hostWindow.toastr;
const tavernContext = () => (globalThis.SillyTavern ?? hostWindow.SillyTavern).getContext();

/**
 * 与 MVU 读取 [InitVar] 相同：先用酒馆助手的 substitudeMacros 展开宏，再用酒馆助手自带的 YAML 解析（JSON 也是合法的 YAML）。
 * shortcut: 每次扫描世界书（每轮生成前、换聊天时）都会展开一次，{{random}} 每次不同、{{setvar}} 会重复执行；作者要用这类宏时改为只在建树时读取。
 */
const readInitVar = text => (globalThis.YAML ?? hostWindow.YAML).parse(substitudeMacros(text));

function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier?.warning(problem, 'GVU');
    console.warn('[GVU]', problem);
  }
}

/**
 * 是否正在生成：GVU 准备本轮期间，或 SillyTavern 自己的生成状态
 * （deactivateSendButtons 设置，解除界面锁定时清除；它在生成前事件之后才设置）。
 */
function isGenerating() {
  return state.preparing || Date.now() - state.preparedAt < PREPARE_GRACE_MS || hostWindow.document?.body?.dataset?.generating === 'true';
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

/** @param {{strict?: boolean}} [option] strict 为真时，单人聊天中读取角色绑定出错即抛出（清除前的核对不能把它当成没有绑定） */
function activeWorldbookNames({ strict = false } = {}) {
  const names = [...getGlobalWorldbookNames()];
  try {
    const character = getCharWorldbookNames('current');
    if (character.primary) names.push(character.primary);
    names.push(...character.additional);
  } catch (error) {
    if (strict && !tavernContext().groupId) throw new Error(`无法读取角色绑定的世界书：${error.message}`);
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
  const chatKey = currentChatKey();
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
      problems.push(`读取世界书“${name}”失败：${error.message}`);
      continue;
    }
    const inits = new Map();
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind === 'init') inits.set(matched.id, entry.content);
    }
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== 'structure') continue;
      mentioned.add(matched.id);
      const result = parseStructureEntry(entry.content, matched.id, inits.get(matched.id) ?? null, readInitVar);
      if (!result.ok) {
        problems.push(`世界书“${name}”的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        problems.push(`ID ${result.decl.id} 同时由“${existing.worldbook}”和“${name}”声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name });
    }
  }
  if (seq === state.scanSeq && currentChatKey() === chatKey) {
    report(problems);
    state.decls = decls;
    state.declsChat = chatKey;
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
  const cache = state.floorCache;
  if (cache?.has(messageId)) return cache.get(messageId);
  const variables = getVariables({ type: 'message', message_id: messageId }) ?? {};
  cache?.set(messageId, variables);
  return variables;
}

/** 在一次同步的核对或结算中复用读过的楼层变量；其中不能有等待。 */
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
 * 一条消息全部候选槽位中该 ID 的记录，只读，含各记录寄存的其他候选的记录。
 * 酒馆助手删除候选时没有同步移动变量，记录可能在别的槽位上。
 * @param {{exceptCurrent?: boolean, stashed?: boolean}} [option]
 */
function slotRecords(messageId, id, { exceptCurrent = false, stashed = true } = {}) {
  const message = tavernContext().chat[messageId];
  const all = message?.variables;
  if (typeof all !== 'object' || all === null) return [];
  const current = String(message.swipe_id ?? 0);
  return Object.entries(all)
    .filter(([key, variables]) => /^\d+$/.test(key) && typeof variables === 'object' && variables !== null && !(exceptCurrent && key === current))
    .map(([, variables]) => ownRecord(variables, id))
    .filter(Boolean)
    .flatMap(record => [record, ...(stashed ? stashOf(record.registration) : [])]);
}

/** 登记中寄存的其他候选的记录。 */
function stashOf(registration) {
  return (Array.isArray(registration.寄存) ? registration.寄存 : [])
    .filter(entry => entry && typeof entry.登记 === 'object' && entry.登记 !== null)
    .map(entry => ({ data: entry.data, registration: entry.登记 }));
}

/**
 * 写入当前槽位前，被挤出的其他候选的记录：当前槽位原有的记录（及其寄存）若属于仍存在的另一个候选，
 * 且别的槽位上没有它，就寄存在新登记里，之后切到那个候选时还能找回。
 */
function displacedRecords(messageId, id, current, newPrint) {
  if (!current) return [];
  const others = otherSwipePrints(messageId);
  const elsewhere = new Set(slotRecords(messageId, id, { exceptCurrent: true, stashed: false }).map(record => record.registration.正文指纹));
  const kept = new Map();
  for (const record of [current, ...stashOf(current.registration)]) {
    const print = record.registration.正文指纹;
    if (print === newPrint || !others.has(print) || elsewhere.has(print) || kept.has(print)) continue;
    const { 寄存: _nested, ...registration } = record.registration;
    kept.set(print, { data: record.data, 登记: registration });
  }
  return [...kept.values()];
}

/** 当前候选之外各候选正文的指纹。 */
function otherSwipePrints(messageId) {
  const message = tavernContext().chat[messageId];
  if (!Array.isArray(message?.swipes)) return new Set();
  const current = message.swipe_id ?? 0;
  return new Set(message.swipes.filter((_text, index) => index !== current).map(text => fingerprint(String(text))));
}

/**
 * 找出属于当前候选的记录。正文指纹相符的记录属于它，可能在别的槽位上或被寄存（删除候选后错位）。
 * 都不相符、正文是用户编辑得到的（编辑事件已指明改的是当前候选，或之前编辑过、当时在生成中又切走了）：
 * 当前槽位的旧记录算它的，除非那份记录对应的是另一个候选的正文。其他情况不沿用：
 * 删除候选后槽位上可能是已删除候选的记录。编辑成与另一个候选相同的正文时，直接用当前槽位的旧记录。
 * @param {'edit' | 'swipe' | 'open'} reason
 * @returns {{record: object, adopted: boolean} | null} adopted 表示记录来自别的槽位
 */
function findOwnRecord(messageId, id, variables, text, reason) {
  const textPrint = fingerprint(text);
  const current = ownRecord(variables, id);
  if (current?.registration.正文指纹 === textPrint) return { record: current, adopted: false };
  const others = otherSwipePrints(messageId);
  const currentIsOwn = current && !others.has(current.registration.正文指纹);
  // 改成了与另一个候选相同的正文：别处那份精确相符的记录是那个候选的，不能认领
  if (currentIsOwn && reason === 'edit' && others.has(textPrint)) return { record: current, adopted: false };
  const elsewhere = slotRecords(messageId, id).find(record => record.registration.正文指纹 === textPrint);
  if (elsewhere) return { record: elsewhere, adopted: true };
  const edited = state.editedPrints.get(tavernContext().chat[messageId])?.get(textPrint)?.has(current?.registration.正文指纹);
  return currentIsOwn && edited ? { record: current, adopted: false } : null;
}

/**
 * 取 beforeFloor 之前最近一个含该 ID 数据与登记的楼层，优先 AI 楼层。
 * 发送时卡的 MVU 或提示词模板会把上一楼的变量整份复制到用户楼层，编辑更早的楼层后这份副本就过时了；
 * 只在之前没有 AI 楼层的记录时（例如初始变量写在末尾的用户楼层）才用用户楼层的记录。
 */
function findParentRecord(id, beforeFloor) {
  let userFloorRecord = null;
  for (let floor = beforeFloor - 1; floor >= 0; floor -= 1) {
    const record = ownRecord(readFloorVariables(floor), id);
    if (!record) continue;
    if (isAssistantFloor(floor)) return record;
    userFloorRecord ??= record;
  }
  return userFloorRecord;
}

/** 楼层中存在同名但未登记的顶层键时，说明该键属于其他扩展。 */
function isForeignKey(variables, id) {
  return Object.hasOwn(variables, id) && !(variables[REGISTRY_KEY] && Object.hasOwn(variables[REGISTRY_KEY], id));
}

/** 从 floor 往前，最近一个含该键的楼层里它属于其他扩展：生成时据此跳过该 ID，之后核对这些楼层时同样跳过。 */
function isForeignAt(floor, id) {
  for (let index = floor; index >= 0; index -= 1) {
    const variables = readFloorVariables(index);
    if (Object.hasOwn(variables, id)) return isForeignKey(variables, id);
  }
  return false;
}

/**
 * 目标楼层的父层数据：最近一个有记录的楼层。之前没有记录时（初次挂载，或旧楼层的数据被清除），
 * 从初始变量起依次应用之前各 AI 楼层正文中的更新块重建；正文中没有块时就是初始变量。
 */
function parentBase(decl, floor) {
  const parent = findParentRecord(decl.id, floor);
  if (parent) return conformData(decl.schema, parent.data, decl.defaultData);
  let data = structuredClone(decl.defaultData);
  for (let index = 0; index < floor; index += 1) {
    const message = isAssistantFloor(index);
    if (message) data = settleBlocks(decl, data, extractBlocks(message.message), []).data;
  }
  return data;
}

/**
 * 与 MVU 相同：已挂载的 ID 在聊天中还没有数据时，立即把初始变量写入 floor，不等模型回复，出错也在发送前提示。
 * 之前的正文中已有它的更新块时（旧楼层的数据被清除），按正文重建。聊天中途挂载与新开局相同处理。
 * @returns {string[]} 写入了数据的 ID
 */
function initializeMissing(decls, floor) {
  if (floor < 0 || floor > lastMessageId() || decls.size === 0) return [];
  const missing = withFloorCache(() =>
    [...decls.values()].filter(decl => !isForeignAt(floor, decl.id) && !findParentRecord(decl.id, floor + 1)),
  );
  if (missing.length === 0) return [];
  const text = isAssistantFloor(floor)?.message;
  const blocks = text === undefined ? [] : extractBlocks(text);
  const updates = withFloorCache(() =>
    missing.map(decl => {
      // 写在 AI 楼层时连同本楼的块一起结算，并记下正文指纹，核对时视为与正文一致
      const result = settleBlocks(decl, parentBase(decl, floor), blocks, []);
      const registration = { 协议: PROTOCOL_VERSION, 已结算: result.prints };
      if (text !== undefined) registration.正文指纹 = fingerprint(text);
      return { id: decl.id, data: result.data, registration };
    }),
  );
  updateVariablesWith(
    variables => {
      const registry = { ...(variables[REGISTRY_KEY] ?? {}) };
      for (const update of updates) {
        variables[update.id] = update.data;
        registry[update.id] = update.registration;
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: 'message', message_id: floor },
  );
  state.floorCache?.delete(floor);
  // 生成前的初始化不改正文：续写会读取该楼正文，等收到回复结算时再补
  if (text !== undefined && !isGenerating()) placeStatusPlaceholders(floor);
  return updates.map(update => update.id);
}

/** 在 AI 楼层当前回复末尾放好本楼已登记 ID 的状态栏占位符（对标 MVU 在回复末尾补 <StatusPlaceHolderImpl/>）。 */
function placeStatusPlaceholders(messageId) {
  const message = isAssistantFloor(messageId);
  if (!message) return;
  const next = withStatusPlaceholders(message.message, registeredIdsOf(readFloorVariables(messageId)));
  if (next === message.message) return;
  setChatMessages([{ message_id: messageId, message: next }], { refresh: 'affected' }).catch(error =>
    console.error(`[GVU] 第 ${messageId} 楼补充状态栏占位符失败`, error),
  );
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
    console.warn('[GVU] 无法预测续写前缀，续写按块内容结算', error);
    return null;
  }
}

/**
 * 续写后的正文中，新写的部分从哪里开始；无法确定时返回 null。
 * 优先认 SillyTavern 实际使用的前缀：旧块被隐藏后又被原样重写一遍时，只有这样才能认出它是新动作。
 * 预测的前缀可以是空串（原回复只有被隐藏的更新块），原正文为空则不作为依据。
 */
function continueBoundary(round, text) {
  // 宿主拼进的附件或标题会随续写写回正文，其中的块不能当作模型新写的
  if (round.hostAdded) return null;
  // SillyTavern 开启“修剪空格”（默认开启）时对写回的整段正文 trim（script.js cleanUpMessage），前缀开头的空白也会去掉
  const variants = text => [text, text.trimEnd(), text.trimStart(), text.trim()];
  const candidates = [];
  if (typeof round.prefix === 'string') candidates.push(...variants(round.prefix));
  if (round.before) candidates.push(...variants(round.before));
  const hit = candidates.find(candidate => text.startsWith(candidate) && (candidate !== '' || round.prefix === ''));
  return hit === undefined ? null : hit.length;
}

/**
 * 生成前：初始化还没有数据的 ID，确定目标楼层，记下本轮生效的声明。不向提示词附加内容：
 * 世界书在这之后才被扫描，作者用宏或 EJS 读到的已是初始化后的数据。
 */
async function onGenerationAfterCommands(type, _option, dryRun) {
  // 并行的 quiet 生成也会走到这里，不能清掉正在进行的一轮
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  state.round = null;
  const seq = ++state.roundSeq;
  // 聊天身份在第一次等待之前固定：等待期间换了聊天，本轮作废
  const chatKey = currentChatKey();
  state.preparing = true;
  try {
    await prepareRound(type, seq, chatKey);
  } finally {
    if (seq === state.roundSeq && state.preparing) {
      state.preparing = false;
      state.preparedAt = Date.now();
    }
  }
}

async function prepareRound(type, seq, chatKey) {
  const scan = await scanWorldbooks();
  const stillCurrent = () => seq === state.roundSeq && currentChatKey() === chatKey;
  if (!stillCurrent()) return;
  const chat = tavernContext().chat;
  const last = chat.length - 1;
  // 重新生成会删掉末尾的非用户楼（含 /sys 旁白），在原楼号写入新回复（script.js Generate 中删除末楼的分支）
  const replacesLast =
    type === 'regenerate' ? last >= 0 && !chat[last].is_user : REPLACING_GENERATION_TYPES.has(type) && Boolean(isAssistantFloor(last));
  const mode = type === 'continue' && replacesLast ? 'continue' : 'fresh';
  // 用户楼在此之后才插入，新回复的楼层号此时还不确定，只知道在最后一楼之后
  const targetFloor = replacesLast ? last : last + 1;
  // 重新生成时末楼会被删掉，从它之前看
  const foreignFloor = type === 'regenerate' && replacesLast ? last - 1 : last;
  // 初始变量写在本轮回复之前的楼层：原地生成时写到目标的上一楼，结算时从那里接续
  initializeMissing(scan.decls, replacesLast ? last - 1 : last);
  const active = new Map();
  const own = new Map();
  withFloorCache(() => collectRound(scan.decls, mode, targetFloor, foreignFloor, { active, own }));
  if (type === 'swipe' && replacesLast) withFloorCache(() => resetNewSwipe(last, active));
  // 目标按消息本身记：生成期间删除或插入了更早的楼层时重新定位。新回复是本轮开始时还不存在的消息（重新生成时被删的旧末楼也算已有）
  const round = { chatKey, target: replacesLast && type !== 'regenerate' ? chat[last] : null, existing: new WeakSet(chat), mode, decls: active, own };
  // 原地生成的候选序号（新建 swipe 时 SillyTavern 已先把序号设为新候选的位置）：收到回复时当前候选须仍是它
  if (round.target) round.swipeId = chat[last].swipe_id ?? 0;
  if (mode === 'continue') {
    round.before = isAssistantFloor(last).message;
    // 宿主会把附件正文和标题拼进续写前缀（chats.js appendFileContent、script.js 标题），预测不到，按块内容结算
    round.hostAdded = hasHostAdditions(chat[last]);
    // 先登记本轮：等待正则模块期间删除候选时，删除事件也要能更新它
    state.round = round;
    if (active.size > 0 && !round.hostAdded) round.prefix = await promptPrefixOf(round.before);
    if (!stillCurrent()) return;
  }
  // 空集合也要记下：本轮没有生效的 ID 时，新回复中的块一律不结算
  round.ready = true;
  state.round = round;
}

/**
 * 新建 swipe 时，新候选里已有一份从原来显示的候选整份复制来的变量（2026-12-03 实测，角色卡的 MVU 随后只把自己的 stat_data 换成上一楼的）。
 * 作者用宏读取数据时读的正是这个候选，因此生成前把各 ID 换成上一版数据，登记换成不含正文指纹的新登记：这份数据还没有结算过本候选的正文。
 */
function resetNewSwipe(floor, active) {
  const updates = [...active.values()].map(decl => [decl.id, parentBase(decl, floor)]);
  if (updates.length === 0) return;
  updateVariablesWith(
    variables => {
      const registry = { ...(variables[REGISTRY_KEY] ?? {}) };
      for (const [id, data] of updates) {
        variables[id] = data;
        // 仍须登记：未登记的同名键会被当成其他扩展的。没有正文指纹，核对时不会被当成本候选已结算的记录
        registry[id] = { 协议: PROTOCOL_VERSION, 已结算: [] };
      }
      variables[REGISTRY_KEY] = registry;
      return variables;
    },
    { type: 'message', message_id: floor },
  );
  state.floorCache?.delete(floor);
}

/** 本轮生效的各 ID。续写在目标楼层自身的数据上结算：先核对，再留一份快照。 */
function collectRound(decls, mode, targetFloor, foreignFloor, { active, own }) {
  let targetVariables = null;
  let targetPrint = null;
  if (mode === 'continue') {
    ensureFloorConsistent(targetFloor, 'swipe');
    targetVariables = readFloorVariables(targetFloor);
    targetPrint = fingerprint(isAssistantFloor(targetFloor).message);
  }
  for (const decl of decls.values()) {
    if (isForeignAt(foreignFloor, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书“${decl.worldbook}”未加载`]);
      continue;
    }
    const record = targetVariables && ownRecord(targetVariables, decl.id);
    if (record && record.registration.正文指纹 === targetPrint) {
      own.set(decl.id, { data: conformData(decl.schema, record.data, decl.defaultData), registration: record.registration });
    }
    active.set(decl.id, decl);
  }
}

/** 消息是否带有宿主会拼进续写前缀的附件或标题（script.js 中 extra.title 与 extra.media 的标题）。 */
function hasHostAdditions(message) {
  const extra = message?.extra;
  return (
    (Array.isArray(extra?.files) && extra.files.length > 0) ||
    Boolean(extra?.title && extra?.append_title) ||
    (Array.isArray(extra?.media) && extra.media.some(item => item?.title && item?.append_title))
  );
}

/** 本轮原地生成的目标楼层号；不是原地生成或目标已被删除时为 -1。 */
const targetFloorOf = round => (round.target ? tavernContext().chat.indexOf(round.target) : -1);

/**
 * 收到的回复是否是本轮的目标。命令插入的消息和开场白不是本轮的回复。
 * 不是原地生成时，新回复是本轮开始时还不存在的消息：迟到的历史楼收件不会被当成本轮回复。
 */
function matchesRound(round, messageId, type) {
  if (!round?.ready || NON_REPLY_TYPES.has(type) || round.chatKey !== currentChatKey()) return false;
  const message = tavernContext().chat[messageId];
  if (round.target) return message === round.target;
  return Boolean(message) && !round.existing.has(message);
}

const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const blockKeys = (blocks, id) => blocks.filter(block => block.id === id).map(blockKey);

/** 登记中与基线有关的字段，原样带到下一版登记。 */
const baselineOf = registration => ({ 基线: registration.基线, 基线块: registration.基线块 });

/** 从父层按正文结算一个 ID。 */
function settleFresh(decl, messageId, blocks) {
  const result = settleBlocks(decl, parentBase(decl, messageId), blocks, []);
  return { result, registration: { 已结算: result.prints } };
}

/**
 * 从基线重算：基线已含 基线块 的效果，正文中依次跳过这些块，其余的应用在基线上。
 * 基线块被改掉或删掉时，它的效果已在基线中，无法撤销，只提示。
 */
function settleFromBaseline(decl, messageId, blocks, registration) {
  const included = registration.基线块 ?? [];
  const ownBlocks = blocks.filter(item => item.id === decl.id);
  // 按顺序对齐（最长公共子序列）：仍在正文中的基线块照旧不再应用，其余的块是新的
  const kept = alignedBlocks(included, ownBlocks.map(blockKey));
  const matched = ownBlocks.filter((_block, index) => kept.has(index)).map(blockKey);
  const rest = ownBlocks.filter((_block, index) => !kept.has(index));
  if (matched.length < included.length) {
    report([`${decl.id} 第 ${messageId} 楼中续写前已生效的更新块被改动，它们的效果无法撤销`]);
  }
  const result = settleBlocks(decl, conformData(decl.schema, registration.基线, decl.defaultData), rest, []);
  return { result, registration: { 已结算: blockKeys(blocks, decl.id), ...baselineOf(registration), 基线块: matched } };
}

/** 两串块记法的最长公共子序列中，第二串被对齐的下标。 */
function alignedBlocks(baseline, current) {
  const lengths = Array.from({ length: baseline.length + 1 }, () => new Array(current.length + 1).fill(0));
  for (let i = baseline.length - 1; i >= 0; i -= 1) {
    for (let j = current.length - 1; j >= 0; j -= 1) {
      lengths[i][j] = baseline[i] === current[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const kept = new Set();
  for (let i = 0, j = 0; i < baseline.length && j < current.length; ) {
    if (baseline[i] === current[j]) {
      kept.add(j);
      i += 1;
      j += 1;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) i += 1;
    else j += 1;
  }
  return kept;
}

/**
 * 续写：在续写前的数据（快照）上只应用新写的块。能确定新写部分的起点时按位置区分新旧块，
 * 否则把与已结算内容相同的块当作旧块。旧块没有全部留在正文中时（被隐藏正则去掉），
 * 把续写前的数据存为基线，并记下仍在正文中的旧块，之后修改本楼更新块时从基线重算。
 */
function settleContinue(decl, messageId, blocks, boundary, own) {
  if (boundary === null) report([`第 ${messageId} 楼续写后无法确定新写部分的起点，${decl.id} 按块内容结算，请核对数据`]);
  if (!own) return settleFresh(decl, messageId, blocks);
  const registration = own.registration;
  const settled = registration.已结算 ?? [];
  const ownBlocks = blocks.filter(block => block.id === decl.id);
  let old;
  if (boundary !== null) {
    old = ownBlocks.filter(block => block.end <= boundary);
  } else {
    const remaining = new Map();
    for (const key of settled) remaining.set(key, (remaining.get(key) ?? 0) + 1);
    old = ownBlocks.filter(block => {
      const count = remaining.get(blockKey(block)) ?? 0;
      if (count > 0) remaining.set(blockKey(block), count - 1);
      return count > 0;
    });
  }
  const added = ownBlocks.filter(block => !old.includes(block));
  const result = settleBlocks(decl, own.data, added, []);
  const oldKeys = old.map(blockKey);
  const next = { 已结算: blockKeys(blocks, decl.id) };
  // 旧块都还在：沿用原有基线（可能没有）
  if (sameList(oldKeys, settled)) Object.assign(next, baselineOf(registration));
  else Object.assign(next, { 基线: own.data, 基线块: oldKeys });
  return { result, registration: next };
}

/**
 * 核对时重算一个 ID：本楼更新块（顺序和解析结果）没变时保留数据；变了时从基线或父层按正文重算。
 * 记录来自别的槽位时把它搬到当前候选。
 * @returns {{result?: object, data?: object, registration: object}}
 */
function settleRecheck(decl, messageId, blocks, found, textPrint) {
  if (!found) return settleFresh(decl, messageId, blocks);
  const registration = found.record.registration;
  // 正文相同，或本楼的更新块（含出错标记）没变时，记录有效
  if (registration.正文指纹 === textPrint || sameList(blockKeys(blocks, decl.id), registration.已结算 ?? [])) {
    return {
      data: found.adopted ? found.record.data : undefined,
      registration: { 已结算: registration.已结算 ?? [], ...baselineOf(registration) },
    };
  }
  if (registration.基线 !== undefined) return settleFromBaseline(decl, messageId, blocks, registration);
  return settleFresh(decl, messageId, blocks);
}

/**
 * 结算某个 AI 楼层当前 swipe 的更新块，并写入该楼层的变量。
 * @param {'fresh' | 'continue' | 'recheck'} mode
 * @param {Map<string, object>} decls 要结算的声明；未列出的 ID 保持原样
 * @param {{boundary?: number | null, snapshot?: Map<string, object>, reason?: 'edit' | 'swipe' | 'open'}} [option]
 * boundary 是续写时新写部分的起点，snapshot 是续写前各 ID 的记录，reason 是核对的起因
 */
function settleFloor(messageId, mode, decls, { boundary = null, snapshot = new Map(), reason = 'swipe' } = {}) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return true;
  const blocks = extractBlocks(message.message);
  const variables = readFloorVariables(messageId);
  const common = { 协议: PROTOCOL_VERSION, 正文指纹: fingerprint(message.message) };
  const updates = [];
  let complete = true;
  for (const decl of decls.values()) {
    if (isForeignAt(messageId, decl.id)) {
      complete = false;
      continue;
    }
    let outcome;
    if (mode === 'continue') outcome = settleContinue(decl, messageId, blocks, boundary, snapshot.get(decl.id));
    else if (mode === 'recheck') {
      outcome = settleRecheck(decl, messageId, blocks, findOwnRecord(messageId, decl.id, variables, message.message, reason), common.正文指纹);
    }
    else outcome = settleFresh(decl, messageId, blocks);
    for (const { operation, reason: why } of outcome.result?.rejected ?? []) {
      console.warn(`[GVU] ${decl.id} 第 ${messageId} 楼的指令被撤销：${why}`, operation);
    }
    const stash = displacedRecords(messageId, decl.id, ownRecord(variables, decl.id), common.正文指纹);
    const registration = { ...common, ...outcome.registration, 寄存: stash.length > 0 ? stash : undefined };
    for (const key of Object.keys(registration)) if (registration[key] === undefined) delete registration[key];
    updates.push({ id: decl.id, data: outcome.result ? outcome.result.data : outcome.data, registration });
  }
  if (updates.length === 0) return complete;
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
  state.floorCache?.delete(messageId);
  placeStatusPlaceholders(messageId);
  return complete;
}

/**
 * 逐个 ID 核对当前 swipe 的登记与正文，不符的重新核对，一致的保留原值。
 * - edit：正文被改过。没有记录的 ID 不补算：结算这一楼的那一轮它没有生效。
 * - swipe：换到了另一个候选。没有记录、但正文中有它的块时补算（如一次生成的多个候选）。
 * - open：打开聊天或收到本轮之外的消息。只修正错位或过期的记录，不补算。
 * @param {'edit' | 'swipe' | 'open'} reason
 * @returns {boolean} 是否有 ID 的数据被重算
 */
function ensureFloorConsistent(messageId, reason) {
  return withFloorCache(() => checkFloor(messageId, reason));
}

function checkFloor(messageId, reason) {
  const message = isAssistantFloor(messageId);
  if (!message || state.decls.size === 0 || state.declsChat !== currentChatKey()) return false;
  const variables = readFloorVariables(messageId);
  const textPrint = fingerprint(message.message);
  let blocks = null;
  const stale = new Map(
    [...state.decls].filter(([id]) => {
      if (isForeignAt(messageId, id)) return false;
      const record = ownRecord(variables, id);
      if (record) return record.registration.正文指纹 !== textPrint;
      if (reason === 'edit') return false;
      if (slotRecords(messageId, id).some(item => item.registration.正文指纹 === textPrint)) return true;
      if (reason !== 'swipe') return false;
      blocks ??= extractBlocks(message.message);
      return blocks.some(block => block.id === id);
    }),
  );
  if (stale.size === 0) return false;
  const before = Object.fromEntries([...stale.keys()].map(id => [id, JSON.stringify(variables[id])]));
  settleFloor(messageId, 'recheck', stale, { reason });
  state.floorCache?.delete(messageId);
  const after = readFloorVariables(messageId);
  return [...stale.keys()].some(id => JSON.stringify(after[id]) !== before[id]);
}

/** 历史楼层被改后，后续楼层的数据仍基于旧值；第一版只提示，不自动重算后续楼层。 */
function warnIfLaterFloorsDepend(messageId) {
  for (let floor = messageId + 1; floor <= lastMessageId(); floor += 1) {
    const variables = readFloorVariables(floor);
    if ([...state.decls.keys()].some(id => ownRecord(variables, id))) {
      notifier?.info(`第 ${messageId} 楼的 GVU 数据已按正文重新计算，之后楼层仍基于修改前的值；如需同步后续楼层，请使用“重演楼层”`, 'GVU');
      return;
    }
  }
}

/** 记下一次真正改了正文的编辑：编辑后的正文指纹 → 编辑前当前槽位各记录的正文指纹。取消编辑（正文没变）不记。 */
function noteEdit(messageId, message) {
  const text = isAssistantFloor(messageId)?.message;
  if (text === undefined) return;
  const textPrint = fingerprint(text);
  const registry = readFloorVariables(messageId)[REGISTRY_KEY] ?? {};
  if (Object.values(registry).some(registration => registration?.正文指纹 === textPrint)) return;
  if (Object.keys(registry).some(id => slotRecords(messageId, id).some(record => record.registration.正文指纹 === textPrint))) return;
  const before = new Set(Object.values(registry).map(registration => registration?.正文指纹).filter(print => print && print !== textPrint));
  if (before.size === 0) return;
  const edits = state.editedPrints.get(message) ?? new Map();
  edits.set(textPrint, new Set([...(edits.get(textPrint) ?? []), ...before]));
  state.editedPrints.set(message, edits);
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
    if (!isGenerating()) guarded('核对楼层', processTouched)();
  }, TOUCHED_POLL_MS);
  // node 测试中不让计时器拖住进程；浏览器中没有这个方法
  state.touchedTimer.unref?.();
}

/** 切换、编辑、删除候选后核对该楼层；生成期间先记下，结束后再核对。 */
function recheckFloor(messageId, reason) {
  const message = tavernContext().chat[messageId];
  if (reason === 'edit' && message) noteEdit(messageId, message);
  // 生成已结束、本轮回复迟迟未到时用户改了目标楼层的正文：本轮已过期，之后的结束或收件事件不能再用续写前的快照。
  // 取消编辑也会发编辑事件，正文没变时保留
  const round = state.round;
  const text = isAssistantFloor(messageId)?.message;
  if (!isGenerating() && round?.ended && round.target === message && text !== (round.settledText ?? round.before)) state.round = null;
  // 生成期间对本轮目标楼的通知，正文仍是续写前（或上次结算时）的样子：取消编辑之类，不算改动
  if (isGenerating() && round?.target === message && text === (round.settledText ?? round.before)) return;
  // 换聊天后的扫描尚未完成：先记下，扫描完成后核对
  if (isGenerating() || state.declsChat !== currentChatKey()) {
    const chatKey = currentChatKey();
    // 按消息本身记：生成结束前在它之前插入或删除了楼层时重新定位，同一楼号上的不同消息也各自核对
    if (!message) return;
    // 期间换过候选时按换候选处理：当前槽位的记录不一定属于它
    const merged = state.touched.get(message)?.reason === 'swipe' ? 'swipe' : reason;
    state.touched.set(message, { chatKey, reason: merged });
    watchTouched();
    return;
  }
  if (ensureFloorConsistent(messageId, reason)) warnIfLaterFloorsDepend(messageId);
  renderDisplay(messageId);
}

/**
 * 生成结束、停止或失败：核对生成期间被改动的楼层，只处理当前聊天的。
 * 流式续写在结束时正文已经写好，出错时不会再收到回复（script.js onErrorStreaming），正文变了就在此先结算并记下结算时的正文；
 * 之后的结束、停止或收件事件正文没变时不再结算，变了（停止时最后一段才写回）再按快照结算。
 * 正文与续写前相同时不在此结算：没有任何输出也是这样（请求失败、被拦截器中止），只有收到回复才能确认是模型原样重写了旧块。
 */
function onGenerationFinished() {
  const chatKey = currentChatKey();
  state.preparedAt = 0;
  const round = state.round;
  if (round?.ready && round.mode === 'continue' && round.chatKey === chatKey) {
    round.ended = true;
    const floor = targetFloorOf(round);
    const text = isAssistantFloor(floor)?.message;
    // 生成期间目标楼层有编辑事件（宿主或用户）：正文变化不一定是模型写的，只在收到回复时按快照结算，
    // 之后的结束事件也不再结算（如出错后的代写生成），先由延后的编辑核对
    if (state.touched.has(round.target)) round.awaitReceipt = true;
    else if (!round.awaitReceipt && text !== undefined && text !== round.before && text !== round.settledText) {
      if (settleRound(round, floor)) round.settledText = text;
    }
  }
  processTouched();
}

/** 停止：准备本轮尚未完成时本轮作废（普通的结束事件可能来自并行的 quiet 生成，不据此作废）。 */
function onGenerationStopped() {
  const round = state.round;
  if (state.preparing || (round && !round.ready)) {
    state.preparing = false;
    state.round = null;
    state.roundSeq += 1;
  }
  onGenerationFinished();
}

/** 核对生成期间或扫描期间记下的改动，只处理当前聊天的；当前聊天的声明还没扫描好时留着。 */
function processTouched() {
  const chatKey = currentChatKey();
  if (state.declsChat !== chatKey) return;
  for (const [message, { chatKey: touchedChat, reason }] of state.touched) {
    state.touched.delete(message);
    if (touchedChat !== chatKey) continue;
    const index = tavernContext().chat.indexOf(message);
    if (index < 0) continue;
    if (ensureFloorConsistent(index, reason)) warnIfLaterFloorsDepend(index);
    renderDisplay(index);
  }
}

/**
 * 按本轮方式结算目标楼层，返回本轮生效的 ID 是否都已处理（有 ID 因同名外部键暂时跳过时为假，之后收件再试）。原地生成（新建 swipe、续写）的候选已被删除、换了位置或已切走时不结算，改为核对当前候选并提示。
 * 续写后正文与续写前相同也要结算：旧块被隐藏时，这说明模型把它原样重写了一遍。
 */
function settleRound(round, messageId) {
  let boundary = null;
  if (round.target) {
    const target = tavernContext().chat[messageId];
    if (round.lost || target !== round.target || (target.swipe_id ?? 0) !== round.swipeId) {
      if (round.decls.size > 0) report([`第 ${messageId} 楼生成期间候选回复有变化，GVU 没有结算这次回复，请核对数据`]);
      ensureFloorConsistent(messageId, 'swipe');
      return true;
    }
  }
  if (round.mode === 'continue') {
    boundary = continueBoundary(round, isAssistantFloor(messageId)?.message ?? '');
  }
  return withFloorCache(() => settleFloor(messageId, round.mode, round.decls, { boundary, snapshot: round.own }));
}

/** 收到回复：属于本轮的目标楼层时按本轮方式结算，其余情况（开场白、命令插入的消息等）只核对。 */
function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type)) return;
  const round = state.round;
  if (matchesRound(round, messageId, type)) {
    state.round = null;
    state.preparedAt = 0;
    const message = tavernContext().chat[messageId];
    state.touched.delete(message);
    // 流式续写已在结束时结算过同一份正文
    if (round.settledText === undefined || round.settledText !== isAssistantFloor(messageId)?.message) settleRound(round, messageId);
  } else if (!round || round.chatKey !== currentChatKey()) {
    ensureFloorConsistent(messageId, 'open');
  }
  // 本轮之外但仍在同一聊天中生成的回复（如其他扩展插入的）：它不是本轮的目标，不结算
  renderDisplay(messageId);
}

// ── 清除指定 ID（设计草稿第十一节） ──

/** 清除前核对用的世界书名单：当前生效的，加上群聊各成员绑定的（群聊空闲时没有当前角色）。 */
function clearWorldbookNames() {
  const names = activeWorldbookNames({ strict: true });
  const context = tavernContext();
  const group = context.groupId ? context.groups?.find(item => item.id === context.groupId) : null;
  for (const avatar of group?.members ?? []) {
    const books = getCharWorldbookNames(avatar);
    if (books.primary) names.push(books.primary);
    names.push(...books.additional);
  }
  return [...new Set(names)];
}

/**
 * 读取名单中各世界书提到的 ID：服务器上的文件和页面中的副本都看，任何一处读取失败都记为失败。
 * 不只靠酒馆助手：SillyTavern 读书失败时返回空，助手会把它当成空书。
 */
async function readMentionedIds() {
  const names = clearWorldbookNames();
  const context = tavernContext();
  const mentioned = new Set();
  const failed = [];
  const note = comment => {
    const matched = matchEntryComment(String(comment ?? ''));
    if (matched?.kind === 'structure') mentioned.add(matched.id);
  };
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
      for (const entry of await getWorldbook(name)) note(entry.name);
    } catch (error) {
      failed.push(name);
      console.warn(`[GVU] 读取世界书“${name}”失败`, error);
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

/** 从服务器读回清除时的聊天，确认其中已没有这些 ID 的登记。 */
async function savedChatHasNone([url, body], ids) {
  const context = tavernContext();
  const response = await hostWindow.fetch(url, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`读取聊天返回 ${response.status}`);
  const lines = await response.json();
  if (!Array.isArray(lines) || lines.length < 2) throw new Error('服务器上的聊天为空');
  const remaining = countRegisteredIds(lines);
  return ids.every(id => !remaining.has(id));
}

/** 保存聊天并读回核对；SillyTavern 的保存在超时或请求失败时不会报错，且总是保存当时打开的聊天。 */
async function saveClearedChat(chatKey, locator, ids) {
  const context = tavernContext();
  let lastError = null;
  for (let attempt = 0; attempt < CLEAR_SAVE_ATTEMPTS; attempt += 1) {
    if (currentChatKey() !== chatKey) break;
    try {
      await context.saveChat();
      if (await savedChatHasNone(locator, ids)) return true;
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
  const version = state.worldinfoVersion;
  const check = await readMentionedIds();
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新选择');
  if (state.worldinfoVersion !== version) throw new Error('核对期间有世界书被保存，请再试一次');
  if (check.failed.length > 0) throw new Error(`读取世界书“${check.failed.join('、')}”失败，无法确认 ID 是否已取消挂载`);
  if (!sameList(check.names, clearWorldbookNames())) throw new Error('世界书的挂载状态在核对期间有变化，请再试一次');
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

/**
 * 从 start 楼起到最新一楼，依次按上一楼的数据重新结算各 AI 楼层当前回复中的更新块（对标 MVU 的“重演楼层”；
 * start 为最新一楼时即“重新处理变量”）。只改已挂载的 ID，其他回复候选不动。
 * 续写时有旧块被隐藏的楼层，正文不足以重算，保留原数据。
 * @returns {Promise<{floors: number, kept: number[]}>}
 */
export async function replayFloors(start) {
  assertIdle();
  const last = lastMessageId();
  if (last < 0) throw new Error('当前聊天没有楼层');
  if (!Number.isInteger(start) || start < 0 || start > last) throw new Error(`楼层应在 0 到 ${last} 之间`);
  let floors = 0;
  const kept = [];
  for (let floor = start; floor <= last; floor += 1) {
    if (!isAssistantFloor(floor)) {
      withFloorCache(() => refreshCopies(floor));
      continue;
    }
    withFloorCache(() => {
      const variables = readFloorVariables(floor);
      const decls = new Map([...state.decls].filter(([id]) => ownRecord(variables, id)?.registration.基线 === undefined));
      if (decls.size < state.decls.size) kept.push(floor);
      settleFloor(floor, 'fresh', decls);
    });
    renderDisplay(floor);
    floors += 1;
  }
  await tavernContext().saveChat();
  return { floors, kept };
}

/**
 * 用户楼层中复制来的 GVU 数据（发送时由提示词模板或卡的 MVU 复制）按上一版数据刷新：
 * 作者用宏或 EJS 读数据时，读的是最近一个有变量的楼层，过时的副本会被发给模型。只改已有副本的已登记 ID。
 */
function refreshCopies(floor) {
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
 * 删除旧楼层（全部回复候选）中 GVU 的数据和登记，只保留最近两个有 GVU 数据的楼层及其之后的楼层，减小聊天文件。
 * 保留两个：重新生成最新回复时要从上一个记录接续。之后需要更早的数据时，按正文中的更新块重建。
 * @returns {Promise<{changed: number, keptFrom: number | null}>}
 */
export async function clearOldFloors() {
  assertIdle();
  const recent = [];
  for (let floor = lastMessageId(); floor >= 0 && recent.length < 2; floor -= 1) {
    if (Object.keys(readFloorVariables(floor)[REGISTRY_KEY] ?? {}).length > 0) recent.push(floor);
  }
  if (recent.length < 2) return { changed: 0, keptFrom: null };
  const changed = clearRegisteredIds(tavernContext().chat, null, recent[1]);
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
function onSwipeDeleted({ messageId, swipeId }) {
  // 正在续写的候选前面被删了一个，它的序号前移；它自己被删时快照作废
  const round = state.round;
  if (round?.target && round.chatKey === currentChatKey() && targetFloorOf(round) === messageId) {
    if (swipeId < round.swipeId) round.swipeId -= 1;
    else if (swipeId === round.swipeId) round.lost = true;
  }
  const message = tavernContext().chat[messageId];
  if (message && Array.isArray(message.swipes) && message.mes !== message.swipes[message.swipe_id ?? 0]) return;
  recheckFloor(messageId, 'swipe');
}

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded('生成前准备', onGenerationAfterCommands));
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, stripPlaceholdersFromChat);
eventOn(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, stripPlaceholdersFromText);
eventOn(tavern_events.GENERATION_ENDED, guarded('生成结束', onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded('生成停止', onGenerationStopped));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded('结算更新块', onMessageReceived));
eventOn(tavern_events.MESSAGE_SWIPED, guarded('核对楼层', messageId => recheckFloor(Number(messageId), 'swipe')));
eventOn(tavern_events.MESSAGE_UPDATED, guarded('核对楼层', messageId => recheckFloor(Number(messageId), 'edit')));
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded('删除候选', onSwipeDeleted));
eventOn(
  tavern_events.WORLDINFO_UPDATED,
  guarded('世界书更新', () => {
    state.worldinfoVersion += 1;
  }),
);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', messageId => renderDisplay(messageId)));
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
/** 重新扫描当前聊天的世界书，核对最后一楼并刷新显示。 */
const refreshChat = guarded('切换聊天', async () => {
  // 不清除 state.round：该事件不一定意味着换了聊天，本轮记录自带聊天身份校验
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  // 期间又换了聊天或有更新的扫描：这次回调作废，留给后来的
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) return;
  // 先处理扫描期间记下的改动（可能改了更早的楼层），再核对最后一楼：下一轮会沿用它的数据
  if (!isGenerating()) processTouched();
  ensureFloorConsistent(lastMessageId(), 'open');
  if (!isGenerating()) initializeMissing(scan.decls, lastMessageId());
  renderAllDisplays();
});

eventOn(tavern_events.CHAT_CHANGED, refreshChat);

guarded('初始化', async () => {
  await loadDeclarations();
  if (!isGenerating()) processTouched();
  if (!isGenerating() && state.declsChat === currentChatKey()) initializeMissing(state.decls, lastMessageId());
  renderAllDisplays();
})();
