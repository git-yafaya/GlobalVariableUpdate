// 截屏视频排片自检：用到的截图都截了、先后顺序与真实操作一致，点击和高亮的位置都在画面里且不被字幕挡住。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import featuresCapture from '../src/capture/features.json' with { type: 'json' };
import tutorialCapture from '../src/capture/tutorial.json' with { type: 'json' };
import { cameraAt, toScreen } from '../src/lib/motion.js';
import { buildScreens, cursorStops, targetRect } from '../src/lib/screen.js';
import { TUTORIAL, W, frameOf } from '../src/timeline.js';
import { FEATURES, PHONES } from '../src/timeline-features.js';

const CAPTION_TOP = 950;
const MARGIN = 6;
// 目标与字幕之间至少留的空
const CAPTION_GAP = 30;

/** 断言目标在某帧完整地落在画面里。 */
function assertVisible({ window: win, camera }, rect, frame, name) {
  const cam = cameraAt(frame, camera);
  const origin = { x: win.x + rect.x, y: win.y + win.bar + rect.y };
  const from = toScreen(origin, cam);
  const to = toScreen({ x: origin.x + rect.w, y: origin.y + rect.h }, cam);
  const box = `${name} @ ${frame / 15} 拍：${[from.x, from.y, to.x, to.y].map(Math.round)}`;
  assert.ok(from.x >= MARGIN && to.x <= W - MARGIN && from.y >= MARGIN && to.y <= CAPTION_TOP - CAPTION_GAP, box);
}

for (const [name, video, capture] of [['教程', TUTORIAL, tutorialCapture], ['全功能讲解', FEATURES, featuresCapture]]) {
  test(`${name}：截图按真实操作的先后出现，没有漏用或缺失`, () => {
    const screens = buildScreens(video, capture);
    assert.deepEqual(screens.map(screen => screen.id), capture.frames);
    screens.forEach((screen, i) => i > 0 && assert.ok(screen.frame > screens[i - 1].frame, screen.id));
  });

  test(`${name}：每次点击时目标都在画面里`, () => {
    for (const [beat, id] of video.taps) assertVisible(video, targetRect(capture, id), frameOf(beat), id);
  });

  test(`${name}：高亮期间目标都在画面里`, () => {
    for (const [from, to, target] of video.rings) for (const beat of [from + 0.5, (from + to) / 2, to]) assertVisible(video, targetRect(capture, target), frameOf(beat), target);
  });
}

test('教程：包文件拖动的起点和落点都在画面里', () => {
  const stops = cursorStops(TUTORIAL, tutorialCapture, { x: 1632, y: 360, w: 96, h: 118 }).filter(stop => stop.kind !== 'tap');
  assert.deepEqual(stops.map(stop => stop.kind), ['drag', 'drop']);
  for (const stop of stops) assertVisible(TUTORIAL, { x: stop.x - 48, y: stop.y - 59, w: 96, h: 118 }, stop.frame, stop.kind);
});

test('全功能讲解：手机端用到的截图都截了', () => assert.deepEqual(PHONES, featuresCapture.stills));
