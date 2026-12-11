import { createApp } from 'vue'
import App from '@/App.vue'
import { registerPlugins } from '@core/utils/plugins'
import { getDesktop } from '@/platform'
import directives from "@/directives"

// Styles
import '@core/scss/template/index.scss'
import '@layouts/styles/index.scss'

// Create vue app
const app = createApp(App)


// Register plugins
registerPlugins(app)
app.use(directives)

// Mount vue app
// 挂载前先做一次性数据迁移（Tauri 首次启动会把旧 Electron 配置导入 localStorage），
// 否则 entry 页 onMounted 时读不到已保存的服务器列表
const bootstrap = async () => {
  await getDesktop().migrate()

  app.mount('#app')
}

bootstrap()
