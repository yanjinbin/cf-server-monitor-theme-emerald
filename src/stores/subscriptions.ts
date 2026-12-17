import type { SubscriptionKind } from '@/types/nodeExtra'
import type { SubscriptionLiveItem } from '@/utils/api'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useNodeExtraStore } from '@/stores/nodeExtra'
import { fetchSubscriptions } from '@/utils/api'

export interface SubscriptionCardItem {
  id: string
  name: string
  plan?: string
  quota?: string
  type: SubscriptionKind
  note?: string
  expiresAt?: string
  expiresLabel?: string
  liveLoaded: boolean
  liveOk: boolean
  upload?: number
  download?: number
  used?: number
  total?: number
  remaining?: number
  updatedAt?: string
  stale?: boolean
  error?: string
}

export const useSubscriptionsStore = defineStore('subscriptions', () => {
  const nodeExtraStore = useNodeExtraStore()
  const liveItems = ref<SubscriptionLiveItem[]>([])
  const liveLoaded = ref<boolean>(false)
  const loading = ref<boolean>(false)

  async function loadLiveSubscriptions(): Promise<void> {
    if (loading.value)
      return
    loading.value = true
    try {
      liveItems.value = await fetchSubscriptions()
    }
    finally {
      liveLoaded.value = true
      loading.value = false
    }
  }

  const items = computed<SubscriptionCardItem[]>(() => {
    const liveMap = new Map<string, SubscriptionLiveItem>()
    for (const live of liveItems.value)
      liveMap.set(live.id, live)

    const merged: SubscriptionCardItem[] = []
    const seen = new Set<string>()

    for (const entry of nodeExtraStore.staticSubscriptions) {
      seen.add(entry.id)
      const live = liveMap.get(entry.id)
      const expiresAt = entry.expiresAt
        || (live?.expire ? new Date(live.expire * 1000).toISOString() : undefined)
      merged.push({
        id: entry.id,
        name: entry.name,
        plan: entry.plan ?? live?.plan,
        quota: entry.quota,
        type: entry.type,
        note: entry.note,
        expiresAt,
        expiresLabel: entry.expiresLabel,
        liveLoaded: liveLoaded.value,
        liveOk: Boolean(live?.ok),
        upload: live?.upload,
        download: live?.download,
        used: live?.used,
        total: live?.total,
        remaining: live?.remaining,
        updatedAt: live?.updatedAt,
        stale: live?.stale,
        error: live?.error,
      })
    }

    for (const live of liveItems.value) {
      if (seen.has(live.id))
        continue
      merged.push({
        id: live.id,
        name: live.name,
        plan: live.plan,
        type: live.type,
        expiresAt: live.expire ? new Date(live.expire * 1000).toISOString() : undefined,
        liveLoaded: liveLoaded.value,
        liveOk: live.ok,
        upload: live.upload,
        download: live.download,
        used: live.used,
        total: live.total,
        remaining: live.remaining,
        updatedAt: live.updatedAt,
        stale: live.stale,
        error: live.error,
      })
    }

    return merged
  })

  return {
    items,
    liveLoaded,
    loading,
    loadLiveSubscriptions,
  }
})
