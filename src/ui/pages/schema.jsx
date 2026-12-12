// 结构页（在设置中打开）：编辑每个 ID 的结构条目和初始变量条目，写回世界书。
// 每个条目有可视和源码两种视图，共用同一份草稿文字；可视视图读不了条目时提示改用源码。
// 工具条保留保存入口，其余读写操作收在“更多”中。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseStructureText, saveAsAction, structureChanges } from '../../core.js';
import { logWarn } from '../../debug-log.js';
import { createInitEntry, saveEntriesAs } from '../../entry-io.js';
import { notifier } from '../../toast.js';
import { checkDeclaration, readSchemaPage } from '../../runtime.js';
import { usePanel } from '../context.js';
import { Badge, Banner, Button, Dropdown, Empty, IconButton, Segmented, Skeleton, Spinner, cx } from '../kit.jsx';
import { Page } from '../panel.jsx';
import { SourceEditor } from './data.jsx';
import { InitEditor } from './schema/init-editor.jsx';
import { MEMBER_NAME, structureText } from './schema/ops.js';
import { StructureEditor } from './schema/structure-editor.jsx';
import { TransferMenu } from './schema/transfer-menu.jsx';
import { Unavailable } from './schema/unavailable.jsx';

const STRUCTURE_VIEW = 'structure';
const initView = index => `init-${index}`;

/** 条目的唯一键：同名 ID 可能出现在不同世界书，同一本里结构条目的 uid 不重复。 */
const keyOf = item => `${item.worldbook}\n${item.structure.uid}`;

/** 条目当前的文字：有草稿用草稿，没有用已保存的内容。 */
const textIn = (drafts, entry) => drafts[entry.uid] ?? entry.content;

// 读入的初始变量可能比当前 ID 的条目多。新增的行在保存时才分配世界书 UID。
const initRow = (item, index) => item.inits[index] ?? { uid: `draft-init-${index}`, content: '' };

// 结构路径的读法：“/角色/*/好感”读作“角色 › 成员 › 好感”
const readablePath = path => (path === '/' ? '根' : path.slice(1).split('/').map(key => (key === '*' ? MEMBER_NAME : key.replace(/~1/g, '/').replace(/~0/g, '~'))).join(' › '));

const hintOf = item => (item.shadowedBy ? `${item.worldbook}（未加载）` : item.error ? `${item.worldbook}（有误）` : item.worldbook);

/** 视图选项：结构，加每条初始变量；没有初始变量条目时仍留一项，里面提供“新建”。 */
function viewOptions(inits) {
  const names = inits.length <= 1 ? ['初始变量'] : inits.map((_, index) => `初始变量 ${index + 1}`);
  return [{ value: STRUCTURE_VIEW, label: '结构' }, ...names.map((label, index) => ({ value: initView(index), label }))];
}

export function SchemaPage() {
  const { layout, confirm, setLeaveGuard } = usePanel();
  const [load, setLoad] = useState({ status: 'loading' });
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState(STRUCTURE_VIEW);
  const [mode, setMode] = useState('visual');
  const [drafts, setDrafts] = useState({});
  const [imported, setImported] = useState(null);
  // 丢掉草稿时加一：初始变量的可视编辑把草稿存在自己的状态里，靠它重新读取
  const [epoch, setEpoch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  // 条目已在别处改动：草稿留着，等用户决定重新读取
  const [stale, setStale] = useState(null);
  // 可视编辑里没能提交的输入（如范围填了一半），有就不能保存
  const [fieldProblem, setFieldProblem] = useState(null);

  const page = load.status === 'ready' ? load.page : null;
  const items = page?.items ?? [];
  const item = items.find(entry => keyOf(entry) === selected) ?? items[0] ?? null;
  const inits = useMemo(() => {
    if (!imported || !item) return item?.inits ?? [];
    return Array.from({ length: imported.count }, (_, index) => initRow(item, index));
  }, [item, imported]);
  const options = viewOptions(inits);
  const currentView = options.some(option => option.value === view) ? view : STRUCTURE_VIEW;
  const initIndex = currentView === STRUCTURE_VIEW ? -1 : Number(currentView.slice(initView('').length));
  const entry = item && (initIndex < 0 ? item.structure : inits[initIndex]);

  // 只列内容变了的条目；baseline 是读取时的内容，写入前用来发现别处的改动
  const edits = useMemo(() => {
    if (!item) return [];
    const all = [{ kind: 'structure', entry: item.structure }, ...item.inits.map(init => ({ kind: 'init', entry: init }))];
    return all
      .filter(({ entry: { uid, content } }) => drafts[uid] !== undefined && drafts[uid] !== content)
      .map(({ kind, entry: { uid, content } }) => ({ uid, kind, baseline: content, content: drafts[uid] }));
  }, [item, drafts]);
  const schemaText = item ? textIn(drafts, item.structure) : '';
  const initTexts = useMemo(() => inits.map(init => textIn(drafts, init)), [inits, drafts]);
  const check = useMemo(() => item && checkDeclaration(item.id, schemaText, initTexts), [item, schemaText, initTexts]);
  const structure = useMemo(() => parseStructureText(schemaText), [schemaText]);
  const dirty = edits.length > 0 || Boolean(imported || fieldProblem);
  const blockedSave = check && !check.ok ? check.error : fieldProblem;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const reload = async keepItem => {
    try {
      const page = await readSchemaPage();
      if (keepItem) {
        // 另存后列出新目标，原 ID 的草稿仍须与打开时的内容比对。
        const key = keyOf(keepItem);
        const index = page.items.findIndex(entry => keyOf(entry) === key);
        if (index < 0) page.items.push(keepItem);
        else page.items[index] = keepItem;
        setSelected(key);
      }
      setLoad({ status: 'ready', page });
    } catch (error) {
      logWarn('读取结构条目失败', error);
      if (keepItem) notifier?.warning(`结构列表刷新失败：${error.message}`, 'GVU');
      else setLoad({ status: 'error', message: error.message });
    }
  };
  const resetDrafts = () => {
    setDrafts({});
    setImported(null);
    setFieldProblem(null);
    setEpoch(count => count + 1);
    setSaveError(null);
    setStale(null);
  };
  const setDraft = (uid, text) => setDrafts(current => ({ ...current, [uid]: text }));
  /** 重新读取世界书，再丢掉草稿：先读后丢，可视编辑重建时拿到的才是新内容。 */
  const refresh = async () => {
    await reload();
    resetDrafts();
  };
  useEffect(() => {
    reload();
  }, []);

  const askDiscard = () => confirm({ title: '放弃未保存的修改？', confirmLabel: '放弃', cancelLabel: '继续编辑', danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  useEffect(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);

  const select = async key => {
    if (key === keyOf(item) || !(await mayDiscard())) return;
    setSelected(key);
    setView(STRUCTURE_VIEW);
    resetDrafts();
  };

  const loadDraft = async ({ structureText, initTexts, sourceId }) => {
    if (dirtyRef.current && !(await confirm({ title: '替换未保存的草稿？', confirmLabel: '替换', cancelLabel: '继续编辑', danger: true }))) return false;
    resetDrafts();
    // 裸结构沿用当前初始变量草稿；完整读入在保存时须核对并写回整组。
    setImported({ count: initTexts.length, replaceInits: Boolean(sourceId || imported?.replaceInits) });
    setDrafts({
      [item.structure.uid]: structureText,
      ...Object.fromEntries(initTexts.map((text, index) => [initRow(item, index).uid, text])),
    });
    setView(STRUCTURE_VIEW);
    return true;
  };

  /** 条目已在别处改动时提示，草稿留着，由用户决定是否重新读取；其他错误提示，并交给 record 记到底栏。 */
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

  const target = () => ({ worldbook: item.worldbook, id: item.id, structureUid: item.structure.uid });

  /** 结构变了且已有数据会受影响时先让用户确认。 */
  const confirmStructureChange = async () => {
    if (!edits.some(edit => edit.kind === 'structure')) return true;
    // 只比结构：已保存的初始变量有误时，结构的改动照样会影响已有数据
    const saved = parseStructureText(item.structure.content);
    if (!saved.ok || !structure.ok) return true;
    const paths = structureChanges(saved.schema, structure.schema);
    if (paths.length === 0) return true;
    return confirm({
      title: '部分字段的已有数据会受影响',
      body: `${paths.map(readablePath).join('、')}。已有聊天在下次结算时，这些字段的旧值可能被丢弃或调整。`,
      confirmLabel: '保存',
    });
  };

  const save = async (destination, fromDialog = false) => {
    const current = target();
    const same = saveAsAction(current, destination, false) === 'save';
    if (fromDialog && same && stale) throw new Error(stale);
    if (busy || fieldProblem || (same && (blockedSave || stale || !(await confirmStructureChange())))) return false;
    setBusy(true);
    setSaveError(null);
    try {
      const initialGroup = imported?.replaceInits ? { baselineStructure: item.structure.content, baselineInits: item.inits, initTexts } : undefined;
      const result = await saveEntriesAs(
        current, destination, { structureText: schemaText, initTexts, edits, imported: initialGroup },
        (text, initial) => checkDeclaration(destination.id, text, initial),
        ({ duplicateStructures }) => confirm({
          title: `覆盖“${destination.worldbook}”中的 ${destination.id}？`,
          body: duplicateStructures ? `将替换结构和初始变量，并移除 ${duplicateStructures} 条重复结构。` : '将替换此 ID 的结构和初始变量。',
          confirmLabel: '覆盖', danger: true,
        }),
      );
      if (!result) return false;
      notifier?.success(`已保存到世界书“${destination.worldbook}”`, 'GVU');
      if (result.notice) notifier?.warning(result.notice, 'GVU');
      if (same) await refresh();
      else await reload(dirty ? item : null);
      return true;
    } catch (error) {
      if (same) fail(error, '保存结构页的条目失败', setSaveError);
      else logWarn('另存结构页的条目失败', error);
      if (fromDialog) throw error;
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** 新建初始变量条目：内容取已保存结构的默认值，结构有误时为空对象。 */
  const createInit = async () => {
    if (busy) return;
    if (imported) {
      setDraft(initRow(item, 0).uid, check.ok ? JSON.stringify(check.decl.defaultData, null, 2) : '{}');
      setImported({ count: 1, replaceInits: true });
      return;
    }
    if (!(await mayDiscard())) return;
    const saved = checkDeclaration(item.id, item.structure.content, []);
    setBusy(true);
    try {
      const { notice } = await createInitEntry(
        { ...target(), baselineStructure: item.structure.content },
        saved.ok ? JSON.stringify(saved.decl.defaultData, null, 2) : '{}',
      );
      notifier?.success(`已保存到世界书“${item.worldbook}”`, 'GVU');
      if (notice) notifier?.warning(notice, 'GVU');
      await refresh();
      setView(initView(0));
    } catch (error) {
      fail(error, '新建初始变量条目失败');
    } finally {
      setBusy(false);
    }
  };

  if (load.status === 'loading') {
    return (
      <Page crumb={['结构']}>
        <Skeleton rows={6} />
      </Page>
    );
  }
  if (load.status === 'error') {
    return (
      <Page crumb={['结构']}>
        <Empty icon="warn" title={load.message}>
          <Button onClick={() => reload()}>重试</Button>
        </Empty>
      </Page>
    );
  }
  const failedBanner = page.failed.length > 0 && <Banner kind="warn">未能读取世界书：{page.failed.join('、')}</Banner>;
  if (!item) {
    return (
      <Page crumb={['结构']}>
        {failedBanner}
        <Empty icon="braces" title="挂载的世界书中没有结构条目" />
      </Page>
    );
  }

  // 底栏写明不能保存的原因：内容区顶部的提示条可能已滚出视野
  const notice = stale ?? saveError ?? blockedSave;
  const footer = (dirty || saveError || stale) && (
    <div class="data-pending">
      <div class="data-pending-row">
        {layout === 'desk' && (
          <span class={cx('foot-info', notice && 'is-err')} role="status" title={notice ?? undefined}>
            {notice ?? '未保存的修改'}
          </span>
        )}
        {stale ? (
          <Button kind="ghost" disabled={busy} onClick={async () => (await mayDiscard()) && refresh()}>
            重新读取
          </Button>
        ) : (
          <Button kind="ghost" disabled={busy} onClick={resetDrafts}>
            放弃
          </Button>
        )}
      </div>
      {layout === 'phone' && notice && (
        <div class="field-error" role="alert">
          {notice}
        </div>
      )}
    </div>
  );

  const picker = (
    <Dropdown
      class="data-id"
      label="ID"
      align={layout === 'desk' ? 'right' : undefined}
      value={keyOf(item)}
      disabled={busy}
      options={items.map(candidate => ({ value: keyOf(candidate), label: candidate.id, hint: hintOf(candidate) }))}
      onChange={select}
    />
  );
  const viewSwitch = <Segmented size={layout === 'desk' ? 'sm' : ''} class="data-modes schema-modes" label="视图" options={options} value={currentView} onChange={setView} />;
  const book = (
    <span class="schema-book" title={item.worldbook}>
      <Badge>{item.worldbook}</Badge>
    </span>
  );
  const sourceMode = mode === 'source';
  const sourceSwitch = (
    <IconButton icon="braces" label="源码" class="sv-mode" aria-pressed={String(sourceMode)} onClick={() => setMode(sourceMode ? 'visual' : 'source')} />
  );
  const showSource = () => setMode('source');

  /** 可视视图：结构读得了就编辑结构；初始变量须恰好一条，且读得成 JSON 对象。 */
  const visual = !entry ? null : !structure.ok ? (
    <Unavailable reason="结构有误，无法可视编辑" onSource={showSource} />
  ) : initIndex < 0 ? (
    <StructureEditor
      key={`${entry.uid}:${epoch}`}
      id={item.id}
      schema={structure.schema}
      onChange={next => setDraft(entry.uid, structureText(next))}
      onProblem={setFieldProblem}
      disabled={busy}
    />
  ) : inits.length > 1 ? (
    <Unavailable reason="有多条初始变量，无法可视编辑" onSource={showSource} />
  ) : (
    <InitEditor
      key={`${entry.uid}:${epoch}`}
      id={item.id}
      schema={structure.schema}
      text={textIn(drafts, entry)}
      savedText={entry.content}
      onInput={text => setDraft(entry.uid, text)}
      onProblem={setFieldProblem}
      onSource={showSource}
      disabled={busy}
    />
  );

  return (
    <Page
      crumb={layout === 'desk' ? ['结构', item.id] : ['结构']}
      lead={layout === 'phone' && picker}
      badge={layout === 'desk' && book}
      actions={
        <>
          {layout === 'desk' && picker}
          {viewSwitch}
          {sourceSwitch}
          <Button kind="primary" disabled={busy || Boolean(blockedSave) || Boolean(stale) || !dirty} onClick={() => save(target())}>
            {busy && <Spinner label="正在保存" />}
            保存
          </Button>
          <TransferMenu
            key={keyOf(item)} item={item} structureText={schemaText} initTexts={initTexts} problem={blockedSave} fieldProblem={fieldProblem}
            busy={busy} onLoad={loadDraft} onSaveAs={destination => save(destination, true)}
          />
        </>
      }
      footer={footer}
    >
      {failedBanner}
      {item.shadowedBy && <Banner kind="info">与世界书“{item.shadowedBy}”中的同名 ID 重复，此条未加载</Banner>}
      {entry && !sourceMode && !check.ok && <Banner kind="err">{check.error}</Banner>}
      <div class="data-content">
        {entry && sourceMode && (
          <SourceEditor
            key={entry.uid}
            label={initIndex < 0 ? '结构源码' : '初始变量源码'}
            text={textIn(drafts, entry)}
            onInput={text => setDraft(entry.uid, text)}
            error={check.ok ? null : check.error}
            disabled={busy}
          />
        )}
        {!sourceMode && visual}
        {!entry && (
          <Empty title="没有初始变量条目">
            <Button disabled={busy} onClick={createInit}>
              新建
            </Button>
          </Empty>
        )}
      </div>
    </Page>
  );
}
