// 变量页和调试页的数据：读取各 ID 的数据，把面板中的修改写进最新一楼，列出最新一楼的结算情况。
import {
  applyPatch,
  conformData,
  editPatch,
  registeredIdsOf,
  sameData,
  settleBlocks,
  stripStatusPlaceholders,
  withEditedPatch,
  withStatusPlaceholders,
} from '../core.js';
import { tavern as tavernContext } from '../host.js';
import { assertIdle, currentChatKey, lastMessageId, state } from './state.js';
import { refreshDataDeclarations } from './declarations.js';
import {
  blocksIn,
  findParentRecord,
  isAssistantFloor,
  isEditingFloor,
  isForeignAt,
  latestAssistantFloor,
  ownRecord,
  parentBase,
  readFloorVariables,
  readJsonOrYaml,
  refreshCopies,
  settleFloor,
  withFloorCache,
} from './floors.js';
import { renderDisplay } from './display.js';
import { chatLocator, listStoredIds, readSavedChat } from './maintenance.js';

const STALE_MESSAGE = '回复已变化，请重新修改';
const FOREIGN_MESSAGE = '与其他扩展的变量同名，不能修改';

const staleError = () => Object.assign(new Error(STALE_MESSAGE), { stale: true });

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
