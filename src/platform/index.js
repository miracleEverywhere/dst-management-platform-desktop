/**
 * 桌面能力门面（线 0 冻结件，唯一入口）。
 *
 * 渲染层只允许从这里获取桌面能力：
 *   import { getDesktop } from '@/platform'
 *   getDesktop().store.get('dmps')
 *
 * 禁止在业务代码里直接访问 window.electronAPI / window.__TAURI_INTERNALS__。
 */

import { DESKTOP_CONTRACT, DESKTOP_METHODS } from './contract'
import { detectKind } from './detect'
import { createTauriDesktop } from './desktop/tauri'
import { createWebDesktop } from './desktop/web'

const builders = {
  tauri: createTauriDesktop,
  web: createWebDesktop,
}

const assertContract = (facade, kind) => {
  if (!import.meta.env.DEV) return

  for (const [group, methods] of Object.entries(DESKTOP_CONTRACT)) {
    for (const method of methods) {
      if (typeof facade[group]?.[method] !== 'function') {
        console.error(`[platform] ${kind} 实现缺少契约方法 ${group}.${method}`)
      }
    }
  }

  for (const method of DESKTOP_METHODS) {
    if (typeof facade[method] !== 'function') {
      console.error(`[platform] ${kind} 实现缺少契约方法 ${method}`)
    }
  }
}

let facade = null

/**
 * @returns {import('./contract').DesktopFacade}
 */
export const getDesktop = () => {
  if (!facade) {
    const kind = detectKind()
    const build = builders[kind] || builders.web

    facade = build()
    assertContract(facade, kind)
  }

  return facade
}

/** 仅测试/单测使用，重置门面缓存 */
export const resetDesktop = () => {
  facade = null
}

export { detectKind }
export default getDesktop
