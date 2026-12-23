// 教程排片自检：用到的截图都截了、先后顺序与真实操作一致，点击和高亮的位置都在画面里且不被字幕挡住。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import capture from '../src/capture.json' with { type: 'json' };
import { cameraAt, toScreen } from '../src/lib/motion.js';
import { buildScreens, cursorStops, targetRect } from '../src/lib/screen.js';
import { TUTORIAL, W, frameOf } from '../src/timeline.js';

const CAPTION_TOP = 950;
const MARGIN = 6;
// 目标与字幕之间至少留的空
const CAPTION_GAP = 30;
const { window: WIN } = TUTORIAL;

/** 目标在某帧的画面上占的范围。 */
function onScreen(rect, frame) {
  const cam = cameraAt(frame, TUTORIAL.camera);
  const origin = { x: WIN.x + rect.x, y: WIN.y + WIN.bar + rect.y };
  return [toScreen(origin, cam), toScreen({ x: origin.x + rect.w, y: origin.y + rect.h }, cam)];
}
function assertVisible(rect, frame, name) {
  const [from, to] = onScreen(rect, frame);
  const box = `${name} @ ${frame / 15} 拍：${[from.x, from.y, to.x, to.y].map(Math.round)}`;
  assert.ok(from.x >= MARGIN && to.x <= W - MARGIN && from.y >= MARGIN && to.y <= CAPTION_TOP - CAPTION_GAP, box);
}

test('截图按真实操作的先后出现，没有漏用或缺失', () => {
  const screens = buildScreens(TUTORIAL, capture);
  assert.deepEqual(screens.map(screen => screen.id), capture.frames);
  screens.forEach((screen, i) => i > 0 && assert.ok(screen.frame > screens[i - 1].frame, screen.id));
});

test('每次点击时目标都在画面里', () => {
  for (const [beat, id] of TUTORIAL.taps) assertVisible(targetRect(capture, id), frameOf(beat), id);
});

test('高亮期间目标都在画面里', () => {
  for (const [from, to, name] of TUTORIAL.rings) for (const beat of [from + 0.5, (from + to) / 2, to]) assertVisible(targetRect(capture, name), frameOf(beat), name);
});

test('包文件拖动的起点和落点都在画面里', () => {
  const stops = cursorStops(TUTORIAL, capture, { x: 1632, y: 360, w: 96, h: 118 }).filter(stop => stop.kind !== 'tap');
  assert.deepEqual(stops.map(stop => stop.kind), ['drag', 'drop']);
  for (const stop of stops) assertVisible({ x: stop.x - 48, y: stop.y - 59, w: 96, h: 118 }, stop.frame, stop.kind);
});
