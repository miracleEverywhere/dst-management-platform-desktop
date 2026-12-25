import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'
import vuetify from 'vite-plugin-vuetify'
import svgLoader from 'vite-svg-loader'

// import { compression } from 'vite-plugin-compression2'
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer'

// 自定义插件：将 configFile @use 注入到 Vuetify 的 SASS 文件
// 替代 vite-plugin-vuetify 的 styles.configFile 方案，避开其虚拟模块 tempFiles Map 的竞争条件
function vuetifyConfigStyles(configFilePath) {
  let configFileAbsolute

  return {
    name: 'vuetify:config-styles',
    enforce: 'pre',
    configResolved(config) {
      configFileAbsolute = path.resolve(config.root, configFilePath)
    },
    transform(code, id) {
      if (!id.includes('node_modules/vuetify/')) return null
      if (!id.endsWith('.sass') && !id.endsWith('.scss')) return null
      const suffix = id.endsWith('.scss') ? ';\n' : '\n'

      const fileUrl = pathToFileURL(configFileAbsolute).href

      return `@use '${fileUrl}' as *${suffix}${code}`
    },
  }
}

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: true,

    // 避免 src-tauri 的 Rust 编译产物触发前端热更新
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  plugins: [
    vue(),

    // Vuetify 插件应该在 vue() 之后立即加载
    // 使用 styles: 'sass' 直接解析而非虚拟模块，避免 tempFiles 竞争导致 404
    // 自定义变量注入由上面的 vuetifyConfigStyles 插件完成
    vuetify({
      autoImport: true,
      styles: 'sass',
    }),
    vuetifyConfigStyles('src/assets/styles/variables/_vuetify.scss'),
    vueJsx(),

    // compression({
    //   algorithms: ['gzip'],
    // }),
    // 构建时跳过 dmp.svg 的 SVGO 优化：
    // 该 logo 是嵌套 <svg> + <g transform> 的结构，SVGO 会把 <g> 上的 transform
    // 合并到内层 <svg> 元素上；WebKit（macOS WKWebView）不支持嵌套 svg 的
    // transform 属性，会把整个 logo 渲染成空白（Windows WebView2 正常）。
    // 跳过优化、原样拷贝即可在两端都正常显示。
    ViteImageOptimizer({ exclude: ['dmp.svg'] }),
    Components({
      dirs: ['src/@core/components', 'src/components'],
      dts: true,
      resolvers: [
        componentName => {
          if (componentName === 'VueApexCharts')
            return { name: 'default', from: 'vue3-apexcharts', as: 'VueApexCharts' }
        },
      ],
    }),
    AutoImport({
      imports: ['vue', 'vue-router', '@vueuse/core', '@vueuse/math', 'pinia'],
      vueTemplate: true,
      ignore: ['useCookies', 'useStorage'],
      eslintrc: {
        enabled: true,
        filepath: './.eslintrc-auto-import.json',
      },
    }),
    svgLoader(),
  ],
  define: { 'process.env': {} },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@core': fileURLToPath(new URL('./src/@core', import.meta.url)),
      '@layouts': fileURLToPath(new URL('./src/@layouts', import.meta.url)),
      '@images': fileURLToPath(new URL('./src/assets/images/', import.meta.url)),
      '@styles': fileURLToPath(new URL('./src/assets/styles/', import.meta.url)),
      '@store': fileURLToPath(new URL('./src/plugins/store/', import.meta.url)),
      '@configured-variables': fileURLToPath(new URL('./src/assets/styles/variables/_template.scss', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 500,

    // 说明：本项目用的 Vite 8（rolldown 版）实测不会清空 outDir（连 CLI 的 --emptyOutDir 也无效），
    // 所以真正的清理由 scripts/clean-dist.mjs 在 `pnpm build` 里完成；这里保留配置以备依赖升级后生效。
    emptyOutDir: true,
  },
  optimizeDeps: {
    exclude: ['vuetify'],
    entries: [
      './src/**/*.vue',
    ],
  },
})
