// 设置页：外观主题、回复下方显示数据、整理回复排版、输入框上方的脚本按钮、版本与检查更新。改动立即生效，不需要保存。
import { useState } from 'preact/hooks';
import { logWarn } from '../../debug-log.js';
import { isDataDisplayOn, isGenerating, isTidyOn, setDataDisplay, setTidy } from '../../runtime.js';
import { TIDY_RULES } from '../../tidy.js';
import { NOTICE_URL, canUpdate, checkForUpdate, installUpdate } from '../../update-check.js';
import { BUTTON_NAME, MAINTENANCE_NAMES } from '../buttons.js';
import { usePanel } from '../context.js';
import { Button, Group, Row, Section, Switch } from '../kit.jsx';
import { Page } from '../panel.jsx';
import { hostTheme } from '../prefs.js';
import { THEMES } from '../themes.js';

/** 缩略样张：底色、两行文字、强调色按钮。 */
function Swatch({ theme }) {
  return (
    <span class="theme-swatch" style={{ background: theme.bg }} aria-hidden="true">
      <span class="line" style={{ top: '12px', width: '46%', background: theme.fg }} />
      <span class="line" style={{ top: '24px', width: '30%', background: theme.muted }} />
      <span class="dot" style={{ background: theme.accent }} />
    </span>
  );
}

function ThemePicker() {
  const { themePref, setThemePref } = usePanel();
  const options = [{ id: 'auto', name: '跟随酒馆', theme: hostTheme() }, ...Object.entries(THEMES).map(([id, theme]) => ({ id, name: theme.name, theme }))];
  return (
    <div class="theme-grid" role="radiogroup" aria-label="主题">
      {options.map(option => (
        <button
          type="button"
          key={option.id}
          class="theme-card"
          role="radio"
          aria-checked={String(themePref === option.id)}
          onClick={event => setThemePref(option.id, event.currentTarget)}
        >
          <Swatch theme={option.theme} />
          <span class="theme-name">{option.name}</span>
        </button>
      ))}
    </div>
  );
}

/** 与酒馆助手脚本设置里的按钮显示开关是同一份数据。 */
function ScriptButtons() {
  const [buttons, setButtons] = useState(() => getScriptButtons());
  const visible = name => buttons.find(entry => entry.name === name)?.visible ?? false;
  const toggle = (name, on) => {
    const next = getScriptButtons().map(entry => (entry.name === name ? { ...entry, visible: on } : entry));
    replaceScriptButtons(next);
    setButtons(next);
  };
  return (
    <Group>
      {[BUTTON_NAME, ...MAINTENANCE_NAMES].map(name => (
        <Row key={name} label={name}>
          <Switch label={name} checked={visible(name)} onChange={on => toggle(name, on)} />
        </Row>
      ))}
    </Group>
  );
}

/** 收到新回复时按开关整理排版，再结算变量。 */
function TidyRules() {
  const [enabled, setEnabled] = useState(() => Object.fromEntries(TIDY_RULES.map(({ key }) => [key, isTidyOn(key)])));
  return (
    <Group>
      {TIDY_RULES.map(({ key, label }) => (
        <Row key={key} label={label}>
          <Switch
            label={label}
            checked={enabled[key]}
            onChange={on => {
              setTidy(key, on);
              setEnabled(current => ({ ...current, [key]: on }));
            }}
          />
        </Row>
      ))}
    </Group>
  );
}

/** 打开后，侧栏和页签在“GVU 包”之后多出“结构”页或“调试”页。 */
function AuthorTools() {
  const { schema, setSchema, debug, setDebug } = usePanel();
  return (
    <Group>
      <Row label="显示结构页" hint="供世界书作者编辑结构和初始变量，玩家无须打开">
        <Switch label="显示结构页" checked={schema} onChange={setSchema} />
      </Row>
      <Row label="显示调试页">
        <Switch label="显示调试页" checked={debug} onChange={setDebug} />
      </Row>
    </Group>
  );
}

/** 版本号、检查更新和更新：点了才联网，结果写在“版本”旁边。查到新版本后，按钮换成“更新”。 */
function VersionRow() {
  const [state, setState] = useState({ phase: 'idle' });
  const check = async () => {
    setState({ phase: 'checking' });
    try {
      const { latest, newer } = await checkForUpdate(__GVU_VERSION__);
      setState({ phase: newer ? 'newer' : 'latest', latest, installable: newer && canUpdate(latest) });
    } catch (error) {
      logWarn('检查更新失败', error);
      setState({ phase: 'error' });
    }
  };
  // 成功时脚本会重新载入，面板随之关闭，由新版本提示结果
  const update = async () => {
    // 重新载入会打断正在进行的结算
    if (isGenerating()) {
      setState({ ...state, phase: 'busy' });
      return;
    }
    setState({ ...state, phase: 'updating' });
    try {
      if (!(await installUpdate(state.latest))) setState({ ...state, phase: 'unsynced' });
    } catch (error) {
      logWarn('更新失败', error);
      setState({ ...state, phase: 'failed' });
    }
  };
  const found = (
    <>
      <span class="update-new">新版本 {state.latest}</span>
      {!state.installable && <span>，请手动更新脚本</span>}
      <a class="update-link" href={NOTICE_URL} target="_blank" rel="noopener noreferrer">查看说明</a>
    </>
  );
  const hint = {
    latest: '已是最新版本',
    newer: found,
    updating: found,
    busy: '正在生成回复，请稍后再更新',
    unsynced: '新版本尚未同步，请稍后再试',
    failed: '更新失败，请稍后再试',
    error: '检查失败，请稍后再试',
  }[state.phase];
  return (
    <Row label="版本" hint={hint}>
      <span class="muted num">{__GVU_VERSION__}</span>
      {state.installable ? (
        <Button kind="primary" size="sm" disabled={state.phase === 'updating'} onClick={update}>
          {state.phase === 'updating' ? '更新中' : '更新'}
        </Button>
      ) : (
        <Button kind="ghost" size="sm" disabled={state.phase === 'checking'} onClick={check}>
          {state.phase === 'checking' ? '检查中' : '检查更新'}
        </Button>
      )}
    </Row>
  );
}

export function SettingsPage() {
  const [display, setDisplay] = useState(isDataDisplayOn);
  const { still, setStill } = usePanel();
  return (
    <Page crumb={['设置']}>
      <Section title="外观">
        <ThemePicker />
        <Group>
          <Row label="减弱动态效果">
            <Switch label="减弱动态效果" checked={still} onChange={setStill} />
          </Row>
        </Group>
      </Section>
      <Section title="回复下方">
        <Group>
          <Row label="显示 GVU 数据">
            <Switch
              label="在回复下方显示 GVU 数据"
              checked={display}
              onChange={on => {
                setDataDisplay(on);
                setDisplay(on);
              }}
            />
          </Row>
        </Group>
      </Section>
      <Section title="整理回复排版">
        <TidyRules />
      </Section>
      <Section title="输入框上方的按钮">
        <ScriptButtons />
      </Section>
      <Section title="作者工具">
        <AuthorTools />
      </Section>
      <Section title="关于">
        <Group>
          <VersionRow />
        </Group>
      </Section>
    </Page>
  );
}
