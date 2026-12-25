<template>
  <v-data-table
    v-model="selectedModsModel"
    :headers="headers"
    :items="items"
    :search="search"
    :loading="loading"
    :show-select="showSelect"
    :no-data-text="noDataText"
    return-object
    item-selectable="selectable"
  >
    <template #loading>
      <v-skeleton-loader type="table-row@10" />
    </template>

    <template #item.preview_url="{ item }">
      <v-img
        v-if="item.id !== 0"
        :src="item.preview_url"
        :width="100"
        cover
        rounded
        aspect-ratio="1"
        class="ma-2"
      >
        <template #placeholder>
          <div class="d-flex align-center justify-center fill-height">
            <v-progress-circular
              color="grey-lighten-4"
              indeterminate
            />
          </div>
        </template>
      </v-img>
      <v-img
        v-else
        :src="clientModsOffIcon"
        :width="100"
        cover
        rounded
        aspect-ratio="1"
        class="ma-2"
      />
    </template>
    <template #item.name="{ item }">
      <v-chip
        label
        color="info"
      >
        {{ item.name }}
      </v-chip>
    </template>
    <template #item.enabled="{ item }">
      <v-switch
        :model-value="isEnabled(item.id)"
        :loading="isStatusLoading(item.id)"
        :disabled="enabledModsLoading || isStatusLoading(item.id)"
        color="success"
        density="compact"
        hide-details
        inset
        @update:model-value="handleStatusChange(item, $event)"
      />
    </template>
    <template #item.configure="{ item }">
      <v-btn
        :disabled="item.id === 0"
        color="info"
        icon="ri-settings-3-line"
        variant="text"
        size="small"
        @click="handleAction('configure', item)"
      />
    </template>
    <template #item.serverSize="{ item, value }">
      <v-chip
        v-if="item.id !== 0"
        label
        color="primary"
      >
        {{ formatBytes(parseInt(value)) }}
      </v-chip>
      <v-chip
        v-else
        label
        color="primary"
      >
        -
      </v-chip>
    </template>
    <template #item.id="{ item }">
      <v-chip
        v-if="item.id !== 0"
        label
      >
        {{ item.id }}
      </v-chip>
      <v-chip
        v-else
        label
      >
        -
      </v-chip>
    </template>
    <template #item.update="{ item }">
      <template v-if="item.id !== 0">
        <v-chip
          v-if="item.file_url !== ''"
          label
        >
          {{ t('game.mod.add.notUGC') }}
        </v-chip>
        <v-chip
          v-if="item.file_url === '' && item.serverSize === item.localSize"
          label
          color="success"
        >
          {{ t('game.mod.add.needNoUpdate') }}
        </v-chip>
        <v-chip
          v-if="item.file_url === '' && item.serverSize !== item.localSize"
          label
          color="error"
        >
          {{ t('game.mod.add.needUpdate') }}
        </v-chip>
      </template>
      <template v-else>
        <v-chip
          label
          color="info"
        >
          -
        </v-chip>
      </template>
    </template>
    <template #item.actions="{ item }">
      <v-btn
        color="info"
        append-icon="ri-arrow-drop-down-line"
        variant="text"
      >
        {{ t('game.mod.add.actions') }}
        <v-menu activator="parent">
          <v-list>
            <v-list-item
              v-if="!isEnabled(item.id)"
              :disabled="isStatusLoading(item.id)"
              class="text-success"
              @click="handleAction('enable', item)"
            >
              <template #prepend>
                <v-icon
                  icon="ri-file-check-line"
                  size="22"
                />
              </template>
              <v-list-item-title>
                {{ t('game.mod.add.enable') }}
              </v-list-item-title>
            </v-list-item>
            <v-list-item
              v-else
              :disabled="isStatusLoading(item.id)"
              class="text-warning"
              @click="handleAction('disable', item)"
            >
              <template #prepend>
                <v-icon
                  icon="ri-prohibited-2-line"
                  size="22"
                />
              </template>
              <v-list-item-title>
                {{ t('game.mod.setting.disable') }}
              </v-list-item-title>
            </v-list-item>
            <v-list-item
              v-if="item.id !== 0"
              class="text-info"
              @click="handleAction('configure', item)"
            >
              <template #prepend>
                <v-icon
                  icon="ri-settings-3-line"
                  size="22"
                />
              </template>
              <v-list-item-title>
                {{ t('game.mod.add.configure') }}
              </v-list-item-title>
            </v-list-item>
            <v-list-item
              v-if="item.id !== 0"
              :disabled="modUpdateLoading"
              class="text-info"
              @click="handleAction('update', item)"
            >
              <template #prepend>
                <v-icon
                  icon="ri-arrow-up-circle-line"
                  size="22"
                />
              </template>
              <v-list-item-title>
                {{ t('game.mod.add.updateMod') }}
              </v-list-item-title>
            </v-list-item>
            <v-list-item
              v-if="item.id !== 0"
              :disabled="deleteModLoading"
              class="text-error"
              @click="handleAction('delete', item)"
            >
              <template #prepend>
                <v-icon
                  icon="ri-delete-bin-line"
                  size="22"
                />
              </template>
              <v-list-item-title>
                {{ t('game.mod.add.deleteMod') }}
              </v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </v-btn>
    </template>
  </v-data-table>
</template>

<script setup>
import clientModsOffIcon from "@images/svg/client-mods-off.svg?url"
import { formatBytes } from "@/utils/tools"
import { useI18n } from "vue-i18n"
import { computed } from "vue"

const props = defineProps({
  headers: {
    type: Array,
    default: () => [],
  },
  items: {
    type: Array,
    default: () => [],
  },
  modelValue: {
    type: Array,
    default: () => [],
  },
  search: {
    type: String,
    default: '',
  },
  loading: {
    type: Boolean,
    default: false,
  },
  showSelect: {
    type: Boolean,
    default: false,
  },
  enabledModsLoading: {
    type: Boolean,
    default: false,
  },
  modUpdateLoading: {
    type: Boolean,
    default: false,
  },
  deleteModLoading: {
    type: Boolean,
    default: false,
  },
  isEnabled: {
    type: Function,
    default: () => false,
  },
  isStatusLoading: {
    type: Function,
    default: () => false,
  },
  noDataText: {
    type: String,
    default: undefined,
  },
})

const emit = defineEmits(['update:modelValue', 'statusChange', 'action'])
const { t } = useI18n()

const selectedModsModel = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
})

const handleStatusChange = (item, value) => {
  emit('statusChange', item, value)
}

const handleAction = (action, item) => {
  emit('action', action, item)
}
</script>
