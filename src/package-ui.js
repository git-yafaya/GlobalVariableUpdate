// GVU 酒馆端界面：魔法棒入口、脚本按钮与面板（打包、导入、记录、数据与维护）。
// guarded 定义在 runtime.js，构建时合并为同一文件
import { MAX_PACKAGE_BYTES, buildPackage, claimFreeName, fileNameProblem, nameKey, regexStage, validatePackage } from './package.js';
import { PACKAGE_CSS } from './package-style.js';

const BUTTON_NAME = 'GVU 面板';
const PANEL_TITLE = 'GlobalVarUpdate';
const INDEX_KEY = '导入记录';
const PACKAGE_STYLE_ID = 'gvu-package-style';
const DOWNLOAD_URL_LIFETIME_MS = 60_000;
const PANEL_CLOSE_MS = 200;
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;
const SAVE_CHECK_INTERVAL_MS = 500;
const SAVE_CHECK_ATTEMPTS = 12;
// SillyTavern 世界书编辑器的延时保存为 1 秒（constants.js debounce_timeout.relaxed），多等一些再核对
const PENDING_SAVE_WAIT_MS = 1500;
// /api/settings/get 中各 API 命名预设的内容与名称字段
const PRESET_SETTING_KEYS = {
  openai: ['openai_settings', 'openai_setting_names'],
  textgenerationwebui: ['textgenerationwebui_presets', 'textgenerationwebui_preset_names'],
  kobold: ['koboldai_settings', 'koboldai_setting_names'],
  novel: ['novelai_settings', 'novelai_setting_names'],
};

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
    预设: presetName && isNamedPreset(presetManager, presetName) ? { 类型: '预设', api: presetManager.apiId, 目标: presetName } : null,
    角色: character ? { 类型: '角色', avatar: character.avatar, 目标: character.name } : null,
  };
}

/** 当前设置可能只是界面上的选项（如 KoboldAI 的 GUI 设置），没有可保存的命名预设。 */
function isNamedPreset(presetManager, name) {
  const names = presetManager?.getPresetList()?.preset_names;
  if (!names) return false;
  return Array.isArray(names) ? names.includes(name) : Object.hasOwn(names, name);
}

function locationLabel(location) {
  if (location.类型 === '全局') return '全局';
  if (location.类型 === '预设') return `预设 · ${location.目标}`;
  return `角色 · ${location.目标}`;
}

/** 读取目标位置当前的正则（内存）。角色列表中的卡片可能只是精简数据，写入前用 loadRegexes。 */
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
  // 用主页面的 SillyTavern：酒馆助手的同名函数先改内存再保存，且内存中已是该值时直接返回，
  // 上次保存失败后内存已是新值，重试便不会写到服务器；主页面的版本每次都只合并这一个字段（2026-12-03 实测）
  const host = parentWindow.SillyTavern.getContext();
  const index = host.characters.findIndex(character => character.avatar === location.avatar);
  if (index < 0) throw new Error(`找不到角色“${location.目标}”`);
  await host.writeExtensionField(index, 'regex_scripts', scripts);
}

async function postJson(url, body) {
  const response = await parentWindow.fetch(url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} 返回 ${response.status}`);
  return response.json();
}

/** 从服务器读取完整角色卡上的正则。 */
async function fetchCharacterRegexes(avatar) {
  const character = await postJson('/api/characters/get', { avatar_url: avatar });
  if (!character?.data) throw new Error('读取完整角色卡失败');
  const scripts = character.data.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}


/** 从服务器读回已保存的正则；读不到时抛出错误。 */
async function readSavedRegexes(location) {
  if (location.类型 === '角色') return fetchCharacterRegexes(location.avatar);
  const saved = await postJson('/api/settings/get', {});
  if (location.类型 === '全局') return JSON.parse(saved.settings)?.extension_settings?.regex ?? [];
  const keys = PRESET_SETTING_KEYS[location.api];
  if (!keys) throw new Error(`无法从服务器读回 ${location.api} 的预设`);
  const index = saved[keys[1]]?.indexOf(location.目标) ?? -1;
  if (index < 0) throw new Error(`服务器上没有预设“${location.目标}”`);
  const preset = saved[keys[0]][index];
  const scripts = (typeof preset === 'string' ? JSON.parse(preset) : preset)?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 用于生成计划和写入的正则列表，一律以服务器上的为准。 */
const loadRegexes = location => readSavedRegexes(location);

/** 全局与预设的写入要从本页内存保存整份设置或预设；本页与服务器不一致时（尚未保存的修改，或其他窗口改过）不能写。 */
function pageMatchesServer(location, server) {
  return location.类型 === '角色' || sameJson(readRegexes(location), server);
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 等到服务器上的正则与预期一致；全局设置是延时保存的，需要多读几次。 */
async function waitForSavedRegexes(location, expected) {
  let saved = [];
  for (let attempt = 0; attempt < SAVE_CHECK_ATTEMPTS; attempt += 1) {
    saved = await readSavedRegexes(location);
    if (sameJson(saved, expected)) break;
    await sleep(SAVE_CHECK_INTERVAL_MS);
  }
  return saved;
}

function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === '全局') return true;
  if (location.类型 === '预设') return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}

// ── 导入记录（脚本变量） ──

function readIndex() {
  const records = getVariables({ type: 'script' })?.[INDEX_KEY];
  return records && typeof records === 'object' ? records : {};
}

function updateRecord(packageName, mutate) {
  updateVariablesWith(
    variables => {
      const records = { ...(variables[INDEX_KEY] ?? {}) };
      records[packageName] = mutate(structuredClone(Object.hasOwn(records, packageName) ? records[packageName] : {}));
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: 'script' },
  );
}

// ── 导入计划与写入 ──

/** 服务器上的世界书名单；SillyTavern 刷新名单失败时不会报错，因此自己读取。 */
async function serverWorldNames() {
  const saved = await postJson('/api/settings/get', {});
  return Array.isArray(saved.world_names) ? saved.world_names : [];
}

const readBook = name => postJson('/api/worldinfo/get', { name });

/** @param {string[]} names 目标位置现有的世界书名称 */
function planBooks(pkg, names) {
  const existing = new Map(names.map(name => [nameKey(name), name]));
  const taken = new Set([...existing.keys(), ...pkg.世界书.map(book => nameKey(book.名称))]);
  return pkg.世界书.map(book => {
    const current = existing.get(nameKey(book.名称));
    const rename = current ? claimFreeName(book.名称, taken, candidate => !fileNameProblem(candidate, { reserveSuffix: false })) : null;
    // 编号用尽时只能覆盖
    return { 原名: book.名称, 内容: book.内容, 配对: book.正则, existing: current, rename, choice: current && !rename ? 'overwrite' : 'rename' };
  });
}

/** @param {object[]} target 目标位置当前的正则，来自 loadRegexes */
function planRegexes(pkg, target) {
  const taken = new Set([...target.map(script => nameKey(script.scriptName ?? '')), ...pkg.正则.map(regex => nameKey(regex.scriptName))]);
  return pkg.正则.map(regex => {
    const matches = target.flatMap((script, index) =>
      script.scriptName === regex.scriptName
        ? [{ script, position: index + 1, uniqueId: typeof script.id === 'string' && script.id !== '' && target.filter(other => other.id === script.id).length === 1 }]
        : [],
    );
    const rename = matches.length > 0 ? claimFreeName(regex.scriptName, taken) : null;
    // 编号用尽时只能覆盖
    return { 原名: regex.scriptName, regex, matches, rename, choice: matches.length > 0 && !rename ? 'overwrite' : 'rename', matchIndex: 0 };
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

/**
 * 确认时定下写入计划，之后界面上的改动不再影响它。正则的 ID 在此固定，重试时据此原地更新，避免重复追加；
 * 被覆盖的旧规则没有唯一 ID 时换用新 ID，并记下它确认时的内容和位置，写入时据此找回。
 */
function toPlan(bookItems, regexItems, regexBaseline) {
  const ctx = st();
  return {
    notices: new Set(),
    /** 预览时目标位置的整组正则；写入时目标须仍是这个样子，或是上次写入后的样子 */
    regexBaseline: structuredClone(regexBaseline),
    regexWritten: null,
    books: bookItems.map(item => ({
      原名: item.原名,
      内容: item.内容,
      覆盖: isOverwrite(item),
      // 被覆盖的世界书在预览时的内容：写入和重试前据此判断它是否在别处被改过
      基线: isOverwrite(item) ? item.基线 : undefined,
      名称: finalBookName(item),
      状态: '未写入',
    })),
    regexes: regexItems.map(item => {
      const match = isOverwrite(item) ? item.matches[item.matchIndex] : null;
      return {
        原名: item.原名,
        regex: item.regex,
        覆盖: Boolean(match),
        id: match?.uniqueId ? match.script.id : ctx.uuidv4(),
        original: match ? structuredClone(match.script) : null,
        position: match ? match.position - 1 : -1,
        名称: finalRegexName(item),
        状态: '未写入',
      };
    }),
  };
}

const mark = (item, 状态, 错误 = null) => Object.assign(item, { 状态, 错误 });

/**
 * 让页面使用服务器上的内容：更新 SillyTavern 的世界书缓存（它没有公开刷新接口，在主页面中加载同一个模块，
 * 得到的是页面正在使用的缓存实例），并重新载入正在编辑该书的编辑器，避免编辑器之后用旧内容把导入覆盖回去。
 * @param {object | null} saved 已从服务器读回的内容；读不到时清掉缓存，下次从服务器读取
 */
async function refreshWorldbookPage(plan, name, saved) {
  try {
    const moduleUrl = new URL('scripts/world-info.js', parentDocument.baseURI).href;
    const worldInfo = await new parentWindow.Function('url', 'return import(url)')(moduleUrl);
    if (saved) {
      if (worldInfo.worldInfoCache?.has(name)) worldInfo.worldInfoCache.set(name, structuredClone(saved));
    } else worldInfo.worldInfoCache?.delete(name);
    st().reloadWorldInfoEditor?.(name);
  } catch (error) {
    plan.notices.add(`世界书“${name}”的页面缓存未能刷新，请刷新页面后再编辑它：${error.message}`);
  }
}

/** 记录导入结果；记录失败不影响已写入的内容，只在结果中提示。 */
function recordSafely(plan, packageName, mutate) {
  try {
    updateRecord(packageName, mutate);
  } catch (error) {
    plan.notices.add(`导入记录未能更新：${error.message}`);
  }
}

/** 按实际文件名核对：名称归一后相同的另一本书（如 Café 与 Cafe）不算存在，读取不存在的书会得到空书。 */
async function bookOnServer(name) {
  return (await serverWorldNames()).includes(name) ? readBook(name) : null;
}

/**
 * 写入前的现状：同一份名单中按实际文件名找目标（读取不存在的书会得到空书），
 * 并看有没有名称归一后相同、拼写不同的另一本书：大小写不敏感的文件系统上写入会覆盖它。
 */
async function targetState(name) {
  const names = await serverWorldNames();
  const current = names.includes(name) ? await readBook(name) : null;
  return { current, clash: !current && names.some(other => nameKey(other) === nameKey(name)) };
}

/**
 * 写入一本世界书。首次写入和重试相同：先看服务器上的现状，只在目标仍是确认时的样子时写入。
 * 不用 saveWorldInfo(…, true)：它会取消 SillyTavern 所有世界书共用的延时保存，丢掉别的书尚未落盘的编辑。
 */
async function writeBook(plan, book) {
  let current;
  let clash;
  try {
    ({ current, clash } = await targetState(book.名称));
  } catch (error) {
    // 此前未确认的项目可能已经写入，读不到现状时不能改判为未写入
    mark(book, book.状态 === '未确认' ? '未确认' : '未写入', `读取目标失败：${error.message}`);
    return;
  }
  if (clash) {
    mark(book, '未写入', '已有名称只差大小写或重音的世界书，未写入');
    return;
  }
  if (!(current && sameJson(current, book.内容))) {
    if (book.覆盖 ? !current || !sameJson(current, book.基线) : current) {
      mark(book, '未写入', book.覆盖 ? '目标世界书已在别处修改或删除，未覆盖' : '已有同名世界书，未写入');
      return;
    }
    try {
      await postJson('/api/worldinfo/edit', { name: book.名称, data: book.内容 });
    } catch (error) {
      // 回执丢失时服务器可能已经写入，交给下面的读回判断
      console.warn('[GVU] 写入世界书的请求失败', error);
    }
  }
  let saved = null;
  try {
    saved = await bookOnServer(book.名称);
    if (saved && sameJson(saved, book.内容) && book.覆盖) {
      // 编辑器中尚未落盘的同书修改会在延时后保存，覆盖刚写入的内容；等它过去再核对一次
      await sleep(PENDING_SAVE_WAIT_MS);
      // 仍按名单核对：文件被删除时 SillyTavern 返回空书，内容可能恰好与包一致
      saved = await bookOnServer(book.名称);
    }
  } catch (error) {
    mark(book, '未确认', `读回失败：${error.message}`);
    await refreshWorldbookPage(plan, book.名称, null);
    return;
  }
  if (saved && sameJson(saved, book.内容)) mark(book, '已写入');
  else mark(book, '未确认', saved ? '服务器上的内容与包内不一致，可能被编辑器中尚未保存的修改覆盖' : '未出现在世界书列表中');
  await refreshWorldbookPage(plan, book.名称, saved);
}

/**
 * 在整组正则中找到计划项的位置：-1 表示追加。调用前已确认整组仍是预览时或上次写入后的样子：
 * 按 ID 找；被覆盖的旧规则没有唯一 ID 时，它仍在预览时的位置上。
 * @returns {{index: number} | {error: string}}
 */
function locateRegex(scripts, item, expected) {
  const byId = scripts.flatMap((script, index) => (script.id === item.id ? [index] : []));
  if (byId.length > 1) return { error: '目标位置有多条 ID 相同的正则，无法确定写入哪一条' };
  if (byId.length === 1) {
    const current = scripts[byId[0]];
    if (sameJson(current, expected) || (item.覆盖 && sameJson(current, item.original))) return { index: byId[0] };
    return { error: '该正则已在别处修改，未覆盖' };
  }
  if (!item.覆盖) return { index: -1 };
  if (sameJson(scripts[item.position], item.original)) return { index: item.position };
  return { error: '要覆盖的正则已被修改或删除' };
}

const expectedRegex = item => ({ ...structuredClone(item.regex), id: item.id, scriptName: item.名称 });

async function writeRegexGroup(pkg, plan, pendingItems, location) {
  let items = pendingItems;
  let scripts;
  try {
    scripts = structuredClone(await loadRegexes(location));
  } catch (error) {
    for (const item of items) mark(item, item.状态 === '未确认' ? '未确认' : '未写入', error.message);
    return;
  }
  if (plan.regexWritten && sameJson(scripts, plan.regexWritten)) {
    // 上次写入已落盘，只是读回失败或超时：直接确认，不再写
    for (const item of items) if (scripts.some(script => sameJson(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
    items = items.filter(item => item.状态 !== '已写入');
    if (items.length === 0) return;
  }
  if (!pageMatchesServer(location, scripts)) {
    for (const item of items) mark(item, item.状态 === '未确认' ? '未确认' : '未写入', '本页的正则与服务器上的不一致（可能有尚未保存的修改，或在其他窗口改过），请稍候或刷新页面后重试');
    return;
  }
  if (!sameJson(scripts, plan.regexBaseline) && !(plan.regexWritten && sameJson(scripts, plan.regexWritten))) {
    // 目标在确认后被别处改过：已在目标中的项目直接确认，其余不写，避免覆盖错项或重复追加
    for (const item of items) {
      if (scripts.some(script => sameJson(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
      else mark(item, '未写入', '目标位置的正则在确认后有变化，无法直接重试，请返回重新选择包导入');
    }
    return;
  }
  const before = structuredClone(scripts);
  const writing = [];
  for (const item of items) {
    if (!item.名称) {
      mark(item, '未写入', '没有可用的新名称');
      continue;
    }
    const expected = expectedRegex(item);
    const found = locateRegex(scripts, item, expected);
    if (found.error) {
      mark(item, '未写入', found.error);
      continue;
    }
    if (found.index >= 0) scripts[found.index] = expected;
    else scripts.push(expected);
    writing.push([item, expected]);
  }
  if (writing.length === 0) return;
  let writeError = null;
  try {
    // 交给宿主的是副本：全局正则数组会被页面原地修改，核对用的期望值不能随之变化
    await writeRegexes(location, structuredClone(scripts));
  } catch (error) {
    // 回执丢失时服务器可能已经写入，交给下面的读回判断
    writeError = error;
  }
  plan.regexWritten = structuredClone(scripts);
  let saved;
  try {
    saved = await waitForSavedRegexes(location, scripts);
  } catch (error) {
    for (const [item] of writing) mark(item, '未确认', error.message);
    return;
  }
  // 整组比较：其他正则被改动或顺序变化时，所有项目都标为未确认
  const othersIntact = sameJson(saved, scripts);
  for (const [item, expected] of writing) {
    if (othersIntact && saved.some(script => sameJson(script, expected))) confirmRegex(pkg, plan, item);
    else if (writeError && sameJson(saved, before)) mark(item, '未写入', writeError.message);
    // SillyTavern 保存角色字段遇到错误响应时不抛错，全局设置又是延时保存：服务器上没有变化时可能尚未保存或保存失败
    else if (sameJson(saved, before)) mark(item, '未确认', '服务器上的正则还没有变化，保存可能失败或尚未完成，请稍后重试');
    else mark(item, '未确认', '目标位置的正则与预期不一致');
  }
}

function confirmRegex(pkg, plan, item) {
  mark(item, '已写入');
  recordSafely(plan, pkg.名称, record => ({ ...record, 正则: { ...record.正则, [item.原名]: { 名称: item.名称, id: item.id } } }));
}

/** 写入计划中尚未确认的项目；可重复调用以重试，每一项写入前都会重新核对目标。 */
async function writePending(pkg, plan, location) {
  const books = plan.books.filter(item => item.状态 !== '已写入');
  for (const book of books) {
    await writeBook(plan, book);
    if (book.状态 !== '已写入') continue;
    const paired = pkg.世界书.find(item => item.名称 === book.原名).正则;
    recordSafely(plan, pkg.名称, record => ({ ...record, 世界书: { ...record.世界书, [book.原名]: { 名称: book.名称, 正则: paired } } }));
  }
  if (books.length > 0) {
    try {
      await st().updateWorldInfoList();
    } catch (error) {
      plan.notices.add(`世界书列表未能刷新，请刷新页面：${error.message}`);
    }
  }
  const regexes = plan.regexes.filter(item => item.状态 !== '已写入');
  if (regexes.length === 0) return;
  await writeRegexGroup(pkg, plan, regexes, location);
  if (regexes.some(item => item.状态 === '已写入')) await refreshRegexView(plan, location);
}

/** 柏宝箱接管正则列表后，聊天载入时只同步角色正则，全局和预设正则要刷新页面才显示 */
const SELF_SYNCED_REGEX_LIST = '.bai-bai-regex-vue-list';

/** 重新载入当前聊天：SillyTavern 未公开刷新正则页面的接口，正则扩展在聊天载入时重绘列表，已显示的楼层也随之按新正则渲染（设计草稿第十二节第 11 项补充）。 */
async function refreshRegexView(plan, location) {
  if (parentDocument.body.dataset.generating === 'true') {
    plan.notices.add('正则未出现，请在回复生成结束后刷新页面');
    return;
  }
  try {
    await st().reloadCurrentChat();
  } catch (error) {
    console.warn('[GVU] 导入正则后重新载入聊天失败', error);
    plan.notices.add('正则未出现，请刷新页面');
    return;
  }
  if (location.类型 !== '角色' && parentDocument.querySelector(SELF_SYNCED_REGEX_LIST)) plan.notices.add('正则未出现，请刷新页面');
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

async function packingSources() {
  const sources = [];
  for (const location of Object.values(currentLocations()).filter(Boolean)) {
    try {
      const scripts = await loadRegexes(location);
      if (scripts.length > 0) sources.push({ location, scripts });
    } catch (error) {
      packageNotifier?.warning(`读取${locationLabel(location)}的正则失败：${error.message}`, 'GVU');
    }
  }
  return sources;
}

async function renderPack(view) {
  const ctx = st();
  const books = new Set();
  const regexes = new Map();
  const pairing = new Map();
  const generation = view.generation;
  const sources = await packingSources();
  if (view.generation !== generation) return;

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
      if (!data) throw new Error(`读取世界书“${name}”失败`);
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
  let writing = false;
  let pkg = null;
  let location = null;
  let bookItems = [];
  let regexItems = [];
  /** 生成正则计划时目标位置的整组正则；写入前据此判断目标是否在别处被改过 */
  let regexBaseline = [];
  /** 预览的序号：选包、切换位置和重新确认都生成新的预览，只采用最后发起的一次 */
  let previewSeq = 0;
  // 异步结果回来时用户可能已切到别的页
  const generation = view.generation;
  const isLatest = seq => seq === previewSeq && view.generation === generation;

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

  /** 读取并校验包文件；从选择文件起就分配序号，先选的大文件读完时不会盖过后选的包。 */
  async function load(file) {
    const seq = ++previewSeq;
    const fail = errors => isLatest(seq) && showPicker(true, errors);
    if (file.size > MAX_PACKAGE_BYTES) {
      fail([`文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，无法导入`]);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch (error) {
      fail([`读取文件失败：${error.message}`]);
      return;
    }
    let raw;
    try {
      raw = JSON.parse(text);
    } catch (error) {
      fail([`文件不是合法的 JSON：${error.message}`]);
      return;
    }
    const validation = validatePackage(raw);
    if (!validation.ok) {
      fail(validation.errors);
      return;
    }
    if (await preview(validation.pkg, validation.pkg.正则.length > 0 ? currentLocations().全局 : null, seq)) showReview(true, null);
  }

  /**
   * 按服务器上的现状生成整份预览：包、位置、各项计划和覆盖目标的现有内容读完后一起替换，
   * 界面上不会出现标题是一个包、内容是另一个包的组合。期间又发起了新的预览时作废。
   * @returns {Promise<boolean>} 是否已采用
   */
  async function preview(nextPkg, nextLocation, seq = ++previewSeq) {
    const nextBooks = planBooks(nextPkg, await serverWorldNames());
    // 覆盖时以预览时的内容为准：之后在别处改过的书不会被当作获准覆盖的原版
    for (const item of nextBooks.filter(book => book.existing)) item.基线 = await readBook(item.existing);
    const baseline = nextLocation ? await loadRegexes(nextLocation) : [];
    const nextRegexes = planRegexes(nextPkg, baseline);
    if (!isLatest(seq)) return false;
    [pkg, location, bookItems, regexBaseline, regexItems] = [nextPkg, nextLocation, nextBooks, baseline, nextRegexes];
    return true;
  }

  function packageHeader(extra, shown = pkg) {
    return h(
      'div',
      { class: 'gvu-pkg-head' },
      h('div', {}, h('div', { class: 'gvu-pkg-name' }, shown.名称), h('div', { class: 'gvu-pkg-meta' }, [shown.版本 && `版本 ${shown.版本}`, shown.作者].filter(Boolean).join(' · '))),
      extra,
    );
  }

  /** @param {string | null} notice 重新生成计划的原因，显示在顶部 */
  function showReview(animate, notice) {
    // 写入前的核对完成时用户可能已切到别的页或关闭了面板
    if (view.generation !== generation) return;
    const itemsArea = h('div');
    const allowedArea = h('div');
    const locations = currentLocations();
    // 预览所用的位置已不在可选位置中（如期间换了角色）：不选中任何位置，选好之前不能导入
    const locationKey = location ? (Object.keys(locations).find(key => locations[key] && sameJson(locations[key], location)) ?? null) : '全局';
    const renderItems = () => {
      itemsArea.empty().append(reviewItems());
      allowedArea.empty();
      if (location && !isLocationAllowed(location)) {
        allowedArea.append(
          h(
            'div',
            { style: 'margin-top: 12px' },
            callout('is-warn', 'triangle-exclamation', `尚未允许该${location.类型}的正则，导入后处于“已安装、未启用”状态，请在正则面板中勾选允许。`),
          ),
        );
      }
    };
    stage(
      view,
      animate,
      packageHeader(
        button('重新选择', {
          kind: 'is-ghost is-small',
          iconName: 'arrow-rotate-left',
          onclick: () => {
            // 在途的位置读取和预览一并作废
            previewSeq += 1;
            showPicker(true, null);
          },
        }),
      ),
      (notice || locationKey === null) &&
        h('div', { style: 'margin-bottom: 20px' }, callout('is-warn', 'triangle-exclamation', notice ?? '原先选择的正则位置已不可用，请重新选择。')),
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
            locationKey,
            guarded('选择位置', async key => {
              // 读完目标再切换，读取期间不能导入；连续切换时只认最后一次
              const seq = ++previewSeq;
              view.foot.find('.gvu-btn.is-primary').prop('disabled', true);
              // 读取期间用户仍可改世界书的覆盖或改名，读完后按那时的选择保留
              const shownItems = bookItems;
              let adopted;
              try {
                adopted = await preview(pkg, locations[key], seq);
              } catch (error) {
                // 回到上一份完整的预览，选中的位置也随之复原；已有更新的操作时不动界面
                if (isLatest(seq)) showReview(false, null);
                throw error;
              }
              if (!adopted) return;
              const bookChoices = new Map(shownItems.map(item => [item.原名, item.choice]));
              for (const item of bookItems) if (item.rename && bookChoices.has(item.原名)) item.choice = bookChoices.get(item.原名);
              // 按最新的可选位置整页重绘：读取期间换了角色时，界面如实显示所选位置已不可用
              showReview(false, null);
            }),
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
            pkg.世界书.length > 0 && h('li', {}, '世界书只导入，不挂载。'),
            pkg.正则.length > 0 && h('li', {}, '正则可以改变显示内容、发送给模型的提示词或保存的正文，查找和替换内容支持宏。'),
            pkg.正则.length > 0 && h('li', {}, '全局正则对所有聊天生效，与配对的世界书是否挂载无关。'),
            pkg.世界书.length > 0 && h('li', {}, '世界书中的 EJS 代码在提示词模板扩展启用时会执行。'),
            h('li', {}, '覆盖的内容无法通过 GVU 恢复。'),
          ),
        ),
      ),
    );
    renderItems();
    const start = button('导入', { kind: 'is-primary', iconName: 'file-import', disabled: locationKey === null, onclick: guarded('导入', () => write(start)) });
    view.foot.append(
      h('span', { class: 'gvu-foot-info' }, [bookItems.length && `${bookItems.length} 本世界书`, regexItems.length && `${regexItems.length} 条正则`].filter(Boolean).join(' · ')),
      start,
    );
  }

  /** 原文在第一次展开时才格式化，避免大包在确认页卡顿。 */
  function rawToggle(value) {
    const raw = h('pre', { class: 'gvu-raw', hidden: true });
    const toggle = button(['原文', icon('chevron-down').addClass('gvu-chevron')], { kind: 'is-ghost is-small' });
    toggle.attr('aria-expanded', 'false').on('click', () => {
      const open = raw.prop('hidden');
      if (open && raw.text() === '') raw.text(JSON.stringify(value, null, 2));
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
        // 名称来自包，作为文本插入
        sub.empty().append(
          h('span', {}, paired.length > 0 ? `配对：${paired.join('、')}` : '无配对正则'),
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
              { value: 'rename', label: '改名', disabled: !item.rename },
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
              { value: 'rename', label: '改名', disabled: !item.rename },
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

  /** 写入前重新读取目标：确认后若有同名世界书出现、被覆盖的目标消失，或目标位置的正则有变化，需重新确认。 */
  async function targetsChanged(plan, target, baseline) {
    const names = new Set((await serverWorldNames()).map(nameKey));
    const bookChanged = plan.books.some(book => (book.覆盖 ? !names.has(nameKey(book.名称)) : names.has(nameKey(book.名称))));
    return bookChanged || (target !== null && !sameJson(await loadRegexes(target), baseline));
  }

  async function write(start) {
    if (writing) return;
    writing = true;
    // 点击时立即冻结计划、包和位置，之后界面上的改动和尚未完成的预览都不影响这次写入
    previewSeq += 1;
    view.body.find('button, input').prop('disabled', true);
    start.prop('disabled', true);
    const [frozenPkg, frozenLocation] = [pkg, location];
    let plan = null;
    try {
      plan = toPlan(bookItems, regexItems, regexBaseline);
      await writeConfirmed(start, plan, frozenPkg, frozenLocation);
    } catch (error) {
      // 恢复可操作的界面：尚未开始写入时回到预览，否则显示结果以便重试
      if (plan?.started) showOutcome(plan, frozenPkg, frozenLocation);
      else showReview(false, null);
      throw error;
    } finally {
      writing = false;
    }
  }

  async function writeConfirmed(start, plan, frozenPkg, frozenLocation) {
    // 预览后换了角色等：所选位置已不可用，回到预览，界面会提示重新选择
    if (frozenLocation && !Object.values(currentLocations()).some(value => value && sameJson(value, frozenLocation))) {
      showReview(false, null);
      return;
    }
    if (await targetsChanged(plan, frozenLocation, plan.regexBaseline)) {
      const locations = currentLocations();
      const stillAvailable = !frozenLocation || Object.values(locations).some(value => value && sameJson(value, frozenLocation));
      await preview(frozenPkg, stillAvailable ? frozenLocation : locations.全局);
      showReview(
        true,
        `确认后目标位置发生了变化（可能在其他窗口中导入或修改了同名项目），已按最新情况重新生成${stillAvailable ? '' : '，正则位置已改为全局'}，请再次确认。`,
      );
      return;
    }
    plan.started = true;
    updateRecord(frozenPkg.名称, () => ({ 版本: frozenPkg.版本, 作者: frozenPkg.作者, 时间: new Date().toISOString(), 位置: frozenLocation, 世界书: {}, 正则: {} }));
    start.empty().append(icon('spinner').addClass('fa-spin'), '正在写入');
    await writePending(frozenPkg, plan, frozenLocation);
    showOutcome(plan, frozenPkg, frozenLocation);
  }

  /** 写入结束：仍在本页时显示结果；用户已切到别的页或关闭了面板时改用通知，不覆盖当前内容。 */
  function showOutcome(plan, frozenPkg, frozenLocation) {
    if (view.generation === generation) {
      showResult(plan, frozenPkg, frozenLocation);
      return;
    }
    const done = [...plan.books, ...plan.regexes].every(item => item.状态 === '已写入');
    const summary = done ? `“${frozenPkg.名称}”已全部写入` : `“${frozenPkg.名称}”有项目未完成写入，请重新导入`;
    packageNotifier?.[done ? 'success' : 'warning']([summary, ...plan.notices].join('。'), 'GVU');
  }

  function showResult(plan, frozenPkg, frozenLocation) {
    const rows = [...plan.books.map(item => ['book', item]), ...plan.regexes.map(item => ['code', item])];
    const statusBadge = status =>
      ({ 已写入: badge([icon('check'), '已写入'], 'is-ok'), 未确认: badge([icon('question'), '未确认'], 'is-warn'), 未写入: badge([icon('xmark'), '未写入'], 'is-err') })[status];
    const done = rows.every(([, item]) => item.状态 === '已写入');
    stage(
      view,
      true,
      packageHeader(null, frozenPkg),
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
      plan.notices.size > 0 && section('', callout('is-warn', 'triangle-exclamation', h('ul', {}, [...plan.notices].map(notice => h('li', {}, notice))))),
      frozenLocation &&
        plan.regexes.length > 0 &&
        !isLocationAllowed(frozenLocation) &&
        section('', callout('is-warn', 'triangle-exclamation', `正则已安装但尚未启用，请在正则面板中勾选允许该${frozenLocation.类型}的正则。`)),
    );
    if (done) {
      view.foot.append(
        h('span', { class: 'gvu-foot-info' }, plan.books.length > 0 ? '世界书需要自行挂载' : '全部项目已写入'),
        button('完成', { kind: 'is-primary', onclick: () => view.close() }),
      );
      return;
    }
    const retry = button('重试未完成的项目', {
      kind: 'is-primary',
      iconName: 'rotate-right',
      onclick: guarded('重试', async () => {
        retry.prop('disabled', true);
        await writePending(frozenPkg, plan, frozenLocation);
        showOutcome(plan, frozenPkg, frozenLocation);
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

/** 每条记录目标位置当前的正则 ID；读取失败时为 null，此时不判断是否已删除。 */
async function existingRegexIds(location) {
  if (!location) return new Set();
  try {
    return new Set((await loadRegexes(location)).map(script => script.id));
  } catch (error) {
    console.warn('[GVU] 读取导入记录的正则位置失败', error);
    return null;
  }
}

async function renderRecords(view) {
  const generation = view.generation;
  // 页面名单刷新失败时不会报错，以服务器为准；读不到时不判断世界书是否还在
  const bookNames = await serverWorldNames().then(
    names => new Set(names),
    () => null,
  );
  if (view.generation !== generation) return;
  const records = Object.entries(readIndex()).sort(([, a], [, b]) => String(b.时间).localeCompare(String(a.时间)));
  if (records.length === 0) {
    view.body.append(h('div', { class: 'gvu-empty', style: 'padding: 72px 12px' }, icon('box-open'), '尚未导入 GVU 包'));
    return;
  }
  const regexIdsByRecord = await Promise.all(records.map(([, record]) => existingRegexIds(record.位置)));
  if (view.generation !== generation) return;
  view.body.append(
    records.map(([name, record], recordIndex) => {
      const regexIds = regexIdsByRecord[recordIndex];
      const regexChip = original => {
        const regex = record.正则?.[original];
        if (!regex) return h('span', { class: 'gvu-chip is-static is-gone', title: '未写入' }, original);
        const exists = regexIds === null || regexIds.has(regex.id);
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
          const exists = bookNames === null || bookNames.has(book.名称);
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

// ── 数据 ──

/**
 * 对标 MVU 的修复按钮：重新处理最新一楼、从某楼起重演、重新读取初始变量、清除旧楼层的数据。
 * 结果用提示告知；清除旧楼层在底栏确认。
 */
// ── 维护操作：面板“数据”页和脚本按钮共用 ──

const CLEAR_OLD_WARNING = '只保留最近两个有数据的楼层，更早楼层的 GVU 数据将被删除，需要时按正文重建';

function notifyReplay({ floors }, single = false) {
  if (floors === 0) packageNotifier?.info(single ? '最新一楼不是 AI 回复' : '所选范围内没有 AI 回复', 'GVU');
  else packageNotifier?.success(`已重算 ${floors} 个楼层`, 'GVU');
}

/** 改写楼层数据前在居中弹窗中确认，写明影响范围。 */
async function confirmAction(text) {
  const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = SillyTavern;
  return (await callGenericPopup(text, POPUP_TYPE.CONFIRM)) === POPUP_RESULT.AFFIRMATIVE;
}

async function reprocessLatest() {
  const last = lastMessageId();
  if (last >= 0 && !(await confirmAction(`将按正文重算第 ${last} 楼的 GVU 数据，确定继续吗？`))) return;
  notifyReplay(await replayFloors(last), true);
}

async function replayFrom(start) {
  const last = lastMessageId();
  // 楼层不合法时不确认，直接交给 replayFloors 报错
  const valid = Number.isInteger(start) && start >= 0 && start <= last;
  if (valid && !(await confirmAction(`将从第 ${start} 楼起按正文重算 ${last - start + 1} 个楼层的 GVU 数据，确定继续吗？`))) return;
  notifyReplay(await replayFloors(start));
}

async function reloadInit() {
  const { loaded, initialized, problems } = await reloadInitialData();
  if (loaded.length === 0 && problems.length === 0) packageNotifier?.info('当前聊天没有挂载 GVU 世界书', 'GVU');
  else if (initialized.length > 0) packageNotifier?.success(`已初始化 ${initialized.join('、')}`, 'GVU');
  else if (problems.length === 0) packageNotifier?.info(`${loaded.join('、')} 均已有数据`, 'GVU');
}

async function clearOld() {
  if (!(await confirmAction(`${CLEAR_OLD_WARNING}。确定清理吗？`))) return;
  const { changed, keptFrom } = await clearOldFloors();
  if (keptFrom === null) packageNotifier?.info('有数据的楼层不足两个，无需清理', 'GVU');
  else packageNotifier?.success(`已清理第 ${keptFrom} 楼之前 ${changed} 条候选回复的 GVU 数据`, 'GVU');
}

/** 维护操作的错误（如生成中、楼层越界）直接提示原因。 */
const maintenance = (name, task) =>
  guarded(name, async (...args) => {
    try {
      await task(...args);
    } catch (error) {
      packageNotifier?.error(error.message, 'GVU');
    }
  });

/** 楼层输入框为空时从第 0 楼开始。 */
const floorOf = text => (String(text ?? '').trim() === '' ? 0 : Number(text));

function maintenanceSection(view, generation) {
  const run = (name, task) =>
    maintenance(name, async event => {
      const trigger = event.currentTarget;
      trigger.disabled = true;
      try {
        await task();
      } finally {
        if (view.generation === generation) view.reload();
      }
    });
  const start = h('input', { class: 'gvu-input', type: 'number', min: '0', step: '1', placeholder: '0', 'aria-label': '起始楼层，留空从第 0 楼开始' });
  const tool = (name, ...controls) => h('div', { class: 'gvu-tool' }, h('span', { class: 'gvu-tool-name' }, name), ...controls);
  return section(
    '维护',
    h(
      'div',
      { class: 'gvu-tools' },
      tool('重新处理变量', button('处理', { kind: 'is-small', iconName: 'rotate-right', onclick: run('重新处理变量', reprocessLatest) })),
      tool(
        '重演楼层',
        start,
        button('重演', { kind: 'is-small', iconName: 'clock-rotate-left', onclick: run('重演楼层', () => replayFrom(floorOf(start.val()))) }),
      ),
      tool('重新读取初始变量', button('读取', { kind: 'is-small', iconName: 'file-import', onclick: run('重新读取初始变量', reloadInit) })),
      tool('清除旧楼层变量', button('清理', { kind: 'is-small', iconName: 'broom', onclick: run('清除旧楼层变量', clearOld) })),
    ),
  );
}

/** 选择输入框上方显示哪些 GVU 脚本按钮，与脚本设置中的显示开关是同一份数据。 */
function scriptButtonsSection() {
  const visible = new Map(getScriptButtons().map(({ name, visible }) => [name, visible]));
  const setVisible = (name, on) => replaceScriptButtons(getScriptButtons().map(entry => (entry.name === name ? { ...entry, visible: on } : entry)));
  const rows = [BUTTON_NAME, ...Object.keys(MAINTENANCE_BUTTONS)].map(name => {
    const row = selectRow(name, maintenance('脚本按钮', on => setVisible(name, on)));
    return visible.get(name) ? row.addClass('is-on').attr('aria-checked', 'true') : row;
  });
  return section('脚本按钮', h('div', { class: 'gvu-tools is-list' }, rows));
}

/** 回复下方是否显示各 ID 的原始数据，供调试或没有状态栏的世界书查看。 */
function dataDisplaySection() {
  const row = selectRow('在回复下方显示数据', maintenance('显示数据', setDataDisplay));
  if (isDataDisplayOn()) row.addClass('is-on').attr('aria-checked', 'true');
  return section('显示', h('div', { class: 'gvu-tools is-list' }, row));
}

/** 列出当前聊天已登记的 ID，清除选中的 ID（设计草稿第十一节）；仍生效的 ID 不能选。 */
async function renderStoredData(view) {
  const generation = view.generation;
  const chatKey = currentChatKey();
  const { ids: stored, blocked, unsaved } = await listStoredIds();
  if (view.generation !== generation) return;
  if (unsaved.length > 0) {
    const retry = button('重新保存', {
      kind: 'is-small',
      iconName: 'rotate-right',
      onclick: guarded('保存聊天', async () => {
        retry.prop('disabled', true);
        try {
          const saved = await retryClearSave(chatKey);
          if (!saved) packageNotifier?.error('聊天仍未保存成功，请稍后再试', 'GVU');
        } finally {
          if (view.generation === generation) view.reload();
        }
      }),
    });
    view.body.append(
      h(
        'div',
        { style: 'margin-bottom: 14px' },
        callout('is-warn', 'triangle-exclamation', h('div', {}, `已在本页清除 ${unsaved.join('、')}，但聊天尚未确认保存，重新打开聊天前请保存。`), h('div', { style: 'margin-top: 8px' }, retry)),
      ),
    );
  }
  if (blocked) view.body.append(h('div', { style: 'margin-bottom: 14px' }, callout('is-err', 'circle-exclamation', blocked)));
  if (stored.length === 0) {
    view.body.append(
      h('div', { class: 'gvu-empty', style: 'padding: 48px 12px' }, icon('database'), '当前聊天没有 GVU 数据'),
      h('div', { style: 'margin-top: 18px' }, maintenanceSection(view, generation)),
      h('div', { style: 'margin-top: 18px' }, scriptButtonsSection()),
      h('div', { style: 'margin-top: 18px' }, dataDisplaySection()),
    );
    return;
  }
  const selected = new Set();
  const clear = button('清除', { kind: 'is-danger', iconName: 'trash-can', disabled: true, onclick: guarded('清除数据', () => clearSelected()) });
  const rows = stored.map(({ id, floors, active }) => {
    const meta = h('span', { class: 'gvu-row-meta' }, `${floors} 层`);
    if (active || blocked) {
      return h(
        'div',
        { class: 'gvu-row is-disabled', 'aria-disabled': 'true', title: active ? '所在世界书仍生效，取消挂载后才能清除' : blocked, 'data-name': id.toLowerCase() },
        h('span', { class: 'gvu-check' }),
        h('span', { class: 'gvu-row-name' }, id),
        active && badge('生效中'),
        meta,
      );
    }
    const row = selectRow(id, on => {
      if (on) selected.add(id);
      else selected.delete(id);
      list.setCount(selected.size);
      clear.prop('disabled', selected.size === 0);
    });
    return row.append(meta);
  });
  const list = column('当前聊天的数据', rows, '搜索 ID', '');
  view.body.append(
    list.element,
    h('div', { style: 'margin-top: 24px' }, maintenanceSection(view, generation)),
    h('div', { style: 'margin-top: 18px' }, scriptButtonsSection()),
    h('div', { style: 'margin-top: 18px' }, dataDisplaySection()),
  );
  view.foot.empty().append(h('span', { class: 'gvu-foot-info' }), clear);

  async function clearSelected() {
    const ids = [...selected];
    if (!(await confirmAction(`将删除 ${ids.join('、')} 在本聊天全部楼层和候选回复中的数据，无法恢复。确定清除吗？`))) return;
    clear.prop('disabled', true);
    try {
      const { changed, saved } = await clearStoredIds(ids, chatKey);
      if (saved) packageNotifier?.success(`已清除 ${ids.join('、')}，共 ${changed} 条候选回复的数据`, 'GVU');
      else packageNotifier?.warning('已在本页清除，但聊天尚未确认保存', 'GVU');
    } finally {
      if (view.generation === generation) view.reload();
    }
  }
}

// ── 面板 ──

let panelOpen = false;
/** 立即关闭当前打开的面板；没有打开时为 null。 */
let closeOpenPanel = null;

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  const tabs = { 打包: renderPack, 导入: renderImport, 记录: renderRecords, 数据: renderStoredData };
  const body = h('div', { class: 'gvu-body' });
  const foot = h('div', { class: 'gvu-foot' });
  const view = { body, foot, close, reload: () => show(current) };
  let current = '导入';
  const show = tab => {
    current = tab;
    // 异步渲染的页面据此判断用户是否已切到别的页
    view.generation = (view.generation ?? 0) + 1;
    openDropdown?.close();
    body.empty().scrollTop(0);
    foot.empty();
    guarded(`显示${tab}`, tabs[tab])(view);
  };
  const panel = h(
    'div',
    { class: 'gvu-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': PANEL_TITLE, tabindex: '-1' },
    h(
      'div',
      { class: 'gvu-head' },
      h('div', { class: 'gvu-title' }, PANEL_TITLE),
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
  // SillyTavern 在 body 上监听拖放，把拖入的文件当作角色卡导入：面板打开时拖到任何位置都不能传上去
  overlay.on('dragover drop', event => {
    event.preventDefault();
    event.stopPropagation();
  });
  const previousFocus = parentDocument.activeElement;
  // SillyTavern 自己的弹窗（<dialog>，如导入后询问是否允许角色正则）浮在面板之上，焦点要能进去
  const inHostDialog = element => Boolean(element?.closest?.('dialog'));
  const onKey = event => {
    // 按键交给弹窗自己处理：否则在确认框里按 Esc 会连面板一起关掉
    if (inHostDialog(event.target)) return;
    if (event.key === 'Tab') {
      trapTab(event);
      return;
    }
    // 输入法组字时按 Esc 是取消候选词，不关闭面板
    if (event.key !== 'Escape' || event.isComposing) return;
    event.stopPropagation();
    if (openDropdown) openDropdown.close();
    // 先离开输入框，再按一次才关闭：误按 Esc 不会丢掉已选内容
    else if (event.target.matches?.('input, textarea')) panel[0].focus();
    else close();
  };
  // 面板是模态的：焦点在面板内循环，Tab 不会落到背后的发送按钮上
  const trapTab = event => {
    const items = [...panel[0].querySelectorAll(FOCUSABLE)].filter(element => element.getClientRects().length > 0);
    const active = parentDocument.activeElement;
    if (items.length === 0) {
      event.preventDefault();
      panel[0].focus();
      return;
    }
    const outside = !panel[0].contains(active) || active === panel[0];
    if (event.shiftKey && (outside || active === items[0])) {
      event.preventDefault();
      items.at(-1).focus();
    } else if (!event.shiftKey && (outside || active === items.at(-1))) {
      event.preventDefault();
      items[0].focus();
    }
  };
  const onFocusIn = event => {
    if (!overlay[0].contains(event.target) && !inHostDialog(event.target)) panel[0].focus();
  };
  parentDocument.addEventListener('keydown', onKey, true);
  parentDocument.addEventListener('focusin', onFocusIn, true);
  $(parentDocument.body).append(overlay);
  show('导入');
  parentWindow.requestAnimationFrame(() => overlay.addClass('is-open'));
  panel[0].focus();
  closeOpenPanel = () => {
    close();
    overlay.remove();
  };

  function close() {
    // 尚未完成的异步操作据此知道面板已关闭
    view.generation += 1;
    closeOpenPanel = null;
    openDropdown?.close();
    parentDocument.removeEventListener('keydown', onKey, true);
    parentDocument.removeEventListener('focusin', onFocusIn, true);
    if (previousFocus instanceof parentWindow.HTMLElement && previousFocus.isConnected) previousFocus.focus();
    overlay.removeClass('is-open');
    setTimeout(() => overlay.remove(), reducedMotion() ? 0 : PANEL_CLOSE_MS);
    panelOpen = false;
  }
}

// 维护按钮对标 MVU；名称带前缀，与 MVU 的同名按钮区分。只补缺失的按钮，保留用户在脚本设置中改过的显示开关
const MAINTENANCE_BUTTONS = {
  'GVU 重新处理变量': reprocessLatest,
  'GVU 重演楼层': async () => {
    const { callGenericPopup, POPUP_TYPE } = SillyTavern;
    const text = await callGenericPopup('从第几楼开始重演？留空从第 0 楼开始', POPUP_TYPE.INPUT, '');
    // 取消时返回 false 或 null
    if (typeof text !== 'string') return;
    await replayFrom(floorOf(text));
  },
  'GVU 重新读取初始变量': reloadInit,
  'GVU 清除旧楼层变量': clearOld,
};
appendInexistentScriptButtons([BUTTON_NAME, ...Object.keys(MAINTENANCE_BUTTONS)].map(name => ({ name, visible: true })));
eventOn(getButtonEvent(BUTTON_NAME), guarded('GVU 面板', openPanel));
for (const [name, task] of Object.entries(MAINTENANCE_BUTTONS)) eventOn(getButtonEvent(name), maintenance(name, task));

// 魔法棒菜单入口：脚本按钮栏可能被其他脚本隐藏，这里再放一个
const WAND_ITEM_ID = 'gvu-wand-item';
$(`#${WAND_ITEM_ID}`, parentDocument).remove();
$('#extensionsMenu', parentDocument).append(
  h(
    'div',
    { id: WAND_ITEM_ID, class: 'list-group-item flex-container flexGap5 interactable', tabindex: '0', role: 'listitem', onclick: guarded('GVU 面板', openPanel) },
    h('div', { class: 'fa-fw fa-solid fa-globe extensionsMenuExtensionButton' }),
    h('span', {}, BUTTON_NAME),
  ),
);
// 脚本重载时本页即将销毁，延时移除不会执行：打开着的面板连同其监听立即移除
$(window).on('pagehide', () => {
  closeOpenPanel?.();
  $(`#${WAND_ITEM_ID}`, parentDocument).remove();
});
