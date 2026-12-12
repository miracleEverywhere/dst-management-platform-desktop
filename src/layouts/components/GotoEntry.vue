<template>
  <v-btn
    v-tooltip="t('global.backEntry')"
    icon="ri-logout-box-r-line"
    color="default"
    variant="text"
    @click="handleOut"
  />
</template>

<script setup>
import { getDesktop } from '@/platform'
import useUserStore from '@store/user'
import { useI18n } from "vue-i18n"
import useGlobalStore from "@store/global"

const desktop = getDesktop()


const { t } = useI18n()
const userStore = useUserStore()
const globalStore = useGlobalStore()

const handleOut = () => {
  // 结构必须与 store 里的 entry 一致（缺 id / protocol 会让后续请求拼不出地址）
  globalStore.entry = {
    id: '',
    ip: '',
    port: '',
    token: '',
    protocol: 'http',
    inEntry: true,
  }
  userStore.clearStore()
  desktop.window.entry()
}
</script>
