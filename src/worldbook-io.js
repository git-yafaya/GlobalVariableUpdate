// 世界书页的读写：读取一本世界书，批量开关条目，保存 [GVU分类] 条目。写后读回核对并刷新酒馆缓存，写法同结构页（entry-io.js）。不涉及界面。
// 只读写单本书的文件，不下载整份酒馆设置：页面列出的书来自本页已挂载的名单，开关时每次都要快。
import { CATEGORY_COMMENT, readCategories } from './categories.js';
import { queueBookOperation, readForEdit, writeAndConfirm } from './entry-io.js';
import { flushWorldbook, readBook } from './package-io.js';

const staleError = message => Object.assign(new Error(message), { stale: true });

const sameUid = (a, b) => String(a) === String(b);
const entriesByUid = book => new Map(Object.values(book.entries).map(entry => [String(entry.uid), entry]));

/** 写入前已等过同书的延时保存，一般写完即可读回；等过仍不一致（unsettled）时写后再等一轮。 */
async function write(name, prepared, isSaved) {
  let saved = null;
  const readBack = async worldbook => (saved = await fetchBook(worldbook));
  const { notice } = await writeAndConfirm(name, prepared, isSaved, { readBack, waitPendingSave: prepared.unsettled });
  return { book: saved, notice };
}

/** 读取整本书。SillyTavern 读取不存在的书时返回空书，交给后面的核对发现。 */
export function readWorldbook(name) {
  return queueBookOperation(name, async () => {
    await flushWorldbook(name);
    return fetchBook(name);
  });
}

async function fetchBook(name) {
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
export function setEntriesEnabled(name, targets, enabled) {
  return queueBookOperation(name, async () => {
    const prepared = await readForEdit(name, fetchBook);
    const { book } = prepared;
    const entries = entriesByUid(book);
    const matches = (entry, target) => entry && (entry.comment ?? '') === (target.comment ?? '');
    let changed = false;
    for (const target of targets) {
      const entry = entries.get(String(target.uid));
      if (!matches(entry, target)) throw staleError('条目已在别处删除或改了标题，请重新读取');
      if (Boolean(entry.disable) === enabled) {
        entry.disable = !enabled;
        changed = true;
      }
    }
    if (!changed) return { book, notice: null };
    return write(name, prepared, saved => {
      const written = entriesByUid(saved);
      return targets.every(target => {
        const entry = written.get(String(target.uid));
        return matches(entry, target) && Boolean(entry.disable) === !enabled;
      });
    });
  });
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
export function saveCategoryEntry(name, baseline, text) {
  return queueBookOperation(name, () => writeCategoryEntry(name, baseline, text));
}

async function writeCategoryEntry(name, baseline, text) {
  const prepared = await readForEdit(name, fetchBook);
  const { book } = prepared;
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
  return write(name, prepared, saved => {
    const written = readCategories(saved).entry;
    return Boolean(written) && sameUid(written.uid, uid) && written.content === text && written.disable === true;
  });
}
