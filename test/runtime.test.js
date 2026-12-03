// 运行时测试：用假的酒馆助手全局函数按 SillyTavern 的事件顺序驱动，核对注入、结算和核对楼层。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractBlocks, fingerprint } from '../src/core.js';

const STRUCTURE = id => JSON.stringify({ x: 'int', 列表: 'str[]' });
const INIT = JSON.stringify({ x: 1 });
const entriesOf = id => [
  { name: `[GSchema_${id}] 结构`, content: STRUCTURE(id) },
  { name: `[GInitVar_${id}] 初始变量`, content: INIT },
];
const block = (id, operations) => `<GlobalUpdateVariable_${id}><GVUJSONPatch>${JSON.stringify(operations)}</GVUJSONPatch></GlobalUpdateVariable_${id}>`;
const set = (id, value) => block(id, [{ op: 'replace', path: '/x', value }]);
const push = (id, value) => block(id, [{ op: 'add', path: '/列表/-', value }]);
// 模板正则：在提示词中隐藏全部更新块
const hideBlocks = text => text.replace(/<GlobalUpdateVariable_([a-z0-9_]+)>[\s\S]*?<\/GlobalUpdateVariable_\1>/g, '');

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
    books: { 书: ids.flatMap(entriesOf) },
    failingBooks: new Set(),
    chatId: 'chat-1',
    avatar: 'a.png',
    saved: 0,
    // saveFails 为真时保存不落盘
    saveFails: false,
    serverChats: {},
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
      if (!env.saveFails) env.serverChats[env.avatar] = structuredClone(env.chat);
    },
    ...(regex ? { getRegexedString: regex } : {}),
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
      return { ok: true, json: async () => [{ header: true }, ...chat] };
    },
    toastr: { warning() {}, info() {}, error() {} },
    // 酒馆助手自带的 YAML 与宏展开；测试中 JSON 足够，宏只替换 {{user}}
    YAML: { parse: JSON.parse },
    substitudeMacros: text => text.replaceAll('{{user}}', '小白'),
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
    // 酒馆助手改写当前回复的正文；占位符补在末尾
    setChatMessages: async updates => {
      for (const { message_id, message } of updates) env.chat[message_id].message = message;
    },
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
  env.generate = async (type, apply, { receivedType = type, streaming = false, setup: before } = {}) => {
    before?.();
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
    variables: { [id]: data, gvu: { [id]: { 协议: 1, 已结算: prints, 正文指纹: fingerprint(message) } } },
  };
}

const user = text => ({ role: 'user', message: text, variables: {} });
const ai = text => ({ role: 'assistant', message: text, variables: {} });
const valueOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.x;
const listOf = (env, floor, id = 'aaa') => variablesOf(env.chat[floor])?.[id]?.列表;

test('普通生成：用户楼在生成开始之后插入，结算新回复', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(`正文${set('aaa', 8)}`)) - 1;
  });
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

test('续写前缀开头的空白被宿主修剪：仍能定位新写部分，原样重写的旧块算一次新动作', async () => {
  const first = `<plan>计划</plan>\n\n签到了${push('aaa', '签到')}`;
  const hidePlanAndBlocks = text => hideBlocks(text).replace(/<plan>[\s\S]*?<\/plan>/g, '');
  const env = await setup({ chat: [user('你好'), settledFloor(first, { x: 1, 列表: ['签到'] })], regex: hidePlanAndBlocks });
  const warnings = [];
  globalThis.toastr.warning = message => warnings.push(message);
  await env.generate('continue', () => {
    // 前缀是“\n\n签到了”，SillyTavern 修剪后写回的正文从“签到了”开始
    env.chat[1].message = `签到了${push('aaa', '签到')}`;
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['签到', '签到']);
  assert.deepEqual(warnings.filter(text => text.includes('无法确定新写部分')), []);
});

test('续写后 MVU 才在末尾补上自己的占位符（不发编辑事件）：再次续写仍在本楼数据上结算', async () => {
  const env = await setup({
    chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), user('继续'), settledFloor(`后${push('aaa', 'b')}`, { x: 1, 列表: ['a', 'b'] })],
  });
  env.chat[3].message += '\n\n<StatusPlaceHolderImpl/>';
  await env.generate('continue', () => {
    env.chat[3].message = `${env.chat[3].message.replace('\n\n<StatusPlaceHolderImpl/>', '')}接着写。`;
    return 3;
  });
  assert.deepEqual(listOf(env, 3), ['a', 'b'], '没有从上一楼重算');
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
  assert.deepEqual(variablesOf(env.chat[1]).bbb, { x: 1, 列表: [] }, '正文中没有 bbb 的块，不重算；聊天里还没有 bbb 的数据，按初始变量写入');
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
  env.books = { 书: entriesOf('bbb') };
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

test('续写刷新生成时间后，仍在续写前的数据上结算（隐藏旧块、续文只写正文）', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor], regex: hideBlocks });
  await env.generate('continue', () => {
    floor.send_date = 't2';
    floor.message = '开头，接着写。';
    return 2;
  });
  assert.equal(valueOf(env, 2), 7);
  floor.message = '开头，接着写！';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 7, '之后改标点不回退到父层');
});

test('续写时原回复只有被隐藏的块：前缀为空，同样的块再写一次仍算新动作', async () => {
  const first = push('aaa', '签到');
  const env = await setup({ chat: [user('你好'), settledFloor(first, { x: 1, 列表: ['签到'] })], regex: hideBlocks });
  await env.generate('continue', () => {
    env.chat[1].message = push('aaa', '签到');
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['签到', '签到']);
});

test('续写只隐藏部分旧块：之后修改新块时从基线重算，保留旧块的效果', async () => {
  const hideFirst = text => text.replace(/<GlobalUpdateVariable_aaa>[\s\S]*?甲[\s\S]*?<\/GlobalUpdateVariable_aaa>/, '');
  const text = `${push('aaa', '甲')}${push('aaa', '乙')}`;
  const env = await setup({ chat: [user('你好'), settledFloor(text, { x: 1, 列表: ['甲', '乙'] })], regex: hideFirst });
  await env.generate('continue', () => {
    env.chat[1].message = `${push('aaa', '乙')}${push('aaa', '丙')}`;
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['甲', '乙', '丙']);
  env.chat[1].message = `${push('aaa', '乙')}${push('aaa', '丁')}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.deepEqual(listOf(env, 1), ['甲', '乙', '丁']);
});

test('删除前面的候选后，从错位的槽位找回当前候选自己的记录', async () => {
  const texts = [`甲${set('aaa', 3)}`, `乙${set('aaa', 8)}`];
  const floor = swipedFloor(texts, [3, 8], 1);
  // 乙的隐藏历史：数据与正文结算结果不同
  floor.variables[1].aaa.x = 9;
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  // SillyTavern 删除甲：正文左移，酒馆助手没有移动变量
  floor.swipes.splice(0, 1);
  floor.swipe_id = 0;
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 2, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 2), 9);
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
  const pending = env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  env.chat = [user('别处')];
  env.avatar = 'b.png';
  await pending;
  env.chat.push(ai(set('aaa', 4)));
  await env.emit('MESSAGE_RECEIVED', 1, 'normal');
  assert.equal(variablesOf(env.chat[1]).aaa, undefined);
});

test('本轮未注入的 ID，之后编辑该楼也不补算', async () => {
  const foreign = { role: 'assistant', message: '回复', variables: { aaa: { 其他扩展: true } } };
  const env = await setup({ chat: [user('你好'), foreign] });
  await env.generate('normal', () => {
    env.chat.push(user('继续'));
    return env.chat.push(ai(set('aaa', 9))) - 1;
  });
  env.chat[3].message = `改过${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 3);
  assert.equal(variablesOf(env.chat[3]).aaa, undefined);
});

test('编辑时按块的顺序和解析结果核对：交换顺序、包进嵌套都会重算', async () => {
  const text = `${set('aaa', 1)}${set('aaa', 2)}`;
  const env = await setup({ chat: [user('你好'), settledFloor(text, { x: 2, 列表: [] })] });
  env.chat[1].message = `${set('aaa', 2)}${set('aaa', 1)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 1);
  env.chat[1].message = `<GlobalUpdateVariable_aaa>${set('aaa', 2)}</GlobalUpdateVariable_aaa>`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 1, '嵌套的块不生效，回到父层默认值');
});

test('流式续写出错、没有收到回复时，生成期间的改动仍在结束后核对', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`开头${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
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

test('三个候选中删去最前一个：当前候选找回自己的记录，被挤出的候选记录寄存起来，切过去仍能找回', async () => {
  const texts = [`甲${set('aaa', 1)}`, `乙${set('aaa', 2)}`, `丙${set('aaa', 3)}`];
  const floor = swipedFloor(texts, [5, 8, 9], 2);
  const env = await setup({ chat: [user('你好'), floor] });
  floor.swipes.splice(0, 1);
  floor.swipe_id = 1;
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 0, newSwipeId: 1 });
  assert.equal(valueOf(env, 1), 9);
  floor.swipe_id = 0;
  floor.message = floor.swipes[0];
  await env.emit('MESSAGE_SWIPED', 1);
  assert.equal(valueOf(env, 1), 8);
});

test('流式续写出错、没有任何事件改动正文：结束时按快照结算，下一次续写不丢续写前的数据', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor], regex: hideBlocks });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  floor.message = '开头，写到一半';
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  assert.equal(valueOf(env, 2), 7);
  await env.generate('continue', () => {
    floor.message = '开头，写到一半，接着写完。';
    return 2;
  });
  assert.equal(valueOf(env, 2), 7);
});

test('续写期间删去前面的候选：快照随序号前移，仍在续写前的数据上结算', async () => {
  const floor = swipedFloor([`甲${set('aaa', 1)}`, `乙${set('aaa', 2)}`], [3, 8], 1);
  const env = await setup({ chat: [user('你好'), floor] });
  await env.generate('continue', async () => {
    floor.swipes.splice(0, 1);
    floor.variables.splice(0, 0);
    floor.swipe_id = 0;
    await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 1, swipeId: 0, newSwipeId: 0 });
    floor.message = `乙${set('aaa', 2)}接着写。`;
    return 1;
  });
  assert.equal(valueOf(env, 1), 8);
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

test('删去部分基线块时，仍在正文中的基线块不再执行', async () => {
  const hideH = text => text.replace(/<GlobalUpdateVariable_aaa>[^]*?"H"[^]*?<\/GlobalUpdateVariable_aaa>/, '');
  const env = await setup({ chat: [user('你好'), settledFloor(`${push('aaa', 'H')}${push('aaa', 'A')}${push('aaa', 'B')}`, { x: 1, 列表: ['H', 'A', 'B'] })], regex: hideH });
  await env.generate('continue', () => {
    env.chat[1].message = `${push('aaa', 'A')}${push('aaa', 'B')}接着写。`;
    return 1;
  });
  assert.deepEqual(listOf(env, 1), ['H', 'A', 'B']);
  env.chat[1].message = `${push('aaa', 'B')}接着写。`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.deepEqual(listOf(env, 1), ['H', 'A', 'B']);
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

test('基线块按顺序对齐：开头插入与末尾相同的新块，只执行新块', async () => {
  const hideH = text => text.replace(/<GlobalUpdateVariable_aaa>[^]*?"H"[^]*?<\/GlobalUpdateVariable_aaa>/, '');
  const visible = `${push('aaa', 'A')}${push('aaa', 'B')}${push('aaa', 'C')}`;
  const env = await setup({ chat: [user('你好'), settledFloor(`${push('aaa', 'H')}${visible}`, { x: 1, 列表: ['H', 'A', 'B', 'C'] })], regex: hideH });
  await env.generate('continue', () => {
    env.chat[1].message = `${visible}接着写。`;
    return 1;
  });
  env.chat[1].message = `${push('aaa', 'C')}${visible}接着写。`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.deepEqual(listOf(env, 1), ['H', 'A', 'B', 'C', 'C']);
});

test('流式续写出错后用户改了正文：之后另一次生成结束时不再用旧快照', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor], });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  floor.message = `开头${set('aaa', 7)}写到一半`;
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  floor.message = '开头，写到一半';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 1);
  // 代写用户消息不准备新的一轮，只发结束事件
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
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

test('生成期间先后编辑同一楼号上的两条消息：两条都在结束后核对', async () => {
  const x = settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] });
  const env = await setup({ chat: [user('你好'), x] });
  env.dataset.generating = 'true';
  x.message = `甲${set('aaa', 8)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  const y = settledFloor(`乙${set('aaa', 2)}`, { x: 2, 列表: [] });
  env.chat.splice(1, 0, y);
  y.message = `乙${set('aaa', 3)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 1), 3);
  assert.equal(valueOf(env, 2), 8);
});

test('准备注入结束、宿主还没上锁时，编辑延后、清除被拒', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`甲${set('aaa', 7)}`, { x: 7, 列表: [] })] });
  await env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
  env.chat[1].message = `甲${set('aaa', 8)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 7);
  env.books = { 书: [] };
  await assert.rejects(env.runtime.clearStoredIds(['aaa'], env.runtime.currentChatKey()), /正在生成/);
  await env.emit('GENERATION_ENDED', 2);
  assert.equal(valueOf(env, 1), 8);
});

test('续写没有任何输出（请求失败）：只发结束事件时不多算被隐藏的旧动作', async () => {
  const floor = swipedFloor([`开头${push('aaa', '签到')}`], [1]);
  floor.variables[0].aaa.列表 = ['签到'];
  const env = await setup({ chat: [user('你好'), floor], regex: hideBlocks });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  await env.emit('GENERATION_ENDED', 2);
  delete env.dataset.generating;
  assert.deepEqual(listOf(env, 1), ['签到']);
});

test('手动停止流式续写：结束、停止之后收到的最终正文仍按续写前的快照结算', async () => {
  const floor = swipedFloor([`开头${push('aaa', 'H')}`], [1]);
  floor.variables[0].aaa.列表 = ['H'];
  const env = await setup({ chat: [user('你好'), floor], regex: hideBlocks });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  floor.message = '开头，写到一半';
  await env.emit('GENERATION_ENDED', 2);
  await env.emit('GENERATION_STOPPED', 2);
  delete env.dataset.generating;
  floor.message = `开头，写到一半${push('aaa', 'Y')}`;
  await env.emit('MESSAGE_RECEIVED', 1, 'continue');
  assert.deepEqual(listOf(env, 1), ['H', 'Y']);
});

test('删除候选后，正文不同、没有记录的候选不继承已删除候选的数据', async () => {
  const deleted = settledFloor('甲', { x: 7, 列表: [] });
  const floor = { role: 'assistant', message: '甲', swipes: ['甲', '乙'], swipe_id: 0, variables: [deleted.variables, {}] };
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  floor.swipes.splice(0, 1);
  floor.message = floor.mes = '乙';
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 2, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 2), 1);
});

test('生成期间改了候选的标点又切走：之后切回时仍沿用它自己的数据（含基线）', async () => {
  const a = settledFloor('甲', { x: 7, 列表: [] });
  Object.assign(a.variables.gvu.aaa, { 基线: { x: 7, 列表: [] }, 基线块: [] });
  const floor = { role: 'assistant', message: '甲', swipes: ['甲', '乙'], swipe_id: 0, variables: [a.variables, settledFloor('乙', { x: 1, 列表: [] }).variables] };
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  floor.message = floor.swipes[0] = '甲。';
  await env.emit('MESSAGE_UPDATED', 2);
  floor.swipe_id = 1;
  floor.message = floor.swipes[1];
  await env.emit('MESSAGE_SWIPED', 2);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  floor.swipe_id = 0;
  floor.message = floor.swipes[0];
  await env.emit('MESSAGE_SWIPED', 2);
  assert.equal(valueOf(env, 2), 7);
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
  // 旧候选的值含正文看不出的历史（与按正文重算的 8 不同）
  const floor = swipedFloor([`甲${set('aaa', 8)}`], [5]);
  const env = await setup({ chat: [user('你好'), floor] });
  await env.generate('swipe', () => {
    floor.swipes.push(`乙${set('aaa', 2)}`);
    floor.swipe_id = 0;
    floor.message = floor.swipes[0];
    return 1;
  }, { setup: () => { floor.swipe_id = 1; } });
  assert.equal(valueOf(env, 1), 5);
});

test('换聊天后扫描世界书期间的编辑：扫描完成后补核对', async () => {
  const env = await setup({ chat: [user('你好'), settledFloor(`甲${set('aaa', 3)}`, { x: 3, 列表: [] }), user('继续'), ai('末楼')] });
  let release;
  const original = globalThis.getWorldbook;
  globalThis.getWorldbook = name => new Promise(resolve => (release = () => resolve(env.books[name])));
  env.chatId = 'chat-2';
  const changed = env.emit('CHAT_CHANGED');
  env.chat[1].message = `甲${set('aaa', 9)}`;
  await env.emit('MESSAGE_UPDATED', 1);
  assert.equal(valueOf(env, 1), 3);
  release();
  await changed;
  globalThis.getWorldbook = original;
  assert.equal(valueOf(env, 1), 9);
});

test('取消编辑（正文没变）不算编辑：删除候选后，另一个候选不因此继承已删除候选的数据', async () => {
  const a = settledFloor('甲', { x: 7, 列表: [] });
  Object.assign(a.variables.gvu.aaa, { 基线: { x: 7, 列表: [] }, 基线块: [] });
  const floor = { role: 'assistant', message: '乙', mes: '乙', swipes: ['甲', '乙'], swipe_id: 1, variables: [a.variables, {}] };
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  await env.emit('MESSAGE_UPDATED', 2);
  floor.swipe_id = 0;
  floor.message = floor.mes = '甲';
  await env.emit('MESSAGE_SWIPED', 2);
  assert.equal(valueOf(env, 2), 7);
  floor.swipes.splice(0, 1);
  floor.message = floor.mes = '乙';
  await env.emit('MESSAGE_SWIPE_DELETED', { messageId: 2, swipeId: 0, newSwipeId: 0 });
  assert.equal(valueOf(env, 2), 1);
});

test('续写没有输出后用户删了块：之后另一次生成的结束事件不再用旧快照写回', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  floor.message = '开头';
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 1);
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
});

test('非流式续写期间用户删了块、随后请求失败：按编辑核对，之后的结束事件也不写回旧值', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  floor.message = '开头';
  await env.emit('MESSAGE_UPDATED', 2);
  delete env.dataset.generating;
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
  await env.emit('GENERATION_ENDED', 3);
  assert.equal(valueOf(env, 2), 1);
});

test('并行 quiet 生成在主生成准备注入期间结束：不作废主生成', async () => {
  const env = await setup({ chat: [user('你好')] });
  let release;
  const original = globalThis.getWorldbook;
  globalThis.getWorldbook = name => new Promise(resolve => (release = () => resolve(env.books[name])));
  env.dataset.generating = 'true';
  const preparing = env.emit('GENERATION_AFTER_COMMANDS', 'normal', {}, false);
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

test('删除错位后对当前候选取消编辑：仍找回它自己在别的槽位上的记录', async () => {
  // 删去最前的候选后，酒馆助手没有移动变量：槽 0 仍是已删除候选的记录
  const floor = swipedFloor([`甲${set('aaa', 2)}`, `乙${set('aaa', 3)}`], [7, 8]);
  floor.swipes.splice(0, 1);
  floor.message = floor.mes = floor.swipes[0];
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor] });
  await env.emit('MESSAGE_UPDATED', 2);
  assert.equal(valueOf(env, 2), 8);
});

test('流式续写出字前取消编辑、随后断流：仍按续写前的快照结算', async () => {
  const floor = swipedFloor([`开头${set('aaa', 7)}`], [7]);
  const env = await setup({ chat: [user('你好'), settledFloor(`前${set('aaa', 1)}`, { x: 1, 列表: [] }), floor], regex: hideBlocks });
  env.dataset.generating = 'true';
  await env.emit('GENERATION_AFTER_COMMANDS', 'continue', {}, false);
  await env.emit('MESSAGE_UPDATED', 2);
  floor.message = '开头，接着写的正文';
  await env.emit('GENERATION_ENDED', 3);
  delete env.dataset.generating;
  assert.equal(valueOf(env, 2), 7);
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
  assert.equal(variablesOf(env.chat[4]).aaa, undefined, '聊天里已有数据时不再按初始变量写入');
});

test('发送前挂载的书在生成前写入；原地生成时写在目标的上一楼', async () => {
  const env = await setup({ ids: [], chat: [user('你好'), ai('回复')] });
  env.books = { 书: entriesOf('aaa') };
  await env.emit('GENERATION_AFTER_COMMANDS', 'swipe', {}, false);
  assert.equal(valueOf(env, 0), 1, '写在被重新生成的楼层之前');
  assert.equal(variablesOf(env.chat[1]).gvu.aaa.正文指纹, undefined, '新候选只放上一版数据，不算已结算');
});

// 酒馆中每个楼层的变量按回复候选存为数组
const slotted = floor => ({ ...floor, variables: [floor.variables], swipe_id: 0 });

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
    assert.equal(last.variables[1].gvu.aaa.正文指纹, undefined, '复制来的登记已换掉');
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
  globalThis.toastr.warning = message => warnings.push(message);
  env.books = { 书: [{ name: '[GSchema_bad] 结构', content: '{' }] };
  await env.runtime.reloadInitialData();
  await env.runtime.reloadInitialData();
  assert.equal(warnings.length, 2);
  await env.emit('CHAT_CHANGED');
  assert.equal(warnings.length, 2, '自动扫描不再重复提示');
});

test('状态栏占位符：结算后补在回复末尾，续写后挪回末尾，发送前从提示词中去掉', async () => {
  const placeholder = '\n\n<GlobalStatusPlaceHolderImpl_aaa/>';
  const env = await setup({ chat: [user('你好'), settledFloor(`回复${set('aaa', 7)}`, { x: 7, 列表: [] })] });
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

test('打开聊天时初始化开场白楼层，同时补上状态栏占位符', async () => {
  const env = await setup({ chat: [ai('开场白')] });
  assert.equal(valueOf(env, 0), 1);
  assert.equal(env.chat[0].message, '开场白\n\n<GlobalStatusPlaceHolderImpl_aaa/>');
});

test('作者配了对模型隐藏占位符的正则：续写写回的正文不含占位符，结算后补回末尾', async () => {
  const placeholder = '\n\n<GlobalStatusPlaceHolderImpl_aaa/>';
  const hidePlaceholder = text => text.replace(/<GlobalStatusPlaceHolderImpl_aaa\/>/g, '');
  const original = `开头${set('aaa', 7)}`;
  const env = await setup({ chat: [user('你好'), settledFloor(`${original}${placeholder}`, { x: 7, 列表: [] })], regex: hidePlaceholder });
  await env.generate('continue', () => {
    // SillyTavern 写回的是经过“仅提示词”正则处理的前缀加续文
    env.chat[1].message = `${hidePlaceholder(env.chat[1].message)}续写${push('aaa', '续')}`;
    return 1;
  });
  assert.equal(env.chat[1].message, `${original}\n\n续写${push('aaa', '续')}${placeholder}`);
  assert.equal(valueOf(env, 1), 7);
  assert.deepEqual(listOf(env, 1), ['续']);
});
