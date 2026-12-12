// 调试页（在设置里打开）：环境版本、已挂载的 ID、最新一楼各更新块的结算情况、本次载入以来的警告和错误。
// 可复制成一份纯文本报告，便于反馈问题；报告不含回复正文。
import { useEffect, useState } from 'preact/hooks';
import { clearDebugLog, debugEntries, logWarn, onDebugLog } from '../../debug-log.js';
import { hostDocument, hostWindow, isTauriTavern, usesManagedChat } from '../../host.js';
import { notifier } from '../../toast.js';
import { readDebugInfo } from '../../runtime.js';
import { Badge, Banner, Button, Empty, Group, Row, Section } from '../kit.jsx';
import { Page } from '../panel.jsx';
import { usePanel } from '../context.js';

const UNKNOWN = '未知';
const tauriHost = () => usesManagedChat() ? 'TauriTavern（托管聊天）' : 'TauriTavern';

/** 酒馆和酒馆助手的版本：酒馆助手的 getTavernVersion、getTavernHelperVersion；接口不存在或出错时为“未知”。 */
async function hostVersions() {
  const read = async getter => {
    try {
      return (await getter?.()) || UNKNOWN;
    } catch (error) {
      logWarn('读取版本失败', error);
      return UNKNOWN;
    }
  };
  const [tavern, helper] = await Promise.all([read(globalThis.getTavernVersion), read(globalThis.getTavernHelperVersion)]);
  return { tavern, helper };
}

function readInfo() {
  try {
    return readDebugInfo();
  } catch (error) {
    logWarn('读取调试信息失败', error);
    return { chat: false, error: error.message };
  }
}

const timeOf = time => new Date(time).toLocaleTimeString('zh-CN', { hour12: false });
const levelLabel = level => (level === 'error' ? '错误' : '警告');
const blockState = block =>
  block.error
    ? '未结算'
    : `执行 ${block.applied} 条${block.rejected.length > 0 ? `，撤销 ${block.rejected.length} 条` : ''}${block.ignored.length > 0 ? `，忽略 ${block.ignored.length} 处` : ''}`;
// 调试页逐行列出的问题：先列被撤销的指令，再列写入值中被忽略的部分
const problemLines = block => [...block.rejected.map(rejectionLine), ...block.ignored.map(reason => `忽略 ${reason}`)];
// 按结构校验的原因已带路径，不再重复
const rejectionLine = ({ path, reason }) => (path && !reason.startsWith(path) ? `${path}：${reason}` : reason);

/** 复制用的纯文本报告：版本、ID、最新一楼的结算情况和记录。 */
function reportText(versions, info, entries) {
  const lines = [`GVU ${__GVU_VERSION__} · SillyTavern ${versions?.tavern ?? UNKNOWN} · 酒馆助手 ${versions?.helper ?? UNKNOWN}`, ''];
  if (isTauriTavern()) lines.splice(1, 0, `运行环境：${tauriHost()}`);
  if (!info.chat) lines.push(info.error ? `读取失败：${info.error}` : '当前没有打开的聊天');
  else {
    lines.push('已挂载的 ID：', ...(info.ids.length > 0 ? info.ids.map(({ id, worldbook }) => `- ${id}（${worldbook}）`) : ['- 无']));
    if (info.problems.length > 0) lines.push('', '结构问题：', ...info.problems.map(problem => `- ${problem}`));
    lines.push('', info.floor >= 0 ? `第 ${info.floor} 楼的更新块：` : '还没有 AI 回复');
    if (info.floor >= 0 && info.blocks.length === 0) lines.push('- 无');
    for (const block of info.blocks) {
      lines.push(`- ${block.id}：${blockState(block)}`);
      if (block.error) lines.push(`  ${block.error}`);
      lines.push(...problemLines(block).map(line => `  ${line}`));
    }
  }
  lines.push('', '警告与错误：');
  if (entries.length === 0) lines.push('- 无');
  for (const entry of entries) {
    lines.push(`- [${timeOf(entry.time)}] ${levelLabel(entry.level)}：${entry.message}`);
    if (entry.detail) lines.push(...entry.detail.split('\n').map(line => `    ${line}`));
  }
  return lines.join('\n');
}

/** 选中文本再复制。放进面板里：焦点不离开面板，面板的焦点约束不会把它拉回去。 */
function copyBySelection(text, container) {
  const area = hostDocument.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position: absolute; left: -9999px; opacity: 0;';
  container.append(area);
  area.focus();
  area.select();
  const copied = hostDocument.execCommand('copy');
  area.remove();
  return copied;
}

/** 写入剪贴板。非安全来源（如局域网 http 访问）没有剪贴板接口，页面没有焦点时接口也会拒绝：这些情况改用选中文本再复制。 */
async function copyText(text, container) {
  try {
    await hostWindow.navigator.clipboard.writeText(text);
  } catch (error) {
    if (copyBySelection(text, container)) return;
    throw new Error('浏览器不允许复制', { cause: error });
  }
}

function BlockRows({ info }) {
  if (info.floor < 0) return <Empty icon="file" title="还没有 AI 回复" />;
  if (info.blocks.length === 0) return <Empty icon="file" title="这一楼没有 GVU 更新块" />;
  return (
    <Group>
      {info.blocks.map((block, index) => (
        <div class="row" key={index}>
          <span class="row-label">
            <span class="mono">{block.id}</span>
          </span>
          <Badge kind={block.error ? 'err' : problemLines(block).length > 0 ? 'warn' : 'ok'}>{blockState(block)}</Badge>
          {(block.error || problemLines(block).length > 0) && (
            <ul class="dbg-lines">
              {block.error ? <li>{block.error}</li> : problemLines(block).map((line, index) => <li key={index}>{line}</li>)}
            </ul>
          )}
        </div>
      ))}
    </Group>
  );
}

function LogRows({ entries }) {
  if (entries.length === 0) return <Empty icon="ok" title="没有警告或错误" />;
  return (
    <>
      <Group>
        {entries
          .map((entry, index) => ({ entry, index }))
          .reverse()
          .map(({ entry, index }) => (
            <div class="row" key={index}>
              <Badge kind={entry.level === 'error' ? 'err' : 'warn'}>{levelLabel(entry.level)}</Badge>
              <span class="dbg-msg">{entry.message}</span>
              <span class="muted num dbg-time">{timeOf(entry.time)}</span>
              {entry.detail && <pre class="dbg-detail mono">{entry.detail}</pre>}
            </div>
          ))}
      </Group>
      <div class="dbg-acts">
        <Button kind="ghost" size="sm" onClick={clearDebugLog}>
          清空
        </Button>
      </div>
    </>
  );
}

export function DebugPage() {
  const { root } = usePanel();
  const [versions, setVersions] = useState(null);
  const [info, setInfo] = useState(readInfo);
  const [entries, setEntries] = useState(debugEntries);
  useEffect(() => {
    hostVersions().then(setVersions);
    return onDebugLog(() => setEntries(debugEntries()));
  }, []);

  const copy = async () => {
    try {
      await copyText(reportText(versions, info, entries), root.querySelector('.gvu'));
      notifier?.success('已复制调试报告', 'GVU');
    } catch (error) {
      logWarn('复制调试报告失败', error);
      notifier?.error(`复制失败：${error.message}`, 'GVU');
    }
  };

  const actions = (
    <>
      <Button kind="ghost" icon="refresh" onClick={() => setInfo(readInfo())}>
        刷新
      </Button>
      <Button icon="copy" onClick={copy}>
        复制报告
      </Button>
    </>
  );

  return (
    <Page crumb={['调试']} actions={actions}>
      <Section title="环境">
        <Group>
          <Row label="GVU">
            <span class="muted num">{__GVU_VERSION__}</span>
          </Row>
          {isTauriTavern() && <Row label="运行环境"><span>{tauriHost()}</span></Row>}
          <Row label={isTauriTavern() ? 'SillyTavern 前端' : 'SillyTavern'}>
            <span class="muted num">{versions?.tavern ?? '…'}</span>
          </Row>
          <Row label="酒馆助手">
            <span class="muted num">{versions?.helper ?? '…'}</span>
          </Row>
        </Group>
      </Section>
      {info.chat ? (
        <>
          <Section title="已挂载的 ID">
            {info.ids.length > 0 ? (
              <Group>
                {info.ids.map(({ id, worldbook }) => (
                  <Row key={id} label={<span class="mono">{id}</span>}>
                    <span class="muted">{worldbook}</span>
                  </Row>
                ))}
              </Group>
            ) : (
              <Empty icon="book" title={info.ready ? '当前聊天没有挂载 GVU 世界书' : '世界书尚未读取完成'} />
            )}
            {info.problems.map(problem => (
              <Banner kind="warn" key={problem}>
                {problem}
              </Banner>
            ))}
          </Section>
          <Section title={info.floor >= 0 ? `第 ${info.floor} 楼的更新块` : '最新一楼的更新块'}>
            <BlockRows info={info} />
          </Section>
        </>
      ) : (
        <Section title="聊天">
          <Empty icon={info.error ? 'warn' : 'db'} title={info.error ? `读取失败：${info.error}` : '当前没有打开的聊天'} />
        </Section>
      )}
      <Section title="警告与错误">
        <LogRows entries={entries} />
      </Section>
    </Page>
  );
}
