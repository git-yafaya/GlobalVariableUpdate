// 整理回复排版的测试：三项规则各自的效果，以及代码块、补丁、HTML 标签不被改动。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyText } from '../src/tidy.js';

const run = (text, key) => tidyText(text, rule => rule === key);

test('字面 \\n 转为换行，后面已有真换行时只算一个', () => {
  assert.equal(run('甲\\n乙\\n\n丙', 'gvu_tidy_newlines'), '甲\n乙\n丙');
});

test('HTML 注释单独成行，连着的两段注释之间不多出空行', () => {
  assert.equal(run('正文<!-- 甲 --><!-- 乙 -->结尾', 'gvu_tidy_comments'), '正文\n<!-- 甲 -->\n<!-- 乙 -->\n结尾');
});

test('自定义标签各占一行；单行值标签整块保留，常见 HTML 标签和注释里的标签不拆', () => {
  assert.equal(run('<状态><心情>好</心情>说<b>重</b>话<!-- <x> --></状态>', 'gvu_tidy_tags'), '<状态>\n<心情>好</心情>\n说<b>重</b>话<!-- <x> -->\n</状态>');
});

test('代码块和补丁标签里的内容不动，补丁标签本身照常各占一行', () => {
  const code = '```js\nconst a = "x\\n";<tag>\n```';
  const patch = '[{"value":"<x>\\n"}]';
  assert.equal(tidyText(`${code}<JSONPatch>${patch}</JSONPatch>`), `${code}\n<JSONPatch>\n${patch}\n</JSONPatch>`);
});

test('MVU 的更新块内容不动', () => {
  const update = `<UpdateVariable>\n<Analyze>甲\\n乙</Analyze>_.set('a', "x\\n<b1>");\n</UpdateVariable>`;
  assert.equal(tidyText(`剧情${update}`), `剧情\n${update}`);
});
