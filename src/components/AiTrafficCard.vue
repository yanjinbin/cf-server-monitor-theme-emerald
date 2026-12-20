<script setup lang="ts">
import type { AiTrafficGroupItem, AiTrafficRange } from '@/utils/api'
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import { CardX } from '@/components/ui/card-x'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useAiTrafficStore } from '@/stores/aiTraffic'
import { useAppStore } from '@/stores/app'
import { formatBytesSplit } from '@/utils/helper'

const props = withDefaults(defineProps<{
  variant?: 'card' | 'strip'
}>(), {
  variant: 'card',
})

const RANGE_OPTIONS: ReadonlyArray<{ value: AiTrafficRange, label: string }> = [
  { value: 'day', label: '天' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'all', label: '总计' },
]

const appStore = useAppStore()
const aiTrafficStore = useAiTrafficStore()
const { pickSurfaceClass } = useBackgroundSurface()

const expandedGroup = ref<string | null>(null)

const summary = computed(() => aiTrafficStore.summary)
const groups = computed(() => summary.value?.groups ?? [])

function formatTraffic(bytes: number): string {
  const { value, unit } = formatBytesSplit(bytes, appStore.byteDecimals)
  return `${value} ${unit}`
}

function formatUploadPercent(ratio: number): string {
  return `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`
}

function getUploadBarWidth(group: AiTrafficGroupItem): string {
  if (group.total <= 0)
    return '0%'
  return `${Math.max(0, Math.min(100, group.uploadRatio * 100))}%`
}

function getDownloadBarWidth(group: AiTrafficGroupItem): string {
  if (group.total <= 0)
    return '0%'
  return `${Math.max(0, Math.min(100, (1 - group.uploadRatio) * 100))}%`
}

function toggleGroup(name: string): void {
  expandedGroup.value = expandedGroup.value === name ? null : name
}

function formatLastReported(tsMs: number | null | undefined): string {
  if (!tsMs)
    return '待上报'
  const date = new Date(tsMs)
  if (Number.isNaN(date.getTime()))
    return '待上报'
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <CardX
    v-if="props.variant === 'card' && summary && groups.length > 0"
    hoverable
    class="ai-traffic-card h-full w-full border-none shadow-[0_0_0_1px] shadow-transparent transition-all duration-200 rounded-md bg-background/60 hover:bg-background hover:shadow-emerald-600/10 hover:shadow-[0_0_20px,0_0_0_1px] hover:-translate-y-0.5 hover:z-1"
    :class="pickSurfaceClass('', 'backdrop-blur-sm')"
    content-class="flex-1 flex flex-col justify-between gap-2.5"
  >
    <template #header>
      <div class="flex min-w-0 items-center gap-2">
        <Icon icon="tabler:sparkles" :width="16" :height="16" class="shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div class="min-w-0 truncate text-md font-bold">
          AI 流量
        </div>
        <span
          class="inline-block size-2 shrink-0 rounded-full"
          :class="summary.online ? 'bg-emerald-500' : 'bg-muted-foreground/40'"
          :title="summary.online ? `R5C 采集在线 (${formatLastReported(summary.lastReportedAt)})` : `采集离线 (${formatLastReported(summary.lastReportedAt)})`"
        />
      </div>
    </template>

    <template #header-extra>
      <div class="flex items-center gap-1">
        <div class="inline-flex items-center rounded border border-muted-foreground/15 bg-slate-500/5 p-0.5">
          <button
            v-for="opt in RANGE_OPTIONS"
            :key="opt.value"
            type="button"
            class="rounded-xs px-1.5 py-0.5 text-[10px] font-medium leading-none transition-colors"
            :class="aiTrafficStore.range === opt.value
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'text-muted-foreground hover:text-foreground'"
            @click="aiTrafficStore.setRange(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
        <button
          type="button"
          class="inline-flex size-6 items-center justify-center rounded border border-muted-foreground/15 bg-slate-500/5 text-muted-foreground transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-600 disabled:opacity-50 dark:hover:text-emerald-400"
          :disabled="aiTrafficStore.loading"
          title="刷新 AI 流量统计"
          aria-label="刷新 AI 流量统计"
          @click="aiTrafficStore.loadAiTraffic(true)"
        >
          <Icon
            icon="tabler:refresh"
            :width="13"
            :height="13"
            :class="aiTrafficStore.loading && 'animate-spin'"
          />
        </button>
      </div>
    </template>

    <template #default>
      <div class="flex flex-1 flex-col justify-between gap-2.5">
        <div class="flex flex-col divide-y divide-border/40">
          <div
            v-for="group in groups"
            :key="group.name"
            class="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0"
          >
            <button
              type="button"
              class="flex w-full items-center justify-between gap-2 text-left transition-opacity"
              :class="group.topHosts.length > 0 ? 'cursor-pointer hover:opacity-85' : 'cursor-default'"
              @click="group.topHosts.length > 0 && toggleGroup(group.name)"
            >
              <div class="flex min-w-0 items-center gap-1">
                <span class="truncate text-xs font-semibold text-foreground">{{ group.name }}</span>
                <Icon
                  v-if="group.topHosts.length > 0"
                  :icon="expandedGroup === group.name ? 'tabler:chevron-up' : 'tabler:chevron-down'"
                  :width="12"
                  :height="12"
                  class="shrink-0 text-muted-foreground/70"
                />
              </div>
              <span class="shrink-0 text-xs font-bold tabular-nums text-foreground">
                {{ formatTraffic(group.total) }}
              </span>
            </button>

            <div class="flex h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                class="h-full bg-amber-500 transition-all duration-300"
                :style="{ width: getUploadBarWidth(group) }"
                title="上传占比"
              />
              <div
                class="h-full bg-emerald-500 transition-all duration-300"
                :style="{ width: getDownloadBarWidth(group) }"
                title="下载占比"
              />
            </div>

            <div class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
              <span class="text-amber-600/90 dark:text-amber-400/90">
                ↑ {{ formatTraffic(group.upload) }}
                <template v-if="group.total > 0">
                  ({{ formatUploadPercent(group.uploadRatio) }})
                </template>
              </span>
              <span class="text-emerald-600/90 dark:text-emerald-400/90">
                ↓ {{ formatTraffic(group.download) }}
              </span>
            </div>

            <div
              v-if="expandedGroup === group.name && group.topHosts.length > 0"
              class="mt-0.5 flex flex-col gap-1 rounded bg-muted/40 px-2 py-1.5 text-[10px] tabular-nums"
            >
              <div
                v-for="hostItem in group.topHosts"
                :key="hostItem.host"
                class="flex items-center justify-between gap-2"
              >
                <span class="min-w-0 truncate text-foreground/85" :title="hostItem.host">{{ hostItem.host }}</span>
                <span class="shrink-0 text-muted-foreground">
                  ↑{{ formatTraffic(hostItem.upload) }} · ↓{{ formatTraffic(hostItem.download) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between border-t border-border/40 pt-2 text-[11px] text-muted-foreground tabular-nums">
          <span>
            合计 <strong class="font-semibold text-foreground">{{ formatTraffic(summary.total.total) }}</strong>
            · ↑ {{ formatTraffic(summary.total.upload) }}
          </span>
          <span>{{ formatLastReported(summary.lastReportedAt) }}</span>
        </div>
      </div>
    </template>
  </CardX>

  <section v-else-if="props.variant === 'strip' && summary && groups.length > 0" class="ai-traffic pointer-events-auto flex flex-col gap-2.5">
    <div class="flex items-center justify-between gap-2 px-0.5">
      <div class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon icon="tabler:sparkles" :width="14" :height="14" class="text-emerald-600 dark:text-emerald-400" />
        <span>AI 流量</span>
        <span
          class="inline-block size-1.5 rounded-full"
          :class="summary.online ? 'bg-emerald-500' : 'bg-muted-foreground/40'"
        />
        <span class="text-[11px] opacity-75 tabular-nums">
          合计 {{ formatTraffic(summary.total.total) }} (↑ {{ formatTraffic(summary.total.upload) }})
        </span>
      </div>
      <div class="flex items-center gap-1.5">
        <div class="inline-flex items-center rounded border border-muted-foreground/15 bg-background/50 p-0.5">
          <button
            v-for="opt in RANGE_OPTIONS"
            :key="opt.value"
            type="button"
            class="rounded-xs px-1.5 py-0.5 text-[10px] font-medium leading-none transition-colors"
            :class="aiTrafficStore.range === opt.value
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'text-muted-foreground hover:text-foreground'"
            @click="aiTrafficStore.setRange(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground disabled:opacity-50"
          :disabled="aiTrafficStore.loading"
          title="刷新 AI 流量统计"
          @click="aiTrafficStore.loadAiTraffic(true)"
        >
          <Icon
            icon="tabler:refresh"
            :width="12"
            :height="12"
            :class="aiTrafficStore.loading && 'animate-spin'"
          />
          <span>刷新</span>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <CardX
        v-for="group in groups"
        :key="group.name"
        hoverable
        class="group border-none rounded-md transition-all"
        :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background/80 backdrop-blur-xs')"
        content-class="!p-3.5"
      >
        <div class="flex h-full flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate text-sm font-semibold text-foreground">{{ group.name }}</span>
            <span class="shrink-0 text-sm font-bold tabular-nums text-foreground">{{ formatTraffic(group.total) }}</span>
          </div>

          <div class="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              class="h-full bg-amber-500 transition-all duration-300"
              :style="{ width: getUploadBarWidth(group) }"
            />
            <div
              class="h-full bg-emerald-500 transition-all duration-300"
              :style="{ width: getDownloadBarWidth(group) }"
            />
          </div>

          <div class="flex items-center justify-between text-[11px] tabular-nums">
            <span class="text-amber-600/90 dark:text-amber-400/90">
              ↑ {{ formatTraffic(group.upload) }}
              <template v-if="group.total > 0">
                ({{ formatUploadPercent(group.uploadRatio) }})
              </template>
            </span>
            <span class="text-emerald-600/90 dark:text-emerald-400/90">
              ↓ {{ formatTraffic(group.download) }}
            </span>
          </div>

          <div
            v-if="group.topHosts.length > 0"
            class="flex flex-col gap-0.5 border-t border-border/40 pt-1.5 text-[10px] tabular-nums"
          >
            <div
              v-for="hostItem in group.topHosts.slice(0, 3)"
              :key="hostItem.host"
              class="flex items-center justify-between gap-2"
            >
              <span class="min-w-0 truncate text-muted-foreground" :title="hostItem.host">{{ hostItem.host }}</span>
              <span class="shrink-0 text-foreground/80">{{ formatTraffic(hostItem.total) }}</span>
            </div>
          </div>
        </div>
      </CardX>
    </div>
  </section>
</template>
