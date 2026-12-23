// 截取视频要用的真实画面：在独立的空白酒馆里真实操作一遍，每一步截一张两倍清晰度的图。
// 用法：npm run capture -- <SillyTavern 目录> [tutorial|features]，不写名称时两支都截。
// 图片写到 public/capture/<名称>/，各目标的位置写到 src/capture/<名称>.json。
import { recordFeatures } from './features.js';
import { capture } from './session.js';
import { recordTutorial } from './tutorial.js';

const VIDEOS = { tutorial: recordTutorial, features: recordFeatures };
const [tavernDir, only] = process.argv.slice(2);
if (!tavernDir || (only && !VIDEOS[only])) throw new Error('用法：npm run capture -- <SillyTavern 目录> [tutorial|features]');
for (const name of only ? [only] : Object.keys(VIDEOS)) await capture(tavernDir, name, VIDEOS[name]);
