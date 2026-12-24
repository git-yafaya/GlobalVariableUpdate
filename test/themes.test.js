import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOEL_FRAME } from '../src/ui/noel-style.js';
import { THEMES, contrast, contrastFailures, deriveTheme, lightness, mix } from '../src/ui/themes.js';

for (const [id, theme] of Object.entries(THEMES)) {
  test(`主题 ${theme.name} 的对比度达标`, () => {
    const failures = contrastFailures(theme);
    assert.deepEqual(failures, [], `${id}: ${failures.join('; ')}`);
  });
}

test('圣诞主题外框的对比度达标', () => {
  assert.deepEqual(contrastFailures(NOEL_FRAME), []);
});

test('mix 两端取到原色，同色混合不变', () => {
  assert.equal(mix('#000000', '#ffffff', 0), '#000000');
  assert.equal(mix('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mix('#2d5f4f', '#2d5f4f', 0.5), '#2d5f4f');
});

// 种子取自酒馆自带主题：面板底色、正文色、引用色
const DARK_SEEDS = { bg: '#171717', fg: '#dcdcd2', accent: '#e18a24' };
const LIGHT_SEEDS = { bg: '#ffffff', fg: '#2d2d2d', accent: '#537ec5' };

test('跟随酒馆：深色种子推导出的主题对比度达标，各层由暗到亮', () => {
  const theme = deriveTheme(DARK_SEEDS);
  assert.ok(theme);
  assert.equal(theme.scheme, 'dark');
  assert.equal(theme.bg, DARK_SEEDS.bg);
  assert.equal(theme.accent, DARK_SEEDS.accent);
  const [sunken, bg, surface, hover] = [theme.sunken, theme.bg, theme.surface, theme.hover].map(lightness);
  assert.ok(sunken < bg && bg < surface && surface < hover, '灰度下层次应清楚');
});

test('跟随酒馆：浅色种子的强调色看不清时向墨色加深，卡片比底色亮、悬停比卡片暗', () => {
  const theme = deriveTheme(LIGHT_SEEDS);
  assert.ok(theme);
  assert.equal(theme.scheme, 'light');
  assert.notEqual(theme.accent, LIGHT_SEEDS.accent);
  assert.ok(contrast(theme.accent, theme.bg) >= 4.5);
  assert.ok(lightness(theme.sunken) < lightness(theme.bg));
  assert.ok(lightness(theme.hover) < lightness(theme.surface));
});

test('跟随酒馆：正文对悬停或选中层不够清楚时调整正文色', () => {
  const seeds = { bg: '#172437', fg: '#e5afa2', accent: '#c5cace' };
  const theme = deriveTheme(seeds);
  assert.ok(theme);
  assert.notEqual(theme.fg, seeds.fg);
  assert.deepEqual(contrastFailures(theme), []);
});

test('跟随酒馆：怎么调都看不清时返回 null，由调用方退回自带主题', () => {
  assert.equal(deriveTheme({ bg: '#808080', fg: '#8a8a8a', accent: '#858585' }), null);
});
