<template>
  <div
    class="tray-menu"
    @click.self="close"
  >
    <div
      v-if="!aboutVisible"
      class="tray-menu__card"
    >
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

    <v-dialog
      v-model="aboutVisible"
      width="600"
      :scrim="false"
      persistent
    >
      <v-card class="about-dialog">
        <div class="about-dialog__header">
          <img
            class="about-dialog__logo"
            src="/dmp.svg"
            alt="DMP"
          >
          <div class="about-dialog__heading">
            <div class="about-dialog__title">
              {{ t('global.title') }}
            </div>
            <div class="about-dialog__version">
              {{ t('tray.aboutVersion', { version: appVersion || '—' }) }}
            </div>
          </div>
          <button
            type="button"
            class="about-dialog__close"
            :aria-label="t('tray.close')"
            @click="close"
          >
            <v-icon
              icon="ri-close-line"
              size="18"
            />
          </button>
        </div>

        <p class="about-dialog__description">
          {{ t('tray.aboutDescription') }}
        </p>

        <button
          type="button"
          class="about-dialog__license-toggle"
          :aria-expanded="licenseExpanded"
          @click="licenseExpanded = !licenseExpanded"
        >
          <v-icon
            icon="ri-article-line"
            size="18"
          />
          <span class="about-dialog__license-label">
            {{ t('tray.openSourceLicense') }}
          </span>
          <span class="about-dialog__license-id">MITNC-1.0</span>
          <v-icon
            :icon="licenseExpanded ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'"
            size="20"
          />
        </button>

        <div
          v-if="licenseExpanded"
          class="about-dialog__license"
        >
          <pre class="about-dialog__license-text">{{ licenseText }}</pre>
        </div>

        <div class="about-dialog__footer">
          <v-btn
            color="primary"
            variant="flat"
            size="small"
            @click="close"
          >
            {{ t('tray.close') }}
          </v-btn>
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { getDesktop } from '@/platform'
import { appVersion } from '@/utils/appInfo'

// 直接读仓库根目录的 LICENSE，保证弹窗里展示的就是发布所依据的那一份协议
import licenseText from '../../../LICENSE?raw'

const { t } = useI18n()
const desktop = getDesktop()

// 与 src-tauri/src/lib.rs 的 tray_menu_action 一一对应
const items = [
  { action: 'open', icon: 'ri-window-2-line', label: 'tray.open' },
  { action: 'reload', icon: 'ri-refresh-line', label: 'tray.reload' },
  { action: 'about', icon: 'ri-information-2-line', label: 'tray.about' },
  { action: 'quit', icon: 'ri-shut-down-line', label: 'tray.quit', danger: true },
]

// 「关于」是托盘窗口放大后展示的应用内 dialog；窗口的缩放/居中由 Rust 负责
const aboutVisible = ref(false)
const licenseExpanded = ref(false)

const run = action => desktop.tray.action(action)

// 关闭弹窗（或收起菜单）：先复位本地状态，再让 Rust 隐藏窗口、恢复成菜单尺寸
const close = () => {
  aboutVisible.value = false
  licenseExpanded.value = false
  desktop.tray.action('hide')
}

const onShowAbout = () => {
  licenseExpanded.value = false
  aboutVisible.value = true
}

// 窗口被 Rust 收起后（失焦、再次右键、点了其它菜单项）也要把 dialog 状态复位
const onResetTray = () => {
  aboutVisible.value = false
  licenseExpanded.value = false
}

const onKeydown = event => {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('dmp:show-about', onShowAbout)
  window.addEventListener('dmp:tray-reset', onResetTray)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('dmp:show-about', onShowAbout)
  window.removeEventListener('dmp:tray-reset', onResetTray)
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

/*
 * 「关于」dialog：窗口被 Rust 放大到 640×640 并居中后展示。
 * 与 src-tauri/src/lib.rs 的 TRAY_ABOUT_WIDTH / TRAY_ABOUT_HEIGHT 对应。
 */
.about-dialog {
  display: flex;
  flex-direction: column;
  max-block-size: 100%;
  overflow: hidden;
  border-radius: 16px;
  color: rgb(var(--v-theme-on-surface));
}

.about-dialog__header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 12px;
  padding: 20px 20px 0 22px;
}

.about-dialog__logo {
  flex: 0 0 auto;
  inline-size: 40px;
  block-size: 40px;
  object-fit: contain;
}

.about-dialog__heading {
  flex: 1 1 auto;
  min-inline-size: 0;
}

.about-dialog__title {
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
}

.about-dialog__version {
  margin-block-start: 2px;
  font-size: 12px;
  line-height: 1.4;
  opacity: 0.6;
}

.about-dialog__close {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  inline-size: 32px;
  block-size: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.7;
  transition: background-color 0.12s ease;
}

.about-dialog__close:hover {
  background: rgba(var(--v-theme-on-surface), 0.08);
  opacity: 1;
}

.about-dialog__description {
  flex: 0 0 auto;
  margin: 14px 22px 0;
  font-size: 13px;
  line-height: 1.6;
  opacity: 0.75;
}

.about-dialog__license-toggle {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  block-size: 40px;
  margin: 16px 22px 0;
  padding: 0 12px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  color: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.about-dialog__license-toggle:hover {
  background: rgba(var(--v-theme-primary), 0.1);
}

.about-dialog__license-label {
  flex: 1 1 auto;
  font-weight: 500;
}

.about-dialog__license-id {
  flex: 0 0 auto;
  margin-inline-end: 2px;
  font-size: 11px;
  opacity: 0.55;
}

.about-dialog__license {
  display: flex;
  flex: 1 1 auto;
  min-block-size: 0;
  margin: 10px 22px 0;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 10px;
  overflow: hidden;
}

.about-dialog__license-text {
  flex: 1 1 auto;
  min-block-size: 0;
  max-block-size: 330px;
  margin: 0;
  padding: 14px 16px;
  overflow-y: auto;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  font-size: 11.5px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  user-select: text;
}

.about-dialog__footer {
  display: flex;
  flex: 0 0 auto;
  justify-content: flex-end;
  padding: 16px 22px 18px;
}

.about-dialog__footer .v-btn {
  min-inline-size: 72px;
}
</style>
