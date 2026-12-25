<template>
  <v-dialog
    v-model="dialogVisible"
    :width="mobile ? '96%' : 760"
    scrollable
  >
    <v-card>
      <v-card-title class="d-flex align-center justify-space-between ga-4">
        <span class="text-truncate">{{ props.mod.name }}</span>
        <v-btn
          icon="ri-close-line"
          variant="text"
          density="comfortable"
          @click="dialogVisible = false"
        />
      </v-card-title>
      <v-card-text>
        <result
          v-if="loading"
          type="info"
          :title="t('game.mod.setting.tip.fetching')"
          :height="props.height"
        />
        <result
          v-else-if="loadFailed"
          type="error"
          :title="t('game.mod.setting.tip.loadFail')"
          :height="props.height"
        >
          <v-btn
            color="primary"
            variant="elevated"
            class="mt-4"
            prepend-icon="ri-refresh-line"
            @click="loadConfig"
          >
            {{ t('game.mod.setting.retry') }}
          </v-btn>
        </result>
        <setting-form
          v-else
          :key="formKey"
          :fields="modStruct"
          :initial-data="modValue"
          :height="props.height"
          @change="handleConfigChange"
        />
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<script setup>
import modApi from "@/api/mod"
import SettingForm from "@/views/game/components/mod/settingForm.vue"
import { showSnackbar } from "@/utils/snackbar"
import { useI18n } from "vue-i18n"
import { useDisplay } from "vuetify/framework"
import { computed, ref, watch } from "vue"

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  roomID: {
    type: Number,
    default: 0,
  },
  worldID: {
    type: Number,
    default: 0,
  },
  mod: {
    type: Object,
    default: () => ({}),
  },
  height: {
    type: Number,
    default: 400,
  },
})

const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const { mobile } = useDisplay()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
})

const loading = ref(false)
const loadFailed = ref(false)
const modStruct = ref([])
const modValue = ref({})
const formKey = ref(0)
let saving = false
let pendingReqForm = null

const loadConfig = async () => {
  if (!props.mod?.id) return

  loading.value = true
  loadFailed.value = false
  modStruct.value = []
  modValue.value = {}

  const reqForm = {
    roomID: props.roomID,
    worldID: props.worldID,
    id: props.mod.id,
    // eslint-disable-next-line camelcase
    file_url: props.mod.file_url,
  }

  try {
    const [structResponse, valueResponse] = await Promise.all([
      modApi.setting.modConfigStruct.get(reqForm),
      modApi.setting.modConfigValue.get(reqForm),
    ])

    modStruct.value = structResponse.data || []
    modValue.value = valueResponse.data?.configuration_options || {}
    formKey.value += 1
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

const flushConfigSave = async () => {
  if (saving) return

  saving = true
  try {
    while (pendingReqForm) {
      const reqForm = pendingReqForm

      pendingReqForm = null
      try {
        const response = await modApi.setting.modConfigValue.put(reqForm)
        if (response?.message) {
          showSnackbar(response.message)
        }
      } catch {
        // axios 拦截器已经提示错误；继续处理后续修改，保证最终状态能落库。
      }
    }
  } finally {
    saving = false
  }
}

const handleConfigChange = event => {
  if (!props.mod?.id) return

  pendingReqForm = {
    roomID: props.roomID,
    worldID: props.worldID,
    id: props.mod.id,
    // eslint-disable-next-line camelcase
    file_url: props.mod.file_url,
    modORConfig: {
      // eslint-disable-next-line camelcase
      configuration_options: event.formData,
      enabled: true,
    },
  }

  flushConfigSave()
}

watch(
  () => [props.modelValue, props.mod?.id],
  ([visible]) => {
    if (visible) {
      loadConfig()
    }
  },
)
</script>
