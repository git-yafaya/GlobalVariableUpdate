// 包页主视图“已安装”：按导入记录列出每个包的世界书和正则，标出已不存在的项；可从记录中移除。
import { useEffect, useState } from 'preact/hooks';
import { loadInstalled, locationLabel, removeRecord } from '../../../package-io.js';
import { guarded } from '../../../runtime.js';
import { usePanel } from '../../context.js';
import { Icon } from '../../icons.jsx';
import { Banner, Button, Empty, Menu, Skeleton, cx } from '../../kit.jsx';
import { Page } from '../../panel.jsx';

function formatTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** 正则名称：已不存在或未写入的划线，悬停和读屏给出原因。 */
function Chips({ items }) {
  return (
    <div class="pk-chips">
      {items.map((item, index) => {
        const reason = item.written ? '已不存在' : '未写入';
        return (
          <span key={index} class={cx('pk-chip', !item.exists && 'is-gone')} title={item.exists ? undefined : reason}>
            {item.name}
            {!item.exists && <span class="sr">（{reason}）</span>}
          </span>
        );
      })}
    </div>
  );
}

function PackageCard({ card, onRemove }) {
  const { record } = card;
  const meta = [record.版本, record.作者].filter(Boolean).join(' · ');
  return (
    <article class="pk-card">
      <header class="pk-card-head">
        <div class="pk-card-title">
          <span class="pk-card-name">{card.name}</span>
          {meta && <span class="pk-card-meta">{meta}</span>}
        </div>
        <span class="pk-card-time num">{formatTime(record.时间)}</span>
        <Menu label={`${card.name}的更多操作`} title={card.name} items={[{ label: '从记录中移除', icon: 'trash', danger: true, onSelect: onRemove }]} />
      </header>
      <ul class="pk-lines">
        {card.books.map(book => (
          <li class="pk-line" key={book.name}>
            <Icon name="book" />
            <div>
              <span class={cx(!book.exists && 'is-gone')}>{book.name}</span>
              {!book.exists && <span class="pk-gone-tag">已不存在</span>}
              {book.regexes.length > 0 && <Chips items={book.regexes} />}
            </div>
          </li>
        ))}
        {card.others.length > 0 && (
          <li class="pk-line">
            <Icon name="regex" />
            <div>
              <span class="pk-line-label">其他正则</span>
              <Chips items={card.others} />
            </div>
          </li>
        )}
      </ul>
      {record.位置 && <div class="pk-card-foot">正则位置：{locationLabel(record.位置)}</div>}
    </article>
  );
}

/** @param {{onImport: () => void, onCreate: () => void}} props */
export function InstalledView({ onImport, onCreate }) {
  const { confirm, layout } = usePanel();
  const [cards, setCards] = useState(null);
  const [failure, setFailure] = useState(null);

  useEffect(() => {
    let alive = true;
    loadInstalled().then(
      list => alive && setCards(list),
      error => alive && setFailure(error.message),
    );
    return () => {
      alive = false;
    };
  }, []);

  const remove = guarded('移除记录', async name => {
    const ok = await confirm({ title: `从记录中移除“${name}”？`, body: '世界书和正则不会被删除。', confirmLabel: '移除', danger: true });
    if (!ok) return;
    removeRecord(name);
    setCards(list => list.filter(card => card.name !== name));
  });

  const createButton = (
    <Button icon="plus" onClick={onCreate}>
      新建包
    </Button>
  );
  const importButton = (
    <Button kind="primary" icon="in" onClick={onImport}>
      导入
    </Button>
  );
  // 手机端没有包时，两个操作放进空状态，工具条里不再重复
  const emptyOnPhone = layout === 'phone' && cards?.length === 0;
  const actions = emptyOnPhone ? null : (
    <>
      {createButton}
      {importButton}
    </>
  );
  let content;
  if (failure) content = <Banner kind="err">导入记录读取失败：{failure}</Banner>;
  else if (!cards) content = <Skeleton />;
  else if (cards.length === 0) {
    content = (
      <Empty icon="box" title="尚未导入 GVU 包">
        {emptyOnPhone && (
          <>
            {importButton}
            {createButton}
          </>
        )}
      </Empty>
    );
  }
  else content = cards.map(card => <PackageCard key={card.name} card={card} onRemove={() => remove(card.name)} />);
  return (
    <Page crumb={['GVU 包']} actions={actions}>
      {content}
    </Page>
  );
}
