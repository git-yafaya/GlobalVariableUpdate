// 结构页的另存、读入与 JSON 菜单。读入和写入由页面完成，取消二次确认后仍可继续填写表单。
import { createPortal } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { checkId, makeSchemaExport, parseSchemaPaste } from '../../../core.js';
import { logWarn } from '../../../debug-log.js';
import { readSchemaBook } from '../../../entry-io.js';
import { hostDocument, hostWindow } from '../../../host.js';
import { downloadJson, packageFileName, serverWorldNames } from '../../../package-io.js';
import { checkDeclaration } from '../../../runtime.js';
import { notifier } from '../../../toast.js';
import { usePanel } from '../../context.js';
import { Banner, Button, Dropdown, Menu, Spinner } from '../../kit.jsx';

const option = value => ({ label: value, value });

/** 表单可能在读取前关闭，或已换书：只显示本次选择的结果。 */
function useChoices(read, key) {
  const [result, setResult] = useState(null);
  const request = useMemo(() => ({ read, key }), [read, key]);
  useEffect(() => {
    if (request.key === null) return;
    let current = true;
    request.read(request.key).then(
      values => current && setResult({ request, values }),
      error => {
        if (!current) return;
        logWarn('读取结构页的世界书或 ID 列表失败', error);
        setResult({ request, error: error.message });
      },
    );
    return () => { current = false; };
  }, [request]);
  return result?.request === request ? result : null;
}

/** panel 的 confirm 只有一个槽，交给后续的替换和覆盖确认；下层表单沿用同一套弹窗样式、Esc 栈和 Tab 范围。 */
function TransferDialog({ title, acceptLabel, ready, onAccept, onClose, children }) {
  const { root, pushLayer } = usePanel();
  const form = useRef(null);
  const submitting = useRef(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  const cancel = () => { if (!submitting.current) onClose(); };
  useLayoutEffect(() => {
    const opener = root.activeElement;
    const pop = pushLayer(cancel);
    (form.current.querySelector('textarea') ?? form.current).focus();
    return () => {
      pop();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const submit = async event => {
    event.preventDefault();
    if (!ready || submitting.current) return;
    submitting.current = true;
    setWorking(true);
    setError(null);
    try {
      if (await onAccept()) {
        if (form.current) onClose();
        return;
      }
    } catch (failure) {
      logWarn(`${title}失败`, failure);
      setError(failure.message);
    } finally {
      submitting.current = false;
      setWorking(false);
    }
    hostWindow.requestAnimationFrame(() => form.current?.querySelector('button[type="submit"]')?.focus());
  };
  return createPortal(
    <div class="dialog-bg sv-transfer-bg" onClick={event => event.target === event.currentTarget && cancel()}>
      <form ref={form} class="dialog sv-transfer" role="dialog" aria-modal="true" aria-labelledby="gvu-transfer-title" aria-busy={working} tabIndex={-1} onSubmit={submit}>
        <h2 class="dialog-title" id="gvu-transfer-title">{title}</h2>
        <fieldset class="sv-transfer-fields" disabled={working} onInput={() => setError(null)} onClick={() => setError(null)}>
          {children}
          {error && <Banner kind="err">{error}</Banner>}
        </fieldset>
        <div class="dialog-acts">
          <Button disabled={working} onClick={cancel}>取消</Button>
          <Button type="submit" kind="primary" disabled={!ready || working}>
            {working && <Spinner />}
            {acceptLabel}
          </Button>
        </div>
      </form>
    </div>,
    root.querySelector('.panel'),
  );
}

function PasteDialog({ item, initTexts, onLoad, onClose }) {
  const [text, setText] = useState('');
  const parsed = useMemo(() => text.trim() ? parseSchemaPaste(text, item.id, initTexts, checkDeclaration) : null, [text, item.id, initTexts]);
  return (
    <TransferDialog title="粘贴 JSON" acceptLabel="读入" ready={parsed?.ok} onAccept={() => onLoad(parsed)} onClose={onClose}>
      <label class="sv-transfer-field">
        JSON
        <textarea
          class="textarea" value={text} rows={6} spellcheck={false} aria-invalid={Boolean(parsed?.error)}
          aria-describedby={parsed?.error ? 'gvu-paste-error' : undefined} onInput={event => setText(event.currentTarget.value)}
        />
      </label>
      {parsed?.error && <Banner kind="err"><span id="gvu-paste-error">{parsed.error}</span></Banner>}
      {parsed?.sourceId && parsed.sourceId !== item.id && <div class="muted" role="status">来源 ID 为 {parsed.sourceId}</div>}
    </TransferDialog>
  );
}

function sourceProblem(entry, currentId) {
  if (!entry || entry.error) return entry?.error;
  const { id, structureText, initTexts } = entry;
  return checkDeclaration(id, structureText, initTexts).error ?? checkId(currentId);
}

function BookDialog({ saveAs, item, structureText, initTexts, fieldProblem, onSaveAs, onLoad, onClose }) {
  const [worldbook, setWorldbook] = useState(saveAs ? item.worldbook : '');
  const [id, setId] = useState(saveAs ? item.id : '');
  const books = useChoices(serverWorldNames);
  const bookSelected = books?.values?.includes(worldbook);
  const entries = useChoices(readSchemaBook, !saveAs && bookSelected ? worldbook : null);
  const entry = entries?.values?.find(candidate => candidate.id === id);
  const idError = saveAs && checkId(id);
  const declarationError = useMemo(
    () => saveAs ? idError || fieldProblem || checkDeclaration(id, structureText, initTexts).error : sourceProblem(entry, item.id),
    [saveAs, id, idError, fieldProblem, structureText, initTexts, entry, item.id],
  );
  const error = books?.error ?? entries?.error ?? declarationError;
  const chooseBook = value => {
    setWorldbook(value);
    if (!saveAs) setId('');
  };
  const accept = () => saveAs ? onSaveAs({ worldbook, id }) : onLoad({ ...entry, sourceId: entry.id });
  return (
    <TransferDialog
      title={saveAs ? '另存为' : '从其他世界书读入'} acceptLabel={saveAs ? '保存' : '读入'}
      ready={bookSelected && !error && (saveAs || entry)} onAccept={accept} onClose={onClose}
    >
      <div class="sv-transfer-field" aria-busy={!books}>
        <span>世界书</span>
        <Dropdown
          label="世界书" placeholder={books ? '选择世界书' : '正在读取…'} value={worldbook} options={(books?.values ?? []).map(option)}
          disabled={!books?.values?.length} onChange={chooseBook}
        />
      </div>
      {saveAs ? (
        <label class="sv-transfer-field">
          ID
          <input
            class="input" type="text" value={id} spellcheck={false} autoCapitalize="none" aria-invalid={Boolean(idError)}
            aria-describedby={idError ? 'gvu-book-error' : undefined} onInput={event => setId(event.currentTarget.value)}
          />
        </label>
      ) : (
        <div class="sv-transfer-field" aria-busy={bookSelected && !entries}>
          <span>ID</span>
          <Dropdown
            label="ID" placeholder={bookSelected && !entries ? '正在读取…' : '选择 ID'} value={id}
            options={(entries?.values ?? []).map(candidate => option(candidate.id))} disabled={!entries?.values?.length} onChange={setId}
          />
        </div>
      )}
      {books?.values?.length === 0 && <div class="muted" role="status">暂无可选的世界书</div>}
      {entries?.values?.length === 0 && <div class="muted" role="status">该世界书无结构或初始变量条目</div>}
      {error && <Banner kind="err"><span id="gvu-book-error">{error}</span></Banner>}
    </TransferDialog>
  );
}

/** 局域网 HTTP 等环境可能没有剪贴板接口，沿用调试页选中文本再复制的做法。 */
async function copyJson(text, root) {
  try {
    await hostWindow.navigator.clipboard.writeText(text);
  } catch (cause) {
    const previous = root.activeElement;
    const area = hostDocument.createElement('textarea');
    area.className = 'sr';
    area.value = text;
    area.readOnly = true;
    root.querySelector('.gvu').append(area);
    try {
      area.focus();
      area.select();
      if (!hostDocument.execCommand('copy')) throw new Error('未能写入剪贴板', { cause });
    } finally {
      area.remove();
      previous?.focus();
    }
  }
}

export function TransferMenu(props) {
  const { item, structureText, initTexts, problem, busy } = props;
  const { root, layout } = usePanel();
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const exportJson = async copy => {
    try {
      const result = problem ? { ok: false, error: problem } : makeSchemaExport(item.id, structureText, initTexts, checkDeclaration);
      if (!result.ok) {
        notifier?.error(result.error, 'GVU');
        return;
      }
      if (copy) {
        await copyJson(JSON.stringify(result.value, null, 2), root);
        notifier?.success('已复制', 'GVU');
      } else {
        downloadJson(packageFileName(item.id), result.value);
      }
    } catch (error) {
      const label = copy ? '复制失败' : '导出失败';
      logWarn(label, error);
      notifier?.error(`${label}：${error.message}`, 'GVU');
    }
  };
  const items = [
    { label: '另存为…', onSelect: () => setDialog('save') },
    { label: '从其他世界书读入', onSelect: () => setDialog('read') },
    { label: '粘贴 JSON 读入', onSelect: () => setDialog('paste') },
    { label: '复制 JSON', onSelect: () => exportJson(true) },
    { label: '导出 JSON', onSelect: () => exportJson(false) },
  ].map(action => ({ ...action, disabled: busy }));
  return (
    <>
      <Menu label="更多" text={layout === 'desk' ? '更多' : undefined} items={items} />
      {dialog === 'paste' && <PasteDialog {...props} onClose={close} />}
      {(dialog === 'save' || dialog === 'read') && <BookDialog {...props} saveAs={dialog === 'save'} onClose={close} />}
    </>
  );
}
