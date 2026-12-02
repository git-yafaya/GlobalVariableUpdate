// 运行时测试：用假的酒馆助手全局函数按 SillyTavern 的事件顺序驱动，核对注入、结算和核对楼层。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractBlocks, fingerprint } from '../src/core.js';

const STRUCTURE = id => JSON.stringify({ gvu: 1, id, 结构: { x: 'int', 列表: 'str[]' }, 默认: { x: 1 } });
const block = (id, operations) => `<gvu:${id}><GVUPatch>${JSON.stringify(operations)}</GVUPatch></gvu:${id}>`;
const set = (id, value) => block(id, [{ op: 'replace', path: '/x', value }]);
const push = (id, value) => block(id, [{ op: 'add', path: '/列表/-', value }]);
// 模板正则：在提示词中隐藏全部更新块
const hideBlocks = text => text.replace(/<gvu:([a-z0-9_]+)>[\s\S]*?<\/gvu:\1>/g, '');

let loadCount = 0;

function variablesOf(message) {
  if (!message) return undefined;
  return Array.isArray(message.variables) ? message.variables[message.swipe_id ?? 0] : message.variables;
}

/** 搭建假的酒馆环境并加载一份新的运行时实例。 */
async function setup({ ids = ['aaa'], chat = [], regex = null } = {}) {
  const handlers = new Map();
  const env = {
    chat,
    books: { 书: ids.map(id => ({ name: `[GVU:${id}:结构]`, content: STRUCTURE(id) })) },
    failingBooks: new Set(),
    injected: null,
    chatId: 'chat-1',
    avatar: 'a.png',
    saved: 0,
    // saveFails 为真时保存不落盘
    saveFails: false,
    serverChat: null,
    dataset: {},
  };
  const context = () => ({
    chat: env.chat,
    characters: [{ name: '角色', avatar: env.avatar }],
    characterId: 0,
    getCurrentChatId: () => env.chatId,
    getRequestHeaders: () => ({}),
    saveChat: async () => {
      env.saved += 1;
      if (!env.saveFails) env.serverChat = structuredClone(env.chat);
    },
    ...(regex ? { getRegexedString: regex } : {}),
  });
  Object.assign(globalThis, {
    window: globalThis,
    document: { body: { dataset: env.dataset } },
    fetch: async () => ({ ok: true, json: async () => [{ header: true }, ...(env.serverChat ?? [])] }),
    toastr: { warning() {}, info() {}, error() {} },
    SillyTavern: { getContext: context },
    $: () => ({ length: 0, each() {}, siblings: () => ({ remove() {} }) }),
    tavern_events: new Proxy({}, { get: (_target, key) => String(key) }),
    eventOn: (event, handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
    getGlobalWorldbookNames: () => Object.keys(env.books),
    getCharWorldbookNames: () => ({ primary: null, additional: [] }),
    getChatWorldbookName: () => null,
    getWorldbook: async name => {
      if (env.failingBooks.has(name)) throw new Error('读取失败');
      return env.books[name];
    },
    getVariables: ({ message_id }) => structuredClone(variablesOf(env.chat[message_id]) ?? {}),
    updateVariablesWith: (updater, { message_id }) => {
      const message = env.chat[message_id];
      const next = updater(structuredClone(variablesOf(message) ?? {}));
      if (Array.isArray(message.variables)) message.variables[message.swipe_id ?? 0] = next;
      else message.variables = next;
    },
    getChatMessages: id => [{ role: env.chat[id].role, message: env.chat[id].message }],
    injectPrompts: prompts => (env.injected = prompts[0].content),
    uninjectPrompts: () => (env.injected = null),
    retrieveDisplayedMessage: () => ({ length: 0 }),
  });
  env.runtime = await import(`../src/runtime.js?instance=${++loadCount}`);
  await new Promise(resolve => setTimeout(resolve, 0));
  env.emit = async (event, ...args) => {
    for (const handler of handlers.get(event) ?? []) await handler(...args);
  };
  /**
   * 按 SillyTavern 的顺序跑一次生成：开始 → 注入 → （插入用户楼）→ 写回复 → 收到 → 解除锁定并结束。
   * apply 返回新回复的楼层号。
   */
  env.generate = async (type, apply, { receivedType = type, streaming = false } = {}) => {
    env.dataset.generating = 'true';
    await env.emit('GENERATION_STARTED', type, {}, false);
    await env.emit('GENERATION_AFTER_COMMANDS', type, {}, false);
    const messageId = await apply();
    if (streaming) {
      // 流式生成时先解除锁定（发出结束事件），再发收到回复事件
      await env.emit('GENERATION_ENDED', env.chat.length);
      delete env.dataset.generating;
      await env.emit('MESSAGE_RECEIVED', messageId, receivedType);
      return;
    }
    await env.emit('MESSAGE_RECEIVED', messageId, receivedType);
    await env.emit('GENERATION_ENDED', env.chat.length);
    delete env.dataset.generating;
  };
  return env;
}

/** 已结算过的 AI 楼层：数据与登记都与正文一致。 */
function settledFloor(message, data, id = 'aaa') {
  const prints = extractBlocks(message).filter(item => item.id === id).map(item => item.fingerprint);
  return {
    role: 'assistant',
    message,
    variables: { [id]: data, gvu: { [id]: { 协议: 1, 待补全: false, 已结算: prints, 正文指纹: fingerprint(message) } } },
  };
}

const user = text => ({ role: 'user', message: text, variables: {} });
const ai = text => ({ role: 'assistant', message: text, variables: {} });
const valueOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.x;
const listOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.列表;

test('普通生成：注入当前数据，用户楼在注入之后插入，结算新回复', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${set('aaa', 8)}`)) - 1;
  });
  assert.match(env.injected ?? '', /"\/x": 7/);
  assert.equal(valueOf(env, 3), 8);
});

test('本轮未注入的 ID 不结算：上一楼有其他扩展的同名键', async () => {
  const foreign = { role: 'assistant', message: '回复', variables: { aaa: { 其他扩展: true } } };
  const env = await setup({ ids: ['aaa', 'bbb'], chat: [user('你好'), foreign] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`${set('aaa', 9)}${set('bbb', 4)}`)) - 1;
  });
  assert.equal(variablesOf(env.chat[3]).aaa, undefined);
  assert.equal(valueOf(env, 3, 'bbb'), 4);
});

test('非流式续写报告为 appendFinal 时沿用本楼已结算的数据', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate(
    'continue',
    () => {
      env.chat[1].message = `开头续写${push('aaa', '续')}`;
      return 1;
    },
    { receivedType: 'appendFinal' },
  );
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('续写时旧块被隐藏正则去掉、又写出相同的块：仍算一次新动作，之后改标点不丢数据', async () => {
  const first = `签到了${push('aaa', '签到')}`;
  const env = await setup({ chat: [user('你好'), settledFloor(first, { x: 1, 列表: ['签到'] })], regex: hideBlocks });
  await env.generate(
    'continue',
    () => {
      env.chat[1].message = `签到了${push('aaa', '签到')}`;
      return 1;
    },
    { receivedType: 'appendFinal' },
  );
  assert.deepEqual(listOf(env, 1), ['签到', '签到']);
  env.chat[1].message = `签到了。${push('aaa', '签到')}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.deepEqual(listOf(env, 1), ['签到', '签到'], '只改其他正文时保留数据');
  env.chat[1].message = `签到了。${push('aaa', '补签')}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.deepEqual(listOf(env, 1), ['签到', '补签'], '改了更新块时从续写前的基线重算');
});

test('并行的 quiet 生成不清掉正在进行的续写', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  await env.emit('GENERATION_AFTER_COMMANDS', 'quiet', {}, false);
  env.chat[1].message = `开头${push('aaa', '续')}`;
  await env.emit('MESSAGE_RECEIVED', 1, 'appendFinal');
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});

test('流式续写先结束后收到：生成期间对目标楼的改动不抢先按父层重算', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate(
    'continue',
    async () => {
      env.chat[1].message = `开头${push('aaa', '续')}`;
      // 生成期间界面对目标楼发出的更新
      await env.emit('MESSAGE_UPDATED', 1);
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

test('只重算与正文不符的 ID，相符的保留原值', async () => {
  const floor = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  const env = await setup({ ids: ['aaa', 'bbb'], chat: [user('你好'), floor] });
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 1), 7);
  assert.equal(valueOf(env, 1, 'bbb'), 1, '缺少登记的 bbb 按正文补算');
});

test('删除当前候选时，等新候选的正文同步后再核对', async () => {
  const kept = settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] });
  const message = { role: 'assistant', message: `乙${set('aaa', 3)}`, swipes: [kept.message], swipe_id: 0, variables: [kept.variables] };
  const env = await setup({ chat: [user('你好'), message] });
  // 删除事件时 swipe_id 已指向甲，正文仍是被删的乙
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 1, newSwipeId: 0 });
  assert.equal(valueOf(env, 1), 7);
  env.chat[1].message = kept.message;
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 7);
});

test('结算只认本轮注入的 ID，期间重扫到的新 ID 不写入', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  env.books = { 书: [{ name: '[GVU:bbb:结构]', content: STRUCTURE('bbb') }] };
  await env.emit('CHAT_CHANGED');
  env.chat.push(ai(`${set('aaa', 3)}${set('bbb', 4)}`));
  await env.emit('MESSAGE_RECEIVED', 1, 'normal');
  assert.equal(valueOf(env, 1), 3);
  assert.equal(variablesOf(env.chat[1]).bbb, undefined);
});

test('生成期间的编辑在生成结束后补算', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] }), user('继续')] });
  env.dataset.generating = 'true';
  env.chat[1].message = `回复${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 7, '生成期间先不动');
  await env.emit('GENERATION_STOPPED');
  delete env.dataset.generating;
  assert.equal(valueOf(env, 1), 9);
});

test('没有真正开始的生成（被斜杠命令中断）不会让之后的编辑一直延后', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_STARTED', 'normal', {}, false);
  env.chat[1].message = `回复${set('aaa', 8)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 8);
});

test('换到另一张卡的同名聊天后，不处理前一个聊天里延后的编辑', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  env.chat[1].message = `回复${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 1);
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
    chat: [user('你好'), settledFloor(`甲${set('aaa', 1)}`, { x: 1, 列表: [] }), settledFloor(`乙${set('aaa', 7)}`, { x: 7, 列表: [] }), settledFloor(`丙${set('aaa', 9)}`, { x: 9, 列表: [] })],
  });
  await env.emit('GENERATION_AFTER_COMMANDS', 'swipe', {}, false);
  assert.match(env.injected, /"\/x": 7/);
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
  await assert.rejects(env.runtime.clearStoredIds(['aaa'], key), /请先解绑/);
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
