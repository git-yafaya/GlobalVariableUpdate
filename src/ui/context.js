// 面板上下文：页面和组件通过它拿布局、跳转、确认框和 Esc 层级，不直接碰外壳的内部状态。
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

/**
 * @typedef {object} PanelApi
 * @property {'desk' | 'phone'} layout 电脑端控制台或手机端纸页
 * @property {string} page 当前页：data、package、settings
 * @property {object} params 跳转时带的参数，如 { id }
 * @property {(page: string, params?: object) => void} navigate
 * @property {() => void} close 关闭面板（会先询问未保存的修改）
 * @property {(options: {title: string, body?: string, confirmLabel?: string, cancelLabel?: string, danger?: boolean}) => Promise<boolean>} confirm 居中确认框
 * @property {(options: {title: string, body?: string, value?: string, type?: 'text' | 'number', label?: string, confirmLabel?: string}) => Promise<string | null>} ask 带输入框的询问框，取消时为 null
 * @property {(onEscape: () => void) => () => void} pushLayer 打开下拉、菜单等浮层时登记，Esc 先关最上层；返回注销函数
 * @property {(guard: (() => Promise<boolean>) | null) => void} setLeaveGuard 页面有未保存内容时登记，离开页面或关闭面板前调用
 * @property {(nav: {items: {key: string, label: string, meta?: string}[], current?: string, onSelect: (key: string) => void} | null) => void} setSubNav 电脑端侧栏里当前页下方的子项（如各个 ID）
 * @property {ShadowRoot} root 面板所在的 Shadow Root，用于判断点击是否落在浮层外
 * @property {string} theme 实际使用的主题 ID，跟随酒馆时为 auto
 * @property {string} themePref 用户的选择：auto 或主题 ID
 * @property {(pref: string, origin?: HTMLElement) => void} setThemePref origin 为被点的主题卡片，新配色从它向外展开
 * @property {boolean} still 面板设置里是否打开了减弱动态效果
 * @property {(on: boolean) => void} setStill
 * @property {boolean} debug 是否显示调试页
 * @property {(on: boolean) => void} setDebug
 * @property {boolean} schema 是否显示结构页
 * @property {(on: boolean) => void} setSchema
 */

export const PanelContext = createContext(/** @type {PanelApi | null} */ (null));

/** @returns {PanelApi} */
export const usePanel = () => useContext(PanelContext);
