// 时间表自检：镜头首尾相接，切换和动作落在整拍上，机位与配乐段落覆盖全片。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAT, PROMO, TUTORIAL, frameOf } from '../src/timeline.js';
import { FEATURES } from '../src/timeline-features.js';

const isBeat = n => Number.isInteger(n) && frameOf(n) % BEAT === 0;
const numbers = value => (typeof value === 'number' ? [value] : Array.isArray(value) ? value.flatMap(numbers) : []);

for (const [name, video] of Object.entries({ PROMO, TUTORIAL, FEATURES })) {
  test(`${name}：镜头首尾相接，切换在整拍上`, () => {
    let expected = 0;
    for (const shot of video.shots) {
      assert.equal(shot.from, expected, shot.id);
      assert.ok(isBeat(shot.from) && isBeat(shot.to), shot.id);
      expected = shot.to;
    }
    assert.equal(expected, video.beats);
  });

  test(`${name}：关键动作都在整拍上且在片长内`, () => {
    for (const [key, value] of Object.entries(video.at)) {
      for (const n of numbers(value)) {
        assert.ok(isBeat(n), `${key} = ${n} 不在整拍上`);
        assert.ok(n >= 0 && n <= video.beats, `${key} = ${n} 超出片长`);
      }
    }
  });

  test(`${name}：机位关键帧递增且在片长内`, () => {
    const beats = video.camera.map(key => key[0]);
    beats.forEach((b, i) => i > 0 && assert.ok(b > beats[i - 1], `机位第 ${i} 帧没有递增`));
    assert.ok(beats.at(-1) <= video.beats);
  });

  test(`${name}：配乐段落覆盖全片，和弦每小节一个`, () => {
    const { sections, chords, streams } = video.music;
    assert.equal(sections[0].from, 0);
    sections.forEach((s, i) => i > 0 && assert.equal(s.from, sections[i - 1].to));
    assert.equal(sections.at(-1).to, video.beats);
    assert.equal(chords.length, video.beats / 4);
    for (const [from, to] of streams) assert.ok(isBeat(from) && isBeat(to) && from < to);
  });
}

test('PROMO：Clawd 的每次移动落地在整拍上', () => {
  const keys = PROMO.clawd;
  keys.forEach((key, i) => {
    assert.ok(isBeat(key[0]), `第 ${i} 个关键帧 ${key[0]}`);
    if (i > 0) assert.ok(key[0] > keys[i - 1][0]);
  });
});

for (const [name, video] of Object.entries({ TUTORIAL, FEATURES })) {
  test(`${name}：点击、播放和高亮都在整拍上，相邻两次点击至少隔一拍`, () => {
    video.taps.forEach(([beat, id], i) => {
      assert.ok(isBeat(beat), id);
      if (i > 0) assert.ok(beat - video.taps[i - 1][0] >= 1, `${id} 离上一次太近`);
    });
    for (const [from, to, id] of [...video.plays, ...video.rings]) assert.ok(isBeat(from) && isBeat(to) && from < to, id);
  });
}

test('FEATURES：镜头里的动作都在本镜头内', () => {
  for (const shot of FEATURES.shots) {
    const beats = [...Object.values(shot.taps ?? {}), ...Object.values(shot.shows ?? {}), ...[...(shot.plays ?? []), ...(shot.rings ?? [])].flatMap(([from, to]) => [from, to])];
    for (const beat of beats) assert.ok(beat >= 0 && beat <= shot.beats, `${shot.id}：第 ${beat} 拍`);
  }
});

test('FEATURES：每章都从小节线开始，配乐换段与章节卡对齐', () => {
  for (const beat of FEATURES.at.cards) assert.equal(beat % 4, 0, `第 ${beat} 拍`);
});
