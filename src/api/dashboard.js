import http from "@/utils/axios"

export default {
  exec: {
    game: {
      url: `/dashboard/exec/game`,
      post: async function (data) {
        return await http.post(this.url, data)
      },
    },
  },
  info: {
    base: {
      url: `/dashboard/info/base`,
      get: async function (data) {
        return await http.get(this.url, data)
      },
    },
    sys: {
      url: `/dashboard/info/sys`,
      get: async function (data, config) {
        // config 用于 entry 页按卡片指定目标服务器（config.server），避免轮询时改写全局连接信息
        return await http.get(this.url, data, config)
      },
    },
  },
  connectionCode: {
    url: `/dashboard/connection_code`,
    get: async function (data) {
      return await http.get(this.url, data)
    },
    put: async function (data) {
      return await http.put(this.url, data)
    },
  },
  check: {
    lobby: {
      url: `/dashboard/check/lobby`,
      post: async function (data) {
        return await http.post(this.url, data)
      },
    },
  },
}