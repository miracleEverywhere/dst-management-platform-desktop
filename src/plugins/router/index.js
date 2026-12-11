import { createRouter, createWebHashHistory } from 'vue-router'
import { getDesktop } from '@/platform'
import { routes } from './routes'

const router = createRouter({
  // history: createWebHistory(import.meta.env.BASE_URL),
  history: createWebHashHistory(),
  routes,
})

// 主进程/桌面壳下发的强制跳转（例如切到 dashboard 窗口时重定向到首页）
getDesktop().events.onNavigate(path => {
  router.push(path).catch(() => {})
})

export default function (app) {
  app.use(router)
}
export { router }
