<template>
  <!-- 初始loading，在路由加载完成前显示 -->
  <div
    v-if="showInitialLoading"
    class="initial-loading"
  >
    <div class="loading-bg">
      <div class="loading-logo">
        <img
          src="/dmp.svg"
          alt="DMP"
          style="width: 100px; height: auto;"
        >
      </div>
      <div class="loading">
        <div class="effect-1 effects" />
        <div class="effect-2 effects" />
        <div class="effect-3 effects" />
      </div>
    </div>
  </div>

  <!-- 应用主内容 -->
  <v-app
    v-if="!showInitialLoading"
    :class="{ 'app-bare': isTrayMenu }"
  >
    <message />
    <readme-dialog />
    <router-view
      v-if="showRouter"
      :key="routerKey"
    />
  </v-app>
</template>

<script setup>
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from "vue-i18n"
import { getBrowserLang } from "@/utils/tools.js"
import { useLocale } from "vuetify/framework"
import useGlobalStore from '@store/global'
import { useThemeMode } from '@/utils/theme'
import { getDesktop } from '@/platform'
import { initAppInfo, appVersion, hasUpdate } from '@/utils/appInfo'

const router = useRouter()
const route = useRoute()
const i18n = useI18n()
const globalStore = useGlobalStore()
const { current } = useLocale()
const desktop = getDesktop()

// 托盘右键菜单是独立的小窗口：不显示首屏 loading，也不画不透明底色
const isTrayMenu = computed(() => route.path === '/tray-menu')

// 主题偏好（跟随系统 / 明亮 / 黑暗）解析出的实际明暗主题，统一在这里同步给 Vuetify
const { resolvedTheme, applyResolvedTheme } = useThemeMode()

watch(resolvedTheme, value => applyResolvedTheme(value), { immediate: true })

const showRouter = ref(true)
const routerKey = ref(0)

const refresh = async () => {
  // 1. 隐藏 router-view
  showRouter.value = false

  // 2. 等待 DOM 更新
  await nextTick()

  // 3. 改变 key（可选）
  routerKey.value += 1

  // 4. 再次等待 DOM 更新
  await nextTick()

  // 5. 重新显示 router-view
  showRouter.value = true
}

// 控制loading显示（托盘菜单窗口直接跳过首屏 loading）
const showInitialLoading = ref(!isTrayMenu.value)

// 标记是否已经初始化完成
const isInitialized = ref(false)

// 标记路由是否就绪
let routerReady = false

// 标记是否已经开始路由切换
let routeChanged = false

// 把语言应用到 i18n 与 Vuetify locale（切语言、跨窗口同步都走这里）
const applyLanguage = language => {
  if (!language) return

  i18n.locale.value = language

  switch (language) {
    case 'zh':
      current.value = 'zhHans'
      break
    case 'en':
      current.value = 'en'
      break
    default:
      current.value = 'zhHans'
  }
}

// 初始化i18n
const initI18n = () => {
  if (globalStore.language === "") {
    const language = getBrowserLang()

    globalStore.language = language
    applyLanguage(language)
  } else {
    applyLanguage(globalStore.language)
  }
}

// 语言变了（自己切的 / 其它窗口同步过来的）就立刻应用
watch(() => globalStore.language, language => applyLanguage(language))

// ---------------------------------------------------------------------------
// 窗口标题 / 托盘 hover：名称 · 版本号 ·（有新版本）
// ---------------------------------------------------------------------------
const { t } = i18n

const windowTitle = computed(() => {
  const parts = [t('global.title')]

  if (appVersion.value) parts.push(`v${appVersion.value}`)
  if (hasUpdate.value) parts.push(t('global.newVersion'))

  return parts.join(' · ')
})

watch(windowTitle, title => {
  desktop.window.setTitle(title)
  desktop.tray.setTooltip(title)
}, { immediate: true })

// ---------------------------------------------------------------------------
// 多窗口同步：主窗口改了主题/语言，托盘菜单窗口靠 storage 事件跟上
// ---------------------------------------------------------------------------
const onStorage = event => {
  if (event.key !== 'dmp-global' || !event.newValue) return

  try {
    const next = JSON.parse(event.newValue) || {}

    if (next.theme && next.theme !== globalStore.theme) globalStore.theme = next.theme
    if (next.language && next.language !== globalStore.language) globalStore.language = next.language
  } catch {
    // 持久化数据损坏时忽略
  }
}

// 隐藏loading的方法
const hideLoading = () => {
  if (showInitialLoading.value) {
    // 添加淡出效果
    setTimeout(() => {
      showInitialLoading.value = false
    }, 300)
  }
}

// 监听路由就绪
router.isReady().then(() => {
  routerReady = true

  // 如果i18n也初始化完成了，就隐藏loading
  if (isInitialized.value) {
    hideLoading()
  }
}).catch(err => {
  console.error('路由初始化失败:', err)
  routerReady = true
  isInitialized.value = true

  // 路由初始化失败也隐藏loading
  setTimeout(() => {
    hideLoading()
  }, 500)
})

// 监听路由变化
const removeAfterEach = router.afterEach((to, from) => {
  routeChanged = true

  // 路由切换后，如果还在显示loading，就隐藏它
  if (showInitialLoading.value && to.path !== from.path) {
    hideLoading()
  }
})

onMounted(() => {
  initI18n()
  isInitialized.value = true

  // 版本号 + GitHub 新版本检查（失败静默；标题会自动跟着更新）
  initAppInfo()
  window.addEventListener('storage', onStorage)

  // 如果路由已经就绪，就隐藏loading
  if (routerReady) {
    hideLoading()
  }

  // 防抖：如果超过5秒还没隐藏loading，强制隐藏
  setTimeout(() => {
    if (showInitialLoading.value) {
      hideLoading()
    }
  }, 5000)
})

onBeforeUnmount(() => {
  removeAfterEach?.()
  window.removeEventListener('storage', onStorage)
})
</script>

<style scoped>
/* 初始loading样式 */
.initial-loading {
  position: fixed;
  z-index: 99999;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: var(--initial-loader-bg, #fff);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem 0;
  margin: 0;
  overflow: hidden;
}

.loading-bg {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  gap: 1rem 0;
}

.loading-logo {
  margin-bottom: 1rem;
}

.loading {
  position: relative;
  box-sizing: border-box;
  border: 3px solid transparent;
  border-radius: 50%;
  height: 55px;
  width: 55px;
}

.loading .effect-1,
.loading .effect-2,
.loading .effect-3 {
  position: absolute;
  box-sizing: border-box;
  border: 3px solid transparent;
  border-radius: 50%;
  height: 100%;
  width: 100%;
  border-left: 3px solid var(--initial-loader-color, #eee);
}

.loading .effect-1 {
  animation: rotate 1s ease infinite;
}

.loading .effect-2 {
  animation: rotate-opacity 1s ease infinite 0.1s;
}

.loading .effect-3 {
  animation: rotate-opacity 1s ease infinite 0.2s;
}

.loading .effects {
  transition: all 0.3s ease;
}

@keyframes rotate {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

@keyframes rotate-opacity {
  0% {
    opacity: 0.1;
    transform: rotate(0deg);
  }
  100% {
    opacity: 1;
    transform: rotate(360deg);
  }
}
</style>

<style>
/*
 * 托盘右键菜单窗口是透明窗口（无边框 + 圆角卡片）：
 * 必须去掉 Vuetify 默认的不透明底色，否则圆角外面会露方块。
 * 只在带 app-bare 类时生效，不影响主窗口。
 */
.v-application.app-bare,
.v-application.app-bare .v-application__wrap {
  background: transparent !important;
}
</style>
