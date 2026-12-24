// 检查更新与更新：读取 jsDelivr 上最新标签的 package.json，与正在运行的版本比较；更新时下载新版并重新载入本脚本。不涉及界面。
// 玩家的脚本本来就经 jsDelivr 加载（见 build.mjs），这里用同一个来源和同样的备用地址，国内也能访问，且没有 GitHub API 的次数限制。
// @latest 有缓存，新标签可能几天后才查得到，和 latest 脚本拿到新版的时间一致。

import { hostWindow } from './host.js';

// 更新说明写在 NOTICE.md，有新版本时链到这里
export const NOTICE_URL = 'https://github.com/git-yafaya/GlobalVariableUpdate/blob/main/NOTICE.md';
const REPO = 'git-yafaya/GlobalVariableUpdate';
const HOSTS = ['cdn.jsdelivr.net', 'testingcf.jsdelivr.net'];
const TIMEOUT_MS = 8000;
// gvu.js 约 460 KB，慢网络下要多等一会儿
const DOWNLOAD_TIMEOUT_MS = 60000;
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
// build.mjs 写在 gvu.js 第一行的版本号
const BANNER = /^\/\/ GlobalVarUpdate（GVU）(\d+\.\d+\.\d+)：/;
// 安装地址中 @ 后面的部分：latest、次版本（0.8）或完整版本（0.8.0）
const INSTALL_REF = /(\/gh\/git-yafaya\/GlobalVariableUpdate@)([^/'"`]+)(?=\/dist\/gvu\.js)/g;
const NUMERIC_REF = /^\d+(\.\d+){0,2}$/;
const SCRIPT_TYPES = ['global', 'preset', 'character'];
// 更新会重新载入脚本，目标版本存在主页面的会话里，由新载入的脚本读取
const PENDING_KEY = 'gvu_pending_update';

/** 比较 x.y.z 形式的版本号：a 较新为正数，相同为 0，较旧为负数。 */
export function compareVersions(a, b) {
  const pa = String(a).match(VERSION)?.slice(1).map(Number);
  const pb = String(b).match(VERSION)?.slice(1).map(Number);
  if (!pa || !pb) throw new Error(`无法比较版本号 ${a} 与 ${b}`);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

/** 限时请求并读完内容。 */
async function request(url, { cache, timeout, read }, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetchImpl(url, { cache, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}

async function readFrom(host, fetchImpl) {
  const { version } = await request(
    `https://${host}/gh/${REPO}@latest/package.json`,
    { cache: 'no-store', timeout: TIMEOUT_MS, read: response => response.json() },
    fetchImpl,
  );
  if (!VERSION.test(String(version))) throw new Error('版本号格式不对');
  return version;
}

/**
 * 查最新发布的版本，主地址失败时换备用地址。
 * @returns {Promise<{latest: string, newer: boolean}>} newer 表示比正在运行的版本新
 */
export async function checkForUpdate(current, fetchImpl = globalThis.fetch) {
  let lastError;
  for (const host of HOSTS) {
    try {
      const latest = await readFrom(host, fetchImpl);
      return { latest, newer: compareVersions(latest, current) > 0 };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * 把文本中的安装地址指向新版本：latest 不变，写了版本号的保持原来的位数（0.7 → 0.8，0.7.4 → 0.8.0）。
 * @returns {string | null} 没有安装地址，或地址写的是分支、提交等认不出的形式时为 null
 */
export function retarget(text, latest) {
  const refs = [...text.matchAll(INSTALL_REF)].map(match => match[2]);
  if (refs.length === 0 || !refs.every(ref => ref === 'latest' || NUMERIC_REF.test(ref))) return null;
  return text.replace(INSTALL_REF, (_, head, ref) => head + (ref === 'latest' ? ref : latest.split('.').slice(0, ref.split('.').length).join('.')));
}

/** 在酒馆助手的脚本库中找到本脚本；写在世界书等别处的脚本找不到，为 null。 */
function findOwnScript() {
  const id = getScriptId();
  for (const type of SCRIPT_TYPES) {
    const script = getScriptTrees({ type }).flatMap(tree => tree.scripts ?? [tree]).find(entry => entry.id === id);
    if (script) return { type, script };
  }
  return null;
}

/** 本脚本能否直接更新到 latest：须经安装地址载入（粘贴全文或本地开发时不是），且脚本在脚本库中。 */
export function canUpdate(latest, loadedUrl = import.meta.url) {
  const own = retarget(loadedUrl, latest) && findOwnScript();
  return Boolean(own && retarget(own.script.content, latest));
}

/**
 * 更新到 latest 并重新载入本脚本。先下载并核对版本，确认后才改动脚本，失败时原来的版本照常运行。
 * 用 cache: 'reload' 下载会替换浏览器中缓存 7 天的旧文件，重新载入时用的就是新版。
 * @returns {Promise<boolean>} false 表示安装地址上还不是新版本（CDN 缓存未过期），没有改动
 */
export async function installUpdate(latest, { loadedUrl = import.meta.url, fetchImpl = globalThis.fetch, session = hostWindow.sessionStorage, reload = () => reloadIframe() } = {}) {
  const url = retarget(loadedUrl, latest);
  const code = await request(url, { cache: 'reload', timeout: DOWNLOAD_TIMEOUT_MS, read: response => response.text() }, fetchImpl);
  const version = code.match(BANNER)?.[1];
  if (!version) throw new Error('下载的文件不是 GVU 脚本');
  if (compareVersions(version, latest) < 0) return false;

  const { type, script } = findOwnScript();
  const content = retarget(script.content, latest);
  session.setItem(PENDING_KEY, latest);
  if (content === script.content) {
    reload();
    return true;
  }
  // 脚本内容变化后，酒馆助手会自行重新载入
  const rewrite = entry => (entry.id === script.id ? { ...entry, content } : entry);
  updateScriptTreesWith(trees => trees.map(tree => (tree.scripts ? { ...tree, scripts: tree.scripts.map(rewrite) } : rewrite(tree))), { type });
  return true;
}

/**
 * 脚本载入时调用：刚刚是否更新过，以及新版是否已生效。
 * @returns {'updated' | 'stale' | null}
 */
export function takeUpdateResult(current, session = hostWindow.sessionStorage) {
  const target = session.getItem(PENDING_KEY);
  if (!target) return null;
  session.removeItem(PENDING_KEY);
  return compareVersions(current, target) >= 0 ? 'updated' : 'stale';
}
