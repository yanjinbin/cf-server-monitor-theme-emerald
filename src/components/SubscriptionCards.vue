<script setup lang="ts">
import type { SubscriptionCardItem } from '@/stores/subscriptions'
import { Icon } from '@iconify/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { CardX } from '@/components/ui/card-x'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { useAppStore } from '@/stores/app'
import { useSubscriptionsStore } from '@/stores/subscriptions'
import { formatBytesSplit } from '@/utils/helper'

const props = withDefaults(defineProps<{
  variant?: 'card' | 'strip'
}>(), {
  variant: 'card',
})

const MS_PER_DAY = 24 * 60 * 60 * 1000

const appStore = useAppStore()
const subscriptionsStore = useSubscriptionsStore()
const { pickSurfaceClass } = useBackgroundSurface()

const nowMs = ref(Date.now())
let clockTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  clockTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 60_000)
})

onUnmounted(() => {
  if (clockTimer) {
    clearInterval(clockTimer)
    clockTimer = null
  }
})

const items = computed(() => subscriptionsStore.items)

function formatTraffic(bytes: number): string {
  const { value, unit } = formatBytesSplit(bytes, appStore.byteDecimals)
  return `${value} ${unit}`
}

function getRemainingPercent(item: SubscriptionCardItem): number {
  if (!item.total || item.total <= 0 || item.remaining === undefined)
    return 0
  return Math.max(0, Math.min(100, (item.remaining / item.total) * 100))
}

function getTrafficToneClass(percent: number): string {
  if (percent <= 10)
    return 'bg-red-500'
  if (percent <= 20)
    return 'bg-amber-500'
  return 'bg-emerald-500'
}

function getTrafficTextToneClass(percent: number): string {
  if (percent <= 10)
    return 'text-red-500'
  if (percent <= 20)
    return 'text-amber-500'
  return 'text-emerald-600 dark:text-emerald-400'
}

function getExpireInfo(item: SubscriptionCardItem): {
  days: number | null
  expired: boolean
  label: string
  badgeText: string
  badgeClass: string
  valueClass: string
} {
  if (!item.expiresAt) {
    return {
      days: null,
      expired: false,
      label: item.expiresLabel || '未设置到期时间',
      badgeText: '按期订阅',
      badgeClass: 'bg-muted text-muted-foreground',
      valueClass: 'text-foreground',
    }
  }

  const targetMs = Date.parse(item.expiresAt)
  if (!Number.isFinite(targetMs)) {
    return {
      days: null,
      expired: false,
      label: item.expiresLabel || item.expiresAt,
      badgeText: '按期订阅',
      badgeClass: 'bg-muted text-muted-foreground',
      valueClass: 'text-foreground',
    }
  }

  const diffMs = targetMs - nowMs.value
  const label = item.expiresLabel || new Date(targetMs).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  if (diffMs <= 0) {
    const overdueDays = Math.max(1, Math.floor(Math.abs(diffMs) / MS_PER_DAY))
    return {
      days: overdueDays,
      expired: true,
      label,
      badgeText: '已过期',
      badgeClass: 'bg-red-500/15 text-red-600 dark:text-red-400',
      valueClass: 'text-red-500',
    }
  }

  const remainingDays = Math.ceil(diffMs / MS_PER_DAY)
  if (remainingDays <= 7) {
    return {
      days: remainingDays,
      expired: false,
      label,
      badgeText: '即将到期',
      badgeClass: 'bg-red-500/15 text-red-600 dark:text-red-400',
      valueClass: 'text-red-500',
    }
  }
  if (remainingDays <= 30) {
    return {
      days: remainingDays,
      expired: false,
      label,
      badgeText: '临期提醒',
      badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      valueClass: 'text-amber-500',
    }
  }

  return {
    days: remainingDays,
    expired: false,
    label,
    badgeText: '按期订阅',
    badgeClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    valueClass: 'text-foreground',
  }
}

function formatUpdatedTime(iso?: string): string {
  if (!iso)
    return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return ''
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <CardX
    v-if="props.variant === 'card' && items.length > 0"
    hoverable
    class="subscription-card h-full w-full border-none shadow-[0_0_0_1px] shadow-transparent transition-all duration-200 rounded-md bg-background/60 hover:bg-background hover:shadow-emerald-600/10 hover:shadow-[0_0_20px,0_0_0_1px] hover:-translate-y-0.5 hover:z-1"
    :class="pickSurfaceClass('', 'backdrop-blur-sm')"
    content-class="flex-1 flex flex-col justify-between gap-2.5"
  >
    <template #header>
      <div class="flex min-w-0 items-center gap-2">
        <Icon icon="tabler:plane-tilt" :width="16" :height="16" class="shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div class="min-w-0 flex-1 truncate text-md font-bold">
          机场订阅
        </div>
        <span class="shrink-0 text-xs font-normal text-muted-foreground">
          {{ items.length }}
        </span>
      </div>
    </template>

    <template #header-extra>
      <button
        type="button"
        class="inline-flex size-6 items-center justify-center rounded border border-muted-foreground/15 bg-slate-500/5 text-muted-foreground transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-600 disabled:opacity-50 dark:hover:text-emerald-400"
        :disabled="subscriptionsStore.loading"
        title="刷新订阅流量"
        aria-label="刷新订阅流量"
        @click="subscriptionsStore.loadLiveSubscriptions()"
      >
        <Icon
          icon="tabler:refresh"
          :width="13"
          :height="13"
          :class="subscriptionsStore.loading && 'animate-spin'"
        />
      </button>
    </template>

    <template #default>
      <div class="flex flex-1 flex-col justify-between divide-y divide-border/40">
        <div
          v-for="item in items"
          :key="item.id"
          class="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0"
        >
          <template v-if="item.type === 'traffic_pack'">
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-xs font-semibold text-foreground">{{ item.name }}</span>
                <span class="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Icon icon="tabler:infinity" :width="10" :height="10" />
                  <span>永久</span>
                </span>
              </div>
              <div
                v-if="item.liveOk && item.total && item.remaining !== undefined"
                class="shrink-0 text-xs tabular-nums"
              >
                <span class="text-[11px] text-muted-foreground mr-1">剩余</span>
                <span class="font-bold" :class="getTrafficTextToneClass(getRemainingPercent(item))">
                  {{ formatTraffic(item.remaining) }}
                </span>
                <span class="text-[11px] text-muted-foreground">
                  / {{ formatTraffic(item.total) }}
                </span>
              </div>
              <span
                v-else-if="!item.liveLoaded || subscriptionsStore.loading"
                class="h-3.5 w-20 animate-pulse rounded bg-muted/70"
              />
              <span v-else class="text-[11px] text-muted-foreground">
                {{ item.error ? '获取失败' : '未配置' }}
              </span>
            </div>

            <template v-if="item.liveOk && item.total && item.remaining !== undefined">
              <div class="h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="getTrafficToneClass(getRemainingPercent(item))"
                  :style="{ width: `${getRemainingPercent(item)}%` }"
                />
              </div>
              <div class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>剩余 {{ getRemainingPercent(item).toFixed(1) }}%</span>
                <span>
                  已用 {{ formatTraffic(item.used ?? 0) }}
                  <template v-if="formatUpdatedTime(item.updatedAt)">
                    · {{ formatUpdatedTime(item.updatedAt) }}
                  </template>
                </span>
              </div>
            </template>
          </template>

          <template v-else>
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-xs font-semibold text-foreground">{{ item.name }}</span>
                <span
                  v-if="item.plan"
                  class="shrink-0 rounded-sm bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                >
                  {{ item.plan }}
                </span>
              </div>
              <div class="shrink-0 text-xs tabular-nums">
                <template v-if="getExpireInfo(item).days !== null">
                  <span class="text-[11px] text-muted-foreground mr-1">
                    {{ getExpireInfo(item).expired ? '已过期' : '剩余' }}
                  </span>
                  <span class="font-bold" :class="getExpireInfo(item).valueClass">
                    {{ getExpireInfo(item).days }}
                  </span>
                  <span class="text-[11px] text-muted-foreground ml-0.5">天</span>
                </template>
                <span v-else class="text-muted-foreground">--</span>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
              <div class="flex min-w-0 items-center gap-1">
                <Icon icon="tabler:calendar-event" :width="11" :height="11" class="shrink-0 opacity-70" />
                <span class="truncate">到期 {{ getExpireInfo(item).label }}</span>
              </div>
              <span
                v-if="item.quota"
                class="shrink-0 rounded-sm bg-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80"
              >
                {{ item.quota }}
              </span>
            </div>
          </template>
        </div>
      </div>
    </template>
  </CardX>

  <section v-else-if="props.variant === 'strip' && items.length > 0" class="subscriptions pointer-events-auto flex flex-col gap-2.5">
    <div class="flex items-center justify-between gap-2 px-0.5">
      <div class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon icon="tabler:plane-tilt" :width="14" :height="14" class="text-emerald-600 dark:text-emerald-400" />
        <span>机场订阅</span>
        <span class="text-[11px] opacity-70">({{ items.length }})</span>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground disabled:opacity-50"
        :disabled="subscriptionsStore.loading"
        title="刷新订阅流量"
        @click="subscriptionsStore.loadLiveSubscriptions()"
      >
        <Icon
          icon="tabler:refresh"
          :width="12"
          :height="12"
          :class="subscriptionsStore.loading && 'animate-spin'"
        />
        <span>刷新</span>
      </button>
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <CardX
        v-for="item in items"
        :key="item.id"
        hoverable
        class="group border-none rounded-md transition-all"
        :class="pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background/80 backdrop-blur-xs')"
        content-class="!p-3.5"
      >
        <div class="flex h-full flex-col justify-between gap-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-sm font-semibold text-foreground">{{ item.name }}</span>
                <span
                  v-if="item.plan"
                  class="shrink-0 rounded-sm bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                >
                  {{ item.plan }}
                </span>
              </div>
            </div>

            <span
              v-if="item.type === 'traffic_pack'"
              class="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
            >
              <Icon icon="tabler:infinity" :width="11" :height="11" />
              <span>永久有效</span>
            </span>
            <span
              v-else
              class="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium"
              :class="getExpireInfo(item).badgeClass"
            >
              {{ getExpireInfo(item).badgeText }}
            </span>
          </div>

          <template v-if="item.type === 'traffic_pack'">
            <template v-if="item.liveOk && item.total && item.remaining !== undefined">
              <div class="flex items-baseline gap-1.5 tabular-nums">
                <span class="text-xs text-muted-foreground">剩余</span>
                <span
                  class="text-xl font-bold leading-none tracking-tight"
                  :class="getTrafficTextToneClass(getRemainingPercent(item))"
                >
                  {{ formatBytesSplit(item.remaining, appStore.byteDecimals).value }}
                </span>
                <span class="text-xs font-medium text-muted-foreground">
                  {{ formatBytesSplit(item.remaining, appStore.byteDecimals).unit }}
                  / {{ formatTraffic(item.total) }}
                </span>
              </div>

              <div class="flex flex-col gap-1">
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="getTrafficToneClass(getRemainingPercent(item))"
                    :style="{ width: `${getRemainingPercent(item)}%` }"
                  />
                </div>
                <div class="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>剩余 {{ getRemainingPercent(item).toFixed(1) }}%</span>
                  <span>
                    已用 {{ formatTraffic(item.used ?? 0) }}
                    <template v-if="formatUpdatedTime(item.updatedAt)">
                      · {{ formatUpdatedTime(item.updatedAt) }}
                    </template>
                  </span>
                </div>
              </div>
            </template>

            <div v-else-if="!item.liveLoaded || subscriptionsStore.loading" class="flex flex-col gap-1.5 py-1">
              <div class="h-5 w-28 animate-pulse rounded bg-muted/70" />
              <div class="h-1.5 w-full animate-pulse rounded-full bg-muted/50" />
            </div>

            <div v-else class="flex flex-col gap-1 py-0.5 text-xs text-muted-foreground">
              <span>{{ item.error ? '流量获取失败' : '等待后端配置订阅密钥' }}</span>
              <span class="text-[11px] opacity-75">{{ item.note || '永久流量包' }}</span>
            </div>
          </template>

          <template v-else>
            <div class="flex items-baseline gap-1.5 tabular-nums">
              <template v-if="getExpireInfo(item).days !== null">
                <span class="text-xs text-muted-foreground">
                  {{ getExpireInfo(item).expired ? '已过期' : '剩余' }}
                </span>
                <span
                  class="text-xl font-bold leading-none tracking-tight"
                  :class="getExpireInfo(item).valueClass"
                >
                  {{ getExpireInfo(item).days }}
                </span>
                <span class="text-xs font-medium text-muted-foreground">天</span>
              </template>
              <span v-else class="text-sm font-medium text-muted-foreground">--</span>
            </div>

            <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
              <div class="flex min-w-0 items-center gap-1">
                <Icon icon="tabler:calendar-event" :width="12" :height="12" class="shrink-0 opacity-70" />
                <span class="truncate">到期 {{ getExpireInfo(item).label }}</span>
              </div>
              <span
                v-if="item.quota"
                class="shrink-0 rounded-sm bg-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80"
              >
                {{ item.quota }}
              </span>
            </div>
          </template>
        </div>
      </CardX>
    </div>
  </section>
</template>
