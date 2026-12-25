// 调试页的检查：读取运行环境，逐项核对酒馆版本、设置接口、世界书和 GVU 结构。只读取，不写入任何数据。
import { hintFor, logWarn, readableReason } from './debug-log.js';
import { hostWindow, importHostModule, tavern } from './host.js';
import { checkSettings, readBook } from './package-io.js';
import { mountedWorldbooks, readSchemaPage } from './runtime.js';
import { compareVersions } from './update-check.js';

const MIN_TAVERN_VERSION = '1.18.0';
const THIRD_PARTY = 'third-party/';

async function attempt(name, read) {
  try {
    return (await read()) || null;
  } catch (error) {
    logWarn(`读取${name}失败`, error);
    return null;
  }
}

/** 已启用的第三方扩展的文件夹名。 */
async function enabledExtensions() {
  const { extensionNames } = await importHostModule('scripts/extensions.js');
  const disabled = tavern().extensionSettings.disabledExtensions ?? [];
  return extensionNames.filter(name => name.startsWith(THIRD_PARTY) && !disabled.includes(name)).map(name => name.slice(THIRD_PARTY.length));
}

/**
 * 运行环境；读不到的项为 null。版本取自酒馆助手的 getTavernVersion、getTavernHelperVersion。
 * @returns {Promise<{tavern: string | null, helper: string | null, extensions: string[] | null, browser: string}>}
 */
export async function readEnvironment() {
  const [tavernVersion, helper, extensions] = await Promise.all([
    attempt('酒馆版本', () => globalThis.getTavernVersion?.()),
    attempt('酒馆助手版本', () => globalThis.getTavernHelperVersion?.()),
    attempt('扩展名单', enabledExtensions),
  ]);
  return { tavern: tavernVersion, helper, extensions, browser: hostWindow.navigator.userAgent };
}

const ok = text => ({ state: 'ok', text, lines: [] });
const warn = (...lines) => ({ state: 'warn', text: '', lines });
const fail = (...lines) => ({ state: 'err', text: '', lines });

/** 出错时的说明；换成说明的错误另附原文或补充信息，便于作者排查。检查结果会写进报告，不再另记一条警告。 */
const failWith = error => {
  const original = typeof error.cause === 'string' ? error.cause : hintFor(error.message) && error.message;
  return fail(readableReason(error), ...(original ? [original] : []));
};

function checkTavern(version) {
  const number = version?.match(/\d+\.\d+\.\d+/)?.[0];
  if (!number) return warn(`无法识别版本，请确认 SillyTavern 为 ${MIN_TAVERN_VERSION} 或以上版本`);
  if (compareVersions(number, MIN_TAVERN_VERSION) < 0) return fail(`${number} 版本过旧，请更新到 ${MIN_TAVERN_VERSION} 或以上版本`);
  return ok(version);
}

async function checkBooks() {
  const names = mountedWorldbooks().map(book => book.name);
  if (names.length === 0) return warn('没有开启全局世界书，请在酒馆的世界书面板中开启');
  const results = await Promise.all(
    names.map(async name => {
      try {
        const book = await readBook(name);
        return book?.entries && typeof book.entries === 'object' ? null : `“${name}”的内容不完整`;
      } catch (error) {
        return `“${name}”读取失败：${readableReason(error)}`;
      }
    }),
  );
  const problems = results.filter(Boolean);
  return problems.length > 0 ? fail(...problems) : ok(`${names.length} 本`);
}

async function checkStructures() {
  const { items, failed } = await readSchemaPage();
  const problems = [
    ...failed.map(name => `世界书“${name}”读取失败`),
    ...items.filter(item => item.error).map(item => `${item.id}（${item.worldbook}）：${item.error}`),
    ...items.filter(item => item.shadowedBy).map(item => `${item.id}（${item.worldbook}）：与“${item.shadowedBy}”中的 ID 重复，未加载`),
  ];
  if (problems.length > 0) return fail(...problems);
  return items.length > 0 ? ok(`${items.length} 个 ID`) : warn('开启的全局世界书中没有 GVU 结构条目');
}

/**
 * 逐项检查，一项出错不影响其他项。
 * @returns {Promise<{name: string, state: 'ok' | 'warn' | 'err', text: string, lines: string[]}[]>} text 是正常时的简短结果，lines 是问题和处理办法
 */
export async function runChecks(environment) {
  const checks = [
    ['SillyTavern', () => checkTavern(environment.tavern)],
    ['酒馆助手', () => (environment.helper ? ok(environment.helper) : warn('无法读取版本，请将酒馆助手更新到最新版本'))],
    ['酒馆设置', async () => {
      await checkSettings();
      return ok('');
    }],
    ['全局世界书', checkBooks],
    ['GVU 结构', checkStructures],
  ];
  return Promise.all(
    checks.map(async ([name, check]) => {
      try {
        return { name, ...(await check()) };
      } catch (error) {
        return { name, ...failWith(error) };
      }
    }),
  );
}
