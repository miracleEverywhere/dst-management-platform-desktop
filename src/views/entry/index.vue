<template>
  <div class="header">
    <div class="fcc">
      <nav-header />
    </div>
    <div class="fcc">
      <github />
      <document />
      <lang-select />
      <navbar-theme-switcher />
      <!-- 自动刷新开关：状态存 desktop.store（与服务器列表同一个键值库），关闭后各卡片不再周期性轮询 -->
      <v-btn
        v-tooltip="autoRefresh ? t('entry.autoRefreshOn') : t('entry.autoRefreshOff')"
        :icon="autoRefresh ? 'ri-play-circle-line' : 'ri-pause-circle-line'"
        color="default"
        variant="text"
        @click="toggleAutoRefresh"
      />
      <refresh />
    </div>
  </div>
  <div>
    <v-row class="ma-4">
      <v-col
        v-for="(dmp, index) in dmps"
        :key="dmp.id"
        cols="12"
        sm="6"
      >
        <!-- idx 用于把多台服务器的轮询错峰（见 dmp.vue 的 startRequests） -->
        <dmp
          :dmp="dmp"
          :idx="index"
          :auto-refresh="autoRefresh"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <dmp :auto-refresh="autoRefresh" />
      </v-col>
    </v-row>
  </div>
</template>

<script setup>
import NavHeader from "@/layouts/components/NavHeader.vue"
import Github from "@/layouts/components/Github.vue"
import LangSelect from "@/layouts/components/LangSelect.vue"
import Document from "@/layouts/components/Document.vue"
import NavbarThemeSwitcher from "@/layouts/components/NavbarThemeSwitcher.vue"
import { getDesktop } from '@/platform'
import { DB_KEY } from "@/config"
import useGlobalStore from "@store/global"
import Dmp from "@/views/entry/components/dmp.vue"
import Refresh from "@/layouts/components/Refresh.vue"
import { useI18n } from "vue-i18n"

const { t } = useI18n()

const desktop = getDesktop()

const globalStore = useGlobalStore()

const dmps = ref([])

// 自动刷新开关：读自 desktop.store（与 dmps 同一个键值库），没存过时按「开启」处理。
// 刷新窗口 / 重启应用后沿用上次的选择。
const autoRefresh = ref(true)

const getAutoRefresh = () => {
  // 契约：缺失键返回 ''，因此只有明确存成 false 才算关闭
  autoRefresh.value = desktop.store.get(DB_KEY.autoRefresh) !== false
}

const toggleAutoRefresh = () => {
  autoRefresh.value = !autoRefresh.value
  desktop.store.set(DB_KEY.autoRefresh, autoRefresh.value)
}

// 在 setup 阶段同步读一次：卡片是子组件，比父组件的 onMounted 更早挂载，
// 若等到 onMounted 再读，第一轮会先按「开启」跑一次再被改回关闭。
getAutoRefresh()

const getDmps = () => {
  const dbConfigs = desktop.store.get(DB_KEY.dmps) || []
  if (dbConfigs.length === 0) {
    desktop.store.set(DB_KEY.dmps, [])
  } else {
    dmps.value = dbConfigs
  }
}

onMounted(() => {
  // desktop.store.clear()
  getDmps()
})
</script>

<style lang="scss" scoped>
@use "@core/scss/template/pages/page-auth";
.header {
  padding: 16px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>

