// 三支视频：宣传片、新手教程和全功能讲解，均为 1920×1080、30 fps。
import { Composition } from 'remotion';
import { Features } from './Features.jsx';
import { Promo } from './Promo.jsx';
import { Tutorial } from './Tutorial.jsx';
import { FPS, H, PROMO, TUTORIAL, W, frameOf } from './timeline.js';
import { FEATURES } from './timeline-features.js';

export const Root = () => (
  <>
    <Composition id="Promo" component={Promo} durationInFrames={frameOf(PROMO.beats)} fps={FPS} width={W} height={H} />
    <Composition id="Tutorial" component={Tutorial} durationInFrames={frameOf(TUTORIAL.beats)} fps={FPS} width={W} height={H} />
    <Composition id="Features" component={Features} durationInFrames={frameOf(FEATURES.beats)} fps={FPS} width={W} height={H} />
  </>
);
