// 包页：主视图“已安装”，子流程“导入”和“新建包”。负责在三者之间切换、选择或拖入包文件，以及导入和删除期间拦截离开。
import { useRef, useState } from 'preact/hooks';
import { notifier } from '../../toast.js';
import { usePanel } from '../context.js';
import { cx } from '../kit.jsx';
import { ImportFlow } from './package/import.jsx';
import { InstalledView } from './package/installed.jsx';
import { PackFlow } from './package/pack.jsx';

const hasFiles = event => Array.from(event.dataTransfer?.types ?? []).includes('Files');

export function PackagePage() {
  const { layout, setLeaveGuard } = usePanel();
  const [flow, setFlow] = useState({ kind: 'installed' });
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);
  const busy = useRef(false);
  const dragDepth = useRef(0);
  const fileCount = useRef(0);

  const home = () => setFlow({ kind: 'installed' });
  /** 每个文件一个新的导入流程：先选的文件读完时不会盖过后选的。 */
  const openFile = file => {
    if (!busy.current) setFlow({ kind: 'import', file, id: ++fileCount.current });
  };
  const pickFile = () => {
    if (!busy.current) fileInput.current?.click();
  };
  const onBusy = on => {
    busy.current = on;
    setLeaveGuard(
      on
        ? async () => {
            notifier.info('操作尚未完成，请稍候', 'GVU');
            return false;
          }
        : null,
    );
  };

  // 电脑端整页都可以拖入包文件；新建包时不接收，以免丢掉已选的内容
  const acceptsDrop = () => !busy.current && flow.kind !== 'pack';
  const dropHandlers =
    layout === 'desk'
      ? {
          onDragEnter: event => {
            if (!hasFiles(event) || !acceptsDrop()) return;
            dragDepth.current += 1;
            setDragging(true);
          },
          onDragLeave: () => {
            if (dragDepth.current === 0) return;
            dragDepth.current -= 1;
            if (dragDepth.current === 0) setDragging(false);
          },
          onDragOver: event => {
            if (event.dataTransfer) event.dataTransfer.dropEffect = hasFiles(event) && acceptsDrop() ? 'copy' : 'none';
          },
          onDrop: event => {
            dragDepth.current = 0;
            setDragging(false);
            const file = event.dataTransfer?.files?.[0];
            if (file && acceptsDrop()) openFile(file);
          },
        }
      : {};

  let view;
  if (flow.kind === 'import') view = <ImportFlow key={flow.id} file={flow.file} onPick={pickFile} onExit={home} onBusy={onBusy} />;
  else if (flow.kind === 'pack') view = <PackFlow onExit={home} />;
  else view = <InstalledView onImport={pickFile} onCreate={() => setFlow({ kind: 'pack' })} onBusy={onBusy} />;
  return (
    <div class={cx('pk-root', dragging && 'is-drop')} {...dropHandlers}>
      {view}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          // 清空后再次选择同一个文件也会触发
          event.currentTarget.value = '';
          if (file) openFile(file);
        }}
      />
    </div>
  );
}
