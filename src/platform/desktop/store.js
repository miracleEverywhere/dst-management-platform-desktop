/**
 * 桌面键值存储（同步语义）
 *
 * 使用 localStorage（WebView 自带持久化，天然同步），与 Pinia 的持久化共存但前缀不同。
 * 旧 Electron 版的 electron-store 数据由 `desktop.migrate()` 一次性导入。
 *
 * 契约见 ../contract.js：缺失键必须返回 `''`。
 */

const LOCAL_PREFIX = 'dmp-desktop-store/'

const readLocal = key => {
  const raw = window.localStorage.getItem(LOCAL_PREFIX + key)

  if (raw === null) return ''

  try {
    return JSON.parse(raw)
  } catch {
    // 历史数据可能不是 JSON，按原样返回
    return raw
  }
}

const writeLocal = (key, value) => {
  window.localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify(value))
}

/**
 * @returns {import('../contract').DesktopStore}
 */
export const createStore = () => ({
  get(key) {
    return readLocal(key)
  },

  set(key, value) {
    writeLocal(key, value)
  },

  delete(key) {
    window.localStorage.removeItem(LOCAL_PREFIX + key)
  },

  append(key, value) {
    const current = this.get(key)

    // 历史实现直接 push（键不存在时会抛错），这里兜底成数组，语义不变
    const list = Array.isArray(current) ? current : []

    list.push(value)
    this.set(key, list)
  },

  clear() {
    // 只清桌面存储自己的前缀，不影响 Pinia 的 dmp- 持久化数据
    const keys = []

    for (let index = 0; index < window.localStorage.length; index++) {
      const key = window.localStorage.key(index)

      if (key && key.startsWith(LOCAL_PREFIX)) keys.push(key)
    }
    keys.forEach(key => window.localStorage.removeItem(key))
  },
})

export default createStore
