// GVU 包的导入、导出与正则读写：读取包文件、正则位置、导入预览与计划、写入与服务器核对、导入记录、新建包。不涉及界面。
import { sameData } from './core.js';
import { logWarn } from './debug-log.js';
import { MAX_PACKAGE_BYTES, buildPackage, claimFreeName, fileNameProblem, isTemporaryRegex, nameKey, validatePackage } from './package.js';
import { hostDocument as parentDocument, hostWindow as parentWindow, importHostModule, isTauriTavern, markWorldbookChanged } from './host.js';

/** 主页面的 SillyTavern：正则和设置直接在它的内存上读写，不经过酒馆助手给脚本的那一层。 */
const st = () => parentWindow.SillyTavern.getContext();

const INDEX_KEY = '导入记录';
const DOWNLOAD_URL_LIFETIME_MS = 60_000;
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;
const SAVE_CHECK_INTERVAL_MS = 500;
const SAVE_CHECK_ATTEMPTS = 12;
// SillyTavern 世界书编辑器的延时保存为 1 秒（constants.js debounce_timeout.relaxed），多等一些再核对
export const PENDING_SAVE_WAIT_MS = 1500;
// /api/settings/get 中各 API 命名预设的内容与名称字段
const PRESET_SETTING_KEYS = {
  openai: ['openai_settings', 'openai_setting_names'],
  textgenerationwebui: ['textgenerationwebui_presets', 'textgenerationwebui_preset_names'],
  kobold: ['koboldai_settings', 'koboldai_setting_names'],
  novel: ['novelai_settings', 'novelai_setting_names'],
};


// ── 正则的三个位置 ──

/** @typedef {{类型: '全局'} | {类型: '预设', api: string, 目标: string} | {类型: '角色', avatar: string, 目标: string}} Location */

/** 当前可用的正则位置；没有对应目标时为 null。 */
export function currentLocations() {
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

export function locationLabel(location) {
  if (location.类型 === '全局') return '全局';
  if (location.类型 === '预设') return `预设 · ${location.目标}`;
  return `角色 · ${location.目标}`;
}

/**
 * 提示词模板扩展（ST-Prompt-Template）的 activateRegex 把临时正则直接放进本页的全局正则：名称为零宽空格加 ID，
 * 不单独保存，载入时清掉（该扩展 dist/index.js）。它只存在于本页，碰上别的保存时也会被带到服务器。核对和写入都不计入，写入时原样留在本页。
 */
const persistentRegexes = scripts => scripts.filter(script => !isTemporaryRegex(script));

/** 读取目标位置当前的正则（内存）。角色列表中的卡片可能只是精简数据，写入前用 loadRegexes。 */
function readRegexes(location) {
  const ctx = st();
  let scripts;
  if (location.类型 === '全局') scripts = ctx.extensionSettings.regex;
  else if (location.类型 === '预设') {
    scripts = ctx.getPresetManager(location.api)?.readPresetExtensionField({ name: location.目标, path: 'regex_scripts' });
  } else scripts = ctx.characters.find(character => character.avatar === location.avatar)?.data?.extensions?.regex_scripts;
  if (!Array.isArray(scripts)) return [];
  return location.类型 === '全局' ? persistentRegexes(scripts) : scripts;
}

/** 写入整组正则。使用 SillyTavern 自己的保存方式，不经过酒馆助手的格式转换（设计草稿第十二节第 11 项）。 */
async function writeRegexes(location, scripts) {
  const ctx = st();
  if (location.类型 === '全局') {
    ctx.extensionSettings.regex = [...scripts, ...ctx.extensionSettings.regex.filter(isTemporaryRegex)];
    ctx.saveSettingsDebounced();
    return;
  }
  if (location.类型 === '预设') {
    await ctx.getPresetManager(location.api).writePresetExtensionField({ name: location.目标, path: 'regex_scripts', value: scripts });
    return;
  }
  // 用主页面的 SillyTavern：酒馆助手的同名函数先改内存再保存，且内存中已是该值时直接返回，
  // 上次保存失败后内存已是新值，重试便不会写到服务器；主页面的版本每次都只合并这一个字段（2026-12-03 实测）
  const index = ctx.characters.findIndex(character => character.avatar === location.avatar);
  if (index < 0) throw new Error(`找不到角色“${location.目标}”`);
  await ctx.writeExtensionField(index, 'regex_scripts', scripts);
}

export async function postJson(url, body) {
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


const readSettings = () => postJson('/api/settings/get', {});

/** 每一轮核对各用自己的响应；只读角色卡时无需请求整份设置。 */
function settingsForRound() {
  let response;
  return () => (response ??= readSettings());
}

/** 设置缺少需要的字段：原版 SillyTavern 不会这样，多为其他扩展或改版酒馆改动了响应。只附字段名，不带设置内容。 */
const incompleteSettings = saved =>
  new Error('酒馆返回的设置不完整，请停用其他扩展后重试', { cause: `返回的字段：${Object.keys(Object(saved)).join('、') || '无'}` });

function globalRegexesIn(saved) {
  if (typeof saved?.settings !== 'string') throw incompleteSettings(saved);
  return persistentRegexes(JSON.parse(saved.settings)?.extension_settings?.regex ?? []);
}

/** 缺少名单时不能当成没有世界书：同名的书会被直接覆盖。 */
function worldNamesIn(saved) {
  if (!Array.isArray(saved?.world_names)) throw incompleteSettings(saved);
  return saved.world_names;
}

/** 读取服务器上的设置，核对 GVU 用到的内容是否齐全；不齐全时抛出原因。 */
export async function checkSettings() {
  const saved = await readSettings();
  globalRegexesIn(saved);
  worldNamesIn(saved);
}

/** 用于核对和写入的正则列表，一律以服务器上的为准。 */
async function loadRegexes(location, getSettings = readSettings) {
  if (location.类型 === '角色') return fetchCharacterRegexes(location.avatar);
  const saved = await getSettings();
  if (location.类型 === '全局') return globalRegexesIn(saved);
  const keys = PRESET_SETTING_KEYS[location.api];
  if (!Array.isArray(saved?.[keys[1]])) throw incompleteSettings(saved);
  const index = saved[keys[1]].indexOf(location.目标);
  if (index < 0) throw new Error(`服务器上没有预设“${location.目标}”`);
  const preset = saved[keys[0]][index];
  const scripts = (typeof preset === 'string' ? JSON.parse(preset) : preset)?.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 全局与预设的写入要从本页内存保存整份设置或预设；本页与服务器不一致时（尚未保存的修改，或其他窗口改过）不能写。不计字段顺序和临时正则。 */
function pageMatchesServer(location, server) {
  return location.类型 === '角色' || sameData(readRegexes(location), server);
}
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 本页与服务器的正则差在哪，写进调试页，供排查。 */
function describeMismatch(page, server) {
  if (page.length !== server.length) return `本页 ${page.length} 条，服务器上 ${server.length} 条`;
  const index = page.findIndex((script, at) => !sameData(script, server[at]));
  const fields = Object.keys({ ...page[index], ...server[index] }).filter(key => !sameData(page[index]?.[key], server[index]?.[key]));
  return `第 ${index + 1} 条（${page[index]?.scriptName ?? '无名'}）的 ${fields.join('、')} 不同`;
}

/** 本页与服务器的正则不一致：细节写进调试页，返回给用户看的原因。 */
function reportMismatch(location, server) {
  logWarn(`写入正则前核对不一致（${locationLabel(location)}）：${describeMismatch(readRegexes(location), server)}`);
  return '本页的正则与服务器上的不一致（可能有尚未保存的修改，或在其他窗口改过），请稍候或刷新页面后重试';
}

function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === '全局') return true;
  if (location.类型 === '预设') return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}

// ── 导入记录（脚本变量） ──

export function readIndex() {
  const records = getVariables({ type: 'script' })?.[INDEX_KEY];
  return records && typeof records === 'object' ? records : {};
}

export function updateRecord(packageName, mutate) {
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

/** 只删除导入记录，不动世界书和正则。 */
export function removeRecord(packageName) {
  updateVariablesWith(
    variables => {
      const records = { ...(variables[INDEX_KEY] ?? {}) };
      delete records[packageName];
      variables[INDEX_KEY] = records;
      return variables;
    },
    { type: 'script' },
  );
}

// ── 导入计划与写入 ──

/** 服务器上的世界书名单；SillyTavern 刷新名单失败时不会报错，因此自己读取。 */
export async function serverWorldNames(getSettings = readSettings) {
  return worldNamesIn(await getSettings());
}

export const readBook = name => postJson('/api/worldinfo/get', { name });

const worldInfoModule = () => importHostModule('scripts/world-info.js');

/**
 * TauriTavern 的 API 只读磁盘。读基线前先让宿主保存这一本，不取消其他书的延时保存。
 * 要写回时，返回绑定此次读取的保存函数。flush 发出的 WORLDINFO_UPDATED 本身也可能触发新编辑，所以提前取副本。
 */
export async function flushWorldbook(name, { forEdit = false } = {}) {
  if (!isTauriTavern()) return null;
  const host = await worldInfoModule();
  if (typeof host.flushWorldInfoSaves !== 'function' || typeof host.saveWorldInfo !== 'function' || !host.worldInfoCache) {
    throw new Error('当前 TauriTavern 未提供世界书保存队列，请检查宿主版本');
  }
  const before = forEdit && host.worldInfoCache.get(name);
  try {
    await host.flushWorldInfoSaves('gvu', [name]);
  } catch (error) {
    throw new Error(`世界书“${name}”的待保存修改未能写入：${error.message}`);
  }
  if (!forEdit) return null;
  return async book => {
    if (!sameData(before, host.worldInfoCache.get(name))) {
      throw Object.assign(new Error(`世界书“${name}”在读取期间有新修改，请重新读取`), { stale: true });
    }
    try {
      await host.saveWorldInfo(name, structuredClone(book), true);
    } catch (error) {
      // 宿主保留未落盘的修改，后续可能重试。不能改走直接 POST，也不能清空缓存。
      throw new Error(`世界书“${name}”保存未确认，TauriTavern 可能重试：${error.message}`);
    }
    if (!sameData(book, host.worldInfoCache.get(name))) {
      throw new Error(`世界书“${name}”在保存期间有新修改，已保留编辑器内容，请重新读取`);
    }
  };
}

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

/** @param {object[]} target 预览中目标位置的整组正则 */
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

export const isOverwrite = item => item.choice === 'overwrite' && (item.existing || item.matches?.length > 0);

export function finalBookName(item) {
  if (!item.existing) return item.原名;
  return item.choice === 'overwrite' ? item.existing : item.rename;
}

export function finalRegexName(item) {
  if (item.matches.length === 0) return item.原名;
  return item.choice === 'overwrite' ? item.matches[item.matchIndex].script.scriptName : item.rename;
}

/**
 * 确认时定下写入计划，之后界面上的改动不再影响它。正则的 ID 在此固定，重试时据此原地更新，避免重复追加；
 * 被覆盖的旧规则没有唯一 ID 时换用新 ID，并记下它确认时的内容和位置，写入时据此找回。
 */
export function toPlan(bookItems, regexItems, regexBaseline) {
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
 * 得到的是页面正在使用的缓存实例）。编辑器正开着这本书时重新载入，避免它之后用旧内容把写入覆盖回去。
 * @param {object | null} saved 已从服务器读回的内容；原版读不到时清掉缓存，下次从服务器读取
 */
export async function refreshWorldbookCache(name, saved) {
  const worldInfo = await worldInfoModule();
  if (isTauriTavern()) {
    // saveWorldInfo 已同步工作副本。读回失败或编辑器已有更新时，不重载编辑器，更不能丢弃宿主待保存的内容。
    if (!saved || !worldInfo.worldInfoCache.has(name)) return;
    if (!sameData(worldInfo.worldInfoCache.get(name), saved)) return `世界书“${name}”的编辑器与磁盘内容不同，已保留编辑器内容，请核对`;
  } else if (saved) {
    if (worldInfo.worldInfoCache?.has(name)) worldInfo.worldInfoCache.set(name, structuredClone(saved));
  } else worldInfo.worldInfoCache?.delete(name);
  markWorldbookChanged();
  // 酒馆的 reloadEditor 会把“未选择”的空值当作第 0 本书。
  const selected = parentDocument.getElementById('world_editor_select')?.selectedOptions[0];
  if (!selected?.value || selected.text !== name) return;
  st().reloadWorldInfoEditor?.(name);
}

/** 页面缓存中的这本书与服务器上的不同：酒馆先改缓存、约 1 秒后才落盘，不同就说明可能有尚未保存的修改。 */
export async function hasUnsavedEdits(name, server) {
  const { worldInfoCache } = await worldInfoModule();
  return Boolean(worldInfoCache?.has(name)) && !sameData(worldInfoCache.get(name), server);
}

/** 酒馆的 updateWorldInfoList 会再下载整份设置。用刚读回的名单同步它的数组与两个选择框，并保留当前选择。 */
async function refreshWorldbookList(names) {
  const { world_names, selected_world_info } = await worldInfoModule();
  if (sameJson(world_names, names)) return;
  if (!Array.isArray(world_names)) throw new Error('酒馆的世界书名单尚未初始化');
  const globalSelect = parentDocument.getElementById('world_info');
  const editor = parentDocument.getElementById('world_editor_select');
  const selected = editor.selectedOptions[0];
  const editing = selected?.value ? selected.text : null;
  for (const select of [globalSelect, editor]) {
    for (const option of Array.from(select.options)) if (option.value !== '') option.remove();
  }
  world_names.splice(0, world_names.length, ...names);
  names.forEach((name, index) => {
    globalSelect.add(new parentWindow.Option(name, String(index), false, selected_world_info.includes(name)));
    editor.add(new parentWindow.Option(name, String(index), false, name === editing));
  });
}

/** 导入时刷新页面缓存；失败不影响已写入的内容，只在结果中提示。 */
async function refreshWorldbookPage(plan, name, saved) {
  try {
    const notice = await refreshWorldbookCache(name, saved);
    if (notice) plan.notices.add(notice);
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

/**
 * 写入前的现状：同一份名单中按实际文件名找目标（读取不存在的书会得到空书），
 * 并看有没有名称归一后相同、拼写不同的另一本书：大小写不敏感的文件系统上写入会覆盖它。
 */
async function targetState(name, names) {
  const listed = names.includes(name);
  if (!listed && names.some(other => nameKey(other) === nameKey(name))) return { current: null, clash: true };
  // 核对后别处可能新建同名书。酒馆读取不存在的文件会返回空书，其余内容都作为已有书处理。
  const saved = await readBook(name);
  return { current: listed || !sameJson(saved, { entries: {} }) ? saved : null, clash: false };
}

/**
 * 写入一本世界书。首次写入和重试相同：先看服务器上的现状，只在目标仍是确认时的样子时写入。
 * 原版不用 saveWorldInfo(…, true)：它会取消 SillyTavern 所有世界书共用的延时保存。TauriTavern 的立即保存只处理同名书。
 */
async function writeBook(book, getNames) {
  let current;
  let clash;
  let save;
  try {
    save = await flushWorldbook(book.名称, { forEdit: true });
    ({ current, clash } = await targetState(book.名称, await getNames()));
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
      if (save) await save(book.内容);
      else await postJson('/api/worldinfo/edit', { name: book.名称, data: book.内容 });
    } catch (error) {
      if (save) {
        mark(book, error.stale ? '未写入' : '未确认', error.message);
        return;
      }
      // 回执丢失时服务器可能已经写入，交给下面的读回判断
      logWarn('写入世界书的请求失败', error);
    }
  }
  return true;
}

/** 逐本读回内容；覆盖成功还须等编辑器的延时保存过去，在下一轮用新名单复核。 */
async function checkBook(pkg, plan, book, getSettings, firstCheck) {
  let saved;
  try {
    // 读取不存在的书会得到空书，先按实际文件名核对。
    saved = (await serverWorldNames(getSettings)).includes(book.名称) ? await readBook(book.名称) : null;
  } catch (error) {
    mark(book, '未确认', `读回失败：${error.message}`);
    await refreshWorldbookPage(plan, book.名称, null);
    return;
  }
  if (saved && sameJson(saved, book.内容)) {
    if (book.覆盖 && firstCheck && !isTauriTavern()) return true;
    mark(book, '已写入');
    const paired = pkg.世界书.find(item => item.名称 === book.原名).正则;
    recordSafely(plan, pkg.名称, record => ({ ...record, 世界书: { ...record.世界书, [book.原名]: { 名称: book.名称, 正则: paired } } }));
  } else mark(book, '未确认', saved ? '服务器上的内容与包内不一致，可能被编辑器中尚未保存的修改覆盖' : '未出现在世界书列表中');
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
    if (sameData(current, expected) || (item.覆盖 && sameData(current, item.original))) return { index: byId[0] };
    return { error: '该正则已在别处修改，未覆盖' };
  }
  if (!item.覆盖) return { index: -1 };
  if (sameData(scripts[item.position], item.original)) return { index: item.position };
  return { error: '要覆盖的正则已被修改或删除' };
}

const expectedRegex = item => ({ ...structuredClone(item.regex), id: item.id, scriptName: item.名称 });

async function writeRegexGroup(pkg, plan, pendingItems, location, getScripts) {
  let items = pendingItems;
  let scripts;
  try {
    scripts = structuredClone(await getScripts());
  } catch (error) {
    for (const item of items) mark(item, item.状态 === '未确认' ? '未确认' : '未写入', error.message);
    return;
  }
  const alreadySaved = plan.regexWritten && sameData(scripts, plan.regexWritten);
  if (alreadySaved) {
    // 上次写入已落盘，只是读回失败或超时：直接确认，不再写
    for (const item of items) if (scripts.some(script => sameData(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
    items = items.filter(item => item.状态 !== '已写入');
    if (items.length === 0) return;
  }
  // 上次保存没有落盘时，本页已是那次写入后的列表：差异出自本次导入自己，照常重写，否则重试永远被拒、只能刷新页面
  const pageHasOwnWrite = plan.regexWritten && sameData(readRegexes(location), plan.regexWritten);
  if (!pageHasOwnWrite && !pageMatchesServer(location, scripts)) {
    const reason = reportMismatch(location, scripts);
    for (const item of items) mark(item, item.状态 === '未确认' ? '未确认' : '未写入', reason);
    return;
  }
  if (!alreadySaved && !sameData(scripts, plan.regexBaseline)) {
    // 目标在确认后被别处改过：已在目标中的项目直接确认，其余不写，避免覆盖错项或重复追加
    for (const item of items) {
      if (scripts.some(script => sameData(script, expectedRegex(item)))) confirmRegex(pkg, plan, item);
      else mark(item, '未写入', '目标位置的正则在确认后有变化，无法直接重试，请返回重新选择包导入');
    }
    return;
  }
  const before = structuredClone(scripts);
  const writing = [];
  for (const item of items) {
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
  return { before, writing, scripts, writeError };
}

async function checkRegexGroup(pkg, plan, location, group, getSettings, lastCheck) {
  const { before, writing, scripts, writeError } = group;
  let saved;
  try {
    saved = await loadRegexes(location, getSettings);
  } catch (error) {
    for (const [item] of writing) mark(item, '未确认', error.message);
    return;
  }
  // 整组比较：其他正则被改动或顺序变化时，所有项目都标为未确认
  const othersIntact = sameData(saved, scripts);
  if (!othersIntact && !lastCheck) return true;
  const unchanged = !othersIntact && sameData(saved, before);
  for (const [item, expected] of writing) {
    if (othersIntact && saved.some(script => sameData(script, expected))) confirmRegex(pkg, plan, item);
    else if (writeError && unchanged) mark(item, '未写入', writeError.message);
    // SillyTavern 保存角色字段遇到错误响应时不抛错，全局设置又是延时保存：服务器上没有变化时可能尚未保存或保存失败
    else if (unchanged) mark(item, '未确认', '服务器上的正则还没有变化，保存可能失败或尚未完成，请稍后重试');
    else mark(item, '未确认', '目标位置的正则与预期不一致');
  }
}

function confirmRegex(pkg, plan, item) {
  mark(item, '已写入');
  recordSafely(plan, pkg.名称, record => ({ ...record, 正则: { ...record.正则, [item.原名]: { 名称: item.名称, id: item.id } } }));
}

/**
 * 写入计划中尚未确认的项目。首次写入沿用刚确认的服务器响应，重试重新读取。
 * @param {(done: number, total: number) => void} [onProgress] 开始时、每写完一本世界书、写完整组正则后调用
 */
export async function writePending(pkg, plan, location, onProgress = () => {}, checked) {
  const books = plan.books.filter(item => item.状态 !== '已写入');
  const regexes = plan.regexes.filter(item => item.状态 !== '已写入');
  const total = books.length + regexes.length;
  let done = 0;
  onProgress(done, total);
  const before = settingsForRound();
  const getNames = () => checked?.names ?? serverWorldNames(before);
  const getScripts = () => checked?.scripts ?? loadRegexes(location, before);
  let group = regexes.length ? await writeRegexGroup(pkg, plan, regexes, location, getScripts) : null;
  let checkingBooks = [];
  for (const book of books) {
    if (await writeBook(book, getNames)) checkingBooks.push(book);
    else onProgress(++done, total);
  }
  for (let attempt = 0; attempt < SAVE_CHECK_ATTEMPTS; attempt += 1) {
    const after = settingsForRound();
    if (checkingBooks.length || (attempt === 0 && books.length)) {
      try {
        await refreshWorldbookList(await serverWorldNames(after));
      } catch (error) {
        plan.notices.add(`世界书列表未能刷新，请刷新页面：${error.message}`);
      }
    }
    const delayedBooks = [];
    for (const book of checkingBooks) {
      if (await checkBook(pkg, plan, book, after, attempt === 0)) delayedBooks.push(book);
      else onProgress(++done, total);
    }
    checkingBooks = delayedBooks;
    if (group && !(await checkRegexGroup(pkg, plan, location, group, after, attempt + 1 === SAVE_CHECK_ATTEMPTS))) group = null;
    if (!checkingBooks.length && !group) break;
    await sleep(checkingBooks.length ? PENDING_SAVE_WAIT_MS : SAVE_CHECK_INTERVAL_MS);
  }
  if (regexes.length === 0) return;
  onProgress(total, total);
  if (hasWrittenRegex(regexes)) await refreshRegexView(plan.notices, location, '正则未出现');
}

export const hasWrittenRegex = regexes => regexes.some(item => item.状态 === '已写入');

/** 柏宝箱接管正则列表后，聊天载入时只同步角色正则，全局和预设正则要刷新页面才显示 */
const SELF_SYNCED_REGEX_LIST = '.bai-bai-regex-vue-list';

/** 重新载入当前聊天：SillyTavern 未公开刷新正则页面的接口，正则扩展在聊天载入时重绘列表，已显示的楼层也随之按新正则渲染（设计草稿第十二节第 11 项补充）。problem 是没有刷新成时提示的现象。 */
async function refreshRegexView(notices, location, problem) {
  if (parentDocument.body.dataset.generating === 'true') {
    notices.add(`${problem}，请在回复生成结束后刷新页面`);
    return;
  }
  try {
    await st().reloadCurrentChat();
  } catch (error) {
    logWarn('更新正则后重新载入聊天失败', error);
    notices.add(`${problem}，请刷新页面`);
    return;
  }
  if (location.类型 !== '角色' && parentDocument.querySelector(SELF_SYNCED_REGEX_LIST)) notices.add(`${problem}，请刷新页面`);
}

// ── 导入流程（界面按顺序调用） ──

/**
 * 读取并校验包文件：大小上限、JSON 解析和包格式，任何一项不合格即整包拒绝。
 * @param {Blob} file
 * @returns {Promise<{ok: true, pkg: object} | {ok: false, errors: string[]}>}
 */
export async function readPackageFile(file) {
  if (file.size > MAX_PACKAGE_BYTES) return { ok: false, errors: [`文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，无法导入`] };
  let text;
  try {
    text = await file.text();
  } catch (error) {
    return { ok: false, errors: [`读取文件失败：${error.message}`] };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`文件不是合法的 JSON：${error.message}`] };
  }
  return validatePackage(raw);
}

/** 包内有正则时默认放在全局；没有正则时不需要位置。 */
export const defaultLocation = pkg => (pkg.正则.length > 0 ? currentLocations().全局 : null);

/** 位置在可选位置中的键（全局、预设、角色）；已不可用（如期间换了角色）时为 null。 */
export const locationKeyOf = (locations, location) =>
  Object.keys(locations).find(key => locations[key] && sameJson(locations[key], location)) ?? null;

/**
 * 先用页面名单、全局和预设正则展示预览，确认时再取服务器现状。发生冲突时直接用服务器读回的数据重新预览。
 * 覆盖世界书总是以预览时从服务器读到的内容为准。
 */
export async function buildPreview(pkg, location, names = st().getWorldInfoNames(), savedScripts) {
  const books = planBooks(pkg, names);
  for (const item of books.filter(book => book.existing)) {
    await flushWorldbook(item.existing);
    item.基线 = await readBook(item.existing);
  }
  let scripts = savedScripts;
  if (!scripts && location) {
    if (location.类型 === '角色') scripts = await fetchCharacterRegexes(location.avatar);
    else scripts = readRegexes(location);
  }
  const baseline = structuredClone(scripts ?? []);
  return { pkg, location, books, regexes: planRegexes(pkg, baseline), baseline };
}

/** 换位置重新预览后，沿用用户对世界书选的改名或覆盖（正则的同名项随位置变化，不沿用）。 */
export function carryBookChoices(fromBooks, toBooks) {
  const choices = new Map(fromBooks.map(item => [item.原名, item.choice]));
  for (const item of toBooks) if (item.rename && choices.has(item.原名)) item.choice = choices.get(item.原名);
  return toBooks;
}

/** 核对页的说明：只列与本包有关的。 */
export function importNotes(preview) {
  const { pkg, location, books, regexes } = preview;
  const notes = [];
  if (pkg.世界书.length > 0) notes.push('世界书只导入，不挂载。');
  if (pkg.正则.length > 0 && location?.类型 === '全局') notes.push('全局正则对所有聊天生效。');
  const hasEjs = pkg.世界书.some(book => Object.values(book.内容.entries).some(entry => entry.content?.includes('<%')));
  if (hasEjs) notes.push('世界书含 EJS 代码，启用提示词模板时会执行。');
  if ([...books, ...regexes].some(isOverwrite)) notes.push('覆盖后无法通过 GVU 恢复。');
  return notes;
}

/** 所选位置尚未允许正则时的提示；已允许或没有位置时为 null。imported 为真时用于导入结果。 */
export function notAllowedNotice(location, imported = false) {
  if (!location || isLocationAllowed(location)) return null;
  return imported ? `正则已导入，但该${location.类型}的正则尚未允许。请在正则面板中允许。` : `该${location.类型}的正则尚未允许，导入后不会生效。请在正则面板中允许。`;
}

/**
 * 写入前的最后核对。可以写入时返回 null；所选位置已不可用时返回 {reason: 'unavailable'}；
 * 目标在确认后有变化时按最新情况重新预览，位置已不可用时改为全局。
 * @returns {Promise<null | {reason: 'unavailable'} | {reason: 'changed', preview: object, movedToGlobal: boolean}>}
 */
export async function recheckTargets(preview, plan) {
  const { pkg, location } = preview;
  const available = () => !location || locationKeyOf(currentLocations(), location) !== null;
  delete plan.checkedTargets;
  if (!available()) return { reason: 'unavailable' };
  const getSettings = settingsForRound();
  const names = preview.books.length ? await serverWorldNames(getSettings) : [];
  const scripts = location ? await loadRegexes(location, getSettings) : [];
  const booksChanged = planBooks(pkg, names).some((book, index) => book.existing !== preview.books[index].existing || book.rename !== preview.books[index].rename);
  const stillAvailable = available();
  if (!booksChanged && sameData(scripts, plan.regexBaseline)) {
    if (!stillAvailable) return { reason: 'unavailable' };
    // 只暂存这次设置响应中的内容；单张角色卡在真正写入时再读。
    plan.checkedTargets = { names, scripts: location?.类型 === '角色' ? null : scripts };
    return null;
  }
  const nextLocation = stillAvailable ? location : currentLocations().全局;
  const nextScripts = stillAvailable ? scripts : await loadRegexes(nextLocation, getSettings);
  return { reason: 'changed', preview: await buildPreview(pkg, nextLocation, names, nextScripts), movedToGlobal: !stillAvailable };
}

/** 开始写入：先登记导入记录，再写入计划中的全部项目。 */
export async function startImport(pkg, plan, location, onProgress) {
  const checked = plan.checkedTargets;
  delete plan.checkedTargets;
  updateRecord(pkg.名称, () => ({ 版本: pkg.版本, 作者: pkg.作者, 时间: new Date().toISOString(), 位置: location, 世界书: {}, 正则: {} }));
  await writePending(pkg, plan, location, onProgress, checked);
}

export const isPlanDone = plan => [...plan.books, ...plan.regexes].every(item => item.状态 === '已写入');

// ── 已安装（导入记录） ──

/** 记录位置现有的正则 ID；读取失败时为 null，此时不判断是否已删除。全局和预设读本页内存：从服务器读要下载整份设置（含全部预设，常有数 MB），网速慢时包页会一直停在加载中。 */
async function existingRegexIds(location) {
  if (!location) return new Set();
  // 角色已删除，卡上的正则随之删除
  if (location.类型 === '角色' && !st().characters.some(character => character.avatar === location.avatar)) return new Set();
  try {
    const scripts = location.类型 === '角色' ? await loadRegexes(location) : readRegexes(location);
    return new Set(scripts.map(script => script.id));
  } catch (error) {
    logWarn('读取导入记录的正则位置失败', error);
    return null;
  }
}

/**
 * 记录卡片的内容：每本世界书及其配对正则、其他正则，各项是否仍存在。未写入的正则按原名列出并视为不存在。
 * @param {Set<string>} bookNames 现有的世界书名单
 * @param {Set<string> | null} regexIds 记录位置现有的正则 ID；读不到时为 null
 */
export function describeRecord(record, bookNames, regexIds) {
  const regex = original => {
    const written = record.正则?.[original];
    if (!written) return { name: original, exists: false, written: false };
    return { name: written.名称, exists: regexIds === null || regexIds.has(written.id), written: true };
  };
  const recordBooks = Object.values(record.世界书 ?? {});
  const paired = new Set(recordBooks.flatMap(book => book.正则 ?? []));
  return {
    books: recordBooks.map(book => ({ name: book.名称, exists: bookNames.has(book.名称), regexes: (book.正则 ?? []).map(regex) })),
    others: Object.keys(record.正则 ?? {})
      .filter(original => !paired.has(original))
      .map(regex),
  };
}

/** 已安装的包，按导入时间从新到旧。世界书名单读本页内存，原因同上。 */
export async function loadInstalled() {
  const bookNames = new Set(st().getWorldInfoNames());
  const records = Object.entries(readIndex()).sort(([, a], [, b]) => String(b.时间).localeCompare(String(a.时间)));
  const regexIds = await Promise.all(records.map(([, record]) => existingRegexIds(record.位置)));
  return records.map(([name, record], index) => ({ name, record, ...describeRecord(record, bookNames, regexIds[index]) }));
}

// ── 删除包 ──

/**
 * 按导入记录列出删除一个包时要删的世界书和正则，只列仍存在的。
 * 之后导入的包也登记了同一项时（覆盖了它），它已属于那个包，列在 kept 中，不删。
 * @returns {Promise<{location: Location | null, books: string[], regexes: {名称: string, id: string}[], kept: string[]}>}
 */
export async function planRemoval(packageName) {
  const records = readIndex();
  const record = records[packageName];
  const later = Object.values(records).filter(other => String(other.时间) > String(record.时间));
  const laterBooks = new Set(later.flatMap(other => Object.values(other.世界书 ?? {}).map(book => book.名称)));
  const laterIds = new Set(later.flatMap(other => Object.values(other.正则 ?? {}).map(regex => regex.id)));
  const bookNames = new Set(st().getWorldInfoNames());
  const regexIds = await existingRegexIds(record.位置);
  if (!regexIds) throw new Error('未能读取正则，请稍后重试');
  const books = Object.values(record.世界书 ?? {}).map(book => book.名称).filter(name => bookNames.has(name));
  const regexes = Object.values(record.正则 ?? {}).filter(regex => regexIds.has(regex.id));
  return {
    location: record.位置,
    books: books.filter(name => !laterBooks.has(name)),
    regexes: regexes.filter(regex => !laterIds.has(regex.id)),
    kept: [...books.filter(name => laterBooks.has(name)), ...regexes.filter(regex => laterIds.has(regex.id)).map(regex => regex.名称)],
  };
}

/** 从目标位置删去这些 ID 的正则，其他正则不动，并读回确认已保存。 */
async function deleteRegexes(location, ids) {
  const scripts = await loadRegexes(location);
  if (!pageMatchesServer(location, scripts)) throw new Error(reportMismatch(location, scripts));
  const kept = scripts.filter(script => !ids.has(script.id));
  await writeRegexes(location, structuredClone(kept));
  for (let attempt = 0; attempt < SAVE_CHECK_ATTEMPTS; attempt += 1) {
    if (sameData(await loadRegexes(location), kept)) return;
    await sleep(SAVE_CHECK_INTERVAL_MS);
  }
  throw new Error('未能确认正则已删除，请刷新页面后核对');
}

/** 用酒馆自己的函数删除：它同时取消全局、角色和用户设定对这本书的绑定，并刷新名单和编辑器。 */
async function deleteBook(name) {
  await flushWorldbook(name);
  const { deleteWorldInfo } = await worldInfoModule();
  if (!(await deleteWorldInfo(name))) throw new Error(`未能删除世界书“${name}”`);
  markWorldbookChanged();
}

/**
 * 按 planRemoval 的结果删除，全部删完才移除记录；中途失败时抛出原因，记录留着，可再次删除剩下的。
 * @returns {Promise<string[]>} 需要用户处理的提示
 */
export async function removePackage(packageName, { location, books, regexes }) {
  const notices = new Set();
  if (regexes.length > 0) await deleteRegexes(location, new Set(regexes.map(regex => regex.id)));
  try {
    for (const name of books) await deleteBook(name);
    removeRecord(packageName);
  } finally {
    // 世界书没删成时，已删除的正则也要从页面上消失
    if (regexes.length > 0) await refreshRegexView(notices, location, '正则列表未更新');
  }
  return [...notices];
}

// ── 新建包 ──

/** 可打包的内容：页面上的世界书名单，以及全局、当前预设和当前角色中的正则（按位置分组）；读取失败的位置列在 errors 中。 */
export async function packingSources() {
  const sources = [];
  const errors = [];
  for (const location of Object.values(currentLocations()).filter(Boolean)) {
    try {
      const scripts = await loadRegexes(location);
      if (scripts.length > 0) sources.push({ location, scripts });
    } catch (error) {
      errors.push(`读取${locationLabel(location)}的正则失败：${error.message}`);
    }
  }
  return { books: st().getWorldInfoNames(), sources, errors };
}

/**
 * 每本世界书配对的正则名称。只选了一本世界书时全部配对给它；多本时按每条正则所属的世界书，未选的不配对。
 * @param {Map<string, string>} owners 正则名称 → 所属世界书
 * @returns {Map<string, string[]>}
 */
export function pairRegexes(bookNames, regexNames, owners) {
  if (bookNames.length === 1) return new Map([[bookNames[0], [...regexNames]]]);
  return new Map(bookNames.map(book => [book, regexNames.filter(name => owners.get(name) === book)]));
}

/** 包名留空时的默认值：第一本世界书或第一条正则的名称。 */
export const defaultPackageName = (bookNames, regexes) => bookNames[0] ?? regexes[0]?.scriptName ?? '';

/** 导出的文件名：去掉不能用作文件名的字符。 */
export const packageFileName = name => `${name.replace(UNSAFE_FILE_CHARS, '_')}.json`;

const jsonBlob = value => new parentWindow.Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });

/**
 * 生成 GVU 包：读取所选世界书的完整内容，组装后用导入时的同一套规则校验。
 * @param {{名称: string, 版本: string, 作者: string}} meta
 * @param {string[]} bookNames
 * @param {object[]} regexes 所选正则的原生对象
 * @param {Map<string, string>} owners 正则名称 → 所属世界书
 * @returns {Promise<{ok: true, pkg: object, fileName: string, blob: Blob} | {ok: false, errors: string[]}>}
 */
export async function makePackage(meta, bookNames, regexes, owners) {
  const selected = regexes.map(script => structuredClone(script));
  const pairs = pairRegexes(bookNames, [...new Set(selected.map(script => script.scriptName))], owners);
  const worldbooks = [];
  const getSettings = settingsForRound();
  for (const name of bookNames) {
    let data = await st().loadWorldInfo(name);
    // 酒馆读书失败也可能返回空书。仅在空书时复核服务器名单和原文件，避免把读取失败打包成空白内容。
    if (data?.entries && Object.keys(data.entries).length === 0) {
      data = (await serverWorldNames(getSettings)).includes(name) ? await readBook(name) : null;
    }
    if (!data) throw new Error(`读取世界书“${name}”失败`);
    worldbooks.push({ name, data: structuredClone(data), regexNames: pairs.get(name) });
  }
  const pkg = buildPackage(meta, worldbooks, selected);
  const result = validatePackage(pkg);
  if (!result.ok) return result;
  // 与下载共用同一份文件，计入缩进和多字节字符。
  const blob = jsonBlob(pkg);
  if (blob.size > MAX_PACKAGE_BYTES) return { ok: false, errors: [`导出文件超过 ${MAX_PACKAGE_BYTES / 1024 / 1024} MB 上限，请减少内容后再试`] };
  return { ok: true, pkg, fileName: packageFileName(meta.名称), blob };
}

export const downloadJson = (fileName, value) => downloadBlob(fileName, jsonBlob(value));

/** 下载文件：链接用主页面创建，稍后释放地址。 */
export function downloadBlob(fileName, blob) {
  const url = parentWindow.URL.createObjectURL(blob);
  const link = parentDocument.createElement('a');
  link.href = url;
  link.download = fileName;
  parentDocument.body.append(link);
  link.click();
  link.remove();
  parentWindow.setTimeout(() => parentWindow.URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}
