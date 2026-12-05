// 结构与初始变量条目的写回：把面板中改好的条目内容写进世界书文件，写后读回核对，并刷新 SillyTavern 的缓存与编辑器。不涉及界面。
import { matchEntryComment } from './core.js';
import { logWarn } from './debug-log.js';
import { PENDING_SAVE_WAIT_MS, postJson, readBook, refreshWorldbookCache, serverWorldNames, sleep } from './package-io.js';

/** 带 stale 标记的错误：条目与打开时不同，界面据此重新读取。 */
const staleError = message => Object.assign(new Error(message), { stale: true });

/** 书在名单中才读取：读取不存在的书会得到空书，而不是报错。 */
async function readExisting(worldbook) {
  return (await serverWorldNames()).includes(worldbook) ? readBook(worldbook) : null;
}

async function readForEdit(worldbook) {
  const book = await readExisting(worldbook);
  if (!book) throw staleError(`世界书“${worldbook}”已不存在，请重新读取`);
  return book;
}

/** 取出仍是该种类、该 ID 的条目，否则说明条目已被删除或改了标题。 */
function entryOf(book, uid, kind, id) {
  const entry = book.entries?.[uid];
  const matched = entry && matchEntryComment(entry.comment);
  if (matched?.kind !== kind || matched.id !== id) throw staleError('条目已在别处删除或改了标题，请重新读取');
  return entry;
}

/** 该 ID 的全部初始变量条目，按酒馆助手读取条目的顺序：displayIndex 升序，缺省的排最后，相同时保持 uid 的顺序。 */
function initEntriesOf(book, id) {
  const order = entry => entry.displayIndex ?? Infinity;
  return Object.values(book.entries ?? {})
    .filter(entry => {
      const matched = matchEntryComment(entry.comment);
      return matched?.kind === 'init' && matched.id === id;
    })
    .sort((a, b) => order(a) - order(b) || 0);
}

/**
 * 写入整本书并读回核对。不用 SillyTavern 的 saveWorldInfo，原因见 package-io.js 的 writeBook；
 * 编辑器中尚未落盘的同书修改会在延时后保存并覆盖刚写入的内容，所以先等它过去再读回。
 * @param {(saved: object) => boolean} isSaved 读回的内容是否就是刚写入的修改
 * @returns {Promise<{notice: string | null}>} 页面缓存未能刷新时带提示
 */
async function writeAndConfirm(worldbook, book, isSaved) {
  let postError = null;
  try {
    await postJson('/api/worldinfo/edit', { name: worldbook, data: book });
  } catch (error) {
    // 回执丢失时服务器可能已经写入，交给下面的读回判断
    logWarn('写入世界书的请求失败', error);
    postError = error;
  }
  await sleep(PENDING_SAVE_WAIT_MS);
  let saved;
  try {
    saved = await readExisting(worldbook);
    if (!saved) throw new Error('世界书未出现在世界书列表中');
  } catch (error) {
    await refreshWorldbookCache(worldbook, null).catch(refreshError => logWarn('清除世界书缓存失败', refreshError));
    throw new Error(`读回失败：${error.message}`);
  }
  let notice = null;
  try {
    await refreshWorldbookCache(worldbook, saved);
  } catch (error) {
    notice = `世界书“${worldbook}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`;
  }
  if (isSaved(saved)) return { notice };
  if (postError) throw new Error(`写入失败：${postError.message}`);
  throw new Error('未能确认写入：可能被世界书编辑器中尚未保存的修改覆盖，请重新读取后再试');
}

/**
 * 保存改好的条目。条目与打开时不同（被删除、改了标题或内容）时抛出带 stale 的错误，不写入；
 * 改后的结构与初始变量交给 check 复核，不合格时抛出普通错误，也不写入。
 * @param {{worldbook: string, id: string, structureUid: number | string}} target
 * @param {{uid: number | string, kind: 'structure' | 'init', baseline: string, content: string}[]} edits baseline 是打开时的内容
 * @param {(structureText: string, initTexts: string[]) => {ok: boolean, error?: string}} check
 */
export async function saveEntries({ worldbook, id, structureUid }, edits, check) {
  const book = await readForEdit(worldbook);
  const structure = entryOf(book, structureUid, 'structure', id);
  for (const edit of edits) {
    const entry = entryOf(book, edit.uid, edit.kind, id);
    if (entry.content !== edit.baseline) throw staleError('条目已在别处修改，请重新读取');
    entry.content = edit.content;
  }
  const result = check(structure.content, initEntriesOf(book, id).map(entry => entry.content));
  if (!result.ok) throw new Error(result.error);
  return writeAndConfirm(worldbook, book, saved => edits.every(edit => saved.entries?.[edit.uid]?.content === edit.content));
}

/** 为该 ID 新建一条初始变量条目：复制结构条目的字段（免用酒馆的条目模板），关闭，排在最后。 */
export async function createInitEntry({ worldbook, id, structureUid }, content) {
  const book = await readForEdit(worldbook);
  const structure = entryOf(book, structureUid, 'structure', id);
  if (initEntriesOf(book, id).length > 0) throw staleError('已有初始变量条目，请重新读取');
  const entries = Object.values(book.entries);
  const entry = {
    ...structuredClone(structure),
    uid: Math.max(...entries.map(item => item.uid)) + 1,
    displayIndex: Math.max(...entries.map(item => item.displayIndex ?? item.uid)) + 1,
    comment: `[GInitVar_${id}] 初始变量`,
    content,
    disable: true,
  };
  book.entries[entry.uid] = entry;
  return writeAndConfirm(worldbook, book, saved => {
    const found = saved.entries?.[entry.uid];
    return found?.comment === entry.comment && found?.content === content;
  });
}
