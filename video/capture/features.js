// 全功能讲解的截屏流程：按面板各页逐个操作，每个功能一小段。片子开始前的安装、导入和第一轮对话只操作、不截图。
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BOOK_NAME, REPLY1, REPLY1_PATCH, TRIP_ID, USER1, updateBlock } from '../src/lib/sim.js';
import { CAMP, CAMPING, INN, LORE, LORE_BOOK, NIGHT, PACKAGES, SMITH, USER_NIGHT, USER_SMITH } from './demo-features.js';
import { MODELS } from './demo.js';
import { DEMO_API, gvu } from './session.js';

const PHONE = { width: 390, height: 844, deviceScaleFactor: 3 };
const nav = text => ({ text, in: '.panel .nav' });
const inPanel = text => ({ text, in: '.panel' });
const inMenu = text => ({ text, in: '.panel .pop' });
const inDialog = text => ({ text, in: '.dialog' });
const toggle = label => gvu(`.switch[aria-label="${label}"]`);
const button = label => gvu(`button[aria-label="${label}"]`);
const TOAST = '#gvu-toast-host >>> .toast';

/** 等提示自己消失，免得留在下一段的画面上。 */
const toastGone = s => s.page.waitForSelector(TOAST, { hidden: true, timeout: 20_000 });

/** 一条回复里各本世界书的更新块。 */
const blocksOf = ({ trip, inn }) => [updateBlock(TRIP_ID, trip), ...(inn.length ? [updateBlock(INN.id, inn)] : [])];

/** 开启这些全局世界书，等 GVU 读完。 */
async function mount(s, names) {
  await s.page.evaluate(list => TavernHelper.rebindGlobalWorldbooks(list), names);
  await sleep(1200);
}

/** 片子开始前：装好脚本，导入三个包，开启世界书，聊过一轮，再关掉其中一本。 */
async function setup(s) {
  const { page } = s;
  s.quiet = true;
  await s.install();
  await page.evaluate(({ name, book }) => {
    const { getRequestHeaders } = SillyTavern.getContext();
    return fetch('/api/worldinfo/edit', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name, data: book }) });
  }, { name: LORE_BOOK, book: LORE });
  await s.openPanel('open');
  await s.tap('toPackage', nav('GVU 包'));
  for (const pack of PACKAGES) {
    await s.dropPackage(pack);
    await s.tap('import', gvu('.foot .btn.is-primary'), { ready: inPanel('已全部导入') });
    await s.tap('done', inPanel('完成'));
  }
  await s.closePanel('close');
  await page.evaluate(() => SillyTavern.getContext().updateWorldInfoList?.());
  await mount(s, [BOOK_NAME, INN.name, CAMP.name, LORE_BOOK]);
  await s.tap('focus', '#send_textarea');
  await page.keyboard.type(USER1);
  await s.tap('send', '#send_but');
  await s.reply('reply', REPLY1, [updateBlock(TRIP_ID, REPLY1_PATCH)]);
  await s.statusReady('status', 95);
  await mount(s, [BOOK_NAME, INN.name, LORE_BOOK]);
  await s.tap('focus', '#send_textarea');
  await page.keyboard.type(USER_NIGHT);
  s.quiet = false;
}

/** 一、自动结算：回复、整理排版、多本世界书各写各的、换候选回退。 */
async function settle(s) {
  await s.page.mouse.move(1450, 620);
  await s.snap('home');
  await s.tap('send', '#send_but', { wait: 700 });
  await s.reply('reply', NIGHT.text, blocksOf(NIGHT));
  await s.statusReady('status', NIGHT.gold);
  await s.markStatus('innStatus', 'lodging');
  await s.snap('status');
  await s.mark('text', '#chat .last_mes .mes_text');
  await s.mark('rejected', TOAST);
  await toastGone(s);
  await s.tap('swipeTo2', '#chat .last_mes .swipe_right', { wait: 700 });
  await s.reply('reply2', CAMPING.text, blocksOf(CAMPING));
  await s.statusReady('status2', CAMPING.gold);
  await s.snap('status2');
  await s.tap('swipeTo1', '#chat .last_mes .swipe_left', { wait: 1500 });
  await s.statusReady('status', NIGHT.gold);
}

/** 二、变量页：查看、编辑、校验、差异、源码、维护、清除。 */
async function variables(s) {
  const { page } = s;
  await s.openPanel('panelOpen');
  await s.mark('ids', gvu('.nav-subs'));
  await s.tap('toInn', nav(INN.id));
  await s.tap('toTrip', nav(TRIP_ID));
  await s.mark('floor', gvu('.bar .badge'));
  await s.mark('tree', gvu('.dv'));
  await s.tap('editMode', { text: '编辑', in: '.panel .data-modes' });
  await s.tap('dayPlus', button('天数增加'));
  await s.tap('rain', { text: '雨', in: '.panel .dv' });
  await s.tap('campOn', toggle('扎营'));
  await s.tap('bagFocus', gvu('input[aria-label="添加背包"]'));
  await s.type('bagType', '雨伞');
  await page.keyboard.press('Enter');
  await s.snap('bagAdded');
  await s.tap('memberAdd', { text: '添加', in: '.panel .dv button' });
  await s.type('memberType', '老周');
  await page.keyboard.press('Enter');
  await s.snap('memberAdded');
  await s.markAround('member', { text: '老周', in: '.panel .dv' }, '.dv-group');
  await s.tap('goldFocus', gvu('input[aria-label="金币"]'));
  await s.selectAll();
  await s.type('goldType', '99999');
  await s.markAround('gold', gvu('input[aria-label="金币"]'), '.dv-numfield');
  await page.keyboard.press('Tab');
  await s.snap('goldClamped');
  await s.tap('goldRevert', button('还原 金币'));
  await s.tap('diff', inPanel('查看差异'));
  await s.mark('diffs', gvu('.data-diff'));
  await s.tap('save', inPanel('保存'), { wait: 900 });
  await s.mark('toast', TOAST);
  await s.tap('sourceMode', { text: '源码', in: '.panel .data-modes' });
  await s.mark('source', gvu('.data-source textarea'));
  await s.tap('viewMode', { text: '查看', in: '.panel .data-modes' });
  await s.tap('menuOpen', button('维护'));
  for (const [name, text] of [['reprocess', '重新处理变量'], ['replay', '重演楼层…'], ['reload', '重新读取初始变量'], ['clean', '清理旧楼层']]) await s.markAround(`menu.${name}`, inMenu(text), '.pop-item');
  await s.tap('replay', inMenu('重演楼层…'));
  await s.tap('replayNext', inDialog('下一步'));
  await s.tap('replayOk', inDialog('重演'), { wait: 900 });
  await s.mark('replayToast', TOAST);
  await s.tap('toCamp', nav(CAMP.id));
  await s.tap('menuOpen2', button('维护'));
  await s.tap('clearId', inMenu('清除此 ID 的数据'));
  await s.tap('clearOk', inDialog('清除'), { wait: 1200 });
}

/** 三、世界书页：逐条开关、新建分类、移入条目、按分类开关。 */
async function worldbooks(s) {
  const { page } = s;
  await s.tap('toBooks', nav('世界书'), { wait: 900 });
  await s.mark('books', gvu('.wb-books'));
  await s.tap('lore', { text: LORE_BOOK, in: '.panel .wb-books' }, { wait: 900 });
  await s.mark('entries', gvu('.wb-rows'));
  await s.tap('entryOff', toggle('启用“旅途文风”'), { wait: 900 });
  await s.tap('newCategory', inPanel('新建分类'));
  await s.type('categoryType', '地点');
  await s.tap('categoryOk', inDialog('确定'));
  for (const [index, title] of ['灰石镇', '铁匠铺', '北方山口'].entries()) {
    await s.tap(`move${index}`, button(`移动“${title}”`));
    await s.tap(`moveTo${index}`, inMenu('移到“地点”'));
  }
  await s.tap('categorySave', inPanel('保存'), { wait: 1200 });
  await s.markAround('category', { text: '地点', in: '.panel .wb-group' }, '.wb-group');
  await s.tap('categoryOff', toggle('启用“地点”中的全部条目'), { wait: 900 });
}

/** 四、GVU 包页：已安装记录、导入时的选择、新建包。 */
async function packages(s) {
  const { page } = s;
  await s.tap('toPackages', nav('GVU 包'), { wait: 900 });
  await s.markAround('card', { text: BOOK_NAME, in: '.panel .pk-card' }, '.pk-card');
  const folder = await mkdtemp(join(tmpdir(), 'gvu-pack-'));
  try {
    const file = join(folder, `${BOOK_NAME}.json`);
    await writeFile(file, JSON.stringify(PACKAGES[0]));
    const picked = page.waitForFileChooser();
    await s.tap('importPick', inPanel('导入'));
    await (await picked).accept([file]);
    await s.find(inPanel('将要写入'));
    await s.snap('review', 700);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  await s.mark('locs', gvu('.pk-locs'));
  await s.mark('items', gvu('.pk-items'));
  await s.tap('overwrite', { text: '覆盖', in: `.panel .seg[aria-label="${BOOK_NAME}：改名或覆盖"]` });
  await s.tap('toPreset', { text: '预设', in: '.panel .pk-locs' }, { wait: 900 });
  await s.tap('importBack', button('返回'), { wait: 700 });
  await s.tap('packNew', inPanel('新建包'), { wait: 900 });
  await s.tap('pickBook', gvu(`.pk-pick[title="${INN.name}"]`));
  await s.tap('pickRegex1', gvu(`.pk-pick[title="${INN.name}·隐藏更新块"]`));
  await s.tap('pickRegex2', gvu(`.pk-pick[title="${INN.name}·状态栏"]`));
  await s.tap('packNext', inPanel('下一步'), { wait: 700 });
  await s.mark('form', gvu('.pk-form'));
  await s.tap('packExport', inPanel('导出'), { wait: 900 });
  await s.mark('packToast', TOAST);
}

/** 五、模型解析页：填写接口、开启，再聊一轮看另一个模型更新变量，最后重新解析。 */
async function parse(s) {
  // 每个 ID 都要有更新块，没有变化的写空补丁，否则会当作遗漏而重试
  const answer = trip => s.answer([updateBlock(TRIP_ID, trip), updateBlock(INN.id, [])]);
  await toastGone(s);
  await s.tap('toParse', nav('模型解析'), { wait: 700 });
  await s.tap('urlFocus', gvu('input[aria-label="API 地址"]'));
  await s.paste('urlPaste', DEMO_API);
  await s.tap('keyFocus', gvu('input[aria-label="KEY"]'));
  await s.paste('keyPaste', 'sk-demo');
  const picker = gvu('.dd-btn[aria-label="模型"]');
  await s.tap('modelList', inPanel('获取列表'), { ready: picker });
  await s.tap('modelOpen', picker);
  await s.tap('modelPick', { text: MODELS[1], in: '.panel [role="listbox"]' });
  await s.markAround('api', picker, '.section');
  await s.tap('parseOn', toggle('启用独立模型解析'));
  await s.markAround('parseRow', inPanel('独立模型解析'), '.row');

  await s.closePanel('panelClose3', { wait: 700 });
  await s.tap('askFocus', '#send_textarea');
  await s.type('askType', USER_SMITH);
  await s.tap('ask', '#send_but', { wait: 700 });
  await s.reply('reply3', SMITH.text, []);
  await s.requested();
  await s.snap('parsing', 700);
  await s.mark('parsingToast', TOAST);
  answer(SMITH.first);
  await s.statusReady('status3', SMITH.gold);
  await toastGone(s);
  await s.snap('status3');

  await s.openPanel('panelOpen3');
  await s.tap('toTrip2', nav(TRIP_ID));
  await s.tap('menuOpen3', button('维护'));
  await s.tap('parseAgain', inMenu('重新解析变量'));
  await s.tap('parseAgainOk', inDialog('解析'), { wait: 900 });
  await s.requested();
  answer(SMITH.again);
  const done = { text: '已重新解析第 6 楼的变量', in: '.toast' };
  await s.find(done);
  await s.snap('parsedAgain', 700);
  await s.markAround('parsedToast', done, '.toast');
  await s.markAround('bag', { text: '磨刀油', in: '.panel .dv' }, '.dv-row');
  await toastGone(s);
}

/** 六、设置页：主题、动态效果、整理排版、回复下方的数据、按钮、检查更新，再回聊天看效果。 */
async function settings(s) {
  await s.tap('toSettings', nav('设置'), { wait: 900 });
  await s.mark('themes', gvu('.theme-grid'));
  for (const [id, name] of [['fir', '冷杉与海盐'], ['fig', '暮色无花果'], ['olive', '橄榄盐与日光柠檬'], ['dawn', '暖橙晨曦'], ['neon', '霓虹夜城'], ['auto', '跟随酒馆']]) {
    await s.tap(`theme.${id}`, inPanel(name), { wait: 1300 });
  }
  await s.scrollTo('scrollTidy', inPanel('回复下方'));
  await s.tap('displayOn', toggle('在回复下方显示 GVU 数据'));
  await s.markAround('tidy', inPanel('整理回复排版'), '.section');
  await s.tap('buttonOn', toggle('GVU 重新处理变量'));
  await s.markAround('buttons', inPanel('输入框上方的按钮'), '.section');
  await s.scrollTo('scrollAbout', inPanel('作者工具'));
  await s.tap('update', inPanel('检查更新'), { ready: inPanel('已是最新版本') });
  await s.tap('schemaOn', toggle('显示结构页'));
  await s.tap('debugOn', toggle('显示调试页'));
  await s.closePanel('panelClose', { wait: 900 });
  await s.mark('chatButton', { text: 'GVU 重新处理变量', in: '#send_form' });
  await s.tap('dataOpen', '#chat .last_mes .gvu-data summary');
  // 展开的内容在聊天框下沿之外，滚到底再截
  await s.page.evaluate(() => document.querySelector('#chat').scrollTo(0, 1e6));
  await s.snap('dataShown');
  await s.mark('data', '#chat .last_mes .gvu-data');
}

/** 七、结构页：可视编辑结构和初始变量、源码、更多。 */
async function schema(s) {
  const { page } = s;
  await s.openPanel('panelOpen2');
  // 一级页面里只有结构页带“作者用”标记
  await s.tap('toSchema', gvu('.nav > .nav-item:has(.meta)'), { wait: 900 });
  await s.mark('structure', gvu('.sv'));
  await s.tap('leafOpen', { text: '金币', in: '.panel .sv' });
  await s.mark('leafEdit', gvu('.sv-edit'));
  await s.tap('leafClose', { text: '金币', in: '.panel .sv' });
  await s.tap('addOpen', gvu('.sv-add.is-root button'));
  await s.markAround('addMenu', inMenu('动态枝'), '.pop');
  await s.tap('addLeaf', inMenu('叶'));
  await s.selectAll();
  await s.type('leafType', '坐骑');
  await page.keyboard.press('Enter');
  await s.snap('leafNamed');
  await s.tap('initView', { text: '初始变量', in: '.panel .schema-modes' });
  await s.mark('initTree', gvu('.dv'));
  await s.tap('schemaSource', button('源码'));
  await s.mark('schemaText', gvu('.data-source textarea'));
  await s.tap('schemaSave', inPanel('保存'), { ready: TOAST, wait: 500 });
  await s.mark('schemaToast', TOAST);
  await toastGone(s);
  await s.tap('moreOpen', button('更多'));
  await s.markAround('more', inMenu('另存为…'), '.pop');
  await s.tap('moreClose', button('更多'));
}

/** 八、调试页：环境、已挂载的 ID、更新块的结算情况，复制报告。 */
async function debug(s) {
  await s.tap('toDebug', nav('调试'), { wait: 900 });
  await s.markAround('env', inPanel('环境'), '.section');
  await s.markAround('mounted', inPanel('已挂载的 ID'), '.section');
  await s.markAround('blocks', { text: '第 6 楼的更新块', in: '.panel .section' }, '.section');
  await s.tap('report', inPanel('复制报告'), { wait: 700 });
  await s.mark('reportToast', TOAST);
  await s.closePanel('panelClose2', { wait: 700 });
}

/** 九、手机端：换成手机尺寸，截三页单独展示。 */
async function phone(s) {
  const { page } = s;
  await page.setViewport(PHONE);
  await sleep(1200);
  s.quiet = true;
  await s.openPanel('open');
  await s.tap('data', { text: '变量', in: '.phone-tabs' });
  await s.still('phone-data', 1000);
  await s.tap('books', { text: '世界书', in: '.phone-tabs' });
  await s.tap('bookPick', gvu('.toolbar .dd-btn'));
  await s.tap('lore', { text: LORE_BOOK, in: '.panel [role="listbox"]' });
  await s.still('phone-books', 1000);
  await s.tap('settings', { text: '设置', in: '.phone-tabs' });
  await s.still('phone-settings', 1000);
  s.quiet = false;
}

export const CHAPTERS = [setup, settle, variables, worldbooks, packages, parse, settings, schema, debug, phone];

export async function recordFeatures(s) {
  for (const chapter of CHAPTERS) await chapter(s);
}
