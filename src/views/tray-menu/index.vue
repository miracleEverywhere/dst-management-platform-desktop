<template>
  <div
    class="tray-menu"
    @click.self="close"
  >
    <div class="tray-menu__card">
      <div class="tray-menu__header">
        <img
          class="tray-menu__logo"
          src="/dmp.svg"
          alt="DMP"
        >
        <div class="tray-menu__heading">
          <div class="tray-menu__title">
            {{ t('global.title') }}
          </div>
          <div class="tray-menu__subtitle">
            {{ t('tray.subtitle') }}
          </div>
        </div>
      </div>

      <div class="tray-menu__divider" />

      <button
        v-for="item in items"
        :key="item.action"
        type="button"
        class="tray-menu__item"
        :class="{ 'tray-menu__item--danger': item.danger }"
        @click="run(item.action)"
      >
        <v-icon
          :icon="item.icon"
          size="17"
          class="tray-menu__icon"
        />
        <span class="tray-menu__label">{{ t(item.label) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { getDesktop } from '@/platform'
import { appVersion } from '@/utils/appInfo'

const { t } = useI18n()
const desktop = getDesktop()

// 与 src-tauri/src/lib.rs 的 tray_menu_action 一一对应
const items = [
  { action: 'open', icon: 'ri-window-2-line', label: 'tray.open' },
  { action: 'reload', icon: 'ri-refresh-line', label: 'tray.reload' },
  { action: 'about', icon: 'ri-information-2-line', label: 'tray.about' },
  { action: 'quit', icon: 'ri-shut-down-line', label: 'tray.quit', danger: true },
]

const run = action => {
  // 「关于」是原生消息框：文案由这里按当前语言拼好传过去
  if (action === 'about') {
    desktop.tray.action(action, {
      title: t('tray.about'),
      message: t('tray.aboutMessage', { version: appVersion.value || '—' }),
    })

    return
  }

  desktop.tray.action(action)
}

// 点在卡片外的透明留白（投影区）上也要能收起菜单：那里还是窗口范围，不会触发失焦
const close = () => desktop.tray.action('hide')

const onKeydown = event => {
  if (event.key === 'Escape') desktop.tray.action('hide')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/*
 * 窗口比卡片大一圈：四周 16px 是留白，用来画投影（与 src-tauri/src/lib.rs 的
 * TRAY_MENU_CARD_WIDTH / CARD_HEIGHT / SHADOW_MARGIN 一一对应）。
 * 投影必须完整落在留白内，否则会被窗口边界裁成"方块阴影"。
 */
.tray-menu {
  box-sizing: border-box;
  block-size: 100vh;
  padding: 16px;
  background: transparent;
  user-select: none;
}

.tray-menu__card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  block-size: 100%;
  padding: 6px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.18);
  color: rgb(var(--v-theme-on-surface));
  overflow: hidden;
}

.tray-menu__header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  block-size: 44px;
  padding: 0 8px;
}

.tray-menu__logo {
  flex: 0 0 auto;
  inline-size: 26px;
  block-size: 26px;
  object-fit: contain;
}

.tray-menu__heading {
  min-inline-size: 0;
}

.tray-menu__title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
}

.tray-menu__subtitle {
  overflow: hidden;
  font-size: 10px;
  line-height: 1.3;
  opacity: 0.6;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tray-menu__divider {
  flex: 0 0 auto;
  block-size: 1px;
  margin: 3px 6px;
  background: rgba(var(--v-theme-on-surface), 0.1);
}

.tray-menu__item {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  block-size: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.tray-menu__item:hover {
  background: rgba(var(--v-theme-primary), 0.12);
}

.tray-menu__item:active {
  background: rgba(var(--v-theme-primary), 0.18);
}

.tray-menu__item--danger {
  margin-block-start: 8px;
  color: rgb(var(--v-theme-error));
}

.tray-menu__item--danger:hover {
  background: rgba(var(--v-theme-error), 0.14);
}

.tray-menu__icon {
  flex: 0 0 auto;
  opacity: 0.9;
}

.tray-menu__label {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
