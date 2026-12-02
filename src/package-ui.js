// GVU 包的酒馆端：脚本按钮与面板（打包、导入、导入记录），以及写入、核实与导入记录。
// guarded 定义在 runtime.js，构建时合并为同一文件
import { buildPackage, claimFreeName, nameKey, regexStage, validatePackage } from './package.js';
import { PACKAGE_CSS } from './package-style.js';

const BUTTON_NAME = 'GVU 包';
const INDEX_KEY = '导入记录';
const PACKAGE_STYLE_ID = 'gvu-package-style';
const DOWNLOAD_URL_LIFETIME_MS = 60_000;
const PANEL_CLOSE_MS = 200;
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

const parentWindow = window.parent;
const parentDocument = parentWindow.document;
const packageNotifier = globalThis.toastr ?? parentWindow.toastr;
const st = () => (globalThis.SillyTavern ?? parentWindow.SillyTavern).getContext();
const reducedMotion = () => parentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 正则的三个位置 ──

/** @typedef {{类型: '全局'} | {类型: '预设', api: string, 目标: string} | {类型: '角色', avatar: string, 目标: string}} Location */

/** 当前可用的正则位置；没有对应目标时为 null。 */
function currentLocations() {
  const ctx = st();
  const presetManager = ctx.getPresetManager();
  const presetName = presetManager?.getSelectedPresetName();
  const character = ctx.characterId === undefined ? null : ctx.characters[ctx.characterId];
  return {
    全局: { 类型: '全局' },
    预设: presetManager && presetName ? { 类型: '预设', api: presetManager.apiId, 目标: presetName } : null,
    角色: character ? { 类型: '角色', avatar: character.avatar, 目标: character.name } : null,
  };
}

function locationLabel(location) {
  if (location.类型 === '全局') return '全局';
  if (location.类型 === '预设') return `预设 · ${location.目标}`;
  return `角色 · ${location.目标}`;
}

function readRegexes(location) {
  const ctx = st();
  let scripts;
  if (location.类型 === '全局') scripts = ctx.extensionSettings.regex;
  else if (location.类型 === '预设') {
    scripts = ctx.getPresetManager(location.api)?.readPresetExtensionField({ name: location.目标, path: 'regex_scripts' });
  } else scripts = ctx.characters.find(character => character.avatar === location.avatar)?.data?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}

/** 写入整组正则。使用 SillyTavern 自己的保存方式，不经过酒馆助手的格式转换（设计草稿第十二节第 11 项）。 */
async function writeRegexes(location, scripts) {
  const ctx = st();
  if (location.类型 === '全局') {
    ctx.extensionSettings.regex = scripts;
    ctx.saveSettingsDebounced();
    return;
  }
  if (location.类型 === '预设') {
    const presetManager = ctx.getPresetManager(location.api);
    if (!presetManager) throw new Error(`找不到 ${location.api} 的预设管理`);
    await presetManager.writePresetExtensionField({ name: location.目标, path: 'regex_scripts', value: scripts });
    return;
  }
  const index = ctx.characters.findIndex(character => character.avatar === location.avatar);
  if (index < 0) throw new Error(`找不到角色「${location.目标}」`);
  await ctx.writeExtensionField(index, 'regex_scripts', scripts);
}

async function postJson(url, body) {
  const response = await parentWindow.fetch(url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} 返回 ${response.status}`);
  return response.json();
}

/** 读回已保存的正则：角色从服务器读取；全局与预设读内存。 */
async function readSavedRegexes(location) {
  // shortcut: 全局和预设只核对内存（保存接口不返回结果），需要更严格时改为重新读取 /api/settings/get
  if (location.类型 !== '角色') return readRegexes(location);
  const character = await postJson('/api/characters/get', { avatar_url: location.avatar });
  return character?.data?.extensions?.regex_scripts ?? [];
}

function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === '全局') return true;
  if (location.类型 === '预设') return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}

// ── 导入记录（脚本变量） ──

function readIndex() {
  return getVariables({ type: 'script' })?.[INDEX_KEY] ?? {};
}

function updateRecord(packageName, mutate) {
  updateVariablesWith(
    variables => {
      const records = { ...(variables[INDEX_KEY] ?? {}) };
      records[packageName] = mutate(structuredClone(records[packageName] ?? {}));
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: 'script' },
  );
}

// ── 导入计划与写入 ──

function planBooks(pkg) {
  const existing = new Map(st().getWorldInfoNames().map(name => [nameKey(name), name]));
  const taken = new Set([...existing.keys(), ...pkg.世界书.map(book => nameKey(book.名称))]);
  return pkg.世界书.map(book => {
    const current = existing.get(nameKey(book.名称));
    return { 原名: book.名称, 内容: book.内容, 配对: book.正则, existing: current, rename: current ? claimFreeName(book.名称, taken) : null, choice: 'rename' };
  });
}

function planRegexes(pkg, location) {
  const target = location ? readRegexes(location) : [];
  const taken = new Set([...target.map(script => nameKey(script.scriptName ?? '')), ...pkg.正则.map(regex => nameKey(regex.scriptName))]);
  return pkg.正则.map(regex => {
    const matches = target.filter(script => script.scriptName === regex.scriptName).map(script => ({ script, position: target.indexOf(script) + 1 }));
    return { 原名: regex.scriptName, regex, matches, rename: matches.length > 0 ? claimFreeName(regex.scriptName, taken) : null, choice: 'rename', matchIndex: 0 };
  });
}

const isOverwrite = item => item.choice === 'overwrite' && (item.existing || item.matches?.length > 0);

function finalBookName(item) {
  if (!item.existing) return item.原名;
  return item.choice === 'overwrite' ? item.existing : item.rename;
}

function finalRegexName(item) {
  if (item.matches.length === 0) return item.原名;
  return item.choice === 'overwrite' ? item.matches[item.matchIndex].script.scriptName : item.rename;
}

/** 确认后定下写入计划。新建正则的 ID 在此固定，重试时据此原地更新，避免重复追加。 */
function toPlan(bookItems, regexItems) {
  const ctx = st();
  return {
    books: bookItems.map(item => ({ 原名: item.原名, 内容: item.内容, 覆盖: isOverwrite(item), 名称: finalBookName(item), 状态: '未写入' })),
    regexes: regexItems.map(item => ({
      原名: item.原名,
      regex: item.regex,
      覆盖: isOverwrite(item),
      id: isOverwrite(item) ? item.matches[item.matchIndex].script.id : ctx.uuidv4(),
      名称: finalRegexName(item),
      状态: '未写入',
    })),
  };
}

async function writeBook(pkg, book) {
  try {
    await st().saveWorldInfo(book.名称, structuredClone(book.内容), true);
  } catch (error) {
    Object.assign(book, { 状态: '未写入', 错误: error.message });
    return;
  }
  try {
    const saved = await postJson('/api/worldinfo/get', { name: book.名称 });
    book.状态 = JSON.stringify(saved) === JSON.stringify(book.内容) ? '已写入' : '未确认';
  } catch (error) {
    Object.assign(book, { 状态: '未确认', 错误: error.message });
  }
  if (book.状态 !== '已写入') return;
  const paired = pkg.世界书.find(item => item.名称 === book.原名).正则;
  updateRecord(pkg.名称, record => ({ ...record, 世界书: { ...record.世界书, [book.原名]: { 名称: book.名称, 正则: paired } } }));
}

async function writeRegexGroup(pkg, items, location) {
  const scripts = structuredClone(readRegexes(location));
  for (const item of items) {
    const script = { ...structuredClone(item.regex), id: item.id, scriptName: item.名称 };
    const index = scripts.findIndex(existing => existing.id === item.id);
    if (index >= 0) scripts[index] = script;
    else scripts.push(script);
  }
  try {
    await writeRegexes(location, scripts);
  } catch (error) {
    for (const item of items) Object.assign(item, { 状态: '未写入', 错误: error.message });
    return;
  }
  let saved;
  try {
    saved = await readSavedRegexes(location);
  } catch (error) {
    for (const item of items) Object.assign(item, { 状态: '未确认', 错误: error.message });
    return;
  }
  for (const item of items) {
    item.状态 = saved.some(script => script.id === item.id && script.scriptName === item.名称) ? '已写入' : '未确认';
    if (item.状态 !== '已写入') continue;
    updateRecord(pkg.名称, record => ({ ...record, 正则: { ...record.正则, [item.原名]: { 名称: item.名称, id: item.id } } }));
  }
}

/** 写入计划中尚未确认的项目；可重复调用以重试。 */
async function writePending(pkg, plan, location) {
  const books = plan.books.filter(item => item.状态 !== '已写入');
  for (const book of books) await writeBook(pkg, book);
  if (books.length > 0) await st().updateWorldInfoList();
  const regexes = plan.regexes.filter(item => item.状态 !== '已写入');
  if (regexes.length > 0) await writeRegexGroup(pkg, regexes, location);
}

// ── 视图基础 ──

/** 创建元素；字符串子节点一律作为文本插入，包内容来自他人，不能当作 HTML。 */
function h(tag, props, ...children) {
  const node = $(parentDocument.createElement(tag));
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.addClass(value);
    else if (key.startsWith('on')) node.on(key.slice(2), value);
    else node.attr(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false || child === '') continue;
    node.append(typeof child === 'string' || typeof child === 'number' ? parentDocument.createTextNode(String(child)) : child);
  }
  return node;
}

const icon = name => h('i', { class: `fa-solid fa-${name}`, 'aria-hidden': 'true' });
const button = (label, { kind = '', onclick, disabled = false, iconName } = {}) =>
  h('button', { type: 'button', class: `gvu-btn ${kind}`, onclick, disabled }, iconName && icon(iconName), label);
const badge = (text, kind = '') => h('span', { class: `gvu-badge ${kind}` }, text);
const callout = (kind, iconName, ...content) => h('div', { class: `gvu-callout ${kind}` }, icon(iconName), h('div', {}, ...content));
const section = (label, ...content) => h('div', { class: 'gvu-section' }, label && h('div', { class: 'gvu-label' }, label), ...content);

/** 分段选择：选中背景在同级选项之间滑动；首次显示不播动画。 */
function segmented(options, initial, onChange, kind = '') {
  let current = initial;
  const pill = h('span', { class: 'gvu-seg-pill no-anim' });
  const buttons = options.map(option =>
    h(
      'button',
      { type: 'button', class: 'gvu-seg-btn', 'aria-pressed': String(option.value === current), disabled: option.disabled, onclick: () => select(option.value) },
      option.label,
      option.sub && h('small', {}, option.sub),
    ),
  );
  const root = h('div', { class: `gvu-seg ${kind}`, role: 'group' }, pill, buttons);
  function place(animate) {
    const active = buttons[options.findIndex(option => option.value === current)]?.[0];
    if (!active || !active.offsetWidth) return;
    pill.toggleClass('no-anim', !animate || reducedMotion());
    pill.css({ width: active.offsetWidth, height: active.offsetHeight, transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)` });
  }
  function select(value) {
    if (value === current) return;
    current = value;
    buttons.forEach((element, index) => element.attr('aria-pressed', String(options[index].value === current)));
    place(true);
    onChange(value);
  }
  parentWindow.requestAnimationFrame(() => place(false));
  new parentWindow.ResizeObserver(() => place(false)).observe(root[0]);
  return root;
}

let openDropdown = null;

/** 自绘下拉菜单：在按钮下方展开，Esc 和点外面收起。 */
function dropdown(options, initial, onChange) {
  let current = initial;
  const label = h('span', {}, options[current].label);
  const trigger = button([label, icon('chevron-down').addClass('gvu-chevron')], { kind: 'is-small', onclick: () => (root.hasClass('is-open') ? close() : open()) });
  trigger.attr('aria-haspopup', 'listbox');
  const list = h(
    'div',
    { class: 'gvu-dd-list', role: 'listbox' },
    options.map((option, index) =>
      h('button', { type: 'button', class: 'gvu-dd-option', role: 'option', 'aria-selected': String(index === current), onclick: () => pick(index) }, option.label),
    ),
  );
  const root = h('div', { class: 'gvu-dd' }, trigger, list);
  const onOutside = event => {
    if (!root[0].contains(event.target)) close();
  };
  function open() {
    openDropdown?.close();
    root.addClass('is-open');
    trigger.attr('aria-expanded', 'true');
    parentDocument.addEventListener('mousedown', onOutside, true);
    openDropdown = { close };
  }
  function close() {
    root.removeClass('is-open');
    trigger.attr('aria-expanded', 'false');
    parentDocument.removeEventListener('mousedown', onOutside, true);
    if (openDropdown?.close === close) openDropdown = null;
  }
  function pick(index) {
    current = index;
    label.text(options[index].label);
    list.children().each((i, element) => $(element).attr('aria-selected', String(i === index)));
    close();
    onChange(index);
  }
  return root;
}

/** 可选中的行，键盘空格或回车切换。 */
function selectRow(name, onToggle) {
  const row = h(
    'div',
    { class: 'gvu-row', role: 'checkbox', 'aria-checked': 'false', tabindex: '0', 'data-name': name.toLowerCase() },
    h('span', { class: 'gvu-check' }, icon('check')),
    h('span', { class: 'gvu-row-name', title: name }, name),
  );
  const toggle = () => {
    const on = !row.hasClass('is-on');
    row.toggleClass('is-on', on).attr('aria-checked', String(on));
    onToggle(on);
  };
  row.on('click', toggle).on('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    toggle();
  });
  return row;
}

function column(title, rows, placeholder, emptyText) {
  const count = h('span', { class: 'gvu-count' }, '0');
  const list = h('div', { class: 'gvu-rows' }, rows.length > 0 ? rows : h('div', { class: 'gvu-empty' }, emptyText));
  const search = h('input', { class: 'gvu-input', type: 'text', placeholder, 'aria-label': placeholder });
  search.on('input', () => {
    const query = String(search.val()).trim().toLowerCase();
    list.find('.gvu-row').each((_i, row) => {
      row.hidden = query !== '' && !row.dataset.name.includes(query);
    });
    list.find('.gvu-group').each((_i, group) => {
      group.hidden = $(group).nextUntil('.gvu-group').filter('.gvu-row:not([hidden])').length === 0;
    });
  });
  const element = h(
    'div',
    { class: 'gvu-col' },
    h('div', { class: 'gvu-col-head' }, h('span', { class: 'gvu-col-title' }, title), count),
    rows.length > 0 && h('div', { class: 'gvu-search' }, icon('magnifying-glass'), search),
    list,
  );
  return { element, setCount: value => count.text(String(value)).toggleClass('is-on', value > 0) };
}

/** 跨层级切换（如导入的各步骤）淡入；首次显示不播。 */
function stage(view, animate, ...children) {
  view.body.empty().scrollTop(0);
  view.foot.empty();
  view.body.append(h('div', { class: `gvu-stage ${animate ? 'is-enter' : ''}` }, ...children));
}

function downloadJson(fileName, value) {
  const url = parentWindow.URL.createObjectURL(new parentWindow.Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = parentDocument.createElement('a');
  link.href = url;
  link.download = fileName;
  parentDocument.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => parentWindow.URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

// ── 打包 ──

function packingSources() {
  return Object.values(currentLocations())
    .filter(Boolean)
    .map(location => ({ location, scripts: readRegexes(location) }))
    .filter(source => source.scripts.length > 0);
}

function renderPack(view) {
  const ctx = st();
  const books = new Set();
  const regexes = new Map();
  const pairing = new Map();
  const sources = packingSources();

  const meta = {
    名称: h('input', { class: 'gvu-input is-title', placeholder: '包名', 'aria-label': '包名' }),
    版本: h('input', { class: 'gvu-input', value: '1.0.0', 'aria-label': '版本' }),
    作者: h('input', { class: 'gvu-input', placeholder: '作者', 'aria-label': '作者' }),
  };
  const bookColumn = column(
    '世界书',
    ctx.getWorldInfoNames().map(name =>
      selectRow(name, on => {
        if (on) books.add(name);
        else books.delete(name);
        refresh();
      }),
    ),
    '搜索世界书',
    '没有世界书',
  );
  const regexColumn = column(
    '正则',
    sources.flatMap((source, sourceIndex) => [
      h('div', { class: 'gvu-group' }, locationLabel(source.location)),
      ...source.scripts.map((script, index) =>
        selectRow(script.scriptName ?? '', on => {
          const key = `${sourceIndex}:${index}`;
          if (on) regexes.set(key, script);
          else regexes.delete(key);
          refresh();
        }),
      ),
    ]),
    '搜索正则',
    '全局、当前预设和当前角色中都没有正则',
  );
  const pairArea = h('div');
  const errorArea = h('div');
  const info = h('span', { class: 'gvu-foot-info' });
  const generate = button('生成 JSON', { kind: 'is-primary', iconName: 'download', onclick: guarded('打包', pack) });

  view.body.append(
    h('div', { class: 'gvu-meta' }, meta.名称, meta.版本, meta.作者),
    h('div', { class: 'gvu-cols' }, bookColumn.element, regexColumn.element),
    pairArea,
    errorArea,
  );
  view.foot.append(info, generate);
  refresh();

  function pairsOf(book) {
    if (!pairing.has(book)) pairing.set(book, new Set());
    return pairing.get(book);
  }

  function refresh() {
    errorArea.empty();
    bookColumn.setCount(books.size);
    regexColumn.setCount(regexes.size);
    info.text(books.size + regexes.size === 0 ? '勾选要发布的世界书和正则' : `${books.size} 本世界书 · ${regexes.size} 条正则`);
    generate.prop('disabled', books.size + regexes.size === 0);
    pairArea.empty();
    if (books.size === 0 || regexes.size === 0) return;
    const regexNames = [...new Set([...regexes.values()].map(script => script.scriptName))];
    pairArea.append(
      h('div', { class: 'gvu-section', style: 'margin-top: 22px' }, h('div', { class: 'gvu-label' }, '配对'),
        h(
          'div',
          { class: 'gvu-pairs' },
          [...books].map(book =>
            h(
              'div',
              { class: 'gvu-pair' },
              h('div', { class: 'gvu-pair-name' }, icon('book'), book),
              h(
                'div',
                { class: 'gvu-chips' },
                regexNames.map(name => {
                  const chip = h('button', { type: 'button', class: 'gvu-chip', 'aria-pressed': String(pairsOf(book).has(name)) }, name);
                  chip.toggleClass('is-on', pairsOf(book).has(name));
                  chip.on('click', () => {
                    const on = !pairsOf(book).has(name);
                    if (on) pairsOf(book).add(name);
                    else pairsOf(book).delete(name);
                    chip.toggleClass('is-on', on).attr('aria-pressed', String(on));
                  });
                  return chip;
                }),
              ),
            ),
          ),
        ),
      ),
    );
  }

  async function pack() {
    errorArea.empty();
    const selectedRegexes = [...regexes.values()].map(script => structuredClone(script));
    const regexNames = new Set(selectedRegexes.map(script => script.scriptName));
    const worldbooks = [];
    for (const name of books) {
      const data = await ctx.loadWorldInfo(name);
      if (!data) throw new Error(`读取世界书「${name}」失败`);
      worldbooks.push({ name, data: structuredClone(data), regexNames: [...pairsOf(name)].filter(regex => regexNames.has(regex)) });
    }
    const packageName = String(meta.名称.val()).trim() || [...books][0] || selectedRegexes[0].scriptName;
    const pkg = buildPackage({ 名称: packageName, 版本: String(meta.版本.val()).trim(), 作者: String(meta.作者.val()).trim() }, worldbooks, selectedRegexes);
    const result = validatePackage(pkg);
    if (!result.ok) {
      errorArea.append(h('div', { style: 'margin-top: 18px' }, callout('is-err', 'circle-exclamation', h('ul', {}, result.errors.map(error => h('li', {}, error))))));
      return;
    }
    const fileName = `${packageName.replace(UNSAFE_FILE_CHARS, '_')}.json`;
    downloadJson(fileName, pkg);
    packageNotifier?.success(`已生成 ${fileName}`, 'GVU');
  }
}

// ── 导入 ──

function pickFile() {
  return new Promise(resolve => {
    const input = $('<input type="file" accept=".json,application/json">');
    input.on('change', () => resolve(input[0].files?.[0] ?? null));
    input.on('cancel', () => resolve(null));
    input[0].click();
  });
}

function renderImport(view) {
  let pkg = null;
  let location = null;
  let bookItems = [];
  let regexItems = [];

  showPicker(false, null);

  function showPicker(animate, errors) {
    const drop = h(
      'div',
      { class: 'gvu-drop', role: 'button', tabindex: '0', 'aria-label': '选择 GVU 包文件' },
      icon('file-import'),
      h('strong', {}, '拖入 GVU 包，或点击选择文件'),
      h('span', {}, 'JSON 文件'),
    );
    const choose = async () => {
      const file = await pickFile();
      if (file) await load(file);
    };
    drop
      .on('click', guarded('选择文件', choose))
      .on('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          guarded('选择文件', choose)();
        }
      })
      .on('dragover', event => {
        event.preventDefault();
        drop.addClass('is-over');
      })
      .on('dragleave drop', () => drop.removeClass('is-over'))
      .on('drop', event => {
        event.preventDefault();
        const file = event.originalEvent.dataTransfer?.files?.[0];
        if (file) guarded('读取文件', load)(file);
      });
    stage(
      view,
      animate,
      drop,
      errors && h('div', { style: 'margin-top: 16px' }, callout('is-err', 'circle-exclamation', h('div', { style: 'font-weight: 600' }, '无法导入'), h('ul', {}, errors.map(error => h('li', {}, error))))),
    );
  }

  async function load(file) {
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch (error) {
      showPicker(true, [`文件不是合法的 JSON：${error.message}`]);
      return;
    }
    const validation = validatePackage(raw);
    if (!validation.ok) {
      showPicker(true, validation.errors);
      return;
    }
    pkg = validation.pkg;
    const locations = currentLocations();
    location = pkg.正则.length > 0 ? locations.全局 : null;
    bookItems = planBooks(pkg);
    regexItems = planRegexes(pkg, location);
    showReview(true);
  }

  function packageHeader(extra) {
    return h(
      'div',
      { class: 'gvu-pkg-head' },
      h('div', {}, h('div', { class: 'gvu-pkg-name' }, pkg.名称), h('div', { class: 'gvu-pkg-meta' }, [pkg.版本 && `版本 ${pkg.版本}`, pkg.作者].filter(Boolean).join(' · '))),
      extra,
    );
  }

  function showReview(animate) {
    const itemsArea = h('div');
    const allowedArea = h('div');
    const locations = currentLocations();
    const renderItems = () => {
      itemsArea.empty().append(reviewItems());
      allowedArea.empty();
      if (location && !isLocationAllowed(location)) {
        allowedArea.append(
          h('div', { style: 'margin-top: 12px' }, callout('is-warn', 'triangle-exclamation', `该${location.类型}的正则尚未允许，导入后为“已安装、未启用”，请在正则面板中开启。`)),
        );
      }
    };
    stage(
      view,
      animate,
      packageHeader(button('重新选择', { kind: 'is-ghost is-small', iconName: 'arrow-rotate-left', onclick: () => showPicker(true, null) })),
      pkg.正则.length > 0 &&
        section(
          '正则放在',
          segmented(
            Object.entries(locations).map(([key, value]) => ({
              value: key,
              label: key,
              sub: value ? (value.类型 === '全局' ? '所有聊天' : value.目标) : '当前没有',
              disabled: !value,
            })),
            '全局',
            key => {
              location = locations[key];
              regexItems = planRegexes(pkg, location);
              renderItems();
            },
            'is-cards',
          ),
          allowedArea,
        ),
      section('将要写入', itemsArea),
      section(
        '',
        callout(
          '',
          'circle-info',
          h(
            'ul',
            {},
            h('li', {}, '世界书只导入，不挂载。'),
            pkg.正则.length > 0 && h('li', {}, '正则可以改变显示内容、发送给模型的提示词或保存的正文，查找和替换内容支持宏。'),
            pkg.正则.length > 0 && h('li', {}, '全局正则对所有聊天生效，与配对的世界书是否挂载无关。'),
            h('li', {}, '世界书中的 EJS 代码在提示词模板扩展启用时会执行。'),
            h('li', {}, '覆盖的内容无法通过 GVU 恢复。'),
          ),
        ),
      ),
    );
    renderItems();
    const start = button('导入', { kind: 'is-primary', iconName: 'file-import', onclick: guarded('导入', () => write(start)) });
    view.foot.append(
      h('span', { class: 'gvu-foot-info' }, [bookItems.length && `${bookItems.length} 本世界书`, regexItems.length && `${regexItems.length} 条正则`].filter(Boolean).join(' · ')),
      start,
    );
  }

  function rawToggle(value) {
    const raw = h('pre', { class: 'gvu-raw', hidden: true }, JSON.stringify(value, null, 2));
    const toggle = button(['原文', icon('chevron-down').addClass('gvu-chevron')], { kind: 'is-ghost is-small' });
    toggle.attr('aria-expanded', 'false').on('click', () => {
      const open = raw.prop('hidden');
      raw.prop('hidden', !open);
      toggle.attr('aria-expanded', String(open));
    });
    return { toggle, raw };
  }

  function reviewItems() {
    const regexNameOf = new Map(regexItems.map(item => [item.原名, item]));
    const bookSubs = [];
    const updateBookSubs = () => bookSubs.forEach(update => update());

    const bookRows = bookItems.map(item => {
      const name = h('div', { class: 'gvu-item-name' }, finalBookName(item));
      const sub = h('div', { class: 'gvu-item-sub' });
      const updateSub = () => {
        const paired = item.配对.map(original => finalRegexName(regexNameOf.get(original)));
        sub.empty().append(
          paired.length > 0 ? `配对：${paired.join('、')}` : '无配对正则',
          isOverwrite(item) && badge('覆盖后，已挂载它的聊天立即受影响', 'is-warn'),
        );
      };
      bookSubs.push(updateSub);
      updateSub();
      const { toggle, raw } = rawToggle(item.内容);
      const side = h('div', { class: 'gvu-item-side' }, toggle);
      if (item.existing) {
        side.prepend(
          segmented(
            [
              { value: 'rename', label: '改名' },
              { value: 'overwrite', label: '覆盖' },
            ],
            item.choice,
            choice => {
              item.choice = choice;
              name.text(finalBookName(item));
              updateSub();
            },
            'is-small',
          ),
        );
      } else side.prepend(badge('新建'));
      return h('div', { class: 'gvu-item' }, h('div', { class: 'gvu-item-main' }, icon('book').addClass('gvu-item-icon'), h('div', { class: 'gvu-item-text' }, name, sub), side), raw);
    });

    const regexRows = regexItems.map(item => {
      const name = h('div', { class: 'gvu-item-name' }, finalRegexName(item));
      const stageText = regexStage(item.regex);
      const sub = h(
        'div',
        { class: 'gvu-item-sub' },
        badge(stageText, stageText === '直接改写保存的正文' ? 'is-warn' : ''),
        item.regex.disabled && badge('已停用'),
      );
      const { toggle, raw } = rawToggle(item.regex);
      const side = h('div', { class: 'gvu-item-side' }, toggle);
      if (item.matches.length > 0) {
        const picker =
          item.matches.length > 1
            ? dropdown(
                item.matches.map(match => ({ label: `第 ${match.position} 条 · ${match.script.findRegex}` })),
                item.matchIndex,
                index => {
                  item.matchIndex = index;
                },
              )
            : null;
        picker?.toggle(item.choice === 'overwrite');
        side.prepend(
          segmented(
            [
              { value: 'rename', label: '改名' },
              { value: 'overwrite', label: item.matches.length > 1 ? `覆盖（同名 ${item.matches.length} 条）` : '覆盖' },
            ],
            item.choice,
            choice => {
              item.choice = choice;
              name.text(finalRegexName(item));
              picker?.toggle(choice === 'overwrite');
              updateBookSubs();
            },
            'is-small',
          ),
          picker,
        );
      } else side.prepend(badge('新建'));
      return h('div', { class: 'gvu-item' }, h('div', { class: 'gvu-item-main' }, icon('code').addClass('gvu-item-icon'), h('div', { class: 'gvu-item-text' }, name, sub), side), raw);
    });

    return h('div', { class: 'gvu-items' }, bookRows, regexRows);
  }

  async function write(start) {
    const plan = toPlan(bookItems, regexItems);
    updateRecord(pkg.名称, () => ({ 版本: pkg.版本, 作者: pkg.作者, 时间: new Date().toISOString(), 位置: location, 世界书: {}, 正则: {} }));
    start.prop('disabled', true).empty().append(icon('spinner').addClass('fa-spin'), '正在写入');
    view.body.find('button, input').prop('disabled', true);
    await writePending(pkg, plan, location);
    showResult(plan);
  }

  function showResult(plan) {
    const rows = [...plan.books.map(item => ['book', item]), ...plan.regexes.map(item => ['code', item])];
    const statusBadge = status =>
      ({ 已写入: badge([icon('check'), '已写入'], 'is-ok'), 未确认: badge([icon('question'), '未确认'], 'is-warn'), 未写入: badge([icon('xmark'), '未写入'], 'is-err') })[status];
    const done = rows.every(([, item]) => item.状态 === '已写入');
    stage(
      view,
      true,
      packageHeader(null),
      section(
        done ? '已全部写入' : '部分项目未完成',
        h(
          'div',
          { class: 'gvu-items' },
          rows.map(([iconName, item]) =>
            h(
              'div',
              { class: 'gvu-item' },
              h(
                'div',
                { class: 'gvu-item-main' },
                icon(iconName).addClass('gvu-item-icon'),
                h('div', { class: 'gvu-item-text' }, h('div', { class: 'gvu-item-name' }, item.名称), item.错误 && h('div', { class: 'gvu-item-sub' }, item.错误)),
                statusBadge(item.状态),
              ),
            ),
          ),
        ),
      ),
      location &&
        plan.regexes.length > 0 &&
        !isLocationAllowed(location) &&
        section('', callout('is-warn', 'triangle-exclamation', `正则已安装但尚未启用，请在正则面板中允许该${location.类型}的正则。`)),
    );
    if (done) {
      view.foot.append(h('span', { class: 'gvu-foot-info' }, '世界书需要自行挂载'), button('完成', { kind: 'is-primary', onclick: () => view.close() }));
      return;
    }
    const retry = button('重试未完成的项目', {
      kind: 'is-primary',
      iconName: 'rotate-right',
      onclick: guarded('重试', async () => {
        retry.prop('disabled', true);
        await writePending(pkg, plan, location);
        showResult(plan);
      }),
    });
    view.foot.append(h('span', { class: 'gvu-foot-info' }), button('关闭', { kind: 'is-ghost', onclick: () => view.close() }), retry);
  }
}

// ── 导入记录 ──

function formatTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
}

function renderRecords(view) {
  const bookNames = new Set(st().getWorldInfoNames());
  const records = Object.entries(readIndex()).sort(([, a], [, b]) => String(b.时间).localeCompare(String(a.时间)));
  if (records.length === 0) {
    view.body.append(h('div', { class: 'gvu-empty', style: 'padding: 72px 12px' }, icon('box-open'), '尚未导入 GVU 包'));
    return;
  }
  view.body.append(
    records.map(([name, record]) => {
      const regexIds = new Set(record.位置 ? readRegexes(record.位置).map(script => script.id) : []);
      const regexChip = original => {
        const regex = record.正则?.[original];
        if (!regex) return h('span', { class: 'gvu-chip is-static is-gone', title: '未写入' }, original);
        const exists = regexIds.has(regex.id);
        return h('span', { class: `gvu-chip is-static ${exists ? '' : 'is-gone'}`, title: exists ? null : '已不存在' }, regex.名称);
      };
      const books = Object.values(record.世界书 ?? {});
      const paired = new Set(books.flatMap(book => book.正则));
      const unpaired = Object.keys(record.正则 ?? {}).filter(original => !paired.has(original));
      return h(
        'div',
        { class: 'gvu-record' },
        h(
          'div',
          { class: 'gvu-record-head' },
          h('span', { class: 'gvu-record-name' }, name),
          h('span', { class: 'gvu-pkg-meta' }, [record.版本, record.作者].filter(Boolean).join(' · ')),
          h('span', { class: 'gvu-record-time' }, formatTime(record.时间)),
        ),
        books.map(book => {
          const exists = bookNames.has(book.名称);
          return h(
            'div',
            { class: 'gvu-record-line' },
            icon('book'),
            h(
              'div',
              {},
              h('span', { class: exists ? '' : 'gvu-gone' }, book.名称),
              !exists && h('span', { style: 'margin-left: 8px' }, badge('已不存在')),
              book.正则.length > 0 && h('div', { class: 'gvu-chips' }, book.正则.map(regexChip)),
            ),
          );
        }),
        unpaired.length > 0 &&
          h('div', { class: 'gvu-record-line' }, icon('code'), h('div', {}, h('span', { class: 'gvu-pkg-meta' }, '未配对的正则'), h('div', { class: 'gvu-chips' }, unpaired.map(regexChip)))),
        record.位置 && h('div', { class: 'gvu-record-line' }, icon('location-dot'), h('span', { class: 'gvu-pkg-meta' }, `正则位置：${locationLabel(record.位置)}`)),
      );
    }),
  );
}

// ── 面板 ──

let panelOpen = false;

/** 每次都写入最新样式：脚本更新后页面中可能残留旧版样式。 */
function ensurePackageStyle() {
  const style = $(`#${PACKAGE_STYLE_ID}`);
  if (style.length === 0) $('head').append($('<style>', { id: PACKAGE_STYLE_ID }).text(PACKAGE_CSS));
  else if (style.text() !== PACKAGE_CSS) style.text(PACKAGE_CSS);
}

function openPanel() {
  if (panelOpen) return;
  panelOpen = true;
  ensurePackageStyle();
  const tabs = { 打包: renderPack, 导入: renderImport, 记录: renderRecords };
  const body = h('div', { class: 'gvu-body' });
  const foot = h('div', { class: 'gvu-foot' });
  const view = { body, foot, close };
  const show = tab => {
    openDropdown?.close();
    body.empty().scrollTop(0);
    foot.empty();
    guarded(`显示${tab}`, tabs[tab])(view);
  };
  const panel = h(
    'div',
    { class: 'gvu-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': BUTTON_NAME, tabindex: '-1' },
    h(
      'div',
      { class: 'gvu-head' },
      h('div', { class: 'gvu-title' }, BUTTON_NAME),
      segmented(Object.keys(tabs).map(tab => ({ value: tab, label: tab })), '导入', show),
      h('button', { type: 'button', class: 'gvu-icon-btn', 'aria-label': '关闭', onclick: close }, icon('xmark')),
    ),
    body,
    foot,
  );
  const overlay = h('div', { class: 'gvu-overlay' }, panel);
  overlay.on('mousedown', event => {
    if (event.target === overlay[0]) close();
  });
  const onKey = event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (openDropdown) openDropdown.close();
    else close();
  };
  parentDocument.addEventListener('keydown', onKey, true);
  $(parentDocument.body).append(overlay);
  show('导入');
  parentWindow.requestAnimationFrame(() => overlay.addClass('is-open'));
  panel[0].focus();

  function close() {
    openDropdown?.close();
    parentDocument.removeEventListener('keydown', onKey, true);
    overlay.removeClass('is-open');
    setTimeout(() => overlay.remove(), reducedMotion() ? 0 : PANEL_CLOSE_MS);
    panelOpen = false;
  }
}

replaceScriptButtons([{ name: BUTTON_NAME, visible: true }]);
eventOn(getButtonEvent(BUTTON_NAME), guarded('GVU 包', openPanel));
