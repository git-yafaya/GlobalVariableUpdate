// 导入子流程：读取包文件 → 核对（正则位置、重名时改名或覆盖）→ 写入 → 结果。核对和写入逻辑都在 package-io.js。
import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { regexStage } from '../../../package.js';
import {
  buildPreview,
  carryBookChoices,
  defaultLocation,
  finalBookName,
  finalRegexName,
  hasWrittenRegex,
  importNotes,
  isOverwrite,
  isPlanDone,
  locationKeyOf,
  notAllowedNotice,
  readPackageFile,
  recheckTargets,
  startImport,
  toPlan,
  writePending,
} from '../../../package-io.js';
import { currentLocations } from '../../../tavern-io.js';
import { logWarn } from '../../../debug-log.js';
import { guarded, mountedWorldbooks } from '../../../runtime.js';
import { Icon } from '../../icons.jsx';
import { Badge, Banner, Button, Dropdown, Menu, Section, Segmented, Skeleton, Spinner } from '../../kit.jsx';
import { Page } from '../../panel.jsx';
import { PackageHead, Step } from './parts.jsx';

const CRUMB = ['GVU 包', '导入'];
// 两个“仅影响”选项都未勾选的正则会改写保存的正文，用警示色标出
const REWRITES_TEXT = regexStage({});
const MATCH_HINT_CHARS = 32;
const STATUS_KINDS = { 已写入: 'ok', 未确认: 'warn', 未写入: 'err' };

/** 已写入但没有在全局开启的世界书：GVU 只读全局世界书，导入后由玩家自己开启。 */
function notGlobalBooks(plan) {
  let mounted;
  try {
    mounted = new Set(mountedWorldbooks().map(book => book.name));
  } catch (error) {
    logWarn('读取全局世界书名单失败', error);
    return [];
  }
  return plan.books.filter(item => item.状态 === '已写入' && !mounted.has(item.名称)).map(item => item.名称);
}

const shorten = text => (text.length > MATCH_HINT_CHARS ? `${text.slice(0, MATCH_HINT_CHARS - 1)}…` : text);
const locationSub = location => (!location ? '当前没有' : location.类型 === '全局' ? '所有聊天' : location.目标);

/** “正则放在”：全局、预设、角色三张卡片，当前没有的位置不可选。 */
function LocationCards({ locations, value, onChange, disabled }) {
  return (
    <div class="pk-locs" role="radiogroup" aria-label="正则放在">
      {Object.entries(locations).map(([key, location]) => (
        <button
          type="button"
          key={key}
          role="radio"
          class="pk-loc"
          aria-checked={String(key === value)}
          disabled={disabled || !location}
          onClick={() => key !== value && onChange(key)}
        >
          <span class="pk-loc-name">{key}</span>
          <span class="pk-loc-sub">{locationSub(location)}</span>
        </button>
      ))}
    </div>
  );
}

/** 核对页的一项：名称、说明和右侧操作；原文收在 ⋯ 里，第一次展开时才格式化。 */
function ReviewItem({ icon, name, warn, subs, side, raw }) {
  const [open, setOpen] = useState(false);
  const text = useMemo(() => (open ? JSON.stringify(raw, null, 2) : ''), [open, raw]);
  const shownSubs = subs.filter(Boolean);
  return (
    <div class="pk-item">
      <div class="pk-item-row">
        <Icon name={icon} class="pk-item-icon" />
        <div class="pk-item-text">
          <div class="pk-item-name">
            {warn && <span class="pk-dot" aria-hidden="true" />}
            {name}
          </div>
          {shownSubs.length > 0 && <div class="pk-item-sub">{shownSubs}</div>}
        </div>
        <div class="pk-item-side">
          {side}
          <Menu label={`${name}的更多操作`} title={name} items={[{ label: open ? '收起原文' : '查看原文', icon: 'braces', onSelect: () => setOpen(!open) }]} />
        </div>
      </div>
      {open && <pre class="pk-raw">{text}</pre>}
    </div>
  );
}

const NewMark = () => <span class="pk-new">新建</span>;

function BookItem({ item, regexItems, busy, onChoose }) {
  const overwrite = isOverwrite(item);
  const paired = item.配对.map(original => finalRegexName(regexItems.find(regex => regex.原名 === original)));
  const side = item.existing ? (
    <Segmented
      size="sm"
      label={`${item.原名}：改名或覆盖`}
      options={[
        { value: 'rename', label: '改名', disabled: busy || !item.rename },
        { value: 'overwrite', label: '覆盖', disabled: busy },
      ]}
      value={item.choice}
      onChange={choice => onChoose(item, choice)}
    />
  ) : (
    <NewMark />
  );
  return (
    <ReviewItem
      icon="book"
      name={finalBookName(item)}
      warn={overwrite}
      subs={[paired.length > 0 && <span key="pair">配对：{paired.join('、')}</span>, overwrite && <span key="warn" class="pk-warn-text">将影响已挂载它的聊天</span>]}
      side={side}
      raw={item.内容}
    />
  );
}

function RegexItem({ item, busy, onChoose, onPickMatch }) {
  const overwrite = isOverwrite(item);
  const stage = regexStage(item.regex);
  const count = item.matches.length;
  const side =
    count > 0 ? (
      <>
        <Segmented
          size="sm"
          label={`${item.原名}：改名或覆盖`}
          options={[
            { value: 'rename', label: '改名', disabled: busy || !item.rename },
            { value: 'overwrite', label: count > 1 ? `覆盖（同名 ${count} 条）` : '覆盖', disabled: busy },
          ]}
          value={item.choice}
          onChange={choice => onChoose(item, choice)}
        />
        {count > 1 && overwrite && (
          <Dropdown
            label="要覆盖的正则"
            align="right"
            disabled={busy}
            value={String(item.matchIndex)}
            options={item.matches.map((match, index) => ({ value: String(index), label: `第 ${match.position} 条`, hint: shorten(match.script.findRegex ?? '') }))}
            onChange={value => onPickMatch(item, Number(value))}
          />
        )}
      </>
    ) : (
      <NewMark />
    );
  return (
    <ReviewItem
      icon="regex"
      name={finalRegexName(item)}
      warn={overwrite}
      subs={[
        <Badge key="stage" kind={stage === REWRITES_TEXT ? 'warn' : ''}>
          {stage}
        </Badge>,
        item.regex.disabled && <Badge key="off">已停用</Badge>,
        overwrite && (
          <span key="warn" class="pk-warn-text">
            将替换现有的同名正则
          </span>
        ),
      ]}
      side={side}
      raw={item.regex}
    />
  );
}

const ErrorList = ({ errors }) => (
  <ul class="pk-list">
    {errors.map((error, index) => (
      <li key={index}>{error}</li>
    ))}
  </ul>
);

const progressLabel = progress => (progress ? `正在导入 ${progress.done}/${progress.total}` : '正在核对');

/** 写入期间的按钮内容：转圈加进度。 */
const Busy = ({ progress }) => (
  <>
    <Spinner label={progressLabel(progress)} />
    {progressLabel(progress)}
  </>
);

/**
 * @param {{file: Blob, onPick: () => void, onExit: () => void, onBusy: (busy: boolean) => void}} props
 * onPick 重新选择文件；onExit 回到“已安装”；onBusy 写入开始和结束时调用，由包页拦截离开。
 */
export function ImportFlow({ file, onPick, onExit, onBusy }) {
  const [phase, setPhase] = useState('loading');
  const [errors, setErrors] = useState([]);
  const [preview, setPreview] = useState(null);
  const [locations, setLocations] = useState(null);
  const [notice, setNotice] = useState(null);
  /** 正在切换到的位置；读完目标前不能导入 */
  const [switching, setSwitching] = useState(null);
  const [busy, setBusyState] = useState(false);
  const [progress, setProgress] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [, rerender] = useReducer(count => count + 1, 0);
  /** 预览的序号：读文件、切换位置和重新核对都生成新的预览，只采用最后发起的一次 */
  const seq = useRef(0);
  const alive = useRef(true);
  const isLatest = number => alive.current && number === seq.current;

  const setBusy = on => {
    setBusyState(on);
    onBusy(on);
  };
  /** 整份采用：标题、位置和各项计划一起替换，不会出现标题是一个包、内容是另一个包的组合。 */
  const adopt = (next, message) => {
    setPreview(next);
    setLocations(currentLocations());
    setNotice(message);
    setPhase('review');
  };
  const fail = list => {
    setErrors(list);
    setPhase('error');
  };

  useEffect(() => {
    const number = ++seq.current;
    (async () => {
      const result = await readPackageFile(file);
      if (!isLatest(number)) return;
      if (!result.ok) {
        fail(result.errors);
        return;
      }
      try {
        const next = await buildPreview(result.pkg, defaultLocation(result.pkg));
        if (isLatest(number)) adopt(next, null);
      } catch (error) {
        if (isLatest(number)) fail([`读取导入目标失败：${error.message}`]);
      }
    })();
    return () => {
      alive.current = false;
    };
  }, []);

  const chooseLocation = guarded('切换正则位置', async key => {
    const number = ++seq.current;
    const shown = preview;
    setSwitching(key);
    try {
      const next = await buildPreview(shown.pkg, locations[key]);
      if (!isLatest(number)) return;
      // 读取期间用户仍可改世界书的改名或覆盖，按那时的选择保留
      carryBookChoices(shown.books, next.books);
      adopt(next, null);
    } finally {
      if (isLatest(number)) setSwitching(null);
    }
  });

  const choose = (item, choice) => {
    item.choice = choice;
    rerender();
  };
  const pickMatch = (item, index) => {
    item.matchIndex = index;
    rerender();
  };

  const write = guarded('导入', async () => {
    if (busy || switching !== null) return;
    // 点击时立即冻结计划，之后界面上的改动和在途的预览都不影响这次写入
    seq.current += 1;
    const current = preview;
    const plan = toPlan(current.books, current.regexes, current.baseline);
    setBusy(true);
    setProgress(null);
    let started = false;
    try {
      const check = await recheckTargets(current, plan);
      if (check?.reason === 'unavailable') setLocations(currentLocations());
      else if (check) adopt(check.preview, check.movedToGlobal ? '目标已在别处被修改，正则位置已改为全局，请再次确认。' : '目标已在别处被修改，已按最新内容更新，请再次确认。');
      if (check) return;
      started = true;
      await startImport(current.pkg, plan, current.location, (done, total) => setProgress({ done, total }));
    } finally {
      setBusy(false);
      // 开始写入后出错也显示结果，以便重试
      if (started) {
        setOutcome({ plan, pkg: current.pkg, location: current.location });
        setPhase('result');
      }
    }
  });

  const retry = guarded('重试', async () => {
    if (busy) return;
    setBusy(true);
    setProgress(null);
    try {
      await writePending(outcome.pkg, outcome.plan, outcome.location, (done, total) => setProgress({ done, total }));
    } finally {
      setBusy(false);
      setOutcome({ ...outcome });
    }
  });

  const repick = (
    <Button kind="ghost" size="sm" icon="refresh" onClick={onPick} disabled={busy}>
      重新选择
    </Button>
  );

  if (phase === 'loading' || phase === 'error') {
    return (
      <Page crumb={CRUMB} onBack={onExit} backDisabled={busy}>
        <Step step={phase}>
          {phase === 'loading' ? (
            <Skeleton />
          ) : (
            <Banner kind="err" actions={repick}>
              <strong>无法导入</strong>
              <ErrorList errors={errors} />
            </Banner>
          )}
        </Step>
      </Page>
    );
  }

  if (phase === 'result') {
    const { plan, pkg, location } = outcome;
    const done = isPlanDone(plan);
    const rows = [...plan.books.map(item => ['book', item]), ...plan.regexes.map(item => ['regex', item])];
    const offGlobal = notGlobalBooks(plan);
    const mountNotice = offGlobal.length > 0 && `请在全局世界书中开启${offGlobal.map(name => `“${name}”`).join('、')}`;
    const warnings = [mountNotice, ...plan.notices, hasWrittenRegex(plan.regexes) && notAllowedNotice(location, true)].filter(Boolean);
    const footer = done ? (
      <>
        <span class="foot-info" />
        <Button kind="primary" onClick={onExit}>
          完成
        </Button>
      </>
    ) : (
      <>
        <span class="foot-info" />
        <Button onClick={onExit} disabled={busy}>
          完成
        </Button>
        <Button kind="primary" icon={busy ? undefined : 'refresh'} onClick={retry} disabled={busy}>
          {busy ? <Busy progress={progress} /> : '重试'}
        </Button>
      </>
    );
    return (
      <Page crumb={CRUMB} onBack={onExit} backDisabled={busy} footer={footer}>
        <Step step="result">
          <PackageHead pkg={pkg} />
          <Section title={done ? '已全部导入' : '部分项目未完成'}>
            <div class="group pk-items">
              {rows.map(([icon, item], index) => (
                <div class="pk-item" key={index}>
                  <div class="pk-item-row">
                    <Icon name={icon} class="pk-item-icon" />
                    <div class="pk-item-text">
                      <div class="pk-item-name">{item.名称 ?? item.原名}</div>
                      {item.错误 && <div class="pk-item-sub">{item.错误}</div>}
                    </div>
                    <Badge kind={STATUS_KINDS[item.状态]}>{item.状态}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Section>
          {warnings.length > 0 && (
            <div class="pk-banners">
              {warnings.map((warning, index) => (
                <Banner kind="warn" key={index}>
                  {warning}
                </Banner>
              ))}
            </div>
          )}
        </Step>
      </Page>
    );
  }

  const { pkg } = preview;
  const locationKey = preview.location ? locationKeyOf(locations, preview.location) : null;
  // 预览所用的位置已不在可选位置中（如期间换了角色）：不选中任何位置，选好之前不能导入
  const unavailable = Boolean(preview.location) && locationKey === null;
  const allowNotice = switching === null && !unavailable ? notAllowedNotice(preview.location) : null;
  const notes = importNotes(preview);
  const counts = [preview.books.length > 0 && `${preview.books.length} 本世界书`, preview.regexes.length > 0 && `${preview.regexes.length} 条正则`].filter(Boolean).join(' · ');
  const footer = (
    <>
      <span class="foot-info">{counts}</span>
      <Button kind="primary" icon={busy ? undefined : 'in'} onClick={write} disabled={busy || switching !== null || unavailable}>
        {busy ? <Busy progress={progress} /> : '导入'}
      </Button>
    </>
  );
  return (
    <Page crumb={CRUMB} onBack={onExit} backDisabled={busy} footer={footer}>
      <Step step="review">
        <PackageHead pkg={pkg}>{repick}</PackageHead>
        {(notice || unavailable) && (
          <div class="pk-banners">
            {notice && <Banner kind="warn">{notice}</Banner>}
            {unavailable && <Banner kind="warn">所选位置已不可用，请重新选择。</Banner>}
          </div>
        )}
        {pkg.正则.length > 0 && (
          <Section title="正则放在">
            <LocationCards locations={locations} value={switching ?? locationKey} onChange={chooseLocation} disabled={busy} />
            {allowNotice && (
              <div class="pk-loc-warn">
                <Banner kind="warn">{allowNotice}</Banner>
              </div>
            )}
          </Section>
        )}
        <Section title="将要写入">
          <div class="group pk-items">
            {preview.books.map(item => (
              <BookItem key={`b:${item.原名}`} item={item} regexItems={preview.regexes} busy={busy} onChoose={choose} />
            ))}
            {preview.regexes.map(item => (
              <RegexItem key={`r:${item.原名}`} item={item} busy={busy} onChoose={choose} onPickMatch={pickMatch} />
            ))}
          </div>
        </Section>
        {notes.length > 0 && (
          <ul class="pk-notes">
            {notes.map(note => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
      </Step>
    </Page>
  );
}
