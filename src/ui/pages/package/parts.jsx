// 包页各子流程共用的小部件：返回按钮、子流程中的一步、包名标题。
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Button, cx } from '../../kit.jsx';

/** 子流程页头的返回按钮，回到“已安装”。 */
export const BackButton = ({ onClick, disabled = false }) => (
  <Button kind="ghost" icon="chevLeft" onClick={onClick} disabled={disabled}>
    返回
  </Button>
);

/** 子流程中的一步：用户切换步骤时淡入并回到顶部；首次显示不播。 */
export function Step({ step, children }) {
  const ref = useRef(null);
  const last = useRef(step);
  const moved = useRef(false);
  if (last.current !== step) {
    moved.current = true;
    last.current = step;
  }
  useLayoutEffect(() => {
    if (moved.current) ref.current?.closest('.body')?.scrollTo(0, 0);
  }, [step]);
  return (
    <div ref={ref} key={step} class={cx('pk-step', moved.current && 'is-enter')}>
      {children}
    </div>
  );
}

/** 包名与“版本 · 作者”。包内容来自他人，一律作为文本显示。 */
export function PackageHead({ pkg, children }) {
  const meta = [pkg.版本 && `版本 ${pkg.版本}`, pkg.作者].filter(Boolean).join(' · ');
  return (
    <div class="pk-head">
      <div class="pk-head-text">
        <div class="pk-head-name">{pkg.名称}</div>
        {meta && <div class="pk-head-meta">{meta}</div>}
      </div>
      {children}
    </div>
  );
}
