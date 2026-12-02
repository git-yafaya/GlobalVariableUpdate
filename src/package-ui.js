// GVU 包的酒馆端：脚本按钮、打包、导入（校验、选位置、处理重名、确认、写入核实、重试）与导入记录。
// guarded 定义在 runtime.js，构建时合并为同一文件
import { buildPackage, claimFreeName, nameKey, regexStage, validatePackage } from './package.js';

const BUTTON_NAME = 'GVU 包';
const INDEX_KEY = '导入记录';
const PACKAGE_STYLE_ID = 'gvu-package-style';
const DOWNLOAD_URL_LIFETIME_MS = 60_000;
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

const packageNotifier = globalThis.toastr ?? window.parent.toastr;
const st = () => (globalThis.SillyTavern ?? window.parent.SillyTavern).getContext();

function ensurePackageStyle() {
  if ($(`#${PACKAGE_STYLE_ID}`).length > 0) return;
  $('head').append(
    $('<style>', { id: PACKAGE_STYLE_ID }).text(`
.gvu-pkg { display: flex; flex-direction: column; gap: 12px; text-align: left; }
.gvu-pkg h4 { margin: 0; }
.gvu-pkg .gvu-list { display: flex; flex-direction: column; gap: 4px; padding-left: 8px; }
.gvu-pkg label { display: flex; align-items: center; gap: 6px; }
.gvu-pkg .gvu-muted { opacity: 0.7; }
.gvu-pkg pre { max-height: 240px; overflow: auto; white-space: pre-wrap; word-break: break-all; font-size: 0.85em; }
`),
  );
}

/** 所有内容都以文本插入：包来自他人，不能把其中的字符串当作 HTML。 */
const el = (tag, text, attributes) => $(`<${tag}>`, attributes).text(text ?? '');
const section = (title, ...children) => $('<div>').append(el('h4', title), $('<div class="gvu-list">').append(...children));
const checkbox = (text, value, checked = false) =>
  $('<label>').append($('<input type="checkbox">').val(value).prop('checked', checked), el('span', text));
const radio = (group, text, value, checked = false) =>
  $('<label>').append($('<input type="radio">').attr('name', group).val(value).prop('checked', checked), el('span', text));
const rawView = (title, value) => $('<details>').append(el('summary', title), el('pre', JSON.stringify(value, null, 2)));

async function popup(content, { ok = '确定', cancel = '取消', buttons = null } = {}) {
  const ctx = st();
  ensurePackageStyle();
  return ctx.callGenericPopup(content, ctx.POPUP_TYPE.TEXT, '', {
    okButton: ok,
    cancelButton: cancel,
    customButtons: buttons,
    wider: true,
    leftAlign: true,
    allowVerticalScrolling: true,
  });
}

const confirmed = result => result === st().POPUP_RESULT.AFFIRMATIVE;

function showErrors(title, errors) {
  return popup($('<div class="gvu-pkg">').append(section(title, ...errors.map(error => el('div', error)))), { ok: '关闭', cancel: false });
}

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
  if (location.类型 === '预设') return `预设：${location.api} · ${location.目标}`;
  return `角色：${location.目标}`;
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
  const response = await window.parent.fetch(url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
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

// ── 打包 ──

function packingSources() {
  const locations = currentLocations();
  return Object.values(locations)
    .filter(Boolean)
    .map(location => ({ location, scripts: readRegexes(location) }))
    .filter(source => source.scripts.length > 0);
}

function downloadJson(fileName, value) {
  const parent = window.parent;
  const url = parent.URL.createObjectURL(new parent.Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = parent.document.createElement('a');
  link.href = url;
  link.download = fileName;
  parent.document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => parent.URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

async function packFlow() {
  const ctx = st();
  const bookNames = ctx.getWorldInfoNames();
  const sources = packingSources();
  const meta = {
    名称: $('<input type="text" class="text_pole">'),
    版本: $('<input type="text" class="text_pole">').val('1.0.0'),
    作者: $('<input type="text" class="text_pole">'),
  };
  const form = $('<div class="gvu-pkg">').append(
    section('包', ...Object.entries(meta).map(([label, input]) => $('<label>').append(el('span', label), input))),
    section('世界书', ...bookNames.map(name => checkbox(name, name))).addClass('gvu-books'),
    ...sources.map((source, sourceIndex) =>
      section(`正则 · ${locationLabel(source.location)}`, ...source.scripts.map((script, index) => checkbox(script.scriptName, `${sourceIndex}:${index}`))).addClass(
        'gvu-regexes',
      ),
    ),
  );
  if (!confirmed(await popup(form, { ok: '下一步' }))) return;

  const books = form.find('.gvu-books input:checked').map((_i, input) => input.value).get();
  const regexes = form
    .find('.gvu-regexes input:checked')
    .map((_i, input) => {
      const [sourceIndex, index] = input.value.split(':').map(Number);
      return structuredClone(sources[sourceIndex].scripts[index]);
    })
    .get();
  if (books.length + regexes.length === 0) {
    packageNotifier?.warning('请至少勾选一本世界书或一条正则', 'GVU');
    return;
  }

  const pairing = new Map(books.map(name => [name, []]));
  if (books.length > 0 && regexes.length > 0) {
    const pairForm = $('<div class="gvu-pkg">').append(
      ...books.map(name =>
        section(`与「${name}」配对的正则`, ...regexes.map(regex => checkbox(regex.scriptName, regex.scriptName))).attr('data-book', name),
      ),
    );
    if (!confirmed(await popup(pairForm, { ok: '生成' }))) return;
    pairForm.children().each((_i, block) => {
      pairing.set($(block).attr('data-book'), $(block).find('input:checked').map((_j, input) => input.value).get());
    });
  }

  const worldbooks = [];
  for (const name of books) {
    const data = await ctx.loadWorldInfo(name);
    if (!data) throw new Error(`读取世界书「${name}」失败`);
    worldbooks.push({ name, data: structuredClone(data), regexNames: pairing.get(name) });
  }
  const packageName = meta.名称.val().trim() || books[0] || regexes[0].scriptName;
  const pkg = buildPackage({ 名称: packageName, 版本: meta.版本.val().trim(), 作者: meta.作者.val().trim() }, worldbooks, regexes);
  const result = validatePackage(pkg);
  if (!result.ok) {
    await showErrors('无法打包', result.errors);
    return;
  }
  downloadJson(`${packageName.replace(UNSAFE_FILE_CHARS, '_')}.json`, pkg);
}

// ── 导入 ──

function pickFile() {
  return new Promise(resolve => {
    const input = $('<input type="file" accept=".json,application/json">');
    input.on('change', async () => {
      const file = input[0].files?.[0];
      resolve(file ? await file.text() : null);
    });
    input.on('cancel', () => resolve(null));
    input[0].click();
  });
}

async function chooseLocation() {
  const locations = currentLocations();
  const form = $('<div class="gvu-pkg">').append(
    section(
      '包内正则放在',
      ...Object.entries(locations).map(([key, location]) => {
        const label = location ? locationLabel(location) : `${key}（当前没有可用的${key}）`;
        return radio('gvu-location', label, key, key === '全局').toggleClass('gvu-muted', !location).find('input').prop('disabled', !location).end();
      }),
    ),
  );
  if (!confirmed(await popup(form, { ok: '下一步' }))) return null;
  return locations[form.find('input[name="gvu-location"]:checked').val()] ?? null;
}

/** 生成写入计划；有重名时逐项询问覆盖还是改名。取消时返回 null。 */
async function resolveConflicts(pkg, location) {
  const ctx = st();
  const existingBooks = new Map(ctx.getWorldInfoNames().map(name => [nameKey(name), name]));
  const takenBooks = new Set([...existingBooks.keys(), ...pkg.世界书.map(book => nameKey(book.名称))]);
  const target = location ? readRegexes(location) : [];
  const takenRegexes = new Set([...target.map(script => nameKey(script.scriptName ?? '')), ...pkg.正则.map(regex => nameKey(regex.scriptName))]);

  const books = pkg.世界书.map(book => {
    const existing = existingBooks.get(nameKey(book.名称));
    return { 原名: book.名称, 内容: book.内容, existing, rename: existing ? claimFreeName(book.名称, takenBooks) : null };
  });
  const regexes = pkg.正则.map(regex => {
    const matches = target.filter(script => script.scriptName === regex.scriptName);
    return { 原名: regex.scriptName, regex, matches, rename: matches.length > 0 ? claimFreeName(regex.scriptName, takenRegexes) : null };
  });

  const conflicts = [...books.filter(book => book.existing), ...regexes.filter(regex => regex.matches.length > 0)];
  if (conflicts.length > 0) {
    const form = $('<div class="gvu-pkg">').append(
      ...books
        .filter(book => book.existing)
        .map((book, index) =>
          section(
            `世界书「${book.原名}」已存在`,
            radio(`gvu-book-${index}`, `改名为「${book.rename}」`, 'rename', true),
            radio(`gvu-book-${index}`, `覆盖「${book.existing}」`, 'overwrite'),
          ).attr('data-book', book.原名),
        ),
      ...regexes
        .filter(regex => regex.matches.length > 0)
        .map((regex, index) =>
          section(
            `正则「${regex.原名}」已存在于${locationLabel(location)}`,
            radio(`gvu-regex-${index}`, `改名为「${regex.rename}」`, 'rename', true),
            ...regex.matches.map((script, matchIndex) =>
              radio(
                `gvu-regex-${index}`,
                regex.matches.length > 1 ? `覆盖第 ${target.indexOf(script) + 1} 条：${script.findRegex}` : `覆盖「${script.scriptName}」`,
                String(matchIndex),
              ),
            ),
          ).attr('data-regex', regex.原名),
        ),
    );
    if (!confirmed(await popup(form, { ok: '下一步' }))) return null;
    for (const book of books.filter(item => item.existing)) {
      book.overwrite = form.find(`[data-book="${CSS.escape(book.原名)}"] input:checked`).val() === 'overwrite';
    }
    for (const regex of regexes.filter(item => item.matches.length > 0)) {
      const choice = form.find(`[data-regex="${CSS.escape(regex.原名)}"] input:checked`).val();
      regex.overwriteTarget = choice === 'rename' ? null : regex.matches[Number(choice)];
    }
  }

  return {
    books: books.map(book => ({
      原名: book.原名,
      内容: book.内容,
      覆盖: Boolean(book.overwrite),
      名称: book.overwrite ? book.existing : book.rename ?? book.原名,
      状态: '未写入',
    })),
    regexes: regexes.map(regex => ({
      原名: regex.原名,
      regex: regex.regex,
      覆盖: Boolean(regex.overwriteTarget),
      // 覆盖时沿用原有 ID 以保留顺序；新建时 ID 在计划中固定，重试时据此避免重复追加
      id: regex.overwriteTarget?.id ?? ctx.uuidv4(),
      名称: regex.overwriteTarget ? regex.overwriteTarget.scriptName : regex.rename ?? regex.原名,
      状态: '未写入',
    })),
  };
}

async function confirmPlan(pkg, plan, location) {
  const finalRegexName = new Map(plan.regexes.map(item => [item.原名, item.名称]));
  const pairedNames = book => pkg.世界书.find(item => item.名称 === book.原名).正则.map(name => finalRegexName.get(name));
  const content = $('<div class="gvu-pkg">').append(
    el('div', [pkg.名称, pkg.版本, pkg.作者].filter(Boolean).join(' · ')),
    plan.books.length > 0 &&
      section(
        '世界书（只导入，不挂载）',
        ...plan.books.map(book =>
          $('<div>').append(
            el('div', `${book.名称}：${book.覆盖 ? '覆盖，已挂载这本世界书的聊天会立即受影响' : '新建'}`),
            pairedNames(book).length > 0 && el('div', `配对正则：${pairedNames(book).join('、')}`, { class: 'gvu-muted' }),
            rawView('原始内容', book.内容),
          ),
        ),
      ),
    plan.regexes.length > 0 &&
      section(
        `正则 · ${locationLabel(location)}`,
        ...plan.regexes.map(item =>
          $('<div>').append(
            el('div', `${item.名称}：${item.覆盖 ? '覆盖' : '新建'} · ${regexStage(item.regex)}${item.regex.disabled ? ' · 已停用' : ''}`),
            rawView('原始内容', item.regex),
          ),
        ),
        !isLocationAllowed(location) && el('div', `该${location.类型}的正则尚未允许，导入后为“已安装、未启用”，请在正则面板中开启。`),
      ),
    section(
      '注意',
      el('div', '正则可以改变显示内容、发送给模型的提示词或保存的正文，查找和替换内容支持宏。'),
      el('div', '全局正则对所有聊天生效，与配对的世界书是否挂载无关。'),
      el('div', '世界书中的 EJS 代码在提示词模板扩展启用时会执行。'),
      el('div', '覆盖的内容无法通过 GVU 恢复。'),
    ),
  );
  return confirmed(await popup(content, { ok: '导入' }));
}

async function fetchWorldbook(name) {
  return postJson('/api/worldinfo/get', { name });
}

async function writeBook(pkg, book) {
  const ctx = st();
  try {
    await ctx.saveWorldInfo(book.名称, structuredClone(book.内容), true);
  } catch (error) {
    book.状态 = '未写入';
    book.错误 = error.message;
    return;
  }
  try {
    const saved = await fetchWorldbook(book.名称);
    book.状态 = JSON.stringify(saved) === JSON.stringify(book.内容) ? '已写入' : '未确认';
  } catch (error) {
    book.状态 = '未确认';
    book.错误 = error.message;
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

function resultView(plan) {
  const items = [...plan.books.map(book => ['世界书', book]), ...plan.regexes.map(item => ['正则', item])];
  return $('<div class="gvu-pkg">').append(
    ...['已写入', '未确认', '未写入'].flatMap(status => {
      const matched = items.filter(([, item]) => item.状态 === status);
      if (matched.length === 0) return [];
      return section(status, ...matched.map(([kind, item]) => el('div', `${kind}「${item.名称}」${item.错误 ? `：${item.错误}` : ''}`)));
    }),
  );
}

async function runPlan(pkg, plan, location) {
  updateRecord(pkg.名称, () => ({ 版本: pkg.版本, 作者: pkg.作者, 时间: new Date().toISOString(), 位置: location, 世界书: {}, 正则: {} }));
  for (;;) {
    for (const book of plan.books.filter(item => item.状态 !== '已写入')) await writeBook(pkg, book);
    if (plan.books.length > 0) await st().updateWorldInfoList();
    const pendingRegexes = plan.regexes.filter(item => item.状态 !== '已写入');
    if (pendingRegexes.length > 0) await writeRegexGroup(pkg, pendingRegexes, location);

    const done = [...plan.books, ...plan.regexes].every(item => item.状态 === '已写入');
    const result = await popup(resultView(plan), done ? { ok: '完成', cancel: false } : { ok: '重试未完成的项目', cancel: '关闭' });
    if (done || !confirmed(result)) return;
  }
}

async function importFlow() {
  const text = await pickFile();
  if (text === null) return;
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    await showErrors('无法导入', [`文件不是合法的 JSON：${error.message}`]);
    return;
  }
  const validation = validatePackage(raw);
  if (!validation.ok) {
    await showErrors('无法导入', validation.errors);
    return;
  }
  const pkg = validation.pkg;
  const location = pkg.正则.length > 0 ? await chooseLocation() : null;
  if (pkg.正则.length > 0 && !location) return;
  const plan = await resolveConflicts(pkg, location);
  if (!plan || !(await confirmPlan(pkg, plan, location))) return;
  await runPlan(pkg, plan, location);
}

// ── 导入记录 ──

async function indexFlow() {
  const ctx = st();
  const bookNames = new Set(ctx.getWorldInfoNames());
  const records = Object.entries(readIndex());
  const missing = exists => (exists ? '' : '（已不存在）');
  const content = $('<div class="gvu-pkg">').append(
    records.length === 0 && el('div', '尚未导入 GVU 包'),
    ...records.map(([name, record]) => {
      const regexIds = new Set(record.位置 ? readRegexes(record.位置).map(script => script.id) : []);
      const regexLine = original => {
        const regex = record.正则?.[original];
        return regex ? `${regex.名称}${missing(regexIds.has(regex.id))}` : `${original}（未写入）`;
      };
      const paired = new Set(Object.values(record.世界书 ?? {}).flatMap(book => book.正则));
      const unpaired = Object.keys(record.正则 ?? {}).filter(original => !paired.has(original));
      return section(
        [name, record.版本, record.作者].filter(Boolean).join(' · '),
        record.位置 && el('div', `正则位置：${locationLabel(record.位置)}`, { class: 'gvu-muted' }),
        ...Object.values(record.世界书 ?? {}).map(book =>
          $('<div>').append(
            el('div', `世界书「${book.名称}」${missing(bookNames.has(book.名称))}`),
            book.正则.length > 0 && el('div', `配对正则：${book.正则.map(regexLine).join('、')}`, { class: 'gvu-muted' }),
          ),
        ),
        unpaired.length > 0 && el('div', `未配对的正则：${unpaired.map(regexLine).join('、')}`),
      );
    }),
  );
  await popup(content, { ok: '关闭', cancel: false });
}

// ── 入口 ──

async function openPackageMenu() {
  const result = await popup(el('h3', BUTTON_NAME), { ok: false, cancel: '关闭', buttons: ['打包', '导入', '导入记录'] });
  const flows = { 2: packFlow, 3: importFlow, 4: indexFlow };
  await flows[result]?.();
}

replaceScriptButtons([{ name: BUTTON_NAME, visible: true }]);
eventOn(
  getButtonEvent(BUTTON_NAME),
  guarded('GVU 包', openPackageMenu),
);
