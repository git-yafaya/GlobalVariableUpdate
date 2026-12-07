// 初始变量的可视编辑：复用变量页的编辑视图，每次改动都把完整数据写回条目文字。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hostWindow } from '../../../host.js';
import { collectErrors, createDraft } from '../data/draft.js';
import { Editor } from '../data/editor.jsx';
import { initText, readInitData } from './init-data.js';
import { Unavailable } from './unavailable.jsx';

/** 表单：草稿放在自己的状态里，每次改动同时写回文字。 */
function InitForm({ id, schema, initial, loaded, onInput, onProblem, disabled }) {
  const form = useRef(null);
  const [draft, setDraft] = useState(() => createDraft(initial));
  // 连续两次改动在同一帧里发生时，后一次要接在前一次的结果上
  const latest = useRef(draft);
  const update = change => {
    const next = change(latest.current);
    latest.current = next;
    setDraft(next);
    onInput(initText(next.data));
  };
  const errors = useMemo(() => collectErrors(schema, draft.data), [schema, draft]);
  // 共用编辑器把成员改名错误留在输入框内，尚未写进草稿。把这类错误也交给保存、导出和替换确认。
  useEffect(() => {
    const element = form.current;
    const report = () => onProblem(element.querySelector('.dv-name .field-error')?.textContent || Object.values(errors)[0] || null);
    report();
    const observer = new hostWindow.MutationObserver(report);
    observer.observe(element, { childList: true, characterData: true, subtree: true });
    return () => { observer.disconnect(); onProblem(null); };
  }, [errors, onProblem]);
  return (
    <div class="sv" ref={form}>
      {/* 初始变量里新增的动态枝成员没有“作者预置”可取，defaults 留空，成员取类型默认值 */}
      <Editor id={id} foldKey={`${id}\n初始变量`} schema={schema} loaded={loaded} defaults={{}} draft={draft} update={update} errors={errors} disabled={disabled} />
    </div>
  );
}

/**
 * 初始变量的可视编辑。能否可视编辑只在显示时判断一次：输入中写出 {{ 之类的内容不会让表单中途消失。
 * @param {{id: string, schema: object, text: string, savedText: string, onInput: (text: string) => void, onProblem: (error: string | null) => void, onSource: () => void, disabled: boolean}} props
 *   text 是草稿，savedText 是已保存的内容（标出相对已保存内容改了哪些字段）
 */
export function InitEditor({ id, schema, text, savedText, onInput, onProblem, onSource, disabled }) {
  const [start] = useState(() => {
    const current = readInitData(schema, text);
    if (!current.ok) return current;
    const saved = readInitData(schema, savedText);
    return { ...current, loaded: saved.ok ? saved.data : current.data };
  });
  if (!start.ok) return <Unavailable reason={start.error} onSource={onSource} />;
  return <InitForm id={id} schema={schema} initial={start.data} loaded={start.loaded} onInput={onInput} onProblem={onProblem} disabled={disabled} />;
}
