// 数据页：查看当前聊天各 ID 的数据，修改最新一楼（写成该楼正文中的手动修改块再重算），以及对标 MVU 的维护操作。
// 电脑端：侧栏列出各 ID，底栏列出修改差异；手机端：顶部 ID 下拉，卡片，底栏全宽保存。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hostWindow, notifier } from '../../host.js';
import { clearStoredIds, isGenerating, readDataPage, readJsonOrYaml, retryClearSave, revertManualEdit, saveManualEdit } from '../../runtime.js';
import { diffData } from '../../core.js';
import { usePanel } from '../context.js';
import { Badge, Banner, Button, Dropdown, Empty, Menu, Segmented, Skeleton, Spinner, cx } from '../kit.jsx';
import { clearOld, reloadInit, replayFrom, reprocessLatest, runMaintenance } from '../maintenance.js';
import { Page } from '../panel.jsx';
import { changesOf, collectErrors, createDraft, parseSource } from './data/draft.js';
import { Editor } from './data/editor.jsx';
import { ViewTree } from './data/tree.jsx';

// 面板打开期间多久看一次是否在生成：生成开始时禁止保存，结束后刷新数据
const GENERATING_POLL_MS = 1000;
const GENERATING_NOTICE = '正在生成，结束后可修改';
const MODES = [
  { value: 'view', label: '查看' },
  { value: 'edit', label: '编辑' },
  { value: 'source', label: '源码' },
];
const OP_SIGNS = { add: ['+', 'is-add'], remove: ['−', 'is-del'], replace: ['~', 'is-mod'], move: ['→', 'is-mod'] };

/** 是否在生成：面板打开期间每秒看一次。 */
function useGenerating() {
  const [generating, setGenerating] = useState(isGenerating);
  useEffect(() => {
    const timer = hostWindow.setInterval(() => setGenerating(isGenerating()), GENERATING_POLL_MS);
    return () => hostWindow.clearInterval(timer);
  }, []);
  return generating;
}

/** 差异栏里的值：数组列出各项，对象只示意。 */
function brief(value) {
  if (Array.isArray(value)) return `[${value.join('、')}]`;
  if (value !== null && typeof value === 'object') return '{…}';
  if (typeof value === 'boolean') return value ? '是' : '否';
  return String(value);
}

/** 修改差异：每条补丁一行，路径用补丁的写法。 */
function DiffList({ changes }) {
  return (
    <div class="data-diff" role="list" aria-label="修改差异">
      {changes.map((change, index) => {
        const [sign, kind] = OP_SIGNS[change.op];
        return (
          <div class="data-diff-row" role="listitem" key={index}>
            <span class={cx('op', kind)} aria-hidden="true">
              {sign}
            </span>
            {change.op === 'move' ? (
              <span class="path">
                {change.from} → {change.path}
              </span>
            ) : (
              <span class="path">{change.path}</span>
            )}
            {change.op === 'replace' && <span class="from">{brief(change.old)}</span>}
            {(change.op === 'replace' || change.op === 'add') && <span class="to">{brief(change.value)}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** 源码视图：编辑该 ID 的完整数据，JSON 或 YAML，错误显示路径和原因。 */
function SourceEditor({ text, onInput, error, disabled }) {
  return (
    <div class="data-source">
      {error && <Banner kind="err">{error}</Banner>}
      <textarea
        class={cx('textarea', error && 'is-invalid')}
        spellcheck={false}
        aria-label="数据源码"
        value={text}
        disabled={disabled}
        onInput={event => onInput(event.currentTarget.value)}
      />
    </div>
  );
}

export function DataPage() {
  const { layout, params, confirm, ask, navigate, setLeaveGuard, setSubNav } = usePanel();
  const [load, setLoad] = useState({ status: 'loading' });
  const [selected, setSelected] = useState(params.id ?? null);
  const [mode, setMode] = useState('view');
  const [draft, setDraft] = useState(null);
  const [sourceText, setSourceText] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [showDiff, setShowDiff] = useState(false);
  const generating = useGenerating();

  const page = load.status === 'ready' ? load.page : null;
  const items = page?.items ?? [];
  const item = items.find(entry => entry.id === selected) ?? items[0] ?? null;
  const editable = Boolean(item?.schema && item.data !== null && !item.blocker);
  const currentMode = editable ? mode : 'view';
  const initialSource = useMemo(() => (item?.data == null ? '' : JSON.stringify(item.data, null, 2)), [item]);
  const source = sourceText ?? initialSource;
  const parsed = useMemo(() => (currentMode === 'source' && sourceText !== null ? parseSource(item.schema, sourceText, readJsonOrYaml) : null), [currentMode, sourceText, item]);
  const editDraft = draft ?? (editable ? createDraft(item.data) : null);
  const changes = useMemo(() => {
    if (currentMode === 'edit' && draft) return changesOf(item.schema, item.data, draft);
    if (parsed?.ok) return diffData(item.schema, item.data, parsed.value);
    return [];
  }, [currentMode, draft, parsed, item]);
  const errors = useMemo(() => (currentMode === 'edit' && draft ? collectErrors(item.schema, draft.data) : {}), [currentMode, draft, item]);
  const errorCount = currentMode === 'source' ? (parsed && !parsed.ok ? 1 : 0) : Object.keys(errors).length;
  const dirty = currentMode === 'edit' ? changes.length > 0 || errorCount > 0 : currentMode === 'source' ? sourceText !== null && sourceText !== initialSource : false;

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const itemRef = useRef(item);
  itemRef.current = item;

  const reload = async () => {
    try {
      setLoad({ status: 'ready', page: await readDataPage() });
    } catch (error) {
      console.warn('[GVU] 读取数据失败', error);
      setLoad({ status: 'error', message: error.message });
    }
  };
  /** 丢掉草稿并按当前聊天重新读取。 */
  const refresh = async () => {
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
    await reload();
  };
  useEffect(() => {
    reload();
  }, []);

  const askDiscard = () => confirm({ title: '放弃未保存的修改？', confirmLabel: '放弃', cancelLabel: '继续编辑', danger: true });
  const mayDiscard = async () => !dirtyRef.current || askDiscard();
  useEffect(() => setLeaveGuard(dirty ? askDiscard : null), [dirty]);

  // 生成结束：最新一楼可能变了，没有未保存的修改时重新读取
  const wasGenerating = useRef(generating);
  useEffect(() => {
    if (wasGenerating.current && !generating && !dirtyRef.current) refresh();
    wasGenerating.current = generating;
  }, [generating]);

  const select = async id => {
    if (id === itemRef.current?.id || !(await mayDiscard())) return;
    setSelected(id);
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
  };
  // 面板已打开时再从别处跳到某个 ID
  useEffect(() => {
    if (params.id) select(params.id);
  }, [params.id]);
  const changeMode = async next => {
    if (next === currentMode || !(await mayDiscard())) return;
    setDraft(null);
    setSourceText(null);
    setSaveError(null);
    setMode(next);
  };

  useEffect(() => {
    if (layout !== 'desk' || items.length === 0) {
      setSubNav(null);
      return;
    }
    setSubNav({ items: items.map(entry => ({ key: entry.id, label: entry.id, meta: entry.mounted ? undefined : '未挂载' })), current: item.id, onSelect: select });
  }, [layout, page, item?.id]);

  /** 执行一项会改数据的操作：先问未保存的修改，完成后重新读取。错误以提示告知。 */
  const run = task => async () => {
    if (!(await mayDiscard())) return;
    setBusy(true);
    try {
      await runMaintenance(task)();
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const save = async () => {
    if (busy || generating || errorCount > 0 || changes.length === 0) return;
    const [desired, origins] = currentMode === 'edit' ? [draft.data, draft.origins] : [parsed.value, undefined];
    setBusy(true);
    setSaveError(null);
    try {
      const { floor, adjusted } = await saveManualEdit(item.id, desired, page.snapshot, origins);
      notifier?.success(`已保存到第 ${floor} 楼`, 'GVU');
      if (adjusted) notifier?.info('部分数值超出范围，已取边界', 'GVU');
      await refresh();
    } catch (error) {
      if (error.stale) {
        notifier?.warning(error.message, 'GVU');
        await refresh();
      } else {
        console.warn('[GVU] 保存修改失败', error);
        setSaveError(error.message);
        notifier?.error(error.message, 'GVU');
      }
    } finally {
      setBusy(false);
    }
  };

  const revert = async () => {
    const ok = await confirm({
      title: '还原手动修改？',
      body: `第 ${page.floor} 楼的 ${item.id} 将回到模型结算的结果。${dirtyRef.current ? '未保存的修改也将放弃。' : ''}`,
      confirmLabel: '还原',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await revertManualEdit(item.id, page.snapshot);
      notifier?.success(`已还原 ${item.id}`, 'GVU');
    } catch (error) {
      console.warn('[GVU] 还原失败', error);
      notifier?.[error.stale ? 'warning' : 'error'](error.message, 'GVU');
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const clearId = async () => {
    const id = item.id;
    const ok = await confirm({ title: `清除 ${id} 的数据？`, body: `本聊天所有楼层中的 ${id} 数据将被删除，无法恢复。`, confirmLabel: '清除', danger: true });
    if (!ok) return;
    const { changed, saved } = await clearStoredIds([id], page.snapshot.chatKey);
    if (saved) notifier?.success(`已清除 ${id}，共 ${changed} 条候选回复的数据`, 'GVU');
    else notifier?.warning(`已清除 ${id}，但聊天未能保存`, 'GVU');
  };

  const retryClear = async () => {
    if (await retryClearSave(page.snapshot.chatKey)) notifier?.success('聊天已保存', 'GVU');
    else notifier?.error('聊天仍未保存成功，请稍后再试', 'GVU');
  };

  const menuItems = [
    { label: '重新处理变量', icon: 'refresh', disabled: busy, onSelect: run(() => reprocessLatest(confirm)) },
    {
      label: '重演楼层…',
      icon: 'history',
      disabled: busy,
      onSelect: run(async () => {
        const text = await ask({ title: '从第几楼开始重演？', value: '0', type: 'number', label: '起始楼层', confirmLabel: '下一步' });
        if (text !== null) await replayFrom(text.trim() === '' ? 0 : Number(text), confirm);
      }),
    },
    { label: '重新读取初始变量', icon: 'book', disabled: busy, onSelect: run(reloadInit) },
    { label: '清理旧楼层', icon: 'broom', disabled: busy, onSelect: run(() => clearOld(confirm)) },
    ...(item && !item.mounted && !item.active
      ? ['-', { label: '清除此 ID 的数据', icon: 'trash', danger: true, disabled: busy || Boolean(page.blocked), onSelect: run(clearId) }]
      : []),
  ];
  const menu = <Menu label="维护" title="维护" items={menuItems} />;
  const floorBadge = page && page.floor >= 0 && <Badge>第 {page.floor} 楼</Badge>;
  const modeSwitch = item && (
    <Segmented
      size={layout === 'desk' ? 'sm' : ''}
      class="data-modes"
      label="视图"
      options={MODES.map(option => ({ ...option, disabled: option.value !== 'view' && !editable }))}
      value={currentMode}
      onChange={changeMode}
    />
  );
  const crumb = item && layout === 'desk' ? ['数据', item.id] : ['数据'];

  if (load.status === 'loading') {
    return (
      <Page crumb={['数据']}>
        <Skeleton rows={6} />
      </Page>
    );
  }
  if (load.status === 'error') {
    return (
      <Page crumb={['数据']}>
        <Empty icon="warn" title={load.message}>
          <Button onClick={reload}>重试</Button>
        </Empty>
      </Page>
    );
  }
  if (!page.chat) {
    return (
      <Page crumb={['数据']}>
        <Empty title="当前没有打开的聊天" />
      </Page>
    );
  }

  const blockedSave = generating ? GENERATING_NOTICE : errorCount > 0 ? (currentMode === 'source' ? '源码有误' : `${errorCount} 项有误`) : null;
  const footer = (dirty || saveError) && currentMode !== 'view' && (
    <div class="data-pending">
      {layout === 'desk' && showDiff && changes.length > 0 && <DiffList changes={changes} />}
      <div class="data-pending-row">
        {layout === 'desk' && (
          <span class={cx('foot-info', (blockedSave || saveError) && 'is-err')} role="status">
            {saveError ?? blockedSave ?? `${changes.length} 项修改`}
          </span>
        )}
        {layout === 'desk' && changes.length > 0 && (
          <Button kind="ghost" aria-expanded={String(showDiff)} onClick={() => setShowDiff(!showDiff)}>
            {showDiff ? '收起差异' : '查看差异'}
          </Button>
        )}
        <Button kind="ghost" disabled={busy} onClick={refresh}>
          放弃
        </Button>
        <Button kind="primary" disabled={busy || Boolean(blockedSave) || changes.length === 0} onClick={save}>
          {busy && <Spinner label="正在保存" />}
          {layout === 'phone' ? (blockedSave ?? `保存 ${changes.length} 项修改`) : '保存'}
        </Button>
      </div>
      {layout === 'phone' && saveError && (
        <div class="field-error" role="alert">
          {saveError}
        </div>
      )}
    </div>
  );

  return (
    <Page
      crumb={crumb}
      badge={layout === 'desk' && floorBadge}
      actions={
        layout === 'desk' && (
          <>
            {modeSwitch}
            {menu}
          </>
        )
      }
      footer={footer}
    >
      {layout === 'phone' && (
        <>
          <div class="data-toolbar">
            {item && (
              <Dropdown
                label="ID"
                value={item.id}
                options={items.map(entry => ({ value: entry.id, label: entry.id, hint: entry.mounted ? undefined : '未挂载' }))}
                onChange={select}
              />
            )}
            {floorBadge}
            <span class="spacer" />
            {menu}
          </div>
          {modeSwitch}
        </>
      )}
      {page.unsaved.length > 0 && (
        <Banner kind="warn" actions={<Button size="sm" icon="refresh" disabled={busy} onClick={run(retryClear)}>重新保存</Button>}>
          已清除 {page.unsaved.join('、')}，但聊天未能保存。
        </Banner>
      )}
      {page.blocked && <Banner kind="err">{page.blocked}</Banner>}
      {!item && (
        <Empty title="当前聊天没有 GVU 数据">
          <Button onClick={() => navigate('package')}>导入 GVU 包</Button>
        </Empty>
      )}
      {item?.blocker && <Banner kind="info">{item.blocker}</Banner>}
      {item && generating && currentMode !== 'view' && <Banner kind="info">{GENERATING_NOTICE}</Banner>}
      {item?.manual && (
        <div class="data-manual">
          <span>已手动修改</span>
          <span aria-hidden="true">·</span>
          <button type="button" class="data-link" disabled={busy} onClick={revert}>
            还原
          </button>
        </div>
      )}
      {item && (
        <div class="data-content">
          {currentMode === 'view' &&
            (item.data === null ? <Empty title="没有数据" /> : <ViewTree key={item.id} id={item.id} value={item.data} schema={item.schema} />)}
          {currentMode === 'edit' && (
            <Editor
              key={item.id}
              id={item.id}
              schema={item.schema}
              loaded={item.data}
              defaults={item.defaults}
              draft={editDraft}
              update={change => setDraft(current => change(current ?? createDraft(item.data)))}
              errors={errors}
              disabled={busy}
            />
          )}
          {currentMode === 'source' && (
            <SourceEditor text={source} onInput={setSourceText} error={parsed && !parsed.ok ? parsed.error : null} disabled={busy} />
          )}
        </div>
      )}
    </Page>
  );
}
