// 截屏视频的播放：浏览器窗口里的截图、光标、点击波纹和高亮框，由新手教程和全功能讲解共用。
import { Img, staticFile } from 'remotion';
import { BEAT, frameOf } from '../timeline.js';
import { cameraAt, clamp01, easeInOut, lerp, presence, progress, worldTransform } from '../lib/motion.js';
import { buildScreens, cursorStops, screenAt, targetRect } from '../lib/screen.js';
import { Cursor, Paper, Ring, Ripple } from './overlay.jsx';
import { APP_H, APP_W, BrowserWindow } from './tavern.jsx';

const CURSOR_HOME = { x: 1450, y: 620 };
const MOVE_FRAMES = 22;
const ARRIVE_EARLY = 9; // 比点下早到，留出悬停的画面

/** 光标位置和透明度：在相邻两次点击之间缓动移动，略带弧度；拖动时一直按住。 */
function cursorAt(stops, f) {
  const first = stops[0];
  const last = stops.at(-1);
  const opacity = Math.min(progress(f, first.frame - MOVE_FRAMES - 12, 10), 1 - progress(f, last.frame + BEAT * 2, 10));
  let from = { ...CURSOR_HOME, frame: -Infinity };
  for (const to of stops) {
    if (f < to.frame) {
      const dragging = from.kind === 'drag';
      const end = to.frame - (dragging ? 2 : ARRIVE_EARLY);
      const start = dragging ? from.frame + 3 : Math.max(from.frame + 4, end - MOVE_FRAMES);
      const e = easeInOut(clamp01((f - start) / Math.max(1, end - start)));
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const bend = Math.sin(Math.PI * e) * 0.08;
      return { x: lerp(from.x, to.x, e) - dy * bend, y: lerp(from.y, to.y, e) + dx * bend, press: dragging ? 1 : 0, opacity };
    }
    from = to;
  }
  return { x: last.x, y: last.y, press: 0, opacity };
}

/** 点下的瞬间：按下再弹起。 */
const pressAt = (stops, f) => stops.reduce((max, stop) => Math.max(max, stop.kind === 'drop' ? 0 : 1 - Math.abs(f - stop.frame - 2) / 3), 0);

/** 窗口里的截图：上一张垫底，当前一张淡入。 */
function Screen({ screens, folder, f }) {
  const { current, previous, fade } = screenAt(screens, f);
  return [previous, current].map(
    (id, i) => id && <Img key={id} src={staticFile(`capture/${folder}/${id}.webp`)} style={{ position: 'absolute', inset: 0, width: APP_W, height: APP_H, opacity: i ? fade : 1 }} />,
  );
}

/**
 * 一支截屏视频的窗口和指针层，随机位移动。
 * @param {object} video 时间表
 * @param {object} manifest 截图清单（src/capture/ 下的 JSON）
 * @param {string} folder 截图目录名
 * @param {object} [file] 片中要拖的文件在窗口坐标里的位置
 * @returns 组件 {f, under, over}：under、over 收到光标位置，画在光标的下面和上面
 */
export function createPlayer(video, manifest, folder, file) {
  const screens = buildScreens(video, manifest);
  const stops = cursorStops(video, manifest, file);
  const { window: win } = video;
  return function Player({ f, under, over }) {
    const cursor = cursorAt(stops, f);
    return (
      <div style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: worldTransform(cameraAt(f, video.camera)) }}>
        <Paper />
        <div style={{ position: 'absolute', left: win.x, top: win.y }}>
          <BrowserWindow>
            <Screen screens={screens} folder={folder} f={f} />
          </BrowserWindow>
        </div>
        <div style={{ position: 'absolute', left: win.x, top: win.y + win.bar }}>
          {video.rings.map(([from, to, name]) => (
            <Ring key={`${from}${name}`} rect={targetRect(manifest, name)} visible={presence(f, from, to, 6)} pulse={(f - frameOf(from)) / 30} />
          ))}
          {under?.(cursor)}
          {stops.map(stop => stop.kind === 'tap' && <Ripple key={stop.frame} x={stop.x} y={stop.y} p={progress(f, stop.frame, 14)} />)}
          <Cursor x={cursor.x} y={cursor.y} press={Math.max(cursor.press, pressAt(stops, f))} opacity={cursor.opacity} />
          {over?.(cursor)}
        </div>
      </div>
    );
  };
}
