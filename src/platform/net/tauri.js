/**
 * axios adapter：把请求交给 Rust 侧的 `tauri-plugin-http` 发出。
 *
 * 为什么必须这么做：
 * 桌面端连接的是「用户自己填的服务器地址」（http://ip:port），而 DMP 服务端（Gin）
 * 没有配置任何 CORS 头；Tauri 的三个平台 WebView 又都没有「关闭同源策略」的开关，
 * 所以 WebView 内直接发请求必然被拦截。走 Rust 发请求可以完全绕开同源策略。
 *
 * 安全提示：请求范围由 src-tauri/capabilities 里的 http scope 决定，
 * 当前放宽到任意 http/https 主机，因为服务端地址是运行期由用户输入的。
 */

const loadFetch = () => import('@tauri-apps/plugin-http').then(module => module.fetch)

const toPlainHeaders = headers => {
  if (!headers) return {}
  if (typeof headers.toJSON === 'function') return headers.toJSON()
  if (typeof headers.entries === 'function') return Object.fromEntries(headers.entries())

  return { ...headers }
}

const cleanHeaders = headers => Object.fromEntries(
  Object.entries(headers)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => [key, String(value)]),
)

const hasHeader = (headers, name) => Object.keys(headers)
  .some(key => key.toLowerCase() === name)

const setHeader = (headers, name, value) => {
  const existing = Object.keys(headers).find(key => key.toLowerCase() === name)

  if (existing) headers[existing] = value
  else headers[name] = value
}

const setDefaultHeader = (headers, name, value) => {
  if (value && !hasHeader(headers, name)) headers[name] = value
}

const isFormData = data => typeof FormData !== 'undefined' && data instanceof FormData

// axios 的 transformRequest 已经把普通对象序列化成字符串，这里只需处理二进制边界情况
const prepareBody = async data => {
  if (data === undefined || data === null) return { body: undefined, contentType: null, overrideContentType: false }

  if (typeof data === 'string') return { body: data, contentType: null, overrideContentType: false }

  if (typeof URLSearchParams !== 'undefined' && data instanceof URLSearchParams) {
    return { body: data.toString(), contentType: 'application/x-www-form-urlencoded;charset=utf-8', overrideContentType: false }
  }

  if (isFormData(data)) {
    // Rust 侧只接收字节：这里先把 FormData 序列化成 multipart 字节，
    // boundary 是本次序列化产生的，因此必须强制覆盖 content-type（不能沿用 axios 的默认值）
    const serialized = new Response(data)

    return {
      body: await serialized.arrayBuffer(),
      contentType: serialized.headers.get('content-type'),
      overrideContentType: true,
    }
  }

  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return { body: data, contentType: data.type || null, overrideContentType: false }
  }

  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    return { body: data, contentType: null, overrideContentType: false }
  }

  return { body: JSON.stringify(data), contentType: 'application/json', overrideContentType: false }
}

const readData = async (response, responseType) => {
  switch (responseType) {
    case 'blob':
      return await response.blob()
    case 'arraybuffer':
      return await response.arrayBuffer()
    case 'json':
      return await response.json()
    case 'stream':
      return response.body
    case 'text':
      return await response.text()
    default:
      // 默认走文本，交给 axios 的 transformResponse 解析 JSON
      return await response.text()
  }
}

const buildResponse = (config, response, data) => ({
  data,
  status: response.status,
  statusText: response.statusText,
  headers: Object.fromEntries(response.headers.entries()),
  config,
  request: null,
})

// 镜像 axios 内置 adapter 的错误形状（不额外塞 response.data，避免改变现有拦截器行为）
const createHTTPError = (config, axiosResponse) => {
  const error = new Error(`Request failed with status code ${axiosResponse.status}`)

  error.isAxiosError = true
  error.code = axiosResponse.status >= 400 && axiosResponse.status < 500
    ? 'ERR_BAD_REQUEST'
    : 'ERR_BAD_RESPONSE'
  error.config = config
  error.response = axiosResponse
  error.status = axiosResponse.status

  return error
}

const createTransportError = (config, cause, timedOut) => {
  if (timedOut) {
    const error = new Error(`timeout of ${config.timeout}ms exceeded`)

    error.isAxiosError = true
    error.code = 'ECONNABORTED'
    error.config = config

    return error
  }

  const error = new Error(cause?.message || 'Network Error')

  error.isAxiosError = true
  error.code = 'ERR_NETWORK'
  error.config = config
  error.cause = cause

  return error
}

/**
 * @param {(config: any) => string} resolveURL 由调用方注入（使用 axios 实例的 getUri）
 * @param {{ fetch?: (url: string, init?: any) => Promise<any> }} [overrides]
 *        测试时可注入替身 fetch（scripts/check-tauri-adapter.mjs 用它做离线校验）
 * @returns {(config: any) => Promise<any>}
 */
export const createTauriAdapter = (resolveURL, overrides = {}) => {
  let fetchPromise = null

  const getFetch = () => {
    if (overrides.fetch) return Promise.resolve(overrides.fetch)

    fetchPromise ??= loadFetch()

    return fetchPromise
  }

  return async function tauriAdapter(config) {
    const fetch = await getFetch()

    const headers = cleanHeaders(toPlainHeaders(config.headers))
    const controller = new AbortController()
    const timeout = Number(config.timeout) || 0
    let timedOut = false
    let timer = null

    if (timeout > 0) {
      timer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, timeout)
    }

    if (config.signal) {
      if (config.signal.aborted) controller.abort()
      else config.signal.addEventListener('abort', () => controller.abort(), { once: true })
    }

    try {
      const { body, contentType, overrideContentType } = await prepareBody(config.data)

      if (overrideContentType && contentType) setHeader(headers, 'content-type', contentType)
      else setDefaultHeader(headers, 'content-type', contentType)

      const response = await fetch(resolveURL(config), {
        method: String(config.method || 'get').toUpperCase(),
        headers,
        body,
        signal: controller.signal,
      })

      const data = await readData(response, config.responseType)
      const axiosResponse = buildResponse(config, response, data)

      if (typeof config.validateStatus === 'function' && !config.validateStatus(axiosResponse.status)) {
        throw createHTTPError(config, axiosResponse)
      }

      return axiosResponse
    } catch (error) {
      if (error?.isAxiosError) throw error
      throw createTransportError(config, error, timedOut)
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
}

export default createTauriAdapter
