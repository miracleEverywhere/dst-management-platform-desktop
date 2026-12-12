/**
 * 基于 fetch + ReadableStream 的 SSE 客户端。
 *
 * 为什么不用 EventSource：DMP 的流式接口用 `X-DMP-TOKEN` 请求头鉴权，
 * 而 EventSource 不允许自定义请求头。
 *
 * 为什么不用裸 fetch：Tauri 的 WebView 受同源策略约束（服务端没有 CORS 头），
 * 必须走 `getDesktop().net.fetch` 交给 Rust 发出；纯浏览器下它就是原生 fetch。
 *
 * 参考实现：dst-management-platform-web/src/utils/sse.js（逻辑保持一致，便于两端同步）
 */

import { showSnackbar } from '@/utils/snackbar'
import { getToken } from '@/utils/tools'
import { persistRefreshedToken } from '@/utils/session'
import useUserStore from '@store/user'
import useGlobalStore from '@store/global.js'
import { getDesktop } from '@/platform'

export class SSEError extends Error {
  constructor(message, code = 0, retryable = false) {
    super(message)
    this.name = 'SSEError'
    this.code = Number(code) || 0
    this.retryable = retryable

    // message 是前端自己拼的技术文案（没有后端文案可展示），页面应改用本地化提示。
    this.transport = false
  }
}

// 传输层故障：没有可展示给用户的后端文案，标记出来交给页面本地化。
const transportError = (message, code = 0, retryable = false) => {
  const error = new SSEError(message, code, retryable)

  error.transport = true

  return error
}

// 业务错误码（含 420，例如日志模块的 6xxx、诊断模块的 10xxx）不应该重试；
// HTTP 状态码（4xx/5xx）可能只是网关临时故障，继续重试。
const shouldStopRetry = code => {
  const value = Number(code) || 0

  return value === 420 || value >= 1000
}

// 与 axios 的 420 处理保持一致：清空连接信息并切回 entry 窗口
const handleAuthExpired = async message => {
  const userStore = useUserStore()
  const globalStore = useGlobalStore()

  showSnackbar(message || '登录已过期', 'error')
  await userStore.clearStore()

  if (!globalStore.entry.inEntry) {
    globalStore.entry = {
      ip: '',
      port: '',
      token: '',
      protocol: 'http',
      inEntry: true,
    }
    getDesktop().window.entry()
  }
}

// 把接口返回的相对地址补成「当前连接的 DMP 服务器」的绝对地址。
//
// Web 端页面由 DMP 服务端自己提供（同源），相对地址天然可用；
// 桌面端的页面源是 tauri://localhost（生产）/ http://localhost:5174（开发），
// 相对地址会被解析到 WebView 自己的源上，SSE 请求永远连不到后端 —— 这正是
// 「日志一直显示正在获取中 / 安装页一直正在重试」的根因。
const resolveServerURL = url => {
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(url)) return url

  const { entry } = useGlobalStore()

  if (!entry.ip) return url

  const hasPort = entry.port !== '' && entry.port !== undefined && entry.port !== null
  const port = hasPort ? `:${entry.port}` : ''
  const prefix = `${entry.protocol || 'http'}://${entry.ip}${port}`
  const path = url.startsWith('/') ? url : `/${url}`

  return `${prefix}${path}`
}

const readErrorPayload = async response => {
  const contentType = response.headers.get('content-type') || ''

  try {
    if (contentType.includes('application/json')) {
      return await response.json()
    }
    const text = await response.text()

    try {
      return JSON.parse(text)
    } catch {
      return { message: text }
    }
  } catch {
    return null
  }
}

const buildHTTPError = async response => {
  const payload = await readErrorPayload(response)
  const code = Number(payload?.code ?? payload?.status) || response.status
  const rawMessage = typeof payload?.message === 'string' ? payload.message.trim() : ''

  // 非 JSON 响应（例如网关返回 HTML 错误页）不直接展示整页内容。
  const hasServerMessage = !!rawMessage && rawMessage.length <= 300
  const message = hasServerMessage ? rawMessage : `SSE HTTP ${response.status}`

  if (code === 420) {
    // 没有后端文案时用通用提示，避免把 "SSE HTTP 420" 这类技术串弹给用户
    await handleAuthExpired(hasServerMessage ? message : '')
  }

  // 有后端文案时它就是经过 X-I18n-Lang 本地化的提示，可以直接展示。
  const error = new SSEError(message, code, false)

  error.transport = !hasServerMessage

  return error
}

const parseBlock = (block, fallbackID) => {
  let id = fallbackID
  let type = 'message'
  const dataLines = []

  for (const rawLine of block.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine

    if (!line || line.startsWith(':')) continue
    if (line.startsWith('id:')) {
      const value = Number(line.slice(3).trim())

      if (Number.isFinite(value)) id = value
      continue
    }
    if (line.startsWith('event:')) {
      type = line.slice(6).trim()
      continue
    }
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
  }

  if (!dataLines.length) return { id, type, data: null }

  const raw = dataLines.join('\n')

  try {
    return { id, type, data: JSON.parse(raw) }
  } catch {
    return { id, type, data: { raw } }
  }
}

const wait = (ms, signal) => new Promise(resolve => {
  if (signal?.aborted) {
    resolve()

    return
  }

  const cleanup = () => {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cleanup)
    resolve()
  }

  const timer = setTimeout(cleanup, ms)

  signal?.addEventListener('abort', cleanup, { once: true })
})

// 服务端会用新的 token 覆盖旧值，这里同步回 store、连接信息与磁盘上的服务器列表
const syncRefreshedToken = newToken => {
  if (!newToken) return

  const userStore = useUserStore()
  const globalStore = useGlobalStore()

  if (newToken !== userStore.token) userStore.token = newToken
  if (globalStore.entry.token && newToken !== globalStore.entry.token) {
    globalStore.entry.token = newToken
    persistRefreshedToken(newToken)
  }
}

// 连接一次 SSE，直到服务端关闭或 onEvent 返回 false（表示这是终止事件）。
export async function connectSSE(url, { token, lang, lastEventID = 0, signal, onEvent }) {
  const globalStore = useGlobalStore()

  // 桌面端的鉴权 token 保存在连接信息里，优先级高于调用方传入的本地用户态 token
  const authToken = globalStore.entry.token || token || getToken()

  const headers = {
    'Accept': 'text/event-stream',
  }

  if (authToken) headers['X-DMP-TOKEN'] = authToken
  if (lang) headers['X-I18n-Lang'] = lang
  if (lastEventID) headers['Last-Event-ID'] = String(lastEventID)

  const response = await getDesktop().net.fetch(resolveServerURL(url), {
    method: 'GET',
    headers,
    signal,
    cache: 'no-store',
  })

  if (!response.ok) {
    throw await buildHTTPError(response)
  }

  // 与 axios 拦截器一致：忽略 SSE 响应里的新令牌会一直使用即将过期的 token。
  syncRefreshedToken(response.headers.get('x-dmp-new-token') || '')

  const contentType = response.headers.get('content-type') || ''

  // 服务端在开始流之前会用普通 JSON 返回错误，按 JSON 处理。
  if (!contentType.includes('text/event-stream')) {
    throw await buildHTTPError(response)
  }
  if (!response.body) {
    throw transportError('SSE response body is not readable')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let eventID = Number(lastEventID) || 0

  try {
    while (true) {
      const { done, value } = await reader.read()

      if (done) break
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n')

      let boundary = buffer.indexOf('\n\n')

      while (boundary !== -1) {
        const block = buffer.slice(0, boundary)

        buffer = buffer.slice(boundary + 2)

        const { id, type, data } = parseBlock(block, eventID)

        eventID = id
        if (data !== null) {
          try {
            const result = onEvent?.({ id: eventID, type, data })

            if (result === false) {
              await reader.cancel().catch(() => {})

              return eventID
            }
          } catch (error) {
            await reader.cancel().catch(() => {})
            throw error
          }
        }
        boundary = buffer.indexOf('\n\n')
      }
    }

    // 兼容服务端最后一块没有空行结束的情况。
    if (buffer.trim()) {
      const { id, type, data } = parseBlock(buffer, eventID)

      eventID = id
      if (data !== null) onEvent?.({ id: eventID, type, data })
    }

    return eventID
  } finally {
    reader.releaseLock?.()
  }
}

// 在 connectSSE 之上增加断点续传重连，最多重连 maxRetries 次。
// onEvent 返回 false 表示已经收到终止事件，不再重连。
// buildURL 用于续传参数走查询串的接口（例如游戏安装的 after）：重连时会用最新偏移重新拼地址；
// 不传则沿用 url，并把偏移放在 Last-Event-ID 头里。
export async function openSSE(url, {
  token,
  lang,
  lastEventID = 0,
  signal,
  onEvent,
  onRetry,
  maxRetries = 3,
  retryDelay = 2000,
  buildURL,
}) {
  let eventID = Number(lastEventID) || 0
  let retries = 0
  let terminal = false

  const handleEvent = event => {
    const result = onEvent?.(event)

    if (result === false) terminal = true

    return result
  }

  while (!signal?.aborted) {
    try {
      eventID = await connectSSE(buildURL ? buildURL(eventID) : url, {
        token,
        lang,
        lastEventID: buildURL ? 0 : eventID,
        signal,
        onEvent: handleEvent,
      })

      if (terminal || signal?.aborted) return eventID

      // 服务端正常关闭但未收到终止事件，按断线处理。
      if (retries >= maxRetries) {
        throw transportError('SSE connection lost')
      }
      retries += 1
      onRetry?.(retries)
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') return eventID
      if (shouldStopRetry(error?.code) || retries >= maxRetries) throw error
      retries += 1
      onRetry?.(retries)
    }

    // retryDelay 可以是固定间隔，也可以是按重连次数计算的函数（指数退避）
    const delay = typeof retryDelay === 'function' ? retryDelay(retries) : retryDelay * retries

    await wait(delay, signal)
  }

  return eventID
}
