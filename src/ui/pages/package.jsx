// 包页（占位，第二阶段并行实现）：已安装的包、导入 GVU 包、新建包。
import { Empty } from '../kit.jsx';
import { Page } from '../panel.jsx';

export function PackagePage() {
  return (
    <Page crumb={['包']}>
      <Empty icon="box" title="包页正在重写" />
    </Page>
  );
}
