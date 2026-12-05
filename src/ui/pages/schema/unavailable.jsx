// 可视编辑读不了条目时的空状态：给出原因，并提供改用源码视图的按钮。
import { Button, Empty } from '../../kit.jsx';

export function Unavailable({ reason, onSource }) {
  return (
    <Empty icon="braces" title={reason}>
      <Button onClick={onSource}>改用源码</Button>
    </Empty>
  );
}
