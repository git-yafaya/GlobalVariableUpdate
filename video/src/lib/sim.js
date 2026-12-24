// 片中用的假数据：世界书“旅途手账”（ID trip）的初始变量、各楼补丁和聊天正文。
// 状态栏、面板和更新块里的数都由补丁算出，三处一致；花掉的金币与正文里写的数目一致（test/sim.test.js 断言）。
export const TRIP_ID = 'trip';
export const BOOK_NAME = '旅途手账';
export const CHAR = '艾琳';
export const USER = '旅人';

export const TRIP_INIT = { 行程: { 天数: 1, 天气: '晴', 地点: '溪谷村' }, 金币: 120, 背包: ['干粮', '水壶'] };

/** 按 JSON Patch 的 replace / add 改一份数据，返回新对象。 */
export function applyPatch(data, ops) {
  const next = structuredClone(data);
  for (const op of ops) {
    const keys = op.path.split('/').slice(1);
    const last = keys.pop();
    const parent = keys.reduce((node, key) => node[key], next);
    if (op.op === 'replace') parent[last] = op.value;
    else if (op.op === 'add' && Array.isArray(parent)) parent.splice(last === '-' ? parent.length : Number(last), 0, op.value);
    else if (op.op === 'add') parent[last] = op.value;
    else throw new Error(`不支持的操作：${op.op}`);
  }
  return next;
}

/** 正文里写到的花费，供自检核对。 */
export const SPENT = { reply1: [25, '二十五'], reply2: [40, '四十'], reply4: [25, '二十五'] };

export const REPLY1_PATCH = [
  { op: 'replace', path: '/行程/地点', value: '灰石镇' },
  { op: 'replace', path: '/金币', value: 95 },
  { op: 'add', path: '/背包/-', value: '旧地图' },
];
export const REPLY2_PATCH = [
  { op: 'replace', path: '/行程/地点', value: '灰石镇' },
  { op: 'replace', path: '/金币', value: 80 },
  { op: 'add', path: '/背包/-', value: '磨刀石' },
];
export const REPLY4_PATCH = [
  { op: 'replace', path: '/行程/天气', value: '多云' },
  { op: 'replace', path: '/金币', value: 70 },
  { op: 'add', path: '/背包/-', value: '雨伞' },
];
export const EDITED_GOLD = 200;

/** 各楼结算后的 trip：第 2 楼（两个候选）、宣传片里的第 4 楼。 */
export const FLOOR2 = applyPatch(TRIP_INIT, REPLY1_PATCH);
export const FLOOR2_SWIPE2 = applyPatch(TRIP_INIT, REPLY2_PATCH);
export const FLOOR4 = applyPatch(FLOOR2, REPLY4_PATCH);

/** 角色卡自己的 MVU 数据（宣传片里与 trip 并列展示）。 */
export const MVU_BEFORE = { 好感度: 35 };
export const MVU_AFTER = { 好感度: 38 };

export const GREETING = '*清晨的溪谷村还笼着薄雾。艾琳背好行囊，回头看你。*\n“准备好了就出发吧，旅人。”';
export const USER1 = '出发！先去灰石镇。';
export const REPLY1 = '*两人沿着溪流走了半日，午后到了灰石镇。艾琳在杂货铺数出二十五枚金币，买下一张旧地图。*\n“往北翻过山口就是王都，有它就不会迷路了。”';
export const REPLY2 = '*两人沿着溪流走了半日，午后到了灰石镇。艾琳在铁匠铺花了四十枚金币，挑了一块磨刀石。*\n“先把你的剑磨利，路上用得着。”';
export const USER3 = '再买把伞吧，看着要变天了。';
export const REPLY4 = '*艾琳挑了一把油纸伞，又付出二十五枚金币。*\n“看这云，明天怕是要下雨。”';

/** 面板世界书页里的条目：先是两个分类，再是未分类。off 为片中打开整组之前的状态。 */
export const BOOK_GROUPS = [
  {
    name: '沿途见闻',
    entries: [
      { title: '溪谷村', keys: '溪谷村、村子' },
      { title: '灰石镇', keys: '灰石镇、杂货铺' },
      { title: '王都', keys: '王都、北门' },
    ],
  },
  {
    name: '突发事件',
    off: true,
    entries: [
      { title: '山路塌方', keys: '山口、山路' },
      { title: '夜里的狼群', keys: '露营、过夜' },
    ],
  },
  { name: '未分类', entries: [{ title: '旅途基调', constant: true }] },
];
export const OTHER_BOOK = '四季天气';

/** 模型解析页填写的接口。 */
export const PARSE_API = { url: 'https://api.example.com/v1', key: 'demo-key-0000', model: 'demo-model-mini' };

/** 补丁写成更新块的各行，格式与作者协议一致。 */
export function updateBlock(id, ops) {
  const lines = ops.map((op, index) => {
    const value = typeof op.value === 'string' ? `"${op.value}"` : op.value;
    return `  {"op": "${op.op}", "path": "${op.path}", "value": ${value}}${index < ops.length - 1 ? ',' : ''}`;
  });
  return [`<GlobalUpdateVariable_${id}>`, '<GVUJSONPatch>', '[', ...lines, ']', '</GVUJSONPatch>', `</GlobalUpdateVariable_${id}>`];
}

/**
 * 正文拆段：*旁白* 为斜体灰字，“引号”内为橙字，换行单独成段。
 * 返回 [{kind: 'text' | 'em' | 'q' | 'br', text}]。
 */
export function segments(text) {
  const out = [];
  const pattern = /(\*[^*]+\*|“[^”]*”|\n)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({ kind: 'text', text: text.slice(last, match.index) });
    const token = match[0];
    if (token === '\n') out.push({ kind: 'br', text: '' });
    else if (token.startsWith('*')) out.push({ kind: 'em', text: token.slice(1, -1) });
    else out.push({ kind: 'q', text: token });
    last = match.index + token.length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

/** 可见字数（不计标记符号）。 */
export const visibleLength = text => segments(text).reduce((sum, seg) => sum + seg.text.length, 0);

/** 只保留前 n 个可见字，用于逐字出现。 */
export function cutSegments(segs, n) {
  const out = [];
  let left = n;
  for (const seg of segs) {
    if (left <= 0) break;
    if (seg.kind === 'br') {
      out.push(seg);
      continue;
    }
    out.push({ ...seg, text: seg.text.slice(0, left) });
    left -= seg.text.length;
  }
  return out;
}
