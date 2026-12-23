// 独立模型解析：保存玩家填写的 API 配置，并用它单独请求一次变量更新。请求经酒馆助手的 generateRaw 发出，条目分流和结算在 runtime.js。
import { tavern } from './host.js';

// 与 MVU 相同存在酒馆的扩展设置里。不能存脚本变量：导出脚本时可以带上脚本变量，KEY 会随脚本泄露
const SETTINGS_KEY = 'gvu_extra_model';
const DEFAULTS = { enabled: false, url: '', key: '', model: '' };
// 与 MVU 相同只发最后两楼：用户的消息和刚收到的回复
const HISTORY_FLOORS = 2;
// 主预设的采样参数和长度上限是给写正文的模型用的，不带给另一个模型
const PROVIDER_DEFAULTS = Object.fromEntries(
  ['max_tokens', 'temperature', 'frequency_penalty', 'presence_penalty', 'top_p', 'top_k'].map(name => [name, 'unset']),
);

// 接口出错时可能返回整个网页，提示中只留开头
const MAX_ERROR_LENGTH = 200;

const TASK = `你的任务是更新变量，不是续写剧情，也不扮演任何角色。
上文列出的变量数据，是最后一条回复发生之前的状态。请按上文的更新条例分析最后一条回复带来的变化，并按条例规定的格式输出更新块。
条例要求更新的每个 ID 各输出一个完整的 <GlobalUpdateVariable_ID> 块，没有变化时补丁写 []。除更新块外不输出任何内容。`;

/** @returns {{enabled: boolean, url: string, key: string, model: string}} */
export const readExtraModel = () => ({ ...DEFAULTS, ...tavern().extensionSettings?.[SETTINGS_KEY] });

export function writeExtraModel(changes) {
  const context = tavern();
  context.extensionSettings[SETTINGS_KEY] = { ...readExtraModel(), ...changes };
  context.saveSettingsDebounced();
}

/** 没填地址时用酒馆当前的 API，只在填了模型时换模型。 */
function customApi() {
  const { url, key, model } = readExtraModel();
  if (!url) return model ? { model } : undefined;
  if (!model) throw new Error('请先在模型解析页填写模型');
  return { ...PROVIDER_DEFAULTS, apiurl: url, key, model };
}

/** 接口的报错可能带回 KEY；提示和调试报告都不能出现它。停止请求时抛出的是字符串而不是错误对象。 */
export function errorText(error) {
  const text = String(error?.message ?? error);
  const { key } = readExtraModel();
  return (key ? text.replaceAll(key, '***') : text).slice(0, MAX_ERROR_LENGTH);
}

/**
 * 请求一次变量更新，返回模型的原文。
 * @param {string} generationId 供 stopGenerationById 停止这次请求
 */
export async function requestUpdate(generationId) {
  const result = await generateRaw({
    generation_id: generationId,
    user_input: '请输出更新块。',
    max_chat_history: HISTORY_FLOORS,
    custom_api: customApi(),
    ordered_prompts: [
      'persona_description',
      'char_description',
      'world_info_before',
      'world_info_after',
      'chat_history',
      { role: 'system', content: TASK },
      'user_input',
    ],
  });
  return typeof result === 'string' ? result : (result?.content ?? '');
}

/** 所填地址提供的模型名称。 */
export function listModels() {
  const { url, key } = readExtraModel();
  return getModelList({ apiurl: url, key });
}
