// 数据页（占位，第二阶段并行实现）：查看与修改当前聊天各 ID 的数据，维护操作。
import { Empty } from '../kit.jsx';
import { Page } from '../panel.jsx';

export function DataPage() {
  return (
    <Page crumb={['数据']}>
      <Empty icon="db" title="数据页正在重写" />
    </Page>
  );
}
