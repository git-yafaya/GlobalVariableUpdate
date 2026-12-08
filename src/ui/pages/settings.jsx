// 设置页：外观主题、回复下方显示数据、整理回复排版、输入框上方的脚本按钮、版本。改动立即生效，不需要保存。
import { useState } from 'preact/hooks';
import { isDataDisplayOn, isTidyOn, setDataDisplay, setTidy } from '../../runtime.js';
import { TIDY_RULES } from '../../tidy.js';
import { BUTTON_NAME, MAINTENANCE_NAMES } from '../buttons.js';
import { usePanel } from '../context.js';
import { Group, Row, Section, Switch } from '../kit.jsx';
import { Page } from '../panel.jsx';
import { AUTO_THEME, THEMES } from '../themes.js';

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

/** “跟随酒馆”的样张：左浅右深。 */
function AutoSwatch() {
  const light = THEMES[AUTO_THEME.light];
  const dark = THEMES[AUTO_THEME.dark];
  return (
    <span class="theme-swatch" style={{ background: `linear-gradient(105deg, ${light.bg} 0 50%, ${dark.bg} 50% 100%)` }} aria-hidden="true">
      <span class="line" style={{ top: '12px', width: '30%', background: light.fg }} />
      <span class="line" style={{ top: '12px', left: '58%', width: '30%', background: dark.fg }} />
      <span class="dot" style={{ background: dark.accent }} />
    </span>
  );
}

function ThemePicker() {
  const { themePref, setThemePref } = usePanel();
  const options = [{ id: 'auto', name: '跟随酒馆' }, ...Object.entries(THEMES).map(([id, theme]) => ({ id, name: theme.name, theme }))];
  return (
    <div class="theme-grid" role="radiogroup" aria-label="主题">
      {options.map(option => (
        <button
          type="button"
          key={option.id}
          class="theme-card"
          role="radio"
          aria-checked={String(themePref === option.id)}
          onClick={() => setThemePref(option.id)}
        >
          {option.theme ? <Swatch theme={option.theme} /> : <AutoSwatch />}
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

export function SettingsPage() {
  const [display, setDisplay] = useState(isDataDisplayOn);
  return (
    <Page crumb={['设置']}>
      <Section title="外观">
        <ThemePicker />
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
          <Row label="版本">
            <span class="muted num">{__GVU_VERSION__}</span>
          </Row>
        </Group>
      </Section>
    </Page>
  );
}
