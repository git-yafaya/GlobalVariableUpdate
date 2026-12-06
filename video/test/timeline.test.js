// 时间表自检：镜头首尾相接，切换和动作落在整拍上，机位与配乐段落覆盖全片。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAT, PROMO, TUTORIAL, frameOf } from '../src/timeline.js';

const isBeat = n => Number.isInteger(n) && frameOf(n) % BEAT === 0;
const numbers = value => (typeof value === 'number' ? [value] : Array.isArray(value) ? value.flatMap(numbers) : []);

for (const [name, video] of Object.entries({ PROMO, TUTORIAL })) {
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

test('TUTORIAL：点击在整拍上、按时间排好，相邻两次至少隔一拍', () => {
  const events = TUTORIAL.cursor;
  events.forEach((event, i) => {
    assert.ok(isBeat(event.at), `${event.click ?? event.drag} @ ${event.at}`);
    if (event.drag) assert.ok(isBeat(event.until) && event.until > event.at);
    if (i > 0) {
      const prev = events[i - 1];
      assert.ok(event.at - (prev.until ?? prev.at) >= 1, `${event.click ?? event.drag} 离上一次太近`);
    }
  });
  for (const [from, to, target] of TUTORIAL.rings) assert.ok(isBeat(from) && isBeat(to) && from < to, target);
});
