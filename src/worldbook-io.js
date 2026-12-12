// 世界书页的读写：读取一本世界书，批量开关条目，保存 [GVU分类] 条目。写后读回核对并刷新酒馆缓存，写法同结构页（entry-io.js）。不涉及界面。
// 只读写单本书的文件，不下载整份酒馆设置：页面列出的书来自本页已挂载的名单，开关时每次都要快。
import { CATEGORY_COMMENT, readCategories } from './categories.js';
import { writeAndConfirm } from './entry-io.js';
import { hasUnsavedEdits, readBook } from './package-io.js';

const staleError = message => Object.assign(new Error(message), { stale: true });

const sameUid = (a, b) => String(a) === String(b);
const entryByUid = (book, uid) => Object.values(book?.entries ?? {}).find(entry => sameUid(entry.uid, uid)) ?? null;

/**
 * 写入并读回核对，返回读回的整本书。
 * @param {boolean} unsaved 写入前页面中有这本书尚未落盘的修改：只有这时才要等延时保存过去再读回，否则开关每次都要多等 1.5 秒
 */
async function write(name, book, isSaved, unsaved) {
  let saved = null;
  const readBack = async worldbook => (saved = await readWorldbook(worldbook));
  const { notice } = await writeAndConfirm(name, book, isSaved, { readBack, waitPendingSave: unsaved });
  return { book: saved, notice };
}

/** 读取整本书。SillyTavern 读取不存在的书时返回空书，交给后面的核对发现。 */
export async function readWorldbook(name) {
  const book = await readBook(name);
  if (!book || typeof book.entries !== 'object' || book.entries === null) throw new Error(`读取世界书“${name}”失败`);
  return book;
}

/**
 * 开启或关闭若干条目（改各条目自身的 disable 字段）。条目已被删除或改了标题时抛出带 stale 的错误，不写入。
 * @param {string} name 世界书
 * @param {{uid: number | string, comment: string}[]} targets 打开页面时读到的条目
 * @returns {Promise<{book: object, notice: string | null}>} book 为写入后读回的整本书；全部已是目标状态时不写入
 */
export async function setEntriesEnabled(name, targets, enabled) {
  const book = await readWorldbook(name);
  const entries = targets.map(target => {
    const entry = entryByUid(book, target.uid);
    if (!entry || (entry.comment ?? '') !== (target.comment ?? '')) throw staleError('条目已在别处删除或改了标题，请重新读取');
    return entry;
  });
  const changing = entries.filter(entry => Boolean(entry.disable) === enabled);
  if (changing.length === 0) return { book, notice: null };
  const unsaved = await hasUnsavedEdits(name, book);
  for (const entry of changing) entry.disable = !enabled;
  const uids = changing.map(entry => entry.uid);
  return write(name, book, saved => uids.every(uid => Boolean(entryByUid(saved, uid)?.disable) === !enabled), unsaved);
}

/** 新的分类条目：复制书中一个条目的原生字段，免用酒馆的条目模板；始终停用，排在最后。 */
function appendCategoryEntry(book, template, content) {
  let nextUid = 0;
  let nextIndex = 0;
  for (const [key, entry] of Object.entries(book.entries)) {
    const uid = Math.max(Number(key) || 0, Number(entry.uid) || 0);
    nextUid = Math.max(nextUid, uid + 1);
    nextIndex = Math.max(nextIndex, Number(entry.displayIndex ?? uid) + 1);
  }
  const entry = {
    ...structuredClone(template),
    uid: nextUid,
    displayIndex: nextIndex,
    comment: CATEGORY_COMMENT,
    content,
    disable: true,
    constant: false,
    key: [],
    keysecondary: [],
  };
  book.entries[entry.uid] = entry;
  return entry;
}

/**
 * 保存分类。分类条目与打开页面时不同（新出现、被删除或内容变了）时抛出带 stale 的错误，不写入。
 * 书中没有分类条目时新建一条；已有时只换正文，并保持停用。
 * @param {string} name 世界书
 * @param {{uid: number | string, content: string} | null} baseline 打开页面时的分类条目，没有时为 null
 * @param {string} text 新的正文
 * @returns {Promise<{book: object, notice: string | null}>}
 */
export async function saveCategoryEntry(name, baseline, text) {
  const book = await readWorldbook(name);
  const unsaved = await hasUnsavedEdits(name, book);
  const { entry: current } = readCategories(book);
  let target = current;
  if (!baseline) {
    if (current) throw staleError('分类已在别处新建，请重新读取');
    const template = Object.values(book.entries)[0];
    if (!template) throw staleError(`世界书“${name}”中已没有条目，请重新读取`);
    target = appendCategoryEntry(book, template, text);
  } else {
    if (!current || !sameUid(current.uid, baseline.uid) || (current.content ?? '') !== baseline.content) throw staleError('分类已在别处修改，请重新读取');
    current.content = text;
    current.disable = true;
  }
  const uid = target.uid;
  return write(name, book, saved => {
    const written = readCategories(saved).entry;
    return Boolean(written) && sameUid(written.uid, uid) && written.content === text;
  }, unsaved);
}
