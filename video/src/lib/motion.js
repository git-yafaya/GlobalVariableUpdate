// 运动和模拟用的纯函数：关键帧样条、缓动、进度、逐字出现。画面里所有“随时间变化”的数都从这里算。
import { BEAT, H, W, frameOf } from '../timeline.js';

export const clamp01 = v => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = t => 1 - (1 - t) ** 3;
/** 带一点回弹的弹出。 */
export const easeOutBack = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** 帧 f 在 [from, from + dur) 帧内的进度 0–1。 */
export const progress = (f, from, dur) => clamp01((f - from) / dur);
/** 帧 f 相对某拍开始、持续 dur 帧的进度。 */
export const sinceBeat = (f, beats, dur) => progress(f, frameOf(beats), dur);
/** 帧 f 是否已到某拍。 */
export const reached = (f, beats) => f >= frameOf(beats);
/** 帧 f 是否在 [from, to) 两拍之间。 */
export const within = (f, from, to) => f >= frameOf(from) && f < frameOf(to);

/** 出现与消失：在 [from, to) 两拍间显示，进出各淡 dur 帧，返回 0–1。 */
export function presence(f, from, to, dur = 6) {
  const start = frameOf(from);
  const end = to === undefined ? Infinity : frameOf(to);
  return Math.min(progress(f, start, dur), 1 - progress(f, end, dur));
}

/** 镜头内的显示程度：起拍后淡入 fadeIn 帧，止拍前 fadeOut 帧淡出，相邻两段正好交叉淡化。 */
export function span(f, from, to, fadeIn = 8, fadeOut = 6) {
  return Math.min(progress(f, frameOf(from), fadeIn), 1 - progress(f, frameOf(to) - fadeOut, fadeOut));
}

/** 单调三次插值的切线（Fritsch–Carlson）：不越过关键帧的值，同向时不在关键帧处停住。 */
function tangents(ts, vs) {
  const n = ts.length;
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  const m = [0];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m.push(0);
    else {
      const h0 = ts[i] - ts[i - 1];
      const h1 = ts[i + 1] - ts[i];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m.push((w1 + w2) / (w1 / d[i - 1] + w2 / d[i]));
    }
  }
  m.push(0);
  return m;
}

/** 关键帧样条：keys 为 [[t, v], …]（t 递增），曲线经过每个关键帧，两端速度为 0。 */
export function spline(t, keys) {
  const ts = keys.map(key => key[0]);
  const vs = keys.map(key => key[1]);
  if (t <= ts[0]) return vs[0];
  if (t >= ts.at(-1)) return vs.at(-1);
  let i = 0;
  while (ts[i + 1] < t) i++;
  const m = tangents(ts, vs);
  const h = ts[i + 1] - ts[i];
  const s = (t - ts[i]) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
}

/** 机位：keys 为 [拍, x, y, 缩放]；缩放按对数插值，推拉速度才均匀。 */
export function cameraAt(f, keys) {
  const beat = f / BEAT;
  return {
    x: spline(beat, keys.map(k => [k[0], k[1]])),
    y: spline(beat, keys.map(k => [k[0], k[2]])),
    z: Math.exp(spline(beat, keys.map(k => [k[0], Math.log(k[3])]))),
  };
}

/** 世界坐标换屏幕坐标。 */
export const toScreen = (point, cam) => ({ x: (point.x - cam.x) * cam.z + W / 2, y: (point.y - cam.y) * cam.z + H / 2 });

/** 世界层的变换：先移到画面中心，再缩放，再把机位中心移到原点。 */
export const worldTransform = cam => `translate(${W / 2}px, ${H / 2}px) scale(${cam.z}) translate(${-cam.x}px, ${-cam.y}px)`;

/**
 * 沿关键帧移动：keys 为 [拍, x, y, 方式?]，方式写在到达的关键帧上。
 * walk 匀速走，hop 小跳（高 70），jump 大跳（高 260）；返回位置、离地高度和是否在走。
 */
export function travel(f, keys) {
  const beat = f / BEAT;
  if (beat <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], lift: 0, walking: false, airborne: false };
  for (let i = 0; i < keys.length - 1; i++) {
    const [b0, x0, y0] = keys[i];
    const [b1, x1, y1, mode] = keys[i + 1];
    if (beat >= b1) continue;
    const p = (beat - b0) / (b1 - b0);
    if (!mode) return { x: x0, y: y0, lift: 0, walking: false, airborne: false };
    if (mode === 'walk') return { x: lerp(x0, x1, p), y: lerp(y0, y1, p), lift: 0, walking: true, airborne: false };
    const height = mode === 'jump' ? 260 : 70;
    const e = mode === 'jump' ? easeInOut(p) : p;
    return { x: lerp(x0, x1, e), y: lerp(y0, y1, e), lift: Math.sin(Math.PI * p) * height, walking: false, airborne: true };
  }
  const last = keys.at(-1);
  return { x: last[1], y: last[2], lift: 0, walking: false, airborne: false };
}

/** 原地跳：每个落地拍之前半拍起跳，返回离地高度。 */
export function hopLift(f, beats, height = 46) {
  for (const b of beats) {
    const p = progress(f, frameOf(b - 0.5), BEAT / 2);
    if (p > 0 && p < 1) return Math.sin(Math.PI * p) * height;
  }
  return 0;
}

/** 落地压扁：落地后几帧内纵向压扁再弹回，返回纵向缩放。 */
export function landSquash(f, beats) {
  for (const b of beats) {
    const p = progress(f, frameOf(b), 8);
    if (p > 0 && p < 1) return 1 - 0.14 * Math.sin(Math.PI * p);
  }
  return 1;
}

/** 逐字出现：在 [from, to) 两拍内把 total 个字匀速打出，返回已出现的字数。 */
export const typedCount = (f, [from, to], total) => Math.round(clamp01((f - frameOf(from)) / (frameOf(to) - frameOf(from))) * total);

/** 计数滚动：从 a 滚到 b，返回取整后的值。 */
export const countTo = (a, b, p) => Math.round(lerp(a, b, easeOut(clamp01(p))));
