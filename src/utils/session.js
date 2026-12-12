/**
 * 会话 token 的落地处理（桌面端专用）。
 *
 * 后端在 JWT 剩余有效期不足 1/2 时会通过响应头 `X-DMP-NEW-TOKEN` 下发新 token，
 * 旧 token 随后会因为 TokenVersion 校验失败而被拒绝（middleware.TokenCheck）。
 * 桌面端的服务器列表存在 localStorage（`dmp-desktop-store/dmps`）里，
 * 如果只把新 token 写进 Pinia / 内存，下次点「进入」这台服务器时仍然用旧 token，
 * 立刻就是一次 420（界面上表现为「token认证失败」）。
 *
 * 这里把新 token 写回当前连接的服务器记录，保证下次进入不需要重新粘贴 token。
 */

import { DB_KEY } from '@/config'
import { getDesktop } from '@/platform'
import useGlobalStore from '@store/global'

/**
 * 把服务端新签发的 token 写回服务器列表。
 * @param {string} token 新 token（空值直接忽略）
 */
export const persistRefreshedToken = token => {
  if (!token) return

  const globalStore = useGlobalStore()
  const id = globalStore.entry.id

  // 还没选定服务器（例如停留在 entry 页）时没有可回写的记录
  if (!id) return

  const desktop = getDesktop()
  const dmps = desktop.store.get(DB_KEY.dmps)

  if (!Array.isArray(dmps) || dmps.length === 0) return

  const index = dmps.findIndex(item => item?.id === id)

  if (index === -1 || dmps[index].token === token) return

  dmps[index] = { ...dmps[index], token }
  desktop.store.set(DB_KEY.dmps, dmps)
}

export default persistRefreshedToken
