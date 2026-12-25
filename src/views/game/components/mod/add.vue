<template>
  <v-card>
    <v-card-title>
      <div class="card-header">
        {{ t('game.mod.setting.tabName') }}
        <div>
          <v-btn
            append-icon="ri-arrow-drop-down-line"
            :loading="multiEnableLoading || multiDisableLoading"
            color="primary"
          >
            {{ t('game.mod.add.headerMenuButton') }}
            <v-menu activator="parent">
              <v-list>
                <v-list-item
                  :disabled="preDownloadLoading||enabledMods.length===0"
                  class="text-info"
                  @click="openPreDownloadDialog"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-download-2-line"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.add.preDownload') }}
                  </v-list-item-title>
                </v-list-item>
                <v-list-item
                  class="text-info"
                  @click="recentDownloadsDrawer = true"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-history-line"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.add.recentDownloads') }}
                  </v-list-item-title>
                </v-list-item>
                <v-list-item
                  :disabled="selectedMods.length===0||multiEnableLoading"
                  class="text-success"
                  @click="multiEnable"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-list-check-3"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.add.enableMulti') }}
                  </v-list-item-title>
                </v-list-item>
                <v-list-item
                  :disabled="selectedMods.length===0||multiDisableLoading"
                  class="text-warning"
                  @click="multiDisable"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-prohibited-2-line"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.setting.multiDisable') }}
                  </v-list-item-title>
                </v-list-item>
                <v-list-item
                  :disabled="selectedMods.length===0||multiDeleteLoading"
                  class="text-error"
                  @click="multiDelete"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-delete-bin-2-line"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.add.deleteMulti') }}
                  </v-list-item-title>
                </v-list-item>
                <v-list-item
                  :disabled="deleteAcfLoading"
                  class="text-error"
                  @click="deleteAcfDialog=true"
                >
                  <template #prepend>
                    <v-icon
                      icon="ri-delete-bin-line"
                      size="22"
                    />
                  </template>
                  <v-list-item-title>
                    {{ t('game.mod.add.deleteAcf') }}
                  </v-list-item-title>
                </v-list-item>
              </v-list>
            </v-menu>
          </v-btn>
          <v-dialog
            v-model="preDownloadDialog"
            :persistent="preDownloadLoading"
            :width="mobile?'90%':'40%'"
          >
            <v-card min-height="300">
              <v-card-title>
                <div class="card-header">
                  <span>
                    {{ t('game.mod.add.preDownloadDialog.title') }}
                  </span>
                  <v-btn
                    :disabled="preDownloadFetchInfoLoading"
                    :loading="preDownloadLoading"
                    @click="preDownload"
                  >
                    {{ t('game.mod.add.preDownloadDialog.button') }}
                  </v-btn>
                </div>
              </v-card-title>
              <v-card-text v-if="!preDownloadFetchInfoLoading">
                <v-alert
                  color="warning"
                  density="compact"
                  class="mt-2 mb-4"
                >
                  {{ t('game.mod.add.preDownloadDialog.tip') }}
                </v-alert>

                <v-progress-linear
                  v-model="preDownloadProgress"
                  color="info"
                  height="12"
                  rounded
                  rounded-bar
                  class="mb-4"
                />

                <v-chip
                  v-for="mod in modList"
                  :key="mod.id"
                  :color="mod.color"
                  label
                  class="mr-4 mt-4"
                >
                  {{ mod.name }}
                </v-chip>
              </v-card-text>
              <v-card-text v-else>
                <result
                  :height="230"
                  type="info"
                  :title="t('game.mod.setting.tip.fetching')"
                />
              </v-card-text>
            </v-card>
          </v-dialog>
          <v-dialog
            v-model="deleteAcfDialog"
            :persistent="deleteAcfLoading"
            :width="mobile?'90%':'40%'"
          >
            <v-card>
              <v-card-title>
                {{ t('game.mod.add.deleteAcfTitle') }}
              </v-card-title>
              <v-card-text>
                <v-alert
                  color="info"
                  border="start"
                  variant="tonal"
                  class="my-2"
                >
                  {{ t('game.mod.add.deleteAcfText') }}
                </v-alert>
              </v-card-text>
              <v-card-actions>
                <v-btn
                  :disabled="deleteAcfLoading"
                  :loading="deleteAcfLoading"
                  @click="handleDeleteAcf"
                >
                  {{ t('game.mod.add.deleteMod') }}
                </v-btn>
              </v-card-actions>
            </v-card>
          </v-dialog>
        </div>
      </div>
    </v-card-title>
    <v-card-text class="mt-4">
      <v-radio-group
        v-if="!modInOne"
        v-model="selectedWorldId"
        inline
        class="mb-2"
        @update:model-value="getEnabledMods"
      >
        <v-radio
          v-for="world in worldData"
          :key="world.id"
          :label="world.worldName"
          :value="world.id"
          class="mr-4"
        />
      </v-radio-group>
      <v-text-field
        v-model="downloadedModSearch"
        :loading="downloadedModsLoading || enabledModsLoading"
        :label="t('game.mod.add.search')"
        variant="outlined"
        hide-details
        single-line
        :placeholder="t('placeholders.game.modSearch')"
      >
        <template #append>
          <v-btn
            :loading="downloadedModsLoading || enabledModsLoading"
            prepend-icon="ri-refresh-line"
            color="default"
            variant="elevated"
            size="large"
            @click="refreshModData"
          >
            {{ t('game.mod.add.refresh') }}
          </v-btn>
        </template>
      </v-text-field>
      <v-sheet
        border
        rounded
        class="mt-4"
      >
        <mod-table
          v-model="selectedMods"
          show-select
          :headers="headers"
          :items="tableItems"
          :search="downloadedModSearch"
          :loading="downloadedModsLoading || enabledModsLoading"
          :enabled-mods-loading="enabledModsLoading"
          :mod-update-loading="modUpdateLoading"
          :delete-mod-loading="deleteModLoading"
          :is-enabled="isEnabled"
          :is-status-loading="isModStatusLoading"
          @status-change="handleModStatusChange"
          @action="handleModAction"
        />
      </v-sheet>
    </v-card-text>
    <teleport to=".v-application__wrap">
      <v-navigation-drawer
        v-model="recentDownloadsDrawer"
        temporary
        location="right"
        :width="recentDownloadsDrawerWidth"
      >
        <div class="d-flex flex-column fill-height">
          <div class="d-flex align-center ga-3 px-4 py-3">
            <div class="text-h6">
              {{ t('game.mod.add.recentDownloads') }}
            </div>
            <v-spacer />
            <v-btn
              icon="ri-close-line"
              variant="text"
              density="comfortable"
              @click="recentDownloadsDrawer = false"
            />
          </div>
          <v-divider />
          <div class="flex-grow-1 overflow-y-auto pa-4">
            <mod-table
              :headers="recentDownloadHeaders"
              :items="recentDownloadRows"
              :enabled-mods-loading="enabledModsLoading"
              :mod-update-loading="modUpdateLoading"
              :delete-mod-loading="deleteModLoading"
              :is-enabled="isEnabled"
              :is-status-loading="isModStatusLoading"
              :no-data-text="t('game.mod.add.noRecentDownloads')"
              @status-change="handleModStatusChange"
              @action="handleModAction"
            />
          </div>
        </div>
      </v-navigation-drawer>
    </teleport>
    <config-dialog
      v-model="configDialog"
      :room-i-d="globalStore.room.id"
      :world-i-d="requestWorldID()"
      :mod="configMod"
      :height="configDialogHeight"
    />
  </v-card>
</template>

<script setup>
import ConfigDialog from "@/views/game/components/mod/configDialog.vue"
import ModTable from "@/views/game/components/mod/modTable.vue"
import modApi from "@/api/mod"
import useGlobalStore from "@store/global.js"
import { getRecentModDownloads } from "@/utils/recentModDownloads"
import { timestamp2time } from "@/utils/tools"
import { showSnackbar } from "@/utils/snackbar"
import { useI18n } from "vue-i18n"
import roomApi from "@/api/room"
import { computed, onUnmounted, ref, watch } from "vue"
import { useDisplay } from "vuetify/framework"

const globalStore = useGlobalStore()
const { mobile, width: windowWidth } = useDisplay()
const { t } = useI18n()

const roomData = ref({})
const worldData = ref([])
const modInOne = ref(true)
const selectedWorldId = ref(0)

const downloadedMods = ref([])
const downloadedModsLoading = ref(false)
const downloadedModSearch = ref('')
const selectedMods = ref([])

const enabledMods = ref([])
const enabledModsLoading = ref(false)
const enabledModIds = computed(() => new Set(enabledMods.value.map(mod => mod.id)))
const isEnabled = modID => enabledModIds.value.has(modID)

const tableItems = computed(() => [
  {
    id: 0,
    name: t('game.mod.setting.clientModsDisabled'),
    serverSize: '0',
    localSize: '0',
    // eslint-disable-next-line camelcase
    file_url: '',
    // eslint-disable-next-line camelcase
    preview_url: '',
    selectable: false,
  },
  ...downloadedMods.value,
])

const headers = [
  { key: 'preview_url', title: t('game.mod.add.preview') },
  { key: 'name', title: t('game.mod.add.name') },
  { key: 'enabled', title: t('game.mod.add.enabledStatus'), minWidth: 140 },
  { key: 'configure', title: t('game.mod.add.configure'), minWidth: 120 },
  { key: 'serverSize', title: t('game.mod.add.size') },
  { key: 'id', title: 'ID' },
  { key: 'update', title: t('game.mod.add.update') },
  { key: 'actions', title: t('game.mod.add.actions') },
]

const requestWorldID = () => (modInOne.value ? 0 : selectedWorldId.value)

const getRoomTotalInfo = async () => {
  if (globalStore.room.id === 0) return

  const response = await roomApi.base.get({ id: globalStore.room.id })

  roomData.value = response.data.roomData || {}
  worldData.value = response.data.worldData || []
  modInOne.value = !!roomData.value.modInOne
  if (!modInOne.value && worldData.value.length > 0) {
    selectedWorldId.value = worldData.value[0].id
  } else {
    selectedWorldId.value = 0
  }
}

const getDownloadedMods = async () => {
  const reqForm = {
    roomID: globalStore.room.id,
  }

  downloadedModsLoading.value = true
  try {
    const response = await modApi.downloaded.get(reqForm)

    downloadedMods.value = response.data || []
    selectedMods.value = []
  } finally {
    downloadedModsLoading.value = false
  }
}

const fetchEnabledMods = async () => {
  const reqForm = {
    roomID: globalStore.room.id,
    worldID: requestWorldID(),
  }

  const response = await modApi.setting.enabledMods.get(reqForm)

  return response.data || []
}

const getEnabledMods = async () => {
  enabledModsLoading.value = true
  try {
    enabledMods.value = await fetchEnabledMods()
  } finally {
    enabledModsLoading.value = false
  }
}

const refreshModData = () => {
  getDownloadedMods()
  getEnabledMods()
}

const configDialog = ref(false)
const configMod = ref({})
const configDialogHeight = ref(400)

const openConfigDialog = mod => {
  if (!mod || mod.id === 0) return

  configMod.value = mod
  configDialogHeight.value = Math.max(260, Math.min(560, window.innerHeight - 320))
  configDialog.value = true
}

const handleModAction = (action, mod) => {
  switch (action) {
    case "enable":
      modEnable(mod)
      break
    case "disable":
      modDisable(mod)
      break
    case "configure":
      openConfigDialog(mod)
      break
    case "update":
      modUpdate(mod)
      break
    case "delete":
      handleDeleteMod(mod)
      break
    default:
      showSnackbar("牛哇", "error")
  }
}

const modStatusLoadingIds = ref(new Set())

const isModStatusLoading = modID => modStatusLoadingIds.value.has(modID)

const setModStatusLoading = (modID, loading) => {
  const next = new Set(modStatusLoadingIds.value)

  if (loading) {
    next.add(modID)
  } else {
    next.delete(modID)
  }
  modStatusLoadingIds.value = next
}

const submitModStatus = async (mod, enabled) => {
  if (!mod || isModStatusLoading(mod.id)) return

  setModStatusLoading(mod.id, true)
  try {
    const reqForm = {
      roomID: globalStore.room.id,
      worldID: requestWorldID(),
      id: mod.id,
    }

    if (enabled) {
      // eslint-disable-next-line camelcase
      reqForm.file_url = mod.file_url || ''
    }

    const response = enabled
      ? await modApi.add.enable.post(reqForm)
      : await modApi.setting.disableMod.post(reqForm)

    if (response?.message) {
      showSnackbar(response.message)
    }
  } catch {
    // axios 拦截器已经提示错误
  } finally {
    try {
      await getEnabledMods()
    } catch {
      // 刷新失败时 axios 拦截器已经提示错误
    } finally {
      setModStatusLoading(mod.id, false)
    }
  }
}

const handleModStatusChange = (mod, enabled) => {
  submitModStatus(mod, !!enabled)
}

const modEnable = mod => submitModStatus(mod, true)

const modDisable = mod => submitModStatus(mod, false)

const modUpdateLoading = ref(false)

const modUpdate = mod => {
  modUpdateLoading.value = true

  const reqFrom = {
    roomID: globalStore.room.id,
    id: mod.id,
    // eslint-disable-next-line camelcase
    file_url: mod.file_url,
    update: true,
    name: mod.name,
    size: mod.serverSize,
  }

  modApi.download.post(reqFrom).then(response => {
    showSnackbar(response.message)
    getDownloadedMods()
  }).finally(() => {
    modUpdateLoading.value = false
  })
}

const multiEnableLoading = ref(false)

const multiEnable = async () => {
  let allSuccess = true
  const messages = []

  multiEnableLoading.value = true
  try {
    for (const mod of selectedMods.value) {
      const reqForm = {
        roomID: globalStore.room.id,
        worldID: requestWorldID(),
        id: mod.id,
        // eslint-disable-next-line camelcase
        file_url: mod.file_url,
      }

      try {
        const response = await modApi.add.enable.post(reqForm)

        if (response?.message) {
          messages.push(response.message)
        }
      } catch {
        allSuccess = false
        showSnackbar(`${mod.name} ${t('game.mod.add.enableMultiFail')}`, 'error')
      }
    }

    if (allSuccess) {
      selectedMods.value = []

      // 单个模组的提示可能包含“已被全局屏蔽”等额外信息，去重后合并成一条
      const uniqueMessages = [...new Set(messages)]

      showSnackbar(uniqueMessages.length > 0 ? uniqueMessages.join('；') : t('game.mod.add.enableMultiSuccess'))
    }

    await getEnabledMods()
  } finally {
    multiEnableLoading.value = false
  }
}

const multiDisableLoading = ref(false)

const multiDisable = async () => {
  if (!selectedMods.value.length) return

  let allSuccess = true

  multiDisableLoading.value = true
  try {
    for (const mod of selectedMods.value) {
      try {
        await modApi.setting.disableMod.post({
          roomID: globalStore.room.id,
          worldID: requestWorldID(),
          id: mod.id,
        })
      } catch {
        allSuccess = false
        showSnackbar(`${mod.name} ${t('game.mod.add.disableMultiFail')}`, 'error')
      }
    }

    if (allSuccess) {
      selectedMods.value = []
      showSnackbar(t('game.mod.add.multiDisableSuccess'))
    }

    await getEnabledMods()
  } finally {
    multiDisableLoading.value = false
  }
}

const preDownloadLoading = ref(false)
const preDownloadProgress = ref(0)

const preDownload = async () => {
  preDownloadLoading.value = true

  for (let i = 0; i < modList.value.length; i++) {
    const reqFrom = {
      roomID: globalStore.room.id,
      id: modList.value[i].id,
      // eslint-disable-next-line camelcase
      file_url: modList.value[i].file_url,
      update: false,
      name: modList.value[i].name,
      size: modList.value[i].size,
      sync: true,
    }

    try {
      await modApi.download.post(reqFrom)

      modList.value[i].color = 'success'
      preDownloadProgress.value = ((i+1) / modList.value.length) * 100
    } catch {
      showSnackbar(`${modList.value[i].name} ${t('game.mod.add.preDownloadFail')}`, 'error')
    }
  }

  preDownloadProgress.value = 100
  preDownloadLoading.value = false
}

const preDownloadDialog = ref(false)

const preDownloadFetchInfoLoading = ref(false)

const modList = ref([])

const openPreDownloadDialog = () => {
  preDownloadDialog.value = true
  preDownloadFetchInfoLoading.value = true
  modList.value = []
  fetchEnabledMods().then(responseData => {
    for (const mod of responseData) {
      if (mod.id <= 0) continue

      modList.value.push({
        id: mod.id,
        name: mod.name,
        // eslint-disable-next-line camelcase
        file_url: mod.file_url,
        size: mod.serverSize,
        color: 'default',
      })
    }
  }).finally(() => {
    preDownloadFetchInfoLoading.value = false
  })
}

const deleteModLoading = ref(false)

const handleDeleteMod = mod => {
  deleteModLoading.value = true

  const reqFrom = {
    roomID: globalStore.room.id,
    id: mod.id,
    // eslint-disable-next-line camelcase
    file_url: mod.file_url,
  }

  modApi.delete.post(reqFrom).then(response => {
    showSnackbar(response.message)
    getDownloadedMods()
  }).finally(() => {
    deleteModLoading.value = false
  })
}

const deleteAcfLoading = ref(false)
const deleteAcfDialog = ref(false)

const handleDeleteAcf = () => {
  deleteAcfLoading.value = true

  const reqForm = {
    roomID: globalStore.room.id,
  }

  modApi.delete.acf.delete(reqForm).then(response => {
    deleteAcfDialog.value = false
    showSnackbar(response.message)
    getDownloadedMods()
  }).finally(() => {
    deleteAcfLoading.value = false
  })
}

const multiDeleteLoading = ref(false)

const multiDelete = () => {
  multiDeleteLoading.value = true

  const reqForm = {
    roomID: globalStore.room.id,
    mods: [],
  }

  for (const mod of selectedMods.value) {
    if (mod.id <= 0) continue

    reqForm.mods.push({
      id: mod.id,
      // eslint-disable-next-line camelcase
      file_url: mod.file_url,
    })
  }

  modApi.delete.multi.post(reqForm).then(response => {
    showSnackbar(response.message)
    selectedMods.value = []
    getDownloadedMods()
  }).finally(() => {
    multiDeleteLoading.value = false
  })
}

const recentDownloadsDrawer = ref(false)
const recentDownloads = ref([])
let recentDownloadsRefreshTimer = null

const recentDownloadsDrawerWidth = computed(() => {
  if (mobile.value) return windowWidth.value

  return Math.min(1400, Math.max(760, windowWidth.value - 48))
})

const recentDownloadHeaders = computed(() => [
  ...headers,
  { key: 'downloadTime', title: t('game.mod.add.downloadTime'), minWidth: 220 },
])

const recentDownloadRows = computed(() => {
  const downloadedModsById = new Map(downloadedMods.value.map(mod => [Number(mod.id), mod]))

  return recentDownloads.value.map(record => {
    const mod = downloadedModsById.get(record.id) || {
      id: record.id,
      name: record.name,
      serverSize: record.size,
      localSize: record.size,
      // eslint-disable-next-line camelcase
      preview_url: record.previewUrl,
      // eslint-disable-next-line camelcase
      file_url: record.fileUrl,
    }

    return {
      ...mod,
      downloadTime: timestamp2time(record.downloadedAt),
    }
  })
})

const loadRecentDownloads = () => {
  // 桌面端没有登录用户，用当前连接服务器的 id 作为本地存储的归属键，
  // 避免多台服务器共用同一份「最近下载」记录。
  recentDownloads.value = getRecentModDownloads(globalStore.entry.id)
}

const stopRecentDownloadsRefresh = () => {
  if (!recentDownloadsRefreshTimer) return

  clearInterval(recentDownloadsRefreshTimer)
  recentDownloadsRefreshTimer = null
}

watch(recentDownloadsDrawer, visible => {
  stopRecentDownloadsRefresh()
  if (!visible) return

  loadRecentDownloads()
  recentDownloadsRefreshTimer = setInterval(loadRecentDownloads, 60 * 1000)
})

onUnmounted(stopRecentDownloadsRefresh)

onMounted(async () => {
  await getRoomTotalInfo()
  await Promise.all([getDownloadedMods(), getEnabledMods()])
})
</script>
