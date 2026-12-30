// 扫描开启的全局世界书，收集 GVU 声明；结构页的读取与校验也用同一套规则。
import { hasUpdateTag, matchEntryComment, parseStructureEntry } from '../core.js';
import { worldbookRevision } from '../host.js';
import { assertIdle, currentChatKey, report, state } from './state.js';

/**
 * 与 MVU 读取 [InitVar] 相同：先用酒馆助手的 substitudeMacros 展开宏，再用酒馆助手自带的 YAML 解析（JSON 也是合法的 YAML）。
 * shortcut: 每次扫描世界书（每轮生成前、换聊天时）都会展开一次，{{random}} 每次不同、{{setvar}} 会重复执行；作者要用这类宏时改为只在建树时读取。
 */
const readInitVar = text => globalThis.YAML.parse(substitudeMacros(text));

export const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * GVU 只读全局世界书：GVU 世界书按作者协议在全局世界书中开启，角色卡和聊天绑定的世界书与 GVU 无关，不读取。
 * @returns {string[]}
 */
export const activeWorldbookNames = () => [...new Set(getGlobalWorldbookNames())];

function availableBooks() {
  const known = new Set(getWorldbookNames());
  return activeWorldbookNames().filter(name => known.has(name));
}

/**
 * 世界书页列出的书：与扫描时相同，只有开启的全局世界书。
 * @returns {{name: string}[]}
 */
export const mountedWorldbooks = () => activeWorldbookNames().map(name => ({ name }));

/** 编辑页需要的条目信息：酒馆助手的条目把标题叫 name。 */
const entryInfo = entry => ({ uid: entry.uid, comment: entry.name, content: entry.content });

/**
 * 扫描开启的全局世界书，收集 GVU 声明；同一 ID 只加载先出现的一本。
 * @returns {Promise<{decls: Map<string, object>, mentioned: Set<string>, problems: string[], failed: string[], seq: number, declared: object[]}>}
 * mentioned 是生效世界书中出现过结构条目的全部 ID（含未通过校验的），failed 是读取失败的世界书；
 * declared 按读到的顺序列出每个结构条目、同书同 ID 的初始变量条目，以及未加载的原因（error 或 shadowedBy）
 */
export async function scanWorldbooks({ quiet = false } = {}) {
  // shortcut: 每次生成都重新读取世界书，聊天很长或世界书很多时再按 WORLDINFO_UPDATED 做缓存
  // quiet 不递增序号：结构页的读取不能让正在进行的重演、重新读取初始变量等操作作废；期间有别的扫描时不写回结果
  const seq = quiet ? state.scanSeq : ++state.scanSeq;
  const chatKey = currentChatKey();
  const decls = new Map();
  const mentioned = new Set();
  const problems = [];
  const failed = [];
  const declared = [];
  // 全局名单中可能还留着已删除的书，里面没有 GVU 条目，不读也不提示
  const names = availableBooks();
  const version = worldbookRevision;
  for (const name of names) {
    let entries;
    try {
      entries = await getWorldbook(name);
    } catch (error) {
      failed.push(name);
      problems.push(`读取世界书“${name}”失败：${error.message}`);
      continue;
    }
    // 启用的条目中有 [gvu_update] 时，这本书可以交给独立模型解析
    const split = entries.some(entry => entry.enabled !== false && hasUpdateTag(entry.name));
    const inits = new Map();
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      // 与 MVU 相同：同一 ID 的多条初始变量按条目顺序合并
      if (matched?.kind === 'init') inits.set(matched.id, [...(inits.get(matched.id) ?? []), entry]);
    }
    for (const entry of entries) {
      const matched = matchEntryComment(entry.name);
      if (matched?.kind !== 'structure') continue;
      mentioned.add(matched.id);
      const initEntries = inits.get(matched.id) ?? [];
      const item = { id: matched.id, worldbook: name, structure: entryInfo(entry), inits: initEntries.map(entryInfo), error: null, shadowedBy: null };
      declared.push(item);
      const result = parseStructureEntry(entry.content, matched.id, initEntries.length > 0 ? initEntries.map(init => init.content) : null, readInitVar);
      if (!result.ok) {
        item.error = result.error;
        problems.push(`世界书“${name}”的 ${entry.name} 未加载：${result.error}`);
        continue;
      }
      const existing = decls.get(result.decl.id);
      if (existing) {
        item.shadowedBy = existing.worldbook;
        problems.push(`ID ${result.decl.id} 同时由“${existing.worldbook}”和“${name}”声明，只加载前者`);
        continue;
      }
      decls.set(result.decl.id, { ...result.decl, worldbook: name, split });
    }
  }
  if (seq === state.scanSeq && currentChatKey() === chatKey) {
    report(problems);
    state.decls = decls;
    state.declsChat = chatKey;
    state.scannedBooks = names;
    state.scannedVersion = version;
  }
  return { decls, mentioned, problems, failed, seq, declared };
}

/** 作者改了世界书后常直接重算：先按最新的结构和初始变量重新读取。 */
export async function rescanIdle() {
  assertIdle();
  const chatKey = currentChatKey();
  const scan = await scanWorldbooks();
  if (scan.seq !== state.scanSeq || currentChatKey() !== chatKey) throw new Error('聊天已切换，请重试');
  assertIdle();
  return chatKey;
}

/** 切换全局书不一定触发聊天切换。只在名单或书的内容变动后重扫，避免重复展开初始变量宏。 */
export async function refreshDataDeclarations(chatKey) {
  const changed = () => state.scannedVersion !== worldbookRevision || !sameList(state.scannedBooks, availableBooks());
  if (currentChatKey() !== chatKey) throw new Error('聊天已切换，请重新打开');
  if (state.declsChat !== chatKey || changed()) await scanWorldbooks({ quiet: true });
  if (currentChatKey() !== chatKey || state.declsChat !== chatKey || changed()) throw new Error('聊天或世界书已变化，请重新读取');
}

/**
 * 结构页的内容：重新扫描生效的世界书（顺带更新本聊天生效的声明），列出每个结构条目及同书同 ID 的初始变量条目。
 * @returns {Promise<{items: object[], failed: string[]}>} items 见 scanWorldbooks 的 declared
 */
export async function readSchemaPage() {
  const { declared, failed } = await scanWorldbooks({ quiet: true });
  return { items: declared, failed };
}

/** 按扫描世界书时的方式校验结构与初始变量：初始变量先展开宏，多条按顺序合并。 */
export const checkDeclaration = (id, structureText, initTexts) =>
  parseStructureEntry(structureText, id, initTexts.length > 0 ? initTexts : null, readInitVar);
