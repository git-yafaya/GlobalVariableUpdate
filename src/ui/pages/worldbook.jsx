// 世界书页：列出当前生效的世界书，把条目归入分类，按分类一键开关或单独开关条目。
// 开关立即写入世界书（改条目自身的 disable）；分类的增删改与移动先成草稿，保存时写进 [GVU分类] 条目。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  addCategory,
  categoryText,
  checkCategoryName,
  contentEntries,
  groupState,
  moveEntry,
  readCategories,
  removeCategory,
  removeRef,
  renameCategory,
  resolveCategories,
  sameCategories,
} from '../../categories.js';
import { logWarn } from '../../debug-log.js';
import { notifier } from '../../toast.js';
import { mountedWorldbooks } from '../../runtime.js';
import { readWorldbook, saveCategoryEntry, setEntriesEnabled } from '../../worldbook-io.js';
import { usePanel } from '../context.js';
import { Icon } from '../icons.jsx';
import { Badge, Banner, Button, Dropdown, Empty, IconButton, Menu, Skeleton, Spinner, Switch, cx, useDelayed } from '../kit.jsx';
import { Page } from '../panel.jsx';

const UNCATEGORIZED = '未分类';
const NOTE = '开关直接改动世界书本身，使用这本书的所有聊天都会生效。';

const titleOf = entry => (entry.comment?.trim() ? entry.comment : `未命名条目 #${entry.uid}`);
const keysOf = entry => (Array.isArray(entry.key) ? entry.key.filter(Boolean).join('、') : '');
const target = entry => ({ uid: entry.uid, comment: entry.comment ?? '' });

/** 按 uid 改页面上各条目的 disable：开关先行翻转和写入失败时翻回都用它。 */
const withDisable = (book, disableByUid) => ({
  ...book,
  entries: Object.fromEntries(
    Object.entries(book.entries).map(([key, entry]) => {
      const uid = String(entry.uid);
      return [key, disableByUid.has(uid) ? { ...entry, disable: disableByUid.get(uid) } : entry];
    }),
  ),
});

/** 当前生效的世界书；读取失败时列表为空并带原因。 */
function listBooks() {
  try {
    return { list: mountedWorldbooks(), error: null };
  } catch (error) {
    logWarn('读取生效的世界书失败', error);
    return { list: [], error: error.message };
  }
}

/** 打开时的分类条目：保存时据此发现别处的改动，开关条目不影响它。 */
function baseOf(book) {
  const read = readCategories(book);
  return { ...read, entry: read.entry && { uid: read.entry.uid, content: read.entry.content ?? '' } };
}

export function WorldbookPage() {
  const { layout, confirm, ask, setLeaveGuard } = usePanel();
  const [books, setBooks] = useState(listBooks);
  const [selected, setSelected] = useState(books.list[0]?.name ?? null);
  const [load, setLoad] = useState({ status: 'loading' });
  const [base, setBase] = useState(null);
  const [draft, setDraft] = useState(null);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  // 开关排队写入：每次都读最新的书再写，前一次写完才写下一次，不会互相覆盖；读取和保存分类也等队列写完
  const writes = useRef(Promise.resolve());
  const pendingWrites = useRef(0);
  const [stale, setStale] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // 换书或重新读取时先留着上一份内容（不可操作），新内容到了再换，列表不会一闪；读得慢才变暗
  const book = load.book ?? null;
  const loading = load.status === 'loading';
  const slow = useDelayed(loading);
  const entries = useMemo(() => (book ? contentEntries(book) : []), [book]);
  const categories = draft ?? base?.categories ?? [];
  const { groups, uncategorized } = useMemo(() => resolveCategories(entries, categories), [entries, categories]);
  const dirty = Boolean(draft && base && !sameCategories(draft, base.categories));
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // 快速换书时先发出的读取可能后到：只采用最后一次读取的结果
  const readSeq = useRef(0);
  const read = async name => {
    if (!name) return;
    const seq = ++readSeq.current;
    setLoad(current => ({ status: 'loading', book: current.book }));
    try {
      await writes.current;
      const loaded = await readWorldbook(name);
      if (seq !== readSeq.current) return;
      setLoad({ status: 'ready', book: loaded });
      setBase(baseOf(loaded));
      setDraft(null);
      setStale(null);
      setSaveError(null);
    } catch (error) {
      if (seq !== readSeq.current) return;
      logWarn('读取世界书失败', error);
      setLoad({ status: 'error', message: error.message });
    }
  };
  useEffect(() => {
    read(selected);
  }, [selected]);

  const askDiscard = () => confirm({ title: '放弃未保存的分类修改？', confirmLabel: '放弃', cancelLabel: '继续编辑', danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  useEffect(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);

  const select = async name => {
    if (name === selected || !(await mayDiscard())) return;
    setDraft(null);
    setSelected(name);
  };
  /** 重新列出生效的世界书并读取当前这本；当前这本已不再生效时换到第一本。 */
  const refresh = async () => {
    if (!(await mayDiscard())) return;
    const next = listBooks();
    setBooks(next);
    const keep = next.list.some(item => item.name === selected) ? selected : next.list[0]?.name ?? null;
    setDraft(null);
    if (keep === selected) await read(selected);
    else setSelected(keep);
  };

  /** 条目或分类已在别处改动时提示，留着草稿由用户决定是否重新读取；其他错误直接提示。 */
  const fail = (error, label, record) => {
    if (error.stale) {
      notifier?.warning(error.message, 'GVU');
      setStale(error.message);
      return;
    }
    logWarn(label, error);
    record?.(error.message);
    notifier?.error(error.message, 'GVU');
  };

  const showDisable = disableByUid => setLoad(current => (current.status === 'ready' ? { ...current, book: withDisable(current.book, disableByUid) } : current));

  /** 开关先在页面上翻转，再排队写入；写入失败时翻回去。 */
  const toggle = (list, enabled) => {
    if (busy || list.length === 0) return;
    const name = selected;
    const seq = readSeq.current;
    const targets = list.map(target);
    const before = new Map(list.map(entry => [String(entry.uid), Boolean(entry.disable)]));
    showDisable(new Map(targets.map(item => [String(item.uid), !enabled])));
    pendingWrites.current += 1;
    writes.current = writes.current.then(async () => {
      // 期间换了书或重新读取过：页面上已不是这本书的这份内容，不再改动显示
      const shown = () => seq === readSeq.current;
      try {
        const result = await setEntriesEnabled(name, targets, enabled);
        // 只换条目，分类仍以打开时为准；后面还有排队的开关时先不换，免得把它们已翻转的显示翻回去
        if (pendingWrites.current === 1 && shown()) setLoad({ status: 'ready', book: result.book });
        if (result.notice) notifier?.warning(result.notice, 'GVU');
      } catch (error) {
        if (shown()) showDisable(before);
        fail(error, '开关世界书条目失败');
      } finally {
        pendingWrites.current -= 1;
      }
    });
  };

  const edit = next => {
    setDraft(next);
    setSaveError(null);
  };

  const askName = async (title, value, exceptIndex) => {
    let name = value;
    for (;;) {
      name = await ask({ title, value: name, label: '分类名称', confirmLabel: '确定' });
      if (name === null) return null;
      const problem = checkCategoryName(name, categories, exceptIndex);
      if (!problem) return name.trim();
      notifier?.warning(problem, 'GVU');
    }
  };

  const create = async () => {
    // 读取期间页面上还是上一份内容，新建的分类读完就会被清掉
    if (loading) return;
    const name = await askName('新建分类', '', -1);
    if (name) edit(addCategory(categories, name));
  };
  const rename = async index => {
    const name = await askName('重命名分类', categories[index].名称, index);
    if (name && name !== categories[index].名称) edit(renameCategory(categories, index, name));
  };
  const remove = async index => {
    const count = groups[index].items.filter(item => item.entry).length;
    const ok = await confirm({
      title: `删除分类“${categories[index].名称}”？`,
      body: count ? `其中的 ${count} 个条目回到“未分类”，条目本身和开关状态不变。` : '条目本身不受影响。',
      confirmLabel: '删除',
      danger: true,
    });
    if (ok) edit(removeCategory(categories, index));
  };
  const move = (entry, to) => edit(moveEntry(categories, entries, entry, to));

  const save = async () => {
    if (busy || !dirty || stale) return;
    if (base.error && !(await confirm({ title: '覆盖有误的分类条目？', body: `现有内容无法读取（${base.error}），保存后由当前分类取代。`, confirmLabel: '覆盖', danger: true }))) return;
    setBusy(true);
    setSaveError(null);
    try {
      await writes.current;
      const result = await saveCategoryEntry(selected, base.entry, categoryText(entries, draft));
      setLoad({ status: 'ready', book: result.book });
      setBase(baseOf(result.book));
      setDraft(null);
      notifier?.success(`已保存到世界书“${selected}”`, 'GVU');
      if (result.notice) notifier?.warning(result.notice, 'GVU');
    } catch (error) {
      fail(error, '保存条目分类失败', setSaveError);
    } finally {
      setBusy(false);
    }
  };

  const flip = name => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    return next;
  });

  const crumb = layout === 'desk' && selected ? ['世界书', selected] : ['世界书'];
  if (books.list.length === 0) {
    return (
      <Page crumb={['世界书']}>
        {books.error && <Banner kind="err">{books.error}</Banner>}
        <Empty icon="book" title="当前没有生效的世界书">
          <Button onClick={refresh}>重新读取</Button>
        </Empty>
      </Page>
    );
  }

  const picker = layout === 'phone' && (
    <Dropdown
      class="wb-pick"
      label="世界书"
      value={selected}
      disabled={busy}
      options={books.list.map(item => ({ value: item.name, label: item.name, hint: item.sources.join('、') }))}
      onChange={select}
    />
  );
  const actions = (
    <>
      <IconButton icon="refresh" label="重新读取" disabled={busy} onClick={refresh} />
      <Button icon="plus" disabled={busy || !book || entries.length === 0} onClick={create}>
        {layout === 'desk' ? '新建分类' : '分类'}
      </Button>
    </>
  );

  const notice = stale ?? saveError;
  const footer = (dirty || stale) && (
    <div class="data-pending">
      <div class="data-pending-row">
        {layout === 'desk' && (
          <span class={cx('foot-info', notice && 'is-err')} role="status" title={notice ?? undefined}>
            {notice ?? '分类有未保存的修改'}
          </span>
        )}
        {stale ? (
          <Button kind="ghost" disabled={busy} onClick={async () => (await mayDiscard()) && read(selected)}>
            重新读取
          </Button>
        ) : (
          <Button kind="ghost" disabled={busy} onClick={() => edit(null)}>
            放弃
          </Button>
        )}
        <Button kind="primary" disabled={busy || !dirty || Boolean(stale)} onClick={save}>
          {busy && <Spinner label="正在保存" />}
          保存
        </Button>
      </div>
      {layout === 'phone' && notice && (
        <div class="field-error" role="alert">
          {notice}
        </div>
      )}
    </div>
  );

  let content;
  if (loading && !book) content = <Skeleton rows={6} />;
  else if (load.status === 'error') {
    content = (
      <Empty icon="warn" title={load.message}>
        <Button onClick={() => read(selected)}>重试</Button>
      </Empty>
    );
  } else if (entries.length === 0) content = <Empty icon="book" title="这本世界书中没有可开关的条目" />;
  else {
    const moveItems = (entry, from) => [
      ...categories.map((category, index) => ({ label: `移到“${category.名称}”`, icon: 'layers', disabled: index === from, onSelect: () => move(entry, index) })),
      ...(categories.length ? ['-'] : []),
      { label: categories.length ? '移出分类' : '先新建分类，再移入', disabled: from === null, onSelect: () => move(entry, null) },
    ];
    const row = (entry, from) => (
      <div class={cx('wb-row', entry.disable && 'is-off')} key={`e${entry.uid}`}>
        <div class="wb-main">
          <span class="wb-title" title={titleOf(entry)}>
            {titleOf(entry)}
          </span>
          <span class="wb-sub">
            {entry.constant && <Badge>常驻</Badge>}
            {keysOf(entry) && <span class="wb-keys" title={keysOf(entry)}>{keysOf(entry)}</span>}
          </span>
        </div>
        <Menu label={`移动“${titleOf(entry)}”`} title="移到分类" items={moveItems(entry, from)} />
        <Switch label={`启用“${titleOf(entry)}”`} checked={!entry.disable} disabled={busy} onChange={on => toggle([entry], on)} />
      </div>
    );
    const staleRow = (ref, index) => (
      <div class="wb-row is-stale" key={`s${index}:${ref.uid}:${ref.标题}`}>
        <div class="wb-main">
          <span class="wb-title" title={ref.标题 || `#${ref.uid}`}>
            {ref.标题 || `条目 #${ref.uid}`}
          </span>
          <span class="wb-sub">
            <Badge kind="warn">已失效</Badge>
          </span>
        </div>
        <Button kind="ghost" size="sm" disabled={busy} onClick={() => edit(removeRef(categories, index, ref))}>
          移除
        </Button>
      </div>
    );
    const group = ({ key, name, list, children, menu }) => {
      const state = groupState(list);
      const open = !collapsed.has(key);
      return (
        <section class="wb-group" key={key}>
          <div class="wb-head">
            <button type="button" class="dv-toggle wb-toggle" aria-expanded={String(open)} onClick={() => flip(key)}>
              <Icon name="chev" size={15} class="dv-chev" />
              <span class="dv-label">{name}</span>
              <span class="dv-count">
                {state.enabled}/{state.total}
              </span>
            </button>
            {menu}
            <Switch label={`启用“${name}”中的全部条目`} checked={state.on} disabled={busy || list.length === 0} onChange={on => toggle(list, on)} />
          </div>
          {open && <div class="wb-rows">{children}</div>}
        </section>
      );
    };
    content = (
      <>
        {groups.map((item, index) => {
          const list = item.items.filter(ref => ref.entry).map(ref => ref.entry);
          return group({
            key: `c:${item.名称}`,
            name: item.名称,
            list,
            menu: (
              <Menu
                label={`分类“${item.名称}”的操作`}
                title={item.名称}
                items={[
                  { label: '重命名', icon: 'edit', disabled: busy, onSelect: () => rename(index) },
                  { label: '删除分类', icon: 'trash', danger: true, disabled: busy, onSelect: () => remove(index) },
                ]}
              />
            ),
            children: item.items.length ? item.items.map(ref => (ref.entry ? row(ref.entry, index) : staleRow(ref.ref, index))) : <div class="wb-empty">还没有条目，可在条目的 ⋯ 中移入</div>,
          });
        })}
        {(uncategorized.length > 0 || groups.length === 0) &&
          group({ key: 'u', name: UNCATEGORIZED, list: uncategorized, children: uncategorized.map(entry => row(entry, null)) })}
      </>
    );
  }

  const bookList = layout === 'desk' && (
    <nav class="wb-books" aria-label="世界书">
      {books.list.map(item => (
        <button
          type="button"
          key={item.name}
          class="wb-book"
          aria-current={item.name === selected ? 'true' : undefined}
          disabled={busy}
          onClick={() => select(item.name)}
          title={item.name}
        >
          <span class="wb-book-name">{item.name}</span>
          <span class="wb-book-src">{item.sources.join('、')}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <Page crumb={crumb} lead={picker} actions={actions} footer={footer}>
      <div class={cx('wb', layout === 'desk' && 'is-desk')}>
        {bookList}
        <div class={cx('wb-content', slow && 'is-loading')} inert={loading}>
          <p class="wb-note">{NOTE}</p>
          {books.error && <Banner kind="err">{books.error}</Banner>}
          {base?.error && <Banner kind="warn">分类条目无法读取：{base.error}。条目暂列在“未分类”，保存分类时会覆盖它。</Banner>}
          {base?.duplicates > 0 && <Banner kind="info">书中有 {base.duplicates + 1} 条分类条目，只用排在最前的一条。</Banner>}
          {content}
        </div>
      </div>
    </Page>
  );
}
