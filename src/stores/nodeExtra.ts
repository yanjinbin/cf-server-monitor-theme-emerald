import type { NodeData } from '@/stores/nodes'
import type { NodeExtraData, NodeExtraPayload } from '@/types/nodeExtra'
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

export const useNodeExtraStore = defineStore('nodeExtra', () => {
  const extraMap = ref<Record<string, NodeExtraData>>({})
  const loaded = ref<boolean>(false)
  const sourceUrl = ref<string>('')
  const updatedAt = ref<string>('')

  async function loadExtraData(configuredUrl?: string): Promise<void> {
    const trimmed = (configuredUrl ?? '').trim()
    if (trimmed === 'none' || trimmed === 'off' || trimmed === 'false') {
      extraMap.value = {}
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
        loaded.value = true
        return
      }
      const data = (await response.json()) as NodeExtraPayload
      extraMap.value = normalizePayload(data)
      updatedAt.value = typeof data?.updatedAt === 'string' ? data.updatedAt : ''
    }
    catch {
      extraMap.value = {}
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
    loaded,
    sourceUrl,
    updatedAt,
    loadExtraData,
    getExtraForNode,
  }
})
