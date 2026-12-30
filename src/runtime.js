// GVU 运行时的入口：注册酒馆事件并核对当前聊天，界面需要的函数都从这里取。各项职责的实现在 runtime/ 下。
// 不向提示词附加任何内容，发给模型的内容都由世界书决定。
import { markWorldbookChanged } from './host.js';
import { currentChatKey, guarded, state } from './runtime/state.js';
import { renderAllDisplays } from './runtime/display.js';
import { onMessageUpdated, recheckFloor, refreshChat } from './runtime/recheck.js';
import { onEntriesActivated, onPromptBuilt, onReplyRendered, routeEntries } from './runtime/extra-parse.js';
import {
  onGenerationAfterCommands,
  onGenerationFinished,
  onGenerationStopped,
  onMessageReceived,
  onSwipeDeleted,
  onUserMessageRendered,
  stripPlaceholdersFromChat,
  stripPlaceholdersFromText,
} from './runtime/round.js';

export { currentChatKey, guarded, isGenerating, lastMessageId } from './runtime/state.js';
export { checkDeclaration, mountedWorldbooks, readSchemaPage } from './runtime/declarations.js';
export { readJsonOrYaml } from './runtime/floors.js';
export { isDataDisplayOn, setDataDisplay } from './runtime/display.js';
export { parseLatest } from './runtime/extra-parse.js';
export { isTidyOn, setTidy } from './runtime/round.js';
export { clearOldFloors, clearStoredIds, listStoredIds, reloadInitialData, replayFloors, retryClearSave } from './runtime/maintenance.js';
export { readDataPage, readDebugInfo, saveManualEdit } from './runtime/data-page.js';

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, guarded('生成前准备', onGenerationAfterCommands));
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, stripPlaceholdersFromChat);
eventOn(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, stripPlaceholdersFromText);
eventOn(tavern_events.GENERATION_ENDED, guarded('生成结束', onGenerationFinished));
eventOn(tavern_events.GENERATION_STOPPED, guarded('生成停止', onGenerationStopped));
eventOn(tavern_events.MESSAGE_RECEIVED, guarded('结算更新块', onMessageReceived));
// 须先于酒馆助手把显示中的宏换成数据
eventMakeFirst(tavern_events.USER_MESSAGE_RENDERED, guarded('补写玩家楼层', onUserMessageRendered));
eventOn(tavern_events.MESSAGE_SWIPED, guarded('重算楼层', messageId => recheckFloor(Number(messageId))));
eventOn(tavern_events.MESSAGE_UPDATED, guarded('刷新楼层显示', onMessageUpdated));
eventOn(tavern_events.MESSAGE_SWIPE_DELETED, guarded('删除候选', onSwipeDeleted));
eventOn(tavern_events.WORLDINFO_UPDATED, markWorldbookChanged);
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, guarded('显示数据', onReplyRendered));
eventOn(tavern_events.WORLDINFO_ENTRIES_LOADED, routeEntries);
eventOn(tavern_events.WORLD_INFO_ACTIVATED, onEntriesActivated);
eventOn(tavern_events.GENERATE_AFTER_DATA, onPromptBuilt);
eventOn(tavern_events.MORE_MESSAGES_LOADED, guarded('显示数据', renderAllDisplays));
// 换了聊天，还在进行的解析请求已无处可写
eventOn(tavern_events.CHAT_CHANGED, () => {
  if (state.parse?.request && state.parse.chatKey !== currentChatKey()) stopGenerationById(state.parse.id);
});
eventOn(tavern_events.CHAT_CHANGED, refreshChat);

// 脚本载入（含重新启用）与打开聊天相同处理：脚本停用期间被编辑的楼层也按正文重算
refreshChat();
