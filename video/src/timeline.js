// 两支视频的时间表：镜头切换、关键动作、机位和配乐段落都按拍写在这里，画面和配乐都从这里取帧号。
// 120 BPM、30 fps 下一拍 15 帧；镜头切换和点击等动作都落在整拍上（test/timeline.test.js 断言）。
export const FPS = 30;
export const BPM = 120;
export const BEAT = (FPS * 60) / BPM;
export const W = 1920;
export const H = 1080;

/** 拍换成帧。 */
export const frameOf = beats => Math.round(beats * BEAT);

/** 按顺序排镜头：给出每个镜头的拍数，算出起止拍。 */
function lay(shots) {
  let start = 0;
  return shots.map(shot => {
    const laid = { ...shot, from: start, to: start + shot.beats };
    start = laid.to;
    return laid;
  });
}
const startOf = shots => Object.fromEntries(shots.map(shot => [shot.id, shot.from]));

// ───────────────────────── 宣传片 ─────────────────────────

const promoShots = lay([
  { id: 'title', beats: 8 },
  { id: 'shelf', beats: 8, caption: ['全局世界书变量', '不属于任何角色卡，也能记住自己的状态'] },
  { id: 'chat', beats: 16, caption: ['楼层变量', '每轮回复自动结算，状态栏跟着更新'] },
  { id: 'roots', beats: 8, caption: ['与 MVU 并存', '各写各的根，互不覆盖'] },
  { id: 'share', beats: 8, caption: ['一本世界书', '每张角色卡的聊天都能用'] },
  { id: 'panel', beats: 10, caption: ['GVU 面板', '查看和修改变量，五套主题随你换'] },
  { id: 'outro', beats: 6 },
]);
const P = startOf(promoShots);

/** 宣传片的世界布局（世界坐标）：各场景摆在一张大纸上，镜头在其间移动。 */
const PROMO_WORLD = {
  title: { x: 960, y: 400 },
  ground: 760,
  cards: { y: 520, xs: [2300, 2700, 3100] },
  chat: { x: 2020, y: 1402, scale: 0.85 },
  roots: { x: 3620, y: 1520 },
  panel: { x: 2200, y: 2690 },
};

export const PROMO = {
  beats: 64,
  shots: promoShots,
  world: PROMO_WORLD,
  at: {
    titleIn: 4,
    titleHops: [6],
    mvuFlash: [P.shelf + 1, P.shelf + 2, P.shelf + 3],
    question: P.shelf + 4,
    bookGlow: P.shelf + 6,
    drop: P.chat,
    streamFrom: P.chat + 1,
    streamTo: P.chat + 7,
    blockFrom: P.chat + 8,
    blockTo: P.chat + 10,
    blockHide: P.chat + 12,
    bagPop: P.chat + 13,
    rootRows: [P.roots, P.roots + 1, P.roots + 2],
    bothWrite: P.roots + 4,
    beams: [P.share + 1, P.share + 2, P.share + 3],
    shareHops: [P.share + 4, P.share + 5, P.share + 6, P.share + 7],
    themes: [
      [P.panel, 'fig'],
      [P.panel + 2, 'fir'],
      [P.panel + 4, 'olive'],
      [P.panel + 6, 'dawn'],
      [P.panel + 8, 'neon'],
    ],
    outro: P.outro,
    finalChord: P.outro + 2,
    waves: [P.outro + 2, P.outro + 3, P.outro + 4],
  },
  // 机位：[拍, 中心 x, 中心 y, 缩放]。样条经过每个关键帧，中途不停顿
  camera: [
    [0, 960, 560, 1.0],
    [6, 1010, 560, 1.03],
    [9, 1750, 600, 0.98],
    [12, 2560, 580, 1.0],
    [15.5, 2700, 600, 1.06],
    [17, 2700, 1800, 1.2],
    [23, 2720, 1810, 1.24],
    [25, 2730, 2000, 1.55],
    [31, 2720, 2005, 1.6],
    [33, 3800, 1720, 1.15],
    [39, 3840, 1720, 1.2],
    [41, 2700, 600, 0.98],
    [47, 2700, 580, 1.03],
    [48, 2700, 1800, 0.55],
    [49.5, 2700, 3040, 1.12],
    [57, 2720, 3050, 1.2],
    [60, 2400, 1750, 0.36],
    [64, 2400, 1750, 0.33],
  ],
  // Clawd 的移动：[拍, x, y, 方式]；方式为 walk（走）、hop（小跳）、jump（大跳），落地都在整拍上
  clawd: [
    [0, -160, 760],
    [4, 960, 760, 'walk'],
    [8, 960, 760],
    [9, 1395, 800, 'hop'],
    [10, 1830, 840, 'hop'],
    [11, 2265, 870, 'hop'],
    [12, 2700, 880, 'hop'],
    [16, 2700, 880],
    [17, 2250, 2150, 'jump'],
    [32, 2250, 2150],
    [33, 3530, 1890, 'jump'],
    [40, 3530, 1890],
    [41, 2700, 1010, 'jump'],
    [48, 2700, 1010],
    [49, 3050, 2690, 'jump'],
  ],
  music: {
    // 每小节一个和弦；最后落在 C
    chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'Em', 'Am', 'F', 'G', 'Em', 'Am', 'F', 'Em', 'G', 'C'],
    sections: [
      { from: 0, to: 8, style: 'intro' },
      { from: 8, to: 16, style: 'build' },
      { from: 16, to: 40, style: 'drop' },
      { from: 40, to: 48, style: 'drop' },
      { from: 48, to: 58, style: 'peak' },
      { from: 58, to: 64, style: 'end' },
    ],
    // 回复逐字出现时琶音响起，停了就收
    streams: [[P.chat + 1, P.chat + 7]],
  },
};

// ───────────────────────── 使用教程 ─────────────────────────

export const STEPS = ['安装脚本', '导入 GVU 包', '挂上世界书', '开始聊天', '查看与修改'];

const tutorialShots = lay([
  { id: 'intro', beats: 12 },
  { id: 'open-lib', beats: 12, step: 1, caption: ['打开脚本库', '在「扩展」里展开酒馆助手，切到「脚本」页'] },
  { id: 'new-script', beats: 18, step: 1, caption: ['新建全局脚本', '点「+ 脚本」，名称随意，内容粘贴安装代码'] },
  { id: 'enable', beats: 18, step: 1, caption: ['启用脚本', '打开开关，输入框上方和魔法棒菜单里都会出现「GVU 面板」'] },
  { id: 'open-panel', beats: 16, step: 2, caption: ['打开面板', '点「GVU 面板」，在「GVU 包」页拖入作者发布的包文件'] },
  { id: 'import', beats: 20, step: 2, caption: ['导入 GVU 包', '正则默认放在全局，点「导入」把世界书和正则一次写好'] },
  { id: 'mount', beats: 16, step: 3, caption: ['挂上世界书', '在「世界书」里把它加入全局世界书，所有聊天都能用'] },
  { id: 'chat', beats: 18, step: 4, caption: ['开始聊天', '照常发消息就行，不用做别的'] },
  { id: 'update', beats: 20, step: 4, caption: ['自动更新', '回复末尾的更新块被隐藏，GVU 结算后状态栏随之刷新'] },
  { id: 'swipe', beats: 18, step: 4, caption: ['随楼层回退', '切换、编辑或删除回复后，变量按正文重新结算'] },
  { id: 'view', beats: 16, step: 5, caption: ['查看变量', '在「变量」页按 ID 查看最新一楼的数据'] },
  { id: 'edit', beats: 22, step: 5, caption: ['修改变量', '切到「编辑」改好后保存，改动写回这一楼的更新块'] },
  { id: 'outro', beats: 18, caption: ['完成', '遇到问题先看常见问题，或在「调试」页复制报告'] },
]);
const T = startOf(tutorialShots);

/** 教程的界面状态切换点（拍）。点击发生在拍上，界面在同一拍变化。 */
const tutorialAt = {
  titleIn: 2,
  titleOut: 10,
  extOpen: T['open-lib'] + 1,
  thOpen: T['open-lib'] + 4,
  scriptTab: T['open-lib'] + 7,
  editorOpen: T['new-script'] + 1,
  nameType: [T['new-script'] + 4, T['new-script'] + 5],
  paste: T['new-script'] + 8,
  editorClose: T['new-script'] + 12,
  enable: T.enable + 1,
  extClose: T.enable + 4,
  wandOpen: T.enable + 9,
  wandClose: T.enable + 14,
  panelOpen: T['open-panel'] + 1,
  toPackage: T['open-panel'] + 4,
  fileShow: T['open-panel'] + 6,
  drag: [T['open-panel'] + 7, T['open-panel'] + 10],
  importClick: T.import + 9,
  importDone: T.import + 12,
  installed: T.import + 15,
  panelClose: T.import + 18,
  wiOpen: T.mount + 1,
  wiDropdown: T.mount + 4,
  wiPick: T.mount + 6,
  wiClose: T.mount + 12,
  inputType: [T.chat + 2, T.chat + 6],
  send: T.chat + 7,
  reply: [T.chat + 8, T.chat + 15],
  status: T.chat + 16,
  peek: [T.update + 3, T.update + 16],
  peekLines: [T.update + 6, T.update + 8, T.update + 10],
  swipeTo2: T.swipe + 1,
  reply2: [T.swipe + 1, T.swipe + 7],
  status2: T.swipe + 8,
  swipeTo1: T.swipe + 11,
  panelOpen2: T.view + 1,
  editMode: T.edit + 1,
  goldType: [T.edit + 5, T.edit + 6],
  diff: T.edit + 8,
  save: T.edit + 11,
  saved: T.edit + 12,
  toastOff: T.edit + 17,
  panelClose2: T.edit + 17,
  checklist: [T.outro + 3, T.outro + 4, T.outro + 5, T.outro + 6, T.outro + 7],
  checklistIn: T.outro + 2,
  finale: T.outro + 10,
  finaleHops: [T.outro + 9, T.outro + 11],
};
const A = tutorialAt;

export const TUTORIAL = {
  beats: 224,
  shots: tutorialShots,
  at: tutorialAt,
  // 浏览器窗口在世界里的位置；酒馆界面为 1600×900，窗口标题栏 36
  window: { x: 160, y: 40, bar: 36, w: 1600, h: 900 },
  // 光标：click 在拍上点下；drag 从 at 拖到 until；目标名对应界面元素上的 data-target
  cursor: [
    { at: A.extOpen, click: 'top.ext' },
    { at: A.thOpen, click: 'th.header' },
    { at: A.scriptTab, click: 'th.tab.script' },
    { at: A.editorOpen, click: 'th.add' },
    { at: A.nameType[0] - 1, click: 'editor.name' },
    { at: A.paste - 1, click: 'editor.code' },
    { at: A.editorClose, click: 'editor.confirm' },
    { at: A.enable, click: 'script.gvu.toggle' },
    { at: A.extClose, click: 'top.ext' },
    { at: A.wandOpen, click: 'send.wand' },
    { at: A.wandClose, click: 'send.wand' },
    { at: A.panelOpen, click: 'th.button.gvu' },
    { at: A.toPackage, click: 'gvu.empty.import' },
    { at: A.drag[0], drag: 'desk.file', to: 'gvu.body', until: A.drag[1] },
    { at: A.importClick, click: 'gvu.import' },
    { at: A.installed, click: 'gvu.done' },
    { at: A.panelClose, click: 'gvu.close' },
    { at: A.wiOpen, click: 'top.wi' },
    { at: A.wiDropdown, click: 'wi.select' },
    { at: A.wiPick, click: 'wi.option.trip' },
    { at: A.wiClose, click: 'top.wi' },
    { at: A.inputType[0] - 1, click: 'send.input' },
    { at: A.send, click: 'send.send' },
    { at: A.swipeTo2, click: 'mes.swipeRight' },
    { at: A.swipeTo1, click: 'mes.swipeLeft' },
    { at: A.panelOpen2, click: 'th.button.gvu' },
    { at: A.editMode, click: 'gvu.mode.edit' },
    { at: A.goldType[0] - 1, click: 'gvu.gold' },
    { at: A.diff, click: 'gvu.diff' },
    { at: A.save, click: 'gvu.save' },
    { at: A.panelClose2, click: 'gvu.close' },
  ],
  // 高亮框：[起拍, 止拍, 目标]
  rings: [
    [T['new-script'] + 13, T['new-script'] + 16, 'script.gvu'],
    [T.enable + 5, T.enable + 8, 'th.button.gvu'],
    [T.enable + 10, T.enable + 13, 'wand.gvu'],
    [T.import + 2, T.import + 5, 'gvu.locs'],
    [T.import + 5, T.import + 8, 'gvu.items'],
    [T.mount + 7, T.mount + 10, 'wi.box'],
    [T.update + 1, T.update + 3, 'mes.status'],
    [A.peekLines[0], A.peekLines[0] + 2, 'status.place'],
    [A.peekLines[1], A.peekLines[1] + 2, 'status.gold'],
    [A.peekLines[2], A.peekLines[2] + 2, 'status.bag'],
    [A.status2, A.status2 + 3, 'status.gold'],
    [A.swipeTo1 + 1, A.swipeTo1 + 4, 'status.gold'],
    [T.view + 4, T.view + 7, 'gvu.nav.trip'],
    [T.view + 7, T.view + 10, 'gvu.floor'],
    [T.view + 10, T.view + 13, 'gvu.tree'],
    [A.saved, A.saved + 4, 'gvu.toast'],
    [A.panelClose2 + 1, A.panelClose2 + 4, 'status.gold'],
  ],
  // 机位（世界坐标）：[拍, 中心 x, 中心 y, 缩放]
  camera: [
    [0, 960, 560, 0.88],
    [10, 960, 545, 0.95],
    [T['open-lib'], 960, 540, 1.0],
    [T['open-lib'] + 1.5, 1000, 430, 1.15],
    [T['open-lib'] + 4, 780, 380, 1.45],
    [T['open-lib'] + 11, 730, 360, 1.6],
    [T['new-script'] + 1.5, 900, 450, 1.3],
    [T['new-script'] + 3, 960, 500, 1.4],
    [T['new-script'] + 9, 960, 470, 1.55],
    // 点「确认」前下移，按钮不被气泡挡住
    [T['new-script'] + 11.5, 960, 590, 1.42],
    [T['new-script'] + 13.5, 860, 420, 1.45],
    [T['new-script'] + 16, 740, 390, 1.6],
    [T.enable + 2, 720, 410, 1.62],
    [T.enable + 4, 1000, 420, 1.15],
    // 输入框上方的按钮和魔法棒菜单
    [T.enable + 6, 800, 790, 1.85],
    [T.enable + 16, 820, 780, 1.85],
    [T['open-panel'] + 1, 850, 760, 1.6],
    // 面板整体：缩放 1.25～1.3 时面板下沿正好在气泡上方
    [T['open-panel'] + 3, 1000, 560, 1.28],
    [T['open-panel'] + 6, 1110, 560, 1.28],
    [T['open-panel'] + 11, 1030, 575, 1.25],
    [T.import + 1, 1030, 575, 1.25],
    [T.import + 2.5, 1070, 430, 1.55],
    [T.import + 7.5, 1070, 440, 1.55],
    [T.import + 9, 1030, 590, 1.28],
    [T.import + 17, 1030, 590, 1.28],
    [T.import + 19, 1000, 540, 1.15],
    [T.mount + 1.5, 900, 300, 1.4],
    [T.mount + 4, 730, 260, 1.7],
    [T.mount + 10, 720, 270, 1.75],
    [T.mount + 13, 860, 300, 1.45],
    // 先对准输入框，发送后上移到消息
    [T.chat + 1, 960, 760, 1.6],
    [T.chat + 6.5, 960, 770, 1.62],
    [T.chat + 9, 960, 350, 1.7],
    [T.chat + 17, 960, 360, 1.72],
    [T.update + 1, 960, 380, 1.66],
    // 展开更新块时退一点，状态栏留在气泡上方
    [T.update + 3.5, 960, 440, 1.42],
    [T.update + 15, 960, 440, 1.42],
    [T.update + 17.5, 960, 360, 1.72],
    [T.swipe + 16, 960, 360, 1.72],
    [T.view + 1, 850, 730, 1.45],
    [T.view + 3, 1030, 575, 1.25],
    [T.view + 4.5, 960, 470, 1.42],
    [T.view + 14, 980, 480, 1.42],
    [T.edit + 1, 1040, 520, 1.35],
    [T.edit + 4, 1000, 480, 1.55],
    [T.edit + 6.5, 1000, 480, 1.55],
    [T.edit + 8, 1030, 590, 1.28],
    [T.edit + 14, 1030, 590, 1.28],
    [T.edit + 17, 1030, 565, 1.22],
    [T.edit + 19.5, 960, 360, 1.7],
    [T.edit + 21, 960, 380, 1.6],
    [T.outro + 2, 960, 540, 0.92],
    [T.outro + 18, 960, 540, 0.86],
  ],
  music: {
    chords: Array.from({ length: 56 }, (_, bar) => (bar === 55 ? 'C' : ['F', 'G', 'Em', 'Am'][bar % 4])),
    sections: [
      { from: 0, to: 12, style: 'intro' },
      { from: T['open-lib'], to: T['open-panel'], style: 'chill' },
      { from: T['open-panel'], to: T.mount, style: 'chill2' },
      { from: T.mount, to: T.chat, style: 'chill2' },
      { from: T.chat, to: T.view, style: 'chill3' },
      { from: T.view, to: T.outro, style: 'chill3' },
      { from: T.outro, to: T.outro + 12, style: 'finale' },
      { from: T.outro + 12, to: 224, style: 'end' },
    ],
    streams: [A.reply, A.reply2],
    typing: [A.nameType, A.inputType, A.goldType],
  },
};
