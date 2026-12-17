<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import type { ProxyInboundMode, ProxyOutboundStrategy, SpeedTestFamily } from '@/types/nodeExtra'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { Badge } from '@/components/ui/badge'
import { CardX } from '@/components/ui/card-x'
import { DataTooltip } from '@/components/ui/data-tooltip'
import { ProgressThin } from '@/components/ui/progress-thin'
import { useBackgroundSurface } from '@/composables/useBackgroundSurface'
import { buildTopPingNetworks, useNodePingDisplay } from '@/composables/useNodePingDisplay'
import { useAppStore } from '@/stores/app'
import { useNodeExtraStore } from '@/stores/nodeExtra'
import { useNodesStore } from '@/stores/nodes'
import { getApiAssetUrl } from '@/utils/api'
import { formatBytesPerSecondWithConfig, formatBytesWithConfig, formatDateTime, formatUptimeWithFormat, getStatus } from '@/utils/helper'
import { formatOfflineTime, getCustomTags, getPriceTags, getRemainingTimeTagClass, getTrafficLevel, getTrafficUsed, getTrafficUsedPercentage, hasRegion, showTrafficProgress } from '@/utils/nodeHelper'
import { getOSImage, getOSName } from '@/utils/osImageHelper'
import { getRegionCode, getRegionDisplayName } from '@/utils/regionHelper'
import { buildUnlockedServiceBadges } from '@/utils/unlockIcons'

const props = defineProps<{ node: NodeData }>()

const emit = defineEmits<{
  click: []
  pingClick: [node: NodeData]
}>()

const appStore = useAppStore()
const nodeExtraStore = useNodeExtraStore()
const nodesStore = useNodesStore()
const { pickSurfaceClass } = useBackgroundSurface()

const nodeExtra = computed(() => nodeExtraStore.getExtraForNode(props.node))
const isFlipped = ref(false)
const copiedIp = ref<string | null>(null)
const selectedSpeedFamily = ref<SpeedTestFamily>('international')
const selectedSpeedGroupId = ref<string>('')

const primaryIpQuality = computed(() =>
  nodeExtra.value?.ipQuality?.v4 ?? nodeExtra.value?.ipQuality?.v6,
)

function copyIp(ip: string) {
  const clean = ip.replace(/\s*\(.*\)$/, '').trim()
  if (!clean)
    return
  navigator.clipboard?.writeText(clean).catch(() => {})
  copiedIp.value = ip
  setTimeout(() => {
    if (copiedIp.value === ip)
      copiedIp.value = null
  }, 1500)
}

const availableSpeedFamilies = computed<SpeedTestFamily[]>(() => {
  const groups = nodeExtra.value?.speedTests ?? []
  const order: SpeedTestFamily[] = ['international', 'v4', 'v6']
  return order.filter(family => groups.some(group => group.family === family))
})

watch(availableSpeedFamilies, (families) => {
  if (families.length && !families.includes(selectedSpeedFamily.value))
    selectedSpeedFamily.value = families[0]!
}, { immediate: true })

const familySpeedGroups = computed(() =>
  (nodeExtra.value?.speedTests ?? []).filter(group => group.family === selectedSpeedFamily.value),
)

watch(familySpeedGroups, (groups) => {
  if (groups.length && !groups.some(group => group.id === selectedSpeedGroupId.value))
    selectedSpeedGroupId.value = groups[0]!.id
}, { immediate: true })

const currentSpeedGroup = computed(() =>
  familySpeedGroups.value.find(group => group.id === selectedSpeedGroupId.value) ?? familySpeedGroups.value[0],
)

const unlockedServices = computed(() =>
  buildUnlockedServiceBadges(nodeExtra.value?.ipQuality),
)

function toggleFlip() {
  isFlipped.value = !isFlipped.value
}

function speedFamilyLabel(family: SpeedTestFamily): string {
  if (family === 'international')
    return '国际'
  return family === 'v6' ? 'v6' : 'v4'
}

function routeLatencyClass(ms?: number | null): string {
  if (ms === null || ms === undefined)
    return 'text-muted-foreground'
  if (ms <= 80)
    return 'text-emerald-600 dark:text-emerald-400'
  if (ms <= 200)
    return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function speedValueClass(mbps?: number | null): string {
  if (mbps === null || mbps === undefined)
    return 'text-muted-foreground'
  if (mbps >= 100)
    return 'text-emerald-600 dark:text-emerald-400 font-semibold'
  if (mbps >= 20)
    return 'text-blue-600 dark:text-blue-400'
  if (mbps >= 5)
    return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

const formatBytes = (bytes: number) => formatBytesWithConfig(bytes, appStore.byteDecimals)
const formatBytesPerSecond = (bytes: number) => formatBytesPerSecondWithConfig(bytes, appStore.byteDecimals)
const formatUptime = (seconds: number) => formatUptimeWithFormat(seconds, 'hour')
const offlineTime = computed(() => formatOfflineTime(props.node))
const expiredDate = computed(() => formatDateTime(props.node.expired_at, 'YYYY-MM-DD'))

const cpuStatus = computed(() => getStatus(props.node.cpu ?? 0))
const memPercentage = computed(() => (props.node.ram ?? 0) / (props.node.mem_total || 1) * 100)
const memStatus = computed(() => getStatus(memPercentage.value))
const diskPercentage = computed(() => (props.node.disk ?? 0) / (props.node.disk_total || 1) * 100)
const diskStatus = computed(() => getStatus(diskPercentage.value))

const trafficUsedPercentage = computed(() => getTrafficUsedPercentage(props.node))
const trafficStatus = computed(() => getTrafficLevel(trafficUsedPercentage.value))
const trafficUsed = computed(() => getTrafficUsed(props.node))
// show_price 关闭时访客不可见价格，仅保留剩余时间（管理员不受影响）
const canViewPrice = computed(() => appStore.canViewPrice)
const priceTags = computed(() => getPriceTags(props.node, appStore.lang, canViewPrice.value))
const remainingTimeTagClass = computed(() => getRemainingTimeTagClass(props.node))
const customTags = computed(() => getCustomTags(props.node))

const {
  latencyRenderBars,
  lossRenderBars,
  latencyDisplay,
  lossDisplay,
  latencyPanelTooltip,
  lossPanelTooltip,
} = useNodePingDisplay(props.node.uuid)
const topPingNetworks = computed(() => buildTopPingNetworks(props.node.ping))

const PROXY_INBOUND_LABELS: Record<ProxyInboundMode, string> = {
  dual: '双栈 v4/v6',
  v4_only: '纯 IPv4',
  v6_only: '纯 IPv6',
}

const PROXY_OUTBOUND_LABELS: Record<ProxyOutboundStrategy, string> = {
  prefer_ipv4: 'IPv4 优先',
  ipv4_only: '仅 IPv4',
  prefer_ipv6: 'IPv6 优先',
  ipv6_only: '仅 IPv6',
}

function openPingDialog() {
  emit('pingClick', props.node)
}
</script>

<template>
  <CardX
    hoverable
    class="node-card h-full w-full cursor-pointer border-none shadow-[0_0_0_1px] shadow-transparent transition-all duration-200 rounded-md bg-background/60 hover:bg-background hover:shadow-emerald-600/10 hover:shadow-[0_0_20px,0_0_0_1px] hover:-translate-y-0.5 hover:z-1"
    :class="[pickSurfaceClass('', 'backdrop-blur-sm'), !props.node.online && 'shadow-[0_0_0_1px] !shadow-red-600/20']"
    @click="emit('click')"
  >
    <template #header>
      <div class="flex gap-2 min-w-0 items-center">
        <div class="size-2 rounded-full relative" :class="[props.node.online ? 'bg-emerald-600' : 'bg-red-600']">
          <div
            class="animate-ping absolute inset-0 rounded-full opacity-50"
            :class="[props.node.online ? 'bg-emerald-600' : 'bg-red-600']"
          />
        </div>
        <div class="text-md font-bold flex-1 min-w-0 truncate">
          {{ props.node.name }}
        </div>
      </div>
    </template>

    <template #header-extra>
      <div class="flex gap-2 items-center">
        <button
          v-if="nodeExtra"
          type="button"
          class="inline-flex size-6 items-center justify-center rounded border border-muted-foreground/15 bg-slate-500/5 text-muted-foreground transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
          :class="isFlipped && 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'"
          :aria-pressed="isFlipped"
          :title="isFlipped ? '翻回资源监控' : '翻看线路与测速'"
          :aria-label="isFlipped ? '翻回资源监控' : '翻看线路与测速'"
          @click.stop="toggleFlip"
        >
          <Icon icon="tabler:arrows-exchange" :width="14" :height="14" />
        </button>
        <img :src="getOSImage(props.node.os, props.node.source_index)" :alt="getOSName(props.node.os)" class="size-4">
        <img
          v-if="hasRegion(props.node.region)" :src="getApiAssetUrl(`flags/${getRegionCode(props.node.region).toLowerCase()}.svg`, props.node.source_index)"
          :alt="getRegionDisplayName(props.node.region)" class="size-5 shrink-0 rounded-sm drop-shadow-[0_0_2px_rgba(0,0,0,0.1)]"
        >
      </div>
    </template>

    <template #default>
      <div v-if="!isFlipped || !nodeExtra" class="flex flex-col gap-2.5">
        <div class="gap-x-3 gap-y-1 grid grid-cols-2">
          <!-- CPU -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                CPU
              </span>
              <span>{{ (props.node.cpu ?? 0).toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="props.node.cpu ?? 0" :status="cpuStatus" :height="4" />
            <div class="text-[11px] text-muted-foreground truncate">
              {{ props.node.load.toFixed(2) ?? 0 }}, {{ props.node.load5.toFixed(2) ?? 0 }}, {{
                props.node.load15.toFixed(2) ?? 0 }}
            </div>
          </div>

          <!-- 内存 -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                内存
              </span>
              <span>{{ memPercentage.toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="memPercentage" :status="memStatus" :height="4" />
            <DataTooltip placement="top" class="block" :content-class="[!props.node.swap && '!hidden']">
              <div class="text-[11px] text-muted-foreground truncate">
                {{ formatBytes(props.node.ram ?? 0) }} / {{ formatBytes(props.node.mem_total ?? 0) }}
              </div>
              <template #content>
                <div class="flex items-center justify-between gap-3 whitespace-nowrap">
                  <span class="text-background/70">Swap</span>
                  <span>{{ formatBytes(props.node.swap ?? 0) }}</span>
                </div>
              </template>
            </DataTooltip>
          </div>

          <!-- 硬盘 -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                硬盘
              </span>
              <span>{{ diskPercentage.toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="diskPercentage" :status="diskStatus" :height="4" />
            <div class="text-[11px] text-muted-foreground truncate">
              {{ formatBytes(props.node.disk ?? 0) }} / {{ formatBytes(props.node.disk_total ?? 0) }}
            </div>
          </div>

          <!-- 流量进度条 -->
          <div class="flex flex-col gap-1">
            <div class="w-full text-xs flex flex-row justify-between">
              <span class="text-muted-foreground">
                流量
              </span>
              <span>{{ trafficUsedPercentage.toFixed(1) }}%</span>
            </div>
            <ProgressThin :percentage="trafficUsedPercentage" :status="trafficStatus" :height="4" />
            <DataTooltip placement="top" class="block">
              <div class="text-[11px] text-muted-foreground truncate">
                {{ formatBytes(trafficUsed) }} /
                <template v-if="showTrafficProgress(node)">
                  {{ formatBytes(props.node.traffic_limit) }}
                </template>
                <template v-else>
                  ∞
                </template>
              </div>
              <template #content>
                <div class="flex items-center justify-between gap-3 whitespace-nowrap">
                  <div class="text-[11px] flex flex-col">
                    <div class="flex flex-row items-center gap-1">
                      <Icon icon="tabler:chevron-up" width="12" height="12" />
                      {{ formatBytes(props.node.net_monthly_up ?? 0) }}
                    </div>
                    <div class="flex flex-row items-center gap-1">
                      <Icon icon="tabler:chevron-down" width="12" height="12" />
                      {{ formatBytes(props.node.net_monthly_down ?? 0) }}
                    </div>
                  </div>
                </div>
              </template>
            </DataTooltip>
          </div>
        </div>
        <div class="relative text-[11px] text-muted-foreground">
          <div
            v-if="!props.node.online"
            class="absolute inset-0 z-10 flex flex-col items-center justify-center space-y-1"
          >
            <span class="text-sm text-red-600">离线</span>
            <div>{{ offlineTime }}</div>
          </div>
          <div class="flex flex-col gap-y-1.5" :class="[!props.node.online && 'blur-xs opacity-60 pointer-events-none']">
            <div class="flex items-center">
              <span class="truncate">
                速率
              </span>
              <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
              <div class="truncate flex flex-row gap-1">
                <div class="text-green-600 flex flex-row items-center gap-1">
                  <Icon icon="tabler:chevron-up" width="12" height="12" />
                  {{ formatBytesPerSecond(props.node.net_out ?? 0) }}
                </div>
                <div class="text-blue-600 flex flex-row items-center gap-1">
                  <Icon icon="tabler:chevron-down" width="12" height="12" />
                  {{ formatBytesPerSecond(props.node.net_in ?? 0) }}
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between">
              <span class="truncate">
                在线
              </span>
              <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
              <span class="truncate">
                {{ props.node.uptime > 0 ? formatUptime(props.node.uptime) : '' }}
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="truncate">
                费用
              </span>
              <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
              <DataTooltip placement="left" :content="expiredDate" content-class="whitespace-nowrap right-0 mr-0">
                <span class="truncate flex flex-row gap-1">
                  <template v-for="(tag, index) in priceTags" :key="tag">
                    <span class="inline-flex flex-row gap-1 items-center">
                      <template v-if="tag.highlightValue">
                        <span>{{ tag.prefix }}</span>
                        <span :class="remainingTimeTagClass">{{ tag.highlightValue }}</span>
                        <span>{{ tag.suffix }}</span>
                      </template>
                      <template v-else>
                        {{ tag.text }}
                      </template>
                    </span>
                    <span v-if="index < priceTags.length - 1" :key="`${tag}-${index}`">·</span>
                  </template>
                </span>
              </DataTooltip>
            </div>
            <div class="flex items-center justify-between">
              <span class="truncate">
                三网
              </span>
              <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
              <div v-if="topPingNetworks.length > 0" class="flex flex-row">
                <DataTooltip
                  v-for="(net, index) in topPingNetworks" :key="net.key" placement="top"
                  :content="net.tooltip"
                  content-class="whitespace-pre-wrap w-max px-1.5 !leading-[1.2] text-[11px]"
                >
                  <div class="truncate">
                    <span v-if="index" class="mx-1">·</span>
                    <span :class="net.toneClass">{{ net.latency }}</span>
                  </div>
                </DataTooltip>
              </div>
              <div v-else class="truncate">
                N/A
              </div>
            </div>
            <template v-if="nodesStore.showThreeNetDetails">
              <div class="grid grid-cols-6 gap-x-3">
                <div
                  role="button" tabindex="0"
                  class="group/panel relative col-span-3 flex h-6 cursor-pointer flex-col gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  :title="latencyPanelTooltip" :aria-label="`${props.node.name} 延迟`"
                  @click.stop="openPingDialog"
                  @keydown.enter.stop.prevent="openPingDialog"
                  @keydown.space.stop.prevent="openPingDialog"
                >
                  <div class="flex items-center justify-between text-[11px] leading-none relative">
                    <span class="text-muted-foreground">延迟</span>
                    <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
                    <span class="font-medium text-foreground/85">{{ latencyDisplay }}</span>
                  </div>
                  <div
                    class="grid h-full items-end gap-[1px]"
                    :style="{ gridTemplateColumns: `repeat(${latencyRenderBars.length}, minmax(0, 1fr))` }"
                  >
                    <DataTooltip
                      v-for="bar in latencyRenderBars" :key="bar.key" placement="top"
                      :content="bar.tooltip" class="h-full w-full"
                      content-class="whitespace-pre-wrap w-max px-1.5 !leading-[1.2] text-[11px]"
                    >
                      <span
                        class="block h-full w-full rounded-[1px] transition-transform duration-150 group-hover/data-tooltip:scale-y-200"
                        :class="bar.className"
                      />
                    </DataTooltip>
                  </div>
                </div>
                <div
                  role="button" tabindex="0"
                  class="group/panel relative col-span-3 flex h-6 cursor-pointer flex-col gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  :title="lossPanelTooltip" :aria-label="`${props.node.name} 丢包`"
                  @click.stop="openPingDialog"
                  @keydown.enter.stop.prevent="openPingDialog"
                  @keydown.space.stop.prevent="openPingDialog"
                >
                  <div class="flex items-center justify-between text-[11px] leading-none relative">
                    <span class="text-muted-foreground">丢包</span>
                    <div class="border-t-2 border-dotted border-gray-500/10 mx-2 flex-1" />
                    <span class="font-medium text-foreground/85">{{ lossDisplay }}</span>
                  </div>
                  <div
                    class="grid h-full items-end gap-[1px]"
                    :style="{ gridTemplateColumns: `repeat(${lossRenderBars.length}, minmax(0, 1fr))` }"
                  >
                    <DataTooltip
                      v-for="bar in lossRenderBars" :key="bar.key" placement="top"
                      :content="bar.tooltip" class="h-full w-full"
                      content-class="whitespace-pre-wrap w-max px-1.5 !leading-[1.2] text-[11px]"
                    >
                      <span
                        class="block h-full w-full rounded-[1px] transition-transform duration-150 group-hover/data-tooltip:scale-y-200"
                        :class="bar.className"
                      />
                    </DataTooltip>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
        <!-- 扩展摘要：IP 素质 + 解锁图标 -->
        <div
          v-if="nodeExtra && (primaryIpQuality || unlockedServices.length || nodeExtra.hardware?.hqRank)"
          class="flex flex-wrap items-center gap-1 border-t border-muted-foreground/10 pt-1.5"
        >
          <Badge
            v-if="primaryIpQuality?.ipType"
            variant="outline"
            class="!text-[10px] rounded px-1.5 py-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
          >
            {{ primaryIpQuality.ipType }}
          </Badge>
          <Badge
            v-if="primaryIpQuality?.riskLevel"
            variant="outline"
            class="!text-[10px] rounded px-1.5 py-0 bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25"
          >
            {{ primaryIpQuality.riskLevel }}
          </Badge>
          <DataTooltip
            v-for="item in unlockedServices"
            :key="item.key"
            placement="top"
            :content="item.tooltip"
            content-class="whitespace-nowrap px-2 py-1 text-[11px]"
          >
            <span
              class="inline-flex h-4.5 items-center justify-center rounded border border-muted-foreground/15 bg-slate-500/5 px-1.5 transition-colors hover:border-emerald-500/35 hover:bg-emerald-500/10"
              :aria-label="item.tooltip"
            >
              <Icon
                :icon="item.icon"
                :width="item.width"
                :height="item.height"
                :class="item.iconClass"
              />
            </span>
          </DataTooltip>
          <Badge
            v-if="nodeExtra.hardware?.hqRank"
            variant="outline"
            class="!text-[10px] rounded px-1.5 py-0 bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25"
          >
            HQ {{ nodeExtra.hardware.hqRank }}
          </Badge>
        </div>

        <div v-if="customTags.length > 0" class="flex shrink-0 flex-wrap gap-1 items-center">
          <Badge
            v-for="(tag, index) in customTags" :key="index" variant="outline"
            class="!text-[11px] rounded text-muted-foreground border-muted-foreground/10 px-1.5"
          >
            {{ tag }}
          </Badge>
        </div>
      </div>

      <!-- 背面：IP 地址 + 双栈回程 + 单线程测速 + 硬件摘要 -->
      <div v-else class="flex flex-col gap-2.5 text-[11px]">
        <div
          v-if="nodeExtra.ips?.v4 || nodeExtra.ips?.v6"
          class="space-y-1 border-b border-muted-foreground/10 pb-2"
          @click.stop
        >
          <button
            v-if="nodeExtra.ips?.v4"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded bg-slate-500/5 px-2 py-1 text-left transition-colors hover:bg-slate-500/10"
            title="点击复制 IPv4"
            @click.stop="copyIp(nodeExtra.ips.v4)"
          >
            <span class="shrink-0 text-[10px] font-semibold uppercase text-muted-foreground">IPv4</span>
            <span class="truncate font-mono text-[10.5px] text-foreground/90">{{ nodeExtra.ips.v4 }}</span>
            <Icon
              :icon="copiedIp === nodeExtra.ips.v4 ? 'tabler:check' : 'tabler:copy'"
              width="12"
              height="12"
              class="shrink-0"
              :class="copiedIp === nodeExtra.ips.v4 ? 'text-emerald-500' : 'text-muted-foreground'"
            />
          </button>
          <button
            v-if="nodeExtra.ips?.v6"
            type="button"
            class="flex w-full items-center justify-between gap-2 rounded bg-slate-500/5 px-2 py-1 text-left transition-colors hover:bg-slate-500/10"
            title="点击复制 IPv6"
            @click.stop="copyIp(nodeExtra.ips.v6)"
          >
            <span class="shrink-0 text-[10px] font-semibold uppercase text-muted-foreground">IPv6</span>
            <span class="truncate font-mono text-[10.5px] text-foreground/90">{{ nodeExtra.ips.v6 }}</span>
            <Icon
              :icon="copiedIp === nodeExtra.ips.v6 ? 'tabler:check' : 'tabler:copy'"
              width="12"
              height="12"
              class="shrink-0"
              :class="copiedIp === nodeExtra.ips.v6 ? 'text-emerald-500' : 'text-muted-foreground'"
            />
          </button>
        </div>

        <div
          v-if="nodeExtra.proxy?.inbound || nodeExtra.proxy?.outbound"
          class="grid grid-cols-2 gap-1.5 border-b border-muted-foreground/10 pb-2"
        >
          <div
            v-if="nodeExtra.proxy.inbound"
            class="flex items-center justify-between gap-1 rounded bg-slate-500/5 px-2 py-1"
            :title="`入站策略: ${nodeExtra.proxy.inbound}`"
          >
            <span class="text-[10px] font-semibold text-muted-foreground">入站</span>
            <span class="font-mono text-[10.5px] text-foreground/90">{{ PROXY_INBOUND_LABELS[nodeExtra.proxy.inbound] }}</span>
          </div>
          <div
            v-if="nodeExtra.proxy.outbound"
            class="flex items-center justify-between gap-1 rounded bg-slate-500/5 px-2 py-1"
            :title="`出站策略: ${nodeExtra.proxy.outbound}`"
          >
            <span class="text-[10px] font-semibold text-muted-foreground">出站</span>
            <span class="font-mono text-[10.5px] text-emerald-600 dark:text-emerald-400">{{ PROXY_OUTBOUND_LABELS[nodeExtra.proxy.outbound] }}</span>
          </div>
        </div>

        <div v-if="nodeExtra.routes?.v4?.length || nodeExtra.routes?.v6?.length" class="space-y-1.5">
          <div
            v-for="family in (['v4', 'v6'] as const)"
            :key="family"
          >
            <template v-if="nodeExtra.routes?.[family]?.length">
              <div class="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{{ family.toUpperCase() }} 回程</span>
                <span v-if="family === 'v4' && nodeExtra.bgp?.congestion" class="font-mono font-normal normal-case">{{ nodeExtra.bgp.congestion.split(' ')[0] }}</span>
              </div>
              <div class="grid grid-cols-3 gap-1">
                <div
                  v-for="route in nodeExtra.routes[family]"
                  :key="`${family}-${route.carrier}`"
                  class="rounded bg-slate-500/5 px-1.5 py-1"
                  :title="`${route.label || route.carrier} · ${route.returnRoute || '-'}${route.note ? ` (${route.note})` : ''}`"
                >
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-muted-foreground">{{ route.label || route.carrier.toUpperCase() }}</span>
                    <span class="font-mono" :class="routeLatencyClass(route.latencyMs)">
                      {{ route.latencyMs != null ? `${route.latencyMs}ms` : '-' }}
                    </span>
                  </div>
                  <div class="truncate font-mono text-[10px] text-foreground/85">
                    {{ route.returnRoute || '-' }}
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>

        <div v-if="currentSpeedGroup" class="space-y-1.5 border-t border-muted-foreground/10 pt-2">
          <div class="flex items-center justify-between gap-1">
            <span class="font-medium text-muted-foreground">单线程测速</span>
            <div class="flex items-center gap-1" @click.stop>
              <button
                v-for="family in availableSpeedFamilies"
                :key="family"
                type="button"
                class="rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors"
                :class="selectedSpeedFamily === family
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-500/5 text-muted-foreground hover:text-foreground'"
                @click.stop="selectedSpeedFamily = family"
              >
                {{ speedFamilyLabel(family) }}
              </button>
            </div>
          </div>

          <div v-if="familySpeedGroups.length > 1" class="flex flex-wrap gap-1" @click.stop>
            <button
              v-for="group in familySpeedGroups"
              :key="group.id"
              type="button"
              class="rounded border px-1.5 py-0 text-[10px] transition-colors"
              :class="currentSpeedGroup.id === group.id
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-muted-foreground/15 text-muted-foreground hover:text-foreground'"
              @click.stop="selectedSpeedGroupId = group.id"
            >
              {{ group.regionLabel }}
            </button>
          </div>

          <div class="space-y-1">
            <div
              v-for="row in currentSpeedGroup.rows"
              :key="row.label"
              class="flex items-center justify-between gap-2 rounded bg-slate-500/5 px-2 py-1 font-mono text-[10.5px]"
            >
              <span class="font-sans text-muted-foreground">{{ row.label }}</span>
              <span v-if="row.failed" class="text-red-600 dark:text-red-400">failed</span>
              <div v-else class="flex items-center gap-2">
                <span :class="speedValueClass(row.downMbps)">↓ {{ row.downMbps != null ? `${row.downMbps.toFixed(1)}M` : '-' }}</span>
                <span class="text-muted-foreground">↑ {{ row.upMbps != null ? `${row.upMbps.toFixed(1)}M` : '-' }}</span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="nodeExtra.hardware"
          class="flex items-center justify-between gap-2 border-t border-muted-foreground/10 pt-2 text-[10.5px] text-muted-foreground"
        >
          <span>
            HQ <strong class="font-mono text-foreground">{{ nodeExtra.hardware.hqScore ?? '-' }}</strong>
            <template v-if="nodeExtra.hardware.hqRank"> ({{ nodeExtra.hardware.hqRank }})</template>
          </span>
          <span v-if="nodeExtra.hardware.gb5Single != null" class="font-mono">
            GB5 {{ nodeExtra.hardware.gb5Single }}/{{ nodeExtra.hardware.gb5Multi ?? '-' }}
          </span>
        </div>
      </div>
    </template>
  </CardX>
</template>

<style scoped>
.node-card {
  position: relative;
  overflow: hidden;
}
</style>
