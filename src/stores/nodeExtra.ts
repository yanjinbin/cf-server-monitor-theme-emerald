import type { NodeData } from '@/stores/nodes'
import type { NodeExtraData, NodeExtraPayload, StaticSubscriptionItem } from '@/types/nodeExtra'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { publicAsset } from '@/utils/publicAsset'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizePayload(raw: unknown): Record<string, NodeExtraData> {
  if (!isRecord(raw))
    return {}

  const nodesSource = isRecord(raw.nodes) ? raw.nodes : raw
  const normalized: Record<string, NodeExtraData> = {}

  for (const [key, value] of Object.entries(nodesSource)) {
    if (!key || !isRecord(value))
      continue
    normalized[key] = value as NodeExtraData
    const lower = key.toLowerCase()
    if (!normalized[lower])
      normalized[lower] = value as NodeExtraData
  }

  return normalized
}

function normalizeSubscriptions(raw: unknown): StaticSubscriptionItem[] {
  if (!isRecord(raw) || !Array.isArray(raw.subscriptions))
    return []

  const items: StaticSubscriptionItem[] = []
  for (const entry of raw.subscriptions) {
    if (!isRecord(entry))
      continue
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    const type = entry.type === 'traffic_pack' || entry.type === 'expiring' ? entry.type : null
    if (!id || !name || !type)
      continue
    items.push({
      id,
      name,
      type,
      plan: typeof entry.plan === 'string' && entry.plan.trim() ? entry.plan.trim() : undefined,
      quota: typeof entry.quota === 'string' && entry.quota.trim() ? entry.quota.trim() : undefined,
      expiresAt: typeof entry.expiresAt === 'string' && entry.expiresAt.trim() ? entry.expiresAt.trim() : undefined,
      expiresLabel: typeof entry.expiresLabel === 'string' && entry.expiresLabel.trim() ? entry.expiresLabel.trim() : undefined,
      note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : undefined,
    })
  }
  return items
}

export const useNodeExtraStore = defineStore('nodeExtra', () => {
  const extraMap = ref<Record<string, NodeExtraData>>({})
  const staticSubscriptions = ref<StaticSubscriptionItem[]>([])
  const loaded = ref<boolean>(false)
  const sourceUrl = ref<string>('')
  const updatedAt = ref<string>('')

  async function loadExtraData(configuredUrl?: string): Promise<void> {
    const trimmed = (configuredUrl ?? '').trim()
    if (trimmed === 'none' || trimmed === 'off' || trimmed === 'false') {
      extraMap.value = {}
      staticSubscriptions.value = []
      loaded.value = true
      sourceUrl.value = ''
      return
    }

    const targetUrl = trimmed || publicAsset('nodes-extra.json')
    sourceUrl.value = targetUrl

    try {
      const response = await fetch(targetUrl, { cache: 'no-cache' })
      if (!response.ok) {
        extraMap.value = {}
        staticSubscriptions.value = []
        loaded.value = true
        return
      }
      const data = (await response.json()) as NodeExtraPayload
      extraMap.value = normalizePayload(data)
      staticSubscriptions.value = normalizeSubscriptions(data)
      updatedAt.value = typeof data?.updatedAt === 'string' ? data.updatedAt : ''
    }
    catch {
      extraMap.value = {}
      staticSubscriptions.value = []
    }
    finally {
      loaded.value = true
    }
  }

  function getExtraForNode(node: Pick<NodeData, 'uuid' | 'source_id' | 'name'> | undefined): NodeExtraData | undefined {
    if (!node)
      return undefined

    const candidates = [
      node.source_id,
      node.uuid,
      node.name,
      node.name?.toLowerCase(),
    ]

    for (const key of candidates) {
      if (key && extraMap.value[key])
        return extraMap.value[key]
    }
    return undefined
  }

  return {
    extraMap,
    staticSubscriptions,
    loaded,
    sourceUrl,
    updatedAt,
    loadExtraData,
    getExtraForNode,
  }
})
