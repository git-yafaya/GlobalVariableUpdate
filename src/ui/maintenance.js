// 对标 MVU 的修复操作：重新处理或重新解析最新一楼、从某楼起重演、重新读取初始变量、清理旧楼层。面板和脚本按钮共用，结果用提示告知。
import { logWarn } from '../debug-log.js';
import { hostDocument, tavern } from '../host.js';
import { notifier } from '../toast.js';
import { clearOldFloors, lastMessageId, parseLatest, reloadInitialData, replayFloors } from '../runtime.js';

/** @typedef {(options: {title: string, body?: string, confirmLabel?: string, danger?: boolean}) => Promise<boolean>} Confirm */

function notifyReplay({ floors }, single = false) {
  if (floors === 0) notifier?.info(single ? '最新一楼不是 AI 回复' : '所选范围内没有 AI 回复', 'GVU');
  else notifier?.success(`已重算 ${floors} 个楼层`, 'GVU');
}

/** @param {Confirm} confirm */
export async function reprocessLatest(confirm) {
  const last = lastMessageId();
  if (last >= 0 && !(await confirm({ title: '重新处理变量？', body: `将按正文重算第 ${last} 楼的 GVU 数据。`, confirmLabel: '重算' }))) return;
  notifyReplay(await replayFloors(last), true);
}

/** @param {number} start @param {Confirm} confirm */
export async function replayFrom(start, confirm) {
  const last = lastMessageId();
  // 楼层不合法时不确认，直接交给 replayFloors 报错
  const valid = Number.isInteger(start) && start >= 0 && start <= last;
  if (valid && !(await confirm({ title: `从第 ${start} 楼重演？`, body: `将按正文重算 ${last - start + 1} 个楼层的 GVU 数据。`, confirmLabel: '重演' }))) return;
  notifyReplay(await replayFloors(start));
}

/** @param {Confirm} confirm */
export async function parseAgain(confirm) {
  const ok = await confirm({
    title: '重新解析变量？',
    body: `将丢弃第 ${lastMessageId()} 楼现有的 GVU 更新，并重新请求模型解析。`,
    confirmLabel: '解析',
  });
  if (ok) await parseLatest();
}

export async function reloadInit() {
  const { loaded, initialized, problems } = await reloadInitialData();
  if (loaded.length === 0 && problems.length === 0) notifier?.info('当前聊天没有挂载 GVU 世界书', 'GVU');
  else if (initialized.length > 0) notifier?.success(`已初始化 ${initialized.join('、')}`, 'GVU');
  else if (problems.length === 0) notifier?.info(`${loaded.join('、')} 均已有数据`, 'GVU');
}

/** @param {Confirm} confirm */
export async function clearOld(confirm) {
  const ok = await confirm({
    title: '清理旧楼层？',
    body: '删除较早楼层的 GVU 数据，仅保留最近两层。需要时可按正文重建。',
    confirmLabel: '清理',
    danger: true,
  });
  if (!ok) return;
  const { changed, keptFrom } = await clearOldFloors();
  if (keptFrom === null) notifier?.info('有数据的楼层不足两个，无需清理', 'GVU');
  else notifier?.success(`已清理第 ${keptFrom} 楼之前 ${changed} 条候选回复的 GVU 数据`, 'GVU');
}

/** 面板外（脚本按钮）用酒馆自己的确认框。内容按纯文本显示，不当作 HTML。 */
export async function hostConfirm({ title, body = '' }) {
  const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = tavern();
  const content = hostDocument.createElement('div');
  content.textContent = body ? `${title}\n${body}` : title;
  content.style.whiteSpace = 'pre-wrap';
  return (await callGenericPopup(content, POPUP_TYPE.CONFIRM)) === POPUP_RESULT.AFFIRMATIVE;
}

/** 面板外问一个楼层号；取消时返回 null。 */
export async function hostAskFloor() {
  const { callGenericPopup, POPUP_TYPE } = tavern();
  const text = await callGenericPopup('从第几楼开始重演？', POPUP_TYPE.INPUT, '0');
  // 取消时返回 false 或 null
  if (typeof text !== 'string') return null;
  return text.trim() === '' ? 0 : Number(text);
}

/** 维护操作的错误（如生成中、楼层越界）直接提示原因，不当作程序故障。 */
export function runMaintenance(task) {
  return async (...args) => {
    try {
      await task(...args);
    } catch (error) {
      logWarn('维护操作未完成', error);
      notifier?.error(error.message, 'GVU');
    }
  };
}
