// 面板入口：魔法棒菜单项和输入框上方的脚本按钮。脚本重载时清理自己留在主页面的元素。
import { hostDocument } from '../host.js';
import { guarded } from '../runtime.js';
import { clearOld, hostAskFloor, hostConfirm, parseAgain, reloadInit, reprocessLatest, replayFrom, runMaintenance } from './maintenance.js';
import { BUTTON_NAME, MAINTENANCE_NAMES } from './buttons.js';
import { destroyPanel, openPanel } from './mount.jsx';
import { destroyToasts, notifier } from '../toast.js';
import { takeUpdateResult } from '../update-check.js';

const WAND_ITEM_ID = 'gvu-wand-item';

const [REPROCESS, REPLAY, RELOAD, CLEAR_OLD, PARSE] = MAINTENANCE_NAMES;
const MAINTENANCE_BUTTONS = {
  [REPROCESS]: () => reprocessLatest(hostConfirm),
  [REPLAY]: async () => {
    const start = await hostAskFloor();
    if (start !== null) await replayFrom(start, hostConfirm);
  },
  [RELOAD]: reloadInit,
  [CLEAR_OLD]: () => clearOld(hostConfirm),
  [PARSE]: () => parseAgain(hostConfirm),
};

const open = guarded('打开面板', () => openPanel());

// 只补缺失的按钮，保留用户在脚本设置中改过的显示开关；新装时维护按钮默认隐藏，手机输入框上方不会被挤满
appendInexistentScriptButtons([
  { name: BUTTON_NAME, visible: true },
  ...MAINTENANCE_NAMES.map(name => ({ name, visible: false })),
]);
eventOn(getButtonEvent(BUTTON_NAME), open);
for (const [name, task] of Object.entries(MAINTENANCE_BUTTONS)) eventOn(getButtonEvent(name), runMaintenance(task));

// 魔法棒菜单入口：脚本按钮栏可能被其他脚本隐藏，这里再放一个
hostDocument.getElementById(WAND_ITEM_ID)?.remove();
const wandItem = hostDocument.createElement('div');
wandItem.id = WAND_ITEM_ID;
wandItem.className = 'list-group-item flex-container flexGap5 interactable';
wandItem.tabIndex = 0;
wandItem.setAttribute('role', 'listitem');
const wandIcon = hostDocument.createElement('div');
wandIcon.className = 'fa-fw fa-solid fa-globe extensionsMenuExtensionButton';
const wandLabel = hostDocument.createElement('span');
wandLabel.textContent = BUTTON_NAME;
wandItem.append(wandIcon, wandLabel);
wandItem.addEventListener('click', open);
hostDocument.getElementById('extensionsMenu')?.append(wandItem);

const updateResult = takeUpdateResult(__GVU_VERSION__);
if (updateResult === 'updated') notifier.success(`已更新至 ${__GVU_VERSION__}`);
if (updateResult === 'stale') notifier.warning('更新未生效，请刷新页面');

// 脚本重载时本页即将销毁，延时移除不会执行：打开着的面板连同其监听立即移除
window.addEventListener('pagehide', () => {
  destroyPanel();
  destroyToasts();
  wandItem.remove();
});

