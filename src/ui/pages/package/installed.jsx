// 包页主视图“已安装”：按导入记录列出每个包的世界书和正则，标出已不存在的项；可连同世界书和正则一起删除，或只移除记录。
import { useEffect, useState } from 'preact/hooks';
import { loadInstalled, planRemoval, removePackage, removeRecord } from '../../../package-io.js';
import { locationLabel } from '../../../tavern-io.js';
import { guarded } from '../../../runtime.js';
import { notifier } from '../../../toast.js';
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

/** 删除前的说明：要删什么、留下什么，以及对聊天的影响。 */
function removalBody({ books, regexes, kept }) {
  const lines = [];
  if (books.length > 0) lines.push(`世界书：${books.join('、')}`);
  if (regexes.length > 0) lines.push(`正则：${regexes.map(regex => regex.名称).join('、')}`);
  if (kept.length > 0) lines.push(`保留（之后导入的包也在使用）：${kept.join('、')}`);
  lines.push('', '导入后对它们的修改一并删除，无法恢复。聊天内容和 GVU 数据保留。');
  if (regexes.length > 0) lines.push('隐藏更新块的正则删除后，旧回复中的更新块会显示出来。');
  return lines.join('\n');
}

function PackageCard({ card, deleting, busy, onDelete, onForget }) {
  const { record } = card;
  const meta = [record.版本, record.作者].filter(Boolean).join(' · ');
  return (
    <article class="pk-card">
      <header class="pk-card-head">
        <div class="pk-card-title">
          <span class="pk-card-name">{card.name}</span>
          {meta && <span class="pk-card-meta">{meta}</span>}
        </div>
        <span class="pk-card-time num" role={deleting ? 'status' : undefined}>{deleting ? '正在删除' : formatTime(record.时间)}</span>
        <Menu
          label={`${card.name}的更多操作`}
          title={card.name}
          items={[
            { label: '仅移除记录', icon: 'x', disabled: busy, onSelect: onForget },
            { label: '删除世界书和正则', icon: 'trash', danger: true, disabled: busy, onSelect: onDelete },
          ]}
        />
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

/** @param {{onImport: () => void, onCreate: () => void, onBusy: (on: boolean) => void}} props */
export function InstalledView({ onImport, onCreate, onBusy }) {
  const { confirm, layout } = usePanel();
  const [cards, setCards] = useState(null);
  const [failure, setFailure] = useState(null);
  const [deleting, setDeleting] = useState(null);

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

  const forget = guarded('移除记录', async (name, body = '世界书和正则不会被删除。') => {
    const ok = await confirm({ title: `从记录中移除“${name}”？`, body, confirmLabel: '移除', danger: true });
    if (!ok) return;
    removeRecord(name);
    setCards(list => list.filter(card => card.name !== name));
  });

  const remove = guarded('删除包', async name => {
    const plan = await planRemoval(name);
    if (plan.books.length + plan.regexes.length === 0) {
      await forget(name, plan.kept.length > 0 ? '世界书和正则由之后导入的包使用，不会被删除。' : '世界书和正则均已不存在。');
      return;
    }
    if (!(await confirm({ title: `删除“${name}”？`, body: removalBody(plan), confirmLabel: '删除', danger: true }))) return;
    setDeleting(name);
    onBusy(true);
    try {
      const notices = await removePackage(name, plan);
      notifier.success(`已删除“${name}”`, 'GVU');
      for (const notice of notices) notifier.warning(notice, 'GVU');
    } finally {
      onBusy(false);
      setDeleting(null);
      setCards(await loadInstalled());
    }
  });

  const createButton = (
    <Button icon="plus" disabled={deleting !== null} onClick={onCreate}>
      新建包
    </Button>
  );
  const importButton = (
    <Button kind="primary" icon="in" disabled={deleting !== null} onClick={onImport}>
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
  else content = cards.map(card => (
    <PackageCard
      key={card.name}
      card={card}
      deleting={deleting === card.name}
      busy={deleting !== null}
      onDelete={() => remove(card.name)}
      onForget={() => forget(card.name)}
    />
  ));
  return (
    <Page crumb={['GVU 包']} actions={actions}>
      {content}
    </Page>
  );
}
