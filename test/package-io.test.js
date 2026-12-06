// 导入与导出逻辑测试：用假的 SillyTavern 上下文和服务器，核对包文件读取、导入预览、写入与读回核对、导入记录和新建包。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MAX_PACKAGE_BYTES, buildPackage, validatePackage } from '../src/package.js';

// SillyTavern 的世界书模块：写入后 GVU 会刷新它的缓存
const tavernRoot = mkdtempSync(join(tmpdir(), 'gvu-tavern-'));
mkdirSync(join(tavernRoot, 'scripts'));
writeFileSync(join(tavernRoot, 'scripts', 'world-info.js'), 'export const worldInfoCache = new Map();\n');

const env = {};

/** 每个测试一份新的服务器与页面状态。 */
function reset() {
  Object.assign(env, {
    // 服务器上的世界书与全局正则
    books: {},
    serverRegex: [],
    // 本页内存中的设置
    extensionSettings: { regex: [], character_allowed_regex: [], preset_allowed_regex: {} },
    scriptVariables: {},
    dataset: {},
    reloads: 0,
    uuid: 0,
    settingsFail: false,
  });
}
reset();

const reply = value => ({ ok: true, json: async () => structuredClone(value) });
Object.assign(globalThis, {
  window: globalThis,
  document: { baseURI: pathToFileURL(`${tavernRoot}/`).href, body: { dataset: env.dataset }, querySelector: () => null },
  fetch: async (url, { body }) => {
    const data = JSON.parse(body);
    if (url === '/api/settings/get') {
      if (env.settingsFail) return { ok: false, status: 500 };
      return reply({ settings: JSON.stringify({ extension_settings: { regex: env.serverRegex } }), world_names: Object.keys(env.books) });
    }
    if (url === '/api/worldinfo/get') return reply(env.books[data.name] ?? { entries: {} });
    if (url === '/api/worldinfo/edit') {
      env.books[data.name] = structuredClone(data.data);
      return reply({});
    }
    throw new Error(`未模拟的请求 ${url}`);
  },
  SillyTavern: {
    getContext: () => ({
      extensionSettings: env.extensionSettings,
      saveSettingsDebounced: () => {
        env.serverRegex = structuredClone(env.extensionSettings.regex);
      },
      getPresetManager: () => null,
      characters: [],
      characterId: undefined,
      uuidv4: () => `uuid-${++env.uuid}`,
      getRequestHeaders: () => ({}),
      updateWorldInfoList: async () => {},
      reloadCurrentChat: async () => {
        env.reloads += 1;
      },
      reloadWorldInfoEditor: () => {},
      getWorldInfoNames: () => Object.keys(env.books),
      loadWorldInfo: async name => env.books[name] ?? null,
    }),
  },
  getVariables: () => structuredClone(env.scriptVariables),
  updateVariablesWith: updater => {
    env.scriptVariables = updater(structuredClone(env.scriptVariables));
  },
});

const io = await import('../src/package-io.js');

beforeEach(() => {
  reset();
  globalThis.document.body.dataset = env.dataset;
});

const STRUCTURE = JSON.stringify({ a: 'int' });
const nativeBook = (content = STRUCTURE) => ({ entries: { 0: { uid: 0, comment: '[GSchema_demo] 结构', content } } });
const nativeRegex = (name, extra = {}) => ({ id: 'x', scriptName: name, findRegex: '/a/g', replaceString: '', placement: [2], ...extra });

/** 校验后的示例包：一本世界书配对“隐藏”，另有“美化”。 */
function demoPackage({ bookContent, regexes = [nativeRegex('隐藏'), nativeRegex('美化')] } = {}) {
  const raw = buildPackage({ 名称: '示例', 版本: '1.0.0', 作者: '作者' }, [{ name: '示例世界书', data: nativeBook(bookContent), regexNames: ['隐藏'] }], regexes);
  return validatePackage(raw).pkg;
}

const fileOf = value => new Blob([typeof value === 'string' ? value : JSON.stringify(value)]);
const states = items => items.map(item => item.状态);

/** 走一遍导入：预览、核对、登记并写入。 */
async function importAll(pkg, location = io.defaultLocation(pkg), progress = () => {}) {
  const preview = await io.buildPreview(pkg, location);
  const plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  assert.equal(await io.recheckTargets(preview, plan), null);
  await io.startImport(pkg, plan, location, progress);
  return { preview, plan };
}

test('读取包文件：超过上限、不是 JSON、不是 GVU 包时整包拒绝并给出原因', async () => {
  const huge = { size: MAX_PACKAGE_BYTES + 1, text: async () => assert.fail('超过上限时不读取内容') };
  assert.match((await io.readPackageFile(huge)).errors[0], /上限/);
  assert.match((await io.readPackageFile(fileOf('{'))).errors[0], /不是合法的 JSON/);
  assert.match((await io.readPackageFile(fileOf({}))).errors[0], /不是 GVU 包/);
  const broken = { size: 1, text: async () => Promise.reject(new Error('磁盘错误')) };
  assert.match((await io.readPackageFile(broken)).errors[0], /读取文件失败：磁盘错误/);
  const ok = await io.readPackageFile(fileOf(demoPackage()));
  assert.equal(ok.ok, true);
  assert.equal(ok.pkg.名称, '示例');
});

test('预览：同名世界书和正则默认改名，名称比较不区分大小写和重音，覆盖时以预览时的内容为基线', async () => {
  env.books['示例世界书'] = nativeBook('旧');
  env.serverRegex = [nativeRegex('隐藏', { id: 'old' })];
  env.extensionSettings.regex = structuredClone(env.serverRegex);
  const pkg = demoPackage();
  const preview = await io.buildPreview(pkg, io.defaultLocation(pkg));
  const [bookItem] = preview.books;
  assert.equal(bookItem.existing, '示例世界书');
  assert.equal(bookItem.choice, 'rename');
  assert.equal(io.finalBookName(bookItem), '示例世界书_2');
  assert.deepEqual(bookItem.基线, nativeBook('旧'));
  const [hide, decorate] = preview.regexes;
  assert.equal(io.finalRegexName(hide), '隐藏_2');
  assert.equal(hide.matches[0].uniqueId, true);
  assert.equal(io.finalRegexName(decorate), '美化');
  bookItem.choice = 'overwrite';
  assert.equal(io.finalBookName(bookItem), '示例世界书');

  env.books = { CAFÉ: nativeBook() };
  const accented = validatePackage(buildPackage({ 名称: '包' }, [{ name: 'cafe', data: nativeBook(), regexNames: [] }], [])).pkg;
  assert.equal((await io.buildPreview(accented, null)).books[0].existing, 'CAFÉ');
});

test('核对页说明只按条件出现', async () => {
  const pkg = demoPackage();
  const preview = await io.buildPreview(pkg, io.defaultLocation(pkg));
  assert.deepEqual(io.importNotes(preview), ['世界书只导入，不挂载。', '全局正则对所有聊天生效。']);
  const ejs = structuredClone(pkg);
  ejs.世界书[0].内容.entries[1] = { content: '<%= user %>' };
  const notes = io.importNotes({ pkg: ejs, location: { 类型: '角色' }, books: [], regexes: [] });
  assert.deepEqual(notes, ['世界书只导入，不挂载。', '世界书含 EJS 代码，启用提示词模板时会执行。']);
  env.books['示例世界书'] = nativeBook();
  const overwrite = await io.buildPreview(pkg, null);
  overwrite.books[0].choice = 'overwrite';
  assert.ok(io.importNotes(overwrite).includes('覆盖后无法通过 GVU 恢复。'));
});

test('位置：可选位置中找不到时为 null；未允许的位置给出提示', () => {
  const locations = io.currentLocations();
  assert.equal(io.locationKeyOf(locations, { 类型: '全局' }), '全局');
  assert.equal(io.locationKeyOf(locations, { 类型: '角色', avatar: 'a.png', 目标: '角色' }), null);
  assert.equal(io.notAllowedNotice({ 类型: '全局' }), null);
  assert.equal(io.notAllowedNotice(null), null);
  const character = { 类型: '角色', avatar: 'a.png', 目标: '角色' };
  assert.equal(io.notAllowedNotice(character), '该角色的正则尚未允许，导入后不会生效。请在正则面板中允许。');
  assert.equal(io.notAllowedNotice(character, true), '正则已导入，但该角色的正则尚未允许。请在正则面板中允许。');
  env.extensionSettings.character_allowed_regex = ['a.png'];
  assert.equal(io.notAllowedNotice(character), null);
});

test('换位置后沿用世界书的改名或覆盖，没有改名可选的项不变', () => {
  const from = [
    { 原名: 'a', choice: 'overwrite' },
    { 原名: 'b', choice: 'overwrite' },
  ];
  const to = [
    { 原名: 'a', rename: 'a_2', choice: 'rename' },
    { 原名: 'b', rename: null, choice: 'rename' },
    { 原名: 'c', rename: 'c_2', choice: 'rename' },
  ];
  assert.deepEqual(io.carryBookChoices(from, to).map(item => item.choice), ['overwrite', 'rename', 'rename']);
});

test('导入：写入新世界书和全局正则，读回核对后登记记录；重试不重复追加', async () => {
  const pkg = demoPackage();
  const progress = [];
  const { plan } = await importAll(pkg, io.defaultLocation(pkg), (done, total) => progress.push([done, total]));
  assert.deepEqual(states([...plan.books, ...plan.regexes]), ['已写入', '已写入', '已写入']);
  assert.equal(io.isPlanDone(plan), true);
  assert.deepEqual(progress, [
    [0, 3],
    [1, 3],
    [3, 3],
  ]);
  assert.deepEqual(env.books['示例世界书'], pkg.世界书[0].内容);
  assert.deepEqual(
    env.serverRegex.map(script => [script.scriptName, script.id]),
    [
      ['隐藏', 'uuid-1'],
      ['美化', 'uuid-2'],
    ],
  );
  assert.equal(env.reloads, 1, '写入正则后重新载入聊天以刷新正则页面');
  assert.deepEqual(plan.notices, new Set());
  const record = io.readIndex().示例;
  assert.deepEqual(record.世界书.示例世界书, { 名称: '示例世界书', 正则: ['隐藏'] });
  assert.deepEqual(record.正则.美化, { 名称: '美化', id: 'uuid-2' });
  assert.deepEqual(record.位置, { 类型: '全局' });

  plan.regexes[1].状态 = '未确认';
  await io.writePending(pkg, plan, { 类型: '全局' });
  assert.equal(env.serverRegex.length, 2);
  assert.equal(plan.regexes[1].状态, '已写入');
});

test('生成中写入正则时不重新载入聊天，改为提示刷新页面', async () => {
  env.dataset.generating = 'true';
  const pkg = demoPackage();
  const { plan } = await importAll(pkg);
  assert.equal(env.reloads, 0);
  assert.ok(plan.notices.has('正则未出现，请在回复生成结束后刷新页面'));
});

test('写入前核对：确认后出现同名世界书或目标正则有变化时重新预览；所选位置已不可用时不写入', async () => {
  const pkg = demoPackage();
  let preview = await io.buildPreview(pkg, io.defaultLocation(pkg));
  let plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  env.books['示例世界书'] = nativeBook('别处新建');
  const changed = await io.recheckTargets(preview, plan);
  assert.equal(changed.reason, 'changed');
  assert.equal(changed.movedToGlobal, false);
  assert.equal(changed.preview.books[0].existing, '示例世界书');

  preview = changed.preview;
  plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  env.serverRegex = [nativeRegex('别处')];
  assert.equal((await io.recheckTargets(preview, plan)).reason, 'changed');

  const gone = { ...preview, location: { 类型: '角色', avatar: 'a.png', 目标: '角色' } };
  assert.deepEqual(await io.recheckTargets(gone, plan), { reason: 'unavailable' });
});

test('世界书写入的安全核对：只差大小写的已有书不写；被覆盖的书在别处改过时不覆盖；覆盖成功后读回一致', async () => {
  const latin = validatePackage(buildPackage({ 名称: '包' }, [{ name: 'Book', data: nativeBook(), regexNames: [] }], [])).pkg;
  let preview = await io.buildPreview(latin, null);
  let plan = io.toPlan(preview.books, [], []);
  // 确认后才出现只差大小写的书：大小写不敏感的文件系统上写入会覆盖它
  env.books.book = nativeBook('已有');
  await io.writePending(latin, plan, null);
  assert.equal(plan.books[0].状态, '未写入');
  assert.match(plan.books[0].错误, /大小写/);
  assert.equal(env.books.Book, undefined);

  const pkg = demoPackage({ regexes: [nativeRegex('隐藏')] });
  env.books = { 示例世界书: nativeBook('旧') };
  preview = await io.buildPreview(pkg, null);
  preview.books[0].choice = 'overwrite';
  plan = io.toPlan(preview.books, [], []);
  env.books['示例世界书'] = nativeBook('别处改过');
  await io.writePending(pkg, plan, null);
  assert.equal(plan.books[0].状态, '未写入');
  assert.match(plan.books[0].错误, /已在别处修改/);
  assert.deepEqual(env.books['示例世界书'], nativeBook('别处改过'));

  env.books['示例世界书'] = nativeBook('旧');
  preview = await io.buildPreview(pkg, null);
  preview.books[0].choice = 'overwrite';
  plan = io.toPlan(preview.books, [], []);
  await io.writePending(pkg, plan, null);
  assert.equal(plan.books[0].状态, '已写入');
  assert.deepEqual(env.books['示例世界书'], pkg.世界书[0].内容);
});

test('正则写入的安全核对：本页与服务器不一致、确认后目标有变化时不写', async () => {
  const pkg = demoPackage();
  const location = { 类型: '全局' };
  let preview = await io.buildPreview(pkg, location);
  let plan = io.toPlan([], preview.regexes, preview.baseline);
  env.extensionSettings.regex = [nativeRegex('尚未保存')];
  await io.writePending(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['未写入', '未写入']);
  assert.match(plan.regexes[0].错误, /本页的正则与服务器上的不一致/);
  assert.equal(env.serverRegex.length, 0);

  env.extensionSettings.regex = [];
  preview = await io.buildPreview(pkg, location);
  plan = io.toPlan([], preview.regexes, preview.baseline);
  env.serverRegex = [nativeRegex('别处')];
  env.extensionSettings.regex = structuredClone(env.serverRegex);
  await io.writePending(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['未写入', '未写入']);
  assert.match(plan.regexes[0].错误, /确认后有变化/);
});

test('正则写入的安全核对：本页与服务器只是字段顺序不同时照常写入', async () => {
  const existing = nativeRegex('已有');
  env.serverRegex = [existing];
  env.extensionSettings.regex = [Object.fromEntries(Object.entries(existing).reverse())];
  const pkg = demoPackage();
  const location = { 类型: '全局' };
  const preview = await io.buildPreview(pkg, location);
  const plan = io.toPlan([], preview.regexes, preview.baseline);
  await io.writePending(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
  assert.equal(env.serverRegex.length, 3);
});

test('正则写入的安全核对：提示词模板放在本页的临时正则不计入核对，写入后仍留在本页', async () => {
  const existing = nativeRegex('已有');
  const savedTemporary = { ...nativeRegex('旧临时'), scriptName: '\u200bold' };
  const pageTemporary = { ...nativeRegex('临时'), scriptName: '\u200bnew' };
  env.serverRegex = [existing, savedTemporary];
  env.extensionSettings.regex = [structuredClone(existing), pageTemporary];
  const pkg = demoPackage();
  const location = { 类型: '全局' };
  const preview = await io.buildPreview(pkg, location);
  const plan = io.toPlan([], preview.regexes, preview.baseline);
  await io.writePending(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
  assert.equal(env.extensionSettings.regex.length, 4);
  assert.deepEqual(env.extensionSettings.regex.at(-1), pageTemporary);
});

test('覆盖同名正则时沿用它的唯一 ID，原地替换；ID 重复时改用新 ID', async () => {
  env.serverRegex = [nativeRegex('隐藏', { id: 'keep', findRegex: '/old/' }), nativeRegex('其他', { id: 'dup' }), nativeRegex('隐藏', { id: 'dup' })];
  env.extensionSettings.regex = structuredClone(env.serverRegex);
  const pkg = demoPackage({ regexes: [nativeRegex('隐藏')] });
  const location = { 类型: '全局' };
  const preview = await io.buildPreview(pkg, location);
  const [item] = preview.regexes;
  assert.deepEqual(
    item.matches.map(match => [match.position, match.uniqueId]),
    [
      [1, true],
      [3, false],
    ],
  );
  item.choice = 'overwrite';
  const plan = io.toPlan([], preview.regexes, preview.baseline);
  assert.equal(plan.regexes[0].id, 'keep');
  await io.writePending(pkg, plan, location);
  assert.equal(plan.regexes[0].状态, '已写入');
  assert.deepEqual(
    env.serverRegex.map(script => [script.id, script.findRegex]),
    [
      ['keep', '/a/g'],
      ['dup', '/a/g'],
      ['dup', '/a/g'],
    ],
  );

  item.matchIndex = 1;
  assert.notEqual(io.toPlan([], preview.regexes, preview.baseline).regexes[0].id, 'dup');
});

test('已安装：按导入时间从新到旧，标出已不存在和未写入的项，只读本页内存', async t => {
  t.mock.method(console, 'warn', () => {});
  await importAll(demoPackage());
  io.updateRecord('更早', () => ({ 时间: '2000-01-01T00:00:00.000Z', 世界书: {}, 正则: {} }));
  let cards = await io.loadInstalled();
  assert.deepEqual(
    cards.map(card => card.name),
    ['示例', '更早'],
  );
  assert.deepEqual(cards[0].books, [{ name: '示例世界书', exists: true, regexes: [{ name: '隐藏', exists: true, written: true }] }]);
  assert.deepEqual(cards[0].others, [{ name: '美化', exists: true, written: true }]);

  delete env.books['示例世界书'];
  env.serverRegex = env.serverRegex.filter(script => script.scriptName !== '美化');
  env.extensionSettings.regex = structuredClone(env.serverRegex);
  cards = await io.loadInstalled();
  assert.equal(cards[0].books[0].exists, false);
  assert.equal(cards[0].others[0].exists, false);

  env.settingsFail = true;
  cards = await io.loadInstalled();
  assert.equal(cards[0].books[0].exists, false, '读本页内存，不请求整份设置');
  assert.equal(cards[0].others[0].exists, false);

  const partial = io.describeRecord({ 世界书: { 书: { 名称: '书', 正则: ['没写入'] } }, 正则: {} }, new Set(['书']), new Set());
  assert.deepEqual(partial.books[0].regexes, [{ name: '没写入', exists: false, written: false }]);
});

test('从记录中移除只删记录', async () => {
  await importAll(demoPackage());
  io.removeRecord('示例');
  assert.deepEqual(io.readIndex(), {});
  assert.ok(env.books['示例世界书']);
  assert.equal(env.serverRegex.length, 2);
});

test('新建包：只选一本世界书时全部配对，多本时按所属世界书；导出前用导入的规则校验', async () => {
  const owners = new Map([
    ['甲', '书一'],
    ['乙', '不存在'],
  ]);
  assert.deepEqual([...io.pairRegexes(['书一'], ['甲', '乙'], new Map())], [['书一', ['甲', '乙']]]);
  assert.deepEqual(
    [...io.pairRegexes(['书一', '书二'], ['甲', '乙'], owners)],
    [
      ['书一', ['甲']],
      ['书二', []],
    ],
  );
  assert.equal(io.defaultPackageName([], [nativeRegex('甲')]), '甲');
  assert.equal(io.defaultPackageName(['书一'], [nativeRegex('甲')]), '书一');
  assert.equal(io.packageFileName('a/b:c?'), 'a_b_c_.json');

  env.books = { 书一: nativeBook(), 书二: nativeBook(JSON.stringify({ b: 'int' })) };
  env.books.书二.entries[0].comment = '[GSchema_other] 结构';
  const made = await io.makePackage({ 名称: '包', 版本: '1.0.0', 作者: '' }, ['书一', '书二'], [nativeRegex('甲'), nativeRegex('乙')], owners);
  assert.equal(made.ok, true, made.errors?.join('\n'));
  assert.equal(made.fileName, '包.json');
  assert.deepEqual(
    made.pkg.世界书.map(book => book.正则),
    [['甲'], []],
  );
  const duplicate = await io.makePackage({ 名称: '包', 版本: '', 作者: '' }, ['书一'], [nativeRegex('甲'), nativeRegex('甲')], new Map());
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.errors.join('\n'), /重复/);
  await assert.rejects(io.makePackage({ 名称: '包', 版本: '', 作者: '' }, ['没有'], [], new Map()), /读取世界书“没有”失败/);
});

test('可打包的内容：世界书名单与各位置的正则，读取失败的位置列出原因', async () => {
  env.books = { 书一: nativeBook() };
  env.serverRegex = [nativeRegex('甲')];
  let sources = await io.packingSources();
  assert.deepEqual(sources.books, ['书一']);
  assert.deepEqual(
    sources.sources.map(source => [source.location.类型, source.scripts.map(script => script.scriptName)]),
    [['全局', ['甲']]],
  );
  env.settingsFail = true;
  sources = await io.packingSources();
  assert.deepEqual(sources.sources, []);
  assert.match(sources.errors[0], /读取全局的正则失败/);
});

// ── 结构与初始变量条目的写回 ──

const entryIo = await import('../src/entry-io.js');

const gvuEntry = (uid, comment, content, extra = {}) => ({ uid, comment, content, key: ['k'], constant: false, disable: true, displayIndex: uid, ...extra });
const gvuBook = (...entries) => ({ entries: Object.fromEntries(entries.map(entry => [entry.uid, entry])) });
const target = { worldbook: '书', id: 'demo', structureUid: 0 };
const okCheck = calls => (structureText, initTexts) => {
  calls.push([structureText, initTexts]);
  return { ok: true };
};

test('保存条目：改写结构和初始变量并写入服务器，复核收到改后的结构与按条目顺序排列的初始变量', async () => {
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'), gvuEntry(1, '[GInitVar_demo] 初始变量', '{"a":1}'), gvuEntry(2, '[GInitVar_other] 初始变量', '{}'));
  const calls = [];
  const edits = [
    { uid: 0, kind: 'structure', baseline: '{"a":"int"}', content: '{"a":"num"}' },
    { uid: 1, kind: 'init', baseline: '{"a":1}', content: '{"a":2.5}' },
  ];
  assert.deepEqual(await entryIo.saveEntries(target, edits, okCheck(calls)), { notice: null });
  assert.deepEqual(calls, [['{"a":"num"}', ['{"a":2.5}']]]);
  assert.equal(env.books['书'].entries[0].content, '{"a":"num"}');
  assert.equal(env.books['书'].entries[1].content, '{"a":2.5}');
  assert.equal(env.books['书'].entries[2].content, '{}');
});

test('保存条目：打开后内容被别处改过时抛 stale，服务器内容不变', async () => {
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"str"}'));
  const before = structuredClone(env.books['书']);
  const edits = [{ uid: 0, kind: 'structure', baseline: '{"a":"int"}', content: '{"a":"num"}' }];
  await assert.rejects(entryIo.saveEntries(target, edits, okCheck([])), error => error.stale === true && /已在别处修改/.test(error.message));
  assert.deepEqual(env.books['书'], before);
});

test('保存条目：标题被改成别的种类或 ID、条目被删除、结构条目不再是该 ID 时抛 stale', async () => {
  const stale = error => error.stale === true && /删除或改了标题/.test(error.message);
  const initEdit = [{ uid: 1, kind: 'init', baseline: '{}', content: '{"a":1}' }];
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'), gvuEntry(1, '[GInitVar_other] 初始变量', '{}'));
  await assert.rejects(entryIo.saveEntries(target, initEdit, okCheck([])), stale);
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'), gvuEntry(1, '[GSchema_demo] 初始变量', '{}'));
  await assert.rejects(entryIo.saveEntries(target, initEdit, okCheck([])), stale);
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'));
  await assert.rejects(entryIo.saveEntries(target, initEdit, okCheck([])), stale);
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_renamed] 结构', '{"a":"int"}'), gvuEntry(1, '[GInitVar_demo] 初始变量', '{}'));
  await assert.rejects(entryIo.saveEntries(target, initEdit, okCheck([])), stale);
  assert.equal(env.books['书'].entries[1].content, '{}');
});

test('保存条目：复核不合格时抛普通错误并给出原因，不写入', async () => {
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'));
  const before = structuredClone(env.books['书']);
  const edits = [{ uid: 0, kind: 'structure', baseline: '{"a":"int"}', content: '{' }];
  await assert.rejects(
    entryIo.saveEntries(target, edits, () => ({ ok: false, error: '结构条目不是合法的 JSON' })),
    error => error.stale === undefined && error.message === '结构条目不是合法的 JSON',
  );
  assert.deepEqual(env.books['书'], before);
});

test('保存条目：多条初始变量按 displayIndex 升序传给复核，缺省的排最后，相同时保持 uid 顺序', async () => {
  env.books['书'] = gvuBook(
    gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'),
    gvuEntry(1, '[GInitVar_demo] 甲', 'one', { displayIndex: 5 }),
    gvuEntry(2, '[GInitVar_demo] 乙', 'two', { displayIndex: 1 }),
    gvuEntry(3, '[GInitVar_demo] 丙', 'three', { displayIndex: undefined }),
    gvuEntry(4, '[GInitVar_demo] 丁', 'four', { displayIndex: 1 }),
    gvuEntry(5, '[GInitVar_other] 无关', 'other'),
  );
  const calls = [];
  await entryIo.saveEntries(target, [{ uid: 1, kind: 'init', baseline: 'one', content: 'ONE' }], okCheck(calls));
  assert.deepEqual(calls, [['{"a":"int"}', ['two', 'four', 'ONE', 'three']]]);
});

test('新建初始变量条目：复制结构条目的字段，关闭，排在最后；已有初始变量条目时抛 stale', async () => {
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}', { constant: true, group: '组' }), gvuEntry(7, '普通条目', '正文', { displayIndex: 9 }));
  assert.deepEqual(await entryIo.createInitEntry(target, '{"a":1}'), { notice: null });
  assert.deepEqual(env.books['书'].entries[8], {
    ...env.books['书'].entries[0],
    uid: 8,
    displayIndex: 10,
    comment: '[GInitVar_demo] 初始变量',
    content: '{"a":1}',
    disable: true,
  });
  assert.equal(env.books['书'].entries[8].constant, true);
  assert.equal(env.books['书'].entries[8].group, '组');
  await assert.rejects(entryIo.createInitEntry(target, '{}'), error => error.stale === true && /已有初始变量条目/.test(error.message));
  assert.equal(Object.keys(env.books['书'].entries).length, 3);
});

test('世界书已从服务器删除时，保存和新建都抛 stale', async () => {
  const edits = [{ uid: 0, kind: 'structure', baseline: '{}', content: '{"a":"int"}' }];
  await assert.rejects(entryIo.saveEntries(target, edits, okCheck([])), error => error.stale === true);
  await assert.rejects(entryIo.createInitEntry(target, '{}'), error => error.stale === true);
  assert.deepEqual(Object.keys(env.books), []);
});

test('写入后读回核对：页面缓存刷新失败只返回提示；写入被覆盖时抛未能确认', async () => {
  const edits = [{ uid: 0, kind: 'structure', baseline: '{"a":"int"}', content: '{"a":"num"}' }];
  env.books['书'] = gvuBook(gvuEntry(0, '[GSchema_demo] 结构', '{"a":"int"}'));
  const getContext = SillyTavern.getContext;
  SillyTavern.getContext = () => ({
    ...getContext(),
    reloadWorldInfoEditor: () => {
      throw new Error('编辑器不可用');
    },
  });
  try {
    const { notice } = await entryIo.saveEntries(target, edits, okCheck([]));
    assert.match(notice, /世界书“书”的页面缓存未能刷新，请刷新页面后再编辑它：编辑器不可用/);
    assert.equal(env.books['书'].entries[0].content, '{"a":"num"}');
  } finally {
    SillyTavern.getContext = getContext;
  }

  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => (url === '/api/worldinfo/edit' ? reply({}) : realFetch(url, init));
  try {
    await assert.rejects(
      entryIo.saveEntries(target, [{ ...edits[0], baseline: '{"a":"num"}', content: '{"a":"str"}' }], okCheck([])),
      error => error.stale === undefined && /未能确认写入/.test(error.message),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});
