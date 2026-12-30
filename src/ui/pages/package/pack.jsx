// 新建包子流程：选择世界书和正则 → 填写信息与配对 → 导出 GVU 包文件。组装与校验在 package-io.js。
import { useEffect, useState } from 'preact/hooks';
import { isTauriTavern } from '../../../host.js';
import { notifier } from '../../../toast.js';
import { defaultPackageName, downloadBlob, makePackage, packingSources } from '../../../package-io.js';
import { locationLabel } from '../../../tavern-io.js';
import { guarded } from '../../../runtime.js';
import { usePanel } from '../../context.js';
import { Icon } from '../../icons.jsx';
import { Banner, Button, Dropdown, Row, SearchField, Section, Segmented, Skeleton } from '../../kit.jsx';
import { Page } from '../../panel.jsx';
import { readPref, writePref } from '../../prefs.js';
import { Step } from './parts.jsx';

const CRUMB = ['GVU 包', '新建包'];
const PREF_AUTHOR = 'gvu_pack_author';
const DEFAULT_VERSION = '1.0.0';
const LIST_TABS = [
  { value: 'books', label: '世界书' },
  { value: 'regexes', label: '正则' },
];

const toggled = (set, key) => {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
};

/** 可勾选的列表：搜索、分组；不限高，跟随页面滚动。 */
function PickList({ title, groups, selected, onToggle, emptyText }) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const shown = groups
    .map(group => ({ ...group, items: group.items.filter(item => needle === '' || item.name.toLowerCase().includes(needle)) }))
    .filter(group => group.items.length > 0);
  if (total === 0) return <div class="pk-none">{emptyText}</div>;
  return (
    <>
      <SearchField value={query} onInput={setQuery} placeholder={`搜索${title}`} />
      {shown.length === 0 && <div class="pk-none">无匹配项</div>}
      {shown.map(group => (
        <div class="pk-group" key={group.label}>
          {group.label && <div class="pk-group-label">{group.label}</div>}
          {group.items.map(item => (
            <button
              type="button"
              key={item.key}
              role="checkbox"
              class="pk-pick"
              aria-checked={String(selected.has(item.key))}
              title={item.name}
              onClick={() => onToggle(item.key)}
            >
              <span class="pk-box">
                <Icon name="check" size={12} />
              </span>
              <span class="pk-pick-name">{item.name}</span>
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

const Field = ({ label, children }) => (
  <label class="pk-field">
    <span class="pk-field-label">{label}</span>
    {children}
  </label>
);

/** @param {{onExit: () => void}} props onExit 回到“已安装” */
export function PackFlow({ onExit }) {
  const { layout } = usePanel();
  const [source, setSource] = useState(null);
  const [failure, setFailure] = useState(null);
  const [step, setStep] = useState('select');
  const [tab, setTab] = useState('books');
  const [books, setBooks] = useState(() => new Set());
  const [regexKeys, setRegexKeys] = useState(() => new Set());
  const [meta, setMeta] = useState(() => ({ 名称: '', 版本: DEFAULT_VERSION, 作者: readPref(PREF_AUTHOR, '') }));
  /** 正则名称 → 所属世界书 */
  const [owners, setOwners] = useState(() => new Map());
  const [errors, setErrors] = useState([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let alive = true;
    packingSources().then(
      result => {
        if (!alive) return;
        for (const error of result.errors) notifier.warning(error, 'GVU');
        setSource(result);
      },
      error => alive && setFailure(error.message),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (!source) {
    return (
      <Page crumb={CRUMB} onBack={onExit}>
        {failure ? <Banner kind="err">读取世界书和正则失败：{failure}</Banner> : <Skeleton />}
      </Page>
    );
  }

  const bookGroups = [{ label: '', items: source.books.map(name => ({ key: name, name })) }];
  const regexGroups = source.sources.map((group, groupIndex) => ({
    label: locationLabel(group.location),
    items: group.scripts.map((script, index) => ({ key: `${groupIndex}:${index}`, name: script.scriptName ?? '', script })),
  }));
  // 按列表顺序，而不是勾选顺序
  const bookList = source.books.filter(name => books.has(name));
  const scripts = regexGroups.flatMap(group => group.items.filter(item => regexKeys.has(item.key)).map(item => item.script));
  const regexNames = [...new Set(scripts.map(script => script.scriptName))];
  const ownerOf = name => (bookList.includes(owners.get(name)) ? owners.get(name) : '');
  const fallbackName = defaultPackageName(bookList, scripts);
  const picked = [bookList.length > 0 && `${bookList.length} 本世界书`, scripts.length > 0 && `${scripts.length} 条正则`].filter(Boolean).join(' · ');
  const setField = field => event => {
    const { value } = event.currentTarget;
    setMeta(current => ({ ...current, [field]: value }));
  };

  const exportPackage = guarded('导出', async () => {
    setErrors([]);
    setExporting(true);
    try {
      const author = meta.作者.trim();
      const result = await makePackage({ 名称: meta.名称.trim() || fallbackName, 版本: meta.版本.trim(), 作者: author }, bookList, scripts, owners);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      downloadBlob(result.fileName, result.blob);
      writePref(PREF_AUTHOR, author);
      // TauriTavern 接管下载后还有系统保存对话框，最终结果由宿主提示。
      if (!isTauriTavern()) notifier.success(`已导出 ${result.fileName}`, 'GVU');
    } finally {
      setExporting(false);
    }
  });

  if (step === 'select') {
    const bookPicker = (
      <PickList title="世界书" groups={bookGroups} selected={books} onToggle={key => setBooks(current => toggled(current, key))} emptyText="没有世界书" />
    );
    const regexPicker = (
      <PickList title="正则" groups={regexGroups} selected={regexKeys} onToggle={key => setRegexKeys(current => toggled(current, key))} emptyText="没有可用的正则" />
    );
    const footer = (
      <>
        <span class="foot-info">{picked ? `已选 ${picked}` : '选择世界书和正则'}</span>
        <Button kind="primary" disabled={!picked} onClick={() => setStep('info')}>
          下一步
        </Button>
      </>
    );
    return (
      <Page crumb={CRUMB} onBack={onExit} footer={footer}>
        <Step step={step}>
          {layout === 'desk' ? (
            <div class="pk-cols">
              <Section title="世界书">{bookPicker}</Section>
              <Section title="正则">{regexPicker}</Section>
            </div>
          ) : (
            <>
              <Segmented class="pk-tabs" tabs label="列表" options={LIST_TABS} value={tab} onChange={setTab} />
              {tab === 'books' ? bookPicker : regexPicker}
            </>
          )}
        </Step>
      </Page>
    );
  }

  const footer = (
    <>
      <Button
        kind="ghost"
        icon="chevLeft"
        onClick={() => {
          setErrors([]);
          setStep('select');
        }}
        disabled={exporting}
      >
        上一步
      </Button>
      <span class="foot-info" />
      <Button kind="primary" icon="out" onClick={exportPackage} disabled={exporting}>
        导出
      </Button>
    </>
  );
  return (
    <Page crumb={CRUMB} onBack={onExit} footer={footer}>
      <Step step={step}>
        <Section title="信息">
          <div class="pk-form">
            <Field label="包名">
              <input class="input" value={meta.名称} placeholder={fallbackName} onInput={setField('名称')} />
            </Field>
            <Field label="版本">
              <input class="input" value={meta.版本} onInput={setField('版本')} />
            </Field>
            <Field label="作者">
              <input class="input" value={meta.作者} onInput={setField('作者')} />
            </Field>
          </div>
        </Section>
        {bookList.length > 1 && regexNames.length > 0 && (
          <Section title="所属世界书">
            <div class="group">
              {regexNames.map(name => (
                <Row key={name} label={name}>
                  <Dropdown
                    label={`${name}所属的世界书`}
                    align="right"
                    value={ownerOf(name)}
                    options={[{ value: '', label: '不配对' }, ...bookList.map(book => ({ value: book, label: book }))]}
                    onChange={value => setOwners(current => new Map(current).set(name, value))}
                  />
                </Row>
              ))}
            </div>
          </Section>
        )}
        {errors.length > 0 && (
          <div class="pk-banners">
            <Banner kind="err">
              <strong>无法导出</strong>
              <ul class="pk-list">
                {errors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </Banner>
          </div>
        )}
      </Step>
    </Page>
  );
}
