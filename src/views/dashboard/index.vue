<template>
  <check
    :category="['game', 'room']"
    :other-height="otherHeight"
  >
    <!-- 数据是否获取 -->
    <template v-if="dataGot">
      <v-row>
        <v-col
          cols="12"
          md="6"
        >
          <v-card
            ref="card1Ref"
            min-height="350"
          >
            <v-card-title>
              {{ t('dashboard.card1.title') }}
            </v-card-title>
            <v-card-text class="mt-8 mb-4">
              <v-row>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-2"
                  >
                    {{ t('dashboard.card1.item.roomName') }}
                  </v-chip>
                  <v-btn
                    v-copy="baseInfo.room.gameName"
                    variant="text"
                    append-icon="ri-file-copy-line"
                    class="text-none"
                  >
                    {{ truncateString(baseInfo.room.gameName, mobile?(card1Width-200)/15:(card1Width-400)/30) }}
                  </v-btn>
                </v-col>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-2"
                  >
                    {{ t('dashboard.card1.item.connectCode') }}
                  </v-chip>
                  <v-btn
                    v-copy="connectionCode"
                    v-tooltip="connectionCode"
                    :loading="connectionCodeLoading"
                    variant="text"
                    icon="ri-file-copy-line"
                  />
                  <v-btn
                    v-tooltip="t('dashboard.card1.item.custom.tip')"
                    variant="text"
                    color="default"
                    @click="customConnectionCodeDialog=true"
                  >
                    {{ t('dashboard.card1.item.custom.button') }}
                  </v-btn>
                  <v-dialog
                    v-model="customConnectionCodeDialog"
                    :width="mobile?'90%':'60%'"
                  >
                    <v-card>
                      <v-card-title>
                        {{ t('dashboard.card1.item.custom.title') }}
                      </v-card-title>
                      <v-form
                        ref="customConnectionCodeFormRef"
                        @submit.prevent="handleUpdateConnectionCode"
                      >
                        <v-card-text>
                          <v-alert
                            :text="t('dashboard.card1.item.custom.tip')"
                            type="info"
                            variant="tonal"
                            class="mb-8"
                          />
                          <v-text-field
                            v-model="customConnectionCodeForm.ip"
                            v-tooltip="t('dashboard.card1.item.custom.ip.tip')"
                            :rules="customConnectionCodeFormRules.ip"
                            :label="t('dashboard.card1.item.custom.ip.title')"
                            class="mb-8"
                            :placeholder="t('placeholders.dashboard.customIp')"
                          />
                          <v-number-input
                            v-model="customConnectionCodeForm.port"
                            v-tooltip="t('dashboard.card1.item.custom.port.tip')"
                            :rules="customConnectionCodeFormRules.port"
                            :label="t('dashboard.card1.item.custom.port.title')"
                            :min="1"
                            :max="65535"
                          />
                        </v-card-text>
                        <v-card-actions class="mr-4 mb-4">
                          <v-spacer />
                          <v-btn
                            variant="elevated"
                            color="defalut"
                            @click="customConnectionCodeDialog=false"
                          >
                            {{ t('global.confirm.cancel') }}
                          </v-btn>
                          <v-btn
                            v-tooltip="t('dashboard.card1.item.custom.clear.tip')"
                            variant="elevated"
                            color="warning"
                            @click="handleClearConnectionCode"
                          >
                            {{ t('dashboard.card1.item.custom.clear.title') }}
                          </v-btn>
                          <v-btn
                            variant="elevated"
                            color="primary"
                            type="submit"
                          >
                            {{ t('global.confirm.confirm') }}
                          </v-btn>
                        </v-card-actions>
                      </v-form>
                    </v-card>
                  </v-dialog>
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.cycles') }}
                  </v-chip>
                  <v-chip v-if="baseInfo.session.cycles!==-1">
                    {{ baseInfo.session.cycles }}
                  </v-chip>
                  <v-chip
                    v-else
                    color="error"
                  >
                    {{ t('dashboard.card1.error') }}
                  </v-chip>
                </v-col>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.gameMode') }}
                  </v-chip>
                  <v-chip>{{ t(`game.base.step1.gameMode.modes.${baseInfo.room.gameMode!=='custom'?baseInfo.room.gameMode:baseInfo.room.gameMode+'.name'}`) }}</v-chip>
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.gameSeason') }}
                  </v-chip>
                  <v-chip v-if="baseInfo.session.season!=='error'">
                    {{ t(`dashboard.card1.season.${baseInfo.session.season}`) }}({{ baseInfo.session.elapsedDays }}/{{ baseInfo.session.seasonLength[baseInfo.session.season] }})
                  </v-chip>
                  <v-chip
                    v-else
                    color="error"
                  >
                    {{ t('dashboard.card1.error') }}
                  </v-chip>
                </v-col>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.gamePhase') }}
                  </v-chip>
                  <v-chip v-if="baseInfo.session.phase!=='error'">
                    {{ t(`dashboard.card1.phase.${baseInfo.session.phase}`) }}
                  </v-chip>
                  <v-chip
                    v-else
                    color="error"
                  >
                    {{ t('dashboard.card1.error') }}
                  </v-chip>
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.mods') }}
                  </v-chip>
                  <v-chip v-if="modCount===0">
                    {{ modCount }}
                  </v-chip>
                  <v-badge
                    v-else
                    :model-value="bannedModHits.length>0"
                    color="error"
                    dot
                  >
                    <v-chip @click="modDialog=true;getEnabledMods()">
                      {{ modCount }}
                      <v-tooltip
                        v-if="bannedModHits.length>0"
                        activator="parent"
                        location="top"
                      >
                        {{ t('dashboard.card1.item.modsBannedTip', { count: bannedModHits.length, ids: bannedModHits.join(', ') }) }}
                      </v-tooltip>
                    </v-chip>
                  </v-badge>
                  <v-dialog
                    v-model="modDialog"
                    :width="mobile?'90%':'60%'"
                  >
                    <v-card>
                      <v-card-title>
                        {{ t('dashboard.card1.item.mods') }}
                      </v-card-title>
                      <v-card-text v-if="!modLoading">
                        <v-sheet
                          border
                          rounded
                          class="mt-4"
                        >
                          <v-data-table
                            :headers="headers"
                            :items="modList"
                          >
                            <template #loading>
                              <v-skeleton-loader type="table-row@10" />
                            </template>

                            <template #item.preview_url="{ value }">
                              <v-img
                                :src="value"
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
                            </template>
                            <template #item.name="{ value }">
                              <v-chip
                                label
                                color="info"
                              >
                                {{ value }}
                              </v-chip>
                            </template>
                            <template #item.serverSize="{ value }">
                              <v-chip
                                label
                                color="primary"
                              >
                                {{ formatBytes(parseInt(value)) }}
                              </v-chip>
                            </template>
                            <template #item.id="{ value }">
                              <v-chip label>
                                {{ value }}
                              </v-chip>
                            </template>
                            <template #item.update="{ item }">
                              <v-chip
                                v-if="item.file_url!==''"
                                label
                              >
                                {{ t('game.mod.add.notUGC') }}
                              </v-chip>
                              <v-chip
                                v-if="item.file_url===''&&item.serverSize===item.localSize"
                                label
                                color="success"
                              >
                                {{ t('game.mod.add.needNoUpdate') }}
                              </v-chip>
                              <v-chip
                                v-if="item.file_url===''&&item.serverSize!==item.localSize"
                                label
                                color="error"
                              >
                                {{ t('game.mod.add.needUpdate') }}
                              </v-chip>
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
                                      :disabled="modEnableLoading"
                                      class="text-success"
                                      @click="handleModAction('enable', item)"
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
                                      :disabled="modUpdateLoading"
                                      class="text-info"
                                      @click="handleModAction('update', item)"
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
                                  </v-list>
                                </v-menu>
                              </v-btn>
                            </template>
                          </v-data-table>
                        </v-sheet>
                      </v-card-text>
                      <v-card-text v-else>
                        <result
                          type="info"
                          :title="t('game.base.loading')"
                          :height="calculateContainerSize()/2"
                        />
                      </v-card-text>
                    </v-card>
                  </v-dialog>
                </v-col>
                <v-col
                  cols="12"
                  md="6"
                >
                  <v-chip
                    label
                    color="info"
                    class="mr-4"
                  >
                    {{ t('dashboard.card1.item.players') }}
                  </v-chip>
                  <v-chip class="cursor-default">
                    <v-tooltip
                      v-if="baseInfo.players.map(user => user.nickname).join(', ')!==''"
                      activator="parent"
                    >
                      {{ baseInfo.players.map(user => user.nickname).join(', ') }}
                    </v-tooltip>
                    ({{ baseInfo.players?.length || 0 }}/{{ baseInfo.room.maxPlayer }})
                  </v-chip>
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-card min-height="350">
            <v-card-title>
              {{ t('dashboard.card2.title') }}
            </v-card-title>
            <v-card-text>
              <v-row
                v-if="!mobile"
                class="mt-4"
              >
                <v-col
                  cols="12"
                  md="5"
                >
                  <div>
                    <div class="fcc">
                      <v-icon icon="ri-cpu-line" />
                      <span class="mr-2 ml-1">CPU</span>
                      <v-progress-linear
                        :model-value="sysInfo.cpu"
                        rounded
                        height="8"
                        :indeterminate="sysInfo.cpu===0"
                        rounded-bar
                        color="grey-lighten-2"
                        class="w-33 ml-2"
                      />
                      <span class="ml-2">{{ sysInfo.cpu.toFixed(1) }}%</span>
                    </div>
                    <v-sparkline
                      :width="(card1Width/12)*5"
                      :height="350-44-22.5-72"
                      :gradient="gradients"
                      gradient-direction="top"
                      :line-width="3"
                      :model-value="cpuList"
                      padding="8"
                      smooth
                      stroke-linecap="round"
                      type="trend"
                      auto-draw
                      class="mt-4"
                    />
                  </div>
                </v-col>
                <v-spacer />
                <v-col
                  cols="12"
                  md="5"
                >
                  <div>
                    <div class="d-flex align-center justify-center">
                      <v-icon icon="ri-ram-2-line" />
                      <span class="mr-2 ml-1">{{ t('dashboard.card2.memory') }}</span>
                      <v-progress-linear
                        :model-value="sysInfo.memory"
                        rounded
                        height="8"
                        :indeterminate="sysInfo.memory===0"
                        rounded-bar
                        color="grey-lighten-2"
                        class="w-33 ml-2"
                      />
                      <span class="ml-2">{{ sysInfo.memory.toFixed(1) }}%</span>
                    </div>
                    <v-sparkline
                      :width="(card1Width/12)*5"
                      :height="350-44-22.5-72"
                      :gradient="gradients"
                      gradient-direction="top"
                      :line-width="3"
                      :model-value="memoryList"
                      padding="8"
                      smooth
                      stroke-linecap="round"
                      type="trend"
                      auto-draw
                      class="mt-4"
                    />
                  </div>
                </v-col>
              </v-row>
              <v-row
                v-else
                class="mt-4"
              >
                <v-col
                  cols="6"
                  class="fcc"
                  style="height: 240px"
                >
                  <v-progress-circular
                    :model-value="sysInfo.cpu.toFixed(1)"
                    :size="140"
                    :width="10"
                    :color="getProgressColor(sysInfo.cpu)"
                    rounded
                  >
                    <div class="d-flex flex-column align-center justify-center">
                      <div>
                        <span>CPU</span>
                      </div>
                      <div>
                        {{ sysInfo.cpu.toFixed(1) }}%
                      </div>
                    </div>
                  </v-progress-circular>
                </v-col>
                <v-col
                  cols="6"
                  class="fcc"
                  style="height: 240px"
                >
                  <v-progress-circular
                    :model-value="sysInfo.memory.toFixed(1)"
                    :size="140"
                    :width="10"
                    :color="getProgressColor(sysInfo.memory)"
                    rounded
                  >
                    <div class="d-flex flex-column align-center justify-center">
                      <div>
                        <span>{{ t('dashboard.card2.memory') }}</span>
                      </div>
                      <div>
                        {{ sysInfo.memory.toFixed(1) }}%
                      </div>
                    </div>
                  </v-progress-circular>
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <v-row>
        <v-col
          cols="12"
          md="6"
        >
          <v-card min-height="295">
            <v-card-title class="card-header">
              {{ t('dashboard.card3.title') }}
              <div>
                <v-btn
                  v-tooltip="t('diagnosis.start.tip')"
                  variant="text"
                  color="primary"
                  prepend-icon="ri-stethoscope-line"
                  to="/tools/ai-diagnosis"
                >
                  {{ t('diagnosis.title') }}
                </v-btn>
              </div>
            </v-card-title>
            <v-card-text class="mx-4">
              <v-row
                ref="roomControlsRow1Ref"
                class="mt-4 room-controls"
                :class="{ 'room-controls--two-cols': !roomControlsFit4 }"
              >
                <v-btn
                  v-tooltip="t('dashboard.card3.startup.tip')"
                  class="mr-4 mb-4"
                  color="success"
                  @click="confirmBoxVisible.startup.visible=true"
                >
                  {{ t('dashboard.card3.startup.title') }}
                </v-btn>
                <confirm-box
                  v-model="confirmBoxVisible.startup.visible"
                  type="info"
                  :title="t('dashboard.card3.startup.title')"
                  :content="t('dashboard.card3.startup.confirm')"
                  :confirm-text="t('global.confirm.confirm')"
                  :cancel-text="t('global.confirm.cancel')"
                  :confirm-loading="confirmBoxVisible.startup.loading"
                  @confirm="handleGameExec({type:'startup',extra:'all'})"
                  @cancel="confirmBoxVisible.startup.visible=false"
                />

                <v-btn
                  v-tooltip="t('dashboard.card3.shutdown.tip')"
                  class="mr-4 mb-4"
                  color="error"
                  @click="confirmBoxVisible.shutdown.visible=true"
                >
                  {{ t('dashboard.card3.shutdown.title') }}
                </v-btn>
                <confirm-box
                  v-model="confirmBoxVisible.shutdown.visible"
                  type="info"
                  :title="t('dashboard.card3.shutdown.title')"
                  :content="t('dashboard.card3.shutdown.confirm')"
                  :confirm-text="t('global.confirm.confirm')"
                  :cancel-text="t('global.confirm.cancel')"
                  :confirm-loading="confirmBoxVisible.shutdown.loading"
                  @confirm="handleGameExec({type:'shutdown',extra:'all'})"
                  @cancel="confirmBoxVisible.shutdown.visible=false"
                />

                <v-btn
                  v-tooltip="t('dashboard.card3.restart.tip')"
                  class="mr-4 mb-4"
                  color="warning"
                  @click="confirmBoxVisible.restart.visible=true"
                >
                  {{ t('dashboard.card3.restart.title') }}
                </v-btn>
                <confirm-box
                  v-model="confirmBoxVisible.restart.visible"
                  type="info"
                  :title="t('dashboard.card3.restart.title')"
                  :content="t('dashboard.card3.restart.confirm')"
                  :confirm-text="t('global.confirm.confirm')"
                  :cancel-text="t('global.confirm.cancel')"
                  :confirm-loading="confirmBoxVisible.restart.loading"
                  @confirm="handleGameExec({type:'restart'})"
                  @cancel="confirmBoxVisible.restart.visible=false"
                />

                <v-btn
                  v-tooltip="t('dashboard.card3.update.tip')"
                  class="mr-4 mb-4"
                  color="info"
                  :disabled="userStore.userInfo.role!=='admin'"
                  :loading="sysInfo.updating"
                  @click="updateTypeDialog=true"
                >
                  {{ t('dashboard.card3.update.title') }}
                </v-btn>
                <v-dialog
                  v-model="updateTypeDialog"
                  :width="mobile?'85%':'40%'"
                >
                  <v-card>
                    <v-card-title>
                      {{ t('dashboard.card3.update.title') }}
                    </v-card-title>
                    <v-card-text>
                      <v-alert
                        variant="tonal"
                        color="primary"
                        class="mb-4"
                      >
                        <span>
                          {{ t('dashboard.card3.update.restartTip') }}
                        </span>
                        <span v-if="userStore.userInfo.role==='admin'">
                          {{ t('dashboard.card3.update.restartTipAdmin') }}
                        </span>
                      </v-alert>
                      <v-radio-group
                        v-model="updateType"
                        inline
                        color="primary"
                        class="mt-2"
                      >
                        <template #prepend>
                          <v-chip>
                            {{ t('dashboard.card3.update.type') }}
                          </v-chip>
                        </template>
                        <v-radio
                          v-tooltip="t('dashboard.card3.update.frontend.tip')"
                          :label="t('dashboard.card3.update.frontend.title')"
                          value="frontend"
                        />
                        <v-radio
                          v-tooltip="t('dashboard.card3.update.backend.tip')"
                          :label="t('dashboard.card3.update.backend.title')"
                          value="backend"
                        />
                      </v-radio-group>
                    </v-card-text>
                    <v-card-actions>
                      <v-spacer />
                      <v-btn
                        color="default"
                        variant="elevated"
                        @click="updateTypeDialog=false"
                      >
                        {{ t('global.confirm.cancel') }}
                      </v-btn>
                      <v-btn
                        v-if="updateType==='frontend'"
                        variant="elevated"
                        to="/install"
                      >
                        {{ t('global.confirm.confirm') }}
                      </v-btn>
                      <v-btn
                        v-if="updateType==='backend'"
                        variant="elevated"
                        @click="handleGameExec({type:'update'});updateTypeDialog=false;sysInfo.updating=true"
                      >
                        {{ t('global.confirm.confirm') }}
                      </v-btn>
                    </v-card-actions>
                  </v-card>
                </v-dialog>
              </v-row>
              <v-row
                ref="roomControlsRow2Ref"
                class="mb-4 room-controls"
                :class="{ 'room-controls--two-cols': !roomControlsFit4 }"
              >
                <v-btn
                  v-tooltip="t('dashboard.card3.reset.tip')"
                  class="mr-4 mb-4"
                  :color="colors.purple.base"
                  @click="resetTypeDialog=true"
                >
                  {{ t('dashboard.card3.reset.title') }}
                </v-btn>
                <v-dialog
                  v-model="resetTypeDialog"
                  :width="mobile?'85%':'40%'"
                >
                  <v-card>
                    <v-card-title>
                      {{ t('dashboard.card3.reset.title') }}
                    </v-card-title>
                    <v-card-text>
                      <v-radio-group
                        v-model="resetType"
                        inline
                        color="primary"
                        class="mt-2"
                      >
                        <template #prepend>
                          <v-chip>
                            {{ t('dashboard.card3.reset.resetType') }}
                          </v-chip>
                        </template>
                        <v-radio
                          v-tooltip="t('dashboard.card3.reset.noForced.tip')"
                          :label="t('dashboard.card3.reset.noForced.title')"
                          value="reset-no-force"
                        />
                        <v-radio
                          v-tooltip="t('dashboard.card3.reset.forced.tip')"
                          :label="t('dashboard.card3.reset.forced.title')"
                          value="force"
                        />
                      </v-radio-group>
                    </v-card-text>
                    <v-card-actions>
                      <v-spacer />
                      <v-btn
                        color="default"
                        variant="elevated"
                        @click="resetTypeDialog=false"
                      >
                        {{ t('global.confirm.cancel') }}
                      </v-btn>
                      <v-btn
                        variant="elevated"
                        @click="handleGameExec({type:'reset',extra:resetType});resetTypeDialog=false"
                      >
                        {{ t('global.confirm.confirm') }}
                      </v-btn>
                    </v-card-actions>
                  </v-card>
                </v-dialog>

                <v-btn
                  v-tooltip="t('dashboard.card3.clean.tip')"
                  class="mr-4 mb-4"
                  :color="colors.brown.base"
                >
                  {{ t('dashboard.card3.clean.title') }}
                  <v-menu activator="parent">
                    <v-list>
                      <v-list-item
                        v-for="(item, index) in consoleForm.worlds"
                        :key="index"
                        :value="item.id"
                        @click="cleanWorldID=item.id;confirmBoxVisible.clean.visible=true"
                      >
                        <v-list-item-title>{{ item.worldName }}</v-list-item-title>
                      </v-list-item>
                    </v-list>
                  </v-menu>
                </v-btn>
                <confirm-box
                  v-model="confirmBoxVisible.clean.visible"
                  type="info"
                  :title="t('dashboard.card3.clean.title')"
                  :content="t('dashboard.card3.clean.confirm')"
                  :confirm-text="t('global.confirm.confirm')"
                  :cancel-text="t('global.confirm.cancel')"
                  :confirm-loading="confirmBoxVisible.clean.loading"
                  @confirm="handleGameExec({type:'delete',worldID:cleanWorldID})"
                  @cancel="confirmBoxVisible.clean.visible=false"
                />

                <v-btn
                  v-tooltip="t('dashboard.card3.quickCmd.tip')"
                  class="mr-4 mb-4"
                  :color="colors.cyan.darken1"
                  @click="quickCmdDialog=true"
                >
                  {{ t('dashboard.card3.quickCmd.title') }}
                </v-btn>
                <v-dialog
                  v-model="quickCmdDialog"
                  :width="mobile?'90%':'60%'"
                >
                  <v-card>
                    <v-card-title>
                      <span>{{ t('dashboard.card3.quickCmd.title') }}</span>
                      <v-chip
                        v-if="quickCmdUid!==''&&baseInfo.players.length"
                        label
                        color="success"
                        class="ml-2"
                      >
                        {{ baseInfo.players.find(item => item.uid === quickCmdUid).nickname }}
                      </v-chip>
                    </v-card-title>
                    <v-card-text>
                      <v-row>
                        <v-col>
                          <v-radio-group
                            v-model="quickCmdType"
                            inline
                            color="primary"
                            class="my-4"
                          >
                            <v-radio
                              :label="t('dashboard.card3.quickCmd.player')"
                              value="player"
                            />
                            <v-radio
                              :label="t('dashboard.card3.quickCmd.world')"
                              value="world"
                            />
                          </v-radio-group>
                        </v-col>
                      </v-row>
                      <v-row v-if="quickCmdType==='player'">
                        <v-col v-if="baseInfo.players.length">
                          <v-btn
                            v-for="player in baseInfo.players"
                            variant="text"
                            class="mr-2"
                            @click="quickCmdUid=player.uid"
                          >
                            {{ player.nickname }}
                          </v-btn>
                        </v-col>
                        <v-col v-else>
                          <v-text-field
                            v-model="quickCmdUid"
                            :label="t('dashboard.card3.quickCmd.playerUid')"
                            :placeholder="t('placeholders.dashboard.quickUid')"
                          />
                        </v-col>
                      </v-row>
                      <v-row v-if="quickCmdType==='player'">
                        <v-col
                          cols="12"
                          md="6"
                        >
                          <v-select
                            v-model="quickCmdPlayerId"
                            :disabled="quickCmdType!=='player'||quickCmdUid===''"
                            :items="quickCmdPlayerOptions"
                            :label="t('dashboard.card3.quickCmd.playerCmd')"
                            item-title="label"
                            item-value="value"
                            @update:model-value="quickCmdPlayerGenerate"
                          />
                        </v-col>
                        <v-col
                          cols="12"
                          md="6"
                        >
                          <v-select
                            v-model="quickCmdGameWorldId"
                            :label="t('dashboard.card4.world')"
                            class="mr-1"
                            item-title="worldName"
                            item-value="id"
                            :items="consoleForm.worlds"
                          />
                        </v-col>
                      </v-row>
                      <v-row v-if="quickCmdType==='world'">
                        <v-col
                          cols="12"
                          md="6"
                        >
                          <v-select
                            v-model="quickCmdWorldId"
                            :disabled="quickCmdType!=='world'"
                            :items="quickCmdWorldOptions"
                            :label="t('dashboard.card3.quickCmd.worldCmd')"
                            item-title="label"
                            item-value="value"
                            @update:model-value="quickCmdWorldGenerate"
                          />
                        </v-col>
                        <v-col
                          cols="12"
                          md="6"
                        >
                          <v-select
                            v-model="quickCmdGameWorldId"
                            :label="t('dashboard.card4.world')"
                            class="mr-1"
                            item-title="worldName"
                            item-value="id"
                            :items="consoleForm.worlds"
                          />
                        </v-col>
                      </v-row>
                      <v-row>
                        <v-col>
                          <md-preview
                            v-if="quickCmd"
                            :model-value="'```lua ::open'+'\n'+quickCmd"
                            :theme="editorTheme"
                            :language="editorLanguage"
                            preview-theme="github"
                            class="mdp"
                          />
                        </v-col>
                      </v-row>
                    </v-card-text>
                    <v-card-actions class="ma-4">
                      <v-spacer />
                      <v-btn
                        variant="elevated"
                        color="x"
                        :text="t('dashboard.card3.quickCmd.cancel')"
                        class="px-4 mr-2"
                        @click="quickCmdDialog=false"
                      />
                      <v-btn
                        variant="elevated"
                        :text="t('dashboard.card3.quickCmd.exec')"
                        :disabled="quickCmd===''||quickCmdGameWorldId===''"
                        class="px-4"
                        @click="quickCmdExec"
                      />
                    </v-card-actions>
                  </v-card>
                </v-dialog>
                <v-btn
                  v-tooltip="t('dashboard.card3.check.tip')"
                  class="mr-4 mb-4"
                  :color="colors.teal.base"
                >
                  {{ t('dashboard.card3.check.title') }}
                  <v-dialog
                    activator="parent"
                    :width="mobile?'90%':'60%'"
                    @after-enter="checkLobby"
                  >
                    <!-- eslint-disable-next-line vue/no-unused-vars -->
                    <template #default="{ isActive }">
                      <v-card min-height="520">
                        <v-card-title>
                          {{ t('dashboard.card3.check.title') }}
                        </v-card-title>
                        <v-card-text>
                          <v-select
                            v-model="selectRegions"
                            multiple
                            chips
                            density="compact"
                            :label="t('dashboard.card3.check.region')"
                            class="mt-8"
                            item-title="label"
                            item-value="value"
                            :items="regions"
                            :disabled="checkLobbyLoading"
                            @update:menu="checkLobby"
                          />
                          <template v-if="checkLobbyLoading">
                            <result
                              :height="520-44"
                              type="info"
                              :title="t('dashboard.card3.check.result.loading.title')"
                              :sub-title="t('dashboard.card3.check.result.loading.subTitle')"
                            />
                          </template>
                          <template v-else>
                            <result
                              v-if="checkLobbyResult"
                              :height="520-44"
                              type="success"
                              :title="t('dashboard.card3.check.result.success.title')"
                              :sub-title="t('dashboard.card3.check.result.success.subTitle')"
                            />
                            <result
                              v-else
                              :height="520-44"
                              type="error"
                              :title="t('dashboard.card3.check.result.error.title')"
                              :sub-title="t('dashboard.card3.check.result.error.subTitle')"
                            />
                          </template>
                        </v-card-text>
                      </v-card>
                    </template>
                  </v-dialog>
                </v-btn>
              </v-row>
              <v-row>
                <v-chip
                  v-tooltip="t('dashboard.card3.rollback.tip')"
                  label
                  class="mr-4"
                >
                  {{ t('dashboard.card3.rollback.title') }}
                </v-chip>
                <v-btn
                  v-for="i in mobile?[1, 2, 3, 4]:[1, 2, 3, 4, 5, 6, 7, 8, 9]"
                  color="default"
                  size="x-small"
                  class="mr-4 mb-4"
                >
                  {{ i }}
                  <v-dialog
                    activator="parent"
                    max-width="500px"
                    persistent
                  >
                    <template #default="{ isActive }">
                      <v-card>
                        <v-card-title class="d-flex align-center">
                          <span>{{ t('dashboard.card3.rollback.title') }}</span>
                        </v-card-title>
                        <v-card-text>
                          <v-alert
                            :text="t('dashboard.card3.rollback.confirm.c1')+i+t('dashboard.card3.rollback.confirm.c2')"
                            type="info"
                            variant="tonal"
                          />
                        </v-card-text>
                        <v-card-actions class="pa-4">
                          <v-spacer />
                          <v-btn
                            variant="elevated"
                            color="default"
                            @click="isActive.value = false"
                          >
                            {{ t('global.confirm.cancel') }}
                          </v-btn>
                          <v-btn
                            variant="elevated"
                            :loading="confirmBoxVisible.rollback.loading"
                            @click="handleGameExec({type:'console',extra:`c_rollback(${i})`,worldID:baseInfo.worlds[0].id});isActive.value = false"
                          >
                            {{ t('global.confirm.confirm') }}
                          </v-btn>
                        </v-card-actions>
                      </v-card>
                    </template>
                  </v-dialog>
                </v-btn>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col
          cols="12"
          md="6"
        >
          <v-card min-height="295">
            <v-card-title>
              {{ t('dashboard.card4.title') }}
            </v-card-title>
            <v-card-text>
              <v-row class="mt-2">
                <v-col cols="12">
                  <v-text-field
                    v-model="announceMsg"
                    append-inner-icon="ri-send-ins-line"
                    class="w-100"
                    :label="t('dashboard.card4.announce')"
                    clearable
                    :placeholder="t('placeholders.dashboard.announce')"
                    @click:append-inner="handleGameExec({type:'announce',extra:announceMsg})"
                    @keyup.enter="handleGameExec({type:'announce',extra:announceMsg})"
                  />
                </v-col>
              </v-row>
              <v-row class="mt-2">
                <v-col cols="12">
                  <v-text-field
                    v-model="systemMsg"
                    append-inner-icon="ri-send-ins-line"
                    class="w-100"
                    :label="t('dashboard.card4.systemMsg')"
                    clearable
                    :placeholder="t('placeholders.dashboard.systemMsg')"
                    @click:append-inner="handleGameExec({type:'systemMsg',extra:systemMsg})"
                    @keyup.enter="handleGameExec({type:'systemMsg',extra:systemMsg})"
                  />
                </v-col>
              </v-row>
              <v-row class="my-2">
                <v-col
                  cols="12"
                  md="3"
                >
                  <v-select
                    v-model="consoleForm.selectedWorldID"
                    :label="t('dashboard.card4.world')"
                    class="mr-1"
                    item-title="worldName"
                    item-value="id"
                    :items="consoleForm.worlds"
                  />
                </v-col>
                <v-col
                  cols="12"
                  md="9"
                >
                  <v-text-field
                    v-model="consoleForm.cmd"
                    append-inner-icon="ri-send-ins-line"
                    :label="t('dashboard.card4.cmd')"
                    clearable
                    :disabled="consoleForm.selectedWorldID===undefined"
                    :placeholder="t('placeholders.dashboard.consoleCmd')"
                    @click:append-inner="handleGameExec({type:'console',extra:consoleForm.cmd,worldID:consoleForm.selectedWorldID})"
                    @keyup.enter="handleGameExec({type:'console',extra:consoleForm.cmd,worldID:consoleForm.selectedWorldID})"
                  />
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
      <v-row>
        <v-col cols="12">
          <v-card>
            <v-card-title>
              {{ t('dashboard.card5.title') }}
            </v-card-title>
            <v-card-text class="my-8">
              <v-row>
                <v-col cols="12">
                  <v-sheet
                    rounded
                    border
                  >
                    <v-data-table
                      :items="baseInfo.worlds"
                      :headers="worldHeaders"
                      hide-default-footer
                    >
                      <template #item.worldName="{ value }">
                        <v-chip
                          color="primary"
                          label
                        >
                          {{ value }}
                        </v-chip>
                      </template>
                      <template #item.isMaster="{ value }">
                        <v-chip
                          v-if="value"
                          color="success"
                          label
                        >
                          是
                        </v-chip>
                        <v-chip
                          v-else
                          label
                        >
                          否
                        </v-chip>
                      </template>
                      <template #item.cpu="{ item }">
                        <v-chip
                          label
                          color="info"
                        >
                          {{ item.performanceStatus.cpu.toFixed(2) }}%
                        </v-chip>
                      </template>
                      <template #item.mem="{ item }">
                        <v-chip
                          label
                          color="info"
                        >
                          {{ item.performanceStatus.mem.toFixed(2) }}% ({{ item.performanceStatus.memSize }} MB)
                        </v-chip>
                      </template>
                      <template #item.disk="{ item }">
                        <v-chip
                          label
                          color="info"
                        >
                          {{ formatBytes(item.performanceStatus.disk) }}
                        </v-chip>
                      </template>
                      <template #item.status="{ item }">
                        <v-switch
                          v-model="item.status"
                          :loading="worldStatusLoading"
                          color="success"
                          hide-details
                          @change="item.status?handleGameExec({type:'startup',worldID:item.id}):handleGameExec({type:'shutdown',worldID:item.id})"
                        />
                      </template>
                    </v-data-table>
                  </v-sheet>
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
    </template>
    <template v-else>
      <result
        type="info"
        :title="t('game.base.loading')"
        :height="calculateContainerSize()"
      />
    </template>
  </check>
</template>

<script setup>
import { debounce, findBannedModIDs, formatBytes, getEditorLang, parseModLua, truncateString } from "@/utils/tools.js"
import dashboardApi from "@/api/dashboard.js"
import useGlobalStore from "@store/global.js"
import { resolveTheme } from "@/utils/theme.js"
import colors from 'vuetify/lib/util/colors'
import { useDisplay } from "vuetify/framework"
import { useI18n } from "vue-i18n"
import { showSnackbar } from "@/utils/snackbar.js"
import useUserStore from "@store/user.js"
import modApi from "@/api/mod.js"
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/preview.css'

const windowHeight = ref(window.innerHeight)
const otherHeight = 150
const globalStore = useGlobalStore()
const userStore = useUserStore()
const { mobile } = useDisplay()
const { t } = useI18n()

const baseInfo = ref()

const card1Ref = ref()

const card1Width = ref(0)

const getBaseInfo = async () => {
  if (globalStore.room.id === 0) {
    return
  }

  const reqForm = {
    roomID: globalStore.room.id,
  }

  const response = await dashboardApi.info.base.get(reqForm)

  baseInfo.value = response.data
}

// modInOne 为 true 时取房间的 modData，否则取第一个世界的 modData
const modData = computed(() => {
  if (!baseInfo.value?.room) {
    return ''
  }

  return baseInfo.value.room.modInOne
    ? baseInfo.value.room.modData
    : baseInfo.value.worlds?.[0]?.modData
})

const modCount = computed(() => parseModLua(modData.value || '').length)

const bannedModIDs = ref([])

const bannedModHits = computed(() => findBannedModIDs(modData.value, bannedModIDs.value))

// 屏蔽名单对所有用户可读，用于在模组个数上提示已启用的屏蔽模组
const getBannedModIDs = async () => {
  try {
    const response = await modApi.banned.get()

    bannedModIDs.value = Array.isArray(response.data) ? response.data : []
  } catch {
    // 读取失败由 Axios 拦截器统一提示
  }
}

const sysInfo = ref()
const gradients = ['#f72047', '#ffd200', '#1feaea']

const cpuList = ref(Array(30).fill(0))
const memoryList = ref(Array(30).fill(0))

const getSysInfo = async () => {
  if (globalStore.room.id === 0) {
    return
  }
  const response = await dashboardApi.info.sys.get()
  if (!response.data) return

  const cpu = Number(response.data.cpu) || 0
  const memory = Number(response.data.memory) || 0

  sysInfo.value = {
    ...response.data,
    cpu,
    memory,
  }

  cpuList.value = [...cpuList.value.slice(1), cpu]
  memoryList.value = [...memoryList.value.slice(1), memory]
}

const confirmBoxVisible = ref({
  startup: {
    visible: false,
    loading: false,
  },
  shutdown: {
    visible: false,
    loading: false,
  },
  restart: {
    visible: false,
    loading: false,
  },
  clean: {
    visible: false,
    loading: false,
  },
  rollback: {
    visible: false,
    loading: false,
  },
})

const worldHeaders = [
  { title: t('dashboard.card5.worldName'), value: 'worldName' },
  { title: t('dashboard.card5.isMaster'), value: 'isMaster' },
  { title: 'CPU', value: 'cpu' },
  { title: t('dashboard.card5.mem'), value: 'mem' },
  { title: t('dashboard.card5.disk'), value: 'disk' },
  { title: t('dashboard.card5.status'), value: 'status', minWidth: 100 },
]

const worldStatusLoading = ref(false)

const handleGameExec = params => {
  const reqForm = {
    type: params.type,
    roomID: globalStore.room.id,
    worldID: params.worldID,
    extra: params.extra,
  }

  worldStatusLoading.value = true
  Object.keys(confirmBoxVisible.value).forEach(key => {
    confirmBoxVisible.value[key].loading = true
  })
  dashboardApi.exec.game.post(reqForm).then(response => {
    showSnackbar(response.message)
    Object.keys(confirmBoxVisible.value).forEach(key => {
      confirmBoxVisible.value[key].visible = false
    })
  }).finally(() => {
    Object.keys(confirmBoxVisible.value).forEach(key => {
      confirmBoxVisible.value[key].loading = false
    })
    worldStatusLoading.value = false
    getBaseInfo()
  })
}

const announceMsg = ref('')
const systemMsg = ref('')

const consoleForm = ref({
  worlds: [],
  selectedWorldID: undefined,
  cmd: '',
})

const updateTypeDialog = ref(false)
const updateType = ref('frontend')

const resetTypeDialog = ref(false)
const resetType = ref('reset-no-force')

const cleanWorldID = ref()

const modDialog = ref(false)
const modLoading = ref(false)
const modList = ref([])

const getEnabledMods = async () => {
  modLoading.value = true

  const reqForm = {
    roomID: globalStore.room.id,
    worldID: baseInfo.value.worlds[0].id,
  }

  const response = await modApi.setting.enabledMods.get(reqForm)

  modList.value = response.data
  modLoading.value = false
}

const headers = [
  { key: 'preview_url', title: t('game.mod.add.preview') },
  { key: 'name', title: t('game.mod.add.name') },
  { key: 'serverSize', title: t('game.mod.add.size') },
  { key: 'id', title: 'ID' },
]

const connectionCodeLoading = ref(false)
const connectionCode = ref('')

const getConnectionCode = () => {
  if (globalStore.room.id === 0) {
    return
  }
  connectionCodeLoading.value = true

  const reqForm = {
    roomID: globalStore.room.id,
  }

  dashboardApi.connectionCode.get(reqForm).then(response => {
    connectionCode.value = response.data
  }).finally(() => {
    connectionCodeLoading.value = false
  })
}

const customConnectionCodeDialog = ref(false)
const customConnectionCodeFormRef = ref()

const customConnectionCodeForm = ref({
  id: '',
  port: undefined,
})

const customConnectionCodeFormRules = ref({
  ip: [
    value => {
      if (!value) return t('dashboard.card1.item.custom.ip.required')
      
      return true
    },
  ],
  port: [
    value => {
      if (value) return true

      return t('dashboard.card1.item.custom.port.required')
    },
  ],
})

const updateConnectionCodeLoading = ref(false)

const handleUpdateConnectionCode = async () => {
  const { valid } = await customConnectionCodeFormRef.value.validate()
  if (!valid) return
  updateConnectionCodeLoading.value = true

  const reqForm ={
    roomID: globalStore.room.id,
    ip: customConnectionCodeForm.value.ip,
    port: customConnectionCodeForm.value.port,
  }

  const response = await dashboardApi.connectionCode.put(reqForm)

  updateConnectionCodeLoading.value = false
  customConnectionCodeDialog.value = false
  showSnackbar(response.message)
  getConnectionCode()
}

const handleClearConnectionCode = () => {
  updateConnectionCodeLoading.value = true

  const reqForm ={
    roomID: globalStore.room.id,
    ip: '',
    port: 0,
  }

  dashboardApi.connectionCode.put(reqForm).then(response => {
    customConnectionCodeDialog.value = false
    showSnackbar(response.message)
    getConnectionCode()
  }).finally(() => {
    updateConnectionCodeLoading.value = false
  })
}

const checkLobbyResult = ref(false)
const checkLobbyLoading = ref(false)

const regions = [
  {
    label: 'ap-southeast-1',
    value: 'ap-southeast-1',
  },
  {
    label: 'ap-east-1',
    value: 'ap-east-1',
  },
  {
    label: 'us-east-1',
    value: 'us-east-1',
  },
  {
    label: 'eu-central-1',
    value: 'eu-central-1',
  },
]

const selectRegions = ref(['ap-southeast-1', 'ap-east-1'])

const checkLobby = (isOpen=false) => {
  if (isOpen) return

  checkLobbyLoading.value = true

  const reqForm = {
    gameName: baseInfo.value.room.gameName,
    maxPlayer: baseInfo.value.room.maxPlayer,
    regions: selectRegions.value,
  }

  dashboardApi.check.lobby.post(reqForm).then(response => {
    checkLobbyResult.value = response.data
  }).finally(() => {
    checkLobbyLoading.value = false
  })
}

const quickCmdDialog = ref(false)
const editorTheme = computed(() => resolveTheme(globalStore.theme))
const quickCmdType = ref('player')
const quickCmdPlayerId = ref() // 玩家命令ID
const quickCmdUid = ref('')
const quickCmdWorldId = ref() // 游戏命令ID
const quickCmd = ref('')
const quickCmdGameWorldId = ref() // 需要执行命令的游戏世界ID

const quickCmdPlayerOptions = [
  {
    label: t('dashboard.card3.quickCmd.playerOptions.godmode'),
    value: 0,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.buildermode'),
    value: 1,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.invisiblemode'),
    value: 2,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.oneattacktokill'),
    value: 3,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.unlockalltech'),
    value: 4,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.movingspeed4'),
    value: 5,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.reselectcharacter'),
    value: 6,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.respawn'),
    value: 7,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.mapclear'),
    value: 8,
  },
  {
    label: t('dashboard.card3.quickCmd.playerOptions.kick'),
    value: 9,
  },
]

const quickCmdPlayerGenerate = () => {
  if (!(/^KU_/.test(quickCmdUid.value))) {
    showSnackbar(t('dashboard.card3.quickCmd.playerUidError'), 'error')
    quickCmdPlayerId.value = undefined
    quickCmd.value = ''
    
    return
  }

  if (quickCmdPlayerId.value === 0) {
    quickCmd.value = `UserToPlayer('${quickCmdUid.value}').components.health:SetInvincible(true)`
  }
  if (quickCmdPlayerId.value === 1) {
    quickCmd.value = `for k, v in pairs(AllPlayers) do if v.userid=='${quickCmdUid.value}' then AllPlayers[k].components.builder:GiveAllRecipes() end end`
  }
  if (quickCmdPlayerId.value === 2) {
    quickCmd.value = `UserToPlayer('${quickCmdUid.value}'):AddTag('debugnoattack')`
  }
  if (quickCmdPlayerId.value === 3) {
    quickCmd.value = `UserToPlayer('${quickCmdUid.value}').components.combat.CalcDamage = function() return 9999999999 * 9 end`
  }
  if (quickCmdPlayerId.value === 4) {
    quickCmd.value = `UserToPlayer('${quickCmdUid.value}').components.builder:UnlockRecipesForTech({SCIENCE = 1, MAGIC = 1, ANCIENT = 1, SHADOW = 1, CARTOGRAPHY = 1})`
  }
  if (quickCmdPlayerId.value === 5) {
    quickCmd.value = `UserToPlayer('${quickCmdUid.value}').components.locomotor:SetExternalSpeedMultiplier(UserToPlayer('${quickCmdUid.value}'), 'c_speedmult', 4)`
  }
  if (quickCmdPlayerId.value === 6) {
    quickCmd.value = `c_despawn(UserToPlayer('${quickCmdUid.value}'))`
  }
  if (quickCmdPlayerId.value === 7) {
    quickCmd.value = `for k, v in pairs(AllPlayers) do if v.userid=='${quickCmdUid.value}' then AllPlayers[k]:PushEvent('respawnfromghost') end end`
  }
  if (quickCmdPlayerId.value === 8) {
    quickCmd.value = `local p=UserToPlayer('${quickCmdUid.value}')if p then local s=2*TheWorld.Map:GetSize()for x=-s,s,32 do for z=-s,s,32 do p.player_classified.MapExplorer:RevealArea(x,0,z)end end end`
  }
  if (quickCmdPlayerId.value === 9) {
    quickCmd.value = `TheNet:Kick('${quickCmdUid.value}')`
  }
}

const quickCmdWorldOptions = [
  {
    label: t('dashboard.card3.quickCmd.worldOptions.rollback6days'),
    value: 0,
  },
  {
    label: t('dashboard.card3.quickCmd.worldOptions.skip1day'),
    value: 1,
  },
  {
    label: t('dashboard.card3.quickCmd.worldOptions.nextphase'),
    value: 2,
  },
  {
    label: t('dashboard.card3.quickCmd.worldOptions.save'),
    value: 3,
  },
  {
    label: t('dashboard.card3.quickCmd.worldOptions.startRain'),
    value: 4,
  },
  {
    label: t('dashboard.card3.quickCmd.worldOptions.stopRain'),
    value: 5,
  },
]

const quickCmdWorldGenerate = () => {
  if (quickCmdWorldId.value === 0) {
    quickCmd.value = `c_rollback(6)`
  }
  if (quickCmdWorldId.value === 1) {
    quickCmd.value = `c_skip(1)`
  }
  if (quickCmdWorldId.value === 2) {
    quickCmd.value = `TheWorld:PushEvent('ms_nextphase')`
  }
  if (quickCmdWorldId.value === 3) {
    quickCmd.value = `c_save()`
  }
  if (quickCmdWorldId.value === 4) {
    quickCmd.value = `TheWorld:PushEvent('ms_forceprecipitation')`
  }
  if (quickCmdWorldId.value === 5) {
    quickCmd.value = `TheWorld:PushEvent('ms_forceprecipitation', false)`
  }
}

const quickCmdExec = () => {
  quickCmdDialog.value = false

  handleGameExec({ type: 'console', extra: quickCmd.value, worldID: quickCmdGameWorldId.value.id })

  // quickCmdUid.value = ''
  quickCmd.value = ''
  quickCmdPlayerId.value = undefined
  quickCmdWorldId.value = undefined
}

const editorLanguage = computed(() => getEditorLang(globalStore.language))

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

let intervalBaseId = null
let intervalSysId = null

const startBaseRequests = () => {
  intervalBaseId = setInterval(() => {
    getBaseInfo()
  }, 10000)
}

const startSysRequests = () => {
  intervalSysId = setInterval(() => {
    getSysInfo()
  }, 2000)
}

const cancelBaseRequests = () => {
  if (intervalBaseId) {
    clearInterval(intervalBaseId)
    intervalBaseId = null
  }
}

const cancelSysRequests = () => {
  if (intervalSysId) {
    clearInterval(intervalSysId)
    intervalSysId = null
  }
}

const handleResize = debounce(() => {
  windowHeight.value = window.innerHeight
  if (card1Ref.value) {
    card1Width.value = card1Ref.value.$el.offsetWidth
  }
}, 200)

const calculateContainerSize = () => {
  // 64(navbar) + 37(tab header) + 20(card padding) + 16(card padding) = 137

  return Math.max(2, Math.floor(windowHeight.value - otherHeight))
}

// 房间控制按钮布局：实时测量卡片宽度与按钮宽度，
// 一行能放下 4 个就按 2 行 4 列排，放不下才退化成 4 行 2 列
const roomControlsRow1Ref = ref()
const roomControlsRow2Ref = ref()
const roomControlsFit4 = ref(true)
let roomControlsObserver = null

const getRoomControlRows = () => [
  roomControlsRow1Ref.value?.$el,
  roomControlsRow2Ref.value?.$el,
].filter(Boolean)

const measureRoomControls = () => {
  const rows = getRoomControlRows()
  if (!rows.length) {
    return
  }

  // v-row 带 -12px 负边距，其 border-box 宽度就是按钮可用的横向空间
  const availableWidth = rows[0].getBoundingClientRect().width
  if (!availableWidth) {
    return
  }

  // 两组按钮取最宽的那组决定统一布局，避免两组各自换行导致列不对齐
  let neededWidth = 0

  rows.forEach(row => {
    let rowWidth = 0
    row.querySelectorAll(':scope > .v-btn').forEach(btn => {
      const marginRight = parseFloat(getComputedStyle(btn).marginRight) || 0

      rowWidth += btn.getBoundingClientRect().width + marginRight
    })
    neededWidth = Math.max(neededWidth, rowWidth)
  })

  roomControlsFit4.value = neededWidth <= availableWidth + 0.5
}

const observeRoomControls = () => {
  roomControlsObserver?.disconnect()
  roomControlsObserver = new ResizeObserver(measureRoomControls)

  getRoomControlRows().forEach(row => {
    roomControlsObserver.observe(row)

    // 语言切换等会改变按钮文字宽度，按钮本身也要观察
    row.querySelectorAll(':scope > .v-btn').forEach(btn => roomControlsObserver.observe(btn))
  })

  measureRoomControls()
}

const dataGot = ref(false)

onMounted(async () => {
  await Promise.all([getBaseInfo(), getSysInfo(), getBannedModIDs()])
  dataGot.value = true
  getConnectionCode()
  consoleForm.value.worlds = baseInfo.value?.worlds || []
  quickCmdGameWorldId.value = consoleForm.value.worlds[0]
  handleResize()

  // 首次测量放在渲染完成后、绘制前，避免先闪一下 4 列布局
  await nextTick()
  observeRoomControls()

  // 添加事件监听
  window.addEventListener('resize', handleResize)
  startBaseRequests()
  startSysRequests()
})

onUnmounted(() => {
  cancelBaseRequests()
  cancelSysRequests()
  roomControlsObserver?.disconnect()
  roomControlsObserver = null
  window.removeEventListener('beforeunload', cancelBaseRequests)
  window.removeEventListener('beforeunload', cancelSysRequests)
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped>
/* 按钮保持自然宽度，避免被 flex 压缩后测量失真 */
.room-controls > .v-btn {
  flex: 0 0 auto;
}

/* 一行放不下 4 个按钮时：4 行 2 列，按钮在各自列内左对齐 */
.room-controls.room-controls--two-cols {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  justify-items: start;
}
</style>
