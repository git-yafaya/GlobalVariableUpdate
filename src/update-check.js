// 检查更新：读取 jsDelivr 上最新标签的 package.json，与正在运行的版本比较。不涉及界面。
// 玩家的脚本本来就经 jsDelivr 加载（见 build.mjs），这里用同一个来源和同样的备用地址，国内也能访问，且没有 GitHub API 的次数限制。
// @latest 有缓存，新标签可能几天后才查得到，和 latest 脚本拿到新版的时间一致。

// 更新说明写在 NOTICE.md，有新版本时链到这里
export const NOTICE_URL = 'https://github.com/git-yafaya/GlobalVariableUpdate/blob/main/NOTICE.md';
const REPO = 'git-yafaya/GlobalVariableUpdate';
const HOSTS = ['cdn.jsdelivr.net', 'testingcf.jsdelivr.net'];
const TIMEOUT_MS = 8000;
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/** 比较 x.y.z 形式的版本号：a 较新为正数，相同为 0，较旧为负数。 */
export function compareVersions(a, b) {
  const pa = String(a).match(VERSION)?.slice(1).map(Number);
  const pb = String(b).match(VERSION)?.slice(1).map(Number);
  if (!pa || !pb) throw new Error(`无法比较版本号 ${a} 与 ${b}`);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

async function readFrom(host, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(`https://${host}/gh/${REPO}@latest/package.json`, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { version } = await response.json();
    if (!VERSION.test(String(version))) throw new Error('版本号格式不对');
    return version;
  } finally {
    clearTimeout(timer);
  }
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
