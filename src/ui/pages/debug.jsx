// 调试页（在设置里打开）：检查结果、警告和错误（含上次载入时的）、最新一楼各更新块的结算情况、已挂载的 ID、环境版本。
// 可复制成一份纯文本报告，便于反馈问题；报告不含回复正文、酒馆设置的内容和 KEY。
import { useEffect, useState } from 'preact/hooks';
import { clearDebugLog, debugEntries, hintFor, logWarn, onDebugLog, previousDebugEntries } from '../../debug-log.js';
import { readEnvironment, runChecks } from '../../health-check.js';
import { isTauriTavern, usesManagedChat } from '../../host.js';
import { notifier } from '../../toast.js';
import { readDebugInfo } from '../../runtime.js';
import { copyText } from '../clipboard.js';
import { Badge, Banner, Button, Empty, Group, Row, Section } from '../kit.jsx';
import { Icon } from '../icons.jsx';
import { Page } from '../panel.jsx';
import { usePanel } from '../context.js';

const UNKNOWN = '未知';
const tauriHost = () => usesManagedChat() ? 'TauriTavern（托管聊天）' : 'TauriTavern';

function readInfo() {
  try {
    return readDebugInfo();
  } catch (error) {
    logWarn('读取调试信息失败', error);
    return { chat: false, error: error.message };
  }
}

const timeOf = time => new Date(time).toLocaleTimeString('zh-CN', { hour12: false });
const dateTimeOf = time => new Date(time).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const levelLabel = level => (level === 'error' ? '错误' : '警告');
const CHECK_LABELS = { ok: '正常', warn: '注意', err: '异常' };
// 认得的错误给出原因和处理办法，不认得的照实显示
const explanationOf = entry => hintFor(entry.reason) ?? entry.reason;
const blockState = block =>
  block.error
    ? '未结算'
    : `执行 ${block.applied} 条${block.rejected.length > 0 ? `，撤销 ${block.rejected.length} 条` : ''}${block.ignored.length > 0 ? `，忽略 ${block.ignored.length} 处` : ''}`;
// 调试页逐行列出的问题：先列被撤销的指令，再列写入值中被忽略的部分
const problemLines = block => [...block.rejected.map(rejectionLine), ...block.ignored.map(reason => `忽略 ${reason}`)];
// 按结构校验的原因已带路径，不再重复
const rejectionLine = ({ path, reason }) => (path && !reason.startsWith(path) ? `${path}：${reason}` : reason);

const entryLines = (entries, time) =>
  entries.length === 0
    ? ['- 无']
    : entries.flatMap(entry => {
        const hint = hintFor(entry.reason);
        return [
          `- [${time(entry.time)}] ${levelLabel(entry.level)}：${entry.message}`,
          ...(hint ? [`    说明：${hint}`] : []),
          ...(entry.detail ? entry.detail.split('\n').map(line => `    ${line}`) : []),
        ];
      });

/** 复制用的纯文本报告：环境、检查结果、ID、最新一楼的结算情况，以及本次和上次的记录。 */
function reportText({ environment, checks, info, entries, previous }) {
  const extensions = environment?.extensions;
  const lines = [
    `GVU ${__GVU_VERSION__} · SillyTavern ${environment?.tavern ?? UNKNOWN} · 酒馆助手 ${environment?.helper ?? UNKNOWN}`,
    ...(isTauriTavern() ? [`运行环境：${tauriHost()}`] : []),
    `浏览器：${environment?.browser ?? UNKNOWN}`,
    `已启用的第三方扩展：${extensions ? extensions.join('、') || '无' : UNKNOWN}`,
    '',
    '检查：',
    ...(checks
      ? checks.flatMap(check => [`- ${check.name}：${CHECK_LABELS[check.state]}${check.text && `（${check.text}）`}`, ...check.lines.map(line => `  ${line}`)])
      : ['- 未检查']),
    '',
  ];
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
  lines.push('', '警告与错误：', ...entryLines(entries, timeOf));
  if (previous.length > 0) lines.push('', '上次载入时的警告与错误：', ...entryLines(previous, dateTimeOf));
  return lines.join('\n');
}

const CheckRows = ({ checks }) => (
  <Group>
    {checks.map(check => (
      <div class="row" key={check.name}>
        <span class="row-label">
          <span>{check.name}</span>
        </span>
        {check.text && <span class="muted num">{check.text}</span>}
        <Badge kind={check.state}>{CHECK_LABELS[check.state]}</Badge>
        {check.lines.length > 0 && (
          <ul class="dbg-lines">
            {check.lines.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    ))}
  </Group>
);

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

/** 新的在前；错误的英文原文和代码位置收在“详情”里。 */
const LogRows = ({ entries, time }) => (
  <Group>
    {entries
      .map((entry, index) => ({ entry, index, explanation: explanationOf(entry) }))
      .reverse()
      .map(({ entry, index, explanation }) => (
        <div class="row" key={index}>
          <Badge kind={entry.level === 'error' ? 'err' : 'warn'}>{levelLabel(entry.level)}</Badge>
          <span class="dbg-msg">{entry.message}</span>
          <span class="muted num dbg-time">{time(entry.time)}</span>
          {explanation && <div class="dbg-lines">{explanation}</div>}
          {entry.detail && entry.detail !== explanation && (
            <details class="dbg-more">
              <summary>
                <Icon name="chev" size={14} />
                详情
              </summary>
              <pre class="dbg-detail mono">{entry.detail}</pre>
            </details>
          )}
        </div>
      ))}
  </Group>
);

export function DebugPage() {
  const { root } = usePanel();
  const [environment, setEnvironment] = useState(null);
  const [checks, setChecks] = useState(null);
  const [checking, setChecking] = useState(false);
  const [info, setInfo] = useState(readInfo);
  const [entries, setEntries] = useState(debugEntries);
  const [previous, setPrevious] = useState(previousDebugEntries);
  useEffect(() => {
    readEnvironment().then(setEnvironment);
    return onDebugLog(() => {
      setEntries(debugEntries());
      setPrevious(previousDebugEntries());
    });
  }, []);

  const check = async () => {
    setChecking(true);
    const latest = await readEnvironment();
    setEnvironment(latest);
    setChecks(await runChecks(latest));
    // 检查会重新扫描世界书，之后再读已挂载的 ID
    setInfo(readInfo());
    setChecking(false);
  };
  const copy = async () => {
    try {
      await copyText(reportText({ environment, checks, info, entries, previous }), root);
      notifier.success('已复制调试报告', 'GVU');
    } catch (error) {
      logWarn('复制调试报告失败', error);
      notifier.error(`复制失败：${error.message}`, 'GVU');
    }
  };

  const actions = (
    <>
      <Button icon="check" disabled={checking} onClick={check}>
        {checking ? '检查中' : '检查'}
      </Button>
      <Button icon="copy" disabled={checking} onClick={copy}>
        复制报告
      </Button>
    </>
  );

  return (
    <Page crumb={['调试']} actions={actions}>
      {checks && (
        <Section title="检查结果">
          <CheckRows checks={checks} />
        </Section>
      )}
      {/* 本次没有记录时不用空状态占位，让上次的记录直接可见 */}
      {(entries.length > 0 || previous.length === 0) && (
        <Section title="警告与错误">
          {entries.length > 0 ? <LogRows entries={entries} time={timeOf} /> : <Empty icon="ok" title="没有警告或错误" />}
        </Section>
      )}
      {previous.length > 0 && (
        <Section title="上次载入时的警告与错误">
          <LogRows entries={previous} time={dateTimeOf} />
        </Section>
      )}
      {entries.length + previous.length > 0 && (
        <div class="dbg-acts">
          <Button kind="ghost" size="sm" onClick={clearDebugLog}>
            清空记录
          </Button>
        </div>
      )}
      {info.chat ? (
        <>
          <Section title={info.floor >= 0 ? `第 ${info.floor} 楼的更新块` : '最新一楼的更新块'}>
            <BlockRows info={info} />
          </Section>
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
        </>
      ) : (
        <Section title="聊天">
          <Empty icon={info.error ? 'warn' : 'db'} title={info.error ? `读取失败：${info.error}` : '当前没有打开的聊天'} />
        </Section>
      )}
      <Section title="环境">
        <Group>
          <Row label="GVU">
            <span class="muted num">{__GVU_VERSION__}</span>
          </Row>
          {isTauriTavern() && <Row label="运行环境"><span>{tauriHost()}</span></Row>}
          <Row label={isTauriTavern() ? 'SillyTavern 前端' : 'SillyTavern'}>
            <span class="muted num">{environment ? environment.tavern ?? UNKNOWN : '…'}</span>
          </Row>
          <Row label="酒馆助手">
            <span class="muted num">{environment ? environment.helper ?? UNKNOWN : '…'}</span>
          </Row>
        </Group>
      </Section>
    </Page>
  );
}
