// 结构的可视编辑：枝是可折叠的分组，叶是一行名称加类型摘要，点开在下方就地编辑名称、类型和约束。
// 每次改动都交给 onChange，由页面写回草稿文字；这里只管界面状态（展开哪个叶、哪个枝在改名），结构本身的增删改移见 ops.js。
import { useEffect, useRef, useState } from 'preact/hooks';
import { usePanel } from '../../context.js';
import { Icon } from '../../icons.jsx';
import { Dropdown, Menu, cx } from '../../kit.jsx';
import { pointer } from '../data/draft.js';
import { Group, Runs, useCollapsed, useRowKeys } from '../data/tree.jsx';
import {
  LEAF_TYPES,
  MEMBER,
  MEMBER_NAME,
  addChild,
  canMove,
  canRemove,
  changeLeafType,
  fieldNameError,
  leafSummary,
  limitFromText,
  makeLeaf,
  moveAt,
  optionError,
  rangeFromText,
  removeAt,
  renameAt,
  setNode,
  toBranch,
  toDynamic,
} from './ops.js';

/**
 * 把输入框里没能提交的错误报给编辑器，页面据此禁止保存；输入框移除时撤回。
 * 不然收起编辑区或直接保存时，这些输入会被悄悄丢掉。
 */
function useProblem(report, error) {
  const token = useRef({});
  useEffect(() => report(token.current, error), [error]);
  useEffect(() => () => report(token.current, null), []);
}

/** 编辑区里的一项：标题和控件，手机端标题在上、控件占满宽度。 */
function Field({ label, error, children }) {
  return (
    <div class="sv-field">
      <span class="sv-label">{label}</span>
      <div class="sv-ctl">
        {children}
        {error && <span class="field-error">{error}</span>}
      </div>
    </div>
  );
}

/**
 * 名称输入框（叶的编辑区和枝改名共用）：输入时就地检查，回车或失焦时名称有效且有改动就提交；Esc 或没改动则放弃；
 * 名称有误时留着错误提示，等用户改正或按 Esc。
 */
function NameField({ value, siblings, label, autoFocus = false, report, onCommit, onCancel }) {
  const { pushLayer } = usePanel();
  const [text, setText] = useState(value);
  const input = useRef(null);
  const layer = useRef(null);
  const cancelled = useRef(false);
  const name = text.trim();
  const error = name === value ? null : fieldNameError(name, siblings);
  useProblem(report, error);
  const unlisten = () => {
    layer.current?.();
    layer.current = null;
  };
  useEffect(() => {
    if (autoFocus) {
      input.current.focus();
      input.current.select();
    }
    return unlisten;
  }, []);
  const finish = () => {
    unlisten();
    if (error && !cancelled.current) return;
    if (cancelled.current || name === value) {
      cancelled.current = false;
      setText(value);
      onCancel?.();
      return;
    }
    setText(name);
    onCommit(name);
  };
  return (
    <span class="sv-name">
      <input
        ref={input}
        class={cx('input', error && 'is-invalid')}
        type="text"
        value={text}
        aria-label={label}
        aria-invalid={error ? 'true' : undefined}
        onInput={event => setText(event.currentTarget.value)}
        onFocus={() => {
          // 输入时 Esc 只放弃这次改名，不关面板
          layer.current ??= pushLayer(() => {
            cancelled.current = true;
            input.current.blur();
          });
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault();
          if (!error) event.currentTarget.blur();
        }}
        onBlur={finish}
      />
      {error && <span class="field-error">{error}</span>}
    </span>
  );
}

/** 整数、数值的范围：最小、最大成对填写；没填完时先不报错，离开输入框后再提示。 */
function RangeField({ leaf, set, report }) {
  const [texts, setTexts] = useState({ min: String(leaf.min ?? ''), max: String(leaf.max ?? '') });
  const [active, setActive] = useState(false);
  const result = rangeFromText(leaf.type, texts.min, texts.max);
  const error = result.ok || (result.pending && active) ? null : result.error;
  useProblem(report, result.ok ? null : `范围：${result.error}`);
  const change = key => event => {
    const next = { ...texts, [key]: event.currentTarget.value };
    setTexts(next);
    const parsed = rangeFromText(leaf.type, next.min, next.max);
    if (parsed.ok && (parsed.min !== leaf.min || parsed.max !== leaf.max)) set(makeLeaf(leaf.type, parsed));
  };
  const box = (key, label) => (
    <input
      class={cx('input', error && 'is-invalid')}
      type="text"
      value={texts[key]}
      placeholder={label}
      aria-label={label}
      onInput={change(key)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    />
  );
  return (
    <Field label="范围" error={error}>
      <span class="sv-pair">
        {box('min', '最小')}
        <span class="sv-dash" aria-hidden="true">
          –
        </span>
        {box('max', '最大')}
      </span>
    </Field>
  );
}

/** 文字的最多字数、文字列表的最多项数；空为不限。 */
function LimitField({ leaf, set, report }) {
  const current = leaf.maxLength ?? leaf.maxItems;
  const [text, setText] = useState(current === undefined ? '' : String(current));
  const label = leaf.type === 'str' ? '最多字数' : '最多项数';
  const result = limitFromText(text);
  useProblem(report, result.ok ? null : `${label}：${result.error}`);
  return (
    <Field label={label} error={result.ok ? null : result.error}>
      <input
        class={cx('input sv-limit', !result.ok && 'is-invalid')}
        type="text"
        inputMode="numeric"
        value={text}
        placeholder="不限"
        aria-label={label}
        onInput={event => {
          const value = event.currentTarget.value;
          setText(value);
          const parsed = limitFromText(value);
          if (parsed.ok && parsed.limit !== current) set(makeLeaf(leaf.type, { limit: parsed.limit }));
        }}
      />
    </Field>
  );
}

/** 选项：标签式，第一项兼作新成员的缺省值并标出“默认”；点其他选项可设为第一项，至少留一项。 */
function OptionsField({ leaf, set, report }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  useProblem(report, error);
  const { options } = leaf;
  const commit = next => set(makeLeaf('enum', { options: next }));
  const add = value => {
    const name = value.trim();
    const problem = name === '' ? null : optionError(name, options);
    setError(problem);
    if (name === '' || problem) return;
    commit([...options, name]);
    setText('');
  };
  return (
    <Field label="选项" error={error}>
      <div class="sv-opts">
        {options.map((option, index) => (
          <span class="sv-opt" key={option}>
            {index === 0 ? (
              <span class="sv-opt-name is-first" title={option}>
                <span class="sv-default">默认</span>
                <span class="sv-opt-text">{option}</span>
              </span>
            ) : (
              <button type="button" class="sv-opt-name" title={`设为第一项：${option}`} aria-label={`设 ${option} 为第一项`} onClick={() => commit([option, ...options.filter(other => other !== option)])}>
                <span class="sv-opt-text">{option}</span>
              </button>
            )}
            <button type="button" class="sv-opt-x" aria-label={`移除 ${option}`} disabled={options.length === 1} onClick={() => commit(options.filter(other => other !== option))}>
              <Icon name="x" size={12} />
            </button>
          </span>
        ))}
        <input
          class={cx('sv-opt-add', error && 'is-invalid')}
          type="text"
          placeholder="添加"
          aria-label="添加选项"
          value={text}
          onInput={event => {
            setText(event.currentTarget.value);
            setError(null);
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            add(event.currentTarget.value);
          }}
          onBlur={event => add(event.currentTarget.value)}
        />
      </div>
    </Field>
  );
}

const CONSTRAINTS = { int: RangeField, num: RangeField, str: LimitField, 'str[]': LimitField, enum: OptionsField };

/** 叶的编辑区：名称（动态枝的成员结构没有名称）、类型、随类型变化的约束。 */
function LeafEditor({ node, path, place, fresh, ctx }) {
  const set = next => ctx.change(setNode(ctx.root, path, next));
  const Constraint = CONSTRAINTS[node.type];
  useEffect(() => {
    if (fresh) ctx.setFresh(null);
  }, []);
  return (
    <div class="sv-edit">
      {place && (
        <Field label="名称">
          <NameField
            value={path.at(-1)}
            siblings={place.siblings}
            label="名称"
            autoFocus={fresh}
            report={ctx.report}
            onCommit={name => {
              place.onRenamed(name);
              ctx.restructure(renameAt(ctx.root, path, name), pointer([...path.slice(0, -1), name]));
            }}
          />
        </Field>
      )}
      <Field label="类型">
        <Dropdown label="类型" options={LEAF_TYPES} value={node.type} onChange={type => set(changeLeafType(node, type))} />
      </Field>
      {/* 换类型时重新挂载：输入框里没提交的文字不带到新类型 */}
      {Constraint && <Constraint key={node.type} leaf={node} set={set} report={ctx.report} />}
    </div>
  );
}

/** 字段的 ⋯ 菜单：改名（枝）、上移、下移、枝与动态枝互转、删除。place 为空是根或动态枝的成员结构，只能互转。 */
function FieldMenu({ name, node, path, place, onRename, ctx }) {
  const remove = async () => {
    const message = { title: `删除“${name}”？`, body: '其中的所有字段也会一起删除。', confirmLabel: '删除', danger: true };
    if (node.kind !== 'leaf' && !(await ctx.confirm(message))) return;
    ctx.restructure(removeAt(ctx.root, path));
  };
  const convert = node.kind === 'dynamic' ? { label: '改为普通枝', change: toBranch } : { label: '改为动态枝', change: toDynamic };
  const items = [
    ...(onRename ? [{ label: '改名', icon: 'edit', onSelect: onRename }] : []),
    ...(place
      ? [
          { label: '上移', icon: 'chevUp', disabled: !canMove(ctx.root, path, -1), onSelect: () => ctx.change(moveAt(ctx.root, path, -1)) },
          { label: '下移', icon: 'chev', disabled: !canMove(ctx.root, path, 1), onSelect: () => ctx.change(moveAt(ctx.root, path, 1)) },
        ]
      : []),
    ...(node.kind === 'leaf' ? [] : [{ label: convert.label, icon: 'layers', onSelect: () => ctx.restructure(convert.change(ctx.root, path)) }]),
    ...(place ? [{ label: '删除', icon: 'trash', danger: true, disabled: !canRemove(ctx.root, path), onSelect: remove }] : []),
  ];
  // 没有可用的操作（如动态枝成员结构里唯一的叶）时不放按钮
  if (items.every(item => item.disabled)) return null;
  return <Menu label={`${name} 的操作`} title={name} items={items} />;
}

/**
 * 一个叶行：点击在下方展开编辑区，同一时间只展开一个。
 * @param {{name: string, node: object, path: string[], place: {siblings: string[], onRenamed: (name: string) => void} | null, ctx: object}} props
 */
function LeafRow({ name, node, path, place, ctx }) {
  const key = pointer(path);
  const open = ctx.open === key;
  return (
    <div class={cx('dv-row sv-leaf', open && 'is-open')}>
      <button type="button" class="sv-line" aria-expanded={String(open)} onClick={() => ctx.setOpen(open ? null : key)}>
        <span class="dv-key">{name}</span>
        <span class="sv-summary">{leafSummary(node)}</span>
      </button>
      {place && <FieldMenu name={name} node={node} path={path} place={place} ctx={ctx} />}
      {open && <LeafEditor node={node} path={path} place={place} fresh={ctx.fresh === key} ctx={ctx} />}
    </div>
  );
}

/** 枝或动态枝：可折叠的分组；动态枝带“动态”标记，组内是成员结构的字段。 */
function Branch({ name, node, path, place, ctx }) {
  const key = pointer(path);
  const rename = place && (() => ctx.setRenaming(key));
  const title =
    ctx.renaming === key ? (
      <NameField
        value={name}
        siblings={place.siblings}
        label={`${name} 的新名称`}
        autoFocus
        report={ctx.report}
        onCommit={next => {
          place.onRenamed(next);
          ctx.restructure(renameAt(ctx.root, path, next));
        }}
        onCancel={() => ctx.setRenaming(null)}
      />
    ) : undefined;
  return (
    <Group
      segments={path}
      label={
        <>
          {name}
          {node.kind === 'dynamic' && <span class="sv-dyn">动态</span>}
        </>
      }
      title={title}
      actions={<FieldMenu name={name} node={node} path={path} place={place} onRename={rename} ctx={ctx} />}
      fold={ctx.fold}
    >
      <Body node={node} path={path} ctx={ctx} />
    </Group>
  );
}

/** 组底部的“添加”：加叶、枝或动态枝。新叶自动展开并聚焦名称，新枝直接进入改名。 */
function AddMenu({ path, ctx }) {
  const add = kind => {
    const added = addChild(ctx.root, path, kind);
    const key = pointer(added.path);
    ctx.restructure(added.root, kind === 'leaf' ? key : null);
    if (kind === 'leaf') ctx.setFresh(key);
    else ctx.setRenaming(key);
  };
  const items = [
    { label: '叶', icon: 'file', onSelect: () => add('leaf') },
    { label: '枝', icon: 'box', onSelect: () => add('branch') },
    { label: '动态枝', icon: 'layers', onSelect: () => add('dynamic') },
  ];
  return (
    <div class={cx('sv-add', path.length === 0 && 'is-root')}>
      <Menu label="添加" text="添加" icon="plus" title="添加" align="left" items={items} />
    </div>
  );
}

/** 动态枝的成员结构：是枝时直接列出它的字段，是叶或动态枝时以“成员”为名单独显示。 */
function Member({ node, path, ctx }) {
  if (node.kind === 'branch') return <Body node={node} path={path} ctx={ctx} />;
  if (node.kind === 'leaf') return <Runs items={[[true, <LeafRow key={MEMBER} name={MEMBER_NAME} node={node} path={path} place={null} ctx={ctx} />]]} />;
  return <Branch name={MEMBER_NAME} node={node} path={path} place={null} ctx={ctx} />;
}

/** 枝的内容：逐项列出子项，底部是“添加”；动态枝的内容是它的成员结构。 */
function Body({ node, path, ctx }) {
  const rows = useRowKeys();
  if (node.kind === 'dynamic') return <Member node={node.item} path={[...path, MEMBER]} ctx={ctx} />;
  const names = Object.keys(node.children);
  const items = names.map(name => {
    const child = node.children[name];
    const key = rows.keyOf(name);
    const props = { name, node: child, path: [...path, name], place: { siblings: names.filter(other => other !== name), onRenamed: next => rows.rename(name, next) }, ctx };
    return child.kind === 'leaf' ? [true, <LeafRow key={key} {...props} />] : [false, <Branch key={key} {...props} />];
  });
  return (
    <>
      <Runs items={items} />
      <AddMenu path={path} ctx={ctx} />
    </>
  );
}

/**
 * 结构的可视编辑。
 * @param {{id: string, schema: object, onChange: (schema: object) => void, onProblem: (error: string | null) => void, disabled: boolean}} props
 *   schema 是 parseStructureText 解析出的结构；每次改动用新结构调用 onChange；
 *   onProblem 收到输入框里尚未提交的第一个错误，没有时为 null
 */
export function StructureEditor({ id, schema, onChange, onProblem, disabled }) {
  const { confirm } = usePanel();
  const problems = useRef(new Map());
  const fold = useCollapsed(`${id}\n结构`);
  const [open, setOpen] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [fresh, setFresh] = useState(null);
  const ctx = {
    root: schema,
    fold,
    open,
    setOpen,
    renaming,
    setRenaming,
    fresh,
    setFresh,
    confirm,
    report: (token, error) => {
      if (error) problems.current.set(token, error);
      else problems.current.delete(token);
      onProblem([...problems.current.values()][0] ?? null);
    },
    // 只改了叶的内容或顺序：路径不变，展开和改名的状态保留
    change: onChange,
    // 路径变了（改名、增删、枝与动态枝互转）：展开的叶改为 openKey，改名的状态清掉
    restructure: (next, openKey = null) => {
      setRenaming(null);
      setOpen(openKey);
      onChange(next);
    },
  };
  return (
    // fieldset 的 disabled 会一并禁用里面的按钮和输入框，保存期间不再接受修改
    <fieldset class="dv sv" disabled={disabled}>
      {schema.kind === 'dynamic' ? <Branch name={id} node={schema} path={[]} place={null} ctx={ctx} /> : <Body node={schema} path={[]} ctx={ctx} />}
    </fieldset>
  );
}
