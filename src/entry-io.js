// 结构与初始变量条目的写回：把面板中改好的条目内容写进世界书文件，写后读回核对，并刷新 SillyTavern 的缓存与编辑器。不涉及界面。
import { checkId, matchEntryComment, sameData, saveAsAction } from './core.js';
import { logWarn } from './debug-log.js';
import { entryUid } from './package.js';
import { PENDING_SAVE_WAIT_MS, flushWorldbook, hasUnsavedEdits, postJson, readBook, refreshWorldbookCache, serverWorldNames, sleep } from './package-io.js';

/** 带 stale 标记的错误：条目与打开时不同，界面据此重新读取。 */
const staleError = message => Object.assign(new Error(message), { stale: true });

// 结构页和世界书页都要读改整本书。队列跟着书走，切换或关闭面板后仍等上一次写入、读回和刷新缓存完成。
const pending = new Map();
export function queueBookOperation(name, run) {
  const result = (pending.get(name) ?? Promise.resolve()).then(run);
  const release = () => {
    if (pending.get(name) === tail) pending.delete(name);
  };
  // 单次失败由调用方处理，后面的操作仍可继续。
  const tail = result.then(release, release);
  pending.set(name, tail);
  return result;
}

/** 书在名单中才读取：读取不存在的书会得到空书，而不是报错。 */
async function readExisting(worldbook) {
  return (await serverWorldNames()).includes(worldbook) ? readBook(worldbook) : null;
}

async function existingBook(worldbook) {
  const book = await readExisting(worldbook);
  if (!book) throw staleError(`世界书“${worldbook}”已不存在，请重新读取`);
  return book;
}

function checkEntryUids(book) {
  const seen = new Set();
  for (const entry of Object.values(book.entries)) {
    const uid = entryUid(entry);
    if (uid === null || seen.has(uid)) throw staleError('条目 UID 缺失、无效或重复，请修正世界书后重新读取');
    seen.add(uid);
  }
}

/**
 * 编辑器的同书修改可能还在等延时保存。先等它落盘，再用最新内容核对目标和修改，避免用旧副本覆盖其他条目。
 * 等过仍不一致时多半是本页缓存旧了（如在别的设备上改过这本书），拒绝的话只有刷新页面才能写。照常按服务器内容写入，
 * unsettled 让调用方写后再等一轮读回核对，被编辑器的延时保存覆盖时能发现。
 * @returns {Promise<{book: object, unsettled: boolean, save?: (book: object) => Promise<void>}>}
 */
async function readSettledBook(worldbook, read = existingBook) {
  const save = await flushWorldbook(worldbook, { forEdit: true });
  let book = await read(worldbook);
  if (save) return { book, unsettled: false, save };
  if (!(await hasUnsavedEdits(worldbook, book))) return { book, unsettled: false };
  await sleep(PENDING_SAVE_WAIT_MS);
  book = await read(worldbook);
  return { book, unsettled: await hasUnsavedEdits(worldbook, book) };
}

export async function readForEdit(worldbook, read) {
  const settled = await readSettledBook(worldbook, read);
  checkEntryUids(settled.book);
  return settled;
}

/** 按条目的 uid 字段找条目：导入的原生书中 entries 的键可能与 uid 不同，酒馆助手报的是 uid。 */
const entryByUid = (book, uid) => Object.values(book?.entries ?? {}).find(entry => String(entry.uid) === String(uid));

/** 取出仍是该种类、该 ID 的条目，否则说明条目已被删除或改了标题。 */
function entryOf(book, uid, kind, id) {
  const entry = entryByUid(book, uid);
  const matched = entry && matchEntryComment(entry.comment);
  if (matched?.kind !== kind || matched.id !== id) throw staleError('条目已在别处删除或改了标题，请重新读取');
  return entry;
}

/** 按酒馆助手的条目顺序分组：displayIndex 升序，缺省的排最后，相同时保持 uid 顺序。 */
function declarationsOf(book) {
  const order = entry => entry.displayIndex ?? Infinity;
  const declarations = new Map();
  for (const entry of Object.values(book.entries ?? {}).sort((a, b) => order(a) - order(b) || 0)) {
    const tag = matchEntryComment(entry.comment);
    if (!tag) continue;
    if (!declarations.has(tag.id)) declarations.set(tag.id, { structure: [], init: [] });
    declarations.get(tag.id)[tag.kind].push(entry);
  }
  return declarations;
}

const declarationOf = (book, id) => declarationsOf(book).get(id) ?? { structure: [], init: [] };

/** 从服务器读取所选世界书，保留只有初始变量或结构冲突的 ID，供读入弹窗提示。 */
export async function readSchemaBook(worldbook) {
  const book = await queueBookOperation(worldbook, async () => {
    await flushWorldbook(worldbook);
    return existingBook(worldbook);
  });
  return Array.from(declarationsOf(book), ([id, { structure, init }]) => ({
    id,
    structureText: structure[0]?.content ?? '',
    initTexts: init.map(entry => entry.content ?? ''),
    error: structure.length === 0 ? `ID ${id} 缺少结构条目` : structure.length > 1 ? `ID ${id} 有多条结构条目` : null,
  }));
}

/**
 * 写入整本书并读回核对。原版等待可能覆盖本次写入的延时保存，TauriTavern 的同书保存队列完成后即可读回。
 * @param {{book: object, save?: (book: object) => Promise<void>}} prepared 读到的书及宿主专用保存函数
 * @param {(saved: object) => boolean} isSaved 读回的内容是否就是刚写入的修改
 * @param {object} [options]
 * @param {(worldbook: string) => Promise<object | null>} [options.readBack] 读回整本书；默认先核对世界书名单，再读文件
 * @param {boolean} [options.waitPendingSave] 读回前是否等待延时保存；调用方已确认页面没有未落盘的修改时可传 false
 * @returns {Promise<{notice: string | null}>} 页面缓存未能刷新时带提示
 */
export async function writeAndConfirm(worldbook, { book, save }, isSaved, { readBack = readExisting, waitPendingSave = true } = {}) {
  let postError = null;
  if (save) {
    await save(book);
  } else {
    try {
      await postJson('/api/worldinfo/edit', { name: worldbook, data: book });
    } catch (error) {
      // 回执丢失时服务器可能已经写入，交给下面的读回判断
      logWarn('写入世界书的请求失败', error);
      postError = error;
    }
    if (waitPendingSave) await sleep(PENDING_SAVE_WAIT_MS);
  }
  let saved;
  try {
    saved = await readBack(worldbook);
    if (!saved) throw new Error('世界书未出现在世界书列表中');
    checkEntryUids(saved);
  } catch (error) {
    await refreshWorldbookCache(worldbook, null).catch(refreshError => logWarn('清除世界书缓存失败', refreshError));
    throw new Error(`读回失败：${error.message}`);
  }
  let notice = null;
  try {
    notice = (await refreshWorldbookCache(worldbook, saved)) ?? null;
  } catch (error) {
    notice = `世界书“${worldbook}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`;
  }
  if (isSaved(saved)) return { notice };
  if (postError) throw new Error(`写入失败：${postError.message}`);
  throw new Error('未能确认写入：可能被世界书编辑器中尚未保存的修改覆盖，请重新读取后再试');
}

/** 复制结构条目的原生字段，新条目关闭并排在最后。目标世界书可能是空书。 */
function appendEntries(book, template, comment, texts, previous) {
  let nextUid = 0;
  let nextIndex = 0;
  for (const [key, entry] of Object.entries(book.entries)) {
    const uid = Math.max(Number(key) || 0, Number(entry.uid) || 0);
    nextUid = Math.max(nextUid, uid + 1);
    nextIndex = Math.max(nextIndex, Number(entry.displayIndex ?? uid) + 1);
  }
  return texts.map((content, index) => {
    const entry = { ...structuredClone(template), uid: nextUid + index, displayIndex: nextIndex + index, comment, content, disable: true };
    // 没有 displayIndex 的初始变量排在所有数字之后，续写时以新增 uid 保持先后。
    if (previous && previous.displayIndex == null) delete entry.displayIndex;
    book.entries[entry.uid] = entry;
    return entry;
  });
}

/** 按原条目顺序换正文；多余的旧条目清空正文，保留作者的标题、位置与其他设置。 */
function setInitTexts(book, id, structure, inits, texts) {
  inits.forEach((entry, index) => { entry.content = texts[index] ?? ''; });
  if (inits.length >= texts.length) return inits;
  return inits.concat(appendEntries(book, structure, `[GInitVar_${id}] 初始变量`, texts.slice(inits.length), inits.at(-1)));
}

function checkEntries(check, structure, inits) {
  const result = check(structure.content, inits.map(entry => entry.content));
  if (!result.ok) throw new Error(result.error);
}

function sameEntryTexts(entries, baseline) {
  return entries.length === baseline.length && entries.every((entry, i) => String(entry.uid) === String(baseline[i].uid) && entry.content === baseline[i].content);
}

/**
 * 保存改好的条目。条目与打开时不同（被删除、改了标题或内容）时抛出带 stale 的错误，不写入；
 * 改后的结构与初始变量交给 check 复核，不合格时抛出普通错误，也不写入。
 * @param {{worldbook: string, id: string, structureUid: number | string}} target
 * @param {{uid: number | string, kind: 'structure' | 'init', baseline: string, content: string}[]} edits baseline 是打开时的内容
 * @param {(structureText: string, initTexts: string[]) => {ok: boolean, error?: string}} check
 * @param {{baselineStructure: string, baselineInits: object[], initTexts: string[]}} [imported] 完整读入的草稿须核对打开时的结构和全部初始条目。
 */
export function saveEntries(target, edits, check, imported) {
  return queueBookOperation(target.worldbook, () => writeEntries(target, edits, check, imported));
}

async function writeEntries({ worldbook, id, structureUid }, edits, check, imported) {
  const prepared = await readForEdit(worldbook);
  const { book } = prepared;
  const structure = entryOf(book, structureUid, 'structure', id);
  let { init } = declarationOf(book, id);
  if (imported && structure.content !== imported.baselineStructure) throw staleError('结构条目已在别处修改，请重新读取');
  if (imported && !sameEntryTexts(init, imported.baselineInits)) throw staleError('初始变量条目已在别处修改，请重新读取');
  const changed = imported ? edits.filter(edit => edit.kind === 'structure') : edits;
  for (const edit of changed) {
    const entry = entryOf(book, edit.uid, edit.kind, id);
    if (entry.content !== edit.baseline) throw staleError('条目已在别处修改，请重新读取');
    entry.content = edit.content;
  }
  if (imported) init = setInitTexts(book, id, structure, init, imported.initTexts);
  checkEntries(check, structure, init);
  return writeAndConfirm(worldbook, prepared, saved => {
    if (!imported) return changed.every(edit => entryByUid(saved, edit.uid)?.content === edit.content);
    const declaration = declarationOf(saved, id);
    const written = entryByUid(saved, structureUid);
    return declaration.structure.includes(written) && String(written.uid) === String(structureUid) &&
      written.content === structure.content && sameEntryTexts(declaration.init, init);
  });
}

/** 为该 ID 新建一条初始变量条目：复制结构条目的字段（免用酒馆的条目模板），关闭，排在最后。 */
export function createInitEntry(target, content) {
  return queueBookOperation(target.worldbook, () => writeInitEntry(target, content));
}

async function writeInitEntry({ worldbook, id, structureUid, baselineStructure }, content) {
  const prepared = await readForEdit(worldbook);
  const { book } = prepared;
  const structure = entryOf(book, structureUid, 'structure', id);
  if (structure.content !== baselineStructure) throw staleError('结构条目已在别处修改，请重新读取');
  if (declarationOf(book, id).init.length > 0) throw staleError('已有初始变量条目，请重新读取');
  const [entry] = setInitTexts(book, id, structure, [], [content]);
  return writeAndConfirm(worldbook, prepared, saved => {
    const found = entryByUid(saved, entry.uid);
    return entryByUid(saved, structureUid)?.content === baselineStructure && found?.comment === entry.comment && found?.content === content;
  });
}

/** 另存编辑器里的完整草稿。确认覆盖期间重新读取目标书，只改相应 ID 的声明。 */
export async function saveEntriesAs(current, target, draft, check, confirmOverwrite) {
  const { worldbook, id } = target;
  const idError = checkId(id);
  if (idError) throw new Error(idError);
  if (saveAsAction(current, target, false) === 'save') {
    const { edits, imported } = draft;
    return edits.length || imported ? saveEntries(current, edits, check, imported) : { notice: null };
  }
  return queueBookOperation(worldbook, () => writeEntriesAs(current, target, draft, check, confirmOverwrite));
}

async function writeEntriesAs(current, target, { structureText, initTexts }, check, confirmOverwrite) {
  const { worldbook, id } = target;
  // 另存按 ID 定位目标，有重复 UID 的旧条目可能正是确认后要移除的重复结构，移除后再核对 UID。
  let prepared = await readSettledBook(worldbook);
  let declaration = declarationOf(prepared.book, id);
  const action = saveAsAction(current, target, declaration.structure.length + declaration.init.length > 0);
  if (action === 'overwrite' && !(await confirmOverwrite({ duplicateStructures: Math.max(0, declaration.structure.length - 1) }))) return null;

  let sourceStructure;
  if (!declaration.structure.length && current.worldbook !== worldbook) {
    sourceStructure = entryOf((await readForEdit(current.worldbook)).book, current.structureUid, 'structure', current.id);
  }
  if (action === 'overwrite' || sourceStructure) {
    // 确认弹窗或读取源书期间，别处可能改了目标。无关条目和书的顶层字段取最新值。
    prepared = await readSettledBook(worldbook);
    const latest = declarationOf(prepared.book, id);
    if (!sameData(latest, declaration)) throw new Error('另存目标的条目已在别处修改，请重新确认');
    declaration = latest;
  }

  const { book } = prepared;
  const [existing, ...duplicates] = declaration.structure;
  if (duplicates.length) {
    // 导入的原生书中键与 uid 可能不同；只移除确认时找到的目标条目。
    const removed = new Set(duplicates);
    book.entries = Object.fromEntries(Object.entries(book.entries).filter(([, entry]) => !removed.has(entry)));
  }
  checkEntryUids(book);
  let structure = existing;
  if (structure) {
    structure.content = structureText;
  } else {
    const template = sourceStructure ?? entryOf(book, current.structureUid, 'structure', current.id);
    [structure] = appendEntries(book, template, `[GSchema_${id}] 结构`, [structureText]);
  }
  const inits = setInitTexts(book, id, structure, declaration.init, initTexts.length ? initTexts : ['']);
  checkEntries(check, structure, inits);
  return writeAndConfirm(worldbook, prepared, saved => sameData(declarationOf(saved, id), { structure: [structure], init: inits }));
}
