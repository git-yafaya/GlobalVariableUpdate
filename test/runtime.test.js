// 运行时测试：用假的酒馆助手全局函数按 SillyTavern 的事件顺序驱动，核对初始化、结算和重算楼层。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// 每次 setup 载入一份新的运行时：runtime/ 下的模块跟随 runtime.js 的 ?instance 参数，各实例的状态互不影响
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    const instance = /\?instance=\d+$/.exec(context.parentURL ?? '')?.[0];
    return instance && resolved.url.includes('/src/runtime/') ? { ...resolved, url: resolved.url + instance } : resolved;
  },
});

const STRUCTURE = id => JSON.stringify({ x: 'int', 列表: 'str[]' });
const INIT = JSON.stringify({ x: 1 });
const entriesOf = id => [
  { name: `[GSchema_${id}] 结构`, content: STRUCTURE(id) },
  { name: `[GInitVar_${id}] 初始变量`, content: INIT },
];
const block = (id, operations) => `<GlobalUpdateVariable_${id}><GVUJSONPatch>${JSON.stringify(operations)}</GVUJSONPatch></GlobalUpdateVariable_${id}>`;
const set = (id, value) => block(id, [{ op: 'replace', path: '/x', value }]);
const push = (id, value) => block(id, [{ op: 'add', path: '/列表/-', value }]);

let loadCount = 0;

function variablesOf(message) {
  if (!message) return undefined;
  return Array.isArray(message.variables) ? message.variables[message.swipe_id ?? 0] : message.variables;
}

/** 搭建假的酒馆环境并加载一份新的运行时实例。 */
async function setup({ ids = ['aaa'], chat = [] } = {}) {
  const handlers = new Map();
  const env = {
    chat,
    books: { 书: ids.flatMap(entriesOf) },
    failingBooks: new Set(),
    chatId: 'chat-1',
    avatar: 'a.png',
    saved: 0,
    // saveFails 为真时保存不落盘
    saveFails: false,
    serverChats: {},
    dataset: {},
    // 脚本变量：GVU 自己的设置
    scriptVariables: {},
    // 酒馆的扩展设置：独立模型解析的配置存在这里
    extensionSettings: {},
    // 解析模型的回复，依次取用；元素为文本，或返回文本、抛出错误的函数
    replies: [],
    // 发给解析模型的请求：参数，以及发出时最新一楼的数据和触发的条目标题
    requests: [],
  };
  env.emit = async (event, ...args) => {
    for (const handler of handlers.get(event) ?? []) await handler(...args);
  };
  /** 按酒馆的顺序扫描一次世界书，返回触发的条目标题；keyword 条目不触发。 */
  env.scanLore = async () => {
    const lores = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    for (const [world, entries] of Object.entries(env.books)) {
      lores.globalLore.push(...entries.filter(entry => entry.enabled !== false).map(entry => ({ world, comment: entry.name, keyword: entry.keyword })));
    }
    await env.emit('WORLDINFO_ENTRIES_LOADED', lores);
    const activated = Object.values(lores).flat().filter(entry => !entry.keyword);
    // 没有触发任何条目时酒馆不发这个事件
    if (activated.length > 0) await env.emit('WORLD_INFO_ACTIVATED', activated);
    return activated.map(entry => entry.comment);
  };
  const context = () => ({
    chat: env.chat,
    characters: [{ name: '角色', avatar: env.avatar }],
    characterId: 0,
    getCurrentChatId: () => env.chatId,
    extensionSettings: env.extensionSettings,
    saveSettingsDebounced() {},
    getRequestHeaders: () => ({}),
    saveChat: async () => {
      env.saved += 1;
      if (!env.saveFails) env.serverChats[env.avatar] = structuredClone(env.chat);
    },
  });
  Object.assign(globalThis, {
    window: globalThis,
    document: { body: { dataset: env.dataset } },
    fetch: async (url, { body }) => {
      if (url === '/api/worldinfo/get') {
        const { name } = JSON.parse(body);
        if (env.failingBooks.has(name)) return { ok: false, status: 500 };
        return { ok: true, json: async () => ({ entries: Object.fromEntries((env.books[name] ?? []).map((entry, uid) => [uid, { comment: entry.name }])) }) };
      }
      const chat = env.serverChats[JSON.parse(body).avatar_url] ?? [];
      // 服务器聊天首行是聊天头，正文在 mes，变量按候选序号存放。
      return { ok: true, json: async () => [{ header: true }, ...chat.map(message => ({
        ...message, mes: message.message, variables: Array.isArray(message.variables) ? message.variables : [message.variables],
      }))] };
    },
    // 酒馆助手自带的 YAML 与宏展开；测试中 JSON 足够，宏只替换 {{user}}
    YAML: { parse: JSON.parse },
    substitudeMacros: text => text.replaceAll('{{user}}', '小白'),
    SillyTavern: { getContext: context },
    $: () => ({ length: 0, each() {}, siblings: () => ({ remove() {} }) }),
    tavern_events: new Proxy({}, { get: (_target, key) => String(key) }),
    eventOn: (event, handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
    eventMakeFirst: (event, handler) => handlers.set(event, [handler, ...(handlers.get(event) ?? [])]),
    getGlobalWorldbookNames: () => Object.keys(env.books),
    getWorldbookNames: () => Object.keys(env.books),
    getCharWorldbookNames: () => ({ primary: null, additional: [] }),
    getChatWorldbookName: () => null,
    getWorldbook: async name => {
      if (env.failingBooks.has(name)) throw new Error('读取失败');
      return env.books[name];
    },
    getVariables: ({ type, message_id }) => structuredClone(type === 'script' ? env.scriptVariables : variablesOf(env.chat[message_id]) ?? {}),
    updateVariablesWith: (updater, { type, message_id }) => {
      if (type === 'script') {
        env.scriptVariables = updater(structuredClone(env.scriptVariables));
        return;
      }
      const message = env.chat[message_id];
      const next = updater(structuredClone(variablesOf(message) ?? {}));
      if (Array.isArray(message.variables)) message.variables[message.swipe_id ?? 0] = next;
      else message.variables = next;
    },
    // 酒馆助手把非用户、非旁白的工具结果也返回为 assistant。
    getChatMessages: id => [{ role: env.chat[id].role === 'tool' ? 'assistant' : env.chat[id].role, message: env.chat[id].message }],
    // 酒馆助手改写当前回复的正文；占位符补在末尾
    setChatMessages: async (updates, { refresh } = {}) => {
      for (const { message_id, message } of updates) env.chat[message_id].message = message;
      // 刷新楼层时也发显示事件，但只带楼层号
      if (refresh === 'affected') for (const { message_id } of updates) await env.emit('CHARACTER_MESSAGE_RENDERED', message_id);
    },
    // 与酒馆助手 4.13.1 相同的事件顺序；提示词组装好之后、请求发出之前可以停止
    generateRaw: async config => {
      await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
      const entries = await env.scanLore();
      await env.emit('GENERATE_AFTER_DATA', {}, false);
      if (env.stopped === config.generation_id) throw '已停止';
      env.requests.push({ config, entries, data: structuredClone(variablesOf(env.chat.at(-1))) });
      const reply = env.replies.shift() ?? '';
      const text = typeof reply === 'function' ? await reply() : reply;
      if (env.stopped === config.generation_id) throw '已停止';
      return text;
    },
    stopGenerationById: id => {
      env.stopped = id;
      env.emit('GENERATION_STOPPED', id);
      return true;
    },
    retrieveDisplayedMessage: () => ({ length: 0 }),
  });
  // GVU 的提示框画在页面上，测试中换成空函数；个别用例再替换成记录器
  env.notifier = (await import('../src/toast.js')).notifier;
  Object.assign(env.notifier, { success() {}, info() {}, warning() {}, error() {} });
  env.runtime = await import(`../src/runtime.js?instance=${++loadCount}`);
  await new Promise(resolve => setTimeout(resolve, 0));
  /**
   * 按 SillyTavern 的顺序跑一次生成：开始 → 生成前准备 → （插入用户楼）→ 写回复 → 收到 → 解除锁定并结束。
   * apply 返回新回复的楼层号。
   */
  env.generate = async (type, apply, { receivedType = type, streaming = false, setup: before } = {}) => {
    before?.();
    env.dataset.generating = 'true';
    // 酒馆自己发的事件总带选项键
    await env.emit('GENERATION_STARTED', type, { force_name2: true }, false);
    await env.emit('GENERATION_AFTER_COMMANDS', type, { force_name2: true }, false);
    const messageId = await apply();
    if (streaming) {
      // 流式生成时先解除锁定（发出结束事件），再发收到回复事件
      await env.emit('GENERATION_ENDED', env.chat.length);
      delete env.dataset.generating;
      await env.emit('MESSAGE_RECEIVED', messageId, receivedType);
      await env.emit('CHARACTER_MESSAGE_RENDERED', messageId, receivedType);
      return;
    }
    await env.emit('MESSAGE_RECEIVED', messageId, receivedType);
    await env.emit('CHARACTER_MESSAGE_RENDERED', messageId, receivedType);
    await env.emit('GENERATION_ENDED', env.chat.length);
    delete env.dataset.generating;
  };
  return env;
}

/** 已结算过的 AI 楼层。 */
function settledFloor(message, data, id = 'aaa') {
  return { role: 'assistant', message, variables: { [id]: data, gvu: { [id]: { 协议: 1 } } } };
}

const user = text => ({ role: 'user', message: text, variables: {} });
/** 开局楼：初始化时写入的初始数据，之后的楼层从这里接续。 */
const origin = (ids = ['aaa']) => ({
  role: 'user',
  message: '你好',
  variables: { ...Object.fromEntries(ids.map(id => [id, { x: 1, 列表: [] }])), gvu: Object.fromEntries(ids.map(id => [id, { 协议: 1 }])) },
});
const ai = text => ({ role: 'assistant', message: text, variables: {} });
const valueOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.x;
const listOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.列表;

test('普通生成：用户楼在生成开始之后插入，结算新回复', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${set('aaa', 8)}`)) - 1;
  });
  assert.equal(valueOf(env, 3), 8);
});

test('被撤销的指令合并成一条提示，重算同一楼时不再重复', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  const warnings = [];
  env.notifier.warning = (message, title) => warnings.push([title, message]);
  const bad = block('aaa', [{ op: 'replace', path: '/无', value: 1 }, { op: 'replace', path: '/x', value: '文字' }]);
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${bad}`)) - 1;
  });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][0], 'GVU 指令已撤销');
  assert.match(warnings[0][1], /^aaa 第 3 楼 \/无：路径不在结构中；aaa 第 3 楼 \/x：/);
  await env.emit('MESSAGE_SWIPED', 3);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(warnings.length, 1, '重算同一楼不重复提示');
});

test('本轮未生效的 ID 不结算：上一楼有其他扩展的同名键', async () => {
  const foreign = { role: 'assistant', message: '回复', variables: { aaa: { 其他扩展: true } } };
  const env = await setup({ ids: ['aaa', 'bbb'], chat: [user('你好'), foreign] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`${set('aaa', 9)}${set('bbb', 4)}`)) - 1;
  });
  assert.equal(variablesOf(env.chat[3]).aaa, undefined);
  assert.equal(valueOf(env, 3, 'bbb'), 4);
});

test('非流式续写报告为 appendFinal 时照常按整段正文结算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate(
    'continue',
    () => {
      env.chat[1].message = `开头${set('aaa', 7)}续写${push('aaa', '续')}`;
      return 1;
    },
    { receivedType: 'appendFinal' },
  );
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('与 MVU 相同：续写写回的前缀被提示词正则去掉了旧块时，旧块的效果随之消失；旧块留在正文中时不会重复生效', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`签到了${push('aaa', '签到')}`, { x: 1, 列表: ['签到'] })] });
  await env.generate('continue', () => {
    env.chat[1].message = `签到了${push('aaa', '签到')}又写了一段${push('aaa', '续')}`;
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['签到', '续']);
  await env.generate('continue', () => {
    env.chat[1].message = `签到了又写了一段，再写一段${push('aaa', '再续')}`;
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['再续']);
});

test('并行的 quiet 生成不清掉正在进行的续写', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  await env.emit('GENERATION_AFTER_COMMANDS', 'quiet', { force_name2: true }, false);
  env.chat[1].message = `开头${set('aaa', 7)}${push('aaa', '续')}`;
  await env.emit('MESSAGE_RECEIVED', 1, 'appendFinal');
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('流式续写先结束后收到：编辑目标楼不触发结算，续写仍按整段正文结算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate(
    'continue',
    async () => {
      env.chat[1].message = `开头${set('aaa', 7)}${push('aaa', '续')}`;
      // 生成期间界面对目标楼发出的更新
      await env.emit('MESSAGE_UPDATED', 1);
      assert.deepEqual(listOf(env, 1), []);
      return 1;
    },
    { streaming: true, receivedType: 'continue' },
  );
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('重新打开单楼聊天时的 first_message 不重算已有数据', async () => {
  const env = await setup({ chat: [settledFloor('开场白', { x: 7, 列表: [] })] });
  await env.emit('MESSAGE_RECEIVED', 0, 'first_message');
  assert.equal(valueOf(env, 0), 7);
});

test('删除当前候选时，等新候选的正文同步后再重算', async () => {
  const kept = settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] });
  const message = { role: 'assistant', message: kept.message, swipes: [kept.message], swipe_id: 0, variables: [kept.variables] };
  const env = await setup({ chat: [user('你好'), message] });
  // 删除事件时 swipe_id 已指向甲，正文仍是被删的乙
  message.message = `乙${set('aaa', 3)}`;
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 1, newSwipeId: 0 });
  assert.equal(valueOf(env, 1), 7);
  env.chat[1].message = kept.message;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 7);
});

test('结算只认本轮生效的 ID，期间重扫到的新 ID 不写入', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  env.books = { 书: entriesOf('bbb') };
  await env.emit('CHAT_CHANGED');
  env.chat.push(ai(`${set('aaa', 3)}${set('bbb', 4)}`));
  await env.emit('MESSAGE_RECEIVED', 1, 'normal');
  assert.equal(valueOf(env, 1), 3);
  assert.equal(variablesOf(env.chat[1]).bbb, undefined);
});

test('生成期间编辑历史楼，生成结束后也不补算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] }), user('继续')] });
  env.dataset.generating = 'true';
  env.chat[1].message = `回复${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 7, '生成期间先不动');
  await env.emit('GENERATION_STOPPED');
  delete env.dataset.generating;
  assert.equal(valueOf(env, 1), 7);
});

test('没有真正开始的生成（被斜杠命令中断）不会让之后的候选切换一直延后', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_STARTED', 'normal', {}, false);
  env.chat[1].message = `回复${set('aaa', 8)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 8);
});

test('换到另一张卡的同名聊天后，不处理前一个聊天里延后的候选切换', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  env.chat[1].message = `回复${set('aaa', 9)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  const other = [user('你好'), settledFloor(`别处${set('aaa', 2)}`, { x: 2, 列表: [] })];
  other[1].message = `别处${set('aaa', 5)}`;
  env.chat = other;
  env.avatar = 'b.png';
  await env.emit('GENERATION_STOPPED');
  delete env.dataset.generating;
  assert.equal(valueOf(env, 1), 2);
});

test('在末楼生成新 swipe 时，父层是紧前一楼', async () => {
  const env = await setup({
    chat: [origin(), settledFloor(`甲${set('aaa', 1)}`, { x: 1, 列表: [] }), settledFloor(`乙${set('aaa', 7)}`, { x: 7, 列表: [] }), settledFloor(`丙${set('aaa', 9)}`, { x: 9, 列表: [] })],
  });
  await env.generate('swipe', () => {
    env.chat[3].message = `丁${push('aaa', 'z')}`;
    return 3;
  });
  assert.equal(valueOf(env, 3), 7);
  assert.deepEqual(listOf(env, 3), ['z']);
});

test('清除指定 ID：拒绝仍生效的 ID，清除已解绑的 ID 并确认已保存', async () => {
  const floor = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  floor.variables.zzz = { 旧: 1 };
  floor.variables.gvu.zzz = { 协议: 1 };
  floor.variables.gvu.stat_data = { 协议: 1 };
  floor.variables.stat_data = { MVU: 1 };
  const env = await setup({ chat: [user('你好'), { ...floor, variables: [floor.variables] }] });
  const key = env.runtime.currentChatKey();
  const listed = await env.runtime.listStoredIds();
  assert.deepEqual(
    listed.ids,
    [
      { id: 'aaa', floors: 1, active: true },
      { id: 'zzz', floors: 1, active: false },
    ],
    '保留名不列出',
  );
  await assert.rejects(env.runtime.clearStoredIds(['aaa'], key), /请先取消挂载/);
  await assert.rejects(env.runtime.clearStoredIds(['zzz'], 'char:b.png:chat-1'), /聊天已切换/);
  assert.deepEqual(await env.runtime.clearStoredIds(['zzz', 'stat_data'], key), { changed: 1, saved: true });
  assert.equal(env.chat[1].variables[0].zzz, undefined);
  assert.deepEqual(env.chat[1].variables[0].stat_data, { MVU: 1 }, '不合法的 ID 不清除');
  assert.equal(env.chat[1].variables[0].aaa.x, 7);
});

test('清除：世界书读取失败时拒绝；保存未落盘时报告未保存并可重试', async () => {
  const floor = settledFloor('回复', { x: 7, 列表: [] }, 'zzz');
  const env = await setup({ chat: [user('你好'), { ...floor, variables: [floor.variables] }] });
  const key = env.runtime.currentChatKey();
  env.failingBooks.add('书');
  await assert.rejects(env.runtime.clearStoredIds(['zzz'], key), /读取世界书/);
  assert.match((await env.runtime.listStoredIds()).blocked, /读取世界书/);
  env.failingBooks.clear();
  env.saveFails = true;
  assert.deepEqual(await env.runtime.clearStoredIds(['zzz'], key), { changed: 1, saved: false });
  assert.deepEqual((await env.runtime.listStoredIds()).unsaved, ['zzz']);
  env.saveFails = false;
  assert.equal(await env.runtime.retryClearSave(key), true);
  assert.deepEqual((await env.runtime.listStoredIds()).unsaved, []);
});

/** 带候选的已结算楼层：每个候选一个槽位，候选共用同一个 send_date（一次生成多个候选）。 */
function swipedFloor(texts, values, swipeId = 0) {
  const floors = texts.map((text, index) => settledFloor(text, { x: values[index], 列表: [] }));
  return { role: 'assistant', message: texts[swipeId], mes: texts[swipeId], swipes: [...texts], swipe_id: swipeId, send_date: 't', variables: floors.map(floor => floor.variables) };
}

test('编辑 AI 楼层保留变量、补回占位符并刷新显示，切回该候选才按编辑后的正文重算', async () => {
  const floor = swipedFloor([set('aaa', 7), set('aaa', 3)], [7, 1]);
  const env = await setup({ chat: [origin(), floor] });
  const getVariables = globalThis.getVariables;
  globalThis.getVariables = options => options.type === 'script' ? { gvu_show_data: true } : getVariables(options);
  const displayed = [];
  globalThis.retrieveDisplayedMessage = id => ({
    length: 1,
    siblings: () => ({ remove() {} }),
    after: details => displayed.push([id, ...details.children]),
  });
  globalThis.$ = () => ({
    length: 1,
    children: [],
    text: value => value,
    append(child) { this.children.push(child); return this; },
  });
  const edited = set('aaa', 9);
  floor.message = floor.swipes[0] = edited;
  await env.emit('MESSAGE_UPDATED', '1');
  assert.equal(valueOf(env, 1), 7);
  assert.equal(floor.message, `${edited}\n\n<GlobalStatusPlaceHolderImpl_aaa/>`);
  assert.deepEqual(displayed.at(-1), [1, 'GVU', '[aaa]\n/x: 7\n/列表: []']);

  floor.swipe_id = 1;
  floor.message = floor.swipes[1];
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 3);
  assert.equal(floor.variables[0].aaa.x, 7);
  floor.swipe_id = 0;
  floor.message = floor.swipes[0];
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 9);
});

test('删除前面的候选后变量错位：按当前候选的正文重算', async () => {
  const texts = [`甲${set('aaa', 3)}`, `乙${set('aaa', 8)}`];
  const floor = swipedFloor(texts, [3, 8], 1);
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  // SillyTavern 删除甲：正文左移，酒馆助手没有移动变量，当前槽位上是甲的数据
  floor.swipes.splice(0, 1);
  floor.swipe_id = 0;
  floor.message = floor.swipes[0];
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 2, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 2), 8);
});

test('命令插入的消息不消耗本轮；重新生成 /sys 旁白时结算原楼号的新回复', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.generate('normal', async () => {
    env.chat.push(ai(set('aaa', 2)));
    await env.emit('MESSAGE_RECEIVED', 1, 'command');
    return env.chat.push(ai(set('aaa', 5))) - 1;
  });
  assert.equal(variablesOf(env.chat[1]).aaa, undefined);
  assert.equal(valueOf(env, 2), 5);
  env.chat.push({ role: 'system', is_system: true, message: '旁白', variables: {} });
  await env.generate('regenerate', () => {
    env.chat[3] = ai(set('aaa', 6));
    return 3;
  });
  assert.equal(valueOf(env, 3), 6);
});

test('生成前准备期间换了聊天：本轮作废，不往新聊天写入', async () => {
  const env = await setup({ chat: [user('你好')] });
  const pending = env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  env.chat = [user('别处')];
  env.avatar = 'b.png';
  await pending;
  env.chat.push(ai(set('aaa', 4)));
  await env.emit('MESSAGE_RECEIVED', 1, 'normal');
  assert.equal(variablesOf(env.chat[1]).aaa, undefined);
});

test('本轮未生效的 ID，之后切换该楼候选也不补算', async () => {
  const foreign = { role: 'assistant', message: '回复', variables: { aaa: { 其他扩展: true } } };
  const env = await setup({ chat: [user('你好'), foreign] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(set('aaa', 9))) - 1;
  });
  env.chat[3].message = `改过${set('aaa', 9)}`;
  await env.emit('MESSAGE_SWIPED', 3);
  assert.equal(variablesOf(env.chat[3]).aaa, undefined);
});

test('流式续写出错、没有收到回复时，生成期间的改动仍在结束后重算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  env.chat[1].message = `开头${set('aaa', 8)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  await env.emit('GENERATION_ENDED', 2);
  delete env.dataset.generating;
  assert.equal(valueOf(env, 1), 8);
});

test('清除后保存失败再切到别的聊天：不误报已保存；回到原聊天重试会重新清除', async () => {
  const floor = settledFloor('回复', { x: 7, 列表: [] }, 'zzz');
  const env = await setup({ chat: [user('你好'), { ...floor, variables: [floor.variables] }] });
  const key = env.runtime.currentChatKey();
  env.serverChats['a.png'] = structuredClone(env.chat);
  env.saveFails = true;
  const original = env.chat;
  assert.deepEqual(await env.runtime.clearStoredIds(['zzz'], key), { changed: 1, saved: false });
  env.chat = [user('别处')];
  env.avatar = 'b.png';
  env.saveFails = false;
  await assert.rejects(env.runtime.retryClearSave(key), /聊天已切换/);
  // 重新打开原聊天：旧登记从磁盘回来
  env.chat = structuredClone(env.serverChats['a.png']);
  env.avatar = 'a.png';
  assert.equal(original[1].variables[0].zzz, undefined);
  assert.equal(await env.runtime.retryClearSave(key), true);
  assert.equal(env.chat[1].variables[0].zzz, undefined);
});

test('流式续写出错、没有收到回复：结束时按续写后的正文结算', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  floor.message = `开头${set('aaa', 7)}，写到一半${push('aaa', '半')}`;
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  assert.equal(valueOf(env, 2), 7);
  assert.deepEqual(listOf(env, 2), ['半']);
});

test('续写期间删去前面的候选：目标候选随序号前移，仍结算', async () => {
  const floor = swipedFloor([`甲${set('aaa', 1)}`, `乙${set('aaa', 2)}`], [1, 2], 1);
  const env = await setup({ chat: [origin(), floor] });
  await env.generate('continue', async () => {
    floor.swipes.splice(0, 1);
    floor.swipe_id = 0;
    await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 0, newSwipeId: 0 });
    floor.message = `乙${set('aaa', 2)}接着写。${push('aaa', '续')}`;
    return 1;
  });
  assert.equal(valueOf(env, 1), 2);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('扩展插入的消息不消耗本轮；重新生成时命令占了原楼号，新回复顺延一楼仍结算', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.generate('normal', async () => {
    env.chat.push(ai(set('aaa', 2)));
    await env.emit('MESSAGE_RECEIVED', 1, 'extension');
    return env.chat.push(ai(set('aaa', 5))) - 1;
  });
  assert.equal(valueOf(env, 2), 5);
  await env.generate('regenerate', async () => {
    env.chat[2] = ai('命令插入的消息');
    await env.emit('MESSAGE_RECEIVED', 2, 'command');
    return env.chat.push(ai(set('aaa', 6))) - 1;
  });
  assert.equal(valueOf(env, 3), 6);
});

test('生成失败、没有收到回复后，命令插入的消息照常结算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(set('aaa', 7), { x: 7, 列表: [] }), user('继续')] });
  await env.emit('GENERATION_STARTED', 'normal', {}, false);
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  // 非流式生成出错：解除锁定时发出结束事件，没有收到回复（script.js Generate 的 onError）
  env.dataset.generating = 'true';
  await env.emit('GENERATION_ENDED', env.chat.length);
  delete env.dataset.generating;
  env.chat.push(ai(push('aaa', '旁白')));
  await env.emit('MESSAGE_RECEIVED', 3, 'command');
  assert.deepEqual(listOf(env, 3), ['旁白']);
});

test('清除成功后切换候选，不会按旧声明把 ID 算回来', async () => {
  const floor = swipedFloor([`甲${set('aaa', 3)}`, `乙${set('aaa', 4)}`], [3, 4]);
  const env = await setup({ chat: [user('你好'), floor] });
  env.books = { 书: [] };
  assert.deepEqual(await env.runtime.clearStoredIds(['aaa'], env.runtime.currentChatKey()), { changed: 2, saved: true });
  floor.swipe_id = 1;
  floor.message = floor.swipes[1];
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(variablesOf(env.chat[1]).aaa, undefined);
});

test('本轮因同名键跳过的 ID，之后对该楼续写也不结算', async () => {
  const foreign = { role: 'assistant', message: '回复', variables: { aaa: { 其他扩展: true } } };
  const env = await setup({ chat: [user('你好'), foreign] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(set('aaa', 9))) - 1;
  });
  await env.generate('continue', () => {
    env.chat[3].message = `${set('aaa', 9)}接着写。`;
    return 3;
  });
  assert.equal(variablesOf(env.chat[3]).aaa, undefined);
});

test('流式续写出错后编辑：其他生成结束不补算，迟到的续写回复仍按正文结算', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor], });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  floor.message = `开头${set('aaa', 7)}写到一半`;
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  await env.emit('GENERATION_AFTER_COMMANDS', 'impersonate', { force_name2: true }, false);
  env.dataset.generating = 'true';
  floor.message = '开头，写到一半';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 7);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 7);
  await env.emit('MESSAGE_RECEIVED', 2, 'continue');
  assert.equal(valueOf(env, 2), 1);
});

test('续写在宿主上锁前中止：即使在准备宽限期内编辑，其他生成结束时也不补算', async t => {
  const env = await setup({ chat: [origin(), settledFloor(set('aaa', 7), { x: 7, 列表: [] })] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  const later = Date.now() + 1_000;
  t.mock.method(Date, 'now', () => later);
  env.chat[1].message = set('aaa', 9);
  await env.emit('MESSAGE_UPDATED', 1);
  await env.emit('GENERATION_ENDED', 2);
  assert.equal(valueOf(env, 1), 7);
});

test('重新生成期间删了更早的楼层：新回复按锚点消息定位，仍结算', async () => {
  const env = await setup({ chat: [user('你好'), ai('旁白'), user('继续'), ai(set('aaa', 3))] });
  await env.generate('regenerate', () => {
    env.chat.splice(3, 1);
    env.chat.splice(1, 1);
    return env.chat.push(ai(set('aaa', 6))) - 1;
  });
  assert.equal(valueOf(env, 2), 6);
});

test('生成期间先后切换同一楼号上的两条消息的候选：两条都在结束后重算', async () => {
  const x = settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] });
  const env = await setup({ chat: [origin(), x] });
  env.dataset.generating = 'true';
  x.message = `甲${set('aaa', 8)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  const y = settledFloor(`乙${set('aaa', 2)}`, { x: 2, 列表: [] });
  env.chat.splice(1, 0, y);
  y.message = `乙${set('aaa', 3)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 1), 3);
  assert.equal(valueOf(env, 2), 8);
});

test('生成前准备结束、宿主还没上锁时，切换候选延后、清除被拒', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  env.chat[1].message = `甲${set('aaa', 8)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 7);
  env.books = { 书: [] };
  await assert.rejects(env.runtime.clearStoredIds(['aaa'], env.runtime.currentChatKey()), /正在生成/);
  await env.emit('GENERATION_ENDED', 2);
  assert.equal(valueOf(env, 1), 8);
});

test('续写没有任何输出（请求失败）：只发结束事件时重算结果不变', async () => {
  const floor = swipedFloor([`开头${push('aaa', '签到')}`], [1]);
  floor.variables[0].aaa.列表 = ['签到'];
  const env = await setup({ chat: [origin(), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  await env.emit('GENERATION_ENDED', 2);
  delete env.dataset.generating;
  assert.deepEqual(listOf(env, 1), ['签到']);
});

test('手动停止流式续写：停止之后收到的最终正文仍会结算', async () => {
  const floor = swipedFloor([`开头${push('aaa', 'H')}`], [1]);
  floor.variables[0].aaa.列表 = ['H'];
  const env = await setup({ chat: [origin(), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  floor.message = `开头${push('aaa', 'H')}，写到一半`;
  await env.emit('GENERATION_ENDED', 2);
  await env.emit('GENERATION_STOPPED', 2);
  delete env.dataset.generating;
  floor.message = `开头${push('aaa', 'H')}，写到一半${push('aaa', 'Y')}`;
  await env.emit('MESSAGE_RECEIVED', 1, 'continue');
  assert.deepEqual(listOf(env, 1), ['H', 'Y']);
});

test('删除候选后，正文不同、没有记录的候选不继承已删除候选的数据', async () => {
  const deleted = settledFloor('甲', { x: 7, 列表: [] });
  const floor = { role: 'assistant', message: '甲', swipes: ['甲', '乙'], swipe_id: 0, variables: [deleted.variables, {}] };
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  floor.swipes.splice(0, 1);
  floor.message = floor.mes = '乙';
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 2, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 2), 1);
});

test('普通发送期间锚点楼被删：新回复仍结算', async () => {
  const env = await setup({ chat: [user('你好'), ai('旧回复')] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    env.chat.splice(1, 1);
    return env.chat.push(ai(set('aaa', 9))) - 1;
  });
  assert.equal(valueOf(env, 2), 9);
});

test('新建候选生成期间切回旧候选：收到回复时不把新结果写进旧候选', async () => {
  const floor = swipedFloor([`甲${set('aaa', 8)}`], [8]);
  const env = await setup({ chat: [origin(), floor] });
  await env.generate('swipe', () => {
    floor.swipes.push(`乙${set('aaa', 2)}`);
    floor.swipe_id = 0;
    floor.message = floor.swipes[0];
    return 1;
  }, { setup: () => { floor.swipe_id = 1; } });
  assert.equal(valueOf(env, 1), 8);
});

test('换聊天后扫描世界书期间切换候选：扫描完成后补算', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] }), user('继续'), ai('末楼')] });
  let release;
  const original = globalThis.getWorldbook;
  globalThis.getWorldbook = name => new Promise(resolve => (release = () => resolve(env.books[name])));
  env.chatId = 'chat-2';
  const changed = env.emit('CHAT_CHANGED');
  env.chat[1].message = `甲${set('aaa', 9)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 3);
  release();
  await changed;
  globalThis.getWorldbook = original;
  assert.equal(valueOf(env, 1), 9);
});

test('续写没有输出后用户删了块：其他生成结束时保留编辑前的数据，手动重算后生效', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  floor.message = '开头';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 7);
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 7);
  await env.runtime.replayFloors(2);
  assert.equal(valueOf(env, 2), 1);
});

test('非流式续写期间用户删了块、随后请求失败：编辑不重算，续写结束时按当前正文结算', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [origin(), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', { force_name2: true }, false);
  floor.message = '开头';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 7);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
});

test('并行 quiet 生成在主生成准备期间结束：不作废主生成', async () => {
  const env = await setup({ chat: [user('你好')] });
  let release;
  const original = globalThis.getWorldbook;
  globalThis.getWorldbook = name => new Promise(resolve => (release = () => resolve(env.books[name])));
  env.dataset.generating = 'true';
  const preparing = env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  await env.emit('GENERATION_ENDED', 1);
  release();
  await preparing;
  globalThis.getWorldbook = original;
  const messageId = env.chat.push(ai(set('aaa', 9))) - 1;
  await env.emit('MESSAGE_RECEIVED', messageId, 'normal');
  assert.equal(valueOf(env, 1), 9);
});

test('迟到的历史楼收件不被当成本轮回复', async () => {
  const env = await setup({ chat: [user('你好'), ai(set('aaa', 4))] });
  await env.generate('normal', async () => {
    env.chat.push(user('继续'));
    env.chat.splice(1, 1);
    await env.emit('MESSAGE_RECEIVED', 0, 'normal');
    return env.chat.push(ai(set('aaa', 9))) - 1;
  });
  assert.equal(valueOf(env, 2), 9);
});

test('初始变量先展开宏再解析', async () => {
  const env = await setup({ ids: [], chat: [user('你好')] });
  env.books = { 书: [{ name: '[GSchema_aaa] 结构', content: STRUCTURE('aaa') }, { name: '[GInitVar_aaa] 初始变量', content: '{"x": 2, "列表": ["{{user}}"]}' }] };
  await env.emit('CHAT_CHANGED');
  assert.deepEqual(listOf(env, 0), ['小白']);
  assert.equal(valueOf(env, 0), 2);
});

test('打开聊天即把初始变量写入最新楼层；中途挂载相同处理，已有数据时不再改动', async () => {
  const fresh = await setup({ ids: [], chat: [ai('开场白')] });
  fresh.books = { 书: entriesOf('aaa') };
  await fresh.emit('CHAT_CHANGED');
  assert.equal(valueOf(fresh, 0), 1, '发送前就已写入开场楼');
  const env = await setup({ ids: [], chat: [ai('开场白'), user('你好'), ai('回复')] });
  env.books = { 书: [...entriesOf('aaa'), { name: '[GFillVar_aaa] 补全', content: '请补全。' }] };
  await env.emit('CHAT_CHANGED');
  assert.equal(valueOf(env, 2), 1);
  assert.equal(variablesOf(env.chat[0]).aaa, undefined, '只写最新楼层');
  assert.equal(Object.hasOwn(variablesOf(env.chat[2]).gvu.aaa, '待补全'), false, '不再区分中途挂载');
  env.chat.push(user('继续'), ai(`回复二${set('aaa', 5)}`));
  await env.emit('CHAT_CHANGED');
  assert.equal(valueOf(env, 4), 5, '聊天里已有数据时按上一楼接续，不再按初始变量写入');
});

test('发送前挂载的书在生成前写入；原地生成时写在目标的上一楼', async () => {
  const env = await setup({ ids: [], chat: [user('你好'), ai('回复')] });
  env.books = { 书: entriesOf('aaa') };
  await env.emit('GENERATION_AFTER_COMMANDS', 'swipe', { force_name2: true }, false);
  assert.equal(valueOf(env, 0), 1, '写在被重新生成的楼层之前');
});

// 酒馆中每个楼层的变量按回复候选存为数组
const slotted = floor => ({ ...floor, variables: [floor.variables], swipe_id: 0 });

/** 酒馆助手的宏读到的值：最近一个当前候选有变量的楼层。 */
const macroValue = (env, key) => {
  const floor = env.chat.findLast(message => message.variables?.[message.swipe_id ?? 0]);
  return floor?.variables[floor.swipe_id ?? 0][key];
};
/** 按酒馆的顺序发送一条消息；mvu 为真时像新版 MVU 那样只往这一楼写自己的键。 */
const sendMessage = async (env, { mvu = true } = {}) => {
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  env.chat.push({ role: 'user', message: '继续', ...(mvu && { variables: [{ stat_data: { 好感: 5 } }] }) });
  await env.emit('MESSAGE_SENT', env.chat.length - 1);
  await env.emit('USER_MESSAGE_RENDERED', env.chat.length - 1);
};

test('宏能读到数据：MVU 只往玩家楼层写自己的键时，补上 GVU 的数据，不动 MVU 的键', async () => {
  const env = await setup({ chat: [slotted(settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] }))] });
  let seenByHelper;
  globalThis.eventOn('USER_MESSAGE_RENDERED', () => (seenByHelper = macroValue(env, 'aaa')?.x));
  await sendMessage(env);
  assert.equal(seenByHelper, 7, '酒馆助手替换显示中的宏之前已补上');
  assert.deepEqual(env.chat[1].variables[0].stat_data, { 好感: 5 });
  env.chat.push(slotted(ai(`正文${set('aaa', 8)}`)));
  await env.emit('MESSAGE_RECEIVED', 2, 'normal');
  assert.equal(valueOf(env, 2), 8);
  // 升级前的聊天：玩家楼层只有 MVU 的键，重新生成时补上回复之前的数据
  env.chat[1].variables = [{ stat_data: { 好感: 5 } }];
  await env.emit('GENERATION_AFTER_COMMANDS', 'regenerate', { force_name2: true }, false);
  assert.equal(valueOf(env, 1), 7);
});

test('玩家楼层没有变量时不写：其他脚本写在更早楼层的变量仍读得到', async () => {
  const floor = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  floor.variables.foo = '卡的值';
  const env = await setup({ chat: [slotted(floor)] });
  await sendMessage(env, { mvu: false });
  assert.equal(env.chat[1].variables, undefined);
  assert.equal(macroValue(env, 'foo'), '卡的值');
  assert.equal(macroValue(env, 'aaa').x, 7);
});

test('新建 swipe 的候选没有变量时不写：宏改读玩家楼层，MVU 和 GVU 的数据都在', async () => {
  const reply = settledFloor(`回复${set('aaa', 9)}`, { x: 9, 列表: [] });
  const env = await setup({
    chat: [
      slotted(settledFloor(`前${set('aaa', 7)}`, { x: 7, 列表: [] })),
      { role: 'user', message: '继续', variables: [{ stat_data: { 好感: 5 } }] },
      { role: 'assistant', message: reply.message, swipes: [reply.message], swipe_id: 0, variables: [reply.variables] },
    ],
  });
  env.chat[2].swipe_id = 1;
  await env.emit('GENERATION_AFTER_COMMANDS', 'swipe', { force_name2: true }, false);
  assert.equal(env.chat[2].variables[1], undefined);
  assert.equal(macroValue(env, 'aaa').x, 7);
  assert.deepEqual(macroValue(env, 'stat_data'), { 好感: 5 });
});

test('没有开场白的聊天：第一条玩家消息放进聊天后写入初始变量', async () => {
  const env = await setup();
  await sendMessage(env, { mvu: false });
  assert.equal(valueOf(env, 0), 1);
});

test('重演：从指定楼层起按上一楼的数据依次重算', async () => {
  const env = await setup({
    chat: [user('你好'), slotted(settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] })), user('继续'), slotted(settledFloor(`乙${push('aaa', 'b')}`, { x: 3, 列表: ['b'] }))],
  });
  // 历史楼层被改，后续楼层没有跟着重算
  env.chat[1].message = `甲${set('aaa', 5)}`;
  const result = await env.runtime.replayFloors(0);
  assert.equal(result.floors, 2);
  assert.equal(valueOf(env, 1), 5);
  assert.equal(valueOf(env, 3), 5, '后续楼层接着新值重算');
  assert.deepEqual(listOf(env, 3), ['b']);
  await env.runtime.replayFloors(3);
  assert.equal(valueOf(env, 3), 5, '只重算最新一楼时结果不变');
  await assert.rejects(env.runtime.replayFloors(9), /楼层应在 0 到 3 之间/);
  await assert.rejects((await setup({ chat: [] })).runtime.replayFloors(0), /没有楼层/);
});

test('重算后正文没变、数据变了：写好变量后刷新已显示的楼层，数据没变或未显示的楼层不刷新', async t => {
  const kept = `乙${push('aaa', 'b')}\n\n<GlobalStatusPlaceHolderImpl_aaa/>`;
  const env = await setup({
    chat: [user('你好'), slotted(settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] })), user('继续'), slotted(settledFloor(kept, { x: 3, 列表: ['b'] }))],
  });
  env.chat[1].message = `甲${set('aaa', 5)}\n\n<GlobalStatusPlaceHolderImpl_aaa/>`;
  const container = { length: 1, siblings: () => ({ remove() {} }), after() {} };
  globalThis.retrieveDisplayedMessage = id => (id === 3 ? container : { length: 0 });
  const seen = [];
  const original = globalThis.setChatMessages;
  t.mock.method(globalThis, 'setChatMessages', (updates, options) => {
    for (const { message_id } of updates) seen.push([message_id, valueOf(env, message_id), options.refresh]);
    return original(updates, options);
  });
  await env.runtime.replayFloors(0);
  assert.deepEqual(seen, [[3, 5, 'affected']], '刷新时变量已是新值');
  assert.equal(env.chat[3].message, kept);
  await env.runtime.replayFloors(0);
  assert.equal(seen.length, 1, '数据没变时不再刷新');
});

test('新建 swipe 生成前：新候选里复制来的原候选数据换成上一版，结算后切回原候选仍是原值', async () => {
  const env = await setup({
    chat: [user('你好'), slotted(settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] })), user('继续'), slotted(settledFloor(`乙${set('aaa', 9)}`, { x: 9, 列表: [] }))],
  });
  const last = env.chat[3];
  // 宿主新建候选时把原来显示的候选的变量整份复制过来
  last.variables.push(structuredClone(last.variables[0]));
  last.swipes = [last.message, ''];
  last.swipe_id = 1;
  last.message = '';
  await env.generate('swipe', () => {
    assert.equal(last.variables[1].aaa.x, 7, '生成前新候选已是上一版数据');
    last.message = `丙${push('aaa', 'z')}`;
    return 3;
  });
  assert.equal(last.variables[1].aaa.x, 7);
  assert.deepEqual(last.variables[1].aaa.列表, ['z']);
  assert.equal(last.variables[0].aaa.x, 9, '原候选不动');
});

test('用户楼层里复制来的旧数据不当父层：编辑更早的楼层后重演仍传下去，只有用户楼层有记录时才用它', async () => {
  const first = settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] });
  const copy = { ...user('继续'), variables: structuredClone(first.variables) };
  const env = await setup({
    chat: [user('你好'), slotted(first), copy, slotted(settledFloor(`乙${push('aaa', 'b')}`, { x: 3, 列表: ['b'] }))],
  });
  env.chat[1].message = `甲${set('aaa', 5)}`;
  await env.runtime.replayFloors(1);
  await env.runtime.replayFloors(3);
  assert.equal(valueOf(env, 3), 5, '父层取第 1 楼，不取第 2 楼的旧副本');
  assert.equal(valueOf(env, 2), 5, '重演时一并刷新用户楼层的副本');

  const onlyUser = await setup({ chat: [user('你好'), { ...user('继续'), variables: structuredClone(first.variables) }, ai(`乙${push('aaa', 'b')}`)] });
  await onlyUser.runtime.replayFloors(2);
  assert.equal(valueOf(onlyUser, 2), 3, '之前没有 AI 楼层的记录时沿用用户楼层的数据');
  assert.deepEqual(listOf(onlyUser, 2), ['b']);
});

test('清除旧楼层：只留最近两个有数据的楼层，之后需要旧数据时按正文重建', async () => {
  const env = await setup({
    chat: [
      user('一'),
      slotted(settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] })),
      user('二'),
      slotted(settledFloor(`乙${push('aaa', 'b')}`, { x: 3, 列表: ['b'] })),
      user('三'),
      slotted(settledFloor('丙', { x: 3, 列表: ['b'] })),
    ],
  });
  const { changed, keptFrom } = await env.runtime.clearOldFloors();
  assert.equal(keptFrom, 3);
  assert.equal(changed, 1);
  assert.equal(variablesOf(env.chat[1]).aaa, undefined);
  assert.equal(variablesOf(env.chat[1]).gvu, undefined, '登记键一并删除');
  assert.equal(valueOf(env, 3), 3);
  // 删掉最近的楼层后，聊天中已没有记录：按正文中的块重建，而不是回到初始变量
  env.chat.splice(2);
  await env.emit('CHAT_CHANGED');
  assert.equal(valueOf(env, 1), 3);
});

test('清除旧楼层后切换旧楼层的候选：按正文从初始变量重建', async () => {
  const old = swipedFloor([`甲${set('aaa', 3)}`, `乙${set('aaa', 4)}`], [3, 4]);
  const env = await setup({
    chat: [
      user('一'),
      old,
      user('二'),
      slotted(settledFloor(`丙${push('aaa', 'b')}`, { x: 3, 列表: ['b'] })),
      user('三'),
      slotted(settledFloor('丁', { x: 3, 列表: ['b'] })),
    ],
  });
  await env.runtime.clearOldFloors();
  assert.equal(variablesOf(old).aaa, undefined);
  old.swipe_id = 1;
  old.message = old.swipes[1];
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 4);
});

test('清理后切换不相邻的旧候选，再从中途重演，补算中间缺失的更新且不重写更早的楼层', async () => {
  const add = block('aaa', [{ op: 'delta', path: '/x', value: 1 }]);
  const chat = [];
  for (let n = 2; n <= 6; n += 1) chat.push(user('继续'), swipedFloor(['甲' + add, '乙' + add], [n, n]));
  const env = await setup({ chat });
  await env.runtime.clearOldFloors();
  for (const index of [1, 5]) {
    const message = chat[index];
    message.swipe_id = 1;
    message.mes = message.message = message.swipes[1];
    await env.emit('MESSAGE_SWIPED', index);
  }
  assert.equal(valueOf(env, 5), 4);
  await env.runtime.replayFloors(5);
  assert.equal(valueOf(env, 9), 6);
  assert.equal(valueOf(env, 3), undefined);
  await env.runtime.replayFloors(0);
  assert.equal(valueOf(env, 9), 6);
});

test('清理后重新载入，按留在回复中的占位符补算两个已登记楼层之间的旧更新', async () => {
  const add = block('aaa', [{ op: 'delta', path: '/x', value: 1 }]);
  const chat = [user('一'), slotted(settledFloor(set('aaa', 7), { x: 7, 列表: [] })),
    user('二'), slotted(ai(add + '\n\n<GlobalStatusPlaceHolderImpl_aaa/>')), user('三'), slotted(ai(add))];
  const env = await setup({ chat });
  assert.equal(valueOf(env, 5), 9);
  assert.equal(valueOf(env, 3), undefined);
});

test('世界书停用期间输出的未登记更新不会在重新开启后混入下一轮', async () => {
  const env = await setup({ chat: [origin(), slotted(ai(set('aaa', 7)))] });
  const books = env.books;
  env.books = {};
  await env.generate('normal', () => env.chat.push(user('二'), slotted(ai(set('aaa', 99)))) - 1);
  assert.equal(valueOf(env, 3), undefined);
  env.books = books;
  await env.generate('normal', () => env.chat.push(user('三'), slotted(ai('无更新'))) - 1);
  assert.equal(valueOf(env, 5), 7);
  await env.emit('CHAT_CHANGED');
  assert.equal(valueOf(env, 5), 7);
});

test('清理父层后删除候选，剩余候选没有更新块时不继承已删除候选的变量', async () => {
  const message = swipedFloor(['甲' + set('aaa', 7), '乙'], [7, 1]);
  const env = await setup({ chat: [slotted(origin()), message, user('继续'), slotted(settledFloor('末', { x: 7, 列表: [] }))] });
  await env.runtime.clearOldFloors();
  message.swipes.splice(0, 1);
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 1), 7, '正文还未同步，等待切换事件');
  message.mes = message.message = '乙';
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 1);
});

test('挂载之前的楼层没有该 ID 的块：切换候选时不补算', async () => {
  const before = swipedFloor(['甲', '乙'], [0, 0]);
  before.variables = [{}, {}];
  const env = await setup({ chat: [before, user('一'), slotted(settledFloor(`丙${set('aaa', 3)}`, { x: 3, 列表: [] }))] });
  before.swipe_id = 1;
  before.message = before.swipes[1];
  await env.emit('MESSAGE_SWIPED', 0);
  assert.equal(variablesOf(before).aaa, undefined);
});

test('重新读取初始变量：初始化还没有数据的 ID，已有的不动', async () => {
  const env = await setup({ ids: [], chat: [ai('开场白')] });
  env.books = { 书: entriesOf('aaa') };
  const first = await env.runtime.reloadInitialData();
  assert.deepEqual(first.initialized, ['aaa']);
  assert.equal(valueOf(env, 0), 1);
  env.chat.push(user('你好'), ai(`回复${set('aaa', 6)}`));
  env.books = { 书: [...entriesOf('aaa'), ...entriesOf('bbb')] };
  const second = await env.runtime.reloadInitialData();
  assert.deepEqual(second.initialized, ['bbb']);
  assert.equal(variablesOf(env.chat[2]).aaa, undefined, '已有数据的 ID 不另写');
});

test('重新读取初始变量：每次都提示仍存在的错误，自动扫描不重复提示', async () => {
  const env = await setup({ ids: [], chat: [ai('开场白')] });
  const warnings = [];
  env.notifier.warning = message => warnings.push(message);
  env.books = { 书: [{ name: '[GSchema_bad] 结构', content: '{' }] };
  await env.runtime.reloadInitialData();
  await env.runtime.reloadInitialData();
  assert.equal(warnings.length, 2);
  await env.emit('CHAT_CHANGED');
  assert.equal(warnings.length, 2, '自动扫描不再重复提示');
});

test('状态栏占位符：结算后补在回复末尾，续写后挪回末尾，发送前从提示词中去掉', async () => {
  const placeholder = '\n\n<GlobalStatusPlaceHolderImpl_aaa/>';
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.scriptVariables = { gvu_tidy_tags: false };
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${set('aaa', 8)}`)) - 1;
  });
  assert.equal(env.chat[3].message, `正文${set('aaa', 8)}${placeholder}`);
  await env.generate('continue', () => {
    env.chat[3].message += `续写${push('aaa', '续')}`;
    return 3;
  });
  assert.equal(env.chat[3].message, `正文${set('aaa', 8)}续写${push('aaa', '续')}${placeholder}`);
  assert.equal(valueOf(env, 3), 8);
  assert.deepEqual(listOf(env, 3), ['续'], '占位符不影响续写的结算');
  await env.emit('MESSAGE_UPDATED', 3);
  assert.deepEqual(listOf(env, 3), ['续'], '补占位符不算编辑');
  const chat = [{ role: 'assistant', content: env.chat[3].message }];
  await env.emit('CHAT_COMPLETION_PROMPT_READY', { chat, dryRun: false });
  assert.doesNotMatch(chat[0].content, /PlaceHolder/);
  const combined = { prompt: env.chat[3].message };
  await env.emit('GENERATE_AFTER_COMBINE_PROMPTS', combined);
  assert.doesNotMatch(combined.prompt, /PlaceHolder/);
});

test('打开聊天时初始化开场白楼层，但不改开场白正文；之后的 AI 回复照常补占位符', async () => {
  const env = await setup({ chat: [ai('[[开场页]]')] });
  assert.equal(valueOf(env, 0), 1);
  assert.equal(env.chat[0].message, '[[开场页]]');
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${set('aaa', 7)}`)) - 1;
  });
  assert.equal(valueOf(env, 2), 7);
  assert.match(env.chat[2].message, /\n\n<GlobalStatusPlaceHolderImpl_aaa\/>$/);
  assert.equal(env.chat[0].message, '[[开场页]]');
});

test('作者配了对模型隐藏占位符的正则：续写写回的正文不含占位符，结算后补回末尾', async () => {
  const placeholder = '\n\n<GlobalStatusPlaceHolderImpl_aaa/>';
  const hidePlaceholder = text => text.replace(/<GlobalStatusPlaceHolderImpl_aaa\/>/g, '');
  const original = `开头${set('aaa', 7)}`;
  const env = await setup({ chat: [origin(), settledFloor(`${original}${placeholder}`, { x: 7, 列表: [] })] });
  env.scriptVariables = { gvu_tidy_tags: false };
  await env.generate('continue', () => {
    // SillyTavern 写回的是经过“仅提示词”正则处理的前缀加续文
    env.chat[1].message = `${hidePlaceholder(env.chat[1].message)}续写${push('aaa', '续')}`;
    return 1;
  });
  assert.equal(env.chat[1].message, `${original}\n\n续写${push('aaa', '续')}${placeholder}`);
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('新建 swipe 的切换事件早于生成：空候选按上一版重算，但不补占位符', async () => {
  const floor = swipedFloor([`甲${set('aaa', 8)}`], [8]);
  const env = await setup({ chat: [origin(), floor] });
  floor.swipes.push('');
  floor.swipe_id = 1;
  floor.message = '';
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(floor.message, '');
  assert.equal(valueOf(env, 1), 1);
});

test('右滑新建 swipe：切换事件时正文仍是原候选的，不重算、不改正文，生成后照常结算', async () => {
  const floor = swipedFloor([`甲${set('aaa', 8)}`], [8]);
  const env = await setup({ chat: [origin(), floor] });
  floor.swipe_id = 1;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(floor.swipes.length, 1, '没有把原候选的正文写进新候选');
  assert.equal(floor.variables[1], undefined);
  await env.generate('swipe', () => {
    floor.swipes.push(`乙${set('aaa', 3)}`);
    floor.message = floor.swipes[1];
    return 1;
  });
  assert.equal(valueOf(env, 1), 3);
  assert.equal(floor.variables[0].aaa.x, 8, '原候选不动');
});

test('脚本载入时按正文重算最后一楼：停用期间的编辑不丢', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 9)}`, { x: 7, 列表: [] })] });
  assert.equal(valueOf(env, 1), 9);
});

test('重演楼层前重新读取世界书：已卸载的 ID 不再写入', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 5)}`, { x: 5, 列表: [] })] });
  env.books = { 书: entriesOf('bbb') };
  await env.runtime.replayFloors(0);
  assert.equal(valueOf(env, 1), 5, '已卸载的 aaa 保持原样');
  assert.equal(valueOf(env, 1, 'bbb'), 1, '新挂载的 bbb 按初始变量写入');
});

// ── 数据页：修改最新一楼 ──

const blockCount = text => (text.match(/<GlobalUpdateVariable_aaa>/g) ?? []).length;

/** 最新一楼是 AI 回复，其后是带复制来的数据的用户楼；变量按候选槽位存放。 */
async function manualSetup(extra = {}) {
  const floor = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  Object.assign(floor.variables, extra);
  const copy = { ...user('继续'), variables: structuredClone(floor.variables) };
  return setup({ chat: [origin(), slotted(floor), slotted(copy)] });
}

test('数据页修改最新一楼：改写本楼更新块的补丁，刷新其后用户楼的副本；重算、切换、编辑后仍是修改后的值', async () => {
  const env = await manualSetup();
  const page = await env.runtime.readDataPage();
  assert.equal(page.floor, 1);
  const [item] = page.items;
  assert.deepEqual([item.id, item.mounted, item.blocker, item.data], ['aaa', true, null, { x: 7, 列表: [] }]);
  const saved = env.saved;
  const result = await env.runtime.saveManualEdit('aaa', { x: 42, 列表: ['手动'] }, page.snapshot);
  assert.deepEqual(result, { floor: 1, data: { x: 42, 列表: ['手动'] }, adjusted: false });
  assert.match(env.chat[1].message, /^回复<GlobalUpdateVariable_aaa>[\s\S]*"value":42[\s\S]*<\/GlobalUpdateVariable_aaa>\n\n<GlobalStatusPlaceHolderImpl_aaa\/>$/);
  assert.equal(blockCount(env.chat[1].message), 1, '改写原有的块，不另加');
  assert.equal(valueOf(env, 1), 42);
  assert.deepEqual(listOf(env, 1), ['手动']);
  assert.equal(valueOf(env, 2), 42, '其后用户楼的副本已刷新');
  assert.ok(env.saved > saved, '已保存聊天');
  await env.emit('MESSAGE_UPDATED', 1);
  await env.emit('MESSAGE_SWIPED', 1);
  await env.emit('CHAT_CHANGED');
  await env.runtime.replayFloors(0);
  assert.equal(valueOf(env, 1), 42);
  assert.deepEqual(listOf(env, 1), ['手动']);
});

test('数据页：字符串中的分析、补丁和状态栏标签按原文保存，重演后不变', async () => {
  const env = await manualSetup();
  const desired = { x: 10, 列表: ['<analysis>内容</analysis>', '</GVUJSONPatch>', '<GlobalStatusPlaceHolderImpl_aaa/>'] };
  await env.runtime.saveManualEdit('aaa', desired, (await env.runtime.readDataPage()).snapshot);
  assert.deepEqual(variablesOf(env.chat[1]).aaa, desired);
  await env.runtime.replayFloors(1);
  assert.deepEqual(variablesOf(env.chat[1]).aaa, desired);
});

test('数据页：未闭合的分析段会吞掉追加块时拒绝保存，保留正文和数据', async () => {
  const env = await setup({ chat: [origin(), slotted(ai('回复<GlobalUpdateVariable_aaa><analysis>未写完'))] });
  const { snapshot } = await env.runtime.readDataPage();
  const before = structuredClone(env.chat);
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 42, 列表: [] }, snapshot), /无法还原/);
  assert.deepEqual(env.chat, before);
});

test('数据页：宿主静默保存失败时不报成功，保留可重试的快照并核对正确候选', async () => {
  const floor = swipedFloor([set('aaa', 4), set('aaa', 7)], [4, 7], 1);
  const env = await setup({ chat: [origin(), floor] });
  env.serverChats[env.avatar] = structuredClone(env.chat);
  env.saveFails = true;
  const { snapshot } = await env.runtime.readDataPage();
  const desired = { x: 42, 列表: [] };
  let retry;
  await assert.rejects(env.runtime.saveManualEdit('aaa', desired, snapshot), error => {
    retry = error.retrySnapshot;
    return /未能确认聊天保存/.test(error.message);
  });
  assert.equal(variablesOf(env.serverChats[env.avatar][1]).aaa.x, 7);
  env.saveFails = false;
  await env.runtime.saveManualEdit('aaa', desired, retry);
  assert.deepEqual(env.serverChats[env.avatar][1].variables.map(slot => slot.aaa.x), [4, 42]);
  assert.equal(blockCount(env.chat[1].message), 1);
});

test('数据页：关闭全局书后立即拒绝旧草稿，重新进入只读，原书重新开启可再次编辑', async () => {
  const env = await manualSetup();
  const { snapshot } = await env.runtime.readDataPage();
  const books = env.books;
  env.books = {};
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 42, 列表: [] }, snapshot), /未挂载/);
  const [item] = (await env.runtime.readDataPage()).items;
  assert.deepEqual([item.mounted, item.active, item.blocker], [false, false, '未挂载，只能查看']);
  assert.equal(valueOf(env, 1), 7);
  env.books = books;
  assert.equal((await env.runtime.readDataPage()).items[0].mounted, true);
  env.books.书 = entriesOf('bbb');
  await env.emit('WORLDINFO_UPDATED', '书');
  assert.equal((await env.runtime.readDataPage()).items.find(item => item.id === 'aaa').mounted, false);
});

test('数据页：直接写回同名世界书后，保存前重新核对声明', async () => {
  const env = await manualSetup();
  const { snapshot } = await env.runtime.readDataPage();
  env.books.书 = entriesOf('bbb');
  const { markWorldbookChanged } = await import('../src/host.js');
  markWorldbookChanged();
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 42, 列表: [] }, snapshot), /未挂载/);
  assert.equal(valueOf(env, 1), 7);
  assert.equal((await env.runtime.readDataPage()).items.find(item => item.id === 'bbb').mounted, true);
});

test('数据页再次修改时仍改写同一块；改回原值后数据与修改前相同', async () => {
  const env = await manualSetup();
  await env.runtime.saveManualEdit('aaa', { x: 42, 列表: ['手动'] }, (await env.runtime.readDataPage()).snapshot);
  await env.runtime.saveManualEdit('aaa', { x: 7, 列表: ['手动'] }, (await env.runtime.readDataPage()).snapshot);
  assert.equal(blockCount(env.chat[1].message), 1);
  assert.deepEqual([valueOf(env, 1), listOf(env, 1)], [7, ['手动']]);
  await env.runtime.saveManualEdit('aaa', { x: 7, 列表: [] }, (await env.runtime.readDataPage()).snapshot);
  assert.equal(blockCount(env.chat[1].message), 1);
  assert.deepEqual([valueOf(env, 1), listOf(env, 1), valueOf(env, 2)], [7, [], 7]);
});

test('数据页修改：生成中、快照过时、正在编辑、校验不通过时拒绝，正文和变量都不变', async () => {
  const env = await manualSetup();
  const page = await env.runtime.readDataPage();
  const before = structuredClone(env.chat);
  env.dataset.generating = 'true';
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 1, 列表: [] }, page.snapshot), /正在生成/);
  delete env.dataset.generating;
  const stub = globalThis.$;
  globalThis.$ = selector => ({ length: selector.includes('mesid="1"') && selector.includes('#curEditTextarea') ? 1 : 0 });
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 1, 列表: [] }, page.snapshot), /第 1 楼正在编辑/);
  globalThis.$ = stub;
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: '文字', 列表: [] }, page.snapshot), /修改未通过校验：\/x：应为整数/);
  await assert.rejects(env.runtime.saveManualEdit('zzz', { x: 1 }, page.snapshot), /zzz 未挂载/);
  assert.deepEqual(env.chat, before);
  env.chat[1].message += '用户改了正文';
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 1, 列表: [] }, page.snapshot), error => error.stale === true && /回复已变化/.test(error.message));
  assert.equal(valueOf(env, 1), 7);
});

test('数据页修改后续写：改写过的块先生效，模型的新块后生效', async () => {
  const env = await manualSetup();
  env.chat.pop();
  await env.runtime.saveManualEdit('aaa', { x: 42, 列表: ['手动'] }, (await env.runtime.readDataPage()).snapshot);
  await env.generate('continue', () => {
    env.chat[1].message += `续写${set('aaa', 9)}`;
    return 1;
  });
  assert.equal(valueOf(env, 1), 9);
  assert.deepEqual(listOf(env, 1), ['手动']);
});

test('数据页：不碰 stat_data 和其他键；同名外部键的 ID 不能修改；已登记未挂载的 ID 只读', async () => {
  const env = await manualSetup({ stat_data: { MVU: 1 }, 其他: 'z', zzz: { 旧: 1 }, gvu: { aaa: { 协议: 1 }, zzz: { 协议: 1 } } });
  env.books.书.push(...entriesOf('bbb'));
  env.chat[1].variables[0].bbb = { 其他扩展: true };
  await env.emit('CHAT_CHANGED');
  const page = await env.runtime.readDataPage();
  const byId = Object.fromEntries(page.items.map(item => [item.id, item]));
  assert.deepEqual(Object.keys(byId).sort(), ['aaa', 'bbb', 'zzz']);
  assert.deepEqual([byId.bbb.data, byId.bbb.blocker], [null, '与其他扩展的变量同名，不能修改']);
  assert.deepEqual([byId.zzz.mounted, byId.zzz.active, byId.zzz.data, byId.zzz.blocker], [false, false, { 旧: 1 }, '未挂载，只能查看']);
  await assert.rejects(env.runtime.saveManualEdit('bbb', { x: 1, 列表: [] }, page.snapshot), /同名/);
  await env.runtime.saveManualEdit('aaa', { x: 3, 列表: [] }, page.snapshot);
  const variables = variablesOf(env.chat[1]);
  assert.deepEqual([variables.stat_data, variables.其他, variables.zzz, variables.bbb], [{ MVU: 1 }, 'z', { 旧: 1 }, { 其他扩展: true }]);
  assert.equal(variables.aaa.x, 3);
});

test('数据页：还没有 AI 楼层时只读，数据取最近的记录；没有打开聊天时返回 chat: false', async () => {
  const env = await setup({ chat: [user('你好')] });
  const page = await env.runtime.readDataPage();
  assert.equal(page.floor, -1);
  assert.deepEqual([page.items[0].data, page.items[0].blocker], [{ x: 1, 列表: [] }, '收到第一条回复后可修改']);
  await assert.rejects(env.runtime.saveManualEdit('aaa', { x: 2, 列表: [] }, page.snapshot), /收到第一条回复后可修改/);
  env.chatId = null;
  assert.deepEqual(await env.runtime.readDataPage(), { chat: false });
});

// ── 调试页 ──

test('调试预演也跳过同名外部变量', async () => {
  const prior = user('继续');
  prior.variables.aaa = { x: 123 };
  const env = await setup({ chat: [prior, ai(set('aaa', 7))] });
  const [report] = env.runtime.readDebugInfo().blocks;
  assert.equal(report.applied, 0);
  assert.match(report.error, /同名/);
  assert.equal(valueOf(env, 1), undefined);
});

test('调试信息：列出已挂载的 ID，逐块给出最新一楼的结算情况；警告进入调试记录', async () => {
  const text = `回复${set('aaa', 5)}${set('aaa', '文字')}<GlobalUpdateVariable_aaa><GVUJSONPatch>[坏</GVUJSONPatch></GlobalUpdateVariable_aaa>${set('zzz', 1)}`;
  const env = await setup({ chat: [origin(), settledFloor(text, { x: 5, 列表: [] })] });
  const info = env.runtime.readDebugInfo();
  assert.deepEqual(
    info.ids.map(({ id }) => id),
    ['aaa'],
  );
  assert.deepEqual(
    info.blocks.map(block => [block.id, block.error === null, block.applied, block.rejected.length]),
    [
      ['aaa', true, 1, 0],
      ['aaa', true, 0, 1],
      ['aaa', false, 0, 0],
      ['zzz', false, 0, 0],
    ],
  );
  assert.equal(info.blocks[1].rejected[0].path, '/x');
  assert.match(info.blocks[3].error, /没有挂载/);

  const { clearDebugLog, debugEntries } = await import('../src/debug-log.js');
  clearDebugLog();
  await env.emit('MESSAGE_SWIPED', 1);
  assert.ok(debugEntries().some(entry => entry.level === 'warn' && /指令被撤销/.test(entry.message)), '被撤销的指令记入调试记录');
  env.chatId = null;
  assert.deepEqual(env.runtime.readDebugInfo(), { chat: false });
});

test('收到回复时先整理排版再结算：补丁内容不动，关掉的整理项不执行', async () => {
  const patch = '<GVUJSONPatch>[{"op":"add","path":"/列表/-","value":"甲\\n乙"}]</GVUJSONPatch>';
  const env = await setup({ chat: [origin()] });
  await env.generate('normal', () => env.chat.push(ai(`第一段\\n第二段<!-- 注释 --><状态>好</状态><GlobalUpdateVariable_aaa>${patch}</GlobalUpdateVariable_aaa>`)) - 1);
  assert.equal(
    env.chat[1].message,
    `第一段\n第二段\n<!-- 注释 -->\n<状态>好</状态>\n<GlobalUpdateVariable_aaa>\n${patch}\n</GlobalUpdateVariable_aaa>\n\n<GlobalStatusPlaceHolderImpl_aaa/>`,
  );
  assert.deepEqual(listOf(env, 1), ['甲\n乙'], '补丁里的 \\n 仍按 JSON 转义读');
  env.runtime.setTidy('gvu_tidy_newlines', false);
  assert.equal(env.runtime.isTidyOn('gvu_tidy_newlines'), false);
  assert.equal(env.runtime.isTidyOn('gvu_tidy_tags'), true, '没设过的默认开启');
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai('甲\\n乙')) - 1;
  });
  assert.equal(env.chat[3].message, '甲\\n乙\n\n<GlobalStatusPlaceHolderImpl_aaa/>');
});

test('开场白和命令插入的消息不整理', async () => {
  const env = await setup({ chat: [origin(), ai('旁白\\n<a1>')] });
  await env.emit('MESSAGE_RECEIVED', 1, 'command');
  assert.equal(env.chat[1].message.startsWith('旁白\\n<a1>'), true);
});

test('清除：全局名单中还留着已删除的世界书时照常判断，不当作读取失败', async () => {
  const floor = settledFloor('回复', { x: 7, 列表: [] }, 'zzz');
  const env = await setup({ chat: [user('你好'), { ...floor, variables: [floor.variables] }] });
  const key = env.runtime.currentChatKey();
  const original = globalThis.getGlobalWorldbookNames;
  globalThis.getGlobalWorldbookNames = () => ['书', '已删除的书'];
  try {
    assert.equal((await env.runtime.listStoredIds()).blocked, null);
    assert.deepEqual(await env.runtime.clearStoredIds(['zzz'], key), { changed: 1, saved: true });
  } finally {
    globalThis.getGlobalWorldbookNames = original;
  }
});

test('全局名单中还留着已删除的世界书时，生成照常结算，不弹读取失败的提示', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  const warnings = [];
  env.notifier.warning = (message, title) => warnings.push([title, message]);
  const original = globalThis.getGlobalWorldbookNames;
  const originalGet = globalThis.getWorldbook;
  globalThis.getGlobalWorldbookNames = () => ['书', '已删除的书'];
  // 与酒馆助手相同：书不在名单中时抛错
  globalThis.getWorldbook = async name => {
    if (!(name in env.books)) throw new Error(`未能找到世界书 '${name}'`);
    return env.books[name];
  };
  try {
    await env.generate('normal', () => {
      env.chat.push(user('继续'));
      return env.chat.push(ai(`正文${set('aaa', 8)}`)) - 1;
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(valueOf(env, 3), 8);
    assert.deepEqual(warnings, []);
  } finally {
    globalThis.getGlobalWorldbookNames = original;
    globalThis.getWorldbook = originalGet;
  }
});

test('只读全局世界书：绑在角色或聊天上的 GVU 书不加载，世界书页也不列出', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.books.角色书 = entriesOf('bbb');
  env.books.聊天书 = entriesOf('ccc');
  const originals = { global: globalThis.getGlobalWorldbookNames, char: globalThis.getCharWorldbookNames, chat: globalThis.getChatWorldbookName };
  const read = [];
  const originalGet = globalThis.getWorldbook;
  globalThis.getGlobalWorldbookNames = () => ['书'];
  globalThis.getCharWorldbookNames = () => ({ primary: '角色书', additional: [] });
  globalThis.getChatWorldbookName = () => '聊天书';
  globalThis.getWorldbook = async name => (read.push(name), env.books[name]);
  try {
    await env.generate('normal', () => {
      env.chat.push(user('继续'));
      return env.chat.push(ai(`正文${set('aaa', 8)}${set('bbb', 5)}${set('ccc', 5)}`)) - 1;
    });
    assert.equal(valueOf(env, 3), 8);
    assert.equal(valueOf(env, 3, 'bbb'), undefined);
    assert.equal(valueOf(env, 3, 'ccc'), undefined);
    assert.deepEqual([...new Set(read)], ['书']);
    assert.deepEqual(env.runtime.mountedWorldbooks(), [{ name: '书' }]);
  } finally {
    globalThis.getGlobalWorldbookNames = originals.global;
    globalThis.getCharWorldbookNames = originals.char;
    globalThis.getChatWorldbookName = originals.chat;
    globalThis.getWorldbook = originalGet;
  }
});

// TauriTavern 仍给出完整 chat 数组，只有显示楼层和非当前候选可以按需加载。
function tauriHost(t, managed = false) {
  const lifecycle = new EventTarget();
  globalThis.__TAURITAVERN__ = { api: { chatSurface: { isManagedOwnershipRequired: () => managed } } };
  globalThis.addEventListener = lifecycle.addEventListener.bind(lifecycle);
  t.after(() => {
    lifecycle.dispatchEvent(new Event('pagehide'));
    delete globalThis.__TAURITAVERN__;
    delete globalThis.addEventListener;
  });
  return lifecycle;
}

test('TauriTavern：工具结果与纯调用保留原楼号，打开聊天、重演及手动保存均跳过它们', async t => {
  tauriHost(t);
  const call = { ...slotted(ai('...')), mes: '...', tool_calls: [{ id: 'call-1' }] };
  const tool = { ...slotted(ai('工具返回' + set('aaa', 99))), role: 'tool', is_system: true };
  const before = structuredClone([call, tool]);
  const reply = slotted(ai(set('aaa', 7)));
  const env = await setup({ chat: [user('开始'), reply, call, tool] });
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(await env.runtime.replayFloors(0), { floors: 1 });
  const page = await env.runtime.readDataPage();
  assert.equal(page.floor, 1);
  await env.runtime.saveManualEdit('aaa', { x: 8, 列表: [] }, page.snapshot);
  assert.deepEqual([call, tool], before);
  await env.generate('continue', () => env.chat.push(slotted(ai(push('aaa', '后续')))) - 1);
  assert.equal(valueOf(env, 4), 8);
  assert.deepEqual(listOf(env, 4), ['后续']);
  assert.deepEqual([call, tool], before);
});

test('TauriTavern：工具收件不消耗本轮，有正文的助手调用仍可结算', async t => {
  tauriHost(t);
  const env = await setup({ chat: [origin()] });
  const tool = { ...slotted(ai('工具\\n结果' + set('aaa', 99))), role: 'tool' };
  const text = '回复' + set('aaa', 7);
  await env.generate('normal', async () => {
    env.chat.push(tool);
    await env.emit('MESSAGE_RECEIVED', 1, 'normal');
    return env.chat.push({ ...slotted(ai(text)), mes: text, tool_calls: [{ id: 'call-2' }] }) - 1;
  });
  assert.equal(tool.message, '工具\\n结果' + set('aaa', 99));
  assert.equal(valueOf(env, 1), undefined);
  assert.equal(valueOf(env, 2), 7);
});

test('TauriTavern：托管聊天重演只刷新一次，保留未加载候选和全部候选变量', async t => {
  tauriHost(t, true);
  const cold = swipedFloor([null, '当前' + set('aaa', 7)], [4, 1], 1);
  cold.tt_swipe_cold = { sourceId: 'history', record: 2 };
  const env = await setup({ chat: [origin(), cold, user('继续'), slotted(ai(push('aaa', '第二轮')))] });
  env.chat[3].message = push('aaa', '第二轮');
  const writes = t.mock.method(globalThis, 'setChatMessages');
  await env.runtime.replayFloors(1);
  assert.equal(writes.mock.callCount(), 1);
  const [updates, options] = writes.mock.calls[0].arguments;
  assert.deepEqual(updates.map(item => item.message_id), [1, 3]);
  assert.equal(options.refresh, 'affected');
  assert.equal(cold.swipes[0], null);
  assert.equal(cold.variables[0].aaa.x, 4);
  assert.equal(cold.tt_swipe_cold.record, 2);
  assert.equal(valueOf(env, 3), 7);
  assert.deepEqual(listOf(env, 3), ['第二轮']);
});

test('TauriTavern：托管聊天滚动重挂载只恢复折叠显示，关闭或卸载后停止观察', async t => {
  const lifecycle = tauriHost(t, true);
  const env = await setup({ chat: [origin(), slotted(ai(set('aaa', 5)))] });
  const chat = {};
  const observers = [];
  document.getElementById = id => id === 'chat' ? chat : null;
  globalThis.MutationObserver = class {
    constructor(run) { this.run = run; observers.push(this); }
    observe(element, options) {
      assert.equal(element, chat);
      assert.deepEqual(options, { childList: true });
    }
    disconnect() { this.disconnected = true; }
  };
  t.after(() => { delete globalThis.MutationObserver; });
  env.runtime.setDataDisplay(true);
  const lookup = t.mock.method(globalThis, 'retrieveDisplayedMessage');
  const write = t.mock.method(globalThis, 'updateVariablesWith');
  const node = { matches: () => true, parentNode: chat, getAttribute: () => '1' };
  await observers[0].run([{ addedNodes: [node, node, { matches: () => false, parentNode: chat }, { ...node, parentNode: null }] }]);
  assert.deepEqual(lookup.mock.calls.map(call => call.arguments[0]), [1]);
  assert.equal(write.mock.callCount(), 0);
  env.runtime.setDataDisplay(false);
  assert.equal(observers[0].disconnected, true);
  env.runtime.setDataDisplay(true);
  lifecycle.dispatchEvent(new Event('pagehide'));
  assert.equal(observers.length, 2);
  assert.equal(observers[1].disconnected, true);
});

// ── 独立模型解析 ──

const RULE = { name: '[gvu_update] 条例', content: '' };
const PLOT = { name: '[gvu_plot] 剧情说明', content: '' };

/** 开启独立模型解析，各书带更新条例；聊天停在第 1 楼 x = 7，返回发送一条消息并收到 text 的函数。 */
async function parseSetup({ ids = ['aaa'], extra = [RULE, PLOT], enabled = true } = {}) {
  const settled = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  for (const id of ids.slice(1)) Object.assign(settled.variables, { [id]: { x: 1, 列表: [] } }).gvu[id] = { 协议: 1 };
  const env = await setup({ ids, chat: [origin(ids), settled] });
  env.books.书.push(...extra);
  env.extensionSettings.gvu_extra_model = { enabled, url: 'http://127.0.0.1:1/v1', key: 'sk-secret', model: '小模型' };
  await env.emit('CHAT_CHANGED');
  env.notices = [];
  for (const level of ['success', 'info', 'warning', 'error']) env.notifier[level] = (message, title) => env.notices.push([level, title, message]);
  env.send = (text, options) => env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(text)) - 1;
  }, options);
  return env;
}
const errorsOf = env => env.notices.filter(([level]) => level === 'error');

test('独立模型解析：收到回复后单独请求，把更新块接在正文末尾并结算', async () => {
  for (const streaming of [false, true]) {
    const env = await parseSetup();
    env.replies = [`<think>草稿${set('aaa', 3)}</think>${set('aaa', 8)}`];
    await env.send('只有剧情', { streaming });
    assert.equal(env.requests.length, 1);
    const { config, entries, data } = env.requests[0];
    assert.equal(data.aaa.x, 7, '请求时本楼的数据是上一版的');
    assert.deepEqual(config.custom_api, {
      max_tokens: 'unset', temperature: 'unset', frequency_penalty: 'unset', presence_penalty: 'unset', top_p: 'unset', top_k: 'unset',
      apiurl: 'http://127.0.0.1:1/v1', key: 'sk-secret', model: '小模型',
    });
    assert.ok(entries.includes(RULE.name) && !entries.includes(PLOT.name));
    assert.equal(valueOf(env, 3), 8, '同一 ID 以最后一个块为准');
    assert.match(env.chat[3].message, /^只有剧情\n\n<GlobalUpdateVariable_aaa>/);
    assert.deepEqual(errorsOf(env), []);
  }
});

test('独立模型解析：正文请求去掉只给解析模型的条目，解析请求不带其他世界书', async () => {
  const env = await parseSetup();
  env.books.别的书 = [{ name: '[mvu_update] 别的条例', content: '' }];
  assert.deepEqual((await env.scanLore()).filter(name => !name.startsWith('[G')), [PLOT.name, '[mvu_update] 别的条例']);
  env.replies = [set('aaa', 8)];
  await env.send('剧情');
  assert.deepEqual(env.requests[0].entries.filter(name => !name.startsWith('[G')), [RULE.name]);
  env.extensionSettings.gvu_extra_model.enabled = false;
  assert.equal((await env.scanLore()).filter(name => !name.startsWith('[G')).length, 3, '未开启时不分流');
});

test('独立模型解析：未开启、没有 [gvu_update] 条例或回复为空时不请求', async () => {
  const off = await parseSetup({ enabled: false });
  await off.send(set('aaa', 8));
  const unmarked = await parseSetup({ extra: [{ name: '更新条例', content: '' }] });
  await unmarked.send(set('aaa', 8));
  const empty = await parseSetup();
  await empty.send('...');
  assert.deepEqual([off, unmarked, empty].map(env => env.requests.length), [0, 0, 0]);
  assert.deepEqual([off, unmarked].map(env => valueOf(env, 3)), [8, 8], '照旧按正文中的更新块结算');
});

test('独立模型解析：条例没有触发时不发出请求，也不提示', async () => {
  const env = await parseSetup({ extra: [{ ...RULE, keyword: '战斗' }] });
  await env.send('剧情');
  assert.equal(env.requests.length, 0);
  assert.equal(valueOf(env, 3), 7);
  assert.deepEqual(env.notices, []);
});

test('独立模型解析：失败时最多请求三次，按原有正文结算回来；报错不带出 KEY', async () => {
  const env = await parseSetup();
  const fail = () => { throw new Error('401 invalid key sk-secret'); };
  env.replies = [fail, '没有更新块', fail];
  await env.send(`剧情${set('aaa', 8)}`);
  assert.equal(env.requests.length, 3);
  assert.equal(valueOf(env, 3), 8);
  assert.equal(errorsOf(env).length, 1);
  assert.match(errorsOf(env)[0][2], /第 3 楼的 aaa 未更新：401 invalid key \*\*\*/);
  const { debugEntries } = await import('../src/debug-log.js');
  assert.ok(!JSON.stringify(debugEntries()).includes('sk-secret'));
});

test('独立模型解析：只缺一部分 ID 时重试补齐，已得到的不丢', async () => {
  const env = await parseSetup({ ids: ['aaa', 'bbb'] });
  env.replies = [set('aaa', 8), set('bbb', 5)];
  await env.send('剧情');
  assert.equal(env.requests.length, 2);
  assert.deepEqual([valueOf(env, 3), valueOf(env, 3, 'bbb')], [8, 5]);
  assert.deepEqual(errorsOf(env), []);
});

test('独立模型解析：续写后重新解析整楼，替换旧的更新块', async () => {
  const env = await parseSetup();
  env.replies = [push('aaa', '甲'), push('aaa', '乙')];
  await env.send('剧情');
  await env.generate('continue', () => {
    env.chat[3].message += '\n\n续写';
    return 3;
  }, { receivedType: 'appendFinal' });
  assert.deepEqual(env.requests[1].data.aaa.列表, []);
  assert.deepEqual(listOf(env, 3), ['乙']);
  assert.equal(env.chat[3].message.match(/<GVUJSONPatch>/g).length, 1);
});

test('独立模型解析：玩家停止后不再重试，按原有正文结算', async () => {
  const env = await parseSetup();
  env.replies = [async () => { await env.emit('GENERATION_STOPPED'); throw '已停止'; }];
  await env.send(`剧情${set('aaa', 8)}`);
  assert.equal(env.requests.length, 1);
  assert.equal(valueOf(env, 3), 8);
  assert.deepEqual(env.notices.filter(([level]) => level !== 'info'), []);
  assert.equal(env.notices.at(-1)[2], '已停止变量解析');
});

test('独立模型解析：请求期间换了聊天，结果作废，不写进新聊天', async () => {
  const env = await parseSetup();
  const other = [origin(), settledFloor(`别处${set('aaa', 2)}`, { x: 2, 列表: [] })];
  const before = env.chat;
  env.replies = [async () => {
    env.chat = other;
    env.chatId = 'chat-2';
    await env.emit('CHAT_CHANGED');
    return set('aaa', 9);
  }];
  await env.send('剧情');
  assert.equal(valueOf(env, 1), 2);
  assert.ok(!other[1].message.includes(set('aaa', 9)));
  assert.equal(before[3].message.includes('<GVUJSONPatch>'), false);
});

test('独立模型解析：请求期间不能修改变量，新一轮生成等它写完', async () => {
  const env = await parseSetup();
  let release;
  env.replies = [() => new Promise(resolve => { release = () => resolve(set('aaa', 8)); }), set('aaa', 9)];
  const first = env.send('剧情', { streaming: true });
  while (!release) await new Promise(resolve => setTimeout(resolve, 0));
  await assert.rejects(env.runtime.replayFloors(3), /正在生成回复/);
  const second = env.send('下一段');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(env.chat.length, 4, '新一轮还没有开始');
  release();
  await Promise.all([first, second]);
  assert.deepEqual([valueOf(env, 3), valueOf(env, 5)], [8, 9]);
});

test('回复到达后、结算前其他脚本另发请求（如 MVU 的额外模型解析）时，本轮照常结算', async () => {
  const env = await parseSetup({ enabled: false });
  await env.generate('normal', async () => {
    env.chat.push(user('继续'));
    const floor = env.chat.push(ai(`剧情${set('aaa', 8)}`)) - 1;
    await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
    return floor;
  });
  assert.equal(valueOf(env, 3), 8);
});

test('独立模型解析：登记后、开始前其他脚本另发请求（如 MVU 的额外模型解析）时，照常解析', async () => {
  for (const streaming of [false, true]) {
    const env = await parseSetup();
    eventOn('MESSAGE_RECEIVED', () => env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false));
    env.replies = [set('aaa', 8)];
    await env.send('剧情', { streaming });
    assert.equal(env.requests.length, 1);
    assert.equal(valueOf(env, 3), 8);
  }
});

/** 同层卡的一轮：酒馆助手的 generate 静默取得正文，再用 createChatMessages 写进聊天；显示事件只带楼层号。 */
async function cardTurn(env, reply) {
  env.chat.push(user('继续'));
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  const floor = env.chat.push(reply) - 1;
  await env.emit('MESSAGE_RECEIVED', floor, 'extension');
  await env.emit('CHARACTER_MESSAGE_RENDERED', floor);
  return floor;
}

test('同层卡写入的回复照常结算和独立解析；绘图扩展插入的图片不算回复', async () => {
  const plain = await parseSetup({ enabled: false });
  assert.equal(valueOf(plain, await cardTurn(plain, ai(`剧情${set('aaa', 8)}`))), 8);

  const env = await parseSetup();
  env.replies = [set('aaa', 8), set('aaa', 9)];
  assert.equal(valueOf(env, await cardTurn(env, ai('剧情'))), 8);
  await cardTurn(env, { ...ai('一张图'), extra: { media: [{ type: 'image' }] } });
  assert.equal(env.requests.length, 1);
  // 酒馆自己的一轮里，其他扩展插入的消息不是回复
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', { force_name2: true }, false);
  await env.emit('MESSAGE_RECEIVED', env.chat.push(ai('插入')) - 1, 'extension');
  assert.equal(env.requests.length, 1);
});

test('酒馆助手的静默请求结束后立即切换候选：不当作仍在生成', async () => {
  const env = await setup({ chat: [origin(), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  env.chat[1].message = `回复${set('aaa', 8)}`;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 8);
});

test('重新解析最新一楼：丢弃本楼原有的更新，按上一楼的数据重新请求', async () => {
  const env = await parseSetup();
  env.replies = [push('aaa', '甲'), push('aaa', '乙')];
  await env.send('剧情');
  await env.runtime.parseLatest();
  assert.deepEqual(listOf(env, 3), ['乙']);
  assert.deepEqual(env.notices.at(-1), ['success', 'GVU', '已重新解析第 3 楼的变量']);
  env.books.书 = entriesOf('aaa');
  await assert.rejects(env.runtime.parseLatest(), /\[gvu_update\]/);
});

test('调试页的检查：逐项给出结果，版本过旧、设置不完整、结构有误各自报出，一项出错不影响其他项', async t => {
  await setup();
  const { runChecks } = await import('../src/health-check.js');
  const environment = { tavern: '1.18.0', helper: '4.13.1', extensions: [], browser: '' };
  const hostFetch = globalThis.fetch;
  const respondSettings = settings =>
    t.mock.method(globalThis, 'fetch', (url, init) => (url === '/api/settings/get' ? { ok: true, json: async () => settings } : hostFetch(url, init)));
  const statesOf = async env => Object.fromEntries((await runChecks(env)).map(check => [check.name, check.state]));

  respondSettings({ settings: '{}', world_names: ['书'] });
  assert.deepEqual(await statesOf(environment), { SillyTavern: 'ok', 酒馆助手: 'ok', 酒馆设置: 'ok', 全局世界书: 'ok', 'GVU 结构': 'ok' });
  assert.deepEqual(await statesOf({ ...environment, tavern: '1.17.9', helper: null }), { SillyTavern: 'err', 酒馆助手: 'warn', 酒馆设置: 'ok', 全局世界书: 'ok', 'GVU 结构': 'ok' });

  const env = await setup();
  const freshFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, init) => (url === '/api/settings/get' ? { ok: true, json: async () => ({ world_names: ['书'] }) } : freshFetch(url, init)));
  env.books.坏书 = [{ name: '[GSchema_bbb] 结构', content: '{' }];
  env.failingBooks.add('书');
  const checks = await runChecks({ ...environment, tavern: null });
  assert.deepEqual(checks.map(check => check.state), ['warn', 'ok', 'err', 'err', 'err']);
  assert.deepEqual(checks[2].lines, ['酒馆返回的设置不完整，请停用其他扩展后重试', '返回的字段：world_names']);
  assert.match(checks[3].lines[0], /“书”读取失败/);
  assert.ok(checks[4].lines.some(line => line.startsWith('bbb（坏书）')));

  env.books = {};
  assert.deepEqual((await runChecks(environment)).slice(3).map(check => check.state), ['warn', 'warn']);
});
