/**
 * 纯浏览器降级实现（仅用于 `pnpm dev` / `pnpm preview` 在没有桌面壳时也能跑通）。
 *
 * 与桌面版的差异：
 * - 没有双窗口，用 hash 路由模拟「切换到 dashboard / entry」
 * - 没有原生主题与托盘，相关调用是空操作
 * - 网络走浏览器原生 fetch，因此仍然受同源策略约束（生产环境必须依赖桌面壳）
 */

import { createStore } from './store'

const warnUnsupported = name => {
  console.warn(`[platform] 浏览器环境不支持 "${name}"，已忽略`)
}

const navigateHash = fixture => {
  const next = `#${fixture}`

  if (window.location.hash !== next) window.location.hash = next
}

/**
 * @returns {import('../contract').DesktopFacade}
 */
export const createWebDesktop = () => ({
  kind: 'web',
  raw: null,

  store: createStore(),

  window: {
    dashboard() {
      navigateHash('/dashboard')
    },
    entry() {
      navigateHash('/entry')
    },
    reload() {
      window.location.reload()
    },
    themeChange(theme) {
      warnUnsupported(`window.themeChange(${theme})`)
    },

    // 浏览器没有原生标题栏，静默忽略（主题切换时会被频繁调用，别刷告警）
    titleBarColors() {},

    // 浏览器里就改 document.title
    setTitle(title) {
      document.title = title
    },
  },

  download: {
    file(url, name) {
      const link = document.createElement('a')

      link.href = url
      link.download = name || 'download'
      link.rel = 'noopener'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    },
  },

  browser: {
    open(url) {
      window.open(url, '_blank', 'noopener')
    },
  },

  events: {
    onNavigate(handler) {
      const listener = event => handler(event.detail)

      window.addEventListener('dmp:navigate', listener)

      return () => window.removeEventListener('dmp:navigate', listener)
    },
  },

  net: {
    attach() {
      return null
    },

    fetch(url, init) {
      return window.fetch(url, init)
    },
  },

  tray: {
    // 浏览器没有系统托盘，托盘菜单窗口也不会被打开
    action(name) {
      warnUnsupported(`tray.action(${name})`)
    },

    // 浏览器没有托盘图标
    setTooltip() {},
  },

  app: {
    // 浏览器形态拿不到打包版本号，返回空串（窗口标题里就不显示版本）
    async version() {
      return ''
    },
  },

  async migrate() {},
})

export default createWebDesktop
