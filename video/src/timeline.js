// 宣传片和新手教程的时间表（全功能讲解的在 timeline-features.js）：镜头切换、关键动作、机位和配乐段落都按拍写在这里，画面和配乐都从这里取帧号。
// 120 BPM、30 fps 下一拍 15 帧；镜头切换和点击等动作都落在整拍上（test/timeline.test.js 断言）。
export const FPS = 30;
export const BPM = 120;
export const BEAT = (FPS * 60) / BPM;
export const W = 1920;
export const H = 1080;

/** 拍换成帧。 */
export const frameOf = beats => Math.round(beats * BEAT);

/** 按顺序排镜头：给出每个镜头的拍数，算出起止拍。 */
export function lay(shots) {
  let start = 0;
  return shots.map(shot => {
    const laid = { ...shot, from: start, to: start + shot.beats };
    start = laid.to;
    return laid;
  });
}
export const startOf = shots => Object.fromEntries(shots.map(shot => [shot.id, shot.from]));

// ───────────────────────── 宣传片 ─────────────────────────

const promoShots = lay([
  { id: 'title', beats: 8 },
  { id: 'shelf', beats: 8, caption: ['全局世界书变量', '不属于任何角色卡，也能记住自己的状态'] },
  { id: 'chat', beats: 16, caption: ['楼层变量', '每轮回复自动结算，状态栏跟着更新'] },
  { id: 'roots', beats: 8, caption: ['与 MVU 并存', '各写各的根，互不覆盖'] },
  { id: 'share', beats: 8, caption: ['一本世界书', '每张角色卡的聊天都能用'] },
  { id: 'panel', beats: 4, caption: ['GVU 面板', '查看和修改最新一楼的变量'] },
  { id: 'worldbook', beats: 6, caption: ['世界书', '条目按分类归好，整组一键开关'] },
  { id: 'parse', beats: 6, caption: ['独立模型解析', '可以另选一个模型来更新变量'] },
  { id: 'themes', beats: 10, caption: ['六套主题', '深色、浅色，还有圣诞冬青'] },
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
  beats: 80,
  shots: promoShots,
  world: PROMO_WORLD,
  at: {
    bookIn: 3,
    mvuFlash: [P.shelf + 1, P.shelf + 2, P.shelf + 3],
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
    // 面板画面：[拍, 页面, 主题]
    views: [
      [P.panel, 'data', 'fig'],
      [P.worldbook, 'worldbook', 'fig'],
      [P.parse, 'parse', 'fig'],
      [P.themes, 'data', 'fir'],
      [P.themes + 2, 'data', 'olive'],
      [P.themes + 4, 'data', 'dawn'],
      [P.themes + 6, 'data', 'neon'],
      [P.themes + 8, 'data', 'noel'],
    ],
    // 打开整组条目；填好模型后打开独立模型解析
    groupOn: P.worldbook + 3,
    modelFrom: P.parse + 1,
    modelTo: P.parse + 3,
    parseOn: P.parse + 4,
    outro: P.outro,
    finalChord: P.outro + 2,
    outroGlow: [P.outro + 2, P.outro + 3, P.outro + 4],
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
    [49.5, 2700, 3060, 1.14],
    [P.outro - 1, 2715, 3060, 1.2],
    [P.outro + 2, 2400, 1750, 0.36],
    [P.outro + 6, 2400, 1750, 0.33],
  ],
  // 世界书的移动：[拍, 中心 x, 中心 y]，两个关键帧之间平滑滑过去，到位都在整拍上；最后滑进面板
  book: [
    [0, -160, 720],
    [3, 960, 720],
    [P.shelf, 960, 720],
    [P.shelf + 4, 2700, 848],
    [P.chat, 2700, 848],
    [P.chat + 1, 2215, 1990],
    [P.roots, 2215, 1990],
    [P.roots + 1, 3490, 1715],
    [P.share, 3490, 1715],
    [P.share + 1, 2700, 848],
    [P.panel, 2700, 848],
    [P.panel + 1, 2700, 2900],
  ],
  music: {
    // 每小节一个和弦；最后落在 C
    chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'Em', 'Am', 'F', 'G', 'Em', 'Am', 'F', 'G', 'Em', 'Am', 'F', 'Em', 'G', 'C'],
    sections: [
      { from: 0, to: 8, style: 'intro' },
      { from: 8, to: 16, style: 'build' },
      { from: 16, to: 40, style: 'drop' },
      { from: 40, to: 48, style: 'drop' },
      { from: P.panel, to: P.themes, style: 'drop' },
      { from: P.themes, to: P.outro, style: 'peak' },
      { from: P.outro, to: P.outro + 6, style: 'end' },
    ],
    // 回复逐字出现时琶音响起，停了就收
    streams: [[P.chat + 1, P.chat + 7]],
  },
};

// ───────────────────────── 新手教程 ─────────────────────────

export const STEPS = ['安装脚本', '导入 GVU 包', '开启世界书', '开始聊天', '查看与修改'];

const tutorialShots = lay([
  { id: 'intro', beats: 8 },
  { id: 'open-lib', beats: 12, step: 1, caption: ['打开脚本库', '在「扩展」里展开「酒馆助手」，切到「脚本」页'] },
  { id: 'new-script', beats: 12, step: 1, caption: ['新建全局脚本', '点「+ 脚本」，选「全局脚本库」，名称随意'] },
  { id: 'paste', beats: 12, step: 1, caption: ['粘贴安装代码', '代码在项目主页的「安装」一节，整段复制到脚本内容'] },
  { id: 'enable', beats: 16, step: 1, caption: ['启用脚本', '打开开关，输入框上方和魔法棒菜单里都会出现「GVU 面板」'] },
  { id: 'open-panel', beats: 14, step: 2, caption: ['打开面板', '点「GVU 面板」，把作者发布的包文件拖进「GVU 包」页'] },
  { id: 'import', beats: 20, step: 2, caption: ['导入 GVU 包', '正则默认放在全局，点「导入」把世界书和正则一次写好'] },
  { id: 'mount', beats: 16, step: 3, caption: ['开启世界书', '在「世界书」的全局一栏选中它，所有聊天都能用'] },
  { id: 'chat', beats: 18, step: 4, caption: ['开始聊天', '照常发消息，回复结束后状态栏自动出现'] },
  { id: 'raw', beats: 16, step: 4, caption: ['自动更新', '更新块写在回复末尾，平时隐藏，点铅笔可以看到原文'] },
  { id: 'swipe', beats: 20, step: 4, caption: ['随楼层回退', '切换或删除回复后，变量按正文重新计算'] },
  { id: 'view', beats: 14, step: 5, caption: ['查看变量', '打开面板，在「变量」下选择世界书的 ID'] },
  { id: 'edit', beats: 22, step: 5, caption: ['修改变量', '切到「编辑」改好后保存，状态栏随即更新'] },
  { id: 'outro', beats: 16 },
]);
const T = startOf(tutorialShots);

/** 点击：[拍, 截图编号]。画面和光标位置都取自 capture/ 截下的同名一步。 */
const taps = [
  [T['open-lib'] + 1, 'extOpen'],
  [T['open-lib'] + 4, 'thOpen'],
  [T['open-lib'] + 7, 'scriptTab'],
  [T['new-script'] + 1, 'addScript'],
  [T['new-script'] + 6, 'targetOk'],
  [T['new-script'] + 8, 'nameFocus'],
  [T.paste + 1, 'codeFocus'],
  [T.paste + 7, 'editorOk'],
  [T.enable + 1, 'enable'],
  [T.enable + 4, 'extClose'],
  [T.enable + 9, 'wandOpen'],
  [T.enable + 14, 'wandClose'],
  [T['open-panel'] + 1, 'panelOpen'],
  [T['open-panel'] + 4, 'toPackage'],
  [T.import + 9, 'importClick'],
  [T.import + 15, 'installed'],
  [T.import + 18, 'panelClose'],
  [T.mount + 1, 'wiOpen'],
  [T.mount + 4, 'wiDropdown'],
  [T.mount + 6, 'wiPick'],
  [T.mount + 13, 'wiClose'],
  [T.chat + 1, 'inputFocus'],
  [T.chat + 6, 'send'],
  [T.raw + 1, 'rawOpen'],
  [T.raw + 11, 'rawClose'],
  [T.swipe + 1, 'swipeTo2'],
  [T.swipe + 14, 'swipeTo1'],
  [T.view + 1, 'panelOpen2'],
  [T.view + 4, 'toTrip'],
  [T.edit + 1, 'editMode'],
  [T.edit + 4, 'goldFocus'],
  [T.edit + 9, 'diff'],
  [T.edit + 12, 'save'],
  [T.edit + 17, 'panelClose2'],
];

const tutorialAt = {
  titleIn: 1,
  titleOut: 7,
  paste: T.paste + 2,
  fileShow: T['open-panel'] + 6,
  drag: [T['open-panel'] + 7, T['open-panel'] + 10],
  status: T.chat + 15,
  status2: T.swipe + 9,
  goldSelect: T.edit + 5,
  checklistIn: T.outro + 1,
  checklist: [T.outro + 3, T.outro + 4, T.outro + 5, T.outro + 6, T.outro + 7],
  finale: T.outro + 9,
};
const A = tutorialAt;

/** 逐张播放：[起拍, 止拍, 截图编号, 类别]，对应 编号-0、编号-1……；打字和回复的声音也按它安排。 */
const plays = [
  [T['new-script'] + 9, T['new-script'] + 10, 'nameType', 'typing'],
  [T.chat + 2, T.chat + 5, 'inputType', 'typing'],
  [T.chat + 7, T.chat + 14, 'reply', 'stream'],
  [T.swipe + 2, T.swipe + 8, 'reply2', 'stream'],
  [T.edit + 6, T.edit + 7, 'goldType', 'typing'],
];

export const TUTORIAL = {
  beats: 216,
  shots: tutorialShots,
  at: tutorialAt,
  taps,
  plays,
  // 不经点击就变化的画面：[拍, 截图编号]
  shows: [
    [0, 'home'],
    [A.paste, 'paste'],
    [A.drag[1] - 1, 'dragOver'],
    [A.drag[1], 'review'],
    [A.status, 'status'],
    [A.status2, 'status2'],
    [A.goldSelect, 'goldSelect'],
    [T.edit + 18, 'statusEdited'],
  ],
  // 高亮框：[起拍, 止拍, 目标]
  rings: [
    [T['new-script'] + 2, T['new-script'] + 5, 'target.global'],
    [T.paste + 3, T.paste + 6, 'codeFocus'],
    [T.paste + 8, T.paste + 11, 'script'],
    [T.enable + 5, T.enable + 8, 'button'],
    [T.enable + 10, T.enable + 13, 'wand'],
    [T.import + 1, T.import + 4, 'locs'],
    [T.import + 4, T.import + 7, 'items'],
    [T.import + 11, T.import + 14, 'hint'],
    [T.mount + 7, T.mount + 11, 'mounted'],
    [A.status, A.status + 3, 'status'],
    [T.raw + 3, T.raw + 9, 'raw'],
    [T.raw + 12, T.raw + 15, 'status.gold'],
    [A.status2, A.status2 + 4, 'status2.gold'],
    [T.swipe + 15, T.swipe + 18, 'status.gold'],
    [T.view + 6, T.view + 8, 'floor'],
    [T.view + 8, T.view + 12, 'tree'],
    [T.edit + 13, T.edit + 16, 'toast'],
    [T.edit + 18, T.edit + 21, 'status.gold'],
  ],
  // 浏览器窗口在世界里的位置；窗口标题栏 36，内容 1600×900
  window: { x: 160, y: 40, bar: 36, w: 1600, h: 900 },
  // 机位（世界坐标）：[拍, 中心 x, 中心 y, 缩放]
  camera: [
    [0, 960, 545, 0.9],
    [7, 960, 540, 0.98],
    [T['open-lib'] + 1, 1000, 430, 1.2],
    [T['open-lib'] + 4, 860, 420, 1.35],
    [T['open-lib'] + 7, 780, 410, 1.55],
    [T['new-script'] + 1, 800, 470, 1.5],
    [T['new-script'] + 3, 930, 510, 1.6],
    [T['new-script'] + 6, 940, 510, 1.6],
    [T['new-script'] + 8, 960, 430, 1.5],
    [T.paste + 1, 960, 430, 1.55],
    [T.paste + 5, 960, 430, 1.75],
    // 点「确认」前下移，按钮不被字幕挡住
    [T.paste + 7, 960, 620, 1.35],
    [T.paste + 9, 800, 530, 1.5],
    [T.enable + 2, 800, 540, 1.6],
    [T.enable + 4, 980, 420, 1.2],
    // 输入框上方的按钮和魔法棒菜单
    [T.enable + 6, 860, 780, 1.55],
    [T.enable + 15, 840, 775, 1.55],
    [T['open-panel'] + 1, 900, 740, 1.45],
    // 面板整体：缩放 1.2 时下沿正好在字幕上方
    [T['open-panel'] + 3.5, 960, 567, 1.2],
    [T['open-panel'] + 6, 1110, 567, 1.2],
    [T['open-panel'] + 10, 1100, 567, 1.2],
    [T.import + 1.5, 1066, 480, 1.5],
    [T.import + 7, 1066, 490, 1.5],
    [T.import + 8.5, 1030, 592, 1.22],
    [T.import + 18.5, 1020, 590, 1.2],
    [T.mount + 1, 940, 390, 1.35],
    [T.mount + 4, 820, 330, 1.7],
    [T.mount + 11, 820, 330, 1.72],
    [T.mount + 13, 880, 360, 1.5],
    // 先对准输入框，发送后上移到消息
    [T.chat + 1, 960, 790, 1.5],
    [T.chat + 6, 970, 790, 1.5],
    [T.chat + 8.5, 960, 330, 1.65],
    [T.chat + 17, 960, 330, 1.68],
    [T.raw + 2.5, 950, 400, 1.65],
    [T.raw + 10, 960, 400, 1.65],
    [T.raw + 13, 960, 340, 1.68],
    [T.swipe + 19, 960, 330, 1.68],
    [T.view + 1.2, 930, 740, 1.4],
    [T.view + 3.5, 960, 567, 1.2],
    [T.view + 7, 1000, 450, 1.38],
    [T.edit + 1, 1030, 450, 1.4],
    [T.edit + 4, 1000, 430, 1.55],
    [T.edit + 7.5, 1000, 430, 1.55],
    [T.edit + 9, 1030, 592, 1.22],
    [T.edit + 17, 1030, 590, 1.2],
    [T.edit + 19, 960, 340, 1.65],
    [T.edit + 21, 960, 350, 1.6],
    [T.outro + 2, 960, 540, 0.96],
    [T.outro + 16, 960, 540, 0.9],
  ],
  music: {
    // 降 B 大调：I vi IV V，每两轮换一次收尾
    chords: Array.from({ length: 54 }, (_, bar) => (bar === 53 ? 'Bb' : ['Bb', 'Gm', 'Eb', bar % 8 === 7 ? 'Dm' : 'F6'][bar % 4])),
    sections: [
      { from: 0, to: T['open-lib'], style: 'intro' },
      { from: T['open-lib'], to: T['open-panel'], style: 'walk' },
      { from: T['open-panel'], to: T.chat, style: 'walk2' },
      { from: T.chat, to: T.view, style: 'breeze' },
      { from: T.view, to: T.outro, style: 'walk2' },
      { from: T.outro, to: T.outro + 12, style: 'finale' },
      { from: T.outro + 12, to: 216, style: 'end' },
    ],
    streams: plays.filter(play => play[3] === 'stream'),
  },
};
