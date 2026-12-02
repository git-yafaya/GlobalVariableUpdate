// 运行时测试：用假的酒馆助手全局函数按 SillyTavern 的事件顺序驱动，核对注入、结算和核对楼层。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint } from '../src/core.js';

const STRUCTURE = id => JSON.stringify({ gvu: 1, id, 结构: { x: 'int', 列表: 'str[]' }, 默认: { x: 1 } });
const block = (id, operations) => `<gvu:${id}><GVUPatch>${JSON.stringify(operations)}</GVUPatch></gvu:${id}>`;
const set = (id, value) => block(id, [{ op: 'replace', path: '/x', value }]);

let loadCount = 0;

/** 搭建假的酒馆环境并加载一份新的运行时实例。 */
async function setup({ ids = ['aaa'], chat = [] } = {}) {
  const handlers = new Map();
  const env = {
    chat,
    books: { 书: ids.map(id => ({ name: `[GVU:${id}:结构]`, content: STRUCTURE(id) })) },
    injected: null,
    chatId: 'chat-1',
    saved: 0,
  };
  Object.assign(globalThis, {
    window: globalThis,
    toastr: { warning() {}, info() {}, error() {} },
    SillyTavern: { getContext: () => ({ chat: env.chat, getCurrentChatId: () => env.chatId, saveChat: async () => (env.saved += 1) }) },
    $: () => ({ length: 0, each() {}, siblings: () => ({ remove() {} }) }),
    tavern_events: new Proxy({}, { get: (_target, key) => String(key) }),
    eventOn: (event, handler) => handlers.set(event, [...(handlers.get(event) ?? []), handler]),
    getGlobalWorldbookNames: () => Object.keys(env.books),
    getCharWorldbookNames: () => ({ primary: null, additional: [] }),
    getChatWorldbookName: () => null,
    getWorldbook: async name => env.books[name],
    getVariables: ({ message_id }) => structuredClone(env.chat[message_id]?.variables ?? {}),
    updateVariablesWith: (updater, { message_id }) => {
      env.chat[message_id].variables = updater(structuredClone(env.chat[message_id].variables ?? {}));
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
  /** 按 SillyTavern 的顺序跑一次生成：开始 → 注入 → 写回复 → 收到 → 结束。 */
  env.generate = async (type, apply, receivedType = type) => {
    await env.emit('GENERATION_STARTED', type, {}, false);
    await env.emit('GENERATION_AFTER_COMMANDS', type, {}, false);
    const messageId = apply();
    await env.emit('MESSAGE_RECEIVED', messageId, receivedType);
    await env.emit('GENERATION_ENDED', messageId);
  };
  return env;
}

/** 已结算过的 AI 楼层：数据与登记都与正文一致。 */
function settledFloor(message, data) {
  const blocks = [...message.matchAll(/<gvu:aaa>[\s\S]*?<\/gvu:aaa>/g)].map(match => fingerprint(match[0]));
  return {
    role: 'assistant',
    message,
    variables: { aaa: data, gvu: { aaa: { 协议: 1, 待补全: false, 已结算: blocks, 正文指纹: fingerprint(message) } } },
  };
}

const user = text => ({ role: 'user', message: text, variables: {} });
const valueOf = (env, floor, id = 'aaa') => env.chat[floor].variables?.[id]?.x;

test('普通生成：注入当前数据并结算新回复', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.generate('normal', () => env.chat.push({ role: 'assistant', message: `正文${set('aaa', 5)}`, variables: {} }) - 1);
  assert.match(env.injected ?? '', /\/x: 1/);
  assert.equal(valueOf(env, 1), 5);
});

test('非流式续写报告为 appendFinal 时沿用本楼已结算的数据', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  // 续写后正文里的旧块已不在（例如前缀经过了隐藏正则），只有新块
  await env.generate('continue', () => {
    env.chat[1].message = `开头续写${block('aaa', [{ op: 'add', path: '/列表/-', value: '续' }])}`;
    return 1;
  }, 'appendFinal');
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(env.chat[1].variables.aaa.列表, ['续']);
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

test('结算只认本轮注入的 ID，期间重扫到的新 ID 不写入', async () => {
  const env = await setup({ chat: [user('你好')] });
  await env.emit('GENERATION_STARTED', 'normal', {}, false);
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  env.books = { 书: [{ name: '[GVU:bbb:结构]', content: STRUCTURE('bbb') }] };
  await env.emit('CHAT_CHANGED');
  env.chat.push({ role: 'assistant', message: `${set('aaa', 3)}${set('bbb', 4)}`, variables: {} });
  await env.emit('MESSAGE_RECEIVED', 1, 'normal');
  assert.equal(valueOf(env, 1), 3);
  assert.equal(env.chat[1].variables.bbb, undefined);
});

test('提示词预估（dryRun）不会让后续编辑停止核对', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_STARTED', 'normal', {}, true);
  env.chat[1].message = `回复${set('aaa', 8)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 8);
});

test('生成期间的编辑在生成结束后补算', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] }), user('继续')] });
  await env.emit('GENERATION_STARTED', 'normal', {}, false);
  env.chat[1].message = `回复${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 7, '生成期间先不动');
  await env.emit('GENERATION_STOPPED');
  assert.equal(valueOf(env, 1), 9);
});

test('在末楼生成新 swipe 时，父层是紧前一楼', async () => {
  const env = await setup({
    chat: [user('你好'), settledFloor(`甲${set('aaa', 1)}`, { x: 1, 列表: [] }), settledFloor(`乙${set('aaa', 7)}`, { x: 7, 列表: [] }), settledFloor(`丙${set('aaa', 9)}`, { x: 9, 列表: [] })],
  });
  await env.emit('GENERATION_STARTED', 'swipe', {}, false);
  await env.emit('GENERATION_AFTER_COMMANDS', 'swipe', {}, false);
  assert.match(env.injected, /\/x: 7/);
});

test('清除指定 ID：拒绝仍生效的 ID，清除已解绑的 ID 并保存聊天', async () => {
  const floor = settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] });
  floor.variables.zzz = { 旧: 1 };
  floor.variables.gvu.zzz = { 协议: 1 };
  const env = await setup({ chat: [user('你好'), { ...floor, variables: [floor.variables] }] });
  assert.deepEqual(await env.runtime.listStoredIds(), [
    { id: 'aaa', floors: 1, active: true },
    { id: 'zzz', floors: 1, active: false },
  ]);
  await assert.rejects(env.runtime.clearStoredIds(['aaa'], 'chat-1'), /请先解绑/);
  await assert.rejects(env.runtime.clearStoredIds(['zzz'], 'chat-2'), /聊天已切换/);
  assert.equal(await env.runtime.clearStoredIds(['zzz'], 'chat-1'), 1);
  assert.equal(env.chat[1].variables[0].zzz, undefined);
  assert.equal(env.chat[1].variables[0].aaa.x, 7);
  assert.equal(env.saved, 1);
});
