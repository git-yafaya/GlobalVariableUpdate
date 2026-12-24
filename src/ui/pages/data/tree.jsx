// 数据树：查看视图，以及查看与编辑共用的分组框架。层级靠缩进和左侧细线表达，枝可折叠，折叠状态按 ID 记住。
import { useRef, useState } from 'preact/hooks';
import { Icon } from '../../icons.jsx';
import { cx } from '../../kit.jsx';
import { isPlainObject as isObject } from '../../../core.js';
import { pointer } from './draft.js';

/** 每个 ID 折叠了哪些枝；面板关闭后仍记得，脚本重载时清空。 */
const collapsedById = new Map();

/** 某个 ID 的折叠状态：返回折叠的路径集合和切换函数。 */
export function useCollapsed(id) {
  const [closed, setClosed] = useState(() => collapsedById.get(id) ?? new Set());
  const toggle = path => {
    const next = new Set(closed);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    collapsedById.set(id, next);
    setClosed(next);
  };
  return { closed, toggle };
}

/** 同级各行的 key：改名后沿用原来的行。重新挂载会让正好点在这一行控件上的那次点击落空。 */
export function useRowKeys() {
  const keys = useRef(new Map());
  const count = useRef(0);
  return {
    keyOf: name => {
      if (!keys.current.has(name)) keys.current.set(name, ++count.current);
      return keys.current.get(name);
    },
    rename: (from, to) => {
      keys.current.set(to, keys.current.get(from));
      keys.current.delete(from);
    },
  };
}

/**
 * 可折叠的枝：标题行（名称、成员数、操作）和缩进的子项。
 * @param {{segments: string[], label: any, count?: number | null, change?: string | null, actions?: any, title?: any, fold: {closed: Set<string>, toggle: (path: string) => void}, children: any}} props
 * title 给出时代替折叠按钮中的名称（如改名时的输入框）
 */
export function Group({ segments, label, count = null, change = null, actions, title, fold, children }) {
  const path = pointer(segments);
  const open = !fold.closed.has(path);
  return (
    <div class={cx('dv-group', change && 'is-changed')}>
      <div class="dv-head">
        {title ?? (
          <button type="button" class="dv-toggle" aria-expanded={String(open)} onClick={() => fold.toggle(path)}>
            <Icon name="chev" size={14} class="dv-chev" />
            <span class="dv-label">{label}</span>
            {count !== null && <span class="dv-count num">{count}</span>}
          </button>
        )}
        {actions && <span class="dv-head-acts">{actions}</span>}
      </div>
      {open && <div class="dv-kids">{children}</div>}
    </div>
  );
}

/** 把相邻的叶行包成一组：手机端每组是一张卡片。items 为 [是否为叶, 元素]。 */
export function Runs({ items }) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 0) out.push(<div class="dv-rows" key={`rows-${out.length}`}>{run}</div>);
    run = [];
  };
  for (const [isLeaf, element] of items) {
    if (isLeaf) run.push(element);
    else {
      flush();
      out.push(element);
    }
  }
  flush();
  return out;
}


/** 只读的叶值：数值等宽右对齐，布尔为是/否，数组为标签。 */
function LeafValue({ value }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <span class="faint">—</span>;
    return (
      <span class="dv-tags">
        {value.map((item, index) => (
          <span class="dv-tag" key={index}>
            {typeof item === 'string' ? item : JSON.stringify(item)}
          </span>
        ))}
      </span>
    );
  }
  if (typeof value === 'number') return <span class="num">{value}</span>;
  if (typeof value === 'boolean') return <span>{value ? '是' : '否'}</span>;
  if (value === '') return <span class="faint">—</span>;
  return <span>{typeof value === 'string' ? value : JSON.stringify(value)}</span>;
}

/** 一层对象的各项；node 为对应的结构节点（未挂载的 ID 没有结构，只按数据的形状显示）。 */
function Entries({ value, node, segments, fold }) {
  const items = Object.entries(value).map(([key, child]) => {
    const childNode = node?.kind === 'branch' ? node.children[key] : node?.kind === 'dynamic' ? node.item : undefined;
    const path = [...segments, key];
    if (isObject(child)) {
      const count = childNode?.kind === 'dynamic' ? Object.keys(child).length : null;
      return [
        false,
        <Group key={key} segments={path} label={key} count={count} fold={fold}>
          <Entries value={child} node={childNode} segments={path} fold={fold} />
        </Group>,
      ];
    }
    return [
      true,
      <div class="dv-row" key={key}>
        <span class="dv-key">{key}</span>
        <span class="dv-val">
          <LeafValue value={child} />
        </span>
      </div>,
    ];
  });
  return <Runs items={items} />;
}

/** 查看视图。 */
export function ViewTree({ id, value, schema }) {
  const fold = useCollapsed(id);
  return (
    <div class="dv">
      {isObject(value) ? (
        <Entries value={value} node={schema} segments={[]} fold={fold} />
      ) : (
        <div class="dv-rows">
          <div class="dv-row">
            <span class="dv-val">
              <LeafValue value={value} />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
