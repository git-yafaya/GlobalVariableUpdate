// 全功能讲解用的假数据：三本 GVU 世界书（旅途手账、旅店账本、营地记录）、一本普通设定书，以及片中的对话。
import assert from 'node:assert/strict';
import { BOOK_NAME, FLOOR2, TRIP_ID, TRIP_INIT } from '../src/lib/sim.js';
import { TRIP_STATUS, entry, gvuPackage } from './demo.js';

export const INN = { id: 'inn', name: '旅店账本' };
export const CAMP = { id: 'camp', name: '营地记录' };
export const LORE_BOOK = '灰石镇见闻';

/** 字段类型齐全的“旅途手账”：比教程多一个开关和一个动态枝。 */
const TRIP = {
  name: BOOK_NAME,
  id: TRIP_ID,
  version: '1.2',
  schema: {
    行程: { 天数: 'int 1..365', 天气: 'enum 晴|多云|雨|雪', 地点: 'str ≤20', 扎营: 'bool' },
    金币: 'int 0..9999',
    背包: 'str[] ≤12',
    同伴: { '*': { 信赖: 'int 0..100', 状态: 'enum 同行|休整|离队' } },
  },
  init: { 行程: { ...TRIP_INIT.行程, 扎营: false }, 金币: TRIP_INIT.金币, 背包: TRIP_INIT.背包, 同伴: { 艾琳: { 信赖: 40, 状态: '同行' } } },
  example: { op: 'replace', path: '/金币', value: 100 },
  status: TRIP_STATUS,
};

export const PACKAGES = [
  gvuPackage(TRIP),
  gvuPackage({
    ...INN,
    version: '1.0',
    schema: { 住处: 'str ≤20', 房费: 'int 0..999', 入住天数: 'int 0..99' },
    init: { 住处: '无', 房费: 0, 入住天数: 0 },
    example: { op: 'replace', path: '/房费', value: 20 },
    status: { columns: '1.4fr 1fr 1fr', cells: { lodging: ['住处', 'data.住处'], fee: ['房费', "data.房费 + ' 金币'"], nights: ['入住', "data.入住天数 + ' 天'"] } },
  }),
  gvuPackage({
    ...CAMP,
    version: '0.9',
    schema: { 篝火: 'enum 熄灭|燃烧', 守夜: 'str ≤20' },
    init: { 篝火: '熄灭', 守夜: '艾琳' },
    example: { op: 'replace', path: '/篝火', value: '燃烧' },
  }),
];

/** 普通设定书：没有变量，用来演示条目开关和分类。 */
export const LORE = {
  entries: Object.fromEntries(
    [
      ['灰石镇', '山口南面的集镇，商队在此补给。', { key: ['灰石镇', '集镇'] }],
      ['铁匠铺', '镇东的铺子，磨刀四十枚金币。', { key: ['铁匠', '磨刀'] }],
      ['北方山口', '通往王都的必经之路，入冬后封山。', { key: ['山口', '王都'] }],
      ['驿站掌柜', '姓周，消息灵通，不赊账。', { key: ['掌柜', '驿站'] }],
      ['巡山人老周', '熟悉山路，偶尔替旅人带路。', { key: ['老周', '巡山'] }],
      ['旅途文风', '描写以见闻为主，少用形容词。', { constant: true }],
    ].map(([comment, content, extra], uid) => [uid, entry(uid, comment, content, extra)]),
  ),
};

export const USER_NIGHT = '天快黑了，找个地方住下吧。';
const SPENT = 20;

/** 住进驿站：正文里带着字面的 \n，由“整理回复排版”换成换行；旅店账本里有一条结构之外的写入，会被撤销。 */
export const NIGHT = {
  text: '*艾琳在驿站柜台数出二十枚金币，要了两间房。*\\n“先歇一晚，明早再翻山口。”',
  trip: [
    { op: 'replace', path: '/行程/地点', value: '灰石驿站' },
    { op: 'replace', path: '/金币', value: FLOOR2.金币 - SPENT },
    { op: 'replace', path: '/同伴/艾琳/信赖', value: 45 },
  ],
  inn: [
    { op: 'replace', path: '/住处', value: '灰石驿站' },
    { op: 'replace', path: '/房费', value: SPENT },
    { op: 'replace', path: '/入住天数', value: 1 },
    { op: 'replace', path: '/房号', value: '上房' },
  ],
  gold: FLOOR2.金币 - SPENT,
};
assert.ok(NIGHT.text.includes('二十枚'), '正文里的花费与补丁不一致');

/** 另一条候选回复：露营，不花钱。 */
export const CAMPING = {
  text: '*艾琳望了望天色，带你到河边生起篝火，一枚金币也没花。*\n“省下的钱，明早买顿热汤。”',
  trip: [
    { op: 'replace', path: '/行程/地点', value: '河边' },
    { op: 'replace', path: '/行程/扎营', value: true },
  ],
  inn: [],
  gold: FLOOR2.金币,
};

export const USER_SMITH = '雨小了，去铁匠铺看看。';
const SMITH_COST = 40;
const SMITH_PATCH = [
  { op: 'replace', path: '/行程/地点', value: '铁匠铺' },
  { op: 'replace', path: '/金币', value: NIGHT.gold - SMITH_COST },
];

/** 独立模型解析：正文里没有更新块。第一次解析漏了磨刀油，重新解析后补上。 */
export const SMITH = {
  text: '*铁匠收下四十枚金币，把短剑磨得发亮，又送了一瓶磨刀油。*\n“一分钱一分货。”艾琳试了试剑锋。',
  first: SMITH_PATCH,
  again: [...SMITH_PATCH, { op: 'add', path: '/背包/-', value: '磨刀油' }],
  gold: NIGHT.gold - SMITH_COST,
};
assert.ok(SMITH.text.includes('四十枚') && SMITH.text.includes('磨刀油'), '正文与补丁不一致');
