<template>
  <v-card style="min-height: 260px">
    <template v-if="dmp.id!==undefined">
      <v-card-item>
        <v-card-title>
          {{ dmp.ip }}
        </v-card-title>
        <v-card-subtitle>
          {{ dmp.remark }}
        </v-card-subtitle>
        <template #append>
          <v-menu
            v-model="menu"
            location="bottom end"
          >
            <!-- eslint-disable-next-line vue/no-template-shadow -->
            <template #activator="{ props }">
              <v-btn
                color="primary"
                icon
                v-bind="props"
              >
                <v-icon icon="ri-more-2-fill" />
              </v-btn>
            </template>
            <v-list density="comfortable">
              <v-list-item
                v-for="(item, index) in menuItems"
                :key="index"
                :base-color="item.color"
                :prepend-icon="item.icon"
                :title="item.title"
                @click="handleMenuClick(index)"
              />
            </v-list>
          </v-menu>
        </template>
      </v-card-item>
      <v-card-text>
        <v-row>
          <v-col
            cols="12"
            sm="7"
          >
            <div>
              <v-chip
                color="success"
                label
                variant="outlined"
              >
                <v-icon
                  icon="ri-global-line"
                  start
                />
                {{ dmp.protocol || 'http' }}://{{ dmp.ip }}:{{ dmp.port }}
              </v-chip>
              <div style="margin-top: 10px">
                <v-chip
                  label
                  color="info"
                  prepend-icon="ri-instance-line"
                >
                  {{ t('entry.rooms') }} {{ overviewLoaded ? overviewData.roomCount : '—' }}
                </v-chip>
                <v-chip
                  label
                  color="info"
                  prepend-icon="ri-gamepad-line"
                  class="ml-2"
                >
                  {{ t('entry.worlds') }} {{ overviewLoaded ? overviewData.worldCount : '—' }}
                </v-chip>
              </div>
            </div>
          </v-col>
          <v-col
            cols="12"
            sm="5"
          >
            <v-progress-circular
              :model-value="sysInfo.cpu.toFixed(1)"
              :indeterminate="getCpuMemStatusLoading"
              :size="60"
              :width="5"
              :color="getProgressColor(sysInfo.cpu)"
              rounded
            >
              CPU
            </v-progress-circular>
            <v-progress-circular
              :model-value="sysInfo.memory.toFixed(1)"
              :indeterminate="getCpuMemStatusLoading"
              :size="60"
              :width="5"
              :color="getProgressColor(sysInfo.memory)"
              rounded
              style="margin-left: 20px"
            >
              {{ t('entry.mem') }}
            </v-progress-circular>
          </v-col>
        </v-row>
        <v-btn
          block
          :disabled="sysInfo.cpu===-1"
          style="margin-top: 25px"
          @click="handleGotoDashboard"
        >
          {{ t('entry.enter') }}
        </v-btn>
      </v-card-text>
      <v-dialog
        v-model="dialogEdit"
        width="auto"
      >
        <v-card :title="t('entry.edit')">
          <v-card-text>
            <v-form
              fast-fail
              @submit.prevent="handleUpdate"
            >
              <v-container max-width="500">
                <v-row>
                  <v-col cols="12">
                    <v-text-field
                      v-model="addForm.ip"
                      :rules="addFormRules.ip"
                      :label="t('entry.ip')"
                      required
                      clearable
                    />
                  </v-col>
                  <v-col
                    cols="12"
                    sm="6"
                  >
                    <v-text-field
                      v-model.number="addForm.port"
                      :rules="addFormRules.port"
                      :label="t('entry.port')"
                      required
                    />
                  </v-col>
                  <v-col
                    cols="12"
                    sm="6"
                  >
                    <v-select
                      v-model="addForm.protocol"
                      :items="protocolOptions"
                      :label="t('entry.protocol')"
                      required
                    />
                  </v-col>
                  <v-col cols="12">
                    <v-text-field
                      v-model="addForm.token"
                      :rules="addFormRules.token"
                      :label="t('entry.token')"
                      required
                      type="password"
                      clearable
                    />
                  </v-col>
                  <v-col cols="12">
                    <v-text-field
                      v-model="addForm.remark"
                      :label="t('entry.remark')"
                      clearable
                    />
                  </v-col>
                  <v-col
                    class="mt-4"
                    cols="12"
                  >
                    <v-btn
                      block
                      class="mt-2"
                      type="submit"
                      :loading="loading"
                    >
                      {{ t('entry.submit') }}
                    </v-btn>
                  </v-col>
                  <v-col
                    cols="12"
                    style="margin-top: -20px"
                  >
                    <v-btn
                      block
                      class="mt-2"
                      color="white"
                      @click="dialogEdit=false"
                    >
                      {{ t('entry.cancel') }}
                    </v-btn>
                  </v-col>
                </v-row>
              </v-container>
            </v-form>
          </v-card-text>
        </v-card>
      </v-dialog>
    </template>
    <template v-else>
      <v-card-title>
        {{ t('entry.clickCreate') }}
      </v-card-title>
      <v-card-text>
        <v-card variant="tonal">
          <div
            class="cc"
            style="min-height: 169px;"
          >
            <v-icon
              icon="ri-add-line"
              size="50"
              @click="dialog=true"
            />
            <v-dialog
              v-model="dialog"
              width="45%"
              persistent
              @after-enter="initDialog(false)"
            >
              <v-card :title="t('entry.create')">
                <v-card-text>
                  <v-form
                    fast-fail
                    @submit.prevent="handleAdd"
                  >
                    <v-container max-width="500">
                      <v-row>
                        <v-col cols="12">
                          <v-text-field
                            v-model="addForm.ip"
                            :rules="addFormRules.ip"
                            :label="t('entry.ip')"
                            required
                            clearable
                          />
                        </v-col>
                        <v-col
                          cols="12"
                          sm="6"
                        >
                          <v-text-field
                            v-model.number="addForm.port"
                            :rules="addFormRules.port"
                            :label="t('entry.port')"
                            required
                            clearable
                          />
                        </v-col>
                        <v-col
                          cols="12"
                          sm="6"
                        >
                          <v-select
                            v-model="addForm.protocol"
                            :items="protocolOptions"
                            :label="t('entry.protocol')"
                            required
                          />
                        </v-col>
                        <v-col cols="12">
                          <v-text-field
                            v-model="addForm.token"
                            :rules="addFormRules.token"
                            :label="t('entry.token')"
                            required
                            type="password"
                            clearable
                          >
                            <v-tooltip
                              activator="parent"
                              open-delay="0"
                              scroll-strategy="close"
                            >
                              {{ t('entry.tokenTip') }}
                            </v-tooltip>
                          </v-text-field>
                        </v-col>
                        <v-col cols="12">
                          <v-text-field
                            v-model="addForm.remark"
                            :label="t('entry.remark')"
                            clearable
                          />
                        </v-col>
                        <v-col
                          class="mt-4"
                          cols="12"
                        >
                          <v-btn
                            block
                            class="mt-2"
                            type="submit"
                            :loading="loading"
                          >
                            {{ t('entry.submit') }}
                          </v-btn>
                        </v-col>
                        <v-col
                          cols="12"
                          style="margin-top: -20px"
                        >
                          <v-btn
                            block
                            class="mt-2"
                            color="white"
                            @click="dialog=false"
                          >
                            {{ t('entry.cancel') }}
                          </v-btn>
                        </v-col>
                      </v-row>
                    </v-container>
                  </v-form>
                </v-card-text>
              </v-card>
            </v-dialog>
          </div>
        </v-card>
      </v-card-text>
    </template>
  </v-card>
</template>

<script setup>
import { generateUUID, parseJwt } from "@/utils/tools"
import { showSnackbar } from "@/utils/snackbar"
import useGlobalStore from "@store/global"
import useUserStore from "@store/user"
import { getDesktop } from '@/platform'
import { DB_KEY } from "@/config"
import { sleep } from "@antfu/utils"
import dashboardApi from "@/api/dashboard.js"
import platformApi from "@/api/platform"
import { useI18n } from "vue-i18n"

const props = defineProps({
  dmp: {
    type: Object,
    default: () => ({
      id: undefined,
      ip: undefined,
      port: undefined,
      token: undefined,
      remark: undefined,
    }),
  },
  idx: {
    type: Number,
    default: 0,
  },

  // entry 页顶部的「自动刷新」开关：关闭时本卡片完全不发请求
  autoRefresh: {
    type: Boolean,
    default: true,
  },
})


const desktop = getDesktop()


const globalStore = useGlobalStore()
const userStore = useUserStore()
const { t } = useI18n()

const dmp = computed(() => {
  return {
    ...props.dmp,
  }
})

const loading = ref(false)
const dialog = ref(false)
const dialogEdit = ref(false)

const protocolOptions = [
  { title: 'HTTP', value: 'http' },
  { title: 'HTTPS', value: 'https' },
]

const addForm = ref({
  ip: undefined,
  port: undefined,
  token: undefined,
  remark: undefined,
  protocol: 'http',
})

const addFormRules = {
  ip: [
    value => {
      if (value) return true
      
      return t('entry.validate.ip')
    },
  ],
  port: [
    value => {
      if (value) {
        if (typeof value !== 'number' || isNaN(value)) {
          return t('entry.validate.port')
        }

        // 检查是否为整数
        if (!Number.isInteger(value)) {
          return t('entry.validate.port')
        }

        // 检查端口号范围
        if (value >= 0 && value <= 65535) {
          return true
        } else {
          return t('entry.validate.port')
        }
      } else {
        return t('entry.validate.port')
      }
    },
  ],
  token: [
    value => {
      if (value) return true
      
      return t('entry.validate.token')
    },
  ],
}

const initDialog = edit => {
  loading.value = false
  if (!edit) {
    addForm.value = {
      ip: undefined,
      port: undefined,
      token: undefined,
      remark: undefined,
      protocol: 'http',
    }
  } else {
    addForm.value = {
      ip: dmp.value.ip,
      port: dmp.value.port,
      token: dmp.value.token,
      remark: dmp.value.remark,
      protocol: dmp.value.protocol || 'http',
    }
  }
}

const handleAdd = async event => {
  loading.value = true

  const results = await event
  if (!results.valid) {
    loading.value = false
    
    return
  }

  const parsedToken = parseJwt(addForm.value.token)
  if (parsedToken === null) {
    showSnackbar(t('entry.validate.token'), 'error')
    loading.value = false
    
    return
  }

  const role = parsedToken.payload.role
  if (role !== 'admin') {
    showSnackbar(t('entry.validate.token'), 'error')
    loading.value = false
    
    return
  }

  // 只标记「仍在连接页」：目标服务器的连接信息在用户点「进入」时才写入。
  // 这里若提前改写全局 entry，其它卡片正在轮询的请求会打到这台新服务器上，
  // 而后端的 TokenCheck 会返回「token认证失败」（页面本身是正常的，属于误报）。
  globalStore.entry.inEntry = true
  userStore.token = addForm.value.token

  const newConfig = {
    id: generateUUID(),
    ip: addForm.value.ip,
    port: addForm.value.port,
    token: addForm.value.token,
    remark: addForm.value.remark,
    protocol: addForm.value.protocol,
    selectedRoomID: 0,
    selectedRoomName: '',
  }

  desktop.store.append(DB_KEY.dmps, newConfig)
  showSnackbar(t('entry.createSuccess'), 'success')
  dialog.value = false
  loading.value = false
  await sleep(2000)
  location.reload()
}

const handleUpdate = async event => {
  loading.value = true

  const results = await event
  if (!results.valid) {
    loading.value = false
    
    return
  }

  // 同 handleAdd：不要提前改写全局 entry，只同步用户态的 token
  globalStore.entry.inEntry = true
  userStore.token = addForm.value.token

  const newConfig = {
    id: dmp.value.id,
    ip: addForm.value.ip,
    port: addForm.value.port,
    token: addForm.value.token,
    remark: addForm.value.remark,
    protocol: addForm.value.protocol,
  }

  const dbValue = desktop.store.get(DB_KEY.dmps)

  // 1. 找到目标对象的索引
  const targetIndex = dbValue.findIndex(item => item.id === newConfig.id)

  if (targetIndex !== -1) {
    // 2. 直接修改数组中对应索引的对象
    dbValue[targetIndex] = { ...dbValue[targetIndex], ...newConfig }
    console.log(dbValue)
  }
  desktop.store.set(DB_KEY.dmps, dbValue)
  showSnackbar(t('entry.updateSuccess'), 'success')
  dialogEdit.value = false
  await sleep(2000)
  location.reload()
  loading.value = false
}

const handleDelete = async () => {
  const dbValue = desktop.store.get(DB_KEY.dmps)
  const targetIndex = dbValue.findIndex(item => item.id === dmp.value.id)

  if (targetIndex !== -1) {
    // 2. 使用 splice 方法删除目标对象
    dbValue.splice(targetIndex, 1) // 从 targetIndex 开始删除 1 个元素
    desktop.store.set(DB_KEY.dmps, dbValue)
    showSnackbar(t('entry.deleteSuccess'), 'success')
    await sleep(2000)
    location.reload()
  } else {
    showSnackbar(t('entry.deleteFail'), 'error')
  }
}

const menu = ref(false)

const menuItems = ref([
  {
    title: t('entry.refresh'),
    color: 'info',
    icon: 'ri-refresh-line',
  },
  {
    title: t('entry.edit'),
    color: 'primary',
    icon: 'ri-edit-2-line',
  },
  {
    title: t('entry.delete'),
    color: 'error',
    icon: 'ri-delete-bin-line',
  },
])

const handleMenuClick = index => {
  // 0 刷新；1 编辑；2 删除
  if (index === 0) {
    initDialog(true)
    handleUpdate({ valid: true })
  }
  if (index === 1) {
    initDialog(true)
    dialogEdit.value = true
  }
  if (index === 2) {
    handleDelete()
  }
}

const handleGotoDashboard = () => {
  globalStore.entry.inEntry = false
  needContinue.value = false

  globalStore.entry.id = dmp.value.id
  globalStore.entry.ip = dmp.value.ip
  globalStore.entry.port = dmp.value.port
  globalStore.entry.token = dmp.value.token
  globalStore.entry.protocol = dmp.value.protocol || 'http'

  userStore.userInfo.role = 'admin'

  desktop.window.dashboard()
}

const getProgressColor = n => {
  if (n >= 0 && n < 25) {
    return 'success'
  }
  if (n >= 25 && n < 50) {
    return 'info'
  }
  if (n >= 50 && n < 75) {
    return 'warning'
  }
  if (n >= 75) {
    return 'error'
  }

  return 'primary'
}

const sysInfo = ref({
  cpu: -1,
  memory: -1,
})

const needContinue = ref(true)

const getCpuMemStatusLoading = ref(true)

// 每张卡片都必须按「自己这台服务器」取数：不能改写全局连接信息，否则多台机器同时轮询时
// 会互相覆盖（数据串台，且可能用 A 机器的 token 请求 B 机器，后端报 token 认证失败）。
const serverConfig = () => ({
  server: {
    ip: dmp.value.ip,
    port: dmp.value.port,
    token: dmp.value.token,
    protocol: dmp.value.protocol || 'http',
  },
})

const getCpuMemStatus = () => {
  dashboardApi.info.sys.get(undefined, serverConfig()).then(response => {
    sysInfo.value = response.data
    getCpuMemStatusLoading.value = false
  }).catch(() => {
    // 连不上就别让卡片一直转圈，也不再继续轮询这台服务器
    getCpuMemStatusLoading.value = false
    needContinue.value = false
  })
}

const overviewData = ref({
  runningTime: undefined,
  memory: undefined,
  roomCount: 0,
  worldCount: 0,
  userCount: undefined,
  uidCount: undefined,
  maxCpu: undefined,
  maxMemory: undefined,
  maxNetUp: undefined,
  maxNetDown: undefined,
})

// 首次拿到 overview 之前显示占位符，避免先亮一下「房间 0」
const overviewLoaded = ref(false)

const getRoomBasic = () => {
  platformApi.overview.get(undefined, serverConfig()).then(response => {
    overviewData.value = response.data
    overviewLoaded.value = true
  }).catch(() => {
    // 轮询失败不弹提示（由 CPU/内存那一侧统一判定服务器可用性）
  })
}

let intervalId = null

// 一轮取数：多台服务器同时挂载时按 idx 错峰，避免所有卡片一起打请求。
// force=true 用于「进入页面时的首次取数」：自动刷新关掉时也要取这一次，
// 否则卡片会停在 CPU 转圈、数据为空的初始态（「进入」按钮还会一直是禁用状态）。
const pollOnce = async (force = false) => {
  if (!needContinue.value || !globalStore.entry.inEntry) return
  if (!force && !props.autoRefresh) return

  await sleep(50 * props.idx)

  getCpuMemStatus()
  getRoomBasic()
}

// 重新打开自动刷新时立刻补一次，不用干等到下一个 5s 周期
watch(() => props.autoRefresh, enabled => {
  if (enabled && props.dmp.ip!==undefined && needContinue.value) pollOnce()
})

const cancelRequests = () => {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
}

onMounted(() => {
  if (props.dmp.ip===undefined) return
  globalStore.entry.inEntry = true

  // 挂载后立刻取一次：原先要等第一个 5s 轮询周期，进页面后卡片会空转好几秒。
  // 这一发不受自动刷新开关影响（关闭时也就只取这一次）
  pollOnce(true)

  // 包一层箭头函数，避免定时器回调把参数传进 force
  intervalId = setInterval(() => pollOnce(), 5000)
})


onBeforeUnmount(() => {
  cancelRequests()
  window.removeEventListener('beforeunload', cancelRequests)
})
</script>
