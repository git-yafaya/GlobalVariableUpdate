// 假数据自检：各楼数值由补丁算出，与正文写到的花费一致；逐字出现不丢字。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as sim from '../src/lib/sim.js';

test('金币的变化与正文里写的花费一致', () => {
  const { SPENT } = sim;
  assert.equal(sim.FLOOR2.金币, sim.TRIP_INIT.金币 - SPENT.reply1[0]);
  assert.ok(sim.REPLY1.includes(`${SPENT.reply1[1]}枚金币`));
  assert.equal(sim.FLOOR2_SWIPE2.金币, sim.TRIP_INIT.金币 - SPENT.reply2[0]);
  assert.ok(sim.REPLY2.includes(`${SPENT.reply2[1]}枚金币`));
  assert.equal(sim.FLOOR4.金币, sim.FLOOR2.金币 - SPENT.reply4[0]);
  assert.ok(sim.REPLY4.includes(`${SPENT.reply4[1]}枚金币`));
});

test('补丁不改原数据，数组 add 追加到末尾', () => {
  const before = structuredClone(sim.TRIP_INIT);
  const after = sim.applyPatch(sim.TRIP_INIT, sim.REPLY1_PATCH);
  assert.deepEqual(sim.TRIP_INIT, before);
  assert.deepEqual(after.背包, ['干粮', '水壶', '旧地图']);
  assert.equal(after.行程.地点, '灰石镇');
  assert.equal(sim.FLOOR2_EDITED.金币, sim.EDITED_GOLD);
  assert.throws(() => sim.applyPatch({}, [{ op: 'move', path: '/a' }]));
});

test('更新块首尾带 ID，每条补丁一行', () => {
  const lines = sim.updateBlock('trip', sim.REPLY1_PATCH);
  assert.equal(lines[0], '<GlobalUpdateVariable_trip>');
  assert.equal(lines.at(-1), '</GlobalUpdateVariable_trip>');
  assert.equal(lines.filter(line => line.includes('"op"')).length, sim.REPLY1_PATCH.length);
  assert.ok(lines[3].endsWith(',') && !lines[5].endsWith(','));
});

test('正文拆段与逐字截断', () => {
  const segs = sim.segments('*走了半日。*\n“到了。”好');
  assert.deepEqual(segs.map(s => s.kind), ['em', 'br', 'q', 'text']);
  assert.equal(sim.visibleLength('*走了半日。*\n“到了。”好'), 5 + 5 + 1);
  const cut = sim.cutSegments(segs, 6);
  assert.deepEqual(cut.map(s => s.text), ['走了半日。', '', '“']);
  assert.equal(sim.cutSegments(segs, 99).map(s => s.text).join(''), '走了半日。“到了。”好');
});
