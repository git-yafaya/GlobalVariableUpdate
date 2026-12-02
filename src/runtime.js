// GVU 运行时：在酒馆助手脚本中扫描世界书、注入提示词、结算更新块并显示数据。
import {
  PROTOCOL_VERSION,
  REGISTRY_KEY,
  conformData,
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

const state = {
  /** @type {Map<string, object>} 当前生效的声明，键为 ID */
  decls: new Map(),
  /** 已提示过的问题，避免每轮重复弹出 */
  reported: new Set(),
  generating: false,
};

const notifier = globalThis.toastr ?? window.parent.toastr;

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
  report(problems);
  state.decls = decls;
  return decls;
}

function lastMessageId() {
  return getLastMessageId();
}

function readFloorVariables(messageId) {
  return getVariables({ type: 'message', message_id: messageId }) ?? {};
}

/** 该楼层当前 swipe 中属于 GVU 的数据；没有登记时返回 null。 */
function ownRecord(variables, id) {
  const registration = variables[REGISTRY_KEY]?.[id];
  if (!registration || variables[id] === undefined) return null;
  return { data: variables[id], registration };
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
  return variables[id] !== undefined && !variables[REGISTRY_KEY]?.[id];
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
        data: conformData(decl.schema, own.data),
        prints: own.registration.已结算 ?? [],
        pending: Boolean(own.registration.待补全),
      };
    }
  }
  const parent = findParentRecord(decl.id, floor);
  if (parent) {
    return { data: conformData(decl.schema, parent.data), prints: [], pending: Boolean(parent.registration.待补全) };
  }
  return { data: structuredClone(decl.defaultData), prints: [], pending: Boolean(decl.completion) };
}

function isAssistantFloor(messageId) {
  // 负数在 getChatMessages 中表示倒数楼层，这里只接受实际楼层号
  if (!Number.isInteger(messageId) || messageId < 0) return null;
  const [message] = getChatMessages(messageId);
  return message?.role === 'assistant' ? message : null;
}

/** 生成前：确定目标楼层，注入协议说明、结构与当前数据。 */
async function onGenerationAfterCommands(type, _option, dryRun) {
  uninjectPrompts([INJECTION_ID]);
  if (dryRun || SKIPPED_GENERATION_TYPES.has(type)) return;
  const decls = await loadDeclarations();
  if (decls.size === 0) return;

  const last = lastMessageId();
  const replacesLast = ['regenerate', 'swipe', 'continue'].includes(type) && isAssistantFloor(last);
  const targetFloor = replacesLast ? last : last + 1;
  const mode = type === 'continue' ? 'continue' : 'fresh';
  const latestVariables = last >= 0 ? readFloorVariables(last) : {};

  const items = [];
  for (const decl of decls.values()) {
    if (isForeignKey(latestVariables, decl.id)) {
      report([`ID ${decl.id} 与其他扩展使用的变量同名，世界书「${decl.worldbook}」未加载`]);
      continue;
    }
    const base = baseFor(decl, targetFloor, mode);
    items.push({ decl, data: base.data, completion: base.pending ? decl.completion : null });
  }
  if (items.length === 0) return;
  injectPrompts([{ id: INJECTION_ID, position: 'in_chat', depth: 0, role: 'system', content: renderPrompt(items), should_scan: false }], {
    once: true,
  });
}

/** 结算某个 AI 楼层当前 swipe 的更新块，并写入该楼层的变量。 */
function settleFloor(messageId, mode) {
  const message = isAssistantFloor(messageId);
  if (!message || state.decls.size === 0) return;
  const blocks = extractBlocks(message.message);
  const textPrint = fingerprint(message.message);
  const variables = readFloorVariables(messageId);
  const updates = [];
  for (const decl of state.decls.values()) {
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

/** 当前 swipe 的登记与正文不符（继承自父层或候选错位）时，从父层按正文重新结算。 */
function ensureFloorConsistent(messageId) {
  const message = isAssistantFloor(messageId);
  if (!message || message.message === '' || state.decls.size === 0) return;
  const variables = readFloorVariables(messageId);
  const textPrint = fingerprint(message.message);
  const stale = [...state.decls.keys()].some(id => {
    if (isForeignKey(variables, id)) return false;
    return ownRecord(variables, id)?.registration.正文指纹 !== textPrint;
  });
  if (stale) settleFloor(messageId, 'fresh');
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
eventOn(tavern_events.GENERATION_STARTED, () => {
  state.generating = true;
});
eventOn(tavern_events.GENERATION_ENDED, () => {
  state.generating = false;
});
eventOn(tavern_events.GENERATION_STOPPED, () => {
  state.generating = false;
});
eventOn(
  tavern_events.MESSAGE_RECEIVED,
  guarded('结算更新块', (messageId, type) => {
    if (SKIPPED_GENERATION_TYPES.has(type)) return;
    settleFloor(messageId, type === 'continue' ? 'continue' : 'fresh');
    renderDisplay(messageId);
  }),
);
eventOn(
  tavern_events.MESSAGE_SWIPED,
  guarded('切换回复', messageId => {
    if (!state.generating) ensureFloorConsistent(messageId);
    renderDisplay(messageId);
  }),
);
eventOn(
  tavern_events.MESSAGE_UPDATED,
  guarded('更新楼层', messageId => {
    if (!state.generating) ensureFloorConsistent(messageId);
    renderDisplay(messageId);
  }),
);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', messageId => renderDisplay(messageId)));
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
eventOn(
  tavern_events.CHAT_CHANGED,
  guarded('切换聊天', async () => {
    await loadDeclarations();
    renderAllDisplays();
  }),
);

guarded('初始化', async () => {
  await loadDeclarations();
  renderAllDisplays();
})();
