<template>
  <v-btn
    v-tooltip="t('global.document')"
    icon="ri-book-marked-line"
    color="default"
    variant="text"
    rel="noopener noreferrer"
    @click="openDocument"
  />
</template>

<script setup>
import { useI18n } from "vue-i18n"
import { getDesktop } from '@/platform'

const desktop = getDesktop()

const { t } = useI18n()

const openDocument = () => {
  desktop.browser.open("https://miraclesses.top/")
}
</script>

