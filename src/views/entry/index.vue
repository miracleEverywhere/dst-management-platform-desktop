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
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <dmp />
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

const desktop = getDesktop()

const globalStore = useGlobalStore()

const dmps = ref([])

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

