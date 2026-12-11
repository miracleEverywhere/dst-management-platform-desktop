/**
 * 运行时环境探测。
 *
 * 不依赖构建期变量：Tauri 会在页面脚本执行前注入 `__TAURI_INTERNALS__`，
 * Electron 则由 preload 通过 contextBridge 暴露 `electronAPI`。
 */

export const isTauri = () => typeof window !== 'undefined'
  && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__)

export const isElectron = () => typeof window !== 'undefined' && !!window.electronAPI

/**
 * @returns {'electron' | 'tauri' | 'web'}
 */
export const detectKind = () => {
  // 两者同时存在属于异常情况，Tauri 优先（Electron 的 preload 不会在 Tauri 中注入）
  if (isTauri()) return 'tauri'
  if (isElectron()) return 'electron'

  return 'web'
}

export default detectKind
