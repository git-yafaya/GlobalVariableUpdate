// 面板的公共组件：按钮、开关、分段、下拉、菜单、提示条、空状态、分组卡片。页面只用这些拼界面，样式见 style.js。
import { createPortal } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hostWindow } from '../host.js';
import { usePanel } from './context.js';
import { Icon } from './icons.jsx';

export const cx = (...names) => names.filter(Boolean).join(' ');

export function Button({ kind = '', size = '', icon, children, class: className = '', ...rest }) {
  return (
    <button type="button" class={cx('btn', kind && `is-${kind}`, size && `is-${size}`, className)} {...rest}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

/** 只有图标的按钮；label 同时作为读屏名称和悬停提示。 */
export function IconButton({ icon, label, class: className = '', ...rest }) {
  return (
    <button type="button" class={cx('icon-btn', className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function Switch({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      class="switch"
      aria-checked={checked ? 'true' : 'false'}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

/** 让子元素的位置在首次显示后再带过渡：首次显示不播动画。 */
export function useReadyAfterFirstPaint(trigger) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || !trigger) return undefined;
    const frame = hostWindow.requestAnimationFrame(() => setReady(true));
    return () => hostWindow.cancelAnimationFrame(frame);
  }, [trigger, ready]);
  return ready;
}

/**
 * 量出选中项的位置，给选中背景用；容器尺寸变化时重新量。
 * 同一组里换选中项时背景滑过去（on 保持为真）。选中项离开这一组时背景原地淡出（on 为假，位置不动）；
 * 再回到这一组时换一个 key 重新挂载，在新位置淡入（enter 为真），不从旧位置滑过来。首次显示不淡入。
 */
export function useSlidingPill(containerRef, selector, deps) {
  const [pill, setPill] = useState(null);
  const measured = useRef(false);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const measure = () => {
      const selected = container.querySelector(selector);
      const first = !measured.current;
      measured.current = true;
      setPill(prev => {
        if (!selected) return prev && { ...prev, on: false };
        const place = { x: selected.offsetLeft, y: selected.offsetTop, w: selected.offsetWidth, h: selected.offsetHeight, on: true };
        return prev?.on ? { ...prev, ...place } : { ...place, key: (prev?.key ?? 0) + 1, enter: !first };
      });
    };
    measure();
    const observer = new hostWindow.ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, deps);
  return pill;
}

/**
 * 分段控件：同级切换，选中背景滑过去。
 * @param {{options: {value: string, label: string, icon?: string, disabled?: boolean}[], value: string, onChange: (value: string) => void, label: string, size?: 'sm', tabs?: boolean, iconOnly?: boolean}} props
 * tabs 为真时按页签（tablist）呈现，否则按单选组呈现；iconOnly 为真时只显示图标，label 作为读屏名称和悬停提示。
 */
export function Segmented({ options, value, onChange, label, size = '', tabs = false, iconOnly = false, class: className = '' }) {
  const ref = useRef(null);
  const pill = useSlidingPill(ref, '[data-on="true"]', [value, options.map(option => option.label).join('\n')]);
  const ready = useReadyAfterFirstPaint(pill);
  const move = (event, step) => {
    const enabled = options.filter(option => !option.disabled);
    const index = enabled.findIndex(option => option.value === value);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    onChange(next.value);
    hostWindow.requestAnimationFrame(() => ref.current?.querySelector('[data-on="true"]')?.focus());
  };
  return (
    <div ref={ref} class={cx('seg', size && `is-${size}`, iconOnly && 'is-icons', ready && 'is-ready', className)} role={tabs ? 'tablist' : 'radiogroup'} aria-label={label}>
      {pill?.on && <span class="seg-pill" style={{ width: `${pill.w}px`, transform: `translateX(${pill.x}px)` }} />}
      {options.map(option => {
        const on = option.value === value;
        return (
          <button
            type="button"
            key={option.value}
            role={tabs ? 'tab' : 'radio'}
            aria-selected={tabs ? String(on) : undefined}
            aria-checked={tabs ? undefined : String(on)}
            data-on={String(on)}
            tabIndex={on ? 0 : -1}
            aria-label={iconOnly ? option.label : undefined}
            title={iconOnly ? option.label : undefined}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={event => {
              if (event.key === 'ArrowRight') move(event, 1);
              else if (event.key === 'ArrowLeft') move(event, -1);
            }}
          >
            {option.icon && <Icon name={option.icon} size={iconOnly ? 17 : 15} />}
            {!iconOnly && option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 浮层打开期间：Esc 先关它，点到浮层外面也关。
 * @param {object | object[]} insideRefs 算作浮层内部的元素；渲染到别处的底部菜单要一并传入
 */
function usePopover(open, insideRefs, close) {
  const { pushLayer, root } = usePanel();
  useEffect(() => {
    if (!open) return undefined;
    const pop = pushLayer(close);
    const onPointerDown = event => {
      const path = event.composedPath();
      if (![insideRefs].flat().some(ref => ref.current && path.includes(ref.current))) close();
    };
    root.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      pop();
      root.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);
}

/**
 * 弹出的列表在内容区里放不下、上方空间更大时改为向上展开：内容区会裁掉超出的部分，底栏也会盖住它。
 * 不在内容区里（如工具条）时总是向下。
 */
function useOpensUp(open, anchor, pop) {
  const [up, setUp] = useState(false);
  useLayoutEffect(() => {
    if (!open || !pop.current) {
      setUp(false);
      return;
    }
    const frame = anchor.current.closest('.body')?.getBoundingClientRect();
    if (!frame) return;
    const button = anchor.current.getBoundingClientRect();
    setUp(pop.current.getBoundingClientRect().bottom > frame.bottom && button.top - frame.top > frame.bottom - button.bottom);
  }, [open]);
  return up;
}

/** 在列表里按方向键移动高亮项，回车选中。 */
function useListKeys(count, onPick) {
  const [active, setActive] = useState(-1);
  const onKeyDown = event => {
    if (count === 0) return;
    const keys = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in keys) {
      event.preventDefault();
      setActive(index => (index + keys[event.key] + count) % count);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : count - 1);
    } else if ((event.key === 'Enter' || event.key === ' ') && active >= 0) {
      event.preventDefault();
      onPick(active);
    }
  };
  return { active, setActive, onKeyDown };
}

/**
 * 自绘下拉：按钮 + 下方展开的列表，跟主题变色，Esc 和点外面收起。
 * @param {{value: string | null, options: {value: string, label: string, hint?: string}[], onChange: (value: string) => void, label: string, placeholder?: string, align?: 'right', disabled?: boolean}} props
 */
export function Dropdown({ value, options, onChange, label, placeholder = '请选择', align, disabled = false, class: className = '' }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const pop = useRef(null);
  const up = useOpensUp(open, root, pop);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  usePopover(open, root, close);
  const pick = index => {
    onChange(options[index].value);
    close();
  };
  const keys = useListKeys(options.length, pick);
  useEffect(() => {
    if (open) keys.setActive(Math.max(0, options.findIndex(option => option.value === value)));
  }, [open]);
  const current = options.find(option => option.value === value);
  return (
    <div ref={root} class={cx('dd', open && 'is-open', className)}>
      <button
        ref={button}
        type="button"
        class="dd-btn"
        aria-haspopup="listbox"
        aria-expanded={String(open)}
        aria-label={label}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        onKeyDown={event => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
          } else if (open) keys.onKeyDown(event);
        }}
      >
        <span class={cx('label', !current && 'faint')}>{current ? current.label : placeholder}</span>
        <Icon name="chev" size={15} />
      </button>
      {open && (
        <div ref={pop} class={cx('pop', align === 'right' && 'is-right', up && 'is-up')} role="listbox" aria-label={label}>
          {options.map((option, index) => (
            <button
              type="button"
              key={option.value}
              role="option"
              class={cx('pop-item', index === keys.active && 'is-active')}
              aria-selected={String(option.value === value)}
              onMouseEnter={() => keys.setActive(index)}
              onClick={() => pick(index)}
            >
              <span>{option.label}</span>
              {option.hint && <span class="hint">{option.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 操作菜单（默认是 ⋯ 图标按钮）：电脑端和手机端工具条里的在按钮下方弹出，手机端内容区里的从底部弹出。text 给出时触发按钮改为带文字的小按钮。
 * @param {{label: string, icon?: string, text?: string, title?: string, items: ({label: string, icon?: string, onSelect: () => void, danger?: boolean, disabled?: boolean, hint?: string} | '-')[]}} props
 */
export function Menu({ label, icon = 'more', text, title, items, align = 'right' }) {
  const panel = usePanel();
  const { layout } = panel;
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const sheet = useRef(null);
  const button = useRef(null);
  const pop = useRef(null);
  // 手机端工具条在顶部：从按钮下方弹出，手指不用再移到屏幕底部
  const sheetMode = layout === 'phone' && !root.current?.closest('.toolbar');
  const up = useOpensUp(open && !sheetMode, root, pop);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  usePopover(open, [root, sheet], close);
  const actions = items.filter(item => item !== '-' && !item.disabled);
  const pick = item => {
    close();
    item.onSelect();
  };
  const keys = useListKeys(actions.length, index => pick(actions[index]));
  useEffect(() => {
    if (open && layout === 'desk') keys.setActive(0);
  }, [open]);
  const list = items.map((item, index) => {
    if (item === '-') return <div class="pop-sep" key={`sep${index}`} role="separator" />;
    const actionIndex = actions.indexOf(item);
    return (
      <button
        type="button"
        key={item.label}
        role="menuitem"
        class={cx('pop-item', item.danger && 'is-danger', actionIndex >= 0 && actionIndex === keys.active && 'is-active')}
        disabled={item.disabled}
        onMouseEnter={() => keys.setActive(actionIndex)}
        onClick={() => pick(item)}
      >
        {item.icon && <Icon name={item.icon} size={15} />}
        <span>{item.label}</span>
        {item.hint && <span class="hint">{item.hint}</span>}
      </button>
    );
  });
  return (
    <div ref={root} class="dd">
      <button
        ref={button}
        type="button"
        class={text ? 'btn is-ghost is-sm' : 'icon-btn'}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={String(open)}
        onClick={() => setOpen(!open)}
        onKeyDown={event => open && keys.onKeyDown(event)}
      >
        <Icon name={icon} size={text ? 15 : undefined} />
        {text && <span class="menu-text">{text}</span>}
      </button>
      {open && !sheetMode && (
        <div ref={pop} class={cx('pop', align === 'right' && 'is-right', up && 'is-up')} role="menu" aria-label={label} style={{ minWidth: '220px' }}>
          {list}
        </div>
      )}
      {/* 底部菜单铺满整个面板，渲染到面板根上：留在按钮旁会被按钮所在的小容器框住 */}
      {open &&
        sheetMode &&
        createPortal(
          <div class="sheet-bg" onClick={event => event.target === event.currentTarget && close()}>
            <div ref={sheet} class="sheet" role="menu" aria-label={label}>
              {title && <div class="sheet-title">{title}</div>}
              {list}
            </div>
          </div>,
          panel.root.querySelector('.gvu'),
        )}
    </div>
  );
}

const BANNER_ICONS = { warn: 'warn', err: 'error', ok: 'ok', info: 'info' };

/** 页内提示条：结果、警告和错误。kind 为 warn、err、ok、info。 */
export function Banner({ kind = 'info', children, actions }) {
  return (
    <div class={`banner is-${kind}`} role={kind === 'err' || kind === 'warn' ? 'alert' : 'status'}>
      <Icon name={BANNER_ICONS[kind]} />
      <div class="text">
        {children}
        {actions && <div class="acts">{actions}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon = 'db', title, children }) {
  return (
    <div class="empty">
      <Icon name={icon} size={28} />
      <div>{title}</div>
      {children && <div class="acts">{children}</div>}
    </div>
  );
}

export const Badge = ({ kind = '', children }) => <span class={cx('badge', kind && `is-${kind}`)}>{children}</span>;

export function Section({ title, hint, children }) {
  return (
    <section class="section">
      {title && (
        <h3 class="section-title">
          {title}
          {hint && <span class="hint">{hint}</span>}
        </h3>
      )}
      {children}
    </section>
  );
}

export const Group = ({ children }) => <div class="group">{children}</div>;

/** wide 用于输入框：电脑端固定宽度靠右，手机端在标签下方占满一行。 */
export function Row({ label, hint, wide = false, children }) {
  return (
    <div class={cx('row', wide && 'is-wide')}>
      <span class="row-label">
        <span>{label}</span>
        {hint && <span class="hint">{hint}</span>}
      </span>
      {children && <span class="row-ctl">{children}</span>}
    </div>
  );
}

export function SearchField({ value, onInput, placeholder = '搜索', label }) {
  return (
    <label class="search">
      <Icon name="search" size={15} />
      <input class="input" type="search" value={value} placeholder={placeholder} aria-label={label ?? placeholder} onInput={event => onInput(event.currentTarget.value)} />
    </label>
  );
}

export const Spinner = ({ label = '正在加载' }) => <span class="spinner" role="status" aria-label={label} />;

// 加载短于这个时长时不显示加载状态，免得一闪而过
const LOADING_DELAY_MS = 200;

/** active 持续一小段时间后才为真：加载很快时不必显示加载状态。 */
export function useDelayed(active) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!active) return undefined;
    const timer = setTimeout(() => setLate(true), LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [active]);
  return active && late;
}

/** 加载占位：几行灰条，代替白屏。加载很快时不出现。 */
export function Skeleton({ rows = 4 }) {
  if (!useDelayed(true)) return null;
  return (
    <div aria-hidden="true" style={{ display: 'grid', gap: '14px', padding: '6px 2px' }}>
      {Array.from({ length: rows }, (_, index) => (
        <div class="skel" key={index} style={{ width: `${88 - ((index * 17) % 40)}%` }} />
      ))}
    </div>
  );
}
