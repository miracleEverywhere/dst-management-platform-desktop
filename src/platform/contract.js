/**
 * 桌面能力契约（线 0 冻结件）
 *
 * 目的：把「Electron 特有实现」与「渲染层」彻底解耦。
 * 任何桌面实现（electron / tauri / web 降级）都必须实现本文件的接口，
 * 渲染层只允许通过 `getDesktop()` 访问，禁止直接读写 `window.electronAPI`。
 *
 * 冻结约定（改动需评审，两侧并行开发期间不得变更）：
 * 1. store 的方法全部是**同步**语义，缺失键返回 `''`（沿用 electron-store 历史行为）。
 * 2. window 的方法不返回 Promise（调用方不 await）；Tauri 实现内部可以异步，但对外不暴露。
 * 3. events.onNavigate 必须返回取消订阅函数；Electron 实现因 ipcRenderer 限制返回空函数。
 * 4. net.attach(axiosInstance) 返回可用的 axios adapter；不需要替换时返回 null。
 * 5. 所有实现必须提供 kind 字段：'tauri' | 'web'。
 */

/**
 * @typedef {Object} DesktopStore
 * @property {(key: string) => any} get 同步读取；键不存在时返回 ''
 * @property {(key: string, value: any) => void} set 同步写入
 * @property {(key: string) => void} delete 删除单个键
 * @property {(key: string, value: any) => void} append 向数组键追加一项
 * @property {() => void} clear 清空全部键
 */

/**
 * @typedef {Object} DesktopWindowApi
 * @property {() => void} dashboard 切到 dashboard 窗口
 * @property {() => void} entry 切回 entry 窗口
 * @property {() => void} reload 重载当前窗口
 * @property {(theme: 'light' | 'dark' | 'system') => void} themeChange 切换原生主题；'system' 表示交还给系统偏好
 * @property {(caption: string, text: string) => void} titleBarColors 让原生标题栏与页面背景同色
 *           （Windows 11 生效；其它平台是空操作）
 * @property {(title: string) => void} setTitle 设置当前窗口标题（渲染层按语言 + 版本号拼好）
 */

/**
 * @typedef {Object} DesktopDownloadApi
 * @property {(url: string, fileName: string, options?: { token?: string }) => (void | Promise<string | null>)} file
 *           下载并保存到本地。Tauri 实现返回保存路径（取消时为 null），Electron/Web 为 fire-and-forget。
 */

/**
 * @typedef {Object} DesktopBrowserApi
 * @property {(url: string) => void} open 用系统默认浏览器打开
 */

/**
 * @typedef {Object} DesktopEventsApi
 * @property {(cb: (path: string) => void) => (() => void)} onNavigate 监听主进程下发的路由跳转
 */

/**
 * @typedef {Object} DesktopTrayApi
 * @property {(action: 'open' | 'reload' | 'about' | 'quit' | 'hide', options?: { title?: string, message?: string }) => void} action
 *           执行托盘菜单动作（'hide' 用于收起自绘的托盘菜单窗口；'about' 可带本地化文案）
 * @property {(tooltip: string) => void} setTooltip 设置托盘图标的 hover 提示
 */

/**
 * @typedef {Object} DesktopAppApi
 * @property {() => Promise<string>} version 当前安装的应用版本（来自打包配置，如 "3.2.3"）
 */

/**
 * @typedef {Object} DesktopNetApi
 * @property {(axiosInstance: any) => any} attach 注入 axios 实例并返回自定义 adapter（不需要时返回 null）
 * @property {(url: string, init?: any) => Promise<any>} fetch 与桌面实现一致的 fetch（供 SSE、GitHub 检查更新等裸请求使用）
 */

/**
 * @typedef {Object} DesktopFacade
 * @property {'tauri' | 'web'} kind
 * @property {any} raw 底层对象（Electron 的 electronAPI / Tauri 的 internals），仅调试用
 * @property {DesktopStore} store
 * @property {DesktopWindowApi} window
 * @property {DesktopDownloadApi} download
 * @property {DesktopBrowserApi} browser
 * @property {DesktopEventsApi} events
 * @property {DesktopNetApi} net
 * @property {DesktopTrayApi} tray
 * @property {DesktopAppApi} app
 * @property {() => Promise<void>} migrate 启动前的一次性数据迁移（Electron→Tauri 时导入旧配置）
 */

// 契约方法清单：实现缺失时 index.js 会在开发态打印告警，避免"悄悄降级成 undefined"
export const DESKTOP_CONTRACT = {
  store: ['get', 'set', 'delete', 'append', 'clear'],
  window: ['dashboard', 'entry', 'reload', 'themeChange', 'titleBarColors', 'setTitle'],
  download: ['file'],
  browser: ['open'],
  events: ['onNavigate'],
  net: ['attach', 'fetch'],
  tray: ['action', 'setTooltip'],
  app: ['version'],
}

// 不属于分组、直接挂在门面上的方法
export const DESKTOP_METHODS = ['migrate']

export default DESKTOP_CONTRACT
