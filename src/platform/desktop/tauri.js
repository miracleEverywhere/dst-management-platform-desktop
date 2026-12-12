/**
 * Tauri 桌面能力实现。
 *
 * 说明：
 * - 所有 `@tauri-apps/*` 都用动态 import，Electron / 浏览器构建不会把 Tauri 依赖打进主 chunk，
 *   也保证在非 Tauri 运行时不会因为缺少注入对象而报错。
 * - 契约见 ../contract.js；本文件的方法签名不得随意变更（线 0 冻结）。
 */

import { createStore } from './store'
import { createTauriAdapter } from '../net/tauri'

const tauriCore = () => import('@tauri-apps/api/core')
const tauriEvent = () => import('@tauri-apps/api/event')

// 这些调用都是「发出后不等待」的语义（与 Electron 的 ipcRenderer.send 一致），
// 因此这里统一吞掉异常并打印，避免 unhandled rejection 噪音
const invoke = (command, payload) => tauriCore()
  .then(({ invoke: run }) => run(command, payload))
  .catch(error => {
    console.error(`[platform] 调用 ${command} 失败`, error)
  })

// 需要拿到返回值的调用（例如 app_version）：失败时抛给调用方，由调用方决定怎么兜底
const invokeAsync = (command, payload) => tauriCore()
  .then(({ invoke: run }) => run(command, payload))

const loadFetch = () => import('@tauri-apps/plugin-http').then(module => module.fetch)

/**
 * @returns {import('../contract').DesktopFacade}
 */
export const createTauriDesktop = () => ({
  kind: 'tauri',
  raw: window.__TAURI_INTERNALS__,

  store: createStore(),

  window: {
    dashboard() {
      // 切换连接后需要重载以让 Pinia 重新水合 localStorage 中的连接信息
      // 落地路由对齐 Electron 版：dashboard 窗口显示后跳到 /dashboard
      invoke('show_window', { label: 'dashboard', reload: true, route: '/dashboard' })
    },
    entry() {
      invoke('show_window', { label: 'entry', reload: true, route: '/entry' })
    },
    reload() {
      invoke('reload_window')
    },
    themeChange(theme) {
      invoke('set_theme', { theme })
    },

    // 原生标题栏与页面顶栏同色（Windows 11；旧系统上 Rust 侧静默忽略）
    titleBarColors(caption, text) {
      invoke('set_title_bar_colors', { caption, text })
    },

    // 窗口标题由渲染层按「语言 + 版本号 + 是否有新版本」拼好再传进来
    setTitle(title) {
      invoke('set_window_title', { title })
    },
  },

  download: {
    /**
     * 原生下载：先弹保存对话框，再交给 Rust 流式拉取并写盘（进度直接推到任务栏/程序坞）。
     * @param {string} url 完整下载地址（含查询参数）
     * @param {string} name 默认文件名
     * @param {{ token?: string }} [options]
     * @returns {Promise<string | null>} 保存路径；用户取消时为 null
     */
    async file(url, name, { token } = {}) {
      const [{ save }, { Channel }] = await Promise.all([
        import('@tauri-apps/plugin-dialog'),
        tauriCore(),
      ])

      const path = await save({ title: '保存文件', defaultPath: name })

      if (!path) return null

      const onEvent = new Channel()

      // 进度已由 Rust 直接推给任务栏/程序坞，这里只需要接住事件避免通道被丢弃
      onEvent.onmessage = () => {}

      return await invoke('download_file', { url, path, token, onEvent })
    },
  },

  browser: {
    open(url) {
      invoke('open_external', { url })
    },
  },

  events: {
    onNavigate(handler) {
      let unlisten = null
      let disposed = false

      // 事件名由 src-tauri 侧在窗口切换时下发，payload 是路由字符串
      tauriEvent()
        .then(({ listen }) => listen('navigate', event => handler(event.payload)))
        .then(dispose => {
          if (disposed) dispose()
          else unlisten = dispose
        })
        .catch(error => console.error('[platform] 监听 navigate 事件失败', error))

      return () => {
        disposed = true
        unlisten?.()
      }
    },
  },

  net: {
    // Tauri 的 WebView 受同源策略约束，而 DMP 服务端没有 CORS 头，
    // 因此必须把 axios 的请求交给 Rust（tauri-plugin-http）发出。
    attach(axiosInstance) {
      return createTauriAdapter(config => axiosInstance.getUri(config))
    },

    fetch(url, init) {
      return loadFetch().then(fetch => fetch(url, init))
    },
  },

  tray: {
    /**
     * 托盘右键菜单（自绘窗口 #/tray-menu）里的按钮统一交给 Rust 处理：
     * 先收起菜单，再执行「打开 / 重新载入 / 关于 / 退出」。
     * @param {'open' | 'reload' | 'about' | 'quit' | 'hide'} name
     * @param {{ title?: string, message?: string }} [options] 「关于」的本地化文案
     */
    action(name, options = {}) {
      invoke('tray_menu_action', { action: name, title: options.title, message: options.message })
    },

    // 托盘 hover 提示：跟随语言与版本号
    setTooltip(tooltip) {
      invoke('set_tray_tooltip', { tooltip })
    },
  },

  app: {
    // 当前安装的版本（读打包配置，和安装出来的程序一致）
    version() {
      return invokeAsync('app_version')
    },
  },

  /**
   * 首次启动时，把旧 Electron 版（electron-store）里的服务器列表/主题/语言导入 localStorage。
   * 旧 localStorage（登录态、房间选择）位于 Chromium profile，无法可靠迁移，用户重新登录即可。
   */
  async migrate() {
    const marker = 'legacy-electron-migrated'

    if (window.localStorage.getItem(marker)) return

    try {
      const raw = await tauriCore().then(({ invoke: run }) => run('read_legacy_store'))

      if (raw) {
        const legacy = JSON.parse(raw)

        for (const key of ['dmps', 'theme', 'language']) {
          // 只在本地还没有值时导入，避免覆盖用户已经改过的新配置
          if (legacy[key] !== undefined && this.store.get(key) === '') this.store.set(key, legacy[key])
        }
      }
    } catch (error) {
      console.warn('[platform] 读取旧 Electron 配置失败，跳过迁移', error)
    } finally {
      window.localStorage.setItem(marker, String(Date.now()))
    }
  },
})

export default createTauriDesktop
