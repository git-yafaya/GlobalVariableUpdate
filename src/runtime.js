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

const state = {
  /** @type {Map<string, object>} 当前生效的声明，键为 ID */
  decls: new Map(),
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: new Set(),
  generating: false,
  /** 生成期间被切换或编辑的楼层，生成结束后回查 */
  touchedWhileGenerating: new Set(),
  /** 本轮生成实际注入的内容：{chatId, floor, mode, decls}；结算时只认这一组 */
  round: null,
  /** 世界书扫描的序号，较早发起的扫描不能覆盖较新的结果 */
  scanSeq: 0,
};

const notifier = globalThis.toastr ?? window.parent.toastr;
const tavernContext = () => (globalThis.SillyTavern ?? window.parent.SillyTavern).getContext();

function report(problems) {
  for (const problem of problems) {
    if (state.reported.has(problem)) continue;
    state.reported.add(problem);
    notifier?.warning(problem, 'GVU');
    console.warn('[GVU]', problem);
  }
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

/** 扫描当前生效的世界书，收集 GVU 声明；同一 ID 只加载先出现的一本。 */
async function loadDeclarations() {
  // shortcut: 每次生成都重新读取世界书，聊天很长或世界书很多时再按 WORLDINFO_UPDATED 做缓存
  const seq = ++state.scanSeq;
  const decls = new Map();
  const problems = [];
  for (const name of activeWorldbookNames()) {
    let entries;
    try {
      entries = await getWorldbook(name);
    } catch (error) {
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
  if (seq !== state.scanSeq) return state.decls;
  report(problems);
  state.decls = decls;
  return decls;
}

/** 聊天中最后一个楼层号；空聊天为 -1。不用酒馆助手的末楼函数：它会跳过正在生成的候选。 */
function lastMessageId() {
  return tavernContext().chat.length - 1;
}

function currentChatId() {
  return tavernContext().getCurrentChatId?.() ?? null;
}

function readFloorVariables(messageId) {
  return getVariables({ type: 'message', message_id: messageId }) ?? {};
}

/** 该楼层当前 swipe 中属于 GVU 的数据；没有登记时返回 null。只认自有属性。 */
function ownRecord(variables, id) {
  const registry = variables[REGISTRY_KEY];
  if (!registry || !Object.hasOwn(registry, id) || !Object.hasOwn(variables, id)) return null;
  return { data: variables[id], registration: registry[id] };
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

/**
 * 计算某个 ID 在目标楼层的上一版数据。
 * @param {'fresh' | 'continue'} mode fresh 从父层起算；continue 沿用目标楼层自身已结算的数据
 */
function baseFor(decl, floor, mode) {
  if (mode === 'continue' && floor <= lastMessageId()) {
    const own = ownRecord(readFloorVariables(floor), decl.id);
    if (own) {
      return {
        data: conformData(decl.schema, own.data, decl.defaultData),
        prints: own.registration.已结算 ?? [],
        pending: Boolean(own.registration.待补全),
      };
    }
  }
  const parent = findParentRecord(decl.id, floor);
  if (parent) {
    return { data: conformData(decl.schema, parent.data, decl.defaultData), prints: [], pending: Boolean(parent.registration.待补全) };
  }
  return { data: structuredClone(decl.defaultData), prints: [], pending: Boolean(decl.completion) };
}

function isAssistantFloor(messageId) {
  // 负数在 getChatMessages 中表示倒数楼层，这里只接受实际楼层号
  if (!Number.isInteger(messageId) || messageId < 0 || messageId > lastMessageId()) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === 'assistant' ? message : null;
}

/** 生成前：确定目标楼层，注入协议说明、结构与当前数据，并记下本轮实际注入的声明。 */
async function onGenerationAfterCommands(type, _option, dryRun) {
  if (dryRun) return;
  uninjectPrompts([INJECTION_ID]);
  state.round = null;
  if (SKIPPED_GENERATION_TYPES.has(type)) return;
  const decls = await loadDeclarations();
  if (decls.size === 0) return;

  const last = lastMessageId();
  const replacesLast = REPLACING_GENERATION_TYPES.has(type) && isAssistantFloor(last);
  const targetFloor = replacesLast ? last : last + 1;
  const mode = type === 'continue' ? 'continue' : 'fresh';
  // 续写沿用目标楼层自身的数据，先确认它与正文一致
  if (mode === 'continue' && replacesLast) ensureFloorConsistent(targetFloor);
  const latestVariables = last >= 0 ? readFloorVariables(last) : {};

  const injected = new Map();
  const items = [];
  for (const decl of decls.values()) {
    if (isForeignKey(latestVariables, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书「${decl.worldbook}」未加载`]);
      continue;
    }
    const base = baseFor(decl, targetFloor, mode);
    items.push({ decl, data: base.data, completion: base.pending ? decl.completion : null });
    injected.set(decl.id, decl);
  }
  if (items.length === 0) return;
  state.round = { chatId: currentChatId(), floor: targetFloor, mode, decls: injected };
  injectPrompts([{ id: INJECTION_ID, position: 'in_chat', depth: 0, role: 'system', content: renderPrompt(items), should_scan: false }], {
    once: true,
  });
}

/**
 * 结算某个 AI 楼层当前 swipe 的更新块，并写入该楼层的变量。
 * @param {Map<string, object>} decls 要结算的声明；未列出的 ID 保持原样
 */
function settleFloor(messageId, mode, decls) {
  const message = isAssistantFloor(messageId);
  if (!message || decls.size === 0) return;
  const blocks = extractBlocks(message.message);
  const textPrint = fingerprint(message.message);
  const variables = readFloorVariables(messageId);
  const updates = [];
  for (const decl of decls.values()) {
    if (isForeignKey(variables, decl.id)) continue;
    const base = baseFor(decl, messageId, mode);
    const result = settleBlocks(decl, base.data, blocks, base.prints);
    for (const { operation, reason } of result.rejected) {
      console.warn(`[GVU] ${decl.id} 第 ${messageId} 楼的指令被撤销：${reason}`, operation);
    }
    updates.push({
      id: decl.id,
      data: result.data,
      registration: {
        协议: PROTOCOL_VERSION,
        待补全: base.pending && result.applied === 0,
        已结算: result.prints,
        正文指纹: textPrint,
      },
    });
  }
  if (updates.length === 0) return;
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
    { type: 'message', message_id: messageId },
  );
}

/**
 * 逐个 ID 核对当前 swipe 的登记与正文：不一致（继承自父层、候选错位或正文被改）的 ID 从父层按正文重新结算，一致的保留原值。
 * 续写的方式取自本轮注入时的生成类型，因此非流式续写报告的 appendFinal 也按续写结算。
 * @param {{onlyRegistered?: boolean}} [option] onlyRegistered 为真时只核对已登记的 ID，不为从未结算的楼层写入数据
 * @returns {boolean} 是否有 ID 被重新结算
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
      return record.registration.正文指纹 !== textPrint;
    }),
  );
  if (stale.size === 0) return false;
  settleFloor(messageId, 'fresh', stale);
  return true;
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
  if (state.generating) {
    state.touchedWhileGenerating.add(messageId);
    return;
  }
  if (ensureFloorConsistent(messageId)) warnIfLaterFloorsDepend(messageId);
}

function onGenerationFinished() {
  state.generating = false;
  const touched = [...state.touchedWhileGenerating];
  state.touchedWhileGenerating.clear();
  for (const messageId of touched) {
    recheckFloor(messageId);
    renderDisplay(messageId);
  }
}

/** 收到回复：属于本轮注入的目标楼层时按本轮方式结算，其余情况（如重新打开聊天时的开场白）只核对。 */
function onMessageReceived(messageId, type) {
  if (SKIPPED_GENERATION_TYPES.has(type)) return;
  const round = state.round;
  const matchesRound = round && round.chatId === currentChatId() && round.floor === messageId;
  if (matchesRound) {
    state.round = null;
    settleFloor(messageId, round.mode, round.decls);
  } else {
    ensureFloorConsistent(messageId);
  }
  renderDisplay(messageId);
}

/** 当前聊天中已登记的 ID，以及它是否仍由生效的世界书声明。 */
export async function listStoredIds() {
  await loadDeclarations();
  return [...countRegisteredIds(tavernContext().chat)].map(([id, floors]) => ({ id, floors, active: state.decls.has(id) }));
}

/**
 * 清除指定 ID 在全部楼层、全部 swipe 中的数据和登记（设计草稿第十一节）。
 * 只清除已不生效的 ID：仍生效时，核对楼层会按正文中的旧更新块把数据算回来。
 */
export async function clearStoredIds(ids, chatId) {
  await loadDeclarations();
  if (currentChatId() !== chatId) throw new Error('聊天已切换，请重新选择');
  if (state.generating) throw new Error('正在生成回复，请在生成结束后再清除');
  const active = ids.filter(id => state.decls.has(id));
  if (active.length > 0) throw new Error(`${active.join('、')} 仍由生效的世界书声明，请先解绑`);
  const context = tavernContext();
  const changed = clearRegisteredIds(context.chat, ids);
  await context.saveChat();
  return changed;
}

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

function guarded(name, handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      console.error(`[GVU] ${name} 处理失败`, error);
      notifier?.error(`${name} 处理失败：${error.message}`, 'GVU');
    }
  };
}

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded('生成前注入', onGenerationAfterCommands));
eventOn(tavern_events.GENERATION_STARTED, (_type, _option, dryRun) => {
  // 提示词预估（dryRun）也会发出开始事件，但不会有结束事件
  if (!dryRun) state.generating = true;
});
eventOn(tavern_events.GENERATION_ENDED, guarded('生成结束', onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded('生成停止', onGenerationFinished));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded('结算更新块', onMessageReceived));
for (const event of [tavern_events.MESSAGE_SWIPED, tavern_events.MESSAGE_UPDATED]) {
  eventOn(
    event,
    guarded('核对楼层', messageId => {
      recheckFloor(Number(messageId));
      renderDisplay(Number(messageId));
    }),
  );
}
eventOn(
  tavern_events.MESSAGE_SWIPE_DELETED,
  guarded('删除候选', ({ messageId }) => {
    recheckFloor(messageId);
    renderDisplay(messageId);
  }),
);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', messageId => renderDisplay(messageId)));
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
eventOn(
  tavern_events.CHAT_CHANGED,
  guarded('切换聊天', async () => {
    // 不清除 state.round：该事件不一定意味着换了聊天，本轮记录自带聊天 ID 校验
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
