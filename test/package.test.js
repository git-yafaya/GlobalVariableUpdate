// GVU 包测试：打包结果可通过校验，不合格的包被整包拒绝，重名改名与作用阶段正确。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPackage, claimFreeName, fileNameProblem, nameKey, regexStage, validatePackage } from '../src/package.js';

const STRUCTURE = JSON.stringify({ a: 'int' });

function nativeWorldbook(content = STRUCTURE) {
  return { entries: { 0: { uid: 0, comment: '[GSchema_demo] 结构', content, disable: true } }, originalData: { name: '保留' } };
}

function nativeRegex(name, extra = {}) {
  return { id: 'x', scriptName: name, findRegex: '/<GlobalUpdateVariable_demo>(?:(?!<GlobalUpdateVariable_demo>)[\\s\\S])*?<\\/GlobalUpdateVariable_demo>/g', replaceString: '', placement: [2], ...extra };
}

function demoPackage() {
  return buildPackage(
    { 名称: '示例', 版本: '1.0.0', 作者: '示例作者' },
    [{ name: '示例世界书', data: nativeWorldbook(), regexNames: ['隐藏'] }],
    [nativeRegex('隐藏', { markdownOnly: true, promptOnly: true }), nativeRegex('美化')],
  );
}

test('打包结果通过校验，世界书保留顶层字段', () => {
  const result = validatePackage(JSON.parse(JSON.stringify(demoPackage())));
  assert.equal(result.ok, true, result.errors?.join('\n'));
  assert.deepEqual(result.pkg.世界书[0].内容.originalData, { name: '保留' });
});

test('不合格的包被整包拒绝并列出原因', () => {
  const cases = [
    [pkg => delete pkg.gvu包, '不是 GVU 包'],
    [pkg => (pkg.gvu包 = 2), '格式版本'],
    [pkg => (pkg.正则[1].scriptName = '隐藏'), '重复'],
    [pkg => (pkg.正则[1].scriptName = '\u200b美化'), '零宽空格'],
    [pkg => (pkg.世界书[0].正则 = ['不存在']), '不在包内'],
    [pkg => (pkg.世界书[0].内容 = { 条目: {} }), '缺少 entries'],
    [pkg => (pkg.世界书[0].名称 = 'a/b'), '文件名'],
    [pkg => (pkg.世界书[0].内容.entries[0].content = '{"a":"float"}'), '不合格'],
    [pkg => delete pkg.正则[0].placement, 'placement'],
    [pkg => (pkg.正则[0].placement = [99]), 'placement'],
    [pkg => (pkg.正则[0].markdownOnly = 'false'), '布尔值'],
    [pkg => (pkg.正则[0].trimStrings = 'x'), 'trimStrings'],
    [pkg => (pkg.世界书[0].内容.entries[1] = null), '不是对象'],
    [pkg => (pkg.世界书[0].内容.entries[1] = { key: 'a' }), 'key'],
    [pkg => (pkg.世界书[0].名称 = 'AUX'), '保留'],
    [pkg => (pkg.世界书[0].名称 = '长'.repeat(84)), '过长'],
    [pkg => (pkg.名称 = '__proto__'), '包名'],
    [pkg => (pkg.世界书[0].内容.deep = JSON.parse('['.repeat(80) + ']'.repeat(80))), '嵌套'],
    [pkg => (pkg.世界书[0].内容.entries[1] = { ...pkg.世界书[0].内容.entries[0], uid: 1 }), 'ID 重复'],
  ];
  for (const [mutate, expected] of cases) {
    const pkg = demoPackage();
    mutate(pkg);
    const result = validatePackage(pkg);
    assert.equal(result.ok, false, expected);
    assert.match(result.errors.join('\n'), new RegExp(expected));
  }
  const same = demoPackage();
  same.世界书.push({ ...same.世界书[0], 名称: '示例世界书' });
  assert.match(validatePackage(same).errors.join('\n'), /世界书名称“示例世界书”重复/);
  assert.equal(validatePackage(demoPackage()).ok, true, '替换内容为空属于合法值');
});

test('重名时追加编号，计入本次已占用的名称且不区分大小写', () => {
  const taken = new Set(['示例', '示例_2', 'abc'].map(nameKey));
  assert.equal(claimFreeName('示例', taken), '示例_3');
  assert.equal(claimFreeName('示例', taken), '示例_4');
  assert.equal(claimFreeName('ABC', taken), 'ABC_2');
  assert.equal(claimFreeName('新的', taken), '新的');
});

test('正则作用阶段', () => {
  assert.equal(regexStage({ markdownOnly: true, promptOnly: true }), '显示和提示词，不改写正文');
  assert.equal(regexStage({ markdownOnly: true }), '仅显示');
  assert.equal(regexStage({ promptOnly: true }), '仅提示词');
  assert.equal(regexStage({}), '直接改写保存的正文');
});

test('校验通过后补齐正则缺少的字段，保留未知字段', () => {
  const pkg = demoPackage();
  pkg.正则[1].extra = { 保留: true };
  const regex = validatePackage(pkg).pkg.正则[1];
  assert.deepEqual(regex.trimStrings, []);
  assert.equal(regex.markdownOnly, false);
  assert.deepEqual(regex.extra, { 保留: true });
});

test('名称比较与 SillyTavern 一致：不区分大小写和重音', () => {
  assert.equal(nameKey('Café'), nameKey('cafe'));
  assert.equal(fileNameProblem('普通名称'), null);
  assert.match(fileNameProblem('a:b'), /字符/);
});

test('补齐酒馆助手读取世界书所需的 key 和 keysecondary', () => {
  const entry = validatePackage(demoPackage()).pkg.世界书[0].内容.entries[0];
  assert.deepEqual([entry.key, entry.keysecondary], [[], []]);
});

test('旧包缺少 uid 时用数字键补齐，已有 uid 保留，键可以与 uid 不同', () => {
  const pkg = demoPackage();
  const raw = pkg.世界书[0].内容.entries;
  delete raw[0].uid;
  raw[1] = { uid: 7 };
  raw.extra = { uid: '8' };
  const { pkg: normalized } = validatePackage(pkg);
  const entries = normalized.世界书[0].内容.entries;
  assert.deepEqual([entries[0].uid, entries[1].uid, entries.extra.uid], [0, 7, '8']);
  assert.equal(Object.hasOwn(raw[0], 'uid'), false);
});

test('条目 uid 不合法、缺失且无法推断、补齐后与别条冲突时拒绝整包', () => {
  for (const entries of [
    { a: {} }, { 1: { uid: '' } }, { 1: { uid: null } }, { 1: { uid: -1 } }, { 1: { uid: 1.5 } },
    { 1: { uid: true } }, { 1: { uid: '9007199254740992' } }, { 1: {}, 2: { uid: 1 } }, { a: { uid: 7 }, b: { uid: '7' } },
  ]) {
    const pkg = demoPackage();
    pkg.世界书[0].内容.entries = entries;
    const result = validatePackage(pkg);
    assert.equal(result.ok, false, JSON.stringify(entries));
    assert.match(result.errors.join('\n'), /uid/);
  }
});

test('名称归一与 SillyTavern 相同：日文浊点不归为同名；改名结果须可用作文件名', () => {
  assert.notEqual(nameKey('カ'), nameKey('ガ'));
  const long = 'a'.repeat(240);
  const taken = new Set([nameKey(long)]);
  assert.equal(claimFreeName(long, taken, candidate => !fileNameProblem(candidate)), `${long}_2`);
  const full = new Set(Array.from({ length: 999 }, (_v, index) => nameKey(index === 0 ? 'x' : `x_${index + 1}`)));
  assert.equal(claimFreeName('x', full), null);
});

test('改名后的最终世界书名按实际长度检查，不再重复预留编号的长度', () => {
  const name = 'a'.repeat(246);
  assert.equal(fileNameProblem(name), null, '包中的名称预留编号长度后仍可用');
  assert.equal(fileNameProblem(`${name}_2`, { reserveSuffix: false }), null, '实际 253 字节的文件名可用');
  assert.equal(fileNameProblem(`${name}_2`), '过长');
});
