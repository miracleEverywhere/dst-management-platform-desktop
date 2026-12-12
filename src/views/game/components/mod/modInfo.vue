<template>
  <v-card
    height="135"
    class="cursor-auto mod-card"
  >
    <v-tooltip
      v-if="props.downloaded"
      location="top"
    >
      <template #activator="{ props: tooltipProps }">
        <span
          v-bind="tooltipProps"
          class="downloaded-corner bg-success"
          aria-hidden="true"
        />
      </template>
      {{ t('game.mod.download.modInfo.downloaded') }}
    </v-tooltip>
    <div
      class="fcc mod-card-content"
      style="height: 135px"
    >
      <div style="width: 80px; height: 80px">
        <v-img
          :src="props.mod.preview_url"
          cover
          rounded
          aspect-ratio="1"
        >
          <template #placeholder>
            <div class="fcc fill-height">
              <v-progress-circular
                color="grey-lighten-4"
                indeterminate
              />
            </div>
          </template>
        </v-img>
      </div>
      <div style="width: 200px">
        <div class="fcc">
          <v-chip
            label
            size="small"
            color="primary"
          >
            {{ computedName }}
            <v-tooltip
              activator="parent"
              open-delay="300"
              scroll-strategy="close"
            >
              {{ props.mod.name }}
            </v-tooltip>
          </v-chip>
        </div>
        <div
          style="margin: 5px 0"
          class="fcc"
        >
          <precise-rating
            :value="computedRate"
            :length="5"
            show-actual-value
            size="24"
          />
        </div>
        <div class="fcc">
          <v-dialog
            v-model="dialogVisible"
            class="flex-wrap"
            max-width="60%"
          >
            <template #activator="{ props: activatorProps }">
              <v-btn
                color="info"
                density="compact"
                size="small"
                v-bind="activatorProps"
                class="mr-4"
                @click="dialogVisible=true"
              >
                {{ t('game.mod.download.modInfo.detail') }}
              </v-btn>
            </template>
            <!-- eslint-disable-next-line vue/no-unused-vars -->
            <template #default="{ isActive }">
              <v-card :title="props.mod.name">
                <v-card-text>
                  <v-table class="custom-table">
                    <tbody>
                      <tr>
                        <td
                          rowspan="2"
                          class="text-center"
                        >
                          <v-icon
                            icon="ri-image-line"
                            color="info"
                          />
                        </td>
                        <td
                          rowspan="2"
                          class="text-center"
                        >
                          <div
                            class="fcc my-2"
                            style="width: 100%; height: 150px"
                          >
                            <div
                              class="preview-thumb"
                              style="width: 150px; height: 150px"
                              @click="openPreview"
                            >
                              <v-img
                                :src="props.mod.preview_url"
                                cover
                                rounded
                                aspect-ratio="1"
                              >
                                <template #placeholder>
                                  <div class="d-flex align-center justify-center fill-height">
                                    <v-progress-circular
                                      color="grey-lighten-4"
                                      indeterminate
                                    />
                                  </div>
                                </template>
                                <div class="preview-thumb-hint">
                                  <v-icon
                                    icon="ri-zoom-in-line"
                                    size="18"
                                  />
                                </div>
                              </v-img>
                            </div>
                          </div>
                        </td>
                        <td class="text-center">
                          ID
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="info"
                            label
                          >
                            {{ props.mod.id }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td class="text-center">
                          {{ t('game.mod.download.modInfo.size') }}
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="info"
                            label
                          >
                            {{ formatBytes(props.mod.size) }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td class="text-center">
                          <v-icon
                            icon="ri-thumb-up-fill"
                            color="success"
                          />
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="success"
                            label
                          >
                            {{ props.mod.vote_data.votes_up }}
                          </v-chip>
                        </td>
                        <td class="text-center">
                          <v-icon
                            icon="ri-thumb-down-fill"
                            color="error"
                          />
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="error"
                            label
                          >
                            {{ props.mod.vote_data.votes_down }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td class="text-center">
                          {{ t('game.mod.download.modInfo.createTime') }}
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="success"
                            label
                          >
                            {{ timestamp2time(props.mod.time_created * 1000) }}
                          </v-chip>
                        </td>
                        <td class="text-center">
                          {{ t('game.mod.download.modInfo.updateTime') }}
                        </td>
                        <td class="text-center">
                          <v-chip
                            color="info"
                            label
                          >
                            {{ timestamp2time(props.mod.time_updated * 1000) }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td class="text-center">
                          {{ t('game.mod.download.modInfo.subscriptions') }}
                        </td>
                        <td
                          colspan="3"
                          class="text-center"
                        >
                          <v-chip
                            color="default"
                            label
                          >
                            {{ props.mod.subscriptions }}
                          </v-chip>
                        </td>
                      </tr>
                      <tr>
                        <td class="text-center">
                          <v-icon
                            icon="ri-star-fill"
                            color="warning"
                          />
                        </td>
                        <td
                          colspan="3"
                          class="text-center"
                        >
                          <precise-rating
                            :value="computedRate"
                            :length="5"
                            :show-actual-value="true"
                            size="24"
                          />
                        </td>
                      </tr>
                    </tbody>
                  </v-table>
                  <v-container
                    class="mod-description"
                    style="max-height: 30vh; overflow-y: auto"
                  >
                    <!-- eslint-disable-next-line vue/no-v-html -->
                    <div v-html="descriptionHtml" />
                  </v-container>
                </v-card-text>
                <v-card-actions class="justify-end px-4 pb-4">
                  <v-btn
                    v-if="workshopUrl"
                    append-icon="ri-external-link-line"
                    color="info"
                    variant="text"
                    @click="openWorkshop"
                  >
                    {{ t('game.mod.download.modInfo.workshop') }}
                  </v-btn>
                </v-card-actions>
              </v-card>
            </template>
          </v-dialog>
          <progress-button
            :progress="props.downloadProgress"
            :color="downloaded?'warning':'success'"
            density="compact"
            size="small"
            @click="handleDownload"
          >
            <span v-if="downloaded">
              {{ t('game.mod.add.updateMod') }}
            </span>
            <span v-else>
              {{ t('game.mod.download.modInfo.download') }}
            </span>
          </progress-button>
        </div>
      </div>
    </div>
    <!-- 缩略图只有 150px，看不清截图里的字，点击后用 Steam CDN 的大尺寸地址全屏查看 -->
    <v-overlay
      v-model="previewVisible"
      class="align-center justify-center"
      scroll-strategy="close"
      @click:outside="previewVisible = false"
    >
      <v-card
        class="mod-preview-card"
        elevation="12"
      >
        <v-btn
          class="mod-preview-close"
          icon="ri-close-line"
          size="small"
          variant="text"
          @click="previewVisible = false"
        />
        <!-- 用原生 img：v-img 没有固定高度时会塌成 0 高度，看不出大图 -->
        <img
          :src="largePreviewUrl"
          alt=""
          class="mod-preview-image"
          @load="previewLoaded = true"
          @error="previewLoaded = true"
        >
        <v-progress-circular
          v-if="!previewLoaded"
          class="mod-preview-loading"
          color="grey-lighten-4"
          indeterminate
        />
      </v-card>
    </v-overlay>
  </v-card>
</template>

<script setup>
import { formatBytes, timestamp2time } from "@/utils/tools"
import { sanitizeHtml } from "@/utils/sanitize"

import PreciseRating from "@/components/PreciseRating.vue"
import { getDesktop } from '@/platform'
import bbCodeParser from 'js-bbcode-parser'
import { useI18n } from "vue-i18n"

const props = defineProps({
  mod: {
    type: Object,
    default: () => ({}),
  },
  roomID: {
    type: Number,
    default: 0,
  },
  downloaded: {
    type: Boolean,
    default: false,
  },
  downloadProgress: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['download'])

const { t } = useI18n()

const computedRate = computed(() => {
  return parseFloat((props.mod.vote_data.score * 5).toFixed(2))
})

const computedName = computed(() => {
  const maxStr = 20
  if (props.mod.name.length > maxStr) {
    return props.mod.name.slice(0, maxStr) + '...'
  }
  
  return props.mod.name
})

// 模组描述来自 Steam 创意工坊，由模组作者控制，属于不可信数据。
// js-bbcode-parser 既不做 HTML 转义，自身还会生成 href / src / onclick / style 等属性
// （例如 [url=alert(1)|onclick]x[/url] 会直接产出 <a onclick="alert(1)">），
// 因此必须净化后才能交给 v-html，否则模组作者可在管理员打开详情弹窗时执行脚本。

// Steam 的列表写法是 [list][*]条目[*]条目[/list]，没有 [/*] 结束标记，
// 而解析库只认 [*]条目[/*]，直接交给它会让列表退化成一串带星号的文字。
// 这里先把列表段单独转成 ul/li，其余内容仍交给解析库处理。
const convertListTags = text => text.replace(/\[list(?:=[^\]]*)?\]([\s\S]*?)\[\/list\]/gi, (match, body) => {
  const items = body.replace(/\[\/\*\]/g, '').split(/\[\*\]/).map(item => item.trim()).filter(Boolean)
  if (items.length === 0) return ''

  return `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`
})

// 解析库只把 [br] 转成换行，不处理裸换行；而 Steam 描述大量依赖裸换行分段，
// 不补这一步整篇介绍会糊成一段。pre 里的换行本身有意义，先摘出来避免被替换成双倍行距。
const PRE_BLOCK_TOKEN = '__DMP_PRE_BLOCK__'

const convertLineBreaks = html => {
  const preBlocks = []

  const halted = html.replace(/<pre[\s\S]*?<\/pre>/gi, block => {
    preBlocks.push(block)

    return `${PRE_BLOCK_TOKEN}${preBlocks.length - 1}${PRE_BLOCK_TOKEN}`
  })

  const withBreaks = halted.replace(/\r\n|\r|\n/g, '<br>')
  const tokenPattern = new RegExp(`${PRE_BLOCK_TOKEN}(\\d+)${PRE_BLOCK_TOKEN}`, 'g')

  return withBreaks.replace(tokenPattern, (match, index) => preBlocks[Number(index)])
}

const descriptionHtml = computed(() => {
  const parsed = bbCodeParser.parse(convertListTags(props.mod.file_description ?? ''))

  return sanitizeHtml(convertLineBreaks(parsed))
})

// 详情弹窗里的缩略图由 Steam CDN 通过 ?imw=&imh= 限制尺寸，把尺寸参数调大才能拿到原图，
// 否则放大了也只是把 512px 的糊图拉大，截图里的字依旧看不清。
const largePreviewUrl = computed(() => {
  const url = props.mod.preview_url || ''
  if (!url) return ''

  try {
    const parsed = new URL(url)
    if (parsed.searchParams.has('imw')) parsed.searchParams.set('imw', '1920')
    if (parsed.searchParams.has('imh')) parsed.searchParams.set('imh', '1920')

    return parsed.toString()
  } catch {
    return url
  }
})

const workshopUrl = computed(() => {
  if (!props.mod.id) return ''

  return `https://steamcommunity.com/sharedfiles/filedetails/?id=${props.mod.id}`
})

// 桌面壳里 target="_blank" 不保证能打开系统浏览器，统一走 platform 门面
const openWorkshop = () => {
  if (!workshopUrl.value) return

  getDesktop().browser.open(workshopUrl.value)
}

const previewVisible = ref(false)
const previewLoaded = ref(false)

const openPreview = () => {
  if (!props.mod.preview_url) return

  previewLoaded.value = false
  previewVisible.value = true
}

const dialogVisible = ref(false)

const handleDownload = () => {
  emit('download', props.mod)
}
</script>

<style scoped>
.mod-card {
  overflow: hidden;
  position: relative;
}

.mod-card-content {
  position: relative;
  z-index: 1;
}

.downloaded-corner {
  block-size: 28px;
  clip-path: polygon(100% 0, 100% 100%, 0 0);
  inline-size: 28px;
  inset-block-start: 0;
  inset-inline-end: 0;
  position: absolute;
  z-index: 2;
}

.downloaded-corner::after {
  inset-block-start: 0;
  inset-inline-end: 0;
  opacity: 0.28;
  position: absolute;
}

.custom-table {
  border-collapse: collapse;
  width: 100%;
}

.custom-table th,
.custom-table td {
  border: 1px solid #e0e0e0;
  padding: 12px;
  text-align: left;
}

.custom-table th {
  background-color: #f5f5f5;
  font-weight: 500;
}

.custom-table tr:hover {
  background-color: rgba(0, 0, 0, 0.04);
}

.preview-thumb {
  cursor: zoom-in;
  position: relative;
}

.preview-thumb-hint {
  align-items: center;
  background-color: rgba(0, 0, 0, 0.45);
  border-radius: 0 0 4px 4px;
  bottom: 0;
  color: #fff;
  display: flex;
  inset-inline: 0;
  justify-content: flex-end;
  padding: 2px 6px;
  pointer-events: none;
  position: absolute;
}

.mod-preview-card {
  max-inline-size: 85vw;
  min-block-size: 120px;
  min-inline-size: 240px;
  position: relative;
}

.mod-preview-image {
  border-radius: 4px;
  display: block;
  max-block-size: 85vh;
  max-inline-size: 85vw;
}

.mod-preview-loading {
  inset-block-start: 50%;
  inset-inline-start: 50%;
  position: absolute;
  transform: translate(-50%, -50%);
}

.mod-preview-close {
  inset-block-start: 8px;
  inset-inline-end: 8px;
  position: absolute;
  z-index: 1;
}

/* Steam 描述自带标题、段落、列表，这里补上间距与行高，
   否则 v-html 渲染出来的内容会挤成一整块，看不出层次 */
.mod-description {
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.mod-description :deep(p) {
  margin-block: 0 0.8em;
}

.mod-description :deep(h1),
.mod-description :deep(h2),
.mod-description :deep(h3),
.mod-description :deep(h4),
.mod-description :deep(h5),
.mod-description :deep(h6) {
  font-weight: 600;
  line-height: 1.4;
  margin-block: 1em 0.5em;
}

.mod-description :deep(h1) {
  font-size: 1.4em;
}

.mod-description :deep(h2) {
  font-size: 1.25em;
}

.mod-description :deep(h3),
.mod-description :deep(h4),
.mod-description :deep(h5),
.mod-description :deep(h6) {
  font-size: 1.1em;
}

.mod-description :deep(ul),
.mod-description :deep(ol) {
  margin-block: 0 0.8em;
  padding-inline-start: 1.6em;
}

.mod-description :deep(ul) {
  list-style: disc;
}

.mod-description :deep(ol) {
  list-style: decimal;
}

.mod-description :deep(li) {
  margin-block-end: 0.3em;
}

.mod-description :deep(img) {
  block-size: auto;
  border-radius: 4px;
  max-inline-size: 100%;
}

.mod-description :deep(a) {
  text-decoration: underline;
}

.mod-description :deep(pre) {
  background-color: rgba(var(--v-theme-on-surface), 0.06);
  border-radius: 4px;
  margin-block: 0 0.8em;
  overflow-x: auto;
  padding: 8px 12px;
  white-space: pre;
}
</style>
