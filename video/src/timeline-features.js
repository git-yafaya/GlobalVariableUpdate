// 全功能讲解的时间表：按章排镜头，每个镜头写明点什么、放什么、圈什么；拍号都是镜头内的相对拍。
// 机位不逐个手写：每个镜头取它要点击和高亮的全部目标，自动算出能装下它们的中心和缩放。
import capture from './capture/features.json' with { type: 'json' };
import { H, lay, startOf } from './timeline.js';
import { targetRect } from './lib/screen.js';

/** 各章的名称和一句说明，章节卡和片尾清单都用它。 */
export const CHAPTERS = [
  { name: '自动更新', text: '回复结束，变量和状态栏随即更新' },
  { name: '变量', text: '查看、修改和维护每个 ID 的数据' },
  { name: '世界书', text: '按条目或分类启用和停用' },
  { name: 'GVU 包', text: '导入别人的作品，打包自己的作品' },
  { name: '模型解析', text: '正文模型只写剧情，变量由另一个模型更新' },
  { name: '设置', text: '外观、排版和按钮' },
  { name: '结构', text: '供作者使用：在面板里改结构和初始变量' },
  { name: '调试', text: '变量没有更新时，在这里查原因' },
  { name: '手机端', text: '全屏显示，页签在底部' },
];
export const PHONES = ['phone-data', 'phone-books', 'phone-settings'];

const CARD_BEATS = 4;
const card = chapter => ({ id: `card${chapter}`, beats: CARD_BEATS, card: true });

/**
 * 镜头：taps 为 {截图编号: 拍}，shows 为不经点击就变化的画面，plays 为 [起拍, 止拍, 编号, 类别]，rings 为 [起拍, 止拍, 目标]。
 * cuts 把镜头分成几段机位，写后面各段开始的拍；要点的目标一上一下时用它，免得镜头拉得太远。
 */
const shots = lay([
  { id: 'intro', beats: 8, shows: { home: 0 } },

  card(1),
  { id: 'send', chapter: 1, beats: 16, caption: ['更新变量', '照常聊天，回复结束后变量和状态栏随即更新'], cuts: [2], taps: { send: 1 }, plays: [[3, 9, 'reply', 'stream']], shows: { status: 10 }, rings: [[11, 15, 'status']] },
  { id: 'multi', chapter: 1, beats: 8, caption: ['多本并行', '每本世界书只写自己的变量，不影响角色卡自带的 MVU'], rings: [[1, 4, 'status'], [4, 7, 'innStatus']] },
  { id: 'tidy', chapter: 1, beats: 8, caption: ['整理排版', '回复里字面的「\\n」自动转为换行，注释和标签单独成行'], rings: [[1, 7, 'text']] },
  { id: 'reject', chapter: 1, beats: 8, caption: ['写入检查', '不在结构中的写入会被撤销，并提示原因'], rings: [[1, 7, 'rejected']] },
  { id: 'swipe', chapter: 1, beats: 20, caption: ['随楼层回退', '切换或删除回复后，变量按正文重新计算'], taps: { swipeTo2: 1, swipeTo1: 14 }, plays: [[2, 8, 'reply2', 'stream']], shows: { status2: 9 }, rings: [[10, 13, 'status2.gold'], [16, 19, 'status.gold']] },

  card(2),
  { id: 'view', chapter: 2, beats: 16, caption: ['查看变量', '每个 ID 各占一项，显示最新一楼的数据'], cuts: [3], taps: { panelOpen: 1, toInn: 5, toTrip: 8 }, rings: [[3, 5, 'ids'], [9, 11, 'floor'], [11, 15, 'tree']] },
  { id: 'edit', chapter: 2, beats: 14, caption: ['按类型编辑', '数字、选项和开关各有合适的控件，不必手写数据'], taps: { editMode: 1, dayPlus: 4, rain: 7, campOn: 10 } },
  { id: 'list', chapter: 2, beats: 20, caption: ['增减条目', '为列表添加物品，为「同伴」这类分组新建成员'], taps: { bagFocus: 1, memberAdd: 8 }, plays: [[2, 4, 'bagType', 'typing'], [10, 12, 'memberType', 'typing']], shows: { bagAdded: 5, memberAdded: 13 }, rings: [[14, 19, 'member']] },
  { id: 'range', chapter: 2, beats: 16, caption: ['范围与还原', '超出范围的数值自动取边界，改错的一项可单独还原'], taps: { goldFocus: 1, goldRevert: 12 }, plays: [[3, 6, 'goldType', 'typing']], shows: { goldClamped: 7 }, rings: [[8, 11, 'gold']] },
  { id: 'save', chapter: 2, beats: 16, caption: ['核对后保存', '先看差异再保存，改动写回最新一楼的更新块'], taps: { diff: 1, save: 8 }, rings: [[3, 7, 'diffs'], [10, 14, 'toast']] },
  { id: 'source', chapter: 2, beats: 10, caption: ['源码视图', '整份数据可用 JSON 或 YAML 直接修改'], taps: { sourceMode: 1, viewMode: 8 }, rings: [[3, 7, 'source']] },
  { id: 'menu', chapter: 2, beats: 14, caption: ['维护', '重新处理最新一楼，补回初始变量，清理旧楼层的数据'], taps: { menuOpen: 1 }, rings: [[3, 5, 'menu.reprocess'], [5, 7, 'menu.replay'], [7, 9, 'menu.reload'], [9, 12, 'menu.clean']] },
  { id: 'replay', chapter: 2, beats: 16, caption: ['重演楼层', '编辑过旧楼层后，从那一楼起按正文重新计算'], cuts: [9], taps: { replay: 1, replayNext: 4, replayOk: 7 }, rings: [[9, 13, 'replayToast']] },
  { id: 'clear', chapter: 2, beats: 14, caption: ['清除数据', '停用世界书后，可清除它留在聊天里的数据'], taps: { toCamp: 1, menuOpen2: 4, clearId: 7, clearOk: 10 } },

  card(3),
  { id: 'entries', chapter: 3, beats: 16, caption: ['条目开关', '列出已开启的全局世界书，条目可逐条启用和停用'], taps: { toBooks: 1, lore: 6, entryOff: 12 }, rings: [[3, 5, 'books'], [8, 11, 'entries']] },
  { id: 'category', chapter: 3, beats: 30, caption: ['条目分类', '把相关条目归为一类，分类随世界书一起分享'], cuts: [21, 24], taps: { newCategory: 1, categoryOk: 6, move0: 9, moveTo0: 11, move1: 13, moveTo1: 15, move2: 17, moveTo2: 19, categorySave: 22 }, plays: [[3, 5, 'categoryType', 'typing']], rings: [[25, 29, 'category']] },
  { id: 'group', chapter: 3, beats: 10, caption: ['整类开关', '一个开关启用或停用整个分类'], taps: { categoryOff: 2 }, rings: [[4, 9, 'category']] },

  card(4),
  { id: 'installed', chapter: 4, beats: 10, caption: ['已安装', '每个包的版本、作者和写入的内容都有记录'], taps: { toPackages: 1 }, rings: [[4, 9, 'card']] },
  { id: 'import', chapter: 4, beats: 26, caption: ['导入', '先选正则位置，遇到同名内容可以改名或覆盖'], taps: { importPick: 1, overwrite: 12, toPreset: 16, importBack: 23 }, shows: { review: 3 }, rings: [[4, 7, 'locs'], [7, 11, 'items']] },
  { id: 'pack', chapter: 4, beats: 28, caption: ['新建包', '选好世界书和正则，导出一个文件即可分享'], cuts: [10, 13, 19], taps: { packNew: 1, pickBook: 4, pickRegex1: 6, pickRegex2: 8, packNext: 11, packExport: 20 }, rings: [[14, 18, 'form'], [22, 27, 'packToast']] },

  card(5),
  { id: 'api', chapter: 5, beats: 20, caption: ['接口', '填写 API 地址、KEY 和模型，留空时使用酒馆的主模型'], taps: { toParse: 1, urlFocus: 4, keyFocus: 7, modelList: 10, modelOpen: 13, modelPick: 15 }, shows: { urlPaste: 5, keyPaste: 8 }, rings: [[17, 19, 'api']] },
  { id: 'parseOn', chapter: 5, beats: 8, caption: ['开启', '适用于更新条例标题含「[gvu_update]」的世界书'], taps: { parseOn: 1 }, rings: [[3, 7, 'parseRow']] },
  { id: 'parseRun', chapter: 5, beats: 28, caption: ['另发请求', '回复显示后自动请求另一个模型，变量随后更新'], cuts: [2], taps: { panelClose3: 1, askFocus: 3, ask: 8 }, plays: [[4, 6, 'askType', 'typing'], [10, 15, 'reply3', 'stream']], shows: { parsing: 17, status3: 21 }, rings: [[18, 20, 'parsingToast'], [22, 27, 'status3']] },
  { id: 'parseRedo', chapter: 5, beats: 24, caption: ['重新解析', '结果有遗漏时，在「维护」菜单中重新请求一次'], cuts: [3, 15], taps: { panelOpen3: 1, toTrip2: 4, menuOpen3: 6, parseAgain: 9, parseAgainOk: 12 }, shows: { parsedAgain: 15 }, rings: [[16, 18, 'parsedToast'], [18, 23, 'bag']] },

  card(6),
  { id: 'themes', chapter: 6, beats: 24, caption: ['主题', '五套自带主题，也可以跟随酒馆的配色'], cuts: [3], taps: { toSettings: 1, 'theme.fir': 5, 'theme.fig': 8, 'theme.olive': 11, 'theme.dawn': 14, 'theme.neon': 17, 'theme.auto': 20 } },
  { id: 'switches', chapter: 6, beats: 22, caption: ['显示与按钮', '开启回复下方的数据，选择整理排版的方式和常用按钮'], taps: { displayOn: 5, buttonOn: 13 }, plays: [[1, 3, 'scrollTidy', 'scroll']], rings: [[7, 11, 'tidy'], [15, 20, 'buttons']] },
  { id: 'tools', chapter: 6, beats: 18, caption: ['更新与作者工具', '检查新版本，按需显示结构页和调试页'], taps: { update: 5, schemaOn: 10, debugOn: 13 }, plays: [[1, 3, 'scrollAbout', 'scroll']] },
  { id: 'result', chapter: 6, beats: 16, caption: ['回到聊天', '常用按钮在输入框上方，数据在回复下方展开'], cuts: [2], taps: { panelClose: 1, dataOpen: 7 }, shows: { dataShown: 8 }, rings: [[3, 6, 'chatButton'], [9, 13, 'data']] },

  card(7),
  { id: 'fields', chapter: 7, beats: 18, caption: ['字段', '点开一项，改名称、类型和取值范围'], cuts: [3], taps: { panelOpen2: 1, toSchema: 4, leafOpen: 9, leafClose: 16 }, rings: [[6, 8, 'structure'], [11, 15, 'leafEdit']] },
  { id: 'add', chapter: 7, beats: 16, caption: ['添加字段', '可添加叶、枝和动态枝，动态枝的成员随剧情增减'], taps: { addOpen: 1, addLeaf: 7 }, plays: [[9, 11, 'leafType', 'typing']], shows: { leafNamed: 12 }, rings: [[3, 6, 'addMenu']] },
  { id: 'init', chapter: 7, beats: 22, caption: ['初始变量与源码', '填写开局数据，也可切到源码编辑，保存后写回世界书'], cuts: [17], taps: { initView: 1, schemaSource: 8, schemaSave: 15 }, rings: [[3, 7, 'initTree'], [10, 14, 'schemaText'], [18, 21, 'schemaToast']] },
  { id: 'more', chapter: 7, beats: 12, caption: ['复用结构', '另存为新 ID，从其他世界书读入，或用 JSON 交换'], taps: { moreOpen: 1, moreClose: 10 }, rings: [[3, 9, 'more']] },

  card(8),
  { id: 'debug', chapter: 8, beats: 16, caption: ['调试', '列出版本、已挂载的 ID 和最新一楼每条写入的结果'], taps: { toDebug: 1 }, rings: [[3, 6, 'env'], [6, 10, 'mounted'], [10, 15, 'blocks']] },
  { id: 'report', chapter: 8, beats: 12, caption: ['复制报告', '反馈问题时，把整份报告发给作者'], cuts: [2, 9], taps: { report: 1, panelClose2: 10 }, rings: [[4, 8, 'reportToast']] },

  card(9),
  { id: 'phone', chapter: 9, beats: 16, caption: ['手机端', '各页功能与电脑端一致，按钮和输入框便于触摸'] },

  { id: 'outro', beats: 20 },
]);
const T = startOf(shots);
const BEATS = shots.at(-1).to;
const at = {
  titleIn: 1,
  titleOut: 7,
  cards: CHAPTERS.map((_, index) => T[`card${index + 1}`]),
  phones: [T.phone, T.phone + 1, T.phone + 2],
  phonesOut: T.outro + 1,
  checklistIn: T.outro + 1,
  checklist: CHAPTERS.map((_, index) => T.outro + 3 + index),
  finale: T.outro + 12,
};

/** 各镜头的相对拍换成全片的拍。 */
const collect = pick => shots.flatMap(shot => pick(shot).map(([from, ...rest]) => [shot.from + from, ...rest]));
const taps = collect(({ taps = {} }) => Object.entries(taps).map(([id, beat]) => [beat, id]));
const shows = collect(({ shows = {} }) => Object.entries(shows).map(([id, beat]) => [beat, id]));
const spans = key => shots.flatMap(shot => (shot[key] ?? []).map(([from, to, ...rest]) => [shot.from + from, shot.from + to, ...rest]));
const plays = spans('plays');
const rings = spans('rings');

// ───────── 机位 ─────────

const WINDOW = { x: 160, y: 40, bar: 36, w: 1600, h: 900 };
const SAFE = { w: 1720, top: 60, bottom: 890 }; // 目标要落在这个范围里，下面留给字幕
const CALM = { side: 620, up: 400, down: 280 }; // 目标离画面中心在这个距离内时，镜头不必移动
const PAPER_BELOW = 110; // 窗口下沿以下最多露出的纸面，字幕压在上面
const ZOOM = { min: 1.12, max: 1.62 };
const TRAVEL_BEATS = 2; // 两处之间最多用这么久移过去
const DRIFT = 1.025; // 同一机位里慢慢推近，画面不发呆

const clamp = (value, low, high) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

/** 一组目标的机位：缩放以装得下为准；从窗口中心出发，只移动到目标进入中间区域为止，镜头才不会来回晃。 */
function frameTargets(names) {
  const rects = names.map(name => targetRect(capture, name));
  const left = WINDOW.x + Math.min(...rects.map(rect => rect.x));
  const right = WINDOW.x + Math.max(...rects.map(rect => rect.x + rect.w));
  const top = WINDOW.y + WINDOW.bar + Math.min(...rects.map(rect => rect.y));
  const bottom = WINDOW.y + WINDOW.bar + Math.max(...rects.map(rect => rect.y + rect.h));
  const zoom = clamp(0.9 * Math.min(SAFE.w / (right - left), (SAFE.bottom - SAFE.top) / (bottom - top)), ZOOM.min, ZOOM.max);
  const x = clamp(WINDOW.x + WINDOW.w / 2, right - CALM.side / zoom, left + CALM.side / zoom);
  const calm = clamp(WINDOW.y + WINDOW.bar + WINDOW.h / 2, bottom - CALM.down / zoom, top + CALM.up / zoom);
  // 少露窗口下方的纸面，但不能让目标落进字幕里
  const y = Math.max(Math.min(calm, WINDOW.y + WINDOW.bar + WINDOW.h + (PAPER_BELOW - H / 2) / zoom), bottom - (SAFE.bottom - H / 2) / zoom);
  return [x, y, zoom];
}

/** 每段机位：第一个动作前半拍到位，停到该去下一处时才离开。 */
function buildCamera() {
  const holds = shots.flatMap(shot => {
    const events = [
      ...Object.entries(shot.taps ?? {}).map(([id, beat]) => ({ from: beat, to: beat, id })),
      ...(shot.rings ?? []).map(([from, to, id]) => ({ from, to, id })),
    ];
    const edges = [0, ...(shot.cuts ?? []), Infinity];
    const parts = edges.slice(0, -1).map((start, index) => events.filter(event => event.from >= start && event.from < edges[index + 1]));
    return parts.filter(part => part.length > 0).map(part => ({
      frame: frameTargets(part.map(event => event.id)),
      arrive: shot.from + Math.min(...part.map(event => event.from)) - 0.5,
      done: shot.from + Math.max(...part.map(event => event.to)) + 0.25,
    }));
  });
  const keys = holds.flatMap(({ frame: [x, y, zoom], arrive, done }, index) => {
    const next = holds[index + 1]?.arrive ?? T.outro;
    return [[arrive, x, y, zoom], [Math.max(done, next - TRAVEL_BEATS), x, y, zoom * DRIFT]];
  });
  return [[0, 960, 545, 0.9], [7, 960, 540, 0.98], ...keys, [T.outro + 2, 960, 540, 0.96], [BEATS, 960, 540, 0.9]];
}

// ───────── 配乐 ─────────

const VERSE = ['Am9', 'D9', 'Gmaj7', 'Em9'];
const BRIDGE = ['Cmaj7', 'Bm7', 'Am9', 'D9'];
const STYLES = ['groove', 'vibes', 'easy', 'kalimba', 'groove', 'pluck', 'easy', 'groove', 'kalimba'];
/** 每章一种编曲，章节卡那一小节只留和弦。 */
const chapterSections = at.cards.flatMap((from, index) => [
  { from, to: from + CARD_BEATS, style: 'card' },
  { from: from + CARD_BEATS, to: at.cards[index + 1] ?? T.outro, style: STYLES[index] },
]);

export const FEATURES = {
  beats: BEATS,
  shots,
  at,
  taps,
  plays,
  shows,
  rings,
  window: WINDOW,
  camera: buildCamera(),
  music: {
    // G 大调：每章第二轮换成 IV iii ii V
    chords: Array.from({ length: BEATS / 4 }, (_, index) => (index === BEATS / 4 - 1 ? 'Gmaj7' : (index % 16 >= 8 && index % 16 < 12 ? BRIDGE : VERSE)[index % 4])),
    sections: [
      { from: 0, to: at.cards[0], style: 'intro' },
      ...chapterSections,
      { from: T.outro, to: BEATS - 4, style: 'finale' },
      { from: BEATS - 4, to: BEATS, style: 'end' },
    ],
    streams: plays.filter(play => play[3] === 'stream'),
  },
};
