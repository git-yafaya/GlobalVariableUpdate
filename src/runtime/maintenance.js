// 维护操作：重演楼层、清除指定 ID（设计草稿第十一节）、清除旧楼层变量、重新读取初始变量，以及清除后的保存核对。
import { clearRegisteredIds, countRegisteredIds, matchEntryComment, REGISTRY_KEY } from '../core.js';
import { logWarn } from '../debug-log.js';
import { hostWindow, tavern as tavernContext, usesManagedChat, worldbookRevision } from '../host.js';
import { assertIdle, currentChatKey, isGenerating, lastMessageId, state } from './state.js';
import { activeWorldbookNames, rescanIdle, sameList, scanWorldbooks } from './declarations.js';
import { initializeMissing, isAssistantFloor, readFloorVariables, refreshCopies, settleFloor, withFloorCache } from './floors.js';
import { renderAllDisplays, renderDisplay } from './display.js';
import { refreshChat } from './recheck.js';

const CLEAR_SAVE_ATTEMPTS = 3;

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
export function chatLocator() {
  const context = tavernContext();
  const chatId = context.getCurrentChatId();
  if (context.groupId) return ['/api/chats/group/get', { id: chatId }];
  const character = context.characters?.[context.characterId];
  return ['/api/chats/get', { ch_name: character?.name, file_name: chatId, avatar_url: character?.avatar }];
}

/** 读回操作开始时的聊天。单聊和群聊的首行都是聊天头，第 0 楼从第二行开始。 */
export async function readSavedChat([url, body]) {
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
