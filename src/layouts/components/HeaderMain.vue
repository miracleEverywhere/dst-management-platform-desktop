<template>
  <div
    v-if="mobile"
    class="d-flex align-center"
    style="user-select: none;"
  >
    <div>
      <chip-select
        v-model="globalStore.room.id"
        :items="globalStore.roomBasic"
        :max-width="200"
        color="primary"
        prepend-icon="ri-honour-line"
        class="mr-4"
        @change="handleRoomChange"
      />
    </div>
  </div>
  <div
    v-else
    class="d-flex align-center"
    style="user-select: none;"
  >
    <div>
      <chip-select
        v-model="globalStore.room.id"
        :items="globalStore.roomBasic"
        :max-width="300"
        color="primary"
        prepend-icon="ri-honour-line"
        class="mr-4"
        @change="handleRoomChange"
      >
        <span class="mr-2">
          {{ t('global.room') }}
        </span>
      </chip-select>
    </div>
    <div>
      <!--
        平台版本：一律展示服务端 GET /platform/version 返回的 current，
        桌面端不做版本检查与自更新，接口返回多少就显示多少
      -->
      <v-chip
        v-if="serverVersion"
        color="info"
        class="mr-4"
        prepend-icon="ri-medal-2-line"
      >
        {{ t('global.dmpVersion') + serverVersion }}
      </v-chip>
    </div>
    <div>
      <v-chip
        :color="getColor()"
        class="mr-4"
        prepend-icon="ri-game-2-line"
      >
        <v-tooltip activator="parent">
          {{ t('global.current') + gameVersion.local }}
          <br>
          {{ t('global.latest') + gameVersion.server }}
        </v-tooltip>
        {{ t('global.gameVersion') + gameVersion.local }}
      </v-chip>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from "vue-i18n"
import { useDisplay } from "vuetify"
import useGlobalStore from "@store/global"
import platformApi from "@/api/platform.js"
import roomApi from "@/api/room.js"
import ChipSelect from "./ChipSelect.vue"
import { getDesktop } from '@/platform'
import { DB_KEY } from "@/config"

const desktop = getDesktop()

const { t } = useI18n()
const { mobile } = useDisplay()
const globalStore = useGlobalStore()
const refresh = inject('refresh')

const gameVersion = ref({
  local: 0,
  server: 0,
})

const serverVersion = ref('')

// 平台版本以服务端返回的 current 为准（后端缓存 10 分钟）。
// 桌面端只展示、不检查更新：接口返回多少就显示多少，失败就留空不显示徽章。
const getServerVersion = async () => {
  try {
    const response = await platformApi.version.get(undefined, { silent: true })

    serverVersion.value = response.data?.current || ''
  } catch (error) {
    // 5074：后端查询 GitHub 失败，但响应里仍带本地版本信息（current / os / arch / reason）
    serverVersion.value = error?.data?.data?.current || ''
  }
}

const getGameVersion = async () => {
  try {
    const response = await platformApi.gameVersion.get()

    gameVersion.value = response.data
    globalStore.gameVersion = gameVersion.value
  } catch {

  }
}

// 把「当前房间」写回这台服务器在 dmp-desktop-store/dmps 里的记录。
// 桌面端没有 web 那样的单一登录态，选中房间是按服务器记的：
// 退出到 entry 再进来、或者刷新页面，都从记录里恢复。
const persistRoomSelection = () => {
  const id = globalStore.entry.id

  if (!id) return

  const dmps = desktop.store.get(DB_KEY.dmps)

  if (!Array.isArray(dmps) || dmps.length === 0) return

  const index = dmps.findIndex(item => item.id === id)

  if (index === -1) return

  const { selectedRoomID, selectedRoomName } = dmps[index]

  if (selectedRoomID === globalStore.room.id && selectedRoomName === globalStore.room.gameName) return

  dmps[index] = {
    ...dmps[index],
    selectedRoomID: globalStore.room.id,
    selectedRoomName: globalStore.room.gameName,
  }
  desktop.store.set(DB_KEY.dmps, dmps)
}

const getRoomPermittedBasic = () => {
  roomApi.permittedBasic.get().then(response => {
    globalStore.roomBasic = response.data || []

    // 当前房间还在这台服务器的可访问列表里就保留（刷新/重进后恢复上次选择），
    // 否则清空 —— 两种情况都要把结果写回记录，保证下次还能恢复。
    const matched = globalStore.roomBasic.some(
      room => room.roomID === globalStore.room.id && room.roomName === globalStore.room.gameName,
    )

    if (!matched) {
      globalStore.room.id = 0
      globalStore.room.gameName = ''
    }

    persistRoomSelection()
  })
}

const getColor = () => {
  if (gameVersion.value.local === 0) {
    return 'error'
  }
  if (gameVersion.value.local !== gameVersion.value.server) {
    return 'warning'
  }

  return 'success'
}

const handleRoomChange = async () => {
  globalStore.room.gameName = globalStore.roomBasic.find(item => item.roomID === globalStore.room.id)?.roomName
  persistRoomSelection()
  await refresh()
}

const setRoomStore = () => {
  const dmps = desktop.store.get(DB_KEY.dmps) || []
  const record = dmps.find(dmp => dmp.id === globalStore.entry.id)

  if (!record) return

  // 记录里已经有选择就按记录恢复；
  // 记录还是初始的 0（老数据 / 刚创建的服务器）时保留 Pinia 里已持久化的当前选择，
  // 等 getRoomPermittedBasic 校验通过后再回写记录，避免升级后第一次刷新就丢房间。
  if (record.selectedRoomID !== 0 && record.selectedRoomID !== undefined) {
    globalStore.room.id = record.selectedRoomID
    globalStore.room.gameName = record.selectedRoomName || ''
  }
}

// 页面上任何地方改了房间（顶栏下拉、房间总览页、云存档面板…）都同步到记录
watch(() => [globalStore.room.id, globalStore.room.gameName], persistRoomSelection)

onMounted(async () => {
  if (globalStore.entry.inEntry) {
    return
  }

  setRoomStore()

  await getGameVersion()
  getServerVersion()
  getRoomPermittedBasic()
})
</script>
