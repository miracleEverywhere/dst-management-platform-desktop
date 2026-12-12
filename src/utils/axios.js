import axios from 'axios'
import { showSnackbar } from '@/utils/snackbar'
import { getToken } from "@/utils/tools"
import useUserStore from "@store/user"
import { ApiVersion } from "@/config"
import useGlobalStore from "@store/global.js"
import { persistRefreshedToken } from "@/utils/session"
import { getDesktop } from '@/platform'


// 创建一个 axios 实例
const instance = axios.create({
  baseURL: '',
  timeout: 600000, // 请求超时时间
})

const desktop = getDesktop()

// 桌面壳适配：Tauri 的 WebView 受同源策略约束，而 DMP 服务端没有 CORS 头，
// 因此把请求交给 Rust（tauri-plugin-http）发出；浏览器实现返回 null 时保持默认 adapter。
const desktopAdapter = desktop.net.attach(instance)

if (desktopAdapter) instance.defaults.adapter = desktopAdapter

// 请求拦截器：在请求发送之前添加 token
instance.interceptors.request.use(
  config => {
    const globalStore = useGlobalStore()

    // 请求可以用 config.server 指定目标服务器（如 entry 页的多张卡片各自轮询自己的机器），
    // 未指定时沿用全局连接信息。桌面端永远连「用户填写的地址」，没有静态 baseURL。
    const server = config.server || globalStore.entry
    const ip = typeof server.ip === 'string' ? server.ip.trim() : server.ip

    if (!ip) {
      // 直接返回一个被拒绝的 Promise，阻止请求发送
      return Promise.reject(new Error('IP address is empty'))
    }

    config.baseURL = `${server.protocol || 'http'}://${ip}:${server.port}/${ApiVersion}`

    // 指定了服务器时只能用它自己的 token：不能用本地用户态（dmp-user）里的 token 兜底，
    // 否则会拿 A 机器的 JWT 去请求 B 机器，后端返回「token认证失败」。
    const token = config.server ? server.token : (globalStore.entry.token || getToken())

    // 如果 token 存在，将其添加到请求头中
    if (token) {
      config.headers['X-DMP-TOKEN'] = token
    }

    config.headers["X-I18n-Lang"] = globalStore.language

    return config
  },
  error => {
    // 请求错误处理
    return Promise.reject(error)
  },
)

// 请求配置里带 silent: true 时不再弹全局错误提示，由页面自己展示状态。
// 用于轮询这类会周期性失败（服务重启中）或需要静默降级的请求。
const isSilent = config => config?.silent === true

// 业务错误：保留后端错误码，页面可以按 code 做针对性处理（例如 10061 引导配置 AI 模型）
const buildBusinessError = data => {
  const error = new Error(data?.message || "服务器偷偷跑到火星去玩了")

  error.code = Number(data?.code ?? data?.status) || 0
  error.data = data || {}

  return error
}

// 登录失效：清空持久化的用户态，并切回 entry 窗口
const handleAuthExpired = async message => {
  const userStore = useUserStore()
  const globalStore = useGlobalStore()

  showSnackbar(message || "服务器偷偷跑到火星去玩了", 'error')

  await userStore.clearStore()

  if (!globalStore.entry.inEntry) {
    globalStore.entry = {
      ip: '',
      port: '',
      token: '',
      protocol: 'http',
      inEntry: true,
    }
    desktop.window.entry()
  }
}

// 响应拦截器：处理响应数据
instance.interceptors.response.use(
  async response => {
    // 1. 如果是文件下载（responseType 为 blob），直接返回
    if (response.config.responseType === 'blob') {
      return response
    }

    const status = Number(response.data.status ?? response.data.code)
    if (status === 200) {
      // 服务器连接状态，非后端返回的status 或者 code
      // 这里的后端可能是code OR status 和 message OR message需要看后端传递的是什么？
      // console.log("200状态", status);

      // 后端如果传回token，则使用新token
      const newToken = response.headers['x-dmp-new-token'] || ''
      if (newToken) {
        const userStore = useUserStore()

        if (newToken !== userStore.token) userStore.token = newToken

        // entry 页的卡片请求（config.server）不经过全局连接信息，不能被它们刷新
        if (!response.config.server) {
          const globalStore = useGlobalStore()

          if (globalStore.entry.token) globalStore.entry.token = newToken
          persistRefreshedToken(newToken)
        }
      }

      return response.data
    } else if (status === 420) {
      await handleAuthExpired(response.data.message)

      return Promise.reject(response.data)
    } else {
      if (!isSilent(response.config)) {
        showSnackbar(response.data.message || "服务器偷偷跑到火星去玩了", 'error')
      }

      return Promise.reject(buildBusinessError(response.data)) // 异常对象保留 code/data，页面可按错误码处理
    }
  },
  error => {
    // 响应错误处理
    if (error.message === 'IP address is empty') {
      // 不处理 IP 为空
      return Promise.reject(error)
    }

    error.data = error.data || {}
    if (error.data.message) {
      if (!isSilent(error.config)) {
        showSnackbar(error.status + " " + error.data.message, 'error')
      }
    } else {
      error.data.message = "连接到服务器失败"
      if (!isSilent(error.config)) {
        showSnackbar(error.data.message, 'error')
      }
    }

    return Promise.reject(error) // 将错误返回给 try{} catch(){} 中进行捕获，就算不进行捕获，上方 res.data.status != 200也会抛出提示。
  },
)

// 封装常用的请求方法
const http = {
  get: (url, params, config) => instance.get(url, { params, ...config }),
  post: (url, data, config) => instance.post(url, data, config),
  put: (url, data, config) => instance.put(url, data, config),
  delete: (url, data, config) => instance.delete(url, {
    headers: { 'Content-Type': 'application/json' },
    data: data,
    ...config,
  }),
  download: async (url, params, filename) => {
    // Tauri 的 WKWebView / WebView2 不支持「blob + <a download>」的保存流程，
    // 因此改走「原生保存对话框 + Rust 流式下载 + 任务栏进度」。
    if (desktop.kind === 'tauri') {
      const globalStore = useGlobalStore()
      const baseURL = `${globalStore.entry.protocol || 'http'}://${globalStore.entry.ip}:${globalStore.entry.port}/${ApiVersion}`
      const search = params ? `?${new URLSearchParams(params).toString()}` : ''

      const saved = await desktop.download.file(`${baseURL}${url}${search}`, filename, {
        token: globalStore.entry.token,
      })

      // 用户取消保存对话框
      if (!saved) return null

      return { saved }
    }

    try {
      // 设置 responseType 为 blob
      const response = await instance.get(url, {
        params,
        responseType: 'blob',
      })

      // 后端业务错误仍以 HTTP 200 + JSON 返回，这里需要还原成错误提示
      if (response.data?.type?.includes('application/json')) {
        const payload = JSON.parse(await response.data.text())
        const status = Number(payload.status ?? payload.code)

        if (status === 420) {
          await handleAuthExpired(payload.message || '登录已过期')

          throw payload
        }

        showSnackbar(payload.message || '下载文件失败', 'error')
        throw payload
      }

      // 创建 Blob 对象
      const blob = new Blob([response.data])

      // 创建下载链接
      const downloadUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = downloadUrl

      // 设置文件名
      if (filename) {
        link.download = filename
      } else {
        // 尝试从响应头获取文件名
        const contentDisposition = response.headers['content-disposition']
        if (contentDisposition) {
          // 优先使用 RFC 5987 的 filename*，服务端同时返回两个字段时避免拿到 ASCII 占位名
          const encodedMatch = contentDisposition.match(/filename\*=utf-8''([^;]+)/i)
          const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i)

          if (encodedMatch && encodedMatch[1]) {
            link.download = decodeURIComponent(encodedMatch[1])
          } else if (plainMatch && plainMatch[1]) {
            link.download = plainMatch[1]
          }
        } else {
          // 如果没有文件名，使用默认文件名
          link.download = 'download'
        }
      }

      // 触发下载
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      // 释放 URL 对象
      window.URL.revokeObjectURL(downloadUrl)

      return response
    } catch (error) {
      console.error('下载文件失败:', error)
      throw error
    }
  },
}

export default http
