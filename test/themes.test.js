import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, contrast } from '../src/ui/themes.js';

// 文字至少 4.5:1（正文 7:1），控件边界与强调色至少 3:1
const RULES = [
  ['fg', ['bg', 'sunken', 'surface', 'hover', 'tint'], 7],
  ['muted', ['bg', 'sunken', 'surface', 'hover'], 4.5],
  ['faint', ['bg', 'surface'], 3],
  ['accent', ['bg', 'sunken', 'surface', 'tint'], 4.5],
  ['onAccent', ['accent'], 4.5],
  ['ok', ['bg', 'surface'], 4.5],
  ['warn', ['bg', 'surface'], 4.5],
  ['err', ['bg', 'surface'], 4.5],
  ['bg', ['err'], 4.5],
];

for (const [id, theme] of Object.entries(THEMES)) {
  test(`主题 ${theme.name} 的对比度达标`, () => {
    const failures = [];
    for (const [fore, backs, min] of RULES) {
      for (const back of backs) {
        const ratio = contrast(theme[fore], theme[back]);
        if (ratio < min) failures.push(`${fore}/${back} ${ratio.toFixed(2)} < ${min}`);
      }
    }
    assert.deepEqual(failures, [], `${id}: ${failures.join('; ')}`);
  });
}
