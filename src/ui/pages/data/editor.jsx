// 编辑视图：按结构生成控件。固定枝分组，动态枝成员可新增、改名、删除；改过的字段左侧有主题色细条，可单独还原，错误就地显示。
import { useEffect, useRef, useState } from 'preact/hooks';
import { usePanel } from '../../context.js';
import { Icon } from '../../icons.jsx';
import { Button, Dropdown, IconButton, Menu, Segmented, Switch, cx } from '../../kit.jsx';
import {
  addMember,
  changeAt,
  clamp,
  limitText,
  memberNameError,
  newMember,
  parseNumber,
  pointer,
  removeMember,
  renameMember,
  revertLeaf,
  setValue,
  stepValue,
  valueAt,
} from './draft.js';
import { Group, Runs, useCollapsed, useRowKeys } from './tree.jsx';

// 枚举选项不多且都短时用分段控件，否则用下拉
const SEGMENTED_MAX_OPTIONS = 4;
const SEGMENTED_MAX_CHARS = 12;
// 字数上限超过这个值、或已有内容较长时用多行输入
const LONG_TEXT = 40;

/**
 * @typedef {object} EditContext
 * @property {object} schema 结构
 * @property {object} loaded 打开时的数据（还原和比较的依据）
 * @property {object} defaults 作者的初始变量，新增成员时取预置值
 * @property {import('./draft.js').Draft} draft
 * @property {(change: (draft: import('./draft.js').Draft) => import('./draft.js').Draft) => void} update
 * @property {Record<string, string>} errors 草稿中不合法的叶
 * @property {boolean} disabled
 * @property {{closed: Set<string>, toggle: (path: string) => void}} fold
 */

/** 约束提示（见 limitText）：电脑端放在控件旁，手机端放在标题下方；超出时标红。 */
const Limit = ({ info }) => info && <span class={cx('dv-limit num', info.over && 'is-over')}>{info.text}</span>;

/** 数字框：可输入、两侧步进，失焦时越界取边界；输入的不是数字时原样记下，由校验报错。 */
function NumberField({ leaf, value, onChange, label, disabled, invalid, limit }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);
  const current = typeof value === 'number' ? value : clamp(leaf, 0);
  const step = direction => {
    const next = stepValue(leaf, current, direction);
    setText(String(next));
    onChange(next);
  };
  const nonNegative = leaf.min !== undefined && leaf.min >= 0;
  return (
    <span class="dv-numfield">
      <button type="button" class="dv-step" aria-label={`${label}减少`} disabled={disabled || (leaf.min !== undefined && current <= leaf.min)} onClick={() => step(-1)}>
        <Icon name="minus" size={14} />
      </button>
      <input
        class={cx('input dv-num', invalid && 'is-invalid')}
        type="text"
        inputMode={nonNegative ? (leaf.type === 'int' ? 'numeric' : 'decimal') : undefined}
        value={text}
        aria-label={label}
        aria-invalid={invalid ? 'true' : undefined}
        disabled={disabled}
        onFocus={() => {
          focused.current = true;
        }}
        onInput={event => {
          const raw = event.currentTarget.value;
          setText(raw);
          const number = parseNumber(raw);
          onChange(number === null ? raw : number);
        }}
        onBlur={event => {
          focused.current = false;
          const number = parseNumber(event.currentTarget.value);
          if (number === null) return;
          const bounded = clamp(leaf, number);
          setText(String(bounded));
          if (bounded !== number) onChange(bounded);
        }}
      />
      <button type="button" class="dv-step" aria-label={`${label}增加`} disabled={disabled || (leaf.max !== undefined && current >= leaf.max)} onClick={() => step(1)}>
        <Icon name="plus" size={14} />
      </button>
      <Limit info={limit} />
    </span>
  );
}

/** 文字：单行，字数上限较大或内容较长时多行；有上限时显示字数。 */
function TextField({ leaf, value, onChange, label, disabled, limit }) {
  // 只在显示时决定一次：输入中途换控件会丢失焦点
  const [long] = useState(() => (leaf.maxLength ?? 0) > LONG_TEXT || value.length > LONG_TEXT || value.includes('\n'));
  const props = { value, 'aria-label': label, disabled, onInput: event => onChange(event.currentTarget.value) };
  return (
    <span class={cx('dv-text', long && 'is-long')}>
      {long ? <textarea class="textarea" rows={3} {...props} /> : <input class="input" type="text" {...props} />}
      <Limit info={limit} />
    </span>
  );
}

/** 字符串数组：标签，可删除，末尾输入后回车添加；到达项数上限时不再显示输入框。 */
function TagsField({ leaf, value, onChange, label, disabled, limit }) {
  const [text, setText] = useState('');
  const full = leaf.maxItems !== undefined && value.length >= leaf.maxItems;
  // 从输入框本身取值：回车或失焦时状态可能还没更新
  const add = event => {
    const item = event.currentTarget.value.trim();
    if (item === '') return;
    onChange([...value, item]);
    setText('');
  };
  return (
    <span class="dv-tags">
      {value.map((item, index) => (
        <span class="dv-tag" key={`${index}:${item}`}>
          {item}
          <button type="button" aria-label={`移除 ${item}`} disabled={disabled} onClick={() => onChange(value.filter((_, position) => position !== index))}>
            <Icon name="x" size={12} />
          </button>
        </span>
      ))}
      {!full && (
        <input
          class="dv-tag-add"
          type="text"
          placeholder="添加"
          aria-label={`添加${label}`}
          value={text}
          disabled={disabled}
          onInput={event => setText(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            add(event);
          }}
          onBlur={add}
        />
      )}
      <Limit info={limit} />
    </span>
  );
}

function EnumField({ leaf, value, onChange, label, disabled }) {
  const options = leaf.options.map(option => ({ value: option, label: option, disabled }));
  if (leaf.options.length <= SEGMENTED_MAX_OPTIONS && leaf.options.join('').length <= SEGMENTED_MAX_CHARS) {
    return <Segmented size="sm" label={label} options={options} value={value} onChange={onChange} />;
  }
  return <Dropdown label={label} options={options} value={value} onChange={onChange} disabled={disabled} />;
}

/** 按叶的类型选控件。 */
function LeafControl({ leaf, ...props }) {
  switch (leaf.type) {
    case 'int':
    case 'num':
      return <NumberField leaf={leaf} {...props} />;
    case 'bool':
      return <Switch checked={props.value} onChange={props.onChange} label={props.label} disabled={props.disabled} />;
    case 'enum':
      return <EnumField leaf={leaf} {...props} />;
    case 'str[]':
      return <TagsField leaf={leaf} {...props} />;
    default:
      return <TextField leaf={leaf} {...props} />;
  }
}

/** 成员名输入框（新增和改名共用）：回车确认，Esc 或清空后离开时取消，名称不合法时就地提示。 */
function NameInput({ initial = '', siblings, label, onDone }) {
  const { pushLayer } = usePanel();
  const [text, setText] = useState(initial);
  const [error, setError] = useState(null);
  const input = useRef(null);
  const done = useRef(false);
  const finish = name => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
    return pushLayer(() => finish(null));
  }, []);
  const submit = () => {
    // 回车确认后输入框随即移除，随后的失焦不再处理
    if (done.current) return;
    const name = input.current.value.trim();
    if (name === '' || name === initial) return finish(null);
    const problem = memberNameError(name, siblings);
    if (problem) setError(problem);
    else finish(name);
  };
  return (
    <span class="dv-name">
      <input
        ref={input}
        class={cx('input', error && 'is-invalid')}
        type="text"
        value={text}
        aria-label={label}
        aria-invalid={error ? 'true' : undefined}
        onInput={event => {
          setText(event.currentTarget.value);
          setError(null);
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.isComposing) return;
          event.preventDefault();
          submit();
        }}
        onBlur={submit}
      />
      {error && <span class="field-error">{error}</span>}
    </span>
  );
}

/** 成员的 ⋯ 菜单：改名、删除。 */
function MemberMenu({ name, onRename, onRemove }) {
  return (
    <Menu
      label={`${name} 的操作`}
      title={name}
      items={[
        { label: '改名', icon: 'edit', onSelect: onRename },
        { label: '删除', icon: 'trash', danger: true, onSelect: onRemove },
      ]}
    />
  );
}

/**
 * 一个叶行。member 给出时它是动态枝的成员（如 { '*': 'int' }），名称处可改名、删除。
 * @param {{label: string, leaf: object, segments: string[], ctx: EditContext, member?: {siblings: string[], onRename: (name: string) => void, onRemove: () => void}}} props
 */
function LeafRow({ label, leaf, segments, ctx, member }) {
  const { layout } = usePanel();
  const [renaming, setRenaming] = useState(false);
  const value = valueAt(ctx.draft.data, segments);
  const change = changeAt(ctx.schema, ctx.loaded, ctx.draft, segments);
  const error = ctx.errors[pointer(segments)];
  const limit = limitText(leaf, value);
  const phone = layout === 'phone';
  // 手机端文字、文字列表、选项的控件占满整行，标题在上；数字成员多出 ⋯，一行放不下，也这样排
  const wide = ['str', 'str[]', 'enum'].includes(leaf.type) || (member && ['int', 'num'].includes(leaf.type));
  const key = renaming ? (
    <NameInput
      initial={label}
      siblings={member.siblings}
      label={`${label} 的新名称`}
      onDone={name => {
        setRenaming(false);
        if (name !== null) member.onRename(name);
      }}
    />
  ) : (
    <span class="dv-title">{label}</span>
  );
  return (
    <div class={cx('dv-row', change && 'is-changed', wide && 'is-wide')}>
      <span class="dv-key">
        {key}
        {phone && <Limit info={limit} />}
      </span>
      <span class="dv-val">
        <LeafControl
          leaf={leaf}
          value={value}
          label={label}
          disabled={ctx.disabled}
          invalid={Boolean(error)}
          limit={phone ? null : limit}
          onChange={next => ctx.update(draft => setValue(draft, segments, next))}
        />
      </span>
      {change === 'changed' && (
        <IconButton icon="undo" label={`还原 ${label}`} class="dv-revert" disabled={ctx.disabled} onClick={() => ctx.update(draft => revertLeaf(ctx.schema, ctx.loaded, draft, segments))} />
      )}
      {member && !renaming && <MemberMenu name={label} onRename={() => setRenaming(true)} onRemove={member.onRemove} />}
      {error && <span class="field-error dv-error">{error}</span>}
    </div>
  );
}

/** 一个枝或成员：固定枝列出子项，动态枝列出成员和“添加”。 */
function NodeGroup({ label, node, segments, ctx, member }) {
  const [renaming, setRenaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const value = valueAt(ctx.draft.data, segments);
  const names = node.kind === 'dynamic' ? Object.keys(value) : [];
  const startAdding = () => {
    const path = pointer(segments);
    if (ctx.fold.closed.has(path)) ctx.fold.toggle(path);
    setAdding(true);
  };
  const title = renaming ? (
    <NameInput
      initial={label}
      siblings={member.siblings}
      label={`${label} 的新名称`}
      onDone={name => {
        setRenaming(false);
        if (name !== null) member.onRename(name);
      }}
    />
  ) : undefined;
  const actions = (
    <>
      {node.kind === 'dynamic' && (
        <Button kind="ghost" size="sm" icon="plus" disabled={ctx.disabled || adding} onClick={startAdding}>
          添加
        </Button>
      )}
      {member && !renaming && <MemberMenu name={label} onRename={() => setRenaming(true)} onRemove={member.onRemove} />}
    </>
  );
  const change = segments.length > 0 ? changeAt(ctx.schema, ctx.loaded, ctx.draft, segments) : null;
  return (
    <Group
      segments={segments}
      label={label}
      count={node.kind === 'dynamic' ? names.length : null}
      change={change === 'new' || change === 'renamed' ? change : null}
      title={title}
      actions={actions}
      fold={ctx.fold}
    >
      <Children node={node} segments={segments} ctx={ctx} />
      {adding && (
        <div class="dv-rows">
          <div class="dv-row">
            <NameInput
              siblings={names}
              label={`${label} 的新成员名称`}
              onDone={name => {
                setAdding(false);
                if (name !== null) ctx.update(draft => addMember(draft, segments, name, newMember(node.item, valueAt(ctx.defaults, segments), name)));
              }}
            />
          </div>
        </div>
      )}
    </Group>
  );
}

/** 一个节点：叶为一行，枝为分组。 */
function Node({ label, node, segments, ctx, member }) {
  if (node.kind === 'leaf') return <LeafRow label={label} leaf={node} segments={segments} ctx={ctx} member={member} />;
  return <NodeGroup label={label} node={node} segments={segments} ctx={ctx} member={member} />;
}

/** 枝的子项，或动态枝的各成员。 */
function Children({ node, segments, ctx }) {
  const rows = useRowKeys();
  if (node.kind === 'branch') {
    const items = Object.entries(node.children).map(([key, child]) => [
      child.kind === 'leaf',
      <Node key={key} label={key} node={child} segments={[...segments, key]} ctx={ctx} />,
    ]);
    return <Runs items={items} />;
  }
  const names = Object.keys(valueAt(ctx.draft.data, segments));
  const items = names.map(name => [
    node.item.kind === 'leaf',
    <Node
      key={rows.keyOf(name)}
      label={name}
      node={node.item}
      segments={[...segments, name]}
      ctx={ctx}
      member={{
        siblings: names.filter(other => other !== name),
        onRename: next => {
          rows.rename(name, next);
          ctx.update(draft => renameMember(draft, segments, name, next));
        },
        onRemove: () => ctx.update(draft => removeMember(draft, segments, name)),
      }}
    />,
  ]);
  return <Runs items={items} />;
}

/**
 * 编辑视图。
 * @param {{id: string, foldKey?: string, schema: object, loaded: object, defaults: object, draft: import('./draft.js').Draft, update: EditContext['update'], errors: Record<string, string>, disabled: boolean}} props
 *   foldKey 是记住折叠状态用的键，默认为 id；别处复用编辑视图时另给一个，免得与变量页互相影响
 */
export function Editor({ id, foldKey = id, ...props }) {
  const fold = useCollapsed(foldKey);
  const ctx = { ...props, fold };
  const { schema } = props;
  return (
    <div class="dv is-edit">
      {schema.kind === 'dynamic' ? <NodeGroup label={id} node={schema} segments={[]} ctx={ctx} /> : <Children node={schema} segments={[]} ctx={ctx} />}
    </div>
  );
}
