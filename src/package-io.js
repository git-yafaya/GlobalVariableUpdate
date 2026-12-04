// GVU 包的导入与正则读写：正则位置、导入计划、写入与服务器核对、导入记录。不涉及界面。
import { claimFreeName, fileNameProblem, nameKey } from './package.js';
import { hostDocument as parentDocument, hostWindow as parentWindow, tavern as st } from './host.js';

const INDEX_KEY = '导入记录';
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

export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 用于生成计划和写入的正则列表，一律以服务器上的为准。 */
export const loadRegexes = location => readSavedRegexes(location);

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

export function isLocationAllowed(location) {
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

// ── 导入计划与写入 ──

/** 服务器上的世界书名单；SillyTavern 刷新名单失败时不会报错，因此自己读取。 */
export async function serverWorldNames() {
  const saved = await postJson('/api/settings/get', {});
  return Array.isArray(saved.world_names) ? saved.world_names : [];
}

export const readBook = name => postJson('/api/worldinfo/get', { name });

/** @param {string[]} names 目标位置现有的世界书名称 */
export function planBooks(pkg, names) {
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
export function planRegexes(pkg, target) {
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
export async function writePending(pkg, plan, location) {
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
