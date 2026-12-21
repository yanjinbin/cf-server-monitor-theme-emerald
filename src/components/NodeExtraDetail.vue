<script setup lang="ts">
import type { ExtraBadge, NodeExtraData, SpeedTestFamily, UnlockItem } from '@/types/nodeExtra'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { Badge } from '@/components/ui/badge'
import { CardX } from '@/components/ui/card-x'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { findCuratedUnlockSpec } from '@/utils/unlockIcons'

const props = defineProps<{
  extra: NodeExtraData
}>()

const { pickSurfaceClass } = useBackgroundSurface()

const surfaceClass = computed(() =>
  pickSurfaceClass('bg-background/60 hover:bg-background', 'bg-background/50 hover:bg-background backdrop-blur-xs'),
)

const availableIpStacks = computed<Array<'v4' | 'v6'>>(() => {
  const stacks: Array<'v4' | 'v6'> = []
  if (props.extra.ipQuality?.v4)
    stacks.push('v4')
  if (props.extra.ipQuality?.v6)
    stacks.push('v6')
  return stacks
})

const selectedIpStack = ref<'v4' | 'v6'>('v4')
watch(availableIpStacks, (stacks) => {
  if (stacks.length && !stacks.includes(selectedIpStack.value))
    selectedIpStack.value = stacks[0]!
}, { immediate: true })

const currentIpQuality = computed(() => props.extra.ipQuality?.[selectedIpStack.value])

const speedGroups = computed(() => props.extra.speedTests ?? [])
const availableSpeedFamilies = computed<SpeedTestFamily[]>(() => {
  const order: SpeedTestFamily[] = ['international', 'v4', 'v6']
  return order.filter(family => speedGroups.value.some(group => group.family === family))
})

const selectedSpeedFamily = ref<SpeedTestFamily>('international')
const selectedSpeedGroupId = ref<string>('')

watch(availableSpeedFamilies, (families) => {
  if (families.length && !families.includes(selectedSpeedFamily.value))
    selectedSpeedFamily.value = families[0]!
}, { immediate: true })

const familySpeedGroups = computed(() =>
  speedGroups.value.filter(group => group.family === selectedSpeedFamily.value),
)

watch(familySpeedGroups, (groups) => {
  if (groups.length && !groups.some(group => group.id === selectedSpeedGroupId.value))
    selectedSpeedGroupId.value = groups[0]!.id
}, { immediate: true })

const currentSpeedGroup = computed(() =>
  familySpeedGroups.value.find(group => group.id === selectedSpeedGroupId.value) ?? familySpeedGroups.value[0],
)

const reportItems = computed(() => {
  const links = props.extra.reports
  if (!links)
    return []
  const entries: Array<{ label: string, url?: string, icon: string }> = [
    { label: '完整报告', url: links.fullReport, icon: 'tabler:file-analytics' },
    { label: links.ipQualityV6 ? 'IP v4' : 'IPQuality', url: links.ipQuality, icon: 'tabler:shield-check' },
    { label: 'IP v6', url: links.ipQualityV6, icon: 'tabler:shield-check' },
    { label: 'Net v4', url: links.netQualityV4, icon: 'tabler:network' },
    { label: 'Net v6', url: links.netQualityV6, icon: 'tabler:network' },
    { label: 'TcpQuality', url: links.tcpQuality, icon: 'tabler:activity-heartbeat' },
    { label: 'Hardware', url: links.hardwareQuality, icon: 'tabler:cpu' },
    { label: 'GB5', url: links.geekbench5, icon: 'tabler:gauge' },
  ]
  return entries.filter((item): item is { label: string, url: string, icon: string } => Boolean(item.url))
})

function badgeToneClass(tone?: ExtraBadge['tone']): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
    case 'blue':
      return 'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/25'
    case 'amber':
      return 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25'
    case 'red':
      return 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25'
    case 'purple':
      return 'bg-purple-500/12 text-purple-600 dark:text-purple-400 border-purple-500/25'
    default:
      return 'bg-slate-500/10 text-muted-foreground border-muted-foreground/20'
  }
}

function unlockStatusMeta(item: UnlockItem): { text: string, cls: string } {
  switch (item.status) {
    case 'unlocked':
      return { text: '✓', cls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25' }
    case 'restricted':
      return { text: '限', cls: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25' }
    case 'blocked':
      return { text: '✕', cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25' }
    default:
      return { text: '?', cls: 'bg-slate-500/10 text-muted-foreground border-muted-foreground/20' }
  }
}

function speedFamilyLabel(family: SpeedTestFamily): string {
  if (family === 'international')
    return '国际'
  return family === 'v6' ? 'IPv6' : 'IPv4'
}

function latencyToneClass(ms?: number | null): string {
  if (ms === null || ms === undefined)
    return 'text-muted-foreground'
  if (ms <= 80)
    return 'text-emerald-600 dark:text-emerald-400'
  if (ms <= 200)
    return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function speedToneClass(mbps?: number | null): string {
  if (mbps === null || mbps === undefined)
    return 'text-muted-foreground'
  if (mbps >= 100)
    return 'text-emerald-600 dark:text-emerald-400 font-semibold'
  if (mbps >= 20)
    return 'text-blue-600 dark:text-blue-400 font-medium'
  if (mbps >= 5)
    return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}
</script>

<template>
  <div class="px-4 space-y-3">
    <!-- 顶部横向单条：体检摘要 + 徽章 + 原报告直达 -->
    <CardX
      v-if="props.extra.summary || reportItems.length > 0"
      size="small"
      class="border-none transition-all rounded-md"
      :class="surfaceClass"
      content-class="!py-2.5 !px-3.5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="text-xs font-semibold text-foreground shrink-0">质量体检</span>
          <Badge
            v-for="(badge, index) in props.extra.badges"
            :key="index"
            variant="outline"
            class="!text-[10.5px] rounded px-1.5 py-0"
            :class="badgeToneClass(badge.tone)"
          >
            {{ badge.label }}
          </Badge>
          <span v-if="props.extra.updatedAt" class="text-[11px] text-muted-foreground">
            {{ props.extra.updatedAt }}
          </span>
        </div>

        <div v-if="reportItems.length" class="flex flex-wrap items-center gap-1.5">
          <a
            v-for="item in reportItems"
            :key="item.label"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 rounded border border-muted-foreground/15 bg-slate-500/5 px-2 py-0.5 text-[11px] text-foreground/85 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
          >
            <Icon :icon="item.icon" :width="12" :height="12" />
            <span>{{ item.label }}</span>
          </a>
        </div>
      </div>
    </CardX>

    <!-- 四维信息横向 4 列并排铺开，无需往下滚动、无内部滚动条 -->
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      <!-- 1. IP 质量与流媒体解锁 -->
      <CardX
        v-if="currentIpQuality"
        title="IP 与解锁"
        size="small"
        class="h-full border-none transition-all rounded-md"
        :class="surfaceClass"
        content-class="!p-3"
      >
        <template v-if="availableIpStacks.length > 1" #header-extra>
          <div class="inline-flex rounded bg-slate-500/10 p-0.5 text-[10.5px]">
            <button
              v-for="stack in availableIpStacks"
              :key="stack"
              type="button"
              class="rounded px-1.5 py-0 font-medium transition-colors"
              :class="selectedIpStack === stack ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
              @click="selectedIpStack = stack"
            >
              {{ stack.toUpperCase() }}
            </button>
          </div>
        </template>

        <div class="space-y-2 text-[11.5px]">
          <div class="grid grid-cols-2 gap-1.5">
            <div v-if="currentIpQuality.ipType" class="rounded bg-slate-500/5 px-2 py-1">
              <span class="text-[10px] text-muted-foreground block">类型</span>
              <span class="font-medium text-emerald-600 dark:text-emerald-400">{{ currentIpQuality.ipType }}</span>
            </div>
            <div v-if="currentIpQuality.riskLevel" class="rounded bg-slate-500/5 px-2 py-1">
              <span class="text-[10px] text-muted-foreground block">风控</span>
              <span class="font-medium">{{ currentIpQuality.riskLevel }}</span>
            </div>
            <div v-if="currentIpQuality.asn || currentIpQuality.org" class="col-span-2 rounded bg-slate-500/5 px-2 py-1 truncate" :title="`${currentIpQuality.asn || ''} ${currentIpQuality.org || ''}`">
              <span class="text-[10px] text-muted-foreground mr-1.5">ASN</span>
              <span class="font-mono">{{ [currentIpQuality.asn, currentIpQuality.org].filter(Boolean).join(' · ') }}</span>
            </div>
            <div v-if="currentIpQuality.riskScore" class="col-span-2 rounded bg-slate-500/5 px-2 py-1 text-[10.5px] text-muted-foreground truncate" :title="currentIpQuality.riskScore">
              {{ currentIpQuality.riskScore }}
            </div>
            <div v-if="currentIpQuality.blacklist" class="col-span-2 rounded bg-slate-500/5 px-2 py-1 text-[10.5px] text-muted-foreground truncate" :title="currentIpQuality.blacklist">
              黑名单：{{ currentIpQuality.blacklist }}
            </div>
          </div>

          <div v-if="currentIpQuality.unlocks?.length" class="flex flex-wrap gap-1 pt-0.5">
            <div
              v-for="item in currentIpQuality.unlocks"
              :key="item.service"
              class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px]"
              :class="unlockStatusMeta(item).cls"
              :title="`${item.service}${item.region ? ` [${item.region}]` : ''}${item.method ? ` · ${item.method}` : ''}`"
            >
              <Icon
                v-if="findCuratedUnlockSpec(item.service)"
                :icon="findCuratedUnlockSpec(item.service)!.icon"
                :width="findCuratedUnlockSpec(item.service)!.width"
                :height="findCuratedUnlockSpec(item.service)!.height"
                :class="findCuratedUnlockSpec(item.service)!.iconClass"
              />
              <span class="font-medium">{{ item.service }}</span>
              <span v-if="item.region" class="font-mono opacity-80">{{ item.region }}</span>
              <span v-if="item.method" class="opacity-75">{{ item.method }}</span>
              <span v-else>{{ unlockStatusMeta(item).text }}</span>
            </div>
          </div>
        </div>
      </CardX>

      <!-- 2. 双栈回程与 BGP 上游 -->
      <CardX
        v-if="props.extra.routes || props.extra.bgp"
        title="回程与 BGP"
        size="small"
        class="h-full border-none transition-all rounded-md"
        :class="surfaceClass"
        content-class="!p-3"
      >
        <div class="space-y-2 text-[11.5px]">
          <div v-for="family in (['v4', 'v6'] as const)" :key="family">
            <template v-if="props.extra.routes?.[family]?.length">
              <div class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {{ family.toUpperCase() }} 三网回程
              </div>
              <div class="space-y-1">
                <div
                  v-for="route in props.extra.routes[family]"
                  :key="`${family}-${route.carrier}`"
                  class="flex items-center justify-between gap-1.5 rounded bg-slate-500/5 px-2 py-1"
                  :title="route.note || route.returnRoute"
                >
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="font-medium shrink-0">{{ route.label || route.carrier.toUpperCase() }}</span>
                    <span class="font-mono text-[10.5px] text-foreground/85 truncate">{{ route.returnRoute || '-' }}</span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px]">
                    <span v-if="route.latencyMs != null" :class="latencyToneClass(route.latencyMs)">{{ route.latencyMs }}ms</span>
                    <span v-if="route.lossPercent != null" class="text-muted-foreground">{{ route.lossPercent }}%</span>
                  </div>
                </div>
              </div>
            </template>
          </div>

          <div v-if="props.extra.bgp?.carrierNote" class="rounded bg-slate-500/5 px-2 py-1.5 text-[10.5px] text-muted-foreground leading-snug">
            {{ props.extra.bgp.carrierNote }}
          </div>
        </div>
      </CardX>

      <!-- 3. 单线程测速 -->
      <CardX
        v-if="currentSpeedGroup"
        title="单线程测速"
        size="small"
        class="h-full border-none transition-all rounded-md"
        :class="surfaceClass"
        content-class="!p-3"
      >
        <template #header-extra>
          <div class="inline-flex rounded bg-slate-500/10 p-0.5 text-[10.5px]">
            <button
              v-for="family in availableSpeedFamilies"
              :key="family"
              type="button"
              class="rounded px-1.5 py-0 font-medium transition-colors"
              :class="selectedSpeedFamily === family ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
              @click="selectedSpeedFamily = family"
            >
              {{ speedFamilyLabel(family) }}
            </button>
          </div>
        </template>

        <div class="space-y-2 text-[11.5px]">
          <div v-if="familySpeedGroups.length > 1" class="flex flex-wrap gap-1">
            <button
              v-for="group in familySpeedGroups"
              :key="group.id"
              type="button"
              class="rounded border px-1.5 py-0 text-[10.5px] transition-colors"
              :class="currentSpeedGroup.id === group.id
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium'
                : 'border-muted-foreground/15 text-muted-foreground hover:text-foreground'"
              @click="selectedSpeedGroupId = group.id"
            >
              {{ group.regionLabel }}
            </button>
          </div>

          <div class="space-y-1.5">
            <div
              v-for="row in currentSpeedGroup.rows"
              :key="row.label"
              class="rounded bg-slate-500/5 px-2 py-1.5"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium">{{ row.label }}</span>
                <span v-if="row.failed" class="font-mono text-red-600 dark:text-red-400">failed</span>
                <div v-else class="flex items-center gap-2 font-mono text-[11px]">
                  <span :class="speedToneClass(row.downMbps)">↓ {{ row.downMbps != null ? `${row.downMbps.toFixed(1)}M` : '-' }}</span>
                  <span :class="speedToneClass(row.upMbps)">↑ {{ row.upMbps != null ? `${row.upMbps.toFixed(1)}M` : '-' }}</span>
                </div>
              </div>
              <div v-if="!row.failed" class="mt-0.5 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                <span>重传 {{ row.retransmitPercent != null ? `${row.retransmitPercent}%` : '-' }}</span>
                <span :class="latencyToneClass(row.downLatencyMs)">
                  延迟 {{ row.downLatencyMs != null ? `${row.downLatencyMs}ms` : '-' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </CardX>

      <!-- 4. 硬件基准 -->
      <CardX
        v-if="props.extra.hardware"
        title="硬件跑分"
        size="small"
        class="h-full border-none transition-all rounded-md"
        :class="surfaceClass"
        content-class="!p-3"
      >
        <template v-if="props.extra.hardware.hqRank" #header-extra>
          <Badge variant="outline" class="!text-[10.5px] rounded px-1.5 py-0 bg-purple-500/12 text-purple-600 dark:text-purple-400 border-purple-500/25">
            HQ {{ props.extra.hardware.hqScore }} · {{ props.extra.hardware.hqRank }}
          </Badge>
        </template>

        <div class="space-y-2 text-[11.5px]">
          <div class="grid grid-cols-2 gap-1.5">
            <div v-if="props.extra.hardware.sysbenchCpu != null" class="rounded bg-slate-500/5 px-2 py-1">
              <span class="text-[10px] text-muted-foreground block">Sysbench CPU</span>
              <span class="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{{ props.extra.hardware.sysbenchCpu }}</span>
            </div>
            <div v-if="props.extra.hardware.gb5Single != null" class="rounded bg-slate-500/5 px-2 py-1">
              <span class="text-[10px] text-muted-foreground block">Geekbench 5</span>
              <span class="font-mono font-semibold">{{ props.extra.hardware.gb5Single }} / {{ props.extra.hardware.gb5Multi ?? '-' }}</span>
            </div>
            <div v-if="props.extra.hardware.memReadMBs != null" class="col-span-2 rounded bg-slate-500/5 px-2 py-1 flex items-center justify-between gap-2">
              <span class="text-[10px] text-muted-foreground">内存读 / 写</span>
              <span class="font-mono">
                {{ (props.extra.hardware.memReadMBs / 1024).toFixed(1) }} / {{ props.extra.hardware.memWriteMBs ? (props.extra.hardware.memWriteMBs / 1024).toFixed(1) : '-' }} GB/s
                <template v-if="props.extra.hardware.memLatencyNs"> · {{ props.extra.hardware.memLatencyNs }}ns</template>
              </span>
            </div>
          </div>

          <div v-if="props.extra.hardware.fio" class="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
            <div class="rounded bg-slate-500/5 px-2 py-1">
              <span class="font-sans text-[10px] text-muted-foreground block">RND4K Q1 读/写</span>
              <span>{{ props.extra.hardware.fio.rnd4kQ1Read?.split(' ')[0] || '-' }} / {{ props.extra.hardware.fio.rnd4kQ1Write?.split(' ')[0] || '-' }} MB/s</span>
            </div>
            <div class="rounded bg-slate-500/5 px-2 py-1">
              <span class="font-sans text-[10px] text-muted-foreground block">SEQ1M Q8 读/写</span>
              <span class="text-emerald-600 dark:text-emerald-400">{{ props.extra.hardware.fio.seq1mQ8Read?.split(' ')[0] || '-' }} / {{ props.extra.hardware.fio.seq1mQ8Write?.split(' ')[0] || '-' }} MB/s</span>
            </div>
          </div>

          <div v-if="props.extra.hardware.memOvercommit" class="rounded bg-slate-500/5 px-2 py-1 text-[10.5px] text-muted-foreground">
            {{ props.extra.hardware.memOvercommit }}
          </div>
        </div>
      </CardX>
    </div>
  </div>
</template>
