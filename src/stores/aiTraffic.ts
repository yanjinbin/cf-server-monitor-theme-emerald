import type { AiTrafficRange, AiTrafficSummary } from '@/utils/api'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchAiTraffic } from '@/utils/api'

export const useAiTrafficStore = defineStore('aiTraffic', () => {
  const range = ref<AiTrafficRange>('day')
  const summary = ref<AiTrafficSummary | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  let requestSeq = 0

  const hasData = computed(() => summary.value !== null && summary.value.groups.length > 0)

  async function loadAiTraffic(refresh = false): Promise<void> {
    const seq = ++requestSeq
    const activeRange = range.value
    loading.value = true
    try {
      const result = await fetchAiTraffic(activeRange, refresh)
      if (seq !== requestSeq)
        return
      if (result !== null)
        summary.value = result
    }
    finally {
      if (seq === requestSeq) {
        loaded.value = true
        loading.value = false
      }
    }
  }

  async function setRange(nextRange: AiTrafficRange): Promise<void> {
    if (range.value === nextRange && summary.value?.range === nextRange)
      return
    range.value = nextRange
    await loadAiTraffic(false)
  }

  return {
    range,
    summary,
    loaded,
    loading,
    hasData,
    loadAiTraffic,
    setRange,
  }
})
