// 读写酒馆的底层操作：服务器上的设置与世界书、三个位置的正则、页面缓存与列表的刷新。不涉及 GVU 包和界面。
import { sameData } from './core.js';
import { logWarn } from './debug-log.js';
import { hostDocument as parentDocument, hostWindow as parentWindow, importHostModule, isTauriTavern, markWorldbookChanged } from './host.js';
import { isTemporaryRegex } from './package.js';

// SillyTavern 世界书编辑器的延时保存为 1 秒（constants.js debounce_timeout.relaxed），多等一些再核对
export const PENDING_SAVE_WAIT_MS = 1500;

/** 主页面的 SillyTavern：正则和设置直接在它的内存上读写，不经过酒馆助手给脚本的那一层。 */
export const st = () => parentWindow.SillyTavern.getContext();

// ── 请求与设置 ──

export async function postJson(url, body) {
  const response = await parentWindow.fetch(url, { method: 'POST', headers: st().getRequestHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url} 返回 ${response.status}`);
  return response.json();
}

const readSettings = () => postJson('/api/settings/get', {});

/** 每一轮核对各用自己的响应；只读角色卡时无需请求整份设置。 */
export function settingsForRound() {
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

export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ── 正则的三个位置 ──

/** @typedef {{类型: '全局'} | {类型: '预设', api: string, 目标: string} | {类型: '角色', avatar: string, 目标: string}} Location */

// /api/settings/get 中各 API 命名预设的内容与名称字段
const PRESET_SETTING_KEYS = {
  openai: ['openai_settings', 'openai_setting_names'],
  textgenerationwebui: ['textgenerationwebui_presets', 'textgenerationwebui_preset_names'],
  kobold: ['koboldai_settings', 'koboldai_setting_names'],
  novel: ['novelai_settings', 'novelai_setting_names'],
};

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
export function readRegexes(location) {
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
export async function writeRegexes(location, scripts) {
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

/** 从服务器读取完整角色卡上的正则。 */
export async function fetchCharacterRegexes(avatar) {
  const character = await postJson('/api/characters/get', { avatar_url: avatar });
  if (!character?.data) throw new Error('读取完整角色卡失败');
  const scripts = character.data.extensions?.regex_scripts;
  return Array.isArray(scripts) ? scripts : [];
}

/** 用于核对和写入的正则列表，一律以服务器上的为准。 */
export async function loadRegexes(location, getSettings = readSettings) {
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

/** 全局与预设的写入要从本页内存保存整份设置或预设；本页与服务器不一致时（尚未保存的修改，或其他窗口改过）不能写。不计字段顺序和临时正则。 */
export function pageMatchesServer(location, server) {
  return location.类型 === '角色' || sameData(readRegexes(location), server);
}

/** 本页与服务器的正则差在哪，写进调试页，供排查。 */
function describeMismatch(page, server) {
  if (page.length !== server.length) return `本页 ${page.length} 条，服务器上 ${server.length} 条`;
  const index = page.findIndex((script, at) => !sameData(script, server[at]));
  const fields = Object.keys({ ...page[index], ...server[index] }).filter(key => !sameData(page[index]?.[key], server[index]?.[key]));
  return `第 ${index + 1} 条（${page[index]?.scriptName ?? '无名'}）的 ${fields.join('、')} 不同`;
}

/** 本页与服务器的正则不一致：细节写进调试页，返回给用户看的原因。 */
export function reportMismatch(location, server) {
  logWarn(`写入正则前核对不一致（${locationLabel(location)}）：${describeMismatch(readRegexes(location), server)}`);
  return '本页的正则与服务器上的不一致（可能有尚未保存的修改，或在其他窗口改过），请稍候或刷新页面后重试';
}

export function isLocationAllowed(location) {
  const settings = st().extensionSettings;
  if (location.类型 === '全局') return true;
  if (location.类型 === '预设') return Boolean(settings.preset_allowed_regex?.[location.api]?.includes(location.目标));
  return Boolean(settings.character_allowed_regex?.includes(location.avatar));
}

/** 柏宝箱接管正则列表后，聊天载入时只同步角色正则，全局和预设正则要刷新页面才显示 */
const SELF_SYNCED_REGEX_LIST = '.bai-bai-regex-vue-list';

/** 重新载入当前聊天：SillyTavern 未公开刷新正则页面的接口，正则扩展在聊天载入时重绘列表，已显示的楼层也随之按新正则渲染（设计草稿第十二节第 11 项补充）。problem 是没有刷新成时提示的现象。 */
export async function refreshRegexView(notices, location, problem) {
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

// ── 世界书 ──

/** 服务器上的世界书名单；SillyTavern 刷新名单失败时不会报错，因此自己读取。 */
export async function serverWorldNames(getSettings = readSettings) {
  return worldNamesIn(await getSettings());
}

export const readBook = name => postJson('/api/worldinfo/get', { name });

export const worldInfoModule = () => importHostModule('scripts/world-info.js');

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
export async function refreshWorldbookList(names) {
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
