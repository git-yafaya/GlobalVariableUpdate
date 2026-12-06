// Clawd：像素小螃蟹。按 Claude Code 终端里的字符画还原成 16×5 的格子，每格宽 1 高 2（与终端半块字符一样竖长）。
// 锚点在脚底正中；姿势、眨眼、走路、举书、举牌都由参数决定，不自带动画。
export const CLAWD_COLOR = '#D77757';
const EYE = '#2B211C';
const SHADE = '#B95F43';

const BODY = { x: 2, y: 0, w: 12, h: 8 };
const LEGS = {
  stand: [3, 5, 10, 12],
  stepA: [2, 5, 10, 13],
  stepB: [4, 6, 9, 11],
};
// 手臂：每段为 [x, y, w, h]，单位为格宽
const ARMS = {
  rest: { left: [[0, 4, 2, 2]], right: [[14, 4, 2, 2]] },
  up: { left: [[1, -2, 1, 4]], right: [[14, -2, 1, 4]] },
  wave: { left: [[0, 4, 2, 2]], right: [[14, 2, 2, 2], [15.5, 0, 1, 2]] },
  hold: { left: [[0, 4, 2, 2]], right: [[14, 2, 1, 2], [14.5, -1, 1, 3]] },
  cheer: { left: [[0, 2, 2, 2], [-0.5, 0, 1, 2]], right: [[14, 2, 2, 2], [15.5, 0, 1, 2]] },
};

/**
 * @param {{size?: number, arms?: keyof ARMS, legs?: keyof LEGS, blink?: boolean, book?: null | {color: string, glow?: number, open?: number}, sign?: null | {text: string}, squash?: number, flip?: boolean, shadow?: boolean}} props
 * size 为身体宽度（像素）；book 顶在头上；sign 为右手举的小牌子。
 */
export function Clawd({ size = 150, arms = 'rest', legs = 'stand', blink = false, book = null, sign = null, squash = 1, flip = false, shadow = true }) {
  const u = size / 16;
  const rect = ([x, y, w, h], fill, key) => <rect key={key} x={x * u} y={y * u} width={w * u} height={h * u} fill={fill} />;
  const pose = ARMS[arms];
  const eyeH = blink ? 0.5 : 2;
  const eyeY = blink ? 3 : 2;
  const legX = LEGS[legs];
  const bookTop = arms === 'up' ? -2 : 0;
  return (
    <svg
      width={size}
      height={u * 10}
      viewBox={`0 0 ${size} ${u * 10}`}
      style={{
        position: 'absolute',
        left: -size / 2,
        top: -u * 10,
        overflow: 'visible',
        transformOrigin: '50% 100%',
        transform: `scale(${flip ? -1 : 1}, ${squash}) scaleX(${1 + (1 - squash) * 0.6})`,
      }}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {shadow && <ellipse cx={8 * u} cy={10 * u} rx={7 * u} ry={0.9 * u} fill="rgb(40 30 20 / 0.16)" shapeRendering="auto" />}
      {legX.map((x, i) => rect([x, 8, 1, 2], CLAWD_COLOR, `leg${i}`))}
      {rect([BODY.x, BODY.y, BODY.w, BODY.h], CLAWD_COLOR, 'body')}
      {rect([BODY.x, 6, BODY.w, 2], SHADE, 'belly')}
      {pose.left.map((part, i) => rect(part, CLAWD_COLOR, `l${i}`))}
      {pose.right.map((part, i) => rect(part, CLAWD_COLOR, `r${i}`))}
      {rect([4, eyeY, 1, eyeH], EYE, 'eyeL')}
      {rect([11, eyeY, 1, eyeH], EYE, 'eyeR')}
      {book && <Book u={u} top={bookTop} {...book} />}
      {sign && <Sign u={u} text={sign.text} flip={flip} />}
    </svg>
  );
}

/** 顶在头上的书：封面颜色可变，glow 为光晕强度，open 让书页微微张开。 */
function Book({ u, top, color, glow = 0, open = 0 }) {
  const w = 14 * u;
  const h = 2.6 * u;
  const x = u;
  const y = top * u - h;
  return (
    <g>
      {glow > 0 && <ellipse cx={8 * u} cy={y + h / 2} rx={w * 0.75} ry={h * 2.4} fill="rgb(255 214 140)" opacity={0.55 * glow} shapeRendering="auto" style={{ filter: `blur(${u * 1.6}px)` }} />}
      <rect x={x} y={y} width={w} height={h} fill={color} />
      <rect x={x + u * 0.6} y={y - u * 0.5 - open * u * 1.2} width={w - u * 1.2} height={u * 0.5 + open * u * 1.2} fill="#F4ECDC" />
      <rect x={x + w / 2 - u * 0.3} y={y} width={u * 0.6} height={h} fill="rgb(0 0 0 / 0.18)" />
      <rect x={x + u * 1.6} y={y + h * 0.35} width={u * 3.4} height={u * 0.6} fill="rgb(255 255 255 / 0.55)" />
    </g>
  );
}

/** 右手举的小牌子：木杆加一块写着步骤号的板。翻转时文字保持正向。 */
function Sign({ u, text, flip }) {
  const cx = 15 * u;
  const boardW = 7 * u;
  const boardH = 5.6 * u;
  const boardY = -8.4 * u;
  return (
    <g>
      <rect x={cx - u * 0.35} y={boardY + boardH - u} width={u * 0.7} height={8 * u} fill="#8A5A3B" />
      <rect x={cx - boardW / 2} y={boardY} width={boardW} height={boardH} rx={u * 0.6} fill="#FBF6EC" stroke="#2B2621" strokeWidth={u * 0.35} shapeRendering="auto" />
      <text
        x={cx}
        y={boardY + boardH * 0.72}
        textAnchor="middle"
        fontSize={boardH * 0.66}
        fontWeight="800"
        fill="#2B2621"
        fontFamily="-apple-system, 'PingFang SC', sans-serif"
        transform={flip ? `translate(${cx * 2}, 0) scale(-1, 1)` : undefined}
        shapeRendering="auto"
      >
        {text}
      </text>
    </g>
  );
}
