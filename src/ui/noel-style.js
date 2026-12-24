// 圣诞主题：外框（侧栏、工具条、页签）的松绿配色，以及积雪、彩灯、圣诞树和飘雪。内容区的配色在 themes.js；只在选中该主题时生效，动画随“减弱动态效果”一起关闭。
import { THEMES, themeVars } from './themes.js';

/** 外框的配色：与内容区同一组变量，换成深色的一套。 */
export const NOEL_FRAME = {
  scheme: 'dark',
  bg: '#1c4a3b',
  sunken: '#1c4a3b',
  surface: '#285243',
  hover: '#335a4a',
  line: '#406354',
  lineStrong: '#627e6e',
  fg: '#fcf6ea',
  muted: '#cdd1c4',
  faint: '#9aaa9c',
  accent: '#efc974',
  onAccent: '#1d2f27',
  tint: '#335a4a',
  ok: '#9be0b0',
  warn: '#f7bd7d',
  err: '#ffb3a8',
};

const RED = '#d2504c';
const GOLD = '#f2c75c';
const GREEN = '#63b981';
const BLUE = '#a5d3e2';
const SNOW = '#fffdf8';
const SNOW_SHADE = '#cddfd8';

const svgUrl = (width, height, body) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`)}")`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;

/* 彩灯：电线每 80px 一垂，每垂三只灯；分两组交替明暗，两组各画一遍电线 */
const LIGHTS_W = 160;
const LIGHTS_H = 34;
const WIRE = '<path d="M0 0Q40 16 80 0Q120 16 160 0" fill="none" stroke="#0f3227" stroke-width="1.4"/>';
const bulb = ([x, y, color]) =>
  `<circle cx="${x}" cy="${y + 9}" r="11" fill="${color}" opacity="0.16"/><circle cx="${x}" cy="${y + 9}" r="7.5" fill="${color}" opacity="0.22"/>` +
  `<rect x="${x - 2}" y="${y}" width="4" height="4" rx="1" fill="#b98f45"/><ellipse cx="${x}" cy="${y + 9}" rx="4" ry="5.6" fill="${color}"/>` +
  `<ellipse cx="${x - 1.3}" cy="${y + 7}" rx="1" ry="1.9" fill="#fff" opacity="0.65"/>`;
const BULBS = [[16, 5, RED], [40, 8, GOLD], [64, 5, GREEN], [96, 5, BLUE], [120, 8, RED], [144, 5, GOLD]];
const lights = parity => svgUrl(LIGHTS_W, LIGHTS_H, WIRE + BULBS.filter((_, i) => i % 2 === parity).map(bulb).join(''));

/* 积雪：上缘起伏，下缘垂挂；下面垫一层偏绿的影子 */
const CAP_W = 240;
const CAP_H = 24;
const CAP = 'M0 7C24 1 44 3 66 6S112 10 138 4S196 2 240 7V13C232 13 230 19 222 19S212 12 200 12S186 21 176 21S166 12 152 13S138 17 130 17S118 11 104 12S92 20 82 20S72 12 58 12S42 18 34 18S22 13 14 13S6 13 0 13Z';
const cap = svgUrl(CAP_W, CAP_H, `<g transform="translate(0 2.5)">${path(CAP, SNOW_SHADE)}</g>${path(CAP, SNOW)}`);

/* 树：每层一个下摆外弧的三角，雪盖在上半截，下缘三个垂坠 */
const tier = (x, top, half, height, color) => path(`M${x} ${top}L${x + half} ${top + height}Q${x} ${top + height * 1.18} ${x - half} ${top + height}Z`, color);
const tierSnow = (x, top, half, height, part, color) => {
  const step = (half * part) / 1.5;
  const drip = `q${-step / 2} ${height * 0.26} ${-step} 0`;
  return path(`M${x} ${top}L${x + half * part} ${top + height * part}${drip}${drip}${drip}Z`, color);
};
function pine(x, base, height, color, snow) {
  const layers = [[0, 0.24, 0.36], [0.24, 0.31, 0.38], [0.5, 0.38, 0.42]];
  const trunk = `<rect x="${x - height * 0.035}" y="${base - height * 0.1}" width="${height * 0.07}" height="${height * 0.12}" fill="#5b4632"/>`;
  return trunk + layers.map(([top, half, tall]) => [base - height + top * height, half * height, tall * height]).reverse()
    .map(([top, half, tall]) => tier(x, top, half, tall, color) + (snow ? tierSnow(x, top, half, tall, 0.5, snow) : '')).join('');
}
function star(x, y, r) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    const radius = i % 2 ? r * 0.46 : r;
    return `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`;
  });
  return `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="${GOLD}" opacity="0.2"/><polygon points="${points.join(' ')}" fill="${GOLD}"/>`;
}
const bauble = (x, y, color) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${color}"/><circle cx="${x - 1}" cy="${y - 1.1}" r="1" fill="#fff" opacity="0.7"/>`;
const gift = (x, y, w, h, box, ribbon) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${box}"/><rect x="${x + w / 2 - 1.6}" y="${y}" width="3.2" height="${h}" fill="${ribbon}"/>` +
  `<path d="M${x + w / 2} ${y}q-7 -8 -8 -2t8 2q7 -8 8 -2t-8 2" fill="none" stroke="${ribbon}" stroke-width="1.8"/>`;

/* 侧栏底部的雪景：“设置”一项落在雪地上；地方不够时只画雪地 */
const SCENE_W = 212;
const SCENE_H = 210;
const GROUND_H = 62;
const GROUND = path('M0 160Q46 148 104 157T212 152V210H0Z', SNOW_SHADE) + path('M0 163Q46 151 104 160T212 155V210H0Z', SNOW);
const ground = svgUrl(SCENE_W, GROUND_H, `<g transform="translate(0 ${GROUND_H - SCENE_H})">${GROUND}</g>`);
const scene = svgUrl(SCENE_W, SCENE_H, [
  path('M0 138Q48 112 104 130T212 118V210H0Z', '#2d6351'),
  pine(24, 150, 62, '#2f6b54', '#e3eee8'), pine(188, 146, 74, '#2f6b54', '#e3eee8'), pine(56, 156, 46, '#38775f', '#e3eee8'),
  pine(122, 160, 118, '#2f8060', SNOW), star(122, 41, 8),
  bauble(110, 80, RED), bauble(133, 84, GOLD), bauble(98, 114, GOLD), bauble(120, 108, BLUE), bauble(144, 116, RED), bauble(90, 147, RED), bauble(112, 143, GOLD), bauble(134, 149, BLUE), bauble(154, 146, GOLD),
  GROUND,
  gift(150, 146, 20, 16, RED, GOLD), gift(172, 150, 14, 11, GOLD, RED),
].join(''));

/* 内容区底部的远山松林：只比底色深一点，不和文字抢 */
const FOREST_W = 360;
const FOREST_H = 110;
const forest = svgUrl(FOREST_W, FOREST_H, [
  ...[[30, 58], [92, 74], [150, 52], [214, 80], [282, 62], [332, 66]].map(([x, h]) => pine(x, 100, h, '#ece6d5').replace(/#5b4632/g, '#ece6d5')),
  path('M0 96Q90 80 180 94T360 96V110H0Z', '#f1ecdf'),
].join(''));

/** 六角雪花。 */
const crystal = (x, y, r, color, opacity) =>
  `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="${r * 0.16}" stroke-linecap="round" fill="none" opacity="${opacity}">${[0, 60, 120, 180, 240, 300]
    .map(angle => `<path transform="rotate(${angle})" d="M0 0V${-r}M0 ${-r * 0.55}L${r * 0.3} ${-r * 0.85}M0 ${-r * 0.55}L${-r * 0.3} ${-r * 0.85}"/>`).join('')}</g>`;
const dot = (x, y, r, color, opacity) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${opacity}"/>`;

/* 飘雪：每片边长固定、上下可接续，向下移动一个边长后循环 */
const FAR = 360;
const NEAR = 520;
const snowFar = svgUrl(FAR, FAR, [[28, 40, 2], [96, 210, 1.7], [148, 92, 2.4], [200, 300, 1.8], [246, 150, 2.1], [300, 244, 2.5], [334, 30, 1.8], [58, 322, 2.2], [120, 150, 1.5], [270, 60, 1.6]].map(([x, y, r]) => dot(x, y, r, '#fff', 0.75)).join(''));
const snowNear = svgUrl(NEAR, NEAR, [
  ...[[40, 180, 4], [190, 420, 3.4], [270, 70, 4.4], [390, 260, 3.6], [480, 470, 4.2], [130, 300, 3.2]].map(([x, y, r]) => dot(x, y, r, '#fff', 0.92)),
  crystal(110, 60, 10, '#fff', 0.95), crystal(330, 360, 12, '#fff', 0.9), crystal(460, 130, 9, '#fff', 0.95),
].join(''));
const snowSide = svgUrl(212, FAR, [[22, 50, 2], [70, 190, 2.6], [120, 90, 1.8], [168, 260, 2.4], [196, 30, 2], [48, 310, 1.8], [146, 340, 2.2]].map(([x, y, r]) => dot(x, y, r, '#fff', 0.5)).join(''));
const snowMain = svgUrl(NEAR, NEAR, [[70, 90, 9], [210, 330, 12], [330, 150, 8], [450, 420, 11], [120, 470, 8], [480, 60, 10]].map(([x, y, r]) => crystal(x, y, r, '#cfdcd2', 0.9)).join(''));

/* 外框到内容区的过渡：边缘保持清晰，靠大面积的渐变让两边的颜色靠近——松绿朝内容区渐亮，纸的边上带一点浅绿 */
const TOP_H = 28;
const BAR_H = 54;
const FRAME_LIGHT = '#34705a';
const PAPER_EDGE = '#e4ebdb';
const PAPER_R = 16;
// 侧栏的雪地延伸进内容区
const BANK_W = 170;
const bank = svgUrl(BANK_W, GROUND_H, path('M0 4C34 -2 70 26 170 62H0Z', SNOW_SHADE) + path('M0 7C34 1 66 30 158 62H0Z', SNOW));
const ROOT = '.gvu[data-theme="noel"]';
const DESK = `${ROOT}:not(.is-phone)`;
const PHONE = `${ROOT}.is-phone`;
const declare = theme => Object.entries(themeVars(theme)).filter(([key]) => key !== '--shadow').map(([key, value]) => `${key}: ${value};`).join(' ');

export const NOEL_CSS = `
/* 外框：侧栏、工具条、页签用松绿，内容区用奶油白 */
${ROOT} .side, ${ROOT} .bar, ${ROOT} .toolbar, ${ROOT} .phone-tabs { ${declare(NOEL_FRAME)} background: var(--bg); color: var(--fg); }
${ROOT} .panel { background: ${NOEL_FRAME.bg}; border-color: ${NOEL_FRAME.bg}; }
${ROOT} .main { position: relative; overflow: hidden; }
${ROOT} .bar, ${ROOT} .toolbar { position: relative; z-index: 2; border-bottom: 0; }
${ROOT} .nav-item[aria-current] > .gvu-ico { color: var(--accent); }
/* 外框是渐变，选中条和分段控件用半透明的奶油色，在哪一段上都看得清 */
${ROOT} .nav-pill, ${ROOT} .bar .seg, ${ROOT} .bar .badge { background: rgb(252 246 234 / 0.14); }
${ROOT} .side .meta { color: var(--muted); }

/* 顶边：积雪压着一串彩灯，工具条整体下移让出位置；不接收点击 */
${ROOT} .noel { position: absolute; z-index: 3; top: env(safe-area-inset-top); left: 0; right: 0; pointer-events: none; }
.noel-cap, .noel-lights { position: absolute; left: 0; right: 0; background-repeat: repeat-x; }
.noel-cap { top: -10px; height: ${CAP_H}px; background-image: ${cap}; }
.noel-lights { top: 5px; height: ${LIGHTS_H}px; background-image: ${lights(0)}; animation: noel-glow 2.4s ease-in-out infinite alternate; }
.noel-lights.is-alt { background-image: ${lights(1)}; animation-delay: -2.4s; }
@keyframes noel-glow { from { opacity: 1; } to { opacity: 0.5; } }

/* 电脑端：积雪高出面板顶边，所以面板不裁切，由左右两栏各自收住圆角 */
${DESK} .panel { overflow: visible; padding-top: ${TOP_H}px; }
/* 平铺取整：两端都落在一片的边界上，不出现断口和半只灯 */
${DESK} .noel-cap, ${DESK} .noel-lights { background-repeat: round no-repeat; }
${DESK} .noel-cap { left: 4px; right: 4px; border-radius: 10px; }
${DESK} .side { position: relative; isolation: isolate; overflow: hidden; border-right: 0; border-radius: 0 0 0 13px; }
${DESK} .main { border-radius: 0 0 13px 0; }
${DESK} .side::before { content: ""; position: absolute; z-index: -1; top: -${FAR}px; left: 0; right: 0; bottom: 0; background-image: ${snowSide}; animation: noel-far 24s linear infinite; }
${DESK} .side::after { content: ""; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; height: ${SCENE_H}px; background: ${scene} bottom / ${SCENE_W}px auto no-repeat; }
/* “设置”落在雪地上，用回内容区的配色 */
${DESK} .nav-item.is-bottom { ${declare(THEMES.noel)} color: var(--fg); }
${DESK} .nav-item.is-bottom[aria-current] { background: var(--hover); }
@media (max-height: 640px) { ${DESK} .side::after { background-image: ${ground}; } }
@media (max-height: 767px) { ${DESK} .side:has(.nav-sub:nth-of-type(4))::after { background-image: ${ground}; } }

/* 内容区是一张纸，垫在侧栏和工具条底下；纸上有淡色松林和缓缓落下的雪花 */
${ROOT} .noel-paper { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
${ROOT} .noel-paper > i { position: absolute; inset: 0; overflow: hidden; background: linear-gradient(to bottom, ${PAPER_EDGE} 56px, ${THEMES.noel.bg} 172px); }
${ROOT} .noel-paper > i::before { content: ""; position: absolute; inset: -${NEAR}px 0 0; background-image: ${snowMain}; animation: noel-near 46s linear infinite; }
${ROOT} .noel-paper > i::after { content: ""; position: absolute; inset: 0; background: ${forest} bottom left repeat-x; }
${DESK} .noel-paper { border-radius: 13px; }
${DESK} .noel-paper > i { left: ${SCENE_W}px; top: ${TOP_H + BAR_H}px; border-radius: ${PAPER_R}px 0 0 0; background: linear-gradient(to right, ${PAPER_EDGE}, transparent 120px), linear-gradient(to bottom, ${PAPER_EDGE}, transparent 100px), ${THEMES.noel.bg}; box-shadow: 0 0 110px 0 ${FRAME_LIGHT}, 0 0 50px 0 ${FRAME_LIGHT}; }
${DESK} .noel-paper > i::after { background: ${bank} bottom left no-repeat, ${forest} bottom left repeat-x; }
${DESK} .side, ${DESK} .bar { background: none; }

/* 面板之外：夜色里的大雪 */
${DESK} .overlay { isolation: isolate; overflow: hidden; background: rgb(12 34 30 / 0.62); }
${DESK} .overlay::before, ${DESK} .overlay::after { content: ""; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; pointer-events: none; }
${DESK} .overlay::before { top: -${FAR}px; background-image: ${snowFar}; animation: noel-far 22s linear infinite; }
${DESK} .overlay::after { top: -${NEAR}px; background-image: ${snowNear}; animation: noel-near 18s linear infinite; }
@keyframes noel-far { to { transform: translateY(${FAR}px); } }
@keyframes noel-near { to { transform: translateY(${NEAR}px); } }

/* 手机端：顶边留出灯的高度，页签上沿也积一层雪 */
${PHONE} .panel { padding-top: calc(env(safe-area-inset-top) + ${TOP_H}px); }
${PHONE} .noel-cap { top: -9px; }
${PHONE} .toolbar { background: linear-gradient(to bottom, var(--bg) 20%, ${FRAME_LIGHT}); }
/* 内容区顶边的两个圆角，盖在内容之上 */
${PHONE} .toolbar::after { content: ""; position: absolute; top: 100%; left: 0; right: 0; height: ${PAPER_R}px; background: radial-gradient(circle at 100% 100%, transparent ${PAPER_R - 0.5}px, ${FRAME_LIGHT} ${PAPER_R}px) left / ${PAPER_R}px 100% no-repeat, radial-gradient(circle at 0 100%, transparent ${PAPER_R - 0.5}px, ${FRAME_LIGHT} ${PAPER_R}px) right / ${PAPER_R}px 100% no-repeat; pointer-events: none; }
${PHONE} .body { padding-top: 16px; }
/* 纸从工具条起，到页签的积雪之后为止 */
${PHONE} .noel-paper > i { top: calc(env(safe-area-inset-top) + ${TOP_H}px); bottom: calc(60px + max(4px, env(safe-area-inset-bottom))); }
${PHONE} .phone-tabs { position: relative; z-index: 2; border-top: 0; padding-top: 12px; }
${PHONE} .phone-tabs::before { content: ""; position: absolute; top: -9px; left: 0; right: 0; height: ${CAP_H}px; background: ${cap} repeat-x -90px 0; pointer-events: none; }
`;
