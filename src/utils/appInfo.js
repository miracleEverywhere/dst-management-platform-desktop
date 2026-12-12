/**
 * 应用自身信息：版本号 + GitHub 上是否有新版本。
 *
 * 版本号走 Rust 的 `app_version`：它读的是打包配置（tauri.conf.json）里的版本，
 * 与安装出来的程序一致（前端 package.json 有可能忘记同步）。
 *
 * 新版本检查拉的是**本项目**的 GitHub Release（不是所连服务器的版本），
 * 失败、超时、离线都当作「没有新版本」，不打扰用户。
 */

import { computed, ref } from 'vue'
import { getDesktop } from '@/platform'

// 6 小时内不重复请求：GitHub 未登录接口限流 60 次/小时，不能每次启动都打
const CACHE_TTL = 6 * 60 * 60 * 1000
const RELEASE_REPO = 'miracleEverywhere/dst-management-platform-desktop'
const CACHE_KEY = 'dmp-desktop-latest-release'

/** 当前安装的版本（如 "3.2.3"），取不到时为空串 */
export const appVersion = ref('')

/** GitHub 上最新 Release 的 tag（如 "v3.2.4"），取不到时为空串 */
export const latestVersion = ref('')

const parseVersion = value => String(value || '')
  .trim()
  .replace(/^v/i, '')
  .split(/[.\-+]/)
  .map(part => Number.parseInt(part, 10) || 0)

/** latest 是否比 current 新（semver 风格，`v` 前缀可选） */
export const isNewerVersion = (latest, current) => {
  if (!latest || !current) return false

  const next = parseVersion(latest)
  const now = parseVersion(current)

  for (let index = 0; index < Math.max(next.length, now.length); index++) {
    const left = next[index] || 0
    const right = now[index] || 0

    if (left > right) return true
    if (left < right) return false
  }

  return false
}

const readCache = () => {
  try {
    const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null')

    if (cached && typeof cached.latest === 'string' && Date.now() - Number(cached.at) < CACHE_TTL) {
      return cached.latest
    }
  } catch {
    // 缓存坏了就当没有，重新请求
  }

  return ''
}

const fetchLatestRelease = async () => {
  const cached = readCache()

  if (cached) return cached

  try {
    // 走桌面门面：Tauri 下由 Rust 发出请求，不受 WebView 同源策略限制
    const response = await getDesktop().net.fetch(
      `https://api.github.com/repos/${RELEASE_REPO}/releases/latest`,
      { headers: { accept: 'application/vnd.github+json' } },
    )

    if (!response.ok) return ''

    const data = await response.json()
    const latest = typeof data?.tag_name === 'string' ? data.tag_name : ''

    if (latest) {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), latest }))
    }

    return latest
  } catch (error) {
    console.warn('[appInfo] 检查新版本失败，按「没有新版本」处理', error)

    return ''
  }
}

let initializing = null

/** 读取版本号 + 检查新版本（幂等；每个窗口各初始化一次） */
export const initAppInfo = () => {
  initializing ??= (async () => {
    try {
      appVersion.value = (await getDesktop().app.version()) || ''
    } catch {
      appVersion.value = ''
    }

    latestVersion.value = await fetchLatestRelease()
  })()

  return initializing
}

/** 当前版本是否落后于 GitHub 上的最新版本 */
export const hasUpdate = computed(() => isNewerVersion(latestVersion.value, appVersion.value))
