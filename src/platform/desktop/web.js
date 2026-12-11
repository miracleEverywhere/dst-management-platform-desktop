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

  async migrate() {},
})

export default createWebDesktop
