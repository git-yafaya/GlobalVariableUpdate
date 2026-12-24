// 整理 AI 回复的排版：字面 \n 转为换行、HTML 注释单独成行、标签各占一行。纯文本处理，不依赖酒馆。
// 规则取自“y 一串的神秘小手机”脚本的正文修复，另把补丁一并保护起来。

const COMMENT = /<!--[\s\S]*?-->/g;
// 标签名以字母或汉字开头、不跨行，免得把正文里的 <3、a < b 当成标签
const TAG_NAME = '[A-Za-z\\u4e00-\\u9fff][\\w\\u4e00-\\u9fff-]*';
const TAG_ATTRS = '(?:\\s[^<>\\n]*)?';
// 同一行里只装一段文字的标签（<x>值</x>）整块算一个，不拆：酒馆正则常按单行匹配这类值标签
const TAG = new RegExp(`<(${TAG_NAME})${TAG_ATTRS}>[^<>\\n]+</\\1>|</?${TAG_NAME}${TAG_ATTRS}/?>`, 'g');
// 代码块、MVU 的更新块和 GVU 补丁标签里的内容原样保留：补丁是 JSON，往字符串里插入真换行会让它读不出来；
// MVU 的更新块还可能是 _.set 等命令，整段不动
const CODE_OR_PATCH = /(```[\s\S]*?```|(?<=<UpdateVariable>)[\s\S]*?(?=<\/UpdateVariable>)|(?<=<(?:GVU)?JSONPatch>)[\s\S]*?(?=<\/(?:GVU)?JSONPatch>))/i;
// 拆标签时注释也原样保留
const CODE_PATCH_OR_COMMENT = new RegExp(`(${CODE_OR_PATCH.source.slice(1, -1)}|<!--[\\s\\S]*?-->)`, 'i');
// 常见 HTML 标签不拆：正文里夹着它们是为了排版，拆开会乱
const HTML_TAGS = new Set(
  `a abbr audio b bdi bdo big blockquote body br button caption center cite code col colgroup dd del details dfn div dl dt
  em fieldset figcaption figure font footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label
  legend li link main mark meta nav ol optgroup option p pre progress q rp rt ruby s samp script section select small
  source span strike strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr tt u
  ul var video`.split(/\s+/),
);

/** 让每段匹配单独成行：同一行前后还有别的内容就补换行。落在受保护范围里的匹配不动。 */
function putOnOwnLine(text, pattern, protectedPattern, shouldMove = () => true) {
  const ranges = [...text.matchAll(new RegExp(protectedPattern.source, 'gi'))].map(m => [m.index, m.index + m[0].length]);
  const movable = (match, offset) => !ranges.some(([start, end]) => offset >= start && offset < end) && shouldMove(match);
  const sticky = new RegExp(pattern.source, 'y');
  const startsWithTarget = position => {
    sticky.lastIndex = position;
    const next = sticky.exec(text);
    return next !== null && movable(next[0], position);
  };
  return text.replace(pattern, (match, ...args) => {
    const offset = args.at(-2);
    if (!movable(match, offset)) return match;
    const end = offset + match.length;
    const lineBefore = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
    const lineEnd = text.indexOf('\n', end);
    const lineAfter = text.slice(end, lineEnd === -1 ? undefined : lineEnd);
    const before = lineBefore.trim() ? '\n' : '';
    // 后面紧跟另一个要单独成行的目标时由它补换行，免得多出空行
    const nextContent = end + lineAfter.length - lineAfter.trimStart().length;
    const after = lineAfter.trim() && !startsWithTarget(nextContent) ? '\n' : '';
    return before + match + after;
  });
}

const isCustomTag = tag => !HTML_TAGS.has(tag.match(/^<\/?([^\s/>]+)/)[1].toLowerCase());

/** 字面 \n 换成换行；后面已经跟着真换行的只算一个，免得多出空行。 */
const fixLiteralNewlines = text =>
  text.split(CODE_OR_PATCH).map((part, index) => (index % 2 ? part : part.replace(/\\n(\r?\n)?/g, '\n'))).join('');
const isolateComments = text => putOnOwnLine(text, COMMENT, CODE_OR_PATCH);
/** 自定义标签一个占一行；常见 HTML 标签不动。 */
const tagsOnOwnLine = text => putOnOwnLine(text, TAG, CODE_PATCH_OR_COMMENT, isCustomTag);

/** 整理项，按顺序执行。key 是存在脚本变量里的开关名，没设过的默认开启。 */
export const TIDY_RULES = [
  { key: 'gvu_tidy_newlines', label: '\\n 转为换行', run: fixLiteralNewlines },
  { key: 'gvu_tidy_comments', label: 'HTML 注释单独成行', run: isolateComments },
  { key: 'gvu_tidy_tags', label: '标签各占一行', run: tagsOnOwnLine },
];

/** 按开关依次整理正文。 */
export function tidyText(text, enabled = () => true) {
  return TIDY_RULES.filter(rule => enabled(rule.key)).reduce((current, rule) => rule.run(current), text);
}
