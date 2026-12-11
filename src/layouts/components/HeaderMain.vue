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

const getGameVersion = async () => {
  try {
    const response = await platformApi.gameVersion.get()

    gameVersion.value = response.data
    globalStore.gameVersion = gameVersion.value
  } catch {

  }
}

const getRoomPermittedBasic = () => {
  roomApi.permittedBasic.get().then(response => {
    globalStore.roomBasic = response.data || []
    for (let room of globalStore.roomBasic) {
      if (room.roomID === globalStore.room.id && room.roomName === globalStore.room.gameName) {
        return
      }
    }

    globalStore.room.id = 0
    globalStore.room.gameName = ""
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
  await refresh()
}

const setRoomStore = () => {
  const dmps = desktop.store.get(DB_KEY.dmps) || []

  for (let dmp of dmps) {
    if (dmp.id === globalStore.entry.id) {
      globalStore.room.id = dmp.selectedRoomID
      globalStore.room.gameName = dmp.selectedRoomName
    }
  }
}

onMounted(async () => {
  if (globalStore.entry.inEntry) {
    return
  }

  setRoomStore()

  await getGameVersion()
  getRoomPermittedBasic()
})
</script>
