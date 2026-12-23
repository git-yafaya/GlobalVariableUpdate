// 教程画面的排片：由时间表和截图清单算出每一帧该放哪张截图、光标在哪几帧停在哪里。纯函数，由 test/screen.test.js 自检。
import capture from '../capture.json' with { type: 'json' };
import { TUTORIAL, frameOf } from '../timeline.js';
import { progress } from './motion.js';

const HOVER_FRAMES = 7; // 点下之前先放悬停的那张
const PRESS_FRAMES = 2; // 按下后界面才变化
const FADE_FRAMES = 5;

/** 逐张播放的张数。 */
export const playCount = (frames, id) => frames.filter(name => name.startsWith(`${id}-`) && /^\d+$/.test(name.slice(id.length + 1))).length;

/** 全片的截图顺序：[{frame, id, cut}]，cut 为直接切换、不淡入。 */
export function buildScreens(video, { frames }) {
  const screens = [
    ...video.shows.map(([beat, id]) => ({ frame: frameOf(beat), id })),
    ...video.taps.flatMap(([beat, id]) => [
      { frame: frameOf(beat) - HOVER_FRAMES, id: `${id}-hover` },
      { frame: frameOf(beat) + PRESS_FRAMES, id },
    ]),
    ...video.plays.flatMap(([from, to, id]) => {
      const count = playCount(frames, id);
      return Array.from({ length: count }, (_, i) => ({ frame: Math.round(frameOf(from) + ((frameOf(to) - frameOf(from)) * i) / count), id: `${id}-${i}`, cut: true }));
    }),
  ];
  return screens.sort((a, b) => a.frame - b.frame);
}

const SCREENS = buildScreens(TUTORIAL, capture);

/** 帧 f 的画面：当前一张、垫在下面的上一张和淡入进度。 */
export function screenAt(f) {
  const index = Math.max(0, SCREENS.findLastIndex(screen => screen.frame <= f));
  const { id, frame, cut } = SCREENS[index];
  const fade = cut || index === 0 ? 1 : progress(f + 1, frame, FADE_FRAMES);
  return { current: id, previous: fade < 1 ? SCREENS[index - 1].id : null, fade };
}

/** 目标在截图里的位置：高亮用的标记，或某次点击的目标。 */
export function targetRect({ marks, taps }, name) {
  const rect = marks[name] ?? taps[name];
  if (!rect) throw new Error(`截图清单里没有“${name}”的位置`);
  return rect;
}

/** 光标要停的位置：每次点击，以及拖动包文件的起点和落点。 */
export function cursorStops(video, manifest, file) {
  const stop = (beat, kind, rect) => ({ frame: frameOf(beat), kind, x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
  const [grab, release] = video.at.drag;
  return [...video.taps.map(([beat, id]) => stop(beat, 'tap', targetRect(manifest, id))), stop(grab, 'drag', file), stop(release, 'drop', targetRect(manifest, 'drop'))].sort((a, b) => a.frame - b.frame);
}
