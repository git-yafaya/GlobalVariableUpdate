// 导入与导出逻辑测试：用假的 SillyTavern 上下文和服务器，核对包文件读取、导入预览、写入与读回核对、导入记录和新建包。
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MAX_PACKAGE_BYTES, buildPackage, validatePackage } from '../src/package.js';

// SillyTavern 的世界书模块：写入后 GVU 会刷新它的缓存
const tavernRoot = mkdtempSync(join(tmpdir(), 'gvu-tavern-'));
mkdirSync(join(tavernRoot, 'scripts'));
writeFileSync(join(tavernRoot, 'scripts', 'world-info.js'), 'export const worldInfoCache = new Map(), world_names = [], selected_world_info = [];\nexport const deleteWorldInfo = name => globalThis.deleteBookInTavern(name);\n');
const worldInfo = await import(pathToFileURL(join(tavernRoot, 'scripts', 'world-info.js')));
after(() => rmSync(tavernRoot, { recursive: true }));

const env = {};

function fakeSelect() {
  return {
    options: [],
    get selectedOptions() { return this.options.filter(option => option.selected); },
    add(option) {
      this.options.push(option);
      option.remove = () => this.options.splice(this.options.indexOf(option), 1);
    },
  };
}

/** 每个测试一份新的服务器与页面状态。 */
function reset() {
  worldInfo.world_names.length = 0;
  worldInfo.selected_world_info.length = 0;
  Object.assign(env, {
    // 服务器上的世界书与全局正则
    books: {},
    serverRegex: [],
    preset: null,
    character: null,
    pageNames: null,
    // 本页内存中的设置
    extensionSettings: { regex: [], character_allowed_regex: [], preset_allowed_regex: {} },
    scriptVariables: {},
    dataset: {},
    reloads: 0,
    editorReloads: [],
    uuid: 0,
    settingsFail: false,
    deleteFail: null,
    requests: [],
    selects: { world_info: fakeSelect(), world_editor_select: fakeSelect() },
  });
}
reset();

const reply = value => ({ ok: true, json: async () => structuredClone(value) });
Object.assign(globalThis, {
  window: globalThis,
  document: { baseURI: pathToFileURL(`${tavernRoot}/`).href, body: { dataset: env.dataset }, querySelector: () => null, getElementById: id => env.selects[id] },
  Option: class {
    constructor(text, value, defaultSelected, selected) { Object.assign(this, { text, value, selected }); }
  },
  fetch: async (url, { body }) => {
    const data = JSON.parse(body);
    env.requests.push([url, data]);
    if (url === '/api/settings/get') {
      if (env.settingsFail) return { ok: false, status: 500 };
      return reply({
        settings: JSON.stringify({ extension_settings: { regex: env.serverRegex } }),
        world_names: Object.keys(env.books),
        openai_setting_names: env.preset ? [env.preset.name] : [],
        openai_settings: env.preset ? [JSON.stringify({ extensions: { regex_scripts: env.preset.saved } })] : [],
      });
    }
    if (url === '/api/characters/get') {
      assert.equal(data.avatar_url, env.character.avatar);
      return reply({ data: { extensions: { regex_scripts: env.character.saved } } });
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
      getPresetManager: () => env.preset && ({
        apiId: 'openai',
        getSelectedPresetName: () => env.preset.name,
        getPresetList: () => ({ preset_names: [env.preset.name] }),
        readPresetExtensionField: () => env.preset.page,
        writePresetExtensionField: ({ value }) => { env.preset.page = value; env.preset.saved = structuredClone(value); },
      }),
      characters: env.character ? [{ avatar: env.character.avatar, name: env.character.name }] : [],
      characterId: env.character ? 0 : undefined,
      writeExtensionField: (index, field, value) => { env.character.saved = structuredClone(value); },
      uuidv4: () => `uuid-${++env.uuid}`,
      getRequestHeaders: () => ({}),
      updateWorldInfoList: () => globalThis.fetch('/api/settings/get', { body: '{}' }),
      reloadCurrentChat: async () => {
        env.reloads += 1;
      },
      reloadWorldInfoEditor: name => {
        const editor = env.selects.world_editor_select;
        const current = Number(editor.selectedOptions[0]?.value ?? '');
        const index = worldInfo.world_names.indexOf(name);
        if (index >= 0 && current === index) {
          for (const option of editor.options) option.selected = option.value === String(index);
          env.editorReloads.push(name);
        }
      },
      getWorldInfoNames: () => env.pageNames ?? Object.keys(env.books),
      loadWorldInfo: async name => env.books[name] ?? null,
    }),
  },
  // 酒馆的 deleteWorldInfo：成功时返回 true，请求失败时返回 false
  deleteBookInTavern: async name => {
    if (env.deleteFail === name || !env.books[name]) return false;
    delete env.books[name];
    return true;
  },
  getVariables: () => structuredClone(env.scriptVariables),
  updateVariablesWith: updater => {
    env.scriptVariables = updater(structuredClone(env.scriptVariables));
  },
});

const io = await import('../src/package-io.js');
const tavernIo = await import('../src/tavern-io.js');
const entryIo = await import('../src/entry-io.js');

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
const settingsReads = () => env.requests.filter(([url]) => url === '/api/settings/get').length;

function twoBookPackage() {
  const pkg = demoPackage();
  pkg.世界书.push({ 名称: '附册', 内容: { entries: {} }, 正则: ['美化'] });
  return pkg;
}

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

test('临时正则前缀不能作为包内正则名称，导入导出均在写入前拒绝', async () => {
  const scripts = [nativeRegex('\u200b隐藏')];
  const meta = { 名称: '包' };
  const read = await io.readPackageFile(fileOf(buildPackage(meta, [], scripts)));
  const made = await io.makePackage(meta, [], scripts, new Map());
  for (const result of [read, made]) {
    assert.equal(result.ok, false);
    assert.match(result.errors[0], /U\+200B/);
  }
  assert.deepEqual(env.serverRegex, []);
  assert.deepEqual(io.readIndex(), {});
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
  const locations = tavernIo.currentLocations();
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

for (const target of ['全局', '预设']) {
  test(`导入两本世界书和两条正则到${target}：写前与写后各读一次设置，页面世界书列表保留选择`, async () => {
    env.books.原书 = nativeBook();
    worldInfo.world_names.push('原书');
    worldInfo.selected_world_info.push('原书');
    for (const select of Object.values(env.selects)) {
      select.add(new Option('请选择', '', false, false));
      select.add(new Option('原书', '0', false, true));
    }
    env.serverRegex = [nativeRegex('隐藏')];
    env.preset = { name: '当前预设', page: [], saved: [nativeRegex('美化')] };
    const { sources } = await io.packingSources();
    const file = await io.readPackageFile(fileOf({ ...twoBookPackage(), 正则: sources.flatMap(source => source.scripts) }));
    assert.ok(file.ok);
    const pkg = file.pkg;
    env.serverRegex = [];
    env.preset.saved = [];
    env.requests.length = 0; // 从选择导入文件起计数
    const locations = tavernIo.currentLocations();
    if (target === '预设') await io.buildPreview(pkg, locations.全局); // 核对页先显示默认位置，玩家再切换
    const { plan } = await importAll(pkg, locations[target]);
    assert.deepEqual(states([...plan.books, ...plan.regexes]), Array(4).fill('已写入'));
    assert.deepEqual(
      env.requests.map(([url]) => url).filter(url => url === '/api/settings/get' || url === '/api/worldinfo/edit'),
      ['/api/settings/get', '/api/worldinfo/edit', '/api/worldinfo/edit', '/api/settings/get'],
    );
    assert.deepEqual((target === '预设' ? env.preset.saved : env.serverRegex).map(script => script.scriptName), ['隐藏', '美化']);
    assert.deepEqual(target === '预设' ? env.serverRegex : env.preset.saved, []);
    assert.deepEqual(worldInfo.world_names, ['原书', '示例世界书', '附册']);
    for (const select of Object.values(env.selects)) {
      assert.deepEqual(select.options.map(option => [option.text, option.value]), [['请选择', ''], ['原书', '0'], ['示例世界书', '1'], ['附册', '2']]);
      assert.deepEqual(select.selectedOptions.map(option => option.text), ['原书']);
    }
  });
}

test('延时保存：两本覆盖书与全局正则在同一轮读回，后续每次等待后只新读一次设置', async t => {
  const pkg = twoBookPackage();
  for (const book of pkg.世界书) env.books[book.名称] = nativeBook('原内容');
  worldInfo.world_names.push(...Object.keys(env.books));
  env.selects.world_editor_select.add(new Option('示例世界书', '0', false, true));
  const trace = [];
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const response = await fetch(url, init);
    if (url !== '/api/settings/get') return response;
    trace.push('读设置');
    const saved = await response.json();
    if (settingsReads() === 2 || settingsReads() === 3) saved.settings = JSON.stringify({ extension_settings: { regex: [] } });
    return reply(saved);
  });
  t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
    trace.push(ms);
    if (ms === tavernIo.PENDING_SAVE_WAIT_MS) delete env.books.附册;
    queueMicrotask(resolve);
  });
  const location = io.defaultLocation(pkg);
  const preview = await io.buildPreview(pkg, location);
  for (const book of preview.books) book.choice = 'overwrite';
  const plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  assert.equal(await io.recheckTargets(preview, plan), null);
  await io.startImport(pkg, plan, location);
  assert.deepEqual(trace, ['读设置', '读设置', tavernIo.PENDING_SAVE_WAIT_MS, '读设置', 500, '读设置']);
  assert.deepEqual(states([...plan.books, ...plan.regexes]), ['已写入', '未确认', '已写入', '已写入']);
  assert.match(plan.books[1].错误, /未出现在世界书列表/);
  assert.equal(io.readIndex().示例.世界书.附册, undefined, '等待期间删除的空书仍须以新名单为准');
  assert.deepEqual(env.editorReloads, ['示例世界书']);
});

test('导入前世界书编辑器没有打开书时，刷新名单后仍保留空选择', async () => {
  const editor = env.selects.world_editor_select;
  editor.add(new Option('请选择', '', false, true));
  await importAll(twoBookPackage());
  assert.deepEqual(editor.selectedOptions.map(option => option.value), ['']);
  assert.deepEqual(env.editorReloads, []);
});

test('服务器未保存：写后核对最多十二轮，页面已有的正则仍标未确认；手动重试读最新结果', async t => {
  const ctx = SillyTavern.getContext();
  t.mock.method(SillyTavern, 'getContext', () => ({ ...ctx, saveSettingsDebounced() {} }));
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  const pkg = twoBookPackage();
  const location = io.defaultLocation(pkg);
  const { plan } = await importAll(pkg, location);
  assert.equal(settingsReads(), 1 + 12);
  assert.deepEqual(states(plan.books), ['已写入', '已写入']);
  assert.deepEqual(states(plan.regexes), ['未确认', '未确认']);
  assert.deepEqual(io.readIndex().示例.正则, {});
  env.serverRegex = structuredClone(env.extensionSettings.regex);
  await io.writePending(pkg, plan, location);
  assert.equal(settingsReads(), 1 + 12 + 1);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
});

test('保存失败后重试：本页只多了上次写入的正则时照常重写并确认，不要求刷新页面', async t => {
  const ctx = SillyTavern.getContext();
  const failing = t.mock.method(SillyTavern, 'getContext', () => ({ ...ctx, saveSettingsDebounced() {} }));
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  const pkg = demoPackage();
  const location = io.defaultLocation(pkg);
  const { plan } = await importAll(pkg, location);
  assert.deepEqual(states(plan.regexes), ['未确认', '未确认']);
  assert.equal(env.extensionSettings.regex.length, 2, '本页内存已是写入后的列表');
  assert.equal(env.serverRegex.length, 0);
  failing.mock.restore();
  await io.writePending(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
  assert.deepEqual(env.serverRegex.map(script => script.scriptName), ['隐藏', '美化']);
});

test('并发导入：全局和命名预设各用自己的核对结果，互不覆盖', async () => {
  env.preset = { name: '当前预设', page: [], saved: [] };
  const locations = tavernIo.currentLocations();
  const packages = ['全局', '预设'].map(name => buildPackage({ 名称: name }, [], [nativeRegex(name)]));
  const results = await Promise.all(packages.map(pkg => importAll(pkg, locations[pkg.名称])));
  assert.equal(settingsReads(), 4);
  assert.deepEqual(results.map(({ plan }) => states(plan.regexes)), [['已写入'], ['已写入']]);
  assert.deepEqual(env.serverRegex.map(script => script.scriptName), ['全局']);
  assert.deepEqual(env.preset.saved.map(script => script.scriptName), ['预设']);
});

test('仅导入角色正则：只读取该卡，确认以后卡上的修改不会被覆盖', async () => {
  env.character = { name: '角色甲', avatar: 'a.png', saved: [] };
  const pkg = buildPackage({ 名称: '角色包' }, [], [nativeRegex('隐藏')]);
  const location = tavernIo.currentLocations().角色;
  const { plan } = await importAll(pkg, location);
  assert.deepEqual(states(plan.regexes), ['已写入']);
  assert.equal(io.hasWrittenRegex(plan.regexes), true);
  const preview = await io.buildPreview(pkg, location);
  const next = io.toPlan([], preview.regexes, preview.baseline);
  assert.equal(await io.recheckTargets(preview, next), null);
  env.character.saved = [nativeRegex('别处刚写入的')];
  await io.startImport(pkg, next, location);
  assert.deepEqual(states(next.regexes), ['未写入']);
  assert.equal(io.hasWrittenRegex(next.regexes), false, '角色正则未写入时不能提示已导入');
  assert.deepEqual(env.character.saved, [nativeRegex('别处刚写入的')]);
  assert.deepEqual(env.requests, Array(7).fill(['/api/characters/get', { avatar_url: 'a.png' }]));
});

test('写前一本世界书时，别处刚创建的后一本世界书不会被覆盖', async t => {
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const response = await fetch(url, init);
    if (url === '/api/worldinfo/edit' && JSON.parse(init.body).name === '示例世界书') env.books.附册 = nativeBook('别人新建的');
    return response;
  });
  const { plan } = await importAll(twoBookPackage());
  assert.deepEqual(states(plan.books), ['已写入', '未写入']);
  assert.deepEqual(env.books.附册, nativeBook('别人新建的'));
  assert.equal(settingsReads(), 2);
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

test('页面名单过期：原来同名的书已删除或可用改名发生变化时，用同一份新设置重新预览', async () => {
  const pkg = demoPackage();
  const location = io.defaultLocation(pkg);
  env.pageNames = ['示例世界书'];
  const preview = await io.buildPreview(pkg, location);
  assert.equal(preview.books[0].rename, '示例世界书_2');
  let plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  let changed = await io.recheckTargets(preview, plan);
  assert.equal(changed.reason, 'changed');
  assert.equal(io.finalBookName(changed.preview.books[0]), '示例世界书');
  assert.equal(settingsReads(), 1);

  env.books = { 示例世界书: nativeBook(), 示例世界书_2: nativeBook() };
  plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  changed = await io.recheckTargets(preview, plan);
  assert.equal(changed.reason, 'changed');
  assert.equal(io.finalBookName(changed.preview.books[0]), '示例世界书_3');
  assert.equal(settingsReads(), 2);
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
  const existing = nativeRegex('隐藏', { id: '已有', findRegex: '/old/' });
  env.serverRegex = [existing];
  env.extensionSettings.regex = [Object.fromEntries(Object.entries(existing).reverse())];
  const pkg = demoPackage();
  const location = { 类型: '全局' };
  const preview = await io.buildPreview(pkg, location);
  preview.regexes[0].choice = 'overwrite';
  const plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  assert.equal(await io.recheckTargets(preview, plan), null);
  await io.startImport(pkg, plan, location);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
  assert.equal(env.serverRegex.length, 2);
  assert.equal(env.serverRegex[0].id, '已有');
  assert.equal(env.serverRegex[0].findRegex, '/a/g');
});

test('正则读回和重试不计对象字段顺序，仍核对整组规则的先后顺序', async t => {
  const getContext = SillyTavern.getContext;
  let writes = 0;
  let reorderScripts = false;
  t.mock.method(SillyTavern, 'getContext', () => ({
    ...getContext(),
    saveSettingsDebounced: () => {
      writes += 1;
      env.serverRegex = env.extensionSettings.regex.map(script => Object.fromEntries(Object.entries(script).reverse()));
      if (reorderScripts) env.serverRegex.reverse();
    },
  }));
  const pkg = demoPackage();
  const location = io.defaultLocation(pkg);
  const { plan } = await importAll(pkg, location);
  assert.deepEqual(states(plan.regexes), ['已写入', '已写入']);
  plan.regexes[0].状态 = '未确认';
  await io.writePending(pkg, plan, location);
  assert.equal(plan.regexes[0].状态, '已写入');
  assert.equal(writes, 1);
  assert.equal(io.readIndex().示例.正则.隐藏.id, 'uuid-1');

  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  reorderScripts = true;
  const changed = await importAll(buildPackage({ 名称: '其他包' }, [], [nativeRegex('其他')]), location);
  assert.deepEqual(states(changed.plan.regexes), ['未确认']);
  assert.equal(io.hasWrittenRegex(changed.plan.regexes), false);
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

test('删除包：删去记录中的世界书和正则及记录，别的世界书和正则不动', async () => {
  env.books['别的书'] = { entries: {} };
  env.serverRegex = [nativeRegex('隐藏', { id: 'mine' })];
  env.extensionSettings.regex = structuredClone(env.serverRegex);
  await importAll(demoPackage());
  assert.equal(env.serverRegex.length, 3);
  const plan = await io.planRemoval('示例');
  assert.deepEqual([plan.books, plan.regexes.length, plan.kept], [['示例世界书'], 2, []]);
  const reloads = env.reloads;
  assert.deepEqual(await io.removePackage('示例', plan), []);
  assert.deepEqual(Object.keys(env.books), ['别的书']);
  assert.deepEqual(env.serverRegex.map(script => script.id), ['mine'], '同名但不是导入的正则保留');
  assert.deepEqual(io.readIndex(), {});
  assert.equal(env.reloads, reloads + 1, '重新载入聊天，楼层按剩下的正则显示');
});

test('删除包：之后导入的包也在使用的项保留；较早的记录不妨碍删除', async () => {
  await importAll(demoPackage());
  const own = io.readIndex()['示例'];
  const [, shared] = Object.entries(own.正则)[0];
  io.updateRecord('后来', () => ({ ...own, 时间: '9999-01-01T00:00:00.000Z', 正则: { 甲: shared } }));
  const plan = await io.planRemoval('示例');
  assert.deepEqual(plan.books, []);
  assert.equal(plan.regexes.length, 1);
  assert.deepEqual(plan.kept, ['示例世界书', shared.名称]);
  const later = await io.planRemoval('后来');
  assert.deepEqual([later.books, later.kept], [['示例世界书'], []]);
});

test('删除包：本页正则与服务器不一致时什么都不删；世界书没删成时记录保留，可再删一次', async t => {
  t.mock.method(console, 'warn', () => {});
  await importAll(demoPackage());
  const plan = await io.planRemoval('示例');
  env.extensionSettings.regex.push(nativeRegex('未保存', { id: 'x' }));
  await assert.rejects(io.removePackage('示例', plan), /本页的正则与服务器上的不一致/);
  assert.ok(env.books['示例世界书']);
  assert.equal(env.serverRegex.length, 2);

  env.extensionSettings.regex.pop();
  env.deleteFail = '示例世界书';
  await assert.rejects(io.removePackage('示例', plan), /未能删除世界书“示例世界书”/);
  assert.equal(env.serverRegex.length, 0);
  assert.ok(io.readIndex()['示例']);
  env.deleteFail = null;
  const rest = await io.planRemoval('示例');
  assert.deepEqual([rest.books, rest.regexes], [['示例世界书'], []]);
  await io.removePackage('示例', rest);
  assert.deepEqual([env.books, io.readIndex()], [{}, {}]);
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

test('新建包遇到空书时复核名单和原文件，找不到的书不导出，真实空书保留', async t => {
  const getContext = SillyTavern.getContext;
  t.mock.method(SillyTavern, 'getContext', () => ({ ...getContext(), loadWorldInfo: async () => ({ entries: {} }) }));
  env.books.空书 = { entries: {}, meta: '保留' };
  env.books.正文 = nativeBook();
  const made = await io.makePackage({ 名称: '包' }, ['空书', '正文'], [], new Map());
  assert.deepEqual(made.pkg.世界书.map(book => book.内容), [env.books.空书, env.books.正文]);
  assert.equal(settingsReads(), 1);
  await assert.rejects(io.makePackage({ 名称: '包' }, ['已删除'], [], new Map()), /读取世界书“已删除”失败/);
  env.settingsFail = true;
  await assert.rejects(io.makePackage({ 名称: '包' }, ['空书'], [], new Map()), /500/);
});

test('新建包按下载时带缩进的 UTF-8 文件判定 20 MB 上限', async () => {
  const make = text => io.makePackage({ 名称: '示例包' }, [], [nativeRegex('隐藏', { replaceString: text })], new Map());
  const base = await make('示例');
  assert.equal(await base.blob.text(), JSON.stringify(base.pkg, null, 2));
  assert.ok((await io.readPackageFile(base.blob)).ok);
  const text = '示例' + 'a'.repeat(MAX_PACKAGE_BYTES - base.blob.size);
  assert.equal((await make(text)).blob.size, MAX_PACKAGE_BYTES);
  const result = await make(text + 'a');
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /20 MB 上限/);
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

const gvuEntry = (uid, comment, content, extra = {}) => ({ uid, comment, content, key: ['k'], constant: false, disable: true, displayIndex: uid, ...extra });
const gvuBook = (...entries) => ({ entries: Object.fromEntries(entries.map(entry => [entry.uid, entry])) });
const target = { worldbook: '书', id: 'demo', structureUid: 0, baselineStructure: STRUCTURE };
const okCheck = calls => (structureText, initTexts) => {
  calls.push([structureText, initTexts]);
  return { ok: true };
};

test('世界书缓存仅字段顺序不同可继续保存，条目内容变化仍能发现', async t => {
  const book = nativeBook();
  const entry = book.entries[0];
  worldInfo.worldInfoCache.set('书', { entries: { 0: Object.fromEntries(Object.entries(entry).reverse()) } });
  t.after(() => worldInfo.worldInfoCache.delete('书'));
  assert.equal(await tavernIo.hasUnsavedEdits('书', book), false);
  entry.content = '修改后';
  assert.equal(await tavernIo.hasUnsavedEdits('书', book), true);
});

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

test('保存条目：entries 的键与 uid 不同（导入的原生书）时按 uid 找条目', async () => {
  const structure = gvuEntry(7, '[GSchema_demo] 结构', '{"a":"int"}');
  const init = gvuEntry(9, '[GInitVar_demo] 初始变量', '{"a":1}');
  env.books['书'] = { entries: { 0: structure, 1: init, 7: gvuEntry(5, '世界观', '无关') } };
  const edits = [{ uid: 7, kind: 'structure', baseline: '{"a":"int"}', content: '{"a":"num"}' }];
  assert.deepEqual(await entryIo.saveEntries({ ...target, structureUid: 7 }, edits, okCheck([])), { notice: null });
  assert.equal(env.books['书'].entries[0].content, '{"a":"num"}');
  assert.equal(env.books['书'].entries[7].content, '无关');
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
  env.selects.world_editor_select.add(new Option('书', '0', false, true));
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

test('从服务器读入：列出未挂载书的所有 ID，原样返回有序初始正文，并指出缺结构和多结构', async () => {
  env.pageNames = [];
  env.books.未挂载 = gvuBook(
    gvuEntry(0, '[GSchema_demo] 结构', STRUCTURE),
    gvuEntry(1, '[GInitVar_demo] 后', 'a: {{user}}\n', { displayIndex: undefined }),
    gvuEntry(2, '前置 [gINitvar_demo]', '{"a":1}'),
    gvuEntry(3, '[GInitVar_missing]', '{}'),
    gvuEntry(4, '[GSchema_double]', '{}'),
    gvuEntry(5, '[GSchema_double]', '{"b":"int"}'),
    gvuEntry(6, '[GSchema_bad]', '{'),
    gvuEntry(7, '一般条目', '正文'),
    gvuEntry(8, '[GInitVar_bad]', undefined),
  );
  const [normal, missing, double, bad] = await entryIo.readSchemaBook('未挂载');
  assert.deepEqual(normal, { id: 'demo', structureText: STRUCTURE, initTexts: ['{"a":1}', 'a: {{user}}\n'], error: null });
  assert.match(missing.error, /missing.*缺少结构/);
  assert.match(double.error, /double.*多条结构/);
  assert.equal(bad.structureText, '{'); // 解析错误由编辑器校验所选项时报告
  assert.deepEqual(bad.initTexts, ['']);
  assert.deepEqual(env.requests.map(([url]) => url), ['/api/settings/get', '/api/worldinfo/get']);
});

const saveAsTarget = { worldbook: '目标书', id: 'copy' };
const draft = { structureText: '{"a":"num"}', initTexts: ['a: 2.5\n'], edits: [] };
const noOverwrite = () => assert.fail('不应询问覆盖');
const editRequests = () => env.requests.filter(([url]) => url === '/api/worldinfo/edit');

test('另存新建：将未保存的草稿写入空书，新条目复制源结构字段并关闭，无初始正文时仍建一条', async t => {
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  env.books.书 = gvuBook(gvuEntry(0, '[GSchema_demo] 自定标题', STRUCTURE, { group: '分组', disable: false }));
  const original = structuredClone(env.books.书);
  env.books.目标书 = { ...gvuBook(), meta: '保留' };
  worldInfo.worldInfoCache.set('目标书', structuredClone(env.books.目标书));
  t.after(() => worldInfo.worldInfoCache.delete('目标书'));
  worldInfo.world_names.push('目标书');
  env.selects.world_editor_select.add(new Option('目标书', '0', false, true));
  const calls = [];
  const result = await entryIo.saveEntriesAs(target, saveAsTarget, { ...draft, initTexts: [] }, okCheck(calls), noOverwrite);
  assert.deepEqual(result, { notice: null });
  assert.deepEqual(calls, [[draft.structureText, ['']]]);
  const structure = { ...original.entries[0], comment: '[GSchema_copy] 结构', content: draft.structureText, disable: true };
  assert.deepEqual(env.books.目标书, { ...gvuBook(structure, { ...structure, uid: 1, displayIndex: 1, comment: '[GInitVar_copy] 初始变量', content: '' }), meta: '保留' });
  assert.deepEqual(env.books.书, original);
  assert.deepEqual(worldInfo.worldInfoCache.get('目标书'), env.books.目标书);
  assert.deepEqual(env.editorReloads, ['目标书']);
  assert.equal(editRequests().length, 1);
});

test('另存覆盖：同书其他 ID 按顺序保留第一条结构、移除已确认的重复结构，多余初始仅清空，保留并发的无关改动', async t => {
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  const source = gvuEntry(0, '[GSchema_demo] 源条目', STRUCTURE);
  const first = gvuEntry(2, '[GSchema_copy] 自定标题', '{}', { disable: false, displayIndex: 1, group: '保留' });
  const oldInit = gvuEntry(3, '[GInitVar_copy] 旧第二条', '旧二', { group: '仍保留' });
  env.books.书 = gvuBook(
    source, gvuEntry(1, '[GSchema_copy] 重复', '', { displayIndex: 6 }), first, oldInit,
    gvuEntry(4, '[GInitVar_copy] 第一条', '旧一', { displayIndex: 0 }), gvuEntry(5, '普通条目', '旧正文'),
  );
  env.books.书.entries[1].uid = 0; // 原生文件可能保留错误 uid；不能据此删除源条目
  const calls = [];
  const result = await entryIo.saveEntriesAs(target, { worldbook: '书', id: 'copy' }, draft, okCheck(calls), async details => {
    assert.deepEqual(details, { duplicateStructures: 1 });
    assert.equal(editRequests().length, 0);
    env.books.书.entries[5].content = '别人刚改的正文';
    env.books.书.meta = '别人刚改的书设置';
    return true;
  });
  assert.deepEqual(result, { notice: null });
  assert.deepEqual(calls, [[draft.structureText, [...draft.initTexts, '']]]);
  const { entries, meta } = env.books.书;
  assert.deepEqual(entries[0], source);
  assert.equal(entries[1], undefined);
  assert.deepEqual(entries[2], { ...first, content: draft.structureText });
  assert.deepEqual(entries[3], { ...oldInit, content: '' });
  assert.equal(entries[4].content, draft.initTexts[0]);
  assert.equal(entries[5].content, '别人刚改的正文');
  assert.equal(meta, '别人刚改的书设置');
  assert.equal(editRequests().length, 1);
});

test('另存覆盖：目标只有初始变量也先确认，取消不写，确认后补结构并保留初始条目字段', async t => {
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  env.books.书 = gvuBook(gvuEntry(0, '[GSchema_demo]', STRUCTURE, { group: '源组' }));
  const init = gvuEntry(3, '目标 [GInitVar_copy]', '旧正文', { group: '原组' });
  env.books.目标书 = gvuBook(init);
  assert.equal(await entryIo.saveEntriesAs(target, saveAsTarget, draft, okCheck([]), () => false), null);
  assert.deepEqual(env.books.目标书, gvuBook(init));
  assert.equal(editRequests().length, 0);
  await entryIo.saveEntriesAs(target, saveAsTarget, draft, okCheck([]), details => {
    assert.deepEqual(details, { duplicateStructures: 0 });
    return true;
  });
  assert.deepEqual(env.books.目标书.entries[3], { ...init, content: draft.initTexts[0] });
  assert.equal(env.books.目标书.entries[4].comment, '[GSchema_copy] 结构');
  assert.equal(env.books.目标书.entries[4].group, '源组');
  assert.equal(editRequests().length, 1);
});

test('另存等同保存：只写改动过的原条目，不补初始条目；干净草稿不落盘', async t => {
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  const structure = gvuEntry(0, '[GSchema_demo]', STRUCTURE);
  env.books.书 = gvuBook(structure);
  const current = { worldbook: '书', id: 'demo' };
  const edits = [{ uid: 0, kind: 'structure', baseline: STRUCTURE, content: draft.structureText }];
  assert.deepEqual(await entryIo.saveEntriesAs(target, current, { ...draft, initTexts: [], edits }, okCheck([]), noOverwrite), { notice: null });
  assert.deepEqual(env.books.书, gvuBook({ ...structure, content: draft.structureText }));
  assert.deepEqual(await entryIo.saveEntriesAs(target, current, { ...draft, initTexts: [] }, okCheck([]), noOverwrite), { notice: null });
  assert.equal(editRequests().length, 1);
});

test('另存遇冲突：保留名不发请求，确认期间目标初始正文变化或读源书时刚出现同 ID 均不覆盖', async t => {
  env.books.书 = gvuBook(gvuEntry(0, '[GSchema_demo]', STRUCTURE));
  await assert.rejects(entryIo.saveEntriesAs(target, { ...saveAsTarget, id: 'gvu' }, draft, okCheck([]), noOverwrite), /保留名/);
  assert.equal(env.requests.length, 0);
  env.books.目标书 = gvuBook(gvuEntry(0, '[GSchema_copy]', '{}'), gvuEntry(1, '[GInitVar_copy]', '{}'));
  await assert.rejects(entryIo.saveEntriesAs(target, saveAsTarget, draft, okCheck([]), () => {
    env.books.目标书.entries[1].content = '别人刚改的初始变量';
    return true;
  }), /已在别处修改/);
  assert.equal(env.books.目标书.entries[1].content, '别人刚改的初始变量');

  env.books.目标书 = gvuBook();
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const response = await fetch(url, init);
    if (url === '/api/worldinfo/get' && JSON.parse(init.body).name === '书') env.books.目标书 = gvuBook(gvuEntry(0, '[GSchema_copy]', '别人刚建的结构'));
    return response;
  });
  await assert.rejects(entryIo.saveEntriesAs(target, saveAsTarget, draft, okCheck([]), noOverwrite), /已在别处修改/);
  assert.equal(env.books.目标书.entries[0].content, '别人刚建的结构');
  assert.equal(editRequests().length, 0);
});

test('另存校验与读回：复核失败不写，写后出现重复结构不能报告成功', async t => {
  env.books.书 = gvuBook(gvuEntry(0, '[GSchema_demo]', STRUCTURE));
  env.books.目标书 = gvuBook(gvuEntry(0, '[GSchema_copy]', '{}'));
  await assert.rejects(entryIo.saveEntriesAs(target, saveAsTarget, draft, () => ({ ok: false, error: '初始变量有误' }), () => true), /初始变量有误/);
  assert.equal(editRequests().length, 0);
  t.mock.method(globalThis, 'setTimeout', resolve => {
    env.books.目标书.entries[9] = gvuEntry(9, '[GSchema_copy]', '{}');
    queueMicrotask(resolve);
  });
  await assert.rejects(entryIo.saveEntriesAs(target, saveAsTarget, draft, okCheck([]), () => true), /未能确认写入/);
  assert.equal(editRequests().length, 1);
  assert.equal(env.books.目标书.entries[1].comment, '[GInitVar_copy] 初始变量');
});

test('保存读入草稿：按初始条目顺序覆盖、补建或清空正文；整组基线已变时不写', async t => {
  t.mock.method(globalThis, 'setTimeout', resolve => queueMicrotask(resolve));
  const first = gvuEntry(2, '[GInitVar_demo] 第一条', '一');
  const second = gvuEntry(1, '[GInitVar_demo] 第二条', '二', { displayIndex: undefined });
  env.books.书 = gvuBook(gvuEntry(0, '[GSchema_demo]', STRUCTURE, { group: '结构组' }), first, second);
  const edits = [{ uid: 0, kind: 'structure', baseline: STRUCTURE, content: draft.structureText }];
  const initTexts = ['甲', '乙', '丙'];
  const calls = [];
  await entryIo.saveEntries(target, edits, okCheck(calls), { baselineStructure: STRUCTURE, baselineInits: [first, second], initTexts });
  assert.deepEqual(calls, [[draft.structureText, initTexts]]);
  assert.equal(env.books.书.entries[2].content, '甲');
  assert.equal(env.books.书.entries[1].content, '乙');
  assert.equal(env.books.书.entries[3].group, '结构组');
  assert.deepEqual((await entryIo.readSchemaBook('书'))[0].initTexts, initTexts);

  const baselineInits = [2, 1, 3].map(uid => structuredClone(env.books.书.entries[uid]));
  const imported = { baselineStructure: draft.structureText, baselineInits, initTexts: ['新甲'] };
  await entryIo.saveEntriesAs(target, target, { ...draft, imported }, okCheck([]), noOverwrite);
  assert.deepEqual((await entryIo.readSchemaBook('书'))[0].initTexts, ['新甲', '', '']);
  assert.equal(Object.keys(env.books.书.entries).length, 4);
  await assert.rejects(entryIo.saveEntries(target, [], okCheck([]), { ...imported, initTexts: [] }), error => error.stale === true);
  assert.equal(editRequests().length, 2);
});

test('保存读入草稿：条数相同也核对整组，别处追加初始条目或更改草稿未改的结构时均保留服务器内容', async () => {
  const structure = gvuEntry(0, '[GSchema_demo]', STRUCTURE);
  const init = gvuEntry(1, '[GInitVar_demo]', '{"a":1}');
  const imported = { baselineStructure: STRUCTURE, baselineInits: [init], initTexts: ['{"a":2}'] };
  const save = () => entryIo.saveEntries(target, [], okCheck([]), imported);
  const extra = gvuEntry(2, '[GInitVar_demo]', '{"a":3}');
  env.books.书 = gvuBook(structure, init, extra);
  await assert.rejects(save(), error => error.stale && /初始变量/.test(error.message));
  assert.deepEqual(env.books.书, gvuBook(structure, init, extra));
  env.books.书 = gvuBook({ ...structure, content: '{"a":"str"}' }, init);
  await assert.rejects(save(), error => error.stale && /结构条目/.test(error.message));
  assert.equal(env.books.书.entries[0].content, '{"a":"str"}');
  assert.equal(editRequests().length, 0);
});

test('保存读入草稿：写后结构的 UID、标题种类、ID 或正文被修改时，即使初始条目已写入也不报告成功', async t => {
  const structure = gvuEntry(0, '[GSchema_demo]', STRUCTURE);
  const init = gvuEntry(1, '[GInitVar_demo]', '{"a":1}');
  const imported = { baselineStructure: STRUCTURE, baselineInits: [init], initTexts: ['{"a":2}'] };
  let changed;
  t.mock.method(globalThis, 'setTimeout', resolve => {
    Object.assign(env.books.书.entries[0], changed);
    queueMicrotask(resolve);
  });
  for (changed of [{ uid: 9 }, { comment: '[GInitVar_demo]' }, { comment: '[GSchema_other]' }, { content: '{}' }]) {
    env.books.书 = gvuBook(structure, init);
    await assert.rejects(entryIo.saveEntries(target, [], okCheck([]), imported), /未能确认写入/);
    assert.equal(env.books.书.entries[1].content, '{"a":2}');
  }
});

test('服务器返回的设置缺少内容时停止导入：说明原因，附上返回的字段名，不写入', async t => {
  const pkg = demoPackage();
  const location = { 类型: '全局' };
  const preview = await io.buildPreview(pkg, location);
  const plan = io.toPlan(preview.books, preview.regexes, preview.baseline);
  const original = globalThis.fetch;
  let response;
  t.mock.method(globalThis, 'fetch', (url, init) => (url === '/api/settings/get' ? reply(response) : original(url, init)));
  // 缺少名单时也要停下：当成没有世界书会直接覆盖同名的书
  for (response of [{ world_names: [] }, { settings: '{}' }, { result: 'ok' }]) {
    await assert.rejects(io.recheckTargets(preview, plan), error => /设置不完整/.test(error.message) && error.cause === `返回的字段：${Object.keys(response)[0]}`);
    await assert.rejects(tavernIo.checkSettings(), /设置不完整/);
  }
  assert.deepEqual(env.books, {});
  assert.deepEqual(env.extensionSettings.regex, []);
  response = { settings: '{}', world_names: [] };
  await tavernIo.checkSettings();
});
