<template>
  <v-btn
    v-tooltip="t('global.refresh')"
    icon="ri-refresh-line"
    color="default"
    variant="text"
    @click="desktop.window.reload()"
  />
</template>

<script setup>
import { getDesktop } from '@/platform'
import { useI18n } from "vue-i18n"

const desktop = getDesktop()

const { t } = useI18n()
</script>
